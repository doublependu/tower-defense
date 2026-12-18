// Shared by the browser scripts (play, viewports, look, reel, perf, loadtime), from board's shared/tools/play/lib.mjs: serve the
// production build as Cloudflare would (brotli on text), drive the installed Chrome at a device profile, read the game through
// window.__game, and act through the real interface with a human-paced pointer (a finger on touch profiles, by CDP touch events, so the
// game sees pointerType "touch").
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import http from 'node:http';
import { dirname, extname, join, relative, sep } from 'node:path';
import { constants, brotliCompressSync } from 'node:zlib';
import { chromium } from 'playwright-core';

export const ROOT = new URL('..', import.meta.url).pathname;
export const RECORDINGS = join(ROOT, 'recordings');
export const CHROME = process.env.CHROME ?? '/usr/bin/google-chrome';

export const PROFILES = {
  desktop: { viewport: { width: 1920, height: 1080 } },
  laptop: { viewport: { width: 1280, height: 720 } },
  // the mid phone: the CPU 4× slower (which flatters a real phone's GPU), 50 Mbps
  phone: { viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, touch: true, cpuThrottle: 4, mbps: 50, latency: 40 },
  'phone-landscape': { viewport: { width: 844, height: 390 }, deviceScaleFactor: 3, touch: true, cpuThrottle: 4, mbps: 50, latency: 40 },
  'small-phone': { viewport: { width: 360, height: 640 }, deviceScaleFactor: 2, touch: true },
  'small-landscape': { viewport: { width: 640, height: 360 }, deviceScaleFactor: 2, touch: true },
  // "Fast 4G" (about 9 Mbps, 170 ms) and a 4× slower CPU
  'slow-phone': { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, touch: true, cpuThrottle: 4, mbps: 9, latency: 170 },
  tablet: { viewport: { width: 820, height: 1180 }, deviceScaleFactor: 2, touch: true },
  'tablet-landscape': { viewport: { width: 1180, height: 820 }, deviceScaleFactor: 2, touch: true },
  'touch-laptop': { viewport: { width: 1280, height: 720 }, touch: true, mobile: false },
  ultrawide: { viewport: { width: 2560, height: 1080 } }
};

const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.json': 'application/json', '.png': 'image/png' };

/** Serves dist/ (read once into memory, text brotli-compressed) as Cloudflare would. Resolves to { url, close } */
export async function serveDist(port = 0, root = join(ROOT, 'dist')) {
  if (!existsSync(join(root, 'index.html'))) throw new Error('No build: run "npm run build" first.');
  const files = new Map();
  const walk = (dir) => {
    for (const e of readdirSync(dir, { withFileTypes: true })) {
      const full = join(dir, e.name);
      if (e.isDirectory()) walk(full);
      else {
        const body = readFileSync(full), ext = extname(full);
        files.set('/' + relative(root, full).split(sep).join('/'), { body, ext, br: /\.(html|js|css|svg|json)$/.test(ext) ? brotliCompressSync(body, { params: { [constants.BROTLI_PARAM_QUALITY]: 9 } }) : null });
      }
    }
  };
  walk(root);
  const server = http.createServer((req, res) => {
    let path = decodeURIComponent(new URL(req.url, 'http://local').pathname);
    if (path.endsWith('/')) path += 'index.html';
    const f = files.get(path);
    if (!f) { res.writeHead(404).end(); return; }
    const headers = { 'content-type': TYPES[f.ext] ?? 'application/octet-stream', 'cache-control': 'no-store' };
    let body = f.body;
    if (f.br && /\bbr\b/.test(req.headers['accept-encoding'] ?? '')) { body = f.br; headers['content-encoding'] = 'br'; }
    headers['content-length'] = body.length;
    res.writeHead(200, headers).end(body);
  });
  return new Promise((done) => server.listen(port, '127.0.0.1', () => done({
    url: `http://127.0.0.1:${server.address().port}/`,
    close: () => new Promise((closed) => { server.close(closed); server.closeAllConnections(); })
  })));
}

const GPU_ARGS = {
  hardware: process.env.GPU_ARGS ? process.env.GPU_ARGS.split(/\s+/) : ['--enable-gpu'],
  software: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader']
};

async function rendererOf(browser) {
  const page = await browser.newPage();
  try {
    return await page.evaluate(() => {
      const gl = document.createElement('canvas').getContext('webgl2');
      if (!gl) return null;
      const ext = gl.getExtension('WEBGL_debug_renderer_info');
      return ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER);
    });
  } finally { await page.close(); }
}

/** The installed Chrome, with the machine's GPU if Chrome gets WebGL 2 from it (else SwiftShader; SW=1 forces SwiftShader) */
export async function launchBrowser({ headed = !!process.env.HEADED, gpu = process.env.SW ? 'software' : 'auto' } = {}) {
  const base = ['--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required', '--hide-scrollbars'];
  const launch = (kind) => chromium.launch({ executablePath: CHROME, headless: !headed, args: [...base, ...GPU_ARGS[kind]] });
  let kind = gpu === 'software' ? 'software' : 'hardware';
  let browser = await launch(kind);
  let renderer = await rendererOf(browser);
  if (gpu === 'auto' && (!renderer || /swiftshader/i.test(renderer))) {
    await browser.close();
    kind = 'software';
    browser = await launch(kind);
    renderer = await rendererOf(browser);
  }
  if (!renderer) throw new Error(`Chrome (${CHROME}) has no WebGL 2`);
  browser.gpu = kind;
  browser.renderer = renderer;
  return browser;
}

/**
 * Opens the game in a fresh context at a profile, with settings and a profile seeded into localStorage (sound off by default), and
 * waits until the home page is interactive. Returns { context, page, cdp, errors, ttiMs, wallMs, touch, profile }.
 */
export async function openGame(browser, url, { profile = 'laptop', settings = {}, save = null, timeout = 60000, video = null, stayThrottled = false } = {}) {
  const p = PROFILES[profile];
  if (!p) throw new Error(`No profile "${profile}": ${Object.keys(PROFILES).join(', ')}`);
  const { viewport, deviceScaleFactor = 1, touch = false, mobile = touch, cpuThrottle, mbps, latency = 40 } = p;
  const context = await browser.newContext({ viewport, deviceScaleFactor, hasTouch: touch, isMobile: mobile, ...(video ? { recordVideo: { dir: video, size: viewport } } : {}) });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  const seed = { 'popisles.settings.v1': JSON.stringify({ sound: false, music: 0, ...settings }), ...(save ? { 'popisles.profile.v1': JSON.stringify(save) } : {}) };
  await page.addInitScript((s) => {
    if (!sessionStorage.getItem('seeded')) {
      for (const [k, v] of Object.entries(s)) localStorage.setItem(k, v);
      sessionStorage.setItem('seeded', '1');
    }
  }, seed);
  const cdp = await context.newCDPSession(page);
  if (cpuThrottle) await cdp.send('Emulation.setCPUThrottlingRate', { rate: cpuThrottle });
  if (mbps) {
    await cdp.send('Network.enable');
    await cdp.send('Network.emulateNetworkConditions', { offline: false, latency, downloadThroughput: mbps * 125000, uploadThroughput: mbps * 40000 });
  }
  const started = Date.now();
  await page.goto(url, { waitUntil: 'commit' });
  await page.waitForFunction(() => window.__game?.tti?.() || document.querySelector('#loading .fail'), null, { timeout, polling: 50 });
  const wallMs = Date.now() - started;
  const fail = await page.evaluate(() => document.querySelector('#loading .fail')?.textContent ?? null);
  if (fail) throw new Error(`The game failed to start: ${fail.trim().slice(0, 200)} ${errors.slice(0, 3).join(' | ')}`);
  const ttiMs = await page.evaluate(() => Math.round(window.__tti));
  if (cpuThrottle && !stayThrottled) await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 });
  if (mbps && !stayThrottled) await cdp.send('Network.emulateNetworkConditions', { offline: false, latency: 0, downloadThroughput: -1, uploadThroughput: -1 });
  return { context, page, cdp, errors, ttiMs, wallMs, touch, profile, human: null };
}

/** Closes a game, keeping its video as <dir>/<name>.mp4 (re-encoded with ffmpeg if there is one) */
export async function closeGame(game, { dir = null, name = 'video' } = {}) {
  const video = game.page.video();
  await game.context.close();
  if (!video || !dir) return null;
  mkdirSync(dir, { recursive: true });
  const webm = join(dir, `${name}.webm`), mp4 = join(dir, `${name}.mp4`);
  await video.saveAs(webm).catch(() => {});
  await video.delete().catch(() => {});
  if (!existsSync(webm)) return null;
  const r = spawnSync('ffmpeg', ['-y', '-loglevel', 'error', '-i', webm, '-vf', 'scale=trunc(iw/2)*2:trunc(ih/2)*2', '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '30', '-pix_fmt', 'yuv420p', mp4], { stdio: ['ignore', 'ignore', 'inherit'] });
  if (r.status === 0 && existsSync(mp4)) { rmSync(webm, { force: true }); return mp4; }
  return webm;
}

export const stamp = () => new Date().toISOString().slice(0, 16).replace(/[:T]/g, '-');
export function writeJson(path, data) { mkdirSync(dirname(path), { recursive: true }); writeFileSync(path, JSON.stringify(data, null, 1)); }
export async function screenshot(game, path) { mkdirSync(dirname(path), { recursive: true }); await game.page.screenshot({ path }).catch(() => {}); }

// ---------------------------------------------------------------- the human driver

const STYLES = {
  fast: { speed: 2.6, minMove: 60, settle: 40, press: 50 },
  normal: { speed: 1.8, minMove: 120, settle: 90, press: 70 },
  cinematic: { speed: 1.25, minMove: 220, settle: 150, press: 80 }
};

/** A pointer that travels on a curve at a human pace and lands a little past its mark (a finger on touch profiles) */
export class Human {
  constructor(page, { touch = false, rng = Math.random, style = process.env.STYLE ?? 'fast' } = {}) {
    this.page = page; this.touch = touch; this.rng = rng; this.s = STYLES[style] ?? STYLES.fast; this.at = null; this.cdp = null;
  }

  wait(ms) { return this.page.waitForTimeout(ms); }

  async touchEvent(type, points) {
    this.cdp ||= await this.page.context().newCDPSession(this.page);
    await this.cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : points.map((p, id) => ({ x: p.x, y: p.y, id, radiusX: 8, radiusY: 8, force: 1 })) });
  }

  /** The pointer to (x, y) by a minimum-jerk stride along a slight arc; a finger only travels while it's down */
  async moveTo(x, y, { down = false } = {}) {
    if (this.touch && !down) { this.at = { x, y }; return; }
    const from = this.at ?? { x: x + 160 * (this.rng() - 0.5), y: y + 120 };
    const dx = x - from.x, dy = y - from.y, dist = Math.hypot(dx, dy);
    if (dist < 1) { this.at = { x, y }; return; }
    const ms = Math.max(this.s.minMove, 120 + (Math.sqrt(dist) * 22) / this.s.speed);
    const n = Math.max(2, Math.round(ms / 16));
    const bend = (this.rng() - 0.5) * 0.3 * dist, nx = -dy / dist, ny = dx / dist;
    for (let i = 1; i <= n; i++) {
      const u = i / n, mj = u * u * u * (10 - 15 * u + 6 * u * u);
      const arc = Math.sin(Math.PI * mj) * bend; // the bend grows with the stride, so a finger sets off toward its target
      const px = from.x + dx * mj + nx * arc, py = from.y + dy * mj + ny * arc;
      if (this.touch) await this.touchEvent('touchMove', [{ x: px, y: py }]);
      else await this.page.mouse.move(px, py);
      await this.wait(16);
    }
    this.at = { x, y };
  }

  async tap(x, y) {
    await this.moveTo(x, y);
    await this.wait(this.s.settle);
    if (this.touch) {
      await this.touchEvent('touchStart', [{ x, y }]);
      await this.wait(this.s.press);
      await this.touchEvent('touchEnd', []);
    } else {
      await this.page.mouse.down();
      await this.wait(this.s.press);
      await this.page.mouse.up();
    }
  }

  /** Presses, drags to (x2, y2) and lets go */
  async drag(x1, y1, x2, y2) {
    await this.moveTo(x1, y1);
    await this.wait(this.s.settle);
    if (this.touch) await this.touchEvent('touchStart', [{ x: x1, y: y1 }]);
    else await this.page.mouse.down();
    await this.wait(this.s.press);
    await this.moveTo(x2, y2, { down: true });
    await this.wait(this.s.settle);
    if (this.touch) await this.touchEvent('touchEnd', []);
    else await this.page.mouse.up();
  }

  /** Taps an element (a locator) somewhere inside it */
  async press(locator) {
    const box = await locator.boundingBox();
    if (!box) throw new Error('nothing to press');
    await this.tap(box.x + box.width * (0.35 + this.rng() * 0.3), box.y + box.height * (0.35 + this.rng() * 0.3));
  }
}

export function humanOf(game, opts = {}) { return (game.human ??= new Human(game.page, { touch: game.touch, ...opts })); }
