// The conduction system as lines you can see. The branching net at the end is
// not decoration: it is the shortest way from the bundles to the muscle, taken
// from the same map that times the wave.

import { atria, leftCavity, rightCavity } from './anatomy.js';
import { PLACES, SPEED } from './conduction.js';
import { curve, settle } from './shapes.js';

export const WIRES = ['tracts', 'av', 'his', 'left', 'right', 'net'];

const inAtria = (points) => points.map((p) => settle(atria, p, -1.8));
/** Lies on the wall of a cavity, just inside the muscle. */
const onWall = (cavity, points) => points.map((p) => settle(cavity, p, 0.8));

const lengthOf = (path) => {
  let sum = 0;
  return path.map((p, i) => (sum += i ? Math.hypot(p[0] - path[i - 1][0], p[1] - path[i - 1][1], p[2] - path[i - 1][2]) : 0));
};

/** Ends of the net, spread about evenly over the fast inner layer. */
function tips(tissue, apart) {
  const found = [];
  for (let n = 0; n < tissue.count; n += 1) {
    if (!tissue.fast[n]) continue;
    const p = [0, 1, 2].map((k) => tissue.position[n * 3 + k]);
    if (found.every(({ p: q }) => Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]) > apart)) found.push({ n, p });
  }
  return found.map(({ n }) => n);
}

/** Walk back from each tip to where the wave came from. */
function net(tissue, { time }) {
  const parent = (n) => {
    let best = -1;
    for (let e = tissue.start[n]; e < tissue.start[n + 1]; e++) {
      const m = tissue.next[e];
      if (tissue.fast[m] === tissue.fast[n] && Math.abs(time[m] + tissue.length[e] / SPEED.purkinje - time[n]) < 0.02) best = m;
    }
    return best;
  };
  const used = new Set();
  const paths = [];
  for (const tip of tips(tissue, 11)) {
    const path = [tip];
    let n = tip;
    while (!used.has(n)) {
      used.add(n);
      n = parent(n);
      if (n < 0) break;
      path.push(n);
    }
    if (path.length > 2) paths.push(path.reverse());
  }
  return paths.map((path) => {
    let line = path.map((n) => [0, 1, 2].map((k) => tissue.position[n * 3 + k]));
    // The cubes make stairs; real fibers do not.
    for (let pass = 0; pass < 3; pass++) {
      line = line.map((p, i) => (i && i < line.length - 1 ? p.map((v, k) => (line[i - 1][k] + 2 * v + line[i + 1][k]) / 4) : p));
    }
    return line;
  });
}

/** Every wire as { part, path, delay }: delay runs 0 to 1 along the path. */
export function wiring(maps) {
  const { sa, av, his } = PLACES;
  const node = [0, 1, 2].map((k) => maps.tissue.position[maps.av * 3 + k]);
  const [septal, front, back] = PLACES.leftExits.map(([p]) => p);
  const papillary = PLACES.rightExits[0][0];
  const lines = [
    ['tracts', inAtria([sa, [-22, 38, 12], [-14, 22, 10], node])],
    ['tracts', inAtria([sa, [-30, 36, -14], [-20, 20, -16], node])],
    ['tracts', inAtria([sa, [-45, 26, 12], [-36, 4, 10], node])],
    ['tracts', inAtria([sa, [-18, 38, -10], [2, 40, -26], [24, 38, -26], [38, 32, -8]])],
    ['av', [node, av, his]],
    ['his', [his, [0, 1, 2].map((k) => his[k] + (septal[k] - his[k]) * 0.6)]],
    ['left', onWall(leftCavity, [his, septal])],
    ['left', onWall(leftCavity, [his, [4, 10, -4], front])],
    ['left', onWall(leftCavity, [septal, [0, 0, -16], back])],
    ['right', onWall(rightCavity, [his, [-6, -8, 8], [4, -22, 18], papillary])],
  ].map(([part, line]) => ({ part, path: curve(line, 8) }));
  for (const path of net(maps.tissue, maps.bundles(0, 0))) lines.push({ part: 'net', path });
  return lines.map(({ part, path }) => {
    const far = lengthOf(path);
    return { part, path, delay: far.map((d) => d / (far.at(-1) || 1)) };
  });
}
