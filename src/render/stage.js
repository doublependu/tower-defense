// The stage (from board's shared/src/render/stage.js, cut down): the renderer, the frame loop, resizing over two frames (so turning a
// phone mid-battle refits at the right size), the governor and the graphics level. What's drawn is a "world": the home island or a
// battle, each with its own scene, camera and update(dt).
import { WebGLRenderer, PCFSoftShadowMap, PCFShadowMap, SRGBColorSpace, ACESFilmicToneMapping, Vector3 } from 'three';
import { Governor, TIERS } from './quality.js';
import { globalUniforms, outlineUniforms, setVertexLit } from './materials.js';

const v = new Vector3();

export class Stage {
  constructor(canvas, { tierName, info }) {
    this.canvas = canvas;
    this.info = info;
    this.tierName = tierName;
    this.tier = TIERS[tierName];
    setVertexLit(!!this.tier.vertexLit);
    document.body.dataset.tier = tierName; // CSS leaves out what's costly on Low (backdrop blur)
    this.makeRenderer();
    this.world = null;
    this.time = 0;
    this.last = 0;
    this.frames = 0;
    this.running = false;
    this.listeners = new Set();
    this.resizeListeners = new Set();
    this.governor = new Governor({ onScale: () => this.applyPixelRatio(), onTierDrop: (why) => this.onTierDrop?.(why) });
    this.governor.setLimits(this.tier.pixelRatioMin / this.tier.pixelRatioMax);
    this.width = 1; this.height = 1;
    this.setupResize();
    canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); this.contextLost = true; this.onContextLost?.(); });
    canvas.addEventListener('webglcontextrestored', () => { this.contextLost = false; this.world?.rebuild?.(); });
  }

  makeRenderer() {
    const t = this.tier;
    this.renderer = new WebGLRenderer({
      canvas: this.canvas, antialias: t.msaa && !(this.info.coarse && this.tierName !== 'high'), powerPreference: 'high-performance',
      stencil: false, alpha: false
    });
    this.renderer.outputColorSpace = SRGBColorSpace;
    this.renderer.toneMapping = ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.05;
    this.renderer.shadowMap.enabled = !!t.shadows;
    this.renderer.shadowMap.type = this.tierName === 'high' ? PCFSoftShadowMap : PCFShadowMap;
  }

  setupResize() {
    const read = () => {
      const w = Math.max(1, this.canvas.clientWidth || window.innerWidth), h = Math.max(1, this.canvas.clientHeight || window.innerHeight);
      if (w === this.width && h === this.height && !this.forceResize) return;
      this.forceResize = false;
      this.width = w; this.height = h;
      this.applyPixelRatio();
      for (const fn of this.resizeListeners) fn(w, h);
      this.world?.resize?.(w, h);
    };
    // the size is read again over the next two frames: a phone turning reports its new size late
    const soon = () => { read(); requestAnimationFrame(() => { read(); requestAnimationFrame(read); }); };
    window.addEventListener('resize', soon);
    window.visualViewport?.addEventListener('resize', soon);
    window.addEventListener('orientationchange', () => { this.forceResize = true; soon(); setTimeout(soon, 300); });
    new ResizeObserver(soon).observe(this.canvas);
    this.readSize = read;
    read();
  }

  applyPixelRatio() {
    const t = this.tier;
    const dpr = Math.min(window.devicePixelRatio || 1, t.pixelRatioMax);
    this.pixelRatio = Math.max(0.5, dpr * this.governor.scale);
    this.renderer.setPixelRatio(this.pixelRatio);
    this.renderer.setSize(this.width, this.height, false);
    this.world?.post?.setSize(this.width, this.height, this.pixelRatio);
  }

  setWorld(world) {
    this.world?.hide?.();
    this.world = world;
    world.resize?.(this.width, this.height);
    world.show?.();
  }

  setTier(name) {
    if (!TIERS[name] || name === this.tierName) return;
    this.tierName = name;
    this.tier = TIERS[name];
    setVertexLit(!!this.tier.vertexLit);
    document.body.dataset.tier = name;
    this.renderer.shadowMap.enabled = !!this.tier.shadows;
    this.renderer.shadowMap.type = name === 'high' ? PCFSoftShadowMap : PCFShadowMap;
    this.governor.setLimits(this.tier.pixelRatioMin / this.tier.pixelRatioMax);
    this.governor.scale = 1;
    this.applyPixelRatio();
    this.world?.setTier?.(this.tier);
  }

  start() {
    if (this.running) return;
    this.running = true;
    const loop = (now) => {
      if (!this.running) return;
      requestAnimationFrame(loop);
      const dt = this.last ? Math.min(0.1, (now - this.last) / 1000) : 0.016;
      // Low tier at rest: 30 frames a second is plenty
      const idleCap = this.world?.idle?.() && this.tier.fpsIdle < 60;
      if (idleCap && this.last && now - this.last < 1000 / this.tier.fpsIdle - 2) return;
      this.governor.frame(now, (now - (this.last || now)), 1000 / 60);
      this.last = now;
      this.frame(dt);
    };
    requestAnimationFrame(loop);
  }

  frame(dt) {
    if (this.contextLost || !this.world) return;
    this.time += dt;
    globalUniforms.uTime.value = this.time;
    const t0 = performance.now();
    for (const fn of this.listeners) fn(dt);
    this.world.update(dt, this.time);
    const cam = this.world.camera;
    // world units per CSS pixel at distance 1, so outlines stay at least uMinPx wide however far the camera is
    if (cam.isPerspectiveCamera) outlineUniforms.uWorldPerPx.value = (2 * Math.tan((cam.fov * Math.PI) / 360)) / this.height;
    const t1 = performance.now();
    if (this.world.post && this.tier.post) this.world.post.render();
    else this.renderer.render(this.world.scene, cam);
    this.cpuUpdate = t1 - t0;
    this.cpuRender = performance.now() - t1;
    this.frames++;
  }

  /** Where a world point is on screen (CSS px) */
  screenOf(x, y, z) {
    const cam = this.world?.camera;
    if (!cam) return null;
    v.set(x, y, z).project(cam);
    if (v.z > 1) return null;
    return { x: (v.x + 1) / 2 * this.width, y: (1 - v.y) / 2 * this.height };
  }
}
