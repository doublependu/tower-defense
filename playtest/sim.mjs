// npm run sim -- <strategy> <map> <difficulty> [--seeds N] [--hero id] [--stars N] [--main kind]: battles in Node, with a report.
import { playBattle } from './headless.mjs';

const args = process.argv.slice(2);
const flag = (n, d) => { const i = args.indexOf(`--${n}`); return i >= 0 ? args[i + 1] : d; };
const pos = args.filter((a, i) => !a.startsWith('--') && !(i > 0 && args[i - 1].startsWith('--')));
const [strategy = 'casual', map = 'meadow', difficulty = 'normal'] = pos;
const seeds = Number(flag('seeds', 5));
const hero = flag('hero', 'nettle');
const stars = Number(flag('stars', 15));
const main = flag('main', null);
let wins = 0;
for (let s = 1; s <= seeds; s++) {
  const r = playBattle({ map, difficulty, strategy, seed: s, hero, stars, opts: { main } });
  if (r.won) wins++;
  console.log(`${strategy} ${map} ${difficulty} seed ${s}: ${r.won ? 'WON ' : 'lost'} round ${r.round}/${r.rounds} lives ${r.lives}/${r.startLives} ${r.minutes.toFixed(1)} min (sim ${r.ms.toFixed(0)} ms) hero L${r.heroLevel}${r.bossLeft != null ? ` boss left ${(r.bossLeft * 100).toFixed(0)}%` : ''} worst leak ${r.worstLeak} towers ${r.towers.join(' ')}`);
}
console.log(`${wins}/${seeds} won`);
