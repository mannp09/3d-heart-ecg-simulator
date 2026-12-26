// The wiring, part by part: what each does, and what happens when it is slow or stopped.

export const PART_WORDS = {
  sa: {
    name: 'SA Node', full: 'Sinus Node',
    job: 'The natural pacemaker, high in the right atrium. It fires by itself, and every normal beat starts here.',
    slow: 'Firing at half the rate. If that gets slower than the backup near the AV node, the backup steps in.',
    blocked: 'Silent. After a pause, a backup near the AV node takes over at a little over 40 a minute, with no P wave before it.',
  },
  av: {
    name: 'AV Node', full: 'AV Node',
    job: 'The only way from the atria to the ventricles. It holds the wave for about a tenth of a second, so the atria can finish emptying first. That wait is about half of the PR interval.',
    slow: 'Taking about twice as long, and needing longer to recover. Now raise the heart rate and see what it can no longer keep up with.',
    blocked: 'Nothing passes. The atria and the ventricles each keep their own time.',
  },
  his: {
    name: 'His Bundle', full: 'Bundle Of His',
    job: 'A short, fast cable from the AV node into the wall between the ventricles, where it splits in two.',
    slow: 'Slow here looks like a slow AV node from outside. The trace alone cannot tell you which one it is.',
    blocked: 'The block is now below the backup in the junction, so the ventricles fall back on their own: slower still, and wide.',
  },
  left: {
    name: 'Left Bundle', full: 'Left Bundle Branch',
    job: 'Feeds the left ventricle, the big one that pumps to the whole body. It spreads into a net of fast fibers that sets off the inner wall almost at once.',
    slow: 'The left side starts a little late, so the wave crosses the wall between the ventricles the wrong way at first. The change is small, and not enough to call it a block.',
    blocked: 'The left ventricle waits for the wave to creep over from the right. The QRS widens to 120 ms or more. Look at V1 and V6.',
  },
  right: {
    name: 'Right Bundle', full: 'Right Bundle Branch',
    job: 'A thin cable down the right side of the wall between the ventricles, feeding the one that pumps to the lungs.',
    slow: 'The right side starts a little late. The change is small: the left side is still working when the right one catches up.',
    blocked: 'The right ventricle goes last, by itself. That late wave points to the right, so V1 gets a second peak and lead I dips at the end.',
  },
};

/** Words for wirings that are not one of the listed rhythms. */
export const OTHER = {
  mixed: { full: 'Your Own Wiring', cause: 'More than one part is changed. Real hearts do this too.', see: 'Check each piece by itself: is there a P wave, does it lead to a QRS, how long is the gap, and how wide is the QRS?' },
  mild: { full: 'A Small Delay', cause: 'One part is slower than it should be, but not by enough to count as a block.', see: 'Compare it with Normal. The difference is a few hundredths of a second.' },
  backup: { full: 'Junctional Backup', cause: 'The sinus node is silent or too slow, so a pacemaker beside the AV node has taken over.', see: 'Narrow, even QRS complexes at a little over 40 a minute, with no P wave leading to them.' },
  twoToOne: { full: 'Second-Degree AV Block, 2:1', cause: 'Every second wave finds the AV node still resting, so only half of them get through.', see: 'Two P waves for each QRS. With every other beat lost there are never two PR intervals in a row to compare, so the strip alone cannot say Mobitz I or Mobitz II.' },
  completeLow: { full: 'Complete Block, Low Down', cause: 'The block sits below the junction, so only the ventricles are left to pace themselves.', see: 'P waves march on alone. The QRS complexes are wide and come only about 33 times a minute.' },
};
