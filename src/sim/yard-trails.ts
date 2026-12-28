import { mulberry32 } from "../math";
import type { Trail } from "./trails";

// Each spur joins the raised road to the outer loop through a gap between checkpoints.
export function yardTrails(seed: number) {
  const random = mulberry32(seed);
  const routes: Trail[] = [];
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    const bend = () => (random() - .5) * 13;
    const spur: [number, number][] = [
      [0, 48], [16, 49], [31, 45 + bend()], [39, 57], [35 + bend(), 73],
      [46 + bend(), 85], [50 + bend(), 101],
    ];
    const pass: [number, number][] = [
      [66, 0], [70, 18], [80 + bend(), 33], [77 + bend(), 49],
      [69, 61], [67, 79], [78, 81], [88, 88],
    ];
    for (const points of sx > 0 ? [spur, pass] : [spur]) {
      routes.push({ half: 1.65, points: points.map(([x, z]) => [x * sx, z * sz]) });
    }
  }
  return routes;
}
