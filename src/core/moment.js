// Says what is happening at one instant, from the strip itself.

import { recovery } from './measure.js';

/** Stretches of a strip that count as one beat each: [{ from, to }]. */
export function beatSpans(strip) {
  const starts = strip.beats
    .filter((b) => b.chamber === 'V')
    .map((b) => (b.from ?? b.t) - 30)
    .filter((t) => t >= 0 && t < strip.length - 150);
  if (!starts.length) for (let t = 0; t < strip.length - 500; t += 1000) starts.push(t);
  return starts.map((from, k) => ({ from, to: starts[k + 1] ?? strip.length }));
}

export function moment(strip, t) {
  if (strip.chaos === 'ventricles') return 'No Beat, Only Quivering';
  const running = (part) => strip.wires.some((w) => w.part === part && t >= w.t && t < w.end && !w.blocked);
  const stuck = (part) => strip.wires.some((w) => w.part === part && t >= w.t && t < w.end && w.blocked);
  const last = (chamber) => strip.beats.filter((b) => b.chamber === chamber && b.t <= t).at(-1);
  const V = last('V'), A = last('A');
  if (V && t < V.t + V.map.last) return V.own ? 'QRS: Fired From The Wrong Place' : 'QRS: Ventricles Fire';
  if (stuck('his')) return 'Stopped In The His Bundle';
  if (running('his') || running('left') || running('right')) return 'Down The Bundles';
  if (A && t < A.t + A.map.last) return 'P Wave: Atria Fire';
  const node = strip.wires.filter((w) => w.part === 'av' && w.t <= t && t < w.end).at(-1);
  if (node && !strip.chaos) return node.blocked ? 'Stopped At The AV Node' : 'AV Node Holds The Wave';
  if (V) {
    const wave = recovery(strip, V);
    if (t < wave.from) return 'Ventricles Squeeze';
    if (t < wave.to) return 'T Wave: Ventricles Recover';
  }
  return strip.chaos ? 'Atria Quiver' : 'Rest';
}
