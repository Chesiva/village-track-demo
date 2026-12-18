import * as THREE from 'three';

/* ------------------------------------------------------------------ *
 *  TrackPath.js
 *  A smooth closed loop sampled by arc length. Each sample knows its
 *  position, tangent, normal, curvature, banking and surface
 *  (dirt on the first half of the lap, cement on the second half).
 * ------------------------------------------------------------------ */

// Hand-authored loop (metres, XZ plane). Gentle bends so the Hilux can
// hold the line at village-road speeds; one wider sweep on each half.
const CONTROL_POINTS = [
  [0, -46],
  [28, -44],
  [50, -32],
  [59, -10],
  [56, 14],
  [40, 36],
  [16, 47],
  [-12, 48],
  [-38, 40],
  [-55, 24],
  [-62, 2],
  [-58, -22],
  [-42, -40],
  [-22, -47],
];

export const TRACK_WIDTH = 9.5; // road width in metres
export const DIRT_FRACTION = 0.5; // first half of the lap is dirt

export class TrackPath {
  constructor(samples = 1400) {
    const curve = new THREE.CatmullRomCurve3(
      CONTROL_POINTS.map(([x, z]) => new THREE.Vector3(x, 0, z)),
      true,
      'centripetal',
    );
    curve.arcLengthDivisions = 4000;

    this.curve = curve;
    this.length = curve.getLength();
    this.samples = samples;

    // Resample uniformly by arc length.
    const pts = curve.getSpacedPoints(samples); // samples + 1 points, last == first
    this.points = pts.slice(0, samples);
    this.step = this.length / samples;

    this.tangents = [];
    this.normals = [];
    this.curvatures = [];
    this.bankings = [];

    for (let i = 0; i < samples; i++) {
      const a = this.points[(i - 1 + samples) % samples];
      const b = this.points[(i + 1) % samples];
      const t = new THREE.Vector3().subVectors(b, a).normalize();
      this.tangents.push(t);
      // Right-hand side normal in the XZ plane.
      this.normals.push(new THREE.Vector3(t.z, 0, -t.x).normalize());
    }

    // Curvature = signed turn per metre (positive = turning right).
    for (let i = 0; i < samples; i++) {
      const t0 = this.tangents[(i - 1 + samples) % samples];
      const t1 = this.tangents[(i + 1) % samples];
      const cross = t0.x * t1.z - t0.z * t1.x;
      const angle = Math.atan2(cross, t0.dot(t1));
      this.curvatures.push(angle / (2 * this.step));
    }

    // Bank into corners, smoothed so it eases in and out.
    const raw = this.curvatures.map((k) => THREE.MathUtils.clamp(k * 60, -0.06, 0.06));
    const smoothed = smoothCircular(raw, 40, 2);
    this.bankings = smoothed;

    // Surface split: first half of the lap dirt, second half cement.
    this.dirtEnd = Math.floor(samples * DIRT_FRACTION);
  }

  /** Wrap an index into [0, samples). */
  wrap(i) {
    const n = this.samples;
    return ((i % n) + n) % n;
  }

  /** Interpolated sample at a distance along the track (metres). */
  at(distance) {
    const u = (((distance % this.length) + this.length) % this.length) / this.step;
    const i0 = Math.floor(u) % this.samples;
    const i1 = (i0 + 1) % this.samples;
    const f = u - Math.floor(u);

    const position = new THREE.Vector3().lerpVectors(this.points[i0], this.points[i1], f);
    const tangent = new THREE.Vector3().lerpVectors(this.tangents[i0], this.tangents[i1], f).normalize();
    const normal = new THREE.Vector3(tangent.z, 0, -tangent.x).normalize();
    const curvature = THREE.MathUtils.lerp(this.curvatures[i0], this.curvatures[i1], f);
    const banking = THREE.MathUtils.lerp(this.bankings[i0], this.bankings[i1], f);
    const surface = this.surfaceAtIndex(i0);

    return { position, tangent, normal, curvature, banking, surface, index: i0 };
  }

  surfaceAtIndex(i) {
    return this.wrap(i) < this.dirtEnd ? 'dirt' : 'cement';
  }

  /** Surface at a given arc distance. */
  surfaceAt(distance) {
    const d = ((distance % this.length) + this.length) % this.length;
    return d < this.length * DIRT_FRACTION ? 'dirt' : 'cement';
  }

  /**
   * Project a world point onto the track.
   * Returns { distance, lateral, index, surface, ...sample } where
   * lateral > 0 means the point is to the right of the centre line.
   */
  project(point, hint = null) {
    let best = -1;
    let bestD = Infinity;

    if (hint != null) {
      // Local search around the last known index (cheap for per-frame use).
      const span = 70;
      for (let k = -span; k <= span; k++) {
        const i = this.wrap(hint + k);
        const p = this.points[i];
        const d = (p.x - point.x) ** 2 + (p.z - point.z) ** 2;
        if (d < bestD) { bestD = d; best = i; }
      }
    } else {
      for (let i = 0; i < this.samples; i++) {
        const p = this.points[i];
        const d = (p.x - point.x) ** 2 + (p.z - point.z) ** 2;
        if (d < bestD) { bestD = d; best = i; }
      }
    }

    const p = this.points[best];
    const n = this.normals[best];
    const lateral = (point.x - p.x) * n.x + (point.z - p.z) * n.z;
    return {
      index: best,
      distance: best * this.step,
      lateral,
      surface: this.surfaceAtIndex(best),
    };
  }
}

function smoothCircular(values, radius, passes) {
  let out = values.slice();
  const n = out.length;
  for (let p = 0; p < passes; p++) {
    const next = new Array(n);
    for (let i = 0; i < n; i++) {
      let sum = 0;
      let count = 0;
      for (let k = -radius; k <= radius; k++) {
        sum += out[((i + k) % n + n) % n];
        count++;
      }
      next[i] = sum / count;
    }
    out = next;
  }
  return out;
}
