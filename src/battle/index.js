// The battle chunk's entry: loaded after the home page is interactive (ai/plan_0.md, "Loading").
import { BattleController } from './controller.js';

export function startBattle(app, { map, difficulty, hero, resume = null }) {
  return new BattleController(app, { map, difficulty, hero, resume });
}
