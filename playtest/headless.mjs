// Plays battles in Node with a strategy, far faster than real time (ai/plan_0.md, "Checks"): the strategy decides when a round can be
// started and once a second during a round, through the same commands the interface sends.
import { Battle, DT } from '../src/sim/battle.js';
import { MAPS, mapById } from '../src/content/maps/index.js';
import { TOWER_ORDER, TOWERS } from '../src/content/towers.js';
import { STRATEGIES } from './strategies/index.mjs';

export function rngOf(seed) {
  let a = (seed ^ 0x5bd1e995) >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** The towers a player would have unlocked with this many stars */
export const unlockedAt = (stars) => TOWER_ORDER.filter((k) => TOWERS[k].unlock <= stars);

/**
 * One battle. Returns { won, lives, round, minutes, … }.
 * @param o.map a map id; o.difficulty; o.hero; o.seed; o.stars (what's unlocked) or o.unlocked; o.strategy; o.opts (the strategy's)
 */
export function playBattle({ map, difficulty = 'normal', hero = 'nettle', seed = 1, stars = 15, unlocked = null, strategy = 'casual', opts = {}, maxMinutes = 90, freeplay = 0 }) {
  const m = typeof map === 'string' ? mapById(map) : map;
  const battle = new Battle({ map: m, difficulty, hero, seed, unlocked: unlocked ?? unlockedAt(stars), events: false });
  const decide = STRATEGIES[strategy];
  const game = {
    obs: battle.observe(), rng: rngOf(seed * 7 + 3), opts, battle: null,
    spots: (k) => battle.spots(k),
    act(c) { const r = battle.cmd(c); game.refresh(); return r; },
    refresh() { Object.assign(game.obs, battle.observe()); }
  };
  const maxTicks = maxMinutes * 60 / DT;
  let lastRound = 0;
  const t0 = performance.now();
  while (battle.phase !== 'won' && battle.phase !== 'lost' && battle.tick < maxTicks) {
    if (battle.phase === 'build') {
      game.refresh();
      decide(game);
      if (battle.phase === 'build') battle.cmd({ t: 'start' });
    } else if (battle.tick % 30 === 0) {
      game.refresh();
      decide(game);
    }
    battle.step();
    if (battle.round !== lastRound) lastRound = battle.round;
  }
  const ms = performance.now() - t0;
  const leaks = battle.stats.leaksByRound;
  return {
    map: m.id, difficulty, hero, seed, strategy, won: battle.phase === 'won', lives: battle.lives, startLives: battle.diff.lives,
    round: battle.round, rounds: battle.rounds, minutes: battle.time / 60, ms, cash: battle.cash, towers: battle.towers.map((t) => `${t.kind}${t.level}${t.branch ?? ''}`),
    kinds: [...new Set(battle.towers.map((t) => t.kind))], branches: battle.towers.filter((t) => t.branch).map((t) => `${t.kind}-${t.branch}`),
    leaks, worstLeak: Math.max(0, ...leaks.slice(0, -1)), bossLoss: battle.phase === 'lost' && battle.round === battle.rounds,
    damage: battle.stats.damage, bossLeft: battle.stats.bossLeft ?? null, heroLevel: battle.hero?.level ?? 0, earned: battle.stats.earned, spent: battle.stats.spent
  };
}

export { MAPS };
