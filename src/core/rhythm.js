// The wiring as a small graph: sinus node, atria, AV node, His bundle, two
// bundle branches, ventricles. Every part has a delay and a rest time, and the
// rhythms come out of those numbers. A dropped beat is dropped because the
// wave reached the AV node before it was ready, not because a list says so.

import { fibrillate } from './wavelets.js';

export const PARTS = ['sa', 'av', 'his', 'left', 'right'];
export const STATES = ['normal', 'slow', 'blocked'];
export const RATE = { min: 44, max: 170 };

/**
 * The AV node, in milliseconds. It takes `delay` when rested and up to `tired`
 * more when it has just been used. Before `rest` is over nothing gets through.
 */
export const NODE = {
  normal: { delay: 78, tired: 110, fade: 110, rest: 230 },
  slow: { delay: 130, tired: 120, fade: 300, rest: 505 },
};

const DELAY = { his: 14, hisSlow: 60, bundle: 24, bundleSlow: 26 };

/** Backup pacemakers, by how long they wait before stepping in. */
export const BACKUP = { junction: 1400, ventricle: 1800 };

const CONCEALED = 235; // milliseconds a blocked wave can add to the node's rest, at most
/** How many waves an unreliable His bundle lets by before each one it loses. Set, not worked out: nothing warns of it in a real heart either. */
const LOSES = [2, 4, 3];
const REST = { ventricles: 250, backwards: 80 };

export const HEALTHY = Object.freeze({ sa: 'normal', av: 'normal', his: 'normal', left: 'normal', right: 'normal' });

/** The signals that speed up the sinus node speed up a healthy AV node too. */
const helped = (beat) => Math.min(Math.max(Math.sqrt(beat / 833), 0.62), 1.05);

/** Fibrillation does not depend on anything else here, so it is worked out once. */
function chaos(maps, chamber, until) {
  maps.chaos ??= {};
  maps.chaos[chamber] ??= fibrillate(maps.tissue, { chamber, triggers: chamber === 'atria' ? maps.atrialTriggers : [], until, seed: 7 });
  return maps.chaos[chamber];
}

/** Time through the AV node, or null when it has not recovered. */
export function through(node, sinceLast, pace = 1) {
  const { delay, tired, fade, rest } = Object.fromEntries(Object.entries(NODE[node]).map(([key, ms]) => [key, ms * pace]));
  return sinceLast < rest ? null : delay + tired * Math.exp(-(sinceLast - rest) / fade);
}

/**
 * Runs the graph. Returns what fired and when:
 * beats  [{ chamber: 'A' | 'V', map, t }] for waves that follow a map. A
 *        ventricular one says if it is its `own`, or which atrial beat it came `from`,
 * loose  [{ cell, t }] for fibrillation,
 * wires  [{ part, t, end, blocked }] for the wiring itself,
 * marks  moments that could start or end a loop, with the state at that moment.
 */
export function run({ rate, parts, extra = null, fibrillation = null }, maps, until) {
  const beats = [], loose = [], wires = [], marks = [];
  const waiting = [];
  const at = (t, what, ...more) => waiting.push({ t, what, more });
  const beat = (60000 / rate) * (parts.sa === 'slow' ? 2 : 1);
  const belowWorks = parts.his !== 'blocked' && !(parts.left === 'blocked' && parts.right === 'blocked');
  const pace = parts.av === 'normal' && !fibrillation ? helped(beat) : 1;
  let round = 0; // when a circuit in the ventricles last came past
  let nodeOut = -1e4, ventricles = -1e4, junction = 0, backup = 0, normalBeats = 0, turn = 0, left = LOSES[0];

  // A strip with lost beats reads best when it opens with two that get through.
  const opens = () => extra?.kind !== 'skips' || (left === LOSES[turn] && left === 2);
  const mark = (t) => marks.push({ t, opens: opens(), state: [nodeOut - t, junction - t, backup - t, normalBeats % (extra?.after ?? 1) * 1e4, turn * 1e5 + left * 1e4, extra?.kind === 'circuit' ? round - t : 0] });

  const fireVentricles = (t, map, own, from) => {
    if (t - ventricles < REST.ventricles) return;
    ventricles = t;
    backup = t + BACKUP.ventricle;
    beats.push({ chamber: 'V', map, t, own, from });
    if (own && belowWorks) {
      // The wave also runs up into the AV node and tires it from below.
      nodeOut = Math.max(nodeOut, t + REST.backwards);
      junction = t + BACKUP.junction;
    }
    if (parts.sa === 'blocked') mark(t);
    if (own || extra?.kind !== 'early') return;
    normalBeats++;
    if (normalBeats % extra.after === 0) at(t + extra.wait, 'early');
  };

  const events = {
    sinus(t) {
      mark(t);
      wires.push({ part: 'sa', t, end: t });
      const map = maps.from('sinus');
      beats.push({ chamber: 'A', map, t });
      at(t + map.time[maps.av], 'node', t);
      at(t + beat, 'sinus');
    },
    node(t, from) {
      const takes = parts.av === 'blocked' ? null : through(parts.av, t - nodeOut, pace);
      if (takes === null) {
        wires.push({ part: 'av', t, end: t + 60, blocked: true });
        // A wave that dies inside still tires the node, and the further it got
        // the more. This is what makes the gaps in fibrillation so uneven.
        if (fibrillation === 'atria' && t > nodeOut) nodeOut += CONCEALED * ((t - nodeOut) / NODE[parts.av].rest) ** 2;
        return;
      }
      nodeOut = t + takes;
      wires.push({ part: 'av', t, end: nodeOut });
      at(nodeOut, 'his', from);
    },
    his(t, from) {
      junction = t + BACKUP.junction;
      const lost = parts.his === 'blocked' || (extra?.kind === 'skips' && left-- === 0);
      const end = t + (lost ? 60 : DELAY.his + (parts.his === 'slow' ? DELAY.hisSlow : 0));
      wires.push({ part: 'his', t, end, blocked: lost });
      if (lost) {
        turn = (turn + 1) % LOSES.length;
        left = LOSES[turn];
        return;
      }
      for (const side of ['left', 'right']) {
        wires.push({ part: side, t: end, end: end + DELAY.bundle + (parts[side] === 'slow' ? DELAY.bundleSlow : 0), blocked: parts[side] === 'blocked' });
      }
      if (!belowWorks) return;
      const extraDelay = { normal: 0, slow: DELAY.bundleSlow, blocked: null };
      at(end + DELAY.bundle, 'ventricles', maps.bundles(extraDelay[parts.left], extraDelay[parts.right]), from);
    },
    ventricles: (t, map, from) => fireVentricles(t, map, false, from),
    early: (t) => fireVentricles(t, maps.from('early'), true),
    circuit(t) {
      round = t;
      fireVentricles(t, maps.from('tachycardia'), true);
      at(t + 60000 / extra.rate, 'circuit');
    },
  };

  if (fibrillation === 'atria') {
    for (const f of chaos(maps, 'atria', until)) {
      loose.push(f);
      if (f.cell === maps.av) at(f.t, 'node');
    }
  } else if (parts.sa !== 'blocked') {
    at(0, 'sinus');
  }
  if (extra?.kind === 'circuit') at(200, 'circuit');
  if (fibrillation === 'ventricles') {
    for (const f of chaos(maps, 'ventricles', until)) loose.push(f);
    backup = Infinity;
    ventricles = Infinity; // nothing organized can get in
  }

  for (;;) {
    let first = -1;
    for (let k = 0; k < waiting.length; k++) if (first < 0 || waiting[k].t < waiting[first].t) first = k;
    const next = first < 0 ? Infinity : waiting[first].t;
    // A backup only speaks when nothing else has for a while.
    const own = Math.min(junction, backup);
    if (Math.min(next, own) > until) break;
    if (own < next) {
      if (junction <= backup) events.his(junction);
      else fireVentricles(backup, maps.from('escape'), true);
      continue;
    }
    const [{ t, what, more }] = waiting.splice(first, 1);
    events[what](t, ...more);
  }
  return { beats, loose, wires, marks, beat };
}
