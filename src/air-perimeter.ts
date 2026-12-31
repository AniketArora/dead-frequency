import * as THREE from "three";
import { airBounds } from "./sim/air-access";
import { terrainY } from "./sim/game";
import type { GameState } from "./sim/types";

/** One draw call for the warning strips and fence posts along the unlocked yard. */
export class AirPerimeter {
  readonly mesh = new THREE.InstancedMesh(new THREE.BoxGeometry(), new THREE.MeshBasicMaterial(), 1024);
  private last = "";

  update(g:GameState) {
    const b = airBounds(g);
    this.mesh.visible = !!b;
    if (!b) return;
    const key = [g.seed,b.west,b.east,b.south,b.north].join("/");
    if (key === this.last) return;
    this.last = key;
    const pose = new THREE.Object3D(), tint = new THREE.Color();
    this.mesh.count = 0;
    const part = (x:number,y:number,z:number,w:number,h:number,d:number,color:number) => {
      pose.position.set(x,y,z);
      pose.scale.set(w,h,d);
      pose.updateMatrix();
      this.mesh.setMatrixAt(this.mesh.count,pose.matrix);
      this.mesh.setColorAt(this.mesh.count++,tint.setHex(color));
    };
    const edge = (horizontal:boolean,fixed:number,start:number,end:number) => {
      for (let i=start;i<end;i++) {
        if (Math.abs(fixed)===12 && Math.abs(i+.5)<4) continue;
        const x=horizontal ? i+.5 : fixed, z=horizontal ? fixed : i+.5;
        const y=terrainY(g,x,z);
        for (const height of [.35,1.08]) {
          part(x,y+height,z,horizontal ? .95 : .04,.045,horizontal ? .04 : .95,0xff5824);
        }
        if (i%3===0) {
          part(x,y+.58,z,.13,1.5,.13,0x243139);
          part(x,y+1.35,z,.16,.12,.16,0xffac37);
        }
      }
    };
    edge(true,b.north,b.west,b.east);
    edge(true,b.south,b.west,b.east);
    edge(false,b.west,b.south,b.north);
    edge(false,b.east,b.south,b.north);
    this.mesh.instanceMatrix.needsUpdate = true;
    this.mesh.instanceColor!.needsUpdate = true;
    this.mesh.computeBoundingSphere();
  }
}
