// Decides the weight for loaded tests, so test day has no choices once a baseline exists. Pure: no storage, no DOM,
// so tests/prescribe.test.js can drive it. The rules are written out in docs/tests.md ("Prescribed weights").
//
// Sets of 5 (kind "e1rm": trap bar, dumbbell bench): the rep scheme is fixed (5 reps, stop with 1 or 2 left), the
// weight comes from the last session. A step is test.load.step (5 lb: a trap bar plate pair, one dumbbell size).
// - 2 reps left last time: +1 step. 3 or more left: +2 steps. 1 left: same weight.
// - Fewer than 5 reps last time: the weight that would leave 2 in the tank, from that session's e1RM.
// - Away a while: no increase after 14 days; after 21 days take off 5%, after 6 weeks 10%, after 12 weeks 15%
//   (strength holds about 3 weeks without training, then fades; Bosquet 2013, McMaster 2013).
// - Rounded to the step, never below test.load.min (an empty 45 lb trap bar, 10 lb dumbbells).
// Farmer hold (kind "hold"): the weight from the first hold, always, so hold times stay comparable.
// Machine tests (test.machine): the same set-of-5 rules, but each machine is its own baseline, because the number
// on a stack or the plates on a lever don't mean the same force from one machine to the next. Only sets on the chosen
// machine count for the weight; the step and unit (lb or kg) are what Josh typed for that machine at its baseline,
// and the weight stays on that machine's stack (baseline weight plus or minus whole steps). Time away counts from
// the last set of the test on any machine, since that's about him, not the machine.
import { e1rm } from './measure.js';

const DAY = 24 * 60 * 60 * 1000;
const TARGET_REPS = 5;
const TARGET_RIR = 2;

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
export function prescribe(test, history, now = new Date(), machine = null) {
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
  let round;
  if (test.machine) {
    // Stay on this machine's stack: the last weight plus or minus whole steps, never below one step above zero.
    const lowest = w - Math.floor((w - 1e-9) / step) * step;
    round = (x) => Math.max(lowest, w + Math.round((x - w) / step) * step);
  } else {
    const min = test.load?.min ?? 5;
    round = (x) => Math.max(min, Math.round(x / step) * step);
  }
  const away = Math.max(0, daysBetween(all.at(-1).at, now));
  let base, why;
  if (reps < TARGET_REPS) {
    base = e1rm(w, reps, rir) / (1 + (TARGET_REPS + TARGET_RIR) / 30);
    why = `Last time ${w} ${unit} stopped at ${reps} reps, so lighter`;
  } else if (away > NO_INCREASE_AFTER_DAYS) {
    base = w;
    why = `${away} days since your last set, so no increase`;
  } else if (rir >= 3) {
    base = w + 2 * step;
    why = `Last time ${w} ${unit} left 3 or more in the tank`;
  } else if (rir === 2) {
    base = w + step;
    why = `Last time ${w} ${unit} left 2 in the tank`;
  } else {
    base = w;
    why = `Last time ${w} ${unit} left 1 in the tank, so the same again`;
  }
  const keep = LAYOFF.find(([days]) => away > days)?.[1] ?? 1;
  if (keep < 1) why = `${away} days since your last set, so ${Math.round((1 - keep) * 100)}% lighter`;
  const out = { weight: round(base * keep), reps: TARGET_REPS, unit, why };
  if (test.machine) Object.assign(out, { machine, setup: last.inputs.setup ?? '', step: last.inputs.step });
  return out;
}

// The weight a logged set used: weight_lb for free weights, weight (in weight_unit) for machines.
export function loadOf(e) {
  return e.inputs?.weight_lb ?? e.inputs?.weight ?? 0;
}
