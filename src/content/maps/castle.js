// Map 5: Cloudtop Castle. Two entrances join north of the castle, loop round its hill, and leave to the south-east. Everything the
// other maps taught you. The Balloon Monarch waits at the end.
import { fbm, plateau, bump } from './kit.js';

export default {
  id: 'castle',
  name: 'Cloudtop Castle',
  blurb: 'Two entrances and a loop round the castle hill. The Monarch\'s home.',
  boss: 'monarch',
  size: [60, 36],
  palette: {
    grass: '#8bd47a', grass2: '#74c064', sand: '#e4d6a8', rock: '#a29aa8', path: '#d8cfe0', pathEdge: '#ada3b8', stone: '#bdb5c4',
    skyTop: '#7a6fd0', skyBottom: '#ffd9ec', fog: '#efd9ee', sun: '#fff0f6', cliff: '#8d8495', under: '#655c70'
  },
  paths: [
    { pts: [[-37, -7, -6], [-31, -7, 0], [-22, -10], [-12, -12.5], [-2, -13], [-9, -9], [-12.5, 0], [-8, 8.5], [1, 11], [9, 7], [12, -1], [17, 2], [22, 9], [26, 13]] },
    { pts: [[37, -7, -6], [31, -7, 0], [22, -11], [12, -14], [4, -14.5], [-2, -13], [-9, -9], [-12.5, 0], [-8, 8.5], [1, 11], [9, 7], [12, -1], [17, 2], [22, 9], [26, 13]] }
  ],
  ground(x, z) {
    let h = 0.7 + 0.7 * fbm(x / 10, z / 10, 12);
    h += plateau(x, z, 0, -0.5, 6, 3.2, 1.6); // the castle hill
    h += bump(x, z, -24, 10, 6, 1.4);
    const hill = Math.hypot(x, z + 0.5) < 7.2;
    return { h, kind: hill ? 'stone' : fbm(x / 5, z / 5, 3) > 0.3 ? 'grass2' : 'grass', noBuild: hill };
  },
  props: [
    { kind: 'castle', x: 0, z: -0.5, r: 0, rot: 0 },
    { kind: 'rock', x: -26, z: -2, r: 1.0, s: 1.3 },
    { kind: 'banner', x: -14, z: -16, r: 0.5 },
    { kind: 'banner', x: 14, z: -16.5, r: 0.5 },
    { kind: 'rock', x: 27, z: -14, r: 0.9, s: 1.0 }
  ],
  trees: { count: 18, species: ['broadleaf-a', 'conifer-a'], seed: 51 }
};
