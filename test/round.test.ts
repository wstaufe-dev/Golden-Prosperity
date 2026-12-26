import { describe, expect, it } from 'vitest';
import {
  breakdownTotal, cashIn, cashOut, createState, playRound, MersenneTwister, SettlementError, settleRound,
  type GameConfig, type GameEvent, type HnsRespinEvent,
} from '../src/engine/index.ts';
import { customConfig, realConfig } from './helpers.ts';

const BIG = 1e12;

/** Base reels where every stop shows the given symbol on each reel (3-stop strips). */
const solidReels = (...perReel: string[]) => perReel.map((s) => [s, s, s]);
const play = (cfg: GameConfig, seed = 1, state = createState(cfg, BIG)) => {
  const result = playRound(cfg, state, new MersenneTwister(seed));
  settleRound(state, result);
  return { result, state };
};
const ofType = <T extends GameEvent['type']>(events: GameEvent[], t: T) =>
  events.filter((e): e is Extract<GameEvent, { type: T }> => e.type === t);

describe('wager, meters and settlement', () => {
  const cfg = realConfig();

  it('debits the bet and credits the win only on settlement', () => {
    const state = createState(cfg, 1000);
    const result = playRound(cfg, state, new MersenneTwister(3));
    expect(state.credits).toBe(1000 - cfg.bet);
    settleRound(state, result);
    expect(state.credits).toBe(1000 - cfg.bet + result.totalWin);
  });

  it('adds 0.56 cr to Major and 0.16 cr to Grand per paid spin', () => {
    const state = createState(cfg, BIG);
    const major = cfg.jackpots.findIndex((j) => j.name === 'Major');
    for (let i = 0; i < 10; i++) {
      const r = playRound(cfg, state, new MersenneTwister(100 + i));
      settleRound(state, r);
      if (r.jackpotWins.length) return; // a jackpot win resets a meter; the scenario below covers that
    }
    expect(state.meters[major]).toBe(5_000_000 + 10 * 56);
    expect(state.meters[cfg.grandJackpot]).toBe(100_000_000 + 10 * 16);
  });

  it('rejects stale, duplicate and out-of-order settlement', () => {
    const state = createState(cfg, BIG);
    const r1 = playRound(cfg, state, new MersenneTwister(1));
    expect(() => playRound(cfg, state, new MersenneTwister(2))).toThrow(SettlementError);
    settleRound(state, r1);
    expect(() => settleRound(state, r1)).toThrow(SettlementError);
    const r2 = playRound(cfg, state, new MersenneTwister(2));
    expect(() => settleRound(state, { ...r2, roundId: r1.roundId })).toThrow(SettlementError);
  });

  it('refuses to play without enough credits', () => {
    expect(() => playRound(cfg, createState(cfg, 79), new MersenneTwister(1))).toThrow(/Insufficient/);
  });

  it('is deterministic for a seed', () => {
    const a = play(cfg, 99).result;
    const b = play(cfg, 99).result;
    expect(JSON.stringify(a)).toBe(JSON.stringify(b));
  });
});

describe('cash in and cash out', () => {
  const cfg = realConfig();
  it('adds and removes credits between rounds only', () => {
    const state = createState(cfg, 0);
    cashIn(state, 5000);
    expect(state.credits).toBe(5000);
    const r = playRound(cfg, state, new MersenneTwister(1));
    expect(() => cashIn(state, 5000)).toThrow(/during a round/);
    expect(() => cashOut(state)).toThrow(/during a round/);
    settleRound(state, r);
    const out = cashOut(state);
    expect(out).toBe(5000 - cfg.bet + r.totalWin);
    expect(state.credits).toBe(0);
    expect(() => cashIn(state, 0)).toThrow(RangeError);
  });
});

describe('MB values', () => {
  const cfg = realConfig();
  it('draws a value for every landed MB and locks those same values when Hold & Spin starts', () => {
    const state = createState(cfg, BIG);
    const src = new MersenneTwister(8);
    let checked = 0;
    for (let i = 0; i < 20_000; i++) {
      const r = playRound(cfg, state, src);
      settleRound(state, r);
      let last: Extract<GameEvent, { type: 'spin' }> | null = null;
      for (const e of r.events) {
        if (e.type === 'spin') {
          last = e;
          expect(e.mbPrizes.map((m) => m.cell)).toEqual(e.grid.flatMap((s, c) => (s === cfg.money ? [c] : [])));
        } else if (e.type === 'hnsStart') {
          expect(e.locks.map((l) => ({ cell: l.cell, prize: l.prize }))).toEqual(last!.mbPrizes);
          checked++;
        }
      }
    }
    expect(checked).toBeGreaterThan(100);
  });
});

describe('triggers', () => {
  it('awards 6 free games and 4000 cr for 5 SC1, on FG reels without scatters', () => {
    const cfg = customConfig((r) => {
      r.baseReels = [['SC1', 'F1', 'F2'], ['SC1', 'F3', 'F4'], ['SC1', 'F3', 'F4'], ['SC1', 'F3', 'F4'], ['SC1', 'F3', 'F4']];
      r.fgReels = solidReels('F1', 'F2', 'F3', 'F4', 'F5');
    });
    const state = createState(cfg, BIG);
    const result = playRound(cfg, state, new MersenneTwister(1), { forceBaseStops: [0, 0, 0, 0, 0] });
    const [base, ...free] = ofType(result.events, 'spin');
    expect(base).toMatchObject({ scatterCount: 5, scatterPay: 4000, freeGamesAwarded: 6 });
    expect(free).toHaveLength(6);
    expect(free.map((f) => f.freeGame)).toEqual([1, 2, 3, 4, 5, 6]);
    expect(ofType(result.events, 'freeGamesEnd')[0]).toMatchObject({ gamesPlayed: 6, total: 0 });
  });

  it('retriggers 6 more free games on 3+ SC1 during free games', () => {
    let n = 0;
    const cfg = customConfig((r) => {
      r.baseReels = [['SC1', 'F1', 'F2'], ['SC1', 'F1', 'F2'], ['SC1', 'F1', 'F2'], ['F3', 'F4', 'F5'], ['F3', 'F4', 'F5']];
      // FG reel 1 has one scatter stop out of 50, so retriggers are possible but finite.
      r.fgReels = [Array.from({ length: 50 }, (_, i) => (i === 0 ? 'SC1' : 'F1')), ['SC1', 'F2', 'F3'], ['SC1', 'F2', 'F3'], ['F4', 'F5', 'F4'], ['F4', 'F5', 'F4']];
    });
    for (let seed = 1; seed < 200; seed++) {
      const state = createState(cfg, BIG);
      const result = playRound(cfg, state, new MersenneTwister(seed), { forceBaseStops: [0, 0, 0, 0, 0] });
      const free = ofType(result.events, 'spin').filter((s) => s.mode === 'free');
      const retriggers = free.filter((s) => s.freeGamesAwarded > 0).length;
      expect(free.length).toBe(6 + 6 * retriggers);
      if (retriggers) n++;
    }
    expect(n).toBeGreaterThan(0);
  });

  it.each([
    [1, 0, null],
    [0, 1, 'never'],
  ])('uses the 1–5 coin draw table (yes %i, no %i)', (yes, no, never) => {
    const cfg = customConfig((r) => {
      r.hnsTrigger = r.hnsTrigger.map((t) => ({ ...t, yes, no }));
      r.baseReels = [['MB', 'F1', 'F2'], ['F3', 'F4', 'F5'], ['F3', 'F4', 'F5'], ['F1', 'F2', 'F3'], ['F1', 'F2', 'F3']];
    });
    const result = playRound(cfg, createState(cfg, BIG), new MersenneTwister(5), { forceBaseStops: [0, 0, 0, 0, 0] });
    const base = ofType(result.events, 'spin')[0];
    expect(base.mbCount).toBe(1);
    expect(base.hnsTrigger).toBe(never ? null : 'draw');
    expect(ofType(result.events, 'hnsStart')).toHaveLength(never ? 0 : 1);
  });

  it('auto-triggers on 6 coins', () => {
    const cfg = customConfig((r) => {
      r.hnsTrigger = r.hnsTrigger.map((t) => ({ ...t, yes: 0, no: 1 }));
      r.baseReels = [['MB', 'MB', 'MB'], ['MB', 'MB', 'MB'], ['F3', 'F4', 'F5'], ['F1', 'F2', 'F3'], ['F1', 'F2', 'F3']];
    });
    const result = playRound(cfg, createState(cfg, BIG), new MersenneTwister(5));
    const start = ofType(result.events, 'hnsStart')[0];
    expect(start).toMatchObject({ trigger: 'auto', respins: 3 });
    expect(start.locks.map((l) => l.cell)).toEqual([0, 1, 2, 3, 4, 5]);
  });
});

describe('MB table draw', () => {
  const cfg = realConfig();

  it('draws Low/Mid/High about 89/10/1 per round', () => {
    const state = createState(cfg, BIG);
    const src = new MersenneTwister(11);
    const counts = [0, 0, 0];
    const N = 100_000;
    for (let i = 0; i < N; i++) {
      const r = playRound(cfg, state, src);
      settleRound(state, r);
      counts[r.mbTable]++;
      for (const e of r.events) if ('mbTable' in e) expect(e.mbTable).toBe(r.mbTable);
    }
    [0.89, 0.1, 0.01].forEach((p, i) => expect(Math.abs(counts[i] - N * p)).toBeLessThan(4 * Math.sqrt(N * p * (1 - p))));
  });

  it('values every MB in the round from the drawn table, including in free games', () => {
    // Equal draw weights so every table gets exercised.
    const evenDraw = customConfig((r) => { r.mbTableDraw = r.mbTableDraw.map((d) => ({ ...d, weight: 1 })); });
    const state = createState(evenDraw, BIG);
    const src = new MersenneTwister(3);
    const allowed = evenDraw.mbTables.map((t) => new Set(t.prizes.items.filter((p) => p.kind === 'credits').map((p) => (p as { credits: number }).credits)));
    let checked = 0;
    for (let i = 0; i < 20_000; i++) {
      const r = playRound(evenDraw, state, src);
      settleRound(state, r);
      for (const e of r.events) {
        const locks = e.type === 'hnsStart' ? e.locks : e.type === 'hnsRespin' ? e.newLocks : [];
        for (const l of locks) if (l.prize.kind === 'credits') { expect(allowed[r.mbTable].has(l.prize.credits)).toBe(true); checked++; }
      }
    }
    expect(checked).toBeGreaterThan(1000);
  });
});

describe('the bowl and board unlocks', () => {
  it('tops a 1–5 coin trigger up to 6 coins on board 1', () => {
    const cfg = customConfig((r) => {
      r.hnsTrigger = r.hnsTrigger.map((t) => ({ ...t, yes: 1, no: 0 }));
      r.baseReels = [['MB', 'MB', 'F1'], ['F3', 'F4', 'F5'], ['F3', 'F4', 'F5'], ['F1', 'F2', 'F3'], ['F1', 'F2', 'F3']];
    });
    for (let seed = 1; seed < 30; seed++) {
      const result = playRound(cfg, createState(cfg, BIG), new MersenneTwister(seed), { forceBaseStops: [0, 0, 0, 0, 0] });
      const start = ofType(result.events, 'hnsStart')[0];
      expect(start.trigger).toBe('draw');
      expect(start.locks.map((l) => l.cell)).toEqual([0, 1]);
      expect(start.bowl).toHaveLength(4);
      const cells = [...start.locks, ...start.bowl].map((l) => l.cell);
      expect(new Set(cells).size).toBe(6);
      for (const l of start.bowl) expect(l.board).toBe(0);
      expect(start.active).toBe(1);
    }
  });

  it('adds no bowl coins to a 6+ coin trigger', () => {
    const cfg = customConfig((r) => {
      r.baseReels = [['MB', 'MB', 'MB'], ['MB', 'MB', 'MB'], ['F3', 'F4', 'F5'], ['F1', 'F2', 'F3'], ['F1', 'F2', 'F3']];
    });
    const start = ofType(play(cfg).result.events, 'hnsStart')[0];
    expect(start.bowl).toHaveLength(0);
  });

  it('unlocks board 2 at the start when the trigger shows 9 or more coins', () => {
    const cfg = customConfig((r) => {
      r.baseReels = [['MB', 'MB', 'MB'], ['MB', 'MB', 'MB'], ['MB', 'MB', 'MB'], ['F1', 'F2', 'F3'], ['F1', 'F2', 'F3']];
    });
    const start = ofType(play(cfg).result.events, 'hnsStart')[0];
    expect(start.unlocks).toEqual([{ board: 1, coins: 9, jackpots: [] }]);
    expect(start.active).toBe(2);
  });

  it('spins every board, unlocks each at its threshold and pays locked boards only once they unlock', () => {
    const cfg = realConfig();
    const state = createState(cfg, BIG);
    const src = new MersenneTwister(77);
    const seen = [0, 0, 0, 0];
    let lockedBoardCoins = 0, deferredJackpots = 0;
    for (let i = 0; i < 40_000; i++) {
      const r = playRound(cfg, state, src);
      settleRound(state, r);
      const counts = [0, 0, 0, 0];
      let active = 0;
      for (const e of r.events) {
        if (e.type === 'hnsStart') {
          counts.fill(0);
          for (const l of [...e.locks, ...e.bowl]) counts[l.board]++;
          active = 1;
        }
        if (e.type === 'hnsRespin') {
          expect(new Set(e.landed.map((l) => l.board)).size).toBe(cfg.hnsBoards - counts.filter((n) => n === 15).length);
          for (const l of e.newLocks) {
            counts[l.board]++;
            if (l.board >= active) {
              lockedBoardCoins++;
              if (l.prize.kind === 'jackpot') expect(l.amount).toBe(0);
            }
          }
        }
        if (e.type === 'hnsStart' || e.type === 'hnsRespin') {
          for (const u of e.unlocks) {
            expect(u.board).toBe(active);
            const below = counts.slice(0, u.board).reduce((a, b) => a + b, 0);
            expect(u.coins).toBe(below);
            expect(below).toBeGreaterThanOrEqual(cfg.hnsUnlockAt[u.board]);
            for (const j of u.jackpots) { expect(j.board).toBe(u.board); expect(j.amount).toBeGreaterThan(0); deferredJackpots++; }
            active++;
            seen[u.board]++;
          }
          expect(e.active).toBe(active);
          // Not yet unlocked: the boards below hold too few coins.
          if (active < cfg.hnsBoards) expect(counts.slice(0, active).reduce((a, b) => a + b, 0)).toBeLessThan(cfg.hnsUnlockAt[active]);
        }
        if (e.type === 'hnsEnd') {
          e.boards.forEach((b, k) => {
            expect(b.active).toBe(k < active);
            expect(b.coins).toBe(counts[k]);
            if (!b.active) expect(b.credits + b.jackpots + b.grand).toBe(0);
          });
        }
      }
    }
    expect(seen[1]).toBeGreaterThan(100);
    expect(seen[3]).toBeGreaterThan(10);
    expect(lockedBoardCoins).toBeGreaterThan(100);
    expect(deferredJackpots).toBeGreaterThan(0);
  });

  it('lets coins that landed on a locked board count once it unlocks, even unlocking the next board at once', () => {
    // Nine coins open board 2. Boards 2 and 3 have strips of nothing but coins, so the first respin
    // fills board 2 (24+ coins on boards 1–2 opens board 3) and board 3 while it is still locked
    // (39+ coins on boards 1–3 then opens board 4, all on the same respin).
    const cfg = customConfig((r) => {
      r.baseReels = [['MB', 'MB', 'MB'], ['MB', 'MB', 'MB'], ['MB', 'MB', 'MB'], ['F1', 'F2', 'F3'], ['F1', 'F2', 'F3']];
      r.hnsReels[1] = [{ symbol: 'MB', weight: 1 }];
      r.hnsReels[2] = [{ symbol: 'MB', weight: 1 }];
    });
    const result = playRound(cfg, createState(cfg, BIG), new MersenneTwister(4));
    expect(ofType(result.events, 'hnsStart')[0].active).toBe(2);
    const first = ofType(result.events, 'hnsRespin')[0];
    expect(first.newLocks.filter((l) => l.board === 2)).toHaveLength(15);
    expect(first.unlocks.map((u) => u.board)).toEqual([2, 3]);
    expect(first.active).toBe(4);
    expect(first.reset).toBe(true);
    const end = ofType(result.events, 'hnsEnd')[0];
    expect(end.boards[2]).toMatchObject({ active: true, coins: 15 });
    expect(end.boards[2].grand).toBeGreaterThan(0);
  });
});

describe('Grand jackpot', () => {
  it('pays a Grand for board 1 when the trigger spin shows 15 coins, and play goes on on the next boards', () => {
    const cfg = customConfig((r) => { r.baseReels = solidReels('MB', 'MB', 'MB', 'MB', 'MB'); });
    const state = createState(cfg, BIG);
    const result = playRound(cfg, state, new MersenneTwister(1));
    const start = ofType(result.events, 'hnsStart')[0];
    expect(start.unlocks.map((u) => u.board)).toEqual([1]);
    const end = ofType(result.events, 'hnsEnd')[0];
    expect(end.boards[0]).toMatchObject({ coins: 15, grand: 1_000_000 }); // reset 100,000,000 centi + 16 centi → 1,000,000 cr
    expect(end.grand).toBe(end.boards.reduce((a, b) => a + b.grand, 0));
  });

  it('pays a Grand for every full board', () => {
    // Bonus strips of nothing but coins: the first respin fills every board, so all four unlock at once.
    const cfg = customConfig((r) => {
      r.baseReels = [['MB', 'MB', 'MB'], ['MB', 'MB', 'MB'], ['F3', 'F4', 'F5'], ['F1', 'F2', 'F3'], ['F1', 'F2', 'F3']];
      r.hnsReels = r.hnsReels.map(() => [{ symbol: 'MB', weight: 1 }]);
    });
    const state = createState(cfg, BIG);
    const result = playRound(cfg, state, new MersenneTwister(1));
    const end = ofType(result.events, 'hnsEnd')[0];
    expect(ofType(result.events, 'hnsRespin').map((e) => e.active)).toEqual([4]);
    expect(end.lockedCount).toBe(60);
    expect(end.boards.map((b) => b.grand)).toEqual([1_000_000, 1_000_000, 1_000_000, 1_000_000]);
    expect(end.grand).toBe(4_000_000);
    expect(state.meters[cfg.grandJackpot]).toBe(100_000_000);
  });
});

describe('Hold & Spin and round invariants over many seeded rounds', () => {
  const cfg = realConfig();
  const state = createState(cfg, BIG);
  const src = new MersenneTwister(2024);
  let hnsSeen = 0;
  let fgSeen = 0;

  it('holds for 150,000 rounds', () => {
    for (let i = 0; i < 150_000; i++) {
      const r = playRound(cfg, state, src);
      settleRound(state, r);
      expect(breakdownTotal(r.breakdown)).toBe(r.totalWin);
      if (r.events.some((e) => e.type === 'freeGamesStart')) fgSeen++;

      let locked: Set<number>[] = [];
      let active = 0;
      let respinsLeft = 0;
      for (const e of r.events) {
        if (e.type === 'hnsStart') {
          hnsSeen++;
          locked = Array.from({ length: cfg.hnsBoards }, () => new Set<number>());
          for (const l of [...e.locks, ...e.bowl]) locked[l.board].add(l.cell);
          expect(locked[0].size).toBe(Math.max(e.locks.length, cfg.hnsAutoTrigger));
          active = e.active;
          respinsLeft = e.respins;
          expect(respinsLeft).toBe(cfg.hnsRespins);
        } else if (e.type === 'hnsRespin') {
          checkRespin(cfg, e, locked, active, respinsLeft);
          for (const l of e.newLocks) locked[l.board].add(l.cell);
          active = e.active;
          respinsLeft = e.respinsLeft;
        } else if (e.type === 'hnsEnd') {
          const allFull = locked.slice(0, active).every((s) => s.size === 15);
          const onActive = locked.slice(0, active).reduce((a, s) => a + s.size, 0);
          expect(e.lockedCount).toBe(onActive);
          expect(respinsLeft === 0 || allFull).toBe(true);
          e.boards.forEach((b, k) => expect(b.grand > 0).toBe(k < active && locked[k].size >= cfg.grandMbCount));
          expect(e.creditTotal).toBe(e.boards.reduce((a, b) => a + b.credits, 0));
          expect(e.jackpotTotal).toBe(e.boards.reduce((a, b) => a + b.jackpots, 0));
          expect(e.total).toBe(e.creditTotal + e.jackpotTotal + e.grand);
        }
      }
    }
    expect(hnsSeen).toBeGreaterThan(1000);
    expect(fgSeen).toBeGreaterThan(100);
  });
});

function checkRespin(cfg: GameConfig, e: HnsRespinEvent, locked: Set<number>[], active: number, before: number) {
  const open: { board: number; cell: number }[] = [];
  for (let b = 0; b < cfg.hnsBoards; b++) for (let c = 0; c < 15; c++) if (!locked[b].has(c)) open.push({ board: b, cell: c });
  expect(e.landed.map(({ board, cell }) => ({ board, cell }))).toEqual(open);
  for (let b = 0; b < cfg.hnsBoards; b++) {
    const openHere = open.filter((o) => o.board === b).length;
    expect(e.weightedCells.filter((w) => w.board === b)).toHaveLength(Math.min(cfg.hnsWeightedPositions, openHere));
  }
  for (const w of e.weightedCells) expect(locked[w.board].has(w.cell)).toBe(false);
  const landed = e.landed.filter((l) => l.symbol === cfg.money).map(({ board, cell }) => ({ board, cell }));
  expect(e.newLocks.map(({ board, cell }) => ({ board, cell }))).toEqual(landed);
  expect(e.reset).toBe(e.newLocks.some((l) => l.board < e.active));
  expect(e.respinsLeft).toBe(e.reset ? cfg.hnsRespins : before - 1);
  for (const l of e.landed) expect(cfg.hnsReels[l.board][l.stop]).toBe(l.symbol);
}
