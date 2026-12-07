// 3D body on the Progress tab: each muscle group warms up with how recently your logged tests worked it.
// Presentation only: no ranks or scores. Model: Tripo body 7, muscle group per vertex (see prototype/models/tools).
import * as THREE from './vendor/three.module.min.js';

export const GROUPS = {
  chest: 'Chest', frontDelts: 'Front shoulders', rearDelts: 'Rear shoulders', upperBack: 'Upper back', lats: 'Lats',
  lowerBack: 'Lower back', abs: 'Abs', biceps: 'Biceps', triceps: 'Triceps', forearms: 'Forearms and grip',
  glutes: 'Glutes', quads: 'Quads', hamstrings: 'Hamstrings', calves: 'Calves',
};
const MIDLINE = new Set(['upperBack', 'lowerBack', 'abs']);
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

const BASE = new THREE.Color('#2a2724'), COOL = new THREE.Color('#8a8278'), WARM = new THREE.Color('#e8a33d'),
  HOT = new THREE.Color('#ffe2a8'), SOCKET = new THREE.Color('#0f0e0d');
export function heatColor(v, out = new THREE.Color()) {
  if (v <= 0) return out.copy(COOL);
  return v < 0.7 ? out.copy(COOL).lerp(WARM, v / 0.7) : out.copy(WARM).lerp(HOT, (v - 0.7) / 0.3);
}

let model = null;
async function loadModel() {
  if (model) return model;
  const buf = await (await fetch(new URL('./models/body.glb', import.meta.url))).arrayBuffer();
  const jsonLen = new DataView(buf).getUint32(12, true);
  const gltf = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 20, jsonLen)));
  const bin = 20 + jsonLen + 8;
  const Types = { 5121: Uint8Array, 5123: Uint16Array, 5125: Uint32Array, 5126: Float32Array };
  const read = (i) => {
    const a = gltf.accessors[i], v = gltf.bufferViews[a.bufferView];
    return new Types[a.componentType](buf, bin + v.byteOffset + (a.byteOffset || 0), a.count * (a.type === 'VEC3' ? 3 : 1));
  };
  const prim = gltf.meshes[0].primitives[0];
  model = { names: gltf.meshes[0].extras.muscleGroups, group: read(prim.attributes._MUSCLE),
    pos: read(prim.attributes.POSITION), nor: read(prim.attributes.NORMAL), idx: read(prim.indices) };
  return model;
}

// Mounts the body into `stage`. onSelect(groupId | null) fires on tap. Returns { setHeat, select, dispose }.
export function mountBody(stage, { onSelect } = {}) {
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  stage.prepend(renderer.domElement);
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(30, 1, 0.1, 20);
  camera.position.set(0, 1.0, 3.9);
  camera.lookAt(0, 0.92, 0);
  scene.add(new THREE.HemisphereLight(0xeef4ff, 0x14181c, 1.3));
  const key = new THREE.DirectionalLight(0xffffff, 1.6); key.position.set(2, 3, 3); scene.add(key);
  const rim = new THREE.DirectionalLight(0xffd9a0, 1.6); rim.position.set(-2, 2, -3); scene.add(rim);
  const body = new THREE.Group(); scene.add(body);

  let mesh = null, colors = null, heat = {}, selected = null, alive = true;
  const vertsOf = {}, pieces = [], tmp = new THREE.Color();

  function paint() {
    if (!mesh) return;
    const sockets = new Set(pieces.map((p) => p.userData.name));
    for (const [name, idx] of Object.entries(vertsOf)) {
      if (name === 'none') tmp.copy(BASE);
      else if (sockets.has(name)) tmp.copy(SOCKET);
      else heatColor(heat[name] ?? 0, tmp);
      for (const i of idx) colors.setXYZ(i, tmp.r, tmp.g, tmp.b);
    }
    colors.needsUpdate = true;
  }

  // The focused group lifts out along each side's average normal and slides back in when let go.
  function popOut(name) {
    for (const p of pieces) p.userData.goal = 0;
    if (!name || !mesh) return;
    const { pos, nor, idx, group, names } = model;
    const id = names.indexOf(name), sides = new Map();
    for (let f = 0; f < idx.length; f += 3) {
      const a = idx[f], b = idx[f + 1], c = idx[f + 2];
      if ((group[a] === id) + (group[b] === id) + (group[c] === id) < 2) continue;
      const side = MIDLINE.has(name) ? 0 : Math.sign(pos[a * 3] + pos[b * 3] + pos[c * 3]);
      if (!sides.has(side)) sides.set(side, { map: new Map(), p: [], n: [], i: [], dir: new THREE.Vector3() });
      const s = sides.get(side);
      for (const v of [a, b, c]) {
        if (!s.map.has(v)) {
          s.map.set(v, s.map.size);
          s.p.push(pos[v * 3], pos[v * 3 + 1], pos[v * 3 + 2]);
          s.n.push(nor[v * 3], nor[v * 3 + 1], nor[v * 3 + 2]);
          s.dir.x += nor[v * 3]; s.dir.y += nor[v * 3 + 1]; s.dir.z += nor[v * 3 + 2];
        }
        s.i.push(s.map.get(v));
      }
    }
    const col = heatColor(heat[name] ?? 0);
    for (const s of sides.values()) {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(s.p, 3));
      g.setAttribute('normal', new THREE.Float32BufferAttribute(s.n, 3));
      g.setIndex(s.i);
      const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ color: col, emissive: col, emissiveIntensity: 0.15,
        roughness: 0.4, metalness: 0.1, side: THREE.DoubleSide }));
      m.userData = { name, dir: s.dir.normalize(), t: reduced ? 1 : 0, goal: 1 };
      body.add(m); pieces.push(m);
    }
  }

  function select(name) {
    selected = name;
    popOut(name);
    paint();
  }

  loadModel().then((md) => {
    if (!alive) return;
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(md.pos, 3));
    geo.setAttribute('normal', new THREE.BufferAttribute(md.nor, 3));
    geo.setIndex(new THREE.BufferAttribute(md.idx, 1));
    colors = new THREE.BufferAttribute(new Float32Array(md.group.length * 3), 3);
    geo.setAttribute('color', colors);
    md.group.forEach((g, i) => (vertsOf[md.names[g]] ||= []).push(i));
    mesh = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.45, metalness: 0.1 }));
    body.add(mesh);
    paint();
  });

  function resize() {
    const w = stage.clientWidth, h = stage.clientHeight;
    if (!w || !h) return;
    renderer.setSize(w, h, false);
    camera.aspect = w / h; camera.updateProjectionMatrix();
  }
  const ro = new ResizeObserver(resize); ro.observe(stage); resize();

  // Drag to turn, tap to pick.
  let rotY = 0.4, target = rotY, auto = !reduced, drag = null;
  const ray = new THREE.Raycaster(), ptr = new THREE.Vector2();
  const canvas = renderer.domElement;
  canvas.style.touchAction = 'pan-y';
  canvas.addEventListener('pointerdown', (e) => { drag = { x: e.clientX, y: e.clientY, start: target, moved: 0 }; auto = false; });
  canvas.addEventListener('pointermove', (e) => {
    if (!drag) return;
    const dx = e.clientX - drag.x;
    drag.moved = Math.max(drag.moved, Math.abs(dx) + Math.abs(e.clientY - drag.y));
    target = drag.start + dx * 0.012;
  });
  canvas.addEventListener('pointerup', (e) => {
    if (drag && drag.moved < 8 && mesh) {
      const r = canvas.getBoundingClientRect();
      ptr.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
      ray.setFromCamera(ptr, camera);
      const hit = ray.intersectObject(mesh)[0];
      const name = hit ? model.names[model.group[hit.face.a]] : null;
      const pick = name && name !== 'none' && name !== selected ? name : null;
      select(pick);
      onSelect?.(pick);
    }
    drag = null;
  });
  canvas.addEventListener('pointercancel', () => { drag = null; });

  const clock = new THREE.Clock();
  const loop = () => {
    const dt = clock.getDelta();
    if (auto) target += dt * 0.3;
    rotY += (target - rotY) * Math.min(1, dt * 10);
    body.rotation.y = rotY;
    const pulse = 0.5 + 0.5 * Math.sin(clock.elapsedTime * 3);
    for (let i = pieces.length - 1; i >= 0; i--) {
      const m = pieces[i], u = m.userData;
      u.t = reduced ? u.goal : u.t + (u.goal - u.t) * Math.min(1, dt * 7);
      m.position.copy(u.dir).multiplyScalar(0.11 * u.t);
      m.material.emissiveIntensity = u.goal ? 0.12 + 0.2 * pulse : 0.1;
      if (!u.goal && u.t < 0.01) { body.remove(m); m.geometry.dispose(); m.material.dispose(); pieces.splice(i, 1); paint(); }
    }
    renderer.render(scene, camera);
  };
  renderer.setAnimationLoop(loop);

  return {
    setHeat(h) { heat = h; paint(); },
    select(name) { select(name); },
    turn(view) { auto = false; target = Math.round(target / (2 * Math.PI)) * 2 * Math.PI + (view === 'back' ? Math.PI : 0); },
    pause() { renderer.setAnimationLoop(null); },
    resume() { clock.getDelta(); renderer.setAnimationLoop(loop); },
    dispose() {
      alive = false; ro.disconnect(); renderer.setAnimationLoop(null); renderer.dispose(); canvas.remove();
    },
  };
}
