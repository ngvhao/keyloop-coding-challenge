export const CLOCK = Symbol('CLOCK');

import type { Clock } from '../types/clock.types';

export const systemClock: Clock = { now: () => Date.now() };
