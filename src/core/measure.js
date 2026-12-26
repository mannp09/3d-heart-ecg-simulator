// Reads a strip the way a person with calipers would.

import { wrap } from './leads.js';
import { DT } from './strip.js';

const size = ([x, y, z], n) => Math.hypot(x[n], y[n], z[n]);

/** The part of a window where the electric arrow is longer than a share of its peak. */
export function bounds(arrow, from, to, share) {
  const [a, b] = [Math.max(0, Math.round(from / DT)), Math.min(arrow[0].length, Math.round(to / DT))];
  let peak = 0, top = a;
  for (let n = a; n < b; n++) if (size(arrow, n) > peak) [peak, top] = [size(arrow, n), n];
  let first = a, last = b - 1;
  while (first < last && size(arrow, first) < peak * share) first++;
  while (last > first && size(arrow, last) < peak * share) last--;
  return { from: first * DT, to: last * DT, peak, top: top * DT };
}

/** Which way the arrow points in the frontal plane over a window, in degrees. */
export function axis([x, y], from, to) {
  let left = 0, down = 0;
  for (let n = Math.max(0, Math.round(from / DT)); n < Math.min(x.length, to / DT); n++) {
    left += x[n];
    down -= y[n];
  }
  return Math.round(wrap((Math.atan2(down, left) * 180) / Math.PI));
}

const TAIL = 20; // milliseconds the line takes to settle after the last muscle lets go

/**
 * The T wave of a ventricular beat: when it begins, when it is at its tallest
 * and when it is over. The end comes from the muscle, because at a fast rate
 * the next P wave can already be on top of it.
 */
export function recovery(strip, beat) {
  const start = beat.t + beat.map.last + 60, to = beat.t + beat.over + TAIL;
  const next = strip.beats.find((b) => b.t > start);
  const seen = bounds(strip.arrow, start, Math.min(to, next?.t ?? Infinity, strip.length), 0.12);
  return { from: seen.from, top: seen.top, to };
}

/**
 * Every ventricular beat as { t, width, qt, pr, gap, own }. pr is null when no
 * P wave led to the beat, and gap is the time since the beat before.
 */
export function beatsOf(strip) {
  const all = strip.beats.filter((b) => b.chamber === 'V');
  return all.map((beat, k) => ({
    t: beat.t,
    width: beat.map.last,
    qt: recovery(strip, beat).to - beat.t,
    pr: beat.from === undefined ? null : beat.t - beat.from,
    from: beat.from ?? null,
    gap: k ? beat.t - all[k - 1].t : null,
    own: beat.own,
  })).filter(({ t }) => t >= 0 && t < strip.length - 120);
}

/** P waves inside the strip, and whether each one got through. */
export function wavesP(strip) {
  const led = new Set(strip.beats.filter((b) => b.from !== undefined).map((b) => b.from));
  return strip.beats.filter((b) => b.chamber === 'A' && b.t >= 0).map((b) => ({ t: b.t, width: b.map.last, through: led.has(b.t) }));
}

const middle = (list) => {
  const sorted = list.filter((v) => v !== null && Number.isFinite(v)).sort((a, b) => a - b);
  return sorted.length ? sorted[sorted.length >> 1] : null;
};
const spread = (list) => (list.length ? Math.max(...list) - Math.min(...list) : 0);

/** The numbers shown beside a strip. Null means there is nothing to measure. */
export function summary(strip) {
  const beats = beatsOf(strip);
  if (!beats.length) return { rate: null, pr: null, qrs: null, qt: null, qtc: null, axis: null, uneven: false, prVaries: false };
  const led = beats.filter((b) => b.pr !== null);
  const gaps = beats.map((b) => b.gap).filter((g) => g !== null);
  const typical = led[1] ?? led[0] ?? beats[1] ?? beats[0];
  const rate = (60000 * strip.beats.filter((b) => b.chamber === 'V' && b.t >= 0).length) / strip.length;
  // With no flat line to return to, there is no end of T to find.
  const qt = strip.chaos || typical.own ? null : middle(beats.map((b) => b.qt));
  return {
    rate: Math.round(rate),
    pr: led.length > beats.length / 2 ? middle(led.map((b) => b.pr)) : null,
    qrs: middle(beats.map((b) => b.width)),
    qt,
    qtc: qt && qt / Math.sqrt(middle(gaps) / 1000), // Bazett's correction for rate
    axis: axis(strip.arrow, typical.t - 10, typical.t + typical.width + 15),
    uneven: spread(gaps) > 60,
    prVaries: spread(led.map((b) => b.pr)) > 20,
  };
}
