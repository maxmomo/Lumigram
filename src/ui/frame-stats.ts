/**
 * Debug frame meter (?debug=1): FPS, average and worst frame interval, and worst JS work time per frame.
 * Also keeps every sample in window.__lumigramFrames for automated measurements.
 */
export class FrameStats {
  private frames = 0;
  private windowStart = 0;
  private maxInterval = 0;
  private maxWork = 0;
  private sumWork = 0;
  private lastNow = 0;
  // Preallocated sample buffers: the meter itself must not allocate every frame.
  private readonly iv = new Float32Array(20000);
  private readonly wk = new Float32Array(20000);
  private n = 0;
  get intervals(): number[] {
    return Array.from(this.iv.subarray(0, this.n));
  }
  get work(): number[] {
    return Array.from(this.wk.subarray(0, this.n));
  }
  /** Frames whose JS work exceeded 8 ms, with a breakdown (debug investigation). */
  readonly spikes: { t: number; work: number; update: number; board: number; gpu: number; label: string }[] = [];

  constructor(private readonly el: HTMLElement) {
    el.hidden = false;
    (window as unknown as Record<string, unknown>).__lumigramFrames = this;
  }

  reset(): void {
    this.n = 0;
    this.spikes.length = 0;
  }

  spike(now: number, work: number, update: number, board: number, gpu: number, label: string): void {
    if (work > 8 && this.spikes.length < 500) this.spikes.push({ t: now, work, update, board, gpu, label });
  }

  frame(now: number, workMs: number): void {
    if (this.lastNow) {
      const iv = now - this.lastNow;
      this.maxInterval = Math.max(this.maxInterval, iv);
      if (this.n < this.iv.length) {
        this.iv[this.n] = iv;
        this.wk[this.n] = workMs;
        this.n++;
      }
    }
    this.lastNow = now;
    this.frames++;
    this.sumWork += workMs;
    this.maxWork = Math.max(this.maxWork, workMs);
    if (!this.windowStart) this.windowStart = now;
    const span = now - this.windowStart;
    if (span >= 1000) {
      const fps = (this.frames * 1000) / span;
      this.el.textContent =
        `${fps.toFixed(0)} fps  max ${this.maxInterval.toFixed(1)} ms\n` +
        `work avg ${(this.sumWork / this.frames).toFixed(2)} ms  max ${this.maxWork.toFixed(2)} ms`;
      this.frames = 0;
      this.sumWork = 0;
      this.maxWork = 0;
      this.maxInterval = 0;
      this.windowStart = now;
    }
  }
}
