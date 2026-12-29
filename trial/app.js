// A workout to try by hand: tap to log, slide to change, swipe to swap, tap a muscle that's sore, hold to talk. Made to be
// judged on the phone before the real one is built. It keeps nothing, sends nothing, and never opens the app's results.
import { GROUPS } from '../src/muscles.js';
import { haptic } from '../src/native.js';
import { STRAIN, Session } from './session.js';
import { mountStage } from './stage.js';

const $ = (sel) => document.querySelector(sel);
function h(tag, attrs = {}, ...kids) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v === undefined || v === null || v === false) continue;
    if (k.startsWith('on')) el.addEventListener(k.slice(2), v); else if (k === 'class') el.className = v; else el.setAttribute(k, v === true ? '' : v);
  }
  for (const k of kids.flat(Infinity)) if (k !== null && k !== undefined && k !== false) el.append(k);
  return el;
}
const ICONS = {
  swap: '<path d="M8 3 4 7l4 4"/><path d="M4 7h16"/><path d="m16 21 4-4-4-4"/><path d="M20 17H4"/>',
  turn: '<path d="M21 12a9 9 0 1 1-2.6-6.4L21 8"/><path d="M21 3v5h-5"/>',
  undo: '<path d="M9 14 4 9l5-5"/><path d="M4 9h10.5a5.5 5.5 0 0 1 0 11H11"/>',
  mic: '<rect x="9" y="2" width="6" height="12" rx="3"/><path d="M19 10v1a7 7 0 0 1-14 0v-1"/><path d="M12 18v4"/>',
};
function icon(name) {
  const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  s.setAttribute('viewBox', '0 0 24 24'); s.setAttribute('class', 'icon'); s.setAttribute('aria-hidden', 'true'); s.innerHTML = ICONS[name];
  return s;
}
const REST_S = 90;

let session = new Session(), screen = 'in', signal = true, kept = [], phrase = 0, fixing = null, restFrom = 0, dials = null, stage = null, busy = false, tried = new Set();

// ---------- the frame ----------
const segs = h('button', { class: 'segs', 'aria-label': 'Show the whole workout', onclick: () => planSheet() });
const trial = h('button', { class: 'pill', onclick: () => trialSheet() }, 'Trial');
const behind = h('div', { class: 'behind' }, h('div', { class: 'leftside' }, 'Not today', h('small', {}, 'Something else instead')), h('div', { class: 'right' }, 'Machine’s taken', h('small', {}, 'Same muscle, another way')));
const canvas = h('div', { class: 'canvas', style: 'position:absolute;inset:0' }), words = h('div', { class: 'head' }), setup = h('div', { class: 'setup' });
const flip = h('button', { 'aria-label': 'See the other side', onclick: () => stage?.flip() }, icon('turn')), swapBtn = h('button', { 'aria-label': 'Swap this exercise', onclick: () => swapSheet() }, icon('swap'));
const say = h('div', { class: 'say', role: 'status' });
const side = h('div', { class: 'side' }, swapBtn, flip);
const card = h('div', { class: 'stage' }, canvas, words, setup, side);
const wrap = h('div', { class: 'wrap' }, behind, card, say), deck = h('div', { class: 'deck' });
const talkText = h('span', {}, 'Hold to talk');
const talk = h('button', { class: 'talk' }, icon('mic'), h('span', { class: 'wave' }, [1, 2, 3, 4, 5].map(() => h('i'))), talkText);
const sheet = h('div', { class: 'sheet', role: 'dialog' }), app = $('#app');
app.append(h('header', {}, segs, trial), wrap, deck, talk, h('div', { class: 'shade', onclick: () => close() }), sheet);

function open(...kids) { sheet.replaceChildren(...kids.flat().filter(Boolean)); app.classList.add('open'); }
function close() { app.classList.remove('open'); stage?.sore(session.sore); } // a muscle touched but not answered isn't sore
const opts = (...list) => h('div', { class: 'opts' }, list.filter(Boolean).map(([label, small, go]) => h('button', { onclick: () => { haptic('tap'); close(); go?.(); } }, label, small ? h('small', {}, small) : '')));
let sayTimer = 0;
function tell(text, ms = 2600) { if (!text) return; say.replaceChildren(h('span', {}, text)); say.classList.add('on'); clearTimeout(sayTimer); sayTimer = setTimeout(() => say.classList.remove('on'), ms); }

// ---------- dials: slide, or tap the ends ----------
function dial({ label, unit, step, min, max, value, shown = (v) => String(v) }) {
  const num = h('span', { class: 'fig' }), ticks = h('div', { class: 'ticks' }), unitEl = h('small', {}, unit);
  const face = h('div', { class: 'face', role: 'slider', tabindex: '0', 'aria-label': label }, h('div', { class: 'val' }, num, unitEl), ticks, h('div', { class: 'mark' }));
  const el = h('div', { class: 'dial' }, h('button', { 'aria-label': `Less: ${label}`, onclick: () => nudge(-1) }, '−'), face, h('button', { 'aria-label': `More: ${label}`, onclick: () => nudge(1) }, '+'));
  const draw = (drag = 0) => { num.textContent = shown(value); num.classList.toggle('text', shown(value) !== String(value)); unitEl.textContent = shown(value) !== String(value) ? 'slide to add' : unit; ticks.style.backgroundPositionX = `calc(50% + ${11 + drag}px)`; face.setAttribute('aria-valuenow', value); face.setAttribute('aria-valuetext', `${shown(value)} ${unit}`); };
  const nudge = (n) => { const v = Math.min(max, Math.max(min, value + n * step)); if (v !== value) { value = v; haptic('tap'); draw(); } };
  let from = null;
  face.addEventListener('pointerdown', (e) => { face.setPointerCapture(e.pointerId); from = { x: e.clientX, value }; });
  face.addEventListener('pointermove', (e) => {
    if (!from) return;
    const dx = e.clientX - from.x, v = Math.min(max, Math.max(min, from.value - Math.round(dx / 22) * step)); // like turning a wheel: pull left for more
    if (v !== value) { value = v; haptic('tap'); }
    draw(dx % 22);
  });
  for (const n of ['pointerup', 'pointercancel']) face.addEventListener(n, () => { from = null; draw(); });
  face.addEventListener('keydown', (e) => { const n = { ArrowRight: 1, ArrowUp: 1, ArrowLeft: -1, ArrowDown: -1 }[e.key]; if (n) { e.preventDefault(); nudge(n); } });
  draw();
  return { el, get value() { return value; }, bump() { el.classList.remove('bump'); void el.offsetWidth; el.classList.add('bump'); } };
}

// ---------- drawing each part ----------
function drawSegs() {
  segs.replaceChildren(...session.moves.map((m, i) => h('i', { class: i === session.at && screen === 'work' ? 'now' : '' }, h('b', { style: `width:${m.plan.length ? (m.done.length / m.plan.length) * 100 : 0}%` }))));
  trial.textContent = signal ? 'Trial' : kept.length ? `No signal · ${kept.length} kept` : 'No signal';
  trial.classList.toggle('off', !signal);
}
function drawCard() {
  const m = session.move;
  side.hidden = false; swapBtn.hidden = false;
  words.replaceChildren(h('h1', {}, m.name), h('div', { class: 'why' }, m.why));
  setup.textContent = m.setup;
  stage.show(m.id, { lit: m.main, helping: m.help });
  stage.sore(session.sore);
}
function drawDeck(changed = {}) {
  const m = session.move, i = fixing, now = i === null ? session.target : m.done[i], warm = i === null ? session.next.warm : m.done[i].warm;
  const load = dial({ label: 'Weight', unit: m.perHand ? 'lb each hand' : m.body ? 'lb added' : 'lb', step: m.step, min: m.body ? 0 : m.step, max: 900, value: now.weight, shown: (v) => (m.body && v === 0 ? 'Body weight' : String(v)) });
  const reps = dial({ label: 'Reps', unit: 'reps', step: 1, min: 1, max: 50, value: now.reps });
  dials = { load, reps };
  let warmN = 0, workN = 0;
  const pills = m.plan.map((s, j) => { const w = s.warm, n = w ? ++warmN : ++workN; return h('button', { class: `s fig${w ? ' warm' : ''}${j === i ? ' fixing' : j < m.done.length ? ' done' : j === m.done.length && i === null ? ' now' : ''}`, 'aria-label': `${w ? 'Warm-up' : 'Set'} ${n}`, onclick: () => { if (j < m.done.length) { fixing = fixing === j ? null : j; drawDeck(); } else if (fixing !== null) { fixing = null; drawDeck(); } } }, w ? (m.plan.filter((x) => x.warm).length > 1 ? `W${n}` : 'Warm') : String(n)); });
  const rest = h('div', { class: 'rest' });
  deck.replaceChildren(h('div', { class: 'sets' }, pills, rest, session.past.length ? h('button', { class: 'undo', 'aria-label': 'Undo', onclick: undo }, icon('undo')) : ''), h('div', { class: 'dials' }, load.el, reps.el),
    warm ? h('div', {}, h('div', { class: 'ask' }, 'Easy ones, just to get warm'), h('button', { class: 'big', onclick: () => done(null) }, i === null ? 'Warm-up done' : 'Save the change'))
      : h('div', {}, h('div', { class: 'ask' }, i === null ? 'Done? Tap how many more you could have done' : `Fixing set ${m.plan.slice(0, i + 1).filter((s) => !s.warm).length}: how many more could you have done?`),
        h('div', { class: 'left' }, [0, 1, 2, 3, 4].map((n) => h('button', { class: n ? 'fig' : 'word', 'aria-label': `${n || 'None'} left`, onclick: () => done(n) }, n === 0 ? 'None' : n === 4 ? '4+' : String(n))))));
  if (changed.weight) load.bump(); if (changed.reps) reps.bump();
  drawRest();
}
function drawRest() {
  const el = $('.sets .rest'); if (!el) return;
  const s = restFrom ? Math.round(REST_S - (Date.now() - restFrom) / 1000) : null;
  el.replaceChildren(...(s === null ? [] : [h('span', {}, s > 0 ? 'Rest' : 'Rested'), h('span', { class: 'fig' }, `${Math.floor(Math.abs(s) / 60)}:${String(Math.abs(s) % 60).padStart(2, '0')}`)]));
  el.classList.toggle('up', s !== null && s <= 0);
}
setInterval(() => {
  if (screen !== 'work' || !restFrom) return;
  const before = $('.sets .rest')?.classList.contains('up'); drawRest();
  if (!before && $('.sets .rest')?.classList.contains('up')) haptic('success');
}, 500);

// ---------- the taps ----------
async function done(left) {
  if (busy) return;
  const m = session.move, set = { weight: dials.load.value, reps: dials.reps.value };
  haptic('success');
  if (fixing !== null) { session.fix(fixing, { ...set, left }); fixing = null; drawDeck(); return tell('Fixed'); }
  const text = session.log({ ...set, left });
  drawSegs();
  if (session.finished) {
    const sets = m.done.filter((s) => !s.warm).length;
    session.advance(); restFrom = Date.now();
    await go(-1);
    tell(session.over ? '' : `${m.name}: ${sets} sets done`);
    return;
  }
  restFrom = m.done.at(-1).warm ? 0 : Date.now();
  const t = session.target;
  drawDeck({ weight: t.weight !== set.weight, reps: t.reps !== set.reps });
  tell(text);
}
function undo() {
  const id = session.move?.id, was = session.at;
  if (busy || !session.undo()) return;
  fixing = null; restFrom = 0; haptic('tap');
  if (screen !== 'work' || session.move.id !== id) { screen = 'work'; go(session.at < was || !id ? 1 : -1); } else { stage.sore(session.sore); drawSegs(); drawDeck(); }
  tell('Undone');
}
// The card leaves one way and the next comes in from the other.
async function go(way) {
  busy = true;
  const wide = wrap.clientWidth, slide = (to, ms, easing) => card.animate([{ transform: getComputedStyle(card).transform === 'none' ? 'none' : getComputedStyle(card).transform }, { transform: to }], { duration: ms, easing, fill: 'forwards' });
  const out = slide(`translateX(${way * wide * 1.1}px) rotate(${way * 5}deg)`, 200, 'ease-in');
  await out.finished; card.style.transform = ''; behind.style.opacity = 0;
  draw();
  const back = card.animate([{ transform: `translateX(${-way * wide}px)` }, { transform: 'none' }], { duration: 320, easing: 'cubic-bezier(0.22,1,0.36,1)' });
  out.cancel(); await back.finished; busy = false;
}
async function swap(why, way) {
  const old = session.move, got = session.swap(session.at, why);
  fixing = null; restFrom = 0; haptic('success');
  await go(way);
  tell(got ? (why === 'taken' && got.main.some((g) => old.main.includes(g)) ? `${got.name}, for the same muscle` : `${got.name} instead`) : `${old.name} is out`);
}
const swapSheet = () => open(h('h2', {}, `Swap ${session.move.name.toLowerCase()}`), h('p', {}, 'You can also swipe it off the screen.'), opts(['Machine’s taken', 'Same muscle, another way', () => swap('taken', -1)], ['Not today', 'Something else instead', () => swap('notToday', 1)]));

// Swipe: the whole card follows the finger. A touch that hardly moves is a tap on the body.
let drag = null;
card.addEventListener('pointerdown', (e) => { if (busy || e.target.closest('button')) return; drag = { x: e.clientX, y: e.clientY, far: 0, at: e.timeStamp }; card.setPointerCapture(e.pointerId); });
card.addEventListener('pointermove', (e) => {
  if (!drag) return;
  const dx = e.clientX - drag.x; drag.far = Math.max(drag.far, Math.abs(dx), Math.abs(e.clientY - drag.y));
  if (screen !== 'work' || drag.far < 10) return;
  card.style.transform = `translateX(${dx}px) rotate(${dx / 40}deg)`;
  const past = Math.abs(dx) > 100; behind.style.opacity = Math.min(1, Math.abs(dx) / 80);
  const on = dx < 0 ? behind.lastChild : behind.firstChild;
  for (const k of behind.children) { k.style.visibility = k === on ? 'visible' : 'hidden'; if (k.classList.contains('on') !== (past && k === on)) { k.classList.toggle('on', past && k === on); if (past) haptic('tap'); } }
});
for (const n of ['pointerup', 'pointercancel']) card.addEventListener(n, (e) => {
  if (!drag) return;
  const d = drag, dx = e.clientX - d.x, fast = Math.abs(dx) / Math.max(1, e.timeStamp - d.at) > 0.6 && Math.abs(dx) > 50; drag = null;
  if (d.far < 10) { if (n === 'pointerup') stage?.tap(e.clientX, e.clientY); return; }
  if (screen === 'work' && n === 'pointerup' && (Math.abs(dx) > 100 || fast)) return swap(dx < 0 ? 'taken' : 'notToday', Math.sign(dx));
  if (card.style.transform) { const t = card.style.transform; card.style.transform = ''; card.animate([{ transform: t }, { transform: 'none' }], { duration: 260, easing: 'cubic-bezier(0.22,1,0.36,1)' }); }
  behind.style.opacity = 0;
});

function onMuscle(g) {
  if (!g || screen === 'out') return;
  haptic('tap');
  const name = GROUPS[g];
  if (session.sore.has(g)) return open(h('h2', {}, name), h('p', {}, 'Marked sore.'), opts(['It’s fine after all', '', () => { session.clearSore(g); stage.sore(session.sore); draw(false); tell(`${name}: fine`); }]));
  stage.sore([...session.sore, g]);
  open(h('h2', {}, name), h('p', {}, 'How does it feel?'), opts(['A bit sore', 'Keep it in, go lighter', () => {
    if (screen === 'work' && session.move.main.includes(g) && !session.next.warm) { const m = session.lighter(); drawDeck({ weight: !m.body, reps: m.body }); tell(m.body ? `Down to ${m.reps} reps` : `Down to ${m.weight} lb`); } else tell(`${name}: noted, going easy`);
    stage.sore(session.sore);
  }], ['Sore', 'Leave it alone today', () => rest(g)], ['It hurts', 'Stop working it, and tell Claude', () => { rest(g); kept.push(`${name} hurts`); if (signal) kept.pop(); drawSegs(); }]));
}
function rest(g) {
  const at = session.move?.id, changes = session.markSore(g);
  stage.sore(session.sore);
  const current = screen === 'work' && session.move?.main.includes(g); // already started: he decides, by swiping
  if (screen === 'work' && session.move?.id !== at) go(1); else draw(false);
  tell(changes.length ? changes.map(([a, b]) => (b ? `${a} is now ${b.toLowerCase()}` : `${a} is out`)).join('. ') : current ? 'Noted. Swipe this one away when you like' : 'Noted. Nothing left today works it', 3600);
}

function planSheet() {
  open(h('h2', {}, 'Today'), h('ul', { class: 'plan' }, session.moves.map((m, i) => { const real = m.plan.filter((s) => !s.warm).length;
    return h('li', { class: i === session.at && screen === 'work' ? 'now' : i < session.at ? 'was' : '' }, h('div', { class: 'n' }, m.name, h('small', {}, m.main.length > 2 ? `${GROUPS[m.main[0]]} and more` : m.main.map((g) => GROUPS[g]).join(', '))), h('div', { class: 'r fig' }, i < session.at ? `${m.done.filter((s) => !s.warm).length} sets` : `${real} × ${m.reps}${m.weight ? ` · ${m.weight}` : ''}`)); })), opts(['Back', '', null]));
}
function trialSheet() {
  open(h('h2', {}, 'This is a trial'), h('p', {}, 'The numbers are made up. Nothing is saved or sent, and your real workouts aren’t touched.'),
    opts([signal ? 'Pretend there’s no signal' : 'Pretend the signal is back', signal ? 'Taps keep working. Talking waits its turn' : kept.length ? `${kept.length} message${kept.length > 1 ? 's' : ''} waiting` : '', () => {
      signal = !signal; const waiting = kept; if (signal) kept = [];
      drawSegs(); if (signal && waiting.length) { const t = TALK.find((x) => x.said === waiting.at(-1)); if (t) return setTimeout(() => answer(t), 500); } tell(signal ? 'Back in range' : 'No signal. Everything you tap still works');
    }], ['Start over', '', () => start()], ['Back', '', null]), h('p', { class: 'fine' }, 'Body model: BodyParts3D, © The Database Center for Life Science, CC BY-SA 2.1 JP'));
}

// ---------- hold to talk ----------
// Nothing is recorded here: letting go plays one of these, so the back and forth can be judged.
const cut = () => { const dropped = session.shorten(); fixing = null; draw(false); tell(dropped ? 'Two hard sets each, and the last exercise is out' : 'Two hard sets each'); };
const TALK = [
  { said: 'My elbow feels weird', reply: 'Is it a sharp pain, or more stiff and achy?', opts: () => [['Sharp', 'No more elbow bending today', () => {
    const id = session.move?.id, n = session.restElbows();
    fixing = null; restFrom = 0;
    if (screen === 'work' && session.move?.id !== id) go(1); else draw(false);
    tell(`${n ? 'Everything that loads your elbows is out' : 'Nothing left today loads your elbows'}. If it’s still sharp tomorrow, get it looked at`, 5200); }],
  ['Stiff and achy', 'Lighter, and stop if it gets worse', () => { if (screen === 'work' && !session.next.warm) { session.lighter(); drawDeck({ weight: true }); } tell('Lighter from here. Stop if it gets worse'); }]] },
  { said: 'I’ve only got twenty minutes left', reply: 'Then two hard sets each, and I’d drop the last exercise. Those first sets do most of the work.', opts: () => [['Do that', '', cut], ['Keep it all', 'I’ll finish what I can', () => tell('Keeping it all')]] },
  { said: 'What’s this one for again?', reply: () => (session.move ? `${session.move.main.map((g) => GROUPS[g]).join(' and ')}. ${session.move.why}.` : 'Tap Start and I’ll show you.'), opts: () => [['Got it', '', null]] },
];
function answer(t) {
  open(h('div', { class: 'you' }, t.said), h('h2', {}, typeof t.reply === 'function' ? t.reply() : t.reply), h('p', {}), opts(...t.opts()), h('p', { class: 'fine' }, 'Trial: your words and Claude’s answer are pretend here. The real one listens.'));
}
let held = 0;
talk.addEventListener('pointerdown', (e) => { if (busy) return; talk.setPointerCapture(e.pointerId); held = Date.now(); talk.classList.add('on'); talkText.textContent = 'Listening'; haptic('tap'); });
for (const n of ['pointerup', 'pointercancel']) talk.addEventListener(n, () => {
  if (!held) return;
  const long = Date.now() - held > 350; held = 0; talk.classList.remove('on'); talkText.textContent = 'Hold to talk';
  if (!long || n === 'pointercancel') return tell('Hold it while you talk, then let go');
  const t = TALK[phrase++ % TALK.length]; haptic('success');
  if (signal) return answer(t);
  kept.push(t.said); drawSegs(); tell(`Kept: “${t.said}”. Claude gets it when you have signal`, 3600);
});
talk.addEventListener('contextmenu', (e) => e.preventDefault());

// ---------- the three screens ----------
function draw(body = true) {
  if (session.over && screen === 'work') return finish();
  drawSegs();
  if (screen === 'in') return checkIn(body);
  if (screen === 'out') return;
  if (body) drawCard();
  drawDeck();
}
function checkIn(body = true) {
  if (body) stage.show(null, { strain: STRAIN });
  stage.sore(session.sore);
  words.replaceChildren(h('h1', {}, 'Anything sore?'), h('div', { class: 'why' }, session.sore.size ? [...session.sore].map((g) => GROUPS[g]).join(', ') : 'Tap it on the body. If not, just start'));
  setup.textContent = ''; side.hidden = false; swapBtn.hidden = true;
  const colors = [['#2f6fe0', 'Needs work'], ['#3fbf72', 'Ready'], ['#d92b2b', 'Tapped out']];
  deck.replaceChildren(h('div', { class: 'legend' }, colors.map(([c, t]) => h('span', {}, h('i', { style: `background:${c}` }), t))),
    h('button', { class: 'sum', onclick: planSheet }, h('b', {}, `${session.moves.length} exercises, ${session.moves.reduce((a, m) => a + m.plan.filter((s) => !s.warm).length, 0)} sets`), h('span', {}, 'See them')),
    h('button', { class: 'big', onclick: () => { screen = 'work'; haptic('success'); go(-1).then(() => { if (!tried.has('hint')) { tried.add('hint'); tell('Swipe the body away to swap this one', 3600); } }); } }, 'Start'));
}
function finish() {
  screen = 'out'; drawSegs(); say.classList.remove('on'); restFrom = 0;
  const did = session.moves.map((m) => ({ m, sets: m.done.filter((s) => !s.warm) })).filter((x) => x.sets.length), worked = {};
  for (const { m, sets } of did) { for (const g of m.main) worked[g] = Math.max(worked[g] ?? 0, sets.length); for (const g of m.help) worked[g] = Math.max(worked[g] ?? 0, sets.length / 2); }
  stage.show(null, { strain: Object.fromEntries(Object.keys(GROUPS).map((g) => [g, { cold: worked[g] ? 0 : STRAIN[g].cold, tired: Math.min(1, STRAIN[g].tired + (worked[g] ?? 0) * 0.3) }])) });
  stage.sore([]);
  side.hidden = false; swapBtn.hidden = true; setup.textContent = '';
  words.replaceChildren(h('h1', {}, 'Done'), h('div', { class: 'why' }, did.length ? `${did.reduce((a, x) => a + x.sets.length, 0)} hard sets. Red is what you worked` : 'Nothing logged this time'));
  deck.replaceChildren(h('ul', { class: 'plan lines' }, did.map(({ m, sets }) => h('li', { class: 'was' }, h('div', { class: 'n' }, m.name, h('small', {}, sets.map((s) => `${s.reps}${s.weight ? ` at ${s.weight}` : ''}`).join(', '))), h('div', { class: 'r fig' }, `${sets.length} sets`)))),
    h('button', { class: 'big quiet', onclick: () => start() }, 'Try it again'));
}
function start() { session = new Session(); screen = 'in'; fixing = null; restFrom = 0; draw(); }

document.addEventListener('gesturestart', (e) => e.preventDefault());
words.replaceChildren(h('h1', {}, 'Loading'), h('div', { class: 'why' }, 'Getting the body ready'));
// Every font now, so nothing is missing if the signal goes.
for (const f of ['400 16px Barlow', '500 16px Barlow', '600 16px Barlow', '600 16px "Barlow Condensed"']) document.fonts.load(f).catch(() => {});
try { stage = await mountStage(canvas, { onMuscle }); start(); document.body.dataset.ready = 'yes'; } catch (e) {
  console.error(e); words.replaceChildren(h('h1', {}, 'This didn’t load'), h('div', { class: 'why' }, 'Pull the page down to try again')); }
