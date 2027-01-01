import * as THREE from "three";
import { mulberry32 } from "./math";

export function fireMap() {
  const random = mulberry32(715);
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 128;
  const c = canvas.getContext("2d")!;
  for (let i=0;i<75;i++) {
    const r = i ? random()*48 : 0;
    const x = 64 + r*Math.cos(i*2.4), y = 64 + r*Math.sin(i*2.4);
    const halo = c.createRadialGradient(x,y,0,x,y,i ? 4+random()*12 : 62);
    halo.addColorStop(0,i ? "#ffed81ef" : "#f5431599");
    halo.addColorStop(.3,"#ff6c1599");
    halo.addColorStop(1,"#e71b0000");
    c.fillStyle = halo;
    c.fillRect(0,0,128,128);
  }
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  return map;
}

let concrete: THREE.CanvasTexture | undefined;

export function concreteMap() {
  if (concrete) return concrete;
  const canvas = document.createElement("canvas");
  const size = canvas.width = canvas.height = 1024;
  const c = canvas.getContext("2d")!;
  const random = mulberry32(749);
  c.fillStyle = "#282828";
  c.fillRect(0,0,size,size);
  for (let x = 0; x < size; x += 256) for (let y = 0; y < size; y += 256) {
    const tone = 174 + random() * 38;
    c.fillStyle = `rgb(${tone},${tone},${tone})`;
    c.fillRect(x+1,y+1,254,254);
    c.fillStyle = "#ffffff4d";
    c.fillRect(x+1,y+1,254,2);
    c.fillRect(x+1,y+1,2,254);
    for (let i = 0; i < 80; i++) {
      const along = random() * 255;
      c.fillStyle = random() < .5 ? "#13151d88" : "#ffffff54";
      const depth = 1 + random() ** 3 * 5, length = 1 + random() * 13;
      if (i % 2) c.fillRect(x-depth/2,y+along,depth,length);
      else c.fillRect(x+along,y-depth/2,length,depth);
    }
  }
  function crack(x: number, y: number, angle: number, n: number, width: number) {
    c.beginPath();
    c.moveTo(x,y);
    for (let i = 0; i < n; i++) {
      const a = angle + (random() - .5) * 1.94;
      x += Math.cos(a) * (4 + random() * 10);
      y += Math.sin(a) * (4 + random() * 10);
      c.lineTo(x,y);
    }
    c.lineWidth = width + 3;
    c.strokeStyle = "#34343455";
    c.stroke();
    c.lineWidth = width;
    c.strokeStyle = "#242424";
    c.stroke();
    if (width > 1.6) {
      crack(x,y,angle + random() - .5,n,width * .78);
      crack(x,y,angle + 1.2,n / 2,width * .45);
    }
  }
  for (let i = 0; i < 12; i++) {
    crack(Math.floor(random() * 4) * 256,random() * size,random() * 6.28,12,2 + random() * 3);
  }
  // Pack shallow depressions into green alongside the red concrete detail.
  c.globalCompositeOperation = "multiply";
  c.fillStyle = "#ff00ff";
  c.fillRect(0,0,size,size);
  c.globalCompositeOperation = "lighter";
  for (let i = 0; i < 36; i++) {
    const x = random()*size, y = random()*size, radius = 48 + random()*115;
    const aspect = .25 + random()*.53, angle = random()*Math.PI;
    for (const dx of [-size,0,size]) for (const dy of [-size,0,size]) {
      if (Math.abs(x+dx-size/2)>size/2+radius || Math.abs(y+dy-size/2)>size/2+radius) continue;
      c.save();
      c.translate(x+dx,y+dy);
      c.rotate(angle);
      c.scale(1,aspect);
      const pool = c.createRadialGradient(0,0,0,0,0,radius);
      pool.addColorStop(0,"#00af00");
      pool.addColorStop(1,"#000000");
      c.fillStyle = pool;
      c.fillRect(-radius,-radius,2*radius,2*radius);
      c.restore();
    }
  }
  concrete = new THREE.CanvasTexture(canvas);
  concrete.wrapS = concrete.wrapT = THREE.RepeatWrapping;
  concrete.anisotropy = 4;
  return concrete;
}

// Paint once in world metres. Tracks and drains stay aligned with the concrete as it slopes.
export function roadFinish(c:CanvasRenderingContext2D) {
  const rand=mulberry32(813);
  c.save();
  // Rust flakes near the checkpoint walls.
  for (const side of [-1,1]) {
    for (let i=0;i<42;i++) {
      const x=side*(4.4+rand()*3.2), z=rand()*13-4;
      for(let j=0;j<6;j++) {
        c.fillStyle=j%3 ? "#41221bab" : "#764229a6";
        c.beginPath();
        c.ellipse(x+rand()-.5,z+rand()-.5,.045+rand()*.064,.04,rand()*3,0,Math.PI*2);
        c.fill();
      }
    }
  }
  function rubber(x:number,z:number,length:number,swerve:number) {
    for(const d of [-1,1]) {
      const t=x+1.02*d;
      for(const offset of [-.105,-.04,.04,.105]){
        c.beginPath();c.moveTo(t+offset,z);
        c.bezierCurveTo(t+offset,z+length*.46,t+offset+swerve*.38,z+length*.8,t+swerve+offset,z+length);
        c.lineWidth=.066;
        c.strokeStyle="#16171864";
        c.stroke();
      }
    }
  }
  rubber(.3,-8,18,-2.4);
  rubber(1.7,38,21,3.8);
  rubber(-78,-8,16,-3.1);
  rubber(-78,9,13,3);
  rubber(-.87,-119,26,2.9);
  for(const [x,z] of [[0,-117],[-88,82]]) {
    c.save();
    c.translate(x,z);
    c.fillStyle="#151d26dc";
    c.fillRect(-4.3,-.56,8.6,1.12);
    for(let i=0;i<14;i++){
      c.save();
      c.translate(-3.9+i*.6,0);
      c.rotate(-.53);
      c.fillStyle=i%4 ? "#efa342df" : "#b27a38ba";
      c.fillRect(-.14,-.5,.28,1);
      c.restore();
    }
    c.restore();
  }
  for(const d of [-1,1]){
    for(let z=-114;z<-89;z+=3) {
      c.fillStyle="#271e19a8";
      c.fillRect(d*3.75-.32,z,.64,2.85);
      c.fillStyle="#dda353cd";
      c.fillRect(d*3.75-.18,z,.36,2.33);
    }
  }
  c.translate(88,-88);
  c.fillStyle="#333b40cf";
  c.fillRect(-6,-9,12,53);
  for(let i=0;i<13;i++) {
    for(let j=0;j<3;j++){
      c.fillStyle="rgba(154,153,140,"+(.22+rand()*.16)+")";
      c.fillRect(-5.92+j*4,-8.92+i*4,3.86,3.86);
    }
    for(const side of [-1,1]){
      const x=side*4.65,z=-9+i*4;
      c.fillStyle="#171e28df";
      c.fillRect(x-.26,z,.52,3.92);
      c.fillStyle="#687077cf";
      for(let k=0;k<11;k++)c.fillRect(x-.26,z+k*.36,.52,.14);
      c.fillStyle="#efb855cd";
      c.fillRect(side*4.08,z,.14,3.9);
    }
  }
  for(const z of [8,28]) {
    c.fillStyle="#191e26cb";c.fillRect(-4,z,8,1.3);
    c.fillStyle="#ebb14d";
    for(let j=0;j<14;j++){
      c.save();c.translate(-3.9+j*.56,z+.28);c.rotate(-.56);c.fillRect(0,0,.26,1.12);c.restore();
    }
  }
  rubber(-.4,1,39,1.15);
  c.restore();
}

const rubble = new THREE.MeshLambertMaterial({vertexColors:true,flatShading:true});

/** Broken spall, glazing and spent brass in the fighting lanes. */
export function apronDebris(height:(x:number,z:number)=>number, marks:CanvasRenderingContext2D, seed=0) {
  const rand=mulberry32(7705+seed*53);
  const position:number[]=[], colors:number[]=[];
  const point=new THREE.Vector3(), tint=new THREE.Color();
  const chip=new THREE.DodecahedronGeometry(1);
  const casing=new THREE.CylinderGeometry(.012,.014,.078,7).rotateZ(Math.PI/2).toNonIndexed();
  const glass=new THREE.TetrahedronGeometry(1);
  for (const [cx,cz,span,count] of [[-4.9,8,2,68],[5.3,9,2,62],[-3,1,1.4,34],[4.4,-3,2,46],[1.8,5.1,1.1,22],[-2.2,-4,1.8,35],[0,13,4,36]]) {
    for(let i=0;i<count;i++) {
      const angle=rand()*Math.PI*2, r=span*Math.sqrt(rand());
      const x=cx+Math.cos(angle)*r,z=cz+Math.sin(angle)*r*1.6;
      const shape=i%6===0?casing:i%5===0?glass:chip;
      const size=shape===casing?1:.024+rand()**3*(Math.abs(x)>3.6?.19:.075);
      const h=shape===casing?.014:size*(shape===glass?.06:.32);
      const y=height(x,z)+h*.73+.009, a=rand()*6.28, skew=rand()*.45+.48;
      tint.setHex(shape===casing?0xe0aa54:shape===glass?0x7596a2:[0x63544b,0x443c36,0x595651,0x312c29][i%4]);
      const vertices=shape.attributes.position;
      for(let j=0;j<vertices.count;j++) {
        point.fromBufferAttribute(vertices,j);
        const u=point.x*size,v=point.z*size*skew;
        position.push(x+u*Math.cos(a)-v*Math.sin(a),y+point.y*(shape===casing?1:h),z+u*Math.sin(a)+v*Math.cos(a));
        const ao=.72+point.y*.28;
        colors.push(tint.r*ao,tint.g*ao,tint.b*ao);
      }
      if(shape===chip && size>.082) {
        marks.fillStyle="#09070cc0";
        marks.beginPath();
        marks.ellipse(x,z,size*1.42,size*.98,a,0,Math.PI*2);
        marks.fill();
      }
    }
  }
  const geo=new THREE.BufferGeometry();
  geo.setAttribute("position",new THREE.Float32BufferAttribute(position,3));
  geo.setAttribute("color",new THREE.Float32BufferAttribute(colors,3));
  geo.computeVertexNormals();
  const mesh=new THREE.Mesh(geo,rubble);
  mesh.userData.camSkip=true;
  return mesh;
}
