import * as THREE from "three";
import { Sculpt, lit, weathered } from "./sculpt";

type Point=[number,number,number];
const iron=0x333e4b, oxide=0x995337, zinc=0x889299;

// The reflector sits on the existing six-metre Uplink footing.
export function receiver() {
  const s=new Sculpt();
  s.taper(0x59606a,0,-1,0,[6,6],[4.6,4.6],12)
    .tube(iron,0,11,0,3.8,4,1.3).tube(oxide,0,12,0,3.35,3.35,.7);
  for(const side of [-1,1]){
    s.bar(iron,[side*2,12,-2],[side*2,26,0],1.6);
    s.bar(iron,[side*2,12,2],[side*2,26,0],1.6);
    for(let i=0;i<5;i++) s.bar(zinc,[side*2,12+i*2.6,-1.7+i*.3],[side*2,14.6+i*2.6,1.4-i*.3],.3);
  }
  s.tube(oxide,0,26,0,2.1,2.1,7,{roll:Math.PI/2});
  const axis=new THREE.Vector3(-.49,.74,-.46).normalize();
  const rotate=new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0,1,0),axis);
  const point=(i:number,r:number,h=0):Point=>{
    const a=i*Math.PI/16;
    const v=new THREE.Vector3(r*Math.cos(a),r*r/82+h,r*Math.sin(a)).applyQuaternion(rotate);
    return [v.x,v.y+28,v.z];
  };
  const focus=point(0,0,21);
  for(let i=0;i<32;i++){
    const broken=i===4||i===5||i===19;
    const tip=broken?16:26;
    s.bar(iron,point(i,1,-1),point(i,tip,-1),.29);
    for(let j=0;j<5;j++){
      const r=1+j*5;
      if(r>=tip) break;
      s.bar(iron,point(i,r),point(i,r+5),.23);
      s.bar(iron,point(i,r+5),point(i+1,r+5),.2);
      s.bar(iron,point(i,r,-1+r*(26-r)/82),point(i,r+5),.15);
      if((j>=3 && (i*7+j*3)%11<3) || (i===18 && j>1)) continue;
      const coords=[point(i,r),point(i+1,r),point(i+1,r+5),point(i,r+5)];
      const panel=new THREE.BufferGeometry();
      panel.setAttribute("position",new THREE.Float32BufferAttribute(coords.flat(),3));
      panel.setIndex([0,1,2,0,2,3]);
      panel.computeVertexNormals();
      s.add(panel,[0x87929b,0x596474,0x707c89,0x68717d][(i+j*7)%4]);
    }
    if(i%8===0) s.bar(iron,point(i,23),focus,.32);
    if(i%4===0) s.bar(iron,[0,25,0],point(i,16,-1),.68);
  }
  s.box(iron,...focus,2.5,2.4,2.5).ball(0xff3020,...point(0,0,22.6),.55,[1,1,1],{glow:7});
  const material=lit.clone();
  material.side=THREE.DoubleSide;
  const mesh=new THREE.Mesh(s.build(),material);
  mesh.userData.camSkip=true;
  return mesh;
}

export const STACK_RIM = 26.4;

export function coolingStack() {
  const s=new Sculpt();
  s.tube(iron,0,1.45,0,3,3,3.8,{},20)
    .lathe(0x9ca5a5,0,0,0,[[3,3],[5.7,5.8],[4.5,10],[3.6,15],[3.35,19],[3.6,22],[4.5,STACK_RIM],[4.16,STACK_RIM],[3.27,22],[3,18]],{},24)
    .tube(0x1b2532,0,18,0,3.04,3.04,.15,{},24);
  for(const [y,r] of [[5.8,5.78],[22,3.73],[26.2,4.59]]) {
    s.lathe(y===5.8?iron:oxide,0,y,0,[[r,-.22],[r,.22],[r-.18,.22]],{},24);
    s.ring(iron,0,y+.25,0,r,.09,{tilt:Math.PI/2});
  }
  for(let i=0;i<16;i++){
    const a=i*Math.PI/8,x=Math.cos(a),z=Math.sin(a);
    s.bar(zinc,[x*3,0,z*3],[x*5.65,5.8,z*5.65],.24);
    s.bar(0x5dcfc8,[x*3,1,z*3],[x*3,3,z*3],.1,1.55);
    if(i%4===0) s.ball(0xff4021,x*4.38,STACK_RIM+.19,z*4.38,.14,[1,1,1],{glow:4});
  }
  // Painted rings follow the changing radius of the concrete shell.
  for(const [low,high,rl,rh] of [[8,9.3,5.08,4.7],[10,10.45,4.54,4.46],[19,20.5,3.39,3.52],[23,24.5,3.85,4.16]]){
    s.lathe(0xac4627,0,0,0,[[rl,low],[rh,high]],{},24);
  }
  for(let j=0;j<24;j++){
    const a=j*Math.PI/12,b=a+Math.PI/12;
    const point=(angle:number,r:number,y:number):Point=>[r*Math.sin(angle),y,r*Math.cos(angle)];
    s.bar(iron,point(a,4.43,10),point(a,5.47,11.06),.1)
     .bar(iron,point(a,5.47,11.06),point(b,5.47,11.06),.17)
     .bar(iron,point(a,5.47,11.06),point(a,5.47,12.1),.065)
     .bar(0xd38c35,point(a,5.47,12.1),point(b,5.47,12.1),.075);
  }
  s.lathe(iron,0,0,0,[[4.16,10.87],[5.49,10.87],[5.49,11.06],[4.16,11.06]],{},24);
  return new THREE.Mesh(s.build(),weathered());
}

export function sirenBeacon(x: number, z: number) {
  const group = new THREE.Group();
  const mast = new THREE.Mesh(new THREE.CylinderGeometry(.09, .12, 3.4, 6), new THREE.MeshBasicMaterial({ color: 0x2a3330 }));
  mast.position.y = 1.7;
  const lamp = new THREE.Mesh(new THREE.SphereGeometry(.38, 8, 6), new THREE.MeshBasicMaterial({ color: 0xff3a1c }));
  lamp.position.y = 3.55;
  const halo = new THREE.Mesh(
    new THREE.SphereGeometry(.95, 8, 6),
    new THREE.MeshBasicMaterial({ color: 0xff6a28, transparent: true, opacity: .22, depthWrite: false }),
  );
  halo.position.y = 3.55;
  group.add(mast, lamp, halo);
  group.position.set(x, 0, z);
  group.userData.camSkip = true;
  group.userData.lamp = lamp;
  group.userData.halo = halo;
  return group;
}

export function searchlight(x: number, z: number) {
  const group = new THREE.Group();
  const cone=new THREE.CylinderGeometry(.16,2.4,16,14,10,true).translate(0,-8,0);
  const position=cone.attributes.position;
  const rgba=new THREE.BufferAttribute(new Float32Array(position.count*4),4);
  for(let i=0;i<position.count;i++){
    const t=-position.getY(i)/16;
    rgba.setXYZW(i,1,.84,.59,.22*(1-t)**2);
  }
  cone.setAttribute("color",rgba);
  const beam=new THREE.Mesh(cone,new THREE.MeshBasicMaterial({
    transparent:true,vertexColors:true,depthWrite:false,side:THREE.BackSide,blending:THREE.AdditiveBlending,
  }));
  beam.rotation.x=-1.24;
  const lamp = new THREE.Mesh(new THREE.SphereGeometry(.38, 8, 6), new THREE.MeshBasicMaterial({ color: 0xfff1c8 }));
  group.add(beam, lamp);
  group.position.set(x, 7.4, z);
  group.userData.camSkip = true;
  return group;
}

function watchtower(s:Sculpt,x:number,y:number,z:number,h:number){
  const deck=y+h;
  for(const d of [-1,1]){
    for(const k of [-1,1]){
      s.bar(iron,[x+1.23*d,y,z+1.23*k],[x+1.04*d,deck,z+1.04*k],.19)
        .box(0x747676,x+1.23*d,y+.23,z+1.23*k,.56,.58,.56);
    }
    for(let i=0;i<3;i++){
      const offset=i%2===0?1.12:-1.12, base=y+i*h/3;
      s.bar(zinc,[x-offset,base,z+d*1.12],[x+offset,base+h/3,z+d*1.12],.11)
        .bar(zinc,[x+d*1.12,base,z-offset],[x+d*1.12,base+h/3,z+offset],.11)
        .box(iron,x,base,z+d*1.12,2.42,.15,.15)
        .box(iron,x+d*1.12,base,z,.15,.15,2.42);
    }
    s.box(iron,x+d*.32,deck-h/2,z-1.28,.074,h,.074);
    for(let i=-1;i<=1;i++){
      const light=i===d?0x395265:0xf2ae52;
      s.box(light,x+i*.81,deck+1.16,z+d*1.36,.74,.62,.045,{glow:i===d?0:1.55})
        .box(0x446074,x+d*1.36,deck+1.16,z+i*.81,.045,.62,.74);
    }
    s.box(oxide,x,deck+.48,z+d*1.37,2.74,.19,.09);
  }
  for(let j=.28;j<h;j+=.36)s.box(zinc,x,y+j,z-1.28,.67,.06,.065);
  s.box(iron,x,deck,z,3.55,.27,3.55)
    .box(0x343d3c,x,deck+.92,z,2.68,1.7,2.68)
    .taper(iron,x,deck+1.72,z,[3.42,3.42],[3.1,3.1],.27)
    .tube(zinc,x+.8,deck+2.99,z,.049,.078,2.1)
    .ball(0xff3517,x+.8,deck+4.06,z,.13,[1,1,1],{glow:4});
}

export function districtDress(height: (x: number, z: number) => number) {
  const districts: THREE.Mesh[] = [];
  let s = new Sculpt();
  function finishDistrict() {
    const mesh = new THREE.Mesh(s.build(), weathered());
    mesh.userData.camSkip = true;
    districts.push(mesh);
    s = new Sculpt();
  }
  const plant = (x: number, z: number, draw: (y: number) => void) => draw(height(x, z));

  // Dead Forest: bare pines and infected growth crowding the station approach.
  for (const [x, z] of [[-84, 80], [-99, 86], [-91, 98], [-76, 94]] as const) {
    plant(x, z, (y) => {
      s.bar(0x3a2c22, [x - 2.4, y + .18, z], [x + 2.6, y + .28, z + .7], .16);
      s.bar(0x2a241c, [x + .4, y + .16, z - 1.6], [x - 1.1, y + .22, z + 1.8], .12);
    });
  }
  for (const [x, z, h] of [
    [-108, 78, 7.4], [-70, 92, 6.8], [-86, 102, 8.1], [-104, 98, 6.6], [-90, 106, 7.4],
    [-72, 76, 6.9], [-112, 88, 7.6], [-100, 108, 6.4], [-80, 108, 7.8], [-118, 74, 6.6],
    [-76, 84, 7.5], [-82, 96, 7.9], [-106, 70, 6.2],
    [-74, 100, 7.0], [-110, 96, 7.2], [-68, 88, 6.6],
    [-108, 104, 6.9], [-86, 112, 7.4],
    [-116, 82, 6.7], [-66, 96, 6.5], [-100, 116, 7.0], [-74, 108, 6.8], [-112, 70, 6.4],
    [-78, 98, 7.2], [-90, 102, 6.8],
    [-102, 73.4, 7.6], [-96.2, 71.2, 6.8], [-80.4, 69.6, 7.1], [-74.2, 81.4, 6.9],
    [-107.4, 83.6, 7.3], [-70.6, 86.8, 6.5], [-98.8, 76.2, 7.8],
  ] as const) {
    plant(x, z, (y) => {
      const lean=Math.sin(x)*.68;
      s.tube(0x392e2a,x+lean*.5,y+h*.5-.16,z,.086,.32,h+.4,{roll:-Math.atan(lean/h)},7);
      for (let i=0;i<8;i++) {
        const a=i*2.4+x, t=.35+i*.078, reach=(1.1-t)*2.65;
        const u=x+lean*t,v=y+h*t,dx=Math.cos(a)*reach,dz=Math.sin(a)*reach;
        const fork:Point=[u+dx*.6,v+.35,z+dz*.6];
        s.bar(0x392e2a,[u,v,z],fork,.096)
          .bar(0x4f4137,fork,[u+dx,v+1.06,z+dz],.059);
        if(i%2===0) s.bar(0x483a34,fork,[u+dx*1.14,v+.42,z+dz*.87],.041);
      }
      for(let j=0;j<4;j++){
        const a=j*1.57+x,tx=x+Math.sin(a)*1.45,tz=z+Math.cos(a)*1.45;
        s.bar(0x302320,[x,y+.4,z],[tx,height(tx,tz)-.055,tz],.155);
      }
    });
  }
  for(const [x,z] of [[-78.4,78.2],[-99.6,90.4],[-86.2,94.8],[-94.8,84.2],[-98.4,82.4]]){
    const y=height(x,z);
    for(let i=0;i<9;i++){
      const a=i*2.4+x,dx=Math.cos(a),dz=Math.sin(a),length=1.2+i*.14;
      const root:Point=[x+dx*.57,y+.16+i*.028,z+dz*.57];
      const tip:Point=[x+dx*length,height(x+dx*length,z+dz*length),z+dz*length];
      s.bar(0x321f1d,[x,y,z],root,.23).bar(0x432820,root,tip,.11)
        .tube(0x391c18,root[0],root[1],root[2],.02,.16,.41+i*.04,{roll:dx*.6,tilt:dz*.5},5);
      if(i%3===0) s.ball(0xa84620,root[0],root[1]+.05,root[2],.16,[1.3,.57,.84],{glow:.55},6);
    }
  }

  finishDistrict();

  // The coolant supply descends to the buried header below the tower service decks.
  for(const side of [-1,1]){
    const x=88+side*7.8;
    for(const z of [-50,-58,-66,-74,-82,-88]){
      const y=height(x,z);
      s.box(iron,x,y+1.95,z,.24,4.4,.28)
        .box(iron,x,y+3.1,z,1.92,.17,.28)
        .bar(iron,[x,y+2.18,z],[x-side*.81,y+3.1,z],.13)
        .box(0xe4a349,x,y+.82,z,.27,.39,.31)
        .box(zinc,x,y+.13,z,.92,.35,.92);
      if(z%4===-2) s.ball(0xff491b,x,y+4.19,z,.115,[1,1,1],{glow:3});
    }
    for(const [offset,r,color] of [[-.46,.33,oxide],[.43,.2,0x457679]]) {
      const u=x+side*offset;
      const path=[new THREE.Vector3(u,height(x,-49)-.35,-49)];
      for(let z=-49;z>=-89;z--)path.push(new THREE.Vector3(u,height(x,z)+3.19+r,z));
      path.push(new THREE.Vector3(u,height(x,-90)-.25,-90));
      s.add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(path),64,r,9),color);
      for(let z=-52;z>=-86;z-=4) s.tube(iron,u,height(x,z)+3.19+r,z,r+.055,r+.055,.16,{tilt:Math.PI/2});
    }
  }
  plant(-83.2,29.4,y=>watchtower(s,-83.2,y,29.4,8.6));

  finishDistrict();

  // Spalled concrete and folded reinforcement leave the road and side exits clear.
  for (const [x,z,r,angle] of [[-7,-114,1.8,.4],[8,-117,2.1,-.38],[-6.3,-99,1.3,-.74],[7,-93,1.6,.59],[-9,-89,1.2,.7]]) {
    const y=height(x,z);
    for(let i=0;i<11;i++) {
      const a=i*2.4, size=r/(1+i*.36);
      const u=x+Math.sin(a)*i*.25, v=z+Math.cos(a)*i*.27;
      s.add(new THREE.DodecahedronGeometry(size).scale(1,.52,.79),i%2 ? 0x686867 : 0x89857a,
        [u,height(u,v)+size*.08,v],{yaw:a,tilt:i*.11});
    }
    for(const d of [-.35,0,.35]){
      const elbow:Point=[x+angle,y+r*.73,z+d];
      s.bar(0x543d34,[x,y,z+d],elbow,.07)
        .bar(0x714833,elbow,[x+angle*2.8,y+r*.89+d*.6,z+d*1.35],.064);
    }
  }

  finishDistrict();

  // Crate stairs and compound watchtowers. Collision lives on the yard blocks.
  for (const [z, roof] of [[9.4, 1.15], [11.6, 2.25], [13.8, 3.45]] as const) {
    plant(-61.4, z, (y) => {
      s.box(0x6a5a38, -61.4, y + roof / 2, z, 2.05, roof, 2.05);
      s.box(0x2c3336, -61.4, y + roof - .08, z, 2.12, .1, 2.12);
      s.box(0xc4a15a, -62.46, y + roof * .55, z, .06, .08, 1.4);
    });
  }
  for (const z of [24, -24]) {
    plant(-108,z,y=>watchtower(s,-108,y,z,7.35));
  }

  finishDistrict();

  // Satellite Ridge: rock shelves, a snapped dish panel, jersey barriers and a stalled convoy truck.
  plant(18, 128, (y) => {
    s.box(0x6d7380, 18, y + .5, 128, 4.2, .8, 2.4, { yaw: .5, tilt: .2 });
    s.box(0x87929b, 16.4, y + 1.1, 126.6, 2.4, .12, 1.8, { yaw: .7, tilt: .5 });
  });

  for (const [x, z, yaw] of [[-5.4, 62, .08], [-5.2, 70, .04], [5.6, 78, -.06], [-5.5, 86, .1], [5.4, 94, -.05]] as const) {
    plant(x, z, (y) => {
      s.box(0x8a8680, x, y + .46, z, .55, .9, 2.3, { yaw });
      s.box(0xc4a15a, x, y + .78, z, .18, .12, 2.32, { yaw });
    });
  }
  for (const x of [-6.4, 6.4]) {
    for (const start of [60, 78, 96]) {
      for (let z = start; z <= start + 12; z += 3) {
        const y = height(x,z);
        s.box(iron,x,y+.31,z,.14,1.08,.14)
          .box(0xff982e,x,y+.84,z,.16,.14,.16,{glow:.55});
        if (z === start) continue;
        for (const lift of [.48,.65]) {
          s.bar(zinc,[x,height(x,z-3)+lift,z-3],[x,y+lift,z],.15);
        }
      }
    }
  }

  const poleX = -6.9;
  for (let z = 68; z <= 116; z += 16) {
    const top = height(poleX,z) + 6.8;
    s.tube(0x513b30,poleX,top-3.5,z,.105,.17,7.4,{},8)
      .box(iron,poleX,top,z,3.2,.18,.18)
      .box(oxide,poleX,top-1.6,z,.43,.63,.42);
    for (const side of [-1,1]) {
      const x = poleX + side * 1.32;
      s.bar(iron,[poleX,top-1,z],[x,top,z],.08)
        .tube(0xb7c9bd,x,top+.19,z,.09,.11,.24,{},6);
      if (z === 68) continue;
      const rise = height(poleX,z) - height(poleX,z-16);
      const wire = (t: number): Point => [x,top+.29-rise*(1-t)-3.4*t*(1-t),z-16+16*t];
      for (let i=0; i<8; i++) s.bar(0x1d2126,wire(i/8),wire((i+1)/8),.042);
    }
  }

  finishDistrict();

  // Hidden armory caches sit behind sandbags and supply crates.
  for (const [x, z] of [[-96.4, -58.2], [-79.6, -61.8], [-97.2, -47.4]] as const) {
    plant(x, z, (y) => {
      s.box(0x4a5340, x, y + .42, z - 1.35, 2.4, .78, .7);
      s.box(0x6a5a38, x - 1.5, y + .38, z + .2, 1.1, .7, 1.1, { yaw: .3 });
      s.box(0x5a5344, x + 1.45, y + .34, z + .15, 1.05, .62, 1.0, { yaw: -.25 });
      for (let i = 0; i < 4; i++) s.box(0x6a6244, x - 1.6 + i * 1.05, y + .28, z + 1.45, 1.0, .4, .55);
    });
  }

  finishDistrict();

  // Compound 07: exterior stairs and scaffolding under the command block.
  plant(-84.6, -31, (y) => {
    for (let i = 0; i < 7; i++) s.box(0x6a655c, -84.6, y + .22 + i * .42, -34.4 + i * .85, 2.4, .22, .9);
    s.bar(0x8b9797, [-85.7, y + .9, -34.4], [-85.7, y + 3.4, -28.6], .08);
    s.bar(0x8b9797, [-83.5, y + .9, -34.4], [-83.5, y + 3.4, -28.6], .08);
    for (const h of [2.2, 4.4, 6.4]) {
      s.bar(0x8b9797, [-86.4, y + h, -33.2], [-83.2, y + h, -33.2], .09);
      s.bar(0x8b9797, [-86.4, y + h, -28.8], [-83.2, y + h, -28.8], .09);
    }
    s.bar(0x3a4448, [-86.4, y, -33.2], [-86.4, y + 7.2, -33.2], .12);
    s.bar(0x3a4448, [-83.2, y, -33.2], [-83.2, y + 7.2, -33.2], .12);
    s.bar(0x3a4448, [-86.4, y, -28.8], [-86.4, y + 7.2, -28.8], .12);
    s.bar(0x3a4448, [-83.2, y, -28.8], [-83.2, y + 7.2, -28.8], .12);
  });

  finishDistrict();
  return districts;
}

export function rupturedCoil() {
  const s = new Sculpt();
  const carbon = 0x18202a, shell = 0x707878, copper = 0xae552e, heat = 0xff5418;
  const axis = { tilt: Math.PI / 2 };
  s.tube(iron,0,.18,0,6.65,6.8,.66,{},24)
    .box(carbon,0,1.05,0,10.6,1.5,8.8)
    .box(iron,0,1.84,0,10.9,.26,9.1);
  // The throat faces up the road. Successive plates expose the hot inner winding.
  const y = 6.35;
  s.tube(iron,0,y,-.4,5.25,5.25,6.6,axis,32)
    .tube(carbon,0,y,3,4.93,4.93,.36,axis,32)
    .ring(zinc,0,y,3.21,4.65,.13)
    .ring(copper,0,y,3.24,3.77,.34)
    .ring(heat,0,y,3.4,3.32,.07,{glow:1.2})
    .ring(iron,0,y,3.45,2.77,.43)
    .ring(0xff982f,0,y,3.6,2.28,.13,{glow:3})
    .tube(0x9a270d,0,y,3.35,2.21,2.21,.48,{...axis,glow:.55},32);
  for (const z of [-3.45,2.76]) {
    s.ring(z===2.76 ? oxide : zinc,0,y,z,5.21,.21);
  }
  for (let i=0;i<24;i++) {
    const a=i*Math.PI/12, dx=Math.sin(a), dy=Math.cos(a);
    const pose={roll:-a};
    if (i!==2 && i!==3 && i!==4 && i!==16) {
      s.box(i%3 ? shell : oxide,dx*5.25,y+dy*5.25,.25,1.25,.54,6.2,pose)
        .box(carbon,dx*4.58,y+dy*4.58,3.51,1.06,1.19,.44,pose)
        .box(i%6 ? zinc : 0xe7a342,dx*4.58,y+dy*4.58,3.78,.74,.7,.15,pose)
        .tube(iron,dx*4.58,y+dy*4.58,3.91,.145,.145,.2,axis,6);
    } else {
      for (let j=0;j<3;j++) {
        const r=4.2+j*.37;
        s.bar(copper,[dx*r,y+dy*r,3.1],[dx*(r+.6),y+dy*(r+.6),4.3+j*.26],.15);
      }
    }
    s.box(i%2 ? iron : oxide,dx*2.85,y+dy*2.85,3.84,.44,.64,.32,pose);
    if(i%3===0) s.box(heat,dx*2.85,y+dy*2.85,4.02,.16,.36,.06,{...pose,glow:2});
  }
  for(const side of [-1,1]) {
    const x=side*5.32;
    s.taper(shell,x,0,0,[2.32,9],[1.35,6.7],7.2)
      .box(iron,x,7.23,0,1.68,.37,7.15);
    for(const z of [-2.4,1.2]) {
      s.tube(iron,x,8.33,z,.56,.64,2.2);
      for(let j=0;j<5;j++) s.tube(copper,x,9.5+j*.35,z,.51,.63,.3,{},7);
      s.tube(zinc,x,11.02,z,.24,.24,.53);
      s.tube(heat,x,11.39,z,.15,.15,.26,{glow:3});
    }
    for(const r of [0,.5,1]){
      const path=[[x,8.3,1.9],[x+.26*side,7,3.6],[x,2.6,4.43+r],[side*3.2,.95,4.76+r],[side*2.7,-.15,5+r]];
      s.add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(path.map(p=>new THREE.Vector3(...p))),12,.18,5),r===.5 ? oxide : carbon);
    }
  }
  s.box(carbon,0,1.15,4.52,5.5,1.12,.28);
  for(let i=0;i<6;i++) s.box(iron,0,.79+i*.15,4.72,5.22,.075,.22,{tilt:.33});
  for(const side of [-1,1]){
    const x=side*6.27;
    for(const z of [-2.7,2.7]) {
      s.bar(iron,[x+side*.21,0,z],[x-side*.23,7.3,z],.28);
      s.box(oxide,x,4.8,z,.41,.8,.42);
    }
    s.box(carbon,x,3.8,0,.36,2.38,4.75);
    for(let i=0;i<9;i++) s.box(zinc,x+side*.2,2.82+i*.24,0,.23,.095,4.49,{roll:side*.41});
    s.box(oxide,x,5.12,0,.58,.21,5.14);
    for(let i=0;i<6;i++) s.box(0xd39437,side*(3.28+i*.38),1.1,4.48,.19,.86,.08,{roll:side*.39});
  }
  const rotor=new Sculpt();
  for(let i=0;i<12;i++){
    const a=i*Math.PI/6;
    rotor.box(i%3===0 ? copper : iron,Math.sin(a)*1.57,Math.cos(a)*1.57,0,.51,1.4,.15,{roll:.43-a});
  }
  rotor.ring(carbon,0,0,.15,.98,.18)
    .ring(0x762f1b,0,0,.19,.74,.09,{glow:3})
    .tube(0xff6214,0,0,.14,.67,.67,.24,{...axis,glow:3},20)
    .tube(0xffdea6,0,0,.28,.39,.39,.1,{...axis,glow:4},16);
  const housing=new THREE.Mesh(s.build(),weathered());
  const impeller=new THREE.Mesh(rotor.build(),lit);
  impeller.position.set(0,y,3.76);
  housing.add(impeller);
  return { housing, impeller };
}
