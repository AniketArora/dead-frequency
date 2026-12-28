# Pre-game and reward pass

This revision replaces the guaranteed station tiers in the [perimeter trial](../PERIMETER.md). Ground cases share one appearance and radar treatment. When one opens, Luck weights eligible tiers, then the game picks an available item in that tier. The dial shows the result of that roll. Its twelve markings do not show probability. Skipping and reduced motion preserve the result. Take grants the item.

The [reference game's store page](https://store.steampowered.com/app/3405340/Megabonk/) and community guides to [chests](https://bonk.wiki/economy.html) and [weapons](https://bonk.wiki/weapons.html) informed the short reward sequence and emphasis on compounding builds. The radio dial and Overdrive thresholds belong to Dead Frequency.

## Overdrive

Each weapon pairs with the highest-level tome. The lower of the two levels sets the multiplier. It applies to attacks without changing the saved weapon stat. Adding another tome at the same rank gives no duplicate bonus.

| Shared level | Damage | Attack size before caps |
|---|---:|---:|
| 1–2 or no tome | 1× | 1× |
| 3–5 | 1.5× | 1.15× |
| 6–8 | 2× | 1.30× |
| 9–11 | 3× | 1.50× |
| 12+ | 4× | 1.75× |

The projectile test holds the launcher's damage at 10 and measures shots of 10, 15, 20, 30 and 40. These are isolated multiplier checks. Balance across full runs needs playtesting.

## Verification

Run `npm test` and `npm run build`, then point `CHROME` at a Chromium executable and run `node scripts/check-pregame.mjs` and `CHROME_PATH="$CHROME" node scripts/check-loadout.mjs`. These scripts use isolated saves and inject test currency, milestones, XP and cases.

Compare [old menu](../sharp/menu.png) and [old setup](../sharp/selection.png) with [home](home-390.png), [setup](setup-390.png), [landscape setup](setup-568.png) and [Armory after purchase](equipped.png). The reward sequence progresses through [dial](dial.png), [reel](reel.png) and [item](reward.png). Outcomes vary between runs.

The layout check covers Home, Run Setup, Armory, Locker and Quests at 320 × 568, 390 × 844, 568 × 320 and 844 × 390. It checks horizontal overflow and primary control bounds. Desktop Chromium with software graphics cannot verify physical touch latency, GPU budgets or thermal stability. No independent readability or balance results are claimed.

## Results

| Check | Result | Observation |
|---|---|---|
| Production build | PASS | Vite warned about the 1.36 MB minified JavaScript chunk. |
| Automated suite | PASS | 295 tests passed, including projectile multipliers, loot eligibility and stale purchase protection. |
| Layout | PASS | 20 screen and viewport combinations passed the bounds checks. |
| Reward flow | PASS | Normal, touch skip, keyboard skip and reduced motion each advanced the chest count once and added one copy on Take. |
| Capacity | PASS | Four purchases cost 320 silver. After reloading, randomized choices filled [all eight slots](../../tuning/full-kit.png). The [next offer](../../tuning/level-choice.png) contained upgrades only. |
| Mobile device performance | NOT TESTED | Repeat on physical hardware before release. |
