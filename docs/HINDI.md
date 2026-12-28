# Hindi

Press **हिन्दी** in the top bar. The choice is remembered.

**How it works.** English stays in the code. `frontend/src/hi.json` holds one Hindi line for each English line. A line can have gaps: `{0}` is any text and `{0#}` is a number. `src/jsx-runtime.ts` looks up each text just before it is shown. Nothing is sent anywhere and there is no waiting.

Longer texts are translated sentence by sentence, and "Name: value" keeps the value as it is.

**What is covered:** every page, every check result with its limits and rule, the questions, the word guide, the printable brief and the whole RTI letter. The portal's fixed words are covered too: common categories, bid status and reasons for a change.

**What stays in English:** tender titles and descriptions, buyers, offices, firms and places, because they are the source's own words. Also names of datasets and files, field paths, links, rare categories, and notes that you write yourself.

**The tests:**
- `frontend/src/hindi.test.ts` reads the code of every page and fails if a text has no Hindi.
- `tests/test_hindi.py` does the same for the server's sentences. It also checks that no title, buyer, office, firm or place in the data is changed by a sentence with gaps. A title that is exactly one known word, such as "Consultancy", can appear in Hindi.

**Not checked by a person yet.** The Hindi was written by an AI. A fluent reader should go through `hi.json` before the event, and the RTI letter most of all.

## Have it checked by a fluent reader
1. Make the sheet. It writes `hindi-review.xlsx` in the project folder, with every line in English and Hindi, the RTI letter first.
   ```powershell
   .\.venv\Scripts\python.exe scripts/hindi_sheet.py
   ```
2. Send the file. The first page tells the reader what to do. They type better Hindi in the yellow column.
3. Bring the corrections back:
   ```powershell
   .\.venv\Scripts\python.exe scripts/hindi_sheet.py apply hindi-review.xlsx
   ```
   It changes nothing if a correction has lost one of the marks such as `{0#}`, and names the line. Key words and comments are listed for you to decide, because one word can sit in many sentences.
4. Rebuild the website, run the tests, and make the demo package again.

**To add or correct a single line:** edit `hi.json`, then run `npm.cmd --prefix frontend run build`.
