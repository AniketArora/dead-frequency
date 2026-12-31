import { cameraPosition, normalWorld, positionWorld, texture, vec2, vec3 } from "three/tsl";
import type { MeshLambertNodeMaterial, Node } from "three/webgpu";
import { weathered } from "./sculpt";
import { machinedBox } from "./machined";
import * as THREE from "three";
import { blocks } from "./sim/yard";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";

const iron = 0x182634, steel = 0x607583, enamel = 0xd5cfaf, rubber = 0x080f19;
const alarm = 0xff4121, blood = 0x71141a;
let cached: THREE.BufferGeometry[] | undefined;

// A seamless patch of aggregate, oxide blooms and runoff. The relief is baked
// once so the close checkpoint surfaces need only one additional texture read.
let patina:THREE.DataTexture | undefined;
export function exposureWear() {
  if(!patina) {
    const n=512, tile=new Uint8ClampedArray(n*n*4);
    let seed=8077;
    const random=()=> (seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296;
    for(let i=0;i<tile.length;i+=4) {
      const grit=184+69*random();
      tile[i]=grit; tile[i+1]=grit; tile[i+2]=grit; tile[i+3]=255;
    }
    function stain(x:number,y:number,w:number,h:number,amount:number,rust:number) {
      for(let j=-h;j<=h;j++) for(let i=-w;i<=w;i++) {
        const f=1-i*i/(w*w)-j*j/(h*h);
        if(f<=0) continue;
        const k=4*(((x+i)&511)+n*((y+j)&511));
        const depth=amount*f*(.65+.65*random());
        tile[k]-=depth*(1-rust);
        tile[k+1]-=depth;
        tile[k+2]-=depth*(1+rust*.42);
      }
    }
    for(let i=0;i<1960;i++) {
      const size=1+Math.floor(random()**4*23);
      stain(random()*n,random()*n,size,size,random()*87-25,random()*.72);
    }
    for(let i=0;i<360;i++) {
      const x=random()*n,y=random()*n;
      const length=3+Math.floor(random()**2*76);
      stain(x,y,1+Math.floor(random()*4),length,15+random()*42,.42);
      if(i%4===0) stain(x,y+length*.58,4,3,118,.51);
    }
    for(let i=0;i<18;i++) {
      let x=random()*n,y=random()*n;
      const dx=random()*2-1;
      for(let j=0;j<52;j++) {
        x+=dx+random()*2-1; y-=random()*1.7;
        stain(x,y,1,1,100-j,.08);
      }
    }
    patina=new THREE.DataTexture(new Uint8Array(tile.buffer),n,n);
    patina.wrapS=patina.wrapT=THREE.RepeatWrapping;
    patina.magFilter=THREE.LinearFilter;
    patina.minFilter=THREE.LinearMipmapLinearFilter;
    patina.generateMipmaps=true;
    patina.needsUpdate=true;
  }
  const along=positionWorld.x.add(positionWorld.z.mul(.91));
  const vertical=positionWorld.y.add(positionWorld.z.mul(normalWorld.y));
  return texture(patina,vec2(along,vertical).mul(.256)).rgb;
}

let pipeMaterial: MeshLambertNodeMaterial | undefined;
function pipeFinish() {
  if(pipeMaterial) return pipeMaterial;
  pipeMaterial=weathered().clone();
  const grain=exposureWear();
  const base=pipeMaterial.colorNode as Node<"vec3">;
  pipeMaterial.colorNode=base.mul(grain);
  const half=cameraPosition.sub(positionWorld).normalize().add(vec3(.32,.68,-.66)).normalize();
  const specular=normalWorld.dot(half).max(0).pow(32).mul(grain.b.pow(3));
  pipeMaterial.emissiveNode=(pipeMaterial.emissiveNode as Node<"vec3">).mul(grain)
    .add(vec3(.19,.2,.22).mul(specular));
  return pipeMaterial;
}

export function containment() {
  cached ??= buildContainment();
  return cached.map((geometry, index) => {
    const mesh = new THREE.Mesh(geometry, index===0 ? pipeFinish() : weathered());
    const side = index === 0 ? 1 : -1;
    const block = blocks.find(b => b.kind === "prop" && b.x*side > 0 && b.z > 0 && b.z < 12);
    if (block && index < 2) {
      mesh.scale.z = block.depth / 1.65;
      mesh.position.z = block.z - 10.5 * mesh.scale.z;
    }
    return mesh;
  });
}

function buildContainment() {
  const groups: THREE.BufferGeometry[] = [];
  const pieces: THREE.BufferGeometry[] = [];
  const color = new THREE.Color();
  function bake(geo: THREE.BufferGeometry, tint: number) {
    const {normal,position} = geo.attributes;
    const rgb = new Float32Array(normal.count * 3);
    color.setHex(tint);
    for (let i = 0; i < normal.count; i++) {
      const light = tint === alarm ? 1 : .55 + .45 * Math.min(1, Math.max(0,position.getY(i)) * 1.8);
      rgb[3*i] = color.r * light;
      rgb[3*i+1] = color.g * light;
      rgb[3*i+2] = color.b * light;
    }
    geo.setAttribute("color", new THREE.BufferAttribute(rgb, 3));
    geo.deleteAttribute("uv");
    geo.setAttribute("glow", new THREE.BufferAttribute(new Float32Array(normal.count).fill(tint===alarm ? 2.4 : 0), 1));
    pieces.push(geo);
  }
  function box(tint: number, x: number, y: number, z: number, w: number, h: number, d: number, yaw = 0, tilt = 0) {
    const size=Math.min(w,h,d);
    const shape=size>.065 ? machinedBox(w,h,d,Math.min(.065,size*.22),1) : new THREE.BoxGeometry(w,h,d);
    bake(shape.rotateZ(tilt).rotateY(yaw).translate(x,y,z), tint);
  }
  function drum(tint: number, x: number, y: number, z: number, r: number, h: number) {
    bake(new THREE.CylinderGeometry(r,r,h,r>.45 ? 28 : 14).translate(x,y,z), tint);
  }
  function hose(tint: number, radius: number, path: [number,number,number][]) {
    const curve = new THREE.CatmullRomCurve3(path.map(p => new THREE.Vector3(...p)));
    bake(new THREE.TubeGeometry(curve,path.length*6,radius,7),tint);
  }

  // Twin pressure vessels behind the feed lines.
  for(const x of [6.45,8.19]) {
    const z=11.26, paint=x<7?0x5b625e:0x56554b;
    const profile=[[0,0],[.62,0],[.69,.13],[.71,.32],[.71,3.92],[.69,4.1],
      [.64,4.21],[.54,4.32],[.39,4.39],[.21,4.43],[0,4.44]];
    bake(new THREE.LatheGeometry(profile.map(([r,y])=>new THREE.Vector2(r,y)),48).translate(x,0,z),paint);
    for(const y of [.25,1.08,3.24,4.01]) {
      drum(iron,x,y,z,.756,.136);
      drum(steel,x,y+.07,z,.761,.025);
      for(let j=0;j<12;j++) {
        const a=j*Math.PI/6;
        bake(new THREE.SphereGeometry(.044,5,3).translate(x+.76*Math.sin(a),y,z+.76*Math.cos(a)),steel);
      }
    }
    drum(iron,x,4.46,z,.29,.16);
    drum(steel,x,4.56,z,.36,.065);
    drum(0x785134,x,3.68,z,.716,.14);
    drum(steel,x,3.54,z,.717,.038);
    for(const d of [-1,1]) {
      const u=x+d*.48;
      drum(iron,u,2.25,z-.56,.037,3.49);
      for(const y of [.68,1.34,2.81,3.76]) drum(steel,u,y,z-.56,.068,.071);
    }
    box(iron,x,2.77,z-.72,.52,.33,.06);
    for(let i=0;i<3;i++) box(steel,x-.033*i,2.86-i*.073,z-.76,.37-i*.056,.027,.018);
    hose(iron,.066,[[x,4.56,z],[x,4.81,z],[x+.48,4.81,z],[x+.71,4.57,z],[x+.74,3.3,z]]);
  }
  for (const [x, y, radius] of [[6.7, 3.12, .22], [7.64, 2.16, .31], [8.6, 1.34, .18]]) {
    const oxide = y>3 ? 0x754231 : y>2 ? 0x664737 : 0x4c5654;
    const z = 10.44;
    drum(oxide, x, (y - .45) / 2, z, radius, y - .45);
    bake(new THREE.TorusGeometry(.45, radius, 18, 12, Math.PI / 2)
      .rotateZ(Math.PI / 2).translate(x + .45, y - .45, z), oxide);
    const end = 9.56;
    bake(new THREE.CylinderGeometry(radius, radius, end - x - .45, 36)
      .rotateZ(Math.PI / 2).translate((end + x + .45) / 2, y, z), oxide);
    bake(new THREE.TorusGeometry(.45, radius, 18, 12, Math.PI / 2)
      .rotateX(-Math.PI / 2).translate(end, y, z + .45), oxide);
    bake(new THREE.CylinderGeometry(radius, radius, .7, 36)
      .rotateX(Math.PI / 2).translate(end + .45, y, z + .8), oxide);
    for (const h of [.16, y - .56]) {
      drum(iron, x, h, z, radius + .072, .16);
      drum(steel, x, h + .07, z, radius + .083, .037);
    }
    for (const dx of [.56, end - x - .1]) {
      for(const side of [-1,1]) {
        bake(new THREE.CylinderGeometry(radius+.082,radius+.082,.054,18)
          .rotateZ(Math.PI/2).translate(x+dx+side*.043,y,z),side===1?iron:steel);
      }
      for(let j=0;j<8;j++) {
        const a=j*Math.PI/4, r=radius+.048;
        bake(new THREE.CylinderGeometry(.026,.026,.188,6).rotateZ(Math.PI/2)
          .translate(x+dx,y+r*Math.cos(a),z+r*Math.sin(a)),0x81776a);
      }
    }
    box(iron, x, .14, z, radius * 2 + .34, .31, radius * 2 + .34);
  }
  for(const [x,y,angle] of [[7.57,3.57,.84],[8.93,2.65,-.42]]) {
    drum(steel,x,y-.25,10.36,.055,.48);
    for(const [color,r,z] of [[iron,.232,10.32],[steel,.199,10.23],[enamel,.167,10.19]]) {
      bake(new THREE.CylinderGeometry(r,r,.08,24).rotateX(Math.PI/2).translate(x,y,z),color);
    }
    for(let i=-3;i<=3;i++) {
      const a=i*.68;
      box(i===-3?blood:iron,x-Math.sin(a)*.133,y+Math.cos(a)*.133,10.142,.018,.045,.02,0,a);
    }
    box(blood,x-Math.sin(angle)*.06,y+Math.cos(angle)*.06,10.12,.024,.15,.025,0,angle);
  }
  for(const d of [-1,1]) {
    const u=7.49+d*.055;
    hose(d>0?steel:rubber,.029,[[u,4.03,10.96],[u,3.48,10.25],[u+.21,3.03,10.02],
      [u+.53,2.66,10.07],[u+.83,2.07,9.96],[u+.65,.28,10.02],[u+.74,.1,10.59]]);
  }
  box(iron, 6.7, 1.09, 10.1, .12, .12, .56);
  bake(new THREE.TorusGeometry(.31, .038, 12, 40).translate(6.7, 1.09, 9.8), 0x9c3821);
  for (const tilt of [0, Math.PI / 3, -Math.PI / 3]) box(0xa93320, 6.7, 1.09, 9.8, .61, .042, .056, 0, tilt);

  groups.push(mergeGeometries(pieces));
  pieces.length = 0;
  for (const x of [-9.23,-7.21]) {
    for (const z of [10.08,10.96]) {
      drum(rubber,x,.11,z,.108,.2);
      box(steel,x,.43,z,.085,.63,.085);
    }
    box(iron,x,.34,10.52,.12,.09,.96);
  }
  box(steel,-8.22,.75,10.52,2.72,.14,1.22);
  box(enamel,-8.22,.883,10.52,2.53,.17,1.07);
  box(0xa6b6b5,-9.12,1.034,10.52,.55,.15,.82,.09);
  for(const x of [-9.26,-7.19]) {
    for(const z of [10.01,11.02]) box(steel,x,.97,z,.05,.52,.05);
    box(steel,x,1.22,10.52,.05,.05,1.06);
  }
  hose(0x71412c,.013,[[-9.15,2.23,10.8],[-9.19,1.68,10.73],[-8.94,1.02,10.24],[-8.5,1.01,10.33]]);
  for (const x of [-8.54,-7.56]) box(iron,x,.979,10.52,.15,.033,1.09);
  for(let i=0;i<18;i++) {
    const r=.06+.085*Math.cos(i*2.7)**2;
    bake(new THREE.CylinderGeometry(r,r,.018,8).scale(1.5,1,1)
      .translate(-8.24+Math.sin(i*1.7)*.32,.977+i*.0006,10.24+.17*Math.cos(i)),blood);
  }
  for (let i=0;i<4;i++) box(blood,-8.38+i*.11,.85,9.902,.074,.15+i*.06,.035);
  box(iron,-6.37,.52,10.55,.91,1.04,1.27);
  box(enamel,-6.37,.58,9.9,.81,.74,.08);
  box(blood,-6.37,.58,9.85,.19,.56,.035);
  box(blood,-6.37,.58,9.845,.53,.18,.035);
  box(steel,-6.37,1.41,10.49,.86,.75,.7);
  box(rubber,-6.37,1.44,10.12,.73,.52,.06);
  for(let i=0;i<4;i++) box(0x264039,-6.37,1.31+i*.092,10.086,.65,.008,.01);
  box(alarm,-6.37,1.42,10.081,.57,.022,.02);
  for(const d of [-1,1]) {
    bake(new THREE.CylinderGeometry(.046,.046,.054,12).rotateX(Math.PI/2).translate(-6.37+d*.29,1.107,10.132),rubber);
    box(steel,-6.37+d*.4,1.83,10.5,.04,.32,.045);
  }
  box(rubber,-6.37,1.99,10.5,.84,.065,.082);
  hose(iron,.034,[[-6.3,1.3,10.43],[-6.8,1.08,10.14],[-7.04,.62,9.83],[-7.57,1.02,10.14]]);
  box(steel,-9.48,1.41,10.88,.053,2.7,.053);
  box(steel,-9.29,2.74,10.88,.48,.05,.05);
  box(enamel,-9.15,2.43,10.88,.27,.54,.12);
  box(blood,-9.15,2.32,10.811,.23,.25,.03);

  groups.push(mergeGeometries(pieces));
  pieces.length = 0;
  for (const side of [-1,1]) {
    box(rubber,2.45*side,.012,12.42,4.14,.024,.57);
    for (const z of [12.16,12.68]) box(steel,2.45*side,.03,z,4.14,.035,.052);
    for (let i=0;i<24;i++) {
      const x = side*(.49+i*.17);
      box(i%6 === 0 ? 0x819098 : 0x364653,x,.032,12.42,.082,.033,.46);
    }
    for (let i=0;i<6;i++) box(0xbb7928,side*(2.45+.34*i),.018,12.9,.17,.025,.28,side*.54);
  }
  hose(rubber,.044,[[-6.25,.38,10.28],[-6,.054,10.51],[-3.67,.054,11.12],[-2.63,.054,10.73],[-2.37,.054,11.34],[-3.51,.055,11.66],[-4.8,.08,12]]);
  hose(0x9e461d,.033,[[-6.35,.2,10.28],[-6,.045,10.3],[-3.63,.045,11],[-2.42,.046,10.48],[-2.13,.048,11.5],[-3.72,.048,11.8],[-4.8,.08,12]]);
  for (let i=0;i<29;i++) {
    const x = 5.94 - i*.14;
    const z = 10.77 + .32*Math.sin(i*2.7) - i*.037;
    const size = .05 + .14*(1+Math.cos(i*1.67));
    box(i%3 ? 0x50111b : blood,x,.008+i*.0004,z,size*1.75,.012,size,-.22);
  }
  for (let i=0;i<15;i++) {
    const x = (i%2 ? -1 : 1)*(2.68+1.94*Math.sin(i*2.17)**2);
    const z = 9.18+2.56*Math.cos(i*1.97)**2;
    box(i%3 ? 0x95afb2 : enamel,x,.028,z,.09+(i%4)*.06,.019,.16,i*1.83);
  }

  groups.push(mergeGeometries(pieces));
  return groups;
}
