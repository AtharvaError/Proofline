"""Evidence Replay. The steps come from the stored calculation. The check recalculates from the raw record and compares."""
import hashlib
import json

from engine.indicators import CONFIG_SHA, PEER_STATS, RULES, evaluate, fingerprint, share_sql
from pipeline.normalize import add_outside, normalize

from .store import RUN, one, rows


def stored(ocid, code=None):
    found = rows("select * exclude (ocid) from indicator where ocid = ?" + (" and code = ?" if code else "") + " order by code", [ocid, *([code] if code else [])])
    for r in found:
        r.update({k: json.loads(r[k]) for k in ("inputs", "peer", "problems")})
        rule = RULES[r["code"]]
        r.update(name=rule["name"], question=rule["question"], why=rule["why"], formula=rule["formula"], unit=rule["unit"], rule=rule["rule"], rule_url=rule["rule_url"],
                 rule_kind=rule["rule_kind"], required_fields=rule["required_fields"], limitations=rule["limitations"])
    return found


def raw_of(ocid):
    return one("select source, position, sha256, raw from raw_record where ocid = ?", [ocid])


def cppp_count(ocid):
    return one("select case when count(distinct bids) = 1 then min(bids) end n from cppp where ocid = ? and bids is not null", [ocid])["n"]


def ocp_stage(ocid):
    return (one("select stage from ocp131 where ocid = ?", [ocid]) or {}).get("stage")


def verify(ocid, code, saved):
    """Start again from the raw record: hash it, clean it, rebuild the comparison group, recalculate, compare fingerprints."""
    rec_row = raw_of(ocid)
    raw_ok = hashlib.sha256(rec_row["raw"].encode()).hexdigest() == rec_row["sha256"]
    rec = normalize(rec_row["source"], json.loads(rec_row["raw"]))
    peer = None
    if code == "F4":
        peer = one(f"select * exclude (ocid) from ({share_sql('win', 'tender')}) where ocid = ?", [ocid])
    elif saved["peer"]:
        column, figures = PEER_STATS[code]
        g = one(f"select count(*) n, {figures} from tender where peer_group = ? and {column} is not null", [saved["peer"]["key"]])
        peer = {"key": saved["peer"]["key"], **(g if g["n"] else {"n": 0})}
    again = next(x for x in evaluate(add_outside(rec.facts, cppp_count(ocid), ocp_stage(ocid)), {code: peer}) if x["code"] == code)
    checks = [
        {"name": "Stored record matches its SHA-256 fingerprint", "ok": raw_ok},
        {"name": "Rules file is the one used for the stored result", "ok": CONFIG_SHA == RUN["rules_sha256"]},
        {"name": "Recalculated result matches the stored result", "ok": fingerprint(again) == saved["fingerprint"]},
    ]
    return {"ok": all(c["ok"] for c in checks), "checks": checks, "stored": {"state": saved["state"], "value": saved["value"], "fingerprint": saved["fingerprint"]},
            "recalculated": {"state": again["state"], "value": again["value"], "fingerprint": fingerprint(again)}}


def replay(ocid, code):
    saved = stored(ocid, code)[0]
    rec, src = raw_of(ocid), {s["key"]: s for s in RUN["sources"]}
    fields = [i["path"] for i in saved["inputs"]]
    repairs = rows("select field, original, normalized, transformation, status, reason, version from ledger where ocid = ? and list_contains(?, field) order by field", [ocid, fields])
    source = src[rec["source"]]
    peer = saved["peer"]
    return {
        "ocid": ocid, "indicator": saved,
        "steps": [
            {"key": "record", "title": "Original record", "data": {"ocid": ocid, "source": source["title"], "file": source["file"], "position": rec["position"] + 1,
                                                                   "record_sha256": rec["sha256"], "file_sha256": source["sha256"], "link": source["link"], "site": source["site"], "site_name": source["site_name"], "licence": source["licence"]}},
            {"key": "fields", "title": "Fields used", "data": [{k: i[k] for k in ("label", "path", "raw", "source")} for i in saved["inputs"]]},
            {"key": "repairs", "title": "Cleaning and repairs", "data": repairs},
            {"key": "values", "title": "Clean values", "data": [{k: i[k] for k in ("label", "raw", "value")} for i in saved["inputs"]]},
            {"key": "rule", "title": "Rule and threshold", "data": {"rule": saved["rule"], "url": saved["rule_url"], "kind": saved["rule_kind"], "version": saved["version"],
                                                                     "formula": saved["formula"], "threshold": saved["threshold"], "unit": saved["unit"], "peer": peer}},
            {"key": "calculation", "title": "Calculation", "data": {"calculation": saved["calculation"], "problems": saved["problems"]}},
            {"key": "result", "title": "Result", "data": {"state": saved["state"], "reason": saved["reason"], "explanation": saved["explanation"]}},
            {"key": "limits", "title": "What this does not tell you", "data": saved["limitations"]},
        ],
        "verification": verify(ocid, code, saved),
        "run": {"processed_at": RUN["processed_at"], "normaliser_version": RUN["normaliser_version"], "rules_sha256": RUN["rules_sha256"]},
    }
