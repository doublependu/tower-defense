// The five heroes, built in code as rigid parts (body, head, arms, a held thing) so they can bob, look round and swing without a
// skeleton (ai/plan_0.md, "Heroes"). Used on the home island, in the Hero Hall and in battle.
import { Group, Mesh } from 'three';
import { Builder } from './kit.js';
import { toonVC, outlineMaterial } from './materials.js';

const EYE = '#1c1d2b', WHITE = '#ffffff';

function eyes(b, y, z, x = 0.11, r = 0.055) {
  b.sphere(r * 1.5, { p: [-x, y, z], c: WHITE }, 8, 6).sphere(r * 1.5, { p: [x, y, z], c: WHITE }, 8, 6);
  b.sphere(r, { p: [-x, y, z + r * 0.9], c: EYE }, 8, 6).sphere(r, { p: [x, y, z + r * 0.9], c: EYE }, 8, 6);
}

const BUILD = {
  nettle(p) {
    const body = new Builder();
    body.sphere(0.42, { p: [0, 0.62, 0], sc: [1, 1.05, 0.95], c: '#e3c29b' });
    // quills: a cloak of spikes on the back
    for (let i = 0; i < 26; i++) {
      const a = (i / 26) * Math.PI * 2, row = i % 3;
      body.cone(0.09, 0.42, { p: [Math.sin(a) * 0.3, 0.75 + row * 0.12 - 0.1, -Math.abs(Math.cos(a)) * 0.28 - 0.08], r: [-1.1 + row * 0.25, a * 0.25, Math.sin(a) * 0.6], c: ['#7a5232', 0.25] }, 5);
    }
    body.cyl(0.12, 0.14, 0.2, { p: [-0.16, 0.12, 0.02], c: '#5a3d26' }).cyl(0.12, 0.14, 0.2, { p: [0.16, 0.12, 0.02], c: '#5a3d26' });
    body.torus(0.38, 0.05, { p: [0, 0.55, 0], r: [Math.PI / 2, 0, 0], c: '#3f7d4a' });
    const head = new Builder();
    head.sphere(0.3, { p: [0, 0, 0], c: '#e8cba6' });
    head.cone(0.12, 0.26, { p: [0, -0.04, 0.32], r: [Math.PI / 2, 0, 0], c: '#e8cba6' }, 8);
    head.sphere(0.05, { p: [0, -0.04, 0.46], c: EYE }, 6, 4);
    eyes(head, 0.06, 0.24, 0.12, 0.045);
    head.cone(0.3, 0.24, { p: [0, 0.27, -0.02], c: '#3f7d4a' }, 10); // a ranger's cap
    for (let i = 0; i < 9; i++) head.cone(0.07, 0.3, { p: [(i - 4) * 0.06, 0.12, -0.24], r: [-1.2, 0, (i - 4) * 0.15], c: ['#7a5232', 0.2] }, 5);
    const arm = () => new Builder().cyl(0.06, 0.07, 0.36, { p: [0, -0.18, 0], c: '#e3c29b' }).sphere(0.08, { p: [0, -0.38, 0], c: '#e3c29b' }, 8, 6);
    const tool = new Builder().cone(0.05, 0.5, { p: [0, -0.2, 0.1], r: [Math.PI / 2, 0, 0], c: '#f0e2c0' }, 6);
    return { body, head, headY: 1.15, arm, armY: 0.82, armX: 0.42, tool };
  },
  gale(p) {
    const body = new Builder();
    body.cyl(0.36, 0.42, 0.75, { p: [0, 0.55, 0], c: '#2f5d8a' });
    body.cyl(0.43, 0.43, 0.08, { p: [0, 0.25, 0], c: '#d9b24b' });
    for (let i = 0; i < 4; i++) body.sphere(0.04, { p: [0.0, 0.42 + i * 0.12, 0.38], c: '#d9b24b' }, 6, 4);
    body.cyl(0.13, 0.15, 0.24, { p: [-0.17, 0.1, 0], c: '#3b2a22' }).cyl(0.13, 0.15, 0.24, { p: [0.17, 0.1, 0], c: '#3b2a22' });
    const head = new Builder();
    head.sphere(0.27, { c: '#e9bf99' });
    head.sphere(0.2, { p: [0, -0.15, 0.13], sc: [1.2, 0.9, 0.9], c: '#f4f4f4' }); // beard
    head.sphere(0.07, { p: [0, 0.0, 0.27], c: '#d99a7c' }, 8, 6);
    eyes(head, 0.07, 0.22, 0.1, 0.04);
    head.cyl(0.34, 0.34, 0.06, { p: [0, 0.2, 0], c: '#203a57' }).cyl(0.22, 0.25, 0.2, { p: [0, 0.32, 0], c: '#203a57' });
    head.box(0.5, 0.05, 0.1, { p: [0, 0.22, 0.27], c: '#203a57' });
    const arm = () => new Builder().cyl(0.08, 0.09, 0.4, { p: [0, -0.2, 0], c: '#2f5d8a' }).sphere(0.08, { p: [0, -0.42, 0], c: '#e9bf99' }, 8, 6);
    const tool = new Builder().cyl(0.12, 0.17, 0.6, { p: [0, -0.35, 0.22], r: [Math.PI / 2.4, 0, 0], c: '#8a8f99' }, 10).torus(0.15, 0.04, { p: [0, -0.45, 0.48], r: [Math.PI / 2.4, 0, 0], c: '#d9b24b' });
    return { body, head, headY: 1.17, arm, armY: 0.86, armX: 0.44, tool };
  },
  ember(p) {
    const body = new Builder();
    body.cone(0.44, 0.95, { p: [0, 0.5, 0], c: '#c2412b' }, 12);
    body.torus(0.28, 0.05, { p: [0, 0.66, 0], r: [Math.PI / 2, 0, 0], c: '#ffb648' });
    const head = new Builder();
    head.sphere(0.26, { c: '#f2c7a5' });
    eyes(head, 0.03, 0.22, 0.1, 0.04);
    head.sphere(0.3, { p: [0, 0.1, -0.06], sc: [1.05, 0.85, 1.05], c: '#ff7a1f' }); // hair
    for (let i = 0; i < 5; i++) head.cone(0.09, 0.32, { p: [(i - 2) * 0.11, 0.3, -0.05], r: [0, 0, (i - 2) * -0.25], c: ['#ffb000', 0.2] }, 6);
    const arm = () => new Builder().cyl(0.06, 0.08, 0.38, { p: [0, -0.19, 0], c: '#c2412b' }).sphere(0.07, { p: [0, -0.4, 0], c: '#f2c7a5' }, 8, 6);
    const tool = new Builder().cyl(0.03, 0.03, 0.9, { p: [0, -0.3, 0.1], c: '#6b4a2b' }, 6).sphere(0.12, { p: [0, 0.15, 0.1], c: '#ffcf3d' }, 10, 8);
    return { body, head, headY: 1.08, arm, armY: 0.82, armX: 0.36, tool, glow: true };
  },
  bolt(p) {
    const body = new Builder();
    body.box(0.7, 0.62, 0.5, { p: [0, 0.6, 0], c: '#9aa7b8' });
    body.box(0.3, 0.2, 0.05, { p: [0, 0.65, 0.26], c: '#4dd2ff' });
    body.cyl(0.12, 0.12, 0.3, { p: [-0.2, 0.15, 0], c: '#6c7684' }).cyl(0.12, 0.12, 0.3, { p: [0.2, 0.15, 0], c: '#6c7684' });
    for (const x of [-0.2, 0.2]) body.sphere(0.06, { p: [x, 0.78, 0.26], c: '#f2c94c' }, 6, 4);
    const head = new Builder();
    head.box(0.46, 0.36, 0.4, { c: '#b7c2d0' });
    head.box(0.34, 0.12, 0.05, { p: [0, 0.03, 0.21], c: '#1d2a3a' });
    head.box(0.08, 0.06, 0.03, { p: [-0.09, 0.03, 0.235], c: '#7ff3ff' }).box(0.08, 0.06, 0.03, { p: [0.09, 0.03, 0.235], c: '#7ff3ff' });
    head.cyl(0.02, 0.02, 0.3, { p: [0, 0.32, 0], c: '#6c7684' }, 6).sphere(0.06, { p: [0, 0.48, 0], c: '#ff5a5a' }, 8, 6);
    const arm = () => new Builder().cyl(0.07, 0.07, 0.4, { p: [0, -0.2, 0], c: '#6c7684' }).box(0.16, 0.14, 0.16, { p: [0, -0.42, 0], c: '#9aa7b8' });
    const tool = new Builder().torus(0.12, 0.04, { p: [0, -0.52, 0.06], r: [0, 0, 0], c: '#e24b4b' }, 6, 12);
    return { body, head, headY: 1.13, arm, armY: 0.85, armX: 0.44, tool };
  },
  mira(p) {
    const body = new Builder();
    body.sphere(0.4, { p: [0, 0.6, 0], sc: [1, 1.15, 0.95], c: '#8c6bd6' });
    body.sphere(0.27, { p: [0, 0.55, 0.15], sc: [1, 1.2, 0.8], c: '#e8dcff' });
    body.cone(0.1, 0.15, { p: [-0.13, 0.08, 0.08], r: [Math.PI, 0, 0], c: '#f2b33d' }, 6).cone(0.1, 0.15, { p: [0.13, 0.08, 0.08], r: [Math.PI, 0, 0], c: '#f2b33d' }, 6);
    const head = new Builder();
    head.sphere(0.3, { sc: [1.1, 0.95, 1], c: '#7a59c4' });
    head.sphere(0.12, { p: [-0.12, 0.03, 0.23], c: WHITE }, 10, 8).sphere(0.12, { p: [0.12, 0.03, 0.23], c: WHITE }, 10, 8);
    head.sphere(0.06, { p: [-0.12, 0.03, 0.33], c: EYE }, 8, 6).sphere(0.06, { p: [0.12, 0.03, 0.33], c: EYE }, 8, 6);
    head.cone(0.05, 0.12, { p: [0, -0.08, 0.32], r: [Math.PI / 2 + 0.6, 0, 0], c: '#f2b33d' }, 6);
    head.cone(0.08, 0.2, { p: [-0.2, 0.28, 0], r: [0, 0, 0.35], c: '#7a59c4' }, 6).cone(0.08, 0.2, { p: [0.2, 0.28, 0], r: [0, 0, -0.35], c: '#7a59c4' }, 6);
    head.cone(0.3, 0.42, { p: [0, 0.42, -0.04], r: [-0.15, 0, 0], c: '#2a2f6b' }, 10).octa(0.06, { p: [0.05, 0.5, 0.1], c: '#ffe26b' });
    const arm = () => new Builder().sphere(0.2, { p: [0, -0.2, 0], sc: [0.45, 1.2, 0.8], c: '#6f50b8' });
    const tool = new Builder().cyl(0.025, 0.025, 0.8, { p: [0, -0.3, 0.1], c: '#c9b07a' }, 6).octa(0.13, { p: [0, 0.14, 0.1], c: '#ffe26b' });
    return { body, head, headY: 1.13, arm, armY: 0.86, armX: 0.42, tool, glow: true };
  }
};

/**
 * A hero's model: { group, parts, update(dt, t, state) }. `state`: { attack: time since its last shot, moving, level }.
 * @param outline draw the outline hulls (Medium and High)
 */
export function makeHero(id, { outline = true, scale = 1 } = {}) {
  const spec = BUILD[id]();
  const mat = toonVC('hero');
  const group = new Group();
  const root = new Group();
  group.add(root);
  root.scale.setScalar(scale);
  const add = (builder, parent) => {
    const geo = builder.build();
    const mesh = new Mesh(geo, mat);
    mesh.castShadow = true;
    parent.add(mesh);
    if (outline) {
      const o = new Mesh(geo, outlineMaterial({ thickness: 0.025 }));
      parent.add(o);
    }
    return mesh;
  };
  const body = new Group(); root.add(body); add(spec.body, body);
  const head = new Group(); head.position.y = spec.headY; body.add(head); add(spec.head, head);
  const armL = new Group(); armL.position.set(-spec.armX, spec.armY, 0); body.add(armL); add(spec.arm(), armL);
  const armR = new Group(); armR.position.set(spec.armX, spec.armY, 0); body.add(armR); add(spec.arm(), armR);
  add(spec.tool, armR);
  const phase = Math.random() * 6;
  return {
    group, id,
    update(dt, t, s = {}) {
      const bob = Math.sin(t * 2.2 + phase) * 0.03;
      body.position.y = bob + (s.moving ? Math.abs(Math.sin(t * 9)) * 0.12 : 0);
      head.rotation.y = Math.sin(t * 0.7 + phase) * 0.35;
      head.rotation.z = Math.sin(t * 1.1 + phase) * 0.05;
      armL.rotation.x = Math.sin(t * 1.8 + phase) * 0.12 + (s.moving ? Math.sin(t * 9) * 0.6 : 0);
      const swing = s.attack != null && s.attack < 0.25 ? Math.sin((s.attack / 0.25) * Math.PI) : 0;
      armR.rotation.x = -0.25 - swing * 1.6 + (s.moving ? -Math.sin(t * 9) * 0.6 : Math.sin(t * 1.8 + phase + 1) * 0.1);
    }
  };
}
