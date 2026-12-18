// Stars, coins and unlocks (ai/plan_0.md, Decision 4): stars from your first win at each map and difficulty unlock towers; coins from
// wins buy heroes; a map opens when the one before it has been won at any difficulty.
import { TOWERS, TOWER_ORDER } from '../content/towers.js';
import { HEROES } from '../content/heroes.js';
import { coinsFor, DIFFICULTY_ORDER } from '../content/economy.js';
import { MAPS } from '../content/maps/index.js';

export const starsOf = (p) => Object.values(p.stars ?? {}).reduce((n, m) => n + DIFFICULTY_ORDER.filter((d) => m?.[d]).length, 0);
export const unlockedTowers = (p) => TOWER_ORDER.filter((k) => TOWERS[k].unlock <= starsOf(p));
export const mapStars = (p, id) => DIFFICULTY_ORDER.filter((d) => p.stars?.[id]?.[d]).length;

/** The next tower to unlock: { kind, need } or null */
export function nextUnlock(p) {
  const s = starsOf(p);
  const k = TOWER_ORDER.find((t) => TOWERS[t].unlock > s);
  return k ? { kind: k, need: TOWERS[k].unlock - s, at: TOWERS[k].unlock } : null;
}

export const mapOpen = (p, index) => index === 0 || mapStars(p, MAPS[index - 1].id) > 0;

/**
 * Records a win and pays for it: { coins, first, star, unlocked: [tower kinds newly unlocked], mapOpened }. Changes the profile.
 */
export function rewardWin(p, mapId, difficulty) {
  const map = MAPS.find((m) => m.id === mapId);
  const before = unlockedTowers(p);
  const first = !p.stars?.[mapId]?.[difficulty];
  const coins = coinsFor(map.index, difficulty, first);
  p.coins += coins;
  (p.stars[mapId] ??= {})[difficulty] = true;
  p.wins[`${mapId}:${difficulty}`] = (p.wins[`${mapId}:${difficulty}`] ?? 0) + 1;
  p.stats.wins++;
  const unlocked = unlockedTowers(p).filter((k) => !before.includes(k));
  const next = MAPS[map.index + 1];
  const mapOpened = first && next && mapStars(p, mapId) === 1 ? next.id : null;
  return { coins, first, star: first, unlocked, mapOpened };
}

export function recordLoss(p) { p.stats.losses++; }

export function buyHero(p, id) {
  const h = HEROES[id];
  if (!h) return { ok: false, reason: 'no such hero' };
  if (p.heroes.includes(id)) return { ok: false, reason: 'already yours' };
  if (p.coins < h.price) return { ok: false, reason: `needs ${h.price - p.coins} more coins` };
  p.coins -= h.price;
  p.heroes.push(id);
  p.hero = id;
  return { ok: true };
}
