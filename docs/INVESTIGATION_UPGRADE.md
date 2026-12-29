# Six-feature investigation release

The release adds Discover, sensitivity analysis, document review, BOQ comparison and RTI response corrections to the existing local application. The six original indicator calculations, review tiers, source records and saved tender/evidence cases remain separate from provisional investigation findings.

## Run and verify

Install the updated `requirements.txt`, rebuild the data and frontend, then start the existing server:

```powershell
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
.\.venv\Scripts\python.exe -m pipeline.run
npm.cmd --prefix frontend ci
npm.cmd --prefix frontend run build
.\.venv\Scripts\python.exe -m uvicorn backend.app.main:app --port 8766
```

After these preparation steps, the application, bundled fonts, PDF/spreadsheet extraction and demonstration files run without an internet connection or paid API. Scanned PDFs require manual entry. External source links require a connection.

Reproduce the numerical examples without a browser:

```powershell
.\.venv\Scripts\python.exe scripts/verify-upgrade.py
.\.venv\Scripts\python.exe -m pytest -p no:cacheprovider --basetemp=.tmp/release-tests
npm.cmd --prefix frontend test
npm.cmd --prefix frontend run build
```

The data build writes `project_family.parquet`, `family_membership.parquet`, `evaluation_comparison.parquet` and `reissue_timing.parquet`. Each includes rule version, rules fingerprint and processing timestamp. The API reads matching versions and computes from the base tables when an older build lacks compatible derived files. Restart the server after changing configuration or rebuilding data.

## Ten-step walkthrough

1. Open Overview → **Open the agricultural office tender**: `2021_DAASC_23257_2`, estimate ₹60 lakh. Save it to a new investigation named “17 Offices”.
2. Open **Discover 17 related projects**, or the related-family link on the tender. The family is `2021_DAASC_23257`. Inspect every grouping field and linked member.
3. Compare the leading supplier's **71.2% eligible family value share** with **8.8% annual buyer value share**. The count share is separately **10/14 = 71.4%**. Eligible family value totals ₹5,97,41,919.66; the leading supplier's value is ₹4,25,42,919.66. Annual eligible buyer value is ₹48,36,86,396.85.
4. Reveal **three missing outcomes** and **eight closing dates before publication**. The date-consistent subset has **nine tenders, seven awards and five wins** for the leading supplier. Save the comparison. In Investigations → Findings → **Review family membership inside this case**, exclude or reinstate members. The original saved snapshot remains available.
5. Open the family’s evaluation results. Four technical rejections for the exact recorded name **NORTH EAST ENTERPRISE** are compared with financial acceptance in another tender. The full dataset yields **17 pairs across eight batches**, including **seven identical-estimate pairs**. Publication, closing and opening timestamps must match exactly. Missing estimates, ambiguous names, individual contractors and repeated bidder entries are excluded; differing outcomes alone do not establish discriminatory evaluation.
6. Discover → Cancellation and reissue. Open `2022_APDCL_25618_1` → `2022_APDCL_26015_2`: recorded estimate ₹49.32 crore, **32 scheduled clear days**, **93 days from cancellation to republication**, and **seven replacement clear days**. Only two calendar days elapsed before the original cancellation. The chart and table distinguish these measurements. There are **16 highlighted candidate pairs**; the configurable review rule is separate from legal limits.
7. On any evidence card or Evidence Replay, choose **What would change this finding?**. Enter corrected counts/dates/amounts or an existing alternative peer group. F4 additionally accepts eligible spending/award additions and identity separation, and shows the spending boundary and minimum award/win requirements separately. Preview the original/recalculated values, exact difference and required evidence; save the hypothetical scenario to the investigation.
8. Investigations → BOQ comparison. Compare `2021_DAASC_23257_2` (₹36,06,806.39) with `2021_DAASC_23257_16` (₹43,98,637.40). Before documents are supplied, **₹7,91,831.01 remains unexplained**. In Documents and facts, download the two **synthetic** office CSVs, upload them with the synthetic label, and map columns 0–7 to code, description, specification, quantity, unit, rate, amount and tax. Confirm every extracted row. In BOQ comparison choose the two confirmed documents, suggest compatible matches, review each match and explicitly confirm it. Synthetic item totals differ by ₹483.80, illustrating the decomposition; they do not explain any genuine procurement difference.
9. Generate a targeted neutral RTI records request from the saved finding. Enter submission and response dates manually. Download/upload the explicitly synthetic RTI response. Review each candidate fact, accepting, editing or rejecting it. In Corrections choose the tender and F1, select the three accepted counts and record a review outcome and rationale. The current case result recalculates; the original remains visible. Synthetic evidence remains labelled. Reverse the correction to restore the prior result. Corrections affecting saved family amounts or dates also update its case-local comparison.
10. Export the investigation JSON, then open the printable brief and use Print / Save as PDF. Inspect original evidence, fingerprints, supporting document locations, current results, chronological corrections, reversals, scenarios and unanswered requests.

## Evidence and calculation rules

Family grouping uses source, buyer, tender ID prefix, method, category, normalized title prefix, estimate and closing date. Candidate families need two members; concentration analysis needs five. Supplier-award counts and eligible award-value totals have separate denominators. Multi-award inputs are retained. Missing awards, amount exclusions and uncertain identities are visible. Annual comparisons retain the recorded financial-year grouping; a date correction crossing financial years requires annual-register review.

The BOQ decomposition uses the original rate for quantity effects and the comparison quantity for rate effects:

```text
quantity effect = (quantity B - quantity A) × rate A
rate effect     = quantity B × (rate B - rate A)
item residual   = (amount B - amount A) - quantity effect - rate effect
total difference = quantity + rate + item residual + unmatched scope + tax + unexplained balance
```

Amounts exclude tax; tax is an absolute amount. Missing tax is unresolved. Missing quantities and rates are never derived from award totals. Suggested matches require compatible units and explicit matching specifications, plus equal item codes or normalized descriptions. Every match requires human confirmation; incompatible items are blocked. Unsupported layouts can be entered manually with source locations.

F4 spending boundary is `max(0, supplier value / threshold - total eligible spending)`. Additional spending must include eligible award counts. Identity separation needs both value and wins. All scenarios reuse the existing engine and remain distinct from accepted document corrections.

## Storage and API

SQLite gains an additive `investigation_records` table and index, with foreign keys to existing cases. Collections store findings, document metadata, reviewed facts, scenarios, correction histories, BOQ comparisons and RTI tracking. Existing cases/items/log entries survive. Changes enter the existing chained audit log. Documents are fingerprinted, stored beneath the case database's local `documents` directory and downloaded only through a case-scoped route. Case deletion removes unreferenced files; shared fingerprints survive until the final reference is removed.

Uploads accept CSV, XLSX, text PDF and TXT up to 10 MiB. Workbook expansion, extraction rows, columns and PDF pages are bounded. Macros/external workbook links are rejected; formulas are excluded and never executed. Text is extracted locally with openpyxl and pypdf. Foreign webpage origins cannot mutate cases or upload files. Exports remove uploaded full text, filenames and structured contact fields, and redact email/phone text. Review free-text notes before sharing a brief.

Discovery routes:

- `GET /api/families`, `/api/families/{id}`
- `GET /api/evaluations`, `/api/reissues`
- `GET /api/findings/{id}/replay` (family IDs use `family:{id}`)
- `GET /api/discovery/summary`, `/api/discovery/date-quality`
- `POST /api/scenarios/preview`, `GET /api/scenarios/peers`

Case routes retain all old endpoints and add:

- `GET /api/cases/{id}/workspace`, `/export`
- `POST /api/cases/{id}/findings`, `/scenarios`, `/documents`, `/facts`, `/corrections`, `/requests`
- `POST /api/cases/{id}/boq/compare`, `/boq/matches`
- `POST /api/cases/{id}/documents/{document}/review`, `/corrections/{correction}/reverse`
- `PATCH /api/cases/{id}/findings/{finding}`, `/facts/{fact}`, `/requests/{request}`
- Case-scoped collection reads, entry reads and removals; corrections are reversed rather than deleted and cited facts/documents cannot be silently removed.

Document upload uses an unencoded file body with `filename` and `synthetic` query parameters. Row review accepts a zero-based column mapping or manually entered rows plus `confirmed: true`. Extracted facts start pending; correction submission accepts only previously reviewed facts and retains document fingerprints/locations.

## Existing bug tracking

GitHub issues #1–#6 remain separately tracked. This release fixes agreed bidder-count filtering (including CPPP-only counts), stale Explorer selection, searching all award winners, date-order warnings, search terms beyond word eight and independent conflict/invalid filters. F4's Explorer tag uses the neutral “High share of award value”; the original published indicator name/rule metadata remains preserved.

## Release validation limits

The automated suite covers discovery arithmetic, all six sensitivity checks, missing data, exact schedule/name matching, local extraction, malicious/malformed layouts, BOQ reconciliation, saved-case migration, document reference cleanup, corrections/reversals, API workflow, frontend actions and Hindi text coverage. See the final execution report for current totals.

The Docker recipe includes the new extraction dependencies and synthetic files. Build the image on a machine with Docker using the existing package script, then run the walkthrough with networking disabled. Docker was unavailable in this development environment, so a clean-machine image launch remains an explicit release check. The interactive browser check was also blocked by an unavailable/expired computer-use session; UI behavior was checked through component interaction tests, not a completed visual browser walkthrough.
