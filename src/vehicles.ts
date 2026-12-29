import * as THREE from "three";
import { Sculpt, weathered } from "./sculpt";
import { convoy } from "./sim/yard";
import type { Marks } from "./ground";

const rubber=0x171b1e, steel=0x333e40, rim=0x808681, glass=0x29414a, rescue=0xecc563;
type Point = [number,number,number];

// Sections run from tail to nose along local X. Each list traces the outline in Y/Z.
function skin(s:Sculpt,color:number,sections:Point[][]) {
  const vertices:number[]=[];
  for(let i=1;i<sections.length;i++) {
    const a=sections[i-1],b=sections[i];
    for(let j=0;j<a.length;j++){
      const k=(j+1)%a.length;
      vertices.push(...a[j],...a[k],...b[j],...a[k],...b[k],...b[j]);
    }
  }
  const first=sections[0],last=sections[sections.length-1];
  for(let i=2;i<first.length;i++) vertices.push(...first[0],...first[i],...first[i-1],...last[0],...last[i-1],...last[i]);
  const g=new THREE.BufferGeometry();
  g.setAttribute("position",new THREE.Float32BufferAttribute(vertices,3));
  g.computeVertexNormals();
  s.add(g,color);
}

function truck(burnt:boolean) {
  const s=new Sculpt(),paint=burnt?0x624638:0x626e50, trim=burnt?0x3e322b:0x434e3e;
  s.box(rubber,0,.62,0,6.9,.36,1.52).box(steel,0,.88,0,7,.13,2.24)
    .box(paint,-2.14,1.38,0,1.65,.98,2.24)
    .taper(glass,-2.06,1.84,0,[1.49,2.16],[1.13,1.96],.78)
    .box(trim,-2.05,2.66,0,1.42,.16,2.2)
    .taper(paint,-3.22,1.04,0,[.84,1.85],[.82,1.72],.56)
    .box(rubber,-3.655,1.29,0,.06,.55,1.44)
    .box(steel,-3.68,.74,0,.25,.23,2.44)
    .bar(paint,[-2.84,1.84,0],[-2.65,2.63,0],.065);
  for(let j=-5;j<=5;j++) s.box(rim,-3.7,1.29,j*.12,.04,.48,.034);
  for(const d of [-1,1]){
    for(const dir of [-1,1]) s.bar(trim,[-2.06+dir*.746,1.84,d*1.08],[-2.06+dir*.576,2.63,d*.99],.1);
    s.box(trim,-2.11,1.46,d*1.13,1.31,.71,.065)
      .box(paint,-2.11,1.46,d*1.17,1.22,.63,.03)
      .box(rubber,-1.7,1.66,d*1.203,.24,.055,.05)
      .box(steel,-1.79,.65,d*1.13,.77,.1,.42)
      .bar(steel,[-2.78,1.84,d*1.1],[-2.8,2.16,d*1.4],.045)
      .box(rubber,-2.8,2.22,d*1.4,.11,.34,.19)
      .box(trim,-3.12,1.15,d*.98,1.16,.19,.53)
      .tube(steel,-3.65,1.31,d*.94,.205,.205,.13,{roll:Math.PI/2})
      .tube(burnt?rubber:0xffe6ac,-3.729,1.31,d*.94,.155,.155,.04,{roll:Math.PI/2,glow:burnt?0:1.55});
    for(const x of [-2.59,1.18,2.48]){
      s.tube(rubber,x,.53,d*1.02,.54,.54,.44,{tilt:Math.PI/2},16)
        .tube(steel,x,.53,d*1.25,.335,.335,.065,{tilt:Math.PI/2},12)
        .tube(rim,x,.53,d*1.296,.167,.167,.05,{tilt:Math.PI/2},8);
      for(let j=0;j<6;j++) s.box(rubber,x+.244*Math.sin(j*Math.PI/3),.53+.244*Math.cos(j*Math.PI/3),d*1.29,.072,.072,.025);
    }
    s.box(trim,1.18,1.16,d*1.11,4.4,.42,.13)
      .box(rescue,1.18,1.24,d*1.186,4.23,.077,.028)
      .box(steel,1.87,1.06,d*1.14,2.66,.08,.37)
      .box(0xb72d19,3.46,.92,d*.88,.06,.16,.29,{glow:.55});
    for(let j=0;j<6;j++) s.box(steel,-.94+j*.85,1.23,d*1.22,.075,.49,.064);
  }
  s.box(trim,1.18,1.02,0,4.45,.18,2.28).box(steel,3.43,1.19,0,.1,.5,2.29);
  const bow=(x:number,r:number):Point[]=>[[x,1.36,-r],[x,2.29,-r],[x,2.68,-r*.66],[x,2.74,0],[x,2.68,r*.66],[x,2.29,r],[x,1.36,r]];
  if(!burnt) skin(s,0x818261,Array.from({length:11},(_,i)=>bow(-.94+i*.425,i%2?1.06:1.12)));
  for(let i=0;i<6;i++) {
    if(burnt && i>1 && i<5) continue;
    const points=bow(-.94+i*.85,1.14);
    for(let j=1;j<points.length;j++)s.bar(burnt?rubber:trim,points[j-1],points[j],.065);
  }
  if(burnt) {
    for(let i=0;i<3;i++)s.box(i===1?steel:0x473b30,.31+i*.93,1.45,0,.88,.69,1.6,{yaw:i*.14});
    s.bar(rubber,[.76,1.35,-1.13],[2,1.88,.5],.1);
  } else {
    s.box(trim,3.34,1.93,0,.07,1.12,1.76).box(0x282e26,3.39,1.92,0,.04,1.06,.04);
    for(const d of [-1,1])s.box(rescue,3.395,1.56,d*.61,.038,.09,.43);
  }
  return s.build(1.3);
}

function medevac() {
  const s=new Sculpt(), body=0x5b674e, soot=0x282e2a, ochre=0xc48b38;
  const section=(x:number,y:number,h:number,w:number):Point[]=>[
    [x,y-h,-w*.58],[x,y-h*.45,-w],[x,y+h*.52,-w],[x,y+h,-w*.62],
    [x,y+h,w*.62],[x,y+h*.52,w],[x,y-h*.45,w],[x,y-h,w*.58]
  ];
  skin(s,body,[section(-3.3,1.98,.49,.5),section(-1.72,1.72,1.28,1.29),
    section(1.11,1.65,1.31,1.36),section(2.42,1.44,.98,1.11),section(3.35,1.22,.42,.68)]);
  skin(s,glass,[section(1.04,2.24,.78,1.39),section(2.45,1.99,.64,1.19),section(3.32,1.52,.23,.7)]);
  skin(s,body,[section(-9,2.95,.26,.23),section(-3.1,2,.52,.52)]);
  s.bar(soot,[1.09,3.04,0],[2.45,2.67,0],.115).bar(soot,[2.45,2.67,0],[3.32,1.77,0],.115)
    .bar(body,[-8.37,2.87,0],[-9.26,4.87,0],.58)
    .bar(ochre,[-9.25,4.84,0],[-9.39,5.15,0],.6)
    .box(body,-7.42,2.9,0,1.08,.12,3.32)
    .tube(steel,-8.92,4.1,0,.18,.18,1.1,{tilt:Math.PI/2});
  for(const d of [-1,1]){
    s.bar(soot,[1.14,1.39,d*1.41],[1.14,2.7,d*1.41],.095)
      .bar(soot,[2.4,1.58,d*1.22],[2.4,2.4,d*1.22],.085)
      .bar(soot,[1.1,2.69,d*1.41],[2.41,2.41,d*1.21],.105)
      .bar(soot,[2.41,2.41,d*1.21],[3.34,1.68,d*.72],.09)
      .box(soot,-.31,1.66,d*1.35,2.42,1.89,.1)
      .box(body,-.54,1.66,d*1.416,1.77,1.83,.07)
      .box(glass,-.54,2.13,d*1.466,1.54,.6,.04)
      .box(ochre,-.54,1.33,d*1.47,1.75,.72,.05)
      .box(0xf5ebca,-.5,1.34,d*1.51,.56,.14,.03)
      .box(0xf5ebca,-.5,1.34,d*1.53,.14,.56,.03)
      .tube(steel,-.54,3.05,d*.58,.38,.42,2.65,{roll:Math.PI/2})
      .tube(rubber,-1.89,3.05,d*.58,.32,.32,.11,{roll:Math.PI/2})
      .bar(steel,[-1.28,.85,d*.91],[-1.86,.12,d*1.59],.13)
      .bar(steel,[1.62,.75,d*.84],[2,.12,d*1.59],.13)
      .bar(steel,[-2,.12,d*1.59],[2.32,.12,d*1.59],.14)
      .bar(steel,[2.32,.12,d*1.59],[2.72,.38,d*1.59],.14);
    for(const a of [.48,2.05]) s.bar(soot,[-8.92,4.1,d*.58],[-8.92+Math.cos(a)*d*1.32,4.1+Math.sin(a)*d*1.32,d*.58],.145);
  }
  s.tube(steel,0,3.54,0,.17,.27,1.12).tube(rubber,0,4.14,0,.58,.54,.22);
  for(const [a,r,h] of [[.33,5.9,3.38],[1.9,2.2,3.9],[3.47,6.6,3.2],[5.04,4.3,2.66]]){
    const x=Math.cos(a),z=Math.sin(a);
    s.bar(soot,[0,4.15,0],[r*x,h,r*z],.235)
      .bar(ochre,[r*x,h,r*z],[(r+.4)*x,h-.1,(r+.4)*z],.24);
  }
  return s.build(1.6).rotateZ(-.14).rotateX(.21);
}

const models=new Map<string,THREE.BufferGeometry>();
export function stationVehicles(height:(x:number,z:number)=>number,marks:Marks) {
  function place(id:string,build:()=>THREE.BufferGeometry,x:number,z:number,yaw:number) {
    if(!models.has(id)) models.set(id,build());
    const mesh=new THREE.Mesh(models.get(id),weathered());
    mesh.rotation.y=yaw;
    mesh.position.set(x,height(x,z),z);
    const c=marks.c;
    c.save();
    c.translate(x,z);
    c.rotate(-yaw);
    c.scale(1,id==="medevac"?.62:.44);
    marks.pool(0,0,5.2,"#050911ff");
    marks.pool(0,0,3.9,"#060910e0");
    c.restore();
    if(id!=="medevac"){
      for(const axle of [-2.59,1.18,2.48]) for(const side of [-1.02,1.02]){
        marks.pool(x+axle*Math.cos(yaw)+side*Math.sin(yaw),z-axle*Math.sin(yaw)+side*Math.cos(yaw),.78,"#07090cff");
      }
    }
    return mesh;
  }
  const fleet=convoy.map(([x,z,yaw,burnt])=>place(burnt?"burnt":"carrier",()=>truck(burnt),x,z,yaw));
  fleet.push(place("medevac",medevac,-99,88,1.19));
  return fleet;
}
