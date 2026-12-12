import type { LevelJSON } from '../src/engine/level';

const ARROW = { N: '^', E: '>', S: 'v', W: '<' };

/** Text picture of a level with its solution (lowercase = solution piece). */
export function ascii(json: LevelJSON, withSolution = true): string {
  const g: string[][] = Array.from({ length: json.rows }, () => Array.from({ length: json.cols }, () => ' . '));
  for (const [x, y] of json.walls ?? []) g[y][x] = '###';
  for (const s of json.sources) g[s.at[1]][s.at[0]] = `${s.color}${ARROW[s.dir]} `;
  for (const t of json.targets) g[t.at[1]][t.at[0]] = `(${t.color})`;
  for (const t of json.crystals ?? []) g[t.at[1]][t.at[0]] = `<${t.color}>`;
  for (const [x, y] of json.darks ?? []) g[y][x] = '(.)';
  (json.portals ?? []).forEach((ends, i) => ends.forEach(([x, y]) => (g[y][x] = ` @${i}`)));
  (json.relays ?? []).forEach((r, i) => {
    g[r.at[1]][r.at[0]] = ` S${i}`;
    g[r.out[1]][r.out[0]] = `R${i}${ARROW[r.dir]}`;
  });
  const piece = (p: (typeof json.solution)[number], star: string) =>
    p.kind === 'mirror' ? ` ${p.o === '/' ? '/' : '\\'}${star}`
    : p.kind === 'mirror1' ? `m${p.r ?? 0}${star}`
    : p.kind === 'prism' ? ` p${star}`
    : p.kind === 'dichroic' ? `${p.o === '/' ? '/' : '\\'}${p.color}${star}`
    : `f${p.color}${star}`;
  for (const p of json.fixed ?? []) g[p.at[1]][p.at[0]] = p.turn ? piece(p, '~') : piece(p, ' ').toUpperCase();
  if (withSolution) {
    for (const p of json.solution) g[p.at[1]][p.at[0]] = piece(p, '*');
  }
  const inv = json.inventory.map((i) => `${i.n}x${i.kind}${i.color ? ' ' + i.color : ''}`).join(', ');
  return g.map((r) => r.join('')).join('\n') + `\n  inventory: ${inv}`;
}
