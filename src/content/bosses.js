// The bosses: one at the end of each map's battle (ai/plan_0.md, "Maps and bosses"). HP is Normal's (economy.js scales it by
// difficulty). A phase starts each time the boss loses another 1/(phases+1) of its HP; Easy has 2 phases, Normal 3, Hard 4.
export const BOSSES = {
  gasbag: {
    name: 'The Patchwork Gasbag', hp: 920, speed: 1.2, r: 3.0, fly: 4.2, color: '#d98c5f',
    blurb: 'An enormous balloon stitched from a hundred others. At each phase it stitches itself up and drops a ring of Patches.',
    escorts: ['rubber 16 .9 @4', 'patch 14 .8 @14']
  },
  kraken: {
    name: 'The Kite Kraken', hp: 1500, speed: 1.1, r: 2.8, fly: 4.4, color: '#3fb5a8', tentacles: 4,
    blurb: 'A balloon squid trailing four kite tentacles. Each tentacle cut takes 10% of its HP, but makes it faster.',
    escorts: ['zip 24 .5 @3', 'mist 14 .7 @12']
  },
  snowglobe: {
    name: 'The Snowglobe', hp: 280, shell: 220, speed: 1.1, r: 2.7, fly: 4.0, color: '#bfe8ff',
    blurb: 'A balloon core inside an ice shell. Blast, Fire and Shock crack its shell; other hits only chip it. At each phase some of the shell regrows and the nearest tower freezes for 3 s.',
    escorts: ['frost 20 .7 @3', 'rubber 14 .8 @12']
  },
  cinder: {
    name: 'The Cinder Zeppelin', hp: 680, speed: 1.05, r: 3.2, fly: 4.6, color: '#8e2f2f', noSlow: true,
    blurb: 'A soot-black airship. Its embers stop the towers below it for 2 s, and cold doesn\'t slow it.',
    escorts: ['foil 20 .7 @3', 'basket 2 6 @12']
  },
  monarch: {
    name: 'The Balloon Monarch', hp: 800, speed: 1.1, r: 3.4, fly: 4.8, color: '#b34fd1',
    blurb: 'The crowned heart of the Drift. Phase by phase it summons escorts, hides in Mist, and dashes at double speed.',
    escorts: ['foil 20 .6 @3', 'frost 20 .6 @6', 'basket 3 5 @12']
  }
};

export const BOSS_ORDER = ['gasbag', 'kraken', 'snowglobe', 'cinder', 'monarch'];
