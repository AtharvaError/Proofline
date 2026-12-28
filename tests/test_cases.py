"""The figures quoted in docs/CASE_STUDIES.md. If one of these fails, the demo script is out of date."""
import pytest

pytest.importorskip("fastapi")
from tests.test_api import get  # noqa: E402  (skips itself when the data is not built)


def case(ocid):
    d = get(f"/api/tenders/{ocid}")
    return d, d["tender"], {x["code"]: x for x in d["indicators"]}


def used(x):
    return {i["label"]: i["value"] for i in x["inputs"]}


def test_road_repair():
    d, t, x = case("ocds-f5kvwu-2022_PWD_26636_1")
    assert (t["estimate"], t["clear_days"], t["published"][:10], t["opens"][:10], t["supplier"]) == (31535000, 4, "2022-08-17", "2022-08-22", None)
    assert x["F2a"]["state"] == x["F2b"]["state"] == "TRIGGERED" and [x["F2b"]["peer"][k] for k in ("n", "p5", "median")] == [2182, 7, 19]
    assert x["F1"]["reason"] == "CONFLICT" and list(used(x["F1"]).values()) == [1, 5, 1]
    assert get(f"/api/tenders/{t['ocid']}/indicators/F2a/replay")["verification"]["ok"]


def test_sewage_plant():
    calls = [case(f"ocds-f5kvwu-2021_UDD_21694_{n}") for n in (1, 2, 3)]
    assert [t["clear_days"] for _, t, _ in calls] == [56, 12, 22] and {t["estimate"] for _, t, _ in calls} == {114468475}
    assert len({(t["title"], t["description"], t["buyer"]) for _, t, _ in calls}) == 1
    assert [t["published"][:10] for _, t, _ in calls] == ["2021-05-13", "2021-07-09", "2021-12-25"]
    assert [used(x["F7"])["Reason for the change"] for _, _, x in calls] == ["No Bids received", "L1 quoted/revised rate is high", None]
    assert used(calls[1][2]["F7"])["Stage in OCP 131"] == "Retender"
    assert [calls[1][0][k][0]["ocid"][-1] for k in ("earlier", "later")] == ["1", "3"]
    _, third, x = calls[2]
    assert not third["triggered"] and third["award_value"] == 124553081 and round(x["F3"]["value"], 3) == 1.088
    assert [round(x["F3"]["peer"][k], 2) for k in ("low", "high")] == [0.75, 1.15] and list(used(x["F1"]).values()) == [1, 3]


def test_lift_contract():
    _, t, x = case("ocds-kjhdrl-2019_PWD_30260_2")
    assert (t["estimate"], t["award_value"], t["clear_days"], t["supplier"]) == (622564, 610113, 16, "KONE Elevator India Private Limited")
    assert t["triggered"] == ["F1"] and list(used(x["F1"]).values()) == [1, 1] and x["F2b"]["peer"]["median"] == 14
    assert x["F2a"]["reason"] == "NOT_APPLICABLE" and "valid" in x["F1"]["limitations"][0]


def test_backup_and_general_answers():
    _, t, x = case("ocds-f5kvwu-2021_TDEP_22437_1")
    assert (t["estimate"], t["award_value"]) == (1159900000, 2894500000) and x["F3"]["state"] == "TRIGGERED"
    counts = next(r for r in get("/api/indicators") if r["code"] == "F2a")["counts"]
    assert counts["TRIGGERED"] == 7952 and counts["TRIGGERED"] + counts["NOT_TRIGGERED"] == 11831
    bidders = next(c for c in get("/api/overview")["coverage"] if c["state"] == "Assam" and c["field"] == "Bidder count")
    assert round(100 * bidders["present"] / bidders["tenders"]) == 23


def test_pitch_figures():
    """docs/PITCH.md"""
    import json
    from pathlib import Path
    o = get("/api/overview")
    counts = {r["code"]: r["counts"] for r in get("/api/indicators")}
    assert o["totals"]["tenders"] == 47460 and len(counts) == 6 and counts["F3"]["TRIGGERED"] == 327
    assert round(100 * counts["F1"]["CANNOT_COMPUTE"] / 47460) == 81
    assert get("/api/tenders", state="Assam", quality="CONFLICT", size=1)["total"] == 5592
    names = json.loads((Path(__file__).parents[1] / "labels" / "accuracy.json").read_text(encoding="utf-8"))["companies"]
    assert (names["companies"], names["wrong_merges"]) == (36153, 7)
