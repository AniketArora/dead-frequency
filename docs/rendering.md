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
