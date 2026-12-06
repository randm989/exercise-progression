// Character-sheet prototype. Sample data only; nothing is saved.
import * as THREE from './vendor/three.module.min.js';

const LEVEL_COLORS = ['#4a5566', '#9aa5b1', '#4cc38a', '#3f8ef0', '#a259f0', '#f0a030'];
const LEVEL_NAMES = ['Untested', 'Lv 1', 'Lv 2', 'Lv 3', 'Lv 4', 'Lv 5'];

const GROUPS = {
  chest: 'Chest', frontDelts: 'Front shoulders', rearDelts: 'Rear shoulders', upperBack: 'Upper back', lats: 'Lats',
  lowerBack: 'Lower back', abs: 'Abs', biceps: 'Biceps', triceps: 'Triceps', forearms: 'Forearms and grip',
  glutes: 'Glutes', quads: 'Quads', hamstrings: 'Hamstrings', calves: 'Calves',
};

// value: your best. cuts: the value at the start of levels 2..5 (in display units). personal: level vs your own first result.
const TESTS = [
  { id: 'pull', axis: 'strength', name: 'Strict pull-ups', unit: 'reps', best: 9, cuts: [3, 7, 12, 17], muscles: { lats: 3, rearDelts: 3, upperBack: 2, biceps: 2, forearms: 1, abs: 1 } },
  { id: 'chin', axis: 'strength', name: 'Strict chin-ups', unit: 'reps', best: 11, cuts: [4, 8, 13, 18], muscles: { lats: 3, biceps: 3, upperBack: 2, rearDelts: 2, forearms: 1 } },
  { id: 'trap', axis: 'strength', name: 'Trap bar set of 5', unit: 'lb e1RM', best: 340, cuts: [225, 300, 375, 450], muscles: { quads: 3, glutes: 3, hamstrings: 2, lowerBack: 2, upperBack: 1, forearms: 1 } },
  { id: 'jump', axis: 'strength', name: 'Standing broad jump', unit: 'in', best: 84, cuts: [72, 88, 98, 108], personal: true, muscles: { glutes: 3, quads: 3, hamstrings: 2, calves: 2 } },
  { id: 'hang', axis: 'strength', name: 'Dead hang', unit: 's', best: 58, fade: { state: 'fading', text: 'Fading · retest by Dec 12 to hold this step' }, cuts: [30, 50, 75, 100], personal: true, muscles: { forearms: 3, lats: 2, upperBack: 1 } },
  { id: 'farmer', axis: 'strength', name: 'Farmer hold, 70 lb', unit: 's', best: 45, fade: { state: 'rusted', lost: 1, text: 'Rusted 1 step · 4 weeks since last test. One test brings it back' }, cuts: [30, 50, 70, 90], personal: true, muscles: { forearms: 3, upperBack: 2, abs: 1, lowerBack: 1 } },
  { id: 'fah', axis: 'strength', name: 'Flexed-arm hang', unit: 's', best: 32, cuts: [10, 25, 40, 55], personal: true, muscles: { biceps: 3, lats: 3, forearms: 2, upperBack: 2 } },
  { id: 'r2k', axis: 'stamina', name: '2k row', unit: 'time', best: 462.0, cuts: [516, 490, 454, 432], lower: true, muscles: { quads: 3, glutes: 3, hamstrings: 2, lats: 2, upperBack: 2, lowerBack: 2, biceps: 1, abs: 1, calves: 1 } },
  { id: 'r500', axis: 'stamina', name: '500m row', unit: 'time', best: 96.0, cuts: [112, 104, 97, 92], lower: true, muscles: { quads: 3, glutes: 3, hamstrings: 2, lats: 2, upperBack: 2 } },
  { id: 'r5k', axis: 'stamina', name: '5k row', unit: 'time', best: 1240, cuts: [1380, 1300, 1230, 1170], lower: true, muscles: { quads: 3, glutes: 3, hamstrings: 2, lats: 2, lowerBack: 2 } },
  { id: 'r30', axis: 'stamina', name: '30 minute row', unit: 'm', best: 7350, cuts: [6400, 6900, 7500, 8000], muscles: { quads: 3, glutes: 3, hamstrings: 2, lats: 2, upperBack: 2 } },
  { id: 'r1m', axis: 'stamina', name: '1 minute row', unit: 'm', best: 310, cuts: [280, 315, 345, 370], muscles: { quads: 3, glutes: 3, lats: 2, upperBack: 2 } },
  { id: 'run', axis: 'stamina', name: '12 minute run', unit: 'mi', best: 1.5, cuts: [1.3, 1.45, 1.6, 1.75], muscles: { calves: 3, quads: 3, glutes: 2, hamstrings: 2 } },
];

const fmt = (t, v) => t.unit === 'time'
  ? `${Math.floor(v / 60)}:${(v % 60).toFixed(1).padStart(4, '0')}`
  : t.unit === 'mi' ? `${v.toFixed(2)} mi` : `${Math.round(v)} ${t.unit}`;
const better = (t, a, b) => (t.lower ? a < b : a > b);

function levelOf(t, v = t.best) {
  let lv = 1;
  t.cuts.forEach((c, i) => { if (t.lower ? v <= c : v >= c) lv = i + 2; });
  return lv;
}
function progress(t) {
  const lv = levelOf(t);
  if (lv === 5) return { lv, frac: 1, toGo: null };
  const lo = lv === 1 ? (t.lower ? t.cuts[0] * 1.15 : t.cuts[0] * 0.6) : t.cuts[lv - 2];
  const hi = t.cuts[lv - 1];
  const frac = Math.max(0, Math.min(1, (t.best - lo) / (hi - lo)));
  const gap = Math.abs(hi - t.best);
  const toGo = t.unit === 'time' ? `${gap.toFixed(1)} s faster` : t.unit === 'mi' ? `${gap.toFixed(2)} mi more` : `${Math.ceil(gap)} ${t.unit} more`;
  const step = Math.min(3, Math.floor(frac * 4)); // 0..3 within the level
  const nextStep = lo + ((step + 1) / 4) * (hi - lo);
  return { lv, frac, toGo, next: hi, step, nextStep };
}
const SUB = ['I', 'II', 'III', 'IV'];
function pips(t, p = progress(t)) {
  const lost = t.fade?.lost ?? 0;
  const col = LEVEL_COLORS[Math.min(5, p.lv + 1)];
  return `<div class="pips">${[0, 1, 2, 3].map((i) => {
    const filled = i <= p.step && p.lv < 5;
    const rust = filled && i > p.step - lost;
    return `<i class="${rust ? 'rust' : ''}" style="${filled && !rust ? `background:${col}` : ''}"></i>`;
  }).join('')}</div>`;
}
const stepToGo = (t, p) => {
  const gap = Math.abs(p.nextStep - t.best);
  if (t.unit === 'time') return `${gap.toFixed(1)} s`;
  if (t.unit === 'mi') return `${gap.toFixed(2)} mi`;
  const n = Math.max(1, Math.ceil(gap));
  const u = t.unit.replace(' e1RM', '');
  return `${n} ${n === 1 && u === 'reps' ? 'rep' : u}`;
};
const badge = (t, lv = levelOf(t)) =>
  `<span class="lv${t.personal ? ' p' : ''}${t.fade ? ' ' + t.fade.state : ''}" style="background:${LEVEL_COLORS[lv]}">${LEVEL_NAMES[lv]}${lv < 5 ? '·' + SUB[progress(t).step - (t.fade?.lost ?? 0)] : ''}</span>`;

function groupLevel(g) {
  let lv = 0;
  for (const t of TESTS) if ((t.muscles[g] ?? 0) >= 2) lv = Math.max(lv, levelOf(t));
  return lv;
}
function axisLevel(axis) {
  const ts = TESTS.filter((t) => t.axis === axis);
  return ts.reduce((s, t) => s + levelOf(t), 0) / ts.length;
}

// ---------- header, quest, attributes ----------

function renderHeader() {
  document.getElementById('chip-str').textContent = `STR ${axisLevel('strength').toFixed(1)}`;
  document.getElementById('chip-sta').textContent = `STA ${axisLevel('stamina').toFixed(1)}`;
  const t = TESTS.find((x) => x.id === 'r2k');
  const p = progress(t);
  document.getElementById('quest').innerHTML = `
    <div class="label">Current quest · all-out</div>
    <div class="title">${t.name}</div>
    <div class="when">Tue, Dec 15 · in 9 days</div>
    <div class="goal"><span>Best ${fmt(t, t.best)} ${badge(t)}</span><span>${p.toGo} to ${LEVEL_NAMES[p.lv + 1]}</span></div>
    ${pips(t, p)}
    <div class="goal"><span>${p.step === 3 ? `Last step: <b>${fmt(t, p.next)}</b> levels you up` : `Next step: <b>${fmt(t, p.nextStep)}</b> · ${LEVEL_NAMES[p.lv + 1]} at ${fmt(t, p.next)}`}</span></div>
    <div class="note">Come in rested: no hard training the 2 days before</div>`;
}

function renderAttr(axis) {
  const el = document.getElementById(`attr-${axis}`);
  const ts = TESTS.filter((t) => t.axis === axis).sort((a, b) => levelOf(b) - levelOf(a));
  el.innerHTML = `<div class="top"><div class="big">${axisLevel(axis).toFixed(1)}</div>
      <div><div class="aname">${axis === 'strength' ? 'Strength' : 'Stamina'}</div><div class="label">average level of ${ts.length} tests</div></div></div>` +
    ts.map((t) => {
      const p = progress(t);
      return `<div class="row" data-test="${t.id}"><div class="r1">${badge(t)}<span>${t.name}</span><span class="val">${fmt(t, t.best)}</span></div>
        ${pips(t, p)}
        <div class="r2"><span>${p.toGo ? `Next step ${stepToGo(t, p)} · ${LEVEL_NAMES[p.lv + 1]} ${p.toGo.replace(/ (faster|more)$/, '')} away` : 'Max level'}</span><span>${t.personal ? 'vs your first result' : 'vs people your age'}</span></div>
        ${t.fade ? `<div class="fade ${t.fade.state}">${t.fade.text}</div>` : ''}</div>`;
    }).join('');
}

// ---------- the body ----------

const stage = document.getElementById('stage');
const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
stage.prepend(renderer.domElement);
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(30, 1, 0.1, 20);
camera.position.set(0, 1.0, 3.6);
camera.lookAt(0, 0.93, 0);
scene.add(new THREE.HemisphereLight(0xbfd8ff, 0x0b0f16, 1.1));
const key = new THREE.DirectionalLight(0xffffff, 1.6); key.position.set(2, 3, 3); scene.add(key);
const rim = new THREE.DirectionalLight(0x6aa8ff, 2.2); rim.position.set(-2, 2, -3); scene.add(rim);

const body = new THREE.Group();
scene.add(body);
const baseMat = new THREE.MeshStandardMaterial({ color: 0x222b37, roughness: 0.55, metalness: 0.25 });
const muscleMeshes = [];

function blob(parent, mat, pos, scale, rot = [0, 0, 0]) {
  const m = new THREE.Mesh(new THREE.SphereGeometry(1, 32, 20), mat);
  m.position.set(...pos); m.scale.set(...scale); m.rotation.set(...rot);
  parent.add(m);
  return m;
}
function limb(parent, mat, pos, r, len, rot = [0, 0, 0]) {
  const m = new THREE.Mesh(new THREE.CapsuleGeometry(r, len, 8, 20), mat);
  m.position.set(...pos); m.rotation.set(...rot);
  parent.add(m);
  return m;
}
function muscle(group, pos, scale, rot) {
  const lv = groupLevel(group);
  const mat = new THREE.MeshStandardMaterial({
    color: LEVEL_COLORS[lv], roughness: 0.45, metalness: 0.05,
    emissive: lv ? LEVEL_COLORS[lv] : '#000000', emissiveIntensity: lv ? 0.18 : 0,
    
  });
  const m = blob(body, mat, pos, scale, rot);
  m.userData.group = group;
  muscleMeshes.push(m);
  return m;
}
const both = (fn) => { fn(1); fn(-1); };

// Skeleton of the mannequin (base material), then muscle shells on top. Faces +z.
blob(body, baseMat, [0, 1.69, 0], [0.1, 0.12, 0.105]);
limb(body, baseMat, [0, 1.56, 0], 0.05, 0.06);
blob(body, baseMat, [0, 1.25, 0], [0.155, 0.23, 0.09]);
blob(body, baseMat, [0, 0.96, 0], [0.15, 0.095, 0.1]);
both((s) => {
  limb(body, baseMat, [s * 0.255, 1.25, 0], 0.038, 0.22, [0, 0, s * 0.08]);
  limb(body, baseMat, [s * 0.285, 1.0, 0.01], 0.033, 0.2, [0, 0, s * 0.05]);
  blob(body, baseMat, [s * 0.3, 0.84, 0.015], [0.038, 0.055, 0.025]);
  limb(body, baseMat, [s * 0.09, 0.7, 0], 0.058, 0.3);
  limb(body, baseMat, [s * 0.09, 0.31, 0], 0.042, 0.3);
  blob(body, baseMat, [s * 0.09, 0.05, 0.05], [0.045, 0.03, 0.1]);
});

// Muscle shells.
both((s) => {
  muscle('chest', [s * 0.08, 1.37, 0.07], [0.1, 0.078, 0.055], [0, 0, s * -0.15]);
  muscle('frontDelts', [s * 0.2, 1.43, 0.03], [0.066, 0.072, 0.06]);
  muscle('rearDelts', [s * 0.2, 1.43, -0.035], [0.064, 0.07, 0.056]);
  muscle('lats', [s * 0.11, 1.25, -0.05], [0.09, 0.165, 0.06], [0, 0, s * 0.18]);
  muscle('biceps', [s * 0.257, 1.27, 0.022], [0.05, 0.11, 0.042], [0, 0, s * 0.08]);
  muscle('triceps', [s * 0.255, 1.27, -0.024], [0.05, 0.115, 0.042], [0, 0, s * 0.08]);
  muscle('forearms', [s * 0.286, 1.01, 0.012], [0.05, 0.12, 0.05], [0, 0, s * 0.05]);
  muscle('glutes', [s * 0.075, 0.93, -0.055], [0.09, 0.09, 0.07]);
  muscle('quads', [s * 0.09, 0.72, 0.028], [0.08, 0.18, 0.06]);
  muscle('hamstrings', [s * 0.09, 0.71, -0.028], [0.075, 0.17, 0.057]);
  muscle('calves', [s * 0.09, 0.36, -0.022], [0.056, 0.12, 0.05]);
});
muscle('abs', [0, 1.13, 0.065], [0.09, 0.14, 0.045]);
muscle('upperBack', [0, 1.42, -0.055], [0.16, 0.085, 0.06]);
muscle('lowerBack', [0, 1.06, -0.065], [0.09, 0.08, 0.04]);

// Plinth.
const ring = new THREE.Mesh(new THREE.RingGeometry(0.34, 0.38, 64), new THREE.MeshBasicMaterial({ color: 0x3f8ef0, transparent: true, opacity: 0.5, side: THREE.DoubleSide }));
ring.rotation.x = -Math.PI / 2; ring.position.y = 0.005; scene.add(ring);
const disc = new THREE.Mesh(new THREE.CircleGeometry(0.34, 64), new THREE.MeshBasicMaterial({ color: 0x3f8ef0, transparent: true, opacity: 0.08 }));
disc.rotation.x = -Math.PI / 2; scene.add(disc);

function resize() {
  const w = stage.clientWidth, h = stage.clientHeight;
  renderer.setSize(w, h, false);
  camera.aspect = w / h; camera.updateProjectionMatrix();
}
addEventListener('resize', resize); resize();

// Drag to turn, tap to pick.
let rotY = 0.5, target = rotY, auto = true, drag = null, selected = null;
const ray = new THREE.Raycaster(), ptr = new THREE.Vector2();
stage.addEventListener('pointerdown', (e) => { if (e.target.closest('button')) return; drag = { x: e.clientX, y: e.clientY, start: target, moved: 0 }; auto = false; stage.setPointerCapture(e.pointerId); });
stage.addEventListener('pointermove', (e) => {
  if (!drag) return;
  const dx = e.clientX - drag.x;
  drag.moved = Math.max(drag.moved, Math.abs(dx) + Math.abs(e.clientY - drag.y));
  target = drag.start + dx * 0.012;
});
stage.addEventListener('pointerup', (e) => {
  if (drag && drag.moved < 8 && !e.target.closest('button')) pick(e);
  drag = null;
});
document.querySelectorAll('.view button').forEach((b) => b.addEventListener('click', () => {
  auto = false;
  const base = Math.round(target / (2 * Math.PI)) * 2 * Math.PI;
  target = base + (b.dataset.view === 'back' ? Math.PI : 0);
}));

function pick(e) {
  const r = stage.getBoundingClientRect();
  ptr.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
  ray.setFromCamera(ptr, camera);
  const hit = ray.intersectObjects(muscleMeshes)[0];
  select(hit ? hit.object.userData.group : null);
}

function select(group) {
  selected = group;
  for (const m of muscleMeshes) {
    const on = m.userData.group === group;
    const lv = groupLevel(m.userData.group);
    m.material.emissiveIntensity = on ? 0.9 : lv ? 0.18 : 0;
    if (!lv) m.material.emissive.set(on ? '#5a6472' : '#000000');
  }
  const el = document.getElementById('muscle');
  if (!group) {
    el.innerHTML = '<div class="label">Tap a muscle</div><div style="color:var(--dim);font-size:14px;margin-top:6px">See which tests train it and your level in each.</div>';
    return;
  }
  const lv = groupLevel(group);
  const ts = TESTS.filter((t) => t.muscles[group]).sort((a, b) => b.muscles[group] - a.muscles[group]);
  const role = ['', 'minor', 'secondary', 'primary'];
  el.innerHTML = `<div class="head"><span class="mname">${GROUPS[group]}</span><span class="lv" style="background:${LEVEL_COLORS[lv]}">${LEVEL_NAMES[lv]}</span></div>` +
    (ts.length
      ? `<ul>${ts.map((t) => `<li><span><b>${t.name}</b> · ${role[t.muscles[group]]}</span>${badge(t)}</li>`).join('')}</ul>`
      : '<div style="color:var(--dim);font-size:14px;margin-top:6px">No test works this muscle yet. A gap to fill, or a deliberate choice.</div>');
}

const legend = document.getElementById('legend');
legend.innerHTML = [5, 4, 3, 2, 1, 0].map((l) => `<span><b style="background:${LEVEL_COLORS[l]}"></b>${LEVEL_NAMES[l]}</span>`).join('');

const clock = new THREE.Clock();
renderer.setAnimationLoop(() => {
  const dt = clock.getDelta();
  if (auto) target += dt * 0.35;
  rotY += (target - rotY) * Math.min(1, dt * 10);
  body.rotation.y = rotY;
  const pulse = 0.5 + 0.5 * Math.sin(clock.elapsedTime * 3);
  if (selected) for (const m of muscleMeshes) if (m.userData.group === selected) m.material.emissiveIntensity = 0.5 + 0.5 * pulse;
  ring.material.opacity = 0.35 + 0.2 * pulse;
  renderer.render(scene, camera);
});

// ---------- today's quests and the log sheet ----------

const today = [
  { id: 'hang', note: 'Low-fatigue · do first', ico: '✋' },
  { id: 'trap', note: 'Low-fatigue · set of 5, 2 in the tank', ico: '⬢' },
  { id: 'pull', note: 'All-out · do it last', ico: '▲', max: true },
];

function renderToday() {
  document.getElementById('today').innerHTML = today.map((q) => {
    const t = TESTS.find((x) => x.id === q.id);
    return `<div class="qcard${q.max ? ' max' : ''}${q.done ? ' done' : ''}">
      <div class="ico" style="background:${LEVEL_COLORS[levelOf(t)]}22;color:${LEVEL_COLORS[levelOf(t)]}">${q.ico}</div>
      <div><div class="qt">${t.name}</div><div class="qs">${q.note} · best ${fmt(t, t.best)}</div></div>
      <button data-log="${q.id}">${q.done ? 'Done' : 'Log'}</button></div>`;
  }).join('');
}

const shell = document.body;
document.getElementById('today').addEventListener('click', (e) => {
  const id = e.target.closest('button')?.dataset.log;
  if (id) openSheet(id);
});
document.getElementById('sheet-bg').addEventListener('click', () => shell.classList.remove('open'));

function openSheet(id) {
  const t = TESTS.find((x) => x.id === id);
  const step = t.unit === 'lb e1RM' ? 5 : 1;
  let n = Math.round(t.unit === 'lb e1RM' ? 285 : t.best);
  const sheet = document.getElementById('sheet');
  const unitLabel = t.unit === 'lb e1RM' ? 'lb for 5 reps' : t.unit;
  const draw = () => {
    const v = t.unit === 'lb e1RM' ? Math.round(n * (1 + 7 / 30)) : n;
    const pb = better(t, v, t.best);
    sheet.innerHTML = `<div class="label">${t.axis === 'strength' ? 'Strength' : 'Stamina'} · log result</div>
      <div class="st">${t.name}</div>
      <div class="stepper"><button data-d="-1">−</button><div><div class="n">${n}</div><div class="label" style="text-align:center">${unitLabel}</div></div><button data-d="1">+</button></div>
      <div style="text-align:center;color:${pb ? 'var(--l2)' : 'var(--dim)'};font-weight:700;margin-bottom:14px">${pb ? 'New personal best' : `Best is ${fmt(t, t.best)}`}${t.unit === 'lb e1RM' ? ` · e1RM ${v} lb` : ''}</div>
      <button class="save">Save</button>`;
    sheet.querySelectorAll('[data-d]').forEach((b) => b.onclick = () => { n = Math.max(0, n + step * Number(b.dataset.d)); draw(); });
    sheet.querySelector('.save').onclick = () => save(t, v);
  };
  draw();
  shell.classList.add('open');
}

function save(t, v) {
  shell.classList.remove('open');
  const before = levelOf(t);
  const pb = better(t, v, t.best);
  if (pb) t.best = v;
  delete t.fade;
  const q = today.find((x) => x.id === t.id); if (q) q.done = true;
  const after = levelOf(t);
  const p = progress(t);
  toast(after > before ? `Level up! ${t.name} → ${LEVEL_NAMES[after]}` : pb ? `New best: ${fmt(t, v)}` : `Logged ${fmt(t, v)}`,
    p.toGo ? `${p.toGo} for ${LEVEL_NAMES[p.lv + 1]}` : 'Max level');
  renderAll();
  for (const m of muscleMeshes) {
    const lv = groupLevel(m.userData.group);
    m.material.color.set(LEVEL_COLORS[lv]);
    if (lv) m.material.emissive.set(LEVEL_COLORS[lv]);
  }
  const g = Object.entries(t.muscles).sort((a, b) => b[1] - a[1])[0][0];
  select(g);
  target = Math.round(target / (2 * Math.PI)) * 2 * Math.PI + (['lats', 'rearDelts', 'upperBack', 'lowerBack', 'glutes', 'hamstrings', 'calves', 'triceps'].includes(g) ? Math.PI : 0);
}

function toast(main, sub) {
  const el = document.getElementById('toast');
  el.innerHTML = `${main}<small>${sub}</small>`;
  el.classList.add('show');
  clearTimeout(toast.t); toast.t = setTimeout(() => el.classList.remove('show'), 2600);
}

function renderAll() {
  renderHeader();
  renderAttr('strength');
  renderAttr('stamina');
  renderToday();
}
renderAll();
select(null);
