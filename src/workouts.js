// Free-choice workouts, after the tests or on their own. Josh picks what he does; the app never prescribes or scores
// them. Logging one is optional and takes two taps. It tells the app what a test can't: that he's been training.
// They light the body, and time away (src/prescribe.js, src/rotation.js) counts them.
import { SCHEMA, SOURCE } from './events.js';

export const WORKOUT = 'exercise.workout';

// muscles: 3 primary, 2 secondary, as in catalog.json.
export const KINDS = [
  { id: 'legs', label: 'Legs', muscles: { quads: 3, glutes: 3, hamstrings: 3, calves: 2 } },
  { id: 'push', label: 'Push', muscles: { chest: 3, frontDelts: 3, triceps: 3 } },
  { id: 'pull', label: 'Pull', muscles: { lats: 3, upperBack: 3, biceps: 3, rearDelts: 2, forearms: 2 } },
  { id: 'core', label: 'Core', muscles: { abs: 3, lowerBack: 2 } },
  { id: 'row', label: 'Row', muscles: { quads: 2, glutes: 2, lats: 2, upperBack: 2 } },
  { id: 'run', label: 'Run', muscles: { quads: 2, glutes: 2, calves: 3, hamstrings: 2 } },
  { id: 'other', label: 'Other', muscles: {} },
];
const byId = new Map(KINDS.map((k) => [k.id, k]));

export function workoutEvent({ kinds, place, note, at }) {
  const text = (note ?? '').trim().slice(0, 500);
  return { schema: SCHEMA, id: crypto.randomUUID(), source: SOURCE, type: WORKOUT, at: new Date(at).toISOString(), place, kinds, ...(text ? { note: text } : {}) };
}

export function isWorkout(e) {
  return Boolean(e && e.id && e.schema && e.type === WORKOUT && Number.isFinite(Date.parse(e.at)) && Array.isArray(e.kinds));
}

export const labelOf = (w) => w.kinds.map((k) => byId.get(k)?.label ?? k).join(', ');

// How much a workout works each muscle: the strongest of its kinds.
export function musclesOf(w) {
  const out = {};
  for (const k of w.kinds) for (const [m, n] of Object.entries(byId.get(k)?.muscles ?? {})) out[m] = Math.max(out[m] ?? 0, n);
  return out;
}

// Did it train what this test is mainly about?
export function trains(w, test) {
  const did = musclesOf(w);
  return Object.entries(test.muscles ?? {}).some(([m, n]) => n === 3 && did[m] === 3);
}
