// How tired and how recently trained each muscle is, from what was logged: blue is cold, green is ready, yellow is
// recovering, red needs rest, each fading into the next.
// Josh, 2026-12-28: strain is how recent, how much and how hard, not recency alone. Two running totals per muscle:
//   fatigue: sets x how close to failure x reps, gone within days. Too much of it left means red.
//   work:    sets, fading over about a week. Too little of it left means blue.
// The studies behind the numbers, and which ones are our own judgment: docs/tests.md, "Strain colors". Change them here.
import { testById } from './catalog.js';
import { warmups } from './coach.js';
import { loadOf, rounder } from './prescribe.js';
import { musclesOf } from './workouts.js';

export const TUNING = {
  // What a set costs by reps left in the tank, next to one to failure.
  cost: [1, 0.52, 0.42, 0.32, 0.25],
  warmupCost: 0.15,
  fatigueHalfLife: 24, // hours
  tooTired: 1.2, // red from here, in sets to failure
  restHours: 20, // real work keeps a muscle red at least this long, so never ready again the same day
  realWork: 0.7, // what counts as real, in sets to failure: 3 ordinary sets are about 1.3, light rotator cuff work 0.6
  fadeHours: 20, // the last hours of rest fade from red to green, yellow halfway
  workHalfLife: 96, // hours
  enoughWork: 1, // counts as cold below this many sets
  coldFade: [1.6, 0.4], // sets of work left where green starts turning blue, and where it's fully blue
  leftIfUnsaid: 2,
  setsIfUnsaid: 3, // a free workout logged with the chips doesn't say how many sets
  hardCardio: 3, easyCardio: 0.6, jump: 0.5, cardioWork: 2, // sets to failure that a row, run or jump test counts as, and the sets of work in a row or run
};

// A main muscle gets the whole set, a secondary one half, a minor one nothing.
export const share = (role) => ({ 3: 1, 2: 0.5 })[role] ?? 0;

// A test's own set counts as one, and each warm-up as half a set of work, since it stops far from failure.
export const WARMUP_SHARE = 0.5;
export const hasWarmups = (test) => test.kind === 'e1rm' || test.kind === 'reps'; // tests done as sets, so warm-ups are asked for

// Warm-up sets behind a result: the number he tapped, else the ones the card suggested for that weight.
function warmupsBefore(test, e) {
  return e.inputs?.warmup_sets ?? (test.kind === 'e1rm' ? warmups(loadOf(e), rounder(test, e)).length : 0);
}
export const testSets = (test, e) => 1 + (hasWarmups(test) ? WARMUP_SHARE * warmupsBefore(test, e) : 0);

const costOf = (left, reps) => TUNING.cost[Math.min(left, TUNING.cost.length - 1)] * Math.min(1.2, Math.max(0.6, Math.sqrt(reps / 10)));

// One logged thing as { at, muscles, work, fatigue, guessed }, work in sets and fatigue in sets to failure. warmth: when a
// row or run is worth more toward staying green than the one set it's counted as.
function fromTest(e) {
  const t = testById(e.test);
  if (!t) return null;
  const out = { at: e.at, muscles: t.muscles, work: testSets(t, e), guessed: false };
  if (!hasWarmups(t)) {
    const hold = t.kind === 'seconds' || t.kind === 'hold';
    const cost = hold ? 1 : t.axis === 'stamina' ? (t.effort === 'max' ? TUNING.hardCardio : TUNING.easyCardio) : TUNING.jump;
    return { ...out, warmth: t.axis === 'stamina' ? TUNING.cardioWork : out.work, fatigue: cost, guessed: t.axis === 'stamina' };
  }
  const reps = t.kind === 'reps' ? e.value : e.inputs?.reps ?? 5, left = t.kind === 'reps' ? 0 : e.inputs?.reps_in_reserve;
  return { ...out, fatigue: costOf(left ?? TUNING.leftIfUnsaid, reps) + TUNING.warmupCost * warmupsBefore(t, e), guessed: left === undefined };
}
function fromWorkout(w) {
  // A hold counts 4 seconds as a rep, and 5 seconds to spare as a rep left.
  const sets = w.sets ?? TUNING.setsIfUnsaid, left = w.reps_in_reserve ?? (w.seconds_in_reserve === undefined ? undefined : w.seconds_in_reserve / 5);
  return { at: w.at, muscles: musclesOf(w), work: sets, fatigue: sets * costOf(left ?? TUNING.leftIfUnsaid, w.reps ?? (w.seconds ? w.seconds / 4 : 10)),
    guessed: w.sets === undefined || left === undefined };
}
const logged = (events, workouts) => [...events.map(fromTest).filter(Boolean), ...workouts.map(fromWorkout)];

// Sets each muscle has had in the last `days`, warm-ups included. A test that isn't done in sets (a row, a hang) counts as one.
export function setsIn(days, events, workouts, now) {
  const load = {};
  for (const x of logged(events, workouts)) if (+now - Date.parse(x.at) < days * 864e5) add(load, x.muscles, x.work);
  return load;
}
export function add(load, muscles, sets) {
  for (const [g, role] of Object.entries(muscles ?? {})) load[g] = (load[g] ?? 0) + sets * share(role);
}

const NONE = { state: 'cold', fatigue: 0, work: 0, hours: null, tired: 0, cold: 1, guessed: false };
export const strainOf = (strain, muscle) => strain[muscle] ?? NONE;

// Hours until what was done in the last restHours no longer adds up to real work: the oldest drops out first.
function restLeft(recent) {
  let sum = recent.reduce((a, r) => a + r.fatigue, 0), left = 0;
  for (const r of recent.sort((a, b) => b.ago - a.ago)) {
    if (sum < TUNING.realWork) break;
    left = TUNING.restHours - r.ago;
    sum -= r.fatigue;
  }
  return left;
}

// Will this test leave its main muscles red for the rest of the day?
export const tires = (test) => (test.axis === 'stamina' ? test.effort === 'max' : test.kind !== 'number');

// Per muscle: { state: 'cold' | 'ready' | 'easing' | 'tired', fatigue, work, hours, tired, cold, guessed }. fatigue and work are 1 at
// their limits. hours: until a tired or easing one is ready, or a ready one goes cold. tired and cold run smoothly from 0 to 1, for the color. guessed: something recent didn't say how much or how hard.
export function muscleStrain(events, workouts, now = new Date()) {
  const out = {}, recent = {};
  for (const x of logged(events, workouts)) {
    const ago = (+now - Date.parse(x.at)) / 36e5;
    if (ago < 0) continue;
    const tired = x.fatigue * 2 ** (-ago / TUNING.fatigueHalfLife) / TUNING.tooTired, work = (x.warmth ?? x.work) * 2 ** (-ago / TUNING.workHalfLife) / TUNING.enoughWork;
    for (const [g, role] of Object.entries(x.muscles)) {
      const part = share(role);
      if (!part) continue;
      const m = (out[g] ??= { ...NONE });
      m.fatigue += tired * part;
      m.work += work * part;
      if (ago < TUNING.restHours) (recent[g] ??= []).push({ ago, fatigue: x.fatigue * part });
      m.guessed ||= x.guessed && work * part > 0.1; // too old to matter otherwise
    }
  }
  for (const [g, m] of Object.entries(out)) {
    const rest = restLeft(recent[g] ?? []);
    const left = Math.max(0, rest, TUNING.fatigueHalfLife * Math.log2(m.fatigue)), [warm, blue] = TUNING.coldFade;
    m.tired = Math.min(1, left / TUNING.fadeHours);
    m.cold = Math.min(1, Math.max(0, (warm - m.work) / (warm - blue)));
    m.state = m.tired >= 0.5 ? 'tired' : left > 0 ? 'easing' : m.work >= 1 ? 'ready' : 'cold';
    m.hours = left > 0 ? left : m.state === 'ready' ? TUNING.workHalfLife * Math.log2(m.work) : null;
  }
  return out;
}
