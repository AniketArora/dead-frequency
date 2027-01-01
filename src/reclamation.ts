import * as THREE from "three";
import { mulberry32 } from "./math";
import { blocks, yardPlan } from "./sim/yard";
import { checkpointHeight } from "./sim/town";

const foliage = new THREE.MeshBasicMaterial({
  vertexColors: true, side: THREE.DoubleSide, alphaTest: .24,
});

export function reclamation(height: (x: number, z: number) => number, atlas: THREE.Texture, seed = 0) {
  foliage.map = atlas;
  const random = mulberry32(4707 + seed * 131);
  const positions: number[] = [], colors: number[] = [], uv: number[] = [], indices: number[] = [];

  // Crossed grass cards and wall-aligned vines share a draw call. Fade the roots into the soil.
  function patch(x: number, y: number, z: number, angle: number, width: number, h: number, ivy: boolean) {
    const start = positions.length / 3;
    const u = random() < .5 ? 0 : .5;
    const flip = random() < .5;
    const light = .34 + random() * .41;
    const steps=ivy ? 5 : 4;
    for(let i=0;i<=steps;i++) for (const side of [-1,1]) {
      const top=i/steps;
      const bend=ivy ? .09*Math.sin(top*6+x*3+side) : .24*h*top*top;
      const along = side * width * .5;
      positions.push(x + Math.cos(angle)*along-bend*Math.sin(angle), y + top*h, z + Math.sin(angle)*along+bend*Math.cos(angle));
      const shade = light * Math.min(1,(ivy ? .51 : .095)+top*1.6);
      colors.push(shade * .17, shade * .19, shade * .23);
      uv.push(u + ((side > 0) !== flip ? .495 : .005), ivy ? top*.5 : .55+top*.45);
    }
    for(let j=start;j<start+steps*2;j+=2) indices.push(j,j+1,j+2,j+2,j+1,j+3);
  }

  function grass(x: number,z: number,size: number) {
    const y = height(x,z) - .07;
    const angle = random()*Math.PI;
    for(let i=0;i<2;i++) patch(x,y,z,angle+i*1.57,size*1.77,size,false);
  }

  const generated = !!yardPlan();
  for(const b of blocks) {
    if(b.kind !== "wall") continue;
    const horizontal = b.width>b.depth, span = Math.max(b.width,b.depth);
    for(let i=0;i<span*2;i++) {
      const along = (random()-.5)*span, outward = (random()>.5?1:-1)*(.57+random()**2*1.55);
      grass(b.x+(horizontal?along:outward),b.z+(horizontal?outward:along),.54+random()*.91);
    }
    // Vines hang from the courtyard walls, or from some of a generated station's walls.
    if(generated ? random() > .4 : Math.abs(b.z)>12) continue;
    const roof = b.z===12 && !generated ? checkpointHeight(b.x) : 2.45;
    for(let i=0;i<span;i++) {
      const along = (i+.5)-span/2, edge = -Math.sign(horizontal?b.z:b.x)*(.68+random()*.12);
      const x = b.x+(horizontal?along:edge), z = b.z+(horizontal?edge:along);
      const h = .46+random()**2*1.5;
      patch(x,height(x,z)+roof+.44-h,z,horizontal?0:Math.PI/2,2.1+random(),h,true);
    }
  }
  // The checkpoint gantry's own overgrowth.
  if (!generated) for(const side of [-1,1]) {
    for (let i=0;i<4;i++) {
      const h=.55+random()*1.25;
      patch(side*(6.7+i*2.1),4.4-h+random()*.65,11.06,0,2.5,h,true);
    }
    for(let i=0;i<43;i++) {
      const z = random()*11-2;
      grass(side*(5.78+random()*4.3+.56*Math.sin(z)),z,.26+random()*.46);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position",new THREE.Float32BufferAttribute(positions,3));
  geometry.setAttribute("color",new THREE.Float32BufferAttribute(colors,3));
  geometry.setAttribute("uv",new THREE.Float32BufferAttribute(uv,2));
  geometry.setIndex(indices);
  const mesh = new THREE.Mesh(geometry,foliage);
  mesh.userData.camSkip = true;
  return mesh;
}

// A repeating wash of overlapping dry strokes. Sample in metres so the grain
// stays attached to the scenery when the camera moves.
let brush: THREE.CanvasTexture | undefined;
export function brushMap() {
  if (brush) return brush;
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 512;
  const c = canvas.getContext("2d")!;
  const random = mulberry32(712);
  c.fillStyle = "#888";
  c.fillRect(0,0,512,512);
  for(let i=0;i<5800;i++){
    const x=random()*512, y=random()*512, w=6+random()*32, h=w*(.12+random()*.32);
    c.fillStyle=random()<.5 ? "#130e094f" : "#fffcdb52";
    for(const u of [x,x-512]) for(const v of [y,y+512]){
      c.beginPath();
      c.moveTo(u,v);
      c.lineTo(u+w*.78,v-h*1.6);
      c.lineTo(u+w,v-h*.64);
      c.lineTo(u+w*.18,v);
      c.fill();
    }
  }
  const map=new THREE.CanvasTexture(canvas);
  map.wrapS=map.wrapT=THREE.RepeatWrapping;
  brush=map;
  return map;
}

export function floodBeam(side:number) {
  const geometry=new THREE.PlaneGeometry(1,1,16,8);
  const position=geometry.attributes.position;
  const colors=[];
  for(let i=0;i<position.count;i++){
    const x=position.getX(i), drop=.5-position.getY(i);
    position.setXYZ(i,side*4.68+x*(1.4+drop*5),6.5-drop*6.45,10.56-drop*2.7);
    const light=(1-drop)**1.18*(1-4*x*x)**2;
    colors.push(light,light*.4,light*.068);
  }
  geometry.setAttribute("color",new THREE.Float32BufferAttribute(colors,3));
  const beam=new THREE.Mesh(geometry,new THREE.MeshBasicMaterial({
    vertexColors:true,transparent:true,opacity:.17,blending:THREE.AdditiveBlending,
    side:THREE.DoubleSide,depthWrite:false,fog:false,toneMapped:false,
  }));
  beam.userData.camSkip=true;
  return beam;
}
