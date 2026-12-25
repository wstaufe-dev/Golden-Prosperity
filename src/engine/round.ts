/**
 * The round transaction: one paid spin and every feature it leads to.
 *
 * playRound() takes the wager, plays the base spin, Hold & Spin and free
 * games to completion, and returns the ordered events and the total win.
 * settleRound() later credits that win. Both the playable game and the
 * simulator go through these two calls only.
 */
import type { GameConfig, MbPrize } from './config.ts';
import { cellsWith, countSymbol, evaluateLines, windowFor } from './evaluate.ts';
import type { BoardResult, BoardUnlock, GameEvent, HnsTrigger, Lock, MbLanding, Mode, RoundResult, SpinEvent, WinBreakdown } from './events.ts';
import { randInt, type RandomSource } from './rng.ts';
import { jackpotValue, type EngineState } from './state.ts';

export class SettlementError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'SettlementError';
  }
}

/** Optional preconditions for test and demo tools. They still go through the normal rules. */
export interface RoundOptions {
  /** Base-game reel stops to use instead of drawing them. */
  forceBaseStops?: number[];
  /** MB table (index into cfg.mbTables) to use instead of drawing it. */
  forceMbTable?: number;
  /** A base spin with 1–5 coins triggers Hold & Spin without the trigger draw (so the bowl tops it up). */
  forceHnsDraw?: boolean;
}

interface Ctx {
  cfg: GameConfig;
  state: EngineState;
  src: RandomSource;
  events: GameEvent[];
  breakdown: WinBreakdown;
  jackpotWins: { jackpot: number; amount: number }[];
  /** MB table (index into cfg.mbTables) drawn for this round. */
  mbTable: number;
}

export function playRound(cfg: GameConfig, state: EngineState, src: RandomSource, opts: RoundOptions = {}): RoundResult {
  if (state.pendingRound !== null) throw new SettlementError(`Round ${state.pendingRound} has not been settled`);
  if (state.credits < cfg.bet) throw new SettlementError(`Insufficient credits: ${state.credits} < bet ${cfg.bet}`);

  const roundId = state.roundsStarted++;
  state.pendingRound = roundId;
  state.credits -= cfg.bet;
  cfg.jackpots.forEach((j, i) => { if (j.progressive) state.meters[i] += j.incrementCenti; });

  // The MB table is drawn at the start of the base game spin and applies to the whole round.
  let mbTable: number;
  if (opts.forceMbTable !== undefined) {
    if (!cfg.mbTables[opts.forceMbTable]) throw new RangeError(`Forced MB table ${opts.forceMbTable} does not exist`);
    mbTable = opts.forceMbTable;
  } else {
    mbTable = cfg.mbTableDraw.pick(src);
  }
  const metersAtStart = state.meters.slice();

  const ctx: Ctx = {
    cfg, state, src, events: [], jackpotWins: [], mbTable,
    breakdown: {
      baseLines: 0, baseScatter: 0, freeLines: 0, freeScatter: 0,
      hnsCreditsBase: 0, hnsCreditsFree: 0, jackpots: cfg.jackpots.map(() => 0),
    },
  };

  const base = spin(ctx, 'base', 0, opts.forceBaseStops, opts.forceHnsDraw);
  ctx.breakdown.baseLines += base.lineTotal;
  ctx.breakdown.baseScatter += base.scatterPay;
  if (base.hnsTrigger) holdAndSpin(ctx, 'base', base.hnsTrigger, base.mbPrizes);
  if (base.freeGamesAwarded > 0) freeGames(ctx, base.freeGamesAwarded);

  let totalWin = 0;
  for (const e of ctx.events) {
    if (e.type === 'spin') totalWin += e.lineTotal + e.scatterPay;
    else if (e.type === 'hnsEnd') totalWin += e.total;
  }
  ctx.events.push({ type: 'roundEnd', totalWin });

  return {
    roundId,
    bet: cfg.bet,
    mbTable,
    metersAtStart,
    events: ctx.events,
    breakdown: ctx.breakdown,
    totalWin,
    metersAfter: state.meters.slice(),
    jackpotWins: ctx.jackpotWins,
  };
}

/** Credits a played round's win. Rejects results that are stale or already settled. */
export function settleRound(state: EngineState, result: RoundResult): void {
  if (state.pendingRound !== result.roundId)
    throw new SettlementError(`Round ${result.roundId} is not awaiting settlement (pending: ${state.pendingRound})`);
  state.credits += result.totalWin;
  state.pendingRound = null;
}

function spin(ctx: Ctx, mode: Mode, freeGame: number, forcedStops?: number[], forceDraw = false): SpinEvent {
  const { cfg, src } = ctx;
  const strips = mode === 'base' ? cfg.baseReels : cfg.fgReels;
  let stops: number[];
  if (forcedStops) {
    if (forcedStops.length !== cfg.reels || forcedStops.some((s, r) => !Number.isInteger(s) || s < 0 || s >= strips[r].length))
      throw new RangeError(`Forced stops ${JSON.stringify(forcedStops)} are out of range`);
    stops = forcedStops.slice();
  } else {
    stops = strips.map((s) => randInt(src, s.length));
  }
  const grid = windowFor(cfg, strips, stops);

  const lineWins = evaluateLines(cfg, grid);
  let lineTotal = 0;
  for (const w of lineWins) lineTotal += w.pay;

  const scatterCount = countSymbol(grid, cfg.scatter);
  const scatterPay = cfg.scatterPay[scatterCount];
  const freeGamesAwarded = scatterCount >= cfg.fgTriggerCount ? (mode === 'base' ? cfg.fgAward : cfg.fgRetriggerAward) : 0;

  // Every MB that lands gets its value now, from the round's MB table, so it can be shown on the coin.
  // It is paid only if Hold & Spin triggers (and then locks with this same value).
  const prizeTable = cfg.mbTables[ctx.mbTable].prizes;
  const mbPrizes = cellsWith(grid, cfg.money).map((cell) => ({ cell, prize: prizeTable.pick(src) }));
  const mbCount = mbPrizes.length;
  let hnsTrigger: HnsTrigger | null = null;
  if (mbCount >= cfg.hnsAutoTrigger) hnsTrigger = 'auto';
  else if (mbCount > 0 && (forceDraw || randInt(src, cfg.hnsTriggerTotal[mbCount]) < cfg.hnsTriggerYes[mbCount])) hnsTrigger = 'draw';

  const event: SpinEvent = {
    type: 'spin', mode, freeGame, mbTable: ctx.mbTable, stops, grid, lineWins, lineTotal,
    scatterCount, scatterPay, freeGamesAwarded, mbCount, mbPrizes, hnsTrigger,
  };
  ctx.events.push(event);
  return event;
}

function freeGames(ctx: Ctx, awarded: number): void {
  ctx.events.push({ type: 'freeGamesStart', games: awarded });
  let remaining = awarded;
  let played = 0;
  let total = 0;
  while (remaining > 0) {
    remaining--;
    played++;
    const fs = spin(ctx, 'free', played);
    ctx.breakdown.freeLines += fs.lineTotal;
    ctx.breakdown.freeScatter += fs.scatterPay;
    total += fs.lineTotal + fs.scatterPay;
    remaining += fs.freeGamesAwarded;
    if (fs.hnsTrigger) total += holdAndSpin(ctx, 'free', fs.hnsTrigger, fs.mbPrizes);
  }
  ctx.events.push({ type: 'freeGamesEnd', gamesPlayed: played, total });
}

/**
 * Plays Hold & Spin to completion on its boards. Returns its total award.
 *
 * The triggering coins lock on board 0; a 1–5 coin trigger is topped up by
 * the bowl to the auto-trigger count. Every board spins on every respin, each
 * on its own strip, but a locked board's coins only wait there: they pay, and
 * reset the respins, only once the board unlocks. Board b unlocks once the
 * boards below it hold `hnsUnlockAt[b]` coins (coins that landed on them
 * while they were locked included), so one respin can unlock several boards.
 * A coin on a board that is unlocked after the respin (one that unlocks on
 * that respin included) resets the respins.
 */
function holdAndSpin(ctx: Ctx, mode: Mode, trigger: HnsTrigger, landed: MbLanding[]): number {
  const { cfg, src } = ctx;
  const cells = cfg.reels * cfg.rows;
  const B = cfg.hnsBoards;
  const locked = Array.from({ length: B }, () => new Array<boolean>(cells).fill(false));
  const boardLocks: Lock[][] = Array.from({ length: B }, () => []);
  const prizes = cfg.mbTables[ctx.mbTable].prizes;
  let active = 1;

  const lock = (board: number, cell: number, prize: MbPrize = prizes.pick(src)): Lock => {
    // A jackpot coin on a locked board is paid only if the board unlocks.
    let amount = 0;
    if (prize.kind === 'credits') amount = prize.credits;
    else if (board < active) amount = awardJackpot(ctx, prize.jackpot);
    locked[board][cell] = true;
    const l: Lock = { board, cell, prize, amount };
    boardLocks[board].push(l);
    return l;
  };

  /** Unlocks every board whose threshold is now met, in order, paying the jackpot coins already on it. */
  const unlockBoards = (): BoardUnlock[] => {
    const out: BoardUnlock[] = [];
    while (active < B) {
      let below = 0;
      for (let b = 0; b < active; b++) below += boardLocks[b].length;
      if (below < cfg.hnsUnlockAt[active]) break;
      const board = active++;
      const jackpots: Lock[] = [];
      boardLocks[board] = boardLocks[board].map((l) => {
        if (l.prize.kind !== 'jackpot') return l;
        const paid: Lock = { ...l, amount: awardJackpot(ctx, l.prize.jackpot) };
        jackpots.push(paid);
        return paid;
      });
      out.push({ board, coins: below, jackpots });
    }
    return out;
  };

  const openCells = (board: number) => {
    const out: number[] = [];
    for (let c = 0; c < cells; c++) if (!locked[board][c]) out.push(c);
    return out;
  };

  const initial = landed.map((m) => lock(0, m.cell, m.prize));
  const bowl: Lock[] = [];
  if (trigger === 'draw') {
    // The bowl tops the trigger up to the auto-trigger count, on random open positions of board 0.
    const open = openCells(0);
    for (let k = initial.length; k < cfg.hnsAutoTrigger && open.length; k++) {
      const [cell] = open.splice(randInt(src, open.length), 1);
      bowl.push(lock(0, cell));
    }
  }
  const startUnlocks = unlockBoards();
  let respins = cfg.hnsRespins;
  ctx.events.push({
    type: 'hnsStart', mode, trigger, mbTable: ctx.mbTable, boards: B, locks: initial, bowl, unlocks: startUnlocks,
    active, respins, meters: ctx.state.meters.slice(),
  });

  const activeFull = () => { for (let b = 0; b < active; b++) if (boardLocks[b].length < cells) return false; return true; };
  while (respins > 0 && !activeFull()) {
    const weightedCells: { board: number; cell: number }[] = [];
    const spun: { board: number; cell: number; stop: number; symbol: number }[] = [];
    const newLocks: Lock[] = [];
    for (let board = 0; board < B; board++) {
      const strip = cfg.hnsReels[board];
      const open = openCells(board);
      // Choose which open positions on this board use the weighted strip: partial Fisher–Yates.
      const k = Math.min(cfg.hnsWeightedPositions, open.length);
      const order = open.slice();
      for (let i = 0; i < k; i++) {
        const j = i + randInt(src, order.length - i);
        [order[i], order[j]] = [order[j], order[i]];
      }
      const weighted = new Set(order.slice(0, k));
      for (const cell of [...weighted].sort((a, b) => a - b)) weightedCells.push({ board, cell });
      for (const cell of open) {
        const stop = weighted.has(cell) ? cfg.hnsReelWeights[board].pickIndex(src) : randInt(src, strip.length);
        const symbol = strip[stop];
        spun.push({ board, cell, stop, symbol });
        if (symbol === cfg.money) newLocks.push(lock(board, cell));
      }
    }
    const unlocks = unlockBoards();
    const reset = newLocks.some((l) => l.board < active);
    respins = reset ? cfg.hnsRespins : respins - 1;
    ctx.events.push({
      type: 'hnsRespin', weightedCells, landed: spun,
      newLocks,
      unlocks, active, reset, respinsLeft: respins, meters: ctx.state.meters.slice(),
    });
  }

  const boards: BoardResult[] = [];
  let creditTotal = 0, jackpotTotal = 0, grand = 0, lockedCount = 0;
  for (let board = 0; board < B; board++) {
    const ls = boardLocks[board];
    const isActive = board < active;
    let credits = 0, jackpots = 0, g = 0;
    if (isActive) {
      for (const l of ls) {
        if (l.prize.kind === 'credits') credits += l.amount;
        else jackpots += l.amount;
      }
      // The first Grand pays the meter; the meter resets, so a second full board pays the reset value.
      if (ls.length >= cfg.grandMbCount) g = awardJackpot(ctx, cfg.grandJackpot);
      creditTotal += credits;
      jackpotTotal += jackpots;
      grand += g;
      lockedCount += ls.length;
    }
    boards.push({ board, active: isActive, coins: ls.length, credits, jackpots, grand: g });
  }
  const total = creditTotal + jackpotTotal + grand;
  if (mode === 'base') ctx.breakdown.hnsCreditsBase += creditTotal;
  else ctx.breakdown.hnsCreditsFree += creditTotal;
  ctx.events.push({ type: 'hnsEnd', mode, mbTable: ctx.mbTable, boards, lockedCount, creditTotal, jackpotTotal, grand, total, meters: ctx.state.meters.slice() });
  return total;
}

/** Pays a jackpot at its current value and resets its meter. */
function awardJackpot(ctx: Ctx, jackpot: number): number {
  const j = ctx.cfg.jackpots[jackpot];
  const amount = jackpotValue(ctx.state, jackpot);
  if (j.progressive) ctx.state.meters[jackpot] = j.resetCenti;
  ctx.breakdown.jackpots[jackpot] += amount;
  ctx.jackpotWins.push({ jackpot, amount });
  return amount;
}

