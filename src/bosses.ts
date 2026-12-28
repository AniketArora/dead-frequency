import * as THREE from "three";
import { MeshLambertNodeMaterial } from "three/webgpu";
import { attribute, luminance, normalView, positionViewDirection, sin, texture, time, uniform, vec4 } from "three/tsl";
import type { MapId } from "./data/maps";
import { edgeLight, struck } from "./effects";
import { outfit } from "./equipment";
import { Sculpt } from "./sculpt";

type BossLike = { kind: string; boss: boolean; miniboss: boolean };
export type BossLook = "warden" | "chief" | "marshal" | "pharaoh" | "sexton" | "broadcast"
  | "pallbearer" | "sentry" | "monument" | "deadair" | "siege" | "lang" | "bandit" | "ashfather" | "shroud";

/** The costume a boss wears, or null for a miniboss that is an oversized version of a common enemy. */
export function bossLook({ kind, boss, miniboss }: BossLike, map: MapId): BossLook | null {
  if (kind === "stageboss") return map === "yard" ? "warden" : map === "dune" ? "marshal" : "sexton";
  if (kind === "final") return map === "yard" ? "chief" : map === "dune" ? "pharaoh" : "broadcast";
  if (kind === "coffin") return "pallbearer";
  if (kind === "dgrave") return "sentry";
  if (kind === "undead") return "monument";
  if (kind === "steve") return "deadair";
  if (kind === "lang" || kind === "bandit") return kind;
  if (kind === "golem" || kind === "sandgolem") return "siege";
  if (kind === "calcium") return "ashfather";
  if (kind === "ghostham") return "shroud";
  return boss && !miniboss ? "siege" : null;
}

/** The looks a map is certain to need, so they can be built before the fight. */
export const expectedLooks = (map: MapId): BossLook[] => map === "yard" ? ["siege", "warden", "chief"]
  : map === "dune" ? ["siege", "marshal", "pharaoh"] : ["ashfather", "shroud", "broadcast", "pallbearer"];

const black = 0x12171a, iron = 0x2b343a, steel = 0x66747b, brass = 0xc9973f, gold = 0xe3b04a, bone = 0xd9cfb4,
  cloth = 0x3a3128, amber = 0xff8a24, red = 0xff3a1e, cyan = 0x6ff2ff, jade = 0x59ffe0,
  lapis = 0x1f4f63, pale = 0xd6fbff, hazard = 0xe0a020, soot = 0x1b1817, ember = 0xff6a1e, linen = 0xa7b8bf, moon = 0xb8ecff;

type Part = [bone: string, geometry: THREE.BufferGeometry];
type Look = { tint: number; rim: number; gear?: string; parts: () => Part[] };

/** Strips of torn cloth hanging from a line, longest in the middle. */
function rags(s: Sculpt, color: number, y: number, z: number, wide: number, long: number, strips = 5) {
  for (let i = 0; i < strips; i++) {
    const t = i / (strips - 1) - .5;
    const h = long * (1 - Math.abs(t) * .5) * (i % 2 ? .86 : 1);
    s.taper(color, t * wide, y - h, z - Math.cos(t * 3) * .05, [wide / strips * .8, .03], [wide / strips * 1.12, .05], h, { tilt: .1 });
  }
  return s;
}
const eyes = (s: Sculpt, color: number, y: number, z: number, gap = .05, r = .022) =>
  s.ball(color, -gap, y, z, r, [1.3, .8, .8], { glow: 3 }, 6).ball(color, gap, y, z, r, [1.3, .8, .8], { glow: 3 }, 6);

const LOOKS: Record<BossLook, Look> = {
  // Riot commander: a wall of a shield, a live baton and a slit visor.
  warden: {
    tint: 0x5d7288, rim: 0xff6a2a,
    parts: () => [
      ["Head", new Sculpt()
        .ball(iron, 0, .09, 0, .185, [1, 1.05, 1.08]).box(black, 0, .05, .13, .27, .2, .12)
        .box(amber, 0, .085, .196, .23, .034, .02, { glow: 3.4 })
        .taper(hazard, 0, .24, -.02, [.05, .34], [.03, .2], .1).box(steel, 0, -.06, .12, .2, .07, .12).build(0)],
      ["Chest", new Sculpt()
        .taper(iron, 0, -.24, .1, [.36, .16], [.46, .2], .4).box(hazard, 0, .06, .215, .4, .045, .02).box(black, 0, -.02, .215, .4, .045, .02)
        .box(red, .13, -.12, .21, .07, .05, .02, { glow: 2.6 }).box(iron, 0, -.03, -.2, .4, .44, .16)
        .tube(steel, -.13, .38, -.22, .012, .016, .62).ball(red, -.13, .7, -.22, .03, [1, 1, 1], { glow: 3 }, 6).build(0)],
      ["LeftUpperArm", new Sculpt().taper(iron, .05, -.16, 0, [.3, .3], [.2, .24], .28, { roll: -.18 }).box(hazard, .09, -.1, 0, .24, .04, .32, { roll: -.18 }).build(0)],
      ["RightUpperArm", new Sculpt().taper(iron, -.05, -.16, 0, [.3, .3], [.2, .24], .28, { roll: .18 }).box(hazard, -.09, -.1, 0, .24, .04, .32, { roll: .18 }).build(0)],
      // Braced against the chest, because on the arm it would swing edge-on with every step.
      ["Chest", new Sculpt()
        .box(iron, 0, 0, 0, .72, 1.24, .05).box(steel, 0, .63, 0, .76, .06, .08).box(steel, 0, -.63, 0, .76, .06, .08).box(steel, -.36, 0, 0, .05, 1.24, .08).box(steel, .36, 0, 0, .05, 1.24, .08)
        .box(0xa9d8e4, 0, .34, .02, .5, .2, .04, { glow: .7 }).box(hazard, 0, .06, .03, .66, .09, .02).box(black, 0, -.03, .03, .66, .09, .02).box(hazard, 0, -.12, .03, .66, .09, .02)
        .box(amber, -.26, .52, .04, .1, .06, .03, { glow: 3 }).box(amber, .26, .52, .04, .1, .06, .03, { glow: 3 }).build(0).rotateY(.42).translate(.34, -.2, .42)],
      ["RightHand", new Sculpt().bar(black, [0, -.05, 0], [0, -.05, .24], .06).bar(cyan, [0, -.05, .24], [0, -.05, .82], .05, 3)
        .ring(steel, 0, -.05, .26, .06, .018).ring(steel, 0, -.05, .56, .05, .014).build(0)],
    ],
  },
  // Head of the lab: hazard suit, twin tanks, sirens on both shoulders and a burner for a hand.
  chief: {
    tint: 0xd8772a, rim: 0xff4a1c, gear: "heavy",
    parts: () => [
      ["Head", new Sculpt().ball(0xb9651e, 0, .1, -.05, .19, [1.08, 1.1, 1]).ring(black, 0, .08, .1, .15, .03).build(0)],
      ["Chest", new Sculpt()
        .box(black, 0, .06, -.3, .5, .1, .12).bar(steel, [-.2, .1, -.3], [-.26, .62, -.34], .045).bar(steel, [.2, .1, -.3], [.26, .62, -.34], .045)
        .bar(steel, [-.26, .62, -.34], [.26, .62, -.34], .045).tube(black, 0, .66, -.34, .2, .2, .05, { tilt: 1.57 }, 3)
        .tube(hazard, 0, .66, -.31, .16, .16, .05, { tilt: 1.57, glow: 1.4 }, 3)
        .bar(black, [.18, -.1, -.2], [.42, -.2, .02], .05).build(0)],
      ["LeftUpperArm", new Sculpt().tube(black, .03, .1, 0, .09, .11, .08).tube(red, .03, .19, 0, .06, .075, .12, { glow: 3.4 }).tube(steel, .03, .27, 0, .05, .06, .03).build(0)],
      ["RightUpperArm", new Sculpt().tube(black, -.03, .1, 0, .09, .11, .08).tube(red, -.03, .19, 0, .06, .075, .12, { glow: 3.4 }).tube(steel, -.03, .27, 0, .05, .06, .03).build(0)],
      ["RightLowerArm", new Sculpt().tube(iron, 0, -.14, .03, .1, .12, .3).box(hazard, 0, -.08, .03, .24, .05, .24).tube(steel, 0, -.36, .05, .07, .1, .22)
        .tube(black, 0, -.5, .06, .1, .075, .1).tube(amber, 0, -.555, .06, .07, .07, .03, { glow: 4 }).build(0)],
    ],
  },
  // Desert officer: peaked cap, long coat, a torn standard on his back and a hot sabre.
  marshal: {
    tint: 0xb08a55, rim: 0xffa040,
    parts: () => [
      ["Head", new Sculpt()
        .tube(0x5b4630, 0, .17, -.01, .2, .15, .1).tube(0x6d5539, 0, .235, -.02, .23, .2, .05, { tilt: -.08 }).box(black, 0, .13, .15, .24, .025, .14, { tilt: .3 })
        .ball(gold, 0, .2, .175, .035, [1, 1, .5], { glow: 1.2 }, 6)
        .box(black, 0, .05, .13, .25, .08, .06).box(amber, -.06, .05, .165, .08, .05, .02, { glow: 2.8 }).box(amber, .06, .05, .165, .08, .05, .02, { glow: 2.8 })
        .ring(0x8d2f22, 0, -.09, .02, .13, .06, { tilt: 1.57 }).taper(0x8d2f22, .1, -.42, .13, [.06, .02], [.12, .05], .32).build(0)],
      ["Chest", rags(new Sculpt()
        .taper(0x4b3a29, 0, -.98, -.19, [.86, .07], [.5, .12], 1.14, { tilt: .1 })
        .bar(brass, [-.2, .1, .15], [.2, -.24, .17], .05).box(gold, -.12, .02, .17, .05, .08, .02, { glow: .8 })
        .bar(black, [.17, -.3, -.24], [.24, 1.02, -.3], .035).taper(0x9c2f20, -.05, .54, -.29, [.42, .02], [.5, .02], .42).box(gold, -.05, .74, -.275, .16, .16, .02, { roll: .78, glow: .7 }),
      0x9c2f20, .56, -.26, .44, .26, 4).build(0)],
      ["LeftUpperArm", new Sculpt().taper(0x4b3a29, .04, -.12, 0, [.24, .26], [.18, .22], .2).box(gold, .05, .07, 0, .2, .035, .2, { glow: .4 }).build(0)],
      ["RightUpperArm", new Sculpt().taper(0x4b3a29, -.04, -.12, 0, [.24, .26], [.18, .22], .2).box(gold, -.05, .07, 0, .2, .035, .2, { glow: .4 }).build(0)],
      ["Hips", new Sculpt().taper(0x4b3a29, -.17, -.5, .02, [.2, .34], [.16, .3], .5).taper(0x4b3a29, .17, -.5, .02, [.2, .34], [.16, .3], .5).build(0)],
      ["RightHand", new Sculpt().bar(black, [0, -.05, -.06], [0, -.05, .1], .05).box(gold, 0, -.05, .12, .2, .05, .04)
        .bar(steel, [0, -.05, .13], [0, .02, .62], .06).bar(steel, [0, .02, .62], [0, .16, .98], .045).bar(amber, [0, .015, .16], [0, .07, .62], .03, 3).bar(amber, [0, .07, .62], [0, .2, .98], .026, 3).build(0)],
    ],
  },
  // A king who answered the relay. The dish behind his head is his crown.
  pharaoh: {
    tint: 0xd9cca4, rim: 0x59ffe0,
    parts: () => {
      const crown = new Sculpt();
      for (let i = 0; i < 6; i++) crown.taper(i % 2 ? lapis : gold, 0, .26 - i * .066, -.03, [.33 + i * .032, .3], [.3 + i * .032, .28], .066);
      for (const x of [-.17, .17]) for (let i = 0; i < 5; i++) crown.box(i % 2 ? lapis : gold, x, -.12 - i * .06, .1, .1, .06, .08);
      crown.box(gold, 0, .04, .1, .22, .24, .12).box(black, 0, -.1, .15, .05, .12, .05).bar(gold, [0, .28, .1], [0, .4, .16], .03)
        .ball(jade, 0, .43, .17, .035, [1, 1, 1], { glow: 3 }, 6);
      const dish = new Sculpt()
        .lathe(0x8e7a4c, 0, 0, 0, [[.04, 0], [.3, .05], [.52, .15], [.68, .3], [.7, .3], [.54, .12], [.3, .01], [.04, -.03]], { tilt: 1.57 }, 20)
        .ring(jade, 0, 0, .31, .69, .018, { glow: 3 });
      return [
        ["Head", eyes(crown, jade, .07, .165, .055, .026).build(0)],
        ["Chest", dish.build(0).translate(0, .42, -.44)],
        ["Chest", new Sculpt()
          .lathe(gold, 0, .02, 0, [[.36, 0], [.27, .1], [.14, .17]]).lathe(lapis, 0, .015, 0, [[.4, -.03], [.34, .04]]).lathe(gold, 0, 0, 0, [[.44, -.06], [.39, 0]])
          .bar(steel, [0, 0, -.1], [0, .42, -.4], .06).bar(steel, [0, .42, -.4], [0, .42, -.12], .02).ball(jade, 0, .42, -.1, .045, [1, 1, 1], { glow: 3.4 }, 8).build(0)],
        ["Hips", new Sculpt().taper(gold, 0, -.5, .16, [.24, .03], [.16, .05], .5).taper(lapis, 0, -.44, .185, [.1, .02], [.08, .03], .42).box(gold, 0, .02, 0, .42, .09, .34).build(0)],
        ["RightHand", new Sculpt().bar(brass, [0, -.95, .03], [0, .72, .03], .045).ring(gold, 0, .92, .03, .16, .026, { roll: Math.PI * 1.17 }, Math.PI * 1.66)
          .ball(jade, 0, .9, .03, .07, [1, 1, 1], { glow: 3.4 }, 8).box(gold, 0, .7, .03, .12, .05, .12).build(0)],
      ];
    },
  },
  // Keeper of the cemetery: hood, antlers and a grave lantern.
  sexton: {
    tint: 0x3f4c57, rim: 0x86ffd0,
    parts: () => [
      ["Head", eyes(new Sculpt().lathe(0x232b30, 0, -.14, -.03, [[.24, 0], [.23, .18], [.17, .36], [.05, .5], [.01, .54]]).ball(0x05080a, 0, .06, .1, .125, [1, 1.2, .8])
        .bar(bone, [-.12, .26, -.02], [-.3, .48, .02], .035).bar(bone, [-.3, .48, .02], [-.28, .78, .06], .028).bar(bone, [-.3, .48, .02], [-.5, .6, .04], .024)
        .bar(bone, [.12, .26, -.02], [.3, .48, .02], .035).bar(bone, [.3, .48, .02], [.28, .78, .06], .028).bar(bone, [.3, .48, .02], [.5, .6, .04], .024), 0x9dffe0, .07, .19).build(0)],
      ["Chest", rags(new Sculpt().taper(0x232b30, 0, -.7, -.15, [.8, .08], [.5, .16], .86, { tilt: .08 }).lathe(0x2c363c, 0, .02, 0, [[.4, -.1], [.32, .06], [.17, .15]]), 0x1a2125, -.68, -.2, .84, .4).build(0)],
      ["LeftHand", new Sculpt().bar(iron, [0, 0, .02], [0, -.12, .02], .02).ring(iron, 0, -.14, .02, .06, .012).tube(iron, 0, -.22, .02, .03, .12, .07, {}, 6)
        .tube(0x86ffd0, 0, -.36, .02, .08, .08, .2, { glow: 3.4 }, 6).tube(iron, 0, -.48, .02, .12, .1, .05, {}, 6).build(0)],
      ["RightHand", new Sculpt().bar(0x4d3b2a, [0, -.8, .02], [0, .62, .02], .045).taper(steel, 0, .6, .02, [.2, .03], [.24, .02], .34).build(0)],
    ],
  },
  // The signal itself: a screen for a face, horns for shoulders, a mast for a spine.
  broadcast: {
    tint: 0x23292f, rim: 0xff2f3f,
    parts: () => {
      const mast = new Sculpt();
      for (const x of [-.09, .09]) mast.bar(steel, [x, -.3, -.26], [x * .3, 1.5, -.34], .03);
      for (let i = 0; i < 6; i++) mast.bar(i % 2 ? red : steel, [-.09 + i * .011, -.1 + i * .27, -.27 - i * .013], [.09 - i * .011, .1 + i * .27, -.28 - i * .013], .02, i % 2 ? .9 : 0);
      for (const [y, w] of [[.72, .52], [1.02, .38], [1.3, .24]]) mast.bar(steel, [-w, y, -.31], [w, y, -.31], .026).ball(red, -w, y, -.31, .026, [1, 1, 1], { glow: 3 }, 6).ball(red, w, y, -.31, .026, [1, 1, 1], { glow: 3 }, 6);
      const face = new Sculpt().box(black, 0, .12, -.02, .52, .44, .4).box(0x3b4048, 0, .12, .175, .48, .4, .03).box(pale, 0, .14, .195, .4, .3, .02, { glow: 2.4 });
      for (let i = 0; i < 6; i++) face.box(0x1c4650, 0, .015 + i * .05, .207, .4, .009, .01);
      face.box(0x08161a, -.09, .19, .21, .09, .05, .012, { roll: -.24 }).box(0x08161a, .09, .19, .21, .09, .05, .012, { roll: .24 });
      for (let i = 0; i < 7; i++) face.box(0x08161a, -.12 + i * .04, .07, .21, .022, .03 + (i * 37 % 5) * .012, .012);
      return [
        ["Head", face.bar(steel, [-.06, .34, -.04], [-.34, .8, -.08], .018).bar(steel, [.06, .34, -.04], [.3, .86, -.02], .018).ball(red, -.34, .8, -.08, .03, [1, 1, 1], { glow: 3 }, 6)
          .ball(red, .3, .86, -.02, .03, [1, 1, 1], { glow: 3 }, 6).build(0)],
        ["Chest", mast.box(black, 0, -.06, .16, .4, .34, .1).box(red, 0, .02, .215, .3, .08, .02, { glow: 3 }).tube(steel, -.1, -.13, .215, .055, .055, .03, { tilt: 1.57 }).tube(steel, .1, -.13, .215, .055, .055, .03, { tilt: 1.57 }).build(0)],
        ...([-1, 1] as const).map((side): Part => [side > 0 ? "LeftUpperArm" : "RightUpperArm", new Sculpt()
          .tube(iron, side * .1, .1, .04, .1, .1, .12, { tilt: 1.57 }).tube(steel, side * .12, .1, .2, .22, .07, .26, { tilt: 1.57 }, 12).tube(black, side * .12, .1, .325, .19, .19, .015, { tilt: 1.57 }, 12)
          .ball(red, side * .12, .1, .33, .06, [1, 1, .5], { glow: 2.6 }, 6).build(0)]),
        ["Hips", ((s) => {
          for (let i = 0; i < 9; i++) {
            const a = i / 9 * Math.PI * 2, x = Math.cos(a) * .19, z = Math.sin(a) * .15, drop = .7 + (i * 53 % 7) * .09;
            s.bar(black, [x, 0, z], [x * 1.5, -drop * .6, z * 1.5], .035).bar(black, [x * 1.5, -drop * .6, z * 1.5], [x * 1.2, -drop, z * 1.4], .028);
            if (i % 3 === 0) s.ball(red, x * 1.2, -drop, z * 1.4, .032, [1, 1, 1], { glow: 3 }, 6);
          }
          return s;
        })(new Sculpt()).build(0)],
      ];
    },
  },
  // Rises with his own coffin lid chained to his back.
  pallbearer: {
    tint: 0x4d4238, rim: 0x9bd0ff,
    parts: () => [
      ["Head", eyes(new Sculpt().ball(bone, 0, .09, .01, .165, [.95, 1.08, 1.05]).box(bone, 0, -.05, .08, .17, .09, .13).box(black, 0, -.035, .148, .13, .02, .01)
        .ball(black, -.06, .08, .14, .042, [1, 1, .6], {}, 6).ball(black, .06, .08, .14, .042, [1, 1, .6], {}, 6).tube(black, 0, .24, 0, .15, .16, .22).tube(black, 0, .14, 0, .27, .27, .025), 0x9bd0ff, .08, .165, .06, .024).build(0)],
      ["Chest", new Sculpt()
        .taper(0x4a2c1c, 0, -.98, -.27, [.42, .09], [.76, .09], .98).taper(0x4a2c1c, 0, 0, -.27, [.76, .09], [.46, .09], .52).box(brass, 0, .12, -.33, .07, .6, .03).box(brass, 0, .22, -.33, .32, .07, .03)
        .bar(steel, [-.26, .16, .14], [.26, -.2, .16], .04).bar(steel, [.26, .16, .14], [-.26, -.2, .16], .04).build(0)],
      ["RightLowerArm", new Sculpt().ring(steel, 0, -.1, 0, .08, .025, { tilt: 1.57 }).ring(steel, 0, -.2, .02, .07, .02, { tilt: 1.57 }).bar(steel, [0, -.24, .02], [.02, -.72, .06], .035).build(0)],
      ["LeftLowerArm", new Sculpt().ring(steel, 0, -.1, 0, .08, .025, { tilt: 1.57 }).ring(steel, 0, -.2, .02, .07, .02, { tilt: 1.57 }).bar(steel, [0, -.24, .02], [-.02, -.6, .06], .035).build(0)],
    ],
  },
  // He prayed to the relay until the chapel burned. The mast on his staff is his only scripture.
  ashfather: {
    tint: 0x3a3330, rim: 0xff5a1c,
    parts: () => [
      ["Head", eyes(new Sculpt().ball(bone, 0, .07, .01, .16, [.95, 1.08, 1.05]).box(bone, 0, -.06, .08, .16, .09, .12).box(black, 0, -.045, .145, .12, .02, .01)
        .ball(black, -.058, .07, .135, .042, [1, 1, .6], {}, 6).ball(black, .058, .07, .135, .042, [1, 1, .6], {}, 6)
        .taper(soot, 0, .15, .05, [.33, .1], [.06, .03], .46, { tilt: -.1 }).taper(soot, 0, .15, -.09, [.33, .1], [.06, .03], .4, { tilt: .14 }).box(brass, 0, .18, 0, .34, .05, .27)
        .box(ember, 0, .37, .1, .022, .24, .02, { tilt: -.12, glow: 3 }).box(ember, 0, .3, .11, .15, .022, .02, { tilt: -.12, glow: 3 }).box(ember, 0, .36, .104, .1, .022, .02, { tilt: -.12, glow: 3 }).box(ember, 0, .42, .098, .055, .022, .02, { tilt: -.12, glow: 3 }), ember, .07, .165, .058, .026).build(0)],
      ["Chest", rags(new Sculpt()
        .lathe(soot, 0, .02, 0, [[.47, -.2], [.37, .06], [.17, .17]]).taper(0x241f1d, 0, -.98, -.13, [.8, .1], [.48, .2], 1.12, { tilt: .06 })
        .taper(0x7a2416, -.13, -.62, .24, [.11, .02], [.1, .03], .74).taper(0x7a2416, .13, -.62, .24, [.11, .02], [.1, .03], .74)
        .box(brass, -.13, -.5, .256, .05, .07, .01, { glow: .8 }).box(brass, .13, -.5, .256, .05, .07, .01, { glow: .8 })
        .bar(ember, [-.03, .06, .27], [.04, -.09, .26], .022, 3).bar(ember, [.04, -.09, .26], [-.03, -.22, .25], .02, 3).bar(ember, [-.03, -.22, .25], [.02, -.36, .25], .016, 3), soot, -.92, -.16, .84, .3, 6).build(0)],
      // The cassock hides the stride and burns along its hem.
      ["Hips", new Sculpt().lathe(0x241f1d, 0, 0, 0, [[.5, -.8], [.38, -.4], [.24, .06]], {}, 14).ring(ember, 0, -.8, 0, .49, .014, { tilt: Math.PI / 2, glow: 2.4 }).build(0)],
      ["LeftHand", new Sculpt().bar(steel, [0, 0, .02], [-.06, -.36, .02], .014).bar(steel, [0, 0, .02], [.06, -.36, .02], .014)
        .tube(brass, 0, -.34, .02, .02, .1, .1, {}, 8).ball(ember, 0, -.44, .02, .1, [1, .7, 1], { glow: 3.8 }, 8).lathe(brass, 0, -.62, .02, [[.03, 0], [.12, .06], [.14, .16]], {}, 10).build(0)],
      ["RightHand", new Sculpt().bar(0x33261d, [0, -.86, .02], [0, 1.08, .02], .045).bar(steel, [-.3, .56, .02], [.3, .56, .02], .032).bar(steel, [-.21, .76, .02], [.21, .76, .02], .028).bar(steel, [-.12, .94, .02], [.12, .94, .02], .024)
        .ball(ember, 0, 1.12, .02, .05, [1, 1, 1], { glow: 3.6 }, 8).ball(ember, -.3, .56, .02, .032, [1, 1, 1], { glow: 3 }, 6).ball(ember, .3, .56, .02, .032, [1, 1, 1], { glow: 3 }, 6).build(0)],
    ],
  },
  // Never touches the ground, never puts the bundle down.
  shroud: {
    tint: 0x8c9ea6, rim: 0xa8e4ff,
    parts: () => {
      const veil = new Sculpt().lathe(linen, 0, -.2, -.03, [[.34, -.12], [.27, .12], [.21, .36], [.1, .5], [.01, .53]], {}, 14).ball(black, 0, .04, .13, .14, [.95, 1.25, .8])
        .box(moon, -.055, .07, .235, .035, .03, .02, { glow: 3.4 }).box(moon, .055, .07, .235, .035, .03, .02, { glow: 3.4 })
        .taper(moon, -.055, -.1, .232, [.006, .01], [.02, .01], .15, { glow: 2 }).taper(moon, .055, -.1, .232, [.006, .01], [.02, .01], .15, { glow: 2 })
        .ring(0x4a3b2a, 0, .2, -.03, .235, .02, { tilt: Math.PI / 2 });
      // A crown of candles, seen from any side.
      for (let i = 0; i < 7; i++) {
        const a = i / 7 * Math.PI * 2, x = Math.cos(a) * .235, z = Math.sin(a) * .235 - .03, h = .1 + (i % 3) * .03;
        veil.tube(bone, x, .21 + h / 2, z, .018, .022, h, {}, 6).ball(amber, x, .235 + h, z, .022, [.8, 1.7, .8], { glow: 4 }, 6);
      }
      const gown = rags(new Sculpt().lathe(linen, 0, 0, 0, [[.58, -1.06], [.45, -.7], [.36, -.3], [.27, .12]], {}, 16), 0x6f8088, -.92, .02, .8, .46, 7);
      for (let i = 0; i < 9; i++) {
        const x = Math.cos(i / 9 * Math.PI * 2 + .3), z = Math.sin(i / 9 * Math.PI * 2 + .3);
        gown.bar(0x7b8d95, [x * .3, 0, z * .3], [x * .45, -.68, z * .45], .035).bar(0x68797f, [x * .45, -.68, z * .45], [x * .585, -1.05, z * .585], .05);
      }
      const sleeve = (side: number) => rags(new Sculpt().lathe(linen, side * .01, -.34, .02, [[.2, -.04], [.13, .14], [.08, .32]], {}, 10), linen, -.36, .1, .24, .4, 3).build(0);
      return [
        ["Head", veil.build(0)],
        ["Chest", rags(new Sculpt().lathe(linen, 0, .02, 0, [[.4, -.24], [.33, .04], [.16, .17]], {}, 14)
          .ball(0xd8ccb2, 0, -.17, .33, .13, [1.55, .85, .9], { roll: .2 }).ring(0xb7a888, -.08, -.18, .33, .1, .018, { yaw: 1.4 }).ring(0xb7a888, .07, -.15, .33, .1, .018, { yaw: 1.4 })
          .ball(moon, .15, -.13, .39, .055, [1, 1, .7], { glow: 3.6 }, 8).bar(0xb7a888, [-.2, -.22, .3], [-.2, .12, .1], .04).bar(0xb7a888, [.2, -.12, .3], [.2, .12, .1], .04), 0x6f8088, -.04, -.27, .5, 1.1, 4).build(0)],
        ["Hips", gown.build(0)],
        ["LeftLowerArm", sleeve(1)],
        ["RightLowerArm", sleeve(-1)],
      ];
    },
  },
  // Dug in and never relieved. One good eye, one shovel.
  sentry: {
    tint: 0xa88655, rim: 0xff9a3c,
    parts: () => [
      ["Head", new Sculpt().ball(0xcdb58a, 0, .08, 0, .165, [1, 1.1, 1.05]).ring(0xa88f63, 0, .11, .01, .165, .026, { tilt: 1.4 }).ring(0xa88f63, 0, .02, .01, .16, .026, { tilt: 1.75 })
        .ball(black, .055, .085, .14, .05, [1, 1, .6], {}, 8).ball(red, .055, .085, .165, .032, [1, 1, .7], { glow: 3.6 }, 6).lathe(0x6f5a3b, 0, .15, 0, [[.29, 0], [.2, .05], [.17, .13], [.05, .17]]).build(0)],
      ["Chest", rags(new Sculpt().lathe(0x8a6b42, 0, -.12, 0, [[.46, -.14], [.4, .1], [.2, .27]]).bar(0x5b4229, [-.24, -.52, -.24], [.22, .78, -.26], .05).taper(steel, .26, .74, -.26, [.24, .04], [.3, .02], .34, { roll: -.34 }),
        0x7a5d38, -.22, .02, .8, .34, 6).build(0)],
      ["Hips", rags(new Sculpt(), 0x7a5d38, 0, -.14, .6, .5).build(0)],
    ],
  },
  // A statue that stepped down. Cracked stone, still wearing its laurels.
  monument: {
    tint: 0x8b948c, rim: 0xff3a2a,
    parts: () => [
      ["Head", eyes(new Sculpt().box(0x8b938c, 0, .08, 0, .29, .34, .3).taper(0x7b837c, 0, .24, 0, [.34, .34], [.2, .2], .1).box(0x6b736c, 0, .13, .155, .27, .05, .04).box(0x6b736c, 0, -.03, .16, .07, .1, .04), red, .08, .16, .07, .026).build(0)],
      ["Chest", new Sculpt().taper(0x868e87, 0, -.26, .02, [.44, .34], [.6, .4], .46).box(0x5c645d, .1, 0, .215, .03, .34, .02, { roll: .5 }).box(red, .1, 0, .213, .014, .3, .02, { roll: .5, glow: 2.4 })
        .ring(0x4f7a52, 0, .24, 0, .24, .04, { tilt: 1.5 }).build(0)],
      ["LeftUpperArm", new Sculpt().box(0x7f8780, .05, -.06, 0, .28, .3, .3, { roll: -.12 }).box(0x4f7a52, .07, .1, 0, .24, .03, .26, { roll: -.12 }).build(0)],
      ["RightUpperArm", new Sculpt().box(0x7f8780, -.05, -.06, 0, .28, .3, .3, { roll: .12 }).build(0)],
      ["RightHand", new Sculpt().bar(0x6b736c, [0, -.05, -.1], [0, -.05, .5], .07).box(0x868e87, 0, -.05, .62, .3, .3, .34).box(red, 0, -.05, .62, .31, .03, .35, { glow: 1.6 }).build(0)],
      ["LeftLowerArm", new Sculpt().box(0x7f8780, 0, -.12, .02, .2, .26, .2).build(0)],
    ],
  },
  // No face, no name on the net. Do not stand still.
  deadair: {
    tint: 0x090b0d, rim: 0xffffff,
    parts: () => [
      ["Head", new Sculpt().lathe(0x07090a, 0, -.2, -.02, [[.25, 0], [.23, .22], [.17, .42], [.06, .6], [.01, .66]]).ring(0xffffff, 0, .1, -.16, .36, .014, { glow: 4 }).box(0xffffff, 0, .06, .19, .17, .012, .02, { glow: 4 }).build(0)],
      ["Chest", rags(new Sculpt().taper(0x07090a, 0, -1, -.16, [.96, .1], [.5, .16], 1.16, { tilt: .08 }).lathe(0x0b0e10, 0, .02, 0, [[.42, -.1], [.33, .06], [.17, .15]]), 0x040506, -.96, -.24, 1, .34, 7).build(0)],
      ["RightHand", new Sculpt().bar(0x101416, [0, -.9, .03], [0, .8, .03], .035).bar(0xffffff, [0, .78, .03], [0, .66, .62], .03, 4).bar(0xffffff, [0, .66, .62], [0, .36, .84], .022, 4).build(0)],
    ],
  },
  siege: { tint: 0x6f7a55, rim: 0xff5a28, gear: "heavy", parts: () => [
    ["Head", new Sculpt().ball(iron, 0, .1, -.02, .18, [1.05, 1.05, 1.1]).box(hazard, 0, .25, -.02, .06, .04, .34).build(0)],
  ] },
  lang: { tint: 0x4d5a62, rim: 0xff4030, gear: "marksman", parts: () => [
    ["Chest", rags(new Sculpt(), 0x39444a, .1, -.2, .56, .8).build(0)],
    ["Head", new Sculpt().lathe(0x2b3438, 0, -.12, -.03, [[.21, 0], [.2, .2], [.13, .35], [.02, .42]]).ball(red, .063, .06, .19, .04, [1, 1, .6], { glow: 3.4 }, 6).build(0)],
  ] },
  bandit: { tint: 0x4a3d33, rim: 0xff4030, gear: "bandit", parts: () => [
    ["Head", new Sculpt().tube(0x2a221b, 0, .17, 0, .15, .17, .14).tube(0x2a221b, 0, .11, 0, .33, .33, .025).box(0x8d2f22, 0, .175, 0, .33, .035, .33).build(0)],
    ["Chest", rags(new Sculpt(), 0x3a2f26, .1, -.2, .6, .98).build(0)],
  ] },
};

const costume = (() => {
  const material = new MeshLambertNodeMaterial({ side: THREE.DoubleSide });
  const paint = attribute("color", "vec3"), light = attribute("glow", "float");
  // Read per object, so every boss shares this one material.
  const own = (key: "flash" | "rim") => uniform(new THREE.Vector3()).onObjectUpdate(({ object }, self) => {
    const color = object?.userData[key] as THREE.Color | undefined;
    self.value.set(color?.r ?? 0, color?.g ?? 0, color?.b ?? 0);
  });
  const edge = normalView.dot(positionViewDirection).abs().saturate().oneMinus().pow(3);
  material.colorNode = paint;
  material.emissiveNode = paint.mul(light).mul(sin(time.mul(4)).mul(.18).add(.62)).add(paint.mul(.16)).add(own("rim").mul(edge).mul(.34)).add(own("flash").mul(struck(edge)));
  return material;
})();

/** Keeps the folds and seams of the shared uniform but replaces its camouflage with one colour. */
function dyed(source: THREE.MeshStandardMaterial, tint: number, rim: THREE.Color) {
  const material = edgeLight(source, rim, .5);
  if (!source.map) return material;
  material.colorNode = vec4(uniform(new THREE.Color(tint)).mul(luminance(texture(source.map).rgb).mul(3.4).add(.1)), 1);
  return material;
}

/** One rig per boss on screen, dressed for the part and kept for the next time it is needed. */
export class BossRigs {
  private pools = new Map<BossLook, THREE.Object3D[]>();
  private taken = new Map<BossLook, number>();
  private marks: THREE.Mesh[] = [];
  private marked = 0;

  constructor(private parent: THREE.Group, private clone: () => THREE.Object3D) {}

  /** Builds one of each look ahead of time. */
  warm(looks: BossLook[]) {
    for (const look of looks) this.pool(look, 0);
  }

  private pool(look: BossLook, index: number): THREE.Object3D {
    let rigs = this.pools.get(look);
    if (!rigs) this.pools.set(look, rigs = []);
    if (rigs[index]) return rigs[index];
    const { tint, rim, gear, parts } = LOOKS[look];
    const rig = this.clone();
    const glow = new THREE.Color(rim);
    rig.traverse((node) => {
      if (node instanceof THREE.Mesh) node.material = dyed(node.material as THREE.MeshStandardMaterial, tint, glow);
    });
    if (gear === "heavy") outfit(rig, true);
    else if (gear) outfit(rig, false, gear);
    // His body, his gear and his costume all read one colour object, so a single write lights up every piece of him.
    const flash = rig.userData.flash = new THREE.Color();
    rig.traverse((node) => {
      if (!(node instanceof THREE.Mesh)) return;
      if (node.userData.colt) node.material = edgeLight(node.material, glow, .5);
      node.material.emissive = flash;
    });
    for (const [bone, geometry] of parts()) {
      const part = new THREE.Mesh(geometry, costume);
      part.userData = { colt: true, flash, rim: glow };
      rig.getObjectByName(bone)?.add(part);
    }
    rig.visible = false;
    rigs.push(rig);
    return rig;
  }

  begin() {
    this.taken.clear();
    this.marked = 0;
  }

  take(look: BossLook): THREE.Object3D {
    const index = this.taken.get(look) ?? 0;
    this.taken.set(look, index + 1);
    const rig = this.pool(look, index);
    if (!rig.parent) this.parent.add(rig);
    rig.visible = true;
    return rig;
  }

  /** A slow red ring on the floor, so a boss can be found inside its own horde. */
  mark(x: number, y: number, z: number, normal: THREE.Vector3, r: number, seconds: number) {
    let mark = this.marks[this.marked++];
    if (!mark) {
      mark = new THREE.Mesh(MARK, MARK_PAINT);
      mark.renderOrder = 1;
      this.marks.push(mark);
    }
    if (!mark.parent) this.parent.add(mark);
    mark.position.set(x, y, z);
    mark.quaternion.setFromUnitVectors(FACING, normal);
    mark.rotateZ(seconds * .6);
    mark.scale.setScalar(r * (1 + .03 * Math.sin(seconds * 5)));
  }

  end() {
    for (const [look, rigs] of this.pools) {
      for (let i = this.taken.get(look) ?? 0; i < rigs.length; i++) rigs[i].removeFromParent();
    }
    for (let i = this.marked; i < this.marks.length; i++) this.marks[i].removeFromParent();
  }
}

const FACING = new THREE.Vector3(0, 0, 1);
/** A ring broken into four arcs, each with a tooth pointing in. */
const MARK = (() => {
  const shape: THREE.Shape[] = [];
  for (let i = 0; i < 4; i++) {
    const a = i * Math.PI / 2 + .14, b = a + Math.PI / 2 - .28, mid = (a + b) / 2;
    const arc = new THREE.Shape();
    arc.absarc(0, 0, 1, a, b, false);
    arc.absarc(0, 0, .9, b, mid + .1, true);
    arc.lineTo(Math.cos(mid) * .74, Math.sin(mid) * .74);
    arc.absarc(0, 0, .9, mid - .1, a, true);
    shape.push(arc);
  }
  return new THREE.ShapeGeometry(shape, 8);
})();
const MARK_PAINT = new THREE.MeshBasicMaterial({ color: 0xff3a1e, transparent: true, opacity: .85, depthWrite: false, side: THREE.DoubleSide, toneMapped: false });
