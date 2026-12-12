/**
 * "Atelier de lumière": the interface is made of the game's own objects.
 * - Lives are bulbs: a lost life is a bulb that flickers and burns out.
 * - The level map is a string of bulbs, one string per chapter, lit in each level's colour once solved.
 * - The home screen is a small scene: two projectors light one bulb, which then lights the title.
 * - The win screen lights the level's bulbs one by one.
 *
 * Everything is inline SVG; the CSS only animates transform and opacity. Only the light glows:
 * bulbs and beams carry a soft halo, never the interface.
 */
import { COLOR_MASK, type LevelJSON } from '../engine/level';
import { elementSvg } from './elements';

/** CSS colour of each RGB mask (same variables as the board). */
export const BEAM_CSS = ['', 'var(--beam-r)', 'var(--beam-g)', 'var(--beam-y)', 'var(--beam-b)', 'var(--beam-m)', 'var(--beam-c)', 'var(--beam-w)'];

const bits = (m: number) => (m & 1) + ((m >> 1) & 1) + ((m >> 2) & 1);

/** The colour a level's bulb takes on the map: its richest target (a mix reads best), else the first. */
export function levelColor(json: LevelJSON): number {
  let best = 0;
  for (const t of json.targets) {
    const m = COLOR_MASK[t.color];
    if (bits(m) > bits(best)) best = m;
  }
  return best || 7;
}

/**
 * A hanging light bulb, 40 × 48 units: glass on top, screw base below.
 * Layers: `.b-glow` (halo) and `.b-on` (lit glass) are shown by the parent's `on` class;
 * `.b-fil` is the filament, visible while off.
 */
export function bulbSvg(color: string): string {
  return (
    `<svg viewBox="0 0 40 48" aria-hidden="true" style="--c:${color}">` +
    `<g class="b-glow"><circle cx="20" cy="17" r="19" fill="var(--c)" opacity=".1"/><circle cx="20" cy="17" r="14.5" fill="var(--c)" opacity=".16"/></g>` +
    `<rect x="15" y="27.5" width="10" height="8" rx="1" fill="#6c6c74"/>` +
    `<path d="M15 30.2h10M15 32.9h10" stroke="#2a2a30" stroke-width="1.2"/>` +
    `<rect x="17.3" y="35.5" width="5.4" height="3.2" rx="1.2" fill="#4a4a52"/>` +
    `<circle cx="20" cy="17" r="11.5" fill="var(--bulb-glass)" stroke="var(--bulb-rim)" stroke-width="1.6"/>` +
    `<path class="b-fil" d="M16 19.5l1.4-3 1.3 3 1.3-3 1.3 3 1.3-3 1.4 3M16 19.5v6M24 19.5v6" fill="none" stroke="var(--bulb-fil)" stroke-width="1" stroke-linejoin="round"/>` +
    `<g class="b-on"><circle cx="20" cy="17" r="11.5" fill="var(--c)"/><circle cx="20" cy="17" r="6" fill="#fff" opacity=".55"/></g>` +
    `<path d="M12.6 14.2a8 8 0 0 1 5.2-5.4" fill="none" stroke="#fff" stroke-opacity=".4" stroke-width="1.5" stroke-linecap="round"/>` +
    `</svg>`
  );
}

/**
 * Home scene (240 × 210): a red projector on the left and a blue one on top light a bulb magenta,
 * the game's rule in one picture. The beams grow, the bulb lights, then the title (see .scene in CSS).
 */
export function homeSceneSvg(): string {
  const beam = (d: string, color: string, cls: string) =>
    `<g class="beam ${cls}" stroke="${color}" stroke-linecap="round" fill="none">` +
    `<path d="${d}" stroke-width="16" opacity=".07"/><path d="${d}" stroke-width="7" opacity=".18"/>` +
    `<path d="${d}" stroke-width="2.6"/><path d="${d}" stroke="#fff" stroke-width=".9" opacity=".8"/></g>`;
  return (
    `<svg viewBox="0 0 240 210" aria-hidden="true">` +
    beam('M44 132H160', 'var(--beam-r)', 'beam-h') +
    beam('M176 44V116', 'var(--beam-b)', 'beam-v') +
    `<svg x="2" y="110" width="44" height="44" viewBox="0 0 40 40" class="proj">${inner(elementSvg('source', 1, 1))}</svg>` +
    `<svg x="154" y="2" width="44" height="44" viewBox="0 0 40 40" class="proj">${inner(elementSvg('source', 4, 2))}</svg>` +
    `<svg x="146" y="106.5" width="60" height="72" viewBox="0 0 40 48" class="scene-bulb" style="--c:var(--beam-m)">${inner(bulbSvg('var(--beam-m)'))}</svg>` +
    `</svg>`
  );
}

/** Body of an <svg> string, to nest it in another one. */
function inner(svg: string): string {
  return svg.replace(/^<svg[^>]*>/, '').replace(/<\/svg>$/, '');
}

/** The wire of one string of `n` bulbs, in a 600 × 40 box stretched to the row width. */
export function wireSvg(n: number): string {
  const x = (i: number) => ((i + 0.5) / n) * 600;
  const y = 22;
  let d = `M0 6Q${x(0) / 2} ${y + 6} ${x(0)} ${y}`;
  for (let i = 1; i < n; i++) d += `Q${(x(i - 1) + x(i)) / 2} ${y + 16} ${x(i)} ${y}`;
  d += `Q${(x(n - 1) + 600) / 2} ${y + 6} 600 6`;
  return `<svg viewBox="0 0 600 40" preserveAspectRatio="none" aria-hidden="true"><path d="${d}" fill="none" stroke="var(--wire)" stroke-width="1.5" vector-effect="non-scaling-stroke"/></svg>`;
}

/** Chapters of the map: six levels each (one string of bulbs), named after what they teach. */
export const CHAPTERS = [
  { from: 1, to: 6, key: 'chap_1' },
  { from: 7, to: 12, key: 'chap_2' },
  { from: 13, to: 18, key: 'chap_3' },
  { from: 19, to: 24, key: 'chap_4' },
  { from: 25, to: 30, key: 'chap_5' },
  { from: 31, to: 36, key: 'chap_6' },
  { from: 37, to: 42, key: 'chap_7' },
  { from: 43, to: 48, key: 'chap_8' },
  { from: 49, to: 54, key: 'chap_9' },
  { from: 55, to: 60, key: 'chap_10' },
  { from: 61, to: 66, key: 'chap_11' },
  { from: 67, to: 72, key: 'chap_12' },
  { from: 73, to: 78, key: 'chap_13' },
  { from: 79, to: 84, key: 'chap_14' },
  { from: 85, to: 90, key: 'chap_15' },
  { from: 91, to: 96, key: 'chap_16' },
  { from: 97, to: 102, key: 'chap_17' },
  { from: 103, to: 108, key: 'chap_18' },
  { from: 109, to: 114, key: 'chap_19' },
  { from: 115, to: 120, key: 'chap_20' },
  { from: 121, to: 126, key: 'chap_21' },
  { from: 127, to: 132, key: 'chap_22' },
  { from: 133, to: 138, key: 'chap_23' },
  { from: 139, to: 144, key: 'chap_24' },
  { from: 145, to: 150, key: 'chap_25' },
  { from: 151, to: 156, key: 'chap_26' },
  { from: 157, to: 162, key: 'chap_27' },
  { from: 163, to: 168, key: 'chap_28' },
  { from: 169, to: 174, key: 'chap_29' },
  { from: 175, to: 180, key: 'chap_30' },
] as const;
