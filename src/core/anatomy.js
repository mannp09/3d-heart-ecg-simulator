// The shape of a heart, in millimeters. x points to the patient's left (right
// on screen), y up, z toward the viewer. Chambers are ellipsoids, vessels are
// tubes, and the walls are what is left when the insides are taken away.

import { add, blend, carve, cross, dot, ellipsoid, settle, smoothstep, tube, unit } from './shapes.js';

/** The long axis of the left ventricle, from the valves to the tip. */
export const AXIS = unit([0.55, -0.70, 0.45]);
export const BASE = [6, 6, -12];

/** From the left ventricle toward the right one, square to the axis. */
export const TO_RIGHT = (() => {
  const v = [-0.62, -0.25, 0.75];
  return unit(add(v, AXIS, -dot(v, AXIS)));
})();
export const ACROSS = cross(AXIS, TO_RIGHT);

const FRAME = [AXIS, TO_RIGHT, ACROSS];
const along = (s, right = 0, across = 0) => add(add(add(BASE, AXIS, s), TO_RIGHT, right), ACROSS, across);

/** How far past the valves a point is, toward the tip. */
export const depthOf = (x, y, z) => (x - BASE[0]) * AXIS[0] + (y - BASE[1]) * AXIS[1] + (z - BASE[2]) * AXIS[2];

export const CENTERS = { RA: [-35, 17, -4], LA: [8, 22, -29], LV: along(30), RV: along(26, 34) };

const WALL = { RV: 5, atria: 3.8 };
const VESSEL = 2.7;

// Ventricles
const leftOuter = ellipsoid(BASE, [85, 32, 32], FRAME);
const leftInner = ellipsoid(add(BASE, AXIS, -4), [76, 20.5, 20.5], FRAME);
const rightOuter = ellipsoid(along(8, 21), [66, 31, 37], FRAME);
const rightInner = ellipsoid(along(8, 21), [66 - WALL.RV, 31 - WALL.RV, 37 - WALL.RV], FRAME);
const outflow = [[...along(20, 32, -14), 15], [-1, 15, 25, 15.5], [7, 28, 23, 13], [12, 39, 18, 12]];
const outflowOuter = tube(outflow);
const outflowInner = tube(outflow.map(([x, y, z, r]) => [x, y, z, r - 4]));

// The cavities stop at the valves, where the atria begin.
const ROOF = -3;
export const leftCavity = (x, y, z) => Math.max(leftInner(x, y, z), ROOF - depthOf(x, y, z));

/** The right ventricle's cavity: its shell, less whatever the left one fills. */
export const rightCavity = (x, y, z) =>
  Math.max(blend(Math.max(rightInner(x, y, z), ROOF - depthOf(x, y, z)), outflowInner(x, y, z), 4), -leftOuter(x, y, z));

/** Both ventricles, cut off at the valves except where blood leaves for the lungs. */
export function ventricles(x, y, z) {
  const valves = -5 - depthOf(x, y, z);
  const body = blend(leftOuter(x, y, z), rightOuter(x, y, z), 7);
  return blend(carve(body, valves, 9), outflowOuter(x, y, z), 7);
}

// Atria
const rightAtrium = ellipsoid(CENTERS.RA, [22, 27, 24]);
const rightAtriumIn = ellipsoid(CENTERS.RA, [22 - WALL.atria, 27 - WALL.atria, 24 - WALL.atria]);
const leftAtrium = ellipsoid(CENTERS.LA, [30, 20, 18]);
const leftAtriumIn = ellipsoid(CENTERS.LA, [30 - WALL.atria, 20 - WALL.atria, 18 - WALL.atria]);
const rightEar = [[-31, 30, 10, 11], [-22, 35, 17, 9.5], [-13, 34, 22, 6.5]];
const leftEar = [[30, 28, -20, 10], [38, 30, -8, 8.5], [40, 27, 4, 6], [37, 23, 11, 4]];
const [rightEarOuter, leftEarOuter] = [rightEar, leftEar].map((e) => tube(e));
const [rightEarInner, leftEarInner] = [rightEar, leftEar].map((e) => tube(e.map(([x, y, z, r]) => [x, y, z, r - WALL.atria])));

const septum = ellipsoid([-17, 18, -20], [9, 19, 12]); // the shared wall between them

export const atria = (x, y, z) => blend(blend(
  blend(rightAtrium(x, y, z), rightEarOuter(x, y, z), 6),
  blend(leftAtrium(x, y, z), leftEarOuter(x, y, z), 6),
  5,
), septum(x, y, z), 5);
export const atrialCavity = (x, y, z) => Math.min(
  blend(rightAtriumIn(x, y, z), rightEarInner(x, y, z), 4),
  blend(leftAtriumIn(x, y, z), leftEarInner(x, y, z), 4),
);

// Vessels: [x, y, z, radius], from the heart outward.
export const VESSELS = {
  aorta: [[0, 12, -3, 12], [-7, 28, 5, 14], [-11, 46, 7, 13.5], [-9, 63, 3, 13], [1, 76, -9, 12.5], [14, 76, -23, 12], [21, 65, -35, 11.5], [23, 51, -41, 11]],
  lungs: [[7, 28, 23, 13], [12, 39, 18, 12.5], [17, 50, 9, 12.5], [21, 57, -4, 12], [32, 60, -16, 9.5], [50, 62, -25, 8]],
  lungsRight: [[19, 54, -4, 10], [6, 54, -14, 9.5], [-18, 52, -20, 9], [-54, 51, -23, 8]],
  cavaTop: [[-36, 32, -7, 11], [-35, 52, -8, 10], [-33, 86, -8, 9.5]],
  cavaBottom: [[-36, 2, -13, 11], [-36, -16, -17, 11], [-35, -40, -19, 11]],
  head: [[-5, 74, -2, 6.5], [-13, 86, 0, 6], [-20, 100, 1, 5.6]],
  neck: [[5, 82, -13, 5], [4, 92, -14, 4.6], [3, 102, -15, 4.4]],
  arm: [[14, 82, -22, 5.2], [19, 92, -24, 4.8], [25, 102, -25, 4.6]],
  veinLeftTop: [[28, 30, -36, 8], [42, 37, -40, 6.8], [60, 42, -42, 6.4]],
  veinLeftBottom: [[28, 18, -40, 8], [42, 14, -45, 6.8], [58, 10, -47, 6.4]],
  veinRightTop: [[-16, 30, -38, 8], [-32, 36, -39, 6.8], [-56, 40, -39, 6.4]],
  veinRightBottom: [[-16, 18, -42, 8], [-32, 14, -44, 6.8], [-56, 11, -44, 6.4]],
};
const vesselShapes = Object.values(VESSELS).map((line) => tube(line, 9));
const lumenShapes = Object.values(VESSELS).map((line) => {
  // The hollow runs a little past the open end, so the end is cut clean.
  const [p, q] = line.slice(-2);
  const past = unit([q[0] - p[0], q[1] - p[1], q[2] - p[2]]);
  const end = add(q, past, 5);
  return tube([...line, [...end, q[3]]].map(([x, y, z, r]) => [x, y, z, r - VESSEL]));
});
const caps = Object.values(VESSELS).map((line) => {
  // A flat face at the open end, where a round cap would be.
  const [p, q] = line.slice(-2);
  const n = unit([q[0] - p[0], q[1] - p[1], q[2] - p[2]]);
  return { n, d: dot(n, q) };
});

/** How far a point is past the open end of a vessel. */
const beyond = ({ n, d }, x, y, z) => n[0] * x + n[1] * y + n[2] * z - d;

/** The great arteries leave from in front of the cut, so the opened heart goes without them. */
const BEHIND = ['cavaBottom', 'veinLeftTop', 'veinLeftBottom', 'veinRightBottom'];
const isBehind = Object.keys(VESSELS).map((name) => BEHIND.includes(name));

const vesselWalls = (x, y, z, behindOnly = false) => {
  let d = 1e3;
  for (let i = 0; i < vesselShapes.length; i++) {
    if (behindOnly && !isBehind[i]) continue;
    const past = beyond(caps[i], x, y, z);
    const shape = vesselShapes[i](x, y, z);
    d = blend(d, past > -14 ? carve(shape, past, 2.6) : shape, 3);
  }
  return d;
};

/** The hollows of the vessels, or only the last bit of them that shows from outside. */
const lumens = (x, y, z, { endsOnly = false, behindOnly = false } = {}) => {
  let d = Infinity;
  for (let i = 0; i < lumenShapes.length; i++) {
    if (behindOnly && !isBehind[i]) continue;
    const inside = lumenShapes[i](x, y, z);
    d = Math.min(d, endsOnly ? Math.max(inside, -20 - beyond(caps[i], x, y, z)) : inside);
  }
  return d;
};

const muscle = (x, y, z) => blend(ventricles(x, y, z), atria(x, y, z), 2.5);

/** The outside of the heart, with hollow vessel ends. */
export const outside = (x, y, z) =>
  carve(blend(muscle(x, y, z), vesselWalls(x, y, z), 4), -lumens(x, y, z, { endsOnly: true }), 1.6);

/** The cut face: the plane through all four chambers. */
export const CUT = { normal: ACROSS.map((n) => -n), point: BASE };

// The way from each atrium down into its ventricle.
const doorways = [
  tube([[...CENTERS.RA, 9], [...along(-4, 41, 4), 10], [...along(16, 42, 4), 7]]),
  tube([[...CENTERS.LA, 10], [...along(0, -3, 1), 13], [...along(14, -2, 0), 13]]),
];
const doorway = (x, y, z) => Math.min(doorways[0](x, y, z), doorways[1](x, y, z));

/** The heart with its insides open and the front taken off. */
export function opened(x, y, z) {
  // Fibrous tissue ties the four chambers together around the valves.
  const m = blend(ventricles(x, y, z), atria(x, y, z), 12);
  const cut = (x - CUT.point[0]) * CUT.normal[0] + (y - CUT.point[1]) * CUT.normal[1] + (z - CUT.point[2]) * CUT.normal[2];
  if (cut > 8) return cut;
  const hollow = Math.min(leftCavity(x, y, z), rightCavity(x, y, z), atrialCavity(x, y, z), doorway(x, y, z), lumens(x, y, z, { behindOnly: true }));
  return carve(carve(blend(m, vesselWalls(x, y, z, true), 4), -hollow, 2), cut, 2.4);
}

/** What kind of muscle fills a point: 'V', 'A' or null for blood, vessel and air. */
export function tissueAt(x, y, z) {
  const v = ventricles(x, y, z);
  if (v < 0) return leftCavity(x, y, z) > 0 && rightCavity(x, y, z) > 0 && doorway(x, y, z) > 0 && lumens(x, y, z) > 0 ? 'V' : null;
  if (atria(x, y, z) < 0 && atrialCavity(x, y, z) > 0 && doorway(x, y, z) > 0 && lumens(x, y, z) > 0) return 'A';
  return null;
}

// Coronary arteries, as rough routes that settle onto the surface.
const ROUTES = {
  front: { r: [2.3, 0.9], line: [[24, 34, 8], [22, 22, 24], [22, 6, 34], [30, -14, 38], [40, -34, 38], [50, -50, 32]] },
  frontA: { r: [1.4, 0.6], line: [[23, 12, 32], [36, 0, 26], [47, -14, 14], [54, -28, 4]] },
  frontB: { r: [1.3, 0.6], line: [[29, -12, 38], [40, -20, 32], [51, -32, 21], [57, -42, 14]] },
  left: { r: [2, 0.8], line: [[25, 33, 6], [36, 20, 6], [42, 8, -8], [38, -4, -28], [24, -14, -42]] },
  leftA: { r: [1.4, 0.6], line: [[41, 10, -5], [50, -8, -4], [56, -26, -4], [56, -42, 4]] },
  right: { r: [2.2, 1.1], line: [[-14, 24, 22], [-24, 12, 26], [-33, -4, 22], [-34, -18, 10], [-24, -26, -8], [-6, -26, -24]] },
  rightA: { r: [1.4, 0.6], line: [[-32, -8, 20], [-20, -24, 27], [2, -38, 32], [24, -48, 34]] },
  rightB: { r: [1.2, 0.5], line: [[-22, 13, 26], [-12, 4, 36], [-2, -8, 42], [8, -20, 43]] },
  back: { r: [1.6, 0.7], line: [[-6, -26, -24], [12, -36, -18], [32, -48, -4], [46, -56, 10]] },
};

/** Coronary paths lying on the heart: lists of [x, y, z, radius]. */
export const coronaries = () => Object.entries(ROUTES).map(([name, { r, line }]) => ({
  name,
  path: line.map((p, i) => {
    const radius = r[0] + (r[1] - r[0]) * (i / (line.length - 1));
    return [...settle(muscle, p, radius * 0.35), radius];
  }),
}));

/** How a point moves when the chamber next to it squeezes all the way. */
export function squeeze(p) {
  const s = depthOf(...p);
  const middle = add(BASE, AXIS, s);
  // Ventricles: walls draw in, and the valves come down toward a tip that stays put.
  const v = smoothstep(-34, 6, s) * smoothstep(34, 8, ventricles(...p) + 26 * smoothstep(0, -60, s));
  const inward = [0, 1, 2].map((i) => (middle[i] + TO_RIGHT[i] * 8 - p[i]) * 0.15);
  const down = 9 * (1 - smoothstep(-10, 82, s));
  const V = [0, 1, 2].map((i) => (inward[i] * smoothstep(-20, 14, s) + AXIS[i] * down) * v);
  const near = Math.min(...['RA', 'LA'].map((k) => Math.hypot(...add(p, CENTERS[k], -1))));
  const center = Math.hypot(...add(p, CENTERS.RA, -1)) === near ? CENTERS.RA : CENTERS.LA;
  const a = 0.13 * smoothstep(9, 0, atria(...p)) * smoothstep(8, -6, s);
  return { V, A: [0, 1, 2].map((i) => (center[i] - p[i]) * a) };
}
