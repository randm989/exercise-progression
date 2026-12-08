import { AXES, PLACES, TESTS, testById } from './catalog.js';
import { e1rm, formatValue, isBetter, parseTime } from './measure.js';
import { DEFAULTS, localDay, placesFor, planSchedule } from './rotation.js';
import { benchmarkEvent } from './events.js';
import { prescribe } from './prescribe.js';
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

// Line icons (lucide shapes), drawn in the text color.
const ICONS = {
  chevron: '<path d="m9 18 6-6-6-6"/>',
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
  const diff = daysUntil(d);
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
    out.push(h('h2', {}, 'Coming up'), h('div', { class: 'list' }, h('ul', { class: 'plan' }, ahead.slice(0, 8).map((d) => {
      const n = daysUntil(d.date);
      return h('li', {},
        h('div', { class: 'when' }, h('b', {}, shortDate(d.date)), h('span', {}, n === 1 ? 'Tomorrow' : `In ${n} days`)),
        h('div', { class: 'what' }, d.tests.map((p) => h('div', {}, p.test.name, p.test.effort === 'max' ? h('span', { class: 'tag' }, 'all-out') : null))));
    }))),
      h('p', { class: 'note' }, 'The plan moves as you log, skip or miss days'));
  }
  return out;
}

function statusLine(pick) {
  switch (pick.status) {
    case 'done': return h('div', { class: 'status done' }, 'Done today');
    case 'pinned': return h('div', { class: 'status' }, 'Pinned in Settings');
    case 'due': return h('div', { class: 'status' }, 'Due today');
    case 'overdue': return h('div', { class: 'status' }, 'Overdue');
    case 'first': return h('div', { class: 'status' }, 'First time, sets your baseline');
    case 'swapped': return h('div', { class: 'status' }, 'Your pick for today');
    default: return null;
  }
}

function testCard(pick, slot, place, settings, events, inPlan) {
  const test = pick.test;
  const card = h('section', { class: `card ${test.axis}` },
    h('div', { class: 'axis' }, h('span', { class: `dot ${test.axis}` }), AXES[test.axis],
      test.effort === 'max' ? h('span', { class: 'allout' }, '· All-out, do it last') : null));
  const history = events.filter((e) => e.test === test.id);
  const best = bestOf(test, history);
  card.append(
    h('div', { class: 'test-name' }, test.name),
    statusLine(pick),
    h('details', { class: 'how' }, h('summary', {}, icon('chevron'), 'How to run it',
      best ? [' · Best ', h('span', { class: 'fig' }, formatValue(test, best.value))] : null), h('p', {}, test.how)),
  );
  if (pick.status === 'done') {
    const todays = history.filter((e) => localDay(e.at) === localDay(new Date())).at(-1);
    card.append(lastSaved[test.id] || h('div', { class: 'saved' }, 'Logged', h('span', { class: 'fig' }, formatValue(test, todays.value))));
    return card;
  }
  card.append(entryForm(test, place, prescribe(test, history)));
  const others = TESTS.filter((t) => t.axis === test.axis && !inPlan.has(t.id) && placesFor(t, settings).includes(place));
  card.append(h('div', { class: 'links' },
    others.length
      ? h('select', { class: 'quiet', 'aria-label': 'Pick another test', onchange: (e) => {
          if (e.target.value) { swapped[slot] = e.target.value; render(); }
        } }, h('option', { value: '' }, 'Pick another test'), others.map((t) => h('option', { value: t.id }, t.name)))
      : h('span'),
    pick.status === 'pinned' || pick.status === 'swapped' ? h('span') : h('button', { onclick: () => {
      const s = store.loadSettings(); s.skips = { ...s.skips, [test.id]: localDay(new Date()) }; store.saveSettings(s);
      render();
    } }, 'Skip today'),
  ));
  return card;
}

function numberInput(name, label, attrs = {}) {
  return h('label', { class: 'f' }, label, h('input', { name, type: 'number', inputmode: 'decimal', step: 'any', min: '0', placeholder: '0', ...attrs }));
}

// rx: today's prescribed weight (src/prescribe.js), or null before a baseline. With one, the weight isn't asked.
function entryForm(test, place, rx) {
  const form = h('form', { autocomplete: 'off' });
  if (rx) {
    form.append(h('div', { class: 'rx' },
      h('div', { class: 'rx-load' }, h('span', { class: 'fig' }, rx.reps ? `${rx.reps} × ${rx.weight}` : String(rx.weight)),
        h('small', {}, rx.reps && !test.perHand ? 'lb' : 'lb each hand')),
      h('div', { class: 'rx-why' }, rx.why)));
  } else if (test.kind === 'e1rm') {
    form.append(h('p', { class: 'rx-why' }, `Baseline: warm up, then pick ${test.perHand ? 'dumbbells' : 'a weight'} you can lift 5 times with 1 or 2 left. From then on the app sets the weight.`));
  } else if (test.kind === 'hold') {
    form.append(h('p', { class: 'rx-why' }, 'Baseline: pick dumbbells you can hold for about a minute. The app keeps that weight from then on.'));
  }
  const calc = h('div', { class: 'calc' });
  if (test.kind === 'time') {
    form.append(h('div', { class: 'row' }, numberInput('min', 'Minutes', { inputmode: 'numeric', step: '1' }), numberInput('sec', 'Seconds (e.g. 05.3)')));
  } else if (test.kind === 'hold') {
    form.append(rx
      ? h('div', { class: 'row' }, numberInput('value', 'Seconds'))
      : h('div', { class: 'row' }, numberInput('weight', 'Each dumbbell (lb)'), numberInput('value', 'Seconds')));
  } else if (test.kind === 'e1rm') {
    form.append(
      h('div', { class: 'row' },
        rx ? null : numberInput('weight', test.perHand ? 'Each dumbbell (lb)' : 'Weight (lb)'),
        numberInput('reps', 'Reps done', { value: '5', inputmode: 'numeric', step: '1' }),
        h('label', { class: 'f' }, 'Reps you had left',
          h('select', { name: 'rir' }, h('option', { value: '1' }, '1'), h('option', { value: '2', selected: true }, '2'),
            rx ? h('option', { value: '3' }, '3 or more') : null))),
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
      const w = rx ? rx.weight : Number(f.weight), r = Number(f.reps), rir = Number(f.rir);
      if (!(w > 0 && r >= 1 && r <= 10)) return null;
      return { value: Math.round(e1rm(w, r, rir) * 10) / 10, inputs: { weight_lb: w, reps: r, reps_in_reserve: rir, ...(rx ? { prescribed: true } : {}) } };
    }
    const v = Number(f.value);
    if (test.kind === 'hold') {
      const w = rx ? rx.weight : Number(f.weight);
      return w > 0 && v > 0 ? { value: v, inputs: { weight_lb: w, ...(rx ? { prescribed: true } : {}) } } : null;
    }
    return f.value !== '' && v > 0 ? { value: v, inputs: {} } : null;
  };
  form.addEventListener('input', () => {
    const r = read();
    btn.disabled = !r;
    if (test.kind === 'e1rm') calc.textContent = r ? `Estimated 1-rep max: ${Math.round(r.value)} lb${test.perHand ? ' each' : ''}` : '';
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
    lastSaved[test.id] = h('div', { class: 'saved' }, 'Saved', h('span', { class: 'fig' }, formatValue(test, r.value)),
      pb ? h('span', { class: 'pb' }, before ? 'New personal best' : 'Baseline set') : h('span', { class: 'was' }, `Best ${formatValue(test, before.value)}`));
    render();
  });
  form.dispatchEvent(new Event('input')); // a prescribed set is ready to log as is
  return form;
}

// ---------- Progress ----------

function bestOf(test, history) {
  let best = null;
  for (const e of history) if (!best || isBetter(test, e.value, best.value)) best = e;
  return best;
}

function sparkline(test, history) {
  const W = 300, H = 40, P = 4;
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
  // A quiet baseline at the first result, the trend in the axis color, and the latest result marked.
  const base = document.createElementNS(ns, 'line');
  base.setAttribute('x1', P); base.setAttribute('x2', W - P); base.setAttribute('y1', pts[0][1]); base.setAttribute('y2', pts[0][1]);
  base.setAttribute('stroke', 'var(--line-strong)'); base.setAttribute('stroke-dasharray', '2 4'); base.setAttribute('vector-effect', 'non-scaling-stroke');
  const line = document.createElementNS(ns, 'polyline');
  line.setAttribute('points', pts.map((p) => p.join(',')).join(' '));
  line.setAttribute('fill', 'none');
  line.setAttribute('stroke', color);
  line.setAttribute('stroke-width', '2');
  line.setAttribute('stroke-linejoin', 'round');
  line.setAttribute('vector-effect', 'non-scaling-stroke');
  svg.append(base, line);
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
      body.view.turn(v);
    } }, v === 'front' ? 'Front' : 'Back')));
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
    panel.replaceChildren(h('p', { class: 'note' }, 'Tap a muscle to see the tests that work it. Brighter means a test worked it more recently, fading over 6 weeks.'));
    return;
  }
  const role = ['', 'minor', 'secondary', 'primary'];
  const tests = TESTS.filter((t) => t.muscles?.[focus]).sort((a, b) => b.muscles[focus] - a.muscles[focus]);
  panel.replaceChildren(h('div', { class: 'mname' }, GROUPS[focus]), h('ul', {}, tests.map((t) => {
    const last = events.filter((e) => e.test === t.id).sort((a, b) => Date.parse(b.at) - Date.parse(a.at))[0];
    return h('li', {}, h('span', {}, t.name, h('span', { class: 'role' }, role[t.muscles[focus]])),
      last ? h('span', { class: 'dim' }, `${formatValue(t, last.value)} · ${shortDate(last.at)}`) : h('span', { class: 'dim untested' }, 'Not tested yet'));
  })));
}

function renderProgress() {
  const events = store.loadEvents();
  bodyView().setHeat(muscleHeat(TESTS, events));
  renderMuscle();
  const out = [h('h1', {}, 'Progress'), body.el];
  for (const [axis, label] of Object.entries(AXES)) {
    out.push(h('h2', {}, h('span', { class: `dot ${axis}` }), label));
    const tests = TESTS.filter((t) => t.axis === axis && events.some((e) => e.test === t.id));
    if (!tests.length) { out.push(h('p', { class: 'empty' }, 'No results yet.')); continue; }
    for (const test of tests) {
      const history = events.filter((e) => e.test === test.id).sort((a, b) => Date.parse(a.at) - Date.parse(b.at));
      const best = bestOf(test, history);
      const first = history[0], last = history.at(-1);
      out.push(h('div', { class: 'prog' },
        h('div', { class: 'top' }, h('span', { class: 'name' }, test.name), bestFigure(test, best.value)),
        h('div', { class: 'change' }, history.length > 1 ? changeLine(test, first, last) : `First result ${shortDate(first.at)}`),
        history.length > 1 ? sparkline(test, history) : null,
        h('details', {}, h('summary', {}, icon('chevron'), history.length === 1 ? 'History' : `${history.length} results`),
          h('ul', {}, history.slice().reverse().map((e) => h('li', {},
            h('span', {}, `${shortDate(e.at)} · ${PLACES[e.place] ?? e.place}`),
            h('span', { class: 'v' }, formatValue(test, e.value), deleteButton(e.id)),
          )))),
      ));
    }
  }
  return out;
}

// The best result as a monitor-style figure, its unit set smaller beside it.
function bestFigure(test, value) {
  const text = formatValue(test, value);
  const m = text.match(/^([\d.:]+)\s*(.*)$/);
  return h('span', { class: 'best fig' }, m ? m[1] : text, m?.[2] ? h('small', {}, m[2]) : null);
}

// "+17 s since Nov 10", "7.3 s faster since Nov 7": the change from the first result, and what it compares to.
function changeLine(test, first, last) {
  const d = last.value - first.value;
  const better = isBetter(test, last.value, first.value);
  const since = ` since ${shortDate(first.at)}`;
  if (d === 0) return `Same as ${shortDate(first.at)}`;
  let text;
  if (test.kind === 'time') text = `${Math.abs(d).toFixed(1)} s ${d < 0 ? 'faster' : 'slower'}`;
  else {
    const unit = formatValue(test, Math.abs(d)).replace(/^[\d.]+\s*/, '').replace(/ e1RM( each)?/, '');
    text = `${d > 0 ? '+' : '−'}${Math.round(Math.abs(d) * 10) / 10} ${unit}`;
  }
  return [h('span', { class: better ? 'up' : '' }, text), since];
}

function deleteButton(id) {
  const b = h('button', { 'aria-label': 'Delete result' }, icon('x'));
  b.addEventListener('click', () => {
    if (b.classList.contains('armed')) { store.deleteEvent(id); syncNow(); render(); return; }
    b.classList.add('armed'); b.replaceChildren('Delete');
    setTimeout(() => { b.classList.remove('armed'); b.replaceChildren(icon('x')); }, 3000);
  });
  return b;
}

// ---------- Settings ----------

function renderSettings() {
  const settings = store.loadSettings();
  const save = () => store.saveSettings(settings);
  const choice = (label, key, def, values, fmt) => h('label', { class: 'set' }, h('span', { class: 'name' }, label),
    h('select', { onchange: (e) => { settings[key] = Number(e.target.value); save(); } },
      values.map((v) => h('option', { value: v, selected: (settings[key] ?? def) === v }, fmt(v)))));
  const out = [h('h1', {}, 'Settings'), h('h2', {}, 'Schedule'),
    h('div', { class: 'group' },
      choice('Tests per test day', 'testsPerDay', DEFAULTS.testsPerDay, [1, 2, 3], (v) => String(v)),
      choice('Days between test days', 'testDayGapDays', DEFAULTS.testDayGapDays, [1, 2, 3, 4, 5, 7], (v) => (v === 7 ? '7, weekly' : String(v))),
      choice('Weeks between repeats of an all-out test', 'maxGapWeeks', DEFAULTS.maxGapWeeks, [4, 5, 6, 8], (v) => String(v))),
    h('p', { class: 'note' }, 'Low-fatigue tests (dead hang, trap bar and dumbbell bench sets of 5, farmer hold, broad jump, rate-20 row) come round weekly.'),
    h('h2', {}, 'Pinned test')];
  out.push(h('div', { class: 'group' }, Object.entries(AXES).map(([axis, label]) => h('label', { class: 'set' }, h('span', { class: 'name' }, label),
    h('select', { onchange: (e) => { settings.pins = { ...settings.pins, [axis]: e.target.value || undefined }; save(); } },
      h('option', { value: '' }, 'Rotation'),
      TESTS.filter((t) => t.axis === axis).map((t) => h('option', { value: t.id, selected: settings.pins?.[axis] === t.id }, t.name)))))),
  h('p', { class: 'note' }, 'A pinned test stays front and center until you unpin it.'));
  out.push(h('h2', {}, 'Where each test can be done'));
  const where = h('div', { class: 'group' });
  out.push(where);
  for (const test of TESTS) {
    where.append(h('div', { class: 'set' }, h('div', { class: 'name' }, test.name),
      h('div', { class: 'checks' }, Object.entries(PLACES).map(([pid, plabel]) => h('label', { class: 'chip' },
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
      h('label', { class: 'secondary', role: 'button' },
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
