// Map 4: Ember Canyon. Two paths along canyon floors that join; the mesas between them give height but their cliffs block line of
// sight. The Cinder Zeppelin waits at the end.
import { fbm, plateau } from './kit.js';

export default {
  id: 'canyon',
  name: 'Ember Canyon',
  blurb: 'Two paths that join, between tall mesas. Cliffs block what towers can see.',
  boss: 'cinder',
  size: [60, 36],
  palette: {
    grass: '#c9724a', grass2: '#b8643f', sand: '#dba36e', rock: '#8a4b34', path: '#e0b07c', pathEdge: '#b8804f',
    lava: '#ff6a1f', skyTop: '#c96b4f', skyBottom: '#ffd6a6', fog: '#f2c9a0', sun: '#ffe1b8', cliff: '#7a3f2c', under: '#57301f'
  },
  paths: [
    { pts: [[-37, -12, -6], [-31, -12, 0], [-19, -11], [-11, -6], [-4, -8], [2, -3], [5, 1], [11, 2], [14, -6], [20, -10], [27, -6], [24, 3], [26, 10], [24, 14]] },
    { pts: [[-37, 12, -6], [-31, 12, 0], [-21, 10], [-12, 6], [-6, 8], [0, 5], [5, 1], [11, 2], [14, -6], [20, -10], [27, -6], [24, 3], [26, 10], [24, 14]] }
  ],
  flavour: { more: { foil: 1.3 } },
  ground(x, z) {
    // mesas everywhere, worn down near the paths (terrain.js cuts the canyon floors), with two open basins
    let h = 4.2 + 0.6 * fbm(x / 9, z / 9, 6);
    h -= plateau(x, z, -20, 0, 4.5, 4.2, 2);
    h -= plateau(x, z, 18, 8, 3.5, 4.2, 2);
    const lava = plateau(x, z, -2, 14, 2.2, 1, 0.6) > 0.5 || plateau(x, z, 8, -14, 2.0, 1, 0.6) > 0.5;
    if (lava) return { h: -0.5, kind: 'lava' };
    return { h, kind: fbm(x / 4, z / 4, 2) > 0.25 ? 'grass2' : 'grass' };
  },
  canyon: { floor: 0, width: 3.6, wall: 3.0 },
  props: [
    { kind: 'rock', x: -20, z: 0, r: 1.0, s: 1.4 },
    { kind: 'bones', x: 18, z: 8, r: 0.8 },
    { kind: 'rock', x: 0, z: 15.5, r: 0.8, s: 1.1 }
  ],
  trees: { count: 8, species: ['pine'], seed: 41, dry: true }
};
