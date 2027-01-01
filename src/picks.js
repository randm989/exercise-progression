// Today's exercises as Claude picked them (type 'exercise.pick', docs/data.md): whether to train at all, a short reason, and the
// list with sets, reps and weights. Written by Claude on the Mac, when Josh asks the app or in chat. Without one for today the
// app goes by its own rules (src/moves.js). Pure, so tests/picks.test.js can drive it.
import { MOVES } from './catalog.js';

export const PICK = 'exercise.pick';
export const VERDICTS = ['train', 'easy', 'rest'];
const MOST_MOVES = 12;

const whole = (n, max) => Number.isInteger(n) && n >= 1 && n <= max;
const line = (s, max) => (typeof s === 'string' ? s.trim().slice(0, max) : '');

// One pick with only what the app can show, or null when it makes no sense. An exercise it doesn't know is dropped.
export function readPick(e) {
  if (e?.type !== PICK || !/^\d{4}-\d\d-\d\d$/.test(e.day) || !VERDICTS.includes(e.verdict) || !line(e.say, 1) || !Number.isFinite(Date.parse(e.at))) return null;
  const moves = [];
  for (const x of Array.isArray(e.moves) ? e.moves : []) {
    const m = MOVES.find((y) => y.id === x?.id);
    if (!m || moves.some((y) => y.id === x.id) || !whole(x.sets, 10) || !whole(x.reps, m.hold ? 600 : 100) || moves.length === MOST_MOVES) continue;
    const weight = x.weight_lb > 0 && x.weight_lb <= 1000 ? x.weight_lb : null;
    moves.push({ id: x.id, sets: x.sets, reps: x.reps, weight, note: line(x.note, 200), between: Boolean(x.between) });
  }
  if (e.verdict === 'train' && !moves.length) return null;
  return { id: e.id, at: e.at, day: e.day, verdict: e.verdict, say: line(e.say, 600), skip: line(e.skip, 300), moves };
}

// The newest one for a day, out of what the Mac has and the one kept here.
export function latestPick(list, day) {
  return (Array.isArray(list) ? list : []).map(readPick).filter((p) => p?.day === day).sort((a, b) => a.at.localeCompare(b.at)).at(-1) ?? null;
}
