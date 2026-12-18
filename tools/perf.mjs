// npm run perf: frame times at each graphics level, in three conditions: the machine's GPU, the CPU slowed 4× (an entry phone's CPU),
// and drawn in software (SwiftShader, a stand-in for the weakest integrated GPUs). In each: the home island at rest, and a busy battle
// (Cloudtop Castle with sixteen towers, the hero and 150 tough balloons on the paths, at 3× speed). p95 should stay under 33 ms where a
// level is meant to run (CLAUDE.md "Spec" 2). Also what the GPU draws (calls, triangles), the pixel-ratio scale the governor settled
// on, and the JS heap. Writes recordings/perf-<date>.json.
//   LEVELS=low,high CONDITIONS=gpu:1,software:1 npm run perf
// Run it alone: other Chromes on the same PC skew the timings.
import { join } from 'node:path';
import { serveDist, launchBrowser, openGame, stamp, writeJson, RECORDINGS } from '../playtest/lib.mjs';

const LEVELS = (process.env.LEVELS ?? 'low,medium,high').split(',');
const CONDITIONS = (process.env.CONDITIONS ?? 'gpu:1,gpu:4,software:1').split(',').map((c) => { const [g, x] = c.split(':'); return [g, Number(x || 1)]; });
const PROFILE = process.env.PROFILE ?? 'laptop';

/** rAF gaps over ms, measured in the page */
const frames = (page, ms) => page.evaluate((ms) => new Promise((done) => {
  const gaps = [];
  let last = performance.now();
  const end = last + ms;
  const step = (t) => { gaps.push(t - last); last = t; if (t < end) requestAnimationFrame(step); else done(gaps); };
  requestAnimationFrame(step);
}), ms);

const summary = (gaps) => {
  const s = gaps.slice(2).sort((a, b) => a - b);
  if (!s.length) return { fps: 0, p50: 0, p95: 0, long: 0 };
  const q = (p) => s[Math.min(s.length - 1, Math.floor(s.length * p))];
  return { fps: Math.round(1000 / (s.reduce((a, b) => a + b, 0) / s.length)), p50: +q(0.5).toFixed(1), p95: +q(0.95).toFixed(1), long: s.filter((x) => x > 50).length };
};

// a player who has seen every balloon and boss (no cards pause the busy battle) and done the tips
const SEEN = {
  v: 2, coins: 0, hero: 'nettle', heroes: ['nettle'], tipsDone: true, stars: {}, wins: {},
  seen: { balloons: ['puff', 'zip', 'bunch', 'rubber', 'mist', 'foil', 'frost', 'patch', 'basket', 'zeppelin'], bosses: ['gasbag', 'kraken', 'snowglobe', 'cinder', 'monarch'] },
  stats: { played: 1, wins: 0, losses: 0, pops: 0, leaked: 0, best: {} }
};
const server = await serveDist();
const rows = [];
const fmt = (x) => `p95 ${String(x.p95).padStart(5)} ms ${String(x.fps).padStart(3)} fps`;
for (const [gpu, cpu] of CONDITIONS) {
  const browser = await launchBrowser({ gpu: gpu === 'software' ? 'software' : 'auto' });
  console.log(`${gpu} ×${cpu}: ${browser.renderer}`);
  for (const level of LEVELS) {
    const game = await openGame(browser, server.url, { profile: PROFILE, settings: { graphics: level, sound: false }, save: SEEN });
    const page = game.page;
    try {
      if (cpu > 1) await game.cdp.send('Emulation.setCPUThrottlingRate', { rate: cpu });
      await page.waitForTimeout(800);
      const home = summary(await frames(page, 2500));
      // a busy battle: towers everywhere, round 25 on the paths
      await page.evaluate(() => window.__game.start('castle', 'hard'));
      await page.waitForFunction(() => window.__game.battle(), null, { timeout: 30000 });
      await page.evaluate(() => {
        const ctl = window.__app.battle, b = ctl.battle;
        b.cash = 1e6;
        const hs = b.spots('hero')[0];
        if (hs) b.cmd({ t: 'hero', x: hs.x, z: hs.z });
        const kinds = ['quill', 'pinwheel', 'catapult', 'hive', 'tesla', 'frost', 'harpoon', 'sun'];
        for (let i = 0; i < 16; i++) {
          const k = kinds[i % kinds.length], s = b.spots(k)[0];
          if (!s) continue;
          const r = b.cmd({ t: 'place', kind: k, x: s.x, z: s.z });
          if (r.ok) for (let u = 0; u < (i % 4) + 1; u++) b.cmd({ t: 'upgrade', id: r.id, branch: i % 2 ? 'a' : 'b' });
        }
        // a crowd that lasts: 150 tough balloons of every kind spread along the paths (a round's crowd pops too fast to measure)
        const types = ['puff', 'zip', 'rubber', 'foil', 'frost', 'patch', 'mist', 'bunch'];
        b.lives = 1e9;
        for (let i = 0; i < 150; i++) { const p = i % b.tracks.length; b.spawnBalloon(types[i % 8], p, (i * 0.7) % (b.tracks[p].length - 2), 40); }
        ctl.start();
        ctl.speedIdx = 2;
      });
      await page.waitForTimeout(4000);
      const busy = summary(await frames(page, 4000));
      const info = await page.evaluate(() => ({ ...window.__game.frame(), balloons: window.__game.battle()?.obs.balloons, paused: window.__game.battle()?.paused, overlays: window.__game.overlays(), heap: Math.round((performance.memory?.usedJSHeapSize ?? 0) / 1048576), tier: window.__game.tier() }));
      if (info.paused || info.overlays.length) console.log(`  (the battle was paused or covered: ${info.overlays.join(', ')})`);
      rows.push({ gpu, cpu, level, renderer: browser.renderer, home, busy, info, errors: game.errors.slice(0, 3) });
      const verdict = busy.p95 > 33 ? '  over 33 ms' : '';
      console.log(`  ${level.padEnd(6)} home ${fmt(home)} | battle ${fmt(busy)} (${info.balloons} balloons, ${info.calls} calls, ${Math.round(info.tris / 1000)}k tris, scale ${info.scale?.toFixed?.(2)}, heap ${info.heap} MB)${verdict}${game.errors.length ? `  errors: ${game.errors[0]}` : ''}`);
    } catch (e) {
      console.log(`  ${level}: ${e.message.split('\n')[0]}`);
      rows.push({ gpu, cpu, level, error: e.message });
    }
    await game.context.close();
  }
  await browser.close();
}
await server.close();
writeJson(join(RECORDINGS, `perf-${stamp()}.json`), rows);
