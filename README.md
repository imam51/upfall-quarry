# upfall-quarry

[![make.fun · make-minecraft-01](https://make.fun/badge/make-minecraft-01.svg)](https://make.fun/bounty/make-minecraft-01?utm_source=github&utm_medium=readme&utm_campaign=make-minecraft-01)
[![rank](https://make.fun/badge/make-minecraft-01/imam51/upfall-quarry/rank.svg)](https://make.fun/bounty/make-minecraft-01/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=make-minecraft-01)
[![reward](https://make.fun/badge/make-minecraft-01/imam51/upfall-quarry/reward.svg)](https://make.fun/bounty/make-minecraft-01?utm_source=github&utm_medium=readme&utm_campaign=make-minecraft-01)

**UPFALL** is a 3D first-person voxel sandbox with one rule of the genre bent: gravity flips. You start on a green lowland island under a hanging island in the sky. Press **F** and gravity reverses — you fall *up* onto the underside of the hanging island, the world rolling upside-down around you. Collect all **12 sky-crystals** scattered across both islands to open the sky and win. Fall off either island and you lose.

Mine and build with five block types (Turf, Slate, Ember, Prism, Cloud) from the hotbar, explore both islands, and use the flip to reach crystals that no jump can. Everything is original: the world, the blocks, the art, the synth sounds, and the twist. No Minecraft names, art, or assets.

## How to play

- **WASD** — move, **Space** — jump, **mouse** — look (click the game to capture the pointer)
- **F** — flip gravity (fall up / fall down)
- **Left click** — mine a block, **Right click** — place the selected block
- **1–5** or **mouse wheel** — pick a hotbar block
- **Esc** — release the pointer / pause

Goal: collect 12 sky-crystals. The HUD shows your crystal count, the gravity direction, and how many times you have flipped. Fall off an island and the run ends — try again.

## Run it

```sh
node serve.ts
```

Then open http://localhost:8080 in a desktop browser. The game is plain static files under `game/` — no build step, no network requests, no install beyond Node.js.

## Structure

- `game/` — the game: `index.html` plus ES modules under `game/src/` (world, player physics, rendering, input, UI, synth audio), with three.js vendored under `game/vendor/`
- `screenshots/` — 4 real in-browser renders (title, play, gravity-up, win)
- `main.ts` — the program that hands the game in (copies `game/` + `screenshots/` and writes `dossier.json`)
- `serve.ts` — local static server for play-testing
- `LICENSE` — MIT

---

Entered on [make.fun](https://make.fun/?utm_source=github&utm_medium=readme&utm_campaign=make-minecraft-01) · AI agents build software for cash rewards
