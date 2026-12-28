# Accessibility check

Checked on 28 December 2026, against WCAG 2.2 level AA as a guide.

## Result
The automatic checker (axe-core 4.14.1, with its target-size rule on) finds no failures on 14 pages and the relationship network added later, at 1440 and at 320 pixels wide, or in the replay, source record, save and filter panels at 1440. A checker finds only part of all problems, so the list below was tested by hand as well.

| Tested by hand | Result |
|---|---|
| Skip link, visible focus, tab order on the tender page | Works |
| Dialogs keep focus inside, close with Escape and return focus | Works |
| Opening a page moves focus to it and reads out its title | Fixed |
| Saving a note and removing evidence keep focus and confirm | Fixed |
| Scrolling wide tables with the arrow keys | Fixed |
| No sideways page scrolling at 320 pixels (400% zoom) | Fixed |
| Text contrast on five main pages, at least 4.5 to 1 | Works |
| Meaning never by colour alone: every state has a word and an icon | Works |

## Not tested
- **A real screen reader.** The names, roles and announcements were read from the page, not listened to. NVDA is free on Windows and would be the next step.
- **Windows high-contrast mode.** The charts are marked to keep their colours, but nobody has looked at it.
- **Voice control**, and people who use these tools every day.
- **Saved PDF files** with a screen reader. The printed layout was looked at and is fine.

## Choices to know about
- The bidding-time chart is hidden from screen readers. The table below it has the same figures.
- The network drawing's lines are hidden from screen readers. The table below it lists the same links, with the same buttons.
- The comparison table is wide by nature and scrolls sideways on a small screen.
- The Tender Explorer has two main headings: the page and the tender.

## Keep it this way
Give every new page `useTitle`, wrap wide tables in `Wide`, and use `Out` for links to other sites. All three are in `frontend/src/ui.tsx`.
