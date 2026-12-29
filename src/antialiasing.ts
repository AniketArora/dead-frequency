import * as THREE from "three";
import { RenderPipeline, type WebGPURenderer } from "three/webgpu";
import { luminance, mrt, output, pass, renderOutput, select, texture, vec2, velocity } from "three/tsl";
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
    this.pipeline = new RenderPipeline(renderer, this.temporal);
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
