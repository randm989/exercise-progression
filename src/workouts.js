// Free-choice workouts, after the tests or on their own. Josh picks what he does; the app never sets or scores
// them, though it suggests a weight for lifts he logs by name (src/moves.js). Logging one is optional and takes two taps. It tells the app what a test can't: that he's been training.
// They light the body, and time away (src/prescribe.js, src/rotation.js) counts them.
import { byHead, MOVES } from './catalog.js';
import { SCHEMA, SOURCE } from './events.js';

export const WORKOUT = 'exercise.workout';

// muscles: 3 primary, 2 secondary, as in catalog.json.
export const KINDS = [
  { id: 'legs', label: 'Legs', muscles: { quads: 3, glutes: 3, hamstrings: 3, calves: 2, adductors: 2, abductors: 1 } },
  { id: 'push', label: 'Push', muscles: { chest: 3, frontDelts: 3, triceps: 3, sideDelts: 2, trapsUpper: 1, serratus: 1 } },
  { id: 'pull', label: 'Pull', muscles: { lats: 3, upperBack: 3, biceps: 3, rearDelts: 2, forearms: 2, trapsLower: 2, trapsUpper: 1 } },
  { id: 'core', label: 'Core', muscles: { abs: 3, obliques: 2, hipFlexors: 1, lowerBack: 2 } },
  { id: 'row', label: 'Row', muscles: { quads: 2, glutes: 2, lats: 2, upperBack: 2 } },
  { id: 'run', label: 'Run', muscles: { quads: 2, glutes: 2, calves: 3, hamstrings: 2, abductors: 2, hipFlexors: 2, shins: 2 } },
  { id: 'other', label: 'Other', muscles: {} },
].map((k) => ({ ...k, muscles: byHead(k.muscles) }));
// Logged from their own cards, not the chips: a move (src/moves.js), or intervals plus the machine they were done on.
const OTHERS = [
  ...MOVES.map((m) => ({ id: m.id, label: m.name, muscles: m.muscles })),
  { id: 'intervals', label: 'Intervals', muscles: {} },
  { id: 'bike', label: 'Bike', muscles: { quads: 2, glutes: 2, calves: 1 } },
  { id: 'ski', label: 'SkiErg', muscles: { lats: 2, triceps: 2, abs: 2 } },
].map((k) => ({ ...k, muscles: byHead(k.muscles) }));
const byId = new Map([...KINDS, ...OTHERS].map((k) => [k.id, k]));
const chips = new Set(KINDS.map((k) => k.id));

// Free workouts are the ones logged with the chips.
export const isFree = (w) => w.kinds.every((k) => chips.has(k));

// details: what a move or intervals add (sets, reps, weight_lb, reps_in_reserve, and lift, a free lift's name; rounds, planned, work_s, easy_s).
export function workoutEvent({ kinds, place, note, at, details = {} }) {
  const text = (note ?? '').trim().slice(0, 500);
  return { schema: SCHEMA, id: crypto.randomUUID(), source: SOURCE, type: WORKOUT, at: new Date(at).toISOString(), place, kinds, ...details, ...(text ? { note: text } : {}) };
}

export function isWorkout(e) {
  return Boolean(e && e.id && e.schema && e.type === WORKOUT && Number.isFinite(Date.parse(e.at)) && Array.isArray(e.kinds));
}

export const labelOf = (w) => w.lift ?? w.kinds.map((k) => byId.get(k)?.label ?? k).join(', ');

// How much a workout works each muscle: the strongest of its kinds.
export function musclesOf(w) {
  const out = {};
  for (const k of w.kinds) for (const [m, n] of Object.entries(byId.get(k)?.muscles ?? {})) out[m] = Math.max(out[m] ?? 0, n);
  return out;
}

// Did it train what this test is mainly about? Moves and intervals don't count: a light kettlebell doesn't keep a
// deadlift's strength up, so it mustn't soften a time-away cut.
export function trains(w, test) {
  const did = isFree(w) ? musclesOf(w) : {};
  return Object.entries(test.muscles ?? {}).some(([m, n]) => n === 3 && did[m] === 3);
}
