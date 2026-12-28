# Roadmap

One phase at a time. A phase starts only when the one before it passes its exit check.

## Phase 0: research. Done
Sources, repositories and rules checked. See [PROJECT_CONTEXT.md](PROJECT_CONTEXT.md).

## Phase 1: working foundation. Done
Ingestion, date repair, ledger, search and filters, F1, F2a, F2b, evidence cards and Evidence Replay.
**Exit check, passed:** a user can go from search to a replayed result to the source record, and every test passes.

## Phase 2: intelligence. In progress
1. **Built:** link buyer and supplier spellings with a trace for each merge. See [NAME_LINKING.md](NAME_LINKING.md). **Still open:** two people label the pairs, before any indicator uses the links.
2. **Built:** F3, award against estimate. **Next:** F4 and F6, once the name links are checked, then F5. **Built:** F7, cancelled or re-tendered. It uses the Assam file, with OCP #131 as a second source.
3. Price comparison, only if a sample with quantities and units arrives.
4. **Built:** Suppliers page, marked provisional. **Later:** Price Intelligence page, if item 3 becomes possible.

**Exit check:** measured linking quality is published, and each new indicator has a separate recalculation test.

## Phase 3: investigation. Built, network provisional
**Built:** saved cases with evidence, notes, status and a hash-chained log, cited briefs, RTI drafts and side-by-side comparison. See [CASES_AND_RTI.md](CASES_AND_RTI.md).
The relationship network is built and marked provisional until two people have checked the firm names. See [NETWORK.md](NETWORK.md).

The full plan for this phase:
Relationship network with a source record behind each link, saved cases with notes and a hash-chained log, tender comparison, cited reports, RTI drafts that separate facts, statistics, gaps and questions.
**Exit check:** every line in a generated report links to a field or a stored result.

## Phase 4: hackathon readiness. Started
**Built:** the case studies, and a Docker package that runs offline. See [OFFLINE_DEMO.md](OFFLINE_DEMO.md).

The full plan for this phase:
Docker, a packed offline demo, faster detail queries, case studies (**written**), full accessibility review, demo rehearsal, Hindi labels if time allows.
**Exit check:** a clean laptop runs the demo offline from the README.

## Known limits today
- Name-linking accuracy rests on draft AI labels until two people have labelled the sheet.
- Most small firms and all individuals can't be told apart beyond their name.
- The full test suite takes about a minute in one go, because API tests read from Parquet.
- Accessibility was tested with a checker and by keyboard, but not with a real screen reader. See [ACCESSIBILITY.md](ACCESSIBILITY.md).
