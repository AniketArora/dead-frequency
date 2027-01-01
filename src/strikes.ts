import * as THREE from "three";
import { MeshBasicNodeMaterial } from "three/webgpu";
import { abs, attribute, cameraPosition, cos, float, hash, max, mix, sign, sin, smoothstep, step, time, uv, vec3, vec4 } from "three/tsl";
import { Batch } from "./batch";
import type { Floor } from "./decals";
import { inkOf } from "./palette";
import { preferences } from "./preferences";
import { fieldReach, PULSE_RADIUS } from "./sim/game";
import type { GameState, Strike } from "./sim/types";

type Point = { x: number; y: number; z: number };

const TURN = Math.PI * 2;
/** Points around a wave where the ground is sampled. */
const SPOKES = 8;
const PELLETS = 9;
/** Half the angle a blade or a shotgun covers, in radians. They match the arcs `fireWeapon` damages. */
const SWING = 1.47, SPREAD = 1.1;

const additive = () => new MeshBasicNodeMaterial({
  transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, fog: false, toneMapped: false,
});

/** A crescent of light that sweeps around the operator. `play` is progress, heading, half angle (its sign is the direction) and lean. */
function bladePaint() {
  const at = attribute("at", "vec4"), play = attribute("play", "vec4"), tint = attribute("tint", "vec4");
  const out = uv().y, along = uv().x.sub(.5).mul(2);
  const material = additive();
  const turn = along.mul(abs(play.z)), angle = turn.add(play.y), r = mix(.3, 1, out).mul(at.w);
  material.positionNode = vec3(at.x.add(sin(angle).mul(r)), at.y.add(sin(turn).mul(r).mul(play.w)), at.z.add(cos(angle).mul(r)));
  const behind = play.x.mul(1.75).sub(along.mul(sign(play.z)).mul(.5).add(.5));
  const tail = behind.div(.85).oneMinus().clamp().mul(step(0, behind));
  // Thin where it has faded, wide just behind the edge.
  const body = smoothstep(mix(.94, .3, tail), 1, out).pow(1.5).mul(smoothstep(1, .95, out));
  const strength = tail.pow(1.4).mul(body).mul(smoothstep(1, .72, play.x)).mul(tint.a);
  const heat = smoothstep(.72, 1, tail).mul(smoothstep(.55, .92, out));
  material.colorNode = vec4(tint.rgb.mul(strength).mul(2.6).add(strength.mul(heat).mul(2.4)), 1);
  return material;
}

/** A ribbon from one point to another that always faces the camera. `play` is its head, its tail, a seed and how white it burns. */
function streakPaint() {
  const start = attribute("start", "vec4"), end = attribute("end", "vec4"), play = attribute("play", "vec4"), tint = attribute("tint", "vec4");
  const along = uv().x, across = uv().y.sub(.5);
  const material = additive();
  const spine = mix(start.xyz, end.xyz, along);
  const side = end.xyz.sub(start.xyz).normalize().cross(cameraPosition.sub(spine)).normalize();
  // Lightning kinks anew a couple of dozen times a second, and stays pinned at both ends.
  const joint = along.mul(24).round().add(play.z.mul(64)), beat = time.mul(26).floor().mod(512).mul(89);
  // Combine a broad bend with fine branches instead of displacing every joint independently.
  const key = joint.add(beat);
  const bend = sin(along.mul(13).add(hash(play.z).mul(TURN))).mul(.32);
  const kink = side.mul(hash(key).sub(.5).mul(.56).add(bend))
    .add(vec3(0, 1, 0).mul(hash(key.add(4099)).sub(.5).mul(.42)));
  // Pin the centre vertex too, so a fork can leave the arc without a gap.
  const free = smoothstep(0, .12, along).mul(smoothstep(1, .88, along)).mul(smoothstep(0,.08,abs(along.sub(.5))));
  material.positionNode = spine.add(side.mul(across).mul(start.w)).add(kink.mul(end.w).mul(free));
  const wide = abs(across).mul(2), core = smoothstep(.36, .04, wide), glow = smoothstep(1, 0, wide).pow(2.2);
  const lit = smoothstep(play.y.sub(.02), play.y.add(.16), along).mul(smoothstep(play.x, play.x.sub(.05), along)).mul(tint.a);
  material.colorNode = vec4(tint.rgb.mul(glow).mul(1.5).add(tint.rgb.add(.5).mul(core).mul(play.w)).mul(lit), 1);
  return material;
}

/** A low wall of light that hugs the ground. `play` is its style (0 smooth, 1 flame, 2 ice), a seed, its height and how solid it is inside. */
function wavePaint() {
  const at = attribute("at", "vec4"), near = attribute("near", "vec4"), rest = attribute("rest", "vec4");
  const play = attribute("play", "vec4"), tint = attribute("tint", "vec4");
  const around = uv().x.mul(SPOKES), angle = uv().x.mul(TURN), up = uv().y;
  const material = additive();
  const ground = [near.x, near.y, near.z, near.w, rest.x, rest.y, rest.z, rest.w].map((height, i) => {
    const gap = abs(around.sub(i));
    // The first spoke is also the last, so the ring closes.
    return height.mul(max(gap.oneMinus(), i ? 0 : gap.sub(SPOKES - 1)).clamp());
  }).reduce((sum, part) => sum.add(part));
  const flame = step(.5, play.x).mul(step(play.x, 1.5)), ice = step(1.5, play.x);
  material.positionNode = vec3(at.x.add(sin(angle).mul(at.w)), at.y.add(ground).add(up.mul(play.z)), at.z.add(cos(angle).mul(at.w)));
  const lick = sin(angle.mul(23).add(time.mul(7.3)).add(play.y)).mul(.5).add(sin(angle.mul(41).sub(time.mul(11)).add(play.y)).mul(.3)).add(sin(angle.mul(9).add(time.mul(3.1))).mul(.2));
  const shard = abs(angle.mul(15).add(play.y).fract().sub(.5)).mul(2);
  const top = mix(mix(float(1), lick.mul(.48).add(.52), flame), shard.mul(.75).add(.25), ice);
  const body = smoothstep(top, 0, up).pow(1.7), foot = smoothstep(.16, 0, up);
  const broken = mix(float(1), smoothstep(.18,.75,top), flame);
  material.colorNode = vec4(tint.rgb.mul(body.mul(play.w).add(foot.mul(1.5))).add(foot.mul(body).mul(.5)).mul(tint.a).mul(broken), 1);
  return material;
}

/** What a weapon does the instant it fires: blades, shot, lightning and waves. The rules leave these in `g.strikes`. */
export class Strikes {
  private blades: Batch;
  private streaks: Batch;
  private waves: Batch;
  private tint = new THREE.Color();
  private floor: Floor = () => 0;

  constructor(scene: THREE.Object3D) {
    this.blades = new Batch(scene, new THREE.PlaneGeometry(1, 1, 40, 5), bladePaint(), 48, ["at", "play", "tint"]);
    this.streaks = new Batch(scene, new THREE.PlaneGeometry(1, 1, 24, 1), streakPaint(), 160, ["start", "end", "play", "tint"]);
    this.waves = new Batch(scene, new THREE.PlaneGeometry(1, 1, 64, 4), wavePaint(), 40, ["at", "near", "rest", "play", "tint"]);
  }

  /** A ring of light standing on the ground. */
  wave(x: number, z: number, r: number, color: number, solid: number, { tall = 1, style = 0, inside = .6 } = {}) {
    const { r: red, g, b } = this.tint.setHex(color);
    const y = this.floor(x, z);
    const lay = (i: number) => this.floor(x + Math.sin(i / SPOKES * TURN) * r, z + Math.cos(i / SPOKES * TURN) * r) - y + .03;
    this.waves.add([x, y, z, r], [lay(0), lay(1), lay(2), lay(3)], [lay(4), lay(5), lay(6), lay(7)],
      [style, (x * 3 + z * 5) % TURN, tall, inside], [red, g, b, solid]);
  }

  streak(from: Point, to: Point, color: number, solid: number, { width = .1, jag = 0, head = 1.1, tail = -.2, seed = 0, white = 1 } = {}) {
    const { r, g, b } = this.tint.setHex(color);
    this.streaks.add([from.x, from.y, from.z, width], [to.x, to.y, to.z, jag], [head, tail, seed, white], [r, g, b, solid]);
  }

  /** A crescent. `spread` is half its angle, and a negative one sweeps the other way. */
  blade(x: number, y: number, z: number, reach: number, yaw: number, spread: number, progress: number, color: number, solid = 1, lean = 0) {
    const { r, g, b } = this.tint.setHex(color);
    this.blades.add([x, y, z, reach], [progress, yaw, spread, lean], [r, g, b, solid]);
  }

  begin(g: GameState, floor: Floor) {
    // Up on a bridge, his own waves cross the deck instead of the ground below it.
    const deck = g.grounded && g.py - floor(g.px, g.pz) > .6 ? g.py : -Infinity;
    this.floor = deck > -Infinity ? (x, z) => Math.hypot(x - g.px, z - g.pz) < 14 ? Math.max(deck, floor(x, z)) : floor(x, z) : floor;
    for (const batch of [this.blades, this.streaks, this.waves]) batch.begin();
  }

  /** `now` runs on past the end of a run, so the last blow does not hang in the air. */
  update(g: GameState, now: number) {
    const field = fieldReach(g);
    if (field) this.wave(g.px, g.pz, field, inkOf("aura"), .82 + .1 * Math.sin(g.realT * 9), { style: 1, tall: .8 });
    for (const [i, s] of g.strikes.entries()) this.draw(s, i, now - s.at, g);
    const { impact, pulse } = g;
    this.ring(impact, impact && now - impact.at, .34, impact?.radius ?? 0, 0xffae38, .9);
    this.ring(pulse, pulse && now - pulse.at, .5, PULSE_RADIUS, inkOf("pulse"), 1.7);
  }

  /** A wave that races out to `reach` and is gone after `life` seconds. */
  ring(at: { x: number; z: number } | null | undefined, age: number | null | undefined, life: number, reach: number, color: number, tall: number, style = 0) {
    if (!at || age == null || age < 0 || age >= life) return;
    const t = age / life, out = 1 - (1 - t) ** 3;
    this.wave(at.x, at.z, Math.max(.05, reach * out), color, (1 - t) ** 1.3, { style, tall: tall * (1 - t * .6) });
  }

  private draw(s: Strike, index: number, age: number, g: GameState) {
    const color = inkOf(s.weapon);
    switch (s.shape) {
      case "swing": {
        const t = (age - s.turn * .07) / .26;
        // A blade stays in his hands, so it moves with him.
        if (t >= 0 && t < 1) this.blade(g.px, g.py + 1.05, g.pz, s.reach, s.yaw, s.turn % 2 ? -SWING : SWING, t, color, 1, s.turn % 2 ? .16 : -.16);
        break;
      }
      case "spin": {
        const t = (age - s.turn * .08) / .34;
        if (t >= 0 && t < 1) this.blade(g.px, g.py + .95, g.pz, s.reach, s.yaw + Math.PI, s.turn % 2 ? -Math.PI : Math.PI, t, color, 1, s.turn % 2 ? .07 : -.07);
        break;
      }
      case "blast": {
        const t = (age - s.turn * .06) / .22;
        if (t < 0 || t >= 1) break;
        for (let i = 0; i < PELLETS; i++) {
          const stray = Math.sin(i * 12.9 + s.at * 71 + s.turn * 5) * .06;
          const a = s.yaw + ((i + .5) / PELLETS - .5) * 2 * SPREAD + stray, x = Math.sin(a), z = Math.cos(a), far = s.reach * (.86 + stray * 2);
          this.streak({ x: s.x + x * .7, y: s.y, z: s.z + z * .7 }, { x: s.x + x * far, y: s.y - .25, z: s.z + z * far }, color, 1 - t * .5,
            { width: .13, head: t * 1.5, tail: t * 1.5 - .55, white: 1.5 });
        }
        if (preferences.effects) this.blade(s.x, s.y - .1, s.z, s.reach * (.35 + .65 * t), s.yaw, SPREAD, .5, color, .3 * (1 - t));
        break;
      }
      case "trace": {
        const t = age / .36;
        if (t < 1 && s.to) this.streak(s, s.to, color, (1 - t) ** 1.5, { width: .34 - .16 * t, tail: t * .8 - .25, white: 2.4 });
        break;
      }
      case "arc": {
        const t = (age - s.turn * .035) / .24;
        if (t < 0 || t >= 1 || !s.to) break;
        const seed = index + 1, jag = Math.min(.76, s.reach * .107);
        const width = Math.min(.092, .035 + s.reach * .014) / (1 + s.turn * .15);
        const charge = 1 - t * .83;
        const violet = s.weapon === "lightning" || s.weapon === "thunderhead";
        this.streak(s, s.to, violet ? 0xda9aff : color, charge, { width, jag, seed, white: 2.8 });
        if (!preferences.effects || preferences.economy) break;
        const corona = violet ? 0x962dff : color;
        this.streak(s, s.to, corona, .32 * charge, { width: width * 5, jag, seed, white: 0 });
        if (index < 12 && s.reach > 2.5) {
          const mid = { x:(s.x+s.to.x)*.5, y:(s.y+s.to.y)*.5, z:(s.z+s.to.z)*.5 };
          const side = seed%2 ? .14 : -.14;
          const tip = { x:mid.x+(s.to.x-s.x)*.28+(s.to.z-s.z)*side,
            y:mid.y+Math.sin(s.at*47+seed)*.8, z:mid.z+(s.to.z-s.z)*.28-(s.to.x-s.x)*side };
          this.streak(mid, tip, corona, charge, { width:width*.52, jag:jag*.43, seed:seed+31, white:1.6, head:1.06-t*.35 });
        }
        break;
      }
      case "wave": {
        const ice = s.weapon === "frost";
        this.ring(ice ? s : { x: g.px, z: g.pz }, age, ice ? .46 : .3, s.reach, color, ice ? 1.5 : 1.2, ice ? 2 : 0);
      }
    }
  }

  end() {
    for (const batch of [this.blades, this.streaks, this.waves]) batch.end();
  }
}
