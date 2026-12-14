/**
 * The optical bench, drawn like a figure in an optics textbook: seen from the side, in thin ink
 * lines, one colour for the light. Every level is a station on the rail: an iris diaphragm (two
 * jaws across the beam) followed by an optical component. Solving the level opens the jaws; the
 * light goes through the component and on to the next station. Chapter after chapter, the benches
 * join into one path of light that snakes down the map (see DECISIONS.md, "La carte").
 */

/** Components of the bench, as drawn in optics diagrams (side view). */
export type Optic = 'lens' | 'concave' | 'prism' | 'filter' | 'slit' | 'grating' | 'cube' | 'pinhole';
const OPTICS: Optic[] = ['lens', 'filter', 'slit', 'concave', 'grating', 'cube', 'pinhole', 'prism'];

/** The component of a level: varied along the bench. */
export function opticOf(id: number): Optic {
  return OPTICS[(id * 3 + Math.floor(id / 8)) % OPTICS.length];
}

/** Axis of the beam in the 40 × 48 drawing. */
const Y = 18;

/** The component, centred at x = 26 on the axis. */
function component(kind: Optic): string {
  switch (kind) {
    case 'lens':
      return `<path class="glass" d="M26 6.5C30 11 30 25 26 29.5 22 25 22 11 26 6.5Z"/>`;
    case 'concave':
      return `<path class="glass" d="M22.5 6.5h7C27 11 27 25 29.5 29.5h-7C25 25 25 11 22.5 6.5Z"/>`;
    case 'prism':
      return `<path class="glass" d="M26 7.5L33 28.5H19Z"/>`;
    case 'filter':
      return `<rect class="glass" x="24.4" y="7" width="3.2" height="22"/><path class="hatch" d="M24.4 11l3.2-2.5M24.4 16l3.2-2.5M24.4 21l3.2-2.5M24.4 26l3.2-2.5"/>`;
    case 'slit':
      return `<rect class="solid" x="24.5" y="6" width="3" height="10.6"/><rect class="solid" x="24.5" y="19.4" width="3" height="10.6"/>`;
    case 'grating':
      return `<rect class="glass" x="24.5" y="7" width="3" height="22"/><path class="hatch" d="M23 9.5h1.5M23 12.5h1.5M23 15.5h1.5M23 20.5h1.5M23 23.5h1.5M23 26.5h1.5"/>`;
    case 'cube':
      return `<rect class="glass" x="20" y="12" width="12" height="12"/><path class="hatch" d="M20 24L32 12"/>`;
    case 'pinhole':
      return `<rect class="solid" x="24.5" y="6" width="3" height="11.2"/><rect class="solid" x="24.5" y="18.8" width="3" height="11.2"/>`;
  }
}

/**
 * One station, 40 × 48 units: iris jaws at x ≈ 11, the component at x ≈ 26, both on posts that
 * stand on one carriage. The jaws close the axis until the parent gets `on`; while closed, a strip
 * of background hides the light that would show beyond them.
 */
export function opticSvg(kind: Optic): string {
  return (
    `<svg viewBox="0 0 40 48" aria-hidden="true" class="optic">` +
    `<rect class="cover" x="13" y="${Y - 2.5}" width="28" height="5"/>` +
    // The jaws slide into the housing above and below (drawn over them) when the iris opens.
    `<rect class="jaw top" x="10" y="6.2" width="3.2" height="${Y - 6.2}"/>` +
    `<rect class="jaw bot" x="10" y="${Y}" width="3.2" height="${29.8 - Y}"/>` +
    `<rect class="housing" x="8.4" y="-3.5" width="6.4" height="9.7" rx=".8"/><rect class="housing" x="8.4" y="29.8" width="6.4" height="9.7" rx=".8"/>` +
    component(kind) +
    `<path class="post" d="M11.6 39.5v3.5M26 30.5V43"/>` +
    `<rect class="solid" x="6.5" y="43" width="25" height="4" rx="1"/>` +
    `</svg>`
  );
}

/**
 * A stretch of light between two neighbouring stations of a row of `n`, `from` → `from + 1`
 * (counted along the light). `rtl`: the row runs right to left.
 */
export function segment(from: number, n: number, cls: string, rtl: boolean): string {
  const w = 100 / n;
  const left = rtl ? 100 - (from + 1.5) * w : (from + 0.5) * w;
  return `<span class="seg ${cls}${rtl ? ' rtl' : ''}" style="left:${left.toFixed(3)}%;width:${w.toFixed(3)}%"></span>`;
}
