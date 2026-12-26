# Golden Prosperity — Game Rules

The rules the shared math engine implements. All numeric data lives in
`math/GoldenProsperity.xlsm` (`math/GoldenProsperity.xlsx` is the same math
without the Excel macros). This document describes how that data is used. All
amounts are in credits (cr).

## 1. Layout and wager

- 5 reels × 3 rows, 25 fixed paylines (`Lines` table; row 0 is the top).
- Fixed bet: **80 cr** per paid spin (`Setting: Bet`).
- Denomination: **1¢** per credit (`Setting: Denomination Cents`), so the bet
  is $0.80. The engine works in credits. The game shows the jackpot meters,
  balance, bet, wins and banners in dollars; coin values stay in credits.
- There is no credits-per-line multiplier. Each winning line pays its `Pays`
  table value in credits, and scatter awards are also paid in credits.

## 2. Symbols

| Symbol | Role |
|---|---|
| M1–M4 | High pays |
| F1–F5 | Low pays |
| WW | Wild. Appears on reels 2–5 and substitutes for M1–M4 and F1–F5 only. No pay of its own. |
| SC1 | Scatter. Appears on reels 1–5, at most one visible per reel. |
| MB | Coin. Carries a value or a jackpot. Drives Hold & Spin. |

## 3. Base game spin

0. **MB table draw:** at the start of each base game spin, one MB table is
   drawn from `MB Table Draw`: Low 89, Mid 10, High 1. Every MB value in that
   round comes from the drawn table, including MBs in any Hold & Spin
   triggered during its free games.
1. A stop is chosen uniformly on each base reel, and the reel shows that stop
   plus the next 2 positions, wrapping around the end of the strip.
2. **Line wins:** each line pays its highest left-to-right combination of
   3, 4 or 5 of a kind, with WW substituting. All line wins are added together.
3. **Scatter:** the number of SC1 symbols anywhere on screen.
   - 3 SC1: 6 free games, no credit award.
   - 4 SC1: 6 free games + 400 cr.
   - 5 SC1: 6 free games + 4000 cr.
4. **Hold & Spin trigger** (N = the number of MBs on screen):
   - N ≥ 6: triggers automatically.
   - 1 ≤ N ≤ 5: one draw on the `HoldnSpin MB Trigger` table for N
     (Yes weight : No weight). If it says yes, the **bowl** tops the trigger
     up to 6 coins when Hold & Spin starts (§5).
   - N = 15: board 1 starts full and pays the Grand (§5, §6).
5. **MB values:** every MB that lands, in the base game or free games, gets
   its value at once: one draw from the round's MB table (a credit value,
   Mini, Minor or Major). The value is shown on the coin. MB symbols pay
   nothing unless Hold & Spin triggers.
6. **Order of play** when both features trigger: Hold & Spin first, then free
   games.
7. **Progressive contribution:** every paid spin adds 0.7% of the bet
   (0.56 cr) to the Major meter and 0.2% of the bet (0.16 cr) to the Grand
   meter.

## 4. Free games

- 6 free games, played on `FG Reel1–5`: the base reels with 4–6 extra MB
  per reel (in place of low symbols), so roughly 1 in 6.5 free-game bonuses
  reaches Hold & Spin, with the same pays and no multiplier.
- **Stacked M1:** every free games reel also carries stacks of 4–6 M1 in a
  row. They replace paying symbols only; MB, SC1 and WW stay where they were,
  so the Hold & Spin and retrigger chances are unaffected. M1 stops per reel:
  25 / 15 / 20 / 28 / 26 (base reels: 10 / 3 / 5 / 8 / 4).
- **Retrigger:** 3 or more SC1 adds 6 more games and pays the same 4 SC1 and
  5 SC1 credit awards.
- Hold & Spin (the same four-board feature, with the bowl top-up) can trigger
  during free games under the same rules. Free games resume when it finishes.
- Free games add nothing to the progressive meters, because no wager is made.

## 5. Hold & Spin

Hold & Spin plays on **four boards**, each a 5 × 3 set of positions like the
reels, stacked in one column with board 1 at the bottom. Board 1 is unlocked
from the start; boards 2–4 are locked and unlock as coins collect on the
boards below them (`HoldnSpin Board Unlock`). Every board spins on every
respin, locked or not, each on its own strip (`HoldnSpin Reel 1` – `4`).

| Board | Unlocks when the boards below hold | Coins needed |
|---|---|---|
| 2 | board 1 | 9 |
| 3 | boards 1–2 | 18 |
| 4 | boards 1–3 | 32 |

1. **Start:** the MBs that triggered the feature lock on board 1, at the
   positions they landed on and with the values they landed with. A jackpot
   shown on a triggering coin is paid at its current meter value when the
   coin locks.
2. **Bowl top-up:** if the trigger had 1–5 MBs (the trigger draw said yes),
   the bowl adds coins on random open positions of board 1 until it holds 6
   (`Setting: HnS Auto Trigger MB`). Each added coin gets a draw from the
   round's MB table, like any coin that lands.
3. **Unlocks at the start:** a trigger of 9 or more coins unlocks board 2 at
   once (and so on up the table).
4. **Respins:** one counter for all boards, starting at 3.
5. **Each respin:** every board spins, locked or not. On each board:
   - `HnS Weighted Positions` (1) of its open positions, picked uniformly at
     random, use a *weighted* stop on that board's strip (its `Weight`
     column).
   - Every other open position uses an *unweighted*, uniform stop on the
     same strip.
   - Each position shows only the symbol at its chosen stop. An MB locks and
     gets a draw from the round's MB table; any other symbol counts as a blank.
   - An MB that lands on a **locked** board stays there. It pays nothing and
     does not reset the respins unless the board unlocks; a Mini, Minor or
     Major on it is paid only when the board unlocks, at the meter value then.

   Then every board whose threshold is now met unlocks, in order. Coins that
   landed on a board while it was locked count from then on, including
   towards the next board's threshold, so one respin can unlock several
   boards. If a new MB locked on a board that is unlocked after this respin
   (one that unlocked on it included), the counter resets to 3; otherwise it
   goes down by 1.
6. **End:** the feature ends when the counter reaches 0 or every unlocked
   board is full. Coins left on boards that never unlocked pay nothing.
7. **Award:** the sum of the credit values of every MB on the unlocked
   boards, plus the value of every Mini, Minor and Major won. The same
   jackpot can be won more than once. Each full unlocked board (15 coins)
   also pays a Grand: the first pays the current Grand meter, which then
   resets, so a second full board in the same feature pays the reset value.

Each locked board shows how many coins the boards below it hold against the
number it needs, and how many coins are already waiting on it.

Probability that one position lands an MB on a respin (each strip has 100
stops; MB weight 1, every other stop weight 1 000):

| Board | MBs on its strip | Unweighted position | Weighted position |
|---|---|---|---|
| 1 | 12 | 12% | 0.014% |
| 2 | 3 | 3% | 0.003% |
| 3 | 4 | 4% | 0.004% |
| 4 | 2 | 2% | 0.002% |

The strips set how far features climb. Coins collect on locked boards from
the first respin, so a board often unlocks with coins already on it and
carries the climb straight on to the next board. Board 1 needs a high rate
to reach 9 coins often; boards 2–4 use low rates, otherwise almost every
feature would climb to board 4. The weighted position keeps one open
position on each board almost never filling, which keeps full boards (and
the Grand) rarer.

### MB tables

Low and Mid share the credit values 40 – 4 000. High uses a wider ladder,
160 – 8 000, weighted towards the smaller values, so High coins vary and the
largest ones stay rare. High is drawn for only 1 round in 100; the return
that a larger High share would carry goes into Low's coin values instead.

| Credits | Low | Mid | High |
|---|---|---|---|
| 40 | 4 769 | 4 490 | – |
| 80 | 363 | 278 | – |
| 160 | 99 | 79 | 3 678 |
| 240 | 36 | 30 | 267 |
| 320 | 38 | 34 | 259 |
| 400 | 120 | 115 | 253 |
| 800 | 58 | 73 | 220 |
| 1 200 | 3 | 5 | 193 |
| 1 600 | 5 | 9 | 167 |
| 2 000 | – | – | 146 |
| 2 400 | – | – | 128 |
| 3 200 | – | – | 97 |
| 4 000 | 42 | 420 | 73 |
| 6 000 | – | – | 37 |
| 8 000 | – | – | 15 |
| Mini / Minor / Major | 26 / 8 / 1 | 26 / 8 / 1 | 26 / 8 / 1 |
| **Average credit value** | **96 cr** | **368 cr (3.8×)** | **552 cr (5.8×)** |
| **Draw weight** | **89** | **10** | **1** |

Every table's credit weights total 5 533, and each has Mini 26, Minor 8 and
Major 1. The jackpot odds per MB are therefore the same in all three: the
Major is 1 in 5 568 per MB, about 1 in 30 000 rounds overall.

## 6. Jackpots

| Jackpot | Value | Won by |
|---|---|---|
| Mini | 1 000 cr, static | an MB table draw |
| Minor | 2 500 cr, static | an MB table draw |
| Major | 50 000 cr reset + 0.7% of each bet | an MB table draw |
| Grand | 1 000 000 cr reset + 0.2% of each bet | each full Hold & Spin board (15 coins), paid when Hold & Spin ends |

- **Paying a progressive:** a progressive pays its current meter value, and
  the meter then resets.
- **Grand on the triggering spin:** 15 MBs on screen fill board 1, which
  unlocks board 2 at once; Hold & Spin plays on, and board 1's Grand is paid
  with the rest of the award when it ends.
- **More than one Grand:** the first full board pays the meter; the meter
  resets, so any further full board in the same feature pays the reset value.
- **Meter precision:** meters are kept in hundredths of a credit so that
  increments stay exact integers. Awards are paid in whole credits, rounded down.

## 7. Math summary

Measured over 100 million simulated rounds (seed 20261225), at a bet of
80 cr. Base game and trigger rates are unchanged from the one-board game.

| | Target | Result |
|---|---|---|
| Total RTP | 90% | 90.02% ± 0.52% simulated |
| Base game (lines + scatter pays) | ≈ 35% | 35.7% (exact) |
| Free games trigger | ≈ 1 in 120 | 1 in 121 (exact) |
| Hold & Spin trigger (base game) | ≈ 1 in 120 | 1 in 120 (exact) |
| Free-game bonuses that reach Hold & Spin | ≈ 1 in 6 | 1 in 6.5 |
| Boards unlocked when Hold & Spin ends (1 / 2 / 3 / 4) | 15 / 45 / 25 / 10 (in proportion) | 14.5% / 47.1% / 28.3% / 10.2% |
| Major jackpot | ≈ 1 in 50 000 rounds | 1 in 30 000 |
| Grand jackpot | — | 1 in 272 000 (367 hits) |

### Where the return comes from

| Source | Return |
|---|---|
| Base game lines + scatter | 35.7% |
| Free games lines + scatter | 14.5% |
| Hold & Spin credits (base / in FG) | 25.9% / 4.3% |
| Mini / Minor / Major / Grand | 1.1% / 0.9% / 2.8% / 4.8% |

### Hold & Spin

| Boards unlocked when it ends | Share of features |
|---|---|
| 1 | 14.5% |
| 2 | 47.1% |
| 3 | 28.3% |
| 4 | 10.2% |

- Average Hold & Spin award: 41× bet (Low table 33×, Mid 99×, High 145×).
- A 1–5 coin trigger gets 2.7 coins from the bowl on average.
- A full board (and so a Grand) ends 1 feature in 2 600.
- Standard deviation per round is about 27× bet; the largest round won
  16 765× bet.
- The Grand is 4.8% of the return and hit 367 times in 100M rounds, so the
  total RTP carries a ±0.5% simulation margin.
