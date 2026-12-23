# 2.6.14: long folder names broke double-click on the organize page

## Request
Clicking a folder with a very long name wrapped the "zip" and "folder" action rows, so the second click of a double-click missed. Either don't wrap, or shorten the name.

## Cause
Both rows sit above the list. A wrapped name made them taller and pushed the list down (66px in the reproduction).

## Done
Both suggestions: `showName` in `web/src/organize.ts` shortens names over 15 characters to first 6 + `…` + last 6 (full name in the tooltip), and the two rows are one fixed-height line (horizontal scroll on narrow windows).

## Noticed, not changed
`#l2 .row { display: flex }` overrides `hidden`, so the zip row is always visible. Hiding it properly would make the list move when a zip is selected.

## Verified
Headless Chromium at widths 1200 and 600: list shift 0 and double-click enters for a short name, a long name and a zip. The user then tried it.
