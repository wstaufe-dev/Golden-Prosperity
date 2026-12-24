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
   drawn from `MB Table Draw`: Low 85, Mid 10, High 5. Every MB value in that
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
reels. Board 1 is unlocked from the start; boards 2–4 are locked and unlock
as coins collect on the boards below them (`HoldnSpin Board Unlock`):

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
5. **Each respin:** only unlocked boards spin. On each unlocked board:
   - `HnS Weighted Positions` (1) of its open positions, picked uniformly at
     random, use a *weighted* stop on the `HoldnSpin Reel`, using
     `HoldnSpin Reel Weights`.
   - Every other open position uses an *unweighted*, uniform stop on the
     same strip.
   - Each position shows only the symbol at its chosen stop. An MB locks and
     gets a draw from the round's MB table; any other symbol counts as a blank.

   Then every board whose threshold is now met unlocks, in order. A board
   unlocks empty and spins from the next respin on. If at least one new MB
   locked anywhere, the counter resets to 3; otherwise it goes down by 1.
6. **End:** the feature ends when the counter reaches 0 or every unlocked
   board is full. (The thresholds never exceed what the boards below can hold,
   so full boards always unlock the next one; the feature can only end full
   with all four boards full.)
7. **Award:** the sum of every locked MB's credit value on all boards, plus
   the value of every Mini, Minor and Major won. The same jackpot can be won
   more than once. Each full board (15 coins) also pays a Grand: the first
   pays the current Grand meter, which then resets, so a second full board in
   the same feature pays the reset value.

A locked board shows how many coins the boards below hold against the number
it needs. Coins never land on a locked board.

Probability that one position lands an MB on a respin (strip: 100 stops, 5
of them MB):

| Position type | Probability |
|---|---|
| Unweighted | 5 / 100 = 5% |
| Weighted | 5 / 95 005 ≈ 0.005% |

The weighted position is a deliberate pacing control: on each respin, one
open position on each board almost never fills, which keeps full boards (and
the Grand) rare. The 5% chance is lower than a one-board game would use
because up to four boards spin at once: with 12% per position nearly every
feature that reached board 2 went on to unlock all four.

### MB tables

Low and Mid share the credit values 40 – 4 000. High uses a wider ladder,
160 – 8 000, weighted towards the smaller values, so High coins vary and the
largest ones stay rare.

| Credits | Low | Mid | High |
|---|---|---|---|
| 40 | 4 247 | 3 525 | – |
| 80 | 613 | 534 | – |
| 160 | 165 | 151 | 1 534 |
| 240 | 59 | 57 | 574 |
| 320 | 63 | 65 | 558 |
| 400 | 204 | 220 | 545 |
| 800 | 98 | 138 | 474 |
| 1 200 | 5 | 10 | 414 |
| 1 600 | 7 | 19 | 360 |
| 2 000 | – | – | 314 |
| 2 400 | – | – | 274 |
| 3 200 | – | – | 208 |
| 4 000 | 72 | 814 | 158 |
| 6 000 | – | – | 80 |
| 8 000 | – | – | 40 |
| Mini / Minor / Major | 26 / 8 / 1 | 26 / 8 / 1 | 26 / 8 / 1 |
| **Average credit value** | **135 cr** | **676 cr (5.0×)** | **1015 cr (7.5×)** |
| **Draw weight** | **85** | **10** | **5** |

Every table's credit weights total 5 533, and each has Mini 26, Minor 8 and
Major 1. The jackpot odds per MB are therefore the same in all three: the
Major is 1 in 5 568 per MB, about 1 in 44 000 rounds overall.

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
| Total RTP | 90% | 90.17% ± 0.30% simulated |
| Base game (lines + scatter pays) | ≈ 35% | 35.7% (exact) |
| Free games trigger | ≈ 1 in 120 | 1 in 121 (exact) |
| Hold & Spin trigger (base game) | ≈ 1 in 120 | 1 in 120 (exact) |
| Free-game bonuses that reach Hold & Spin | ≈ 1 in 6 | 1 in 6.5 |
| MB chance per unweighted Hold & Spin position | — | 5% |
| Major jackpot | ≈ 1 in 50 000 rounds | 1 in 44 000 |
| Grand jackpot | ≈ 1 in 2 000 000 rounds | 1 in 2 300 000 (44 hits) |

### Where the return comes from

| Source | Return |
|---|---|
| Base game lines + scatter | 35.7% |
| Free games lines + scatter | 14.6% |
| Hold & Spin credits (base / in FG) | 30.7% / 5.1% |
| Mini / Minor / Major / Grand | 0.7% / 0.6% / 2.1% / 0.7% |

### Hold & Spin

| Boards unlocked when it ends | Share of features |
|---|---|
| 1 | 64.3% |
| 2 | 18.6% |
| 3 | 9.7% |
| 4 | 7.4% |

- Average Hold & Spin award: 41× bet (Low table 26×, Mid 112×, High 165×).
- A 1–5 coin trigger gets 2.7 coins from the bowl on average.
- Average bonus: Hold & Spin from the base game 41×, free games 24× bet.
- Standard deviation per round is about 15× bet.
- The Grand hit 44 times in 100M rounds, so its share is only approximate.
