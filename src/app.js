import { AXES, PLACES, TESTS, testById } from './catalog.js';
import { e1rm, formatValue, isBetter, parseTime } from './measure.js';
import { DEFAULTS, localDay, placesFor, planSchedule } from './rotation.js';
import { benchmarkEvent } from './events.js';
import * as store from './store.js';
import { GROUPS, mountBody, muscleHeat } from './body.js';

const view = document.getElementById('view');
let tab = 'next';
// Slot -> test id, for "Pick another" on this visit only. Pins in Settings last.
const swapped = {};
let lastSaved = {};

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

function shortDate(d) {
  return new Date(d).toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' });
}

function render() {
  for (const b of document.querySelectorAll('#tabs button')) b.classList.toggle('on', b.dataset.tab === tab);
  if (tab === 'progress') bodyView().resume(); else body?.view.pause();
  view.replaceChildren(...{ next: renderNext, progress: renderProgress, settings: renderSettings }[tab]());
  window.scrollTo(0, 0);
}

document.getElementById('tabs').addEventListener('click', (e) => {
  const t = e.target.closest('button')?.dataset.tab;
  if (t) { tab = t; lastSaved = {}; render(); }
});

// ---------- Next ----------

function relDay(d) {
  const diff = Math.round((new Date(d).setHours(0, 0, 0, 0) - new Date().setHours(0, 0, 0, 0)) / 864e5);
  if (diff === 0) return 'Today';
  if (diff === 1) return 'Tomorrow';
  return `${shortDate(d)} (in ${diff} days)`;
}

function renderNext() {
  const settings = store.loadSettings();
  const events = store.loadEvents();
  const place = settings.place;
  const seg = h('div', { class: 'seg' },
    Object.entries(PLACES).map(([id, label]) =>
      h('button', { class: id === place ? 'on' : '', onclick: () => {
        const s = store.loadSettings(); s.place = id; store.saveSettings(s);
        for (const k in swapped) delete swapped[k];
        lastSaved = {};
        render();
      } }, label)));
  const plan = planSchedule({ tests: TESTS, events, settings, now: new Date() });
  const [today, ...ahead] = plan;
  const out = [];

  // What to train toward: the next exhausting test.
  const nextMax = plan.flatMap((d) => d.tests.map((p) => ({ ...p, date: d.date }))).find((p) => p.test.effort === 'max' && p.status !== 'done');
  if (nextMax) {
    out.push(h('div', { class: 'focus' }, h('div', { class: 'note' }, 'Next all-out test'),
      h('div', { class: 'focus-name' }, nextMax.test.name), h('div', {}, relDay(nextMax.date),
        relDay(nextMax.date) === 'Today' ? ' · do it last, after the other tests' : ' · come in rested: no hard training the 2 days before')));
  }

  out.push(h('h1', {}, "Today's tests"), seg);
  const inPlan = new Set(today.tests.map((p) => p.test.id));
  const here = today.tests.filter((p) => p.status === 'done' || placesFor(p.test, settings).includes(place));
  const elsewhere = today.tests.filter((p) => !here.includes(p));
  if (!today.tests.length) {
    out.push(h('p', { class: 'empty' }, ahead.length ? `Rest day. Next tests ${relDay(ahead[0].date).toLowerCase()}.` : 'Nothing scheduled.'));
  }
  here.forEach((pick, slot) => {
    let p = pick;
    if (swapped[slot] && pick.status !== 'done') p = { status: 'swapped', test: testById(swapped[slot]) };
    out.push(testCard(p, slot, place, settings, events, inPlan));
  });
  if (elsewhere.length) {
    const other = Object.entries(PLACES).find(([id]) => id !== place)?.[1] ?? '';
    out.push(h('p', { class: 'note' }, `Also today, at the ${other.toLowerCase()}: ${elsewhere.map((p) => p.test.name).join(', ')}.`));
  }
  if (ahead.length) {
    out.push(h('h2', {}, 'Coming up'), h('div', { class: 'prog' }, h('ul', { class: 'plan' }, ahead.slice(0, 8).map((d) => h('li', {},
      h('span', {}, relDay(d.date)),
      h('span', {}, d.tests.map((p, i) => [i ? ', ' : '', p.test.effort === 'max' ? h('b', {}, p.test.name) : p.test.name]))))),
      h('p', { class: 'note' }, 'Bold = all-out. The plan moves as you log, skip or miss days.')));
  }
  return out;
}

function statusLine(pick) {
  switch (pick.status) {
    case 'done': return h('div', { class: 'status due' }, 'Done today');
    case 'pinned': return h('div', { class: 'status due' }, 'Pinned in Settings');
    case 'due': return h('div', { class: 'status due' }, 'Due today');
    case 'overdue': return h('div', { class: 'status due' }, 'Overdue');
    case 'first': return h('div', { class: 'status due' }, 'First time: sets your baseline');
    case 'swapped': return h('div', { class: 'status' }, 'Your pick for today');
    default: return null;
  }
}

function testCard(pick, slot, place, settings, events, inPlan) {
  const test = pick.test;
  const card = h('section', { class: `card ${test.axis}` },
    h('div', { class: 'axis' }, AXES[test.axis], test.effort === 'max' ? ' · all-out, do it last' : ''));
  const history = events.filter((e) => e.test === test.id);
  const best = bestOf(test, history);
  card.append(
    h('div', { class: 'test-name' }, test.name),
    statusLine(pick),
    h('details', {}, h('summary', {}, best ? `How to run it · Best ${formatValue(test, best.value)}` : 'How to run it'), h('p', {}, test.how)),
  );
  if (pick.status === 'done') {
    const todays = history.filter((e) => localDay(e.at) === localDay(new Date())).at(-1);
    card.append(h('div', { class: 'saved' }, lastSaved[test.id] || `Logged ${formatValue(test, todays.value)}.`));
    return card;
  }
  card.append(entryForm(test, place));
  const others = TESTS.filter((t) => t.axis === test.axis && !inPlan.has(t.id) && placesFor(t, settings).includes(place));
  card.append(h('div', { class: 'links' },
    others.length
      ? h('select', { 'aria-label': 'Pick another test', style: 'width:auto;font-size:14px;padding:4px', onchange: (e) => {
          if (e.target.value) { swapped[slot] = e.target.value; render(); }
        } }, h('option', { value: '' }, 'Pick another…'), others.map((t) => h('option', { value: t.id }, t.name)))
      : h('span'),
    pick.status === 'pinned' || pick.status === 'swapped' ? h('span') : h('button', { onclick: () => {
      const s = store.loadSettings(); s.skips = { ...s.skips, [test.id]: localDay(new Date()) }; store.saveSettings(s);
      render();
    } }, 'Skip today'),
  ));
  return card;
}

function numberInput(name, label, attrs = {}) {
  return h('label', { class: 'f' }, label, h('input', { name, type: 'number', inputmode: 'decimal', step: 'any', min: '0', ...attrs }));
}

function entryForm(test, place) {
  const form = h('form', { autocomplete: 'off' });
  const calc = h('div', { class: 'calc' });
  if (test.kind === 'time') {
    form.append(h('div', { class: 'row' }, numberInput('min', 'Minutes', { inputmode: 'numeric', step: '1' }), numberInput('sec', 'Seconds (e.g. 05.3)')));
  } else if (test.kind === 'hold') {
    form.append(h('div', { class: 'row' }, numberInput('weight', 'Each dumbbell (lb)'), numberInput('value', 'Seconds')));
  } else if (test.kind === 'e1rm') {
    form.append(
      h('div', { class: 'row' }, numberInput('weight', 'Weight (lb)'), numberInput('reps', 'Reps', { value: '5', inputmode: 'numeric', step: '1' })),
      h('div', { class: 'row' }, h('label', { class: 'f' }, 'Reps you had left',
        h('select', { name: 'rir' }, h('option', { value: '1' }, '1'), h('option', { value: '2', selected: true }, '2')))),
      calc,
    );
  } else {
    const label = { reps: 'Reps', seconds: 'Seconds', meters: 'Meters', number: { in: 'Inches', mi: 'Miles', kg: 'Kilograms' }[test.unit] ?? test.unit }[test.kind];
    form.append(h('div', { class: 'row' }, numberInput('value', label, test.kind === 'reps' ? { inputmode: 'numeric', step: '1' } : {})));
  }
  const btn = h('button', { class: 'primary', type: 'submit', disabled: true }, 'Log result');
  form.append(btn);

  const read = () => {
    const f = Object.fromEntries(new FormData(form));
    if (test.kind === 'time') {
      const sec = parseTime(`${f.min || 0}:${f.sec || ''}`);
      const ok = f.sec !== '' && sec > 0 && Number(f.sec) < 60;
      return ok ? { value: sec, inputs: {} } : null;
    }
    if (test.kind === 'e1rm') {
      const w = Number(f.weight), r = Number(f.reps), rir = Number(f.rir);
      if (!(w > 0 && r >= 1 && r <= 10)) return null;
      return { value: Math.round(e1rm(w, r, rir) * 10) / 10, inputs: { weight_lb: w, reps: r, reps_in_reserve: rir } };
    }
    const v = Number(f.value);
    if (test.kind === 'hold') {
      const w = Number(f.weight);
      return w > 0 && v > 0 ? { value: v, inputs: { weight_lb: w } } : null;
    }
    return f.value !== '' && v > 0 ? { value: v, inputs: {} } : null;
  };
  form.addEventListener('input', () => {
    const r = read();
    btn.disabled = !r;
    if (test.kind === 'e1rm') calc.textContent = r ? `Estimated 1-rep max: ${Math.round(r.value)} lb` : '';
  });
  form.addEventListener('submit', (e) => {
    e.preventDefault();
    const r = read();
    if (!r) return;
    const before = bestOf(test, store.loadEvents().filter((x) => x.test === test.id));
    store.addEvent(benchmarkEvent({ test, place, value: r.value, inputs: r.inputs, at: new Date() }));
    syncNow();
    const pb = !before || isBetter(test, r.value, before.value);
    for (const k in swapped) delete swapped[k];
    lastSaved[test.id] = `Saved ${formatValue(test, r.value)}.${pb ? ' New personal best.' : ` Best is ${formatValue(test, before.value)}.`}`;
    render();
  });
  return form;
}

// ---------- Progress ----------

function bestOf(test, history) {
  let best = null;
  for (const e of history) if (!best || isBetter(test, e.value, best.value)) best = e;
  return best;
}

function sparkline(test, history) {
  const W = 300, H = 44, P = 4;
  const vals = history.map((e) => e.value);
  const lo = Math.min(...vals), hi = Math.max(...vals);
  const span = hi - lo || 1;
  const pts = vals.map((v, i) => {
    const x = vals.length === 1 ? W / 2 : P + (i * (W - 2 * P)) / (vals.length - 1);
    // Up is always better on the chart, so a faster row climbs too.
    const n = (v - lo) / span;
    const y = H - P - (test.lowerIsBetter ? 1 - n : n) * (H - 2 * P);
    return [x, vals.length === 1 ? H / 2 : y];
  });
  const ns = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(ns, 'svg');
  svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
  svg.setAttribute('preserveAspectRatio', 'none');
  const color = `var(--${test.axis})`;
  if (pts.length > 1) {
    const line = document.createElementNS(ns, 'polyline');
    line.setAttribute('points', pts.map((p) => p.join(',')).join(' '));
    line.setAttribute('fill', 'none');
    line.setAttribute('stroke', color);
    line.setAttribute('stroke-width', '2');
    line.setAttribute('vector-effect', 'non-scaling-stroke');
    svg.append(line);
  }
  for (const [x, y] of pts) {
    const c = document.createElementNS(ns, 'circle');
    c.setAttribute('cx', x); c.setAttribute('cy', y); c.setAttribute('r', '3'); c.setAttribute('fill', color);
    svg.append(c);
  }
  return svg;
}

// ---------- Body (Progress tab) ----------
// One WebGL view kept across renders; paused off this tab.
let body = null, focus = null;
function bodyView() {
  if (!body) {
    const stage = h('div', { class: 'stage' });
    const views = h('div', { class: 'views' }, ['front', 'back'].map((v) => h('button', { onclick: () => body.view.turn(v) }, v === 'front' ? 'Front' : 'Back')));
    const panel = h('div', { class: 'muscle' });
    stage.append(views);
    body = { el: h('div', { class: 'body' }, stage, panel), panel };
    body.view = mountBody(stage, { onSelect: (g) => { focus = g; renderMuscle(); } });
  }
  return body.view;
}

function renderMuscle() {
  const events = store.loadEvents();
  const { panel } = body;
  if (!focus) {
    panel.replaceChildren(h('p', { class: 'note' }, 'Tap a muscle to see the tests that work it. Muscles glow brighter the more recently your tests worked them, fading over 6 weeks.'));
    return;
  }
  const role = ['', 'minor', 'secondary', 'primary'];
  const tests = TESTS.filter((t) => t.muscles?.[focus]).sort((a, b) => b.muscles[focus] - a.muscles[focus]);
  panel.replaceChildren(h('div', { class: 'mname' }, GROUPS[focus]), h('ul', {}, tests.map((t) => {
    const last = events.filter((e) => e.test === t.id).sort((a, b) => Date.parse(b.at) - Date.parse(a.at))[0];
    return h('li', {}, h('span', {}, h('b', {}, t.name), ` · ${role[t.muscles[focus]]}`),
      h('span', { class: 'dim' }, last ? `${formatValue(t, last.value)} · ${shortDate(last.at)}` : 'not tested yet'));
  })));
}

function renderProgress() {
  const events = store.loadEvents();
  bodyView().setHeat(muscleHeat(TESTS, events));
  renderMuscle();
  const out = [h('h1', {}, 'Progress'), body.el];
  for (const [axis, label] of Object.entries(AXES)) {
    out.push(h('h2', {}, label));
    const tests = TESTS.filter((t) => t.axis === axis && events.some((e) => e.test === t.id));
    if (!tests.length) { out.push(h('p', { class: 'empty' }, 'No results yet.')); continue; }
    for (const test of tests) {
      const history = events.filter((e) => e.test === test.id).sort((a, b) => Date.parse(a.at) - Date.parse(b.at));
      const best = bestOf(test, history);
      out.push(h('div', { class: 'prog' },
        h('div', { class: 'top' }, h('span', {}, test.name), h('span', { class: 'best' }, formatValue(test, best.value))),
        sparkline(test, history),
        h('ul', {}, history.slice().reverse().slice(0, 8).map((e) => h('li', {},
          h('span', {}, `${shortDate(e.at)} · ${PLACES[e.place] ?? e.place}`),
          h('span', {}, formatValue(test, e.value), ' ', deleteButton(e.id)),
        ))),
      ));
    }
  }
  return out;
}

function deleteButton(id) {
  const b = h('button', { 'aria-label': 'Delete result' }, '✕');
  b.addEventListener('click', () => {
    if (b.classList.contains('armed')) { store.deleteEvent(id); syncNow(); render(); return; }
    b.classList.add('armed'); b.textContent = 'Delete?';
    setTimeout(() => { b.classList.remove('armed'); b.textContent = '✕'; }, 3000);
  });
  return b;
}

// ---------- Settings ----------

function renderSettings() {
  const settings = store.loadSettings();
  const save = () => store.saveSettings(settings);
  const choice = (label, key, def, values, fmt) => h('div', { class: 'set' }, h('label', { class: 'f' }, label,
    h('select', { onchange: (e) => { settings[key] = Number(e.target.value); save(); } },
      values.map((v) => h('option', { value: v, selected: (settings[key] ?? def) === v }, fmt(v))))));
  const out = [h('h1', {}, 'Settings'), h('h2', {}, 'Schedule'),
    choice('Tests per test day', 'testsPerDay', DEFAULTS.testsPerDay, [1, 2, 3], (v) => String(v)),
    choice('Days between test days', 'testDayGapDays', DEFAULTS.testDayGapDays, [1, 2, 3, 4, 5, 7], (v) => (v === 7 ? '7 (weekly)' : String(v))),
    choice('Weeks between repeats of an all-out test', 'maxGapWeeks', DEFAULTS.maxGapWeeks, [4, 5, 6, 8], (v) => String(v)),
    h('p', { class: 'note' }, 'Low-fatigue tests (dead hang, trap bar set of 5, farmer hold, broad jump, rate-20 row) come round weekly.'),
    h('h2', {}, 'Pinned test'),
    h('p', { class: 'note' }, 'A pinned test stays front and center until you unpin it.')];
  for (const [axis, label] of Object.entries(AXES)) {
    out.push(h('div', { class: 'set' }, h('label', { class: 'f' }, label,
      h('select', { onchange: (e) => { settings.pins = { ...settings.pins, [axis]: e.target.value || undefined }; save(); } },
        h('option', { value: '' }, 'None (use the rotation)'),
        TESTS.filter((t) => t.axis === axis).map((t) => h('option', { value: t.id, selected: settings.pins?.[axis] === t.id }, t.name))))));
  }
  out.push(h('h2', {}, 'Where each test can be done'));
  for (const test of TESTS) {
    out.push(h('div', { class: 'set' }, h('div', { class: 'name' }, test.name),
      h('div', { class: 'checks' }, Object.entries(PLACES).map(([pid, plabel]) => h('label', {},
        h('input', { type: 'checkbox', checked: placesFor(test, settings).includes(pid), onchange: (e) => {
          const cur = new Set(placesFor(test, settings));
          if (e.target.checked) cur.add(pid); else cur.delete(pid);
          settings.places = { ...settings.places, [test.id]: Object.keys(PLACES).filter((p) => cur.has(p)) };
          save();
        } }), plabel)))));
  }
  out.push(h('h2', {}, 'Backup'),
    h('p', { class: 'note', id: 'sync-note' }, syncNote()),
    h('div', { class: 'row' },
      h('button', { class: 'primary', onclick: exportData }, 'Export'),
      h('label', { class: 'primary', style: 'text-align:center;display:block;width:100%;font-weight:700;padding:14px;border-radius:12px;background:var(--line)' },
        'Import', h('input', { type: 'file', accept: 'application/json,.json', style: 'display:none', onchange: importData }))),
    h('p', { class: 'note', id: 'backup-msg' }));
  return out;
}

async function exportData() {
  const data = JSON.stringify({ exported: new Date().toISOString(), events: store.loadEvents(), settings: store.loadSettings() }, null, 1);
  const file = new File([data], `exercise-progression-${localDay(new Date())}.json`, { type: 'application/json' });
  if (navigator.canShare?.({ files: [file] })) {
    try { await navigator.share({ files: [file] }); return; } catch { /* cancelled: fall through to download */ }
  }
  const a = h('a', { href: URL.createObjectURL(file), download: file.name });
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

async function importData(e) {
  const msg = document.getElementById('backup-msg');
  try {
    const parsed = JSON.parse(await e.target.files[0].text());
    const { events, added } = store.mergeEvents(store.loadEvents(), parsed.events ?? []);
    store.saveEvents(events);
    syncNow();
    msg.textContent = `Imported ${added} new result${added === 1 ? '' : 's'}.`;
  } catch {
    msg.textContent = 'That file is not an export from this app.';
  }
}

// The iPhone app sets EP_SYNC_URL (the Mac's event store over Tailscale); in a browser there is no sync.
function syncNow() {
  if (!window.EP_SYNC_URL) return;
  store.sync(window.EP_SYNC_URL).then(() => { if (tab === 'settings') document.querySelector('#sync-note')?.replaceChildren(syncNote()); });
}

function syncNote() {
  const s = window.EP_SYNC_URL && store.syncStatus();
  if (!window.EP_SYNC_URL) return 'Results live only on this phone. Export a backup now and then.';
  if (!s) return 'Results are sent to the Mac over Tailscale.';
  const time = new Date(s.at).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });
  return s.ok ? `All results sent to the Mac at ${time}.`
    : `Couldn't reach the Mac at ${time} (is Tailscale on?). Results are safe here and go next time.`;
}

render();
syncNow();
document.addEventListener('visibilitychange', () => { if (!document.hidden) syncNow(); });
store.askPersist();
if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js');
