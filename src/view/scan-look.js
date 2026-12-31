// How the ultrasound heart is drawn: the solid one, its cut face, and the gray
// picture on the screen. All three read the same block of numbers.

import * as THREE from '../../vendor/three/three.module.min.js';
import { BOX, COARSE, COARSE_SIZE, GRID, SIZE } from '../core/volume.js';
import { GRAIN } from './materials.js';

export const EDGES = ['#ff9f0a', '#64d2ff']; // the left and the right side of the picture

const picture = (data, size, type) => {
  const t = new THREE.Data3DTexture(data, ...size);
  t.format = THREE.RGBAFormat;
  t.type = type;
  t.minFilter = t.magFilter = THREE.LinearFilter;
  t.unpackAlignment = 1;
  t.needsUpdate = true;
  return t;
};
const half = (list) => Uint16Array.from(list, THREE.DataUtils.toHalfFloat);

/** Everything the three looks share. */
export function shared(block, move) {
  return {
    uBlock: { value: picture(block, SIZE, THREE.UnsignedByteType) },
    uMoveV: { value: picture(half(move.V), COARSE_SIZE, THREE.HalfFloatType) },
    uMoveA: { value: picture(half(move.A), COARSE_SIZE, THREE.HalfFloatType) },
    uPull: { value: new THREE.Vector2() }, // how hard the atria and the ventricles pull
    uAt: { value: new THREE.Vector3() },
    uRight: { value: new THREE.Vector3(1, 0, 0) },
    uDown: { value: new THREE.Vector3(0, 0, 1) },
    uFacing: { value: new THREE.Vector3(0, 1, 0) },
    uDeep: { value: 100 },
  };
}

const v3 = (a) => `vec3(${a.map((v) => v.toFixed(4)).join(', ')})`;
const LOOKUP = /* glsl */ `
  uniform highp sampler3D uBlock;
  uniform highp sampler3D uMoveV;
  uniform highp sampler3D uMoveA;
  uniform vec2 uPull;
  uniform vec3 uAt; uniform vec3 uRight; uniform vec3 uDown; uniform vec3 uFacing;
  uniform float uDeep;
  const vec3 LOW = ${v3(BOX.min)};
  vec3 moved(vec3 p) {
    vec3 at = ((p - LOW) / ${COARSE.toFixed(1)} + 0.5) / ${v3(COARSE_SIZE)};
    return textureLod(uMoveV, at, 0.0).xyz * uPull.y + textureLod(uMoveA, at, 0.0).xyz * uPull.x;
  }
  // Which resting point has moved to p: guess, and correct the guess.
  vec3 rest(vec3 p) {
    vec3 q = p - moved(p);
    for (int i = 0; i < 4; i++) q = mix(q, p - moved(q), 0.8);
    return q;
  }
  // x: past the outside, y: past the nearest blood, both in millimeters. z: right blood or left. w: muscle.
  vec4 look(vec3 q) {
    vec4 b = textureLod(uBlock, ((q - LOW) / ${GRID.toFixed(2)} + 0.5) / ${v3(SIZE)}, 0.0);
    return vec4((b.xy * 2.0 - 1.0) * 12.0, (b.z * 2.0 - 1.0) * 8.0, b.w);
  }
  float inFan(vec2 p) { return p.y > 0.0 && abs(p.x) < p.y && length(p) < uDeep ? 1.0 : 0.0; }
`;

export const bend = (shader, uniforms) => {
  Object.assign(shader.uniforms, uniforms);
  shader.vertexShader = shader.vertexShader
    .replace('#include <common>', `#include <common>\n${LOOKUP}\nvarying vec3 vRest;`)
    .replace('#include <begin_vertex>', 'vRest = position;\nvec3 transformed = position + moved(position);');
};

/** The solid heart. */
export function solid(uniforms) {
  const material = new THREE.MeshPhysicalMaterial({
    vertexColors: true, roughness: 0.5, clearcoat: 0.5, clearcoatRoughness: 0.3, specularIntensity: 0.4, envMapIntensity: 0.6, clipShadows: true, side: THREE.DoubleSide,
  });
  material.onBeforeCompile = (shader) => {
    bend(shader, uniforms);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\nvarying vec3 vRest;\n${GRAIN}`)
      .replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb *= 0.78 + 0.44 * grain(vRest);');
  };
  return material;
}

export function depthOf(uniforms) {
  const material = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking });
  material.onBeforeCompile = (shader) => bend(shader, uniforms);
  return material;
}

/** The cut face: flesh where the plane meets flesh, and nothing where it meets blood, so you look into the chambers. */
export function face(uniforms) {
  return new THREE.ShaderMaterial({
    uniforms,
    side: THREE.DoubleSide,
    vertexShader: `
      varying vec2 vAt;
      void main() { vAt = vec2(position.x, -position.y); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: `
      ${LOOKUP}
      ${GRAIN}
      varying vec2 vAt;
      void main() {
        vec3 q = rest(uAt + uRight * vAt.x + uDown * vAt.y);
        vec4 b = look(q);
        float deep = min(-b.x, b.y); // into the flesh
        if (deep < 0.0) discard;
        vec3 color = mix(vec3(0.80, 0.42, 0.34), vec3(0.62, 0.115, 0.09), b.w) * (0.74 + 0.5 * grain(q));
        color = mix(vec3(0.92, 0.62, 0.54), color, smoothstep(0.1, 1.0, deep));
        color *= mix(0.34, 1.0, inFan(vAt));
        gl_FragColor = vec4(color, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
}

/** The screen. uPlain 0 is the gray ultrasound, 1 the same cut in color. */
export function screen(uniforms) {
  return new THREE.ShaderMaterial({
    uniforms: { ...uniforms, uPlain: { value: 0 }, uTick: { value: 0 }, uView: { value: new THREE.Vector4() } },
    depthTest: false,
    depthWrite: false,
    vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
    fragmentShader: `
      ${LOOKUP}
      ${GRAIN}
      uniform float uPlain; uniform float uTick; uniform vec4 uView; // width, height, top and scale, in pixels
      varying vec2 vUv;
      float speck(vec2 p, float t) { return noise(vec3(p, t)); }
      void main() {
        vec2 at = vec2((vUv.x - 0.5) * uView.x, (1.0 - vUv.y) * uView.y - uView.z) / uView.w; // millimeters
        float far = length(at), turn = atan(at.x, at.y);
        float soft = 0.7 / uView.w;
        float inside = smoothstep(0.0, soft * 2.0, (at.y - abs(at.x)) * 0.707) * smoothstep(0.0, soft * 2.0, uDeep - far) * smoothstep(2.0, 3.0, far);
        if (inside <= 0.0) { gl_FragColor = vec4(0.0, 0.0, 0.0, 1.0); return; }
        vec3 p = uAt + uRight * at.x + uDown * at.y;
        vec3 q = rest(p);
        vec4 b = look(q);
        float flesh = smoothstep(-0.45, 0.45, min(-b.x, b.y));
        float outside = smoothstep(-0.4, 0.6, b.x) * smoothstep(-0.4, 0.4, b.y);
        vec3 color;
        if (uPlain > 0.5) {
          vec3 blood = mix(vec3(0.42, 0.07, 0.08), vec3(0.10, 0.15, 0.42), smoothstep(-0.6, 0.6, b.z));
          vec3 meat = mix(vec3(0.86, 0.62, 0.55), vec3(0.74, 0.36, 0.33), b.w) * (0.86 + 0.28 * grain(q));
          color = mix(blood, vec3(0.085), outside);
          color = mix(color, meat, flesh);
        } else {
          // How squarely the beam meets a surface decides how bright it echoes.
          vec3 beam = (uRight * at.x + uDown * at.y) / max(far, 0.01);
          float e = 1.2;
          float ahead = look(q + beam * e).y - look(q - beam * e).y;
          float face = clamp(abs(ahead) / (2.0 * e), 0.0, 1.0);
          float skin = look(q + beam * e).x - look(q - beam * e).x;
          float hit = clamp(abs(skin) / (2.0 * e), 0.0, 1.0);
          // Specks smear sideways more the deeper they are, since the beam widens.
          vec2 polar = vec2(turn * 62.0, far * 1.15);
          float specks = 0.50 * speck(polar, uTick) + 0.30 * speck(polar * vec2(2.1, 2.3), uTick * 1.7 + 9.0) + 0.45 * noise(q * vec3(0.8));
          specks = pow(clamp(specks, 0.0, 1.3), 1.7) * 1.9;
          float meat = mix(0.40, 0.33, b.w) * specks;
          float lining = exp(-pow((b.y - 0.3) / 1.0, 2.0)) * (0.10 + 0.85 * face * face) * (1.0 - outside);
          float sac = exp(-pow((b.x + 0.2) / 1.2, 2.0)) * (0.14 + 0.62 * hit) * smoothstep(0.0, 1.5, b.y);
          float haze = 0.13 * specks * exp(-max(b.x, 0.0) / 26.0) + 0.02;
          float blood = 0.018 + 0.05 * specks * specks * smoothstep(0.72, 1.0, speck(polar * 1.6, uTick * 2.0));
          float v = mix(blood, haze, outside);
          v = mix(v, meat, flesh) + (lining + sac) * (0.55 + 0.5 * specks);
          v *= mix(1.15, 0.72, smoothstep(20.0, uDeep, far)); // sound fades on the way
          v += 0.55 * exp(-far / 3.2) * specks;
          v *= 1.0 - 0.25 * smoothstep(0.6, 0.785, abs(turn));
          v = pow(clamp(v, 0.0, 1.0), 0.82);
          color = vec3(v * 0.97, v * 0.985, v);
        }
        gl_FragColor = vec4(color * inside, 1.0);
      }`,
  });
}
