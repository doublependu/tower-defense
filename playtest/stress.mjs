// npm run stress [-- --rounds 60]
// The sim under load and over time, in Node (ai/plan_0.md, "Checks"): on every map, the planner wins Easy and goes on into Freeplay to
// round N (default 60), with no limit on lives, so the crowds keep growing. Checks that nothing breaks (no exception, no NaN in
// positions, cash or HP, balloon and projectile counts bounded), how long a sim step takes at the worst (it runs on the main thread,
// up to 10 steps a frame), and that replaying the command log on a fresh battle gives the same state hash (replays, saved battles).
import { Battle, DT, replay } from '../src/sim/battle.js';
import { MAPS } from '../src/content/maps/index.js';
import { STRATEGIES } from './strategies/index.mjs';
import { rngOf, unlockedAt } from './headless.mjs';

const args = process.argv.slice(2);
const flag = (n, d) => { const i = args.indexOf(`--${n}`); return i >= 0 ? args[i + 1] : d; };
const ROUNDS = Number(flag('rounds', 60));
let failed = false;

for (const map of MAPS) {
  const opts = { map, difficulty: 'easy', hero: 'nettle', seed: 7, unlocked: unlockedAt(15), events: true };
  const b = new Battle(opts);
  const game = { obs: b.observe(), rng: rngOf(11), opts: {}, spots: (k) => b.spots(k), act(c) { const r = b.cmd(c); Object.assign(game.obs, b.observe()); return r; }, refresh() { Object.assign(game.obs, b.observe()); } };
  const problems = [];
  let worstStep = 0, worstAt = 0, maxBalloons = 0, maxProj = 0, steps = 0, total = 0, winTick = null, winHash = null;
  try {
    while (b.round < ROUNDS && b.tick < 400 * 60 / DT) {
      if (b.phase === 'won') { if (winTick == null) { winTick = b.tick; winHash = b.hash(); } b.continueFreeplay(); }
      if (b.phase === 'lost') { problems.push(`lost at round ${b.round}`); break; }
      if (b.phase === 'build') { game.refresh(); STRATEGIES.planner(game); if (b.phase === 'build') b.cmd({ t: 'start' }); }
      else if (b.tick % 30 === 0) { game.refresh(); STRATEGIES.planner(game); }
      if (b.freeplay) b.lives = Math.max(b.lives, 1000); // in Freeplay, keep going whatever leaks
      const t0 = performance.now();
      b.step();
      const ms = performance.now() - t0;
      b.drain();
      total += ms; steps++;
      if (ms > worstStep) { worstStep = ms; worstAt = b.round; }
      maxBalloons = Math.max(maxBalloons, b.balloons.length);
      maxProj = Math.max(maxProj, b.projectiles?.length ?? 0);
      if (b.tick % 300 === 0) {
        if (!Number.isFinite(b.cash)) problems.push(`cash is ${b.cash} at round ${b.round}`);
        for (const x of b.balloons) if (!Number.isFinite(x.x + x.z + x.hp)) { problems.push(`a ${x.type} at NaN at round ${b.round}`); break; }
        for (const t of b.towers) if (!Number.isFinite(t.aim ?? 0)) { problems.push(`a ${t.kind} aims at NaN at round ${b.round}`); break; }
      }
    }
  } catch (e) {
    problems.push(`threw at round ${b.round}: ${e.stack?.split('\n').slice(0, 3).join(' | ')}`);
  }
  if (maxBalloons > 3000) problems.push(`${maxBalloons} balloons at once`);
  if (maxProj > 3000) problems.push(`${maxProj} projectiles at once`);
  // determinism: the same commands on a fresh battle give the same state at the win (Freeplay isn't a command, so the replay stops there)
  let same = 'not checked (no win)';
  if (winTick != null) {
    const again = replay({ ...opts }, b.log.filter((l) => l.tick <= winTick), winTick);
    same = again.hash() === winHash ? 'same hash at the win' : `DIFFERENT hash at the win (${again.hash()} vs ${winHash}, ticks ${again.tick} vs ${winTick})`;
    if (!same.startsWith('same')) problems.push(`the replay differs: ${same}`);
  } else problems.push('no win on Easy');
  if (problems.length) failed = true;
  console.log(`${problems.length ? '✗' : '✓'} ${map.name.padEnd(20)} to round ${b.round} (${(b.time / 60).toFixed(0)} min of play): step avg ${(total / steps).toFixed(2)} ms, worst ${worstStep.toFixed(1)} ms (round ${worstAt}); at most ${maxBalloons} balloons and ${maxProj} projectiles; replay ${same}${problems.length ? `\n    ${problems.slice(0, 5).join('\n    ')}` : ''}`);
}
if (failed) process.exitCode = 1;
