"""Name linking. The firm names here are SYNTHETIC unless a comment says otherwise."""
import pytest

from pipeline.link import AUTO, compare, key, link, link_buyers


def rule(a, b):
    return compare(key(a), key(b))


@pytest.mark.parametrize("a, b, expected", [
    ("M/S. A.B. Testwala Pvt. Ltd.", "AB Testwala Private Limited", "SPACING"),
    ("Testwala Metals (P) Ltd", "Testwala Metals Private Limited", "LEGAL_WORDING"),
    ("Testwala Constructions", "Testwala Construction", "BUSINESS_WORD"),
    ("Testwala Infrastructue Pvt Ltd", "Testwala Infrastructure Pvt Ltd", "BUSINESS_WORD"),
    ("MS Testwala Enterprise", "Testwala Enterprise", "PREFIX"),
    ("Testwala Metals", "Testwala Metals Pvt Ltd", "LEGAL_FORM"),
    ("R B Enterprise", "R.B. Enterprises", "SHORT_NAME"),
    ("R P Enterprise", "P R Enterprise", None),         # plain similarity scores this 100
    ("R K Enterprise", "R B Enterprise", None),
    ("Testwala Engineers", "Testwala Engineering", None),
    ("Testwala Unit 1 Ltd", "Testwala Unit 2 Ltd", None),
    ("SKG Infratech Pvt Ltd", "SSG Infratech Pvt Ltd", "NEAR_SPELLING"),  # real: two companies with different CINs
])
def test_rules(a, b, expected):
    assert rule(a, b) == rule(b, a) == expected


def test_a_one_letter_difference_never_merges():
    assert "NEAR_SPELLING" not in AUTO
    groups, links = link(["SKG Infratech Pvt Ltd", "SSG Infratech Pvt Ltd"])
    assert groups[0] != groups[1] and not links[0]["merged"]


def outcome(names, **more):
    groups, links = link(names, **more)
    return groups[0] == groups[1], links[0]["rule"]


def test_context_can_stop_a_merge():
    pair = ["Testwala Construction", "Testwala Constructions"]
    assert outcome(pair) == (True, "BUSINESS_WORD")
    assert outcome(pair, tenders=[{"t1"}, {"t1"}]) == (False, "SAME_TENDER")
    assert outcome(pair, states=["assam", "hp"]) == (False, "OTHER_STATE")
    assert outcome(pair, buyers=[{"x"}, {"y"}]) == (False, "NO_SUPPORT")
    assert outcome(pair, buyers=[{"x"}, {"x", "y"}]) == (True, "BUSINESS_WORD")
    assert outcome([*pair, "Testwala Traders", "Testwala Services Ltd"]) == (False, "COMMON_NAME")


def test_registered_companies_match_across_states():
    assert outcome(["Testwala Ltd", "TESTWALA LIMITED"], states=["assam", "hp"]) == (True, "SPACING")
    assert outcome(["Testwala Traders", "TESTWALA TRADERS"], states=["assam", "hp"]) == (False, "OTHER_STATE")


def test_a_chain_cannot_join_two_rival_bidders():
    groups, _ = link(["MS Testwala Traders", "Testwala Traders", "Testwala Trader"], tenders=[{"t1"}, {"t2"}, {"t1"}])
    assert groups[0] != groups[2]


def test_buyers():
    got = {n: (o, r) for _, n, o, r in link_buyers([("A", "Department of Tests"), ("A", "Tests Department- World Bank Tenders"), ("A", "Rail Board > Unit 1"), ("A", "Rail Board"), ("B", "Tests Department")])}
    assert got["Tests Department- World Bank Tenders"] == ("Department of Tests", "FUNDING")
    assert got["Rail Board > Unit 1"] == ("Rail Board", "SOURCE_LEVEL") and got["Rail Board"] == ("Rail Board", None)
    assert got["Tests Department"] == ("Tests Department", None)  # another state
