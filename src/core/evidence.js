// Points at the part of a strip that gives its rhythm away. Every label is
// measured from the strip it sits on.

import { beatsOf, wavesP } from './measure.js';

const LATE = 0.55; // the share of a wide QRS after which only the late side is still firing

const ms = (value) => `${Math.round(value)} ms`;

/** The width of two beats, then what to see in the next two, from a share of the way in. */
const shapes = (wide, share, labels) => wide.slice(0, 4).map((mark, k) => (k < 2 ? mark : { ...mark, from: mark.from + (mark.to - mark.from) * share, label: labels[k - 2] }));

/** Marks as { from, to, label }, in milliseconds. lower puts a mark on a second row. */
export function evidence(id, strip) {
  const beats = beatsOf(strip).filter((b) => b.t + b.width <= strip.length);
  const waves = wavesP(strip).filter((p) => p.t + p.width <= strip.length);
  const gaps = beats.slice(1).map((b, k) => ({ from: beats[k].t, to: b.t, label: ms(b.t - beats[k].t) }));
  const pr = beats.filter((b) => b.pr !== null && b.from >= 0).map((b) => ({ from: b.from, to: b.t, label: ms(b.pr) }));
  const wide = beats.map((b) => ({ from: b.t, to: b.t + b.width, label: ms(b.width) }));

  switch (id) {
    case 'normal':
    case 'fast':
    case 'slow':
      return gaps.slice(0, id === 'fast' ? 4 : 3);
    case 'first':
      return pr.slice(0, 4);
    case 'wenckebach':
    case 'mobitz2':
      return [...pr, ...waves.filter((p) => !p.through && p.t < strip.length - 600).map((p) => ({ from: p.t, to: p.t + p.width, label: 'No QRS' }))];
    case 'complete':
      return [
        ...waves.map((p) => ({ from: p.t, to: p.t + p.width, label: 'P' })),
        ...beats.map((b) => ({ from: b.t, to: b.t + b.width, label: 'QRS', lower: true })),
      ];
    case 'left':
      return shapes(wide, 0, ['Deep Dip In V1', 'Broad R In V6']);
    case 'right':
      return shapes(wide, LATE, ['R\u2032 In V1', 'Wide S In V6']);
    case 'early':
      return beats.flatMap((b, k) => (b.own ? [
        { from: b.t, to: b.t + b.width, label: 'Early' },
        ...(beats[k + 1] ? [{ from: b.t + b.width, to: beats[k + 1].t, label: 'Pause' }] : []),
      ] : []));
    case 'af':
      return gaps;
    case 'vt':
      return wide.slice(0, 5);
    case 'vf':
      return [{ from: 0, to: 3500, label: 'No QRS Anywhere' }];
    default:
      return [];
  }
}
