import { BoxGeometry, Vector3 } from "three";

// Keep the centre of each face flat and concentrate subdivisions at its edges.
export function machinedBox(w:number,h:number,d:number, radius:number, segments=2) {
  const count=segments*2+1;
  const box=new BoxGeometry(w,h,d,count,count,count);
  const {position,normal}=box.attributes;
  const half=new Vector3(w,h,d).multiplyScalar(.5);
  const core=half.clone().addScalar(-radius);
  const point=new Vector3(), base=new Vector3();
  for(let i=0;i<position.count;i++) {
    point.fromBufferAttribute(position,i);
    for(let k=0;k<3;k++) {
      const t=point.getComponent(k)/half.getComponent(k);
      const inset=Math.round((1-Math.abs(t))*count*.5);
      point.setComponent(k,Math.sign(t)*(half.getComponent(k)-radius*inset/segments));
    }
    base.copy(point);
    for(let k=0;k<3;k++) {
      const limit=core.getComponent(k);
      base.setComponent(k,Math.max(-limit,Math.min(limit,point.getComponent(k))));
    }
    point.sub(base).normalize();
    normal.setXYZ(i,point.x,point.y,point.z);
    point.multiplyScalar(radius).add(base);
    position.setXYZ(i,point.x,point.y,point.z);
  }
  return box;
}
