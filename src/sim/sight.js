// Line of sight (ai/plan_0.md, "3D that matters"): when a tower is placed, which stretches of each path it can see, at the height
// small balloons float and at the height giants float. Worked out once against the terrain, so targeting only looks the answer up.
import { FLAG_TUNNEL, STEP } from './path.js';

export const EYE = 1.6; // a tower's eye above its ground
export const LOW = 1.5; // where small balloons float over the path
export const HIGH = 3.2; // where giants and bosses float
const MAX = 30;

/** For each path: { low: [[d0, d1], …], high: [[d0, d1], …] } */
export function visibleStretches(terrain, tracks, x, y, z, maxRange = MAX) {
  const ey = y + EYE;
  return tracks.map((t) => {
    const out = { low: [], high: [] };
    let openLow = -1, openHigh = -1;
    for (let s = 0; s < t.n; s++) {
      const sx = t.xs[s], sz = t.zs[s];
      const dist = Math.hypot(sx - x, sz - z);
      let low = false, high = false;
      if (dist <= maxRange && !(t.flags[s] & FLAG_TUNNEL)) {
        low = clear(terrain, x, ey, z, sx, t.ys[s] + LOW, sz, dist);
        high = low || clear(terrain, x, ey, z, sx, t.ys[s] + HIGH, sz, dist);
      }
      const d = s * STEP;
      if (low && openLow < 0) openLow = d;
      if (!low && openLow >= 0) { out.low.push([openLow - STEP / 2, d - STEP / 2]); openLow = -1; }
      if (high && openHigh < 0) openHigh = d;
      if (!high && openHigh >= 0) { out.high.push([openHigh - STEP / 2, d - STEP / 2]); openHigh = -1; }
    }
    if (openLow >= 0) out.low.push([openLow - STEP / 2, t.length + 1]);
    if (openHigh >= 0) out.high.push([openHigh - STEP / 2, t.length + 1]);
    return out;
  });
}

/** Whether the ground stays under the line from (x0, y0, z0) to (x1, y1, z1) */
function clear(terrain, x0, y0, z0, x1, y1, z1, dist) {
  const n = Math.floor(dist / 0.5);
  for (let i = 1; i < n; i++) {
    const u = i / n;
    // close to either end the line is at its own ground: skip the first and last half unit
    if (u * dist < 0.7 || (1 - u) * dist < 0.7) continue;
    const g = terrain.heightAt(x0 + (x1 - x0) * u, z0 + (z1 - z0) * u);
    if (g > y0 + (y1 - y0) * u - 0.05) return false;
  }
  return true;
}

export function inStretches(list, d) {
  for (let i = 0; i < list.length; i++) if (d >= list[i][0] && d <= list[i][1]) return true;
  return false;
}
