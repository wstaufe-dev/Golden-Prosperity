/**
 * Hold & Spin on four boards, stacked in one column with board 1 at the
 * bottom, so each keeps the base game's shape. Each board's name and lock
 * counter sit in the left margin; respins, the running win and the bowl in
 * the right.
 *
 * Each board is a 5 × 3 set of positions. Each open position is its own
 * one-row reel over the Hold & Spin strip: it spins and stops on the stop the
 * engine chose. Non-coin symbols are shown but heavily dimmed, and spinning
 * coins show values from the round's coin table. Locked positions show the
 * coin with the value the engine assigned.
 *
 * Boards that have not unlocked spin too, dimmed: coins that land there stay
 * (dimmed) and count once the board unlocks. Each locked board's counter
 * shows the coins on the boards below against the number needed. Nothing
 * here decides an outcome: unlocks, values and totals all come from engine
 * events.
 */
import { Container, Graphics, Sprite, Text } from 'pixi.js';
import type { BoardUnlock, GameConfig, Lock, MbPrize, WeightedTable } from '../../../src/engine/index.ts';
import type { SymbolArt } from '../art/symbols.ts';
import { C, CELL_H, CELL_W, DESIGN_W, FONT_TITLE, FONT_UI, GRID_H, GRID_W, money, REELS, ROWS } from '../art/theme.ts';
import { easeOutBack, easeOutCubic, linear, type Anim } from './anim.ts';
import { cosmeticLabel, prizeLabel } from './coins.ts';
import { ReelView, type ReelArt } from './ReelView.ts';

const DIM = 0.18;
const CELLS = REELS * ROWS;

/** Board layout: one column, board 1 at the bottom, with margins left and right. */
export const BOARD_SCALE = 0.6;
const BOARD_W = GRID_W * BOARD_SCALE;
const BOARD_H = GRID_H * BOARD_SCALE;
const BOARD_X = (DESIGN_W - BOARD_W) / 2;
/** Top of board 1 (the lowest); each board above sits one pitch higher. */
const BOARD1_Y = 916;
const PITCH = BOARD_H + 14;
const LEFT_X = BOARD_X / 2;
const RIGHT_X = DESIGN_W - BOARD_X / 2;
/** Where the bowl sits during Hold & Spin (right margin, beside board 1). */
export const BONUS_POT = { x: RIGHT_X, y: BOARD1_Y + 96, scale: 0.5 };
/** Locked boards: reels and coins dimmed, but visible. */
const LOCKED_REEL_ALPHA = 0.42;
const LOCKED_COIN_ALPHA = 0.6;

interface Point { x: number; y: number }

class Slot extends Container {
  readonly bg: Sprite;
  readonly reel: ReelView;
  readonly coin = new Sprite();
  readonly marker = new Graphics();
  locked = false;

  constructor(art: SymbolArt, reelArt: ReelArt, strip: number[], anim: Anim) {
    super();
    this.bg = new Sprite(art.emptyCell);
    this.reel = new ReelView(strip, reelArt, anim, { rows: 1, nonMoneyAlpha: DIM });
    const mask = new Graphics().rect(0, 0, CELL_W, CELL_H).fill(0xffffff);
    this.reel.mask = mask;
    this.coin.anchor.set(0.5);
    this.coin.position.set(CELL_W / 2, CELL_H / 2);
    this.coin.visible = false;
    this.addChild(this.bg, mask, this.reel, this.marker, this.coin);
  }
}

/** One 5 × 3 board, drawn at full size (the parent scales it). */
class Board extends Container {
  readonly slots: Slot[] = [];
  readonly frame = new Graphics();
  unlocked = true;

  constructor(art: SymbolArt, reelArt: ReelArt, strip: number[], anim: Anim) {
    super();
    // Solid backing so the night sky doesn't show through open positions.
    this.addChild(new Graphics().roundRect(-6, -6, GRID_W + 12, GRID_H + 12, 16).fill(C.cellBg));
    for (let c = 0; c < CELLS; c++) {
      const s = new Slot(art, reelArt, strip, anim);
      s.position.set(Math.floor(c / ROWS) * CELL_W, (c % ROWS) * CELL_H);
      this.slots.push(s);
      this.addChild(s);
    }
    this.frame.roundRect(-8, -8, GRID_W + 16, GRID_H + 16, 18).stroke({ width: 8, color: C.gold });
    this.addChild(this.frame);
  }

  /** Brightness of a locked (0) or unlocked (1) board, or anything between. */
  setLit(t: number) {
    this.frame.alpha = 0.3 + 0.7 * t;
    for (const s of this.slots) {
      s.reel.alpha = LOCKED_REEL_ALPHA + (1 - LOCKED_REEL_ALPHA) * t;
      s.coin.alpha = LOCKED_COIN_ALPHA + (1 - LOCKED_COIN_ALPHA) * t;
    }
  }
}

/** A board's name and status in the left margin, with a lock while it is locked. */
class SidePlate extends Container {
  readonly lockIcon = new Graphics();
  private readonly title: Text;
  private readonly status: Text;
  private readonly sub: Text;

  constructor(board: number) {
    super();
    this.title = new Text({ text: `BOARD ${board + 1}`, style: { fontFamily: FONT_UI, fontSize: 17, fontWeight: '800', fill: C.goldLight, letterSpacing: 1.5, stroke: { color: C.ink, width: 4 } } });
    this.title.anchor.set(0.5, 0);
    this.title.position.set(0, -BOARD_H / 2 + 6);
    drawLock(this.lockIcon);
    this.lockIcon.scale.set(0.42);
    this.lockIcon.position.set(0, -10);
    this.status = new Text({ text: '', style: { fontFamily: FONT_TITLE, fontSize: 30, fontWeight: '900', fill: C.cream, stroke: { color: C.ink, width: 5 }, padding: 6 } });
    this.status.anchor.set(0.5);
    this.status.position.set(0, 44);
    this.sub = new Text({ text: '', style: { fontFamily: FONT_UI, fontSize: 13, fontWeight: '700', fill: C.gold, align: 'center', letterSpacing: 1 } });
    this.sub.anchor.set(0.5, 0);
    this.sub.position.set(0, 64);
    this.addChild(this.title, this.lockIcon, this.status, this.sub);
  }

  set(locked: boolean, status: string, sub: string) {
    this.lockIcon.visible = locked;
    this.status.text = status;
    this.status.position.y = locked ? 44 : 0;
    this.sub.text = sub;
    this.sub.position.y = locked ? 64 : 20;
    this.title.alpha = locked ? 0.75 : 1;
  }

  async shakeLock(anim: Anim, ms: number) {
    await anim.tween(ms, (t) => { this.lockIcon.rotation = Math.sin(t * Math.PI * 6) * 0.25 * (1 - t); }, linear);
    this.lockIcon.rotation = 0;
  }
}

function drawLock(g: Graphics) {
  g.roundRect(-34, -64, 68, 80, 34).stroke({ width: 14, color: C.goldDark });
  g.roundRect(-34, -64, 68, 80, 34).stroke({ width: 8, color: C.gold });
  g.roundRect(-52, -16, 104, 82, 14).fill(C.gold).roundRect(-52, -16, 104, 82, 14).stroke({ width: 4, color: C.goldDark });
  g.circle(0, 18, 11).fill(C.ink).rect(-4, 22, 8, 24).fill(C.ink);
}

export class HnsView extends Container {
  private readonly boards: Board[] = [];
  private readonly plates: SidePlate[] = [];
  private readonly band = new Container();
  private readonly respinPips: Graphics[] = [];
  private readonly totalText: Text;
  private prizeTable: WeightedTable<MbPrize>;
  /** Coins on each board this Hold & Spin (locked boards too), and how many boards are unlocked. */
  private counts: number[] = [];
  private active = 1;
  /** Show which positions used the weighted strip (debug). */
  showWeighted = false;

  constructor(private readonly cfg: GameConfig, private readonly art: SymbolArt, private readonly anim: Anim) {
    super();
    this.prizeTable = cfg.mbTables[0].prizes;
    const reelArt: ReelArt = {
      symbol: (s) => art.symbol(cfg.symbols[s]),
      isMoney: (s) => s === cfg.money,
      coin: (l) => art.coinFor(l),
      randomLabel: () => cosmeticLabel(cfg, this.prizeTable),
    };
    for (let b = 0; b < cfg.hnsBoards; b++) {
      const board = new Board(art, reelArt, cfg.hnsReels[b], anim);
      board.scale.set(BOARD_SCALE);
      const p = this.boardOrigin(b);
      board.position.set(p.x, p.y);
      this.boards.push(board);
      const plate = new SidePlate(b);
      plate.position.set(LEFT_X, p.y + BOARD_H / 2);
      this.plates.push(plate);
      this.addChild(board, plate);
    }

    // Right margin, beside the top boards: respins (pips) and the running Hold & Spin total.
    const top = this.boardOrigin(cfg.hnsBoards - 1).y;
    const panel = (y: number, h: number) => new Graphics().roundRect(RIGHT_X - 66, y, 132, h, 14).fill({ color: 0x000000, alpha: 0.45 })
      .roundRect(RIGHT_X - 66, y, 132, h, 14).stroke({ width: 2, color: C.goldDark });
    const label = (text: string, y: number) => {
      const t = new Text({ text, style: { fontFamily: FONT_UI, fontSize: 15, fontWeight: '800', fill: C.gold, letterSpacing: 2 } });
      t.anchor.set(0.5, 0);
      t.position.set(RIGHT_X, y);
      return t;
    };
    this.band.addChild(panel(top, BOARD_H), label('RESPINS', top + 14));
    for (let i = 0; i < cfg.hnsRespins; i++) {
      const g = new Graphics();
      g.position.set(RIGHT_X, top + 66 + i * 42);
      this.respinPips.push(g);
      this.band.addChild(g);
    }
    const winY = top + PITCH;
    this.band.addChild(panel(winY, BOARD_H), label('WIN', winY + 14));
    this.totalText = new Text({ text: '', style: { fontFamily: FONT_TITLE, fontSize: 24, fontWeight: '900', fill: C.cream, stroke: { color: C.ink, width: 5 }, padding: 6, align: 'center', wordWrap: true, wordWrapWidth: 124, breakWords: true } });
    this.totalText.anchor.set(0.5);
    this.totalText.position.set(RIGHT_X, winY + BOARD_H / 2 + 8);
    this.band.addChild(this.totalText);
    this.addChild(this.band);
    this.visible = false;
  }

  private boardOrigin(b: number): Point {
    return { x: BOARD_X, y: BOARD1_Y - b * PITCH };
  }

  /** Centre of a position, in this view's (design) coordinates. */
  cellCenter(board: number, cell: number): Point {
    const o = this.boardOrigin(board);
    return {
      x: o.x + (Math.floor(cell / ROWS) * CELL_W + CELL_W / 2) * BOARD_SCALE,
      y: o.y + ((cell % ROWS) * CELL_H + CELL_H / 2) * BOARD_SCALE,
    };
  }

  /** Clears every board for a new Hold & Spin using coin table `mbTable`. Only board 1 starts unlocked. */
  reset(mbTable: number) {
    this.prizeTable = this.cfg.mbTables[mbTable].prizes;
    this.counts = new Array(this.cfg.hnsBoards).fill(0);
    this.active = 1;
    this.boards.forEach((board, b) => {
      // Open positions start on a non-coin stop: a coin there would look like one that has landed.
      const strip = this.cfg.hnsReels[b];
      const blanks = strip.flatMap((sym, i) => (sym === this.cfg.money ? [] : [i]));
      board.unlocked = b === 0;
      for (const s of board.slots) {
        s.locked = false;
        s.coin.visible = false;
        s.coin.scale.set(1);
        s.marker.clear();
        s.alpha = 1;
        s.reel.visible = true;
        // Display-only starting position; each respin lands where the engine says.
        s.reel.setStrip(strip, blanks[Math.floor(Math.random() * blanks.length)]);
      }
      board.setLit(b === 0 ? 1 : 0);
    });
    this.setTotal(0);
    this.refreshLabels();
  }

  setRespins(n: number) {
    this.respinPips.forEach((g, i) => {
      const on = i < n;
      g.clear().circle(0, 0, 13).fill(on ? C.red : 0x2a0a0a).circle(0, 0, 13).stroke({ width: 3, color: on ? C.goldLight : C.goldDark });
    });
  }

  setTotal(credits: number, text?: string) {
    this.totalText.text = text ?? (credits > 0 ? money(credits) : '');
  }

  private refreshLabels() {
    let below = 0;
    this.boards.forEach((board, b) => {
      const n = this.counts[b];
      if (board.unlocked) {
        this.plates[b].set(false, `${n}`, n === 1 ? 'COIN' : 'COINS');
      } else {
        const need = this.cfg.hnsUnlockAt[b];
        const span = b === 1 ? 'ON BOARD 1' : `ON BOARDS 1–${b}`;
        this.plates[b].set(true, `${Math.min(below, need)} / ${need}`, n > 0 ? `${span}\n${n} WAITING HERE` : span);
      }
      below += n;
    });
  }

  private dress(slot: Slot, lock: Lock) {
    slot.locked = true;
    slot.reel.visible = false;
    slot.marker.clear();
    slot.coin.texture = this.art.coinFor(prizeLabel(this.cfg, lock.prize));
    slot.coin.visible = true;
  }

  /** Lock coins, revealing their values with a pop. */
  async lock(locks: Lock[], stagger = 120) {
    await Promise.all(locks.map(async (l, i) => {
      await this.anim.wait(i * stagger);
      const board = this.boards[l.board];
      const s = board.slots[l.cell];
      this.dress(s, l);
      s.coin.alpha = board.unlocked ? 1 : LOCKED_COIN_ALPHA;
      this.counts[l.board]++;
      this.refreshLabels();
      await this.anim.tween(380, (t) => s.coin.scale.set(0.3 + 0.7 * t), easeOutBack);
    }));
  }

  /** Coins flying out of the bowl onto board 1. `fly` animates one flight to a point and resolves on arrival. */
  async bowlDrop(locks: Lock[], fly: (to: Point) => Promise<void>, turbo: boolean) {
    await Promise.all(locks.map(async (l, i) => {
      await this.anim.wait(i * (turbo ? 60 : 220));
      await fly(this.cellCenter(l.board, l.cell));
      await this.lock([l], 0);
    }));
  }

  /** A board unlocks: the lock shakes, the board lights up and any coins waiting on it brighten. */
  async unlock(u: BoardUnlock, turbo: boolean) {
    const board = this.boards[u.board];
    const plate = this.plates[u.board];
    await plate.shakeLock(this.anim, turbo ? 250 : 700);
    board.unlocked = true;
    this.active = u.board + 1;
    this.refreshLabels();
    await this.anim.tween(turbo ? 200 : 550, (t) => {
      board.setLit(t);
      board.frame.scale.set(1 + 0.03 * Math.sin(t * Math.PI));
    }, easeOutCubic);
    board.frame.scale.set(1);
  }

  /**
   * Spins every open position on every board, locked or not, and stops each
   * on the engine's stop. Positions that land a coin show its engine value; it
   * then locks (dimmed on a locked board).
   */
  async respin(
    landed: { board: number; cell: number; stop: number }[], newLocks: Lock[],
    weightedCells: { board: number; cell: number }[], turbo: boolean,
  ) {
    const key = (b: number, c: number) => b * CELLS + c;
    const lockAt = new Map(newLocks.map((l) => [key(l.board, l.cell), l]));
    const weighted = new Set(weightedCells.map((w) => key(w.board, w.cell)));
    await Promise.all(landed.map(({ board, cell, stop }, i) => {
      const s = this.boards[board].slots[cell];
      s.marker.clear();
      if (this.showWeighted && weighted.has(key(board, cell))) {
        s.marker.roundRect(8, 8, CELL_W - 16, CELL_H - 16, 10).stroke({ width: 5, color: 0xff4d4d });
      }
      const l = lockAt.get(key(board, cell));
      const label = l ? prizeLabel(this.cfg, l.prize) : null;
      const reel = Math.floor(cell / ROWS);
      return s.reel.spinTo(stop, [label], (turbo ? 15 : 45) * reel + (turbo ? 0 : (i % 3) * 20), turbo ? 4 : 8 + reel * 2);
    }));
    if (newLocks.length) await this.lock(newLocks, turbo ? 20 : 90);
  }

  /**
   * Count each unlocked board's coins, board 1 first, in reading order,
   * calling onAdd with each amount and the point it sits at. Locked boards
   * (and the coins left on them, which pay nothing) fade out first.
   */
  async collect(locks: Lock[], onAdd: (amount: number, at: Point) => void, turbo: boolean) {
    this.boards.forEach((board, b) => {
      for (const s of board.slots) {
        if (b >= this.active) { s.reel.alpha = 0.15; s.coin.alpha = 0.3; board.frame.alpha = 0.15; }
        else if (!s.locked) s.reel.alpha = 0.4;
      }
    });
    const order = locks.filter((l) => l.board < this.active).sort((a, b) => a.board - b.board || (a.cell % ROWS) - (b.cell % ROWS) || a.cell - b.cell);
    for (const l of order) {
      const s = this.boards[l.board].slots[l.cell];
      await this.anim.tween(turbo ? 60 : 170, (t) => s.coin.scale.set(1 + 0.25 * Math.sin(t * Math.PI)), linear);
      onAdd(l.amount, this.cellCenter(l.board, l.cell));
      s.alpha = 0.55;
    }
    await this.anim.tween(200, () => {}, easeOutCubic);
  }

  /** Pulse a full board (it pays a Grand). */
  async celebrate(board: number, ms: number) {
    const b = this.boards[board];
    await this.anim.tween(ms, (t) => b.frame.scale.set(1 + 0.02 * Math.sin(t * Math.PI * 4)), linear);
    b.frame.scale.set(1);
  }
}
