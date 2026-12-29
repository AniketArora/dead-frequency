# Dead Frequency rendering brief

Three different problems can make a mobile fight feel cheap.

- **Art direction** is the likely issue when a paused frame looks plain. In the [opening yard](playtest/after-early.png), the road, landing pad and gate have similar surface responses despite very different lighting.
- **Visual hierarchy** is the issue when the opening looks good but the [swarm](playtest/after-dense.png) buries enemies under bright loot.
- **Frame pacing** is the issue when stills look sharp and movement stutters. The [existing measurements](playtest/REPORT.md) came from software rendering. They leave the phone bottleneck open.

Start with art direction because the concern is how the game looks. Keep the red emergency beacons and cyan relay readable against wet asphalt. A new graphics API alone cannot decide where the viewer looks.

## What to ask for, in order

| Term and example | Meaning | Request for this game |
| --- | --- | --- |
| 1. [Silhouette](https://www.teamfortress.com/workshop/) | A character's outline makes its role recognizable before surface details resolve. | Check the operator, riot guard and boss as black shapes at phone size. |
| 2. [Lightmapping](https://developer.playcanvas.com/user-manual/graphics/lighting/runtime-lightmaps/) | A lightmap stores precomputed lighting on static surfaces. | Bake gate shadows and colored spill into the yard atlas while keeping the player lamp mobile. |
| 3. [Decals](https://dev.epicgames.com/documentation/en-us/unreal-engine/decal-materials-in-unreal-engine) | Decals layer local detail over repeated surfaces. | Put tire wear on turns and chipped paint at crossings using the existing marks atlas. |
| 4. [Overdraw](https://developer.android.com/topic/performance/rendering/overdraw) | The GPU shades the same pixel repeatedly when layers overlap. | Compare the dense wave with halos and transparent effects disabled individually. |
| 5. [Frame pacing](https://developer.android.com/games/sdk/frame-pacing) | Pacing describes how evenly frames reach the display. | Log median and 95th-percentile frame intervals through a full run on a phone. |
| 6. [Dynamic resolution](https://docs.unity3d.com/es/current/Manual/DynamicResolution.html) | The renderer changes pixel count to control load. | Record actual resolution with frame times so lower sharpness cannot masquerade as a free speedup. |
| 7. [Screen-space level of detail](https://docs.unity3d.com/es/2019.4/Manual/class-LODGroup.html) | An object's projected size determines which mesh to draw. | Compare projected enemy height with the current 3.2-unit cutoff in both phone orientations. |
| 8. [Vertex animation textures](https://www.sidefx.com/docs/houdini/nodes/out/labs--vertex_animation_textures-3.0.html) | A shader reads animated vertex data from textures. | Preserve pose interpolation and check clip boundaries in the crowd shader. |
| 9. [Hardware instancing](https://developer.playcanvas.com/user-manual/graphics/advanced-rendering/hardware-instancing/) | One draw can render many copies of a mesh with individual transforms. | Keep the existing crowd batches and track draw calls as enemy count rises. |
| 10. [Rendering backend](https://threejs.org/manual/pages/webgpurenderer) | A backend translates renderer operations into calls to a graphics API. | Compare default WebGPU with `?renderer=webgl` using identical camera, seed and pixel count. |

## Lessons from adjacent fields

**Film lighting** uses silhouette and motivated light to separate a subject from the background. Let the gate lamps explain red reflections and reserve cyan for safe interactions. A film shot can fix the actor's position. Here the operator can move into any pool of light.

**Display engineering** treats frame pacing and resolution as separate measures. Track both during sustained play. A smooth prerecorded sequence can buffer frames, while buffering a live fight adds input delay.

## Decision and rewritten brief

[PlayCanvas](https://developer.playcanvas.com/user-manual/graphics/) also offers WebGPU and WebGL 2. Switching engines would require rebuilding the custom crowd and material integration. No device measurement currently justifies that cost.

Use Three.js with WebGPU by default and WebGL 2 fallback. Give Blackout Yard directional wet highlights, worn markings and distinct character silhouettes. Preserve instanced animation and readable threats in dense waves. Compare matched scenes on real phones, including cold startup, memory, heat, touch response and sustained frame pacing. Aim for 16.7 ms at 60 fps and 33.3 ms in economy mode. Record the rendering backend and resolution alongside each result.

## Station 07 lighting pass

The checkpoint and research lab use small world-space lightmaps for fixture spill and contact darkening. The sun and weather still change during a run. Two local cubemaps approximate the gate and lab. Asphalt puddles sample the gate probe based on surface roughness, and the helmet and lab glass use the nearest relevant probe.

A 512² shadow map follows the operator and renders up to twelve nearby animated enemies. Distant enemies use the existing ground shadows. Fog beneath the checkpoint, beside the lab vats, and in the crypt scatters along the visible portion of the camera ray, so each surface stops it at its own depth. Battery saver uses the simpler shadows and skips the local fog and SMAA.

Compare `?aa=native` and `?aa=smaa` from the same camera at the same internal resolution. Watch the dish, cables, and rails during a pan. Use the same exposure and weather, then repeat under a dense wave. Adaptive antialiasing skips both SMAA and multisampling when resolution drops under sustained load. Native enables 4× multisampling on lower-density displays.

## Surface, combat, and graphics options

| Feature | Compare in game |
| --- | --- |
| A shared metal trim texture varies edge chips, exposed steel, and roughness. | Look back at the checkpoint gantry from the landing pad. |
| Close infected vary their shoulder profiles, hit reactions, and windups. Heavy and quick variants have distinct recoveries and share the same damage timing. | Face a mixed group of shamblers, runners, and tanks. |
| Asphalt holds rain on flat ground as runoff travels down slopes. Local ripple normals bend wet highlights. | Look up the station ramp as a storm starts and clears. |
| GPU steam sprites sample scene depth and fade where they intersect geometry. | Look at the breached vat and the two cooling stacks with Combat effects on. |
| High adds a live, low-resolution reflection in one puddle on the checkpoint approach. | Compare **Probe** and **Live puddle** under **Settings → Graphics**. |
| Temporal upscale uses jittered low-resolution frames and motion vectors. Animated crowd instances, steam, and bright flashes favor the current frame to reduce trails. | Select **Temporal + sharpen** and pan across the dish, then turn through a wave. |

**Settings → Graphics** saves the preset and individual controls. Balanced is the default. High uses full render resolution, SMAA, and the live puddle. Performance uses 75% resolution, contact shadows and adaptive antialiasing so it skips multisampling at that scale. Battery saver overrides the extra rendering passes for the duration of the setting. The presets and temporal mode need sustained frame-pacing and trail checks on physical phones.

Full resolution matches the display pixel density. The Adaptive and 75% settings use a lower pixel budget, and Battery saver applies its own limit. Temporal upscale still draws the scene at a lower internal resolution and reconstructs it at the output size. SMAA and Native draw the scene at the selected output size. Anisotropic filtering retains more terrain detail at shallow viewing angles, with the highest setting in Full. At minimum Adaptive resolution, terrain uses standard filtering to reduce texture sampling cost. Distant haze and the low-resolution puddle reflection retain their softer appearance.

### Desktop rendering options

Keep **Balanced** as a baseline. To compare the following modes, keep the same map, camera path and render resolution. Watch fence wires during a turn, the flash around a hit, and silhouettes against the sky.

| Setting | What to expect |
| --- | --- |
| FXAA | A single edge smoothing pass. Fine texture detail may soften. |
| FSR 1 + FXAA | FXAA smooths the smaller scene before FSR 1 reconstructs edges and sharpens the image. Try this when GPU shading time limits performance. The extra passes cost time on their own. |
| Temporal + sharpen | Reconstructs from motion and history, then limits sharpening to the surrounding color range. Look for trails on fast-moving enemies. |
| Ultra | Uses adaptive resolution, FXAA, half-resolution ambient occlusion, bloom, color grading and the live puddle. Two overlapping shadow maps follow the operator and cover up to 24 nearby enemies while the render scale allows directional shadows. |
| WebGPU Hi-Z | Tests stationary Station 07 scenery against a two-level depth hierarchy built from solid cover. Until a matching result arrives, the renderer uses CPU frustum checks. WebGL, temporal jitter, other maps and battery saver use the CPU path. |

Adaptive resolution samples GPU time asynchronously when the device supports it and always monitors frame intervals. Static contact shading is baked into terrain vertices during map loading. Distant trees and facility details use simpler geometry. The swarm keeps its shared vertex animation textures and instanced batches.

Terrain loads mipmapped KTX2 on compatible hardware. WebP remains available if compression, workers or the transcoder are unavailable. After changing a runtime terrain WebP, regenerate the compressed files with [pack-terrain.sh](../scripts/pack-terrain.sh).

### Sustained phone check

Deploy into Station 07 on the production build. In the phone's remote browser console, paste [frame-times.js](../scripts/frame-times.js) and play through a busy wave. The script counts frames with renderer activity and skips menus. It reports average FPS, the 95th percentile frame interval, peak enemy count and the output size at the end of each 30-second window for three minutes. Keep the game in the foreground.

Record the phone, browser, preset and battery saver setting. Compare the first and last windows at similar crowd sizes for heat-related slowdown. Repeat with battery saver and the other presets. Watch for trails while panning in Temporal upscale mode. Software rendering on a desktop can check the script but cannot establish phone performance.
