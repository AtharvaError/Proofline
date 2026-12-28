"""Measure how accurate the firm-name links are.

  python scripts/link_accuracy.py sheet   write labels/firm_pairs.csv (never overwrites one that exists)
  python scripts/link_accuracy.py score   score the rules against the labels and against registered companies

The sheet does not say which rule fired, so labelling is blind. Labels: same, different, unsure.
"""
import csv
import json
import random
import sys
from collections import Counter
from itertools import combinations
from pathlib import Path

import duckdb
import yaml
from rapidfuzz import fuzz

ROOT = Path(__file__).parent.parent
sys.path.insert(0, str(ROOT))
from pipeline.link import AUTO, candidates, compare, key, link  # noqa: E402

DATA, SHEET, OUT = ROOT / "data" / "processed", ROOT / "labels" / "firm_pairs.csv", ROOT / "labels" / "accuracy.json"
LABELLERS = ("draft_ai", "person_1", "person_2")


def sql(text):
    return duckdb.sql(text).fetchall()


def firms():
    """One entry per cleaned name (and state, unless it is a registered company form), with its tenders and buyers."""
    out = {}
    # The first step is materialised on purpose. Without it DuckDB pairs every tender with every name in the state.
    for name, source, ocid, buyer in sql(f"""with x as materialized (select b.name_raw, t.source, t.ocid, t.org from
            (select ocid, name_raw from '{DATA}/bid.parquet' union select ocid, name_raw from '{DATA}/award.parquet') b join '{DATA}/tender.parquet' t using (ocid))
            select x.* from x join '{DATA}/name.parquet' n on n.name_raw = x.name_raw and n.source = x.source where n.kind = 'firm' order by 1, 2, 3"""):
        k = key(name)
        f = out.setdefault((k.plain, "" if k.company else source), {"names": set(), "tenders": set(), "buyers": Counter()})
        f["names"].add((name, source))
        f["tenders"].add(ocid)
        f["buyers"][buyer] += 1
    return list(out.values())


def sheet():
    if SHEET.exists():
        sys.exit(f"{SHEET} already exists. Move it away first, so nobody's labels are lost.")
    rng, groups = random.Random(2027), firms()
    keys = [key(min(g["names"])[0]) for g in groups]
    fired = {(i, j) for i, j in candidates(keys) if compare(keys[i], keys[j])}
    # Look-alikes no rule links: the place where missed links would hide.
    text = [" ".join(k.words) for k in keys]
    near = [(i, j) for i, j in combinations(range(len(keys)), 2) if (i, j) not in fired
            and ((len(keys[i].core) >= 5 and len(keys[j].core) >= 5 and fuzz.ratio(keys[i].core, keys[j].core, score_cutoff=78))
                 or fuzz.ratio(text[i], text[j], score_cutoff=88))]
    spelled = [(*sorted(g["names"])[:2], i) for i, g in enumerate(groups) if len(g["names"]) > 1]
    pairs = [(min(groups[i]["names"]), min(groups[j]["names"]), i, j, 1) for i, j in fired]
    pairs += [(min(groups[i]["names"]), min(groups[j]["names"]), i, j, len(near) / 110) for i, j in rng.sample(near, 110)]
    pairs += [(a, b, i, i, len(spelled) / 40) for a, b, i in rng.sample(spelled, 40)]
    rng.shuffle(pairs)
    SHEET.parent.mkdir(exist_ok=True)
    with open(SHEET, "w", newline="", encoding="utf-8-sig") as f:
        w = csv.writer(f)
        w.writerow(["pair", "name_a", "state_a", "name_b", "state_b", "tenders_a", "tenders_b", "same_tender", "buyers_a", "buyers_b", "weight", *LABELLERS, "note"])
        for n, (a, b, i, j, weight) in enumerate(pairs, 1):
            tops = ["; ".join(x for x, _ in groups[k]["buyers"].most_common(2)) for k in (i, j)]
            both = "" if i == j else len(groups[i]["tenders"] & groups[j]["tenders"])
            w.writerow([n, *a, *b, len(groups[i]["tenders"]), len(groups[j]["tenders"]), both, *tops, round(weight, 3), "", "", "", ""])
    print(f"{len(pairs)} pairs: {len(fired)} where a rule fired, 110 of {len(near)} look-alikes with no rule, 40 of {len(spelled)} identical after cleaning")


def wilson(hit, n):
    """95% range for a share. Honest for small samples."""
    if not n:
        return None
    z, p = 1.96, hit / n
    mid, half = p + z * z / (2 * n), z * ((p * (1 - p) + z * z / (4 * n)) / n) ** 0.5
    return [round(max(0.0, (mid - half) / (1 + z * z / n)), 3), round(min(1.0, (mid + half) / (1 + z * z / n)), 3)]


def against_labels(rows, column):
    """Score the stored groups against one column of labels."""
    group = {(n, s): i for n, s, i in sql(f"select name_raw, source, supplier_id from '{DATA}/name.parquet' where kind = 'firm'")}
    got = [(r[column].strip().lower(), group[r["name_a"], r["state_a"]] == group[r["name_b"], r["state_b"]], float(r["weight"]), r) for r in rows if r[column].strip()]
    if bad := {g[0] for g in got} - {"same", "different", "unsure"}:
        sys.exit(f"Labels must be same, different or unsure. Found: {sorted(bad)}")
    spelled = [g for g in got if key(g[3]["name_a"]).plain != key(g[3]["name_b"]).plain]  # leave out names that differ only in spacing and case
    merged = Counter(label for label, joined, *_ in spelled if joined)
    looked = [g for g in got if g[2] > 1 and key(g[3]["name_a"]).plain != key(g[3]["name_b"]).plain]
    return {
        "labelled_by": column, "pairs": len(got), "labels": dict(Counter(g[0] for g in got)),
        "merges_between_spellings": sum(merged.values()), "merged_same": merged["same"], "merged_different": merged["different"], "merged_unsure": merged["unsure"],
        "precision": round(merged["same"] / max(1, merged["same"] + merged["different"]), 3), "precision_range": wilson(merged["same"], merged["same"] + merged["different"]),
        "precision_if_unsure_is_wrong": round(merged["same"] / max(1, sum(merged.values())), 3),
        "same_total": sum(g[0] == "same" for g in spelled), "same_found": sum(g[0] == "same" and g[1] for g in spelled),
        "recall": round(sum(g[0] == "same" and g[1] for g in spelled) / max(1, sum(g[0] == "same" for g in spelled)), 3),
        "missed": [[g[3]["name_a"], g[3]["name_b"]] for g in spelled if g[0] == "same" and not g[1]],
        "lookalikes_checked": len(looked), "lookalikes_same": (alike := sum(g[0] == "same" for g in looked)), "lookalikes_range": wilson(alike, len(looked)), "lookalikes_in_data": round(sum(g[2] for g in looked)),
    }


def kappa(rows, a, b):
    """Agreement between two people beyond chance."""
    both = [(r[a].strip().lower(), r[b].strip().lower()) for r in rows if r[a].strip() and r[b].strip()]
    if not both:
        return None
    seen, left, right = sum(x == y for x, y in both) / len(both), Counter(x for x, _ in both), Counter(y for _, y in both)
    chance = sum(left[k] * right[k] for k in left) / len(both) ** 2
    return {"pairs": len(both), "kappa": round((seen - chance) / (1 - chance), 3) if chance < 1 else 1.0}


def against_companies():
    """CPPP's file gives registered companies their official number (CIN). Two numbers are two companies, so any merge is wrong."""
    path = ROOT / "data" / "raw" / yaml.safe_load((ROOT / "config" / "sources.yaml").read_text(encoding="utf-8"))["cppp"]["file"]
    con = duckdb.connect()
    con.execute(f"create table c as select distinct bidder_as_recorded written, identity_rule rule, cin, registered_name name from read_csv('{path.as_posix()}', all_varchar=true, header=true) where cin is not null")
    companies = con.execute("select cin, any_value(name) from c group by 1 order by 1").fetchall()
    _, links = link([n for _, n in companies], near=False)
    wrong = [x for x in links if x["merged"]]
    # The publisher matched these spellings to a company by name, so this checks agreement with their method, not truth.
    same = con.execute("select written, name from c where rule in ('exact_name', 'same_name_ignoring_spacing_punctuation_abbreviations') order by all").fetchall()
    found = sum(compare(key(a), key(b)) in AUTO for a, b in same)
    return {"companies": len(companies), "wrong_merges": len(wrong), "examples": [[companies[x["a"]][1], companies[x["b"]][1]] for x in wrong[:10]],
            "spellings": len(same), "spellings_linked": found, "agreement": round(found / len(same), 3)}


def score():
    with open(SHEET, encoding="utf-8-sig", newline="") as f:
        rows = list(csv.DictReader(f))
    used = [c for c in LABELLERS if any(r[c].strip() for r in rows)]
    result = {"labels": [against_labels(rows, c) for c in used], "people_agree": kappa(rows, "person_1", "person_2"), "companies": against_companies()}
    OUT.write_text(json.dumps(result, indent=2, ensure_ascii=False), encoding="utf-8")
    print(json.dumps(result, indent=2, ensure_ascii=False))


if __name__ == "__main__":
    {"sheet": sheet, "score": score}.get(sys.argv[1] if len(sys.argv) > 1 else "", lambda: sys.exit(__doc__))()
