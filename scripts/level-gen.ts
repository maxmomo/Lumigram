/**
 * Procedural level generator.
 *
 * 1. Sources on the border, pointing inward; a few walls.
 * 2. The solution pieces are placed one by one on cells the light reaches.
 * 3. Targets go where the light arrives: mixing points first, then beam ends.
 *    Each one asks for exactly the colour it receives.
 * 4. The solver looks for other solutions. Each alternative is ruled out by a crystal
 *    (on a cell the intended solution lights differently) or a wall (on a cell only the
 *    alternative uses).
 * 5. The level is kept if the solution is unique and needs every piece of the inventory.
 */
import {
  compileLevel, cellOf, neighbour, Cell, COLOR_MASK, MASK_NAME, MIRROR1, DX, DY,
  type LevelJSON, type PieceJSON, type ColorName, type XY, type DirName, type Level,
} from '../src/engine/level';
import { createBeams, propagate, UNREACHED, type Beams } from '../src/engine/beams';
import { pieceKey } from '../src/engine/solver';
import { solve } from './solver-native';

export interface Spec {
  id: number;
  /** Random stream of the level (default: id). Lets a level keep its layout when levels are reordered. */
  key?: number;
  cols: number;
  rows: number;
  sources: ColorName[];
  mirrors?: number;
  /** Single-sided mirrors. */
  mirrors1?: number;
  prisms?: number;
  filters?: ColorName[];
  /** True prisms (spread light into its primaries). */
  rainbows?: number;
  /** Dichroic mirrors (their colours). */
  dichroics?: ColorName[];
  /** Optical fibres (pairs), set on the way of the light while the solution is built. */
  portals?: number;
  /** Relays (sensor + projector), same. */
  relays?: number;
  /** More bulbs allowed at loose beam ends than the two by default (busy boards). */
  extraTargets?: number;
  /** Bulbs that must stay dark, where the light would spill if a piece were missing. */
  darks?: number;
  /** Rule out alternatives with dark bulbs as well as walls and gates. */
  refineDarks?: boolean;
  /** How many pre-placed pieces turn (taken among the `fixed` ones: mirrors first). */
  turn?: number;
  targets: number;
  /** Fewest targets accepted (default: targets, or targets - 1 with prisms). */
  minTargets?: number;
  /** At least one target must receive a mix of primaries. */
  mix?: boolean;
  crystals?: number;
  walls?: number;
  /** How many solution pieces are pre-placed on the board (prisms first, then filters, then mirrors). */
  fixed?: number;
  /** Max extra crystals/walls added to make the solution unique. */
  maxRefine?: number;
  seeds?: number;
  /** Solver budget. */
  maxNodes?: number;
}

const DIR_NAMES: DirName[] = ['N', 'E', 'S', 'W'];

function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const popcount = (m: number) => (m & 1) + ((m >> 1) & 1) + ((m >> 2) & 1);

/** Board with the given pieces placed (as fixed pieces): the level the solution produces. */
function withPieces(json: LevelJSON, pieces: PieceJSON[]): Level {
  return compileLevel({ ...json, fixed: [...(json.fixed ?? []), ...pieces], inventory: [] });
}

function beamsOf(L: Level): Beams {
  const B = createBeams(L);
  propagate(L, L.type, L.param, B);
  return B;
}

/** Union of the primaries entering each cell, and the earliest arrival. */
function incoming(L: Level, B: Beams): { mask: Uint8Array; time: Uint16Array; dirs: Uint8Array } {
  const mask = new Uint8Array(L.cells);
  const dirs = new Uint8Array(L.cells);
  const time = new Uint16Array(L.cells).fill(UNREACHED);
  for (let e = 0; e < L.cells * 4; e++) {
    const m = B.out[e];
    if (!m) continue;
    const c = e >> 2;
    const d = e & 3;
    const nc = neighbour(L, c, d);
    if (nc < 0) continue;
    mask[nc] |= m;
    dirs[nc] |= 1 << d;
    for (let p = 0; p < 3; p++) {
      const t = B.time[p * L.cells * 4 + e];
      if (t !== UNREACHED && t + 1 < time[nc]) time[nc] = t + 1;
    }
  }
  return { mask, time, dirs };
}

/** Cells from which light leaves the board or hits a wall/source (the end of a beam). */
function beamEnds(L: Level, B: Beams): Set<number> {
  const ends = new Set<number>();
  for (let e = 0; e < L.cells * 4; e++) {
    if (!B.out[e]) continue;
    const c = e >> 2;
    const nc = neighbour(L, c, e & 3);
    if (nc < 0 || L.type[nc] === Cell.Wall || L.type[nc] === Cell.Source || L.type[nc] === Cell.Relay) ends.add(c);
  }
  return ends;
}

/** True when some light of the solution leaves the board or stops against a wall or a projector. */
export function looseEnd(L: Level): boolean {
  const B = beamsOf(L);
  for (let e = 0; e < L.cells * 4; e++) {
    if (!B.out[e]) continue;
    const nc = neighbour(L, e >> 2, e & 3);
    if (nc < 0) return true;
    const t = L.type[nc];
    if (t === Cell.Wall || t === Cell.Source || t === Cell.Relay) return true;
  }
  return false;
}

/** True when a bulb gets a beam it does not need: the others already make its colour. */
export function extraBeam(L: Level): boolean {
  const B = beamsOf(L);
  for (let ti = 0; ti < L.targetCell.length; ti++) {
    const tc = L.targetCell[ti];
    const ins: number[] = [];
    for (let d = 0; d < 4; d++) {
      const from = neighbour(L, tc, (d + 2) & 3);
      if (from >= 0 && B.out[from * 4 + d]) ins.push(B.out[from * 4 + d]);
    }
    if (ins.length < 2) continue;
    const want = L.targetColor[ti];
    for (let i = 0; i < ins.length; i++) {
      const others = ins.reduce((acc, m, j) => (j === i ? acc : acc | m), 0);
      if ((others & want) === want) return true;
    }
  }
  return false;
}

/** Why candidates were rejected (for tuning the specs). */
export const failStats = new Map<string, number>();
const fail = (why: string): null => {
  failStats.set(why, (failStats.get(why) ?? 0) + 1);
  return null;
};

export interface Generated {
  json: LevelJSON;
  nodes: number;
  refine: number;
  /** Layout quality (see layout()). */
  quality: number;
}

/**
 * Layout quality of a level, with its solution in place. Rejects boards with dead space (two
 * rows, or two columns, that no light crosses and nothing occupies) and scores how much of the
 * board the light covers, minus cramped spots: targets / crystals side by side, solution pieces
 * side by side, a target right in front of a source.
 */
export function layout(json: LevelJSON): number | null {
  const L = withPieces(json, json.solution);
  const B = beamsOf(L);
  const inc = incoming(L, B);
  const active = (c: number) => inc.mask[c] !== 0 || L.type[c] !== Cell.Empty;
  let deadRows = 0;
  let run = 0;
  let maxRun = 0;
  for (let y = 0; y < L.rows; y++) {
    let any = false;
    for (let x = 0; x < L.cols; x++) if (active(y * L.cols + x)) any = true;
    if (!any) deadRows++;
    run = any ? 0 : run + 1;
    maxRun = Math.max(maxRun, run);
  }
  let deadCols = 0;
  for (let x = 0; x < L.cols; x++) {
    let any = false;
    for (let y = 0; y < L.rows; y++) if (active(y * L.cols + x)) any = true;
    if (!any) deadCols++;
  }
  if (maxRun >= 2 || deadRows >= 2 || deadCols >= 2) return null;
  let lit = 0;
  for (let c = 0; c < L.cells; c++) if (inc.mask[c]) lit++;
  let penalty = (deadRows + deadCols) * 0.5;
  const goals = [...json.targets.map((t) => t.at), ...(json.crystals ?? []).map((t) => t.at)];
  const pieces = [...json.solution, ...(json.fixed ?? [])].map((p) => p.at);
  const near = (a: XY, b: XY) => Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1]) === 1;
  for (let i = 0; i < goals.length; i++) for (let j = i + 1; j < goals.length; j++) if (near(goals[i], goals[j])) penalty += 0.4;
  for (let i = 0; i < pieces.length; i++) for (let j = i + 1; j < pieces.length; j++) if (near(pieces[i], pieces[j])) penalty += 0.3;
  for (const s of json.sources) {
    const d = DIR_NAMES.indexOf(s.dir);
    const front: XY = [s.at[0] + DX[d], s.at[1] + DY[d]];
    if (goals.some((g) => g[0] === front[0] && g[1] === front[1])) penalty += 1;
  }
  return (lit / L.cells) * 3 - penalty;
}

export function generate(spec: Spec, seed: number): Generated | null {
  // Projectors are primary or white, like real light sources: mixed colours are made on the board.
  if (spec.sources.some((c) => !['R', 'G', 'B', 'W'].includes(c))) throw new Error(`level ${spec.id}: projectors must be R, G, B or W`);
  const R = rng(seed * 7919 + (spec.key ?? spec.id) * 104729);
  const pick = <T>(a: readonly T[]): T => a[Math.floor(R() * a.length)];
  const { cols, rows } = spec;
  const json: LevelJSON = { id: spec.id, cols, rows, walls: [], sources: [], targets: [], crystals: [], inventory: [], solution: [] };
  const used = new Set<number>();
  const key = ([x, y]: XY) => y * cols + x;

  // ---- sources: on the border, pointing inward (not from corners)
  for (const color of spec.sources) {
    for (let tries = 0; tries < 50; tries++) {
      const side = Math.floor(R() * 4);
      const at: XY =
        side === 0 ? [1 + Math.floor(R() * (cols - 2)), 0]
        : side === 1 ? [cols - 1, 1 + Math.floor(R() * (rows - 2))]
        : side === 2 ? [1 + Math.floor(R() * (cols - 2)), rows - 1]
        : [0, 1 + Math.floor(R() * (rows - 2))];
      const dir = DIR_NAMES[(side + 2) % 4];
      if (used.has(key(at))) continue;
      // Not facing another source's cell directly.
      used.add(key(at));
      json.sources.push({ at, dir, color });
      break;
    }
  }
  if (json.sources.length !== spec.sources.length) return fail('sources');

  // ---- walls: inside, away from sources' first cells
  const firstCells = new Set(json.sources.map((s) => key([s.at[0] + DX[DIR_NAMES.indexOf(s.dir)], s.at[1] + DY[DIR_NAMES.indexOf(s.dir)]])));
  for (let i = 0; i < (spec.walls ?? 0); i++) {
    for (let tries = 0; tries < 50; tries++) {
      const at: XY = [Math.floor(R() * cols), Math.floor(R() * rows)];
      if (used.has(key(at)) || firstCells.has(key(at))) continue;
      used.add(key(at));
      json.walls!.push(at);
      break;
    }
  }

  // ---- solution pieces, in a random order
  const kinds: PieceJSON[] = [];
  for (let i = 0; i < (spec.mirrors ?? 0); i++) kinds.push({ at: [0, 0], kind: 'mirror' });
  for (let i = 0; i < (spec.mirrors1 ?? 0); i++) kinds.push({ at: [0, 0], kind: 'mirror1' });
  for (let i = 0; i < (spec.prisms ?? 0); i++) kinds.push({ at: [0, 0], kind: 'prism' });
  for (const c of spec.filters ?? []) kinds.push({ at: [0, 0], kind: 'filter', color: c });
  for (const c of spec.dichroics ?? []) kinds.push({ at: [0, 0], kind: 'dichroic', color: c });
  for (let i = 0; i < (spec.rainbows ?? 0); i++) kinds.push({ at: [0, 0], kind: 'rainbow' });
  for (let i = kinds.length - 1; i > 0; i--) {
    const j = Math.floor(R() * (i + 1));
    [kinds[i], kinds[j]] = [kinds[j], kinds[i]];
  }
  // Filters and dichroic mirrors need a mixed beam to act on, single-sided mirrors a crossing:
  // place them late.
  const lateRank = (k: PieceJSON) => (k.kind === 'filter' || k.kind === 'dichroic' ? 2 : k.kind === 'mirror1' ? 1 : 0);
  kinds.sort((a, b) => lateRank(a) - lateRank(b));
  // Fibres and relays go in on the way, after a random number of pieces (never first: the
  // light has to reach them through the player's pieces at least once).
  const devices: ('portal' | 'relay')[] = [];
  for (let i = 0; i < (spec.portals ?? 0); i++) devices.push('portal');
  for (let i = 0; i < (spec.relays ?? 0); i++) devices.push('relay');
  const deviceAt = devices.map(() => 1 + Math.floor(R() * Math.max(1, kinds.length - 1)));
  json.portals = [];
  json.relays = [];
  /** Cells lit at some point while the solution was built (dark bulbs go where light used to be). */
  const everLit = new Set<number>();
  /**
   * A single-sided mirror must reflect one beam and stop another with its back: otherwise a
   * double-sided mirror would do the same and the solution would not be unique.
   */
  const needBack = (spec.mirrors ?? 0) > 0; // only then could a double-sided mirror stand in
  const backUsed = (r: number, dirs: number): boolean => {
    if (!needBack) return true;
    let face = false;
    let back = false;
    for (let d = 0; d < 4; d++) {
      if (!((dirs >> d) & 1)) continue;
      if (MIRROR1[r][d] < 0) back = true;
      else face = true;
    }
    return face && back;
  };

  const solution: PieceJSON[] = [];
  /** Per source reaching no target: the cells where a gate would give it a purpose. */
  const gateOnly: number[][] = [];
  /**
   * Can a target go on cell c without stealing light from the earlier targets or leaving a
   * piece of `pieces` in the dark?
   */
  const targetFits = (c: number, pieces: PieceJSON[], before: Beams): boolean => {
    const t = { ...json, targets: [...json.targets, { at: [c % cols, Math.floor(c / cols)] as XY, color: 'W' as ColorName }] };
    const Lt = withPieces(t, pieces);
    const Bt = beamsOf(Lt);
    for (let j = 0; j < json.targets.length; j++) if (Bt.targetMask[j] !== before.targetMask[j]) return false;
    const inc = incoming(Lt, Bt);
    return pieces.every((p) => inc.mask[cellOf(Lt, p.at)] !== 0);
  };
  /** Cells where two beams of different colours cross and a mixed target would fit. */
  const mixSpots = (L: Level, B: Beams, pieces: PieceJSON[]): number[] => {
    const inc = incoming(L, B);
    const out: number[] = [];
    for (let c = 0; c < L.cells; c++) {
      if (L.type[c] !== Cell.Empty || used.has(c) || inc.time[c] < 2) continue;
      if (popcount(inc.mask[c]) < 2 || popcount(inc.dirs[c]) < 2) continue;
      if (targetFits(c, pieces, B)) out.push(c);
    }
    return out;
  };
  /** Cells where a piece of kind k could go, given the light `inc`. */
  const spotOk = (L: Level, inc: ReturnType<typeof incoming>, c: number, k: PieceJSON): boolean => {
    if (L.type[c] !== Cell.Empty || !inc.mask[c] || used.has(c)) return false;
    if (inc.time[c] < 2) return false; // not right in front of a source
    if (k.kind === 'mirror1' && needBack) return popcount(inc.dirs[c]) >= 2; // needs a beam for each face
    if (k.kind === 'mirror1') return popcount(inc.dirs[c]) === 1;
    if (popcount(inc.dirs[c]) > 1 && k.kind !== 'filter') return false; // keep crossings readable
    if (k.kind === 'filter' || k.kind === 'dichroic') {
      const f = COLOR_MASK[k.color!];
      if (!(inc.mask[c] & f) || !(inc.mask[c] & ~f)) return false; // must actually split the light
    }
    if (k.kind === 'rainbow' && popcount(inc.mask[c]) < 2) return false; // must spread a mix
    return true;
  };
  /** Free cells straight ahead of c in direction d (up to 3). */
  const runFrom = (L: Level, c: number, d: number): number => {
    let x = c;
    let len = 0;
    while ((x = neighbour(L, x, d)) >= 0 && L.type[x] === Cell.Empty && !used.has(x) && len < 3) len++;
    return len;
  };
  /**
   * Put a fibre or a relay on the light's way: its entry (or sensor) on a lit cell, its exit (or
   * projector) on a dark cell from which the light has room to go on.
   */
  const placeDevice = (kind: 'portal' | 'relay'): boolean => {
    const L = withPieces(json, solution);
    const inc = incoming(L, beamsOf(L));
    let bestScore = -Infinity;
    let best: (() => void) | null = null;
    for (let a = 0; a < L.cells; a++) {
      if (L.type[a] !== Cell.Empty || used.has(a) || !inc.mask[a] || inc.time[a] < 2 || popcount(inc.dirs[a]) !== 1) continue;
      const din = Math.log2(inc.dirs[a]) | 0;
      for (let b = 0; b < L.cells; b++) {
        if (b === a || L.type[b] !== Cell.Empty || used.has(b) || inc.mask[b]) continue;
        const dist = Math.abs((a % cols) - (b % cols)) + Math.abs(Math.floor(a / cols) - Math.floor(b / cols));
        if (dist < 3) continue;
        const dirs = kind === 'portal' ? [din] : [0, 1, 2, 3].filter((d) => d !== din);
        for (const d of dirs) {
          if (runFrom(L, b, d) < 2) continue;
          const score = R() * 3 + Math.min(dist, 6) * 0.3;
          if (score <= bestScore) continue;
          bestScore = score;
          const A: XY = [a % cols, Math.floor(a / cols)];
          const Bx: XY = [b % cols, Math.floor(b / cols)];
          best = () => {
            if (kind === 'portal') json.portals!.push([A, Bx]);
            else json.relays!.push({ at: A, out: Bx, dir: DIR_NAMES[d] });
            used.add(a);
            used.add(b);
          };
        }
      }
    }
    if (!best) return false;
    best();
    return true;
  };
  for (let ki = 0; ki < kinds.length; ki++) {
    for (let di = 0; di < devices.length; di++) {
      if (deviceAt[di] === ki && !placeDevice(devices[di])) return fail(`no spot for a ${devices[di]}`);
    }
    const k = kinds[ki];
    const L = withPieces(json, solution);
    const B = beamsOf(L);
    const inc = incoming(L, B);
    for (let c = 0; c < L.cells; c++) if (inc.mask[c]) everLit.add(c);
    let bestP: PieceJSON | null = null;
    let bestScore = -Infinity;
    for (let c = 0; c < L.cells; c++) {
      if (!spotOk(L, inc, c, k)) continue;
      const at: XY = [c % cols, Math.floor(c / cols)];
      const variants: PieceJSON[] =
        k.kind === 'mirror' ? [{ at, kind: 'mirror', o: '/' }, { at, kind: 'mirror', o: '\\' }]
        : k.kind === 'dichroic' ? [{ at, kind: 'dichroic', o: '/', color: k.color }, { at, kind: 'dichroic', o: '\\', color: k.color }]
        : k.kind === 'rainbow' ? [{ at, kind: 'rainbow' }]
        : k.kind === 'mirror1' ? [0, 1, 2, 3].filter((r) => backUsed(r, inc.dirs[c])).map((r) => ({ at, kind: 'mirror1' as const, r }))
        : [{ ...k, at }];
      for (const p of variants) {
        const L2 = withPieces(json, [...solution, p]);
        const B2 = beamsOf(L2);
        // The outgoing light must travel at least two cells on the board.
        let run = 0;
        for (let d = 0; d < 4; d++) {
          if (!B2.out[c * 4 + d]) continue;
          let x = c;
          let len = 0;
          while ((x = neighbour(L2, x, d)) >= 0 && L2.type[x] === Cell.Empty && len < 3) len++;
          run = Math.max(run, len);
        }
        if (run < (k.kind === 'filter' || k.kind === 'dichroic' ? 1 : 2)) continue;
        const inc2 = incoming(L2, B2);
        // Lookahead: the next piece must still have somewhere to go.
        if (ki + 1 < kinds.length && !(needBack && kinds[ki + 1].kind === 'mirror1')) {
          const nk = kinds[ki + 1];
          let any = false;
          for (let x = 0; x < L2.cells && !any; x++) if (x !== c && spotOk(L2, inc2, x, nk)) any = true;
          if (!any) continue;
        }
        let lit = 0;
        for (let x = 0; x < L2.cells; x++) if (inc2.mask[x]) lit++;
        const late = kinds.slice(ki + 1).every((x) => x.kind === 'filter' || x.kind === 'dichroic'); // only colour pieces left
        const mix = spec.mix && late ? mixSpots(L2, B2, [...solution, p]).length : 0;
        // A single-sided mirror still to place needs a crossing (one beam per face).
        let crossings = 0;
        if (needBack && kinds.slice(ki + 1).some((x) => x.kind === 'mirror1')) {
          for (let x = 0; x < L2.cells; x++) if (x !== c && spotOk(L2, inc2, x, { at: [0, 0], kind: 'mirror1' })) crossings++;
        }
        const score = R() * 2 + lit * 0.05 + (mix > 0 ? 6 : 0) + Math.min(crossings, 3) * 1.5;
        if (score > bestScore) {
          bestScore = score;
          bestP = p;
        }
      }
    }
    if (!bestP) return fail(`no spot for ${k.kind} #${ki + 1}`);
    used.add(cellOf(L, bestP.at));
    solution.push(bestP);
  }
  if (json.portals.length !== (spec.portals ?? 0) || json.relays.length !== (spec.relays ?? 0)) return fail('device not placed');

  // ---- targets: a mixing point first (if asked), then beam ends
  for (let i = 0; i < spec.targets; i++) {
    const L = withPieces(json, solution);
    const B = beamsOf(L);
    const inc = incoming(L, B);
    let cands: number[];
    if (spec.mix && i === 0) {
      cands = mixSpots(L, B, solution);
      // Otherwise a beam that already carries a mixed colour (white or filtered light).
      if (!cands.length) cands = [...beamEnds(L, B)].filter((c) => L.type[c] === Cell.Empty && !used.has(c) && popcount(inc.mask[c]) >= 2 && inc.time[c] >= 2 && targetFits(c, solution, B));
      if (!cands.length) return fail('no mixing point');
    } else {
      const free = (c: number) => L.type[c] === Cell.Empty && !used.has(c) && inc.mask[c] && inc.time[c] >= 2;
      cands = [...beamEnds(L, B)].filter((c) => free(c) && targetFits(c, solution, B));
      if (!cands.length) {
        // With several prisms a split beam may run straight off the board: one fewer target is fine.
        if (i >= (spec.minTargets ?? spec.targets - ((spec.prisms ?? 0) >= 1 ? 1 : 0))) break;
        return fail('no beam end for a target');
      }
    }
    const c = pick(cands);
    used.add(c);
    json.targets.push({ at: [c % cols, Math.floor(c / cols)], color: 'W' }); // colour set below
  }
  // Clean light: a beam still running off the board or into a wall gets a bulb at its end (up
  // to two more than asked, or `extraTargets` more); one that cannot is rejected below.
  for (let extra = 0; extra < 2 + (spec.extraTargets ?? 0); extra++) {
    const L = withPieces(json, solution);
    const B = beamsOf(L);
    const inc = incoming(L, B);
    const cands = [...beamEnds(L, B)].filter((c) => L.type[c] === Cell.Empty && !used.has(c) && inc.mask[c] && inc.time[c] >= 2 && targetFits(c, solution, B));
    if (!cands.length) break;
    const c = pick(cands);
    used.add(c);
    json.targets.push({ at: [c % cols, Math.floor(c / cols)], color: 'W' });
  }
  // Required colours = what the solution delivers (targets absorb, so compute with all of them).
  {
    const L = withPieces(json, solution);
    const B = beamsOf(L);
    for (let i = 0; i < json.targets.length; i++) {
      if (!B.targetMask[i]) return fail('dark target');
      json.targets[i].color = MASK_NAME[B.targetMask[i]] as ColorName;
    }
    if (spec.mix && !json.targets.some((t) => popcount(COLOR_MASK[t.color]) >= 2)) return fail('no mixed target');
    // Every piece must still be lit and every source must matter.
    for (const p of solution) {
      const c = cellOf(L, p.at);
      let lit = false;
      for (let d = 0; d < 4; d++) if (B.out[c * 4 + d]) lit = true;
      if (!lit && p.kind !== 'filter') return fail('dark piece');
      if (p.kind === 'mirror1') {
        const inc = incoming(L, B);
        if (!backUsed(p.r ?? 0, inc.dirs[c])) return fail('one-sided mirror used as a plain mirror');
      }
    }
    for (let s = 0; s < json.sources.length; s++) {
      const only = withPieces({ ...json, sources: [json.sources[s]] }, solution);
      const Bs = beamsOf(only);
      if (Bs.targetMask.some((m) => m)) continue;
      // A beam that dies on the back of a single-sided mirror can still matter: a gate on its way.
      if (gateOnly.length >= (spec.crystals ?? 0)) return fail('useless source');
      const lit = incoming(only, Bs).mask;
      const cells: number[] = [];
      for (let c = 0; c < only.cells; c++) if (lit[c] && L.type[c] === Cell.Empty && !used.has(c) && B.out.subarray(c * 4, c * 4 + 4).some((m) => m)) cells.push(c);
      if (!cells.length) return fail('useless source');
      gateOnly.push(cells);
    }
  }

  // ---- crystals on the solution path (first on the beams that reach no target)
  for (let i = 0; i < (spec.crystals ?? 0); i++) {
    const L = withPieces(json, solution);
    const B = beamsOf(L);
    const inc = incoming(L, B);
    let cands: number[] = [];
    for (let c = 0; c < L.cells; c++) if (L.type[c] === Cell.Empty && !used.has(c) && inc.mask[c] && inc.time[c] >= 2) cands.push(c);
    if (i < gateOnly.length) cands = cands.filter((c) => gateOnly[i].includes(c));
    if (!cands.length) return fail('no crystal spot');
    const c = pick(cands);
    used.add(c);
    json.crystals!.push({ at: [c % cols, Math.floor(c / cols)], color: MASK_NAME[inc.mask[c]] as ColorName });
  }

  // ---- fibres and relays must carry light in the solution
  {
    const L = withPieces(json, solution);
    const B = beamsOf(L);
    const inc = incoming(L, B);
    for (const [a] of json.portals) if (!inc.mask[cellOf(L, a)]) return fail('unused fibre');
    for (let i = 0; i < json.relays.length; i++) if (!B.relayMask[i]) return fail('unused relay');
  }

  // ---- bulbs that must stay dark: where the light went before a later piece turned it, or
  // where it would spill if a piece were missing
  if (spec.darks) {
    const L = withPieces(json, solution);
    const lit = incoming(L, beamsOf(L)).mask;
    const spill = new Set<number>();
    for (const p of solution) {
      const Lp = withPieces(json, solution.filter((q) => q !== p));
      const m = incoming(Lp, beamsOf(Lp)).mask;
      for (let c = 0; c < L.cells; c++) if (m[c] && !lit[c]) spill.add(c);
    }
    const ok = (c: number) => L.type[c] === Cell.Empty && !used.has(c) && !lit[c];
    const cands = [...new Set([...everLit, ...spill])].filter(ok);
    json.darks = [];
    for (let i = 0; i < spec.darks; i++) {
      const pool = cands.filter((c) => !used.has(c));
      if (!pool.length) return fail('no spot for a dark bulb');
      const c = pick(pool);
      used.add(c);
      json.darks.push([c % cols, Math.floor(c / cols)]);
    }
  }

  // ---- pre-placed pieces: part of the solution goes on the board, out of the inventory
  if (spec.fixed) {
    const turnKind = (p: PieceJSON) => p.kind === 'mirror' || p.kind === 'mirror1' || p.kind === 'dichroic';
    const ranked = solution.map((p) => ({ p, r: (p.kind === 'prism' ? 0 : p.kind === 'filter' ? 1 : 2) + R() * 0.5 }));
    // Pieces that will turn are pre-placed first.
    let turnLeft = spec.turn ?? 0;
    for (const x of ranked.sort(() => R() - 0.5)) {
      if (turnLeft > 0 && turnKind(x.p)) {
        x.r = -1;
        turnLeft--;
      }
    }
    if (turnLeft > 0) return fail('nothing to turn');
    const fixed = ranked.sort((a, b) => a.r - b.r).slice(0, spec.fixed).map((x) => x.p);
    json.fixed = fixed.map((p, i) => (i < (spec.turn ?? 0) ? { ...p, turn: true } : p));
    for (const p of fixed) solution.splice(solution.indexOf(p), 1);
  }
  /** Pre-placed pieces that turn, as they must end (solution orientation while generating). */
  const turned = (json.fixed ?? []).filter((p) => p.turn);

  // ---- inventory
  const inv = new Map<string, { kind: PieceJSON['kind']; color?: ColorName; n: number }>();
  for (const p of solution) {
    const k = p.kind + (p.color ?? '');
    const e = inv.get(k) ?? { kind: p.kind, ...(p.color ? { color: p.color } : {}), n: 0 };
    e.n++;
    inv.set(k, e);
  }
  json.inventory = [...inv.values()];
  json.solution = solution;

  // Clean light: in the solution, every beam ends in a bulb (or a relay sensor, or is absorbed by a
  // piece). None runs off the board, into a wall or against a projector.
  if (looseEnd(withPieces(json, solution))) return fail('loose beam');
  // Clear colours: every beam that enters a bulb is needed for its colour (no green thrown into a
  // bulb already white, no red into a bulb already yellow).
  if (extraBeam(withPieces(json, solution))) return fail('extra beam into a bulb');

  // Walls and crystals added below only fill the board more: reject dead space before solving.
  if (layout(json) === null) return fail('dead space');

  // ---- uniqueness: rule out alternatives with crystals / walls
  const mainKeys = new Set([...solution, ...turned].map(pieceKey));
  const mainSet = (sol: PieceJSON[]) => sol.length === solution.length + turned.length && sol.every((p) => mainKeys.has(pieceKey(p)));
  let refine = 0;
  for (;;) {
    const L = compileLevel(json);
    const res = solve(L, { maxNodes: spec.maxNodes ?? 20_000_000, maxSolutions: 8 });
    if (!res.exhausted && res.solutions.length < 8) return fail('solver budget');
    const alts = res.solutions.filter((s) => !mainSet(s));
    if (!alts.length) {
      if (!res.solutions.some(mainSet)) return fail('intended solution lost');
      // Order the solution along the beams (for the hint and the tutorial hand).
      json.solution = res.solutions.find(mainSet)!.filter((p) => !p.turn);
      const quality = layout(json);
      if (quality === null) return fail('dead space');
      if (turned.length) {
        // Pieces that turn start the wrong way round; the solution keeps how they must end.
        json.turned = turned.map(({ turn: _t, ...p }) => p);
        json.fixed = json.fixed!.map((p) => {
          if (!p.turn) return p;
          if (p.kind === 'mirror1') return { ...p, r: ((p.r ?? 0) + 1 + Math.floor(R() * 3)) & 3 };
          return { ...p, o: p.o === '/' ? '\\' : '/' };
        });
      }
      if (!json.darks?.length) delete json.darks;
      if (!json.portals?.length) delete json.portals;
      if (!json.relays?.length) delete json.relays;
      return { json, nodes: res.nodes, refine, quality };
    }
    if (++refine > (spec.maxRefine ?? 5)) return fail('too many refinements');
    // Pick the alternative to kill; find a cell lit differently.
    const pickAlt = pick(alts);
    // Its pre-placed pieces that turn are in its own orientation.
    const altFixed = (json.fixed ?? []).map((f) => (f.turn ? (pickAlt.find((p) => p.turn && p.at[0] === f.at[0] && p.at[1] === f.at[1]) ?? f) : f));
    const alt = pickAlt.filter((p) => !p.turn);
    const Lm = withPieces(json, solution);
    const La = withPieces({ ...json, fixed: altFixed }, alt);
    const im = incoming(Lm, beamsOf(Lm));
    const ia = incoming(La, beamsOf(La));
    const crystalCands: number[] = [];
    const wallCands: number[] = [];
    for (let c = 0; c < Lm.cells; c++) {
      if (Lm.type[c] !== Cell.Empty || La.type[c] !== Cell.Empty || used.has(c)) continue;
      if (im.mask[c] && im.mask[c] !== ia.mask[c]) crystalCands.push(c);
      else if (!im.mask[c] && ia.mask[c]) wallCands.push(c);
    }
    // Also: a wall on a piece of the alternative that the main solution leaves dark.
    for (const p of alt) {
      const c = cellOf(Lm, p.at);
      if (Lm.type[c] === Cell.Empty && !used.has(c) && !im.mask[c]) wallCands.push(c);
    }
    if (crystalCands.length && (R() < 0.7 || !wallCands.length)) {
      const c = pick(crystalCands);
      used.add(c);
      json.crystals!.push({ at: [c % cols, Math.floor(c / cols)], color: MASK_NAME[im.mask[c]] as ColorName });
    } else if (wallCands.length) {
      const c = pick(wallCands);
      used.add(c);
      // A bulb to keep dark rules out the alternative just as well, and reads as a clue.
      if (spec.refineDarks && R() < 0.6) (json.darks ??= []).push([c % cols, Math.floor(c / cols)]);
      else json.walls!.push([c % cols, Math.floor(c / cols)]);
    } else return fail('cannot rule out an alternative');
  }
}

/** Try many seeds and keep the hardest acceptable level (most search nodes, fewest additions). */
export function best(spec: Spec, log = false): Generated | null {
  let bestG: Generated | null = null;
  let bestScore = -Infinity;
  const seeds = Math.max(spec.seeds ?? 120, Number(process.env.MIN_SEEDS ?? 0));
  for (let seed = 1; seed <= seeds; seed++) {
    const g = generate(spec, seed);
    if (!g) continue;
    const added = (g.json.crystals?.length ?? 0) - (spec.crystals ?? 0) + (g.json.walls?.length ?? 0) - (spec.walls ?? 0);
    const score = Math.log(g.nodes) - added * 0.6 + g.quality;
    if (score > bestScore) {
      bestScore = score;
      bestG = g;
      if (log) console.log(`  seed ${seed}: nodes ${g.nodes}, refine ${g.refine}, score ${score.toFixed(2)}`);
    }
  }
  return bestG;
}
