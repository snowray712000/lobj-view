# 2.4.9: Organize tab — select files (.lobj2) and multi-select delete

Date: 2026-12-17. Project: `lobj-view`. Version 2.4.9.

## User request
- Organize tab: files such as `.lobj2` cannot be selected; deleting there is faster than in the View tab (which loads the file). Support multi-select.

## Findings
- `organize.ts` already had multi-select (Ctrl/Shift/Ctrl+A, cut/copy/paste, drag, Delete) but only for folders/zips; file `<li>` had no selection wiring.
- `/api/entries-delete` rejected anything except dirs and `.zip`.
- First test: right-click delete after multi-select still deleted only one file, because the per-item context menu (`ctxmenu.ts`, `/api/file-delete`) only knows the clicked path.

## Implementation
- `organize.ts`: file rows get `data-dir`, enter `order` (`isFile`), click/drag wiring; delete bar shows for any selection; rename/flatten/mask stay single-folder only.
- `zipsync.rs`: `entries_delete` accepts any regular file on disk (not inside a zip).
- `ctxmenu.ts`: exported `showItemsMenu`; `organize.ts` `multiMenu` intercepts contextmenu / pointerdown (capture) on selected rows when 2+ selected and shows "Delete N selected" -> `deleteSel()`. i18n `selDelete` (zh/en/vi).

## Result
- tsc, cargo check, vite build pass; user tested in browser: multi-select right-click delete works.

## Open
- Deleting files has no confirm dialog (Delete key / bar button), only non-empty folders ask.
