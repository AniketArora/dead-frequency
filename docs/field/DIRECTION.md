# Blackout Yard art direction

The landing pad is the last safe place in a failed quarantine. Read the site from south to north. A sunken laboratory feeds a containment checkpoint. Beyond it, the raised antenna station still broadcasts. Freight moves east and west. The facility has open cutaways for the fixed camera. The lab sits 3.6 m below grade.

## Matched trials

The first WebGL build drew the same seeded encounter from the same camera at 390 × 844. All three trials used 46 calls and 34,708 triangles in the opening combat frame. Their fragment work differs. No GPU timings were available. The actors, rig and animation were held constant, so none of these treatments fixed the mismatched skeleton or floating equipment.

| Trial | Evidence | Judgment |
|---|---|---|
| Retro | [Olive grade and ordered colour quantization](retro/combat.png) | Good aged field-film appearance. The operator merges with the asphalt, and orange threats turn brown. |
| Modern | [AgX tone mapping](modern/combat.png) | Best separation of dark surfaces. The helmet and pavement retain midtones. Selected, with less red spill and more subdued rims. |
| Comic | [Stepped light and diagonal hatch](ink/combat.png) | Strongest graphic signature. Hatching and painted grit compete at phone scale. |

These are rendering prototypes on the original art. The final node-material renderer uses the selected look. The two discarded GLSL treatments in the capture script target the earlier renderer.

## Rules for new work

- Keep human scale around 1.82 m. Build equipment to the sockets. Reserve broad shoulders for riot units and asymmetrical cylinders for the Containment Chief. The current operators share one base mesh. Add differences in tailoring, faces and posture before expanding the roster.
- Keep shooting lanes clear. Place the sign on the crossing, the machinery behind the collision face and the service lines along the walls. Give each encounter a way around cover. The centre road climbs 5 m to the relay. The approaches outside the two ramp walls bypass the choke. Test both sides against ranged enemies.
- Use painted steel blue, ivory enamel and worn ochre. Amber identifies power and mechanical hazards. Red marks breached equipment. Cyan identifies interaction and active instrumentation. Avoid screen-wide emission.
- Outside, blend photo asphalt, painted markings and a wet lobe based on view angle. Inside the lab, use large jointed panels and drainage grilles. Preserve the blood trail at the cracked capsule, the abandoned treatment bed and the ruptured reactor opposite the intact one. Keep the floor legible at 390 px.
- Facility sections bake directional light and base darkening into vertex colours. A shared weathered sign atlas keeps a material per kit. The ground combines baked vertex lighting, a moving lamp, projected marks and wet reflections. Hardware gets a repeating generated normal and roughness tile. Cloth receives higher roughness. The crowd samples animated positions and normals from texture rows. These techniques leave hard contact circles and limited dynamic response on architecture.
- Use one short flash at the muzzle, with hit feedback mainly from the target. Avoid masking attack telegraphs. The particle pool is capped at 360. Battery saver limits resolution and skips detailed crowd indices. MSAA is requested on low-density screens outside economy mode at renderer creation. Changing the option during a run does not recreate the graphics context.

## Provenance

The [asset manifest](assets.json) covers every model, picture and sound under `public`. Each entry has a SHA-256, a source, and whether a build ships the file. Run `node scripts/field-assets.mjs` to rebuild it. The script also prints any shipped file that has no source. There are none today.

| Shipped files | Source | Licence, and how it is known |
|---|---|---|
| `relay`, `yard_*`, `dune_*`, `fog_*` | `scripts/make_relay.py` and `scripts/make_map_kits.py` | Made for this project |
| Boss costumes, riot armour, bone soldiers, bone rollers, wraith cloth, operator gear, signs, surface grain | Code under `src/` | Made for this project |
| `portraits/` | `scripts/portraits.mjs`, which photographs the game's own operators, uniforms and hats | Made for this project. The figure is the CC0 `trooper` |
| `dead-frequency.mp3` | An AI audio generator, 26 December 2026, from an original prompt | Made for this project |
| `transmission.webp` | An AI image generator, 26 December 2026, from an original prompt. The source picture is in `concepts/` | Made for this project |
| `trooper`, `zombie` | [Mint](https://github.com/mintdotgg/free-animated-3d-characters) | CC0 1.0, stated inside the source files |
| `ghost`, `mummy` | [Pixor library](https://pixor.art/library/) | CC0 1.0, stated inside the files |
| `scorpion` | [Gobkit](https://gobkit.com) | CC0 1.0, stated inside the source file |
| `zribcage`, `barrel`, `watertower` | [Quaternius Zombie Apocalypse Kit](https://quaternius.com/packs/zombieapocalypsekit.html) | CC0, stated on the pack page |
| `crate`, `rubble` and their two colour maps | Kenney Survival Kit and Graveyard Kit | CC0, stated by [Kenney](https://kenney.nl/support) |
| Ground photos | [Poly Haven](https://polyhaven.com/license) | CC0, stated on the licence page |

The Quaternius and Kenney files came from a mirror. They carry no licence text of their own, so the pack pages are the evidence. Keep the notices for the bundled fonts (SIL Open Font License), Lucide icons (ISC) and three.js (MIT) with any release.

`public/models` also holds models from earlier versions. Some have no recorded source. No build copies them, and nothing in the game asks for them.
