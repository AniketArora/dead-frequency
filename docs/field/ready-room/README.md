# Home and loadout review

The [previous home screen](../quarantine-final/menu.png) showed the operator name in the footer. The [updated home screen](home.png) lets the player switch unlocked operators and inspect their starting weapon, rank and uniform before deployment. Tap the portrait or Operators to browse profiles. Tap the uniform name to change cosmetics. Tap the reward to go to its quest, or select **Track** on another quest. The save retains the selection until the reward is earned. Service Revolver is the initial suggestion because every enemy kill contributes.

## What to inspect

- [Run setup](setup.png) links to the [Operators screen](operators.png). The [locked profile](roster.png) shows what the operator does and how to unlock them. Previewing a locked operator and pressing Back leaves the current selection unchanged.
- The [locker](locker.png) and [headgear](hats.png) show the gear before it is earned. The [equipped example](equipped.png) and [gameplay check](deployed.png) use Ice and Crown granted in an isolated test session.
- The [Armory](upgrades.png) shows permanent upgrade effects, ranks and requirements. The [quest list](reward.png) pairs goals with unlock art.
- Other viewport checks cover [320 by 568](home-320.png), [844 by 390](home-844.png) and [1280 by 720](home-1280.png).

## Asset and test notes

The portraits come from the existing [Mint trooper and project equipment](../DIRECTION.md). Uniform previews use the same fabric recoloring as gameplay. Headgear meshes and additional weapon icons are original project art. The menu displays static WebP renders with a shared headgear layer for the idle pose. It does not keep a second 3D renderer running. The 21 operators share a skeleton. Each has a [face](faces.png) and [body proportions](builds.png) generated from their operator profile. Run `node scripts/portraits.mjs --lineup` with CHROME set to the Chromium executable to regenerate the two sheets.

Set CHROME to the Chromium executable. Run `node scripts/portraits.mjs` to rebuild the portraits, or append `--hats` to update only headgear. Run `LIVE=1 node scripts/home-check.mjs` for the full check including WebGL deployment. The shorter default mode holds back the renderer so menu interactions can be checked during loading.

The late-game simulation uses a level 12 beam and tome, triple attack speed, double duration, guaranteed single critical hits and two Knuckles stacks. At 30, 60 and 120 simulation steps per second it recorded 384 DPS and 50 critical hits over 10 seconds on a stationary boss dummy. These are simulation results. Physical smartphone performance, independent usability review and all late-game item combinations remain unverified.
