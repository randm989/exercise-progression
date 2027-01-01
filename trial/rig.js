// Makes the still body model (src/models/body.glb) move. The model has no joints, so this file gives it some: every bone is
// one rigid piece, and every muscle stretches between the bones it crosses. A pose says where the hips, hands and feet
// are (trial/moves.js), and the elbows and knees are worked out from that.
import * as THREE from '../src/vendor/three.module.min.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const rad = (d) => (d * Math.PI) / 180;
const step = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

// Joint centers in the model's own space, read off the bones. The left side; x is mirrored for the right. +y up, +z ahead.
const J = {
  pelvis: V(0, 0.905, -0.018), spine: V(0, 1.06, -0.045), chest: V(0, 1.22, -0.05), neck: V(0, 1.53, -0.03), head: V(0, 1.64, -0.02),
  scap: V(0.03, 1.46, 0.0), upper: V(0.176, 1.457, -0.038), fore: V(0.236, 1.158, -0.046), mid: V(0.262, 1.03, -0.022),
  hand: V(0.284, 0.898, 0.006), grip: V(0.294, 0.808, 0.032), knuckle: V(0.292, 0.812, 0.03), finger: V(0.292, 0.772, 0.045),
  thigh: V(0.066, 0.904, -0.018), shin: V(0.08, 0.455, -0.044), foot: V(0.077, 0.075, -0.05), toe: V(0.095, 0.012, 0.045),
};
const flip = (v, s) => V(v.x * s, v.y, v.z);
const TORSO = ['pelvis', 'spine', 'chest', 'neck', 'head'];
const LIMB = ['scap', 'upper', 'fore', 'mid', 'hand', 'knuckle', 'finger', 'thigh', 'shin', 'foot'];
const NAMES = [...TORSO, ...LIMB.map((n) => `${n}L`), ...LIMB.map((n) => `${n}R`)];
const ID = Object.fromEntries(NAMES.map((n, i) => [n, i]));
const restOf = (n) => (TORSO.includes(n) ? J[n] : flip(J[n.slice(0, -1)], n.endsWith('L') ? 1 : -1));

// ---------- which joints each point of the model follows ----------

const torso = (y) => {
  const a = step(0.98, 1.1, y), b = step(1.14, 1.28, y), c = step(1.5, 1.57, y), d = step(1.6, 1.66, y);
  return { pelvis: 1 - a, spine: a * (1 - b), chest: b * (1 - c), neck: c * (1 - d), head: d };
};
// How far down the arm a point is, in heights the model is standing at.
const arm = (y) => {
  const el = step(1.19, 1.125, y), md = step(1.11, 0.97, y), hd = step(0.99, 0.905, y), k = step(0.83, 0.8, y), f = step(0.785, 0.765, y);
  return { upper: 1 - el, fore: el * (1 - md), mid: el * md * (1 - hd), hand: el * hd * (1 - k), knuckle: el * hd * k * (1 - f), finger: el * hd * k * f };
};
const leg = (y) => {
  const kn = step(0.5, 0.41, y), an = step(0.12, 0.07, y);
  return { thigh: 1 - kn, shin: kn * (1 - an), foot: an };
};
const mix = (a, b, t) => {
  const out = {};
  for (const [k, w] of Object.entries(a)) out[k] = (out[k] ?? 0) + w * (1 - t);
  for (const [k, w] of Object.entries(b)) out[k] = (out[k] ?? 0) + w * t;
  return out;
};
const MUSCLE = {
  forearms: (x, y) => arm(Math.min(y, 1.165)),
  bicepsLong: (x, y) => mix(mix({ upper: 1 }, { fore: 1 }, step(1.2, 1.13, y)), { scap: 1 }, step(1.42, 1.48, y)),
  tricepsLong: (x, y) => mix(mix({ upper: 1 }, { fore: 1 }, step(1.185, 1.15, y)), { scap: 1 }, step(1.38, 1.43, y)),
  tricepsLateral: (x, y) => mix({ upper: 1 }, { fore: 1 }, step(1.185, 1.15, y)),
  frontDelts: (x, y) => mix({ scap: 1 }, { upper: 1 }, step(0.13, 0.2, x) * step(1.5, 1.42, y)),
  sideDelts: (x, y) => mix({ scap: 1 }, { upper: 1 }, step(1.5, 1.44, y)),
  rotatorCuff: (x) => mix({ scap: 1 }, { upper: 1 }, step(0.15, 0.19, x)),
  chestLower: (x, y) => mix(torso(y), { upper: 1 }, step(0.1, 0.19, x)),
  lats: (x, y) => mix(torso(y), { upper: 1 }, step(0.11, 0.17, x) * step(1.24, 1.38, y)),
  upperBack: (x, y) => mix(torso(y), { scap: 1 }, step(0.05, 0.13, x) * step(1.2, 1.32, y)),
  lowerBack: (x, y) => torso(y), abs: (x, y) => torso(y), obliques: (x, y) => torso(y), neckFront: (x, y) => torso(y), neckBack: (x, y) => torso(y),
  serratus: (x, y) => mix(torso(y), { scap: 1 }, 0.4),
  adductors: (x, y) => mix(leg(y), { pelvis: 1 }, step(0.82, 0.93, y)), shins: (x, y) => leg(y),
  glutes: (x, y) => mix({ pelvis: 1 }, { thigh: 1 }, step(0.97, 0.8, y) * step(0.02, 0.09, x)),
  quads: (x, y) => mix(leg(y), { pelvis: 1 }, step(0.88, 0.96, y)),
  hamstrings: (x, y) => mix(leg(y), { pelvis: 1 }, step(0.79, 0.86, y)),
  gastrocnemius: (x, y) => leg(y), soleus: (x, y) => leg(y),
};
MUSCLE.bicepsShort = MUSCLE.bicepsLong; MUSCLE.rearDelts = MUSCLE.frontDelts; MUSCLE.chestUpper = MUSCLE.chestLower;
MUSCLE.trapsUpper = MUSCLE.trapsLower = MUSCLE.upperBack; MUSCLE.abductors = MUSCLE.hipFlexors = MUSCLE.glutes;

// A bone moves whole, by where its middle is. c: that middle, x already on the left side.
function boneWeights(c, lo) {
  if (c.x > 0.185 && c.y < 1.4) { // arm and hand
    if (c.y > 1.25) return { upper: 1 };
    if (c.y > 0.95) return null; // radius and ulna turn along their length
    return c.y < 0.777 ? { finger: 1 } : c.y < 0.83 ? { knuckle: 1 } : { hand: 1 };
  }
  if (c.y > 1.4 && c.x > 0.1 && c.z < -0.03 && lo > 1.3) return { scap: 1 };
  if (c.x > 0.05 && c.x < 0.13 && lo > 1.42 && c.y < 1.53) return { scap: 0.7, chest: 0.3 }; // collarbone
  if (c.y < 0.85 && c.x > 0.02) return c.y > 0.55 ? { thigh: 1 } : c.y > 0.43 ? { shin: 0.45, thigh: 0.55 } : c.y > 0.1 ? { shin: 1 } : { foot: 1 };
  return torso(c.y > 0.9 && c.y < 1.03 ? 0.9 : c.y);
}
function otherWeights(c, x, y, lo) {
  if (c.x > 0.185) return c.y > 1.12 ? MUSCLE.tricepsLateral(x, y) : arm(y);
  if (c.y < 0.88 && c.x > 0.012) return mix(leg(y), { pelvis: 1 }, step(0.82, 0.93, y));
  if (c.y > 1.2 && c.x > 0.1 && lo > 1.15) return mix(torso(y), { scap: 1 }, 0.4);
  return torso(y);
}

// Splits a mesh into its separate pieces: the piece number of every point.
function pieces(count, idx) {
  const up = new Int32Array(count).map((_, i) => i);
  const top = (i) => { while (up[i] !== i) { up[i] = up[up[i]]; i = up[i]; } return i; };
  for (let i = 0; i < idx.length; i += 3) { const a = top(idx[i]); up[top(idx[i + 1])] = a; up[top(idx[i + 2])] = a; }
  return up.map((_, i) => top(i));
}

function skin(part, pos) {
  const n = pos.length / 3, si = new Uint16Array(n * 4), sw = new Float32Array(n * 4);
  let mids = null, piece = null;
  if (!part.side) {
    piece = pieces(n, part.idx); mids = new Map();
    for (let i = 0; i < n; i++) {
      const m = mids.get(piece[i]) ?? mids.set(piece[i], { x: 0, y: 0, z: 0, n: 0, lo: 9 }).get(piece[i]);
      m.x += pos[i * 3]; m.y += pos[i * 3 + 1]; m.z += pos[i * 3 + 2]; m.n++; m.lo = Math.min(m.lo, pos[i * 3 + 1]);
    }
    for (const m of mids.values()) { m.x /= m.n; m.y /= m.n; m.z /= m.n; m.s = m.x < 0 ? 'R' : 'L'; m.c = { x: Math.abs(m.x), y: m.y, z: m.z }; if (part.group === 'bone') m.w = boneWeights(m.c, m.lo); }
  }
  for (let i = 0; i < n; i++) {
    const m = mids?.get(piece[i]), s = m ? m.s : part.side > 0 ? 'L' : 'R', x = pos[i * 3] * (s === 'L' ? 1 : -1), y = pos[i * 3 + 1];
    const w = m ? (part.group === 'bone' ? m.w ?? arm(Math.min(y, 1.12)) : otherWeights(m.c, x, y, m.lo)) : MUSCLE[part.group](x, y);
    const best = Object.entries(w).filter(([, v]) => v > 0.001).sort((a, b) => b[1] - a[1]).slice(0, 4), sum = best.reduce((a, [, v]) => a + v, 0);
    best.forEach(([k, v], j) => { si[i * 4 + j] = ID[TORSO.includes(k) ? k : k + s]; sw[i * 4 + j] = v / sum; });
  }
  return { si, sw };
}

export async function loadParts(url) {
  const buf = await (await fetch(url)).arrayBuffer();
  const jsonLen = new DataView(buf).getUint32(12, true), gltf = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 20, jsonLen))), bin = 20 + jsonLen + 8;
  const Types = { 5122: Int16Array, 5123: Uint16Array, 5125: Uint32Array };
  const read = (i) => { const a = gltf.accessors[i]; return new Types[a.componentType](buf, bin + gltf.bufferViews[a.bufferView].byteOffset + (a.byteOffset || 0), a.count * (a.type === 'VEC3' ? 3 : 1)); };
  return gltf.nodes.map((n) => {
    const p = gltf.meshes[n.mesh].primitives[0];
    return { ...n.extras, idx: read(p.indices), pos: Float32Array.from(read(p.attributes.POSITION), (v) => v * n.scale[0]) };
  });
}

// ---------- posing ----------

const basis = (dir, n) => { // turns the model's axes so y runs along dir and x lies as close to n as it can
  const y = dir.clone().normalize(), x = n.clone().addScaledVector(y, -n.dot(y)).normalize();
  return new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, V(0, 0, 0).crossVectors(x, y)));
};
const between = (rest, now) => now.multiply(rest.invert());
const pitch = (d) => new THREE.Quaternion().setFromAxisAngle(V(1, 0, 0), rad(d));

export class Rig {
  constructor(parts, materialFor) {
    this.group = new THREE.Group();
    this.bones = NAMES.map((n) => { const b = new THREE.Bone(); b.position.copy(restOf(n)); this.group.add(b); return b; });
    const skeleton = new THREE.Skeleton(this.bones, NAMES.map((n) => { const p = restOf(n); return new THREE.Matrix4().makeTranslation(-p.x, -p.y, -p.z); }));
    this.meshes = parts.map((p) => {
      const geo = new THREE.BufferGeometry(), { si, sw } = skin(p, p.pos);
      geo.setAttribute('position', new THREE.BufferAttribute(p.pos, 3));
      geo.setAttribute('skinIndex', new THREE.BufferAttribute(si, 4));
      geo.setAttribute('skinWeight', new THREE.BufferAttribute(sw, 4));
      geo.setIndex(new THREE.BufferAttribute(p.idx, 1));
      geo.computeVertexNormals();
      const m = new THREE.SkinnedMesh(geo, materialFor(p));
      m.userData = { group: p.group, side: p.side };
      m.frustumCulled = false;
      m.bind(skeleton, new THREE.Matrix4());
      this.group.add(m);
      return m;
    });
    this.grips = { L: { at: V(0, 0, 0), dir: V(0, -1, 0), palm: V(0, 0, 1) }, R: { at: V(0, 0, 0), dir: V(0, -1, 0), palm: V(0, 0, 1) } };
  }

  bone(name) { return this.bones[ID[name]]; }
  set(name, pos, q) { const b = this.bone(name); b.position.copy(pos); b.quaternion.copy(q); }
  // Where a point of the standing model has gone, following one joint.
  follow(name, rest) { const b = this.bone(name); return rest.clone().sub(restOf(name)).applyQuaternion(b.quaternion).add(b.position); }

  // p: { hips: [x,y,z] moved from standing, lean: [pelvis, spine, chest, head] in degrees forward, arms, legs, grip }
  pose(p) {
    const [hx, hy, hz] = p.hips ?? [0, 0, 0], lean = p.lean ?? [0, 0, 0, 0];
    this.set('pelvis', J.pelvis.clone().add(V(hx, hy, hz)), pitch(lean[0]));
    TORSO.slice(1, 4).forEach((n, i) => this.set(n, this.follow(TORSO[i], J[n]), pitch(lean[Math.min(i + 1, 2)])));
    this.bone('neck').quaternion.copy(pitch((lean[2] + lean[3]) / 2));
    this.set('head', this.follow('neck', J.head), pitch(lean[3]));
    for (const s of ['L', 'R']) { this.arm(s, p.arms, p.curl ?? 80); this.leg(s, p.legs); }
  }

  // Two ways to place an arm. grip: where the palm goes (in: 'chest' moves it with the chest), elbow: the way the elbow points.
  // Or upper: the way the upper arm points, bend: degrees at the elbow, toward: the way the forearm folds.
  // palm: the way the palm faces, or twist: degrees turned in from palms forward.
  arm(s, a, curl) {
    const k = s === 'L' ? 1 : -1, m = (v) => V(v[0] * k, v[1], v[2]), chest = this.bone('chest');
    const len1 = J.upper.distanceTo(J.fore), len2 = J.fore.distanceTo(J.grip);
    const place = (v) => (a.in === 'chest' ? this.follow('chest', m(v)) : m(v));
    const down = V(0, -1, 0).applyQuaternion(chest.quaternion);
    let shoulder = this.follow('chest', flip(J.upper, k)), u, f, n;
    for (let round = 0; round < 3; round++) {
      if (a.grip) {
        const goal = place(a.grip), to = goal.clone().sub(shoulder), d = Math.min(to.length(), (len1 + len2) * 0.995);
        to.normalize();
        const along = (len1 * len1 - len2 * len2 + d * d) / (2 * d), out = Math.sqrt(Math.max(0, len1 * len1 - along * along));
        const pole = m(a.elbow); if (a.in === 'chest') pole.applyQuaternion(chest.quaternion);
        pole.addScaledVector(to, -pole.dot(to)).normalize();
        u = to.clone().multiplyScalar(along).addScaledVector(pole, out).normalize();
        f = to.clone().multiplyScalar(d).addScaledVector(u, -len1).normalize();
        n = V(0, 0, 0).crossVectors(pole, to); // the elbow's hinge
      } else {
        u = m(a.upper).normalize();
        const toward = m(a.toward); toward.addScaledVector(u, -toward.dot(u)).normalize();
        f = u.clone().multiplyScalar(Math.cos(rad(a.bend))).addScaledVector(toward, Math.sin(rad(a.bend)));
        n = V(0, 0, 0).crossVectors(u, toward);
      }
      // The shoulder blade joins in above about 30 degrees, a third of the way.
      const up = (Math.acos(Math.min(1, Math.max(-1, u.dot(down)))) * 180) / Math.PI, lift = Math.max(0, up - 30) * 0.32 + (a.shrug ?? 0);
      const q = new THREE.Quaternion().setFromAxisAngle(V(0, 0, 1), rad(lift) * k).premultiply(chest.quaternion);
      this.set(`scap${s}`, this.follow('chest', flip(J.scap, k)), q);
      shoulder = this.follow(`scap${s}`, flip(J.upper, k));
    }
    if (n.lengthSq() < 1e-6) n = V(-1, 0, 0);
    n.normalize();
    const restN = V(-1, 0, 0), restU = flip(J.fore, k).sub(flip(J.upper, k)), restF = flip(J.grip, k).sub(flip(J.fore, k));
    const qu = between(basis(restU, restN), basis(u, n)), qf = between(basis(restF, restN), basis(f, n));
    this.set(`upper${s}`, shoulder, qu);
    this.set(`fore${s}`, this.follow(`upper${s}`, flip(J.fore, k)), qf);
    let twist = rad(a.twist ?? 0) * k;
    if (a.palm) {
      const now = V(0, 0, 1).applyQuaternion(qf), want = m(a.palm);
      now.addScaledVector(f, -now.dot(f)).normalize(); want.addScaledVector(f, -want.dot(f)).normalize();
      twist = Math.atan2(V(0, 0, 0).crossVectors(now, want).dot(f), now.dot(want));
      if (twist * k < -0.6) twist += k * Math.PI * 2; // forearms turn in, hardly out
    }
    const turn = (part) => new THREE.Quaternion().setFromAxisAngle(f, twist * part).multiply(qf);
    this.set(`mid${s}`, this.follow(`fore${s}`, flip(J.mid, k)), turn(0.5));
    const qh = turn(1);
    this.set(`hand${s}`, this.follow(`fore${s}`, flip(J.hand, k)), qh);
    // Fingers close around what is held: they fold toward the palm.
    const fold = (d) => new THREE.Quaternion().setFromAxisAngle(V(1, 0, 0), -rad(d));
    this.set(`knuckle${s}`, this.follow(`hand${s}`, flip(J.knuckle, k)), qh.clone().multiply(fold(curl)));
    this.set(`finger${s}`, this.follow(`knuckle${s}`, flip(J.finger, k)), qh.clone().multiply(fold(curl * 2)));
    const g = this.grips[s], palm = V(0, 0, 1).applyQuaternion(qh);
    g.dir.copy(f); g.palm.copy(palm); g.at.copy(this.follow(`hand${s}`, flip(J.grip, k))).addScaledVector(palm, 0.02);
  }

  // Feet: { at: [x,y,z] of the ankle, knee: the way the knee points, tip: degrees the heel is up }, or for legs that hang free
  // { thigh: the way it points, bend: degrees at the knee, tip }.
  leg(s, l) {
    const k = s === 'L' ? 1 : -1, m = (v) => V(v[0] * k, v[1], v[2]), hip = this.follow('pelvis', flip(J.thigh, k));
    const len1 = J.thigh.distanceTo(J.shin), len2 = J.shin.distanceTo(J.foot), tip = l.tip ?? 0;
    let t, h, n;
    if (l.at) {
      const to = m(l.at).sub(hip), d = Math.min(to.length(), (len1 + len2) * 0.998); to.normalize();
      const along = (len1 * len1 - len2 * len2 + d * d) / (2 * d), out = Math.sqrt(Math.max(0, len1 * len1 - along * along)), pole = m(l.knee ?? [0.15, 0, 1]);
      pole.addScaledVector(to, -pole.dot(to)).normalize();
      t = to.clone().multiplyScalar(along).addScaledVector(pole, out).normalize();
      h = to.clone().multiplyScalar(d).addScaledVector(t, -len1).normalize();
      n = V(0, 0, 0).crossVectors(to, pole);
    } else {
      t = m(l.thigh).normalize();
      const back = V(0, 0, -1).applyQuaternion(new THREE.Quaternion().setFromUnitVectors(V(0, -1, 0), t));
      h = t.clone().multiplyScalar(Math.cos(rad(l.bend))).addScaledVector(back, Math.sin(rad(l.bend)));
      n = V(0, 0, 0).crossVectors(back, t);
    }
    n.normalize(); // points to -x for a knee that bends backward
    const restN = V(-1, 0, 0);
    this.set(`thigh${s}`, hip, between(basis(flip(J.shin, k).sub(flip(J.thigh, k)), restN), basis(t, n)));
    const qs = between(basis(flip(J.foot, k).sub(flip(J.shin, k)), restN), basis(h, n));
    this.set(`shin${s}`, this.follow(`thigh${s}`, flip(J.shin, k)), qs);
    const flat = l.at ? new THREE.Quaternion().setFromAxisAngle(V(0, 1, 0), rad(l.out ?? 8) * k) : qs.clone();
    this.set(`foot${s}`, this.follow(`shin${s}`, flip(J.foot, k)), flat.multiply(pitch(tip)));
  }

  // The muscle under a tap, or null. Points of the muscles are placed as drawn, and the nearest to the camera near the finger wins.
  pick(x, y, camera, width, height, reach = 16) {
    const v = V(0, 0, 0); let best = null;
    this.group.updateMatrixWorld(true);
    for (const m of this.meshes) {
      if (!m.userData.side && m.userData.group !== 'bone') continue;
      const pos = m.geometry.attributes.position;
      for (let i = 0; i < pos.count; i++) {
        v.fromBufferAttribute(pos, i); m.applyBoneTransform(i, v); v.applyMatrix4(m.matrixWorld);
        const away = v.distanceTo(camera.position); v.project(camera);
        const dx = ((v.x + 1) / 2) * width - x, dy = ((1 - v.y) / 2) * height - y, off = Math.hypot(dx, dy);
        if (off > reach) continue;
        const cost = away + (off / reach) * 0.12 + (m.userData.side ? 0 : 0.05);
        if (!best || cost < best.cost) best = { cost, group: m.userData.side ? m.userData.group : null, mesh: m, at: v.clone() };
      }
    }
    return best;
  }
}
