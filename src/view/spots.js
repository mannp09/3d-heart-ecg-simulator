// Points on the heart you can tap to pick a part of the wiring. The buttons are
// there for the keyboard and screen readers. The pointer goes to the heart
// itself, so a drag that starts on a point still turns the heart.

import { PART_WORDS } from '../content/parts.js';
import { PLACES } from '../core/conduction.js';
import { PARTS } from '../core/rhythm.js';
import { $, make } from './dom.js';

const WHERE = {
  sa: PLACES.sa,
  av: [-18, 8, -5], // a little apart from the bundle, so both can be tapped on a phone
  his: [-3, -10, 6],
  left: [9, 10, -4], // on the front branch, just past the split
  right: PLACES.rightExits[0][0],
};
const LEFT_LABEL = ['sa', 'av', 'right'];
const REACH = 20; // pixels around a point that count as on it
const STILL = 6; // pixels a tap may wander

export class Spots {
  constructor(heart, onPick) {
    this.heart = heart;
    this.buttons = PARTS.map((part) => {
      const button = make('button', LEFT_LABEL.includes(part) ? 'left-label' : '');
      button.type = 'button';
      button.append(make('span', '', PART_WORDS[part].name));
      button.addEventListener('click', () => onPick(part));
      $('spots').append(button);
      return button;
    });
    this.at = PARTS.map(() => [0, 0]);

    const { canvas } = heart;
    let down = null;
    canvas.addEventListener('pointerdown', (e) => (down = e.isPrimary ? [e.clientX, e.clientY] : null));
    canvas.addEventListener('pointerup', (e) => {
      const part = this.under(e);
      if (part !== null && down && Math.hypot(e.clientX - down[0], e.clientY - down[1]) < STILL) onPick(part);
      down = null;
    });
    canvas.addEventListener('pointermove', (e) => e.pointerType === 'mouse' && this.point(this.under(e)));
    canvas.addEventListener('pointerleave', () => this.point(null));
  }

  /** The part whose point is under the pointer, or null. */
  under({ clientX, clientY }) {
    const box = this.heart.canvas.getBoundingClientRect();
    const far = this.at.map(([x, y]) => Math.hypot(clientX - box.left - x, clientY - box.top - y));
    const near = Math.min(...far);
    return near < REACH ? PARTS[far.indexOf(near)] : null;
  }

  point(part) {
    this.heart.canvas.classList.toggle('over', part !== null);
    this.buttons.forEach((button, k) => button.classList.toggle('over', PARTS[k] === part));
  }

  choose(part) {
    this.buttons.forEach((button, k) => button.setAttribute('aria-pressed', String(PARTS[k] === part)));
  }

  states(parts) {
    this.buttons.forEach((button, k) => (button.dataset.state = parts[PARTS[k]]));
  }

  place() {
    this.buttons.forEach((button, k) => {
      const [x, y] = (this.at[k] = this.heart.project(WHERE[PARTS[k]]));
      button.style.transform = `translate(${x}px, ${y}px)`;
    });
  }
}
