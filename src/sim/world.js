// A map's paths and terrain, built once per map and shared by every battle on it (and by the renderer).
import { PathTrack, controlPoints } from './path.js';
import { Terrain } from './terrain.js';

const cache = new Map();

export function worldOf(map) {
  let w = cache.get(map.id);
  if (!w) {
    const tracks = map.paths.map((p) => new PathTrack(controlPoints(map, p)));
    const terrain = new Terrain(map, tracks);
    w = { map, tracks, terrain };
    cache.set(map.id, w);
  }
  return w;
}
