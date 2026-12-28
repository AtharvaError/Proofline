# Data sources

Phase 1 uses only real public data. The only synthetic records are the small ones written inside `tests/test_engine.py` and `frontend/src/app.test.tsx`. They are labelled and never loaded into the site.

| | Assam | Himachal Pradesh | CPPP |
|---|---|---|---|
| Publisher | CivicDataLab, from the state portal | CivicDataLab, health-related tenders | Netalink open data |
| File | `assam_current_json.zip` | `hp.xlsx` | `cppp/cppp_awards_resolved.csv` |
| Size | 23.1 MB | 1.6 MB | 161.1 MB |
| Tenders used | 43,669 | 3,791 | 1,327 matched |
| Licence | ODbL 1.0 | **Not stated** | CC BY 4.0 |
| Link | [repository](https://github.com/CivicDataLab/assam-tenders-data) | [repository](https://github.com/CivicDataLab/himachal-pradesh-health-procurement-OCDS) | [dataset](https://huggingface.co/datasets/shreyamm/cppp-contract-winners) |

Download addresses and SHA-256 fingerprints are in `config/sources.yaml`. `scripts/fetch_data.py` checks them.

**How the processed data is made:** `python -m pipeline.run`. Raw files are only read. See [ARCHITECTURE.md](ARCHITECTURE.md) for the stages.

## Limits
- **Coverage.** Published between 2012 and May 2023. The files are extracts, not every tender in either state.
- **Assam.** 9,994 tenders have a bid list. 5,592 of those disagree with the bidder-count field. About 12% have a winner. The category field holds a contract type.
- **Himachal.** Almost every tender is labelled "limited" (3,788 of 3,791). There is a bidder count but no bid list. Bid opening is stored under `awardPeriod/startDate`. Times end in "Z" and are used as printed, without a time-zone shift.
- **CPPP.** Used only to compare bidder counts, on an exact tender ID and state match. It collects from state portals, so it is not independent.
- **CPPP's winner field is not safe to use.** For over half of the tenders we matched with a winner, it names another finalist than Assam's own file. Assam's bid status agrees with Assam's winner in every award, so we use that. CPPP's company registration numbers (CIN) are used only to test name linking.
- **Not in any source:** quantities, units, unit prices, districts, reasons for urgency, press-notice dates.

## OCP registry publication 131 (Assam)
| | |
|---|---|
| File | `ocp131.jsonl.gz`, 2.0 MB, [publication page](https://data.open-contracting.org/en/publication/131) |
| Licence | Government Open Data License - India |
| Records | 34,232 tenders. All of them are also in the CivicDataLab Assam file |
| Used for | One field, `tender.stage`, as a second source on cancelled and re-tendered tenders. 33,846 records have a usable stage |

**It has no amendments.** Earlier versions of our plan said it did, and that was wrong. The amendments are in the CivicDataLab Assam file. This file also has no bidders or awards, and `tender.status` is "NA" throughout. It is dated 29 September 2022, but the newest tender in it is from March 2022 and the newest cancellation it knows of is from 11 August 2022.

## Not used yet
- **GeM.** No bulk download, and pages sit behind a CAPTCHA. We will not bypass it. We need an organiser snapshot or a small sample recorded by hand.

## Licence duties
ODbL asks for attribution, and a published derived database must stay under ODbL. The site credits each source on every tender and on the Data Quality page.
