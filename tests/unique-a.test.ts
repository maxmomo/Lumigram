import { describe } from 'vitest';
import { uniqueness } from './unique';

// The TypeScript solver is also run on these levels, and must agree with the native one.
describe('levels 7-48: unique solutions', () => uniqueness(7, 48, true));
