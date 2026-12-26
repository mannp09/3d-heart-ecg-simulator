// Carries the state of the muscle to the graphics card as a small 3D picture,
// so the wave can be drawn smoothly between the cubes it was worked out on.

import * as THREE from '../../vendor/three/three.module.min.js';
import { MIN, SIZE, STEP } from '../core/tissue.js';
import { readState } from '../core/state.js';

const REACH = 2; // cubes: how far past the muscle the picture extends

export class Field {
  constructor(tissue) {
    this.tissue = tissue;
    this.state = new Uint8Array(tissue.count * 3);
    const [nx, ny, nz] = SIZE;
    const total = nx * ny * nz;
    this.wave = this.picture(new Uint8Array(total * 4), THREE.RGBAFormat);
    this.pull = this.picture(new Uint8Array(total * 2), THREE.RGFormat);
    this.spots = this.fill();
    // Average pull, for the vessels, which move with the whole chamber.
    this.mean = new THREE.Vector2();
    this.uniforms = {
      uWave: { value: this.wave },
      uPull: { value: this.pull },
      uMean: { value: this.mean },
      uMin: { value: new THREE.Vector3(...MIN).subScalar(STEP / 2) },
      uSpan: { value: new THREE.Vector3(nx, ny, nz).multiplyScalar(STEP) },
    };
  }

  picture(data, format) {
    const texture = new THREE.Data3DTexture(data, ...SIZE);
    texture.format = format;
    texture.minFilter = texture.magFilter = THREE.LinearFilter;
    texture.unpackAlignment = 1;
    return texture;
  }

  /** For each point of the picture near muscle: the nearest atrial and ventricular cube. */
  fill() {
    const { index, ventricle } = this.tissue;
    const [nx, ny, nz] = SIZE;
    const spots = [];
    const near = [];
    for (let c = -REACH; c <= REACH; c++) for (let b = -REACH; b <= REACH; b++) for (let a = -REACH; a <= REACH; a++) near.push([a, b, c, a * a + b * b + c * c]);
    near.sort((p, q) => p[3] - q[3]);
    for (let k = 0; k < nz; k++) for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
      const found = [-1, -1]; // atrial, ventricular
      for (const [a, b, c] of near) {
        const [x, y, z] = [i + a, j + b, k + c];
        if (x < 0 || y < 0 || z < 0 || x >= nx || y >= ny || z >= nz) continue;
        const n = index[x + nx * (y + ny * z)];
        if (n >= 0 && found[ventricle[n]] < 0) found[ventricle[n]] = n;
        if (found[0] >= 0 && found[1] >= 0) break;
      }
      if (found[0] >= 0 || found[1] >= 0) spots.push(i + nx * (j + ny * k), ...found);
    }
    return Int32Array.from(spots);
  }

  update(fires, t) {
    const { tissue, state, spots } = this;
    readState(fires, tissue.count, t, state);
    const wave = this.wave.image.data, pull = this.pull.image.data;
    for (let s = 0; s < spots.length; s += 3) {
      const at = spots[s];
      for (let side = 0; side < 2; side++) {
        const n = spots[s + 1 + side];
        if (n < 0) continue;
        wave[at * 4 + side * 2] = state[n * 3];
        wave[at * 4 + side * 2 + 1] = state[n * 3 + 1];
        pull[at * 2 + side] = state[n * 3 + 2];
      }
    }
    const sum = [0, 0], many = [0, 0];
    for (let n = 0; n < tissue.count; n += 7) {
      sum[tissue.ventricle[n]] += state[n * 3 + 2];
      many[tissue.ventricle[n]]++;
    }
    this.mean.set(sum[0] / many[0] / 255, sum[1] / many[1] / 255);
    this.wave.needsUpdate = this.pull.needsUpdate = true;
  }
}
