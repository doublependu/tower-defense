// A map in 3D (ai/plan_0.md, "Maps and bosses"): the heightfield the sim uses, coloured by ground kind, with the island's cliffs and
// underside, the paths as ribbons with edges, bridges, water, the map's props, a Lighthouse where each path ends, and trees (which
// step aside when a tower is built where they stand).
import {
  Group, Mesh, BufferGeometry, Float32BufferAttribute, Color, PlaneGeometry, MeshPhongMaterial, InstancedMesh, Matrix4, Quaternion,
  Vector3, Euler, CylinderGeometry, ConeGeometry
} from 'three';
import { RES, K, PATH_HALF } from '../sim/terrain.js';
import { FLAG_BRIDGE, FLAG_TUNNEL } from '../sim/path.js';
import { Rng } from '../sim/rng.js';
import { toonVC, globalUniforms, windPatch } from './materials.js';
import { Builder } from './kit.js';
import { makeProp, lighthouse } from './props.js';

const c = new Color(), c2 = new Color();

function kindColor(kind, pal, out) {
  switch (kind) {
    case K.grass: return out.set(pal.grass);
    case K.grass2: return out.set(pal.grass2 ?? pal.grass);
    case K.sand: return out.set(pal.sand ?? pal.grass);
    case K.rock: return out.set(pal.cliff ?? pal.rock);
    case K.water: return out.set(pal.sand ?? '#c8b98a').multiplyScalar(0.75);
    case K.wood: return out.set(pal.wood ?? '#a8794f');
    case K.path: return out.set(pal.path);
    case K.lava: return out.set(pal.lava ?? '#ff6a1f');
    case K.stone: return out.set(pal.stone ?? pal.rock);
    default: return out.set(pal.grass);
  }
}

function hash(i, j) {
  let n = Math.imul(i * 374761393 + j * 668265263, 1274126177);
  n ^= n >>> 13;
  return ((n >>> 0) % 1000) / 1000;
}

/** The ground: one mesh of the heightfield, vertex-coloured, with a skirt down the island's edge */
function groundMesh(terrain, pal, step) {
  const { nx, nz, x0, z0 } = terrain;
  const cols = Math.floor((nx - 1) / step) + 1, rows = Math.floor((nz - 1) / step) + 1;
  const pos = [], col = [], idx = [];
  const W = terrain.W / 2, D = terrain.D / 2;
  // the island's edge: the grid clipped to the map, so the cliff is straight
  const cx = (x) => Math.max(-W, Math.min(W, x)), cz = (z) => Math.max(-D, Math.min(D, z));
  for (let j = 0; j < rows; j++) {
    for (let i = 0; i < cols; i++) {
      const gi = Math.min(nx - 1, i * step), gj = Math.min(nz - 1, j * step);
      const k = gj * nx + gi;
      const x = cx(x0 + gi * RES), z = cz(z0 + gj * RES);
      const h = terrain.h[k];
      pos.push(x, h, z);
      kindColor(terrain.kind[k], pal, c);
      // a little variety: noise, and higher ground a touch lighter
      const n = 0.93 + hash(gi, gj) * 0.1 + Math.max(-0.08, Math.min(0.1, h * 0.025));
      // the path's edge (where the ribbon doesn't reach)
      if (terrain.kind[k] !== K.path && terrain.pathDist[k] < PATH_HALF + 0.45) c.lerp(c2.set(pal.pathEdge ?? pal.path), 0.6);
      col.push(c.r * n, c.g * n, c.b * n);
    }
  }
  for (let j = 0; j < rows - 1; j++) {
    for (let i = 0; i < cols - 1; i++) {
      const a = j * cols + i, b = a + 1, d = a + cols, e = d + 1;
      if ((i + j) % 2) idx.push(a, d, b, b, d, e); else idx.push(a, d, e, a, e, b);
    }
  }
  // the skirt: the edge loop dropped to the underside
  const edge = [];
  for (let i = 0; i < cols; i++) edge.push(i);
  for (let j = 1; j < rows; j++) edge.push(j * cols + cols - 1);
  for (let i = cols - 2; i >= 0; i--) edge.push((rows - 1) * cols + i);
  for (let j = rows - 2; j > 0; j--) edge.push(j * cols);
  const base = pos.length / 3;
  c.set(pal.cliff ?? pal.rock);
  const lowY = -3.2;
  for (let e = 0; e < edge.length; e++) {
    const v = edge[e];
    const x = pos[v * 3], y = pos[v * 3 + 1], z = pos[v * 3 + 2];
    const n = 0.85 + hash(e, 7) * 0.2;
    pos.push(x, y - 0.02, z); col.push(c.r * n, c.g * n, c.b * n);
    pos.push(x * 0.995, lowY - hash(e, 3) * 1.2, z * 0.995); col.push(c.r * 0.7, c.g * 0.7, c.b * 0.7);
  }
  for (let e = 0; e < edge.length; e++) {
    const a = base + e * 2, b = base + ((e + 1) % edge.length) * 2;
    idx.push(a, b, a + 1, b, b + 1, a + 1);
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new Float32BufferAttribute(col, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

/** The rocky underside below the island, so it floats */
function underside(terrain, pal) {
  const b = new Builder();
  const W = terrain.W / 2, D = terrain.D / 2;
  // square frusta: four-sided, turned a quarter so their sides line up with the island's before they're stretched to it
  b.add(new CylinderGeometry(Math.SQRT2, Math.SQRT2 * 0.6, 1, 4).rotateY(Math.PI / 4), { p: [0, -3.2 - 4, 0], sc: [W * 0.99, 8, D * 0.99], c: [pal.under ?? '#6f5c4f', 0.25] });
  b.add(new ConeGeometry(Math.SQRT2, 1, 4).rotateY(Math.PI / 4).rotateX(Math.PI), { p: [0, -3.2 - 8 - 5, 0], sc: [W * 0.6, 10, D * 0.6], c: [pal.under ?? '#6f5c4f', 0.3] });
  for (let i = 0; i < 6; i++) {
    const x = (hash(i, 1) - 0.5) * W * 1.4, z = (hash(i, 2) - 0.5) * D * 1.4;
    b.cone(2 + hash(i, 3) * 3, 5 + hash(i, 4) * 6, { p: [x, -11 - hash(i, 5) * 4, z], r: [Math.PI, hash(i, 6), 0], c: [pal.under ?? '#6f5c4f', 0.3] }, 5);
  }
  return b.build();
}

/** A path as a ribbon: four strips across (edge, path, path, edge), sitting just over the ground; none in tunnels */
function pathRibbon(track, pal, W, D) {
  const pos = [], col = [], idx = [];
  const edge = new Color(pal.pathEdge ?? pal.path), mid = new Color(pal.path);
  const across = [-PATH_HALF, -PATH_HALF + 0.22, PATH_HALF - 0.22, PATH_HALF];
  const tint = [edge, mid, mid, edge];
  let prev = -1;
  for (let s = 0; s < track.n; s += 2) {
    // none in tunnels, nor beyond the island's edge (balloons come up from the clouds below it)
    if (track.flags[s] & FLAG_TUNNEL || Math.abs(track.xs[s]) > W - 0.3 || Math.abs(track.zs[s]) > D - 0.3) { prev = -1; continue; }
    const x = track.xs[s], y = track.ys[s] + 0.05, z = track.zs[s], nx = track.dz[s], nz = -track.dx[s];
    const row = pos.length / 3;
    across.forEach((a, k) => {
      pos.push(x + nx * a, y, z + nz * a);
      const n = 0.95 + hash(s, k) * 0.08;
      col.push(tint[k].r * n, tint[k].g * n, tint[k].b * n);
    });
    if (prev >= 0) for (let k = 0; k < 3; k++) idx.push(prev + k, row + k, prev + k + 1, prev + k + 1, row + k, row + k + 1);
    prev = row;
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new Float32BufferAttribute(col, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

/** Bridge decks, rails and posts where a path is flagged as a bridge */
function bridges(track, terrain, pal) {
  const b = new Builder();
  const wood = pal.wood ?? '#a8794f';
  let any = false;
  for (let s = 0; s < track.n; s += 3) {
    if (!(track.flags[s] & FLAG_BRIDGE)) continue;
    any = true;
    const x = track.xs[s], y = track.ys[s], z = track.zs[s];
    const ang = Math.atan2(track.dx[s], track.dz[s]);
    b.box(PATH_HALF * 2 + 0.5, 0.2, 0.7, { p: [x, y - 0.06, z], r: [0, ang, 0], c: [wood, 0.25] });
    const nx = track.dz[s], nz = -track.dx[s];
    for (const side of [-1, 1]) {
      const px = x + nx * (PATH_HALF + 0.2) * side, pz = z + nz * (PATH_HALF + 0.2) * side;
      b.box(0.1, 0.12, 0.8, { p: [px, y + 0.55, pz], r: [0, ang, 0], c: '#7a5232' });
      if (s % 6 === 0) b.box(0.12, 0.65, 0.12, { p: [px, y + 0.25, pz], c: '#7a5232' });
      if (s % 12 === 0) {
        const gy = terrain.heightAt(px, pz);
        const h = y - gy;
        if (h > 0.4) b.cyl(0.14, 0.16, h, { p: [px, gy + h / 2, pz], c: '#6b4a2b' }, 6);
      }
    }
  }
  return any ? b.build() : null;
}

function waterMesh(terrain, map) {
  const W = terrain.W, D = terrain.D;
  const geo = new PlaneGeometry(W, D, 1, 1);
  geo.rotateX(-Math.PI / 2);
  const mat = new MeshPhongMaterial({ color: new Color(map.palette.water ?? '#3a9ad9'), transparent: true, opacity: 0.82, shininess: 90, specular: new Color('#ffffff') });
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = globalUniforms.uTime;
    shader.fragmentShader = 'uniform float uTime;\n' + shader.fragmentShader.replace(
      '#include <color_fragment>',
      `#include <color_fragment>
       vec2 wp = vViewPosition.xz;
       float ripple = sin(gl_FragCoord.x * 0.05 + uTime * 1.3) * sin(gl_FragCoord.y * 0.07 - uTime * 1.1);
       diffuseColor.rgb += ripple * 0.035;`
    );
  };
  const m = new Mesh(geo, mat);
  m.position.y = map.water + 0.02;
  m.receiveShadow = true;
  m.renderOrder = 1;
  return m;
}

const TREE_KINDS = {
  'broadleaf-a': (b, s, r) => {
    b.cyl(0.14 * s, 0.22 * s, 1.3 * s, { p: [0, 0.65 * s, 0], c: '#7a5232' }, 6);
    b.ico(0.95 * s, { p: [0, 1.9 * s, 0], sc: [1, 0.9, 1], c: ['#4f9a3c', 0.3], sway: 1 });
    b.ico(0.65 * s, { p: [0.45 * s, 2.35 * s, 0.1 * s], c: ['#5fb74a', 0.3], sway: 1 });
  },
  'conifer-a': (b, s) => {
    b.cyl(0.12 * s, 0.18 * s, 0.8 * s, { p: [0, 0.4 * s, 0], c: '#6b4a2b' }, 6);
    for (let i = 0; i < 3; i++) b.cone((1.0 - i * 0.25) * s, 1.2 * s, { p: [0, (1.1 + i * 0.7) * s, 0], c: ['#2f7a4a', 0.25], sway: 0.5 + i * 0.25 }, 7);
  },
  pine: (b, s) => {
    b.cyl(0.1 * s, 0.15 * s, 1.0 * s, { p: [0, 0.5 * s, 0], c: '#6b4a2b' }, 6);
    b.cone(0.75 * s, 3.0 * s, { p: [0, 2.2 * s, 0], c: ['#3d6e4f', 0.25], sway: 0.8 }, 7);
  }
};

/** A tree's look on a map: snow-capped on the peaks, red-leaved in the canyon */
function treeGeometry(kind, pal) {
  const b = new Builder();
  (TREE_KINDS[kind] ?? TREE_KINDS['broadleaf-a'])(b, 1);
  if (pal.snow) b.cone(0.55, 0.5, { p: [0, kind === 'pine' ? 3.45 : 2.95, 0], c: '#ffffff', sway: 1 }, 7);
  return b.build();
}

export class MapView {
  /**
   * @param world { map, tracks, terrain } from sim/world.js
   * @param tier  the graphics level
   */
  constructor(world, tier) {
    const { map, tracks, terrain } = world;
    this.map = map; this.terrain = terrain; this.tracks = tracks;
    this.group = new Group();
    this.updaters = [];
    const pal = map.palette;
    const ground = new Mesh(groundMesh(terrain, pal, tier.name === 'low' ? 2 : 1), toonVC('ground'));
    ground.receiveShadow = true;
    this.group.add(ground);
    this.group.add(new Mesh(underside(terrain, pal), toonVC('ground')));
    for (const t of tracks) {
      const r = new Mesh(pathRibbon(t, pal, terrain.W / 2, terrain.D / 2), toonVC('ground'));
      r.receiveShadow = true;
      r.renderOrder = 2;
      this.group.add(r);
      const br = bridges(t, terrain, pal);
      if (br) { const m = new Mesh(br, toonVC('prop')); m.castShadow = m.receiveShadow = true; this.group.add(m); }
    }
    if (map.water != null) this.group.add(waterMesh(terrain, map));
    // props, fewer on Low
    const outline = tier.outlines;
    const props = (map.props ?? []).filter((p, i) => tier.props >= 1 || p.kind === 'windmill' || p.kind === 'tunnel' || p.kind === 'castle' || i % 2 === 0);
    for (const p of props) {
      const prop = makeProp(p, terrain.heightAt(p.x, p.z), { outline });
      if (!prop) continue;
      this.group.add(prop.group);
      if (prop.update) this.updaters.push(prop);
    }
    // the Lighthouse where each path ends (paths that join share one)
    this.lighthouses = [];
    for (const t of tracks) {
      const n = t.n - 1;
      const x = t.xs[n] + t.dx[n] * 2.4, z = t.zs[n] + t.dz[n] * 2.4;
      if (this.lighthouses.some((l) => Math.hypot(l.x - x, l.z - z) < 4)) continue;
      const lh = lighthouse({ outline });
      lh.group.position.set(x, Math.max(terrain.heightAt(x, z), t.ys[n]) - 0.1, z);
      lh.group.scale.setScalar(0.62);
      this.group.add(lh.group);
      this.updaters.push(lh);
      this.lighthouses.push({ x, z, y: lh.group.position.y, prop: lh });
    }
    this.buildTrees(tier);
  }

  buildTrees(tier) {
    const { map, terrain } = this;
    const spec = map.trees ?? { count: 0, species: [] };
    const count = Math.round(spec.count * tier.trees);
    const rng = new Rng(spec.seed ?? 7);
    const W = terrain.W / 2 - 1.2, D = terrain.D / 2 - 1.2;
    const spots = [];
    const props = map.props ?? [];
    for (let tries = 0; tries < count * 40 && spots.length < count; tries++) {
      const x = rng.range(-W, W), z = rng.range(-D, D);
      const k = terrain.cell(x, z);
      if (k < 0) continue;
      const kind = terrain.kind[k];
      if (kind === K.path || kind === K.water || kind === K.lava || kind === K.wood || kind === K.rock) continue;
      if (terrain.blockDist[k] < 2.8) continue;
      if (props.some((p) => Math.hypot(p.x - x, p.z - z) < (p.r ?? 1) + 1.4)) continue;
      if (this.lighthouses.some((l) => Math.hypot(l.x - x, l.z - z) < 3)) continue;
      if (spots.some((s) => Math.hypot(s.x - x, s.z - z) < 1.9)) continue;
      spots.push({ x, z, y: terrain.heightAt(x, z) - 0.05, s: rng.range(0.75, 1.2), rot: rng.range(0, 6.28), species: rng.pick(spec.species.length ? spec.species : ['broadleaf-a']) });
    }
    this.trees = [];
    const bySpecies = new Map();
    for (const s of spots) { if (!bySpecies.has(s.species)) bySpecies.set(s.species, []); bySpecies.get(s.species).push(s); }
    const m = new Matrix4(), q = new Quaternion(), e = new Euler(), v = new Vector3(), sc = new Vector3();
    const mat = toonVC('tree');
    if (!mat.userData.wind) { windPatch(mat, 'tree', 'aSway', 0.09); mat.userData.wind = true; }
    for (const [species, list] of bySpecies) {
      const mesh = new InstancedMesh(treeGeometry(species, map.palette), mat, list.length);
      mesh.castShadow = true;
      mesh.receiveShadow = false;
      list.forEach((s, i) => {
        m.compose(v.set(s.x, s.y, s.z), q.setFromEuler(e.set(0, s.rot, 0)), sc.setScalar(s.s));
        mesh.setMatrixAt(i, m);
        this.trees.push({ ...s, mesh, i, gone: false });
      });
      mesh.computeBoundingSphere();
      this.group.add(mesh);
    }
  }

  /** Trees where a tower now stands step aside */
  clearTrees(x, z, r) {
    const m = new Matrix4();
    const touched = new Set();
    for (const t of this.trees) {
      if (t.gone || Math.hypot(t.x - x, t.z - z) > r) continue;
      t.gone = true;
      m.makeScale(0, 0, 0);
      t.mesh.setMatrixAt(t.i, m);
      touched.add(t.mesh);
    }
    for (const mesh of touched) mesh.instanceMatrix.needsUpdate = true;
  }

  update(dt, t) { for (const u of this.updaters) u.update(dt, t); }
}

