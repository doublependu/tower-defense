# Plan 0: Pop Isles, a 3D tower defense on the sky islands

This plan answers `ai/prompt_0.md` and follows the Spec in `CLAUDE.md`.

Nothing is implemented yet. This file is the only change to the repo.

"Pop Isles" is a working title (Decision 1). It's one string, so it's easy to change.

## Where things stand

- **This repo is still the static web game template.** It has the template's `README.md`, `CLAUDE.md`, a Node `.gitignore`, the
  GPL-3.0 `LICENSE` and `ai/prompt_0.md`. There's no code and no `package.json`. The remote is `github.com/doublependu/tower-defense`.
- **The newest code to build on is in the sibling repos.** This plan ports from them rather than starting over.
  - **`board/shared`** (plan 0 done on 2026-12-08) is the newest base:
    - the device probe, 2 s benchmark and governor (`src/quality.js`), including Part 8's fix for the GPU memory that leaked when
      the graphics level changed;
    - the stage, camera fit, toon materials with outlines, post, particles, sky and clouds (`src/render/`);
    - the trees baked from tree.js (`assets/trees/*.bin`, MIT) and their loader (`render/environment/trees.js`);
    - the shell, boot and test hooks (`src/shell/`), versioned saves (`src/save/slots.js`), the seeded RNG (`src/rng.js`) and
      the synthesized sound (`src/audio/synth.js`);
    - the checks (`tools/`): `check-budget`, `check-dist`, `loadtime`, `perf`, `predeploy`, the human driver
      `play/human.mjs` (minimum-jerk pointer paths, real touch over CDP), `play/lib.mjs`, `viewports`, `look` and `reel`.
  - **`card/shared/vite.js`** has two things board doesn't:
    - `cspFor()`, a Content-Security-Policy that already allows Cloudflare's analytics beacon. Board's `ai/prompt_1.md` reports
      the console error you get without it, so this repo starts with it allowed.
    - `headersFor()`, which serves the offline file with `no-transform`, so Cloudflare doesn't inject the beacon into a file that's
      meant to work without a network.
  - **`chess`** is the layout for a single game: one package, `wrangler.jsonc` at the root, `npm run deploy` with a clean-tree
    check.
- **What those games measured** (board's `ai/next_0.md`), as a guide to what's possible:
  - 202–219 KB gzip before play;
  - interactive in 0.3–0.5 s on a laptop, about 0.8 s on the mid-phone profile and 1.1–1.2 s on the slow-phone profile;
  - 60 fps on this PC's GPU at every level, and 12–18 fps on Low in SwiftShader (the software stand-in for the weakest GPUs).
- **Not reused here:** the bots, p3p2 rooms, Rapier, three-pinata and the lesson engine. Decisions 9–11 say why.
- **Tools on this PC**: Node 24.18, npm 11.16 and Chrome. There's no `gh`, so I couldn't check whether the GitHub repo is public.
- **The current releases** (checked today): three 0.187.0, vite 8.4.4, vite-plugin-singlefile 2.3.4, playwright-core 1.66.0 and
  wrangler 4.176.0.

## Prompt items

| Prompt item | How | Part |
|---|---|---|
| A tower defense game like BTD6 | Balloons float along a path over sky islands, and you build towers to pop them before they reach the Lighthouse. It's an original game in the genre, not a copy of BTD6 (Decision 1) | 2, 3 |
| Towers that you need to unlock | 10 towers. You start with 2, and stars from wins unlock the other 8 (Decision 4) | 4, 5 |
| Upgrading towers while you play | Each tower has 5 levels: 3 in a line, then a choice of two branches for levels 4 and 5. You pay with in-battle cash (Decision 6) | 2, 4 |
| A home page where you get heroes with money won in games | The home island: Play, Heroes, Towers, Field Guide and Settings. Coins from wins buy heroes in the Hero Hall. You start with one hero and can buy four more (Decision 4) | 1, 5 |
| Balloon types with different HP, harder each round | 8 balloon types plus 2 giants, each with its own HP, speed, shape and trait. Rounds add types, numbers, density and HP as they go | 2, 4, 6 |
| Bosses at the very end of each battle | The last round of every battle is a boss, one per map, with phases and a gimmick to plan for. On Hard it has an extra phase | 6 |
| 3D | three.js on WebGL2. Terraces give towers more range, cliffs and tunnels block their line of sight, and the camera zooms and pans | 1, 3, 6 |
| "Fork me on GitHub" and "More games on Maize.Live" on the loading and pause screens | On both screens, plus "Download to play offline". The fork corner links `github.com/doublependu/tower-defense` | 1 |
| A static website on Cloudflare with wrangler, preview URLs off | An assets-only Worker with `"preview_urls": false` (Decision 2) | 1 |
| `v.<first 4 of commit>` in an unused corner | Bottom-left of the play area. `viewports` checks that nothing covers it | 1 |
| Full screen and responsive; rotation mid-game; no stuck zoom | The camera turns the map to fit portrait or landscape and refits when you rotate the phone mid-battle. A pinch zooms the game camera, never the page, and ⌖ resets it | 1, 3 |
| Scripts that play like a human; balance and fun; recordings not committed | Headless strategies for balance, and the same strategies played in Chrome through the human driver, with video. `recordings/` is git-ignored | 2–7 |
| Download the whole game as one HTML file | `dist/pop-isles.html`, linked from the loading and pause screens and Settings | 1 |
| three.js | three 0.187.0, `WebGLRenderer` on WebGL2 | 1 |
| Multiplayer (p3p2) | Not asked for, so not in plan 0 (Decision 10) | – |
| A physics engine | None is needed (Decision 9) | – |
| Spec: interactive in 2–3 s, 4 s at most | The home page is the first interactive screen, at about 200–230 KB gzip (an estimate). The battle code loads while you're on the home page. `check-budget` fails above 250 KB and `loadtime` above 3 s | 1, 7 |
| Spec: iGPU PCs and entry-level phones; probe the device; options up and down | Board's probe, benchmark and governor. Auto, Low, Medium and High. Balloons, projectiles and pops are instanced, so a 600-balloon round costs a few dozen draw calls | 1, 3, 7 |

## Decisions

Tell me if you want any of these changed. **Decisions 1, 2, 4 and 5 are the ones I most want you to confirm.**

1. **An original game in BTD6's genre, not a copy of it.**
   - **What's kept, because you asked for it:** balloons on a path, towers that pop them, upgrades mid-battle, heroes bought with
     coins from wins, and a boss at the end. Many tower defense games share these mechanics.
   - **What's left out is everything that makes BTD6 itself:**
     - no monkeys, and no Bloons names (no "bloons", MOAB, ZOMG and so on);
     - none of its maps, heroes, bosses, art, sounds or round lists;
     - not its upgrade system of three paths of five tiers with crosspaths.
   - **The theme is Maize.Live's sky islands.**
     - Each season, a swarm of balloons called the Drift rises from below the clouds. It floats along the islands' old wind-roads
       toward the Lighthouse.
     - The islanders build contraptions (the towers) to pop it.
     - The heroes are islanders.
   - **The working title is "Pop Isles".** I haven't checked it against existing games or trademarks. Say if you have a name.
2. **Cloudflare: the Worker is `tower-defense`, with `"preview_urls": false`.**
   - **Domain.** Card and board ended up with a Custom Domain on maize.live and `workers_dev` off. Doing the same here would mean
     `td0.maize.live`, which is a guess at your naming (chess is `ch0`, card `ca0`…, board `bo0`…). Name the one you want, or say
     "workers.dev for now".
   - **The CSP is card's.** It allows Cloudflare's analytics beacon (`static.cloudflareinsights.com`) and nothing else from
     outside. Nothing else in the game connects anywhere.
   - **Deploying is yours.** I stop at `npm run deploy -- --dry-run`, which checks the config and assets without publishing.
3. **All art is made in code. No models, textures or fonts are downloaded.**
   - Towers, heroes, bosses, balloons and props are built from primitives. They use board's toon materials and outlines, plus a
     glossy rubber shader for balloons.
   - Trees are board's tree.js bake, drawn as instances.
   - Text uses the system font stack.
   - This keeps the download small and the single file self-contained, as in the sibling games. glTF models could come in a later
     plan if the procedural look isn't enough.
4. **Two currencies, one for each thing the prompt unlocks.**
   - **Stars unlock towers.** Each map has Easy, Normal and Hard. Your first win at each difficulty gives one star, so 5 maps
     have 15 stars in all.
     - Towers unlock at star counts (see "Towers").
     - Playing only on Easy gets you 6 of the 10 towers by map 5. Normal and Hard wins unlock the rest.
     - Map 5 on Easy has to be winnable with those 6, and the balance checks confirm it.
   - **Coins buy heroes.** The prompt says "money that you get from winning a game", so coins come from wins only.
     - Harder difficulties and later maps pay more.
     - Your first win at each map and difficulty pays double.
     - Losses pay nothing, but Easy is always there.
   - **In a battle, you spend cash** (shown as $) on towers and upgrades. It's separate from coins (🪙), so a child can't mix them up.
   - **The other way would be one currency**, coins for both towers and heroes. It's simpler, but then buying a hero competes with
     unlocking a tower. Say if you'd prefer it.
5. **Battle length and difficulty.**

   | | Easy | Normal | Hard |
   |---|---|---|---|
   | Rounds, the last one being the boss | 15 | 25 | 35 |
   | Lives | 150 | 100 | 50 |
   | Starting cash | 700 | 650 | 600 |
   | Balloon HP | ×0.85 | ×1 | ×1.15, and 10% faster |
   | Boss | 2 phases | 3 phases | 4 phases |
   | Target length at 1× | 8–12 min | 14–20 min | 20–28 min |

   - **Maps unlock in order.** Winning a map at any difficulty opens the next one.
   - **Speed: 1×, 2× and 3×.** Rounds start when you press ▶, or by themselves if you turn on "Auto-start" in Settings.
   - **Losing isn't the end.** "Retry the round" restores the autosave from the start of the round you lost, with your towers and
     cash as they were. It's free and you can use it as often as you like: the prompt is about fun, and coins still need a win.
     "Restart" starts the battle over.
   - **Freeplay after a win.** You can keep going past the boss, with rounds that keep getting harder. It pays no more coins.
6. **Upgrades: three levels in a line, then a choice of branch.**
   - Levels 1–3 make the tower better at what it already does. At level 4 you choose one of two branches, each with levels 4 and 5,
     and the other branch closes.
   - Every level changes how the tower looks, so you can tell its level at a glance.
   - Selling refunds 70% of what you spent on the tower.
   - **Targeting**: First, Last, Strong or Close, set for each tower.
7. **Towers go anywhere that's free, snapped to a half-unit grid.**
   - They can't go on the path, on water or cliffs, or on top of another tower.
   - **On a touch screen** you drag a tower from the tray. The ghost floats 60 px above your finger, so the finger doesn't hide it.
     When you let go, ✓ and ✗ appear beside the ghost.
     - Or tap the tower, then tap the ground, then ✓.
     - "Place on release" in Settings skips the ✓.
   - **With a mouse**, click the tower, then click the ground. Esc or a right-click cancels.
   - **Keys**: 1–0 pick towers, Space starts the round, F changes the speed, U upgrades, S sells and Esc pauses.
   - **While you place a tower**, its range ring shows on the ground, and the stretch of path it can actually hit glows. The
     stretch is worked out from the terrain (see "3D that matters").
8. **Heroes are free to place and level up during the battle.**
   - You bring one hero to each battle. You can place it at any time, at no cash cost: you paid for it with coins.
   - It gains XP from the balloons it pops and from each round it lasts. It goes from level 1 to 10, with an active ability at
     levels 3, 6 and 10.
   - Abilities are buttons with a cooldown ring.
   - **Moving the hero:** tap the hero, then "Move". It walks or flies to the new spot over about 2 s, with a 20 s cooldown.
9. **No physics engine.**
   - Balloons follow the path. Projectiles fly on computed arcs and are tested against balloons with a swept test, so a fast one
     can't skip past its target.
   - Pops, shreds, confetti and the bosses' deaths are GPU particles with simple ballistics in the shader.
   - Rapier would add about 1.2 MB gzip, which these effects don't need, and the single file stays small without it.
10. **No multiplayer in plan 0.** The prompt doesn't ask for it, so p3p2 isn't loaded. Co-op (two players on one map, over p3p2)
    could be a later plan. The sim is deterministic and driven by commands, so it could run over a room's log.
11. **No lesson engine. Nettle, the starter hero, gives a few tips instead.**
    - The first battle on map 1 has five short tips in a speech bubble: place a tower, start the round, upgrade, the speed button
      and the hero.
    - When a balloon type first appears, a card shows what it is and what pops it. Example: "Foil: sharp hits only chip it. Try
      Blast, Fire or Shock."
    - The Field Guide on the home page lists every balloon, tower, hero and boss you've seen.
12. **The sim is pure JS with a fixed step, separate from the 3D.**
    - `src/sim/` imports nothing from three or the DOM. It runs at 30 steps per second with a seeded RNG, and the renderer
      interpolates between steps.
    - Player actions are commands (place, upgrade, branch, sell, target, start round, ability, move hero). A battle is fully
      defined by its seed and its command log.
    - **What that gives us:**
      - balance sims in Node, far faster than real time;
      - exact replays of a playtest's bug;
      - autosaves that are a snapshot;
      - tests that compare state hashes.
    - **At 2× and 3×** the sim runs more steps per frame, at most 4. If a weak phone can't keep up, the game runs a little slower
      instead of stuttering.
    - **All numbers are data.** HP, costs, rounds and rewards live in `src/content/`, so balancing means changing numbers, not code.
13. **The stack.**
    - three 0.187.0 on `WebGLRenderer` with WebGL2, which three requires. A device without WebGL2 gets a message on the loading
      screen.
    - Vite 8 with `vite-plugin-singlefile` for the offline file.
    - `node --test` for unit tests, as in card and board.
    - `playwright-core` with the installed Chrome for the browser scripts.
14. **Working in this checkout, on `main`, with no commits or pushes**, as `CLAUDE.md` says.
    - The Parts run in order, in one session or more.
    - Each Part ends with something that builds and passes its checks: a good point for you to commit.

## Design: the game

### Balloons

The first values are below. The balance scripts tune them (Part 7). Speed is relative to the Puff, which crosses a typical map in
about 30 s. "Leak" is the number of lives lost when the balloon reaches the Lighthouse. "First seen" is the Normal round where the
type first appears.

| Balloon | HP | Speed | Trait | First seen | Leak | Look |
|---|---|---|---|---|---|---|
| Puff | 1 | 1.0 | – | 1 | 1 | A small round balloon in warm colours |
| Zip | 2 | 1.8 | Fast | 4 | 2 | A teardrop with streamers |
| Bunch | 3 | 0.9 | Splits into 4 Puffs when popped | 6 | 7 | Four puffs tied together |
| Rubber | 12 | 0.8 | Blast does half damage | 9 | 12 | A thick, matte balloon that squashes when hit |
| Mist | 5 | 1.2 | Hidden from towers without Sight | 12 | 5 | Pale, see-through, trailing vapour |
| Foil | 10 | 0.9 | Sharp hits chip off 1 HP at most | 14 | 10 | Shiny mylar that reflects the sky |
| Frost | 8 | 1.0 | Can't be slowed; Fire does double damage | 16 | 8 | Frosted and icy, shedding sparkles |
| Patch | 8 | 1.0 | Regrows 1 HP a second if not hit for 2 s | 18 | 8 | Stitched patches |
| **Basket** (giant) | 120 | 0.5 | Releases 6 Rubbers when popped | 20 | 40 | A hot-air balloon with a basket and sandbags |
| **Zeppelin** (giant) | 600 | 0.4 | Drops 3 Bunches each time it loses a quarter of its HP. Releases 10 mixed balloons when popped | 24 | 150 | A striped airship with fins and propellers |

- **Shapes and patterns tell the types apart, not only colours**, so colour-blind players can too.
- **Giants float higher** than the rest. A low wall can hide a Puff but not a Basket (see "3D that matters").
- **Later rounds get tougher.** After round 20 on Normal (12 on Easy, 25 on Hard), every balloon's HP grows by 4% a round. Each
  round's mix also gets denser.
- **Rounds are written by hand.** Each map and difficulty has its own list of groups (type, count, spacing, start time and path).
  - They come from one shared difficulty curve, with each map's own flavour: more Zips at the harbour, more Frost on the peaks.
  - **A preview** next to ▶ shows the next round's balloon icons, so you can plan for them.
  - **Freeplay rounds** are generated from the same curve.

### Towers

Cost is on Normal. Easy is 15% cheaper and Hard 10% dearer.

| Tower | Cost | Damage | What it does | Unlocks at | Branch A, levels 4–5 | Branch B, levels 4–5 |
|---|---|---|---|---|---|---|
| Quill Turret | 200 | Sharp | Fast single shots | Start | Needle Gatling: very fast fire | Longshot: long range and pierce |
| Pinwheel | 280 | Sharp | Fires 8 pins in a ring, at short range | Start | Blade Mill: spinning blades that always hit | Bloom Burst: 16 pins and more range |
| Pebble Catapult | 450 | Blast | Splash damage | 1★ | Boulder: a big splash that stuns | Cluster: bomblets scatter |
| Frost Fan | 380 | Cold | Slows a cone of balloons and chips them | 2★ | Deep Freeze: freezes them solid for a moment | Brittle Wind: frozen balloons take +50% damage |
| Bee Hive | 520 | Sharp, Sight | Homing bees | 3★ | Swarm: more bees | Queen's Sting: stings strip Foil's armour |
| Coin Mill | 900 | – | Earns cash each round | 4★ | Harvest: more cash | Trade Winds: towers nearby fire faster |
| Tesla Rod | 700 | Shock | Chains between up to 4 balloons | 6★ | Storm Crown: more chains | Overcharge: huge hits on giants and bosses |
| Harpoon Ballista | 850 | Sharp | Long range, heavy hits, extra damage to giants | 8★ | Whaler: drags giants back along the path | Skewer: pierces a whole line |
| Sun Mirror | 1000 | Fire | A beam that burns over time; melts Frost | 10★ | Focus Lens: the beam grows stronger the longer it holds | Flare: leaves the path burning |
| Lantern | 600 | – | Gives Sight and +range to towers nearby | 12★ | Beacon: more range and faster fire in its aura | Watchtower: Sight for a wide area, and towers nearby do more damage to bosses |

- **Ways to see Mist:** the Bee Hive, the Lantern, Longshot (Quill level 5A), and Nettle from level 3.
- **Damage types**: Sharp, Blast, Cold, Shock and Fire. A trait is a damage rule (Foil and Sharp, Rubber and Blast, Frost and Cold
  or Fire), never a hidden number. The tower panel says what each tower is good against.
- **Map 1 on Easy is winnable with the two starter towers and Nettle.** Its rounds have no Mist, Foil or Frost. The balance checks
  confirm it.

### Heroes

| Hero | Who | Coins | Plays | Level 3 | Level 6 | Level 10 |
|---|---|---|---|---|---|---|
| Nettle | A hedgehog ranger (free; also gives the tips) | Free | Quills; Sight from level 3 | Quill Storm: a burst all around | Sharp Eyes: towers nearby get Sight and more critical hits | Thousand Quills |
| Gale | An old sky-sailor with a wind cannon | ~400 | Knocks balloons back along the path | Gust: blows a cone of balloons back | Tailwind: towers nearby fire faster | Cyclone: holds every balloon in place for 4 s |
| Ember | A young fire-keeper | ~700 | Burns; melts Frost; good against Foil | Firework: a burst of fire | Kindle: towers nearby add burning | Phoenix: sweeps the path with fire |
| Bolt | A tin robot with a magnet | ~1000 | Shock chains; strong against bosses | Static Field: slows balloons nearby | Overload: stuns giants for 2 s | Lightning Net |
| Mira | An owl stargazer | ~1400 | Long range and critical hits; Sight for every tower | Shooting Star | Constellation: +range for every tower | Starfall: strikes the boss hard |

- **Prices are placeholders.** The `economy` script sets them (see "Checks").
- **The Hero Hall** shows each hero on a turning pedestal, with its abilities, price and Buy or Bring.
- **Heroes are animated in code**, as rigid parts with bob, sway and swings. There are no skinned meshes.

### Maps and bosses

| # | Map | Paths | What the 3D adds | Boss | Boss gimmick |
|---|---|---|---|---|---|
| 1 | Windmill Meadow | One long winding path | Gentle hills and a windmill | The Patchwork Gasbag | At each phase it stitches itself up (regrows 5% of its HP) and drops a ring of Patches |
| 2 | Lantern Harbor | One path over docks, crossing itself on a bridge | Docks and water; towers can't stand in the water | The Kite Kraken | Four kite tentacles trail behind it as separate targets. Cutting one takes 10% of its HP but makes it faster |
| 3 | Frostpeak Terraces | One path down three terraces, through a tunnel | Higher terraces give more range; no tower sees into the tunnel | The Snowglobe | An ice shell that only Blast, Fire and Shock can crack, with the core inside. At each phase it freezes the nearest tower for 3 s |
| 4 | Ember Canyon | Two paths that join | Cliffs block line of sight | The Cinder Zeppelin | Drops embers that stop the towers below it for 3 s. Cold doesn't slow it |
| 5 | Cloudtop Castle | Two entrances and a loop around the castle | All of the above | The Balloon Monarch | Phase by phase: it summons escorts, cloaks itself in Mist (Sight needed), then dashes at double speed |

- **A boss's arrival** is the climax. The camera flies past it for 2 s (skippable), and its HP bar shows at the top with marks for
  each phase.
- **A boss that reaches the Lighthouse ends the battle.**
- **Beating it** sets off confetti and the whole Drift pops, then the reward screen shows the coins counting up, the star, and any
  tower that unlocked.

### 3D that matters

- **Height.** Each terrace a tower stands above the path gives it +10% range.
- **Line of sight.** When a tower is placed, the sim samples its path within range and tests each sample against the terrain's
  heightfield, at both the normal height and the giants' height. It stores the stretches it can see.
  - Targeting then only considers balloons within those stretches, so line of sight costs nothing while the battle runs.
  - The glowing stretches you see while placing a tower are the same data.
- **Tunnels and bridges.** A tunnel hides balloons from every tower. A bridge carries the path over itself, and both levels can be
  seen.
- **The camera** looks down at about 55° and fits the whole map in both portrait and landscape.
  - **In portrait it turns 90°**, so the map's long side runs up the screen.
  - Pinch and the wheel zoom from the whole map to 2.5× closer. Dragging on empty ground pans, within the map's edges.
  - A small turn (±30°) is allowed so you can look round a cliff. ⌖ resets the view.

### The screens

- **Loading.** Inline CSS paints it before any JS runs. It shows:
  - the title and a progress bar;
  - the "Fork me on GitHub" corner, linking `github.com/doublependu/tower-defense`;
  - "More games on Maize.Live", linking https://maize.live;
  - "Download to play offline" (`pop-isles.html`);
  - the version.
- **Home.** A small island in 3D with the Lighthouse, a windmill and your chosen hero idling. It has:
  - the 🪙 coin and ★ star counts;
  - **Play**: map select, then difficulty, showing each map's stars and the boss's silhouette;
  - **Heroes**: the Hero Hall;
  - **Towers**: the Workshop, which lists the unlocked towers with their branches and shows what the next star unlocks;
  - **Field Guide**;
  - **Settings**;
  - "Continue battle", if there's an autosave.
- **Battle HUD**:
  - **Landscape:**
    - top-left: ☰ pause, ♥ lives and $ cash;
    - top-centre: "Round 12/25", which becomes the boss's HP bar in the last round;
    - top-right: the speed button;
    - right side: the tower tray;
    - bottom-right: ▶ with the round preview;
    - left side: the hero's portrait and ability buttons;
    - bottom-left corner: the version.
  - **Portrait:**
    - a top bar with ☰, ♥, $, the round and the speed;
    - the tray along the bottom, with ▶ at its end;
    - the hero's buttons up the right edge, above the tray;
    - the version in the bottom-left corner of the play area, just above the tray.
  - **The selected tower's panel** slides over the tray. It shows:
    - the level pips;
    - the next upgrade, or the two branch cards at level 3, with costs;
    - the four targeting buttons;
    - Sell, with the refund.
  - **Tap targets** are at least 44 CSS px.
- **Pause.** Resume, Retry the round, Restart, Settings and Quit to home. It also has the fork corner, "More games on Maize.Live"
  and "Download to play offline".
- **Settings.**
  - Graphics: Auto, Low, Medium or High.
  - Sound and music volume.
  - Effects: Full or Reduced.
  - Auto-start rounds.
  - Range rings: when selected, or always.
  - Place on release.
  - The tray on the left (for left-handed players).
  - Reduced motion.
  - Reset progress, which asks to be sure.
- **Victory and defeat.** Described under "Decisions" (5) and "Maps and bosses".

### Saving

- **The profile** is saved in `localStorage` with board's versioned slots. It holds coins, stars per map and difficulty, heroes
  owned and chosen, settings, stats, and the balloons and bosses you've seen. Saves from older versions are migrated, and the
  migrations are tested.
- **The autosave** is a snapshot of the sim at the start of each round, with the map, difficulty, hero and seed.
  - When the page is hidden (a phone switching apps), the battle pauses.
  - When the page reloads, the home page offers "Continue battle". A phone that killed the tab loses at most the round in progress.
- **The offline file** saves in the same way, under its own origin.

## Design: rendering and performance

- **The stage** is board's: renderer, camera fit, toon materials and outlines, post (High only), particles, sky and clouds. The
  board pieces are replaced by the map, towers and balloons.
- **The map** is a heightfield mesh with baked vertex colours (grass, rock, sand) and ambient occlusion.
  - The path is a ribbon on the terrain.
  - The water uses a cheap shader.
  - Props and the tree.js trees are instanced per kind.
  - A map is defined by its path splines, its heights and its props, which come to a few KB of data. It's built when the battle
    starts.
- **Balloons:** one `InstancedMesh` per type, with per-instance colour, scale and hit flash.
  - The vertex shader adds the bob, sway and squash from time and a per-instance phase. The CPU only writes positions.
  - The strings are instanced ribbons that sway in the shader.
  - Blob shadows are one instanced quad mesh.
  - Giants and bosses have meshes of their own.
- **Pops:** instanced shreds, a ring and a "pop" flash. Pooled, and animated in the shader from a start time, so a pop costs the
  CPU one write.
  - With Effects on Reduced, or above 300 balloons, pops are thinned out.
  - Pop sounds are capped at a few every 50 ms, with their pitch varied, so a big round doesn't become noise.
- **Towers:** geometry built in code and merged per tower and level, with one shared toon material that uses vertex colours. Part 3
  measures a single `BatchedMesh` for every tower against one mesh per tower on Low.
- **Projectiles** are instanced per kind. Tesla arcs are dynamic line strips, and the Sun Mirror's beam is a stretched quad.
- **Draw calls in a full battle:** about 60–90 (an estimate): terrain and path about 5, props and trees about 12, towers 2–40,
  balloons about 12, projectiles about 8, particles 3, heroes and the boss about 5.
- **The levels** extend board's `TIERS`:

  | | Low | Medium | High |
  |---|---|---|---|
  | Pixel ratio | ≤ 1.0 | ≤ 1.5 | ≤ 2.0 |
  | Shadows | Blobs only | A 1024 map for towers and heroes; blobs for balloons | A soft 2048 map |
  | Balloon segments | 10 | 16 | 24 |
  | Pop particles | 30% | 65% | 100% |
  | Trees and props | Sparse | Full | Full, plus grass |
  | Water | Flat | Waves | Waves and reflections of the sky |
  | Post | None | None | Bloom on effects and bosses |

- **The governor** is board's: it lowers the resolution first, and drops a level only as a last resort.
- **The sim's cost** is kept low with a spatial hash on the ground plane for range queries, and balloons stored as typed arrays.
- **What loads before you can play:** three, the shell, the home island, the profile and the quality probe. About 200–230 KB gzip
  (an estimate).
- **What loads while you're on the home page:** the battle chunk (the sim, the content, the map builder, towers, balloons and
  effects), prefetched as soon as the home page is interactive. If you tap Play before it arrives, the button shows its progress.
  Its budget is 150 KB gzip.
- **Shaders are compiled before the battle starts** (`compileAsync`), so the first pop doesn't stutter.

## Checks

| Script | Checks |
|---|---|
| `npm test` | The sim: path maths, targeting, each damage rule and trait, splits, regrowth, line of sight, every boss phase, cash and lives, snapshot round trips, the same seed and commands always giving the same state hash. Unlocks, rewards, save migrations and the camera fit |
| `npm run sim -- <strategy> <map> <difficulty> [--seeds N]` | Battles in Node, far faster than real time. Reports wins, lives, the round lost, leaks per round, cash over time, and towers and branches used |
| `npm run balance` | Every strategy on every map and difficulty, against the targets below. Writes a report to `recordings/balance/` |
| `npm run economy` | Simulated players from a fresh profile: when they buy each hero, unlock each tower, and how many wins it takes |
| `npm run stress` | 600 balloons and 40 towers: sim time per step in Node, and frame times in Chrome at each level |
| `npm run play -- <strategy> <map> <difficulty> <device>` | A strategy playing through the real UI in Chrome, using board's human driver: pointer paths, real touch, thinking time, dragging from the tray, pinches. Records video, a trace, console errors and the command log |
| `npm run viewports` | Small phone to ultrawide, in both orientations, turning the phone mid-battle. The canvas fills the screen, the HUD and tray stay on screen, the version is uncovered, tap targets are at least 44 px, and the camera's fit is the same after rotating there and back |
| `npm run perf` | Frame times at rest, in a dense round and in a boss round, at each level, with the CPU slowed 4× and 6×, and in SwiftShader. Draw calls, memory over a whole battle, and memory after switching levels (board's leak) |
| `npm run loadtime` | Time to interactive on the laptop, mid-phone and slow-phone profiles. Time from tapping Play to the battle |
| `npm run look` / `npm run reel` | Screenshots and short videos at each level and orientation, for your review |
| `npm run build` | Includes `check-budget` and `check-dist`: the single file opens from `file://` and fetches nothing |

- **The strategies are written apart from the game**, against the command API, so they play the way people do and not the way the
  game's code expects. They also see only what a player sees: the round preview, not the hidden round list.
  - **Novice**: a few starter towers near the entrance, upgrades whatever it can afford, rarely uses abilities.
  - **Casual**: sensible placement, spends at the start of each round, picks a branch and sticks to it, uses abilities on cooldown.
  - **Planner**: scores spots by how much path they cover, counters new types from the preview, uses a Coin Mill early.
    - Runs in variants that restrict it to one main tower and one support, to check that every tower can carry a win.
  - **Clicker**: random taps, drags, pinches, rotations, pauses, sells and reloads, to shake out bugs. It plays in the browser only.
- **In the browser**, every play run fails on console errors, a stuck round, NaN positions, negative cash, a tower on the path, or a
  state hash that differs after a reload from the autosave.
- **Recordings** go to `recordings/<date>-<strategy>-<map>-<device>/`, which is git-ignored.
- **Each failure is kept with its seed and command log**, so it can be replayed exactly.

**The balance targets, first pass:**
- **Map 1 on Easy**: Novice wins at least 70% of seeds, Casual 95%.
- **Normal**, with the towers a player would have by then: Casual wins 50–80% and Planner 95%.
- **Hard**: Casual wins 35% at most and Planner 60–90%.
- **The boss matters but isn't a wall.** On Hard, 30–60% of Planner's losses are in the boss round.
- **No spikes.** Before the boss, no single round costs Casual more than 25% of its lives.
- **Every tower can carry a win.** Planner restricted to that tower (and one support) wins Normal on maps 1–3, and every branch
  appears in some winning build.
- **Heroes are even.** Planner's win rate on Normal with each hero is within 10 points of the average.
- **Battle length** is within Decision 5's targets at 1×.
- **The economy.** A player buys their first hero after 3–5 wins, has every hero after 20–30 wins, and has every tower at 12★.
- **Pace.** While a round runs, the map is empty less than 10% of the time, and on average there's something new to buy every round.

**Fun** can only be measured so far by scripts. The reels and recordings are for you to watch, and your notes will be the real
balance pass.

## Parts

Every Part ends with `npm test`, `npm run build` and `npm run deploy -- --dry-run` passing.

### Part 1: The project, the shell and the home page

- **The build:**
  - `package.json`;
  - `vite.config.js`: the version tag (`WORKERS_CI_COMMIT_SHA`, or else `git rev-parse HEAD`, first 4 characters), the inline
    loading screen, `--mode single` for the offline file, and `dist/_headers` with card's CSP and cache rules;
  - `wrangler.jsonc`;
  - `tools/`: `predeploy` (warns about a dirty tree), `check-budget`, `check-dist` and `loadtime`;
  - `.gitignore`: add `recordings/`, `.wrangler/` and `test-results/`.
- **Ported from board:**
  - the quality probe, benchmark and governor;
  - the stage and its environment;
  - the zoom and rotation handling: the viewport meta, `touch-action: none`, iOS gesture blocks, `100dvh` with safe areas, and one
    resize path that re-reads the size over two frames;
  - saves, sound, test hooks, the human driver and `viewports`.
- **The home page** with every button. Heroes, Towers and the Field Guide are empty lists for now.
- **The pause screen** with its links, ready for Part 3's battle. Until then a test hook opens it, so `viewports` can check it.
- **Done when:**
  - `v.abcd` shows;
  - the offline file opens from disk and fetches nothing;
  - Auto picks Low in SwiftShader;
  - `viewports` passes on the home page;
  - `loadtime` is at most 1 s on the laptop, 2 s on the mid phone and 3 s on the slow phone, and the bundle confirms or corrects
    the 200–230 KB estimate.

### Part 2: The sim

- `src/sim/` (Decision 12) and `src/content/`, with:
  - Puff, Zip, Bunch and Rubber;
  - the Quill Turret and Pinwheel, every level and both branches;
  - map 1's path and Easy rounds 1–15, with a big placeholder balloon as the boss;
  - cash, lives, selling, targeting, snapshots, the command log and events.
- **Tests**, including the state hash staying the same for the same seed and commands.
- `npm run sim` with Novice and Casual.
- `npm run stress` in Node.
- **Done when:**
  - a whole battle runs headless;
  - a 15-round battle simulates in under 2 s on this PC;
  - a step with 600 balloons and 40 towers takes under 1 ms on this PC. That leaves room for a phone that's 6× slower, at 3× speed.

### Part 3: Map 1 in 3D

- **The world:** the map builder (terrain, path, water, props, trees), balloons, pops, the two towers with their looks at each
  level, projectiles, and line of sight with the glowing stretches.
- **Placement** with mouse, touch and keys. Selection, upgrades, branches, selling and targeting.
- **The HUD:** the tray, round preview, speed, pause, autosave and Continue, Retry the round, and the victory and defeat screens.
- **Sounds.** The camera: fit, rotation and pinch.
- **The first browser runs:** `npm run play` with Novice and Casual, the Clicker, `perf` and `viewports`.
- **Done when:**
  - Map 1 on Easy plays to the end through the real UI, on desktop and on a phone profile that turns mid-battle, with no console
    errors;
  - on the mid-phone profile at Medium, `perf` holds 60 fps at 200 balloons and 30 fps at 600;
  - the battle is ready at most 1.5 s after tapping Play, on the mid phone.

### Part 4: Every tower and balloon

- **The 8 other towers**, every level and both branches, with their looks.
- **Mist, Foil, Frost, Patch, the Basket and the Zeppelin**, with the damage rules and Sight.
- **The cards for a new balloon type, and the Field Guide.**
- **Tests** for each rule.
- **The Planner** and its one-tower variants.
- **Done when:**
  - `npm run sim` shows every tower carrying a Normal win on map 1;
  - `stress` and `perf` still meet Part 3's numbers with every effect in play.

### Part 5: Heroes and progression

- **The 5 heroes:** models, animation, levels and abilities.
- **The Hero Hall** (Buy and Bring), coins, stars, the Workshop and tower unlocks, map unlocks and rewards.
- **Nettle's tips.** Stats, and the rest of Settings.
- `npm run economy`.
- **Done when:** a fresh profile, played in the browser, does all of this:
  1. wins map 1 on Easy;
  2. is paid in coins and a star;
  3. unlocks the Catapult;
  4. buys Gale after more wins;
  5. brings Gale into map 2.

### Part 6: Maps 2–5 and the bosses

- **The four maps** with their features: docks and the bridge, terraces and the tunnel, cliffs and two paths, and the castle loop.
- **The 5 bosses**, with their phases, the fly-past and the HP bar.
- **Every map's rounds** at each difficulty, and Freeplay.
- **Done when:**
  - the Planner wins every map at every difficulty in `sim`;
  - each boss phase has a test;
  - `perf` holds Part 3's numbers in map 5's boss round, the heaviest.

### Part 7: Playing like people, balance and polish

- **The balance loop:** `balance` and `economy` against the targets, tuning `src/content/` until they're met.
- **Browser runs** of every map with every strategy, recorded, with the Clicker and with phones turned mid-battle.
- **The full `viewports`, `perf` and `loadtime` runs**, and fixes for what they find.
- **`look` and `reel`**, for your review.
- **The docs:**
  - the README for the game: how to play, run, test and deploy, and how to fork it. The template's "Backed by" section stays;
  - `THIRD_PARTY_NOTICES.md`: three.js and tree.js (for its generated trees), both MIT;
  - `ai/next_0.md`: what was built, every number measured, and what's next.
- **Done when:** every target is met, or `ai/next_0.md` names the ones that aren't, with their numbers.

## Not in plan 0

- Multiplayer or co-op (Decision 10).
- More than 5 maps and 5 heroes; hero skins; achievements.
- Models from files, and music beyond a simple synthesized loop.
- A map editor, a sandbox mode and cloud saves.
- Anything bought with real money: there's no shop beyond coins earned by playing.

## Not verified

- **Real weak hardware.** An Intel UHD laptop, a Mali-G52 phone or an older iPhone can only be stood in for here, by slowing the
  CPU and by SwiftShader.
- **iOS Safari**: the pinch handling, the drag from the tray, and the offline file and its `localStorage` from `file://`.
- **The sim's real speed on an entry-level phone at 3×.** Part 2 measures it in Node and Part 3 in Chrome with the CPU slowed.
- **Whether `github.com/doublependu/tower-defense` is public.** The fork link depends on it, and there's no `gh` here to check.
- **Whether the Worker name `tower-defense` and the domain** (Decision 2) are free in your Cloudflare account.
- **Whether "Pop Isles"** is used by another game.
- **Every size, time, frame rate and price in this plan is an estimate** until the Parts measure them.

## Risks

1. **Scope.** That's 10 towers with 7 looks each, 10 balloon types, 5 heroes, 5 bosses, 5 maps and 15 round lists.
   - **Mitigation.** Everything is data and built in code from shared parts. The sim comes first, so content can be added and
     balanced in Node before it's drawn.
   - **If it runs long**, maps 4 and 5 and their bosses can move to plan 1, and plan 0 ends at three maps.
2. **Balance, and fun more than balance.** Scripts can show that a round is beatable and that nothing spikes. They can't show that
   it's exciting. The targets are a floor, and your playtest is the real check.
3. **Many balloons on a weak phone at 3×.** Instancing keeps the drawing cheap, but the sim's targeting is on the main thread.
   - The step budget and the spatial hash are measured from Part 2.
   - At worst, 3× runs a little slower than 3× on that phone. It never stutters.
4. **Reading a 3D battlefield on a small phone held upright.** Balloons a few pixels wide, towers hidden behind cliffs.
   - **Mitigation.** The camera turns the map to fit the screen, giants float higher, and silhouettes are made to read at small
     sizes.
   - `viewports` and `look` check portrait on the smallest phone, and zoom is always one pinch away.
5. **Placing towers by touch.** A finger hides what it's placing. The raised ghost and ✓/✗ are the answer, and the Clicker
   checks them on a phone profile.
6. **Load time creep.** Content grows with every Part. The battle chunk is kept out of the critical path, and `check-budget` and
   `loadtime` run from Part 1 on.
7. **Drifting toward BTD6.** Names, looks and systems are checked against Decision 1 as content is added.

## Files

```
package.json                  vite, three 0.187.0; dev: vite-plugin-singlefile, playwright-core, wrangler
vite.config.js                version tag, inline loading screen, single file, _headers (card's CSP), battle chunk split
wrangler.jsonc                name "tower-defense", "preview_urls": false, assets from ./dist (Decision 2 for the domain)
index.html                    the loading screen (inline CSS): title, progress, fork corner, Maize.Live, download, version
README.md                     the game, how to play, run, test, deploy and fork it; "Backed by" kept
THIRD_PARTY_NOTICES.md        three.js, tree.js (MIT)
.gitignore                    + recordings/, .wrangler/, test-results/
public/favicon.svg
assets/trees/                 board's tree.js bake
src/
  main.js                     boot: probe, loading → home, prefetch the battle chunk
  quality.js                  levels, benchmark, governor (from board), the TD extras
  shell/                      home, map select, Hero Hall, Workshop, Field Guide, settings, pause, HUD, tray, panels,
                              tips, cards, victory and defeat, style.css
  sim/                        battle, path, grid (spatial hash), balloons, towers, projectiles, hero, boss, rounds, damage,
                              sight (line of sight), commands, events, snapshot, rng
  content/                    balloons, towers (levels, branches), heroes, bosses, maps/*, rounds/*, economy, strings
  render/                     stage, camera (fit, portrait turn, pinch), materials, terrain, path, water, props, trees,
                              balloons (instanced), towers/*, heroes/*, bosses/*, projectiles, fx (pops, beams, confetti),
                              post, rings (range and sight), picking
  input/                      pointer, gestures, placement (ghost, snapping, ✓/✗), keys
  audio/                      synth (from board), sounds (pops, shots, boss, UI)
  save/                       profile, autosave, migrations
  meta/                       stars, coins, unlocks, rewards
  debug/testHooks.js          window.__game, only with ?test=1, loaded lazily
tools/                        predeploy, check-budget, check-dist, loadtime, perf
playtest/
  human.mjs, lib.mjs          from board
  strategies/                 novice, casual, planner, clicker
  sim.mjs, balance.mjs, economy.mjs, stress.mjs
  play.mjs, viewports.mjs, look.mjs, reel.mjs
tests/                        *.test.mjs (node --test)
ai/plan_0.md                  this file
ai/next_0.md                  written at the end of Part 7
recordings/                   git-ignored
```
