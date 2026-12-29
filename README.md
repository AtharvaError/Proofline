# TenderLens

An evidence-first explorer for Indian public tenders. It repairs messy public procurement records, runs a few published risk checks on them, and lets anyone replay each result from the source record.

Team Natkhats, Incursion 2027, track Glass Wall, problem GW-1 (Public Procurement Integrity & Price-Anomaly Explorer).

> Risk indicators are not proof of corruption. A tender with no triggered indicator is shown as "No defined risk indicators triggered", never as clean.

**Six-feature investigation upgrade implemented.** Discover provisional project families, compare bidder evaluations, inspect cancellation/reissue timelines, test all six checks with hypothetical scenarios, compare confirmed uploaded BOQs, and review RTI evidence with reversible case-specific corrections. The [17 Offices walkthrough and validation guide](docs/INVESTIGATION_UPGRADE.md) explains the source-based examples, synthetic documents and remaining clean-machine/browser release checks. Supplier identities and inferred relationships remain provisional.

## Set up (Windows PowerShell)

You need Git, Python 3.14 and Node.js 22 or newer. The repository is private, so sign in to GitHub when asked.

```powershell
git clone https://github.com/AtharvaError/Incursion.git
```

Then run these inside the new `Incursion` folder, one at a time. The data is not in Git. The third command downloads it.

```powershell
py -3.14 -m venv .venv
```
```powershell
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
```
```powershell
.\.venv\Scripts\python.exe scripts\fetch_data.py
```
```powershell
.\.venv\Scripts\python.exe -m pipeline.run
```
```powershell
npm.cmd --prefix frontend ci
```
```powershell
npm.cmd --prefix frontend run build
```
```powershell
.\.venv\Scripts\python.exe -m uvicorn backend.app.main:app --port 8766
```

Then open <http://127.0.0.1:8766>. The download is about 188 MB and the data build takes about 1.5 to 2 minutes. After that nothing needs the internet, except links to outside sources.

- For a quick try with 400 records per source, add `--sample 400` to the pipeline command. The site then shows a "test build" banner.
- After rebuilding the data, restart the server. It keeps a small summary in memory.
- For frontend work, keep the server running and use `npm.cmd --prefix frontend run dev`.

## Carry the demo to another laptop

To make one folder that runs offline with Docker, see [the offline demo guide](docs/OFFLINE_DEMO.md).

## Test

```powershell
.\.venv\Scripts\python.exe -m pytest
```
```powershell
npm.cmd --prefix frontend test
```

The data and API tests need the full build. They skip themselves if there is no data.

GitHub runs the tests that need no data at every push: the calculations, the name rules, the website tests and the website build. The others run only on a computer with the data, so run them before merging.

## Three-minute demo

1. **Overview.** It opens with a real road repair: 4 clear days to bid, where the rule asks for 21. Below it, the review queue and six checks, with "can't compute" shown as openly as "triggered".
2. Press **Open this tender**.
3. Press **Replay evidence** on "Under 21 clear days to bid" and step from the raw dates (`2022-17-08`) to the result. Open the green bar to see the three verification checks.
4. On the same tender, press **Show other checks** and look at **Single bid**. One field says 5 bidders and the bid list has 1, so the tool refuses to judge.
5. Press **See source record**. The lines used are marked.
6. **Data Quality.** Every repair, with the original value and the reason.

For the stage, use the [three-minute pitch](docs/PITCH.md), which also has answers to hard questions. For judges who want more, use the [three case studies](docs/CASE_STUDIES.md). They include what to say, what not to say and likely questions.

Saved cases are kept in `data/cases.sqlite` on your computer. They are not in Git, so copy that file if you need a backup. There is no login: run the server only on your own computer.

## Where things are

| Folder | What it holds |
|---|---|
| `config/` | Indicator rules, data sources and RTI wording. Thresholds live only here |
| `pipeline/` | Reads raw files, cleans them, writes Parquet |
| `engine/` | The indicator calculations. The only place they exist |
| `backend/` | FastAPI service, the replay, saved cases, briefs and RTI drafts |
| `frontend/` | React site. It displays results and calculates none |
| `labels/` | Name pairs for the team to label, and the accuracy results |
| `tests/` | Engine, data and API tests. Frontend tests are in `frontend/src/app.test.tsx` |
| `data/` | Raw and processed data. Not in Git |

## Documents

[Project context](docs/PROJECT_CONTEXT.md) · [Architecture](docs/ARCHITECTURE.md) · [Repository analysis](docs/REPOSITORY_ANALYSIS.md) · [Data sources](docs/DATA_SOURCES.md) · [Data dictionary](docs/DATA_DICTIONARY.md) · [Indicators](docs/INDICATOR_SPECIFICATIONS.md) · [Name linking](docs/NAME_LINKING.md) · [API](docs/API_DESIGN.md) · [Pitch](docs/PITCH.md) · [Case studies](docs/CASE_STUDIES.md) · [Network](docs/NETWORK.md) · [Accessibility](docs/ACCESSIBILITY.md) · [Roadmap](docs/DEVELOPMENT_ROADMAP.md) · [Changelog](docs/CHANGELOG.md)
