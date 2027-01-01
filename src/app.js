import { AXES, MOVES, PLACES, TESTS, testById } from './catalog.js';
import { bestOf, doubtful, platesPerSide, splitOf, targetLine } from './coach.js';
import { e1rm, formatTime, formatValue, isBetter, parseTime } from './measure.js';
import { DEFAULTS, localDay, placesFor, planSchedule, restUntil } from './rotation.js';
import { editFields, editedEvent } from './edit.js';
import { addDays, CLIMB, DEFAULT_GOAL, DROP, GOALS, MACHINES, PAUSE_DAYS, PAUSE_WINDOW, consistency, describe, endPause, enduranceDays, formatFor, isIntervals, isLong, minutesOf, pauseLeft, ran, setGoal, startPause, weekOf } from './endurance.js';
import { benchmarkEvent } from './events.js';
import { HEAVY_TEST, MOVES_PER_DAY, freeLift, lastHere, lastOf, lightFor, liftsUsed, mainMuscles, FULL_SESSION, inRotation, movesFor, muscleSets, soonFor, starred, suggest, trimSets } from './moves.js';
import { prescribe } from './prescribe.js';
import * as store from './store.js';
import { hasWarmups, muscleStrain, strainOf } from './strain.js';
import { runIntervals, runTimer } from './timer.js';
import { KINDS, isFree, labelOf, workoutEvent } from './workouts.js';
import { appVersion, askToRemind, checkForUpdate, goBack, haptic, hasNative, keepResults, pageStarted, remindersFor, setReminders, shareFile, useUpdate } from './native.js';
import { ARRIVAL_HOURS, applyArrival, fetchArrival, fetchTold, planEvent, statusEvent, sendEvent } from './shared.js';
import { PICK, latestPick } from './picks.js';
import { ask, question } from './ask.js';
import { askCloud, deleteMe, inCloud, me, pull, sendSettings, signOut } from './cloud.js';
import { gymCard } from './gymcard.js';
import { placesOf, withGym, withoutGym } from './gyms.js';
import { welcome } from './welcome.js';
import { ANGLES, GROUPS, STATES, WHOLE, strainText, targets } from './muscles.js';
import { HITS, HOLDS, MOST, PLANS, TARGET, checklist, daysLeft, extraFor, lastWeek, liftingDays, mergeDays, mergeStars, muscleDays, planOf, reasonFor, strengthScore, toldStars, weakDay, weakLine, weekLine } from './trainer.js';

const view = document.getElementById('view');
let tab = 'next';
// The cloud copy for other people (docs/cloud.md): their own gyms, results on the server, and the tests only for those who turn them on.
const cloud = inCloud();
const placeNames = () => placesOf(store.loadSettings(), PLACES);
const testsOn = (settings) => (settings.noTests ? [] : TESTS);
let lastSaved = {};
// Test id -> machine name picked on this visit (NEW_MACHINE for a new baseline). Default: the last one used.
const machinePick = {};
const NEW_MACHINE = '\u0000new';

function h(tag, attrs = {}, ...kids) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v === undefined || v === null || v === false) continue;
    if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else if (k === 'class') el.className = v;
    else el.setAttribute(k, v === true ? '' : v);
  }
  for (const k of kids.flat(Infinity)) if (k !== null && k !== undefined && k !== false) el.append(k);
  return el;
}

// Line icons (lucide shapes), drawn in the text color.
const ICONS = {
  chevron: '<path d="m9 18 6-6-6-6"/>',
  pencil: '<path d="M21.17 6.81a1 1 0 0 0-3.99-3.99L3.84 16.17a2 2 0 0 0-.5.83l-1.32 4.35a.5.5 0 0 0 .62.62l4.35-1.32a2 2 0 0 0 .83-.5z"/><path d="m15 5 4 4"/>',
  star: '<path d="M12 2.5l2.94 5.96 6.58.96-4.76 4.64 1.12 6.55L12 17.52l-5.88 3.09 1.12-6.55L2.48 9.42l6.58-.96z"/>',
  x: '<path d="M18 6 6 18"/><path d="m6 6 12 12"/>',
};
function icon(name) {
  const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  s.setAttribute('viewBox', '0 0 24 24'); s.setAttribute('class', 'icon'); s.setAttribute('aria-hidden', 'true');
  s.innerHTML = ICONS[name];
  return s;
}

function daysUntil(d) {
  return Math.round((new Date(d).setHours(0, 0, 0, 0) - new Date().setHours(0, 0, 0, 0)) / 864e5);
}

function shortDate(d) {
  return new Date(d).toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' });
}

// keepScroll: for a change within the tab, so logging a set doesn't throw you back to the top.
let shownDay = null;
function render({ keepScroll = false } = {}) {
  const y = window.scrollY;
  shownDay = localDay(new Date());
  for (const b of document.querySelectorAll('#tabs button')) b.classList.toggle('on', b.dataset.tab === tab);
  if (tab === 'progress' && !(historyMissing() && nothingLogged())) bodyView(); else body?.view?.pause();
  view.replaceChildren(...{ next: renderNext, progress: renderProgress, settings: renderSettings }[tab]());
  window.scrollTo(0, keepScroll ? y : 0);
  updateReminders();
}

document.getElementById('tabs').addEventListener('click', (e) => {
  const t = e.target.closest('button')?.dataset.tab;
  if (t) { tab = t; lastSaved = {}; render(); }
});

// ---------- Next ----------

function relDay(d) {
  const diff = daysUntil(d);
  if (diff === 0) return 'Today';
  if (diff === 1) return 'Tomorrow';
  return `${shortDate(d)} (in ${diff} days)`;
}

function renderNext() {
  const settings = store.loadSettings();
  if (cloud && !settings.myGyms?.length) return [h('h1', {}, 'Where do you train?'), h('p', { class: 'note' }, 'The app only suggests what you can do there. You can add more places later, in Settings.'), gymCard(h, { onSave: saveGym })];
  const events = store.loadEvents();
  const place = settings.place;
  const seg = h('div', { class: 'seg' },
    Object.entries(placeNames()).map(([id, label]) =>
      h('button', { class: id === place ? 'on' : '', onclick: () => {
        const s = store.loadSettings(); s.place = id; s.placePickedAt = new Date().toISOString(); store.saveSettings(s);
        render({ keepScroll: true });
      } }, label)));
  const plan = planSchedule({ tests: testsOn(settings), events, settings, now: new Date(), place, workouts: store.loadWorkouts() });
  const [today, ...ahead] = plan;
  if (historyMissing() && nothingLogged()) return [h('h1', {}, "Today's tests"), historyCard()];
  const out = [];

  // What to train toward: the next exhausting test.
  const nextMax = plan.flatMap((d) => d.tests.map((p) => ({ ...p, date: d.date }))).find((p) => p.test.effort === 'max' && p.status !== 'done');
  if (nextMax) {
    const days = daysUntil(nextMax.date);
    out.push(h('section', { class: 'focus' },
      h('div', { class: 'focus-text' },
        h('div', { class: 'eyebrow' }, days === 0 ? 'Next all-out test' : `Next all-out test · ${shortDate(nextMax.date)}`),
        h('div', { class: 'focus-name' }, nextMax.test.name),
        h('div', { class: 'advice' }, days === 0 ? 'Do it last, after the other tests' : 'Come in rested, no hard training the 2 days before')),
      days === 0
        ? h('div', { class: 'count today' }, h('span', { class: 'fig' }, 'Today'))
        : h('div', { class: 'count' }, h('span', { class: 'fig' }, String(days)), h('span', { class: 'unit' }, days === 1 ? 'day' : 'days'))));
  }

  if (backup.length) out.unshift(restoreCard());
  if (historyMissing()) out.unshift(historyCard());
  if (updateReady) out.unshift(h('div', { class: 'links extra' }, h('span', { class: 'note' }, 'A new version is ready'), h('button', { onclick: useUpdate }, 'Use it now')));
  const said = pickToday_(settings);
  if (said && said.verdict !== 'train') out.push(h('p', { class: 'note weak', role: 'status' }, said.verdict === 'rest' ? `Claude says rest today. The reason is under ${movesTitle(settings)}.` : `Claude says keep it easy today. The reason is under ${movesTitle(settings)}.`));
  out.push(h('h1', {}, settings.noTests ? 'Today' : "Today's tests"), !cloud || settings.myGyms.length > 1 ? seg : '', ...arrivalNote(settings));
  const inPlan = new Set(today.tests.map((p) => p.test.id));
  const here = today.tests.filter((p) => p.status === 'done' || placesFor(p.test, settings).includes(place));
  const elsewhere = [...today.tests.filter((p) => !here.includes(p)), ...today.elsewhere];
  if (today.returning && here.some((p) => p.status !== 'done')) out.push(h('p', { class: 'note' }, 'First day back in a while, so nothing all-out today.'));
  if (!here.length && elsewhere.length) out.push(h('p', { class: 'empty' }, `Nothing due at ${placeText(place)} today.`));
  if (!settings.noTests && !today.tests.length && !elsewhere.length) {
    const next = ahead.length ? `Next tests ${relDay(ahead[0].date).replace('Tomorrow', 'tomorrow')}.` : '';
    out.push(h('p', { class: 'empty' }, today.isTestDay ? 'Nothing left today.' : 'Rest day.', ' ', next));
    if (!today.isTestDay) out.push(h('button', { class: 'secondary', onclick: () => {
      const s = store.loadSettings(); s.testToday = localDay(new Date()); store.saveSettings(s);
      render({ keepScroll: true });
    } }, 'Test today instead'));
  }
  for (const p of here) out.push(testCard(p, today, place, settings, events, inPlan));
  if (elsewhere.length) {
    out.push(h('p', { class: 'note' }, `Due elsewhere: ${elsewhere.map((p) => p.test.name).join(', ')}.`));
  }
  const skipped = Object.entries(settings.skips ?? {}).filter(([id, d]) => d === localDay(new Date()) && testById(id)).map(([id]) => id);
  if (!settings.noTests) out.push(h('div', { class: 'links extra' },
    testPicker('Do another test', TESTS.filter((t) => !inPlan.has(t.id) && placesFor(t, settings).includes(place)), events, (id) => pickToday(id, null)),
    skipped.length ? h('button', { onclick: () => {
      const s = store.loadSettings(); for (const id of skipped) delete s.skips[id]; store.saveSettings(s);
      render({ keepScroll: true });
    } }, `Bring back ${skipped.length === 1 ? testById(skipped[0]).name : `${skipped.length} skipped`}`) : null));
  const restFor = nextMax && nextMax.status !== 'done' ? daysUntil(nextMax.date) : null;
  out.push(...movesSection(place, settings, today, ahead), ...workoutSection(place), ...enduranceSection(place, settings, events, here, restFor));
  if (settings.noTests) out.push(h('h2', {}, 'Coming up'), dayStrip(settings), h('p', { class: 'note' }, 'Tap a day you can’t lift, and the plan moves around it'));
  else if (ahead.length) {
    out.push(h('h2', {}, 'Coming up'), dayStrip(settings), h('div', { class: 'list' }, h('ul', { class: 'plan' }, ahead.slice(0, 8).map((d) => {
      const n = daysUntil(d.date);
      return h('li', {},
        h('div', { class: 'when' }, h('b', {}, shortDate(d.date)), h('span', {}, n === 1 ? 'Tomorrow' : `In ${n} days`), h('span', {}, whereFor(d.tests, settings))),
        h('div', { class: 'what' }, d.tests.map((p) => h('div', {}, p.test.name, p.test.effort === 'max' ? h('span', { class: 'tag' }, 'all-out') : null))));
    }))),
      h('p', { class: 'note' }, 'Tap a day you can’t lift, and the plan moves around it. It also moves as you log, skip or miss days'));
  }
  return out;
}

// The next 7 days: a tap goes from anything, to cardio only, to off, and the plan moves around it.
function dayStrip(settings) {
  const names = { lift: 'Lift', cardio: 'Cardio', off: 'Off' }, today = localDay(new Date());
  return h('div', { class: 'days', role: 'group', 'aria-label': 'What you can do on each day' }, Array.from({ length: 7 }, (_, i) => addDays(today, i + 1)).map((d) => {
    const plan = planOf(settings, d), noon = new Date(`${d}T12:00:00`);
    return h('button', { class: plan, 'aria-label': `${shortDate(noon)}: ${names[plan]}. Tap to change`, onclick: () => {
      const s = store.loadSettings();
      s.days = { ...mergeDays(s.days), [d]: { plan: PLANS[(PLANS.indexOf(plan) + 1) % PLANS.length], at: new Date().toISOString() } };
      store.saveSettings(s);
      syncNow();
      render({ keepScroll: true });
    } }, noon.toLocaleDateString(undefined, { weekday: 'short' }), h('small', {}, names[plan]));
  }));
}

// The web version can't see the iPhone app's results, and without them every muscle looks unworked and every pick is wrong.
const historyMissing = () => !cloud && !hasNative() && !store.historySettled();
const nothingLogged = () => !store.loadEvents().length && !store.loadWorkouts().length;
function historyCard() {
  const msg = h('p', { class: 'note', role: 'status' });
  return h('section', { class: 'card' },
    h('div', { class: 'test-name' }, 'Your history isn’t here yet'),
    h('p', { class: 'rx-why' }, 'This web version doesn’t have the results from the Progress app, so it can’t tell what you should do today.'),
    h('p', { class: 'rx-why' }, 'In the Progress app, open Settings, tap Export and choose Save to Files. Then import that file here.'),
    h('label', { class: 'secondary', role: 'button' }, 'Import my history',
      h('input', { type: 'file', accept: 'application/json,.json', style: 'display:none', onchange: async (e) => {
        try {
          const { events, settings } = JSON.parse(await e.target.files[0].text());
          const added = store.takeIn(events);
          if (nothingLogged()) { msg.textContent = 'That file has no results in it. Export again from the Progress app.'; return; }
          store.adoptSettings(settings, { replace: true });
          store.settleHistory();
          render();
          view.prepend(h('p', { class: 'note', role: 'status' }, `Imported ${added} result${added === 1 ? '' : 's'}.`));
        } catch { msg.textContent = 'That file is not an export from this app.'; }
      } })), msg,
    h('div', { class: 'links' }, h('span'), h('button', { onclick: () => { store.settleHistory(); render(); } }, 'Start without it')));
}

// When the Mac has results this phone doesn't (a reinstall, a new phone), offers them back. Asks rather than just doing it, because
// test runs on the Mac write to the same store.
let backup = [];
async function checkBackup() {
  if (!window.EP_SYNC_URL) return;
  backup = store.missingHere(await store.fetchBackup(window.EP_SYNC_URL));
  if (backup.length && tab === 'next' && !document.activeElement?.matches('input, select')) render({ keepScroll: true });
}

function restoreCard() {
  const last = backup.reduce((a, b) => (a.at > b.at ? a : b));
  return h('section', { class: 'card' },
    h('div', { class: 'test-name' }, 'Bring back your results?'),
    h('p', { class: 'rx-why' }, `The Mac has ${backup.length} result${backup.length === 1 ? '' : 's'} this phone doesn't, the latest on ${shortDate(last.at)}.`),
    h('button', { class: 'primary', onclick: () => {
      store.takeIn(backup);
      backup = [];
      render();
      syncNow();
    } }, 'Bring them back'),
    h('div', { class: 'links' }, h('span'), h('button', { onclick: () => {
      store.ignoreBackup(backup);
      backup = [];
      render({ keepScroll: true });
    } }, 'Leave them')));
}

// Says why the place changed by itself, for as long as that arrival counts.
function arrivalNote({ place, arrivedAt, placePickedAt }) {
  if (!arrivedAt || Date.now() - Date.parse(arrivedAt) > ARRIVAL_HOURS * 3600e3) return [];
  if (placePickedAt && Date.parse(placePickedAt) >= Date.parse(arrivedAt)) return [];
  const time = new Date(arrivedAt).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });
  return [h('p', { class: 'note' }, `Set to ${placeNames()[place]} from your drive, ${time}`)];
}

const placeText = (id) => (id === 'home' ? 'home' : placeNames()[id]);

// Where a planned day can be done: the places that have every test.
function whereFor(picks, settings) {
  const names = placeNames(), all = Object.keys(names).filter((id) => picks.every((p) => placesFor(p.test, settings).includes(id)));
  if (!all.length) return 'More than one place';
  return all.length === Object.keys(names).length ? 'Anywhere' : all.map((id) => names[id]).join(' or ');
}

// Saves a workout-type event and redraws, or says on the button that there's no room.
function logWorkout(button, fields, place) {
  try { store.addWorkout(workoutEvent({ ...fields, place, at: new Date() })); } catch { button.textContent = NO_ROOM; return false; }
  syncNow();
  haptic('success');
  render({ keepScroll: true });
  return true;
}

const movesTitle = (settings) => (settings.noTests ? 'Exercises' : 'Practice moves');

// Practice moves: on test days the app picks up to two; on any day you can add another. Logged, never scored.
let moveAdded = { day: '', ids: [] };
function movesSection(place, settings, today, ahead) {
  const day = localDay(new Date()), workouts = store.loadWorkouts();
  if (moveAdded.day !== day) moveAdded = { day, ids: [] };
  const doneToday = (m) => workouts.filter((w) => w.kinds.includes(m.id) && localDay(w.at) === day);
  // A whole workout when he asks for one, on any day. Kept in the settings, so a reload at the gym doesn't lose it.
  const full = settings.recommendDay === day, events = store.loadEvents();
  const before = liftingDays(events, workouts).filter((d) => d >= weekOf(day) && d < day).length, left = daysLeft(settings), weak = weakDay(events, workouts);
  // Muscles tomorrow's tests need fresh.
  const soon = soonFor(ahead.filter((d) => daysUntil(d.date) === 1).flatMap((d) => d.tests).map((p) => p.test));
  const heavySoon = ahead.some((d) => daysUntil(d.date) <= 2 && d.tests.some((p) => p.test.id === HEAVY_TEST));
  const week = lastWeek(events, workouts);
  const why = (m) => reasonFor(targets(mainMuscles(m), week).map((t) => ({ name: t.name, days: t.sets })), { starred: starred(settings, m.id) });
  const planned = full || today.isTestDay ? movesFor({ moves: MOVES, workouts, events, settings, place, tests: today.tests.map((p) => p.test), soon, heavySoon, count: (full ? FULL_SESSION : MOVES_PER_DAY) + extraFor(before, left) }) : [];
  const light = full || today.isTestDay ? lightFor({ moves: MOVES, workouts, events, settings, place, tests: today.tests.map((p) => p.test), picks: planned, soon, between: full ? 2 : 1 }) : [];
  // Today's own work can tap a muscle out too, and then its suggestion goes. One he adds himself stays, with a warning.
  const fromToday = (list) => list.filter((e) => localDay(e.at) === day);
  const strain = muscleStrain(store.loadEvents(), workouts), sinceMorning = muscleStrain(fromToday(store.loadEvents()), fromToday(workouts));
  const fresh = (m) => !mainMuscles(m).some((g) => strainOf(strain, g).state === 'tired' || strainOf(sinceMorning, g).tired > 0);
  // Claude's list for today, when there is one, takes the place of the app's own.
  const pick = pickToday_(settings), theirs = (pick?.moves ?? []).map((x) => MOVES.find((m) => m.id === x.id));
  const show = pick ? [...theirs, ...MOVES.filter((m) => !theirs.includes(m) && (moveAdded.ids.includes(m.id) || doneToday(m).length))] : MOVES.filter((m) => ((planned.includes(m) || light.includes(m)) && fresh(m)) || moveAdded.ids.includes(m.id) || doneToday(m).length);
  const others = MOVES.filter((m) => !show.includes(m) && placesFor(m, settings).includes(place));
  if (!show.length && !others.length) return [];
  // The app's own list shows at once, and Claude's takes its place when the Mac answers.
  const askClaude = async () => {
    asking = { day, state: 'asking' };
    const s = store.loadSettings(); s.recommendDay = day; store.saveSettings(s);
    const own = { moves: MOVES, workouts, events, settings: s, place, tests: today.tests.map((p) => p.test), soon };
    const picks = movesFor({ ...own, heavySoon, count: FULL_SESSION + extraFor(before, left) });
    render({ keepScroll: true });
    const body = question({ events, workouts, settings: s, place, plan: [today, ...ahead], tests: TESTS, own: [...picks, ...lightFor({ ...own, picks, between: 2 })], soon, heavySoon,
      strength: strengthNow(events)?.score, endurance: scoreNow(events)?.score, lifted: liftingDays(events, workouts).filter((d) => d >= weekOf(day)) });
    const answer = cloud ? await askCloud(body) : { pick: await ask(window.EP_SYNC_URL, body) }, got = answer.pick;
    asking = got ? null : { day, state: 'failed', why: answer.error };
    if (got) store.savePicks([got]);
    if (tab !== 'next') return;
    // Not while he's typing in a card: it shows at the next redraw.
    if (document.activeElement?.matches('input, select')) document.activeElement.addEventListener('blur', () => setTimeout(() => tab === 'next' && !document.activeElement?.matches('input, select') && render({ keepScroll: true }), 300), { once: true });
    else render({ keepScroll: true });
  };
  const mac = cloud || Boolean(window.EP_SYNC_URL), wait = asking?.day === day ? asking.state : null;
  const recommend = wait === 'asking' || (pick && !wait) || (full && !mac) ? '' : h('button', { class: 'secondary recommend', onclick: mac ? askClaude : () => {
    const s = store.loadSettings(); s.recommendDay = day; store.saveSettings(s);
    render({ keepScroll: true });
  } }, wait === 'failed' ? 'Ask Claude again' : full ? 'Ask Claude for today’s list' : cloud ? 'Ask Claude what to do today' : today.isTestDay ? 'Recommend a longer list' : 'Recommend exercises for today');
  const waiting = wait === 'asking' ? h('p', { class: 'note asking', role: 'status' }, pick ? 'Claude is looking at your history again. This can take a minute.' : 'Claude is looking at your history. This can take a minute, and here is the app’s own list meanwhile.')
    : wait === 'failed' && cloud ? h('p', { class: 'note asking', role: 'status' }, `${asking.why} ${pick ? 'This is the earlier list.' : 'This is the app’s own list.'}`)
    : wait === 'failed' ? h('p', { class: 'note asking', role: 'status' }, pick ? 'No new answer from Claude on the Mac, so this is the earlier list.' : 'No answer from Claude on the Mac (is Tailscale on?), so this is the app’s own list.') : '';
  return [h('h2', {}, movesTitle(settings)), waiting, pick ? pickCard(pick, mac && !wait ? askClaude : null) : h('p', { class: 'note' }, planned.length ? weekLine(before, left) : 'The app suggests a weight, and you can change it.'),
    weak ? h('p', { class: 'note weak', role: 'status' }, weakLine(weak), today.tests.some((p) => p.test.effort === 'max' && p.status !== 'done') ? ' Leave the all-out test for another day.' : '') : '',
    ...show.map((m) => moveCard(m, place, workouts, doneToday(m), null, { set: pick?.moves.find((x) => x.id === m.id), why: pick ? '' : planned.includes(m) || (m.between && light.includes(m)) ? why(m) : '', weak })),
    recommend, others.length ? exerciseList(others, settings) : ''];
}

// Claude's pick for today (src/picks.js), unless he went back to the app's own list.
const pickToday_ = (settings) => { const p = latestPick(store.loadPicks(), localDay(new Date())); return p && settings.pickOff !== p.id ? p : null; };
// Waiting for Claude on the Mac, or it didn't answer: { day, state: 'asking' | 'failed' }.
let asking = null;
function pickCard(pick, again) {
  const time = new Date(pick.at).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });
  return h('section', { class: 'card pick-card' },
    h('div', { class: 'test-name' }, { train: 'Claude’s list for today', easy: 'Keep it easy today', rest: 'Rest today' }[pick.verdict]),
    h('p', { class: 'rx-why' }, pick.say), pick.skip ? h('p', { class: 'rx-why' }, h('b', {}, 'Skip: '), pick.skip) : '',
    h('p', { class: 'note' }, `Picked at ${time}`),
    h('div', { class: 'links' }, again ? h('button', { onclick: again }, 'Ask again') : h('span'), h('button', { onclick: () => {
      const s = store.loadSettings(); s.pickOff = pick.id; store.saveSettings(s);
      render({ keepScroll: true });
    } }, 'Use the app’s own list')));
}

// Every other exercise for this place: search, stars, and groups that open on a tap. Kept between redraws, so adding one or
// logging a set doesn't close what he had open.
const listState = { q: '', stars: false, open: new Set() };
const plain = (t) => t.toLowerCase().replace(/[’']/g, '').replace(/[^a-z0-9]+/g, ' ').trim();
function exerciseList(moves, settings) {
  const rows = moves.map((m) => ({ m, area: areaOf(m), text: plain([m.name, m.aka ?? '', areaOf(m), ...mainMuscles(m).map((g) => GROUPS[g])].join(' ')), el: h('li', {},
    h('button', { class: 'pick', onclick: () => {
      moveAdded.ids.push(m.id);
      render({ keepScroll: true });
      document.getElementById(`move-${m.id}`)?.scrollIntoView({ block: 'center' });
    } }, m.name), starButton(m, settings, () => filter())) }));
  const groups = AREAS.map(([name]) => {
    const mine = rows.filter((r) => r.area === name).sort((a, b) => a.m.name.localeCompare(b.m.name)), count = h('small', {});
    const el = h('details', { class: 'how group-of' }, h('summary', { onclick: () => {
      // While searching, groups open by themselves; that isn't his choice to remember.
      if (!listState.q && !listState.stars) listState.open[el.open ? 'delete' : 'add'](name);
    } }, icon('chevron'), h('span', {}, name), count), h('ul', {}, mine.map((r) => r.el)));
    return { name, mine, count, el };
  }).filter((g) => g.mine.length);
  const none = h('p', { class: 'note', role: 'status' });
  const search = h('input', { type: 'search', placeholder: `Search ${moves.length} exercises`, 'aria-label': 'Search exercises', autocomplete: 'off', value: listState.q, oninput: (e) => { listState.q = e.target.value; filter(); } });
  const only = h('button', { type: 'button', class: 'chip only-stars', onclick: () => { listState.stars = !listState.stars; filter(); } }, icon('star'), 'Favorites');
  function filter() {
    const words = plain(listState.q).split(' ').filter(Boolean), now = store.loadSettings();
    let found = 0;
    for (const g of groups) {
      let n = 0;
      for (const r of g.mine) {
        const on = words.every((w) => r.text.includes(w)) && (!listState.stars || starred(now, r.m.id));
        r.el.hidden = !on; n += on;
      }
      g.el.hidden = !n; g.count.textContent = String(n); found += n;
      g.el.open = Boolean(words.length || listState.stars) || listState.open.has(g.name);
    }
    only.setAttribute('aria-pressed', String(listState.stars));
    none.textContent = found ? '' : listState.stars && !words.length ? 'No favorites here yet. Tap a star next to an exercise, and the app will pick it more often.' : 'Nothing by that name. You can still log it under “Log a lift with weights” below.';
  }
  filter();
  return h('div', { class: 'all-moves' }, h('h3', {}, 'All exercises'), h('div', { class: 'find' }, search, only), none, ...groups.map((g) => g.el));
}

function starButton(m, settings, after) {
  const b = h('button', { type: 'button', class: 'star', onclick: () => {
    const on = b.getAttribute('aria-pressed') !== 'true';
    store.setStar(m.id, on);
    b.setAttribute('aria-pressed', String(on));
    haptic('success');
    after?.();
  }, 'aria-label': `Favorite: ${m.name}` }, icon('star'));
  b.setAttribute('aria-pressed', String(starred(settings, m.id)));
  return b;
}

// The groups in the list. A move goes by its first main muscle; carries and whole-body ones by what they are.
const WHOLE_BODY = 'Carries and whole body';
const AREAS = [['Abs and obliques', ['abs', 'obliques']], ['Chest', ['chestUpper', 'chestLower']], ['Back', ['lats', 'upperBack', 'trapsUpper', 'trapsLower']], ['Shoulders', ['frontDelts', 'sideDelts', 'rearDelts', 'rotatorCuff', 'serratus']],
  ['Biceps and forearms', ['bicepsLong', 'bicepsShort', 'forearms']], ['Triceps', ['tricepsLong', 'tricepsLateral']], ['Quads', ['quads']],
  ['Glutes, hamstrings and lower back', ['glutes', 'hamstrings', 'lowerBack']], ['Hips and inner thighs', ['hipFlexors', 'abductors', 'adductors']], ['Calves and shins', ['gastrocnemius', 'soleus', 'shins']], ['Neck', ['neckFront', 'neckBack']], [WHOLE_BODY, []]];
const areaOf = (m) => (['carry', 'wholebody'].includes(m.system) ? WHOLE_BODY : AREAS.find(([, muscles]) => muscles.includes(mainMuscles(m)[0]))?.[0]);

// The position and bench angle to use, always in view: the same lift from another angle is another lift.
const stanceLine = (x) => (x.stance ? h('div', { class: 'stance' }, x.stance) : '');

// Which muscle or head a move is for and how much work that has had, then the setup and what sets it apart from the other ways.
function setupLines(move, workouts) {
  if (!move.stance) return '';
  const events = store.loadEvents(), main = targets(mainMuscles(move), muscleSets(events, workouts), muscleStrain(events, workouts));
  return h('div', { class: 'setup' },
    main.map((t) => { const n = Math.round(t.sets * 10) / 10; return h('div', { class: `for ${t.state}` }, `For: ${t.name}`, h('small', {}, `${{ cold: 'cold', ready: 'ready', easing: 'recovering', tired: 'tapped out' }[t.state]} · ${n} set${n === 1 ? '' : 's'} in 7 days`)); }),
    main.some((t) => t.state === 'tired') ? h('div', { class: 'apart' }, 'It has had enough for now, so leave this for another day.') : '',
    h('div', { class: 'stance' }, h('b', {}, 'Set up: '), move.stance),
    move.apart ? h('div', { class: 'apart' }, move.apart) : '');
}

// A move or a free lift: the suggestion, already filled in, and what he really did. logged: today's, for a done card.
function moveCard(move, place, workouts, logged, onClose = null, { why = '', weak = null, set = null } = {}) {
  const card = h('section', { class: 'card workout', id: `move-${move.id}` }, h('div', { class: 'test-name' }, move.name, move.lift ? '' : starButton(move, store.loadSettings())));
  if (logged.length) { card.append(h('div', { class: 'status done' }, 'Done today'), h('ul', {}, logged.map(workoutLine))); return card; }
  if (why) card.append(h('div', { class: 'rx-why because' }, why));
  card.append(setupLines(move, workouts));
  const last = lastHere(move, workouts, place), elsewhere = last ? null : lastOf(move, workouts), day = localDay(new Date()), key = `move|${move.id}`, own = suggest(move, last), try_ = set ? { sets: set.sets, reps: set.reps, weight: set.weight ?? 0, why: set.note } : own;
  const usual = try_?.sets ?? move.sets, trim = set ? null : trimSets(move, usual, store.loadEvents()) ?? (weak && usual > 2 ? { sets: usual - 1, usual, why: `${usual - 1} sets instead of ${usual}, since today is a weaker day` } : null), sets = trim?.sets ?? usual;
  const f = { sets, reps: try_?.reps ?? move.range[0], weight: try_?.weight || (move.bodyweight ? try_?.weight : '') || '', rir: null, ...store.loadDraft(key, day) };
  const form = h('form', { autocomplete: 'off' }, h('div', { class: 'row' },
    numberInput('sets', 'Sets', { value: String(f.sets), inputmode: 'numeric', step: '1' }),
    numberInput('reps', move.hold ? 'Seconds each' : 'Reps each', { value: String(f.reps), inputmode: 'numeric', step: '1' }),
    numberInput('weight', move.bodyweight ? 'Added lb, if any' : move.perHand ? 'Each hand (lb)' : move.bar ? 'With the bar (lb)' : 'Weight (lb)', { value: String(f.weight) })),
  move.hold ? repsLeft(f.rir, 'Seconds you had left on the last one', ['None', '5', '10', '15', '20+']) : repsLeft(f.rir, 'Reps you had left on the last set'));
  const btn = h('button', { class: 'primary', type: 'submit' }, 'Log it');
  form.append(btn);
  const values = () => Object.fromEntries(new FormData(form));
  const refresh = () => { btn.disabled = !liftDetails(values(), move); };
  form.addEventListener('input', () => { store.saveDraft(key, day, values()); refresh(); });
  form.addEventListener('submit', (e) => {
    e.preventDefault();
    const details = liftDetails(values(), move);
    if (!details) return;
    if (trim && details.sets === trim.sets) details.usual_sets = trim.usual; // so next time starts from the usual sets
    const open = liftOpen;
    if (move.lift) liftOpen = null; // before the redraw that saving does
    if (logWorkout(btn, { kinds: [move.kind ?? move.id], details: { ...(move.lift ? { lift: move.lift } : {}), ...details } }, place)) store.saveDraft(key, day, null);
    else liftOpen = open;
  });
  refresh();
  card.append(try_ ? h('div', { class: 'rx' },
    h('div', { class: 'rx-load' }, h('span', { class: 'fig' }, `${sets} × ${try_.reps}${move.hold ? ' s' : ''}`), ...(try_.weight ? [h('small', {}, 'at'), h('span', { class: 'fig' }, String(try_.weight)), h('small', {}, move.perHand ? 'lb each hand' : 'lb')] : [h('small', {}, move.bodyweight ? 'body weight' : 'start light')])),
    set?.between && !move.between ? h('div', { class: 'rx-why' }, 'Between sets of something else') : '',
    try_.why ? h('div', { class: 'rx-why' }, set ? try_.why : `${try_.why}. Change anything you like.`) : '',
    last ? h('div', { class: 'rx-why' }, `Last time ${detailOf(last)}, ${shortDate(last.at)}`) : '') : '',
  trim ? h('div', { class: 'rx-why' }, `${trim.why}.`) : '',
  h('div', { class: 'target' }, move.aim),
  move.weightOn && !try_?.weight ? h('div', { class: 'rx-why' }, `To add weight later: ${move.weightOn}.`) : '',
  last || (try_ && !elsewhere) ? '' : h('div', { class: 'rx-why' }, elsewhere
    ? `First time at ${placeNames()[place]}, where the same number can feel different. At ${placeNames()[elsewhere.place] ?? 'another gym'} you did ${detailOf(elsewhere)}. Start lighter.`
    : move.bodyweight ? 'First time, so do less than you think you can. After this the app suggests how much.' : 'First time, so start lighter than you think. After this the app suggests a weight.'),
  move.how ? h('details', { class: 'how' }, h('summary', {}, icon('chevron'), 'How to do it'), h('p', {}, move.how), h('p', {}, 'Did it another way, seated instead of standing or at another bench angle? Log it under “Log a lift with weights”, so each keeps its own numbers.')) : '', form,
  onClose ? h('div', { class: 'links' }, h('span'), h('button', { onclick: onClose }, 'Cancel')) : '');
  return card;
}

// What the form's fields say was done, or null while they don't add up.
function liftDetails(v, { bodyweight = false, hold = false } = {}) {
  const sets = Number(v.sets), reps = Number(v.reps), weight = Number(v.weight);
  const whole = (n, max) => Number.isInteger(n) && n >= 1 && n <= max;
  return whole(sets, 20) && whole(reps, hold ? 600 : 100) && (weight > 0 || (bodyweight && weight === 0)) && weight <= 2000 && v.rir
    ? { sets, ...(hold ? { seconds: reps } : { reps }), ...(weight ? { weight_lb: weight } : {}), ...(hold ? { seconds_in_reserve: Number(v.rir) * 5 } : { reps_in_reserve: Number(v.rir) }) } : null;
}

// Free lifts: pick one done before, or name a new one. liftOpen: the lift whose card is up, 'new' while naming, or null.
let liftOpen = null;
function liftSection(place, workouts) {
  const open = (lift) => { liftOpen = lift; render({ keepScroll: true }); };
  if (liftOpen === 'new') {
    const name = h('input', { type: 'text', maxlength: '60', placeholder: 'e.g. Standing shoulder press' });
    const kind = h('select', {}, KINDS.filter((k) => ['legs', 'push', 'pull', 'core', 'other'].includes(k.id)).map((k) => h('option', { value: k.id }, k.label)));
    const next = h('button', { class: 'primary', type: 'submit', disabled: true }, 'Next');
    name.addEventListener('input', () => { next.disabled = !name.value.trim(); });
    return [h('form', { class: 'card workout', autocomplete: 'off', onsubmit: (e) => {
      e.preventDefault();
      const typed = name.value.trim();
      // A name already on file opens that lift, so its history stays in one place.
      if (typed) open(liftsUsed(workouts).find((m) => m.lift.toLowerCase() === typed.toLowerCase()) ?? freeLift(typed, kind.value));
    } }, h('div', { class: 'row' }, h('label', { class: 'f' }, 'Name this lift', name), h('label', { class: 'f' }, 'Works', kind)), next,
    h('div', { class: 'links' }, h('span'), h('button', { type: 'button', onclick: () => open(null) }, 'Cancel')))];
  }
  if (liftOpen) return [moveCard(liftOpen, place, workouts, [], () => open(null))];
  const used = liftsUsed(workouts);
  return [h('div', { class: 'links extra' }, h('select', { class: 'quiet', 'aria-label': 'Log a lift with weights', onchange: (e) => {
    if (e.target.value) open(e.target.value === 'new' ? 'new' : used[Number(e.target.value)]);
  } }, h('option', { value: '' }, 'Log a lift with weights'), used.map((m, i) => h('option', { value: i }, m.name)), h('option', { value: 'new' }, 'A new lift')))];
}

// "3 × 10 at 30 lb each hand", "6 of 6 rounds, 1 min hard and 1 min easy", or '' for a free workout.
function detailOf(w) {
  if (w.sets) return `${w.sets} × ${w.seconds ? `${w.seconds} s` : w.reps}${w.weight_lb ? ` at ${w.weight_lb} lb` : ''}${MOVES.find((m) => w.kinds.includes(m.id))?.perHand && w.weight_lb ? ' each hand' : ''}${w.seconds_in_reserve === undefined ? '' : `, ${w.seconds_in_reserve >= 20 ? '20+' : w.seconds_in_reserve || 'no'} s left`}${w.reps_in_reserve === undefined ? '' : `, ${w.reps_in_reserve >= 4 ? '4+' : w.reps_in_reserve || 'none'} left`}`;
  const t = (s) => (s % 60 ? `${s} s` : `${s / 60} min`);
  if (isIntervals(w) && w.rounds) return `${w.rounds} of ${w.planned} rounds, ${t(w.work_s)} hard and ${t(w.easy_s)} easy`;
  return '';
}

// Intervals to finish on, and the endurance score. A long stamina test is that day's endurance, so intervals wait.
// restDays: days until the next all-out test, or null.
let machineNow = null, intervalsAnyway = '';
function enduranceSection(place, settings, events, here, restDays) {
  const day = localDay(new Date()), workouts = store.loadWorkouts();
  const usable = MACHINES.filter((m) => placesFor(m, settings).includes(place));
  if (!usable.length) return [];
  const machine = usable.find((m) => m.id === (machineNow ?? settings.machine)) ?? usable[0];
  const format = formatFor(workouts, machine.id);
  const logged = workouts.filter((w) => isIntervals(w) && localDay(w.at) === day);
  const stamina = here.find((p) => isLong(p.test));
  const score = scoreRow(scoreNow(events));
  const card = h('section', { class: 'card workout' });
  const out = [h('h2', {}, h('span', { class: 'dot stamina' }), 'Finish with endurance'), card];
  if (logged.length) {
    card.append(h('div', { class: 'test-name' }, 'Intervals'), h('div', { class: 'status done' }, 'Done today'), h('ul', {}, logged.map(workoutLine)), score);
    return out;
  }
  if (stamina && intervalsAnyway !== day) {
    card.append(h('div', { class: 'target' }, `${stamina.test.name} ${stamina.status === 'done' ? 'was' : 'is'} today's endurance, so no intervals needed.`), score,
      h('div', { class: 'links' }, h('span'), h('button', { onclick: () => { intervalsAnyway = day; render({ keepScroll: true }); } }, 'Do intervals anyway')));
    return out;
  }
  const save = (button, rounds) => logWorkout(button, { kinds: ['intervals', machine.id], details: { rounds, planned: format.rounds, work_s: format.work, easy_s: format.easy } }, place);
  const allOutToday = here.some((p) => p.test.effort === 'max'), soon = restDays !== null && restDays > 0 && restDays <= 2;
  const start = h('button', { class: 'primary', onclick: () => runIntervals({ name: machine.label, format, onDone: (rounds) => { if (rounds) save(start, rounds); } }) }, 'Start intervals');
  card.append(h('div', { class: 'test-name' }, describe(format)),
    h('div', { class: 'status' }, `About ${minutesOf(format)} minutes, after your lifting`),
    h('div', { class: 'rx-why' }, allOutToday || soon
      ? `All-out test ${allOutToday ? 'today' : restDays === 1 ? 'tomorrow' : 'in 2 days'}, so take it easier: the hard parts at 5 or 6 out of 10.`
      : 'Hard means 7 or 8 out of 10: you can say a few words, and your last round matches your first. Warm up easy for 3 minutes.'),
    usable.length > 1 ? h('label', { class: 'f machine-pick' }, 'Machine', h('select', { onchange: (e) => {
      machineNow = e.target.value;
      const s = store.loadSettings(); s.machine = machineNow; store.saveSettings(s);
      render({ keepScroll: true });
    } }, usable.map((m) => h('option', { value: m.id, selected: m === machine }, m.label)))) : null,
    start, h('div', { class: 'links' }, h('span'), h('button', { onclick: (e) => save(e.currentTarget, format.rounds) }, 'Log without the timer')), score);
  return out;
}

// The endurance score, this week's sessions and what happens next. c: from consistency(), null before the first session.
function scoreRow(c) {
  const day = (d) => shortDate(`${d}T12:00:00`);
  const next = !c ? `Each one adds ${CLIMB}. Rest days never count against you.` : {
    good: `Each session adds ${CLIMB}`,
    grace: `You're due. Train by ${c.until && day(c.until)} and nothing is lost.`,
    dropping: `Losing ${DROP} a day until you train`,
    paused: `Paused until ${c.until && day(c.until)}`,
  }[c.state];
  return h('div', { class: 'score' },
    h('div', { class: 'fig' }, c ? String(c.score) : '0', h('small', {}, ' / 100')),
    h('div', {}, h('b', {}, 'Consistency'), h('small', {}, c ? `${c.done} of ${c.goal} session${c.goal === 1 ? '' : 's'} this week` : 'Starts with your first session'),
      h('small', { class: c?.state === 'grace' || c?.state === 'dropping' ? 'warn' : '' }, next)));
}

// Both scores share the pauses, and any training ends one.
const trainedDays = (events) => [...new Set([...enduranceDays(events, store.loadWorkouts()), ...liftingDays(events, store.loadWorkouts())])].sort();
function scoreNow(events) {
  const s = store.loadSettings();
  return consistency(enduranceDays(events, store.loadWorkouts()), { goals: s.enduranceGoals, pauses: ran(s.pauses, trainedDays(events)) });
}
const strengthNow = (events) => strengthScore(liftingDays(events, store.loadWorkouts()), { pauses: ran(store.loadSettings().pauses, trainedDays(events)) });

// The strength score with its weekly line, and the muscles this week's lifting has reached.
function strengthCard(events) {
  const c = strengthNow(events), today = localDay(new Date()), done = c?.done ?? 0;
  const next = !c ? 'Starts with your first lifting day' : done >= MOST ? 'Four done, the top of your target' : done >= TARGET ? 'Target reached. A fourth adds a little more.'
    : done === HOLDS ? 'Your score holds. One more raises it.' : done === 1 ? 'One more holds your score, two more raise it' : 'Two hold your score, three raise it. A week with none drops it fast.';
  const days = checklist(muscleDays(events, store.loadWorkouts(), weekOf(today), today), GROUPS, WHOLE);
  return h('section', { class: 'card workout strength-week' }, h('div', { class: 'score' },
    h('div', { class: 'fig' }, String(c?.score ?? 0), h('small', {}, ' / 100')),
    h('div', {}, h('b', {}, 'Consistency'), h('small', {}, `${done} lifting day${done === 1 ? '' : 's'} this week, target ${TARGET} to ${MOST}`), h('small', {}, next))),
  c?.history.some((x) => x.value !== c.history[0].value) ? sparkline({ axis: 'strength' }, c.history, 320, 72) : null,
  h('details', { class: 'how' }, h('summary', {}, icon('chevron'), `Muscles this week: ${days.filter((d) => d.days >= HITS).length} of ${days.length} worked twice`),
    h('ul', { class: 'hits' }, days.map((d) => h('li', { class: d.days >= HITS ? 'full' : '' }, h('span', {}, d.name),
      h('span', { class: 'ticks', role: 'img', 'aria-label': `${d.days} of ${HITS} days` }, Array.from({ length: HITS }, (_, i) => h('i', { class: i < d.days ? 'on' : '' }))))))));
}

// Free workout: pick what you did, log it. Lifts with a weight are optional, and get a suggestion he can change.
const chosen = new Set();
let workoutNote = '';
function workoutSection(place) {
  const today = store.loadWorkouts().filter((w) => isFree(w) && localDay(w.at) === localDay(new Date()));
  const log = h('button', { class: 'primary', disabled: !chosen.size, onclick: () => {
    const fields = { kinds: KINDS.map((k) => k.id).filter((id) => chosen.has(id)), note: workoutNote };
    if (!logWorkout(log, fields, place)) return;
    chosen.clear(); workoutNote = '';
    render({ keepScroll: true });
  } }, 'Log workout');
  const note = h('input', { type: 'text', value: workoutNote, maxlength: '500', placeholder: 'Note, if you want one', 'aria-label': 'Workout note', oninput: (e) => { workoutNote = e.target.value; } });
  const more = h('div', { class: 'workout-more', hidden: !chosen.size }, note, log);
  return [h('h2', {}, 'Free workout'), h('p', { class: 'note' }, 'Your choice, and not all-out: finish each set with 2 or 3 reps left.' + (store.loadSettings().noTests ? '' : ' Only tests push.')), h('section', { class: 'card workout' },
    today.length ? h('ul', {}, today.map(workoutLine)) : null,
    h('div', { class: 'kinds' }, KINDS.map((k) => h('label', { class: 'chip' }, h('input', { type: 'checkbox', checked: chosen.has(k.id), onchange: (e) => {
      if (e.target.checked) chosen.add(k.id); else chosen.delete(k.id);
      log.disabled = !chosen.size; more.hidden = !chosen.size;
    } }), k.label))), more), ...liftSection(place, store.loadWorkouts())];
}

function workoutLine(w) {
  return h('li', {}, h('span', {}, labelOf(w), h('small', {}, [localDay(w.at) === localDay(new Date()) ? 'Today' : shortDate(w.at), detailOf(w), w.note].filter(Boolean).join(' · '))),
    h('span', { class: 'v' }, deleteButton(w.id, store.deleteWorkout)));
}

// Adds a test to today: in place of another (forId), or as an extra (null).
function pickToday(id, forId) {
  const s = store.loadSettings(), day = localDay(new Date());
  const picks = Object.fromEntries(Object.entries(s.picks ?? {}).filter(([, p]) => p.day === day));
  // Swapping a test that was itself picked today: the new one stands in for the same original.
  const chain = forId && picks[forId];
  if (chain) delete picks[forId];
  picks[id] = { day, for: chain ? chain.for : forId };
  s.picks = picks;
  if (s.skips) delete s.skips[id];
  store.saveSettings(s);
  render({ keepScroll: true });
}

function unpick(id) {
  const s = store.loadSettings();
  delete s.picks?.[id];
  store.saveSettings(s);
  render({ keepScroll: true });
}

// A quiet menu of tests. All-out ones that need more rest are listed but can't be chosen, with the day they open up.
function testPicker(label, tests, events, onPick) {
  if (!tests.length) return h('span');
  const now = new Date();
  return h('select', { class: 'quiet', 'aria-label': label, onchange: (e) => { if (e.target.value) onPick(e.target.value); } },
    h('option', { value: '' }, label),
    tests.map((t) => {
      const until = restUntil(t, { tests: TESTS, events, now });
      return h('option', { value: t.id, disabled: Boolean(until) }, until ? `${t.name} (rest until ${shortDate(until)})` : t.name);
    }));
}

function statusLine(pick) {
  switch (pick.status) {
    case 'done': return h('div', { class: 'status done' }, 'Done today');
    case 'pinned': return h('div', { class: 'status' }, 'Pinned in Settings');
    case 'due': return h('div', { class: 'status' }, 'Due today');
    case 'overdue': return h('div', { class: 'status' }, 'Overdue');
    case 'first': return h('div', { class: 'status' }, 'First time, sets your baseline');
    case 'swapped': return h('div', { class: 'status' }, `Instead of ${testById(pick.for)?.name ?? 'another test'}`);
    case 'extra': return h('div', { class: 'status' }, 'Extra, your test days stay as planned');
    default: return '';
  }
}

function testCard(pick, today, place, settings, events, inPlan) {
  const test = pick.test;
  const card = h('section', { class: `card ${test.axis}` },
    h('div', { class: 'axis' }, h('span', { class: `dot ${test.axis}` }), AXES[test.axis],
      test.effort === 'max' ? h('span', { class: 'allout' }, '· All-out, do it last') : null));
  const allHistory = events.filter((e) => e.test === test.id);
  const machines = machinesUsed(allHistory);
  // Another gym's machine is a different one, so only a machine used here is picked for him. The rest stay in the menu.
  const machine = test.machine ? machinePick[test.id] ?? machinesUsed(allHistory.filter((e) => e.place === place))[0] ?? NEW_MACHINE : null;
  const history = test.machine ? allHistory.filter((e) => e.inputs?.machine === machine) : allHistory;
  const rx = machine === NEW_MACHINE ? null : prescribe(test, allHistory, new Date(), machine, store.loadWorkouts());
  // A prescribed set of 5 has its own number to look at; an estimated max beside it is one too many.
  const target = rx?.reps ? '' : targetLine(test, history, { tests: TESTS, events });
  card.append(
    h('div', { class: 'test-name' }, test.name),
    stanceLine(test),
    statusLine(pick),
    target && pick.status !== 'done' ? h('div', { class: 'target' }, target) : '',
    h('details', { class: 'how' }, h('summary', {}, icon('chevron'), 'How to run it'), h('p', {}, test.how)),
  );
  if (pick.status === 'done') {
    const todays = allHistory.filter((e) => localDay(e.at) === localDay(new Date())).at(-1);
    card.append(lastSaved[test.id] || h('div', { class: 'saved' }, 'Logged', h('span', { class: 'fig' }, formatValue(test, todays.value, todays.unit))),
      h('div', { class: 'links' }, h('span', { class: 'next-time' }, nextTime(test, allHistory, todays)), h('button', { onclick: (e) => {
        const links = e.currentTarget.parentElement;
        const form = editForm({ test, event: todays, history: test.machine ? allHistory.filter((x) => x.inputs?.machine === todays.inputs?.machine) : allHistory, onClose: () => form.replaceWith(links) });
        links.replaceWith(form);
      } }, 'Fix a typo')));
    return card;
  }
  if (test.machine && machines.length) {
    card.append(h('label', { class: 'f machine-pick' }, 'Machine',
      h('select', { onchange: (e) => { machinePick[test.id] = e.target.value; render({ keepScroll: true }); } },
        machines.map((m) => h('option', { value: m, selected: m === machine }, m)),
        h('option', { value: NEW_MACHINE, selected: machine === NEW_MACHINE }, 'A different machine (new baseline)'))));
  }
  card.append(entryForm(test, place, rx, machine, machines, history, pick.extra || !today.isTestDay));
  const others = TESTS.filter((t) => t.axis === test.axis && !inPlan.has(t.id) && placesFor(t, settings).includes(place));
  card.append(h('div', { class: 'links' },
    pick.status === 'pinned' ? h('span') : testPicker('Pick another test', others, events, (id) => pickToday(id, test.id)),
    pick.status === 'pinned' ? h('span')
      : pick.status === 'swapped' ? h('button', { onclick: () => unpick(test.id) }, 'Undo swap')
      : pick.status === 'extra' ? h('button', { onclick: () => unpick(test.id) }, 'Remove')
      : h('button', { onclick: () => {
          const s = store.loadSettings(), day = localDay(new Date());
          s.skips = { ...Object.fromEntries(Object.entries(s.skips ?? {}).filter(([, d]) => d === day)), [test.id]: day };
          store.saveSettings(s);
          render({ keepScroll: true });
        } }, 'Skip today'),
  ));
  return card;
}

// "Next time 5 × 280 lb": what today's set earns, if the test comes round in about a week as planned.
function nextTime(test, history, set) {
  if (test.kind !== 'e1rm') return '';
  const rx = prescribe(test, history, new Date(Date.now() + 7 * 864e5), set.inputs?.machine, store.loadWorkouts());
  return rx ? `Next time ${rx.reps} × ${rx.weight} ${rx.unit}` : '';
}

// Corrects a result, or adds one from an earlier day (event null). Nothing on file changes until Save.
// like: a result on the same line, for the weight and machine to start from. onClose: runs on Cancel.
function editForm({ test, event = null, like = event, history, onClose }) {
  const f = editFields(test, event, like);
  const field = (name, label, attrs = {}) => numberInput(name, label, { value: String(f[name]), ...attrs });
  const loaded = test.kind === 'e1rm' || test.kind === 'hold';
  const unit = like?.inputs?.weight_unit ?? 'lb';
  const form = h('form', { class: 'edit', autocomplete: 'off' },
    h('label', { class: 'f' }, 'Day', h('input', { name: 'date', type: 'date', value: f.date, max: localDay(new Date()) })),
    h('div', { class: 'row' },
      loaded ? field('weight', test.machine ? `Weight (${unit})` : test.id === 'trapbar_5' ? 'Weight (lb)' : 'Each dumbbell (lb)') : null,
      test.kind === 'e1rm' ? field('reps', 'Reps done', { inputmode: 'numeric', step: '1' })
        : test.kind === 'time' ? [field('min', 'Minutes', { inputmode: 'numeric', step: '1' }), field('sec', 'Seconds')]
        : field('value', RESULT_LABEL(test))),
    test.kind === 'e1rm' ? repsLeft(f.rir) : null,
    hasWarmups(test) ? warmupSets(f.warm) : null,
    test.machine ? h('div', { class: 'row' }, field('step', 'Smallest jump'),
      h('label', { class: 'f' }, 'Seat and pad settings', h('input', { name: 'setup', type: 'text', value: f.setup }))) : null);
  const calc = h('div', { class: 'calc doubt' });
  const save = h('button', { class: 'primary', type: 'submit' }, 'Save');
  form.append(calc, h('div', { class: 'row' }, h('button', { type: 'button', class: 'secondary', onclick: onClose }, 'Cancel'), save));
  const read = () => editedEvent(test, event, like, Object.fromEntries(new FormData(form)), { place: store.loadSettings().place });
  const refresh = () => {
    const e = read();
    save.disabled = !e;
    calc.textContent = e ? doubtful(test, e.value, history.filter((x) => x !== event && x.id !== event?.id)) : '';
  };
  form.addEventListener('input', refresh);
  form.addEventListener('submit', (ev) => {
    ev.preventDefault();
    const e = read();
    if (!e) return;
    try { if (event) store.replaceEvent(event.id, e); else store.addEvent(e); } catch { calc.textContent = NO_ROOM; return; }
    delete lastSaved[test.id];
    syncNow();
    haptic('success');
    render({ keepScroll: true });
  });
  refresh();
  return form;
}

const NO_ROOM = 'This phone has no room to save it. Free some storage, then try again.';

const RESULT_LABEL = (test) => ({ reps: 'Reps', seconds: 'Seconds', hold: 'Seconds', meters: 'Meters',
  number: { in: 'Inches', mi: 'Miles', kg: 'Kilograms' }[test.unit] ?? test.unit })[test.kind];

function repsLeft(value, label = 'Reps you had left', names = ['None', '1', '2', '3', '4+']) {
  return h('fieldset', { class: 'rir' }, h('legend', {}, label),
    names.map((l, i) => [String(i), l]).map(([v, l]) =>
      h('label', {}, h('input', { type: 'radio', name: 'rir', value: v, checked: String(value) === v }), h('span', {}, l))));
}

// Optional: left alone, the app counts the warm-ups it suggested (src/moves.js).
function warmupSets(value = null) {
  return h('fieldset', { class: 'rir' }, h('legend', {}, 'Warm-up sets before it (optional)'),
    [['0', '0'], ['1', '1'], ['2', '2'], ['3', '3'], ['4', '4'], ['5', '5+']].map(([v, l]) =>
      h('label', {}, h('input', { type: 'radio', name: 'warm', value: v, checked: String(value) === v }), h('span', {}, l))));
}

function draftKey(test, machine) {
  return test.machine ? `${test.id}|${machine}` : test.id;
}

// Machine names logged for a test, most recently used first.
function machinesUsed(history) {
  const seen = [];
  for (const e of history.slice().sort((a, b) => Date.parse(b.at) - Date.parse(a.at))) {
    const m = e.inputs?.machine;
    if (m && !seen.includes(m)) seen.push(m);
  }
  return seen;
}

function numberInput(name, label, attrs = {}) {
  return h('label', { class: 'f' }, label, h('input', { name, type: 'number', inputmode: 'decimal', step: 'any', min: '0', placeholder: '0', ...attrs }));
}

// rx: today's prescribed weight (src/prescribe.js), or null before a baseline. With one, the weight isn't asked.
// machine: for machine tests, the machine this set is on (NEW_MACHINE when it's a new baseline).
// machines: names already used for this test. history: earlier results this one compares to. extra: this set is outside the plan, so it won't move the test days.
function entryForm(test, place, rx, machine, machines, history, extra) {
  const form = h('form', { autocomplete: 'off' });
  if (rx) {
    form.append(h('div', { class: 'rx' },
      h('div', { class: 'rx-load' }, h('span', { class: 'fig' }, rx.reps ? `${rx.reps} × ${rx.weight}` : String(rx.weight)),
        h('small', {}, test.perHand || !rx.reps ? `${rx.unit} each hand` : rx.unit)),
      h('div', { class: 'rx-why' }, rx.why),
      rx.warmups?.length ? h('div', { class: 'rx-why' }, 'Warm up with ', h('b', {}, rx.warmups.map((s) => `${s.reps} × ${s.weight}`).join(', '))) : null,
      test.bar ? plateLine(rx.weight) : null,
      rx.setup ? h('div', { class: 'rx-why' }, `Set it up as before: ${rx.setup}`) : null));
  } else if (test.machine) {
    form.append(h('p', { class: 'rx-why' }, 'Baseline for this machine: warm up, then pick a weight you can lift 5 times with 1 or 2 left. Results only compare on the same machine, so a new machine starts a new line on Progress. From then on the app sets the weight.'),
      h('label', { class: 'f' }, 'Name this machine', h('input', { name: 'machine', type: 'text', placeholder: 'e.g. Technogym leg extension' })),
      h('div', { class: 'row' },
        h('label', { class: 'f' }, 'Weights read in', h('select', { name: 'unit', onchange: (e) => {
          const step = form.elements.step;
          if (!step.dataset.touched) step.value = e.target.value === 'kg' ? '5' : '10';
        } }, h('option', { value: 'lb' }, 'lb'), h('option', { value: 'kg' }, 'kg'))),
        numberInput('step', 'Smallest jump', { value: '10', oninput: (e) => { e.target.dataset.touched = '1'; } })),
      h('label', { class: 'f' }, 'Seat and pad settings', h('input', { name: 'setup', type: 'text', placeholder: 'e.g. seat 4, back pad 2' })));
  } else if (test.kind === 'e1rm') {
    form.append(h('p', { class: 'rx-why' }, `Baseline: warm up, then pick ${test.perHand ? 'dumbbells' : 'a weight'} you can lift 5 times with 1 or 2 left. From then on the app sets the weight.`));
  } else if (test.kind === 'hold') {
    form.append(h('p', { class: 'rx-why' }, 'Baseline: pick dumbbells you can hold for about a minute. The app keeps that weight from then on.'));
  }
  const calc = h('div', { class: 'calc' });
  const timerButton = () => h('button', { type: 'button', class: 'secondary start', onclick: () => runTimer({
    name: test.name, best: bestOf(test, history)?.value,
    onDone: (s) => { if (s) { form.elements.value.value = s; changed(); } },
  }) }, 'Start timer');
  if (test.kind === 'time') {
    form.append(h('div', { class: 'row' }, numberInput('min', 'Minutes', { inputmode: 'numeric', step: '1' }), numberInput('sec', 'Seconds (e.g. 05.3)')));
  } else if (test.kind === 'hold') {
    form.append(rx
      ? h('div', { class: 'row' }, numberInput('value', 'Seconds'), timerButton())
      : h('div', { class: 'row' }, numberInput('weight', 'Each dumbbell (lb)'), numberInput('value', 'Seconds'), timerButton()));
  } else if (test.kind === 'e1rm') {
    form.append(
      h('div', { class: 'row' },
        rx ? null : numberInput('weight', test.perHand ? 'Each dumbbell (lb)' : test.machine ? 'Weight' : 'Weight (lb)'),
        numberInput('reps', 'Reps done', { value: '5', inputmode: 'numeric', step: '1' }),
      ),
      repsLeft(null),
    );
  } else {
    form.append(h('div', { class: 'row' }, numberInput('value', RESULT_LABEL(test), test.kind === 'reps' ? { inputmode: 'numeric', step: '1' } : {}),
      test.kind === 'seconds' ? timerButton() : null));
  }
  if (hasWarmups(test)) form.append(warmupSets());
  form.append(calc);
  const btn = h('button', { class: 'primary', type: 'submit', disabled: true }, 'Log result');
  form.append(btn);

  // Two spellings of one machine would split its history, so a name already in the picker is refused.
  const taken = (name) => !rx && machines.some((m) => m.toLowerCase() === name.toLowerCase());
  const read = () => {
    const f = Object.fromEntries(new FormData(form));
    if (test.kind === 'time') {
      const sec = parseTime(`${f.min || 0}:${f.sec || ''}`);
      const ok = f.sec !== '' && sec > 0 && Number(f.sec) < 60;
      return ok ? { value: sec, inputs: {} } : null;
    }
    if (test.kind === 'e1rm') {
      const w = rx ? rx.weight : Number(f.weight), r = Number(f.reps), rir = Number(f.rir);
      if (!(w > 0 && r >= 1 && r <= 10) || !f.rir) return null;
      const value = Math.round(e1rm(w, r, rir) * 10) / 10;
      const done = { reps: r, reps_in_reserve: rir, ...(rx ? { prescribed: true } : {}) };
      if (!test.machine) return { value, unit: 'lb', inputs: { weight_lb: w, ...done } };
      const m = rx ? { machine: rx.machine, weight_unit: rx.unit, step: rx.step, setup: rx.setup }
        : { machine: (f.machine ?? '').trim(), weight_unit: f.unit, step: Number(f.step), setup: (f.setup ?? '').trim() };
      if (!m.machine || !(m.step > 0) || taken(m.machine)) return null;
      return { value, unit: m.weight_unit, inputs: { weight: w, ...m, ...done } };
    }
    const v = Number(f.value);
    if (test.kind === 'hold') {
      const w = rx ? rx.weight : Number(f.weight);
      return w > 0 && v > 0 ? { value: v, inputs: { weight_lb: w, ...(rx ? { prescribed: true } : {}) } } : null;
    }
    return f.value !== '' && v > 0 ? { value: v, inputs: {} } : null;
  };
  const day = localDay(new Date()), key = draftKey(test, machine);
  const draft = store.loadDraft(key, day);
  for (const [name, v] of Object.entries(draft ?? {})) if (form.elements[name]) form.elements[name].value = v;
  if (draft && form.elements.step) form.elements.step.dataset.touched = '1';
  const changed = () => { store.saveDraft(key, day, Object.fromEntries(new FormData(form))); refresh(); };
  const refresh = () => {
    const r = read();
    btn.disabled = !r;
    const name = form.elements.machine?.value.trim();
    if (name && taken(name)) calc.textContent = 'You already have that machine. Choose it in the Machine menu above.';
    else {
      const doubt = r ? doubtful(test, r.value, history) : '';
      const split = r && splitOf(test, r.value);
      calc.textContent = doubt || (split ? `${formatTime(split)} per 500m`
        : r && test.kind === 'e1rm' ? `Estimated 1-rep max: ${Math.round(r.value)} ${r.unit}${test.perHand ? ' each' : ''}` : '');
      calc.classList.toggle('doubt', Boolean(doubt));
      btn.textContent = doubt ? 'Log it anyway' : 'Log result';
    }
  };
  form.addEventListener('input', changed);
  form.addEventListener('submit', (e) => {
    e.preventDefault();
    const r = read();
    if (!r) return;
    const before = bestOf(test, store.loadEvents().filter((x) => x.test === test.id && (!test.machine || x.inputs?.machine === r.inputs.machine)));
    const warm = new FormData(form).get('warm');
    const saved = benchmarkEvent({ test, place, value: r.value, inputs: { ...r.inputs, ...(warm ? { warmup_sets: Number(warm) } : {}), ...(extra ? { extra: true } : {}) }, at: new Date(), unit: r.unit });
    try { store.addEvent(saved); } catch {
      calc.textContent = NO_ROOM;
      calc.classList.add('doubt');
      return;
    }
    store.saveDraft(key, day, null);
    if (test.machine) delete machinePick[test.id]; // the machine just used is now the default
    syncNow();
    haptic('success');
    const pb = !before || isBetter(test, r.value, before.value);
    lastSaved[test.id] = h('div', { class: 'saved' }, 'Saved', h('span', { class: 'fig' }, formatValue(test, r.value, r.unit)),
      pb ? h('span', { class: 'pb' }, before ? 'New personal best' : 'Baseline set') : h('span', { class: 'was' }, `Best ${formatValue(test, before.value, before.unit)}`));
    render({ keepScroll: true });
  });
  refresh();
  return form;
}

// Plates for the trap bar. Bars run from 45 to 75 lb, so it asks once which one the gym has.
function plateLine(weight) {
  const bar = store.loadSettings().bar;
  const plates = bar && platesPerSide(weight, bar);
  return h('div', { class: 'plates' },
    h('span', {}, !bar ? 'Pick your bar to see the plates' : plates?.length ? ['Each side ', h('b', {}, plates.join(' + '))]
      : plates ? 'Just the bar' : `Plates can't make ${weight} on this bar`),
    h('select', { class: 'quiet', 'aria-label': 'Bar weight', onchange: (e) => {
      const s = store.loadSettings(); s.bar = Number(e.target.value) || undefined; store.saveSettings(s);
      render({ keepScroll: true });
    } }, h('option', { value: '' }, 'Bar weight'), [45, 50, 55, 60, 65, 70, 75].map((b) => h('option', { value: b, selected: b === bar }, `${b} lb bar`))));
}

// ---------- Progress ----------

// The trend, placed by date so a gap in testing looks like one. Up is always better, so a faster row climbs too.
function sparkline(test, history, W, H) {
  const P = 4;
  const vals = history.map((e) => e.value), days = history.map((e) => Date.parse(e.at));
  // At least 6% of the value top to bottom, so day-to-day wobble doesn't draw as mountains.
  const min = Math.min(...vals), max = Math.max(...vals), span = Math.max(max - min, max * 0.06), lo = (min + max - span) / 2, from = days[0], long = days.at(-1) - from || 1;
  const pts = history.map((e, i) => {
    const n = (vals[i] - lo) / span;
    return [P + ((days[i] - from) / long) * (W - 2 * P), H - P - (test.lowerIsBetter ? 1 - n : n) * (H - 2 * P)];
  });
  const ns = 'http://www.w3.org/2000/svg';
  const make = (name, attrs) => { const el = document.createElementNS(ns, name); for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, v); return el; };
  const svg = make('svg', { viewBox: `0 0 ${W} ${H}`, class: 'spark', 'aria-hidden': 'true' });
  const color = `var(--${test.axis})`;
  // A quiet line at the first result, the trend in the axis color, and the latest result marked.
  svg.append(
    make('line', { x1: P, x2: W - P, y1: pts[0][1], y2: pts[0][1], stroke: 'var(--line-strong)', 'stroke-dasharray': '2 4' }),
    make('polyline', { points: pts.map((p) => p.map((n) => n.toFixed(1)).join(',')).join(' '), fill: 'none', stroke: color, 'stroke-width': 2, 'stroke-linejoin': 'round' }),
    make('circle', { cx: pts.at(-1)[0], cy: pts.at(-1)[1], r: 3, fill: color }));
  return svg;
}

// ---------- Body (Progress tab) ----------
// One WebGL view kept across renders; paused off this tab.
let body = null, focus = null;
function bodyView() {
  if (!body) {
    const stage = h('div', { class: 'stage' });
    const views = h('div', { class: 'views' }, ['front', 'back'].map((v) => h('button', { onclick: (e) => {
      for (const b of views.children) b.classList.toggle('on', b === e.currentTarget);
      body.view?.turn(v);
    } }, v === 'front' ? 'Front' : 'Back')));
    const panel = h('div', { class: 'muscle' });
    stage.append(views);
    body = { el: h('div', { class: 'body' }, stage, panel), panel };
    // The 3D engine and the model are most of the app's weight, so they load here and not at launch.
    import('./body.js').then(({ mountBody }) => {
      body.view = mountBody(stage, { onSelect: (g) => { focus = g; renderMuscle(); } });
      body.view.setStrain(muscleStrain(store.loadEvents(), store.loadWorkouts()));
      if (tab !== 'progress') body.view.pause();
    }).catch(() => { stage.append(h('p', { class: 'note' }, 'The 3D body could not load.')); });
  }
  body.view?.resume();
}

function renderMuscle() {
  const events = store.loadEvents();
  const { panel } = body;
  if (!focus) {
    panel.replaceChildren(h('div', { class: 'legend' }, h('div', { class: 'bar' }), Object.values(STATES).map((text) => h('span', {}, text))),
      h('p', { class: 'note' }, 'Tap a muscle for the details. The color comes from how recently, how much and how hard you worked it, and it changes gradually: red eases to yellow, then green, and green slowly turns blue.'),
      h('details', { class: 'how' }, h('summary', {}, icon('chevron'), 'How sure is this?'), h('p', {}, 'It’s an estimate from your log, not a measurement. Sets, reps and reps left come from what you typed. When a workout doesn’t say, the app assumes 3 sets with 2 reps left. How much a warm-up, row or run tires a muscle, and the hours of rest, are estimates too, based on studies of other people. Sleep and soreness aren’t counted, so if a muscle feels worse than its color, go by how it feels.'), h('p', {}, 'Body model: BodyParts3D, © The Database Center for Life Science, licensed under CC Attribution-Share Alike 2.1 Japan. Simplified and regrouped for this app.')));
    return;
  }
  const role = ['', 'minor', 'secondary', 'primary'];
  const tests = TESTS.filter((t) => t.muscles?.[focus]).sort((a, b) => b.muscles[focus] - a.muscles[focus]);
  const workouts = store.loadWorkouts();
  const sets = Math.round((muscleSets(events, workouts)[focus] ?? 0) * 10) / 10;
  const now = strainOf(muscleStrain(events, workouts), focus);
  panel.replaceChildren(h('div', { class: 'mname' }, GROUPS[focus]), h('p', { class: `state ${now.state}` }, strainText(now)),
    now.guessed ? h('p', { class: 'note' }, 'Partly a guess: something recent didn’t say how many sets or how hard.') : '', ANGLES[focus] ? h('p', { class: 'note angle' }, ANGLES[focus]) : '',
    h('p', { class: 'note' }, `${sets} set${sets === 1 ? '' : 's'} in the last 7 days, warm-ups counted as half. The app picks practice moves for blue muscles first, yellow ones last, and leaves red ones alone.`), h('ul', {}, [...tests.map((t) => {
    const last = events.filter((e) => e.test === t.id).sort((a, b) => Date.parse(b.at) - Date.parse(a.at))[0];
    return h('li', {}, h('span', {}, t.name, h('span', { class: 'role' }, role[t.muscles[focus]])),
      last ? h('span', { class: 'dim' }, `${formatValue(t, last.value, last.unit)} · ${shortDate(last.at)}`) : h('span', { class: 'dim untested' }, 'Not tested yet'));
  }), ...MOVES.filter((m) => m.muscles[focus] && (inRotation(m, store.loadSettings()) || lastOf(m, workouts))).map((m) => {
    const last = lastOf(m, workouts);
    return h('li', {}, h('span', {}, m.name, h('span', { class: 'role' }, 'practice')),
      last ? h('span', { class: 'dim' }, `${last.weight_lb ? `${last.weight_lb} lb` : last.seconds ? `${last.seconds} s` : `${last.reps} reps`} · ${shortDate(last.at)}`) : h('span', { class: 'dim untested' }, 'Not done yet'));
  })]));
}

function renderProgress() {
  if (historyMissing() && nothingLogged()) return [h('h1', {}, 'Progress'), historyCard()];
  const events = store.loadEvents();
  body.view?.setStrain(muscleStrain(events, store.loadWorkouts()));
  renderMuscle();
  const out = [h('h1', {}, 'Progress'), historyMissing() ? historyCard() : null, body.el].filter(Boolean);
  for (const [axis, label] of Object.entries(AXES)) {
    const tests = TESTS.filter((t) => t.axis === axis && events.some((e) => e.test === t.id));
    // A machine test gets one line per machine: loads don't compare across machines.
    const lines = tests.flatMap((test) => {
      const all = events.filter((e) => e.test === test.id).sort((a, b) => Date.parse(a.at) - Date.parse(b.at));
      if (!test.machine) return [{ test, history: all }];
      return machinesUsed(all).map((m) => ({ test, history: all.filter((e) => e.inputs?.machine === m), sub: m }));
    });
    const repeated = lines.filter((l) => l.history.length > 1);
    const up = repeated.filter(({ test, history }) => isBetter(test, history.at(-1).value, history[0].value)).length;
    out.push(h('h2', {}, h('span', { class: `dot ${axis}` }), label,
      repeated.length ? h('span', { class: 'tally' }, `${up} of ${repeated.length} better than at the start`) : null));
    out.push(axis === 'stamina' ? consistencyCard(events) : strengthCard(events));
    if (!lines.length) { out.push(h('p', { class: 'empty' }, 'No results yet.')); continue; }
    out.push(h('div', { class: 'list results' }, lines.map(resultLine)));
  }
  const workouts = store.loadWorkouts().sort((a, b) => Date.parse(b.at) - Date.parse(a.at));
  if (workouts.length) {
    const recent = new Set(workouts.filter((w) => Date.now() - Date.parse(w.at) < 28 * 864e5).map((w) => localDay(w.at))).size;
    out.push(h('h2', {}, 'Workouts', h('span', { class: 'tally' }, `${recent} day${recent === 1 ? '' : 's'} in the last 4 weeks`)),
      h('section', { class: 'card workout' }, h('ul', {}, workouts.slice(0, 15).map(workoutLine))));
  }
  return out;
}

// The endurance score with its daily line, and the pause. Built from sessions done, never from how fast or far.
function consistencyCard(events) {
  const c = scoreNow(events), days = trainedDays(events);
  const change = (pauses) => { const s = store.loadSettings(); s.pauses = pauses; store.saveSettings(s); render({ keepScroll: true }); };
  const pauses = store.loadSettings().pauses, left = pauseLeft(pauses, days);
  const lengths = [...new Set([3, 7, PAUSE_DAYS].map((n) => Math.min(n, left)))].filter((n) => n > 0);
  const pause = !c ? null : c.state === 'paused' ? h('button', { onclick: () => change(endPause(pauses)) }, 'End the pause')
    : c.history.at(-1).at === days.at(-1) ? null // trained today: nothing to pause yet
    : lengths.length ? h('select', { class: 'quiet', 'aria-label': 'Pause the score', onchange: (e) => { if (e.target.value) change(startPause(pauses, Number(e.target.value), days)); } },
      h('option', { value: '' }, 'Sick or away? Pause both scores'), lengths.map((n) => h('option', { value: n }, `${n} day${n === 1 ? '' : 's'}`)))
    : h('span', { class: 'next-time' }, `No pause days left (${PAUSE_DAYS} in any ${PAUSE_WINDOW} days)`);
  return h('section', { class: 'card workout' }, scoreRow(c),
    c?.history.length > 1 ? sparkline({ axis: 'stamina' }, c.history, 320, 72) : null,
    pause ? h('div', { class: 'links' }, pause) : null);
}

// Which results are open, so deleting one entry doesn't close the list it was in.
const opened = new Set();

// One test on Progress: name, change since the start, trend and best. Tap for the bigger trend and every result.
function resultLine({ test, history, sub }) {
  const best = bestOf(test, history), first = history[0], last = history.at(-1), many = history.length > 1;
  const key = `${test.id}|${sub ?? ''}`;
  const fill = () => [
    many ? h('div', { class: 'big' }, sparkline(test, history, 320, 96),
      h('div', { class: 'span' }, h('span', {}, shortDate(first.at)), h('span', {}, shortDate(last.at)))) : null,
    h('ul', {}, history.slice().reverse().map((e) => {
      const li = h('li', {},
        h('span', {}, shortDate(e.at), h('small', {}, whatWasDone(e))),
        h('span', { class: 'v' }, h('button', { class: 'fix', 'aria-label': 'Correct this result', onclick: () => {
          const form = editForm({ test, event: e, history, onClose: () => form.replaceWith(li) });
          li.replaceWith(form);
        } }, formatValue(test, e.value, e.unit), icon('pencil')), deleteButton(e.id)));
      return li;
    })),
    h('button', { class: 'link', onclick: (ev) => {
      const b = ev.currentTarget, form = editForm({ test, like: last, history, onClose: () => form.replaceWith(b) });
      b.replaceWith(form);
    } }, 'Add an earlier result')];
  const more = h('div', { class: 'more' });
  const el = h('details', { class: 'result', open: opened.has(key), ontoggle: () => {
    if (el.open) { opened.add(key); if (!more.firstChild) more.append(...fill().filter(Boolean)); } else opened.delete(key);
  } }, h('summary', {},
    h('span', { class: 'who' }, h('span', { class: 'name' }, test.name.split(',')[0]), sub ? h('small', {}, sub) : null,
      h('small', { class: 'change' }, many ? changeLine(test, first, last) : `First result ${shortDate(first.at)}`)),
    many ? sparkline(test, history, 64, 28) : null,
    bestFigure(test, best.value, best.unit)), more);
  return el;
}

// "5 × 280, 2 left", "80 lb each hand", or where it was done when the value says it all.
function whatWasDone(e) {
  const i = e.inputs ?? {}, w = i.weight_lb ?? i.weight;
  if (i.reps && w) return `${i.reps} × ${w} ${i.weight_unit ?? 'lb'}, ${i.reps_in_reserve >= 4 ? '4+' : i.reps_in_reserve || 'none'} left`;
  if (w) return `${w} lb each hand`;
  return placeNames()[e.place] ?? (e.place === 'gym' ? 'Another gym' : e.place ?? '');
}

// The best result as a monitor-style figure, its unit set smaller beside it.
function bestFigure(test, value, unit) {
  const text = formatValue(test, value, unit);
  const m = text.match(/^([\d.:]+)\s*(.*)$/);
  return h('span', { class: 'best fig' }, m ? m[1] : text, m?.[2] ? h('small', {}, m[2]) : null);
}

// "+17 s since Nov 10", "7.3 s faster since Nov 7": the change from the first result, and what it compares to.
function changeLine(test, first, last) {
  const d = last.value - first.value;
  const better = isBetter(test, last.value, first.value);
  const since = ` since ${new Date(first.at).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}`;
  if (d === 0) return `Same as ${shortDate(first.at)}`;
  let text;
  if (test.kind === 'time') text = `${Math.abs(d).toFixed(1)} s ${d < 0 ? 'faster' : 'slower'}`;
  else {
    const unit = formatValue(test, Math.abs(d), last.unit).replace(/^[\d.]+\s*/, '').replace(/ e1RM( each)?/, '');
    text = `${d > 0 ? '+' : '−'}${Math.round(Math.abs(d) * 10) / 10} ${unit}`;
  }
  return [h('span', { class: better ? 'up' : '' }, text), since];
}

function deleteButton(id, remove = store.deleteEvent) {
  const b = h('button', { 'aria-label': 'Delete' }, icon('x'));
  b.addEventListener('click', () => {
    if (b.classList.contains('armed')) { remove(id); syncNow(); render({ keepScroll: true }); return; }
    b.classList.add('armed'); b.replaceChildren('Delete');
    setTimeout(() => { b.classList.remove('armed'); b.replaceChildren(icon('x')); }, 3000);
  });
  return b;
}

// ---------- Settings ----------

function renderSettings() {
  const settings = store.loadSettings();
  const save = () => { store.saveSettings(settings); updateReminders(); };
  const choice = (label, key, def, values, fmt) => h('label', { class: 'set' }, h('span', { class: 'name' }, label),
    h('select', { onchange: (e) => { settings[key] = Number(e.target.value); save(); } },
      values.map((v) => h('option', { value: v, selected: (settings[key] ?? def) === v }, fmt(v)))));
  const goals = settings.enduranceGoals ?? {};
  const goalNow = goals[Object.keys(goals).sort().at(-1)] ?? DEFAULT_GOAL;
  const out = cloud ? [h('h1', {}, 'Settings'), ...gymsSection(settings), h('h2', {}, 'Tests'), h('div', { class: 'group' }, h('label', { class: 'set' }, h('span', { class: 'name' }, 'Strength and rowing tests'),
    h('select', { onchange: (e) => { settings.noTests = e.target.value === 'off'; save(); render({ keepScroll: true }); } }, h('option', { value: 'off' }, 'Off'), h('option', { value: 'on', selected: !settings.noTests }, 'On')))),
  h('p', { class: 'note' }, 'Repeatable tests, such as a hard set of 5 or a 2k row, that show whether you’re getting stronger. Some are all-out, so get used to training first.')] : [h('h1', {}, 'Settings')];
  if (!settings.noTests) out.push(h('h2', {}, 'Schedule'),
    h('div', { class: 'group' },
      choice('Tests per test day', 'testsPerDay', DEFAULTS.testsPerDay, [1, 2, 3], (v) => String(v)),
      choice('Days between test days', 'testDayGapDays', DEFAULTS.testDayGapDays, [1, 2, 3, 4, 5, 7], (v) => (v === 7 ? '7, weekly' : String(v))),
      choice('Weeks between repeats of an all-out test', 'maxGapWeeks', DEFAULTS.maxGapWeeks, [4, 5, 6, 8], (v) => String(v))),
    h('p', { class: 'note' }, 'Every other test is low-fatigue and comes round about weekly.'));
  out.push(h('h2', {}, 'Endurance'),
    h('div', { class: 'group' }, h('label', { class: 'set' }, h('span', { class: 'name' }, 'Sessions a week'),
      h('select', { onchange: (e) => {
        settings.enduranceGoals = setGoal(settings.enduranceGoals, Number(e.target.value), enduranceDays(store.loadEvents(), store.loadWorkouts()));
        save();
      } }, GOALS.map((n) => h('option', { value: n, selected: n === goalNow }, String(n)))))),
    h('p', { class: 'note' }, 'Intervals, a stamina test of 2k or longer, or a free row or run each count, one a day. A new goal starts Monday.'));
  if (!settings.noTests) out.push(h('h2', {}, 'Pinned test'), h('div', { class: 'group' }, Object.entries(AXES).map(([axis, label]) => h('label', { class: 'set' }, h('span', { class: 'name' }, label),
    h('select', { onchange: (e) => { settings.pins = { ...settings.pins, [axis]: e.target.value || undefined }; save(); } },
      h('option', { value: '' }, 'Rotation'),
      TESTS.filter((t) => t.axis === axis).map((t) => h('option', { value: t.id, selected: settings.pins?.[axis] === t.id }, t.name)))))),
  h('p', { class: 'note' }, 'A pinned test stays front and center until you unpin it.'));
  const where = h('div', { class: 'group' });
  if (!cloud) out.push(h('h2', {}, 'Where each one can be done'), where);
  for (const test of cloud ? [] : [...TESTS, ...MOVES.filter((m) => inRotation(m, settings))]) {
    where.append(h('div', { class: 'set' }, h('div', { class: 'name' }, test.name),
      h('div', { class: 'checks' }, Object.entries(PLACES).map(([pid, plabel]) => h('label', { class: 'chip' },
        h('input', { type: 'checkbox', checked: placesFor(test, settings).includes(pid), onchange: (e) => {
          const cur = new Set(placesFor(test, settings));
          if (e.target.checked) cur.add(pid); else cur.delete(pid);
          settings.places = { ...settings.places, [test.id]: Object.keys(PLACES).filter((p) => cur.has(p)) };
          save();
        } }), plabel)))));
  }
  if (hasNative()) {
    const msg = h('p', { class: 'note' }, 'At 8 AM on test days, and 2 days before an all-out test so you can come in rested.');
    out.push(h('h2', {}, 'Reminders'), h('div', { class: 'group' }, h('label', { class: 'set' }, h('span', { class: 'name' }, 'Test-day reminders'),
      h('select', { onchange: async (e) => {
        const on = e.target.value === 'on', allowed = !on || await askToRemind();
        if (!allowed) { e.target.value = 'off'; msg.textContent = 'Notifications are off for Progress. Turn them on in the iPhone\'s Settings, then try again.'; }
        settings.reminders = on && Boolean(allowed); save();
      } }, h('option', { value: 'off' }, 'Off'), h('option', { value: 'on', selected: Boolean(settings.reminders) }, 'On')))), msg);
  }
  out.push(h('h2', {}, 'Backup'),
    h('p', { class: 'note', id: 'sync-note' }, syncNote()),
    h('div', { class: 'row' },
      h('button', { class: 'primary', onclick: exportData }, 'Export'),
      h('label', { class: 'secondary', role: 'button' },
        'Import', h('input', { type: 'file', accept: 'application/json,.json', style: 'display:none', onchange: importData }))),
    h('p', { class: 'note', id: 'backup-msg' }));
  if (hasNative()) out.push(versionSection());
  if (cloud) out.push(...accountSection());
  return out;
}

// Your gyms, one line each, and a card to add or change one.
let gymOpen = null; // the id of the one being changed, or 'new'
const saveGym = (gym) => { store.saveSettings(withGym(store.loadSettings(), gym)); gymOpen = null; render(); };
function gymsSection(settings) {
  const open = (id) => { gymOpen = id; render({ keepScroll: true }); }, mine = settings.myGyms ?? [];
  const card = (gym) => gymCard(h, { gym, onSave: saveGym, onCancel: () => open(null), onRemove: gym ? () => { store.saveSettings(withoutGym(store.loadSettings(), gym.id)); open(null); } : null });
  return [h('h2', {}, 'Where you train'), mine.length ? h('div', { class: 'group' }, mine.filter((g) => g.id !== gymOpen).map((g) => h('div', { class: 'set' }, h('span', { class: 'name' }, g.name),
    h('button', { class: 'link', onclick: () => open(g.id) }, g.has.length ? `${g.has.length} kinds of equipment` : 'No equipment', icon('chevron'))))) : '',
  gymOpen ? card(mine.find((g) => g.id === gymOpen) ?? null) : h('button', { class: 'secondary', onclick: () => open('new') }, 'Add a place')];
}

function accountSection() {
  const msg = h('p', { class: 'note', role: 'status' });
  let sure = false;
  const remove = h('button', { onclick: async () => {
    if (!sure) { sure = true; remove.textContent = 'Tap again to delete everything'; return; }
    if (await deleteMe()) location.reload(); else msg.textContent = 'That didn’t work. Try again with a better signal.';
  } }, 'Delete my account');
  return [h('h2', {}, 'Account'), h('p', { class: 'note' }, `Signed in as ${me()?.name ?? ''}. What you log and your settings are kept in this app’s own database. When you ask for a list, your last two weeks of training go to Claude. Your notes never do.`),
    h('div', { class: 'links' }, h('button', { onclick: async () => {
      msg.textContent = 'Saving';
      if (await signOut()) location.reload(); else msg.textContent = 'Not signed out, because what’s here couldn’t be saved first. Try again with a better signal.';
    } }, 'Sign out'), remove), msg];
}

// The iPhone app's version, and moving it on or back. Empty in a build of the app from before updates.
let updateReady = false;
function versionSection() {
  const el = h('div');
  const show = async (msg = '') => {
    const v = await appVersion();
    if (!v) return;
    const day = (at) => new Date(at).toLocaleString(undefined, { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
    el.replaceChildren(h('h2', {}, 'App version'),
      h('p', { class: 'note' }, v.at ? `From ${day(v.at)}.` : 'The one installed from the Mac.', ' ', msg || 'It looks for a newer one each time you open it.'),
      v.ready ? h('button', { class: 'primary', onclick: useUpdate }, 'Use the new version')
        : h('button', { class: 'secondary', onclick: async (e) => {
          e.currentTarget.textContent = 'Checking…';
          show({ current: 'This is the newest.', skipped: "The newest one didn't work here, so it's skipped.", failed: "Couldn't get it. Try again with a better signal." }[await checkForUpdate()]);
        } }, 'Check for a new version'),
      v.canGoBack ? h('div', { class: 'links' }, h('span'), h('button', { onclick: goBack }, 'Go back to the version before')) : null);
  };
  show();
  return el;
}

async function exportData() {
  const data = JSON.stringify({ exported: new Date().toISOString(), events: [...store.loadEvents(), ...store.loadWorkouts()], settings: store.loadSettings() }, null, 1);
  const name = `exercise-progression-${localDay(new Date())}.json`;
  if (await shareFile(name, data)) return;
  const file = new File([data], name, { type: 'application/json' });
  if (navigator.canShare?.({ files: [file] })) {
    try { await navigator.share({ files: [file] }); return; } catch (e) { if (e.name === 'AbortError') return; /* closed the share sheet; anything else falls through to download */ }
  }
  const a = h('a', { href: URL.createObjectURL(file), download: file.name });
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

async function importData(e) {
  const msg = document.getElementById('backup-msg');
  try {
    const parsed = JSON.parse(await e.target.files[0].text());
    const added = store.takeIn(parsed.events);
    const adopted = store.adoptSettings(parsed.settings, { replace: historyMissing() });
    if (!nothingLogged()) store.settleHistory();
    if (adopted) render({ keepScroll: true });
    syncNow();
    const note = document.getElementById('backup-msg');
    note.textContent = `Imported ${added} new result${added === 1 ? '' : 's'}${adopted ? ' and your settings' : ''}.`;
  } catch {
    msg.textContent = 'That file is not an export from this app.';
  }
}

// Reminders follow the plan, so they're set again whenever it may have moved. Off, or in a browser: none.
function updateReminders() {
  if (!hasNative()) return;
  const settings = store.loadSettings();
  setReminders(settings.reminders ? remindersFor(planSchedule({ tests: testsOn(settings), events: store.loadEvents(), settings, now: new Date(), workouts: store.loadWorkouts() })) : []);
}

// Tells the iPhone app this version works: every tab draws. Without that it goes back to the version before. Then puts back
// any result its copy has and this page lost, and only after that starts writing the copy.
let keeping = false;
async function reportStarted() {
  const real = body;
  body ??= { el: h('div'), panel: h('div') }; // the 3D body stays unloaded until its tab is opened
  try { renderProgress(); renderSettings(); } finally { body = real; }
  document.documentElement.dataset.started = 'yes'; // the check before publishing looks for this
  const kept = await pageStarted();
  if (kept === null) return;
  if (store.takeBack(kept)) render({ keepScroll: true });
  keeping = true;
  syncNow();
  if ((await appVersion())?.ready) offerUpdate(); // a quick download can finish before this page listens for it
}
window.addEventListener('app-update', offerUpdate);
function offerUpdate() {
  updateReady = true;
  if (tab === 'next' && !document.activeElement?.matches('input, select')) render({ keepScroll: true });
}

// The iPhone app sets EP_SYNC_URL (the Mac's event store over Tailscale); in a browser there is no sync.
function syncNow() {
  if (keeping) keepResults(store.snapshot());
  const sent = (url) => store.sync(url).then(() => { if (tab === 'settings') document.querySelector('#sync-note')?.replaceChildren(syncNote()); });
  if (cloud) { if (me()) sent('/api/events'); return; }
  if (!window.EP_SYNC_URL) return;
  const settings = store.loadSettings();
  const plan = planEvent(planSchedule({ tests: testsOn(settings), events: store.loadEvents(), settings, now: new Date(), workouts: store.loadWorkouts() }), settings);
  if (plan) sendEvent(window.EP_SYNC_URL, plan);
  const events = store.loadEvents(), workouts = store.loadWorkouts(), strength = strengthNow(events), endurance = scoreNow(events);
  if (events.length || workouts.length) {
    const status = statusEvent({ strength: strength && { score: strength.score, days: strength.done }, endurance: endurance && { score: endurance.score, days: endurance.done },
      muscles: lastWeek(events, workouts), favorites: Object.keys(settings.stars ?? {}).filter((id) => starred(settings, id)), plans: Object.fromEntries(Object.entries(mergeDays(settings.days)).map(([d, x]) => [d, x.plan])),
      weak: weakDay(events, workouts)?.low ?? [] });
    if (status) sendEvent(window.EP_SYNC_URL, status);
  }
  sent(window.EP_SYNC_URL);
}

// Game Nav knows when a drive ended at the gym or at home, so the tests for that place are already up.
async function checkArrival() {
  if (!window.EP_SYNC_URL) return;
  const arrival = await fetchArrival(window.EP_SYNC_URL, PLACES);
  // Not while something is being typed: redrawing would clear it. The next visit picks it up.
  if (tab === 'next' && view.contains(document.activeElement) && document.activeElement.matches('input, select')) return;
  const next = applyArrival(store.loadSettings(), arrival);
  if (!next) return;
  store.saveSettings(next);
  if (tab === 'next') render({ keepScroll: true });
}

// Days off and stars he told Claude instead of tapping here. His latest tap wins over anything older.
async function checkTold() {
  if (!cloud && !window.EP_SYNC_URL) return;
  const [told, stars_, picks] = await Promise.all(cloud ? [[], [], fetchTold('/api/events', PICK)] : ['exercise.day', 'exercise.star', PICK].map((t) => fetchTold(window.EP_SYNC_URL, t)));
  const s = store.loadSettings(), days = mergeDays(s.days, told), stars = mergeStars(s.stars, toldStars(stars_));
  const pick = latestPick([...picks, ...store.loadPicks()], localDay(new Date())), newPick = pick && pick.id !== latestPick(store.loadPicks(), localDay(new Date()))?.id;
  if (newPick) store.savePicks([...picks, ...store.loadPicks()].filter((e) => e.id === pick.id).slice(0, 1));
  if (!newPick && JSON.stringify([days, stars]) === JSON.stringify([mergeDays(s.days), s.stars ?? {}])) return;
  store.saveSettings({ ...s, days, stars });
  if (tab === 'next' && !document.activeElement?.matches('input, select')) render({ keepScroll: true });
}

function syncNote() {
  if (cloud) {
    const s = store.syncStatus();
    return s?.ok === false ? 'Not everything is saved online yet. It’s safe here and goes up when there’s a signal.' : 'Everything you log is saved online, and is on any device you sign in to.';
  }
  const s = window.EP_SYNC_URL && store.syncStatus();
  if (!window.EP_SYNC_URL) return 'Results live only on this phone. Export a backup now and then.';
  if (!s) return 'Results are sent to the Mac over Tailscale.';
  const time = new Date(s.at).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });
  return s.ok ? `All results sent to the Mac at ${time}.`
    : `Couldn't reach the Mac at ${time} (is Tailscale on?). Results are safe here and go next time.`;
}

if (!cloud) try { store.refileGyms(); } catch { /* no room: try again next time */ }

// The cloud copy: show what's here at once, then bring in what other devices did. Not signed in: only the sign-in page.
const tabs = document.getElementById('tabs');
function showWelcome() {
  tabs.hidden = true;
  view.replaceChildren(welcome(h, () => { tab = 'next'; startCloud(); }));
}
async function startCloud() {
  if (!me()) { showWelcome(); return; }
  tabs.hidden = false;
  const s = store.loadSettings();
  if (!s.myGyms) store.saveSettings({ ...s, place: undefined, myGyms: [], noTests: true }); // a new person
  if (!view.childElementCount || view.querySelector('.welcome')) render();
  await freshen();
}
async function freshen() {
  const got = await pull();
  if (got === 'out') { showWelcome(); return; }
  syncNow();
  sendSettings();
  checkTold();
  // Not over something being typed or a gym being filled in: it shows at the next redraw.
  if (got === true && !document.activeElement?.matches('input, select') && !document.querySelector('.gym-card')) render({ keepScroll: true });
}
let sending = 0;
if (cloud) addEventListener('settings-saved', () => { clearTimeout(sending); sending = setTimeout(sendSettings, 1000); });

if (cloud) startCloud();
else {
  render();
  reportStarted();
  syncNow();
  checkArrival();
  checkTold();
  checkBackup();
}
// Coming back to the app: send what's new, and on a new day show that day's tests (iOS keeps the page for days).
document.addEventListener('visibilitychange', () => {
  if (cloud && (document.hidden || !me())) { if (me()) sendSettings(); return; }
  if (document.hidden) return;
  if (shownDay !== localDay(new Date())) { lastSaved = {}; render(); }
  if (cloud) { freshen(); return; }
  syncNow();
  checkArrival();
  checkTold();
});
store.askPersist();
if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js');
