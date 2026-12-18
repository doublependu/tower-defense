// Map 1: Windmill Meadow. One long winding path over gentle hills; the windmill on its knoll. The Patchwork Gasbag waits at the end.
import { fbm, bump } from './kit.js';

export default {
  id: 'meadow',
  name: 'Windmill Meadow',
  blurb: 'Gentle hills and one long winding path. A good place to learn.',
  boss: 'gasbag',
  size: [60, 36],
  palette: {
    grass: '#7ccf5b', grass2: '#5fb74a', sand: '#e7d39a', rock: '#a59a8c', path: '#e8cf98', pathEdge: '#c9a86a',
    skyTop: '#4f9be0', skyBottom: '#cfe9fb', fog: '#cfe7f7', sun: '#fff3d6', cliff: '#8f7d6b', under: '#6f5c4f'
  },
  paths: [{
    pts: [
      [-37, -10, -6], [-31, -10, 0], [-22, -10], [-15, -5], [-18, 3], [-13, 11], [-4, 11], [0, 4], [-3, -5], [3, -12],
      [12, -11], [15, -3], [12, 5], [16, 12], [24, 11], [27, 3], [25, -5]
    ]
  }],
  flavour: { exclude: ['foil', 'frost'], excludeOn: { easy: ['mist'] } },
  ground(x, z) {
    let h = 0.9 * fbm(x / 11, z / 11, 3) + 0.5;
    h += bump(x, z, 6, 1, 6, 1.6); // the windmill's knoll
    h += bump(x, z, -24, 6, 7, 1.2);
    h += bump(x, z, 21, -13, 6, 1.0);
    return { h, kind: fbm(x / 6, z / 6, 9) > 0.35 ? 'grass2' : 'grass' };
  },
  props: [
    { kind: 'windmill', x: 6, z: 1, r: 2.0, rot: 0.6 },
    { kind: 'rock', x: -25, z: -2, r: 1.0, s: 1.2 },
    { kind: 'rock', x: 20, z: -2, r: 0.9, s: 1.0 },
    { kind: 'fence', x: -8, z: -14, r: 0, rot: 0.1, s: 6 },
    { kind: 'haybale', x: -22, z: 14, r: 0.9 },
    { kind: 'haybale', x: 9, z: 14, r: 0.9 }
  ],
  trees: { count: 22, species: ['broadleaf-a', 'conifer-a'], seed: 11 }
};
