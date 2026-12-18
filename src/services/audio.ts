/**
 * Short synthesized sounds (Web Audio, nothing to download). Muted from the settings.
 * The AudioContext is created on the first user gesture.
 */
type Wave = OscillatorType;

class Sfx {
  enabled = true;
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;

  /** Call from a user gesture (pointerdown) so mobile browsers allow audio. */
  unlock(): void {
    if (!this.enabled) return; // never pay for an AudioContext when the sound is off
    if (this.ctx) {
      this.revive();
      return;
    }
    const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AC) return;
    const ctx = new AC();
    this.ctx = ctx;
    this.master = ctx.createGain();
    this.master.gain.value = 0.22;
    this.master.connect(ctx.destination);
    // The system can stop the context at any time (a call, an ad, Siri, another app): bring it back.
    ctx.addEventListener('statechange', () => {
      if (ctx === this.ctx && ctx.state !== 'running' && !this.held && !document.hidden) setTimeout(() => this.revive(), 250);
    });
  }

  /** The app went to the background on purpose: stay quiet until it is back. */
  private held = false;

  /** Bring the audio back whatever state the system left it in (suspended, interrupted, even closed). */
  private revive(): void {
    const c = this.ctx;
    if (!c) return;
    if (c.state === 'closed') {
      this.ctx = null;
      this.master = null;
      this.unlock();
      return;
    }
    if (c.state !== 'running') void c.resume().catch(() => {});
  }

  suspend(): void {
    this.held = true;
    void this.ctx?.suspend();
  }

  /** Back in the foreground, or after an ad: audio restarts, with retries (iOS can refuse the first one). */
  resume(): void {
    this.held = false;
    this.revive();
    for (const ms of [300, 1000, 2500]) setTimeout(() => this.revive(), ms);
  }

  private tone(freq: number, dur: number, type: Wave = 'sine', delay = 0, vol = 1, slideTo = 0): void {
    if (!this.enabled || !this.ctx || !this.master) return;
    if (this.ctx.state !== 'running') this.revive(); // a sound asked while the audio is stopped restarts it
    const t0 = this.ctx.currentTime + delay;
    const o = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    o.type = type;
    o.frequency.setValueAtTime(freq, t0);
    if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, t0 + dur);
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(vol, t0 + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    o.connect(g).connect(this.master);
    o.start(t0);
    o.stop(t0 + dur + 0.02);
  }

  /** A piece set down: a short wooden "tock", pitch slightly varied so it never sounds looped. */
  place(): void {
    const f = 520 + Math.random() * 60;
    this.tone(f, 0.06, 'triangle', 0, 0.55, f * 0.6);
    this.tone(f * 2.02, 0.04, 'sine', 0.005, 0.2);
  }
  /** Bulb n of the shot lights up: notes climb a major pentatonic scale. */
  chime(n: number): void {
    const scale = [0, 2, 4, 7, 9];
    const semis = scale[n % 5] + 12 * Math.floor(n / 5);
    const f = 659.25 * Math.pow(2, semis / 12);
    this.tone(f, 0.5, 'sine', 0, 0.45);
    this.tone(f * 2, 0.3, 'triangle', 0.01, 0.12);
  }
  /** A relay clicks on: a short electric blip. */
  relay(): void {
    this.tone(880, 0.05, 'square', 0, 0.12, 1320);
    this.tone(1320, 0.12, 'sine', 0.04, 0.25);
  }
  /** A perfect streak grows. */
  streak(n: number): void {
    [0, 4, 7, 12].forEach((s, i) => this.tone(784 * Math.pow(2, (s + Math.min(n, 8)) / 12), 0.18, 'triangle', i * 0.06, 0.32));
  }
  /** A secret found. */
  secret(): void {
    [1568, 1319, 1047, 1319, 1568, 2093].forEach((f, i) => this.tone(f, 0.16, 'sine', i * 0.07, 0.3));
  }
  tap(): void { this.tone(880, 0.07, 'triangle', 0, 0.5, 1320); }
  no(): void { this.tone(160, 0.09, 'square', 0, 0.25); this.tone(140, 0.09, 'square', 0.11, 0.25); }
  launch(): void { this.tone(330, 0.25, 'sine', 0, 0.6, 990); }
  filter(): void { this.tone(1200, 0.12, 'sine', 0, 0.45, 1800); this.tone(1800, 0.1, 'sine', 0.04, 0.25); }
  fail(): void { this.tone(220, 0.35, 'sawtooth', 0, 0.35, 70); }
  win(): void { [523, 659, 784, 1047].forEach((f, i) => this.tone(f, 0.35, 'triangle', i * 0.08, 0.5)); }
  star(i: number): void { this.tone([1047, 1319, 1568][i] ?? 1568, 0.22, 'sine', 0, 0.55); }
  page(): void { this.tone(1700, 0.16, "triangle", 0, 0.1, 420); }
  rewind(): void { this.tone(900, 0.3, 'sine', 0, 0.35, 300); }
}

export const sfx = new Sfx();
