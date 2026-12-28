import { quarantine } from "./quarantine";
import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { type Block, stations, yardHeight } from "./sim/yard";

const black = 0x101a22, iron = 0x283641, steel = 0x637681, edge = 0xadc2c0;
const ivory = 0xd7d5bc, gold = 0xe7a137, red = 0xa53522, teal = 0x287a7d;
const lamp = 0xcafff9, alert = 0xff4018;
const signs = ["RELAY", "LAB 03", "INTAKE", "FREIGHT", "ISOLATION", "POWER", ...stations.map(s=>s.name)];
const cache = new WeakMap<Block, THREE.BufferGeometry[]>();
let material: THREE.MeshBasicMaterial;

function surface() {
  if (material) return material;
  const canvas = document.createElement("canvas");
  canvas.width = 1024;
  canvas.height = 2048;
  const c = canvas.getContext("2d")!;
  c.fillStyle = "#fff";
  c.fillRect(0,0,1024,2048);
  signs.forEach((text,i) => {
    const x = 512*(i%2), y = 512+Math.floor(i/2)*160;
    c.fillStyle = "#101c24";
    c.fillRect(x,y,512,160);
    c.fillStyle = stations[i-6]?.color ?? (i === 1 || i === 4 ? "#76e7d5" : "#ffbc4c");
    c.fillRect(x+12,y+12,110,136);
    c.font = "900 86px sans-serif";
    c.textAlign = "center";
    c.fillText(text,x+313,y+112,330);
    c.fillStyle = "#10212c";
    c.fillText(["01","03","04","02","07","06"][i] ?? String(i+4),x+67,y+112,92);
  });
  quarantine(c,0,512+Math.ceil(signs.length/2)*160,"QUARANTINE");
  quarantine(c,512,512+Math.ceil(signs.length/2)*160,"BIO LAB");
  const random = THREE.MathUtils.seededRandom;
  random(889);
  for (let i=0;i<32000;i++) {
    c.fillStyle = i%2 ? "#11160928" : "#60594919";
    c.fillRect(random()*1024,random()*2048,1+random()*5,random()*5);
  }
  for (let i=0;i<280;i++) {
    c.fillStyle = "#3e342414";
    c.fillRect(random()*1024,random()*490,1+random()*6,random()*110);
  }
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  return material = new THREE.MeshBasicMaterial({map, vertexColors:true, toneMapped:false});
}

// Build in local coordinates along each obstacle, then fit every bay to its ramp.
export function facility(b: Block) {
  let geometries = cache.get(b);
  if (!geometries) {
    geometries = buildFacility(b);
    cache.set(b, geometries);
  }
  return geometries.map((geometry,index) => {
    const mesh = new THREE.Mesh(geometry, surface());
    mesh.userData.overhead = index === 1;
    return mesh;
  });
}

function buildFacility(b: Block) {
  const parts: THREE.BufferGeometry[] = [];
  const alongZ = b.depth > b.width;
  const span = Math.max(b.width,b.depth);
  function put(g: THREE.BufferGeometry, tint: number, sign = -1) {
    if (alongZ) g.rotateY(-Math.PI/2);
    g.translate(b.x,0,b.z);
    const {position:p,normal:n,uv} = g.attributes;
    const rgb = new THREE.BufferAttribute(new Float32Array(p.count*3),3);
    const color = new THREE.Color(tint);
    for (let i=0;i<p.count;i++) {
      const y = p.getY(i);
      p.setY(i,y+yardHeight(p.getX(i),p.getZ(i)));
      const lit = tint === lamp || tint === alert || sign >= 0;
      const light = lit ? 1.3 : (.54+.4*n.getY(i)+.18*n.getX(i)-.12*n.getZ(i))*Math.min(1,.44+Math.max(0,y)*.72);
      rgb.setXYZ(i,color.r*light,color.g*light,color.b*light);
      if (sign >= 0) {
        uv.setXY(i,(sign%2)*.5+.004+uv.getX(i)*.492,1-(516+Math.floor(sign/2)*160+(1-uv.getY(i))*152)/2048);
      } else {
        uv.setXY(i,.01+.9*uv.getX(i),.77+.22*uv.getY(i));
      }
    }
    g.deleteAttribute("normal");
    g.setAttribute("color",rgb);
    parts.push(g);
  }
  function box(tint:number,x:number,y:number,z:number,w:number,h:number,d:number,angle=0) {
    put(new THREE.BoxGeometry(w,h,d).rotateZ(angle).translate(x,y,z),tint);
  }
  function cylinder(tint:number,x:number,y:number,z:number,r:number,h:number,horizontal=false) {
    put(new THREE.CylinderGeometry(r,r,h,12).rotateZ(horizontal ? Math.PI/2 : 0).translate(x,y,z),tint);
  }
  function placard(id:number,x:number,y:number,z:number,w:number) {
    box(black,x,y,z,w+.14,w*.31+.13,.14);
    put(new THREE.PlaneGeometry(w,w*.31).rotateY(Math.PI).translate(x,y,z-.076),0xffffff,id);
  }
  function cable(points:number[][],radius=.048,tint=black) {
    put(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points.map(([x,y,z])=>new THREE.Vector3(x,y,z))),16,radius,5),tint);
  }
  function beacon(x:number,y:number,z:number) {
    cylinder(black,x,y+.07,z,.19,.14);
    cylinder(alert,x,y+.245,z,.135,.21);
    cylinder(iron,x,y+.37,z,.15,.05);
  }
  function hatch(x:number,z:number,y:number,w:number) {
    box(black,x,y,z,w,.73,.11);
    for (let i=-2;i<=2;i++) box(steel,x,y+i*.126,z-.07,w-.08,.048,.095);
  }
  function gate(x:number,sign:number) {
    for (const s of [-1,1]) {
      const post=x+s*4.98;
      box(iron,post,2.38,0,.78,4.85,.94);
      box(steel,post,2.38,-.48,.57,4.74,.07);
      box(black,post,2.58,-.54,.35,3.8,.08);
      box(sign ? lamp : alert,post,2.9,-.59,.099,2.7,.035);
      box(black,post,.59,0,.92,1.3,1.02);
      for(let j=0;j<3;j++) box(gold,post,.34+j*.34,-.53,.81,.13,.06);
      beacon(post,4.89,0);
    }
    for (const y of [3.91,4.8]) box(iron,x,y,0,10.7,.21,.65);
    for(let i=0;i<10;i++) box(steel,x-4.5+i,4.36,0,1.31,.13,.21,i%2 ? .72 : -.72);
    for (const s of [-1,1]) {
      box(black,x+s*3.59,3.78,0,1.22,.22,.52);
      box(lamp,x+s*3.59,3.73,-.28,1,.11,.08);
      cable([[x+s*4.9,4.61,.3],[x+s*3.8,3.62,.35],[x+s*2.7,3.31,.38],[x+s*1.6,4.1,.3]]);
    }
    const warning = Math.ceil(signs.length/2)*2 + sign;
    placard(warning,x,4.51,-.47,5.25);
    for(const side of [-1,1]) {
      const px=x+side*3.58;
      box(black,px,4.49,-.43,1.77,.91,.16);
      for(let j=-2;j<=2;j++) box(gold,px+j*.31,4.49,-.52,.17,.75,.035,-side*.41);
      box(steel,px,4.99,-.48,1.77,.08,.28);
      box(iron,px,5.25,0,.14,.95,.18);
      box(black,px,5.67,-.13,1.23,.49,.53);
      for(let j=-1;j<=1;j++) box(lamp,px+j*.36,5.66,-.41,.29,.26,.05);
      cable([[px,5.64,.15],[px+side*.56,5.06,.21],[px+side*1.22,4.68,.26]],.037);
    }
    placard(sign,x,3.41,-.43,2.52);
    box(gold,x,3.78,-.31,9.17,.09,.07);
  }
  function wall() {
    const lab = b.z < -15 && Math.abs(b.x)<26;
    const ramp = Math.abs(b.x)===5;
    const h = ramp ? 1.32 : lab ? 3.42 : Math.abs(b.z)===36 ? 3.8 : 2.45;
    const count = Math.ceil(span/3.5), w = span/count;
    const stripe = lab ? teal : b.x < -18 ? red : gold;
    for (let j=0;j<count;j++) {
      const x = -span/2+w*(j+.5);
      box(iron,x,h/2-.13,0,w,h+.16,.7);
      box(lab ? edge : steel,x,h*.45,0,w-.12,h*.79,.79);
      box(black,x,.22,0,w,.58,.96);
      box(iron,x,h-.14,0,w,.22,.96);
      box(edge,x,h,0,w-.058,.088,.83);
      box(stripe,x,h*.76,0,w-.14,.18,.81);
      for (const s of [-1,1]) {
        box(iron,x+s*(w/2-.093),h/2,0,.16,h,.97);
        box(steel,x+s*(w/2-.093),h/2,-.49,.064,h,.045);
      }
      if (ramp) {
        for (const s of [-1,1]) {
          cylinder(iron,x+s*w*.43,h+.42,0,.065,.9);
          cylinder(stripe,x,h+.5+s*.38,0,.055,w,true);
        }
        box(lamp,x,h+.07,0,.7,.08,.28);
      } else if (j%3===0) {
        hatch(x,-.45,h*.46,w*.67);
        box(lamp,x,h*.86,-.46,.86,.072,.10);
      } else {
        box(black,x,h*.47,-.41,w-.41,h*.42,.10);
        box(lab ? 0x36777a : 0x264252,x,h*.47,-.47,w-.56,h*.36,.035);
        for (const dx of [-.24,0,.24]) box(iron,x+w*dx,h*.47,-.495,.066,h*.37,.04);
        box(lab ? lamp : edge,x,h*.63,-.51,w-.56,.046,.03);
      }
      if (!ramp && (lab || Math.abs(b.x)>=30)) {
        for (const s of [-1,1]) {
          cylinder(s>0 ? stripe : steel,x,h+.18,s*.2,.14,w,true);
          cylinder(iron,x+w*.35,h+.18,s*.2,.183,.14,true);
        }
      }
    }
    if (Math.abs(b.x)===34) placard(b.x>0 ? 3 : 2,0,1.56,-.56,3.75);
    if (Math.abs(b.z)===36 || Math.abs(b.z)===40) {
      placard(lab ? 4 : 5,0,h*.53,-.57,3.72);
      beacon(span*.38,h+.05,0);
    }
  }
  function reactor() {
    box(black,0,.15,0,4.75,.48,3.14);
    box(steel,0,.46,0,4.6,.18,2.98);
    for (const x of [-1.12,1.12]) {
      const breached = x>0 && b.x<0;
      cylinder(iron,x,.76,0,1,.46);
      cylinder(breached ? 0x6c2224 : 0x197777,x,2.18,0,.84,2.52);
      for (const y of [1,3.29,3.63]) cylinder(y===3.29 ? ivory : iron,x,y,0,1,.23);
      for (const y of [1.2,3.1]) cylinder(breached ? alert : lamp,x,y,0,.86,.068);
      for(let i=0;i<8;i++) {
        const a = i*Math.PI/4;
        const u=x+Math.sin(a)*.89,v=Math.cos(a)*.89;
        if (breached && v<-.4) continue;
        cylinder(steel,u,2.2,v,.083,2.35);
      }
      cylinder(steel,x,3.84,0,.75,.22);
      cylinder(black,x,3.98,0,.58,.14);
      for(let i=-3;i<=3;i++) box(steel,x+i*.127,4.07,0,.064,.06,.98-Math.abs(i)*.095);
      cable([[x,3.79,.45],[x,4.32,.97],[x,3.78,1.3],[x,.48,1.34]],.142,teal);
      if (breached) {
        cable([[x,3.34,-.85],[x+.28,2.56,-1.05],[x-.26,1.68,-1.42],[x,.1,-1.59]]);
        for (let i=0;i<11;i++) cylinder(0x501622,x+.4*Math.sin(i),.018,-1.7-i*.2,.45-i*.023,.018);
      }
    }
    box(iron,0,1.17,-1.16,.85,1.4,.51);
    box(lamp,0,1.48,-1.43,.62,.34,.04);
    for(let i=0;i<4;i++) box(i===1 ? alert : edge,-.24+i*.16,1.12,-1.43,.092,.09,.04);
    beacon(0,1.86,-1.15);
  }
  function labBench() {
    box(iron,0,1.62,1.26,4.97,3.46,.55);
    box(teal,0,1.81,.96,4.89,2.58,.1);
    box(steel,0,3.36,.63,5,.24,1.86);
    box(lamp,0,3.22,-.24,4.5,.1,.11);
    for (const s of [-1,1]) {
      box(steel,s*2.34,1.64,.18,.23,3.41,1.88);
      box(black,s*2.34,.66,-1.11,.26,1.43,.89);
      box(gold,s*2.34,1.3,-1.11,.28,.14,.91);
      box(iron,s*1.24,.5,.15,1.72,1.17,1.5);
      for (let j=0;j<3;j++) {
        box(ivory,s*1.24,.32+j*.29,-.62,1.62,.25,.12);
        box(iron,s*1.24,.36+j*.29,-.7,.45,.05,.06);
      }
      box(black,s*.95,2.23,.81,1.76,1.1,.23);
      box(0x163c45,s*.95,2.23,.68,1.61,.93,.05);
      for(let j=0;j<10;j++) box(j===3 ? alert : lamp,s*.95-.63+j*.14,2.24+.19*Math.sin(j*2.2),.64,.106,.08,.026);
      for(let j=0;j<4;j++) {
        const x=s*(1.21+j*.2);
        cylinder(edge,x,1.43,-.29,.082,.39);
        cylinder(j===1 ? red : teal,x,1.65,-.29,.077,.093);
      }
    }
    box(ivory,0,1.16,.05,4.59,.18,1.75);
    box(black,0,1.29,-.38,1,.06,.45);
    hatch(0,.965,2.2,.36);
    cable([[-1.45,1.28,-.48],[-.65,1.28,-.87],[-.23,.1,-1.1],[1,.07,-1.58],[2.34,.35,-1.44]]);
  }
  function crossing(id:number) {
    for(const y of [3.91,4.76]) box(iron,-11,y,0,17,.19,.53);
    for(let i=0;i<16;i++) box(steel,i-18.5,4.33,0,1.31,.1,.18,i%2 ? .69 : -.69);
    for(const s of [-1,1]) {
      const x=-11+s*6.8;
      box(black,x,3.8,0,1.8,.29,.46);
      box(lamp,x,3.74,-.24,1.48,.105,.05);
      cable([[-11+s*8.46,4.66,.15],[x,3.5,.16],[-11+s*4.85,3.17,.16],[-11+s*2.35,4.22,.16]]);
      beacon(-11+s*2.65,4.84,0);
    }
    placard(id,-11,4.4,-.37,5.25);
    box(gold,-11,3.48,-.35,5.34,.08,.08);
  }
  function plant() {
    const accent = b.kind==="silo" ? teal : b.kind==="radar" ? gold : red;
    box(iron,0,.24,0,6,.68,6);
    box(steel,0,.62,0,5.84,.12,5.84);
    if (b.kind==="radar") {
      cylinder(iron,0,1.3,0,2.18,1.34);
      cylinder(accent,0,1.76,0,2.22,.19);
      cylinder(black,0,2.05,0,1.53,.28);
      for(const s of [-1,1]) {
        box(steel,s*.98,3.55,0,.38,3.1,.76);
        box(iron,s*1.35,3.07,0,.28,2.6,.56,s*.33);
      }
      cylinder(iron,0,4.76,0,.54,2.82,true);
      // A concave ribbed dish tilted towards the approach road.
      const tilt=-.88;
      const dish=(g:THREE.BufferGeometry,tint:number)=>put(g.rotateX(tilt).translate(0,5.26,-.32),tint);
      const shell=new THREE.LatheGeometry([[0,0],[1,.09],[2,.36],[3,.84],[3,.97],[2,.48],[1,.21],[0,.12]].map(([r,y])=>new THREE.Vector2(r,y)),24);
      dish(shell,edge);
      dish(new THREE.TorusGeometry(3,.093,6,36).rotateX(Math.PI/2).translate(0,.94,0),iron);
      for(let i=0;i<12;i++){
        const angle=i*Math.PI/6;
        dish(new THREE.BoxGeometry(2.84,.075,.075).rotateZ(.285).translate(1.59,.57,0).rotateY(angle),steel);
        if(i%3===0) dish(new THREE.BoxGeometry(3.15,.064,.064).rotateZ(-.51).translate(1.35,1.72,0).rotateY(angle),iron);
      }
      dish(new THREE.CylinderGeometry(.21,.32,.61,10).translate(0,2.45,0),black);
      dish(new THREE.CylinderGeometry(.2,.2,.17,10).translate(0,2.83,0),alert);
    } else if (b.kind==="silo") {
      cylinder(steel,0,4,0,2.54,6.7);
      put(new THREE.SphereGeometry(2.53,16,6,0,Math.PI*2,0,Math.PI/2).scale(1,.46,1).translate(0,7.3,0),edge);
      for(const y of [1,3.3,5.6,7.28]) cylinder(iron,0,y,0,2.62,.16);
      cylinder(accent,0,6.55,0,2.56,.95);
      for(const x of [-.35,.35]) cylinder(iron,x,4.3,-2.62,.063,7.5);
      for(let i=0;i<21;i++) cylinder(edge,0,.86+i*.34,-2.63,.045,.72,true);
      for(const s of [-1,1]) {
        cable([[s*2,.68,-2],[s*2,3.8,-2],[s*1.9,4.1,-2],[s*1.5,4.1,-1.85]],.19,iron);
        beacon(s*1.5,7.98,0);
      }
    } else {
      box(iron,0,2.78,0,5.74,4.3,5.72);
      for(const x of [-1.37,1.37]) {
        cylinder(steel,x,5.14,0,1.16,.52);
        cylinder(iron,x,6.7,0,.85,3);
        cylinder(red,x,7.48,0,.88,.48);
        cylinder(black,x,8.19,0,.98,.18);
        beacon(x,8.3,0);
        put(new THREE.CylinderGeometry(1.24,1.24,.15,18).rotateX(Math.PI/2).translate(x,2.86,-2.89),black);
        for(let i=0;i<8;i++) put(new THREE.BoxGeometry(.37,.96,.08).rotateZ(-.34).translate(0,.61,0).rotateZ(i*Math.PI/4).translate(x,2.86,-3),steel);
        put(new THREE.CylinderGeometry(.31,.31,.16,10).rotateX(Math.PI/2).translate(x,2.86,-3.05),accent);
        for(let i=-5;i<=5;i++) box(iron,x+i*.19,2.86,-3.13,.044,2.24,.045);
      }
      box(alert,0,4.55,-2.9,5.1,.078,.09);
    }
    for(const s of [-1,1]) {
      box(black,s*2.56,.66,-2.79,.58,1.25,.42);
      box(accent,s*2.56,.79,-3.02,.52,.57,.07);
      box(lamp,s*2.56,1.19,-3.02,.45,.12,.08);
    }
  }
  function freight() {
    const half = Math.min(b.width,b.depth)/2;
    const paint = b.kind==="cargo" ? 0x98442e : 0x386170;
    box(paint,0,1.21,0,span-.1,2.52,half*2-.15);
    const ribs=Math.round(span/.34);
    for(let i=0;i<ribs;i++){
      const x=span*((i+.5)/ribs-.5);
      box(paint,x,1.34,0,.135,2.33,half*2-.055);
    }
    for(const side of [-1,1]){
      box(iron,0,1.29+side*1.22,0,span,.15,half*2);
      box(steel,side*(span/2-.09),1.29,0,.18,2.6,half*2+.02);
      for(const row of [.22,2.34]) box(gold,side*(span/2-.09),row,-half-.025,.17,.16,.04);
      box(iron,side*(span/2-.42),1.29,-half,.08,2.32,.08);
    }
    // Cargo doors at both ends: two ribbed leaves, their locking bars and handles.
    const door = b.kind==="cargo" ? 0x7e3625 : 0x2b4d5b;
    for(const side of [-1,1]){
      const face=side*span/2;
      box(black,face,1.29,0,.05,2.26,half*2-.24);
      for(const leaf of [-1,1]){
        const z=leaf*half*.46, w=half*.82;
        box(door,face+side*.02,1.29,z,.08,2.12,w);
        for(const y of [.55,1.04,1.54,2.03]) box(paint,face+side*.07,y,z,.05,.17,w-.12);
        for(const s of [-1,1]){
          cylinder(edge,face+side*.12,1.29,z+s*w*.27,.034,2.36);
          box(black,face+side*.13,1.18,z+s*w*.27,.07,.08,.3);
          for(const y of [.3,2.28]) box(iron,face+side*.11,y,z+s*w*.27,.09,.1,.17);
        }
        box(gold,face+side*.075,1.9,leaf*half*.86,.05,.5,.07);
      }
    }
    placard(b.kind==="cargo"?4:3,0,1.46,-half-.034,2.46);
    for(let i=0;i<6;i++) box(gold,i*.2-.5,.82,-half-.045,.11,.21,.03,.45);
  }
  if (b.kind==="cargo" || b.kind==="freight") freight();
  else if (b.kind==="wall") wall();
  else if (b.kind==="radar" || b.kind==="silo" || b.kind==="turbine") plant();
  else if (b.z===-34) reactor();
  else if (b.z===-27) labBench();
  else {
    box(iron,0,.18,0,2.8,.54,2.8);
    box(steel,0,.49,0,2.64,.13,2.64);
    for (const s of [-1,1]) {
      box(black,s*.85,.81,-1.05,.86,1.2,.48);
      hatch(s*.85,-1.32,.81,.77);
      box(gold,s*.85,1.33,-1.32,.78,.08,.08);
    }
  }
  const result = [mergeGeometries(parts)];
  if (b.kind === "wall" && b.x > 0 && Math.abs(b.z) === 12) {
    parts.length = 0;
    gate(-b.x,b.z>0 ? 0 : 1);
    result.push(mergeGeometries(parts));
  }
  const crossingIndex = stations.findIndex(s=>s.x+11===b.x && s.z===b.z);
  if (crossingIndex >= 0) {
    parts.length=0;
    crossing(6+crossingIndex);
    result.push(mergeGeometries(parts));
  }
  return result;
}
