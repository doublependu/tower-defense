// The Drift: every balloon type (ai/plan_0.md, "Balloons"). Speeds are world units a second (a typical path is about 120 units, so a
// Puff crosses in about 30 s). `leak` is the lives lost if it reaches the Lighthouse (children included); `bounty` the cash for
// popping it; `r` its radius on the ground plane, for hits; `fly` how high it floats over the path.
export const BALLOONS = {
  puff: {
    name: 'Puff', hp: 1, speed: 4.0, leak: 1, bounty: 1, r: 0.42, fly: 1.5, color: '#ff6f91',
    blurb: 'A small, slow, friendly-looking balloon. One hit pops it.'
  },
  zip: {
    name: 'Zip', hp: 2, speed: 7.0, leak: 2, bounty: 2, r: 0.38, fly: 1.5, color: '#ffd166',
    blurb: 'Fast. It streams past towers that fire slowly.'
  },
  bunch: {
    name: 'Bunch', hp: 3, speed: 3.6, leak: 7, bounty: 2, r: 0.62, fly: 1.6, color: '#ff9f5a', children: [['puff', 4]],
    blurb: 'Four Puffs tied together. Pop the knot and they all fly free.'
  },
  rubber: {
    name: 'Rubber', hp: 12, speed: 3.2, leak: 12, bounty: 5, r: 0.6, fly: 1.6, color: '#7b61ff', traits: { rubber: true },
    blurb: 'Thick and bouncy. Blast does only half damage to it.'
  },
  mist: {
    name: 'Mist', hp: 5, speed: 4.6, leak: 5, bounty: 4, r: 0.48, fly: 1.7, color: '#d8ecff', traits: { mist: true },
    blurb: 'See-through. Only towers with Sight can aim at it: the Bee Hive, the Lantern, Longshot and some heroes.'
  },
  foil: {
    name: 'Foil', hp: 10, speed: 3.6, leak: 10, bounty: 6, r: 0.5, fly: 1.6, color: '#c9d3e0', traits: { foil: true },
    blurb: 'Shiny mylar. Sharp hits only chip 1 HP off it. Try Blast, Fire or Shock.'
  },
  frost: {
    name: 'Frost', hp: 8, speed: 4.0, leak: 8, bounty: 5, r: 0.5, fly: 1.6, color: '#8fe3ff', traits: { frost: true },
    blurb: 'Frozen solid. It can\'t be slowed or frozen, and Fire does double damage to it.'
  },
  patch: {
    name: 'Patch', hp: 8, speed: 4.0, leak: 8, bounty: 5, r: 0.5, fly: 1.6, color: '#7ed957', traits: { patch: true },
    blurb: 'Stitched together. If nothing hits it for 2 s it starts mending, 1 HP a second.'
  },
  basket: {
    name: 'Basket', hp: 120, speed: 2.0, leak: 40, bounty: 25, r: 1.25, fly: 3.0, color: '#ff8a3d', giant: true, children: [['rubber', 6]],
    blurb: 'A giant hot-air balloon. Six Rubbers ride in its basket.'
  },
  zeppelin: {
    name: 'Zeppelin', hp: 600, speed: 1.6, leak: 150, bounty: 60, r: 1.9, fly: 3.4, color: '#e94f64', giant: true,
    drops: [['bunch', 3]], children: [['rubber', 3], ['foil', 3], ['frost', 2], ['patch', 2]],
    blurb: 'A striped airship. It drops Bunches as it loses HP, and ten balloons spill out when it pops.'
  },
  // A boss's parts: the Kite Kraken's tentacles
  tentacle: {
    name: 'Kite tentacle', hp: 300, speed: 1.2, leak: 0, bounty: 30, r: 0.9, fly: 2.6, color: '#46c2b4', giant: true, part: true,
    blurb: 'One of the Kraken\'s four kites. Cutting it hurts the Kraken but makes it angrier.'
  }
};

/** The order they appear in the Field Guide */
export const BALLOON_ORDER = ['puff', 'zip', 'bunch', 'rubber', 'mist', 'foil', 'frost', 'patch', 'basket', 'zeppelin'];

/** The lives a balloon costs if it gets through, children included */
export function leakOf(type) {
  const b = BALLOONS[type];
  return b.leak;
}

/** The total HP a balloon brings, children included (for balance reports) */
export function totalHp(type) {
  const b = BALLOONS[type];
  let hp = b.hp;
  for (const [c, n] of b.children ?? []) hp += n * totalHp(c);
  for (const [c, n] of b.drops ?? []) hp += 3 * n * totalHp(c);
  return hp;
}
