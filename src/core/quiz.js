// Picks what to ask. The strip itself is worked out fresh each time.

/** How far the rate may wander without turning a rhythm into another one. */
export const RANGE = {
  normal: [64, 94], fast: [112, 150], slow: [46, 54], first: [58, 72], wenckebach: [80, 82], mobitz2: [66, 88], complete: [70, 95],
  left: [64, 90], right: [64, 90], early: [62, 80], af: [80, 80], vt: [70, 95], vf: [80, 80],
};

/** Rhythms that are easy to mix up, so the wrong answers are worth thinking about. */
const NEAR = {
  normal: ['first', 'slow', 'fast'], fast: ['vt', 'af', 'normal'], slow: ['complete', 'normal', 'first'],
  first: ['normal', 'wenckebach', 'slow'], wenckebach: ['mobitz2', 'first', 'complete'],
  mobitz2: ['wenckebach', 'complete', 'early'], complete: ['wenckebach', 'mobitz2', 'slow'],
  left: ['right', 'normal', 'vt'], right: ['left', 'normal', 'early'], early: ['wenckebach', 'af', 'normal'],
  af: ['fast', 'wenckebach', 'vf'], vt: ['vf', 'fast', 'left'], vf: ['vt', 'af', 'fast'],
};

const pick = (list, random) => list[Math.floor(random() * list.length)];

/** A question: which rhythm, at what rate, and four answers in a fixed order. */
export function ask(ids, recent, random) {
  const fresh = ids.filter((id) => !recent.includes(id));
  const answer = pick(fresh.length ? fresh : ids, random);
  const [low, high] = RANGE[answer];
  const options = [answer, ...NEAR[answer]].sort((a, b) => ids.indexOf(a) - ids.indexOf(b));
  return { answer, rate: Math.round(low + (high - low) * random()), options };
}
