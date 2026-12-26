import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Queue, SPEED } from '../src/core/conduction.js';
import { fibrillate } from '../src/core/wavelets.js';
import { maps, tissue } from './kit.js';

test('the queue gives the smallest first', () => {
  const queue = new Queue();
  const keys = Array.from({ length: 500 }, (_, k) => (k * 7919) % 503);
  keys.forEach((k) => queue.push(k, k));
  const out = [];
  while (queue.size) {
    assert.equal(queue.pop(), queue.key);
    out.push(queue.key);
  }
  assert.deepEqual(out, keys.sort((a, b) => a - b));
});

test('a sinus wave covers the atria and never leaks into the ventricles', () => {
  const { time } = maps.from('sinus');
  for (let n = 0; n < tissue.count; n++) assert.equal(time[n] < Infinity, !tissue.ventricle[n]);
});

test('the wave only ever arrives from a neighbor, at a possible speed', () => {
  const { time } = maps.bundles(0, 0);
  const slowest = 1 / SPEED.muscle;
  for (let n = 0; n < tissue.count; n += 3) {
    if (!(time[n] < Infinity)) continue;
    for (let e = tissue.start[n]; e < tissue.start[n + 1]; e++) {
      assert.ok(time[tissue.next[e]] - time[n] <= tissue.length[e] * slowest + 0.01);
    }
  }
});

test('almost every cube of the ventricles fires, from the inside out', () => {
  const { time } = maps.bundles(0, 0);
  let missed = 0;
  const inner = [], rest = [];
  for (let n = 0; n < tissue.count; n++) {
    if (!tissue.ventricle[n]) continue;
    if (time[n] === Infinity) missed++;
    else (tissue.fast[n] ? inner : rest).push(time[n]);
  }
  const mean = (list) => list.reduce((a, b) => a + b) / list.length;
  assert.ok(missed < 10);
  assert.ok(mean(inner) < mean(rest));
});

test('the right ventricle starts 5 to 10 ms after the left, as measured by Durrer', () => {
  const { time } = maps.bundles(0, 0);
  let [left, right] = [Infinity, Infinity];
  for (let n = 0; n < tissue.count; n++) {
    if (tissue.fast[n] === 1) left = Math.min(left, time[n]);
    if (tissue.fast[n] === 2) right = Math.min(right, time[n]);
  }
  assert.ok(right - left >= 5 && right - left <= 10);
});

test('blocking a bundle makes its own side late', () => {
  const mean = (map, side) => {
    let sum = 0, many = 0;
    for (let n = 0; n < tissue.count; n++) if (tissue.fast[n] === side) [sum, many] = [sum + map.time[n], many + 1];
    return sum / many;
  };
  const well = maps.bundles(0, 0);
  assert.ok(mean(maps.bundles(null, 0), 1) > mean(well, 1) + 35);
  assert.ok(mean(maps.bundles(0, null), 2) > mean(well, 2) + 25);
});

for (const chamber of ['atria', 'ventricles']) {
  test(`fibrillation in the ${chamber} keeps going, and no cube fires before it has rested`, () => {
    const fired = fibrillate(tissue, { chamber, triggers: chamber === 'atria' ? maps.atrialTriggers : [], until: 6000, seed: 3 });
    const last = new Map();
    for (const { cell, t } of fired) {
      assert.equal(tissue.ventricle[cell], chamber === 'ventricles' ? 1 : 0);
      if (last.has(cell)) assert.ok(t - last.get(cell) > 40);
      last.set(cell, t);
    }
    const late = fired.filter(({ t }) => t > 5000).length / last.size;
    assert.ok(late > 3 && late < 11, `${late} times a second`);
  });
}

test('the same seed gives the same fibrillation', () => {
  const run = () => fibrillate(tissue, { chamber: 'ventricles', until: 900, seed: 5 }).map(({ cell, t }) => cell + t);
  assert.deepEqual(run(), run());
});
