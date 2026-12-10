/**
 * Why does a level spec fail to generate? Tries SEEDS seeds and counts the rejection reasons.
 *   SEEDS=60 npx tsx scripts/gen-stats.ts 27 28
 */
import { generate, failStats } from './level-gen';
import { SPECS } from './level-specs';

for (const id of process.argv.slice(2).map(Number)) {
  failStats.clear();
  const spec = SPECS.find((s) => s.id === id);
  if (!spec) continue;
  let ok = 0;
  const seeds = Number(process.env.SEEDS ?? 100);
  for (let seed = 1; seed <= seeds; seed++) if (generate(spec, seed)) ok++;
  const reasons = [...failStats.entries()].sort((a, b) => b[1] - a[1]).map(([why, n]) => `${why}: ${n}`);
  console.log(`level ${id}: ${ok}/${seeds} ok · ${reasons.join(' · ')}`);
}
