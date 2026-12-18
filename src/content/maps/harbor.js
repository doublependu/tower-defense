// Map 2: Lantern Harbor. The path runs over the docks and crosses itself on a bridge. Towers can't stand in the water. The Kite
// Kraken waits at the end.
import { fbm, inRect, smoothstep } from './kit.js';

export default {
  id: 'harbor',
  name: 'Lantern Harbor',
  blurb: 'Docks, water and a bridge where the path crosses itself. More Zips here.',
  boss: 'kraken',
  size: [60, 36],
  palette: {
    grass: '#86cf68', grass2: '#6dbb55', sand: '#ecd9a4', rock: '#9c9488', path: '#d9c08c', pathEdge: '#b7955e',
    water: '#3a9ad9', wood: '#a8794f', skyTop: '#3f8fd8', skyBottom: '#d6ecfa', fog: '#d4eaf8', sun: '#fff0d0', cliff: '#8a7b6b', under: '#6b5a4c'
  },
  water: -0.9,
  toughness: 1.25,
  paths: [{
    pts: [
      [-37, -2, -6], [-31, -2, 0], [-20, -2], [-8, -2], [6, -2], [13, 2], [13, 9], [8, 12.5], [0, 12.5], [-6, 10],
      [-3, 6, 1.6], [0, 3, 2.6], [0, -2, 2.6], [0, -7, 2.6], [2, -10, 1.4], [6, -13, 0], [16, -12], [23, -7], [27, -1]
    ],
    bridge: [[11, 13]]
  }],
  flavour: { exclude: ['foil'], excludeOn: { easy: ['frost'] }, more: { zip: 1.3 } },
  ground(x, z) {
    // land in the north, the harbour's water in the south, docks over it
    const shore = 6.5 + 1.5 * fbm(x / 8, 0.3, 5);
    if (inRect(x, z, -9.5, 9, 16, 15.5) || inRect(x, z, -4, 15.5, 1, 18) || inRect(x, z, 18, 10, 23, 13)) return { h: 0.15, kind: 'wood' };
    if (z > shore + 1.2) return { h: -1.3, kind: 'water' };
    const beach = smoothstep(shore - 1.5, shore + 1.2, z);
    const h = (0.6 + 0.6 * fbm(x / 10, z / 10, 2)) * (1 - beach) - 1.3 * beach * beach;
    return { h, kind: z > shore - 1.5 ? 'sand' : fbm(x / 5, z / 5, 4) > 0.3 ? 'grass2' : 'grass' };
  },
  props: [
    { kind: 'boat', x: -16, z: 14, r: 0, rot: 0.3 },
    { kind: 'boat', x: 25, z: 15, r: 0, rot: -0.5 },
    { kind: 'crates', x: 3, z: 16.5, r: 0.8 },
    { kind: 'lamp', x: -8, z: 9.5, r: 0.5 },
    { kind: 'lamp', x: 15.5, z: 9.5, r: 0.5 },
    { kind: 'rock', x: -24, z: -12, r: 1.0, s: 1.3 },
    { kind: 'hut', x: -14, z: -11, r: 2.0, rot: 0.2 }
  ],
  trees: { count: 16, species: ['broadleaf-a', 'pine'], seed: 21 }
};
