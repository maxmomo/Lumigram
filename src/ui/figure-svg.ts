import { compileLevel, neighbour, Cell, type LevelJSON } from '../engine/level';
import { createBeams, propagate } from '../engine/beams';
import { hex, theme } from '../theme';

/**
 * The solved level as a glowing SVG (win screen, home screen): the light paths of the
 * solution, the sources and the lit targets. Neon without CSS filters: wide faint strokes
 * under a coloured line and a white core.
 */
export function figureSvg(json: LevelJSON): string {
  const L = compileLevel({ ...json, fixed: [...(json.fixed ?? []), ...json.solution], inventory: [] });
  const B = createBeams(L);
  propagate(L, L.type, L.param, B);
  const byColor = new Map<number, string[]>();
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  const grow = (x: number, y: number) => {
    minX = Math.min(minX, x); maxX = Math.max(maxX, x);
    minY = Math.min(minY, y); maxY = Math.max(maxY, y);
  };
  for (let e = 0; e < L.cells * 4; e++) {
    const m = B.out[e];
    if (!m) continue;
    const c = e >> 2;
    const d = e & 3;
    const x0 = (c % L.cols) + 0.5;
    const y0 = Math.floor(c / L.cols) + 0.5;
    const nc = neighbour(L, c, d);
    const half = nc < 0 || L.type[nc] === Cell.Wall || L.type[nc] === Cell.Source;
    const k = half ? 0.5 : 1;
    const x1 = x0 + [0, 1, 0, -1][d] * k;
    const y1 = y0 + [-1, 0, 1, 0][d] * k;
    grow(x0, y0);
    grow(x1, y1);
    const list = byColor.get(m) ?? [];
    list.push(`M${x0} ${y0}L${x1} ${y1}`);
    byColor.set(m, list);
  }
  const w = 0.09;
  const paths = [...byColor.entries()]
    .map(([m, segs]) => {
      const d = segs.join('');
      const col = hex(theme.beam[m]);
      return (
        `<g stroke="${col}" stroke-linecap="round" fill="none">` +
        `<path d="${d}" stroke-width="${w * 6}" opacity=".08"/>` +
        `<path d="${d}" stroke-width="${w * 3}" opacity=".2"/>` +
        `<path d="${d}" stroke-width="${w}"/></g>` +
        `<path d="${d}" stroke="#fff" stroke-width="${w * 0.32}" stroke-linecap="round" opacity=".85" fill="none"/>`
      );
    })
    .join('');
  const dots: string[] = [];
  for (let i = 0; i < L.targetCell.length; i++) {
    const c = L.targetCell[i];
    const col = hex(theme.beam[L.targetColor[i]]);
    const x = (c % L.cols) + 0.5;
    const y = Math.floor(c / L.cols) + 0.5;
    dots.push(`<circle cx="${x}" cy="${y}" r=".5" fill="${col}" opacity=".18"/><circle cx="${x}" cy="${y}" r=".26" fill="${col}"/><circle cx="${x}" cy="${y}" r=".1" fill="#fff"/>`);
  }
  for (let i = 0; i < L.sourceCell.length; i++) {
    const c = L.sourceCell[i];
    const col = hex(theme.beam[L.sourceColor[i]]);
    dots.push(`<circle cx="${(c % L.cols) + 0.5}" cy="${Math.floor(c / L.cols) + 0.5}" r=".2" fill="none" stroke="${col}" stroke-width=".07"/>`);
  }
  // Square view box around the lit paths.
  if (!Number.isFinite(minX)) grow(L.cols / 2, L.rows / 2);
  const span = Math.max(maxX - minX, maxY - minY, 2) + 1.2;
  const cx = (minX + maxX) / 2;
  const cy = (minY + maxY) / 2;
  const vb = `${cx - span / 2} ${cy - span / 2} ${span} ${span}`;
  return `<svg viewBox="${vb}" fill="none" aria-hidden="true">${paths}${dots.join('')}</svg>`;
}
