// The heart as a block of small numbers the graphics card can look things up
// in: how far each point is from the outside and from the nearest blood. Any
// cut can then be drawn at once, at any angle.

import { flesh, isBlue, kind, outer, space, squeeze } from './chambers.js';
import { mesh } from './surface.js';

export const BOX = { min: [-62, -68, -84], max: [64, 111, 58] };
export const GRID = 1.4; // millimeters
export const SIZE = [0, 1, 2].map((k) => Math.ceil((BOX.max[k] - BOX.min[k]) / GRID) + 1);
const FAR = 12, SIDE = 8; // the largest distances kept
const BLOCK = 6;

const pack = (v, most) => Math.round((Math.min(Math.max(v / most, -1), 1) * 0.5 + 0.5) * 255);
const unpack = (b, most) => ((b / 255) * 2 - 1) * most;

/**
 * Four bytes for each point of a slab: the outside, the blood, left blood
 * against right, and how much of it is muscle. Blocks with no surface in reach
 * are filled in from their corners.
 */
export function bake(from, to) {
  const [nx, ny] = SIZE, nz = to - from;
  const data = new Uint8Array(nx * ny * nz * 4);
  const done = new Uint8Array(nx * ny * nz);
  const at = (i, j, k) => [BOX.min[0] + i * GRID, BOX.min[1] + j * GRID, BOX.min[2] + (k + from) * GRID];
  const set = (n, o, h, side, muscle) => {
    data[n * 4] = pack(o, FAR);
    data[n * 4 + 1] = pack(h, FAR);
    data[n * 4 + 2] = pack(side, SIDE);
    data[n * 4 + 3] = muscle * 255;
  };
  const read = (p) => {
    const o = outer(...p), s = space(...p);
    const { v, a } = o < 3 ? kind(...p) : { v: 0, a: 0 };
    return [o, s.d, s.side, v + a * 0.5];
  };
  const reach = BLOCK * GRID * 0.5 * Math.sqrt(3) * 1.35;
  for (let c = 0; c < nz; c += BLOCK) for (let b = 0; b < ny; b += BLOCK) for (let a = 0; a < nx; a += BLOCK) {
    const middle = read(at(a + BLOCK / 2, b + BLOCK / 2, c + BLOCK / 2));
    const plain = Math.abs(middle[0]) > reach && Math.abs(middle[1]) > reach && Math.abs(middle[2]) > reach;
    for (let k = c; k < Math.min(c + BLOCK, nz); k++) for (let j = b; j < Math.min(b + BLOCK, ny); j++) for (let i = a; i < Math.min(a + BLOCK, nx); i++) {
      const n = i + nx * (j + ny * k);
      if (done[n]) continue;
      done[n] = 1;
      set(n, ...(plain ? middle : read(at(i, j, k))));
    }
  }
  return data;
}

/** Reads the packed block between its points: channel 0 is the outside, 1 the blood, 2 the side. */
export function reader(data) {
  const [nx, ny, nz] = SIZE;
  return (x, y, z, channel) => {
    const f = [(x - BOX.min[0]) / GRID, (y - BOX.min[1]) / GRID, (z - BOX.min[2]) / GRID];
    const i = Math.min(Math.max(Math.floor(f[0]), 0), nx - 2), j = Math.min(Math.max(Math.floor(f[1]), 0), ny - 2), k = Math.min(Math.max(Math.floor(f[2]), 0), nz - 2);
    const [u, v, w] = [f[0] - i, f[1] - j, f[2] - k];
    const get = (a, b, c) => data[(i + a + nx * (j + b + ny * (k + c))) * 4 + channel];
    const mix = (p, q, t) => p + (q - p) * t;
    return unpack(
      mix(mix(mix(get(0, 0, 0), get(1, 0, 0), u), mix(get(0, 1, 0), get(1, 1, 0), u), v), mix(mix(get(0, 0, 1), get(1, 0, 1), u), mix(get(0, 1, 1), get(1, 1, 1), u), v), w),
      channel === 2 ? SIDE : FAR,
    );
  };
}

const TINT = {
  ventricle: [0.40, 0.075, 0.062], atrium: [0.43, 0.125, 0.108], artery: [0.62, 0.225, 0.165],
  vein: [0.150, 0.165, 0.36], fat: [0.62, 0.40, 0.19], lining: [0.44, 0.13, 0.115],
};
const mixed = (a, b, t) => a.map((v, k) => v + (b[k] - v) * t);

/** The faces that belong to a piece of some size. Loose specks are dropped. */
function whole(faces, count, least = 400) {
  const root = Uint32Array.from({ length: count }, (_, n) => n);
  const top = (n) => {
    while (root[n] !== n) n = root[n] = root[root[n]];
    return n;
  };
  for (let n = 0; n < faces.length; n += 3) {
    const a = top(faces[n]);
    root[top(faces[n + 1])] = a;
    root[top(faces[n + 2])] = a;
  }
  const size = new Uint32Array(count);
  for (let n = 0; n < count; n++) size[top(n)]++;
  return faces.filter((_, n) => size[top(faces[n - (n % 3)])] >= least);
}

/** The skin of the heart, inside and out, as triangles with a color at each corner. */
export function skin(data) {
  const read = reader(data);
  const shape = (x, y, z) => Math.max(read(x, y, z, 0), -read(x, y, z, 1));
  // One step in from the edge of the block, so the surface always closes.
  const { points, faces: all } = mesh(shape, { min: BOX.min.map((v) => v + 0.01), max: BOX.max }, 1.55);
  const faces = whole(all, points.length / 3);
  const normal = new Float32Array(points.length), color = new Float32Array(points.length);
  for (let n = 0; n < points.length; n += 3) {
    const [x, y, z] = [points[n], points[n + 1], points[n + 2]];
    const e = 1.3;
    const g = [shape(x + e, y, z) - shape(x - e, y, z), shape(x, y + e, z) - shape(x, y - e, z), shape(x, y, z + e) - shape(x, y, z - e)];
    const size = Math.hypot(...g) || 1;
    normal.set(g.map((v) => v / size), n);
    const { v, a } = kind(x, y, z);
    const near = space(x, y, z);
    let tint = mixed(mixed(isBlue(near.name) ? TINT.vein : TINT.artery, TINT.atrium, a), TINT.ventricle, v);
    const inside = read(x, y, z, 0) < -0.9;
    if (inside) tint = mixed(TINT.lining, tint, 0.25);
    else tint = mixed(tint, TINT.fat, Math.max(0, 1 - Math.abs(v - 0.45) * 2.6) * 0.45);
    color.set(tint, n);
  }
  return { position: points, normal, color, index: faces };
}

/** How the beat moves each point of a coarse grid: three numbers for the ventricles, three for the atria. */
export const COARSE = 5;
export const COARSE_SIZE = [0, 1, 2].map((k) => Math.ceil((BOX.max[k] - BOX.min[k]) / COARSE) + 1);
export function motion() {
  const [nx, ny, nz] = COARSE_SIZE;
  const V = new Float32Array(nx * ny * nz * 4), A = new Float32Array(nx * ny * nz * 4);
  for (let k = 0; k < nz; k++) for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
    const n = (i + nx * (j + ny * k)) * 4;
    const move = squeeze(BOX.min[0] + i * COARSE, BOX.min[1] + j * COARSE, BOX.min[2] + k * COARSE);
    V.set(move.V, n);
    A.set(move.A, n);
  }
  return { V, A };
}
export { flesh };
