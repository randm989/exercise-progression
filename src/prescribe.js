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
export function prescribe(test, history, now = new Date()) {
  if (test.kind !== 'e1rm' && test.kind !== 'hold') return null;
  const logged = history.filter((e) => e.test === test.id && e.inputs?.weight_lb > 0)
    .sort((a, b) => Date.parse(a.at) - Date.parse(b.at));
  if (!logged.length) return null;

  if (test.kind === 'hold') {
    const w = logged[0].inputs.weight_lb;
    return { weight: w, why: `Same as your first hold, so the times compare` };
  }

  const { step = 5, min = 5 } = test.load ?? {};
  const round = (lb) => Math.max(min, Math.round(lb / step) * step);
  const last = logged.at(-1);
  const { weight_lb: w, reps = TARGET_REPS, reps_in_reserve: rir = TARGET_RIR } = last.inputs;
  const away = Math.max(0, daysBetween(last.at, now));
  let base, why;
  if (reps < TARGET_REPS) {
    base = e1rm(w, reps, rir) / (1 + (TARGET_REPS + TARGET_RIR) / 30);
    why = `Last time ${w} lb stopped at ${reps} reps, so lighter`;
  } else if (away > NO_INCREASE_AFTER_DAYS) {
    base = w;
    why = `${away} days since your last set, so no increase`;
  } else if (rir >= 3) {
    base = w + 2 * step;
    why = `Last time ${w} lb left 3 or more in the tank`;
  } else if (rir === 2) {
    base = w + step;
    why = `Last time ${w} lb left 2 in the tank`;
  } else {
    base = w;
    why = `Last time ${w} lb left 1 in the tank, so the same again`;
  }
  const keep = LAYOFF.find(([days]) => away > days)?.[1] ?? 1;
  if (keep < 1) why = `${away} days since your last set, so ${Math.round((1 - keep) * 100)}% lighter`;
  return { weight: round(base * keep), reps: TARGET_REPS, why };
}
