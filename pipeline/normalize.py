"""Turn one raw record into clean fields, and write down every change.

The pipeline and the Evidence Replay check both call `normalize`, so a replay starts again from the raw record.
A repair is never silent. Ledger statuses:
  REPAIRED  the fix has only one possible reading
  INFERRED  two readings are possible; one is chosen for a stated, file-wide reason
  FLAGGED   the value is kept or left empty, not changed to a guess
  CONFLICT  two fields disagree; both are kept and neither is chosen
  INVALID   the value cannot be used
"""
import re
from datetime import datetime

from engine.indicators import CANCELLED, EITHER, RETENDERED, RULES, price_ratio

VERSION = "1.3"
REPAIRED, INFERRED, FLAGGED, CONFLICT, INVALID = "REPAIRED", "INFERRED", "FLAGGED", "CONFLICT", "INVALID"

# Source wording -> OCDS procurementMethod code. Wording that fits no single code stays unmapped on purpose.
METHODS = {"open tender": "open", "open": "open", "limited": "limited", "single": "direct"}
CATEGORY_CODES = {"goods", "works", "services"}

ASSAM = {"published": "tender[0].datePublished", "starts": "tender[0].tenderPeriod[0].startDate", "closes": "tender[0].tenderPeriod[0].endDate",
         "opens": "tender[0].bidOpening[0].date", "bid_list": "bids[].details[]", "bid_field": "tender[0].numberOfTenderers",
         "estimate": "tender[0].value[0].amount", "award": "awards[].value[0].amount", "method": "tender[0].procurementMethod", "state": "(the whole file covers Assam)",
         "amended": "tender[0].amendments[0].date", "amendment": "tender[0].amendments[0].description", "amendment_reason": "tender[0].amendments[0].rationale"}
HP = {"published": "tender/datePublished", "starts": "tender/tenderPeriod/startDate", "closes": "tender/tenderPeriod/endDate", "opens": "tender/awardPeriod/startDate",
      "bid_field": "tender/numberOfTenderers", "estimate": "tender/value/amount", "award": "awards/0/value/amount",
      "method": "tender/procurementMethod", "state": "(the whole file covers Himachal Pradesh)"}
LABELS = {"published": "Published date", "starts": "Bidding start date", "closes": "Bid closing date", "opens": "Bid opening date", "bid_list": "Bids in the bid list",
          "bid_field": "Bidder-count field", "bid_cppp": "Bids recorded by CPPP", "estimate": "Estimated value", "award": "Award value",
          "method": "Procurement method", "state": "State", "amended": "Change date", "amendment": "Recorded change", "amendment_reason": "Reason for the change",
          "ocp_stage": "Stage in OCP 131"}

CANCEL = re.compile(r"\bc[ae][a-z]{0,2}[cs]e?l|\bcanel|withdrawn", re.I)  # also calcellation, cencel, cabcellation, but not circle or cancer
AGAIN = re.compile(r"\bre[\s-]*(e[\s-]*)?(tender|bid\b|float|invit)|floating of new", re.I)


def first(x):
    return (x[0] if x else {}) if isinstance(x, list) else (x or {})


def num(x):
    try:
        v = float(x)
        return v if v == v and abs(v) != float("inf") else None
    except (TypeError, ValueError):
        return None


def whole(x):
    v = num(x)
    return int(v) if v is not None and v == int(v) and v >= 0 else None


def iso(x):
    try:
        return datetime.fromisoformat(str(x).replace("Z", "")[:19])
    except ValueError:
        return None


def ydm(text):
    """Read Assam's YYYY-DD-MM order. Returns (date, 'certain' | 'same' | 'inferred' | 'opposite' | 'unreadable')."""
    m = re.fullmatch(r"(\d{4})-(\d{2})-(\d{2})(?:[ T](\d{2}):(\d{2})(?::\d{2})?)?", str(text or "").strip())
    if not m:
        return None, "unreadable"
    y, day, month, hh, mm = (int(g or 0) for g in m.groups())
    if month > 12 and day <= 12:
        return None, "opposite"  # would prove the file is NOT year-day-month
    try:
        found = datetime(y, month, day, hh, mm)
    except ValueError:
        return None, "unreadable"
    return found, "certain" if day > 12 else "same" if day == month else "inferred"


def amendment_kind(text, reason):
    """(kind, how sure). The portal gives a reason only when a tender is cancelled or put out again, so a reason settles vague wording.
    Even notes that speak of an extension are listed as re-tenders in OCP 131."""
    text = text or ""
    if CANCEL.search(text):
        return CANCELLED, REPAIRED
    if AGAIN.search(text):
        return RETENDERED, REPAIRED
    return (EITHER, INFERRED) if reason else (None, FLAGGED)


def fiscal_year(d):
    if not d:
        return None
    y = d.year if d.month >= 4 else d.year - 1
    return f"{y}-{y + 1}"


class Record:
    """Collects the clean row, the field facts used as evidence, and the ledger entries for one tender."""

    def __init__(self, ocid, source, paths):
        self.ocid, self.source, self.paths = ocid, source, paths
        self.row, self.facts, self.ledger, self.bids, self.awards, self.date_orders = {}, {}, [], [], [], []

    def log(self, field, original, normalized, change, status, reason):
        self.ledger.append({"ocid": self.ocid, "source": self.source, "field": field, "original": None if original is None else str(original),
                            "normalized": None if normalized is None else str(normalized), "transformation": change, "status": status,
                            "reason": reason, "version": VERSION})

    def fact(self, name, raw, value):
        self.facts[name] = {"field": name, "label": LABELS[name], "path": self.paths[name], "raw": raw, "value": value, "source": self.source}
        return value

    def method(self, raw):
        code = METHODS.get(str(raw or "").strip().lower())
        if raw and code is None:
            self.log(self.paths["method"], raw, None, "Match to OCDS method code", FLAGGED, "Fits no single OCDS code. Left unmapped, not guessed")
        elif raw and code != raw:
            self.log(self.paths["method"], raw, code, "Match to OCDS method code", REPAIRED, "Source wording is not an OCDS code. The original is kept")
        return self.fact("method", raw, code)

    def estimate(self, raw):
        v = num(raw)
        if not v or v < 0:
            self.log(self.paths["estimate"], raw, None, "Check amount", INVALID if v is not None else FLAGGED,
                     "Zero or negative is not a usable estimate" if v is not None else "The source gives no estimate")
            v = None
        return self.fact("estimate", raw, v)

    def category(self, field, raw):
        fixed = re.sub(r"\s*[\ufffd\u2013\u2014]\s*", " - ", str(raw or "")).strip() or None
        if raw and fixed != raw:
            self.log(field, raw, fixed, "Standardise dash", REPAIRED, "The same category appears with different or damaged dash characters")
        return fixed

    def pincode(self, field, raw):
        m = re.fullmatch(r"([1-9]\d{5})(?:\.0)?", str(raw if raw is not None else "").strip())
        fixed = m.group(1) if m else None
        if raw not in (None, "") and str(raw) != fixed:
            self.log(field, raw, fixed, "Read as a 6-digit pincode", REPAIRED if fixed else INVALID, "Stored as a decimal number" if fixed else "Not a valid pincode")
        return fixed

    def check_order(self):
        pub, opens = self.facts["published"]["value"], self.facts["opens"]["value"]
        if pub and opens and opens.date() <= pub.date():
            self.log(self.paths["opens"], self.facts["opens"]["raw"], None, "Check date order", INVALID,
                     "Bid opening is not after publication. The dates are shown, but no bidding time is calculated")
        closes = self.facts["closes"]["value"]
        if closes and ((pub and closes < pub) or (opens and closes > opens)):
            self.log(self.paths['closes'], self.facts['closes']['raw'], closes, 'Check closing date order', INVALID,
                     'Closing precedes publication or follows opening. Dates are preserved; the scheduled window needs documentary verification')

    def finish(self, **row):
        self.check_order()
        f = {k: v["value"] for k, v in self.facts.items()}
        ratio = price_ratio(f["award"], f["estimate"], row["award_count"])
        if row["award_count"] == 1 and f["award"] and f["estimate"] and ratio is None:
            self.log(self.paths["award"], f["award"], f["award"], "Compare award with estimate", FLAGGED,
                     f"More than {RULES['F3']['scale_limit']} times apart from the estimate ({f['estimate']}), so one is probably not a total. The value is kept but not compared")
        days = (f["opens"].date() - f["published"].date()).days - 1 if f["published"] and f["opens"] and f["opens"].date() > f["published"].date() else None
        self.row = {"ocid": self.ocid, "source": self.source, **row, "method": f["method"], "method_raw": self.facts["method"]["raw"], "estimate": f["estimate"],
                    "published": f["published"], "closes": f["closes"], "opens": f["opens"], "clear_days": days, "bid_list": f.get("bid_list"),
                    "bid_field": f["bid_field"], "award_value": f["award"], "price_ratio": ratio, "state": f["state"]}
        return self


def assam(raw) -> Record:
    rec, t = Record(raw["ocid"], "assam", ASSAM), first(raw.get("tender"))
    period, item = first(t.get("tenderPeriod")), first(t.get("items"))
    place, seen = first(item.get("deliveryAddresses")), {"published": t.get("datePublished"), "starts": period.get("startDate"),
                                                          "closes": period.get("endDate"), "opens": first(t.get("bidOpening")).get("date"), "amended": first(t.get("amendments")).get("date")}
    for name, text in seen.items():
        value, order = ydm(text)
        if text:
            rec.date_orders.append(order)
            if value is None:
                rec.log(ASSAM[name], text, None, "Read as YYYY-DD-MM", INVALID, "Not a real date in this file's format")
            elif order == "certain":
                rec.log(ASSAM[name], text, value, "Read as YYYY-DD-MM", REPAIRED, f"The middle part ({text[5:7]}) can't be a month, so it is the day")
            elif order == "inferred":
                rec.log(ASSAM[name], text, value, "Read as YYYY-DD-MM", INFERRED,
                        "Day and month could be either way round. Read like every date in this file that has only one possible reading")
        rec.fact(name, text, value)

    change = first(t.get("amendments"))
    changed, how = amendment_kind(change.get("description"), change.get("rationale")) if change else (None, None)
    rec.fact("amendment", change.get("description"), changed)
    rec.fact("amendment_reason", change.get("rationale"), change.get("rationale"))
    if change:
        rec.log(ASSAM["amendment"], change.get("description"), changed, "Classify recorded change", how,
                {REPAIRED: "The wording states it", INFERRED: "The wording is vague. The portal's reason list is used only when a tender is cancelled or put out again",
                 FLAGGED: "No reason and no clear wording. Left unclassified"}[how])

    details = [d for b in raw.get("bids") or [] for d in b.get("details") or []]
    for d in details:
        for who in d.get("tenderers") or []:
            rec.bids.append({"ocid": rec.ocid, "name_raw": who.get("name"), "status": d.get("status"), "submitted": ydm(d.get("date"))[0]})
    listed = rec.fact("bid_list", len(details) or None, len(details) or None)
    stated = rec.fact("bid_field", t.get("numberOfTenderers"), whole(t.get("numberOfTenderers")) or None)
    if listed and stated and listed != stated:
        rec.log(ASSAM["bid_field"], f"field says {stated}, bid list has {listed}", None, "Compare bidder counts", CONFLICT, "Both are kept. Neither is chosen")

    written, amounts = [], []
    for a in raw.get("awards") or []:
        written.append(first(a.get("value")).get("amount"))
        amount = num(written[-1])
        amounts.append(amount if amount and amount > 0 else None)
        for s in (a.get("suppliers") or [])[:1]:
            rec.awards.append({"ocid": rec.ocid, "name_raw": s.get("name"), "value": amounts[-1]})
    rec.fact("award", written[0] if len(written) == 1 else written or None, sum(a for a in amounts if a) or None)
    if raw.get("awards") and not any(amounts):
        rec.log(ASSAM["award"], written[0], None, "Check amount", FLAGGED, "An award is listed without a usable value")
    if (kind := t.get("mainProcurementCategory")) and kind not in CATEGORY_CODES:
        rec.log("tender[0].mainProcurementCategory", kind, None, "Check OCDS category code", FLAGGED, "Holds a contract type, not goods, works or services. Shown as contract type")
    rec.fact("state", "Assam", "Assam")
    rec.method(t.get("procurementMethod"))
    rec.estimate(first(t.get("value")).get("amount"))
    awarded = first(first((raw.get("awards") or [{}])[0]).get("contractPeriod")).get("startDate")
    return rec.finish(amendment=changed, amended=rec.facts["amended"]["value"], tender_id=t.get("id"), title=t.get("title"), description=t.get("description"), buyer_raw=first(raw.get("buyer")).get("name"),
                      office=first(t.get("procuringEntity")).get("name"), category=rec.category("tender[0].items[0].classification[0].description", first(item.get("classification")).get("description")),
                      contract_type=t.get("mainProcurementCategory"), fy=t.get("fiscalYear") or fiscal_year(rec.facts["published"]["value"]), place=place.get("streetAddress"),
                      pincode=rec.pincode("tender[0].items[0].deliveryAddresses[0].postalCode", place.get("postalCode")), contract_start=ydm(awarded)[0], award_count=len(amounts),
                      contract_days=whole(first(t.get("contractPeriod")).get("durationInDays")))


def hp(raw) -> Record:
    t, awards = raw["tender"], raw["awards"]
    rec = Record(t["ocid"], "hp", HP)
    for name in ("published", "starts", "closes", "opens"):
        text = t.get(HP[name])
        value = rec.fact(name, text, iso(text))
        if text and value is None:
            rec.log(HP[name], text, None, "Read as ISO date", INVALID, "Not a real date")
    rec.fact("bid_field", t.get(HP["bid_field"]), whole(t.get(HP["bid_field"])) or None)
    written = [x.get(HP["award"]) for x in awards]
    amounts = [a if (a := num(w)) and a > 0 else None for w in written]
    rec.awards = [{"ocid": rec.ocid, "name_raw": x.get("awards/0/suppliers/0/name"), "value": v} for x, v in zip(awards, amounts)]
    rec.fact("award", written[0] if len(written) == 1 else written or None, sum(a for a in amounts if a) or None)
    if awards and not any(amounts):
        rec.log(HP["award"], written[0], None, "Check amount", FLAGGED, "An award is listed without a usable value")
    rec.fact("state", "Himachal Pradesh", "Himachal Pradesh")
    rec.method(t.get(HP["method"]))
    rec.estimate(t.get(HP["estimate"]))
    buyer = " > ".join(p.strip() for p in str(t.get("buyer/name") or "Unknown").split("||"))
    return rec.finish(amendment=None, amended=None, tender_id=str(t.get("tender/id")), title=str(t.get("tender/title") or ""), description=str(t.get("tender/description") or ""), buyer_raw=buyer,
                      office=t.get("tender/procuringEntity/name"), category=rec.category("tender/items/id", t.get("tender/items/id")), contract_type=t.get("tender/contractType"),
                      fy=fiscal_year(rec.facts["published"]["value"]), place=t.get("parties/0/address/locality"),
                      pincode=rec.pincode("parties/0/address/postalCode", t.get("parties/0/address/postalCode")), contract_start=None, award_count=len(amounts),
                      contract_days=whole(t.get("tender/contractPeriod/durationInDays")))


NORMALIZERS = {"assam": assam, "hp": hp}


def normalize(source, raw) -> Record:
    return NORMALIZERS[source](raw)


def add_outside(facts, cppp_bids=None, ocp_stage=None):
    """Attach what other sources say about the same tender: CPPP's bidder count and OCP 131's stage."""
    if cppp_bids is not None:
        facts["bid_cppp"] = {"field": "bid_cppp", "label": LABELS["bid_cppp"], "path": "cppp_awards_resolved.csv: n_bids", "raw": cppp_bids, "value": cppp_bids, "source": "cppp"}
    if ocp_stage is not None:
        facts["ocp_stage"] = {"field": "ocp_stage", "label": LABELS["ocp_stage"], "path": "ocp131.jsonl.gz: tender.stage", "raw": ocp_stage, "value": ocp_stage, "source": "ocp131"}
    return facts
