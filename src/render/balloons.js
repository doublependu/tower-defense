// The Drift in 3D (ai/plan_0.md, "Design: rendering and performance"): every balloon an instance, one draw call per shape: the round
// balloon (Puffs, Zips, Bunches, Rubbers, Frosts, Patches, tentacles), see-through Mist, shiny Foil, the Basket and the Zeppelin. Their
// colour per instance carries hits (a white flash), cold (blue) and fire (orange). Positions are interpolated between sim steps.
// The bosses are their own models.
import { Group, Mesh, InstancedMesh, Matrix4, Quaternion, Vector3, Euler, Color, DynamicDrawUsage } from 'three';
import { Builder, balloonProfile } from './kit.js';
import { balloonMaterial, toonVC, outlineMaterial, glow } from './materials.js';
import { BOSSES } from '../content/bosses.js';

const m4 = new Matrix4(), q = new Quaternion(), e = new Euler(), pos = new Vector3(), scl = new Vector3();
const col = new Color(), white = new Color('#ffffff'), cold = new Color('#bfeaff'), hot = new Color('#ff8a2a'), dark = new Color('#1c2440');

function roundGeo(seg) {
  const b = new Builder();
  b.lathe(balloonProfile(0.5, 1.15, seg), { c: '#ffffff' }, seg);
  b.cone(0.09, 0.14, { p: [0, -0.62, 0], r: [Math.PI, 0, 0], c: '#e6e6e6' }, 6);
  b.cyl(0.01, 0.01, 0.7, { p: [0, -1.0, 0], c: '#555555' }, 3);
  return b.build();
}

function basketGeo(seg) {
  const b = new Builder();
  b.lathe(balloonProfile(1.0, 1.15, seg), { c: '#ffffff' }, seg);
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
    b.cyl(0.015, 0.015, 0.75, { p: [Math.cos(a) * 0.32, -1.38, Math.sin(a) * 0.32], r: [Math.sin(a) * 0.35, 0, -Math.cos(a) * 0.35], c: '#5a3d26' }, 3);
  }
  b.box(0.55, 0.42, 0.55, { p: [0, -1.9, 0], c: '#a0723f' });
  b.box(0.6, 0.06, 0.6, { p: [0, -1.68, 0], c: '#7a5232' });
  return b.build();
}

function zeppelinGeo(seg) {
  const b = new Builder();
  b.sphere(1, { sc: [0.85, 0.85, 1.9], c: '#ffffff' }, seg, Math.max(8, seg / 2));
  for (const z of [-0.9, 0, 0.9]) b.torus(0.82 - Math.abs(z) * 0.12, 0.035, { p: [0, 0, z], c: '#f2f2f2' }, 4, seg);
  for (let i = 0; i < 4; i++) b.box(0.05, 0.6, 0.6, { p: [0, 0, -1.75], r: [0, 0, (i * Math.PI) / 2], c: '#dddddd' });
  b.box(0.38, 0.28, 0.9, { p: [0, -0.95, 0.1], c: '#5a3d26' });
  return b.build();
}

/** Where each type's instance goes and how it's sized: [mesh, scale, stretch y] */
// drawn larger than their hit radius (×1.45, giants ×1.2), so they read on a phone
const LOOK = {
  puff: ['round', 0.84, 1], zip: ['round', 0.78, 1.15], bunch: ['bunch', 0.55, 1], rubber: ['round', 1.15, 1], mist: ['mist', 0.95, 1],
  foil: ['foil', 1.0, 1], frost: ['round', 1.0, 1], patch: ['round', 1.0, 1], basket: ['basket', 1.25, 1], zeppelin: ['zeppelin', 1.9, 1],
  tentacle: ['round', 1.2, 1.6]
};

export class BalloonView {
  constructor(tier, cap = 1600) {
    this.group = new Group();
    const seg = tier.segments;
    const mk = (geo, mat, n) => {
      const m = new InstancedMesh(geo, mat, n);
      m.instanceMatrix.setUsage(DynamicDrawUsage);
      m.setColorAt(0, white);
      m.instanceColor.setUsage(DynamicDrawUsage);
      m.count = 0;
      m.frustumCulled = false;
      m.castShadow = tier.name === 'high';
      this.group.add(m);
      return m;
    };
    this.meshes = {
      round: mk(roundGeo(seg), balloonMaterial(), cap),
      mist: mk(roundGeo(seg), balloonMaterial({ opacity: 0.42, shininess: 30 }), 400),
      foil: mk(roundGeo(Math.max(8, seg - 4)), balloonMaterial({ shininess: 140, specular: '#ffffff', flat: true }), 400),
      basket: mk(basketGeo(seg), balloonMaterial(), 80),
      zeppelin: mk(zeppelinGeo(seg), balloonMaterial({ shininess: 50 }), 40)
    };
    this.meshes.mist.renderOrder = 5;
    this.cap = { round: cap, mist: 400, foil: 400, basket: 80, zeppelin: 40 };
    this.bosses = new Map();
    this.outline = tier.outlines;
  }

  /**
   * @param balloons the sim's list
   * @param alpha    how far between the last step and the next (0–1)
   * @param simTime  the sim's clock, for status tints
   */
  update(balloons, alpha, simTime, t, camYaw = 0) {
    const n = { round: 0, mist: 0, foil: 0, basket: 0, zeppelin: 0 };
    const seenBoss = new Set();
    for (const b of balloons) {
      if (!b.alive || b.hidden) continue;
      const x = b.px + (b.x - b.px) * alpha, y = b.py + (b.y - b.py) * alpha, z = b.pz + (b.z - b.pz) * alpha;
      if (b.boss) { seenBoss.add(b.id); this.bossAt(b, x, y, z, simTime, t); continue; }
      const look = LOOK[b.type] ?? LOOK.puff;
      const bob = Math.sin(t * 2.2 + b.id * 1.7) * 0.08;
      // the colour: its own, flashed white when hit, tinted by cold or fire
      col.set(b.def.color);
      if (b.foil && b.stripped) col.lerp(dark, 0.35);
      if (b.freezeUntil > simTime) col.lerp(cold, 0.65);
      else if (b.slowUntil > simTime) col.lerp(cold, 0.35);
      if (b.burnUntil > simTime) col.lerp(hot, 0.35 + 0.15 * Math.sin(t * 20 + b.id));
      if (b.brittleUntil > simTime) col.multiplyScalar(0.9);
      const flash = b.beamed === b.hit ? 1 : simTime - b.hit;
      if (flash >= 0 && flash < 0.1) col.lerp(white, 0.6 * (1 - flash / 0.1));
      if (b.beamed > simTime - 0.1) col.lerp(hot, 0.4);
      // giants lean into their heading
      const yaw = Math.atan2(b.vx, b.vz);
      if (look[0] === 'bunch') {
        for (let k = 0; k < 4; k++) {
          if (n.round >= this.cap.round) break;
          const a = yaw + (k / 4) * Math.PI * 2 + t * 0.6;
          pos.set(x + Math.sin(a) * 0.42, y + bob + (k % 2) * 0.25, z + Math.cos(a) * 0.42);
          q.setFromEuler(e.set(0, 0, Math.sin(a) * 0.25));
          m4.compose(pos, q, scl.setScalar(look[1] * 1.45));
          this.meshes.round.setMatrixAt(n.round, m4);
          this.meshes.round.setColorAt(n.round, col.set(['#ff6f91', '#ffd166', '#5fc7ff', '#7ed957'][k]).lerp(white, flash >= 0 && flash < 0.1 ? 0.5 : 0));
          n.round++;
        }
        continue;
      }
      const key = look[0];
      if (n[key] >= this.cap[key]) continue;
      const wob = b.giant ? 0.04 : 0.12;
      q.setFromEuler(e.set(Math.sin(t * 1.6 + b.id) * wob, key === 'zeppelin' ? yaw : t * 0.3 + b.id, Math.cos(t * 1.3 + b.id) * wob));
      const s = look[1] * (b.giant ? 1.2 : 1.45);
      m4.compose(pos.set(x, y + bob, z), q, scl.set(s, s * look[2], s));
      this.meshes[key].setMatrixAt(n[key], m4);
      this.meshes[key].setColorAt(n[key], col);
      n[key]++;
    }
    for (const [k, mesh] of Object.entries(this.meshes)) {
      mesh.count = n[k];
      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    }
    for (const [id, view] of this.bosses) if (!seenBoss.has(id)) { this.group.remove(view.group); this.bosses.delete(id); }
  }

  bossAt(b, x, y, z, simTime, t) {
    let v = this.bosses.get(b.id);
    if (!v) { v = makeBoss(b.boss.kind, this.outline); this.bosses.set(b.id, v); this.group.add(v.group); }
    v.group.position.set(x, y + Math.sin(t * 1.1) * 0.15, z);
    const yaw = Math.atan2(b.vx, b.vz);
    if (Number.isFinite(yaw) && (b.vx || b.vz)) {
      let d = yaw - v.group.rotation.y;
      d = Math.atan2(Math.sin(d), Math.cos(d));
      v.group.rotation.y += d * 0.05;
    }
    v.update(b, simTime, t);
  }

  clear() {
    for (const v of this.bosses.values()) this.group.remove(v.group);
    this.bosses.clear();
  }
}

/** The five bosses, each its own build; `update` shows its phase, shell, cloak and hits */
export function makeBoss(kind, outline = true) {
  const def = BOSSES[kind];
  const group = new Group();
  const body = new Group();
  group.add(body);
  const b = new Builder();
  const extra = new Builder();
  const R = def.r;
  let shell = null, cloakable = [];
  switch (kind) {
    case 'gasbag':
      b.lathe(balloonProfile(R * 0.95, 1.1, 20), { c: '#d98c5f' }, 20);
      // patches stitched on
      for (let i = 0; i < 14; i++) {
        const a = i * 2.4, yy = Math.sin(i * 1.7) * R * 0.6;
        const rr = Math.sqrt(Math.max(0.1, R * R * 0.9 - yy * yy));
        b.box(0.9, 0.75, 0.12, { p: [Math.cos(a) * rr, yy, Math.sin(a) * rr], r: [0, -a + Math.PI / 2, 0], c: ['#ffd166', '#7ed957', '#5fc7ff', '#ff6f91', '#b39ddb'][i % 5] });
      }
      b.box(1.6, 1.1, 1.6, { p: [0, -R * 1.25 - 0.8, 0], c: '#8a5a35' });
      for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2 + 0.78; b.cyl(0.04, 0.04, 1.4, { p: [Math.cos(a) * 0.7, -R * 1.1 - 0.2, Math.sin(a) * 0.7], c: '#5a3d26' }, 4); }
      break;
    case 'kraken':
      b.lathe(balloonProfile(R * 0.8, 1.45, 20), { c: '#3fb5a8' }, 20);
      for (const s of [-1, 1]) {
        b.sphere(0.45, { p: [s * 0.8, 0, R * 0.7], c: '#ffffff' }, 10, 8);
        b.sphere(0.24, { p: [s * 0.8, 0, R * 0.7 + 0.3], c: '#1c1d2b' }, 8, 6);
      }
      b.cone(R * 0.6, 1.4, { p: [0, R * 1.35, 0], c: '#2f9488' }, 10);
      break;
    case 'snowglobe':
      b.sphere(R * 0.55, { p: [0, -0.3, 0], c: '#ffffff' }, 14, 10);
      b.sphere(R * 0.3, { p: [0, R * 0.42 - 0.3, 0], c: '#ffffff' }, 12, 8);
      b.cone(0.12, 0.5, { p: [0, R * 0.42 - 0.3, R * 0.32], r: [Math.PI / 2, 0, 0], c: '#ff8a3d' }, 6);
      b.cyl(R * 0.9, R, 0.7, { p: [0, -R * 0.95, 0], c: '#6b4a2b' }, 16);
      shell = new Mesh(new Builder().sphere(R * 1.05, { c: '#ffffff' }, 20, 14).build(), balloonMaterial({ opacity: 0.35, shininess: 160 }));
      shell.renderOrder = 6;
      break;
    case 'cinder':
      b.lathe(balloonProfile(R * 0.9, 1.15, 20), { c: '#3a2a2a' }, 20);
      for (let i = 0; i < 9; i++) {
        const a = i * 0.7, yy = Math.sin(i * 1.3) * R * 0.7;
        const rr = Math.sqrt(Math.max(0.1, R * R * 0.81 - yy * yy));
        extra.box(0.12, 1.2, 0.12, { p: [Math.cos(a) * rr, yy, Math.sin(a) * rr], r: [0.4 * i, a, 0.3], c: '#ff7a2a' });
      }
      break;
    case 'monarch':
      b.lathe(balloonProfile(R * 0.9, 1.15, 22), { c: '#7d4fb3' }, 22);
      b.torus(R * 0.55, 0.15, { p: [0, R * 0.95, 0], r: [Math.PI / 2, 0, 0], c: '#ffd166' }, 6, 18);
      for (let i = 0; i < 7; i++) { const a = (i / 7) * Math.PI * 2; b.cone(0.22, 0.9, { p: [Math.cos(a) * R * 0.55, R * 1.3, Math.sin(a) * R * 0.55], c: '#ffd166' }, 5); }
      for (const s of [-1, 1]) b.box(0.1, R * 1.6, R * 1.2, { p: [s * R * 0.95, 0, -0.3], r: [0, s * 0.5, s * 0.25], c: '#b34fd1' });
      break;
  }
  const geo = b.build();
  const mat = balloonMaterial({ vertexColors: true });
  mat.transparent = true;
  const mesh = new Mesh(geo, mat);
  mesh.castShadow = true;
  body.add(mesh);
  if (outline) body.add(new Mesh(geo, outlineMaterial({ thickness: 0.06 })));
  cloakable.push(mesh);
  let embers = null;
  if (kind === 'cinder') { embers = new Mesh(extra.build(), glow('#ff8a2a')); body.add(embers); }
  if (shell) body.add(shell);
  const tentacleAnchor = kind === 'kraken';
  let flashAt = -9;
  return {
    group,
    update(bl, simTime, t) {
      const B = bl.boss;
      // a short pulse on a hit, at most one every 0.3 s: under a dozen towers it would otherwise glow white the whole fight
      if (bl.hit > flashAt + 0.3 && simTime - bl.hit < 0.1) flashAt = bl.hit;
      const k = Math.max(0, 1 - (simTime - flashAt) / 0.12) * 0.22;
      mat.emissive?.setRGB(k, k, k);
      const cloaked = B.cloakUntil > simTime;
      mat.opacity = cloaked ? 0.3 : 1;
      mat.depthWrite = !cloaked;
      body.rotation.z = Math.sin(t * 0.8) * 0.04;
      body.rotation.x = Math.cos(t * 0.7) * 0.03;
      const dash = B.dashUntil > simTime;
      body.scale.set(1, dash ? 0.92 : 1, dash ? 1.1 : 1);
      if (shell) {
        shell.visible = B.shell > 0;
        shell.material.opacity = 0.15 + 0.3 * (B.shell / Math.max(1, B.shellMax));
      }
      if (embers) embers.material.color.setHSL(0.07, 1, 0.5 + 0.12 * Math.sin(t * 6));
      if (tentacleAnchor) body.rotation.y = Math.sin(t * 0.5) * 0.1;
    }
  };
}
