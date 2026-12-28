"""Unit tests on small SYNTHETIC records, made up here for testing. They are never mixed with the real data."""
import copy

import pytest

from engine.indicators import evaluate, fingerprint
from pipeline.normalize import add_outside, amendment_kind, assam, normalize, ydm


def record(published="2021-13-10 10:00:00", opens="2021-25-10 11:00:00", method="Open Tender", bids=2, field=2, value=3e6, awards=(), change=None):
    return {"ocid": "synthetic-1", "tender": [{
        "id": "SYN_1", "title": "Synthetic test tender", "datePublished": published, "bidOpening": [{"date": opens}], "procurementMethod": method, "numberOfTenderers": field,
        "value": [{"amount": value}], "fiscalYear": "2021-2022", **({"amendments": [change]} if change else {}), "tenderPeriod": [{"startDate": published, "endDate": opens}]}],
        "buyer": [{"name": "Synthetic Department"}], "bids": [{"details": [{"tenderers": [{"name": f"Synthetic Firm {i} Ltd"}]} for i in range(bids)]}] if bids else [],
        "awards": [{"value": [{"amount": a}], "suppliers": [{"name": "Synthetic Firm 0 Ltd"}]} for a in awards]}


def run(code, cppp=None, peer=None, stage=None, **changes):
    return next(x for x in evaluate(add_outside(assam(record(**changes)).facts, cppp, stage), {code: peer}) if x["code"] == code)


@pytest.mark.parametrize("bids, field, cppp, state, reason", [
    (1, 1, None, "TRIGGERED", None),
    (3, 3, None, "NOT_TRIGGERED", None),
    (1, None, None, "TRIGGERED", None),
    (0, 1, None, "TRIGGERED", None),
    (1, 4, None, "CANNOT_COMPUTE", "CONFLICT"),
    (1, 4, 1, "CANNOT_COMPUTE", "CONFLICT"),   # CPPP copies the portals, so it can't settle a conflict
    (1, 1, 1, "TRIGGERED", None),
    (2, 2, 1, "CANNOT_COMPUTE", "CONFLICT"),
    (0, None, None, "CANNOT_COMPUTE", "MISSING"),
    (0, 0, None, "CANNOT_COMPUTE", "MISSING"),  # 0 bidders is not a usable count
])
def test_single_bid(bids, field, cppp, state, reason):
    r = run("F1", cppp, bids=bids, field=field)
    assert (r["state"], r["reason"]) == (state, reason)


def test_conflict_shows_both_values():
    r = run("F1", bids=1, field=4)
    assert "Conflicting bidder counts" in r["explanation"] and {i["value"] for i in r["inputs"]} == {1, 4} and r["value"] is None


def test_direct_award_is_not_flagged_for_one_bid():
    assert run("F1", method="Single", bids=1, field=1)["reason"] == "NOT_APPLICABLE"


@pytest.mark.parametrize("published, opens, days, state", [
    ("2021-01-10 09:00:00", "2021-22-10 09:00:00", 20, "TRIGGERED"),
    ("2021-01-10 09:00:00", "2021-23-10 09:00:00", 21, "NOT_TRIGGERED"),   # exactly at the limit
    ("2021-01-10 23:59:00", "2021-02-10 00:01:00", 0, "TRIGGERED"),        # clear days ignore the clock
    ("2021-20-12 09:00:00", "2022-11-01 09:00:00", 21, "NOT_TRIGGERED"),   # across a year end
])
def test_clear_days_boundary(published, opens, days, state):
    r = run("F2a", published=published, opens=opens)
    assert (r["value"], r["state"]) == (days, state)


@pytest.mark.parametrize("changes, reason", [
    ({"method": "Limited"}, "NOT_APPLICABLE"), ({"method": "Global Tenders"}, "MISSING"),
    ({"published": "2021-31-08 09:00:00", "opens": "2021-05-09 09:00:00"}, "NOT_APPLICABLE"),  # the day before the rule began
    ({"opens": None}, "MISSING"), ({"opens": "2021-31-02 09:00:00"}, "INVALID"), ({"opens": "2021-13-10 18:00:00"}, "INVALID"),
])
def test_rule_is_not_applied_where_it_does_not_reach(changes, reason):
    r = run("F2a", **changes)
    assert (r["state"], r["reason"], r["value"]) == ("CANNOT_COMPUTE", reason, None)


def test_peer_window():
    peer = {"key": "g", "n": 30, "p5": 11.0, "median": 20.0}
    assert run("F2b", peer=peer)["state"] == "TRIGGERED"                       # 11 clear days, tie counts
    assert run("F2b", peer={**peer, "p5": 10.9})["state"] == "NOT_TRIGGERED"
    assert run("F2b", peer={**peer, "n": 29})["reason"] == "FEW_PEERS"
    assert run("F2b", peer=None, value=0)["reason"] == "MISSING"


GROUP = {"key": "g", "n": 30, "q1": 0.9, "median": 0.95, "q3": 1.0}  # usual range by hand: 0.9 - 0.15 = 0.75 to 1.0 + 0.15 = 1.15


@pytest.mark.parametrize("award, state", [
    (3_450_000, "TRIGGERED"),      # exactly 1.15, the published rule includes the fence
    (3_449_000, "NOT_TRIGGERED"), (3_000_000, "NOT_TRIGGERED"), (2_251_000, "NOT_TRIGGERED"),
    (2_249_000, "TRIGGERED"),
])
def test_price_gap_fences(award, state):
    r = run("F3", peer=GROUP, awards=[award])
    assert (r["state"], r["value"]) == (state, award / 3e6) and "₹30,00,000" in r["calculation"]


@pytest.mark.parametrize("changes, reason", [
    ({"awards": []}, "MISSING"), ({"awards": [0]}, "INVALID"), ({"awards": [3e6], "value": None}, "MISSING"), ({"awards": [3e6], "value": 0}, "INVALID"),
    ({"awards": [1.5e6, 1.5e6]}, "NOT_APPLICABLE"),
    ({"awards": [29.7]}, "INVALID"), ({"awards": [3.1e7]}, "INVALID"),  # lakh, or a slip in the estimate
])
def test_price_gap_refuses_values_it_cannot_compare(changes, reason):
    r = run("F3", peer=GROUP, **changes)
    assert (r["state"], r["reason"], r["value"]) == ("CANNOT_COMPUTE", reason, None)


def test_price_gap_needs_enough_similar_tenders():
    assert run("F3", peer={**GROUP, "n": 29}, awards=[3e6])["reason"] == "FEW_PEERS"
    assert run("F3", peer=None, awards=[3e6], method="Auction")["reason"] == "MISSING"


REASON = "Due to admistrative reasons/issues"  # spelled as in the source


@pytest.mark.parametrize("text, reason, kind, how", [
    ("Cancellation of Tender", REASON, "cancelled", "REPAIRED"), ("CENCEL TENDER", REASON, "cancelled", "REPAIRED"), ("Calcellation", None, "cancelled", "REPAIRED"),
    ("Cancelled the tender and retender done.", REASON, "cancelled", "REPAIRED"),
    ("RETENDER", REASON, "re-tendered", "REPAIRED"), ("Re e-tender corrigendum", REASON, "re-tendered", "REPAIRED"),
    ("Extension of bid submission date", "Minimum Bids Not Received", "cancelled or re-tendered", "INFERRED"),
    ("As per DBC minutes", REASON, "cancelled or re-tendered", "INFERRED"),
    ("Works in PWD Circle, Cancer Hospital", None, None, "FLAGGED"), ("", None, None, "FLAGGED"), (None, None, None, "FLAGGED"),
])
def test_change_wording(text, reason, kind, how):
    assert amendment_kind(text, reason) == (kind, how)


def change(text, reason=REASON):
    return {"date": "2021-28-10 09:00", "description": text, "rationale": reason}


@pytest.mark.parametrize("changes, state, reason", [
    ({"change": change("Cancellation")}, "TRIGGERED", None),
    ({"change": change("Minutes")}, "TRIGGERED", None),
    ({"change": change(None, None)}, "CANNOT_COMPUTE", "MISSING"),
    ({}, "NOT_TRIGGERED", None),
    ({"stage": "AOC"}, "NOT_TRIGGERED", None),
    ({"stage": "Retender"}, "TRIGGERED", None),
    ({"published": "2021-30-04 10:00:00"}, "CANNOT_COMPUTE", "MISSING"),   # a day before changes were recorded
    ({"published": "2021-01-05 10:00:00"}, "NOT_TRIGGERED", None),
    ({"published": "2021-30-04 10:00:00", "change": change("Cancellation")}, "TRIGGERED", None),
])
def test_cancelled(changes, state, reason):
    r = run("F7", **changes)
    assert (r["state"], r["reason"]) == (state, reason)


def test_dates():
    assert ydm("2021-13-10 10:00:00")[1] == "certain" and ydm("2021-05-06 10:00:00")[0].month == 6
    assert ydm("2021-05-05")[1] == "same" and ydm("2021-05-06")[1] == "inferred"
    assert ydm("2021-10-13")[1] == "opposite" and ydm("soon") == (None, "unreadable")


def test_changes_are_logged_and_raw_is_untouched():
    raw = record(field=4, bids=1)
    before = copy.deepcopy(raw)
    rec = normalize("assam", raw)
    assert raw == before
    statuses = {(e["transformation"], e["status"]) for e in rec.ledger}
    assert ("Compare bidder counts", "CONFLICT") in statuses and ("Read as YYYY-DD-MM", "REPAIRED") in statuses


def test_fingerprint_changes_with_any_input():
    assert fingerprint(run("F1")) == fingerprint(run("F1")) != fingerprint(run("F1", bids=3, field=3))


SHARE = {"key": "Assam | Synthetic Department | 2021-2022", "n": 10, "total": 1e7, "wins": 4, "won": 4e6, "supplier": "Synthetic Firm 0 Ltd"}


@pytest.mark.parametrize("change, state, reason", [
    ({}, "NOT_TRIGGERED", None),                 # exactly 40% is not more than 40%
    ({"won": 4_000_001}, "TRIGGERED", None),
    ({"won": 9e6, "wins": 1}, "NOT_TRIGGERED", None),  # one large contract is not a pattern
    ({"won": 9e6, "wins": 2}, "TRIGGERED", None),
    ({"n": 9, "won": 9e6}, "CANNOT_COMPUTE", "FEW_PEERS"),
])
def test_firm_share_edges(change, state, reason):
    r = run("F4", peer={**SHARE, **change}, awards=[3e6])
    assert (r["state"], r["reason"]) == (state, reason)


def test_firm_share_refuses_what_it_cannot_use():
    assert run("F4", peer=SHARE)["reason"] == "MISSING"                          # no award
    assert run("F4", peer=None, awards=[3e6])["reason"] == "MISSING"             # no winner or year
    assert run("F4", peer=SHARE, awards=[29.7])["reason"] == "INVALID"           # a unit rate
    assert run("F4", peer=SHARE, awards=[1e6, 2e6])["reason"] == "NOT_APPLICABLE"
