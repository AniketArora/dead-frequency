# Asset licences


The [asset manifest](manifest.json) covers every model, picture and sound under `public`. Each entry has a SHA-256, a source, and whether a build ships the file. Run `node scripts/field-assets.mjs` from the repository root to rebuild it. The script also prints any shipped file that has no source. There are none today.

| Shipped files | Source | Licence, and how it is known |
|---|---|---|
| `relay`, `yard_*`, `dune_*`, `fog_*` | `scripts/make_relay.py` and `scripts/make_map_kits.py` | Made for this project |
| `textures/runtime/ivy.webp` | `scripts/foliage-atlas.mjs` | Made for this project |
| Boss costumes, riot armour, bone soldiers, bone rollers, wraith cloth, operator gear, signs, surface grain | Code under `src/` | Made for this project |
| `portraits/` | `scripts/portraits.mjs`, which photographs the game's own operators, uniforms and hats | Made for this project. The figure is the CC0 `trooper` |
| `dead-frequency.mp3` | An AI audio generator, 26 December 2026, from an original prompt | Made for this project |
| `transmission.webp` | An AI image generator, 26 December 2026, from an original prompt. The source picture is not kept in the repository | Made for this project |
| `runtime/zombie.glb` body and colour map | `scripts/build-walker.sh`: modelled, sculpted and baked in code by `scripts/make_walker.py` | Made for this project |
| `trooper`, the source `zombie`, and the walker's skeleton and clips (`assets/rigs/walker-rig.glb`) | [Mint](https://github.com/mintdotgg/free-animated-3d-characters) | CC0 1.0, stated inside the source files |
| `ghost`, `mummy` | [Pixor library](https://pixor.art/library/) | CC0 1.0, stated inside the files |
| `scorpion` | [Gobkit](https://gobkit.com) | CC0 1.0, stated inside the source file |
| `zribcage`, `barrel`, `watertower` | [Quaternius Zombie Apocalypse Kit](https://quaternius.com/packs/zombieapocalypsekit.html) | CC0, stated on the pack page |
| `crate`, `rubble` and their two colour maps | Kenney Survival Kit and Graveyard Kit | CC0, stated by [Kenney](https://kenney.nl/support) |
| Ground photos | [Poly Haven](https://polyhaven.com/license) | CC0, stated on the licence page |
| `ph/*`: Station 07 drums, crates, jerrycans, generator, propane, concrete barriers, tyres, floodlights, ammo box, rubbish bags | [Poly Haven](https://polyhaven.com/models) scans listed in [`polyhaven.json`](polyhaven.json), reduced by `scripts/polyhaven-props.py` | CC0, stated on the [licence page](https://polyhaven.com/license) |
| `textures/runtime/{asphalt,potholes,slab}-{albedo,relief}.webp` | Poly Haven [asphalt_02](https://polyhaven.com/a/asphalt_02), [road_damaged](https://polyhaven.com/a/road_damaged) and [cracked_concrete](https://polyhaven.com/a/cracked_concrete), packed by `scripts/ground-pbr.sh` | CC0, stated on the [licence page](https://polyhaven.com/license) |

To rebuild the Poly Haven props, run `node scripts/polyhaven-fetch.mjs` (downloads the 1k sources into the ignored `assets/.cache`), then `blender -b -P scripts/polyhaven-props.py`. Each entry in `polyhaven.json` sets the triangle budget and texture size. `scripts/ground-pbr.sh` fetches and packs the ground sets.

`textures/runtime/ivy.webp` is the grass and ivy atlas. It is drawn from code by `scripts/foliage-atlas.mjs`, replacing an earlier picture that had no recorded source. `rain.webp` arrived in commit 62b72fc, also without a source. Nothing uses it any more, so builds don't ship it.

The Quaternius and Kenney files came from a mirror. They carry no licence text of their own, so the pack pages are the evidence. Keep the notices for the bundled fonts (SIL Open Font License), Lucide icons (ISC) and three.js (MIT) with any release.

`public/models` also holds models from earlier versions. Some have no recorded source. No build copies them, and nothing in the game asks for them.
