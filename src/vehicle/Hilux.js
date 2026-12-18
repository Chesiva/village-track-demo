import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/addons/loaders/DRACOLoader.js';

/* ------------------------------------------------------------------ *
 *  Hilux.js
 *  Loads hilux_ready.glb and drives it with a small bicycle-model
 *  physics step. Grip depends on the surface under the wheels:
 *  cement holds the line, dirt slides a little and slows you down.
 * ------------------------------------------------------------------ */

const MAX_SPEED_DIRT = 21;    // m/s (~76 km/h)
const MAX_SPEED_CEMENT = 27;  // m/s (~97 km/h)
const MAX_REVERSE = 7;
const ACCEL = 8.5;
const BRAKE = 18;
const REVERSE_ACCEL = 5;
const ROLL_RESIST = 0.9;

export class Hilux {
  constructor(scene, { modelUrl }) {
    this.scene = scene;
    this.modelUrl = modelUrl;

    this.root = new THREE.Group();
    this.root.name = 'HiluxRoot';
    scene.add(this.root);

    this.chassis = new THREE.Group();
    this.root.add(this.chassis);

    // State
    this.position = new THREE.Vector2(0, 0); // XZ
    this.heading = 0;                       // rad, car forward
    this.speed = 0;                         // m/s along heading
    this.steer = 0;                         // current wheel angle
    this.wheelSpin = 0;
    this.slideVel = new THREE.Vector2();     // lateral slip velocity
    this.longAccel = 0;
    this.yawRate = 0;
    this.surface = 'dirt';
    this.grip = 1;

    // Suspension / body tilt
    this.pitch = 0; this.pitchVel = 0;
    this.roll = 0; this.rollVel = 0;
    this.bob = 0; this.bobVel = 0;

    this.wheels = {};
    this.frontWheels = [];
    this.allWheels = [];
    this.wheelBase = 3.0;
    this.wheelRadius = 0.38;

    this.ready = false;
  }

  async load(onProgress) {
    const draco = new DRACOLoader().setDecoderPath(`${import.meta.env.BASE_URL}draco/`);
    const loader = new GLTFLoader().setDRACOLoader(draco);
    const gltf = await loader.loadAsync(this.modelUrl, (ev) => {
      if (onProgress && ev.total) onProgress(Math.min(ev.loaded / ev.total, 1));
    });

    const model = gltf.scene;
    model.updateMatrixWorld(true);

    const parts = {};
    for (const name of ['body', 'wheel_fl', 'wheel_fr', 'wheel_rl', 'wheel_rr', 'door_fl', 'door_fr', 'door_rl', 'door_rr', 'tailgate']) {
      const node = model.getObjectByName(name);
      if (!node) throw new Error(`Hilux model is missing part "${name}"`);
      parts[name] = node;
    }

    model.traverse((o) => {
      if (!o.isMesh) return;
      o.castShadow = true;
      o.receiveShadow = true;
      const mats = Array.isArray(o.material) ? o.material : [o.material];
      for (const m of mats) {
        if (!m) continue;
        if (m.map) m.map.anisotropy = 8;
        if ('envMapIntensity' in m) m.envMapIntensity = 1.0;
        m.needsUpdate = true;
      }
    });

    // Wheels are children of the root (they steer and spin on their own
    // axles); the body panels lean with the chassis group.
    for (const [key, name] of [['fl', 'wheel_fl'], ['fr', 'wheel_fr'], ['rl', 'wheel_rl'], ['rr', 'wheel_rr']]) {
      const w = parts[name];
      this.root.add(w);
      w.rotation.order = 'YXZ';
      this.wheels[key] = w;
      this.allWheels.push(w);
    }
    this.frontWheels = [this.wheels.fl, this.wheels.fr];

    for (const name of ['body', 'door_fl', 'door_fr', 'door_rl', 'door_rr', 'tailgate']) {
      this.chassis.add(parts[name]);
    }

    const box = new THREE.Box3().setFromObject(this.wheels.fl);
    const size = box.getSize(new THREE.Vector3());
    this.wheelRadius = Math.max(0.2, size.y * 0.5);
    this.wheelBase = Math.abs(this.wheels.fl.position.z - this.wheels.rl.position.z);

    this.ready = true;
    return this;
  }

  reset(distance, path, offset = 0) {
    const s = path.at(distance);
    this.position.set(s.position.x, s.position.z);
    // Car model faces -Z at yaw 0, so heading = atan2 of the forward vector.
    this.heading = Math.atan2(-s.tangent.x, -s.tangent.z);
    this.speed = 0;
    this.steer = 0;
    this.slideVel.set(0, 0);
    this.pitch = this.roll = this.pitchVel = this.rollVel = this.bob = this.bobVel = 0;
    this._sync();
  }

  /**
   * @param {number} dt seconds
   * @param {{throttle:number, brake:number, steer:number}} input -1..1
   * @param {{surface:string, banking:number, lateral:number}} ground
   */
  update(dt, input, ground) {
    const isDirt = ground.surface === 'dirt';
    this.surface = ground.surface;

    const maxSpeed = isDirt ? MAX_SPEED_DIRT : MAX_SPEED_CEMENT;
    const grip = isDirt ? 0.72 : 1.0;
    this.grip = grip;

    const throttle = input.throttle; // 0..1
    const brake = input.brake;       // 0..1
    const steerInput = input.steer;  // -1..1

    // Longitudinal
    let accel = 0;
    if (throttle > 0) {
      const speedRatio = Math.max(this.speed, 0) / maxSpeed;
      accel += ACCEL * throttle * (1 - Math.min(speedRatio, 1) * 0.75);
    }
    if (brake > 0) {
      if (this.speed > 0.4) accel -= BRAKE * brake;
      else accel -= REVERSE_ACCEL * brake;
    }
    // Rolling resistance + dirt drag
    accel -= this.speed * ROLL_RESIST * (isDirt ? 0.16 : 0.1);
    // Off-track penalty
    const off = Math.max(0, Math.abs(ground.lateral) - ground.halfWidth);
    if (off > 0) accel -= Math.sign(this.speed || 1) * Math.min(off * 0.6, 4);

    const prevSpeed = this.speed;
    this.speed += accel * dt;
    this.speed = THREE.MathUtils.clamp(this.speed, -MAX_REVERSE, maxSpeed);
    this.longAccel = (this.speed - prevSpeed) / Math.max(dt, 1e-4);

    // Steering: speed sensitive, more sluggish on dirt
    const steerLimit = THREE.MathUtils.lerp(0.55, 0.16, Math.min(Math.abs(this.speed) / maxSpeed, 1));
    const target = steerInput * steerLimit;
    this.steer += (target - this.steer) * Math.min(1, dt * 9);

    // Bicycle model yaw
    const forward = this.speed;
    const yawRate = (forward / this.wheelBase) * Math.tan(this.steer);
    this.yawRate = yawRate;
    this.heading += yawRate * dt;

    // Lateral slip: on dirt the tail drifts outward under cornering.
    const lateralAccel = yawRate * forward;
    const slipTarget = lateralAccel * (1 - grip) * 0.35;
    this.slideVel.x += (slipTarget * Math.cos(this.heading) - this.slideVel.x) * Math.min(1, dt * 2.2);
    this.slideVel.y += (slipTarget * Math.sin(this.heading) - this.slideVel.y) * Math.min(1, dt * 2.2);

    // Integrate position
    const fx = -Math.sin(this.heading);
    const fz = -Math.cos(this.heading);
    this.position.x += fx * this.speed * dt + this.slideVel.x * dt;
    this.position.y += fz * this.speed * dt + this.slideVel.y * dt;

    // Wheel spin
    this.wheelSpin += (this.speed / this.wheelRadius) * dt;

    // Suspension: pitch from accel, roll from cornering
    const springK = 90, springC = 12;
    const pitchTarget = -this.longAccel * 0.004;
    this.pitchVel += ((pitchTarget - this.pitch) * springK - this.pitchVel * springC) * dt;
    this.pitch += this.pitchVel * dt;

    const rollTarget = -lateralAccel * 0.008 * (isDirt ? 1.35 : 1);
    this.rollVel += ((rollTarget - this.roll) * springK - this.rollVel * springC) * dt;
    this.roll += this.rollVel * dt;

    // Road roughness bob: dirt is bumpier
    const rough = isDirt ? 0.010 : 0.0025;
    const bump = (Math.random() - 0.5) * rough * Math.min(Math.abs(this.speed) / 8, 1);
    this.bobVel += (-this.bob * 220 - this.bobVel * 14 + bump * 900) * dt;
    this.bob += this.bobVel * dt;

    this._sync(ground.banking ?? 0);
  }

  _sync(banking = 0) {
    this.root.position.set(this.position.x, 0, this.position.y);
    this.root.rotation.y = this.heading;

    this.chassis.position.y = this.bob;
    this.chassis.rotation.x = this.pitch;
    this.chassis.rotation.z = this.roll + banking * 0.5;

    for (const w of this.allWheels) w.rotation.x = this.wheelSpin;
    for (const w of this.frontWheels) w.rotation.y = this.steer;
  }
}
