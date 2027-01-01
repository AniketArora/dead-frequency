import { readStored, writeStored } from "./storage";

export const graphicsControls = {
  resolution: { label: "Render resolution", values: { adaptive: "Adaptive", full: "Full", reduced: "75%" } },
  aa: { label: "Antialiasing", values: { off: "Off", adaptive: "Adaptive", native: "Native", smaa: "SMAA", temporal: "Temporal + sharpen", fsr: "FSR 1 + FXAA", fxaa: "FXAA", cinematic: "FXAA + AO + bloom" } },
  shadows: { label: "Actor shadows", values: { contact: "Contact", directional: "Directional", cascaded: "Cascaded" } },
  visibility: { label: "Scenery culling", values: { cpu: "Standard", gpu: "WebGPU Hi-Z" } },
  fog: { label: "Local fog", values: { off: "Off", on: "On" } },
  reflections: { label: "Reflections", values: { off: "Off", probe: "Probe", planar: "Live puddle", ssr: "Screen-space" } },
  bloom: { label: "Bloom", values: { off: "Off", subtle: "Subtle" } },
} as const;
export type GraphicsControl = keyof typeof graphicsControls;
type Graphics = { [K in GraphicsControl]: keyof typeof graphicsControls[K]["values"] };
export const graphicsKeys = Object.keys(graphicsControls) as GraphicsControl[];
export const presets = {
  auto: { visibility: "cpu", resolution: "adaptive", aa: "off", shadows: "contact", fog: "off", reflections: "off", bloom: "off" },
  performance: { visibility: "cpu", resolution: "reduced", aa: "adaptive", shadows: "contact", fog: "off", reflections: "off", bloom: "off" },
  balanced: { visibility: "cpu", resolution: "adaptive", aa: "adaptive", shadows: "directional", fog: "on", reflections: "probe", bloom: "subtle" },
  ultra: { visibility: "gpu", resolution: "adaptive", aa: "cinematic", shadows: "cascaded", fog: "on", reflections: "ssr", bloom: "subtle" },
  high: { visibility: "cpu", resolution: "full", aa: "smaa", shadows: "directional", fog: "on", reflections: "ssr", bloom: "subtle" },
} satisfies Record<string, Graphics>;
export type GraphicsPreset = keyof typeof presets;
export const graphics: Graphics = { ...presets.auto };

function readControl<K extends GraphicsControl>(key: K, value: string | null) {
  if (value !== null && Object.hasOwn(graphicsControls[key].values, value)) graphics[key] = value as Graphics[K];
}
for (const key of graphicsKeys) readControl(key, readStored("df-graphics-" + key));

export function setGraphicsControl(key: GraphicsControl, value: string) {
  readControl(key, value);
  writeStored("df-graphics-" + key, graphics[key]);
}

export function setGraphicsPreset(preset: string) {
  if (!Object.hasOwn(presets, preset)) return;
  for (const key of graphicsKeys) setGraphicsControl(key, presets[preset as GraphicsPreset][key]);
}

export function graphicsPreset() {
  return (Object.keys(presets) as GraphicsPreset[]).find(preset => graphicsKeys.every(key => graphics[key] === presets[preset][key])) ?? "custom";
}
