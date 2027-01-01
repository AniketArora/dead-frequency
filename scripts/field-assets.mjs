import {readdirSync,readFileSync,writeFileSync,existsSync} from "node:fs";
import {createHash} from "node:crypto";
import {dirname,join,normalize} from "node:path";
import {shipped} from "../src/assets.ts";
/** Files this project made, and how. */
const made=[
  [/^models\/(runtime\/)?(yard|dune|fog)_/,"project: scripts/make_map_kits.py"],
  [/^models\/(runtime\/)?relay\.glb$/,"project: scripts/make_relay.py"],
  [/^models\/colt_/,"project: scripts/make_colt_props.py"],
  [/^textures\/runtime\/(asphalt|potholes|slab)-(albedo|relief)\.webp$/,"Poly Haven CC0 asphalt_02, road_damaged and cracked_concrete, packed by scripts/ground-pbr.sh"],
  [/^textures\/runtime\/ivy\.webp$/,"project: drawn by scripts/foliage-atlas.mjs"],
  [/^models\/ph\//,"Poly Haven CC0 (assets/polyhaven.json), reduced by scripts/polyhaven-props.py"],
  [/^models\/runtime\/zombie\.glb$/,"project: body modelled by scripts/build-walker.sh on the CC0 Mint rig and clips (assets/rigs/walker-rig.glb)"],
  [/zombie-lod\.bin$/,"project: scripts/walker-lod.mjs, a shorter triangle list for zombie.glb"],
  [/^portraits\//,"project: scripts/portraits.mjs, pictures of the game's own models"],
  [/^dead-frequency\.mp3$/,"project: generated from an original prompt, 26 Dec 2026"],
  [/^transmission\.webp$/,"project: generated from an original prompt, 26 Dec 2026"],
];
const inBuild=shipped(file=>readFileSync(join("public",file)));
const sources=new Map([["models/watertower.glb","https://cdn.cinevva.com/assets/packs/quaternius/zombie-apocalypse-kit/WaterTower.glb"]]);
for(const [,url,file] of readFileSync("scripts/fetch-cc0.mjs","utf8").matchAll(/\["(https:[^"]+)", "([^"]+)"/g)){
  sources.set(normalize(join("models",file)),url);
}
const rows=[];
for(const file of readdirSync("public",{recursive:true}).sort()){
  if(!/\.(glb|jpg|webp|png|mp3|bin)$/.test(file))continue;
  const bytes=readFileSync(join("public",file));
  const source=made.find(([name])=>name.test(file))?.[1] ?? sources.get(file.replace("runtime/","").replace(/^(textures\/.*)\.webp$/,"$1.jpg")) ?? "unresolved";
  const record={file,shipped:inBuild.has(`/${file}`),source,sha256:createHash("sha256").update(bytes).digest("hex"),bytes:bytes.length};
  if(file.endsWith(".glb")){
    const doc=JSON.parse(bytes.subarray(20,20+bytes.readUInt32LE(12)));
    if(doc.asset.copyright)record.licence=doc.asset.copyright;
    record.meshes=doc.meshes?.length??0;
    record.animations=doc.animations?.map(c=>c.name)??[];
    record.invalidJoints=(doc.skins??[]).flatMap(s=>s.joints).filter(i=>!doc.nodes[i]);
    record.missingImages=(doc.images??[]).filter(i=>i.uri&&!i.uri.startsWith("data:")&&!existsSync(join("public",dirname(file),i.uri))).map(i=>i.uri);
  }
  rows.push(record);
}
writeFileSync("assets/manifest.json",JSON.stringify(rows,null,2));
console.log("shipped without a source:",rows.filter(r=>r.shipped&&r.source==="unresolved").map(r=>r.file));
console.log(rows.length,"files",rows.filter(r=>r.invalidJoints?.length||r.missingImages?.length).map(r=>r.file));
