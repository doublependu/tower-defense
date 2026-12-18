// The device probe, the graphics levels and the governor, from board's shared/src/quality.js, with the tower defense's own extras
// (ai/plan_0.md, "Design: rendering and performance"): balloon segments, pop particles, trees and props, water, shadows and bloom.
export const TIER_NAMES = ['low', 'medium', 'high'];

export const TIERS = {
  low: {
    name: 'low', pixelRatioMax: 1.0, pixelRatioMin: 0.6, msaa: false, shadows: false, shadowMapSize: 0, post: false, outlines: false,
    segments: 10, particles: 0.3, trees: 0.45, props: 0.6, water: 'flat', grass: 0, clouds: 8, fpsIdle: 30, maxParticles: 900,
    vertexLit: true
  },
  medium: {
    name: 'medium', pixelRatioMax: 1.5, pixelRatioMin: 0.75, msaa: true, shadows: true, shadowMapSize: 1024, post: false, outlines: true,
    segments: 16, particles: 0.65, trees: 1, props: 1, water: 'waves', grass: 0, clouds: 16, fpsIdle: 60, maxParticles: 2200
  },
  high: {
    name: 'high', pixelRatioMax: 2.0, pixelRatioMin: 1.0, msaa: true, shadows: true, shadowMapSize: 2048, post: true, outlines: true,
    segments: 24, particles: 1, trees: 1.3, props: 1, water: 'sky', grass: 1, clouds: 26, fpsIdle: 60, maxParticles: 4000
  }
};

const LOW_GPU = /(swiftshader|llvmpipe|softpipe|software|basic render|mali-(4|t|g31|g51|g52|g57)|adreno.{0,8}([2-5]\d\d|6[01]\d)\b|powervr|sgx|gma|intel.*hd graphics [2-5]\d\d\b|videocore)/i;
const HIGH_GPU = /(nvidia|geforce|quadro|rtx|gtx|radeon (rx|pro|vii)|arc\(tm\) a|arc a\d|apple m\d|apple gpu.*(max|pro)|iris xe|radeon 7\d0m|radeon 6[89]0m)/i;
const MID_GPU = /(adreno.{0,8}(6[2-9]\d|[7-9]\d\d)|mali-g(6[1-9]|7\d|[6-9]\d\d|\d{3})|immortalis|xclipse|apple|intel|radeon|iris)/i;

export function probeDevice() {
  const info = {
    webgl2: false, gpu: 'unknown', gpuClass: 'unknown', cores: navigator.hardwareConcurrency || 4,
    memory: navigator.deviceMemory || 0, coarse: matchMedia('(pointer: coarse)').matches,
    dpr: window.devicePixelRatio || 1, saveData: !!navigator.connection?.saveData,
    reducedMotion: matchMedia('(prefers-reduced-motion: reduce)').matches, maxTexture: 0
  };
  try {
    const c = document.createElement('canvas');
    const gl = c.getContext('webgl2');
    if (gl) {
      info.webgl2 = true;
      const dbg = gl.getExtension('WEBGL_debug_renderer_info');
      info.gpu = String(dbg ? gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER));
      info.maxTexture = gl.getParameter(gl.MAX_TEXTURE_SIZE);
      gl.getExtension('WEBGL_lose_context')?.loseContext();
    }
  } catch { /* no WebGL2 */ }
  info.gpuClass = LOW_GPU.test(info.gpu) ? 'low' : HIGH_GPU.test(info.gpu) ? 'high' : MID_GPU.test(info.gpu) ? 'medium' : 'unknown';
  return info;
}

/** The level a device starts at, before the benchmark has a say */
export function chooseTier(info) {
  let tier = info.gpuClass === 'low' ? 'low' : info.gpuClass === 'high' ? 'high' : 'medium';
  // Phones and tablets: cap by memory and cores, and never start at High (heat and battery)
  if (info.coarse) {
    if (tier === 'high') tier = 'medium';
    if ((info.memory && info.memory <= 3) || info.cores <= 4) tier = 'low';
  } else if (info.memory && info.memory <= 2) tier = 'low';
  if (info.gpuClass === 'unknown' && info.coarse) tier = 'low';
  if (info.saveData) tier = 'low';
  return tier;
}

export function stepTier(name, delta) {
  const i = TIER_NAMES.indexOf(name);
  return TIER_NAMES[Math.max(0, Math.min(TIER_NAMES.length - 1, i + delta))];
}

/**
 * Watches frame times. For the first seconds it's a benchmark (it may drop one level); after that it lowers the resolution, and drops
 * a level only when the lowest resolution is still too slow.
 */
export class Governor {
  constructor({ onScale, onTierDrop }) {
    this.onScale = onScale;
    this.onTierDrop = onTierDrop;
    this.scale = 1;
    this.ema = 16.7;
    this.slowFor = 0;
    this.fastFor = 0;
    this.samples = [];
    this.benchmarking = true;
    this.benchStart = 0;
    this.minScale = 0.6;
    this.enabled = true;
    this.refresh = 16.7;
  }

  setLimits(minScale) { this.minScale = minScale; }

  reset() {
    this.scale = 1; this.slowFor = 0; this.fastFor = 0; this.samples = []; this.benchmarking = true; this.benchStart = 0;
  }

  frame(now, dt, targetMs) {
    if (!this.enabled || dt <= 0 || dt > 250) return; // tab switches and the like
    this.ema += (dt - this.ema) * 0.08;
    if (this.benchmarking) {
      if (!this.benchStart) this.benchStart = now;
      this.samples.push(dt);
      if (now - this.benchStart > 2200 && this.samples.length > 30) {
        this.benchmarking = false;
        const s = this.samples.slice(10).sort((a, b) => a - b);
        this.refresh = Math.max(6.9, s[Math.floor(s.length * 0.1)]);
        const median = s[Math.floor(s.length / 2)];
        const p90 = s[Math.floor(s.length * 0.9)];
        this.benchResult = { median, p90, refresh: this.refresh };
        if (median > Math.max(targetMs, this.refresh) * 1.45 || p90 > 50) this.onTierDrop?.('benchmark');
      }
      return;
    }
    const target = Math.max(targetMs, this.refresh);
    if (this.ema > target * 1.25) {
      this.slowFor += dt; this.fastFor = 0;
      if (this.slowFor > 1000) {
        this.slowFor = 0;
        if (this.scale > this.minScale + 1e-3) {
          this.scale = Math.max(this.minScale, this.scale * 0.88);
          this.onScale?.(this.scale);
        } else {
          this.onTierDrop?.('governor');
        }
      }
    } else if (this.ema < target * 1.06) {
      this.fastFor += dt; this.slowFor = Math.max(0, this.slowFor - dt);
      if (this.fastFor > 4000 && this.scale < 1) {
        this.fastFor = 0;
        this.scale = Math.min(1, this.scale / 0.9);
        this.onScale?.(this.scale);
      }
    } else {
      this.slowFor = Math.max(0, this.slowFor - dt * 0.5);
      this.fastFor = 0;
    }
  }
}
