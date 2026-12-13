/**
 * Level format (JSON in src/levels) and its compiled, typed-array form.
 *
 * The board is a grid of cells. Light travels from cell centre to cell centre in the four
 * directions. Colours are RGB bit masks (R=1, G=2, B=4), mixed additively (R|B = magenta).
 */

export type XY = [number, number];
export type DirName = 'N' | 'E' | 'S' | 'W';
export type ColorName = 'R' | 'G' | 'B' | 'Y' | 'M' | 'C' | 'W';
/**
 * mirror: double-sided. mirror1: single-sided (the back blocks light). dichroic: a mirror for its
 * colour only (reflects the primaries of its colour, lets the others through). prism: the
 * splitter (a diamond of mirrors: one beam in, two out to the sides). rainbow: the true prism
 * (spreads light: red turns left, green goes on, blue turns right).
 */
export type PieceKind = 'mirror' | 'mirror1' | 'prism' | 'filter' | 'dichroic' | 'rainbow';
/** Mirror orientation: '/' or '\'. */
export type Orient = '/' | '\\';

export interface PieceJSON {
  at: XY;
  kind: PieceKind;
  o?: Orient;
  /** Single-sided mirror: quarter turns clockwise (0-3) from '/' facing up-left. */
  r?: number;
  color?: ColorName;
  /** Pre-placed piece the player may turn (not move): stored turned the wrong way. */
  turn?: boolean;
}

export interface LevelJSON {
  id: number;
  cols: number;
  rows: number;
  walls?: XY[];
  sources: { at: XY; dir: DirName; color: ColorName }[];
  targets: { at: XY; color: ColorName }[];
  crystals?: { at: XY; color: ColorName }[];
  /** Pieces already on the board, locked (those with `turn` can be turned). */
  fixed?: PieceJSON[];
  /** How the turnable pre-placed pieces must end up (same order as they appear in `fixed`). */
  turned?: PieceJSON[];
  /** Bulbs that must stay dark: no light may reach them. */
  darks?: XY[];
  /** Optical fibres: light entering one end leaves the other, in the same direction. */
  portals?: [XY, XY][];
  /** Relays: light reaching the sensor `at` powers the projector `out`, aimed `dir`, which sends that light on. */
  relays?: { at: XY; out: XY; dir: DirName }[];
  /** Pieces the player can place. */
  inventory: { kind: PieceKind; color?: ColorName; n: number }[];
  /** One solution (the generator guarantees it is unique), in beam order. Used by Hint and tests. */
  solution: PieceJSON[];
  /** Tutorial step (1..6): animated hand, no life lost. */
  tutorial?: number;
}

/** Cell contents. */
export enum Cell {
  Empty = 0,
  Wall = 1,
  Source = 2,
  Target = 3,
  Crystal = 4,
  Mirror = 5,
  Prism = 6,
  Filter = 7,
  Mirror1 = 8,
  /** Coloured mirror: param = orientation | colour << 1. */
  Dichroic = 9,
  /** Fibre end: param = the cell of the other end. */
  Portal = 10,
  /** Relay sensor (absorbs): param = relay index. */
  Sensor = 11,
  /** Relay projector (blocks like a source): param = relay index. */
  Relay = 12,
  /** Bulb that must stay dark (absorbs). */
  Dark = 13,
  /** True prism: red turns left, green goes straight, blue turns right. */
  Rainbow = 14,
}

export const N = 0;
export const E = 1;
export const S = 2;
export const W = 3;
export const DIRS: Record<DirName, number> = { N, E, S, W };
export const DX = [0, 1, 0, -1];
export const DY = [-1, 0, 1, 0];

export const COLOR_MASK: Record<ColorName, number> = { R: 1, G: 2, B: 4, Y: 3, M: 5, C: 6, W: 7 };
export const MASK_NAME: readonly (ColorName | '')[] = ['', 'R', 'G', 'Y', 'B', 'M', 'C', 'W'];
export const PRIMARIES = [1, 2, 4] as const;

/** Mirror reflection: REFLECT[o][dir] (o: 0 = '/', 1 = '\'). */
export const REFLECT: readonly (readonly number[])[] = [
  [E, N, W, S], // '/': travelling N -> E, E -> N, S -> W, W -> S
  [W, S, E, N], // '\': N -> W, E -> S, S -> E, W -> N
];

/**
 * Single-sided mirror, r = quarter turns clockwise. r = 0: a '/' whose shiny face looks up-left
 * (towards N and W); r = 1: '\' facing N and E; r = 2: '/' facing S and E; r = 3: '\' facing S and W.
 * MIRROR1[r][dir] = outgoing direction, or -1 when the light hits the back (blocked).
 */
export const MIRROR1: readonly (readonly number[])[] = [0, 1, 2, 3].map((r) => {
  const line = r & 1;
  const front = r >> 1;
  return [N, E, S, W].map((d) => {
    const from = (d + 2) & 3; // side the light comes from
    const sideA = from === N || from === (line ? E : W);
    return sideA === (front === 0) ? REFLECT[line][d] : -1;
  });
});

export const orientIndex = (o: Orient | undefined): number => (o === '\\' ? 1 : 0);
export const orientName = (i: number): Orient => (i === 1 ? '\\' : '/');
export const kindCell = (k: PieceKind): Cell =>
  k === 'mirror' ? Cell.Mirror : k === 'mirror1' ? Cell.Mirror1 : k === 'prism' ? Cell.Prism : k === 'dichroic' ? Cell.Dichroic : k === 'rainbow' ? Cell.Rainbow : Cell.Filter;
export const cellKind = (t: number): PieceKind =>
  t === Cell.Mirror ? 'mirror' : t === Cell.Mirror1 ? 'mirror1' : t === Cell.Prism ? 'prism' : t === Cell.Dichroic ? 'dichroic' : t === Cell.Rainbow ? 'rainbow' : 'filter';
/** Number of orientations of a piece cell type (1 = it does not turn). */
export const orientCount = (t: number): number => (t === Cell.Mirror || t === Cell.Dichroic ? 2 : t === Cell.Mirror1 ? 4 : 1);
export const isPieceCell = (t: number): boolean =>
  t === Cell.Mirror || t === Cell.Mirror1 || t === Cell.Prism || t === Cell.Filter || t === Cell.Dichroic || t === Cell.Rainbow;
/** Pieces that carry a colour (filter, dichroic mirror). */
export const hasColor = (k: PieceKind): boolean => k === 'filter' || k === 'dichroic';
/** Orientation of a piece as stored in Level.param (0 for pieces that do not turn). */
export const pieceOrient = (p: PieceJSON): number =>
  p.kind === 'mirror' || p.kind === 'dichroic' ? orientIndex(p.o) : p.kind === 'mirror1' ? (p.r ?? 0) & 3 : 0;
/** Orientation part of a cell's param. */
export const orientOf = (t: number, param: number): number => (t === Cell.Dichroic ? param & 1 : orientCount(t) > 1 ? param : 0);
/** Colour part of a cell's param (filters, dichroic mirrors). */
export const colorOf = (t: number, param: number): number => (t === Cell.Dichroic ? param >> 1 : t === Cell.Filter ? param : 0);
/** Param of a piece cell from its orientation and colour. */
export const makeParam = (t: number, o: number, color: number): number =>
  t === Cell.Dichroic ? (o & 1) | (color << 1) : t === Cell.Filter ? color : orientCount(t) > 1 ? o : 0;

/** One entry of the inventory: a kind (and, for filters, a colour). */
export interface InvItem {
  kind: PieceKind;
  cell: Cell;
  /** Colour mask for filters and dichroic mirrors, 0 otherwise. */
  color: number;
  count: number;
}

export interface Level {
  json: LevelJSON;
  cols: number;
  rows: number;
  cells: number;
  /** Static contents (walls, sources, targets, crystals, fixed pieces). */
  type: Uint8Array;
  /** Mirror orientation, or colour mask for filters/targets/crystals/sources. */
  param: Uint8Array;
  sourceCell: Int16Array;
  sourceDir: Uint8Array;
  sourceColor: Uint8Array;
  targetCell: Int16Array;
  targetColor: Uint8Array;
  crystalCell: Int16Array;
  crystalColor: Uint8Array;
  /** Index into targetCell / crystalCell for a cell, -1 otherwise. */
  targetOf: Int16Array;
  crystalOf: Int16Array;
  /** Bulbs that must stay dark, and the index of each (-1 elsewhere). */
  darkCell: Int16Array;
  darkOf: Int16Array;
  /** Relays: sensor cell, projector cell and direction. */
  relayCell: Int16Array;
  relayOut: Int16Array;
  relayDir: Uint8Array;
  /** Pre-placed pieces the player may turn. */
  turnCell: Int16Array;
  turnable: Uint8Array;
  items: InvItem[];
  /** Total number of placeable pieces. */
  pieceCount: number;
}

export const cellOf = (L: { cols: number }, [x, y]: XY): number => y * L.cols + x;
export const cellX = (L: { cols: number }, c: number): number => c % L.cols;
export const cellY = (L: { cols: number }, c: number): number => Math.floor(c / L.cols);

/** Neighbour of c in direction d, or -1 off the grid. */
export function neighbour(L: { cols: number; rows: number }, c: number, d: number): number {
  const x = (c % L.cols) + DX[d];
  const y = Math.floor(c / L.cols) + DY[d];
  if (x < 0 || y < 0 || x >= L.cols || y >= L.rows) return -1;
  return y * L.cols + x;
}

export function itemIndex(L: Level, kind: PieceKind, color?: ColorName): number {
  const mask = hasColor(kind) && color ? COLOR_MASK[color] : 0;
  return L.items.findIndex((it) => it.kind === kind && it.color === mask);
}

export function compileLevel(json: LevelJSON): Level {
  const { cols, rows } = json;
  if (cols < 3 || rows < 3 || cols > 8 || rows > 10) throw new Error(`level ${json.id}: bad size`);
  const cells = cols * rows;
  const L: Level = {
    json,
    cols,
    rows,
    cells,
    type: new Uint8Array(cells),
    param: new Uint8Array(cells),
    sourceCell: Int16Array.from(json.sources.map((s) => s.at[1] * cols + s.at[0])),
    sourceDir: Uint8Array.from(json.sources.map((s) => DIRS[s.dir])),
    sourceColor: Uint8Array.from(json.sources.map((s) => COLOR_MASK[s.color])),
    targetCell: Int16Array.from(json.targets.map((t) => t.at[1] * cols + t.at[0])),
    targetColor: Uint8Array.from(json.targets.map((t) => COLOR_MASK[t.color])),
    crystalCell: Int16Array.from((json.crystals ?? []).map((t) => t.at[1] * cols + t.at[0])),
    crystalColor: Uint8Array.from((json.crystals ?? []).map((t) => COLOR_MASK[t.color])),
    targetOf: new Int16Array(cells).fill(-1),
    crystalOf: new Int16Array(cells).fill(-1),
    darkCell: Int16Array.from((json.darks ?? []).map(([x, y]) => y * cols + x)),
    darkOf: new Int16Array(cells).fill(-1),
    relayCell: Int16Array.from((json.relays ?? []).map((r) => r.at[1] * cols + r.at[0])),
    relayOut: Int16Array.from((json.relays ?? []).map((r) => r.out[1] * cols + r.out[0])),
    relayDir: Uint8Array.from((json.relays ?? []).map((r) => DIRS[r.dir])),
    turnCell: Int16Array.from((json.fixed ?? []).filter((p) => p.turn).map((p) => p.at[1] * cols + p.at[0])),
    turnable: new Uint8Array(cells),
    items: [],
    pieceCount: 0,
  };
  const put = (at: XY, t: Cell, p: number, what: string) => {
    const [x, y] = at;
    if (x < 0 || y < 0 || x >= cols || y >= rows) throw new Error(`level ${json.id}: ${what} off grid`);
    const c = y * cols + x;
    if (L.type[c] !== Cell.Empty) throw new Error(`level ${json.id}: ${what} on an occupied cell ${x},${y}`);
    L.type[c] = t;
    L.param[c] = p;
  };
  for (const w of json.walls ?? []) put(w, Cell.Wall, 0, 'wall');
  json.sources.forEach((s, i) => put(s.at, Cell.Source, i, 'source'));
  json.targets.forEach((t, i) => {
    put(t.at, Cell.Target, COLOR_MASK[t.color], 'target');
    L.targetOf[L.targetCell[i]] = i;
  });
  (json.crystals ?? []).forEach((t, i) => {
    put(t.at, Cell.Crystal, COLOR_MASK[t.color], 'crystal');
    L.crystalOf[L.crystalCell[i]] = i;
  });
  (json.darks ?? []).forEach((at, i) => {
    put(at, Cell.Dark, 0, 'dark bulb');
    L.darkOf[L.darkCell[i]] = i;
  });
  (json.portals ?? []).forEach(([a, b]) => {
    put(a, Cell.Portal, b[1] * cols + b[0], 'fibre');
    put(b, Cell.Portal, a[1] * cols + a[0], 'fibre');
  });
  (json.relays ?? []).forEach((r, i) => {
    put(r.at, Cell.Sensor, i, 'relay sensor');
    put(r.out, Cell.Relay, i, 'relay projector');
  });
  for (const p of json.fixed ?? []) {
    put(p.at, kindCell(p.kind), pieceParam(p), 'fixed piece');
    if (p.turn) {
      if (orientCount(kindCell(p.kind)) < 2) throw new Error(`level ${json.id}: a ${p.kind} cannot turn`);
      L.turnable[p.at[1] * cols + p.at[0]] = 1;
    }
  }
  for (const it of json.inventory) {
    if (it.n <= 0) continue;
    const color = hasColor(it.kind) ? COLOR_MASK[it.color ?? 'W'] : 0;
    const existing = L.items.find((x) => x.kind === it.kind && x.color === color);
    if (existing) existing.count += it.n;
    else L.items.push({ kind: it.kind, cell: kindCell(it.kind), color, count: it.n });
    L.pieceCount += it.n;
  }
  return L;
}

export function pieceParam(p: PieceJSON): number {
  return makeParam(kindCell(p.kind), pieceOrient(p), hasColor(p.kind) ? COLOR_MASK[p.color ?? 'W'] : 0);
}

/** A piece as JSON from a cell's type and param. */
export function describePiece(L: { cols: number }, c: number, t: number, prm: number): PieceJSON {
  const at: XY = [c % L.cols, Math.floor(c / L.cols)];
  const kind = cellKind(t);
  const p: PieceJSON = { at, kind };
  if (kind === 'mirror' || kind === 'dichroic') p.o = orientName(orientOf(t, prm));
  if (kind === 'mirror1') p.r = prm;
  if (hasColor(kind)) p.color = MASK_NAME[colorOf(t, prm)] as ColorName;
  return p;
}
