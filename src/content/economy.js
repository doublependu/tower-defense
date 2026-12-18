// Difficulty, cash, coins and stars (ai/plan_0.md, Decisions 4 and 5). Every number here is a first pass for the balance scripts
// (npm run balance, npm run economy) to tune.
export const DIFFICULTIES = {
  easy: { name: 'Easy', rounds: 15, lives: 150, cash: 700, hp: 0.85, speed: 1.0, cost: 0.85, phases: 2, boss: 0.55, tough: 12, coins: 1 },
  normal: { name: 'Normal', rounds: 25, lives: 100, cash: 650, hp: 1.0, speed: 1.0, cost: 1.0, phases: 3, boss: 1.2, tough: 14, coins: 1.6 },
  hard: { name: 'Hard', rounds: 35, lives: 50, cash: 600, hp: 1.15, speed: 1.1, cost: 1.1, phases: 4, boss: 2.1, tough: 28, coins: 2.6 }
};
export const DIFFICULTY_ORDER = ['easy', 'normal', 'hard'];

/** HP grows by this much a round after the difficulty's `tough` round */
export const TOUGH_PER_ROUND = 0.04;

/** Cash at the end of round n (1-based) */
export const roundBonus = (n) => 90 + 8 * n;

/** Selling refunds this share of what was spent */
export const SELL_RATE = 0.7;

/** A tower's or upgrade's price at a difficulty, rounded to 5 */
export const priceAt = (cost, difficulty) => Math.round((cost * DIFFICULTIES[difficulty].cost) / 5) * 5;

/** Coins for a win: more for later maps and harder difficulties, doubled the first time */
export function coinsFor(mapIndex, difficulty, first) {
  const base = 60 + 25 * mapIndex;
  return Math.round((base * DIFFICULTIES[difficulty].coins * (first ? 2 : 1)) / 5) * 5;
}

/** Hero XP at the end of round n */
export const roundXp = (n) => 24 + 5 * n;
