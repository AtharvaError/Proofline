# Roadmap

One phase at a time. A phase starts only when the one before it passes its exit check.

## Phase 0: research. Done
Sources, repositories and rules checked. See [PROJECT_CONTEXT.md](PROJECT_CONTEXT.md).

## Phase 1: working foundation. Done
Ingestion, date repair, ledger, search and filters, F1, F2a, F2b, evidence cards and Evidence Replay.
**Exit check, passed:** a user can go from search to a replayed result to the source record, and every test passes.

## Phase 2: intelligence. Built, except what waits for labels or data
| Item | State |
|---|---|
| Linking buyer and firm spellings, with a trace for each merge ([NAME_LINKING.md](NAME_LINKING.md)) | Built. Two people still have to label the pairs |
| F3, award against estimate | Built |
| F7, cancelled or re-tendered | Built |
| Suppliers page | Built, provisional |
| F4, supplier share, and buyer concentration (HHI) | Built, provisional |
| Review tiers | Built |
| F6, repeat winners | Waiting for the labels. It would mostly repeat F4 |
| Price comparison and its page | Waiting for a sample with quantities and units |

**Exit check, not passed yet:** measured linking quality is published, and each new indicator has a separate recalculation test. The recalculation tests exist. The linking quality rests on draft AI labels.

## Phase 3: investigation. Built
Saved cases with a hash-chained log, cited briefs, RTI drafts and side-by-side comparison ([CASES_AND_RTI.md](CASES_AND_RTI.md)), and a provisional relationship network ([NETWORK.md](NETWORK.md)).
**Exit check, passed:** every line in a brief names a field or a stored result, and a test checks it.

## Phase 4: hackathon readiness. Mostly done
| Item | State |
|---|---|
| Offline package with Docker ([OFFLINE_DEMO.md](OFFLINE_DEMO.md)) | Built. Not yet tried on a second laptop |
| Case studies ([CASE_STUDIES.md](CASE_STUDIES.md)) | Written, with a [three-minute pitch](PITCH.md). Not yet timed aloud |
| Accessibility ([ACCESSIBILITY.md](ACCESSIBILITY.md)) | Checked by tool and keyboard, not with a screen reader |
| Tests on GitHub at every push | Running, for the tests that need no data |
| Hindi labels | Not started |

**Exit check, not passed yet:** a clean laptop runs the demo offline.

## Known limits today
- Name-linking accuracy rests on draft AI labels until two people have labelled the sheet.
- Most small firms and all individuals can't be told apart beyond their name.
- The full test suite takes about a minute in one go, because API tests read from Parquet.
- Accessibility was tested with a checker and by keyboard, but not with a real screen reader. See [ACCESSIBILITY.md](ACCESSIBILITY.md).
