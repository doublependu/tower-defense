// Seeded randomness (mulberry32, as in board's rng.js), with its state in the open so a battle's snapshot can carry it.
export class Rng {
  constructor(seed = 1) { this.s = seed | 0; } // kept as a signed 32-bit int, as next() leaves it
  /** A number in [0, 1) */
  next() {
    this.s = (this.s + 0x6d2b79f5) | 0;
    let t = Math.imul(this.s ^ (this.s >>> 15), 1 | this.s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }
  range(a, b) { return a + (b - a) * this.next(); }
  int(n) { return Math.floor(this.next() * n); }
  pick(list) { return list[Math.floor(this.next() * list.length)]; }
}

/** A 32-bit hash of a string (FNV-1a with a final mix) */
export function hash32(s) {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  h ^= h >>> 16;
  h = Math.imul(h, 0x85ebca6b);
  h ^= h >>> 13;
  return h >>> 0;
}

/** A fresh random seed (crypto when there is one) */
export function randomSeed() {
  try { return crypto.getRandomValues(new Uint32Array(1))[0] >>> 0; } catch { return (Math.random() * 4294967296) >>> 0; }
}
