// One strip: a stretch of rhythm worked out in full, so any moment of it can be
// shown at once. The ECG here is never drawn by hand. It is the sum, over
// every cube of muscle, of its voltage times the way it faces.

import { run } from './rhythm.js';

export const DT = 2; // milliseconds between samples
const WARM = 4000; // let a rhythm settle before the strip starts
const CHAOS = { warm: 1500, length: 10000 }; // fibrillation needs less, and never loops
export const RISE = { V: 3, A: 7 }; // milliseconds: how sharply a chamber's cells switch on
export const FALL = { V: 27, A: 34 }; // and how gently it recovers
export const SCALE = { V: -0.00118, A: -0.00072 }; // one number per chamber sets the millivolts

/** Smooth step from 0 to 1, the shape of a cell switching on or off. */
export const ramp = (x) => 1 / (1 + Math.exp(-1.7 * x));

/** Cells stay active for less time when beats come faster. */
const shorten = (gap) => Math.cbrt(Math.min(Math.max(gap, 280), 1300) / 1000);

/** When nearly all of the ventricles have let go again after a wave, counted from its start. */
function recovered(tissue, { time }, scale) {
  const over = [];
  for (let n = 0; n < tissue.count; n++) if (tissue.ventricle[n] && time[n] < Infinity) over.push(time[n] + tissue.stays[n] * scale);
  return Float32Array.from(over).sort()[Math.floor(over.length * 0.99)];
}

/** Every firing of every cube, grouped by cube. */
function gather(tissue, { beats, loose, beat }, from, to) {
  const waves = []; // each a set of [cube, time] pairs, oldest first
  const last = { A: null, V: null };
  const over = new Map(); // the same for beats of the same shape and pace
  for (const one of beats) {
    const { chamber, map, t } = one;
    const gap = last[chamber] === null ? beat : t - last[chamber];
    last[chamber] = t;
    if (chamber === 'V') {
      const scale = shorten(gap), key = `${map.name} ${scale.toFixed(3)}`;
      if (!over.has(key)) over.set(key, recovered(tissue, map, scale));
      one.over = over.get(key);
    }
    if (t > from - 1500 && t < to) waves.push({ map, start: t - from, kind: chamber === 'V' ? 1 : 0, scale: shorten(gap) });
  }
  const stray = loose.filter(({ t }) => t > from - 1500 && t < to);

  // Count first, so every cube's firings can sit side by side in one long list.
  const start = new Uint32Array(tissue.count + 1);
  for (const { map, kind } of waves) for (let n = 0; n < tissue.count; n++) if (tissue.ventricle[n] === kind && map.time[n] < Infinity) start[n + 1]++;
  for (const { cell } of stray) start[cell + 1]++;
  for (let n = 0; n < tissue.count; n++) start[n + 1] += start[n];
  const time = new Float32Array(start[tissue.count]), stay = new Float32Array(time.length);
  const next = start.slice();
  for (const { map, start: t, kind, scale } of waves) {
    for (let n = 0; n < tissue.count; n++) {
      if (tissue.ventricle[n] !== kind || map.time[n] === Infinity) continue;
      time[next[n]] = t + map.time[n];
      stay[next[n]++] = tissue.stays[n] * scale;
    }
  }
  for (const { cell, t } of stray) {
    time[next[cell]] = t - from;
    stay[next[cell]++] = tissue.stays[cell] * shorten(0) * 0.8;
  }
  // A new wave cuts the old one short.
  for (let n = 0; n < tissue.count; n++) for (let e = start[n]; e < start[n + 1] - 1; e++) stay[e] = Math.min(stay[e], time[e + 1] - time[e] - 12);
  return { start, time, stay };
}

/** Spread each count over a bell curve this many milliseconds wide. */
function soften(input, width) {
  const sigma = width / DT;
  const reach = Math.ceil(sigma * 4);
  // The slope of ramp(), so the ECG and the colors on the heart agree.
  const weights = Array.from({ length: reach * 2 + 1 }, (_, k) => {
    const r = ramp((k - reach) / sigma);
    return r * (1 - r);
  });
  const total = weights.reduce((a, b) => a + b);
  const out = new Float64Array(input.length);
  for (let n = 0; n < input.length; n++) {
    if (!input[n]) continue;
    for (let k = -reach; k <= reach; k++) if (n + k >= 0 && n + k < out.length) out[n + k] += (input[n] * weights[k + reach]) / total;
  }
  return out;
}

/** The heart's electric arrow at every sample: [x, y, z] in millivolts. */
export function arrow(tissue, fires, samples) {
  const LEAD = 800; // samples before the strip, for waves already under way
  const size = samples + LEAD + 400;
  const sums = {};
  for (const chamber of ['V', 'A']) sums[chamber] = { on: [0, 1, 2].map(() => new Float64Array(size)), off: [0, 1, 2].map(() => new Float64Array(size)) };
  const drop = (list, t, amount) => {
    const at = t / DT + LEAD;
    const n = Math.floor(at);
    if (n < 0) return void (list[0] += amount);
    if (n + 1 >= size) return;
    list[n] += amount * (1 - at + n);
    list[n + 1] += amount * (at - n);
  };
  for (let n = 0; n < tissue.count; n++) {
    const { on, off } = sums[tissue.ventricle[n] ? 'V' : 'A'];
    for (let k = 0; k < 3; k++) {
      const face = tissue.outward[n * 3 + k];
      if (!face) continue;
      for (let e = fires.start[n]; e < fires.start[n + 1]; e++) {
        drop(on[k], fires.time[e], face);
        drop(off[k], fires.time[e] + fires.stay[e], face);
      }
    }
  }
  return [0, 1, 2].map((k) => {
    const out = new Float32Array(samples);
    for (const chamber of ['V', 'A']) {
      const on = soften(sums[chamber].on[k], RISE[chamber]), off = soften(sums[chamber].off[k], FALL[chamber]);
      let level = 0;
      for (let n = 0; n < LEAD + samples; n++) {
        const change = on[n] - off[n];
        if (n >= LEAD) out[n - LEAD] += (level + change / 2) * SCALE[chamber];
        level += change;
      }
    }
    return out;
  });
}

/** The stretch between two moments that match best, so the loop has no visible seam. */
export function loop(marks, least = 8000, most = 13000) {
  let best = null;
  const [first] = marks.filter(({ t, opens }) => t >= WARM && opens);
  if (!first) return null;
  for (const { t, state } of marks) {
    if (t - first.t < least || t - first.t > most) continue;
    const miss = Math.max(...state.map((s, k) => Math.abs(s - first.state[k])));
    if (!best || miss < best.miss - 1) best = { from: first.t, to: t, miss };
  }
  return best;
}

export function makeStrip(settings, maps) {
  const { warm, length: most } = CHAOS;
  const all = run(settings, maps, settings.fibrillation ? warm + most : WARM + 20000);
  const span = settings.fibrillation ? { from: warm, to: warm + most } : loop(all.marks);
  const { from, to } = span;
  // Start a touch early, so the first P wave is whole.
  const zero = from - 60, length = to - from;
  const samples = Math.round(length / DT);
  const fires = gather(maps.tissue, all, zero, zero + length);
  const move = ({ ...one }) => {
    for (const key of ['t', 'end', 'from']) if (one[key] !== undefined) one[key] -= zero;
    return one;
  };
  const inside = ({ t }) => t > zero - 1500 && t < zero + length;
  return {
    length, samples, fires,
    beat: all.beat,
    chaos: settings.fibrillation,
    beats: all.beats.filter(inside).map(move),
    wires: all.wires.filter(inside).map(move),
    arrow: arrow(maps.tissue, fires, samples),
  };
}
