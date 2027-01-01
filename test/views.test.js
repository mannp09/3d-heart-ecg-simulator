import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { GROUPS, SOURCES, VIEWS, view } from '../src/content/views.js';
import { depth, flesh, inLeft, outer, RINGS, space, squeeze, UNDER } from '../src/core/chambers.js';
import { LEAFLETS, openness, swing, VALVES } from '../src/core/leaflets.js';
import { onPicture, onPlane, plane } from '../src/core/probe.js';
import { add, dot } from '../src/core/shapes.js';
import { atRest, cross, find, moved } from '../src/core/section.js';
import { near } from './kit.js';

const found = Object.fromEntries(VIEWS.map((v) => [v.id, find(plane(v.probe), v.deep)]));
const spot = (id, name) => found[id].spaces.find((s) => s.name === name);
const wallsOf = (id) => found[id].walls.sort((a, b) => a.x - b.x).map(({ name }) => name);

test('there are the 28 views of the 2013 guideline, each at an angle inside its range', () => {
  assert.equal(VIEWS.length, 28);
  assert.equal(new Set(VIEWS.map(({ id }) => id)).size, 28);
  assert.deepEqual(GROUPS.map(({ id }) => VIEWS.filter((v) => v.group === id).length), [15, 9, 4]);
  for (const { id, probe, range } of VIEWS) assert.ok(probe.angle >= range[0] && probe.angle <= range[1], id);
});

test('every view really cuts through what it says it shows', () => {
  for (const { id, see } of VIEWS) for (const name of see) {
    if (name in VALVES) assert.ok(found[id].valves[name], `${id}: ${VALVES[name].name}`);
    else if (name.endsWith('Papillary Muscle')) assert.ok(found[id].muscles.some((m) => m.name === name), `${id}: ${name}`);
    else assert.ok(spot(id, name), `${id}: ${name}`);
  }
});

test('the probe is outside the heart, never in it', () => {
  for (const { id, probe } of VIEWS) assert.ok(outer(...probe.at) > 2, `${id} ${outer(...probe.at).toFixed(1)}`);
});

test('pictures are the right way round', () => {
  const left = (id, a, b) => assert.ok(spot(id, a).x < spot(id, b).x, `${id}: ${a} is left of ${b}`);
  const above = (id, a, b) => assert.ok(spot(id, a).y < spot(id, b).y, `${id}: ${a} is above ${b}`);
  left('me4c', 'Right Atrium', 'Left Atrium');
  left('me4c', 'Right Ventricle', 'Left Ventricle');
  above('me4c', 'Left Atrium', 'Left Ventricle');
  left('me2c', 'Left Ventricle', 'Left Atrial Appendage');
  left('melax', 'Left Ventricle', 'Ascending Aorta');
  left('meaosax', 'Superior Vena Cava', 'Ascending Aorta');
  left('meaosax', 'Ascending Aorta', 'Main Pulmonary Artery');
  above('meaolax', 'Right Pulmonary Artery', 'Ascending Aorta');
  left('meavsax', 'Right Atrium', 'Ascending Aorta');
  left('mervio', 'Right Atrium', 'Main Pulmonary Artery');
  left('mebicaval', 'Inferior Vena Cava', 'Superior Vena Cava');
  above('mebicaval', 'Left Atrium', 'Right Atrium');
  left('melpv', 'Left Lower Pulmonary Vein', 'Left Upper Pulmonary Vein');
  left('tgmid', 'Right Ventricle', 'Left Ventricle');
  left('tg2c', 'Left Ventricle', 'Left Atrium');
  left('tgrvin', 'Right Ventricle', 'Right Atrium');
  left('deeptg', 'Right Ventricle', 'Left Ventricle');
  left('deeptg', 'Ascending Aorta', 'Left Atrium');
  left('tgrvbasal', 'Right Ventricle', 'Left Ventricle');
  above('archsax', 'Aortic Arch', 'Main Pulmonary Artery');
});

test('the views leave out what they should', () => {
  assert.ok(!found.me4c.valves.AV, 'no aortic valve in the four-chamber view');
  assert.ok(!spot('me2c', 'Right Ventricle') && !spot('me2c', 'Right Atrium'), 'only the left side in the two-chamber view');
  assert.ok(!found.tgapical.muscles.length, 'below the papillary muscles');
});

test('the left ventricle shows the walls the guideline names', () => {
  assert.equal(wallsOf('me4c')[0], 'Inferoseptal');
  assert.ok(wallsOf('me4c').includes('Anterolateral'));
  assert.deepEqual(wallsOf('me2c'), ['Inferior', 'Anterior']);
  assert.deepEqual(wallsOf('melax'), ['Inferolateral', 'Anteroseptal']);
  assert.deepEqual(wallsOf('tg2c').sort(), ['Anterior', 'Inferior']);
  assert.equal(new Set(wallsOf('tgmid')).size, 6);
  for (const id of ['mecom', 'tgmid']) assert.equal(found[id].muscles.length, 2, id);
});

test('the long-axis view crosses the middle of both mitral leaflets, the commissural view the outer ends', () => {
  assert.deepEqual(found.melax.scallops.map(({ name }) => name).sort(), ['A2', 'P2']);
  const names = found.mecom.scallops.sort((a, b) => a.x - b.x).map(({ name }) => name);
  assert.equal(names[0], 'P3');
  assert.equal(names.at(-1), 'P1');
  assert.ok(names.includes('A2'));
});

test('the aortic valve face on has three cusps, with the right one far, the left one right and the last beside the atria', () => {
  const cusps = Object.fromEntries(found.meavsax.valves.AV.map((c) => [c.name, c]));
  assert.deepEqual(Object.keys(cusps).sort(), ['Left', 'Non', 'Right']);
  assert.ok(cusps.Right.y > cusps.Left.y && cusps.Right.y > cusps.Non.y);
  assert.ok(cusps.Left.x > cusps.Non.x);
});

test('valves have believable sizes, sit between the right spaces, and never all open at once', () => {
  const between = { MV: ['Left Atrium', 'Left Ventricle'], TV: ['Right Atrium', 'Right Ventricle'], AV: ['Left Ventricular Outflow', 'Ascending Aorta'], PV: ['Right Ventricular Outflow', 'Main Pulmonary Artery'] };
  for (const [id, { at, way, r }] of Object.entries(RINGS)) {
    assert.ok(r * 2 >= 20 && r * 2 <= 36, id);
    assert.deepEqual([-6, 6].map((d) => space(...add(at, way, d)).name), between[id], id);
  }
  for (let pull = 0; pull <= 1; pull += 0.01) {
    const { MV, AV } = openness(pull);
    assert.ok(Math.min(MV, AV) < 0.01);
  }
  assert.equal(openness(0).MV, 1);
  assert.equal(openness(1).AV, 1);
});

test('shut leaflets close the ring and open ones clear the middle', () => {
  for (const [id, { ring }] of Object.entries(VALVES)) {
    const edges = LEAFLETS.filter((l) => l.valve === id);
    const gap = (open) => Math.min(...edges.flatMap((l) => l.shut.map((_, n) => {
      const d = add(swing(l, open, n), ring.at, -1);
      return Math.hypot(dot(d, ring.u), dot(d, ring.v));
    })));
    assert.ok(gap(0) < ring.r * 0.4 && gap(1) > ring.r * 0.3, `${id} ${gap(0).toFixed(1)} ${gap(1).toFixed(1)}`);
  }
});

test('the picture and the heart agree on where a point is, both ways', () => {
  for (const { probe } of VIEWS) {
    const p = plane(probe);
    for (const a of ['right', 'down', 'facing']) assert.ok(near(Math.hypot(...p[a]), 1, 1e-9));
    assert.ok(near(dot(p.right, p.down), 0, 1e-9));
    const [x, y, off] = onPicture(p, onPlane(p, 12, 60));
    assert.ok(near(x, 12, 1e-9) && near(y, 60, 1e-9) && near(off, 0, 1e-9));
  }
  // At 0 the patient's left is on the right of the screen. At 90 the head is.
  assert.deepEqual(plane({ at: [0, 0, 0] }).right.map(Math.round), [1, 0, 0]);
  assert.deepEqual(plane({ at: [0, 0, 0], angle: 90 }).right.map(Math.round), [0, 1, 0]);
  assert.deepEqual(plane({ at: [0, 0, 0], angle: 180 }).right.map(Math.round), [-1, 0, 0]);
});

test('a full squeeze empties the left ventricle by a normal amount, and hardly moves its tip', () => {
  const at = (p, pull) => add(p, squeeze(...p).V, pull);
  let before = 0, after = 0;
  for (const s of [5, 15, 25, 35, 45, 55, 65]) {
    // Width across at this depth, from the walls the blood touches.
    const middle = inLeft(s);
    const wall = (way) => {
      let d = 0;
      while (space(...add(middle, UNDER, d * way)).d < 0 && d < 40) d += 0.25;
      return add(middle, UNDER, d * way);
    };
    const [a, b] = [wall(-1), wall(1)];
    before += Math.hypot(...add(a, b, -1)) ** 2;
    after += Math.hypot(...add(at(a, 1), at(b, 1), -1)) ** 2;
  }
  const emptied = 1 - (after / before) * 0.88; // and the base comes down by about an eighth
  assert.ok(emptied > 0.5 && emptied < 0.75, `${emptied}`);
  assert.ok(Math.hypot(...squeeze(52, -38, 35).V) < 4);
});

test('a leaflet cut by a plane gives lines that lie on it', () => {
  const p = plane(view('melax').probe);
  const lines = LEAFLETS.flatMap((leaf) => cross(p, leaf, 0));
  assert.ok(lines.length > 10);
  for (const [x, y] of lines) assert.ok(Number.isFinite(x) && Number.isFinite(y));
  assert.ok(depth(...RINGS.MV.at) < 1 && flesh(0, 200, 0) > 0);
});

test('each step that lights something up names a structure of its view, and there is one reading, not two', () => {
  const at = (path) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');
  for (const { id, read, see } of VIEWS) for (const { look, say } of read) {
    assert.ok(look === null || see.includes(look), `${id}: ${look}`);
    assert.ok(say.length > 8 && say.length < 130, `${id}: ${say}`);
  }
  for (const { id, measure, write, watch, how, next, hook, shows } of VIEWS) {
    assert.ok(measure.length && measure.every(({ name, normal, alarm, from }) => name && normal && alarm && from.every((key) => SOURCES[key])), id);
    assert.ok(write.normal && write.finding && watch.length && how.length && next && hook && shows, id);
  }
  for (const file of ['index.html', 'README.md', 'src/view/scan.js', 'src/content/views.js']) assert.ok(!/practicing|\bstudents?\b/i.test(at(file)), file);
});

test('names and pointer ride with the beat, and come back to the same place', () => {
  for (const p of [[20, 0, 20], [-20, 10, 10], [10, -30, 30]]) for (const pull of [[0, 0], [0, 1], [0.4, 0.6]]) {
    assert.ok(Math.hypot(...atRest(moved(p, pull), pull).map((v, i) => v - p[i])) < 0.6);
  }
});
