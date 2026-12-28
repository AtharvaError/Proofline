# API

Read-only JSON under `/api`. Interactive docs are at `/docs` while the server runs. Errors are `{"detail": ...}` with 404 (not found) or 422 (bad input).

| Endpoint | Returns |
|---|---|
| `GET /api/health` | Tender count and build time |
| `GET /api/meta` | Filter choices |
| `GET /api/overview` | Totals, result counts, field coverage, median bidding time by year |
| `GET /api/indicators` | Each rule with counts and reasons |
| `GET /api/tenders` | A page of tenders |
| `GET /api/tenders/{ocid}` | Details, summary, timeline, indicators, bids, changes, CPPP matches, earlier and later tenders with the same title |
| `GET /api/tenders/{ocid}/indicators/{code}/replay` | Eight steps and a fresh verification |
| `GET /api/tenders/{ocid}/raw` | Source record, with individuals' names coded and contact fields withheld |
| `GET /api/quality` | Changes by type, bidder-count comparison, sources |
| `GET /api/suppliers` | A page of firms. Filters: `q` (any spelling), `state` (`assam` or `hp`), `won`, `spelled`. Sort: `wins`, `value`, `bids` or `name` |
| `GET /api/suppliers/{supplier_id}` | One firm: spellings, why they are joined, similar names kept separate, wins by buyer, up to 100 wins. 404 for individuals |
| `GET /api/links` | Firm-name links, rules, buyer links and accuracy. Filters: `rule`, `merged`, `q` |
| `GET /api/quality/ledger` | Ledger page. Filters: `status`, `field`, `change`, `ocid` |

## `GET /api/tenders`
| Parameter | Meaning |
|---|---|
| `q` | Up to 8 words, all must match. Searches title, IDs, buyer, winner, category and place |
| `state`, `fy`, `category`, `buyer`, `supplier`, `pincode` | `buyer` is an ID from `/api/meta`. `org` is an organisation and covers all its buyer names. `supplier_id` finds every tender won under one group of names. `pincode` matches from the start |
| `min_value`, `max_value`, `bidders` | Estimate in rupees. Bidders uses the bid list, or the field when there is no list |
| `indicator`, `indicator_state` | For example `F2a` and `TRIGGERED` |
| `any_indicator` | `true` for tenders with at least one trigger |
| `quality` | `CLEAR`, `CONFLICT` or `INVALID` |
| `sort`, `page`, `size` | `newest`, `oldest`, `value`, `window` or `gap` (highest award against estimate). Up to 100 a page |

## Replay verification
```json
{"ok": true, "checks": [{"name": "Stored record matches its SHA-256 fingerprint", "ok": true}],
 "stored": {"state": "TRIGGERED", "value": 4.0, "fingerprint": "a1fb…"},
 "recalculated": {"state": "TRIGGERED", "value": 4, "fingerprint": "a1fb…"}}
```
