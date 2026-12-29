// The trial's workout as plain rules, no screen: what's next, what a tap changes, what takes a swiped move's place. The
// numbers are made up, and nothing is stored or sent. In the real app the picks and weights come from src/moves.js.
import { MOVES } from '../src/catalog.js';

const info = Object.fromEntries(MOVES.map((m) => [m.id, m]));
export const musclesAt = (id, n) => Object.entries(info[id].muscles).filter(([, v]) => v === n).map(([g]) => g);

// weight, reps and sets to start from, the reason in one line, and the setup in one line.
const SEEDS = {
  goblet_squat: { weight: 50, reps: 10, sets: 3, warm: [25], why: 'Your quads have gone cold: 6 days off', set: 'Feet a bit wider than hips, elbows inside your knees' },
  lat_pulldown: { weight: 110, reps: 10, sets: 3, warm: [60, 85], why: 'You did 9 with 2 left last time, so one more rep', set: 'Hands just past shoulder width, chest up' },
  db_shoulder_press: { weight: 35, reps: 8, sets: 3, warm: [20], why: 'Shoulders are fresh, and it’s been a week', set: 'Seat back one notch from upright' },
  db_rdl: { weight: 55, reps: 10, sets: 3, warm: [30], why: 'Hamstrings had 2 sets in 7 days, the fewest of any muscle', set: 'Push your hips back, soft knees, flat back' },
  db_curl: { weight: 30, reps: 10, sets: 2, warm: [], why: 'Biceps already helped on the pulldown, so 2 sets', set: 'Standing, elbows at your sides, palms up' },
  leg_extension: { weight: 90, reps: 12, sets: 3, warm: [50], why: 'Same muscle, different machine', set: 'Knees level with the pivot, pad on your shins' },
  pullup: { weight: 0, reps: 6, sets: 3, warm: [], why: 'Same muscle, only needs a bar', set: 'Just past shoulder width. Stop with 2 left' },
  standing_db_press: { weight: 30, reps: 8, sets: 3, warm: [20], why: 'Same muscle, no bench needed', set: 'Feet hip width, ribs down' },
  seated_leg_curl: { weight: 80, reps: 12, sets: 3, warm: [45], why: 'Same muscle, different machine', set: 'Pad just above your heels' },
  hammer_curl: { weight: 30, reps: 10, sets: 2, warm: [], why: 'Same muscle, and easier on the elbow', set: 'Palms facing each other' },
  straight_arm_pulldown: { weight: 45, reps: 12, sets: 3, warm: [], why: 'Lats without bending your elbows', set: 'Lean in a little, arms long' },
  seated_cable_row: { weight: 100, reps: 10, sets: 3, warm: [60], why: 'Upper back is the next coldest', set: 'Sit tall, pull to your stomach' },
  lateral_raise: { weight: 15, reps: 12, sets: 3, warm: [], why: 'Side shoulders have had nothing this week', set: 'Slight bend in your elbows, up to shoulder height' },
  cable_pushdown: { weight: 40, reps: 12, sets: 3, warm: [], why: 'Triceps are the next coldest', set: 'Elbows pinned to your sides' },
  standing_calf_raise: { weight: 140, reps: 12, sets: 3, warm: [], why: 'Calves have gone cold: 8 days off', set: 'Balls of your feet on the step, knees straight' },
};
const TODAY = ['goblet_squat', 'lat_pulldown', 'db_shoulder_press', 'db_rdl', 'db_curl'];
const TWIN = { goblet_squat: ['leg_extension'], leg_extension: ['goblet_squat'], lat_pulldown: ['pullup', 'straight_arm_pulldown'], pullup: ['lat_pulldown', 'straight_arm_pulldown'], straight_arm_pulldown: ['pullup'],
  db_shoulder_press: ['standing_db_press'], standing_db_press: ['db_shoulder_press'], db_rdl: ['seated_leg_curl'], seated_leg_curl: ['db_rdl'], db_curl: ['hammer_curl'], hammer_curl: ['db_curl'] };
const COLDEST = ['standing_calf_raise', 'lateral_raise', 'seated_cable_row', 'cable_pushdown', 'leg_extension', 'seated_leg_curl', 'straight_arm_pulldown', 'hammer_curl'];
const BENDS_ELBOW = ['lat_pulldown', 'pullup', 'db_shoulder_press', 'standing_db_press', 'db_curl', 'hammer_curl', 'cable_pushdown', 'seated_cable_row', 'goblet_squat'];
// How the body looks on the way in, made up: tired and cold run from 0 to 1 as in src/strain.js.
export const STRAIN = Object.fromEntries(Object.entries({ quads: [0, 0.9], glutes: [0, 0.6], hamstrings: [0, 1], gastrocnemius: [0, 1], soleus: [0, 1], lats: [0, 0.3], upperBack: [0, 0.5], lowerBack: [0.2, 0], chestUpper: [0.75, 0], chestLower: [0.9, 0],
  frontDelts: [0, 0.1], sideDelts: [0, 1], rearDelts: [0, 0.4], rotatorCuff: [0, 0.3], bicepsLong: [0, 0.4], bicepsShort: [0, 0.4], tricepsLong: [0.4, 0], tricepsLateral: [0.5, 0], forearms: [0, 0.2], abs: [0, 0.2] }).map(([k, [tired, cold]]) => [k, { tired, cold }]));

const make = (id) => { const s = SEEDS[id], m = info[id]; return { id, name: m.name.replace('Dumbbell bicep curls', 'Dumbbell curls').replace('Romanian deadlift, dumbbells', 'Romanian deadlift').replace(', not to the limit', ''), perHand: m.perHand, step: m.id === 'lateral_raise' ? 2.5 : m.step ?? 5, body: m.bodyweight, main: musclesAt(id, 3), help: musclesAt(id, 2), why: s.why, setup: s.set, reps: s.reps, weight: s.weight,
  plan: [...s.warm.map((w) => ({ warm: true, weight: w, reps: 8 })), ...Array.from({ length: s.sets }, () => ({}))], done: [] }; };

export class Session {
  constructor() { this.moves = TODAY.map(make); this.at = 0; this.sore = new Set(); this.passed = new Set(); this.past = []; }
  get move() { return this.moves[this.at]; }
  get over() { return this.at >= this.moves.length; }
  get next() { return this.move?.plan[this.move.done.length]; } // the set coming up
  // The numbers for the set coming up.
  get target() { const m = this.move, n = this.next; return { weight: n?.weight ?? m.weight, reps: n?.reps ?? m.reps }; }

  remember() { this.past.push(structuredClone({ moves: this.moves, at: this.at, sore: [...this.sore], passed: [...this.passed] })); }
  undo() { const p = this.past.pop(); if (!p) return false; this.moves = p.moves; this.at = p.at; this.sore = new Set(p.sore); this.passed = new Set(p.passed); return true; }

  // One tap. left: reps he had left, 0 to 4, or null for a warm-up. Answers what the trainer says about the next set.
  log({ weight, reps, left = null }) {
    this.remember();
    const m = this.move, warm = Boolean(this.next.warm);
    m.done.push({ weight, reps, left, warm });
    if (warm) return this.next.warm ? 'One more warm-up' : 'Warm. Now the real thing';
    let say = '';
    m.weight = weight; m.reps = reps;
    if (m.done.length < m.plan.length) {
      if (left === 0 && m.body) { m.reps = Math.max(1, reps - 2); say = 'That was everything, so 2 fewer'; }
      else if (left === 0) { m.weight = Math.max(m.step, weight - m.step); say = `That was everything, so down to ${m.weight}`; }
      else if (left === 1) say = 'Right at the edge. Same again';
      else if (left >= 4 && m.body) { m.reps = reps + 1; say = 'Easy, so one more rep'; }
      else if (left >= 4) { m.weight = weight + m.step; say = `Too easy, so up to ${m.weight}`; }
      else say = 'Just right. Same again';
    }
    return say;
  }
  fix(i, set) { this.remember(); Object.assign(this.move.done[i], set); }
  get finished() { return Boolean(this.move) && this.move.done.length >= this.move.plan.length; }
  advance() { this.at += 1; }

  usable(id) { return !this.passed.has(id) && !this.moves.some((m) => m.id === id) && ![...musclesAt(id, 3)].some((g) => this.sore.has(g)); }
  // why: 'taken' (same muscle another way) or 'notToday' (something else). Answers the new move, or null when there's nothing left.
  swap(i, why) {
    this.remember();
    const old = this.moves[i];
    this.passed.add(old.id);
    const id = (why === 'taken' ? TWIN[old.id] ?? [] : []).concat(COLDEST).find((x) => this.usable(x));
    if (old.done.some((s) => !s.warm)) { // what's done stays done
      old.plan = old.plan.slice(0, old.done.length);
      if (id) this.moves.splice(i + 1, 0, make(id));
      this.at = i + 1;
    } else if (id) this.moves[i] = make(id); else this.moves.splice(i, 1);
    return id ? this.moves.find((m) => m.id === id) : null;
  }
  // A sore muscle: everything still to come that's mainly for it goes. Answers [[old name, new name or null]].
  markSore(group) {
    this.remember();
    this.sore.add(group);
    const out = [];
    for (let i = this.moves.length - 1; i >= this.at; i--) {
      const m = this.moves[i];
      if (!m.main.includes(group) || m.done.length) continue;
      const past = this.past.length, id = COLDEST.find((x) => this.usable(x));
      if (id) this.moves[i] = make(id); else this.moves.splice(i, 1);
      this.past.length = past;
      out.unshift([m.name, id ? make(id).name : null]);
    }
    return out;
  }
  // An elbow that hurts: every move still to come that loads it goes, and none of them comes back today. Answers how many went.
  restElbows() {
    this.remember();
    for (const id of BENDS_ELBOW) this.passed.add(id);
    let n = 0;
    for (let i = this.moves.length - 1; i >= this.at; i--) {
      const m = this.moves[i];
      if (!BENDS_ELBOW.includes(m.id)) continue;
      n++;
      const id = COLDEST.find((x) => this.usable(x));
      if (m.done.length) { m.plan = m.plan.slice(0, m.done.length); if (id) this.moves.splice(i + 1, 0, make(id)); this.at = i + 1; }
      else if (id) this.moves[i] = make(id); else this.moves.splice(i, 1);
    }
    return n;
  }
  clearSore(group) { this.remember(); this.sore.delete(group); }
  // "I only have 20 minutes": two hard sets each, and the last move goes.
  shorten() {
    this.remember();
    const before = this.moves.length;
    if (this.moves.length - this.at > 2) this.moves.pop();
    for (const m of this.moves.slice(this.at)) { while (m.plan.length > m.done.length && m.plan.filter((s) => !s.warm).length > 2) m.plan.pop(); }
    return before - this.moves.length;
  }
  lighter() { this.remember(); const m = this.move; if (m.body) m.reps = Math.max(1, m.reps - 2); else m.weight = Math.max(m.step, m.weight - 2 * m.step); return m; }
}
