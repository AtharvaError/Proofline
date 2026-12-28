"""Three-state indicators. Each returns TRIGGERED, NOT_TRIGGERED or CANNOT_COMPUTE, with everything needed to replay it.

`facts` maps a field name to {label, path, raw, value, source}. It is built only by pipeline/normalize.py.
"""
import hashlib
import json
from datetime import date, datetime
from pathlib import Path

import yaml

CONFIG = Path(__file__).parent.parent / "config" / "indicators.yaml"
RULES = yaml.safe_load(CONFIG.read_text(encoding="utf-8"))
CONFIG_SHA = hashlib.sha256(CONFIG.read_bytes().replace(b"\r\n", b"\n")).hexdigest()  # Git may change line endings

HIT, MISS, UNKNOWN = "TRIGGERED", "NOT_TRIGGERED", "CANNOT_COMPUTE"
# Why a result could not be computed. Kept apart from the state so there are only ever three states.
NOT_APPLICABLE, MISSING, CONFLICT, INVALID, FEW_PEERS = "NOT_APPLICABLE", "MISSING", "CONFLICT", "INVALID", "FEW_PEERS"

BANDS = [(2.5e6, "under ₹25 lakh"), (1e7, "₹25 lakh to ₹1 crore"), (5e7, "₹1 to 5 crore"), (float("inf"), "₹5 crore and above")]


def band(value):
    return next(name for top, name in BANDS if value < top) if value else None


# What is measured in each comparison group: (tender column, SQL for the figures). The pipeline and the replay both use this.
PEER_STATS = {
    "F2b": ("clear_days", f"quantile_cont(clear_days, {float(RULES['F2b']['percentile'])}) p5, median(clear_days) median"),
    "F3": ("price_ratio", "quantile_cont(price_ratio, 0.25) q1, median(price_ratio) median, quantile_cont(price_ratio, 0.75) q3"),
}


def win_sql(award, tender, name):
    """One row per supplier and tender. `counted` is the part of the award value that can be added up: an award far apart from the
    estimate is probably a unit rate or a slip. `materialized` matters: without it DuckDB pairs every tender with every name in the state."""
    limit = RULES["F3"]["scale_limit"]
    return f"""with x as materialized (select a.name_raw, a.value, t.ocid, t.source, t.estimate from {award} a join {tender} t using (ocid))
        select *, case when estimate is null or value / estimate between {1 / limit} and {limit} then value end counted from (
        select n.supplier_id, x.ocid, sum(x.value) as value, any_value(x.estimate) estimate from x join {name} n using (name_raw, source) group by all)"""


def share_sql(win, tender):
    """For each tender with a winner: what the buyer awarded that year and how much of it went to this winner. Decimals keep the sums exact."""
    money = "cast(w.counted as decimal(18, 2))"
    return f"""with w as materialized (select t.state, t.org, t.fy, w.supplier_id, count({money}) k, sum({money}) v from {win} w join {tender} t using (ocid) where t.fy is not null group by all),
        g as (select state, org, fy, sum(k)::bigint n, sum(v) total from w group by all)
        select t.ocid, concat_ws(' | ', t.state, t.org, t.fy) as key, g.n, coalesce(g.total, 0)::double total, w.k::bigint wins, coalesce(w.v, 0)::double won, t.supplier
        from {tender} t join g using (state, org, fy) join w using (state, org, fy, supplier_id)"""


def price_ratio(award, estimate, awards):
    """Award / estimate, or None when there is not exactly one award or the two are not on the same scale."""
    if awards != 1 or not award or not estimate:
        return None
    limit = RULES["F3"]["scale_limit"]
    return award / estimate if 1 / limit <= award / estimate <= limit else None


def peer_key(state, method, value, fy):
    """Comparison group for F2b and F3, or None when any part is unknown."""
    parts = [state, method, band(value), fy]
    return " | ".join(parts) if all(parts) else None


def result(code, state, explanation, used, *, reason=None, value=None, threshold=None, calculation=None, peer=None, problems=()):
    return {"code": code, "version": RULES[code]["version"], "state": state, "reason": reason, "value": value,
            "threshold": threshold, "calculation": calculation or "Not calculated", "explanation": explanation,
            "inputs": list(used), "peer": peer, "problems": list(problems)}


def as_date(x) -> date:
    return x.date() if isinstance(x, datetime) else x


def show(d):
    return f"{d.day} {d:%b %Y}"


def plural(n, word):
    return f"{n} {word}{'' if n == 1 else 's'}"


def single_bid(facts, peer=None):
    """F1. Up to three counts can exist: the bid list, the bidder-count field and CPPP. If any two disagree, nothing is computed."""
    used = [facts[k] for k in ("bid_list", "bid_field", "bid_cppp") if k in facts]
    if facts["method"]["value"] == RULES["F1"]["skip_method"]:
        return result("F1", UNKNOWN, "This check does not apply: the buyer approached one supplier by design, so one bid is expected.",
                      [*used, facts["method"]], reason=NOT_APPLICABLE)
    known = {k: facts[k]["value"] for k in ("bid_list", "bid_field", "bid_cppp") if k in facts and facts[k]["value"] is not None}
    if not known:
        return result("F1", UNKNOWN, "The source has no bid list and no bidder count for this tender.", used, reason=MISSING,
                      problems=["Bid list is missing", "Bidder count is missing"])
    if len(set(known.values())) > 1:
        said = "; ".join(f"{facts[k]['label']}: {v}" for k, v in known.items())
        return result("F1", UNKNOWN, f"Conflicting bidder counts. {said}. None is chosen.", used, reason=CONFLICT,
                      problems=[f"Conflicting bidder counts ({said})"])
    n, limit = next(iter(known.values())), RULES["F1"]["threshold"]
    hit = n == limit
    return result("F1", HIT if hit else MISS, f"The record shows {plural(n, 'bid')}.", used, value=n, threshold=limit,
                  calculation=f"{n} = {limit} is {'true' if hit else 'false'}")


def clear_days(facts):
    """(days, None, None) or (None, reason, message). Neither the publication day nor the opening day counts."""
    pub, opens = facts["published"]["value"], facts["opens"]["value"]
    for key, v in (("published", pub), ("opens", opens)):
        if v is None:
            unreadable = facts[key]["raw"] not in (None, "")
            return None, INVALID if unreadable else MISSING, f"{facts[key]['label']} is {'unreadable' if unreadable else 'missing'}"
    if as_date(opens) <= as_date(pub):
        return None, INVALID, f"Bid opening ({show(opens)}) is not after publication ({show(pub)}), so the dates are wrong in the source"
    return (as_date(opens) - as_date(pub)).days - 1, None, None


def day_sum(facts, days):
    return f"{show(facts['opens']['value'])} − {show(facts['published']['value'])} − 1 = {plural(days, 'clear day')}"


def rule_window(facts, peer=None):
    """F2a. Only where the legal rule applies: the state, the open method and the date it came into force."""
    rule, used = RULES["F2a"], [facts[k] for k in ("published", "opens", "method", "state")]
    scope, limit, pub = rule["applies_to"], rule["threshold"], facts["published"]["value"]

    def outside(why):
        return result("F2a", UNKNOWN, f"This rule does not apply: {why}.", used, reason=NOT_APPLICABLE, threshold=limit)

    if facts["state"]["value"] != scope["state"]:
        return outside(f"it covers {scope['state']} only, and no checked rule is set up for {facts['state']['value']}")
    if facts["method"]["value"] is None:
        return result("F2a", UNKNOWN, "The procurement method could not be matched to a standard code, so we can't tell whether the rule applies.",
                      used, reason=MISSING, threshold=limit, problems=["Procurement method has no standard code"])
    if facts["method"]["value"] != scope["method"]:
        return outside(f"it covers open bidding, and this tender's method is {facts['method']['raw']}")
    if pub and as_date(pub) < scope["published_from"]:
        return outside(f"it began on {show(scope['published_from'])}, and this tender was published on {show(pub)}")
    days, reason, why = clear_days(facts)
    if reason:
        return result("F2a", UNKNOWN, why + ".", used, reason=reason, threshold=limit, problems=[why])
    hit = days < limit
    return result("F2a", HIT if hit else MISS, f"By portal dates, bidders had {plural(days, 'clear day')}. The rule asks for at least {limit}.",
                  used, value=days, threshold=limit, calculation=f"{day_sum(facts, days)}; {days} < {limit} is {'true' if hit else 'false'}")


def peer_window(facts, peer=None):
    """F2b. `peer` is {key, n, p5, median}, or None."""
    rule, used = RULES["F2b"], [facts[k] for k in ("published", "opens", "method", "estimate")]
    days, reason, why = clear_days(facts)
    if reason:
        return result("F2b", UNKNOWN, why + ".", used, reason=reason, problems=[why])
    if not peer or not peer.get("key"):
        why = no_group(facts)
        return result("F2b", UNKNOWN, f"{why}, so there is no group of similar tenders to compare with.", used, reason=MISSING, value=days, problems=[why])
    n = peer.get("n") or 0
    if n < rule["min_peers"]:
        return result("F2b", UNKNOWN, f"Only {plural(n, 'similar tender')} found. At least {rule['min_peers']} are needed for a fair comparison.",
                      used, reason=FEW_PEERS, value=days, peer=peer)
    hit = days <= peer["p5"]
    return result("F2b", HIT if hit else MISS,
                  f"Bidders had {plural(days, 'clear day')}. The shortest 5% of {n:,} similar tenders had {peer['p5']:g} or fewer; the middle one had {peer['median']:g}.",
                  used, value=days, threshold=peer["p5"], peer=peer,
                  calculation=f"{day_sum(facts, days)}; {days} ≤ {peer['p5']:g} is {'true' if hit else 'false'}")


def no_group(facts):
    gaps = [facts[k]["label"] for k in ("method", "estimate") if not facts[k]["value"]] or ["Financial year"]
    return " and ".join(gaps) + " missing or not usable"


def rupees(v):
    """Indian digit grouping: 31535000 -> ₹3,15,35,000. Small amounts keep their decimals."""
    if v < 1000:
        return f"₹{v:.10g}"
    whole, tail = f"{v:.0f}"[:-3], f"{v:.0f}"[-3:]
    while whole:
        whole, tail = whole[:-2], f"{whole[-2:]},{tail}"
    return "₹" + tail


def price_gap(facts, peer=None):
    """F3. `peer` is {key, n, q1, median, q3}, or None."""
    rule, used = RULES["F3"], [facts[k] for k in ("award", "estimate", "method")]
    award, estimate, listed = facts["award"]["value"], facts["estimate"]["value"], facts["award"]["raw"]
    if isinstance(listed, list) and len(listed) > 1:
        return result("F3", UNKNOWN, f"This tender has {len(listed)} awards. The estimate may cover all of them or only one, so they can't be compared.", used, reason=NOT_APPLICABLE)
    for f in (facts["award"], facts["estimate"]):
        if f["value"] is None:
            unusable = f["raw"] not in (None, "")
            why = f"{f['label']} is {'not usable' if unusable else 'missing'}"
            return result("F3", UNKNOWN, why + ".", used, reason=INVALID if unusable else MISSING, problems=[why])
    ratio = price_ratio(award, estimate, 1)
    if ratio is None:
        why = f"The award ({rupees(award)}) and the estimate ({rupees(estimate)}) are more than {rule['scale_limit']} times apart"
        return result("F3", UNKNOWN, f"{why}. One of them is probably a unit rate, a percentage or a placeholder and not a total.", used, reason=INVALID, problems=[why])
    if not peer or not peer.get("key"):
        why = no_group(facts)
        return result("F3", UNKNOWN, f"{why}, so there is no group of similar tenders to compare with.", used, reason=MISSING, value=ratio, problems=[why])
    n = peer.get("n") or 0
    if n < rule["min_peers"]:
        return result("F3", UNKNOWN, f"Only {plural(n, 'similar tender')} found. At least {rule['min_peers']} are needed for a fair comparison.", used, reason=FEW_PEERS, value=ratio, peer=peer)
    step = rule["fence"] * (peer["q3"] - peer["q1"])
    low, high = peer["q1"] - step, peer["q3"] + step
    peer = {**peer, "low": low, "high": high}
    above = ratio >= peer["median"]
    limit, sign = (high, "≥") if above else (low, "≤")
    hit = ratio >= high or ratio <= low
    return result("F3", HIT if hit else MISS,
                  f"The award was {ratio:.1%} of the estimate. For {n:,} similar tenders, the usual range is {low:.1%} to {high:.1%}, and the middle one was {peer['median']:.1%}.",
                  used, value=ratio, threshold=limit, peer=peer,
                  calculation=f"{rupees(award)} ÷ {rupees(estimate)} = {ratio:.4f}; {ratio:.4f} {sign} {limit:.4f} is {'true' if hit else 'false'}")


def firm_share(facts, peer=None):
    """F4. `peer` is {key, n, total, wins, won, supplier}, or None. The names come from the provisional name links."""
    rule, used = RULES["F4"], [facts[k] for k in ("award", "estimate", "published")]
    award, estimate, listed = facts["award"]["value"], facts["estimate"]["value"], facts["award"]["raw"]
    if isinstance(listed, list) and len(listed) > 1:
        return result("F4", UNKNOWN, f"This tender has {len(listed)} awards, so it has no single winner to check.", used, reason=NOT_APPLICABLE)
    if award is None:
        unusable = listed not in (None, "")
        why = f"Award value is {'not usable' if unusable else 'missing'}"
        return result("F4", UNKNOWN, why + ".", used, reason=INVALID if unusable else MISSING, problems=[why])
    if estimate and price_ratio(award, estimate, 1) is None:
        why = f"The award ({rupees(award)}) and the estimate ({rupees(estimate)}) are more than {RULES['F3']['scale_limit']} times apart"
        return result("F4", UNKNOWN, f"{why}. One of them is probably a unit rate, a percentage or a placeholder and not a total.", used, reason=INVALID, problems=[why])
    if not peer:
        return result("F4", UNKNOWN, "The winner or the financial year is missing.", used, reason=MISSING, problems=["Winner or financial year is missing"])
    if peer["n"] < rule["min_awards"]:
        return result("F4", UNKNOWN, f"This buyer has only {plural(peer['n'], 'usable award')} that year. At least {rule['min_awards']} are needed for a fair share.", used, reason=FEW_PEERS, peer=peer)
    share, limit = peer["won"] / peer["total"], rule["threshold"]
    over, many = share > limit, peer["wins"] >= rule["min_wins"]
    hit = over and many
    one_only = " That is one large contract, not a pattern, so it is not flagged." if over and not many else ""
    return result("F4", HIT if hit else MISS, f"{peer['supplier']} won {rupees(peer['won'])} of the {rupees(peer['total'])} this buyer awarded that year: {share:.1%}, in {peer['wins']} of {peer['n']} awards.{one_only}",
                  used, value=share, threshold=limit, peer=peer, calculation=f"{rupees(peer['won'])} ÷ {rupees(peer['total'])} = {share:.1%}; {share:.1%} > {limit:.0%} is {'true' if over else 'false'}" + (f"; {peer['wins']} ≥ {rule['min_wins']} awards is {'true' if many else 'false'}" if over else ""))


CANCELLED, RETENDERED, EITHER = "cancelled", "re-tendered", "cancelled or re-tendered"
STAGES = {"Cancelled": CANCELLED, "Retender": RETENDERED}  # OCP 131's words


def cancelled(facts, peer=None):
    """F7. The amendment record in the Assam file, with OCP 131's stage as a second source."""
    if "amendment" not in facts:
        return result("F7", UNKNOWN, "This source has no record of cancellations or changes.", [facts["published"]], reason=MISSING, problems=["Amendment record is missing"])
    used = [facts[k] for k in ("amendment", "amendment_reason", "amended", "ocp_stage", "published") if k in facts]
    kind, why, on, pub = (facts[k]["value"] for k in ("amendment", "amendment_reason", "amended", "published"))
    stage = facts["ocp_stage"]["value"] if "ocp_stage" in facts else None
    if kind or stage in STAGES:
        said = f"A change dated {show(on)} records" if kind and on else "A change records"
        text = f"{said} that this tender was {kind}." if kind else f"The Assam file has no such record, but OCP 131 lists this tender as {stage}."
        text += f" Reason given: {why}." if kind and why else ""
        text += f" OCP 131 also lists it as {stage}." if kind and stage in STAGES else ""
        return result("F7", HIT, text, used, calculation=f"{kind or STAGES[stage]}: cancelled or re-tendered is true")
    if facts["amended"]["raw"]:
        return result("F7", UNKNOWN, "A change is recorded, but not what it was.", used, reason=MISSING, problems=["The change has no reason or description"])
    if pub is None or as_date(pub) < RULES["F7"]["recorded_from"]:
        start = RULES["F7"]["recorded_from"]
        return result("F7", UNKNOWN, f"This file records cancellations only for tenders published from about {start:%B %Y}, so a missing record says nothing here.", used,
                      reason=MISSING, problems=["Published before changes were recorded"])
    return result("F7", MISS, "No cancellation or re-tender is recorded in this data.", used,
                  calculation="no change recorded: cancelled or re-tendered is false")


ENGINE = {"F1": single_bid, "F2a": rule_window, "F2b": peer_window, "F3": price_gap, "F4": firm_share, "F7": cancelled}
assert list(ENGINE) == list(RULES), "config/indicators.yaml and ENGINE must list the same indicators"


def evaluate(facts, peers=None):
    """`peers` maps an indicator code to the figures of this tender's comparison group."""
    return [fn(facts, (peers or {}).get(code)) for code, fn in ENGINE.items()]


def fingerprint(r) -> str:
    """Hash of a result. Two runs that agree on every input and output give the same value."""
    return hashlib.sha256(json.dumps(r, sort_keys=True, default=str, ensure_ascii=False).encode()).hexdigest()
