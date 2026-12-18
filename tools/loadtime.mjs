// npm run loadtime: time to interactive (CLAUDE.md "Spec" 1), from navigation until the home page answers (the page's own
// 'pop:interactive' mark, after its first frames are drawn), from a cold cache, served as Cloudflare would (brotli). RUNS cold loads
// (default 5) a profile, the median reported:
//   laptop       no throttling                                   warn above 1 s, fail above 3 s
//   phone        the mid phone: CPU 4× slower, 50 Mbps, 40 ms     warn above 2 s, fail above 3 s
//   slow-phone   CPU 4× slower, "Fast 4G" (9 Mbps, 170 ms)        warn above 3 s, fail above 4 s (the Spec's maximum)
// SW=1 draws in SwiftShader (the default is the machine's GPU). Writes recordings/loadtime-<date>.json. Run it alone: other Chromes on
// the same PC skew the timings.
import { join } from 'node:path';
import { serveDist, launchBrowser, openGame, stamp, writeJson, RECORDINGS } from '../playtest/lib.mjs';

const RUNS = Number(process.env.RUNS ?? 5);
const LIMITS = { laptop: { warn: 1000, fail: 3000 }, phone: { warn: 2000, fail: 3000 }, 'slow-phone': { warn: 3000, fail: 4000 } };
const profiles = (process.env.PROFILES ?? Object.keys(LIMITS).join(',')).split(',');
const server = await serveDist();
const browser = await launchBrowser();
console.log(`loadtime: ${RUNS} cold loads per profile, ${browser.gpu} GPU (${browser.renderer})`);
const rows = [];
let failed = false, warned = false;
for (const profile of profiles) {
  const runs = [];
  for (let k = 0; k < RUNS; k++) {
    const game = await openGame(browser, server.url, { profile, timeout: 30000 });
    const t = await game.page.evaluate(() => ({
      tier: window.__game.tier?.(),
      bytes: performance.getEntriesByType('resource').reduce((a, r) => a + (r.transferSize || 0), 0) + (performance.getEntriesByType('navigation')[0]?.transferSize || 0)
    }));
    runs.push({ tti: game.ttiMs, wall: game.wallMs, kb: Math.round(t.bytes / 1024), tier: t.tier, errors: game.errors.length });
    await game.context.close();
  }
  const sorted = runs.map((r) => r.tti).sort((a, b) => a - b);
  const median = sorted[sorted.length >> 1];
  const lim = LIMITS[profile] ?? { warn: 2000, fail: 3000 };
  const verdict = median > lim.fail ? 'FAIL' : median > lim.warn ? 'warn' : 'ok';
  if (verdict === 'FAIL') failed = true;
  if (verdict === 'warn') warned = true;
  const errors = runs.reduce((a, r) => a + r.errors, 0);
  rows.push({ profile, median, verdict, limits: lim, runs });
  console.log(`${profile.padEnd(10)} interactive in ${String(median).padStart(5)} ms (median of ${RUNS}: ${sorted.join(', ')}; ${runs[0].kb} KB over the wire before interactive; tier ${runs[0].tier})  ${verdict}${verdict !== 'ok' ? ` (warn > ${lim.warn} ms, fail > ${lim.fail} ms)` : ''}${errors ? `  ${errors} page errors` : ''}`);
}
await browser.close();
await server.close();
writeJson(join(RECORDINGS, `loadtime-${stamp()}.json`), { renderer: browser.renderer, gpu: browser.gpu, rows });
console.log(`loadtime: ${failed ? 'FAIL' : warned ? 'ok, with warnings' : 'ok'}`);
if (failed) process.exitCode = 1;
