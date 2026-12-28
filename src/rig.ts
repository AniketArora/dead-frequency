import * as THREE from "three";
import { clone as cloneSkinned } from "three/examples/jsm/utils/SkeletonUtils.js";

/** The clip each pace uses. */
const CLIPS = { idle: "idle-a", walk: "walk", run: "jog", jump: "jump-2" };
export type Pace = keyof typeof CLIPS;

/** A body with materials and a mixer of its own, standing idle and out of sight. */
export function cloneRig(source: THREE.Object3D): THREE.Object3D {
  let skinned = false;
  source.traverse((part) => { skinned ||= part instanceof THREE.SkinnedMesh; });
  const body = skinned ? cloneSkinned(source) : source.clone(true);
  body.traverse((part) => {
    if (!(part instanceof THREE.Mesh)) return;
    part.material = Array.isArray(part.material) ? part.material.map((row) => row.clone()) : part.material.clone();
    part.castShadow = part.receiveShadow = true;
  });
  const clips = source.userData.clips as THREE.AnimationClip[] | undefined;
  if (clips?.length) {
    const mixer = new THREE.AnimationMixer(body);
    const actions = Object.fromEntries(clips.map((clip) => [clip.name, mixer.clipAction(clip)]));
    Object.assign(body.userData, { mixer, actions, anim: actions[CLIPS.idle]?.play() });
  }
  const fit = (source.userData.fit as number | undefined) ?? 1;
  body.userData.fit = fit;
  body.scale.setScalar(fit);
  body.visible = false;
  return body;
}

export function playAnim(body: THREE.Object3D, pace: Pace, dt: number): void {
  const mixer = body.userData.mixer as THREE.AnimationMixer | undefined;
  if (!mixer) return;
  const next = (body.userData.actions as Record<string, THREE.AnimationAction>)[CLIPS[pace]];
  if (next && body.userData.anim !== next) {
    (body.userData.anim as THREE.AnimationAction | undefined)?.fadeOut(0.12);
    next.reset().fadeIn(0.12).play();
    body.userData.anim = next;
  }
  mixer.update(dt);
}
