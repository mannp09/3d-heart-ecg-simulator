// Gives a name to whatever the wiring is doing, by looking at what came out.
// Slow the AV node and you have first-degree block; speed the heart up until
// beats drop and the same node gives Mobitz I.

import { beatsOf, summary, wavesP } from './measure.js';

/** The id of a rhythm, or 'mixed' when more than one thing is going on. */
export function nameOf({ parts, extra, fibrillation }, strip) {
  if (fibrillation === 'ventricles') return 'vf';
  const changed = Object.entries(parts).filter(([, state]) => state !== 'normal');
  if (fibrillation === 'atria') return changed.length ? 'mixed' : 'af';
  if (extra) return changed.length ? 'mixed' : { early: 'early', circuit: 'vt', skips: 'mobitz2' }[extra.kind];

  const waves = wavesP(strip);
  const dropped = waves.slice(0, -1).some((p) => !p.through); // the last one may lead to a beat past the end
  const led = waves.some((p) => p.through);
  const both = parts.left === 'blocked' && parts.right === 'blocked';
  const { rate, pr, qrs } = summary(strip);
  // A sinus node that is silent, or slower than the backup, is not in charge.
  if (!waves.length || (parts.sa === 'slow' && beatsOf(strip).some((b) => b.pr === null))) return changed.length > 1 ? 'mixed' : 'backup';
  if (!led) return both || parts.his === 'blocked' ? 'completeLow' : 'complete';
  if (changed.filter(([part]) => part !== 'sa').length > 1) return 'mixed';
  // With every other beat lost, no two PR intervals sit side by side to compare.
  if (dropped) return waves.some((p, k) => p.through && waves[k + 1]?.through) ? 'wenckebach' : 'twoToOne';
  if (qrs >= 120) return parts.left === 'blocked' ? 'left' : 'right';
  if (pr > 200) return 'first';
  if (changed.some(([part]) => part !== 'sa')) return 'mild';
  return rate > 100 ? 'fast' : rate < 60 ? 'slow' : 'normal';
}
