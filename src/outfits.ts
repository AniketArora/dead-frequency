import * as THREE from "three";
import type { Node } from "three/webgpu";
import { abs, clamp, float, length, luminance, mix, positionGeometry, positionView, smoothstep, step, texture, uniformArray, varying, vec2, vec3 } from "three/tsl";

/** Headgear baked into the walker. Each enemy shows the one its outfit names and folds the rest away. */
export const GEAR = { none: 0, helmet: 1, hardhat: 2, hood: 3, ribs: 4, swollen: 5, charred: 6, smock: 7, jacket: 8, longHair: 9 } as const;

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
  infantry: { skin: 0x987865, top: 0x726444, sleeve: .52, legs: 0x403b30, gear: "helmet" },
  docker: { skin: 0xa3a08a, top: 0x967349, sleeve: .16, legs: 0x433f37, gear: "hardhat", trim: ["bands", 0xdfe6df] },
  orderly: { gear: "smock", skin: 0x8b7465, top: 0xddd0b6, sleeve: .31, legs: 0x65574a, hem: .69 },
  lodger: { gear: "jacket", skin: 0x9f9d84, top: 0x826955, sleeve: .86, legs: 0x403738 },
  drifter: { gear: "longHair", skin: 0x9b7c69, top: 0xceb797, sleeve: .22, legs: 0x5a4937, hem: .58 },
  runner: { skin: 0x9aa08c, top: 0x3d5468, sleeve: 1, legs: 0x23282e, gear: "hood", eyes: 0xffd24a },
  ghoul: { gear: "ribs", skin: 0xb7b6ac, legs: 0x3a322b, hem: .5, eyes: 0xff2a1c },
  bloater: { gear: "swollen", skin: 0x888648, legs: 0x453f30, hem: .3, eyes: 0xc6ff3a, sores: .23 },
  husk: { gear: "charred", skin: 0x37302b, legs: 0x201c1a, hem: .24, eyes: 0xff5a14, sores: .58 },
  riot: { skin: 0x8f9a88, top: 0x35444f, sleeve: 1, legs: 0x2a323a },
  prickly: { skin: 0x93a56c, top: 0xb1976a, sleeve: .5, legs: 0x735c3b, eyes: 0xd8ff5a },
  mourner: { gear: "longHair", skin: 0xa9b2a6, top: 0x33333c, sleeve: 1, legs: 0x2b2b33, trim: ["lapels", 0xcfd2c6] },
  sexton: { gear: "jacket", skin: 0xa2a68f, top: 0x6b5237, sleeve: .92, legs: 0x413a31 },
  sleeper: { gear: "smock", skin: 0xa6b0a4, top: 0xb9bcae, sleeve: .9, legs: 0x4b4a44 },
  /** Station 07 containment crew in sealed suits, the toughest of the ordinary infected there. */
  hazmat: { gear: "hood", skin: 0x8c917f, top: 0x7d6f33, sleeve: 1, legs: 0x6a5e2e, trim: ["bands", 0x8f978f] },
} satisfies Record<string, Outfit>;
export type OutfitId = keyof typeof OUTFITS;

const ids = Object.keys(OUTFITS) as OutfitId[];
// Width, height, depth and lateral stoop in the walker's local frame.
const proportions:Partial<Record<OutfitId,number[]>> = {
  infantry:[1.08,1.04,1.06,-.035], docker:[1.12,.93,1.16,.045], orderly:[.88,1.09,.92,.07],
  lodger:[1.04,.98,1.08,-.09], drifter:[.82,.94,.87,.045], runner:[1,.92,1.02,-.04],
  ghoul:[.86,1.08,.94,.065], bloater:[1.08,.93,1.31,-.02], husk:[.84,1.05,.86,-.07],
  mourner:[.85,1.09,.94,.025], hazmat:[1.1,1.01,1.12,.02], sexton:[1.12,.95,1.1,-.068], sleeper:[.93,.97,.95,.05],
};
export const walkerShapes=ids.map(id=>proportions[id] ?? [1,1,1,0]);
export const walkerGear = Object.values<Outfit>(OUTFITS).map(o => GEAR[o.gear ?? "none"]);
const STREET: OutfitId[] = ["infantry", "orderly", "drifter", "docker", "orderly", "lodger", "infantry", "drifter"];
const BURIED: OutfitId[] = ["mourner", "sexton", "sleeper", "mourner"];
const KINDS: Record<string, OutfitId> = {
  runner: "runner", ghoul: "ghoul", bloater: "bloater", husk: "husk", brute: "riot", tank: "riot", plated: "riot", spitter: "prickly",
};

/** What an enemy wears. The same one always wears the same thing, alive or falling. */
export function outfitOf(kind: string, map: string, id: number): number {
  const crowd = map === "fog" ? BURIED : STREET;
  if (map === "yard" && kind === "bonewalker") return ids.indexOf("hazmat");
  return ids.indexOf(KINDS[kind] ?? crowd[Math.abs(id * 7 + (id >> 3)) % crowd.length]);
}

const ROWS = 5;
const wardrobe = () => uniformArray(Object.values(OUTFITS as Record<string, Outfit>).flatMap((o) => {
  const row = (hex: number, w: number, power = 1) => new THREE.Vector4(...new THREE.Color(hex).multiplyScalar(power).toArray(), w);
  const [style, trim] = o.trim ?? ["none", 0];
  return [
    row(o.skin, o.top === undefined ? -1 : o.sleeve ?? 0), row(o.top ?? 0, o.hem ?? 0), row(o.legs, GEAR[o.gear ?? "none"]),
    row(trim, ["none", "bands", "lapels"].indexOf(style)), row(o.eyes ?? 0xff590d, o.sores ?? 0, 6.4),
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
  const covered = trousers.max(cloth.mul(torn.oneMinus()));
  color = mix(color, legs.rgb, trousers).mul(mix(1,fold,covered.mul(.47).add(.13)));
  const speck = blot(spot.mul(126));
  const mottling = rough.mul(.69).add(speck.mul(.31));
  const bruise = smoothstep(.49,.27,mottling).mul(covered.oneMinus());
  color = mix(color,vec3(.076,.047,.044),bruise.mul(.8));
  color = mix(color, vec3(.022, .019, .017), boots.max(belt).mul(.92));
  const front = body.mul(ahead).mul(cloth);
  const opening = up.sub(1.19).mul(.42).sub(side);
  color = mix(color,skin.rgb.mul(.54),front.mul(smoothstep(-.005,.005,opening)));
  const collar = step(1.19,up).mul(step(abs(opening.add(.019)),.015));
  const seam = step(side,.009).mul(step(up,1.19));
  color = color.mul(front.mul(collar.max(seam)).mul(-.49).add(1));
  const creases = up.mul(54).add(p.x.mul(12)).add(patch.mul(3)).sin();
  color = color.mul(creases.mul(.13).add(rough.sub(.5).mul(.42)).mul(cloth.max(trousers)).add(1));
  const hair = step(1.765, up.add(fray.mul(.03))).add(step(1.645, up).mul(step(p.z, -.03))).clamp();
  color = mix(color, vec3(.03, .024, .02), hair.mul(.86));
  // It fed recently: a bib of blood down the front, red to the wrists, and mud up the shins.
  const bib = smoothstep(.08, .3, length(vec2(p.x.mul(1.7), up.sub(1.45).mul(.85))).oneMinus().sub(.72).add(fray.mul(.17))).mul(ahead).mul(body);
  const hands = arm.mul(smoothstep(.95, .82, up.add(fray.mul(.06))));
  const streaks = blot(spot.mul(vec2(86,7)));
  const spill = up.sub(1.43).add(streaks.sub(.5).mul(.37)).sub(side.mul(1.22));
  const drip = smoothstep(-.31,-.23,spill).mul(smoothstep(1.54,1.43,up)).mul(front);
  const stain = bib.max(hands.mul(.84)).max(torn.mul(cloth).mul(.74)).max(drip);
  const blood = mix(vec3(.029,.006,.007),vec3(.235,.012,.007),smoothstep(.24,.81,mottling));
  color = mix(color,blood,stain);
  color = color.mul(mottling.sub(.5).mul(.82).add(1));
  color = mix(color, vec3(.05, .036, .024), smoothstep(.5, .06, up).mul(body).mul(.42));

  const face = smoothstep(.032,.077,p.z);
  const socket = length(vec2(side.sub(.046), up.sub(1.685).sub(side.mul(.08)).mul(1.6)));
  const temple = length(vec2(side.sub(.095),up.sub(1.633).mul(1.6)));
  color = mix(color, vec3(.057,.029,.026), smoothstep(.059,.01,temple).mul(face).mul(.76));
  const mouth = length(vec2(p.x,up.sub(1.589).add(side.mul(.17)).add(fray.mul(.008)).mul(1.72)));
  const bite = length(vec2(p.x.add(.054),up.sub(1.604).mul(.83))).add(fray.mul(.021));
  color = mix(color,blood,smoothstep(.058,.027,bite).mul(face));
  color = mix(color,blood,smoothstep(.082,.045,mouth).mul(face));
  color = mix(color,vec3(.011,.005,.006),smoothstep(.059,.049,mouth).mul(face));
  const gum = up.sub(1.61).add(side.mul(.16)).add(speck.sub(.5).mul(.008));
  const teeth = smoothstep(.009,.004,abs(gum).min(abs(gum.add(.042).sub(side.mul(.23)))))
    .mul(smoothstep(.047,.036,side)).mul(step(.22,p.x.mul(84).fract()));
  color = mix(color,vec3(.51,.39,.25),teeth.mul(face));
  const trail = abs(side.sub(.045).add(fray.mul(.01)).sub(up.sub(1.67).mul(.19)));
  const weep = smoothstep(.015,.003,trail).mul(smoothstep(1.61,1.674,up)).mul(step(up,1.68));
  color = mix(color,blood,weep.mul(face));
  color = mix(color, vec3(.014,.007,.008), smoothstep(.054,.025,socket).mul(ahead));
  // Keep a hot point in each socket even when the eyelid spans less than a pixel.
  const distance = smoothstep(3,14,positionView.z.negate());
  const pupil = socket.div(distance.mul(.72).add(1));
  const gaze = smoothstep(.017,.006,pupil).add(smoothstep(.04,.009,socket).mul(.17)).mul(step(.04,p.z));
  const decay = smoothstep(.42,.24,rough).mul(cloth.oneMinus()).mul(step(.78,up));
  color = mix(color, vec3(.113,.026,.026), decay.mul(.63));
  // Cracks run along the edges of the coarse noise.
  const sores = smoothstep(.075, .015, abs(patch.sub(.52))).mul(thread.mul(.8).add(.4)).mul(eyes.w).mul(step(up, 1.55)).mul(boots.oneMinus());
  // Clammy skin, soaked cloth, worn leather, and blood that is still wet.
  let roughness: Node<"float"> = mix(float(.56), float(.86), covered).add(rough.sub(.5).mul(.16));
  roughness = mix(roughness, float(.42), boots.max(belt));
  roughness = mix(roughness, float(.2), stain.max(smoothstep(.082,.045,mouth).mul(face)).max(weep.mul(face)));
  roughness = mix(roughness, float(.3), smoothstep(.054,.025,socket).mul(ahead));
  // Read while the body is still being placed, so it cannot come from the varyings above.
  return { color, roughness, glow: eyes.rgb.mul(gaze.add(sores.mul(.3))), gear: at(2).w };
}
