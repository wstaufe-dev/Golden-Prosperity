# Project notes for coding agents

Golden Prosperity: a 5 × 3 slot prototype whose playable game and Monte Carlo
simulator share one math engine. Its Hold & Spin plays on four boards that
unlock as coins collect. Read [`HANDOFF.md`](HANDOFF.md) for status and open
items, [`README.md`](README.md) for setup and commands, and
[`docs/RULES.md`](docs/RULES.md) for the game rules and math results.

## After a change that affects the game

For changes to the math workbook, engine, presentation or art:

1. `npm run export-config` if the math workbook changed
2. `npm test` and `npm run typecheck`
3. `npm run build` to confirm the game builds, and `npm run build:offline`
   (rewrites `Play Offline.html`, which is committed)
4. Commit and push. GitHub Pages (https://wstaufe-dev.github.io/Golden-Prosperity/)
   redeploys from `.github/workflows/pages.yml` on every push to `main`.

## Working rules

- Math data lives in `math/GoldenProsperity.xlsm`; rules in `docs/RULES.md`.
  Keep both in sync, including the math summary in `docs/RULES.md` after a
  tuning run.
- `math/GoldenProsperity.xlsm` is the math source and holds the Excel tool
  macros (source: `tools/excel/ProtoTools.bas`); `GoldenProsperity.xlsx` is
  kept as a copy without macros, with matching math. Edit the `.xlsm` only
  with a tool that keeps the VBA project (e.g. openpyxl with `keep_vba=True`);
  ExcelJS drops macros, so never write the workbook back with ExcelJS.
- After changing `tools/excel/ProtoTools.bas`, update the `.xlsm` macros with
  `python3 tools/excel/vba_project.py update math/GoldenProsperity.xlsm tools/excel/ProtoTools.bas`
  (no Excel needed), then `npm run export-config`, since the workbook's hash changes.
- The macro **Export Math Config** builds and checks the JSON (and the `.js`
  copy the offline page reads) itself, in VBA (no outside programs: the
  designer's laptop blocks them). Its table reading and checks copy
  `tools/export-config.ts` and `src/engine/config.ts`; change all three
  together. `Export Math Config.bat` and `Import Sim Results.bat` do the same
  jobs without macros; keep them working.
- The `.bat`, `.bas` and `.ps1` files must keep CRLF line endings
  (`.gitattributes` marks them `-text`).
- All award logic belongs in `src/engine/`; `web/` only animates engine events
  and never recalculates an outcome.
- Original content only: no names, text or images from other commercial games,
  in files, file names, commit messages or branch names. The four-board
  feature came from a third-party reference document: keep every reference to
  that source, its games, its studio and its feature names out of the
  repository, and use only this game's own names (Hold & Spin, boards, the
  bowl, coins). Check before every commit.
