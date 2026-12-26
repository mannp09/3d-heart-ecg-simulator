// The heart on its stage: camera, light, and everything that turns with it.

import * as THREE from '../../vendor/three/three.module.min.js';
import { OrbitControls } from '../../vendor/three/OrbitControls.js';
import { RoomEnvironment } from '../../vendor/three/RoomEnvironment.js';
import { squeeze } from '../core/anatomy.js';
import { belongs, pipes } from '../core/body.js';
import { WIRES, wiring } from '../core/wiring.js';
import { Field } from './field.js';
import { muscle, shadow, wires } from './materials.js';

const TARGET = new THREE.Vector3(4, 7, -4);
const VIEWS = {
  front: [0.10, 0.10, 1],
  open: [0.20, 0.42, 0.88],
  back: [-0.18, 0.12, -1],
  chest: [0.12, 0.55, 1],
};
const FAR = 610; // millimeters from the heart to the camera, on a square stage
const WIDTH = { tracts: 0.55, av: 1.5, his: 1.1, left: 0.95, right: 0.95, net: 0.42 };

export class Heart {
  constructor(canvas, maps, { still = false, onMove = () => {} } = {}) {
    Object.assign(this, { canvas, maps, still, onMove, kind: 'whole', bodies: {}, dirty: true });
    const renderer = (this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' }));
    renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.05;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFShadowMap;

    const scene = (this.scene = new THREE.Scene());
    scene.background = new THREE.Color(0);
    const room = new THREE.PMREMGenerator(renderer);
    scene.environment = room.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environmentIntensity = 0.34;
    room.dispose();

    this.camera = new THREE.PerspectiveCamera(20, 1, 200, 2400);
    this.lights();
    this.field = new Field(maps.tissue);
    this.skin = muscle(this.field);
    this.shade = shadow(this.field);
    this.wire();

    const controls = (this.controls = new OrbitControls(this.camera, canvas));
    Object.assign(controls, { enablePan: false, enableZoom: false, enableDamping: true, dampingFactor: 0.08, rotateSpeed: 0.8, minPolarAngle: 0.35, maxPolarAngle: 2.7 });
    controls.target.copy(TARGET);
    canvas.style.touchAction = 'pan-y'; // sideways turns the heart, up and down scrolls the page
    controls.addEventListener('change', () => (this.dirty = true));
    controls.addEventListener('start', () => (this.flight = null));
    this.camera.position.copy(this.placeFor('front'));
    controls.update();
    this.resize();
    new ResizeObserver(() => this.resize()).observe(canvas.parentElement);
  }

  lights() {
    // The lights ride with the camera, so the heart is well lit from every side.
    const rig = (this.rig = new THREE.Group());
    const key = new THREE.DirectionalLight(0xfff1e6, 1.75);
    key.position.set(-150, 210, 260);
    key.castShadow = true;
    key.shadow.mapSize.set(2048, 2048);
    Object.assign(key.shadow.camera, { left: -115, right: 115, top: 115, bottom: -115, near: 80, far: 620 });
    key.shadow.bias = -0.0004;
    key.shadow.normalBias = 1.4;
    key.shadow.radius = 5;
    const rim = new THREE.DirectionalLight(0x9fc0ff, 0.9);
    rim.position.set(170, 90, -300);
    const low = new THREE.DirectionalLight(0xff9a80, 0.5);
    low.position.set(60, -200, 60);
    for (const light of [key, rim, low]) rig.add(light, light.target);
    this.scene.add(rig);
  }

  /** The conduction system, drawn twice: once where it shows, once faintly through the wall. */
  wire() {
    const lines = wiring(this.maps);
    const paths = lines.map(({ part, path }) => path.map((p, i) => [...p, WIDTH[part] * (part === 'net' ? 1.25 - 0.6 * (i / path.length) : 1)]));
    const { points, normals, faces, from } = pipes(paths, 6);
    const geometry = new THREE.BufferGeometry();
    const wire = new Float32Array(from.length * 2);
    from.forEach(([which, i], n) => wire.set([WIRES.indexOf(lines[which].part), lines[which].delay[i]], n * 2));
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(points, 3));
    geometry.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
    geometry.setAttribute('wire', new THREE.BufferAttribute(wire, 2));
    this.addMotion(geometry, points);
    geometry.setIndex(faces);
    this.wireMaterials = [wires(this.field, { through: true }), wires(this.field, { through: false })];
    this.wireMeshes = this.wireMaterials.map((material, k) => {
      const m = new THREE.Mesh(geometry, material);
      m.renderOrder = 2 + k;
      m.frustumCulled = false;
      this.scene.add(m);
      return m;
    });
  }

  addMotion(geometry, points) {
    const count = points.length / 3;
    const V = new Float32Array(count * 3), A = new Float32Array(count * 3), part = new Float32Array(count * 2);
    for (let n = 0; n < count; n++) {
      const p = [points[n * 3], points[n * 3 + 1], points[n * 3 + 2]];
      const move = squeeze(p), { v, a } = belongs(p);
      V.set(move.V, n * 3);
      A.set(move.A, n * 3);
      part.set([v, a], n * 2);
    }
    geometry.setAttribute('squeezeV', new THREE.BufferAttribute(V, 3));
    geometry.setAttribute('squeezeA', new THREE.BufferAttribute(A, 3));
    geometry.setAttribute('part', new THREE.BufferAttribute(part, 2));
  }

  /** Shapes one of the two bodies in the background. */
  load(kind) {
    this.bodies[kind] ??= new Promise((done, fail) => {
      const worker = new Worker(new URL('./sculptor.js', import.meta.url), { type: 'module' });
      worker.onerror = fail;
      worker.onmessage = ({ data }) => {
        worker.terminate();
        done(this.bodyFrom(data.body));
      };
      worker.postMessage(kind);
    });
    return this.bodies[kind];
  }

  bodyFrom({ index, ...lists }) {
    const geometry = new THREE.BufferGeometry();
    for (const [name, list] of Object.entries(lists)) geometry.setAttribute(name, new THREE.BufferAttribute(list, name === 'part' ? 2 : 3));
    geometry.setIndex(new THREE.BufferAttribute(index, 1));
    const body = new THREE.Mesh(geometry, this.skin);
    body.customDepthMaterial = this.shade;
    body.castShadow = body.receiveShadow = true;
    body.frustumCulled = false;
    body.visible = false;
    this.scene.add(body);
    return body;
  }

  /** 'whole' or 'open'. Resolves when that body is on stage. */
  async show(kind) {
    this.kind = kind;
    const body = await this.load(kind);
    if (this.kind !== kind) return;
    for (const other of Object.values(this.bodies)) other.then((b) => (b.visible = b === body));
    await null;
    this.wireMaterials[0].uniforms.uStrength.value = kind === 'open' ? 0.1 : 0.3;
    for (const { uniforms } of this.wireMaterials) uniforms.uCut.value = kind === 'open' ? 1 : 0;
    this.dirty = true;
  }

  /** Where the camera stands for a view, far enough back to fit the stage. */
  placeFor(view) {
    const fit = Math.max(1, 0.97 / this.camera.aspect);
    return new THREE.Vector3(...VIEWS[view]).normalize().multiplyScalar(FAR * fit).add(TARGET);
  }

  /** Turn to a named view. */
  turnTo(view) {
    const to = this.placeFor(view);
    if (this.still) {
      this.camera.position.copy(to);
      this.controls.update();
      return;
    }
    this.flight = { from: new THREE.Spherical().setFromVector3(this.camera.position.clone().sub(TARGET)), to: new THREE.Spherical().setFromVector3(to.sub(TARGET)), start: performance.now() };
    const { from, to: end } = this.flight;
    if (end.theta - from.theta > Math.PI) end.theta -= 2 * Math.PI;
    if (from.theta - end.theta > Math.PI) end.theta += 2 * Math.PI;
  }

  /** Turn by a step, for buttons and keys. */
  nudge(sideways, up) {
    const s = new THREE.Spherical().setFromVector3(this.camera.position.clone().sub(TARGET));
    s.theta += sideways;
    s.phi = Math.min(2.7, Math.max(0.35, s.phi + up));
    this.camera.position.setFromSpherical(s).add(TARGET);
    this.controls.update();
    this.dirty = true;
  }

  resize() {
    const { clientWidth: w, clientHeight: h } = this.canvas.parentElement;
    if (!w || !h) return;
    this.renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    const out = this.camera.position.clone().sub(TARGET);
    this.camera.position.copy(out.setLength(FAR * Math.max(1, 0.97 / this.camera.aspect)).add(TARGET));
    this.controls.update();
    this.dirty = true;
  }

  /** Put the heart at one moment of a strip. */
  setMoment(strip, t) {
    this.field.update(strip.fires, t);
    const since = new Float32Array(6).fill(1e4), takes = new Float32Array(6).fill(1), dies = new Float32Array(6);
    for (const { part, t: from, end, blocked } of strip.wires) {
      const id = WIRES.indexOf(part === 'sa' ? 'tracts' : part);
      if (from > t || t - from > since[id]) continue;
      since[id] = t - from;
      takes[id] = part === 'sa' ? 75 : Math.max(end - from, 8);
      dies[id] = blocked ? 1 : 0;
    }
    for (const { uniforms } of this.wireMaterials) {
      uniforms.uSince.value = since;
      uniforms.uTakes.value = takes;
      uniforms.uDies.value = dies;
    }
    this.dirty = true;
  }

  choose(part) {
    const id = WIRES.indexOf(part === 'sa' ? 'tracts' : part);
    for (const { uniforms } of this.wireMaterials) uniforms.uChosen.value = id;
    this.dirty = true;
  }

  /** Where a point of the heart is on the stage, in pixels, and whether it faces away. */
  project([x, y, z]) {
    const p = new THREE.Vector3(x, y, z).project(this.camera);
    const { clientWidth: w, clientHeight: h } = this.canvas.parentElement;
    return [(p.x * 0.5 + 0.5) * w, (0.5 - p.y * 0.5) * h];
  }

  /** Draw if anything changed. Call once a frame. */
  frame(now) {
    if (this.flight) {
      const { from, to, start } = this.flight;
      const k = Math.min((now - start) / 900, 1);
      const e = 1 - (1 - k) ** 3;
      const s = new THREE.Spherical(from.radius + (to.radius - from.radius) * e, from.phi + (to.phi - from.phi) * e, from.theta + (to.theta - from.theta) * e);
      this.camera.position.setFromSpherical(s).add(TARGET);
      if (k === 1) this.flight = null;
      this.dirty = true;
    }
    this.controls.update();
    if (!this.dirty) return;
    this.dirty = false;
    this.rig.quaternion.copy(this.camera.quaternion);
    this.rig.position.copy(TARGET);
    this.renderer.render(this.scene, this.camera);
    this.onMove();
  }
}
