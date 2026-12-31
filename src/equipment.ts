import { cutFabric, ripstop } from "./ripstop";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { builds } from "./physique";
import { uniformColors } from "./data/cosmetics";
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import type { Operator } from "./operator";
import type { GameState } from "./sim/types";

const rubber = 0x202827, steel = 0x59645f, olive = 0x77815b, brass = 0xd69539;
const amber = new THREE.Color(0xff891b).multiplyScalar(3);
const hot = new THREE.Color(0xffda73).multiplyScalar(4);
const signal = new THREE.Color(0x43ffda).multiplyScalar(2);

function build(draw: (box: Part, tube: Part, oval: Part) => void) {
  const parts: THREE.BufferGeometry[] = [];
  function paint(geometry: THREE.BufferGeometry, color: THREE.ColorRepresentation) {
    const tint = new THREE.Color(color);
    const colors = new THREE.BufferAttribute(new Float32Array(geometry.attributes.position.count * 3), 3);
    for (let i = 0; i < colors.count; i++) colors.setXYZ(i, tint.r, tint.g, tint.b);
    if (!geometry.index) geometry.setIndex(Array.from({length:colors.count},(_,i)=>i));
    geometry.setAttribute("color", colors);
    parts.push(geometry);
  }
  draw(
    (color, x, y, z, w, h, d, tilt = 0) =>
      paint((Math.min(w,h,d) >= .035
        ? new RoundedBoxGeometry(w,h,d,2,Math.min(w,h,d)*.24)
        : new THREE.BoxGeometry(w,h,d)).rotateZ(tilt).translate(x,y,z),color),
    (color, x, y, z, top, length, bottom, tilt = 0) =>
      paint(new THREE.CylinderGeometry(top, bottom, length, 20).rotateX(tilt).translate(x, y, z), color),
    (color, x, y, z, w, h, d, tilt = 0) =>
      paint(new THREE.SphereGeometry(1, 20, 14).scale(w,h,d).rotateZ(tilt).translate(x,y,z), color),
  );
  return mergeGeometries(parts);
}

type Part = (color: THREE.ColorRepresentation, x: number, y: number, z: number,
  width: number, height: number, depth: number, tilt?: number) => void;

const fieldPack = build((box,tube,oval)=>{
  const cordura=0x796548, tape=0x4b4230, buckle=0x242420;
  box(0x302d25,0,-.013,-.156,.375,.427,.12);
  box(cordura,0,.005,-.221,.321,.381,.155);
  oval(0x6a5940,0,.139,-.223,.166,.077,.081);
  box(0x594a35,0,-.071,-.288,.278,.219,.087);
  for(let i=0;i<3;i++) {
    const y=-.019-.051*i;
    box(0x837253,0,y,-.336,.276,.028,.012);
    for(let j=-2;j<=2;j++) box(tape,j*.044,y,-.343,.004,.028,.004);
  }
  for(const s of [-1,1]) {
    const x=s*.112;
    box(tape,x,.011,-.339,.033,.358,.02,-s*.035);
    box(buckle,x,.043,-.353,.046,.069,.021);
    box(0x837556,x,.055,-.365,.032,.012,.007);
    box(0x726247,s*.17,-.079,-.219,.081,.224,.128);
    box(tape,s*.17,-.014,-.226,.092,.068,.136);
    box(buckle,s*.172,-.055,-.285,.036,.041,.018);
    box(0x3e382d,s*.146,.016,-.289,.019,.329,.037);
    box(0x9b835f,s*.148,.071,-.316,.012,.057,.016,s*.22);
    box(tape,s*.072,.208,-.219,.024,.062,.032,-s*.27);
  }
  box(tape,0,.234,-.219,.147,.019,.032);
  box(buckle,-.173,.115,-.215,.079,.17,.082);
  tube(buckle,-.173,.22,-.215,.014,.056,.02);
  tube(0x25231f,-.173,.364,-.215,.004,.264,.007);
  box(0x2d2920,0,.118,-.303,.165,.078,.018);
  box(0x67583e,0,.118,-.314,.151,.066,.007);
  box(0xd0c3a3,0,.118,-.32,.058,.013,.007);
  box(0xd0c3a3,0,.118,-.32,.013,.048,.007);
  box(amber,-.179,.163,-.261,.034,.009,.006);
  for(let i=0;i<2;i++) {
    const x=.171+i*.035;
    tube(0x413b30,x,.094,-.215,.021,.159,.021);
    tube(0xb06835,x,.169,-.215,.022,.019,.022);
    tube(0x262925,x,.191,-.215,.016,.027,.016);
  }
});
// Compress the sides under the cinches and let the pouch sag between them.
{
  const p=fieldPack.attributes.position;
  for(let i=0;i<p.count;i++){
    const x=p.getX(i),y=p.getY(i),z=p.getZ(i);
    const load=Math.max(0,1-(x/.18)**2);
    const pinch=Math.exp(-(((Math.abs(x)-.112)/.022)**2));
    p.setXYZ(i,x*(1-.09*Math.sin(7*y)),y-.022*load,z-.016*load+.008*pinch);
  }
  fieldPack.computeVertexNormals();
}

const radio = build((box, tube) => {
  const shell = 0x393e3b, rail = 0x171b1c;
  box(0x34362c,0,-.034,-.25,.464,.546,.218);
  box(rail,0,0,-.294,.405,.49,.172);
  box(shell,0,0,-.351,.377,.446,.14);
  box(steel,0,.224,-.343,.384,.048,.155);
  box(rail,0,.083,-.425,.306,.151,.03);
  box(new THREE.Color(0xff5907).multiplyScalar(5),0,.085,-.444,.234,.076,.012);
  for(let i=-3;i<=3;i++) box(hot,i*.029,.085,-.452,.012,i%2 ? .024 : .051,.006);
  for(let i=0;i<4;i++) box(rail,0,-.024-i*.023,-.427,.267,.013,.012);
  box(rail,0,-.164,-.424,.34,.085,.025);
  for(let i=-2;i<=2;i++) box(brass,i*.061,-.164,-.441,.029,.063,.008,-.53);
  for(const s of [-1,1]) {
    box(0x533d2a,s*.199,-.026,-.355,.058,.504,.06);
    box(rail,s*.19,0,-.4,.036,.5,.067);
    for(const y of [-.208,.206]) box(steel,s*.19,y,-.406,.05,.058,.075);
    tube(rail,s*.084,.264,-.333,.028,.052,.03);
    tube(brass,s*.084,.292,-.333,.024,.009,.024);
  }
  tube(rail,.157,.29,-.341,.021,.127,.039);
  tube(rail,.157,.556,-.341,.009,.53,.014);
  tube(amber,.157,.827,-.341,.016,.026,.016);
});

const webbing = build((box,tube)=>{
  tube(0x302a25,0,.054,0,.203,.096,.199);
  box(0x362f27,0,.082,-.116,.345,.19,.084);
  box(0x5f523a,0,.074,-.162,.289,.125,.065);
  box(0x302b21,0,.093,-.206,.298,.032,.029);
  for(const s of [-1,1]){
    box(0x453526,s*.205,.035,.002,.112,.161,.191,s*.07);
    box(0x695139,s*.205,.073,-.005,.123,.064,.209);
    box(0x292520,s*.207,.015,-.098,.032,.116,.016);
    box(brass,s*.205,.037,-.102,.045,.045,.015);
    box(0x211d1a,s*.105,.028,-.166,.084,.144,.069);
  }
});

const boot = build((box,tube,oval)=>{
  box(0x171818,0,-.078,.052,.164,.044,.298);
  box(0x41352c,0,-.046,.043,.156,.085,.273);
  oval(0x292620,0,-.031,.117,.081,.059,.091);
  oval(0x372d25,0,.005,.023,.079,.089,.098);
  tube(0x24201e,0,.061,0,.078,.109,.081);
  tube(0x41392c,0,.112,0,.081,.027,.083);
  for(const s of [-1,1]) {
    box(0x27241f,s*.072,-.025,.009,.021,.083,.117);
    for(let i=0;i<5;i++) box(0x1e1e1b,s*.079,-.079,-.063+i*.058,.014,.032,.033);
  }
  for(let i=0;i<3;i++) box(0x675342,0,.046-i*.017,.092+i*.013,.094,.012,.014);
  box(0x534031,0,-.014,-.079,.068,.087,.021);
});

const gaiter = build((box,tube)=>{
  tube(0x261f1b,0,-.245,-.012,.094,.221,.079);
  for (let i=0;i<3;i++) tube(0x392f25,0,-.202-i*.033,-.012,.093-i*.002,.019,.089-i*.002);
  tube(0x524033,0,-.15,-.008,.102,.049,.097);
  tube(0x171c1c,0,-.29,-.015,.084,.036,.086);
  box(0x3e3933,0,-.066,.074,.142,.159,.05);
});

function fieldSleeve() {
  const profile = [
    [.073,-.254],[.082,-.233],[.098,-.215],[.087,-.202],[.102,-.184],
    [.105,-.145],[.111,-.133],[.116,-.11],[.112,-.096],[.119,-.075],
    [.123,-.038],[.113,.009],[.092,.036],[.049,.057],[0,.064],
  ].map(([radius,y]) => new THREE.Vector2(radius,y));
  const sleeve = new THREE.LatheGeometry(profile,36);
  const position = sleeve.attributes.position;
  const colors = new THREE.Float32BufferAttribute(new Float32Array(position.count*3),3);
  const canvas = new THREE.Color(0x686351), shade = new THREE.Color(0x2d302a);
  const stripe = new THREE.Color(0x926b3c);
  for (let i=0;i<position.count;i++) {
    const x=position.getX(i), y=position.getY(i), z=position.getZ(i);
    const fold = Math.sin(Math.atan2(z,x)*3+y*29);
    position.setXYZ(i,x,y+fold*.009,z-y*.13);
    const row=i%profile.length;
    const dye = row===7 || row===6 ? stripe : row===5 || row===8 ? shade : canvas;
    dye.clone().multiplyScalar(.85+fold*.12+y*1.25).toArray(colors.array,i*3);
  }
  sleeve.setAttribute("color",colors);
  sleeve.computeVertexNormals();
  return sleeve;
}
function issuedSleeve(side:number) {
  const cloth=fieldSleeve();
  const pocket=build((box)=>{
    box(0x474235,side*.098,-.095,.015,.039,.127,.123,-side*.1);
    box(0x655b46,side*.116,-.081,.015,.012,.085,.11,-side*.1);
    box(0x292a24,side*.124,-.082,.015,.008,.062,.082,-side*.1);
    for(let i=0;i<2;i++) box(0xb68349,side*.13,-.071-i*.021,.015,.006,.009,.055);
  });
  return mergeGeometries([cloth,pocket]);
}
const sleeves={Right:issuedSleeve(-1),Left:issuedSleeve(1)};
const forearm=build((box,tube,oval)=>{
  oval(0x575345,0,-.107,0,.082,.148,.084);
  oval(0x423e32,0,-.002,0,.083,.084,.087);
  oval(0x282924,0,-.008,-.058,.072,.077,.043);
  for(let i=0;i<3;i++) tube(0x484739,0,-.072-i*.04,0,.086-i*.004,.032,.082-i*.004);
  tube(0x292a23,0,-.21,0,.074,.056,.065);
  box(0x373630,0,-.21,.06,.082,.04,.019);
});
function glove(side:number) {
  return build((box,tube,oval)=>{
    oval(0x252521,side*.018,-.003,.009,.062,.061,.071);
    box(0x39362c,side*.067,.002,.013,.03,.081,.073);
    for(let i=0;i<4;i++) {
      const y=.038-i*.025;
      box(0x262724,side*.015,y,.067,.088,.024,.034);
      box(0x4e493a,side*.057,y,.051,.033,.021,.029);
    }
    oval(0x38372d,-side*.026,.037,.006,.026,.027,.063,.27*side);
  });
}
const gloves={Left:glove(1),Right:glove(-1)};

function cargoLeg(side:number) {
  const profile = [
    [.076,-.407],[.093,-.388],[.107,-.364],[.096,-.351],[.112,-.339],
    [.121,-.312],[.106,-.302],[.117,-.275],[.112,-.227],[.122,-.2],
    [.116,-.183],[.12,-.134],[.129,-.064],[.111,-.018],[.078,.006],
  ].map(([r,y])=>new THREE.Vector2(r,y));
  const fabric=new THREE.LatheGeometry(profile,40);
  const p=fabric.attributes.position, colors=[];
  for(let i=0;i<p.count;i++) {
    const x=p.getX(i), y=p.getY(i), z=p.getZ(i);
    const angle=Math.atan2(z,x);
    const crease=Math.sin(3*angle+y*32);
    p.setXYZ(i,x*(1+.035*crease),y+.012*crease,z-y*.11);
    const light=(.74+.12*crease+.1*Math.cos(2*angle))*(i%profile.length===6 ? .56 : 1);
    colors.push(.089*light,.077*light,.052*light);
  }
  fabric.computeVertexNormals();
  fabric.setAttribute("color",new THREE.Float32BufferAttribute(colors,3));
  const pouch=build((box,tube)=>{
    tube(0x272623,0,-.214,.023,.124,.046,.124);
    box(0x212e2b,side*.113,-.203,.024,.069,.174,.159,-side*.08);
    box(0x554d39,side*.141,-.19,.024,.043,.124,.137);
    box(0xba7a31,side*.149,-.139,.024,.046,.032,.144);
  });
  return mergeGeometries([fabric,pouch]);
}
const trousers = { Left:cargoLeg(1), Right:cargoLeg(-1) };

const faceWrap=build((box,tube,oval)=>{
  oval(0x302e28,0,-.045,.092,.127,.087,.104);
  oval(0x474338,0,-.077,.082,.124,.063,.107);
  for(const s of [-1,1]) {
    box(0x282925,s*.072,.036,.16,.135,.071,.047,s*.074);
    box(0x382d21,s*.072,.036,.184,.115,.049,.015,s*.074);
    box(0x87694a,s*.074,.05,.194,.099,.009,.005,s*.074);
    box(0x39362e,s*.125,.039,.096,.028,.044,.142);
    for(let i=0;i<3;i++) box(0x272823,s*.039,-.042-i*.019,.188-i*.003,.077,.009,.012,-s*.18);
  }
  box(0x252522,0,.053,.18,.045,.02,.031);
});

const mask = build((box, tube) => {
  box(rubber, 0, .43, .47, .83, .51, .23);
  box(steel, 0, .66, .465, .9, .105, .29);
  box(rubber, 0, .5, .593, .82, .22, .095);
  for (const side of [-1, 1]) {
    box(amber, .19 * side, .5, .65, .342, .128, .045, side * .14);
    box(hot, .19 * side, .519, .677, .267, .034, .012, side * .14);
    box(steel, side * .433, .39, .359, .146, .47, .321, -side * .14);
    tube(rubber, .265 * side, .188, .552, .163, .25, .156, Math.PI / 2);
    tube(brass, .265 * side, .188, .68, .132, .044, .132, Math.PI / 2);
    tube(rubber, .265 * side, .188, .711, .102, .028, .102, Math.PI / 2);
  }
  box(steel, 0, .233, .61, .258, .341, .175);
  for (let i = 0; i < 3; i++) box(rubber, 0, .151 + i * .078, .705, .181, .037, .025);
});

const halfMask = build((box,tube)=>{
  box(rubber,0,-.045,.173,.209,.118,.074);
  for(const s of [-1,1]) {
    box(steel,s*.106,-.027,.1,.041,.067,.153,s*.29);
    tube(steel,s*.082,-.055,.213,.047,.075,.05,Math.PI/2);
    tube(brass,s*.082,-.055,.254,.038,.013,.038,Math.PI/2);
    tube(rubber,s*.082,-.055,.263,.029,.012,.029,Math.PI/2);
  }
});

const tanks = build((box, tube) => {
  box(steel, 0, .57, -.31, 1.28, .59, .31);
  for (const side of [-1, 1]) {
    const x = side * .643, height = side === 1 ? 1.55 : 1.1;
    tube(rubber, x, height / 2, -.283, .212, height, .212);
    tube(0xb45524, x, height / 2, -.283, .225, height - .21, .225);
    for (const y of [.23, height - .25]) tube(steel, x, y, -.283, .236, .12, .236);
    tube(amber, x, height - .135, -.283, .229, .074, .229);
    tube(brass, x, height + .052, -.283, .075, .132, .122);
    box(steel, side * .505, .46, .06, .48, .346, .54, -side * .22);
    box(brass, side * .505, .47, .338, .234, .068, .034, -side * .22);
  }
});

const launchers = [0,1,2].map(tier => build((box,tube)=>{
  box(rubber,0,.036,-.205,.083,.115,.28);
  box(0x45473c,0,.086,.07,.108,.13,.39);
  for(const side of [-1,1]) {
    box(0x292e2a,side*.055,.089,.032,.018,.093,.22);
    for(let i=0;i<5;i++) box(steel,side*.066,.091,.008+i*.023,.009,.056,.011);
  }
  box(0x1d201f,0,-.02,.194,.058,.133,.066);
  box(rubber,0,-.045,.04,.08,.23,.09);
  tube(0x383c37,0,.12,.4,.055,.48,.055,Math.PI/2);
  tube(0x232723,0,.12,.348,.065,.201,.065,Math.PI/2);
  tube(0x202621,0,.12,.472,.06,.021,.06,Math.PI/2);
  box(0x171d1d,0,.175,.42,.022,.083,.03);
  tube(0x181a18,0,.12,.601,.062,.047,.062,Math.PI/2);
  tube(rubber,0,.12,.65,.067,.08,.067,Math.PI/2);
  tube(0x0a0c0c,0,.12,.691,.049,.005,.049,Math.PI/2);
  box(rubber,0,.16,.093,.069,.021,.325);
  for(let i=0;i<12;i++) box(steel,0,.175,-.056+i*.026,.075,.014,.013);
  box(steel,0,.207,.021,.06,.058,.094);
  box(amber,0,.21,-.03,.034,.014,.008);
  for(let i=0;i<5;i++) {
    for(const side of [-1,1]) box(rubber,side*.064,.12,.276+i*.037,.011,.04,.019);
  }
  for(let i=0;i<=tier;i++) tube(amber,0,.12,.55-i*.085,.064,.013,.064,Math.PI/2);
  if(tier) tube(brass,0,.04,.16,.15,.265,.15,Math.PI/2);
  if(tier===2) {
    box(steel,0,.27,.12,.13,.14,.22);
    box(hot,0,.27,0,.09,.07,.035);
  }
}));

const carbine = build((box, tube) => {
  box(rubber, 0, .044, -.214, .096, .13, .29);
  box(steel, 0, .091, .102, .112, .14, .454);
  box(rubber, 0, -.02, .014, .069, .21, .077);
  box(olive, 0, -.032, .174, .083, .186, .101);
  box(rubber, 0, .099, .394, .096, .115, .238);
  tube(steel, 0, .093, .601, .031, .207, .031, Math.PI / 2);
  tube(brass, 0, .093, .678, .046, .075, .046, Math.PI / 2);
  tube(rubber, 0, .195, .07, .052, .18, .052, Math.PI / 2);
  box(signal, 0, .195, -.022, .044, .038, .011);
});

const weapons = new WeakMap<THREE.Object3D, THREE.Mesh>();
const grip = new THREE.Quaternion();


// The green channel also modulates roughness along the grain.
function brushedFinish() {
  const size=64, data=new Uint8Array(size*size*4);
  for(let i=0;i<size*size;i++){
    const grain=Math.sin((i>>6)*71.4)*.65+Math.sin(i*37.51)*.35;
    data.set([128+grain*5,128+grain*22,242,255],4*i);
  }
  const tile=new THREE.DataTexture(data,size,size);
  tile.wrapS=tile.wrapT=THREE.RepeatWrapping;
  tile.magFilter=THREE.LinearFilter;
  tile.minFilter=THREE.LinearMipmapLinearFilter;
  tile.generateMipmaps=true;
  tile.needsUpdate=true;
  return tile;
}
const grain=brushedFinish();
for(const fabric of [fieldPack, ...Object.values(sleeves), forearm, webbing, ...Object.values(trousers)]) cutFabric(fabric);

function mount(bone: THREE.Object3D, geometry: THREE.BufferGeometry) {
  const fabric=geometry.userData.fabric;
  const textile = fabric || geometry===radio || geometry===carrier || geometry===boot || geometry===gaiter;
  const mesh = new THREE.Mesh(geometry, new THREE.MeshStandardMaterial({
    vertexColors:true, map:fabric ? ripstop : null, roughness:textile ? .97 : .95, metalness:textile ? 0 : .34,
    roughnessMap:textile ? null : grain,
  }));
  mesh.userData.colt = true;
  bone.add(mesh);
  return mesh;
}

const carrier = build((box,tube) => {
  box(rubber,0,-.055,.128,.39,.39,.113);
  box(olive,0,-.036,.189,.34,.28,.044);
  for (const side of [-1,1]) {
    box(steel,side*.138,.034,.186,.058,.29,.066,-side*.09);
    box(rubber,side*.132,.047,.227,.072,.054,.021);
  }
  for(let i=-1;i<=1;i++) {
    box(olive,i*.113,-.165,.212,.103,.155,.069);
    box(steel,i*.113,-.127,.249,.103,.054,.024);
    tube(brass,i*.113,-.13,.263,.008,.01,.008,Math.PI/2);
  }
});
const pauldron = build((box,tube)=>{
  tube(rubber,0,-.045,0,.137,.183,.105);
  tube(steel,0,-.027,0,.14,.133,.124);
  tube(brass,0,-.089,0,.126,.024,.122);
});
const fieldKits = new Map<string, { helmet: THREE.BufferGeometry; harness: THREE.BufferGeometry }>();

function fieldKit(id:string) {
  const cached = fieldKits.get(id);
  if (cached) return cached;
  const dye = uniformColors[id] ?? olive;
  const trim = accents[id] ?? brass;
  const helmet = build((box,tube,oval)=>{
    const dome = (color:number, height=.245) => {
      tube(color,0,(height+.105)/2,0,.135,height-.105,.203);
      tube(rubber,0,.109,0,.203,.026,.207);
    };
    const lamp = (x:number,y:number) => {
      tube(rubber,x,y,.189,.054,.074,.054,Math.PI/2);
      tube(trim,x,y,.229,.037,.014,.037,Math.PI/2);
    };
    switch(id) {
      case "marksman": case "gambler": case "bandit":
        tube(dye,0,.137,0,id==="marksman"?.324:.28,.028,.305);
        tube(dye,0,.214,0,.149,id==="gambler"?.19:.14,.178);
        tube(trim,0,.174,0,.18,.036,.184);
        if(id==="bandit") box(brass,0,.18,.188,.067,.067,.016,.785);
        if(id==="marksman") for(let i=-3;i<=3;i++) box(i%2?olive:steel,.081*i,.09,-.09,.064,.17,.13,i*.09);
        break;
      case "shade": case "frost": case "void": case "broker":
        dome(dye,.286);
        for(const s of [-1,1]) box(dye,s*.164,.013,-.024,.085,.29,.288,s*.115);
        box(dye,0,.003,-.146,.338,.295,.12);
        tube(trim,0,.127,0,.202,.03,.214);
        break;
      case "scout":
        oval(0x383c32,0,.115,-.009,.174,.124,.193);
        oval(0x746d57,0,.135,-.005,.173,.135,.19);
        tube(0x122729,0,.11,0,.183,.034,.186);
        box(rubber,0,.108,-.184,.18,.042,.024);
        box(trim,0,.109,-.199,.081,.017,.007);
        box(0x37362c,0,.11,.157,.242,.025,.089);
        box(0x353931,0,.177,.155,.095,.082,.051);
        box(0x1e211e,0,.179,.182,.056,.046,.019);
        box(0x403e32,0,.165,-.161,.146,.069,.056);
        box(0x21221f,0,.169,-.194,.118,.05,.019);
        for(const s of [-1,1]) {
          box(0x82775b,s*.043,.17,-.206,.022,.057,.01);
          box(0x302f2a,s*.104,.074,-.134,.034,.081,.044,-s*.3);
          box(0x443c2e,s*.119,-.02,.079,.024,.169,.034,s*.28);
          box(0x363732,s*.069,.242,-.013,.051,.035,.157,-s*.39);
        }
        for(const s of [-1,1]) {
          box(0x242621,s*.153,.167,.005,.046,.044,.204,-s*.34);
          for(let i=-2;i<=2;i++) box(0x676044,s*.177,.173,i*.032,.011,.021,.014,-s*.34);
        }
        tube(0x464339,0,.133,0,.177,.024,.185);
        for (const side of [-1,1]) {
          box(0xe8a95b,side*.112,.132,-.143,.031,.023,.013);
        }
        for(const side of [-1,1]) {
          oval(rubber,side*.162,.045,-.012,.052,.101,.083);
          oval(0x464439,side*.19,.044,-.012,.034,.073,.065);
          oval(0x162727,side*.218,.044,-.012,.011,.046,.042);
          box(0xdda352,side*.228,.044,-.012,.006,.009,.038);
          box(0x182122,side*.161,.13,-.018,.032,.146,.039,-side*.22);
        }
        break;
      case "sparks": case "sprint":
        dome(dye,.224);
        box(dye,0,.111,.17,.327,.029,.209);
        box(trim,0,.161,.185,.108,.055,.022);
        break;
      case "hex": case "brute": case "leech":
        tube(trim,0,.113,0,.186,.08,.19);
        for(const s of [-1,1]) box(trim,s*.084,.004,-.17,.063,.31,.05,s*.48);
        if(id==="hex") for(let i=-1;i<=1;i++) box(0xe4ddbb,.067*i,.112,.187,.028,.075,.022,i*.35);
        if(id==="brute") for(let i=-2;i<=2;i++) box(rubber,0,.248-.012*i*i,.068*i,.066,.132,.066);
        break;
      default:
        dome(dye);
        for(const s of [-1,1]) box(dye,s*.17,.052,0,.07,.159,.18);
        if(id==="climber" || id==="reaper") lamp(0,.162);
        else box(trim,0,.206,0,.067,.099,.321);
        if(id==="flex") {
          box(dye,0,.003,.205,.325,.247,.043);
          box(rubber,0,.04,.232,.28,.059,.02);
          box(trim,0,.046,.244,.234,.012,.008);
          for(let i=-2;i<=2;i++) box(rubber,.035*i,-.064,.231,.014,.052,.012);
        }
    }
  });
  const harness = build((box,tube,oval)=>{
    if (id==="scout") {
      oval(0x332d25,0,.144,-.018,.206,.083,.167,-.06);
      oval(0x474638,0,.194,-.026,.184,.068,.159,.09);
      oval(0x595342,0,.231,-.032,.157,.046,.138,-.08);
      for(const s of [-1,1]) {
        oval(0x494639,s*.163,.061,0,.094,.099,.131,-s*.24);
        box(0x726749,s*.163,.13,-.034,.073,.065,.319,-s*.16);
        box(0x28251e,s*.167,.149,-.109,.078,.038,.06,-s*.16);
        box(0x827457,s*.176,.061,-.147,.071,.202,.061,s*.23);
        box(rubber,s*.15,.04,0,.062,.27,.39,-s*.13);
        box(0x45544c,s*.164,.095,-.194,.073,.044,.024,-s*.13);
      }
    } else tube(trim,0,.121,0,.207,.092,.257);
    if(id!=="scout") box(trim,-.156,.009,.207,.109,.264,.04,-.24);
    if(["shade","brute","hex","bandit","marksman"].includes(id)) {
      tube(trim,0,.18,0,.18,.09,.221);
      box(trim,.177,-.081,-.344,.127,.663,.052,.23);
    }
    if(["broker","shade","reaper"].includes(id)) {
      for(let i=0;i<(id==="broker"?4:2);i++){
        const side=id==="broker"?1:i*2-1;
        const x=side*(.139+i*.029);
        box(rubber,x,0,-.338,.05,.704,.052,-side*.39);
        box(trim,x+side*.155,.384,-.338,.055,.17,.06,-side*.39);
        if(id!=="broker") box(steel,x+side*.13,.3,-.338,.21,.03,.079,-side*.39);
      }
    } else if(id==="glider") {
      for(const s of [-1,1]) for(let i=0;i<3;i++)
        box(i===1?trim:dye,s*(.314+.066*i),.093-.06*i,-.282,.096,.76-.086*i,.148,-s*.55);
    } else if(["arc","void","frost","plague","flex"].includes(id)) {
      for(const s of [-1,1]){
        tube(rubber,s*.218,.084,-.285,.086,.51,.092);
        for(let i=0;i<4;i++) tube(trim,s*.218,.08+i*.073,-.285,.095,.037,.095);
        tube(steel,s*.218,.352,-.285,.041,.054,.074);
      }
    } else if(id==="leech"){
      box(0xe6ded0,0,0,-.367,.46,.41,.13);
      box(trim,0,0,-.44,.076,.25,.022);
      box(trim,0,0,-.44,.25,.076,.022);
    } else if(id==="climber"){
      for(let i=0;i<4;i++) tube(trim,.228,.04+i*.028,-.26,.138,.025,.138);
      box(steel,-.22,.11,-.298,.046,.725,.046,.28);
      box(trim,-.318,.452,-.298,.274,.055,.065,.28);
    } else {
      for(let i=0;i<5;i++){
        const x=.162-i*.071;
        tube(i%2?brass:trim,x,.007+x*.59,.214,.026,.123,.028);
      }
    }
  });
  if(id==="scout") {
    cutFabric(helmet);
    cutFabric(harness);
  }
  const kit={helmet,harness};
  fieldKits.set(id,kit);
  return kit;
}

const accents:Record<string,number>={
  scout:0xb28145, warden:0x9caec2, gambler:0xb32624, sparks:0xffbb46, broker:0x9bba73,
  hex:0xab3231, shade:0x89305f, leech:0xc42928, brute:0xe59a51, flex:0xee5526,
  sprint:0xf7deba, void:0xb08ed9, frost:0x63c7dd, plague:0xc7d74b, aegis:0xe4bd63,
  bandit:0xb53f29, glider:0xe8e2c8, marksman:0x788249, climber:0xffac27, reaper:0xd9d4bf, arc:0x4bdddb,
};

export function outfit(body: THREE.Object3D, boss: boolean, id="scout", hat=false): void {
  const chest = body.getObjectByName("Chest");
  const torso = chest ?? body.getObjectByName("Torso");
  if (!torso) return;
  const head = body.getObjectByName("Head");
  const heavy = boss || ["warden","aegis","brute","flex","climber"].includes(id);
  const hazmat = boss || ["plague","leech","frost","void","reaper","hex"].includes(id);
  if (chest) {
    const width=boss ? 1 : builds[id]?.shoulders ?? 1;
    mount(chest,carrier).scale.set(width,1,1+(width-1)*.55);
    if (heavy) for(const side of ["Left","Right"] as const) {
      const thigh=body.getObjectByName(side+"UpperLeg");
      if (thigh) mount(thigh,trousers[side]);
      const arm=body.getObjectByName(side+"UpperArm");
      if (arm) mount(arm,pauldron).scale.setScalar(boss ? 1 : builds[id].muscle);
    }
    if (head && id==="reaper" && !boss) mount(head,halfMask);
    else if (head && (boss || id==="plague")) {
      const respirator=mount(head,mask);
      respirator.scale.setScalar(.29);
      respirator.position.set(0,-.058,boss ? -.017 : .02);
    }
    if (hazmat) {
      const pack=mount(chest,tanks);
      pack.scale.setScalar(boss ? .48 : .34);
      pack.position.set(0,-.26,-.13);
    }
  }
  if (boss) return;
  if (chest && head && uniformColors[id]) {
    const kit=fieldKit(id);
    mount(chest,kit.harness).scale.set(builds[id].shoulders,1,1+(builds[id].shoulders-1)*.55);
    if (!hat) {
      mount(head,kit.helmet).name="IssueHelmet";
      if(id==="scout") mount(head,faceWrap);
    }
  }
  for(const side of ["Left","Right"] as const) {
    const hand=body.getObjectByName(side+"Hand"), lower=body.getObjectByName(side+"LowerArm");
    if (hand) mount(hand,gloves[side]);
    if (lower) {
      const cuff=mount(lower,forearm);
      cuff.scale.set(.91,1,.91);
      if(hand) cuff.quaternion.setFromUnitVectors(new THREE.Vector3(0,-1,0),hand.position.clone().normalize());
    }
  }
  if (id==="scout") {
    const hips=body.getObjectByName("Hips");
    if (hips) mount(hips,webbing);
    for(const side of ["Left","Right"] as const) {
      const thigh=body.getObjectByName(side+"UpperLeg");
      if (thigh) mount(thigh,trousers[side]).scale.set(.91,1,.93);
      const arm=body.getObjectByName(side+"UpperArm"), leg=body.getObjectByName(side+"LowerLeg");
      if (arm) {
        const jacket=mount(arm,sleeves[side]);
        jacket.scale.set(.855,1.14,.86);
        // The elbow sits outboard of the shoulder. The fore/aft seam is already in the lathe.
        const lower=body.getObjectByName(side+"LowerArm")!;
        jacket.rotation.z=Math.atan2(lower.position.x,-lower.position.y);
      }
      if (leg) mount(leg,gaiter);
      const foot=body.getObjectByName(side+"Foot");
      if (foot) mount(foot,boot).scale.set(.89,1,.94);
    }
  }
  if (!hazmat) {
    const pack = mount(torso, id==="scout" ? fieldPack : radio);
    pack.scale.setScalar(id==="scout" ? .88 : .8);
    if (id==="scout") pack.position.set(0,-.039,-.042);
    else pack.position.set(0,-.028,.018);
  }
  const weapon = mount(body, carbine);
  weapon.visible = false;
  weapon.scale.setScalar(1/body.scale.x);
  weapons.set(body, weapon);
}

const launch = new Set(["fireball", "rocket", "cone", "singularity", "broadcaster", "horizon"]);
const guns = new Set(["carbine", "revolver", "sniper", "shotgun", "bone", "beam", "thunderhead", "patientZero", "reaper"]);
const axis = new THREE.Vector3(0,1,0);
const center = new THREE.Vector3(), offset = new THREE.Vector3(), delta = new THREE.Vector3();

export function updateGear(rig: Operator, g: GameState, dt: number) {
  const { body, right, left, muzzle } = rig;
  const weapon = weapons.get(body);
  const primary = g.weapons[0];
  const flare = launch.has(primary?.id);
  const armed = flare || guns.has(primary?.id);
  const recoil = rig.pose(g, dt, armed);
  if (!weapon) return;
  weapon.visible = armed;
  if (!armed) return;
  weapon.geometry = flare ? launchers[primary.level >= 6 ? 2 : primary.level >= 3 ? 1 : 0] : carbine;
  grip.setFromAxisAngle(axis,rig.aim);
  right.upper.getWorldPosition(right.root);
  left.upper.getWorldPosition(left.root);
  center.lerpVectors(right.root,left.root,.5);
  const kick = flare ? .082 : primary.id === "shotgun" ? .094 : primary.id === "sniper" ? .07 : .044;
  right.goal.set(-.155,.044+.035*recoil,.282-kick*recoil).applyQuaternion(grip).add(center);
  offset.set(0,0,.18).applyQuaternion(grip);
  // Keep the entire rigid grip pair inside both arms' reach.
  for (let i=0;i<3;i++) {
    delta.subVectors(right.goal,right.root).clampLength(0,right.a+right.b-.008);
    right.goal.copy(right.root).add(delta);
    delta.copy(right.goal).add(offset).sub(left.root).clampLength(0,left.a+left.b-.008);
    right.goal.copy(left.root).add(delta).sub(offset);
  }
  left.goal.copy(right.goal).add(offset);
  right.pole.set(-.93,-1,-.18).applyQuaternion(grip);
  left.pole.set(.36,-1,-.22).applyQuaternion(grip);
  right.solve();
  left.solve();
  for(const arm of [right,left]) {
    arm.end.parent!.getWorldQuaternion(arm.end.quaternion).invert().multiply(grip);
    arm.end.updateMatrixWorld(true);
  }
  weapon.position.copy(body.worldToLocal(center.copy(right.goal)));
  body.getWorldQuaternion(weapon.quaternion).invert().multiply(grip);
  muzzle.set(0,flare ? .12 : .093,flare ? .69 : .7155);
  return weapon.localToWorld(muzzle);
}

const headgear = new Map<string, THREE.BufferGeometry>();

export function makeHat({id,color}: {id:string; color:number}) {
  let geometry=headgear.get(id);
  if (!geometry) {
    geometry=build((box,tube)=>{
      const band=0x303738, light=0xe5e3d2, red=0xc83722;
      const brim=(radius:number)=>tube(color,0,.156,0,radius,.026,radius);
      const cap=()=>tube(color,0,.202,0,.133,.125,.203);
      if(id.startsWith("frog")) {
        cap();
        for(const d of [-1,1]){
          tube(color,d*.093,.272,.08,.063,.078,.063,Math.PI/2);
          tube(light,d*.093,.272,.124,.044,.019,.044,Math.PI/2);
          tube(band,d*.093,.272,.136,.021,.014,.021,Math.PI/2);
        }
      } else if(id==="santa" || id==="magic") {
        tube(color,0,.29,0,.02,.28,.19);
        tube(id==="santa"?light:band,0,.164,0,.193,.065,.204);
        if(id==="magic") brim(.28);
        else tube(light,0,.44,0,.045,.072,.054);
      } else if(id==="crown") {
        brim(.206);
        tube(color,0,.205,0,.195,.093,.19);
        for(let i=0;i<8;i++){
          const a=i*Math.PI/4;
          tube(color,Math.sin(a)*.177,.30,Math.cos(a)*.177,.013,.124,.06);
        }
        box(red,0,.21,.19,.05,.05,.025,.78);
      } else if(id==="shades" || id==="headset"){
        for(const d of [-1,1]){
          if(id==="shades"){
            box(band,d*.085,.054,.207,.158,.099,.034);
            box(0x446570,d*.085,.054,.227,.128,.071,.016);
            box(band,d*.164,.08,.105,.018,.022,.21);
          } else {
            box(band,d*.18,.12,0,.034,.26,.073);
            box(steel,d*.196,.037,0,.069,.154,.15);
          }
        }
        if(id==="shades") box(band,0,.065,.21,.055,.022,.02);
        else box(band,0,.245,0,.39,.035,.075);
      } else if(id==="micro"){
        box(color,0,.192,0,.46,.226,.39);
        box(band,-.044,.194,.201,.313,.165,.027);
        for(let j=0;j<3;j++) box(j?light:red,.151,.142+.05*j,.21,.057,.032,.024);
      } else if(id==="clown"){
        cap();
        for(let i=-3;i<=3;i++) tube(i%2?color:0xaf387e,.205*Math.sin(i*.52),.145+.095*Math.cos(i*.52),0,.082,.217,.092,Math.PI/2);
      } else if(id==="headpot"){
        tube(color,0,.22,0,.18,.16,.205);
        tube(band,0,.15,0,.208,.032,.208);
        box(band,.269,.18,0,.21,.036,.07);
      } else if(id==="pilot"||id==="iron"||id==="kevin"||id==="cheesy"){
        cap();
        if(id==="kevin") box(color,0,.155,.191,.29,.03,.19);
        if(id==="cheesy") for(let i=-1;i<=1;i++) tube(0x996225,i*.079,.196,.156,.026,.043,.026,Math.PI/2);
        if(id==="pilot"||id==="iron"){
          for(const d of [-1,1]) box(band,d*.165,.092,0,.055,.15,.19);
          box(id==="iron"?steel:brass,0,.19,.182,.062,.059,.02);
        }
      } else {
        const height=id==="longhat"?.334:id==="tophat"?.237:.125;
        brim(id==="sheriff"?.312:.245);
        tube(color,0,.16+height/2,0,id.startsWith("shady")?.124:.17,height,.171);
        tube(band,0,.201,0,.174,.046,.179);
        box(brass,0,.201,.178,.057,.041,.018);
      }
    });
    headgear.set(id,geometry);
  }
  return new THREE.Mesh(geometry,new THREE.MeshStandardMaterial({vertexColors:true,roughness:.72}));
}
