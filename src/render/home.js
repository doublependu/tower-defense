// The home island (ai/plan_0.md, "The screens"): a small island in the sky with the Lighthouse, a windmill, your chosen hero on a
// pedestal and a few balloons of the Drift floating by. It's the first thing drawn, so it's light: a few hundred triangles of island,
// the props, and the sky.
import { Scene, Group, Mesh, PerspectiveCamera, Vector3, CylinderGeometry, Float32BufferAttribute, Color, InstancedMesh, Matrix4, Quaternion } from 'three';
import { makeSky, Clouds, makeLights, makeFog } from './sky.js';
import { toonVC, balloonMaterial } from './materials.js';
import { Builder, balloonProfile } from './kit.js';
import { lighthouse, windmill, pedestal, rock } from './props.js';
import { makeHero } from './heroes.js';

const PALETTE = { skyTop: '#4f9be0', skyBottom: '#cfe9fb', fog: '#d6ecfa', sun: '#fff3d6', grass: '#7ccf5b' };

function islandMesh() {
  // a disc of grass with a ragged rim, over a rocky cone underneath
  const top = new CylinderGeometry(11, 9.5, 1.6, 28, 3);
  const pos = top.attributes.position;
  const colors = new Float32Array(pos.count * 3);
  const grass = new Color('#7ccf5b'), grass2 = new Color('#5fb74a'), dirt = new Color('#9b7a52');
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
    const a = Math.atan2(z, x);
    const wob = 1 + 0.06 * Math.sin(a * 5) + 0.04 * Math.sin(a * 9 + 1);
    pos.setX(i, x * wob); pos.setZ(i, z * wob);
    if (y > 0.7) pos.setY(i, y + 0.25 * Math.sin(x * 0.4) * Math.cos(z * 0.35));
    const c = y > 0.7 ? ((Math.sin(x * 1.3 + z) > 0.4) ? grass2 : grass) : dirt;
    colors[i * 3] = c.r; colors[i * 3 + 1] = c.g; colors[i * 3 + 2] = c.b;
  }
  top.setAttribute('color', new Float32BufferAttribute(colors, 3));
  top.deleteAttribute('uv');
  top.computeVertexNormals();
  const under = new Builder();
  under.cone(9.8, 9, { p: [0, -5.3, 0], r: [Math.PI, 0, 0], c: ['#7f6a58', 0.25] }, 14);
  under.cone(4, 4, { p: [3, -10.5, 2], r: [Math.PI, 0, 0], c: ['#6f5c4f', 0.25] }, 8);
  const g = new Group();
  const m1 = new Mesh(top, toonVC('island'));
  m1.receiveShadow = true;
  const m2 = new Mesh(under.build(), toonVC('island'));
  g.add(m1, m2);
  return g;
}

function simpleTrees(spots) {
  const b = new Builder();
  for (const [x, z, s] of spots) {
    b.cyl(0.18 * s, 0.25 * s, 1.2 * s, { p: [x, 0.6 * s + 0.8, z], c: '#7a5232' }, 6);
    b.ico(1.0 * s, { p: [x, 1.9 * s + 0.8, z], c: ['#4f9a3c', 0.25] });
    b.ico(0.7 * s, { p: [x + 0.4 * s, 2.5 * s + 0.8, z - 0.2 * s], c: ['#5fb74a', 0.25] });
  }
  const m = new Mesh(b.build(), toonVC('prop'));
  m.castShadow = true;
  return m;
}

export class HomeWorld {
  constructor(stage) {
    this.stage = stage;
    this.scene = new Scene();
    this.camera = new PerspectiveCamera(40, 1, 0.5, 600);
    this.scene.fog = makeFog(PALETTE, 60, 220);
    this.scene.add(makeSky(PALETTE));
    this.lights = makeLights(PALETTE, stage.tier, 16);
    this.scene.add(this.lights.group);
    this.clouds = new Clouds(stage.tier.clouds, { y: -16, spread: 140 });
    this.scene.add(this.clouds.group);
    this.island = new Group();
    this.scene.add(this.island);
    this.island.add(islandMesh());
    const outline = stage.tier.outlines;
    this.light = lighthouse({ outline });
    this.light.group.position.set(-5.5, 0.85, -3);
    this.mill = windmill({ outline, rot: 0.5 });
    this.mill.group.position.set(5.2, 0.85, -3.6);
    this.ped = pedestal();
    this.ped.group.position.set(0.5, 0.85, 3.2);
    const r1 = rock({ s: 0.8, seed: 2 }); r1.group.position.set(7.5, 0.8, 3);
    this.island.add(this.light.group, this.mill.group, this.ped.group, r1.group, simpleTrees([[-8, 2, 0.9], [-6.5, 5.5, 0.7], [8.5, -0.5, 0.8], [2.5, -7, 1.0], [-1.5, -7.5, 0.7]]));
    this.drift = this.makeDrift();
    this.scene.add(this.drift.mesh);
    this.hero = null;
    this.focus = 'home';
    this.t = 0;
  }

  makeDrift() {
    const b = new Builder();
    b.lathe(balloonProfile(0.5, 1.15, 12), { c: '#ffffff' }, 12);
    b.cone(0.08, 0.14, { p: [0, -0.62, 0], r: [Math.PI, 0, 0], c: '#dddddd' }, 6);
    b.cyl(0.008, 0.008, 1.0, { p: [0, -1.15, 0], c: '#666666' }, 3);
    const mesh = new InstancedMesh(b.build(), balloonMaterial({ vertexColors: true }), 18);
    const cols = ['#ff6f91', '#ffd166', '#5fc7ff', '#7b61ff', '#7ed957', '#ff9f5a'];
    const items = [];
    for (let i = 0; i < 18; i++) {
      items.push({ a: (i / 18) * Math.PI * 2, r: 15 + (i % 3) * 4, y: -2 + (i % 5) * 1.6, s: 0.8 + (i % 4) * 0.2, sp: 0.05 + (i % 3) * 0.02 });
      mesh.setColorAt(i, new Color(cols[i % cols.length]));
    }
    mesh.frustumCulled = false;
    return { mesh, items };
  }

  /** Puts a hero on the pedestal */
  showHero(id) {
    if (this.hero?.id === id) return;
    if (this.hero) this.island.remove(this.hero.group);
    this.hero = makeHero(id, { outline: this.stage.tier.outlines, scale: 1.5 });
    this.hero.group.position.set(0.5, 1.47, 3.2);
    this.island.add(this.hero.group);
  }

  setFocus(f) { this.focus = f; }

  resize(w, h) { this.camera.aspect = w / h; this.camera.updateProjectionMatrix(); this.w = w; this.h = h; }

  setTier(t) { this.lights.setTier(t); }

  idle() { return true; }

  update(dt, t) {
    this.t = t;
    this.clouds.update(dt);
    this.light.update(dt, t);
    this.mill.update(dt, t);
    this.hero?.update(dt, t, {});
    if (this.hero) this.hero.group.rotation.y = this.focus === 'hall' ? Math.sin(t * 0.5) * 0.6 : 0.2;
    // the Drift floats round the island
    const m = new Matrix4(), q = new Quaternion(), p = new Vector3(), s = new Vector3();
    this.drift.items.forEach((it, i) => {
      const a = it.a + t * it.sp;
      p.set(Math.cos(a) * it.r, it.y + Math.sin(t * 1.3 + i) * 0.4, Math.sin(a) * it.r * 0.8);
      m.compose(p, q, s.setScalar(it.s));
      this.drift.mesh.setMatrixAt(i, m);
    });
    this.drift.mesh.instanceMatrix.needsUpdate = true;
    // the camera: a slow sway; closer to the pedestal in the Hero Hall; further back in portrait
    const portrait = this.h > this.w;
    const hall = this.focus === 'hall';
    const target = hall ? new Vector3(0.5, 2.6, 3.2) : new Vector3(0, 1.5, 0);
    const dist = hall ? (portrait ? 13 : 8.5) : (portrait ? 46 : 30);
    const yaw = 0.35 + Math.sin(t * 0.08) * 0.12 + (hall ? -0.25 : 0);
    const pitch = hall ? 0.18 : 0.42;
    const want = new Vector3(target.x + Math.sin(yaw) * Math.cos(pitch) * dist, target.y + Math.sin(pitch) * dist, target.z + Math.cos(yaw) * Math.cos(pitch) * dist);
    // in the hall, the hero sits in the half of the screen the panel leaves free
    if (hall && !portrait) { want.x += 2.4; target.x += 2.4; }
    if (hall && portrait) { want.y -= 1.4; target.y -= 1.4; }
    const k = this.snapNext ? 1 : 1 - Math.exp(-dt * 3);
    this.snapNext = false;
    this.camPos ??= want.clone();
    this.camTarget ??= target.clone();
    this.camPos.lerp(want, k);
    this.camTarget.lerp(target, k);
    this.camera.position.copy(this.camPos);
    this.camera.lookAt(this.camTarget);
  }
}
