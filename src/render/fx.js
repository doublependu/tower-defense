// Shots and effects (ai/plan_0.md, "Design: rendering and performance"): projectiles drawn as instances per kind, pop confetti and
// sparks as a pool of instanced bits (capped per graphics level), rings for blasts and abilities, Tesla arcs, Sun beams, burning
// patches, frost gusts, and the range ring and placement ghost's disc.
import {
  Group, Mesh, InstancedMesh, Matrix4, Quaternion, Vector3, Euler, Color, DynamicDrawUsage, RingGeometry, CircleGeometry,
  MeshBasicMaterial, LineSegments, LineBasicMaterial, BufferGeometry, Float32BufferAttribute, CylinderGeometry, ConeGeometry,
  OctahedronGeometry, AdditiveBlending, DoubleSide
} from 'three';
import { Builder } from './kit.js';
import { toonVC } from './materials.js';

const m4 = new Matrix4(), q = new Quaternion(), e = new Euler(), pos = new Vector3(), scl = new Vector3(), col = new Color();
const UP = new Vector3(0, 1, 0), dir = new Vector3();

const PROJ = {
  quill: () => new Builder().cyl(0.03, 0.03, 0.55, { r: [Math.PI / 2, 0, 0], c: '#f0e2c0' }, 4).cone(0.05, 0.16, { p: [0, 0, 0.33], r: [Math.PI / 2, 0, 0], c: '#5a3d26' }, 4).build(),
  pin: () => new Builder().cyl(0.025, 0.025, 0.4, { r: [Math.PI / 2, 0, 0], c: '#ff7aa8' }, 4).sphere(0.06, { p: [0, 0, -0.2], c: '#ffd166' }, 5, 4).build(),
  pebble: () => new Builder().dodeca(0.22, { c: ['#9b8f80', 0.2] }).build(),
  boulder: () => new Builder().dodeca(0.38, { c: ['#8a7f72', 0.2] }).build(),
  bee: () => new Builder().sphere(0.12, { sc: [0.8, 0.8, 1.2], c: '#ffc43d' }, 6, 5).box(0.18, 0.02, 0.08, { p: [0, 0.1, 0], c: '#ffffff' }).build(),
  harpoon: () => new Builder().cyl(0.04, 0.04, 1.4, { r: [Math.PI / 2, 0, 0], c: '#8a6a45' }, 5).cone(0.1, 0.3, { p: [0, 0, 0.8], r: [Math.PI / 2, 0, 0], c: '#c9d3e0' }, 5).build(),
  gust: () => new Builder().ico(0.28, { c: '#eaf6ff' }).build(),
  fireball: () => new Builder().ico(0.26, { c: '#ff8a2a' }, 1).build(),
  star: () => new Builder().octa(0.2, { c: '#ffe26b' }).build()
};
const GLOWING = new Set(['fireball', 'star', 'gust']);

export class FxView {
  constructor(tier, scene) {
    this.group = new Group();
    this.tier = tier;
    this.scene = scene;
    // projectiles
    this.proj = {};
    for (const [k, make] of Object.entries(PROJ)) {
      const mat = GLOWING.has(k) ? new MeshBasicMaterial({ vertexColors: true, toneMapped: false, transparent: k === 'gust', opacity: k === 'gust' ? 0.7 : 1 }) : toonVC('proj');
      const m = new InstancedMesh(make(), mat, k === 'quill' || k === 'pin' ? 900 : 300);
      m.instanceMatrix.setUsage(DynamicDrawUsage);
      m.count = 0;
      m.frustumCulled = false;
      this.proj[k] = m;
      this.group.add(m);
    }
    // particles: little bits of popped rubber and sparks
    this.maxParticles = tier.maxParticles;
    this.parts = [];
    const pgeo = new OctahedronGeometry(0.11, 0);
    this.pmesh = new InstancedMesh(pgeo, new MeshBasicMaterial({ toneMapped: false }), this.maxParticles);
    this.pmesh.instanceMatrix.setUsage(DynamicDrawUsage);
    this.pmesh.setColorAt(0, col.set('#ffffff'));
    this.pmesh.count = 0;
    this.pmesh.frustumCulled = false;
    this.group.add(this.pmesh);
    // rings, arcs, beams, patches, gusts
    this.rings = [];
    this.arcs = [];
    this.beams = new Map();
    this.patches = [];
    this.cones = [];
    this.ringGeo = new RingGeometry(0.85, 1, 40);
    this.ringGeo.rotateX(-Math.PI / 2);
    this.discGeo = new CircleGeometry(1, 28);
    this.discGeo.rotateX(-Math.PI / 2);
    this.beamGeo = new CylinderGeometry(0.07, 0.07, 1, 6, 1, true);
    this.beamGeo.translate(0, 0.5, 0);
    this.beamGeo.rotateX(Math.PI / 2);
    this.coneGeo = new ConeGeometry(1, 1, 16, 1, true);
    this.coneGeo.translate(0, -0.5, 0);
    this.coneGeo.rotateX(-Math.PI / 2);
    // the range ring of the selected tower, and the ghost's
    this.range = new Mesh(new RingGeometry(0.97, 1, 64).rotateX(-Math.PI / 2), new MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.8, depthWrite: false }));
    this.rangeFill = new Mesh(this.discGeo, new MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.12, depthWrite: false }));
    this.range.renderOrder = this.rangeFill.renderOrder = 8;
    this.range.visible = this.rangeFill.visible = false;
    this.group.add(this.range, this.rangeFill);
    this.auraRing = new Mesh(new RingGeometry(0.96, 1, 64).rotateX(-Math.PI / 2), new MeshBasicMaterial({ color: '#ffe08a', transparent: true, opacity: 0.5, depthWrite: false }));
    this.auraRing.visible = false;
    this.group.add(this.auraRing);
    this.reduced = false;
  }

  setReduced(r) { this.reduced = r; }

  // ---------------------------------------------------------------- projectiles

  updateProjectiles(list, alpha) {
    const n = {};
    for (const k in this.proj) n[k] = 0;
    for (const p of list) {
      if (!p.alive) continue;
      const k = this.proj[p.kind] ? p.kind : 'quill';
      const mesh = this.proj[k];
      if (n[k] >= mesh.instanceMatrix.count) continue;
      const x = p.px + (p.x - p.px) * alpha, y = p.py + (p.y - p.py) * alpha, z = p.pz + (p.z - p.pz) * alpha;
      const dx = p.x - p.px, dy = p.y - p.py, dz = p.z - p.pz;
      if (k === 'pebble' || k === 'boulder' || k === 'gust' || k === 'fireball' || k === 'star') {
        q.setFromEuler(e.set(p.id * 0.7 + x, p.id + z, 0));
      } else {
        const yaw = Math.atan2(dx, dz), pitch = -Math.atan2(dy, Math.hypot(dx, dz) || 1e-3);
        q.setFromEuler(e.set(pitch, yaw, 0, 'YXZ'));
      }
      m4.compose(pos.set(x, y, z), q, scl.setScalar(k === 'gust' ? 1 + Math.sin(p.id) * 0.2 : 1));
      mesh.setMatrixAt(n[k]++, m4);
    }
    for (const k in this.proj) { this.proj[k].count = n[k]; this.proj[k].instanceMatrix.needsUpdate = true; }
  }

  // ---------------------------------------------------------------- particles

  burst(x, y, z, color, n, { speed = 4, up = 2, life = 0.6, size = 1, gravity = 9 } = {}) {
    const k = this.reduced ? 0.4 : 1;
    n = Math.round(n * this.tier.particles * k);
    for (let i = 0; i < n; i++) {
      if (this.parts.length >= this.maxParticles) this.parts.shift();
      const a = Math.random() * Math.PI * 2, u = Math.random() * 2 - 1, s = speed * (0.4 + Math.random() * 0.6);
      const r = Math.sqrt(1 - u * u);
      this.parts.push({
        x, y, z, vx: Math.cos(a) * r * s, vy: u * s + up, vz: Math.sin(a) * r * s, life, t: 0, size: size * (0.6 + Math.random() * 0.7),
        color: Array.isArray(color) ? color[i % color.length] : color, rot: Math.random() * 6, g: gravity
      });
    }
  }

  updateParticles(dt) {
    let n = 0;
    const alive = [];
    for (const p of this.parts) {
      p.t += dt;
      if (p.t >= p.life) continue;
      p.vy -= p.g * dt;
      p.vx *= 0.97; p.vz *= 0.97;
      p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
      p.rot += dt * 8;
      const s = p.size * (1 - p.t / p.life);
      q.setFromEuler(e.set(p.rot, p.rot * 0.7, 0));
      m4.compose(pos.set(p.x, p.y, p.z), q, scl.set(s, s * 0.6, s));
      this.pmesh.setMatrixAt(n, m4);
      this.pmesh.setColorAt(n, col.set(p.color));
      n++;
      alive.push(p);
    }
    this.parts = alive;
    this.pmesh.count = n;
    this.pmesh.instanceMatrix.needsUpdate = true;
    if (this.pmesh.instanceColor) this.pmesh.instanceColor.needsUpdate = true;
  }

  // ---------------------------------------------------------------- rings, arcs, beams, patches, cones

  ring(x, y, z, r, color, { life = 0.4, from = 0.3, opacity = 0.8 } = {}) {
    if (this.rings.length > 40) { const old = this.rings.shift(); this.group.remove(old.mesh); old.mesh.material.dispose(); }
    const mesh = new Mesh(this.ringGeo, new MeshBasicMaterial({ color, transparent: true, opacity, depthWrite: false, side: DoubleSide, toneMapped: false }));
    mesh.position.set(x, y, z);
    mesh.renderOrder = 7;
    this.group.add(mesh);
    this.rings.push({ mesh, r, life, t: 0, from, opacity });
  }

  arc(from, pts, color = '#bfe6ff') {
    const verts = [];
    let a = from;
    for (const b of pts) {
      const segs = 4;
      let prev = a;
      for (let i = 1; i <= segs; i++) {
        const u = i / segs;
        const j = i === segs ? 0 : 0.35;
        const p = [a[0] + (b[0] - a[0]) * u + (Math.random() - 0.5) * j, a[1] + (b[1] - a[1]) * u + (Math.random() - 0.5) * j, a[2] + (b[2] - a[2]) * u + (Math.random() - 0.5) * j];
        verts.push(...prev, ...p);
        prev = p;
      }
      a = b;
    }
    const g = new BufferGeometry();
    g.setAttribute('position', new Float32BufferAttribute(verts, 3));
    const line = new LineSegments(g, new LineBasicMaterial({ color, transparent: true, opacity: 1, toneMapped: false, blending: AdditiveBlending }));
    line.renderOrder = 9;
    this.group.add(line);
    this.arcs.push({ line, t: 0, life: 0.14 });
  }

  /** The Sun Mirror's beam, from its dish to its target, while it holds one */
  beam(id, from, to, heat) {
    let b = this.beams.get(id);
    if (!b) {
      const mesh = new Mesh(this.beamGeo, new MeshBasicMaterial({ color: '#ffd166', transparent: true, opacity: 0.85, toneMapped: false, blending: AdditiveBlending, depthWrite: false }));
      mesh.renderOrder = 9;
      this.group.add(mesh);
      b = { mesh, seen: 0 };
      this.beams.set(id, b);
    }
    b.seen = 2;
    b.mesh.position.set(from[0], from[1], from[2]);
    dir.set(to[0] - from[0], to[1] - from[1], to[2] - from[2]);
    const len = dir.length();
    b.mesh.lookAt(to[0], to[1], to[2]);
    const w = 0.8 + heat * 2.2;
    b.mesh.scale.set(w, w, len);
    b.mesh.material.color.setHSL(0.12 - heat * 0.08, 1, 0.6 + heat * 0.15);
  }

  patch(x, y, z, r, dur) {
    const mesh = new Mesh(this.discGeo, new MeshBasicMaterial({ color: '#ff7a2a', transparent: true, opacity: 0.55, depthWrite: false, toneMapped: false }));
    mesh.position.set(x, y + 0.08, z);
    mesh.scale.setScalar(r);
    mesh.renderOrder = 7;
    this.group.add(mesh);
    this.patches.push({ mesh, t: 0, life: dur });
  }

  cone(x, y, z, aim, angle, range, color = '#cfefff') {
    if (this.cones.length > 16) return;
    const half = Math.min(angle / 2, 1.5);
    const mesh = new Mesh(this.coneGeo, new MeshBasicMaterial({ color, transparent: true, opacity: 0.35, depthWrite: false, side: DoubleSide, toneMapped: false }));
    mesh.position.set(x, y, z);
    if (angle > 3.1) { mesh.geometry = this.discGeo; mesh.scale.setScalar(range); mesh.position.y = y - 0.6; }
    else { mesh.rotation.y = aim; mesh.scale.set(Math.tan(half) * range * 0.6, 0.5, range * 0.9); }
    mesh.renderOrder = 7;
    this.group.add(mesh);
    this.cones.push({ mesh, t: 0, life: 0.3 });
  }

  /** The range ring: around a selected tower or the ghost; red where it can't be built */
  showRange(x, y, z, r, ok = true, aura = 0) {
    this.range.visible = this.rangeFill.visible = r > 0;
    this.range.position.set(x, y + 0.12, z);
    this.rangeFill.position.set(x, y + 0.1, z);
    this.range.scale.setScalar(Math.max(0.01, r));
    this.rangeFill.scale.setScalar(Math.max(0.01, r));
    const c = ok ? '#ffffff' : '#ff5d5d';
    this.range.material.color.set(c);
    this.rangeFill.material.color.set(c);
    this.auraRing.visible = aura > 0;
    if (aura) { this.auraRing.position.set(x, y + 0.14, z); this.auraRing.scale.setScalar(aura); }
  }

  hideRange() { this.range.visible = this.rangeFill.visible = this.auraRing.visible = false; }

  update(dt) {
    this.updateParticles(dt);
    const fade = (list, fn) => list.filter((it) => {
      it.t += dt;
      if (it.t >= it.life) { const m = it.mesh ?? it.line; this.group.remove(m); m.material.dispose(); if (it.line) m.geometry.dispose(); return false; }
      fn(it, it.t / it.life);
      return true;
    });
    this.rings = fade(this.rings, (it, u) => { it.mesh.scale.setScalar(it.r * (it.from + (1 - it.from) * Math.sqrt(u))); it.mesh.material.opacity = it.opacity * (1 - u); });
    this.arcs = fade(this.arcs, (it, u) => { it.line.material.opacity = 1 - u; });
    this.patches = fade(this.patches, (it, u) => { it.mesh.material.opacity = 0.55 * (1 - u * u) * (0.85 + 0.15 * Math.sin(it.t * 12)); });
    this.cones = fade(this.cones, (it, u) => { it.mesh.material.opacity = 0.35 * (1 - u); });
    for (const [id, b] of this.beams) {
      b.seen--;
      if (b.seen <= 0) { this.group.remove(b.mesh); b.mesh.material.dispose(); this.beams.delete(id); }
    }
  }

  clear() {
    this.parts = [];
    for (const list of [this.rings, this.patches, this.cones]) for (const it of list) { this.group.remove(it.mesh); it.mesh.material.dispose(); }
    for (const it of this.arcs) { this.group.remove(it.line); it.line.material.dispose(); it.line.geometry.dispose(); }
    for (const b of this.beams.values()) { this.group.remove(b.mesh); b.mesh.material.dispose(); }
    this.rings = []; this.patches = []; this.cones = []; this.arcs = []; this.beams.clear();
  }
}
