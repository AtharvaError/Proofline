# Name linking

The code is in `pipeline/link.py`. It decides which spellings belong to one firm or buyer. Later checks (supplier share, repeat winners) depend on it, so a wrong merge is worse than a missed one: it would invent a dominant supplier.

## Result
| | Names in the source | After linking |
|---|---|---|
| Firms | 5,338 | 4,908 |
| Buyers | 222 | 129 organisations |
| Individuals | 9,586 | Not linked. Grouped only when the cleaned name and state are identical |

Most of the firm reduction comes from spacing, punctuation and "M/s". Only 27 pairs needed a further rule. The names were cleaner than we expected.

## How firms are linked
A name is split into its distinctive part, its business words and its legal form. Two names are joined only by these rules:

| Rule | Example |
|---|---|
| SPACING | `M/S A.H. Enterprise` = `A H ENTERPRISE` |
| LEGAL_WORDING | `(P) Ltd` = `Private Limited` |
| BUSINESS_WORD | `Rongpur Constructor` = `Rongpur Constructors`, `INFRASTRUCTUE` = `INFRASTRUCTURE` |
| PREFIX | `MS Nilima Enterprise` = `Nilima Enterprise` |

Everything else is a suggestion and stays separate: different legal forms, initials, one or two letters different, a different word order. A match is also stopped when:
- the names bid separately on the same tender
- they come from different states and have no registered form (Ltd, LLP)
- three or more kinds of firm use the same distinctive part, like "Brahmaputra"
- the name is short, differs in a business word, and the two share no buyer.

`link.parquet` holds every link and its rule. The Data Quality page shows them.

## Buyers
Himachal's names already contain the organisation, then the office. Assam's have funding labels such as "Externally Aided Project". The name as written is always kept beside the organisation. All 11 joined Assam names were read one by one.

Left separate because the names alone do not settle it: "Urban Affairs Department Externally Aided Project", "Science and Technology" and "Science Technology and Climate Change", "Transport Department" and "Commissionerate Of Transport".

## What we learned
- **Plain similarity scores fail.** "R P Enterprise" and "P R Enterprise" score 100.
- **One-letter matches are dangerous.** Among registered companies they joined 110 pairs of different companies, such as SKG and SSG Infratech. That rule never merges.
- **One name can be many people.** 121 names of individuals appear more than once in one tender. One contractor-enrolment tender lists 1,380 bidders. Their winner notes carry a caution.
- **Splink was not used.** It weighs several fields against each other, and our bidders have only a name.

## Accuracy
Run `python scripts/link_accuracy.py score`. Results are in `labels/accuracy.json`.

| Test | Result | How far to trust it |
|---|---|---|
| 36,153 companies with different registration numbers (from CPPP) | 7 pairs wrongly joined | Strong. But it covers registered companies, not small local firms |
| 62,356 spellings CPPP's publisher matched to a company | 96.7% also linked by our rules | Medium. Their matching is by name too |
| Precision on differently spelled names | 22 of 22 joined pairs right, likely range 85% to 100% | **Provisional**, see below |
| Recall on differently spelled names | 22 of 50, 44% | **Provisional**. Low on purpose |
| Look-alikes with no rule | 0 matches in 110 sampled of 6,323, so at most about 3% | **Provisional** |

**Why provisional:** the labels in the `draft_ai` column were made by the same AI that wrote the rules, one rule was tightened after seeing them, and 79 pairs are marked unsure. They are a starting point, not independent proof.

## Labelling guide for the team
1. Two people work alone. One fills `person_1`, the other `person_2`, in `labels/firm_pairs.csv`. Hide the `draft_ai` column first.
2. Write `same`, `different` or `unsure`. The question is: do both spellings clearly write the name of one firm?
3. Use `unsure` for initials, first names and gods' names unless something else connects them. The sheet shows tenders, buyers and shared tenders.
4. Run the score command. It reports each person, and their agreement as Cohen's kappa. Below 0.6 means the instructions need work.
5. Talk through the disagreements. Do not change the rules to fit this sheet and then report the same sheet. Make a new one for that.
