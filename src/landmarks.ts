import { machine, fieldTin } from "./expedition-art";
import * as THREE from "three";
import { MeshBasicNodeMaterial } from "three/webgpu";
import { atan, attribute, mix, mx_noise_float, sin, smoothstep, time, uv, varying, vec3 } from "three/tsl";
import { RARITY_TINT, signalColor } from "./palette";
import { cold, lit, Sculpt } from "./sculpt";
import type { Interact } from "./sim/types";

// Fronts face -Z, towards the camera's starting side.
const stone = 0x707a78, slate = 0x3d4649, iron = 0x2b3338, steel = 0x9aa8a8, brass = 0xc58d35, gold = 0xe9b23a;
const wood = 0x6d4a2c, bone = 0xd9cbae, ember = 0xff7a2a, blood = 0xb3170f, night = 0x14191c;

function idol(golden: boolean) {
  const face = golden ? 0xd39a2c : 0x7f8a86, deep = golden ? 0x80540f : 0x4a5452, eye = golden ? 0xfff3b0 : 0xa98bff;
  const s = new Sculpt()
    .taper(deep, 0, 0, 0, [2, 1.8], [1.65, 1.5], .34)
    .taper(face, 0, .34, 0, [1.12, 1.08], [1.32, 1.2], .52)
    .taper(face, 0, .86, 0, [1.32, 1.2], [1.14, 1.08], 1.28)
    .taper(face, 0, 2.14, .06, [1.16, 1], [.86, .74], .4)
    .box(face, 0, 1.9, -.6, 1.2, .2, .3)
    .taper(face, 0, 1.1, -.68, [.46, .36], [.24, .26], .72)
    .box(deep, 0, .93, -.6, .66, .13, .16)
    .box(face, 0, .8, -.62, .5, .1, .14);
  for (const x of [-1, 1]) {
    s.box(deep, x * .33, 1.62, -.575, .38, .3, .08).box(eye, x * .33, 1.6, -.62, .24, .12, .05, { glow: 2.4 })
      .taper(face, x * .7, 1.02, .04, [.16, .32], [.2, .42], .9)
      .box(golden ? gold : 0x4f6d48, x * .34, 2.5, .1, .5, .09, .62, { roll: x * -.22, glow: golden ? .3 : 0 });
  }
  return s;
}

function generator(online:boolean) {
  const s = machine("fuse");
  const lamp = online ? 0x64ffbe : 0x54bdff;
  for (const sign of [-1,1]) {
    const x = sign*1.35;
    s.box(iron,x,.18,0,1.15,.36,1.5)
      .tube(steel,x,1.04,0,.46,.46,1.4)
      .tube(iron,x,1.82,0,.51,.51,.18)
      .tube(iron,x,2.25,0,.17,.17,.82)
      .tube(night,x,2.66,0,.22,.22,.1);
    for (let i=0;i<5;i++) s.tube(i===4 ? lamp : iron,x,.56+.22*i,0,.49,.49,.1,{glow:i===4 ? 1.8 : 0});
  }
  return s.box(lamp,0,2.32,0,1.36,.1,1.05,{glow:1.9});
}

function quarantineGate(power:boolean) {
  const tint = power ? 0x54bdff : 0xff6524;
  const s = new Sculpt();
  for (const sign of [-1,1]) {
    const x = sign*3.65;
    s.box(iron,x,1.52,0,.52,3.04,.66)
      .box(steel,x,.32,0,.85,.64,.94)
      .box(tint,x,2.77,0,.56,.2,.7,{glow:2})
      .box(night,x,3.05,0,.72,.24,.8);
  }
  for (const y of [.48,1.24,2.05]) {
    s.box(iron,0,y,0,7.2,.22,.21).box(tint,0,y,0,7.2,.048,.24,{glow:1.75});
  }
  s.box(night,0,1.28,0,1.35,.86,.38);
  for (const side of [-1,1]) {
    s.box(tint,0,1.22,side*.205,.4,.32,.045,{glow:2});
    for (const x of [-.12,.12]) s.box(tint,x,1.45,side*.205,.065,.19,.05,{glow:2});
    s.box(tint,0,1.55,side*.205,.3,.06,.05,{glow:2});
  }
  return s;
}

function mysteryBox() {
  const yellow=0xffbc38;
  const s=new Sculpt()
    .box(night,0,.12,0,2.38,.22,1.28)
    .box(0x564633,0,.55,0,2.22,.78,1.15)
    .box(brass,0,.94,0,2.28,.08,1.22)
    .box(night,0,.982,0,2.11,.04,1.06)
    .box(yellow,0,1.009,0,1.96,.025,.94,{glow:3.2})
    .box(iron,0,1.48,.65,2.3,1.14,.2,{tilt:.19})
    .box(0x654732,0,1.48,.54,2.12,1,.05,{tilt:.19});
  for(const side of [-1,1]) {
    const x=side*1.04;
    s.box(iron,x,.55,0,.18,.97,1.26)
      .box(steel,x,.8,-.66,.14,.29,.06)
      .bar(brass,[x,.86,-.37],[x,1.62,.58],.049)
      .box(yellow,x,1.47,.5,.035,.97,.045,{tilt:.19,glow:2.1});
    for(const y of [.23,.83]) s.box(iron,0,y,side*.6,2.24,.09,.07);
    for(const u of [-.74,-.54,.54,.74]) {
      s.box(iron,u,.54,side*.59,.072,.67,.085);
      for(const y of [.23,.83]) s.ball(brass,u,y,side*.65,.044);
    }
    const glyph=[[.19,1.65],[.14,1.76],[-.12,1.76],[-.2,1.65],[-.19,1.54],[0,1.42],[0,1.33]];
    for(let i=1;i<glyph.length;i++) {
      const pt=([u,y]:number[]):[number,number,number]=>[side*u,y,.65+(y-1.48)*.19-side*.16];
      s.bar(yellow,pt(glyph[i-1]),pt(glyph[i]),.087,4.2);
    }
    s.ball(yellow,0,1.19,.59-side*.16,.064,[1,1,.7],{glow:4.2});
  }
  return s;
}

const serumColors=[0xff3725,0xff9834,0x6aacf9,0xc979ff,0x78edba,0xf6d253];
function injector(id:number) {
  const serum=serumColors[id] ?? 0x74ffe6;
  const s=new Sculpt()
    .box(night,0,.13,0,1.34,.26,.95)
    .box(0x6a2721,0,1.16,0,1.22,1.96,.86)
    .box(iron,0,1.13,-.43,1.08,1.61,.12)
    .box(night,-.12,1.32,-.5,.7,.98,.08)
    .box(steel,0,2.11,0,1.26,.17,.91)
    .box(serum,0,1.92,-.51,1.05,.072,.04,{glow:2.6})
    .tube(night,0,2.46,0,.39,.39,.22,{tilt:Math.PI/2})
    .ring(serum,0,2.46,-.13,.345,.034,{glow:3});
  for(const side of [-1,1]) {
    s.box(steel,side*.56,1.19,-.45,.045,1.8,.055)
      .box(serum,0,2.46,side*.126,.41,.091,.032,{glow:3})
      .box(serum,0,2.46,side*.127,.091,.41,.032,{glow:3});
  }
  for(const x of [-.33,-.12,.09]) {
    s.tube(steel,x,1.32,-.55,.085,.085,.78)
      .tube(serum,x,1.31,-.55,.089,.089,.53,{glow:1.75});
  }
  for(let i=0;i<5;i++) s.box(i===2?serum:steel,.37,1.62-i*.134,-.51,.12,.064,.065,{glow:i===2?2:0});
  for(let i=0;i<4;i++) s.box(night,0,.4+.081*i,-.503,.88,.041,.046);
  return s;
}

function amplifier() {
  const s=new Sculpt(), arc=0xd789ff;
  s.taper(iron,0,0,0,[2.52,1.33],[2.12,1.07],.42)
    .box(0x384849,0,.75,0,2.19,.68,1.01)
    .box(night,0,1.07,0,2.5,.18,1.24)
    .box(steel,0,1.18,0,2.29,.09,1.16)
    .box(night,0,.75,-.53,1.24,.42,.09)
    .box(arc,0,.89,-.59,1.09,.043,.04,{glow:2.7});
  for(const d of [-1,1]) {
    const x=d*.91;
    s.tube(iron,x,1.79,0,.16,.23,1.17)
      .ball(steel,x,2.31,0,.21)
      .bar(brass,[x,2.3,0],[d*.55,2.3,0],.095)
      .ball(arc,d*.54,2.3,0,.085,[1,1,1],{glow:4});
    for(let i=0;i<7;i++) s.tube(i%2?brass:iron,x,1.39+i*.112,0,.28,.28,.076);
    for(const y of [.58,.78,.98]) s.box(steel,x,y,-.55,.29,.064,.11);
    for(let i=0;i<3;i++) s.box(i===1?arc:steel,d*(.1+i*.17),.69,-.61,.086,.12,.07,{glow:i===1?2:0});
    s.ring(arc,0,1.42+d*.105,0,.4,.022,{tilt:Math.PI/2,glow:2});
  }
  return s;
}

function stall(rarity: string) {
  const s = new Sculpt()
    .box(wood, 0, .5, -.32, 2.1, .92, .66).box(0x8d6539, 0, .99, -.34, 2.3, .09, .9)
    .box(iron, 0, .2, -.66, 2.14, .1, .05).box(iron, 0, .78, -.66, 2.14, .08, .05)
    .box(0x7d2b21, 0, 2.3, .02, 2.5, .07, 1.7, { tilt: -.17 })
    .taper(0x20272b, 0, .05, .36, [.78, .6], [.5, .42], 1.22)
    .ball(0x20272b, 0, 1.52, .34, .3, [1, 1.12, 1]).box(night, 0, 1.49, .08, .3, .24, .08)
    .box(0x8dffd9, -.075, 1.52, .035, .06, .04, .02, { glow: 3 }).box(0x8dffd9, .075, 1.52, .035, .06, .04, .02, { glow: 3 })
    .add(new THREE.OctahedronGeometry(.17), RARITY_TINT[rarity], [.02, 1.25, -.42], { glow: 1.7 })
    .tube(brass, .02, 1.06, -.42, .13, .17, .06)
    .tube(steel, .62, 1.12, -.36, .09, .09, .2).tube(brass, .84, 1.1, -.3, .07, .07, .16)
    .box(0x51603f, -.66, 1.15, -.34, .46, .24, .34, { yaw: .2 }).box(0xffb54a, -.66, 1.15, -.52, .12, .08, .02, { yaw: .2, glow: 1.4 });
  for (const x of [-1, 1]) {
    s.tube(iron, x * 1.12, 1.24, .72, .045, .055, 2.4).tube(iron, x * 1.12, 1.08, -.66, .045, .055, 2.12)
      .box(0xd8b47c, x * .62, 2.35, .02, .42, .05, 1.71, { tilt: -.17 }).box(wood, x * .98, .5, -.68, .14, .94, .06);
  }
  return s.box(iron, .92, 1.96, -.7, .22, .05, .22).box(0xffb54a, .92, 1.8, -.7, .17, .24, .17, { glow: 1.9 });
}

function oven(rarity: string) {
  return new Sculpt()
    .box(0x39443f, 0, .36, .02, 1.3, .7, .86).box(0xc7702b, 0, .36, -.42, 1.24, .1, .03)
    .box(iron, -.5, .36, -.43, .12, .62, .04).box(iron, .5, .36, -.43, .12, .62, .04)
    .box(0xc9cfc6, 0, 1.03, 0, 1.2, .64, .74).box(0xe3e6dc, 0, 1.37, 0, 1.24, .05, .78)
    .box(night, -.14, 1.03, -.38, .82, .52, .03).box(RARITY_TINT[rarity], -.14, 1.03, -.4, .68, .38, .03, { glow: 1.25 })
    .box(night, .43, 1.03, -.38, .25, .52, .03).box(0x6dffd6, .43, 1.2, -.4, .17, .08, .02, { glow: 2.2 })
    .box(0xffb54a, .37, 1.03, -.4, .06, .06, .02, { glow: 1.2 }).box(0xffb54a, .49, 1.03, -.4, .06, .06, .02, { glow: 1.2 })
    .box(steel, .26, 1.03, -.44, .04, .42, .05)
    .bar(iron, [.56, .9, .36], [.92, .06, .5], .06).bar(iron, [.92, .06, .5], [1.2, .05, -.1], .06);
}

function boombox() {
  const s = new Sculpt()
    .box(0x2a353f, 0, .68, 0, 1.84, .92, .52).box(ember, 0, 1.13, -.02, 1.86, .07, .56).box(ember, 0, .23, -.02, 1.86, .07, .56)
    .box(0x9fb0ae, 0, .86, -.28, .5, .3, .05).box(0x66ffdb, 0, .86, -.31, .36, .14, .02, { glow: 1.7 })
    .ring(steel, 0, 1.16, 0, .52, .04, {}, Math.PI).bar(steel, [.72, 1.1, .16], [1.15, 2.05, .26], .03);
  for (const x of [-1, 1]) {
    s.tube(night, x * .58, .66, -.27, .37, .37, .07, { tilt: Math.PI / 2 }, 16).tube(0x59666b, x * .58, .66, -.31, .28, .2, .05, { tilt: Math.PI / 2 }, 14)
      .ball(ember, x * .58, .66, -.33, .1, [1, 1, .6], { glow: 1.5 }).box(iron, x * .6, .1, 0, .24, .2, .6);
  }
  for (let i = 0; i < 5; i++) s.box(i > 3 ? ember : 0x66ffdb, -.17 + i * .085, .5 + (i % 3) * .03, -.29, .055, .14 + (i % 3) * .06, .02, { glow: 1.5 });
  return s;
}

function lodestone() {
  const s = new Sculpt()
    .taper(slate, 0, 0, 0, [1.6, 1.6], [1.25, 1.25], .4).tube(brass, 0, .5, 0, .42, .5, .22, {}, 14)
    .ring(0xc93020, 0, 1.32, 0, .56, .2, { roll: Math.PI }, Math.PI);
  for (const x of [-1, 1]) {
    s.tube(0xc93020, x * .56, 1.55, 0, .2, .2, .48).tube(0xe4ebe8, x * .56, 1.95, 0, .2, .2, .34)
      .bar(0x86f4ff, [x * .36, 2.02, 0], [x * .15, 2.24, .05], .045, 3).bar(0x86f4ff, [x * .15, 2.24, .05], [0, 2.05, -.04], .045, 3);
  }
  for (let i = 0; i < 7; i++) s.box(steel, Math.cos(i * 2.4) * .72, .44, Math.sin(i * 2.4) * .72, .1, .07, .2, { yaw: i * 1.7 });
  return s;
}

function warTotem() {
  const s = new Sculpt()
    .taper(slate, 0, 0, 0, [1.7, 1.5], [1.2, 1.1], .36).taper(0x4a3c3a, 0, .36, .1, [.7, .6], [.52, .46], 1.6)
    .tube(iron, 0, 2.08, .1, .46, .26, .26).ball(bone, 0, 1.45, -.24, .27, [1, 1.08, .9]).box(bone, 0, 1.22, -.32, .27, .14, .2);
  for (const x of [-1, 1]) {
    s.box(0xcfd8d6, x * .1, 1.12, -.16, .13, 2.1, .05, { roll: x * .62 }).box(brass, x * -.42, .5, -.17, .42, .09, .1, { roll: x * .62 })
      .box(0xff3a1c, x * .1, 1.48, -.47, .09, .08, .04, { glow: 3 }).tube(iron, x * .4, 2.28, .1, 0, .07, .36, { roll: x * -.4 }, 6);
  }
  return s.taper(ember, 0, 2.14, .1, [.5, .5], [.06, .06], .72, { glow: 1.9 }).taper(0xffd257, .04, 2.14, .06, [.3, .3], [.04, .04], .46, { glow: 2.2, yaw: .6 });
}

function hornedSkull() {
  const s = new Sculpt()
    .taper(0x35262b, 0, 0, 0, [1.9, 1.5], [1.4, 1.1], .3).taper(0x4a3036, 0, .3, 0, [1.24, .96], [1.44, 1.12], .5)
    .ball(bone, 0, 1.24, 0, .46, [1, .92, 1.06]).taper(bone, 0, .82, -.3, [.36, .32], [.5, .46], .3)
    .box(night, 0, 1.08, -.48, .12, .14, .06).box(blood, 0, .6, -.52, .5, .34, .04, { glow: .5 });
  for (const x of [-1, 1]) {
    s.ball(night, x * .19, 1.26, -.38, .13).ball(0xff2a14, x * .19, 1.26, -.45, .07, [1, 1, .6], { glow: 3.2 })
      .bar(0x55433a, [x * .34, 1.42, 0], [x * .82, 1.62, .02], .2).bar(0x6b5648, [x * .8, 1.6, .02], [x * .98, 2.02, -.08], .14)
      .bar(bone, [x * .97, 2, -.08], [x * .84, 2.36, -.24], .08)
      .tube(0xe9dfc4, x * .58, .95, -.36, .06, .07, .3).taper(0xffc45a, x * .58, 1.1, -.36, [.09, .09], [.02, .02], .18, { glow: 2.6 });
  }
  return s;
}

function scales() {
  const s = new Sculpt()
    .taper(slate, 0, 0, 0, [1.3, 1.3], [.8, .8], .34).tube(brass, 0, 1.2, 0, .07, .12, 1.8).ball(gold, 0, 2.16, 0, .14, [1, 1, 1], { glow: .6 })
    .box(brass, 0, 2.02, 0, 1.8, .1, .1, { roll: .2 });
  for (const [x, y, tint] of [[-.86, 1.05, 0x6df0ff], [.86, 1.4, 0xff5a36]] as const) {
    const hook = 2.02 + x * .2;
    for (const a of [-.34, .34]) s.bar(steel, [x, hook, 0], [x + a, y, 0], .025);
    s.lathe(brass, x, y - .12, 0, [[0, 0], [.26, .03], [.42, .13]]).ball(tint, x, y + .1, 0, .17, [1, 1, 1], { glow: 1.8 });
  }
  return s;
}

function offering() {
  const s = new Sculpt()
    .lathe(0x5a4630, 0, 0, 0, [[.62, 0], [.5, .2], [.36, .42], [.62, .66], [.86, .74], [.84, .9]], {}, 8)
    .ball(gold, 0, .84, 0, .74, [1, .42, 1], { glow: .35 });
  for (let i = 0; i < 16; i++) {
    const a = i * 2.4, r = .18 + (i % 5) * .11;
    s.tube(i % 3 ? gold : 0xffd873, Math.cos(a) * r, 1.14 - r * .42, Math.sin(a) * r, .1, .1, .035, { tilt: Math.sin(i) * .7, roll: Math.cos(i) * .6, glow: .55 }, 8);
  }
  for (let i = 0; i < 5; i++) s.taper(0x8d6a2e, Math.cos(i * 1.2566) * .82, .7, Math.sin(i * 1.2566) * .82, [.2, .2], [.09, .09], 1.05, { roll: Math.cos(i * 1.2566) * .3, tilt: -Math.sin(i * 1.2566) * .3 });
  return s.add(new THREE.OctahedronGeometry(.2), 0xfff0a0, [0, 1.62, 0], { glow: 1.9 });
}

function key(color: number) {
  const s = new Sculpt().ring(color, 0, 1.75, 0, .27, .075, { glow: .8 }).box(color, 0, 1.14, 0, .12, .74, .1, { glow: .8 }).box(color, 0, 1.46, 0, .24, .09, .14, { glow: .8 });
  for (const [y, w] of [[.84, .3], [1, .22]]) s.box(color, w / 2, y, 0, w, .1, .09, { glow: .8 });
  return s;
}

function headstone() {
  return new Sculpt()
    .taper(0x40382f, 0, 0, -.35, [1, 1.7], [.72, 1.4], .22).taper(slate, 0, 0, .55, [1.05, .46], [.95, .4], .2)
    .taper(stone, 0, .2, .55, [.8, .22], [.76, .2], .86).tube(stone, 0, 1.06, .55, .38, .38, .2, { tilt: Math.PI / 2 }, 16)
    .box(0x86ffc0, 0, .96, .43, .09, .46, .03, { glow: 1.6 }).box(0x86ffc0, 0, 1.05, .43, .3, .09, .03, { glow: 1.6 })
    .tube(0xe9dfc4, .55, .24, .2, .06, .07, .26).taper(0xffc45a, .55, .37, .2, [.08, .08], [.02, .02], .16, { glow: 2.6 });
}

function coffin() {
  const s = new Sculpt()
    .box(slate, 0, .14, -.62, 1.1, .28, .3).box(slate, 0, .14, .62, 1.1, .28, .3)
    .taper(0x4b2f22, 0, .28, 0, [.94, 2.3], [1.06, 2.4], .5).taper(0x5f3c2a, 0, .8, 0, [1.12, 2.46], [.86, 2.2], .16)
    .box(0xff3a1e, 0, .785, 0, 1.13, .035, 2.47, { glow: 1.7 }).box(brass, 0, .975, -.2, .09, .03, 1.1).box(brass, 0, .975, -.42, .5, .03, .09);
  for (const z of [-.72, .1, .84]) s.box(steel, 0, .74, z, 1.24, .1, .11, { yaw: z ? .06 : 0 }).box(iron, .63, .5, z, .06, .5, .1).box(iron, -.63, .5, z, .06, .5, .1);
  return s.box(iron, 0, .84, -1.23, .3, .3, .1).box(0xff3a1e, 0, .84, -1.29, .08, .12, .02, { glow: 2.4 });
}

function sandGrave() {
  return new Sculpt()
    .taper(0x9c7040, 0, 0, 0, [1.7, 2.1], [.7, 1], .42).taper(0x866c49, 0, .06, .66, [1, .3], [.7, .22], 1.36, { tilt: .14, roll: .07 })
    .ring(ember, .02, .92, .5, .2, .035, { glow: 1.7 }).box(ember, .02, .92, .49, .05, .5, .03, { glow: 1.7 })
    .ball(bone, -.42, .4, -.5, .19).box(night, -.48, .42, -.67, .06, .06, .04).box(night, -.35, .42, -.67, .06, .06, .04)
    .bar(wood, [.7, .1, -.2], [1, 1.5, .35], .06).add(new THREE.ConeGeometry(.09, .34, 6), steel, [1.03, 1.68, .42], { roll: -.2, tilt: .35 });
}

function stairwell() {
  const s = new Sculpt().box(night, 0, .03, 0, 1.7, .04, 2);
  for (let i = 0; i < 5; i++) s.box(0x45616e, 0, .06 + i * .015, .7 - i * .34, 1.5, .03, .27, { glow: .75 - i * .12 });
  for (const x of [-1, 1]) {
    s.box(stone, x * 1, .24, .05, .32, .48, 2.4).taper(stone, x * 1, .48, 1.12, [.42, .42], [.34, .34], .8)
      .taper(0x8fdcff, x * 1, 1.3, 1.12, [.18, .18], [.05, .05], .32, { glow: 2.1 });
  }
  return s.box(stone, 0, .24, 1.12, 2, .48, .32).box(slate, 0, .53, 1.12, 1.6, .1, .4);
}

function doorway() {
  const s = new Sculpt().box(stone, 0, 2.62, 0, 2.6, .42, .66).box(slate, 0, 2.92, 0, 2.2, .2, .56).box(slate, 0, .06, 0, 2.5, .12, 1.1)
    .box(0x5fa9c4, 0, 1.24, .1, 1.5, 2.3, .08, { glow: .8 });
  for (const x of [-1, 1]) s.taper(stone, x * .98, .12, 0, [.5, .62], [.42, .54], 2.3).box(ember, x * .98, 1.7, -.34, .12, .22, .1, { glow: 2.2 });
  return s;
}

function gateRing() {
  const s = new Sculpt().ring(0x51636b, 0, 1.62, 0, 1.36, .15).ring(0x7fe9ff, 0, 1.62, -.05, 1.19, .035, { glow: 2.2 })
    .taper(slate, 0, 0, 0, [2, 1.3], [1.4, .8], .34);
  for (let i = 0; i < 8; i++) {
    const a = i * Math.PI / 4 + Math.PI / 8;
    s.box(i % 2 ? iron : 0xc7702b, Math.cos(a) * 1.4, 1.62 + Math.sin(a) * 1.4, 0, .34, .3, .44, { roll: a });
  }
  return s;
}

function bossArch() {
  const s = new Sculpt().taper(0x2f2627, 0, 0, 0, [4, 1.7], [3.4, 1.2], .24).box(0x4b3a37, 0, 3.32, 0, 3.5, .46, .72).box(0x362a2a, 0, 3.66, 0, 2.6, .26, .58)
    .ball(bone, 0, 4.02, -.08, .42, [1, .95, 1]).taper(bone, 0, 3.62, -.3, [.34, .26], [.46, .4], .24)
    .ring(0x9c1c12, 0, 1.78, 0, 1.13, .07, { glow: 1.3 });
  for (const x of [-1, 1]) {
    s.taper(0x4b3a37, x * 1.45, .24, 0, [.86, .8], [.54, .56], 2.9).box(0x362a2a, x * 1.45, 1.2, 0, .86, .16, .84)
      .tube(iron, x * 1.72, 3.86, 0, 0, .15, .86, { roll: x * -.32 }, 6).tube(iron, x * 1.9, 2.3, 0, 0, .12, .66, { roll: x * -1.15 }, 6)
      .ball(night, x * .17, 4.05, -.42, .12).ball(0xff2a14, x * .17, 4.05, -.48, .065, [1, 1, .6], { glow: 3.4 })
      .bar(0x5b4538, [x * .32, 4.2, -.05], [x * .86, 4.5, -.02], .17).bar(bone, [x * .84, 4.48, -.02], [x * .98, 4.92, -.16], .1);
    for (let i = 0; i < 4; i++) s.box(0xff3a1c, x * 1.45, .8 + i * .55, -.4, .1, .24, .03, { glow: 1.6 });
  }
  return s;
}

function urn(big: boolean, silver: boolean) {
  const clay = silver ? 0xa9bcc4 : 0x9a5b35, band = silver ? 0x7ff0ff : 0xd9a05a;
  const s = new Sculpt()
    .lathe(clay, 0, 0, 0, [[.17, 0], [.3, .16], [.36, .34], [.3, .52], [.17, .62], [.16, .68], [.23, .74]])
    .tube(band, 0, .36, 0, .37, .37, .06, { glow: silver ? 1.2 : .15 }, 12).tube(night, 0, .725, 0, .17, .17, .02);
  if (big) for (const x of [-1, 1]) s.ring(clay, x * .3, .52, 0, .13, .035);
  return s;
}

function pumpkin(carved: boolean) {
  const shell = new THREE.SphereGeometry(.36, 20, 9), { position } = shell.attributes;
  for (let i = 0; i < position.count; i++) {
    const rib = 1 - .11 * Math.abs(Math.sin(Math.atan2(position.getZ(i), position.getX(i)) * 4));
    position.setXYZ(i, position.getX(i) * rib, position.getY(i) * .8, position.getZ(i) * rib);
  }
  shell.computeVertexNormals();
  const s = new Sculpt().add(shell, carved ? 0xd9661c : 0xb5571f, [0, .28, 0]).bar(0x57682f, [0, .52, 0], [.07, .7, .03], .07);
  if (carved) {
    for (const x of [-1, 1]) s.box(0xffc23a, x * .13, .36, -.315, .1, .09, .05, { glow: 2.4, roll: x * .5 });
    s.box(0xffc23a, 0, .2, -.33, .26, .06, .05, { glow: 2.4 }).box(0xffc23a, 0, .27, -.35, .05, .05, .04, { glow: 2.4 });
  }
  return s;
}

function gasMask() {
  const s = new Sculpt().ball(0x3c4a3c, 0, .5, 0, .42, [1, 1.12, .9]).tube(iron, 0, .3, -.4, .15, .17, .24, { tilt: Math.PI / 2 }).tube(brass, 0, .3, -.53, .11, .11, .05, { tilt: Math.PI / 2 });
  for (const x of [-1, 1]) s.tube(iron, x * .18, .58, -.33, .15, .15, .1, { tilt: Math.PI / 2 }).tube(0xffc45a, x * .18, .58, -.39, .11, .11, .03, { tilt: Math.PI / 2, glow: 1.7 });
  return s;
}

function gift() {
  return new Sculpt().box(0xb93a30, 0, .4, 0, .92, .76, .92).box(0xd14a3c, 0, .82, 0, 1, .16, 1).box(gold, 0, .46, 0, .16, .92, 1.03, { glow: .35 }).box(gold, 0, .46, 0, 1.03, .92, .16, { glow: .35 })
    .ball(gold, -.2, 1, 0, .17, [1.3, .7, .7], { glow: .5, roll: .4 }).ball(gold, .2, 1, 0, .17, [1.3, .7, .7], { glow: .5, roll: -.4 });
}

function nest() {
  const s = new Sculpt().ring(0x6b5230, 0, .14, 0, .5, .15, { tilt: Math.PI / 2 }).ring(0x826740, 0, .22, 0, .46, .08, { tilt: Math.PI / 2 }).ball(0xe7dfc2, 0, .52, 0, .36, [1, 1.32, 1]);
  for (let i = 0; i < 9; i++) s.ball(0x6fae5c, Math.cos(i * 2.4) * .33, .4 + (i % 4) * .13, Math.sin(i * 2.4) * .33, .055, [1, 1, 1], { glow: .9 }, 6);
  return s;
}

function tumbleweed() {
  const s = new Sculpt();
  for (let i = 0; i < 7; i++) s.ring(i % 2 ? 0xa2824a : 0x7c6236, 0, .52, 0, .4 + (i % 3) * .05, .028, { yaw: i * .9, tilt: i * 1.3 });
  return s;
}

/** A radio nobody logged. It marks the hidden finds. */
function oddSignal() {
  const s = new Sculpt().box(0x3a4148, 0, .74, 0, .72, .5, .42).box(night, -.1, .78, -.22, .4, .26, .03).box(0xcf8dff, -.1, .78, -.24, .3, .16, .02, { glow: 2.2 })
    .tube(brass, .24, .8, -.23, .07, .07, .06, { tilt: Math.PI / 2 }).bar(steel, [.26, .98, .08], [.5, 1.9, .14], .03).ball(0xcf8dff, .5, 1.93, .14, .055, [1, 1, 1], { glow: 3 });
  for (const [x, z] of [[-.4, -.3], [.4, -.3], [0, .42]]) s.bar(iron, [x * .4, .5, z * .4], [x, 0, z], .05);
  return s;
}

const cache = new Map<string, THREE.BufferGeometry>();
const once = (id: string, make: () => Sculpt, ground?: number) => {
  let geometry = cache.get(id);
  if (!geometry) cache.set(id, geometry = make().build(ground));
  return geometry;
};

/** Swirling energy that fills a gate. */
const vortex = (inner: [number, number, number], outer: [number, number, number]) => {
  const material = new MeshBasicNodeMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, toneMapped: false, fog: false });
  const p = uv().sub(.5).mul(2), r = p.length();
  const arms = sin(atan(p.y, p.x).mul(3).add(r.mul(8)).sub(time.mul(3.4))).mul(.5).add(.5);
  const cloud = mx_noise_float(vec3(p.mul(3.1), time.mul(.9))).mul(.5).add(.5);
  const body = arms.mul(.55).add(cloud.mul(.6));
  material.colorNode = mix(vec3(...outer), vec3(...inner), smoothstep(.15, .8, r).oneMinus().mul(body)).mul(body.add(.35));
  material.opacityNode = smoothstep(.86, 1, r).oneMinus().mul(.86);
  return material;
};
let gates: { red: THREE.Material; blue: THREE.Material } | undefined;

/** The model for something the player can use, or null when a loaded model covers it. */
export function landmark(it: Interact, yard=false): THREE.Object3D | null {
  const geometry = yard && it.kind==="pot" ? once("tin"+it.silver,()=>fieldTin(it.silver),.14) : geometryFor(it);
  if (!geometry) return null;
  const mesh = new THREE.Mesh(geometry, lit);
  if (it.kind==="control" && (it.action==="generator" || it.action==="barracks" || it.action==="breaker")) mesh.rotation.y=Math.PI/2;
  if (it.kind === "cryptexit" && it.destination) mesh.rotation.y = Math.sign(it.x) * Math.PI / 2;
  if (it.kind === "bossportal" || it.kind === "portal") {
    gates ??= { red: vortex([1, .2, .04], [.26, .012, .01]), blue: vortex([.22, .78, .95], [.01, .09, .2]) };
    const red = it.kind === "bossportal";
    const pane = new THREE.Mesh(new THREE.CircleGeometry(red ? 1.12 : 1.2, 40), red ? gates.red : gates.blue);
    pane.position.y = red ? 1.78 : 1.62;
    pane.name = "gate";
    mesh.add(pane);
  }
  if (it.kind==="station" && it.service==="amp") {
    const core=new THREE.Mesh(once("ampCore",()=>new Sculpt()
      .add(new THREE.OctahedronGeometry(.27),0xb636ff,undefined,{glow:3})
      .ring(0xfde9ff,0,0,0,.37,.017,{tilt:.58,glow:3.6})
      .ring(0xb24bff,0,0,0,.44,.019,{tilt:1.91,glow:2.5}),0),lit);
    core.name="ampCore";
    core.position.y=2.14;
    mesh.add(core);
  }
  if (it.kind === "pot") mesh.scale.setScalar(it.big ? 1.35 : 1);
  if (it.kind === "coffin" || it.kind === "grave" || it.kind === "dgrave") mesh.rotation.y = Math.sin(it.x * 3.1 + it.z) * .5;
  return mesh;
}

function geometryFor(it: Interact) {
  switch (it.kind) {
    case "control":
      if (it.action==="breaker") return once("generator"+it.used,()=>generator(!!it.used));
      if (it.action==="chamber") return once("devicefuse",()=>machine("fuse"),.15);
      return once("lock"+(it.action==="generator"),()=>quarantineGate(it.action==="generator"));
    case "device": return once("device"+it.system,()=>machine(it.system),.15);
    case "moai": return once("idol" + (it.mode === 3), () => idol(it.mode === 3));
    case "station":
      if (it.service === "box") return once("mystery", mysteryBox);
      if (it.service === "amp") return once("amplifier", amplifier);
      const id=it.service;
      return once("injector"+id,()=>injector(id));
    case "vendor": return once("stall" + it.rarity, () => stall(it.rarity));
    case "micro": return once("oven" + it.rarity, () => oven(it.rarity));
    case "boom": return once("boom", boombox);
    case "magnet": return once("magnet", lodestone);
    case "challenge": return once("challenge", warTotem);
    case "curse": return once("curse", hornedSkull);
    case "balance": return once("balance", scales);
    case "greed": return once("greed", offering);
    case "goldkey": return once("goldkey", () => key(0xffc63d), .1);
    case "cryptkey": return once("cryptkey", () => key(0x8fe4ff), .1);
    case "grave": return once("grave", headstone);
    case "coffin": return once("coffin", coffin);
    case "dgrave": return once("dgrave", sandGrave);
    case "crypt": return once("crypt", stairwell, .1);
    case "cryptexit": return once("exit", doorway);
    case "portal": return once("portal", gateRing);
    case "bossportal": return once("arch", bossArch);
    case "pot": {
      const carved = it.pumpkin && Math.abs(Math.round(it.x * 7 + it.z * 13)) % 3 === 0;
      return it.pumpkin ? once("pumpkin" + carved, () => pumpkin(carved), .3) : once(`urn${it.big}${it.silver}`, () => urn(it.big, it.silver), .3);
    }
    case "oldmask": return once("mask", gasMask, .2);
    case "present": return once("gift", gift);
    case "egg": return once("nest", nest, .3);
    case "tumble": return once("tumble", tumbleweed, .2);
    case "secret": return once("odd", oddSignal);
    default: return null;
  }
}

/** Dims a used prop and shuts its gate. A boombox does the opposite: using it is what starts it. */
export function setUsed(mesh: THREE.Object3D, used: boolean, kind: Interact["kind"]) {
  if (!(mesh instanceof THREE.Mesh)) return;
  if (mesh.userData.scan) {
    mesh.material = used ? mesh.userData.scan.drained : mesh.userData.scan.fresh;
    return;
  }
  mesh.material = used && kind !== "boom" && kind !== "control" ? cold : lit;
  const gate = mesh.getObjectByName("gate");
  if (gate) gate.visible = !used;
}

/** Moves the few props that move. */
export function stir(mesh: THREE.Object3D, it: Interact, t: number) {
  if (it.kind==="station" && it.service==="amp") {
    const core=mesh.getObjectByName("ampCore")!;
    core.rotation.set(.37*t,t*1.86,.42*Math.sin(t*1.21));
    core.position.y=2.14+.09*Math.sin(t*2.7);
  } else if (it.kind === "goldkey" || it.kind === "cryptkey") {
    mesh.rotation.y = t * 1.9;
    mesh.position.y = mesh.userData.floor + .12 + Math.sin(t * 2.4) * .12;
  } else if (it.kind === "tumble") {
    mesh.rotation.x = t * 3.1;
    mesh.position.y = mesh.userData.floor + Math.abs(Math.sin(t * 3.4)) * .5;
  } else if (it.kind === "boom" && it.used) {
    const beat = Math.abs(Math.sin(t * 6.6)) ** 3;
    mesh.scale.set(1 + beat * .07, 1 - beat * .08, 1 + beat * .07);
  }
}

/** Tall markers are for the few things a player crosses the map to find. */
const tall = new Set<Interact["kind"]>(["cryptkey", "crypt", "bossportal", "portal", "goldkey", "cryptexit"]);

/** A ground ring and a shaft of light under everything still worth walking to, in one draw call. */
export class Signals {
  readonly mesh: THREE.InstancedMesh<THREE.BufferGeometry, MeshBasicNodeMaterial>;
  private tint: THREE.InstancedBufferAttribute;
  private pose = new THREE.Object3D();
  private color = new THREE.Color();

  constructor(capacity = 48) {
    const shaft = new THREE.CylinderGeometry(.62, .86, 1, 14, 1, true).translate(0, .5, 0);
    this.tint = new THREE.InstancedBufferAttribute(new Float32Array(capacity * 4), 4).setUsage(THREE.DynamicDrawUsage);
    shaft.setAttribute("tint", this.tint);
    const material = new MeshBasicNodeMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, toneMapped: false, fog: false,
    });
    const tint = varying(attribute("tint", "vec4"));
    const up = uv().y;
    const sweep = sin(up.mul(9).sub(time.mul(3.2))).mul(.22).add(.78);
    const foot = smoothstep(0, .05, up).oneMinus();
    material.colorNode = tint.rgb.mul(up.oneMinus().pow(2.6).mul(.1).mul(sweep).add(foot.mul(.7))).mul(tint.a);
    this.mesh = new THREE.InstancedMesh(shaft, material, capacity);
    this.mesh.frustumCulled = false;
    this.mesh.count = 0;
    this.mesh.renderOrder = 2;
  }

  begin() { this.mesh.count = 0; }

  add(it: Interact, x: number, y: number, z: number, distance: number) {
    const hex = signalColor(it);
    if (hex === null || this.mesh.count >= this.tint.count) return;
    const far = tall.has(it.kind) || (it.kind === "station" && it.service === "box"), i = this.mesh.count++;
    const reach = it.kind === "bossportal" ? 2.3 : it.kind === "vendor" ? 1.7 : it.kind === "chest" ? 1.25 : 1.35;
    this.pose.position.set(x, y, z);
    this.pose.scale.set(reach, far ? 9 : 2.6, reach);
    this.pose.updateMatrix();
    this.mesh.setMatrixAt(i, this.pose.matrix);
    this.color.setHex(hex);
    this.tint.setXYZW(i, this.color.r, this.color.g, this.color.b, Math.min(1, Math.max(0, (42 - distance) / 8)) * .9);
  }

  end() {
    this.mesh.visible = this.mesh.count > 0;
    this.mesh.instanceMatrix.needsUpdate = this.tint.needsUpdate = true;
  }
}

/** The three runaways from a nest. They are props that hop, not one of the animated crowds. */
export function frogMesh(): THREE.InstancedMesh {
  const s = new Sculpt()
    .ball(0x4f9a4a, 0, .3, 0, .3, [1.05, .8, 1.2]).ball(0xb9d9a0, 0, .2, .1, .24, [1, .62, 1.1]).ball(0x5cab55, 0, .42, .24, .2, [1.1, .7, .9])
    .box(0x24401f, 0, .35, .42, .26, .02, .02);
  for (const x of [-.13, .13]) s.ball(0x5cab55, x, .55, .26, .085).ball(0xffd257, x, .57, .33, .055, [1, 1, .6], { glow: 1.4 }, 8).box(0x101a10, x, .57, .366, .07, .018, .01);
  for (const x of [-1, 1]) {
    s.ball(0x43863f, x * .3, .2, -.16, .17, [.75, .85, 1.3]).box(0x43863f, x * .38, .04, .04, .13, .05, .36, { yaw: x * .3 });
    s.bar(0x43863f, [x * .2, .24, .24], [x * .28, .04, .34], .07).box(0x43863f, x * .29, .03, .4, .13, .04, .14);
  }
  const mesh = new THREE.InstancedMesh(s.build(.2), lit, 12);
  mesh.frustumCulled = false;
  mesh.count = 0;
  return mesh;
}
