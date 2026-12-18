// Map 3: Frostpeak Terraces. The path steps down three snowy terraces and through a tunnel in the peak. Higher terraces give towers
// more range; nothing sees into the tunnel. The Snowglobe waits at the end.
import { fbm, bump, smoothstep } from './kit.js';

const terrace = (z) => 4 - 2 * smoothstep(-6.6, -5.4, z) - 2 * smoothstep(5.4, 6.6, z);

export default {
  id: 'peaks',
  name: 'Frostpeak Terraces',
  blurb: 'Three snowy terraces and a tunnel through the peak. High ground gives towers more range.',
  boss: 'snowglobe',
  size: [60, 36],
  palette: {
    grass: '#eef5fb', grass2: '#dfeaf5', sand: '#d8e4ee', rock: '#8d97a6', path: '#c9d3df', pathEdge: '#9eabbb',
    skyTop: '#6c9fd6', skyBottom: '#eaf3fb', fog: '#e4eef8', sun: '#fdfbff', cliff: '#7b8594', under: '#5c6573', snow: true
  },
  paths: [{
    pts: [
      [-37, -13, -4], [-31, -13, 4], [-18, -13, 4], [-9, -11, 4], [-4, -8.5, 4], [-4, -3.2, 2], [-12, -2, 2], [-19, 1, 2],
      [-15, 4, 2], [-5, 3, 2], [3, 1, 2], [9, 0, 2], [15, -1, 2], [21, 1, 2], [23, 4, 2], [21, 8.6, 0], [11, 11, 0],
      [0, 12.5, 0], [-11, 13, 0], [-21, 12, 0], [-26, 9, 0]
    ],
    tunnel: [[10, 12]]
  }],
  flavour: { excludeOn: { easy: ['foil'] }, more: { frost: 1.3 } },
  ground(x, z) {
    let h = terrace(z) + 0.25 * fbm(x / 7, z / 7, 8);
    h += bump(x, z, 9, -0.2, 6.5, 5.5); // the peak, with the tunnel through it
    h += bump(x, z, 27, -12, 5, 2.5);
    return { h, kind: fbm(x / 5, z / 5, 1) > 0.3 ? 'grass2' : 'grass' };
  },
  props: [
    { kind: 'tunnel', x: 3.5, z: 1, r: 0, rot: Math.PI / 2 - 0.15 },
    { kind: 'tunnel', x: 15, z: -1, r: 0, rot: -Math.PI / 2 - 0.15 },
    { kind: 'rock', x: -26, z: -4, r: 1.0, s: 1.4 },
    { kind: 'snowman', x: -24, z: 4, r: 0.7 },
    { kind: 'rock', x: 26, z: 13, r: 1.0, s: 1.2 }
  ],
  trees: { count: 20, species: ['pine', 'conifer-a'], seed: 31, snow: true }
};
