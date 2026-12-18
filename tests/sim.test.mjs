// The battle sim: determinism, the damage rules, splits, mending, line of sight, boss phases, snapshots (ai/plan_0.md, "Checks").
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Battle, replay, DT } from '../src/sim/battle.js';
import { mapById, MAPS } from '../src/content/maps/index.js';
import { FLAG_TUNNEL } from '../src/sim/path.js';
import { playBattle } from '../playtest/headless.mjs';

const meadow = mapById('meadow');
const steps = (b, n) => { for (let i = 0; i < n; i++) b.step(); };

function scripted(seed) {
  const b = new Battle({ map: meadow, difficulty: 'normal', hero: 'nettle', seed });
  const [s1, s2] = b.spots('quill', { top: 6 });
  b.cmd({ t: 'place', kind: 'quill', x: s1.x, z: s1.z });
  b.cmd({ t: 'place', kind: 'pinwheel', x: s2.x, z: s2.z });
  const h = b.spots('hero', { top: 2 })[0];
  b.cmd({ t: 'hero', x: h.x, z: h.z });
  for (let r = 0; r < 4; r++) {
    b.cmd({ t: 'start' });
    while (b.phase === 'wave') b.step();
    if (r === 1) b.cmd({ t: 'upgrade', id: 1 });
  }
  return b;
}

test('the same seed and commands give the same battle; a replay of the log matches', () => {
  const a = scripted(42), b = scripted(42);
  assert.equal(a.hash(), b.hash());
  assert.ok(a.round === 4 && a.phase === 'build');
  const r = replay({ map: meadow, difficulty: 'normal', hero: 'nettle', seed: 42 }, a.log);
  // the replay stops when the log runs out in a build phase: the same place
  assert.equal(r.tick, a.tick);
  assert.equal(r.hash(), a.hash());
});

test('a different seed changes the battle', () => {
  assert.notEqual(scripted(1).hash(), scripted(2).hash());
});

function lone(type, opts = {}) {
  const b = new Battle({ map: meadow, difficulty: 'normal', seed: 3, ...opts });
  const bl = b.spawnBalloon(type, 0, 20, 1);
  return { b, bl };
}

test('Foil: sharp hits do at most 1 until stripped', () => {
  const { b, bl } = lone('foil');
  b.damage(bl, 5, 'sharp');
  assert.equal(bl.hp, bl.maxHp - 1);
  bl.stripped = true;
  b.damage(bl, 5, 'sharp');
  assert.equal(bl.hp, bl.maxHp - 6);
});

test('Rubber takes half from blasts; Frost double from fire', () => {
  const r = lone('rubber');
  r.b.damage(r.bl, 4, 'blast');
  assert.equal(r.bl.hp, r.bl.maxHp - 2);
  const f = lone('frost');
  f.b.damage(f.bl, 3, 'fire');
  assert.equal(f.bl.hp, f.bl.maxHp - 6);
});

test('Frost can\'t be slowed or frozen', () => {
  const { b, bl } = lone('frost');
  b.chill(bl, { slow: 0.5, slowDur: 2, freeze: 1 });
  assert.equal(bl.slowUntil, 0);
  assert.equal(bl.freezeUntil, 0);
});

test('brittle raises damage taken', () => {
  const { b, bl } = lone('rubber');
  b.chill(bl, { brittle: 0.5 });
  b.damage(bl, 2, 'sharp');
  assert.equal(bl.hp, bl.maxHp - 3);
});

test('a Bunch pops into four Puffs; a Basket into six Rubbers', () => {
  const a = lone('bunch');
  a.b.damage(a.bl, 99, 'sharp');
  assert.equal(a.b.balloons.filter((x) => x.alive && x.type === 'puff').length, 4);
  const c = lone('basket');
  c.b.damage(c.bl, 9999, 'blast');
  assert.equal(c.b.balloons.filter((x) => x.alive && x.type === 'rubber').length, 6);
});

test('a Zeppelin drops Bunches as it loses HP', () => {
  const { b, bl } = lone('zeppelin');
  b.damage(bl, bl.maxHp * 0.3, 'blast');
  assert.equal(b.balloons.filter((x) => x.type === 'bunch').length, 3);
});

test('a Patch mends after 2 s without a hit', () => {
  const { b, bl } = lone('patch');
  b.damage(bl, 4, 'sharp');
  const hurt = bl.hp;
  b.phase = 'wave';
  bl.speed = 0;
  steps(b, Math.round(1.5 / DT));
  assert.equal(bl.hp, hurt);
  steps(b, Math.round(2 / DT));
  assert.ok(bl.hp > hurt);
});

test('nothing sees into the tunnel on Frostpeak', () => {
  const peaks = mapById('peaks');
  const b = new Battle({ map: peaks, difficulty: 'normal', seed: 1 });
  const tr = b.tracks[0];
  let d = -1;
  for (let i = 0; i < tr.n; i++) if (tr.flags[i] & FLAG_TUNNEL) { d = i * 0.25 + 1; break; }
  assert.ok(d > 0, 'the path has a tunnel');
  const bl = b.spawnBalloon('puff', 0, d, 1);
  assert.equal(bl.hidden, true);
  const t = b.makeTower('quill', bl.x + 2, bl.z, 99);
  t.s.range = 30;
  assert.equal(b.canSee(t, bl, 900), false);
});

test('Mist is seen only with Sight', () => {
  const { b, bl } = lone('mist');
  const t = b.makeTower('quill', bl.x + 1, bl.z + 1, 99);
  t.vis = [{ low: [[0, 999]], high: [[0, 999]] }];
  assert.equal(b.canSee(t, bl, 100), false);
  t.s.sight = true;
  assert.equal(b.canSee(t, bl, 100), true);
});

test('a boss has as many phases as its difficulty says, at even steps of HP', () => {
  for (const [diff, phases] of [['easy', 2], ['normal', 3], ['hard', 4]]) {
    const b = new Battle({ map: meadow, difficulty: diff, seed: 1 });
    b.spawnBoss('gasbag', 0, 1);
    const boss = b.boss;
    let seen = 0;
    const orig = b.bossPhase.bind(b);
    b.bossPhase = (x, k) => { seen++; orig(x, k); };
    for (let i = 0; i < 200 && boss.alive; i++) b.damage(boss, boss.maxHp / 100, 'pure');
    assert.equal(seen, phases, diff);
  }
});

test('a snapshot restores to the same snapshot', () => {
  const a = scripted(9);
  const snap = a.snapshot();
  const b = Battle.restore(snap, meadow);
  assert.ok(b);
  assert.deepEqual(b.snapshot(), snap);
  assert.equal(Battle.restore({ ...snap, v: 999 }, meadow), null);
});

test('a placed tower can\'t stand on the path, in water or off the island', () => {
  const b = new Battle({ map: mapById('harbor'), difficulty: 'normal', seed: 1 });
  const tr = b.tracks[0];
  const mid = Math.floor(tr.n / 3);
  assert.ok(b.whyNotAt('quill', tr.xs[mid], tr.zs[mid]));
  assert.equal(b.whyNotAt('quill', 99, 0), 'off the island');
  assert.equal(b.whyNotAt('quill', 10, 17), 'in the water');
});

test('the novice strategy wins Windmill Meadow on Easy (seed 1)', () => {
  const r = playBattle({ map: 'meadow', difficulty: 'easy', hero: 'nettle', seed: 1, stars: 0, strategy: 'novice' });
  assert.equal(r.won, true);
});

test('every map builds, and the paths stay inside it', () => {
  for (const m of MAPS) {
    const b = new Battle({ map: m, difficulty: 'normal', seed: 1 });
    assert.ok(b.spots('quill', { top: 5 }).length >= 5, m.id);
    for (const t of b.tracks) assert.ok(t.length > 60, `${m.id} path length ${t.length}`);
  }
});
