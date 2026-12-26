// Where the wave is, when. Each map holds the arrival time in every cube of
// muscle, found by spreading out from the first ones to fire.

import { ACROSS, AXIS, BASE, TO_RIGHT } from './anatomy.js';
import { add } from './shapes.js';

/** Speeds in millimeters per millisecond, which is the same as meters per second. */
export const SPEED = { atria: 1.1, muscle: 0.55, purkinje: 1.6, sideways: 0.6 };

const spot = (s, right, across) => add(add(add(BASE, AXIS, s), TO_RIGHT, right), ACROSS, across);

/** Landmarks in millimeters. */
export const PLACES = {
  sa: [-33, 45, 3],
  av: spot(-6, 17, 5),
  his: spot(4, 20, 3),
  leftExits: [[spot(12, 19, 2), 0], [spot(14, -14, -14), 4], [spot(14, -14, 14), 4]],
  rightExits: [[spot(46, 34, 4), 5], [spot(24, 33, 0), 8]],
  early: spot(8, 40, -24), // an extra beat, from below the lung valve
  tachycardia: spot(52, -14, 14), // a circuit low in the left wall
  escape: spot(48, 6, 14), // a slow backup, low in the septum
  lungVeins: [[30, 28, -38], [-18, 28, -38]], // where atrial fibrillation often starts
};

/** The smallest-first queue that spreading out needs. pop() gives the item and leaves its key in `key`. */
export class Queue {
  key = 0;
  keys = [];
  items = [];

  get size() {
    return this.keys.length;
  }

  push(key, item) {
    const { keys, items } = this;
    let n = keys.length;
    keys.push(key);
    items.push(item);
    while (n) {
      const up = (n - 1) >> 1;
      if (keys[up] <= key) break;
      keys[n] = keys[up];
      items[n] = items[up];
      n = up;
    }
    keys[n] = key;
    items[n] = item;
  }

  pop() {
    const { keys, items } = this;
    const top = items[0];
    this.key = keys[0];
    const key = keys.pop(), item = items.pop();
    const { length } = keys;
    if (!length) return top;
    let n = 0;
    for (;;) {
      let kid = 2 * n + 1;
      if (kid >= length) break;
      if (kid + 1 < length && keys[kid + 1] < keys[kid]) kid++;
      if (keys[kid] >= key) break;
      keys[n] = keys[kid];
      items[n] = items[kid];
      n = kid;
    }
    keys[n] = key;
    items[n] = item;
    return top;
  }
}

/**
 * Time to cross from one cube to the next. fed says which sides' fast fibers
 * get the signal from their own bundle. A wave that has to get in sideways,
 * from the muscle, never reaches full speed.
 */
function crossing(tissue, from, edge, fed = []) {
  const to = tissue.next[edge];
  if (!tissue.ventricle[from]) return tissue.length[edge] / SPEED.atria;
  const side = tissue.fast[from] === tissue.fast[to] ? tissue.fast[from] : 0;
  const speed = !side ? SPEED.muscle : fed[side] ? SPEED.purkinje : SPEED.sideways;
  return tissue.length[edge] / speed;
}

/** Arrival times from a list of [cube, start time]. */
export function spread(tissue, sources, fed) {
  const time = new Float32Array(tissue.count).fill(Infinity);
  const queue = new Queue();
  for (const [n, t] of sources) {
    time[n] = t;
    queue.push(t, n);
  }
  while (queue.size) {
    const n = queue.pop(), t = queue.key;
    if (t > time[n] + 1e-4) continue;
    for (let e = tissue.start[n]; e < tissue.start[n + 1]; e++) {
      const to = tissue.next[e];
      const then = t + crossing(tissue, n, e, fed);
      if (then < time[to] - 1e-4) {
        time[to] = then;
        queue.push(then, to);
      }
    }
  }
  return time;
}

/** Makes maps when they are first needed, and keeps them. */
export class Maps {
  constructor(tissue) {
    this.tissue = tissue;
    this.kept = new Map();
    const atrial = (n) => !tissue.ventricle[n];
    this.sa = tissue.nearest(PLACES.sa, atrial);
    this.av = tissue.nearest(PLACES.av, atrial);
    this.atrialTriggers = PLACES.lungVeins.map((p) => tissue.nearest(p, atrial));
  }

  /** left and right are extra milliseconds on each bundle, or null when it is blocked. */
  bundles(left, right) {
    return this.keep(`bundles ${left} ${right}`, () => [
      ...(left === null ? [] : PLACES.leftExits.map(([p, t]) => [this.inner(p, 1), t + left])),
      ...(right === null ? [] : PLACES.rightExits.map(([p, t]) => [this.inner(p, 2), t + right])),
    ], [false, left !== null, right !== null]);
  }

  /** From one place: 'sinus' in the atria, or a named spot in the ventricles. */
  from(name) {
    return this.keep(name, () => [[
      name === 'sinus' ? this.sa : this.tissue.nearest(PLACES[name], (n) => this.tissue.ventricle[n]), 0,
    ]]);
  }

  inner(place, side) {
    return this.tissue.nearest(place, (n) => this.tissue.fast[n] === side);
  }

  keep(name, sources, fed) {
    if (!this.kept.has(name)) {
      const time = spread(this.tissue, sources(), fed);
      let last = 0;
      for (const t of time) if (t < Infinity && t > last) last = t;
      this.kept.set(name, { name, time, last });
    }
    return this.kept.get(name);
  }
}
