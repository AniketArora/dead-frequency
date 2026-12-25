# Dead Frequency

Mobile browser bullet heaven. You move and jump. Weapons fire on their own. Kills drop XP. Level-ups offer weapons and tomes. Gold opens chests. Stages end in a boss or a timer, then a final swarm and a portal.

The look is original military horror: fog, bunker walls, shamblers. No Call of Duty or Megabonk assets. A stage starts with one enemy type. Every 60 seconds one more type joins the spawn pool, drawn from the types whose earliest time has passed. On Fog Cemetery the last portal sits in the crypt. The crypt holds the extra chests and pots, then an exit back to the cemetery. Vault Break timers are 240, 180, 120, and 90 seconds because the source pages say escape in time without giving those clocks. The crypt loot room itself has no horde, because the source pages do not list crypt enemies. The final-boss map runs the same ghost swarm as a stage final swarm, because a recorded run on the source pages farms that map's swarm. Hits give 0.15 seconds of invulnerability. Close bursts, pillars, spikes, darkness, and chasing roots or stones hit once for their listed multiple. Lasers and disco lasers hit for their listed multiple each contact, gated by that invulnerability. Final-swarm refill uses the same Difficulty spawn multiplier as the spawn target, on top of a base 18 credits per second, because the source pages say refill rises with Difficulty without giving a credit rate. Poison ticks twice a second and burn hits once a second. Pickup range pulls XP and gold, and powerups stay until you walk onto them. Contact zones roll on-hit items at most once per enemy every 0.2 seconds, because the source pages say contact weapons roll whenever they touch an enemy and give no rehit delay. Other area zones roll on-hit items on that weapon's attack cycle. Toxin Flask drops a poison pool of radius 2.2 times Size when the flask lands or hits, because the source pages name lasting poison zones without a radius. A flask flies to its target, or 36 units when nothing is in range, at its projectile speed, because the source pages say flasks land sooner with Projectile Speed and give no travel range. Flask poison lasts 3 seconds times Duration, capped at 5 seconds, and a pool adds 3 stacks on each proc, because the source pages give the duration and cap without a stack count. Zone hits use that weapon's knockback. Incendiary Trail knockback stays 0. The Damage Tome multiplies the Damage multiplier instead of adding into it. Field Ration drops a pickup that heals 8 percent of Max HP plus 10. Incendiary Trail drops a patch every 0.15 seconds divided by Attack Speed, because the source pages say Cooldown fires its bursts faster and give no burst gap. A War Scythe elite kill makes the next sweep deal double damage in a 20 percent wider radius, because the source pages say elite kills charge a stronger attack and give no numbers. Bloaters explode for their hit damage in radius 4 on death, and Cactus Spit fires a bolt every 2 seconds, because the source pages name those specials without numbers. Shield pickups add 25 shield for 15 seconds, because the source pages give the 15 second length without the amount. Boss attack cooldowns that the source pages list as ranges use the low end, except Fog darkness, roots, and spikes, which use 40, 22, and 22 as midpoints. Boss hazard radii that the source pages omit are 1.2 to 8. Line spacing is 3.2. Wind-up lengths that the source pages omit are 0.3 to 0.8 seconds. The final swarm waits 1.5 seconds after the stage boss dies or the timer ends, because the source pages name a short grace period without a length. Shady Guy prices vary by 10 percent around the listed formula, because the source pages name a random spread without a size. Coffin ghosts use damage 20, 25, 30, and 35 and knockback resistance 1, 2, 3, and 4 in coffin order, because the source pages give those ranges without assigning each ghost. Burn Grid lava covers the inner 150 by 150 of the 180 map, stays off for the first 5 seconds of each 8 second cycle, and deals 20 HP per second, because the source pages say lava periodically covers most of the map without a shape, a start delay, or a damage number. Allied ghosts hit once every 0.5 seconds, because the source pages say they deal 1.5 times damage without a hit delay. A Charge Shrine pays its three stat offers when the zone fills. The crypt floor is flat. Ilya's Size passive stops at 4×, and Size from other sources still adds.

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
