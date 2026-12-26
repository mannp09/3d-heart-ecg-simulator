// Turns a distance shape into triangles, by surface nets: one point in every
// small cube the surface passes through, pulled onto the surface itself.

/**
 * box is { min, max }, step is the cube size in millimeters. Big blocks that
 * the surface cannot reach are skipped, which is most of them.
 */
export function mesh(shape, { min, max }, step) {
  const BLOCK = 8;
  const blocks = min.map((lo, k) => Math.ceil((max[k] - lo) / step / BLOCK));
  const size = blocks.map((n) => n * BLOCK + 1);
  const [nx, ny, nz] = size;
  const at = (i, j, k) => i + nx * (j + ny * k);
  const field = new Float32Array(nx * ny * nz).fill(NaN);
  const active = [];
  const half = (BLOCK * step) / 2;
  const reach = half * Math.sqrt(3) * 1.5; // shapes stretch distance a little, so leave room

  for (let c = 0; c < blocks[2]; c++) for (let b = 0; b < blocks[1]; b++) for (let a = 0; a < blocks[0]; a++) {
    const middle = [a, b, c].map((n, k) => min[k] + n * BLOCK * step + half);
    if (Math.abs(shape(...middle)) > reach) continue;
    active.push([a, b, c]);
    for (let k = c * BLOCK; k <= (c + 1) * BLOCK; k++) for (let j = b * BLOCK; j <= (b + 1) * BLOCK; j++) for (let i = a * BLOCK; i <= (a + 1) * BLOCK; i++) {
      const n = at(i, j, k);
      if (Number.isNaN(field[n])) field[n] = shape(min[0] + i * step, min[1] + j * step, min[2] + k * step);
    }
  }

  const points = [];
  const own = new Int32Array(field.length).fill(-1);
  const corner = [0, 1, nx, nx + 1, nx * ny, nx * ny + 1, nx * ny + nx, nx * ny + nx + 1];
  const eachCube = (visit) => {
    for (const [a, b, c] of active) {
      for (let k = c * BLOCK; k < (c + 1) * BLOCK; k++) for (let j = b * BLOCK; j < (b + 1) * BLOCK; j++) for (let i = a * BLOCK; i < (a + 1) * BLOCK; i++) visit(i, j, k, at(i, j, k));
    }
  };

  eachCube((i, j, k, n) => {
    let sum = 0, x = 0, y = 0, z = 0;
    // Average the crossings on the twelve edges.
    for (let p = 0; p < 8; p++) for (let bit = 1; bit < 8; bit <<= 1) {
      if (p & bit) continue;
      const u = field[n + corner[p]], v = field[n + corner[p | bit]];
      if (u < 0 === v < 0) continue;
      const t = u / (u - v);
      x += (p & 1) + (bit === 1 ? t : 0);
      y += ((p >> 1) & 1) + (bit === 2 ? t : 0);
      z += ((p >> 2) & 1) + (bit === 4 ? t : 0);
      sum++;
    }
    if (!sum) return;
    own[n] = points.length / 3;
    points.push(min[0] + (i + x / sum) * step, min[1] + (j + y / sum) * step, min[2] + (k + z / sum) * step);
  });

  const faces = [];
  const quad = (a, b, c, d, flip) => {
    if (a < 0 || b < 0 || c < 0 || d < 0) return;
    if (flip) faces.push(a, b, c, a, c, d);
    else faces.push(a, c, b, a, d, c);
  };
  const [X, Y, Z] = [1, nx, nx * ny];
  eachCube((i, j, k, n) => {
    const here = field[n] < 0;
    if (j && k && here !== field[n + X] < 0) quad(own[n], own[n - Y], own[n - Y - Z], own[n - Z], here);
    if (i && k && here !== field[n + Y] < 0) quad(own[n], own[n - Z], own[n - Z - X], own[n - X], here);
    if (i && j && here !== field[n + Z] < 0) quad(own[n], own[n - X], own[n - X - Y], own[n - Y], here);
  });

  return { points: new Float32Array(points), faces: new Uint32Array(faces) };
}
