// The address holds what you set up, so a link opens the same heart. Anything
// that does not make sense is ignored.

import { CHEST, wrap } from './leads.js';
import { PARTS, RATE, STATES } from './rhythm.js';

const whole = (text, lo, hi) => (/^-?\d{1,4}$/.test(text ?? '') && Number(text) >= lo && Number(text) <= hi ? Number(text) : null);

export function write({ base, settings, lead, open, echo }) {
  const bits = [`rhythm=${base.id}`];
  if (settings.rate !== base.rate) bits.push(`rate=${settings.rate}`);
  for (const part of PARTS) if (settings.parts[part] !== base.parts[part]) bits.push(`${part}=${settings.parts[part]}`);
  if (lead !== 60) bits.push(`lead=${lead}`);
  if (open) bits.push('view=open');
  if (echo) bits.push(`echo=${echo}`);
  return `#${bits.join('&')}`;
}

/** Returns { base, settings, lead, open, echo }, or null when there is no rhythm in it. */
export function read(hash, rhythms, setup) {
  const given = new URLSearchParams(String(hash).slice(0, 300).replace(/^#/, ''));
  const base = rhythms.find((r) => r.id === given.get('rhythm'));
  if (!base) return null;
  const settings = setup(base);
  const parts = { ...settings.parts };
  for (const part of PARTS) if (STATES.includes(given.get(part))) parts[part] = given.get(part);
  const angle = whole(given.get('lead'), -180, 180);
  return {
    base,
    settings: { ...settings, parts, rate: whole(given.get('rate'), RATE.min, RATE.max) ?? base.rate },
    lead: CHEST.some(({ id }) => id === given.get('lead')) ? given.get('lead') : angle === null ? null : wrap(angle),
    open: given.get('view') === 'open',
    echo: /^[a-z0-9]{2,12}$/.test(given.get('echo') ?? '') ? given.get('echo') : null, // the page checks that there is such a view
  };
}
