/**
 * Game state for one level: planning (place / move / turn / remove pieces), then a launch that
 * replays the light propagation over time. `step(state, dt)` is pure, deterministic and
 * allocation-free; the renderer only reads the state.
 */
import { Cell, kindCell, orientCount, pieceOrient, cellOf, COLOR_MASK, hasColor, makeParam, orientOf, colorOf, type Level, type PieceJSON } from './level';
import { createBeams, copyBeams, propagate, evaluate, Outcome, type Beams, UNREACHED } from './beams';

/** Light speed during a launch, in cells per second. */
export const LIGHT_SPEED = 7.5;
/** Pause after the last beam stops, before the verdict (seconds). */
export const VERDICT_DELAY = 0.25;

export enum Phase {
  Plan = 0,
  Firing = 1,
  Won = 2,
  Failed = 3,
}

export enum Ev {
  /** A target received its first light: a = target index. */
  TargetHit = 0,
  /** A crystal received its first light: a = crystal index. */
  CrystalHit = 1,
  Win = 2,
  Fail = 3,
  /** Light reached a bulb that must stay dark: a = its index. */
  DarkHit = 4,
  /** A relay's projector fires: a = relay index. */
  RelayOn = 5,
}

export enum Act {
  Ok = 0,
  /** No piece of this kind left in the inventory. */
  NoPiece = 1,
  /** The cell is not free. */
  Occupied = 2,
  /** Fixed or hint-placed piece (pre-placed pieces that turn cannot be moved). */
  Locked = 3,
  /** Prisms and filters have no orientation. */
  NotRotatable = 4,
  /** Not in the planning phase. */
  Busy = 5,
  Nothing = 6,
}

type Move =
  | { op: 'place'; cell: number; item: number; o: number }
  | { op: 'remove'; cell: number; item: number; o: number }
  | { op: 'move'; from: number; to: number }
  | { op: 'rotate'; cell: number };

const EV_CAP = 64;

export interface GameState {
  level: Level;
  phase: Phase;
  /** Static cells + placed pieces. */
  type: Uint8Array;
  param: Uint8Array;
  /** Inventory item placed on each cell, -1 if none (static content or empty). */
  item: Int8Array;
  /** Pieces placed by a hint: cannot be moved. */
  locked: Uint8Array;
  /** Pieces left per inventory item. */
  left: Int16Array;
  history: Move[];
  beams: Beams;
  /** Beams of the last failed launch, shown faintly while planning. */
  ghost: Beams;
  hasGhost: boolean;
  /** Launch clock, in cells travelled. */
  t: number;
  outcome: Outcome;
  attempts: number;
  hintsUsed: number;
  previewUsed: boolean;
  targetSeen: Uint8Array;
  crystalSeen: Uint8Array;
  darkSeen: Uint8Array;
  relaySeen: Uint8Array;
  evType: Uint8Array;
  evA: Int16Array;
  evCount: number;
}

export function createState(level: Level): GameState {
  const s: GameState = {
    level,
    phase: Phase.Plan,
    type: new Uint8Array(level.type),
    param: new Uint8Array(level.param),
    item: new Int8Array(level.cells).fill(-1),
    locked: new Uint8Array(level.cells),
    left: Int16Array.from(level.items.map((it) => it.count)),
    history: [],
    beams: createBeams(level),
    ghost: createBeams(level),
    hasGhost: false,
    t: 0,
    outcome: Outcome.Unlit,
    attempts: 0,
    hintsUsed: 0,
    previewUsed: false,
    targetSeen: new Uint8Array(level.targetCell.length),
    crystalSeen: new Uint8Array(level.crystalCell.length),
    darkSeen: new Uint8Array(level.darkCell.length),
    relaySeen: new Uint8Array(level.relayCell.length),
    evType: new Uint8Array(EV_CAP),
    evA: new Int16Array(EV_CAP),
    evCount: 0,
  };
  return s;
}

/** Back to an empty board. Attempts and help used are kept (restarting is not a free retry). */
export function clearBoard(s: GameState): void {
  const L = s.level;
  s.type.set(L.type);
  s.param.set(L.param);
  s.item.fill(-1);
  s.locked.fill(0);
  for (let i = 0; i < L.items.length; i++) s.left[i] = L.items[i].count;
  s.history.length = 0;
  s.phase = Phase.Plan;
  s.hasGhost = false;
  s.t = 0;
  s.evCount = 0;
}

const isPlaced = (s: GameState, c: number) => s.item[c] >= 0;

function setPiece(s: GameState, c: number, item: number, o: number): void {
  const it = s.level.items[item];
  s.type[c] = it.cell;
  s.param[c] = makeParam(it.cell, o, it.color);
  s.item[c] = item;
}

function clearPiece(s: GameState, c: number): void {
  s.type[c] = Cell.Empty;
  s.param[c] = 0;
  s.item[c] = -1;
  s.locked[c] = 0;
}

export function canEdit(s: GameState): boolean {
  return s.phase === Phase.Plan;
}

export function place(s: GameState, item: number, cell: number, o = 0, record = true): Act {
  if (!canEdit(s)) return Act.Busy;
  if (item < 0 || item >= s.left.length || s.left[item] <= 0) return Act.NoPiece;
  if (cell < 0 || cell >= s.level.cells || s.type[cell] !== Cell.Empty) return Act.Occupied;
  s.left[item]--;
  setPiece(s, cell, item, o);
  if (record) s.history.push({ op: 'place', cell, item, o });
  return Act.Ok;
}

export function remove(s: GameState, cell: number, record = true): Act {
  if (!canEdit(s)) return Act.Busy;
  if (!isPlaced(s, cell)) return Act.Nothing;
  if (s.locked[cell]) return Act.Locked;
  const item = s.item[cell];
  const o = orientOf(s.type[cell], s.param[cell]);
  s.left[item]++;
  clearPiece(s, cell);
  if (record) s.history.push({ op: 'remove', cell, item, o });
  return Act.Ok;
}

export function move(s: GameState, from: number, to: number, record = true): Act {
  if (!canEdit(s)) return Act.Busy;
  if (from === to) return Act.Nothing;
  if (!isPlaced(s, from)) return Act.Nothing;
  if (s.locked[from]) return Act.Locked;
  if (to < 0 || to >= s.level.cells || s.type[to] !== Cell.Empty) return Act.Occupied;
  const item = s.item[from];
  const o = orientOf(s.type[from], s.param[from]);
  clearPiece(s, from);
  setPiece(s, to, item, o);
  if (record) s.history.push({ op: 'move', from, to });
  return Act.Ok;
}

/** Turn the piece on a cell by `k` steps (its orientation count wraps). */
function turnBy(s: GameState, cell: number, k: number): void {
  const t = s.type[cell];
  const n = orientCount(t);
  s.param[cell] = makeParam(t, (orientOf(t, s.param[cell]) + k + n) % n, colorOf(t, s.param[cell]));
}

/** Tap on a placed piece (or a pre-placed one that turns): mirrors turn a quarter ('/' <-> '\'). */
export function rotate(s: GameState, cell: number, record = true): Act {
  if (!canEdit(s)) return Act.Busy;
  const n = orientCount(s.type[cell]);
  const turnable = s.level.turnable[cell] === 1;
  if (!isPlaced(s, cell) && !turnable) return n > 1 ? Act.Locked : Act.Nothing;
  if (s.locked[cell]) return Act.Locked;
  if (n < 2) return Act.NotRotatable;
  turnBy(s, cell, 1);
  if (record) s.history.push({ op: 'rotate', cell });
  return Act.Ok;
}

export function canUndo(s: GameState): boolean {
  return canEdit(s) && s.history.length > 0;
}

/** Revert the last edit. Returns the cell it concerned, or -1. */
export function undo(s: GameState): number {
  if (!canUndo(s)) return -1;
  const m = s.history.pop()!;
  switch (m.op) {
    case 'place':
      if (s.locked[m.cell]) return -1;
      s.left[m.item]++;
      clearPiece(s, m.cell);
      return m.cell;
    case 'remove':
      s.left[m.item]--;
      setPiece(s, m.cell, m.item, m.o);
      return m.cell;
    case 'move': {
      const item = s.item[m.to];
      const o = orientOf(s.type[m.to], s.param[m.to]);
      clearPiece(s, m.to);
      setPiece(s, m.from, item, o);
      return m.from;
    }
    case 'rotate':
      turnBy(s, m.cell, -1);
      return m.cell;
  }
}

export function placedCount(s: GameState): number {
  let n = 0;
  for (let c = 0; c < s.level.cells; c++) if (s.item[c] >= 0) n++;
  return n;
}

/** Start a launch. */
export function launch(s: GameState): boolean {
  if (s.phase !== Phase.Plan) return false;
  propagate(s.level, s.type, s.param, s.beams);
  s.outcome = evaluate(s.level, s.beams);
  s.phase = Phase.Firing;
  s.t = 0;
  s.attempts++;
  s.targetSeen.fill(0);
  s.crystalSeen.fill(0);
  s.darkSeen.fill(0);
  s.relaySeen.fill(0);
  s.evCount = 0;
  return true;
}

function emit(s: GameState, type: Ev, a: number): void {
  if (s.evCount >= EV_CAP) return;
  s.evType[s.evCount] = type;
  s.evA[s.evCount] = a;
  s.evCount++;
}

/** Advance the launch by dt seconds. Events are appended to the queue (the caller clears it). */
export function step(s: GameState, dt: number): void {
  if (s.phase !== Phase.Firing) return;
  const B = s.beams;
  s.t += dt * LIGHT_SPEED;
  for (let i = 0; i < s.targetSeen.length; i++) {
    if (!s.targetSeen[i] && B.targetTime[i] !== UNREACHED && B.targetTime[i] <= s.t) {
      s.targetSeen[i] = 1;
      emit(s, Ev.TargetHit, i);
    }
  }
  for (let i = 0; i < s.crystalSeen.length; i++) {
    if (!s.crystalSeen[i] && B.crystalTime[i] !== UNREACHED && B.crystalTime[i] <= s.t) {
      s.crystalSeen[i] = 1;
      emit(s, Ev.CrystalHit, i);
    }
  }
  for (let i = 0; i < s.darkSeen.length; i++) {
    if (!s.darkSeen[i] && B.darkTime[i] !== UNREACHED && B.darkTime[i] <= s.t) {
      s.darkSeen[i] = 1;
      emit(s, Ev.DarkHit, i);
    }
  }
  for (let i = 0; i < s.relaySeen.length; i++) {
    if (!s.relaySeen[i] && B.relayTime[i] !== UNREACHED && B.relayTime[i] <= s.t) {
      s.relaySeen[i] = 1;
      emit(s, Ev.RelayOn, i);
    }
  }
  if (s.t >= B.duration + VERDICT_DELAY * LIGHT_SPEED) {
    if (s.outcome === Outcome.Win) {
      s.phase = Phase.Won;
      emit(s, Ev.Win, 0);
    } else {
      s.phase = Phase.Failed;
      emit(s, Ev.Fail, 0);
    }
  }
}

/** After a failed launch: back to planning, pieces kept, the shot stays as a faint ghost. */
export function backToPlan(s: GameState): void {
  if (s.phase !== Phase.Failed) return;
  copyBeams(s.beams, s.ghost);
  s.hasGhost = true;
  s.phase = Phase.Plan;
  s.t = 0;
}

/** What the current board would do (Preview booster): fills s.beams without launching. */
export function predict(s: GameState): Beams {
  propagate(s.level, s.type, s.param, s.beams);
  return s.beams;
}

export function isCorrect(s: GameState, p: PieceJSON): boolean {
  const c = cellOf(s.level, p.at);
  const t = kindCell(p.kind);
  if (s.type[c] !== t) return false;
  return s.param[c] === makeParam(t, pieceOrient(p), hasColor(p.kind) ? COLOR_MASK[p.color ?? 'W'] : 0);
}

/**
 * Hint: put one piece of the solution in place (and lock it), taking it from the inventory or
 * from a wrong spot. Returns the cell, or -1 if the board already matches the solution.
 */
export function applyHint(s: GameState): number {
  if (!canEdit(s)) return -1;
  const L = s.level;
  // Pre-placed pieces that turn: set the right way first.
  for (const p of L.json.turned ?? []) {
    const c = cellOf(L, p.at);
    if (isCorrect(s, p)) {
      s.locked[c] = 1;
      continue;
    }
    s.param[c] = makeParam(s.type[c], pieceOrient(p), colorOf(s.type[c], s.param[c]));
    s.locked[c] = 1;
    s.history.length = 0;
    s.hintsUsed++;
    return c;
  }
  for (const p of L.json.solution) {
    if (isCorrect(s, p)) {
      s.locked[cellOf(L, p.at)] = 1;
      continue;
    }
    const c = cellOf(L, p.at);
    const it = L.items.findIndex((x) => x.cell === kindCell(p.kind) && (!hasColor(p.kind) || x.color === COLOR_MASK[p.color ?? 'W']));
    if (it < 0) continue;
    // Free the cell.
    if (s.item[c] >= 0) {
      s.left[s.item[c]]++;
      clearPiece(s, c);
    }
    // Find a piece of the right kind: inventory first, else a misplaced one.
    if (s.left[it] <= 0) {
      for (let k = 0; k < L.cells; k++) {
        if (s.item[k] === it && !s.locked[k]) {
          s.left[it]++;
          clearPiece(s, k);
          break;
        }
      }
    }
    if (s.left[it] <= 0) continue;
    s.left[it]--;
    setPiece(s, c, it, pieceOrient(p));
    s.locked[c] = 1;
    s.history.length = 0; // the hint is not undoable (and older moves may no longer apply)
    s.hintsUsed++;
    return c;
  }
  return -1;
}

/** True when a hint still has something to put right. */
export function hintAvailable(s: GameState): boolean {
  return canEdit(s) && [...(s.level.json.turned ?? []), ...s.level.json.solution].some((p) => !isCorrect(s, p));
}

/** 3 stars on the first launch, 2 on the second, 1 after. Help (hint, preview) caps at 2. */
export function starsFor(attempts: number, helped: boolean): number {
  const base = attempts <= 1 ? 3 : attempts === 2 ? 2 : 1;
  return helped ? Math.min(2, base) : base;
}
