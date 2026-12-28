import { chaseTarget } from "../src/sim/navigation";
import { blocks, stations, resolveBlocks, obstructed } from "../src/sim/yard";
import assert from "node:assert/strict";

const objectives = [...stations.map(({x,z})=>[x,z]),[0,0],[4,9],[0,30],[27,0],[0,-34],[-26,0],[-26,29],[24,29],[-24,-31],[26,-30],[11,7],[6,16]];
const corners = blocks.map(b => {
  const p = {x:b.x+b.width/2+.48,z:b.z+b.depth/2+.48};
  resolveBlocks(p,.48);
  return [p.x,p.z];
});
for(const r of [.55,1.4,2.2]){
  let count=0;
  for(const [targets,rays] of [[objectives,32],[corners,8]] as const){
    for(const [px,pz] of targets) for(let i=0;i<rays;i++){
      const angle=2*Math.PI*i/rays;
      const e={x:Math.cos(angle)*68,z:Math.sin(angle)*68,r};
      const inReach=()=>Math.hypot(px-e.x,pz-e.z)<r+1.22;
      for(let j=0;j<1200&&!inReach();j++){
        const a=chaseTarget({map:"yard",px,pz},e)??{x:px,z:pz};
        const dx=a.x-e.x,dz=a.z-e.z,f=Math.min(1,.25/(Math.hypot(dx,dz)||1));
        e.x+=dx*f;
        e.z+=dz*f;
        resolveBlocks(e,r);
        assert.ok(!obstructed(e.x,e.z,r-1e-6));
      }
      assert.ok(inReach(),JSON.stringify({px,pz,e,i}));
      count++;
    }
  }
  console.log(count,"paths reached attack range for radius",r);
}
