// One heart shared by the tests, since building it takes a moment.

import { rhythm, setup } from '../src/content/rhythms.js';
import { Maps } from '../src/core/conduction.js';
import { makeStrip } from '../src/core/strip.js';
import { buildTissue } from '../src/core/tissue.js';

export const tissue = buildTissue();
export const maps = new Maps(tissue);

const kept = new Map();
export function stripOf(id) {
  if (!kept.has(id)) kept.set(id, makeStrip(setup(rhythm(id)), maps));
  return kept.get(id);
}

export const near = (a, b, within) => Math.abs(a - b) <= within;
