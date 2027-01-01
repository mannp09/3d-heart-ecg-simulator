// The ultrasound section: pick a view, see where it cuts the heart, and see
// what that cut looks like on the screen. The two pictures share one plane, one
// beat and one pointer.

import { SHORT } from '../content/names.js';
import { FIRST, GROUPS, SOURCES, view, VIEWS } from '../content/views.js';
import { LEAFLETS, openness, scallop, VALVES } from '../core/leaflets.js';
import { trace } from '../core/leads.js';
import { inFan, onPicture, onPlane, plane } from '../core/probe.js';
import { atRest, cross, find, moved, nameAt } from '../core/section.js';
import { DT } from '../core/strip.js';
import { $, choices, fill, make, paper } from './dom.js';
import { EDGES } from './scan-look.js';
import { scaleFor, Scanner, topFor } from './scanner.js';
import { Sheet } from './sheet.js';
import { curve } from './trace.js';

const SPAN = 2200; // milliseconds of ECG under the picture

export class Scan {
  constructor(session, { still, pull, onPlay, onPick }) {
    Object.assign(this, { session, pull, onPick, still, look: 'gray', labels: true, at: null, held: null, tick: 0, touch: matchMedia('(pointer: coarse)').matches });
    this.flat = $('scan-flat');
    this.solid = $('scan-solid');
    this.pressGroup = choices($('scan-groups'), GROUPS.map(({ id, name, full }) => ({ id, name, label: `${full} views` })), (id) => this.pick(VIEWS.find((v) => v.group === id).id));
    this.pressView = choices($('scan-views'), VIEWS.map(({ id, short, name }) => ({ id, name: short, label: name })), (id) => this.pick(id));
    [...$('scan-views').children].forEach((button, k) => {
      // One tile of the sheet of small pictures, which is 7 across and 4 down.
      const tile = make('i');
      tile.style.backgroundPosition = `${((k % 7) / 6) * 100}% ${(Math.floor(k / 7) / 3) * 100}%`;
      button.prepend(tile);
    });
    for (const group of GROUPS) {
      const box = make('optgroup');
      box.label = group.full;
      for (const { id, short, group: g } of VIEWS) if (g === group.id) {
        const option = make('option', '', short);
        option.value = id;
        box.append(option);
      }
      $('scan-pick').append(box);
    }
    $('scan-pick').addEventListener('change', () => this.pick($('scan-pick').value));
    const step = (by) => this.pick(VIEWS[(VIEWS.indexOf(this.view) + by + VIEWS.length) % VIEWS.length].id);
    $('scan-back').addEventListener('click', () => step(-1));
    $('scan-next').addEventListener('click', () => step(1));
    this.pressCut = choices($('scan-cut'), [{ id: false, name: 'Whole' }, { id: true, name: 'Sliced' }], (id) => this.setCut(id));
    this.pressLook = choices($('scan-look'), [{ id: 'gray', name: 'Ultrasound' }, { id: 'plain', name: 'Anatomy' }], (id) => {
      this.look = id;
      this.pressLook(id);
      this.redraw();
    });
    this.sheet = new Sheet($('sheet-tabs'), $('sheet-body'), { sources: SOURCES, onLook: (key) => this.point(key && this.place(key), key) });
    $('scan-labels').addEventListener('click', () => {
      this.labels = !this.labels;
      $('scan-labels').setAttribute('aria-pressed', String(this.labels));
      this.redraw();
    });
    $('scan-angle').addEventListener('input', () => this.set({ angle: $('scan-angle').valueAsNumber }));
    $('scan-turn').addEventListener('input', () => this.set({ turn: $('scan-turn').valueAsNumber }));
    $('scan-reset').addEventListener('click', () => this.set({ angle: this.view.probe.angle, turn: 0 }, true));
    $('scan-play').addEventListener('click', onPlay);

    for (const canvas of [this.flat, this.solid]) {
      // A picked name stays lit while the pointer is beside the pictures.
      const hover = (at) => (at || !this.held) && this.point(at);
      const point = (e) => hover(canvas === this.flat ? this.onFlat(e) : this.scanner?.under(e));
      canvas.addEventListener('pointermove', (e) => e.pointerType === 'mouse' && !e.buttons && point(e));
      canvas.addEventListener('pointerdown', (e) => (canvas === this.flat || e.pointerType === 'mouse') && point(e));
      canvas.addEventListener('pointerleave', (e) => e.pointerType === 'mouse' && hover(null));
    }
    this.solid.addEventListener('keydown', (e) => {
      const turn = { ArrowLeft: [-0.15, 0], ArrowRight: [0.15, 0], ArrowUp: [0, -0.12], ArrowDown: [0, 0.12] }[e.key];
      if (!turn || !this.scanner) return;
      e.preventDefault();
      this.scanner.nudge(...turn);
    });
    new ResizeObserver(() => this.redraw()).observe(this.flat);
    this.pressLook(this.look);
    this.pressCut(true);
    this.cut = true;
    this.pick(FIRST);
  }

  /** Build the heart the first time the section comes near. */
  async wake() {
    if (this.waking) return;
    this.waking = true;
    try {
      this.scanner = new Scanner(this.solid, { still: this.still });
      await this.scanner.load();
      this.scanner.resize();
      $('scan-note').textContent = '';
      this.show(true);
      this.redraw();
    } catch {
      this.scanner = null;
      $('scan-note').textContent = 'This browser cannot draw the heart in 3D. The words about each view still work.';
    }
  }

  pick(id) {
    clearTimeout(this.next);
    this.view = view(id);
    this.pressView(id);
    this.pressGroup(this.view.group);
    for (const [k, button] of [...$('scan-views').children].entries()) button.hidden = VIEWS[k].group !== this.view.group;
    const row = $('scan-views'), chip = row.children[VIEWS.indexOf(this.view)];
    row.scrollTo({ left: chip.offsetLeft - row.offsetLeft - (row.clientWidth - chip.offsetWidth) / 2, behavior: this.still ? 'auto' : 'smooth' });
    $('scan-pick').value = id;
    this.held = null;
    this.sheet.show(this.view);
    this.set({ angle: this.view.probe.angle, turn: 0 }, true, true);
    this.onPick(id);
  }

  setCut(cut) {
    clearTimeout(this.next);
    this.cut = cut;
    this.pressCut(cut);
    this.scanner?.aim(this.plane, this.view.deep, { cut });
    this.redraw();
  }

  /** A new view starts with the plane in the whole heart, and then opens there, so you see where the cut came from. */
  show(jump = false) {
    clearTimeout(this.next);
    if (!this.scanner?.ready) return;
    const tour = this.cut && !this.still;
    this.scanner.aim(this.plane, this.view.deep, { cut: this.cut && !tour, jump });
    if (tour) this.next = setTimeout(() => this.setCut(true), jump ? 1500 : 1700);
  }

  /** Turn the crystal or the probe away from the standard view. */
  set({ angle = this.angle, turn = this.turn }, fly = false, fresh = false) {
    Object.assign(this, { angle, turn });
    const { probe, deep, range, name } = this.view;
    this.plane = plane({ ...probe, turn: probe.turn + turn, angle });
    $('scan-angle').value = angle;
    $('scan-turn').value = turn;
    $('scan-angle-out').textContent = `${angle}\u00b0`;
    $('scan-angle').setAttribute('aria-valuetext', `${angle} degrees`);
    const side = turn ? `${Math.abs(turn)}\u00b0 ${turn > 0 ? 'Right' : 'Left'}` : 'Middle';
    $('scan-turn-out').textContent = side;
    $('scan-turn').setAttribute('aria-valuetext', side);
    fill($('scan-angle'));
    fill($('scan-turn'));
    const home = angle === probe.angle && turn === 0;
    $('scan-reset').disabled = home;
    const close = Math.abs(turn) <= 5 && angle >= range[0] && angle <= range[1];
    $('scan-name').parentNode.classList.toggle('own', !home && !close);
    $('scan-name').textContent = home || close ? name : 'Your Own Cut';
    $('scan-range').textContent = home || close ? `Usual angle ${range[0]} to ${range[1]}\u00b0` : `Moved away from ${name}`;
    this.found = find(this.plane, deep, 2);
    this.list();
    this.point(this.held ? this.place(this.held) : null, this.held);
    if (fresh) this.show();
    else {
      clearTimeout(this.next);
      this.scanner?.aim(this.plane, deep, { cut: this.cut, jump: !fly, stay: !fly });
    }
    this.redraw();
  }

  /** Everything in the cut, the view's own structures first: { key, name, x, y, own }. */
  things() {
    const { spaces, valves, muscles, scallops } = this.found;
    const own = this.view.see;
    const all = [
      ...spaces.map(({ name, x, y, area }) => ({ key: name, name, x, y, area })),
      ...Object.entries(valves).map(([key, parts]) => {
        const size = parts.reduce((s, p) => s + p.length, 0);
        const at = (k) => parts.reduce((s, p) => s + p[k] * p.length, 0) / size;
        const names = key === 'MV' ? [...new Set(scallops.map((s) => s.name))].sort() : [];
        return { key, name: VALVES[key].name, more: names.join(', '), x: at('x'), y: at('y'), area: 400, valve: key };
      }),
      ...muscles.map(({ name, x, y }) => ({ key: name, name, x, y, area: 90 })),
    ];
    const rank = (t) => (own.includes(t.key) ? own.indexOf(t.key) : 100 - Math.min(t.area, 9000) / 1000);
    return all.map((t) => ({ ...t, own: own.includes(t.key) })).filter((t) => t.own || (t.area >= 120 && !t.valve)).sort((a, b) => rank(a) - rank(b));
  }

  /** The structures as buttons. One that has left the picture stays, but goes dim. */
  list() {
    this.shown = this.things();
    const here = new Map(this.shown.map((t) => [t.key, t]));
    const chips = [
      ...this.view.see.map((key) => ({ key, name: VALVES[key]?.name ?? key, on: here.has(key), more: here.get(key)?.more })),
      ...this.shown.filter((t) => !t.own).map(({ key, name }) => ({ key, name, on: true, extra: true })),
    ];
    const write = chips.map(({ key, on, more }) => `${key}${on}${more}`).join();
    if (write === this.written) return;
    this.written = write;
    $('scan-see').replaceChildren(...chips.map(({ key, name, on, more, extra }) => {
      const button = make('button', extra ? 'extra' : '');
      button.type = 'button';
      button.append(make('b', '', SHORT[name] ?? SHORT[VALVES[key]?.name]), make('span', '', more ? `${name}, ${more}` : name));
      button.disabled = !on;
      button.setAttribute('aria-pressed', String(this.held === key));
      button.addEventListener('click', () => {
        const held = this.held === key ? null : key;
        this.point(held && this.place(held), held);
      });
      button.dataset.key = key;
      return button;
    }));
  }

  place(key) {
    const t = this.shown.find((s) => s.key === key);
    return t ? [t.x, t.y] : null;
  }

  onFlat({ clientX, clientY }) {
    const box = this.flat.getBoundingClientRect();
    const scale = scaleFor(box.width, box.height, this.view.deep);
    const at = [(clientX - box.left - box.width / 2) / scale, (clientY - box.top - topFor(box.width, box.height, this.view.deep)) / scale];
    return inFan(...at, this.view.deep) ? at : null;
  }

  /** Mark one point in both pictures, and say what it is. */
  point(at, key = null) {
    this.at = at;
    this.held = key;
    for (const button of $('scan-see').children) button.setAttribute('aria-pressed', String(button.dataset.key === key));
    this.sheet.mark(key);
    this.scanner?.mark(at);
    let says = '';
    if (at) {
      const named = key && this.shown.find((t) => t.key === key);
      says = named ? (named.more ? `${named.name}, ${named.more}` : named.name) : this.under(at);
    }
    $('scan-says').textContent = says || (this.touch ? 'Tap the lower picture to mark the same spot on the heart.' : 'Point at either picture. The same spot is marked in both.');
    this.redraw();
  }

  /** The name of what is at a point of the picture right now, in the middle of the beat or not. */
  under(at) {
    const pull = this.pull();
    const leaf = (this.edges ?? []).find(({ line: [a, b, c, d] }) => {
      const [u, v] = [c - a, d - b], t = Math.min(1, Math.max(0, ((at[0] - a) * u + (at[1] - b) * v) / (u * u + v * v || 1)));
      return Math.hypot(a + u * t - at[0], b + v * t - at[1]) < 1.8;
    });
    if (leaf) return `${VALVES[leaf.leaf.valve].name}${leaf.leaf.valve === 'PV' ? '' : `, ${leaf.leaf.valve === 'MV' ? scallop(leaf.leaf, leaf.line[4]) : leaf.leaf.valve === 'AV' ? `${leaf.leaf.name === 'Non' ? 'Non-Coronary' : `${leaf.leaf.name} Coronary`} Cusp` : `${leaf.leaf.name} Leaflet`}`}`;
    return nameAt(atRest(onPlane(this.plane, ...at), pull));
  }

  redraw() {
    if (this.scanner) this.scanner.dirty = true;
  }

  /** Once a frame while the section is on screen. */
  frame(now) {
    const { scanner, session } = this;
    if (!scanner?.ready) return;
    if (session.t !== this.drawnAt) {
      scanner.dirty = true;
      if (!this.still) this.tick = Math.floor(now / 70) * 0.37; // the specks shimmer while the heart beats
    }
    const pull = this.pull();
    scanner.beat(pull);
    let page = null;
    const drawn = scanner.frame(now, () => (page = paper(this.flat)).c, { plain: this.look === 'plain', tick: this.tick });
    if (!drawn) return;
    this.drawnAt = session.t;
    this.over(page, pull);
  }

  /** Everything on the screen that is not sound: valves, edges, names, the angle and the ECG. */
  over({ c, w, h }, pull) {
    const { plane: P, view: { deep }, look } = this;
    const scale = scaleFor(w, h, deep);
    const top = topFor(w, h, deep);
    const at = (x, y) => [w / 2 + x * scale, top + y * scale];
    const small = w < 420;
    c.save();
    c.beginPath();
    c.moveTo(...at(0, 0));
    c.arc(...at(0, 0), deep * scale, Math.PI * 0.25, Math.PI * 0.75);
    c.closePath();
    c.clip();
    c.lineCap = c.lineJoin = 'round';
    const open = openness(pull[1]);
    c.beginPath();
    this.edges = LEAFLETS.flatMap((leaf) => cross(P, leaf, open[leaf.valve], pull).map((line) => ({ leaf, line })));
    for (const { line: [x1, y1, x2, y2] } of this.edges) {
      c.moveTo(...at(x1, y1));
      c.lineTo(...at(x2, y2));
    }
    const soft = look === 'gray';
    c.strokeStyle = soft ? 'rgb(226 230 235 / 0.26)' : 'rgb(255 236 205 / 0.25)';
    c.lineWidth = 3 * scale;
    c.stroke();
    c.strokeStyle = soft ? 'rgb(232 236 241 / 0.72)' : '#ffe9c9';
    c.lineWidth = 1.1 * scale;
    c.stroke();
    c.restore();

    // The two sides, in the colors they have on the heart
    EDGES.forEach((color, k) => {
      const side = k ? 1 : -1, r = deep * Math.SQRT1_2;
      c.beginPath();
      c.moveTo(...at(0, 0));
      c.lineTo(...at(side * r, r));
      c.strokeStyle = color;
      c.lineWidth = 2;
      c.stroke();
    });
    // A tick every centimeter, a longer one every five
    c.strokeStyle = 'rgb(255 255 255 / 0.45)';
    c.lineWidth = 1;
    c.beginPath();
    for (let d = 10; d < deep; d += 10) {
      const [x, y] = at(d * Math.SQRT1_2, d * Math.SQRT1_2);
      const l = d % 50 ? 3 : 7;
      c.moveTo(x + 3, y - 3);
      c.lineTo(x + 3 + l, y - 3 - l);
    }
    c.stroke();

    this.dial(c, w - (small ? 34 : 46), small ? 26 : 32, small ? 18 : 24);
    if (!small) this.ecg(c, w, h);
    if (this.labels) this.names(c, at, w, small, pull);
    if (this.at && !this.held) $('scan-says').textContent = this.under(this.at); // the beat may have moved something else here
    if (this.at && !(this.held && this.labels)) { // a held name is its own mark
      const [x, y] = at(...this.at);
      c.beginPath();
      c.arc(x, y, 5, 0, 7);
      c.lineWidth = 3;
      c.strokeStyle = 'rgb(0 0 0 / 0.6)';
      c.stroke();
      c.fillStyle = '#fff';
      c.fill();
    }
  }

  /** Each name is given its place on the heart at rest, and then rides along with the beat. */
  names(c, at, w, small, pull) {
    c.font = `700 ${small ? 11 : 13}px Manrope, system-ui, sans-serif`;
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    const tall = small ? 8 : 10;
    const taken = [], labels = [];
    // Valves are small, so they get their places first. What the view is for is never left out.
    const order = this.shown.filter(({ own, area }) => own || (!small && area >= 240)).sort((a, b) => b.own - a.own || Boolean(b.valve) - Boolean(a.valve));
    // The aortic valve face on: each cusp gets its own letter.
    const cusps = this.found.valves.AV ?? [];
    const faceOn = cusps.length === 3 && Math.min(...cusps.map(({ length }) => length)) > 8;
    if (faceOn) {
      order.splice(0, order.length, ...order.filter(({ key }) => key !== 'AV' && key !== 'Ascending Aorta'));
      order.unshift(...cusps.map(({ name, x, y }) => ({ key: 'AV', name: `${name} Cusp`, x, y, own: true })));
    }
    for (const { key, name, x, y, own, valve } of order) {
      const text = SHORT[name] ?? name[0], half = c.measureText(text).width / 2 + 5;
      const [ax, ay] = at(x, y);
      const up = valve ? tall * 2.1 : 0; // beside the leaflets, not on them
      const [mx, my] = onPicture(this.plane, moved(onPlane(this.plane, x, y), pull));
      const ride = [at(mx, my)[0] - ax, at(mx, my)[1] - ay];
      const steps = [[0, 0], [0, 1], [0, -1], [1, 0], [-1, 0], [1, 1], [-1, 1], [1, -1], [-1, -1], [0, 2], [0, -2], [2, 0], [-2, 0], [0, 3], [0, -3]];
      let place = null;
      for (const [i, j] of own ? steps : steps.slice(0, 5)) {
        const px = Math.min(Math.max(ax + i * (half + 12), half + 2), w - half - 2), py = ay - up + j * tall * 2.15;
        if (py < tall + 2 || taken.some((b) => Math.abs(b[0] - px) < b[2] + half + 1 && Math.abs(b[1] - py) < b[3] + tall + 1)) continue;
        place = [px, py, half, tall];
        break;
      }
      if (!place) continue;
      taken.push(place);
      const now = [place[0] + ride[0], place[1] + ride[1], place[2], place[3]];
      let far = Math.hypot(place[0] - ax, place[1] - ay + up) > tall * 2.6 && [ax + ride[0], ay + ride[1]];
      if (valve) {
        // A valve's name points at the nearest bit of its leaflets.
        let best = 1e9;
        for (const { leaf, line } of this.edges) if (leaf.valve === valve) {
          const p = at((line[0] + line[2]) / 2, (line[1] + line[3]) / 2), d = Math.hypot(p[0] - now[0], p[1] - now[1]);
          if (d < best) [best, far] = [d, p];
        }
      }
      labels.push({ text, held: this.held === key, place: now, far });
    }
    for (const { far, place } of labels) if (far) {
      c.beginPath();
      c.moveTo(...far);
      c.lineTo(place[0], place[1]);
      c.strokeStyle = 'rgb(255 255 255 / 0.7)';
      c.lineWidth = 1;
      c.stroke();
    }
    for (const { text, held, place: [px, py, half] } of labels) {
      c.fillStyle = held ? '#fff' : 'rgb(0 0 0 / 0.55)';
      c.beginPath();
      c.roundRect(px - half, py - tall, half * 2, tall * 2, tall);
      c.fill();
      c.fillStyle = held ? '#000' : '#fff';
      c.fillText(text, px, py + 1);
    }
  }

  /** The half circle that shows how far the crystal has turned. */
  dial(c, x, y, r) {
    c.strokeStyle = 'rgb(255 255 255 / 0.55)';
    c.lineWidth = 1.5;
    c.beginPath();
    c.arc(x, y, r, 0, Math.PI);
    c.closePath();
    c.stroke();
    // 0 is on the left of the dial, 90 at the bottom and 180 on the right, as in the guideline.
    const turn = (this.angle * Math.PI) / 180;
    c.strokeStyle = '#fff';
    c.lineWidth = 2;
    c.beginPath();
    c.moveTo(x, y);
    c.lineTo(x - Math.cos(turn) * r, y + Math.sin(turn) * r);
    c.stroke();
    c.fillStyle = '#fff';
    c.font = '700 12px Manrope, system-ui, sans-serif';
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.fillText(`${this.angle}\u00b0`, x, y - 11);
  }

  ecg(c, w, h) {
    const { strip, t } = this.session;
    const values = trace(strip.arrow, 60);
    const span = Math.min(SPAN, strip.length);
    const from = Math.min(Math.floor(t / span) * span, strip.length - span);
    const wide = Math.min(w - 40, 420), left = (w - wide) / 2;
    const look = { from, perMs: wide / span, zero: h - 76, perMv: 15 };
    c.save();
    c.translate(left, 0);
    c.lineWidth = 1.5;
    c.lineJoin = 'round';
    c.strokeStyle = 'rgb(48 209 88 / 0.35)';
    curve(c, values, { ...look, to: from + span });
    c.strokeStyle = '#30d158';
    curve(c, values, { ...look, to: Math.max(t, from + 4) });
    const x = (t - from) * look.perMs, v = values[Math.min(Math.round(t / DT), strip.samples - 1)];
    c.fillStyle = '#fff';
    c.beginPath();
    c.arc(x, look.zero - v * look.perMv, 3, 0, 7);
    c.fill();
    c.restore();
  }
}
