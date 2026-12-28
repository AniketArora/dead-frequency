import puppeteer from "puppeteer-core";
import { mkdirSync,writeFileSync } from "node:fs";
import { createServer } from "vite";

const server=await createServer({server:{watch:null,hmr:false,host:"localhost",port:5382}});
await server.listen();
const browser=await puppeteer.launch({executablePath:process.env.CHROME,args:["--no-sandbox","--enable-unsafe-swiftshader","--use-angle=swiftshader"]});
try {
  const page=await browser.newPage();
  await page.goto(server.resolvedUrls.local[0]+"src/title.ts");
  mkdirSync("public/portraits",{recursive:true});
  await page.exposeFunction("output",(name,data)=>writeFileSync("public/portraits/"+name+".webp",Buffer.from(data.split(",")[1],"base64")));
  await page.exposeFunction("sheet",(name,data)=>{
    mkdirSync("docs/field/ready-room",{recursive:true});
    writeFileSync("docs/field/ready-room/"+name+".png",Buffer.from(data.split(",")[1],"base64"));
  });
  await page.evaluate(async ({hatsOnly,lineup})=>{
    const {three:T,GLTFLoader}=await import("/scripts/portrait-deps.ts");
    const {fitOperator,Operator}=await import("/src/operator.ts");
    const {outfit,updateGear,makeHat}=await import("/src/equipment.ts");
    const {uniformMap}=await import("/src/uniform.ts");
    const {CHARACTERS}=await import("/src/data/characters.ts");
    const {SKINS,HATS}=await import("/src/data/cosmetics.ts");
    const renderer=new T.WebGLRenderer({alpha:true,antialias:true,preserveDrawingBuffer:true});
    renderer.setSize(400,496);
    const scene=new T.Scene(),camera=new T.OrthographicCamera(-.73,.73,.905,-.905,.1,18);
    camera.position.set(2,1.52,4);
    camera.lookAt(0,1.23,0);
    scene.add(new T.HemisphereLight(0xebfaff,0x776553,1.45));
    for(const [color,power,x,y,z] of [[0xffebce,2.4,-3,4,3],[0xff591e,4,-2,2,-3],[0x89ffe6,3,3,1,-2]]){
      const l=new T.DirectionalLight(color,power);l.position.set(x,y,z);scene.add(l);
    }
    const lens=new T.OrthographicCamera(-.37,.37,.31,-.31,.1,10);
    lens.position.set(.9,.89,2);lens.lookAt(0,.204,0);
    renderer.setSize(192,160);
    if(!lineup) for(const hat of HATS) {
      const mesh=makeHat(hat);
      scene.add(mesh);
      renderer.render(scene,lens);
      await window.output("hat-"+hat.id,renderer.domElement.toDataURL("image/webp",.94));
      scene.remove(mesh);
    }

    renderer.setSize(400,496);
    const sheets=(lineup?["faces","builds"]:[]).map(name=>{
      const canvas=document.createElement("canvas");
      canvas.width=7*232;
      canvas.height=3*(name==="faces"?254:428);
      return {name,ctx:canvas.getContext("2d")};
    });
    const source=await (await fetch("/models/runtime/trooper.glb")).arrayBuffer();
    function remove(body){
      scene.remove(body);
      body.traverse(m=>{
        if(!m.isMesh) return;
        if(m.isSkinnedMesh){
          m.skeleton.dispose();
          m.geometry.dispose();
          m.material.map?.dispose();
          m.material.normalMap?.dispose();
          m.material.roughnessMap?.dispose();
        }
        m.material.dispose();
      });
    }
    for(const c of hatsOnly ? CHARACTERS.slice(0,1) : CHARACTERS) {
      const gltf=await new GLTFLoader().parseAsync(source.slice(0),"");
      const body=gltf.scene,mixer=body.userData.mixer=new T.AnimationMixer(body);
      mixer.clipAction(gltf.animations.find(a=>a.name==="idle-a")).play();
      fitOperator(body,c.id,!lineup);
      const rig=new Operator(body);
      outfit(body,false,c.id);
      scene.add(body);
      mixer.update(.4);
      updateGear(rig,{px:0,pz:0,py:0,vx:0,vz:0,realT:1,yaw:0,grounded:true,enemies:[],weapons:[{id:c.startWeapon,level:1}]},1/60);
      const maps=new Map();
      body.traverse(m=>{if(m.isSkinnedMesh && m.material.map)maps.set(m.material,m.material.map)});
      if(lineup){
        const dye=SKINS.find(s=>s.charId===c.id && s.unlock==="default").color;
        for(const [m,base] of maps)m.map=uniformMap(base,dye,c.id);
        const index=CHARACTERS.indexOf(c);
        for(const {name,ctx} of sheets){
          const close=name==="faces", h=ctx.canvas.height/3, w=232;
          const x=index%7*w, y=Math.floor(index/7)*h;
          const focus=close?body.getObjectByName("Head").getWorldPosition(new T.Vector3()):new T.Vector3(0,1.05,0);
          const height=close?.54:2.22, width=height*w/(h-32);
          const lens=new T.OrthographicCamera(-width/2,width/2,height/2,-height/2,.1,10);
          lens.position.copy(focus).add(new T.Vector3(1.35,.25,4));
          lens.lookAt(focus);
          renderer.setSize(2*w,2*(h-32));
          renderer.render(scene,lens);
          ctx.fillStyle=index%2?"#1d3031":"#142324";
          ctx.fillRect(x,y,w,h);
          ctx.drawImage(renderer.domElement,x,y,w,h-32);
          ctx.fillStyle="#ede7d7";
          ctx.font="bold 17px sans-serif";
          ctx.textAlign="center";
          ctx.fillText(c.name.toUpperCase(),x+w/2,y+h-10);
        }
        remove(body);
        continue;
      }
      const helmet=body.getObjectByName("IssueHelmet");
      if(!hatsOnly) for(const s of SKINS.filter(s=>s.charId===c.id)) {
        for(const [m,base] of maps)m.map=uniformMap(base,s.color,c.id);
        renderer.render(scene,camera);
        await window.output(s.id,renderer.domElement.toDataURL("image/webp",.9));
        helmet.visible=false;
        renderer.render(scene,camera);
        await window.output("bare-"+s.id,renderer.domElement.toDataURL("image/webp",.9));
        helmet.visible=true;
        for(const [m,base] of maps)if(m.map!==base)m.map.dispose();
      }
      if(c.id==="scout"){
        helmet.visible=false;
        // The shared idle pose lets every uniform reuse one depth-masked layer per hat.
        body.traverse(m=>{if(m.isMesh)m.material.colorWrite=false});
        const head=body.getObjectByName("Head");
        for(const hat of HATS) {
          const mesh=makeHat(hat);
          mesh.renderOrder=2;
          head.add(mesh);
          renderer.render(scene,camera);
          await window.output("worn-"+hat.id,renderer.domElement.toDataURL("image/webp",.96));
          head.remove(mesh);
        }
      }
      remove(body);
    }
    if(lineup) for(const {name,ctx} of sheets) await window.sheet(name,ctx.canvas.toDataURL());
  },{hatsOnly:process.argv.includes("--hats"),lineup:process.argv.includes("--lineup")});
} finally {await browser.close();await server.close()}
