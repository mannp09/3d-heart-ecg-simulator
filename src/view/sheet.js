// The reading panel beside the two pictures: what to look at and in what order,
// what to measure, how it is written up, and how to get the picture.

import { make } from './dom.js';

const TABS = [['read', 'Read'], ['measure', 'Measure'], ['report', 'Report'], ['get', 'Get It']];

const block = (title, ...children) => {
  const box = make('section', 'block');
  box.append(make('h4', '', title), ...children);
  return box;
};
const list = (tag, items) => {
  const box = make(tag);
  box.append(...items.map((text) => make('li', '', text)));
  return box;
};
/** "Lead: question", with the lead word in bold. */
function led(text) {
  const box = make('span');
  const at = text.indexOf(':');
  if (at < 0 || at > 44) box.textContent = text;
  else box.append(make('b', '', text.slice(0, at + 1)), make('span', '', text.slice(at + 1)));
  return box;
}

export class Sheet {
  /** onLook gets the structure of the step that was pressed, or null. */
  constructor(tabs, body, { sources, onLook }) {
    Object.assign(this, { tabs, body, sources, onLook, tab: 'read', held: null });
    TABS.forEach(([id, name], k) => {
      const button = make('button', '', name);
      button.type = 'button';
      button.id = `tab-${id}`;
      button.setAttribute('role', 'tab');
      button.setAttribute('aria-controls', body.id);
      button.addEventListener('click', () => this.turn(id));
      button.addEventListener('keydown', ({ key }) => {
        const by = { ArrowRight: 1, ArrowLeft: -1 }[key];
        if (!by) return;
        const next = (k + by + TABS.length) % TABS.length;
        this.turn(TABS[next][0]);
        tabs.children[next].focus();
      });
      tabs.append(button);
    });
  }

  show(view) {
    this.view = view;
    this.held = null;
    this.turn(this.tab);
  }

  turn(tab) {
    this.tab = tab;
    TABS.forEach(([id], k) => {
      const button = this.tabs.children[k];
      button.setAttribute('aria-selected', String(id === tab));
      button.tabIndex = id === tab ? 0 : -1;
    });
    this.body.setAttribute('aria-labelledby', `tab-${tab}`);
    this.body.replaceChildren(...this[tab](this.view));
    this.body.scrollTop = 0;
    this.mark(this.held, this.step);
  }

  /** Light up the steps about one structure, or only the step that was pressed. */
  mark(key, step = null) {
    this.held = key;
    this.step = step;
    for (const button of this.body.querySelectorAll('[data-look]')) button.setAttribute('aria-pressed', String(button.dataset.look === key && (step === null || step === button.dataset.step)));
  }

  read({ shows, hook, read, watch }) {
    const steps = make('ol', 'steps');
    read.forEach(({ look, say }, k) => {
      const item = make('li');
      const row = make(look ? 'button' : 'div', 'step');
      row.append(make('i', '', String(k + 1)), led(say));
      if (look) {
        row.type = 'button';
        row.dataset.look = look;
        row.dataset.step = k;
        row.addEventListener('click', () => {
          const off = row.getAttribute('aria-pressed') === 'true' && this.step !== null;
          this.onLook(off ? null : look);
          this.mark(off ? null : look, off ? null : row.dataset.step);
          if (!off && matchMedia('(max-width: 1120px)').matches) row.scrollIntoView({ block: 'nearest' }); // clear of the pinned picture
        });
      }
      item.append(row);
      steps.append(item);
    });
    const alarm = block('Do Not Miss', ...watch.map((text) => make('p', '', text)));
    alarm.classList.add('alarm');
    return [make('p', 'shows', shows), block('Look In This Order', steps), alarm, block('Remember', make('p', '', hook))];
  }

  measure({ measure, next }) {
    const rows = measure.map(({ name, normal, alarm, from, terms = ['Normal', 'Watch'] }) => {
      const row = make('div', 'gauge');
      const values = make('dl');
      for (const [kind, title, text] of [['ok', terms[0], normal], ['bad', terms[1], alarm]]) {
        const pair = make('div', kind);
        pair.append(make('dt', '', title), make('dd', '', text));
        values.append(pair);
      }
      const cite = make('p', 'cite');
      from.forEach((id) => {
        const link = make('a', '', this.sources[id].name);
        link.href = this.sources[id].url;
        cite.append(link);
      });
      row.append(make('h4', '', name), values, cite);
      return row;
    });
    return [...rows, block('Why This View', make('p', '', next)), make('p', 'fine', 'Values are for adults at rest, and most were set with echo from the chest. Grading uses several signs together, never one number.')];
  }

  report({ write }) {
    const sample = (title, kind, text) => {
      const box = make('section', `sample ${kind}`);
      const copy = make('button', 'pill', 'Copy');
      copy.type = 'button';
      copy.setAttribute('aria-label', `Copy the ${title.toLowerCase()}`);
      copy.addEventListener('click', async () => {
        try {
          await navigator.clipboard.writeText(text);
          copy.textContent = 'Copied';
        } catch {
          copy.textContent = 'Not Copied';
        }
        setTimeout(() => (copy.textContent = 'Copy'), 1600);
      });
      const head = make('header');
      head.append(make('h4', '', title), copy);
      box.append(head, make('blockquote', '', text));
      return box;
    };
    return [
      sample('Normal Study', 'ok', write.normal),
      sample('Example Finding', 'bad', write.finding),
      block('What A Line Needs', list('ul', ['The structure, in full words.', 'What is wrong, and how bad: mild, moderate or severe.', 'The number that supports it, with its unit.', 'What you could not see.'])),
      make('p', 'fine', 'Both examples are made up to show the wording. They are not from a patient.'),
    ];
  }

  get({ how, range, name }) {
    return [block('Steps', list('ol', how)), block('Usual Angle', make('p', '', `${range[0]} to ${range[1]}\u00b0 for the ${name} view.`)), block('Try It', make('p', '', 'Move Angle and Turn The Probe under the pictures. Reset brings the standard view back.'))];
  }
}
