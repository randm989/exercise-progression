// Asking Claude on the Mac what to do today (Josh, 2027-01-01). The app sends what it already worked out: how tired each muscle is,
// the week so far, the tests ahead, and every exercise it would allow with its own suggestion. Claude answers with a pick
// (src/picks.js). Exercises for a tapped out muscle, and heavy pulls too close together, are left out before asking, so no answer can bring them back.
// Notes he typed stay on the phone. The Mac's side: game-nav mac/events/coach.py. Pure except ask(), so tests/ask.test.js can drive it.
import { MOVES } from './catalog.js';
import { addDays } from './endurance.js';
import { inRotation, lastHere, lastOf, mainMuscles, pulledLately, starred, suggest } from './moves.js';
import { GROUPS } from './muscles.js';
import { readPick } from './picks.js';
import { localDay, placesFor } from './rotation.js';
import { muscleStrain, setsIn, strainOf } from './strain.js';
import { lastWeek, planOf } from './trainer.js';
import { labelOf } from './workouts.js';

const LOG_DAYS = 14, AHEAD_DAYS = 7;
const WAIT_MS = 150e3, EVERY_MS = 2500; // the Mac gives up at 150 seconds itself

const names = (muscles, role) => Object.keys(muscles ?? {}).filter((g) => muscles[g] === role).map((g) => GROUPS[g]).filter(Boolean);
const weekday = (day) => new Date(`${day}T12:00:00`).toLocaleDateString('en-US', { weekday: 'long' });
// Only what is there, so the question stays short.
const some = (o) => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined && v !== null && v !== false && v !== '' && !(Array.isArray(v) && !v.length)));
const did = (w) => some({ sets: w.sets, reps: w.reps, seconds: w.seconds, weight_lb: w.weight_lb, left: w.reps_in_reserve ?? w.seconds_in_reserve, minutes: w.minutes, rounds: w.rounds });

// plan: planSchedule's days, today first. own: the moves the app itself would pick. soon and heavySoon: as for movesFor.
export function question({ events, workouts, settings, place, plan, tests, own = [], soon = [], heavySoon = false, strength, endurance, lifted = [], now = new Date() }) {
  const day = localDay(now), strain = muscleStrain(events, workouts, now), sets = setsIn(7, events, workouts, now), days = lastWeek(events, workouts, now);
  const byId = new Map(tests.map((t) => [t.id, t])), since = addDays(day, -LOG_DAYS), recent = (x) => localDay(x.at) > since;
  const testOf = (p) => some({ name: p.test.name, main: names(p.test.muscles, 3), also: names(p.test.muscles, 2), all_out: p.test.effort === 'max', done: p.status === 'done' });
  const noHeavy = pulledLately({ moves: MOVES, events, workouts, tests: plan[0]?.tests.map((p) => p.test) ?? [], heavySoon, now });
  const moves = MOVES.filter((m) => placesFor(m, settings).includes(place) && inRotation(m, settings, place) && !(m.heavy && noHeavy)
    && !mainMuscles(m).some((g) => strainOf(strain, g).state === 'tired'));
  return {
    day, weekday: weekday(day), time: new Date(now).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' }), place,
    week: some({ lifting_days: lifted, strength_score: strength, endurance_score: endurance }),
    muscles: Object.entries(GROUPS).map(([g, name]) => { const s = strainOf(strain, g); return some({ name, state: { cold: 'cold', ready: 'ready', easing: 'recovering', tired: 'tapped out' }[s.state],
      ready_in_hours: ['tired', 'easing'].includes(s.state) ? Math.round(s.hours) : null, sets_in_7_days: Math.round((sets[g] ?? 0) * 10) / 10, days_in_7_days: days[g] ?? 0 }); }),
    tests_today: (plan[0]?.tests ?? []).map(testOf),
    days_ahead: Array.from({ length: AHEAD_DAYS }, (_, i) => addDays(day, i + 1)).map((d) => some({ day: d, weekday: weekday(d), can: { lift: 'anything', cardio: 'cardio only', off: 'nothing' }[planOf(settings, d)],
      tests: (plan.slice(1).find((p) => localDay(p.date) === d)?.tests ?? []).map(testOf) })),
    log: [...events.filter(recent).map((e) => ({ at: e.at, ...some({ test: byId.get(e.test)?.name, result: e.value, unit: byId.get(e.test)?.unit, weight_lb: e.inputs?.weight_lb ?? e.inputs?.weight, reps: e.inputs?.reps, left: e.inputs?.reps_in_reserve }) })).filter((x) => x.test),
      ...workouts.filter(recent).map((w) => ({ at: w.at, did: labelOf(w), ...did(w) }))].sort((a, b) => a.at.localeCompare(b.at)).map(({ at, ...x }) => ({ day: localDay(at), ...x })),
    app_list: own.map((m) => m.id),
    moves: moves.map((m) => { const last = lastHere(m, workouts, place) ?? lastOf(m, workouts), s = suggest(m, lastHere(m, workouts, place), now); return some({
      id: m.id, name: m.name, main: mainMuscles(m).map((g) => GROUPS[g]), also: names(m.muscles, 2), favorite: starred(settings, m.id), light: m.light, between: m.between, heavy: m.heavy, hold: m.hold, bodyweight: m.bodyweight,
      needed_tomorrow: mainMuscles(m).some((g) => soon.includes(g)), last: last && { day: localDay(last.at), ...did(last) },
      try: s && some({ sets: s.sets, reps: s.reps, weight_lb: s.weight }), sets: m.sets, range: m.range, step: m.step, min: m.min }); }),
  };
}

// The Mac's answer as the event it stored, or null when it can't be reached, fails or takes too long. url: the store's /events address.
export async function ask(url, body, { fetchFn = fetch, wait = (ms) => new Promise((r) => setTimeout(r, ms)), now = Date.now } = {}) {
  const base = url.replace(/\/events$/, '/coach'), until = now() + WAIT_MS;
  let job;
  try {
    const res = await fetchFn(base, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body), signal: AbortSignal.timeout(10e3) });
    job = res.ok && (await res.json()).job;
  } catch { /* offline, or Tailscale off */ }
  while (job && now() < until) {
    await wait(EVERY_MS);
    try {
      const res = await fetchFn(`${base}/${job}`, { signal: AbortSignal.timeout(8000) });
      if (!res.ok) return null; // the Mac restarted and forgot it
      const { state, result } = await res.json();
      if (state === 'failed') return null;
      if (state === 'done') return readPick(result) ? result : null;
    } catch { /* a dropped request: the answer is still coming */ }
  }
  return null;
}
