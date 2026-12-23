// What a card tells you before a set, and what it checks after: the numbers to beat, a pace to hold, warm-up sets,
// plates to load, and a second look at a result that's probably a typo. Pure, so tests/coach.test.js can drive it.
// Guidance only: nothing here changes a prescribed weight (src/prescribe.js) or scores anything.
import { formatTime, formatValue, isBetter } from './measure.js';

export const PLATES = [45, 35, 25, 10, 5, 2.5];

// Seconds per 500 m for a rowing test's result: distance pieces carry test.meters, timed ones test.seconds.
export function splitOf(test, value) {
  if (!(value > 0)) return null;
  if (test.meters) return (value / test.meters) * 500;
  if (test.seconds) return (test.seconds / value) * 500;
  return null;
}

const metersOf = (test, value) => test.meters ?? value;

// "Paul's Law": about 5 s per 500 m slower each time the distance doubles. A rule of thumb between longer pieces;
// rowers report it breaks down below 1k, so it's only used from 1k up, and only from all-out results.
export const SECONDS_PER_DOUBLING = 5;
const LAW_FROM_METERS = 1000;

// A split to start a first-ever all-out row at, from the closest other all-out row. null when there's nothing to go on.
export function firstSplit(test, tests, events) {
  if (test.system !== 'row' || test.effort !== 'max') return null;
  let from = null;
  for (const other of tests) {
    if (other.id === test.id || other.system !== 'row' || other.effort !== 'max') continue;
    for (const e of events) {
      if (e.test !== other.id) continue;
      const m = metersOf(other, e.value), s = splitOf(other, e.value);
      if (m < LAW_FROM_METERS || !s) continue;
      const target = test.meters ?? (test.seconds / s) * 500;
      if (target < LAW_FROM_METERS) continue;
      const doublings = Math.log2(target / m);
      if (!from || Math.abs(doublings) < Math.abs(from.doublings)
        || (Math.abs(doublings) === Math.abs(from.doublings) && s < from.s)) from = { other, doublings, s };
    }
  }
  return from && { split: from.s + from.doublings * SECONDS_PER_DOUBLING, from: from.other.name };
}

export function bestOf(test, history) {
  let best = null;
  for (const e of history) if (!best || isBetter(test, e.value, best.value)) best = e;
  return best;
}

// One line under the test's name: last and best, with the pace that matches the best. '' with no history or estimate.
export function targetLine(test, history, { tests = [], events = [] } = {}) {
  const best = bestOf(test, history);
  if (!best) {
    const first = firstSplit(test, tests, events);
    return first ? `Try starting around ${formatTime(first.split)} per 500m, a rough guess from your ${first.from}` : '';
  }
  const last = history.reduce((a, b) => (Date.parse(b.at) > Date.parse(a.at) ? b : a));
  const show = (e) => formatValue(test, e.value, e.unit);
  const line = last.value === best.value ? `Best ${show(best)}` : `Last ${show(last)}, best ${show(best)}`;
  const split = splitOf(test, best.value);
  if (split) return `${line}, which is ${formatTime(split)} per 500m`;
  if (test.minutes) return `${line}, which is ${(best.value * 60 / test.minutes).toFixed(1)} mph`;
  return line;
}

// Warm-up sets before a set of 5 at `weight`: about half for 5, 70% for 3, 85% for 2, on the weights that exist
// (round: weight -> nearest loadable). Light working weights collapse to fewer sets.
export function warmups(weight, round) {
  const sets = [];
  for (const [share, reps] of [[0.5, 5], [0.7, 3], [0.85, 2]]) {
    const w = round(weight * share);
    if (w > 0 && w < weight && w !== sets.at(-1)?.weight) sets.push({ weight: w, reps });
  }
  return sets;
}

// Plates for each side of a bar, heaviest first. null when the bar alone is too heavy or the plates can't make it.
export function platesPerSide(total, bar, plates = PLATES) {
  let side = (total - bar) / 2;
  if (side < 0) return null;
  const out = [];
  for (const p of plates) while (side >= p - 1e-9) { out.push(p); side -= p; }
  return side < 1e-9 ? out : null;
}

// Allowed change from the last result before asking for a second look, by kind of test.
const SWING = { time: 0.2, meters: 0.2, number: 0.3, reps: 0.6, seconds: 1, hold: 1, e1rm: 0.4 };

// A sentence when a typed result looks like a slip, else ''. Never blocks: the log button still works.
export function doubtful(test, value, history) {
  const split = splitOf(test, value);
  // Concept2 records sit near 1:10 per 500 m, and past 4:00 the flywheel is barely turning.
  if (split && (split < 70 || split > 240)) return `That's ${formatTime(split)} per 500m. Check the numbers.`;
  if (!history.length) return '';
  const last = history.reduce((a, b) => (Date.parse(b.at) > Date.parse(a.at) ? b : a));
  const ratio = value / last.value, limit = 1 + SWING[test.kind];
  // Small counts jump a lot in percent: 2 pull-ups to 4 is fine.
  if (test.kind === 'reps' && Math.abs(value - last.value) <= 4) return '';
  return ratio > limit || ratio < 1 / limit ? `Last time was ${formatValue(test, last.value, last.unit)}. Check the numbers.` : '';
}
