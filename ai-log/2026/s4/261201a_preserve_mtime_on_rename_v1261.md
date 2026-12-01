# 1.26.1: keep lastwritetime when renaming files / folders

Date: 2026-12-01. Project: `lobj-view`. Version 1.26.1.

## User request
- Organize page: name processing (files / folders) must keep lastwritetime; only content changes should change write times.

## Decisions & rationale
- File rename keeps the file's own mtime, but the containing folder's mtime is bumped (and a renamed folder's parent too). So snapshot affected folders' mtime before renaming and restore after (`snapshot_dir_times` / `restore_dir_times` in `zipsync.rs`), mapping original paths to renamed ones.
- Applied to `file_rule` (files and dirs mode), `dir_mask`, `dir_rename`. Not applied to paste/move/new-folder: their content really changes.

## Verification
curl on Linux with 2020 timestamps: all folder times unchanged after file rule, dir rule, dir rename. Windows not tested.
