export const CLOCK = Symbol('CLOCK');

import type { Clock } from '../shared/types/clock.types';

export const systemClock: Clock = { now: () => Date.now() };
