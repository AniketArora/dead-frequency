import { DataTexture, LinearFilter, LinearMipmapLinearFilter, RepeatWrapping, type BufferGeometry } from "three";

// A seamless half-metre swatch shared by the sleeves, trousers and load-bearing kit.
function print() {
  const size=256;
  const rgba=new Uint8ClampedArray(size*size*4);
  let seed=903;
  const rand=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
  function layer(n:number) {
    const grid=Float32Array.from({length:n*n},rand);
    const sample=(x:number,y:number)=>grid[(y%n)*n+x%n];
    return (u:number,v:number)=>{
      const x=u*n/size,y=v*n/size,i=Math.floor(x),j=Math.floor(y);
      return (sample(i,j)*(1-x+i)+sample(i+1,j)*(x-i))*(1-y+j)
        +(sample(i,j+1)*(1-x+i)+sample(i+1,j+1)*(x-i))*(y-j);
    };
  }
  const broad=layer(7), islands=layer(17), small=layer(41), grit=layer(97);
  for(let y=0;y<size;y++) for(let x=0;x<size;x++) {
    const noise=rand(), speck=grit(x,y);
    const dye=broad(x,y)*.48+islands(x,y)*.29+small(x,y)*.16+speck*.07;
    const thread=(x%5===0||y%5===0?-.06:0)+.11*(noise-.5);
    const bleach=(speck>.79 && noise>.45 ? .22 : 0)+thread;
    const light=dye<.365?.33:dye<.452?.59:dye<.577?.84:dye<.695?.97:.55;
    const value=255*(light+bleach);
    const i=4*(y*size+x);
    rgba[i]=value*(dye>.55?1.09:.94);
    rgba[i+1]=value;
    rgba[i+2]=value*(dye>.55?.81:.97);
    rgba[i+3]=255;
  }
  const tile=new DataTexture(new Uint8Array(rgba.buffer),size,size);
  tile.wrapS=tile.wrapT=RepeatWrapping;
  tile.magFilter=LinearFilter;
  tile.minFilter=LinearMipmapLinearFilter;
  tile.generateMipmaps=true;
  tile.needsUpdate=true;
  return tile;
}
export const ripstop=print();

// Project in local metres before the fittings follow the skeleton. The same
// print crosses a pocket and its flap without starting over at each seam.
export function cutFabric(geometry:BufferGeometry) {
  const {position:p,uv}=geometry.attributes;
  for(let i=0;i<p.count;i++){
    const x=p.getX(i),y=p.getY(i),z=p.getZ(i);
    uv.setXY(i,2*(x+.74*z),2*(y-.52*z+.13*x));
  }
  geometry.userData.fabric=true;
  return geometry;
}
