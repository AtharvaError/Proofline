"""Every sentence the checks and the RTI drafts can produce has Hindi in frontend/src/hi.json."""
import json
import re
from pathlib import Path

from tests.test_api import rows  # noqa: E402  (first: it skips this file when the data is not built)

from backend.app.brief import RTI, draft
from engine.indicators import RULES

WORDS = json.loads((Path(__file__).parents[1] / "frontend" / "src" / "hi.json").read_text(encoding="utf-8"))
GAPS = [re.compile("^" + re.sub(r"\\\{\d\\\}", "(.+?)", re.sub(r"\\\{\d\\#\\\}", r"([₹]?[\\d,.]+%?)", re.escape(k))) + "$", re.S) for k in WORDS if re.search(r"\{\d#?\}", k)]


def has(text):
    return text.strip() in WORDS or any(g.match(text.strip()) for g in GAPS)


def test_check_results_are_covered():
    said = {r[k] for r in rows("select distinct explanation, calculation from indicator") for k in ("explanation", "calculation")}
    missing = [s for s in said if not has(s)]
    assert not missing, f"{len(missing)} of {len(said)}, e.g. {missing[:5]}"


def test_names_questions_and_formulas_are_covered():
    said = [r[k] for r in RULES.values() for k in ("name", "question", "why", "formula", "rule_kind")]
    said += [r["question"] for r in RTI["requests"].values()] + [x for r in RTI["requests"].values() for x in r["records"]] + RTI["always"]
    assert not [s for s in said if not has(s)]


def test_rti_letters_are_covered():
    """Only the lines that hold an office or a department stay as the source wrote them."""
    for ocid in ("ocds-f5kvwu-2022_PWD_26636_1", rows("select ocid from tender where source = 'hp' order by ocid limit 1")[0]["ocid"]):
        d = draft(ocid)
        lines = [x for x in (d["before"].split("\n\n", 1)[1] + "\n" + d["after"]).split("\n") if x.strip()] + [d["fee"], d["how"]]
        assert not [x for x in lines if not has(x)]


def test_gaps_are_kept():
    for en, hi in WORDS.items():
        assert set(re.findall(r"\{\d#?\}", hi)) <= set(re.findall(r"\{\d#?\}", en)), en
