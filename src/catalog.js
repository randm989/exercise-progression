// The benchmark tests live in catalog.json, so a future native app can bundle the same file.
// Rules for adding one: docs/tests.md (easy to grade, hard to cheat, low injury risk, never a true max).
// minGapDays: shortest time between two runs of the same test.
// lowerIsBetter: true for timed pieces (a faster row is a lower number).
import catalog from './catalog.json' with { type: 'json' };

export const AXES = catalog.axes;
export const PLACES = catalog.places;

// Muscles counted and drawn in parts, since the position decides which part does the work. In catalog.json (and KINDS in
// workouts.js) a whole muscle's number goes to each of its parts, unless a part has its own: { biceps: 3, bicepsShort: 2 }.
export const HEADS = {
  chest: ['chestUpper', 'chestLower'], biceps: ['bicepsLong', 'bicepsShort'],
  triceps: ['tricepsLong', 'tricepsLateral'], calves: ['gastrocnemius', 'soleus'], neck: ['neckFront', 'neckBack'],
};
export function byHead(muscles = {}) {
  const out = {};
  for (const [m, n] of Object.entries(muscles)) for (const part of HEADS[m] ?? [m]) out[part] = muscles[part] ?? n;
  return out;
}
const split = (x) => ({ ...x, muscles: byHead(x.muscles) });

export const TESTS = catalog.tests.map(split);
// Practice, not tests: too easy to cheat to grade, so nothing here is ever scored (src/moves.js).
export const MOVES = catalog.moves.map(split);

export function testById(id) {
  return TESTS.find((t) => t.id === id);
}
