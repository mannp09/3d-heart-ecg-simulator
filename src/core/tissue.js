// The heart muscle as about 14,000 small cubes, each knowing its neighbors.
// The wave runs over these, and the ECG is summed from them.

import { depthOf, leftCavity, rightCavity, tissueAt, ventricles } from './anatomy.js';
import { clamp } from './shapes.js';

export const STEP = 2.5; // millimeters
export const MIN = [-63.75, -63.75, -56.25];
export const SIZE = [54, 48, 44];

const FAST = 3; // how deep the fast inner layer goes, in millimeters
const FROM = 6; // and how far past the valves it starts, since the base fires last
const RIGHT_SOONER = 12; // milliseconds: the right ventricle's muscle recovers a little before the left's

/** How long a ventricular cell stays active, at 60 beats a minute. */
function activeFor(x, y, z) {
  // Shorter on the outside and at the tip, so recovery runs outside in. This
  // is why the T wave points the same way as the QRS.
  const [left, right] = [Math.max(leftCavity(x, y, z), 0), Math.max(rightCavity(x, y, z), 0)];
  const inner = Math.min(left, right);
  const outer = Math.max(-ventricles(x, y, z), 0);
  const across = inner / (inner + outer + 1e-6);
  return 312 - 34 * across - 18 * clamp(depthOf(x, y, z) / 80, 0, 1) - (right < left ? RIGHT_SOONER : 0);
}

export function buildTissue() {
  const [nx, ny, nz] = SIZE;
  const index = new Int32Array(nx * ny * nz).fill(-1);
  const cells = [];
  for (let k = 0; k < nz; k++) for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
    const p = [MIN[0] + i * STEP, MIN[1] + j * STEP, MIN[2] + k * STEP];
    const kind = tissueAt(...p);
    if (!kind) continue;
    index[i + nx * (j + ny * k)] = cells.length;
    cells.push({ i, j, k, p, kind });
  }

  const count = cells.length;
  const position = new Float32Array(count * 3);
  const ventricle = new Uint8Array(count); // 1 in the ventricles, 0 in the atria
  const fast = new Uint8Array(count); // 1 on the left inner layer, 2 on the right
  const stays = new Float32Array(count);
  const outward = new Float32Array(count * 3);
  const start = new Uint32Array(count + 1);
  const next = [], length = [];

  cells.forEach(({ i, j, k, p, kind }, n) => {
    position.set(p, n * 3);
    if (kind === 'V') {
      ventricle[n] = 1;
      // The fast fibers thin out near the valves.
      const deep = depthOf(...p) > FROM;
      if (deep && leftCavity(...p) < FAST) fast[n] = 1;
      else if (deep && rightCavity(...p) < FAST) fast[n] = 2;
      stays[n] = activeFor(...p);
    } else {
      stays[n] = 190;
    }
    for (let c = -1; c <= 1; c++) for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) {
      const [x, y, z] = [i + a, j + b, k + c];
      if ((!a && !b && !c) || x < 0 || y < 0 || z < 0 || x >= nx || y >= ny || z >= nz) continue;
      const m = index[x + nx * (y + ny * z)];
      // Atria and ventricles touch, but no wave crosses except through the AV node.
      if (m < 0 || cells[m].kind !== kind) continue;
      const far = Math.hypot(a, b, c);
      next.push(m);
      length.push(far * STEP);
      // The pull toward each neighbor cancels deep inside and leaves the
      // outward direction at a surface.
      outward[n * 3] -= a / (far * far);
      outward[n * 3 + 1] -= b / (far * far);
      outward[n * 3 + 2] -= c / (far * far);
    }
    start[n + 1] = next.length;
  });

  const nearest = (point, accept) => {
    let best = -1, least = Infinity;
    for (let n = 0; n < count; n++) {
      if (!accept(n)) continue;
      const d = Math.hypot(position[n * 3] - point[0], position[n * 3 + 1] - point[1], position[n * 3 + 2] - point[2]);
      if (d < least) [best, least] = [n, d];
    }
    return best;
  };

  return {
    count, index, position, ventricle, fast, stays, outward, start,
    next: Uint32Array.from(next), length: Float32Array.from(length), nearest,
  };
}
