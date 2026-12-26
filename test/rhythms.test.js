import assert from 'node:assert/strict';
import { test } from 'node:test';
import { RHYTHMS, rhythm, setup } from '../src/content/rhythms.js';
import { CHEST, trace } from '../src/core/leads.js';
import { beatsOf, recovery, summary, wavesP } from '../src/core/measure.js';
import { nameOf } from '../src/core/naming.js';
import { BACKUP, HEALTHY, NODE, through } from '../src/core/rhythm.js';
import { DT, makeStrip } from '../src/core/strip.js';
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

test('Mobitz I: PR grows by less each time, RR shrinks, then a beat is dropped', () => {
  const strip = stripOf('wenckebach');
  const beats = beatsOf(strip);
  const groups = [[]];
  for (const b of beats) {
    if (groups.at(-1).length && b.pr < groups.at(-1).at(-1).pr) groups.push([]);
    groups.at(-1).push(b);
  }
  const whole = groups.slice(1, -1);
  assert.ok(whole.length >= 1);
  for (const group of whole) {
    const pr = group.map((b) => b.pr);
    assert.ok(pr.length >= 3);
    for (let k = 1; k < pr.length; k++) assert.ok(pr[k] > pr[k - 1] + 5);
    const steps = pr.slice(1).map((v, k) => v - pr[k]);
    for (let k = 1; k < steps.length; k++) assert.ok(steps[k] < steps[k - 1]);
    // The gaps between beats shrink too, and the pause is shorter than two of them.
    const rr = group.slice(1).map((b) => b.gap);
    for (let k = 1; k < rr.length; k++) assert.ok(rr[k] < rr[k - 1]);
    assert.ok(group[0].gap < 2 * rr.at(-1));
  }
  // The lone P wave stands clear of the T wave before it, so it can be seen.
  const alone = wavesP(strip).filter((p) => !p.through && p.t < strip.length - 600);
  assert.ok(alone.length >= 2);
  for (const p of alone) assert.ok(p.t > recovery(strip, strip.beats.filter((b) => b.chamber === 'V' && b.t < p.t).at(-1)).to);
});

test('Mobitz II: PR never changes, single beats go missing, and each pause is two beats long', () => {
  const strip = stripOf('mobitz2');
  const beats = beatsOf(strip), waves = wavesP(strip);
  assert.ok(spread(beats.map((b) => b.pr)) < 5);
  assert.ok(spread(waves.slice(1).map((p, k) => p.t - waves[k].t)) < 5);
  const lost = waves.map((p, k) => (p.through ? -1 : k)).filter((k) => k >= 0 && k < waves.length - 1);
  assert.ok(lost.length >= 2);
  // Two or more get through between losses, so this can never be mistaken for 2:1.
  lost.slice(1).forEach((k, n) => assert.ok(k - lost[n] > 2));
  assert.ok(new Set(lost.map((k, n) => k - (lost[n - 1] ?? -1))).size > 1, 'the losses do not keep time');
  const long = beats.filter((b) => b.gap > 1.5 * strip.beat);
  assert.ok(long.length >= 2 && long.every((b) => near(b.gap, 2 * strip.beat, 5)));
  assert.ok(summary(strip).qrs < 120);
});

test('when every other beat is lost, the name does not claim to know which Mobitz it is', () => {
  const settings = { rate: 120, parts: { ...HEALTHY, av: 'slow' } };
  assert.equal(nameOf(settings, make(settings)), 'twoToOne');
});

/** The QRS of one lead: its peaks and dips in order, then the T wave. */
function shape(id, lead) {
  const strip = stripOf(id), values = trace(strip.arrow, lead);
  const beat = beatsOf(strip)[2];
  const qrs = [...values.slice((beat.t - 10) / DT, (beat.t + beat.width + 24) / DT)];
  const turns = qrs.filter((v, k) => k > 0 && k < qrs.length - 1 && Math.abs(v) > 0.03 && ((v > qrs[k - 1] && v >= qrs[k + 1]) || (v < qrs[k - 1] && v <= qrs[k + 1])));
  const top = Math.max(...qrs), low = Math.min(...qrs), at = qrs.indexOf(top);
  const wave = recovery(strip, strip.beats.find((b) => b.chamber === 'V' && b.t === beat.t));
  const t = values[Math.round(wave.top / DT)];
  return { turns, top, low, t, q: Math.min(0, ...qrs.slice(0, at)), s: Math.min(0, ...qrs.slice(at)) };
}

test('normal chest leads: small r and deep S in V1, tall R in V6, and R grows across', () => {
  const v1 = shape('normal', 'V1'), v6 = shape('normal', 'V6');
  assert.ok(v1.turns[0] > 0 && -v1.low > 3 * v1.top);
  assert.ok(v6.top > 0.6 && v6.q < 0 && v6.q > -0.25 * v6.top && v6.t > 0);
  const share = CHEST.slice(0, 5).map(({ id }) => shape('normal', id)).map(({ top, low }) => top / (top - low));
  share.slice(1).forEach((v, k) => assert.ok(v > share[k] - 0.02, `V${k + 2}`));
  assert.ok(share[0] < 0.5 && share[3] > 0.5);
});

test('right bundle block: rSR\u2032 in V1 with its T wave down, and a wide S in V6', () => {
  const v1 = shape('right', 'V1'), v6 = shape('right', 'V6');
  const [r, s, late] = v1.turns.slice(-3);
  assert.ok(r > 0 && s < 0 && late > r, v1.turns.join(' '));
  assert.ok(v1.t < 0);
  assert.ok(v6.top > 0.3 && v6.s < -0.15 && v6.t > 0);
  assert.ok(summary(stripOf('right')).qrs >= 120);
});

test('left bundle block: one deep dip in V1, and a broad notched R in V6 with no q and its T wave down', () => {
  const v1 = shape('left', 'V1');
  assert.ok(v1.top < 0.1 && v1.low < -1 && v1.t > 0);
  for (const lead of [0, 'V6']) {
    const { turns, top, low, t } = shape('left', lead);
    const peaks = turns.filter((v) => v > 0.5 * top);
    assert.ok(low > -0.05 && t < 0, `${lead} ${turns}`);
    assert.ok(peaks.length === 3 && peaks[1] < peaks[0] && peaks[1] < peaks[2], `a notch in ${lead}: ${turns}`);
  }
  assert.ok(summary(stripOf('left')).qrs >= 120);
});

test('beats that start in the ventricles look like the far bundle is blocked', () => {
  // The extra beat starts in the right ventricle, the tachycardia low in the left.
  const early = stripOf('early');
  const beat = early.beats.find((b) => b.own && b.t > 0);
  const slice = (lead) => trace(early.arrow, lead).slice(beat.t / DT, (beat.t + beat.map.last) / DT);
  const sum = (list) => list.reduce((a, b) => a + b, 0);
  assert.ok(sum(slice('V1')) < 0 && sum(slice('V6')) > 0);
  assert.ok(shape('vt', 'V1').top > -shape('vt', 'V1').low && -shape('vt', 'V6').low > shape('vt', 'V6').top);
});

test('the end of the T wave does not depend on where the next P wave falls', () => {
  let last = Infinity;
  for (const rate of [50, 72, 100, 130, 160, 170]) {
    const { qt } = summary(make({ rate }));
    assert.ok(qt < last && qt > 270, `${rate}: ${qt}`);
    last = qt;
  }
});

test('the same slow node drops beats only when the heart is fast', () => {
  const at = (rate) => {
    const settings = { ...setup(rhythm('wenckebach')), rate };
    return nameOf(settings, make(settings));
  };
  assert.equal(at(60), 'first');
  assert.equal(at(80), 'wenckebach');
  assert.equal(at(92), 'wenckebach');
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
  for (const id of ['normal', 'fast', 'slow', 'first', 'wenckebach', 'mobitz2', 'left', 'right', 'early']) {
    const { arrow, samples } = stripOf(id);
    for (const axis of arrow) for (let n = 0; n < 60; n++) assert.ok(near(axis[n], axis[samples - 1] + (axis[1] - axis[0]), n ? 1 : 0.03), id);
  }
});
