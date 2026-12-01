# 1.26.2: sort file list by name / modified date

Date: 2026-12-01. Project: `lobj-view`. Version 1.26.2.

## User request
- View and organize pages: switch sort between name and last-modified date, ascending/descending, like a normal file manager.

## Decisions & rationale
- Backend `/api/lobj` adds `mtimes` (name -> unix ms); sorting stays client-side (`web/src/sort.ts`) so the toggle needs no extra design on the server beyond data.
- Dirs/zips always before files; ties by name asc; setting in localStorage shared by both pages; default name asc = previous behaviour.
- Other pages (stat, to-lobj2, picker dialog) untouched.

## Verification
curl shows `mtimes`; tsc + vite build + cargo build pass. Not tested in a browser. Inside a zip the cached files carry extraction time, so date sort is meaningless there.
