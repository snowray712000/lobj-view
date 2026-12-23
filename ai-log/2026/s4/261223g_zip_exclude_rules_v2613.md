# 2.6.13: exclude rules for "Zip folder"

## Request
When zipping a dataset, skip some folders, gitignore style (e.g. `**/pydosert/` for `lung01/pydosert`). Then: an ignore-case checkbox.

## Done
- `/api/zip-dir` takes `exclude` (rule text) and `ignore_case`; the `done` line returns `excluded` (names; a skipped folder is listed once).
- `zip_excludes` in `src/lobj_api.rs` builds an `ignore::gitignore::Gitignore` rooted at the folder being zipped. `case_insensitive` must be set before `add_line`.
- Excluded folders are not walked (so `!` cannot re-include files inside, as in git); `dir_bytes` skips them too so progress stays right.
- Organize page: collapsible rule box (rule count in the title) and checkbox, both kept in localStorage; help text and zh / en / vi strings.

## Behaviour
Case-sensitive by default on every OS; git instead follows `core.ignorecase`.

## Verified
`cargo test zip` (rules, negation, folder-only pattern, ignore case), `npm run build`, and a curl call to `/api/zip-dir` on a temporary server (before the ignore-case option). The page was not clicked through in a browser.
