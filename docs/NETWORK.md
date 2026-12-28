# Relationship network

It answers one question: who bought from whom, and where is the record?

## How it works
Start from a firm, a buyer or a tender. The drawing has three columns:

| Start | Next | Then |
|---|---|---|
| Firm | Buyers it won from | Other firms that won from those buyers |
| Buyer | Firms that won from it | Other buyers those firms won from |
| Tender | Its buyer, on the left | Its winner and other bidders, on the right |

Select a box to move it to the centre. Select a line, or "Show records" in the table, to see the tenders behind it. They come from the same search as the Tender Explorer, and a test checks that the numbers are equal.

## What it leaves out, and says so
- **Limits.** The first step shows at most 8 links, by number of tenders. The second shows up to 3 more for each. The page gives the full count for the first step.
- **Individual contractors.** They are not in the firm and buyer views, and the page says how many tenders that hides. On a tender they appear by code.
- **Tenders without a recorded winner.** Only 12% of Assam tenders name one, so most links in Assam are missing.

## What we chose not to draw
- **Firms that bid on the same tenders.** A line between two firms looks like collusion, and shared bidding is normal in a small market.
- **Shares of a buyer's spending, or concentration.** Those are F4 to F6. They wait until two people have checked the firm names.
- **Value on the lines.** Many awards are unit rates and can't be added up.

## Why it is provisional
A line joins a firm to a buyer through its name. If two spellings are wrongly joined, a line is too thick. If one firm is listed twice, its line is split in two. See [NAME_LINKING.md](NAME_LINKING.md).

A thick line means many recorded wins. It is not a sign of wrongdoing.

Links to a firm can change when the data is rebuilt, so do not put them in slides.
