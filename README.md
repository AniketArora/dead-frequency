# Dead Frequency

Mobile browser bullet heaven. You move and jump. Weapons fire on their own. Kills drop XP. Level-ups offer weapons and tomes. Gold opens chests. Stages end in a boss or a timer, then a final swarm and a portal.

The look is original military horror: fog, bunker walls, shamblers. No Call of Duty or Megabonk assets. A stage starts with one enemy type. Every 60 seconds one more type joins the spawn pool, drawn from the types whose earliest time has passed. On Fog Cemetery the last portal sits in the crypt. The crypt holds the extra chests and pots, then an exit back to the cemetery. Vault Break timers are 240, 180, 120, and 90 seconds because the source pages say escape in time without giving those clocks. The crypt room itself has no horde, because the source pages do not list crypt enemies. Contact zones roll on-hit items at most once per enemy every 0.2 seconds, or once per weapon cycle when that cycle is longer, because the source pages say contact weapons roll on touch without a rehit delay.

## Play

```bash
npm install
npm run dev
```

Open the local URL. Add `?fast=1` to run stage clocks at 8x.

Pick an operator, map, tier, and optional challenge, then Deploy. Locker equips hats and skins. Armory spends Silver, including Boombox music after every yard boombox is on. Tier 1 plays one stage, Tier 2 plays two, Tier 3 plays three. After the last stage you fight the final boss, then take the portal. Hats and skins are cosmetic. Rank uses 2000 XP per rank because the source pages do not give the rank formula. Character buy prices are the same kind of labeled default. Ghost Wrap's post-evade speed burst is +30% for its listed duration, because the source pages name the burst without a speed number. Panic Cloak's speed stacks last 2 seconds, because the source pages name the stacks without a duration.

Touch: left stick moves, Jump, Slam, Use, and Flex on Titan. Desktop: WASD, Space, Shift, E, F.

## Checks

```bash
npm test
npm run audit
npm run build
npm run assets
npm run playtest
```

`npm run assets` needs Blender. Models land in `public/models`.
