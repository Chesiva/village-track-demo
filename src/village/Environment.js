import * as THREE from 'three';

/* ------------------------------------------------------------------ *
 *  Environment.js
 *  Sky dome, warm Tamil-afternoon lighting, soft clouds, distant hills
 *  and IBL so the Hilux paint and glass get proper reflections.
 * ------------------------------------------------------------------ */

export function buildEnvironment(scene, renderer) {
  // Sky gradient painted into a canvas texture.
  const canvas = document.createElement('canvas');
  canvas.width = 8;
  canvas.height = 512;
  const ctx = canvas.getContext('2d');
  const grad = ctx.createLinearGradient(0, 0, 0, 512);
  grad.addColorStop(0.0, '#2e7bc4');
  grad.addColorStop(0.35, '#7db8e8');
  grad.addColorStop(0.55, '#cfe6f5');
  grad.addColorStop(0.62, '#f7e9c8');
  grad.addColorStop(1.0, '#e8d9b5');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 8, 512);

  const skyTex = new THREE.CanvasTexture(canvas);
  skyTex.colorSpace = THREE.SRGBColorSpace;

  const sky = new THREE.Mesh(
    new THREE.SphereGeometry(480, 24, 20),
    new THREE.MeshBasicMaterial({ map: skyTex, side: THREE.BackSide, fog: false, depthWrite: false }),
  );
  sky.name = 'Sky';
  scene.add(sky);

  // A few flat, puffy clouds high up.
  const cloudGroup = new THREE.Group();
  const cloudMat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.75, fog: false, depthWrite: false });
  for (let i = 0; i < 12; i++) {
    const cloud = new THREE.Group();
    const puffs = 3 + Math.floor(Math.random() * 3);
    for (let p = 0; p < puffs; p++) {
      const puff = new THREE.Mesh(new THREE.SphereGeometry(9 + Math.random() * 15, 10, 8), cloudMat);
      puff.position.set(p * 14 - 20 + Math.random() * 8, Math.random() * 4, Math.random() * 12 - 6);
      puff.scale.y = 0.45;
      cloud.add(puff);
    }
    const angle = Math.random() * Math.PI * 2;
    const radius = 120 + Math.random() * 160;
    cloud.position.set(Math.cos(angle) * radius, 60 + Math.random() * 40, Math.sin(angle) * radius);
    cloudGroup.add(cloud);
  }
  scene.add(cloudGroup);

  // Distant hills: low ridges around the horizon.
  const hillMat = new THREE.MeshBasicMaterial({ color: 0x8d9b76, fog: false });
  for (let ring = 0; ring < 2; ring++) {
    const ridge = new THREE.Group();
    const count = 10 + ring * 4;
    for (let i = 0; i < count; i++) {
      const angle = (i / count) * Math.PI * 2 + ring * 0.4;
      const radius = 330 + ring * 60 + Math.random() * 25;
      const h = 22 + Math.random() * 30 - ring * 6;
      const hill = new THREE.Mesh(new THREE.ConeGeometry(55 + Math.random() * 45, Math.max(h, 8), 6), hillMat);
      hill.position.set(Math.cos(angle) * radius, h / 2 - 6, Math.sin(angle) * radius);
      hill.rotation.y = Math.random() * Math.PI;
      ridge.add(hill);
    }
    scene.add(ridge);
  }

  // Sun light + soft fill.
  const sun = new THREE.DirectionalLight(0xfff2dc, 2.6);
  sun.position.set(70, 95, 40);
  sun.castShadow = true;
  sun.shadow.mapSize.set(1024, 1024);
  sun.shadow.camera.near = 20;
  sun.shadow.camera.far = 300;
  const cam = sun.shadow.camera;
  cam.left = -110; cam.right = 110; cam.top = 110; cam.bottom = -110;
  sun.shadow.bias = -0.0016;
  sun.shadow.normalBias = 0.035;
  scene.add(sun);

  scene.add(new THREE.HemisphereLight(0xbcd8ff, 0x8a6f4d, 0.9));

  // IBL from a tiny gradient PMREM so materials feel grounded.
  const pmrem = new THREE.PMREMGenerator(renderer);
  const envScene = new THREE.Scene();
  envScene.background = skyTex;
  const env = pmrem.fromScene(envScene, 0.04);
  scene.environment = env.texture;
  scene.environmentIntensity = 0.55;
  pmrem.dispose();

  scene.fog = new THREE.Fog(0xd8e2ec, 130, 430);

  return { sun, sky };
}
