import type { Block } from "./yard";

function lot(name: string, x: number, z: number, width: number, depth: number, floors: number, paint: number, trim: number) {
  return { name, x, z, width, depth, floors, paint, trim, kind: "prop" as const, roof: 3.65 + 2.85 * (floors - 1) };
}

export const townLots = [
  lot("MOTOR INN", -68, -13, 8, 13, 2, 0x9e8771, 0xe55437),
  lot("SUPPLY", -68, 13, 8, 12, 1, 0xb1a389, 0x408a89),
  lot("ARCADE", -68, -34, 8, 14, 2, 0x7a8784, 0xe2a348),
  lot("CLINIC", -68, 35, 8, 12, 2, 0xb7b9a2, 0xb73927),
  lot("DINER", -92, 30, 9, 12, 1, 0xc2b098, 0xdb542d),
  lot("CINEMA", -92, -31, 9, 13, 3, 0x8e6456, 0xd09845),
  lot("GARAGE", -88, -54, 8, 15, 1, 0x768588, 0xc57a27),
  lot("POST", -88, 54, 8, 13, 2, 0xa26548, 0x48677b),
  lot("LAUNDRY", -49, -37, 13, 8, 1, 0x879a96, 0x317076),
  lot("HOTEL", -49, 37, 13, 8, 3, 0x955b43, 0xd69c42),
];

export const townBlocks: Block[] = townLots;
