// A map's ground as a heightfield (every RES units), the same for the sim (placing, line of sight, range from height) and the renderer
// (the terrain mesh). The map's ground(x, z) gives the shape; the paths are then cut in: canyon floors worn down, the ground flattened
// under each path and its shoulders (not under a bridge or in a tunnel), and steep ground turned to cliff.
import { FLAG_BRIDGE, FLAG_TUNNEL } from './path.js';

export const RES = 0.5;
export const PATH_HALF = 1.1;
export const KINDS = ['grass', 'grass2', 'sand', 'rock', 'water', 'wood', 'path', 'lava', 'stone'];
export const K = Object.fromEntries(KINDS.map((k, i) => [k, i]));
const UNBUILDABLE = new Set([K.rock, K.water, K.path, K.lava]);
const FAR = 99;

export class Terrain {
  constructor(map, tracks) {
    const [W, D] = map.size;
    this.W = W; this.D = D;
    this.x0 = -W / 2 - 2; this.z0 = -D / 2 - 2;
    this.nx = Math.round((W + 4) / RES) + 1;
    this.nz = Math.round((D + 4) / RES) + 1;
    const N = this.nx * this.nz;
    this.h = new Float32Array(N);
    this.kind = new Uint8Array(N);
    this.noBuild = new Uint8Array(N);
    this.pathDist = new Float32Array(N).fill(FAR); // to the nearest flattened path sample
    this.blockDist = new Float32Array(N).fill(FAR); // to the nearest path sample but a tunnel's (towers keep clear of bridges too)
    this.pathY = new Float32Array(N);
    this.water = map.water ?? null;
    for (let j = 0; j < this.nz; j++) {
      for (let i = 0; i < this.nx; i++) {
        const x = this.x0 + i * RES, z = this.z0 + j * RES;
        const g = map.ground(x, z);
        const k = j * this.nx + i;
        this.h[k] = g.h;
        this.kind[k] = K[g.kind] ?? 0;
        if (g.noBuild) this.noBuild[k] = 1;
      }
    }
    // distances to the paths
    const R = 8;
    for (const t of tracks) {
      for (let s = 0; s < t.n; s++) {
        const px = t.xs[s], pz = t.zs[s], f = t.flags[s];
        if (f & FLAG_TUNNEL) continue;
        const i0 = Math.max(0, Math.floor((px - R - this.x0) / RES)), i1 = Math.min(this.nx - 1, Math.ceil((px + R - this.x0) / RES));
        const j0 = Math.max(0, Math.floor((pz - R - this.z0) / RES)), j1 = Math.min(this.nz - 1, Math.ceil((pz + R - this.z0) / RES));
        for (let j = j0; j <= j1; j++) {
          const dz = this.z0 + j * RES - pz;
          for (let i = i0; i <= i1; i++) {
            const dx = this.x0 + i * RES - px;
            const d = Math.sqrt(dx * dx + dz * dz);
            const k = j * this.nx + i;
            if (d < this.blockDist[k]) this.blockDist[k] = d;
            if (!(f & FLAG_BRIDGE) && d < this.pathDist[k]) { this.pathDist[k] = d; this.pathY[k] = t.ys[s]; }
          }
        }
      }
    }
    // canyon floors, then the paths flattened in
    const smooth = (a, b, x) => { const u = Math.max(0, Math.min(1, (x - a) / (b - a))); return u * u * (3 - 2 * u); };
    for (let k = 0; k < N; k++) {
      const d = this.pathDist[k];
      if (map.canyon) {
        const c = map.canyon;
        const u = smooth(c.width, c.width + c.wall, d);
        if (u < 1 && this.kind[k] !== K.lava) this.h[k] = c.floor + (this.h[k] - c.floor) * u;
      }
      if (d < PATH_HALF + 2.2) {
        const u = smooth(PATH_HALF + 0.15, PATH_HALF + 2.2, d);
        this.h[k] = this.pathY[k] - 0.03 + (this.h[k] - this.pathY[k] + 0.03) * u;
        if (d < PATH_HALF) this.kind[k] = K.path;
        else if (this.kind[k] === K.water) this.kind[k] = K.sand;
      }
    }
    // cliffs: steep ground that isn't path, water, wood or stone
    for (let j = 1; j < this.nz - 1; j++) {
      for (let i = 1; i < this.nx - 1; i++) {
        const k = j * this.nx + i;
        const gx = (this.h[k + 1] - this.h[k - 1]) / (2 * RES), gz = (this.h[k + this.nx] - this.h[k - this.nx]) / (2 * RES);
        const slope = Math.hypot(gx, gz);
        if (slope > 0.9 && ![K.path, K.water, K.wood, K.lava].includes(this.kind[k])) this.kind[k] = K.rock;
      }
    }
    // the island's edge: nothing beyond the map
    for (let j = 0; j < this.nz; j++) {
      for (let i = 0; i < this.nx; i++) {
        const x = this.x0 + i * RES, z = this.z0 + j * RES;
        if (Math.abs(x) > W / 2 - 0.6 || Math.abs(z) > D / 2 - 0.6) this.noBuild[j * this.nx + i] = 1;
      }
    }
    // props keep their ground clear
    for (const p of map.props ?? []) this.clearAround(p.x, p.z, p.r ?? 0);
  }

  clearAround(x, z, r) {
    if (!r) return;
    const i0 = Math.max(0, Math.floor((x - r - this.x0) / RES)), i1 = Math.min(this.nx - 1, Math.ceil((x + r - this.x0) / RES));
    const j0 = Math.max(0, Math.floor((z - r - this.z0) / RES)), j1 = Math.min(this.nz - 1, Math.ceil((z + r - this.z0) / RES));
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      if (Math.hypot(this.x0 + i * RES - x, this.z0 + j * RES - z) <= r) this.noBuild[j * this.nx + i] = 1;
    }
  }

  /** The ground's height at (x, z), bilinear */
  heightAt(x, z) {
    const fx = Math.max(0, Math.min(this.nx - 1.001, (x - this.x0) / RES));
    const fz = Math.max(0, Math.min(this.nz - 1.001, (z - this.z0) / RES));
    const i = Math.floor(fx), j = Math.floor(fz), u = fx - i, v = fz - j;
    const k = j * this.nx + i;
    const a = this.h[k], b = this.h[k + 1], c = this.h[k + this.nx], d = this.h[k + this.nx + 1];
    const h = a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
    return this.water != null ? Math.max(h, this.water) : h;
  }

  cell(x, z) {
    const i = Math.round((x - this.x0) / RES), j = Math.round((z - this.z0) / RES);
    if (i < 0 || j < 0 || i >= this.nx || j >= this.nz) return -1;
    return j * this.nx + i;
  }

  kindAt(x, z) { const k = this.cell(x, z); return k < 0 ? K.rock : this.kind[k]; }

  /**
   * Whether a tower of footprint `foot` can stand at (x, z): on the island, on ground that's built on (not cliff, water, lava or path),
   * clear of every path (bridges included), and fairly flat. Returns null if it can, or the reason it can't.
   */
  whyNot(x, z, foot) {
    const W = this.W / 2 - 0.8, D = this.D / 2 - 0.8;
    if (Math.abs(x) > W || Math.abs(z) > D) return 'off the island';
    let lo = Infinity, hi = -Infinity;
    for (const [ox, oz] of [[0, 0], [foot, 0], [-foot, 0], [0, foot], [0, -foot], [foot * 0.7, foot * 0.7], [-foot * 0.7, -foot * 0.7], [foot * 0.7, -foot * 0.7], [-foot * 0.7, foot * 0.7]]) {
      const k = this.cell(x + ox, z + oz);
      if (k < 0 || this.noBuild[k]) return 'not here';
      const kind = this.kind[k];
      if (kind === K.water) return 'in the water';
      if (kind === K.lava) return 'in the lava';
      if (kind === K.rock) return 'too steep';
      if (kind === K.path) return 'on the path';
      const h = this.h[k];
      lo = Math.min(lo, h); hi = Math.max(hi, h);
    }
    if (hi - lo > 0.9) return 'too steep';
    const k = this.cell(x, z);
    if (this.blockDist[k] < PATH_HALF + foot * 0.85) return 'on the path';
    return null;
  }
}

export const isUnbuildable = (kind) => UNBUILDABLE.has(kind);
