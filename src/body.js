// 3D body on the Progress tab, loaded when that tab first opens: a skeleton with each muscle on it as its own solid piece.
// Blue muscles are cold, green ones ready, yellow ones recovering, red ones need rest (src/strain.js).
// Presentation only: no ranks or scores. Model: BodyParts3D, built by tools/body/build.py (credit: README).
import * as THREE from './vendor/three.module.min.js';

const COLD = new THREE.Color('#2f6fe0'), READY = new THREE.Color('#3fbf72'), EASING = new THREE.Color('#e3c23a'),
  TIRED = new THREE.Color('#d92b2b');
const PLAIN = { bone: { color: '#d9d0bd', roughness: 0.7, metalness: 0 }, other: { color: '#57483f', roughness: 0.6, metalness: 0.05 } };
const LIFT = 0.13; // how far a picked muscle comes off the bone, in model units (the body is 1.8 tall)
// Green fades to blue as a muscle goes cold. Tiredness lays over that: red at first, then yellow, then nothing.
export function strainColor(m, out = new THREE.Color()) {
  if (!m) return out.copy(COLD);
  out.copy(READY).lerp(COLD, m.cold);
  return m.tired < 0.5 ? out.lerp(EASING, m.tired * 2) : out.copy(EASING).lerp(TIRED, m.tired * 2 - 1);
}

// The parts of the model file: [{ group, side, dir, scale, pos (Int16Array), idx }]. Read by hand to keep the engine's loader out.
let model = null;
async function loadModel() {
  if (model) return model;
  const buf = await (await fetch(new URL('./models/body.glb', import.meta.url))).arrayBuffer();
  const jsonLen = new DataView(buf).getUint32(12, true);
  const gltf = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 20, jsonLen)));
  const bin = 20 + jsonLen + 8;
  const Types = { 5122: Int16Array, 5123: Uint16Array, 5125: Uint32Array };
  const read = (i) => {
    const a = gltf.accessors[i], v = gltf.bufferViews[a.bufferView];
    return new Types[a.componentType](buf, bin + v.byteOffset + (a.byteOffset || 0), a.count * (a.type === 'VEC3' ? 3 : 1));
  };
  model = gltf.nodes.map((n) => {
    const prim = gltf.meshes[n.mesh].primitives[0];
    return { ...n.extras, scale: n.scale[0], pos: read(prim.attributes.POSITION), idx: read(prim.indices) };
  });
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

  // One mesh per muscle group and side, so a picked muscle lifts off the skeleton whole.
  const meshes = [], muscles = [];
  let strain = {}, selected = null, alive = true, time = 0, pulseUntil = 0;
  const tmp = new THREE.Color();

  function paint() {
    for (const m of muscles) {
      m.material.color.copy(strainColor(strain[m.userData.group], tmp));
      m.material.emissive.copy(m.material.color);
    }
    wake();
  }

  function select(name) {
    selected = name;
    pulseUntil = reduced ? 0 : time + (Math.PI * 2 * 3) / 3;
    for (const m of muscles) m.userData.goal = m.userData.group === name ? 1 : 0;
    // Seen head-on, a lift toward you looks like nothing, so the body turns to show it from an angle.
    const left = muscles.find((m) => m.userData.group === name && m.userData.dir.x >= 0);
    if (left && !reduced) {
      const yaw = Math.atan2(left.userData.dir.x, left.userData.dir.z), turn = 2 * Math.PI;
      const near = (r) => r + Math.round((target - r) / turn) * turn;
      const a = near(0.75 - yaw), b = near(-0.75 - yaw);
      target = Math.abs(a - target) < Math.abs(b - target) ? a : b;
      auto = false;
    }
    wake();
  }

  loadModel().then((parts) => {
    if (!alive) return;
    for (const p of parts) {
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(p.pos, 3));
      geo.setIndex(new THREE.BufferAttribute(p.idx, 1));
      geo.computeVertexNormals();
      const mat = new THREE.MeshStandardMaterial(PLAIN[p.group] ?? { roughness: 0.45, metalness: 0.1, emissiveIntensity: 0.1 });
      const m = new THREE.Mesh(geo, mat);
      m.scale.setScalar(p.scale);
      m.userData = { group: p.group, dir: p.dir && new THREE.Vector3(...p.dir), t: 0, goal: 0 };
      body.add(m); meshes.push(m);
      if (p.dir) muscles.push(m);
    }
    if (selected) select(selected);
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
    if (drag && drag.moved < 8 && meshes.length) {
      const r = canvas.getBoundingClientRect();
      ptr.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
      ray.setFromCamera(ptr, camera);
      // Bones and untracked muscles block the tap like the rest, so nothing is picked through them.
      const hit = ray.intersectObjects(meshes)[0]?.object;
      const name = hit?.userData.dir ? hit.userData.group : null;
      const pick = name && name !== selected ? name : null;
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
    let lifting = false;
    for (const m of muscles) {
      const u = m.userData;
      u.t = reduced ? u.goal : u.t + (u.goal - u.t) * Math.min(1, dt * 7);
      if (Math.abs(u.goal - u.t) > 0.002) lifting = true; else u.t = u.goal;
      m.position.copy(u.dir).multiplyScalar(LIFT * u.t);
      m.material.emissiveIntensity = u.goal ? 0.12 + 0.2 * pulse : 0.1;
    }
    renderer.render(scene, camera);
    const settling = Math.abs(target - rotY) > 0.001 || lifting;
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
      alive = false; ro.disconnect(); seen.disconnect(); renderer.setAnimationLoop(null);
      for (const m of meshes) { m.geometry.dispose(); m.material.dispose(); }
      renderer.dispose(); canvas.remove();
    },
  };
}
