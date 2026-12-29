"""Every sentence the checks and the RTI drafts can produce has Hindi in frontend/src/hi.json."""
import json
import re
from pathlib import Path

from tests.test_api import rows  # noqa: E402  (first: it skips this file when the data is not built)

from backend.app.brief import RTI, draft
from engine.indicators import RULES

WORDS = json.loads((Path(__file__).parents[1] / "frontend" / "src" / "hi.json").read_text(encoding="utf-8"))
WORDS.update(json.loads((Path(__file__).parents[1] / "frontend" / "src" / "hi-investigations.json").read_text(encoding="utf-8")))
GAPS = [re.compile("^" + re.sub(r"\\\{\d\\\}", "(.+?)", re.sub(r"\\\{\d\\#\\\}", r"([₹]?[\\d,.]+%?)", re.escape(k))) + "$", re.S) for k in WORDS if re.search(r"\{\d#?\}", k)]


def has(text):
    """The same search as frontend/src/lang.ts: the whole text, then "Name: value", then sentence by sentence."""
    text = text.strip()
    if text in WORDS or any(g.match(text) for g in GAPS) or (": " in text and text.split(": ", 1)[0] in WORDS):
        return True
    return any(has(text[:m.start() + 1]) and has(text[m.end():]) for m in re.finditer(r"[.?!] (?=[A-Z\d₹])", text))


def test_check_results_are_covered():
    said = {r[k] for r in rows("select distinct explanation, calculation from indicator") for k in ("explanation", "calculation")}
    missing = [s for s in said if not has(s)]
    assert not missing, f"{len(missing)} of {len(said)}, e.g. {missing[:5]}"


def test_names_questions_and_formulas_are_covered():
    said = [r[k] for r in RULES.values() for k in ("name", "question", "why", "formula", "rule_kind", "rule")] + [x for r in RULES.values() for x in r["limitations"] + r["required_fields"]]
    said += [r["question"] for r in RTI["requests"].values()] + [x for r in RTI["requests"].values() for x in r["records"]] + RTI["always"]
    assert not [s for s in said if not has(s)]


def test_repairs_and_name_links_are_covered():
    from pipeline.link import ORG, WHY
    said = {r[k] for r in rows("select distinct transformation, reason from ledger") for k in ("transformation", "reason")} | set(WHY.values()) | set(ORG.values())
    assert not [s for s in said if not has(s)][:5]


def test_summaries_and_messages_are_covered():
    from backend.app import main
    for ocid in [r["ocid"] for r in rows("select ocid from tender using sample 60 rows (reservoir, 7)")]:
        t, found = main.get_tender(ocid), main.stored(ocid)
        assert has(main.summary(t, found)), main.summary(t, found)
    code = "".join((Path(main.__file__).parent / f"{f}.py").read_text(encoding="utf-8") for f in ("main", "cases", "network"))
    said = [re.sub(r"\{.*?\}", "7", x) for x in re.findall(r'HTTPException\(\d+, f?"(.*?)"\)', code)] + re.findall(r'record\(con, case_id, "(.*?)"', code)
    assert len(said) > 12 and not [s for s in said if not has(s) and s != "No such endpoint"]


def test_brief_and_comparison_labels_are_covered():
    from backend.app import brief
    code = Path(brief.__file__).read_text(encoding="utf-8")
    labels = re.findall(r'(?:put\(\w+|fact\()(?:, )?"(.*?)"', code) + [brief.NOTICE]
    assert len(labels) > 18 and not [x for x in labels if not has(x)]


def test_rti_letters_are_covered():
    """Only the lines that hold an office or a department stay as the source wrote them."""
    for ocid in ("ocds-f5kvwu-2022_PWD_26636_1", rows("select ocid from tender where source = 'hp' order by ocid limit 1")[0]["ocid"]):
        d = draft(ocid)
        lines = [x for x in (d["before"].split("\n\n", 1)[1] + "\n" + d["after"]).split("\n") if x.strip()] + [d["fee"], d["how"]]
        assert not [x for x in lines if not has(x)]


def test_the_sources_own_words_are_never_changed():
    """A tender's title, a buyer, a firm or a place must not look like one of our sentences.
    A title that is exactly a known word, such as "Consultancy", may be shown in Hindi."""
    own = {r["v"] for r in rows("""select title v from tender union select buyer from tender union select org from tender union select office from tender
        union select display from name where kind = 'firm' union select place from tender""") if r["v"]}
    changed = [x for x in own if x.strip() not in WORDS and has(x)]
    assert not changed, f"{len(changed)}, e.g. {changed[:12]}"


def test_gaps_are_kept():
    for en, hi in WORDS.items():
        assert set(re.findall(r"\{\d#?\}", hi)) <= set(re.findall(r"\{\d#?\}", en)), en
