import { builds } from "./physique";
import { CanvasTexture, Color, type Texture } from "three";

/** The trooper atlas separates warm skin islands from the olive cloth and brown hardware. */
export function uniformMap(source: Texture, dye: number, id:string) {
  const skin=new Color(builds[id].skin).convertLinearToSRGB().toArray();
  const canvas=document.createElement("canvas");
  const image=source.image as ImageBitmap;
  canvas.width=image.width;
  canvas.height=image.height;
  const ctx=canvas.getContext("2d",{willReadFrequently:true})!;
  ctx.drawImage(image,0,0);
  const pixels=ctx.getImageData(0,0,canvas.width,canvas.height);
  const rgb=new Color(dye).convertLinearToSRGB().toArray();
  const data=pixels.data;
  for(let i=0;i<data.length;i+=4) {
    const r=data[i],g=data[i+1],b=data[i+2];
    if(r>125 && r>g+12 && g>b && g>80) {
      const light=(r+g+b)/595;
      for(let k=0;k<3;k++) data[i+k]=255*skin[k]*light;
      continue;
    }
    if(dye===0x3f4a30) continue;
    const weight=Math.min(1,(g-b)/11,(g-r+8)/10);
    if(weight<=0) continue;
    const light=(r+g+b)/3;
    for(let k=0;k<3;k++) data[i+k]+=weight*(light*(.27+rgb[k]*1.65)-data[i+k]);
  }
  ctx.putImageData(pixels,0,0);
  const map=new CanvasTexture(canvas);
  map.flipY=source.flipY;
  map.colorSpace=source.colorSpace;
  map.wrapS=source.wrapS;
  map.wrapT=source.wrapT;
  return map;
}
