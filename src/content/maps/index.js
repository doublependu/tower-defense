// The five maps, in the order they unlock
import meadow from './meadow.js';
import harbor from './harbor.js';
import peaks from './peaks.js';
import canyon from './canyon.js';
import castle from './castle.js';

export const MAPS = [meadow, harbor, peaks, canyon, castle];
MAPS.forEach((m, i) => { m.index = i; });
export const mapById = (id) => MAPS.find((m) => m.id === id);
