# Dead Frequency art direction

Original military horror at night: a failed research station still lit by the few fixtures that remained on after the evacuation. The look should feel grounded and atmospheric, closer to a night combat photograph than a cartoon, while the auto-firing bullet-heaven play stays readable at phone size. No proprietary names, logos, machines or models from other games.

## Principles

1. **Night, with motivated light.** Station 07 is always fought at night, and the stage clock only makes it darker. Moonlight is dim and close to neutral. Every bright area on the ground needs a visible source: a sodium wall pack, a gate flood, a searchlight or an alarm. Don't light the whole scene evenly.
2. **Warm against cold.** Sodium amber and fire are the warm accents. Moon and sky shadows lean blue-green, but only slightly, so the frame doesn't turn into a blue wash. Red marks emergency equipment or failed equipment. Cyan is only for interaction and live instruments.
3. **Dark, wet ground.** Asphalt is near-black and catches lamp highlights in its puddles. Puddles reflect a night probe and never a bright sky. Slab staining stays subtle, because broad pale patches read as snow.
4. **Threat reads first.** Zombies are dark silhouettes with glowing eyes. They pick up warm light only where they walk through a pool. The operator keeps a lamp just behind them, towards the camera, so the side the player sees is always lit.
5. **Belongs in the facility.** Station 07 enemies are people who worked or served there: infantry, orderlies, dock crew, suited containment crew and riot units. Skeletons and mummies belong to the other maps.
6. **Restraint.** Keep bloom, emission and supernatural colour for actual events: hits, anomalies and bosses. A gentle lens falloff keeps attention in the middle of the frame.

## References

The three concept frames supplied with the brief set the target: a night compound, a lit horde, sodium and floodlight pools, wet asphalt, and a compact military HUD. They are direction only and are not evidence of what has been built. Real night photographs of industrial yards under sodium light are the reference for pool size and falloff (about 7–9 m from a wall pack at around 2.2 m).

## Implementation decisions

| Decision | Why | Where |
| --- | --- | --- |
| Keep Three.js with WebGPU and the WebGL 2 fallback | The renderer, crowd vertex animation and instancing already work. No measurement justifies migrating engines. | `src/render.ts` |
| Bake the lamp pools into one 512² world-space lightmap covering 136 m of the site, at load | 74 fixtures as real lights would cost per pixel on every material. The baked map is one texture read. | `src/local-light.ts` (`stationLamps`, `bakeSiteLightmap`) |
| The same lightmap lights the ground, facility walls, the crowd and the operator | Pools stay consistent across surfaces. Actors sample it in the shader at their world position, so it costs nothing on the CPU. | `ground.ts`, `facility.ts`, `crowd.ts` (`actorPools`) |
| All fixtures go into 3 merged draws: housing, lens and halo | 74 visible sources for 3–4 extra draw calls | `src/wall-lamps.ts` |
| A night grade in the tone mapper: a luminance-keyed "pools" curve, a filmic toe, split toning and a vignette | Many surfaces are unlit, baked materials, so changing scene lights alone can't darken them. Grading the whole frame covers every material. | `src/tone.ts` |
| Fix the yard's day-to-night cycle at night | The brief and the references call for night. The stage clock still deepens the dark. | `atmosphere.ts` (`yard`) |
| Show Station 07 bonewalkers as suited lab crew on the shared walker body | Removes the white skeletons from the facility and drops one model download from the yard | `outfits.ts` (`hazmat`), `assets.ts` |
| Run the research lab on emergency power: lower ambient, sun and fill | The vats and alarm lamps carry the room | `render.ts` (`buildMap`) |
| Mirror the lamps in wet ground with a second baked "lens" map, sampled along the reflected ray at lamp heights and smeared along the view | The probe alone can't show 74 sources. 8 texture reads give streaked sodium reflections, and low presets skip them | `local-light.ts` (`siteReflection`), `ground.ts` |
| Additive haze cones under each lamp, faded at their silhouettes | Volumetric light at the cost of one merged draw | `wall-lamps.ts` (`shaftMaterial`) |
| Ground from CC0 Poly Haven scans (asphalt, potholed road, cracked concrete) at real scale, each packed into colour+roughness and normal+AO+height | The old pavement was a sourceless blob texture at 18 m per tile and read as flat. Close-up scans average to grey at this camera distance, so the potholes and cracks provide the readable macro detail | `scripts/ground-pbr.sh`, `ground.ts` (`yardSurface`) |
| Normal-mapped ground lit per pixel by the lamp-pool gradient and the operator's lamp, with glints scaled by roughness | The floor is unlit and baked, so this relief is what makes the scan read as a surface | `ground.ts` |
| Bake a seeded variation map per run: tar tone, repair patches, pothole zones, puddle basins | One texture read instead of four noise evaluations per pixel, and no two runs share a floor | `ground.ts` (`groundVariation`) |
| The seed also picks the dead and failing lamps, 2–4 drum fires, prop clusters, ivy and debris. The lightmaps are rebaked in place | Cosmetic variety without touching the walls, pathing or simulation | `local-light.ts` (`reseedSite`), `yard-props.ts`, `barrel-fire.ts` |
| Photoscanned CC0 props reduced in Blender to game budgets, with quarter-resolution far LODs, instanced through `StaticProps` | Replaces the primitive blocks with real surfaces, and adds no draw calls per copy | `scripts/polyhaven-props.py`, `yard-props.ts` |
| One effects pipeline: screen-space reflections on wet ground, GTAO on cinematic, subtle bloom above 1.05 luminance, then tone mapping and SMAA or FXAA | Bloom only catches lenses, fire and muzzle flashes, so the night stays dark. Only the floor writes the "reflect" target, so SSR costs nothing elsewhere. Temporal and FSR modes keep their own paths | `effects-pipeline.ts`, `graphics.ts` (`bloom`, `reflections: ssr`) |
| No DLSS or hardware ray tracing | Browsers expose neither. FSR 1, temporal upscaling with sharpening, SSR and GTAO are the WebGPU equivalents the renderer uses | `upscale.ts`, `antialiasing.ts`, `effects-pipeline.ts` |
| A drizzle that never stops, lit by the lamp pools | Rain only shows where it crosses light, as in the references | `atmosphere.ts` |
| Station 07 walls, gates and containers are physically shaded painted steel: matte paint, polished steel where it has chipped at the edges, pitting relief, wet glossy tops, probe reflections. A low sky fill and the gate light stay on as emission | The old unlit material faked a highlight from a fixed direction and took no part in the reflections. The night lights barely reach a vertical face, so without the fill the walls went black | `facility.ts` (`surface`) |
| Set-piece models with only flat factor materials (perimeter barricades, relays) gain weathering as they are night-graded: triplanar grit and blotches in colour and roughness, grime near the ground, relief, probe reflections; wet tops in the Yard only | These models ship without textures. Triplanar mapping needs no UVs and does not stretch. Models that ship painted maps keep them | `weathered.ts`, `render.ts` (`nightGrade`) |
| The baked lamp light leaves a GGX highlight (`poolSheen`) on walls, weathered props and the horde | The pools are baked light and only ever lit surfaces diffusely. The highlight follows each surface's roughness, so wet steel and fresh blood glint where bare cloth doesn't | `local-light.ts` |
| The horde is physically shaded, with roughness per region from the outfit shader: clammy skin, soaked cloth, leather, wet blood | It costs little and holds up in close views, though at the gameplay camera a body is about 50 px tall and the difference is mostly below a pixel | `crowd.ts`, `outfits.ts` |
| Supply cases stay unlit and stylised | A PBR version was tried. It read worse: the sodium lamps turned the markings orange, the latches went dull under a dark night probe, and loot has to stand out | `supplies.ts` |

## Visual test scenarios

`window.__GAME_DEBUG__` (dev builds only) loads deterministic scenes: `exploration`, `camera`, `animation`, `early`, `breach`, `horde100`, `horde250`, `horde500`, `boss`, `upgrade`, `touch`, `stress` and `lab`. All take a seed, and the default is 42. `camera(yaw, pitch)` fixes the view. `step`, `fastForward` and `benchmark` advance the actual simulation with real inputs. `inspect()` reports player, camera, animation, AI, wave, loadout, draw calls, triangles and memory. `near(radius)` lists the meshes around the player, and `instanced()` lists every instanced draw with its live count and triangles.

```bash
bunx vite --port 5191 --strictPort            # dev server
node scripts/visual-capture.mjs <label> [scenes]  # captures/<label>/*.png + metrics.json; VIEWPORTS=desktop,phone SEED=42 PLAYER=x,z
node scripts/horde-bench.mjs 60                # 100 / 250 / 500 enemies -> captures/horde-bench.json
```

Compare labels at the same seed, yaw and viewport. `captures/` is not tracked by git.

## Measurements (this machine: 4 cores, no GPU, SwiftShader WebGL, 1280×720)

| Scene | Enemies | Simulation ms per frame | Draw calls | Triangles | JS heap |
| --- | --- | --- | --- | --- | --- |
| horde100 | 100 | 1.35 | 163 | 0.70 M | 182 MB |
| horde250 | 250 | 1.66 | 164 | 0.78 M | 210 MB |
| horde500 | 500 | 3.73 | 164 | 0.83 M | 197 MB |
| horde250, after props, ground and fires | 250 | 0.99 | 170 | 1.02 M | 209 MB |
| horde500, after props, ground and fires | 500 | 2.10 | 170 | 1.07 M | 220 MB |

Software rasterisation runs at about 1.4 FPS, so frame-rate figures from this machine say nothing about phones or gaming PCs. Simulation cost and draw calls are valid. Draw calls stay flat as the horde grows. The night pass added 4 draw calls and about 3 k triangles. GPU frame times still need measuring on real hardware with `scripts/frame-times.js`.

## Known gaps against the target

- **Characters (walker done, 2027-01-01).** The owner chose bodies made for this project. `scripts/build-walker.sh` models the common dead in Blender from code: a skin-modifier armature, a sculpted skull, and code-sculpted ribs, face and coverall folds. Occlusion and relief are baked onto a 4.2k-triangle mesh and weighted against the CC0 rig, whose clips keep playing unchanged. The game dresses walkers in a shader (`src/outfits.ts`), so the map carries shading only, and the face sits at the heights that shader paints. The operator's body is still the CC0 trooper. Its head and gear are already generated in code (`src/physique.ts`), so it is the next body to replace.
- **Exterior detail.** Distant facility blocks are still simple kit geometry. Doors, roofs and signage need modelling to the same standard as the gate.
- **Generated maps (done, 2027-01-01).** Every Expedition stage builds its map from a seed, as Megabonk does. Station 07 (`src/sim/yard-gen.ts`) places its eight stations in the woods, three to five walled compounds between them, and a road network joining those to the helipad. A road that crosses a compound wall leaves a gate. Wrecks and camps from the desert kit (a downed transport, a burned convoy, fuel tanks, tents, a dish, a drill tower), container yards, barrier runs, up to three zip lines, the reactor housing, a forest with clearings, and swells and hills in the terrain all move too. So do all nine relays, the six secrets, the armory caches, the lab hatches, the lift, the breakers, the launch pads, the coils and the fuel. Dust Relay and Fog Cemetery (`src/sim/open-gen.ts`) generate their tracks, cover, landmarks, crypt and finds the same way. The kit, lamps, lightmap, ivy, clutter and ground shader are unchanged: they follow whatever blocks and roads the plan lays down. Generated roads are drawn by the floor shader from a baked distance field (`pavingMap`), so kerbs and centre dashes stay crisp. Tests flood-fill generated maps on all three maps to prove every objective is reachable, and check that nothing stands on a road and every cable clears the ground. Dead Air and runs saved before this change keep the authored Station 07 (`plan` 0).
- **Ground cost on phones.** The scan surface takes about 11 texture reads before the optional relief and reflections. It needs a GPU timing on a real phone.
- **Speckled lab panel.** In the `animation` scene, a tall dark panel beside the gate tanks aliases as salt-and-pepper noise. This predates the PBR pass and its source is not yet identified.
- **Effects and HUD.** Muzzle and hit effects and the HUD are unchanged in this pass.
