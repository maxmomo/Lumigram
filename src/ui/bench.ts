/**
 * The optical bench of the map: every level is an optical element in its mount, behind an iris
 * diaphragm. Solving the level opens the iris; the light goes through, takes the element's colour
 * and runs on to the next one. Chapter after chapter, the benches join into one path of light
 * that snakes down the map (see DECISIONS.md, "La carte").
 */

/** Elements of the bench. They differ in what shows in the aperture once the iris is open. */
export type Optic = 'lens' | 'filter' | 'slit' | 'grating' | 'polar' | 'crystal' | 'pinhole';
const OPTICS: Optic[] = ['lens', 'filter', 'grating', 'slit', 'polar', 'crystal', 'pinhole'];

/** The element of a level: varied along the bench, never twice in a row. */
export function opticOf(id: number): Optic {
  return OPTICS[(id * 3 + Math.floor(id / 7)) % OPTICS.length];
}

const C = { x: 20, y: 18 };
const R = 9.5;

/** Six blades, each turning on a pivot of the ring: closed they cover the aperture. */
function blades(): string {
  const f = (x: number, y: number) => `${x.toFixed(2)},${y.toFixed(2)}`;
  let s = '';
  for (let i = 0; i < 6; i++) {
    const a0 = (i * Math.PI) / 3;
    const px = C.x + R * Math.cos(a0);
    const py = C.y + R * Math.sin(a0);
    // From the pivot, out along the rim (beyond it: the ring hides that part), back to the centre.
    const pts = [f(px, py)];
    for (let k = 0; k <= 4; k++) {
      const a = a0 + ((Math.PI / 3) * 1.3 * k) / 4;
      pts.push(f(C.x + R * 1.45 * Math.cos(a), C.y + R * 1.45 * Math.sin(a)));
    }
    pts.push(f(C.x + 0.8 * Math.cos(a0 + 2.4), C.y + 0.8 * Math.sin(a0 + 2.4)));
    s += `<polygon class="blade" points="${pts.join(' ')}" style="transform-origin:${px.toFixed(2)}px ${py.toFixed(2)}px"/>`;
  }
  return s;
}
const BLADES = blades();

/** What shows in the aperture, in the level's colour (`.b-on`), and unlit (always under it). */
function inside(kind: Optic): { off: string; on: string } {
  const disc = (fill: string, extra = '') => `<circle cx="20" cy="18" r="${R}" fill="${fill}"${extra}/>`;
  switch (kind) {
    case 'lens':
      return {
        off: disc('var(--bulb-glass)'),
        on: disc('var(--c)') + `<path d="M14.5 14.5a7 7 0 0 1 4.5-4.2" fill="none" stroke="#fff" stroke-opacity=".7" stroke-width="1.6" stroke-linecap="round"/>`,
      };
    case 'filter':
      return {
        off: disc('var(--bulb-glass)'),
        on: disc('var(--c)', ' opacity=".9"') + `<path d="M13 21l8-8M16 23.5l7-7" stroke="#fff" stroke-opacity=".45" stroke-width="1.2"/>`,
      };
    case 'grating':
      return {
        off: disc('var(--bulb-glass)'),
        on: disc('var(--c)') + `<path d="M14 9v18M17 8.6v18.8M20 8.5v19M23 8.6v18.8M26 9v18" stroke="#000" stroke-opacity=".35" stroke-width=".9"/>`,
      };
    case 'slit':
      return { off: disc('#101014'), on: disc('#101014') + `<rect x="18.6" y="9" width="2.8" height="18" rx="1" fill="var(--c)"/>` };
    case 'polar':
      return {
        off: disc('var(--bulb-glass)'),
        on: disc('var(--c)') + `<path d="M12 16l10-8M12 21l13-10M14 25l12-10M19 27l8-6" stroke="#fff" stroke-opacity=".35" stroke-width="1"/>`,
      };
    case 'crystal':
      return {
        off: disc('var(--bulb-glass)'),
        on: disc('#101014') + `<polygon points="20,10 27,14 27,22 20,26 13,22 13,14" fill="var(--c)"/><path d="M20 10v16M13 14l14 8M27 14l-14 8" stroke="#fff" stroke-opacity=".35" stroke-width=".8"/>`,
      };
    case 'pinhole':
      return { off: disc('#101014'), on: disc('#101014') + `<circle cx="20" cy="18" r="3.2" fill="var(--c)"/><circle cx="20" cy="18" r="1.3" fill="#fff" opacity=".8"/>` };
  }
}

/** Small mount details, so the elements read as different instruments. */
function mount(kind: Optic): string {
  switch (kind) {
    case 'lens':
      return `<rect x="18" y="3" width="4" height="3.4" rx="1" fill="var(--mount)"/>`;
    case 'filter':
      return `<rect x="29.5" y="15" width="4" height="6" rx="1" fill="var(--mount)"/>`;
    case 'grating':
      return `<rect x="10.5" y="3.5" width="19" height="2.6" rx="1" fill="var(--mount)"/>`;
    case 'slit':
      return `<path d="M20 4.2v3M20 28.8v3" stroke="var(--mount)" stroke-width="2.2"/>`;
    case 'polar':
      return `<circle cx="30.5" cy="9" r="2" fill="var(--mount)"/>`;
    case 'crystal':
      return `<circle cx="9.5" cy="9" r="1.6" fill="var(--mount)"/><circle cx="30.5" cy="9" r="1.6" fill="var(--mount)"/>`;
    case 'pinhole':
      return `<rect x="7" y="16.5" width="3.5" height="3" rx="1" fill="var(--mount)"/><rect x="29.5" y="16.5" width="3.5" height="3" rx="1" fill="var(--mount)"/>`;
  }
}

/**
 * One element, 40 × 48 units: the optic in its ring, the iris in front (open when the parent has
 * `on`), a post and a carriage that sits on the rail. Same layers as the bulbs: `.b-glow`, `.b-on`.
 */
export function opticSvg(kind: Optic, color: string): string {
  const k = inside(kind);
  return (
    `<svg viewBox="0 0 40 48" aria-hidden="true" class="optic" style="--c:${color}">` +
    `<g class="b-glow"><circle cx="20" cy="18" r="18" fill="var(--c)" opacity=".1"/><circle cx="20" cy="18" r="13.5" fill="var(--c)" opacity=".16"/></g>` +
    `<rect x="18.8" y="31" width="2.4" height="12.6" fill="#57575f"/>` +
    `<rect x="12.5" y="43.2" width="15" height="4.8" rx="1.2" fill="#46464e"/><rect x="12.5" y="43.2" width="15" height="1.3" rx=".6" fill="#7c7c84"/>` +
    mount(kind) +
    k.off +
    `<g class="b-on">${k.on}</g>` +
    `<svg x="10.5" y="8.5" width="19" height="19" viewBox="10.5 8.5 19 19" class="iris">${BLADES}</svg>` +
    `<circle cx="20" cy="18" r="11.4" fill="none" stroke="var(--mount)" stroke-width="4.2"/>` +
    `<circle cx="20" cy="18" r="13.3" fill="none" stroke="#000" stroke-opacity=".25" stroke-width=".6"/>` +
    `</svg>`
  );
}

/**
 * A stretch of light between two neighbouring elements of a row of `n`, `from` → `from + 1`
 * (columns counted along the light). `rtl`: the row runs right to left.
 */
export function segment(from: number, n: number, color: string, cls: string, rtl: boolean): string {
  const w = 100 / n;
  const left = rtl ? 100 - (from + 1.5) * w : (from + 0.5) * w;
  return `<span class="seg ${cls}${rtl ? ' rtl' : ''}" style="left:${left.toFixed(3)}%;width:${w.toFixed(3)}%;--c:${color}"></span>`;
}
