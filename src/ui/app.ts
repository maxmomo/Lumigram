/**
 * Application shell: screens (home, map, game), overlays (pause/settings, level complete,
 * out of lives, fake ad), lives, save, settings, Android back button and background pause.
 */
import { LEVELS, BONUS, levelById } from '../levels';
import type { LevelJSON } from '../engine/level';
import { Phase, type GameState } from '../engine/game';
import { HINT_COST, LEVEL_REWARD } from '../engine/coins';
import { settle, loseLife, addLife, msToNext, formatCountdown, fullLives, MAX_LIVES, REGEN_MS } from '../engine/lives';
import type { BoardRenderer } from '../render/board';
import type { SaveStore } from '../services/save';
import { createAdService, type AdService } from '../services/ads';
import { GameServices } from '../services/game-services';
import { haptics } from '../services/haptics';
import { sfx } from '../services/audio';
import { getLang, setLang, t, translateDom, type Key } from '../i18n';
import { GameController, isTutorial } from './game';
import { ICONS } from './icons';
import { ACHIEVEMENTS, earnedAchievements } from '../services/achievements';
import { levelElements, elementSvg, elementTitle, elementText } from './elements';
import { BEAM_CSS, benchSvg, bulbSvg, CHAPTERS, homeSceneSvg } from './workshop';
import { opticOf, opticSvg, segment } from './bench';
import { COLOR_MASK } from '../engine/level';
import { Capacitor } from '@capacitor/core';
import { StatusBar, Style } from '@capacitor/status-bar';
import { resolveTheme, setTheme, theme, type ThemePref } from '../theme';
import { CODE, LETTER_LEVELS, PAGES, SKY_STEP, SKY_W, codeOk, constellation } from './story';

/** Seconds the light lingers on the board, on the levels that draw a letter. */
const LINGER = 2.4;

/** Bit i: page i (all legible from the start); the bit after the pages: the lock is there. */
const journalBits = (stars: number[]): number => ((1 << PAGES.length) - 1) | (allLit(stars) ? 1 << PAGES.length : 0);
/** Height of the optical axis in a bench row (px from the top of the row): see .lvl in style.css. */
const AXIS = 31;

/**
 * The bench of the home screen: the chapter's six stations and the light between them.
 * `on(l)`: iris open. `extra(l)`: classes for the station. `run`: the level just won, whose
 * iris opens and whose light runs on to the next station.
 */
function miniBench(levels: LevelJSON[], on: (l: LevelJSON) => boolean, extra: (l: LevelJSON) => string, run = 0): string {
  const n = levels.length;
  let segs = '';
  for (let k = 1; k < n; k++) {
    const a = levels[k - 1];
    segs += segment(k - 1, n, a.id === run ? 'grow' : on(a) ? '' : 'dark', false);
  }
  return (
    `<div class="wc-bulbs">${segs}${levels
      .map((l) => `<span class="wc-b${on(l) ? ' lit' : ''}${extra(l)}">${opticSvg(opticOf(l.id))}</span>`)
      .join('')}</div>`
  );
}

/** Every main level lit at least once: the lock of the notebook appears. */
const allLit = (stars: number[]): boolean => LEVELS.every((l) => (stars[l.id - 1] ?? 0) > 0);
/** Entries of the notebook: its pages so far, then the lock. */
/** Share of the game completed, in %: every level, the secret ones included (97 % without them). */
const completion = (stars: number[]): number => {
  const all = [...LEVELS, ...BONUS];
  return Math.round((100 * all.filter((l) => (stars[l.id - 1] ?? 0) > 0).length) / all.length);
};

/** Easter eggs, in the order the settings count them. */
export const EGGS = ['disco', 'fiat', 'answer', 'night', 'party'] as const;
type Egg = (typeof EGGS)[number];
const THEME_CYCLE: ThemePref[] = ['night', 'day', 'auto'];

type ScreenName = 'home' | 'map' | 'game' | 'journal' | 'trophies';
type OverlayName = 'pause' | 'settings' | 'win' | 'lives' | 'ad' | 'intro' | 'stars';

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
const pad2 = (n: number) => String(n).padStart(2, '0');
const RING = 2 * Math.PI * 52;

export interface LoopControl {
  /** Run the render loop (game screen) or stop it (static screens). */
  setActive(active: boolean): void;
  renderOnce(): void;
}

export class App {
  readonly game: GameController;
  private readonly ads: AdService;
  readonly games = new GameServices();
  private noteTimer: ReturnType<typeof setTimeout> | null = null;
  private screen: ScreenName = 'home';
  private overlays: OverlayName[] = [];
  private introPending: string[] = [];
  private livesTimer: ReturnType<typeof setInterval> | null = null;
  private heartsTimer: ReturnType<typeof setInterval> | null = null;
  /** What the last win changed, for the result screen. */
  private lastWin: { streak: number; record: boolean; chapterDone: number; coins: number } = { streak: 0, record: false, chapterDone: -1, coins: 0 };
  /** Quick taps counted for the easter eggs. */
  private taps: Record<string, number[]> = {};
  private secretTimer: ReturnType<typeof setTimeout> | null = null;
  /** The letters on the wheels of the lock (kept while the app runs). */
  private lockWord = 'AAAAAAA';
  /** The level just won: on the map, its iris opens and the light runs on (once). */
  private mapJust = 0;
  /** The same, for the bench of the home screen (the player goes back there after a win). */
  private homeJust = 0;
  /** The page the notebook is open at. */
  private leaf = 0;
  private nightShown = false;

  constructor(
    private readonly save: SaveStore,
    private readonly board: BoardRenderer,
    private readonly loop: LoopControl,
  ) {
    this.ads = createAdService((s) => this.fakeAd(s));
    haptics.enabled = save.data.settings.haptics;
    sfx.enabled = save.data.settings.sound;

    this.game = new GameController(board, {
      loseLife: () => {
        // A missed shot ends the perfect streak.
        this.save.data.streak = 0;
        this.save.data.lives = loseLife(this.save.data.lives, Date.now());
        void this.save.flush();
        return this.save.data.lives.lives;
      },
      lives: () => this.lives(),
      refreshHearts: (lost) => this.renderHearts($('hud-hearts'), lost),
      completed: (json, stars) => this.completed(json, stars),
      outOfLives: () => this.openLives(),
      watchAd: () => this.ads.showRewarded(),
      coins: () => this.save.data.coins,
      spend: (n) => {
        if (this.save.data.coins < n) return false;
        this.save.data.coins -= n;
        void this.save.flush();
        return true;
      },
    });
    this.game.onWinScreen = (json, stars, s) => this.openWin(json, stars, s);
    this.bind();
    this.heartsTimer = setInterval(() => this.tickHearts(), 5000);
    // "Auto" follows the system theme, live.
    matchMedia?.('(prefers-color-scheme: light)').addEventListener?.('change', () => {
      if (this.save.data.settings.theme === 'auto') this.applyTheme();
    });
  }

  /** Apply the theme picked in the settings (board, status bar, page). */
  applyTheme(): void {
    const name = resolveTheme(this.save.data.settings.theme);
    if (name === theme.name) return;
    setTheme(name);
    this.board.refreshTheme();
    this.loop.renderOnce();
    if (Capacitor.isNativePlatform()) StatusBar.setStyle({ style: name === 'day' ? Style.Light : Style.Dark }).catch(() => {});
  }

  // ------------------------------------------------------------------ lives & progress

  lives(): number {
    const now = Date.now();
    this.save.data.lives = settle(this.save.data.lives, now);
    return this.save.data.lives.lives;
  }

  private tickHearts(): void {
    const before = this.save.data.lives.lives;
    if (this.lives() !== before) {
      this.save.save();
      this.renderHearts($('hud-hearts'));
      this.renderHearts($('home-hearts'));
    }
  }

  private renderHearts(el: HTMLElement, lost = false): void {
    const n = this.lives();
    if (el.childElementCount !== MAX_LIVES) {
      el.replaceChildren();
      for (let i = 0; i < MAX_LIVES; i++) {
        const h = document.createElement('span');
        h.innerHTML = bulbSvg('var(--accent)');
        el.appendChild(h);
      }
    }
    for (let i = 0; i < MAX_LIVES; i++) {
      const h = el.children[i] as HTMLElement;
      // A lost life is a bulb that flickers and burns out.
      h.className = `life${i < n ? ' on' : ''}${lost && i === n ? ' lost' : ''}`;
    }
  }

  private completed(json: LevelJSON, stars: number): void {
    const d = this.save.data;
    const chapter = CHAPTERS.findIndex((c) => json.id >= c.from && json.id <= c.to);
    const chapterDone = () => chapter >= 0 && LEVELS.slice(CHAPTERS[chapter].from - 1, CHAPTERS[chapter].to).every((l) => (d.stars[l.id - 1] ?? 0) > 0);
    const wasDone = chapterDone();
    // Perfect streak: levels won on the first try, without help.
    d.streak = stars >= 3 ? d.streak + 1 : 0;
    const record = d.streak >= 2 && d.streak > d.bestStreak;
    d.bestStreak = Math.max(d.bestStreak, d.streak);
    // Coins the first time only: replaying a level earns nothing.
    const coins = (d.stars[json.id - 1] ?? 0) > 0 ? 0 : LEVEL_REWARD;
    d.coins += coins;
    d.stars[json.id - 1] = Math.max(d.stars[json.id - 1] ?? 0, stars);
    // A chapter finished for the first time refills the lives: a reward, and a reason to go on.
    const justDone = !wasDone && chapterDone();
    if (justDone) d.lives = fullLives(Date.now());
    this.lastWin = { streak: d.streak, record, chapterDone: justDone ? chapter : -1, coins };
    this.mapJust = coins > 0 ? json.id : 0;
    this.homeJust = json.id;
    if (json.id === 42) this.foundEgg('answer');
    // The riddle: on some levels the solved light draws a letter. It lingers a moment, every
    // time, and nothing more: no text, nothing recorded. Whoever looks will see it.
    if (LETTER_LEVELS.includes(json.id)) {
      this.board.lingerLight(LINGER);
      this.game.extendWin(LINGER - 0.6);
    }
    if (json.id <= LEVELS.length) {
      d.unlocked = Math.max(d.unlocked, Math.min(json.id + 1, LEVELS.length));
      d.current = Math.min(json.id + 1, LEVELS.length);
    }
    // Written right after the win frame (not inside it): keeps the win animation smooth.
    setTimeout(() => {
      void this.save.flush();
      void this.games.sync(d.stars, LEVELS.length, { prismOpen: d.prismOpen });
    }, 30);
  }

  /**
   * Native services, once the home screen is up. One system window at a time: Game Center sign-in first,
   * then the ad consent window and Apple's tracking prompt (first launch only).
   */
  async startServices(): Promise<void> {
    await this.games.start();
    if (this.screen === 'home') this.renderHome();
    void this.games.sync(this.save.data.stars, LEVELS.length, { prismOpen: this.save.data.prismOpen });
    await this.ads.init();
  }

  private async openGames(kind: 'achievements' | 'leaderboard'): Promise<void> {
    haptics.tap();
    const r = kind === 'achievements' ? await this.games.showAchievements() : await this.games.showLeaderboard();
    if (r === 'signed-out') this.note(t(this.games.name === 'Game Center' ? 'jeux_connexion_ios' : 'jeux_connexion', { name: this.games.name }));
    else if (r === 'unavailable') this.note(t('jeux_indispo', { name: this.games.name }));
  }

  /** Short message under the hearts of the home screen. */
  private note(text: string): void {
    const el = $('home-note');
    el.textContent = text;
    el.hidden = false;
    if (this.noteTimer) clearTimeout(this.noteTimer);
    this.noteTimer = setTimeout(() => (el.hidden = true), 4500);
  }

  // ------------------------------------------------------------------ navigation

  show(screen: ScreenName): void {
    this.screen = screen;
    for (const name of ['home', 'map', 'game', 'journal', 'trophies'] as const) $(`screen-${name}`).classList.toggle('on', name === screen);
    this.board.setBoardVisible(screen === 'game');
    // The canvas is transparent: hide it outright off the game screen, otherwise a
    // running tween can bring pieces back on top of the home or map screens.
    $('stage').style.visibility = screen === 'game' ? '' : 'hidden';
    this.loop.setActive(screen === 'game');
    if (screen !== 'game') {
      this.game.hideHand();
      this.game.hideInfo();
      this.loop.renderOnce();
    }
    if (screen === 'home') this.renderHome();
    if (screen === 'map') this.renderMap();
    if (screen === 'journal') this.renderJournal();
    if (screen === 'trophies') this.renderTrophies();
  }

  play(id: number): void {
    const json = levelById(id);
    if (!json) return;
    this.closeAll();
    if (id <= LEVELS.length) this.save.data.current = id;
    // A new chapter starts with full lives: the first time its first level is opened.
    const ci = CHAPTERS.findIndex((c) => c.from === id);
    const d = this.save.data;
    if (ci >= 0 && ci > d.chapterRefill) {
      d.chapterRefill = ci;
      if (this.lives() < MAX_LIVES) {
        d.lives = fullLives(Date.now());
        this.toast(t('vies_nouveau_chapitre'), t(CHAPTERS[ci].key));
      }
    }
    this.save.save();
    this.show('game');
    // Back from the menu to the level in progress: the board is as it was left (pieces, hints used).
    if (this.game.json?.id === id && this.game.state && this.game.state.phase !== Phase.Won) this.game.refreshHud();
    else this.game.start(json);
    // The level's bulbs, prepared now: opening the result screen stays cheap.
    $('win-figure').innerHTML = json.targets.map((t) => `<span class="win-bulb">${bulbSvg(BEAM_CSS[COLOR_MASK[t.color]])}</span>`).join('');
    this.renderHearts($('hud-hearts'));
    this.relayout();
    if (this.lives() <= 0 && !isTutorial(json)) this.openLives();
    else this.introduce(json);
  }

  /** First time an element appears: a card saying what it does. */
  private introduce(json: LevelJSON): void {
    const fresh = levelElements(json).filter((e) => !this.save.data.seen.includes(e.kind));
    if (!fresh.length) return;
    const list = $('intro-list');
    list.replaceChildren();
    for (const e of fresh) {
      const li = document.createElement('li');
      li.innerHTML = `<span class="chip">${elementSvg(e.kind, e.color, e.dir)}</span>`;
      const div = document.createElement('div');
      const b = document.createElement('b');
      b.textContent = elementTitle(e.kind);
      const p = document.createElement('p');
      p.textContent = elementText(e.kind, e.color);
      div.append(b, p);
      li.appendChild(div);
      list.appendChild(li);
    }
    this.introPending = fresh.map((e) => e.kind);
    this.open('intro');
  }

  relayout(): void {
    const slot = $('board-slot').getBoundingClientRect();
    this.board.layout(
      { x: slot.left + 8, y: slot.top + 4, w: slot.width - 16, h: Math.max(40, slot.height - 8) },
      window.innerWidth,
      window.innerHeight,
    );
    this.game.relayout();
    this.loop.renderOnce();
  }

  private renderHome(): void {
    const id = Math.min(this.save.data.current, LEVELS.length);
    $('home-level').textContent = `${t('numero')} ${pad2(id)}`;
    if (!$('home-glyph').firstChild) $('home-glyph').innerHTML = homeSceneSvg();
    // Up late: the bulbs keep you company (once per launch).
    const h = new Date().getHours();
    if (!this.nightShown && h >= 0 && h < 5) {
      this.nightShown = true;
      setTimeout(() => {
        if (this.screen === 'home' && !this.overlays.length) this.foundEgg('night');
        else this.nightShown = false;
      }, 1600);
    }
    this.renderHearts($('home-hearts'));
    this.renderHomeChapter(id);
    this.renderSky();
    // The menu, each entry with where the player stands.
    const d = this.save.data;
    const ci = CHAPTERS.findIndex((c) => id >= c.from && id <= c.to);
    const ch = CHAPTERS[ci];
    const inChap = ch ? LEVELS.slice(ch.from - 1, ch.to).filter((l) => (d.stars[l.id - 1] ?? 0) > 0).length : 0;
    $('menu-map-sub').textContent = ch ? `${t('chapitre')} ${ci + 1} · ${inChap}/${ch.to - ch.from + 1}` : '';
    const unread = journalBits(d.stars) & ~d.pagesRead;
    $('menu-journal-sub').textContent = unread ? t('menu_nouveau') : t('menu_pages', { n: PAGES.length });
    $('menu-journal').classList.toggle('new', unread !== 0);
    const earnedKeys = earnedAchievements(d.stars, LEVELS.length, { prismOpen: d.prismOpen });
    $('menu-trophies-sub').textContent = `${earnedKeys.length} / ${ACHIEVEMENTS.length}`;
  }

  /** Home: the chapter in progress, as its string of bulbs ("one more to finish it"). */
  private renderHomeChapter(id: number): void {
    const el = $('home-chapter');
    const d = this.save.data;
    // Just after a win: the bench of the level won, its iris opening, its light running on.
    const just = this.homeJust;
    this.homeJust = 0;
    const at = just && just <= LEVELS.length ? just : id;
    const ci = CHAPTERS.findIndex((c) => at >= c.from && at <= c.to);
    if (ci < 0) return;
    const ch = CHAPTERS[ci];
    const levels = LEVELS.slice(ch.from - 1, ch.to);
    const lit = levels.filter((l) => (d.stars[l.id - 1] ?? 0) > 0).length;
    el.innerHTML =
      miniBench(
        levels,
        (l) => (d.stars[l.id - 1] ?? 0) > 0,
        (l) => (l.id === just ? ' just' : l.id === id ? ' next' : ''),
        just,
      ) + `<p class="wc-text">${t('chapitre')} ${ci + 1} · ${t(ch.key)} · <span class="mono">${lit}/6</span></p>`;
    if (just) setTimeout(() => sfx.chime(2), 500);
  }


  /**
   * The sky: one star per level won (brighter with more stars), one constellation per chapter,
   * joined and named once the chapter is complete. Stars of the levels that draw a letter shine
   * gold. At the bottom, a constellation no chapter explains: the Prism, lit once the lock opens.
   */
  /**
   * The sky, behind the home screen: a window on the constellations around the chapter in
   * progress. Every level won is a star; a chapter complete joins its stars and names them.
   */
  private renderSky(): void {
    const d = this.save.data;
    const H = 76 + CHAPTERS.length * SKY_STEP + 150;
    const goldIds = new Set(LETTER_LEVELS);
    let lines = '';
    let stars = '';
    let names = '';
    CHAPTERS.forEach((ch, c) => {
      const k = constellation(c);
      const levels = LEVELS.slice(ch.from - 1, ch.to);
      const won = levels.map((l) => d.stars[l.id - 1] ?? 0);
      const complete = won.every((n) => n > 0);
      if (complete) {
        const pts = k.order.map((i) => k.stars[i].map((v) => v.toFixed(1)).join(',')).join(' ');
        lines += `<polyline class="sky-line" points="${pts}"/>`;
        const y = Math.max(...k.stars.map((p) => p[1])) + 22;
        names += `<text class="sky-name" x="${k.cx.toFixed(1)}" y="${y.toFixed(1)}">${t(`star_${c + 1}` as Key)}</text>`;
      }
      k.stars.forEach(([x, y], i) => {
        const n = won[i];
        const gold = goldIds.has(levels[i]?.id);
        const r = n === 0 ? 1.1 : n === 1 ? 1.8 : n === 2 ? 2.4 : 3;
        const cls = n === 0 ? 'sky-star off' : `sky-star on${n === 3 ? ' s3' : ''}${gold ? ' gold' : ''}`;
        const delay = ((c * 6 + i) * 0.37) % 4;
        if (n > 0) stars += `<circle class="sky-halo${gold ? ' gold' : ''}" cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${(r * 3.2).toFixed(1)}"/>`;
        stars += `<circle class="${cls}" style="animation-delay:-${delay.toFixed(2)}s" cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${r}"/>`;
      });
    });
    // The Prism: three stars in a triangle, and its fan of colours once the lock is open.
    const open = d.prismOpen;
    const py = 76 + CHAPTERS.length * SKY_STEP + 40;
    const tri: [number, number][] = [[SKY_W / 2, py - 26], [SKY_W / 2 + 30, py + 24], [SKY_W / 2 - 30, py + 24]];
    let prism = '';
    if (open) {
      prism += `<line class="sky-fan" x1="${SKY_W / 2 - 130}" y1="${py + 22}" x2="${SKY_W / 2 - 14}" y2="${py + 2}" style="stroke:#fff"/>`;
      prism += `<polygon class="sky-prism" points="${tri.map((p) => p.join(',')).join(' ')}"/>`;
      ['var(--beam-r)', 'var(--beam-g)', 'var(--beam-b)'].forEach((col, i) => {
        prism += `<line class="sky-fan" x1="${SKY_W / 2 + 14}" y1="${py + 2}" x2="${SKY_W / 2 + 120}" y2="${py - 26 + i * 26}" style="stroke:${col}"/>`;
      });
      for (const [x, y] of tri) prism += `<circle class="sky-halo" cx="${x}" cy="${y}" r="10"/><circle class="sky-star on s3" cx="${x}" cy="${y}" r="3.2"/>`;
      prism += `<text class="sky-name sky-secret" x="${SKY_W / 2}" y="${py + 52}">${t('chap_secret')}</text>`;
    } else {
      for (const [x, y] of tri) prism += `<circle class="sky-star ghost" cx="${x}" cy="${y}" r="1.4"/>`;
    }
    // The window: the current constellation a little above the middle; at the very end, the Prism.
    const cur = Math.min(CHAPTERS.length - 1, Math.floor((Math.min(d.current, LEVELS.length) - 1) / 6));
    const VH = 620;
    const focus = allLit(d.stars) ? py : 76 + cur * SKY_STEP + 40;
    const y0 = Math.max(0, Math.min(H - VH, focus - VH * 0.3));
    $('home-sky').innerHTML =
      `<svg class="sky-svg" viewBox="0 ${y0.toFixed(0)} ${SKY_W} ${VH}" preserveAspectRatio="xMidYMin slice" aria-hidden="true">` +
      `<g>${lines}</g><g>${stars}</g><g>${names}</g><g>${prism}</g></svg>`;
  }

  /**
   * Achievements, in the app: each with its progress. The two of the riddle stay hidden until
   * earned. Game Center / Play Games, when signed in, come as two links at the bottom.
   */
  private renderTrophies(): void {
    const d = this.save.data;
    const x = { prismOpen: d.prismOpen };
    let got = 0;
    const rows = ACHIEVEMENTS.map((a) => {
      const [cur, max] = a.progress(d.stars, LEVELS.length, x);
      const ok = cur >= max;
      if (ok) got++;
      const secret = a.hidden && !ok;
      const title = secret ? t('succes_cache') : t(`ach_${a.key}_t` as Key);
      const desc = secret ? t('succes_cache_d') : t(`ach_${a.key}_d` as Key);
      const bar = ok || secret || max <= 1 ? '' : `<span class="tr-bar"><span style="width:${Math.round((100 * cur) / max)}%"></span></span><span class="tr-count mono">${cur} / ${max}</span>`;
      return (
        `<li class="trophy${ok ? ' ok' : ''}${secret ? ' tr-hidden' : ''}"><span class="tr-icon">${secret ? '?' : ICONS.trophy}</span>` +
        `<span class="tr-text"><b>${title}</b><span>${desc}</span>${bar}</span></li>`
      );
    }).join('');
    $('trophies-count').textContent = `${got} / ${ACHIEVEMENTS.length}`;
    const native = this.games.available
      ? `<p class="tr-note">${t('succes_natif', { name: this.games.name })}</p><div class="tr-native"><button class="btn btn-ghost" id="tr-gc">${ICONS.trophy}<span>${this.games.name}</span></button>` +
        `<button class="btn btn-ghost" id="tr-lb">${ICONS.podium}<span>${t('classement')}</span></button></div>`
      : '';
    $('trophies').innerHTML = `<ul class="trophy-list">${rows}</ul>${native}`;
    $('trophies').querySelector('#tr-gc')?.addEventListener('click', () => void this.openGames('achievements'));
    $('trophies').querySelector('#tr-lb')?.addEventListener('click', () => void this.openGames('leaderboard'));
  }

  /** The inventor's notebook: all its pages, then the lock once every level is done. */
  private renderJournal(): void {
    const d = this.save.data;
    const sketchColor: Record<string, number> = { filter: 1, dichroic: 4, source: 7 };
    const num = (n: number) => String(n).padStart(2, '0');
    // A lab notebook, one page per experiment: graph paper, a red margin, ink sketches.
    const leaves: string[] = [];
    let clue = 0;
    PAGES.forEach((p, i) => {
      // Clues are numbered like experiments (one per letter, in the order of the word).
      const meta = `<span class="entry-meta">${p.clue ? `${t('carnet_exp')} ${num(++clue)}` : t('carnet_note')}</span>`;
      const head =
        i === 0
          ? `<header class="nb-head"><span class="nb-label">${t('carnet_label')}</span>` +
            `<h3 class="nb-title">${t('carnet_titre')}</h3><p class="nb-intro">${t('carnet_intro')}</p>` +
            `<span class="nb-stamp mono">${t('completion', { n: completion(d.stars) })}</span></header>`
          : '';
      leaves.push(
        head +
          `<article class="entry${d.pagesRead & (1 << i) ? '' : ' fresh'}${p.clue ? ' clue' : ' note'}">${meta}` +
          `<h3>${t(`page_${i}_t` as Key)}</h3><p>${t(`page_${i}` as Key)}</p>` +
          `<figure class="fig${i % 2 ? ' tilt' : ''}">${elementSvg(p.sketch, sketchColor[p.sketch] ?? 0, p.sketch === 'source' ? 1 : 0)}<figcaption>fig. ${i + 1}</figcaption></figure></article>`,
      );
    });
    const ended = BONUS.length > 0 && (d.stars[BONUS[BONUS.length - 1].id - 1] ?? 0) > 0;
    // The lock: only once every level is lit, so that no letter can be guessed from the others.
    if (allLit(d.stars)) {
      const word = d.prismOpen ? CODE : this.lockWord;
      leaves.push(
        `<section class="lock${d.prismOpen ? ' open' : ''}"><span class="entry-meta">${t('carnet_exp')} ${num(clue + 1)}</span><h3>${t('serrure_titre')}</h3>` +
          `<p class="j-hint">${t(d.prismOpen ? 'serrure_ouverte' : 'serrure_texte')}</p>` +
          `<div class="wheels">${[...word]
            .map(
              (ch, i) =>
                `<div class="wheel" data-i="${i}"><button class="wh-up" aria-label="+" data-i="${i}" data-d="1"${d.prismOpen ? ' disabled' : ''}></button>` +
                `<span class="wh-ch mono">${ch}</span>` +
                `<button class="wh-dn" aria-label="-" data-i="${i}" data-d="-1"${d.prismOpen ? ' disabled' : ''}></button></div>`,
            )
            .join('')}</div>` +
          (d.prismOpen && !ended ? `<button class="btn btn-primary" id="j-prism">${t('prisme_ouvrir')}</button>` : '') +
          `</section>`,
      );
    }
    // The last page, written once the Prism is lit to the end.
    if (ended)
      leaves.push(
        `<article class="entry epilogue"><span class="entry-meta">✦</span>` +
          `<h3>${t('epilogue_t')}</h3><p>${t('epilogue')}</p><span class="nb-sign">A.</span>` +
          `<figure class="fig">${elementSvg('rainbow', 0, 0)}<figcaption>fig. ✦</figcaption></figure></article>`,
      );
    const n = leaves.length;
    this.leaf = Math.max(0, Math.min(n - 1, this.leaf));
    $('journal').innerHTML =
      `<div class="book">${leaves
        .map((h, i) => `<div class="leaf${i === this.leaf ? ' here' : ''}" data-i="${i}" style="z-index:${n - i}"><div class="leaf-in">${h}</div><span class="folio">${i + 1}</span></div>`)
        .join('')}</div>` +
      `<div class="book-nav"><button class="icon-btn" id="leaf-prev" data-dir="-1" aria-label="&lt;"></button>` +
      `<span class="book-count mono" id="leaf-count">${this.leaf + 1} / ${n}</span>` +
      `<button class="icon-btn" id="leaf-next" data-dir="1" aria-label="&gt;"></button></div>`;
    $('leaf-prev').innerHTML = ICONS.back;
    $('leaf-next').innerHTML = ICONS.back;
    this.syncLeaves(false);
    $('leaf-prev').addEventListener('click', () => this.turnLeaf(-1));
    $('leaf-next').addEventListener('click', () => this.turnLeaf(1));
    // Swipe to turn the page.
    const book = $('journal').querySelector<HTMLElement>('.book')!;
    let x0 = 0;
    let y0 = 0;
    book.addEventListener('touchstart', (e) => ((x0 = e.touches[0].clientX), (y0 = e.touches[0].clientY)), { passive: true });
    book.addEventListener('touchend', (e) => {
      const dx = e.changedTouches[0].clientX - x0;
      const dy = e.changedTouches[0].clientY - y0;
      if (Math.abs(dx) > 45 && Math.abs(dx) > Math.abs(dy) * 1.4) this.turnLeaf(dx < 0 ? 1 : -1);
    });
    $('journal').querySelector('#j-prism')?.addEventListener('click', () => this.openSecret());
    $('journal')
      .querySelectorAll<HTMLButtonElement>('.wheel button')
      .forEach((b) => b.addEventListener('click', () => this.turnWheel(Number(b.dataset.i), Number(b.dataset.d))));
    d.pagesRead = journalBits(d.stars);
    this.save.save();
  }

  /**
   * Turning a page: the page lifts from the left edge, its shadow falls on the next one.
   * Back: the previous page comes down over the current one.
   */
  private turnLeaf(dir: number): void {
    const leaves = [...$('journal').querySelectorAll<HTMLElement>('.leaf')];
    const next = this.leaf + dir;
    if (next < 0 || next >= leaves.length) return;
    const from = leaves[this.leaf];
    const to = leaves[next];
    this.leaf = next;
    sfx.page();
    haptics.tap();
    if (dir > 0) {
      to.classList.add('here');
      from.classList.add('turn-out');
      setTimeout(() => from.classList.remove('turn-out', 'here'), 620);
    } else {
      to.classList.add('here', 'turn-in');
      setTimeout(() => {
        to.classList.remove('turn-in');
        from.classList.remove('here');
      }, 620);
    }
    this.syncLeaves(true);
  }

  private syncLeaves(_animated: boolean): void {
    const n = $('journal').querySelectorAll('.leaf').length;
    $('leaf-count').textContent = `${this.leaf + 1} / ${n}`;
    ($('leaf-prev') as HTMLButtonElement).disabled = this.leaf === 0;
    ($('leaf-next') as HTMLButtonElement).disabled = this.leaf === n - 1;
  }

  /** One wheel of the lock turns by a letter. The right word opens it. */
  private turnWheel(i: number, step: number): void {
    const d = this.save.data;
    if (d.prismOpen) return;
    const w = [...this.lockWord];
    w[i] = String.fromCharCode(65 + ((w[i].charCodeAt(0) - 65 + step + 26) % 26));
    this.lockWord = w.join('');
    const el = $('journal').querySelector(`.wheel[data-i="${i}"]`);
    const ch = el?.querySelector('.wh-ch');
    if (ch) {
      ch.textContent = w[i];
      ch.classList.remove(step > 0 ? 'roll-dn' : 'roll-up');
      void (ch as HTMLElement).offsetWidth;
      ch.classList.add(step > 0 ? 'roll-up' : 'roll-dn');
    }
    sfx.place();
    haptics.tap();
    if (!codeOk(this.lockWord)) return;
    // Open: the wheels light up one after the other, then the secret chapter is there.
    d.prismOpen = true;
    void this.save.flush();
    void this.games.sync(d.stars, LEVELS.length, { prismOpen: true });
    haptics.success();
    const lock = $('journal').querySelector('.lock');
    lock?.classList.add('opening');
    setTimeout(() => sfx.secret(), 300);
    setTimeout(() => this.renderJournal(), 1900);
  }

  /** The secret chapter: on the map, after the last chapter. */
  private openSecret(): void {
    haptics.success();
    sfx.secret();
    this.show('map');
    requestAnimationFrame(() => $('map-grid').querySelector('.chapter.prism-ch')?.scrollIntoView({ block: 'center', behavior: 'smooth' }));
  }

  /**
   * The map: one optical bench per chapter, and all the benches make one path of light. It comes
   * from a projector at the top, crosses each bench (left to right, then right to left), goes
   * through every element whose iris is open and takes its colour, and stops at the first closed
   * iris: the level to play. Just after a win, that level's iris opens and the light runs on.
   */
  private renderMap(): void {
    const list = $('map-grid');
    list.replaceChildren();
    const d = this.save.data;
    const done = (id: number) => (d.stars[id - 1] ?? 0) > 0;
    const total = d.stars.reduce((sum, s) => sum + (s || 0), 0);
    $('map-total').textContent = `${total} / ${LEVELS.length * 3}`;
    const just = this.mapJust;
    this.mapJust = 0;
    // The benches, in the order the light visits them; the Prism follows once the lock is open.
    const benches: { levels: LevelJSON[]; secret: boolean; ci: number }[] = CHAPTERS.map((ch, ci) => ({ levels: LEVELS.slice(ch.from - 1, ch.to), secret: false, ci }));
    if (d.prismOpen && BONUS.length) benches.push({ levels: BONUS, secret: true, ci: CHAPTERS.length });
    let prev: LevelJSON | undefined;
    benches.forEach(({ levels, secret, ci }, bi) => {
      if (!levels.length) return;
      const rtl = bi % 2 === 1;
      const n = levels.length;
      const got = levels.reduce((sum, l) => sum + (d.stars[l.id - 1] ?? 0), 0);
      const complete = levels.every((l) => done(l.id));
      const sec = document.createElement('section');
      const unlocked = secret ? true : CHAPTERS[ci].from <= d.unlocked;
      sec.className = `chapter${secret ? ' prism-ch' : ''}${unlocked ? '' : ' dark'}${complete ? ' complete' : ''}${got === n * 3 ? ' perfect' : ''}${rtl ? ' rtl' : ''}`;
      // Light arriving at this bench, and the delays of the run after a win.
      const inLit = !prev || done(prev.id);
        const fromPrev = !!prev && prev.id === just;
      const side = rtl ? 'right' : 'left';
      let path = '';
      // Into the bench: down the side from the bench above (a mirror turns it), or from the projector.
      if (prev) path += `<span class="vseg in ${side}${inLit ? '' : ' dark'}${fromPrev ? ' grow' : ''}" style="--delay:1.5s"></span><span class="corner in ${side}"></span>`;
      else path += `<span class="proj"></span>`;
      let segs = `<span class="seg edge in ${side}${inLit ? '' : ' dark'}${fromPrev ? ' grow' : ''}" style="--delay:1.85s"></span>`;
      for (let k = 1; k < n; k++) {
        const a = levels[k - 1];
        segs += segment(k - 1, n, done(a.id) ? (a.id === just ? 'grow' : '') : 'dark', rtl);
      }
      const last = levels[n - 1];
      const outLit = done(last.id);
      const outGrow = last.id === just;
      const out = rtl ? 'left' : 'right';
      const more = bi < benches.length - 1;
      if (more) {
        segs += `<span class="seg edge out ${out}${outLit ? '' : ' dark'}${outGrow ? ' grow' : ''}" style="--delay:1s"></span>`;
        path += `<span class="corner out ${out}"></span><span class="vseg out ${out}${outLit ? '' : ' dark'}${outGrow ? ' grow' : ''}" style="--delay:1.3s"></span>`;
      }
      sec.innerHTML =
        `<header class="chapter-head"><span class="chapter-kicker">${secret ? '✦' : `${t('chapitre')} ${ci + 1}`}</span>` +
        `<h2 class="chapter-name">${secret ? t('chap_secret') : t(CHAPTERS[ci].key)}</h2>` +
        `<span class="chapter-stars mono"><span class="mini-star">${ICONS.star}</span>${got}/${n * 3}</span></header>` +
        `<div class="garland"><div class="wire">${benchSvg()}</div>${segs}<div class="bulbs"></div></div>` +
        path;
      const row = sec.querySelector('.bulbs')!;
      levels.forEach((lvl, i) => {
        const stars = d.stars[lvl.id - 1] ?? 0;
        // Secret levels open one after the other, from the first.
        const locked = secret ? i > 0 && !done(levels[i - 1].id) : lvl.id > d.unlocked;
        const reached = secret ? !locked && !stars : lvl.id === d.current;
        const b = document.createElement('button');
        b.className =
          `lvl${stars > 0 ? ' on' : ''}${locked ? ' locked' : ''}${reached ? ' current' : ''}` +
          `${lvl.id === just ? ' just' : ''}${stars > 0 && LETTER_LEVELS.includes(lvl.id) ? ' glint' : ''}`;
        b.innerHTML =
          `<span class="lvl-bulb">${opticSvg(opticOf(lvl.id))}</span>` +
          `<span class="lvl-num mono">${secret ? i + 1 : pad2(lvl.id)}</span>` +
          `<span class="lvl-stars">${[0, 1, 2].map((k) => `<span class="${k < stars ? 'on' : ''}">${ICONS.star}</span>`).join('')}</span>`;
        b.setAttribute('aria-label', locked ? `${t('niveau')} ${lvl.id} · ${t('verrouille')}` : `${t('niveau')} ${lvl.id} · ${stars} ${t('etoiles')}`);
        if (locked) b.disabled = true;
        else b.addEventListener('click', () => this.play(lvl.id));
        row.appendChild(b);
      });
      list.appendChild(sec);
      prev = last;
    });
    // Where each bench's axis sits in its chapter: the light comes down the side to it.
    for (const sec of list.querySelectorAll<HTMLElement>('.chapter')) {
      const g = sec.querySelector<HTMLElement>('.garland');
      if (g) sec.style.setProperty('--ax', `${g.offsetTop + AXIS}px`);
    }
    list.querySelector('.current')?.closest('.chapter')?.scrollIntoView({ block: 'center' });
    if (just) setTimeout(() => sfx.chime(2), 450);
  }

  // ------------------------------------------------------------------ overlays

  private open(name: OverlayName): void {
    const id = name === 'settings' ? 'ov-pause' : `ov-${name}`;
    $(id).hidden = false;
    if (!this.overlays.includes(name)) this.overlays.push(name);
    this.game.paused = this.overlays.some((o) => o !== 'win');
    this.game.hideHand();
    this.game.hideInfo();
  }

  private close(name: OverlayName): void {
    const id = name === 'settings' ? 'ov-pause' : `ov-${name}`;
    $(id).hidden = true;
    this.overlays = this.overlays.filter((o) => o !== name);
    this.game.paused = this.overlays.some((o) => o !== 'win');
    if (name === 'lives' && this.livesTimer) {
      clearInterval(this.livesTimer);
      this.livesTimer = null;
    }
    if (!this.game.paused) this.game.relayout();
  }

  private closeAll(): void {
    for (const o of [...this.overlays]) if (o !== 'ad') this.close(o);
  }

  openPause(): void {
    if (this.screen !== 'game' || this.overlays.length) return;
    $('pause-title').textContent = t('pause');
    $('pause-actions').hidden = false;
    $('p-quit').hidden = false;
    $('p-close').hidden = true;
    this.refreshSettings();
    this.open('pause');
  }

  /** How stars and coins work. */
  private openStars(): void {
    $('rules-coins').textContent = t('regle_jetons', { gain: LEVEL_REWARD, cout: HINT_COST });
    this.open('stars');
  }

  private openSettings(): void {
    $('pause-title').textContent = t('reglages');
    $('pause-actions').hidden = true;
    $('p-quit').hidden = true;
    $('p-close').hidden = false;
    this.refreshSettings();
    this.open('settings');
  }

  private refreshSettings(): void {
    const s = this.save.data.settings;
    const set = (id: string, on: boolean) => {
      const el = $(id);
      el.textContent = on ? t('oui') : t('non');
      el.classList.toggle('off', !on);
    };
    set('s-sound-v', s.sound);
    set('s-haptics-v', s.haptics);
    $('s-lang-v').textContent = getLang() === 'fr' ? 'Français' : 'English';
    $('s-theme-v').textContent = t(s.theme === 'day' ? 'theme_jour' : s.theme === 'auto' ? 'theme_auto' : 'theme_nuit');
    const found = this.save.data.eggs.filter((e) => (EGGS as readonly string[]).includes(e)).length;
    $('s-eggs').hidden = found === 0;
    $('s-eggs-v').textContent = `${found} / ${EGGS.length}`;
    $('s-ads').hidden = !this.ads.hasPrivacyOptions;
  }

  private openWin(json: LevelJSON, stars: number, s: GameState): void {
    $('win-kicker').textContent = json.id > LEVELS.length ? `${t('chap_secret')} · ✦ ${json.id - LEVELS.length}` : `Lumigram · ${t('numero')} ${pad2(json.id)}`;
    $('win-tries').textContent = String(s.attempts);
    $('win-pieces').textContent = String(s.level.pieceCount);
    const starEls = [...$('win-stars').children] as HTMLElement[];
    for (const el of starEls) el.classList.remove('on');
    $('w-next').hidden = json.id >= LEVELS.length + BONUS.length;
    const story = $('win-story');
    const last = BONUS.length > 0 && json.id === BONUS[BONUS.length - 1].id;
    const lines = [
      last ? t('fin_prisme') : '',
    ].filter(Boolean);
    story.innerHTML = lines.join('<br>');
    story.hidden = !lines.length;
    $('win-title').textContent = json.id === 42 ? t('egg_42') : t('reussi');
    const w = this.lastWin;
    // What cost the third star.
    const why = [
      s.attempts > 1 ? t('raison_essai', { n: s.attempts }) : '',
      s.hintsUsed > 0 ? t('raison_indice') : '',
      s.previewUsed ? t('raison_apercu') : '',
    ].filter(Boolean);
    $('win-why').hidden = stars >= 3 || !why.length;
    $('win-why').textContent = t('raison', { r: why.join(', ') });
    $('win-coins').textContent = `+${w.coins}`;
    $('win-coins-box').hidden = w.coins === 0;
    const streakEl = $('win-streak');
    streakEl.hidden = w.streak < 2;
    streakEl.classList.remove('on');
    streakEl.textContent = t('serie', { n: w.streak }) + (w.record ? ` · ${t('record')}` : '');
    this.renderWinChapter(json, w.chapterDone >= 0);
    const bulbs = [...$('win-figure').children] as HTMLElement[];
    for (const b of bulbs) b.classList.remove('on');
    this.open('win');
    // The bulbs light one after the other, then the stars come.
    bulbs.forEach((b, k) => setTimeout(() => b.classList.add('on'), 120 + k * 110));
    // Stars appear one by one, each with a haptic tick.
    const order = [0, 1, 2];
    order.forEach((i, k) => {
      if (i >= stars) return;
      setTimeout(() => {
        starEls[i].classList.add('on');
        haptics.tap();
        sfx.star(k);
      }, 380 + k * 330);
    });
    const after = 380 + Math.max(1, stars) * 330 + 120;
    if (w.streak >= 2) {
      setTimeout(() => {
        streakEl.classList.add('on');
        sfx.streak(w.streak);
      }, after);
    }
    // The chapter's string of bulbs: this level's bulb lights up last.
    setTimeout(() => {
      $('win-chapter').classList.add('on');
      if (w.chapterDone >= 0) {
        haptics.success();
        sfx.win();
      }
    }, after + 250);
  }

  /** Under the result: the chapter as a little string of bulbs, and what finishing it gave. */
  private renderWinChapter(json: LevelJSON, justDone: boolean): void {
    const el = $('win-chapter');
    el.classList.remove('on', 'done');
    const ci = CHAPTERS.findIndex((c) => json.id >= c.from && json.id <= c.to);
    if (ci < 0) {
      el.replaceChildren();
      return;
    }
    const ch = CHAPTERS[ci];
    const levels = LEVELS.slice(ch.from - 1, ch.to);
    const d = this.save.data;
    const lit = levels.filter((l) => (d.stars[l.id - 1] ?? 0) > 0).length;
    el.innerHTML =
      `<p class="wc-text">${justDone ? `<b>${t('chapitre_fini')}</b> · ${t('vies_rechargees')}` : `${t('chapitre')} ${ci + 1} · ${t(ch.key)} · <span class="mono">${lit}/6</span>`}</p>`;
    if (justDone) el.classList.add('done');
  }

  // ------------------------------------------------------------------ easter eggs

  /** n taps on `key` within `ms`: true once reached (and the count starts again). */
  private tapped(key: string, n: number, ms: number): boolean {
    const now = Date.now();
    const list = (this.taps[key] ?? []).filter((x) => now - x < ms);
    list.push(now);
    this.taps[key] = list;
    if (list.length < n) return false;
    this.taps[key] = [];
    return true;
  }

  /** A secret found: a sparkle of sound, a short note, counted in the settings. */
  /** A short message at the top of the screen (the same card as the secrets). */
  private toast(title: string, line: string): void {
    const el = $('secret');
    el.innerHTML = `<b>${title}</b><span>${line}</span>`;
    el.hidden = false;
    el.classList.remove('in');
    void el.offsetWidth;
    el.classList.add('in');
    if (this.secretTimer) clearTimeout(this.secretTimer);
    this.secretTimer = setTimeout(() => (el.hidden = true), 3200);
  }

  private foundEgg(egg: Egg): void {
    const d = this.save.data;
    const first = !d.eggs.includes(egg);
    if (first) {
      d.eggs.push(egg);
      this.save.save();
    }
    sfx.secret();
    haptics.success();
    const el = $('secret');
    const found = d.eggs.filter((e) => (EGGS as readonly string[]).includes(e)).length;
    el.innerHTML = `<b>${t(('egg_' + egg) as Key)}</b><span>${first ? t('secret_trouve') : t('secret_deja')} · ${found}/${EGGS.length}</span>`;
    el.hidden = false;
    el.classList.remove('in');
    void el.offsetWidth;
    el.classList.add('in');
    if (this.secretTimer) clearTimeout(this.secretTimer);
    this.secretTimer = setTimeout(() => (el.hidden = true), 3200);
  }

  private openLives(): void {
    if (!$('l-bulb').firstChild) $('l-bulb').innerHTML = bulbSvg('var(--accent)');
    this.renderHearts($('l-hearts'));
    this.updateLivesTimer();
    this.open('lives');
    if (this.livesTimer) clearInterval(this.livesTimer);
    this.livesTimer = setInterval(() => this.updateLivesTimer(), 1000);
  }

  private updateLivesTimer(): void {
    const now = Date.now();
    const n = this.lives();
    if (n > 0 && this.overlays.includes('lives')) {
      // A life came back while waiting: play on.
      this.close('lives');
      this.renderHearts($('hud-hearts'));
      return;
    }
    const ms = msToNext(this.save.data.lives, now);
    $('l-timer').textContent = formatCountdown(ms);
    const ring = $('l-ring');
    ring.style.strokeDasharray = `${RING}`;
    ring.style.strokeDashoffset = `${RING * (ms / REGEN_MS)}`;
  }

  /** Development ad: a short overlay with a countdown. */
  private fakeAd(seconds: number): Promise<boolean> {
    return new Promise((resolve) => {
      this.open('ad');
      let left = seconds;
      const tick = () => {
        $('ad-count').textContent = t('pub_recompense', { s: left });
        if (left-- <= 0) {
          clearInterval(timer);
          this.close('ad');
          resolve(true);
        }
      };
      const timer = setInterval(tick, 1000);
      tick();
    });
  }

  // ------------------------------------------------------------------ events

  private bind(): void {
    $('home-continue').addEventListener('click', () => this.play(Math.min(this.save.data.current, LEVELS.length)));
    $('menu-map').addEventListener('click', () => this.show('map'));
    $('menu-trophies').addEventListener('click', () => this.show('trophies'));
    $('trophies-back').addEventListener('click', () => this.show('home'));
    $('menu-journal').addEventListener('click', () => {
      haptics.tap();
      this.show('journal');
    });
    $('journal-back').addEventListener('click', () => this.show('home'));
    $('home-settings').addEventListener('click', () => this.openSettings());
    $('map-back').addEventListener('click', () => this.show('home'));
    $('btn-pause').addEventListener('click', () => this.openPause());
    for (const id of ['hud-coins-btn', 'win-why', 's-help']) $(id).addEventListener('click', () => this.openStars());
    $('stars-ok').addEventListener('click', () => this.close('stars'));
    $('btn-menu').addEventListener('click', () => {
      if (!this.overlays.length) this.show('home');
    });

    $('p-resume').addEventListener('click', () => this.close('pause'));
    $('p-restart').addEventListener('click', () => {
      this.close('pause');
      this.game.restart();
    });
    $('p-quit').addEventListener('click', () => {
      this.close('pause');
      this.show('map');
    });
    $('p-close').addEventListener('click', () => this.close('settings'));
    $('s-sound').addEventListener('click', () => {
      sfx.unlock();
      this.save.data.settings.sound = sfx.enabled = !this.save.data.settings.sound;
      sfx.tap();
      this.save.save();
      this.refreshSettings();
    });
    $('s-haptics').addEventListener('click', () => {
      this.save.data.settings.haptics = haptics.enabled = !this.save.data.settings.haptics;
      haptics.tap();
      this.save.save();
      this.refreshSettings();
    });
    $('s-ads').addEventListener('click', () => void this.ads.showPrivacyOptions());
    $('s-theme').addEventListener('click', () => {
      const s = this.save.data.settings;
      s.theme = THEME_CYCLE[(THEME_CYCLE.indexOf(s.theme) + 1) % THEME_CYCLE.length];
      haptics.tap();
      sfx.tap();
      this.save.save();
      this.applyTheme();
      this.refreshSettings();
    });

    // ---- easter eggs
    $('home-glyph').addEventListener('click', () => {
      const bulb = $('home-glyph').querySelector('.scene-bulb');
      bulb?.classList.remove('poke');
      void (bulb as HTMLElement | null)?.getBoundingClientRect();
      bulb?.classList.add('poke');
      sfx.chime((this.taps.disco?.length ?? 0) % 5);
      if (this.tapped('disco', 5, 2500)) {
        this.board.disco = !this.board.disco;
        document.documentElement.classList.toggle('disco', this.board.disco);
        this.foundEgg('disco');
      }
    });
    document.querySelector('.logo')!.addEventListener('click', () => {
      if (!this.tapped('fiat', 7, 3000)) return;
      const logo = document.querySelector('.logo') as HTMLElement;
      logo.textContent = 'Fiat lux';
      logo.classList.add('fiat');
      this.foundEgg('fiat');
      setTimeout(() => {
        logo.textContent = 'Lumigram';
        logo.classList.remove('fiat');
      }, 2600);
    });
    $('map-total').addEventListener('click', () => {
      if (!this.tapped('party', 3, 1500)) return;
      const list = $('map-grid');
      list.classList.remove('party');
      void list.offsetWidth;
      list.classList.add('party');
      setTimeout(() => list.classList.remove('party'), 3200);
      this.foundEgg('party');
    });
    $('s-lang').addEventListener('click', () => {
      const next = getLang() === 'fr' ? 'en' : 'fr';
      setLang(next);
      this.save.data.settings.lang = next;
      this.save.save();
      translateDom();
      this.refreshSettings();
      $('pause-title').textContent = this.overlays.includes('settings') ? t('reglages') : t('pause');
      if (this.screen === 'home') this.renderHome();
      requestAnimationFrame(() => this.relayout());
    });

    $('intro-ok').addEventListener('click', () => {
      this.save.data.seen.push(...this.introPending.filter((k) => !this.save.data.seen.includes(k)));
      this.introPending = [];
      this.save.save();
      this.close('intro');
    });
    $('w-next').addEventListener('click', () => {
      const id = this.game.json?.id ?? 0;
      // In the secret chapter, on to its next level. Otherwise back to the workshop: the bench
      // there shows the iris of this level opening and the light going on to the next one.
      if (id > LEVELS.length) this.play(id + 1);
      else {
        this.close('win');
        this.show('home');
      }
    });
    $('w-replay').addEventListener('click', () => this.play(this.game.json?.id ?? 1));
    $('w-map').addEventListener('click', () => {
      this.close('win');
      this.show('map');
    });

    $('l-close').addEventListener('click', () => {
      this.close('lives');
      this.show('home');
    });
    $('l-later').addEventListener('click', () => {
      this.close('lives');
      this.show('home');
    });
    $('l-ad').addEventListener('click', async () => {
      $('l-note').hidden = true;
      const result = await this.ads.showRewarded();
      if (result === 'unavailable') $('l-note').hidden = false;
      if (result !== 'rewarded') return;
      this.save.data.lives = addLife(this.save.data.lives, Date.now());
      void this.save.flush();
      this.close('lives');
      this.renderHearts($('hud-hearts'));
      haptics.success();
      // The board stays as the player left it: the plan is kept after a failed launch.
    });
  }

  /** Android back button. Returns false when the app should exit. */
  back(): boolean {
    const top = this.overlays[this.overlays.length - 1];
    if (top === 'ad') return true;
    if (top === 'intro') {
      $('intro-ok').click();
      return true;
    }
    if (top === 'pause' || top === 'settings' || top === 'stars') {
      this.close(top);
      return true;
    }
    if (top === 'win') {
      this.close('win');
      this.show('map');
      return true;
    }
    if (top === 'lives') {
      this.close('lives');
      this.show('home');
      return true;
    }
    if (this.screen === 'game') {
      this.openPause();
      return true;
    }
    if (this.screen === 'map') {
      this.show('home');
      return true;
    }
    return false;
  }

  /** App goes to the background: pause a running level and save. */
  background(): void {
    if (this.screen === 'game' && !this.overlays.length && this.game.state && !this.game.busy) this.openPause();
    void this.save.flush();
    sfx.suspend();
  }

  foreground(): void {
    sfx.resume();
    this.renderHearts($('hud-hearts'));
    this.renderHearts($('home-hearts'));
    if (this.overlays.includes('lives')) this.updateLivesTimer();
  }

  dispose(): void {
    if (this.heartsTimer) clearInterval(this.heartsTimer);
  }
}
