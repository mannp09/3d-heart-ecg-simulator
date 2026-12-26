// The six challenges: a list, a banner over the heart, and a tick when it is met.

import { CHALLENGES } from '../content/challenges.js';
import { rhythm } from '../content/rhythms.js';
import { $, make } from './dom.js';

const TICK = 'M5 12.5l4.5 4.5L19 7.5';

function tick() {
  const box = make('i', 'tick');
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
  path.setAttribute('d', TICK);
  svg.append(path);
  box.append(svg);
  box.setAttribute('role', 'img');
  box.setAttribute('aria-label', 'Done');
  return box;
}

export class Goals {
  constructor(session, onBegin) {
    Object.assign(this, { session, active: null, met: new Set() });
    this.items = new Map(CHALLENGES.map((challenge) => {
      const item = make('li');
      const head = make('h3', '', challenge.name);
      const button = make('button', 'pill', 'Try It');
      button.type = 'button';
      button.setAttribute('aria-label', `Try ${challenge.name}`);
      const text = make('p', '', challenge.ask);
      button.addEventListener('click', () => {
        this.begin(challenge);
        onBegin();
      });
      item.append(head, text, button);
      $('goals').append(item);
      return [challenge.id, { head, text, button }];
    }));
    $('goal-close').addEventListener('click', () => this.leave());
  }

  begin(challenge) {
    this.session.start(rhythm('normal'));
    this.session.setLead(60);
    this.active = challenge;
    $('goal').classList.remove('met');
    $('goal').hidden = false;
    $('goal-text').textContent = challenge.ask;
  }

  leave() {
    this.active = null;
    $('goal').hidden = true;
  }

  /** Look at the heart and see whether the goal is met. */
  check() {
    const { active, session } = this;
    if (!active || !active.done(session)) return;
    this.active = null;
    $('goal').classList.add('met');
    $('goal-text').textContent = `You got it. ${active.why}`;
    const { head, text, button } = this.items.get(active.id);
    text.textContent = active.why;
    button.textContent = 'Again';
    if (!this.met.has(active.id)) head.append(tick());
    this.met.add(active.id);
  }
}
