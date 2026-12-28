"""Checks on the real processed data. The numbers are worked out again here from the raw records, with separate code."""
import json
from collections import Counter
from datetime import date

import pytest

try:
    from backend.app.store import RUN, one, rows
except SystemExit:
    pytest.skip("Build the data first: python -m pipeline.run", allow_module_level=True)
if RUN["sample"]:
    pytest.skip("These counts need the full data, not a sample", allow_module_level=True)


def day_first(text):
    try:
        y, d, m = str(text)[:10].split("-")
        return date(int(y), int(m), int(d))
    except ValueError:
        return None


@pytest.fixture(scope="module")
def expected():
    """Assam F1 and F2a, recalculated without engine/ or pipeline/."""
    cppp = {r["ocid"]: r["n"] for r in rows("select ocid, min(bids) n from cppp where bids is not null group by 1 having min(bids) = max(bids)")}
    out = {}
    for r in rows("select ocid, raw from raw_record where source = 'assam'"):
        raw = json.loads(r["raw"])
        t = raw["tender"][0]
        way = t.get("procurementMethod")
        listed = sum(len(b.get("details") or []) for b in raw.get("bids") or [])
        stated = int(float(t.get("numberOfTenderers") or 0))
        known = {n for n in (listed, stated, cppp.get(r["ocid"], 0)) if n}
        settled = known.pop() if len(known) == 1 else None
        f1 = "CANNOT_COMPUTE" if way == "Single" or settled is None else "TRIGGERED" if settled == 1 else "NOT_TRIGGERED"
        opening = t.get("bidOpening") or [{}]
        pub, opens = day_first(t.get("datePublished")), day_first((opening[0] if isinstance(opening, list) else opening).get("date"))
        f2a = "CANNOT_COMPUTE"
        if way in ("Open Tender", "Open") and pub and opens and opens > pub and pub >= date(2021, 9, 1):
            f2a = "TRIGGERED" if (opens - pub).days - 1 < 21 else "NOT_TRIGGERED"
        out[r["ocid"]] = {"F1": f1, "F2a": f2a}
    return out


@pytest.mark.parametrize("code", ["F1", "F2a"])
def test_every_assam_result_matches_a_separate_calculation(expected, code):
    saved = {r["ocid"]: r["state"] for r in rows("select ocid, state from indicator where code = ?", [code])}
    wrong = [(k, saved.get(k), v[code]) for k, v in expected.items() if saved.get(k) != v[code]]
    assert not wrong, f"{len(wrong)} differ, e.g. {wrong[:3]}"


def test_peer_percentile_by_hand():
    for g in rows("select * from peer where code = 'F2b' and n >= 30 order by n desc limit 5") + rows("select * from peer where code = 'F2b' and n >= 30 order by n limit 5"):
        days = sorted(r["d"] for r in rows("select clear_days d from tender where peer_group = ? and clear_days is not null", [g["key"]]))
        spot = 0.05 * (len(days) - 1)
        low = int(spot)
        assert len(days) == g["n"] and days[low] + (days[min(low + 1, len(days) - 1)] - days[low]) * (spot - low) == pytest.approx(g["p5"])


def test_every_price_gap_matches_a_separate_calculation():
    """F3 for both states, recalculated from the raw records without engine/ or pipeline/."""
    from collections import defaultdict
    from statistics import quantiles
    number = lambda x: float(x) if x not in (None, "") else 0.0  # noqa: E731
    group = {r["ocid"]: (r["state"], r["method"], r["fy"]) for r in rows("select ocid, state, method, fy from tender")}
    ratio, groups = {}, defaultdict(list)
    for r in rows("select ocid, source, raw from raw_record"):
        raw = json.loads(r["raw"])
        if r["source"] == "assam":
            values, awards = raw["tender"][0].get("value") or [{}], [a.get("value") or [{}] for a in raw.get("awards") or []]
            estimate, awards = number(values[0].get("amount")), [number(a[0].get("amount")) for a in awards]
        else:
            estimate, awards = number(raw["tender"].get("tender/value/amount")), [number(a.get("awards/0/value/amount")) for a in raw["awards"]]
        if len(awards) == 1 and awards[0] > 0 and estimate > 0 and 0.1 <= awards[0] / estimate <= 10 and all(group[r["ocid"]]):
            band = sum(estimate >= top for top in (25e5, 1e7, 5e7))
            ratio[r["ocid"]] = (awards[0] / estimate, (*group[r["ocid"]], band))
            groups[ratio[r["ocid"]][1]].append(awards[0] / estimate)
    fences = {}
    for g, all_ in groups.items():
        if len(all_) >= 30:
            q1, _, q3 = quantiles(all_, method="inclusive")
            fences[g] = (q1 - 1.5 * (q3 - q1), q3 + 1.5 * (q3 - q1))
    saved = {r["ocid"]: r["state"] for r in rows("select ocid, state from indicator where code = 'F3'")}
    wrong = []
    for ocid, state in saved.items():
        x, g = ratio.get(ocid, (None, None))
        low, high = fences.get(g, (None, None))
        want = "CANNOT_COMPUTE" if low is None else "TRIGGERED" if x <= low or x >= high else "NOT_TRIGGERED"
        # A ratio sitting on the fence can fall either way in the last decimal.
        if state != want and not (low is not None and min(abs(x - low), abs(x - high)) < 1e-9):
            wrong.append((ocid, state, want, x))
    assert not wrong and len(ratio) > 7000, f"{len(wrong)} differ, e.g. {wrong[:3]}"


def test_every_cancellation_matches_a_separate_reading():
    """F7 worked out again with plain word lists, straight from the two raw files."""
    import gzip
    from pathlib import Path
    path = Path(__file__).parents[1] / "data" / "raw" / "ocp131.jsonl.gz"
    with gzip.open(path, "rt", encoding="utf-8") as f:
        stage = {t["id"]: t.get("stage") for t in (json.loads(line)["tender"] for line in f)}
    saved = {r["ocid"]: r["state"] for r in rows("select ocid, state from indicator where code = 'F7'")}
    wrong, agree = [], [0, 0]
    for r in rows("select ocid, raw from raw_record where source = 'assam'"):
        t = json.loads(r["raw"])["tender"][0]
        change = (t.get("amendments") or [None])[0]
        text = ((change or {}).get("description") or "").lower()
        ended = stage.get(t["id"]) in ("Cancelled", "Retender")
        if ended or change and change.get("rationale"):
            want = "TRIGGERED"
        elif change or day_first(t["datePublished"]) < date(2021, 5, 1):
            want = "CANNOT_COMPUTE"
        else:
            want = "NOT_TRIGGERED"
        if saved[r["ocid"]] != want:
            wrong.append((r["ocid"], saved[r["ocid"]], want, text[:60]))
        if change and change.get("rationale") and t["id"] in stage and day_first(change["date"]) < date(2022, 8, 1):
            agree[ended] += 1
    assert not wrong, f"{len(wrong)} differ, e.g. {wrong[:4]}"
    assert agree[1] / sum(agree) > 0.99, agree  # OCP 131 backs the reading wherever its copy is recent enough


def test_reissue_links_are_one_to_one_and_in_order():
    links = rows("""select r.*, a.org = b.org same_org, lower(a.title) = lower(b.title) same_title, date_diff('day', a.amended, b.published) gap, a.amendment
        from reissue r join tender a on a.ocid = r.ocid join tender b on b.ocid = r.next_ocid""")
    assert len(links) > 800 and len({x["ocid"] for x in links}) == len({x["next_ocid"] for x in links}) == len(links)
    assert all(x["same_org"] and 0 <= x["days"] == x["gap"] <= 365 and x["amendment"] for x in links)


def test_record_counts_match_the_source_files():
    assert Counter({r["source"]: r["n"] for r in rows("select source, count(*) n from tender group by 1")}) == {"assam": 43669, "hp": 3791}
    assert one("select count(*) n from tender where bid_list is not null")["n"] == 9994
    assert one("select count(*) n from ledger where transformation = 'Compare bidder counts'")["n"] == 5592


def test_every_conflict_behind_a_result_is_in_the_ledger():
    assert one("""select count(*) n from indicator where reason = 'CONFLICT' and ocid not in (select ocid from ledger where status = 'CONFLICT')""")["n"] == 0
    assert one("select count(*) n from ledger where transformation = 'Compare with CPPP'")["n"] > 0


def test_no_date_contradicts_the_day_first_reading():
    assert "opposite" not in RUN["assam_date_orders"] and RUN["assam_date_orders"]["certain"] > 25000


def test_only_three_states_and_unknowns_give_a_reason():
    assert {r["state"] for r in rows("select distinct state from indicator")} <= {"TRIGGERED", "NOT_TRIGGERED", "CANNOT_COMPUTE"}
    assert one("select count(*) n from indicator where (state = 'CANNOT_COMPUTE') <> (reason is not null)")["n"] == 0
    assert one("select count(*) n from (select ocid from indicator group by 1 having count(*) <> 6)")["n"] == 0


def test_name_groups_follow_the_link_trace():
    assert one("select count(*) n from link where merged and id_a <> id_b")["n"] == 0
    assert one("select count(*) n from link l join name n on n.supplier_id in (l.id_a, l.id_b) where n.kind <> 'firm'")["n"] == 0
    # Without a registered form, one group never spans two states.
    wide = rows("select any_value(name_raw) name_raw, any_value(kind) kind from name group by supplier_id having count(distinct source) > 1")
    from pipeline.link import key
    assert wide and all(g["kind"] == "firm" and key(g["name_raw"]).company for g in wide)
    assert one("select count(*) n from (select name_raw, source from name group by 1, 2 having count(*) > 1)")["n"] == 0


def test_labels_support_the_merges():
    import csv
    from pathlib import Path
    group = {(r["name_raw"], r["source"]): r["supplier_id"] for r in rows("select name_raw, source, supplier_id from name")}
    with open(Path(__file__).parents[1] / "labels" / "firm_pairs.csv", encoding="utf-8-sig", newline="") as f:
        for r in csv.DictReader(f):
            labels = {r[c].strip().lower() for c in ("draft_ai", "person_1", "person_2")}
            assert "different" not in labels or group[r["name_a"], r["state_a"]] != group[r["name_b"], r["state_b"]], r["pair"]


def _wins():
    """Usable award value for each tender and winner, with plain loops instead of the SQL the app uses."""
    from collections import defaultdict
    who = {(r["name_raw"], r["source"]): r["supplier_id"] for r in rows("select name_raw, source, supplier_id from name")}
    t = {r["ocid"]: r for r in rows("select ocid, source, state, org, fy, estimate, supplier_id, award_count from tender")}
    got = defaultdict(float)
    for a in rows("select ocid, name_raw, value from award where value is not null"):
        if (a["name_raw"], t[a["ocid"]]["source"]) in who:
            got[a["ocid"], who[a["name_raw"], t[a["ocid"]]["source"]]] += a["value"]
    return t, {k: v for k, v in got.items() if not t[k[0]]["estimate"] or 0.1 <= v / t[k[0]]["estimate"] <= 10}


def test_every_firm_share_matches_a_separate_calculation():
    from collections import defaultdict
    t, wins = _wins()
    total, won, n, times = defaultdict(float), defaultdict(float), defaultdict(int), defaultdict(int)
    for (ocid, firm), v in wins.items():
        g = (t[ocid]["state"], t[ocid]["org"], t[ocid]["fy"])
        total[g] += v
        won[g, firm] += v
        times[g, firm] += 1
        n[g] += 1
    wrong, hits = [], 0
    for r in rows("select ocid, state, value from indicator where code = 'F4'"):
        x = t[r["ocid"]]
        g = (x["state"], x["org"], x["fy"])
        ok = x["fy"] and x["award_count"] == 1 and (r["ocid"], x["supplier_id"]) in wins and n[g] >= 10
        share = won[g, x["supplier_id"]] / total[g] if ok else None
        want = "CANNOT_COMPUTE" if not ok else "TRIGGERED" if share > 0.4 and times[g, x["supplier_id"]] >= 2 else "NOT_TRIGGERED"
        hits += want == "TRIGGERED"
        if r["state"] != want or (ok and abs(r["value"] - share) > 1e-6):
            wrong.append((r, want, share))
    assert not wrong and hits == 17, f"{len(wrong)} differ, e.g. {wrong[:3]}"


def test_buyer_concentration_matches_a_separate_calculation():
    from collections import defaultdict
    from backend.app.main import concentration
    t, wins = _wins()
    by = defaultdict(lambda: defaultdict(float))
    n = defaultdict(int)
    for (ocid, firm), v in wins.items():
        g = (t[ocid]["state"], t[ocid]["org"])
        by[g][firm] += v
        n[g] += 1
    want = {g: sum((100 * v / sum(f.values())) ** 2 for v in f.values()) for g, f in by.items() if n[g] >= 10}
    got = {(b["state"], b["org"]): b for b in concentration()["buyers"]}
    assert got.keys() == want.keys() and all(abs(got[g]["hhi"] - want[g]) < 0.01 for g in want)
    assert all(b["band"] == ("HIGH" if b["hhi"] > 1800 else "MODERATE" if b["hhi"] >= 1000 else "LOW") for b in got.values())
    assam = [b["band"] for b in got.values() if b["state"] == "Assam"]
    assert (len(assam), assam.count("HIGH"), len(got), sum(b["band"] == "HIGH" for b in got.values())) == (39, 12, 52, 14)  # quoted in docs/PITCH.md


def test_review_tiers_follow_the_written_rule():
    """Two flags on bidding time count once. No tender gets a tier from a check that could not be done."""
    from collections import defaultdict
    states = defaultdict(dict)
    for r in rows("select ocid, code, state from indicator"):
        states[r["ocid"]][r["code"]] = r["state"]
    for r in rows("select ocid, tier, flags from review"):
        s = states[r["ocid"]]
        flags = len({"time" if c in ("F2a", "F2b") else c for c, x in s.items() if x == "TRIGGERED"})
        want = "A" if flags >= 2 else "B" if flags else "UNKNOWN" if set(s.values()) == {"CANNOT_COMPUTE"} else "NONE"
        assert (r["tier"], r["flags"]) == (want, flags), r
