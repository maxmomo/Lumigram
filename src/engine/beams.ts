/**
 * Light propagation. Pure and allocation-free once a Beams buffer exists.
 *
 * Mixing is additive and every element acts on each primary independently (mirrors and prisms
 * redirect all colours alike, a filter keeps or drops each primary), so each primary is
 * propagated on its own by a breadth-first search. The BFS order gives, for free, the time at
 * which light first leaves each cell in each direction (in cells travelled): the launch
 * animation replays the propagation with it.
 *
 * Unit of propagation: an "out entry" (c, d) = light leaving the centre of cell c towards d.
 */
import { Cell, COLOR_MASK, REFLECT, MIRROR1, DX, DY, kindCell, pieceParam, type Level } from './level';

export const UNREACHED = 0xffff;

export interface Beams {
  /** Primaries leaving each cell in each direction: out[c * 4 + d]. */
  out: Uint8Array;
  /** Time (cells travelled) at which primary p (0..2) leaves (c, d): time[p * cells * 4 + c * 4 + d]. */
  time: Uint16Array;
  /** Colour received by each target / crystal. */
  targetMask: Uint8Array;
  crystalMask: Uint8Array;
  /** Arrival time of the first light at each target / crystal (UNREACHED if none). */
  targetTime: Uint16Array;
  crystalTime: Uint16Array;
  /** Light reaching each bulb that must stay dark, and when. */
  darkMask: Uint8Array;
  darkTime: Uint16Array;
  /** Light powering each relay, and when its projector fires. */
  relayMask: Uint8Array;
  relayTime: Uint16Array;
  /** When the last beam stops (animation length, in cells). */
  duration: number;
  /** Number of out entries carrying light. */
  litCount: number;
  queue: Int32Array;
}

export function createBeams(L: Level): Beams {
  const n = L.cells * 4;
  return {
    out: new Uint8Array(n),
    time: new Uint16Array(n * 3),
    targetMask: new Uint8Array(L.targetCell.length),
    crystalMask: new Uint8Array(L.crystalCell.length),
    targetTime: new Uint16Array(L.targetCell.length),
    crystalTime: new Uint16Array(L.crystalCell.length),
    darkMask: new Uint8Array(L.darkCell.length),
    darkTime: new Uint16Array(L.darkCell.length),
    relayMask: new Uint8Array(L.relayCell.length),
    relayTime: new Uint16Array(L.relayCell.length),
    duration: 0,
    litCount: 0,
    queue: new Int32Array(n + 4),
  };
}

export function copyBeams(src: Beams, dst: Beams): void {
  dst.out.set(src.out);
  dst.time.set(src.time);
  dst.targetMask.set(src.targetMask);
  dst.crystalMask.set(src.crystalMask);
  dst.targetTime.set(src.targetTime);
  dst.crystalTime.set(src.crystalTime);
  dst.darkMask.set(src.darkMask);
  dst.darkTime.set(src.darkTime);
  dst.relayMask.set(src.relayMask);
  dst.relayTime.set(src.relayTime);
  dst.duration = src.duration;
  dst.litCount = src.litCount;
}

/**
 * Propagate every source through the board described by `type` / `param`
 * (the level's static cells plus the placed pieces).
 */
export function propagate(L: Level, type: Uint8Array, param: Uint8Array, B: Beams): void {
  const { cols, rows, cells } = L;
  const n4 = cells * 4;
  B.out.fill(0);
  B.time.fill(UNREACHED);
  B.targetMask.fill(0);
  B.crystalMask.fill(0);
  B.targetTime.fill(UNREACHED);
  B.crystalTime.fill(UNREACHED);
  B.darkMask.fill(0);
  B.darkTime.fill(UNREACHED);
  B.relayMask.fill(0);
  B.relayTime.fill(UNREACHED);
  let duration = 0;
  const q = B.queue;

  for (let p = 0; p < 3; p++) {
    const bit = 1 << p;
    const tOff = p * n4;
    let head = 0;
    let tail = 0;
    for (let s = 0; s < L.sourceCell.length; s++) {
      if (!(L.sourceColor[s] & bit)) continue;
      const e = L.sourceCell[s] * 4 + L.sourceDir[s];
      if (B.out[e] & bit) continue;
      B.out[e] |= bit;
      B.time[tOff + e] = 0;
      q[tail++] = e;
    }
    while (head < tail) {
      const e = q[head++];
      const c = e >> 2;
      const d = e & 3;
      const t = B.time[tOff + e] + 1; // arrival time at the next cell centre
      const x = (c % cols) + (d === 1 ? 1 : d === 3 ? -1 : 0);
      const y = ((c / cols) | 0) + (d === 2 ? 1 : d === 0 ? -1 : 0);
      if (x < 0 || y < 0 || x >= cols || y >= rows) {
        if (t - 0.5 > duration) duration = t - 0.5;
        continue;
      }
      const nc = y * cols + x;
      const k = type[nc];
      let d1 = -1;
      let d2 = -1;
      switch (k) {
        case Cell.Wall:
        case Cell.Source:
        case Cell.Relay:
          if (t - 0.5 > duration) duration = t - 0.5;
          break;
        case Cell.Dark: {
          const i = L.darkOf[nc];
          B.darkMask[i] |= bit;
          if (t < B.darkTime[i]) B.darkTime[i] = t;
          if (t > duration) duration = t;
          break;
        }
        case Cell.Sensor: {
          // The relay's projector sends the light on at once (like a fibre: no extra time, so
          // the BFS order, and shortest arrival times, hold).
          const i = param[nc];
          if (t > duration) duration = t;
          const eo = L.relayOut[i] * 4 + L.relayDir[i];
          B.relayMask[i] |= bit;
          if (t < B.relayTime[i]) B.relayTime[i] = t;
          if (!(B.out[eo] & bit)) {
            B.out[eo] |= bit;
            B.time[tOff + eo] = t;
            q[tail++] = eo;
          }
          break;
        }
        case Cell.Portal: {
          // Out of the other end of the fibre, same direction, same instant.
          const eo = param[nc] * 4 + d;
          if (!(B.out[eo] & bit)) {
            B.out[eo] |= bit;
            B.time[tOff + eo] = t;
            q[tail++] = eo;
          } else if (t > duration) duration = t;
          break;
        }
        case Cell.Dichroic:
          d1 = (param[nc] >> 1) & bit ? REFLECT[param[nc] & 1][d] : d;
          break;
        case Cell.Target: {
          const i = L.targetOf[nc];
          B.targetMask[i] |= bit;
          if (t < B.targetTime[i]) B.targetTime[i] = t;
          if (t > duration) duration = t;
          break;
        }
        case Cell.Crystal: {
          const i = L.crystalOf[nc];
          B.crystalMask[i] |= bit;
          if (t < B.crystalTime[i]) B.crystalTime[i] = t;
          d1 = d;
          break;
        }
        case Cell.Mirror:
          d1 = REFLECT[param[nc]][d];
          break;
        case Cell.Mirror1:
          d1 = MIRROR1[param[nc]][d];
          if (d1 < 0 && t > duration) duration = t;
          break;
        case Cell.Rainbow:
          // Dispersion: red bends left, green goes on, blue bends right.
          d1 = p === 0 ? (d + 3) & 3 : p === 1 ? d : (d + 1) & 3;
          break;
        case Cell.Prism:
          d1 = (d + 1) & 3;
          d2 = (d + 3) & 3;
          break;
        case Cell.Filter:
          if (param[nc] & bit) d1 = d;
          else if (t > duration) duration = t;
          break;
        default:
          d1 = d;
      }
      if (d1 >= 0) {
        const e1 = nc * 4 + d1;
        if (!(B.out[e1] & bit)) {
          B.out[e1] |= bit;
          B.time[tOff + e1] = t;
          q[tail++] = e1;
        } else if (t > duration) duration = t; // loops back on itself
      }
      if (d2 >= 0) {
        const e2 = nc * 4 + d2;
        if (!(B.out[e2] & bit)) {
          B.out[e2] |= bit;
          B.time[tOff + e2] = t;
          q[tail++] = e2;
        } else if (t > duration) duration = t;
      }
    }
  }
  let lit = 0;
  for (let e = 0; e < n4; e++) if (B.out[e]) lit++;
  B.litCount = lit;
  B.duration = duration;
}

export enum Outcome {
  Win = 0,
  /** A target or crystal received light of the wrong colour (too much or not enough). */
  WrongColor = 1,
  /** A target or crystal received no light at all. */
  Unlit = 2,
  /** A bulb that must stay dark was lit. */
  DarkLit = 3,
}

export function targetOk(L: Level, B: Beams, i: number): boolean {
  return B.targetMask[i] === L.targetColor[i];
}
export function crystalOk(L: Level, B: Beams, i: number): boolean {
  return B.crystalMask[i] === L.crystalColor[i];
}

export function evaluate(L: Level, B: Beams): Outcome {
  let unlit = false;
  let wrong = false;
  for (let i = 0; i < L.targetCell.length; i++) {
    if (B.targetMask[i] === L.targetColor[i]) continue;
    if (B.targetMask[i] === 0) unlit = true;
    else wrong = true;
  }
  for (let i = 0; i < L.crystalCell.length; i++) {
    if (B.crystalMask[i] === L.crystalColor[i]) continue;
    if (B.crystalMask[i] === 0) unlit = true;
    else wrong = true;
  }
  for (let i = 0; i < L.darkCell.length; i++) if (B.darkMask[i]) return Outcome.DarkLit;
  return wrong ? Outcome.WrongColor : unlit ? Outcome.Unlit : Outcome.Win;
}

/** Cells (empty in `type`) through which light passes: candidate spots for a piece. */
export function litEmptyCells(L: Level, type: Uint8Array, B: Beams, outCells: Int16Array): number {
  let n = 0;
  const seen = outCells; // reuse as output; dedupe with a small scan (lists are short)
  for (let e = 0; e < L.cells * 4; e++) {
    if (!B.out[e]) continue;
    const c = e >> 2;
    const d = e & 3;
    const x = (c % L.cols) + (d === 1 ? 1 : d === 3 ? -1 : 0);
    const y = ((c / L.cols) | 0) + (d === 2 ? 1 : d === 0 ? -1 : 0);
    if (x < 0 || y < 0 || x >= L.cols || y >= L.rows) continue;
    const nc = y * L.cols + x;
    if (type[nc] !== Cell.Empty) continue;
    let dup = false;
    for (let i = 0; i < n; i++) if (seen[i] === nc) { dup = true; break; }
    if (!dup) seen[n++] = nc;
  }
  return n;
}

/**
 * For each target and ring: the beams it is made of in the stored solution, when it needs a
 * composition (no single beam brings its whole colour: two or more beams of different colours
 * add up in it). Empty when one beam of the colour is enough.
 * E.g. a white ring crossed by a blue beam and a yellow one: [B, Y].
 */
export function compositions(L: Level): { targets: number[][]; crystals: number[][] } {
  const type = new Uint8Array(L.type);
  const param = new Uint8Array(L.param);
  const json = L.json;
  for (const p of [...json.solution, ...(json.turned ?? [])]) {
    const c = p.at[1] * L.cols + p.at[0];
    type[c] = kindCell(p.kind);
    param[c] = pieceParam(p);
  }
  const B = createBeams(L);
  propagate(L, type, param, B);
  // A two-primary colour (yellow, magenta, cyan) that no projector, filter or dichroic mirror makes by itself:
  // the beams that compose it meet before the bulb (e.g. in a splitter), so the bulb shows its two primaries.
  const owned = new Set<number>(Array.from(L.sourceColor));
  for (const p of [...(json.fixed ?? []), ...json.solution, ...(json.turned ?? [])]) {
    if ((p.kind === 'filter' || p.kind === 'dichroic') && p.color) owned.add(COLOR_MASK[p.color]);
  }
  const mixedInside = (need: number): boolean => popcount(need) === 2 && !owned.has(need);
  const parts = (c: number, need: number): number[] => {
    const x = c % L.cols;
    const y = (c / L.cols) | 0;
    const masks: number[] = [];
    for (let d = 0; d < 4; d++) {
      // Light entering c in direction d comes out of the neighbour behind it.
      const nx = x - DX[d];
      const ny = y - DY[d];
      if (nx < 0 || ny < 0 || nx >= L.cols || ny >= L.rows) continue;
      const m = B.out[(ny * L.cols + nx) * 4 + d];
      if (m && !masks.includes(m)) masks.push(m);
    }
    if (masks.length < 2 || masks.includes(need)) return mixedInside(need) ? PRIMARIES_OF[need] : [];
    // Primaries first, then mixed colours, for a steady order.
    return masks.sort((a, b) => popcount(a) - popcount(b) || a - b);
  };
  return {
    targets: Array.from(L.targetCell, (c, i) => parts(c, L.targetColor[i])),
    crystals: Array.from(L.crystalCell, (c, i) => parts(c, L.crystalColor[i])),
  };
}

const PRIMARIES_OF: Record<number, number[]> = { 3: [1, 2], 5: [1, 4], 6: [2, 4] };
const popcount = (m: number) => (m & 1) + ((m >> 1) & 1) + ((m >> 2) & 1);
