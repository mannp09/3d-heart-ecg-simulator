// Draws a strip of ECG on dark paper.

import { trace } from '../core/leads.js';
import { recovery, wavesP } from '../core/measure.js';
import { DT } from '../core/strip.js';
import { paper } from './dom.js';

export const INK = '#f5f5f7';
const LATER = 'rgb(255 255 255 / 0.30)';
const QUIET = '#a1a1a6';
const BLUE = '#2997ff';
const MARK = '#ffbd45';
const FONT = 'Manrope, system-ui, sans-serif';

/** Some P waves lead to a beat and some do not, so the pattern takes several beats to show. */
const skips = (strip) => {
  const waves = wavesP(strip).slice(0, -1);
  return waves.some((p) => p.through) && waves.some((p) => !p.through);
};

/** Seconds of strip that fit a width without squeezing the beats together. */
const secondsFor = (width, strip) => Math.min(Math.max(width / 118, skips(strip) ? 4.4 : 2.8), 6, strip.length / 1000);

/** The page of the strip a moment is on. The last page ends with the strip. */
function pageFrom(strip, t, seconds) {
  const span = seconds * 1000;
  return Math.max(0, Math.min(Math.floor(t / span) * span, strip.length - span));
}

/** Highest and lowest points, so a trace always fits its row. */
const extent = (values, chaos) => {
  // Fibrillation in the ventricles is small, so it gets a closer look.
  let [lo, hi] = chaos === 'ventricles' ? [-0.2, 0.2] : [-0.25, 0.6];
  for (const v of values) {
    if (v < lo) lo = v;
    if (v > hi) hi = v;
  }
  return [lo, hi];
};

export function grid(c, w, top, bottom, { from, perMs, zero, perMv }) {
  const line = (every, alpha) => {
    c.beginPath();
    for (let t = Math.ceil(from / every) * every; (t - from) * perMs <= w; t += every) {
      const x = Math.round((t - from) * perMs) + 0.5;
      c.moveTo(x, top);
      c.lineTo(x, bottom);
    }
    const up = every / 400; // one square is 0.04 s by 0.1 mV, five make 0.2 s by 0.5 mV
    for (let mv = Math.ceil((zero - bottom) / perMv / up) * up; zero - mv * perMv >= top; mv += up) {
      const y = Math.round(zero - mv * perMv) + 0.5;
      c.moveTo(0, y);
      c.lineTo(w, y);
    }
    c.strokeStyle = `rgb(255 255 255 / ${alpha})`;
    c.stroke();
  };
  c.lineWidth = 1;
  if (40 * perMs > 3.5) line(40, 0.035);
  line(200, 0.085);
}

export function curve(c, values, { from, to, perMs, zero, perMv }) {
  c.beginPath();
  const last = Math.min(Math.ceil(to / DT), values.length - 1);
  for (let n = Math.max(0, Math.floor(from / DT)); n <= last; n++) c.lineTo((n * DT - from) * perMs, zero - values[n] * perMv);
  c.stroke();
}

/**
 * Paint rows of leads. rows are [{ lead, name }]. t is the moment shown, or
 * null when the whole strip is on show. marks come from core/evidence.js.
 */
export function drawStrip(canvas, strip, { rows, t = null, letters = false, marks = [] }) {
  const { c, w, h } = paper(canvas);
  const seconds = t === null ? Math.min(6, strip.length / 1000) : secondsFor(w, strip);
  const shown = t === null && w < 560 ? Math.min(seconds, 4) : seconds;
  const from = t === null ? 0 : pageFrom(strip, t, shown);
  const to = from + shown * 1000;
  const perMs = w / (to - from);
  marks = settle(c, marks, { from, to, perMs, w });
  const foot = (letters ? 22 : 0) + (marks.length ? 34 : 0) + (marks.some((m) => m.lower) ? 24 : 0);
  const each = (h - foot) / rows.length;
  c.lineJoin = c.lineCap = 'round';

  rows.forEach(({ lead, name }, k) => {
    const values = trace(strip.arrow, lead);
    const [lo, hi] = extent(values, strip.chaos);
    const [top, bottom] = [k * each, (k + 1) * each - (rows.length > 1 ? 8 : 0)];
    const perMv = Math.min((bottom - top - 26) / (hi - lo), (bottom - top) * 0.52);
    const zero = top + 16 + hi * perMv + (bottom - top - 26 - (hi - lo) * perMv) / 2;
    const at = { from, to, perMs, zero, perMv };
    c.save();
    c.beginPath();
    c.rect(0, top, w, bottom - top);
    c.clip();
    grid(c, w, top, bottom, at);
    c.lineWidth = 2;
    c.strokeStyle = t === null ? INK : LATER;
    curve(c, values, at);
    if (t !== null) {
      c.strokeStyle = INK;
      curve(c, values, { ...at, to: t });
      const x = (t - from) * perMs, y = zero - values[Math.min(Math.round(t / DT), values.length - 1)] * perMv;
      c.fillStyle = BLUE;
      c.fillRect(x - 0.75, top, 1.5, bottom - top);
      c.beginPath();
      c.arc(x, y, 5, 0, 7);
      c.fill();
    }
    c.restore();
    c.font = `600 12px ${FONT}`;
    c.textAlign = 'left';
    c.fillStyle = QUIET;
    if (name) c.fillText(name, 8, top + 16);
  });

  if (letters) drawLetters(c, strip, { from, to, perMs, y: h - foot + 15 });
  if (marks.length) drawMarks(c, marks, { from, perMs, y: h - (marks.some((m) => m.lower) ? 54 : 30) });
  return { from, perMs };
}

/** P, QRS and T under the waves they belong to. */
function drawLetters(c, strip, { from, to, perMs, y }) {
  if (strip.chaos === 'ventricles') return;
  c.font = `600 12px ${FONT}`;
  c.textAlign = 'center';
  c.fillStyle = QUIET;
  // When every beat starts in the ventricles, P waves are buried and a letter would mislead.
  const V = strip.beats.filter((b) => b.chamber === 'V');
  const buried = V.every((b) => b.own) && strip.length / V.length < 600;
  const letters = [];
  const put = (text, t) => t > from + 20 && t < to - 40 && letters.push({ text, x: (t - from) * perMs, half: c.measureText(text).width / 2 });
  for (const { chamber, t, map, over, own } of strip.beats) {
    if (chamber === 'V') put('QRS', t + map.last / 2);
    // Nor does a P wave that falls on a QRS, or on the big T wave of a beat that started below.
    else if (!buried && !strip.beats.some((b) => b.chamber === 'V' && b.t < t + 100 && t - b.t < (b.own ? 420 : 180))) put('P', t + map.last * 0.3);
    if (chamber === 'V' && !own && !strip.chaos) put('T', recovery(strip, { t, map, over }).top);
  }
  // Where two would touch, the QRS stays and the smaller wave goes unnamed.
  const drawn = [];
  for (const one of letters.sort((a, b) => (b.text === 'QRS') - (a.text === 'QRS'))) {
    // A P that would touch its QRS moves over a little.
    const next = one.text === 'P' && drawn.find((two) => two.text === 'QRS' && two.x > one.x && two.x - one.x < one.half + two.half + 3);
    if (next) one.x = next.x - one.half - next.half - 4;
    one.x = Math.max(one.x, one.half + 1);
    if (drawn.some((two) => Math.abs(one.x - two.x) < one.half + two.half + 3)) continue;
    drawn.push(one);
    c.fillText(one.text, one.x, y);
  }
}

/** Work out where each label goes, and drop one that would touch its neighbor to a second row. */
function settle(c, marks, { from, to, perMs, w }) {
  c.font = `700 12px ${FONT}`;
  const placed = [];
  for (const mark of marks) {
    if (mark.from < from || mark.to > to + 1) continue;
    const half = c.measureText(mark.label).width / 2;
    const x = Math.min(Math.max(((mark.from + mark.to) / 2 - from) * perMs, half), w - half);
    const touches = placed.some((other) => !other.lower && Math.abs(other.x - x) < other.half + half + 8);
    placed.push({ ...mark, x, half, lower: mark.lower || touches });
  }
  return placed;
}

/** Brackets with a label, for pointing at the evidence. */
function drawMarks(c, marks, { from, perMs, y }) {
  c.strokeStyle = c.fillStyle = MARK;
  c.lineWidth = 2;
  c.font = `700 12px ${FONT}`;
  c.textAlign = 'center';
  for (const mark of marks) {
    const a = (mark.from - from) * perMs, b = (mark.to - from) * perMs;
    const base = y + (mark.lower ? 24 : 0);
    c.globalAlpha = 0.1;
    c.fillRect(a, 0, b - a, base + 4);
    c.globalAlpha = 1;
    c.beginPath();
    c.moveTo(a, base);
    c.lineTo(a, base + 6);
    c.lineTo(b, base + 6);
    c.lineTo(b, base);
    c.stroke();
    c.fillText(mark.label, mark.x, base + 21);
  }
}
