// A second, finer heart for the ultrasound views: every chamber and vessel is a
// named space, so a cut through it can say what it went through. Same axes as
// anatomy.js: x to the patient's left, y up, z to the front, in millimeters.

import { add, blend, carve, cross, dot, ellipsoid, smoothstep, tube, unit } from './shapes.js';

/** The left ventricle's frame: toward the tip, toward the right ventricle, toward the wall it rests on. */
export const TIP = unit([0.58, -0.55, 0.60]);
export const SEPTAL = (() => {
  const v = [-0.66, -0.10, 0.74];
  return unit(add(v, TIP, -dot(v, TIP)));
})();
export const UNDER = cross(TIP, SEPTAL);
const FRAME = [TIP, SEPTAL, UNDER];

export const MIDDLE = [6, 6, -13]; // on the long axis, level with the valves
export const inLeft = (s, septal = 0, under = 0) => add(add(add(MIDDLE, TIP, s), SEPTAL, septal), UNDER, under);
export const depth = (x, y, z) => (x - MIDDLE[0]) * TIP[0] + (y - MIDDLE[1]) * TIP[1] + (z - MIDDLE[2]) * TIP[2];

/** Where each valve sits and which way blood goes through it. */
export const RINGS = {
  MV: { at: inLeft(0, -5, 2), way: TIP, r: 15 },
  AV: { at: [-1, 20, 5], way: unit([-0.36, 0.86, 0.36]), r: 11 },
  TV: { at: inLeft(-1, 41, 6), way: unit(add(TIP, SEPTAL, -0.18)), r: 16 },
  PV: { at: [9, 37, 21], way: unit([0.26, 0.88, -0.40]), r: 10.5 },
};
const past = ({ at, way }, d) => add(at, way, d);

const WALL = { right: 4.4, atria: 3.4, vessel: 3 };

// Lines through the middle of each vessel: [x, y, z, radius of the hollow].
const LINES = {
  'Ascending Aorta': [[...past(RINGS.AV, 0), 11], [...past(RINGS.AV, 9), 13.5], [-10, 41, 10, 12.5], [-11, 58, 7, 12.5], [-6, 71, 0, 12]],
  'Aortic Arch': [[-6, 71, 0, 12], [4, 78, -13, 11.5], [15, 77, -28, 11.2], [24, 69, -42, 11]],
  'Descending Aorta': [[24, 69, -42, 11], [28, 54, -57, 10.8], [27, 30, -66, 10.6], [23, 0, -69, 10.4], [18, -40, -69, 10]],
  'Main Pulmonary Artery': [[...past(RINGS.PV, 0), 10.5], [...past(RINGS.PV, 8), 12], [16, 52, 7, 11.5], [19, 57, -5, 11]],
  'Right Pulmonary Artery': [[17, 56, -7, 9.5], [4, 54, -15, 9.3], [-18, 52, -19, 8.8], [-56, 50, -22, 7.4]],
  'Left Pulmonary Artery': [[19, 57, -5, 10], [30, 57, -20, 8.6], [41, 56, -32, 7.6], [56, 56, -40, 6.8]],
  'Superior Vena Cava': [[-36, 34, -9, 9], [-36, 52, -4, 8.5], [-35, 70, -2, 8.2], [-33, 90, -2, 8]],
  'Inferior Vena Cava': [[-34, 0, -17, 9.5], [-33, -18, -22, 10], [-31, -44, -26, 10]],
  'Coronary Sinus': [[-23, -5, -17, 5], [-9, -12, -31, 4.6], [10, -6, -40, 4], [28, 6, -40, 3], [38, 16, -34, 2.2]],
  'Left Upper Pulmonary Vein': [[27, 33, -36, 7.4], [41, 39, -35, 6], [60, 45, -29, 5.4]],
  'Left Lower Pulmonary Vein': [[27, 18, -42, 6.8], [40, 14, -48, 5.8], [58, 9, -51, 5.2]],
  'Right Upper Pulmonary Vein': [[-13, 31, -34, 7.4], [-29, 36, -31, 6], [-56, 41, -22, 5.4]],
  'Right Lower Pulmonary Vein': [[-13, 18, -41, 6.8], [-28, 14, -44, 5.8], [-56, 10, -45, 5.2]],
  'Left Brachiocephalic Vein': [[-33, 86, -2, 7], [-15, 90, 11, 6.4], [6, 94, 9, 6.2], [36, 103, -4, 6]],
  'Brachiocephalic Artery': [[-7, 77, -2, 5], [-14, 90, -3, 4.6], [-22, 106, -3, 4.4]],
  'Left Common Carotid Artery': [[4, 84, -13, 4], [4, 95, -14, 3.6], [3, 108, -15, 3.4]],
  'Left Subclavian Artery': [[15, 84, -27, 4.4], [20, 95, -28, 4], [28, 107, -28, 3.8]],
};
const RIGHT_SIDE = ['Right Atrium', 'Right Ventricle', 'Right Ventricular Outflow', 'Right Atrial Appendage', 'Superior Vena Cava', 'Inferior Vena Cava', 'Coronary Sinus', 'Main Pulmonary Artery', 'Right Pulmonary Artery', 'Left Pulmonary Artery', 'Left Brachiocephalic Vein'];
/** Carries blood on its way to the lungs. */
export const isBlue = (name) => RIGHT_SIDE.includes(name);

const EARS = {
  'Left Atrial Appendage': [[30, 28, -24, 7.5], [39, 31, -13, 6.6], [42, 28, -1, 5], [38, 23, 8, 3.2]],
  'Right Atrial Appendage': [[-32, 30, 8, 8], [-24, 34, 17, 7], [-15, 33, 23, 4.6]],
};

const hollowTubes = Object.fromEntries(Object.entries({ ...LINES, ...EARS }).map(([name, line]) => [name, tube(line)]));
const wallOf = (name) => (name in EARS ? WALL.atria : name === 'Coronary Sinus' ? 2.6 : WALL.vessel);
const thick = (name, line) => tube(line.map(([x, y, z, r]) => [x, y, z, r + wallOf(name)]));
const vesselOuter = Object.entries(LINES).map(([name, line]) => thick(name, line));
const earOuter = Object.entries(EARS).map(([name, line]) => thick(name, line));

// Ventricles
const leftOuter = ellipsoid(MIDDLE, [86, 31, 31], FRAME);
const leftInner = ellipsoid(add(MIDDLE, TIP, -4), [79, 21.5, 21.5], FRAME);
const rightAt = inLeft(6, 21, 1);
const rightOuter = ellipsoid(rightAt, [66, 34, 34.5], FRAME);
const rightInner = ellipsoid(rightAt, [66 - WALL.right, 34 - WALL.right, 34.5 - WALL.right], FRAME);
const OUTFLOW = [[...inLeft(26, 34, -12), 15], [1, 13, 31, 14], [6, 26, 27, 12], [...RINGS.PV.at, 10.5]];
const rightOutflow = tube(OUTFLOW);
const rightOutflowOuter = tube(OUTFLOW.map(([x, y, z, r]) => [x, y, z, r + WALL.right]));
const leftOutflow = tube([[...inLeft(20, 6, -6), 11], [...past(RINGS.AV, -9), 11], [...RINGS.AV.at, 11]]);
const leftOutflowOuter = tube([[...inLeft(20, 6, -6), 13], [...past(RINGS.AV, -9), 14], [...past(RINGS.AV, 4), 14]]);

/** The two muscles that hold the mitral valve, from the wall toward the leaflets. */
export const PAPILLARY = [
  { name: 'Anterolateral Papillary Muscle', line: [[...inLeft(52, -13, -10), 6.5], [...inLeft(40, -11, -8.5), 5.6], [...inLeft(29, -8.5, -7), 3.6]] },
  { name: 'Posteromedial Papillary Muscle', line: [[...inLeft(52, 2, 16), 6.5], [...inLeft(40, 1.5, 13.5), 5.6], [...inLeft(29, 0.5, 10.5), 3.6]] },
];
const papillary = PAPILLARY.map(({ line }) => tube(line));

// Atria
const RA = [-34, 13, -8], LA = [5, 25, -31];
const inner = (a, b) => (x, y, z) => blend(a(x, y, z), b(x, y, z), 6);
const rightAtrium = inner(ellipsoid(RA, [20, 25, 22]), ellipsoid([-22, 11, -21], [14, 19, 16]));
const leftAtrium = inner(ellipsoid(LA, [27, 18.5, 16.5]), ellipsoid([-6, 16, -29], [15, 15, 13.5]));
const rightAtriumOuter = (x, y, z) => rightAtrium(x, y, z) - WALL.atria;
const leftAtriumOuter = (x, y, z) => leftAtrium(x, y, z) - WALL.atria;
const SEPTUM = 3; // the wall the two atria share
const between = ellipsoid([-13, 14, -20], [6, 14, 8]); // what fills the notch between them

// The way from each atrium down to its valve and just past it.
const leftDoor = tube([[...LA, 12], [...past(RINGS.MV, -4), 15], [...past(RINGS.MV, 3), 15]]);
const rightDoor = tube([[...RA, 14], [...past(RINGS.TV, -4), 16], [...past(RINGS.TV, 4), 16]]);

const beyond = ({ at, way }, x, y, z) => (x - at[0]) * way[0] + (y - at[1]) * way[1] + (z - at[2]) * way[2];

const leftVentricle = (x, y, z) => Math.max(leftInner(x, y, z), beyond(RINGS.AV, x, y, z), -beyond(RINGS.MV, x, y, z), -papillary[0](x, y, z), -papillary[1](x, y, z), shelfLeft(x, y, z));
const outflowLeft = (x, y, z) => Math.max(leftOutflow(x, y, z), beyond(RINGS.AV, x, y, z), -18 - beyond(RINGS.AV, x, y, z));
const aroundLeft = (x, y, z) => Math.min(Math.max(leftOuter(x, y, z), -4 - depth(x, y, z)), leftOutflowOuter(x, y, z), vesselOuter[0](x, y, z));

// The coronary sinus runs beside the right atrium with a wall between them, up to where it opens.
const [MOUTH] = LINES['Coronary Sinus'];
const sinusWall = (x, y, z) => Math.min(2.6 - hollowTubes['Coronary Sinus'](x, y, z), Math.hypot(x - MOUTH[0], y - MOUTH[1], z - MOUTH[2]) - 8);

const sinusDoor = (x, y, z) => Math.max(Math.hypot(x - MOUTH[0], y - MOUTH[1], z - MOUTH[2]) - 9.5, rightAtrium(x, y, z));

// Around each inflow valve a shelf of tissue parts the atrium from the ventricle.
const shelf = (ring) => (x, y, z) => {
  const s = beyond(ring, x, y, z);
  const thin = 2.2 - Math.abs(s);
  if (thin < 0) return thin;
  const off = Math.sqrt(Math.max((x - ring.at[0]) ** 2 + (y - ring.at[1]) ** 2 + (z - ring.at[2]) ** 2 - s * s, 0));
  return Math.min(thin, off - ring.r);
};
const shelfLeft = shelf(RINGS.MV), shelfRight = shelf(RINGS.TV);
const nearLeftAtrium = (x, y, z) => Math.min(leftAtrium(x, y, z), leftDoor(x, y, z));
const apart = 2.8; // the least flesh left between two neighbors

/** Every space with blood in it, by name, as a distance: below zero is inside. */
export const SPACES = {
  'Left Atrium': (x, y, z) => Math.max(blend(leftAtrium(x, y, z), leftDoor(x, y, z), 5), beyond(RINGS.MV, x, y, z), -leftOutflowOuter(x, y, z), -vesselOuter[0](x, y, z), shelfLeft(x, y, z)),
  'Left Ventricle': leftVentricle,
  'Left Ventricular Outflow': outflowLeft,
  'Right Atrium': (x, y, z) => Math.max(blend(rightAtrium(x, y, z), rightDoor(x, y, z), 5), beyond(RINGS.TV, x, y, z), -aroundLeft(x, y, z), SEPTUM - nearLeftAtrium(x, y, z), x + 9, sinusWall(x, y, z), shelfRight(x, y, z)),
  'Right Ventricle': (x, y, z) => Math.max(blend(blend(rightInner(x, y, z), rightDoor(x, y, z), 4), rightOutflow(x, y, z), 5), -beyond(RINGS.TV, x, y, z), beyond(RINGS.PV, x, y, z), -aroundLeft(x, y, z), apart - nearLeftAtrium(x, y, z), apart - hollowTubes['Coronary Sinus'](x, y, z), shelfRight(x, y, z)),
  'Right Ventricular Outflow': (x, y, z) => Math.max(rightOutflow(x, y, z), beyond(RINGS.PV, x, y, z), -26 - beyond(RINGS.PV, x, y, z), -aroundLeft(x, y, z)),
  ...hollowTubes,
};
// Each artery starts at its valve.
for (const [name, ring] of [['Ascending Aorta', 'AV'], ['Main Pulmonary Artery', 'PV']]) {
  const whole = hollowTubes[name];
  SPACES[name] = (x, y, z) => Math.max(whole(x, y, z), -beyond(RINGS[ring], x, y, z));
}
// Neighbors that lie against the aorta give way to it.
for (const name of ['Main Pulmonary Artery', 'Right Atrial Appendage']) {
  const whole = SPACES[name];
  SPACES[name] = (x, y, z) => Math.max(whole(x, y, z), apart - hollowTubes['Ascending Aorta'](x, y, z));
}
const leftBranch = SPACES['Left Pulmonary Artery'];
SPACES['Left Pulmonary Artery'] = (x, y, z) => Math.max(leftBranch(x, y, z), apart - Math.min(hollowTubes['Aortic Arch'](x, y, z), hollowTubes['Descending Aorta'](x, y, z)));
const NAMES = Object.keys(SPACES), HOLLOWS = Object.values(SPACES);
const BLUE = NAMES.map(isBlue);
const OUTFLOWS = NAMES.map((name) => name.endsWith('Outflow')); // named before the chamber they are part of

// The openings in the valve rings, so two spaces that meet there read as one.
const doors = Object.values(RINGS).map((ring) => (x, y, z) => {
  const s = beyond(ring, x, y, z);
  if (Math.abs(s) > 12) return Math.abs(s) - 3;
  const { at, r } = ring;
  const off = Math.sqrt(Math.max((x - at[0]) ** 2 + (y - at[1]) ** 2 + (z - at[2]) ** 2 - s * s, 0));
  return Math.max(off - r + 0.5, Math.abs(s) - 3);
});

/** The nearest space to a point: which one, how far, how far without the valve openings, and which side's blood is nearer. */
export function space(x, y, z) {
  let red = 1e3, blue = 1e3, name = null, out = null, d = 1e3;
  for (let i = 0; i < HOLLOWS.length; i++) {
    const here = HOLLOWS[i](x, y, z);
    if (here < 0 && OUTFLOWS[i]) out = NAMES[i];
    if (here < d) [d, name] = [here, NAMES[i]];
    if (BLUE[i]) blue = Math.min(blue, here);
    else red = Math.min(red, here);
  }
  const room = d;
  for (const door of doors) d = Math.min(d, door(x, y, z));
  d = Math.min(d, sinusDoor(x, y, z));
  return { name: out && name.endsWith('Ventricle') ? out : name, d, room, side: red - blue };
}

// A firm ring of tissue holds each of the two inflow valves.
const collars = [RINGS.MV, RINGS.TV].map((ring) => (x, y, z) => {
  const s = beyond(ring, x, y, z);
  if (Math.abs(s) > 20) return Math.abs(s) - 7;
  const off = Math.sqrt(Math.max((x - ring.at[0]) ** 2 + (y - ring.at[1]) ** 2 + (z - ring.at[2]) ** 2 - s * s, 0));
  return carve(off - ring.r - 4.5, Math.abs(s) - 7, 5);
});

export function ventricles(x, y, z) {
  const top = -4 - depth(x, y, z);
  const body = carve(blend(leftOuter(x, y, z), rightOuter(x, y, z), 6), top, 8);
  return blend(blend(body, leftOutflowOuter(x, y, z), 4), rightOutflowOuter(x, y, z), 6);
}
export function atria(x, y, z) {
  const left = blend(leftAtriumOuter(x, y, z), earOuter[0](x, y, z), 5);
  const right = blend(rightAtriumOuter(x, y, z), earOuter[1](x, y, z), 5);
  return blend(blend(left, right, 4), between(x, y, z), 4);
}
export function vessels(x, y, z) {
  let d = 1e3;
  for (const shape of vesselOuter) d = blend(d, shape(x, y, z), 2);
  return d;
}

// The open ends of the vessels are cut flat.
const ENDS = Object.entries(LINES).filter(([name]) => !['Ascending Aorta', 'Aortic Arch', 'Main Pulmonary Artery', 'Coronary Sinus'].includes(name)).map(([, line]) => {
  const [p, q] = line.slice(-2);
  const way = unit([q[0] - p[0], q[1] - p[1], q[2] - p[2]]);
  return { at: q.slice(0, 3), way, r: q[3] + 6 }; // the hollow, its wall and a little more
});
function cutEnds(d, x, y, z) {
  for (const { at, way, r } of ENDS) {
    const s = beyond({ at, way }, x, y, z);
    if (s < -4 || s > 20) continue;
    const off = Math.sqrt(Math.max((x - at[0]) ** 2 + (y - at[1]) ** 2 + (z - at[2]) ** 2 - s * s, 0));
    if (off < r) d = Math.max(d, s);
  }
  return d;
}

const CHAMBERS = ['Left Atrium', 'Right Atrium', 'Right Ventricle'].map((name) => SPACES[name]);

/** The outside of the whole heart and its vessels, as if it were solid. */
export function outer(x, y, z) {
  const v = ventricles(x, y, z), a = atria(x, y, z);
  // Fibrous tissue and fat fill the groove between the chambers.
  const chambers = blend(blend(blend(v, a, 9), collars[0](x, y, z), 5), collars[1](x, y, z), 5);
  // No chamber comes closer to the outside than this.
  const lined = Math.min(...CHAMBERS.map((shape) => shape(x, y, z))) - 3;
  return cutEnds(blend(blend(chambers, lined, 2), vessels(x, y, z), 3), x, y, z);
}

/** The flesh itself: the outside, less every space. */
export const flesh = (x, y, z) => Math.max(outer(x, y, z), -space(x, y, z).d);

/** How much of a point is ventricle, atrium and vessel, each 0 to 1. */
export function kind(x, y, z) {
  const v = smoothstep(2.5, 0, ventricles(x, y, z));
  const a = smoothstep(2.5, 0, atria(x, y, z)) * (1 - v);
  return { v, a };
}

/** How a point moves when the ventricles, and then the atria, squeeze all the way. */
export function squeeze(x, y, z) {
  const p = [x, y, z];
  const s = depth(x, y, z);
  const near = smoothstep(28, 0, ventricles(x, y, z)) * smoothstep(-34, 4, s);
  const middle = add(MIDDLE, TIP, s);
  const hold = 1 - 0.7 * smoothstep(12, 0, rightOutflow(x, y, z)); // the way out to the lungs narrows, but never shuts
  const inward = [0, 1, 2].map((i) => (middle[i] + SEPTAL[i] * 24 * smoothstep(20, 34, dot(add(p, middle, -1), SEPTAL)) - p[i]) * 0.29 * hold * smoothstep(-8, 16, s));
  const down = 7 * (1 - smoothstep(-6, 82, s)) * (0.5 + 0.5 * hold); // the valves come down toward a tip that stays put
  const V = [0, 1, 2].map((i) => (inward[i] + TIP[i] * down) * near);
  const [r, l] = [Math.hypot(...add(p, RA, -1)), Math.hypot(...add(p, LA, -1))];
  const share = smoothstep(-8, 8, l - r); // 1 on the right
  const pull = 0.14 * smoothstep(10, 0, atria(x, y, z)) * smoothstep(6, -8, s);
  const A = [0, 1, 2].map((i) => ((RA[i] * share + LA[i] * (1 - share)) - p[i]) * pull);
  return { V, A };
}

const WALLS = ['Anterior', 'Anteroseptal', 'Inferoseptal', 'Inferior', 'Inferolateral', 'Anterolateral'];
/** The name of the left ventricle's wall at a point, in sixths around the axis. */
export function wallName(p) {
  const from = add(p, add(MIDDLE, TIP, depth(...p)), -1);
  // 0 at the middle of the front wall, turning toward the septum.
  const turn = Math.atan2(dot(from, SEPTAL), -dot(from, UNDER));
  return WALLS[(Math.round(turn / (Math.PI / 3)) + 6) % 6];
}
