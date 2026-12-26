// What every cube of muscle is doing at one moment, packed into bytes the
// graphics card can blend between.

import { ramp } from './strip.js';

const SHARP = 6; // milliseconds: the front is drawn a little wider than it is
const BACK = 45; // how slowly the picture shows recovery
const TABLE = 1024; // entries, one per millisecond

const front = Float32Array.from({ length: TABLE }, (_, ms) => ramp((ms - 20) / SHARP) * Math.exp(-Math.max(ms - 26, 0) / 26));
const rise = Float32Array.from({ length: TABLE }, (_, ms) => ramp((ms - 20) / SHARP));
const fall = Float32Array.from({ length: TABLE }, (_, ms) => 1 - ramp((ms - 200) / BACK));
const read = (table, ms) => table[ms < 0 ? 0 : ms > TABLE - 1 ? TABLE - 1 : ms | 0];

/** The last time a cube fired, as an index into the strip's firings, or -1. */
export function lastFiring({ start, time }, cell, t) {
  let lo = start[cell], hi = start[cell + 1];
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (time[mid] <= t) lo = mid + 1;
    else hi = mid;
  }
  return lo > start[cell] ? lo - 1 : -1;
}

/**
 * Fills `out` with three bytes per cube: the bright front, how active it is,
 * and how hard it pulls. Pull starts late and lets go slowly, like muscle.
 */
export function readState(fires, cells, t, out) {
  for (let n = 0; n < cells; n++) {
    const e = lastFiring(fires, n, t + 18);
    const o = n * 3;
    if (e < 0) {
      out[o] = out[o + 1] = out[o + 2] = 0;
      continue;
    }
    const since = t - fires.time[e], stay = fires.stay[e];
    out[o] = 255 * read(front, since + 20);
    out[o + 1] = 255 * read(rise, since + 20) * read(fall, since - stay + 200);
    const pull = Math.max(0, Math.min(1, (since - 15) / 110)) * read(fall, since - stay * 1.05 + 200);
    out[o + 2] = 255 * pull * pull * (3 - 2 * pull);
  }
}
