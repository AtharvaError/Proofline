# Data dictionary

Files are in `data/processed/*.parquet`. `ocid` links them all. Column types are in `pipeline/run.py` (`SCHEMAS`).

```
tender 1──n bid, award, ledger, cppp        name 1──n bid, award (by name_raw and source)
tender 1──1 raw_record    tender 1──5 indicator    peer 1──n tender (by peer_group)
```

## tender (47,460 rows)
| Column | Meaning |
|---|---|
| ocid, source, tender_id | Record ID, `assam` or `hp`, portal tender ID |
| title, description, category, contract_type, place, pincode | From the source. Category dashes standardised, pincode as 6 digits |
| buyer_id, buyer, org, office, state | `buyer` is the name as written. `org` is the organisation it was linked to |
| method, method_raw | OCDS code (`open`, `limited`, `direct` or empty) and the source wording |
| published, closes, opens | Portal times as printed, no time-zone change |
| clear_days | `opens − published − 1` in dates. Empty if opening is not after publication |
| estimate, award_value | Rupees. Award value is the sum of awards |
| bid_list, bid_field | Bids in the bid list, and the separate bidder-count field |
| award_count, price_ratio | Awards in the record, and award ÷ estimate. The ratio is empty unless there is one award on the same scale as the estimate |
| amendment, amended | Recorded change (`cancelled`, `re-tendered` or `cancelled or re-tendered`) and its date |
| supplier_id, supplier, supplier_kind, awards | Largest award's winner. Individuals are shown as a code |
| fy, peer_group | Financial year (April to March), comparison group for F2b and F3 |

## Other tables
| Table | Rows | Meaning |
|---|---|---|
| bid | 47,958 | One bidder on one tender. Assam only |
| award | 10,163 | One award |
| name | 14,941 | Each spelling in each source, its kind (firm or person), group ID, display name and caution (`REPEATED` or `SHORT_NAME`). **`name_raw` holds real names and must never leave the server** |
| link | 906 | Each pair of similar firm names, the rule, and whether it was merged. See [NAME_LINKING.md](NAME_LINKING.md) |
| buyer | 222 | Each buyer name, its organisation and the rule |
| cppp | 1,328 | Matching CPPP award records |
| peer | 151 | Comparison groups per indicator, with size, median and percentiles. 42 of 93 have 30 or more tenders for F2b, and 19 of 58 for F3 |
| ocp131 | 33,846 | Stage of the tender in OCP 131 |
| reissue | 905 | A cancelled tender, the one that replaced it, and the days between |
| indicator | 237,300 | One result per tender and indicator, with inputs, calculation and fingerprint |
| raw_record | 47,460 | The source record as JSON with sorted keys, its position in the file and SHA-256 |
| ledger | 330,581 | One change or problem in one field |

## Built in memory when the server starts
| Table | Meaning |
|---|---|
| win | One row per supplier and tender. `counted` is the award value that can be added up. It is empty when the value is missing or more than 10 times apart from the estimate |
| supplier | One row per firm: wins, award total, awards left out, tenders bid on, spellings |

A supplier ID such as `S11774` can change when the data is rebuilt, so do not store or publish links to it.

## ledger
Columns: ocid, source, field, original, normalized, transformation, status, reason, version, processed_at.

| Status | Meaning | Example |
|---|---|---|
| REPAIRED | Only one reading was possible | `2016-23-09` read as 23 September 2016 |
| INFERRED | Two readings possible, one chosen for a stated reason | `2016-10-09` read as 10 September 2016 |
| FLAGGED | Kept or left empty, not guessed | "Auction" has no matching OCDS code |
| CONFLICT | Two counts disagree, both kept | Field says 5, bid list has 1 |
| INVALID | Can't be used | An estimate of 0 |

**Why the day-first reading is safe:** 104,314 Assam dates can only be year-day-month, and none can only be year-month-day. The pipeline stops if that ever changes.
