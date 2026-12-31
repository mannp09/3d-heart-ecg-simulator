// Connects the model to the page. Everything interesting is in core and view.

import { RHYTHMS, rhythm, setup } from './content/rhythms.js';
import { FIRST, view } from './content/views.js';
import { Maps } from './core/conduction.js';
import { isChest, leadName, shownWith } from './core/leads.js';
import { read, write } from './core/link.js';
import { Session } from './core/session.js';
import { makeStrip } from './core/strip.js';
import { buildTissue } from './core/tissue.js';
import { Controls } from './view/controls.js';
import { $ } from './view/dom.js';
import { Goals } from './view/goals.js';
import { Heart } from './view/heart.js';
import { Overlay } from './view/overlay.js';
import { Quiz } from './view/quiz.js';
import { Scan } from './view/scan.js';
import { Six } from './view/six.js';
import { Sound } from './view/sound.js';
import { Spots } from './view/spots.js';
import { fillTable } from './view/table.js';
import { drawStrip } from './view/trace.js';

const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
const maps = new Maps(buildTissue());
const session = new Session(maps, rhythm('normal'), setup);
session.speed = 0.25;

const sound = new Sound();
const six = new Six(session);
let heart = null, overlay = null, spots = null, open = false;

try {
  heart = new Heart($('scene'), maps, { still, onMove: () => { overlay?.draw(); spots?.place(); } });
  overlay = new Overlay($('overlay'), $('lead-handle'), heart, session);
  spots = new Spots(heart, (part) => controls.choose(part));
} catch {
  $('stage-note').textContent = 'This browser cannot draw in 3D. The trace, the rhythms and the quiz still work.';
  $('lead-handle').hidden = true;
  document.querySelector('.stage-tools').hidden = true;
}

const controls = new Controls(session, {
  onPart: (part) => {
    heart?.choose(part);
    spots?.choose(part);
  },
});
const goals = new Goals(session, () => {
  controls.choose(null);
  controls.play(true);
  $('heart').scrollIntoView({ behavior: still ? 'auto' : 'smooth' });
});

let echo = FIRST, saving = 0;
// The ultrasound heart keeps the beat of the one above.
const scan = new Scan(session, {
  still,
  pull: () => (heart ? [heart.field.mean.x, heart.field.mean.y] : [0, 0]),
  onPlay: () => controls.play(!session.playing),
  onPick: (id) => {
    echo = id;
    save();
  },
});

function save() {
  clearTimeout(saving);
  saving = setTimeout(() => history.replaceState(null, '', write({ base: session.base, settings: session.settings, lead: session.lead, open, echo: echo === FIRST ? null : echo })), 250);
}

async function setOpen(value, turn = true) {
  open = value;
  for (const button of $('view').children) button.setAttribute('aria-pressed', String((button.dataset.view === 'open') === open));
  save();
  if (!heart) return;
  if (turn) heart.turnTo(open ? 'open' : 'front');
  try {
    await heart.show(open ? 'open' : 'whole');
    $('stage-note').textContent = '';
  } catch {
    $('stage-note').textContent = 'The heart could not be shaped. Reload to try again.';
  }
}

function refresh(what) {
  if (what === 'strip') {
    controls.strip();
    spots?.states(session.settings.parts);
    save();
  }
  if (what === 'lead') {
    // The chest leads are best seen from a little above.
    if (isChest(session.lead) !== chest) heart?.turnTo((chest = isChest(session.lead)) ? 'chest' : open ? 'open' : 'front');
    controls.lead();
    six.lead();
    save();
  }
  controls.time();
  heart?.setMoment(session.strip, session.t);
  dirty = true;
  goals.check();
}

let dirty = true, chest = false;
session.onChange(refresh);

// The trace is also a way through time.
const trace = $('trace');
let page = null;
const seekTo = ({ clientX }) => session.seek(page.from + (clientX - trace.getBoundingClientRect().left) / page.perMs);
trace.addEventListener('pointerdown', (e) => {
  controls.play(false);
  seekTo(e);
  trace.setPointerCapture(e.pointerId);
});
trace.addEventListener('pointermove', (e) => trace.hasPointerCapture(e.pointerId) && seekTo(e));
trace.addEventListener('keydown', (e) => {
  const step = { ArrowRight: 10, ArrowUp: 10, ArrowLeft: -10, ArrowDown: -10, PageUp: 200, PageDown: -200 }[e.key];
  if (!step) return;
  e.preventDefault();
  controls.play(false);
  session.seek(session.t + step);
});

$('scene').addEventListener('keydown', (e) => {
  const turn = { ArrowLeft: [-0.15, 0], ArrowRight: [0.15, 0], ArrowUp: [0, -0.12], ArrowDown: [0, 0.12] }[e.key];
  if (!turn || !heart) return;
  e.preventDefault();
  heart.nudge(...turn);
});
document.addEventListener('keydown', (e) => {
  if (e.key !== ' ' || e.target.closest('button, a, input, [tabindex]:not(#scene):not(#trace)')) return;
  e.preventDefault();
  controls.play(!session.playing);
});

for (const button of $('view').children) button.addEventListener('click', () => setOpen(button.dataset.view === 'open'));
$('turn').addEventListener('click', () => {
  const back = heart.camera.position.z < 0;
  heart.turnTo(back ? (open ? 'open' : 'front') : 'back');
  $('turn').setAttribute('aria-label', back ? 'Turn to the back' : 'Turn to the front');
});
$('sound').addEventListener('click', () => {
  const on = sound.toggle();
  $('sound').textContent = on ? 'Sound On' : 'Sound Off';
  $('sound').setAttribute('aria-pressed', String(on));
});

const quiz = new Quiz(maps, {
  seed: Date.now(),
  onShow: (base, rate) => {
    controls.choose(null);
    session.start(base, { ...setup(base), rate });
    session.setLead(60);
    session.suit(base.lead);
    controls.play(true);
    $('heart').scrollIntoView({ behavior: still ? 'auto' : 'smooth' });
  },
});

function openLink() {
  const link = read(location.hash, RHYTHMS, setup);
  if (!link) return false;
  session.start(link.base, link.settings);
  session.setLead(link.lead ?? 60);
  if (link.lead === null) session.suit(link.base.lead);
  setOpen(link.open, !isChest(session.lead));
  if (link.echo && view(link.echo) && link.echo !== echo) scan.pick(link.echo);
  return true;
}
addEventListener('hashchange', openLink);

if (!openLink()) {
  session.tell('strip');
  session.tell('lead');
  setOpen(false, false);
}
fillTable(makeStrip(setup(rhythm('normal')), maps));
quiz.next();
if (still) session.seek(262);
else controls.play(true);

// Draw only what is on screen, and only when it changed.
const seen = new Map([[$('stage'), true], [trace, true], [$('six'), false], [$('scan-solid'), false], [$('scan-flat'), false]]);
const watch = new IntersectionObserver((entries) => {
  for (const { target, isIntersecting } of entries) seen.set(target, isIntersecting);
  dirty = true;
});
for (const target of seen.keys()) watch.observe(target);
// Its heart takes a second or two to shape, so start a little before it is needed.
const wake = new IntersectionObserver(([entry]) => {
  if (!entry.isIntersecting || !heart) return;
  wake.disconnect();
  scan.wake();
}, { rootMargin: '900px' });
wake.observe($('views'));
addEventListener('resize', () => {
  dirty = true;
  quiz.draw();
});
document.fonts.ready.then(() => {
  dirty = true;
  quiz.draw();
});

let before = performance.now();
function frame(now) {
  requestAnimationFrame(frame);
  const passed = Math.min(now - before, 100);
  before = now;
  if (session.playing && [...seen.values()].some(Boolean)) {
    const from = session.t;
    session.advance(passed);
    if (session.strip.beats.some((b) => b.chamber === 'V' && b.t > from && b.t <= session.t)) sound.beep();
  }
  if (heart && seen.get($('stage'))) heart.frame(now);
  if (seen.get($('scan-solid')) || seen.get($('scan-flat'))) scan.frame(now);
  if (!dirty) return;
  dirty = false;
  if (seen.get(trace)) {
    const rows = shownWith(session.lead, session.name).map((lead) => ({ lead, name: leadName(lead) }));
    trace.classList.toggle('pair', rows.length > 1);
    page = drawStrip(trace, session.strip, { rows, t: session.t, letters: true });
  }
  if (seen.get($('six'))) six.draw();
}
requestAnimationFrame(frame);
