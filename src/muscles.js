// Muscle groups, and the words for how each one is doing (src/strain.js). Kept apart from body.js so opening the app
// doesn't load the 3D engine; only the Progress tab does.
import { HEADS } from './catalog.js';
import { strainOf } from './strain.js';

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
export const WHOLE = { chest: 'Chest', biceps: 'Biceps, both heads', triceps: 'Triceps, both heads', calves: 'Calves, upper and lower' };

// What a move is aimed at, with the sets each has had and how it's doing: [{ name, sets, state }]. Both parts of a muscle are named as one.
export function targets(main, sets, strain = {}) {
  const worst = (parts) => ['tired', 'easing', 'cold', 'ready'].find((s) => parts.some((p) => strainOf(strain, p).state === s));
  const out = [], left = new Set(main);
  for (const [whole, parts] of Object.entries(HEADS)) {
    if (!parts.every((p) => left.has(p))) continue;
    out.push({ name: WHOLE[whole], sets: Math.min(...parts.map((p) => sets[p] ?? 0)), state: worst(parts) });
    parts.forEach((p) => left.delete(p));
  }
  return [...out, ...[...left].map((p) => ({ name: GROUPS[p], sets: sets[p] ?? 0, state: worst([p]) }))];
}

export const STATES = { cold: 'Needs work', ready: 'Ready', easing: 'Recovering', tired: 'Tapped out' };

const time = (hours) => { const n = Math.max(1, Math.round(hours < 48 ? hours : hours / 24)); return `${n} ${hours < 48 ? 'hour' : 'day'}${n === 1 ? '' : 's'}`; };

// What a muscle's color means right now, in words.
export function strainText(m) {
  if (m.state === 'tired') return `Tapped out. Ready in about ${time(m.hours)}.`;
  if (m.state === 'easing') return `Recovering. Ready in about ${time(m.hours)}.`;
  if (m.state === 'ready') return `Ready. Worked recently and recovered enough to train. Goes cold in about ${time(m.hours)}.`;
  return m.work > 0.05 ? 'Cold. Its last work has mostly worn off, so it needs some.' : 'Cold. Nothing much logged for it lately.';
}
