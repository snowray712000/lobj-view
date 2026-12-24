# 2.8.1: preview documents on the organize page

## Request
- Double-click a `.md` file on the organize page to read it in a dialog.
- List `.md .txt .json .csv .xlsx` whether or not "All files" is ticked, and preview all of them; for a workbook with more than one sheet, pick the sheet first. Dialog width close to the window. Use Rust `calamine` for reading Excel.
- Then: fix the "zip" action row showing for non-zip selections.

## Done
- `/api/text` (md / markdown / txt / json / csv, 5 MB) and `/api/sheet?path=&sheet=` (xlsx, 20 MB, `calamine`; at most 2000 rows × 200 columns) in `src/lobj_api.rs`. Same path confinement as `/api/lobj`; the extension is checked on the resolved file, so a symlink cannot expose another type.
- `web/src/preview.ts`: Markdown via `marked` + `DOMPurify` (the page can delete files, so file content is never trusted), plain text, CSV / sheet tables with fixed headers. Text encoding: UTF-8, UTF-16 BOM, else Big5.
- The organize page always lists with `all=1` and filters on the client when "All files" is off; the viewer page's listing is unchanged.
- Action rows: `[hidden]` now means `visibility: hidden`, not `display: none`, so the list does not move on the first click of a double-click (see 261223h).

## Limits
- Excel number formats are not applied (25% shows as 0.25); formulas show the cached value.
- Zip extraction still keeps only model / zip / `.dcm` files, so documents inside a zip are not listed.

## Verified
Headless Chromium with generated test files: every type opened by double-click, a four-sheet workbook, a 2100-row sheet, a broken xlsx, injected scripts not run; action-row visibility and list position. Table cells wrapping mid-word was found there and fixed. Not tried with the user's real data.
