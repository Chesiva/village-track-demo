import * as THREE from 'three';

/* ------------------------------------------------------------------ *
 *  CameraController.js
 *  Follows the car with three modes: CHASE, HOOD, and FAR.
 * ------------------------------------------------------------------ */

export class CameraController {
  constructor(camera, canvas) {
    this.camera = camera;
    this.canvas = canvas;
    this.mode = 'CHASE';

    this.offset = new THREE.Vector3(0, 4.5, 11);
    this._smoothPos = new THREE.Vector3();
    this._smoothLook = new THREE.Vector3();
    this._tmp = new THREE.Vector3();

    this.FOV_BASE = 62;
    this.FOV_BRAKE = 68;

    window.addEventListener('keydown', (e) => {
      if (e.key === 'c' || e.key === 'C') this._cycleMode();
    });
  }

  /** Jump straight to the car (used after a reset/teleport). */
  snap() { this._init = false; }

  /** Public alias so external UI can cycle the camera too. */
  cycle() {
    this._cycleMode();
  }

  _cycleMode() {
    const modes = ['CHASE', 'HOOD', 'FAR'];
    const idx = (modes.indexOf(this.mode) + 1) % modes.length;
    this.mode = modes[idx];
  }

  update(car, dt) {
    const root = car.root;
    const heading = car.heading;
    const speed = Math.abs(car.speed);

    let offsetLocal, targetLookOffset;

    if (this.mode === 'CHASE') {
      // Third-person behind and slightly above.
      offsetLocal = new THREE.Vector3(0, 4.2, 11.5);
      targetLookOffset = new THREE.Vector3(0, 0.6, -6);
    } else if (this.mode === 'HOOD') {
      // Hood cam: forward and up.
      offsetLocal = new THREE.Vector3(0, 2.1, 0.5);
      targetLookOffset = new THREE.Vector3(0, 1.4, -12);
    } else {
      // FAR: wide elevated view.
      offsetLocal = new THREE.Vector3(0, 18, 22);
      targetLookOffset = new THREE.Vector3(0, 0, 0);
    }

    // Rotate offset into world space.
    const sin = Math.sin(heading);
    const cos = Math.cos(heading);
    const ox = offsetLocal.x * cos + offsetLocal.z * sin;
    const oz = -offsetLocal.x * sin + offsetLocal.z * cos;

    const targetPos = new THREE.Vector3(root.position.x + ox, root.position.y + offsetLocal.y, root.position.z + oz);

    const lerpSpeed = Math.max(3, 5 - speed * 0.06);
    if (!this._init) { this._init = true; this._smoothPos.copy(targetPos); this._smoothLook.copy(new THREE.Vector3(root.position.x, 1, root.position.z)); }
    this._smoothPos.lerp(targetPos, Math.min(1, dt * lerpSpeed));
    this.camera.position.copy(this._smoothPos);

    // Look ahead relative to car.
    const lx = targetLookOffset.x * cos + targetLookOffset.z * sin;
    const lz = -targetLookOffset.x * sin + targetLookOffset.z * cos;
    const lookTarget = new THREE.Vector3(root.position.x + lx, root.position.y + targetLookOffset.y, root.position.z + lz);

    this._smoothLook.lerp(lookTarget, Math.min(1, dt * (lerpSpeed * 1.4)));
    this.camera.lookAt(this._smoothLook);

    // Dynamic FOV based on speed and braking.
    const isBraking = car.longAccel < -4;
    const targetFOV = THREE.MathUtils.lerp(this.FOV_BASE, this.FOV_BRAKE, isBraking ? 1 : Math.min(speed / 22, 1));
    this.camera.fov += (targetFOV - this.camera.fov) * Math.min(1, dt * 3);
    this.camera.updateProjectionMatrix();
  }
}
