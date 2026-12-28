import {readFileSync} from "node:fs";
const css=readFileSync("src/style.css","utf8");
const tokens=Object.fromEntries([...css.matchAll(/--(\w+): (#\w+);/g)].map(([,name,c])=>[name,c]));
function luminance(hex){
  const [r,g,b,a=255]=hex.slice(1).match(/../g).map(s=>parseInt(s,16));
  const linear=n=>{
    const v=(n*a/255+255-a)/255;
    return v<=.04045?v/12.92:((v+.055)/1.055)**2.4;
  };
  return .2126*linear(r)+.7152*linear(g)+.0722*linear(b);
}
const checks=[
  ["health",tokens.ink,".health i"],["identity",tokens.cyan,".identity"],
  ["timer",tokens.ink,".time"],["score",tokens.ink,".score"],
  ["boss",tokens.ink,"#boss"],["help",tokens.cyan,"#hint"],
  ["wave",css.match(/#wave \{ font:.*?color:(#\w+)/)[1],".time"],
];
for(const [name,fg,selector] of checks){
  const rule=css.split("\n").filter(l=>l.startsWith(selector+" {")&&l.includes("background:")).at(-1);
  const colors=rule.split("background:")[1].split(";")[0].match(/#[a-f0-9]{6,8}/gi);
  const backgrounds=name==="health"?colors.slice(-2):colors;
  const contrast=(luminance(fg)+.05)/(Math.max(...backgrounds.map(luminance))+.05);
  console.log(name,contrast.toFixed(2));
  if(contrast<4.5)process.exitCode=1;
}
