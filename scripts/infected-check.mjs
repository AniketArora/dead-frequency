import puppeteer from "puppeteer-core";
import {createServer} from "vite";
import {mkdirSync} from "node:fs";
const server=await createServer({server:{watch:null,hmr:false,host:"localhost",port:5387}});
await server.listen();
const browser=await puppeteer.launch({executablePath:process.env.CHROME,args:["--no-sandbox","--enable-unsafe-swiftshader","--use-angle=swiftshader"]});
try {
 const page=await browser.newPage(),errors=[];
 await page.setRequestInterception(true);page.on("request",r=>r.url().endsWith("/favicon.ico")?r.respond({status:204}):r.continue());
 page.on("pageerror",e=>errors.push(String(e)));
 page.on("console",m=>{if(m.type()==="error") errors.push(m.text())});
 await page.setViewport({width:1400,height:840});
 await page.goto(server.resolvedUrls.local[0]+"src/title.ts");
 const triangles=await page.evaluate(async()=>{
  const {three:T,GLTFLoader}=await import("/scripts/portrait-deps.ts");
  const {WebGPURenderer}=await import("/scripts/infected-deps.ts");
  const {walker}=await import("/src/bodies.ts");
  const {OUTFITS}=await import("/src/outfits.ts");
  const {scene:body,animations}=await new GLTFLoader().loadAsync("/models/runtime/zombie.glb");
  body.userData={fit:1,clips:animations};
  const scene=new T.Scene(),group=new T.Group();
  scene.add(group,new T.HemisphereLight(0xd0eefc,0x76504c,1.5));
  const key=new T.DirectionalLight(0xffdbbb,2.1); key.position.set(-2,4,3);scene.add(key);
  const crowd=walker(group,body,T.AnimationClip.findByName(animations,"zombie-walk"),new Uint16Array(await (await fetch("/models/runtime/zombie-lod.bin")).arrayBuffer()));
  const r=new WebGPURenderer({forceWebGL:true,antialias:true});await r.init();r.setSize(1400,840);
  document.body.style.margin=0;document.body.replaceChildren(r.domElement);scene.background=new T.Color(0x1b2b30);
  const camera=new T.OrthographicCamera(-3.85,3.85,2.31,-2.31,.1,20);camera.position.z=6;
  crowd.begin();
  Object.keys(OUTFITS).forEach((name,i)=>crowd.add(i%7*1.1-3.3,i<7?.06:-2.2,0,.2,1,new T.Color(0),0,i,true,false,0,name==="bloater"?1.32:1,0,.14,i));
  crowd.end();r.render(scene,camera);
  return group.children.map(m=>m.geometry.index.count/3);
 });
 console.log({triangles});
 mkdirSync("docs/field/infected",{recursive:true});
 await page.screenshot({path:"docs/field/infected/"+(process.argv[2]??"current")+".png"});
 if(errors.length) throw Error(errors.join("\n").slice(0,1200));
} finally {await browser.close();await server.close()}
