import * as THREE from "three";
import type { Node } from "three/webgpu";
import { abs, clamp, length, luminance, mix, positionGeometry, smoothstep, step, texture, uniformArray, varying, vec2, vec3 } from "three/tsl";

/** Headgear baked into the walker. Each enemy shows the one its outfit names and folds the rest away. */
export const GEAR = { none: 0, helmet: 1, hardhat: 2, hood: 3, ribs: 4, swollen: 5, charred: 6, filter: 7, growth: 8, blind: 9 } as const;

type Outfit = {
  skin: number;
  legs: number;
  /** Bare-chested without one. */
  top?: number;
  /** How far the sleeves reach: 0 at the shoulder, 1 at the wrist. */
  sleeve?: number;
  /** Where the trousers stop, in metres off the ground. 0 tucks them into the boots. */
  hem?: number;
  gear?: keyof typeof GEAR;
  /** Reflective bands, or the shirt that shows between two lapels. */
  trim?: ["bands" | "lapels", number];
  eyes?: number;
  /** Light under the skin, in the colour of the eyes: embers in the burnt, pus in the swollen. */
  sores?: number;
};

/**
 * One body plays every walker, so clothes tell them apart. Each kind keeps its own look: the crowd is a mix of people,
 * and anything that behaves differently is dressed so it can be picked out of that crowd.
 */
export const OUTFITS = {
  infantry: { skin: 0x9aa58c, top: 0x66703f, sleeve: .95, legs: 0x4a4c30, gear: "helmet" },
  docker: { skin: 0xa3a08a, top: 0x9f742b, sleeve: .16, legs: 0x34465c, gear: "hardhat", trim: ["bands", 0xdfe6df] },
  orderly: { gear: "filter", skin: 0x8b9b93, top: 0xc3c6b4, sleeve: .5, legs: 0x8d9484 },
  lodger: { gear: "growth", skin: 0x9f9d84, top: 0x692a2b, sleeve: .86, legs: 0x3d4f68 },
  drifter: { gear: "blind", skin: 0xa5a68f, top: 0xb0a890, sleeve: 0, legs: 0x5a4937 },
  runner: { skin: 0x9aa08c, top: 0x3d5468, sleeve: 1, legs: 0x23282e, gear: "hood", eyes: 0xffd24a },
  ghoul: { gear: "ribs", skin: 0xb7b6ac, legs: 0x3a322b, hem: .5, eyes: 0xff2a1c },
  bloater: { gear: "swollen", skin: 0x888648, legs: 0x453f30, hem: .3, eyes: 0xc6ff3a, sores: .23 },
  husk: { gear: "charred", skin: 0x37302b, legs: 0x201c1a, hem: .24, eyes: 0xff5a14, sores: .58 },
  riot: { skin: 0x8f9a88, top: 0x35444f, sleeve: 1, legs: 0x2a323a },
  prickly: { skin: 0x93a56c, top: 0xb1976a, sleeve: .5, legs: 0x735c3b, eyes: 0xd8ff5a },
  mourner: { gear: "blind", skin: 0xa9b2a6, top: 0x33333c, sleeve: 1, legs: 0x2b2b33, trim: ["lapels", 0xcfd2c6] },
  sexton: { gear: "growth", skin: 0xa2a68f, top: 0x6b5237, sleeve: .92, legs: 0x413a31 },
  sleeper: { gear: "filter", skin: 0xa6b0a4, top: 0xb9bcae, sleeve: .9, legs: 0x4b4a44 },
} satisfies Record<string, Outfit>;
export type OutfitId = keyof typeof OUTFITS;

const ids = Object.keys(OUTFITS) as OutfitId[];
// Width, height, depth and lateral stoop in the walker's local frame.
const proportions:Partial<Record<OutfitId,number[]>> = {
  infantry:[1.08,1.04,1.06,-.035], docker:[1.12,.93,1.16,.045], orderly:[.88,1.09,.92,.07],
  lodger:[1.04,.98,1.08,-.09], drifter:[.82,.94,.87,.045], runner:[1,.92,1.02,-.04],
  ghoul:[.86,1.08,.94,.065], bloater:[1.08,.93,1.31,-.02], husk:[.84,1.05,.86,-.07],
  mourner:[.85,1.09,.94,.025], sexton:[1.12,.95,1.1,-.068], sleeper:[.93,.97,.95,.05],
};
export const walkerShapes=ids.map(id=>proportions[id] ?? [1,1,1,0]);
export const walkerGear = Object.values<Outfit>(OUTFITS).map(o => GEAR[o.gear ?? "none"]);
const STREET: OutfitId[] = ["infantry", "docker", "lodger", "infantry", "orderly", "drifter"];
const BURIED: OutfitId[] = ["mourner", "sexton", "sleeper", "mourner"];
const KINDS: Record<string, OutfitId> = {
  runner: "runner", ghoul: "ghoul", bloater: "bloater", husk: "husk", brute: "riot", tank: "riot", plated: "riot", spitter: "prickly",
};

/** What an enemy wears. The same one always wears the same thing, alive or falling. */
export function outfitOf(kind: string, map: string, id: number): number {
  const crowd = map === "fog" ? BURIED : STREET;
  return ids.indexOf(KINDS[kind] ?? crowd[Math.abs(id * 7 + (id >> 3)) % crowd.length]);
}

const ROWS = 5;
const wardrobe = () => uniformArray(Object.values(OUTFITS as Record<string, Outfit>).flatMap((o) => {
  const row = (hex: number, w: number, power = 1) => new THREE.Vector4(...new THREE.Color(hex).multiplyScalar(power).toArray(), w);
  const [style, trim] = o.trim ?? ["none", 0];
  return [
    row(o.skin, o.top === undefined ? -1 : o.sleeve ?? 0), row(o.top ?? 0, o.hem ?? 0), row(o.legs, GEAR[o.gear ?? "none"]),
    row(trim, ["none", "bands", "lapels"].indexOf(style)), row(o.eyes ?? 0xff8a2a, o.sores ?? 0, 3.4),
  ];
}), "vec4");

const WAIST = .945, COLLAR = 1.505;

// Filter the cloth grain at distance so subpixel threads fade instead of sparkling.
const grainSize = 256;
const grain = new Uint8Array(grainSize * grainSize);
for (let i=0; i<grain.length; i++) {
  const roll = Math.sin((i % grainSize)*12.9898 + Math.floor(i/grainSize)*78.233)*43758.5453;
  grain[i] = Math.floor((roll-Math.floor(roll))*256);
}
const clothGrain = new THREE.DataTexture(grain,grainSize,grainSize,THREE.RedFormat);
clothGrain.wrapS = clothGrain.wrapT = THREE.RepeatWrapping;
clothGrain.magFilter = THREE.LinearFilter;
clothGrain.minFilter = THREE.LinearMipmapLinearFilter;
clothGrain.generateMipmaps = true;
clothGrain.needsUpdate = true;

function blot(at: Node<"vec2">) {
  return texture(clothGrain, at.add(.5).div(grainSize)).r;
}

/**
 * Dresses the walker where it stands in its rest pose, arms at its sides: up is height off the ground, and anything
 * more than a hand's breadth out is an arm. Painting there keeps every hem crisp however few triangles the body has.
 */
export function outfit(map: THREE.Texture, worn: Node<"float">) {
  const rows = wardrobe(), at = (k: number) => rows.element(worn.mul(ROWS).add(k).toInt()) as unknown as Node<"vec4">;
  const row = (k: number) => varying(at(k));
  const skin = row(0), top = row(1), legs = row(2), trim = row(3), eyes = row(4);
  const p = positionGeometry, side = abs(p.x), up = p.y, ahead = step(0, p.z), arm = step(.245, side), body = arm.oneMinus();

  // Coarse and fine noise fray the hems, tear the cloth and break up the blood. The back differs from the front.
  const spot = vec2(p.x.add(ahead.mul(5.3)).add(worn.mul(2.7)), up);
  const patch = blot(spot.mul(12)), thread = blot(spot.mul(47)), rough = patch.mul(.78).add(thread.mul(.22));
  const fray = patch.mul(1.2).add(thread.mul(.8)).sub(1);

  const sleeve = step(mix(1.41, .8, skin.w).add(fray.mul(.022)), up), chest = step(WAIST, up).mul(step(up, fray.mul(.014).add(COLLAR)));
  const cloth = step(0, skin.w).mul(mix(chest, sleeve, arm)), torn = smoothstep(.735, .765, rough);
  const trousers = body.mul(step(up, WAIST)).mul(step(fray.mul(.035).add(top.w), up));
  const boots = body.mul(step(up, fray.mul(.006).add(.145))), belt = body.mul(step(abs(up.sub(WAIST)), .017));

  // The model's own shading, freed from the colours it was painted in.
  const drawn = luminance(texture(map).rgb), fold = clamp(drawn.div(mix(.17, .06, trousers)), .5, 1.45);
  const bands = step(abs(abs(up.sub(1.2)).sub(.085)), .02).add(step(abs(side.sub(.13)), .02).mul(step(1.1, up))).clamp().mul(chest).mul(body);
  const lapels = step(side, up.sub(1.14).mul(.26)).mul(step(.02, p.z)).mul(chest);
  const dressed = mix(mix(top.rgb, trim.rgb, bands.mul(step(abs(trim.w.sub(1)), .5))), trim.rgb, lapels.mul(step(1.5, trim.w)));

  let color: Node<"vec3"> = mix(skin.rgb, dressed, cloth.mul(torn.oneMinus()));
  color = mix(color, legs.rgb, trousers).mul(fold);
  color = mix(color, vec3(.022, .019, .017), boots.max(belt).mul(.92));
  const hair = step(1.735, up.add(fray.mul(.014))).add(step(1.645, up).mul(step(p.z, -.03))).clamp();
  color = mix(color, vec3(.03, .024, .02), hair.mul(.86));
  // It fed recently: a bib of blood down the front, red to the wrists, and mud up the shins.
  const bib = smoothstep(.08, .3, length(vec2(p.x.mul(1.7), up.sub(1.45).mul(.85))).oneMinus().sub(.72).add(fray.mul(.17))).mul(ahead).mul(body);
  const hands = arm.mul(smoothstep(.95, .82, up.add(fray.mul(.06))));
  color = mix(color, vec3(.15, .008, .006), bib.max(hands.mul(.8)).max(torn.mul(cloth).mul(.7)));
  color = mix(color, vec3(.05, .036, .024), smoothstep(.5, .06, up).mul(body).mul(.42));

  const socket = length(vec2(side.sub(.042), up.sub(1.688).mul(1.4)));
  color = mix(color, vec3(.014,.007,.008), smoothstep(.054,.025,socket).mul(ahead));
  const gaze = smoothstep(.021, .009, socket).mul(step(.04, p.z));
  const decay = smoothstep(.42,.24,rough).mul(cloth.oneMinus()).mul(step(.78,up));
  color = mix(color, vec3(.113,.026,.026), decay.mul(.63));
  // Cracks run along the edges of the coarse noise.
  const sores = smoothstep(.075, .015, abs(patch.sub(.52))).mul(thread.mul(.8).add(.4)).mul(eyes.w).mul(step(up, 1.55)).mul(boots.oneMinus());
  // Read while the body is still being placed, so it cannot come from the varyings above.
  return { color, glow: eyes.rgb.mul(gaze.add(sores.mul(.3))), gear: at(2).w };
}
