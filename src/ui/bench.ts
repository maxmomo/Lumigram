/**
 * The thread of light of the map (see DECISIONS.md, "La carte"): one thin line that crosses each
 * chapter, left to right then right to left, and lights each level won as a point.
 */

/**
 * A stretch of light between two neighbouring points of a row of `n`, `from` → `from + 1`
 * (counted along the light). `rtl`: the row runs right to left.
 */
export function segment(from: number, n: number, cls: string, rtl: boolean): string {
  const w = 100 / n;
  const left = rtl ? 100 - (from + 1.5) * w : (from + 0.5) * w;
  return `<span class="seg ${cls}${rtl ? ' rtl' : ''}" style="left:${left.toFixed(3)}%;width:${w.toFixed(3)}%"></span>`;
}
