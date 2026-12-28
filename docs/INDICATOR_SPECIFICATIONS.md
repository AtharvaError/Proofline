# Indicator specifications

`config/indicators.yaml` is the source of truth. The calculation is in `engine/indicators.py`. If this page and the config disagree, the config is right.

Each result is `TRIGGERED`, `NOT_TRIGGERED` or `CANNOT_COMPUTE`. The last always carries a reason: `NOT_APPLICABLE`, `MISSING`, `CONFLICT`, `INVALID` or `FEW_PEERS`.

## F1, F2a and F2b
| | F1 Single bid | F2a Under 21 clear days | F2b Unusually short window |
|---|---|---|---|
| Formula | `number_of_bids = 1` | `opens − published − 1 < 21` | `opens − published − 1 ≤ P5 of group` |
| Source | OCP R018 | Assam Rule 24(A)(iii) | OCP R003, adapted |
| Kind | Published indicator | Legal rule on portal dates | Statistical comparison |
| Applies to | All methods except direct | Assam, open method, published from 1 Sept 2021 | Groups of 30 or more |
| Triggered | 157 | 7,952 | 2,976 |
| Not triggered | 8,653 | 3,879 | 37,319 |
| Cannot compute | 38,650 | 35,629 | 7,165 |

**F1.** Up to three counts are compared: bid list, bidder-count field and CPPP. If any two differ, the result is "cannot compute, conflicting bidder counts" and all are shown. Triggered: 126 in Himachal, 31 in Assam. All 31 in Assam rest on CPPP's count alone, because Assam's own file has no count for them.

**F2a.** "Clear days" leaves out both the publication day and the opening day. The rule text was read as quoted by the Gauhati High Court (2026:GAU-AS:8442, para 13). **The official Assam PDF did not open for us, so someone should check the gazette copy.** The rule counts from the latest advertisement, which may be a press notice we do not have. So a trigger is a question to ask, not a breach.

**F2b.** A group shares state, method, value band and financial year. Bands: under ₹25 lakh, ₹25 lakh to ₹1 crore, ₹1 to 5 crore, ₹5 crore and above. The percentile uses linear interpolation. The bands, the 5% cut and the minimum of 30 are our choices.

## F3 Award far from estimate
| | |
|---|---|
| Formula | `ratio = award ÷ estimate`; triggered at or outside `Q1 − 1.5 × IQR` and `Q3 + 1.5 × IQR` of the group |
| Source | OCP Red Flags guide (2024), R031. It covers the high side only. The low side is our own addition |
| Group | Same as F2b: state, method, value band and financial year, 30 or more tenders |
| Triggered | 327. Assam 78 high and 104 low, Himachal 107 high and 38 low |
| Not triggered | 6,967 |
| Cannot compute | 40,166. In 39,170 a value is missing, mostly because only 12% of Assam tenders have an award |

**What is refused, and why**
- **More than one award** (435 tenders). The estimate may cover all of them or only one.
- **Values more than 10 times apart** (224 tenders). These are mostly unit rates, percentages, amounts in lakh or placeholder estimates. Example: an award of ₹297.6 against an estimate of ₹2,97,60,000. The limit of 10 is our choice. A limit of 20 would give 336 flags where 10 gives 327.

**What normal looks like.** The middle Himachal award is about 16% above its estimate. In Assam, about a quarter of the awards we can compare (992 of 4,063) are almost exactly 90% of the estimate. A July 2024 finance department circular asks for extra security on works bids more than 10% below the estimate. It is later than our data, so it hints at a reason but does not prove one.

**Not a price check.** F3 compares a price with the buyer's own estimate. It can't say whether either was fair.

## F4 One firm wins most
| | |
|---|---|
| Rule | The winner has more than 40% of the value this buyer awarded in the financial year |
| Needs | At least 10 usable awards by the buyer that year, and at least 2 by the firm |
| Source | OCP R050, high market share. The 40%, 10 and 2 are our choices |
| Triggered | 17 |
| Not triggered | 8,024 |
| Cannot compute | 39,419, nearly all because no award is recorded |

**Why two wins.** Without that rule 30 tenders would be flagged, and 13 of them rest on one large contract. One contract is not a pattern. The share is still shown.

**Provisional.** It depends on which spellings are one firm and which offices are one buyer. No person has checked those groups yet, and every F4 card says so.

## Buyer concentration (HHI)
The squared percentage shares of a buyer's firms, added up, for buyers with at least 10 usable awards and all years together. Above 1,800 is high, 1,000 to 1,800 is moderate. It is not a check and flags no tender.

| | Buyers | High | Moderate | Low |
|---|---|---|---|---|
| Assam | 39 | 12 | 8 | 19 |
| Assam and Himachal Pradesh | 52 | 14 | 12 | 26 |

**The idea submission said 13 of 38.** That was worked out before firm spellings were joined and before unusable values were left out. Use 12 of 39 now.

## Review tiers
Fixed rules in `config/review.yaml`, with no score. Tier A: two or more independent flags (2,081 tenders). Tier B: one (9,893). No flag: 31,556. No check possible: 3,930.
F2a and F2b count once. Most of Tier A is a short bidding time together with a cancellation, and both are common, so tenders with rarer flags come first. The first 54 have two rare ones.

## F7 Cancelled or re-tendered
| | |
|---|---|
| Rule | The recorded change is a cancellation or a re-tender |
| Source | Our own rule. The OCP guide has no indicator for cancelled tenders, only for changes to signed contracts |
| Applies to | Assam. Himachal's file has no such record |
| Triggered | 3,480, about one in four of the tenders that could be judged |
| Not triggered | 9,739 |
| Cannot compute | 34,241: 3,791 in Himachal, the rest published before May 2021 or with a change that isn't explained |

**How a change is read.** 3,632 Assam tenders have one change record each.

| Record | Tenders | Reading | Check |
|---|---|---|---|
| The wording says cancelled or re-tendered, including misspellings | 3,094 | As written, ledger status Repaired | OCP 131 |
| Vague wording, such as "As per DBC minutes", but a reason from the portal's list | 378 | Cancelled or re-tendered, status Inferred | OCP 131 agrees in all 91 cases dated before its copy stops |
| No reason | 160 | Cannot compute | OCP 131 lists none as cancelled, and 120 have an award |

Eight more tenders have no change record, but OCP 131 lists them as cancelled or re-tendered.

**Reasons given**, for the 3,472 with one: administrative 1,832, too few bids 729, error in creating the tender 310, all bids rejected on technical grounds 239, no bids 189, incomplete documents 64, changed conditions 51, lowest rate too high 34, mismatch with the notice 17, no deposit or fee 7.

**Re-issued tenders.** 905 cancelled or re-tendered tenders are matched to a later one with the same buyer and the same title, published within a year. A match is kept only when it is one to one. 458 were published the same or the next day. Where both have an estimate, 671 of 705 pairs are within 20% of each other. The estimate was not used for matching, so this supports the matches. In 133 cases the replacement was itself replaced. The source does not state any of these links, and the site says so.

F2a and F2b use the same dates, so a tender that triggers both has one unusual fact, not two.

## Not built, and what each waits for
| Code | Check | Waits for |
|---|---|---|
| F6 | Repeat winner | Name pairs labelled by two people |
| Price | Unit price against similar items | GeM sample with quantity and unit |

## Changing or adding one
1. Edit the YAML and raise `version`.
2. Add or change the function and list it in `ENGINE`.
3. Add boundary tests, then a separate recalculation in `tests/test_data.py`.
4. Rerun the pipeline and update the counts here.
