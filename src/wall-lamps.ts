import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { attribute, normalView, positionViewDirection, positionWorld, sin, time, vec4 } from "three/tsl";
import { MeshBasicNodeMaterial } from "three/webgpu";
import { halo } from "./effects";
import { stationLamps } from "./local-light";

/**
 * The fixtures behind the Station 07 site lightmap. Each pool on the ground comes from a visible lamp:
 * a steel housing on the wall, a lit lens and a halo in front of it. Housings, lenses and halos each merge into one draw.
 */
/**
 * Light scattered by haze in a lamp's beam. Faces seen edge-on fade out, so the cone has no hard rim,
 * and slow drifting motes break up the fill. Colour and strength come from a vec4 "color" attribute.
 */
export function shaftMaterial() {
  const material = new MeshBasicNodeMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide });
  const tint = attribute<"vec4">("color", "vec4");
  const facing = normalView.dot(positionViewDirection).abs().pow(1.6);
  const p = positionWorld;
  const motes = sin(p.x.mul(1.7).add(p.y.mul(2.3)).add(time.mul(.4))).mul(sin(p.z.mul(1.9).sub(p.y.mul(1.3)).add(time.mul(.27)))).mul(.18).add(.88);
  material.colorNode = vec4(tint.rgb.mul(tint.a).mul(facing).mul(motes), 1);
  material.toneMapped = false;
  material.fog = false;
  return material;
}

/** A hazy cone from a lens down to its pool. Strength fades from the lens to the ground. */
export function shaftGeometry(top: number, bottom: number, length: number, rgb: readonly number[], strength: number) {
  const cone = new THREE.CylinderGeometry(top, bottom, length, 16, 6, true).translate(0, -length / 2, 0);
  const position = cone.attributes.position, data = new Float32Array(position.count * 4);
  for (let i = 0; i < position.count; i++) {
    const t = -position.getY(i) / length;
    data.set([rgb[0], rgb[1], rgb[2], strength * (1 - t) ** 1.7 * Math.min(1, t * 6 + .25)], i * 4);
  }
  cone.setAttribute("color", new THREE.BufferAttribute(data, 4));
  return cone;
}

export function wallLamps(height: (x: number, z: number) => number) {
  const housings: THREE.BufferGeometry[] = [], lenses: THREE.BufferGeometry[] = [], halos: THREE.BufferGeometry[] = [], shafts: THREE.BufferGeometry[] = [];
  const colour = (geometry: THREE.BufferGeometry, rgb: readonly number[]) => {
    const count = geometry.attributes.position.count, data = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) data.set(rgb, i * 3);
    geometry.setAttribute("color", new THREE.BufferAttribute(data, 3));
    return geometry;
  };
  const place = new THREE.Matrix4(), turn = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0);
  for (const lamp of stationLamps()) {
    if (lamp.y > 5 || lamp.fire) continue;
    const y = height(lamp.x, lamp.z) + lamp.y;
    turn.setFromAxisAngle(up, Math.atan2(lamp.nx, lamp.nz));
    place.compose(new THREE.Vector3(lamp.x, y, lamp.z), turn, new THREE.Vector3(1, 1, 1));
    const red = lamp.color[1] < .2;
    // A sloped hood over the lens, so the light reads as thrown downwards.
    const hood = new THREE.BoxGeometry(.56, .2, .34).translate(0, .06, .17);
    const lens = new THREE.BoxGeometry(.44, .05, .26).translate(0, -.06, .19);
    const bracket = new THREE.BoxGeometry(.08, .34, .08).translate(0, .24, .04);
    housings.push(colour(hood.applyMatrix4(place), [.09, .095, .09]), colour(bracket.applyMatrix4(place), [.07, .07, .07]));
    if (lamp.dead) {
      // A dead fixture: cracked dark glass, no glow and no beam.
      housings.push(colour(lens.applyMatrix4(place), [.05, .05, .045]));
      continue;
    }
    lenses.push(colour(lens.applyMatrix4(place), red ? [3.2, .5, .2] : [3.4, 1.9, .75]));
    const glow = new THREE.PlaneGeometry(red ? 1.4 : 2.1, red ? 1.4 : 1.7).rotateX(-.35).translate(0, -.2, .42);
    halos.push(colour(glow.applyMatrix4(place), red ? [.75, .1, .04] : [.9, .5, .2]));
    // The cone leans out from the wall to land on the pool baked into the site lightmap.
    const shaft = shaftGeometry(.24, 2.1, lamp.y - .05, red ? [.8, .12, .05] : [.95, .55, .22], red ? .16 : .22);
    const lean = lamp.reach * .32 / lamp.y;
    shaft.applyMatrix4(new THREE.Matrix4().set(1, 0, 0, 0, 0, 1, 0, 0, 0, -lean, 1, .2, 0, 0, 0, 1)).translate(0, -.08, 0);
    shafts.push(shaft.applyMatrix4(place));
  }
  const solid = new THREE.Mesh(mergeGeometries(housings), new THREE.MeshLambertMaterial({ vertexColors: true }));
  const lit = new THREE.Mesh(mergeGeometries(lenses), new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false }));
  const glare = new THREE.Mesh(mergeGeometries(halos), new THREE.MeshBasicMaterial({
    vertexColors: true, map: halo, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false, side: THREE.DoubleSide,
  }));
  glare.renderOrder = 2;
  const haze = new THREE.Mesh(mergeGeometries(shafts), shaftMaterial());
  haze.renderOrder = 3;
  haze.userData.camSkip = true;
  for (const mesh of [solid, lit, glare, haze]) mesh.name = "Station 07 wall lamps";
  return [solid, lit, glare, haze];
}
