// Where the ultrasound probe is, and which way its picture plane faces. The
// words match the ones used at the bedside: turn, flex, and the angle of the
// crystal from 0 to 180 degrees.

import { add, dot, unit } from './shapes.js';

const rad = Math.PI / 180;
const mix = (a, b, turn) => {
  const [c, s] = [Math.cos(turn * rad), Math.sin(turn * rad)];
  return [0, 1, 2].map((k) => a[k] * c + b[k] * s);
};
const back = (a) => a.map((v) => -v);

/** The middle of the esophagus and stomach, from the throat down: the probe lies along it. */
export const GULLET = [[-2, 118, -46], [-3, 96, -48], [-5, 76, -50], [-7, 52, -52], [-7, 28, -57], [-4, 6, -59], [0, -16, -58], [2, -36, -50]];

/**
 * Returns the plane as { at, right, down, facing }: the probe, the two
 * directions of the picture, and the side the picture is seen from.
 * turn: to the patient's right. flex: the tip bends forward. lean: the tip
 * bends to the patient's right. angle: how far the crystal has turned.
 */
export function plane({ at, turn = 0, flex = 0, lean = 0, angle = 0 }) {
  let across = [1, 0, 0], up = [0, 1, 0], ahead = [0, 0, 1]; // standing behind the heart, looking forward
  [ahead, across] = [mix(ahead, back(across), turn), mix(across, ahead, turn)];
  [ahead, up] = [mix(ahead, up, flex), mix(up, back(ahead), flex)];
  [up, across] = [mix(up, across, lean), mix(across, back(up), lean)];
  const right = mix(across, up, angle);
  const facing = unit([
    ahead[1] * right[2] - ahead[2] * right[1],
    ahead[2] * right[0] - ahead[0] * right[2],
    ahead[0] * right[1] - ahead[1] * right[0],
  ]);
  return { at, right, down: ahead, facing, shaft: up };
}

export const HALF = 45; // degrees to each side of the middle

/** A point of the picture in the heart, from millimeters across and down. */
export const onPlane = ({ at, right, down }, x, y) => add(add(at, right, x), down, y);
/** A point of the heart on the picture: across, down, and how far off the plane it is. */
export const onPicture = ({ at, right, down, facing }, p) => {
  const d = add(p, at, -1);
  return [dot(d, right), dot(d, down), dot(d, facing)];
};
export const inFan = (x, y, deep) => y > 0 && Math.abs(x) <= y * Math.tan(HALF * rad) && Math.hypot(x, y) <= deep;
