/** Shared civil defence stencil on checkpoints and condemned buildings. */
export function quarantine(c: CanvasRenderingContext2D, x: number, y: number, label: string) {
  c.save();
  c.translate(x,y);
  c.fillStyle="#221d1c";
  c.fillRect(0,0,512,160);
  c.fillStyle="#bd321d";
  c.fillRect(5,5,502,150);
  c.fillStyle="#ffdfab";
  c.fillRect(140,12,363,136);
  c.fillStyle="#231c19";
  c.textAlign="center";
  c.font="900 78px sans-serif";
  c.strokeStyle=c.fillStyle;
  c.lineWidth=3;
  c.strokeText(label,321,101,341);
  c.fillText(label,321,101,341);
  for(let i=0;i<16;i++) {
    c.save();
    c.translate(159+i*22,121);
    c.transform(1,0,-.55,1,0,0);
    c.fillRect(0,-8,12,16);
    c.restore();
  }
  c.translate(74,84);
  c.strokeStyle="#ffe6bd";
  c.lineWidth=7;
  c.beginPath();c.arc(0,0,31,0,Math.PI*2);c.stroke();
  for(let i=0;i<3;i++) {
    c.rotate(Math.PI*2/3);
    c.fillStyle="#ffe6bd";
    c.beginPath();c.arc(0,-26,31,0,Math.PI*2);
    c.moveTo(25,-36);c.arc(0,-36,25,0,Math.PI*2,true);c.fill("evenodd");
  }
  c.fillStyle="#be3119";
  c.beginPath();c.arc(0,0,9,0,Math.PI*2);c.fill();
  c.restore();
}
