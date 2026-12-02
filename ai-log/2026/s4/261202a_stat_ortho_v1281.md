# 1.28.1: /stat detects ortho (矯正) cases + auto-save stat.csv

Date: 2026-12-02. Project: `lobj-view`. Version 1.28.1.

## User request
- Segment cases: `lower` + `lower_study` (with/without base) are normal; ortho cases have several lower/upper in one folder (`lower_01`, `lower_14`, not all steps) or "stage"/"step" in names.
- Ortho cases may involve extraction so FDI differs per stage; stats should only look at the first one.
- Show the ortho flag in the UI/CSV; auto-save stat.csv after computing.

## Decisions & rationale
- Detect from filenames only (no file reads): >=2 non-study files for one jaw, or stage/step in any name. Ortho -> keep only the first file per jaw (natural sort; non-study preferred). "first tooth" interpreted as first file per jaw.
- `ortho` added to `/api/stat-case`, a table row and the last CSV column (old CSVs load as non-ortho).
- Auto-save after compute via shared `saveCsv()`; failure (remote) is ignored, manual button kept.

## Verification
4 unit tests in `dataset_stat.rs` pass; tsc/vite build and cargo build pass; user tested in browser OK.
