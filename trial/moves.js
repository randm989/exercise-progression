// The moves this trial can show. Each is two poses, the start and the hard end of a rep, and everything between is worked out.
// Distances are the model's own (it stands 1.8 tall), x is the left side and is mirrored, +z is ahead. How a pose is written: rig.js.
// first: 'top' when a rep begins by lowering. view: the side it's seen from, in degrees around,
// with the camera far enough back to fit the whole rep.
const STAND = { at: [0.1, 0.075, -0.05] };
const SEAT = -0.4; // how far the hips come down to sit
const still = (x) => [x, x];

export const POSES = {
  goblet_squat: { first: 'top', view: 38, gear: ['goblet'], pose: [
    { hips: [0, -0.46, -0.24], lean: [36, 26, 21, 6], legs: { at: [0.17, 0.075, -0.05], knee: [0.45, 0, 1], out: 18 }, arms: { in: 'chest', grip: [0.045, 1.33, 0.2], elbow: [0.25, -1, 0.1], palm: [-0.8, 0.5, 0.1] }, curl: 35 },
    { hips: [0, -0.005, 0], lean: [2, 0, 0, 0], legs: { at: [0.17, 0.075, -0.05], knee: [0.45, 0, 1], out: 18 }, arms: { in: 'chest', grip: [0.045, 1.33, 0.2], elbow: [0.25, -1, 0.1], palm: [-0.8, 0.5, 0.1] }, curl: 35 }] },
  leg_extension: { view: 62, gear: ['seat', 'shinpad'], pose: [
    { hips: [0, SEAT, 0], lean: [-12, -10, -8, 0], legs: { thigh: [0.12, 0, 1], bend: 95 }, arms: { grip: [0.24, 0.47, 0.05], elbow: [0.3, 0, -1], palm: [-1, 0, 0] } },
    { hips: [0, SEAT, 0], lean: [-12, -10, -8, 0], legs: { thigh: [0.12, 0, 1], bend: 6 }, arms: { grip: [0.24, 0.47, 0.05], elbow: [0.3, 0, -1], palm: [-1, 0, 0] } }] },
  lat_pulldown: { view: 146, gear: ['stool', 'kneepad', 'bar', ['cable', [0, 2.2, 0.16]]], pose: [
    { hips: [0, SEAT, 0], lean: [-4, -4, -4, -6], legs: { at: [0.17, 0.075, 0.42] }, arms: { grip: [0.4, 1.7, 0.13], elbow: [0.6, -1, -0.2], palm: [0, 0, 1] } },
    { hips: [0, SEAT, 0], lean: [-13, -14, -16, -16], legs: { at: [0.17, 0.075, 0.42] }, arms: { grip: [0.4, 1.17, 0.1], elbow: [0.5, -1, -0.5], palm: [0, 0, 1] } }] },
  pullup: { view: 152, gear: [['fixedbar', 2.2, 0.06]], pose: [
    { hips: [0, 0.12, 0], lean: [4, 0, 0, -8], legs: { thigh: [0.06, -1, 0.02], bend: 40, tip: 25 }, arms: { grip: [0.32, 2.2, 0.06], elbow: [0.7, -1, 0.1], palm: [0, 0, 1] } },
    { hips: [0, 0.54, -0.1], lean: [-2, -8, -12, -14], legs: { thigh: [0.06, -1, 0.02], bend: 70, tip: 25 }, arms: { grip: [0.32, 2.2, 0.06], elbow: [0.6, -1, -0.2], palm: [0, 0, 1] } }] },
  straight_arm_pulldown: { view: 112, gear: ['bar', ['cable', [0, 2.1, 0.85]]], pose: [
    { hips: [0, -0.02, -0.08], lean: [22, 20, 18, 4], legs: STAND, arms: { upper: [0.05, 0.35, 1], toward: [0, 1, 0], bend: 14, palm: [0, -1, 0.3] } },
    { hips: [0, -0.02, -0.08], lean: [22, 20, 18, 6], legs: STAND, arms: { upper: [0.08, -1, 0.22], toward: [0, 0, 1], bend: 12, palm: [0, 0, -1] } }] },
  seated_cable_row: { view: 128, gear: ['lowseat', 'handle', ['cable', [0, 0.72, 1.35]]], pose: [
    { hips: [0, -0.48, 0], lean: [10, 14, 16, 4], legs: { at: [0.13, 0.17, 0.74], tip: -20 }, arms: { grip: [0.05, 0.93, 0.62], elbow: [0.3, -1, 0], palm: [-1, 0, 0] } },
    { hips: [0, -0.48, 0], lean: [-4, -5, -8, 0], legs: { at: [0.13, 0.17, 0.74], tip: -20 }, arms: { grip: [0.05, 0.74, 0.16], elbow: [0.35, -0.5, -1], palm: [-1, 0, 0] } }] },
  db_shoulder_press: { view: 28, gear: ['bench', 'dumbbells'], pose: [
    { hips: [0, SEAT, 0], lean: [-12, -12, -12, -4], legs: { at: [0.19, 0.075, 0.4] }, arms: { grip: [0.31, 1.19, -0.06], elbow: [0.7, -1, 0.35], palm: [0, 0, 1] } },
    { hips: [0, SEAT, 0], lean: [-12, -12, -12, -4], legs: { at: [0.19, 0.075, 0.4] }, arms: { grip: [0.2, 1.74, -0.13], elbow: [1, 0, 0.35], palm: [0, 0, 1] } }] },
  standing_db_press: { view: 28, gear: ['dumbbells'], pose: [
    { lean: [0, 0, 0, 0], legs: STAND, arms: { grip: [0.31, 1.56, 0.04], elbow: [0.7, -1, 0.35], palm: [0, 0, 1] } },
    { lean: [0, 0, -2, 0], legs: STAND, arms: { grip: [0.2, 2.12, -0.02], elbow: [1, 0, 0.35], palm: [0, 0, 1] } }] },
  lateral_raise: { view: 18, gear: ['dumbbells'], pose: [
    { lean: [4, 4, 4, 0], legs: STAND, arms: { upper: [0.16, -1, 0.05], toward: [0, 0, 1], bend: 14, palm: [-1, 0, 0] } },
    { lean: [4, 4, 4, 0], legs: STAND, arms: { upper: [1, -0.08, 0.28], toward: [0, 0, 1], bend: 14, palm: [0, -1, 0] } }] },
  db_rdl: { first: 'top', view: 112, gear: ['dumbbells'], pose: [
    { hips: [0, -0.06, -0.25], lean: [66, 68, 66, 40], legs: { at: [0.1, 0.075, -0.05] }, arms: { upper: [0.04, -1, 0.0], toward: [0, 0, 1], bend: 5, twist: 170 } },
    { hips: [0, -0.003, 0], lean: [0, 0, 0, 0], legs: { at: [0.1, 0.075, -0.05] }, arms: { upper: [0.12, -1, 0.14], toward: [0, 0, 1], bend: 5, twist: 150 } }] },
  seated_leg_curl: { view: 118, gear: ['seat', 'heelpad'], pose: [
    { hips: [0, SEAT, 0], lean: [-14, -12, -8, 0], legs: { thigh: [0.12, 0, 1], bend: 8 }, arms: { grip: [0.24, 0.47, 0.05], elbow: [0.3, 0, -1], palm: [-1, 0, 0] } },
    { hips: [0, SEAT, 0], lean: [-14, -12, -8, 0], legs: { thigh: [0.12, 0, 1], bend: 105 }, arms: { grip: [0.24, 0.47, 0.05], elbow: [0.3, 0, -1], palm: [-1, 0, 0] } }] },
  db_curl: { view: 30, gear: ['dumbbells'], pose: [
    { legs: STAND, arms: { upper: [0.14, -1, 0], toward: [0.05, 0, 1], bend: 8, twist: 0 } },
    { legs: STAND, arms: { upper: [0.14, -1, 0.1], toward: [0.05, 0, 1], bend: 134, twist: 0 } }] },
  hammer_curl: { view: 40, gear: ['dumbbells'], pose: [
    { legs: STAND, arms: { upper: [0.14, -1, 0], toward: [0.05, 0, 1], bend: 8, twist: 90 } },
    { legs: STAND, arms: { upper: [0.14, -1, 0.1], toward: [0.05, 0, 1], bend: 130, twist: 90 } }] },
  cable_pushdown: { view: 122, gear: ['bar', ['cable', [0, 2.05, 0.42]]], pose: [
    { hips: [0, 0, -0.03], lean: [8, 10, 10, 4], legs: STAND, arms: { upper: [0.05, -1, 0.12], toward: [-0.12, 0, 1], bend: 112, palm: [0, -1, 0.4] } },
    { hips: [0, 0, -0.03], lean: [8, 10, 10, 4], legs: STAND, arms: { upper: [0.05, -1, 0.12], toward: [-0.12, 0, 1], bend: 6, palm: [0, 0, -1] } }] },
  standing_calf_raise: { view: 140, gear: ['step', 'shoulderpads'], pose: [
    { hips: [0, 0.075, 0], legs: { at: [0.1, 0.15, -0.055], tip: -16, out: 4 }, arms: { grip: [0.23, 1.53, 0.17], elbow: [0.5, -1, 0], palm: [0, 0, 1] } },
    { hips: [0, 0.2, 0.03], legs: { at: [0.1, 0.275, -0.025], tip: 38, out: 4 }, arms: { grip: [0.23, 1.655, 0.2], elbow: [0.5, -1, 0], palm: [0, 0, 1] } }] },
};
export const REST = { view: 0, gear: [], pose: still({ legs: { at: [0.077, 0.075, -0.05] }, arms: { upper: [0.18, -1, -0.02], toward: [0, 0, 1], bend: 10, twist: 40 }, curl: 25 }) };

export function blend(a, b, t) {
  if (typeof a === 'number') return a + (b - a) * t;
  if (Array.isArray(a)) return a.map((x, i) => blend(x, b[i], t));
  if (a && typeof a === 'object') return Object.fromEntries(Object.keys(a).map((k) => [k, blend(a[k], b?.[k] ?? a[k], t)]));
  return a;
}
