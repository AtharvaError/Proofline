"""The relationship network. Every link must equal the tenders it claims to stand for."""
import pytest

pytest.importorskip("fastapi")
from tests.test_api import api, get  # noqa: E402  isort:skip  (first: it skips this file when the data is not built)
from backend.app.store import one, rows  # noqa: E402

ROADS = {"org": "Public Works Roads Department", "state": "Assam"}


def top_firms(n):
    return [r["supplier_id"] for r in rows("select supplier_id from supplier order by wins desc, supplier_id limit ?", [n])]


def check_links(net, fy=""):
    ids = {n["id"] for c in net["columns"] for n in c}
    assert len(ids) == sum(map(len, net["columns"]))  # nothing is drawn twice
    assert len({(e["from"], e["to"]) for e in net["edges"]}) == len(net["edges"])
    for e in net["edges"]:
        assert {e["from"], e["to"]} <= ids
        if "org" in e:
            assert e["n"] == get("/api/tenders", supplier_id=e["firm"], org=e["org"], state=e["state"], fy=fy, size=1)["total"] > 0


def test_every_link_from_a_firm_opens_exactly_its_tenders():
    for firm in top_firms(3):
        net = get("/api/network", firm=firm)
        check_links(net)
        assert net["of"] == one("select count(distinct (t.state, t.org)) n from win w join tender t on t.ocid = w.ocid where w.supplier_id = ?", [firm])["n"]
        direct = [e["n"] for e in net["edges"] if e["from"] == f"firm:{firm}"]
        assert direct == sorted(direct, reverse=True) and len(direct) == net["shown"] == min(8, net["of"])


def test_every_link_from_a_buyer_opens_exactly_its_tenders():
    for fy in ("", "2021-2022"):
        net = get("/api/network", **ROADS, fy=fy)
        check_links(net, fy)
        assert net["shown"] == 8 < net["of"] and "not shown, to protect their privacy" in net["note"]


def test_a_tender_shows_its_buyer_and_every_bidder():
    ocid = "ocds-f5kvwu-2021_TDEP_22437_1"
    net = get("/api/network", tender=ocid)
    assert [len(c) for c in net["columns"]] == [1, 1, 5] and net["of"] == 5
    assert [e["how"] for e in net["edges"]] == ["asked for bids", "won", "bid", "bid", "bid", "bid"]
    assert get("/api/network", tender="ocds-f5kvwu-2022_PWD_26636_1")["edges"][1]["how"] == "bid"  # one bidder, no recorded winner


def test_individuals_are_coded_or_left_out():
    people = {r["name_raw"].lower() for r in rows("select name_raw from name where kind = 'person' and length(name_raw) > 8")}
    crowded = rows("select ocid from bid group by 1 having count(*) between 5 and 15 order by hash(ocid) limit 8")
    nets = [get("/api/network", tender=r["ocid"]) for r in crowded] + [get("/api/network", **ROADS)]
    for net in nets:
        for n in (n for c in net["columns"] for n in c):
            assert n["kind"] == "tender" or n["label"].lower() not in people
            assert n["kind"] != "person" or n["label"].startswith("Contractor C-") and "firm" not in n
    person = one("select supplier_id from win where supplier_id not in (select supplier_id from supplier) limit 1")["supplier_id"]
    get("/api/network", 404, firm=person)


def test_no_shares_or_scores_are_given():
    text = api.get("/api/network", params=ROADS).text.lower()
    assert not [w for w in ("share", "score", "risk", "percent", "hhi", "suspic") if w in text]


def test_bad_requests():
    get("/api/network", 422)
    get("/api/network", 422, firm="S1", tender="x")
    get("/api/network", 404, tender="none")
    get("/api/network", 404, org=ROADS["org"], state="Himachal Pradesh")
    assert get("/api/network", firm=top_firms(1)[0], fy="1999-2000")["edges"] == []
