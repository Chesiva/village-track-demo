import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/addons/loaders/DRACOLoader.js';

/* ------------------------------------------------------------------ *
 *  Village.js
 *  Ground, palms, huts, a tea stall, a banyan, banana plants and a few
 *  extra hand-built props, scattered around the loop (never on it).
 * ------------------------------------------------------------------ */

const PROPS = [
  { file: 'coconut_palm.glb', scale: 1.0, clearance: 7 },
  { file: 'palmyra_palm.glb', scale: 0.85, clearance: 7 },
  { file: 'village_house.glb', scale: 0.9, clearance: 12 },
  { file: 'tea_stall.glb', scale: 0.75, clearance: 10 },
  { file: 'banyan_tree.glb', scale: 1.1, clearance: 14 },
  { file: 'banana_plant.glb', scale: 0.9, clearance: 8 },
];

export async function buildVillage(scene, path, onProgress) {
  const group = new THREE.Group();
  group.name = 'Village';
  scene.add(group);

  group.add(buildGround());
  group.add(buildFields(path));

  const draco = new DRACOLoader().setDecoderPath(`${import.meta.env.BASE_URL}draco/`);
  const loader = new GLTFLoader().setDRACOLoader(draco);

  const cache = new Map();
  let done = 0;
  for (const prop of PROPS) {
    try {
      const gltf = await loader.loadAsync(`${import.meta.env.BASE_URL}models/${prop.file}`);
      cache.set(prop.file, gltf.scene);
    } catch (err) {
      console.warn(`[Village] could not load ${prop.file}:`, err?.message);
    }
    done++;
    onProgress?.(done / PROPS.length);
  }

  const dummy = new THREE.Object3D();
  const placed = [];

  for (const prop of PROPS) {
    const model = cache.get(prop.file);
    if (!model) continue;

    // Measure footprint so we never overlap the road.
    const box = new THREE.Box3().setFromObject(model);
    const size = box.getSize(new THREE.Vector3());
    const footprint = Math.max(size.x, size.z) * 0.5 * prop.scale;
    const clearance = prop.clearance + footprint;

    const count = prop.file.includes('palm') ? 26 : prop.file.includes('banana') ? 36 : prop.file.includes('house') ? 10 : prop.file.includes('banyan') ? 3 : 4;
    let attempts = 0;
    let made = 0;

    while (made < count && attempts < count * 30) {
      attempts++;
      const angle = Math.random() * Math.PI * 2;
      const radius = 26 + Math.random() * 105;
      const x = Math.cos(angle) * radius;
      const z = Math.sin(angle) * radius;
      const proj = path.project({ x, z });
      const distFromRoad = Math.abs(proj.lateral);
      if (distFromRoad < clearance + 4.75) continue;

      // Keep props apart from each other.
      let crowded = false;
      for (const p of placed) {
        if ((p.x - x) ** 2 + (p.z - z) ** 2 < (p.r + footprint + 2) ** 2) { crowded = true; break; }
      }
      if (crowded) continue;

      const clone = model.clone(true);
      clone.position.set(x, 0, z);
      clone.rotation.y = Math.random() * Math.PI * 2;
      const s = prop.scale * (0.85 + Math.random() * 0.35);
      clone.scale.setScalar(s);
      clone.traverse((o) => {
        if (!o.isMesh) return;
        o.castShadow = true;
        o.receiveShadow = true;
        if (o.material?.map) o.material.map.anisotropy = 8;
      });
      group.add(clone);
      placed.push({ x, z, r: footprint });
      made++;
    }
  }

  // A few extra props: milestone stones, a well, hay stacks.
  group.add(...scatterProps(path, placed));

  return group;
}

function buildGround() {
  const size = 600;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 256;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#6f7442';
  ctx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 1400; i++) {
    const x = Math.random() * 256, y = Math.random() * 256;
    const r = Math.random() * 3 + 0.5;
    const g = ['#6b5c38', '#877552', '#5e5232', '#8d7c50'][Math.floor(Math.random() * 4)];
    ctx.fillStyle = g;
    ctx.globalAlpha = 0.35 + Math.random() * 0.4;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(140, 140);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;

  const mesh = new THREE.Mesh(
    new THREE.PlaneGeometry(size, size),
    new THREE.MeshStandardMaterial({ map: tex, roughness: 1 }),
  );
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.y = -0.06;
  mesh.receiveShadow = true;
  mesh.name = 'Ground';
  return mesh;
}

function buildFields(path) {
  const group = new THREE.Group();
  const colors = [0x8a9440, 0x7d8a38, 0xa89b4a, 0x6f7d33, 0xb0a054];
  let seed = 7;
  const rand = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };

  for (let i = 0; i < 14; i++) {
    const angle = rand() * Math.PI * 2;
    const radius = 40 + rand() * 130;
    const x = Math.cos(angle) * radius;
    const z = Math.sin(angle) * radius;
    const proj = path.project({ x, z });
    if (Math.abs(proj.lateral) < 16) continue;
    const w = 18 + rand() * 30, d = 18 + rand() * 30;
    const mesh = new THREE.Mesh(
      new THREE.PlaneGeometry(w, d),
      new THREE.MeshStandardMaterial({ color: colors[i % colors.length], roughness: 1, transparent: true, opacity: 0.85 }),
    );
    mesh.rotation.x = -Math.PI / 2;
    mesh.rotation.z = rand() * Math.PI;
    mesh.position.set(x, -0.045, z);
    mesh.receiveShadow = true;
    group.add(mesh);
  }
  return group;
}

function scatterProps(path, placed) {
  const out = [];
  let seed = 21;
  const rand = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  // Milestone stones beside the track on each surface.
  for (const d of [0.25, 0.75]) {
    const s = path.at(path.length * d);
    const side = 1;
    const x = s.position.x + s.normal.x * (6.6) * side;
    const z = s.position.z + s.normal.z * (6.6) * side;
    const stone = new THREE.Mesh(
      new THREE.BoxGeometry(0.5, 1.1, 0.5),
      new THREE.MeshStandardMaterial({ color: 0xe8e3d6, roughness: 0.9 }),
    );
    stone.position.set(x, 0.5, z);
    stone.rotation.y = rand() * 0.4;
    stone.castShadow = stone.receiveShadow = true;
    out.push(stone);
    const cap = new THREE.Mesh(
      new THREE.ConeGeometry(0.36, 0.3, 4),
      new THREE.MeshStandardMaterial({ color: 0xd85a2a, roughness: 0.8 }),
    );
    cap.position.set(x, 1.15, z);
    cap.rotation.y = Math.PI / 4;
    out.push(cap);
  }

  // Hay stacks.
  for (let i = 0; i < 5; i++) {
    const angle = rand() * Math.PI * 2;
    const radius = 34 + rand() * 70;
    const x = Math.cos(angle) * radius, z = Math.sin(angle) * radius;
    const proj = path.project({ x, z });
    if (Math.abs(proj.lateral) < 12) continue;
    const hay = new THREE.Mesh(
      new THREE.CylinderGeometry(1.3, 1.5, 1.8, 10),
      new THREE.MeshStandardMaterial({ color: 0xc9a94e, roughness: 1 }),
    );
    hay.position.set(x, 0.9, z);
    hay.rotation.y = rand() * Math.PI;
    hay.castShadow = hay.receiveShadow = true;
    out.push(hay);
  }

  return out;
}
