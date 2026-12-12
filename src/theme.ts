/**
 * Design tokens. "Sobre et net": one typeface (Manrope), thin rules, sentence case. Only the
 * light glows; the interface stays matte and quiet.
 * Two themes share every shape: Night (matte black, the original) and Day (warm paper, deeper
 * beam colours so they read on a light page, glows blended normally instead of added).
 * The canvas renderer reads the numeric colours, the HTML UI reads the CSS variables written
 * by applyTheme() (and the `day` class on <html> for the few rules that differ).
 */
export type ThemeName = 'night' | 'day';
/** What the player picked in the settings: a theme, or follow the system. */
export type ThemePref = ThemeName | 'auto';

export interface Theme {
  name: ThemeName;
  /** Page colour (behind everything). */
  bg: number;
  /** Element bodies (projectors, glass of an unlit bulb). */
  ink: number;
  /** Board marks (tiles, outlines, empty recipe slots, drop marker). */
  chalk: number;
  /** Opacity of the board tiles. */
  tileAlpha: number;
  /** Beam colour for each RGB mask (index 1..7: R, G, Y, B, M, C, W). */
  beam: readonly number[];
  /** Opacity of the soft glow around beams (the bright line and core stay). */
  glowAlpha: number;
  /** The one accent (hint, stars, selection). */
  accent: number;
  danger: number;
  /** Fail marker on the board (never red: red is a light colour). */
  fault: number;
  /** Additive blending for glows (on a dark page only). */
  additive: boolean;
  /** Bricks, and the highlight along their top. */
  wall: number;
  wallHi: number;
  wallHiAlpha: number;
  /** Mirror: frame, blade, shine. */
  mirrorFrame: number;
  mirrorBlade: number;
  mirrorShine: number;
  /** Prism: glass, edge, marks. */
  glass: number;
  glassEdge: number;
  glassMark: number;
  /** Filter frame. */
  filterFrame: number;
  filterFrameLine: number;
  /** Bulb screw base. */
  bulbBase: number;
  bulbBaseLine: number;
  bulbCap: number;
  /** Plate under pre-placed pieces, and its rivets. */
  plate: number;
  plateAlpha: number;
  rivetAlpha: number;
  /** Bulb that must stay dark: its glass, its moon. */
  night: number;
  moon: number;
  /** Optical fibre ends, relays (sensor and projector): colours that are not light colours. */
  fibre: number;
  relay: number;
  text: string;
  textDim: string;
  paper: string;
  inkText: string;
  fontTitle: string;
  fontBody: string;
}

const FONT = "'Manrope', system-ui, sans-serif";

export const NIGHT: Theme = {
  name: 'night',
  bg: 0x0b0b0d,
  ink: 0x16161a,
  chalk: 0xf2f1ec,
  tileAlpha: 0.045,
  //      -   R         G         Y=R+G     B         M=R+B     C=G+B     W
  beam: [0x000000, 0xff3b5c, 0x3dff8b, 0xffe03d, 0x4d7bff, 0xff4dff, 0x2ee6ff, 0xffffff],
  glowAlpha: 0.75,
  accent: 0xf5c451,
  danger: 0xff5a6a,
  fault: 0xffffff,
  additive: true,
  wall: 0x3a3236,
  wallHi: 0xffffff,
  wallHiAlpha: 0.07,
  mirrorFrame: 0x50606c,
  mirrorBlade: 0xcde6f0,
  mirrorShine: 0xffffff,
  glass: 0xbfe6ff,
  glassEdge: 0xe6f7ff,
  glassMark: 0xffffff,
  filterFrame: 0x2e2e36,
  filterFrameLine: 0x6a6a76,
  bulbBase: 0x77777f,
  bulbBaseLine: 0x2e2e34,
  bulbCap: 0x55555d,
  plate: 0xffffff,
  plateAlpha: 0.05,
  rivetAlpha: 0.35,
  night: 0x030304,
  moon: 0xd9def5,
  fibre: 0xd08a4c,
  relay: 0x9aa8b8,
  text: '#f2f1ec',
  textDim: '#8c8c94',
  paper: '#f2f1ec',
  inkText: '#0b0b0d',
  fontTitle: FONT,
  fontBody: FONT,
};

export const DAY: Theme = {
  name: 'day',
  bg: 0xf3efe6,
  ink: 0xfbf9f4,
  chalk: 0x1d1c22,
  tileAlpha: 0.055,
  beam: [0x000000, 0xf0284a, 0x10b862, 0xf0ad00, 0x2f62ff, 0xd631d6, 0x08b2d4, 0xa49eb8],
  glowAlpha: 0.32,
  accent: 0xd9940b,
  danger: 0xe0364a,
  fault: 0x1d1c22,
  additive: false,
  wall: 0xcfc3b6,
  wallHi: 0xffffff,
  wallHiAlpha: 0.45,
  mirrorFrame: 0x71838f,
  mirrorBlade: 0xdcedf4,
  mirrorShine: 0xffffff,
  glass: 0x8ccbea,
  glassEdge: 0x4f7a91,
  glassMark: 0x2f4b5b,
  filterFrame: 0xe6e0d6,
  filterFrameLine: 0xa69f94,
  bulbBase: 0xa9a9b1,
  bulbBaseLine: 0x6c6c74,
  bulbCap: 0x8a8a92,
  plate: 0x1d1c22,
  plateAlpha: 0.05,
  rivetAlpha: 0.28,
  night: 0x2b2a33,
  moon: 0xf3efe6,
  fibre: 0xa8622a,
  relay: 0x5c6b7c,
  text: '#1d1c22',
  textDim: '#6c6976',
  paper: '#1d1c22',
  inkText: '#f6f3ec',
  fontTitle: FONT,
  fontBody: FONT,
};

/** The theme in use (a live binding: importers always see the current one). */
export let theme: Theme = NIGHT;

/** Night or Day for a preference ('auto' follows the system). */
export function resolveTheme(pref: ThemePref | undefined): ThemeName {
  if (pref === 'day' || pref === 'night') return pref;
  if (pref === 'auto' && typeof matchMedia === 'function' && matchMedia('(prefers-color-scheme: light)').matches) return 'day';
  return 'night';
}

export function setTheme(name: ThemeName): void {
  theme = name === 'day' ? DAY : NIGHT;
  applyTheme(theme);
}

export const hex = (c: number): string => `#${c.toString(16).padStart(6, '0')}`;

export function applyTheme(t: Theme = theme): void {
  const root = document.documentElement;
  root.classList.toggle('day', t.name === 'day');
  const s = root.style;
  s.setProperty('--bg', hex(t.bg));
  s.setProperty('--ink', hex(t.ink));
  s.setProperty('--accent', hex(t.accent));
  ['', 'r', 'g', 'y', 'b', 'm', 'c', 'w'].forEach((n, i) => i && s.setProperty(`--beam-${n}`, hex(t.beam[i])));
  s.setProperty('--danger', hex(t.danger));
  s.setProperty('--fibre', hex(t.fibre));
  s.setProperty('--relay', hex(t.relay));
  s.setProperty('--moon', hex(t.moon));
  s.setProperty('--night-glass', hex(t.night));
  s.setProperty('--text', t.text);
  s.setProperty('--text-dim', t.textDim);
  s.setProperty('--paper', t.paper);
  s.setProperty('--ink-text', t.inkText);
  s.setProperty('--font-title', t.fontTitle);
  s.setProperty('--font-body', t.fontBody);
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', hex(t.bg));
}
