// The towers in 3D (ai/plan_0.md, "Towers"): each kind built in code, a base that stays put and a head that turns to aim (or spins),
// growing with its level: bands at levels 2 and 3, and at 4 and 5 the branch's own parts in its colour. Geometry is cached per kind,
// level and branch, so ten Quill Turrets share one.
import { Group, Mesh } from 'three';
import { Builder } from './kit.js';
import { toonVC, outlineMaterial, glow } from './materials.js';
import { TOWERS } from '../content/towers.js';

const WOOD = '#8a6a45', DARK = '#5a3d26', METAL = '#8f99a8', STEEL = '#6c7684', GOLD = '#ffd166';
const BRANCH = { a: '#ff8a3d', b: '#4fa3ff' };

function plinth(b, r, color, level, branch) {
  b.cyl(r, r * 1.12, 0.32, { p: [0, 0.16, 0], c: [color, 0.15] }, 10);
  if (level >= 2) b.torus(r * 1.0, 0.06, { p: [0, 0.34, 0], r: [Math.PI / 2, 0, 0], c: level >= 3 ? GOLD : '#e7e0d0' }, 5, 16);
  if (level >= 3) b.torus(r * 0.86, 0.05, { p: [0, 0.42, 0], r: [Math.PI / 2, 0, 0], c: GOLD }, 5, 16);
  if (branch) {
    for (let i = 0; i < (level >= 5 ? 4 : 2); i++) {
      const a = (i / (level >= 5 ? 4 : 2)) * Math.PI * 2 + 0.6;
      b.octa(0.13, { p: [Math.cos(a) * r * 1.05, 0.22, Math.sin(a) * r * 1.05], c: BRANCH[branch] });
    }
  }
}

/** Each builder returns { base: Builder, head: Builder, headY, spin? } for a level (1–5) and branch */
const BUILD = {
  quill(level, branch) {
    const base = new Builder(), head = new Builder();
    plinth(base, 0.75, '#b08a5a', level, branch);
    base.cyl(0.42, 0.55, 0.7, { p: [0, 0.65, 0], c: [WOOD, 0.2] }, 9);
    head.sphere(0.42, { p: [0, 0.12, 0], sc: [1, 0.8, 1.1], c: '#c98a4b' }, 10, 7);
    const barrel = (x, len, r = 0.09, c = '#f0e2c0') => {
      head.cyl(r, r * 1.2, len, { p: [x, 0.16, 0.25 + len / 2], r: [Math.PI / 2, 0, 0], c: STEEL }, 7);
      head.cone(r * 0.8, 0.25, { p: [x, 0.16, 0.3 + len], r: [Math.PI / 2, 0, 0], c }, 6);
    };
    if (branch === 'a') {
      for (let i = 0; i < (level >= 5 ? 6 : 4); i++) {
        const a = (i / (level >= 5 ? 6 : 4)) * Math.PI * 2;
        head.cyl(0.06, 0.06, 0.8, { p: [Math.cos(a) * 0.14, 0.16 + Math.sin(a) * 0.14, 0.7], r: [Math.PI / 2, 0, 0], c: STEEL }, 6);
      }
      head.cyl(0.24, 0.24, 0.16, { p: [0, 0.16, 0.42], r: [Math.PI / 2, 0, 0], c: BRANCH.a }, 10);
      if (level >= 5) head.box(0.5, 0.3, 0.4, { p: [0, -0.1, -0.35], c: '#e9a13b' });
    } else if (branch === 'b') {
      barrel(0, level >= 5 ? 1.5 : 1.2, 0.1);
      head.cyl(0.07, 0.07, 0.5, { p: [0, 0.42, 0.2], r: [Math.PI / 2, 0, 0], c: BRANCH.b }, 6); // a scope
      head.sphere(0.09, { p: [0, 0.42, 0.47], c: '#bfe6ff' }, 6, 4);
    } else if (level >= 3) { barrel(-0.13, 0.55); barrel(0.13, 0.55); } else barrel(0, 0.55 + level * 0.08);
    if (level >= 2 && !branch) for (const s of [-1, 1]) head.cone(0.05, 0.2, { p: [s * 0.36, 0.3, 0.05], r: [0, 0, s * -0.7], c: '#f0e2c0' }, 5);
    return { base, head, headY: 1.1 };
  },
  pinwheel(level, branch) {
    const base = new Builder(), head = new Builder();
    plinth(base, 0.7, '#d5a4c0', level, branch);
    base.cyl(0.1, 0.14, 1.3, { p: [0, 0.95, 0], c: WOOD }, 7);
    const n = branch === 'b' ? (level >= 5 ? 12 : 10) : level >= 2 ? 8 : 6;
    const cols = ['#ff7aa8', '#ffd166', '#5fc7ff', '#7ed957'];
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2;
      if (branch === 'a') {
        head.box(0.16, 0.06, 1.0 + (level - 4) * 0.25, { p: [Math.sin(a) * 0.55, 0, Math.cos(a) * 0.55], r: [0, a, 0.25], c: level >= 5 ? '#d9e2ee' : METAL });
      } else {
        head.cone(0.26, 0.75, { p: [Math.sin(a) * 0.42, 0, Math.cos(a) * 0.42], r: [Math.PI / 2, a, 0], sc: [1, 1, 0.25], c: branch === 'b' ? ['#ff9ec4', 0.2] : cols[i % 4] }, 3);
      }
    }
    head.sphere(0.16, { c: branch === 'b' ? '#ffd166' : '#2b3550' }, 8, 6);
    if (branch === 'b') head.sphere(0.3, { p: [0, 0.02, 0], sc: [1, 0.35, 1], c: '#ffe08a' }, 10, 6);
    return { base, head, headY: 1.55, spin: branch === 'a' ? 9 : 2.5 };
  },
  catapult(level, branch) {
    const base = new Builder(), head = new Builder();
    plinth(base, 0.85, '#a59a8c', level, branch);
    head.box(1.0, 0.18, 1.3, { p: [0, 0.0, 0], c: [WOOD, 0.2] });
    for (const s of [-1, 1]) {
      head.box(0.12, 0.8, 0.12, { p: [s * 0.36, 0.45, -0.1], c: DARK });
      head.cyl(0.2, 0.2, 0.08, { p: [s * 0.52, -0.08, 0.45], r: [0, 0, Math.PI / 2], c: DARK }, 8);
      head.cyl(0.2, 0.2, 0.08, { p: [s * 0.52, -0.08, -0.45], r: [0, 0, Math.PI / 2], c: DARK }, 8);
    }
    head.box(0.85, 0.1, 0.1, { p: [0, 0.82, -0.1], c: DARK });
    // the arm, cocked back; its bucket
    head.box(0.12, 0.12, 1.25, { p: [0, 0.55, -0.35], r: [-0.6, 0, 0], c: '#9b7a52' });
    const ball = branch === 'a' ? (level >= 5 ? 0.36 : 0.3) : 0.22;
    head.sphere(0.24, { p: [0, 0.95, -0.85], sc: [1, 0.5, 1], c: DARK }, 8, 5);
    head.dodeca(ball, { p: [0, 1.12, -0.85], c: branch === 'b' && level >= 5 ? '#ff7a3d' : ['#9b8f80', 0.2] });
    if (branch === 'b') for (let i = 0; i < 3; i++) head.dodeca(0.1, { p: [(i - 1) * 0.18, 1.3, -0.8], c: level >= 5 ? '#ffb02e' : '#7d7366' });
    if (level >= 3) head.box(0.9, 0.08, 0.3, { p: [0, 0.12, 0.6], c: GOLD });
    return { base, head, headY: 0.5 };
  },
  frost(level, branch) {
    const base = new Builder(), head = new Builder();
    plinth(base, 0.72, '#cfe9f5', level, branch);
    base.cyl(0.34, 0.46, 0.8, { p: [0, 0.7, 0], c: ['#e8f6ff', 0.1] }, 8);
    for (let i = 0; i < 4 + level; i++) {
      const a = (i / (4 + level)) * Math.PI * 2;
      base.octa(0.16, { p: [Math.cos(a) * 0.5, 0.45, Math.sin(a) * 0.5], sc: [0.6, 1.4, 0.6], c: '#9fe3ff' });
    }
    const wide = branch === 'a' && level >= 5 ? 0.62 : 0.42 + level * 0.03;
    head.cyl(wide, 0.18, 0.6, { p: [0, 0.1, 0.35], r: [Math.PI / 2, 0, 0], c: branch === 'b' ? '#b9a6ff' : '#7fd6ff' }, 10);
    head.sphere(0.3, { p: [0, 0.1, -0.05], c: '#e8f6ff' }, 10, 7);
    if (branch === 'a') for (let i = 0; i < (level >= 5 ? 6 : 3); i++) head.octa(0.12, { p: [Math.cos(i * 2.1) * 0.3, 0.4 + (i % 2) * 0.1, Math.sin(i * 2.1) * 0.3], c: '#ffffff' });
    if (branch === 'b') head.octa(0.18, { p: [0, 0.5, 0], sc: [0.7, 1.4, 0.7], c: BRANCH.b });
    return { base, head, headY: 1.25 };
  },
  hive(level, branch) {
    const base = new Builder(), head = new Builder();
    plinth(base, 0.72, '#c2a06a', level, branch);
    base.cyl(0.08, 0.1, 0.8, { p: [0, 0.7, 0], c: WOOD }, 6);
    base.box(1.0, 0.08, 1.0, { p: [0, 1.08, 0], c: WOOD });
    const tiers = 3 + Math.min(2, level - 1);
    for (let i = 0; i < tiers; i++) {
      const r = 0.5 - Math.abs(i - tiers / 2 + 0.5) * 0.08;
      head.cyl(r, r, 0.22, { p: [0, 0.12 + i * 0.2, 0], c: i % 2 ? '#ffb02e' : '#ffc43d' }, 12);
    }
    head.sphere(0.12, { p: [0, 0.1 + tiers * 0.08, 0.45], c: '#5a3a10' }, 8, 6);
    head.cone(0.2, 0.2, { p: [0, 0.2 + tiers * 0.2, 0], c: '#ffc43d' }, 10);
    if (branch === 'b') head.octa(0.16, { p: [0, 0.42 + tiers * 0.2, 0], c: level >= 5 ? '#ff6fb5' : '#ffd6f0' });
    if (branch === 'a') for (let i = 0; i < (level >= 5 ? 5 : 3); i++) head.sphere(0.08, { p: [Math.cos(i * 1.3) * 0.6, 0.3 + i * 0.15, Math.sin(i * 1.3) * 0.6], c: '#2b2b2b' }, 6, 4);
    return { base, head, headY: 1.12 };
  },
  mill(level, branch) {
    const base = new Builder(), head = new Builder();
    plinth(base, 1.0, '#d9c49a', level, branch);
    base.cyl(0.55, 0.85, 1.9 + level * 0.12, { p: [0, 1.25 + level * 0.06, 0], c: [branch === 'b' ? '#dde9ff' : '#f1e6d0', 0.08] }, 8);
    base.cone(0.8, 0.8, { p: [0, 2.6 + level * 0.12, 0], c: branch === 'a' ? GOLD : branch === 'b' ? '#4f8fc0' : '#b5523a' }, 8);
    base.box(0.35, 0.6, 0.1, { p: [0, 0.6, 0.78], r: [0.2, 0, 0], c: DARK });
    if (level >= 2) base.cyl(0.3, 0.3, 0.4, { p: [0.95, 0.5, 0], c: ['#c9a06a', 0.2] }, 8); // a sack of grain
    if (level >= 3) base.box(0.5, 0.45, 0.5, { p: [-0.95, 0.45, 0.1], c: ['#b08050', 0.15] });
    const n = 4;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2;
      head.box(0.08, 1.7, 0.05, { p: [Math.sin(a) * 0.85, Math.cos(a) * 0.85, 0], r: [0, 0, -a], c: WOOD });
      head.box(0.42, 1.3, 0.03, { p: [Math.sin(a) * 0.95 + Math.cos(a) * 0.24, Math.cos(a) * 0.95 - Math.sin(a) * 0.24, 0.02], r: [0, 0, -a], c: branch === 'a' && level >= 5 ? '#ffe08a' : '#fbf6ec' });
    }
    head.cyl(0.12, 0.12, 0.2, { r: [Math.PI / 2, 0, 0], c: DARK }, 8);
    return { base, head, headY: 2.2 + level * 0.1, headZ: 0.82, sails: true };
  },
  tesla(level, branch) {
    const base = new Builder(), head = new Builder();
    plinth(base, 0.72, '#9aa7b8', level, branch);
    const h = 1.5 + level * 0.12;
    base.cyl(0.12, 0.2, h, { p: [0, 0.3 + h / 2, 0], c: STEEL }, 8);
    const coils = 2 + Math.min(3, level);
    for (let i = 0; i < coils; i++) base.torus(0.26 - i * 0.02, 0.06, { p: [0, 0.6 + i * (h - 0.4) / coils, 0], r: [Math.PI / 2, 0, 0], c: i % 2 ? '#c27a3a' : '#e09a4a' }, 5, 12);
    head.sphere(branch === 'b' ? 0.36 + (level - 4) * 0.08 : 0.28, { c: '#bfe6ff' }, 12, 8);
    if (branch === 'a') for (let i = 0; i < (level >= 5 ? 6 : 4); i++) { const a = (i / (level >= 5 ? 6 : 4)) * Math.PI * 2; head.cone(0.06, 0.4, { p: [Math.cos(a) * 0.32, 0.15, Math.sin(a) * 0.32], r: [Math.sin(a) * 0.8, 0, -Math.cos(a) * 0.8], c: GOLD }, 5); }
    if (branch === 'b') head.torus(0.5, 0.05, { r: [Math.PI / 2, 0, 0], c: BRANCH.b }, 5, 16);
    return { base, head, headY: 0.35 + h + 0.15, glow: '#9ad0ff' };
  },
  harpoon(level, branch) {
    const base = new Builder(), head = new Builder();
    plinth(base, 0.9, '#9c8670', level, branch);
    base.cyl(0.3, 0.45, 0.6, { p: [0, 0.6, 0], c: [WOOD, 0.2] }, 8);
    head.box(0.36, 0.3, 1.6, { p: [0, 0.05, 0.2], c: [WOOD, 0.15] });
    const bow = branch === 'b' ? 1.9 : 1.6;
    head.box(bow, 0.12, 0.14, { p: [0, 0.12, 0.75], r: [0, 0, 0], c: DARK });
    for (const s of [-1, 1]) head.box(0.1, 0.1, 0.5, { p: [s * bow / 2, 0.12, 0.55], r: [0, s * 0.5, 0], c: DARK });
    head.cyl(0.05, 0.05, 1.6, { p: [0, 0.3, 0.4], r: [Math.PI / 2, 0, 0], c: '#c9d3e0' }, 6);
    head.cone(0.12, 0.32, { p: [0, 0.3, 1.3], r: [Math.PI / 2, 0, 0], c: '#c9d3e0' }, 6);
    if (branch === 'a') head.torus(0.22, 0.07, { p: [0, 0.0, -0.5], r: [0, Math.PI / 2, 0], c: level >= 5 ? GOLD : '#c9a06a' }, 5, 12);
    if (branch === 'b' && level >= 5) head.cyl(0.05, 0.05, 1.6, { p: [0.18, 0.3, 0.4], r: [Math.PI / 2, 0, 0], c: '#c9d3e0' }, 6).cyl(0.05, 0.05, 1.6, { p: [-0.18, 0.3, 0.4], r: [Math.PI / 2, 0, 0], c: '#c9d3e0' }, 6);
    return { base, head, headY: 1.0 };
  },
  sun(level, branch) {
    const base = new Builder(), head = new Builder();
    plinth(base, 0.8, '#e8c170', level, branch);
    base.cyl(0.14, 0.2, 1.0, { p: [0, 0.8, 0], c: '#c0861a' }, 8);
    const r = 0.6 + level * 0.06;
    head.cyl(r, r * 0.6, 0.18, { p: [0, 0, 0.1], r: [Math.PI / 2 - 0.25, 0, 0], c: branch === 'b' ? '#ff9a5a' : '#ffe08a' }, 14);
    head.torus(r, 0.06, { p: [0, 0, 0.12], r: [-0.25, 0, 0], c: '#c0861a' }, 5, 18);
    head.sphere(0.1, { p: [0, 0.18, 0.75], c: branch === 'a' ? '#ffffff' : '#ffd166' }, 8, 6);
    head.cyl(0.03, 0.03, 0.7, { p: [0, 0.12, 0.45], r: [Math.PI / 2 - 0.25, 0, 0], c: '#c0861a' }, 5);
    if (branch === 'a') head.cyl(0.22, 0.22, 0.06, { p: [0, 0.18, 0.75], r: [Math.PI / 2, 0, 0], c: '#bfe6ff' }, 12);
    return { base, head, headY: 1.45 };
  },
  lantern(level, branch) {
    const base = new Builder(), head = new Builder();
    plinth(base, 0.65, '#a8a0b8', level, branch);
    const h = 1.6 + level * 0.15 + (branch === 'b' ? 0.6 : 0);
    base.cyl(0.08, 0.12, h, { p: [0, 0.3 + h / 2, 0], c: '#2b3550' }, 6);
    base.box(0.6, 0.06, 0.08, { p: [0.2, 0.3 + h, 0], c: '#2b3550' });
    head.box(0.42, 0.55, 0.42, { p: [0, 0, 0], c: '#2b3550' });
    head.cone(0.36, 0.3, { p: [0, 0.42, 0], r: [0, Math.PI / 4, 0], c: branch === 'a' ? GOLD : '#2b3550' }, 4);
    return { base, head, headY: 0.3 + h - 0.15, headX: 0.42, glow: branch === 'b' ? '#bfe6ff' : '#ffe08a', still: true };
  }
};

const geoCache = new Map();

function geometries(kind, level, branch) {
  const key = `${kind}:${level}:${branch ?? ''}`;
  let g = geoCache.get(key);
  if (!g) {
    const spec = BUILD[kind](level, branch);
    g = { base: spec.base.build(), head: spec.head.build(), spec };
    geoCache.set(key, g);
  }
  return g;
}

/** The hero's figure is built by render/heroes.js; this makes a tower's: { group, head, update(dt, t, tower, alpha) } */
export function makeTower(kind, level, branch, { outline = true } = {}) {
  const { base, head, spec } = geometries(kind, level, branch);
  const group = new Group();
  const mat = toonVC('tower');
  const add = (geo, parent, thick) => {
    const m = new Mesh(geo, mat);
    m.castShadow = true;
    m.receiveShadow = true;
    parent.add(m);
    if (outline) parent.add(new Mesh(geo, outlineMaterial({ thickness: thick })));
  };
  add(base, group, 0.03);
  const headGroup = new Group();
  headGroup.position.set(spec.headX ?? 0, spec.headY, 0);
  group.add(headGroup);
  const pivot = new Group();
  if (spec.headZ) pivot.position.z = spec.headZ;
  headGroup.add(pivot);
  add(head, pivot, 0.025);
  let light = null;
  if (spec.glow) {
    light = new Mesh(new Builder().sphere(kind === 'lantern' ? 0.2 : 0.18, { c: '#ffffff' }, 10, 8).build(), glow(spec.glow));
    if (kind === 'tesla') light.position.y = 0;
    pivot.add(light);
  }
  let aim = 0, recoil = 0, lastFired = -1;
  return {
    group, kind, level, branch, headGroup, pivot,
    update(dt, t, tw, simTime) {
      const disabled = tw.disabledUntil > simTime;
      if (spec.sails) { pivot.rotation.z += dt * (disabled ? 0 : 1.2 + level * 0.25); return; }
      if (spec.spin) {
        // a pinwheel turns all the time, faster for a moment when it fires
        const burst = tw.fired >= 0 && simTime - tw.fired < 0.25 ? 3 : 1;
        if (!disabled) headGroup.rotation.y += dt * spec.spin * burst;
        return;
      }
      if (spec.still) { if (light) light.scale.setScalar(0.9 + Math.sin(t * 3 + tw.id) * 0.1); return; }
      // ease toward the aim, the short way round
      let d = tw.aim - aim;
      d = Math.atan2(Math.sin(d), Math.cos(d));
      aim += d * Math.min(1, dt * 14);
      headGroup.rotation.y = aim;
      if (tw.fired !== lastFired) { lastFired = tw.fired; recoil = 1; }
      recoil = Math.max(0, recoil - dt * 6);
      if (kind === 'catapult') pivot.rotation.x = recoil > 0 ? -Math.sin(recoil * Math.PI) * 0.5 : 0;
      else pivot.position.z = (spec.headZ ?? 0) - recoil * 0.12;
      if (light) light.scale.setScalar(kind === 'tesla' ? 0.9 + recoil * 0.8 + Math.sin(t * 20) * 0.05 : 1);
    }
  };
}

export const towerColor = (kind) => TOWERS[kind].color;
