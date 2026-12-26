// The rhythms on offer: how each is set up, and what to say about it. Each one
// is only a change to the wiring. What the trace looks like follows from that.
// tab is a shorter name for the row of buttons.

const WELL = { sa: 'normal', av: 'normal', his: 'normal', left: 'normal', right: 'normal' };

export const RHYTHMS = [
  {
    id: 'normal', name: 'Normal', full: 'Normal Rhythm', rate: 72, parts: WELL,
    cause: 'The sinus node leads, and every part below it follows in order.',
    see: 'One P wave before each QRS, always the same distance ahead, at an even 60 to 100 beats a minute.',
  },
  {
    id: 'fast', name: 'Fast Sinus', full: 'Sinus Tachycardia', rate: 128, parts: WELL,
    cause: 'The sinus node is firing quickly. Exercise, fever, fear and caffeine all do this to a healthy heart.',
    see: 'Every beat looks normal, but they come faster than 100 a minute, and the P wave closes in on the T wave before it.',
  },
  {
    id: 'slow', name: 'Slow Sinus', full: 'Sinus Bradycardia', rate: 46, parts: WELL,
    cause: 'The sinus node is firing slowly. It is common in sleep and in trained athletes.',
    see: 'Every beat looks normal, but fewer than 60 come in a minute, with a long flat rest between them.',
  },
  {
    id: 'first', name: 'First-Degree Block', tab: 'First Degree', full: 'First-Degree AV Block', rate: 66, parts: { ...WELL, av: 'slow' },
    cause: 'The AV node takes too long, but it lets every beat through.',
    see: 'The gap from P to QRS is longer than 200 ms, and the same every time.',
  },
  {
    id: 'wenckebach', name: 'Wenckebach', full: 'Second-Degree AV Block, Wenckebach', rate: 92, parts: { ...WELL, av: 'slow' },
    cause: 'A tired AV node gets less rest after each beat, so it takes longer each time, until one wave finds it not ready at all. This is the slow node from first-degree block, only at a faster rate. Bring the rate down and the dropped beats go away.',
    see: 'The gap from P to QRS grows beat by beat. Then a P wave stands alone, and the count starts again.',
  },
  {
    id: 'complete', name: 'Complete Block', tab: 'Complete Block', full: 'Complete AV Block', rate: 78, parts: { ...WELL, av: 'blocked' },
    cause: 'Nothing gets through the AV node. A backup pacemaker below it keeps the ventricles going at its own slow pace.',
    see: 'P waves march at one rate and QRS complexes at another, and neither pays attention to the other.',
  },
  {
    id: 'left', name: 'Left Bundle Block', tab: 'Left Bundle', full: 'Left Bundle Branch Block', rate: 72, parts: { ...WELL, left: 'blocked' }, lead: 0,
    cause: 'The left bundle does not carry the signal. The left ventricle has to wait for the wave to creep across from the right, through ordinary muscle.',
    see: 'The QRS is wider than 120 ms. In lead I it is one broad upward hump, because the last muscle to fire is on the left.',
  },
  {
    id: 'right', name: 'Right Bundle Block', tab: 'Right Bundle', full: 'Right Bundle Branch Block', rate: 72, parts: { ...WELL, right: 'blocked' }, lead: 0,
    cause: 'The right bundle does not carry the signal. The left ventricle fires on time, and the right one is late.',
    see: 'The QRS is wider than 120 ms. In lead I it starts normally and ends in a wide, shallow dip, because the last muscle to fire is on the right.',
  },
  {
    id: 'early', name: 'Early Beat', full: 'Premature Ventricular Beat', rate: 72, parts: WELL, extra: { kind: 'early', after: 3, wait: 430 },
    cause: 'A spot in the ventricle fires before its turn. Its wave travels through muscle instead of the fast wiring. These are common, even in healthy hearts.',
    see: 'A wide, tall beat arrives early with no P wave before it, then a pause. The next P wave reached an AV node that was still resting.',
  },
  {
    id: 'af', name: 'Atrial Fibrillation', tab: 'AFib', full: 'Atrial Fibrillation', rate: 80, parts: WELL, fibrillation: 'atria',
    cause: 'Many small waves wander through the atria at once and never settle. The AV node is hit from all sides and lets some through.',
    see: 'No P waves, only a restless baseline, and narrow QRS complexes with no pattern to the gaps between them.',
  },
  {
    id: 'vt', name: 'Ventricular Tachycardia', tab: 'V-Tach', full: 'Ventricular Tachycardia', rate: 84, parts: WELL, extra: { kind: 'circuit', rate: 170 },
    cause: 'A spot low in the ventricles has taken over and fires far too fast. This is an emergency: the heart has little time to fill.',
    see: 'Wide complexes, fast and even. The atria still keep their own time underneath, out of step.',
  },
  {
    id: 'vf', name: 'Ventricular Fibrillation', tab: 'V-Fib', full: 'Ventricular Fibrillation', rate: 80, parts: WELL, fibrillation: 'ventricles',
    cause: 'The ventricles hold many broken waves that chase each other. The muscle quivers and pumps no blood. This is a cardiac arrest: it needs CPR and a defibrillator at once.',
    see: 'No QRS anywhere. Only a ragged line that never repeats.',
  },
];

export const rhythm = (id) => RHYTHMS.find((r) => r.id === id);

/** What a rhythm is made of, without the words. */
export const setup = ({ rate, parts, extra, fibrillation }) => ({ rate, parts, extra: extra ?? null, fibrillation: fibrillation ?? null });
