// The six limb leads side by side, all reading the same beat.

import { LEADS, trace } from '../core/leads.js';
import { DT } from '../core/strip.js';
import { $, make, paper } from './dom.js';
import { curve, grid, INK } from './trace.js';

export class Six {
  constructor(session) {
    this.session = session;
    this.tiles = LEADS.map(({ id, angle }) => {
      const button = make('button');
      button.type = 'button';
      const head = make('span');
      head.append(make('b', '', `Lead ${id}`), make('em', '', `${angle}°`));
      const canvas = make('canvas');
      button.append(head, canvas);
      button.addEventListener('click', () => session.setLead(angle));
      $('six').append(button);
      return { button, canvas, angle };
    });
  }

  lead() {
    for (const { button, angle } of this.tiles) button.setAttribute('aria-pressed', String(angle === this.session.lead));
  }

  draw() {
    const { strip, t } = this.session;
    const span = Math.min(1700, strip.length);
    const from = Math.min(Math.floor(t / span) * span, strip.length - span);
    const now = Math.min(Math.round(t / DT), strip.samples - 1);
    const values = this.tiles.map(({ angle }) => trace(strip.arrow, angle));
    // One scale for all six, so their sizes can be compared.
    let most = 0.8;
    for (const row of values) for (const v of row) most = Math.max(most, Math.abs(v));
    this.tiles.forEach(({ canvas }, k) => {
      const { c, w, h } = paper(canvas);
      const at = { from, perMs: w / span, zero: h * 0.5, perMv: (h * 0.46) / most };
      grid(c, w, 0, h, at);
      c.lineWidth = 1.8;
      c.lineJoin = 'round';
      c.strokeStyle = 'rgb(255 255 255 / 0.28)';
      curve(c, values[k], { ...at, to: from + span });
      c.strokeStyle = INK;
      curve(c, values[k], { ...at, to: t });
      c.fillStyle = '#2997ff';
      c.beginPath();
      c.arc((t - from) * at.perMs, at.zero - values[k][now] * at.perMv, 4, 0, 7);
      c.fill();
    });
    const mv = (v) => `${v <= -0.005 ? '−' : ''}${Math.abs(v).toFixed(2)}`;
    const [I, II, III] = [0, 1, 2].map((k) => values[k][now]);
    $('sum').replaceChildren(`I ${mv(I)} + III ${mv(III)} = II ${mv(II)} mV. `, make('span', '', 'Always, at every instant. This is Einthoven\u2019s law.'));
  }
}
