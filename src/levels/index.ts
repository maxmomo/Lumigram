import type { LevelJSON } from '../engine/level';

const modules = import.meta.glob<LevelJSON>('./*.json', { eager: true, import: 'default' });

/** All levels, in order (01.json, 02.json, ...). */
export const LEVELS: LevelJSON[] = Object.keys(modules)
  .sort()
  .map((k) => modules[k]);
