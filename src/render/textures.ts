import { Texture } from 'pixi.js';

/** Soft textures generated once (canvas 2D), shared by every sprite. */
export interface Textures {
  /** Radial gaussian dot (glows, particles, light head). */
  dot: Texture;
  /**
   * Soft capsule (66x64): round ends 32 px wide, a 2 px middle column with a gaussian profile.
   * Used as a nine-slice: stretched along a rail it makes a neon glow with soft round ends.
   */
  glowCapsule: Texture;
  /** Soft ring (ripples: a piece set down, a bulb lighting up, a projector firing). */
  ring: Texture;
}

function canvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d');
  if (!ctx) throw new Error('2D canvas unavailable');
  return [c, ctx];
}

let cache: Textures | null = null;

export function getTextures(): Textures {
  if (cache) return cache;

  const [dc, d] = canvas(64, 64);
  const g = d.createRadialGradient(32, 32, 0, 32, 32, 32);
  g.addColorStop(0, 'rgba(255,255,255,1)');
  g.addColorStop(0.25, 'rgba(255,255,255,0.55)');
  g.addColorStop(0.55, 'rgba(255,255,255,0.16)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  d.fillStyle = g;
  d.fillRect(0, 0, 64, 64);

  const [lc, l] = canvas(66, 64);
  const img = l.createImageData(66, 64);
  for (let y = 0; y < 64; y++) {
    for (let x = 0; x < 66; x++) {
      const cx = x < 32 ? 32 : x > 33 ? 34 : x + 0.5;
      const d = Math.hypot(x + 0.5 - cx, y + 0.5 - 32) / 32; // 0 at the axis, 1 at the edge
      const a = d >= 1 ? 0 : Math.exp(-d * d * 4.2) * (1 - d) * 0.9;
      const i = (y * 66 + x) * 4;
      img.data[i] = img.data[i + 1] = img.data[i + 2] = 255;
      img.data[i + 3] = Math.round(a * 255);
    }
  }
  l.putImageData(img, 0, 0);

  const [rc, r] = canvas(128, 128);
  const rimg = r.createImageData(128, 128);
  for (let y = 0; y < 128; y++) {
    for (let x = 0; x < 128; x++) {
      const d = Math.hypot(x + 0.5 - 64, y + 0.5 - 64);
      const a = Math.exp(-(((d - 54) / 5) ** 2)) + 0.25 * Math.exp(-(((d - 50) / 12) ** 2));
      const i = (y * 128 + x) * 4;
      rimg.data[i] = rimg.data[i + 1] = rimg.data[i + 2] = 255;
      rimg.data[i + 3] = Math.round(Math.min(1, a) * 255);
    }
  }
  r.putImageData(rimg, 0, 0);

  cache = { dot: Texture.from(dc), glowCapsule: Texture.from(lc), ring: Texture.from(rc) };
  return cache;
}
