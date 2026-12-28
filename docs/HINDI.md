# Hindi

Press **हिन्दी** in the top bar. The choice is remembered.

**How it works.** English stays in the code. `frontend/src/hi.json` holds one Hindi line for each English line. A line can have gaps: `{0}` is any text and `{0#}` is a number. `src/jsx-runtime.ts` looks up each text just before it is shown. Nothing is sent anywhere and there is no waiting.

**What is covered:** the main screens, every check result, the questions to ask, the word guide and the whole RTI letter. `tests/test_hindi.py` fails if a check result or an RTI line has no Hindi.

**What stays in English:** tender titles, buyers, firms and places, because they are the source's own words. Also legal citations, file paths, the limits listed under each check, the printed brief and some detail pages.

**Not checked by a person yet.** The Hindi was written by an AI. A fluent reader should go through `hi.json` before the event, and the RTI letter most of all.

**To add or correct a line:** edit `hi.json`, then run `npm.cmd --prefix frontend run build`.
