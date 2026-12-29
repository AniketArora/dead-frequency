import * as THREE from "three";
import { MeshBasicNodeMaterial, type Node } from "three/webgpu";
import { cameraPosition, float, hash, mrt, positionWorld, reflector, screenUV, smoothstep, time, uv, vec2, vec3 } from "three/tsl";

export function rippleSlope(xz: Node<"vec2">, rain: Node<"float">) {
  const grid = xz.mul(2.2);
  const cell = grid.floor();
  const seed = cell.dot(vec2(31.67, 117.3));
  const center = vec2(hash(seed), hash(seed.add(45.2))).mul(.42).add(.29);
  const delta = grid.fract().sub(center);
  const radius = delta.length();
  const age = time.mul(.83).add(hash(seed.add(93.7))).fract();
  const wave = radius.sub(age.mul(.48));
  const envelope = smoothstep(0, .115, wave.abs()).oneMinus().mul(smoothstep(.28, .51, radius).oneMinus()).mul(age.oneMinus());
  return delta.div(radius.max(.01)).mul(wave.mul(86).cos().mul(envelope).mul(rain).mul(.10));
}

/** A single shallow reflection on the flat approach. The proxy plane clips below the water line. */
export function checkpointPuddle(rain: Node<"float">, wetness: Node<"float">) {
  const material = new MeshBasicNodeMaterial({ transparent: true, depthWrite: false });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(6.2, 4.1), material);
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.set(.65, .017, 5.2);
  mesh.userData.camSkip = true;
  mesh.renderOrder = .1;
  const mirror = reflector({ target: mesh, resolutionScale: .28, samples: 0, bounces: false });
  const slope = rippleSlope(positionWorld.xz, rain);
  const coordinates = screenUV.flipX().add(slope.mul(.13)).clamp(.004, .996);
  material.colorNode = mirror.sample(coordinates).rgb.mul(.85).add(vec3(.015,.021,.027));
  material.mrtNode = mrt({ velocity: vec2(2) });
  const center = uv().sub(.5).mul(2);
  const ragged = center.length().add(center.x.mul(19).sin().mul(center.y.mul(23).cos()).mul(.077));
  const fresnel = cameraPosition.sub(positionWorld).normalize().y.saturate().oneMinus().pow(2);
  material.opacityNode = smoothstep(.49, .99, ragged).oneMinus().mul(fresnel.mul(.48).add(.28))
    .mul(float(.5).add(wetness.mul(.5)));
  return mesh;
}
