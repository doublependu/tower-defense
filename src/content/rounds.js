// The rounds (ai/plan_0.md, "Balloons"): one hand-written list of 34 rounds on a shared difficulty curve. Normal plays rounds 1–24,
// Hard 1–34 and Easy fourteen of them, then the map's boss. Each map adds its own flavour: the types it leaves out (with what replaces
// them) and the types it favours. Freeplay, after a win, cycles the last ten with tougher balloons.
//
// A group is "type count gap @start pN": `count` balloons `gap` seconds apart, starting `start` seconds into the round, on path N (the
// default alternates groups between a map's entrances).
import { BALLOONS } from './balloons.js';
import { BOSSES } from './bosses.js';
import { DIFFICULTIES, TOUGH_PER_ROUND } from './economy.js';

export const BASE_ROUNDS = [
  /* 1 */ ['puff 12 1.0'],
  /* 2 */ ['puff 20 .8'],
  /* 3 */ ['puff 14 .7', 'zip 5 1.2 @6'],
  /* 4 */ ['zip 10 .8', 'puff 14 .6 @4'],
  /* 5 */ ['puff 26 .45', 'bunch 3 2 @8'],
  /* 6 */ ['bunch 6 1.6', 'zip 12 .6 @5'],
  /* 7 */ ['rubber 3 2.5', 'puff 30 .35 @1'],
  /* 8 */ ['bunch 10 1.2', 'zip 16 .45 @3'],
  /* 9 */ ['rubber 8 1.6', 'bunch 6 1.4 @6'],
  /* 10 */ ['zip 30 .3', 'rubber 6 1.4 @4', 'bunch 6 1 @10'],
  /* 11 */ ['rubber 12 1.1', 'puff 40 .25 @2'],
  /* 12 */ ['mist 10 1.0', 'bunch 10 1 @4'],
  /* 13 */ ['rubber 14 .9', 'mist 10 .8 @6', 'zip 20 .3 @1'],
  /* 14 */ ['foil 6 1.6', 'rubber 10 1 @4'],
  /* 15 */ ['bunch 20 .6', 'foil 8 1.2 @5', 'mist 12 .7 @10'],
  /* 16 */ ['frost 12 1.0', 'rubber 16 .7 @4'],
  /* 17 */ ['foil 12 .9', 'frost 12 .8 @5', 'zip 30 .25 @2'],
  /* 18 */ ['patch 16 .8', 'rubber 20 .6 @4'],
  /* 19 */ ['mist 20 .5', 'foil 14 .8 @4', 'patch 10 .8 @9'],
  /* 20 */ ['basket 1 0', 'rubber 24 .5 @3', 'bunch 16 .6 @8'],
  /* 21 */ ['frost 24 .5', 'patch 20 .5 @5', 'foil 16 .6 @8'],
  /* 22 */ ['basket 2 6', 'mist 24 .4 @2'],
  /* 23 */ ['rubber 40 .35', 'foil 24 .45 @6', 'basket 1 0 @14'],
  /* 24 */ ['zeppelin 1 0', 'bunch 30 .4 @4', 'patch 24 .5 @10'],
  /* 25 */ ['basket 4 4', 'frost 30 .35 @2'],
  /* 26 */ ['foil 40 .3', 'mist 30 .3 @5', 'zeppelin 1 0 @12'],
  /* 27 */ ['basket 6 3', 'patch 40 .3 @3'],
  /* 28 */ ['zeppelin 2 8', 'rubber 50 .25 @2'],
  /* 29 */ ['foil 30 .3', 'frost 30 .3 @2', 'mist 30 .3 @4', 'basket 3 3 @8'],
  /* 30 */ ['zeppelin 3 6', 'basket 4 4 @3'],
  /* 31 */ ['patch 60 .2', 'foil 50 .25 @3', 'zeppelin 1 0 @15'],
  /* 32 */ ['basket 10 1.8', 'mist 50 .2 @4'],
  /* 33 */ ['zeppelin 3 6', 'frost 50 .2 @3', 'foil 50 .2 @8'],
  /* 34 */ ['zeppelin 4 5', 'basket 6 2.5 @2', 'patch 60 .2 @6']
];

/** Which base rounds Easy plays, in order (its 15th is the boss) */
export const EASY_ROUNDS = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 13, 15, 17];

/** What replaces a type a map leaves out, and how many of the replacement per one (roughly the same HP) */
const SUBSTITUTE = { mist: ['zip', 2], foil: ['rubber', 1], frost: ['patch', 1], patch: ['rubber', 1] };

export function parseGroup(s) {
  const parts = s.trim().split(/\s+/);
  const g = { type: parts[0], count: Number(parts[1]), gap: Number(parts[2] ?? 1), at: 0, path: null };
  for (const p of parts.slice(3)) {
    if (p.startsWith('@')) g.at = Number(p.slice(1));
    else if (p.startsWith('p')) g.path = Number(p.slice(1));
  }
  if (!BALLOONS[g.type]) throw new Error(`rounds: no balloon "${g.type}" in "${s}"`);
  return g;
}

/** The base round behind round n (1-based) at a difficulty, or null for the boss round */
export function baseRoundOf(n, difficulty) {
  const d = DIFFICULTIES[difficulty];
  if (n >= d.rounds) return null;
  return difficulty === 'easy' ? EASY_ROUNDS[n - 1] : n;
}

/** The HP multiplier of round n at a difficulty (freeplay rounds keep growing) */
export function hpScale(n, difficulty) {
  const d = DIFFICULTIES[difficulty];
  return d.hp * (1 + TOUGH_PER_ROUND * Math.max(0, n - d.tough));
}

/**
 * Round n (1-based) on a map at a difficulty: { n, groups: [{ type, count, gap, at, path }], boss, hpScale }. Past the last round
 * (freeplay) it cycles base rounds 25–34, denser each cycle.
 */
export function roundOf(map, n, difficulty) {
  const d = DIFFICULTIES[difficulty];
  const flavour = map.flavour ?? {};
  const exclude = new Set([...(flavour.exclude ?? []), ...((flavour.excludeOn ?? {})[difficulty] ?? [])]);
  // a map can be tougher than the curve (Lantern Harbor's path crosses itself, so a tower by the crossing covers it twice)
  const out = { n, groups: [], boss: null, hpScale: hpScale(n, difficulty) * (map.toughness ?? 1), freeplay: n > d.rounds };
  let lines;
  let density = 1;
  if (n === d.rounds) {
    out.boss = map.boss;
    lines = BOSSES[map.boss].escorts.slice(0, difficulty === 'easy' ? 1 : undefined);
  } else if (n > d.rounds) {
    const k = n - d.rounds - 1;
    lines = BASE_ROUNDS[24 + (k % 10)];
    density = 1 + 0.25 * Math.floor(k / 10) + 0.05 * (k % 10);
  } else {
    lines = BASE_ROUNDS[baseRoundOf(n, difficulty) - 1];
  }
  for (const line of lines) {
    const g = parseGroup(line);
    // a map's favourite types come a little thicker
    if (flavour.more?.[g.type]) g.count = Math.round(g.count * flavour.more[g.type]);
    while (exclude.has(g.type)) {
      const [to, k] = SUBSTITUTE[g.type] ?? ['rubber', 1];
      g.type = to;
      g.count = Math.max(1, Math.round(g.count * k));
      g.gap = g.gap / k;
    }
    if (density !== 1) { g.count = Math.round(g.count * density); g.gap /= density; }
    out.groups.push(g);
  }
  return out;
}

/** The balloon types in round n, for the preview (the boss's own name first) */
export function previewOf(map, n, difficulty) {
  const r = roundOf(map, n, difficulty);
  const counts = new Map();
  for (const g of r.groups) counts.set(g.type, (counts.get(g.type) ?? 0) + g.count);
  return { boss: r.boss, types: [...counts.entries()].map(([type, count]) => ({ type, count })) };
}
