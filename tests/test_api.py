import json

import pytest

try:
    from backend.app import main, replay
    from backend.app.store import one, rows
except SystemExit:
    pytest.skip("Build the data first: python -m pipeline.run", allow_module_level=True)
from fastapi.testclient import TestClient

api = TestClient(main.app, base_url="http://127.0.0.1")


def get(path, code=200, **params):
    r = api.get(path, params=params)
    assert r.status_code == code, r.text
    return r.json()


@pytest.mark.parametrize("path", ["/api/health", "/api/meta", "/api/overview", "/api/indicators", "/api/quality", "/api/quality/ledger"])
def test_pages_load(path):
    assert get(path)


def test_filters_agree_with_the_data():
    n = get("/api/tenders", indicator="F1", indicator_state="TRIGGERED")["total"]
    assert n == one("select count(*) n from indicator where code = 'F1' and state = 'TRIGGERED'")["n"] > 0
    found = get("/api/tenders", state="Assam", bidders=1, sort="value", min_value=1e6, size=10)
    assert all(t["state"] == "Assam" and (t["bid_list"] or t["bid_field"]) == 1 and t["estimate"] >= 1e6 for t in found["items"])
    assert [t["estimate"] for t in found["items"]] == sorted((t["estimate"] for t in found["items"]), reverse=True)


def test_search_treats_wildcards_as_text():
    assert get("/api/tenders", q="%")["total"] < get("/api/tenders")["total"]
    assert get("/api/tenders", q="'; drop table tender; --")["total"] == 0


def test_bad_requests():
    get("/api/tenders/none", 404)
    get("/api/tenders", 422, indicator="F9")
    get("/api/tenders", 422, size=5000)
    get("/api/tenders", 422, indicator_state="CLEAN")


@pytest.mark.parametrize("code", ["F1", "F2a", "F2b", "F3", "F7"])
@pytest.mark.parametrize("state", ["TRIGGERED", "NOT_TRIGGERED", "CANNOT_COMPUTE"])
def test_replay_reproduces_stored_results(code, state):
    for r in rows("select ocid from indicator where code = ? and state = ? order by hash(ocid) limit 15", [code, state]):
        got = get(f"/api/tenders/{r['ocid']}/indicators/{code}/replay")
        assert got["verification"]["ok"], (r["ocid"], got["verification"])
        assert len(got["steps"]) == 8


def test_replay_notices_a_changed_record(monkeypatch):
    ocid = one("select ocid from indicator where code = 'F2a' and state = 'TRIGGERED' limit 1")["ocid"]
    real = replay.raw_of(ocid)
    raw = json.loads(real["raw"])
    raw["tender"][0]["bidOpening"][0]["date"] = "2031-28-12 10:00:00"
    monkeypatch.setattr(replay, "raw_of", lambda _: {**real, "raw": json.dumps(raw)})
    v = get(f"/api/tenders/{ocid}/indicators/F2a/replay")["verification"]
    assert not v["ok"] and [c["ok"] for c in v["checks"]] == [False, True, False]


def test_names_of_people_never_leave_the_api():
    cases = rows("""select a.ocid, n.name_raw from award a join name n using (name_raw) where n.kind = 'person' and length(n.name_raw) > 8 order by hash(a.ocid) limit 25""")
    assert cases
    for c in cases:
        for path in ("", "/raw"):
            assert c["name_raw"].lower() not in api.get(f"/api/tenders/{c['ocid']}{path}").text.lower(), c["ocid"] + path


def test_wording():
    for t in rows("select ocid from tender using sample 40"):
        d = get(f"/api/tenders/{t['ocid']}")
        assert d["headline"] == ("Risk indicators are not proof of corruption." if d["tender"]["triggered"] else "No defined risk indicators triggered")


def test_links_show_firms_only():
    d = get("/api/links", size=100)
    people = {r["name_raw"] for r in rows("select name_raw from name where kind = 'person'")}
    assert d["total"] > 0 and not people & {n for x in d["items"] for n in (x["name_a"], x["name_b"])}
    assert get("/api/links", merged=False)["total"] + get("/api/links", merged=True)["total"] == d["total"]


def test_filter_by_organisation_and_winner():
    got = get("/api/tenders", org="Department of Water Resources", size=100)
    assert got["total"] == one("select count(*) n from tender where org = 'Department of Water Resources'")["n"] > one("select count(*) n from tender where buyer = 'Department of Water Resources'")["n"]
    s = one("select supplier_id from tender join link on supplier_id = id_a where merged and rule <> 'SPACING' limit 1")["supplier_id"]
    found = get("/api/tenders", supplier_id=s)["items"]
    d = get(f"/api/tenders/{found[0]['ocid']}")["winner"]
    assert len(d["names"]) > 1 and d["links"] and len(found) == one("select wins from supplier where supplier_id = ?", [s])["wins"]


def test_supplier_list_holds_firms_only():
    everyone = one("select count(distinct supplier_id) n from name where kind = 'firm'")["n"]
    assert get("/api/suppliers")["total"] == everyone
    person = one("select supplier_id from name where kind = 'person' limit 1")["supplier_id"]
    get(f"/api/suppliers/{person}", 404)
    get("/api/suppliers", 422, sort="risk")
    assert get("/api/suppliers", q="%")["total"] < everyone


def test_supplier_figures_add_up():
    """Counted again from the award table, one firm at a time."""
    awards = rows("select a.name_raw, a.value, t.ocid, t.source, t.estimate from award a join tender t using (ocid)")
    for s in get("/api/suppliers", size=12)["items"] + get("/api/suppliers", sort="value", size=6)["items"]:
        d = get(f"/api/suppliers/{s['supplier_id']}")
        names = {(x["name"], x["source"]) for x in d["spellings"]}
        got = {}
        for r in awards:
            if (r["name_raw"], r["source"]) in names:
                got.setdefault(r["ocid"], [r["estimate"], 0.0])[1] += r["value"] or 0
        fits = [v for e, v in got.values() if v and (not e or 0.1 <= v / e <= 10)]
        assert s["wins"] == len(got) == sum(b["wins"] for b in d["buyers"]) and s["uncounted"] == len(got) - len(fits)
        assert (s["value"] or 0) == pytest.approx(sum(fits)) == pytest.approx(sum(b["value"] or 0 for b in d["buyers"]))
        assert len(d["wins"]) == min(100, len(got)) and get("/api/tenders", supplier_id=s["supplier_id"])["total"] == len(got)


def test_similar_names_are_listed_once_and_never_include_the_firm_itself():
    for s in rows("select id_a, count(*) n from link where not merged group by 1 order by n desc limit 8"):
        ids = [x["id"] for x in get(f"/api/suppliers/{s['id_a']}")["similar"]]
        assert len(ids) == len(set(ids)) and s["id_a"] not in ids


def test_supplier_search_finds_every_spelling():
    s = one("select id_a, name_a, name_b from link where merged and rule = 'PREFIX' limit 1")
    for name in (s["name_a"], s["name_b"]):
        assert s["id_a"] in {x["supplier_id"] for x in get("/api/suppliers", q=name, size=100)["items"]}


def test_reissued_tenders_point_at_each_other():
    r = one("select ocid, next_ocid from reissue limit 1")
    assert [x["ocid"] for x in get(f"/api/tenders/{r['ocid']}")["later"]] == [r["next_ocid"]]
    assert [x["ocid"] for x in get(f"/api/tenders/{r['next_ocid']}")["earlier"]] == [r["ocid"]]


def test_every_dot_is_a_real_tender_with_its_real_results():
    import base64
    d = get("/api/dots")
    raw = base64.b64decode(d["data"])
    values = [int.from_bytes(raw[i:i + 2], "little") for i in range(0, len(raw), 2)]
    assert len(values) == d["n"] == one("select count(*) n from tender")["n"]
    for i, code in enumerate(d["codes"]):
        n = {r["state"]: r["n"] for r in rows("select state, count(*) n from state_of where code = ? group by 1", [code])}
        assert [sum(v // 3 ** i % 3 == k for v in values) for k in range(3)] == [n.get(s, 0) for s in ("TRIGGERED", "NOT_TRIGGERED", "CANNOT_COMPUTE")]
    assert sum(v // 3 ** len(d["codes"]) for v in values) == one("select count(*) n from brief where quality = 'CONFLICT'")["n"]
    for i in (0, 777, d["n"] - 1):  # the dot opens the tender whose results it shows
        saved = {r["code"]: r["state"] for r in rows("select code, state from state_of where ocid = ?", [get(f"/api/dots/{i}")["ocid"]])}
        assert [saved[c] for c in d["codes"]] == [("TRIGGERED", "NOT_TRIGGERED", "CANNOT_COMPUTE")[values[i] // 3 ** k % 3] for k in range(len(d["codes"]))]
    get(f"/api/dots/{d['n']}", 404)
