// Rank-sheet prototype. Sample data only; nothing is saved.
import * as THREE from './vendor/three.module.min.js';

// Tiers mirror ranked-ladder games: a tier per percentile band, divisions IV (low) to I (high) inside it.
const TIERS = [
  { name: 'Untested', css: 'var(--untested)', hex: '#4a443d' },
  { name: 'Iron', css: 'var(--iron)', hex: '#8a837c' },
  { name: 'Bronze', css: 'var(--bronze)', hex: '#b9783f' },
  { name: 'Silver', css: 'var(--silver)', hex: '#c6ccd6' },
  { name: 'Gold', css: 'var(--gold)', hex: '#e2b84a' },
  { name: 'Platinum', css: 'var(--plat)', hex: '#6cc9b5' },
];
const LEVEL_COLORS = TIERS.map((t) => t.hex);
const DIV = ['IV', 'III', 'II', 'I'];

const GROUPS = {
  chest: 'Chest', frontDelts: 'Front shoulders', rearDelts: 'Rear shoulders', upperBack: 'Upper back', lats: 'Lats',
  lowerBack: 'Lower back', abs: 'Abs', biceps: 'Biceps', triceps: 'Triceps', forearms: 'Forearms and grip',
  glutes: 'Glutes', quads: 'Quads', hamstrings: 'Hamstrings', calves: 'Calves',
};
const BACK = ['lats', 'rearDelts', 'upperBack', 'lowerBack', 'glutes', 'hamstrings', 'calves', 'triceps'];

// best: your best. cuts: the value where tiers 2..5 start. personal: ranked against your own first result.
const TESTS = [
  { id: 'pull', axis: 'strength', name: 'Strict pull-ups', unit: 'reps', best: 9, cuts: [3, 7, 12, 17], muscles: { lats: 3, rearDelts: 3, upperBack: 2, biceps: 2, forearms: 1, abs: 1 } },
  { id: 'chin', axis: 'strength', name: 'Strict chin-ups', unit: 'reps', best: 11, cuts: [4, 8, 13, 18], muscles: { lats: 3, biceps: 3, upperBack: 2, rearDelts: 2, forearms: 1 } },
  { id: 'trap', axis: 'strength', name: 'Trap bar set of 5', unit: 'lb e1RM', best: 340, cuts: [225, 300, 375, 450], muscles: { quads: 3, glutes: 3, hamstrings: 2, lowerBack: 2, upperBack: 1, forearms: 1 } },
  { id: 'jump', axis: 'strength', name: 'Standing broad jump', unit: 'in', best: 84, cuts: [72, 88, 98, 108], personal: true, muscles: { glutes: 3, quads: 3, hamstrings: 2, calves: 2 } },
  { id: 'hang', axis: 'strength', name: 'Dead hang', unit: 's', best: 58, fade: { state: 'fading', text: 'Fading · retest by Dec 12 to hold your division' }, cuts: [30, 50, 75, 100], personal: true, muscles: { forearms: 3, lats: 2, upperBack: 1 } },
  { id: 'farmer', axis: 'strength', name: 'Farmer hold, 70 lb', unit: 's', best: 45, fade: { state: 'rusted', lost: 1, text: 'Dropped a division · 4 weeks since last test. One test wins it back' }, cuts: [30, 50, 70, 90], personal: true, muscles: { forearms: 3, upperBack: 2, abs: 1, lowerBack: 1 } },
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
// Where you stand: tier, division (0 = IV .. 3 = I), and the targets for the next division and tier.
function standing(t) {
  const lv = levelOf(t);
  const lost = t.fade?.lost ?? 0;
  if (lv === 5) return { lv, step: 3, shown: 3 - lost, lost };
  const lo = lv === 1 ? (t.lower ? t.cuts[0] * 1.15 : t.cuts[0] * 0.6) : t.cuts[lv - 2];
  const hi = t.cuts[lv - 1];
  const frac = Math.max(0, Math.min(0.999, (t.best - lo) / (hi - lo)));
  const step = Math.floor(frac * 4);
  return { lv, step, shown: Math.max(0, step - lost), lost, nextDiv: lo + ((step + 1) / 4) * (hi - lo), nextTier: hi };
}
const tierOf = (t) => TIERS[levelOf(t)];
const rankName = (t, s = standing(t)) => `${TIERS[s.lv].name} ${DIV[s.shown]}`;
function gapText(t, target) {
  const g = Math.abs(target - t.best);
  if (t.unit === 'time') return `${g.toFixed(1)} s faster`;
  if (t.unit === 'mi') return `${g.toFixed(2)} mi more`;
  const n = Math.max(1, Math.ceil(g));
  const u = t.unit.replace(' e1RM', '');
  return `${n} ${n === 1 && u === 'reps' ? 'rep' : u} more`;
}

function crest(lv, size = 18, div = null) {
  const c = TIERS[lv].css;
  const label = div === null ? '' : `<text x="50" y="62" text-anchor="middle" font-family="Barlow Condensed" font-weight="800" font-size="30" fill="oklch(18% 0.02 65)">${div}</text>`;
  return `<svg width="${size}" height="${size * 1.12}" viewBox="0 0 100 112" aria-hidden="true">
    <path d="M50 2 L96 22 V64 L50 110 L4 64 V22 Z" fill="${c}"/>
    <path d="M50 14 L84 29 V60 L50 95 L16 60 V29 Z" fill="oklch(100% 0 0 / .18)"/>
    ${label}</svg>`;
}
function rankTag(t, extra = '') {
  const s = standing(t);
  return `<span class="rank ${t.fade ? t.fade.state : ''} ${extra}" style="--c:${TIERS[s.lv].css}">${crest(s.lv)}${rankName(t, s)}</span>`;
}
function track(t, s = standing(t)) {
  const c = TIERS[Math.min(5, s.lv)].css;
  return `<div class="track" style="--c:${c}">${[0, 1, 2, 3].map((i) => {
    const on = i <= s.step;
    const rust = on && i > s.step - s.lost;
    return `<i class="${rust ? 'rust' : on ? 'on' : ''}"></i>`;
  }).join('')}</div>`;
}

function groupLevel(g) {
  let lv = 0;
  for (const t of TESTS) if ((t.muscles[g] ?? 0) >= 2) lv = Math.max(lv, levelOf(t));
  return lv;
}
function axisRank(axis) {
  const ts = TESTS.filter((t) => t.axis === axis);
  // Axis rank = the median test's rank, so one outlier doesn't carry it.
  const sorted = ts.map((t) => ({ t, k: levelOf(t) * 4 + standing(t).shown })).sort((a, b) => a.k - b.k);
  return sorted[Math.floor(sorted.length / 2)].t;
}

// ---------- header, quest, ladders ----------

function renderHeader() {
  for (const axis of ['strength', 'stamina']) {
    const t = axisRank(axis);
    document.getElementById(`ax-${axis}`).innerHTML = `<span class="eyebrow">${axis}</span>${rankTag(t)}`;
  }
  const t = TESTS.find((x) => x.id === 'r2k');
  const s = standing(t);
  document.getElementById('quest').innerHTML = `
    <div>${crest(s.lv, 76, DIV[s.shown])}</div>
    <div>
      <div class="eyebrow">Next all-out test</div>
      <div class="title">${t.name}</div>
      <div class="when">Tue Dec 15 · in 9 days</div>
      ${track(t, s)}
      <div class="line"><span>Best <b>${fmt(t, t.best)}</b> · ${rankName(t, s)}</span><span>${s.step === 3 ? `<b>${fmt(t, s.nextTier)}</b> promotes to ${TIERS[s.lv + 1].name} IV` : `<b>${fmt(t, s.nextDiv)}</b> for ${TIERS[s.lv].name} ${DIV[s.step + 1]}`}</span></div>
      <div class="note">Come in rested: no hard training the 2 days before.</div>
    </div>`;
}

function renderLadder(axis) {
  const el = document.getElementById(`ladder-${axis}`);
  const lead = axisRank(axis);
  const ts = TESTS.filter((t) => t.axis === axis).sort((a, b) => (levelOf(b) * 4 + standing(b).step) - (levelOf(a) * 4 + standing(a).step));
  el.style.setProperty('--c', tierOf(lead).css);
  el.innerHTML = `<div class="top"><div class="aname">${axis}</div>${rankTag(lead)}</div>` +
    ts.map((t) => {
      const s = standing(t);
      const next = s.lv === 5 && s.step === 3 ? 'Top of the ladder'
        : s.step === 3 ? `${gapText(t, s.nextTier)} to promote to <b>${TIERS[s.lv + 1].name} IV</b>`
        : `${gapText(t, s.nextDiv)} to <b>${TIERS[s.lv].name} ${DIV[s.step + 1]}</b>`;
      return `<div class="test"><div class="r1">${rankTag(t)}<span class="tname">${t.name}</span><span class="val">${fmt(t, t.best)}</span></div>
        ${track(t, s)}
        <div class="r2"><span>${next}</span><span>${t.personal ? 'personal' : 'vs your age group'}</span></div>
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
scene.add(new THREE.HemisphereLight(0xfff1dc, 0x1a140e, 1.3));
const key = new THREE.DirectionalLight(0xffffff, 1.6); key.position.set(2, 3, 3); scene.add(key);
const rim = new THREE.DirectionalLight(0xffd9a0, 1.8); rim.position.set(-2, 2, -3); scene.add(rim);

const body = new THREE.Group();
scene.add(body);
const BASE = new THREE.Color('#2b2621');

// Body: Tripo model (task bc938acc), muscle group baked per vertex by seg.py into the _MUSCLE attribute.
let bodyMesh = null, groupOf = null, groupNames = [], colors = null;
const vertsOf = {};

async function loadBody() {
  const buf = await (await fetch('./models/body.glb')).arrayBuffer();
  const dv = new DataView(buf);
  const jsonLen = dv.getUint32(12, true);
  const gltf = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 20, jsonLen)));
  const binStart = 20 + jsonLen + 8;
  const Types = { 5121: Uint8Array, 5123: Uint16Array, 5125: Uint32Array, 5126: Float32Array };
  const width = { SCALAR: 1, VEC3: 3 };
  const read = (i) => {
    const a = gltf.accessors[i], v = gltf.bufferViews[a.bufferView];
    return new Types[a.componentType](buf, binStart + v.byteOffset + (a.byteOffset || 0), a.count * width[a.type]);
  };
  const prim = gltf.meshes[0].primitives[0];
  groupNames = gltf.meshes[0].extras.muscleGroups;
  groupOf = read(prim.attributes._MUSCLE);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(read(prim.attributes.POSITION), 3));
  geo.setAttribute('normal', new THREE.BufferAttribute(read(prim.attributes.NORMAL), 3));
  geo.setIndex(new THREE.BufferAttribute(read(prim.indices), 1));
  colors = new THREE.BufferAttribute(new Float32Array(groupOf.length * 3), 3);
  geo.setAttribute('color', colors);
  groupOf.forEach((g, i) => (vertsOf[groupNames[g]] ||= []).push(i));
  bodyMesh = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.42, metalness: 0.18 }));
  body.add(bodyMesh);
  paint();
}

// Colour every group by its tier; the selected one glows toward white.
const tmp = new THREE.Color(), WHITE = new THREE.Color('#fff6e8'), SOCKET = new THREE.Color('#120f0c');
const REDUCED = matchMedia('(prefers-reduced-motion: reduce)').matches;

// Focus: a copy of the group's faces lifts out along each side's average normal; the body keeps a dark socket.
// Pieces slide back in and are removed once home.
const pieces = [];
const MIDLINE = new Set(['upperBack', 'lowerBack', 'abs']);
function popOut(name) {
  for (const p of pieces) p.userData.goal = 0;
  if (!name || !bodyMesh) return;
  const pos = bodyMesh.geometry.attributes.position, nor = bodyMesh.geometry.attributes.normal, idx = bodyMesh.geometry.index.array;
  const id = groupNames.indexOf(name);
  const sides = new Map();
  for (let f = 0; f < idx.length; f += 3) {
    const a = idx[f], b = idx[f + 1], c = idx[f + 2];
    if ((groupOf[a] === id) + (groupOf[b] === id) + (groupOf[c] === id) < 2) continue;
    const cx = pos.getX(a) + pos.getX(b) + pos.getX(c);
    const side = MIDLINE.has(name) ? 0 : Math.sign(cx);
    if (!sides.has(side)) sides.set(side, { map: new Map(), pos: [], nor: [], idx: [], dir: new THREE.Vector3() });
    const s = sides.get(side);
    for (const v of [a, b, c]) {
      if (!s.map.has(v)) {
        s.map.set(v, s.map.size);
        s.pos.push(pos.getX(v), pos.getY(v), pos.getZ(v));
        s.nor.push(nor.getX(v), nor.getY(v), nor.getZ(v));
        s.dir.x += nor.getX(v); s.dir.y += nor.getY(v); s.dir.z += nor.getZ(v);
      }
      s.idx.push(s.map.get(v));
    }
  }
  const lv = groupLevel(name);
  for (const s of sides.values()) {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(s.pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(s.nor, 3));
    g.setIndex(s.idx);
    const col = lv ? LEVEL_COLORS[lv] : '#6b6158';
    const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ color: col, emissive: col, emissiveIntensity: 0.15, roughness: 0.35, metalness: lv ? 0.3 : 0, side: THREE.DoubleSide }));
    m.userData = { name, dir: s.dir.normalize(), t: REDUCED ? 1 : 0, goal: 1 };
    body.add(m); pieces.push(m);
  }
}
function stepPieces(dt, pulse) {
  for (let i = pieces.length - 1; i >= 0; i--) {
    const m = pieces[i], u = m.userData;
    u.t = REDUCED ? u.goal : u.t + (u.goal - u.t) * Math.min(1, dt * 7);
    m.position.copy(u.dir).multiplyScalar(0.11 * u.t);
    m.material.emissiveIntensity = u.goal ? 0.15 + 0.25 * pulse : 0.1;
    if (!u.goal && u.t < 0.01) { body.remove(m); m.geometry.dispose(); m.material.dispose(); pieces.splice(i, 1); paint(); }
  }
}
function paint() {
  if (!bodyMesh) return;
  const sockets = new Set(pieces.map((p) => p.userData.name));
  for (const [name, idx] of Object.entries(vertsOf)) {
    if (name === 'none') tmp.copy(BASE);
    else tmp.set(LEVEL_COLORS[groupLevel(name)]);
    if (sockets.has(name)) tmp.copy(SOCKET);
    for (const i of idx) colors.setXYZ(i, tmp.r, tmp.g, tmp.b);
  }
  colors.needsUpdate = true;
}
loadBody();

// Plinth.
const ring = new THREE.Mesh(new THREE.RingGeometry(0.34, 0.38, 64), new THREE.MeshBasicMaterial({ color: 0xe2b84a, transparent: true, opacity: 0.4, side: THREE.DoubleSide }));
ring.rotation.x = -Math.PI / 2; ring.position.y = 0.005; scene.add(ring);
const disc = new THREE.Mesh(new THREE.CircleGeometry(0.34, 64), new THREE.MeshBasicMaterial({ color: 0xe2b84a, transparent: true, opacity: 0.06 }));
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
function setView(v) {
  auto = false;
  const base = Math.round(target / (2 * Math.PI)) * 2 * Math.PI;
  target = base + (v === 'back' ? Math.PI : 0);
  document.querySelectorAll('.view button').forEach((x) => x.classList.toggle('on', x.dataset.view === v));
}
document.querySelectorAll('.view button').forEach((b) => b.addEventListener('click', () => setView(b.dataset.view)));

function pick(e) {
  const r = stage.getBoundingClientRect();
  ptr.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
  ray.setFromCamera(ptr, camera);
  const hit = bodyMesh && ray.intersectObject(bodyMesh)[0];
  const name = hit ? groupNames[groupOf[hit.face.a]] : null;
  select(name && name !== 'none' ? name : null);
}


function select(group) {
  selected = group;
  popOut(group);
  paint();
  const el = document.getElementById('muscle');
  if (!group) {
    el.innerHTML = '<div class="eyebrow">Tap a muscle</div><div class="empty">See which tests train it and your rank in each.</div>';
    return;
  }
  const lv = groupLevel(group);
  const ts = TESTS.filter((t) => t.muscles[group]).sort((a, b) => b.muscles[group] - a.muscles[group]);
  const role = ['', 'minor', 'secondary', 'primary'];
  el.innerHTML = `<div class="head"><span class="mname">${GROUPS[group]}</span><span class="rank" style="--c:${TIERS[lv].css}">${crest(lv)}${TIERS[lv].name}</span></div>` +
    (ts.length
      ? `<ul>${ts.map((t) => `<li><span><b>${t.name}</b> · ${role[t.muscles[group]]}</span>${rankTag(t)}</li>`).join('')}</ul>`
      : '<div class="empty">No test works this muscle yet.</div>');
}

const legend = document.getElementById('legend');
legend.innerHTML = [5, 4, 3, 2, 1, 0].map((l) => `<span><b style="background:${TIERS[l].css}"></b>${TIERS[l].name}</span>`).join('');

const clock = new THREE.Clock();
renderer.setAnimationLoop(() => {
  const dt = clock.getDelta();
  if (auto) target += dt * 0.35;
  rotY += (target - rotY) * Math.min(1, dt * 10);
  body.rotation.y = rotY;
  const pulse = 0.5 + 0.5 * Math.sin(clock.elapsedTime * 3);
  stepPieces(dt, pulse);
  ring.material.opacity = 0.25 + 0.15 * pulse;
  renderer.render(scene, camera);
});


// ---------- today and the log sheet ----------

const today = [
  { id: 'hang', note: 'Low fatigue · first' },
  { id: 'trap', note: 'Low fatigue · set of 5, 1 to 2 left in the tank' },
  { id: 'pull', note: '<span class="allout">All-out</span> · last', max: true },
];

function renderToday() {
  document.getElementById('today').innerHTML = today.map((q) => {
    const t = TESTS.find((x) => x.id === q.id);
    return `<div class="q${q.done ? ' done' : ''}"><div><div class="qt">${t.name}</div><div class="qs">${q.note} · ${rankName(t)}</div></div>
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
  const lift = t.unit === 'lb e1RM';
  const step = lift ? 5 : 1;
  let n = Math.round(lift ? 285 : t.best);
  const sheet = document.getElementById('sheet');
  const draw = () => {
    const v = lift ? Math.round(n * (1 + 7 / 30)) : n;
    const pb = better(t, v, t.best);
    sheet.innerHTML = `<div class="eyebrow">${t.axis} · log result</div>
      <div class="st">${t.name}</div>
      <div class="stepper"><button data-d="-1" aria-label="less">−</button><div><div class="n">${n}</div><div class="u">${lift ? 'lb for 5 reps' : t.unit}</div></div><button data-d="1" aria-label="more">+</button></div>
      <div class="verdict${pb ? ' pb' : ''}">${pb ? 'New personal best' : `Best is ${fmt(t, t.best)}`}${lift ? ` · e1RM ${v} lb` : ''}</div>
      <button class="save">Save</button>`;
    sheet.querySelectorAll('[data-d]').forEach((b) => { b.onclick = () => { n = Math.max(0, n + step * Number(b.dataset.d)); draw(); }; });
    sheet.querySelector('.save').onclick = () => save(t, v);
  };
  draw();
  shell.classList.add('open');
}

function save(t, v) {
  shell.classList.remove('open');
  const before = standing(t);
  const pb = better(t, v, t.best);
  if (pb) t.best = v;
  delete t.fade;
  const q = today.find((x) => x.id === t.id); if (q) q.done = true;
  const after = standing(t);
  const promoted = after.lv > before.lv;
  const climbed = promoted || after.step > before.step;
  banner(TIERS[after.lv].css,
    promoted ? `Promoted to ${rankName(t, after)}` : climbed ? `${rankName(t, after)}` : pb ? `New best ${fmt(t, v)}` : `Logged ${fmt(t, v)}`,
    `${t.name} · ${pb ? 'personal best' : 'no change to rank'}`);
  renderAll();
  paint();
  const g = Object.entries(t.muscles).sort((a, b) => b[1] - a[1])[0][0];
  select(g);
  setView(BACK.includes(g) ? 'back' : 'front');
}

function banner(c, big, small) {
  const el = document.getElementById('promo');
  el.style.setProperty('--c', c);
  el.innerHTML = `<div class="big">${big}</div><div class="small">${small}</div>`;
  el.classList.add('show');
  clearTimeout(banner.t); banner.t = setTimeout(() => el.classList.remove('show'), 2600);
}

function renderAll() {
  renderHeader();
  renderLadder('strength');
  renderLadder('stamina');
  renderToday();
}
renderAll();
select(null);
