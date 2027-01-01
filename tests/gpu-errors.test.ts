import assert from "node:assert/strict";
import { test } from "node:test";
import { loggedCode, once, uncapturedCode, watchGpuErrors, type GpuErrorCode } from "../src/gpu-errors.ts";

type Log = (type: "log" | "warn" | "error", message: string, ...params: unknown[]) => void;

function setup(previousLog: Log | null = null) {
  const codes: GpuErrorCode[] = [];
  const shown: unknown[] = [];
  const renderer = { onError: (info: unknown) => void shown.push(info) };
  let current: Log | null = previousLog;
  watchGpuErrors(renderer, { get: () => current, set: (fn) => (current = fn) }, (code) => codes.push(code));
  return { codes, shown, renderer, log: (...args: Parameters<Log>) => current!(...args) };
}

test("uncaptured WebGPU errors map to fixed codes by GPUError type", () => {
  assert.equal(uncapturedCode({ type: "GPUValidationError", message: "x" }), "validation");
  assert.equal(uncapturedCode({ type: "GPUOutOfMemoryError" }), "out-of-memory");
  assert.equal(uncapturedCode({ type: "GPUInternalError" }), "internal");
  assert.equal(uncapturedCode({ type: "GPUError" }), "validation");
  assert.equal(uncapturedCode(undefined), "validation");
});

test("three's logged pipeline and shader failures are recognised", () => {
  assert.equal(loggedCode("THREE.WebGPURenderer: Render pipeline creation failed (floor): too many textures"), "pipeline");
  assert.equal(loggedCode("THREE.WebGPURenderer: Async render pipeline creation failed (floor): x"), "pipeline");
  assert.equal(loggedCode("THREE.WebGPURenderer: Compute pipeline creation failed (p): x"), "pipeline");
  assert.equal(loggedCode("THREE.WebGLProgram: Shader Error 0 - VALIDATE_STATUS false"), "shader");
  assert.equal(loggedCode("THREE.WebGPURenderer: Uncaptured WebGPU GPUValidationError: x"), undefined);
  assert.equal(loggedCode("THREE.Something else"), undefined);
  assert.equal(loggedCode(42), undefined);
});

test("each kind is reported once per session", () => {
  const codes: GpuErrorCode[] = [];
  const report = once((code) => codes.push(code));
  for (let i = 0; i < 100; i++) report("validation");
  report("pipeline");
  report("validation");
  assert.deepEqual(codes, ["validation", "pipeline"]);
});

test("the renderer's uncaptured-error callback is chained, not replaced", () => {
  const { codes, shown, renderer } = setup();
  const info = { api: "WebGPU", type: "GPUValidationError", message: "bad bind group" };
  for (let i = 0; i < 5; i++) renderer.onError(info);
  assert.deepEqual(codes, ["validation"]);
  assert.equal(shown.length, 5, "three's own handler still runs every time");
  assert.equal(shown[0], info);
});

test("the console hook reports pipeline errors and still forwards every line", () => {
  const forwarded: unknown[][] = [];
  const { codes, log } = setup((...args) => void forwarded.push(args));
  log("error", "THREE.WebGPURenderer: Render pipeline creation failed (floor): 20 > 16 sampled textures");
  log("error", "THREE.WebGPURenderer: Render pipeline creation failed (other): again");
  log("warn", "THREE.WebGLProgram: Shader Error 0 - warned, not failed");
  log("log", "THREE.hello", 1);
  assert.deepEqual(codes, ["pipeline"]);
  assert.equal(forwarded.length, 4);
  assert.deepEqual(forwarded[3], ["log", "THREE.hello", 1]);
});

test("the console hook falls back to the console when none was set", () => {
  const original = console.error;
  const lines: unknown[][] = [];
  console.error = (...args: unknown[]) => void lines.push(args);
  try {
    const { codes, log } = setup(null);
    log("error", "THREE.WebGLProgram: Shader Error 1282 - VALIDATE_STATUS false", "detail");
    assert.deepEqual(codes, ["shader"]);
    assert.deepEqual(lines, [["THREE.WebGLProgram: Shader Error 1282 - VALIDATE_STATUS false", "detail"]]);
  } finally {
    console.error = original;
  }
});

test("codes carry no driver text", () => {
  const { codes, renderer, log } = setup(() => {});
  renderer.onError({ type: "GPUOutOfMemoryError", message: "secret path /home/user/shader.wgsl" });
  log("error", "THREE.WebGPURenderer: Render pipeline creation failed (user label): message");
  assert.deepEqual(codes, ["out-of-memory", "pipeline"]);
});
