// npm run balance [-- --seeds N] [--only easy|normal|hard|heroes|towers]: the balance targets of ai/plan_0.md ("The balance targets,
// first pass"), checked with the scripted players in Node. Prints each row with its target and ✓ or ✗, and a summary; exits 1 if a
// target is missed and --strict is given. Results go to recordings/balance-<date>.json (not committed).
import { mkdirSync, writeFileSync } from 'node:fs';
import { playBattle, MAPS } from './headless.mjs';
import { HERO_ORDER } from '../src/content/heroes.js';
import { TOWER_ORDER } from '../src/content/towers.js';

const args = process.argv.slice(2);
const flag = (n, d) => { const i = args.indexOf(`--${n}`); return i >= 0 ? args[i + 1] : d; };
const SEEDS = Number(flag('seeds', 10));
const only = flag('only', null);
const strict = args.includes('--strict');
// the stars a player would have when they first try a map: maps open in order; Hard comes after most Normals
const STARS = { easy: (i) => i, normal: (i) => 1 + i * 2, hard: (i) => Math.min(15, 6 + i * 2) };

const rows = [];
const all = [];
let missed = 0;
const pct = (n, d) => (d ? Math.round((100 * n) / d) : 0);

function run(label, cfg, seeds = SEEDS) {
  const res = [];
  for (let s = 1; s <= seeds; s++) res.push(playBattle({ ...cfg, seed: 1000 + s }));
  all.push(...res.map((r) => ({ label, ...r, damage: undefined })));
  return res;
}

function row(label, value, ok, target, extra = '') {
  rows.push({ label, value, ok, target });
  if (!ok) missed++;
  console.log(`${ok ? '✓' : '✗'} ${label.padEnd(42)} ${String(value).padStart(6)}   target ${target}${extra ? `   ${extra}` : ''}`);
}

const winRate = (res) => pct(res.filter((r) => r.won).length, res.length);
const mins = (res) => (res.reduce((a, r) => a + r.minutes, 0) / res.length).toFixed(1);
const t0 = Date.now();

if (!only || only === 'easy') {
  const nov = run('novice meadow easy', { map: 'meadow', difficulty: 'easy', strategy: 'novice', stars: 0 });
  row('Map 1 Easy: Novice wins', `${winRate(nov)}%`, winRate(nov) >= 70, '≥ 70%', `${mins(nov)} min`);
  const cas = run('casual meadow easy', { map: 'meadow', difficulty: 'easy', strategy: 'casual', stars: 0 });
  row('Map 1 Easy: Casual wins', `${winRate(cas)}%`, winRate(cas) >= 95, '≥ 95%', `${mins(cas)} min`);
  for (const m of MAPS.slice(1)) {
    const r = run(`casual ${m.id} easy`, { map: m.id, difficulty: 'easy', strategy: 'casual', stars: STARS.easy(m.index) + 1 });
    row(`${m.name} Easy: Casual wins`, `${winRate(r)}%`, winRate(r) >= 80, '≥ 80%', `${mins(r)} min`);
  }
}

const spikes = [];
if (!only || only === 'normal') {
  for (const m of MAPS) {
    const stars = STARS.normal(m.index);
    const cas = run(`casual ${m.id} normal`, { map: m.id, difficulty: 'normal', strategy: 'casual', stars });
    const pl = run(`planner ${m.id} normal`, { map: m.id, difficulty: 'normal', strategy: 'planner', stars });
    row(`${m.name} Normal (${stars}★): Casual wins`, `${winRate(cas)}%`, winRate(cas) >= 50 && winRate(cas) <= 80, '50–80%', `${mins(cas)} min`);
    row(`${m.name} Normal (${stars}★): Planner wins`, `${winRate(pl)}%`, winRate(pl) >= 95, '≥ 95%', `${mins(pl)} min`);
    for (const r of cas) spikes.push(r.worstLeak / r.startLives);
  }
  const worst = Math.max(...spikes);
  row('No spikes: Casual\'s worst round before the boss', `${Math.round(worst * 100)}%`, worst <= 0.25, '≤ 25% of lives');
}

if (!only || only === 'hard') {
  let losses = 0, bossLosses = 0;
  for (const m of MAPS) {
    const stars = STARS.hard(m.index);
    const cas = run(`casual ${m.id} hard`, { map: m.id, difficulty: 'hard', strategy: 'casual', stars });
    const pl = run(`planner ${m.id} hard`, { map: m.id, difficulty: 'hard', strategy: 'planner', stars });
    row(`${m.name} Hard (${stars}★): Casual wins`, `${winRate(cas)}%`, winRate(cas) <= 35, '≤ 35%', `${mins(cas)} min`);
    row(`${m.name} Hard (${stars}★): Planner wins`, `${winRate(pl)}%`, winRate(pl) >= 60 && winRate(pl) <= 90, '60–90%', `${mins(pl)} min`);
    losses += pl.filter((r) => !r.won).length;
    bossLosses += pl.filter((r) => r.bossLoss).length;
  }
  const share = pct(bossLosses, losses);
  row('Hard: Planner\'s losses in the boss round', losses ? `${share}%` : 'none', !losses || (share >= 30 && share <= 60), '30–60%', `${bossLosses}/${losses}`);
}

if (!only || only === 'heroes') {
  const rates = {};
  for (const hero of HERO_ORDER) {
    const res = [];
    for (const m of MAPS.slice(0, 3)) res.push(...run(`planner ${m.id} normal ${hero}`, { map: m.id, difficulty: 'normal', strategy: 'planner', hero, stars: 15 }, Math.ceil(SEEDS / 2)));
    rates[hero] = winRate(res);
  }
  const avg = Object.values(rates).reduce((a, b) => a + b, 0) / HERO_ORDER.length;
  for (const hero of HERO_ORDER) row(`Heroes even: Planner with ${hero}`, `${rates[hero]}%`, Math.abs(rates[hero] - avg) <= 10, `${Math.round(avg)}% ± 10`);
}

if (only === 'towers') {
  const branches = new Set();
  for (const main of TOWER_ORDER.filter((k) => k !== 'mill' && k !== 'lantern')) {
    const res = [];
    for (const m of MAPS.slice(0, 3)) res.push(...run(`planner ${m.id} normal main ${main}`, { map: m.id, difficulty: 'normal', strategy: 'planner', stars: 15, opts: { main, only: true } }, Math.ceil(SEEDS / 2)));
    for (const r of res.filter((x) => x.won)) for (const b of r.branches) branches.add(b);
    row(`Every tower carries: ${main}`, `${winRate(res)}%`, winRate(res) >= 50, '≥ 50% on maps 1–3');
  }
  const missing = TOWER_ORDER.flatMap((k) => ['a', 'b'].map((b) => `${k}-${b}`)).filter((b) => !branches.has(b));
  row('Every branch in some winning build', `${missing.length} missing`, missing.length === 0, 'none missing', missing.join(' '));
}

console.log(`\n${rows.length - missed}/${rows.length} targets met (${SEEDS} seeds a row, ${all.length} battles in ${((Date.now() - t0) / 1000).toFixed(0)} s)`);
mkdirSync('recordings', { recursive: true });
const file = `recordings/balance-${new Date().toISOString().slice(0, 16).replace(/[:T]/g, '-')}.json`;
writeFileSync(file, JSON.stringify({ seeds: SEEDS, rows, battles: all }, null, 1));
console.log(`details: ${file}`);
if (strict && missed) process.exit(1);
