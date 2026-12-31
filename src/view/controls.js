// The buttons, sliders and words around the heart.

import { OTHER, PART_WORDS } from '../content/parts.js';
import { rhythm, RHYTHMS } from '../content/rhythms.js';
import { CHEST, isChest, leadName, LEADS } from '../core/leads.js';
import { summary } from '../core/measure.js';
import { moment } from '../core/moment.js';
import { PARTS } from '../core/rhythm.js';
import { $, choices, fill, make } from './dom.js';

const SPEEDS = [{ id: 1, name: 'Real Time' }, { id: 0.25, name: '1/4' }, { id: 0.05, name: '1/20' }];

const PANELS = [{ id: 'about', name: 'About' }, { id: 'leads', name: 'Leads' }, { id: 'wiring', name: 'Wiring' }, { id: 'pace', name: 'Speed' }];

const number = (id, value, unit) => {
  const box = $(id);
  if (value === null) {
    box.textContent = 'None';
    return;
  }
  box.replaceChildren(String(value), ' ', make('small', '', unit));
};

export class Controls {
  constructor(session, { onPart }) {
    Object.assign(this, { session, onPart, part: null });
    this.pressRhythm = choices($('rhythms'), RHYTHMS.map(({ id, name, tab, full }) => ({ id, name: tab ?? name, label: full })), (id) => {
      this.choose(null);
      this.spread(false);
      session.start(rhythm(id));
      session.suit(rhythm(id).lead);
    });
    $('all-rhythms').addEventListener('click', () => this.spread($('all-rhythms').getAttribute('aria-expanded') !== 'true'));
    this.pressLead = choices($('lead'), [...LEADS, ...CHEST].map(({ id }) => ({ id, name: id, label: `Lead ${id}` })), (id) => session.setLead(LEADS.find((lead) => lead.id === id)?.angle ?? id));
    this.pressPanel = choices($('panels'), PANELS, (id) => {
      if (id === 'wiring') this.choose(this.part ?? 'av');
      else {
        if (id === 'about') this.choose(null);
        this.panel(id);
      }
    });
    this.pressPart = choices($('parts'), [{ id: null, name: 'Rhythm' }, ...PARTS.map((id) => ({ id, name: PART_WORDS[id].name }))], (id) => this.choose(id));
    this.pressSpeed = choices($('speed'), SPEEDS.map((s) => ({ ...s, label: s.id === 1 ? 'Real time' : `${s.name} speed` })), (id) => {
      session.speed = id;
      this.pressSpeed(id);
    });
    this.pressSpeed(session.speed);

    for (const button of $('states').children) button.addEventListener('click', () => {
      const before = session.name;
      session.setPart(this.part, button.dataset.state);
      if (session.name !== before && (session.lead === 60 || session.lead === session.suited)) session.suit(rhythm(session.name)?.lead);
    });
    $('rate').addEventListener('input', () => session.setRate($('rate').valueAsNumber));
    $('play').addEventListener('click', () => this.play(!session.playing));
    $('scrub').addEventListener('input', () => {
      const share = $('scrub').value / 1000; // read it first: pausing repaints the slider
      this.play(false);
      const { from, to } = session.span();
      session.seek(from + share * (to - from - 1));
    });
    this.choose(null);
    this.panel('about');
  }

  /** On a small screen one set of controls shows at a time. On a large one they all do. */
  panel(id) {
    $('bench').dataset.panel = id;
    this.pressPanel(id);
  }

  /** Lay every rhythm out at once, or go back to one row. */
  spread(open) {
    $('rhythm-bar').classList.toggle('open', open);
    $('all-rhythms').setAttribute('aria-expanded', String(open));
    $('all-rhythms').firstChild.textContent = open ? 'Close' : 'All';
  }

  play(on) {
    this.session.playing = on;
    for (const id of ['play', 'scan-play']) {
      $(id).classList.toggle('playing', on);
      $(id).setAttribute('aria-label', on ? 'Pause' : 'Play');
    }
    this.session.tell('time');
  }

  /** Show one part of the wiring, or the rhythm as a whole. */
  choose(part) {
    this.part = part;
    this.pressPart(part);
    this.words();
    if (part) this.panel('wiring');
    else if ($('bench').dataset.panel === 'wiring') this.panel('about');
    this.onPart(part);
  }

  words() {
    const { session, part } = this;
    $('part-state').hidden = !part;
    if (!part) {
      const { cause, see } = rhythm(session.name) ?? OTHER[session.name];
      $('words-main').textContent = cause;
      $('words-more').textContent = see;
      return;
    }
    const state = session.settings.parts[part];
    $('words-main').textContent = PART_WORDS[part].job;
    $('words-more').textContent = state === 'normal' ? 'Working normally. Slow it down or block it, and watch the trace.' : PART_WORDS[part][state];
    for (const button of $('states').children) button.setAttribute('aria-pressed', String(button.dataset.state === state));
  }

  /** After the rhythm changed. */
  strip() {
    const { session } = this;
    const { settings, strip, name } = session;
    this.pressRhythm(name);
    this.reveal(name);
    const listed = rhythm(name);
    $('rhythm-name').textContent = (listed ?? OTHER[name]).full;
    const { rate, pr, qrs, qt, prVaries, uneven } = summary(strip);
    number('read-rate', rate === null ? null : `${uneven && settings.fibrillation ? '~' : ''}${rate}`, 'bpm');
    if (prVaries) $('read-pr').textContent = 'Varies';
    else number('read-pr', pr && Math.round(pr), 'ms');
    number('read-qrs', qrs && Math.round(qrs), 'ms');
    number('read-qt', qt && Math.round(qt), 'ms');
    $('rate').value = settings.rate;
    $('rate').setAttribute('aria-valuetext', `${settings.rate} beats a minute`);
    // In atrial fibrillation nothing listens to the sinus node.
    $('rate').disabled = settings.fibrillation === 'atria' || settings.parts.sa === 'blocked';
    // When something below has its own rate, the slider only moves the sinus node.
    $('rate-name').textContent = settings.extra?.kind === 'circuit' || settings.fibrillation || ['complete', 'completeLow', 'backup'].includes(name) ? 'Sinus Rate' : 'Heart Rate';
    $('rate-out').textContent = $('rate').disabled ? 'Not In Charge' : settings.parts.sa === 'slow' ? `${settings.rate}, Halved` : settings.rate;
    fill($('rate'));
    [...$('parts').children].slice(1).forEach((button, k) => {
      const state = settings.parts[PARTS[k]];
      button.dataset.state = state;
      button.setAttribute('aria-label', `${PART_WORDS[PARTS[k]].name}, ${state}`);
    });
    this.words();
  }

  /** Bring the current rhythm's tab into view, without moving the page. */
  reveal(name) {
    if (name === this.revealed) return;
    this.revealed = name;
    const tab = $('rhythms').querySelector('[aria-pressed="true"]');
    const box = $('rhythms').parentElement;
    if (tab) box.scrollTo({ left: tab.offsetLeft - box.offsetLeft - (box.clientWidth - tab.offsetWidth) / 2, behavior: 'smooth' });
  }

  lead() {
    const { lead } = this.session;
    const name = leadName(lead), chest = CHEST.findIndex(({ id }) => id === lead);
    this.pressLead(name);
    const handle = $('lead-handle');
    handle.setAttribute('aria-label', isChest(lead) ? 'Chest lead, from V1 to V6' : 'Lead direction around the heart, in degrees');
    handle.setAttribute('aria-valuemin', isChest(lead) ? 1 : -180);
    handle.setAttribute('aria-valuemax', isChest(lead) ? 6 : 180);
    handle.setAttribute('aria-valuenow', isChest(lead) ? chest + 1 : lead);
    handle.setAttribute('aria-valuetext', isChest(lead) ? `Lead ${lead}, ${CHEST[chest].where}` : name.endsWith('°') ? `${lead} degrees` : `Lead ${name}, ${lead} degrees`);
    $('lead-says').textContent = isChest(lead) ? `${lead} looks from the chest. ${CHEST[chest].where}.` : `${name.endsWith('°') ? 'This lead' : name} looks from the limbs, at ${lead}\u00b0.`;
  }

  time() {
    const { session } = this;
    $('scrub').value = Math.round(session.within() * 1000);
    fill($('scrub'));
    const says = moment(session.strip, session.t);
    if ($('now').textContent !== says) $('now').textContent = says;
    $('scrub').setAttribute('aria-valuetext', says);
    $('trace').setAttribute('aria-valuenow', $('scrub').value);
    $('trace').setAttribute('aria-valuetext', says);
  }
}
