import { ITEM_BY_ID } from "./data/items";

const ink = "#0b1212", paper = "#fff1c8", steel = "#8b9f91", shade = "#394a48", red = "#ff5021", brass = "#dba251";

const shape = (fill: string, d: string, weight = 3) =>
  `<path fill="${fill}" stroke-width="${weight}" d="${d}"/>`;
const paint = (fill: string, d: string) => shape(fill, d, 0);
const line = (stroke: string, d: string, weight = 2) =>
  `<path fill="none" stroke="${stroke}" stroke-width="${weight}" d="${d}"/>`;
const disc = (x: number, y: number, r: number, fill: string, weight = 3) =>
  `<circle cx="${x}" cy="${y}" r="${r}" fill="${fill}" stroke-width="${weight}"/>`;
const group = (transform: string, art: string) => `<g transform="${transform}">${art}</g>`;
const tilt = (art: string, angle = -15) => group(`rotate(${angle} 50 50)`, art);

const limb = shape(steel, "M51 46 41 35 33 32 26 19 9 10 10 18 21 25 27 41 40 48 48 56Z")
  + paint(paper, "M12 12 27 20 34 32 28 29 24 22Z M27 33 43 41 34 40Z")
  + shape(shade, "M23 27 33 29 36 37 26 33Z", 2)
  + disc(13,15,10,paper) + disc(13,15,6,shade,1) + disc(13,15,2.7,red,0);
const bow = line(paper,"M13 15 18 82 85 87",1.8) + line(steel,"M13 15 85 87",1)
  + limb + group("translate(100 100) scale(-1 -1)",limb)
  + shape(brass,"M34 47 43 36 63 56 53 66Z") + line(ink,"M41 49 48 41 M46 54 53 46 M51 59 58 51")
  + line(ink,"M10 90 83 17",7) + line(paper,"M10 90 83 17",3)
  + shape(red,"M94 6 84 33 79 21 67 16Z",2) + paint(paper,"M91 9 79 20 72 16Z")
  + shape(red,"M8 92 11 76 25 62 22 78 38 75 24 89Z",2) + line(ink,"M9 91 23 77");

const shell = tilt(
  shape(steel,"M36 69 36 31Q39 14 50 1Q61 11 65 31V69L60 79H40Z")
  + paint(shade,"M51 6Q61 24 55 73L45 78H61L64 32Z")
  + shape(red,"M36 31Q40 13 50 1Q60 11 65 31Z")
  + paint(paper,"M41 28 49 8 46 27Z M39 34H45L42 64 39 61Z")
  + line(ink,"M36 37H64 M37 64H64 M51 61 62 53 M55 62 63 56")
  + shape(brass,"M35 67H65V75H35Z M40 76H60V91H40Z")
  + shape(steel,"M39 72 27 84V97L42 90 48 76Z M61 72 73 84V97L58 90 52 76Z")
  + line(paper,"M29 91V85L37 78 M38 69H52")
  + paint(red,"M46 78H54V95H46Z") + disc(50,49,8,ink,0)
  + paint(paper,"M50 42 52 47 57 47 53 51 54 56 50 53 46 56 47 51 43 47 48 47Z"),35);

const boot = tilt(
  shape(shade,"M20 14H56L55 35 64 54 85 61Q94 64 93 76L74 82 50 79 16 77 17 58 23 46Z")
  + paint(steel,"M21 19 39 20 43 51 61 64 48 68 19 60 25 45Z M65 57 83 62 91 68 70 66Z")
  + shape(brass,"M20 13 57 12 57 23 20 24Z")
  + shape(steel,"M17 56 34 54 43 70 78 72 90 69 93 77 78 84 51 81 39 77 37 83 14 81Z")
  + paint(paper,"M22 15H54L28 18 24 21Z M22 27H30L26 43Z M17 58 33 56 22 61 20 68 17 68Z M44 71 72 73 92 70 80 77 58 76Z")
  + shape(ink,"M14 74 35 75 39 81 14 83Z M47 78 78 81 94 74 92 82 77 88 49 85Z",1)
  + line(red,"M41 26 55 30 M42 33 56 37 M44 40 59 44 M47 47 63 50 M53 54 67 55",3)
  + line(ink,"M27 29 34 42 28 51 M18 46 34 47 41 58 M79 62 71 71 M21 68 32 61 M26 69 34 64")
  + line(steel,"M21 78V82 M29 78V82 M56 82V86 M65 83V87 M74 84V88 M83 81 85 85"),22);
const streaks = paint(red,"M2 32 39 26 38 31Z M0 44 31 37 30 43Z M6 56 32 48 31 53Z");
const staff = shape(steel,"M7 86 55 38 65 48 17 96 7 95Z")
  + paint(paper,"M9 86 53 42 45 54 10 89Z")
  + shape(shade,"M15 76 34 57 46 69 27 88Z")
  + line(brass,"M19 73 29 84 M23 69 33 80 M27 65 37 76 M31 61 41 72")
  + shape(red,"M38 52 52 38 65 51 51 65Z") + line(paper,"M41 52 51 42");
const fire = paint(red,"M44 43Q35 31 53 11L51 28 72 4 68 17 94 1 84 25 96 19Q90 50 64 56L71 47 55 53Z")
  + paint(brass,"M48 43 60 22 59 33 83 13 75 35 86 29 62 51Z")
  + paint(paper,"M48 45 60 34 58 41 75 28 66 44 57 52Z M84 5 88 0 86 6Z");
const round = tilt(shape(brass,"M37 88V39L42 34V26Q43 11 50 5Q58 13 58 26V34L63 39V88Z")
  + paint("#93542e","M52 11 56 23 56 35 61 40 61 86H52Z")
  + paint(paper,"M44 27 49 10 47 28Z M40 41H46L43 83H40Z")
  + shape(red,"M41 28H59V35H41Z",2) + line(ink,"M38 43H62 M38 81H62 M51 76 61 69 M54 78 61 73")
  + shape(brass,"M34 86H66V93H34Z") + line(paper,"M37 89H49"),43);

const plate = tilt(shape(steel,"M16 20 50 8 84 20 80 60Q71 80 50 92Q27 80 20 60Z")
  + shape(shade,"M24 25 50 16 76 25 72 58Q66 73 50 83Q33 74 28 58Z")
  + paint(paper,"M18 21 50 10 81 21 49 15 23 26 21 49Z M23 59 36 77 27 69Z")
  + paint(ink,"M50 18 75 26 71 58 50 81Z") + line(steel,"M59 66 69 57 M57 73 67 64"));
const cross = shape(red,"M43 29H57V42H70V56H57V69H43V56H30V42H43Z",2);
const target = disc(50,50,37,steel) + disc(50,50,32,paper) + disc(50,50,25,shade)
  + disc(50,50,18,paper) + disc(50,50,10,red) + line(ink,"M50 4V38 M50 62V96 M4 50H38 M62 50H96",4);
const dial = tilt(shape(steel,"M43 14V4H57V14Z M70 23 78 14 85 22 76 31Z")
  + disc(50,54,38,steel) + disc(50,54,32,paper) + disc(50,54,27,shade,1)
  + paint(red,"M53 28A26 26 0 0 1 76 53H55Z")
  + Array.from({length:12},(_,i)=>group(`rotate(${30*i} 50 54)`,line(paper,"M50 28V34",3))).join("")
  + shape(paper,"M43 55 72 38 54 60Z",2) + disc(50,54,5,red,2));
const knife = shape(steel,"M36 53 81 8 95 5 88 27 50 67Z") + paint(paper,"M46 60 89 18 94 6 87 27 50 65Z")
  + line(ink,"M47 48 80 15 M45 45 50 50 M50 40 55 45 M55 35 60 40")
  + shape(brass,"M27 48 34 41 62 69 55 76Z")
  + shape(shade,"M6 80 31 55 47 71 22 96 7 92Z") + line(steel,"M11 79 23 91 M16 74 28 86 M21 69 33 81 M26 64 38 76")
  + disc(16,85,3,red,1);

const rotor = disc(0,0,18,steel) + disc(0,0,13,ink,1)
  + line(paper,"M-9 -6 9 6 M6 -9 -6 9",4) + disc(0,0,4,brass,1);
const orbit = tilt(shape(shade,"M12 41H89V55H12Z")
  + group("translate(20 46)",rotor) + group("translate(80 46)",rotor)
  + shape(brass,"M33 35 44 26H58L68 35V60L58 70H43L33 60Z")
  + shape(shade,"M33 47 50 53 68 47V60L58 70H43L33 60Z") + disc(50,60,8,red)
  + disc(48,58,3,paper,0) + line(paper,"M39 36H61",4),-12);
const burst = shape(red,"M1 57 30 46 10 14 42 32 55 2 61 32 98 18 70 50 97 72 63 65 54 97 41 68 11 84 26 61Z",2)
  + paint(paper,"M19 54 43 49 34 36 50 44 59 29 57 48 76 43 60 56 70 62 53 60 52 77 44 58Z");
const star = paint(paper,"M50 23 57 41 77 42 61 55 67 75 50 63 33 75 39 55 23 42 43 41Z");
const medal = (metal:string) => tilt(disc(50,53,39,shade) + disc(50,48,38,metal) + disc(50,48,30,shade)
  + line(paper,"M17 49Q17 20 50 15 M65 78 73 73",3) + star);
const kit = tilt(shape(steel,"M31 32V15H69V32H61V23H39V32Z M8 35 14 29H86L92 35V77L86 83H14L8 77Z")
  + shape(shade,"M13 36H87V77H13Z") + line(paper,"M14 32H68 M18 40V69 M81 40V69")
  + group("translate(0 7)",cross));
const bag = tilt(shape(paper,"M25 14H42L48 7H56L61 14H76V75L66 82H35L25 75Z")
  + shape(red,"M30 33H71V73H30Z",2) + shape(paper,"M36 28H65V60H36Z",2)
  + group("translate(25 20) scale(.5)",cross) + line(steel,"M48 82V92H80Q92 92 90 76",4));
const lightning = staff + shape(paper,"M62 7 34 48 56 45 44 75 92 25 67 29 85 7Z")
  + paint(red,"M65 11 41 44 62 40 52 63 82 30 60 35 76 11Z");
const rifle = tilt(
  shape(steel,"M2 41H25L32 35H70V39H99V47H70V52H41L36 68H26L29 52 5 61 2 59Z")
  + paint(paper,"M5 43H26L33 37H66V40H34L29 45H5Z M71 41H96V43H71Z")
  + shape(shade,"M47 48H58L66 66 54 70Z M64 34H79V51H64Z",2)
  + line(ink,"M70 37V48 M75 37V48 M8 45V56 M37 42H55",3)
  + line(red,"M29 46H43 M54 64 62 61",3),-36);
const scope = tilt(shape(steel,"M32 22H40V25H58V21H69V33H32Z",2) + line(red,"M65 23V31",3),-36);
const pistol = tilt(shape(steel,"M10 31H92V46H53V61H37L35 81H11L20 48 10 43Z")
  + shape(shade,"M21 47H39L32 78H14Z M40 29H59V50H40Z")
  + line(paper,"M13 34H38 M61 34H89 M43 34H55 M43 40H55")
  + line(brass,"M22 51 35 56 M20 58 33 63 M18 65 31 70")
  + disc(45,54,4,ink,1) + line(red,"M86 33V43",4),-27);
const art: Record<string,string> = {
  revolver:pistol, carbine:rifle, sniper:rifle + scope,
  shotgun:rifle + tilt(shape(brass,"M49 42H88V53H49Z",2) + line(ink,"M55 44V51 M61 44V51 M67 44V51 M73 44V51 M79 44V51"),-36),
  bow, damage:shell, agility:streaks + boot, fireball:rifle + tilt(shape(red,"M49 32H89V54H49Z",2) + line(paper,"M62 33V53 M73 33V53",4),-36), bone:streaks + round, orbit,
  lightning, sword:knife, trail:fire + boot, precision:target, cooldown:dial, size:burst,
  speed:streaks + tilt(round,25), knockback:burst + round, shield:plate + tilt(cross),
  health:bag, regen:kit, evasion:streaks + tilt(boot,-40), golden:medal(brass), silver:medal(steel),
  armor:plate + tilt(star), aegis:plate + tilt(line(paper,"M30 31H70 M31 37H69",4)),
  duration:fire + dial, quantity:group("translate(-16 13) scale(.8)", round) + group("translate(3 21) scale(.8)",round) + group("translate(21 30) scale(.8)",round),
  corrupt:burst + knife, katana:group("translate(8 8) scale(.84)",tilt(knife,-25)), hero:knife + line(brass,"M55 73Q47 100 19 94",4),
  rocket:fire + shell, dagger:streaks + knife, blood:fire + tilt(knife,15), bloody:fire + round,
  rang:disc(50,50,40,steel) + disc(50,50,32,shade) + disc(50,50,21,red) + disc(50,50,12,ink),
  axe:staff + shape(steel,"M28 31 48 10 70 31 92 34 90 56 72 74 66 54Z") + paint(paper,"M71 69 88 39 88 55Z"),
};

const mitt = (fill: string) => tilt(
  shape(fill,"M26 40H74V68Q74 86 50 90Q26 86 26 68Z")
  + shape(fill,"M28 24H42V44H28Z M44 18H58V44H44Z M60 26H74V44H60Z")
  + paint(paper,"M34 50H50V66H34Z"));
const vial = (fill: string) => tilt(
  shape(steel,"M42 8H58V22H42Z") + shape(fill,"M36 22H64V86H36Z")
  + paint(paper,"M40 28H48V78H40Z") + line(ink,"M36 40H64 M36 70H64"));
const cardFace = (fill: string) => tilt(
  shape(fill,"M22 16H78V84H22Z") + shape(paper,"M30 26H70V74H30Z",2)
  + disc(50,50,12,fill,2) + line(ink,"M38 50H62 M50 38V62"));
const hoop = (metal: string, inner = 14) =>
  disc(50,52,30,metal) + disc(50,52,inner,shade) + line(paper,"M28 40Q34 28 50 26",2);
const relic = tilt(
  shape(brass,"M18 34H82V80H18Z") + shape(shade,"M24 40H76V74H24Z")
  + line(paper,"M24 54H76") + shape(steel,"M42 28H58V38H42Z"));

Object.assign(art, {
  aura: hoop(red,22) + group("translate(-4 14) scale(.9)",fire) + line(brass,"M13 68 Q48 99 86 66",5),
  hole: disc(50,50,37,shade) + disc(50,50,29,"#9984dc") + disc(50,50,19,ink)
    + tilt(line(paper,"M10 44 Q-12 77 51 60 T86 34",5),-19),
  execute: tilt(shape(steel,"M18 10H82V48L18 76Z") + paint(paper,"M19 62L81 35V47L19 74Z")
    + disc(30,22,4,ink) + disc(70,22,4,ink) + shape(red,"M64 64Q42 95 64 95Q85 95 64 64Z")),
  dice: tilt(shape(shade,"M12 24 72 12 91 28V80L28 92 12 81Z")
    + shape(paper,"M12 24 74 12V70L12 81Z") + line(ink,"M74 12 91 28 M74 70 91 80")
    + [[25,34],[61,27],[43,46],[25,65],[61,58]].map(([x,y])=>disc(x,y,5,red,2)).join("")),
  cone: group("translate(0 26) scale(.74)",rifle) + group("translate(10 -2) scale(.94)",fire),
  frost: disc(50,50,36,shade) + Array.from({length:6},(_,i)=>group(`rotate(${i*60} 50 50)`,
    line("#b6f6ff","M50 50V7 M36 16L50 30 64 16",5))).join("") + disc(50,50,10,paper),
  mine: tilt(line(steel,"M32 58 16 91 M70 58 86 91 M50 32V9",7)
    + shape(steel,"M7 25Q50 14 93 25V68Q50 58 7 68Z")
    + shape(shade,"M14 32Q50 22 86 32V58Q50 50 14 58Z") + star + disc(79,35,4,red)),
  flask: vial("#9bbb46") + disc(45,51,5,paper,1) + disc(56,63,3,paper,1),
  scythe: staff + group("translate(61 37)",Array.from({length:12},(_,i)=>group(`rotate(${i*30})`,shape(steel,"M-9 -23L6 -34 9 -21Z",2))).join("")
    + disc(0,0,25,steel)+disc(0,0,16,shade)+disc(0,0,7,brass)),
  beam: line("#70f4dc","M37 67L45 13 M37 67L70 20 M37 67L90 41",5)
    + [ [45,13],[70,20],[90,41] ].map(([x,y])=>disc(x,y,7,paper)).join("")
    + tilt(shape(steel,"M21 37H58V72H21Z")+shape(shade,"M11 45H31V66H11Z")+line("#70f4dc","M41 39V71 M51 39V71",5),-48),
  tornado: tilt(shape(steel,"M39 10H71L84 44H74L63 24H39Z")+shape(shade,"M28 34H68L76 49V78L65 90H30L20 78V49Z")
    + line("#9ee5df","M11 50Q47 67 86 47 M19 62Q47 78 79 60 M29 75Q45 87 68 74",5)),
  anvil: tilt(shape(steel,"M18 38H82L74 52H62V62H38V52H26Z") + shape(shade,"M38 62H62V72H38Z")
    + shape(brass,"M28 72H72V84H28Z") + paint(paper,"M22 40H48L44 48H24Z")),
  bigbonk: mitt(steel) + paint(red,"M34 52H48V60H34Z M52 52H66V60H52Z"),
  cleaver: tilt(shape(steel,"M22 28H70L78 48 62 78H28L22 58Z") + paint(paper,"M30 34H62L66 46 50 70H32Z")
    + shape(brass,"M18 62H36V90H18Z") + line(ink,"M24 68H32 M24 76H32")),
  chonk: tilt(shape(shade,"M22 24H78V78Q50 92 22 78Z") + shape(steel,"M28 30H72V72Q50 84 28 72Z")
    + line(red,"M34 40H66 M34 52H66 M34 64H66",3)),
  dragonfire: fire + shape(brass,"M38 62H62V90H38Z") + line(ink,"M42 70H58"),
  energy: vial(brass) + paint(paper,"M46 44 54 44 50 58 58 56 44 74 48 60 40 62Z"),
  fork: tilt(shape(steel,"M44 8H56V92H44Z") + line(steel,"M28 8V48 M50 8V52 M72 8V48",5)
    + line(paper,"M32 12V44 M50 12V46 M68 12V44",2), 20),
  ring: hoop(brass, 16) + disc(50,52,6,red,1),
  holy: tilt(shape(paper,"M20 14H80V86H20Z") + shape("#71654e","M26 20H74V80H26Z")
    + cross + line(brass,"M32 72H68",3)),
  icecube: tilt(shape(steel,"M22 28H78V78H22Z") + shape(paper,"M30 20H70V70H30Z")
    + line(shade,"M38 32H62 M38 46H62 M38 60H54") + paint("#d7f4ff","M34 24H48V40H34Z")),
  daggeritem: tilt(knife, 12),
  orb: disc(50,50,32,steel) + disc(50,50,24,shade) + paint(paper,"M44 28 58 46 48 46 56 72 36 50 48 50Z"),
  lamp: tilt(shape(brass,"M34 18H66V28H34Z") + shape(steel,"M30 28H70V62H30Z")
    + disc(50,46,12,paper) + shape(shade,"M38 62H62V78H38Z") + line(red,"M42 46H58",3)),
  steelpot: tilt(shape(steel,"M22 36H78V78Q50 92 22 78Z") + shape(shade,"M28 42H72V74Q50 84 28 74Z")
    + shape(brass,"M18 30H82V40H18Z") + line(paper,"M34 50H50")),
  gloves: mitt(brass),
  snek: line(steel,"M18 72Q28 28 50 40Q72 52 82 22",8) + disc(80,22,8,brass) + disc(84,20,2,red,0),
  souls: disc(34,40,14,steel) + disc(66,46,16,paper) + disc(50,68,12,shade)
    + disc(32,38,3,red,0) + disc(64,44,3,red,0),
  speedboi: vial(red) + shape(steel,"M46 86H54V96H46Z") + line(paper,"M42 36H58"),
  meatball: disc(50,54,28,red) + disc(44,48,8,brass,2) + fire,
  magnet: shape(steel,"M22 28H40V70Q50 86 60 70V28H78V74Q50 100 22 74Z")
    + shape(red,"M22 28H40V44H22Z") + shape(brass,"M60 28H78V44H60Z"),
  hat: tilt(shape(shade,"M18 58H82V70H18Z") + shape(steel,"M28 28H72V60H28Z")
    + shape(brass,"M24 54H76V64H24Z") + paint(paper,"M34 34H48V48H34Z")),
  zawarudo: dial + disc(50,54,8,red,2),
  beefy: hoop(steel, 12) + line(brass,"M50 22V32 M70 36 76 28",3),
  bob: disc(50,38,18,paper) + shape(paper,"M28 52H72V84Q50 96 28 84Z")
    + disc(43,38,3,ink,0) + disc(57,38,3,ink,0),
  boblight: tilt(shape(brass,"M36 14H64V24H36Z") + shape(steel,"M32 24H68V70H32Z")
    + disc(50,48,14,paper) + shape(shade,"M40 70H60V86H40Z")),
  ccgreen: cardFace("#3d8a52"),
  cursedgloves: mitt(shade) + line(red,"M30 56 70 72 M70 56 30 72",3),
  demonsoul: disc(50,50,30,shade) + disc(42,46,4,red,0) + disc(58,46,4,red,0)
    + line(paper,"M38 66Q50 78 62 66",3),
  eagle: tilt(shape(brass,"M24 58 40 28 52 46 66 22 78 50 62 78H36Z")
    + line(ink,"M40 50 48 62 M56 46 62 60")),
  goggles: tilt(shape(steel,"M12 40H88V62H12Z") + disc(34,51,14,paper) + disc(66,51,14,paper)
    + disc(34,51,6,shade,1) + disc(66,51,6,shade,1) + line(brass,"M48 50H52",4)),
  gasmask: tilt(shape(steel,"M22 28H78V70Q50 90 22 70Z") + disc(36,46,10,paper) + disc(64,46,10,paper)
    + shape(shade,"M40 62H60V78H40Z") + line(brass,"M22 36H12 M78 36H88",4)),
  tonic: vial("#7ad0a8") + disc(50,18,6,brass,2),
  kevin: line(brass,"M28 20 46 48 38 48 62 82",5) + disc(70,28,10,red) + line(paper,"M24 78 40 62",3),
  mirror: tilt(shape(steel,"M28 12H72V88H28Z") + shape(paper,"M34 20H66V80H34Z")
    + line(shade,"M40 28 60 72") + paint("#d7f4ff","M38 24H50V40H38Z")),
  quin: tilt(shape(steel,"M22 30H78V68Q50 88 22 68Z") + line(red,"M30 42 38 58 M50 38 50 60 M70 42 62 58",3)
    + disc(38,48,3,ink,0) + disc(62,48,3,ink,0)),
  scarf: tilt(shape(red,"M18 28H70V48H86V70H70V58H18Z") + paint(paper,"M24 34H62V42H24Z")
    + line(brass,"M78 54V66",3)),
  shard: tilt(shape(paper,"M50 8 78 42 62 92H38L22 42Z") + paint(steel,"M50 18 68 42 58 80H50Z")
    + line(brass,"M50 8V92",2)),
  slurp: mitt(red) + disc(50,62,8,paper,2),
  cannon: tilt(shape(steel,"M14 40H70V60H14Z") + shape(shade,"M70 36H90V64H70Z")
    + disc(28,50,8,brass) + fire, -20),
  spiky: plate + line(steel,"M32 28 28 12 M50 18V4 M68 28 74 12 M78 50H94 M68 72 76 86 M32 72 24 86 M22 50H8",3),
  barrel: tilt(shape(steel,"M28 16H72V84H28Z") + paint(shade,"M34 22H66V78H34Z")
    + line(brass,"M28 34H72 M28 50H72 M28 66H72",3) + disc(50,50,8,red,2)),
  skates: boot + disc(28,84,6,brass) + disc(50,86,6,brass) + disc(72,84,6,brass),
  backpack: tilt(shape(shade,"M24 28H76V86H24Z") + shape(steel,"M30 18H70V32H30Z")
    + shape(brass,"M42 48H58V64H42Z") + line(paper,"M30 40H70")),
  beacon: tilt(shape(steel,"M44 70H56V92H44Z") + disc(50,42,22,brass) + disc(50,42,10,paper)
    + paint(red,"M50 8 58 28H42Z")),
  beer: tilt(shape(brass,"M28 28H62V86H28Z") + shape(paper,"M62 40H78V70H62Z",2)
    + paint("#fff6d8","M32 22H58V34H32Z") + line(ink,"M34 48H56")),
  knuckles: tilt(shape(brass,"M16 40H84V62H16Z") + disc(28,51,8,steel) + disc(44,51,8,steel)
    + disc(60,51,8,steel) + disc(76,51,8,steel)),
  campfire: fire + shape(shade,"M22 78H78V88H22Z") + line(brass,"M30 78 50 68 70 78",3),
  cloak: tilt(shape(shade,"M20 22H80L72 90H28Z") + shape(steel,"M32 28H68L62 78H38Z")
    + paint(paper,"M40 34H52V50H40Z")),
  ccred: cardFace(red),
  demonblade: tilt(knife, 8) + line(red,"M40 40 70 18",3),
  bloodhp: vial(red),
  echo: tilt(shape(steel,"M30 20H70V80H30Z") + disc(50,50,16,paper) + disc(50,50,7,red,2)
    + line(brass,"M36 28H64")),
  plug: tilt(shape(steel,"M28 36H72V78H28Z") + shape(brass,"M38 18H48V38H38Z M52 18H62V38H52Z")
    + line(red,"M36 56H64",4)),
  feathers: tilt(shape(paper,"M50 10Q78 40 62 88H38Q22 40 50 10Z")
    + line(brass,"M50 18V82") + line(steel,"M50 40 34 52 M50 40 66 52 M50 58 36 70 M50 58 64 70")),
  gshield: plate + tilt(star, 0) + line(brass,"M34 28H66",3),
  sneakers: boot + line(brass,"M28 30H54 M30 40H56",3),
  idle: vial(brass) + line(paper,"M40 50H60 M40 62H60"),
  leechcrystal: tilt(shape("#7ad0a8","M50 8 80 40 66 90H34L20 40Z") + paint(paper,"M50 20 66 42 58 78H50Z")),
  moldygloves: mitt("#6d8a4a") + disc(40,58,4,shade,1) + disc(58,64,3,shade,1),
  shroud: tilt(shape(paper,"M18 24H82V86Q50 70 18 86Z") + disc(38,48,4,ink,0) + disc(62,48,4,ink,0)
    + line(shade,"M40 66Q50 74 60 66",3)),
  pumpkin: disc(50,56,30,brass) + disc(38,52,4,ink,0) + disc(62,52,4,ink,0)
    + paint(red,"M42 68Q50 78 58 68Z") + shape(shade,"M46 22H54V36H46Z"),
  mitts: mitt(steel) + paint(paper,"M42 28 56 46 46 46 54 70 36 50 48 50Z"),
  transfusion: vial(red) + shape(steel,"M46 8H54V20H46Z") + line(paper,"M44 48H56"),
  battery: tilt(shape(steel,"M32 18H68V86H32Z") + shape(brass,"M42 8H58V20H42Z")
    + paint(paper,"M38 28H62V48H38Z") + line(ink,"M44 60H56 M50 54V66",3)),
  borgar: tilt(shape(brass,"M18 40H82V52H18Z") + shape(red,"M22 52H78V64H22Z")
    + shape("#c48a3a","M18 64H82V78H18Z") + paint(paper,"M24 44H40V48H24Z")),
  buster: medal(steel) + line(red,"M34 40 66 64 M66 40 34 64",4),
  cactus: tilt(shape("#4f8a46","M42 18H58V86H42Z") + shape("#4f8a46","M22 40H42V54H22Z M58 32H80V46H58Z")
    + line(paper,"M46 28V78",2)),
  clover: group("translate(50 52)",
    disc(-12,-8,12,"#3d8a52") + disc(12,-8,12,"#3d8a52") + disc(-12,12,12,"#3d8a52") + disc(12,12,12,"#3d8a52")
    + line(shade,"M0 16V36",3)),
  doll: disc(50,28,14,paper) + shape(shade,"M32 42H68V86H32Z") + line(red,"M40 28 36 18 M60 28 64 18",3)
    + disc(45,28,2,ink,0) + disc(55,28,2,ink,0),
  juice: vial(red) + paint(paper,"M40 48H60V58H40Z"),
  ghost: disc(50,36,18,paper) + shape(paper,"M28 50H72V78L64 70 56 80 50 70 44 80 36 70 28 78Z")
    + disc(43,36,3,ink,0) + disc(57,36,3,ink,0),
  goldglove: mitt(brass),
  gym: vial(brass) + shape(steel,"M30 40H36V70H30Z M64 40H70V70H64Z"),
  icecrystal: icicle(),
  key: tilt(disc(34,40,16,brass) + disc(34,40,7,shade) + shape(brass,"M46 36H86V48H78V58H68V48H46Z")),
  medkit: kit,
  cheese: tilt(shape(brass,"M18 58 50 22 82 58 70 82H30Z") + disc(40,58,5,shade,1) + disc(58,66,4,shade,1)
    + disc(52,50,3,shade,1)),
  oats: tilt(shape(paper,"M24 28H76V84H24Z") + shape(brass,"M30 18H70V32H30Z")
    + line(shade,"M34 46H66 M34 58H66 M34 70H58")),
  oldmask: tilt(shape(steel,"M22 28H78V64Q50 88 22 64Z") + disc(36,46,8,ink) + disc(64,46,8,ink)
    + line(brass,"M40 66Q50 74 60 66",3)),
  skuleg: tilt(shape(paper,"M38 18H62V78H38Z") + disc(50,22,16,paper) + disc(42,22,3,ink,0)
    + disc(58,22,3,ink,0) + line(ink,"M42 70H58")),
  slip: hoop(steel, 15) + streaks,
  glasses: tilt(shape(steel,"M10 42H90V58H10Z") + disc(32,50,14,paper) + disc(68,50,14,paper)
    + line(brass,"M46 50H54",4)),
  bracelet: hoop(brass, 16) + disc(50,22,6,paper,2) + line(ink,"M50 22V28",2),
  socks: tilt(shape(paper,"M30 14H58V62H78V86H30Z") + shape(steel,"M30 70H78V86H30Z")
    + line(brass,"M36 24H52 M36 36H52")),
  wrench: tilt(shape(steel,"M28 18H48V40H70V58H48V86H28V58H18V40H28Z")
    + disc(38,30,8,shade) + paint(paper,"M32 46H44V78H32Z"), 25),
});

function icicle() {
  return tilt(shape(steel,"M50 8 70 40 62 90H38L30 40Z") + paint(paper,"M50 18 62 40 56 78H50Z")
    + line(shade,"M42 48H58"));
}

function manual(symbol:string, weapon:boolean) {
  return tilt(shape(paper,"M18 11H79L84 17V92H21L15 86V17Z")
    + shape(weapon ? shade : "#71654e","M16 10H79V82H16Z")
    + line(ink,"M25 11V81 M24 87H80 M32 22H72 M32 72H55",3)
    + line(paper,"M19 14V77 M33 17H62 M33 68H54")
    + paint(red,"M60 66H72V97L66 91 60 97Z")
    + group("translate(31 26) scale(1.7)",`<g color="${paper}">${symbol}</g>`));
}

export function drawItem(id:string, weapon:boolean, symbol:string) {
  return `<svg xmlns="http://www.w3.org/2000/svg" aria-hidden="true" viewBox="0 0 100 100" stroke="${ink}" stroke-linejoin="round">
    ${paint(red,"M16 20h3v3h-3z M9 65l3-4 1 4z M79 76l5-3-2 5z M90 62h2v2h-2z M29 10h2v2h-2z M76 89h2v2h-2z")}
    ${art[id] ?? (id in ITEM_BY_ID ? relic : manual(symbol,weapon))}
    <g opacity=".55">${paint(ink,"M23 41l12-5-7 5z M39 54l5-3-2 4z M52 37l13-6-10 7z M58 69l9-4-4 4z M32 72h2v2h-2z M47 27h3v2h-3z M55 57h2v2h-2z M61 55h1v2h-1z M46 74h2v1h-2z M32 51h2v2h-2z")}</g>
  </svg>`;
}
