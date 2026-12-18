// npm run economy [-- --strategy casual --seeds 3]
// The campaign's pace (ai/plan_0.md, Decisions 4 and 5), played in Node from a new profile the way a player would: the next map the
// profile has open, Easy first, then Normal and Hard as the stars allow, retrying a loss once more before moving on to another battle;
// coins spent on the next hero as soon as there are enough, and that hero brought along. Reports, per battle, the stars, coins,
// unlocks and heroes so far, and in all: how many battles (and hours of play) each tower and hero took to arrive.
import { join } from 'node:path';
import { playBattle } from './headless.mjs';
import { newProfile } from '../src/save/profile.js';
import { rewardWin, recordLoss, buyHero, starsOf, unlockedTowers, mapOpen, mapStars } from '../src/meta/progress.js';
import { MAPS } from '../src/content/maps/index.js';
import { HEROES, HERO_ORDER } from '../src/content/heroes.js';
import { DIFFICULTY_ORDER } from '../src/content/economy.js';
import { RECORDINGS, writeJson, stamp } from './lib.mjs';

const args = process.argv.slice(2);
const flag = (n, d) => { const i = args.indexOf(`--${n}`); return i >= 0 ? args[i + 1] : d; };
const STRATEGY = flag('strategy', 'planner');
const SEEDS = Number(flag('seeds', 2));
const MAX_BATTLES = Number(flag('battles', 40));
const heroOrder = HERO_ORDER;

function campaign(seed) {
  const p = newProfile();
  const log = [], arrived = {};
  let minutes = 0, battles = 0, triedLast = null;
  const note = (what) => { arrived[what] ??= { battle: battles, hours: +(minutes / 60).toFixed(1) }; };
  unlockedTowers(p).forEach(note);
  while (battles < MAX_BATTLES) {
    // the next battle: the first open map and difficulty not yet won (Easy, then Normal, then Hard), skipping one just lost twice
    let pick = null;
    for (const d of DIFFICULTY_ORDER) {
      for (const m of MAPS) {
        if (!mapOpen(p, m.index) || p.stars[m.id]?.[d]) continue;
        if (d !== 'easy' && mapStars(p, m.id) < DIFFICULTY_ORDER.indexOf(d)) continue;
        if (triedLast?.key === `${m.id}:${d}` && triedLast.n >= 2) continue;
        pick = { map: m, difficulty: d };
        break;
      }
      if (pick) break;
    }
    if (!pick) break;
    const key = `${pick.map.id}:${pick.difficulty}`;
    const r = playBattle({ map: pick.map, difficulty: pick.difficulty, hero: p.hero, seed: seed * 1000 + battles, unlocked: unlockedTowers(p), strategy: STRATEGY });
    battles++;
    minutes += r.minutes;
    p.stats.played++;
    let line = `${String(battles).padStart(2)} ${pick.map.name.padEnd(20)} ${pick.difficulty.padEnd(6)} ${r.won ? 'won ' : 'lost'} (round ${r.round}/${r.rounds}, ${r.minutes.toFixed(0)} min)`;
    if (r.won) {
      const w = rewardWin(p, pick.map.id, pick.difficulty);
      triedLast = null;
      line += `  +${w.coins} coins${w.star ? ' +1★' : ''}${w.unlocked.length ? `, unlocks ${w.unlocked.join(', ')}` : ''}${w.mapOpened ? `, opens ${w.mapOpened}` : ''}`;
      w.unlocked.forEach(note);
    } else {
      recordLoss(p);
      triedLast = triedLast?.key === key ? { key, n: triedLast.n + 1 } : { key, n: 1 };
    }
    // the next hero, as soon as there are coins for it
    for (const id of heroOrder) {
      if (p.heroes.includes(id)) continue;
      if (buyHero(p, id).ok) { line += `, buys ${HEROES[id].name}`; note(`hero:${id}`); }
      break;
    }
    line += `  | ${starsOf(p)}★ ${p.coins} coins`;
    log.push(line);
  }
  return { log, arrived, stars: starsOf(p), coins: p.coins, heroes: p.heroes, battles, hours: minutes / 60 };
}

const runs = [];
for (let s = 1; s <= SEEDS; s++) {
  const c = campaign(s);
  runs.push(c);
  console.log(`\ncampaign ${s} (${STRATEGY}):\n${c.log.join('\n')}`);
  console.log(`→ ${c.stars}/15 stars, heroes ${c.heroes.join(', ')}, ${c.coins} coins left, after ${c.battles} battles (${c.hours.toFixed(1)} h of play)`);
}
console.log('\nwhen things arrive (battle number, hours of play), per campaign:');
const keys = [...new Set(runs.flatMap((r) => Object.keys(r.arrived)))];
for (const k of keys) console.log(`  ${k.padEnd(14)} ${runs.map((r) => (r.arrived[k] ? `#${r.arrived[k].battle} (${r.arrived[k].hours} h)` : 'never')).join('   ')}`);
const file = join(RECORDINGS, `economy-${stamp()}.json`);
writeJson(file, { strategy: STRATEGY, runs });
console.log(`details: ${file}`);
