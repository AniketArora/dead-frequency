import { blocks, blockTop, trees, yardPlan } from "./sim/yard";

// The yard reserves the blue channel of its existing route texture for static sunlight.
export function bakeYardShade(c: CanvasRenderingContext2D, sun: readonly number[]) {
  const dx=-sun[0]/sun[1], dz=-sun[2]/sun[1];
  c.save();
  c.globalCompositeOperation="lighten";
  c.fillStyle=c.strokeStyle="#0000ff";
  function footprint(x:number,z:number,w:number,d:number,h:number){
    const l=x-w/2,r=x+w/2,a=z-d/2,b=z+d/2,u=dx*h,v=dz*h;
    c.beginPath();
    c.moveTo(l+u,a+v);c.lineTo(r+u,a+v);c.lineTo(r,a);
    c.lineTo(r,b);c.lineTo(l,b);c.lineTo(l+u,b+v);c.closePath();c.fill();
  }
  for(const block of blocks){
    const {x,z,width,depth,kind}=block;
    const stack=kind==="silo" && (block.tag==="stack" || (!yardPlan() && z===-88 && x>0));
    footprint(x,z,width,depth,stack?25:block.roof??blockTop(kind));
  }
  // Elevated decks cast a strip of shade that leaves the road below them open.
  if (!yardPlan()) {
    for(const [x,z,w,d,h] of [[0,12,9.5,1.5,6.37],[0,-12,9.5,1.5,4.6],[55,0,14,10.8,4.4]]){
      c.fillRect(x+dx*h-w/2,z+dz*h-d/2,w,d);
    }
    c.lineWidth=3.2;
    c.beginPath();c.moveTo(-87.5+dx*3.65,32+dz*3.65);c.lineTo(-72+dx*6.5,32+dz*6.5);c.stroke();
  }
  c.lineWidth=.25;
  for(const [i,{x,z,height:h}] of trees.entries()){
    c.save();
    c.translate(x,z);c.rotate(Math.atan2(dz,dx));
    const length=h*Math.hypot(dx,dz);
    c.beginPath();c.moveTo(0,0);c.lineTo(length,0);c.stroke();
    if(i%8<6){
      for(const side of [-1,1]){
        c.beginPath();c.moveTo(length,0);
        for(let j=1;j<=6;j++){
          const u=1-j*.114,w=side*h*(.035+j*.034);
          c.lineTo(length*u,w);c.lineTo(length*(u+.04),w*.52);
        }
        c.lineTo(length*.29,0);c.fill();
      }
    }
    c.restore();
  }
  c.restore();
}
