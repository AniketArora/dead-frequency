import { smoothSeams } from "./character-surface";
import { BufferGeometry, Color, Float32BufferAttribute, MathUtils, Mesh, MeshStandardMaterial, Object3D, SkinnedMesh, Vector3 } from "three";

type Style = "stubble" | "beard" | "goatee" | "moustache" | "braid" | "crop" | "sweep" | "patch" | "paint";

function profile(height:number, shoulders:number, waist:number, muscle:number, skin:number, hair:number, jaw:number, nose:number, style:Style) {
  return {height, shoulders, waist, muscle, skin, hair, jaw, nose, style};
}

export const builds: Record<string,ReturnType<typeof profile>> = {
  scout:    profile(1.76, 1.06, .98, 1.14, 0xcb8960, 0x4c2b21, .89, 1, "stubble"),
  warden:   profile(1.91,1.22,1.08,1.24, 0x87513b, 0x201c1a,1.18,1.14,"beard"),
  gambler:  profile(1.81, .94, .88, .91, 0xd09877, 0x39211d, .81,1.19,"moustache"),
  sparks:   profile(1.68, .87, .93, .88, 0xb36a43, 0x812d16, .79, .84,"braid"),
  broker:   profile(1.87, .92, .91, .86, 0xae7750, 0x352621, .83,1.12,"goatee"),
  hex:      profile(1.84,1.13, .94,1.19, 0x97644c, 0x251d1a,1.11,1.04,"paint"),
  shade:    profile(1.71, .83, .78, .85, 0xc98d68, 0x211c29, .72, .89,"sweep"),
  leech:    profile(1.78, .91, .84, .93, 0x754433, 0x231a19, .84, .97,"crop"),
  brute:    profile(1.94,1.29,1.19,1.33, 0xb17251, 0x552c1d,1.24,1.2,"beard"),
  flex:     profile(1.88,1.25, .97,1.31, 0x73402e, 0x161415,1.2,1.1,"goatee"),
  sprint:   profile(1.66, .84, .81, .89, 0x975337, 0x221919, .76, .91,"braid"),
  void:     profile(1.92, .89, .85, .83, 0xb88470, 0xc7c3b9, .78,1.18,"sweep"),
  frost:    profile(1.83,1.07,1.12,1.06, 0xe4b89c, 0x948579,1.06,1.14,"beard"),
  plague:   profile(1.72,1.11,1.18,1.1, 0xbda280, 0x514031,1.07,1.03,"crop"),
  aegis:    profile(1.86,1.14,1.01,1.15, 0x764937, 0x211b1b, .97, .96,"braid"),
  bandit:   profile(1.74,1.03,1.06,1.02, 0xc0875a, 0x32221b,1.04,1.13,"patch"),
  glider:   profile(1.69, .88, .82, .91, 0xe0a47e, 0x9e4724, .77, .87,"sweep"),
  marksman: profile(1.89, .96, .85, .94, 0xb5866c, 0x69665e, .94,1.24,"stubble"),
  climber:  profile(1.73,1.04, .91,1.13, 0xb47c55, 0x33231b, .87, .92,"crop"),
  reaper:   profile(1.93,1.02, .87, .98, 0xbba18d, 0x36312f, .84,1.22,"paint"),
  arc:      profile(1.67, .91, .9, .93, 0xc48b58, 0x241d19, .82, .95,"sweep"),
};

type Profile = ReturnType<typeof profile>;
const faces = new Map<string,BufferGeometry>();

function sculpt(p:Profile,id:string) {
  const pos:number[]=[], colors:number[]=[];
  const point = new Vector3();
  const skin=new Color(p.skin), hair=new Color(p.hair), dark=new Color(0x271c1b);
  const shade=(value:number)=>skin.clone().multiplyScalar(value);
  // Cross sections in millimetres, from chin to crown. The flatter front planes carry the features.
  type Section = [y:number, width:number, front:number, back:number];
  function surface(rows:Section[], color:Color, x=0, angle=0, segments=22) {
    const ring=(row:Section,i:number)=>{
      const [y,w,f,b]=row, a=i*Math.PI*2/segments;
      const u=w*Math.sin(a), c=Math.cos(a);
      const z=(f+b)/2+(f-b)/2*(c>0?Math.sqrt(c):c);
      point.set(x+u*Math.cos(angle)-y*Math.sin(angle),y*Math.cos(angle)+u*Math.sin(angle),z);
      pos.push(point.x*.001,point.y*.001,point.z*.001);
      colors.push(color.r,color.g,color.b);
    };
    for(let n=1;n<rows.length;n++) for(let i=0;i<segments;i++){
      const lo=rows[n-1],hi=rows[n];
      ring(lo,i);ring(lo,i+1);ring(hi,i);
      ring(hi,i);ring(lo,i+1);ring(hi,i+1);
    }
  }
  function detail(color:Color,x:number,y:number,z:number,w:number,h:number,d:number,angle=0) {
    surface([[y-h,0,z,z],[y-h*.53,w*.89,z+d*.8,z-d*.8],[y+h*.52,w,z+d,z-d],[y+h,0,z,z]],color,x+y*Math.sin(angle),angle,8);
  }
  const jaw=p.jaw, cheek=123+27*(jaw-1);
  const narrow=id==="gambler" || id==="void" || id==="broker";
  const round=id==="glider" || id==="sparks" || id==="climber" || id==="arc";
  const eyes=(narrow?49:round?63:55)+12*(jaw-1);
  const brow=p.style==="paint" || p.style==="sweep" ? .26 : p.style==="beard" ? .08 : .16;
  const chinDrop=(jaw-1)*47;
  const chin:Section[]=[[-106-chinDrop,0,105,105],[-94-chinDrop,66*jaw,145,5],[-57-chinDrop*.4,104*jaw,161,-52],[-12,cheek,166,-86]];
  surface([...chin,[21,cheek+6,172,-104],[48,cheek,161,-117],[80,cheek,171,-116],[130,119,150,-111],[190,88,102,-78],[213,0,14,14]],skin);
  surface([[-22,13*p.nose,192,153],[-12,24*p.nose,163+37*p.nose,145],[4,14,193,148],[60,8,165,148]],shade(.92));
  for(const s of [-1,1]){
    detail(shade(.83),s*cheek,2,12,22,44,28);
    detail(shade(.34),s*eyes,34,152,36,14,12,s*brow*.5);
    detail(new Color(0xc9bca1),s*eyes,33,160,26,7,6,s*brow*.5);
    detail(dark,s*(eyes-3),33,167,11,9,3);
    detail(hair.clone().multiplyScalar(.64),s*eyes,52,164,38,9*jaw,8,s*brow);
    detail(hair,s*(cheek-6),66,50,17,53,61);
    if(p.style==="paint") for(let k=0;k<2;k++) detail(new Color(0x333832),s*(71+k*16),4-k*15,155-k*6,33,6,6,s*.29);
    if(p.style==="moustache" || p.style==="beard" || p.style==="patch") detail(hair,s*24,-33,169,30,10,9,-s*.25);
  }
  if(id==="sparks" || id==="glider") for(const s of [-1,1]) {
    for(const [x,y,z] of [[49,9,167],[62,3,164],[74,10,160],[85,1,154]]) detail(shade(.43),s*x,y,z,3,3,3);
  }
  if(id==="sprint" || id==="shade" || id==="marksman") {
    const paint=new Color(id==="sprint"?0xad3320:id==="shade"?0x422339:0x37422a);
    for(const s of [-1,1]) detail(paint,s*67,9,162,36,7,6,s*.22);
  }
  if(id==="arc") {
    const metal=new Color(0x5f8787);
    detail(metal,59,32,170,39,30,10);
    detail(new Color(0x152325),59,32,179,31,23,7);
    detail(new Color(0x5adfd5),59,32,187,13,13,4);
  }
  const mouth=-48-chinDrop*.42;
  detail(new Color(p.skin).multiply(new Color(0xcd8582)),0,mouth-5,162,36*jaw,9,7);
  detail(shade(.19),0,mouth,164,43*jaw,4,8);
  if(p.style==="crop" || p.style==="stubble") {
    detail(shade(1.5),83,5,159,3,37,4,.43);
    detail(shade(.44),89,5,157,3,36,4,.43);
  }
  if(p.style==="beard" || p.style==="stubble"){
    const full=p.style==="beard";
    surface([[full?-141-chinDrop:-109-chinDrop,0,101,101],[full?-116-chinDrop:-96-chinDrop,71*jaw,151,1],[-67-chinDrop*.4,107*jaw,168,-54],[-30,cheek+3,153,-78]],full?hair:shade(.53));
  }
  if(p.style==="beard" && jaw>1.2) {
    for(const s of [-1,1]) detail(hair,s*88,-56,138,39,62,24,s*-.17);
  }
  if(p.style==="goatee") detail(hair,0,-87,148,39,28,15);
  if(p.style==="patch"){
    detail(dark,eyes,34,165,39,30,11);
    detail(dark,6,49,173,116,5,4,-.23);
  }
  surface([[105,131,159,-121],[158,123,136,-114],[200,90,98,-84],[219,0,10,10]],hair);
  if(p.style==="sweep") detail(hair,41,98,152,83,25,23,-.33);
  if(p.style==="braid") for(let i=0;i<7;i++) detail(hair,132+8*(i%2),36-35*i,45+i*13,29-i,32,31);
  const geometry=new BufferGeometry();
  geometry.setAttribute("position",new Float32BufferAttribute(pos,3));
  geometry.setAttribute("color",new Float32BufferAttribute(colors,3));
  if(narrow) geometry.scale(.93,1.08,1.02);
  if(round) geometry.scale(1.09,.92,1.04);
  smoothSeams(geometry);
  return geometry;
}

export function shapeOperator(body:Object3D,id:string) {
  const p=builds[id], head=body.getObjectByName("Head"), mesh=body.getObjectByName("Body");
  if(!p || !head || !(mesh instanceof SkinnedMesh)) return;
  let geometry=faces.get(id);
  if(!geometry) faces.set(id,geometry=sculpt(p,id));
  const face=new Mesh(geometry,new MeshStandardMaterial({vertexColors:true,roughness:.88}));
  face.name="Face";
  face.castShadow=face.receiveShadow=true;
  head.add(face);
  head.scale.setScalar(.78);

  // The source is shared by the roster. Morph only this instance in bind space.
  const geo=mesh.geometry=mesh.geometry.clone();
  const {position,skinIndex,skinWeight}=geo.attributes;
  const bones=mesh.skeleton.bones;
  const arm=bones.map(b=>/Arm|Hand/.test(b.name));
  const triangles=geo.getIndex()!;
  const keep:number[]=[];
  for(let i=0;i<triangles.count;i+=3){
    const a=triangles.getX(i), b=triangles.getX(i+1), c=triangles.getX(i+2);
    if(Math.max(position.getY(a),position.getY(b),position.getY(c))<1.575) keep.push(a,b,c);
  }
  geo.setIndex(keep);
  for(let i=0;i<position.count;i++){
    const x=position.getX(i),y=position.getY(i),z=position.getZ(i);
    let sleeve=0;
    for(let k=0;k<4;k++) if(arm[skinIndex.getComponent(i,k)]) sleeve+=skinWeight.getComponent(i,k);
    const chest=MathUtils.smoothstep(y,.91,1.28)*(1-MathUtils.smoothstep(y,1.39,1.55));
    const torso=MathUtils.lerp(p.waist,p.shoulders,chest);
    const leg=MathUtils.smoothstep(y,.11,.44)*(1-MathUtils.smoothstep(y,.65,.82));
    const bulk=(p.muscle-1)*(leg+sleeve)-.17*sleeve-.088*leg;
    const width=(torso-1)*MathUtils.smoothstep(y,.62,.94)*(1-sleeve)*(1-MathUtils.smoothstep(y,1.42,1.56));
    const axis=Math.sign(x)*(sleeve>.5 ? .31 : .12);
    const glove=MathUtils.smoothstep(sleeve,.35,.85)*(1-MathUtils.smoothstep(y,.79,.885));
    const boot=id==="scout" ? 1-MathUtils.smoothstep(y,.105,.17) : 0;
    const inset=glove*.78+boot*.44;
    // The source backpack is part of the skin. Flatten it against the spine
    // so the field pack straps can cross the shoulders without a second shell.
    const pack=id==="scout" && y>1 && z<-.085 ? (z+.085)*.89 : 0;
    // Tuck the old chin strap inside the new jaw, keeping the collar and neck connected.
    const tuck=MathUtils.smoothstep(y,1.41,1.51)*MathUtils.smoothstep(z,.08,.15);
    position.setXYZ(i,x+x*width+(x-axis)*(bulk-inset),y+(glove*(.805-y)+boot*(.08-y))*.72,z+z*width*.55+(z-.045)*(bulk-inset)-tuck*.105-pack);
  }
  smoothSeams(geo);
  geo.computeBoundingSphere();
  for(const side of ["Left","Right"]) {
    body.getObjectByName(side+"UpperArm")!.position.x*=p.shoulders*.88;
    body.getObjectByName(side+"LowerArm")!.position.y-=.036;
    body.getObjectByName(side+"Hand")!.position.y-=.084;
  }
}
