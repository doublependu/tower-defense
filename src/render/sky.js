// The sky over the islands: a gradient dome, a sea of clouds below and a few drifting above, and the light (a warm sun with a shadow
// on Medium and High, a sky-and-ground fill). Shared by the home island and every map.
import {
  Mesh, SphereGeometry, ShaderMaterial, BackSide, Color, Group, InstancedMesh, IcosahedronGeometry, MeshLambertMaterial, Matrix4,
  Quaternion, Vector3, Euler, DirectionalLight, HemisphereLight, AmbientLight, Fog
} from 'three';

export function makeSky(palette) {
  const mat = new ShaderMaterial({
    side: BackSide, depthWrite: false, fog: false,
    uniforms: { uTop: { value: new Color(palette.skyTop) }, uBottom: { value: new Color(palette.skyBottom) }, uHorizon: { value: new Color(palette.fog) } },
    // the gradient worked out per vertex (24 rings are smooth enough for a sky), so a pixel of sky costs next to nothing
    vertexShader: `uniform vec3 uTop; uniform vec3 uBottom; uniform vec3 uHorizon; varying vec3 vC;
      void main() {
        float h = normalize(position).y;
        vC = h > 0.0 ? mix(uHorizon, uTop, pow(h, 0.6)) : mix(uHorizon, uBottom, pow(-h, 0.5));
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }`,
    fragmentShader: 'varying vec3 vC; void main() { gl_FragColor = vec4(vC, 1.0); }'
  });
  const dome = new Mesh(new SphereGeometry(300, 24, 24), mat);
  // drawn after the island and everything else that's solid, so only the pixels they leave are filled
  dome.renderOrder = 10;
  dome.frustumCulled = false;
  return dome;
}

/** The sea of clouds below the island and a few above: instanced puffs, drifting */
export class Clouds {
  constructor(count, { y = -9, spread = 110, color = '#ffffff', seed = 3 } = {}) {
    this.group = new Group();
    let s = seed;
    const r = () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
    const geo = new IcosahedronGeometry(1, 1);
    const mat = new MeshLambertMaterial({ color: new Color(color), flatShading: true, emissive: new Color('#8aa4c8'), emissiveIntensity: 0.25 });
    const puffs = count * 5;
    this.mesh = new InstancedMesh(geo, mat, puffs);
    this.items = [];
    const m = new Matrix4(), q = new Quaternion();
    let k = 0;
    for (let i = 0; i < count; i++) {
      const below = i < count * 0.7;
      const cx = (r() - 0.5) * spread * (below ? 1.6 : 2.2), cz = (r() - 0.5) * spread * (below ? 1.2 : 1.8);
      const cy = below ? y - r() * 4 : 14 + r() * 10;
      const size = below ? 5 + r() * 6 : 2.5 + r() * 2.5;
      if (!below && Math.abs(cx) < 70 && Math.abs(cz) < 50) continue; // high clouds only far out, never between the camera and the map
      for (let j = 0; j < 5 && k < puffs; j++, k++) {
        const ox = (r() - 0.5) * size * 2.2, oz = (r() - 0.5) * size, oy = r() * size * 0.3;
        const sc = size * (0.5 + r() * 0.6);
        this.items.push({ x: cx + ox, y: cy + oy, z: cz + oz, sx: sc, sy: sc * 0.6, sz: sc * 0.8, speed: 0.3 + r() * 0.5 });
      }
    }
    this.mesh.count = this.items.length;
    this.items.forEach((it, i) => { m.compose(new Vector3(it.x, it.y, it.z), q, new Vector3(it.sx, it.sy, it.sz)); this.mesh.setMatrixAt(i, m); });
    this.group.add(this.mesh);
    this.mesh.frustumCulled = false;
    this.t = 0;
  }

  update(dt) {
    // drift slowly; wrap around
    this.t += dt;
    if (Math.floor(this.t * 4) === Math.floor((this.t - dt) * 4)) return;
    const m = new Matrix4(), q = new Quaternion(), p = new Vector3(), s = new Vector3();
    this.items.forEach((it, i) => {
      it.x += it.speed * 0.25;
      if (it.x > 95) it.x -= 190;
      m.compose(p.set(it.x, it.y, it.z), q, s.set(it.sx, it.sy, it.sz));
      this.mesh.setMatrixAt(i, m);
    });
    this.mesh.instanceMatrix.needsUpdate = true;
  }
}

/** The sun and the fill lights; the sun's shadow covers the map */
export function makeLights(palette, tier, extent = 34) {
  const group = new Group();
  const hemi = new HemisphereLight(new Color(palette.skyBottom), new Color('#6f6a5e'), 1.25);
  const amb = new AmbientLight(0xffffff, 0.35);
  const sun = new DirectionalLight(new Color(palette.sun), 2.1);
  sun.position.set(-22, 40, 26);
  sun.target.position.set(0, 0, 0);
  group.add(hemi, amb, sun, sun.target);
  const setTier = (t) => {
    sun.castShadow = !!t.shadows;
    if (t.shadows) {
      sun.shadow.mapSize.set(t.shadowMapSize, t.shadowMapSize);
      const c = sun.shadow.camera;
      c.left = -extent; c.right = extent; c.top = extent * 0.75; c.bottom = -extent * 0.75; c.near = 5; c.far = 110;
      c.updateProjectionMatrix();
      sun.shadow.bias = -0.0008;
      sun.shadow.normalBias = 0.03;
      sun.shadow.map?.dispose();
      sun.shadow.map = null;
    }
  };
  setTier(tier);
  return { group, sun, setTier };
}

export function makeFog(palette, near = 70, far = 190) { return new Fog(new Color(palette.fog), near, far); }
