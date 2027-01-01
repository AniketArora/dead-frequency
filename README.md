# Dead Frequency

A 3D bullet heaven for phone and desktop browsers. An emergency broadcast has failed, and the dead are walking towards the signal. You move, jump, slide and slam. Your weapons aim and fire on their own.

The look is original military horror. The game ships no Call of Duty or Megabonk models, audio or names.

- [Play](#play)
- [Controls](#controls)
- [A run](#a-run)
- [Rules reference](#rules-reference)
- [Development](#development)
- [Assets and licences](#assets-and-licences)

## Play

```bash
bun install
bun run dev
```

Open the local URL and press Deploy to start a run. Tap the portrait or Operators to browse the roster. Each profile shows the operator’s playstyle, starting weapon, stats and unlock requirements. Select an operator to confirm, or use Back to keep your current pick. Run setup lets you change operators and choose Expedition or Dead Air. In Expedition you can also choose the map, tier and challenge.

| Address option | What it does |
| --- | --- |
| `?renderer=webgl` | Forces the WebGL 2 fallback. The game prefers WebGPU. |
| `?aa=native` | Uses the renderer's native antialiasing path for comparison. |
| `?aa=smaa` | Keeps SMAA active while battery saver is off, including at a reduced render scale. |
| `?aa=temporal` | Uses temporal upscaling while battery saver is off. |
| `?fast=1` | Runs the stage clocks at 8x. |
| `?sw=1` | Turns on the offline service worker for a production build on a local address. |
| `?sw=0` | Removes the service worker and everything it stored. |

After one visit the deployed game also opens offline, and the browser can install it as an app. Maps you have played stay available offline.

Progress is saved in the browser. If the browser blocks storage, the game says so once and keeps going until you close the tab.

## Controls

| Action | Keyboard and mouse | Touch |
| --- | --- | --- |
| Move | WASD or arrows | Drag the left side |
| Look | Mouse. Click the view to lock the pointer | Drag the right side |
| Aim directional weapons | Hold right mouse | Automatic targeting |
| Jump | Space | Jump |
| Slide | Ctrl or C | Slide |
| Slam | Shift | Slam |
| Pulse | Q | Pulse |
| Use | E | Use, shown beside shrines and vendors |
| Brace, Titan only | F | Brace |
| Pick a card | 1, 2 or 3 | Tap it |
| Pause | Esc | Pause button |

Open **Settings → Keyboard & mouse** from the title screen or pause menu. Select an action and press a key or click a secondary mouse button on that row. Conflicting bindings swap places. Escape cancels a change. Bindings persist in this browser. Left click captures the mouse. Use C to slide if the browser reserves Ctrl+W.

On a keyboard without Latin letters, the keys work by position.

Movement follows the camera, so W always walks away from the view. A slide is half again as fast as a run, fades in 0.9 seconds on flat ground and lasts longer downhill. A slam stuns what it lands on. Jump as it lands for a higher leap. In Station 07, slide in midair to dash once per jump.

Pause shows your loadout and inventory. **Settings** sits below them, and behind the gear on the title screen:

| Setting | What it does |
| --- | --- |
| Sound, Music | A volume slider and an on/off switch each |
| Look speed | How far the camera turns for the same drag, from 40% to 200% |
| Battery saver | Caps the game at 30 FPS and lowers the resolution |
| Graphics | Performance, Balanced, and High presets with separate resolution, antialiasing, actor shadows, local fog, and reflection controls |
| Camera shake, Damage numbers, Haptics | Turn each off on its own |
| Combat effects | Particles, falling bodies, hit flashes, weather and the slow moment as a boss goes down |

Camera shake and Combat effects start off if your system asks for reduced motion.

## A run

### Dead Air

Choose **Run setup → Dead Air → Deploy** for endless rounds on Station 07. Kill the last infected to start a 15-second break. Press Use away from a machine or tap Next to skip the break. Every third round gives a stat choice. The Yard Warden joins every tenth round.

You start in the courtyard with a working Mystery Box. Kills pay credits automatically. Use a road gate to buy access for the run. Opening all four removes the perimeter and restores every zip line.

| Gate | Credits | Access |
|---|---:|---|
| Barracks | 1,000 | Iron Blood and Overclock |
| Generator room | 1,250 | Main breaker and Scavenger |
| Rooftops | 1,500 | Rooftop cable, Adrenaline and Dead Signal |
| Research lab | 2,000 | Double Feed and the underground lift |

Follow the blue diamond to the generator gate and then the breaker. Use the breaker to power the perk machines and enable the lab gate. Take the lift between rounds to pause the countdown. In the lab, the red console starts an optional 2,500-credit containment fight once per run. Defeat all five elites to reopen the exit and guarantee an experimental weapon on your next paid spin.

Follow the markers on the radar.

- **Gold diamond** — Spend 950 credits at the Mystery Box. Take the weapon, replace one you carry, or leave it without a refund. Duplicates strengthen the existing weapon. The box moves between accessible locations after 4–8 spins. A Signal Surge power-up drops the price to 10 credits for 30 seconds.
- **Cyan triangles** — Pick up to four of the six perks for the rest of the run.
- **Violet diamond** — Take the lab lift, then amplify each weapon up to three times for 5,000, 15,000 and 30,000 credits.

Save and quit from Pause to resume later. Run setup shows your highest round reached and best kill count across completed attempts.

#### Special rounds

The cycle repeats every 20 rounds. The Warden still appears on rounds 10 and 20.

| Round | Event | What changes |
|---|---|---|
| 5 | The Hunt | A smaller pack of fast ghouls. Clear it to refill health, shields and Pulse and gain 25 temporary shield. |
| 8 | Blood Moon | The horde moves 30% faster and kills pay double credits. |
| 12 | Signal Lost | Wraiths take over and the radar goes offline. |
| 15 | Blackout | Emergency lighting and dense fog cut visibility. |
| 18 | Containment Breach | Four armored elites arrive together, followed by extra elites in the wave. |

Each special clear guarantees an experimental weapon on the next paid Mystery Box spin. Guarantees stack and survive saving. Ordinary spins have a 0.5% chance of rolling one.

These weapons are exclusive to Dead Air. **The Singularity** pulls enemies into a gravity well. **Thunderhead** chains lightning across the horde. **The Reaper** strikes with returning blades. **Patient Zero** converts regular enemies into temporary allies and damages elites and bosses directly. **The Broadcaster** blasts nearby enemies and clears incoming shots. **Event Horizon** suspends nearby enemies while bosses stay grounded.

### Expedition

1. Kills drop XP and gold. Each level offers three upgrades. Press Interact (E by default) or tap Open near a chest. Paid chests spend gold.
2. Stand in a cyan relay ring until it fills. It pays a stat choice and refills Pulse.
3. Bring on the boss.
   - **Station 07 and Dust Relay:** find the boss arch and use it when you are ready.
   - **Fog Cemetery:** find the crypt key, then the crypt.
4. The final swarm starts when time runs out or you defeat all stage bosses. On Station 07 and Dust Relay, only defeating the stage bosses opens the exit portal. You can still find and activate the boss arch during the swarm. On Fog Cemetery the portal opens inside the crypt when the swarm starts.
5. The last portal leads to the final boss, which has several phases. Beat it and take the way out.

| Map | Stages | Stage length | What sets it apart |
| --- | --- | --- | --- |
| Station 07 | 1 per tier | 10, 9 and 8 minutes | Stations, walled compounds, roads, zip lines and a research lab with three surface routes |
| Dust Relay | 1 per tier | 10, 9 and 8 minutes | Open desert, moving lifts, and Cactus Spits that shoot |
| Fog Cemetery | 1 | 16 minutes | Low visibility, a locked crypt and a horde of wraiths |

Every Expedition stage is a new map, generated from the run's seed. Buildings, roads, cover, landmarks, hills, relays, secrets and devices are all somewhere new each time. Dead Air keeps the same hand-built Station 07, because its gates, power and perk machines need fixed places.

Hats and skins are cosmetic. The Armory spends silver on weapon slots, tome slots and permanent upgrades. You start with two slots of each and can own four.

## Rules reference

Numbers marked **Default** are this project's own. The public guides either name the rule without a number or do not mention it. Everything else follows the public guides for Megabonk 1.0.69, mainly [bonk.wiki](https://bonk.wiki/economy.html). A test checks the values in this section against the code, so change both together.

### Damage and shields

| Rule | Value | Default |
| --- | --- | --- |
| Safe time after a hit | 0.15 s, or 0.95 s after a boss hit | Boss hits |
| Shield return | Starts after 5 s without damage | |
| Shield refill rate | 50% of the full shield per second | Yes |
| Hit larger than the shield | Breaks the shield and stops there. Nothing reaches HP | |
| Shield pickup | 25 shield for 15 s. It does not refill | Amount |
| Contact blow | Lands 0.35 s after an enemy reaches you. Step clear or jump to avoid it | Yes |
| Next blow from the same enemy | 0.7 s later, or 1.7 s for a boss | Yes |
| Pulse burst | Radius 9 m. Damages and stuns the crowd, hits bosses and clears shots | Yes |
| Pulse charge | 5% per kill, 25% per elite | Yes |

### Enemies

| Rule | Value | Default |
| --- | --- | --- |
| Crowd target | (5 + 200 × stage progress) × (1 + 0.7 × Difficulty + 0.4 × stage index) × Enemy amount, at most 550 | |
| Refill | (12 + 18 × stage progress) spawn credits per second, times the same multiplier. 8 in the final arena | Yes |
| First stage opening | Refill climbs to its full rate over the first 45 s | Yes |
| New enemy types | One more joins every 60 s | |
| Spawn distance | 11 to 16 m, always inside the arena | Yes |
| Personal space | Enemies stop 1.18 m past their own radius | Yes |
| Elites | 0.6% of eligible spawns, with 10 times the HP | |
| Bloater | Bursts 0.6 s after death over 4 m, for its hit damage | Yes |
| Cactus Spit | Stands and swells for 0.6 s, then fires. One shot every 2 s. A stun breaks it | Yes |
| Allied ghosts | Hit every 0.5 s | Yes |

### Bosses

| Rule | Value | Default |
| --- | --- | --- |
| Stage boss HP | Base × tier × time and Difficulty scaling × stage × boss curses | |
| Warning before an attack lands | At least 0.95 s on Tier 1 and 0.7 s above it | Yes |
| Attack intervals | The low end of the listed range. Fog darkness, roots and spikes use 40, 22 and 22 s, the midpoints | Choice |
| Attack radius where none is listed | 1.2 to 8 m, with lines 3.2 m apart | Yes |
| Between final boss phases | Heals 25% of Max HP and refills Pulse | Yes |
| Final arena | 28 m from centre to edge, or the crypt on Fog Cemetery. The boss starts in view and out of reach | Yes |
| Before the final swarm | 1.5 s of grace | Length |
| Coffin ghosts | Damage 20, 25, 30, 35 and knockback resistance 1, 2, 3, 4, in coffin order | Order |

Secrets that wake a boss need a press of Use, and the button reads WAKE. Other secrets open on touch. **Default.**

### Weapons and status effects

| Rule | Value | Default |
| --- | --- | --- |
| Common upgrade | Warhead Primer +0.08 damage, Cyclic Rate +0.075 attack speed, Blast Radius +0.10 size | |
| Offer rarity | Common × 1.0, Uncommon × 1.2, Rare × 1.4, Epic × 1.6, Legendary × 2.0 | |
| Overdrive | Damage × 1.5, 2, 3 and 4 when a weapon and a tome both reach level 3, 6, 9 and 12 | Yes |
| Poison and burn | Poison ticks twice a second, burn once | |
| Contact weapons | Roll on-hit items at most once per enemy every 0.2 s | Yes |
| Toxin Flask | Pool radius 2.2 × Size and 3 stacks per hit. Lasts 3 s × Duration, at most 5 s | Radius, stacks |
| Incendiary Trail | A patch every 0.15 s ÷ Attack Speed, with no knockback | Interval |
| Rotor Saw | An elite kill doubles the next sweep and widens it by 20% | Yes |
| Officer Saber | Upgrades damage, size, projectiles and projectile speed. bonk.wiki leaves these unlisted. Other guides agree on them | |
| Execute | A target it cannot kill loses 2% of its Max HP | |

### Chests, shrines and items

| Rule | Value | Default |
| --- | --- | --- |
| Chests | Luck rolls a rarity, then a random item of that rarity. Skipping only ends the spin | |
| Skeleton Key | Rolls once per chest. Another key rolls only the chance it adds | |
| Balance Shrine | Doubles one stat and halves another. It never picks a stat that is still at zero | Yes |
| Black market | Three items, fixed when the stage is built. Prices vary by 10%. It packs up after one sale | Spread |
| Moai | Offers 2 or 3 items. A gold Moai offers legendaries | |
| Challenge Shrine | 12 enemies with base HP 20, damage 20 and speed 6. Pays only if you beat them there | Pack |
| Ghost Wrap | +30% speed after a dodge | Speed |
| Panic Cloak | Each stack lasts 2 s | Yes |
| Field Ration | The drop heals 8% of Max HP plus 10 | |
| Charge Beacon | Heals 2.5% of Max HP every 0.5 s within 8 + 2n m of a charged relay | Interval |

### Challenges and progress

| Rule | Value | Default |
| --- | --- | --- |
| Vault Break clocks | 240, 180, 120 and 90 s | Yes |
| Burn Grid | The whole field burns for the last 3 s of every 8, at 20 HP per second | Yes |
| Crypt | No horde until the final boss | Yes |
| Rank | 2,000 XP each | Yes |
| Sandstorm | Crosses Dust Relay for the first 18 s of every 90. It cuts the view and hurts nobody. One quest needs it | Yes |

A slow frame still moves the fight on by the time it missed, up to 0.35 seconds, so a struggling phone never plays in slow motion.

## Development

```bash
bunx tsc --noEmit
bun run test
bun run audit
bun run build
```

Combat uses chance, so each test starts from a fixed seed. `SEED=7 bun run test` tries a different set of rolls.

| Where | What |
| --- | --- |
| `src/sim/` | The whole game without a screen. Tests drive this. |
| `src/render.ts` and its helpers | Everything drawn in 3D |
| `src/main.ts` | Menus, HUD, input and the frame loop |
| `src/data/` | Operators, weapons, tomes, items, maps, quests and challenges |
| `src/assets.ts` | The files each map downloads. A build copies only these |
| `src/pwa.ts`, `public/sw.js` and `scripts/vite-pwa.ts` | The offline service worker, the install manifest and Vercel Web Analytics |

| Command | What it does |
| --- | --- |
| `PORT=5173 bun run playtest` | Plays a short scripted run in a browser |
| `node scripts/profile-combat.mjs` | Frame times, draw calls and triangles under load |
| `node scripts/mobile-check.mjs` | Touch controls, after a build |
| `node scripts/live-horde.mjs` | A long stress run, after a build |
| `node scripts/pwa-art.mjs` | Redraws the app icons and the link-preview image from the title art |
| `bun run assets` | Downloads the CC0 source models and ground photos again |
| `bun run optimize` | Rebuilds the smaller runtime meshes after a source model changes |
| `blender --background --python scripts/make_relay.py` | Rebuilds the relay |

The browser scripts read `PORT` and `CHROME_PATH`. Compare timings only on the same machine and graphics backend.

Further reading: the [design brief](DESIGN.md) and the [art direction](ART_DIRECTION.md).

## Assets and licences

| Asset | Origin |
| --- | --- |
| Relay, Yard, Dust and Fog kits, boss costumes, bone soldiers, riot armour, operator gear | Made for this project by the scripts and code in this repository |
| Menu portraits | Pictures of the game's own models, taken by `scripts/portraits.mjs` |
| Soundtrack and title picture | Generated for this project from original prompts |
| Soldier, walker, wraith, mummy, scorpion, crawler, crate, barrel, rubble, water tower | CC0 models |
| Ground photos | CC0, from Poly Haven |
| Anton and Barlow Condensed | SIL Open Font License |
| Lucide icons | ISC |

[Asset licences](assets/LICENSES.md) lists where each file came from. The [asset manifest](assets/manifest.json) holds file hashes.
