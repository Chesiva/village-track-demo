import * as THREE from 'three';
import { TRACK_WIDTH } from './TrackPath.js';

/* ------------------------------------------------------------------ *
 *  TrackMesh.js
 *  Builds the road ribbon from the TrackPath:
 *   - dirt half: reddish-brown earth, worn wheel ruts down each side
 *   - cement half: pale concrete slabs with expansion joints
 *  Textures are painted into canvases, so there are no image assets.
 * ------------------------------------------------------------------ */

const ROAD_Y = 0.02;

export function buildTrack(path, scene) {
  const group = new THREE.Group();
  group.name = 'Track';

  group.add(buildRibbon(path, 'dirt'));
  group.add(buildRibbon(path, 'cement'));
  group.add(buildShoulders(path));
  group.add(buildStartLine(path));

  scene.add(group);
  return group;
}

// ---------- Ribbon ----------

function buildRibbon(path, surface) {
  const half = TRACK_WIDTH / 2;
  const positions = [];
  const uvs = [];
  const indices = [];

  const n = path.samples;
  const start = surface === 'dirt' ? 0 : path.dirtEnd;
  const count = surface === 'dirt' ? path.dirtEnd : n - path.dirtEnd;

  for (let k = 0; k <= count; k++) {
    const i = (start + k) % n;
    const p = path.points[i];
    const nm = path.normals[i];
    const bank = path.bankings[i];
    const y = ROAD_Y + Math.sin(bank) * 0; // banking handled by edge height
    positions.push(p.x + nm.x * half, y + Math.tan(bank) * half, p.z + nm.z * half);
    positions.push(p.x - nm.x * half, y - Math.tan(bank) * half, p.z - nm.z * half);
    const v = (k * path.step) / 8;
    uvs.push(0, v, 1, v);
    if (k < count) {
      const a = k * 2;
      indices.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();

  const map = surface === 'dirt' ? makeDirtTexture() : makeCementTexture();
  const material = new THREE.MeshStandardMaterial({
    map,
    roughness: surface === 'dirt' ? 0.98 : 0.78,
    metalness: 0,
    color: 0xffffff,
  });

  const mesh = new THREE.Mesh(geo, material);
  mesh.name = `Track-${surface}`;
  mesh.receiveShadow = true;
  return mesh;
}

function buildShoulders(path) {
  const positions = [];
  const colors = [];
  const inner = TRACK_WIDTH / 2;
  const outer = TRACK_WIDTH / 2 + 1.6;
  const n = path.samples;

  const c = new THREE.Color(0x6a5a3c);
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n;
    const p0 = path.points[i], p1 = path.points[j];
    const n0 = path.normals[i], n1 = path.normals[j];

    for (const side of [1, -1]) {
      const a = new THREE.Vector3(p0.x + n0.x * inner * side, ROAD_Y - 0.01, p0.z + n0.z * inner * side);
      const b = new THREE.Vector3(p0.x + n0.x * outer * side, -0.08, p0.z + n0.z * outer * side);
      const cc = new THREE.Vector3(p1.x + n1.x * inner * side, ROAD_Y - 0.01, p1.z + n1.z * inner * side);
      const d = new THREE.Vector3(p1.x + n1.x * outer * side, -0.08, p1.z + n1.z * outer * side);

      if (side > 0) {
        positions.push(a.x, a.y, a.z, b.x, b.y, b.z, cc.x, cc.y, cc.z);
        positions.push(cc.x, cc.y, cc.z, b.x, b.y, b.z, d.x, d.y, d.z);
      } else {
        positions.push(a.x, a.y, a.z, cc.x, cc.y, cc.z, b.x, b.y, b.z);
        positions.push(cc.x, cc.y, cc.z, d.x, d.y, d.z, b.x, b.y, b.z);
      }
      for (let k = 0; k < 6; k++) colors.push(c.r, c.g, c.b);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geo.computeVertexNormals();

  const mesh = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, side: THREE.DoubleSide }));
  mesh.name = 'Shoulders';
  mesh.receiveShadow = true;
  return mesh;
}

function buildStartLine(path) {
  const p = path.at(path.length - 2.2);
  const geo = new THREE.PlaneGeometry(TRACK_WIDTH, 1.1);
  geo.rotateX(-Math.PI / 2);
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 32;
  const ctx = canvas.getContext('2d');
  const cols = 8, rows = 2;
  for (let c = 0; c < cols; c++) {
    for (let r = 0; r < rows; r++) {
      ctx.fillStyle = (c + r) % 2 === 0 ? '#f2f0ea' : '#20201c';
      ctx.fillRect((c * 256) / cols, (r * 32) / rows, 256 / cols, 32 / rows);
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  const mesh = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ map: tex, roughness: 0.7, polygonOffset: true, polygonOffsetFactor: -2 }));
  const n = path.normals[p.index];
  mesh.rotation.y = Math.atan2(-n.z, n.x);
  mesh.position.set(p.position.x, ROAD_Y + 0.015, p.position.z);
  mesh.receiveShadow = true;
  return mesh;
}

// ---------- Texture painters ----------

function makeCanvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return [c, c.getContext('2d')];
}

function noise(ctx, w, h, amount, alpha) {
  for (let i = 0; i < amount; i++) {
    const x = Math.random() * w;
    const y = Math.random() * h;
    const r = Math.random() * 2.2 + 0.4;
    const v = Math.random() * 60 - 30;
    ctx.fillStyle = `rgba(${128 + v},${120 + v},${105 + v},${alpha})`;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }
}

function makeDirtTexture() {
  const [canvas, ctx] = makeCanvas(512, 512);
  ctx.fillStyle = '#9c5230';
  ctx.fillRect(0, 0, 512, 512);

  // Patches of lighter / darker earth.
  for (let i = 0; i < 90; i++) {
    const x = Math.random() * 512, y = Math.random() * 512;
    const r = 12 + Math.random() * 60;
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    const dark = Math.random() > 0.5;
    g.addColorStop(0, dark ? 'rgba(110,52,26,0.35)' : 'rgba(178,108,62,0.3)');
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }

  // Gravel speckles.
  for (let i = 0; i < 2600; i++) {
    const x = Math.random() * 512, y = Math.random() * 512;
    const r = Math.random() * 1.8 + 0.3;
    const v = Math.random();
    ctx.fillStyle = v > 0.6 ? 'rgba(210,190,160,0.5)' : v > 0.3 ? 'rgba(90,48,26,0.6)' : 'rgba(150,90,50,0.5)';
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }

  // Subtle tire tracks: two darker, smoother bands running along V.
  for (const cx of [150, 362]) {
    const grad = ctx.createLinearGradient(cx - 42, 0, cx + 42, 0);
    grad.addColorStop(0, 'rgba(80,38,20,0)');
    grad.addColorStop(0.5, 'rgba(80,38,20,0.32)');
    grad.addColorStop(1, 'rgba(80,38,20,0)');
    ctx.fillStyle = grad;
    ctx.fillRect(cx - 42, 0, 84, 512);
    // Inner polished band.
    ctx.fillStyle = 'rgba(140,80,46,0.18)';
    ctx.fillRect(cx - 14, 0, 28, 512);
  }

  // Faint longitudinal scrapes.
  ctx.strokeStyle = 'rgba(70,34,18,0.14)';
  ctx.lineWidth = 1;
  for (let i = 0; i < 36; i++) {
    const x = Math.random() * 512;
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.bezierCurveTo(x + 6, 160, x - 8, 330, x + 3, 512);
    ctx.stroke();
  }

  noise(ctx, 512, 512, 1600, 0.10);

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

function makeCementTexture() {
  const [canvas, ctx] = makeCanvas(512, 512);
  ctx.fillStyle = '#b9b6ae';
  ctx.fillRect(0, 0, 512, 512);

  // Mottled concrete.
  for (let i = 0; i < 140; i++) {
    const x = Math.random() * 512, y = Math.random() * 512;
    const r = 10 + Math.random() * 50;
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, Math.random() > 0.5 ? 'rgba(160,158,150,0.18)' : 'rgba(205,202,194,0.18)');
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }

  // Fine aggregate.
  for (let i = 0; i < 2000; i++) {
    const x = Math.random() * 512, y = Math.random() * 512;
    const v = Math.random() > 0.5 ? 'rgba(140,138,130,0.28)' : 'rgba(225,222,214,0.3)';
    ctx.fillStyle = v;
    ctx.fillRect(x, y, 1.2, 1.2);
  }

  // Expansion joints: horizontal across the road (U axis) each slab,
  // plus a centre seam running down the middle (V axis).
  ctx.strokeStyle = 'rgba(70,68,62,0.75)';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(0, 256);
  ctx.lineTo(512, 256);
  ctx.stroke();
  ctx.strokeStyle = 'rgba(120,118,112,0.5)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(0, 252);
  ctx.lineTo(512, 252);
  ctx.stroke();

  // Centre longitudinal seam.
  ctx.strokeStyle = 'rgba(88,86,80,0.45)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(256, 0);
  ctx.lineTo(256, 512);
  ctx.stroke();

  // Slab edge shading.
  const edge = ctx.createLinearGradient(0, 0, 0, 512);
  edge.addColorStop(0, 'rgba(255,255,255,0.05)');
  edge.addColorStop(0.5, 'rgba(0,0,0,0.02)');
  edge.addColorStop(1, 'rgba(0,0,0,0.08)');
  ctx.fillStyle = edge;
  ctx.fillRect(0, 0, 512, 512);

  // Hairline cracks.
  ctx.strokeStyle = 'rgba(80,78,72,0.3)';
  ctx.lineWidth = 1;
  for (let i = 0; i < 10; i++) {
    let x = Math.random() * 512, y = Math.random() * 512;
    ctx.beginPath();
    ctx.moveTo(x, y);
    for (let s = 0; s < 7; s++) {
      x += Math.random() * 30 - 15;
      y += Math.random() * 30 - 15;
      ctx.lineTo(x, y);
    }
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}
