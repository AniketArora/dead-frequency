# Blackout Yard · Perimeter revision

> This page records how Blackout Yard grew to its current size. The **Now** column was checked against the code on 27 December 2026. The encounter section was measured again that day. The [reward revision](preflight/REPORT.md) covers chests and Overdrive in full.

## What made bosses feel oppressive?

At the time of this revision the Scout's first shot took 10 HP off a 1,004 HP stage boss, while the stage kept sending reinforcements. Three diagnoses lead to different fixes.

* **Time to kill** is the issue when the player evades cleanly but still spends too long chipping away at the health bar.
* **Encounter pacing** is the issue when a build wins alone and collapses as regular enemies divert automatic fire.
* **Telegraph readability** is the issue when players cannot identify a dangerous area before it hits.

Pacing was the strongest signal then. Stage bosses have since moved to the published health formula and carry about ten times as much. The boss is now a check on your whole build, and the player chooses when to start it from the boss arch.

## What changed

| Check | Before this revision | Now | Notes |
|---|---|---|---|
| Playable area | Radius 84 m, 22,167 m² | Radius 176 m, 97,314 m² | A flood fill from spawn reached 91,195 connected square metres at the time, after allowing for the player's radius and obstacles. |
| Routes | Central road grid | Eight stations linked by a continuous circuit | `scripts/field-routes.ts` walks every road segment and chases the player around cover at three enemy sizes. |
| Stage one boss at 4:30 | 1,004 HP, 19.1 damage and 5.18 m/s on Tier 1 | Tier 1: 10,440 HP and 33.8 damage. Tier 2: 12,398 and 42.8. Tier 3: 13,703 and 49.5. All move at 7 m/s | Base HP 9,000 with the published formula: tier × time and Difficulty × stage × curses. |
| Boss contact | A blow every 1.15 s | A blow every 1.7 s, each 0.35 s after the boss reaches you | A boss hit gives 0.95 s of safety. |
| Boss warnings | First special after 1.25 s | At least 0.95 s of warning on Tier 1 and 0.7 s above it | The ring fills towards the edge of the damage. |
| Boss arrival | Reinforcements continued | Reinforcements continue | The arrival stun, five-second pause and Pulse refill from this revision are gone. Pulse refills from relays, kills and final boss phases. |
| Final encounter | 15% heal between phases | 25% heal and a full Pulse between phases | The arena sends the same ghost swarm as a stage, at 8 credits per second. The old population cap is gone. |
| Paid chests | 46 | 54, one of them at each station | Every chest rolls a rarity from Luck, then an item of that rarity. Stations no longer guarantee a grade. |
| Surface detail | Low-resolution painted roads and rings | World-space markings, fine aggregate, concrete joints and tire tracks | Compare the Uplink approach in the `perimeter` and `sharp` captures. |

Run `npm test`, `node_modules/.bin/tsx scripts/field-routes.ts` and `node_modules/.bin/tsx scripts/encounters.ts` from the project root. With the game running locally, use `CHROME=/path/to/chrome node scripts/field-capture.mjs sharp 5173 perimeter` to reproduce station and case views. The case lineup is an explicitly staged comparison of the four gameplay meshes.

The encounter script drops the Scout beside the first stage boss, 6 m away, with one weapon at four times its starting damage. That is far less than a real build has by then. On 27 December 2026 it won none of its trials on any tier. The Scout lasted a median of 5.9, 5.4 and 4.7 seconds with reinforcements on tiers one, two and three. Read it as a measure of boss pressure on an unprepared player. It cannot establish real win rates, device performance or full-run balance.

## Art and reward direction

A high antenna ridge overlooks a depressed listening station. Paired parabolic dishes, pressure vessels with ladder cages and twin exhaust fans distinguish the installations. Steel gantries carry station identifiers above the combat plane and disappear if they block the operator. Opposing corners of the service road provide alternate routes around the central checkpoints. New meshes, sign atlas, case shells and shader patterns are generated in this project. They add no external assets or license dependencies.

Chests follow the [weighted roll documented for Megabonk](https://bonk.wiki/economy.html): Luck picks a rarity, then the chest picks an item of that rarity. An earlier version printed a guaranteed minimum on each case. That is gone, so every case looks alike until you open it. Free drops from bosses and minibosses roll the same way.

## Reframing the brief

Ranked by the decisions they change, these terms make the next review more specific.

| Term and plain meaning | Where it matters | Example in use | What to ask for |
|---|---|---|---|
| 1. A modifier changes a gameplay attribute by a defined amount. | Boss health, pursuit and damage | [Unreal Gameplay Effects](https://dev.epicgames.com/documentation/en-us/unreal-engine/gameplay-effects-for-the-gameplay-ability-system-in-unreal-engine) | Separate tier, curse and stage modifiers and report their combined effect. |
| 2. Duration sets how long an effect stays active. | Recovery after contact and the entry stun | [Unreal Gameplay Effects](https://dev.epicgames.com/documentation/en-us/unreal-engine/gameplay-effects-for-the-gameplay-ability-system-in-unreal-engine) | Check whether the player can escape before the next hit. |
| 3. A flood fill visits the connected region from a starting point. | Four times the usable map | [Red Blob Games on breadth-first exploration](https://www.redblobgames.com/pathfinding/a-star/introduction.html) | Count reachable cells after subtracting collision clearance. |
| 4. A visibility graph links corners that have clear paths between them. | Enemies following the player around cover | [Visibility graphs](https://www.redblobgames.com/pathfinding/visibility-graphs/) | Check every approach separately for walkers and large bosses. |
| 5. Dijkstra’s algorithm finds least-cost routes when edges have different costs. | Distance around long walls | [Red Blob Games on path costs](https://www.redblobgames.com/pathfinding/a-star/introduction.html) | Reuse a distance field for enemies chasing the same target. |
| 6. A rarity weight sets a tier’s relative chance before normalisation. | Loot quality | [Megabonk item weights](https://bonk.wiki/economy.html) | Keep the Luck roll and test every visible reward floor. |
| 7. Diminishing returns make successive upgrades yield smaller relative gains. | Luck stacking | [Megabonk Luck calculations](https://bonk.wiki/economy.html) | Compare reward distributions across early and late builds. |
| 8. Anisotropy increases texture sampling along the most compressed direction. | Pavement seen at grazing angles | [Three.js Texture](https://threejs.org/docs/pages/Texture.html) | Compare oblique ground sharpness and GPU time on real phones. |
| 9. A mesh library groups reusable 3D pieces for constructing levels. | New assets across eight stops | [Godot GridMaps](https://docs.godotengine.org/en/stable/tutorials/3d/using_gridmaps.html) | Give each reusable installation a matching collision footprint. |

**Transport planning** contributes connected catchments and route redundancy. Horde pursuit also has moving targets and different body widths, so a centreline check alone misses failures. Bring back connected area and clearance.

**Signal processing** contributes sampling and filtering. A sharp still can shimmer as the camera moves. Bring back anisotropy and compare the same camera path at low and high render resolutions.

**What else matters** is the time between affordable rewards. More cases give more choices, while the escalating gold curve still limits purchases. Track detours, unspent gold, deaths during purchases and time until a new player first finds the perimeter. Test on phones before judging terrain cost or touch readability.

**Rewritten brief** — Give the Scout a recoverable boss encounter by tuning stacked damage modifiers, contact intervals and reinforcement pacing. Quadruple the connected walkable footprint with a signed industrial circuit and verify visibility-graph routes at each enemy size. Make rarity legible, retain Luck upgrades, and use world-space markings that stay crisp as the mobile camera moves.

## Rendering checks

The drive capture follows a scripted four-second climb from (0, 105) through Uplink. It uses the running game renderer with only chests retained among interactables, no gold, and forward input. Reproduce with capture mode `drive`. The output is encoded at 30 frames per second from fixed simulation steps. Its playback rate is independent of the host's render speed. The service road shading mirrors a quadrant, which depends on the circuit staying symmetric. Station tint and paint are evaluated in world coordinates. The original ground atlas now carries low-frequency shadows and light pools on the circuit.

At the time of this revision the route sweep recorded 1,584 arrivals at attack range for each of the 0.55, 1.4 and 2.2 m radii. Remaining work includes checking previously accumulated hordes at boss entry, testing performance on phones, and independent art and movement review. The previous commercial-release gates remain open.
