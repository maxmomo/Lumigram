/**
 * Builds src/levels/NN.json.
 *   npx tsx scripts/build-levels.ts            all levels
 *   npx tsx scripts/build-levels.ts 7 12       only these ids
 * Tutorials and the seven letter levels are hand-made; the others are generated.
 */
import { writeFileSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { compileLevel, type LevelJSON } from '../src/engine/level';
import { solve } from '../src/engine/solver';
import { TUTORIALS, SPECS, BONUS_SPECS } from './level-specs';
import { best } from './level-gen';
import { ascii } from './level-ascii';
import { LETTER_SPECS, buildLetter } from './letter-levels';

const here = dirname(fileURLToPath(import.meta.url));
const out = join(here, '..', 'src', 'levels');
mkdirSync(out, { recursive: true });
const only = process.argv.slice(2).map(Number).filter(Boolean);
const want = (id: number) => !only.length || only.includes(id);

function write(json: LevelJSON, note: string): void {
  const ordered: LevelJSON = {
    id: json.id, cols: json.cols, rows: json.rows,
    ...(json.tutorial ? { tutorial: json.tutorial } : {}),
    walls: json.walls ?? [], sources: json.sources, targets: json.targets, crystals: json.crystals ?? [],
    ...(json.darks?.length ? { darks: json.darks } : {}),
    ...(json.portals?.length ? { portals: json.portals } : {}),
    ...(json.relays?.length ? { relays: json.relays } : {}),
    ...(json.fixed?.length ? { fixed: json.fixed } : {}),
    ...(json.turned?.length ? { turned: json.turned } : {}),
    inventory: json.inventory, solution: json.solution,
  };
  const text = JSON.stringify(ordered, null, 1).replace(/\[\s+(-?\d+),\s+(-?\d+)\s+\]/g, '[$1, $2]');
  // The secret chapter (181+) lives in its own folder, out of the main list.
  writeFileSync(join(out, json.id > 180 ? 'bonus' : '', `${String(json.id).padStart(2, '0')}.json`), text + '\n');
  console.log(`level ${json.id}: ${note}\n${ascii(json)}`);
}

for (const t of TUTORIALS) {
  if (!want(t.id)) continue;
  const json = { ...t, solution: [] } as LevelJSON;
  const res = solve(compileLevel(json));
  if (!res.solutions.length) throw new Error(`tutorial ${t.id} has no solution`);
  const sol = res.solutions.filter((s) => s.length === compileLevel(json).pieceCount);
  if (!sol.length) throw new Error(`tutorial ${t.id}: no solution uses every piece`);
  json.solution = sol[0];
  write(json, `tutorial, ${res.solutions.length} solution(s), min ${res.minPieces} pieces, ${res.nodes} nodes`);
}

// The ECLIPSE levels are drawn by hand: their solved light writes a letter.
const lettered = new Set(LETTER_SPECS.map((s) => s.id));
for (const spec of LETTER_SPECS) {
  if (!want(spec.id)) continue;
  write(buildLetter(spec), `letter ${spec.letter}`);
}

for (const spec of [...SPECS, ...BONUS_SPECS]) {
  if (!want(spec.id) || lettered.has(spec.id)) continue;
  const t0 = Date.now();
  const g = best(spec);
  if (!g) {
    console.error(`level ${spec.id}: NO LEVEL FOUND`);
    process.exitCode = 1;
    continue;
  }
  write(g.json, `${g.nodes} nodes, refine ${g.refine}, ${((Date.now() - t0) / 1000).toFixed(1)} s`);
}
