"""Link different spellings of one firm. Conservative on purpose: a wrong merge invents a dominant supplier.

A name is split into its distinctive part ("Rongpur"), its business words ("constructor") and its legal form ("pvt ltd").
Plain similarity scores are not used, because "R P Enterprise" and "P R Enterprise" score 100.
Every link carries the rule that made it. AUTO rules merge. REVIEW rules only suggest.

Individuals are never linked here. Assam's contractor lists show the same name twice in one tender again and again,
so a shared name is weak evidence of a shared person. They are grouped only when the cleaned names are identical.
"""
import re
from collections import defaultdict
from itertools import combinations
from typing import NamedTuple

from rapidfuzz.distance import OSA

from .names import norm

VERSION = "1.0"
AUTO = {
    "SPACING": "Same name once spacing, punctuation, M/s and short forms such as Co and Pvt are ignored",
    "LEGAL_WORDING": "Same name, with the legal form written differently, such as (P) Ltd and Private Limited",
    "BUSINESS_WORD": "Same distinctive name, with a business word in singular or plural, or misspelt",
    "PREFIX": "Same name, with M/s written as MS",
}
REVIEW = {
    "LEGAL_FORM": "Same name, but the legal forms differ or one is missing",
    "SHORT_NAME": "Only initials or a very short name match, so many firms could share it",
    # Never automatic: among 36,153 registered companies, one-letter matches joined 110 pairs of different companies.
    "NEAR_SPELLING": "One or two letters differ in the distinctive name",
    "WORD_ORDER": "Same words in a different order",
    "COMMON_NAME": "Close enough to join, but several different firms use this name",
    "NO_SUPPORT": "Close enough to join, but the name is short and the two share no buyer",
    "OTHER_STATE": "Close enough to join, but the names come from different states and neither is a registered company form",
    "SAME_TENDER": "Close enough to join, but both names bid separately on the same tender",
}
WHY = AUTO | REVIEW
LEGAL = {"pvt", "ltd", "llp", "inc", "opc"}
# Only words whose singular and plural mean the same thing in a firm's name. "engineer" and "engineering" stay apart.
WORDS = {w: root for root, forms in {
    "enterprise": "enterprises enterprize enterprizes", "construction": "constructions", "associate": "associates", "industry": "industries", "trader": "traders",
    "engineer": "engineers", "service": "services", "solution": "solutions", "system": "systems", "supplier": "suppliers", "agency": "agencies", "consultant": "consultants",
    "technology": "technologies", "project": "projects", "electrical": "electricals", "surgical": "surgicals", "pharmaceutical": "pharmaceuticals", "contractor": "contractors",
    "builder": "builders", "developer": "developers", "constructor": "constructors", "printer": "printers", "chemical": "chemicals", "infrastructure": "infrastructures",
    "instrument": "instruments", "laboratory": "laboratories", "store": "stores", "engineering": "", "consultancy": "", "electronics": "", "corporation": "", "international": "",
    "trading": "", "security": "", "equipment": "equipments"}.items() for w in [root, *forms.split()]}
LONG = [w for w in WORDS if len(w) >= 8]
SHORT = 5   # letters in the distinctive part. Below this, many firms could share the name
COMMON = 3  # firms with the same distinctive part but different business words or legal form


class Key(NamedTuple):
    core: str        # distinctive part, no spaces
    business: tuple  # business words, singular
    legal: str       # "pvt ltd", "ltd", "llp" or ""
    words: tuple     # every cleaned word except the legal form
    plain: str       # the cleaned name without spaces

    @property
    def company(self):
        """A registered form (Ltd, LLP) is unique in India. "Ambika Enterprise" is not."""
        return "ltd" in self.legal or self.legal in ("llp", "opc")


def business_word(t, known=frozenset()):
    """Root of a business word, allowing one slip in a long one: 'contarctor' -> 'contractor'."""
    if t in WORDS:
        return WORDS[t]
    if len(t) >= 8 and t not in known:
        near = {WORDS[w] for w in LONG if OSA.distance(t, w, score_cutoff=1) <= 1}
        if len(near) == 1:
            return near.pop()
    return None


def key(name) -> Key:
    clean = norm(re.sub(r"&?(amp)+;?", "&", name) if "&amp" in name.lower() else name)
    words = ["ltd" if t in ("limted", "limitd", "limited", "lmited", "limiited") else "pvt" if t in ("privat", "privte", "pvtltd") else t for t in clean.split()]
    words = ["pvt" if t == "p" and words[i + 1:i + 2] == ["ltd"] else t for i, t in enumerate(words)]
    legal = [t for t in words if t in LEGAL]
    form = "opc" if "opc" in legal else "llp" if "llp" in legal else "pvt ltd" if "pvt" in legal else "ltd" if "ltd" in legal else " ".join(legal)
    rest = [t for t in words if t not in LEGAL and t != "and"]
    roots = [business_word(t) for t in rest]
    return Key("".join(t for t, r in zip(rest, roots) if not r), tuple(r for r in roots if r), form, tuple(r or t for t, r in zip(rest, roots)), clean.replace(" ", ""))


def compare(a: Key, b: Key):
    """The rule that links two names, or None."""
    if a.plain == b.plain:
        return "SPACING"
    joined_a, joined_b = "".join(a.words), "".join(b.words)
    if joined_a == joined_b:
        if a.legal != b.legal:
            return "LEGAL_FORM"
        if re.sub("pvt|ltd|p(?=ltd)", "", a.plain) == re.sub("pvt|ltd|p(?=ltd)", "", b.plain):
            return "LEGAL_WORDING"
        return "BUSINESS_WORD" if len(a.core) >= SHORT else "SHORT_NAME"
    if a.legal != b.legal:
        return None
    if "ms" in (a.words[:1] + b.words[:1]) and joined_a.removeprefix("ms") == joined_b.removeprefix("ms"):
        return "PREFIX" if min(len(a.core.removeprefix("ms")), len(b.core.removeprefix("ms"))) >= SHORT else "SHORT_NAME"
    if sorted(a.words) == sorted(b.words):
        return "WORD_ORDER" if min((len(w) for w in a.words), default=0) >= 3 else None  # never swap initials
    if a.business == b.business and re.sub(r"\D", "", a.core) == re.sub(r"\D", "", b.core):
        d, size = OSA.distance(a.core, b.core), min(len(a.core), len(b.core))
        if d <= (1 if size < 8 else 2) and size >= 6:
            return "NEAR_SPELLING"
    return None


def drops(s, n):
    """s with up to n letters removed. Two names within n edits always share one of these."""
    out = {s}
    for _ in range(n):
        out |= {t[:i] + t[i + 1:] for t in out for i in range(len(t))}
    return out


def candidates(keys, near=True):
    """Pairs worth comparing: same joined words, same words in any order, or (`near`) an almost identical distinctive part."""
    index = defaultdict(set)
    for i, k in enumerate(keys):
        joined = "".join(k.words)
        index["plain", k.plain].add(i)
        index["joined", joined].add(i)
        index["joined", joined.removeprefix("ms")].add(i)
        index["order", tuple(sorted(k.words))].add(i)
        if near and len(k.core) >= 6:
            for s in drops(k.core, 1 if len(k.core) < 8 else 2):
                index["near", k.business, k.legal, s].add(i)
    return {p for group in index.values() if len(group) > 1 for p in combinations(sorted(group), 2)}


def link(names, tenders=None, states=None, buyers=None, near=True):
    """Link firm names, strongest rule first. `tenders[i]` and `buyers[i]` are the sets name i bid on and to, `states[i]` its state.
    Returns (group of each name, list of links)."""
    n, keys = len(names), [key(x) for x in names]
    uses = defaultdict(set)
    for k in keys:
        uses[k.core].add((k.business, k.legal))
    found = [(i, j, rule) for i, j in candidates(keys, near) if (rule := compare(keys[i], keys[j]))]
    root, seen = list(range(n)), [set(t) for t in tenders] if tenders else [set() for _ in range(n)]

    def top(i):
        while root[i] != i:
            root[i] = root[root[i]]
            i = root[i]
        return i

    links = []
    for i, j, rule in sorted(found, key=lambda f: (list(WHY).index(f[2]), f)):
        a, b = top(i), top(j)
        if rule in AUTO and states and states[i] != states[j] and not (keys[i].company and keys[j].company):
            rule = "OTHER_STATE"
        elif rule in ("BUSINESS_WORD", "PREFIX") and not keys[i].company and max(len(uses[keys[i].core]), len(uses[keys[j].core])) >= COMMON:
            rule = "COMMON_NAME"
        elif rule == "BUSINESS_WORD" and buyers and not keys[i].company and len(keys[i].words) < 3 and not buyers[i] & buyers[j]:
            rule = "NO_SUPPORT"
        merged = rule in AUTO
        # Two bids on one tender mean two bidders. Identical cleaned names are exempt: portals do list one firm twice.
        if merged and a != b and rule != "SPACING" and seen[a] & seen[b]:
            merged, rule = False, "SAME_TENDER"
        links.append({"a": i, "b": j, "rule": rule, "merged": merged})
        if merged and a != b:
            root[b] = a
            seen[a] |= seen[b]
    return [top(i) for i in range(n)], links


FUNDING = re.compile(r"\s*[- ]\s*(externally (aided|funded) projects?|world bank tenders|(apgcl\s*-\s*)?adb)\s*$", re.I)
ORG = {
    "SOURCE_LEVEL": "The source writes the organisation first, then the office. The first part is used",
    "FUNDING": "Same buyer, with a funding label added at the end",
    "WORD_ORDER": "Same words in a different order, such as Department of X and X Department",
}


def link_buyers(buyers):
    """buyers: [(state, name)]. Returns [(state, name, organisation, rule or None)]. The name as written is always kept."""
    out, by_words = [], {}
    for state, name in sorted(buyers, key=lambda b: (bool(FUNDING.search(b[1])), b)):  # plain names first, so labelled ones can join them
        rule, org = ("SOURCE_LEVEL", name.split(" > ")[0].strip()) if " > " in name else (None, name)
        bare = FUNDING.sub("", org).rstrip(" -")
        words = state, tuple(sorted(w for w in norm(bare).split() if w not in ("of", "and", "the", "department")))
        known = by_words.setdefault(words, bare if bare == org else name)
        if known != org:
            rule, org = ("FUNDING" if bare != org else "WORD_ORDER"), known
        out.append((state, name, org, rule))
    return sorted(out)
