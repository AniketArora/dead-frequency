import { builds } from "./physique";
import { uniformColors } from "./data/cosmetics";
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import type { Operator } from "./operator";
import type { GameState } from "./sim/types";

const rubber = 0x202827, steel = 0x59645f, olive = 0x77815b, brass = 0xd69539;
const amber = new THREE.Color(0xff891b).multiplyScalar(3);
const hot = new THREE.Color(0xffda73).multiplyScalar(4);
const signal = new THREE.Color(0x43ffda).multiplyScalar(2);

function build(draw: (box: Part, tube: Part) => void) {
  const parts: THREE.BufferGeometry[] = [];
  function paint(geometry: THREE.BufferGeometry, color: THREE.ColorRepresentation) {
    const tint = new THREE.Color(color);
    const colors = new THREE.BufferAttribute(new Float32Array(geometry.attributes.position.count * 3), 3);
    for (let i = 0; i < colors.count; i++) colors.setXYZ(i, tint.r, tint.g, tint.b);
    geometry.setAttribute("color", colors);
    parts.push(geometry);
  }
  draw(
    (color, x, y, z, w, h, d, tilt = 0) =>
      paint(new THREE.BoxGeometry(w, h, d).rotateZ(tilt).translate(x, y, z), color),
    (color, x, y, z, top, length, bottom, tilt = 0) =>
      paint(new THREE.CylinderGeometry(top, bottom, length, 8).rotateX(tilt).translate(x, y, z), color),
  );
  return mergeGeometries(parts);
}

type Part = (color: THREE.ColorRepresentation, x: number, y: number, z: number,
  width: number, height: number, depth: number, tilt?: number) => void;

const radio = build((box, tube) => {
  box(rubber, 0, 0, -.296, .41, .5, .15);
  box(olive, 0, .006, -.33, .38, .44, .13);
  box(steel, 0, .21, -.335, .395, .07, .15);
  box(rubber, 0, .075, -.403, .28, .145, .025);
  box(signal, -.025, .09, -.418, .155, .052, .012);
  box(amber, .094, .09, -.418, .034, .04, .012);
  for (const side of [-1, 1]) {
    box(rubber, side * .147, 0, -.395, .036, .445, .024);
    box(olive, side * .091, -.119, -.405, .156, .143, .075);
    box(brass, side * .091, -.109, -.446, .037, .047, .012);
  }
  tube(rubber, .154, .28, -.33, .026, .11, .04);
  tube(steel, .154, .51, -.33, .012, .4, .016);
  tube(amber, .154, .71, -.33, .021, .04, .021);
});

const mask = build((box, tube) => {
  box(rubber, 0, .43, .47, .83, .51, .23);
  box(steel, 0, .66, .465, .9, .105, .29);
  box(rubber, 0, .5, .593, .82, .22, .095);
  for (const side of [-1, 1]) {
    box(amber, .19 * side, .5, .65, .342, .128, .045, side * .14);
    box(hot, .19 * side, .519, .677, .267, .034, .012, side * .14);
    box(steel, side * .433, .39, .359, .146, .47, .321, -side * .14);
    tube(rubber, .265 * side, .188, .552, .163, .25, .156, Math.PI / 2);
    tube(brass, .265 * side, .188, .68, .132, .044, .132, Math.PI / 2);
    tube(rubber, .265 * side, .188, .711, .102, .028, .102, Math.PI / 2);
  }
  box(steel, 0, .233, .61, .258, .341, .175);
  for (let i = 0; i < 3; i++) box(rubber, 0, .151 + i * .078, .705, .181, .037, .025);
});

const halfMask = build((box,tube)=>{
  box(rubber,0,-.045,.173,.209,.118,.074);
  for(const s of [-1,1]) {
    box(steel,s*.106,-.027,.1,.041,.067,.153,s*.29);
    tube(steel,s*.082,-.055,.213,.047,.075,.05,Math.PI/2);
    tube(brass,s*.082,-.055,.254,.038,.013,.038,Math.PI/2);
    tube(rubber,s*.082,-.055,.263,.029,.012,.029,Math.PI/2);
  }
});

const tanks = build((box, tube) => {
  box(steel, 0, .57, -.31, 1.28, .59, .31);
  for (const side of [-1, 1]) {
    const x = side * .643, height = side === 1 ? 1.55 : 1.1;
    tube(rubber, x, height / 2, -.283, .212, height, .212);
    tube(0xb45524, x, height / 2, -.283, .225, height - .21, .225);
    for (const y of [.23, height - .25]) tube(steel, x, y, -.283, .236, .12, .236);
    tube(amber, x, height - .135, -.283, .229, .074, .229);
    tube(brass, x, height + .052, -.283, .075, .132, .122);
    box(steel, side * .505, .46, .06, .48, .346, .54, -side * .22);
    box(brass, side * .505, .47, .338, .234, .068, .034, -side * .22);
  }
});

const launchers = [0,1,2].map(tier => build((box,tube)=>{
  box(rubber,0,.03,-.21,.12,.16,.29);
  box(olive,0,.1,.07,.18,.2,.39);
  box(rubber,0,-.045,.04,.08,.23,.09);
  tube(steel,0,.12,.4,.105,.48,.105,Math.PI/2);
  tube(rubber,0,.12,.65,.116,.08,.116,Math.PI/2);
  for(let i=0;i<=tier;i++) tube(amber,0,.12,.55-i*.085,.11,.045,.11,Math.PI/2);
  if(tier) tube(brass,0,.04,.16,.15,.265,.15,Math.PI/2);
  if(tier===2) {
    box(steel,0,.27,.12,.13,.14,.22);
    box(hot,0,.27,0,.09,.07,.035);
  }
}));

const carbine = build((box, tube) => {
  box(rubber, 0, .044, -.214, .096, .13, .29);
  box(steel, 0, .091, .102, .112, .14, .454);
  box(rubber, 0, -.02, .014, .069, .21, .077);
  box(olive, 0, -.032, .174, .083, .186, .101);
  box(rubber, 0, .099, .394, .096, .115, .238);
  tube(steel, 0, .093, .601, .031, .207, .031, Math.PI / 2);
  tube(brass, 0, .093, .678, .046, .075, .046, Math.PI / 2);
  tube(rubber, 0, .195, .07, .052, .18, .052, Math.PI / 2);
  box(signal, 0, .195, -.022, .044, .038, .011);
});

const weapons = new WeakMap<THREE.Object3D, THREE.Mesh>();
const grip = new THREE.Quaternion();


// The green channel also modulates roughness along the grain.
function brushedFinish() {
  const size=64, data=new Uint8Array(size*size*4);
  for(let i=0;i<size*size;i++){
    const grain=Math.sin((i>>6)*71.4)*.65+Math.sin(i*37.51)*.35;
    data.set([128+grain*5,128+grain*22,242,255],4*i);
  }
  const tile=new THREE.DataTexture(data,size,size);
  tile.wrapS=tile.wrapT=THREE.RepeatWrapping;
  tile.magFilter=THREE.LinearFilter;
  tile.minFilter=THREE.LinearMipmapLinearFilter;
  tile.generateMipmaps=true;
  tile.needsUpdate=true;
  return tile;
}
const grain=brushedFinish();

function mount(bone: THREE.Object3D, geometry: THREE.BufferGeometry) {
  const textile = geometry===radio || geometry===carrier;
  const mesh = new THREE.Mesh(geometry, new THREE.MeshStandardMaterial({
    vertexColors:true, roughness:textile ? .88 : .95, metalness:textile ? .06 : .34,
    normalMap:grain, roughnessMap:textile ? null : grain,
  }));
  mesh.userData.colt = true;
  bone.add(mesh);
  return mesh;
}

const carrier = build((box,tube) => {
  box(rubber,0,-.055,.128,.39,.39,.113);
  box(olive,0,-.036,.189,.34,.28,.044);
  for (const side of [-1,1]) {
    box(steel,side*.138,.034,.186,.058,.29,.066,-side*.09);
    box(rubber,side*.132,.047,.227,.072,.054,.021);
  }
  for(let i=-1;i<=1;i++) {
    box(olive,i*.113,-.165,.212,.103,.155,.069);
    box(steel,i*.113,-.127,.249,.103,.054,.024);
    tube(brass,i*.113,-.13,.263,.008,.01,.008,Math.PI/2);
  }
});
const pauldron = build((box,tube)=>{
  tube(rubber,0,-.045,0,.137,.183,.105);
  tube(steel,0,-.027,0,.14,.133,.124);
  tube(brass,0,-.089,0,.126,.024,.122);
});
const fieldKits = new Map<string, { helmet: THREE.BufferGeometry; harness: THREE.BufferGeometry }>();

function fieldKit(id:string) {
  const cached = fieldKits.get(id);
  if (cached) return cached;
  const dye = uniformColors[id] ?? olive;
  const trim = accents[id] ?? brass;
  const helmet = build((box,tube)=>{
    const dome = (color:number, height=.245) => {
      tube(color,0,(height+.105)/2,0,.135,height-.105,.203);
      tube(rubber,0,.109,0,.203,.026,.207);
    };
    const lamp = (x:number,y:number) => {
      tube(rubber,x,y,.189,.054,.074,.054,Math.PI/2);
      tube(trim,x,y,.229,.037,.014,.037,Math.PI/2);
    };
    switch(id) {
      case "marksman": case "gambler": case "bandit":
        tube(dye,0,.137,0,id==="marksman"?.324:.28,.028,.305);
        tube(dye,0,.214,0,.149,id==="gambler"?.19:.14,.178);
        tube(trim,0,.174,0,.18,.036,.184);
        if(id==="bandit") box(brass,0,.18,.188,.067,.067,.016,.785);
        if(id==="marksman") for(let i=-3;i<=3;i++) box(i%2?olive:steel,.081*i,.09,-.09,.064,.17,.13,i*.09);
        break;
      case "shade": case "frost": case "void": case "broker":
        dome(dye,.286);
        for(const s of [-1,1]) box(dye,s*.164,.013,-.024,.085,.29,.288,s*.115);
        box(dye,0,.003,-.146,.338,.295,.12);
        tube(trim,0,.127,0,.202,.03,.214);
        break;
      case "sparks": case "sprint": case "scout":
        dome(dye,.224);
        box(dye,0,.111,.17,.327,.029,.209);
        box(trim,0,.161,.185,.108,.055,.022);
        break;
      case "hex": case "brute": case "leech":
        tube(trim,0,.113,0,.186,.08,.19);
        for(const s of [-1,1]) box(trim,s*.084,.004,-.17,.063,.31,.05,s*.48);
        if(id==="hex") for(let i=-1;i<=1;i++) box(0xe4ddbb,.067*i,.112,.187,.028,.075,.022,i*.35);
        if(id==="brute") for(let i=-2;i<=2;i++) box(rubber,0,.248-.012*i*i,.068*i,.066,.132,.066);
        break;
      default:
        dome(dye);
        for(const s of [-1,1]) box(dye,s*.17,.052,0,.07,.159,.18);
        if(id==="climber" || id==="reaper") lamp(0,.162);
        else box(trim,0,.206,0,.067,.099,.321);
        if(id==="flex") {
          box(dye,0,.003,.205,.325,.247,.043);
          box(rubber,0,.04,.232,.28,.059,.02);
          box(trim,0,.046,.244,.234,.012,.008);
          for(let i=-2;i<=2;i++) box(rubber,.035*i,-.064,.231,.014,.052,.012);
        }
    }
  });
  const harness = build((box,tube)=>{
    tube(trim,0,.121,0,.207,.092,.257);
    box(trim,-.156,.009,.207,.109,.264,.04,-.24);
    if(["shade","brute","hex","bandit","marksman"].includes(id)) {
      tube(trim,0,.18,0,.18,.09,.221);
      box(trim,.177,-.081,-.344,.127,.663,.052,.23);
    }
    if(["broker","shade","reaper"].includes(id)) {
      for(let i=0;i<(id==="broker"?4:2);i++){
        const side=id==="broker"?1:i*2-1;
        const x=side*(.139+i*.029);
        box(rubber,x,0,-.338,.05,.704,.052,-side*.39);
        box(trim,x+side*.155,.384,-.338,.055,.17,.06,-side*.39);
        if(id!=="broker") box(steel,x+side*.13,.3,-.338,.21,.03,.079,-side*.39);
      }
    } else if(id==="glider") {
      for(const s of [-1,1]) for(let i=0;i<3;i++)
        box(i===1?trim:dye,s*(.314+.066*i),.093-.06*i,-.282,.096,.76-.086*i,.148,-s*.55);
    } else if(["arc","void","frost","plague","flex"].includes(id)) {
      for(const s of [-1,1]){
        tube(rubber,s*.218,.084,-.285,.086,.51,.092);
        for(let i=0;i<4;i++) tube(trim,s*.218,.08+i*.073,-.285,.095,.037,.095);
        tube(steel,s*.218,.352,-.285,.041,.054,.074);
      }
    } else if(id==="leech"){
      box(0xe6ded0,0,0,-.367,.46,.41,.13);
      box(trim,0,0,-.44,.076,.25,.022);
      box(trim,0,0,-.44,.25,.076,.022);
    } else if(id==="climber"){
      for(let i=0;i<4;i++) tube(trim,.228,.04+i*.028,-.26,.138,.025,.138);
      box(steel,-.22,.11,-.298,.046,.725,.046,.28);
      box(trim,-.318,.452,-.298,.274,.055,.065,.28);
    } else {
      for(let i=0;i<5;i++){
        const x=.162-i*.071;
        tube(i%2?brass:trim,x,.007+x*.59,.214,.026,.123,.028);
      }
      box(trim,0,-.09,-.344,.286,.054,.048);
    }
  });
  const kit={helmet,harness};
  fieldKits.set(id,kit);
  return kit;
}

const accents:Record<string,number>={
  scout:0xe6782e, warden:0x9caec2, gambler:0xb32624, sparks:0xffbb46, broker:0x9bba73,
  hex:0xab3231, shade:0x89305f, leech:0xc42928, brute:0xe59a51, flex:0xee5526,
  sprint:0xf7deba, void:0xb08ed9, frost:0x63c7dd, plague:0xc7d74b, aegis:0xe4bd63,
  bandit:0xb53f29, glider:0xe8e2c8, marksman:0x788249, climber:0xffac27, reaper:0xd9d4bf, arc:0x4bdddb,
};

export function outfit(body: THREE.Object3D, boss: boolean, id="scout", hat=false): void {
  const chest = body.getObjectByName("Chest");
  const torso = chest ?? body.getObjectByName("Torso");
  if (!torso) return;
  const head = body.getObjectByName("Head");
  const heavy = boss || ["warden","aegis","brute","flex","climber"].includes(id);
  const hazmat = boss || ["plague","leech","frost","void","reaper","hex"].includes(id);
  if (chest) {
    const width=boss ? 1 : builds[id]?.shoulders ?? 1;
    mount(chest,carrier).scale.set(width,1,1+(width-1)*.55);
    if (heavy) for(const side of ["Left","Right"]) {
      const arm=body.getObjectByName(side+"UpperArm");
      if (arm) mount(arm,pauldron).scale.setScalar(boss ? 1 : builds[id].muscle);
    }
    if (head && id==="reaper" && !boss) mount(head,halfMask);
    else if (head && (boss || id==="plague")) {
      const respirator=mount(head,mask);
      respirator.scale.setScalar(.29);
      respirator.position.set(0,-.058,boss ? -.017 : .02);
    }
    if (hazmat) {
      const pack=mount(chest,tanks);
      pack.scale.setScalar(boss ? .48 : .34);
      pack.position.set(0,-.26,-.13);
    }
  }
  if (boss) return;
  if (chest && head && uniformColors[id]) {
    const kit=fieldKit(id);
    mount(chest,kit.harness).scale.set(builds[id].shoulders,1,1+(builds[id].shoulders-1)*.55);
    if (!hat) mount(head,kit.helmet).name="IssueHelmet";
  }
  if (!hazmat) {
    const pack = mount(torso, radio);
    pack.scale.setScalar(.8);
    pack.position.set(0,-.028,.018);
  }
  const weapon = mount(body, carbine);
  weapon.visible = false;
  weapon.scale.setScalar(1/body.scale.x);
  weapons.set(body, weapon);
}

const launch = new Set(["fireball", "rocket", "cone", "singularity", "broadcaster", "horizon"]);
const guns = new Set(["carbine", "revolver", "sniper", "shotgun", "bone", "beam", "thunderhead", "patientZero", "reaper"]);
const axis = new THREE.Vector3(0,1,0);
const center = new THREE.Vector3(), offset = new THREE.Vector3(), delta = new THREE.Vector3();

export function updateGear(rig: Operator, g: GameState, dt: number) {
  const { body, right, left, muzzle } = rig;
  const weapon = weapons.get(body);
  const primary = g.weapons[0];
  const flare = launch.has(primary?.id);
  const armed = flare || guns.has(primary?.id);
  const recoil = rig.pose(g, dt, armed);
  if (!weapon) return;
  weapon.visible = armed;
  if (!armed) return;
  weapon.geometry = flare ? launchers[primary.level >= 6 ? 2 : primary.level >= 3 ? 1 : 0] : carbine;
  grip.setFromAxisAngle(axis,rig.aim);
  right.upper.getWorldPosition(right.root);
  left.upper.getWorldPosition(left.root);
  center.lerpVectors(right.root,left.root,.5);
  const kick = flare ? .082 : primary.id === "shotgun" ? .094 : primary.id === "sniper" ? .07 : .044;
  right.goal.set(-.075,-.10+.035*recoil,.27-kick*recoil).applyQuaternion(grip).add(center);
  offset.set(0,0,.18).applyQuaternion(grip);
  // Keep the entire rigid grip pair inside both arms' reach.
  for (let i=0;i<3;i++) {
    delta.subVectors(right.goal,right.root).clampLength(0,right.a+right.b-.008);
    right.goal.copy(right.root).add(delta);
    delta.copy(right.goal).add(offset).sub(left.root).clampLength(0,left.a+left.b-.008);
    right.goal.copy(left.root).add(delta).sub(offset);
  }
  left.goal.copy(right.goal).add(offset);
  right.pole.set(-.65,-1,-.25).applyQuaternion(grip);
  left.pole.set(.65,-1,-.25).applyQuaternion(grip);
  right.solve();
  left.solve();
  weapon.position.copy(body.worldToLocal(center.copy(right.goal)));
  body.getWorldQuaternion(weapon.quaternion).invert().multiply(grip);
  muzzle.set(0,flare ? .12 : .093,flare ? .69 : .7155);
  return weapon.localToWorld(muzzle);
}

const headgear = new Map<string, THREE.BufferGeometry>();

export function makeHat({id,color}: {id:string; color:number}) {
  let geometry=headgear.get(id);
  if (!geometry) {
    geometry=build((box,tube)=>{
      const band=0x303738, light=0xe5e3d2, red=0xc83722;
      const brim=(radius:number)=>tube(color,0,.156,0,radius,.026,radius);
      const cap=()=>tube(color,0,.202,0,.133,.125,.203);
      if(id.startsWith("frog")) {
        cap();
        for(const d of [-1,1]){
          tube(color,d*.093,.272,.08,.063,.078,.063,Math.PI/2);
          tube(light,d*.093,.272,.124,.044,.019,.044,Math.PI/2);
          tube(band,d*.093,.272,.136,.021,.014,.021,Math.PI/2);
        }
      } else if(id==="santa" || id==="magic") {
        tube(color,0,.29,0,.02,.28,.19);
        tube(id==="santa"?light:band,0,.164,0,.193,.065,.204);
        if(id==="magic") brim(.28);
        else tube(light,0,.44,0,.045,.072,.054);
      } else if(id==="crown") {
        brim(.206);
        tube(color,0,.205,0,.195,.093,.19);
        for(let i=0;i<8;i++){
          const a=i*Math.PI/4;
          tube(color,Math.sin(a)*.177,.30,Math.cos(a)*.177,.013,.124,.06);
        }
        box(red,0,.21,.19,.05,.05,.025,.78);
      } else if(id==="shades" || id==="headset"){
        for(const d of [-1,1]){
          if(id==="shades"){
            box(band,d*.085,.054,.207,.158,.099,.034);
            box(0x446570,d*.085,.054,.227,.128,.071,.016);
            box(band,d*.164,.08,.105,.018,.022,.21);
          } else {
            box(band,d*.18,.12,0,.034,.26,.073);
            box(steel,d*.196,.037,0,.069,.154,.15);
          }
        }
        if(id==="shades") box(band,0,.065,.21,.055,.022,.02);
        else box(band,0,.245,0,.39,.035,.075);
      } else if(id==="micro"){
        box(color,0,.192,0,.46,.226,.39);
        box(band,-.044,.194,.201,.313,.165,.027);
        for(let j=0;j<3;j++) box(j?light:red,.151,.142+.05*j,.21,.057,.032,.024);
      } else if(id==="clown"){
        cap();
        for(let i=-3;i<=3;i++) tube(i%2?color:0xaf387e,.205*Math.sin(i*.52),.145+.095*Math.cos(i*.52),0,.082,.217,.092,Math.PI/2);
      } else if(id==="headpot"){
        tube(color,0,.22,0,.18,.16,.205);
        tube(band,0,.15,0,.208,.032,.208);
        box(band,.269,.18,0,.21,.036,.07);
      } else if(id==="pilot"||id==="iron"||id==="kevin"||id==="cheesy"){
        cap();
        if(id==="kevin") box(color,0,.155,.191,.29,.03,.19);
        if(id==="cheesy") for(let i=-1;i<=1;i++) tube(0x996225,i*.079,.196,.156,.026,.043,.026,Math.PI/2);
        if(id==="pilot"||id==="iron"){
          for(const d of [-1,1]) box(band,d*.165,.092,0,.055,.15,.19);
          box(id==="iron"?steel:brass,0,.19,.182,.062,.059,.02);
        }
      } else {
        const height=id==="longhat"?.334:id==="tophat"?.237:.125;
        brim(id==="sheriff"?.312:.245);
        tube(color,0,.16+height/2,0,id.startsWith("shady")?.124:.17,height,.171);
        tube(band,0,.201,0,.174,.046,.179);
        box(brass,0,.201,.178,.057,.041,.018);
      }
    });
    headgear.set(id,geometry);
  }
  return new THREE.Mesh(geometry,new THREE.MeshStandardMaterial({vertexColors:true,roughness:.72}));
}
