import * as THREE from "three";
import { MeshStandardNodeMaterial, type MeshLambertNodeMaterial, type Node } from "three/webgpu";
import { normalWorld, positionWorld, vec3 } from "three/tsl";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { Sculpt, lit, weathered } from "./sculpt";
import { hangHeight, lineHeight, zips, type Device } from "./sim/expedition";
import { localLight, localReflection } from "./local-light";

const iron=0x293640, paint=0xbd5328, zinc=0x99a8a6, lamp=0x91f5ff, black=0x111921, yellow=0xffbc38;

export function machine(system:Device["system"]) {
  const s=new Sculpt();
  if (system==="breach" || system==="tunnel") {
    const sealed=system==="breach";
    s.tube(iron,0,.12,0,1.65,1.77,.24).tube(sealed?zinc:black,0,.25,0,1.37,1.37,.05)
      .ring(sealed?yellow:lamp,0,.29,0,1.44,.055,{tilt:Math.PI/2,glow:1.6});
    for(const d of [-1,1]) {
      if(sealed) s.bar(paint,[-.84,.32,d*.84],[.84,.32,-d*.84],.13);
      else s.box(zinc,d*.46,.52,.95,.1,.76,.1);
    }
    if(sealed) s.box(black,0,.5,0,.55,.3,.38).box(0xff3516,0,.66,0,.36,.04,.16,{glow:3});
    else s.box(yellow,0,.87,.95,1,.1,.1);
    return s;
  }
  if (system==="fuel") {
    s.tube(0x9a2316,0,.62,0,.47,.47,1.21);
    for(const y of [.05,.4,.86,1.21]) s.tube(iron,0,y,0,.49,.49,.065);
    return s.tube(yellow,0,.63,0,.48,.48,.14).tube(black,.23,1.26,0,.09,.09,.06);
  }
  if (system==="launch" || system==="line") {
    s.tube(black,0,.1,0,1.45,1.55,.2).tube(iron,0,.21,0,1.22,1.3,.07)
      .ring(lamp,0,.25,0,1.25,.04,{tilt:Math.PI/2,glow:1.6});
    for(const z of [-.6,0,.6]) for(const d of [-1,1])
      s.bar(system==="launch"?yellow:lamp,[d*.58,.27,z-.2],[0,.27,z+.14],.13,1.2);
    return s;
  }
  if(system==="coil") {
    s.taper(iron,0,0,0,[1.45,1.45],[.8,.8],.64).tube(zinc,0,1.38,0,.18,.18,1.65);
    for(let i=0;i<6;i++) s.tube(i%2?lamp:iron,0,.77+i*.2,0,.39,.39,.105,{glow:i%2?1:0});
    return s.ball(zinc,0,2.1,0,.38);
  }
  if(system==="lift") {
    s.box(iron,0,.12,0,4,.24,3.8).box(black,0,1.9,1.65,3.9,3.8,.4);
    for(const d of [-1,1]) {
      s.box(zinc,d*.78,1.74,1.39,1.51,3.22,.15).box(paint,d*1.83,1.94,1.22,.43,3.8,.72);
      for(let j=0;j<7;j++) s.box(iron,d*.76,1.28+j*.15,1.28,1.26,.05,.1);
      s.box(yellow,d*1.6,.25,0,.14,.05,3.6);
    }
    return s.box(iron,0,3.76,1.18,4.24,.6,.87).box(lamp,0,3.74,.72,2.25,.13,.06,{glow:2});
  }
  s.taper(iron,0,0,0,[1.65,1.04],[1.4,.85],.42).box(system==="cache"?yellow:paint,0,1.25,0,1.3,1.75,.78)
    .box(black,0,1.53,-.42,1.08,.88,.13).box(lamp,0,1.84,-.51,.85,.075,.05,{glow:2});
  for(const x of [-.34,0,.34]) s.box(zinc,x,1.42,-.53,.18,.38,.07).box(iron,x,1.46,-.61,.12,.17,.18);
  for(const d of [-1,1]) s.tube(iron,d*.7,1.1,0,.08,.08,2.2);
  return s.box(iron,0,2.2,0,1.64,.18,1.1).tube(yellow,0,2.44,0,.13,.14,.32,{glow:1.7});
}

export function cable(height:(z:number)=>number) {
  return cables((x,z)=>height(z))[0];
}

export function cables(height:(x:number,z:number)=>number) {
  return zips.map((zip, index) => {
    const s=new Sculpt();
    const ground=(x:number,z:number)=>height(x,z);
    for (const [x,z] of [[zip.ax,zip.az],[zip.bx,zip.bz]] as const) {
      const top=index===0 ? lineHeight((zz)=>height(0,zz), z) : hangHeight(ground, x, z);
      for(const side of [-1,1]) {
        const ox = zip.ax===zip.bx ? side*1.6 : 0;
        const oz = zip.az===zip.bz ? side*1.6 : 0;
        s.bar(iron,[x+ox,height(x,z)-.4,z+oz],[x+ox,top,z+oz],.22);
        s.bar(zinc,[x+ox*.55,height(x,z)+1.4,z+oz*.55],[x+ox,top-1.2,z+oz],.1);
        s.bar(yellow,[x+ox,top-1.6,z+oz],[x,top,z],.12);
        s.box(iron,x+ox,height(x,z)+.55,z+oz,.42,1.15,.42);
      }
      s.box(iron,x,top,z, zip.ax===zip.bx ? 4.1 : .48,.28, zip.az===zip.bz ? 4.1 : .48).box(lamp,x,top+.16,z,2,.08,.32,{glow:1});
    }
    const a=index===0 ? lineHeight((zz)=>height(0,zz), zip.az) : hangHeight(ground, zip.ax, zip.az);
    const b=index===0 ? lineHeight((zz)=>height(0,zz), zip.bz) : hangHeight(ground, zip.bx, zip.bz);
    const steps = 8;
    for (let i = 0; i < steps; i++) {
      const t0 = i / steps, t1 = (i + 1) / steps;
      const sag = (t: number) => Math.sin(t * Math.PI) * (index === 0 ? .28 : .7);
      const point = (t: number, drop: number): [number, number, number] => [
        zip.ax + (zip.bx - zip.ax) * t,
        a + (b - a) * t - sag(t) - drop,
        zip.az + (zip.bz - zip.az) * t,
      ];
      s.bar(black, point(t0, 0), point(t1, 0), .42);
      s.bar(0xe2d2a0, point(t0, .28), point(t1, .28), .16);
    }
    const mesh=new THREE.Mesh(s.build(),lit);
    mesh.userData.camSkip=true;
    return mesh;
  });
}

let labEquipment: THREE.BufferGeometry | undefined;
let vatGlass: THREE.BufferGeometry | undefined;
let vatMaterial: MeshStandardNodeMaterial | undefined;
let labMaterial: MeshLambertNodeMaterial | undefined;

function labSurface() {
  if (!labMaterial) {
    labMaterial = weathered().clone();
    const light = localLight(true).rgb.mul(positionWorld.y.mul(.14).oneMinus().saturate());
    const base = labMaterial.colorNode as Node<"vec3">;
    labMaterial.emissiveNode = (labMaterial.emissiveNode as Node<"vec3">).add(base.sqrt().mul(light).mul(.63));
  }
  return labMaterial;
}

export function labDress() {
  if (!labEquipment) {
    const s=new Sculpt();
    // Portrait vault FOV clips past |x|≈3.2 at this depth, so the vats sit on the locker lane edge.
    for(const side of [-1,1]) {
      const x=side*3.15,z=side<0?9.6:8.9;
      s.box(iron,x,.18,z,2.35,.36,2.05)
        .tube(0x1f6a68,x,2.25,z,1.12,1.12,3.85,{},16)
        .tube(black,x,4.28,z,1.28,1.28,.38,{},16);
      for(const y of [.52,.84,3.78,4.08]) s.tube(zinc,x,y,z,1.22,1.22,.12,{},16);
      for(const d of [-1,1]) {
        s.box(iron,x+d*.78,2.25,z-.88,.22,2.95,.24)
          .box(0x7eefe0,x+d*.78,2.25,z-1.02,.08,2.55,.04,{glow:1.35});
      }
      if (side<0) {
        s.box(0x102226,x,2.2,z-1.08,1.15,1.7,.08);
        s.box(0x9ad8d0,x+.15,2.55,z-1.18,1.55,.06,1.85,{tilt:.42,yaw:.18});
        s.bar(0xd7fff6,[x-.7,3.3,z-1.2],[x+.55,1.35,z-1.22],.035,1.4);
        s.bar(0xd7fff6,[x+.4,3.5,z-1.18],[x-.2,2.1,z-1.24],.03,1.2);
        s.box(0x6aa098,x-.35,.14,z-1.85,1.25,.05,.85,{yaw:.35});
        s.box(0x8ec8c0,x+.55,.1,z-2.15,.7,.04,.55,{tilt:.2,yaw:-.4});
        s.ball(0x243028,x,2.62,z-.55,.34,[.95,1.2,.8])
          .taper(0x243028,x,1.42,z-.42,[.86,.5],[.62,.4],1.05)
          .ball(0xff4a21,x-.1,2.72,z-.78,.07,[1,1,1],{glow:3.2})
          .ball(0xff4a21,x+.11,2.72,z-.78,.07,[1,1,1],{glow:3.2});
      } else {
        s.box(black,x,2.15,z-1.16,1.05,1.5,.26)
        vatGlass = new THREE.BoxGeometry(.82, .5, .04).translate(x, 2.4, z - 1.3);
        vatMaterial = new MeshStandardNodeMaterial({ color: 0x287a75, roughness: .28, metalness: .28 });
        vatMaterial.emissiveNode = localReflection(true, normalWorld, 1.25).mul(vec3(.38, .62, .60)).add(vec3(.013, .063, .056));
        s.bar(0xd7fff6,[x-.55,3.2,z-1.18],[x+.5,1.5,z-1.2],.03,1.1);
      }
      s.bar(iron,[x,4.35,z],[x,5.2,z],.28).bar(iron,[x,5.1,z],[side*14.9,5.1,z],.28);
      s.ball(0xff3a1c,x,4.95,z-1.22,.18,[1,1,1],{glow:3.6});
      s.ball(0xff4a28,side*5.4,3.4,4.2,.22,[1,1,1],{glow:2.8});
    }
    s.ball(0x1f8f84,-1.8,.05,7.4,1.15,[1.45,.045,1.05],{glow:.38})
      .ball(0x18786f,1.5,.05,6.8,.95,[1.35,.04,.95],{glow:.32})
      .ball(0x2aa898,-2.3,.05,8.6,.8,[1.25,.04,.85],{glow:.28});
    s.box(0x6a1418,0,.04,1.2,1.15,.04,11.4)
      .ball(0x8a1c22,-1.4,.05,-1.6,.8,[1.5,.05,.8])
      .ball(0x6a1418,1.6,.05,3.4,.7,[1.3,.05,.7]);
    for (const [x,z,yaw] of [[-2.4,2.4,.4],[-1.9,4.8,-.3],[2.3,3.3,.55],[2.6,5.6,-.2],[-2.1,-1.6,.2],[2.4,-.7,-.45]] as const) {
      s.box(0x8ec8c0,x,.08,z,1.05,.04,.38,{yaw,tilt:.08});
      s.box(0x5a9088,x+.35,.1,z+.22,.62,.03,.24,{yaw:yaw+.5});
    }
    for (const [x,z] of [[-2.7,3.6],[2.8,3.8],[-2.9,-2.4],[2.9,-2.0]] as const) {
      s.box(0x6a5a38,x,.32,z,1.15,.58,1.05,{yaw:.2});
      s.box(0x2c3336,x,.64,z,1.2,.08,1.1);
    }
    for (const z of [3.2, 6.4, 9.4]) s.bar(iron,[-3.4,5.35,z],[3.4,5.18,z+.35],.07);
    labEquipment=s.build();
  }
  const tank = new THREE.Mesh(labEquipment, labSurface());
  tank.add(new THREE.Mesh(vatGlass, vatMaterial));
  return tank;
}

function chamber(s:Sculpt,x:number,index:number) {
  const breached=index===1, warning=0xff4a21;
  const light=breached?warning:0x61edda;
  s.box(black,x,2.77,-.49,3.54,3.29,.21)
    .box(breached?0x632820:0x186d73,x,2.75,-.61,3.26,2.96,.07,{glow:.44});
  for (const d of [-1,1]) {
    const a=x+d*1.53;
    s.box(iron,a,2.76,-.77,.27,3.16,.41)
      .box(light,a,2.76,-1,.076,2.78,.045,{glow:1.75})
      .tube(black,x+d*1.92,2.95,-.65,.108,.108,5.72,{},6);
    for(const y of [1.32,2.76,4.14]) s.box(zinc,a,y,-.97,.41,.13,.17);
    for (let j=0;j<5;j++) s.box(iron,x+d*1.05,1.9+j*.42,-.68,.54,.045,.055);
    s.bar(black,[x+d*.94,4.22,-.92],[x+d*.68,3.51,-.89],.083);
    s.bar(black,[x+d*.68,3.51,-.89],[x+d*.29,breached?3.14:3.26,-.96],.08);
    if(breached) {
      s.bar(zinc,[a,3.88,-1],[a-d*.62,3.52,-1],.064);
      s.bar(zinc,[a-d*.62,3.52,-1],[a-d*.94,3.64,-1],.052);
      for(let j=0;j<4;j++) s.box(0x631c16,x+d*(.18+j*.24),1.25-j*.074,-1.18,.16,.53+j*.19,.07);
    }
  }
  if(!breached) {
    const body=0x10232b, rim=0x265059, lean=index%2?.13:-.11;
    s.ball(body,x+lean,3.57,-.93,.245,[.91,1.17,.92],{roll:-lean},7)
      .tube(body,x,3.3,-.93,.14,.18,.28,{},6)
      .taper(body,x,2.48,-.92,[.43,.34],[.87,.47],.79)
      .ball(body,x,2.48,-.89,.31,[1,.91,.72],{},6);
    if(index===0) {
      s.ball(body,x-.25,3.18,-.93,.305,[1.32,1,.96],{},7)
        .ball(body,x+.29,3.16,-.93,.27,[1.25,1,1],{},7);
      for(let j=0;j<3;j++) s.bar(rim,[x-.4,3.13-j*.14,-1.16],[x+.23,3.04-j*.14,-1.16],.062);
    }
    for(const d of [-1,1]) {
      const knee=x+d*.23+lean;
      const reach=index===-1 && d===1;
      const elbowY=reach?3.13:2.77, handY=reach?3.55:2.33, handX=x+d*(reach?.95:.62)+lean;
      s.bar(body,[x+d*.34,3.15,-.91],[x+d*.61,elbowY,-.93],index===0?.266:.205)
        .bar(body,[x+d*.61,elbowY,-.93],[handX,handY,-1],.146)
        .ball(body,handX,handY,-1.05,.116,[1,1.3,.77],{},5)
        .bar(body,[x+d*.135,2.43,-.93],[knee,1.98,-1.05],.225)
        .bar(body,[knee,1.98,-1.05],[x+d*.16,1.45,-.91],.157)
        .box(rim,x+d*.61,elbowY,-.95,.23,.09,.21)
        .box(warning,x+lean+d*.084,3.58,-1.15,.064,.04,.034,{glow:2});
    }
    s.box(rim,x,3.01,-1.15,.68,.12,.07);
  }
  for(const y of [1.18,4.32]) {
    s.box(black,x,y,-.88,3.64,.33,.51).box(iron,x,y,-1.16,3.3,.24,.085);
    for(let j=-3;j<=3;j++) s.box(j===0?light:zinc,x+j*.39,y,-1.22,.23,.08,.05,{glow:j===0?1.5:0});
  }
  s.box(black,x,4.96,-.48,2.27,.53,.42)
    .box(light,x,4.95,-.71,1.95,.18,.08,{glow:1.5});
}

function hose(s:Sculpt, points:number[][], radius=.055) {
  const curve=new THREE.CatmullRomCurve3(points.map(([x,y,z])=>new THREE.Vector3(x,y,z)));
  s.add(new THREE.TubeGeometry(curve,points.length*4,radius,6),black);
}

function breach(s:Sculpt) {
  const x=4.5, mint=0x9dffea, red=0x91352a;
  s.box(0x243b3d,x,2.5,-.13,4.4,5,.24);
  for(const y of [.53,4.67]) {
    s.tube(iron,x,y,.21,1.66,1.72,1.04,{},24);
    for(const dy of [-.42,.42]) s.tube(black,x,y+dy,.21,1.76,1.76,.13,{},24);
    s.tube(0x85908a,x,y,.21,1.74,1.74,.61,{},24);
    for(const d of [-1,1]) {
      s.box(black,x+d*.94,y,-1.23,.56,.45,.2,{yaw:-d*.52});
      for(let j=-1;j<=1;j++) s.box(iron,x+d*.94,y+j*.12,-1.26,.53,.06,.24,{yaw:-d*.52});
    }
  }
  s.tube(0x103538,x,2.6,.6,1.48,1.48,3.2,{},24);
  for(const y of [1.08,4.11]) s.tube(mint,x,y,.21,1.49,1.49,.07,{glow:1.6},24);
  const lip=[1.11,1.43,1.61,1.34,2.06,1.52,1.17,1.42,1.09,1.76,1.27,1.18,1.12];
  const crack=[1.11,1.43,1.61,2.24,2.59,2.72,2.33,2.87,3.27,3.08,2.61,1.18,1.12];
  const point=(i:number,y:number):[number,number,number]=>{
    const a=(i-6)*Math.PI/12;
    return [x+1.5*Math.sin(a),y,.21-1.5*Math.cos(a)];
  };
  for(let i=0;i<12;i++) {
    for(const upper of [false,true]) {
      const edge=upper?crack:lip;
      const a=point(i,edge[i]), b=point(i+1,edge[i+1]);
      const pane=new THREE.BufferGeometry();
      const y=upper?4.1:1.08;
      pane.setAttribute("position",new THREE.Float32BufferAttribute([...a,...b,...point(i,y),...point(i+1,y)],3));
      pane.setIndex(upper?[0,2,1,1,2,3]:[0,1,2,1,3,2]);
      pane.computeVertexNormals();
      s.add(pane,[0x418981,0x59ada0,0x367872,0x428f84][i%4],undefined,{glow:.39});
      s.bar(mint,a,b,.032,1.75);
    }
  }
  for(const [a,b,c] of [[4,3.17,2],[8,3.69,9],[6,2.98,7]]) {
    s.bar(mint,point(a,crack[a]),point(a-.62,b),.023,1)
      .bar(mint,point(a-.62,b),point(c,4.08),.018,1);
  }
  for(const d of [-1,1]) {
    hose(s,[[x+d*.7,4.19,-.74],[x+d*.52,3.27,-.98],[x+d*.13,2.9,-1],[x+d*.44,2.3,-1]]);
    hose(s,[[x+d*1.72,5.9,-1],[x+d*1.4,4.5,-1.4],[x+d*1.82,1.2,-1.1],[x+d*1.8,.08,-1.45],[x+d*1.1,.07,-1.72]]);
  }
  for(let i=0;i<5;i++) {
    const dx=.18*i-.18;
    s.bar(i%2?mint:0x50cbbb,[x+dx,1.16,-1.28],[x+dx,1,-1.62],.13,.8)
      .bar(i%2?mint:0x50cbbb,[x+dx,1,-1.62],[x+dx+.08,.01,-1.77],i%2?.055:.12,.8);
  }
  s.box(black,0,2.42,-.22,4.62,4.89,.23)
    .box(0x263336,0,2.04,-.35,3.54,4.08,.04)
    .box(0x172125,0,1.81,-.38,2.86,3.62,.04)
    .box(0x354447,0,1.49,-.41,2.37,2.98,.04)
    .box(0x131d20,0,1.31,-.44,2.06,2.62,.04);
  for(const [y,w] of [[3.8,.91],[2.8,.53]]) s.box(0xc0e4dd,0,y,-.47,w,.06,.04,{glow:.94});
  for(const d of [-1,1]) {
    s.box(iron,d*2.15,2.36,-.48,.45,4.74,.56)
      .box(red,d*1.93,2.24,-.56,.14,4.48,.41)
      .bar(iron,[d*2.14,4.04,-.55],[d*1.46,4.77,-.55],.53);
    for(let i=0;i<6;i++) s.box(black,d*2.15,.42+i*.68,-.78,.11,.11,.04);
  }
  s.box(iron,0,4.77,-.5,3.18,.45,.58).box(0xd8fff5,0,4.45,-.58,1.35,.09,.16,{glow:2.5});
  const door=new Sculpt().box(0x46231f,0,0,0,2.02,4.2,.26).box(red,0,0,-.16,1.84,4,.1);
  for(const d of [-1,1]) {
    door.box(0x622925,.83*d,0,-.23,.13,4.16,.13);
    for(let j=0;j<6;j++) door.box(black,.83*d,j*.7-1.8,-.3,.085,.085,.07);
  }
  for(const y of [-1.76,.19,1.76]) door.box(0x692c25,0,y,-.25,1.79,.15,.13);
  for(let j=0;j<4;j++) door.box(0xe4a745,-.43,j*.41-1.41,-.225,.57,.21,.03,{roll:-.6});
  const slab=door.build(0).rotateZ(.14).rotateY(-.33).translate(-1.92,2.13,-.98);
  s.box(0x57635e,-4.59,2.84,-.09,4.37,5.51,.34)
    .box(iron,-4.62,.31,-.27,4.36,.62,.2)
    .box(black,-5.62,2.61,-.3,1.41,1.94,.18);
  for(let j=0;j<10;j++) s.box(0x46514f,-5.62,1.82+j*.17,-.42,1.3,.084,.11);
  for(let i=0;i<3;i++) s.tube(black,-3.52-i*.22,4.02,-.37,.045,.045,3.53);
  s.box(iron,-3.52,3.85,-.37,.48,.86,.54)
    .box(0xff431d,-3.52,3.85,-.67,.31,.52,.21,{glow:3})
    .box(iron,-3.73,2.08,-.42,.84,.99,.38)
    .box(0x70766e,-3.73,2.08,-.63,.69,.86,.09)
    .box(black,-3.73,2.24,-.7,.45,.24,.1)
    .box(0xff5124,-3.73,2.24,-.76,.23,.065,.03,{glow:2});
  hose(s,[[-3.73,1.61,-.42],[-3.73,.27,-.53],[-4,.07,-.92],[-4.45,.07,-.88],[-4.64,.07,-.35]]);
  return slab;
}

let lab:THREE.BufferGeometry[];
export function labWalls() {
  lab ??= [true,false].map(front=>{
    const s=new Sculpt().box(iron,0,3,.6,33,6,1).box(black,0,5.9,0,33,.6,1.8);
    for(let i=-3;i<=3;i++) {
      const x=i*4.5;
      if(front && Math.abs(i)<=1) continue;
      s.box(0x768886,x,2.8,0,4.4,5.4,.35).box(black,x,2.75,-.22,3.8,3.5,.22)
        .box(0x184854,x,2.8,-.35,3.55,3.1,.1).box(lamp,x,4.68,-.46,3.1,.09,.12,{glow:2})
        .box(paint,x,.73,-.28,4.4,.35,.2);
      if (Math.abs(i)<=1) {
        chamber(s,x,i);
        continue;
      }
      for(const d of [-1,1]) s.tube(iron,x+d*2.08,2.8,-.36,.15,.15,5.6)
        .tube(0x4f9089,x+d*.96,2.74,-.45,.49,.49,2.5).tube(zinc,x+d*.96,1.5,-.45,.54,.54,.32)
        .tube(zinc,x+d*.96,4,-.45,.54,.54,.32);
    }
    if(!front) return s.build();
    const slab=breach(s);
    return mergeGeometries([s.build(),slab]);
  });
  return [0,1,2,3].map(i=>{
    const mesh=new THREE.Mesh(lab[i===0?0:1],labSurface()),a=i*Math.PI/2;
    mesh.rotation.y=a;
    mesh.position.set(16.2*Math.sin(a),0,16.2*Math.cos(a));
    mesh.userData.wall=new THREE.Plane(new THREE.Vector3(-Math.sin(a),0,-Math.cos(a)),17);
    return mesh;
  });
}

let walkway:THREE.BufferGeometry;
export function skybridge() {
  if(!walkway) {
    const s=new Sculpt();
    const length=Math.hypot(15.5,2.85);
    const orange=0xe36c2e, bay=length/6;
    for(let i=0;i<24;i++) {
      const x=length*((i+.5)/24-.5);
      s.box(i%2?0x535f64:0x626e70,x,-.095,0,length/24-.018,.19,3.3);
      for(const d of [-1,1]) s.box(yellow,x,.015,1.44*d,.48,.03,.11);
    }
    for(const d of [-1,1]) {
      const z=1.6*d;
      for(const y of [.5,.99]) s.box(y===.99?orange:iron,0,y,z,length,.07,.07);
      for(const y of [-.09,-1.47]) {
        s.box(0x6a3625,0,y,z,length,.24,.31)
          .box(orange,0,y,z+d*.16,length,.22,.07);
      }
      for(let i=0;i<=6;i++) {
        const x=i*bay-length/2;
        s.box(orange,x,-.77,z,.21,1.43,.25)
          .box(iron,x,.47,z,.076,1.05,.076);
        for(const y of [-.14,-1.41]) {
          s.box(paint,x,y,z+d*.2,.36,.33,.06);
          for(const dx of [-.1,.1]) s.box(iron,x+dx,y,z+d*.24,.054,.054,.04);
        }
        if(i===6) break;
        s.box(iron,x+bay*.5,.47,z,.057,1.05,.057);
        s.bar(orange,[x,i%2?-.12:-1.43,z],[x+bay,i%2?-1.43:-.12,z],.21);
        if(i===0 || i===5) {
          s.box(black,x+bay/2,-1.62,z,.91,.2,.39)
            .box(0xffcc79,x+bay/2,-1.7,z,.72,.11,.41,{glow:3});
        }
      }
      hose(s,[[-3.4,-1.46,z],[-2.2,-2.04,z],[-1.2,-1.93,z],[-.35,-1.41,z]],.042);
    }
    walkway=s.build(0);
  }
  const span=new THREE.Mesh(walkway,weathered());
  span.position.set(-79.75,5.075,32);
  span.rotation.z=Math.atan2(2.85,15.5);
  span.userData.overhead=true;
  return span;
}

export function fieldTin(silver:boolean) {
  const panel=silver?0x8097a0:0x62694a;
  const s=new Sculpt().box(panel,0,.25,0,.77,.48,.48).box(iron,0,.48,0,.84,.09,.55)
    .box(black,0,.54,0,.38,.065,.09).box(yellow,0,.27,-.245,.36,.13,.025);
  for(const x of [-.31,.31]) s.box(iron,x,.28,0,.07,.53,.55).box(zinc,x,.4,-.29,.1,.13,.04);
  return s.box(silver?lamp:yellow,0,.534,0,.15,.02,.51,{glow:silver?1:.1});
}

const passages=new Map<number,THREE.BufferGeometry[]>();
export function underpass(seed:number) {
  const variant=seed%2;
  let pieces=passages.get(variant);
  if(!pieces){
    const deck=new Sculpt().box(iron,0,4.2,0,14,.4,10.8);
    const walls=new Sculpt();
    for(const d of [-1,1]) {
      walls.box(0x596668,0,2,d*5.1,14,4.1,1.1).box(paint,0,1.3,d*4.52,14,.34,.12);
      for(const x of [-6.6,-3.3,0,3.3,6.6]) {
        walls.box(iron,x,2,d*4.45,.42,4,.37).box(yellow,x,1,d*4.23,.29,1.7,.07);
        deck.box(zinc,x,3.88,0,.33,.32,9);
        deck.box(lamp,x,3.7,0,.2,.08,2,{glow:1.9});
      }
      for(let j=0;j<4;j++) walls.bar(j===0?paint:iron,[-7,2.52+j*.31,d*4.21],[7,2.52+j*.31,d*4.21],.17);
      deck.box(paint,0,4.43,d*4.9,14,.09,.34);
      deck.box(black,d*7,4.05,0,.18,.72,10.75);
      for(let k=-6;k<=6;k++) deck.box(yellow,d*7.11,4.05,k*.76,.06,.65,.36,{tilt:.46});
    }
    const side=variant?1:-1;
    for(const x of [-5,5]) deck.box(iron,x,5,side*4.8,.14,1.2,.14);
    deck.box(yellow,0,5.55,side*4.8,10,.11,.14);
    pieces=[walls.build(),deck.build()];
    passages.set(variant,pieces);
  }
  return pieces.map((geometry,i)=>{
    const mesh=new THREE.Mesh(geometry,lit);
    mesh.position.x=55;
    mesh.userData.overhead=i===1;
    return mesh;
  });
}

export function carriage() {
  const s=new Sculpt().box(paint,0,.03,0,.34,.23,.7).box(black,0,-.12,0,.26,.12,.43);
  for(const z of [-.22,.22]) s.tube(zinc,0,.09,z,.13,.13,.39,{roll:Math.PI/2});
  s.box(lamp,0,.03,-.36,.18,.06,.025,{glow:1.6});
  const trolley=new THREE.Mesh(s.build(0),lit);
  const tether=new THREE.Mesh(new THREE.CylinderGeometry(.026,.026,1,6).translate(0,-.5,0),new THREE.MeshBasicMaterial({color:yellow}));
  trolley.add(tether);
  return {trolley,tether};
}

export function labMarkings(c: CanvasRenderingContext2D) {
  c.save();
  c.lineWidth=.085;
  c.lineCap="square";
  c.strokeStyle="#d7994a";
  c.strokeRect(-13.8,-13.8,27.6,27.6);
  for(const side of [-1,1]) {
    c.fillStyle="#08161fc9";
    c.fillRect(side*4-1.6,4.4,3.2,3.2);
    c.strokeStyle="#82e2dd";
    c.strokeRect(side*4-1.6,4.4,3.2,3.2);
    c.beginPath();
    c.moveTo(side*.9,-10);
    c.lineTo(side*.9,2);
    c.lineTo(side*4,4.4);
    c.stroke();
    c.fillStyle="#faaf46";
    for(let i=0;i<15;i++) c.fillRect(side*1.65,2.4+i*.52,.24,.31);
  }
  for(const [x,z,r,color] of [[4.5,14,6,"#57ffc9"],[-3.2,14.4,5,"#ff401d"],[0,11.9,3,"#d1fff5"]] as const) {
    const light=c.createRadialGradient(x,z,0,x,z,r);
    light.addColorStop(0,color+"a6");
    light.addColorStop(1,color+"00");
    c.fillStyle=light;
    c.fillRect(x-r,z-r,r*2,r*2);
  }
  c.save();
  c.translate(4.5,14.5);
  c.fillStyle="#489f94dc";
  c.strokeStyle="#95ffe4";
  c.lineWidth=.035;
  c.beginPath();
  c.moveTo(-1.35,.4);
  for(const [x,z] of [[-1.6,-.6],[-.95,-1],[-1.08,-1.5],[-2,-1.8],[-1.98,-2.34],[-.73,-2.7],[-.46,-3.23],[.5,-3.72],[.87,-4.53],[1.41,-4.72],[.87,-3.17],[.15,-3],[.21,-2.44],[1.69,-2.2],[1.89,-1.58],[1.64,-1.25],[2.12,-.45],[1.63,.32]]) c.lineTo(x,z);
  c.closePath();
  c.fill();
  c.stroke();
  for(let i=0;i<32;i++) {
    c.fillStyle=i%3?"#a2ffe2ac":"#123d42a8";
    c.fillRect(Math.sin(i*4.73)*1.21,-i*.073,.11+.27*Math.cos(i),.045);
  }
  c.restore();
  for(let i=0;i<23;i++) {
    c.save();
    c.translate(-2.2-1.21*Math.sin(i*.27)+(i%2?.15:-.15),14-i*.71);
    c.rotate(.39*Math.cos(i*.27)+(i%2?.11:-.11));
    c.fillStyle="#461d1bcc";
    c.fillRect(-.105,.075,.21,.13);
    for(let j=0;j<4;j++) c.fillRect(-.12,-.23+.065*j,.24,.047);
    c.restore();
  }
  c.rotate(Math.PI);
  c.textAlign="center";
  c.fillStyle="#f1c47b";
  c.font="900 1.15px sans-serif";
  c.fillText("B–03",0,-7.8,2.85);
  c.fillStyle="#a5efea";
  c.fillText("EXIT",0,8.5,2.8);
  c.restore();
}
