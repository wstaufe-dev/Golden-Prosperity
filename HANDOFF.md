# Golden Prosperity — Handoff

Where the project stands, how to work on it, and what is still open.
Last updated 2026-12-24.

## Links

| | |
|---|---|
| Play (public) | https://wstaufe-dev.github.io/Golden-Prosperity/ |
| Play (claude.ai artifact, private) | https://claude.ai/artifact/J2KZPz6TT9BQPLArZJEoFF |
| Play offline | `Play Offline.html` in the repository (double-click; no setup) |
| Repository | https://github.com/wstaufe-dev/Golden-Prosperity (branch `main`) |
| Download as zip | https://github.com/wstaufe-dev/Golden-Prosperity/archive/refs/heads/main.zip |
| Rules and math results | [`docs/RULES.md`](docs/RULES.md) |
| Setup, tools and commands | [`README.md`](README.md) |
| Notes for coding agents | [`AGENTS.md`](AGENTS.md) (Claude also reads [`CLAUDE.md`](CLAUDE.md)) |

## What it is

A copy of the Golden Fortune prototype (Claude-Proto) with a new Hold & Spin.
The theme, art, base game, free games, jackpots and tools are Golden
Fortune's; the playable game and the Monte Carlo simulator still share one
presentation-free engine.

- **Bet** 80 cr at 1¢ ($0.80), fixed 25 lines.
- **Coins** (MB): every coin that lands gets its value at once from the coin
  table drawn for the round (Low / Mid / High, weights 85 / 10 / 5). 6 or more
  coins start Hold & Spin; 1–5 get a trigger draw, and when it says yes the
  **bowl** adds coins to bring the trigger up to 6.
- **Hold & Spin on four boards**: the triggering coins lock on board 1.
  Board 2 unlocks at 9 coins on board 1, board 3 at 18 across boards 1–2,
  board 4 at 32 across boards 1–3 (a 9+ coin trigger opens board 2 at once).
  Locked boards stay dark; unlocked boards spin together on one 3-respin
  counter that resets whenever a coin lands. Every coin on every board pays;
  each full board pays a Grand (the first the meter, any more the reset value).
- **Free games**: unchanged from Golden Fortune, and they trigger the same
  four-board Hold & Spin.
- **Jackpots**: Mini 1,000 and Minor 2,500 (static); Major 50,000 + 0.7% and
  Grand 1,000,000 + 0.2% of each bet (progressive).

## State

Done and pushed to `main`:

- Engine with the four-board feature, the bowl top-up and board unlocks;
  simulator reports boards unlocked, full boards and bowl coins; 79 tests.
- PixiJS game: the four boards 2 × 2 in place of the reels, lock plates that
  count towards each unlock, an unlock moment, the bowl spraying coins onto
  board 1, a respins and running-win band, and collection into the bowl.
  Debug panel scenarios for 6+ coins, a bowl top-up (2–4 coins), 9 coins
  (two boards from the start) and 12–14 coins.
- Math workbook `math/GoldenProsperity.xlsm` (with the Excel macros and Tools
  tab) and its macro-free copy `math/GoldenProsperity.xlsx`; new table
  `HoldnSpin Board Unlock`.
- Three builds: GitHub Pages (on every push), the claude.ai artifact
  (updated by hand) and `Play Offline.html` (committed).

Math, 100,000,000 rounds (details in `docs/RULES.md` §7):

| | Result |
|---|---|
| RTP | 90.17% ± 0.30% |
| Base game (lines + scatter) | 35.7% |
| Free games / Hold & Spin (base) | 1 in 121 / 1 in 120 |
| Average Hold & Spin award | 41× bet |
| Boards unlocked at the end (1 / 2 / 3 / 4) | 64% / 19% / 10% / 7% |
| Major / Grand | 1 in 44,000 / 1 in 2.3 million |
| Std dev per round | 15× bet |

## Open items

1. **Check the workbook in Excel.** The `.xlsm` was built without Excel. It
   opens in LibreOffice with its macros and buttons, but hasn't been opened in
   Excel yet. Open it, click **Export Math Config**, and check that
   `math/goldenprosperity.config.json` comes out the same apart from its
   `source` line.
2. **Tuning choices to review.**
   - The respin coin chance is 5% per position (Golden Fortune uses 12%). At
     12%, almost every feature that reached board 2 went on to open all four.
   - Coins don't land on locked boards: they stay dark until they unlock.
     When they collected coins while locked, unlocks cascaded the same way.
   - Coin values are about 15% lower than Golden Fortune's to hold 90%.
   - The unlock thresholds (9 / 18 / 32) are in the workbook and can be
     changed there.
3. **Grand odds.** Too rare to measure well by simulation (44 hits in 100M
   rounds).
4. **Workflow update.** GitHub warns that the Pages workflow's actions
   target Node.js 20; bump them before GitHub drops it.
5. **Real art.** All art is drawn in code; symbols and coins can be replaced
   through `web/public/assets/manifest.json` (see README).

## Working on it

Typical math loop (Windows): edit `math/GoldenProsperity.xlsm` and save →
**Export Math Config** (button or batch file) → `Run Simulation.bat` →
**Import Sim Results** → `Play Prototype.bat`, or reload `Play Offline.html`.
Command-line equivalents: `npm run export-config`,
`npm run sim -- --rounds 10000000`, `npm run dev`.

Keep in step:

- **Math tables:** `tools/export-config.ts`, `src/engine/config.ts` and the
  VBA in `tools/excel/ProtoTools.bas` read and check the same tables; change
  all three together. After changing the `.bas`, run
  `python3 tools/excel/vba_project.py update math/GoldenProsperity.xlsm tools/excel/ProtoTools.bas`.
  Never write the `.xlsm` back with ExcelJS (it drops the macros).
- **Math and rules:** the workbook and `docs/RULES.md` describe the same
  game; update both, including the §7 summary after a tuning run.
- **Builds:** after a game change run `npm test`, `npm run typecheck` and
  `npm run build:offline` (commit `Play Offline.html`), then
  `npm run build:artifact` and update the artifact above. Pushing to `main`
  redeploys GitHub Pages.
- **Award logic** lives only in `src/engine/`; `web/` animates engine events.
- **Line endings:** `.bat`, `.bas` and `.ps1` keep CRLF.

## Rule: original content only

The game's look and names are its own. The four-board feature was designed
from a third-party reference document; nothing from that document's source,
its games, its studio or its feature names goes into this repository, in
files, file names, commit messages or branch names. Use this game's own
names: Hold & Spin, boards, unlocks, the bowl, coins.
