import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { test } from 'node:test';
import { CHALLENGES } from '../src/content/challenges.js';
import { OTHER, PART_WORDS } from '../src/content/parts.js';
import { RHYTHMS, rhythm, setup } from '../src/content/rhythms.js';
import { evidence } from '../src/core/evidence.js';
import { read, write } from '../src/core/link.js';
import { beatsOf, wavesP } from '../src/core/measure.js';
import { beatSpans, moment } from '../src/core/moment.js';
import { nameOf } from '../src/core/naming.js';
import { ask, RANGE } from '../src/core/quiz.js';
import { seeded } from '../src/core/random.js';
import { PARTS, STATES } from '../src/core/rhythm.js';
import { Session } from '../src/core/session.js';
import { makeStrip } from '../src/core/strip.js';
import { maps, near, stripOf } from './kit.js';

const IDS = RHYTHMS.map(({ id }) => id);
const start = () => new Session(maps, rhythm('normal'), setup);

test('a link brings back exactly what was set up', () => {
  for (const base of RHYTHMS) {
    const settings = { ...setup(base), rate: 91, parts: { ...base.parts, his: 'slow' } };
    const link = read(write({ base, settings, lead: -30, open: true }), RHYTHMS, setup);
    assert.equal(link.base.id, base.id);
    assert.deepEqual(link.settings, settings);
    assert.equal(link.lead, -30);
    assert.equal(link.open, true);
    assert.equal(read(write({ base, settings, lead: 'V4', open: false }), RHYTHMS, setup).lead, 'V4');
    assert.equal(read(write({ base, settings, lead: 60, open: false, echo: 'melax' }), RHYTHMS, setup).echo, 'melax');
  }
  assert.equal(read('#rhythm=normal&lead=V7', RHYTHMS, setup).lead, null);
});

test('a broken link is ignored, piece by piece', () => {
  for (const bad of ['', '#', '#rhythm=', '#rhythm=__proto__', '#rhythm=%00', '#rate=70', `#${'x'.repeat(9000)}`]) assert.equal(read(bad, RHYTHMS, setup), null);
  const link = read('#rhythm=first&rate=9999&av=gone&sa=<b>&lead=1e9&view=inside&echo=<svg>', RHYTHMS, setup);
  assert.deepEqual(link.settings, setup(rhythm('first')));
  assert.equal(link.lead, null);
  assert.equal(link.open, false);
  assert.equal(link.echo, null);
});

test('quiz: four different answers, the right one among them, and the strip really is that rhythm', () => {
  const random = seeded(4);
  let recent = [];
  for (let k = 0; k < 60; k++) {
    const { answer, rate, options } = ask(IDS, recent, random);
    assert.equal(new Set(options).size, 4);
    assert.ok(options.includes(answer) && options.every((id) => IDS.includes(id)));
    assert.ok(!recent.includes(answer));
    recent = [answer, ...recent].slice(0, 6);
    assert.ok(rate >= RANGE[answer][0] && rate <= RANGE[answer][1]);
  }
  for (const id of IDS) for (const rate of RANGE[id]) {
    const settings = { ...setup(rhythm(id)), rate };
    assert.equal(nameOf(settings, makeStrip(settings, maps)), id, `${id} at ${rate}`);
  }
});

test('evidence points at real waves and states real numbers', () => {
  for (const id of IDS) {
    const strip = stripOf(id);
    const marks = evidence(id, strip);
    assert.ok(marks.length > 0, id);
    for (const { from, to, label } of marks) {
      assert.ok(from >= 0 && to <= strip.length + 1 && to > from, id);
      if (label.endsWith(' ms')) assert.ok(near(parseInt(label, 10), to - from, 1), `${id} ${label}`);
    }
  }
  const strip = stripOf('wenckebach');
  const lonely = evidence('wenckebach', strip).filter(({ label }) => label === 'No QRS');
  assert.ok(lonely.length > 0);
  for (const { from } of lonely) {
    assert.equal(wavesP(strip).find((p) => p.t === from).through, false);
    assert.ok(beatsOf(strip).every((b) => b.from !== from));
  }
});

test('the lead follows a rhythm that is read in the chest leads, and comes back after', () => {
  const session = start();
  session.suit('V1');
  assert.equal(session.lead, 'V1');
  session.suit(undefined);
  assert.equal(session.lead, 60);
  session.setLead('V3');
  session.suit(undefined);
  assert.equal(session.lead, 'V3');
});

test('one beat goes through its moments in order', () => {
  const strip = stripOf('normal');
  const { from, to } = beatSpans(strip)[1];
  const seen = [];
  for (let t = from; t < to; t += 2) if (seen.at(-1) !== moment(strip, t)) seen.push(moment(strip, t));
  assert.deepEqual(seen, ['Rest', 'P Wave: Atria Fire', 'AV Node Holds The Wave', 'Down The Bundles', 'QRS: Ventricles Fire', 'Ventricles Squeeze', 'T Wave: Ventricles Recover', 'Rest']);
});

test('beats cover the strip without gaps', () => {
  for (const id of IDS) {
    const strip = stripOf(id);
    const spans = beatSpans(strip);
    spans.slice(1).forEach((s, k) => assert.equal(s.from, spans[k].to));
    assert.equal(spans.at(-1).to, strip.length);
  }
});

test('changing the rate keeps your place in the beat', () => {
  const session = start();
  session.seek(300);
  const before = session.within();
  session.setRate(120);
  assert.ok(near(session.within(), before, 0.01));
  session.setRate(9999);
  assert.equal(session.settings.rate, 170);
});

test('time runs, wraps and can be set', () => {
  const session = start();
  session.speed = 0.5;
  session.advance(100);
  assert.equal(session.t, 50);
  session.seek(1e9);
  session.advance(100);
  assert.ok(session.t < 60);
  session.seek(-5);
  assert.equal(session.t, 0);
  assert.ok(session.within() >= 0 && session.within() < 1);
});

test('every challenge starts unmet and can be met', () => {
  const solve = {
    wait: (s) => {
      const node = s.strip.wires.find((w) => w.part === 'av' && w.t > 0);
      s.seek(node.end - 6);
    },
    flip: (s) => s.setLead(-120),
    stretch: (s) => s.setPart('av', 'slow'),
    drop: (s) => {
      s.setPart('av', 'slow');
      s.setRate(95);
    },
    wide: (s) => s.setPart('left', 'blocked'),
    backup: (s) => s.setPart('sa', 'blocked'),
  };
  for (const { id, done } of CHALLENGES) {
    const session = start();
    assert.ok(!done(session), `${id} starts met`);
    solve[id](session);
    assert.ok(done(session), id);
  }
});

test('every part has words for every state, and every name has words', () => {
  for (const part of PARTS) for (const key of ['name', 'full', 'job', ...STATES.slice(1)]) assert.ok(PART_WORDS[part][key], `${part} ${key}`);
  const session = start();
  for (const part of PARTS) for (const state of STATES) {
    session.start(rhythm('normal'));
    session.setPart(part, state);
    assert.ok(rhythm(session.name) ?? OTHER[session.name], session.name);
  }
});

test('the page asks for nothing from outside, and has no inline code or styles', () => {
  const root = new URL('../', import.meta.url);
  const html = readFileSync(new URL('index.html', root), 'utf8');
  assert.match(html, /default-src 'none'/);
  assert.ok(!/ style=| on[a-z]+=|<style|<script(?! type="module" src="src)/.test(html));
  for (const [, url] of html.matchAll(/(?:src|href)="(https?:[^"]+)"/g)) assert.match(url, /^https:\/\/(github\.com\/mannp09|mannp\.com|doi\.org\/10\.)/);
  const files = ['core', 'view', 'content'].flatMap((dir) => readdirSync(new URL(`src/${dir}/`, root)).map((name) => `src/${dir}/${name}`));
  for (const file of files) {
    const text = readFileSync(new URL(file, root), 'utf8');
    assert.ok(!/innerHTML|\beval\(|fetch\(|localStorage/.test(text), file);
    if (file.startsWith('src/core/')) assert.ok(!/Math\.random|Date\.|performance\.|document\.|window\.\w/.test(text), file);
  }
});
