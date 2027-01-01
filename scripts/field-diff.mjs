import {execFileSync} from "node:child_process";
import {readdirSync,writeFileSync} from "node:fs";
const [from="before",to="current"]=process.argv.slice(2);
const root="captures/field/";
const pixels=path=>execFileSync("ffmpeg",["-loglevel","error","-threads","1","-i",path,"-f","rawvideo","-pix_fmt","rgb24","-"],{maxBuffer:4000000});
const report=[];
for(const name of readdirSync(root+from).filter(f=>f.endsWith(".png"))){
  const a=pixels(root+from+"/"+name),b=pixels(root+to+"/"+name);
  if(a.length!==b.length)throw Error(name+" resolution mismatch");
  let sum=0,changed=0;
  for(let i=0;i<a.length;i+=3){
    const d=Math.max(...[0,1,2].map(j=>Math.abs(a[i+j]-b[i+j])));
    sum+=d;
    if(d>12)changed++;
  }
  report.push({name,meanPeakChannelDelta:3*sum/a.length,fractionOver12:3*changed/a.length});
}
writeFileSync(root+from+"-vs-"+to+".json",JSON.stringify(report,null,2));
