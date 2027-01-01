/**
 * Turns GPU failures that three.js only logs into one fixed code per kind,
 * so the opt-in error diagnostics can count them. A pipeline over WebGPU's
 * texture limit once left the Station 07 floor blank for a day with nothing
 * but a console line.
 *
 * Only these codes leave this module, never a driver message, shader source
 * or pipeline label. Each kind goes out at most once per session.
 */
export type GpuErrorCode =
  | "validation"
  | "out-of-memory"
  | "internal"
  | "pipeline"
  | "shader";

/** The default `emit`: dispatched on `window` with the code as `detail`. The game passes `reportError` instead. */
export const GPU_ERROR_EVENT = "df:gpu-error";

/** What three r188 passes to `renderer.onError` for an uncaptured WebGPU error. */
type Uncaptured = { api?: string; type?: string; message?: string };
type Log = (type: "log" | "warn" | "error", message: string, ...params: unknown[]) => void;
export interface GpuErrorSource {
  // three r188 passes an Uncaptured object; @types/three still says a string.
  // Method syntax keeps the renderer assignable either way.
  onError(info: unknown): void;
}
export interface ConsoleHook {
  get(): Log | null;
  set(fn: Log): void;
}

/** Codes for an uncaptured device error, by the GPUError subclass three reports. */
export function uncapturedCode(info: unknown): GpuErrorCode {
  const type = String((info as Uncaptured | undefined)?.type ?? "");
  if (type.includes("OutOfMemory")) return "out-of-memory";
  if (type.includes("Internal")) return "internal";
  return "validation";
}

/**
 * Codes for the failures three catches itself and only logs: WebGPU pipelines
 * that fail inside an error scope, and WebGL programs that fail to link.
 */
export function loggedCode(message: unknown): GpuErrorCode | undefined {
  if (typeof message !== "string") return;
  if (/^THREE\.WebGPURenderer: (Async )?(render|compute) pipeline creation failed/i.test(message)) return "pipeline";
  if (message.startsWith("THREE.WebGLProgram: Shader Error")) return "shader";
}

/** Passes each distinct code through once. */
export function once(emit: (code: GpuErrorCode) => void) {
  const seen = new Set<GpuErrorCode>();
  return (code: GpuErrorCode) => {
    if (seen.has(code)) return;
    seen.add(code);
    emit(code);
  };
}

function dispatch(code: GpuErrorCode) {
  if (typeof window !== "undefined") window.dispatchEvent(new CustomEvent(GPU_ERROR_EVENT, { detail: code }));
}

/** three's own console output, for when no other console function was set. */
const plain: Log = (type, message, ...params) => {
  const trace = params[0] as { isStackTrace?: boolean; getError?: (message: string) => unknown } | undefined;
  if (type !== "log" && trace?.isStackTrace && trace.getError) console[type](trace.getError(message));
  else console[type](message, ...params);
};

/**
 * Chains onto the renderer's uncaptured-error callback and three's console
 * function. Both keep logging as before. Call it once per renderer; the game
 * makes one.
 */
export function watchGpuErrors(renderer: GpuErrorSource, log: ConsoleHook, emit: (code: GpuErrorCode) => void = dispatch) {
  const report = once(emit);
  const uncaptured = renderer.onError.bind(renderer);
  renderer.onError = (info) => {
    try {
      report(uncapturedCode(info));
    } finally {
      uncaptured(info);
    }
  };
  const previous = log.get() ?? plain;
  log.set((type, message, ...params) => {
    try {
      const code = type === "error" ? loggedCode(message) : undefined;
      if (code) report(code);
    } finally {
      previous(type, message, ...params);
    }
  });
  return report;
}
