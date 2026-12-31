import * as THREE from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";

function painted(geometry: THREE.BufferGeometry, color: number) {
  const part = geometry.index ? geometry.toNonIndexed() : geometry;
  const normals = part.getAttribute("normal");
  const tint = new THREE.Color(color);
  const colors = new THREE.BufferAttribute(new Float32Array(normals.count * 3), 3);
  for (let i = 0; i < normals.count; i++) {
    const light = .72 + .24 * normals.getY(i) + .18 * normals.getX(i);
    colors.setXYZ(i, tint.r * light, tint.g * light, tint.b * light);
  }
  return part.setAttribute("color", colors);
}

function box(w: number, h: number, d: number, y: number, color: number) {
  return painted(new THREE.BoxGeometry(w,h,d).translate(0,y,0), color);
}

// A dark centre, pale edges and alternating facets keep the shard legible in silhouette.
function crystal() {
  const shape = new THREE.LatheGeometry([
    new THREE.Vector2(0,-.35), new THREE.Vector2(.143,-.19),
    new THREE.Vector2(.131,.17), new THREE.Vector2(0,.35),
  ], 6).toNonIndexed();
  const p = shape.getAttribute("position");
  const colors = new THREE.BufferAttribute(new Float32Array(p.count * 3), 3);
  const tint = new THREE.Color();
  for (let i=0; i<p.count; i++) {
    const face = Math.floor(i/18);
    const y = p.getY(i);
    tint.setHex(Math.abs(y) > .3 ? 0xefffff : [0x118aff,0x55edff,0x165bd8,0x17bfff,0x95fbff,0x368aff][face]);
    tint.multiplyScalar(y < 0 ? 1.24 : .8);
    colors.setXYZ(i,tint.r,tint.g,tint.b);
  }
  return shape.setAttribute("color", colors);
}

export function supplyBatches() {
  const material = new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false });
  const batch = (...parts: THREE.BufferGeometry[]) =>
    new THREE.InstancedMesh(mergeGeometries(parts), material, 2048);
  const coin = (r: number, depth: number, color: number) =>
    painted(new THREE.CircleGeometry(r,10).rotateY(Math.PI).translate(0,0,-depth/2),color);
  return {
    xp: batch(crystal()),
    gold: batch(coin(.235,.085,0xffdc55),coin(.175,.1,0xff9415),painted(new THREE.PlaneGeometry(.075,.225).rotateY(Math.PI).translate(0,0,-.061),0xffef87)),
    borgar: batch(box(.56,.42,.29,0,0xe33d22),box(.33,.1,.31,0,0xfffbe4),box(.1,.32,.32,0,0xfffbe4)),
    power: batch(box(.35,.54,.35,0,0xff721b),box(.43,.11,.43,.27,0xffdb71),
      box(.43,.11,.43,-.27,0xffdb71),box(.37,.105,.37,0,0xfff5bc)),
  };
}

export function droneGeometry() {
  const parts = [
    box(1.25,.78,1.45,0,0x243439), box(1.36,.24,1.48,.33,0xe3cd8c),
    box(.72,.24,.14,.01,0xff4616).translate(0,0,-.75),
    box(2.5,.18,.4,0,0x727d74),
  ];
  for (const x of [-1.17,1.17]) {
    parts.push(painted(new THREE.RingGeometry(.48,.69,12).rotateX(-Math.PI/2).translate(x,.19,0),0xffad33),
      box(.24,.12,1.04,.2,0xd1e4dc).rotateY(x).translate(x,0,0));
  }
  return mergeGeometries(parts);
}

const caseMeshes: THREE.Mesh[] = [];
export function supplyCase(look = 0) {
  const kind = look % 3;
  if (caseMeshes[kind]) return caseMeshes[kind].clone();
  const paint = [0xffac48, 0x6ad7c8, 0xff5a3a][kind];
  const shell=[0x354854, 0x24383a, 0x3a2a28][kind], trim=0x111a22, steel=0x98a9aa;
  const parts = [
    painted(new RoundedBoxGeometry(1.46,.57,.88,2,.065).translate(0,.34,0),shell),
    box(1.51,.07,.94,.62,trim), box(1.49,.033,.95,.66,0xffd66b),
    painted(new RoundedBoxGeometry(1.48,.16,.91,2,.039).translate(0,.75,0),shell), box(1.32,.06,.75,.83,shell),
    box(.52,.08,.1,.38,trim).translate(0,0,-.51),
  ];
  for (const s of [-1,1]) {
    parts.push(box(.14,.86,.98,.44,trim).translate(.57*s,0,0),
      box(.13,.21,.08,.57,steel).translate(.57*s,0,-.5),
      box(.06,.17,.13,.43,steel).translate(.23*s,0,-.47),
      box(.07,.55,.88,.35,trim).translate(.74*s,0,0),
      box(.1,.11,.44,.49,steel).translate(.75*s,0,0));
    for (const y of [.12,.76]) parts.push(box(.22,.15,1,y,steel).translate(.675*s,0,0));
    for (const z of [-.45,.45]) parts.push(box(.93,.09,.04,.16,paint).translate(0,0,z));
  }
  for (const side of [-1,1]) {
    for (const x of [-.57,.57]) {
      parts.push(box(.105,.18,.052,.56,steel).translate(x,0,side*.5));
      for(const y of [.12,.51,.76]) {
        parts.push(painted(new THREE.CylinderGeometry(.026,.026,.018,6)
          .rotateX(Math.PI/2).translate(x,y,side*.534),trim));
      }
    }
    for (let i=0;i<6;i++) parts.push(box(.049,.076,.013,.745,paint).rotateZ(-.32)
      .translate(-.48+i*.096,.04,side*.46));
    parts.push(box(.36,.028,.03,.35,paint).translate(0,0,side*.452));
  }
  for (const angle of [0,Math.PI/2]) {
    parts.push(box(.14,.024,.52,.87,paint).rotateY(angle));
  }
  caseMeshes[kind] = new THREE.Mesh(mergeGeometries(parts),new THREE.MeshBasicMaterial({vertexColors:true,toneMapped:false}));
  return caseMeshes[kind].clone();
}
