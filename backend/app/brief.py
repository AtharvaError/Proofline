"""Case briefs and RTI drafts. Both are filled from stored fields and results. Nothing is written freely.

Every line of a brief names where it comes from. An RTI draft asks for records and never mentions our indicators:
the law does not ask an applicant for reasons, and a request is not the place for claims.
"""
from pathlib import Path

import yaml

from engine.indicators import RULES, rupees, show
from pipeline.normalize import ASSAM, HP

from .replay import raw_of, stored
from .store import RUN, one, rows

RTI = yaml.safe_load((Path(__file__).parents[2] / "config" / "rti.yaml").read_text(encoding="utf-8"))
PATHS = {"assam": {**ASSAM, "title": "tender[0].title", "tender_id": "tender[0].id", "buyer": "buyer[0].name", "supplier": "awards[].suppliers[0].name"},
         "hp": {**HP, "title": "tender/title", "tender_id": "tender/id", "buyer": "buyer/name", "supplier": "awards/0/suppliers/0/name"}}
STATISTICS = ("F2b", "F3", "F4")  # compared with similar tenders. The others check a rule or a recorded event
NOTICE = "Risk indicators are not proof of corruption. A check that is not triggered does not clear a tender."


def tender_of(ocid):
    return one("""select ocid, source, tender_id, title, buyer, org, office, state, place, method_raw, published, opens, estimate, award_value, award_count, supplier, amendment, amended
        from tender where ocid = ?""", [ocid])


def key_of(x):
    return f"{x['code']}:{x['reason'] if x['state'] == 'CANNOT_COMPUTE' else x['state']}"


def question_to_ask(x):
    """A neutral question for the department. It goes on the evidence card and in the brief, never in an RTI request."""
    return RTI["requests"].get(key_of(x), {}).get("question")


def section(ocid, notes):
    t, checks, raw = tender_of(ocid), stored(ocid), raw_of(ocid)
    paths, src = PATHS[t["source"]], next(s for s in RUN["sources"] if s["key"] == t["source"])
    facts = []

    def fact(label, value, *fields):
        if value not in (None, ""):
            facts.append({"text": f"{label}: {value}", "source": f"{src['file']}, record {raw['position'] + 1}: {', '.join(paths[f] for f in fields)}"})

    fact("Tender ID", t["tender_id"], "tender_id")
    fact("Title", t["title"], "title")
    fact("Buyer", t["buyer"], "buyer")
    fact("Method", t["method_raw"], "method")
    fact("Published", t["published"] and show(t["published"]), "published")
    fact("Bids opened", t["opens"] and show(t["opens"]), "opens")
    fact("Estimated value", t["estimate"] and rupees(t["estimate"]), "estimate")
    fact("Award value" if t["award_count"] == 1 else f"Total of {t['award_count']} awards", t["award_value"] and rupees(t["award_value"]), "award")
    fact("Winner" if t["award_count"] == 1 else "Winner of the largest award", t["supplier"], "supplier")
    if t["amendment"]:
        fact("Change recorded", f"{t['amendment']} on {show(t['amended'])}" if t["amended"] else t["amendment"], "amendment", "amended")

    line = lambda x: {"text": f"{x['name']}: {x['explanation']}", "source": f"Check {x['code']}, version {x['version']}. {x['rule']}", "code": x["code"]}  # noqa: E731
    done = [x for x in checks if x["state"] != "CANNOT_COMPUTE"]
    stuck = [x for x in checks if x["state"] == "CANNOT_COMPUTE"]
    guessed = rows("select field, original, normalized, reason from ledger where ocid = ? and status = 'INFERRED' order by field", [ocid])
    asked = [RTI["requests"][k] | {"code": x["code"]} for x in checks if (k := key_of(x)) in RTI["requests"]]
    outside = sorted({i["source"] for x in checks for i in x["inputs"]} - {t["source"]})
    return {
        "ocid": ocid, "title": t["title"], "facts": facts,
        "checks": [{**line(x), "state": x["state"]} for x in done if x["code"] not in STATISTICS],
        "statistics": [{**line(x), "state": x["state"]} for x in done if x["code"] in STATISTICS],
        "missing": [line(x) for x in stuck if x["reason"] in ("MISSING", "FEW_PEERS")],
        "unresolved": [line(x) for x in stuck if x["reason"] in ("CONFLICT", "INVALID")]
                      + [{"text": f"{g['original']} was read as {g['normalized']}. {g['reason']}", "source": f"Data-quality ledger: {g['field']}"} for g in guessed],
        "questions": [{"text": a["question"], "source": f"Follows from check {a['code']}", "code": a["code"]} for a in asked],
        "notes": notes,
        "sources": [{"text": f"{src['title']}. Licence: {src['licence']}. Record {raw['position'] + 1}, SHA-256 {raw['sha256']}", "source": src["link"]}]
                   + [{"text": f"{s['title']}. Licence: {s['licence']}", "source": s["link"]} for s in RUN["sources"] if s["key"] in outside],
    }


def brief(case, items):
    order = dict.fromkeys(i["ocid"] for i in items)
    return {"id": case["id"], "title": case["title"], "status": case["status"], "note": case["note"], "updated": case["updated"], "notice": NOTICE, "processed_at": RUN["processed_at"],
            "tenders": [section(o, [{"text": i["note"], "about": RULES[i["code"]]["name"] if i["code"] in RULES else "This tender"} for i in items if i["ocid"] == o and i["note"]]) for o in order]}


def compare(case, items):
    """The same rows for every tender in the case. Values are shown as they are; nothing is ranked or scored."""
    tenders, rows_, checks = [], {}, {}

    def put(table, label, text, **more):
        table.setdefault(label, []).append({"text": text or "Not recorded", "known": bool(text), **more})

    for ocid in dict.fromkeys(i["ocid"] for i in items):
        t = one("select * from tender where ocid = ?", [ocid])
        found = {x["code"]: x for x in stored(ocid)}
        bids = sorted({i["value"] for i in found["F1"]["inputs"] if i["field"].startswith("bid") and i["value"] is not None})
        tenders.append({"ocid": ocid, "title": t["title"], "tender_id": t["tender_id"]})
        put(rows_, "Buyer", t["org"])
        put(rows_, "State", t["state"])
        put(rows_, "Category", t["category"])
        put(rows_, "Method", t["method_raw"])
        put(rows_, "Estimated value", t["estimate"] and rupees(t["estimate"]))
        put(rows_, "Published", t["published"] and show(t["published"]))
        put(rows_, "Bids opened", t["opens"] and show(t["opens"]))
        put(rows_, "Clear days to bid", None if t["clear_days"] is None else str(t["clear_days"]))
        put(rows_, "Bids recorded", f"{' or '.join(map(str, bids))}. The sources disagree" if len(bids) > 1 else str(bids[0]) if bids else None)
        put(rows_, "Award value", t["award_value"] and rupees(t["award_value"]) + (f", {t['award_count']} awards" if t["award_count"] > 1 else ""))
        put(rows_, "Award against estimate", t["price_ratio"] and f"{t['price_ratio']:.1%}")
        put(rows_, "Winner", t["supplier"] and t["supplier"] + (" (largest award)" if t["award_count"] > 1 else ""))
        put(rows_, "Change recorded", t["amendment"] and t["amendment"] + (f" on {show(t['amended'])}" if t["amended"] else ""))
        put(rows_, "Compared with", t["peer_group"])
        if not t["peer_group"]:
            rows_["Compared with"][-1]["text"] = "No group, because a value is missing"
        for code, x in found.items():
            put(checks, x["name"], x["explanation"], state=x["state"], code=code)
    table = lambda d: [{"label": k, "cells": v} for k, v in d.items()]  # noqa: E731
    return {"id": case["id"], "title": case["title"], "notice": NOTICE, "tenders": tenders, "parts": [{"name": "Tender", "rows": table(rows_)}, {"name": "Checks", "rows": table(checks)}]}


def draft(ocid):
    t, asked = tender_of(ocid), {r: None for r in RTI["always"]}
    for x in stored(ocid):
        for r in RTI["requests"].get(key_of(x), {}).get("records", []):
            asked.setdefault(r, {"code": x["code"], "name": x["name"], "reason": x["explanation"]})
    state = RTI["states"][t["state"]]
    to = [p for p in ("The State Public Information Officer", t["office"], t["buyer"], t["state"]) if p]
    about = [f"Tender ID: {t['tender_id']}", f"Title: {t['title']}"] + ([f"Published: {show(t['published'])}"] if t["published"] else []) + ([f"Estimated value: {rupees(t['estimate'])}"] if t["estimate"] else []) + ([f"Place of work: {t['place']}"] if t["place"] else [])
    return {
        "ocid": ocid, "title": t["title"], "state": t["state"], "fee": state["fee"], "how": state["how"], "source": state["source"],
        "before": "To\n" + "\n".join(dict.fromkeys(to)) + "\n\nSubject: Request for information under section 6(1) of the Right to Information Act, 2005\n\n"
                  "I am a citizen of India. Please send me copies of the records listed below. They concern this tender:\n\n" + "\n".join(about) + "\n\nRecords requested:",
        "records": [{"text": r, "because": why} for r, why in asked.items()],
        "after": "If another public authority holds any of these records, please transfer that part of this request under section 6(3) and tell me.\n\n"
                 "If any part is refused, please name the section relied on and the officer to whom I can appeal, as section 7(8) requires. Please send the parts that can be given, under section 10.\n\n"
                 "The application fee is enclosed.\n\nName: [your full name]\nAddress: [where the reply should go]\nPhone or email: [optional]\nDate: [date]\nSignature:",
    }


def rti_drafts(case, items):
    return {"id": case["id"], "title": case["title"], "guide": RTI["guide"], "drafts": [draft(o) for o in dict.fromkeys(i["ocid"] for i in items)]}
