import type { Block } from "./yard";

function lot(name: string, sector: string, x: number, z: number, width: number, depth: number, roof: number) {
  return { name, sector, x, z, width, depth, roof, kind: "prop" as const };
}

export const townLots = [
  lot("INTAKE", "01", -68, -13, 8, 13, 6.5),
  lot("SUPPLY", "02", -68, 13, 8, 12, 3.65),
  lot("SIGNALS", "03", -68, -34, 8, 14, 6.5),
  lot("MEDICAL", "04", -68, 35, 8, 12, 6.5),
  lot("MOTOR POOL", "05", -92, 30, 9, 12, 3.65),
  lot("COMMAND", "07", -92, -31, 9, 13, 9.35),
  lot("ARMORY", "08", -88, -54, 8, 15, 3.65),
  lot("OUTPOST", "09", -88, 54, 8, 13, 6.5),
  lot("PUMPS", "10", -49, -37, 13, 8, 3.65),
  lot("CONTROL", "11", -49, 37, 13, 8, 9.35),
];

export const townBlocks: Block[] = townLots;
export const checkpointHeight = (x: number) => x > 0 ? 8.4 : 5.2;
