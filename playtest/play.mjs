// npm run play -- [--map meadow] [--difficulty easy] [--strategy casual] [--profile laptop] [--hero nettle] [--stars N] [--rounds N]
//                 [--video] [--seed N] [--speed 3]
// Plays a battle in Chrome the way a person would (ai/plan_0.md, "Checks"): the strategy decides (the same code as the Node sims, seeing
// only what a player sees), and the human driver carries it out through the interface: towers dragged from the tray onto the map (✓
// tapped on a touch screen), towers tapped and their upgrade buttons pressed, ▶ pressed, abilities tapped, cards dismissed. Reports
// what happened, and keeps a video in recordings/ with --video. Exits 1 on a page error or a command the interface didn't carry out.
import { join } from 'node:path';
import { serveDist, launchBrowser, openGame, closeGame, humanOf, stamp, writeJson, RECORDINGS, screenshot } from './lib.mjs';
import { STRATEGIES } from './strategies/index.mjs';
import { rngOf, unlockedAt } from './headless.mjs';
import { TOWERS } from '../src/content/towers.js';
import { priceAt } from '../src/content/economy.js';

const args = process.argv.slice(2);
const flag = (n, d) => { const i = args.indexOf(`--${n}`); return i >= 0 ? args[i + 1] : d; };

/** Plays one battle; returns a report */
export async function playInBrowser({ url, browser, map = 'meadow', difficulty = 'easy', strategy = 'casual', profile = 'laptop', hero = 'nettle', stars = 15, rounds = Infinity, video = false, seed = 1, speed = 3, dir = null, log = console.log }) {
  const all = ['meadow', 'harbor', 'peaks', 'canyon', 'castle'];
  const save = {
    v: 2, coins: 0, hero, heroes: ['nettle', hero], tipsDone: true,
    // stars where they'd be: enough first wins to unlock what `stars` says, and every map open
    stars: Object.fromEntries(all.map((m, i) => [m, Object.fromEntries(['easy', 'normal', 'hard'].filter((d, j) => i * 3 + j < stars).map((d) => [d, true]))])),
    seen: { balloons: [], bosses: [] }, stats: { played: 0, wins: 0, losses: 0, pops: 0, leaked: 0, best: {} }, wins: {}
  };
  const game = await openGame(browser, url, { profile, save, video: video ? dir : null });
  const page = game.page;
  const human = humanOf(game, { rng: rngOf(seed) });
  const problems = [];
  const report = { map, difficulty, strategy, profile, hero, tti: game.ttiMs, rounds: 0, placed: 0, upgrades: 0, abilities: 0, misses: 0 };
  const api = () => page.evaluate(() => window.__game.battle());
  // home → Play → the island → the difficulty
  await human.press(page.getByRole('button', { name: /^Play$/ }));
  await human.press(page.locator(`.map-card[data-map="${map}"]`));
  await human.press(page.locator(`.diff[data-diff="${difficulty}"]`));
  await page.waitForFunction(() => window.__game.battle(), null, { timeout: 20000 });
  await page.waitForTimeout(600);
  // faster: the speed button, pressed like a person would
  for (let i = 1; i < speed; i++) await human.press(page.locator('.hud-top .hbtn').first());
  const decide = STRATEGIES[strategy];
  const g = { rng: rngOf(seed * 7 + 3), opts: {}, obs: null, queue: [], spotCache: {} };
  g.spots = (k) => g.spotCache[k] ?? [];
  // one command a decision, then decide again on what the screen shows after it (the strategy stops spending when one is refused)
  g.act = (c) => { if (g.queue.length) return { ok: false }; g.queue.push(c); return { ok: true }; };
  g.refresh = () => {};
  const unlocked = unlockedAt(stars);
  let lastDecide = 0;
  const t0 = Date.now();
  for (;;) {
    const a = await api();
    if (!a) break;
    const o = a.obs;
    if (o.phase === 'won' || o.phase === 'lost') { report.result = o.phase; report.round = o.round; report.lives = o.lives; break; }
    if (o.round > rounds && o.phase === 'build') { report.result = 'stopped'; report.round = o.round; break; }
    if (Date.now() - t0 > 40 * 60 * 1000) { report.result = 'timeout'; break; }
    // a card or the result over the battle: dismiss it as a player would
    const card = page.locator('.overlay[data-name="card"] button');
    if (await card.isVisible().catch(() => false)) { await human.press(card); continue; }
    if (o.phase === 'wave' && Date.now() - lastDecide < 1500) { await page.waitForTimeout(250); continue; }
    lastDecide = Date.now();
    // decide, with the spots the player can see
    g.obs = o;
    for (const k of [...unlocked, 'hero']) g.spotCache[k] = await page.evaluate((kk) => window.__game.battle().spots(kk), k);
    g.queue = [];
    decide(g);
    for (const c of g.queue) {
      const ok = await carryOut(c);
      if (!ok) { report.misses++; if (process.env.VERBOSE) log(`  missed ${JSON.stringify(c)} (round ${o.round}, cash ${o.cash})`); }
    }
    report.rounds = o.round;
  }

  async function carryOut(c) {
    const before = await api();
    const b = before.obs;
    if (c.t === 'start') {
      if (b.phase !== 'build') return true;
      await human.press(page.locator('.start'));
      await page.waitForTimeout(150);
      return (await api()).obs.phase !== 'build';
    }
    if (c.t === 'place' || c.t === 'hero') {
      const kind = c.t === 'hero' ? 'hero' : c.kind;
      if (kind !== 'hero' && b.cash < priceAt(TOWERS[kind].cost, difficulty)) return false;
      const btn = kind === 'hero' ? page.locator('.tbtn.hero') : page.locator(`.tbtn[data-kind="${kind}"]`);
      const say = (m) => { if (process.env.VERBOSE) log(`  ${kind}: ${m}`); return false; };
      if (!(await btn.isVisible().catch(() => false))) return say('no tray button');
      await btn.scrollIntoViewIfNeeded().catch(() => {});
      const box = await btn.boundingBox();
      const at = await page.evaluate(([x, z]) => window.__game.battle().screenOf(x, undefined, z), [c.x, c.z]);
      if (!box || !at) return say(`no ${box ? 'screen point' : 'button box'}`);
      const lift = game.touch ? 60 : 0;
      await human.drag(box.x + box.width / 2, box.y + box.height / 2, at.x, at.y + lift);
      if (process.env.VERBOSE) {
        const why = await page.evaluate(([k, x, z]) => window.__game.battle().whyNot(k, x, z), [kind, c.x, c.z]);
        if (why) log(`  drop at ${at.x.toFixed(0)},${at.y.toFixed(0)}: ${why}`);
      }
      if (game.touch) {
        const yes = page.locator('.confirm .yes');
        if (await yes.isVisible().catch(() => false)) {
          if (await yes.isDisabled()) { await human.press(page.locator('.confirm .no')); return say(`✓ disabled at ${at.x | 0},${at.y | 0}: ${await page.evaluate(([k, x, z]) => window.__game.battle().whyNot(k, x, z), [kind, c.x, c.z])}`); }
          await human.press(yes);
        }
      }
      await page.waitForTimeout(120);
      const after = (await api()).obs;
      const ok = kind === 'hero' ? !!after.hero : after.towers.length > b.towers.length;
      if (ok) report.placed++;
      else say(`not placed: ${JSON.stringify(await page.evaluate(() => { const i = window.__app.battle.input; return { placing: i.placing && { x: i.placing.x, z: i.placing.z, ok: i.placing.ok, shown: i.placing.shown, why: i.placing.why }, confirm: !document.querySelector('.confirm')?.hidden, said: document.querySelector('.say:not([hidden])')?.textContent }; }))}`);
      return ok;
    }
    if (c.t === 'upgrade') {
      const t = b.towers.find((x) => x.id === c.id);
      if (!t) return false;
      const at = await page.evaluate(([x, y, z]) => window.__game.battle().screenOf(x, y + 0.8, z), [t.x, t.y, t.z]);
      if (!at) return false;
      await human.tap(at.x, at.y);
      await page.waitForTimeout(120);
      const sel = (await api()).selected;
      if (sel !== c.id) { await page.keyboard.press('Escape').catch(() => {}); return false; }
      const btn = c.branch && t.level === 3 ? page.locator(`.sel .up.br-${c.branch}`) : page.locator('.sel .up').first();
      if (!(await btn.isVisible().catch(() => false)) || (await btn.isDisabled())) { await human.press(page.locator('.sel .x')); return false; }
      await human.press(btn);
      await page.waitForTimeout(100);
      const after = (await api()).obs.towers.find((x) => x.id === c.id);
      if (await page.locator('.sel .x').isVisible().catch(() => false)) await human.press(page.locator('.sel .x'));
      const ok = after && after.level > t.level;
      if (ok) report.upgrades++;
      return ok;
    }
    if (c.t === 'ability') {
      const btn = page.locator('.abtn').nth(c.i);
      if (!(await btn.isVisible().catch(() => false))) return false;
      await human.press(btn);
      report.abilities++;
      return true;
    }
    return true;
  }

  if (dir) await screenshot(game, join(dir, `${map}-${difficulty}-${profile}-end.png`));
  report.minutes = ((Date.now() - t0) / 60000).toFixed(1);
  report.errors = game.errors.slice(0, 5);
  problems.push(...game.errors);
  report.video = await closeGame(game, { dir: video ? dir : null, name: `${map}-${difficulty}-${strategy}-${profile}` });
  log(`play: ${map} ${difficulty} ${strategy} on ${profile}: ${report.result} at round ${report.round ?? report.rounds} (lives ${report.lives ?? '?'}), ${report.placed} placed, ${report.upgrades} upgrades, ${report.abilities} abilities, ${report.misses} misses, ${report.minutes} min${report.video ? `, video ${report.video}` : ''}${problems.length ? `, ${problems.length} page errors: ${problems[0]}` : ''}`);
  return report;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const server = await serveDist();
  const browser = await launchBrowser();
  const dir = join(RECORDINGS, `play-${stamp()}`);
  console.log(`play: ${browser.gpu} GPU (${browser.renderer})`);
  const r = await playInBrowser({
    url: server.url, browser, dir, map: flag('map', 'meadow'), difficulty: flag('difficulty', 'easy'), strategy: flag('strategy', 'casual'),
    profile: flag('profile', 'laptop'), hero: flag('hero', 'nettle'), stars: Number(flag('stars', 15)), rounds: Number(flag('rounds', Infinity)),
    video: args.includes('--video'), seed: Number(flag('seed', 1)), speed: Number(flag('speed', 3))
  });
  writeJson(join(dir, 'report.json'), r);
  await browser.close();
  await server.close();
  if (r.errors.length || r.misses > Math.max(3, (r.placed + r.upgrades) * 0.2)) process.exitCode = 1;
}

