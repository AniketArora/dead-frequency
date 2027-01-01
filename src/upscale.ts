import { GPUTimer, RenderPipeline, type WebGPURenderer, type Node } from "three/webgpu";
import { luminance, mix, pass, rtt, vec3, vec4 } from "three/tsl";
import { fxaa } from "three/addons/tsl/display/FXAANode.js";
import { fsr1 } from "three/addons/tsl/display/FSR1Node.js";
import { ao } from "three/addons/tsl/display/GTAONode.js";
import { bloom } from "three/addons/tsl/display/BloomNode.js";
import type { Scene, Camera } from "three";

export class SpatialPipeline {
  private scenePass;
  private pipeline;
  private filtered;
  private resources: { dispose(): void }[] = [];

  constructor(renderer: WebGPURenderer, scene: Scene, camera: Camera, readonly mode: "fsr" | "fxaa" | "cinematic") {
    const source = this.scenePass = pass(scene, camera, { samples: 0 });
    const color = source.getTextureNode();
    const edges = fxaa(color) as unknown as Node<"vec4">;
    let output = edges;
    if (mode === "fsr") {
      // Filter at input resolution so EASU doesn't magnify stair steps.
      this.filtered = rtt(edges, null, null, { depthBuffer: false });
      const spatial = fsr1(this.filtered, .55, true);
      output = spatial;
      this.resources.push(spatial, this.filtered);
    } else if (mode === "cinematic") {
      // Three reconstructs normals from depth when the optional normal buffer is absent.
      const shade = ao(source.getTextureNode("depth"), null as unknown as Node, camera);
      shade.resolutionScale = .5;
      shade.samples.value = 8;
      shade.radius.value = 1.15;
      const glow = bloom(color, .18, .35, 1.1).setResolutionScale(.5);
      const lit = edges.rgb.mul(mix(1, shade.getTextureNode().r, .48)).add(glow.rgb);
      const grade = mix(vec3(.94,1,1.05), vec3(1.05,1,.95), luminance(lit).smoothstep(.06,.68));
      output = vec4(lit.mul(grade), edges.a);
      this.resources.push(glow, shade);
    }
    this.pipeline = new RenderPipeline(renderer, output);
  }

  render(scale: number) {
    this.scenePass.setResolutionScale(scale);
    this.filtered?.setResolutionScale(scale);
    this.pipeline.render();
  }

  dispose() {
    this.pipeline.dispose();
    for (const resource of this.resources) resource.dispose();
    this.scenePass.dispose();
  }
}

export class FrameTimer {
  private timer;
  private pending = false;
  private frames = 0;
  private supported = true;
  private generation = 0;
  ms = 0;

  constructor(renderer: WebGPURenderer) {
    this.timer = new GPUTimer(renderer);
  }

  reset() {
    this.generation++;
    this.ms = 0;
  }

  begin() {
    if (!this.supported || this.pending || ++this.frames % 8) return false;
    this.timer.begin();
    return true;
  }

  end() {
    this.pending = true;
    const generation = this.generation;
    this.timer.end().then(result => {
      if (this.generation !== generation) return;
      if (!result) { this.supported = false; this.ms = 0; }
      else if (result.delta > 0) this.ms = result.delta;
    }).catch(() => { this.supported = false; this.ms = 0; }).finally(() => { this.pending = false; });
  }
}
