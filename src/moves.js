// Practice moves in the rotation: curls, shoulder presses, kettlebell swings. Josh likes them, but form is too easy to
// cheat to grade, so they're logged and never scored. The app says how many and how hard, and shows last time's
// numbers; the weight is his choice. Pure, so tests/moves.test.js can drive it. A logged one is an exercise.workout.
import { localDay, placesFor } from './rotation.js';

export const MOVES_PER_DAY = 2;

const done = (move, workouts) => workouts.filter((w) => w.kinds.includes(move.id));

export function lastOf(move, workouts) {
  return done(move, workouts).reduce((a, b) => (a && a.at > b.at ? a : b), null);
}

// Today's moves: the ones not done for longest, skipping any that repeat what one of today's tests works.
// Counted from the days before, so logging one doesn't bring up another. tests: today's planned or logged tests.
export function movesFor({ moves, workouts, settings, place, tests, now = new Date() }) {
  const before = workouts.filter((w) => localDay(w.at) < localDay(now));
  const busy = new Set(tests.map((t) => t.system));
  return moves
    .filter((m) => placesFor(m, settings).includes(place) && !busy.has(m.system))
    .map((m, i) => ({ m, i, at: lastOf(m, before)?.at ?? '' }))
    .sort((a, b) => a.at.localeCompare(b.at) || a.i - b.i)
    .slice(0, MOVES_PER_DAY)
    .map((x) => x.m);
}
