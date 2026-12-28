# Dead Frequency | Mobile field test

The goal was to make a run legible in motion, give the emergency broadcast a physical presence in the world and keep automatic combat intact. The visual pass focuses on Blackout Yard, the opening operator and the boss. The settings, cards, feedback and rendering changes apply across runs.

Open [the comparison](comparison.html) and select any of the eight scenes. The game captures use the same 390 × 844 CSS viewport. The source images are PNGs in this folder. They include staged combat, a forced upgrade roll and a forced defeat. The input test separately triggers an actual level, lethal hit and retry.

## What looked unfinished

The Three.js game already had animated GLB models, a custom ground shader, painted light pools, camera occlusion, a virtual stick and an automatic weapon and tome system. The enemy renderer already sampled 24 poses into a texture, interpolated them per instance and used simpler distant zombie geometry. Replacing that pipeline would have discarded useful work.

The original title poster promises a failing military station. In play, Rook had empty hands and a plain back. A bright ball spawned on the torso. The boss was a dark soldier scaled up. Two shipping boxes and a barrel gave little clue about what happened at the gate. Red illumination, gems and the painted helipad all competed for attention. The HUD gave the stopwatch more weight than the round. The death panel had no immediate retry.

The frame loop walked a pool of 100 shot bodies and 100 trails, each body with its own glow sprite. It could also hide hostile bolts when player shots filled the pool. Pickup geometry already used instances, but off-camera drops still entered the batch. The joystick read two layout boxes on every move and releasing it cancelled another finger's held jump.

## Art decision

The studies use the same live scene, same positions, same HUD and same resolution. Scores are visual judgment on a five-point scale. Higher scores mean stronger results. Cost estimates describe the work to extend the look across the existing game.

| Study | Identity | Readability | Atmosphere | Scalability | Integration cost | Median frame interval and range |
| --- | ---: | ---: | ---: | ---: | --- | --- |
| [A · Retro](A.png) | 4 | 3 | 4 | 3 | Medium. Regrade textured materials and control grain at low resolution. | 40.5 ms, 39.3 to 44.2 |
| [B · Low-poly](B.png) | 4 | 5 | 5 | 4 | Medium. Author fixtures and ground lighting per site. | 43.3 ms, 40.4 to 53.6 |
| [C · Comic](C.png) | 5 | 4 | 3 | 3 | High. Maintain cel bands and contours across skinned, instanced and transparent materials. | 43.3 ms, 40.2 to 44.1 |

B won because the orange edge of a walker remained visible against a cool road while warm light identified the gate. A's dither broke up small loot. C had the most distinctive silhouette but the hard color bands obscured road texture. The final look borrows C's stronger contours and omits B's extra directional light. The alternatives remain isolated in the test scripts. No cross-vendor judge was configured.

## What changed

- The gate now tells a short story through paired containment cells, a ruptured chamber, missing specimens, a medical station, torn cables and a trail across the threshold. Equipment occupies existing collision footprints. The road uses the existing ground atlas and directional lighting baked into vertex colors. The new lab props share one cached mesh.
- Rook carries a radio and an animated hand-mounted flare staff. The staff gains additional hardware at levels 3 and 6. Shooter rigs use a carbine. The boss wears an amber respirator with asymmetric tanks. Standard walkers recoil, then topple on lethal hits. The effect reuses the crowd animation batches.
- Two instanced batches draw projectile cores and trails. Hostile bolts get priority. Player shots brighten with weapon level. The renderer culls distant drops and off-camera loot. XP produces a short pickup flash. Hits pan left or right according to position.
- Slam stuns ordinary enemies in a size-scaled radius. Jump within 280 ms of impact to rebound. A 140 ms input buffer accepts a press during the dive. Holding Jump preserves spare air jumps. Stick release leaves a second thumb's held action intact.
- The round has visual priority. The kit, illustrated upgrade cards, operator selection and debrief share the same equipment language. Deploy again starts with the existing setup. Pause and open Display & feedback to configure the 30 FPS cap, camera shake, damage numbers, effects and haptics. Reduced motion informs initial defaults. The default profile adapts resolution to frame time. Battery saver also limits rendering to 620,000 pixels before adaptive downscaling, with a maximum pixel ratio of 1.

## Measurements

No measurable speedup. Chrome 159.0.8154.58 used SwiftShader on a four-core Linux host. The GPU process used approximately 151% of one CPU during the studies. Software rasterization and presentation dominated wall time. Simulation and render submission together took 3.2 ms at the median in the updated dense sample. These CPU counters exclude asynchronous rendering. The development machine cannot certify sustained 60 or 30 FPS on a phone.

| Scenario | Median frame interval, range | Median slow frame, p95 | Draw calls | Median triangles |
| --- | --- | ---: | ---: | ---: |
| Early, before | 41.3 ms, 37.1 to 43.1 | 48.9 ms | 40 | 25,356 |
| Early, after | 42.3 ms, 38.1 to 69.0 | 50.3 ms | 47 | 32,017 |
| Dense, before | 51.0 ms, 46.6 to 57.6 | 59.2 ms | 43 | 59,598 |
| Dense, after | 50.1 ms, 49.0 to 60.0 | 89.5 ms | 51 | 59,751 |

[Raw timings](benchmark.json) and [study runs](looks.json) cover five alternating trials per version. The Vite production test build exposes the simulation and disables its normal animation loop. Each interval includes a real simulation step, animation, scene submission and the wait for the next browser frame. The test holds resolution at 390 × 844, excludes screenshot work and periodic HUD refresh, warms five frames and measures 18 frames per trial, or 10 for each study. At these sample sizes p95 is the slowest observation in each trial. The higher dense tail warrants investigation. The intervals overlap, and browser scheduling and scripted spawns add variance. The test counts live enemies and submitted crowd instances. The dense fixture starts with 120 enemies and 240 drops at 211 seconds. Scripted events add an enemy. About 35 crowd instances enter the camera view. An eight-call increase buys the visible equipment and added detail. The paired run preceded the relay resource fix.

The [first repeated-scene test](soak-initial.json) rebuilt the same interactive objects over 121.8 seconds. Renderer geometry count climbed from 41 to 74. Relay rings now share geometry by placement within each map and release their resources at map changes. In the [repeat](soak.json), all 30 windows reported 40 geometries and 13 textures over 120.5 seconds. JavaScript heap ranged from 48 to 73 MiB. Median frame intervals across the first and last five windows were 52.6 and 55.2 ms. A concurrent input test affected the middle of the run. This checks resource retention under repeated fixture resets. It cannot establish thermal stability or GPU memory use.

The [continuous production run](live.json) used a 390 × 844 viewport at device pixel ratio 2. A stationary operator started with 120 enemies, extra health, a four-projectile weapon and automatic upgrade selection. The unmodified production loop ran for one minute. Eleven complete five-second windows recorded 82 to 121 enemies. By 55.28 seconds the game had fired 149 projectiles and registered 51 kills. The renderer reduced its drawing width to 362 pixels. Window medians ranged from 48.5 to 68.4 ms. JavaScript heap ranged from 46 to 70 MiB, with 41 geometries and 13 textures. Enemy count changed during play, so this run cannot isolate performance degradation.

## Verification and reproduction

- The production build passed with a large-chunk warning. The main JavaScript bundle is about 942 kB before compression and 255 kB gzipped. All 193 tests and the catalog audit passed.
- The [mobile test](../../scripts/mobile-check.mjs) used Chromium touch events with two simultaneous contacts. It checked independent release, Slam, Pulse, the five preference switches, contextual vendor interaction, XP selection, a lethal hit and redeployment. The control bounds check passed at 320 × 568, 390 × 844, 568 × 320 and 844 × 390. See [setup](mobile-setup.png), [settings](mobile-options.png) and [landscape](mobile-844x390.png).
- Run `npm run build`, `npm test`, `npm run audit`, `node scripts/mobile-check.mjs` and `node scripts/live-horde.mjs` from the project root. Set CHROME_PATH if Chromium lives elsewhere.
- Use `node scripts/field-test.mjs before` on the original source with the test script available, then run it with `looks`. On the updated source run it with `after`, `gate`, `benchmark` and `soak`. The two builds persist under /tmp for the comparison. Running before on updated source would replace the baseline. Finally run `node scripts/field-report.mjs`. The original workspace included uncommitted changes, so the repository HEAD does not identify this baseline.

## Next priorities

1. Profile sustained fights on a midrange Android phone and iPhone. Measure input latency, heat, battery use, GPU time, frame pacing and the 30 FPS cap. Confirm haptics, left-right audio and safe areas on hardware.
2. Investigate the dense slow frames. Capture real GPU traces before adding more geometry. Compare cold-start cost and memory for lazy loading map packs, shared materials and a smaller effects atlas.
3. Give Dust Relay and Fog Cemetery the same level of environmental storytelling. Extend the visible weapon progression to the rest of the arsenal and give each boss its own rig and animation set. Current firearm variants share geometry, and some cards use stamped manuals.
4. Playtest the rebound window and upgrade readability with new players. Check whether they can learn the movement chain and spot a dangerous enemy while moving.
