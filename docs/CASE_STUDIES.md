# Three case studies for judges

These are real public tenders. Every figure comes from the source record and can be replayed in the app. `tests/test_cases.py` fails if a figure below stops matching the data.

| Case | What it shows | Time |
|---|---|---|
| [1. The road repair with 4 days to bid](#case-1-the-road-repair-with-4-days-to-bid) | A flag you can recheck, and a tool that refuses to guess | 90 seconds |
| [2. The sewage plant put out three times](#case-2-the-sewage-plant-put-out-three-times) | One work followed across three separate records | 60 seconds |
| [3. The lift contract with one bid](#case-3-the-lift-contract-with-one-bid) | A correct flag with an ordinary explanation | 45 seconds |

**Before you start:** run the server (see the [README](../README.md)) and open the three links in separate tabs. The cases need no internet.

**Say this first:** "A flag is a reason to look closer. It is not proof of corruption."

---

## Case 1: The road repair with 4 days to bid

**Open:** <http://127.0.0.1:8766/tenders/ocds-f5kvwu-2022_PWD_26636_1>

Assam's Public Works Roads Department asked for bids to rebuild damaged parts of three roads in Guwahati. The estimate was ₹3.15 crore.

### Step by step
1. **Read the strip of facts at the top.** 4 days to bid. Published 17 August 2022, bids opened 22 August 2022.
2. **Look at "Under 21 clear days to bid".** It is triggered. Assam's rule asks for at least 21 clear days in open bidding.
3. **Look at "Unusually short bidding window".** Also triggered. Among 2,182 similar tenders, the shortest 5% had 7 days or fewer, and the middle one had 19.
4. **Press "Replay evidence" on the 21-day card.** Go to step 3, "Cleaning and repairs". The source says `2022-17-08`. There is no month 17, so it can only be 17 August. The repair is written down.
5. **Go to step 6, "Calculation".** 22 Aug − 17 Aug − 1 = 4 clear days, and 4 is less than 21.
6. **Open the green bar.** The result was just worked out again from the source record, and it matches.
7. **Close it, press "Show other checks" and find "Single bid".** It says "Can't compute". The bid list has 1 bid, the bidder-count field says 5, and the central portal says 1. The tool shows all three and does not choose.
8. **Press "See source record".** The dates and the bidder-count field are marked, as they appear in the file.

### What to say
"It would have been easy to report a single bid here. Two of the three numbers say so. But the sources disagree, so we show the conflict and stop."

### What we can't tell
- **Whether the rule was broken.** It counts from the latest advertisement. An earlier press notice would not be in this data.
- **Whether the hurry was justified.** The work repairs damage, and urgent work can have good reasons. The record gives none.
- **Who won.** The source does not record a winner.

### Questions to ask the department
1. When was the first advertisement published, and where?
2. Was a shorter bidding time approved, by whom, and for what reason?
3. How many bids were received: 1 or 5?

---

## Case 2: The sewage plant put out three times

**Open:** <http://127.0.0.1:8766/tenders/ocds-f5kvwu-2021_UDD_21694_2> (the second of the three)

Assam's Urban Development Department wanted a sewage treatment plant in Nagaon. The estimate was ₹11.45 crore each time.

| | First call | Second call | Third call |
|---|---|---|---|
| Published | 13 May 2021 | 9 July 2021 | 25 December 2021 |
| Clear days to bid | 56 | 12 | 22 |
| What happened | Re-tendered on 9 July 2021 | Re-tendered on 24 December 2021 | Awarded |
| Reason recorded | "No Bids received" | "L1 quoted/revised rate is high" | |
| Award | | | ₹12.46 crore, 108.8% of the estimate |

L1 means the lowest bidder.

### Step by step
1. **Look at "Cancelled or re-tendered".** It is triggered. The note says the lowest rate was too high, and a second source, OCP 131, also lists the tender as "Retender".
2. **Open the "Related" tab and see "Tenders with the same title".** It links the first and third calls. The source does not connect them. We matched the buyer and title, and the page says so.
3. **Open the first call.** 56 clear days, and nobody bid.
4. **Go back and open the third call.** No flag is triggered. It had 22 clear days, one more than the rule's minimum, and the award is inside the usual range of 75% to 115%. The winner has 40.9% of what the department awarded that year, but from this one contract, so "One firm wins most" does not flag it.
5. **Look at "Single bid" on the third call, under "Show other checks".** "Can't compute" again: the bid list has 1 bid and the field says 3.

### Another way to show it
Save all three calls to one case, open the case and press "Compare tenders". Tick "Show only rows that differ" to see what changed between the calls.

### What to say
"Seen alone, the third tender looks ordinary. Only the history shows that the price had already been called too high once, and that the final award was still above the estimate."

### A detail worth showing
The second call's publication date is written `2021-09-07`, which could be 9 July or 7 September. We read it as 9 July, like the rest of the file, and mark it "Inferred". The record supports this: bids opened on 22 July, so 7 September would be after the opening.

### What we can't tell
- **What the rejected rate was.** The source has no bid prices, so we can't say whether the final award was lower.
- **Whether the estimate was realistic.** Two failed calls can also mean it was set too low.
- **Whether the three are the same work.** The buyer, title, description and estimate are identical, but no official record links them.

### Questions to ask the department
1. What was the lowest rate in the second call, and why was it judged too high?
2. Was the estimate reviewed before the third call? It did not change.
3. How many bids came in for the third call: 1 or 3?

---

## Case 3: The lift contract with one bid

**Open:** <http://127.0.0.1:8766/tenders/ocds-kjhdrl-2019_PWD_30260_2>

Himachal Pradesh's PWD wanted a year of repair and maintenance for four KONE lifts in the hospital at Tanda, Kangra. The estimate was ₹6.23 lakh.

### Step by step
1. **Look at "Single bid".** It is triggered. The source and the central portal both record 1 bid.
2. **Read the title and the winner.** The lifts are KONE make. The winner is KONE Elevator India Private Limited.
3. **Look at the other cards.** Bidders had 16 clear days, more than the 14 of the middle similar tender. The award was 98% of the estimate. Neither is unusual.
4. **Look at "Under 21 clear days to bid".** "Can't compute. This check does not apply here." It is an Assam rule, and this is Himachal Pradesh.
5. **Replay "Single bid" and go to step 8, "What this does not tell you".** The first limit is that a single bid can be valid.

### What to say
"The flag is correct: there was one bid. The likely reason is ordinary: the maker of the lifts bid to maintain them. A black-box score would have hidden that. We show the evidence and let a person judge."

### What we can't tell
- **Whether others could have bid.** The record does not say if independent lift firms were allowed or invited.
- **Whether the price was fair.** It is close to the buyer's own estimate, and that is all we can say.

### Questions to ask the department
1. Did the conditions limit bidding to the manufacturer?
2. What was paid for the same service in the year before?

---

## If judges ask
| Question | Answer |
|---|---|
| Is this real data? | Yes. The source, file, record number and SHA-256 fingerprint are in step 1 of every replay |
| Do you accuse anyone? | No. There is no overall score and no "clean" label. Every flag lists its limits |
| Why is so much "cannot compute"? | The sources have gaps. For example, only 23% of Assam tenders have a bidder count. We show the gap and do not fill it |
| Two thirds of the Assam tenders you checked are under 21 days. Is the check useful? | It shows how common short windows are: 7,952 of 11,831. To find the unusual ones, use the second check, which compares similar tenders |
| How do you know the calculations are right? | Separate test code works out the results again from the raw records and compares every one, except the short-window comparison, where it checks the cut-offs of sample groups |
| Did AI decide these flags? | No. They are fixed formulas in one public settings file |
| Can you compare prices? | Only with the buyer's own estimate. These sources have no quantities or units |

## Backup case
If a judge wants a price example, open <http://127.0.0.1:8766/tenders/ocds-f5kvwu-2021_TDEP_22437_1>: a river terminal in Guwahati, awarded at ₹289.45 crore against an estimate of ₹115.99 crore, or 2.5 times. The record does not explain the gap. The estimate may cover only part of the work.

## Please don't say
- "This tender is corrupt" or "this firm did something wrong".
- "The rule was broken" in case 1. Say "by portal dates, bidders had 4 clear days".
- "There was only one bidder" in case 1 or case 2. The sources disagree.
- "This tender is clean" about the third call in case 2. Say "no defined risk indicators triggered".
