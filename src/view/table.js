// The healthy heart's numbers beside the published ones.

import { RANGES, SOURCES } from '../content/ranges.js';
import { summary, wavesP } from '../core/measure.js';
import { $, make } from './dom.js';

export function fillTable(strip) {
  const measured = { ...summary(strip), p: wavesP(strip)[1].width };
  const head = make('tr');
  head.append(...['Measure', 'This Heart', 'Published', 'What It Is'].map((text) => make('th', '', text)));
  const rows = RANGES.map(({ id, name, unit, range, means }) => {
    const row = make('tr');
    const value = Math.round(measured[id]);
    row.append(make('td', '', name), make('td', '', `${value}${unit === 'ms' ? ' ms' : unit}`), make('td', '', range), make('td', 'quiet', means));
    return row;
  });
  $('table').append(head, ...rows);

  const links = SOURCES.flatMap(({ name, url }, k) => {
    const link = make('a', '', name);
    link.href = url;
    return [k ? '; ' : 'Sources: ', link];
  });
  $('sources').append(...links, '.');
}
