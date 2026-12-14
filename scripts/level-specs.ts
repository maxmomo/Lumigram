/**
 * The 180 levels, in 30 chapters of six.
 * 1-6: hand-made tutorials (one new idea each, animated hand, no life lost).
 * 7-180: generated from the specs below; chapter names in src/i18n (chap_N).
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
 * Generated levels 7-180, six per chapter (see CHAPTERS in src/ui/workshop.ts).
 * Targets = beam ends = sources + prisms - merges (a mixed target takes two beams).
 * `fixed` pre-places part of the solution on the board (prisms first): more objects on the
 * board without blowing up the search, and a fixed prism is a clue to read.
 * `key` fixes the random stream of a level: renumbering a spec keeps its level. Each chapter
 * was picked from about ten candidates (several specs per chapter), then ordered by difficulty
 * (size of the solver's search tree).
 */
export const SPECS: Spec[] = [
  // ---- 7-12: chapter 2
  { id: 7, key: 2008, cols: 5, rows: 7, sources: ['G'], targets: 1, mirrors: 3, crystals: 1, walls: 1, seeds: 150, maxNodes: 3_000_000 },
  { id: 8, key: 2003, cols: 6, rows: 7, sources: ['R', 'B'], targets: 1, mirrors: 3, mix: true, crystals: 1, walls: 2, seeds: 150, maxNodes: 3_000_000 },
  { id: 9, key: 2010, cols: 6, rows: 7, sources: ['R', 'G', 'B'], targets: 2, mirrors: 2, mirrors1: 1, mix: true, crystals: 1, walls: 1, minTargets: 1, seeds: 150, maxNodes: 3_000_000 },
  { id: 10, key: 2005, cols: 6, rows: 7, sources: ['R', 'G'], targets: 1, mirrors1: 3, mix: true, crystals: 1, walls: 2, seeds: 150, maxNodes: 3_000_000 },
  { id: 11, key: 2004, cols: 6, rows: 7, sources: ['R', 'G', 'B'], targets: 2, mirrors: 2, mirrors1: 1, mix: true, crystals: 1, walls: 1, minTargets: 1, seeds: 150, maxNodes: 3_000_000 },
  { id: 12, key: 2006, cols: 6, rows: 8, sources: ['R', 'G', 'B'], targets: 2, mirrors: 3, mirrors1: 1, mix: true, crystals: 1, walls: 2, minTargets: 1, seeds: 150, maxNodes: 3_000_000 },
  // ---- 13-18: chapter 3
  { id: 13, key: 3010, cols: 5, rows: 7, sources: ['G'], targets: 3, prisms: 2, mirrors1: 2, walls: 1, minTargets: 2, seeds: 150, maxNodes: 3_000_000 },
  { id: 14, key: 3004, cols: 5, rows: 7, sources: ['G'], targets: 3, prisms: 2, mirrors1: 2, walls: 1, minTargets: 2, seeds: 150, maxNodes: 3_000_000 },
  { id: 15, key: 3003, cols: 6, rows: 8, sources: ['R', 'B'], targets: 3, prisms: 2, mirrors: 2, mix: true, walls: 2, minTargets: 2, seeds: 150, maxNodes: 3_000_000 },
  { id: 16, key: 3009, cols: 6, rows: 8, sources: ['R', 'B'], targets: 3, prisms: 2, mirrors: 2, mix: true, walls: 2, minTargets: 2, seeds: 150, maxNodes: 3_000_000 },
  { id: 17, key: 3012, cols: 6, rows: 8, sources: ['R', 'B'], targets: 4, prisms: 3, mirrors: 3, mix: true, crystals: 1, walls: 2, fixed: 1, minTargets: 2, seeds: 150, maxNodes: 3_000_000 },
  { id: 18, key: 3006, cols: 6, rows: 8, sources: ['R', 'B'], targets: 4, prisms: 3, mirrors: 3, mix: true, crystals: 1, walls: 2, fixed: 1, minTargets: 2, seeds: 150, maxNodes: 3_000_000 },
  // ---- 19-24: chapter 4
  { id: 19, key: 904003, cols: 6, rows: 7, sources: ['W', 'B'], targets: 2, prisms: 1, mirrors: 3, filters: ['R'], mix: true, crystals: 1, walls: 2, seeds: 150, maxNodes: 3_000_000 },
  { id: 20, key: 4004, cols: 6, rows: 8, sources: ['W'], targets: 3, prisms: 2, mirrors1: 2, filters: ['C', 'R'], walls: 2, fixed: 1, minTargets: 2, seeds: 150, maxNodes: 3_000_000 },
  { id: 21, key: 904009, cols: 6, rows: 7, sources: ['W', 'B'], targets: 2, prisms: 1, mirrors: 3, filters: ['R'], mix: true, crystals: 1, walls: 2, seeds: 150, maxNodes: 3_000_000 },
  { id: 22, key: 904005, cols: 6, rows: 8, sources: ['W', 'G'], targets: 3, prisms: 2, mirrors: 3, filters: ['B'], mix: true, walls: 2, fixed: 1, minTargets: 2, seeds: 150, maxNodes: 3_000_000 },
  { id: 23, key: 4010, cols: 6, rows: 8, sources: ['W'], targets: 3, prisms: 2, mirrors1: 2, filters: ['C', 'R'], walls: 2, fixed: 1, minTargets: 2, seeds: 150, maxNodes: 3_000_000 },
  { id: 24, key: 904011, cols: 6, rows: 8, sources: ['W', 'G'], targets: 3, prisms: 2, mirrors: 3, filters: ['B'], mix: true, walls: 2, fixed: 1, minTargets: 2, seeds: 150, maxNodes: 3_000_000 },
  // ---- 25-30: chapter 5
  { id: 25, key: 5001, cols: 6, rows: 8, sources: ['R', 'G', 'B'], targets: 4, prisms: 2, mirrors: 4, mix: true, crystals: 1, walls: 3, fixed: 1, minTargets: 2, seeds: 150, maxNodes: 3_000_000 },
  { id: 26, key: 5005, cols: 6, rows: 8, sources: ['R', 'G', 'B'], targets: 5, prisms: 3, mirrors: 4, mix: true, walls: 3, fixed: 2, minTargets: 3, seeds: 200, maxNodes: 3_000_000 },
  { id: 27, key: 5007, cols: 6, rows: 8, sources: ['R', 'G', 'B'], targets: 4, prisms: 2, mirrors: 4, mix: true, crystals: 1, walls: 3, fixed: 1, minTargets: 2, seeds: 200, maxNodes: 3_000_000 },
  { id: 28, key: 905003, cols: 6, rows: 8, sources: ['W', 'R'], targets: 3, prisms: 2, mirrors: 3, filters: ['G'], mix: true, walls: 3, fixed: 1, minTargets: 2, seeds: 150, maxNodes: 3_000_000 },
  { id: 29, key: 5002, cols: 6, rows: 8, sources: ['W', 'B'], targets: 3, prisms: 2, mirrors: 3, filters: ['Y'], mix: true, crystals: 1, walls: 3, fixed: 1, minTargets: 2, seeds: 200, maxNodes: 3_000_000 },
  { id: 30, key: 905009, cols: 6, rows: 8, sources: ['W', 'R'], targets: 3, prisms: 2, mirrors: 3, filters: ['G'], mix: true, walls: 3, fixed: 1, minTargets: 2, seeds: 150, maxNodes: 3_000_000 },
  // ---- 31-36: chapter 6
  { id: 31, key: 6008, cols: 6, rows: 9, sources: ['R', 'G', 'B'], targets: 4, prisms: 2, mirrors: 4, mix: true, crystals: 1, walls: 3, fixed: 1, minTargets: 2, seeds: 80, maxNodes: 3_000_000 },
  { id: 32, key: 6003, cols: 6, rows: 9, sources: ['R', 'G', 'B'], targets: 4, prisms: 2, mirrors: 4, mix: true, crystals: 1, walls: 3, fixed: 1, minTargets: 2, seeds: 200, maxNodes: 3_000_000 },
  { id: 33, key: 6006, cols: 6, rows: 9, sources: ['R', 'B'], targets: 3, prisms: 2, mirrors: 4, mix: true, crystals: 1, walls: 3, fixed: 1, minTargets: 2, seeds: 80, maxNodes: 3_000_000 },
  { id: 34, key: 6005, cols: 6, rows: 9, sources: ['R', 'G', 'B'], targets: 5, prisms: 3, mirrors: 4, mix: true, crystals: 1, walls: 3, fixed: 2, minTargets: 3, seeds: 200, maxNodes: 3_000_000 },
  { id: 35, key: 6004, cols: 6, rows: 9, sources: ['R', 'G'], targets: 4, prisms: 3, mirrors: 4, mix: true, crystals: 1, walls: 3, fixed: 2, minTargets: 2, seeds: 200, maxNodes: 3_000_000 },
  { id: 36, key: 6010, cols: 6, rows: 9, sources: ['R', 'G', 'B'], targets: 5, prisms: 3, mirrors: 4, mix: true, crystals: 1, walls: 3, fixed: 2, minTargets: 3, seeds: 200, maxNodes: 3_000_000 },
  // ---- 37-42: chapter 7
  { id: 37, key: 7005, cols: 6, rows: 9, sources: ['G', 'B'], targets: 3, prisms: 2, mirrors1: 4, mix: true, crystals: 1, walls: 3, fixed: 1, minTargets: 2, seeds: 80, maxNodes: 3_000_000 },
  { id: 38, key: 7015, cols: 6, rows: 9, sources: ['G', 'B'], targets: 3, prisms: 2, mirrors1: 4, mix: true, crystals: 1, walls: 3, fixed: 1, minTargets: 2, seeds: 200, maxNodes: 3_000_000 },
  { id: 39, key: 7016, cols: 6, rows: 9, sources: ['R', 'B'], targets: 2, prisms: 1, mirrors1: 4, mix: true, crystals: 1, walls: 3, seeds: 80, maxNodes: 3_000_000 },
  { id: 40, key: 7006, cols: 6, rows: 9, sources: ['R', 'B'], targets: 2, prisms: 1, mirrors1: 4, mix: true, crystals: 1, walls: 3, seeds: 80, maxNodes: 3_000_000 },
  { id: 41, key: 7002, cols: 6, rows: 9, sources: ['G'], targets: 3, prisms: 2, mirrors1: 4, crystals: 1, walls: 3, fixed: 1, minTargets: 2, seeds: 80, maxNodes: 3_000_000 },
  { id: 42, key: 7012, cols: 6, rows: 9, sources: ['G'], targets: 3, prisms: 2, mirrors1: 4, crystals: 1, walls: 3, fixed: 1, minTargets: 2, seeds: 80, maxNodes: 3_000_000 },
  // ---- 43-48: chapter 8
  { id: 43, key: 8006, cols: 7, rows: 9, sources: ['R', 'G', 'B'], targets: 5, prisms: 3, mirrors: 4, mix: true, crystals: 1, walls: 4, fixed: 2, minTargets: 3, seeds: 200, maxNodes: 3_000_000 },
  { id: 44, key: 8007, cols: 7, rows: 9, sources: ['R', 'G', 'B'], targets: 4, prisms: 2, mirrors: 4, mirrors1: 1, mix: true, crystals: 1, walls: 4, fixed: 2, minTargets: 2, seeds: 80, maxNodes: 3_000_000 },
  { id: 45, key: 8010, cols: 7, rows: 9, sources: ['R', 'G', 'B'], targets: 5, prisms: 3, mirrors: 4, mix: true, crystals: 1, walls: 4, fixed: 2, minTargets: 3, seeds: 200, maxNodes: 3_000_000 },
  { id: 46, key: 8003, cols: 7, rows: 9, sources: ['R', 'G', 'B'], targets: 4, prisms: 2, mirrors: 4, mirrors1: 1, mix: true, crystals: 1, walls: 4, fixed: 2, minTargets: 2, seeds: 200, maxNodes: 3_000_000 },
  { id: 47, key: 8004, cols: 7, rows: 9, sources: ['R', 'G', 'R'], targets: 4, prisms: 3, mirrors: 5, mix: true, crystals: 2, walls: 4, fixed: 2, minTargets: 2, seeds: 200, maxNodes: 3_000_000 },
  { id: 48, key: 8008, cols: 7, rows: 9, sources: ['R', 'G', 'R'], targets: 4, prisms: 3, mirrors: 5, mix: true, crystals: 2, walls: 4, fixed: 2, minTargets: 2, seeds: 200, maxNodes: 3_000_000 },
  // ---- 49-54: chapter 9
  { id: 49, key: 9005, cols: 7, rows: 9, sources: ['W'], targets: 4, prisms: 3, mirrors: 3, filters: ['Y', 'B'], crystals: 1, walls: 4, fixed: 2, minTargets: 2, seeds: 200, maxNodes: 3_000_000 },
  { id: 50, key: 9001, cols: 7, rows: 9, sources: ['W'], targets: 3, prisms: 2, mirrors: 4, filters: ['R', 'G'], crystals: 1, walls: 4, fixed: 2, minTargets: 2, seeds: 80, maxNodes: 3_000_000 },
  { id: 51, key: 9009, cols: 7, rows: 9, sources: ['W', 'R'], targets: 3, prisms: 2, mirrors: 4, filters: ['G', 'B'], mix: true, crystals: 1, walls: 4, fixed: 2, minTargets: 2, seeds: 80, maxNodes: 3_000_000 },
  { id: 52, key: 9011, cols: 7, rows: 9, sources: ['W'], targets: 3, prisms: 2, mirrors: 4, filters: ['R', 'G'], crystals: 1, walls: 4, fixed: 2, minTargets: 2, seeds: 1500, maxNodes: 3_000_000 },
  { id: 53, key: 9004, cols: 7, rows: 9, sources: ['W', 'R'], targets: 3, prisms: 2, mirrors: 4, filters: ['G', 'B'], mix: true, crystals: 1, walls: 4, fixed: 2, minTargets: 2, seeds: 80, maxNodes: 3_000_000 },
  { id: 54, key: 9007, cols: 7, rows: 9, sources: ['W', 'B'], targets: 3, prisms: 2, mirrors: 4, filters: ['Y'], mix: true, crystals: 1, walls: 4, fixed: 1, minTargets: 2, seeds: 80, maxNodes: 3_000_000 },
  // ---- 55-60: chapter 10
  { id: 55, key: 910002, cols: 7, rows: 9, sources: ['W', 'B'], targets: 3, prisms: 2, mirrors: 4, filters: ['R'], mix: true, crystals: 2, walls: 4, fixed: 2, minTargets: 2, seeds: 80, maxNodes: 3_000_000 },
  { id: 56, key: 910005, cols: 7, rows: 9, sources: ['R', 'G', 'B'], targets: 4, prisms: 2, mirrors: 5, filters: ['G'], mix: true, crystals: 1, walls: 4, fixed: 2, minTargets: 2, seeds: 80, maxNodes: 3_000_000 },
  { id: 57, key: 910006, cols: 7, rows: 9, sources: ['W', 'G'], targets: 3, prisms: 2, mirrors: 4, filters: ['R'], mix: true, crystals: 1, walls: 4, fixed: 2, minTargets: 2, seeds: 80, maxNodes: 3_000_000 },
  { id: 58, key: 910004, cols: 7, rows: 9, sources: ['W', 'B'], targets: 3, prisms: 2, mirrors: 4, filters: ['G', 'R'], mix: true, crystals: 2, walls: 4, fixed: 2, minTargets: 2, seeds: 80, maxNodes: 3_000_000 },
  { id: 59, key: 910009, cols: 7, rows: 9, sources: ['W', 'B'], targets: 3, prisms: 2, mirrors: 4, filters: ['G', 'R'], mix: true, crystals: 2, walls: 4, fixed: 2, minTargets: 2, seeds: 80, maxNodes: 3_000_000 },
  { id: 60, key: 910010, cols: 7, rows: 9, sources: ['R', 'G', 'B'], targets: 4, prisms: 2, mirrors: 5, filters: ['G'], mix: true, crystals: 1, walls: 4, fixed: 2, minTargets: 2, seeds: 1500, maxNodes: 3_000_000 },
  // ---- 61-66: chapter 11
  { id: 61, key: 11008, cols: 7, rows: 9, sources: ['W', 'R'], targets: 3, prisms: 2, mirrors: 4, filters: ['C'], mix: true, crystals: 3, walls: 4, fixed: 2, minTargets: 2, seeds: 200, maxNodes: 3_000_000 },
  { id: 62, key: 11005, cols: 7, rows: 9, sources: ['R', 'G', 'B'], targets: 3, prisms: 2, mirrors: 5, mix: true, crystals: 3, walls: 4, fixed: 2, minTargets: 2, seeds: 200, maxNodes: 3_000_000 },
  { id: 63, key: 11002, cols: 7, rows: 9, sources: ['R', 'B'], targets: 3, prisms: 3, mirrors: 4, mix: true, crystals: 3, walls: 4, fixed: 2, minTargets: 2, seeds: 200, maxNodes: 3_000_000 },
  { id: 64, key: 11010, cols: 7, rows: 9, sources: ['R', 'B'], targets: 3, prisms: 3, mirrors: 4, mix: true, crystals: 3, walls: 4, fixed: 2, minTargets: 2, seeds: 200, maxNodes: 3_000_000 },
  { id: 65, key: 911007, cols: 7, rows: 9, sources: ['W', 'G'], targets: 3, prisms: 3, mirrors: 4, filters: ['B'], mix: true, crystals: 3, walls: 4, fixed: 2, minTargets: 2, seeds: 200, maxNodes: 3_000_000 },
  { id: 66, key: 911003, cols: 7, rows: 9, sources: ['W', 'G'], targets: 3, prisms: 3, mirrors: 4, filters: ['B'], mix: true, crystals: 3, walls: 4, fixed: 2, minTargets: 2, seeds: 200, maxNodes: 3_000_000 },
  // ---- 67-72: Night bulbs
  { id: 67, key: 62006, cols: 7, rows: 9, sources: ['G'], targets: 3, prisms: 2, mirrors: 3, walls: 3, fixed: 1, darks: 2, minTargets: 2, seeds: 200, maxNodes: 3_000_000 },
  { id: 68, key: 62001, cols: 7, rows: 9, sources: ['R', 'B'], targets: 2, prisms: 1, mirrors: 3, mix: true, walls: 3, darks: 2, seeds: 50, maxNodes: 3_000_000 },
  { id: 69, key: 62004, cols: 7, rows: 9, sources: ['R', 'G'], targets: 3, prisms: 2, mirrors: 4, mix: true, walls: 3, fixed: 1, darks: 3, refineDarks: true, minTargets: 2, seeds: 200, maxNodes: 3_000_000 },
  { id: 70, key: 62008, cols: 7, rows: 9, sources: ['R', 'G'], targets: 3, prisms: 2, mirrors: 4, mix: true, walls: 3, fixed: 1, darks: 3, refineDarks: true, minTargets: 2, seeds: 50, maxNodes: 3_000_000 },
  { id: 71, key: 62007, cols: 7, rows: 9, sources: ['R', 'G', 'B'], targets: 3, prisms: 2, mirrors: 4, mix: true, crystals: 1, walls: 3, fixed: 1, darks: 2, refineDarks: true, minTargets: 2, seeds: 200, maxNodes: 3_000_000 },
  { id: 72, key: 62003, cols: 7, rows: 9, sources: ['R', 'G', 'B'], targets: 3, prisms: 2, mirrors: 4, mix: true, crystals: 1, walls: 3, fixed: 1, darks: 2, refineDarks: true, minTargets: 2, seeds: 200, maxNodes: 3_000_000 },
  // ---- 73-78: chapter 13
  { id: 73, key: 12002, cols: 7, rows: 10, sources: ['R', 'B'], targets: 4, prisms: 3, mirrors: 5, mix: true, crystals: 2, walls: 4, fixed: 2, minTargets: 2, seeds: 50, maxNodes: 3_000_000 },
  { id: 74, key: 12003, cols: 7, rows: 10, sources: ['W', 'B'], targets: 3, prisms: 2, mirrors: 5, filters: ['R'], mix: true, crystals: 1, walls: 4, fixed: 2, minTargets: 2, seeds: 50, maxNodes: 3_000_000 },
  { id: 75, key: 12010, cols: 7, rows: 10, sources: ['R', 'B'], targets: 4, prisms: 3, mirrors: 5, mix: true, crystals: 2, walls: 4, fixed: 2, minTargets: 2, seeds: 200, maxNodes: 3_000_000 },
  { id: 76, key: 12005, cols: 7, rows: 10, sources: ['R', 'G', 'B'], targets: 5, prisms: 3, mirrors: 5, mix: true, crystals: 1, walls: 4, fixed: 2, minTargets: 3, seeds: 50, maxNodes: 3_000_000 },
  { id: 77, key: 12001, cols: 7, rows: 10, sources: ['R', 'G', 'B'], targets: 5, prisms: 3, mirrors: 5, mix: true, crystals: 1, walls: 4, fixed: 2, minTargets: 3, seeds: 50, maxNodes: 3_000_000 },
  { id: 78, key: 912004, cols: 7, rows: 10, sources: ['W', 'G'], targets: 4, prisms: 3, mirrors: 4, filters: ['B'], mix: true, crystals: 2, walls: 4, fixed: 2, minTargets: 2, seeds: 200, maxNodes: 3_000_000 },
  // ---- 79-84: Dichroics
  { id: 79, key: 64009, cols: 7, rows: 10, sources: ['W', 'R'], targets: 3, prisms: 2, mirrors: 3, dichroics: ['C'], mix: true, crystals: 1, walls: 4, fixed: 2, minTargets: 2, seeds: 200, maxNodes: 3_000_000 },
  { id: 80, key: 64001, cols: 7, rows: 10, sources: ['W'], targets: 2, prisms: 1, mirrors: 3, dichroics: ['R'], walls: 3, fixed: 1, seeds: 200, maxNodes: 3_000_000 },
  { id: 81, key: 964008, cols: 7, rows: 10, sources: ['W', 'B'], targets: 3, prisms: 1, mirrors: 4, dichroics: ['G'], mix: true, crystals: 1, walls: 4, fixed: 1, minTargets: 2, seeds: 50, maxNodes: 3_000_000 },
  { id: 82, key: 964010, cols: 7, rows: 10, sources: ['W', 'B'], targets: 3, prisms: 1, mirrors: 3, filters: ['G'], dichroics: ['B'], mix: true, crystals: 1, walls: 4, fixed: 1, minTargets: 2, seeds: 50, maxNodes: 3_000_000 },
  { id: 83, key: 64004, cols: 7, rows: 10, sources: ['W', 'R'], targets: 3, prisms: 2, mirrors: 3, dichroics: ['C'], mix: true, crystals: 1, walls: 4, fixed: 2, minTargets: 2, seeds: 200, maxNodes: 3_000_000 },
  { id: 84, key: 964003, cols: 7, rows: 10, sources: ['W', 'B'], targets: 3, prisms: 1, mirrors: 4, dichroics: ['G'], mix: true, crystals: 1, walls: 4, fixed: 1, minTargets: 2, seeds: 200, maxNodes: 3_000_000 },
  // ---- 85-90: chapter 15
  { id: 85, key: 13003, cols: 7, rows: 10, sources: ['R', 'G', 'B'], targets: 6, prisms: 4, mirrors: 5, mix: true, crystals: 1, walls: 5, fixed: 3, minTargets: 4, seeds: 200, maxNodes: 3_000_000 },
  { id: 86, key: 13005, cols: 7, rows: 10, sources: ['G'], targets: 4, prisms: 4, mirrors: 4, crystals: 1, walls: 4, fixed: 2, minTargets: 2, seeds: 200, maxNodes: 3_000_000 },
  { id: 87, key: 13008, cols: 7, rows: 10, sources: ['B'], targets: 5, prisms: 4, mirrors: 4, crystals: 1, walls: 4, fixed: 2, minTargets: 3, seeds: 50, maxNodes: 3_000_000 },
  { id: 88, key: 13001, cols: 7, rows: 10, sources: ['G'], targets: 4, prisms: 4, mirrors: 4, crystals: 1, walls: 4, fixed: 2, minTargets: 2, seeds: 200, maxNodes: 3_000_000 },
  { id: 89, key: 13002, cols: 7, rows: 10, sources: ['R', 'B'], targets: 5, prisms: 4, mirrors: 4, mix: true, crystals: 1, walls: 5, fixed: 2, minTargets: 3, seeds: 200, maxNodes: 3_000_000 },
  { id: 90, key: 13006, cols: 7, rows: 10, sources: ['R', 'B'], targets: 5, prisms: 4, mirrors: 4, mix: true, crystals: 1, walls: 5, fixed: 2, minTargets: 3, seeds: 200, maxNodes: 3_000_000 },
  // ---- 91-96: chapter 16
  { id: 91, key: 14302, cols: 7, rows: 10, sources: ['W'], targets: 4, prisms: 3, mirrors1: 4, filters: ['G', 'B'], crystals: 1, walls: 5, fixed: 3, minTargets: 2, seeds: 200, maxNodes: 3_000_000 },
  { id: 92, key: 14203, cols: 7, rows: 10, sources: ['G'], targets: 4, prisms: 4, mirrors1: 5, crystals: 1, walls: 4, fixed: 3, minTargets: 2, seeds: 50, maxNodes: 3_000_000 },
  { id: 93, key: 14202, cols: 7, rows: 10, sources: ['W'], targets: 4, prisms: 3, mirrors1: 4, filters: ['G', 'B'], crystals: 1, walls: 5, fixed: 3, minTargets: 2, seeds: 50, maxNodes: 3_000_000 },
  { id: 94, key: 14301, cols: 7, rows: 10, sources: ['G'], targets: 4, prisms: 4, mirrors1: 5, crystals: 1, walls: 4, fixed: 3, minTargets: 2, seeds: 200, maxNodes: 3_000_000 },
  { id: 95, key: 14303, cols: 7, rows: 10, sources: ['G'], targets: 4, prisms: 4, mirrors1: 5, crystals: 1, walls: 4, fixed: 3, minTargets: 2, seeds: 200, maxNodes: 3_000_000 },
  { id: 96, key: 14201, cols: 7, rows: 10, sources: ['G'], targets: 4, prisms: 4, mirrors1: 5, crystals: 1, walls: 4, fixed: 3, minTargets: 2, seeds: 200, maxNodes: 3_000_000 },
  // ---- 97-102: Turn it
  { id: 97, key: 67002, cols: 7, rows: 10, sources: ['R', 'G', 'B'], targets: 4, prisms: 2, mirrors: 5, mix: true, crystals: 1, walls: 4, fixed: 3, turn: 2, minTargets: 2, seeds: 200, maxNodes: 3_000_000 },
  { id: 98, key: 67005, cols: 7, rows: 10, sources: ['R', 'B'], targets: 3, prisms: 2, mirrors: 5, mix: true, crystals: 1, walls: 4, fixed: 3, turn: 2, minTargets: 2, seeds: 200, maxNodes: 3_000_000 },
  { id: 99, key: 67004, cols: 7, rows: 10, sources: ['W', 'B'], targets: 3, prisms: 2, mirrors: 4, filters: ['R'], mix: true, crystals: 1, walls: 4, fixed: 3, turn: 3, minTargets: 2, seeds: 50, maxNodes: 3_000_000 },
  { id: 100, key: 67001, cols: 7, rows: 10, sources: ['R', 'B'], targets: 3, prisms: 2, mirrors: 5, mix: true, crystals: 1, walls: 4, fixed: 3, turn: 2, minTargets: 2, seeds: 50, maxNodes: 3_000_000 },
  { id: 101, key: 67006, cols: 7, rows: 10, sources: ['R', 'G', 'B'], targets: 4, prisms: 2, mirrors: 5, mix: true, crystals: 1, walls: 4, fixed: 3, turn: 2, minTargets: 2, seeds: 50, maxNodes: 3_000_000 },
  { id: 102, key: 67012, cols: 7, rows: 10, sources: ['W', 'B'], targets: 3, prisms: 2, mirrors: 4, filters: ['R'], mix: true, crystals: 1, walls: 4, fixed: 3, turn: 3, minTargets: 2, seeds: 200, maxNodes: 3_000_000 },
  // ---- 103-108: chapter 18
  { id: 103, key: 15002, cols: 7, rows: 10, sources: ['R', 'G', 'B', 'B'], targets: 5, prisms: 3, mirrors: 6, mix: true, crystals: 1, walls: 4, fixed: 3, minTargets: 3, seeds: 200, maxNodes: 3_000_000 },
  { id: 104, key: 915009, cols: 7, rows: 10, sources: ['R', 'G', 'B', 'W'], targets: 4, prisms: 2, mirrors: 6, filters: ['G'], mix: true, crystals: 1, walls: 4, fixed: 3, minTargets: 2, seeds: 200, maxNodes: 3_000_000 },
  { id: 105, key: 15008, cols: 7, rows: 10, sources: ['R', 'G', 'B', 'W'], targets: 4, prisms: 2, mirrors: 6, filters: ['R'], mix: true, crystals: 1, walls: 4, fixed: 3, minTargets: 2, seeds: 200, maxNodes: 3_000_000 },
  { id: 106, key: 15003, cols: 7, rows: 10, sources: ['R', 'G', 'B', 'W'], targets: 4, prisms: 2, mirrors: 6, filters: ['R'], mix: true, crystals: 1, walls: 4, fixed: 3, minTargets: 2, seeds: 200, maxNodes: 3_000_000 },
  { id: 107, key: 15010, cols: 7, rows: 10, sources: ['R', 'R', 'B', 'B'], targets: 5, prisms: 3, mirrors: 6, mix: true, crystals: 1, walls: 5, fixed: 3, minTargets: 3, seeds: 200, maxNodes: 3_000_000 },
  { id: 108, key: 915004, cols: 7, rows: 10, sources: ['R', 'G', 'B', 'W'], targets: 4, prisms: 2, mirrors: 6, filters: ['G'], mix: true, crystals: 1, walls: 4, fixed: 3, minTargets: 2, seeds: 200, maxNodes: 3_000_000 },
  // ---- 109-114: Optical fibres
  { id: 109, key: 69007, cols: 7, rows: 10, sources: ['G'], targets: 3, prisms: 3, mirrors: 4, crystals: 1, walls: 4, fixed: 2, portals: 2, minTargets: 2, seeds: 200, maxNodes: 3_000_000 },
  { id: 110, key: 69004, cols: 7, rows: 10, sources: ['W', 'B'], targets: 3, prisms: 2, mirrors: 4, filters: ['Y'], mix: true, crystals: 1, walls: 4, fixed: 2, portals: 1, minTargets: 2, seeds: 1500, maxNodes: 3_000_000 },
  { id: 111, key: 69010, cols: 7, rows: 10, sources: ['R', 'G', 'B'], targets: 4, prisms: 2, mirrors: 4, mix: true, crystals: 1, walls: 4, fixed: 2, portals: 1, minTargets: 2, seeds: 50, maxNodes: 3_000_000 },
  { id: 112, key: 69014, cols: 7, rows: 10, sources: ['R', 'G', 'B'], targets: 4, prisms: 2, mirrors: 4, mix: true, crystals: 1, walls: 4, fixed: 2, portals: 1, minTargets: 2, seeds: 200, maxNodes: 3_000_000 },
  { id: 113, key: 69013, cols: 7, rows: 10, sources: ['R', 'B'], targets: 3, prisms: 2, mirrors: 4, mix: true, crystals: 1, walls: 4, fixed: 1, portals: 1, minTargets: 2, seeds: 50, maxNodes: 3_000_000 },
  { id: 114, key: 69009, cols: 7, rows: 10, sources: ['R', 'B'], targets: 3, prisms: 2, mirrors: 4, mix: true, crystals: 1, walls: 4, fixed: 1, portals: 1, minTargets: 2, seeds: 200, maxNodes: 3_000_000 },
  // ---- 115-120: Clues
  { id: 115, key: 70013, cols: 7, rows: 10, sources: ['R', 'G', 'B'], targets: 6, prisms: 4, mirrors: 6, mix: true, crystals: 1, walls: 5, fixed: 4, turn: 2, minTargets: 4, seeds: 200, maxNodes: 1_500_000 },
  { id: 116, key: 970015, cols: 7, rows: 10, sources: ['R', 'W', 'B'], targets: 5, prisms: 3, mirrors: 6, filters: ['R'], mix: true, crystals: 2, walls: 5, fixed: 4, turn: 2, minTargets: 3, seeds: 1500, maxNodes: 1_500_000 },
  { id: 117, key: 70009, cols: 7, rows: 10, sources: ['R', 'G', 'B'], targets: 6, prisms: 4, mirrors: 6, mix: true, crystals: 1, walls: 5, fixed: 4, turn: 2, minTargets: 4, seeds: 200, maxNodes: 1_500_000 },
  { id: 118, key: 970011, cols: 7, rows: 10, sources: ['R', 'W', 'B'], targets: 5, prisms: 3, mirrors: 6, filters: ['R'], mix: true, crystals: 2, walls: 5, fixed: 4, turn: 2, minTargets: 3, seeds: 1500, maxNodes: 1_500_000 },
  { id: 119, key: 70006, cols: 7, rows: 10, sources: ['W', 'B'], targets: 4, prisms: 3, mirrors: 5, filters: ['R', 'G'], mix: true, crystals: 2, walls: 5, fixed: 4, turn: 2, minTargets: 2, seeds: 25, maxNodes: 1_500_000 },
  { id: 120, key: 70008, cols: 7, rows: 10, sources: ['R', 'G'], targets: 5, prisms: 4, mirrors: 6, mix: true, crystals: 2, walls: 5, fixed: 4, turn: 3, minTargets: 3, seeds: 25, maxNodes: 1_500_000 },
  // ---- 121-126: chapter 21
  { id: 121, key: 17001, cols: 7, rows: 10, sources: ['R', 'G', 'B'], targets: 5, prisms: 3, mirrors: 7, mix: true, crystals: 2, walls: 5, fixed: 3, minTargets: 3, seeds: 50, maxNodes: 3_000_000 },
  { id: 122, key: 17009, cols: 7, rows: 10, sources: ['R', 'G', 'B'], targets: 5, prisms: 3, mirrors: 7, mix: true, crystals: 2, walls: 5, fixed: 3, minTargets: 3, seeds: 200, maxNodes: 3_000_000 },
  { id: 123, key: 17008, cols: 7, rows: 10, sources: ['R', 'G'], targets: 5, prisms: 4, mirrors: 6, mix: true, crystals: 2, walls: 5, fixed: 3, minTargets: 3, seeds: 200, maxNodes: 3_000_000 },
  { id: 124, key: 17010, cols: 7, rows: 10, sources: ['R', 'B'], targets: 5, prisms: 4, mirrors: 6, mix: true, crystals: 2, walls: 5, fixed: 3, minTargets: 3, seeds: 200, maxNodes: 3_000_000 },
  { id: 125, key: 17004, cols: 7, rows: 10, sources: ['R', 'G'], targets: 5, prisms: 4, mirrors: 6, mix: true, crystals: 2, walls: 5, fixed: 3, minTargets: 3, seeds: 50, maxNodes: 3_000_000 },
  { id: 126, key: 17002, cols: 7, rows: 10, sources: ['R', 'B'], targets: 5, prisms: 4, mirrors: 6, mix: true, crystals: 2, walls: 5, fixed: 3, minTargets: 3, seeds: 200, maxNodes: 3_000_000 },
  // ---- 127-132: Relays
  { id: 127, key: 72002, cols: 7, rows: 10, sources: ['R', 'G', 'B'], targets: 4, prisms: 2, mirrors: 4, mix: true, crystals: 1, walls: 4, fixed: 2, relays: 1, minTargets: 2, seeds: 50, maxNodes: 3_000_000 },
  { id: 128, key: 72010, cols: 7, rows: 10, sources: ['R', 'G', 'B'], targets: 4, prisms: 2, mirrors: 4, mix: true, crystals: 1, walls: 4, fixed: 2, relays: 1, minTargets: 2, seeds: 50, maxNodes: 3_000_000 },
  { id: 129, key: 72005, cols: 7, rows: 10, sources: ['R', 'B'], targets: 3, prisms: 2, mirrors: 4, mix: true, crystals: 1, walls: 4, fixed: 1, relays: 1, minTargets: 2, seeds: 50, maxNodes: 3_000_000 },
  { id: 130, key: 72004, cols: 7, rows: 10, sources: ['W', 'R'], targets: 3, prisms: 2, mirrors: 4, filters: ['C'], mix: true, crystals: 1, walls: 4, fixed: 2, relays: 1, minTargets: 2, seeds: 50, maxNodes: 3_000_000 },
  { id: 131, key: 72008, cols: 7, rows: 10, sources: ['W', 'R'], targets: 3, prisms: 2, mirrors: 4, filters: ['C'], mix: true, crystals: 1, walls: 4, fixed: 2, relays: 1, minTargets: 2, seeds: 200, maxNodes: 3_000_000 },
  { id: 132, key: 72009, cols: 7, rows: 10, sources: ['R', 'B'], targets: 3, prisms: 2, mirrors: 4, mix: true, crystals: 1, walls: 4, fixed: 1, relays: 1, minTargets: 2, seeds: 200, maxNodes: 3_000_000 },
  // ---- 133-138: Crossed filters
  { id: 133, key: 73013, cols: 7, rows: 10, sources: ['W', 'B'], targets: 4, prisms: 3, mirrors: 5, filters: ['R'], dichroics: ['G'], mix: true, crystals: 2, walls: 5, fixed: 3, minTargets: 2, seeds: 200, maxNodes: 1_500_000 },
  { id: 134, key: 73001, cols: 7, rows: 10, sources: ['W', 'B'], targets: 4, prisms: 3, mirrors: 5, filters: ['R'], dichroics: ['G'], mix: true, crystals: 2, walls: 5, fixed: 3, minTargets: 2, seeds: 200, maxNodes: 1_500_000 },
  { id: 135, key: 73005, cols: 7, rows: 10, sources: ['W', 'B'], targets: 4, prisms: 3, mirrors: 5, filters: ['R'], dichroics: ['G'], mix: true, crystals: 2, walls: 5, fixed: 3, minTargets: 2, seeds: 25, maxNodes: 1_500_000 },
  { id: 136, key: 973008, cols: 7, rows: 10, sources: ['W', 'G'], targets: 4, prisms: 3, mirrors: 5, filters: ['R'], dichroics: ['B'], mix: true, crystals: 2, walls: 5, fixed: 3, minTargets: 2, seeds: 200, maxNodes: 1_500_000 },
  { id: 137, key: 973012, cols: 7, rows: 10, sources: ['W', 'G'], targets: 4, prisms: 3, mirrors: 5, filters: ['R'], dichroics: ['B'], mix: true, crystals: 2, walls: 5, fixed: 3, minTargets: 2, seeds: 25, maxNodes: 1_500_000 },
  { id: 138, key: 73009, cols: 7, rows: 10, sources: ['W', 'B'], targets: 4, prisms: 3, mirrors: 5, filters: ['R'], dichroics: ['G'], mix: true, crystals: 2, walls: 5, fixed: 3, minTargets: 2, seeds: 200, maxNodes: 1_500_000 },
  // ---- 139-144: Spectrum
  { id: 139, key: 974016, cols: 7, rows: 10, sources: ['W', 'G', 'B'], targets: 5, prisms: 3, mirrors: 6, filters: ['R', 'G'], mix: true, crystals: 2, walls: 5, fixed: 4, darks: 1, minTargets: 3, seeds: 200, maxNodes: 1_500_000 },
  { id: 140, key: 974004, cols: 7, rows: 10, sources: ['W', 'G', 'B'], targets: 5, prisms: 3, mirrors: 6, filters: ['R', 'G'], mix: true, crystals: 2, walls: 5, fixed: 4, darks: 1, minTargets: 3, seeds: 200, maxNodes: 1_500_000 },
  { id: 141, key: 974013, cols: 7, rows: 10, sources: ['W', 'G', 'B'], targets: 5, prisms: 3, mirrors: 5, filters: ['R', 'B'], mix: true, crystals: 2, walls: 5, fixed: 3, darks: 1, refineDarks: true, minTargets: 3, seeds: 25, maxNodes: 1_500_000 },
  { id: 142, key: 74011, cols: 7, rows: 10, sources: ['R', 'G', 'B', 'W'], targets: 5, prisms: 3, mirrors: 6, filters: ['Y'], mix: true, crystals: 2, walls: 5, fixed: 3, darks: 2, refineDarks: true, minTargets: 3, seeds: 200, maxNodes: 1_500_000 },
  { id: 143, key: 974012, cols: 7, rows: 10, sources: ['W', 'G', 'B'], targets: 5, prisms: 3, mirrors: 6, filters: ['R', 'G'], mix: true, crystals: 2, walls: 5, fixed: 4, darks: 1, minTargets: 3, seeds: 25, maxNodes: 1_500_000 },
  { id: 144, key: 976008, cols: 7, rows: 10, sources: ['W', 'G', 'B'], targets: 5, prisms: 3, mirrors: 6, filters: ['R', 'G'], mix: true, crystals: 2, walls: 5, fixed: 4, darks: 1, minTargets: 2, seeds: 1500, maxNodes: 1_500_000 },
  // ---- 145-150: Night and colours
  { id: 145, key: 975003, cols: 7, rows: 10, sources: ['W', 'G'], targets: 4, prisms: 2, mirrors: 5, dichroics: ['G'], mix: true, crystals: 1, walls: 4, fixed: 2, darks: 2, minTargets: 2, seeds: 200, maxNodes: 1_500_000 },
  { id: 146, key: 975007, cols: 7, rows: 10, sources: ['W', 'G'], targets: 4, prisms: 2, mirrors: 5, dichroics: ['G'], mix: true, crystals: 1, walls: 4, fixed: 2, darks: 2, minTargets: 2, seeds: 200, maxNodes: 1_500_000 },
  { id: 147, key: 75010, cols: 7, rows: 10, sources: ['W', 'G'], targets: 3, prisms: 2, mirrors: 4, dichroics: ['M'], mix: true, crystals: 1, walls: 4, fixed: 2, darks: 2, refineDarks: true, minTargets: 2, seeds: 200, maxNodes: 1_500_000 },
  { id: 148, key: 75001, cols: 7, rows: 10, sources: ['W'], targets: 3, prisms: 2, mirrors: 4, filters: ['B'], dichroics: ['R'], crystals: 1, walls: 4, fixed: 2, darks: 2, refineDarks: true, minTargets: 2, seeds: 200, maxNodes: 1_500_000 },
  { id: 149, key: 75008, cols: 7, rows: 10, sources: ['R', 'G', 'B', 'W'], targets: 4, prisms: 2, mirrors: 5, dichroics: ['B'], mix: true, crystals: 1, walls: 4, fixed: 3, turn: 1, darks: 2, minTargets: 2, seeds: 200, maxNodes: 1_500_000 },
  { id: 150, key: 75004, cols: 7, rows: 10, sources: ['R', 'G', 'B', 'W'], targets: 4, prisms: 2, mirrors: 5, dichroics: ['B'], mix: true, crystals: 1, walls: 4, fixed: 3, turn: 1, darks: 2, minTargets: 2, seeds: 200, maxNodes: 1_500_000 },
  // ---- 151-156: Labyrinth
  { id: 151, key: 76005, cols: 7, rows: 10, sources: ['R', 'G', 'B'], targets: 5, prisms: 3, mirrors: 6, mix: true, crystals: 2, walls: 8, fixed: 3, portals: 1, minTargets: 3, seeds: 200, maxNodes: 1_500_000 },
  { id: 152, key: 76004, cols: 7, rows: 10, sources: ['R', 'G', 'B', 'R'], targets: 5, prisms: 3, mirrors: 6, mix: true, crystals: 2, walls: 8, fixed: 3, portals: 1, minTargets: 3, seeds: 200, maxNodes: 1_500_000 },
  { id: 153, key: 76008, cols: 7, rows: 10, sources: ['R', 'G', 'B', 'R'], targets: 5, prisms: 3, mirrors: 6, mix: true, crystals: 2, walls: 8, fixed: 3, portals: 1, minTargets: 3, seeds: 200, maxNodes: 1_500_000 },
  { id: 154, key: 76001, cols: 7, rows: 10, sources: ['R', 'G', 'B'], targets: 5, prisms: 3, mirrors: 6, mix: true, crystals: 2, walls: 8, fixed: 3, portals: 1, minTargets: 3, seeds: 25, maxNodes: 1_500_000 },
  { id: 155, key: 76002, cols: 7, rows: 10, sources: ['R', 'B'], targets: 5, prisms: 4, mirrors: 5, mix: true, crystals: 2, walls: 8, fixed: 3, portals: 1, minTargets: 3, seeds: 200, maxNodes: 1_500_000 },
  { id: 156, key: 76003, cols: 7, rows: 10, sources: ['W', 'B'], targets: 4, prisms: 3, mirrors: 5, filters: ['R', 'G'], mix: true, crystals: 2, walls: 8, fixed: 3, portals: 1, minTargets: 2, seeds: 200, maxNodes: 1_500_000 },
  // ---- 157-162: Network
  { id: 157, key: 77001, cols: 7, rows: 10, sources: ['R', 'G', 'B'], targets: 4, prisms: 2, mirrors: 5, mix: true, crystals: 1, walls: 4, fixed: 2, portals: 1, relays: 1, minTargets: 2, seeds: 200, maxNodes: 1_500_000 },
  { id: 158, key: 77006, cols: 7, rows: 10, sources: ['R', 'B'], targets: 4, prisms: 3, mirrors: 5, mix: true, crystals: 1, walls: 5, fixed: 3, turn: 1, portals: 1, relays: 1, minTargets: 2, seeds: 200, maxNodes: 1_500_000 },
  { id: 159, key: 77013, cols: 7, rows: 10, sources: ['R', 'G', 'B'], targets: 4, prisms: 2, mirrors: 5, mix: true, crystals: 1, walls: 4, fixed: 2, portals: 1, relays: 1, minTargets: 2, seeds: 200, maxNodes: 1_500_000 },
  { id: 160, key: 77108, cols: 7, rows: 10, sources: ['R', 'G'], targets: 4, prisms: 3, mirrors: 6, mix: true, crystals: 1, walls: 5, fixed: 2, portals: 2, relays: 1, minTargets: 2, seeds: 1500, maxNodes: 2_000_000 },
  { id: 161, key: 77105, cols: 7, rows: 10, sources: ['R', 'G', 'B'], targets: 5, prisms: 3, mirrors: 7, mix: true, crystals: 1, walls: 5, fixed: 2, portals: 1, relays: 1, minTargets: 3, seeds: 40, maxNodes: 2_000_000 },
  { id: 162, key: 77101, cols: 7, rows: 10, sources: ['R', 'G', 'B'], targets: 5, prisms: 3, mirrors: 7, mix: true, crystals: 1, walls: 5, fixed: 2, portals: 1, relays: 1, minTargets: 3, seeds: 200, maxNodes: 2_000_000 },
  // ---- 163-168: Mastery
  { id: 163, key: 78016, cols: 7, rows: 10, sources: ['W', 'G', 'B'], targets: 5, prisms: 3, mirrors: 6, filters: ['R', 'M'], mix: true, crystals: 2, walls: 5, fixed: 4, relays: 1, minTargets: 3, seeds: 1500, maxNodes: 1_500_000 },
  { id: 164, key: 78004, cols: 7, rows: 10, sources: ['W', 'G', 'B'], targets: 5, prisms: 3, mirrors: 6, filters: ['R', 'M'], mix: true, crystals: 2, walls: 5, fixed: 4, relays: 1, minTargets: 3, seeds: 25, maxNodes: 1_500_000 },
  { id: 165, key: 78002, cols: 7, rows: 10, sources: ['R', 'G', 'B', 'W'], targets: 5, prisms: 3, mirrors: 6, filters: ['R'], dichroics: ['B'], mix: true, crystals: 2, walls: 5, fixed: 4, minTargets: 3, seeds: 200, maxNodes: 1_500_000 },
  { id: 166, key: 78009, cols: 7, rows: 10, sources: ['R', 'G', 'B'], targets: 6, prisms: 4, mirrors: 7, mix: true, crystals: 2, walls: 5, fixed: 4, turn: 1, darks: 1, minTargets: 4, seeds: 25, maxNodes: 1_500_000 },
  { id: 167, key: 78001, cols: 7, rows: 10, sources: ['R', 'G', 'B'], targets: 6, prisms: 4, mirrors: 7, mix: true, crystals: 2, walls: 5, fixed: 4, turn: 1, darks: 1, minTargets: 4, seeds: 200, maxNodes: 1_500_000 },
  { id: 168, key: 78010, cols: 7, rows: 10, sources: ['R', 'G', 'B', 'W'], targets: 5, prisms: 3, mirrors: 6, filters: ['R'], dichroics: ['B'], mix: true, crystals: 2, walls: 5, fixed: 4, minTargets: 3, seeds: 1500, maxNodes: 1_500_000 },
  // ---- 169-174: Chain reaction
  { id: 169, key: 979004, cols: 7, rows: 10, sources: ['R', 'G', 'B'], targets: 5, prisms: 3, mirrors: 5, dichroics: ['R'], mix: true, crystals: 1, walls: 5, fixed: 3, darks: 2, relays: 2, minTargets: 3, seeds: 25, maxNodes: 1_500_000 },
  { id: 170, key: 979008, cols: 7, rows: 10, sources: ['R', 'G', 'B'], targets: 5, prisms: 3, mirrors: 5, dichroics: ['R'], mix: true, crystals: 1, walls: 5, fixed: 3, darks: 2, relays: 2, minTargets: 3, seeds: 1500, maxNodes: 1_500_000 },
  { id: 171, key: 79003, cols: 7, rows: 10, sources: ['R', 'G', 'B', 'R'], targets: 5, prisms: 3, mirrors: 5, dichroics: ['G'], mix: true, crystals: 1, walls: 5, fixed: 3, turn: 1, darks: 1, portals: 1, minTargets: 3, seeds: 200, maxNodes: 1_500_000 },
  { id: 172, key: 979012, cols: 7, rows: 10, sources: ['R', 'G', 'B'], targets: 5, prisms: 3, mirrors: 5, dichroics: ['R'], mix: true, crystals: 1, walls: 5, fixed: 3, darks: 2, relays: 2, minTargets: 3, seeds: 1500, maxNodes: 1_500_000 },
  { id: 173, key: 79013, cols: 7, rows: 10, sources: ['R', 'G', 'B'], targets: 5, prisms: 3, mirrors: 5, dichroics: ['R'], mix: true, crystals: 1, walls: 5, fixed: 3, turn: 1, darks: 2, refineDarks: true, portals: 1, relays: 1, minTargets: 3, seeds: 1500, maxNodes: 1_500_000 },
  { id: 174, key: 79007, cols: 7, rows: 10, sources: ['R', 'G', 'B', 'R'], targets: 5, prisms: 3, mirrors: 5, dichroics: ['G'], mix: true, crystals: 1, walls: 5, fixed: 3, turn: 1, darks: 1, portals: 1, minTargets: 3, seeds: 1500, maxNodes: 1_500_000 },
  // ---- 175-180: Total light
  { id: 175, key: 80106, cols: 7, rows: 10, sources: ['R', 'G', 'B', 'R'], targets: 5, prisms: 3, mirrors: 6, mix: true, crystals: 1, walls: 5, fixed: 3, darks: 1, portals: 1, relays: 1, minTargets: 3, seeds: 200, maxNodes: 1_500_000 },
  { id: 176, key: 80108, cols: 7, rows: 10, sources: ['R', 'G', 'B'], targets: 5, prisms: 3, mirrors: 6, mix: true, crystals: 1, walls: 5, fixed: 3, turn: 1, darks: 1, portals: 1, relays: 1, minTargets: 3, seeds: 25, maxNodes: 1_500_000 },
  { id: 177, key: 80104, cols: 7, rows: 10, sources: ['R', 'G', 'B'], targets: 5, prisms: 3, mirrors: 6, mix: true, crystals: 1, walls: 5, fixed: 3, turn: 1, darks: 1, portals: 1, relays: 1, minTargets: 3, seeds: 25, maxNodes: 1_500_000 },
  { id: 178, key: 80163, extraTargets: 2, cols: 7, rows: 10, sources: ['R', 'G', 'B', 'R'], targets: 6, prisms: 4, mirrors: 7, dichroics: ['B'], mix: true, crystals: 2, walls: 5, fixed: 4, turn: 1, darks: 1, relays: 1, minTargets: 4, seeds: 60, maxNodes: 1_500_000 },
  { id: 179, key: 80101, cols: 7, rows: 10, sources: ['R', 'G', 'B'], targets: 5, prisms: 3, mirrors: 6, dichroics: ['B'], mix: true, crystals: 2, walls: 5, fixed: 3, turn: 1, darks: 1, relays: 1, minTargets: 3, seeds: 200, maxNodes: 1_500_000 },
  { id: 180, key: 80105, cols: 7, rows: 10, sources: ['R', 'G', 'B'], targets: 5, prisms: 3, mirrors: 6, dichroics: ['B'], mix: true, crystals: 2, walls: 5, fixed: 3, turn: 1, darks: 1, relays: 1, minTargets: 3, seeds: 200, maxNodes: 1_500_000 },
];

/**
 * The secret chapter, "The Prism" (levels 181-186, in src/levels/bonus/): the true prism, which
 * spreads white light into its colours. Opened by the message hidden in the light (see the
 * notebook, src/ui/story.ts). White projectors, one or two prisms.
 */
export const BONUS_SPECS: Spec[] = [
  { id: 181, key: 99001, walls: 2, minTargets: 2, seeds: 60, maxNodes: 2_000_000, cols: 6, rows: 8, sources: ['W'], rainbows: 1, mirrors: 3, targets: 3 },
  { id: 182, key: 99002, walls: 3, minTargets: 2, seeds: 60, maxNodes: 2_000_000, cols: 6, rows: 9, sources: ['W'], rainbows: 1, mirrors: 4, targets: 3, crystals: 1 },
  { id: 183, key: 99010, walls: 3, minTargets: 2, seeds: 60, maxNodes: 2_000_000, cols: 7, rows: 10, sources: ['W'], rainbows: 2, mirrors: 4, targets: 4, crystals: 1, fixed: 1 },
  { id: 184, key: 99011, walls: 3, minTargets: 2, seeds: 60, maxNodes: 2_000_000, cols: 7, rows: 10, sources: ['W', 'R'], rainbows: 2, mirrors: 4, targets: 4, mix: true, crystals: 1, fixed: 1 },
  { id: 185, key: 99009, walls: 3, minTargets: 2, seeds: 60, maxNodes: 2_000_000, cols: 7, rows: 9, sources: ['W', 'B'], rainbows: 1, mirrors: 4, targets: 3, mix: true, crystals: 1 },
  { id: 186, key: 99006, walls: 3, minTargets: 2, seeds: 200, maxNodes: 2_000_000, cols: 7, rows: 10, sources: ['W', 'W'], rainbows: 2, mirrors: 5, prisms: 1, targets: 5, mix: true, crystals: 1, fixed: 2 },
];
