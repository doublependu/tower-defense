// Content: rounds, towers, heroes, progress and saves (ai/plan_0.md, "Checks").
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { roundOf, hpScale } from '../src/content/rounds.js';
import { MAPS } from '../src/content/maps/index.js';
import { DIFFICULTIES, DIFFICULTY_ORDER, coinsFor } from '../src/content/economy.js';
import { TOWERS, TOWER_ORDER, statsOf, nextUpgrades } from '../src/content/towers.js';
import { HEROES, heroLevelOf, HERO_XP } from '../src/content/heroes.js';
import { BALLOONS } from '../src/content/balloons.js';
import { starsOf, unlockedTowers, rewardWin, buyHero, mapOpen, nextUnlock } from '../src/meta/progress.js';
import { migrate, newProfile, PROFILE_VERSION } from '../src/save/profile.js';

test('every round of every map and difficulty has balloons that exist; the last is the boss', () => {
  for (const m of MAPS) {
    for (const d of DIFFICULTY_ORDER) {
      const n = DIFFICULTIES[d].rounds;
      for (let r = 1; r <= n + 12; r++) {
        const round = roundOf(m, r, d);
        assert.ok(round.groups.length > 0, `${m.id} ${d} ${r}`);
        for (const g of round.groups) assert.ok(BALLOONS[g.type] && g.count > 0 && g.gap >= 0, `${m.id} ${d} ${r} ${g.type}`);
        assert.equal(!!round.boss, r === n, `${m.id} ${d} round ${r} boss`);
      }
    }
  }
});

test('balloons get tougher in the late rounds, and on harder difficulties', () => {
  // early on the rounds get harder by what's in them; past `tough` the HP climbs too
  for (const d of DIFFICULTY_ORDER) assert.ok(hpScale(DIFFICULTIES[d].rounds, d) > hpScale(5, d), d);
  assert.ok(hpScale(10, 'hard') > hpScale(10, 'easy'));
});

test('a map\'s excluded types never appear', () => {
  for (const m of MAPS) {
    for (const d of DIFFICULTY_ORDER) {
      const ex = new Set([...(m.flavour?.exclude ?? []), ...((m.flavour?.excludeOn ?? {})[d] ?? [])]);
      for (let r = 1; r <= DIFFICULTIES[d].rounds; r++) for (const g of roundOf(m, r, d).groups) assert.ok(!ex.has(g.type), `${m.id} ${d} ${r} ${g.type}`);
    }
  }
});

test('every tower has two levels, then two branches of two', () => {
  for (const k of TOWER_ORDER) {
    const t = TOWERS[k];
    assert.equal(t.levels.length, 2, k);
    for (const b of ['a', 'b']) assert.equal(t.branches[b].levels.length, 2, `${k} ${b}`);
    assert.equal(nextUpgrades(k, 3, null).length, 2);
    assert.equal(nextUpgrades(k, 5, 'a').length, 0);
    assert.ok(statsOf(k, 5, 'a'));
  }
});

test('hero levels follow the XP table', () => {
  assert.equal(heroLevelOf(0), 1);
  assert.equal(heroLevelOf(HERO_XP[3]), 3);
  assert.equal(heroLevelOf(1e9), 10);
  for (const id of Object.keys(HEROES)) assert.deepEqual(HEROES[id].abilities.map((a) => a.level), [3, 6, 10]);
});

test('stars unlock towers; coins buy heroes; maps open in order', () => {
  const p = newProfile();
  assert.deepEqual(unlockedTowers(p), ['quill', 'pinwheel']);
  assert.equal(mapOpen(p, 1), false);
  const r = rewardWin(p, 'meadow', 'easy');
  assert.equal(r.first, true);
  assert.equal(r.coins, coinsFor(0, 'easy', true));
  assert.deepEqual(r.unlocked, ['catapult']);
  assert.equal(r.mapOpened, 'harbor');
  assert.equal(starsOf(p), 1);
  assert.equal(mapOpen(p, 1), true);
  const again = rewardWin(p, 'meadow', 'easy');
  assert.equal(again.first, false);
  assert.ok(again.coins < r.coins);
  assert.equal(starsOf(p), 1);
  assert.equal(buyHero(p, 'mira').ok, false);
  p.coins = 5000;
  assert.equal(buyHero(p, 'gale').ok, true);
  assert.equal(p.hero, 'gale');
  assert.equal(nextUnlock(p).kind, 'frost');
});

test('old and broken saves migrate', () => {
  assert.equal(migrate(null).v, PROFILE_VERSION);
  assert.equal(migrate('junk').coins, 0);
  const v1 = migrate({ coins: '120', stars: ['meadow:easy', 'harbor:normal'], heroes: ['gale'], hero: 'ember' });
  assert.equal(v1.v, PROFILE_VERSION);
  assert.equal(v1.coins, 120);
  assert.deepEqual(v1.stars, { meadow: { easy: true }, harbor: { normal: true } });
  assert.ok(v1.heroes.includes('nettle') && v1.heroes.includes('gale'));
  assert.equal(v1.hero, 'nettle', 'a hero you don\'t own falls back to Nettle');
  assert.equal(starsOf(v1), 2);
});
