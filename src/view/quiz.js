// The quiz: a strip, four names, and the evidence once you have answered.

import { rhythm, RHYTHMS, setup } from '../content/rhythms.js';
import { evidence } from '../core/evidence.js';
import { ask } from '../core/quiz.js';
import { seeded } from '../core/random.js';
import { makeStrip } from '../core/strip.js';
import { $, make } from './dom.js';
import { drawStrip } from './trace.js';

const IDS = RHYTHMS.map(({ id }) => id);
const ROWS = [{ lead: 60, name: 'II' }, { lead: 'V1', name: 'V1' }, { lead: 'V6', name: 'V6' }];

export class Quiz {
  constructor(maps, { seed, onShow }) {
    Object.assign(this, { maps, random: seeded(seed), recent: [], run: 0, marks: [] });
    $('quiz-next').addEventListener('click', () => {
      this.next();
      $('answers').firstChild.focus({ preventScroll: true });
    });
    $('quiz-show').addEventListener('click', () => onShow(rhythm(this.question.answer), this.question.rate));
  }

  next() {
    this.question = ask(IDS, this.recent, this.random);
    const { answer, rate, options } = this.question;
    this.recent = [answer, ...this.recent].slice(0, 6);
    this.strip = makeStrip({ ...setup(rhythm(answer)), rate }, this.maps);
    this.marks = [];
    $('reply').hidden = true;
    $('quiz-status').textContent = 'Which rhythm is this?';
    $('answers').replaceChildren(...options.map((id) => {
      const button = make('button', '', rhythm(id).name);
      button.type = 'button';
      button.addEventListener('click', () => this.answer(id, button));
      return button;
    }));
    this.draw();
  }

  answer(id, button) {
    const { answer, options } = this.question;
    const right = id === answer;
    this.run = right ? this.run + 1 : 0;
    [...$('answers').children].forEach((b, k) => {
      b.disabled = true;
      if (options[k] === answer) b.classList.add('right');
    });
    if (!right) button.classList.add('wrong');
    $('quiz-score').textContent = `${this.run} In A Row`;
    $('quiz-status').textContent = right ? 'Right' : `Not quite. This is ${rhythm(answer).name}`;
    $('reply-text').textContent = rhythm(answer).see;
    $('reply').hidden = false;
    this.marks = evidence(answer, this.strip);
    this.draw();
    $('quiz-next').focus({ preventScroll: true });
  }

  draw() {
    if (this.strip) drawStrip($('quiz-trace'), this.strip, { rows: ROWS, marks: this.marks });
  }
}
