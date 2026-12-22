/** Thin-stroke inline SVG icons (currentColor). No emoji, no mascot. */
const svg = (body: string, vb = 24) =>
  `<svg viewBox="0 0 ${vb} ${vb}" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${body}</svg>`;

export const ICONS = {
  /** Aperture: six blades round an opening. Launch, Continue. */
  diaphragm: svg('<circle cx="12" cy="12" r="9.2"/><path d="M12.0 2.8L15.1 10.2M20.0 7.4L15.1 13.8M20.0 16.6L12.0 15.6M12.0 21.2L8.9 13.8M4.0 16.6L8.9 10.2M4.0 7.4L12.0 8.4"/><path d="M15.1 10.2L15.1 13.8L12.0 15.6L8.9 13.8L8.9 10.2L12.0 8.4Z"/>'),
  pause: svg('<path d="M9 6v12M15 6v12"/>'),
  play: svg('<path d="M8 5.5v13l10-6.5z"/>'),
  undo: svg('<path d="M9 7 4.5 11.5 9 16"/><path d="M5 11.5h9.5a5 5 0 0 1 0 10H11"/>'),
  hint: svg('<circle cx="10.2" cy="10.2" r="6.2"/><path d="M14.8 14.8 20.5 20.5"/><path d="M7.6 8.6a3.2 3.2 0 0 1 2.4-2"/>'),
  eye: svg('<path d="M9.5 3h5v4h-5z"/><path d="M8.5 7h7l-.6 9h-5.8z"/><path d="M10 16v2.5h4V16"/><path d="M7 21h10"/><path d="M12 18.5V21"/>'),
  heart: svg('<path d="M12 20s-7.5-4.6-7.5-10.2A4.3 4.3 0 0 1 12 7.3a4.3 4.3 0 0 1 7.5 2.5C19.5 15.4 12 20 12 20z"/>'),
  heartCracked: svg('<path d="M12 20s-7.5-4.6-7.5-10.2A4.3 4.3 0 0 1 12 7.3a4.3 4.3 0 0 1 7.5 2.5C19.5 15.4 12 20 12 20z"/><path d="m12 7.3-1.6 4 2.6 2-1.8 3.4"/>'),
  star: svg('<path d="m12 3.5 2.6 5.4 5.9.8-4.3 4.1 1 5.8L12 16.9l-5.2 2.7 1-5.8-4.3-4.1 5.9-.8z"/>'),
  close: svg('<path d="M6 6l12 12M18 6 6 18"/>'),
  map: svg('<rect x="4" y="4" width="6" height="6" rx="1"/><rect x="14" y="4" width="6" height="6" rx="1"/><rect x="4" y="14" width="6" height="6" rx="1"/><rect x="14" y="14" width="6" height="6" rx="1"/>'),
  replay: svg('<path d="M4.5 12a7.5 7.5 0 1 0 2.2-5.3"/><path d="M4.5 4.5v4h4"/>'),
  arrowRight: svg('<path d="M5 12h14M13 6l6 6-6 6"/>'),
  /** An open notebook. */
  book: svg('<path d="M12 6.5c-2-1.6-4.8-2-8-1.5v13c3.2-.5 6 0 8 1.5 2-1.5 4.8-2 8-1.5V5c-3.2-.5-6-.1-8 1.5z"/><path d="M12 6.5V19.5"/>'),
  /** A crescent and two stars. */
  sky: svg('<path d="M15.5 4.5a7.5 7.5 0 1 0 4 13.4 6 6 0 0 1-4-13.4z"/><path d="M18.5 4v2.4M17.3 5.2h2.4M21 9.3v1.6M20.2 10.1h1.6"/>'),
  back: svg('<path d="M19 12H5M11 6l-6 6 6 6"/>'),
  sound: svg('<path d="M4 9.5v5h3.5L12 18V6L7.5 9.5z"/><path d="M15.5 9a4 4 0 0 1 0 6M18 6.5a7.5 7.5 0 0 1 0 11"/>'),
  chart: svg('<path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/>'),
  vibrate: svg('<rect x="8" y="4" width="8" height="16" rx="2"/><path d="M4.5 9v6M19.5 9v6M2 11v2M22 11v2"/>'),
  globe: svg('<circle cx="12" cy="12" r="8.5"/><path d="M3.5 12h17M12 3.5c2.5 2.6 2.5 14.4 0 17M12 3.5c-2.5 2.6-2.5 14.4 0 17"/>'),
  lock: svg('<rect x="6" y="11" width="12" height="9" rx="1.5"/><path d="M8.5 11V8a3.5 3.5 0 0 1 7 0v3"/>'),
  // Cog with real teeth (the old one read as a sun).
  gear: svg('<circle cx="12" cy="12" r="2.8"/><path d="M10.4 3.2h3.2l.5 2.4a6.8 6.8 0 0 1 1.7 1l2.3-.8 1.6 2.8-1.8 1.6a6.9 6.9 0 0 1 0 1.9l1.8 1.6-1.6 2.8-2.3-.8a6.8 6.8 0 0 1-1.7 1l-.5 2.4h-3.2l-.5-2.4a6.8 6.8 0 0 1-1.7-1l-2.3.8-1.6-2.8 1.8-1.6a6.9 6.9 0 0 1 0-1.9L4.3 8.6l1.6-2.8 2.3.8a6.8 6.8 0 0 1 1.7-1z"/>'),
  trophy: svg('<path d="M8 4.5h8v5a4 4 0 0 1-8 0z"/><path d="M8 6.5H5a3 3 0 0 0 3 4M16 6.5h3a3 3 0 0 1-3 4"/><path d="M12 13.5V17M8.5 20h7M9.5 17h5"/>'),
  podium: svg('<path d="M9 20V9.5h6V20M3.5 20v-6H9M15 13h5.5v7M2.5 20h19"/><path d="m12 4 .8 1.6 1.7.2-1.2 1.2.3 1.7-1.6-.8-1.6.8.3-1.7-1.2-1.2 1.7-.2z"/>'),
  /** Half moon, half sun: the theme. */
  theme: svg('<circle cx="12" cy="12" r="4"/><path d="M12 2.5v2M12 19.5v2M2.5 12h2M19.5 12h2M5.3 5.3l1.4 1.4M17.3 17.3l1.4 1.4M5.3 18.7l1.4-1.4M17.3 6.7l1.4-1.4"/>'),
  /** A four-point spark: secrets. */
  spark: svg('<path d="M12 3c.6 4.6 2.4 6.4 7 7-4.6.6-6.4 2.4-7 7-.6-4.6-2.4-6.4-7-7 4.6-.6 6.4-2.4 7-7z"/><path d="M18.5 16.5c.2 1.4.8 2 2.2 2.2-1.4.2-2 .8-2.2 2.2-.2-1.4-.8-2-2.2-2.2 1.4-.2 2-.8 2.2-2.2z"/>'),
  ad: svg('<rect x="3.5" y="6" width="17" height="12" rx="2"/><path d="M10 9.5v5l4-2.5z"/>'),
  hand: svg(
    '<path d="M9 11.5V5.2a1.6 1.6 0 0 1 3.2 0V11m0-1.2V8.6a1.6 1.6 0 0 1 3.2 0v2.6m0-1a1.6 1.6 0 0 1 3.2 0v4.6c0 3.6-2.4 6.2-6 6.2h-.8c-2 0-3.4-.8-4.6-2.4L4.6 14.4a1.6 1.6 0 0 1 2.5-2l1.9 2"/>',
  ),
};
