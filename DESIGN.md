# Dead Frequency

## What needs to feel better?

| Problem | How to tell |
| --- | --- |
| Game feel | The operator moves backward, a burst lands without a reaction, or input feels late. |
| Visual hierarchy | The player loses track of health, the operator, or the next threat in a crowd. |
| Encounter pacing | An idle player dies before learning the controls, or moving in a circle solves every encounter. |

Start with game feel. A reversed model and missed frames make good movement decisions look wrong. The original HUD also gave a difficulty percentage as much space as the kill count. The live spawn target rises with stage progress, Difficulty, stage index, and Enemy amount, capped at 550, so the horde keeps growing while a player stops for a pickup. These problems need separate playtests.

## Vocabulary, in priority order

| Term and meaning | Where it matters here | A useful request |
| --- | --- | --- |
| [Frame budget](https://web.dev/articles/rendering-performance) is the time available to produce one frame. | A crowded 3D fight feels sluggish when updates arrive late. | Profile frame time on the same device at spawn and during a late swarm, including slow frames. |
| [Bullet heaven](https://store.steampowered.com/app/3405340/Megabonk/) is a survival game where the player's growing arsenal can cover the arena in attacks. | Weapons fire automatically, leaving the player free to move. | Build encounters that reward choosing a route, timing jumps and saving a pulse. |
| [Impact feel](https://arxiv.org/abs/2208.06155) is how forceful a hit feels to the player. | A flare should visibly connect even when it kills instantly. | Synchronize a short flash, sparks and a damage number with the hit. |
| [Visual hierarchy](https://www.nngroup.com/articles/visual-hierarchy-ux-definition/) uses size, contrast and grouping to guide attention. | The bright operator, hostile silhouettes, health and stage clock compete with scenery. | Keep the operator and immediate threats readable in a phone-sized screenshot. |
| [Instanced rendering](https://threejs.org/docs/pages/InstancedMesh.html) draws many copies of one mesh with different positions in a single batch. | Gold and XP drops accumulate in long runs. | Batch pickup geometry and measure draw calls again with hundreds of drops. |
| [Progressive disclosure](https://www.nngroup.com/articles/progressive-disclosure/) keeps secondary decisions available behind a simpler first choice. | Operators, tiers and challenges used to crowd the title screen. | Let Deploy start immediately and keep Run setup one action away. |
| [Recognition rather than recall](https://www.nngroup.com/articles/recognition-and-recall/) lets a player choose using cues they can see. | Previously a weapon upgrade rolled its effects only after selection. | Roll the stats first, print them on the card and apply those exact stats. |
| [Rarity](https://store.steampowered.com/app/3405340/Megabonk/) is the grade attached to a randomized upgrade offer. | Similar cards can have different benefits. | Show the grade in words and preview the actual gain beside it. |
| [Roguelite progression](https://store.steampowered.com/app/1794680/Vampire_Survivors/) carries some rewards from one attempt into the next. | The Armory uses persistent silver while chests use run gold. | Keep permanent purchases and temporary loot visually distinct. |

## Other fields worth borrowing from

**Signage and wayfinding.** Use visual hierarchy and recognition to let a player identify a relay from a distance. A sign normally stays put while a camera moves, so test the same landmark from several directions and with enemies in front of it. [Game Accessibility Guidelines](https://gameaccessibilityguidelines.com/ensure-no-essential-information-is-conveyed-by-a-fixed-colour-alone/) recommends backing color up with shapes or text. The radar uses squares, rings and a diamond.

**Real-time graphics.** Frame budgets and instanced rendering carry over from visualization. A visualization can often settle once the camera stops. The horde keeps moving, so profile an active stage and count the time between input and movement.

## Easy to miss

An average frame rate hides long stalls. Test on a real phone after it warms up. Check that the player can read the radar in grayscale and reach Pulse without releasing the stick. Track first upgrade time, cause of death, and how often players choose to hold a relay. Those observations distinguish difficulty from confusion.

## Revised brief

Build an original 3D military-horror bullet heaven set around a failed emergency broadcast. Start a run in one action. Let automated weapons handle aiming while the player evades the horde, jumps over walkers and chooses when to trigger a radio pulse. Turn relays into places worth defending. Keep spawn pressure rising through the stage, and let the player choose when to summon the boss from the arch. Preview every stat roll, keep silver between runs and reserve the strongest contrast for the player, threats and objectives. Maintain a consistent frame budget as the horde grows.
