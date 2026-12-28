# Changelog

## 1.5.1 (29 December 2026)
- Data links go to the official tender websites and to the open data pages, not to code repositories.
- The Himachal data has a licence after all: the OCP Data Registry lists it as CC BY 4.0.
- Every result is the same as before.

## 1.5.0 (29 December 2026)
- Hindi now covers every page: the limits and rules under each check, all tabs, the printable brief, the comparison, name matching, repair reasons, messages, and the portal's own fixed words such as categories, bid status and reasons for a change.
- Two tests keep it complete. One reads the source code of every page and fails if a text has no Hindi. The other covers the server's sentences, and checks that no tender title, buyer, firm or place is ever altered.

## 1.4.0 (29 December 2026)
**The processed data must be rebuilt for this version** (`python -m pipeline.run`, about a minute), because the rules file changed.
- New check F4, "One firm wins most": the winner has more than 40% of what the buyer awarded that year, with at least 10 awards and at least 2 wins. It flags 17 tenders. Provisional, because it depends on the name links.
- Buyer concentration (HHI) under Suppliers: 12 of 39 Assam buyers are above 1,800, and 14 of 52 with Himachal. It describes buyers and flags no tender.
- Review tiers. The Tender Explorer now opens with "Tenders to review first". Tier A has two or more independent flags, Tier B has one. The two checks on bidding time count once. The rules are in `config/review.yaml`.
- English and Hindi. One dictionary, `frontend/src/hi.json`, covers the main screens, every check result, the questions, the word guide and the RTI letter. No translation service is used.
- A bar shows each bidding time against the rule and against similar tenders. Words with a dotted line explain themselves when pressed.
- Simpler pages: triggered checks first and the others behind a button, tabs on tenders and Data Quality, a diagram or table switch and one search box on the network, a shorter tender list, and a small badge in place of the provisional notice.

## 1.3.0 (29 December 2026)
- The dark indigo background is gone. Every page is now light: pale blue, white cards and dark petrol text.
- One palette, one meaning for each colour: vermilion is triggered, sky blue is not triggered, grey is cannot compute, amber is data that disagrees. There is still no green "pass".
- Tenders are drawn as real-looking papers, 200 to a paper, that are filed into a tray for each result.

## 1.2.0 (29 December 2026)
- The bright turning circle of dots is gone from the Overview and Red Flags. It was hard on the eyes, and in a small window it became one solid shape. Tenders are now paper sheets in softer colours, 100 to a sheet and rounded up for each group. They lie still, and move only when a check is chosen.
- `/api/dots` and the WebGL drawing are removed, because nothing uses them now.

## 1.1.0 (29 December 2026)
Bigger movement on two pages. No check, rule or number changed.
- Red Flags: all 47,460 dots stay on screen while you scroll, and sort themselves again for each check.
- Tender page: the timeline plays the tender's recorded dates in order and to scale. A light crosses it, the bidding time fills, and each bid in the source's bid list drops in on the date it was sent. "Play again" repeats it.
- The timeline names dates that are missing, draws at most 60 bids and says so, and does not settle bid counts that disagree. Some records have a change dated before publication. They are shown in the recorded order.

## 1.0.0 (29 December 2026)
A new design for the whole website. No check, rule, number or source changed.
- The Overview opens with all 47,460 tenders as moving dots. Choose a check and they sort into triggered, not triggered and cannot compute. Each dot is a real tender and opens it. The dots are drawn on the computer's own graphics chip with no new library.
- Bidding days are blocks that fill, swapped dates change places, bid counts clash, and network links draw themselves with dots running from buyer to winner.
- Each check has its own small drawing. The drawings explain the idea. They are not figures.
- The menu is now a bar at the top. A button there pauses all movement, and it starts paused when the computer asks for less motion.
- New API: `/api/dots` and `/api/dots/{i}`. A test compares every dot's results with the stored ones.

## 0.9.0 (28 December 2026)
**Changed: show first, explain on request**
- The Overview opens with one real tender drawn against the rule, then a tile for each check.
- A tender page starts with a strip of key facts. Each evidence card shows its picture, one sentence and the calculation. Values, formula and rule are one click away, and longer tables fold.
- Red Flags is a grid with the formula on each card. Rules and limits open on request.
- Data Quality leads with a before-and-after date, the conflicting counts and a count for each status.
- The timeline runs left to right, and repeated tenders show as a row of steps.

No results or features changed.

## 0.8.0 (28 December 2026)
**Polish**
- Every main page starts at the same left edge. Buttons and filters no longer wrap on a common laptop screen.
- Empty values in the evidence say "Not recorded" and not "Missing", because often nothing was expected there.
- The menu says why price comparison is not built. Printed briefs have proper margins and keep each entry on one page.
- The roadmap, architecture and indicator documents describe what is built today.

**Relationship network**
- Start from a firm, buyer or tender and see what it is linked to, two steps out. Every line opens the tenders behind it, and a table lists the same links. Marked provisional.
- No shares, scores or new flags. Individual contractors are left out, or shown by code on a tender.

**Accessibility**
- Every page has its own title, which is read out when the page changes. Focus is no longer lost after opening a page, saving a note or removing evidence.
- Wide tables scroll by keyboard. Pages fit a 320-pixel screen, which equals 400% zoom.
- Saving a note confirms it. Chart colours stay in high-contrast mode. Error pages have a heading. Small links are easier to hit.

**Added**
- GitHub runs the tests that need no data at every push.

**Fixed**
- The test suite stopped with an error on a computer without data. It now skips the tests it can't run.

## 0.7.0-dev, Phase 3 step 2 (28 December 2026)
**Added**
- Compare up to four tenders from a case side by side, with a warning when they are not like for like.

**Fixed**
- The demo start script kept an older version if one was already on the laptop. It now loads the version in the package and keeps saved cases.

No indicators changed.

## 0.6.1-dev, demo package (28 December 2026)
**Added**
- A Docker image with the app, website and processed data, and scripts to package and start it offline.
- `requirements-app.txt`: only what the running app needs. `requirements.txt` now builds on it.

No features or results changed.

## 0.6.0-dev, Phase 3 step 1 (28 December 2026)
**Added**
- Investigations: save tenders and evidence to a case, with notes, a status and a change log that shows tampering.
- Case briefs that separate facts, checks, statistics, gaps, inconsistencies, questions and sources. Every line names its source.
- RTI drafts that ask only for records, with the fee and form rules for Assam and Himachal Pradesh.
- A warning when a saved result has changed since it was saved.
- The server now answers only to this computer's own names.

No indicators changed.

## Unreleased (28 December 2026)
**Added**
- Three demo case studies on real tenders, with tests that check every figure they quote.

## 0.5.0-dev, Phase 2 step 4 (28 December 2026)
**Added**
- F7, cancelled or re-tendered: 3,480 tenders triggered.
- OCP registry publication 131 as a second source for it.
- 905 links from a cancelled tender to the one that replaced it, shown on both tender pages.
- The recorded change on each tender's timeline.

**Corrected**
- Our plan said OCP 131 holds the amendments. It does not. They come from the CivicDataLab Assam file.

F1, F2a, F2b and F3 results did not change.

## 0.4.0-dev, Phase 2 step 3 (28 December 2026)
**Added**
- Suppliers page: 4,908 firms with search by any spelling, wins, award totals and bid counts. Each firm has its own page with spellings, similar names kept separate, wins by buyer and tenders won.
- Every supplier screen is marked provisional. Individual contractors are not listed.

**Fixed**
- "Tenders won by" looked only at the largest award in each tender. It missed 565 firm wins and now counts all awards.

No indicators were added or changed.

## 0.3.0-dev, Phase 2 step 2 (28 December 2026)
**Added**
- F3, award far from estimate: 327 tenders triggered, with its own evidence card, price ruler and replay.
- A sort by highest award against estimate.
- 224 ledger entries where the award and estimate are not on the same scale.

**Fixed**
- An award written as 0 in the source was shown as missing in the evidence. It now shows 0.

F1, F2a and F2b results did not change.

## 0.2.0-dev, Phase 2 step 1 (28 December 2026)
**Added**
- Firm-name linking with twelve rules, a trace for every pair, and suggestions that never merge.
- Buyer organisations: 222 names grouped into 129.
- A blind sheet of 316 pairs, a scoring script, and a test on 36,153 registered companies.
- Name notes on tenders, organisation and office filters, and a names section on the Data Quality page.

**Fixed**
- 22 names used in both states with no registered company form were treated as one bidder. They are now separate.
- A winner's name that may cover several bidders now carries a caution.

Indicator results did not change.

## 0.1.0, Phase 1 (28 December 2026)
**Added**
- Pipeline for Assam and Himachal, with a CPPP cross-check and a 323,155-row ledger.
- F1, F2a and F2b with three states and stored evidence.
- Evidence Replay: eight steps and a live recalculation.
- Overview, Tender Explorer, Red Flags and Data Quality pages.
- 54 Python tests and 4 frontend tests.

**Changed from the earlier prototype**
- The 21-day rule applies to open bidding only.
- Conflicting bidder counts are never settled, even when CPPP agrees with one side.
- Ambiguous dates are marked "Inferred" instead of "Repaired".
