# 1.22.1: organize page multi-select and Ctrl+X / C / V

Date: 2026-11-30. Project: `lobj-view`. Version 1.22.1. Follows [261127c](261127c_organize_page_file_rules_v12012.md).

## User request
- In the organize tab, behave like Windows Explorer: select folders, Ctrl+X, go elsewhere, Ctrl+V to move; multi-select with Shift / Ctrl; Ctrl+C works the same (copy). Moved items must keep their attributes.
- Follow-up: cross-disk moves must work too. Then update TODO.md and the version notes.

## Decisions & rationale
- One endpoint `POST /api/entries-paste` for both modes; all checks run on the whole batch first so a bad item changes nothing.
- Move = `rename` (attributes untouched). On `ErrorKind::CrossesDevices` fall back to recursive copy preserving mtime, then delete the source; a failed copy removes the partial destination.
- Selection became a `Set` plus anchor; single-item action bars show only when exactly one item is selected. Shortcuts are ignored inside inputs/dialogs.
- Version bumped to 1.22.1 (development line after the 1.21.1 release).

## Verification
curl against a temp root: move, copy, mtime kept, same-name 409, move-into-self 400, `/tmp` (tmpfs) → `/home` cross-device move. `tsc --noEmit`, `npm run build`, `cargo build` pass. Not tested in a browser.

## Open
- No progress for large cross-disk moves; no rollback of earlier items if a later one fails; plain files cannot be selected; no overwrite/merge option.
