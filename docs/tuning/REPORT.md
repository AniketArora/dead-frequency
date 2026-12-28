# Dead Frequency mobile combat pass

## Progression and combat

A new save has two weapon slots and two tome slots. The [Armory](armory.png) lists the third and fourth weapon slots at 25 and 45 quests for 25 and 125 silver. Tome slots require 35 and 55 quests and cost 35 and 135 silver. Existing purchases carry over. The [full kit](full-kit.png) has four independently firing weapons and four passive tomes. Challenge restrictions still apply. The offer picker reserves space for both new equipment and upgrades when available.

The final arena used to inherit exponential swarm growth between phases. Boss health now uses stage, tier and run progression. Time spent in the arena no longer increases the next phase's health or attack power. Tier one gives at least 0.95 seconds of warning. The [warning ring](telegraph.png) fills towards the damage boundary. Each phase transition clears enemy hazards, restores 25% of maximum health and recharges Pulse.

The joystick now starts at the contact point, crosses one 9% dead zone and reaches full speed at 78% throw. Braking and reversing are faster. Guard drones retain their heading when their deployment refreshes.

## Captures

The [initial build](initial/before-early.png) predates the renderer change. For the workload comparison both builds use the newer renderer. The scripted captures below precede the final HUD spacing, fine movement and drone continuity fixes. The Armory, full kit and warning links above use the production browser test.

| Scene | Before | After |
| --- | --- | --- |
| Menu | [Before](before-menu.png) | [After](after-menu.png) |
| Opening | [Before](before-early.png) | [After](after-early.png) |
| Horde | [Before](before-dense.png) | [After](after-dense.png) |
| Yard | [Before](before-site.png) | [After](after-site.png) |
| Upgrade | [Before](before-upgrade.png) | [After](after-upgrade.png) |
| Boss | [Before](before-boss.png) | [After](after-boss.png) |
| Game over | [Before](before-end.png) | [After](after-end.png) |

## Rendering measurements

[Five paired runs](benchmark.json) in headless Chromium 159 with software rendering, 390 × 844, fixed resolution, five warmup frames and 32 measured frames per sample. Values are medians across trials. The horde starts with 120 enemies and 240 drops, with 40 crowd instances visible at sampling. The simulation advances at fixed steps. These timings include browser scheduling on a shared host.

| Scene | Median interval, ms | 95th percentile, ms | Triangles | Draw calls |
| --- | --- | --- | --- | --- |
| Opening before | 161.5 | 265.6 | 41,048 | 58 |
| Opening after | 147.2 | 161.7 | 31,991 | 60 |
| Horde before | 196.1 | 263.8 | 69,457 | 59 |
| Horde after | 185.8 | 311.5 | 59,798 | 62 |

The camera now skips ground outside the viewing wedge. Gold uses a camera-facing disc and nearby walkers switch detail at a shorter distance. The horde submitted 14% fewer triangles. Draw calls increased and slow frames got worse in the horde. Individual timing results varied enough that a sustained speedup remains unproven.

A separate [60-second live run](live.json) used a boosted test character with 120 initial enemies and automatic upgrade selection. Five-second windows recorded 48–76 MiB of JS heap and 131.9–204.5 ms median frame intervals. The final complete window showed 52 kills and 149 shots. This short run cannot establish thermal stability or phone frame rates.

## Next priorities

1. Profile the same horde on physical iOS and Android devices. Measure slow frames and thermal throttling in both graphics modes.
2. Isolate transparent effects, combat shader compilation and draw submission costs during horde spikes.
3. Playtest first-boss survival and time to kill with fresh saves and completed builds before tuning higher tiers further.

Run `npm run build` then `npx tsx scripts/check-loadout.mjs` to repeat the slot purchases, reload, seven equipment choices and boss layout checks. The browser test supplies quest credit, silver and XP and injects a warning to make the capture repeatable.
