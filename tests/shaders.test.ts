import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { test } from "node:test";

/** Words WGSL keeps for itself. Three writes an attribute's name into the shader as it stands. */
const RESERVED = new Set(`alias break case const const_assert continue continuing default diagnostic discard else enable false fn for if let loop
  override requires return struct switch true var while NULL Self abstract active alignas alignof as asm asm_fragment async attribute auto await
  become cast catch class co_await co_return co_yield coherent column_major common compile compile_fragment concept const_cast consteval constexpr
  constinit crate debugger decltype delete demote demote_to_helper do dynamic_cast enum explicit export extends extern external fallthrough filter
  final finally friend from fxgroup get goto groupshared highp impl implements import inline instanceof interface layout lowp macro macro_rules
  match mediump meta mod module move mut mutable namespace new nil noexcept noinline nointerpolation non_coherent noncoherent noperspective null
  nullptr of operator package packoffset partition pass patch pixelfragment precise precision premerge priv protected pub public readonly ref
  regardless register reinterpret_cast require resource restrict self set shared sizeof smooth snorm static static_assert static_cast std
  subroutine super target template this thread_local throw trait try type typedef typeid typename typeof union unless unorm unsafe unsized use
  using varying virtual volatile wgsl where with writeonly yield`.split(/\s+/));

// The WebGL fallback accepts these names and draws them, so only a browser with WebGPU loses the effect.
test("no shader attribute takes a name that WebGPU refuses", () => {
  const names = readdirSync("src").filter((file) => file.endsWith(".ts")).flatMap((file) =>
    [...readFileSync(`src/${file}`, "utf8").matchAll(/\battribute\("(\w+)"/g)].map(([, name]) => ({ file, name })));
  assert.ok(names.length > 10);
  for (const { file, name } of names) assert.ok(!RESERVED.has(name), `${file} names an attribute "${name}"`);
});
