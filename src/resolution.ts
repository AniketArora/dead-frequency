export function pixelRatio(width: number, height: number, dpr: number, resolution: "adaptive" | "full" | "reduced", scale: number, economy: boolean, temporal: boolean) {
  if (!economy && resolution === "full") return dpr;
  const budget = economy ? 620000 : 1550000;
  const density = Math.min(economy ? 1 : 1.5, dpr, Math.sqrt(budget / (width * height)));
  // Temporal reconstruction scales its scene pass separately from the output buffer.
  if (temporal && !economy) return density;
  return density * (economy ? Math.max(.72, scale) : resolution === "reduced" ? .75 : scale);
}

export class AdaptiveResolution {
  scale = 1;
  private frames = 0;
  private slow = 0;
  private quick = 0;

  sample(ms: number, economy: boolean, gpuMs = 0) {
    if (gpuMs > 0) ms = Math.max(ms, gpuMs * 1.25);
    if (ms > (economy ? 42 : 22)) this.slow++;
    if (ms < (economy ? 35 : 18)) this.quick++;
    if (++this.frames % 8) return false;

    const previous = this.scale;
    // Alternating 16 and 33 ms frames miss the target even without a long slow streak.
    if (this.slow >= 4) {
      this.scale = Math.max(.62, this.scale - .15);
      this.frames = this.quick = 0;
    } else if (this.frames >= 152) {
      if (this.quick >= 144) this.scale = Math.min(1, this.scale + .1);
      this.frames = this.quick = 0;
    }
    this.slow = 0;
    return this.scale !== previous;
  }
}
