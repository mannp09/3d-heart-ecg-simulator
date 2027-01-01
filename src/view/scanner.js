// The 3D half of the ultrasound section: the heart, the probe behind it, and
// the plane between them. It also paints the flat picture, since both come
// from the same block of numbers on the graphics card.

import * as THREE from '../../vendor/three/three.module.min.js';
import { OrbitControls } from '../../vendor/three/OrbitControls.js';
import { RoomEnvironment } from '../../vendor/three/RoomEnvironment.js';
import { squeeze } from '../core/chambers.js';
import { CHORDS, LEAFLETS, openness, swing } from '../core/leaflets.js';
import { GULLET, inFan, onPicture, onPlane } from '../core/probe.js';
import { SIZE } from '../core/volume.js';
import { bend, depthOf, EDGES, face, screen, shared, solid } from './scan-look.js';

const WHOLE = { middle: new THREE.Vector3(3, 17, -12), tall: 205 };
const LENS = 20; // degrees
const near = Math.tan((LENS / 2) * (Math.PI / 180));
const vec = (a) => new THREE.Vector3(...a);
const TOP = 16; // the least kept above the fan, in pixels
/** And below it, for the ECG and the buttons. A small screen has no room for the ECG. */
export const foot = (w) => (w < 420 ? 60 : 96);

/** How big the picture is drawn, in pixels for each millimeter. */
export const scaleFor = (w, h, deep) => Math.min((h - TOP - foot(w)) / deep, (w - 20) / (2 * deep * Math.SQRT1_2));
/** Where the tip of the fan is. Room that is left over goes half above it and half below. */
export const topFor = (w, h, deep) => TOP + Math.max(0, (h - TOP - foot(w) - deep * scaleFor(w, h, deep)) / 2);

export class Scanner {
  constructor(canvas, { still = false } = {}) {
    Object.assign(this, { canvas, still, dirty: true, cut: false, plane: null, pull: [0, 0], marked: null });
    const renderer = (this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' }));
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.1;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFShadowMap;
    renderer.localClippingEnabled = true;
    const scene = (this.scene = new THREE.Scene());
    scene.background = new THREE.Color(0);
    const room = new THREE.PMREMGenerator(renderer);
    scene.environment = room.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environmentIntensity = 0.4;
    room.dispose();

    this.camera = new THREE.PerspectiveCamera(LENS, 1, 100, 3000);
    this.camera.position.set(0, 0, 600);
    const controls = (this.controls = new OrbitControls(this.camera, canvas));
    Object.assign(controls, { enablePan: false, enableZoom: false, enableDamping: true, dampingFactor: 0.08, rotateSpeed: 0.8, minPolarAngle: 0.2, maxPolarAngle: 2.9 });
    canvas.style.touchAction = 'pan-y';
    controls.addEventListener('change', () => (this.dirty = true));
    controls.addEventListener('start', () => (this.held = true));

    const rig = (this.rig = new THREE.Group());
    const key = new THREE.DirectionalLight(0xfff1e6, 2);
    key.position.set(-150, 210, 260);
    key.castShadow = true;
    key.shadow.mapSize.set(1024, 1024);
    Object.assign(key.shadow.camera, { left: -125, right: 125, top: 125, bottom: -125, near: 80, far: 640 });
    key.shadow.bias = -0.0006;
    key.shadow.normalBias = 1.6;
    key.shadow.radius = 4;
    const rim = new THREE.DirectionalLight(0x9fc0ff, 1);
    rim.position.set(170, 90, -300);
    const fill = new THREE.DirectionalLight(0xffb8a0, 0.6);
    fill.position.set(60, -120, 200);
    for (const light of [key, rim, fill]) rig.add(light, light.target);
    scene.add(rig);

    this.pivot = new THREE.Group(); // holds the heart, so a cut can be turned to face you
    scene.add(this.pivot);
    this.knife = new THREE.Plane();
    this.back = new THREE.Plane(); // the same cut, keeping the other half
    this.pose = { turn: new THREE.Quaternion(), middle: WHOLE.middle.clone(), far: 600 };
  }

  /** Works the heart out in the background, shared between a few workers. */
  async load() {
    const many = Math.min(4, Math.max(1, (navigator.hardwareConcurrency || 2) - 1));
    const run = (worker, message, give = []) => new Promise((done, fail) => {
      worker.onmessage = ({ data }) => done(data);
      worker.onerror = fail;
      worker.postMessage(message, give);
    });
    const workers = Array.from({ length: many }, () => new Worker(new URL('./baker.js', import.meta.url), { type: 'module' }));
    try {
      const [nx, ny, nz] = SIZE;
      const block = new Uint8Array(nx * ny * nz * 4);
      const slices = 6; // whole blocks, so neighbors agree
      const jobs = Array.from({ length: Math.ceil(nz / slices) }, (_, k) => [k * slices, Math.min((k + 1) * slices, nz)]);
      await Promise.all(workers.map(async (worker) => {
        for (let job = jobs.shift(); job; job = jobs.shift()) {
          const { part } = await run(worker, { job: 'bake', from: job[0], to: job[1] });
          block.set(part, job[0] * nx * ny * 4);
        }
      }));
      const { body, move } = await run(workers[0], { job: 'skin', block });
      this.build(block, body, move);
    } finally {
      for (const worker of workers) worker.terminate();
    }
  }

  build(block, { index, ...lists }, move) {
    const uniforms = (this.uniforms = shared(block, move));
    const geometry = new THREE.BufferGeometry();
    for (const [name, list] of Object.entries(lists)) geometry.setAttribute(name, new THREE.BufferAttribute(list, 3));
    geometry.setIndex(new THREE.BufferAttribute(index, 1));
    const body = (this.body = new THREE.Mesh(geometry, solid(uniforms)));
    body.customDepthMaterial = depthOf(uniforms);
    body.material.clippingPlanes = [this.knife];
    body.castShadow = body.receiveShadow = true;
    body.frustumCulled = false;
    this.pivot.add(body);
    // With the heart whole, the half in front of the plane is see-through: its depth first, then its nearest surface.
    this.ghosts = [new THREE.MeshBasicMaterial({ colorWrite: false }), solid(uniforms)].map((material, k) => {
      if (k) Object.assign(material, { transparent: true, opacity: 0.3, side: THREE.FrontSide, depthWrite: false });
      else material.onBeforeCompile = (shader) => bend(shader, uniforms);
      material.transparent = true;
      material.clippingPlanes = [this.back];
      const mesh = new THREE.Mesh(geometry, material);
      mesh.renderOrder = 4 + k;
      mesh.frustumCulled = false;
      this.pivot.add(mesh);
      return mesh;
    });

    // Valves and the cords that hold them
    let start = 0;
    const faces = [];
    this.starts = LEAFLETS.map((leaf) => {
      const from = start;
      for (const f of leaf.faces) faces.push(...f.map((n) => n + from));
      start += leaf.shut.length;
      return from;
    });
    const skin = new THREE.BufferGeometry();
    skin.setAttribute('position', new THREE.BufferAttribute(new Float32Array(start * 3), 3));
    skin.setIndex(faces);
    this.leaves = new THREE.Mesh(skin, new THREE.MeshPhysicalMaterial({ color: 0xf2d9b8, roughness: 0.5, side: THREE.DoubleSide, envMapIntensity: 0.8, clipShadows: true }));
    this.leaves.frustumCulled = false;
    this.heads = CHORDS.map(({ head }) => squeeze(...head));
    const cords = new THREE.BufferGeometry();
    cords.setAttribute('position', new THREE.BufferAttribute(new Float32Array(CHORDS.length * 6), 3));
    this.cords = new THREE.LineSegments(cords, new THREE.LineBasicMaterial({ color: 0xe8d3b4, transparent: true, opacity: 0.8 }));
    this.cords.frustumCulled = false;
    this.pivot.add(this.leaves, this.cords);
    for (const m of [this.leaves, this.cords]) m.material.clippingPlanes = [this.knife];

    // The plane, in its own frame: x across the picture, y up it
    this.fan = new THREE.Group();
    this.faceMesh = new THREE.Mesh(new THREE.PlaneGeometry(420, 420), face(uniforms));
    this.sheet = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshBasicMaterial({ color: 0x9fd4ff, transparent: true, opacity: 0.3, side: THREE.DoubleSide, depthWrite: false }));
    this.sheet.renderOrder = 3;
    const rod = new THREE.CylinderGeometry(1, 1, 1, 10).translate(0, 0.5, 0);
    this.rods = EDGES.map((color, k) => {
      const m = new THREE.Mesh(rod, new THREE.MeshBasicMaterial({ color, toneMapped: false }));
      m.rotation.z = Math.PI + (k ? 1 : -1) * (Math.PI / 4);
      return m;
    });
    this.fan.add(this.faceMesh, this.sheet, ...this.rods);
    this.pivot.add(this.fan);

    const steel = new THREE.MeshStandardMaterial({ color: 0x3c3f45, metalness: 0.5, roughness: 0.42 });
    this.shaft = new THREE.Mesh(new THREE.BufferGeometry(), steel);
    this.tip = new THREE.Mesh(new THREE.CapsuleGeometry(5.2, 15, 6, 20), steel);
    this.pivot.add(this.shaft, this.tip);

    this.dot = new THREE.Mesh(new THREE.SphereGeometry(2.2, 20, 14), new THREE.MeshBasicMaterial({ color: 0xffffff, depthTest: false, toneMapped: false }));
    this.dot.renderOrder = 9;
    this.dot.visible = false;
    this.pivot.add(this.dot);

    this.glass = new THREE.Scene();
    this.screen = screen(uniforms);
    this.glass.add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.screen));
    this.ready = true;
  }

  /** Put the probe and its plane somewhere. jump gets there at once, and stay keeps the way you have turned the heart. */
  aim(plane, deep, { cut = this.cut, jump = false, stay = false } = {}) {
    Object.assign(this, { plane, deep, cut });
    if (!this.ready) return;
    const { uAt, uRight, uDown, uFacing, uDeep } = this.uniforms;
    uAt.value.set(...plane.at);
    uRight.value.set(...plane.right);
    uDown.value.set(...plane.down);
    uFacing.value.set(...plane.facing);
    uDeep.value = deep;
    const frame = new THREE.Matrix4().makeBasis(vec(plane.right), vec(plane.down).negate(), vec(plane.facing));
    this.fan.quaternion.setFromRotationMatrix(frame);
    this.fan.position.set(...plane.at);
    if (this.drawnDeep !== deep) {
      this.drawnDeep = deep;
      this.sheet.geometry.dispose();
      this.sheet.geometry = new THREE.CircleGeometry(deep, 40, -Math.PI * 0.75, Math.PI / 2);
    }
    this.sheet.visible = !cut;
    for (const m of this.ghosts) m.visible = !cut;

    // The probe comes down the esophagus and stops here.
    const up = vec(plane.shaft), at = vec(plane.at);
    const behind = at.clone().addScaledVector(vec(plane.down), -6.4);
    // Sliced, only its end shows, or it would hide the cut.
    const above = cut ? [behind.clone().addScaledVector(up, 46)] : GULLET.filter((p) => p[1] > plane.at[1] + 26).map(vec);
    const line = new THREE.CatmullRomCurve3([...above, behind.clone().addScaledVector(up, 24), behind.clone().addScaledVector(up, 9)], false, 'centripetal');
    this.shaft.geometry.dispose();
    this.shaft.geometry = new THREE.TubeGeometry(line, 70, 3.9, 12);
    this.tip.position.copy(behind);
    this.tip.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), up);

    this.settle({ now: jump, stay });
    this.dirty = true;
  }

  /** Where the heart should stand: whole and upright, or cut and facing you at the size of the flat picture. */
  settle({ now = false, stay = false } = {}) {
    const { clientWidth: w, clientHeight: h } = this.canvas;
    if (!w || !this.ready || !this.plane) return;
    const to = {};
    const scale = scaleFor(w, h, this.deep);
    if (this.cut) {
      to.turn = this.fan.quaternion.clone().invert();
      to.middle = vec(onPlane(this.plane, 0, (h / 2 - topFor(w, h, this.deep)) / scale));
      to.far = h / scale / (2 * near);
      to.from = new THREE.Vector3(0, 0, 1);
    } else {
      to.turn = new THREE.Quaternion();
      to.middle = WHOLE.middle.clone().lerp(vec(onPlane(this.plane, 0, this.deep / 2)), 0.45);
      to.far = (WHOLE.tall / (2 * near)) * Math.max(1, 1.05 / (w / h));
      // From the side the picture is seen from, and a little from the probe's, so the plane opens toward you.
      const { facing, down, shaft } = this.plane;
      to.from = vec(facing).multiplyScalar(0.74).addScaledVector(vec(down), -0.3).addScaledVector(vec(shaft), 0.28).addScaledVector(vec(this.plane.right), 0.3).normalize();
    }
    const thick = this.cut ? 1.4 / scale : (1.6 * 2 * near * to.far) / h;
    for (const rod of this.rods) rod.scale.set(thick, this.deep, thick);
    if (now || this.still) {
      this.flight = null;
      this.pose = { turn: to.turn, middle: to.middle.clone(), far: to.far };
      if (!stay) this.camera.position.copy(to.from);
    } else {
      this.held = false;
      this.flight = { to, from: { ...this.pose, middle: this.pose.middle.clone(), eye: this.camera.position.clone().normalize() }, start: performance.now() };
    }
    this.dirty = true;
  }

  resize() {
    const { clientWidth: w, clientHeight: h } = this.canvas;
    if (!w || !h || (w === this.w && h === this.h && this.ratio === devicePixelRatio)) return;
    Object.assign(this, { w, h, ratio: devicePixelRatio });
    this.renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.settle({ now: true, stay: this.placed });
    this.placed = Boolean(this.ready);
  }

  /** Turn by a step, for the arrow keys. */
  nudge(sideways, up) {
    const s = new THREE.Spherical().setFromVector3(this.camera.position);
    s.theta += sideways;
    s.phi = Math.min(2.9, Math.max(0.2, s.phi + up));
    this.camera.position.setFromSpherical(s);
    this.dirty = true;
  }

  /** How hard the atria and ventricles pull, 0 to 1 each. */
  beat(pull) {
    if (Math.abs(pull[0] - this.pull[0]) + Math.abs(pull[1] - this.pull[1]) < 0.002 && this.shaped) return;
    this.pull = pull;
    this.dirty = true;
    if (!this.ready) return;
    this.shaped = true;
    this.uniforms.uPull.value.set(...pull);
    const open = (this.open = openness(pull[1]));
    const { position } = this.leaves.geometry.attributes;
    LEAFLETS.forEach((leaf, k) => leaf.shut.forEach((_, n) => position.setXYZ(this.starts[k] + n, ...swing(leaf, open[leaf.valve], n, pull))));
    position.needsUpdate = true;
    this.leaves.geometry.computeVertexNormals();
    const cords = this.cords.geometry.attributes.position;
    CHORDS.forEach(({ leaf, to, head }, k) => {
      cords.setXYZ(k * 2, ...swing(leaf, open.MV, to, pull));
      const { V, A } = this.heads[k];
      cords.setXYZ(k * 2 + 1, ...head.map((v, i) => v + V[i] * pull[1] + A[i] * pull[0]));
    });
    cords.needsUpdate = true;
  }

  /** Mark a point of the picture in the heart, or nothing. */
  mark(at) {
    this.marked = at;
    if (!this.ready) return;
    this.dot.visible = Boolean(at);
    if (at) this.dot.position.set(...onPlane(this.plane, ...at));
    this.dirty = true;
  }

  /** The point of the picture under the pointer, or null. */
  under({ clientX, clientY }) {
    if (!this.ready || !this.plane) return null;
    const box = this.canvas.getBoundingClientRect();
    const ray = new THREE.Raycaster();
    ray.setFromCamera(new THREE.Vector2(((clientX - box.left) / box.width) * 2 - 1, 1 - ((clientY - box.top) / box.height) * 2), this.camera);
    this.pivot.updateMatrixWorld();
    const flat = new THREE.Plane().setFromNormalAndCoplanarPoint(vec(this.plane.facing), vec(this.plane.at)).applyMatrix4(this.pivot.matrixWorld);
    const hit = ray.ray.intersectPlane(flat, new THREE.Vector3());
    if (!hit) return null;
    const [x, y] = onPicture(this.plane, this.pivot.worldToLocal(hit).toArray());
    return inFan(x, y, this.deep) ? [x, y] : null;
  }

  /** Draws both pictures if anything changed. Returns true when it did. */
  frame(now, flat, { plain, tick }) {
    if (!this.ready || !this.plane) return false;
    this.resize();
    if (this.flight) {
      const { from, to, start } = this.flight;
      const k = Math.min((now - start) / 950, 1), e = k < 0.5 ? 4 * k ** 3 : 1 - (2 - 2 * k) ** 3 / 2;
      this.pose.turn = from.turn.clone().slerp(to.turn, e);
      this.pose.middle = from.middle.clone().lerp(to.middle, e);
      this.pose.far = from.far + (to.far - from.far) * e;
      if (!this.held) this.camera.position.copy(from.eye).lerp(to.from, e);
      if (k === 1) this.flight = null;
      this.dirty = true;
    }
    this.camera.position.setLength(this.pose.far);
    this.controls.update();
    if (!this.dirty) return false;
    this.dirty = false;
    const { turn, middle } = this.pose;
    this.pivot.quaternion.copy(turn);
    this.pivot.position.copy(middle).applyQuaternion(turn).negate();
    this.pivot.updateMatrixWorld();
    // Take away the half on the side the picture is seen from.
    this.knife.setFromNormalAndCoplanarPoint(vec(this.plane.facing).negate(), vec(this.plane.at)).applyMatrix4(this.pivot.matrixWorld);
    this.back.copy(this.knife).negate();
    this.rig.quaternion.copy(this.camera.quaternion);
    this.camera.updateMatrixWorld();

    // The flat picture first, copied out before the heart is drawn over it.
    const { w, h, renderer } = this;
    this.screen.uniforms.uPlain.value = plain ? 1 : 0;
    this.screen.uniforms.uTick.value = tick;
    this.screen.uniforms.uView.value.set(w, h, topFor(w, h, this.deep), scaleFor(w, h, this.deep));
    renderer.render(this.glass, this.camera);
    flat().drawImage(this.canvas, 0, 0, w, h);
    renderer.render(this.scene, this.camera);
    return true;
  }
}
