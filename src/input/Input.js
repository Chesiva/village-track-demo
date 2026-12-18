import * as THREE from 'three';

/* ------------------------------------------------------------------ *
 *  Input.js
 *  Keyboard (WASD / arrows) and on-screen touch buttons share one
 *  state object. Touch buttons report analog values (0..1).
 * ------------------------------------------------------------------ */

export class Input {
  constructor(touchRoot, onReset, onCamera) {
    this.keys = new Set();
    this.touch = { left: 0, right: 0, gas: 0, brake: 0 };
    this.onReset = onReset;
    this.onCamera = onCamera;

    window.addEventListener('keydown', (e) => {
      if (e.target instanceof HTMLInputElement) return;
      const k = e.key.toLowerCase();
      this.keys.add(k);
      if (k === 'r' && !e.repeat) this.onReset?.();
      if (k === 'c' && !e.repeat) this.onCamera?.();
      // Stop the page scrolling under the canvas.
      if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].includes(k)) e.preventDefault();
    });
    window.addEventListener('keyup', (e) => this.keys.delete(e.key.toLowerCase()));
    window.addEventListener('blur', () => this.keys.clear());

    this._bindTouch(touchRoot);
  }

  _bindTouch(root) {
    if (!root) return;
    for (const btn of root.querySelectorAll('.tbtn')) {
      const key = btn.dataset.key;
      const press = (on) => {
        this.touch[key] = on ? 1 : 0;
        btn.classList.toggle('active', on);
      };
      const down = (e) => { e.preventDefault(); press(true); btn.setPointerCapture?.(e.pointerId); };
      const up = (e) => { e.preventDefault(); press(false); };
      btn.addEventListener('pointerdown', down);
      btn.addEventListener('pointerup', up);
      btn.addEventListener('pointercancel', up);
      btn.addEventListener('pointerleave', (e) => { if (e.buttons === 0) press(false); });
      btn.addEventListener('contextmenu', (e) => e.preventDefault());
    }
  }

  _down(...codes) {
    return codes.some((c) => this.keys.has(c));
  }

  /** Normalized control state for the car. */
  read() {
    const gas = Math.max(this._down('w', 'arrowup') ? 1 : 0, this.touch.gas);
    const brake = Math.max(this._down('s', 'arrowdown', ' ') ? 1 : 0, this.touch.brake);
    const left = Math.max(this._down('a', 'arrowleft') ? 1 : 0, this.touch.left);
    const right = Math.max(this._down('d', 'arrowright') ? 1 : 0, this.touch.right);
    return {
      throttle: gas,
      brake,
      steer: left - right, // +1 = left
    };
  }
}
