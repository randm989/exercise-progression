// Correcting a logged result, or adding one that was forgotten. Pure: the form is in app.js. The original stays on
// file until the corrected one is saved over it (store.replaceEvent), so walking away mid-fix loses nothing.
import { benchmarkEvent } from './events.js';
import { e1rm, parseTime } from './measure.js';
import { loadOf } from './prescribe.js';
import { localDay } from './rotation.js';

// What the form starts with. like: when adding, an earlier result on the same line (its weight and machine carry over).
export function editFields(test, event, like, now = new Date()) {
  const from = event ?? like, i = from?.inputs ?? {};
  const f = { date: localDay(event?.at ?? now) };
  if (loadOf(from ?? {})) f.weight = loadOf(from);
  if (test.kind === 'e1rm') { f.reps = i.reps ?? 5; f.rir = event ? i.reps_in_reserve ?? '' : ''; }
  else if (test.kind === 'time') {
    f.min = event ? Math.floor(event.value / 60) : '';
    f.sec = event ? Math.round((event.value % 60) * 10) / 10 : '';
  } else f.value = event ? event.value : '';
  f.warm = event ? i.warmup_sets ?? '' : '';
  if (test.machine) Object.assign(f, { step: i.step ?? 5, setup: i.setup ?? '' });
  return f;
}

// The event those fields make, or null while they don't add up. place: for an added one.
export function editedEvent(test, event, like, f, { place, now = new Date() } = {}) {
  const day = /^\d{4}-\d{2}-\d{2}$/.test(f.date) ? f.date : null;
  if (!day || day > localDay(now)) return null;
  // The same day keeps its time. Another day gets noon there, clear of midnight in any time zone nearby.
  const at = event && localDay(event.at) === day ? event.at : day === localDay(now) ? now : new Date(`${day}T12:00:00`);
  if (Number.isNaN(+new Date(at))) return null;
  const old = (event ?? like)?.inputs ?? {}, { prescribed, extra, warmup_sets, ...kept } = old;
  const inputs = {};
  let value = Number(f.value), unit = (event ?? like)?.unit;
  if (test.kind === 'time') {
    value = Number(f.sec) < 60 && f.sec !== '' ? parseTime(`${f.min || 0}:${f.sec}`) : NaN;
  } else if (test.kind === 'e1rm' || test.kind === 'hold') {
    const w = Number(f.weight);
    if (!(w > 0)) return null;
    if (test.machine) Object.assign(inputs, kept, { weight: w, step: Number(f.step), setup: String(f.setup ?? '').trim() });
    else inputs.weight_lb = w;
    if (test.machine && !(inputs.step > 0)) return null;
    if (test.kind === 'e1rm') {
      const reps = Number(f.reps), rir = Number(f.rir);
      if (!(Number.isInteger(reps) && reps >= 1 && reps <= 10) || f.rir === '' || f.rir === undefined) return null;
      Object.assign(inputs, { reps, reps_in_reserve: rir });
      value = Math.round(e1rm(w, reps, rir) * 10) / 10;
    }
    if (event && prescribed && w === loadOf(event)) inputs.prescribed = true;
  }
  if (!(value > 0) || !Number.isFinite(value)) return null;
  if (event && extra) inputs.extra = true;
  if (f.warm !== undefined && f.warm !== '') inputs.warmup_sets = Number(f.warm);
  return benchmarkEvent({ test, place: event?.place ?? place, value, inputs, at, unit, note: event?.note });
}
