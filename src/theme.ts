/**
 * Design tokens. "Sobre et net": matte black, one typeface (Manrope), thin rules, sentence
 * case. Only the light glows; the interface stays matte and quiet.
 * The canvas renderer reads the numeric colours, the HTML UI reads the CSS variables
 * written by applyTheme().
 */
export interface Theme {
  name: 'sobre';
  /** Page colour (behind everything). */
  bg: number;
  /** Element bodies and walls. */
  ink: number;
  /** Board marks (grid dots, outlines). */
  chalk: number;
  /** Beam colour for each RGB mask (index 1..7: R, G, Y, B, M, C, W). */
  beam: readonly number[];
  /** The one accent (hint, stars, selection). */
  accent: number;
  danger: number;
  fault: number;
  text: string;
  textDim: string;
  paper: string;
  inkText: string;
  /** Additive blending for glows. */
  additive: boolean;
  fontTitle: string;
  fontBody: string;
}

export const SOBRE: Theme = {
  name: 'sobre',
  bg: 0x0b0b0d,
  ink: 0x16161a,
  chalk: 0xf2f1ec,
  //      -   R         G         Y=R+G     B         M=R+B     C=G+B     W
  beam: [0x000000, 0xff3b5c, 0x3dff8b, 0xffe03d, 0x4d7bff, 0xff4dff, 0x2ee6ff, 0xffffff],
  accent: 0xf5c451,
  danger: 0xff5a6a,
  /** Fail marker on the board (white: red is a light colour). */
  fault: 0xffffff,
  text: '#f2f1ec',
  textDim: '#8c8c94',
  paper: '#f2f1ec',
  inkText: '#0b0b0d',
  additive: true,
  fontTitle: "'Manrope', system-ui, sans-serif",
  fontBody: "'Manrope', system-ui, sans-serif",
};

export const theme: Theme = SOBRE;


export const hex = (c: number): string => `#${c.toString(16).padStart(6, '0')}`;

export function applyTheme(t: Theme = theme): void {
  const s = document.documentElement.style;
  s.setProperty('--bg', hex(t.bg));
  s.setProperty('--ink', hex(t.ink));
  s.setProperty('--accent', hex(t.accent));
  ['', 'r', 'g', 'y', 'b', 'm', 'c', 'w'].forEach((n, i) => i && s.setProperty(`--beam-${n}`, hex(t.beam[i])));
  s.setProperty('--danger', hex(t.danger));
  s.setProperty('--text', t.text);
  s.setProperty('--text-dim', t.textDim);
  s.setProperty('--paper', t.paper);
  s.setProperty('--ink-text', t.inkText);
  s.setProperty('--font-title', t.fontTitle);
  s.setProperty('--font-body', t.fontBody);
}
