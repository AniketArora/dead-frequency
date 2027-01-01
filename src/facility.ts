import { exposureWear } from "./containment";
import { machinedBox } from "./machined";
import { checkpoint } from "./town";
import * as THREE from "three";
import { MeshStandardNodeMaterial, type MeshLambertNodeMaterial, type Node } from "three/webgpu";
import { attribute, bumpMap, float, mix, normalWorld, positionWorld, smoothstep, texture, uv, vec2 } from "three/tsl";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { type Block, stations, yardHeight, yardPlan } from "./sim/yard";
import { localLight, outdoorProbe, poolSheen } from "./local-light";

const black = 0x101a22, iron = 0x283641, steel = 0x637681, edge = 0xadc2c0;
const ivory = 0xd7d5bc, gold = 0xe7a137, red = 0xa53522, teal = 0x287a7d;
const lamp = 0xffda94, alert = 0xff4018;
const signs = ["RELAY", "LAB 03", "INTAKE", "FREIGHT", "ISOLATION", "POWER", ...stations.map(s=>s.name),"STATION","DANGER","TRIAGE"];
/** The authored compound's one-off pieces sit at exact coordinates. A generated station has none of them. */
const authored = () => !yardPlan();
/** Sign colours, in the atlas's station order, whatever layout is standing when the atlas is drawn. */
const stationColors = stations.map(s => s.color);
const cache = new WeakMap<Block, THREE.BufferGeometry[]>();
let material: MeshStandardNodeMaterial;
let bunkerMaterial: MeshLambertNodeMaterial | undefined;

function metalTrim() {
  const size = 64;
  const pixels = new Uint8Array(size * size * 4);
  let state = 39841;
  const roll = () => (state = (Math.imul(state, 1664525) + 1013904223) >>> 0) / 4294967296;
  for (let y = 0; y < size; y++) {
    const brush = roll();
    for (let x = 0; x < size; x++) {
      const pit = roll(), fleck = roll();
      pixels.set([fleck * 255, (brush * .85 + pit * .15) * 255, pit * 255, 255], (y * size + x) * 4);
    }
  }
  const map = new THREE.DataTexture(pixels, size, size);
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.generateMipmaps = true;
  map.minFilter = THREE.LinearMipmapLinearFilter;
  map.magFilter = THREE.LinearFilter;
  map.needsUpdate = true;
  return map;
}

const checkpointLight = () => {
  const light = localLight(false);
  const reach = positionWorld.y.sub(1.5).max(0).mul(.17).oneMinus().saturate();
  return light.rgb.mul(reach);
};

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
    if(i===14) {
      c.fillStyle="#242723";c.fillRect(x+4,y+4,504,152);
      c.fillStyle="#78321f";c.fillRect(x+370,y+8,134,144);
      c.fillStyle="#cec7a9";c.textAlign="center";c.font="900 112px sans-serif";
      c.fillText(text,x+185,y+119,312);
      c.font="900 128px sans-serif";c.fillText("07",x+437,y+126,117);
      for(const u of [57,118,184,257,314,408,466]) { c.fillStyle=u>370?"#78321f":"#242723"; c.fillRect(x+u,y+25,3,111); }
      c.fillStyle="#828075";c.fillRect(x+20,y+13,328,4);c.fillRect(x+20,y+143,328,4);
      for(const u of [12,500]) for(const v of [13,147]) {
        c.fillStyle="#100f0e"; c.beginPath(); c.arc(x+u,y+v,5,0,Math.PI*2); c.fill();
      }
      return;
    }
    if(i===15 || i===16) {
      c.fillStyle=i===15?"#ddaa42":"#d6ceae"; c.fillRect(x+6,y+6,500,148);
      c.fillStyle=i===15?"#201d1b":"#891e14";
      c.fillRect(x+66,y+24,33,112); c.fillRect(x+26,y+63,113,34);
      c.font="900 99px sans-serif"; c.textAlign="center";
      c.fillText(text,x+321,y+115,324);
      return;
    }
    c.fillStyle = stationColors[i-6] ?? (i === 1 || i === 4 ? "#76e7d5" : "#ffbc4c");
    c.fillRect(x+12,y+12,110,136);
    c.font = "900 86px sans-serif";
    c.textAlign = "center";
    c.fillText(text,x+313,y+112,330);
    c.fillStyle = "#10212c";
    c.fillText(["01","03","04","02","07","06"][i] ?? String(i+4),x+67,y+112,92);
  });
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
  // Enamel wears through around the lip and under the fixing bolts.
  for(let i=0;i<720;i++) {
    const x=random()*512, y=1632+random()*160;
    const edge=Math.min(x,512-x,y-1632,1792-y);
    c.fillStyle=edge<13?"#2d1f19b8":"#15191960";
    c.fillRect(x,y,1+random()*6,1+random()*3);
    if(edge<12 && i%4===0) c.fillRect(x,y,1+random()*4,random()*57);
  }
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  // Painted steel under rain. The scene lights, the reflection probe and the screen-space reflections do the shading;
  // the lamp pools the scene lights cannot carry are added as emission, as on the scanned props.
  material = new MeshStandardNodeMaterial();
  material.name = "Station 07 painted steel";
  const paint = texture(map, uv()).rgb.mul(attribute("color", "vec3")).mul(exposureWear().mul(.79).add(.24));
  const trim = attribute("trim", "vec3");
  const grain = texture(metalTrim(), vec2(positionWorld.x.add(positionWorld.z).mul(1.7), positionWorld.y.mul(1.3)));
  const rim = trim.xy.min(trim.xy.oneMinus());
  const edge = smoothstep(.008, .14, rim.x.min(rim.y)).oneMinus();
  const chipped = smoothstep(.67, .91, grain.r.add(edge.mul(.31))).mul(trim.z);
  // Water sits on the tops and streaks down the faces in the brushed direction, darkening and glazing the paint.
  const wet = normalWorld.y.max(0).mul(.5).add(grain.g.mul(.35)).add(.15).saturate();
  const bare = mix(paint, grain.b.mul(.08).add(.2), chipped.mul(.58));
  material.colorNode = bare.mul(wet.mul(-.2).add(1));
  const roughness = mix(mix(.74, .26, chipped), .14, wet.mul(.7)).add(grain.b.mul(.12).sub(.06));
  material.roughnessNode = roughness;
  material.metalnessNode = chipped.mul(.85);
  // Paint stands proud of the steel it has flaked from, and both carry the pitting.
  material.normalNode = bumpMap(grain.b.mul(.35).add(chipped.oneMinus().mul(.65)), float(.035));
  material.envMap = outdoorProbe();
  material.envMapIntensity = .75;
  // The moon barely reaches a vertical face, so a low sky fill stands in for the light the night bake would carry.
  material.emissiveNode = bare.mul(.3).add(bare.sqrt().mul(checkpointLight()).mul(.95))
    .add(poolSheen(normalWorld, roughness, mix(float(.04), float(.5), chipped), checkpointLight()));
  return material;
}

// Build in local coordinates along each obstacle, then fit every bay to its ramp.
export function facility(b: Block) {
  const entrance = b.kind === "wall" && (authored() && b.z === 12);
  let geometries = cache.get(b);
  if (!geometries) {
    geometries = buildFacility(b);
    cache.set(b, geometries);
  }
  const meshes: THREE.Mesh[] = geometries.map((geometry,index) => {
    const mesh = new THREE.Mesh(geometry, surface());
    mesh.userData.overhead = index === 1 || entrance;
    return mesh;
  });
  if (entrance) {
    const bunker = checkpoint(b);
    if (!bunkerMaterial) {
      bunkerMaterial = (bunker.material as MeshLambertNodeMaterial).clone();
      const base = (bunkerMaterial.colorNode as Node<"vec3">).mul(exposureWear());
      bunkerMaterial.colorNode = base;
      bunkerMaterial.emissiveNode = (bunkerMaterial.emissiveNode as Node<"vec3">).add(base.sqrt().mul(checkpointLight()).mul(.74));
    }
    bunker.material = bunkerMaterial;
    meshes.push(bunker);
  }
  return meshes;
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
    const trim = new THREE.BufferAttribute(new Float32Array(p.count*3),3);
    const color = new THREE.Color(tint);
    const wear = sign >= 0 ? 0 : tint === 0xbd6032 || tint === 0xe58a4d || tint === gold ? 1
      : tint === iron || tint === steel || tint === edge ? .45 : 0;
    for (let i=0;i<p.count;i++) {
      const y = p.getY(i);
      p.setY(i,y+yardHeight(p.getX(i),p.getZ(i)));
      const lit = tint === lamp || tint === alert || sign >= 0;
      const light = lit ? (sign>=14 ? .94 : 1.3) : (.54+.4*n.getY(i)+.18*n.getX(i)-.12*n.getZ(i))*Math.min(1,.44+Math.max(0,y)*.72);
      rgb.setXYZ(i,color.r*light,color.g*light,color.b*light);
      trim.setXYZ(i, uv.getX(i), uv.getY(i), wear);
      if (sign >= 0) {
        uv.setXY(i,(sign%2)*.5+.004+uv.getX(i)*.492,1-(516+Math.floor(sign/2)*160+(1-uv.getY(i))*152)/2048);
      } else {
        uv.setXY(i,.01+.9*uv.getX(i),.77+.22*uv.getY(i));
      }
    }
    // Only the interior shared by all four terrain-adjusted corners can occlude.
    if (g instanceof THREE.BoxGeometry && g.userData.axisAligned && (b.kind === "wall" || b.kind === "cargo" || b.kind === "freight")) {
      g.computeBoundingBox();
      const bounds = g.boundingBox!.clone();
      let top = Infinity, bottom = -Infinity;
      for (let i=0; i<p.count; i++) {
        if (n.getY(i) > .99) top = Math.min(top,p.getY(i));
        if (n.getY(i) < -.99) bottom = Math.max(bottom,p.getY(i));
      }
      bounds.min.y = bottom;
      bounds.max.y = top;
      const size = bounds.getSize(new THREE.Vector3());
      if (size.y > 1 && Math.min(size.x,size.z) > .5 && Math.max(size.x,size.z) > 2) g.userData.cover = bounds;
    }
    g.setAttribute("trim", trim);
    g.setAttribute("color",rgb);
    parts.push(g);
  }
  function box(tint:number,x:number,y:number,z:number,w:number,h:number,d:number,angle=0) {
    const size=Math.min(w,h,d);
    const bevel=size>.085 && (authored() && b.z===12) ? Math.min(.055,size*.19) : 0;
    const box=bevel ? machinedBox(w,h,d,bevel,1) : new THREE.BoxGeometry(w,h,d);
    box.rotateZ(angle).translate(x,y,z);
    box.userData.axisAligned = !angle && !bevel;
    put(box,tint);
  }
  function cylinder(tint:number,x:number,y:number,z:number,r:number,h:number,horizontal=false) {
    put(new THREE.CylinderGeometry(r,r,h,r>.1 ? 20 : 10).rotateZ(horizontal ? Math.PI/2 : 0).translate(x,y,z),tint);
  }
  function placard(id:number,x:number,y:number,z:number,w:number) {
    box(black,x,y,z,w+.14,w*.31+.13,.14);
    put(new THREE.PlaneGeometry(w,w*.31).rotateY(Math.PI).translate(x,y,z-.076),0xffffff,id);
  }
  function cable(points:number[][],radius=.048,tint=black) {
    put(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points.map(([x,y,z])=>new THREE.Vector3(x,y,z))),Math.max(14,points.length*4),radius,radius<.06?6:9),tint);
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
  function roofReceiver(x:number) {
    const base=5.2, axis=base+1.5;
    box(iron,x,base+.14,0,3.8,.28,1.04);
    cylinder(black,x,base+.37,0,.91,.24);
    cylinder(steel,x,base+.57,0,.75,.19);
    for(const dir of [-1,1]) {
      box(iron,x+dir*.6,base+1.18,0,.24,1.42,.64,dir*.14);
      box(0x893f29,x+dir*.6,base+1.21,-.34,.17,.48,.06,dir*.14);
    }
    cylinder(steel,x,axis,0,.25,1.89,true);
    const dish=(g:THREE.BufferGeometry,tint:number) =>
      put(g.rotateX(-.93).rotateY(1.09).translate(x,axis,.02),tint);
    const profile=[[0,0],[.6,.049],[1.2,.19],[1.8,.43],[2.5,.83],[2.5,.89],[1.8,.5],[1.2,.26],[.6,.12],[0,.07]];
    dish(new THREE.LatheGeometry(profile.map(([r,y])=>new THREE.Vector2(r,y)),40),0x52616b);
    dish(new THREE.TorusGeometry(2.5,.054,6,40).rotateX(Math.PI/2).translate(0,.84,0),iron);
    for(let i=0;i<16;i++) {
      const turn=i*Math.PI/8;
      dish(new THREE.BoxGeometry(1.25,.085,.065).rotateZ(.14).translate(.6,.042,0).rotateY(turn),black);
      dish(new THREE.BoxGeometry(1.47,.085,.065).rotateZ(.435).translate(1.85,.45,0).rotateY(turn),black);
      if(i%4===0) dish(new THREE.BoxGeometry(2.71,.05,.05).rotateZ(-.5).translate(1.14,1.52,0).rotateY(turn),iron);
    }
    for(let i=0;i<8;i++) {
      const turn=i*Math.PI/4;
      dish(new THREE.BoxGeometry(1.83,.078,.073).rotateZ(.69).translate(.77,-.085,0).rotateY(turn),iron);
      dish(new THREE.BoxGeometry(.083,.65,.089).translate(.81,-.15,0).rotateY(turn),iron);
    }
    dish(new THREE.CylinderGeometry(.47,.35,.64,12).translate(0,-.31,0),iron);
    dish(new THREE.CylinderGeometry(.13,.25,.5,12).translate(0,2.1,0),black);
    dish(new THREE.CylinderGeometry(.12,.12,.1,12).translate(0,2.38,0),alert);
    for(const d of [-1,1]) {
      const mast=x+d*2.15;
      cylinder(iron,mast,base+1.01,0,.051,2.03);
      beacon(mast,base+2,0);
      cable([[mast,base+1.46,0],[mast-d*.6,base+.81,-.44],[x,base+.68,-.36]],.029);
    }
  }
  function lookout(x:number,base:number) {
    // Tapered steel radio mast, with twin aviation lights and a broken aerial.
    const spacing=.98;
    for(const d of [-1,1]) {
      box(iron,x+d*.38,base+2.42,0,.068,4.92,.1,d*.065);
      box(iron,x+d*.38,base+2.42,.37,.068,4.92,.1,d*.065);
      for(let j=0;j<5;j++) {
        const y=base+(j+.5)*spacing;
        const span=1.05-.126*j;
        box(iron,x,y,-.01,Math.hypot(span,spacing),.049,.053,d*Math.atan2(spacing,span));
        box(iron,x,y+.45,.15,span,.056,.55);
      }
      cylinder(iron,x+d*.23,base+5.33,0,.049,d===1?2.36:1.04);
      box(steel,x+d*.32,base+4.62,-.13,.14,.67,.16);
      box(alert,x+d*.27,base+3.89,-.14,.11,.14,.13);
    }
    cylinder(alert,x+.23,base+6.53,0,.067,.117);
    box(iron,x,base+.14,0,1.37,.28,.84);
    cable([[x,base+3.91,.09],[x-1.6,base+2.01,.12],[x-3.1,base+.82,.11]],.023);
    cable([[x,.41+base,-.19],[x-.4,base+1.73,-.22],[x-.3,base+2.65,-.18],[x-.11,base+4.82,0]],.037);
  }
  function impact(x:number,y:number,z:number,radius:number) {
    // Uneven exposed aggregate around a dark, recessed impact core.
    const shell=new THREE.RingGeometry(radius*.43,radius,9);
    const p=shell.attributes.position;
    for(let i=0;i<p.count;i++) {
      const t=i%10===9 ? 0 : i%10;
      const scale=1+.25*Math.sin(t*37+x*11+y);
      p.setXYZ(i,p.getX(i)*scale,p.getY(i)*scale,i<10?.012:0);
    }
    shell.computeVertexNormals();
    put(shell.rotateY(Math.PI).translate(x,y,z),0x897e6b);
    put(new THREE.CircleGeometry(radius*.57,8).rotateY(Math.PI).translate(x,y,z-.004),0x151815);
  }
  function checkpointServices(center:number) {
    roofReceiver(center-8.76);
    lookout(center-5.67,5.2);
    for(const drop of [.06,.43]) cable([[center+8.64,8.52,-.4],[center+5.25,7.37-drop,-.58],
      [center+1.23,6.79-drop,-.9],[center-3.56,6.69-drop,-.97],[center-5.67,7.81,-.27]],.025);
    for(const side of [-1,1]) {
      const roof=side>0?8.4:5.2;
      const at=(u:number)=>center+side*u;
      // Coiled security wire follows the outside parapet, clear of the roof walk.
      const coil:THREE.Vector3[]=[];
      for(let j=0;j<=240;j++) {
        const a=j*Math.PI/5;
        coil.push(new THREE.Vector3(at(4.79+j*.044),roof+.47+.39*Math.cos(a),-.4+.32*Math.sin(a)));
      }
      put(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(coil),240,.021,4),0x493e34);
      for(const u of [5.07,7.73,10.41,13.07,15.28]) {
        box(iron,at(u),roof+.43,-.44,.066,1.32,.07);
        put(new THREE.BoxGeometry(.066,.61,.067).rotateX(-.62).translate(at(u),roof+1.27,-.63),iron);
      }
      for(const y of [.96,1.41]) box(0x443f38,at(10.13),roof+y,y>1?-.77:-.46,10.48,.027,.033);
      for(let j=0;j<31;j++) {
        const u=at(5.1+j*.335);
        box(iron,u,roof+1.41,-.77,.16,.026,.031,j%2?.83:-.83);
      }
      // Precast buttresses, casting seams and recessed form ties.
      for(const u of [5.4,10.36,14.4]) {
        for(let j=0;j<4;j++) {
          const h=roof/4;
          const cx=at(u+.13),cy=(j+.5)*h;
          box(j%2?0x65655e:0x626664,cx,cy,-.54,.71,h-.029,.43);
          for(const d of [-1,1]) for(const y of [cy-.31*h,cy+.31*h]) {
            put(new THREE.CylinderGeometry(.039,.039,.028,8).rotateX(Math.PI/2).translate(cx+d*.212,y,-.76),0x21242a);
          }
        }
        box(0x4c504d,at(u+.13),.44,-.68,.88,.86,.54);
        box(0x72716a,at(u+.13),roof-.17,-.64,.87,.27,.54);
        box(iron,at(u-.17),roof*.5,-.78,.086,roof,.095);
        for(let i=0;i<5;i++) box(steel,at(u-.17),.42+i*(roof-.95)/4,-.83,.16,.082,.074);
      }
      for(const y of [2.91,3.07,3.23]) {
        const end=side>0?4.8:3.64;
        cable([[at(5.18),y,-.72],[at(5.92),y-.07,-.75],[at(8.2),y-.32,-.78],
          [at(10.36),end+y-3,-.74],[at(12.1),end+y-3,-.74]],.045);
      }
      for(let j=0;j<12;j++) {
        const u=(j<7?5.51:10.46)+.21*Math.sin(j*4.32);
        const y=(side>0?3.12:2.61)+.39*Math.cos(j*2.08)+.057*j;
        impact(at(u),y,-.762,.034+.061*Math.sin(13*j)**2);
      }
      const bay=at(11.98);
      box(black,bay,1.65,-.59,2.58,3.39,.18);
      for(const d of [-1,1]) {
        const px=bay+d*.567;
        box(0x50443c,px,1.52,-.72,1.105,3.04,.16);
        box(iron,px,1.66,-.83,.77,1.38,.1);
        for(const y of [.36,1.1,2.27,2.87]) box(0x766c57,px,y,-.92,1.06,.08,.08);
        for(const y of [.7,2.6]) box(steel,px+d*.51,y,-.91,.12,.3,.11);
      }
      box(iron,bay,3.34,-.81,2.85,.32,.88);
      box(lamp,bay,3.19,-1.15,1.36,.097,.14);
      placard(side>0?15:16,bay,2.58,-.94,1.46);
      const panel=at(5.56);
      for(let j=0;j<7;j++) box(black,panel,1.29+j*.039,-1.13,.43,.018,.036);
      for(const d of [-1,1]) for(const y of [1.18,2.05])
        box(steel,panel+d*.28,y,-1.13,.048,.048,.034);
      box(iron,panel,1.61,-.87,.77,1.15,.42);
      box(0x625e54,panel,1.61,-1.09,.68,1.04,.049);
      box(black,panel,1.79,-1.13,.48,.44,.066);
      for(const d of [-1,0,1]) box(d===1?alert:steel,panel+d*.132,1.79,-1.19,.076,.2,.11);
      for(const d of [-1,1]) {
        cable([[panel+d*.17,1.16,-.95],[panel+d*.18,.55,-1.05],[panel+d*.1,.21,-1.1],[at(4.8),.13,-1.12]],.048);
      }
    }
    const y=4.46, signX=center-7.86;
    for(const d of [-1,1]) {
      box(iron,signX,y+d*.61,-1.06,4.81,.073,.13);
      box(iron,signX+d*2.35,y,-1.06,.08,1.24,.13);
      for(const v of [-1,1]) box(steel,signX+d*2.2,y+v*.49,-1.086,.075,.075,.074);
    }
    box(iron,signX,y,-.94,4.78,1.29,.19);
    put(new THREE.PlaneGeometry(4.62,1.17).rotateY(Math.PI).translate(signX,y,-1.05),0xffffff,14);
    for(const [dx,dy] of [[-1.6,.33],[-1.42,.19],[-1.19,.04],[1.53,-.42]]) {
      impact(signX+dx,y+dy,-1.056,.059);
    }
    for(const d of [-1,1]) {
      box(steel,signX+d*1.67,y+.64,-1.24,.085,.16,.56);
      box(iron,signX+d*1.67,y+.64,-1.51,.82,.16,.29);
      box(lamp,signX+d*1.67,y+.56,-1.51,.7,.05,.23);
    }
  }
  function gate(x: number) {
    const lift = (authored() && b.z === 12) ? 1.77 : 0;
    const rust = 0x4b4037, lip = 0x84634a, shade = 0x281e1b;
    for (const z of [-.57, .57]) {
      for (let i=0;i<8;i++) {
        const px=x-3.99+i*1.14;
        box(rust,px,4.35+lift,z*1.23,1.46,.13,.15,i%2 ? -.68 : .68);
        box(rust,px-.57,4.35+lift,z*1.24,.115,1,.17);
      }
      for (const y of [3.84+lift,4.86+lift]) {
        box(rust,x,y,z*1.26,9.46,.19,.3);
        box(lip,x,y+.095,z*1.26,9.5,.04,.32);
      }
      for (let i=-4;i<=4;i++) {
        const px=x+i*1.14;
        box(iron,px,5.34+lift,z,.053,.91,.06);
        for (const y of [3.84+lift,4.86+lift]) box(shade,px,y,z*1.54,.089,.09,.04);
      }
      for (const y of [5.29+lift,5.77+lift]) box(rust,x,y,z,9.31,.062,.07);
    }
    box(iron,x,4.82+lift,0,9.39,.18,1.4);
    box(iron,x,3.8+lift,0,9.4,.15,1.4);
    for (const side of [-1,1]) {
      const px=x+side*4.68;
      box(steel,px,1.91,0,.49,3.82,1.34);
      box(iron,px,1.76,-.67,.27,3.52,.09);
      box(iron,px,3.44+lift,0,1.33,.28,1.34,side*.65);
      box(black,px-side*.78,3.6+lift,-.29,.94,.24,.82);
      box(lamp,px-side*.78,3.54+lift,-.715,.75,.13,.059);
      box(iron,px,5.08,-.66,.102,2.94,.11);
      box(iron,px,6.51,-.89,.16,.22,.59);
      box(iron,px,6.87,-1.23,1.26,.072,.59,side*.14);
      box(black,px,6.51,-1.12,1.12,.68,.31,side*.14);
      for (const dx of [-.26,.26]) for (const dy of [-.148,.148]) {
        box(lamp,px+dx,6.51+dy+side*.14*dx,-1.29,.438,.23,.05,side*.14);
      }
    }
    if ((authored() && b.z===12)) {
      for (const side of [-1,1]) {
        const post = x + side*4.68;
        for(const dx of [-.36,.36]) {
          cylinder(shade,post+dx,2.52,-.934,.065,5.04);
          for(const y of [.51,2.64,4.91]) {
            put(new THREE.CylinderGeometry(.075,.075,.105,16).rotateX(Math.PI/2).translate(post+dx,y,-1.05),lip);
          }
        }
        cable([[post,6.17,-.87],[x+(post-x)*.74,5.86,-.96],[x+(post-x)*.42,6.39,-.77],[x,6.52,-.72]],.033);
        box(iron,post,3.05,0,.92,6.1,1.56);
        box(rust,post,3.05,-.8,.74,6.1,.14);
        box(0x292a28,post,5.64,-.94,1.69,.84,.25);
        for(let i=-2;i<=2;i++) box(0xa98245,post+i*.283,5.64,-1.09,.133,.62,.045,side*.48);
        for(const y of [5.23,6.05]) {
          box(steel,post,y,-1.07,1.76,.062,.1);
          for(const d of [-1,1]) box(black,post+d*.75,y,-1.13,.055,.06,.044);
        }
        for(const y of [.97,3.54]) {
          box(0x454947,post,y,-.95,.57,1.41,.072);
          for(const d of [-1,1]) for(const v of [-1,1]) {
            box(black,post+d*.212,y+v*.61,-1.01,.075,.077,.06);
          }
        }
        for(let i=0;i<9;i++) box(black,post,3.21+i*.085,-1.003,.39,.042,.063);
        for(const d of [-1,1]) {
          const u=post+d*.42;
          box(0x6a6b63,u,2.52,-.94,.083,4.85,.13);
          box(0x5c594f,u,.47,-.97,.156,.94,.18);
        }
        for(const y of [.42,2.55,4.82]) box(iron,post,y,-.92,.98,.18,.23);
      }
      box(iron,x,5.12+lift,-1.11,4.26,.12,.43);
      for(const side of [-1,1]){
        box(lamp,x+side*1.1,5.045+lift,-1.23,1.62,.06,.12);
        for(let i=0;i<5;i++) box(0x967140,x+side*(2.45+i*.36),3.83+lift,-.887,.16,.18,.035,side*.54);
        beacon(x+side*3.76,4.99+lift,-.75);
      }
    }
    for (const dip of [2.83,3.07]) cable([[x-3,3.74+lift,-.45],[x-1.6,dip+lift,-.58],[x+.2,3.74+lift,-.32]],.036);
  }
  function wall() {
    const lab = b.z < -15 && Math.abs(b.x)<26;
    const ramp = Math.abs(b.x)===5;
    const h = ramp ? 1.32 : lab ? 3.42 : Math.abs(b.z)===36 ? 3.8 : 2.45;
    const count = Math.ceil(span/3.5), w = span/count;
    const stripe = ramp ? 0x8c704a : lab ? teal : b.x < -18 ? red : gold;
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
  function quarantine() {
    for(const side of [-1,1]) {
      const x=-11+side*8.34;
      box(iron,x,2.68,0,.46,5.58,.65);
      box(steel,x,1.07,0,.83,2.44,.95);
      box(black,x,1.4,-.49,.74,1.52,.04);
      for(let j=0;j<4;j++) box(gold,x,.88+j*.33,-.53,.71,.14,.035,side*.37);
      box(iron,x,5.5,0,1.6,.83,.5);
      for(const dx of [-.48,0,.48]) for(const y of [5.33,5.68]) box(lamp,x+dx,y,-.26,.39,.27,.05);
      box(black,x,3.04,-.47,.66,.85,.39);
      box(alert,x,3.13,-.68,.37,.45,.06);
      for(const y of [2.4,3.57]) box(red,x,y,0,.55,.18,.72);
      cable([[x,4.6,0],[x-side*.81,3.85,-.13],[x-side*2.19,3.83,-.12]],.055);
    }
    for(let i=0;i<13;i++) {
      const x=-16.83+i*.97;
      if(Math.abs(x+11)<2.78) continue;
      const length= .42+.72*Math.sin(i*12.7+1)**2;
      box(i%2 ? red : 0x765540,x,3.85-length/2,-.14,.36,length,.055,.12*Math.sin(i));
    }
  }
  function crossing(id:number) {
    if ((authored() && b.z===88) && b.x<0) quarantine();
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
    const paint = (authored() && b.z===-124) ? 0x833529 : b.kind==="cargo" ? 0x98442e : 0x386170;
    if ((authored() && b.z===-124)) {
      const id=6+stations.findIndex(station=>station.z===b.z && station.x===0);
      box(black,0,1.49,half+.08,4.27,1.39,.14);
      put(new THREE.PlaneGeometry(4.1,1.27).translate(0,1.49,half+.16),0xffffff,id);
      box(gold,0,.71,half+.09,4.23,.1,.11);
      beacon(-Math.sign(b.x)*2.65,2.59,half-.33);
    }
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
  if (b.kind === "wall" && (authored() && b.z === 12)) {
    if (b.x < 0) return [];
    gate(-b.x);
    checkpointServices(-b.x);
    return [mergeFacility(parts)];
  }
  if (b.kind==="cargo" || b.kind==="freight") freight();
  else if (b.kind==="wall") wall();
  else if (b.kind==="radar" || b.kind==="silo" || b.kind==="turbine") plant();
  else if ((authored() && b.z===-34)) reactor();
  else if ((authored() && b.z===-27)) labBench();
  else {
    box(iron,0,.18,0,2.8,.54,2.8);
    box(steel,0,.49,0,2.64,.13,2.64);
    for (const s of [-1,1]) {
      box(black,s*.85,.81,-1.05,.86,1.2,.48);
      hatch(s*.85,-1.32,.81,.77);
      box(gold,s*.85,1.33,-1.32,.78,.08,.08);
    }
  }
  const result = [mergeFacility(parts)];
  if (b.kind === "wall" && b.x > 0 && (authored() && b.z === -12)) {
    parts.length = 0;
    gate(-b.x);
    result.push(mergeFacility(parts));
  }
  const crossingIndex = stations.findIndex(s=>s.x+11===b.x && s.z===b.z);
  if (crossingIndex >= 0 && !(authored() && b.z===-124)) {
    parts.length=0;
    // The sign atlas holds the station names in their authored order.
    crossing(signs.indexOf(stations[crossingIndex].name));
    result.push(mergeFacility(parts));
  }
  return result;
}

// Keep whole fittings together so distant walls never lose individual faces.
function mergeFacility(parts: THREE.BufferGeometry[]) {
  const solid: THREE.BufferGeometry[] = [], detail: THREE.BufferGeometry[] = [];
  for (const part of parts) {
    part.computeBoundingSphere();
    (part.boundingSphere!.radius < .33 ? detail : solid).push(part);
  }
  const geometry = mergeGeometries([...solid, ...detail]);
  geometry.userData.cover = solid.flatMap(part => part.userData.cover ?? []);
  if (solid.length && detail.length) {
    geometry.userData.distantCount = solid.reduce((count, part) =>
      count + (part.index?.count ?? part.attributes.position.count), 0);
  }
  return geometry;
}
