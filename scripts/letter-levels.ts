/**
 * The ECLIPSE levels: seven levels whose solved light draws a letter on the board.
 *
 * Each level is drawn by hand (grid + legend). `buildLetter` checks that the stored solution wins
 * and that the lit cells are exactly the letter, that every beam ends in a bulb (none runs into a
 * wall or off the board), then adds walls (or, from chapter 12, night bulbs) outside the letter
 * until the solution is the only one and needs every piece.
 */
import { compileLevel, type LevelJSON, type PieceJSON, type ColorName, type DirName, type PieceKind, type XY } from '../src/engine/level';
import { createBeams, propagate, evaluate, Outcome } from '../src/engine/beams';
import { solve } from './solver-native';
import { pieceKey } from '../src/engine/solver';
import { looseEnd } from './level-gen';

/** 5 x 7 letters, drawn only with straight lines and right angles (beams cannot go diagonally). */
export const LETTER_GLYPHS: Record<string, string[]> = {
  E: ['#####', '#....', '#....', '####.', '#....', '#....', '#####'],
  C: ['#####', '#....', '#....', '#....', '#....', '#....', '#####'],
  L: ['#....', '#....', '#....', '#....', '#....', '#....', '#####'],
  I: ['#####', '..#..', '..#..', '..#..', '..#..', '..#..', '#####'],
  P: ['#####', '#...#', '#...#', '#####', '#....', '#....', '#....'],
  S: ['#####', '#....', '#....', '#####', '....#', '....#', '#####'],
};

type Obj =
  | { src: ColorName; dir: DirName }
  | { tgt: ColorName }
  | { ring: ColorName }
  | { wall: true }
  | { dark: true }
  | { piece: PieceKind; o?: '/' | '\\'; r?: number; color?: ColorName; fixed?: boolean; turn?: boolean };

export interface LetterSpec {
  id: number;
  letter: keyof typeof LETTER_GLYPHS;
  /** Top-left corner of the 5 x 7 letter on the board. */
  at: XY;
  /** The board, one string per row; '.' is empty, other characters are looked up in `legend`. */
  grid: string[];
  legend: Record<string, Obj>;
  /** Fill-ins for uniqueness: walls (default) or night bulbs. */
  blocker?: 'wall' | 'dark';
}

/** Cells lit by the light of a level with these pieces placed. */
function litCells(json: LevelJSON, pieces: PieceJSON[]): { lit: Set<string>; win: boolean } {
  const L = compileLevel({ ...json, fixed: [...(json.fixed ?? []), ...pieces], turned: [], inventory: [] });
  const B = createBeams(L);
  propagate(L, L.type, L.param, B);
  const lit = new Set<string>();
  for (let c = 0; c < L.cells; c++) {
    let on = false;
    for (let d = 0; d < 4; d++) if (B.out[c * 4 + d]) on = true;
    if (on) lit.add(`${c % L.cols},${Math.floor(c / L.cols)}`);
  }
  json.targets.forEach((t, i) => B.targetMask[i] && lit.add(`${t.at[0]},${t.at[1]}`));
  (json.darks ?? []).forEach((t, i) => B.darkMask[i] && lit.add(`${t[0]},${t[1]}`));
  return { lit, win: evaluate(L, B) === Outcome.Win };
}

export function letterCells(spec: LetterSpec): Set<string> {
  const s = new Set<string>();
  LETTER_GLYPHS[spec.letter].forEach((row, y) =>
    [...row].forEach((ch, x) => ch === '#' && s.add(`${spec.at[0] + x},${spec.at[1] + y}`)),
  );
  return s;
}

export function buildLetter(spec: LetterSpec, log = false): LevelJSON {
  const rows = spec.grid.length;
  const cols = spec.grid[0].length;
  const json: LevelJSON = { id: spec.id, cols, rows, walls: [], sources: [], targets: [], crystals: [], inventory: [], solution: [] };
  const fixed: PieceJSON[] = [];
  const solution: PieceJSON[] = [];
  const turned: PieceJSON[] = [];
  const darks: XY[] = [];
  spec.grid.forEach((row, y) =>
    [...row].forEach((ch, x) => {
      if (ch === '.') return;
      const o = spec.legend[ch];
      if (!o) throw new Error(`level ${spec.id}: '${ch}' not in legend`);
      const at: XY = [x, y];
      if ('src' in o) json.sources.push({ at, dir: o.dir, color: o.src });
      else if ('tgt' in o) json.targets.push({ at, color: o.tgt });
      else if ('ring' in o) json.crystals!.push({ at, color: o.ring });
      else if ('wall' in o) json.walls!.push(at);
      else if ('dark' in o) darks.push(at);
      else {
        const p: PieceJSON = { at, kind: o.piece, ...(o.o ? { o: o.o } : {}), ...(o.r !== undefined ? { r: o.r } : {}), ...(o.color ? { color: o.color } : {}) };
        if (o.turn) {
          // Stored a quarter turn off; the player turns it back.
          turned.push(p);
          const off: PieceJSON = { ...p, turn: true };
          if (p.o) off.o = p.o === '/' ? '\\' : '/';
          if (p.r !== undefined) off.r = (p.r + 1) & 3;
          fixed.push(off);
        } else if (o.fixed) fixed.push(p);
        else solution.push(p);
      }
    }),
  );
  if (darks.length) json.darks = darks;
  if (fixed.length) json.fixed = fixed;
  if (turned.length) json.turned = turned;
  const inv = new Map<string, { kind: PieceKind; color?: ColorName; n: number }>();
  for (const p of solution) {
    const k = p.kind + (p.color ?? '');
    const e = inv.get(k) ?? { kind: p.kind, ...(p.color ? { color: p.color } : {}), n: 0 };
    e.n++;
    inv.set(k, e);
  }
  json.inventory = [...inv.values()];
  json.solution = solution;

  const want = letterCells(spec);
  const check = () => {
    const { lit, win } = litCells({ ...json, fixed: (json.fixed ?? []).filter((p) => !p.turn) }, [...solution, ...turned]);
    if (!win) throw new Error(`level ${spec.id}: the drawn solution does not win`);
    const extra = [...lit].filter((c) => !want.has(c));
    const missing = [...want].filter((c) => !lit.has(c));
    if (extra.length || missing.length) throw new Error(`level ${spec.id}: lit cells differ from ${spec.letter}: extra ${extra} missing ${missing}`);
    const fixedNow = (json.fixed ?? []).filter((p) => !p.turn);
    if (looseEnd(compileLevel({ ...json, fixed: [...fixedNow, ...solution, ...turned], turned: [], inventory: [] })))
      throw new Error(`level ${spec.id}: a beam runs into a wall or off the board`);
  };
  check();

  // Uniqueness: block the other solutions one cell at a time, outside the letter.
  const taken = new Set<string>([...want]);
  const mark = (at: XY) => taken.add(`${at[0]},${at[1]}`);
  json.walls!.forEach(mark);
  json.sources.forEach((s) => mark(s.at));
  json.targets.forEach((s) => mark(s.at));
  json.crystals!.forEach((s) => mark(s.at));
  darks.forEach(mark);
  (json.fixed ?? []).forEach((p) => mark(p.at));
  const key = new Set([...solution, ...turned].map(pieceKey));
  for (let round = 0; round < 60; round++) {
    const res = solve(compileLevel(json), { maxNodes: 20_000_000, maxSolutions: 4 });
    if (!res.exhausted) throw new Error(`level ${spec.id}: search not exhausted`);
    const others = res.solutions.filter((s) => s.length !== key.size || !s.every((p) => key.has(pieceKey(p))));
    if (!others.length && res.solutions.length === 1) {
      json.solution = res.solutions[0].filter((p) => !(json.fixed ?? []).some((f) => f.turn && f.at[0] === p.at[0] && f.at[1] === p.at[1]));
      if (log) console.log(`level ${spec.id} (${spec.letter}): unique after ${round} blocker(s)`);
      return json;
    }
    if (!others.length) throw new Error(`level ${spec.id}: solution not found by the solver`);
    // Prefer a cell where the other solution puts a piece; else any cell its light crosses.
    const alt = others[0];
    const cand = alt.map((p) => p.at).filter((at) => !taken.has(`${at[0]},${at[1]}`));
    let pick: XY | undefined = cand[0];
    if (!pick) {
      const { lit } = litCells({ ...json, fixed: (json.fixed ?? []).filter((p) => !p.turn) }, alt);
      const free = [...lit].filter((c) => !taken.has(c));
      if (free.length) pick = free[0].split(',').map(Number) as XY;
    }
    if (!pick) throw new Error(`level ${spec.id}: cannot block ${JSON.stringify(alt)}`);
    if (spec.blocker === 'dark') (json.darks ??= []).push(pick);
    else json.walls!.push(pick);
    mark(pick);
    check();
  }
  throw new Error(`level ${spec.id}: still not unique`);
}

/** The letters of ECLIPSE, by level id: not in the order of the word (the notebook gives it). */
export const LETTER_SPECS: LetterSpec[] = [
  {
    id: 28, letter: 'S', at: [1, 0],
    grid: [
      '.myfwA',
      '.y....',
      '.g....',
      '.nz..k',
      '.....z',
      '......',
      '.T...l',
      '......',
    ],
    legend: {
      'A': { src: 'W', dir: 'W' },
      'm': { piece: 'mirror', o: '/' },
      'n': { piece: 'mirror', o: '\\' },
      'k': { piece: 'mirror', o: '\\' },
      'l': { piece: 'mirror', o: '/' },
      'w': { ring: 'W' },
      'y': { ring: 'Y' },
      'z': { ring: 'G' },
      'f': { piece: 'filter', color: 'Y' },
      'g': { piece: 'filter', color: 'G' },
      'T': { tgt: 'G' },
    },
  },
  {
    id: 57, letter: 'I', at: [1, 1],
    grid: [
      '.......',
      '.TfsgU.',
      '...o...',
      '.......',
      '...A...',
      '...B...',
      '...o...',
      '.VhtoX.',
      '.......',
      '.......',
    ],
    legend: {
      'A': { src: 'W', dir: 'N' },
      'B': { src: 'W', dir: 'S' },
      's': { piece: 'prism' },
      't': { piece: 'prism' },
      'o': { ring: 'W' },
      'f': { piece: 'filter', color: 'R' },
      'g': { piece: 'filter', color: 'Y' },
      'h': { piece: 'filter', color: 'B' },
      'T': { tgt: 'R' },
      'U': { tgt: 'Y' },
      'V': { tgt: 'B' },
      'X': { tgt: 'W' },
    },
  },
  {
    id: 76, letter: 'E', at: [1, 1], blocker: 'dark',
    grid: [
      '.......',
      '.mx..T.',
      '.f.....',
      '.w..d..',
      '.sw.A..',
      '.w.....',
      '.g...d.',
      '.nz..U.',
      '.......',
      '.......',
    ],
    legend: {
      'A': { src: 'W', dir: 'W' },
      'm': { piece: 'mirror', o: '/' },
      'n': { piece: 'mirror', o: '\\' },
      's': { piece: 'prism' },
      'w': { ring: 'W' },
      'x': { ring: 'R' },
      'f': { piece: 'filter', color: 'R' },
      'g': { piece: 'filter', color: 'B' },
      'T': { tgt: 'R' },
      'U': { tgt: 'B' },
      'd': { dark: true },
      'z': { ring: 'B' },
    },
  },
  {
    id: 87, letter: 'L', at: [1, 1], blocker: 'dark',
    grid: [
      '.......',
      '.T.....',
      '.x...d.',
      '.r..d..',
      '.y.....',
      '...d...',
      '.y.....',
      '.mgw.A.',
      '.......',
      '.......',
    ],
    legend: {
      'A': { src: 'W', dir: 'W' },
      'm': { piece: 'mirror', o: '\\' },
      'x': { ring: 'R' },
      'y': { ring: 'Y' },
      'w': { ring: 'W' },
      'r': { piece: 'filter', color: 'R' },
      'g': { piece: 'filter', color: 'Y' },
      'T': { tgt: 'R' },
      'd': { dark: true },
    },
  },
  {
    id: 135, letter: 'C', at: [1, 1], blocker: 'dark',
    grid: [
      '.......',
      '.nfw.A.',
      '.x.....',
      '.....d.',
      '.T.d...',
      '.......',
      '.y.d.d.',
      '.m...B.',
      '.......',
      '.......',
    ],
    legend: {
      'A': { src: 'W', dir: 'W' },
      'B': { src: 'B', dir: 'W' },
      'n': { piece: 'mirror', o: '/' },
      'm': { piece: 'mirror', o: '\\' },
      'f': { piece: 'filter', color: 'R' },
      'w': { ring: 'W' },
      'x': { ring: 'R' },
      'y': { ring: 'B' },
      'T': { tgt: 'M' },
      'd': { dark: true },
    },
  },
  {
    id: 141, letter: 'E', at: [1, 1], blocker: 'dark',
    grid: [
      '.......',
      '.mx..T.',
      '.f.d...',
      '.w.....',
      '.sw.A..',
      '.w.....',
      '.g.d...',
      '.ny..U.',
      '.......',
      '.......',
    ],
    legend: {
      'A': { src: 'W', dir: 'W' },
      'm': { piece: 'mirror', o: '/' },
      'n': { piece: 'mirror', o: '\\' },
      's': { piece: 'prism' },
      'w': { ring: 'W' },
      'x': { ring: 'Y' },
      'y': { ring: 'M' },
      'f': { piece: 'filter', color: 'Y' },
      'g': { piece: 'filter', color: 'M' },
      'T': { tgt: 'Y' },
      'U': { tgt: 'M' },
      'd': { dark: true },
    },
  },
  {
    id: 166, letter: 'P', at: [1, 1], blocker: 'dark',
    grid: [
      '.......',
      '.myhzk.',
      '...d...',
      '.......',
      '.yv.zn.',
      '.f.....',
      '.w.d...',
      '.A.....',
      '.......',
      '.......',
    ],
    legend: {
      'A': { src: 'W', dir: 'N' },
      'm': { piece: 'mirror', o: '/' },
      'k': { piece: 'mirror', o: '\\' },
      'n': { piece: 'mirror', o: '/' },
      'w': { ring: 'W' },
      'y': { ring: 'Y' },
      'z': { ring: 'G' },
      'f': { piece: 'filter', color: 'Y' },
      'h': { piece: 'filter', color: 'G' },
      'v': { tgt: 'G' },
      'd': { dark: true },
    },
  },
];
