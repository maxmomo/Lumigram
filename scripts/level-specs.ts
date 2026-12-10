/**
 * The 30 levels.
 * 1-6: hand-made tutorials (one new idea each, animated hand, no life lost).
 * 7-12: mirrors, mixing, first prisms. 13-18: prisms. 19-24: filters + prisms. 25-30: everything.
 */
import type { LevelJSON } from '../src/engine/level';
import type { Spec } from './level-gen';

type Tutorial = Omit<LevelJSON, 'solution'>;

export const TUTORIALS: Tutorial[] = [
  // 1. Place a mirror (its default orientation is the right one).
  {
    id: 1, cols: 5, rows: 6, tutorial: 1,
    sources: [{ at: [0, 4], dir: 'E', color: 'R' }],
    targets: [{ at: [3, 1], color: 'R' }],
    inventory: [{ kind: 'mirror', n: 1 }],
  },
  // 2. Turn the mirror (tap).
  {
    id: 2, cols: 5, rows: 6, tutorial: 2,
    sources: [{ at: [0, 1], dir: 'E', color: 'B' }],
    targets: [{ at: [3, 4], color: 'B' }],
    walls: [[1, 4]],
    inventory: [{ kind: 'mirror', n: 1 }],
  },
  // 3. Mixing: red + blue = magenta.
  {
    id: 3, cols: 5, rows: 6, tutorial: 3,
    sources: [
      { at: [0, 3], dir: 'E', color: 'R' },
      { at: [4, 0], dir: 'W', color: 'B' },
    ],
    targets: [{ at: [1, 0], color: 'M' }],
    inventory: [{ kind: 'mirror', n: 1 }],
  },
  // 4. The prism splits a beam in two.
  {
    id: 4, cols: 5, rows: 6, tutorial: 4,
    sources: [{ at: [2, 5], dir: 'N', color: 'G' }],
    targets: [
      { at: [0, 2], color: 'G' },
      { at: [4, 2], color: 'G' },
    ],
    walls: [[2, 0]],
    inventory: [{ kind: 'prism', n: 1 }],
  },
  // 5. A filter keeps a single colour of white light.
  {
    id: 5, cols: 5, rows: 6, tutorial: 5,
    sources: [{ at: [0, 2], dir: 'E', color: 'W' }],
    targets: [{ at: [3, 5], color: 'R' }],
    walls: [[4, 2]],
    inventory: [{ kind: 'mirror', n: 1 }, { kind: 'filter', color: 'R', n: 1 }],
  },
  // 6. Crystals must be lit too: the short way is not the answer.
  {
    id: 6, cols: 5, rows: 6, tutorial: 6,
    sources: [{ at: [0, 5], dir: 'E', color: 'G' }],
    targets: [{ at: [4, 0], color: 'G' }],
    crystals: [{ at: [1, 2], color: 'G' }],
    inventory: [{ kind: 'mirror', n: 2 }],
  },
];

/**
 * Targets = beam ends = sources + prisms - merges (a mixed target takes two beams).
 * `fixed` pre-places part of the solution on the board (prisms first): more objects on the
 * board without blowing up the search, and a fixed prism is a clue to read.
 */
export const SPECS: Spec[] = [
  // ---- 7-12: mirrors, mixing, first prisms
  { id: 7, cols: 5, rows: 6, sources: ['R', 'B'], mirrors: 2, targets: 1, mix: true, walls: 1 },
  { id: 8, cols: 5, rows: 7, sources: ['G'], prisms: 1, mirrors: 2, targets: 2, crystals: 1, walls: 1 },
  { id: 9, cols: 6, rows: 7, sources: ['R', 'G', 'B'], mirrors: 2, mirrors1: 1, targets: 2, minTargets: 1, crystals: 1, walls: 1, seeds: 400 },
  { id: 10, cols: 6, rows: 7, sources: ['B', 'R'], prisms: 1, mirrors1: 2, targets: 2, mix: true, walls: 1 },
  { id: 11, cols: 6, rows: 8, sources: ['R', 'G', 'B'], mirrors: 3, mirrors1: 1, targets: 2, minTargets: 1, crystals: 1, walls: 2, seeds: 400 },
  { id: 12, cols: 6, rows: 8, sources: ['R', 'B'], prisms: 2, mirrors: 2, targets: 3, mix: true, walls: 2 },
  // ---- 13-18: prisms everywhere
  { id: 13, cols: 5, rows: 7, sources: ['G'], prisms: 2, mirrors1: 2, targets: 3, walls: 1 },
  { id: 14, cols: 6, rows: 7, sources: ['R', 'B'], prisms: 2, mirrors: 1, mirrors1: 1, targets: 3, mix: true, crystals: 1, walls: 1 },
  { id: 15, cols: 6, rows: 7, sources: ['R', 'G'], prisms: 2, mirrors: 3, targets: 3, mix: true, walls: 2, fixed: 1 },
  { id: 16, cols: 6, rows: 8, sources: ['B', 'G'], prisms: 3, mirrors1: 2, targets: 4, mix: true, walls: 2, fixed: 1, maxNodes: 2_500_000, seeds: 250 },
  { id: 17, cols: 6, rows: 8, sources: ['R', 'G', 'B'], prisms: 2, mirrors: 3, targets: 4, mix: true, crystals: 1, walls: 2, fixed: 1, maxNodes: 2_500_000, seeds: 250 },
  { id: 18, cols: 6, rows: 8, sources: ['R', 'B'], prisms: 3, mirrors: 3, targets: 4, mix: true, crystals: 1, walls: 2, fixed: 1, maxNodes: 2_500_000, seeds: 250 },
  // ---- 19-24: filters (white and mixed light), with prisms
  { id: 19, cols: 5, rows: 7, sources: ['W'], filters: ['R'], prisms: 1, mirrors: 2, targets: 2, walls: 1, maxNodes: 2_500_000, seeds: 250 },
  { id: 20, cols: 6, rows: 7, sources: ['W'], filters: ['G', 'B'], prisms: 1, mirrors1: 2, targets: 2, walls: 1, maxNodes: 2_500_000, seeds: 250 },
  { id: 21, cols: 6, rows: 7, sources: ['Y', 'B'], filters: ['R'], prisms: 1, mirrors: 3, targets: 2, mix: true, walls: 2, maxNodes: 2_500_000, seeds: 250 },
  { id: 22, cols: 6, rows: 8, sources: ['W'], filters: ['C', 'R'], prisms: 2, mirrors1: 2, targets: 3, walls: 2, fixed: 1, maxNodes: 2_500_000, seeds: 250 },
  { id: 23, cols: 6, rows: 8, sources: ['M', 'G'], filters: ['B'], prisms: 2, mirrors: 3, targets: 3, mix: true, walls: 2, fixed: 1, maxNodes: 2_500_000, seeds: 250 },
  { id: 24, cols: 6, rows: 8, sources: ['W', 'R'], filters: ['G', 'B'], prisms: 2, mirrors: 2, targets: 3, mix: true, crystals: 1, walls: 2, fixed: 1, maxNodes: 2_500_000, seeds: 250 },
  // ---- 25-30: everything
  { id: 25, cols: 6, rows: 8, sources: ['R', 'G', 'B'], prisms: 2, mirrors: 4, targets: 4, mix: true, crystals: 1, walls: 3, fixed: 1, maxNodes: 2_500_000, seeds: 250 },
  { id: 26, cols: 6, rows: 8, sources: ['W', 'B'], filters: ['Y'], prisms: 2, mirrors: 3, targets: 3, mix: true, crystals: 1, walls: 3, fixed: 1, maxNodes: 2_500_000, seeds: 250 },
  { id: 27, cols: 6, rows: 8, sources: ['C', 'R'], filters: ['G'], prisms: 2, mirrors: 3, targets: 3, mix: true, walls: 3, fixed: 1, maxNodes: 2_500_000, seeds: 250 },
  { id: 28, cols: 6, rows: 8, sources: ['W', 'B'], filters: ['R', 'G'], prisms: 2, mirrors: 3, targets: 3, mix: true, crystals: 1, walls: 3, fixed: 2, maxNodes: 2_500_000, seeds: 250 },
  { id: 29, cols: 6, rows: 8, sources: ['R', 'G', 'B'], prisms: 3, mirrors: 4, targets: 5, mix: true, walls: 3, fixed: 2, maxNodes: 2_500_000, seeds: 250 },
  { id: 30, cols: 6, rows: 8, sources: ['C', 'R'], filters: ['M'], prisms: 2, mirrors: 4, targets: 3, mix: true, crystals: 1, walls: 3, fixed: 2, maxNodes: 2_500_000, seeds: 250 },
];
