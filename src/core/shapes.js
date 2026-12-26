// Signed distance shapes: negative inside, positive outside, in millimeters.
// Everything the heart is made of is one of these, blended together.

export const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
export const add = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];
export const unit = (a) => {
  const n = Math.hypot(...a);
  return [a[0] / n, a[1] / n, a[2] / n];
};
export const clamp = (x, lo, hi) => Math.min(hi, Math.max(lo, x));
export const smoothstep = (lo, hi, x) => {
  const t = clamp((x - lo) / (hi - lo), 0, 1);
  return t * t * (3 - 2 * t);
};

/** Union with a fillet of about k millimeters. */
export function blend(a, b, k) {
  const h = Math.max(k - Math.abs(a - b), 0) / k;
  return Math.min(a, b) - h * h * k * 0.25;
}

/** Intersection with the same fillet. */
export const carve = (a, b, k) => -blend(-a, -b, k);

const UPRIGHT = [[1, 0, 0], [0, 1, 0], [0, 0, 1]];

/** An ellipsoid, with its axes along a frame of three unit vectors. */
export function ellipsoid([cx, cy, cz], [ra, rb, rc], [u, v, w] = UPRIGHT) {
  return (x, y, z) => {
    const px = x - cx, py = y - cy, pz = z - cz;
    const a = (px * u[0] + py * u[1] + pz * u[2]) / ra;
    const b = (px * v[0] + py * v[1] + pz * v[2]) / rb;
    const c = (px * w[0] + py * w[1] + pz * w[2]) / rc;
    const k0 = Math.sqrt(a * a + b * b + c * c);
    if (k0 < 1e-6) return -Math.min(ra, rb, rc);
    const k1 = Math.sqrt((a * a) / (ra * ra) + (b * b) / (rb * rb) + (c * c) / (rc * rc));
    return (k0 * (k0 - 1)) / k1;
  };
}

/** A smooth curve through the points, each of any number of values. */
export function curve(points, steps) {
  const at = (i) => points[clamp(i, 0, points.length - 1)];
  const out = [];
  for (let i = 0; i < points.length - 1; i++) {
    const [p, q, r, s] = [at(i - 1), at(i), at(i + 1), at(i + 2)];
    for (let k = 0; k < steps; k++) {
      const t = k / steps;
      out.push(q.map((_, n) => 0.5 * (2 * q[n] + (r[n] - p[n]) * t
        + (2 * p[n] - 5 * q[n] + 4 * r[n] - s[n]) * t * t
        + (3 * q[n] - p[n] - 3 * r[n] + s[n]) * t * t * t)));
    }
  }
  out.push(points.at(-1).slice());
  return out;
}

/** A tube through [x, y, z, radius] points. */
export function tube(points, steps = 5) {
  const line = curve(points, steps);
  const n = line.length - 1;
  const seg = new Float64Array(n * 9);
  const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i <= n; i++) {
    for (let k = 0; k < 3; k++) {
      lo[k] = Math.min(lo[k], line[i][k] - line[i][3]);
      hi[k] = Math.max(hi[k], line[i][k] + line[i][3]);
    }
    if (i === n) break;
    const [a, b] = [line[i], line[i + 1]];
    const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
    seg.set([...a.slice(0, 3), ...d, 1 / Math.max(dot(d, d), 1e-9), a[3], b[3] - a[3]], i * 9);
  }
  return (x, y, z) => {
    // Far away, the distance to the box around it is close enough.
    const bx = Math.max(lo[0] - x, 0, x - hi[0]), by = Math.max(lo[1] - y, 0, y - hi[1]), bz = Math.max(lo[2] - z, 0, z - hi[2]);
    const far = Math.sqrt(bx * bx + by * by + bz * bz);
    if (far > 12) return far;
    let best = Infinity;
    for (let i = 0; i < seg.length; i += 9) {
      const px = x - seg[i], py = y - seg[i + 1], pz = z - seg[i + 2];
      const t = clamp((px * seg[i + 3] + py * seg[i + 4] + pz * seg[i + 5]) * seg[i + 6], 0, 1);
      const qx = px - seg[i + 3] * t, qy = py - seg[i + 4] * t, qz = pz - seg[i + 5] * t;
      best = Math.min(best, Math.sqrt(qx * qx + qy * qy + qz * qz) - seg[i + 7] - seg[i + 8] * t);
    }
    return best;
  };
}

/** Which way is out: the direction the distance grows. */
export function slope(shape, [x, y, z], e = 0.6) {
  return unit([
    shape(x + e, y, z) - shape(x - e, y, z),
    shape(x, y + e, z) - shape(x, y - e, z),
    shape(x, y, z + e) - shape(x, y, z - e) || 1e-9,
  ]);
}

/** Slide a point along the slope until it sits on the surface, lifted by some millimeters. */
export function settle(shape, point, lift = 0) {
  let p = point;
  for (let i = 0; i < 8; i++) p = add(p, slope(shape, p), clamp(lift - shape(...p), -6, 6));
  return p;
}
