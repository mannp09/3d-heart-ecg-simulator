import assert from 'node:assert/strict';
import { test } from 'node:test';
import { RANGES } from '../src/content/ranges.js';
import { RHYTHMS, setup } from '../src/content/rhythms.js';
import { direction, LEADS, nearLead, trace, wrap } from '../src/core/leads.js';
import { beatsOf, bounds, recovery, summary, wavesP } from '../src/core/measure.js';
import { HEALTHY } from '../src/core/rhythm.js';
import { lastFiring } from '../src/core/state.js';
import { DT, FALL, makeStrip, ramp, RISE, SCALE } from '../src/core/strip.js';
import { maps, near, stripOf, tissue } from './kit.js';

const angleOf = Object.fromEntries(LEADS.map(({ id, angle }) => [id, angle]));
const lead = (strip, id) => trace(strip.arrow, angleOf[id]);
const part = (values, from, to) => values.slice(Math.round(from / DT), Math.round(to / DT));
const sum = (values) => values.reduce((a, b) => a + b, 0);

test('I + III = II at every sample of every rhythm', () => {
  for (const { id } of RHYTHMS) {
    const strip = stripOf(id);
    const [I, II, III] = ['I', 'II', 'III'].map((name) => lead(strip, name));
    for (let n = 0; n < I.length; n++) assert.ok(near(I[n] + III[n], II[n], 1e-5), id);
  }
});

test('aVR + aVL + aVF = 0, and each is built from the limb leads', () => {
  const strip = stripOf('normal');
  const [I, II, R, L, F] = ['I', 'II', 'aVR', 'aVL', 'aVF'].map((name) => lead(strip, name));
  for (let n = 0; n < I.length; n += 5) {
    assert.ok(near(R[n] + L[n] + F[n], 0, 1e-5));
    assert.ok(near(R[n], -(I[n] + II[n]) / 2, 1e-5));
    assert.ok(near(L[n], I[n] - II[n] / 2, 1e-5));
    assert.ok(near(F[n], II[n] - I[n] / 2, 1e-5));
  }
});

test('the ECG is the sum of every cube\u2019s voltage times the way it faces', () => {
  const strip = stripOf('normal');
  for (const t of [80, 130, 250, 262, 520]) {
    const total = [0, 0, 0];
    for (let n = 0; n < tissue.count; n++) {
      const kind = tissue.ventricle[n] ? 'V' : 'A';
      for (let e = strip.fires.start[n]; e < strip.fires.start[n + 1]; e++) {
        const since = t - strip.fires.time[e];
        const volts = ramp(since / RISE[kind]) - ramp((since - strip.fires.stay[e]) / FALL[kind]);
        for (let k = 0; k < 3; k++) total[k] += volts * tissue.outward[n * 3 + k] * SCALE[kind];
      }
    }
    for (let k = 0; k < 3; k++) assert.ok(near(strip.arrow[k][t / DT], total[k], 0.02), `${t} ms: ${strip.arrow[k][t / DT]} and ${total[k]}`);
  }
});

test('a heart at rest, or active all over, makes no signal', () => {
  const faces = [0, 0, 0];
  for (let n = 0; n < tissue.count; n++) for (let k = 0; k < 3; k++) faces[k] += tissue.outward[n * 3 + k];
  for (const f of faces) assert.ok(Math.abs(f) < 1e-2);
  const strip = stripOf('slow');
  const end = strip.length / DT - 8;
  assert.ok(Math.hypot(...strip.arrow.map((axis) => axis[Math.floor(end)])) < 0.02);
});

test('the healthy heart lands inside every published range on the page', () => {
  const strip = stripOf('normal');
  const measured = { ...summary(strip), p: wavesP(strip)[1].width };
  for (const { id, min, max } of RANGES) assert.ok(measured[id] >= min && measured[id] <= max, `${id} ${measured[id]}`);
});

test('PR and QRS stay normal across ordinary heart rates', () => {
  for (let rate = 45; rate <= 170; rate += 10) {
    const { pr, qrs, rate: out } = summary(makeStrip({ rate, parts: HEALTHY }, maps));
    assert.ok(pr >= 120 && pr <= 200, `PR ${pr} at ${rate}`);
    assert.ok(qrs < 120);
    assert.ok(near(out, rate, 1));
  }
});

test('calipers on the trace agree with the wave in the muscle', () => {
  const strip = stripOf('normal');
  const beat = beatsOf(strip)[2], wave = wavesP(strip)[2];
  const qrs = bounds(strip.arrow, beat.t - 20, beat.t + beat.width + 20, 0.06);
  const p = bounds(strip.arrow, wave.t - 30, wave.t + wave.width + 25, 0.06);
  for (const [a, b] of [[qrs.from, beat.t], [qrs.to, beat.t + beat.width], [p.from, wave.t], [p.to, wave.t + wave.width]]) assert.ok(near(a, b, 16), `${a} and ${b}`);
});

test('P, QRS and T point up in leads I and II, and down in aVR', () => {
  const strip = stripOf('normal');
  const beat = strip.beats.find((b) => b.chamber === 'V' && b.t > 0);
  const { top } = recovery(strip, beat);
  const windows = [[beat.from, beat.from + 100], [beat.t, beat.t + beat.map.last], [top - 40, top + 40]];
  for (const [from, to] of windows) {
    assert.ok(sum(part(lead(strip, 'I'), from, to)) > 0);
    assert.ok(sum(part(lead(strip, 'II'), from, to)) > 0);
    assert.ok(sum(part(lead(strip, 'aVR'), from, to)) < 0);
  }
  // A normal P wave is no taller than 0.25 mV.
  const tallest = Math.max(...part(lead(strip, 'II'), beat.from, beat.from + 110));
  assert.ok(tallest > 0.05 && tallest <= 0.25, `${tallest} mV`);
});

test('bundle branch blocks look the way the criteria say in lead I', () => {
  const shape = (id) => {
    const strip = stripOf(id);
    const { t, width } = beatsOf(strip)[1];
    return { width, values: part(lead(strip, 'I'), t, t + width) };
  };
  const left = shape('left'), right = shape('right');
  assert.ok(left.width >= 120 && right.width >= 120);
  // Left: one broad upward wave.
  assert.ok(Math.max(...left.values) > 0.5 && Math.min(...left.values) > -0.25 * Math.max(...left.values));
  assert.ok(left.values.filter((v) => v > 0.1).length * DT > 70);
  // Right: upright at first, then an S wave longer than 40 ms.
  assert.ok(Math.max(...right.values.slice(0, 25)) > 0.3);
  assert.ok(right.values.filter((v) => v < -0.03).length * DT > 40);
});

test('leads: angles, names and wrapping', () => {
  assert.equal(wrap(210), -150);
  assert.equal(wrap(-180), -180);
  assert.equal(nearLead(58).id, 'II');
  assert.equal(nearLead(45), null);
  assert.deepEqual(direction(0).map((v) => Math.round(v) + 0), [1, 0, 0]);
  assert.equal(Math.round(direction(90)[1]), -1);
});

test('the last firing is found by time, going forward or back', () => {
  const fires = { start: [0, 3, 3], time: [10, 20, 30] };
  assert.equal(lastFiring(fires, 0, 5), -1);
  assert.equal(lastFiring(fires, 0, 20), 1);
  assert.equal(lastFiring(fires, 0, 99), 2);
  assert.equal(lastFiring(fires, 1, 99), -1);
});

test('no strip holds a value that is not a number', () => {
  for (const { id } of RHYTHMS) for (const axis of makeStrip(setup(RHYTHMS.find((r) => r.id === id)), maps).arrow) assert.ok(axis.every(Number.isFinite), id);
});
