// 3D body on the Progress tab, loaded when that tab first opens: blue muscles are cold, green ones ready, red ones need rest (src/strain.js).
// Presentation only: no ranks or scores. Model: Tripo body 7, muscle group per vertex (see prototype/models/tools).
import * as THREE from './vendor/three.module.min.js';

const MIDLINE = new Set(['upperBack', 'lowerBack', 'abs']);
const BASE = new THREE.Color('#2a2724'), COLD = new THREE.Color('#2f6fe0'), COOL = new THREE.Color('#3fa9b8'),
  READY = new THREE.Color('#3fbf72'), NEARLY = new THREE.Color('#c9c243'), TIRED = new THREE.Color('#e8553a'), SPENT = new THREE.Color('#d6202c'), SOCKET = new THREE.Color('#0f0e0d');
// Shades inside each color: deeper blue the longer it has been, yellower green while it isn't quite rested, deeper red when it's more spent.
export function strainColor(m, out = new THREE.Color()) {
  if (!m) return out.copy(COLD);
  if (m.state === 'tired') return out.copy(TIRED).lerp(SPENT, Math.min(1, Math.max(0, m.fatigue - 1)));
  if (m.state === 'cold') return out.copy(COLD).lerp(COOL, m.work);
  return out.copy(READY).lerp(NEARLY, Math.max(0, m.fatigue - 0.5) * 1.2);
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

// Mounts the body into `stage`. onSelect(groupId | null) fires on tap. Returns { setStrain, select, dispose }.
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

  let mesh = null, colors = null, strain = {}, selected = null, alive = true, time = 0, pulseUntil = 0;
  const vertsOf = {}, pieces = [], tmp = new THREE.Color();

  function paint() {
    if (!mesh) return;
    const sockets = new Set(pieces.map((p) => p.userData.name));
    for (const [name, idx] of Object.entries(vertsOf)) {
      if (name === 'none') tmp.copy(BASE);
      else if (sockets.has(name)) tmp.copy(SOCKET);
      else strainColor(strain[name], tmp);
      for (const i of idx) colors.setXYZ(i, tmp.r, tmp.g, tmp.b);
    }
    colors.needsUpdate = true;
    wake();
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
    const col = strainColor(strain[name]);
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
    pulseUntil = reduced ? 0 : time + (Math.PI * 2 * 3) / 3;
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
    wake();
  }
  // Drag to turn, tap to pick. Until touched it makes one slow turn, then rests.
  let rotY = 0.4, target = rotY, auto = !reduced, drag = null;
  const restAt = rotY + 2 * Math.PI;
  const ray = new THREE.Raycaster(), ptr = new THREE.Vector2();
  const canvas = renderer.domElement;
  canvas.style.touchAction = 'pan-y';
  canvas.addEventListener('pointerdown', (e) => { drag = { x: e.clientX, y: e.clientY, start: target, moved: 0 }; auto = false; wake(); });
  canvas.addEventListener('pointermove', (e) => {
    if (!drag) return;
    const dx = e.clientX - drag.x;
    drag.moved = Math.max(drag.moved, Math.abs(dx) + Math.abs(e.clientY - drag.y));
    target = drag.start + dx * 0.012;
    wake();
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

  // Draws only while something moves, the tab is open and the body is on screen; a still body costs nothing.
  const clock = new THREE.Clock();
  let running = false, active = true, visible = true;
  function wake() {
    if (running || !active || !visible || !alive) return;
    running = true;
    clock.getDelta();
    renderer.setAnimationLoop(loop);
  }
  function sleep() { running = false; renderer.setAnimationLoop(null); }
  const loop = () => {
    const dt = Math.min(clock.getDelta(), 0.1);
    time += dt; // moving time only, so a rest doesn't use up the glow
    if (auto) { target += dt * 0.3; if (target >= restAt) { target = restAt; auto = false; } }
    rotY += (target - rotY) * Math.min(1, dt * 10);
    body.rotation.y = rotY;
    // The lifted muscle glows and fades a few times, then holds steady.
    const beat = pulseUntil - time, pulse = beat > 0 ? 0.5 + 0.5 * Math.sin(beat * 3) : 0.5;
    for (let i = pieces.length - 1; i >= 0; i--) {
      const m = pieces[i], u = m.userData;
      u.t = reduced ? u.goal : u.t + (u.goal - u.t) * Math.min(1, dt * 7);
      m.position.copy(u.dir).multiplyScalar(0.11 * u.t);
      m.material.emissiveIntensity = u.goal ? 0.12 + 0.2 * pulse : 0.1;
      if (!u.goal && u.t < 0.01) { body.remove(m); m.geometry.dispose(); m.material.dispose(); pieces.splice(i, 1); paint(); }
    }
    renderer.render(scene, camera);
    const settling = Math.abs(target - rotY) > 0.001 || pieces.some((m) => Math.abs(m.userData.goal - m.userData.t) > 0.002);
    if (!auto && !drag && !settling && beat <= 0) sleep();
  };
  const seen = new IntersectionObserver(([e]) => { visible = e.isIntersecting; if (visible) wake(); else sleep(); });
  seen.observe(stage);
  const ro = new ResizeObserver(resize); ro.observe(stage); resize();

  return {
    setStrain(s) { strain = s; paint(); },
    select(name) { select(name); },
    turn(view) { auto = false; target = Math.round(target / (2 * Math.PI)) * 2 * Math.PI + (view === 'back' ? Math.PI : 0); wake(); },
    pause() { active = false; sleep(); },
    resume() { active = true; wake(); },
    dispose() {
      alive = false; ro.disconnect(); seen.disconnect(); renderer.setAnimationLoop(null); renderer.dispose(); canvas.remove();
    },
  };
}
