/**
 * Level format (JSON in src/levels) and its compiled, typed-array form.
 *
 * The board is a grid of cells. Light travels from cell centre to cell centre in the four
 * directions. Colours are RGB bit masks (R=1, G=2, B=4), mixed additively (R|B = magenta).
 */

export type XY = [number, number];
export type DirName = 'N' | 'E' | 'S' | 'W';
export type ColorName = 'R' | 'G' | 'B' | 'Y' | 'M' | 'C' | 'W';
/** mirror: double-sided. mirror1: single-sided (the back blocks light). */
export type PieceKind = 'mirror' | 'mirror1' | 'prism' | 'filter';
/** Mirror orientation: '/' or '\'. */
export type Orient = '/' | '\\';

export interface PieceJSON {
  at: XY;
  kind: PieceKind;
  o?: Orient;
  /** Single-sided mirror: quarter turns clockwise (0-3) from '/' facing up-left. */
  r?: number;
  color?: ColorName;
}

export interface LevelJSON {
  id: number;
  cols: number;
  rows: number;
  walls?: XY[];
  sources: { at: XY; dir: DirName; color: ColorName }[];
  targets: { at: XY; color: ColorName }[];
  crystals?: { at: XY; color: ColorName }[];
  /** Pieces already on the board, locked. */
  fixed?: PieceJSON[];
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
  k === 'mirror' ? Cell.Mirror : k === 'mirror1' ? Cell.Mirror1 : k === 'prism' ? Cell.Prism : Cell.Filter;
/** Number of orientations of a piece cell type (1 = it does not turn). */
export const orientCount = (t: number): number => (t === Cell.Mirror ? 2 : t === Cell.Mirror1 ? 4 : 1);
export const isPieceCell = (t: number): boolean => t === Cell.Mirror || t === Cell.Mirror1 || t === Cell.Prism || t === Cell.Filter;
/** Orientation of a piece as stored in Level.param (0 for pieces that do not turn). */
export const pieceOrient = (p: PieceJSON): number => (p.kind === 'mirror' ? orientIndex(p.o) : p.kind === 'mirror1' ? (p.r ?? 0) & 3 : 0);

/** One entry of the inventory: a kind (and, for filters, a colour). */
export interface InvItem {
  kind: PieceKind;
  cell: Cell;
  /** Colour mask for filters, 0 otherwise. */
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
  const mask = kind === 'filter' && color ? COLOR_MASK[color] : 0;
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
  for (const p of json.fixed ?? []) put(p.at, kindCell(p.kind), pieceParam(p), 'fixed piece');
  for (const it of json.inventory) {
    if (it.n <= 0) continue;
    const color = it.kind === 'filter' ? COLOR_MASK[it.color ?? 'W'] : 0;
    const existing = L.items.find((x) => x.kind === it.kind && x.color === color);
    if (existing) existing.count += it.n;
    else L.items.push({ kind: it.kind, cell: kindCell(it.kind), color, count: it.n });
    L.pieceCount += it.n;
  }
  return L;
}

export function pieceParam(p: PieceJSON): number {
  if (p.kind === 'mirror' || p.kind === 'mirror1') return pieceOrient(p);
  if (p.kind === 'filter') return COLOR_MASK[p.color ?? 'W'];
  return 0;
}
