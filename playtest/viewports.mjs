// npm run viewports [-- --shots]
// Every screen at every profile (ai/plan_0.md, "Checks"): the home page, the islands, the Hero Hall, Settings and a battle with towers,
// the selected panel and the pause menu open. For each it checks that nothing important is off screen or under something else, that
// the page doesn't scroll, that the map fits inside the space the interface leaves, and that a phone turned mid-battle (portrait →
// landscape → portrait) keeps the battle going with the camera refit and no stuck zoom. Screenshots go to recordings/ with --shots.
import { join } from 'node:path';
import { serveDist, launchBrowser, openGame, closeGame, stamp, screenshot, RECORDINGS, writeJson } from './lib.mjs';

const args = process.argv.slice(2);
const SHOTS = args.includes('--shots');
const only = args.includes('--profile') ? [args[args.indexOf('--profile') + 1]] : null;
const PROFILE_LIST = only ?? ['desktop', 'laptop', 'phone', 'phone-landscape', 'small-phone', 'small-landscape', 'tablet', 'tablet-landscape', 'ultrawide'];
const dir = join(RECORDINGS, `viewports-${stamp()}`);

/** What's wrong with the page as it stands: clipped controls, overlaps, a scrolled page */
async function audit(page, where) {
  return page.evaluate((where) => {
    const out = [];
    const vw = innerWidth, vh = innerHeight;
    if (document.scrollingElement.scrollTop || document.scrollingElement.scrollLeft || document.scrollingElement.scrollHeight > vh + 1 || document.scrollingElement.scrollWidth > vw + 1) out.push(`${where}: the page scrolls`);
    // every visible button, wholly on screen and not covered at its middle
    const top = [...document.querySelectorAll('#overlay-root .overlay')].pop();
    const scope = top ?? document;
    for (const el of scope.querySelectorAll('button, a[href]')) {
      const r = el.getBoundingClientRect();
      if (!r.width || !r.height || getComputedStyle(el).visibility === 'hidden') continue;
      // inside a scrolling panel is fine (it scrolls); find the panel
      let scroller = el.parentElement;
      while (scroller && scroller !== document.body && !/(auto|scroll)/.test(getComputedStyle(scroller).overflowY + getComputedStyle(scroller).overflowX)) scroller = scroller.parentElement;
      const inPanel = scroller && scroller !== document.body;
      const box = inPanel ? scroller.getBoundingClientRect() : { left: 0, top: 0, right: vw, bottom: vh };
      if (r.bottom < box.top || r.top > box.bottom || r.right < box.left || r.left > box.right) continue; // scrolled out of its panel
      const label = (el.textContent || el.getAttribute('aria-label') || el.className).trim().slice(0, 30);
      // in a scrolling panel, the panel has to be on screen (the control can be scrolled to); otherwise the control itself
      const on = inPanel ? box : r;
      if (on.left < -1 || on.top < -1 || on.right > vw + 1 || on.bottom > vh + 1) { out.push(`${where}: "${label}" is off screen (${r.left | 0},${r.top | 0} ${r.width | 0}×${r.height | 0})`); continue; }
      const cx = Math.min(vw - 1, Math.max(0, (Math.max(r.left, box.left) + Math.min(r.right, box.right)) / 2));
      const cy = Math.min(vh - 1, Math.max(0, (Math.max(r.top, box.top) + Math.min(r.bottom, box.bottom)) / 2));
      const hit = document.elementFromPoint(cx, cy);
      if (hit && hit !== el && !el.contains(hit) && !hit.contains(el)) out.push(`${where}: "${label}" is under ${hit.tagName.toLowerCase()}.${String(hit.className).split(' ')[0]}`);
      if (Math.min(r.width, r.height) < 28 && matchMedia('(pointer: coarse)').matches) out.push(`${where}: "${label}" is small for a finger (${r.width | 0}×${r.height | 0})`);
    }
    return out;
  }, where);
}

async function check(browser, url, profile) {
  const problems = [];
  const game = await openGame(browser, url, { profile, save: { v: 2, coins: 900, hero: 'nettle', heroes: ['nettle'], tipsDone: true, stars: { meadow: { easy: true, normal: true }, harbor: { easy: true } }, seen: { balloons: ['puff', 'zip', 'bunch'], bosses: [] }, stats: { played: 3, wins: 3, losses: 0, pops: 900, leaked: 0, best: {} }, wins: {} } });
  const page = game.page;
  const shot = async (name) => { if (SHOTS) await screenshot(game, join(dir, `${profile}-${name}.png`)); };
  const step = async (name, fn) => {
    try { await fn(); await page.waitForTimeout(350); problems.push(...await audit(page, name)); await shot(name); }
    catch (e) { problems.push(`${name}: ${e.message.split('\n')[0]}`); }
  };
  const close = () => page.locator('#overlay-root .overlay').last().locator('.close, .back').first().click();
  await step('home', async () => {});
  await step('islands', async () => { await page.getByRole('button', { name: /^Play$/ }).click(); });
  await step('difficulty', async () => { await page.locator('.map-card[data-map="meadow"]').click(); });
  // back home the way a fresh visit starts (the profile stays seeded)
  const home = async () => { await page.reload({ waitUntil: 'commit' }); await page.waitForFunction(() => window.__game?.tti?.(), null, { timeout: 30000 }); await page.waitForTimeout(300); };
  await home();
  await step('heroes', async () => { await page.getByRole('button', { name: /Heroes/ }).first().click(); });
  await home();
  await step('settings', async () => { await page.getByRole('button', { name: /^Settings$/ }).first().click(); });
  await home();
  // a battle with a few towers
  await page.evaluate(() => window.__game.start('meadow', 'easy'));
  await page.waitForFunction(() => window.__game.battle(), null, { timeout: 20000 });
  await page.waitForTimeout(500);
  await step('battle', async () => {
    await page.evaluate(() => {
      const api = window.__game.battle();
      for (const k of ['quill', 'pinwheel', 'quill']) { const s = api.spots(k)[0]; if (s) window.__app.battle.cmd({ t: 'place', kind: k, x: s.x, z: s.z }); }
    });
  });
  // the map should fit inside what the interface leaves (each path end on screen, outside the HUD)
  const fit = await page.evaluate(() => {
    const api = window.__game.battle();
    const ins = api.insets;
    const out = [];
    for (const p of window.__app.battle.battle.tracks) {
      for (const d of [0.5, p.length - 0.5]) {
        const i = p.index(d), s = api.screenOf(p.xs[i], p.ys?.[i] ?? 0, p.zs[i]);
        if (!s || s.x < ins.left - 8 || s.x > innerWidth - ins.right + 8 || s.y < ins.top - 8 || s.y > innerHeight - ins.bottom + 8) out.push(`a path end at ${s ? `${s.x | 0},${s.y | 0}` : 'behind the camera'} is outside the free area ${JSON.stringify(ins)}`);
      }
    }
    return out;
  });
  problems.push(...fit.map((f) => `battle: ${f}`));
  await step('selected', async () => { await page.evaluate(() => window.__app.battle.select(window.__app.battle.battle.towers[0].id)); });
  await step('placing', async () => { await page.evaluate(() => window.__app.battle.select(null)); await page.keyboard.press('1'); });
  await page.keyboard.press('Escape');
  await step('pause', async () => { await page.locator('.hud-top button[aria-label="Pause"]').click(); });
  await page.evaluate(() => window.__app.ui.closeAll());
  await page.evaluate(() => window.__app.battle.resume());
  // a phone turned mid-battle: the battle keeps going, the camera refits, the page doesn't zoom or scroll
  if (game.touch) {
    const { width: w, height: hgt } = page.viewportSize();
    await page.evaluate(() => window.__app.battle.start());
    const before = await page.evaluate(() => window.__game.battle().obs.time);
    for (const [vw, vh, name] of [[hgt, w, 'turned'], [w, hgt, 'turned-back']]) {
      await page.setViewportSize({ width: vw, height: vh });
      await page.waitForTimeout(700);
      const st = await page.evaluate(() => ({ scale: visualViewport.scale, w: innerWidth, h: innerHeight, cw: document.querySelector('canvas').clientWidth, ch: document.querySelector('canvas').clientHeight, phase: window.__game.battle()?.obs.phase }));
      if (Math.abs(st.scale - 1) > 0.01) problems.push(`${name}: the page is zoomed (${st.scale})`);
      if (Math.abs(st.cw - st.w) > 2 || Math.abs(st.ch - st.h) > 2) problems.push(`${name}: the canvas is ${st.cw}×${st.ch} on a ${st.w}×${st.h} screen`);
      if (!st.phase) problems.push(`${name}: the battle is gone`);
      problems.push(...await audit(page, name));
      await shot(name);
    }
    const after = await page.evaluate(() => window.__game.battle().obs.time);
    if (!(after > before)) problems.push(`turning: the battle stopped (time ${before} → ${after})`);
  }
  problems.push(...game.errors.map((e) => `page error: ${e}`));
  await closeGame(game);
  return problems;
}

const server = await serveDist();
const browser = await launchBrowser();
console.log(`viewports: ${browser.gpu} GPU (${browser.renderer})`);
const report = {};
let bad = 0;
for (const profile of PROFILE_LIST) {
  const problems = [...new Set(await check(browser, server.url, profile))];
  report[profile] = problems;
  bad += problems.length;
  console.log(`${problems.length ? '✗' : '✓'} ${profile}${problems.length ? `\n    ${problems.slice(0, 12).join('\n    ')}${problems.length > 12 ? `\n    … ${problems.length - 12} more` : ''}` : ''}`);
}
writeJson(join(dir, 'report.json'), report);
console.log(`\n${PROFILE_LIST.length - Object.values(report).filter((p) => p.length).length}/${PROFILE_LIST.length} profiles clean${SHOTS ? `; screenshots in ${dir}` : ''}`);
await browser.close();
await server.close();
if (bad) process.exitCode = 1;
