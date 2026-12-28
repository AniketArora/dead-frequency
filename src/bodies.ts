import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { type AnimatedCrowd, dressed, type Plate } from "./crowd";

/** What walkers wear on their heads, and the pack on a soldier's back. The game looks down on them, so this is what tells them apart. */
const streetGear = (plate: Plate) => {
  const marrow=0xceb894, wound=0x62191c, clot=0x290e13, horn=0x4d3025;
  const thorn=(r:number,h:number,lean:number)=>new THREE.ConeGeometry(r,h,5).rotateZ(lean);
  const mass=(x:number,y:number,z:number)=>new THREE.SphereGeometry(1,6,3).scale(x,y,z);
  // Torn jaw with the lower incisors still set in it.
  plate("Head",mass(.082,.064,.046),clot,0,-.013,.124);
  plate("Head",mass(.074,.029,.045),wound,.013,-.064,.133);
  for(let i=-2;i<=2;i++) plate("Head",thorn(.011,.032,i*.12),marrow,.021*i,-.039,.165-.004*Math.abs(i));
  for(const s of [-1,1]){
    const hand=s>0?"LeftHand":"RightHand";
    for(let i=-1;i<=1;i++) plate(hand,thorn(.018,.15,Math.PI+i*.16).rotateX(-.32),horn,i*.036,-.138,.054);
    plate("Chest",thorn(.065,.36,-s*.64).rotateX(-.42),marrow,s*.226,.197,-.107,1,"ribs");
    for(let i=0;i<3;i++) plate("Chest",thorn(.036,.215,-s*1.14).rotateX(.26),marrow,s*.116,.05-i*.073,.146,1,"ribs");
    plate("Chest",thorn(.045,.31,-s*.45).rotateX(-.7),clot,s*.155,.19,-.17,1,"hood");
    plate("Head",thorn(.04,.18,-s*2.85),marrow,s*.084,-.057,.128,1,"ribs");
    plate("Chest",mass(.152,.136,.163),0x667339,s*.193,.081+s*.054,-.034,1,"swollen");
    plate("Chest",mass(.095,.116,.104),0xb29937,s*.216,.148+s*.054,-.009,1,"swollen");
    plate("Chest",mass(.063,.067,.071),wound,s*.264,.084+s*.054,.078,1,"swollen");
    plate("Head",thorn(.053,.21,-s*.48),0x322622,s*.096,.215,-.029,1,"charred");
    plate("Chest",thorn(.054,.28,-s*1.15),0x402a23,s*.28,.067,-.02,1,"charred");
    plate("Head",new THREE.CylinderGeometry(.042,.05,.077,6).rotateX(Math.PI/2),0x5d6452,s*.071,-.016,.156,1,"filter");
    plate("Head",mass(.032,.032,.012),0x191c18,s*.071,-.016,.199,1,"filter");
  }
  plate("Chest",mass(.254,.304,.239),0x777440,0,-.158,.048,1,"swollen");
  plate("Chest",mass(.173,.218,.088),0x5c3926,.052,-.169,.212,1,"swollen");
  plate("Head",mass(.124,.132,.122),0x807340,-.082,.132,-.015,1,"swollen");
  plate("Head",mass(.114,.077,.089),0x393e34,0,-.022,.119,1,"filter");
  plate("Chest",new THREE.CylinderGeometry(.067,.07,.53,7).rotateZ(-.22),0x697974,-.144,.063,-.165,1,"filter");
  plate("Chest",mass(.21,.173,.166),wound,.237,.104,-.055,1,"growth");
  for(let i=0;i<4;i++) plate("Chest",thorn(.047,.42-i*.043,-.19-i*.42).rotateX(-.3),horn,.246+i*.042,.285-i*.055,-.075,1,"growth");
  plate("Head",new THREE.BoxGeometry(.185,.047,.048).rotateZ(.25),0x958567,0,.085,.173,1,"blind");
  plate("Head",new THREE.BoxGeometry(.182,.034,.05).rotateZ(-.19),0x6a4839,0,.084,.173,1,"blind");
  const dome = (r: number, tip: number) => new THREE.SphereGeometry(r, 8, 3, 0, Math.PI * 2, 0, 1.5).scale(1, 1, 1.16).rotateX(tip);
  const drab = 0x5a6340, strap = 0x363a26, yellow = 0xa67928, wool = 0x3a5064;
  plate("Head", dome(.142, -.12), drab, 0, .1, .012, 1, "helmet");
  plate("Head", new THREE.CylinderGeometry(.158, .164, .022, 9).scale(1, 1, 1.16).rotateX(-.12), strap, 0, .104, .014, 1, "helmet");
  plate("Chest", new THREE.BoxGeometry(.3, .34, .13), strap, 0, .05, -.2, 1, "helmet");
  plate("Chest", new THREE.CylinderGeometry(.052, .052, .34, 6).rotateZ(Math.PI / 2), drab, 0, .26, -.2, 1, "helmet");
  plate("Head", dome(.136, -.1), yellow, 0, .115, 0, 1, "hardhat");
  plate("Head", new THREE.CylinderGeometry(.158, .158, .016, 9).scale(1, 1, 1.2), yellow, 0, .118, .024, 1, "hardhat");
  plate("Head", new THREE.BoxGeometry(.03, .028, .27), 0xf4d77a, 0, .245, 0, 1, "hardhat");
  plate("Head", new THREE.SphereGeometry(.146, 8, 5, 0, Math.PI * 2, 0, 1.75).rotateX(-.95), wool, 0, .095, -.012, 1, "hood");
  plate("Neck", new THREE.TorusGeometry(.098, .042, 4, 8).rotateX(Math.PI / 2 - .3), wool, 0, .01, -.03, 1, "hood");
};

const riotGear = (plate: Plate) => {
  plate("Head", new THREE.SphereGeometry(.19,10,6,0,Math.PI*2,0,1.82),0x445149,0,.115,0);
  plate("Head", new THREE.BoxGeometry(.315,.12,.1),0x161e23,0,.084,.144);
  plate("Head", new THREE.BoxGeometry(.238,.022,.02),0xff8126,0,.09,.196);
  plate("Chest", new THREE.BoxGeometry(.49,.43,.365),0x394741,0,-.074,.01);
  for (const side of [-1,1]) {
    plate(side>0?"LeftUpperArm":"RightUpperArm",new THREE.CylinderGeometry(.148,.126,.22,8),0x536054,0,-.047,0);
    plate("Chest",new THREE.BoxGeometry(.072,.41,.39),0x202929,side*.15,-.06,.01);
  }
};

/** A dead man the desert grew through. The raised arms of the cactus mark the one that spits. */
const cactusGrowth = (plate: Plate) => {
  const green = 0x6fa83f, dark = 0x4a7d30, spine = 0xefe6b4, bloom = 0xff5f92;
  const trunk = (r: number, h: number) => new THREE.CapsuleGeometry(r, h, 2, 7);
  // The hips stay level while the chest stoops, so the growth stands upright behind the head.
  plate("Hips", trunk(.15, .86), green, 0, .62, -.2);
  plate("Hips", new THREE.SphereGeometry(.1, 6, 4), bloom, 0, 1.22, -.2);
  for (const side of [-1, 1]) {
    const tall = side > 0 ? .42 : .28, foot = side > 0 ? .56 : .44;
    plate("Hips", trunk(.075, .2).rotateZ(Math.PI / 2), green, side * .26, foot, -.2);
    plate("Hips", trunk(.085, tall), green, side * .42, foot + tall / 2, -.2);
    plate("Hips", new THREE.SphereGeometry(.055, 6, 4), bloom, side * .42, foot + tall + .1, -.2);
    plate(side > 0 ? "LeftUpperArm" : "RightUpperArm", trunk(.1, .14), dark, 0, -.08, 0);
    for (let i = 0; i < 3; i++) plate("Hips", new THREE.ConeGeometry(.02, .13, 3).rotateZ(-side * Math.PI / 2), spine, side * .55, foot + .02 + i * tall * .42, -.2);
  }
  plate("Head", new THREE.SphereGeometry(.17, 8, 6), dark, 0, .1, -.03);
  plate("Head", new THREE.TorusGeometry(.08, .045, 5, 8), 0xe2fb6e, 0, .04, .14);
};

/** A torn strip of cloth that hangs from its top edge. */
function rag(width: number, length: number, skew: number) {
  const geo = new THREE.PlaneGeometry(width, length, 1, 2);
  const at = geo.attributes.position;
  for (let i = 0; i < at.count; i++) {
    const down = .5 - at.getY(i) / length;
    at.setXY(i, at.getX(i) * (1 - down * .8) + skew * down, at.getY(i) - length / 2);
  }
  const back = geo.clone();
  back.setIndex([...geo.index!.array].reverse());
  for (let i = 0; i < at.count; i++) back.attributes.normal.setZ(i, -1);
  return mergeGeometries([geo, back]);
}

/** Turns the smooth robed figure into a shroud: a heavy hood that sags behind, a ragged mantle and a hem in strips. */
const shroudRags = (plate: Plate) => {
  const cloth = 0x31474f, dark = 0x1b2a31;
  plate("Head", new THREE.TorusGeometry(.168, .05, 5, 10, Math.PI * 1.56).rotateZ(-Math.PI * .28), dark, 0, .2, .16);
  plate("Head", new THREE.ConeGeometry(.17, .42, 6, 1).rotateX(-2.35), cloth, 0, .2, -.2);
  for (let i = 0; i < 11; i++) {
    const a = i / 11 * Math.PI * 2, long = .3 + (i * 7 % 5) * .06;
    plate("Body", rag(.27, long, (i % 2 ? 1 : -1) * .05).rotateX(-.12).rotateY(a), i % 3 ? cloth : dark, Math.sin(a) * .37, .08, Math.cos(a) * .3);
  }
  for (let i = 0; i < 9; i++) {
    const a = i / 9 * Math.PI * 2;
    plate("Body", rag(.25, .34 + (i * 3 % 4) * .07, 0).rotateX(-.5).rotateY(a), i % 2 ? dark : cloth, Math.sin(a) * .17, 1.08, Math.cos(a) * .14);
  }
};

/** A soldier dead long enough to be bones, his helmet pushed back and a rusted rifle slung behind the ribs. */
const boneGear = (plate: Plate) => {
  const bone = 0xe6dab2, old = 0xa39468, hollow = 0x0b0907, rust = 0x4f4331, cloth = 0x323a2b;
  const limb = (joint: string, x: number, y: number, z: number, r: number, color = bone) => {
    const way = new THREE.Vector3(x, y, z);
    const geo = new THREE.CylinderGeometry(r, r * .78, way.length(), 5, 1);
    geo.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, -1, 0), way.clone().normalize()));
    plate(joint, geo, color, x / 2, y / 2, z / 2);
  };
  const knob = (joint: string, r: number) => plate(joint, new THREE.SphereGeometry(r, 6, 4), bone, 0, 0, 0);

  // The game looks down on a stooping walker, so the skull is large and the helmet sits behind it.
  plate("Head", new THREE.SphereGeometry(.135, 8, 6).scale(1, 1.04, 1.12), bone, 0, .12, 0);
  plate("Head", new THREE.BoxGeometry(.16, .11, .1), bone, 0, .04, .084);
  plate("Head", new THREE.BoxGeometry(.13, .036, .12).rotateX(.26), old, 0, -.06, .064);
  plate("Head", new THREE.ConeGeometry(.02, .042, 3), hollow, 0, .03, .136);
  plate("Head", new THREE.SphereGeometry(.166, 9, 4, 0, Math.PI * 2, 0, 1.3).rotateX(-1.02), rust, 0, .13, -.03);
  plate("Head", new THREE.TorusGeometry(.164, .018, 3, 10).rotateX(Math.PI / 2 - 1.02), rust, 0, .15, -.066);
  limb("Neck", 0, .1, 0, .034, old);

  limb("Chest", 0, .3, -.02, .034, old);
  limb("Chest", 0, -.24, -.02, .036, old);
  [.115, .15, .164, .154].forEach((r, i) => plate("Chest", new THREE.TorusGeometry(r, .024, 3, 8, Math.PI * 1.78)
    .rotateZ(Math.PI * .61).rotateX(Math.PI / 2 + .2).scale(1, 1, .84), bone, 0, .2 - i * .08, .01));
  plate("Chest", new THREE.BoxGeometry(.05, .22, .026).rotateX(-.08), bone, 0, .09, .136);
  plate("Chest", new THREE.CylinderGeometry(.027, .027, .43, 5).rotateZ(Math.PI / 2), bone, 0, .235, .02);
  plate("Chest", new THREE.CylinderGeometry(.02, .02, .54, 5).rotateZ(-.72), 0x3b3a36, .12, .22, -.17);
  plate("Chest", new THREE.BoxGeometry(.066, .36, .045).rotateZ(-.72), rust, -.18, -.04, -.17);

  limb("Hips", 0, .2, 0, .038, old);
  plate("Hips", new THREE.TorusGeometry(.098, .042, 4, 8).rotateX(Math.PI / 2 - .3).scale(1.1, 1, .85), bone, 0, .02, 0);
  for (let i = 0; i < 4; i++) {
    const a = i * Math.PI / 2 + .3;
    plate("Hips", rag(.19, .27 + i % 3 * .05, .02).rotateX(-.1).rotateY(a), cloth, Math.sin(a) * .13, .02, Math.cos(a) * .11);
  }
  for (const side of [-1, 1]) {
    const name = side > 0 ? "Left" : "Right";
    plate("Head", new THREE.SphereGeometry(.039, 6, 4), hollow, side * .054, .078, .114);
    plate("Head", new THREE.SphereGeometry(.018, 5, 3), 0xff7a24, side * .054, .078, .143, 6);
    knob(`${name}UpperArm`, .048);
    limb(`${name}UpperArm`, side * .139, -.355, .062, .034);
    knob(`${name}LowerArm`, .042);
    limb(`${name}LowerArm`, side * .024, -.148, .047, .031);
    for (const spread of [-1, 0, 1]) limb(`${name}Hand`, side * .01 + spread * .045, -.19, .05 - Math.abs(spread) * .012, .017);
    knob(`${name}UpperLeg`, .056);
    limb(`${name}UpperLeg`, side * .024, -.364, -.035, .042);
    knob(`${name}LowerLeg`, .052);
    limb(`${name}LowerLeg`, side * .011, -.364, -.02, .035);
    plate(`${name}Foot`, new THREE.BoxGeometry(.095, .05, .22), old, 0, -.082, .06);
  }
};

/** Ribs, long bones and a skull wound into a ball. */
const rollerGear = (plate: Plate) => {
  const bone = 0xcfc39e, old = 0x8f8260, hollow = 0x0b0907;
  for (let i = 0; i < 6; i++) {
    const across = (i - 2.5) * .15, r = Math.sqrt(.46 ** 2 - across ** 2);
    plate("Core", new THREE.TorusGeometry(r, .034, 4, 11, Math.PI * (1.62 + i % 2 * .2)).rotateZ(i * 1.9).rotateY(Math.PI / 2), i % 2 ? old : bone, across, 0, 0);
  }
  for (let i = 0; i < 5; i++) {
    const a = i / 5 * Math.PI * 2;
    plate("Core", new THREE.CylinderGeometry(.034, .046, .86, 5).rotateZ(Math.PI / 2 + (i % 2 ? .22 : -.18)), i % 2 ? bone : old, 0, Math.sin(a) * .34, Math.cos(a) * .34);
  }
  plate("Core", new THREE.SphereGeometry(.19, 8, 6).scale(1, 1.05, 1.1), bone, 0, .04, .3);
  plate("Core", new THREE.BoxGeometry(.2, .1, .14), old, 0, -.13, .4);
  for (const side of [-1, 1]) {
    plate("Core", new THREE.SphereGeometry(.052, 6, 4), hollow, side * .075, .03, .47);
    plate("Core", new THREE.SphereGeometry(.024, 5, 3), 0xff7a24, side * .075, .03, .51, 6);
  }
};

/** Rolls through one full turn, so the crowd can match the turn to the ground covered. */
function rolling(): [THREE.Object3D, THREE.AnimationClip] {
  const body = new THREE.Group(), core = new THREE.Group();
  core.name = "Core";
  core.position.y = .5;
  body.add(core);
  body.userData.fit = 1;
  const turn = [0, .25, .5, .75, 1], x = new THREE.Vector3(1, 0, 0);
  const quats = turn.flatMap((t) => new THREE.Quaternion().setFromAxisAngle(x, t * Math.PI * 2).toArray());
  return [body, new THREE.AnimationClip("roll", 1, [new THREE.QuaternionKeyframeTrack("Core.quaternion", turn, quats)])];
}

type Build = (parent: THREE.Group, body: THREE.Object3D, clip: THREE.AnimationClip, lod?: Uint16Array) => AnimatedCrowd;

export const wraith: Build = (parent, body, clip) => dressed(parent, "ghost", body, clip, undefined, shroudRags);
export const walker: Build = (parent, body, clip, lod) => dressed(parent, "zombie", body, clip, lod, streetGear);

/** Bodies made from the common dead's rig, or from nothing at all. None of them needs a download. */
export const BUILT: Record<string, Build> = {
  riot: (parent, body, clip, lod) => dressed(parent, "riot", body, clip, lod, riotGear),
  cactus: (parent, body, clip, lod) => dressed(parent, "cactus", body, clip, lod, cactusGrowth),
  bones: (parent, body, clip) => dressed(parent, "bones", body, clip, undefined, boneGear, true),
  roller: (parent) => dressed(parent, "roller", ...rolling(), undefined, rollerGear),
};
