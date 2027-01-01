import type { Camera, Scene } from "three";
import { RenderPipeline, type Node, type WebGPURenderer } from "three/webgpu";
import { colorToDirection, directionToColor, luminance, mix, mrt, normalView, output, pass, renderOutput, rtt, sample, vec2, vec3, vec4 } from "three/tsl";
import { bloom } from "three/addons/tsl/display/BloomNode.js";
import { ssr } from "three/addons/tsl/display/SSRNode.js";
import { ao } from "three/addons/tsl/display/GTAONode.js";
import { fxaa } from "three/addons/tsl/display/FXAANode.js";
import { smaa } from "three/addons/tsl/display/SMAANode.js";

export type EffectsOptions = { bloom: boolean; reflections: boolean; occlusion: boolean; aa: "off" | "smaa" | "fxaa" };

/**
 * The full-quality frame: screen-space reflections on wet ground, ambient occlusion, a restrained bloom on
 * what is brighter than white, then tone mapping and antialiasing on display values.
 * Materials opt into reflections by writing a "reflect" output (strength, roughness); everything else writes none.
 */
export class EffectsPipeline {
  readonly key: string;
  private scenePass;
  private pipeline: RenderPipeline;
  private resources: { dispose(): void }[] = [];

  constructor(renderer: WebGPURenderer, scene: Scene, camera: Camera, readonly options: EffectsOptions) {
    this.key = JSON.stringify(options);
    const source = this.scenePass = pass(scene, camera, { samples: 0 });
    if (options.reflections) source.setMRT(mrt({ output, normal: directionToColor(normalView), reflect: vec2(0, 1) }));
    const color = source.getTextureNode("output");
    let lit = color.rgb as Node<"vec3">;
    if (options.reflections) {
      const packed = source.getTextureNode("normal");
      // The tracer samples normals along the ray, so it gets a function of uv rather than a value.
      const normal = sample((uv: Node<"vec2">) => colorToDirection(packed.sample(uv)));
      const reflect = source.getTextureNode("reflect");
      const traced = ssr(color, source.getTextureNode("depth"), normal, { metalnessNode: reflect.r, roughnessNode: reflect.g, camera });
      traced.resolutionScale = .5;
      traced.quality.value = .45;
      traced.maxDistance.value = 22;
      traced.thickness.value = .4;
      // Stronger than Fresnel allows at this camera height, as the references are: wet ground reads by what it mirrors.
      lit = lit.add(traced.rgb.mul(reflect.r.mul(1.9).min(1)));
      this.resources.push(traced);
    }
    if (options.occlusion) {
      const shade = ao(source.getTextureNode("depth"), null as unknown as Node, camera);
      shade.resolutionScale = .5;
      shade.samples.value = 8;
      shade.radius.value = 1.15;
      lit = lit.mul(mix(1, shade.getTextureNode().r, .45));
      this.resources.push(shade);
    }
    if (options.bloom) {
      // Only lenses, fire and muzzle flashes pass the threshold. The pools and the ground never do.
      const glow = bloom(vec4(lit, 1), .2, .42, 1.05).setResolutionScale(.5);
      lit = lit.add(glow.rgb);
      this.resources.push(glow);
    }
    const graded = options.occlusion ? lit.mul(mix(vec3(.95, 1, 1.04), vec3(1.04, 1, .96), luminance(lit).smoothstep(.06, .68))) : lit;
    if (options.aa === "off") {
      this.pipeline = new RenderPipeline(renderer, vec4(graded, color.a));
      return;
    }
    // Antialiasing samples its input, so the tone-mapped frame goes through a texture first.
    const display = rtt(renderOutput(vec4(graded, color.a)), null, null, { depthBuffer: false });
    this.resources.push(display);
    const edges = (options.aa === "smaa" ? smaa(display) : fxaa(display)) as unknown as Node<"vec4">;
    this.pipeline = new RenderPipeline(renderer, edges);
    this.pipeline.outputColorTransform = false;
  }

  compileScene(renderer: WebGPURenderer) {
    return this.scenePass.compileAsync(renderer);
  }

  render() {
    this.pipeline.render();
  }

  dispose() {
    this.pipeline.dispose();
    for (const resource of this.resources) resource.dispose();
    this.scenePass.dispose();
  }
}
