/**
 * Hold & Spin on four boards, shown 2 × 2 at half size where the reels and
 * the bowl sit in the base game.
 *
 * Each board is a 5 × 3 set of positions. Each open position is its own
 * one-row reel over the Hold & Spin strip: it spins and stops on the stop the
 * engine chose. Non-coin symbols are shown but heavily dimmed, and spinning
 * coins show values from the round's coin table. Locked positions show the
 * coin with the value the engine assigned.
 *
 * Boards that have not unlocked stay dark under a lock plate that counts the
 * coins on the boards below against the number needed. Nothing here decides
 * an outcome: unlocks, values and totals all come from engine events.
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

/** Board layout: 2 × 2, each board at half size, with a name plate above it. */
export const BOARD_SCALE = 0.5;
const BOARD_W = GRID_W * BOARD_SCALE;
const BOARD_H = GRID_H * BOARD_SCALE;
const GAP_X = (DESIGN_W - 2 * BOARD_W) / 3;
const PLATE_H = 30;
const ROW_Y = [384, 640];
/** Where the bowl sits during Hold & Spin (below the boards). */
export const BONUS_POT = { x: DESIGN_W / 2, y: 960, scale: 0.78 };
/** The respins and running-total band between the meters and the boards. */
const BAND_Y = 300;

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
  /** Dark cover with a lock, shown until the board unlocks. */
  readonly cover = new Container();
  private readonly coverText: Text;
  private readonly lockIcon = new Graphics();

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

    const shade = new Graphics().roundRect(-4, -4, GRID_W + 8, GRID_H + 8, 14).fill({ color: 0x080102, alpha: 0.82 });
    drawLock(this.lockIcon);
    this.lockIcon.position.set(GRID_W / 2, GRID_H / 2 - 40);
    this.coverText = new Text({ text: '', style: { fontFamily: FONT_TITLE, fontSize: 44, fontWeight: '900', fill: C.cream, stroke: { color: C.ink, width: 6 }, align: 'center', padding: 8 } });
    this.coverText.anchor.set(0.5);
    this.coverText.position.set(GRID_W / 2, GRID_H / 2 + 70);
    this.cover.addChild(shade, this.lockIcon, this.coverText);
    this.addChild(this.cover);
  }

  setCover(text: string) { this.coverText.text = text; }

  async shakeLock(anim: Anim, ms: number) {
    await anim.tween(ms, (t) => { this.lockIcon.rotation = Math.sin(t * Math.PI * 6) * 0.25 * (1 - t); }, linear);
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
  private readonly plates: Text[] = [];
  private readonly band = new Container();
  private readonly respinPips: Graphics[] = [];
  private readonly totalText: Text;
  private prizeTable: WeightedTable<MbPrize>;
  /** Coins locked on each board this Hold & Spin, and how many boards are unlocked. */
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
      const board = new Board(art, reelArt, cfg.hnsReel, anim);
      board.scale.set(BOARD_SCALE);
      const p = this.boardOrigin(b);
      board.position.set(p.x, p.y);
      this.boards.push(board);
      const plate = new Text({ text: '', style: { fontFamily: FONT_UI, fontSize: 17, fontWeight: '800', fill: C.goldLight, letterSpacing: 1.5, stroke: { color: C.ink, width: 4 } } });
      plate.anchor.set(0.5, 1);
      plate.position.set(p.x + BOARD_W / 2, p.y - 10);
      this.plates.push(plate);
      this.addChild(board, plate);
    }

    // Respins (pips) on the left, running Hold & Spin total on the right.
    const bandBg = new Graphics().roundRect(16, BAND_Y - 34, DESIGN_W - 32, 68, 16).fill({ color: 0x000000, alpha: 0.45 })
      .roundRect(16, BAND_Y - 34, DESIGN_W - 32, 68, 16).stroke({ width: 2, color: C.goldDark });
    const respinLabel = new Text({ text: 'RESPINS', style: { fontFamily: FONT_UI, fontSize: 16, fontWeight: '800', fill: C.gold, letterSpacing: 2 } });
    respinLabel.anchor.set(0, 0.5);
    respinLabel.position.set(40, BAND_Y);
    this.band.addChild(bandBg, respinLabel);
    for (let i = 0; i < cfg.hnsRespins; i++) {
      const g = new Graphics();
      g.position.set(150 + i * 40, BAND_Y);
      this.respinPips.push(g);
      this.band.addChild(g);
    }
    this.totalText = new Text({ text: '', style: { fontFamily: FONT_TITLE, fontSize: 30, fontWeight: '900', fill: C.cream, stroke: { color: C.ink, width: 5 }, padding: 6 } });
    this.totalText.anchor.set(1, 0.5);
    this.totalText.position.set(DESIGN_W - 40, BAND_Y);
    this.band.addChild(this.totalText);
    this.addChild(this.band);
    this.visible = false;
  }

  private boardOrigin(b: number): Point {
    return { x: GAP_X + (b % 2) * (BOARD_W + GAP_X), y: ROW_Y[Math.floor(b / 2)] };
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
    // Open positions start on a non-coin stop: a coin there would look like one that has landed.
    const blanks = this.cfg.hnsReel.flatMap((sym, i) => (sym === this.cfg.money ? [] : [i]));
    this.boards.forEach((board, b) => {
      board.alpha = 1;
      board.cover.visible = b > 0;
      board.cover.alpha = 1;
      board.frame.alpha = b > 0 ? 0.35 : 1;
      for (const s of board.slots) {
        s.locked = false;
        s.coin.visible = false;
        s.coin.scale.set(1);
        s.marker.clear();
        s.alpha = 1;
        s.reel.visible = true;
        s.reel.alpha = 1;
        // Display-only starting position; each respin lands where the engine says.
        s.reel.setStrip(this.cfg.hnsReel, blanks[Math.floor(Math.random() * blanks.length)]);
      }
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
    this.totalText.text = text ?? (credits > 0 ? `WIN ${money(credits)}` : '');
  }

  private refreshLabels() {
    let below = 0;
    this.boards.forEach((board, b) => {
      if (b < this.active) {
        this.plates[b].text = `BOARD ${b + 1} · ${this.counts[b]} COIN${this.counts[b] === 1 ? '' : 'S'}`;
        this.plates[b].alpha = 1;
      } else {
        const need = this.cfg.hnsUnlockAt[b];
        const span = b === 1 ? 'BOARD 1' : `BOARDS 1–${b}`;
        this.plates[b].text = `BOARD ${b + 1} · LOCKED`;
        this.plates[b].alpha = 0.75;
        board.setCover(b === this.active ? `${Math.min(below, need)} / ${need}\nON ${span}` : `${need} COINS\nON ${span}`);
      }
      below += this.counts[b];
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
      const s = this.boards[l.board].slots[l.cell];
      this.dress(s, l);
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

  /** A board unlocks: the lock shakes and the cover lifts. */
  async unlock(u: BoardUnlock, turbo: boolean) {
    const board = this.boards[u.board];
    this.active = u.board + 1;
    this.refreshLabels();
    await board.shakeLock(this.anim, turbo ? 250 : 700);
    await this.anim.tween(turbo ? 200 : 500, (t) => {
      board.cover.alpha = 1 - t;
      board.frame.alpha = 0.35 + 0.65 * t;
      board.cover.scale.set(1 + 0.08 * t);
    }, easeOutCubic);
    board.cover.visible = false;
    board.cover.scale.set(1);
    // Wake the next locked board's counter.
    this.refreshLabels();
  }

  /**
   * Spins every open position on the unlocked boards and stops each on the
   * engine's stop. Positions that land a coin show its engine value; it then locks.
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
   * Count each unlocked board's coins in reading order, calling onAdd with
   * each amount and the point it sits at. Locked boards fade out first.
   */
  async collect(locks: Lock[], onAdd: (amount: number, at: Point) => void, turbo: boolean) {
    this.boards.forEach((board, b) => {
      if (b >= this.active) board.alpha = 0.35;
      for (const s of board.slots) if (!s.locked) s.reel.alpha = 0.4;
    });
    const order = locks.slice().sort((a, b) => a.board - b.board || (a.cell % ROWS) - (b.cell % ROWS) || a.cell - b.cell);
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
