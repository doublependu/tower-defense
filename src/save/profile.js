// What's kept between visits (ai/plan_0.md, "Saving"), in localStorage: the profile (coins, stars, heroes, stats, what you've seen),
// the settings, and the battle autosave (a snapshot from the start of the round). Older saves are migrated; the migrations are tested.
export const KEYS = { profile: 'popisles.profile.v1', settings: 'popisles.settings.v1', battle: 'popisles.battle.v1' };
export const PROFILE_VERSION = 2;

export const store = {
  get(key, fallback = null) {
    try { const s = globalThis.localStorage?.getItem(key); return s ? JSON.parse(s) : fallback; } catch { return fallback; }
  },
  set(key, value) {
    try { globalThis.localStorage?.setItem(key, JSON.stringify(value)); return true; } catch { return false; }
  },
  remove(key) { try { globalThis.localStorage?.removeItem(key); } catch { /* ignore */ } }
};

export function newProfile() {
  return {
    v: PROFILE_VERSION, coins: 0, stars: {}, heroes: ['nettle'], hero: 'nettle', tipsDone: false,
    stats: { played: 0, wins: 0, losses: 0, pops: 0, leaked: 0, best: {} },
    seen: { balloons: [], bosses: [] }, wins: {}, created: Date.now()
  };
}

/** Brings any saved profile up to the current version (or a fresh one if it can't be read) */
export function migrate(p) {
  if (!p || typeof p !== 'object') return newProfile();
  const out = { ...newProfile(), ...p };
  // v1 (before plan 0's last part) kept stars as a list of "map:difficulty" strings
  if (!p.v || p.v < 2) {
    if (Array.isArray(p.stars)) {
      out.stars = {};
      for (const s of p.stars) {
        const [map, diff] = String(s).split(':');
        if (map && diff) (out.stars[map] ??= {})[diff] = true;
      }
    }
    out.v = 2;
  }
  out.coins = Math.max(0, Math.floor(Number(out.coins) || 0));
  if (!Array.isArray(out.heroes) || !out.heroes.includes('nettle')) out.heroes = ['nettle', ...(Array.isArray(out.heroes) ? out.heroes : [])];
  if (!out.heroes.includes(out.hero)) out.hero = 'nettle';
  out.stats = { ...newProfile().stats, ...(out.stats || {}) };
  out.seen = { balloons: [...(out.seen?.balloons || [])], bosses: [...(out.seen?.bosses || [])] };
  if (typeof out.stars !== 'object' || Array.isArray(out.stars)) out.stars = {};
  return out;
}

export const DEFAULT_SETTINGS = {
  graphics: 'auto', sound: true, volume: 0.7, music: 0.35, effects: 'full', autoStart: false, rings: 'selected', placeOnRelease: false,
  leftTray: false, reducedMotion: null
};

export class Saves {
  loadProfile() { return migrate(store.get(KEYS.profile, null)); }
  saveProfile(p) { return store.set(KEYS.profile, p); }
  loadSettings() {
    const s = { ...DEFAULT_SETTINGS, ...(store.get(KEYS.settings, {}) || {}) };
    if (s.reducedMotion === null) s.reducedMotion = typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches;
    return s;
  }
  saveSettings(s) { return store.set(KEYS.settings, s); }
  loadBattle() {
    const b = store.get(KEYS.battle, null);
    return b && b.snap && b.snap.v ? b : null;
  }
  saveBattle(b) { return store.set(KEYS.battle, b); }
  clearBattle() { store.remove(KEYS.battle); }
  reset() { store.remove(KEYS.profile); store.remove(KEYS.battle); }
}
