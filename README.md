# Village Track Demo

A compact closed-loop track set in a Tamil village, built with **Three.js + Vite**.

- **Half dirt, half cement:** the lap starts on the dirt road (மண் தடம்) with reddish-brown
  earth, tire ruts and dust puffs behind the rear wheels; it finishes on the cement slab
  road (சிமெண்ட் தடம்) with expansion joints and more grip.
- **Hilux (`public/models/hilux_ready.glb`):** driveable with smooth bicycle-model physics,
  speed-sensitive steering, body pitch/roll, wheel spin and steering, surface-dependent grip
  and top speed (dirt: slower, slides a bit; cement: faster, holds the line).
- **Controls:** `W`/`↑` gas, `S`/`↓` brake + reverse, `A`/`D` or `←`/`→` steer, `R` reset,
  `C` cycle camera (chase / hood / far). On touch devices, on-screen **Left/Right/Gas/Brake**
  buttons appear automatically.
- **HUD:** speed (km/h), current surface (Dirt / Cement), lap and best lap time.

## Run

```bash
pnpm install
pnpm dev        # http://localhost:5173 (listens on 0.0.0.0)
pnpm build      # production build in dist/
```

## Layout

```
public/models/      Hilux + village props (copied from village-mission-3d)
public/draco/       DRACO decoder used by hilux_ready.glb
src/main.js         bootstrap, game loop, HUD, lap timing, dust emission
src/track/          TrackPath.js (arc-length loop, surfaces, banking)
                    TrackMesh.js (road ribbons, canvas textures, start line)
src/vehicle/        Hilux.js (loading + physics), CameraController.js
src/village/        Village.js (props + ground), Environment.js (sky, sun, hills)
src/fx/Dust.js      pooled dust particles
src/input/Input.js  keyboard + touch state
```

Track length is ~351 m; a full-throttle autopilot lap takes about 19 seconds.
