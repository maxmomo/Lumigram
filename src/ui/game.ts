/**
 * Game controller: owns the engine state of the current level, maps touch to actions
 * (drag pieces from the tray, move them, tap to turn, drag off the board to take back),
 * consumes engine events (juice) and runs the win / fail sequences.
 * Sequences are driven by the frame dt (not timers), so pausing freezes them cleanly.
 */
import { compileLevel, cellOf, kindCell, cellKind, isPieceCell, orientOf, colorOf, hasColor, Cell, COLOR_MASK, type LevelJSON } from '../engine/level';
import {
  createState, clearBoard, step, launch, place, move, remove, rotate, undo, canUndo, canEdit, applyHint, hintAvailable, predict,
  backToPlan, starsFor, isCorrect, placedCount, Phase, Ev, Act, type GameState,
} from '../engine/game';
import { compositions } from '../engine/beams';
import { LEVELS } from '../levels';
import type { BoardRenderer } from '../render/board';
import { haptics } from '../services/haptics';
import { analytics } from '../services/analytics';
import { sfx } from '../services/audio';
import { t, type Key } from '../i18n';
import type { RewardResult } from '../services/ads';
import { HINT_COST } from '../engine/coins';
import { pieceSvg, elementSvg, elementTitle, elementText, type ElementKind } from './elements';

export interface GameHooks {
  /** Remove one life; returns the lives left. */
  loseLife(): number;
  lives(): number;
  refreshHearts(lost?: boolean): void;
  completed(json: LevelJSON, stars: number): void;
  outOfLives(): void;
  watchAd(): Promise<RewardResult>;
  coins(): number;
  /** Takes `n` coins; false (and nothing taken) when there are not enough. */
  spend(n: number): boolean;
}

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
const pad2 = (n: number) => String(n).padStart(2, '0');
/** Finger travel before a press becomes a drag (px). */
const DRAG_START = 8;

interface Gesture {
  pointerId: number;
  /** tray: a piece from the tray; cell: a placed piece; turn: a pre-placed piece that turns (tap only). */
  kind: 'tray' | 'cell' | 'turn';
  item: number;
  from: number;
  o: number;
  x0: number;
  y0: number;
  moved: boolean;
}

/** Tutorial levels are free: no life lost on a failed launch. */
export const isTutorial = (json: LevelJSON | null): boolean => !!json?.tutorial;

export class GameController {
  state: GameState | null = null;
  json: LevelJSON | null = null;
  paused = false;
  /** Set when a win sequence has finished and the result screen should open. */
  onWinScreen: ((json: LevelJSON, stars: number, s: GameState) => void) | null = null;

  private hintLeft = 1;
  private seq: 'none' | 'fail' | 'win' = 'none';
  private seqT = 0;
  private seqStep = 0;
  private toastT = 0;
  private tutorialDirty = false;
  private adBusy = false;
  private selected = -1;
  private gesture: Gesture | null = null;
  private trayButtons: HTMLButtonElement[] = [];
  private infoT = 0;
  /** Bulbs lit so far in this shot (each one chimes a note higher). */
  private chimes = 0;

  private readonly el = {
    level: $('hud-level'),
    tries: $('hud-try'),
    launch: $<HTMLButtonElement>('btn-launch'),
    toast: $('toast'),
    hand: $('hand'),
    undo: $('b-undo'),
    hint: $('b-hint'),
    hintN: $('b-hint-n'),
    coins: $('hud-coins'),
    lensCase: $('hint-case'),
    preview: $('b-preview'),
    slot: $('board-slot'),
    tray: $('tray'),
    info: $('info'),
  };

  constructor(private readonly board: BoardRenderer, private readonly hooks: GameHooks) {
    this.el.slot.addEventListener('pointerdown', (e) => this.onBoardDown(e));
    window.addEventListener('pointermove', (e) => this.onMove(e));
    window.addEventListener('pointerup', (e) => this.onUp(e, false));
    window.addEventListener('pointercancel', (e) => this.onUp(e, true));
    this.el.launch.addEventListener('click', () => this.doLaunch());
    this.el.undo.addEventListener('click', () => this.useUndo());
    this.el.hint.addEventListener('click', () => void this.useHint());
    this.el.preview.addEventListener('click', () => void this.usePreview());
  }

  get busy(): boolean {
    return this.seq !== 'none';
  }

  /** A rewarded ad is on screen: the app going to the background is the ad, not the player leaving. */
  get adPlaying(): boolean {
    return this.adBusy || Date.now() - this.adEndedAt < 2000;
  }
  private adEndedAt = 0;

  start(json: LevelJSON): void {
    this.json = json;
    const level = compileLevel(json);
    this.state = createState(level);
    this.board.setLevel(level);
    // The secret chapter counts on its own: "Le Prisme ✦ 1".
    const bonus = json.id > LEVELS.length;
    this.el.level.textContent = bonus ? `✦ ${json.id - LEVELS.length}` : pad2(json.id);
    const label = this.el.level.previousElementSibling as HTMLElement | null;
    if (label) label.textContent = bonus ? t('chap_secret') : t('numero_court');
    this.hintLeft = 1;
    analytics.track('level_start', { level: json.id });
    this.buildTray();
    this.newRound();
  }

  /** Pause menu "Restart": empty board (tries and help used are kept). */
  restart(): void {
    if (!this.state) return;
    clearBoard(this.state);
    this.board.resetFx();
    this.newRound();
  }

  private newRound(): void {
    this.seq = 'none';
    this.paused = false;
    this.selected = -1;
    this.gesture = null;
    this.board.drag = null;
    this.el.toast.hidden = true;
    this.refreshHud();
    this.tutorialDirty = true;
  }

  // ------------------------------------------------------------------ tray

  private buildTray(): void {
    const L = this.state!.level;
    this.el.tray.replaceChildren();
    this.trayButtons = L.items.map((it, i) => {
      const b = document.createElement('button');
      b.className = 'piece';
      b.innerHTML = `${pieceSvg(it.kind, it.color)}<span class="badge mono"></span>`;
      b.setAttribute('aria-label', elementTitle(it.kind));
      b.addEventListener('pointerdown', (e) => this.onTrayDown(e, i));
      this.el.tray.appendChild(b);
      return b;
    });
  }

  private refreshTray(): void {
    const s = this.state;
    if (!s) return;
    this.trayButtons.forEach((b, i) => {
      const n = s.left[i];
      (b.lastElementChild as HTMLElement).textContent = String(n);
      b.classList.toggle('empty', n <= 0);
      b.classList.toggle('selected', this.selected === i);
    });
    this.el.tray.classList.toggle('locked', !canEdit(s) || this.busy);
  }

  // ------------------------------------------------------------------ input

  private editable(): boolean {
    const s = this.state;
    return !!s && !this.paused && !this.busy && canEdit(s) && !this.adBusy;
  }

  private onTrayDown(e: PointerEvent, item: number): void {
    e.stopPropagation();
    sfx.unlock();
    const s = this.state;
    if (!s || !this.editable()) return;
    if (s.left[item] <= 0) {
      this.nope(this.trayButtons[item]);
      this.showToast('plus_de_piece', null, true);
      return;
    }
    this.gesture = { pointerId: e.pointerId, kind: 'tray', item, from: -1, o: 0, x0: e.clientX, y0: e.clientY, moved: false };
  }

  private onBoardDown(e: PointerEvent): void {
    sfx.unlock();
    this.hideInfo();
    const s = this.state;
    if (!s || !this.editable()) return;
    const cell = this.board.cellAt(e.clientX, e.clientY);
    if (cell < 0) {
      this.selected = -1;
      this.refreshTray();
      return;
    }
    if (s.item[cell] >= 0) {
      this.gesture = { pointerId: e.pointerId, kind: 'cell', item: s.item[cell], from: cell, o: orientOf(s.type[cell], s.param[cell]), x0: e.clientX, y0: e.clientY, moved: false };
      return;
    }
    if (s.level.turnable[cell]) {
      this.gesture = { pointerId: e.pointerId, kind: 'turn', item: -1, from: cell, o: 0, x0: e.clientX, y0: e.clientY, moved: false };
      return;
    }
    const type = s.type[cell];
    if (type === Cell.Empty && this.selected >= 0) {
      this.afterEdit(place(s, this.selected, cell, 0), cell);
      if (s.left[this.selected] <= 0) this.selected = -1;
      this.refreshTray();
      return;
    }
    // Anything else on the board: say what it does.
    if (type !== Cell.Empty) {
      haptics.tap();
      this.infoAt(cell);
    }
  }

  /** Where a dragged piece is drawn: lifted above the finger so it stays visible. */
  private lift(): number {
    return this.board.cellSize * 0.55;
  }

  private onMove(e: PointerEvent): void {
    const g = this.gesture;
    if (!g || e.pointerId !== g.pointerId) return;
    if (!g.moved && Math.hypot(e.clientX - g.x0, e.clientY - g.y0) < DRAG_START) return;
    g.moved = true;
    if (g.kind === 'turn') return; // pre-placed: turns, never moves
    this.hideInfo();
    const s = this.state!;
    const x = e.clientX;
    const y = e.clientY - this.lift();
    const over = this.board.cellAt(x, y);
    const ok = over >= 0 && (s.type[over] === Cell.Empty || over === g.from);
    this.board.drag = { item: g.item, o: g.o, x, y, from: g.from, over: ok ? over : -1 };
    this.hideHand();
  }

  private onUp(e: PointerEvent, cancelled: boolean): void {
    const g = this.gesture;
    if (!g || e.pointerId !== g.pointerId) return;
    this.gesture = null;
    const s = this.state;
    const drag = this.board.drag;
    this.board.drag = null;
    if (!s || !this.editable() || cancelled) {
      this.refreshTray();
      return;
    }
    if (g.moved && drag) {
      if (drag.over >= 0) {
        if (g.kind === 'tray') this.afterEdit(place(s, g.item, drag.over, 0), drag.over);
        else if (drag.over !== g.from) this.afterEdit(move(s, g.from, drag.over), drag.over);
      } else if (g.kind === 'cell' && !this.board.overBoard(drag.x, drag.y)) {
        // Dropped off the board: back to the tray.
        if (remove(s, g.from) === Act.Ok) {
          sfx.rewind();
          haptics.tap();
          this.tutorialDirty = true;
        }
      }
    } else if (g.kind === 'cell' || g.kind === 'turn') {
      const r = rotate(s, g.from);
      if (r === Act.Ok) {
        sfx.tap();
        haptics.tap();
        this.tutorialDirty = true;
      } else {
        this.board.shake(g.from);
        haptics.no();
        if (r === Act.NotRotatable) this.infoAt(g.from);
        else if (r === Act.Locked) this.showToast('piece_fixe', null, true);
      }
    } else if (g.kind === 'tray') {
      // Tap on a tray piece: select it, then tap a cell to place it.
      this.selected = this.selected === g.item ? -1 : g.item;
      haptics.tap();
      if (this.selected >= 0) {
        const it = s.level.items[g.item];
        const r = this.trayButtons[g.item].getBoundingClientRect();
        this.showInfo(it.kind, it.color, 0, r.left + r.width / 2, r.top, '', 0);
      } else this.hideInfo();
    }
    this.refreshHud();
  }

  private afterEdit(r: Act, cell: number): void {
    if (r === Act.Ok) {
      sfx.place();
      haptics.tap();
      this.board.placed(cell);
      this.tutorialDirty = true;
    } else {
      haptics.no();
    }
    this.refreshHud();
  }

  private nope(el: HTMLElement): void {
    haptics.no();
    sfx.no();
    el.classList.remove('nope');
    void el.offsetWidth; // restart the CSS animation
    el.classList.add('nope');
  }

  private doLaunch(): void {
    const s = this.state;
    if (!s || !this.editable() || this.board.previewing) return;
    this.selected = -1;
    if (launch(s)) {
      this.hideInfo();
      this.chimes = 0;
      this.board.launched();
      sfx.launch();
      haptics.medium();
      this.hideHand();
      this.refreshHud();
    }
  }

  // ------------------------------------------------------------------ boosters

  private useUndo(): void {
    const s = this.state;
    if (!s || !this.editable() || !canUndo(s)) return;
    const cell = undo(s);
    if (cell < 0) return;
    sfx.rewind();
    haptics.tap();
    this.tutorialDirty = true;
    this.refreshHud();
  }

  /** One free hint per level; then coins, or a rewarded ad when there are not enough. */
  private async useHint(): Promise<void> {
    const s = this.state;
    if (!s || !this.editable() || this.board.previewing) return;
    if (!hintAvailable(s)) {
      haptics.no();
      this.showToast('indice_rien', null, true);
      return;
    }
    if (this.hintLeft > 0) this.hintLeft--;
    else if (this.hooks.spend(HINT_COST)) this.showToast('jetons_depenses', null, true, { n: HINT_COST });
    else if (!(await this.rewardedAd())) return;
    if (this.state !== s) return;
    const cell = applyHint(s);
    if (cell < 0) return;
    analytics.track('hint_used', { level: this.json!.id });
    this.board.highlightCell(cell, 1.4);
    this.board.burst(this.board.cx(cell), this.board.cy(cell), 0xffd23f, 14, this.board.cellSize * 2.4, this.board.cellSize * 0.25, 0.5);
    sfx.tap();
    haptics.medium();
    this.tutorialDirty = true;
    this.refreshHud();
  }

  /** Plays a rewarded ad with the game frozen: true when the reward is earned. */
  private async rewardedAd(): Promise<boolean> {
    this.adBusy = true;
    this.paused = true;
    const result = await this.hooks.watchAd();
    this.paused = false;
    this.adBusy = false;
    this.adEndedAt = Date.now(); // a late "app paused" signal from the ad closing must not open the menu
    if (result === 'unavailable') this.showToast('pub_indispo', null, true);
    return result === 'rewarded';
  }

  private async usePreview(): Promise<void> {
    const s = this.state;
    if (!s || !this.editable() || this.board.previewing) return;
    if (!(await this.rewardedAd()) || !this.state || !canEdit(this.state)) return;
    predict(this.state);
    this.state.previewUsed = true;
    this.board.showPreview(3);
    sfx.filter();
  }

  // ------------------------------------------------------------------ frame

  /** Called once per frame by the main loop. Allocation-free on the common path. */
  update(dt: number): void {
    const s = this.state;
    if (!s || this.paused) return;
    if (s.phase === Phase.Firing) step(s, dt);
    for (let i = 0; i < s.evCount; i++) {
      const type = s.evType[i];
      const a = s.evA[i];
      if (type === Ev.TargetHit) {
        this.board.targetHit(a, s.beams.targetMask[a]);
        // Each bulb lit with its exact colour rings one note higher: a little tune per level.
        if (s.beams.targetMask[a] === s.level.targetColor[a]) sfx.chime(this.chimes++);
        else sfx.filter();
        haptics.tap();
      } else if (type === Ev.CrystalHit) {
        this.board.crystalHit(a, s.beams.crystalMask[a]);
        sfx.tap();
      } else if (type === Ev.DarkHit) {
        this.board.darkHit(a, s.beams.darkMask[a]);
        sfx.no();
        haptics.no();
      } else if (type === Ev.RelayOn) {
        this.board.relayOn(a, s.beams.relayMask[a]);
        sfx.relay();
        haptics.tap();
      } else if (type === Ev.Win) this.beginWin();
      else if (type === Ev.Fail) this.beginFail();
    }
    s.evCount = 0;

    if (this.infoT > 0) {
      this.infoT -= dt;
      if (this.infoT <= 0) this.hideInfo();
    }
    if (this.toastT > 0) {
      this.toastT -= dt;
      if (this.toastT <= 0) this.el.toast.hidden = true;
    }
    if (this.seq !== 'none') this.runSequence(dt);
    if (this.tutorialDirty) this.updateTutorial();
  }

  private beginFail(): void {
    this.seq = 'fail';
    this.seqT = 0;
    this.seqStep = 0;
    this.board.fail();
    haptics.error();
    sfx.fail();
    // No message: the board says it (faulty bulbs blink, the missed shot stays as a ghost,
    // the life bulb burns out in the HUD).
    this.hideHand();
    if (!isTutorial(this.json)) {
      this.hooks.loseLife();
      this.hooks.refreshHearts(true);
    }
  }

  private stars(): number {
    const s = this.state!;
    return starsFor(s.attempts, s.hintsUsed > 0 || s.previewUsed);
  }

  /** Extra time on the board before the result screen (the light drawing a letter). */
  private winExtra = 0;
  extendWin(seconds: number): void {
    this.winExtra = Math.max(this.winExtra, seconds);
  }

  private beginWin(): void {
    this.seq = 'win';
    this.seqT = 0;
    this.seqStep = 0;
    this.winExtra = 0;
    this.board.win();
    haptics.success();
    sfx.win();
    this.hideHand();
    this.hooks.completed(this.json!, this.stars());
  }

  private runSequence(dt: number): void {
    const s = this.state!;
    this.seqT += dt;
    if (this.seq === 'fail') {
      // 0-1.2 s: the faulty bases blink, the beams fade; then back to planning, pieces kept.
      if (this.seqT >= 1.3) {
        this.seq = 'none';
        backToPlan(s);
        this.newRound();
        if (this.hooks.lives() <= 0 && !isTutorial(this.json)) this.hooks.outOfLives();
      }
    } else if (this.seq === 'win' && this.seqStep === 0 && this.seqT >= 1.4 + this.winExtra) {
      this.seqStep = 1;
      this.onWinScreen?.(this.json!, this.stars(), s);
    }
  }

  // ------------------------------------------------------------------ HUD

  refreshHud(): void {
    const s = this.state;
    if (!s) return;
    const planning = canEdit(s) && !this.busy;
    this.el.tries.textContent = String(s.phase === Phase.Plan ? s.attempts + 1 : s.attempts);
    this.el.launch.classList.toggle('off', !planning);
    this.el.launch.classList.toggle('ready', planning && placedCount(s) === s.level.pieceCount);
    const coins = this.hooks.coins();
    this.el.coins.textContent = String(coins);
    this.el.lensCase.classList.toggle('empty', this.hintLeft <= 0);
    // Badge: what the next hint costs (free, coins, or an ad).
    const free = this.hintLeft > 0;
    const paid = !free && coins >= HINT_COST;
    if (paid) this.el.hintN.innerHTML = `<span class="coin"></span>${HINT_COST}`;
    else this.el.hintN.textContent = free ? t('offert') : t('pub');
    this.el.hintN.classList.toggle('badge-coin', paid);
    this.el.hintN.classList.toggle('badge-ad', !free && !paid);
    this.el.hint.classList.toggle('disabled', !planning);
    this.el.undo.classList.toggle('disabled', !planning || !canUndo(s));
    this.el.preview.classList.toggle('disabled', !planning);
    this.refreshTray();
  }

  private showToast(title: Key, detail: Key | null, info: boolean, params?: Record<string, number>): void {
    const el = this.el.toast;
    el.className = info ? 'toast info' : 'toast';
    el.replaceChildren();
    const b = document.createElement('b');
    b.textContent = t(title, params);
    el.appendChild(b);
    if (detail) {
      const sp = document.createElement('span');
      sp.textContent = t(detail);
      el.appendChild(sp);
    }
    el.hidden = false;
    this.toastT = info ? 1.3 : 1.8;
  }

  // ------------------------------------------------------------------ info bubble

  /** What the element on a cell is and does. */
  private infoAt(cell: number): void {
    const s = this.state!;
    const L = s.level;
    const type = s.type[cell];
    let kind: ElementKind;
    let color = 0;
    let dir = 0;
    let parts: number[] = [];
    if (type === Cell.Source) {
      const i = L.sourceCell.indexOf(cell);
      kind = 'source';
      color = L.sourceColor[i];
      dir = L.sourceDir[i];
    } else if (type === Cell.Target) {
      kind = 'target';
      color = L.targetColor[L.targetOf[cell]];
      parts = compositions(L).targets[L.targetOf[cell]];
    } else if (type === Cell.Crystal) {
      kind = 'crystal';
      color = L.crystalColor[L.crystalOf[cell]];
      parts = compositions(L).crystals[L.crystalOf[cell]];
    } else if (type === Cell.Wall) kind = 'wall';
    else if (type === Cell.Dark) kind = 'dark';
    else if (type === Cell.Portal) kind = 'portal';
    else if (type === Cell.Sensor || type === Cell.Relay) kind = 'relay';
    else if (isPieceCell(type)) {
      kind = cellKind(type);
      color = colorOf(type, s.param[cell]);
      if (type === Cell.Mirror1) dir = s.param[cell];
      if (type === Cell.Dichroic) dir = 0;
    } else return;
    const fixed = isPieceCell(type) && s.item[cell] < 0;
    const tag = !fixed ? '' : L.turnable[cell] ? t('piece_tourne') : t('piece_fixe');
    this.showInfo(kind, color, dir, this.board.cx(cell), this.board.cy(cell), tag, this.board.cellSize * 0.55, parts);
  }

  /** Bubble above (or below) the point (x, y): icon, name, one sentence. */
  private showInfo(kind: ElementKind, color: number, dir: number, x: number, y: number, tag: string, gap: number, parts: number[] = []): void {
    const el = this.el.info;
    el.querySelector('.info-icon')!.innerHTML = elementSvg(kind, color, dir);
    el.querySelector('b')!.textContent = elementTitle(kind);
    el.querySelector('.info-tag')!.textContent = tag;
    el.querySelector('p')!.textContent = elementText(kind, color, parts);
    el.hidden = false;
    el.classList.remove('below');
    const w = el.offsetWidth;
    const h = el.offsetHeight;
    const left = Math.max(10 + w / 2, Math.min(window.innerWidth - 10 - w / 2, x));
    let top = y - gap - 8;
    if (top - h < 10) {
      top = y + gap + 8;
      el.classList.add('below');
    }
    el.style.left = `${Math.round(left)}px`;
    el.style.top = `${Math.round(top)}px`;
    el.style.setProperty('--arrow', `${Math.round(x - left)}px`);
    el.classList.remove('pop');
    void el.offsetWidth;
    el.classList.add('pop');
    this.infoT = 4;
  }

  hideInfo(): void {
    this.infoT = 0;
    this.el.info.hidden = true;
  }

  // ------------------------------------------------------------------ tutorial hand

  /**
   * Tutorial levels: the hand shows the next step of the solution (drag a piece from the tray,
   * turn a mirror, move a misplaced piece), then points at Launch.
   */
  private updateTutorial(): void {
    this.tutorialDirty = false;
    const s = this.state;
    const json = this.json;
    if (!s || !json?.tutorial || this.busy || this.paused || !canEdit(s)) return this.hideHand();
    const L = s.level;
    for (const p of json.solution) {
      if (isCorrect(s, p)) continue;
      const c = cellOf(L, p.at);
      const x = this.board.cx(c);
      const y = this.board.cy(c);
      if (s.type[c] === kindCell(p.kind)) return this.handTap(x, y); // right piece, wrong way: turn it
      const it = L.items.findIndex((i) => i.cell === kindCell(p.kind) && (!hasColor(p.kind) || i.color === COLOR_MASK[p.color ?? 'W']));
      if (s.type[c] !== Cell.Empty) return this.handTap(x, y);
      if (it >= 0 && s.left[it] > 0) {
        const r = this.trayButtons[it].getBoundingClientRect();
        return this.handDrag(it, r.left + r.width / 2, r.top + r.height / 2, x, y);
      }
      for (let k = 0; k < L.cells; k++) {
        if (s.item[k] === it && !json.solution.some((q) => cellOf(L, q.at) === k && isCorrect(s, q))) {
          return this.handDrag(it, this.board.cx(k), this.board.cy(k), x, y);
        }
      }
      return this.hideHand();
    }
    const r = this.el.launch.getBoundingClientRect();
    this.handTap(r.left + r.width / 2, r.top + r.height / 2);
  }

  private handTap(x: number, y: number): void {
    const h = this.el.hand;
    h.hidden = false;
    h.classList.remove('drag');
    h.style.transform = `translate(${Math.round(x - 17)}px, ${Math.round(y - 6)}px)`;
  }

  /**
   * Drag gesture from (x0, y0) to the cell centred on (x1, y1). The dragged piece is drawn
   * above the finger (see lift()), so the finger ends below the cell, carrying the piece.
   */
  private handDrag(item: number, x0: number, y0: number, x1: number, y1: number): void {
    const h = this.el.hand;
    const lift = this.lift();
    const it = this.state!.level.items[item];
    const icon = h.querySelector<HTMLElement>('.hand-piece')!;
    // Keyed on what the piece is, not on its tray slot: the slot holds another piece on the next level.
    const key = `${it.kind}:${it.color}`;
    if (icon.dataset.piece !== key) {
      icon.innerHTML = pieceSvg(it.kind, it.color);
      icon.dataset.piece = key;
    }
    h.hidden = false;
    h.style.transform = '';
    h.style.setProperty('--lift', `${Math.round(lift)}px`);
    h.style.setProperty('--x0', `${Math.round(x0 - 17)}px`);
    h.style.setProperty('--y0', `${Math.round(y0 - 6)}px`);
    h.style.setProperty('--x1', `${Math.round(x1 - 17)}px`);
    h.style.setProperty('--y1', `${Math.round(y1 + lift - 6)}px`);
    h.classList.remove('drag');
    void h.offsetWidth;
    h.classList.add('drag');
  }

  hideHand(): void {
    this.el.hand.hidden = true;
  }

  /** After a layout change (resize, language), re-place the hand. */
  relayout(): void {
    this.tutorialDirty = true;
  }
}
