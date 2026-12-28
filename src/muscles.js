// Muscle groups, and how recently your logged tests and workouts worked each one. Kept apart from body.js so opening the app
// doesn't load the 3D engine; only the Progress tab does.
import { HEADS } from './catalog.js';
import { musclesOf } from './workouts.js';

export const GROUPS = {
  chestUpper: 'Upper chest', chestLower: 'Middle and lower chest', frontDelts: 'Front shoulders', sideDelts: 'Side shoulders', rearDelts: 'Rear shoulders', rotatorCuff: 'Rotator cuff', upperBack: 'Upper back', lats: 'Lats',
  lowerBack: 'Lower back', abs: 'Abs', bicepsLong: 'Biceps, long head', bicepsShort: 'Biceps, short head',
  tricepsLong: 'Triceps, long head', tricepsLateral: 'Triceps, outer head', forearms: 'Forearms and grip',
  glutes: 'Glutes', quads: 'Quads', hamstrings: 'Hamstrings', gastrocnemius: 'Calves, upper (gastrocnemius)',
  soleus: 'Calves, lower (soleus)',
};
// Which position works a part the most, for the ones where it matters. Where the evidence comes from: docs/tests.md.
export const ANGLES = {
  chestUpper: 'Pressing on a 30° bench works it more than a flat one.',
  chestLower: 'A flat bench works it best.',
  sideDelts: 'Raising your arms out to the sides works it best. Presses only help.',
  rotatorCuff: 'Small muscles on the shoulder blade that steady the shoulder. Light turning-out work trains them, best done after your presses.',
  bicepsLong: 'The outer half. Works from a stretch when your arms hang behind you, as on an incline bench.',
  bicepsShort: 'The inner half. Does more with your arms in front of you, as on a preacher pad.',
  tricepsLong: 'The inner back of the arm. Works best with your arms overhead. Presses train it less.',
  tricepsLateral: 'The outer back of the arm. Any press or triceps move works it.',
  gastrocnemius: 'Only works hard with your knees straight, as in a standing raise.',
  soleus: 'Works with your knees straight or bent. A seated raise leaves the work to it.',
};
const WHOLE = { chest: 'Chest', biceps: 'Biceps, both heads', triceps: 'Triceps, both heads', calves: 'Calves, upper and lower' };

// What a move is aimed at, with the sets each has had: [{ name, sets }]. Both parts of a muscle are named as one.
export function targets(main, sets) {
  const out = [], left = new Set(main);
  for (const [whole, parts] of Object.entries(HEADS)) {
    if (!parts.every((p) => left.has(p))) continue;
    out.push({ name: WHOLE[whole], sets: Math.min(...parts.map((p) => sets[p] ?? 0)) });
    parts.forEach((p) => left.delete(p));
  }
  return [...out, ...[...left].map((p) => ({ name: GROUPS[p], sets: sets[p] ?? 0 }))];
}
const FADE_DAYS = 42;

// heat per group, 0..1: sum of (role weight / 3) x freshness of the latest result of each test, capped at 1.
export function muscleHeat(tests, events, workouts = [], now = Date.now()) {
  const last = {};
  for (const e of events) last[e.test] = Math.max(last[e.test] ?? 0, Date.parse(e.at));
  const heat = {};
  for (const t of tests) {
    if (!last[t.id] || !t.muscles) continue;
    const fresh = Math.max(0, 1 - (now - last[t.id]) / (FADE_DAYS * 864e5));
    for (const [g, w] of Object.entries(t.muscles)) heat[g] = Math.min(1, (heat[g] ?? 0) + (w / 3) * fresh);
  }
  const latest = {}; // the freshest workout for each muscle, on top of the tests
  for (const w of workouts) {
    const fresh = Math.max(0, 1 - (now - Date.parse(w.at)) / (FADE_DAYS * 864e5));
    for (const [g, n] of Object.entries(musclesOf(w))) latest[g] = Math.max(latest[g] ?? 0, (n / 3) * fresh);
  }
  for (const [g, v] of Object.entries(latest)) heat[g] = Math.min(1, (heat[g] ?? 0) + v);
  return heat;
}
