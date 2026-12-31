// The four valves as thin sheets. Each leaflet is a grid of points that swings
// between shut and open, so the picture, the 3D heart and the tests all use the
// same ones.

import { PAPILLARY, RINGS, SEPTAL, space, squeeze } from './chambers.js';
import { add, cross, dot, unit } from './shapes.js';

const ACROSS = 14, DOWN = 7; // cells along a leaflet's edge, and from hinge to tip

/** Two directions in the plane of a ring. The first points toward `toward`. */
function ring({ at, way, r }, toward) {
  const u = unit(add(toward, way, -dot(toward, way)));
  return { at, way, r, u, v: cross(way, u) };
}
const from = (a, b) => add(b, a, -1);
const MITRAL = ring(RINGS.MV, from(RINGS.MV.at, RINGS.AV.at));
const TRICUSPID = ring(RINGS.TV, SEPTAL.map((x) => -x));
const AORTIC = ring(RINGS.AV, [0, 0, 1]); // the right cusp is the one in front
const PULMONARY = ring(RINGS.PV, from(RINGS.PV.at, RINGS.AV.at));

const deg = Math.PI / 180;
// Angles run from u toward v. crown: how far the hinge rises at its ends.
// meet: where the edges touch when shut. drop: how far past the ring they hang.
export const VALVES = {
  MV: {
    name: 'Mitral Valve', ring: MITRAL, meet: [-0.34, 0], crown: 0, shut: 6, open: [20, 12], spread: [0.36, 0.62],
    leaflets: [{ name: 'Anterior', from: -68, to: 68 }, { name: 'Posterior', from: 68, to: 292 }],
  },
  TV: {
    name: 'Tricuspid Valve', ring: TRICUSPID, meet: [0.12, 0], crown: 0, shut: 5, open: [13, 17, 14], spread: [0.7, 0.66, 0.68],
    leaflets: [{ name: 'Septal', from: -55, to: 55 }, { name: 'Anterior', from: 55, to: 190 }, { name: 'Posterior', from: 190, to: 305 }],
  },
  AV: {
    name: 'Aortic Valve', ring: AORTIC, meet: [0, 0], crown: 11, shut: 8, open: [14, 14, 14], spread: [0.86, 0.86, 0.86],
    leaflets: [{ name: 'Right', from: -60, to: 60 }, { name: 'Left', from: 60, to: 180 }, { name: 'Non', from: 180, to: 300 }],
  },
  PV: {
    name: 'Pulmonary Valve', ring: PULMONARY, meet: [0, 0], crown: 10, shut: 7.5, open: [13, 13, 13], spread: [0.86, 0.86, 0.86],
    leaflets: [{ name: 'A', from: 0, to: 120 }, { name: 'B', from: 120, to: 240 }, { name: 'C', from: 240, to: 360 }],
  },
};

const place = ({ at, way, u, v }, a, b, h) => [0, 1, 2].map((k) => at[k] + u[k] * a + v[k] * b + way[k] * h);

/** A point on a leaflet: t along it from 0 to 1, s from hinge (0) to edge (1). */
function point({ ring: R, meet, crown, shut, open, spread, leaflets }, which, t, s, isOpen) {
  const leaf = leaflets[which];
  const angle = (leaf.from + (leaf.to - leaf.from) * t) * deg;
  const side = 2 * t - 1; // -1 and 1 at the ends
  const hinge = [Math.cos(angle) * R.r, Math.sin(angle) * R.r, crown * side * side];
  let edge;
  const reach = Math.sqrt(1 - side ** 4 * 0.98);
  if (isOpen) {
    const k = 1 - (1 - spread[which]) * reach;
    // Two leaflets part like lips: apart across the opening, hardly at all along it.
    edge = [hinge[0] * k, hinge[1] * (leaflets.length === 2 ? 0.86 + 0.14 * k : k), crown * side * side * (1 - reach) + open[which] * reach + crown * 0.1];
  } else {
    // Shut, the edge runs from one end to where all leaflets meet, and on to the other end.
    const end = (side < 0 ? leaf.from : leaf.to) * deg;
    const k = leaflets.length === 2 ? side * side : Math.abs(side);
    edge = [
      (Math.cos(end) * k + meet[0] * (1 - k)) * R.r,
      (Math.sin(end) * k + meet[1] * (1 - k)) * R.r,
      crown * k * k + shut * (1 - k * k),
    ];
    // The last part of each leaflet lies flat against its neighbor.
  }
  const belly = Math.sin(Math.PI * s) * (isOpen ? 0 : crown ? -2.2 : 1.6);
  return place(R, ...[0, 1, 2].map((k) => hinge[k] + (edge[k] - hinge[k]) * s + (k === 2 ? belly * reach : 0)));
}

/** Every leaflet as a grid of points, shut and open, with how the beat moves each one. */
export const LEAFLETS = Object.entries(VALVES).flatMap(([valve, spec]) => spec.leaflets.map(({ name }, which) => {
  const shut = [], open = [], along = [], faces = [];
  for (let j = 0; j <= DOWN; j++) for (let i = 0; i <= ACROSS; i++) {
    shut.push(point(spec, which, i / ACROSS, j / DOWN, false));
    open.push(point(spec, which, i / ACROSS, j / DOWN, true));
    along.push(i / ACROSS);
    if (i === ACROSS || j === DOWN) continue;
    const n = j * (ACROSS + 1) + i;
    faces.push([n, n + 1, n + ACROSS + 2], [n, n + ACROSS + 2, n + ACROSS + 1]);
  }
  const inBlood = (list) => list.map((p) => space(...p).d < 1);
  const moves = shut.map((p) => squeeze(...p));
  return { valve, name, which, shut, open, along, faces, wet: [inBlood(shut), inBlood(open)], moves };
}));

/** Threads from the papillary muscles to the mitral leaflets. */
export const CHORDS = LEAFLETS.filter(({ valve }) => valve === 'MV').flatMap((leaf) => {
  const edge = DOWN * (ACROSS + 1);
  return [2, 4, 5, 9, 10, 12].map((i) => {
    const to = edge + i;
    const heads = PAPILLARY.map(({ line }) => line.at(-1).slice(0, 3));
    const far = heads.map((h) => Math.hypot(...add(leaf.open[to], h, -1)));
    return { leaf, to, head: heads[far[0] < far[1] ? 0 : 1] };
  });
});

/** How open each pair of valves is, from how hard the ventricles pull (0 to 1). */
export function openness(pull) {
  const ease = (lo, hi) => {
    const t = Math.min(1, Math.max(0, (pull - lo) / (hi - lo)));
    return t * t * (3 - 2 * t);
  };
  const [filling, ejecting] = [1 - ease(0.05, 0.22), ease(0.42, 0.72)];
  return { MV: filling, TV: filling, AV: ejecting, PV: ejecting };
}

/** Where point n of a leaflet is, for how open the valve is and how hard each pair of chambers pulls. */
export function swing(leaf, open, n, pull = [0, 0]) {
  const { V, A } = leaf.moves[n];
  return leaf.shut[n].map((v, k) => v + (leaf.open[n][k] - v) * open + A[k] * pull[0] + V[k] * pull[1]);
}

/** The part of a mitral leaflet at t, in the surgeon's names: A1 to A3 and P1 to P3, counted from the outer side. */
export function scallop({ name, which }, t) {
  const third = Math.min(2, Math.floor(t * 3));
  return `${name[0]}${which === 0 ? third + 1 : 3 - third}`;
}
