# Dead Frequency

Mobile browser bullet heaven. You move and jump. Weapons fire on their own. Kills drop XP. Level-ups offer weapons and tomes. Gold opens chests. Stages end in a boss or a timer, then a final swarm and a portal.

The look is original military horror: fog, bunker walls, shamblers. No Call of Duty or Megabonk assets.

## Play

```bash
npm install
npm run dev
```

Open the local URL. Add `?fast=1` to run stage clocks at 8x.

Pick an operator, map, tier, and optional challenge, then Deploy. Tier 1 plays one stage, Tier 2 plays two, Tier 3 plays three. After the last stage you fight the final boss, then take the portal.

Touch: left stick moves, Jump, Slam, Use. Desktop: WASD, Space, Shift, E, F.

## Checks

```bash
npm test
npm run build
npm run assets
```

`npm run assets` needs Blender. Models land in `public/models`.
