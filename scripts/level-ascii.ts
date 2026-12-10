import type { LevelJSON } from '../src/engine/level';

const ARROW = { N: '^', E: '>', S: 'v', W: '<' };

/** Text picture of a level with its solution (lowercase = solution piece). */
export function ascii(json: LevelJSON, withSolution = true): string {
  const g: string[][] = Array.from({ length: json.rows }, () => Array.from({ length: json.cols }, () => ' . '));
  for (const [x, y] of json.walls ?? []) g[y][x] = '###';
  for (const s of json.sources) g[s.at[1]][s.at[0]] = `${s.color}${ARROW[s.dir]} `;
  for (const t of json.targets) g[t.at[1]][t.at[0]] = `(${t.color})`;
  for (const t of json.crystals ?? []) g[t.at[1]][t.at[0]] = `<${t.color}>`;
  for (const p of json.fixed ?? []) g[p.at[1]][p.at[0]] = p.kind === 'mirror' ? ` ${p.o} ` : p.kind === 'mirror1' ? ` m${p.r ?? 0}` : p.kind === 'prism' ? ' P ' : ` F${p.color}`;
  if (withSolution) {
    for (const p of json.solution) g[p.at[1]][p.at[0]] = p.kind === 'mirror' ? ` ${p.o === '/' ? '/' : '\\'}*` : p.kind === 'mirror1' ? `m${p.r ?? 0}*` : p.kind === 'prism' ? ' p*' : `f${p.color}*`;
  }
  const inv = json.inventory.map((i) => `${i.n}x${i.kind}${i.color ? ' ' + i.color : ''}`).join(', ');
  return g.map((r) => r.join('')).join('\n') + `\n  inventory: ${inv}`;
}
