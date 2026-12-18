import * as THREE from 'three';

/* ------------------------------------------------------------------ *
 *  Dust.js
 *  A small pooled particle system that emits puffs behind the wheels:
 *  brownish dust on the dirt half, sparse pale dust on cement.
 * ------------------------------------------------------------------ */

const POOL = 240;

export class Dust {
  constructor(scene) {
    const positions = new Float32Array(POOL * 3);
    const quad = new Float32Array(POOL * 3); // per-particle random phase
    for (let i = 0; i < POOL; i++) quad[i * 3] = Math.random();

    this.geometry = new THREE.BufferGeometry();
    this.geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    this.geometry.setAttribute('aQuad', new THREE.BufferAttribute(quad, 3));

    this.material = new THREE.PointsMaterial({
      size: 0.95,
      map: makeSoftDot(),
      transparent: true,
      opacity: 0.85,
      depthWrite: false,
      blending: THREE.NormalBlending,
      color: 0xc69b6a,
    });

    this.points = new THREE.Points(this.geometry, this.material);
    this.points.frustumCulled = false;
    scene.add(this.points);

    this.particles = [];
    for (let i = 0; i < POOL; i++) {
      this.particles.push({
        alive: false,
        x: 0, y: 0, z: 0,
        vx: 0, vy: 0, vz: 0,
        life: 0, maxLife: 1,
      });
    }
    this.cursor = 0;
  }

  emit(x, y, z, { count = 12, speed = 3.4, scale = 1, tint = 'dirt' } = {}) {
    for (let i = 0; i < count; i++) {
      const p = this.particles[this.cursor];
      this.cursor = (this.cursor + 1) % POOL;
      p.alive = true;
      p.x = x + (Math.random() - 0.5) * 0.6;
      p.y = y + Math.random() * 0.15;
      p.z = z + (Math.random() - 0.5) * 0.6;
      const a = Math.random() * Math.PI * 2;
      p.vx = Math.cos(a) * speed * (0.3 + Math.random());
      p.vz = Math.sin(a) * speed * (0.3 + Math.random());
      p.vy = 0.6 + Math.random() * 1.6;
      p.life = 0;
      p.maxLife = 0.7 + Math.random() * 0.8;
      p.tint = tint;
    }
    this.scale = scale;
  }

  update(dt) {
    const pos = this.geometry.attributes.position.array;
    let n = 0;
    for (const p of this.particles) {
      if (!p.alive) continue;
      p.life += dt;
      if (p.life >= p.maxLife) { p.alive = false; continue; }
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.z += p.vz * dt;
      p.vy -= 2.2 * dt;
      if (p.y < 0.05) { p.y = 0.05; p.vy *= -0.3; }
      pos[n * 3] = p.x;
      pos[n * 3 + 1] = p.y;
      pos[n * 3 + 2] = p.z;
      n++;
    }
    this.geometry.attributes.position.needsUpdate = true;
    this.geometry.setDrawRange(0, n);
    this.material.size = 0.95 * (this.scale || 1);
    const isDirt = this._isDirt;
    this.material.color.set(isDirt ? 0xe2b888 : 0xdedad2);
    this.material.opacity = isDirt ? 0.62 : 0.3;
  }

  setSurface(surface) {
    this._isDirt = surface === 'dirt';
  }
}

function makeSoftDot() {
  const c = document.createElement('canvas');
  c.width = c.height = 32;
  const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(16, 16, 0, 16, 16, 16);
  g.addColorStop(0, 'rgba(255,255,255,1)');
  g.addColorStop(0.5, 'rgba(255,255,255,0.45)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 32, 32);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}
