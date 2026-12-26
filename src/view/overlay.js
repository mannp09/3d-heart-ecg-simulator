// The ring of limb leads around the heart, or the row of chest leads in front of it, the electric arrow in the middle, and the
// shadow it throws on the chosen lead. The length of that shadow is the ECG.

import * as THREE from '../../vendor/three/three.module.min.js';
import { CHEST, direction, isChest, LEADS, nearLead } from '../core/leads.js';
import { DT } from '../core/strip.js';
import { paper } from './dom.js';

const MIDDLE = [4, 2, 0];
const RADIUS = 90;
const PER_MV = 46; // millimeters of arrow for each millivolt
const BLUE = '#2997ff';

const onRing = (lead, r = RADIUS) => direction(lead).map((v, k) => MIDDLE[k] + v * r);

export class Overlay {
  constructor(canvas, handle, heart, session) {
    Object.assign(this, { canvas, handle, heart, session });
    this.ray = new THREE.Raycaster();
    this.plane = new THREE.Plane(new THREE.Vector3(0, 0, 1), -MIDDLE[2]);

    handle.addEventListener('pointerdown', (e) => {
      handle.setPointerCapture(e.pointerId);
      this.dragging = true;
      // Seen from the side the ring is a line, so come round to a face of it.
      if (!isChest(session.lead) && Math.abs(heart.camera.position.z) < 200) heart.turnTo('front');
    });
    handle.addEventListener('pointermove', (e) => this.dragging && this.drag(e));
    for (const kind of ['pointerup', 'pointercancel']) handle.addEventListener(kind, () => (this.dragging = false));
    handle.addEventListener('keydown', (e) => {
      const step = { ArrowRight: 5, ArrowDown: 5, ArrowLeft: -5, ArrowUp: -5, PageDown: 30, PageUp: -30 }[e.key];
      if (!step) return;
      e.preventDefault();
      const at = CHEST.findIndex(({ id }) => id === session.lead);
      if (at < 0) session.setLead(session.lead + step);
      else session.setLead(CHEST[Math.min(Math.max(at + Math.sign(step), 0), 5)].id);
    });
  }

  drag({ clientX, clientY }) {
    const box = this.canvas.getBoundingClientRect();
    if (isChest(this.session.lead)) {
      const far = CHEST.map(({ id }) => {
        const [x, y] = this.heart.project(onRing(id));
        return Math.hypot(clientX - box.left - x, clientY - box.top - y);
      });
      const { id } = CHEST[far.indexOf(Math.min(...far))];
      if (id !== this.session.lead) this.session.setLead(id);
      return;
    }
    const spot = new THREE.Vector2(((clientX - box.left) / box.width) * 2 - 1, 1 - ((clientY - box.top) / box.height) * 2);
    this.ray.setFromCamera(spot, this.heart.camera);
    const hit = this.ray.ray.intersectPlane(this.plane, new THREE.Vector3());
    if (!hit) return;
    const angle = (Math.atan2(MIDDLE[1] - hit.y, hit.x - MIDDLE[0]) * 180) / Math.PI;
    // Settle on a real lead when close to one.
    this.session.setLead(nearLead(angle, 4)?.angle ?? angle);
  }

  draw() {
    const { heart, handle, session: { strip, t, lead } } = this;
    const { c } = paper(this.canvas);
    const at = (p) => heart.project(p);
    c.lineCap = 'round';

    const chest = isChest(lead);
    c.beginPath();
    if (chest) for (const { id } of CHEST) c.lineTo(...at(onRing(id)));
    else for (let a = 0; a <= 360; a += 5) c.lineTo(...at(onRing(a)));
    c.strokeStyle = 'rgb(255 255 255 / 0.20)';
    c.lineWidth = 1;
    c.stroke();
    c.font = '600 12px Manrope, system-ui, sans-serif';
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    if (chest) for (const { id } of CHEST) {
      const [x, y] = at(onRing(id));
      c.beginPath();
      c.arc(x, y, 5, 0, 7);
      c.fillStyle = '#fff';
      c.fill();
      c.shadowColor = '#000';
      c.shadowBlur = 5;
      if (id !== lead) c.fillText(id, x, y + 16);
      else c.fillText(id, x, y + 30);
      c.shadowBlur = 0;
    }
    else for (const { id, angle } of LEADS) {
      const [a, b] = [at(onRing(angle, RADIUS - 2)), at(onRing(angle, RADIUS + 2))];
      c.beginPath();
      c.moveTo(...a);
      c.lineTo(...b);
      c.strokeStyle = 'rgb(255 255 255 / 0.55)';
      c.lineWidth = 2;
      c.stroke();
      c.fillStyle = angle === lead ? '#fff' : 'rgb(255 255 255 / 0.55)';
      c.fillText(id, ...at(onRing(angle, RADIUS + (angle === lead ? 15 : 9))));
    }

    const middle = at(MIDDLE);
    c.beginPath();
    c.moveTo(...at(chest ? MIDDLE : onRing(lead + 180)));
    c.lineTo(...at(onRing(lead)));
    c.setLineDash([3, 5]);
    c.strokeStyle = 'rgb(41 151 255 / 0.75)';
    c.lineWidth = 1.5;
    c.stroke();
    c.setLineDash([]);

    const n = Math.min(Math.round(t / DT), strip.samples - 1);
    const now = strip.arrow.map((axis) => axis[n]);
    const [dx, dy, dz] = direction(lead);
    const share = now[0] * dx + now[1] * dy + now[2] * dz;
    const tip = at(now.map((v, k) => MIDDLE[k] + v * PER_MV));
    const foot = at(onRing(lead, share * PER_MV));
    if (Math.abs(share) > 0.03) {
      this.line(c, middle, foot, BLUE, 6);
      c.globalAlpha = 0.7;
      this.line(c, tip, foot, '#fff', 1);
      c.globalAlpha = 1;
    }
    if (Math.hypot(...now) > 0.04) this.arrow(c, middle, tip);

    const [hx, hy] = at(onRing(lead));
    const angle = Math.atan2(hy - middle[1], hx - middle[0]);
    handle.style.transform = `translate(${hx}px, ${hy}px)`;
    handle.style.setProperty('--turn', `${(angle * 180) / Math.PI}deg`);
  }

  line(c, a, b, color, width) {
    c.beginPath();
    c.moveTo(...a);
    c.lineTo(...b);
    c.strokeStyle = color;
    c.lineWidth = width;
    c.stroke();
  }

  arrow(c, a, b) {
    const length = Math.hypot(b[0] - a[0], b[1] - a[1]);
    if (length < 3) return;
    const head = Math.min(14, length * 0.6);
    const [x, y] = [(b[0] - a[0]) / length, (b[1] - a[1]) / length];
    const neck = [b[0] - x * head * 0.8, b[1] - y * head * 0.8];
    c.save();
    c.shadowColor = 'rgb(0 0 0 / 0.7)';
    c.shadowBlur = 6;
    this.line(c, a, neck, '#fff', 3.5);
    c.beginPath();
    c.moveTo(...b);
    c.lineTo(b[0] - x * head - y * head * 0.55, b[1] - y * head + x * head * 0.55);
    c.lineTo(b[0] - x * head + y * head * 0.55, b[1] - y * head - x * head * 0.55);
    c.closePath();
    c.fillStyle = '#fff';
    c.fill();
    c.restore();
  }
}
