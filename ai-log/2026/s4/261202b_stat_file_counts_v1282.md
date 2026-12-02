# 1.28.2: /stat file counts + hide empty primary teeth

Date: 2026-12-02. Project: `lobj-view`. Version 1.28.2.

## User request
- Files != cases, so also count files (upper / lower). CSV: put the two columns right after `upper`,`lower`; no total `files` column (= upper_files + lower_files). Stats table: also at the front.
- Hide primary-tooth FDI (`[5-8][1-8]`) rows whose count is 0.

## Decisions & rationale
- File counts include study files and files skipped in ortho cases; jaw from filename, label as fallback when loaded.
- Table rows have no % for file counts. Primary-tooth hiding is display only; CSV keeps all FDI columns for stable layout. Old CSVs load with 0 file counts.

## Verification
Unit tests, tsc, vite build, cargo build pass; user tested in browser OK.
