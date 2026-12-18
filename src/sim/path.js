// A path the balloons follow: a Catmull-Rom curve through a map's control points, resampled every STEP units of arc length, so a
// balloon's place is one number (its distance along the path). Samples carry flags: in a tunnel (nothing sees it), on a bridge (the
// ground under it isn't flattened).
export const STEP = 0.25;
export const FLAG_TUNNEL = 1;
export const FLAG_BRIDGE = 2;

export class PathTrack {
  /**
   * @param pts [{ x, y, z, segFlags }] control points with their heights, and the flags of the segment each one starts
   */
  constructor(pts) {
    // a dense polyline first
    const dense = [];
    const P = (i) => pts[Math.max(0, Math.min(pts.length - 1, i))];
    for (let i = 0; i < pts.length - 1; i++) {
      const p0 = P(i - 1), p1 = P(i), p2 = P(i + 1), p3 = P(i + 2);
      const seg = Math.hypot(p2.x - p1.x, p2.z - p1.z);
      const n = Math.max(4, Math.ceil(seg * 6));
      for (let k = 0; k < n; k++) {
        const t = k / n;
        dense.push({ ...cr(p0, p1, p2, p3, t), flags: p1.segFlags ?? 0 });
      }
    }
    const last = pts[pts.length - 1];
    dense.push({ x: last.x, y: last.y, z: last.z, flags: 0 });
    // arc length
    const cum = [0];
    for (let i = 1; i < dense.length; i++) {
      const a = dense[i - 1], b = dense[i];
      cum.push(cum[i - 1] + Math.hypot(b.x - a.x, b.z - a.z));
    }
    this.length = cum[cum.length - 1];
    this.n = Math.floor(this.length / STEP) + 1;
    this.xs = new Float32Array(this.n);
    this.ys = new Float32Array(this.n);
    this.zs = new Float32Array(this.n);
    this.dx = new Float32Array(this.n);
    this.dz = new Float32Array(this.n);
    this.flags = new Uint8Array(this.n);
    let j = 0;
    for (let i = 0; i < this.n; i++) {
      const d = i * STEP;
      while (j < cum.length - 2 && cum[j + 1] < d) j++;
      const a = dense[j], b = dense[j + 1] ?? a;
      const span = cum[j + 1] - cum[j] || 1;
      const t = Math.max(0, Math.min(1, (d - cum[j]) / span));
      this.xs[i] = a.x + (b.x - a.x) * t;
      this.ys[i] = a.y + (b.y - a.y) * t;
      this.zs[i] = a.z + (b.z - a.z) * t;
      this.flags[i] = a.flags;
    }
    for (let i = 0; i < this.n; i++) {
      const a = Math.max(0, i - 2), b = Math.min(this.n - 1, i + 2);
      const dx = this.xs[b] - this.xs[a], dz = this.zs[b] - this.zs[a];
      const l = Math.hypot(dx, dz) || 1;
      this.dx[i] = dx / l;
      this.dz[i] = dz / l;
    }
  }

  /** The sample index at distance d */
  index(d) { return Math.max(0, Math.min(this.n - 1, Math.round(d / STEP))); }

  /** Writes the point at distance d (interpolated) into out: { x, y, z, dx, dz, flags } */
  at(d, out) {
    const f = Math.max(0, Math.min(this.n - 1.001, d / STEP));
    const i = Math.floor(f), t = f - i;
    out.x = this.xs[i] + (this.xs[i + 1] - this.xs[i]) * t;
    out.y = this.ys[i] + (this.ys[i + 1] - this.ys[i]) * t;
    out.z = this.zs[i] + (this.zs[i + 1] - this.zs[i]) * t;
    out.dx = this.dx[i];
    out.dz = this.dz[i];
    out.flags = this.flags[t < 0.5 ? i : i + 1];
    return out;
  }
}

/** Catmull-Rom (uniform) between p1 and p2 */
function cr(p0, p1, p2, p3, t) {
  const t2 = t * t, t3 = t2 * t;
  const f = (a, b, c, d) => 0.5 * (2 * b + (-a + c) * t + (2 * a - 5 * b + 4 * c - d) * t2 + (-a + 3 * b - 3 * c + d) * t3);
  return { x: f(p0.x, p1.x, p2.x, p3.x), y: f(p0.y, p1.y, p2.y, p3.y), z: f(p0.z, p1.z, p2.z, p3.z) };
}

/**
 * The control points of a map's path with their heights and the flags of the segment each starts: a point's height is its own third
 * number, or the map's canyon floor, or the ground's height there.
 */
export function controlPoints(map, path) {
  const pts = path.pts.map(([x, z, y], i) => {
    const h = y ?? (map.canyon ? map.canyon.floor : groundY(map, x, z));
    let segFlags = 0;
    for (const [a, b] of path.tunnel ?? []) if (i >= a && i < b) segFlags |= FLAG_TUNNEL;
    for (const [a, b] of path.bridge ?? []) if (i >= a && i < b) segFlags |= FLAG_BRIDGE;
    return { x, y: h, z, segFlags };
  });
  return pts;
}

function groundY(map, x, z) {
  // the path's own ground: the average over a little patch, so it doesn't follow every bump
  let s = 0, n = 0;
  for (let dx = -1.5; dx <= 1.5; dx += 1.5) for (let dz = -1.5; dz <= 1.5; dz += 1.5) { s += map.ground(x + dx, z + dz).h; n++; }
  return Math.max(map.water != null ? map.water + 1.0 : -Infinity, s / n);
}
