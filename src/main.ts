/**
 * Entry point: fonts, theme, save, language, PixiJS, and the single requestAnimationFrame loop.
 * The loop runs only on the game screen; the rest of the UI is static HTML.
 */
import '@fontsource/cormorant-garamond/latin-500.css';
import '@fontsource/cormorant-garamond/latin-500-italic.css';
import '@fontsource/cormorant-sc/latin-600.css';
import '@fontsource/ibm-plex-sans/latin-500.css';
import '@fontsource/ibm-plex-sans/latin-600.css';
import '@fontsource/ibm-plex-mono/latin-400.css';
import '@fontsource/ibm-plex-mono/latin-500.css';
import '@fontsource/ibm-plex-mono/latin-600.css';
import '@fontsource/kalam/latin-300.css';
import '@fontsource/kalam/latin-400.css';
import '@fontsource/kalam/latin-700.css';
import './style.css';
import { Application } from 'pixi.js';
import { Capacitor } from '@capacitor/core';
import { App as CapApp } from '@capacitor/app';
import { StatusBar, Style } from '@capacitor/status-bar';
import { SplashScreen } from '@capacitor/splash-screen';
import { applyTheme, resolveTheme, setTheme } from './theme';
import { SaveStore } from './services/save';
import { detectLang, setLang, translateDom } from './i18n';
import { ICONS } from './ui/icons';
import { BoardRenderer } from './render/board';
import { App } from './ui/app';
import { FrameStats } from './ui/frame-stats';
import { sfx } from './services/audio';

const DEBUG = new URLSearchParams(location.search).has('debug');

async function boot(): Promise<void> {
  applyTheme();
  const save = await SaveStore.load();
  // The saved theme before anything is drawn (the board reads it when it is built).
  const themeName = resolveTheme(save.data.settings.theme);
  setTheme(themeName);
  setLang(save.data.settings.lang ?? detectLang());
  document.querySelectorAll<HTMLElement>('[data-icon]').forEach((el) => {
    el.innerHTML = ICONS[el.dataset.icon as keyof typeof ICONS] ?? '';
  });
  translateDom();
  // The board draws its graduations with canvas text: the fonts must be ready.
  await Promise.race([
    Promise.all(["500 9px 'IBM Plex Mono'", "500 16px 'IBM Plex Sans'", "500 16px 'Cormorant Garamond'"].map((f) => document.fonts.load(f))),
    new Promise((r) => setTimeout(r, 1500)),
  ]);

  const canvas = document.getElementById('stage') as HTMLCanvasElement;
  const pixi = new Application();
  await pixi.init({
    canvas,
    width: window.innerWidth,
    height: window.innerHeight,
    backgroundAlpha: 0, // the page colour comes from CSS
    antialias: true,
    resolution: Math.min(window.devicePixelRatio || 1, 2), // DPR capped at 2
    autoDensity: true,
    autoStart: false,
    sharedTicker: false,
    preference: 'webgl',
    powerPreference: 'high-performance',
    // No periodic GPU garbage collection pass in the middle of a level: the board destroys
    // everything it creates when the level changes (see BoardRenderer.setLevel).
    gcActive: false,
  });
  pixi.ticker.stop(); // we drive rendering from our own single rAF loop

  const board = new BoardRenderer(window.innerWidth, window.innerHeight);
  pixi.stage.addChild(board.stage);

  // ---- the single game loop
  const stats = DEBUG ? new FrameStats(document.getElementById('fps')!) : null;
  let active = false;
  let raf = 0;
  let last = 0;
  let app: App | null = null;

  const frame = (now: number) => {
    raf = requestAnimationFrame(frame);
    // Delta time in seconds, clamped so a hiccup (or a debugger pause) never teleports the light.
    const dt = last ? Math.min((now - last) / 1000, 0.1) : 1 / 60;
    last = now;
    const t0 = performance.now();
    const game = app!.game;
    game.update(dt);
    const t1 = performance.now();
    if (game.state) board.render(game.state, game.paused ? 0 : dt);
    const t2 = performance.now();
    pixi.renderer.render(pixi.stage);
    if (stats) {
      const t3 = performance.now();
      stats.frame(now, t3 - t0);
      if (t3 - t0 > 8) stats.spike(now, t3 - t0, t1 - t0, t2 - t1, t3 - t2, `phase ${game.state?.phase} busy ${game.busy}`);
    }
  };
  const loop = {
    setActive(on: boolean) {
      if (on === active) return;
      active = on;
      if (on && !document.hidden) {
        last = 0;
        raf = requestAnimationFrame(frame);
      } else {
        cancelAnimationFrame(raf);
      }
    },
    renderOnce() {
      if (!active) requestAnimationFrame(() => pixi.renderer.render(pixi.stage));
    },
  };

  app = new App(save, board, loop);
  // Create the AudioContext on the very first touch (usually on the home screen), not mid-level.
  document.addEventListener('pointerdown', () => sfx.unlock(), { capture: true });
  if (DEBUG) (window as unknown as Record<string, unknown>).__lumigram = { app, board, pixi };

  // ---- resize
  const onResize = () => {
    pixi.renderer.resize(window.innerWidth, window.innerHeight);
    app!.relayout();
  };
  window.addEventListener('resize', onResize);
  new ResizeObserver(() => app!.relayout()).observe(document.getElementById('board-slot')!);

  // ---- background / foreground: stop the loop, resume cleanly (dt reset)
  const onHidden = () => {
    cancelAnimationFrame(raf);
    app!.background();
  };
  const onVisible = () => {
    app!.foreground();
    if (active) {
      last = 0;
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(frame);
    }
  };
  document.addEventListener('visibilitychange', () => (document.hidden ? onHidden() : onVisible()));

  if (Capacitor.isNativePlatform()) {
    void CapApp.addListener('pause', onHidden);
    void CapApp.addListener('resume', onVisible);
    void CapApp.addListener('backButton', () => {
      if (!app!.back()) void CapApp.exitApp();
    });
    // Light icons on the night page, dark ones on the day page.
    StatusBar.setStyle({ style: themeName === 'day' ? Style.Light : Style.Dark }).catch(() => {});
  }

  app.show('home');
  onResize();
  requestAnimationFrame(() => {
    if (!Capacitor.isNativePlatform()) return;
    SplashScreen.hide({ fadeOutDuration: 250 }).catch(() => {});
    // Game Center / Play Games, then ad consent: after the splash, never in front of it.
    setTimeout(() => void app!.startServices(), 400);
  });
}

void boot();
