import * as THREE from "three";
import { Sculpt, lit, weathered } from "./sculpt";
import { lineHeight, type Device } from "./sim/expedition";

const iron=0x293640, paint=0xbd5328, zinc=0x99a8a6, lamp=0x91f5ff, black=0x111921, yellow=0xffbc38;

export function machine(system:Device["system"]) {
  const s=new Sculpt();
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
  const s=new Sculpt();
  for(const z of [34,114]) {
    const top=lineHeight(height,z);
    for(const x of [-1.6,1.6]) {
      s.bar(iron,[x,height(z)-.4,z],[x,top,z],.24).bar(yellow,[x,top-1.6,z],[0,top,z],.15);
      s.box(paint,x,height(z)+.74,z,.52,1.6,.55);
    }
    s.box(iron,0,top,z,4.1,.28,.48).box(lamp,0,top+.16,z,2,.08,.32,{glow:1});
  }
  s.bar(black,[0,lineHeight(height,34),34],[0,lineHeight(height,114),114],.085);
  const mesh=new THREE.Mesh(s.build(),lit);
  mesh.userData.camSkip=true;
  return mesh;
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

let lab:THREE.BufferGeometry;
export function labWalls() {
  if(!lab) {
    const s=new Sculpt().box(iron,0,3,.6,33,6,1).box(black,0,5.9,0,33,.6,1.8);
    for(let i=-3;i<=3;i++) {
      const x=i*4.5;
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
    lab=s.build();
  }
  return [0,1,2,3].map(i=>{
    const mesh=new THREE.Mesh(lab,weathered()),a=i*Math.PI/2;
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
    for(let i=0;i<20;i++) {
      const x=length*((i+.5)/20-.5);
      s.box(i%2?0x535f64:0x626e70,x,-.095,0,length/20-.018,.19,3.3);
      for(const d of [-1,1]) {
        s.box(yellow,x,.015,1.44*d,.55,.03,.11);
        if(i%4===0) s.box(iron,x,.42,1.6*d,.09,1,.09);
      }
    }
    for(const d of [-1,1]) {
      s.box(iron,0,-.28,1.56*d,length,.42,.18).box(paint,0,.92,1.6*d,length,.09,.11);
      for(let i=0;i<5;i++) {
        const x=length*(i/5-.5);
        s.bar(zinc,[x,-.15,1.59*d],[x+length/5,.91,1.59*d],.07);
      }
    }
    walkway=s.build(.1);
  }
  const span=new THREE.Mesh(walkway,lit);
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
  c.rotate(Math.PI);
  c.textAlign="center";
  c.fillStyle="#f1c47b";
  c.font="900 1.15px sans-serif";
  c.fillText("B–03",0,-7.8,2.85);
  c.fillStyle="#a5efea";
  c.fillText("EXIT",0,8.5,2.8);
  c.restore();
}
