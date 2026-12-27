// The benchmark tests live in catalog.json, so a future native app can bundle the same file.
// Rules for adding one: docs/tests.md (easy to grade, hard to cheat, low injury risk, never a true max).
// minGapDays: shortest time between two runs of the same test.
// lowerIsBetter: true for timed pieces (a faster row is a lower number).
import catalog from './catalog.json' with { type: 'json' };

export const AXES = catalog.axes;
export const PLACES = catalog.places;
export const TESTS = catalog.tests;
// Practice, not tests: too easy to cheat to grade, so nothing here is ever scored (src/moves.js).
export const MOVES = catalog.moves;

export function testById(id) {
  return TESTS.find((t) => t.id === id);
}
