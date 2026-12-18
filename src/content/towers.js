// The towers: the islanders' contraptions (ai/plan_0.md, "Towers"). Each has a level 1 (its cost), levels 2 and 3 in a line, and two
// branches of levels 4 and 5; choosing one closes the other. A level's `set` replaces those stats. Costs are Normal's; Easy is 15%
// cheaper and Hard 10% dearer (economy.js).
//
// Stats: range (world units), rate (attacks a second), dmg, pierce (balloons one shot can hit), dtype (sharp, blast, cold, shock, fire),
// attack (how it attacks: dart, ring, lob, bee, cone, chain, beam, blades, none), and the rest per attack.
export const TOWERS = {
  quill: {
    name: 'Quill Turret', cost: 200, unlock: 0, foot: 0.85, color: '#c98a4b',
    blurb: 'Fires fast single quills. Cheap and dependable.',
    good: 'Puffs, Zips and Bunches', weak: 'Foil (sharp only chips it)',
    base: { range: 9, rate: 1.5, dmg: 1, pierce: 2, dtype: 'sharp', attack: 'dart', proj: 'quill', speed: 40 },
    levels: [
      { name: 'Barbed Quills', desc: 'Pierce 3 and a little more range.', cost: 140, set: { pierce: 3, range: 10 } },
      { name: 'Twin Feed', desc: 'Fires much faster.', cost: 260, set: { rate: 2.6 } }
    ],
    branches: {
      a: {
        name: 'Needle Gatling', desc: 'A spray of needles.',
        levels: [
          { name: 'Needle Gatling', desc: 'Fires 7 needles a second.', cost: 850, set: { rate: 7, spread: 0.12 } },
          { name: 'Storm Gatling', desc: '14 needles a second, 2 damage each, pierce 4.', cost: 3200, set: { rate: 14, dmg: 2, pierce: 4 } }
        ]
      },
      b: {
        name: 'Longshot', desc: 'Long range, heavy quills, and Sight.',
        levels: [
          { name: 'Longshot', desc: 'Huge range, 4 damage, pierce 5. Sees Mist.', cost: 800, set: { range: 18, dmg: 4, pierce: 5, rate: 1.4, speed: 80, sight: true } },
          { name: 'Deadeye', desc: '14 damage, triple against giants and bosses.', cost: 2900, set: { dmg: 14, pierce: 8, rate: 1.6, giantMult: 3 } }
        ]
      }
    }
  },
  pinwheel: {
    name: 'Pinwheel', cost: 280, unlock: 0, foot: 0.85, color: '#ff7aa8',
    blurb: 'Spins and fires a ring of pins all around it. Put it right beside the path.',
    good: 'Crowds at close range, bends in the path', weak: 'Long straight paths, Foil',
    base: { range: 5.5, rate: 0.9, dmg: 1, pierce: 1, dtype: 'sharp', attack: 'ring', proj: 'pin', speed: 26, pins: 8 },
    levels: [
      { name: 'Ten Pins', desc: '10 pins and more range.', cost: 170, set: { pins: 10, range: 6 } },
      { name: 'Oiled Hub', desc: 'Spins faster.', cost: 300, set: { rate: 1.4 } }
    ],
    branches: {
      a: {
        name: 'Blade Mill', desc: 'Blades that always hit everything close by.',
        levels: [
          { name: 'Blade Mill', desc: 'Spinning blades cut everything within reach, all the time.', cost: 950, set: { attack: 'blades', range: 4.5, dmg: 1, tick: 0.3 } },
          { name: 'Whirlwind', desc: 'Bigger, faster blades: 3 damage.', cost: 3100, set: { range: 5.5, dmg: 3, tick: 0.2 } }
        ]
      },
      b: {
        name: 'Bloom Burst', desc: 'More pins, further.',
        levels: [
          { name: 'Bloom Burst', desc: '16 pins, pierce 2, more range.', cost: 850, set: { pins: 16, range: 7.5, pierce: 2 } },
          { name: 'Grand Bloom', desc: '24 pins, 2 damage, pierce 3.', cost: 2700, set: { pins: 24, dmg: 2, pierce: 3, rate: 1.8 } }
        ]
      }
    }
  },
  catapult: {
    name: 'Pebble Catapult', cost: 450, unlock: 1, foot: 0.95, color: '#9b8f80',
    blurb: 'Lobs pebbles that burst on landing. Blast pops Foil.',
    good: 'Crowds, Foil', weak: 'Rubber (half damage), Mist',
    base: { range: 10, rate: 0.7, dmg: 1, pierce: 14, dtype: 'blast', attack: 'lob', proj: 'pebble', splash: 2.0, flight: 0.55 },
    levels: [
      { name: 'Bigger Pebbles', desc: 'A wider burst, 2 damage.', cost: 240, set: { splash: 2.6, dmg: 2 } },
      { name: 'Quick Arm', desc: 'Throws faster and further.', cost: 400, set: { rate: 1.0, range: 11 } }
    ],
    branches: {
      a: {
        name: 'Boulder', desc: 'Huge rocks that stun.',
        levels: [
          { name: 'Boulder Toss', desc: '6 damage in a big burst; stuns small balloons.', cost: 1150, set: { dmg: 6, splash: 3.2, stun: 0.4, rate: 0.8, pierce: 20, proj: 'boulder' } },
          { name: 'Landslide', desc: '20 damage, a longer stun.', cost: 3700, set: { dmg: 20, splash: 3.8, stun: 0.8, pierce: 30 } }
        ]
      },
      b: {
        name: 'Cluster', desc: 'Pebbles that scatter bomblets.',
        levels: [
          { name: 'Cluster Shot', desc: '6 bomblets scatter from each burst.', cost: 1050, set: { cluster: 6, clusterDmg: 2 } },
          { name: 'Firestorm', desc: '10 burning bomblets, 3 damage each.', cost: 3400, set: { cluster: 10, clusterDmg: 3, dmg: 3, burn: { dps: 2, dur: 3 } } }
        ]
      }
    }
  },
  frost: {
    name: 'Frost Fan', cost: 380, unlock: 2, foot: 0.85, color: '#7fd6ff',
    blurb: 'Blows a freezing gust that slows a cone of balloons.',
    good: 'Slowing everything down for other towers', weak: 'Frost balloons (immune to cold)',
    base: { range: 6, rate: 0.8, dmg: 1, pierce: 40, dtype: 'cold', attack: 'cone', cone: 1.2, slow: 0.6, slowDur: 1.6 },
    levels: [
      { name: 'Chill', desc: 'More range, slows harder.', cost: 190, set: { range: 7, slow: 0.5 } },
      { name: 'Wide Fan', desc: 'A wider gust that lasts longer.', cost: 320, set: { cone: 2.0, slowDur: 2.2 } }
    ],
    branches: {
      a: {
        name: 'Deep Freeze', desc: 'Freezes balloons solid.',
        levels: [
          { name: 'Deep Freeze', desc: 'Freezes small balloons for 1 s; giants slow down.', cost: 1000, set: { freeze: 1.0, dmg: 2, rate: 0.6 } },
          { name: 'Glacier', desc: 'Freezes all around it for 1.6 s, 5 damage.', cost: 3100, set: { freeze: 1.6, dmg: 5, cone: 6.3, range: 8 } }
        ]
      },
      b: {
        name: 'Brittle Wind', desc: 'Chilled balloons take more damage.',
        levels: [
          { name: 'Brittle Wind', desc: 'Balloons it hits take +50% damage for 3 s.', cost: 900, set: { brittle: 0.5, slow: 0.5 } },
          { name: 'Shatter Wind', desc: '+100% damage taken, 3 damage, more range.', cost: 2900, set: { brittle: 1.0, dmg: 3, range: 9 } }
        ]
      }
    }
  },
  hive: {
    name: 'Bee Hive', cost: 520, unlock: 3, foot: 0.85, color: '#ffc43d',
    blurb: 'Sends homing bees. Bees have Sight, so they find Mist.',
    good: 'Mist, balloons that slip past other towers', weak: 'Foil',
    base: { range: 10, rate: 1.0, dmg: 1, pierce: 3, dtype: 'sharp', attack: 'bee', proj: 'bee', speed: 11, bees: 1, life: 4, sight: true },
    levels: [
      { name: 'Two Bees', desc: 'Two bees at a time.', cost: 260, set: { bees: 2 } },
      { name: 'Stingers', desc: '2 damage, faster.', cost: 420, set: { dmg: 2, rate: 1.3 } }
    ],
    branches: {
      a: {
        name: 'Swarm', desc: 'Many more bees.',
        levels: [
          { name: 'Swarm', desc: '4 bees at a time, faster.', cost: 1150, set: { bees: 4, rate: 1.6 } },
          { name: 'Hive Mind', desc: '7 bees, 3 damage, pierce 5.', cost: 3500, set: { bees: 7, dmg: 3, pierce: 5 } }
        ]
      },
      b: {
        name: 'Queen\'s Sting', desc: 'Stings that strip Foil.',
        levels: [
          { name: 'Queen\'s Sting', desc: 'Stings strip Foil\'s armour for good, 3 damage.', cost: 1050, set: { strip: true, dmg: 3 } },
          { name: 'Royal Jelly', desc: '8 damage, 3 bees, pierce 4.', cost: 3300, set: { dmg: 8, bees: 3, pierce: 4 } }
        ]
      }
    }
  },
  mill: {
    name: 'Coin Mill', cost: 900, unlock: 4, foot: 1.15, color: '#e8c170',
    blurb: 'Earns cash at the end of each round. It doesn\'t pop anything.',
    good: 'Building up cash early', weak: 'Doing anything about balloons',
    base: { range: 0, rate: 0, attack: 'none', income: 90 },
    levels: [
      { name: 'Second Sail', desc: 'Earns 160 a round.', cost: 500, set: { income: 160 } },
      { name: 'Grain Store', desc: 'Earns 260 a round.', cost: 900, set: { income: 260 } }
    ],
    branches: {
      a: {
        name: 'Harvest', desc: 'Much more cash.',
        levels: [
          { name: 'Harvest', desc: 'Earns 520 a round.', cost: 2200, set: { income: 520 } },
          { name: 'Golden Harvest', desc: 'Earns 1150 a round.', cost: 5000, set: { income: 1150 } }
        ]
      },
      b: {
        name: 'Trade Winds', desc: 'Towers nearby fire faster.',
        levels: [
          { name: 'Trade Winds', desc: 'Towers within 7 fire 20% faster. Earns 260.', cost: 1800, set: { aura: 7, auraRate: 0.2 } },
          { name: 'Monsoon', desc: 'Towers within 8 fire 35% faster with 10% more range. Earns 400.', cost: 4400, set: { aura: 8, auraRate: 0.35, auraRange: 0.1, income: 400 } }
        ]
      }
    }
  },
  tesla: {
    name: 'Tesla Rod', cost: 700, unlock: 6, foot: 0.85, color: '#9ad0ff',
    blurb: 'Lightning that jumps from balloon to balloon. Shock pops Foil.',
    good: 'Groups, Foil', weak: 'Lone balloons',
    base: { range: 8, rate: 1.0, dmg: 2, pierce: 1, dtype: 'shock', attack: 'chain', chains: 3, chainRange: 3 },
    levels: [
      { name: 'Coil', desc: 'Jumps to 4 balloons, 3 damage.', cost: 340, set: { chains: 4, dmg: 3 } },
      { name: 'Capacitor', desc: 'Faster, with more range.', cost: 540, set: { rate: 1.4, range: 9 } }
    ],
    branches: {
      a: {
        name: 'Storm Crown', desc: 'Lightning that jumps much further.',
        levels: [
          { name: 'Storm Crown', desc: 'Jumps to 8 balloons.', cost: 1450, set: { chains: 8, chainRange: 4 } },
          { name: 'Thunderhead', desc: 'Jumps to 14 balloons, 5 damage, faster.', cost: 4100, set: { chains: 14, dmg: 5, rate: 2 } }
        ]
      },
      b: {
        name: 'Overcharge', desc: 'Huge bolts for giants and bosses.',
        levels: [
          { name: 'Overcharge', desc: '12 damage, triple to giants and bosses.', cost: 1450, set: { dmg: 12, giantMult: 3, chains: 2 } },
          { name: 'Sky Breaker', desc: '30 damage, quadruple to giants and bosses.', cost: 4500, set: { dmg: 30, giantMult: 4, rate: 1.6 } }
        ]
      }
    }
  },
  harpoon: {
    name: 'Harpoon Ballista', cost: 850, unlock: 8, foot: 1.0, color: '#7b5b3a',
    blurb: 'Long range, heavy harpoons. Double damage to giants and bosses.',
    good: 'Giants and bosses', weak: 'Crowds, Foil',
    base: { range: 15, rate: 0.5, dmg: 10, pierce: 2, dtype: 'sharp', attack: 'dart', proj: 'harpoon', speed: 50, giantMult: 2 },
    levels: [
      { name: 'Steel Tips', desc: '16 damage.', cost: 400, set: { dmg: 16 } },
      { name: 'Winch', desc: 'Reloads faster, more range.', cost: 650, set: { rate: 0.7, range: 17 } }
    ],
    branches: {
      a: {
        name: 'Whaler', desc: 'Drags giants back along the path.',
        levels: [
          { name: 'Whaler', desc: 'Hits drag giants 6 back (bosses 2). 25 damage.', cost: 1650, set: { drag: 6, dmg: 25 } },
          { name: 'Leviathan Line', desc: 'Drags 12 back, 60 damage.', cost: 4900, set: { drag: 12, dmg: 60, rate: 0.8 } }
        ]
      },
      b: {
        name: 'Skewer', desc: 'Harpoons that pierce a whole line.',
        levels: [
          { name: 'Skewer', desc: 'Pierce 12, 18 damage.', cost: 1450, set: { pierce: 12, dmg: 18 } },
          { name: 'Kebab Cannon', desc: 'Pierce 30, 40 damage.', cost: 4400, set: { pierce: 30, dmg: 40, speed: 80 } }
        ]
      }
    }
  },
  sun: {
    name: 'Sun Mirror', cost: 1000, unlock: 10, foot: 0.95, color: '#ffb02e',
    blurb: 'Focuses sunlight into a burning beam. Fire melts Frost and pops Foil.',
    good: 'Frost, Foil, tough single balloons', weak: 'Big crowds',
    base: { range: 9, rate: 0, dmg: 6, dtype: 'fire', attack: 'beam', burn: { dps: 1.5, dur: 3 } },
    levels: [
      { name: 'Polished', desc: 'A hotter beam: 10 a second.', cost: 450, set: { dmg: 10 } },
      { name: 'Wide Dish', desc: 'More range, hotter burns.', cost: 700, set: { range: 10.5, burn: { dps: 3, dur: 3 } } }
    ],
    branches: {
      a: {
        name: 'Focus Lens', desc: 'The beam grows stronger the longer it holds.',
        levels: [
          { name: 'Focus Lens', desc: 'Ramps up to 60 a second on one balloon.', cost: 1750, set: { ramp: 60, rampTime: 3 } },
          { name: 'Solar Lance', desc: 'Ramps up to 200 a second.', cost: 5100, set: { ramp: 200, rampTime: 2.5, dmg: 16 } }
        ]
      },
      b: {
        name: 'Flare', desc: 'Leaves the path burning.',
        levels: [
          { name: 'Flare', desc: 'Sets patches of path on fire (4 a second).', cost: 1550, set: { flare: { dps: 4, r: 1.5, dur: 4, every: 0.6 } } },
          { name: 'Wildfire', desc: 'Hotter, wider fires, and a hotter beam.', cost: 4700, set: { flare: { dps: 12, r: 2.0, dur: 4, every: 0.5 }, dmg: 16 } }
        ]
      }
    }
  },
  lantern: {
    name: 'Lantern', cost: 600, unlock: 12, foot: 0.8, color: '#ffe08a',
    blurb: 'Gives Sight and more range to the towers around it.',
    good: 'Mist, making other towers better', weak: 'It doesn\'t attack',
    base: { range: 0, rate: 0, attack: 'none', aura: 7, auraSight: true, auraRange: 0.1 },
    levels: [
      { name: 'Bright Wick', desc: 'Reaches further: +15% range.', cost: 300, set: { aura: 8, auraRange: 0.15 } },
      { name: 'Glass Hood', desc: 'Reaches further still.', cost: 500, set: { aura: 9 } }
    ],
    branches: {
      a: {
        name: 'Beacon', desc: 'Towers nearby fire faster.',
        levels: [
          { name: 'Beacon', desc: '+20% fire rate and +20% range.', cost: 1400, set: { auraRate: 0.2, auraRange: 0.2 } },
          { name: 'Pharos', desc: '+35% fire rate and +25% range.', cost: 3700, set: { auraRate: 0.35, auraRange: 0.25, aura: 10 } }
        ]
      },
      b: {
        name: 'Watchtower', desc: 'Sight far and wide; more damage to bosses.',
        levels: [
          { name: 'Watchtower', desc: 'Sight within 14; towers within 9 do +25% to bosses.', cost: 1300, set: { aura: 9, sightAura: 14, auraBoss: 0.25 } },
          { name: 'Eye of the Isles', desc: 'Sight within 20; +50% to bosses.', cost: 3500, set: { sightAura: 20, auraBoss: 0.5 } }
        ]
      }
    }
  }
};

export const TOWER_ORDER = ['quill', 'pinwheel', 'catapult', 'frost', 'hive', 'mill', 'tesla', 'harpoon', 'sun', 'lantern'];

/** The stats of a tower at a level (1–5) and branch ('a' or 'b', from level 4) */
export function statsOf(kind, level = 1, branch = null) {
  const def = TOWERS[kind];
  const s = { ...def.base };
  for (let l = 2; l <= Math.min(level, 3); l++) Object.assign(s, def.levels[l - 2].set);
  if (level >= 4 && branch) for (let l = 4; l <= level; l++) Object.assign(s, def.branches[branch].levels[l - 4].set);
  return s;
}

/** What the next upgrade is: { level, branch, name, desc, cost } (Normal's cost), or a list of two at level 3, or null at the top */
export function nextUpgrades(kind, level, branch) {
  const def = TOWERS[kind];
  if (level < 3) return [{ level: level + 1, branch: null, ...def.levels[level - 1] }];
  if (level === 3) return ['a', 'b'].map((b) => ({ level: 4, branch: b, ...def.branches[b].levels[0], path: def.branches[b].name, pathDesc: def.branches[b].desc }));
  if (level === 4) return [{ level: 5, branch, ...def.branches[branch].levels[1] }];
  return [];
}

/** The display name of a tower at a level */
export function levelName(kind, level, branch) {
  const def = TOWERS[kind];
  if (level === 1) return def.name;
  if (level <= 3) return def.levels[level - 2].name;
  return def.branches[branch].levels[level - 4].name;
}
