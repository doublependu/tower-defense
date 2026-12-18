# next_0: Pop Isles, built from plan_0

What `plan_0.md` became, what was measured, and what to work on next. The plan's open decisions were taken at their defaults: the
Worker `tower-defense` on the Custom Domain `td0.maize.live` (no workers.dev, no preview URLs); stars unlock towers and coins buy
heroes; Easy 15 rounds, Normal 25, Hard 35, the boss in the last round; retry is free; Freeplay after a win.

## What's there

- **The game.** Five islands (Windmill Meadow, Lantern Harbor, Frostpeak Terraces, Ember Canyon, Cloudtop Castle), each with a
  boss (the Patchwork Gasbag, the Kite Kraken, the Snowglobe, the Cinder Zeppelin, the Balloon Monarch). Ten towers to level 5, with
  one of two specialisations chosen at level 4. Ten balloon types with their own rules, five heroes with three abilities each.
  Stars from first wins unlock towers and open the next island; coins from wins buy heroes in the Hero Hall. A battle is saved at
  each round's end and can be continued.
- **The sim** (`src/sim/`) is pure JS: a fixed 1/30 s step, a seeded RNG, and commands with a log, so replays and saved battles are
  exact. It is the same code in the browser and in the Node playtests.
- **Rendering** (`src/render/`, three.js): a toon look with outlines, instanced balloons, projectiles and particles, procedural
  trees with wind, and the camera fitted to whatever space the HUD leaves (yaw 90° in portrait).
  - Three graphics levels with a governor that lowers the pixel ratio, then the level (on auto).
  - The device is probed at boot: software GL starts at Low; touch devices start at Medium.
- **Shell.**
  - The loading and pause screens carry "Fork me on GitHub" and "More games on Maize.Live".
  - "Download to play offline" serves `pop-isles.html`, the whole game in one file; it works from `file://` with no network.
  - The version (`v.<first 4 of the commit>`) sits in a free corner: bottom left on the home page, under the stats in a battle.
  - Full screen and responsive: no page zoom or scroll, and turning a phone mid-battle refits the camera.

## Checks, as last run (this PC: RTX 3060; "phone" is Chrome's emulation with the CPU 4× slower)

| Check | Result |
|---|---|
| `npm test` | 27/27 pass |
| `npm run build` | 170.5 KB gzip before interactive (budget 250); the battle chunk 38.9 KB, fetched lazily; `pop-isles.html` 0.75 MB |
| `npm run loadtime` (median of 5, cold) | laptop 141 ms, mid phone (50 Mbps) 403 ms, slow phone (Fast 4G, 9 Mbps) 814 ms; Spec: 2–3 s, 4 s max |
| `npm run perf`, GPU, CPU ×1 and ×4 | every level 60 fps (p95 16.8 ms) on the home island and in a busy battle |
| `npm run perf`, SwiftShader | Low: home 60 fps, busy battle 40 fps (p95 50 ms); Medium 17/17 fps; High 15/10 fps (auto starts at Low there) |
| Busy battle draw calls / triangles | Low 63 / 26k, Medium 101 / 64k, High 99 / 114k |
| `npm run viewports` | 9/9 profiles clean (desktop, laptop, phone ±landscape, small phone ±landscape, tablet ±landscape, ultrawide), including a phone turned mid-battle |
| `npm run play` | Meadow Easy on a laptop, all through the interface: won, 11 towers dragged out, 13 upgrades, 16 abilities, 0 missed actions; phone runs, 0 missed |
| `npm run stress` | Freeplay to round 60 on every map: no errors or NaNs; sim step 0.02 ms average, 1.0 ms worst; up to 181 balloons at once; replays give the same hash |
| `npm run deploy -- --dry-run` | ok: 9 files from `dist/` (nothing uploaded; deploying is yours) |

**`npm run balance`** (8 seeds a row, 268 battles in 68 s): 16 of 33 targets met.
- **Easy:** all met. Novice and Casual win Map 1 100%; Casual wins every map 100%.
- **Normal:**
  - The Planner wins 88–100% on every map (target ≥ 95%).
  - Casual wins 75–100%. The target is 50–80%, so Casual wins too often.
  - The worst round before the boss costs at most 20% of lives (target ≤ 25%).
- **Hard:**
  - Casual wins 75–100%; the target is at most 35%.
  - The Planner wins 100% everywhere except Meadow (0%); the target is 60–90%.
  - Only 1 of 8 Planner losses is in the boss round; the target is 30–60%.
- **Heroes:** even, except Bolt (75% against about 95%).

**`npm run economy`** (the Planner playing a campaign from a new profile):
- Every tower arrives by battle 11 (about 2 hours of play).
- Gale is bought at battle 3, Ember at 5 and Bolt at 9.
- The campaign then stalls at 10/15 stars: the bot always brings its newest hero (Bolt), and it loses every Hard battle.

## Changes in this last part

- **Touch:**
  - A finger drag from the tray could be stolen by the browser as a tray scroll, leaving the tower armed but never shown.
  - Now the tray decides itself: a swipe along the tray scrolls it, any other drag pulls a tower out.
- **Low tier:**
  - The toon light is worked out per vertex (same lights, same four steps), and the sky gradient too.
  - The sky is drawn after the island.
  - No backdrop blur on Low. A full-screen blur under a card cost about 85 ms a frame in SwiftShader.
  - A paused battle draws at the idle rate.
  - Instanced meshes upload only the instances in use.
  - Together: SwiftShader Low went from about 9 fps to 40 in a busy battle, and from 31 to 60 on the home island.
- **Looks:**
  - The boss hit flash is a short pulse; under a dozen towers it used to glow white all fight.
  - The selected-tower panel in portrait clears the Start button.
  - The version label moved out from under the portrait tray.
  - The home links fit a 360 px tall landscape screen.
- **Balance (first pass):**
  - Boss HP is its own (by difficulty: Easy ×0.55, Normal ×1.2, Hard ×2.1), no longer scaled by the round's toughness.
  - Snowglobe:
    - HP is 280 and its shell 220.
    - Other hits chip 35% off the shell.
    - Only 20% of the shell regrows at each phase.
  - Cinder's embers: every 7 s, for 2 s, 4 units around.
  - Monarch: 800 HP.
  - Zeppelin: 380 HP, slower (1.4), leak 120.
  - Basket: slower (1.7), leak 32.
  - A giant nearly popped leaks less.
  - Normal toughens from round 14, Hard from round 28.
  - Lantern Harbor's balloons are 25% tougher (the path crosses itself, so towers by the crossing cover it twice).
  - Fewer Zeppelins in rounds 33 and 34.
- **Bots:**
  - The Planner learns which tower pops the most for its price, spreads out, keeps a backstop near the exit, builds a mill early,
    treats the Frost Fan as support, and readies Blast, Fire or Shock before the Snowglobe.
  - Casual places on looser spots and favours more towers over upgrades.
  - Towers with no range (Coin Mill, Lantern) now get build spots, so the bots build them.
- **New scripts:** `economy`, `stress`, `look`, `reel`, `play`, `viewports`, `loadtime` and `perf`, with the browser ones sharing
  `playtest/lib.mjs` and a human-paced pointer.
- **Docs:** README and `THIRD_PARTY_NOTICES.md` are written. The unused `assets/trees/*.bin` were deleted (trees are built in code).

## Next, in order

1. **Real devices.** Every number above comes from this PC: an RTX 3060, Chrome's CPU throttling and SwiftShader. Try:
   - a 3–5-year-old laptop with integrated graphics (which tier auto picks, and its fps in a late round);
   - an entry-level Android phone and an iPhone: touch drags from the tray, pinch and pan, turning mid-battle, the single file from
     `file://`.
2. **Balance, Hard.**
   - The bots don't separate: Casual wins too much on Normal and Hard.
   - Make Hard harder for a casual player (later rounds, more Zeppelins and Baskets mixed in, phases that bite), then re-check the
     Planner, which loses Meadow Hard every time (Zeppelins in rounds 28–34).
   - Bolt needs a buff.
   - The campaign bot should bring its best hero, not its newest.
3. **Ability buttons** show initials (QS, SE, TQ); they want icons.
4. **The island shape** is a plain rectangle; an irregular coastline would look much better.
5. **Towers placed at the minimum spacing overlap visually** at the 1.3× model scale; shrink the models a little or widen the footprint.
6. **Medium on weak GPUs:** if real integrated GPUs struggle at Medium, give Medium the per-vertex light too, or let the governor drop
   to Low sooner.
7. **Sound** is synthesised in the browser and hasn't been listened to on a phone speaker.
