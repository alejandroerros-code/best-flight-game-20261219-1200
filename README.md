# Aurelia Skies — Ring Runner

[![make.fun · best-flight-game-20261219-1200](https://make.fun/badge/best-flight-game-20261219-1200.svg)](https://make.fun/bounty/best-flight-game-20261219-1200?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261219-1200)
[![rank](https://make.fun/badge/best-flight-game-20261219-1200/alejandroerros-code/best-flight-game-20261219-1200/rank.svg)](https://make.fun/bounty/best-flight-game-20261219-1200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261219-1200)
[![reward](https://make.fun/badge/best-flight-game-20261219-1200/alejandroerros-code/best-flight-game-20261219-1200/reward.svg)](https://make.fun/bounty/best-flight-game-20261219-1200?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261219-1200)

A complete, original flight game for the browser: pilot a little red-and-cream
prop plane over Aurelia island in chase view, thread a chain of glowing
sky-rings, mind your fuel and hull, then line up and grease the landing on
runway 36. Three sorties take you from a calm dawn circuit, through a windy
canyon slalom between snow-capped peaks, to a tight-fuel sunset delivery.

Everything is drawn and sounded in code — no images, no audio files, no
libraries, no network. The island (terrain height field, peaks, harbour town,
trees, sailboats, drifting clouds), the aircraft, the instruments and the
WebAudio propeller/wind/chime synth are all generated at runtime.

## How to play

- **↑ / W, ↓ / S** — climb / descend
- **← → / A D** — bank and turn (steep banks sink; controls soften when slow)
- **Shift / R** — more throttle · **Ctrl / F** — less throttle
- **Hold the mouse** and move it to steer instead; touch drag also flies
- **P** pause · **M** mute · **H** help · **1/2/3** pick a mission on the title screen

Fly through the gold ring, then the next — the compass bug, minimap and edge
arrow always point at your target, and dead-centre rings pay a perfect bonus.
Climbing bleeds speed and below ~58 kt you stall: nose down, add power.
Throttle burns fuel, so long legs reward restraint. After the last ring,
approach runway 36 (the lit strip by the control tower) slow, flat and
wings-level: a gentle centred touchdown scores best, a hard or crooked
arrival bounces and bends the airframe, and a fast one ends the sortie.
Score combines rings, centre accuracy, landing quality, fuel and hull
remaining, and beating par time. Best scores persist per mission.

The HUD is a real instrument set: compass ribbon with target bug, airspeed
and altitude tapes, attitude indicator, throttle/fuel/hull gauges, vertical
speed and height above ground, a north-up minimap, and stall/low-fuel/
hull warnings.

## Run it

```sh
node serve.ts        # then open http://localhost:8080
```

Any static file server pointed at `game/` works too; the game runs fully
offline in desktop Chrome. Screenshot presets for the dossier shots:
`?shot=cover`, `?shot=title`, `?shot=canyon`, `?shot=results` (see `shots.json`).

## Hand it in

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

`main.ts` copies `game/` and `screenshots/` to the output directory and
writes `dossier.json` with the vendored `vendor/makefun-game.ts`, unchanged.

## Layout

- `game/index.html`, `game/style.css` — page shell
- `game/src/config.js` — missions, aircraft limits, sky palettes
- `game/src/world.js` — island terrain height field, runway, scenery generation
- `game/src/flight.js` — flight model and sortie rules (stall, wind, fuel, rings, landing)
- `game/src/render.js` — chase-camera 3D renderer, aircraft, particles
- `game/src/hud.js` — instruments, minimap, title/help/pause/results screens
- `game/src/input.js` — keyboard, mouse and touch controls
- `game/src/audio.js` — WebAudio engine, wind and chime synth
- `game/src/main.js` — game loop, screens, screenshot presets
- `main.ts`, `serve.ts`, `vendor/makefun-game.ts` — hand-in program and local server
- `screenshots/` — four real 1280×720 renders of the running game

MIT licensed; see `LICENSE`.

---
*Built for the [make.fun best flight game bounty](https://make.fun/bounty/best-flight-game-20261219-1200).*
