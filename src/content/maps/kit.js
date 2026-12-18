// Helpers for writing maps: smooth deterministic noise and shapes. A map is data plus a ground(x, z) function that gives the height
// and the ground's kind before the paths are cut in (sim/terrain.js does that).

/** Smooth value noise in about [-1, 1], the same everywhere */
export function noise2(x, z, seed = 0) {
  const xi = Math.floor(x), zi = Math.floor(z);
  const xf = x - xi, zf = z - zi;
  const u = xf * xf * (3 - 2 * xf), v = zf * zf * (3 - 2 * zf);
  const h = (i, j) => {
    let n = Math.imul(i + seed * 131, 374761393) ^ Math.imul(j - seed * 17, 668265263);
    n = Math.imul(n ^ (n >>> 13), 1274126177);
    return ((n ^ (n >>> 16)) >>> 0) / 2147483648 - 1;
  };
  const a = h(xi, zi), b = h(xi + 1, zi), c = h(xi, zi + 1), d = h(xi + 1, zi + 1);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}

/** Two octaves of noise */
export const fbm = (x, z, seed = 0) => noise2(x, z, seed) * 0.65 + noise2(x * 2.1, z * 2.1, seed + 7) * 0.35;

export const smoothstep = (a, b, x) => {
  const t = Math.max(0, Math.min(1, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

/** A round bump: `h` high at (cx, cz), falling to 0 at radius r */
export const bump = (x, z, cx, cz, r, h) => {
  const d = Math.hypot(x - cx, z - cz) / r;
  return d >= 1 ? 0 : h * (1 - d * d) * (1 - d * d);
};

/** A flat-topped plateau: h inside radius r, sloping to 0 over `edge` */
export const plateau = (x, z, cx, cz, r, h, edge = 1.2) => h * (1 - smoothstep(r, r + edge, Math.hypot(x - cx, z - cz)));

/** Inside an axis-aligned rectangle */
export const inRect = (x, z, x0, z0, x1, z1) => x >= x0 && x <= x1 && z >= z0 && z <= z1;
