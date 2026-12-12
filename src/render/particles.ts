import { Container, Sprite, type Texture } from 'pixi.js';

/**
 * Fixed pool of additive sprites. No allocation after construction:
 * emitting reuses the oldest slot when the pool is full.
 * Dead particles get alpha 0 instead of visible = false: in PixiJS v8, toggling `visible`
 * forces a rebuild of the render instructions, while alpha is a cheap colour update.
 */
export class Particles {
  readonly view = new Container();
  private readonly sprites: Sprite[] = [];
  private readonly x: Float32Array;
  private readonly y: Float32Array;
  private readonly vx: Float32Array;
  private readonly vy: Float32Array;
  private readonly life: Float32Array;
  private readonly maxLife: Float32Array;
  private readonly size: Float32Array;
  private readonly drag: Float32Array;
  /** Peak opacity: 1 for bursts, low for motes (which also fade in). */
  private readonly peak: Float32Array;
  private next = 0;
  private seed = 12345;

  constructor(texture: Texture, private readonly capacity: number, additive: boolean) {
    this.x = new Float32Array(capacity);
    this.y = new Float32Array(capacity);
    this.vx = new Float32Array(capacity);
    this.vy = new Float32Array(capacity);
    this.life = new Float32Array(capacity);
    this.maxLife = new Float32Array(capacity);
    this.size = new Float32Array(capacity);
    this.drag = new Float32Array(capacity);
    this.peak = new Float32Array(capacity);
    for (let i = 0; i < capacity; i++) {
      const s = new Sprite(texture);
      s.anchor.set(0.5);
      s.alpha = 0;
      if (additive) s.blendMode = 'add';
      this.sprites.push(s);
      this.view.addChild(s);
    }
  }

  /** Additive on a dark page, normal on a light one (switching theme). */
  setAdditive(on: boolean): void {
    for (const s of this.sprites) s.blendMode = on ? 'add' : 'normal';
  }

  /**
   * Slow, faint motes (dust in the light): straight drift, no drag, `alpha` at most.
   * They share the pool with the bursts and are the first to be recycled.
   */
  mote(x: number, y: number, color: number, vx: number, vy: number, size: number, life: number, alpha: number): void {
    const i = this.next;
    this.next = (this.next + 1) % this.capacity;
    this.x[i] = x;
    this.y[i] = y;
    this.vx[i] = vx;
    this.vy[i] = vy;
    this.maxLife[i] = life;
    this.life[i] = life;
    this.size[i] = size;
    this.drag[i] = 0;
    this.peak[i] = alpha;
    this.sprites[i].tint = color;
  }

  /** Cheap deterministic pseudo-random in [0, 1). */
  rand(): number {
    this.seed = (this.seed * 1664525 + 1013904223) >>> 0;
    return this.seed / 4294967296;
  }

  emit(x: number, y: number, color: number, count: number, speed: number, size: number, life: number, drag = 2.5): void {
    for (let k = 0; k < count; k++) {
      const i = this.next;
      this.next = (this.next + 1) % this.capacity;
      const a = this.rand() * Math.PI * 2;
      const v = speed * (0.35 + this.rand() * 0.65);
      this.x[i] = x;
      this.y[i] = y;
      this.vx[i] = Math.cos(a) * v;
      this.vy[i] = Math.sin(a) * v;
      this.maxLife[i] = life * (0.6 + this.rand() * 0.4);
      this.life[i] = this.maxLife[i];
      this.size[i] = size * (0.6 + this.rand() * 0.6);
      this.drag[i] = drag;
      this.peak[i] = 1;
      this.sprites[i].tint = color;
    }
  }

  update(dt: number): void {
    for (let i = 0; i < this.capacity; i++) {
      if (this.life[i] <= 0) continue;
      const s = this.sprites[i];
      this.life[i] -= dt;
      if (this.life[i] <= 0) {
        s.alpha = 0;
        continue;
      }
      const damp = Math.max(0, 1 - this.drag[i] * dt);
      this.vx[i] *= damp;
      this.vy[i] *= damp;
      this.x[i] += this.vx[i] * dt;
      this.y[i] += this.vy[i] * dt;
      const k = this.life[i] / this.maxLife[i];
      s.position.set(this.x[i], this.y[i]);
      const peak = this.peak[i];
      // Bursts fade out; motes (peak < 1) fade in and out.
      s.alpha = peak < 1 ? peak * Math.min(1, (1 - k) * 4, k * 3) : k;
      const sz = peak < 1 ? this.size[i] : this.size[i] * (0.4 + 0.6 * k);
      s.width = sz;
      s.height = sz;
    }
  }

  clear(): void {
    for (let i = 0; i < this.capacity; i++) {
      this.life[i] = 0;
      this.sprites[i].alpha = 0;
    }
  }
}
