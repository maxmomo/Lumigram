import { compileLevel, type LevelJSON, type Level } from '../src/engine/level';
import { createBeams, propagate, evaluate, type Beams, Outcome } from '../src/engine/beams';
import { createState, place, launch, step, Phase, type GameState } from '../src/engine/game';
import { itemIndex, cellOf, pieceOrient, type PieceJSON } from '../src/engine/level';

/** A level with sensible defaults (5x6, no inventory). */
export function lvl(p: Partial<LevelJSON> & Pick<LevelJSON, 'sources' | 'targets'>): LevelJSON {
  return { id: 99, cols: 5, rows: 6, inventory: [], solution: [], ...p };
}

/** Propagate a level with extra pieces placed (as fixed pieces). */
export function shine(json: LevelJSON, pieces: PieceJSON[] = []): { L: Level; B: Beams; outcome: Outcome } {
  const L = compileLevel({ ...json, fixed: [...(json.fixed ?? []), ...pieces], inventory: [] });
  const B = createBeams(L);
  propagate(L, L.type, L.param, B);
  return { L, B, outcome: evaluate(L, B) };
}

/** Out-entry mask: light leaving cell (x, y) towards dir 0..3. */
export const outAt = (L: Level, B: Beams, x: number, y: number, d: number) => B.out[(y * L.cols + x) * 4 + d];

/** Place a list of pieces through the game API. */
export function placeAll(s: GameState, pieces: PieceJSON[]): void {
  for (const p of pieces) {
    const it = itemIndex(s.level, p.kind, p.color);
    place(s, it, cellOf(s.level, p.at), pieceOrient(p));
  }
}

/** Launch and run the light at a fixed frame rate until the verdict. */
export function fire(s: GameState, hz = 60, maxSeconds = 30): number {
  launch(s);
  let t = 0;
  while (s.phase === Phase.Firing && t < maxSeconds) {
    step(s, 1 / hz);
    t += 1 / hz;
  }
  return t;
}

export function stateOf(json: LevelJSON): GameState {
  return createState(compileLevel(json));
}
