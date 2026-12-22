# 2.6.4: beginner help on the CT tab

## Request
Add "?" helper icons to the CT tab for a first-time user, structured as what it is / when to use it / how to use it.

## Done
`web/src/ct-help.ts` (zh / en / vi, kept out of i18n.ts), one "?" per control group plus an all-in-one guide button; reuses `help.css` (added `box-sizing` so the dialog fits narrow screens).

## Verified
Headless Chromium: every button opens its section without toggling controls; desktop and 400 px width.
