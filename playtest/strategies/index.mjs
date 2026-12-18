// The test strategies (ai/plan_0.md, "Checks"): written apart from the game, against the command API, seeing only what a player sees
// (the observation and the round preview). Each is a function decide(game) called when a round can be started and every second during
// a round. `game` is { obs, battle-free helpers, act }: act(cmd) is the same command the UI would send (in the browser, the play
// script turns it into taps and drags).
//
//   novice   a few starter towers near the entrance, upgrades whatever it can afford, rarely uses abilities
//   casual   sensible placement, spends at the start of each round, picks a branch and sticks to it, abilities on cooldown
//   planner  scores spots by coverage, counters new types from the preview, an early Coin Mill; `main` restricts it to one main tower
import { TOWERS, nextUpgrades } from '../../src/content/towers.js';
import { HEROES } from '../../src/content/heroes.js';
import { priceAt } from '../../src/content/economy.js';

const price = (o, cost) => priceAt(cost, o.difficulty);
const SIGHT = ['hive', 'lantern'];
const NON_SHARP = ['catapult', 'tesla', 'sun'];

/** Shared bookkeeping: what each strategy remembers between calls */
function memory(game) { return (game.mem ??= { placed: 0, wanted: [], rng: game.rng }); }

function upgradeCost(o, t, branch) {
  const next = nextUpgrades(t.kind, t.level, t.branch);
  if (!next.length) return null;
  const u = next.length === 1 ? next[0] : next.find((n) => n.branch === branch) ?? next[0];
  return { cost: price(o, u.cost), branch: u.branch };
}

function useAbilities(game, eager) {
  const o = game.obs;
  if (!o.hero || o.phase !== 'wave') return;
  const h = HEROES[o.heroId];
  h.abilities.forEach((a, i) => {
    if (o.hero.level < a.level || o.hero.ready[i] > 0) return;
    if (eager || o.balloons >= 12 || o.boss) game.act({ t: 'ability', i });
  });
}

function placeHero(game, spots) {
  const o = game.obs;
  if (!o.heroId || o.hero) return;
  const sp = spots('hero')[0];
  if (sp) game.act({ t: 'hero', x: sp.x, z: sp.z });
}

export const STRATEGIES = {
  novice(game) {
    const o = game.obs, m = memory(game), rng = game.rng;
    placeHero(game, game.spots);
    // two starter kinds only, near the entrance, a random pick among the first good spots
    if (o.phase === 'build' || rng() < 0.4) {
      const kind = rng() < 0.6 ? 'quill' : 'pinwheel';
      if (o.cash >= price(o, TOWERS[kind].cost) && o.towers.length < 8) {
        const spots = game.spots(kind).filter((s) => s.prog < 0.55).slice(0, 10);
        const sp = spots[Math.floor(rng() * spots.length)];
        if (sp) { game.act({ t: 'place', kind, x: sp.x, z: sp.z }); m.placed++; }
      } else if (o.towers.length && rng() < 0.5) {
        const t = o.towers[Math.floor(rng() * o.towers.length)];
        const u = upgradeCost(o, t, rng() < 0.5 ? 'a' : 'b');
        if (u && o.cash >= u.cost) game.act({ t: 'upgrade', id: t.id, branch: u.branch });
      }
    }
    if (rng() < 0.1) useAbilities(game, true);
    if (o.phase === 'build') game.act({ t: 'start' });
  },

  casual(game) {
    const o = game.obs, m = memory(game), rng = game.rng;
    placeHero(game, game.spots);
    m.branch ??= {};
    const types = new Set(o.next?.types.map((t) => t.type) ?? []);
    const have = new Set(o.towers.map((t) => t.kind));
    // counters, when the preview shows a new problem
    let want = null;
    const sighted = o.towers.some((t) => SIGHT.includes(t.kind) || (t.kind === 'quill' && t.branch === 'b'));
    if (types.has('mist') && !sighted) want = o.unlocked.find((k) => SIGHT.includes(k)) ?? 'quill-b';
    else if ((types.has('foil') || o.next?.boss === 'snowglobe') && !o.towers.some((t) => NON_SHARP.includes(t.kind))) want = o.unlocked.find((k) => NON_SHARP.includes(k));
    const spend = () => {
      if (want === 'quill-b') {
        const q = o.towers.find((t) => t.kind === 'quill' && t.level <= 3);
        if (q) { const u = upgradeCost(o, q, 'b'); if (u && o.cash >= u.cost) { game.act({ t: 'upgrade', id: q.id, branch: 'b' }); return true; } }
        return false;
      }
      if (want && !have.has(want)) {
        const c = price(o, TOWERS[want].cost);
        if (o.cash >= c) { const sp = game.spots(want)[0]; if (sp) { game.act({ t: 'place', kind: want, x: sp.x, z: sp.z }); return true; } }
        return false;
      }
      // otherwise: a new tower until there are a few, then upgrades, cheapest first
      const pool = o.unlocked.filter((k) => k !== 'mill' && k !== 'lantern');
      if (o.towers.length < 3 + Math.floor(o.round / 3)) {
        const kind = pool[Math.floor(rng() * Math.min(pool.length, 4))];
        const c = price(o, TOWERS[kind].cost);
        if (o.cash >= c) { const sp = game.spots(kind)[Math.floor(rng() * 3)]; if (sp) { game.act({ t: 'place', kind, x: sp.x, z: sp.z }); return true; } }
        return false;
      }
      let best = null;
      for (const t of o.towers) {
        m.branch[t.id] ??= rng() < 0.5 ? 'a' : 'b';
        const u = upgradeCost(o, t, m.branch[t.id]);
        if (u && (!best || u.cost < best.u.cost)) best = { t, u };
      }
      if (best && o.cash >= best.u.cost) { game.act({ t: 'upgrade', id: best.t.id, branch: best.u.branch }); return true; }
      return false;
    };
    if (o.phase === 'build' || rng() < 0.35) for (let k = 0; k < 4 && spend(); k++) game.refresh();
    useAbilities(game, false);
    if (game.obs.phase === 'build') game.act({ t: 'start' });
  },

  planner(game) {
    const o = game.obs, m = memory(game), rng = game.rng;
    placeHero(game, game.spots);
    m.branch ??= {};
    const main = game.opts?.main ?? null;
    const types = new Set(o.next?.types.map((t) => t.type) ?? []);
    const count = (k) => o.towers.filter((t) => t.kind === k).length;
    const sighted = o.towers.some((t) => SIGHT.includes(t.kind) || (t.kind === 'quill' && t.branch === 'b')) || o.heroId === 'mira';
    const nonSharp = o.towers.some((t) => NON_SHARP.includes(t.kind) || (t.kind === 'hive' && t.branch === 'b'));
    const can = (k) => o.unlocked.includes(k) && (!main || k === main || k === game.opts?.support || k === 'mill');
    const place = (kind) => {
      const c = price(o, TOWERS[kind].cost);
      if (o.cash < c) return false;
      const spots = game.spots(kind);
      // the pinwheel wants bends (cover), the rest the most path, preferring the second half for ranged towers early
      const sp = spots[0];
      if (!sp) return false;
      return game.act({ t: 'place', kind, x: sp.x, z: sp.z }).ok;
    };
    const up = (t, pref) => {
      m.branch[t.id] ??= pref ?? (t.kind === 'quill' ? (sighted ? 'a' : 'b') : t.kind === 'mill' ? 'a' : t.kind === 'harpoon' ? 'a' : rng() < 0.5 ? 'a' : 'b');
      const u = upgradeCost(o, t, m.branch[t.id]);
      if (!u || o.cash < u.cost) return false;
      return game.act({ t: 'upgrade', id: t.id, branch: u.branch }).ok;
    };
    const spend = () => {
      // 1. answer what the preview shows
      if (types.has('mist') && !sighted) {
        if (can('hive') && place('hive')) return true;
        if (can('lantern') && place('lantern')) return true;
        const q = o.towers.find((t) => t.kind === 'quill' && t.level <= 3);
        if (q && up(q, 'b')) return true;
      }
      if ((types.has('foil') || o.next?.boss === 'snowglobe') && !nonSharp) {
        for (const k of NON_SHARP) if (can(k) && place(k)) return true;
      }
      // 2. an early mill
      if (can('mill') && o.round <= 6 && count('mill') < 1 + Math.floor(o.round / 4) && o.round >= 2) { if (place('mill')) return true; else return false; }
      // 3. damage: towers until there are enough for the round, then upgrades
      const dmgKinds = (main ? [main] : o.unlocked.filter((k) => k !== 'mill' && k !== 'lantern'));
      const want = 3 + Math.floor(o.round / 2.5);
      const damageTowers = o.towers.filter((t) => t.kind !== 'mill' && t.kind !== 'lantern');
      if (damageTowers.length < want) {
        // a mix: the strongest unlocked kinds
        const order = main ? [main] : ['catapult', 'quill', 'tesla', 'hive', 'pinwheel', 'harpoon', 'sun', 'frost'].filter((k) => dmgKinds.includes(k));
        const kind = order.sort((a, b) => count(a) - count(b))[0];
        if (kind) return place(kind);
      }
      // upgrade the most useful tower: mills first early, then the one that has popped the most
      const ranked = o.towers.slice().sort((a, b) => (b.kind === 'mill' && o.round < 15 ? 1e6 : b.pops) - (a.kind === 'mill' && o.round < 15 ? 1e6 : a.pops));
      for (const t of ranked) if (up(t)) return true;
      if (o.towers.length < 30 && dmgKinds.length) return place(dmgKinds[Math.floor(rng() * dmgKinds.length)]);
      return false;
    };
    if (o.phase === 'build' || o.balloons > 0) for (let k = 0; k < 6 && spend(); k++) game.refresh();
    useAbilities(game, false);
    if (game.obs.phase === 'build') game.act({ t: 'start' });
  }
};

export const STRATEGY_NAMES = Object.keys(STRATEGIES);
