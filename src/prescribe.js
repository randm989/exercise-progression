// Decides the weight for loaded tests, so test day has no choices once a baseline exists. Pure: no storage, no DOM,
// so tests/prescribe.test.js can drive it. The rules are written out in docs/tests.md ("Prescribed weights").
//
// Sets of 5 (kind "e1rm": trap bar, dumbbell bench): the rep scheme is fixed (5 reps, stop with 1 or 2 left), the
// weight comes from the last session. A step is test.load.step (5 lb: a trap bar plate pair, one dumbbell size).
// - What counts is reps done plus reps left. 7 (5 with 2 left): +1 step. 8 or more: +2 steps. 6: same weight.
//   An increase must still leave 1 in the tank by that session's e1RM, so a step that's big for the load (5 lb on a
//   60 lb dumbbell, 10 lb on a light stack) waits until the weight leaves 3, or 4 or more. 9 always earns one step.
//   5 or fewer (nothing left at 5, or stopped short with nothing much left): the weight that would leave 2 in the
//   tank, from that session's e1RM, and at least one step lighter. Fewer than 5 reps never earns an increase.
// - Away a while: no increase after 14 days; after 21 days take off 5%, after 6 weeks 10%, after 12 weeks 15%
//   (strength holds about 3 weeks without training, then fades; Bosquet 2013, McMaster 2013). A logged free workout
//   on the same muscles breaks up that time, but only a set of the test itself earns an increase.
// - Rounded to the step (so a cut smaller than half a step is no cut, and the card says so), never below test.load.min (an empty 45 lb trap bar, 10 lb dumbbells).
// Farmer hold (kind "hold"): the weight from the first hold, always, so hold times stay comparable.
// Machine tests (test.machine): the same set-of-5 rules, but each machine is its own baseline, because the number
// on a stack or the plates on a lever don't mean the same force from one machine to the next. Only sets on the chosen
// machine count for the weight; the step and unit (lb or kg) are what Josh typed for that machine at its baseline,
// and the weight stays on that machine's stack (baseline weight plus or minus whole steps). Time away counts from
// the last set of the test on any machine, since that's about him, not the machine.
import { warmups } from './coach.js';
import { e1rm } from './measure.js';
import { trains } from './workouts.js';

const DAY = 24 * 60 * 60 * 1000;
const TARGET_REPS = 5;
const TARGET_RIR = 2;
const PLENTY = 9; // 5 reps with 4 or more left: the most the card can record

export const LAYOFF = [ // [days away, more than] -> share of the base kept
  [84, 0.85],
  [42, 0.9],
  [21, 0.95],
];
export const NO_INCREASE_AFTER_DAYS = 14;


function daysBetween(a, b) {
  return Math.floor((Date.parse(b) - Date.parse(a)) / DAY);
}

// Returns null when there's nothing to prescribe (not a loaded test, or no baseline yet).
// Otherwise { weight, reps, why }: why is one plain sentence for the card.
// machine: for machine tests, which machine (its name as typed at its baseline).
// workouts: logged free workouts; ones that train this test's main muscles break up time away.
export function prescribe(test, history, now = new Date(), machine = null, workouts = []) {
  if (test.kind !== 'e1rm' && test.kind !== 'hold') return null;
  const all = history.filter((e) => e.test === test.id && loadOf(e) > 0)
    .sort((a, b) => Date.parse(a.at) - Date.parse(b.at));
  const logged = test.machine ? all.filter((e) => e.inputs.machine === machine) : all;
  if (!logged.length) return null;

  if (test.kind === 'hold') {
    const w = loadOf(logged[0]);
    return { weight: w, unit: 'lb', why: `Same as your first hold, so the times compare` };
  }

  const last = logged.at(-1);
  const { reps = TARGET_REPS, reps_in_reserve: rir = TARGET_RIR } = last.inputs;
  const w = loadOf(last);
  const unit = test.machine ? last.inputs.weight_unit ?? 'lb' : 'lb';
  const step = test.machine ? (last.inputs.step > 0 ? last.inputs.step : 5) : test.load?.step ?? 5;
  const round = rounder(test, last);
  const away = Math.max(0, daysBetween(all.at(-1).at, now));
  let base, why;
  const did = `${reps} rep${reps === 1 ? '' : 's'} at ${w} ${unit}`;
  const capacity = reps + rir;
  if (capacity <= TARGET_REPS) {
    base = Math.min(w - step, round(e1rm(w, reps, rir) / (1 + (TARGET_REPS + TARGET_RIR) / 30)));
    why = `Last time ${did} left ${rir || 'none'} in the tank, so lighter`;
  } else if (reps < TARGET_REPS) {
    base = w;
    why = `Last time stopped at ${did}, so the same again`;
  } else if (away > NO_INCREASE_AFTER_DAYS) {
    base = w;
    why = `${away} days since your last set, so no increase`;
  } else if (capacity >= 7) {
    const steps = stepsUp(w, step, capacity);
    const left = capacity - TARGET_REPS, did5 = reps > TARGET_REPS ? `you did ${did}` : `${w} ${unit} left ${left >= 4 ? '4 or more' : left} in the tank`;
    base = w + steps * step;
    why = steps ? `Last time ${did5}` : `Last time ${did5}. The next weight up is a big jump, so stay until this leaves ${leftNeeded(w, step)}`;
  } else {
    base = w;
    why = `Last time ${w} ${unit} left 1 in the tank, so the same again`;
  }
  const gap = longestGap(test, all.at(-1).at, now, workouts);
  const keep = LAYOFF.find(([days]) => gap > days)?.[1] ?? 1;
  const weight = round(base * keep);
  if (keep < 1) {
    const cut = Math.round((1 - weight / w) * 100); // what the rounded weight really is, not the target
    why = `${gap} days ${gap < away ? 'without training this' : 'since your last set'}, so ${cut > 0 ? `${cut}% lighter` : 'no increase'}`;
  }
  const out = { weight, reps: TARGET_REPS, unit, why, warmups: warmups(weight, round) };
  if (test.machine) Object.assign(out, { machine, setup: last.inputs.setup ?? '', step: last.inputs.step });
  return out;
}

// The longest stretch since the last set with no training of these muscles. One workout at the end of three months off
// doesn't undo the three months, so it's the longest gap that counts and not the latest.
function longestGap(test, since, now, workouts) {
  const days = [since, ...workouts.filter((w) => w.at > since && Date.parse(w.at) <= +now && trains(w, test)).map((w) => w.at).sort(), now.toISOString()];
  return Math.max(0, ...days.slice(1).map((d, i) => daysBetween(days[i], d)));
}

// Any weight -> the nearest one that can be loaded, given a set already done on that equipment.
export function rounder(test, set) {
  if (test.machine) {
    // Stay on this machine's stack: that set's weight plus or minus whole steps, never below one step above zero.
    const w = loadOf(set), step = set.inputs.step > 0 ? set.inputs.step : 5;
    const lowest = w - Math.floor((w - 1e-9) / step) * step;
    return (x) => Math.max(lowest, w + Math.round((x - w) / step) * step);
  }
  const step = test.load?.step ?? 5, min = test.load?.min ?? 5;
  return (x) => Math.max(min, Math.round(x / step) * step);
}

// How many steps up a set earned: at most 1 for 7 reps' worth, 2 for more, and only if 5 reps would still leave 1.
function stepsUp(w, step, capacity) {
  for (let n = capacity >= 8 ? 2 : 1; n > 0; n--) {
    if (30 * (e1rm(w, capacity, 0) / (w + n * step) - 1) >= TARGET_REPS + 1 - 1e-9) return n;
  }
  return capacity >= PLENTY ? 1 : 0;
}

// Reps left at this weight that would earn the next step, as the card says it.
function leftNeeded(w, step) {
  for (let c = 7; c < PLENTY; c++) if (stepsUp(w, step, c)) return String(c - TARGET_REPS);
  return '4 or more';
}

// The weight a logged set used: weight_lb for free weights, weight (in weight_unit) for machines.
export function loadOf(e) {
  return e.inputs?.weight_lb ?? e.inputs?.weight ?? 0;
}
