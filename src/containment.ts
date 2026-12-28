import * as THREE from "three";
import { blocks } from "./sim/yard";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";

const iron = 0x182634, steel = 0x607583, enamel = 0xd5cfaf, rubber = 0x080f19;
const amber = 0xffb039, alarm = 0xff4121, blood = 0x71141a;
let cached: THREE.BufferGeometry[] | undefined;
const material = new THREE.MeshBasicMaterial({vertexColors:true, toneMapped:false});

export function containment() {
  cached ??= buildContainment();
  return cached.map((geometry, index) => {
    const mesh = new THREE.Mesh(geometry, material);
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
    const normal = geo.attributes.normal;
    const rgb = new Float32Array(normal.count * 3);
    color.setHex(tint);
    for (let i = 0; i < normal.count; i++) {
      const light = tint === alarm ? 1 : .53 + .46 * normal.getY(i) + .17 * normal.getX(i) - .16 * normal.getZ(i);
      rgb[3*i] = color.r * light;
      rgb[3*i+1] = color.g * light;
      rgb[3*i+2] = color.b * light;
    }
    geo.setAttribute("color", new THREE.BufferAttribute(rgb, 3));
    geo.deleteAttribute("uv");
    geo.deleteAttribute("normal");
    pieces.push(geo);
  }
  function box(tint: number, x: number, y: number, z: number, w: number, h: number, d: number, yaw = 0, tilt = 0) {
    bake(new THREE.BoxGeometry(w,h,d).rotateZ(tilt).rotateY(yaw).translate(x,y,z), tint);
  }
  function drum(tint: number, x: number, y: number, z: number, r: number, h: number) {
    bake(new THREE.CylinderGeometry(r,r,h,10).translate(x,y,z), tint);
  }
  function hose(tint: number, radius: number, path: [number,number,number][]) {
    const curve = new THREE.CatmullRomCurve3(path.map(p => new THREE.Vector3(...p)));
    bake(new THREE.TubeGeometry(curve,path.length*4,radius,5),tint);
  }

  for (const x of [6.75,8.6]) {
    const sealed = x > 8;
    drum(iron,x,.18,10.5,.78,.36);
    drum(steel,x,.42,10.5,.7,.13);
    drum(rubber,x,.515,10.5,.63,.07);
    box(iron,x,1.53,10.99,.92,2.4,.34);
    box(sealed ? 0x338b8d : 0x631e24,x,1.58,10.8,.74,2.02,.08);
    for (const side of [-1,1]) {
      box(steel,x+.57*side,1.6,10.61,.14,2.27,.28);
      box(sealed ? 0x9fe5da : alarm,x+.57*side,1.63,10.46,.06,1.78,.04);
      box(enamel,x+side*.47,sealed ? 1.53 : .81,10.12,.105,sealed ? 2.15 : .74,.15,0,sealed ? 0 : -.42*side);
      box(iron,x+side*.46,1.57,10.36,.34,.23,.31,0,sealed ? 0 : side*.8);
    }
    if (sealed) {
      drum(0x686f61,x,2.04,10.45,.223,.43);
      box(0x293f47,x,1.52,10.49,.62,.68,.44);
      for (const side of [-1,1]) box(iron,x+side*.16,.91,10.5,.24,.77,.31);
      for (const y of [1.01,1.69]) box(steel,x,y,10.04,1.03,.13,.09);
      box(rubber,x,2,10.239,.34,.15,.08);
    } else {
      hose(rubber,.047,[[x,2.57,10.43],[x-.2,2.12,10.22],[x+.04,1.91,10.11],[x+.29,2.17,10.21]]);
      box(blood,x-.14,.557,10.35,.54,.016,.54,.32);
      for (let i=0;i<4;i++) box(blood,x-.22+i*.099,1.5+i*.08,10.747,.04,.5,.04,0,-.34);
    }
    drum(iron,x,2.65,10.5,.73,.26);
    drum(enamel,x,2.85,10.5,.71,.18);
    drum(steel,x,2.99,10.5,.55,.12);
    drum(alarm,x,3.11,10.5,.19,.15);
    box(rubber,x,2.83,9.816,.63,.13,.04);
    for (const dx of [-.2,0,.2]) box(amber,x+dx,2.83,9.789,.085,.12,.02,0,-.42);
  }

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
  for (const x of [-8.54,-7.56]) box(iron,x,.979,10.52,.15,.033,1.09);
  box(blood,-8.22,.982,10.25,.54,.025,.59,.3);
  for (let i=0;i<4;i++) box(blood,-8.38+i*.11,.85,9.902,.074,.15+i*.06,.035);
  box(iron,-6.37,.52,10.55,.91,1.04,1.27);
  box(enamel,-6.37,.58,9.9,.81,.74,.08);
  box(blood,-6.37,.58,9.85,.19,.56,.035);
  box(blood,-6.37,.58,9.845,.53,.18,.035);
  box(steel,-6.37,1.41,10.49,.86,.75,.7);
  box(rubber,-6.37,1.44,10.12,.73,.52,.06);
  box(alarm,-6.37,1.35,10.081,.57,.035,.02);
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
