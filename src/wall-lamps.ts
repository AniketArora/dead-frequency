import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { halo } from "./effects";
import { stationLamps } from "./local-light";

/**
 * The fixtures behind the Station 07 site lightmap. Each pool on the ground comes from a visible lamp:
 * a steel housing on the wall, a lit lens and a halo in front of it. Housings, lenses and halos each merge into one draw.
 */
export function wallLamps(height: (x: number, z: number) => number) {
  const housings: THREE.BufferGeometry[] = [], lenses: THREE.BufferGeometry[] = [], halos: THREE.BufferGeometry[] = [];
  const colour = (geometry: THREE.BufferGeometry, rgb: readonly number[]) => {
    const count = geometry.attributes.position.count, data = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) data.set(rgb, i * 3);
    geometry.setAttribute("color", new THREE.BufferAttribute(data, 3));
    return geometry;
  };
  const place = new THREE.Matrix4(), turn = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0);
  for (const lamp of stationLamps()) {
    if (lamp.y > 5) continue;
    const y = height(lamp.x, lamp.z) + lamp.y;
    turn.setFromAxisAngle(up, Math.atan2(lamp.nx, lamp.nz));
    place.compose(new THREE.Vector3(lamp.x, y, lamp.z), turn, new THREE.Vector3(1, 1, 1));
    const red = lamp.color[1] < .2;
    // A sloped hood over the lens, so the light reads as thrown downwards.
    const hood = new THREE.BoxGeometry(.56, .2, .34).translate(0, .06, .17);
    const lens = new THREE.BoxGeometry(.44, .05, .26).translate(0, -.06, .19);
    const bracket = new THREE.BoxGeometry(.08, .34, .08).translate(0, .24, .04);
    housings.push(colour(hood.applyMatrix4(place), [.09, .095, .09]), colour(bracket.applyMatrix4(place), [.07, .07, .07]));
    lenses.push(colour(lens.applyMatrix4(place), red ? [3.2, .5, .2] : [3.4, 1.9, .75]));
    const glow = new THREE.PlaneGeometry(red ? 1.4 : 2.1, red ? 1.4 : 1.7).rotateX(-.35).translate(0, -.2, .42);
    halos.push(colour(glow.applyMatrix4(place), red ? [.75, .1, .04] : [.9, .5, .2]));
  }
  const solid = new THREE.Mesh(mergeGeometries(housings), new THREE.MeshLambertMaterial({ vertexColors: true }));
  const lit = new THREE.Mesh(mergeGeometries(lenses), new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false }));
  const glare = new THREE.Mesh(mergeGeometries(halos), new THREE.MeshBasicMaterial({
    vertexColors: true, map: halo, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false, side: THREE.DoubleSide,
  }));
  glare.renderOrder = 2;
  for (const mesh of [solid, lit, glare]) mesh.name = "Station 07 wall lamps";
  return [solid, lit, glare];
}
