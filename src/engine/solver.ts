/**
 * Exhaustive solver.
 *
 * A piece that no light reaches does nothing, so every piece of a minimal solution is reached.
 * Order the pieces of a solution by the time light first reaches them (then by cell). Placed one
 * by one in that order, light that arrives anywhere before the next piece's time is already
 * final (nothing placed later can change it), so each piece is reached when it is placed, at the
 * same time as in the full solution. The search builds solutions in that canonical order only:
 * - a piece goes on a lit empty cell reached no earlier than the previous piece, which visits
 *   each piece set at most once, with no memo;
 * - a branch is dropped as soon as final light gives a target or a crystal a primary it must
 *   not have (or reaches a bulb that must stay dark), or a primary still missing somewhere can
 *   no longer get there with the pieces left (see viable()).
 * Fibres and relays carry light instantly (no extra time), so arrival times stay shortest-path
 * times and the argument holds. Pre-placed pieces that turn are fixed per search: every
 * combination of their orientations is searched (see turns()).
 * The search stays complete: every minimal solution is found.
 */
import { Cell, DX as DXS, DY as DYS, REFLECT, MIRROR1, orientCount, makeParam, colorOf, describePiece, type Level, type PieceJSON } from './level';
import { createBeams, propagate, evaluate, litEmptyCells, Outcome, UNREACHED } from './beams';

export interface SolveOptions {
  /** Stop after this many search nodes (the result is then not exhaustive). */
  maxNodes?: number;
  /** Stop after this many solutions. */
  maxSolutions?: number;
}

export interface SolveResult {
  /** Solutions found (each a minimal-for-its-branch piece list, in beam order). */
  solutions: PieceJSON[][];
  /** Fewest pieces among the solutions (Infinity if none). */
  minPieces: number;
  nodes: number;
  /** True if the whole search space was explored. */
  exhausted: boolean;
}

export function solve(L: Level, opts: SolveOptions = {}): SolveResult {
  const maxNodes = opts.maxNodes ?? 3_000_000;
  const maxSolutions = opts.maxSolutions ?? 50;
  const type = new Uint8Array(L.type);
  const param = new Uint8Array(L.param);
  const left = Int16Array.from(L.items.map((it) => it.count));
  const B = createBeams(L);
  const placed: number[] = [];
  const depthMax = L.pieceCount;
  const cand: Int16Array[] = Array.from({ length: depthMax + 1 }, () => new Int16Array(L.cells));
  const candTime: Uint16Array[] = Array.from({ length: depthMax + 1 }, () => new Uint16Array(L.cells));
  const candTs: Uint16Array[] = Array.from({ length: depthMax + 1 }, () => new Uint16Array(L.cells));
  const solutions: PieceJSON[][] = [];
  let nodes = 0;
  let aborted = false;


  const record = () => {
    // Beam order: when light first leaves each piece.
    const order = [...placed, ...L.turnCell].map((c) => {
      let best = UNREACHED;
      for (let p = 0; p < 3; p++) for (let d = 0; d < 4; d++) best = Math.min(best, B.time[p * L.cells * 4 + c * 4 + d]);
      return { c, best };
    });
    order.sort((a, b) => a.best - b.best || a.c - b.c);
    solutions.push(
      order.map(({ c }) => {
        const p = describePiece(L, c, type[c], param[c]);
        if (L.turnable[c]) p.turn = true;
        return p;
      }),
    );
  };

  const n4 = L.cells * 4;
  /** Earliest time any light enters cell c (UNREACHED if none). */
  const arrival = (c: number): number => {
    let best = UNREACHED;
    const x = c % L.cols;
    const y = (c / L.cols) | 0;
    for (let d = 0; d < 4; d++) {
      // The neighbour on side d, and the direction from it towards c.
      const nx = x - DXS[d];
      const ny = y - DYS[d];
      if (nx < 0 || ny < 0 || nx >= L.cols || ny >= L.rows) continue;
      const e = (ny * L.cols + nx) * 4 + d;
      if (!B.out[e]) continue;
      for (let p = 0; p < 3; p++) {
        const t = B.time[p * n4 + e];
        if (t !== UNREACHED && t + 1 < best) best = t + 1;
      }
    }
    return best;
  };
  /** Primaries entering cell c strictly before time `before`. */
  const earlyMask = (c: number, before: number): number => {
    let m = 0;
    const x = c % L.cols;
    const y = (c / L.cols) | 0;
    for (let d = 0; d < 4; d++) {
      const nx = x - DXS[d];
      const ny = y - DYS[d];
      if (nx < 0 || ny < 0 || nx >= L.cols || ny >= L.rows) continue;
      const e = (ny * L.cols + nx) * 4 + d;
      if (!B.out[e]) continue;
      for (let p = 0; p < 3; p++) if (B.out[e] & (1 << p) && B.time[p * n4 + e] + 1 < before) m |= 1 << p;
    }
    return m;
  };

  /**
   * Can the board still be solved if every piece still to come is reached at time `t` or
   * later? Light arriving before t is then final: it must not give a target or a crystal a
   * primary it must not have, and a primary with no light left that arrives at t or later can
   * no longer reach a target or crystal that still lacks it.
   */
  const viable = (t: number, k: number): boolean => {
    let need = 0; // primaries some target or crystal still lacks
    for (let i = 0; i < L.targetCell.length; i++) {
      const early = earlyMask(L.targetCell[i], t);
      if (early & ~L.targetColor[i]) return false;
      need |= L.targetColor[i] & ~early;
    }
    for (let i = 0; i < L.crystalCell.length; i++) {
      const early = earlyMask(L.crystalCell[i], t);
      if (early & ~L.crystalColor[i]) return false;
      need |= L.crystalColor[i] & ~early;
    }
    // A bulb that must stay dark and is already reached by final light is lost.
    for (let i = 0; i < L.darkCell.length; i++) if (earlyMask(L.darkCell[i], t)) return false;
    for (let p = 0; p < 3; p++) {
      if (!(need & (1 << p))) continue;
      if (!turnsOk(p, t, k)) return false;
    }
    return true;
  };

  /**
   * Can the light of primary p that arrives at time t or later still reach every target and
   * crystal that lacks p, with at most k more pieces? Lower bound: light goes straight through
   * empty cells and turns (costing one piece) on any of them, and pieces already on the board
   * act as they do. A 0-1 breadth-first search on (cell, direction) counts the turns.
   */
  const dist = new Uint8Array(n4);
  const dq = new Int32Array(n4 * 2 + 8);
  const turnsOk = (p: number, t: number, k: number): boolean => {
    const bit = 1 << p;
    const INF = 255;
    dist.fill(INF);
    let head = n4 + 4;
    let tail = head;
    for (let e = 0; e < n4; e++) {
      if (B.out[e] & bit && B.time[p * n4 + e] + 1 >= t) {
        dist[e] = 0;
        dq[tail++] = e;
      }
    }
    const tReach = tgtReach;
    const cReach = cryReach;
    tReach.fill(INF);
    cReach.fill(INF);
    while (head < tail) {
      const e = dq[head++];
      const dc = dist[e];
      if (dc > k) continue;
      const c = e >> 2;
      const d = e & 3;
      const x = (c % L.cols) + DXS[d];
      const y = ((c / L.cols) | 0) + DYS[d];
      if (x < 0 || y < 0 || x >= L.cols || y >= L.rows) continue;
      const nc = y * L.cols + x;
      const kd = type[nc];
      // Up to two continuations at no cost, two turns at a cost of one.
      let d1 = -1;
      let d2 = -1;
      let turn = false;
      switch (kd) {
        case Cell.Target: {
          const i = L.targetOf[nc];
          if (dc < tReach[i]) tReach[i] = dc;
          continue;
        }
        case Cell.Wall:
        case Cell.Source:
          continue;
        case Cell.Crystal: {
          const i = L.crystalOf[nc];
          if (dc < cReach[i]) cReach[i] = dc;
          d1 = d;
          break;
        }
        case Cell.Mirror:
          d1 = REFLECT[param[nc]][d];
          break;
        case Cell.Mirror1:
          d1 = MIRROR1[param[nc]][d];
          break;
        case Cell.Rainbow:
          d1 = p === 0 ? (d + 3) & 3 : p === 1 ? d : (d + 1) & 3;
          break;
        case Cell.Prism:
          d1 = (d + 1) & 3;
          d2 = (d + 3) & 3;
          break;
        case Cell.Filter:
          if (param[nc] & bit) d1 = d;
          break;
        case Cell.Dichroic:
          d1 = (param[nc] >> 1) & bit ? REFLECT[param[nc] & 1][d] : d;
          break;
        case Cell.Portal:
          // Out of the other end, same direction (an out entry of the other cell).
          if (dc < dist[param[nc] * 4 + d]) {
            dist[param[nc] * 4 + d] = dc;
            dq[--head] = param[nc] * 4 + d;
          }
          continue;
        case Cell.Sensor: {
          const i = param[nc];
          const eo = L.relayOut[i] * 4 + L.relayDir[i];
          if (dc < dist[eo]) {
            dist[eo] = dc;
            dq[--head] = eo;
          }
          continue;
        }
        case Cell.Relay:
        case Cell.Dark:
          continue;
        default:
          d1 = d;
          turn = true;
      }
      if (d1 >= 0) {
        const e1 = nc * 4 + d1;
        if (dc < dist[e1]) {
          dist[e1] = dc;
          dq[--head] = e1;
        }
      }
      if (d2 >= 0) {
        const e2 = nc * 4 + d2;
        if (dc < dist[e2]) {
          dist[e2] = dc;
          dq[--head] = e2;
        }
      }
      if (turn && dc + 1 <= k) {
        for (let j = 1; j <= 3; j += 2) {
          const e3 = nc * 4 + ((d + j) & 3);
          if (dc + 1 < dist[e3]) {
            dist[e3] = dc + 1;
            dq[tail++] = e3;
          }
        }
      }
    }
    for (let i = 0; i < L.targetCell.length; i++) {
      if (L.targetColor[i] & bit && !(earlyMask(L.targetCell[i], t) & bit) && tReach[i] > k) return false;
    }
    for (let i = 0; i < L.crystalCell.length; i++) {
      if (L.crystalColor[i] & bit && !(earlyMask(L.crystalCell[i], t) & bit) && cReach[i] > k) return false;
    }
    return true;
  };
  const tgtReach = new Uint8Array(L.targetCell.length);
  const cryReach = new Uint8Array(L.crystalCell.length);

  const dfs = (depth: number, lastTime: number, lastCell: number): void => {
    if (aborted) return;
    if (++nodes > maxNodes) {
      aborted = true;
      return;
    }
    propagate(L, type, param, B);
    if (evaluate(L, B) === Outcome.Win) {
      record();
      if (solutions.length >= maxSolutions) aborted = true;
      return;
    }
    if (depth >= depthMax) return;
    if (!viable(lastTime, depthMax - depth)) return;
    const list = cand[depth];
    const n = litEmptyCells(L, type, B, list);
    const times = candTime[depth];
    // Light that arrives before a candidate's time is final whatever goes there, so a candidate
    // can be ruled out on this node's light, without placing anything. viable() only gets
    // stricter as t grows: find the latest viable time by bisection over the candidates' times.
    let lo = 0; // distinct times, sorted
    const ts = candTs[depth];
    let nt = 0;
    for (let i = 0; i < n; i++) {
      const t = (times[i] = arrival(list[i]));
      if (t >= lastTime) ts[nt++] = t;
    }
    const sorted = ts.subarray(0, nt).sort();
    let m = 0;
    for (let i = 0; i < nt; i++) if (i === 0 || sorted[i] !== sorted[i - 1]) sorted[m++] = sorted[i];
    let hi = m; // first index whose time is not viable
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (viable(sorted[mid], depthMax - depth)) lo = mid + 1;
      else hi = mid;
    }
    const maxT = lo > 0 ? sorted[lo - 1] : -1;
    for (let i = 0; i < n && !aborted; i++) {
      const c = list[i];
      const t = times[i];
      if (t < lastTime || (t === lastTime && c <= lastCell) || t > maxT) continue;
      for (let it = 0; it < L.items.length && !aborted; it++) {
        if (left[it] <= 0) continue;
        const item = L.items[it];
        const orients = orientCount(item.cell);
        for (let o = 0; o < orients && !aborted; o++) {
          type[c] = item.cell;
          param[c] = makeParam(item.cell, o, item.color);
          left[it]--;
          placed.push(c);
          dfs(depth + 1, t, c);
          placed.pop();
          left[it]++;
          type[c] = Cell.Empty;
          param[c] = 0;
        }
      }
    }
  };

  // Pre-placed pieces that turn: every combination of their orientations, each searched in full.
  const turns = (i: number): void => {
    if (aborted) return;
    if (i === L.turnCell.length) return dfs(0, 0, -1);
    const c = L.turnCell[i];
    const t = L.type[c];
    for (let o = 0; o < orientCount(t); o++) {
      param[c] = makeParam(t, o, colorOf(t, L.param[c]));
      turns(i + 1);
    }
    param[c] = L.param[c];
  };
  turns(0);
  // Only keep minimal solutions per branch: drop any solution that strictly contains another.
  const sets = solutions.map((sol) => new Set(sol.map(pieceKey)));
  const minimal = solutions.filter((_, i) => !sets.some((o, j) => j !== i && o.size < sets[i].size && [...o].every((k) => sets[i].has(k))));
  return {
    solutions: minimal,
    minPieces: minimal.reduce((m, s) => Math.min(m, s.length), Infinity),
    nodes,
    exhausted: !aborted,
  };
}

export const pieceKey = (p: PieceJSON): string => `${p.at[0]},${p.at[1]}:${p.kind}:${p.o ?? ''}:${p.r ?? ''}:${p.color ?? ''}`;
