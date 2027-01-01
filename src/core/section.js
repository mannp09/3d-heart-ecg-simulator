// What a cut goes through. Nothing here knows which view it is: names, walls
// and leaflets are read off the plane.

import { atria, depth, inLeft, MIDDLE, outer, PAPILLARY, space, squeeze, TIP, ventricles, wallName } from './chambers.js';
import { LEAFLETS, scallop, swing } from './leaflets.js';
import { HALF, inFan, onPicture, onPlane } from './probe.js';
import { add } from './shapes.js';

/** Where a leaflet crosses the plane: short lines [x1, y1, x2, y2], with how far along the leaflet each is. */
export function cross(plane, leaf, open, pull) {
  const points = leaf.shut.map((_, n) => onPicture(plane, swing(leaf, open, n, pull)));
  const wet = leaf.wet[open > 0.5 ? 1 : 0];
  const lines = [];
  for (const face of leaf.faces) {
    if (!face.some((n) => wet[n])) continue;
    const ends = [];
    for (let k = 0; k < 3; k++) {
      const [m, n] = [face[k], face[(k + 1) % 3]];
      const [p, q] = [points[m], points[n]];
      if (p[2] < 0 === q[2] < 0) continue;
      const f = p[2] / (p[2] - q[2]);
      ends.push([p[0] + (q[0] - p[0]) * f, p[1] + (q[1] - p[1]) * f, leaf.along[m] + (leaf.along[n] - leaf.along[m]) * f]);
    }
    if (ends.length === 2) lines.push([ends[0][0], ends[0][1], ends[1][0], ends[1][1], (ends[0][2] + ends[1][2]) / 2]);
  }
  return lines;
}

const long = (lines) => lines.reduce((sum, [a, b, c, d]) => sum + Math.hypot(c - a, d - b), 0);

/**
 * How far each cell of a map of names is from the nearest cell with another
 * name. Where two vessels run into each other, each is then named in its own part.
 */
function roominess(map, wide) {
  const far = map.map((name) => (name ? 1e3 : 0));
  const near = [[-1, 1], [-wide, 1], [-wide - 1, Math.SQRT2], [-wide + 1, Math.SQRT2]];
  const pass = (from, to, by) => {
    for (let n = from; n !== to; n += by) if (map[n]) for (const [step, size] of near) {
      const m = n + step * by;
      far[n] = Math.min(far[n], (map[m] === map[n] ? far[m] : 0) + size);
    }
  };
  pass(0, map.length, 1);
  pass(map.length - 1, -1, -1);
  return far;
}

/** Every space, valve and wall in the picture: { name, area, x, y }, with x and y at a good place for a label. */
export function find(plane, deep, step = 2) {
  const n = Math.ceil(deep / step), side = Math.ceil((deep * Math.sin((HALF * Math.PI) / 180)) / step);
  const spaces = new Map();
  const wide = side * 2 + 3, map = new Array(wide * (n + 3)).fill(null);
  const cell = (i, j) => i + side + 1 + wide * (j + 1);
  for (let j = 0; j <= n; j++) for (let i = -side; i <= side; i++) {
    if (!inFan(i * step, j * step, deep)) continue;
    const { name, room } = space(...onPlane(plane, i * step, j * step));
    if (room < 0) map[cell(i, j)] = name;
  }
  const inside = roominess(map, wide);
  for (let j = 0; j <= n; j++) for (let i = -side; i <= side; i++) {
    const at = cell(i, j), name = map[at];
    if (!name) continue;
    const [x, y] = [i * step, j * step];
    const had = spaces.get(name) ?? { name, area: 0, x, y, room: -99 };
    had.area += step * step;
    let room = inside[at] * step;
    if (name.endsWith('Ventricle')) room -= Math.max(Math.abs(depth(...onPlane(plane, x, y)) - 34) - 4, 0) * 0.5; // a ventricle is named clear of its valve
    room -= Math.abs(x) * 0.02; // of equal spots, the one nearest the middle
    if (room > had.room) Object.assign(had, { x, y, room });
    spaces.set(name, had);
  }
  const valves = {}, scallops = [];
  for (const leaf of LEAFLETS) {
    // Shut or open, whichever the plane catches more of.
    const [shut, open] = [0, 1].map((k) => cross(plane, leaf, k).filter(([x, y]) => inFan(x, y, deep)));
    const lines = long(shut) >= 3 ? shut : open;
    if (long(lines) < 3) continue;
    (valves[leaf.valve] ??= []).push({ name: leaf.name, length: long(lines), x: lines.reduce((s, l) => s + l[0], 0) / lines.length, y: lines.reduce((s, l) => s + l[1], 0) / lines.length });
    if (leaf.valve === 'MV') for (const part of new Set(lines.map((l) => scallop(leaf, l[4])))) {
      const mine = lines.filter((l) => scallop(leaf, l[4]) === part);
      if (long(mine) >= 3) scallops.push({ name: part, x: mine.reduce((s, l) => s + l[0], 0) / mine.length, y: mine.reduce((s, l) => s + l[1], 0) / mine.length });
    }
  }
  return { spaces: [...spaces.values()].filter(({ area }) => area >= 24), valves, scallops, walls: walls(plane, deep), muscles: muscles(plane, deep) };
}

/** The left ventricle's walls at the two sides of a long cut, halfway down. Empty when the cut is across it. */
function walls(plane, deep) {
  const found = [];
  const seen = new Set();
  for (let j = 4; j < deep; j += 3) for (let i = -deep; i <= deep; i += 3) {
    if (!inFan(i, j, deep)) continue;
    const p = onPlane(plane, i, j);
    const s = depth(...p);
    if (s < 22 || s > 50) continue;
    const at = space(...p);
    const off = Math.hypot(...add(p, add(MIDDLE, TIP, s), -1));
    if (at.d < 1 || off < 19 || off > 32 || ventricles(...p) > -2) continue;
    const name = wallName(p);
    if (seen.has(name)) {
      const w = found.find((f) => f.name === name);
      w.n++; w.x += i; w.y += j;
    } else {
      seen.add(name);
      found.push({ name, n: 1, x: i, y: j });
    }
  }
  const named = found.filter(({ n }) => n >= 5).map(({ name, n, x, y }) => ({ name, n, x: x / n, y: y / n }));
  // Where the cut runs along the border of two walls, the one it mostly follows gives the name.
  return named.filter((w) => !named.some((o) => o.n > w.n && Math.hypot(o.x - w.x, o.y - w.y) < 18));
}

function muscles(plane, deep) {
  return PAPILLARY.flatMap(({ name, line }) => {
    let best = null;
    for (let k = 0; k <= 20; k++) {
      const f = (k / 20) * (line.length - 1), a = Math.min(Math.floor(f), line.length - 2);
      const p = line[a].map((v, i) => v + (line[a + 1][i] - v) * (f - a));
      const [x, y, off] = onPicture(plane, p);
      if (Math.abs(off) < p[3] * 0.7 && inFan(x, y, deep) && (!best || Math.abs(off) < best.off)) best = { name, x, y, off: Math.abs(off) };
    }
    return best ? [best] : [];
  });
}

/** The resting point that the beat has moved to p. The names all belong to the heart at rest. */
export function atRest(p, pull = [0, 0]) {
  let q = p;
  for (let k = 0; k < 6; k++) {
    const { V, A } = squeeze(...q);
    q = p.map((v, i) => v - V[i] * pull[1] - A[i] * pull[0]);
  }
  return q;
}
/** And where a resting point has gone. */
export function moved(p, pull = [0, 0]) {
  const { V, A } = squeeze(...p);
  return p.map((v, i) => v + V[i] * pull[1] + A[i] * pull[0]);
}

/** What is at one point of the heart, in words. */
export function nameAt(p) {
  const { name, d } = space(...p);
  if (d < 0) return name;
  if (outer(...p) > 0.5) return 'Outside The Heart';
  const muscle = PAPILLARY.find(({ line }) => line.some((q) => Math.hypot(...add(p, q, -1)) < q[3]));
  if (muscle) return muscle.name;
  if (ventricles(...p) < 0) {
    const s = depth(...p);
    const off = Math.hypot(...add(p, inLeft(s), -1));
    if (s > 4 && off < 33 * Math.sqrt(Math.max(1 - (s / 88) ** 2, 0)) + 1) return s > 72 ? 'Tip Of The Left Ventricle' : `${wallName(p)} Wall Of The Left Ventricle`;
    return 'Wall Of The Right Ventricle';
  }
  return atria(...p) < 0 ? 'Wall Of The Atria' : 'Vessel Wall';
}
