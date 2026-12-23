// Muscle groups, and how recently your logged tests worked each one. Kept apart from body.js so opening the app
// doesn't load the 3D engine; only the Progress tab does.
export const GROUPS = {
  chest: 'Chest', frontDelts: 'Front shoulders', rearDelts: 'Rear shoulders', upperBack: 'Upper back', lats: 'Lats',
  lowerBack: 'Lower back', abs: 'Abs', biceps: 'Biceps', triceps: 'Triceps', forearms: 'Forearms and grip',
  glutes: 'Glutes', quads: 'Quads', hamstrings: 'Hamstrings', calves: 'Calves',
};
const FADE_DAYS = 42;

// heat per group, 0..1: sum of (role weight / 3) x freshness of the latest result of each test, capped at 1.
export function muscleHeat(tests, events, now = Date.now()) {
  const last = {};
  for (const e of events) last[e.test] = Math.max(last[e.test] ?? 0, Date.parse(e.at));
  const heat = {};
  for (const t of tests) {
    if (!last[t.id] || !t.muscles) continue;
    const fresh = Math.max(0, 1 - (now - last[t.id]) / (FADE_DAYS * 864e5));
    for (const [g, w] of Object.entries(t.muscles)) heat[g] = Math.min(1, (heat[g] ?? 0) + (w / 3) * fresh);
  }
  return heat;
}
