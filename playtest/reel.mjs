// npm run reel [-- --map castle --difficulty easy --profile desktop --rounds 6]
// A short video to watch (ai/plan_0.md, "Checks"): a battle played through the interface at a person's pace (the human driver's
// "cinematic" style: slower strides, longer looks) at 1× speed, from the start for a few rounds. Kept as recordings/reel-<date>/*.mp4
// (not committed). The same player as npm run play, which is for checking; this is for seeing how it feels.
import { join } from 'node:path';
import { serveDist, launchBrowser, stamp, RECORDINGS } from './lib.mjs';

const args = process.argv.slice(2);
const flag = (n, d) => { const i = args.indexOf(`--${n}`); return i >= 0 ? args[i + 1] : d; };
process.env.STYLE ??= 'cinematic';
const { playInBrowser } = await import('./play.mjs');
const server = await serveDist();
const browser = await launchBrowser();
const dir = join(RECORDINGS, `reel-${stamp()}`);
const r = await playInBrowser({
  url: server.url, browser, dir, video: true, speed: 1,
  map: flag('map', 'meadow'), difficulty: flag('difficulty', 'easy'), strategy: flag('strategy', 'casual'), profile: flag('profile', 'desktop'),
  hero: flag('hero', 'nettle'), stars: Number(flag('stars', 4)), rounds: Number(flag('rounds', 6)), seed: Number(flag('seed', 3))
});
await browser.close();
await server.close();
console.log(r.video ? `reel: ${r.video}` : 'reel: no video was kept');
if (r.errors.length) process.exitCode = 1;
