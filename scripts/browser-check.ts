/**
 * Browser checks with Playwright (uses an installed Chrome/Edge, no download).
 *   npx tsx scripts/browser-check.ts shots [outDir]     screenshots of every screen, FR and EN, two sizes
 *   npx tsx scripts/browser-check.ts play [outDir]      plays levels 1-6 like a new player: only does what the hand shows
 *   npx tsx scripts/browser-check.ts perf [outDir]      LEVEL=30: drags the pieces in, fails once, fixes, wins; 4x CPU throttle
 *   npx tsx scripts/browser-check.ts gallery [outDir]   every level: as first seen, and solved
 *   npx tsx scripts/browser-check.ts boosters [outDir]  hint, preview (fake ad), undo
 * Needs the dev server: npm run dev (http://localhost:5173).
 */
import { chromium, type Page, type BrowserContext } from 'playwright-core';
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const URL = process.env.LUMIGRAM_URL ?? 'http://localhost:5173/?debug=1';
const [mode = 'shots', outArg] = process.argv.slice(2);
const OUT = outArg ?? 'browser-check';
mkdirSync(OUT, { recursive: true });

const CANDIDATES = [
  process.env.CHROME_PATH,
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  '/usr/bin/google-chrome',
  '/usr/bin/chromium',
].filter(Boolean) as string[];
const executablePath = CANDIDATES.find((p) => existsSync(p));
if (!executablePath) throw new Error('No Chrome/Edge found: set CHROME_PATH');

const SAVE_KEY = 'CapacitorStorage.lumigram.save.v1';
const save = (current: number, extra: object = {}) => ({
  version: 1, stars: [], unlocked: 30, current,
  lives: { lives: 5, since: Date.now() }, settings: { sound: false, haptics: false, lang: null },
  // Every element already introduced: no "New" card in the way.
  seen: ['source', 'target', 'mix', 'wall', 'crystal', 'mirror', 'mirror1', 'prism', 'filter'], ...extra,
});

async function newPage(ctx: BrowserContext, data?: object): Promise<Page> {
  const page = await ctx.newPage();
  page.on('pageerror', (e) => console.log('PAGE ERROR', e.message));
  page.on('console', (m) => {
    if (m.type() === 'error' || m.type() === 'warning') console.log(`console.${m.type()}:`, m.text());
  });
  await page.addInitScript(
    ([key, value]) => {
      if (value && !sessionStorage.getItem('seeded')) {
        localStorage.setItem(key, value);
        sessionStorage.setItem('seeded', '1');
      }
    },
    [SAVE_KEY, data ? JSON.stringify(data) : ''] as const,
  );
  await page.goto(URL);
  await page.waitForFunction(() => (window as any).__lumigram);
  await page.waitForTimeout(400);
  return page;
}

const shot = (page: Page, name: string) => page.screenshot({ path: join(OUT, `${name}.png`) });

/** In-page helpers (a string: tsx would inject helpers into serialized functions). */
const HELPERS = `(() => {
  const W = window.__lumigram;
  const MASK = { R: 1, G: 2, B: 4, Y: 3, M: 5, C: 6, W: 7 };
  let pid = 100;
  const fire = (target, type, x, y, id) => target.dispatchEvent(new PointerEvent(type, { clientX: x, clientY: y, pointerId: id, bubbles: true, isPrimary: true }));
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  async function drag(target, x0, y0, x1, y1) {
    const id = ++pid;
    fire(target, 'pointerdown', x0, y0, id);
    for (let k = 1; k <= 10; k++) { fire(window, 'pointermove', x0 + (x1 - x0) * k / 10, y0 + (y1 - y0) * k / 10, id); await wait(16); }
    fire(window, 'pointerup', x1, y1, id);
  }
  async function tap(x, y) {
    const id = ++pid;
    fire(document.getElementById('board-slot'), 'pointerdown', x, y, id);
    fire(window, 'pointerup', x, y, id);
  }
  /** Drag one piece in from the tray, then turn it to orientation o (mirror: 0 = '/', 1 = the other; one-sided: 0-3). */
  async function put(p, o) {
    const s = W.app.game.state, L = s.level, b = W.board;
    const it = L.items.findIndex((i) => i.kind === p.kind && (p.kind !== 'filter' || i.color === MASK[p.color]));
    const btn = document.querySelectorAll('#tray .piece')[it];
    const r = btn.getBoundingClientRect();
    const c = p.at[1] * L.cols + p.at[0];
    const lift = b.cellSize * 0.55;
    await drag(btn, r.left + r.width / 2, r.top + r.height / 2, b.cx(c), b.cy(c) + lift);
    await wait(120);
    for (let k = 0; k < 4 && (p.kind === 'mirror' || p.kind === 'mirror1') && s.param[c] !== o; k++) { await tap(b.cx(c), b.cy(c)); await wait(200); }
  }
  window.__auto = { drag, tap, put, wait };
})()`;

const helpers = (p: Page) => p.evaluate(HELPERS);

/** Drag the solution in (optionally with the first mirror turned the wrong way). */
async function playSolution(p: Page, wrongFirstMirror: boolean) {
  await p.evaluate(async (wrong) => {
    const W = window as any;
    let flipped = false;
    for (const piece of W.__lumigram.app.game.json.solution) {
      let o = piece.kind === 'mirror' ? (piece.o === '/' ? 0 : 1) : piece.kind === 'mirror1' ? piece.r ?? 0 : 0;
      if (wrong && !flipped && piece.kind === 'mirror') {
        o = 1 - o;
        flipped = true;
      }
      await W.__auto.put(piece, o);
    }
  }, wrongFirstMirror);
}

/** The tutorial hand: where it taps, or where it drags from and to. */
const readHand = (p: Page) =>
  p.evaluate(() => {
    const h = document.getElementById('hand')!;
    if (h.hidden) return null;
    const cs = getComputedStyle(h);
    // (no inner named functions: tsx would inject a __name helper the page does not have)
    const [x0, y0, x1, y1] = ['--x0', '--y0', '--x1', '--y1'].map((n) => parseFloat(cs.getPropertyValue(n)));
    if (h.classList.contains('drag')) return { kind: 'drag' as const, x0: x0 + 17, y0: y0 + 6, x1: x1 + 17, y1: y1 + 6 };
    const m = /translate\(([-\d.]+)px, ([-\d.]+)px\)/.exec(h.style.transform);
    return m ? { kind: 'tap' as const, x: +m[1] + 17, y: +m[2] + 6 } : null;
  });

/** A new player: does exactly what the hand shows, with the real mouse. */
async function followHand(page: Page, maxSeconds = 40): Promise<boolean> {
  const start = Date.now();
  while (Date.now() - start < maxSeconds * 1000) {
    if (!(await page.locator('#ov-win').isHidden())) return true;
    if (!(await page.locator('#ov-intro').isHidden())) {
      await page.click('#intro-ok');
      await page.waitForTimeout(300);
      continue;
    }
    const h = await readHand(page);
    if (h?.kind === 'drag') {
      await page.mouse.move(h.x0, h.y0);
      await page.mouse.down();
      await page.mouse.move(h.x1, h.y1, { steps: 12 });
      await page.mouse.up();
      await page.waitForTimeout(300);
    } else if (h?.kind === 'tap') {
      await page.mouse.click(h.x, h.y);
      await page.waitForTimeout(400);
    } else {
      await page.waitForTimeout(100);
    }
  }
  return false;
}

async function shots() {
  const browser = await chromium.launch({ executablePath, headless: true });
  for (const lang of ['fr', 'en'] as const) {
    for (const [vw, vh, tag] of [[390, 844, 'iphone'], [360, 640, 'small']] as const) {
      const ctxOpts = { viewport: { width: vw, height: vh }, deviceScaleFactor: 2, isMobile: true, locale: lang === 'fr' ? 'fr-FR' : 'en-US' };
      const ctx = await browser.newContext(ctxOpts);
      const p = await newPage(ctx);
      const pre = `${lang}-${tag}`;
      await shot(p, `${pre}-01-home`);
      await p.click('#home-map');
      await p.waitForTimeout(300);
      await shot(p, `${pre}-02-map`);
      await p.click('#map-back');
      await p.click('#home-continue');
      await p.waitForTimeout(600);
      await shot(p, `${pre}-03a-intro`);
      await p.click('#intro-ok');
      await p.waitForTimeout(1500);
      await shot(p, `${pre}-03-game-l1-hand`);
      // Tap on the emitter: the info bubble.
      await p.evaluate(() => {
        const W = (window as any).__lumigram;
        const c = W.app.game.state.level.sourceCell[0];
        document.getElementById('board-slot')!.dispatchEvent(new PointerEvent('pointerdown', { clientX: W.board.cx(c), clientY: W.board.cy(c), pointerId: 7, bubbles: true }));
      });
      await p.waitForTimeout(300);
      await shot(p, `${pre}-03b-info`);
      await p.click('#btn-pause');
      await p.waitForTimeout(250);
      await shot(p, `${pre}-04-pause`);
      await p.click('#p-resume');
      await helpers(p);
      await playSolution(p, false);
      await p.click('#btn-launch', { force: true });
      await p.waitForTimeout(450);
      await shot(p, `${pre}-05-firing`);
      await p.waitForSelector('#ov-win:not([hidden])', { timeout: 15000 });
      await p.waitForTimeout(1500);
      await shot(p, `${pre}-06-win`);
      // Win -> map: the (transparent) board canvas must not show through.
      await p.click('#w-map');
      await p.waitForTimeout(800);
      await shot(p, `${pre}-06b-map-after-win`);
      await ctx.close();

      // Out of lives on level 12, then the fake ad, then a failed launch.
      const ctx2 = await browser.newContext(ctxOpts);
      const p2 = await newPage(ctx2, save(12, { lives: { lives: 0, since: Date.now() - 7 * 60 * 1000 } }));
      await p2.click('#home-continue');
      await p2.waitForTimeout(600);
      await shot(p2, `${pre}-07-nolives`);
      await p2.click('#l-ad');
      await p2.waitForTimeout(600);
      await shot(p2, `${pre}-08-fake-ad`);
      await p2.waitForSelector('#ov-lives', { state: 'hidden', timeout: 8000 });
      await p2.waitForTimeout(400);
      await shot(p2, `${pre}-09-game-l12`);
      await helpers(p2);
      await playSolution(p2, true);
      await p2.click('#btn-launch', { force: true });
      await p2.waitForFunction(() => (window as any).__lumigram.app.game.seq === 'fail', null, { timeout: 15000 });
      await p2.waitForTimeout(150);
      await shot(p2, `${pre}-10-fail`);
      await p2.waitForTimeout(1600);
      await shot(p2, `${pre}-11-ghost`);
      await ctx2.close();
    }
  }
  await browser.close();
  console.log(`Screenshots in ${OUT}`);
}

async function play() {
  const browser = await chromium.launch({ executablePath, headless: true });
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, locale: 'fr-FR' });
  const p = await newPage(ctx);
  await p.click('#home-continue');
  const results: string[] = [];
  for (let id = 1; id <= 6; id++) {
    await p.waitForTimeout(600);
    const ok = await followHand(p);
    const tries = await p.evaluate(() => (window as any).__lumigram.app.game.state.attempts);
    results.push(`level ${id}: ${ok ? 'won by following the hand' : 'NOT won'} (tries ${tries})`);
    await shot(p, `play-l${id}-end`);
    if (!ok) break;
    await p.waitForTimeout(1200);
    await p.click('#w-next');
  }
  console.log(results.join('\n'));
  await browser.close();
}

async function perf() {
  const browser = await chromium.launch({ executablePath, headless: true, args: ['--enable-gpu-rasterization', '--ignore-gpu-blocklist'] });
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, locale: 'fr-FR' });
  const id = Number(process.env.LEVEL ?? 30);
  const p = await newPage(ctx, save(id));
  const cdp = await ctx.newCDPSession(p);
  await p.click('#home-continue');
  await p.waitForTimeout(800);
  await helpers(p);
  const renderer = await p.evaluate(() => {
    const gl = document.createElement('canvas').getContext('webgl2');
    const ext = gl?.getExtension('WEBGL_debug_renderer_info');
    return ext ? gl!.getParameter(ext.UNMASKED_RENDERER_WEBGL) : 'unknown';
  });
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
  await p.waitForTimeout(300);
  await p.evaluate(() => (window as any).__lumigramFrames.reset());
  // Drag every piece in from the tray, launch with one mirror the wrong way, fail, turn it,
  // launch again, win. Input runs in the page: no CDP round trip per frame.
  const hasMirror = await p.evaluate(() => (window as any).__lumigram.app.game.json.solution.some((q: any) => q.kind === 'mirror'));
  await playSolution(p, hasMirror);
  await p.click('#btn-launch', { force: true });
  if (hasMirror) {
    await p.waitForFunction(() => {
      const s = (window as any).__lumigram.app.game.state;
      return s.phase === 0 && s.attempts === 1;
    }, null, { timeout: 30000 });
    await p.waitForTimeout(300);
    await p.evaluate(async () => {
      const W = window as any;
      const L = W.__lumigram.app.game.state.level;
      const m = W.__lumigram.app.game.json.solution.find((q: any) => q.kind === 'mirror');
      const c = m.at[1] * L.cols + m.at[0];
      await W.__auto.tap(W.__lumigram.board.cx(c), W.__lumigram.board.cy(c));
      await W.__auto.wait(300);
    });
    await p.click('#btn-launch', { force: true });
  }
  await p.waitForSelector('#ov-win:not([hidden])', { timeout: 60000 }).catch(() => {});
  const won = !(await p.locator('#ov-win').isHidden());
  const data = await p.evaluate(() => {
    const f = (window as any).__lumigramFrames;
    return { intervals: f.intervals as number[], work: f.work as number[], spikes: f.spikes };
  });
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 });
  const q = (arr: number[], k: number) => [...arr].sort((a, b) => a - b)[Math.min(arr.length - 1, Math.floor(arr.length * k))];
  const report = {
    level: id,
    won,
    failedOnce: hasMirror,
    glRenderer: renderer,
    cpuThrottle: 4,
    frames: data.work.length,
    workMs: { avg: data.work.reduce((a, b) => a + b, 0) / data.work.length, p50: q(data.work, 0.5), p99: q(data.work, 0.99), max: Math.max(...data.work) },
    framesOver16msWork: data.work.filter((w) => w > 16).length,
    spikes: data.spikes,
    intervalMs: { p50: q(data.intervals, 0.5), p99: q(data.intervals, 0.99), max: Math.max(...data.intervals) },
  };
  console.log(JSON.stringify(report, null, 2));
  writeFileSync(join(OUT, `perf-level${id}.json`), JSON.stringify(report, null, 2));
  await browser.close();
}

/** Every level: as the player first sees it (-a), and solved (-b). LEVELS=7,8 to pick. */
async function gallery() {
  const browser = await chromium.launch({ executablePath, headless: true });
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, isMobile: true, locale: 'fr-FR' });
  const p = await newPage(ctx, save(1));
  const only = process.env.LEVELS?.split(',').map(Number);
  for (let id = 1; id <= 30; id++) {
    if (only && !only.includes(id)) continue;
    await p.evaluate((n) => (window as any).__lumigram.app.play(n), id);
    await p.waitForTimeout(350);
    await shot(p, `level-${String(id).padStart(2, '0')}-a`);
    await p.evaluate(() => {
      const W = window as any;
      const g = W.__lumigram.app.game;
      const s = g.state;
      const L = s.level;
      const MASK: Record<string, number> = { R: 1, G: 2, B: 4, Y: 3, M: 5, C: 6, W: 7 };
      for (const q of g.json.solution) {
        const it = L.items.findIndex((i: any) => i.kind === q.kind && (q.kind !== 'filter' || i.color === MASK[q.color]));
        const c = q.at[1] * L.cols + q.at[0];
        s.left[it]--;
        s.type[c] = L.items[it].cell;
        s.param[c] = q.kind === 'mirror' ? (q.o === '/' ? 0 : 1) : q.kind === 'mirror1' ? q.r ?? 0 : L.items[it].color;
        s.item[c] = it;
      }
      document.getElementById('btn-launch')!.click();
    });
    await p.waitForTimeout(3300);
    await p.evaluate(() => {
      document.getElementById('ov-win')!.hidden = true;
    });
    await shot(p, `level-${String(id).padStart(2, '0')}-b`);
  }
  await browser.close();
}

/** Boosters: hint, preview (fake ad), undo. */
async function boosters() {
  const browser = await chromium.launch({ executablePath, headless: true });
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, locale: 'en-US' });
  const p = await newPage(ctx, save(9));
  await p.click('#home-continue');
  await p.waitForTimeout(500);
  await p.click('#b-hint');
  await p.waitForTimeout(300);
  await shot(p, 'boost-1-hint');
  const locked = await p.evaluate(() => Array.from((window as any).__lumigram.app.game.state.locked as Uint8Array).filter(Boolean).length);
  console.log('hint: locked pieces', locked, 'hints left', await p.textContent('#b-hint-n'));
  await p.click('#b-preview');
  await p.waitForSelector('#ov-ad', { state: 'hidden', timeout: 8000 });
  await p.waitForTimeout(500);
  await shot(p, 'boost-2-preview');
  await p.waitForTimeout(3000);
  await helpers(p);
  await p.evaluate(async () => {
    const W = window as any;
    const s = W.__lumigram.app.game.state;
    const q = W.__lumigram.app.game.json.solution.find((x: any) => !s.locked[x.at[1] * s.level.cols + x.at[0]]);
    await W.__auto.put(q, 0);
  });
  const before = await p.evaluate(() => (window as any).__lumigram.app.game.state.history.length);
  await p.click('#b-undo');
  await p.waitForTimeout(150);
  const after = await p.evaluate(() => (window as any).__lumigram.app.game.state.history.length);
  console.log('undo: history', before, '->', after);
  await shot(p, 'boost-3-after-undo');
  await browser.close();
}

const run = { shots, play, perf, gallery, boosters }[mode as 'shots' | 'play' | 'perf' | 'gallery' | 'boosters'];
if (!run) throw new Error(`unknown mode ${mode}`);
run().catch((e) => {
  console.error(e);
  process.exit(1);
});
