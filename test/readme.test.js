import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { test } from 'node:test';
import { SPEED } from '../src/core/conduction.js';
import { summary, wavesP } from '../src/core/measure.js';
import { stripOf } from './kit.js';

const root = new URL('../', import.meta.url);
const readme = readFileSync(new URL('README.md', root), 'utf8');

test('the numbers in the README are the ones the model gives', () => {
  const strip = stripOf('normal');
  const { pr, qrs, qtc, axis } = summary(strip);
  const says = (text) => assert.ok(readme.includes(text), text);
  says(`| P wave | ${Math.round(wavesP(strip)[1].width)} ms |`);
  says(`| PR interval | ${Math.round(pr)} ms |`);
  says(`| QRS | ${Math.round(qrs)} ms |`);
  says(`| QT, corrected | ${Math.round(qtc)} ms |`);
  says(`| QRS axis | ${axis}° |`);
  says(`${Math.round(summary(stripOf('left')).qrs)} and ${Math.round(summary(stripOf('right')).qrs)} ms`);
  says(`${SPEED.atria} m/s in the atria, ${SPEED.muscle} m/s in ventricular muscle, ${SPEED.purkinje} m/s along`);
});

test('every file the README links to exists', () => {
  for (const [, path] of readme.matchAll(/\]\((?!https?:)([^)]+)\)/g)) {
    assert.ok(existsSync(new URL(path, root)), path);
  }
});
