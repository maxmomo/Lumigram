/**
 * Board elements as the player sees them: SVG icons (tray, info bubble, "new element" card)
 * and what each one does. The shapes match the Pixi drawing in render/board.ts: both are laid
 * out in a 40-unit box centred on (20, 20).
 *
 * Visual language: everyday objects, so each role reads at a glance.
 * - Emitter: a lamp aimed where the beam goes, its front lit, a cone of light coming out.
 * - Receiver: a light bulb, off until it gets its exact colour (recipe dots in the glass).
 * - Gate: a hoop of the required colour the light must go through.
 * - Wall: bricks.
 * - Mirror: a silver blade in a frame, the same on both faces. Single-sided mirror: blue face, solid rounded back.
 * - Prism: a glass block with a "T" (one beam in, two out to the sides).
 * - Filter: a pane of coloured glass in a frame.
 * - Dichroic mirror: a coloured glass blade (only its colour bounces, the rest goes through).
 * - Bulb to keep dark: dark glass with a crescent moon.
 * - Optical fibre: a copper socket at each end, dots for the pair.
 * - Relay: a photocell, and the projector it powers (same dots).
 * - Pre-placed piece that turns: a plate with a curved arrow.
 */
import { COLOR_MASK, MASK_NAME, type LevelJSON, type PieceKind } from '../engine/level';
import { t, type Key } from '../i18n';

export type ElementKind = 'source' | 'target' | 'mix' | 'wall' | 'crystal' | 'dark' | 'portal' | 'relay' | 'turn' | PieceKind;

const BEAM_CSS = ['', 'var(--beam-r)', 'var(--beam-g)', 'var(--beam-y)', 'var(--beam-b)', 'var(--beam-m)', 'var(--beam-c)', 'var(--beam-w)'];
/** Element bodies: dark on the night page, light on the day page (as on the board). */
const DARK = 'var(--el-ink)';
/** Recipe dots: slot of each primary (R top, G bottom-right, B bottom-left). */
/** Radius of the colour dot inside bulbs and rings. */
export const DOT_R = 3.6;
/** Receiver bulb: glass radius and centre offset (the screw base sits below). */
export const BULB_R = 11.5;
export const BULB_DY = -2.5;

const wrap = (body: string) => `<svg viewBox="0 0 40 40" aria-hidden="true">${body}</svg>`;

/** Recipe dots: the primaries a colour is made of. */
function dotSvg(mask: number, cx: number, cy: number): string {
  const col = BEAM_CSS[mask];
  return `<circle cx="${cx}" cy="${cy}" r="${DOT_R}" fill="${col}" fill-opacity=".35" stroke="${col}" stroke-width="1.2"/>`;
}

/** Icon of an element. `color` is a mask; `dir` the emitter direction (0-3) or mirror turn. */
export function elementSvg(kind: ElementKind, color = 0, dir = 0): string {
  const col = BEAM_CSS[color] || '#fff';
  switch (kind) {
    case 'source':
      // Drawn aimed east, then turned (N = -90°).
      return wrap(
        `<g transform="rotate(${dir * 90 - 90} 20 20)">` +
        `<path d="M21 13 40 7.5V32.5L21 27Z" fill="${col}" fill-opacity=".13"/>` +
        `<path d="M21 16.5 40 15V25L21 23.5Z" fill="${col}" fill-opacity=".2"/>` +
        `<path d="M3 12H21V28H3Z" fill="${DARK}" stroke="${col}" stroke-width="2.2" stroke-linejoin="round"/>` +
        `<path d="M7 15.5v9M10 15.5v9M13 15.5v9" stroke="${col}" stroke-opacity=".5" stroke-width="1.6" stroke-linecap="round"/>` +
        `<path d="M21 13V27" stroke="${col}" stroke-width="4" stroke-linecap="round"/></g>`,
      );
    case 'target':
      return wrap(
        `<rect x="14.5" y="29" width="11" height="7" fill="#77777f"/>` +
        `<path d="M14.5 31.5h11M14.5 34h11" stroke="#2e2e34" stroke-width="1.3"/>` +
        `<rect x="17.4" y="36" width="5.2" height="2.8" rx="1" fill="#55555d"/>` +
        `<circle cx="20" cy="17.5" r="${BULB_R}" fill="${DARK}"/>` +
        `<circle cx="20" cy="17.5" r="${BULB_R}" fill="${col}" fill-opacity=".12" stroke="${col}" stroke-width="2.2"/>` +
        `<path d="M11.98 15.44A8.28 8.28 0 0 1 17.94 9.48" fill="none" stroke="#fff" stroke-opacity=".35" stroke-width="1.6" stroke-linecap="round"/>` +
        dotSvg(color, 20, 17.5),
      );
    case 'crystal':
      return wrap(
        `<circle cx="20" cy="20" r="11.5" fill="${col}" fill-opacity=".08"/>` +
        `<circle cx="20" cy="20" r="15" fill="none" stroke="${col}" stroke-width="4"/>` +
        `<circle cx="20" cy="20" r="15" fill="none" stroke="#fff" stroke-opacity=".35" stroke-width="1"/>` +
        dotSvg(color, 20, 20),
      );
    case 'wall':
      return wrap(
        `<rect x="1.5" y="1.5" width="37" height="37" rx="2.4" fill="var(--el-wall)"/>` +
        `<path d="M1.5 13.83h37M1.5 26.17h37M20 1.5v12.33M10.75 13.83v12.34M29.25 13.83v12.34M20 26.17v12.33" stroke="var(--bg)" stroke-width="1.8"/>` +
        `<path d="M3.5 3.7h33M3.5 16h33M3.5 28.4h33" stroke="#fff" stroke-opacity=".07" stroke-width="1.2"/>`,
      );
    case 'mirror':
      return wrap(
        `<path d="M10 30 30 10" stroke="var(--el-mirror-frame)" stroke-width="8" stroke-linecap="round"/>` +
        `<path d="M10 30 30 10" stroke="#cde6f0" stroke-width="4" stroke-linecap="round"/>` +
        `<path d="M12 28 28 12" stroke="#fff" stroke-width="1.2" stroke-linecap="round"/>`,
      );
    case 'mirror1':
      // r = 0: '/' with the bright face up-left; the rest is the same drawing turned.
      return wrap(
        `<g transform="rotate(${dir * 90} 20 20)">` +
        `<path d="M10 30A14.14 14.14 0 0 0 30 10Z" fill="#55535e" stroke="#8f8c9c" stroke-width="1.4" stroke-linejoin="round"/>` +
        `<path d="M10 30 30 10" stroke="#2bb8ee" stroke-width="5" stroke-linecap="round"/>` +
        `<path d="M11.5 27.5 27.5 11.5" stroke="#e8fbff" stroke-width="1.4" stroke-linecap="round"/></g>`,
      );
    case 'prism':
      // A beam splitter: a diamond of mirrors (the kind stays 'prism' in the level files).
      return wrap(
        `<path d="M20 7.5 32.5 20 20 32.5 7.5 20Z" fill="var(--el-glass)" fill-opacity="var(--el-glass-a)" stroke="var(--el-mirror-frame)" stroke-width="4.4"/>` +
        `<path d="M20 7.5 32.5 20 20 32.5 7.5 20Z" fill="none" stroke="#cde6f0" stroke-width="2.2"/>` +
        `<path d="M12 17.5 17.5 12" stroke="#fff" stroke-opacity=".9" stroke-width="1.2" stroke-linecap="round"/>` +
        `<path d="M20 27.5v-7M14 20.5h12M16.1 18.4 14 20.5l2.1 2.1M23.9 18.4l2.1 2.1-2.1 2.1" fill="none" stroke="var(--el-glass-mark)" stroke-opacity=".9" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/>`,
      );
    case 'rainbow':
      // The true prism: a triangle of glass, white in, a fan of colours out.
      return wrap(
        `<path d="M3 20.5h9" stroke="var(--text)" stroke-opacity=".8" stroke-width="1.8" stroke-linecap="round"/>` +
        `<path d="M20 7 32 29H8Z" fill="var(--el-glass)" fill-opacity="var(--el-glass-a)" stroke="var(--el-glass-edge)" stroke-width="2.2" stroke-linejoin="round"/>` +
        `<path d="M18.3 11.5 12.3 22.5" stroke="#fff" stroke-opacity=".5" stroke-width="1.3" stroke-linecap="round"/>` +
        `<path d="M26.5 17.5 37 13.5" stroke="var(--beam-r)" stroke-width="1.8" stroke-linecap="round"/>` +
        `<path d="M27.5 20 37.5 20" stroke="var(--beam-g)" stroke-width="1.8" stroke-linecap="round"/>` +
        `<path d="M26.5 22.5 37 26.5" stroke="var(--beam-b)" stroke-width="1.8" stroke-linecap="round"/>`,
      );
    case 'filter':
      return wrap(
        `<rect x="7.5" y="7.5" width="25" height="25" rx="4" fill="var(--el-filter)" stroke="var(--el-filter-line)" stroke-width="1.2"/>` +
        `<rect x="11" y="11" width="18" height="18" rx="2" fill="${col}" fill-opacity=".55" stroke="${col}" stroke-width="1.4"/>` +
        `<path d="M14 21 21 14" stroke="#fff" stroke-opacity=".5" stroke-width="1.6" stroke-linecap="round"/>`,
      );
    case 'dichroic':
      return wrap(
        `<g transform="rotate(${dir * 90} 20 20)">` +
        `<path d="M10 30 30 10" stroke="var(--el-mirror-frame)" stroke-width="8" stroke-linecap="round"/>` +
        `<path d="M10 30 30 10" stroke="${col}" stroke-width="5" stroke-linecap="round"/>` +
        `<path d="M12 28 28 12" stroke="#fff" stroke-opacity=".75" stroke-width="1.2" stroke-linecap="round"/>` +
        `<path d="M13.7 22.6l3.7 3.7M18.2 18.2l3.6 3.6M22.6 13.7l3.7 3.7" stroke="var(--el-mirror-frame)" stroke-width="1.3" stroke-linecap="round"/></g>`,
      );
    case 'dark':
      return wrap(
        `<rect x="14.5" y="29" width="11" height="7" fill="#77777f"/>` +
        `<path d="M14.5 31.5h11M14.5 34h11" stroke="#2e2e34" stroke-width="1.3"/>` +
        `<rect x="17.4" y="36" width="5.2" height="2.8" rx="1" fill="#55555d"/>` +
        `<circle cx="20" cy="17.5" r="${BULB_R}" fill="var(--night-glass)" stroke="var(--text)" stroke-opacity=".55" stroke-width="2.2"/>` +
        `<path d="M22.8 12.7A5.6 5.6 0 1 0 22.8 22.3 5.2 5.2 0 0 1 22.8 12.7Z" fill="var(--moon)"/>`,
      );
    case 'portal':
      return wrap(
        `<circle cx="20" cy="20" r="14" fill="${DARK}" stroke="var(--fibre)" stroke-width="3"/>` +
        `<circle cx="20" cy="20" r="8.5" fill="var(--fibre)" fill-opacity=".18" stroke="var(--fibre)" stroke-width="1.4"/>` +
        `<circle cx="20" cy="20" r="3" fill="var(--fibre)"/>` +
        `<circle cx="20" cy="36.5" r="1.5" fill="var(--fibre)"/>`,
      );
    case 'relay':
      return wrap(
        `<rect x="2" y="8" width="17" height="17" rx="3" fill="${DARK}" stroke="var(--relay)" stroke-width="2"/>` +
        `<path d="M7.7 10.5v12M13.3 10.5v12M4.5 13.8h12M4.5 19.3h12" stroke="var(--relay)" stroke-opacity=".6" stroke-width="1"/>` +
        `<path d="M19 16.5h4" stroke="var(--relay)" stroke-width="1.4" stroke-dasharray="1.5 1.5"/>` +
        `<path d="M24 22h11v12H24Z" fill="${DARK}" stroke="var(--relay)" stroke-width="2" stroke-linejoin="round"/>` +
        `<path d="M24 23v10" stroke="var(--relay)" stroke-width="3.4" stroke-linecap="round" stroke-opacity=".6"/>` +
        `<circle cx="10.5" cy="31" r="1.4" fill="var(--relay)"/><circle cx="29.5" cy="38" r="1.4" fill="var(--relay)"/>`,
      );
    case 'turn':
      return wrap(
        `<rect x="4" y="4" width="32" height="32" rx="4.5" fill="var(--text)" fill-opacity=".06"/>` +
        `<path d="M10 30 30 10" stroke="var(--el-mirror-frame)" stroke-width="7" stroke-linecap="round"/>` +
        `<path d="M10 30 30 10" stroke="#cde6f0" stroke-width="3.6" stroke-linecap="round"/>` +
        `<path d="M35 17.5A15.5 15.5 0 0 1 28 33" fill="none" stroke="var(--accent)" stroke-width="2" stroke-linecap="round"/>` +
        `<path d="M24.8 31.6 29.6 34.6 30.4 29.2Z" fill="var(--accent)"/>`,
      );
    case 'mix':
      return wrap(
        `<g style="mix-blend-mode:screen"><circle cx="15" cy="20" r="9" fill="var(--beam-r)" fill-opacity=".85"/>` +
        `<circle cx="25" cy="20" r="9" fill="var(--beam-b)" fill-opacity=".85"/></g>`,
      );
  }
}

const popcount = (m: number) => (m & 1) + ((m >> 1) & 1) + ((m >> 2) & 1);

/** Tray icon of a piece. */
export function pieceSvg(kind: PieceKind, color = 0): string {
  return elementSvg(kind, color, 0);
}

/** "magenta (red + blue)". */
/**
 * Name of a colour, with what it is made of: the beams that compose it in this level when
 * given (e.g. "blanc (bleu + jaune)"), else its primaries.
 */
export function colorLabel(mask: number, made: number[] = []): string {
  const name = t(`coul_${MASK_NAME[mask]}` as Key);
  if (popcount(mask) < 2) return name;
  const from = made.length >= 2 ? made : [1, 2, 4].filter((p) => mask & p);
  return `${name} (${from.map((p) => t(`coul_${MASK_NAME[p]}` as Key)).join(' + ')})`;
}

const TITLE: Record<ElementKind, Key> = {
  source: 'el_source', target: 'el_target', mix: 'el_mix', wall: 'el_wall', crystal: 'el_crystal',
  mirror: 'miroir', mirror1: 'el_mirror1', prism: 'prisme', filter: 'filtre',
  dichroic: 'el_dichroic', dark: 'el_dark', portal: 'el_portal', relay: 'el_relay', turn: 'el_turn', rainbow: 'el_rainbow',
};
const TEXT: Record<ElementKind, Key> = {
  source: 'd_source', target: 'd_target', mix: 'd_mix', wall: 'd_wall', crystal: 'd_crystal',
  mirror: 'd_mirror', mirror1: 'd_mirror1', prism: 'd_prism', filter: 'd_filter',
  dichroic: 'd_dichroic', dark: 'd_dark', portal: 'd_portal', relay: 'd_relay', turn: 'd_turn', rainbow: 'd_rainbow',
};

export function elementTitle(kind: ElementKind): string {
  return t(TITLE[kind]);
}

/** One sentence on what the element does (with its colour). */
export function elementText(kind: ElementKind, color = 0, made: number[] = []): string {
  return t(TEXT[kind], { c: color ? colorLabel(color, made) : '' });
}

/** The elements a level uses, in teaching order, with a representative colour. */
export function levelElements(json: LevelJSON): { kind: ElementKind; color: number; dir: number }[] {
  const out: { kind: ElementKind; color: number; dir: number }[] = [];
  const add = (kind: ElementKind, color = 0, dir = 0) => {
    if (!out.some((e) => e.kind === kind)) out.push({ kind, color, dir });
  };
  const s0 = json.sources[0];
  add('source', COLOR_MASK[s0.color], ['N', 'E', 'S', 'W'].indexOf(s0.dir));
  add('target', COLOR_MASK[json.targets[0].color]);
  const mixed = json.targets.find((x) => popcount(COLOR_MASK[x.color]) > 1 && json.sources.every((s) => s.color !== x.color));
  if (mixed) add('mix');
  if (json.walls?.length) add('wall');
  if (json.crystals?.length) add('crystal', COLOR_MASK[json.crystals[0].color]);
  const pieces = [...(json.fixed ?? []), ...json.inventory.map((i) => ({ kind: i.kind, color: i.color }))];
  for (const k of ['mirror', 'mirror1', 'prism', 'filter', 'dichroic', 'rainbow'] as const) {
    const p = pieces.find((x) => x.kind === k);
    if (p) add(k, p.color ? COLOR_MASK[p.color] : 0);
  }
  if (json.darks?.length) add('dark');
  if (json.portals?.length) add('portal');
  if (json.relays?.length) add('relay');
  if (json.fixed?.some((p) => p.turn)) add('turn');
  return out;
}
