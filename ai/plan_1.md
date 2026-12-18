# Plan 1: Longer battles, harder bosses, more towers and heroes

This plan answers `ai/prompt_1.md`. It builds on `ai/plan_0.md` and what `ai/next_0.md` measured, and follows the Spec in
`CLAUDE.md`.

Nothing is implemented yet. This file is the only change to the repo.

## Where things stand

- **The game is plan 0's, finished.** 5 maps, 5 bosses, 10 towers, 10 balloon types and 5 heroes. Battles are Easy 15 rounds, Normal
  25 and Hard 35. The sim is pure JS, deterministic, and runs in Node for the balance scripts.
- **Measured today**, with a scratch script running Casual and the Planner on every map and difficulty (all 15 towers unlocked, seed 7):

  | | Easy (15 rounds) | Normal (25) | Hard (35) |
  |---|---|---|---|
  | Balloons popped in a battle | 660–730 | 1,380–1,450 | 2,030–3,100 |
  | Battle length at 1× | 6–10 min | 11–19 min | 17–31 min |
  | Average round | 23–39 s | 26–44 s | 30–51 s |
  | Most balloons at once | 35–58 | 45–66 | 78–99 |
  | Sim time for one battle (Node) | 0.1–0.2 s | 0.2–0.3 s | 0.35–0.7 s |

  - **A round spawns for only 11–22 s.** The rest of a round is balloons crossing the map (about 30 s for a Puff). So "longer rounds"
    mostly means a longer spawn.
  - **The boss round is the longest**, 80–110 s.
- **How rounds work now** (`src/content/rounds.js`): one hand-written list of 34 rounds. Normal plays 1–24, Hard 1–34, Easy 14 picked
  rounds, then the boss. Freeplay cycles rounds 25–34, denser each time. HP grows 4% a round after a difficulty's `tough` round.
- **Unlocks now** (`src/meta/progress.js`): stars unlock towers (1★ to 12★), and coins from wins buy heroes (400 to 1,400). The
  profile already counts every balloon popped (`stats.pops`), but only when a battle ends.
- **Open items in `ai/next_0.md` that this plan touches:**
  - Hard's balance: Casual wins too often, and the Planner loses Meadow Hard every time.
  - Bolt needs a buff.
  - The campaign bot brings its newest hero, not its best.
  - Ability buttons show initials instead of icons.
  - Towers at the minimum spacing overlap visually.
- **Load budget**: 170.5 KB gzip before interactive (budget 250). The battle chunk, fetched lazily, is 38.9 KB.

## Prompt items

| Prompt item | How | Part |
|---|---|---|
| The boss harder to defeat | More HP for a late-game build, one more phase, a shield at each new phase, faster in its last phase, steadier against stuns and drags, hero abilities capped against it, waves of escorts with giants, and one new twist for each boss (Decision 5) | 4 |
| All rounds longer and a little harder | Each round spawns for about twice as long as today's, with about 15% more balloon HP at the same round number. Later rounds keep growing, with themes and set pieces (Decision 3) | 1 |
| More rounds: Easy 75, Normal 85 | Easy 75, Normal 85 and Hard 100 (Decision 1), with the boss in the last round | 1 |
| More heroes, and they cost more | 4 new heroes, 9 in all. Prices go from 400–1,400 coins to 1,000–7,000 (Decision 8) | 3 |
| More towers | 5 new towers, 15 in all (Decision 6) | 2 |
| Some towers unlock by how many balloons you've popped | The 5 new towers unlock at lifetime pops, from 2,000 to 80,000. The first 10 still unlock with stars. A tower that unlocks mid-battle joins the tray at the end of that round (Decisions 6, 7) | 2 |
| Spec: interactive in 2–3 s | The new towers and effects go in the lazy battle chunk. Only the four new hero models add to the first load, about 5 KB gzip (an estimate). `check-budget` and `loadtime` still gate the build | 2, 3, 5 |
| Spec: weak PCs and entry-level phones | Late rounds keep the number of balloons on screen down by using tougher types, not more of them. Towers are drawn instanced if 50–60 of them cost too many draw calls. `perf` gets a late-game scene and a 30-minute run | 1, 2, 5 |

## Decisions

Tell me if you want any of these changed. **Decisions 1, 2, 6 and 8 are the ones I most want you to confirm.**

1. **Hard has 100 rounds.** The prompt sets Easy at 75 and Normal at 85. Hard keeps a step above them. Each battle still ends with
   its boss in the last round.
2. **Battles get much longer: about an hour on Normal at 1×.**

   | | Easy | Normal | Hard |
   |---|---|---|---|
   | Rounds, the last one being the boss | 75 (was 15) | 85 (was 25) | 100 (was 35) |
   | Target length at 1× | 50–65 min | 65–85 min | 85–110 min |
   | The same at 3× | 17–22 min | 22–28 min | 28–37 min |
   | Lives, starting cash, HP and speed | as now: 150, 700, ×0.85 | as now: 100, 650, ×1 | as now: 50, 600, ×1.15 and 10% faster |
   | Boss phases | 3 (was 2) | 4 (was 3) | 5 (was 4) |

   - **Playing in sittings already works.** The battle is saved at every round's end and "Continue battle" picks it up.
   - **Speed stays 1×, 2× and 3×.** A faster speed could need more sim steps per frame than an entry-level phone can manage in a late
     round. That's not measured; Part 5's `perf` run would show it.
   - **Lives stay as they are** unless the balance check says Easy needs more.
3. **Rounds: written by hand where they teach, composed after that.** Writing 75 + 85 + 100 rounds by hand isn't worth it, and plan 0's
   picked list doesn't stretch that far. Details are under "Rounds".
   - **Rounds 1–30** are one hand-written list for all three difficulties. They're today's rounds, rewritten with about twice the
     spawn time and about 15% more HP, and they still introduce each balloon type in turn.
   - **From round 31**, a composer builds each round from a threat budget, a target spawn time and a theme. It's deterministic: the
     same map, difficulty and round always give the same round, so you can learn them, and the preview by ▶ is exact.
   - **Every 10th round from 40 is a hand-written set piece**, scaled to the difficulty.
   - **Freeplay** keeps composing past the last round.
   - `npm run rounds` prints any map's list, so you can read the rounds without playing them.
4. **One new balloon for the late game: the Sky Barge.** Without it, late rounds can only get harder by sending more Zeppelins, which
   costs frame rate on a weak phone and gets repetitive.
   - It's a flat-bottomed airship with sails. It's the biggest and slowest giant, and it carries two Zeppelins.
   - It first appears around round 55 on Hard, 62 on Normal and 68 on Easy.
5. **Bosses: harder at every difficulty, with one new twist each.** Details are under "Bosses". In short:
   - more HP, re-based for what an 85-round build can do;
   - one more phase;
   - 3 s of shield as each phase starts;
   - 25% faster in its last phase;
   - stuns, freezes and drags last half as long on it;
   - a hero ability takes at most 5% of its HP;
   - escorts come in waves through the fight.
6. **Five new towers, unlocked by balloons popped. The first ten still unlock by stars, and sooner.**
   - The prompt says "some towers", so the original 10 keep their star unlocks.
   - **The star thresholds come down** from 1–12★ to 1–8★. A battle is now about four times longer, so 12★ would take 15 hours or
     more. With 8★, every star tower arrives after Easy on all five maps plus three Normal wins.
   - **The new five unlock at lifetime pops**: 2,000, 8,000, 20,000, 45,000 and 80,000. Those are guesses. Today a 25-round Normal
     battle pops about 1,400, and an 85-round one may pop 10–20 times that.
   - **The target**: the first one arrives during your first battle, and the last after about 8–10 battles. `npm run economy` sets the
     real numbers.
   - **Pops count however a battle ends**, lost battles included.
7. **Pops are counted as they happen, and an unlock lands mid-battle.**
   - At each round's end the battle's new pops are added to the profile. Today that only happens when the battle ends.
   - **When a threshold is crossed**, a card says "New tower: Storm Bell!" and the tower joins the tray for the next round.
   - **It's an `unlock` command in the battle's log**, so replays and saved battles stay exact.
   - **"Retry the round" doesn't take pops back**, and doesn't count them twice.
8. **Four new heroes, every hero costs more, and wins pay more.**
   - **The prices**:

     | Hero | Coins in plan 1 | Coins in plan 0 |
     |---|---|---|
     | Nettle | free | free |
     | Gale | 1,000 | 400 |
     | Ember | 1,800 | 700 |
     | Fern (new) | 2,400 | – |
     | Bolt | 3,000 | 1,000 |
     | Pip (new) | 3,800 | – |
     | Mira | 4,800 | 1,400 |
     | Marlo (new) | 5,800 | – |
     | Wren (new) | 7,000 | – |
     | **All of them** | **29,600** | **3,500** |

   - **Coins per win are tripled**, because a battle is about four times longer. Without that, the first hero would take 6 wins, or
     6–9 hours of play.
   - **The result**: the first hero still takes 2–4 wins, but each win is an hour, not 15 minutes. Every hero takes about 25 wins, where
     plan 0 took about 12.
   - **Coins still come from wins only**, as `ai/prompt_0.md` asked.
9. **Heroes level more slowly, and their abilities keep up with the round.**
   - **The XP table is stretched about 5×.** Level 10 then arrives around round 50 on Normal; today it arrives by about round 22.
   - **Ability damage scales with the round's HP multiplier.** Thousand Quills hurts in round 80 as much as it did in round 20.
   - **A hero ability takes at most 5% of a boss's HP.** Today Mira's Starfall does 2,000, more than a whole Normal boss.
10. **Old autosaves can't be continued.** The saved-battle format goes to version 2 (thorn piles, drills, the unlock command and the
    boss's new state). A battle saved under the 15/25/35-round lists would be confusing to continue under the new ones. If one is
    found, the home page says it can't be continued and drops it. Profiles (coins, stars, heroes, pops) carry over unchanged.
11. **Taken from `ai/next_0.md`'s list**, because this plan touches them anyway:
    - icons for the ability buttons (27 abilities with the new heroes);
    - the campaign bot brings its best hero, not its newest;
    - Bolt's buff;
    - towers at the minimum spacing no longer overlap. With 15 kinds and 40–60 towers late in a battle, it matters more now.
    - Left for later: the island coastline, a sound check on a phone, and real devices. Real devices stay the first "Not verified".
12. **Working in this checkout, on `main`, with no commits or pushes**, as `CLAUDE.md` says. Each Part ends with something that builds
    and passes its checks: a good point for you to commit.

## Design

### Rounds

**Round length.** The spawn time (from the first balloon to the last) at 1×:

| Rounds | Plan 1 target | Today, same rounds |
|---|---|---|
| 1–10 | 18–25 s | 11–15 s |
| 11–30 | 25–35 s | 12–22 s |
| 31–60 | 30–45 s | – |
| 61 to the boss | 35–50 s | – |
| Set pieces (40, 50, …, 90) | up to 60 s | – |
| The boss round | 90–150 s of fight | 80–110 s |

A round lasts its spawn time plus the time the last balloons take to be popped. That's about 15–30 s today.

**Harder.**
- **Rounds 1–30** have about 15% more total HP (children included) than today's round with the same number.
- **After round 30**, the threat budget grows a few percent a round. Hard grows fastest and Easy slowest.
- **HP growth**: today's +4% a round from `tough` becomes a slower curve, because the rounds themselves get bigger. It's a small table
  per difficulty in `rounds.js`, and the balance check tunes it.

**Difficulty in rounds 1–30.** All three difficulties play the same hand-written round. Difficulty sets HP (×0.85, ×1, ×1.15),
numbers (×0.85, ×1, ×1.15) and Hard's speed (10% faster).

**First appearances.** Types up to the Basket appear in rounds 1–30 at every difficulty. The two biggest come later:

| Balloon | Easy | Normal | Hard |
|---|---|---|---|
| Puff, Zip, Bunch, Rubber | 1, 3, 5, 7 | same | same |
| Mist, Foil, Frost, Patch | 11, 14, 17, 20 | same | same |
| Basket | 24 | 24 | 24 |
| Zeppelin | 42 | 36 | 32 |
| **Sky Barge** (new) | 68 | 62 | 55 |

A map's flavour still applies. For example, Meadow leaves out Foil and Frost, and Mist on Easy, and the substitutes stand in.

**The composer** (rounds 31 to the last, and Freeplay) is a pure function of map, difficulty and round number:
1. **The budget**: total HP, children included, from the difficulty's threat curve.
2. **The spawn time**: from the table above.
3. **A theme**, picked by a hash of (map, difficulty, round). The same theme never comes twice in a row.
   - **Rush**: fast, small balloons close together.
   - **Wall**: one tough type, dense.
   - **Mix**: 3–4 types.
   - **Convoy**: giants with escorts.
   - **Swarm**: Bunches and other splitters.
4. **The types**: chosen from those that have appeared by this round, weighted by the theme and the map's favourites. The budget is
   split across 2–4 groups. The count comes from each type's HP, the gaps from the spawn time, and the groups start staggered and
   alternate paths.
5. **A cap of 250 balloons** spawned per round, children not counted. Over the cap, the composer moves to the next tougher type. This
   keeps a late round within what `perf` measures on a phone.

**Set pieces** (every 10th round from 40, hand-written, scaled to the difficulty's budget):

| Round | Set piece |
|---|---|
| 40 | The Foil Wall |
| 50 | A Zeppelin convoy |
| 60 | Mist storm |
| 70 | Everything at once |
| 80 | A Barge and its fleet |
| 90 | Hard only: the Armada, three Barges |

**The boss round** is the boss plus waves of escorts (see "Bosses").

`roundOf(map, n, difficulty)` and `previewOf` keep their signatures, so the sim, the HUD preview and the tests call them as they do
now.

### The Sky Barge

| HP | Speed | Leak | Bounty | Carries | Look |
|---|---|---|---|---|---|
| 1,600 | 0.9 | 400 | 150 | 2 Zeppelins | A flat-bottomed airship with two sails, rigging and a hull, the largest thing in the Drift short of a boss |

- A Sky Barge that leaks costs its leak scaled by the HP it has left, as other giants do (between 30% and 100%). Even a nearly popped
  one costs Hard's whole 50 lives.
- It has its own mesh, as the other giants do, an icon and a Field Guide entry.

### Bosses

**For every boss:**
1. **HP for a late-game build.** First values are 15× today's, and the balance check sets them. The target: the Planner's build at
   Normal's last round kills the boss after it's gone 40–80% of its path.
2. **One more phase:** Easy 3, Normal 4, Hard 5. A phase starts each time the boss loses another 1/(phases+1) of its HP, as now.
3. **A shield as each phase starts:** 3 s (Easy 2, Hard 4) of no damage and no status effects. It shows as a bubble around the boss and
   a glow on its bar.
4. **Enraged in its last phase:** 25% faster (Hard 40%).
5. **Steadier:** stuns, freezes and slows last half as long on a boss. Drags and knockbacks move it at most 2 units.
6. **Abilities can't one-shot it:** a hero ability does at most 5% of the boss's max HP per use.
7. **Escort waves:** each phase sends a wave. It includes Baskets from Normal on, Zeppelins on Hard, and in the Monarch's last phase on
   Hard, a Sky Barge.

**The new twist for each boss:**

| Boss | What it does now | What plan 1 adds |
|---|---|---|
| The Patchwork Gasbag | Stitches back 5% at each phase and drops a ring of Patches | It stitches back 8%. In its last phase it splits into two halves, each with 25% of its max HP, and both must be popped |
| The Kite Kraken | Four kite tentacles; cutting one takes 10% of its HP and makes it faster | Tentacles grow back at each phase, and a cut takes 6%. At each phase a tentacle grabs the nearest tower and holds it (disabled) for 4 s |
| The Snowglobe | An ice shell that only Blast, Fire and Shock crack; 20% regrows at each phase; freezes the nearest tower for 3 s | 40% of the shell regrows, and it freezes the two nearest towers. Its escorts are Frost |
| The Cinder Zeppelin | Every 7 s, embers stop towers within 4 for 2 s; cold doesn't slow it | Embers every 5 s, within 5, for 3 s |
| The Balloon Monarch | Summons escorts, hides in Mist, dashes, summons a Zeppelin | Royal Guard: while any balloon it summoned in this phase is alive, it takes half damage. On Hard it summons a Sky Barge in its last phase |

**The HUD:** the boss bar shows the shield, the enrage and the phase marks. The Gasbag's two halves share one bar, which shows their
total.

### Towers

**The five new towers.** Costs are Normal's, as in plan 0. Each has levels 1–3 in a line, then two branches of levels 4–5, like the
others.

| Tower | Cost | Damage | What it does | Branch A, levels 4–5 | Branch B, levels 4–5 | Unlocks at (balloons popped) |
|---|---|---|---|---|---|---|
| Bramble Planter | 550 | Sharp | Grows a thorn pile on the path within its range every 2.5 s. A pile pops up to 6 balloons and wilts when the round ends. Best near the Lighthouse, as the last line | Iron Thorns: piles of 20 that do 3 damage and strip Foil | Snare Vines: piles hold small balloons for 0.6 s and slow giants | 2,000 |
| Storm Bell | 650 | Blast | Rings every 1.8 s: a shockwave hits everything within 5 and pushes small balloons back 1.5 | Thunder Peal: heavy rings that stun small balloons | Homeward Peal: pushes back 5, giants 2 (not bosses) | 8,000 |
| Rain Maker | 750 | Cold | Hangs a cloud over the stretch of path nearest to it. The rain hits everything under it twice a second and stops Patches mending | Hailstorm: Blast hail that cracks the Snowglobe's shell and pops Foil | Squall: every second, lightning strikes the strongest balloon under the cloud | 20,000 |
| Glider Roost | 950 | Sharp | Two gliders circle the roost 12 units out and dive at balloons. They fly, so cliffs don't block them, but a tunnel still hides what's inside it | Squadron: 4 gliders, then 6 | Bomber Gliders: they drop Blast bombs; at level 5 they hunt the leading balloon anywhere on the map | 45,000 |
| Corkscrew Drill | 1,200 | Sharp | Fires a drill into the strongest giant or boss in range. The drill stays in and bores: its damage grows the longer it holds, until the target pops | Twin Bits: two drills, and they ramp faster | Weak Spot: the drilled target takes +25% damage from every tower (+40% at level 5) | 80,000 |

- **The 3D matters to them.** The Glider Roost covers path behind cliffs. The Rain Maker's cloud and the Bramble Planter's piles go
  only where the tower can see the path.
- **They aren't BTD6 towers renamed.** They're checked against plan 0's Decision 1. Thorn traps, aerial units, area weather and a
  boss-drill are common in the genre. The names, looks and upgrade lines are this game's own.
- **What the Corkscrew Drill is for**: it's the answer to the harder bosses. It's not required: the Harpoon Ballista and Tesla's
  Overcharge also beat bosses.

**Star unlocks for the first ten:** Catapult 1★, Frost Fan 2★, Bee Hive 3★, Coin Mill 4★, Tesla Rod 5★ (was 6), Harpoon Ballista 6★
(was 8), Sun Mirror 7★ (was 10), Lantern 8★ (was 12).

**The tray holds 15 towers and the hero.**
- It scrolls as it does today: down the right in landscape, along the bottom in portrait.
- Keys 1–9 and 0 pick the first ten unlocked towers, and Shift+1–5 the next five.
- `viewports` checks that every button can be scrolled to and dragged out, on a phone in both orientations.

**The Workshop** shows the 15 towers. A star tower says how many ★ it needs. A pop tower shows a bar ("12,340 / 20,000 balloons
popped"). The home page's hint names whichever unlock is closest.

**Tower spacing.** Models shrink about 10% or footprints widen, whichever looks better in `look`, so towers at the minimum spacing don't
overlap.

### Heroes

| Hero | Who | Coins | Plays | Level 3 | Level 6 | Level 10 |
|---|---|---|---|---|---|---|
| Nettle | Hedgehog ranger | Free | As now | As now | As now | As now |
| Gale | Old sky-sailor | 1,000 | As now | As now | As now | As now |
| Ember | Young fire-keeper | 1,800 | As now | As now | As now | As now |
| **Fern** | A frog gardener | 2,400 | Spits seeds (sharp, pierce 3). +3% round cash for each level | Bramble Patch: a thorn patch on the path that pops 40 balloons | Windfall: cash now, 15 × the round number | Overgrowth: roots hold every balloon within 12 (not the boss) for 3 s and hit each for 40 |
| Bolt | Tin robot | 3,000 | One more chain (the buff from `next_0`) | As now | As now | Lightning Net hits 40 balloons |
| **Pip** | A squirrel tinkerer | 3,800 | Acorn bombs (Blast, splash) | Acorn Mines: 6 mines on the path ahead of the leading balloons | Wind-up Turret: a turret beside her for 15 s that fires like a Needle Gatling | Clockwork Barrage: 30 acorn bombs on the thickest crowd |
| Mira | Owl stargazer | 4,800 | As now | As now | As now | Starfall: capped at 5% of a boss's HP, like every ability |
| **Marlo** | A crab dock-hand with an anchor | 5,800 | Short-range anchor slams (Blast), triple damage to giants | Anchor Drop: the strongest giant takes a heavy hit and is stunned for 2 s | Undertow: every giant within 10 is dragged back 6 (a boss 2) | Tidal Surge: a wave rolls back along the path, pushing every balloon but the boss back 10 and hitting each for 80 |
| **Wren** | A girl who rides a kite | 7,000 | Darts from above. She can hover over water and cliffs, sees over walls, and can move every 8 s instead of every 20 | Spotter's Mark: the strongest balloon takes +50% damage for 8 s (a boss +20%) | Kite Dive: she sweeps 25 units of path, hitting each balloon for 40 | Kite Festival: 8 kites attack anywhere on the map for 15 s |

- **The damage numbers are round 1's.** They scale with the round's HP multiplier (Decision 9).
- **Each new hero has a model built in code** with rigid parts, as the others do (`src/render/heroes.js`), and is animated on the home
  island and in the Hero Hall.
- **Ability icons**: each of the 27 abilities gets a small SVG icon in place of the initials.
- **The Hero Hall** fits 9 tabs, in two rows on a phone.

### Coins and XP

- `coinsFor()`: every reward ×3. Map 1 Easy, first win: 120 → 360. Map 5 Hard, first win: 830 → 2,495.
- **The 15 first wins pay about 17,000 coins.** The rest of the 29,600 comes from replays, which pay half.
- `HERO_XP` is stretched about 5×, so level 10 arrives around round 50 on Normal. The XP for each round and each pop stays as it is.

### Saves

- **The battle snapshot goes to version 2.** It adds the thorn piles (they last across a round's end), drills in giants, Rain Maker
  clouds, the boss's new state, and towers unlocked mid-battle. Snapshots are still taken only between rounds.
- **A version 1 autosave can't be continued.** The home page says so once and drops it (Decision 10).
- **The profile format doesn't change.** Pops are already kept in `stats.pops`. Pop unlocks are worked out from that count, the way star
  unlocks are worked out from the stars.

### Rendering and load

- **More towers on the map.** A late battle can have 40–60 towers, and each is its own mesh today. Part 2 measures a 60-tower battle.
  - If it goes over 150 draw calls, or Low in SwiftShader drops under 30 fps, towers are drawn instanced by look (kind, level and
    branch), with one instanced mesh for the bases and one for the heads, turned per instance.
- **More balloons.** The composer's cap and the Sky Barge keep late rounds within plan 0's target: 600 balloons at 30 fps on the mid
  phone at Medium.
- **The new effects** are instanced and pooled, like today's: thorn piles, rain, shockwave rings, gliders and drills.
- **The first load.** The new towers' builders, effects and sim code go in the battle chunk, which loads while you're on the home page.
  - The four hero models are needed on the home island and in the Hero Hall, so they're in the first load. That's about 5 KB gzip, an
    estimate.
  - `check-budget` (250 KB) and `loadtime` (3 s on the slow phone) still gate the build.

## Checks

| Script | What changes |
|---|---|
| `npm test` | The new round lists: every round exists, the boss is last, first appearances match the table, spawn times fall in their bands, no round is over the 250-balloon cap, and the budget never jumps more than 25% from one round to the next (set pieces excepted). Each new tower's rule, each new ability, each boss twist and the shield. The ability cap. Pop unlocks, the `unlock` command in a replay, snapshot v2 and dropping v1 |
| `npm run rounds -- <map> <difficulty> [--from N --to M]` | **New.** Prints the rounds: groups, spawn time, HP budget and the theme |
| `npm run balance` | Runs battles in parallel on every core (12 on this PC), because an 85-round battle takes far longer to simulate. New targets (below). `--only boss` |
| `npm run economy` | Brings the best hero it owns. Reports when each pop tower arrives, in battles and hours |
| `npm run stress` | Hard to round 100, then Freeplay to 130, on every map. Fails over 600 balloons at once or a worst step over 4 ms |
| `npm run perf` | A late-game scene: round 80 with 50 towers at levels 3–5. A 30-minute run at 3× on Low: memory and frame time stay flat |
| `npm run play` | A whole Easy battle at 3× through the interface on a laptop, about 20 minutes. On a phone, a run that starts from a saved round 60 (through a new test hook) and goes through the boss |
| `npm run viewports` | A tray of 16 buttons, scrolled and dragged. The Hero Hall with 9 heroes, and the Workshop with its pop bars |

**The balance targets for plan 1** (plan 0's in brackets):
- **Easy:** Casual wins every map in at least 90% of seeds [80–95%]. Novice wins Map 1 in at least 50% [70%] and reaches round 50 in
  at least 90%.
- **Normal:** Casual wins 40–70% [50–80%], and the Planner at least 90% [95%].
- **Hard:** Casual wins at most 25% [35%], and the Planner 50–85% [60–90%].
- **The boss is harder:**
  - On Normal, 40–70% of Casual's losses are in the boss round.
  - The Planner's boss fight on Normal lasts at least 45 s, and the boss gets at least 40% along its path.
  - On Hard, 30–60% of the Planner's losses are in the boss round [as before].
- **Rounds are longer:** spawn times fall within the bands above, at least 1.6× today's for rounds 1–30.
- **No spikes:** before the boss, no round costs Casual more than 20% of its lives [25%].
- **Battle length:** within Decision 2's table.
- **Every tower can carry a win:** the Planner, restricted to one tower and one support, wins Normal on maps 1–3 with each damage tower,
  the new five included. Every branch appears in some winning build.
- **Heroes are even:** each of the 9 is within 10 points of the average.
- **The economy:**
  - the first hero after 2–4 wins, and every hero after 22–30;
  - the first pop tower during the first battle, and all five by battle 10;
  - every star tower by 8★.

The bots get what long battles need:
- more towers as the rounds go on (Novice's cap of 8 grows with the round);
- levels 4–5 everywhere;
- the new towers: the Bramble Planter near the exit, the Rain Maker over a bend, and the Drill saved for giants and the boss;
- the new heroes' abilities.

## Parts

Every Part ends with `npm test`, `npm run build` and `npm run deploy -- --dry-run` passing.

### Part 1: Rounds and difficulty

- **`DIFFICULTIES`**: 75, 85 and 100 rounds, and the new HP curves.
- **`rounds.js`**:
  - hand-written rounds 1–30 and the set pieces;
  - the composer, the themes and the first-appearance table;
  - Freeplay through the composer.
- **The Sky Barge**: in the sim, its model, its icon and its Field Guide entry.
- **Snapshot v2**, and dropping v1 autosaves.
- **The bots** for long battles. `balance` in parallel, with the new targets. `stress` to round 130.
- **`npm run rounds`.**
- **Done when:**
  - the round tests pass;
  - you've had the `rounds` printout for the three difficulties on Meadow to read;
  - an 85-round Normal battle simulates in under 5 s on this PC;
  - `stress` is clean.

### Part 2: Five new towers and pop unlocks

- **The towers**: content, sim (piles on the path, rings, the cloud, gliders and drills), models for every level and both branches,
  icons, sounds, and their Workshop and Field Guide entries.
- **Pop unlocks**:
  - in `progress.js`, a tower unlocks by stars or by pops;
  - the Workshop's bars and the home hint;
  - pops counted at each round's end;
  - the `unlock` command and its card.
- **The star thresholds** move to 1–8★.
- **The tray** with 16 buttons, and Shift+1–5.
- **Tower spacing.** Draw calls measured with 60 towers, and instancing if the numbers call for it.
- **Done when:**
  - each new tower's tests pass;
  - the Planner wins Normal on Map 1 restricted to each new tower;
  - on a phone, `play` drags a tower out of a scrolled tray;
  - `perf` still holds plan 0's numbers with 60 towers.

### Part 3: Four new heroes, prices and coins

- **Fern, Pip, Marlo and Wren**: content, abilities in the sim, models, and their place on the home island and in the Hero Hall.
- **Icons** for all 27 abilities.
- **The new prices, coins ×3, the stretched XP**, abilities that scale with the round, and Bolt's buff.
- **`economy`** brings the best hero.
- **Done when:**
  - each ability's tests pass;
  - a new profile in the browser wins a battle, is paid the new coins, and buys and brings Gale;
  - `economy`'s first numbers are in hand for Part 5.

### Part 4: Harder bosses

- **The rules for every boss**: the shield, the enrage, steadier against effects, the ability cap, phases 3/4/5 and the escort waves.
  HP re-based.
- **The five twists.**
- **The boss bar**: the shield, the enrage, and the Gasbag's halves.
- **Done when:**
  - every twist has a test;
  - a first `balance --only boss` run is in hand for Part 5.

### Part 5: Balance, playtests, performance and docs

- **The balance loop**: `balance` and `economy` against the targets, tuning `src/content/` until they're met.
- **In the browser**: the full Easy battle at 3× on a laptop, the late-game phone run, `viewports`, `perf` (Cloudtop Castle Hard's
  boss round is the heaviest), `loadtime`, and `look` and `reel` for your review.
- **The docs**: the README's feature list and round counts, and `ai/next_1.md` with what was built, every number measured, and what's
  next.
- **Done when:** every target is met, or `ai/next_1.md` names the ones that aren't, with their numbers.

## Not in plan 1

- The boss appearing more than once in a battle (a visit mid-battle, then the end). Say if you'd like it: with 85 rounds, a midpoint
  visit would break up the long stretch.
- Hero levels past 10, and hero skins.
- More maps.
- A speed above 3× (Decision 2).
- From `ai/next_0.md`: the island coastline, the sound check on a phone speaker, and real devices.

## Not verified

- **Real weak hardware**, still. Late rounds with 50+ towers are the new worst case on an Intel UHD laptop or an entry-level phone.
  Here they can only be stood in for, by slowing the CPU and with SwiftShader.
- **How many balloons an 85-round battle pops.** The pop thresholds are guesses until Part 2's `economy` run.
- **Whether an hour-long battle is fun.** Scripts can show that the rounds aren't repetitive in what they contain (themes, set pieces,
  new types and towers arriving mid-battle). Only you can tell whether the middle drags.
- **Every size, time, frame rate and price in this plan is an estimate** until the Parts measure them.

## Risks

1. **The middle of a long battle drags.**
   - Mitigation: themes that never repeat back to back, a set piece every 10 rounds, the Zeppelin and the Sky Barge arriving late,
     and pop towers unlocking mid-battle.
   - The round counts are one number each in `economy.js` if you want to change them after playing.
2. **Balance over 85–100 rounds is harder, and slower to check.** One battle now takes seconds to simulate, not a fraction of a second.
   - Parallel runs keep a full `balance` to a few minutes.
   - `--only` runs one part.
3. **Late rounds on weak devices.** More towers and tougher crowds. Mitigations: the composer's cap, the Sky Barge, instanced towers if
   needed, and the governor, which lowers resolution first.
4. **Scope.** 5 towers with 7 looks each, 4 heroes with models and abilities, 27 icons, a new giant, the composer, and 5 bosses
   reworked.
   - If it runs long, Wren and the Glider Roost move to plan 2. Neither is needed for the rest to make sense.
5. **Drifting toward BTD6.** More towers and heroes mean more chances to drift. Names, looks and upgrade lines are checked against plan
   0's Decision 1 as they're added.
6. **A battle saved before this plan is lost** (Decision 10). Profiles aren't.

## Files

```
src/content/economy.js        rounds 75/85/100, boss phases 3/4/5, HP curves, coins ×3
src/content/rounds.js         hand-written rounds 1–30 and set pieces, the composer, first appearances
src/content/balloons.js       + Sky Barge
src/content/bosses.js         HP, shields, enrage, escort waves, the twists
src/content/towers.js         + bramble, bell, rain, glider, drill; star thresholds 1–8; pop thresholds
src/content/heroes.js         + Fern, Pip, Marlo, Wren; prices; XP ×5; ability scaling and the boss cap
src/sim/battle.js             piles, rings, cloud, gliders, drills; boss rules and twists; new abilities; unlock command;
                              snapshot v2
src/meta/progress.js          unlocks by stars or pops; next unlock of either kind
src/battle/controller.js      pops counted each round; unlock cards and command; v1 autosave dropped
src/battle/hud.js, hud.css    16-button tray, Shift+1–5, ability icons, boss shield and enrage
src/battle/input.js           Shift+1–5
src/battle/view.js            the new towers' effects
src/render/towers.js          5 new towers, every level and branch; spacing; instancing if needed
src/render/heroes.js          4 new heroes
src/render/balloons.js        Sky Barge; boss shield, enrage, the Gasbag's halves
src/render/fx.js              thorn piles, rain, shockwaves, gliders, drills
src/shell/ui.js               Workshop with pop bars, Hero Hall with 9, home hint, the dropped-save message
src/shell/icons.js            5 towers, 4 heroes, Sky Barge, 27 abilities
src/audio/synth.js            bell, rain, drill, glider sounds
src/debug/testHooks.js        load a saved round (for late-game play and perf)
playtest/strategies/index.mjs long battles, new towers and heroes
playtest/balance.mjs          parallel, plan 1 targets, --only boss
playtest/economy.mjs          best hero, pop unlock arrivals
playtest/stress.mjs           Hard to 100, Freeplay to 130
playtest/rounds.mjs           new: prints a round list
playtest/play.mjs, viewports.mjs   long and late-game runs, the bigger tray and Hero Hall
tools/perf.mjs                late-game scene, 30-minute run
tests/*.test.mjs              rounds, towers, abilities, bosses, unlocks, snapshots
package.json                  + "rounds" script
README.md                     features, round counts, unlocks
ai/plan_1.md                  this file
ai/next_1.md                  written at the end of Part 5
```
