// Everything the page needs to draw the heart: triangles, colors, how much each
// point belongs to the atria or the ventricles, and how far it moves in a beat.

import { atria, atrialCavity, coronaries, CUT, leftCavity, opened, outside, rightCavity, squeeze, ventricles, VESSELS } from './anatomy.js';
import { cross, curve, dot, settle, slope, smoothstep, tube, unit } from './shapes.js';
import { mesh } from './surface.js';

const BOX = { min: [-66, -66, -66], max: [70, 108, 58] };
const DETAIL = { whole: 1.45, open: 1.15 }; // millimeters

// Resting tissue is a quiet rose so that the electricity is the bright part.
const TINT = {
  ventricles: [0.150, 0.026, 0.030],
  atria: [0.170, 0.042, 0.045],
  arteries: [0.260, 0.100, 0.085],
  veins: [0.085, 0.075, 0.140],
  fat: [0.340, 0.200, 0.085],
  inside: [0.200, 0.040, 0.040],
  cut: [0.270, 0.085, 0.072],
  coronary: [0.300, 0.012, 0.018],
};
const VEINS = ['cavaTop', 'cavaBottom', 'lungs', 'lungsRight'];
const vesselShapes = Object.entries(VESSELS).map(([name, line]) => [VEINS.includes(name) ? 'veins' : 'arteries', tube(line)]);

const mix = (a, b, t) => a.map((v, k) => v + (b[k] - v) * t);

/** How much of a point is ventricle and how much is atrium, each 0 to 1. */
export function belongs(p) {
  const v = smoothstep(2.5, 0, ventricles(...p));
  return { v, a: smoothstep(2.5, 0, atria(...p)) * (1 - v) };
}

function tint(p, normal, isCut) {
  const { v, a } = belongs(p);
  let vessel = TINT.arteries, near = Infinity;
  for (const [kind, shape] of vesselShapes) {
    const d = shape(...p);
    if (d < near) [near, vessel] = [d, TINT[kind]];
  }
  let color = mix(mix(vessel, TINT.atria, a), TINT.ventricles, v);
  const outer = Math.min(Math.abs(ventricles(...p)), 99);
  // A little fat sits in the groove between atria and ventricles.
  const groove = smoothstep(9, 1, Math.abs(atria(...p))) * smoothstep(7, 0, outer);
  color = mix(color, TINT.fat, groove * 0.4);
  if (isCut) {
    const inCavity = Math.min(leftCavity(...p), rightCavity(...p), atrialCavity(...p)) < 1.2;
    color = mix(color, TINT.inside, inCavity ? 0.8 : 0);
    if (dot(normal, CUT.normal) > 0.9 && (v > 0.5 || a > 0.5)) color = mix(color, TINT.cut, 0.7);
  }
  return color;
}

/** Tubes with a changing radius around paths of [x, y, z, radius]. */
export function pipes(paths, sides) {
  const points = [], normals = [], faces = [], from = [];
  paths.forEach((path, which) => {
    let across = null;
    path.forEach((p, i) => {
      const [a, b] = [path[Math.max(i - 1, 0)], path[Math.min(i + 1, path.length - 1)]];
      const ahead = unit([b[0] - a[0], b[1] - a[1], b[2] - a[2]]);
      const guess = across ?? (Math.abs(ahead[1]) < 0.8 ? [0, 1, 0] : [1, 0, 0]);
      const up = unit(cross(ahead, cross(guess, ahead)));
      across = up;
      const side = cross(ahead, up);
      const base = points.length / 3;
      for (let s = 0; s < sides; s++) {
        const turn = (s / sides) * Math.PI * 2;
        const n = [0, 1, 2].map((k) => up[k] * Math.cos(turn) + side[k] * Math.sin(turn));
        normals.push(...n);
        points.push(p[0] + n[0] * p[3], p[1] + n[1] * p[3], p[2] + n[2] * p[3]);
        from.push([which, i]);
        if (!i) continue;
        const [q, r] = [base + s, base + ((s + 1) % sides)];
        faces.push(q, q - sides, r - sides, q, r - sides, r);
      }
    });
  });
  return { points, normals, faces, from };
}

/** kind is 'whole' or 'open'. */
export function buildBody(kind) {
  const isCut = kind === 'open';
  const shape = isCut ? opened : outside;
  const { points, faces } = mesh(shape, BOX, DETAIL[kind]);
  const skin = points.length / 3;

  const lines = coronaries().map(({ path }) => {
    const smooth = curve(path, 9).map(([x, y, z, r]) => [...settle(outside, [x, y, z], r * 0.3), r]);
    const seen = smooth.findIndex((p) => dot([p[0] - CUT.point[0], p[1] - CUT.point[1], p[2] - CUT.point[2]], CUT.normal) > -1);
    return isCut && seen >= 0 ? smooth.slice(0, seen) : smooth;
  }).filter((line) => line.length > 3);
  const extra = pipes(lines, 8);

  const count = skin + extra.points.length / 3;
  const position = new Float32Array(count * 3), normal = new Float32Array(count * 3), color = new Float32Array(count * 3);
  const squeezeV = new Float32Array(count * 3), squeezeA = new Float32Array(count * 3), part = new Float32Array(count * 2);
  position.set(points);
  position.set(extra.points, skin * 3);
  normal.set(extra.normals, skin * 3);
  for (let n = 0; n < count; n++) {
    const p = [position[n * 3], position[n * 3 + 1], position[n * 3 + 2]];
    if (n < skin) {
      const out = slope(shape, p, 0.8);
      normal.set(out, n * 3);
      color.set(tint(p, out, isCut), n * 3);
      const { v, a } = belongs(p);
      part.set([v, a], n * 2);
    } else {
      color.set(TINT.coronary, n * 3);
    }
    const { V, A } = squeeze(p);
    squeezeV.set(V, n * 3);
    squeezeA.set(A, n * 3);
  }
  const index = new Uint32Array(faces.length + extra.faces.length);
  index.set(faces);
  index.set(extra.faces.map((f) => f + skin), faces.length);
  return { position, normal, color, squeezeV, squeezeA, part, index };
}
