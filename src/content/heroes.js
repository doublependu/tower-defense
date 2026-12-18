// The heroes: islanders you bring into a battle (ai/plan_0.md, "Heroes"). One at a time, free to place, levels 1–10 from XP, an
// ability at levels 3, 6 and 10. `attack` uses the same stats as a tower's; `perLevel` is added for each level above 1.
export const HERO_XP = [0, 0, 60, 150, 280, 450, 680, 980, 1360, 1840, 2440]; // total XP to reach level n (index n)

export const HEROES = {
  nettle: {
    name: 'Nettle', title: 'Hedgehog ranger', price: 0, color: '#b07a4f', foot: 0.8,
    blurb: 'A cheerful hedgehog who throws quills, and knows every island path. She\'ll give you tips on your first battle.',
    attack: { range: 9, rate: 1.5, dmg: 1, pierce: 2, dtype: 'sharp', attack: 'dart', proj: 'quill', speed: 42 },
    perLevel: { rate: 0.18, dmg: 0.25, pierce: 0.3 },
    sightFrom: 3,
    abilities: [
      { name: 'Quill Storm', level: 3, cd: 30, desc: '40 quills burst out all around her.', fx: 'storm' },
      { name: 'Sharp Eyes', level: 6, cd: 45, dur: 10, desc: 'Towers within 10 fire 50% faster and get Sight for 10 s.', fx: 'eyes' },
      { name: 'Thousand Quills', level: 10, cd: 60, desc: '25 damage to every balloon within 14.', fx: 'thousand' }
    ]
  },
  gale: {
    name: 'Gale', title: 'Old sky-sailor', price: 400, color: '#4f8fc0', foot: 0.85,
    blurb: 'He sailed the wind-roads before the Drift came. His wind cannon blows balloons back the way they came.',
    attack: { range: 10, rate: 1.0, dmg: 1, pierce: 4, dtype: 'cold', attack: 'dart', proj: 'gust', speed: 26, knock: 1.4 },
    perLevel: { rate: 0.1, dmg: 0.3, knock: 0.12 },
    abilities: [
      { name: 'Gust', level: 3, cd: 25, desc: 'Blows every balloon within 10 back 8 (giants 3).', fx: 'gust' },
      { name: 'Tailwind', level: 6, cd: 40, dur: 8, desc: 'Every tower fires 60% faster for 8 s.', fx: 'tailwind' },
      { name: 'Cyclone', level: 10, cd: 70, dur: 4, desc: 'Holds every balloon still for 4 s (a boss only slows).', fx: 'cyclone' }
    ]
  },
  ember: {
    name: 'Ember', title: 'Young fire-keeper', price: 700, color: '#ff7043', foot: 0.8,
    blurb: 'She keeps the Lighthouse flame. Her fireballs burn, melt Frost and pop Foil.',
    attack: { range: 9, rate: 0.9, dmg: 2, pierce: 8, dtype: 'fire', attack: 'lob', proj: 'fireball', splash: 1.3, flight: 0.4, burn: { dps: 2, dur: 3 } },
    perLevel: { rate: 0.08, dmg: 0.5, splash: 0.08 },
    abilities: [
      { name: 'Firework', level: 3, cd: 25, desc: 'Three bursts of fire on the leading balloons: 20 damage each.', fx: 'firework' },
      { name: 'Kindle', level: 6, cd: 45, dur: 10, desc: 'For 10 s, every tower within 10 sets what it hits on fire.', fx: 'kindle' },
      { name: 'Phoenix', level: 10, cd: 70, desc: 'A firebird sweeps the whole path: 60 damage to every balloon.', fx: 'phoenix' }
    ]
  },
  bolt: {
    name: 'Bolt', title: 'Tin robot', price: 1000, color: '#9aa7b8', foot: 0.85,
    blurb: 'Built from a lighthouse lamp and a weathervane. His shocks jump between balloons and hit bosses hard.',
    attack: { range: 8, rate: 1.1, dmg: 2, pierce: 1, dtype: 'shock', attack: 'chain', chains: 4, chainRange: 3, giantMult: 2 },
    perLevel: { rate: 0.08, dmg: 0.5, chains: 0.3 },
    abilities: [
      { name: 'Static Field', level: 3, cd: 30, dur: 8, desc: 'Balloons within 9 move at half speed for 8 s.', fx: 'static' },
      { name: 'Overload', level: 6, cd: 40, desc: 'Stuns every giant for 2 s (a boss for 1 s) and hits each for 50.', fx: 'overload' },
      { name: 'Lightning Net', level: 10, cd: 60, desc: '200 damage to the 30 strongest balloons.', fx: 'net' }
    ]
  },
  mira: {
    name: 'Mira', title: 'Owl stargazer', price: 1400, color: '#8c6bd6', foot: 0.8,
    blurb: 'She watches the Drift from the observatory. Every tower sees Mist while she\'s on the field.',
    attack: { range: 18, rate: 0.9, dmg: 3, pierce: 2, dtype: 'shock', attack: 'dart', proj: 'star', speed: 55, crit: 0.2, critMult: 4 },
    perLevel: { rate: 0.06, dmg: 0.6 },
    globalSight: true,
    abilities: [
      { name: 'Shooting Star', level: 3, cd: 25, desc: '150 damage to the strongest balloon.', fx: 'star' },
      { name: 'Constellation', level: 6, cd: 50, dur: 12, desc: 'Every tower gets 25% more range for 12 s.', fx: 'constellation' },
      { name: 'Starfall', level: 10, cd: 70, desc: '2000 damage to the boss (or the strongest), and 50 to 30 others.', fx: 'starfall' }
    ]
  }
};

export const HERO_ORDER = ['nettle', 'gale', 'ember', 'bolt', 'mira'];

/** A hero's attack stats at a level */
export function heroStats(id, level) {
  const h = HEROES[id];
  const s = { ...h.attack };
  for (const [k, v] of Object.entries(h.perLevel ?? {})) s[k] = (s[k] ?? 0) + v * (level - 1);
  s.pierce = Math.round(s.pierce ?? 1);
  if (s.chains) s.chains = Math.round(s.chains);
  s.sight = !!(h.globalSight || (h.sightFrom && level >= h.sightFrom));
  return s;
}

export function heroLevelOf(xp) {
  let l = 1;
  while (l < 10 && xp >= HERO_XP[l + 1]) l++;
  return l;
}
