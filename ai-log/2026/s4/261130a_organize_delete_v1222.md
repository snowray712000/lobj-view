# 1.22.2: organize page delete (empty leftover folders)

Date: 2026-11-30. Project: `lobj-view`. Version 1.22.2. Follows [261127d](261127d_organize_cut_copy_paste_v1221.md).

## User request
- After cut/paste moves items, empty folders are left behind; provide Delete for folders too.

## Decisions & rationale
- `POST /api/entries-delete`: default removes only empty folders (`remove_dir`), so the common case (leftover empties) is safe and silent. If any selected folder is not empty the whole batch is refused with 409 `{not_empty:[...]}`; the UI asks once, then resends with `recursive: true`. Zip files are removed too; root and its ancestors are refused.
- UI: a "delete" button row shown whenever something is selected (also multi-select), plus the Delete key (ignored in inputs/dialogs).

## Verification
curl: empty delete, non-empty 409, recursive, root 400. `tsc`, `npm run build`, `cargo build` pass. Not tested in a browser.

## Open
- No trash / undo.
