# Saved cases and RTI drafts

## Cases
Open a tender and choose "Save to a case", or "Save evidence" on one result. A case holds tenders, saved results, notes and a status: to review, reviewing, waiting for a reply, or closed. There is no status that says someone did wrong.

- **Saved results are copies.** If the data is rebuilt and a result changes, the case shows both the old and the new one.
- **The history** records each change with a hash of the entry before it. An edit made outside the app shows as a break. Someone able to rewrite the whole file could still rebuild it.
- **Notes stay private to the computer.** The history keeps only a hash of them. Deleting a case removes its notes, title and evidence.

## Briefs
A brief is filled only from stored fields and results. For each tender it lists:

| Part | Holds |
|---|---|
| Facts from the source | Values with file, record number and field |
| Checks against rules and recorded events | F1, F2a and F7, triggered or not |
| Comparison with similar tenders | F2b and F3, triggered or not |
| Missing information | Checks that lacked data |
| Unresolved inconsistencies | Conflicting or unusable values, and dates that could be read two ways |
| Questions to clarify | For a conversation with the department |
| Sources | Dataset, licence, record number and SHA-256 |

Every check on a tender appears, not only the ones a person saved, so a brief can't hide the ones that did not trigger. Checks that do not apply are left out. Notes are kept apart and labelled as written by a person.

## RTI drafts
The wording is in `config/rti.yaml`. The rules behind it:

| Rule | Source |
|---|---|
| Ask for documents that exist. "Why" questions need not be answered | [Handbook for Assam's information officers](https://sic.assam.gov.in/public/downloads/handbook_spio_faa.pdf), citing Dr. Celsa Pinto v. State of Goa (2008), and the [central guide](https://rti.dopt.gov.in/Writereaddata/Guide_2013-issue.pdf) |
| Give no reasons. A draft never mentions our flags | Central guide, paragraph 22 |
| One draft for each tender | Himachal's rules ask for a separate application for each subject and each year |
| Fee of Rs 10 | [Assam's RTI portal](https://rtionline.assam.gov.in/guidelines.php?request), [Himachal Pradesh RTI Rules, 2006](https://www.legitquest.com/act/the-himachal-pradesh-right-to-information-rules-2006/D980) |
| Himachal needs its Form A. We give the text to copy into it, not the form | The same rules |

**Before sending:** check the office and address, because they come from an old tender record. The rules were read on 28 December 2026. The Himachal text came from a legal website, not the gazette. These are drafts, not legal advice.

`tests/test_investigations.py` fails if a draft contains a question, an accusation or a mention of our indicators.
