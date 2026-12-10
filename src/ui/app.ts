/**
 * Application shell: screens (home, map, game), overlays (pause/settings, level complete,
 * out of lives, fake ad), lives, save, settings, Android back button and background pause.
 */
import { LEVELS } from '../levels';
import type { LevelJSON } from '../engine/level';
import type { GameState } from '../engine/game';
import { settle, loseLife, addLife, msToNext, formatCountdown, MAX_LIVES, REGEN_MS } from '../engine/lives';
import type { BoardRenderer } from '../render/board';
import type { SaveStore } from '../services/save';
import { createAdService, type AdService } from '../services/ads';
import { haptics } from '../services/haptics';
import { sfx } from '../services/audio';
import { getLang, setLang, t, translateDom } from '../i18n';
import { GameController, isTutorial } from './game';
import { ICONS } from './icons';
import { levelElements, elementSvg, elementTitle, elementText } from './elements';
import { figureSvg } from './figure-svg';

type ScreenName = 'home' | 'map' | 'game';
type OverlayName = 'pause' | 'settings' | 'win' | 'lives' | 'ad' | 'intro';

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
  private screen: ScreenName = 'home';
  private overlays: OverlayName[] = [];
  private introPending: string[] = [];
  private livesTimer: ReturnType<typeof setInterval> | null = null;
  private heartsTimer: ReturnType<typeof setInterval> | null = null;

  constructor(
    private readonly save: SaveStore,
    private readonly board: BoardRenderer,
    private readonly loop: LoopControl,
  ) {
    this.ads = createAdService((s) => this.fakeAd(s));
    void this.ads.init();
    haptics.enabled = save.data.settings.haptics;
    sfx.enabled = save.data.settings.sound;

    this.game = new GameController(board, {
      loseLife: () => {
        this.save.data.lives = loseLife(this.save.data.lives, Date.now());
        void this.save.flush();
        return this.save.data.lives.lives;
      },
      lives: () => this.lives(),
      refreshHearts: (lost) => this.renderHearts($('hud-hearts'), lost),
      completed: (json, stars) => this.completed(json, stars),
      outOfLives: () => this.openLives(),
      watchAd: () => this.ads.showRewarded(),
    });
    this.game.onWinScreen = (json, stars, s) => this.openWin(json, stars, s);
    this.bind();
    this.heartsTimer = setInterval(() => this.tickHearts(), 5000);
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
        h.innerHTML = ICONS.heart;
        el.appendChild(h);
      }
    }
    for (let i = 0; i < MAX_LIVES; i++) {
      const h = el.children[i] as HTMLElement;
      h.className = `heart ${i < n ? 'full' : 'empty'}${lost && i === n ? ' lost' : ''}`;
    }
  }

  private completed(json: LevelJSON, stars: number): void {
    const d = this.save.data;
    d.stars[json.id - 1] = Math.max(d.stars[json.id - 1] ?? 0, stars);
    d.unlocked = Math.max(d.unlocked, Math.min(json.id + 1, LEVELS.length));
    d.current = Math.min(json.id + 1, LEVELS.length);
    // Written right after the win frame (not inside it): keeps the win animation smooth.
    setTimeout(() => void this.save.flush(), 30);
  }

  // ------------------------------------------------------------------ navigation

  show(screen: ScreenName): void {
    this.screen = screen;
    for (const name of ['home', 'map', 'game'] as const) $(`screen-${name}`).classList.toggle('on', name === screen);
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
  }

  play(id: number): void {
    const json = LEVELS[id - 1];
    if (!json) return;
    this.closeAll();
    this.save.data.current = id;
    this.save.save();
    this.show('game');
    this.game.start(json);
    $('win-figure').innerHTML = figureSvg(json); // prepared now: opening the result screen stays cheap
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
    const done = this.save.data.stars.filter((s) => s > 0).length;
    const glyphLevel = LEVELS[Math.max(0, Math.min(LEVELS.length - 1, done > 0 ? id - 2 : 2))];
    $('home-glyph').innerHTML = figureSvg(glyphLevel);
    this.renderHearts($('home-hearts'));
  }

  private renderMap(): void {
    const grid = $('map-grid');
    grid.replaceChildren();
    const d = this.save.data;
    LEVELS.forEach((lvl) => {
      const b = document.createElement('button');
      const locked = lvl.id > d.unlocked;
      b.className = `tile${locked ? ' locked' : ''}${lvl.id === d.current ? ' current' : ''}`;
      const stars = d.stars[lvl.id - 1] ?? 0;
      b.innerHTML =
        `<span class="tile-num">${pad2(lvl.id)}</span>` +
        (locked
          ? `<span class="tile-lock">${ICONS.lock}</span>`
          : `<span class="tile-stars">${[0, 1, 2].map((i) => `<span class="${i < stars ? 'on' : ''}">${ICONS.star}</span>`).join('')}</span>`);
      b.setAttribute('aria-label', locked ? `${t('niveau')} ${lvl.id} · ${t('verrouille')}` : `${t('niveau')} ${lvl.id} · ${stars} ${t('etoiles')}`);
      if (!locked) b.addEventListener('click', () => this.play(lvl.id));
      grid.appendChild(b);
    });
    grid.querySelector('.current')?.scrollIntoView({ block: 'center' });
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
  }

  private openWin(json: LevelJSON, stars: number, s: GameState): void {
    $('win-kicker').textContent = `Lumigram · ${t('numero')} ${pad2(json.id)}`;
    $('win-tries').textContent = String(s.attempts);
    $('win-pieces').textContent = String(s.level.pieceCount);
    const starEls = [...$('win-stars').children] as HTMLElement[];
    for (const el of starEls) el.classList.remove('on');
    $('w-next').hidden = json.id >= LEVELS.length;
    this.open('win');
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
  }

  private openLives(): void {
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
    $('home-map').addEventListener('click', () => this.show('map'));
    $('home-settings').addEventListener('click', () => this.openSettings());
    $('map-back').addEventListener('click', () => this.show('home'));
    $('btn-pause').addEventListener('click', () => this.openPause());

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
    $('w-next').addEventListener('click', () => this.play(Math.min(this.save.data.current, LEVELS.length)));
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
      const ok = await this.ads.showRewarded();
      if (!ok) return;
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
    if (top === 'pause' || top === 'settings') {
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
