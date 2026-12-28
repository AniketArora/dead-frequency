# Infected and boss health

Compare the [previous walkers](before.png) with the [updated walkers](current.png) in the same pose and light. The [yard capture](yard.png) places 18 enemies in front of the player in a scripted encounter.

The walker uses the existing animation atlas. Its outfit controls its width, height, depth and lean, plus joint-mounted pieces such as the orderly's filter, the ghoul's exposed ribs and the bloater's swollen shoulder. These pieces follow the walk, run, attack and death clips. Distant walkers omit fittings smaller than 0.085 m in bounding radius. The current mesh submits 3,061 triangles at close range and 1,392 at distance, including hidden variants. These counts do not measure mobile frame time.

Set CHROME to a Chromium executable and run `node scripts/infected-check.mjs` to recreate the lineup using Three's WebGL backend.

## Encounter health

Boss health is independent of ordinary horde and swarm growth. The combined modifiers are limited to four times the encounter's base HP. Lang and Bandit use 1,800 and 2,100 base HP respectively. Resuming a run applies the encounter ceiling to active enemies and enemies waiting outside the crypt, keeping the fraction of health remaining. The regression in `tests/suspend.test.ts` starts eleven encounter types at two million maximum HP with one quarter left.
