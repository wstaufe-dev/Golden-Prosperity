/**
 * Semantic events returned by the engine. The playable game animates them
 * in order; the simulator aggregates them. Neither recalculates their values.
 */
import type { MbPrize } from './config.ts';
import type { LineWin } from './evaluate.ts';

export type Mode = 'base' | 'free';
export type HnsTrigger = 'auto' | 'draw';

/**
 * A coin locked in Hold & Spin, with the credits it is worth. Hold & Spin
 * plays on several 5 × 3 boards; `board` is 0-based and `cell` is the
 * position on that board (reel × rows + row, as on the reels).
 */
export interface Lock {
  board: number;
  cell: number;
  prize: MbPrize;
  /**
   * Credits: the coin's value, or the jackpot amount paid. A jackpot coin that
   * lands on a locked board is not paid (amount 0) unless the board unlocks;
   * its BoardUnlock then carries it again with the amount paid.
   */
  amount: number;
}

/** A board that unlocked, keeping the coins that landed on it while it was locked. */
export interface BoardUnlock {
  board: number;
  /** Coins on the boards below when it unlocked. */
  coins: number;
  /** Jackpot coins already on the board, paid as it unlocks (with their amounts). */
  jackpots: Lock[];
}

/** One board's result when Hold & Spin ends. */
export interface BoardResult {
  board: number;
  /** Whether the board was unlocked; a locked board's coins pay nothing. */
  active: boolean;
  coins: number;
  /** Credits from the board's coins (0 if it never unlocked). */
  credits: number;
  /** Mini/Minor/Major paid on the board. */
  jackpots: number;
  /** Grand paid for filling the board (0 if not full or not unlocked). */
  grand: number;
}

/** An MB on the reels with the prize it carries. */
export interface MbLanding {
  cell: number;
  prize: MbPrize;
}

export interface SpinEvent {
  type: 'spin';
  mode: Mode;
  /** 1-based free game number (0 in the base game). */
  freeGame: number;
  /** MB table in effect (index into GameConfig.mbTables), drawn at the start of the base game spin. */
  mbTable: number;
  stops: number[];
  grid: number[];
  lineWins: LineWin[];
  lineTotal: number;
  scatterCount: number;
  scatterPay: number;
  freeGamesAwarded: number;
  mbCount: number;
  /** Value drawn for each MB that landed (shown on the coin; paid only if Hold & Spin triggers). */
  mbPrizes: MbLanding[];
  /** Set when this spin starts Hold & Spin. */
  hnsTrigger: HnsTrigger | null;
}

export interface FreeGamesStartEvent { type: 'freeGamesStart'; games: number }
export interface FreeGamesEndEvent { type: 'freeGamesEnd'; gamesPlayed: number; total: number }

export interface HnsStartEvent {
  type: 'hnsStart';
  mode: Mode;
  trigger: HnsTrigger;
  mbTable: number;
  /** Number of boards (all spin; only board 0 starts unlocked). */
  boards: number;
  /** The triggering coins, locked on board 0. */
  locks: Lock[];
  /** Coins the bowl added on board 0 to bring a 1–5 coin trigger up to the auto-trigger count. */
  bowl: Lock[];
  /** Boards unlocked by the starting coins. */
  unlocks: BoardUnlock[];
  /** Unlocked boards once the start is complete. */
  active: number;
  respins: number;
  /** Meter values (centicredits) after this step's jackpot awards. */
  meters: number[];
}

export interface HnsRespinEvent {
  type: 'hnsRespin';
  /** Open positions that used the weighted strip this respin (chosen per board). */
  weightedCells: { board: number; cell: number }[];
  /** Every open position's result this respin, on every board, locked or not. */
  landed: { board: number; cell: number; stop: number; symbol: number }[];
  newLocks: Lock[];
  /** Boards unlocked by this respin (their coins count from now on, this respin's included). */
  unlocks: BoardUnlock[];
  /** Unlocked boards after this respin. */
  active: number;
  /** True if a coin landed on a board that is unlocked after this respin, which resets the respins. */
  reset: boolean;
  respinsLeft: number;
  meters: number[];
}

export interface HnsEndEvent {
  type: 'hnsEnd';
  mode: Mode;
  mbTable: number;
  boards: BoardResult[];
  /** Coins on unlocked boards. */
  lockedCount: number;
  creditTotal: number;
  /** Mini/Minor/Major awards from coins on unlocked boards. */
  jackpotTotal: number;
  /** Grand total for full unlocked boards (0 if none). */
  grand: number;
  total: number;
  meters: number[];
}

export interface RoundEndEvent { type: 'roundEnd'; totalWin: number }

export type GameEvent =
  | SpinEvent
  | FreeGamesStartEvent
  | FreeGamesEndEvent
  | HnsStartEvent
  | HnsRespinEvent
  | HnsEndEvent
  | RoundEndEvent;

/** Where each credit of a round's win came from. Sums to RoundResult.totalWin. */
export interface WinBreakdown {
  baseLines: number;
  baseScatter: number;
  freeLines: number;
  freeScatter: number;
  hnsCreditsBase: number;
  hnsCreditsFree: number;
  /** Jackpot awards by jackpot index (Mini, Minor, Major, Grand…). */
  jackpots: number[];
}

export interface RoundResult {
  roundId: number;
  bet: number;
  /** MB table drawn for this round. */
  mbTable: number;
  /** Meter values (centicredits) once this round's contributions are added, before any award. */
  metersAtStart: number[];
  events: GameEvent[];
  breakdown: WinBreakdown;
  totalWin: number;
  /** Meter values (centicredits) after this round's contributions and resets. */
  metersAfter: number[];
  /** Jackpot wins in this round, in award order. */
  jackpotWins: { jackpot: number; amount: number }[];
}

export function breakdownTotal(b: WinBreakdown): number {
  let t = b.baseLines + b.baseScatter + b.freeLines + b.freeScatter + b.hnsCreditsBase + b.hnsCreditsFree;
  for (const j of b.jackpots) t += j;
  return t;
}
