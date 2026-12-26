// The rhythms on offer: how each is set up, and what to say about it. Each one
// is only a change to the wiring. What the trace looks like follows from that.
// tab is a shorter name for the row of buttons, and lead is the one to read it
// in when that is not lead II.

const WELL = { sa: 'normal', av: 'normal', his: 'normal', left: 'normal', right: 'normal' };

export const RHYTHMS = [
  {
    id: 'normal', name: 'Normal', full: 'Normal Rhythm', rate: 72, parts: WELL,
    cause: 'The sinus node leads, and every part below it follows in order.',
    see: 'One P wave before each QRS, always the same distance ahead, at an even 60 to 100 beats a minute. The P wave points up in leads I and II and down in aVR.',
  },
  {
    id: 'fast', name: 'Fast Sinus', full: 'Sinus Tachycardia', rate: 128, parts: WELL,
    cause: 'The sinus node is firing quickly. Exercise and fear do this to a healthy heart. So do pain, fever, blood loss, anemia, an overactive thyroid and a clot in the lung.',
    see: 'Every beat looks normal, but they come faster than 100 a minute, and the P wave closes in on the T wave before it.',
  },
  {
    id: 'slow', name: 'Slow Sinus', full: 'Sinus Bradycardia', rate: 46, parts: WELL,
    cause: 'The sinus node is firing slowly. It is common in sleep and in trained athletes. Beta blockers, an underactive thyroid and a heart attack at the bottom of the heart can also cause it.',
    see: 'Every beat looks normal, but fewer than 60 come in a minute, with a long flat rest between them.',
  },
  {
    id: 'first', name: 'First-Degree Block', tab: 'First Degree', full: 'First-Degree AV Block', rate: 66, parts: { ...WELL, av: 'slow' },
    cause: 'The signal takes too long to get from the atria to the ventricles, usually in the AV node, but every beat gets through. It is often harmless. Athletes have it, and drugs that slow the AV node and Lyme disease can cause it.',
    see: 'The gap from P to QRS is longer than 200 ms, and the same every time.',
  },
  {
    id: 'wenckebach', name: 'Mobitz I (Wenckebach)', tab: 'Mobitz I', full: 'Second-Degree AV Block, Mobitz I', rate: 80, parts: { ...WELL, av: 'slow' },
    cause: 'Also called Wenckebach. A tired AV node gets less rest after each beat, so it takes longer each time, until one wave finds it not ready at all. Usually benign. This is the same slow node as in first-degree block, only at a faster rate.',
    see: 'The gap from P to QRS grows beat by beat. Then a P wave comes with no QRS after it, and the count starts again with a short gap.',
  },
  {
    id: 'mobitz2', name: 'Mobitz II', full: 'Second-Degree AV Block, Mobitz II', rate: 74, parts: WELL, extra: { kind: 'skips' },
    cause: 'The AV node is fine. The wiring below it, in the His bundle or the bundle branches, fails without warning, all or nothing. It can suddenly turn into complete block, so it usually needs a pacemaker.',
    see: 'The gap from P to QRS stays the same. Then, with no warning, a P wave has no QRS after it. Here the His bundle fails, so the QRS is narrow. In most people the fault is lower down and the QRS is wide.',
  },
  {
    id: 'complete', name: 'Complete Block', tab: 'Complete Block', full: 'Third-Degree (Complete) AV Block', rate: 78, parts: { ...WELL, av: 'blocked' },
    cause: 'Nothing gets through the AV node. A backup pacemaker below it keeps the ventricles going at its own slow pace. Scarring of the wiring, a heart attack at the bottom of the heart, some drugs and Lyme disease can cause it.',
    see: 'P waves march at one rate and QRS complexes at another, and neither pays attention to the other.',
  },
  {
    id: 'left', name: 'Left Bundle Block', tab: 'Left Bundle', full: 'Left Bundle Branch Block', rate: 72, parts: { ...WELL, left: 'blocked' }, lead: 'V1',
    cause: 'The left bundle does not carry the signal. The left ventricle has to wait for the wave to creep across from the right, through ordinary muscle. It usually means heart disease: high blood pressure, a tight aortic valve or blocked arteries.',
    see: 'The QRS is 120 ms or wider. V1 is one deep, wide dip. V6 is one broad, notched peak with no small dip before it, and its T wave points the other way.',
  },
  {
    id: 'right', name: 'Right Bundle Block', tab: 'Right Bundle', full: 'Right Bundle Branch Block', rate: 72, parts: { ...WELL, right: 'blocked' }, lead: 'V1',
    cause: 'The right bundle does not carry the signal. The left ventricle fires on time, and the right one is late. It can be harmless, or a sign of strain on the right side of the heart, such as from a clot in the lung.',
    see: 'The QRS is 120 ms or wider. V1 has a second, taller peak, like rabbit ears, with its T wave upside down. V6 starts normally and ends in a wide, shallow dip.',
  },
  {
    id: 'early', name: 'Early Beat (PVC)', tab: 'Early Beat', full: 'Premature Ventricular Beat', rate: 72, parts: WELL, extra: { kind: 'early', after: 3, wait: 430 },
    cause: 'A spot in the ventricle fires before its turn. Its wave travels through muscle instead of the fast wiring. These are common, even in healthy hearts. Low potassium or magnesium makes them likelier.',
    see: 'A wide beat of a different shape arrives early with no P wave before it, its T wave pointing the other way. Then a pause: the next P wave reached an AV node that was still resting.',
  },
  {
    id: 'af', name: 'Atrial Fibrillation', tab: 'AFib', full: 'Atrial Fibrillation', rate: 80, parts: WELL, fibrillation: 'atria',
    cause: 'Many small waves wander through the atria at once and never settle. The AV node is hit from all sides and lets some through. Clots can form in the still atria and cause a stroke.',
    see: 'Irregularly irregular: no P waves, only a restless baseline, and narrow QRS complexes with no pattern to the gaps between them.',
  },
  {
    id: 'vt', name: 'Ventricular Tachycardia', tab: 'V-Tach', full: 'Ventricular Tachycardia', rate: 84, parts: WELL, extra: { kind: 'circuit', rate: 170 },
    cause: 'A circuit or a spot low in the ventricles has taken over, often around the scar of an old heart attack. This is an emergency: the heart has little time to fill, and it can turn into ventricular fibrillation.',
    see: 'Wide complexes, fast and even. The atria keep their own time, but their P waves are buried here.',
  },
  {
    id: 'vf', name: 'Ventricular Fibrillation', tab: 'V-Fib', full: 'Ventricular Fibrillation', rate: 80, parts: WELL, fibrillation: 'ventricles',
    cause: 'The ventricles hold many broken waves that chase each other. The muscle quivers and pumps no blood. This is a cardiac arrest: it needs CPR and a defibrillator at once. Blocked heart arteries are the most common cause.',
    see: 'No QRS anywhere. Only a ragged line that never repeats.',
  },
];

export const rhythm = (id) => RHYTHMS.find((r) => r.id === id);

/** What a rhythm is made of, without the words. */
export const setup = ({ rate, parts, extra, fibrillation }) => ({ rate, parts, extra: extra ?? null, fibrillation: fibrillation ?? null });
