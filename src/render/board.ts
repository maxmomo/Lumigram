/**
 * Board renderer (PixiJS v8, WebGL). Reads the game state, never modifies it.
 * - Static layer (cells, walls, sources, targets, crystals, fixed pieces) is drawn once per
 *   level/resize and cached as a texture.
 * - Beams are a pool of sprites (one slot per "out entry" = light leaving a cell in a direction);
 *   each frame only moves/stretches/tints them. Same for the faint ghost of the last shot.
 * - Placed pieces are prebuilt views assigned to cells each frame.
 * - Hiding is done with alpha, never `visible` (in Pixi v8 toggling `visible` rebuilds the
 *   render instructions). No allocation in render().
 */
import { Container, Graphics, NineSliceSprite, Sprite, Texture } from 'pixi.js';
import { Cell, MIRROR1, DX, DY, isPieceCell, orientOf, colorOf, makeParam, type Level } from '../engine/level';
import { BULB_DY, BULB_R, DOT_R } from '../ui/elements';
import { type GameState, Phase } from '../engine/game';
import { UNREACHED, compositions, type Beams } from '../engine/beams';
import { theme } from '../theme';
import { getTextures, type Textures } from './textures';
import { Particles } from './particles';

const DIR_ANGLE = [-Math.PI / 2, 0, Math.PI / 2, Math.PI];

const easeOutBack = (t: number) => {
  const c1 = 1.5;
  const c3 = c1 + 1;
  return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2);
};

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** A piece being dragged (from the tray or from a cell). */
export interface DragView {
  item: number;
  o: number;
  x: number;
  y: number;
  /** Cell it was taken from (-1 = tray). */
  from: number;
  /** Cell under the finger where it would land (-1 = none / invalid). */
  over: number;
}

interface PieceView {
  root: Container;
  body: Container;
  item: number;
  cell: number;
  o: number;
  rot: number;
  rotFrom: number;
  rotTo: number;
  rotT: number;
  /** Set-down bounce, 1 → 0. */
  pop: number;
  lock: Sprite;
}

/** A ripple: a soft ring that grows and fades (pooled). */
interface Ripple {
  s: Sprite;
  x: number;
  y: number;
  /** Age in seconds (negative = not started yet). */
  t: number;
  dur: number;
  size: number;
  color: number;
}

const RIPPLES = 24;

/** Rotate the hue of a colour (disco mode). White stays white. */
function hueShift(c: number, turns: number): number {
  const r = (c >> 16) & 255;
  const g = (c >> 8) & 255;
  const b = c & 255;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  if (max - min < 24) return c;
  let h = max === r ? (g - b) / (max - min) : max === g ? 2 + (b - r) / (max - min) : 4 + (r - g) / (max - min);
  h = (((h / 6 + turns) % 1) + 1) % 1;
  const sat = (max - min) / max;
  const f = (n: number) => {
    const k = (n + h * 6) % 6;
    return Math.round(max * (1 - sat * Math.max(0, Math.min(k, 4 - k, 1))));
  };
  return (f(5) << 16) | (f(3) << 8) | f(1);
}

/** Lit state of a receiver or a gate: glow, filled bowl, one dot per primary received. */
interface Socket {
  cell: number;
  /** Required colour. */
  need: number;
  glow: Sprite;
  core: Graphics;
  dot: Graphics;
  /** Beams it is made of, when it needs a composition (see compositions()): one dot each. */
  parts: number[];
  partDots: Graphics[];
  fault: Sprite;
  pop: number;
}

/** Radius of the back of a single-sided mirror, in cells. */
const MIRROR1_BACK = 0.38;

/** Angle of a piece view: mirrors are drawn flat and turned ('/' = -45°). `o` = orientation. */
const pieceAngle = (type: number, o: number): number =>
  type === Cell.Mirror || type === Cell.Dichroic ? (o === 0 ? -Math.PI / 4 : Math.PI / 4) : type === Cell.Mirror1 ? -Math.PI / 4 + (o * Math.PI) / 2 : 0;

/** Composition dots: radius, and where the n dots sit around the centre (40-unit box). */
const PART_R = 2.6;
const partPos = (n: number, j: number): [number, number] =>
  n === 2 ? [j === 0 ? -3.6 : 3.6, 0] : [Math.cos(-Math.PI / 2 + (j * 2 * Math.PI) / n) * 4.4, Math.sin(-Math.PI / 2 + (j * 2 * Math.PI) / n) * 4.4];

/** Pair marks (fibres, relays): 1 to 3 dots, so the two ends of a pair read as one. */
const PAIR_DOTS = [1, 2, 3, 4];

export class BoardRenderer {
  readonly stage = new Container();
  private readonly tex: Textures;
  /** Placeholder at the bottom of the stage (the page itself is CSS). */
  private readonly bg = new Container();
  private staticLayer = new Container();
  private readonly ghostLayer = new Container();
  private readonly glowLayer = new Container();
  private readonly lineLayer = new Container();
  private readonly coreLayer = new Container();
  private readonly socketLayer = new Container();
  private readonly pieceLayer = new Container();
  private readonly fxLayer = new Container();
  private readonly dragLayer = new Container();
  /** Over everything: the veil and the dots of a letter drawn by the light. */
  private readonly glyphLayer = new Container();
  private readonly glyphVeil = new Graphics();
  private glyphPitch = 1;
  private readonly particles: Particles;
  private readonly cellMark: Graphics = new Graphics();
  private readonly hintRing: Sprite;
  private readonly flash: Sprite;
  private readonly ripples: Ripple[] = [];
  private nextRipple = 0;
  private moteAcc = 0;
  /** Cell of the last piece set down: its view bounces once assigned. */
  private popCell = -1;
  /** A letter drawn by the light (the hidden message): its dots, when each appears. */
  private glyphDots: Sprite[] = [];
  private glyphAt: number[] = [];
  private glyphT = -1;
  /** Easter egg: every beam slowly cycles through the rainbow. */
  disco = false;

  private level: Level | null = null;
  private cell = 40;
  private ox = 0;
  private oy = 0;
  private rect: Rect = { x: 0, y: 0, w: 1, h: 1 };

  private glowSeg: NineSliceSprite[] = [];
  private lineSeg: Sprite[] = [];
  private coreSeg: Sprite[] = [];
  private ghostSeg: Sprite[] = [];
  private usedSlots = 0;
  private usedGhost = 0;
  private pieces: PieceView[] = [];
  private dragViews: PieceView[] = [];
  private targets: Socket[] = [];
  private crystals: Socket[] = [];
  /** Bulbs that must stay dark (need = 0: they only blink when lit). */
  private darks: Socket[] = [];
  /** Relays: glow on the sensor and on the projector's lens when powered. */
  private relaySensors: Socket[] = [];
  private relayLenses: Socket[] = [];
  /** Pre-placed pieces that turn: drawn live (they rotate), not in the static layer. */
  private turnViews: PieceView[] = [];

  /** Set by the controller while a piece is dragged. */
  drag: DragView | null = null;

  private time = 0;
  private winT = -1;
  private failT = -1;
  private previewT = -1;
  private previewDur = 3;
  private flashT = 1;
  private hintCell = -1;
  private hintT = 0;
  private shakeCell = -1;
  private shakeT = 0;
  private glowBoost = 1;
  private ghostAlpha = 0;
  private sparkAcc = 0;

  constructor(_screenW: number, _screenH: number) {
    this.tex = getTextures();
    this.particles = new Particles(this.tex.dot, 260, theme.additive);
    this.hintRing = this.dotSprite();
    this.hintRing.tint = theme.accent;
    this.hintRing.alpha = 0;
    this.flash = this.dotSprite();
    this.flash.alpha = 0;
    this.cellMark.alpha = 0;
    this.fxLayer.addChild(this.hintRing, this.flash);
    for (let i = 0; i < RIPPLES; i++) {
      const sp = new Sprite(this.tex.ring);
      sp.anchor.set(0.5);
      sp.alpha = 0;
      this.fxLayer.addChild(sp);
      this.ripples.push({ s: sp, x: 0, y: 0, t: 1, dur: 0, size: 0, color: 0xffffff });
    }
    this.applyBlend();
    this.stage.addChild(
      this.bg, this.staticLayer, this.cellMark, this.ghostLayer, this.glowLayer, this.lineLayer, this.coreLayer,
      this.socketLayer, this.pieceLayer, this.fxLayer, this.particles.view, this.dragLayer, this.glyphLayer,
    );
    this.glyphVeil.alpha = 0;
    this.glyphLayer.addChild(this.glyphVeil);
  }

  /** Glows add up on a dark page; on a light page they are laid over normally. */
  private applyBlend(): void {
    const mode = theme.additive ? 'add' : 'normal';
    this.glowLayer.blendMode = mode;
    this.fxLayer.blendMode = mode;
    this.hintRing.blendMode = mode;
    this.flash.blendMode = mode;
    for (const r of this.ripples) r.s.blendMode = mode;
    this.particles.setAdditive(theme.additive);
  }

  /** The theme changed: new blending, and everything drawn again in its colours. */
  refreshTheme(): void {
    this.applyBlend();
    this.hintRing.tint = theme.accent;
    if (this.level) this.setLevel(this.level);
  }

  private dotSprite(): Sprite {
    const s = new Sprite(this.tex.dot);
    s.anchor.set(0.5);
    if (theme.additive) s.blendMode = 'add';
    return s;
  }

  private segSprite(layer: Container): Sprite {
    const s = new Sprite(Texture.WHITE);
    s.anchor.set(0, 0.5);
    s.alpha = 0;
    layer.addChild(s);
    return s;
  }

  // ---------------------------------------------------------------- level & layout

  setLevel(level: Level): void {
    this.level = level;
    for (const l of [this.ghostLayer, this.glowLayer, this.lineLayer, this.coreLayer, this.pieceLayer, this.dragLayer, this.socketLayer]) {
      for (const c of l.removeChildren()) c.destroy({ children: true, context: true });
    }
    const slots = level.cells * 4;
    this.glowSeg = [];
    this.lineSeg = [];
    this.coreSeg = [];
    this.ghostSeg = [];
    for (let i = 0; i < slots; i++) {
      const g = new NineSliceSprite({ texture: this.tex.glowCapsule, leftWidth: 32, rightWidth: 32, topHeight: 0, bottomHeight: 0 });
      g.pivot.set(32, 32);
      g.alpha = 0;
      this.glowLayer.addChild(g);
      this.glowSeg.push(g);
      this.lineSeg.push(this.segSprite(this.lineLayer));
      this.coreSeg.push(this.segSprite(this.coreLayer));
      this.ghostSeg.push(this.segSprite(this.ghostLayer));
    }
    this.usedSlots = 0;
    this.usedGhost = 0;
    this.pieces = [];
    this.dragViews = [];
    level.items.forEach((_, it) => {
      for (let k = 0; k < level.items[it].count; k++) this.pieces.push(this.makePieceView(it, this.pieceLayer));
      this.dragViews.push(this.makePieceView(it, this.dragLayer));
    });
    this.turnViews = Array.from(level.turnCell, (c) => {
      const v = this.makePieceView(-1, this.pieceLayer);
      v.cell = c;
      v.o = orientOf(level.type[c], level.param[c]);
      v.rot = v.rotTo = pieceAngle(level.type[c], v.o);
      return v;
    });
    const comp = compositions(level);
    const socket = (cell: number, need: number, parts: number[] = []): Socket => {
      const glow = this.dotSprite();
      glow.alpha = 0;
      const fault = this.dotSprite();
      fault.tint = theme.fault;
      fault.alpha = 0;
      const core = new Graphics();
      core.alpha = 0;
      const dot = new Graphics();
      dot.alpha = 0;
      const partDots = parts.map(() => {
        const g = new Graphics();
        g.alpha = 0;
        return g;
      });
      this.socketLayer.addChild(glow, core, dot, ...partDots, fault);
      return { cell, need, glow, core, dot, parts, partDots, fault, pop: 0 };
    };
    this.targets = Array.from(level.targetCell, (c, i) => socket(c, level.targetColor[i], comp.targets[i]));
    this.crystals = Array.from(level.crystalCell, (c, i) => socket(c, level.crystalColor[i], comp.crystals[i]));
    this.darks = Array.from(level.darkCell, (c) => socket(c, 0));
    this.relaySensors = Array.from(level.relayCell, (c) => socket(c, 0));
    this.relayLenses = Array.from(level.relayOut, (c) => socket(c, 0));
    this.resetFx();
    this.rebuild();
  }

  private makePieceView(item: number, layer: Container): PieceView {
    const root = new Container();
    const body = new Container();
    const lock = this.dotSprite();
    lock.tint = theme.accent;
    lock.alpha = 0;
    root.addChild(body, lock);
    root.alpha = 0;
    layer.addChild(root);
    return { root, body, item, cell: -1, o: 0, rot: 0, rotFrom: 0, rotTo: 0, rotT: 1, pop: 0, lock };
  }

  resetFx(): void {
    this.winT = -1;
    this.failT = -1;
    this.previewT = -1;
    this.flashT = 1;
    this.hintCell = -1;
    this.shakeCell = -1;
    this.glowBoost = 1;
    this.hintRing.alpha = 0;
    this.drag = null;
    this.particles.clear();
    for (const r of this.ripples) {
      r.t = r.dur = 1;
      r.s.alpha = 0;
    }
    this.glyphT = -1;
    this.glyphVeil.alpha = 0;
    for (const d of this.glyphDots) d.alpha = 0;
    for (const s of [...this.targets, ...this.crystals, ...this.darks, ...this.relaySensors, ...this.relayLenses]) {
      s.fault.alpha = 0;
      s.pop = 0;
    }
  }

  layout(rect: Rect, _screenW: number, _screenH: number): void {
    this.rect = rect;
    this.rebuild();
  }

  private rebuild(): void {
    const L = this.level;
    if (!L) return;
    const { x, y, w, h } = this.rect;
    this.cell = Math.floor(Math.min(w / L.cols, h / L.rows, 96));
    this.ox = Math.round(x + (w - this.cell * L.cols) / 2);
    this.oy = Math.round(y + (h - this.cell * L.rows) / 2);
    this.buildStatic();
    for (const v of this.pieces) this.drawPiece(v);
    for (const v of this.dragViews) this.drawPiece(v);
    for (const v of this.turnViews) this.drawPiece(v);
    // Same geometry as the static bulbs and hoops (see buildStatic).
    for (const s of this.targets) this.buildSocket(s, BULB_R - 1, BULB_DY);
    for (const s of this.crystals) this.buildSocket(s, 10, 0);
    for (const s of this.darks) this.buildSocket(s, 0, BULB_DY);
    for (const s of this.relaySensors) this.buildSocket(s, 0, 0);
    for (const s of this.relayLenses) this.buildSocket(s, 0, 0);
    this.hintRing.width = this.hintRing.height = this.cell * 1.5;
    const c = this.cell;
    this.cellMark.clear();
    this.cellMark.roundRect(-c / 2 + 3, -c / 2 + 3, c - 6, c - 6, c * 0.16).stroke({ width: 2, color: theme.chalk, alpha: 0.7 });
    this.cellMark.roundRect(-c / 2 + 3, -c / 2 + 3, c - 6, c - 6, c * 0.16).fill({ color: theme.chalk, alpha: 0.08 });
  }

  /** Centre of cell c (CSS px). */
  cx(c: number): number {
    return this.ox + ((c % this.level!.cols) + 0.5) * this.cell;
  }
  cy(c: number): number {
    return this.oy + (Math.floor(c / this.level!.cols) + 0.5) * this.cell;
  }
  get cellSize(): number {
    return this.cell;
  }

  /** Cell under a pointer (CSS px), or -1 outside the grid. */
  cellAt(px: number, py: number): number {
    const L = this.level;
    if (!L) return -1;
    const x = Math.floor((px - this.ox) / this.cell);
    const y = Math.floor((py - this.oy) / this.cell);
    if (x < 0 || y < 0 || x >= L.cols || y >= L.rows) return -1;
    return y * L.cols + x;
  }

  /** Is the pointer over the board area (grid plus a small margin)? */
  overBoard(px: number, py: number): boolean {
    const L = this.level;
    if (!L) return false;
    const m = this.cell * 0.3;
    return px >= this.ox - m && py >= this.oy - m && px <= this.ox + L.cols * this.cell + m && py <= this.oy + L.rows * this.cell + m;
  }

  // ---------------------------------------------------------------- static drawing
  // Shapes are laid out in a 40-unit box centred on the cell (same numbers as ui/elements.ts).

  /**
   * The colour a bulb or ring needs: one dot when one beam of it is enough; when it must be
   * composed, one smaller dot per beam it is made of (e.g. blue + yellow for a white ring).
   */
  private colorDot(g: Graphics, x: number, y: number, mask: number, parts: number[] = []): void {
    const k = this.cell / 40;
    if (parts.length < 2) {
      const col = theme.beam[mask];
      g.circle(x, y, DOT_R * k).fill({ color: col, alpha: 0.35 }).stroke({ width: 1.2 * k, color: col, alpha: 1 });
      return;
    }
    parts.forEach((m, j) => {
      const [px, py] = partPos(parts.length, j);
      const col = theme.beam[m];
      g.circle(x + px * k, y + py * k, PART_R * k).fill({ color: col, alpha: 0.35 }).stroke({ width: 1.1 * k, color: col, alpha: 1 });
    });
  }

  private buildStatic(): void {
    const L = this.level!;
    const old = this.staticLayer;
    const layer = new Container();
    const c = this.cell;
    const k = c / 40;
    const g = new Graphics();

    // The board: one tile per cell, so it reads as "slots where pieces go".
    for (let i = 0; i < L.cells; i++) {
      if (L.type[i] === Cell.Wall) continue;
      g.roundRect(this.cx(i) - c / 2 + 1.5, this.cy(i) - c / 2 + 1.5, c - 3, c - 3, c * 0.12);
    }
    g.fill({ color: theme.chalk, alpha: theme.tileAlpha });

    // Walls: brick blocks (light stops there).
    for (let i = 0; i < L.cells; i++) {
      if (L.type[i] !== Cell.Wall) continue;
      const s = c - 3;
      const x0 = this.cx(i) - s / 2;
      const y0 = this.cy(i) - s / 2;
      const h = s / 3;
      g.roundRect(x0, y0, s, s, c * 0.06).fill({ color: theme.wall, alpha: 1 });
      for (let r = 1; r < 3; r++) g.moveTo(x0, y0 + r * h).lineTo(x0 + s, y0 + r * h);
      for (let r = 0; r < 3; r++) {
        for (const f of r === 1 ? [0.25, 0.75] : [0.5]) g.moveTo(x0 + s * f, y0 + r * h).lineTo(x0 + s * f, y0 + (r + 1) * h);
      }
      g.stroke({ width: Math.max(1.5, 1.8 * k), color: theme.bg, alpha: 1 });
      for (let r = 0; r < 3; r++) g.moveTo(x0 + 2 * k, y0 + r * h + 2.2 * k).lineTo(x0 + s - 2 * k, y0 + r * h + 2.2 * k);
      g.stroke({ width: Math.max(1, 1.2 * k), color: theme.wallHi, alpha: theme.wallHiAlpha });
    }

    // Emitters: a projector aimed where the beam goes; its lens sits at the cell centre, where
    // the beam starts, and a faint stub of light already shows the way out.
    for (let i = 0; i < L.sourceCell.length; i++) {
      const cell = L.sourceCell[i];
      const x = this.cx(cell);
      const y = this.cy(cell);
      const col = theme.beam[L.sourceColor[i]];
      const a = DIR_ANGLE[L.sourceDir[i]];
      const ca = Math.cos(a);
      const sa = Math.sin(a);
      const P = (u: number, v: number): [number, number] => [x + (ca * u - sa * v) * k, y + (sa * u + ca * v) * k];
      const poly = (pts: [number, number][]) => g.poly(pts.flat());
      poly([P(1, -7), P(20, -12.5), P(20, 12.5), P(1, 7)]).fill({ color: col, alpha: 0.13 });
      poly([P(1, -3.5), P(20, -5), P(20, 5), P(1, 3.5)]).fill({ color: col, alpha: 0.2 });
      poly([P(-17, -8), P(1, -8), P(1, 8), P(-17, 8)])
        .fill({ color: theme.ink, alpha: 1 })
        .stroke({ width: 2.2 * k, color: col, alpha: 1, join: 'round' });
      for (const u of [-13, -10, -7]) g.moveTo(...P(u, -4.5)).lineTo(...P(u, 4.5));
      g.stroke({ width: 1.6 * k, color: col, alpha: 0.5, cap: 'round' });
      g.moveTo(...P(1, -7)).lineTo(...P(1, 7)).stroke({ width: 4 * k, color: col, alpha: 1, cap: 'round' });
    }

    // Receivers: a light bulb, off until it gets its exact colour. Recipe dots in the glass.
    for (let i = 0; i < L.targetCell.length; i++) {
      const cell = L.targetCell[i];
      const x = this.cx(cell);
      const y = this.cy(cell);
      const col = theme.beam[L.targetColor[i]];
      g.rect(x - 5.5 * k, y + 9 * k, 11 * k, 7 * k).fill({ color: theme.bulbBase, alpha: 1 });
      g.moveTo(x - 5.5 * k, y + 11.5 * k).lineTo(x + 5.5 * k, y + 11.5 * k);
      g.moveTo(x - 5.5 * k, y + 14 * k).lineTo(x + 5.5 * k, y + 14 * k);
      g.stroke({ width: 1.3 * k, color: theme.bulbBaseLine, alpha: 1 });
      g.roundRect(x - 2.6 * k, y + 16 * k, 5.2 * k, 2.8 * k, 1 * k).fill({ color: theme.bulbCap, alpha: 1 });
      g.circle(x, y + BULB_DY * k, BULB_R * k).fill({ color: theme.ink, alpha: 1 });
      g.circle(x, y + BULB_DY * k, BULB_R * k).fill({ color: col, alpha: 0.12 }).stroke({ width: 2.2 * k, color: col, alpha: 1 });
      const hr = BULB_R * 0.72 * k;
      g.moveTo(x + Math.cos(Math.PI * 1.08) * hr, y + BULB_DY * k + Math.sin(Math.PI * 1.08) * hr)
        .arc(x, y + BULB_DY * k, hr, Math.PI * 1.08, Math.PI * 1.42)
        .stroke({ width: 1.6 * k, color: 0xffffff, alpha: 0.35, cap: 'round' });
      this.colorDot(g, x, y + BULB_DY * k, L.targetColor[i], this.targets[i]?.parts);
    }

    // Gates: a hoop of the required colour; light must go through it.
    for (let i = 0; i < L.crystalCell.length; i++) {
      const cell = L.crystalCell[i];
      const x = this.cx(cell);
      const y = this.cy(cell);
      const col = theme.beam[L.crystalColor[i]];
      g.circle(x, y, 15 * k).stroke({ width: 4 * k, color: col, alpha: 1 });
      g.circle(x, y, 15 * k).stroke({ width: 1 * k, color: 0xffffff, alpha: 0.35 });
      g.circle(x, y, 11.5 * k).fill({ color: col, alpha: 0.08 });
      this.colorDot(g, x, y, L.crystalColor[i], this.crystals[i]?.parts);
    }

    // Bulbs that must stay dark: a bulb of dark glass with a crescent moon.
    for (let i = 0; i < L.darkCell.length; i++) {
      const cell = L.darkCell[i];
      const x = this.cx(cell);
      const y = this.cy(cell);
      const by = y + BULB_DY * k;
      g.rect(x - 5.5 * k, y + 9 * k, 11 * k, 7 * k).fill({ color: theme.bulbBase, alpha: 1 });
      g.moveTo(x - 5.5 * k, y + 11.5 * k).lineTo(x + 5.5 * k, y + 11.5 * k);
      g.moveTo(x - 5.5 * k, y + 14 * k).lineTo(x + 5.5 * k, y + 14 * k);
      g.stroke({ width: 1.3 * k, color: theme.bulbBaseLine, alpha: 1 });
      g.roundRect(x - 2.6 * k, y + 16 * k, 5.2 * k, 2.8 * k, 1 * k).fill({ color: theme.bulbCap, alpha: 1 });
      g.circle(x, by, BULB_R * k).fill({ color: theme.night, alpha: 1 }).stroke({ width: 2.2 * k, color: theme.chalk, alpha: 0.55 });
      // Crescent: a disc minus an offset disc, drawn as two arcs.
      const r = 5.6 * k;
      g.moveTo(x + r * Math.cos(-2.1), by + r * Math.sin(-2.1))
        .arc(x, by, r, -2.1, 2.1, true)
        .arc(x + 3.2 * k, by - 1.4 * k, r * 0.92, 2.4, -2.4, false);
      g.fill({ color: theme.moon, alpha: 0.95 });
    }

    // Fibres: a socket at each end, with 1-4 dots for the pair it belongs to.
    (L.json.portals ?? []).forEach((ends, pair) => {
      for (const [px, py] of ends) {
        const x = this.cx(py * L.cols + px);
        const y = this.cy(py * L.cols + px);
        g.circle(x, y, 14 * k).fill({ color: theme.ink, alpha: 1 }).stroke({ width: 3 * k, color: theme.fibre, alpha: 1 });
        g.circle(x, y, 8.5 * k).fill({ color: theme.fibre, alpha: 0.18 }).stroke({ width: 1.4 * k, color: theme.fibre, alpha: 0.8 });
        g.circle(x, y, 3 * k).fill({ color: theme.fibre, alpha: 1 });
        this.pairDots(g, x, y, pair, theme.fibre);
      }
    });

    // Relays: the sensor (a photocell) and the projector it powers, marked as a pair.
    for (let i = 0; i < L.relayCell.length; i++) {
      const sx = this.cx(L.relayCell[i]);
      const sy = this.cy(L.relayCell[i]);
      g.roundRect(sx - 12 * k, sy - 12 * k, 24 * k, 24 * k, 4 * k).fill({ color: theme.ink, alpha: 1 }).stroke({ width: 2.2 * k, color: theme.relay, alpha: 1 });
      for (const u of [-4, 4]) {
        g.moveTo(sx + u * k, sy - 9 * k).lineTo(sx + u * k, sy + 9 * k);
        g.moveTo(sx - 9 * k, sy + u * k).lineTo(sx + 9 * k, sy + u * k);
      }
      g.stroke({ width: 1.1 * k, color: theme.relay, alpha: 0.6 });
      this.pairDots(g, sx, sy, i, theme.relay);
      // The projector: same shape as an emitter, in the relay colour, lens dark until powered.
      const cell = L.relayOut[i];
      const x = this.cx(cell);
      const y = this.cy(cell);
      const a = DIR_ANGLE[L.relayDir[i]];
      const ca = Math.cos(a);
      const sa = Math.sin(a);
      const P = (u: number, v: number): [number, number] => [x + (ca * u - sa * v) * k, y + (sa * u + ca * v) * k];
      g.poly([P(1, -7), P(20, -12.5), P(20, 12.5), P(1, 7)].flat()).fill({ color: theme.relay, alpha: 0.08 });
      g.poly([P(-17, -8), P(1, -8), P(1, 8), P(-17, 8)].flat())
        .fill({ color: theme.ink, alpha: 1 })
        .stroke({ width: 2.2 * k, color: theme.relay, alpha: 1, join: 'round' });
      // A lightning mark on the body: it runs on the sensor's light.
      g.poly([P(-6, -6), P(-11, 0.5), P(-8, 0.5), P(-10, 6), P(-4, -1.5), P(-7, -1.5)].flat()).fill({ color: theme.relay, alpha: 0.9 });
      g.moveTo(...P(1, -7)).lineTo(...P(1, 7)).stroke({ width: 4 * k, color: theme.relay, alpha: 0.6, cap: 'round' });
      const [dx, dy] = P(-8, 0);
      this.pairDots(g, dx, dy, i, theme.relay);
    }

    // Fixed pieces: on a plate with rivets. Those that turn have a curved arrow and are drawn live.
    for (let i = 0; i < L.cells; i++) {
      const t = L.type[i];
      if (!isPieceCell(t)) continue;
      const x = this.cx(i);
      const y = this.cy(i);
      g.roundRect(x - c / 2 + 4, y - c / 2 + 4, c - 8, c - 8, c * 0.12).fill({ color: theme.plate, alpha: theme.plateAlpha });
      if (L.turnable[i]) {
        // A turning arrow around the plate.
        const r = c * 0.4;
        g.moveTo(x + r * Math.cos(-0.35), y + r * Math.sin(-0.35)).arc(x, y, r, -0.35, 1.0);
        g.stroke({ width: 2 * k, color: theme.accent, alpha: 0.9, cap: 'round' });
        const ax = x + r * Math.cos(1.0);
        const ay = y + r * Math.sin(1.0);
        g.poly([ax - 4 * k, ay - 1 * k, ax + 2.5 * k, ay - 3.5 * k, ax + 0.5 * k, ay + 3.5 * k]).fill({ color: theme.accent, alpha: 0.9 });
        continue;
      }
      for (const [dx, dy] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) g.circle(x + dx * c * 0.36, y + dy * c * 0.36, 1.6);
      g.fill({ color: theme.plate, alpha: theme.rivetAlpha });
      this.pieceShape(g, x, y, t, L.param[i], pieceAngle(t, orientOf(t, L.param[i])));
    }

    layer.addChild(g);
    this.stage.addChildAt(layer, this.stage.getChildIndex(old));
    this.stage.removeChild(old);
    old.destroy({ children: true, context: true });
    this.staticLayer = layer;
    layer.alpha = this.boardVisible ? 1 : 0;
    layer.cacheAsTexture({ resolution: Math.min(window.devicePixelRatio || 1, 2), antialias: true });
  }

  /** 1-4 small dots under an element: which pair (fibre ends, relay sensor and projector). */
  private pairDots(g: Graphics, x: number, y: number, pair: number, color: number): void {
    const k = this.cell / 40;
    const n = PAIR_DOTS[pair % PAIR_DOTS.length];
    for (let j = 0; j < n; j++) g.circle(x + (j - (n - 1) / 2) * 4.2 * k, y + 16.5 * k, 1.5 * k);
    g.fill({ color, alpha: 1 });
  }

  /**
   * Draws a piece centred on (x, y), turned by `angle` (mirrors). Placed pieces are drawn with
   * angle 0 and turned by their view.
   */
  private pieceShape(g: Graphics, x: number, y: number, type: number, param: number, angle: number): void {
    const c = this.cell;
    const k = c / 40;
    if (type === Cell.Mirror || type === Cell.Mirror1) {
      const len = c * 0.42;
      const ux = Math.cos(angle);
      const uy = Math.sin(angle);
      // Normal on the bright side ("up" when angle = 0).
      const nx = Math.sin(angle);
      const ny = -Math.cos(angle);
      const w = Math.max(4, c * 0.085);
      const seg = (off: number, t0: number, t1: number) =>
        g.moveTo(x + ux * len * t0 + nx * off, y + uy * len * t0 + ny * off).lineTo(x + ux * len * t1 + nx * off, y + uy * len * t1 + ny * off);
      if (type === Cell.Mirror) {
        // Double-sided: a silver blade in a dark frame, the same on both faces.
        seg(0, -1, 1).stroke({ width: w + 4 * k, color: theme.mirrorFrame, alpha: 1, cap: 'round' });
        seg(0, -1, 1).stroke({ width: w, color: theme.mirrorBlade, alpha: 1, cap: 'round' });
        seg(0, -0.8, 0.8).stroke({ width: Math.max(1.2, w * 0.3), color: theme.mirrorShine, alpha: 1, cap: 'round' });
      } else {
        // Single-sided: a blue shining face on a solid rounded back (light stops on the back).
        const r = c * MIRROR1_BACK;
        for (let i = 0; i <= 16; i++) {
          const a = (Math.PI * i) / 16;
          const px = x + ux * r * Math.cos(a) - nx * r * Math.sin(a);
          const py = y + uy * r * Math.cos(a) - ny * r * Math.sin(a);
          if (i === 0) g.moveTo(px, py);
          else g.lineTo(px, py);
        }
        g.closePath()
          .fill({ color: 0x55535e, alpha: 1 })
          .stroke({ width: 1.4 * k, color: 0x8f8c9c, alpha: 1, join: 'round' });
        seg(0, -1, 1).stroke({ width: w * 1.25, color: 0x2bb8ee, alpha: 1, cap: 'round' });
        seg(w * 0.16, -0.85, 0.85).stroke({ width: Math.max(1.2, w * 0.35), color: 0xe8fbff, alpha: 1, cap: 'round' });
      }
    } else if (type === Cell.Dichroic) {
      // A coloured glass blade: only its colour bounces, the rest goes through.
      const col = theme.beam[colorOf(type, param)];
      const len = c * 0.42;
      const ux = Math.cos(angle);
      const uy = Math.sin(angle);
      const w = Math.max(4, c * 0.085);
      const seg = (t0: number, t1: number) => g.moveTo(x + ux * len * t0, y + uy * len * t0).lineTo(x + ux * len * t1, y + uy * len * t1);
      seg(-1, 1).stroke({ width: w + 4 * k, color: theme.mirrorFrame, alpha: 1, cap: 'round' });
      seg(-1, 1).stroke({ width: w + 1 * k, color: col, alpha: 1, cap: 'round' });
      seg(-0.8, 0.8).stroke({ width: Math.max(1.2, w * 0.3), color: 0xffffff, alpha: 0.75, cap: 'round' });
      // Dashes across: light goes through.
      for (const t of [-0.5, 0, 0.5]) {
        const mx = x + ux * len * t;
        const my = y + uy * len * t;
        g.moveTo(mx - uy * w * 1.1, my + ux * w * 1.1).lineTo(mx + uy * w * 1.1, my - ux * w * 1.1);
      }
      g.stroke({ width: 1.3 * k, color: theme.mirrorFrame, alpha: 1, cap: 'round' });
    } else if (type === Cell.Prism) {
      const px = (u: number) => x + (u - 20) * k;
      const py = (v: number) => y + (v - 20) * k;
      // A beam splitter: a diamond of mirrors meeting in sharp edges, which cut a beam in two.
      const dia = [px(20), py(7.5), px(32.5), py(20), px(20), py(32.5), px(7.5), py(20)];
      g.poly(dia).fill({ color: theme.glass, alpha: theme.additive ? 0.14 : 0.28 });
      g.poly(dia).stroke({ width: 4.4 * k, color: theme.mirrorFrame, alpha: 1, join: 'miter' });
      g.poly(dia).stroke({ width: 2.2 * k, color: theme.mirrorBlade, alpha: 1, join: 'miter' });
      g.moveTo(px(12), py(17.5)).lineTo(px(17.5), py(12)).stroke({ width: 1.2 * k, color: theme.mirrorShine, alpha: 0.9, cap: 'round' });
      // One beam in, two out to the sides.
      g.moveTo(px(20), py(27.5)).lineTo(px(20), py(20.5));
      g.moveTo(px(14), py(20.5)).lineTo(px(26), py(20.5));
      g.moveTo(px(16.1), py(18.4)).lineTo(px(14), py(20.5)).lineTo(px(16.1), py(22.6));
      g.moveTo(px(23.9), py(18.4)).lineTo(px(26), py(20.5)).lineTo(px(23.9), py(22.6));
      g.stroke({ width: 1.7 * k, color: theme.glassMark, alpha: 0.9, cap: 'round', join: 'round' });
    } else if (type === Cell.Rainbow) {
      // The true prism: a triangle of glass, and the fan of colours it spreads.
      const px = (u: number) => x + (u - 20) * k;
      const py = (v: number) => y + (v - 20) * k;
      g.poly([px(20), py(7), px(32), py(29), px(8), py(29)])
        .fill({ color: theme.glass, alpha: theme.additive ? 0.22 : 0.38 })
        .stroke({ width: 2.2 * k, color: theme.glassEdge, alpha: 1, join: 'round' });
      g.moveTo(px(18.3), py(11.5)).lineTo(px(12.3), py(22.5)).stroke({ width: 1.3 * k, color: 0xffffff, alpha: theme.additive ? 0.5 : 0.9, cap: 'round' });
      const fan: [number, number, number, number, number][] = [[1, 17, 22, 25, 19], [2, 20, 24, 27.5, 24], [4, 23, 26, 25, 29]];
      for (const [m, x0, y0, x1, y1] of fan) g.moveTo(px(x0), py(y0)).lineTo(px(x1), py(y1)).stroke({ width: 1.7 * k, color: theme.beam[m], alpha: 1, cap: 'round' });
    } else if (type === Cell.Filter) {
      const col = theme.beam[param];
      // A pane of coloured glass in a frame.
      g.roundRect(x - 12.5 * k, y - 12.5 * k, 25 * k, 25 * k, 4 * k).fill({ color: theme.filterFrame, alpha: 1 }).stroke({ width: 1.2 * k, color: theme.filterFrameLine, alpha: 1 });
      g.roundRect(x - 9 * k, y - 9 * k, 18 * k, 18 * k, 2 * k).fill({ color: col, alpha: 0.55 }).stroke({ width: 1.4 * k, color: col, alpha: 1 });
      g.moveTo(x - 6 * k, y + 1 * k).lineTo(x + 1 * k, y - 6 * k).stroke({ width: 1.6 * k, color: 0xffffff, alpha: 0.5, cap: 'round' });
    }
  }

  private drawPiece(v: PieceView): void {
    const L = this.level!;
    for (const ch of v.body.removeChildren()) ch.destroy({ context: true });
    const g = new Graphics();
    if (v.item >= 0) {
      const it = L.items[v.item];
      this.pieceShape(g, 0, 0, it.cell, makeParam(it.cell, 0, it.color), 0);
    } else {
      // A pre-placed piece that turns (drawn at angle 0, turned by its view).
      const t = L.type[v.cell];
      this.pieceShape(g, 0, 0, t, makeParam(t, 0, colorOf(t, L.param[v.cell])), 0);
    }
    v.body.addChild(g);
    v.lock.width = v.lock.height = this.cell * 0.34;
    v.lock.position.set(this.cell * 0.34, -this.cell * 0.34);
  }

  /** Lit state of a receiver / gate: the glass filled with the required colour, the the dot of the received colour. */
  private buildSocket(s: Socket, coreR: number, dy: number): void {
    const k = this.cell / 40;
    const x = this.cx(s.cell);
    const y = this.cy(s.cell) + dy * k;
    s.glow.position.set(x, y);
    s.glow.width = s.glow.height = this.cell * 1.6;
    s.fault.position.set(x, y);
    s.fault.width = s.fault.height = this.cell * 1.5;
    s.core.clear();
    if (coreR > 0) s.core.circle(x, y, coreR * k).fill({ color: theme.beam[s.need], alpha: 0.9 });
    // Drawn white, tinted with the colour received.
    s.dot.clear().circle(x, y, DOT_R * k * 1.1).fill({ color: 0xffffff, alpha: 1 });
    // A composition: each part lights up when its beam is in.
    s.partDots.forEach((g, j) => {
      const [px, py] = partPos(s.parts.length, j);
      g.clear().circle(x + px * k, y + py * k, PART_R * k * 1.1).fill({ color: theme.beam[s.parts[j]], alpha: 1 }).stroke({ width: 1, color: 0xffffff, alpha: 0.9 });
    });
  }

  private boardVisible = true;

  /** Hide everything but the background (home and map screens). */
  setBoardVisible(v: boolean): void {
    this.boardVisible = v;
    for (const c of this.stage.children) if (c !== this.bg) c.alpha = v ? 1 : 0;
  }

  // ---------------------------------------------------------------- effects API

  burst(x: number, y: number, color: number, count: number, speed = 160, size = 14, life = 0.6): void {
    this.particles.emit(x, y, color, count, speed, size, life);
  }

  /** A soft ring growing from (x, y) to `size` px across, over `dur` s, after `delay` s. */
  ripple(x: number, y: number, color: number, size: number, dur = 0.5, delay = 0): void {
    const r = this.ripples[this.nextRipple];
    this.nextRipple = (this.nextRipple + 1) % RIPPLES;
    r.x = x;
    r.y = y;
    r.t = -delay;
    r.dur = dur;
    r.size = size;
    r.color = color;
    r.s.alpha = 0;
  }

  /**
   * The hidden message: after the win, the light draws a 5 x 7 pixel letter over the board,
   * dot by dot, holds it, and lets it fade. `rows` = the glyph ('#' = lit).
   */
  showGlyph(rows: string[], delay = 0.9): void {
    const L = this.level;
    if (!L) return;
    const pitch = this.cell * 0.72;
    const x0 = this.ox + (L.cols * this.cell) / 2 - 2 * pitch;
    const y0 = this.oy + (L.rows * this.cell) / 2 - 3 * pitch;
    let n = 0;
    rows.forEach((row, y) =>
      [...row].forEach((ch, x) => {
        if (ch !== '#') return;
        let d = this.glyphDots[n];
        if (!d) {
          // A pixel of light: a soft dot with its glow.
          d = new Sprite(this.tex.dot);
          d.anchor.set(0.5);
          const core = new Graphics();
          d.addChild(core);
          this.glyphLayer.addChild(d);
          this.glyphDots.push(d);
        }
        d.blendMode = theme.additive ? 'add' : 'normal';
        d.position.set(x0 + x * pitch, y0 + y * pitch);
        d.tint = theme.accent;
        (d.children[0] as Graphics).clear().circle(0, 0, 9).fill(theme.additive ? 0xfff3c4 : theme.accent);
        d.alpha = 0;
        this.glyphPitch = pitch;
        this.glyphAt[n] = delay + n * 0.045;
        n++;
      }),
    );
    for (let i = n; i < this.glyphDots.length; i++) this.glyphDots[i].alpha = 0;
    this.glyphAt.length = n;
    this.glyphT = 0;
    // The board darkens a little so the letter reads over the beams.
    this.glyphVeil.clear().roundRect(this.ox, this.oy, L.cols * this.cell, L.rows * this.cell, this.cell * 0.2).fill({ color: theme.bg, alpha: 1 });
  }

  /** A piece was set down on `cell`: it bounces in place, a ring spreads under it. */
  placed(cell: number): void {
    this.popCell = cell;
    for (const v of this.pieces) if (v.cell === cell) v.pop = 1;
    this.ripple(this.cx(cell), this.cy(cell), theme.chalk, this.cell * 1.5, 0.35);
  }

  /** The shot starts: each projector kicks out a ring of its colour. */
  launched(): void {
    const L = this.level;
    if (!L) return;
    for (let i = 0; i < L.sourceCell.length; i++) {
      const c = L.sourceCell[i];
      const col = theme.beam[L.sourceColor[i]];
      this.ripple(this.cx(c), this.cy(c), col, this.cell * 1.8, 0.45);
      this.particles.emit(this.cx(c) + DX[L.sourceDir[i]] * this.cell * 0.3, this.cy(c) + DY[L.sourceDir[i]] * this.cell * 0.3, col, 6, this.cell * 1.6, this.cell * 0.2, 0.35);
    }
  }

  targetHit(i: number, mask: number): void {
    const s = this.targets[i];
    s.pop = 1;
    const ok = mask === s.need;
    const x = this.cx(s.cell);
    const y = this.cy(s.cell) + (BULB_DY * this.cell) / 40;
    this.burst(x, y, theme.beam[mask], ok ? 18 : 10, this.cell * 3, this.cell * 0.3, 0.5);
    if (ok) {
      this.ripple(x, y, theme.beam[mask], this.cell * 2.2, 0.55);
      this.ripple(x, y, theme.beam[mask], this.cell * 1.4, 0.4, 0.08);
    }
  }

  /** Light reached a bulb that must stay dark. */
  darkHit(i: number, mask: number): void {
    const s = this.darks[i];
    s.pop = 1;
    this.burst(this.cx(s.cell), this.cy(s.cell), theme.beam[mask], 10, this.cell * 2.4, this.cell * 0.25, 0.45);
  }

  /** A relay fires: a ring on its sensor, then on its projector. */
  relayOn(i: number, mask: number): void {
    const L = this.level!;
    const col = theme.beam[mask];
    this.relaySensors[i].pop = 1;
    this.relayLenses[i].pop = 1;
    this.ripple(this.cx(L.relayCell[i]), this.cy(L.relayCell[i]), col, this.cell * 1.8, 0.4);
    this.ripple(this.cx(L.relayOut[i]), this.cy(L.relayOut[i]), col, this.cell * 2.2, 0.5, 0.06);
    this.particles.emit(this.cx(L.relayOut[i]), this.cy(L.relayOut[i]), col, 8, this.cell * 1.8, this.cell * 0.22, 0.4);
  }

  crystalHit(i: number, mask: number): void {
    const s = this.crystals[i];
    s.pop = 1;
    this.burst(this.cx(s.cell), this.cy(s.cell), theme.beam[mask], 8, this.cell * 2.4, this.cell * 0.24, 0.4);
    if (mask === s.need) this.ripple(this.cx(s.cell), this.cy(s.cell), theme.beam[mask], this.cell * 1.6, 0.4);
  }

  /** Blink a cell (hint booster). */
  highlightCell(cell: number, seconds: number): void {
    this.hintCell = cell;
    this.hintT = seconds;
    this.hintRing.position.set(this.cx(cell), this.cy(cell));
  }

  shake(cell: number): void {
    this.shakeCell = cell;
    this.shakeT = 1;
  }

  fail(): void {
    this.failT = 0;
  }

  win(): void {
    const L = this.level!;
    this.winT = 0;
    for (let i = 0; i < L.targetCell.length; i++) {
      const k = L.targetCell[i];
      const col = theme.beam[L.targetColor[i]];
      this.burst(this.cx(k), this.cy(k), col, 26, this.cell * 5, this.cell * 0.4, 1.0);
      this.burst(this.cx(k), this.cy(k), theme.additive ? 0xffffff : col, 10, this.cell * 3.5, this.cell * 0.3, 0.8);
      // The bulbs answer one after the other, in a wave.
      this.ripple(this.cx(k), this.cy(k), col, this.cell * 4, 0.9, 0.12 * i);
      this.ripple(this.cx(k), this.cy(k), col, this.cell * 2.4, 0.7, 0.12 * i + 0.18);
    }
    // And the projectors, which made it happen.
    for (let i = 0; i < L.sourceCell.length; i++) {
      const c = L.sourceCell[i];
      this.ripple(this.cx(c), this.cy(c), theme.beam[L.sourceColor[i]], this.cell * 2.6, 0.8, 0.3);
    }
  }

  showPreview(seconds = 3): void {
    this.previewT = 0;
    this.previewDur = seconds;
  }

  get previewing(): boolean {
    return this.previewT >= 0;
  }

  // ---------------------------------------------------------------- per-frame

  private drawSlot(slot: number, x: number, y: number, len: number, angle: number, color: number, alpha: number): void {
    const c = this.cell;
    const lineW = Math.max(3, c * 0.075);
    const coreW = Math.max(1.4, c * 0.028);
    const k = (c * 0.55) / 64;
    if (this.disco) color = hueShift(color, this.time * 0.25 + (x + y) / (this.cell * 24));
    const glow = this.glowSeg[slot];
    glow.position.set(x, y);
    glow.rotation = angle;
    glow.scale.set(k * (0.6 + 0.4 * this.glowBoost));
    glow.width = len / glow.scale.x + 64;
    glow.height = 64;
    glow.tint = color;
    glow.alpha = Math.min(1, theme.glowAlpha * this.glowBoost) * alpha;
    const ca = Math.cos(angle);
    const sa = Math.sin(angle);
    const line = this.lineSeg[slot];
    line.alpha = alpha;
    line.position.set(x - ca * lineW * 0.5, y - sa * lineW * 0.5);
    line.rotation = angle;
    line.width = len + lineW;
    line.height = lineW;
    line.tint = color;
    const core = this.coreSeg[slot];
    core.position.set(x - ca * coreW * 0.5, y - sa * coreW * 0.5);
    core.rotation = angle;
    core.width = len + coreW;
    core.height = coreW;
    core.tint = 0xffffff;
    core.alpha = 0.85 * alpha;
  }

  /** Length (in cells) of the segment leaving c towards d: 1, or 0.5 if it stops at the edge/a wall. */
  private segLen(s: GameState, c: number, d: number): number {
    const L = s.level;
    const x = (c % L.cols) + DX[d];
    const y = Math.floor(c / L.cols) + DY[d];
    if (x < 0 || y < 0 || x >= L.cols || y >= L.rows) return 0.5;
    const n = y * L.cols + x;
    const t = s.type[n];
    // Light hitting the back of a single-sided mirror stops there: nothing shows behind it.
    if (t === Cell.Mirror1 && MIRROR1[s.param[n]][d] < 0) return 1 - MIRROR1_BACK;
    return t === Cell.Wall || t === Cell.Source ? 0.5 : 1;
  }

  /** Draw beams at clock t (cells); returns the number of slots used. */
  private drawBeams(s: GameState, B: Beams, t: number, alpha: number, sparks: boolean): number {
    const L = s.level;
    const n4 = L.cells * 4;
    let slot = 0;
    const c = this.cell;
    for (let e = 0; e < n4; e++) {
      if (!B.out[e]) continue;
      let start = UNREACHED;
      let mask = 0;
      for (let p = 0; p < 3; p++) {
        const tp = B.time[p * n4 + e];
        if (tp === UNREACHED) continue;
        if (tp < start) start = tp;
        if (tp <= t) mask |= 1 << p;
      }
      if (!mask || t <= start) continue;
      const cell = e >> 2;
      const d = e & 3;
      const full = this.segLen(s, cell, d);
      const f = Math.min(full, t - start);
      const x = this.cx(cell);
      const y = this.cy(cell);
      this.drawSlot(slot++, x, y, c * f, DIR_ANGLE[d], theme.beam[mask], alpha);
      if (sparks && f < full) {
        this.sparkAcc++;
        if ((this.sparkAcc & 3) === 0) {
          this.particles.emit(x + DX[d] * c * f, y + DY[d] * c * f, theme.beam[mask], 1, c * 0.8, c * 0.22, 0.35, 3);
        }
      }
    }
    return slot;
  }

  private drawGhost(s: GameState, alpha: number): number {
    const L = s.level;
    const B = s.ghost;
    let slot = 0;
    const w = Math.max(1.5, this.cell * 0.03);
    for (let e = 0; e < L.cells * 4; e++) {
      const m = B.out[e];
      if (!m) continue;
      const cell = e >> 2;
      const d = e & 3;
      const len = this.cell * this.segLen(s, cell, d);
      const sp = this.ghostSeg[slot++];
      const a = DIR_ANGLE[d];
      sp.position.set(this.cx(cell) - Math.cos(a) * w * 0.5, this.cy(cell) - Math.sin(a) * w * 0.5);
      sp.rotation = a;
      sp.width = len + w;
      sp.height = w;
      sp.tint = theme.beam[m];
      sp.alpha = alpha;
    }
    return slot;
  }

  render(s: GameState, dt: number): void {
    const L = this.level;
    if (!L) return;
    this.time += dt;

    // ---- win: every beam flashes, then breathes
    if (this.winT >= 0) {
      this.winT += dt;
      const w = this.winT;
      this.glowBoost = w < 0.3 ? 1 + 1.6 * (1 - w / 0.3) + 0.6 : 1.45 + 0.35 * Math.sin((w - 0.3) * 2.6);
    } else {
      this.glowBoost = 1;
    }

    // ---- beams
    let used = 0;
    let previewAlpha = 0;
    if (this.previewT >= 0) {
      this.previewT += dt;
      const t = this.previewT;
      previewAlpha = Math.max(0, Math.min(1, t / 0.25, (this.previewDur - t) / 0.4));
      if (t >= this.previewDur) this.previewT = -1;
    }
    if (s.phase === Phase.Firing || s.phase === Phase.Won || s.phase === Phase.Failed) {
      const fade = s.phase === Phase.Failed ? Math.max(0.25, 1 - Math.max(0, this.failT - 0.6) / 0.4) : 1;
      used = this.drawBeams(s, s.beams, s.phase === Phase.Firing ? s.t : 1e9, fade, s.phase === Phase.Firing);
    } else if (this.previewT >= 0) {
      used = this.drawBeams(s, s.beams, 1e9, previewAlpha * 0.9, false);
    }
    for (let k = used; k < this.usedSlots; k++) {
      this.glowSeg[k].alpha = 0;
      this.lineSeg[k].alpha = 0;
      this.coreSeg[k].alpha = 0;
    }
    this.usedSlots = used;

    // ---- ghost of the last failed shot (planning only)
    const ghostTarget = s.phase === Phase.Plan && s.hasGhost && this.previewT < 0 ? 0.3 : 0;
    this.ghostAlpha += (ghostTarget - this.ghostAlpha) * Math.min(1, dt * 6);
    let ghostUsed = 0;
    if (this.ghostAlpha > 0.01) ghostUsed = this.drawGhost(s, this.ghostAlpha);
    for (let k = ghostUsed; k < this.usedGhost; k++) this.ghostSeg[k].alpha = 0;
    this.usedGhost = ghostUsed;

    // ---- receivers & gates: recipe dots light up with the colours received
    const showLit = s.phase !== Phase.Plan || this.previewT >= 0;
    const B = s.beams;
    for (let i = 0; i < this.targets.length; i++) {
      const sk = this.targets[i];
      const arrived = s.phase === Phase.Firing ? s.targetSeen[i] === 1 : showLit && B.targetMask[i] !== 0;
      this.paintSocket(sk, arrived ? this.maskAt(s, B, L.targetCell[i]) : 0, dt, s.phase === Phase.Plan ? previewAlpha : 1);
    }
    for (let i = 0; i < this.crystals.length; i++) {
      const sk = this.crystals[i];
      const arrived = s.phase === Phase.Firing ? s.crystalSeen[i] === 1 : showLit && B.crystalMask[i] !== 0;
      this.paintSocket(sk, arrived ? this.maskAt(s, B, L.crystalCell[i]) : 0, dt, s.phase === Phase.Plan ? previewAlpha : 1);
    }

    // Bulbs that must stay dark show the light that reaches them; relays glow while powered.
    for (let i = 0; i < this.darks.length; i++) {
      const arrived = s.phase === Phase.Firing ? s.darkSeen[i] === 1 : showLit && B.darkMask[i] !== 0;
      this.paintSocket(this.darks[i], arrived ? B.darkMask[i] : 0, dt, s.phase === Phase.Plan ? previewAlpha : 1);
    }
    for (let i = 0; i < this.relaySensors.length; i++) {
      const on = s.phase === Phase.Firing ? s.relaySeen[i] === 1 : showLit && B.relayMask[i] !== 0;
      const a = s.phase === Phase.Plan ? previewAlpha : 1;
      this.paintSocket(this.relaySensors[i], on ? B.relayMask[i] : 0, dt, a);
      this.paintSocket(this.relayLenses[i], on ? B.relayMask[i] : 0, dt, a);
    }

    // ---- failure: the faulty targets/crystals blink
    if (this.failT >= 0) {
      this.failT += dt;
      const on = (theme.additive ? 1 : 0.45) * (this.failT < 0.9 ? (Math.floor(this.failT / 0.15) % 2 === 0 ? 1 : 0.2) : Math.max(0, 1 - (this.failT - 0.9) / 0.3));
      for (let i = 0; i < this.targets.length; i++) this.targets[i].fault.alpha = B.targetMask[i] !== L.targetColor[i] ? on : 0;
      for (let i = 0; i < this.crystals.length; i++) this.crystals[i].fault.alpha = B.crystalMask[i] !== L.crystalColor[i] ? on : 0;
      for (let i = 0; i < this.darks.length; i++) this.darks[i].fault.alpha = B.darkMask[i] ? on : 0;
      if (this.failT > 1.2) {
        this.failT = -1;
        for (const sk of this.targets) sk.fault.alpha = 0;
        for (const sk of this.crystals) sk.fault.alpha = 0;
        for (const sk of this.darks) sk.fault.alpha = 0;
      }
    }

    // ---- pieces
    this.renderPieces(s, dt);

    // ---- cell marker: drop target while dragging
    const d = this.drag;
    if (d && d.over >= 0) {
      this.cellMark.position.set(this.cx(d.over), this.cy(d.over));
      this.cellMark.alpha = 0.9;
    } else if (this.cellMark.alpha !== 0) this.cellMark.alpha = 0;

    // ---- hint ring
    if (this.hintCell >= 0) {
      this.hintT -= dt;
      this.hintRing.alpha = this.hintT > 0 ? 0.35 + 0.45 * (0.5 + 0.5 * Math.sin(this.time * 12)) : 0;
      if (this.hintT <= 0) this.hintCell = -1;
    }

    // ---- flash
    if (this.flashT < 1) {
      this.flashT = Math.min(1, this.flashT + dt / 0.35);
      this.flash.alpha = 1 - this.flashT;
      this.flash.width = this.flash.height = this.cell * (0.6 + 2.6 * this.flashT);
    } else if (this.flash.alpha !== 0) this.flash.alpha = 0;

    // ---- the letter drawn by the light
    if (this.glyphT >= 0) {
      this.glyphT += dt;
      const start = this.glyphAt.length ? this.glyphAt[0] : 0;
      const end = this.glyphAt.length ? this.glyphAt[this.glyphAt.length - 1] + 1.6 : 0;
      const fade = Math.max(0, Math.min(1, (end + 0.8 - this.glyphT) / 0.8));
      this.glyphVeil.alpha = Math.min(1, Math.max(0, (this.glyphT - start + 0.4) / 0.5)) * fade * 0.72;
      for (let i = 0; i < this.glyphAt.length; i++) {
        const d = this.glyphDots[i];
        const t = this.glyphT - this.glyphAt[i];
        d.alpha = t < 0 ? 0 : Math.min(1, t / 0.15) * fade * (0.88 + 0.12 * Math.sin(this.time * 6 + i));
        // Halo around a crisp round core: each dot is one pixel of the letter.
        const s = (this.glyphPitch * (1.25 + 0.6 * Math.max(0, 1 - t / 0.25))) / this.tex.dot.width;
        d.scale.set(s);
        const core = d.children[0];
        core.scale.set((this.glyphPitch * 0.3) / 9 / s);
      }
      if (this.glyphT > end + 0.8) {
        this.glyphT = -1;
        this.glyphVeil.alpha = 0;
      }
    }

    // ---- ripples
    for (const r of this.ripples) {
      if (r.t >= r.dur) continue;
      r.t += dt;
      if (r.t < 0) continue;
      const k = Math.min(1, r.t / r.dur);
      const e = 1 - (1 - k) * (1 - k) * (1 - k);
      r.s.position.set(r.x, r.y);
      r.s.width = r.s.height = r.size * (0.25 + 0.75 * e);
      r.s.tint = this.disco ? hueShift(r.color, this.time * 0.25) : r.color;
      r.s.alpha = k >= 1 ? 0 : (1 - k) * (theme.additive ? 0.9 : 0.7);
    }

    // ---- dust in the light: while planning, a few faint motes drift over the board
    if (s.phase === Phase.Plan && this.boardVisible && dt > 0) {
      this.moteAcc += dt;
      while (this.moteAcc > 0.28) {
        this.moteAcc -= 0.28;
        const r1 = this.particles.rand();
        const r2 = this.particles.rand();
        const r3 = this.particles.rand();
        const src = Math.floor(r3 * L.sourceCell.length) % L.sourceCell.length;
        const col = this.disco ? hueShift(0xff3b5c, r3) : theme.additive ? theme.beam[L.sourceColor[src]] : theme.chalk;
        const c = this.cell;
        this.particles.mote(
          this.ox + r1 * L.cols * c, this.oy + r2 * L.rows * c, col,
          (r2 - 0.5) * c * 0.25, -c * (0.08 + 0.12 * r1), c * (0.1 + 0.12 * r3), 3 + 2 * r1,
          theme.additive ? 0.32 : 0.12,
        );
      }
    }

    this.particles.update(dt);
  }

  /** Colour actually arriving at a cell (all directions). */
  private maskAt(s: GameState, B: Beams, cell: number): number {
    const L = s.level;
    const i = L.targetOf[cell];
    if (i >= 0) return B.targetMask[i];
    const j = L.crystalOf[cell];
    return j >= 0 ? B.crystalMask[j] : 0;
  }

  private paintSocket(sk: Socket, mask: number, dt: number, alpha: number): void {
    if (sk.parts.length >= 2) {
      sk.dot.alpha = 0;
      for (let j = 0; j < sk.parts.length; j++) sk.partDots[j].alpha = (mask & sk.parts[j]) === sk.parts[j] ? alpha : 0;
    } else {
      sk.dot.tint = theme.beam[mask];
      sk.dot.alpha = mask ? alpha : 0;
    }
    sk.core.alpha = mask === sk.need ? alpha : 0;
    if (sk.pop > 0) sk.pop = Math.max(0, sk.pop - dt * 2.5);
    if (mask) {
      sk.glow.tint = theme.beam[mask];
      sk.glow.alpha = (0.55 + 0.35 * sk.pop + (this.winT >= 0 ? 0.25 : 0)) * alpha;
      sk.glow.scale.set((this.cell * 1.6 * (1 + 0.25 * sk.pop)) / 64);
    } else if (sk.glow.alpha !== 0) sk.glow.alpha = 0;
  }

  private renderPieces(s: GameState, dt: number): void {
    const L = s.level;
    // Assign views to placed pieces, by item.
    const views = this.pieces;
    let vi = 0;
    for (let it = 0; it < L.items.length; it++) {
      // views of item `it` are contiguous: [start, start + count)
      const start = vi;
      const end = start + L.items[it].count;
      let next = start;
      for (let c = 0; c < L.cells && next < end; c++) {
        if (s.item[c] !== it) continue;
        const v = views[next++];
        const type = L.items[it].cell;
        const o = orientOf(type, s.param[c]);
        if (v.cell !== c) {
          if (c === this.popCell) {
            v.pop = 1;
            this.popCell = -1;
          }
          v.cell = c;
          v.o = o;
          v.rot = v.rotTo = pieceAngle(type, o);
          v.rotT = 1;
        } else if (v.o !== o) {
          // A quarter turn clockwise (back for an undo of a single-sided mirror).
          const back = type === Cell.Mirror1 && ((o - v.o) & 3) === 3;
          v.o = o;
          v.rotFrom = v.rot;
          v.rotTo = v.rotTo + (back ? -Math.PI / 2 : Math.PI / 2);
          v.rotT = 0;
        }
        if (v.rotT < 1) {
          v.rotT = Math.min(1, v.rotT + dt / 0.16);
          v.rot = v.rotFrom + (v.rotTo - v.rotFrom) * easeOutBack(v.rotT);
        }
        v.body.rotation = v.rot;
        if (v.pop > 0) {
          v.pop = Math.max(0, v.pop - dt / 0.32);
          // Dropped from a little height: squash, then settle.
          const t = 1 - v.pop;
          v.root.scale.set(t < 1 ? 1.22 - 0.22 * easeOutBack(t) : 1);
        } else if (v.root.scale.x !== 1) v.root.scale.set(1);
        let ox = 0;
        if (this.shakeCell === c && this.shakeT > 0) ox = Math.sin(this.shakeT * 40) * 4 * this.shakeT;
        v.root.position.set(this.cx(c) + ox, this.cy(c));
        const dragged = this.drag !== null && this.drag.from === c;
        v.root.alpha = dragged ? 0.25 : 1;
        v.lock.alpha = s.locked[c] ? 0.8 : 0;
      }
      for (let k = next; k < end; k++) {
        if (views[k].root.alpha !== 0) views[k].root.alpha = 0;
        views[k].cell = -1;
      }
      vi = end;
    }
    // Pre-placed pieces that turn.
    for (const v of this.turnViews) {
      const c = v.cell;
      const type = L.type[c];
      const o = orientOf(type, s.param[c]);
      if (v.o !== o) {
        const back = type === Cell.Mirror1 && ((o - v.o) & 3) === 3;
        v.o = o;
        v.rotFrom = v.rot;
        v.rotTo = v.rotTo + (back ? -Math.PI / 2 : Math.PI / 2);
        v.rotT = 0;
      }
      if (v.rotT < 1) {
        v.rotT = Math.min(1, v.rotT + dt / 0.16);
        v.rot = v.rotFrom + (v.rotTo - v.rotFrom) * easeOutBack(v.rotT);
      }
      v.body.rotation = v.rot;
      let ox = 0;
      if (this.shakeCell === c && this.shakeT > 0) ox = Math.sin(this.shakeT * 40) * 4 * this.shakeT;
      v.root.position.set(this.cx(c) + ox, this.cy(c));
      v.root.alpha = 1;
      v.lock.alpha = s.locked[c] ? 0.8 : 0;
    }
    if (this.shakeT > 0) this.shakeT = Math.max(0, this.shakeT - dt / 0.3);

    // Dragged piece follows the finger, slightly enlarged.
    for (let it = 0; it < this.dragViews.length; it++) {
      const v = this.dragViews[it];
      const d = this.drag;
      if (d && d.item === it) {
        v.root.alpha = 0.95;
        v.root.position.set(d.x, d.y);
        v.root.scale.set(1.15);
        v.body.rotation = pieceAngle(L.items[it].cell, d.o);
      } else if (v.root.alpha !== 0) v.root.alpha = 0;
    }
  }
}
