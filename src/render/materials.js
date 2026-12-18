// Materials (from board's shared/src/render/materials.js, without the rewind's time warp): toon shading with a 4-step ramp, an
// inverted-hull outline never thinner than a pixel and a half, and the balloons' glossy rubber. One set of uniforms drives the wind and
// the clock in every shader at once.
import { MeshToonMaterial, MeshBasicMaterial, MeshPhongMaterial, DataTexture, RedFormat, NearestFilter, Color, BackSide } from 'three';

export const globalUniforms = {
  uTime: { value: 0 },
  uWind: { value: 0.3 }
};

let toonRamp = null;
export function getToonRamp() {
  if (toonRamp) return toonRamp;
  const data = new Uint8Array([90, 150, 205, 255]);
  toonRamp = new DataTexture(data, data.length, 1, RedFormat);
  toonRamp.minFilter = toonRamp.magFilter = NearestFilter;
  toonRamp.generateMipmaps = false;
  toonRamp.needsUpdate = true;
  return toonRamp;
}

const cache = new Map();

// Low: the toon light worked out per vertex rather than per pixel (the same lights and the same four steps, blended across each face).
// A weak GPU spends most of its frame lighting pixels; this is most of what Low saves (in SwiftShader, about 6× less per frame).
let vertexLit = false;
const toonRefs = [];
const VL_VERT = `
  {
    vec3 vlN = normalize(transformedNormal);
    vec3 vlIrr = getAmbientLightIrradiance(ambientLightColor);
    #if NUM_HEMI_LIGHTS > 0
    for (int i = 0; i < NUM_HEMI_LIGHTS; i++) vlIrr += getHemisphereLightIrradiance(hemisphereLights[i], vlN);
    #endif
    #if NUM_DIR_LIGHTS > 0
    for (int i = 0; i < NUM_DIR_LIGHTS; i++) {
      float d = dot(vlN, directionalLights[i].direction) * 0.5 + 0.5;
      float g = d < 0.25 ? ${(90 / 255).toFixed(4)} : d < 0.5 ? ${(150 / 255).toFixed(4)} : d < 0.75 ? ${(205 / 255).toFixed(4)} : 1.0;
      vlIrr += g * directionalLights[i].color;
    }
    #endif
    vLit = vlIrr;
  }`;

/** Sets per-vertex toon light (Low) or per-pixel (the rest), on every toon material made so far and from now on */
export function setVertexLit(on) {
  if (vertexLit === on) return;
  vertexLit = on;
  for (let i = toonRefs.length - 1; i >= 0; i--) {
    const m = toonRefs[i].deref();
    if (m) m.needsUpdate = true;
    else toonRefs.splice(i, 1);
  }
}

function litPatch(m) {
  m.onBeforeCompile = (shader) => {
    if (!vertexLit) return;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\n#include <lights_pars_begin>\nvarying vec3 vLit;')
      .replace('#include <normal_vertex>', '#include <normal_vertex>' + VL_VERT);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vLit;')
      .replace('#include <lights_fragment_begin>', 'reflectedLight.directDiffuse = vLit * BRDF_Lambert(diffuseColor.rgb);')
      .replace('#include <lights_fragment_maps>', '')
      .replace('#include <lights_fragment_end>', '');
  };
  m.customProgramCacheKey = () => (vertexLit ? 'vlit' : 'plit');
  toonRefs.push(new WeakRef(m));
  return m;
}

/** A toon material that takes its colours from the geometry (vertex colours), shared by everything built with render/kit.js */
export function toonVC(key = 'vc', params = {}) {
  let m = cache.get(key);
  if (!m) {
    m = litPatch(new MeshToonMaterial({ gradientMap: getToonRamp(), vertexColors: true, ...params }));
    cache.set(key, m);
  }
  return m;
}

/** A plain toon material of one colour */
export function toon(color, params = {}) {
  return litPatch(new MeshToonMaterial({ color: new Color(color), gradientMap: getToonRamp(), ...params }));
}

export const OUTLINE_COLOR = new Color('#1c2440');
export const outlineUniforms = { uMinPx: { value: 1.4 }, uWorldPerPx: { value: 0.002 } };

/** Inverted-hull outline: back faces pushed out along the normal, by `thickness` or the minimum on-screen width, whichever is more */
export function outlineMaterial({ thickness = 0.03, instanced = false } = {}) {
  const key = `outline:${thickness}:${instanced}`;
  let m = cache.get(key);
  if (m) return m;
  m = new MeshBasicMaterial({ color: OUTLINE_COLOR, side: BackSide });
  m.onBeforeCompile = (shader) => {
    shader.uniforms.uThick = { value: thickness };
    shader.uniforms.uMinPx = outlineUniforms.uMinPx;
    shader.uniforms.uWorldPerPx = outlineUniforms.uWorldPerPx;
    shader.vertexShader = 'uniform float uThick;\nuniform float uMinPx;\nuniform float uWorldPerPx;\n' + shader.vertexShader.replace(
      '#include <begin_vertex>',
      `#include <begin_vertex>
       vec4 outlineView = modelViewMatrix * ${instanced ? 'instanceMatrix * ' : ''}vec4(transformed, 1.0);
       transformed += normalize(normal) * max(uThick, uMinPx * uWorldPerPx * -outlineView.z);`
    );
  };
  m.customProgramCacheKey = () => `outline${instanced ? 'i' : ''}`;
  cache.set(key, m);
  return m;
}

/**
 * Balloon rubber: Phong with a bright highlight and a soft rim, colour per instance (InstancedMesh.instanceColor), and a flash on hit
 * (the instance colour pushed toward white by the view).
 */
export function balloonMaterial({ shininess = 70, specular = '#ffffff', opacity = 1, vertexColors = false, flat = false } = {}) {
  const m = new MeshPhongMaterial({
    color: 0xffffff, specular: new Color(specular), shininess, transparent: opacity < 1, opacity, depthWrite: opacity >= 1, vertexColors,
    flatShading: flat
  });
  m.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <opaque_fragment>',
      `float rim = pow(1.0 - abs(dot(normalize(vViewPosition), normal)), 2.5);
       outgoingLight += vec3(0.35, 0.38, 0.45) * rim;
       #include <opaque_fragment>`
    );
  };
  m.customProgramCacheKey = () => 'balloon';
  return m;
}

/** A material that glows (unlit) */
export function glow(color, opacity = 1) {
  return new MeshBasicMaterial({ color: new Color(color), transparent: opacity < 1, opacity, depthWrite: opacity >= 1, toneMapped: false });
}

/**
 * Wind on a material's vertices: `aSway` (0 at the root, 1 at the tip) says how much each vertex moves. For trees, grass and banners.
 */
export function windPatch(material, key, sway = 'aSway', amount = 0.15) {
  // after any patch already on it (the Low light)
  const prev = material.onBeforeCompile, prevKey = material.customProgramCacheKey;
  material.onBeforeCompile = (shader, renderer) => {
    prev.call(material, shader, renderer);
    shader.uniforms.uTime = globalUniforms.uTime;
    shader.uniforms.uWind = globalUniforms.uWind;
    shader.vertexShader = `uniform float uTime;\nuniform float uWind;\nattribute float ${sway};\n` + shader.vertexShader.replace(
      '#include <begin_vertex>',
      `#include <begin_vertex>
       #ifdef USE_INSTANCING
       vec4 wpos = modelMatrix * instanceMatrix * vec4(transformed, 1.0);
       #else
       vec4 wpos = modelMatrix * vec4(transformed, 1.0);
       #endif
       float w = sin(uTime * 1.7 + wpos.x * 0.35 + wpos.z * 0.21) + 0.5 * sin(uTime * 2.9 + wpos.x * 0.8);
       transformed.x += w * ${sway} * ${amount.toFixed(3)} * (0.6 + uWind);
       transformed.z += w * ${sway} * ${(amount * 0.6).toFixed(3)} * (0.6 + uWind);`
    );
  };
  material.customProgramCacheKey = () => `wind:${key}:${prevKey.call(material)}`;
  return material;
}
