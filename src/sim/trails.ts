/** Worn routes across the open maps, as centrelines through the real gaps in cover. */
export type Trail = { half: number; points: [number, number][] };

// Supply tracks leave the Dust Relay pad in four directions, and a patrol loop joins them.
const dune: Trail[] = [
  { half: 2.4, points: [[0, 0], [3.5, 8], [9, 16], [9, 34], [5.8, 54], [2, 76], [3.7, 98], [2, 139]] },
  { half: 2.4, points: [[0, 0], [.6, -14], [-1, -32], [-6, -52], [-5, -74], [-1, -96], [0, -139]] },
  { half: 2.4, points: [[0, 0], [8, 3], [16, 5], [34, 4], [54, 5], [72, 3], [96, 4], [139, 0]] },
  { half: 2.4, points: [[0, 0], [-8, 3], [-16, 5], [-21, 4.4], [-30, -1], [-44, -4], [-66, -3], [-92, 0], [-139, 0]] },
  { half: 1.9, points: [[72, 3], [74, 30], [75, 52], [69, 61], [54, 57], [46, 62], [22, 66], [3, 70], [-18, 64], [-40, 66], [-54, 58],
    [-63, 58], [-65, 48], [-61, 30], [-60, 16], [-66, -3]] },
  { half: 1.9, points: [[-66, -3], [-67, -28], [-72, -44], [-71, -57], [-62, -59], [-54, -58], [-44, -62], [-28, -64], [-5.5, -64],
    [16, -63], [40, -62], [54, -55.5], [62, -55], [65, -46], [68, -32], [70, -20], [72, 3]] },
];

// Gravel avenues run through every cemetery gate. Two footpaths circle between the fences.
const fog: Trail[] = [
  { half: 2.5, points: [[0, 0], [.6, 18], [0, 36], [-1.4, 58], [.8, 80], [-1, 104], [0, 139]] },
  { half: 2.5, points: [[0, 0], [-.7, -18], [0, -36], [1.5, -58], [-.6, -80], [1, -104], [0, -139]] },
  { half: 2.5, points: [[0, 0], [18, .8], [36, 0], [58, -1.2], [77, 0], [104, 1], [139, 0]] },
  { half: 2.5, points: [[0, 0], [-18, -.6], [-36, 0], [-56, .8], [-82, -1], [-104, 0], [-139, 0]] },
  { half: 1.6, points: [[-1, 51], [24, 47], [41, 41], [47, 24], [55, 0], [55, -12], [48, -26], [41, -41], [24, -47], [1, -51],
    [-24, -47], [-40.5, -40.5], [-48, -24], [-54, 0], [-53, 10], [-47, 24], [-41, 41], [-24, 47], [-1, 51]] },
  { half: 1.6, points: [[.8, 79], [38, 79], [74, 74], [79, 38], [75, 18], [77, 0], [81, -14], [79, -38], [74, -74], [38, -79],
    [-.6, -80], [-38, -79], [-74, -74], [-79, -38], [-83.5, -18], [-82, 0], [-80, 16], [-79, 38], [-74, 74], [-38, 79], [.8, 79]] },
  { half: 1.4, points: [[0, 0], [5, -3.4], [7.4, -5.6]] },
];

export const trails: Record<string, Trail[]> = { dune, fog };

/** Whether a point lies on a trail, widened by `margin`. */
export function onTrail(map: string, x: number, z: number, margin = 0): boolean {
  for (const { half, points } of trails[map] ?? []) for (let i = 1; i < points.length; i++) {
    const [ax, az] = points[i - 1], dx = points[i][0] - ax, dz = points[i][1] - az;
    const t = Math.min(1, Math.max(0, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz)));
    if ((x - ax - dx * t) ** 2 + (z - az - dz * t) ** 2 < Math.max(0, half + margin) ** 2) return true;
  }
  return false;
}
