import type { LevelJSON } from '../engine/level';

const modules = import.meta.glob<LevelJSON>('./*.json', { eager: true, import: 'default' });

/** All levels, in order of their id (01.json ... 132.json: not in name order). */
export const LEVELS: LevelJSON[] = Object.values(modules).sort((a, b) => a.id - b.id);
