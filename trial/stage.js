// The moving body on the trial's stage: one move at a time, with the muscle it's for lit up.
import * as THREE from '../src/vendor/three.module.min.js';
import { strainColor } from '../src/body.js';
import { POSES, REST, blend } from './moves.js';
import { Rig, loadParts } from './rig.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const BONE = '#d9d0bd', PLAIN = new THREE.Color('#5d4c43'), LIT = new THREE.Color('#ff9d2e'), HELP = new THREE.Color('#9a6b3c'), SORE = new THREE.Color('#e5484d');
const UP = 1.1, HOLD = 0.25, DOWN = 1.9, WAIT = 0.45; // seconds: up, a beat, slowly down, a breath

export async function mountStage(el, { onMuscle }) {
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  el.append(renderer.domElement);
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(28, 1, 0.1, 20);
  scene.add(new THREE.HemisphereLight(0xeef4ff, 0x1a1714, 1.35));
  const key = new THREE.DirectionalLight(0xffffff, 1.7), rim = new THREE.DirectionalLight(0xffd9a0, 1.5);
  scene.add(key, rim, key.target, rim.target);
  const rig = new Rig(await loadParts(new URL('../src/models/body.glb', import.meta.url)), (p) => new THREE.MeshStandardMaterial(
    p.group === 'bone' ? { color: BONE, roughness: 0.7 } : p.group === 'other' ? { color: '#4a3d36', roughness: 0.6 } : { color: PLAIN, roughness: 0.45, metalness: 0.08 }));
  scene.add(rig.group);
  const muscles = rig.meshes.filter((m) => m.userData.side);

  // ---------- gear ----------
  const steel = new THREE.MeshStandardMaterial({ color: '#8d8f92', roughness: 0.35, metalness: 0.7 }), iron = new THREE.MeshStandardMaterial({ color: '#2f3033', roughness: 0.55, metalness: 0.4 }),
    pad = new THREE.MeshStandardMaterial({ color: '#35302b', roughness: 0.8 });
  const gear = new THREE.Group(); scene.add(gear);
  let follow = []; // what moves with the hands or legs, called after each pose
  const mesh = (geo, mat, x = 0, y = 0, z = 0) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); return m; };
  const rod = (r, len, mat) => new THREE.Mesh(new THREE.CylinderGeometry(r, r, len, 16), mat);
  const box = (w, h, d, mat, x, y, z) => mesh(new THREE.BoxGeometry(w, h, d), mat, x, y, z);
  const span = (m, a, b) => { m.position.copy(a).add(b).multiplyScalar(0.5); m.scale.y = a.distanceTo(b); m.quaternion.setFromUnitVectors(V(0, 1, 0), b.clone().sub(a).normalize()); };
  const middle = () => rig.grips.L.at.clone().add(rig.grips.R.at).multiplyScalar(0.5);
  function dumbbell(size = 1) {
    const g = new THREE.Group(), handle = rod(0.013, 0.16, steel); g.add(handle);
    for (const s of [-1, 1]) { const w = rod(0.05 * size, 0.055 * size, iron); w.position.y = s * (0.06 + 0.03 * size); g.add(w); }
    return g;
  }
  const GEAR = {
    dumbbells() {
      for (const s of ['L', 'R']) {
        const d = dumbbell(); gear.add(d);
        follow.push(() => { const g = rig.grips[s]; d.position.copy(g.at); d.quaternion.setFromUnitVectors(V(0, 1, 0), V(0, 0, 0).crossVectors(g.dir, g.palm).normalize()); });
      }
    },
    goblet() { const d = dumbbell(1.5); gear.add(d); follow.push(() => { const q = rig.bone('chest').quaternion; d.position.copy(middle()).add(V(0, -0.03, 0.015).applyQuaternion(q)); d.quaternion.copy(q); }); },
    bar() { const b = rod(0.012, 1, steel); gear.add(b); follow.push(() => { const L = rig.grips.L.at, R = rig.grips.R.at, out = L.clone().sub(R).normalize().multiplyScalar(0.07); span(b, R.clone().sub(out), L.clone().add(out)); }); },
    handle() { const b = rod(0.012, 1, steel); gear.add(b); follow.push(() => span(b, rig.grips.R.at, rig.grips.L.at)); },
    cable(from) {
      const c = rod(0.0045, 1, steel), wheel = rod(0.05, 0.03, iron), a = V(...from); wheel.rotation.z = Math.PI / 2; wheel.position.copy(a); gear.add(c, wheel);
      const post = a.z + 0.09; gear.add(box(0.07, a.y + 0.1, 0.05, iron, 0, (a.y + 0.1) / 2, post + 0.03));
      follow.push(() => span(c, a, middle()));
    },
    fixedbar(y, z) { const b = rod(0.015, 1.15, steel); b.rotation.z = Math.PI / 2; b.position.set(0, y, z); gear.add(b, box(0.05, y, 0.05, iron, 0.58, y / 2, z), box(0.05, y, 0.05, iron, -0.58, y / 2, z)); },
    seat() { back(-13); gear.add(box(0.4, 0.07, 0.4, pad, 0, 0.375, 0.1), box(0.09, 0.34, 0.09, iron, 0, 0.17, 0.08)); },
    bench() { back(-13); gear.add(box(0.3, 0.07, 0.38, pad, 0, 0.375, 0.08), box(0.07, 0.34, 0.07, iron, 0, 0.17, 0.05), box(0.44, 0.04, 0.06, iron, 0, 0.02, 0.18), box(0.44, 0.04, 0.06, iron, 0, 0.02, -0.4), box(0.06, 0.04, 0.6, iron, 0, 0.03, -0.1)); },
    stool() { gear.add(box(0.36, 0.07, 0.34, pad, 0, 0.375, 0.02), box(0.09, 0.34, 0.09, iron, 0, 0.17, 0.02)); },
    lowseat() { gear.add(box(0.34, 0.06, 0.42, pad, 0, 0.3, 0.03), box(0.08, 0.28, 0.1, iron, 0, 0.14, 0), box(0.44, 0.26, 0.03, iron, 0, 0.16, 0.89), box(0.07, 0.05, 0.95, iron, 0, 0.05, 0.45)); },
    kneepad() { const p = rod(0.055, 0.5, pad); p.rotation.z = Math.PI / 2; p.position.set(0, 0.66, 0.3); gear.add(p, box(0.05, 0.6, 0.05, iron, 0, 0.32, 0.36)); },
    shinpad: () => roller(0.085), heelpad: () => roller(-0.105),
    step() { gear.add(box(0.55, 0.07, 0.18, iron, 0, 0.035, 0.08)); },
    shoulderpads() {
      for (const s of ['L', 'R']) { const p = box(0.1, 0.06, 0.2, pad, 0, 0, 0); gear.add(p); follow.push(() => p.position.copy(rig.bone(`scap${s}`).position).add(V(s === 'L' ? 0.1 : -0.1, 0.085, 0))); }
      const h = box(0.42, 0.05, 0.05, iron, 0, 0, 0); gear.add(h); follow.push(() => h.position.copy(middle()));
    },
  };
  function back(deg) { const b = box(0.28, 0.74, 0.06, pad, 0, 0.38, 0), g = new THREE.Group(); g.add(b); g.position.set(0, 0.4, -0.17); g.rotation.x = (deg * Math.PI) / 180; gear.add(g); }
  function roller(side) { // across both shins, just above the feet
    const p = rod(0.05, 0.42, pad); p.rotation.z = Math.PI / 2; gear.add(p);
    follow.push(() => { const b = rig.bone('footL').position, q = rig.bone('shinL').quaternion; p.position.copy(b).add(V(0, 0.1, side).applyQuaternion(q)); p.position.x = 0; });
  }

  // ---------- what's shown ----------
  let show = REST, from = REST.pose[0], at = 1, clock = 0, playing = false, colors = null, main = [], help = [], sore = new Set(), spin = 0;
  let cam = { yaw: 0, y: 0.92, far: 4.1, z: 0 }, goal = { ...cam };
  const color = new THREE.Color();
  function paint(effort) {
    for (const m of muscles) {
      const g = m.userData.group, mat = m.material;
      let glow = 0;
      if (colors) { color.copy(strainColor(colors[g])); glow = 0.12; }
      else if (main.includes(g)) { color.copy(LIT).lerp(PLAIN, 0.38 * (1 - effort)); glow = 0.1 + 0.5 * effort; }
      else if (help.includes(g)) { color.copy(HELP); glow = 0.05 + 0.1 * effort; }
      else color.copy(PLAIN);
      if (sore.has(g)) { color.copy(SORE); glow = 0.35; }
      mat.color.lerp(color, 0.25); mat.emissive.copy(mat.color); mat.emissiveIntensity += (glow - mat.emissiveIntensity) * 0.25;
    }
  }
  const ease = (t) => 0.5 - 0.5 * Math.cos(Math.PI * Math.min(1, Math.max(0, t)));
  function phase() { // 0 at the start of a rep, 1 at its hard end
    if (show === REST) return 0;
    const top = show.first === 'top', c = clock % (UP + HOLD + DOWN + WAIT);
    return top ? (c < DOWN ? 1 - ease(c / DOWN) : c < DOWN + HOLD ? 0 : c < DOWN + HOLD + UP ? ease((c - DOWN - HOLD) / UP) : 1)
      : c < UP ? ease(c / UP) : c < UP + HOLD ? 1 : c < UP + HOLD + DOWN ? 1 - ease((c - UP - HOLD) / DOWN) : 0;
  }
  const working = () => { const top = show.first === 'top', p = phase(); return playing ? (top ? 0.35 + 0.65 * (1 - Math.abs(p * 2 - 0.7)) : p) : 0.3; };

  function draw(dt) {
    if (playing) clock += dt;
    const p = phase();
    let pose = blend(show.pose[0], show.pose[1], p);
    if (at < 1) at = Math.min(1, at + dt / 0.45);
    rig.pose(pose);
    follow.forEach((f) => f());
    paint(Math.max(0, Math.min(1, working())));
    if (colors && !reduced) spin += dt * 0.35;
    const k = 1 - Math.exp(-dt * 7);
    for (const n of ['yaw', 'y', 'far', 'z']) cam[n] += (goal[n] - cam[n]) * k;
    const yaw = cam.yaw + (colors ? spin : 0) + (playing && !reduced ? Math.sin(clock * 0.35) * 0.12 : 0);
    camera.position.set(Math.sin(yaw) * cam.far, cam.y + 0.1 * cam.far, cam.z + Math.cos(yaw) * cam.far);
    camera.lookAt(0, cam.y, cam.z);
    // The lights go round with the camera, so a back view is lit as well as a front one.
    key.position.set(Math.sin(yaw + 0.6) * 3, 3.2, Math.cos(yaw + 0.6) * 3); rim.position.set(Math.sin(yaw + 3.7) * 3, 2.4, Math.cos(yaw + 3.7) * 3);
    renderer.render(scene, camera);
  }

  // Far enough back that both ends of the rep fit, whatever shape the stage has.
  let reach = null;
  function measure() {
    reach = { lo: 9, hi: -9, out: 0 };
    const front = [9, -9];
    for (const p of show.pose) {
      rig.pose(p);
      for (const b of [...rig.bones.map((x) => x.position), rig.follow('head', V(0, 1.8, 0)), rig.grips.L.at]) { reach.lo = Math.min(reach.lo, b.y); reach.hi = Math.max(reach.hi, b.y); reach.out = Math.max(reach.out, Math.abs(b.x)); front[0] = Math.min(front[0], b.z); front[1] = Math.max(front[1], b.z); }
    }
    reach.z = (front[0] + front[1]) / 2; reach.deep = (front[1] - front[0]) / 2;
  }
  function frame() {
    const tan = Math.tan((camera.fov * Math.PI) / 360), room = 1 - Math.min(0.25, 58 / (el.clientHeight || 400)), tall = (reach.hi - reach.lo + 0.2) / room, turn = Math.abs(Math.sin(goal.yaw)), wide = 2 * Math.max(reach.out * Math.sqrt(1 - turn * turn) + reach.deep * turn, 0.3) + 0.2;
    // Looks a little high, so the body stands below the exercise's name.
    goal.y = (reach.hi + reach.lo) / 2 + (tall * (1 - room)) / 2; goal.far = Math.max(tall / 2 / tan, wide / 2 / tan / camera.aspect) + 0.25; goal.z = reach.z;
  }

  let last = 0;
  renderer.setAnimationLoop((t) => {
    if (document.hidden || t - last < 30) return; // about 30 pictures a second is plenty, and kinder to the battery
    draw(Math.min(0.1, (t - last) / 1000)); last = t;
  });
  function resize() { const w = el.clientWidth, h = el.clientHeight; if (!w || !h) return; renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix(); if (reach) { frame(); cam.y = goal.y; cam.far = goal.far; } }
  new ResizeObserver(resize).observe(el); resize();

  return {
    // move: an id from moves.js, or null for the standing body in its strain colors.
    show(move, { lit = [], helping = [], strain = null } = {}) {
      show = POSES[move] ?? REST; colors = strain; main = lit; help = helping; clock = 0; playing = Boolean(POSES[move]) && !reduced;
      while (gear.children.length) { const c = gear.children[0]; gear.remove(c); c.traverse((x) => x.geometry?.dispose()); }
      follow = [];
      for (const g of show.gear) { const [n, ...rest] = Array.isArray(g) ? g : [g]; GEAR[n](...rest); }
      goal = { yaw: (show.view * Math.PI) / 180, y: 0, far: 0, z: 0 };
      measure(); frame();
      if (strain) { spin = 0; goal.yaw = 0.35; }
      cam = { ...goal };
    },
    play(on) { playing = on && !reduced && show !== REST; if (!on) clock = 0; },
    flip() { goal.yaw += Math.PI; },
    sore(list) { sore = new Set(list); },
    tap(x, y) { const r = el.getBoundingClientRect(), hit = rig.pick(x - r.left, y - r.top, camera, r.width, r.height); onMuscle(hit?.group ?? null); return hit; },
    // For pictures: hold a rep still at a point from 0 to 1.
    freeze(t) { renderer.setAnimationLoop(null); const s = show.pose; show = { ...show, pose: still(blend(s[0], s[1], t)) }; playing = false; for (let i = 0; i < 25; i++) draw(0.03); },
  };
}
const still = (x) => [x, x];
