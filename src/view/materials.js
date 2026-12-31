// How the heart looks: wet muscle that lights up where the model says it is
// active, and wires that carry a bright pulse. All of it bends with the beat.

import * as THREE from '../../vendor/three/three.module.min.js';
import { CUT } from '../core/anatomy.js';

// Linear light. The page's legend uses the same three colors.
const SHARED = /* glsl */ `
  uniform highp sampler3D uWave;
  uniform highp sampler3D uPull;
  uniform vec2 uMean;
  uniform vec3 uMin;
  uniform vec3 uSpan;
  const vec3 FRONT = vec3(1.0, 0.44, 0.06);
  const vec3 ACTIVE = vec3(0.90, 0.13, 0.02);
  const vec3 RECOVER = vec3(0.05, 0.22, 0.95);
`;

/** Smooth noise, and the slanted fibers made from it. */
export const GRAIN = /* glsl */ `
  float hash(vec3 p) { p = fract(p * 0.3183 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
  float noise(vec3 x) {
    vec3 i = floor(x), f = fract(x);
    f = f * f * (3.0 - 2.0 * f);
    return mix(mix(mix(hash(i), hash(i + vec3(1,0,0)), f.x), mix(hash(i + vec3(0,1,0)), hash(i + vec3(1,1,0)), f.x), f.y),
               mix(mix(hash(i + vec3(0,0,1)), hash(i + vec3(1,0,1)), f.x), mix(hash(i + vec3(0,1,1)), hash(i + vec3(1,1,1)), f.x), f.y), f.z);
  }
  // Muscle fibers wind around the ventricles at a slant.
  float grain(vec3 p) {
    vec3 q = vec3(dot(p, vec3(0.30, 0.86, 0.42)), dot(p, vec3(0.80, -0.44, 0.40)) * 0.16, dot(p, vec3(0.52, 0.22, -0.82)) * 0.16);
    return noise(q * 0.6) * 0.7 + noise(q * 1.5) * 0.3;
  }
`;

const MOVE = /* glsl */ `
  attribute vec3 squeezeV;
  attribute vec3 squeezeA;
  attribute vec2 part;
  varying vec3 vRest;
  varying vec2 vPart;
  vec3 beat(vec3 rest) {
    vec2 here = texture(uPull, (rest - uMin) / uSpan).rg;
    return rest + squeezeV * mix(uMean.y, here.g, part.x) + squeezeA * mix(uMean.x, here.r, part.y);
  }
`;

/** Adds the beat to a standard material's vertex step. */
function bend(shader, field) {
  Object.assign(shader.uniforms, field.uniforms);
  shader.vertexShader = shader.vertexShader
    .replace('#include <common>', `#include <common>\n${SHARED}\n${MOVE}`)
    .replace('#include <begin_vertex>', 'vRest = position;\nvPart = part;\nvec3 transformed = beat(position);');
}

export function muscle(field) {
  const material = new THREE.MeshPhysicalMaterial({
    vertexColors: true, roughness: 0.46, metalness: 0, clearcoat: 0.6, clearcoatRoughness: 0.28, specularIntensity: 0.4, envMapIntensity: 0.5,
  });
  material.onBeforeCompile = (shader) => {
    bend(shader, field);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>
        ${SHARED}
        varying vec3 vRest;
        varying vec2 vPart;
        ${GRAIN}`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        float fibers = grain(vRest);
        diffuseColor.rgb *= 0.74 + 0.52 * fibers;`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        {
          vec3 dpx = dFdx(vRest), dpy = dFdy(vRest);
          float hx = grain(vRest + dpx) - fibers, hy = grain(vRest + dpy) - fibers;
          vec3 sx = dFdx(-vViewPosition), sy = dFdy(-vViewPosition);
          vec3 r1 = cross(sy, normal), r2 = cross(normal, sx);
          float det = dot(sx, r1);
          vec3 grad = sign(det) * (hx * r1 + hy * r2);
          normal = normalize(abs(det) * normal - 0.42 * max(vPart.x, vPart.y * 0.6) * grad);
        }`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        vec4 wave = texture(uWave, (vRest - uMin) / uSpan);
        vec2 share = max(vPart.yx, 0.0); // atria, ventricles
        vec2 now = (wave.rg * share.x + wave.ba * share.y) / max(share.x + share.y, 0.001); // front, active
        float muscle = min(share.x + share.y, 1.0);
        float facing = clamp(dot(normalize(vViewPosition), normal), 0.0, 1.0);
        vec3 body = mix(RECOVER * smoothstep(0.02, 0.45, now.y) * clamp(1.0 - 2.5 * now.x / (now.y + 0.02), 0.0, 1.0), ACTIVE, smoothstep(0.35, 0.85, now.y));
        diffuseColor.rgb *= 1.0 - 0.8 * smoothstep(0.0, 0.6, max(now.x, 0.75 * now.y)) * muscle;
        totalEmissiveRadiance += muscle * body * (0.16 + 0.30 * pow(1.0 - facing, 2.0)) * (0.7 + 0.6 * fibers);
        totalEmissiveRadiance += muscle * FRONT * pow(now.x, 1.7) * 1.05;`);
  };
  return material;
}

/** The same bending for the shadow, or it would show the heart at rest. */
export function shadow(field) {
  const material = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking });
  material.onBeforeCompile = (shader) => bend(shader, field);
  return material;
}

/** Wires glow by themselves. through draws the part hidden behind muscle, faintly. */
export function wires(field, { through }) {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    depthFunc: through ? THREE.GreaterDepth : THREE.LessEqualDepth,
    blending: THREE.AdditiveBlending,
    uniforms: {
      ...field.uniforms,
      uSince: { value: new Float32Array(6).fill(1e4) }, // milliseconds since each wire began to carry a pulse
      uTakes: { value: new Float32Array(6).fill(1) }, // and how long the pulse takes to cross it
      uDies: { value: new Float32Array(6) }, // 1 when it dies halfway
      uStrength: { value: through ? 0.34 : 1 },
      uChosen: { value: -1 },
      uCut: { value: 0 }, // 1 hides wires that lie in the part taken away
      uCutPoint: { value: new THREE.Vector3(...CUT.point) },
      uCutNormal: { value: new THREE.Vector3(...CUT.normal) },
    },
    vertexShader: `
      ${SHARED} ${MOVE}
      attribute vec2 wire; // which wire, how far along
      varying vec2 vWire;
      varying vec3 vNormalView;
      varying vec3 vView;
      void main() {
        vRest = position; vPart = part; vWire = wire;
        vec4 view = modelViewMatrix * vec4(beat(position), 1.0);
        vNormalView = normalMatrix * normal;
        vView = -view.xyz;
        gl_Position = projectionMatrix * view;
      }`,
    fragmentShader: `
      ${SHARED}
      uniform float uSince[6]; uniform float uTakes[6]; uniform float uDies[6];
      uniform float uStrength; uniform float uChosen; uniform float uCut; uniform vec3 uCutPoint; uniform vec3 uCutNormal;
      varying vec2 vWire; varying vec3 vRest; varying vec2 vPart; varying vec3 vNormalView; varying vec3 vView;
      void main() {
        if (uCut > 0.5 && dot(vRest - uCutPoint, uCutNormal) > 2.0) discard;
        int id = int(vWire.x + 0.5);
        float glow;
        if (id == 5) {
          glow = texture(uWave, (vRest - uMin) / uSpan).b;
        } else {
          float since = uSince[id] - vWire.y * uTakes[id];
          glow = smoothstep(-6.0, 0.0, since) * exp(-max(since, 0.0) / 45.0);
          if (uDies[id] > 0.5) glow *= smoothstep(0.62, 0.4, vWire.y);
        }
        float round = pow(clamp(dot(normalize(vNormalView), normalize(vView)), 0.0, 1.0), 0.8);
        float chosen = abs(uChosen - vWire.x) < 0.5 ? 1.0 : 0.0;
        vec3 color = vec3(0.62, 0.66, 0.74) * (id == 5 ? 0.05 : 0.20 + chosen * 0.6) + FRONT * glow * (id == 5 ? 0.8 : 1.6);
        gl_FragColor = vec4(color * round * uStrength, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
}
