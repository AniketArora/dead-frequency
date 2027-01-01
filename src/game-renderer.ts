import { Renderer, StandardNodeLibrary, WebGLBackend, WebGPUBackend } from "three/webgpu";

const powerPreference = "high-performance";
const webglContext = (canvas: HTMLCanvasElement) =>
  canvas.getContext("webgl2", { powerPreference, antialias: false });

class PreferredBackend extends WebGPUBackend {
  declare device: GPUDevice;

  constructor(private canvas: HTMLCanvasElement, private allowFallbackAdapter: boolean) {
    super({ canvas, powerPreference });
  }

  override async init(renderer: Renderer) {
    await super.init(renderer);
    // A software WebGPU adapter can coexist with hardware WebGL. Decide before
    // the first WebGPU swap chain permanently binds the canvas.
    if (!this.allowFallbackAdapter && this.device.adapterInfo?.isFallbackAdapter && webglContext(this.canvas)) {
      this.device.destroy();
      throw new Error("Using WebGL 2 instead of a fallback WebGPU adapter");
    }
  }
}

// Three's automatic WebGL fallback omits powerPreference when creating its context.
export class GameRenderer extends Renderer {
  readonly isWebGPURenderer = true;
  override library = new StandardNodeLibrary();

  private label?: string;

  get backendLabel() {
    if (this.label) return this.label;
    if (this.backend instanceof PreferredBackend) {
      return this.label = this.backend.device?.adapterInfo?.isFallbackAdapter ? "WebGPU (fallback)" : "WebGPU";
    }
    const gl = this.getContext() as WebGL2RenderingContext;
    const debug = gl.getExtension("WEBGL_debug_renderer_info");
    const software = debug && /swiftshader|llvmpipe|softpipe|software rasterizer|microsoft basic render/i.test(gl.getParameter(debug.UNMASKED_RENDERER_WEBGL));
    return this.label = software ? "WebGL 2 (software)" : "WebGL 2";
  }

  constructor(canvas: HTMLCanvasElement, requested: string | null) {
    const webgl = () => {
      const context = webglContext(canvas);
      return new WebGLBackend({ canvas, context: context ?? undefined });
    };
    const backend = requested === "webgl" || !navigator.gpu ? webgl() : new PreferredBackend(canvas, requested === "webgpu");
    super(backend, { getFallback: backend instanceof WebGPUBackend ? webgl : null });
  }
}
