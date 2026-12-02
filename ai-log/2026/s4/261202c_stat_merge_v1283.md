# 1.28.3: /stat merges sub-dataset stat.csv files

Date: 2026-12-02. Project: `lobj-view`. Version 1.28.3.

## User request
- Remove the "save stat.csv" button (auto-save makes it redundant).
- In a folder `aaa` whose subfolders `bbb`, `ccc` are already-counted datasets, "stat" should combine their stat.csv instead of reporting "no .lobj2".

## Decisions & rationale
- Per subfolder: if it has stat.csv, merge its rows (no recompute); otherwise count its .lobj2 as before. Frontend only.
- `dataset_name` kept per row (fallback: subfolder name), so merged results stay correct and can be merged again at a higher level.

## Verification
tsc, vite build, cargo build pass; user tested in browser OK.
