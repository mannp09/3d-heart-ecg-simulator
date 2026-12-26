// Fibrillation. No map can hold it, because no two beats are alike. Each cube
// fires when a neighbor does, unless it is still resting from last time. With
// patchy rest times, waves break against tired spots, curl around, and meet
// themselves again. Nothing here is scripted.

import { ACROSS, BASE, CENTERS, TO_RIGHT } from './anatomy.js';
import { Queue } from './conduction.js';
import { seeded } from './random.js';
import { dot } from './shapes.js';

export const CHAOS = {
  // speed in millimeters per millisecond, everything else in milliseconds.
  // around is the middle of the ring the first waves run around, and the two
  // directions that ring lies in.
  atria: { speed: 0.36, rest: 160, patchy: 60, every: 80, uneven: 96, around: [CENTERS.RA, [1, 0, 0], [0, 0, 1]] },
  ventricles: { speed: 0.24, rest: 150, patchy: 105, around: [BASE, TO_RIGHT, ACROSS] },
};

/** Rest times that vary smoothly from place to place. */
function restTimes(tissue, cells, { rest, patchy }, random) {
  let value = new Float32Array(tissue.count);
  for (const n of cells) value[n] = random() - 0.5;
  for (let pass = 0; pass < 6; pass++) {
    const soft = new Float32Array(tissue.count);
    for (const n of cells) {
      let sum = value[n], many = 1;
      for (let e = tissue.start[n]; e < tissue.start[n + 1]; e++, many++) sum += value[tissue.next[e]];
      soft[n] = sum / many;
    }
    value = soft;
  }
  let most = 0;
  for (const n of cells) most = Math.max(most, Math.abs(value[n]));
  for (const n of cells) value[n] = rest + (value[n] / most) * patchy;
  return value;
}

/**
 * Two waves chasing each other around a chamber. The muscle ahead of each is
 * ready and the muscle behind is not, so neither can turn back.
 */
function chase(tissue, cells, { around: [middle, u, v] }, rest, ready, queue) {
  for (const n of cells) {
    const p = [0, 1, 2].map((k) => tissue.position[n * 3 + k] - middle[k]);
    const turn = Math.atan2(dot(p, v), dot(p, u)) / Math.PI + 1; // 0 to 2
    const behind = turn % 1;
    if (behind < 0.06) queue.push(0, n);
    else if (behind > 0.6) ready[n] = rest[n];
  }
}

/**
 * Runs one chamber until the given time, from one push. In the atria there are
 * also cubes that misfire in turn, as they do near the lung veins.
 * Returns every firing as { cell, t }, in order of time.
 */
export function fibrillate(tissue, { chamber, triggers = [], until, seed }) {
  const how = CHAOS[chamber];
  const random = seeded(seed);
  const cells = [];
  for (let n = 0; n < tissue.count; n++) if (tissue.ventricle[n] === (chamber === 'ventricles' ? 1 : 0)) cells.push(n);
  const rest = restTimes(tissue, cells, how, random);
  const ready = new Float32Array(tissue.count).fill(-Infinity);
  const queue = new Queue();
  const due = new Float64Array(tissue.count).fill(Infinity); // the soonest wave on its way to each cube
  chase(tissue, cells, how, rest, ready, queue);
  // How often a trigger fires. Without triggers this starts and ends at once.
  for (let t = 0, k = 0; triggers.length && t < until; t += how.every + (random() - 0.5) * how.uneven, k++) queue.push(t, triggers[k % triggers.length]);

  const fired = [];
  while (queue.size) {
    const n = queue.pop(), t = queue.key;
    if (t > until) break;
    if (t >= due[n]) due[n] = Infinity;
    if (t < ready[n]) continue;
    ready[n] = t + rest[n];
    fired.push({ cell: n, t });
    for (let e = tissue.start[n]; e < tissue.start[n + 1]; e++) {
      const to = tissue.next[e];
      const then = t + tissue.length[e] / how.speed;
      if (then < ready[to] || then >= due[to]) continue;
      due[to] = then;
      queue.push(then, to);
    }
  }
  return fired;
}
