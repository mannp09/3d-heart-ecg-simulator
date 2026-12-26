// What the page is showing: one rhythm, one lead, one moment. It has no clock
// of its own; the page tells it how much time has passed.

import { HEALTHY, RATE } from './rhythm.js';
import { isChest, wrap } from './leads.js';
import { beatSpans } from './moment.js';
import { nameOf } from './naming.js';
import { makeStrip } from './strip.js';

export class Session {
  constructor(maps, base, setup) {
    Object.assign(this, { maps, setup, lead: 60, t: 0, playing: false, speed: 1, listeners: [] });
    this.start(base);
  }

  /** what is 'strip', 'lead' or 'time'. */
  onChange(listener) {
    this.listeners.push(listener);
  }

  tell(what) {
    for (const listener of this.listeners) listener(what);
  }

  /** Begin a listed rhythm, with changes if there are any. */
  start(base, settings = this.setup(base)) {
    this.base = base;
    this.t = 0;
    this.apply(settings);
  }

  change(settings) {
    this.apply({ ...this.settings, ...settings });
  }

  setRate(rate) {
    this.change({ rate: Math.min(Math.max(Math.round(rate), RATE.min), RATE.max) });
  }

  setPart(part, state) {
    this.change({ parts: { ...HEALTHY, ...this.settings.parts, [part]: state } });
  }

  /** Rebuild the strip, and stay at the same point of the beat. */
  apply(settings) {
    const share = this.strip ? this.within() : 0;
    this.settings = settings;
    this.strip = makeStrip(settings, this.maps);
    this.spans = beatSpans(this.strip);
    this.name = nameOf(settings, this.strip);
    const { from, to } = this.spans[0];
    this.t = share ? from + share * (to - from) : 0;
    this.tell('strip');
  }

  /** An angle for a limb lead, or the name of a chest lead. */
  setLead(lead) {
    this.lead = isChest(lead) ? lead : Math.round(wrap(lead));
    this.tell('lead');
  }

  /** Turn to the lead a rhythm is read in, and back again for one that needs no special lead. */
  suit(lead) {
    if (lead === undefined && this.lead !== this.suited) return;
    this.setLead(lead ?? 60);
    this.suited = lead === undefined ? undefined : this.lead;
  }

  seek(t) {
    this.t = Math.min(Math.max(t, 0), this.strip.length - 1);
    this.tell('time');
  }

  /** Move on by some real milliseconds. */
  advance(ms) {
    this.t = (this.t + ms * this.speed) % this.strip.length;
    this.tell('time');
  }

  /** The beat being shown. */
  span() {
    return this.spans.filter(({ from }) => from <= this.t).at(-1) ?? { from: 0, to: this.spans[0].from || this.spans[0].to };
  }

  /** How far into the beat, from 0 to 1. */
  within() {
    const { from, to } = this.span();
    return (this.t - from) / (to - from);
  }
}
