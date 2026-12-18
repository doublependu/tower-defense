// Building models in code (ai/plan_0.md, Decision 3): primitives placed with a position, rotation and scale, each given a colour, and
// merged into one geometry with vertex colours, so a whole tower is one draw call (plus its outline).
import {
  BufferGeometry, BoxGeometry, CylinderGeometry, ConeGeometry, SphereGeometry, IcosahedronGeometry, TorusGeometry, LatheGeometry,
  OctahedronGeometry, DodecahedronGeometry, Float32BufferAttribute, Matrix4, Quaternion, Euler, Vector3, Vector2, Color
} from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const m4 = new Matrix4(), q = new Quaternion(), e = new Euler(), v = new Vector3(), s = new Vector3();
const col = new Color();

export class Builder {
  constructor() { this.parts = []; }

  /**
   * Adds a geometry: `p` [x, y, z], `r` [rx, ry, rz], `sc` a number or [sx, sy, sz], `c` a colour (or [c, jitter] to vary its shade per
   * vertex), `sway` how much wind moves it (0 none)
   */
  add(geo, { p = [0, 0, 0], r = [0, 0, 0], sc = 1, c = '#ffffff', sway = null } = {}) {
    const g = geo.index ? geo.toNonIndexed() : geo.clone();
    e.set(r[0], r[1], r[2]);
    q.setFromEuler(e);
    if (typeof sc === 'number') s.set(sc, sc, sc); else s.set(sc[0], sc[1], sc[2]);
    m4.compose(v.set(p[0], p[1], p[2]), q, s);
    g.applyMatrix4(m4);
    const n = g.attributes.position.count;
    const colors = new Float32Array(n * 3);
    col.set(Array.isArray(c) ? c[0] : c);
    const jitter = Array.isArray(c) ? c[1] : 0;
    for (let i = 0; i < n; i++) {
      const k = jitter ? 1 + (hashf(i * 7 + n) - 0.5) * jitter : 1;
      colors[i * 3] = col.r * k; colors[i * 3 + 1] = col.g * k; colors[i * 3 + 2] = col.b * k;
    }
    g.setAttribute('color', new Float32BufferAttribute(colors, 3));
    if (sway !== null) g.setAttribute('aSway', new Float32BufferAttribute(new Float32Array(n).fill(sway), 1));
    for (const name of Object.keys(g.attributes)) if (!['position', 'normal', 'color', 'aSway'].includes(name)) g.deleteAttribute(name);
    this.parts.push(g);
    return this;
  }

  box(w, h, d, o) { return this.add(new BoxGeometry(w, h, d), o); }
  cyl(rt, rb, h, o, seg = 10) { return this.add(new CylinderGeometry(rt, rb, h, seg), o); }
  cone(r, h, o, seg = 10) { return this.add(new ConeGeometry(r, h, seg), o); }
  sphere(r, o, w = 12, hs = 8) { return this.add(new SphereGeometry(r, w, hs), o); }
  ico(r, o, detail = 0) { return this.add(new IcosahedronGeometry(r, detail), o); }
  octa(r, o) { return this.add(new OctahedronGeometry(r, 0), o); }
  dodeca(r, o) { return this.add(new DodecahedronGeometry(r, 0), o); }
  torus(r, t, o, rs = 6, ts = 14) { return this.add(new TorusGeometry(r, t, rs, ts), o); }
  lathe(points, o, seg = 12) { return this.add(new LatheGeometry(points.map(([x, y]) => new Vector2(x, y)), seg), o); }

  /** The merged geometry (normals kept from the parts: flat parts stay flat) */
  build() {
    if (!this.parts.length) return new BufferGeometry();
    const sway = this.parts.some((p) => p.attributes.aSway);
    if (sway) for (const p of this.parts) if (!p.attributes.aSway) p.setAttribute('aSway', new Float32BufferAttribute(new Float32Array(p.attributes.position.count), 1));
    const g = mergeGeometries(this.parts);
    for (const p of this.parts) p.dispose();
    this.parts = [];
    g.computeBoundingSphere();
    return g;
  }
}

function hashf(n) {
  n = Math.imul(n ^ 0x27d4eb2d, 0x165667b1);
  n ^= n >>> 15;
  return ((n >>> 0) % 1000) / 1000;
}

/** A balloon's body: a lathe that's round on top and pinches to a knot */
export function balloonProfile(r = 0.5, tall = 1.15, seg = 12) {
  const pts = [];
  const n = Math.max(6, Math.round(seg * 0.8));
  for (let i = 0; i <= n; i++) {
    const a = (i / n) * Math.PI;
    const y = -Math.cos(a) * r * tall;
    let x = Math.sin(a) * r;
    if (a < Math.PI * 0.5) x *= 0.75 + 0.25 * Math.sin(a); // narrower at the bottom
    pts.push([Math.max(0.001, x), y]);
  }
  return pts;
}
