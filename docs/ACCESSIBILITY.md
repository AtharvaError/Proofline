# Accessibility check

First checked on 28 December 2026, and again on 29 December after the redesign (version 1.0.0), against WCAG 2.2 level AA as a guide.

## Result
For version 1.0.0 the automatic checker (axe-core 4.14.1) finds no failures on 18 addresses, including the replay, at 1366 and at 320 pixels wide, with motion off. No page scrolls sideways. Version 1.1.0 was checked the same way on the pages it changed, the Overview and four unusual tenders. The hand tests in the table were made on earlier versions, except the last row. A checker finds only part of all problems, so the list below was tested by hand as well.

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
| Pause button stops all movement, and is remembered | Works, new in 1.0.0 |

## Not tested
- **A real screen reader.** The names, roles and announcements were read from the page, not listened to. NVDA is free on Windows and would be the next step.
- **Windows high-contrast mode.** The charts are marked to keep their colours, but nobody has looked at it.
- **Voice control**, and people who use these tools every day.
- **Saved PDF files** with a screen reader. The printed layout was looked at and is fine.

## Choices to know about
- The timeline picture on a tender is hidden from screen readers. The numbered list under it has the same dates. With motion off the finished picture is shown, without the light or the "Play again" button.
- The moving dots are hidden from screen readers and can't be reached by keyboard. The counts under them are links to the same tenders, and are also read out when a check is chosen.
- The checker can't judge the contrast of text that sits over the moving dots. It is white or near white on dark indigo.
- The bidding-time chart is hidden from screen readers. The table below it has the same figures.
- The network drawing's lines are hidden from screen readers. The table below it lists the same links, with the same buttons.
- The comparison table is wide by nature and scrolls sideways on a small screen.
- The Tender Explorer has two main headings: the page and the tender.

## Keep it this way
Give every new page `useTitle`, wrap wide tables in `Wide`, and use `Out` for links to other sites. All three are in `frontend/src/ui.tsx`.
