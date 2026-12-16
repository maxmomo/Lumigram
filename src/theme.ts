/**
 * Design tokens, "L'atelier de l'opticien": black anodised metal, brass, glass, velvet, paper.
 * Only the light (beams, bulbs) glows; the interface stays matte. The interface colours and fonts
 * live in style.css; this file keeps what the canvas needs as numbers (and the beam colours).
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
  /** Optical table: plate, its edge and top highlight, threaded holes and the ring round them, engraved marks. */
  table: number;
  tableEdge: number;
  tableHi: number;
  hole: number;
  holeRing: number;
  engraved: number;
  /** Brass, for what the player placed. */
  brass: number;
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
}

export const NIGHT: Theme = {
  name: 'night',
  bg: 0x0a0b0d,
  ink: 0x0d0f12,
  chalk: 0xede4cf,
  tileAlpha: 0.045,
  //      -   R         G         Y=R+G     B         M=R+B     C=G+B     W
  beam: [0x000000, 0xff4a3d, 0x43e08a, 0xffd24a, 0x4e8cff, 0xff3fa4, 0x35d4f0, 0xf4efe4],
  glowAlpha: 0.75,
  accent: 0xc9a15b,
  danger: 0xff5a6a,
  fault: 0xf4efe4,
  additive: true,
  wall: 0x1d2025,
  wallHi: 0xffffff,
  wallHiAlpha: 0.07,
  mirrorFrame: 0x5a6170,
  mirrorBlade: 0xd8e0ea,
  mirrorShine: 0xffffff,
  glass: 0xc9d3e3,
  glassEdge: 0xdfe6f0,
  glassMark: 0xffffff,
  filterFrame: 0x16181c,
  filterFrameLine: 0xc9a15b,
  bulbBase: 0xc9a15b,
  bulbBaseLine: 0x7a5c2a,
  bulbCap: 0xa8823f,
  table: 0x121417,
  tableEdge: 0x262a30,
  tableHi: 0x24272d,
  hole: 0x030405,
  holeRing: 0x1e2126,
  engraved: 0xa8936a,
  brass: 0xc9a15b,
  plate: 0xffffff,
  plateAlpha: 0.05,
  rivetAlpha: 0.35,
  night: 0x030405,
  moon: 0xede4cf,
  fibre: 0xd08a4c,
  relay: 0x9aa8b8,
};

export const DAY: Theme = {
  name: 'day',
  bg: 0xefe9dd,
  ink: 0xfbf8f1,
  chalk: 0x1e1a14,
  tileAlpha: 0.055,
  beam: [0x000000, 0xe03a2e, 0x10a85a, 0xe3a400, 0x3a6fe8, 0xe3328f, 0x08b2d4, 0x7a8594],
  glowAlpha: 0.32,
  accent: 0x87601f,
  danger: 0xe0364a,
  fault: 0x1e1a14,
  additive: false,
  wall: 0xb4a88f,
  wallHi: 0xffffff,
  wallHiAlpha: 0.45,
  mirrorFrame: 0x9aa3b0,
  mirrorBlade: 0x5f6e84,
  mirrorShine: 0xffffff,
  glass: 0x8aa0bd,
  glassEdge: 0x5f6e84,
  glassMark: 0x3b4658,
  filterFrame: 0xfbf8f1,
  filterFrameLine: 0x87601f,
  bulbBase: 0xc9a15b,
  bulbBaseLine: 0x7a5c2a,
  bulbCap: 0xa8823f,
  table: 0xf8f4eb,
  tableEdge: 0xd6ccb8,
  tableHi: 0xffffff,
  hole: 0x2b2620,
  holeRing: 0xd3c9b4,
  engraved: 0x715e3a,
  brass: 0xc9a15b,
  plate: 0x1e1a14,
  plateAlpha: 0.05,
  rivetAlpha: 0.28,
  night: 0x2b2620,
  moon: 0xefe9dd,
  fibre: 0xa8622a,
  relay: 0x5c6b7c,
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
  ['', 'r', 'g', 'y', 'b', 'm', 'c', 'w'].forEach((n, i) => i && s.setProperty(`--beam-${n}`, hex(t.beam[i])));
  s.setProperty('--danger', hex(t.danger));
  s.setProperty('--fibre', hex(t.fibre));
  s.setProperty('--relay', hex(t.relay));
  s.setProperty('--moon', hex(t.moon));
  s.setProperty('--night-glass', hex(t.night));
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', hex(t.bg));
}
