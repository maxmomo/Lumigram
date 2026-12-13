import type { LevelJSON } from '../engine/level';

const modules = import.meta.glob<LevelJSON>('./*.json', { eager: true, import: 'default' });
const bonus = import.meta.glob<LevelJSON>('./bonus/*.json', { eager: true, import: 'default' });

/** All levels, in order of their id (01.json ... 180.json: not in name order). */
export const LEVELS: LevelJSON[] = Object.values(modules).sort((a, b) => a.id - b.id);

/** The secret chapter, "The Prism" (ids 181+), opened by the message hidden in the light. */
export const BONUS: LevelJSON[] = Object.values(bonus).sort((a, b) => a.id - b.id);

/** A level by id, main or secret. */
export const levelById = (id: number): LevelJSON | undefined => (id > LEVELS.length ? BONUS[id - LEVELS.length - 1] : LEVELS[id - 1]);
