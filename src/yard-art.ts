import * as THREE from "three";

export function fireMap() {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 128;
  const c = canvas.getContext("2d")!;
  for (let i=0;i<75;i++) {
    const r = i ? Math.random()*48 : 0;
    const x = 64 + r*Math.cos(i*2.4), y = 64 + r*Math.sin(i*2.4);
    const halo = c.createRadialGradient(x,y,0,x,y,i ? 4+Math.random()*12 : 62);
    halo.addColorStop(0,i ? "#ffed81ef" : "#f5431599");
    halo.addColorStop(.3,"#ff6c1599");
    halo.addColorStop(1,"#e71b0000");
    c.fillStyle = halo;
    c.fillRect(0,0,128,128);
  }
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  return map;
}
