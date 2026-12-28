# Dead Frequency | Blackout Yard release review

**Goal** — a polished mobile military horror roguelite. **Decision** — hold release. The art review falls short and physical device performance is unknown. No acceptance target was relaxed.

[Art direction and licensing](DIRECTION.md) · [File manifest](assets.json) · [Test output](tests.txt) · [Route results](routes.txt) · [Image differences](before-vs-current.json)

## What changed on screen

[Ten-second combat capture](film/move-30.mp4) · [One-third speed](film/move-10.mp4). Both contain the same 300 rendered frames. This staged encounter starts with 25 enemies, a level-100 player and boosted health so that menus and death do not interrupt recording. The input follows a circular route. The clips show the game canvas without HUD or sound.

| Encounter | Original | Revised |
|---|---|---|
| Landing | [Pad](before/landing.png) | [Relay truss and ramp](current/landing.png) |
| Firefight | [Staff and mixed rigs](before/combat.png) | [Two-handed launcher and riot unit](current/combat.png) |
| Crowd | [100 enemies](before/dense.png) | [100 enemies](current/dense.png) |
| Boss | [Knight](before/boss.png) | [Containment Chief](current/boss.png) |
| Lab | [South trench](before/zone_10_-39.png) | [Reactor](current/zone_10_-39.png) |
| Treatment | [Pad perimeter](before/zone_-8_6.png) | [Field hospital](current/zone_-8_6.png) |
| Freight | [Container row](before/zone_26_0.png) | [Isolation row](current/zone_26_0.png) |
| Movement | [Original clip](before/move-30.mp4) | [Revised clip](release/move-30.mp4) · [One-third speed](release/move-10.mp4) |

The two short recordings use 90 fixed simulation steps. They omit the DOM overlay and audio. They show motion at authored speed, independent of host frame rate. The revised clip and timing run precede minor visor, tutorial, resolution floor and HUD adjustments. The **current** directory contains the later stills. The **portraits** contact sheets show front, side, rear and distant views of 21 operators and 15 enemy cases before the last visor adjustment. Their single-subject setup hides the environment. The **live** captures use the production loop and simulated touches.

## Defects and iterations

1. **Critical** — the original equipment cancelled hand rotation, the other hand had no constraint and flash placement came from a projectile estimate. The current two-bone solves target a rigid socket pair. The weapon is parented to the actor and driven by the same world pose as both hands. The muzzle follows that pose. The tests below check transforms, not closed fingers or physical contact with the stock.
2. **Critical** — [the first roster pass](roster/arc.png) showed a floating pack, mismatched heads and exaggerated hands. All operators now share a proportioned soldier skeleton. [Optics](portraits/warden.png), [respirators](portraits/hex.png), vests and radio packs separate loadout groups. The cost is reduced individual identity. Several names still resolve to visually identical characters.
3. **High** — repeated fences and undifferentiated roads. New cutaway machinery, emergency power, signs and damaged containment equipment establish the site. The north ramp has a direct route and two outer flanks. The central crossing gives access to east and west freight. Sparse approaches and repeated modules remain, particularly [east of freight](current/zone_49_0.png). No enclosed underground level was built.
4. **High** — a single walk loop and a blocky skeleton shared the yard. The crowd now samples locomotion by distance, with separate jog, attack and death rows for the human infected. Armour is baked into the pose atlas. Further work is needed on abrupt target changes, attack blending and reused death poses.
5. **High** — close enemies overlapped the help strip. Nonessential tips now suppress during close threats. The camera cuts away obstructing gate sections. Transparent foreground attackers can still be hard to read.
6. **High** — the first stress attempt paused at an upgrade. Discarded it, raised the fixture level and added a pause check. A later armour LOD pass reduced the last 550-start frame from [173,364 triangles](final/bench.json) to [139,189](release/bench.json). Software frame intervals remain well above budget.

## Gates

A PASS applies only to the named measurement. Missing evidence prevents acceptance of the full gate.

| ID and metric | Baseline | Target | Actual and evidence | Status | Corrective action |
|---|---|---|---|---|---|
| A · packaged references | No inventory | Zero missing files and joints | [113 files](assets.json), zero unresolved external GLB image paths or invalid skin joint indices | PASS | Add animation binding and UV checks |
| A · art and rights | Mixed assets | All reviewed and licensed, no placeholders or visible defects | [Source audit](DIRECTION.md) incomplete. Fallback primitive paths still exist. Metallic surfaces and clipping need closer review | FAIL | Verify file-level rights, replace unresolved sources, check normals and depth conflicts on devices |
| B · composition | Open pad and repeated paths | 4 zones, 3 landmarks, 2 alternative paths, 3 story scenes, 12 views | [Checkpoint](current/zone_0_6.png), [lab](current/zone_-10_-31.png), [relay](current/zone_9_24.png), [freight](current/zone_-26_0.png). Truss, mast, reactor. Two flanks. Treatment bed, breached capsule, ruptured tank. 20 positions | PASS | Improve the transition spaces |
| B · routes | Corner stalls in earlier probe | No deadlocks in sampled chases | [2,448/2,448](routes.txt) single-agent paths reached attack range. Three radii, 12 destinations and one corner per obstacle | PASS | Extend to simultaneous pursuers |
| B · exhaustive access and occlusion | No exhaustive evidence | All spawns and playable areas, no stuck locations, no concealment over 250 ms | [Spawn and turn tests](../../tests/navigation.test.ts) sample positions. Continuous visibility and exhaustive spawn coverage unmeasured | NOT TESTED | Trace visibility and swept movement over the whole floor |
| C · distinct silhouettes and rigs | Incompatible proportions | Every major archetype, no deformation or persistent clipping | [Riot](portraits/enemy-plated.png) and [chief](portraits/enemy-final.png) differ, but several infected share a body and most operators share a silhouette | FAIL | Author distinct bodies, tailored gear and better hand shapes |
| D · grip and muzzle geometry | No support-hand solve | At most 0.0364 m grip error, correct muzzle and shot axis | [Test](../../tests/operator.test.ts) traverses 21 × 31 IDs. Nine displayed weapon IDs receive 180 frames per operator. Max grip error 0.000040 m rounded up, muzzle transform error 0, firing axis assertions passed | PASS | Add independent flash-pixel and stock-contact checks |
| D · full visual switching | Limited gear | Every combination and transition | Other powers receive a visibility assertion only. Two weapon families share meshes. No full manual weapon switch system or exhaustive flash capture | NOT TESTED | Inspect firing and transitions for each distinct model in motion |
| E · steady contact | No measured anchors | Less than 0.0546 m | [Flat-ground ankle test](tests.txt) maximum horizontal planted displacement under 0.000002 m. This measures the ankle during declared stance | PASS | Measure sole contact on ramps |
| E · full movement | Abrupt yaw and walk loops | All directions, 100–250 ms transitions, two rendered frames to move | 120 ms clip fades and 160 ms gait blending configured. [Touch replay](live/touch.json) moved the player. Frame latency, airborne transitions and resets not exhaustively measured | NOT TESTED | Trace input-to-present latency and turns |
| F · rendering | Basic ground and inconsistent shading | All categories validated, zero shader or seam defects | [Low](current/light-low.png), [key](current/light-key.png), [high](current/light-high.png) vary sun colour and intensity. [WebGL console](current/errors.json) clean. Static props use baked colour. Native WebGPU and device variants remain untested | NOT TESTED | Test individual materials and supported backends on hardware |
| G · readability | Strong red pools and neon silhouettes | 20 frames, 4.5:1 text, 3:1 large indicators, 90% identification in 2 s | Provisional visual review of 20 zone frames plus combat. Foreground fades and dense orange threats remain weak. No timed testers or complete contrast audit | NOT TESTED | Measure composited HUD contrast and run blinded recognition trials |
| H · smartphones | No connected phone | Both profiles, 30 min, no crash, no stalls over 250 ms, thermal loss at most 15% | No phone results. [Live browser](live/touch.json) selected WebGL on a Linux host | NOT TESTED | Run the matrix below with GPU and thermal counters |
| I · horde | [Original](before/bench.json) | Early, mid, late, 50/100/200/300 and cap 550 with stable play | [All six scripted starting counts](release/bench.json) completed. 56 of 180 measured intervals exceeded 250 ms. Natural full-run waves not profiled | FAIL | Profile real hardware and isolate shader, geometry and fill cost |
| J · art review | No weighted baseline | 8.5 overall, minimum 8 in each category, 8.5 environment, character and animation, no critical defects | 5.975/10 intermediate independent AI review. No passing final review | FAIL | See scorecard |
| K · regression | No approved baseline in this run | Reproducible captures, comparison and approval | [31 matching images](before-vs-current.json), motion and pose sheets retained. No approved reference set or automated tolerance sign-off | FAIL | Review deltas, lock approved images and device settings |

## Rendering and stress evidence

[Baseline raw counters](before/bench.json) · [Revised raw counters](release/bench.json) · [Pre-LOD counters](final/bench.json)

One diagnostic sweep per revision ran in desktop Chromium with SwiftShader, WebGL, a 390 × 844 viewport at DPR 1 and resolution fixed to 1. The original renderer used direct WebGL. The revised build used Three's node renderer with the WebGL backend. These developer builds ran on a shared four-core host with variable competing load. Results are insufficient for a speed claim or a handset rating.

For each count the harness injected enemies near the pad, moved the player, primed attacks every eight ticks, dropped gold, and allowed deaths. It sampled 30 animation-frame intervals after five warmups at 1/30 s of simulated time per draw. The p99 here is the maximum. All six revised scenarios fired five shots and recorded 9–16 deaths. Actor count falls during each sample. This exercises the spawn target of 550 at entry only. Normal wave pacing, full upgrade stacks and a sustained 550-enemy fight remain unverified.

| Start → end | Baseline p50/95/99 ms | Revised p50/95/99 ms | JS submit p50 ms | Last draws / triangles | JS heap MB | Last active sparks |
|---|---|---|---:|---|---:|---:|
| 12 → 3 | 116.6 / 266.6 / 333.3 | 183.3 / 366.6 / 416.6 | 4.6 | 48 / 30,175 | 88 | 63 |
| 50 → 35 | 83.4 / 200 / 266.6 | 316.7 / 766.6 / 2066.6 | 8.1 | 49 / 52,940 | 101 | 93 |
| 100 → 85 | 100 / 216.6 / 216.8 | 166.7 / 466.6 / 566.7 | 3.9 | 50 / 75,067 | 112 | 118 |
| 200 → 185 | 133.3 / 233.4 / 283.3 | 183.3 / 366.6 / 383.3 | 4.9 | 50 / 97,470 | 100 | 110 |
| 300 → 284 | 133.4 / 266.6 / 283.3 | 200 / 433.3 / 433.4 | 5.6 | 50 / 107,790 | 104 | 116 |
| 550 → 534 | 133.4 / 233.4 / 283.3 | 216.7 / 466.5 / 516.6 | 6.6 | 50 / 139,189 | 114 | 115 |

JS submit covers simulation and render submission together. It excludes most time until the next display callback. Frame intervals increased in this sample despite the lower distant armour cost. The 50-start outlier and overlapping work make attribution unreliable. Browser heap is an estimate, excluding native and graphics allocations. GPU duration, isolated animation cost, shader timing, compilation stalls and leaks were not measured.

### Device matrix and launch criteria

| Proposed device | Browser | Profile | Availability |
|---|---|---|---|
| Galaxy A14 4G | Chrome | 30 | NOT TESTED |
| Pixel 7a | Chrome | 30 and 60 | NOT TESTED |
| iPhone 15 Pro | Safari | 60 and 30 | NOT TESTED |

The host exposed no test handset. Record OS, browser, backend, pixel ratio and actual render scale on each phone. Repeat each wave after warmup and at the end of 30 minutes. Retain the requested median/p95/p99 thresholds of 16.67/20/33.3 ms and 33.33/40/50 ms. Reject crashes, active stalls above 250 ms, recurring shader compilation stalls, persistent memory growth or over 15% sustained loss. Derive per-device geometry and effects limits from these runs. No such limits have been validated.

## Artistic assessment

An independent AI reviewer assessed an intermediate cut using the relay, outer roads, operator and enemy sheets, and movement footage. No independent human reviewers participated. The weighted result below is provisional. The revised freight signs, body turning, visor and tutorial suppression postdate that review. The later captures do not establish an 8.5 score.

| Category | Weight | Score | Evidence and remaining work |
|---|---:|---:|---|
| Environment | 20% | 6.5 | [Relay](current/zone_0_6.png) establishes place. Outer paths still have long stretches of bare ground. |
| Characters | 15% | 5.5 | [Boss](current/boss.png) has clear tanks but still resembles a large soldier. Armour looks rigid. |
| Animation | 15% | 5.5 | [Movement](release/move-10.mp4) shows distinct strides but repeated crowd poses and quick aim changes. |
| Lighting | 15% | 6.5 | [Lab](current/zone_-10_-39.png) separates warm and cold tanks. Circular pools and hard contact shadows remain. |
| Materials | 10% | 5.5 | [Equipment](portraits/scout.png) and smooth machinery lack the surface detail present on the asphalt. |
| Consistency | 10% | 6.5 | The teal and rust palette holds across zones. Detail density varies sharply. |
| Combat feedback | 10% | 5 | The flare reads clearly but the explosion ring and recoil need more weight. |
| Readability | 5% | 7 | [Dense combat](current/dense.png) keeps the player legible. Runners and ordinary infected overlap. |

### Regression procedure

Use Node, Chromium and ffmpeg. Start the project's Vite server and substitute its actual port. Set CHROME to the local Chromium executable when needed. Use a fresh output name to preserve the evidence. The harness injects the HUD refresh function into the dev entry point, seeds randomness before deployment, stops the normal loop and drives simulation and rendering directly. A separate production touch run keeps the normal loop. Hot reload during a recording invalidates the run.

```sh
npm run build
npm test
node scripts/field-assets.mjs
node_modules/.bin/tsx scripts/field-routes.ts
node scripts/field-touch.mjs
node scripts/field-capture.mjs candidate 5174 still
node scripts/field-capture.mjs candidate-roster 5174 roster
node scripts/field-capture.mjs candidate-bench 5174 bench
node scripts/field-capture.mjs candidate-film 5174 film
node scripts/field-diff.mjs current candidate
```

The measured baseline and revised game seeds were both 281411606. The menu was identical in the [31-image comparison](before-vs-current.json). Selection and end screens changed by under 0.5% of pixels at the 12-channel threshold. The upgrade view changed in part because of the game behind it. Combat changed across 87.1% of pixels. The pad, truss, soldiers, foreground transparency, surface response, HUD and framing all contribute. The three original light captures used exposure changes. The newer set varies the sun itself and cannot serve as a lighting parity test. All current images are candidates for review. Pixel differences are not an art score.

## Verification notes

The last production build completed with a bundle-size warning. The [222 automated checks](tests.txt) passed. The [touch test](live/touch.json) observed displacement after one simulated drag at 390 × 844. It then captured the running game at three other viewport sizes. It did not measure input latency on a physical screen.

[Seven CSS colour pairs](contrast.txt) passed a conservative 4.5:1 check after darkening health, identity and wave backgrounds. [Initial results](contrast-initial.txt) included 2.79:1 for health. The check composites translucent panel colours over white and uses the lightest gradient endpoint. It excludes text antialiasing, disabled states, outlines, other HUD elements and in-world effects. Run `node scripts/field-contrast.mjs` to repeat.

The [decision log](decisions.tsv) follows the captured iterations. **Foundational Thinking** led to separating render fixtures from the live input run. **Build the Lever** led to reusable capture and comparison scripts. **Sequence Work into Verifiable Units** kept the original, first revision and armour LOD counters separate. **Prove It Works** led to a production touch replay and real GLB tests. **Explain the Number** kept software-renderer intervals separate from smartphone claims.
