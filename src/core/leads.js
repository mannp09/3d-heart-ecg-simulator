// A lead looks at the heart's electric arrow from one direction and writes down
// how much of it points that way. Zero degrees is the patient's left, and the
// angle grows clockwise as you face them, which is the clinical convention.
//
// A lead is either an angle, for one that looks from the limbs, or the name of
// a chest lead.

export const LEADS = [
  { id: 'I', angle: 0 },
  { id: 'II', angle: 60 },
  { id: 'III', angle: 120 },
  { id: 'aVR', angle: -150 },
  { id: 'aVL', angle: -30 },
  { id: 'aVF', angle: 90 },
];

/**
 * The chest leads. `sees` is how strongly each one reads the arrow's left, down
 * and back parts: the table Dower and others published in 1980 for rebuilding
 * these leads from the arrow. It allows for the electrodes being close, and for
 * the shape of the chest. `where` is the place the electrode goes.
 */
export const CHEST = [
  { id: 'V1', sees: [-0.515, 0.157, -0.917], where: 'Fourth rib space, right of the breastbone' },
  { id: 'V2', sees: [0.044, 0.164, -1.387], where: 'Fourth rib space, left of the breastbone' },
  { id: 'V3', sees: [0.882, 0.098, -1.277], where: 'Between V2 and V4' },
  { id: 'V4', sees: [1.213, 0.127, -0.601], where: 'Fifth rib space, below the middle of the collarbone' },
  { id: 'V5', sees: [1.125, 0.127, -0.086], where: 'Level with V4, front of the armpit' },
  { id: 'V6', sees: [0.831, 0.076, 0.23], where: 'Level with V4, middle of the armpit' },
];

/** This heart sits turned a little to the left of the one behind that table. */
const TURNED = (18 * Math.PI) / 180;

export const wrap = (angle) => ((((angle + 180) % 360) + 360) % 360) - 180;

export const isChest = (lead) => typeof lead === 'string';

/** The unit direction of a limb lead, in heart coordinates. */
const facing = (angle) => [Math.cos((angle * Math.PI) / 180), -Math.sin((angle * Math.PI) / 180), 0];

/**
 * aVR, aVL and aVF compare one limb with the average of the other two. On an
 * even triangle that makes them smaller than I, II and III by this much.
 */
const LIMB = Math.sqrt(3) / 2;

/** How much of each part of the arrow a lead writes down. */
const kept = new Map(CHEST.map(({ id, sees: [left, down, back] }) => {
  const [c, s] = [Math.cos(TURNED), Math.sin(TURNED)];
  return [id, [left * c + back * s, -down, left * s - back * c]];
}));
function weights(lead) {
  if (isChest(lead)) return kept.get(lead);
  const size = LEADS.slice(3).some(({ angle }) => angle === wrap(lead)) ? LIMB : 1;
  return facing(lead).map((v) => v * size);
}

/** The unit direction a lead looks from. */
export function direction(lead) {
  const [x, y, z] = weights(lead);
  const size = Math.hypot(x, y, z);
  return [x / size, y / size, z / size];
}

/** One lead's trace, in millivolts. */
export function trace([x, y, z], lead) {
  const [a, b, c] = weights(lead);
  return x.map((v, n) => v * a + y[n] * b + z[n] * c);
}

/** The limb lead whose angle is within a few degrees, if there is one. */
export const nearLead = (angle, within = 6) => LEADS.find((lead) => Math.abs(wrap(angle - lead.angle)) <= within) ?? null;

/** What to call a lead: its name, or its angle. */
export const leadName = (lead) => (isChest(lead) ? lead : nearLead(lead, 0)?.id ?? `${lead}°`);

/** Bundle branch blocks are read in V1 and V6 together, so those two are shown as a pair. */
export const shownWith = (lead, rhythm) => (['left', 'right'].includes(rhythm) && ['V1', 'V6'].includes(lead) ? ['V1', 'V6'] : [lead]);
