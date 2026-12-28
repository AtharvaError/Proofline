"""Buyers, firms and tenders as linked records. Provisional, because firms are grouped by name rules nobody has checked yet.

Always seen from one starting point, two steps out. A link is a count of tenders, and GET /api/tenders with the same
buyer, firm and year lists exactly those tenders. No shares, scores or "who bids with whom" are worked out here.
"""
from fastapi import APIRouter, HTTPException, Query

from .store import one, rows

router = APIRouter(prefix="/api/network", tags=["network"])
NEAR, FAR = 8, 3  # links from the start, then links from each of those. More could not be read


def firm(r):
    return {"id": f"firm:{r['supplier_id']}", "kind": "firm", "label": r["name"], "firm": r["supplier_id"]}


def buyer(r):
    return {"id": f"buyer:{r['state']}:{r['org']}", "kind": "buyer", "label": r["org"], "sub": r["state"], "org": r["org"], "state": r["state"]}


def links(where, args, fy, per=None, limit=None):
    """Wins between firms and buyers, most tenders first. `per` keeps the top few for each firm or buyer."""
    year = " and t.fy = ?" if fy else ""
    keep = f"qualify row_number() over (partition by {per} order by n desc, name, org) <= {FAR}" if per else ""
    return rows(f"""with g as (select w.supplier_id, s.name, t.state, t.org, count(*) n from win w join tender t on t.ocid = w.ocid join supplier s on s.supplier_id = w.supplier_id
        where {where}{year} group by all)
        select *, count(*) over () total from g {keep} order by n desc, name, org{f' limit {limit}' if limit else ''}""", [*args, *([fy] if fy else [])])


def graph(focus, near, far, flip, shown_of, note=None):
    """Three columns: the start, what it links to, and one step further. `flip` is true when the start is a buyer."""
    first, second = (firm, buyer) if flip else (buyer, firm)
    columns = [[focus], list({first(r)["id"]: first(r) for r in near}.values()), []]
    seen = {focus["id"]}
    for r in far:
        node = second(r)
        if node["id"] not in seen:
            seen.add(node["id"])
            columns[2].append(node)
    edges = [{"from": focus["id"], "to": first(r)["id"], "n": r["n"], "how": "won", "firm": r["supplier_id"], "org": r["org"], "state": r["state"]} for r in near]
    edges += [{"from": first(r)["id"], "to": second(r)["id"], "n": r["n"], "how": "won", "firm": r["supplier_id"], "org": r["org"], "state": r["state"]} for r in far]
    return {"focus": focus, "columns": columns, "edges": edges, "shown": len(near), "of": shown_of, "note": note}


@router.get("")
def network(firm_id: str = Query("", alias="firm", max_length=12), org: str = Query("", max_length=200), state: str = Query("", max_length=40),
            tender: str = Query("", max_length=100), fy: str = Query("", max_length=12)):
    if sum(map(bool, (firm_id, org, tender))) != 1:
        raise HTTPException(422, "Choose one starting point: a firm, a buyer or a tender")
    if firm_id:
        s = one("select supplier_id, name from supplier where supplier_id = ?", [firm_id])
        if not s:
            raise HTTPException(404, "No firm with this ID. Individual contractors are not shown in the network")
        near = links("w.supplier_id = ?", [firm_id], fy, limit=NEAR)
        far = links("list_contains(?, t.state || ':' || t.org) and w.supplier_id <> ?", [[f"{r['state']}:{r['org']}" for r in near], firm_id], fy, per="state, org") if near else []
        return graph(firm(s), near, far, False, near[0]["total"] if near else 0)
    if org:
        if not one("select 1 found from tender where org = ? and state = ? limit 1", [org, state]):
            raise HTTPException(404, "No buyer with this name in this state")
        near = links("t.org = ? and t.state = ?", [org, state], fy, limit=NEAR)
        far = links("list_contains(?, w.supplier_id) and t.state || ':' || t.org <> ?", [[r["supplier_id"] for r in near], f"{state}:{org}"], fy, per="supplier_id") if near else []
        people = one(f"""select count(distinct w.ocid) n from win w join tender t on t.ocid = w.ocid where t.org = ? and t.state = ? and w.supplier_id not in (select supplier_id from supplier)
            {'and t.fy = ?' if fy else ''}""", [org, state, *([fy] if fy else [])])["n"]
        return graph(buyer({"org": org, "state": state}), near, far, True, near[0]["total"] if near else 0,
                     f"{people:,} tender{'' if people == 1 else 's'} won by individual contractors {'is' if people == 1 else 'are'} not shown, to protect their privacy." if people else None)
    t = one("select ocid, title, tender_id, org, state, source from tender where ocid = ?", [tender])
    if not t:
        raise HTTPException(404, "No tender with this ID")
    start = {"id": f"tender:{t['ocid']}", "kind": "tender", "label": t["title"], "sub": t["tender_id"], "tender": t["ocid"]}
    won = {r["supplier_id"] for r in rows("select supplier_id from win where ocid = ?", [tender])}
    party = rows("""select distinct n.supplier_id, n.display as name, n.kind from name n where n.source = ? and n.name_raw in
        (select name_raw from bid where ocid = ? union select name_raw from award where ocid = ?)""", [t["source"], tender, tender])
    party.sort(key=lambda r: (r["supplier_id"] not in won, r["name"].lower()))
    top = party[:20]
    nodes = [firm(r) if r["kind"] == "firm" else {"id": f"person:{r['supplier_id']}", "kind": "person", "label": r["name"]} for r in top]
    return {"focus": start, "columns": [[buyer(t)], [start], nodes], "shown": len(top), "of": len(party), "note": None if party else "The source names no bidder or winner for this tender.",
            "edges": [{"from": buyer(t)["id"], "to": start["id"], "n": 1, "how": "asked for bids", "tender": tender}]
                     + [{"from": start["id"], "to": n["id"], "n": 1, "how": "won" if r["supplier_id"] in won else "bid", "tender": tender} for n, r in zip(nodes, top)]}
