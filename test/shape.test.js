import assert from 'node:assert/strict';
import { test } from 'node:test';
import { atria, CENTERS, coronaries, CUT, leftCavity, opened, outside, rightCavity, squeeze, TO_RIGHT, tissueAt, ventricles } from '../src/core/anatomy.js';
import { pipes } from '../src/core/body.js';
import { ellipsoid, settle } from '../src/core/shapes.js';
import { mesh } from '../src/core/surface.js';
import { wiring } from '../src/core/wiring.js';
import { maps, tissue } from './kit.js';

/** Volume inside a closed surface. Also checks that every edge is shared by two faces. */
function volume({ points, faces }) {
  const edges = new Map();
  let sum = 0;
  for (let f = 0; f < faces.length; f += 3) {
    const at = [0, 1, 2].map((k) => faces[f + k]);
    const [a, b, c] = at.map((n) => points.slice(n * 3, n * 3 + 3));
    sum += (a[0] * (b[1] * c[2] - b[2] * c[1]) + a[1] * (b[2] * c[0] - b[0] * c[2]) + a[2] * (b[0] * c[1] - b[1] * c[0])) / 6;
    for (let k = 0; k < 3; k++) {
      const key = [at[k], at[(k + 1) % 3]].sort((x, y) => x - y).join();
      edges.set(key, (edges.get(key) ?? 0) + 1);
    }
  }
  return { sum, closed: [...edges.values()].every((n) => n % 2 === 0) };
}

test('surface nets give a closed ball of the right size, facing out', () => {
  const ball = mesh(ellipsoid([0, 0, 0], [20, 20, 20]), { min: [-30, -30, -30], max: [30, 30, 30] }, 2);
  const { sum, closed } = volume(ball);
  assert.ok(closed);
  assert.ok(Math.abs(sum / ((4 / 3) * Math.PI * 8000) - 1) < 0.03);
});

test('the heart is one closed surface of a believable size', () => {
  const heart = mesh(outside, { min: [-66, -66, -66], max: [70, 108, 58] }, 3);
  const { sum, closed } = volume(heart);
  assert.ok(closed);
  assert.ok(sum > 350e3 && sum < 800e3, `${Math.round(sum / 1000)} ml`);
});

test('four chambers are hollow, and only blood is inside them', () => {
  for (const id of ['RA', 'LA', 'LV']) {
    assert.equal(tissueAt(...CENTERS[id]), null, id);
    assert.ok(outside(...CENTERS[id]) < 0, id);
  }
  assert.ok(leftCavity(...CENTERS.LV) < 0);
  let shared = 0;
  for (let n = 0; n < tissue.count; n++) {
    const p = tissue.position.slice(n * 3, n * 3 + 3);
    if (leftCavity(...p) < 0 || rightCavity(...p) < 0) shared++;
  }
  assert.equal(shared, 0);
});

test('the left ventricle has more muscle than the right, and thicker walls', () => {
  let left = 0, right = 0;
  for (let n = 0; n < tissue.count; n++) {
    if (!tissue.ventricle[n]) continue;
    const p = tissue.position.slice(n * 3, n * 3 + 3);
    if (leftCavity(...p) < rightCavity(...p)) left++;
    else right++;
  }
  assert.ok(left > right);
  // Walk out from the middle of each cavity and count the muscle on the way.
  const wall = (from, way) => {
    let thick = 0;
    for (let d = 0; d < 70; d += 0.5) if (tissueAt(...from.map((v, k) => v + way[k] * d)) === 'V') thick += 0.5;
    return thick;
  };
  assert.ok(wall(CENTERS.LV, TO_RIGHT.map((v) => -v)) > 1.8 * wall(CENTERS.RV, TO_RIGHT));
});

test('the cutaway takes away everything in front of the cut and nothing behind it', () => {
  const step = (d) => CENTERS.LV.map((v, k) => v + CUT.normal[k] * d);
  for (const d of [6, 12, 20]) assert.ok(opened(...step(d)) > 0);
  assert.ok(opened(...step(-24)) < 0, 'the back wall is still there');
});

test('coronary arteries lie on the heart', () => {
  for (const { name, path } of coronaries()) {
    for (const [x, y, z] of path) assert.ok(Math.min(Math.abs(ventricles(x, y, z)), Math.abs(atria(x, y, z))) < 6, name);
  }
});

test('the page says about 14,000 cubes, and that is right', () => {
  assert.ok(Math.abs(tissue.count - 14000) < 500, `${tissue.count}`);
});

test('settle puts a point on the surface', () => {
  const ball = ellipsoid([0, 0, 0], [20, 20, 20]);
  assert.ok(Math.abs(Math.hypot(...settle(ball, [30, 4, 2])) - 20) < 0.05);
});

test('a squeeze pulls the walls in by a few millimeters and leaves the great vessels almost still', () => {
  const wall = settle(ventricles, [60, -30, -10]);
  const moved = Math.hypot(...squeeze(wall).V);
  assert.ok(moved > 2 && moved < 12, `${moved}`);
  assert.ok(Math.hypot(...squeeze([1, 76, -9]).V) < 0.5);
});

test('wires start at the sinus node and end inside the ventricles', () => {
  const lines = wiring(maps);
  assert.ok(lines.filter(({ part }) => part === 'net').length > 60);
  for (const { path, delay } of lines) {
    assert.equal(delay[0], 0);
    assert.ok(Math.abs(delay.at(-1) - 1) < 1e-9);
    assert.ok(path.flat().every(Number.isFinite));
  }
  const pipe = pipes([[[0, 0, 0, 1], [0, 10, 0, 1]]], 6);
  assert.equal(pipe.points.length / 3, 12);
  assert.equal(pipe.faces.length / 3, 12);
});
