// A lead looks at the heart's electric arrow from one direction and writes down
// how much of it points that way. Zero degrees is the patient's left, and the
// angle grows clockwise as you face them, which is the clinical convention.

export const LEADS = [
  { id: 'I', angle: 0 },
  { id: 'II', angle: 60 },
  { id: 'III', angle: 120 },
  { id: 'aVR', angle: -150 },
  { id: 'aVL', angle: -30 },
  { id: 'aVF', angle: 90 },
];

export const wrap = (angle) => ((((angle + 180) % 360) + 360) % 360) - 180;

/** The unit direction of a lead, in heart coordinates. */
export const direction = (angle) => [Math.cos((angle * Math.PI) / 180), -Math.sin((angle * Math.PI) / 180), 0];

/**
 * aVR, aVL and aVF compare one limb with the average of the other two. On an
 * even triangle that makes them smaller than I, II and III by this much.
 */
const LIMB = Math.sqrt(3) / 2;
const isLimb = (angle) => LEADS.slice(3).some((lead) => lead.angle === wrap(angle));

/** One lead's trace, in millivolts. */
export function trace([x, y], angle) {
  const [dx, dy] = direction(angle);
  const size = isLimb(angle) ? LIMB : 1;
  return x.map((v, n) => (v * dx + y[n] * dy) * size);
}

/** The lead whose angle is within a few degrees, if there is one. */
export const nearLead = (angle, within = 6) => LEADS.find((lead) => Math.abs(wrap(angle - lead.angle)) <= within) ?? null;
