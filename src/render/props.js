// The islands' props, built in code: the Lighthouse at the end of every path, the windmill, rocks, fences, boats, the castle and the
// rest. Each is { group, update?(dt, t) }.
import { Group, Mesh } from 'three';
import { Builder } from './kit.js';
import { toonVC, outlineMaterial, glow } from './materials.js';

function mesh(b, { shadow = true, outline = false } = {}) {
  const geo = b.build();
  const m = new Mesh(geo, toonVC('prop'));
  m.castShadow = shadow;
  m.receiveShadow = true;
  if (!outline) return m;
  const g = new Group();
  g.add(m, new Mesh(geo, outlineMaterial({ thickness: 0.04 })));
  return g;
}

export function lighthouse({ outline = true } = {}) {
  const group = new Group();
  const b = new Builder();
  b.cyl(1.7, 1.9, 0.6, { p: [0, 0.3, 0], c: ['#a59a8c', 0.15] }, 12);
  for (let i = 0; i < 5; i++) {
    const r0 = 1.35 - i * 0.16, h = 1.4;
    b.cyl(r0 - 0.16, r0, h, { p: [0, 0.6 + h * i + h / 2, 0], c: i % 2 ? '#e8473f' : '#fbf6ec' }, 14);
  }
  b.cyl(0.95, 0.95, 0.18, { p: [0, 7.7, 0], c: '#2b3550' }, 14);
  b.cyl(0.6, 0.6, 1.0, { p: [0, 8.3, 0], c: '#ffe9a6' }, 10);
  b.cone(0.8, 0.8, { p: [0, 9.2, 0], c: '#e8473f' }, 10);
  b.sphere(0.12, { p: [0, 9.7, 0], c: '#2b3550' }, 6, 4);
  b.box(0.5, 0.8, 0.1, { p: [0, 1.0, 1.36], c: '#5a3d26' });
  group.add(mesh(b, { outline }));
  const lamp = new Mesh(new Builder().sphere(0.5, { c: '#ffffff' }, 10, 8).build(), glow('#fff2b0'));
  lamp.position.y = 8.3;
  group.add(lamp);
  return {
    group, lamp,
    update(dt, t) { lamp.scale.setScalar(0.9 + Math.sin(t * 3) * 0.12); }
  };
}

export function windmill({ outline = true, rot = 0 } = {}) {
  const group = new Group();
  const b = new Builder();
  b.cyl(1.0, 1.5, 4.2, { p: [0, 2.1, 0], c: ['#f1e6d0', 0.1] }, 8);
  b.cone(1.35, 1.6, { p: [0, 5.0, 0], c: '#b5523a' }, 8);
  b.box(0.6, 1.0, 0.1, { p: [0, 0.5, 1.38], r: [0.12, 0, 0], c: '#5a3d26' });
  b.box(0.4, 0.4, 0.1, { p: [0, 2.8, 1.22], r: [0.12, 0, 0], c: '#7fb6e0' });
  group.add(mesh(b, { outline }));
  const sails = new Group();
  sails.position.set(0, 4.3, 1.35);
  const s = new Builder();
  s.cyl(0.18, 0.18, 0.3, { r: [Math.PI / 2, 0, 0], c: '#5a3d26' }, 8);
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2;
    s.box(0.12, 3.0, 0.06, { p: [Math.sin(a) * 1.5, Math.cos(a) * 1.5, 0.15], r: [0, 0, -a], c: '#7a5232' });
    s.box(0.7, 2.4, 0.03, { p: [Math.sin(a) * 1.65 + Math.cos(a) * 0.42, Math.cos(a) * 1.65 - Math.sin(a) * 0.42, 0.18], r: [0, 0, -a], c: '#fbf6ec' });
  }
  sails.add(mesh(s, { outline }));
  group.add(sails);
  group.rotation.y = rot;
  return { group, update(dt) { sails.rotation.z += dt * 0.6; } };
}

export function rock({ s = 1, seed = 1, color = '#a59a8c' } = {}) {
  const b = new Builder();
  b.dodeca(0.9, { p: [0, 0.4, 0], sc: [1.2, 0.8, 1], r: [seed, seed * 2, 0], c: [color, 0.2] });
  b.dodeca(0.55, { p: [0.7, 0.25, 0.3], r: [seed * 3, 0, seed], c: [color, 0.2] });
  const g = new Group();
  const m = mesh(b);
  m.scale.setScalar(s);
  g.add(m);
  return { group: g };
}

export function fence({ s = 6 } = {}) {
  const b = new Builder();
  const n = Math.max(2, Math.round(s / 1.5));
  for (let i = 0; i <= n; i++) b.box(0.15, 1.0, 0.15, { p: [-s / 2 + (i / n) * s, 0.5, 0], c: '#8a6a45' });
  b.box(s, 0.12, 0.08, { p: [0, 0.75, 0], c: '#9b7a52' }).box(s, 0.12, 0.08, { p: [0, 0.4, 0], c: '#9b7a52' });
  return { group: mesh(b) };
}

export function haybale() {
  const b = new Builder();
  b.cyl(0.7, 0.7, 1.1, { p: [0, 0.7, 0], r: [0, 0, Math.PI / 2], c: ['#e6c35a', 0.2] }, 12);
  return { group: mesh(b) };
}

export function boat() {
  const group = new Group();
  const b = new Builder();
  b.box(1.6, 0.6, 4.0, { p: [0, 0.1, 0], c: '#8a5a35' });
  b.box(1.3, 0.2, 3.6, { p: [0, 0.45, 0], c: '#c99a64' });
  b.cone(0.8, 1.2, { p: [0, 0.1, 2.4], r: [Math.PI / 2, 0, 0], sc: [1, 1, 0.37], c: '#8a5a35' }, 4);
  b.cyl(0.06, 0.06, 3.2, { p: [0, 1.9, 0], c: '#5a3d26' }, 6);
  b.box(0.05, 2.2, 1.6, { p: [0.05, 2.1, -0.2], c: '#fbf6ec' });
  group.add(mesh(b));
  const phase = Math.random() * 6;
  return { group, update(dt, t) { group.position.y = -1.05 + Math.sin(t * 1.3 + phase) * 0.08; group.rotation.z = Math.sin(t * 0.9 + phase) * 0.04; } };
}

export function crates() {
  const b = new Builder();
  b.box(0.8, 0.8, 0.8, { p: [0, 0.4, 0], c: ['#b08050', 0.15] }).box(0.7, 0.7, 0.7, { p: [0.7, 0.35, 0.2], r: [0, 0.4, 0], c: ['#a07040', 0.15] }).box(0.6, 0.6, 0.6, { p: [0.3, 1.1, 0.1], r: [0, 0.2, 0], c: ['#b08050', 0.15] });
  return { group: mesh(b) };
}

export function lamp() {
  const group = new Group();
  const b = new Builder();
  b.cyl(0.07, 0.1, 2.4, { p: [0, 1.2, 0], c: '#2b3550' }, 6).box(0.5, 0.08, 0.5, { p: [0, 2.45, 0], c: '#2b3550' });
  group.add(mesh(b));
  const light = new Mesh(new Builder().box(0.32, 0.4, 0.32, { c: '#ffffff' }).build(), glow('#ffd36b'));
  light.position.y = 2.2;
  group.add(light);
  return { group };
}

export function hut({ outline = true } = {}) {
  const b = new Builder();
  b.box(3, 2, 2.6, { p: [0, 1, 0], c: ['#e9dcc1', 0.1] });
  b.cone(2.4, 1.6, { p: [0, 2.8, 0], r: [0, Math.PI / 4, 0], sc: [1.05, 1, 0.9], c: '#4f7fb5' }, 4);
  b.box(0.7, 1.2, 0.1, { p: [0, 0.6, 1.31], c: '#5a3d26' }).box(0.5, 0.5, 0.1, { p: [-0.9, 1.2, 1.31], c: '#7fb6e0' });
  return { group: mesh(b, { outline }) };
}

export function tunnel({ outline = true } = {}) {
  const b = new Builder();
  const r = 2.3;
  for (let i = 0; i <= 8; i++) {
    const a = Math.PI * (i / 8);
    b.box(0.9, 0.7, 1.2, { p: [Math.cos(a) * r, Math.sin(a) * r * 1.1, 0], r: [0, 0, a + Math.PI / 2], c: ['#9aa3b0', 0.2] });
  }
  b.box(5.6, 0.6, 1.3, { p: [0, 3.0, 0.05], c: '#7b8594' });
  return { group: mesh(b, { outline }) };
}

export function snowman() {
  const b = new Builder();
  b.sphere(0.6, { p: [0, 0.55, 0], c: '#ffffff' }).sphere(0.42, { p: [0, 1.35, 0], c: '#ffffff' }).sphere(0.3, { p: [0, 1.95, 0], c: '#ffffff' });
  b.cone(0.06, 0.3, { p: [0, 1.95, 0.35], r: [Math.PI / 2, 0, 0], c: '#ff8a3d' }, 6);
  b.cyl(0.22, 0.22, 0.3, { p: [0, 2.3, 0], c: '#2b3550' }, 8).cyl(0.32, 0.32, 0.05, { p: [0, 2.16, 0], c: '#2b3550' }, 8);
  return { group: mesh(b) };
}

export function bones() {
  const b = new Builder();
  b.torus(0.9, 0.09, { p: [0, 0.2, 0], r: [Math.PI / 2, 0, 0], sc: [1, 1.6, 1], c: '#efe4cf' }, 5, 10);
  for (let i = 0; i < 5; i++) b.torus(0.5, 0.06, { p: [0, 0.45, -1 + i * 0.5], r: [0, 0, 0], sc: [1, 0.7, 1], c: '#efe4cf' }, 4, 8);
  return { group: mesh(b) };
}

export function castle({ outline = true } = {}) {
  const group = new Group();
  const b = new Builder();
  const stone = ['#cfc7d6', 0.12];
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + Math.PI / 4, r = 4.0;
    const x = Math.cos(a) * r, z = Math.sin(a) * r;
    b.cyl(1.1, 1.2, 4.4, { p: [x, 2.2, z], c: stone }, 10);
    b.cone(1.4, 2.0, { p: [x, 5.4, z], c: '#7d4fb3' }, 10);
  }
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2;
    b.box(5.5, 2.6, 0.9, { p: [Math.cos(a) * 2.9, 1.3, Math.sin(a) * 2.9], r: [0, -a + Math.PI / 2, 0], c: stone });
  }
  b.cyl(1.8, 2.1, 6.5, { p: [0, 3.25, 0], c: stone }, 12);
  b.cone(2.4, 3.0, { p: [0, 8.0, 0], c: '#7d4fb3' }, 12);
  b.box(1.2, 1.8, 0.2, { p: [0, 0.9, 3.4], c: '#5a3d26' });
  group.add(mesh(b, { outline }));
  const flag = new Mesh(new Builder().box(1.2, 0.7, 0.04, { p: [0.6, 0, 0], c: '#ffd166' }).build(), toonVC('prop'));
  flag.position.set(0, 9.9, 0);
  const pole = new Mesh(new Builder().cyl(0.04, 0.04, 1.6, { p: [0, 9.6, 0], c: '#2b3550' }, 6).build(), toonVC('prop'));
  group.add(flag, pole);
  return { group, update(dt, t) { flag.rotation.y = Math.sin(t * 2) * 0.3; } };
}

export function banner() {
  const group = new Group();
  const b = new Builder();
  b.cyl(0.07, 0.07, 3.2, { p: [0, 1.6, 0], c: '#5a3d26' }, 6);
  group.add(mesh(b));
  const cloth = new Mesh(new Builder().box(0.9, 1.4, 0.04, { p: [0.45, 0, 0], c: '#b34fd1' }).build(), toonVC('prop'));
  cloth.position.y = 2.6;
  group.add(cloth);
  const phase = Math.random() * 6;
  return { group, update(dt, t) { cloth.rotation.y = Math.sin(t * 1.7 + phase) * 0.35; } };
}

/** The home island's pedestal for the chosen hero */
export function pedestal() {
  const b = new Builder();
  b.cyl(1.1, 1.3, 0.5, { p: [0, 0.25, 0], c: ['#d8cfc0', 0.1] }, 14).cyl(0.95, 1.0, 0.12, { p: [0, 0.56, 0], c: '#ffd166' }, 14);
  return { group: mesh(b) };
}

export const PROPS = { lighthouse, windmill, rock, fence, haybale, boat, crates, lamp, hut, tunnel, snowman, bones, castle, banner, pedestal };

/** Builds a map's prop from its entry ({ kind, x, z, rot, s }), standing on the ground at height y */
export function makeProp(p, y, { outline = true, color } = {}) {
  const make = PROPS[p.kind];
  if (!make) return null;
  const prop = make({ outline, s: p.s, rot: 0, seed: (p.x * 13 + p.z * 7) % 5, color });
  prop.group.position.set(p.x, y, p.z);
  prop.group.rotation.y = p.rot ?? 0;
  return prop;
}
