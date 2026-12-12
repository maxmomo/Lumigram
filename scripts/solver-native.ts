/**
 * Native solver for the level generator: same search and results as src/engine/solver.ts, about
 * ten times faster. Compiled on first use with gcc into the system temp folder; falls back to the
 * TypeScript solver when no C compiler is available (LUMIGRAM_TS_SOLVER=1 forces it).
 */
import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync, renameSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { Cell, orientName, MASK_NAME, cellX, cellY, type Level, type PieceJSON, type ColorName } from '../src/engine/level';
import { solve as solveTs, pieceKey, type SolveOptions, type SolveResult } from '../src/engine/solver';

const here = dirname(fileURLToPath(import.meta.url));
const src = join(here, 'solver-native.c');
const bin = join(tmpdir(), 'lumigram-solver-native');
let ready: boolean | null = process.env.LUMIGRAM_TS_SOLVER ? false : null;

function build(): boolean {
  if (ready !== null) return ready;
  try {
    if (!existsSync(bin) || statSync(bin).mtimeMs < statSync(src).mtimeMs) {
      // Built under a private name then renamed: parallel generators never run a half-written file.
      const tmp = `${bin}.${process.pid}`;
      // -march=native is not accepted by every compiler (older Apple clang): retry without it.
      let built = false;
      for (const cc of ['gcc', 'cc', 'clang']) {
        for (const flags of [['-O2', '-march=native'], ['-O2']]) {
          try {
            execFileSync(cc, [...flags, '-o', tmp, src], { stdio: 'pipe' });
            built = true;
            break;
          } catch {
            /* next */
          }
        }
        if (built) break;
      }
      if (!built) throw new Error('no C compiler');
      renameSync(tmp, bin);
    }
    ready = true;
  } catch {
    console.warn('solver-native: no C compiler, using the TypeScript solver');
    ready = false;
  }
  return ready;
}

function describe(L: Level, c: number, t: number, prm: number): PieceJSON {
  const at: [number, number] = [cellX(L, c), cellY(L, c)];
  if (t === Cell.Mirror) return { at, kind: 'mirror', o: orientName(prm) };
  if (t === Cell.Mirror1) return { at, kind: 'mirror1', r: prm };
  if (t === Cell.Filter) return { at, kind: 'filter', color: MASK_NAME[prm] as ColorName };
  return { at, kind: 'prism' };
}

export function solve(L: Level, opts: SolveOptions = {}): SolveResult {
  if (!build()) return solveTs(L, opts);
  const parts: number[] = [L.cols, L.rows, opts.maxNodes ?? 3_000_000, opts.maxSolutions ?? 50];
  parts.push(...L.type, ...L.param);
  parts.push(L.sourceCell.length);
  for (let i = 0; i < L.sourceCell.length; i++) parts.push(L.sourceCell[i], L.sourceDir[i], L.sourceColor[i]);
  parts.push(L.targetCell.length);
  for (let i = 0; i < L.targetCell.length; i++) parts.push(L.targetCell[i], L.targetColor[i]);
  parts.push(L.crystalCell.length);
  for (let i = 0; i < L.crystalCell.length; i++) parts.push(L.crystalCell[i], L.crystalColor[i]);
  parts.push(L.items.length);
  for (const it of L.items) parts.push(it.cell, it.color, it.count);
  const res = spawnSync(bin, { input: parts.join(' '), encoding: 'utf8', maxBuffer: 64 << 20 });
  if (res.status !== 0) throw new Error(`solver-native failed: ${res.error?.message ?? res.stderr}`);
  const lines = res.stdout.trim().split('\n');
  const [nodes, exhausted] = lines[0].split(' ').map(Number);
  const solutions = lines.slice(1).map((line) => {
    const v = line.split(' ').map(Number);
    const out: PieceJSON[] = [];
    for (let i = 0; i < v[0]; i++) out.push(describe(L, v[1 + i * 3], v[2 + i * 3], v[3 + i * 3]));
    return out;
  });
  const sets = solutions.map((sol) => new Set(sol.map(pieceKey)));
  const minimal = solutions.filter((_, i) => !sets.some((o, j) => j !== i && o.size < sets[i].size && [...o].every((k) => sets[i].has(k))));
  return { solutions: minimal, minPieces: minimal.reduce((m, s) => Math.min(m, s.length), Infinity), nodes, exhausted: !!exhausted };
}
