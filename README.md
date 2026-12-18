# Pop Isles

A 3D tower defense on the sky islands. The Drift, a sky-tide of balloons, floats along the paths toward the Lighthouse at the
end; build towers on the island, upgrade them as the rounds get tougher, and pop the boss that waits at the end of each battle.
Stars from wins unlock new towers; coins from wins buy new heroes.

- 5 islands, each with its own boss: Windmill Meadow, Lantern Harbor, Frostpeak Terraces, Ember Canyon and Cloudtop Castle
- 10 towers, upgraded during a battle to level 5 (one of two specialisations at level 4)
- 10 balloon types with their own rules (Rubber takes half damage from Blast, sharp hits only chip Foil, only towers with
  Sight can aim at Mist, and so on), and 5 heroes with abilities
- Easy (15 rounds), Normal (25) and Hard (35), with the boss in the last round; Freeplay after a win
- Plays with a mouse, a keyboard or touch, in portrait or landscape, and offline from one downloaded HTML file

Built with [three.js](https://threejs.org) and [Vite](https://vite.dev). No physics engine, no server: a static site.

## Setup and run

```bash
npm install
npm run dev
```

## Checks

```bash
npm test                 # the rules, content and camera (node --test)
npm run build            # dist/ (the site) and dist/pop-isles.html (the whole game in one file), with the size budget checked
npm run sim -- casual meadow easy --seeds 5   # one strategy on one map, in Node
npm run balance          # the balance targets of ai/plan_0.md, many battles in Node (about a minute)
npm run economy          # a whole campaign from a new profile: when each star, tower and hero arrives
npm run stress           # Freeplay to round 60 on every map: nothing breaks, sim step time, replays match
npm run play -- --map meadow --difficulty easy --profile phone --video   # a battle in Chrome, played like a person
npm run viewports -- --shots   # every screen at every screen size, and a phone turned mid-battle
npm run look             # screenshots of the home, the Hero Hall and every map at each graphics level
npm run reel             # a short video of a battle played at a person's pace
npm run loadtime         # time to interactive, cold, on a laptop, a mid phone and a slow phone
npm run perf             # frame times at each graphics level on the GPU, a slow CPU and SwiftShader
```

The browser scripts use the installed Chrome (`CHROME=/path/to/chrome` to change it) and serve `dist/`, so run
`npm run build` first. Their recordings (videos, screenshots, JSON reports) go to `recordings/`, which is not committed.

## Deploy

```bash
npx wrangler login
npm run deploy -- --dry-run   # build and check, without uploading
npm run deploy
```

The site is served at its Custom Domain (`wrangler.jsonc`), with no workers.dev address and no preview URLs.

## Backed by

Man & Bot

Web games, 
browse and play on [Maize.Live](https://maize.live),
watch on YouTube [@RadWebGame](https://www.youtube.com/@RadWebGame),
latest on X [RadWebGame](https://x.com/RadWebGame).
