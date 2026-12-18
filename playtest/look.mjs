// npm run look [-- --levels low,medium,high --profile laptop --maps meadow,peaks]
// Screenshots to look at (ai/plan_0.md, "Checks"): the home island, the Hero Hall, and every map in a battle with a few towers, the
// hero and balloons on the paths, at each graphics level. Into recordings/look-<date>/, one PNG each. Reports page errors.
import { join } from 'node:path';
import { serveDist, launchBrowser, openGame, screenshot, stamp, RECORDINGS } from './lib.mjs';
import { MAPS } from '../src/content/maps/index.js';

const args = process.argv.slice(2);
const flag = (n, d) => { const i = args.indexOf(`--${n}`); return i >= 0 ? args[i + 1] : d; };
const LEVELS = flag('levels', 'low,medium,high').split(',');
const PROFILE = flag('profile', 'laptop');
const MAP_IDS = flag('maps', MAPS.map((m) => m.id).join(',')).split(',');
const dir = join(RECORDINGS, `look-${stamp()}`);
const ALL_SEEN = {
  v: 2, coins: 3000, hero: 'nettle', heroes: ['nettle', 'gale', 'ember'], tipsDone: true, wins: {},
  stars: Object.fromEntries(MAPS.map((m) => [m.id, { easy: true, normal: true, hard: true }])),
  seen: { balloons: ['puff', 'zip', 'bunch', 'rubber', 'mist', 'foil', 'frost', 'patch', 'basket', 'zeppelin'], bosses: ['gasbag', 'kraken', 'snowglobe', 'cinder', 'monarch'] },
  stats: { played: 10, wins: 10, losses: 0, pops: 5000, leaked: 0, best: {} }
};

const server = await serveDist();
const browser = await launchBrowser();
console.log(`look: ${browser.gpu} GPU (${browser.renderer}), ${PROFILE}, into ${dir}`);
let errors = 0;
for (const level of LEVELS) {
  const game = await openGame(browser, server.url, { profile: PROFILE, settings: { graphics: level }, save: ALL_SEEN });
  const page = game.page;
  await page.waitForTimeout(800);
  await screenshot(game, join(dir, `${level}-home.png`));
  await page.getByRole('button', { name: /Heroes/ }).first().click();
  await page.waitForTimeout(900);
  await screenshot(game, join(dir, `${level}-heroes.png`));
  for (const id of MAP_IDS) {
    await page.evaluate(() => { window.__app.battle?.quit?.(); window.__app.ui.closeAll(); });
    await page.evaluate((id) => window.__game.start(id, 'hard'), id);
    await page.waitForFunction(() => window.__game.battle(), null, { timeout: 30000 });
    await page.evaluate(() => {
      const ctl = window.__app.battle, b = ctl.battle;
      b.cash = 1e5;
      const hs = b.spots('hero')[0];
      if (hs) b.cmd({ t: 'hero', x: hs.x, z: hs.z });
      const kinds = ['quill', 'pinwheel', 'catapult', 'hive', 'tesla', 'frost', 'harpoon', 'sun', 'mill', 'lantern'];
      kinds.forEach((k, i) => {
        const s = b.spots(k)[i % 3];
        if (!s) return;
        const r = b.cmd({ t: 'place', kind: k, x: s.x, z: s.z });
        if (r.ok) for (let u = 0; u < (i % 5); u++) b.cmd({ t: 'upgrade', id: r.id, branch: i % 2 ? 'a' : 'b' });
      });
      b.round = 20;
      ctl.start();
    });
    await page.waitForTimeout(5000);
    await screenshot(game, join(dir, `${level}-${id}.png`));
  }
  if (game.errors.length) { errors += game.errors.length; console.log(`  ${level}: ${game.errors.slice(0, 3).join(' | ')}`); }
  await game.context.close();
  console.log(`  ${level}: home, heroes and ${MAP_IDS.length} maps`);
}
await browser.close();
await server.close();
console.log(`look: ${errors ? `${errors} page errors` : 'no page errors'}; screenshots in ${dir}`);
if (errors) process.exitCode = 1;
