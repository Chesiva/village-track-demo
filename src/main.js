import * as THREE from 'three';
import { TrackPath, TRACK_WIDTH } from './track/TrackPath.js';
import { buildTrack } from './track/TrackMesh.js';
import { buildVillage } from './village/Village.js';
import { buildEnvironment } from './village/Environment.js';
import { Hilux } from './vehicle/Hilux.js';
import { CameraController } from './vehicle/CameraController.js';
import { Dust } from './fx/Dust.js';
import { Input } from './input/Input.js';

const canvas = document.getElementById('scene');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.05;

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(62, window.innerWidth / window.innerHeight, 0.1, 800);

const env = buildEnvironment(scene, renderer);

const path = new TrackPath();
buildTrack(path, scene);
const loadingBar = document.getElementById('bar-fill');
const loadingText = document.getElementById('loading-text');
loadingText.textContent = 'Loading village...';
await buildVillage(scene, path, (p) => { loadingBar.style.width = `${Math.round(p * 30)}%`; });

const dust = new Dust(scene);
const car = new Hilux(scene, { modelUrl: `${import.meta.env.BASE_URL}models/hilux_ready.glb` });
loadingText.textContent = 'Loading Hilux...';
await car.load((p) => { loadingBar.style.width = `${30 + Math.round(p * 70)}%`; });
car.reset(0, path);

const cameraRig = new CameraController(camera);

const input = new Input(
  document.getElementById('touch'),
  () => { car.reset(car.progress ?? 0, path); cameraRig.snap(); },
  () => cameraRig.cycle(),
);

// HUD
const speedEl = document.getElementById('speed-value');
const surfaceEl = document.getElementById('surface');
const surfaceLabel = document.getElementById('surface-label');
const lapEl = document.getElementById('lap-time');
const bestEl = document.getElementById('best-time');

document.getElementById('hud').classList.remove('hidden');
document.getElementById('help').classList.remove('hidden');
if ('ontouchstart' in window || navigator.maxTouchPoints > 0) {
  document.getElementById('touch').classList.remove('hidden');
}
document.getElementById('loading').classList.add('done');

// Lap timing along the loop.
let progress = 0;
let lapStart = performance.now();
let best = Infinity;
let lastIndex = 0;

window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});

const clock = new THREE.Clock();

function frame() {
  const dt = Math.min(clock.getDelta(), 0.05);

  const controls = input.read();
  const proj = path.project({ x: car.position.x, z: car.position.y }, car.trackIndex ?? null);
  car.trackIndex = proj.index;
  const halfWidth = TRACK_WIDTH / 2;
  const sample = path.at(proj.distance);

  car.update(dt, controls, {
    surface: proj.surface,
    banking: sample.banking,
    lateral: proj.lateral,
    halfWidth,
  });

  // Track progress for laps (wrap detection).
  const before = lastIndex;
  lastIndex = proj.index;
  if (before > path.samples * 0.85 && lastIndex < path.samples * 0.15) {
    const now = performance.now();
    const lap = (now - lapStart) / 1000;
    lapStart = now;
    if (lap < best) { best = lap; bestEl.textContent = `Best ${formatTime(best)}`; }
    lapEl.textContent = `Lap ${formatTime(lap)}`;
  }
  progress = proj.distance;
  car.progress = progress;

  // Dust from the rear wheels, only when moving.
  const speed = Math.abs(car.speed);
  if (speed > 2) {
    const rearX = car.position.x + Math.sin(car.heading) * 1.5;
    const rearZ = car.position.y + Math.cos(car.heading) * 1.5;
    const rate = proj.surface === 'dirt' ? 0.95 : 0.1;
    if (Math.random() < rate * Math.min(speed / 5, 1.5)) {
      dust.emit(rearX, 0.15, rearZ, { count: proj.surface === 'dirt' ? 4 : 1, speed: 2.2 + speed * 0.12 });
    }
    dust.setSurface(proj.surface);
  }
  dust.update(dt);

  // HUD
  speedEl.textContent = Math.round(speed * 3.6);
  const dirt = proj.surface === 'dirt';
  if (surfaceEl.dataset.surface !== proj.surface) {
    surfaceEl.dataset.surface = proj.surface;
    surfaceEl.classList.toggle('dirt', dirt);
    surfaceEl.classList.toggle('cement', !dirt);
    surfaceLabel.textContent = dirt ? 'Dirt' : 'Cement';
  }

  cameraRig.update(car, dt);
  renderer.render(scene, camera);
  requestAnimationFrame(frame);
}

function formatTime(s) {
  if (!isFinite(s)) return '--';
  const m = Math.floor(s / 60);
  const sec = (s % 60).toFixed(1).padStart(4, '0');
  return m > 0 ? `${m}:${sec}` : `${sec}s`;
}

window.__trackDemo = { car, path, cameraRig, dust, input };
frame();
