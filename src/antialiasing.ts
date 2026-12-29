import * as THREE from "three";
import { RenderPipeline, type WebGPURenderer } from "three/webgpu";
import { screenUV, screenSize, vec4, luminance, mrt, output, pass, renderOutput, select, texture, vec2, velocity } from "three/tsl";
import { smaa } from "three/addons/tsl/display/SMAANode.js";
import { taau } from "three/addons/tsl/display/TAAUNode.js";

// Keep MSAA on an explicit pass so switching modes can release its multisampled buffers.
export class NativeAA {
  private scenePass;
  private pipeline: RenderPipeline;

  constructor(renderer: WebGPURenderer, scene: THREE.Scene, camera: THREE.Camera) {
    this.scenePass = pass(scene, camera, { samples: 4 });
    this.pipeline = new RenderPipeline(renderer, this.scenePass);
  }

  render() {
    this.pipeline.render();
  }

  dispose() {
    this.pipeline.dispose();
    this.scenePass.dispose();
  }
}

export class Smaa {
  private size = new THREE.Vector2();
  private sceneTarget = new THREE.RenderTarget(1, 1, { type: THREE.HalfFloatType });
  private pipeline: RenderPipeline;

  constructor(private renderer: WebGPURenderer) {
    this.sceneTarget.texture.name = "Scene for SMAA";
    const antialiased = smaa(texture(this.sceneTarget.texture));
    const output = renderOutput(antialiased, THREE.NoToneMapping, renderer.outputColorSpace);
    this.pipeline = new RenderPipeline(renderer, output);
    this.pipeline.outputColorTransform = false;
  }

  render(scene: THREE.Scene, camera: THREE.Camera) {
    const { renderer } = this;
    const { x, y } = renderer.getDrawingBufferSize(this.size);
    this.sceneTarget.setSize(x, y);
    const previousTarget = renderer.getRenderTarget();
    const previousOutput = renderer.getOutputRenderTarget();
    const colorSpace = renderer.outputColorSpace;
    // Run each material through its usual tone mapping, keeping the image linear for SMAA.
    renderer.outputColorSpace = THREE.LinearSRGBColorSpace;
    renderer.setOutputRenderTarget(this.sceneTarget);
    renderer.setRenderTarget(this.sceneTarget);
    try {
      renderer.render(scene, camera);
    } finally {
      renderer.setRenderTarget(previousTarget);
      renderer.setOutputRenderTarget(previousOutput);
      renderer.outputColorSpace = colorSpace;
    }
    this.pipeline.render();
  }
}

export class TemporalUpscale {
  private scenePass;
  private temporal;
  private pipeline: RenderPipeline;

  constructor(renderer: WebGPURenderer, scene: THREE.Scene, camera: THREE.Camera) {
    this.scenePass = pass(scene, camera, { samples: 0 });
    const motion = select(luminance(output.rgb).greaterThan(1.16), vec2(2), velocity);
    this.scenePass.setMRT(mrt({ output, velocity: motion }));
    this.temporal = taau(this.scenePass.getTextureNode("output"), this.scenePass.getTextureNode("depth"), this.scenePass.getTextureNode("velocity"), camera);
    this.temporal.currentFrameWeight = .2;
    this.temporal.maxVelocityLength = 24;
    const history = this.temporal.getTextureNode();
    const texel = screenSize.reciprocal();
    const tap = (x: number, y: number) => history.sample(screenUV.add(texel.mul(vec2(x, y)))).rgb;
    const center = this.temporal.rgb;
    const a = tap(-1,0), b = tap(1,0), c = tap(0,-1), d = tap(0,1);
    const low = a.min(b).min(c).min(d).min(center);
    const high = a.max(b).max(c).max(d).max(center);
    const detail = center.sub(a.add(b).add(c).add(d).mul(.25));
    const strength = luminance(high.sub(low)).mul(4).add(1).reciprocal().mul(.48);
    const sharpened = center.add(detail.mul(strength)).clamp(low, high);
    this.pipeline = new RenderPipeline(renderer, vec4(sharpened, 1));
  }

  render(scale: number) {
    this.scenePass.setResolutionScale(scale);
    this.pipeline.render();
  }

  dispose() {
    this.pipeline.dispose();
    this.temporal.dispose();
    this.scenePass.dispose();
  }
}
