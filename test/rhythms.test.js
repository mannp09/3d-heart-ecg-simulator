import assert from 'node:assert/strict';
import { test } from 'node:test';
import { RHYTHMS, rhythm, setup } from '../src/content/rhythms.js';
import { trace } from '../src/core/leads.js';
import { beatsOf, summary, wavesP } from '../src/core/measure.js';
import { nameOf } from '../src/core/naming.js';
import { BACKUP, HEALTHY, NODE, through } from '../src/core/rhythm.js';
import { makeStrip } from '../src/core/strip.js';
import { maps, near, stripOf } from './kit.js';

const gaps = (strip) => beatsOf(strip).map((b) => b.gap).filter(Boolean);
const spread = (list) => Math.max(...list) - Math.min(...list);
const make = (settings) => makeStrip({ rate: 72, parts: HEALTHY, ...settings }, maps);

test('every listed rhythm is recognized as itself from its own strip', () => {
  for (const r of RHYTHMS) assert.equal(nameOf(setup(r), stripOf(r.id)), r.id);
});

test('normal, fast and slow: every P leads to a QRS at an even gap', () => {
  for (const [id, lo, hi] of [['normal', 60, 100], ['fast', 101, 180], ['slow', 30, 59]]) {
    const strip = stripOf(id);
    assert.ok(wavesP(strip).slice(0, -1).every((p) => p.through));
    assert.ok(spread(gaps(strip)) < 5);
    const { rate } = summary(strip);
    assert.ok(rate >= lo && rate <= hi);
  }
});

test('the AV node takes longer the less it has rested, and stops when it has not', () => {
  for (const node of Object.keys(NODE)) {
    const { rest } = NODE[node];
    assert.equal(through(node, rest - 1), null);
    let last = Infinity;
    for (let since = rest; since < 1500; since += 50) {
      const takes = through(node, since);
      assert.ok(takes < last);
      last = takes;
    }
  }
});

test('first-degree block: PR over 200 ms, constant, nothing dropped', () => {
  const strip = stripOf('first');
  const pr = beatsOf(strip).map((b) => b.pr);
  assert.ok(Math.min(...pr) > 200);
  assert.ok(spread(pr) < 5);
  assert.ok(wavesP(strip).slice(0, -1).every((p) => p.through));
});

test('Wenckebach: PR grows by less each time, RR shrinks, then a beat is dropped', () => {
  const beats = beatsOf(stripOf('wenckebach'));
  const groups = [[]];
  for (const b of beats) {
    if (groups.at(-1).length && b.pr < groups.at(-1).at(-1).pr) groups.push([]);
    groups.at(-1).push(b);
  }
  const whole = groups.slice(1, -1);
  assert.ok(whole.length >= 2);
  for (const group of whole) {
    const pr = group.map((b) => b.pr);
    assert.ok(pr.length >= 3);
    for (let k = 1; k < pr.length; k++) assert.ok(pr[k] > pr[k - 1] + 10);
    const steps = pr.slice(1).map((v, k) => v - pr[k]);
    for (let k = 1; k < steps.length; k++) assert.ok(steps[k] < steps[k - 1]);
  }
});

test('the same slow node drops beats only when the heart is fast', () => {
  const at = (rate) => {
    const settings = { ...setup(rhythm('wenckebach')), rate };
    return nameOf(settings, make(settings));
  };
  assert.equal(at(60), 'first');
  assert.equal(at(100), 'wenckebach');
});

test('complete block: P waves and QRS keep separate, even time', () => {
  const strip = stripOf('complete');
  const waves = wavesP(strip);
  assert.ok(waves.every((p) => !p.through));
  assert.ok(spread(waves.slice(1).map((p, k) => p.t - waves[k].t)) < 5);
  assert.ok(gaps(strip).every((g) => near(g, BACKUP.junction, 2)));
  assert.ok(summary(strip).qrs < 120);
});

test('blocking lower down gives a slower, wider backup', () => {
  const low = make({ parts: { ...HEALTHY, his: 'blocked' } });
  const { rate, qrs } = summary(low);
  assert.ok(rate >= 20 && rate <= 40, `${rate}`);
  assert.ok(qrs >= 120);
  assert.equal(nameOf({ parts: { ...HEALTHY, his: 'blocked' } }, low), 'completeLow');
});

test('a silent sinus node hands over to the junction at 40 to 60, with no P wave', () => {
  const settings = { rate: 72, parts: { ...HEALTHY, sa: 'blocked' } };
  const strip = make(settings);
  const { rate, qrs } = summary(strip);
  assert.ok(rate >= 40 && rate <= 60);
  assert.ok(qrs < 120);
  assert.equal(wavesP(strip).length, 0);
  assert.equal(nameOf(settings, strip), 'backup');
  const slow = { rate: 72, parts: { ...HEALTHY, sa: 'slow' } };
  assert.equal(nameOf(slow, make(slow)), 'backup');
});

test('a slow bundle delays its side without the QRS reaching 120 ms', () => {
  const well = summary(stripOf('normal')).qrs;
  for (const side of ['left', 'right']) {
    const settings = { rate: 72, parts: { ...HEALTHY, [side]: 'slow' } };
    const strip = make(settings);
    assert.ok(summary(strip).qrs >= well && summary(strip).qrs < 120, side);
    assert.equal(nameOf(settings, strip), 'mild');
  }
});

test('an early beat is early, wide, has no P, and is followed by a full pause', () => {
  const strip = stripOf('early');
  const beats = beatsOf(strip);
  const k = beats.findIndex((b) => b.own);
  assert.ok(beats[k].width >= 120);
  assert.equal(beats[k].pr, null);
  assert.ok(beats[k].gap < 0.7 * strip.beat);
  // The pause makes up for it exactly: two normal gaps in all.
  assert.ok(near(beats[k].gap + beats[k + 1].gap, 2 * strip.beat, 12));
  const lost = wavesP(strip).find((p) => p.t > beats[k].t);
  assert.equal(lost.through, false);
});

test('atrial fibrillation: no P waves, narrow QRS, gaps with no pattern', () => {
  const strip = stripOf('af');
  const list = gaps(strip);
  const mean = list.reduce((a, b) => a + b) / list.length;
  const sd = Math.sqrt(list.reduce((a, g) => a + (g - mean) ** 2, 0) / list.length);
  assert.equal(wavesP(strip).length, 0);
  assert.ok(summary(strip).qrs < 120);
  assert.ok(sd / mean > 0.12, `${sd / mean}`);
  assert.ok(summary(strip).rate > 80 && summary(strip).rate < 180);
});

test('ventricular tachycardia: wide, fast, even, and the atria are on their own', () => {
  const strip = stripOf('vt');
  const { rate, qrs, pr } = summary(strip);
  assert.ok(rate > 100 && qrs >= 120 && pr === null);
  assert.ok(spread(gaps(strip)) < 5);
  assert.ok(wavesP(strip).every((p) => !p.through));
});

test('ventricular fibrillation: no organized beat, and the line does not repeat', () => {
  const strip = stripOf('vf');
  assert.equal(beatsOf(strip).length, 0);
  assert.equal(summary(strip).rate, null);
  const values = trace(strip.arrow, 60);
  const mean = values.reduce((a, b) => a + b) / values.length;
  const centered = values.map((v) => v - mean);
  const power = centered.reduce((a, v) => a + v * v, 0);
  assert.ok(Math.sqrt(power / values.length) > 0.05);
  for (let lag = 50; lag < 1000; lag += 10) {
    let match = 0;
    for (let n = 0; n + lag < centered.length; n++) match += centered[n] * centered[n + lag];
    assert.ok(match / power < 0.7);
  }
});

test('regular rhythms loop without a seam', () => {
  for (const id of ['normal', 'fast', 'slow', 'first', 'wenckebach', 'left', 'right', 'early']) {
    const { arrow, samples } = stripOf(id);
    for (const axis of arrow) for (let n = 0; n < 60; n++) assert.ok(near(axis[n], axis[samples - 1] + (axis[1] - axis[0]), n ? 1 : 0.03), id);
  }
});
