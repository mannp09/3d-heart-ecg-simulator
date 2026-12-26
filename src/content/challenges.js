// Small things to work out by hand. `done` looks only at what the heart is
// doing, so any way of getting there counts.

import { trace } from '../core/leads.js';
import { beatsOf, summary, wavesP } from '../core/measure.js';
import { DT } from '../core/strip.js';

const healthy = ({ parts, extra, fibrillation }) => !extra && !fibrillation && Object.values(parts).every((state) => state === 'normal');

export const CHALLENGES = [
  {
    id: 'wait', name: 'Catch The Pause',
    ask: 'Stop the beat while the wave is inside the AV node and nowhere else.',
    why: 'The trace is flat here. The node is too small to show up on it, so the wait shows as a short flat stretch before the QRS.',
    done: ({ strip, t, playing }) => {
      if (playing) return false;
      const last = strip.beats.filter((b) => b.chamber === 'A' && b.t <= t).at(-1);
      return strip.wires.some((w) => w.part === 'av' && !w.blocked && t > w.t && t < w.end) && last && t > last.t + last.map.last;
    },
  },
  {
    id: 'flip', name: 'Turn It Upside Down',
    ask: 'In a healthy heart, turn the lead until the QRS points down.',
    why: 'Nothing in the heart changed. A lead only reports how much of the wave comes toward it, so one that looks from the other side writes the opposite.',
    done: ({ strip, settings, lead }) => {
      if (!healthy(settings)) return false;
      const beat = beatsOf(strip)[0];
      const part = trace(strip.arrow, lead).slice(beat.t / DT, (beat.t + beat.width) / DT);
      return -Math.min(...part) > 2.5 * Math.max(...part);
    },
  },
  {
    id: 'stretch', name: 'Stretch The PR',
    ask: 'Make the PR interval longer than 200 ms without losing a beat.',
    why: 'That is first-degree block. Every beat arrives, just late.',
    done: ({ strip }) => summary(strip).pr > 200 && wavesP(strip).slice(0, -1).every((p) => p.through),
  },
  {
    id: 'drop', name: 'Drop A Beat',
    ask: 'Now make a beat go missing, without blocking anything.',
    why: 'A slow node that keeps up at rest falls behind when the heart speeds up. It is never told to skip. It is just not ready.',
    done: ({ strip, settings }) => {
      if (settings.extra || settings.fibrillation || Object.values(settings.parts).includes('blocked')) return false;
      const waves = wavesP(strip).slice(0, -1);
      return waves.some((p) => p.through) && waves.some((p) => !p.through);
    },
  },
  {
    id: 'wide', name: 'Widen The QRS',
    ask: 'Get the QRS to 120 ms or wider while every P wave still leads to a beat.',
    why: 'With one bundle out, half of the ventricles have to wait for the wave to walk through muscle, which is several times slower than the wiring.',
    done: ({ strip }) => summary(strip).qrs >= 120 && summary(strip).pr !== null && wavesP(strip).slice(0, -1).every((p) => p.through),
  },
  {
    id: 'backup', name: 'Wake The Backup',
    ask: 'Silence the sinus node and see who takes over.',
    why: 'Pacemaker cells sit all along the wiring. The fastest one always wins, so the others are only heard when it stops.',
    done: ({ strip, settings }) => settings.parts.sa === 'blocked' && !settings.fibrillation && !settings.extra && beatsOf(strip).length > 3,
  },
];
