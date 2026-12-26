// The buttons, sliders and words around the heart.

import { OTHER, PART_WORDS } from '../content/parts.js';
import { rhythm, RHYTHMS } from '../content/rhythms.js';
import { LEADS, nearLead } from '../core/leads.js';
import { summary } from '../core/measure.js';
import { moment } from '../core/moment.js';
import { PARTS } from '../core/rhythm.js';
import { $, choices, fill, make } from './dom.js';

const SPEEDS = [{ id: 1, name: 'Real Time' }, { id: 0.25, name: '1/4' }, { id: 0.05, name: '1/20' }];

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
      session.start(rhythm(id));
    });
    this.pressLead = choices($('lead'), LEADS.map(({ id }) => ({ id, name: id, label: `Lead ${id}` })), (id) => session.setLead(LEADS.find((lead) => lead.id === id).angle));
    this.pressPart = choices($('parts'), [{ id: null, name: 'Rhythm' }, ...PARTS.map((id) => ({ id, name: PART_WORDS[id].name }))], (id) => this.choose(id));
    this.pressSpeed = choices($('speed'), SPEEDS.map((s) => ({ ...s, label: s.id === 1 ? 'Real time' : `${s.name} speed` })), (id) => {
      session.speed = id;
      this.pressSpeed(id);
    });
    this.pressSpeed(session.speed);

    for (const button of $('states').children) button.addEventListener('click', () => session.setPart(this.part, button.dataset.state));
    $('rate').addEventListener('input', () => session.setRate($('rate').valueAsNumber));
    $('play').addEventListener('click', () => this.play(!session.playing));
    $('scrub').addEventListener('input', () => {
      const share = $('scrub').value / 1000; // read it first: pausing repaints the slider
      this.play(false);
      const { from, to } = session.span();
      session.seek(from + share * (to - from - 1));
    });
    this.choose(null);
  }

  play(on) {
    this.session.playing = on;
    $('play').classList.toggle('playing', on);
    $('play').setAttribute('aria-label', on ? 'Pause' : 'Play');
    this.session.tell('time');
  }

  /** Show one part of the wiring, or the rhythm as a whole. */
  choose(part) {
    this.part = part;
    this.pressPart(part);
    this.words();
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
    const near = nearLead(lead, 0);
    this.pressLead(near?.id ?? '');
    $('lead-handle').setAttribute('aria-valuenow', lead);
    $('lead-handle').setAttribute('aria-valuetext', near ? `Lead ${near.id}, ${lead} degrees` : `${lead} degrees`);
  }

  time() {
    const { session } = this;
    $('scrub').value = Math.round(session.within() * 1000);
    fill($('scrub'));
    const says = moment(session.strip, session.t);
    if ($('now').textContent !== says) $('now').textContent = says;
    $('scrub').setAttribute('aria-valuetext', says);
  }
}
