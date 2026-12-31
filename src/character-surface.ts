import { BufferGeometry, Float32BufferAttribute, Uint16BufferAttribute, Vector3 } from "three";

// Vertices split at UV seams must still agree on the curve of the surface.
export function smoothSeams(geometry: BufferGeometry) {
  geometry.computeVertexNormals();
  const { position, normal } = geometry.attributes;
  const groups = new Map<string, Vector3>();
  const normals: Vector3[] = [];
  const n = new Vector3();
  for (let i = 0; i < position.count; i++) {
    const key = [0,1,2].map(k => Math.round(position.getComponent(i,k) * 100000)).join(",");
    let sum = groups.get(key);
    if (!sum) groups.set(key, sum = new Vector3());
    sum.add(n.fromBufferAttribute(normal,i));
    normals.push(sum);
  }
  for (const sum of groups.values()) sum.normalize();
  normals.forEach((v,i) => {
    if (v.lengthSq() > .5) normal.setXYZ(i,v.x,v.y,v.z);
  });
}

// Preserve original vertex numbers for the distant walker's precomputed indices.
// Each new point follows the tangent planes and bone weights of both ends.
export function roundBody(source: BufferGeometry) {
  const geo = source.clone();
  smoothSeams(geo);
  const { position, normal, uv, skinIndex, skinWeight } = geo.attributes;
  const vertices: number[] = [], coords: number[] = [], joints: number[] = [], weights: number[] = [];
  for (let i=0; i<position.count; i++) {
    vertices.push(position.getX(i),position.getY(i),position.getZ(i));
    coords.push(uv.getX(i),uv.getY(i));
    for (let j=0; j<4; j++) {
      joints.push(skinIndex.getComponent(i,j));
      weights.push(skinWeight.getComponent(i,j));
    }
  }
  const edges = new Map<number,number>();
  const start = new Vector3(), delta = new Vector3(), a = new Vector3(), b = new Vector3();
  function midpoint(i: number, j: number) {
    const key = Math.min(i,j)*position.count + Math.max(i,j);
    const cached = edges.get(key);
    if (cached !== undefined) return cached;
    const index = vertices.length/3;
    edges.set(key,index);
    start.fromBufferAttribute(position,i);
    delta.fromBufferAttribute(position,j).sub(start);
    a.fromBufferAttribute(normal,i);
    b.fromBufferAttribute(normal,j);
    start.addScaledVector(delta,.5).addScaledVector(a,-.115*a.dot(delta)).addScaledVector(b,.115*b.dot(delta));
    vertices.push(start.x,start.y,start.z);
    coords.push((uv.getX(i)+uv.getX(j))*.5,(uv.getY(i)+uv.getY(j))*.5);
    const influences = new Map<number,number>();
    for (const v of [i,j]) for (let k=0;k<4;k++) {
      const bone = skinIndex.getComponent(v,k);
      influences.set(bone,(influences.get(bone) ?? 0)+skinWeight.getComponent(v,k));
    }
    const strongest = [...influences].sort((a,b)=>b[1]-a[1]).slice(0,4);
    const total = strongest.reduce((sum,pair)=>sum+pair[1],0);
    for(let k=0;k<4;k++) {
      joints.push(strongest[k]?.[0] ?? 0);
      weights.push((strongest[k]?.[1] ?? 0)/total);
    }
    return index;
  }
  const triangles: number[] = [], index = source.index!;
  for(let i=0;i<index.count;i+=3) {
    const p=index.getX(i), q=index.getX(i+1), r=index.getX(i+2);
    const x=midpoint(p,q), y=midpoint(q,r), z=midpoint(r,p);
    triangles.push(p,x,z, x,q,y, z,y,r, x,y,z);
  }
  geo.setIndex(triangles);
  geo.clearGroups();
  geo.setAttribute("position",new Float32BufferAttribute(vertices,3));
  geo.setAttribute("uv",new Float32BufferAttribute(coords,2));
  geo.setAttribute("skinIndex",new Uint16BufferAttribute(joints,4));
  geo.setAttribute("skinWeight",new Float32BufferAttribute(weights,4));
  geo.deleteAttribute("normal");
  smoothSeams(geo);
  geo.computeBoundingBox();
  geo.computeBoundingSphere();
  return geo;
}

// Relax the original corners as well as the new edges. Group by location so
// duplicated vertices on opposite sides of a UV seam move together.
export function sculptSurface(source: BufferGeometry) {
  const geo = roundBody(roundBody(source));
  const p = geo.attributes.position, index = geo.index!;
  const groups = new Map<string,number>();
  const ids = new Uint32Array(p.count);
  const centers: Vector3[] = [], neighbors: Set<number>[] = [];
  for(let i=0;i<p.count;i++) {
    const key = [0,1,2].map(k=>Math.round(p.getComponent(i,k)*1e5)).join(",");
    if (!groups.has(key)) {
      groups.set(key,centers.length);
      centers.push(new Vector3().fromBufferAttribute(p,i));
      neighbors.push(new Set());
    }
    ids[i] = groups.get(key)!;
  }
  for(let i=0;i<index.count;i+=3) for(let j=0;j<3;j++) {
    const a=ids[index.getX(i+j)], b=ids[index.getX(i+(j+1)%3)];
    neighbors[a].add(b);
    neighbors[b].add(a);
  }
  const mean = new Vector3();
  for(let pass=0;pass<4;pass++) {
    const next = centers.map((point,i)=>{
      const ring=neighbors[i];
      if(ring.size<3) return point;
      mean.set(0,0,0);
      for(const j of ring) mean.add(centers[j]);
      return point.clone().lerp(mean.divideScalar(ring.size),.57);
    });
    next.forEach((v,i)=>centers[i]=v);
  }
  for(let i=0;i<p.count;i++) {
    const v=centers[ids[i]];
    p.setXYZ(i,v.x,v.y,v.z);
  }
  smoothSeams(geo);
  geo.computeBoundingBox();
  geo.computeBoundingSphere();
  return geo;
}
