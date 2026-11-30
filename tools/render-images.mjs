// يولّد صوراً مرندرة واقعية للأقسام والواجهة (بدون أشخاص) → src/site/img/*.jpg
// يُستخدم لأن الصور الحقيقية غير مرفقة؛ استبدلها بصور فعلية بنفس الأسماء متى توفرت.
import { createRequire } from 'node:module';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const OUT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../src/site/img');
fs.mkdirSync(OUT, { recursive: true });

const LIB = String.raw`
const rnd=(()=>{let s=7;return()=>{s=(s*16807)%2147483647;return (s-1)/2147483646}})();
function cv(w,h){const c=document.createElement('canvas');c.width=w;c.height=h;return c}
function hex(h){h=h.replace('#','');return[parseInt(h.slice(0,2),16),parseInt(h.slice(2,4),16),parseInt(h.slice(4,6),16)]}
function noise(c,amt,mono=true){const x=c.getContext('2d'),d=x.getImageData(0,0,c.width,c.height),p=d.data;for(let i=0;i<p.length;i+=4){const n=(rnd()-.5)*amt;p[i]+=n;p[i+1]+=mono?n:(rnd()-.5)*amt;p[i+2]+=mono?n:(rnd()-.5)*amt}x.putImageData(d,0,0);return c}
function pile(c,color,dens=0.9,len=2){const x=c.getContext('2d');const [r,g,b]=hex(color);const n=c.width*c.height*dens/6;for(let i=0;i<n;i++){const X=rnd()*c.width,Y=rnd()*c.height,k=(rnd()-.5)*46;x.fillStyle='rgba('+(r+k|0)+','+(g+k|0)+','+(b+k|0)+','+(.35+rnd()*.5)+')';x.fillRect(X,Y,len*(.6+rnd()),len*(.6+rnd()))}return c}
function plain(w,h,color){const c=cv(w,h),x=c.getContext('2d');x.fillStyle=color;x.fillRect(0,0,w,h);pile(c,color,1.6,1.6);noise(c,14);return c}
function medallion(w,h,base,ink,acc,gold){const c=cv(w,h),x=c.getContext('2d');x.fillStyle=base;x.fillRect(0,0,w,h);
 const bw=Math.min(w,h)*.075;
 x.fillStyle=ink;x.fillRect(0,0,w,bw);x.fillRect(0,h-bw,w,bw);x.fillRect(0,0,bw,h);x.fillRect(w-bw,0,bw,h);
 x.strokeStyle=gold;x.lineWidth=2;for(const k of [.15,.85,1.15,1.45]){x.strokeRect(bw*k,bw*k,w-bw*2*k,h-bw*2*k)}
 const vine=(len,horiz,off)=>{for(let i=bw;i<len-bw;i+=bw*.9){const a=horiz?[i,off]:[off,i];x.fillStyle=acc;x.beginPath();x.ellipse(a[0],a[1],bw*.2,bw*.1,horiz?0:Math.PI/2,0,7);x.fill();x.fillStyle=gold;x.beginPath();x.arc(a[0]+(horiz?bw*.45:0),a[1]+(horiz?0:bw*.45),bw*.06,0,7);x.fill()}};
 vine(w,true,bw*.5);vine(w,true,h-bw*.5);vine(h,false,bw*.5);vine(h,false,w-bw*.5);
 const f=bw*1.6;x.globalAlpha=.55;for(let y=f;y<h-f;y+=bw*.8)for(let X=f+((y/(bw*.8))%2?bw*.4:0);X<w-f;X+=bw*.8){x.fillStyle=((X+y)|0)%3?acc:ink;x.beginPath();x.moveTo(X,y-bw*.12);x.lineTo(X+bw*.08,y);x.lineTo(X,y+bw*.12);x.lineTo(X-bw*.08,y);x.fill()}x.globalAlpha=1;
 const cx=w/2,cy=h/2,R=Math.min(w,h)*.24;
 x.fillStyle=base;x.beginPath();x.ellipse(cx,cy,R*1.25,R*1.05,0,0,7);x.fill();x.strokeStyle=gold;x.lineWidth=2;x.stroke();
 for(let k=0;k<5;k++){x.save();x.translate(cx,cy);const n=[32,24,16,12,8][k];const rr=R*(1-k*.17);for(let i=0;i<n;i++){x.rotate(Math.PI*2/n);x.fillStyle=[ink,acc,ink,gold,acc][k];x.beginPath();x.ellipse(rr*.78,0,rr*.16,rr*.045,0,0,7);x.fill()}x.restore();x.strokeStyle=gold;x.lineWidth=1.2;x.beginPath();x.arc(cx,cy,rr*.6,0,7);x.stroke()}
 x.fillStyle=gold;x.beginPath();x.arc(cx,cy,R*.08,0,7);x.fill();
 for(const [qx,qy,a] of [[bw,bw,0],[w-bw,bw,1],[bw,h-bw,3],[w-bw,h-bw,2]]){x.save();x.translate(qx,qy);x.rotate(a*Math.PI/2);for(let i=0;i<7;i++){x.fillStyle=i%2?gold:ink;x.beginPath();x.arc(0,0,R*.62-i*R*.07,0,Math.PI/2);x.lineTo(0,0);x.fill()}x.restore()}
 pile(c,base,1.1,1.3);noise(c,18);return c}
function modern(w,h,base,lines){const c=cv(w,h),x=c.getContext('2d');x.fillStyle=base;x.fillRect(0,0,w,h);x.lineWidth=w/90;for(let i=-h;i<w+h;i+=w/9){x.strokeStyle=lines[(i/(w/9)|0+20)%lines.length];x.beginPath();for(let y=0;y<=h;y+=8){const X=i+Math.sin(y/90+i)*30+y*.35;y?x.lineTo(X,y):x.moveTo(X,y)}x.stroke()}pile(c,base,1.2,1.6);noise(c,18);return c}
function wood(w,h,herring){const c=cv(w,h),x=c.getContext('2d');x.fillStyle='#8a5b36';x.fillRect(0,0,w,h);const pw=herring?60:110,pl=herring?300:900;
 const plank=(X,Y,W,H,rot)=>{x.save();x.translate(X,Y);x.rotate(rot);const tone=170+rnd()*45;const g=x.createLinearGradient(0,0,0,H);g.addColorStop(0,'rgb('+(tone)+','+(tone*.68|0)+','+(tone*.42|0)+')');g.addColorStop(1,'rgb('+(tone-18)+','+((tone-18)*.66|0)+','+((tone-18)*.4|0)+')');x.fillStyle=g;x.fillRect(0,0,W,H);x.strokeStyle='rgba(60,35,15,.25)';x.lineWidth=1;for(let i=0;i<14;i++){x.beginPath();const yy=rnd()*H;for(let xx=0;xx<=W;xx+=10){const v=yy+Math.sin(xx/40+i)*3;xx?x.lineTo(xx,v):x.moveTo(xx,v)}x.stroke()}x.strokeStyle='rgba(40,22,10,.6)';x.lineWidth=2;x.strokeRect(0,0,W,H);x.restore()};
 if(herring){for(let r=-4;r<h/pw+8;r++)for(let k=-4;k<w/pw+8;k++){const X=k*pw*2+r*0,Y=r*pw*2-k*pw*2;plank(X+pw,Y,pl/2,pw,Math.PI/4);plank(X+pw,Y,pl/2,pw,-Math.PI/4+Math.PI/2)}}
 else{for(let y=0;y<h;y+=pw)for(let X=-(rnd()*pl);X<w;X+=pl)plank(X,y,pl,pw,0)}
 noise(c,10);return c}
function vinylHerring(w,h){const c=cv(w,h),x=c.getContext('2d');x.fillStyle='#b48c62';x.fillRect(0,0,w,h);const W=56,L=280;
 for(let col=-2;col<w/(L*.7)+3;col++)for(let row=-6;row<h/W+6;row++){const left=(row+col)%2===0;x.save();const X=col*L*.707*1.0,Y=row*W*1.414;x.translate(X,Y);x.rotate(left?Math.PI/4:-Math.PI/4);const t=150+rnd()*60;const g=x.createLinearGradient(0,0,L,0);g.addColorStop(0,'rgb('+t+','+(t*.72|0)+','+(t*.5|0)+')');g.addColorStop(1,'rgb('+(t-20)+','+((t-20)*.7|0)+','+((t-20)*.48|0)+')');x.fillStyle=g;x.fillRect(0,0,L,W);x.strokeStyle='rgba(70,45,20,.22)';for(let i=0;i<9;i++){x.beginPath();const yy=rnd()*W;x.moveTo(0,yy);for(let xx=0;xx<L;xx+=12)x.lineTo(xx,yy+Math.sin(xx/30+i)*2);x.stroke()}x.strokeStyle='rgba(50,30,12,.55)';x.lineWidth=1.5;x.strokeRect(0,0,L,W);x.restore()}
 noise(c,9);return c}
function grass(w,h){const c=cv(w,h),x=c.getContext('2d');const g=x.createLinearGradient(0,0,0,h);g.addColorStop(0,'#3f7a2a');g.addColorStop(1,'#2a5a1c');x.fillStyle=g;x.fillRect(0,0,w,h);
 for(let i=0;i<w*h/7;i++){const X=rnd()*w,Y=rnd()*h,L=6+rnd()*14,a=-Math.PI/2+(rnd()-.5)*1.2;const t=rnd();x.strokeStyle='rgba('+(50+t*80|0)+','+(110+t*90|0)+','+(30+t*40|0)+','+(.55+rnd()*.45)+')';x.lineWidth=.8+rnd()*1.1;x.beginPath();x.moveTo(X,Y);x.quadraticCurveTo(X+Math.cos(a)*L*.5+(rnd()-.5)*4,Y+Math.sin(a)*L*.5,X+Math.cos(a)*L,Y+Math.sin(a)*L);x.stroke()}
 noise(c,8,false);return c}
function tiles(w,h,a,b){const c=cv(w,h),x=c.getContext('2d');const s=Math.round(w/6);for(let r=0;r<h/s+1;r++)for(let k=0;k<w/s+1;k++){const t=cv(s,s),tx=t.getContext('2d');const col=(r+k)%3===0?b:a;tx.fillStyle=col;tx.fillRect(0,0,s,s);tx.save();if((r+k)%2){tx.translate(s,0);tx.rotate(Math.PI/2)}tx.strokeStyle='rgba(0,0,0,.08)';tx.lineWidth=2;for(let i=0;i<s;i+=5){tx.beginPath();tx.moveTo(0,i);tx.lineTo(s,i);tx.stroke()}tx.restore();pile(t,col,1.4,1.5);x.drawImage(t,k*s,r*s);x.strokeStyle='rgba(0,0,0,.25)';x.lineWidth=1.5;x.strokeRect(k*s,r*s,s,s)}noise(c,12);return c}
function mosque(w,h){const c=cv(w,h),x=c.getContext('2d');x.fillStyle='#8f1d22';x.fillRect(0,0,w,h);const rowH=h/5,aw=w/9;
 for(let r=0;r<6;r++){const Y=r*rowH;x.fillStyle='#d8b35a';x.fillRect(0,Y,w,rowH*.06);
  for(let k=0;k<10;k++){const X=k*aw;x.fillStyle='#a8272c';x.fillRect(X+aw*.08,Y+rowH*.14,aw*.84,rowH*.8);x.fillStyle='#173f2b';x.beginPath();x.moveTo(X+aw*.15,Y+rowH*.9);x.lineTo(X+aw*.15,Y+rowH*.45);x.quadraticCurveTo(X+aw*.5,Y+rowH*.05,X+aw*.85,Y+rowH*.45);x.lineTo(X+aw*.85,Y+rowH*.9);x.closePath();x.fill();x.strokeStyle='#d8b35a';x.lineWidth=3;x.stroke();x.fillStyle='#d8b35a';x.beginPath();x.arc(X+aw*.5,Y+rowH*.55,aw*.07,0,7);x.fill()}}
 pile(c,'#8f1d22',.8,1.5);noise(c,20);return c}
function felt(w,h){const c=cv(w,h),x=c.getContext('2d');x.fillStyle='#6f7f86';x.fillRect(0,0,w,h);for(let i=0;i<w*h/3;i++){const t=rnd();x.fillStyle='rgba('+(90+t*60|0)+','+(110+t*50|0)+','+(120+t*40|0)+',.5)';x.beginPath();x.arc(rnd()*w,rnd()*h,.6+rnd()*2.2,0,7);x.fill()}noise(c,16,false);return c}
function hotelCarpet(w,h){const c=cv(w,h),x=c.getContext('2d');x.fillStyle='#24384a';x.fillRect(0,0,w,h);const s=w/8;for(let r=0;r<h/s+1;r++)for(let k=0;k<9;k++){x.save();x.translate(k*s+s/2,r*s+s/2);x.strokeStyle='#c8a45d';x.lineWidth=3;x.beginPath();for(let i=0;i<4;i++){x.rotate(Math.PI/2);x.moveTo(0,0);x.quadraticCurveTo(s*.3,s*.1,s*.35,s*.35)}x.stroke();x.fillStyle='#7a2f3a';x.beginPath();x.arc(0,0,s*.08,0,7);x.fill();x.restore()}pile(c,'#24384a',1,1.5);noise(c,18);return c}
function url(c){return 'url('+c.toDataURL('image/jpeg',.9)+')'}
`;

const scene = (bodyJs, w, h) => `<!doctype html><html><head><style>html,body{margin:0;width:${w}px;height:${h}px;overflow:hidden;background:#000}
.s{position:absolute;inset:0;perspective:1100px;overflow:hidden}.wall{position:absolute;left:0;right:0;top:0}.floor{position:absolute;left:-60%;width:220%;transform-origin:50% 0;background-size:cover}
.v{position:absolute;inset:0;background:radial-gradient(ellipse at 50% 40%,transparent 45%,rgba(0,0,0,.45) 100%);pointer-events:none}
.light{position:absolute;inset:0;background:linear-gradient(115deg,rgba(255,246,225,.35),transparent 45%,rgba(0,0,0,.12));mix-blend-mode:soft-light;pointer-events:none}</style></head>
<body><div class="s" id="s"></div><script>${LIB};${bodyJs}</script></body></html>`;

// مشهد أرضية بمنظور + جدار
const room = (tex, wall, horizon, rot = 62, rug = null) => `
const s=document.getElementById('s');const W=innerWidth,H=innerHeight;
s.innerHTML='<div class="wall" style="height:${horizon}%;background:${wall}"></div><div class="floor" id="f" style="top:${horizon}%;height:${(100 - horizon) * 3.2}%;transform:rotateX(${rot}deg)"></div><div style="position:absolute;left:0;right:0;top:calc(${horizon}% - 2.2%);height:2.4%;background:linear-gradient(#fbf9f4,#e9e3d8);box-shadow:0 3px 6px rgba(0,0,0,.18)"></div><div style="position:absolute;left:0;right:0;top:${horizon}%;bottom:0;background:linear-gradient(rgba(0,0,0,.28),transparent 22%,transparent 70%,rgba(0,0,0,.25))"></div><div style="position:absolute;left:8%;top:${horizon + 8}%;width:38%;height:60%;background:linear-gradient(100deg,rgba(255,250,235,.0),rgba(255,248,228,.22),rgba(255,250,235,0));transform:skewX(-28deg);filter:blur(18px)"></div><div class="light"></div><div class="v"></div>';
const f=document.getElementById('f');f.style.backgroundImage=url(${tex});f.style.backgroundSize='${rug ? '900px 900px' : '1400px 1400px'}';
${rug ? `const r=document.createElement('div');r.style.cssText='position:absolute;left:36%;width:28%;top:4%;height:16%;box-shadow:0 18px 26px rgba(0,0,0,.4);background-size:100% 100%';r.style.backgroundImage=url(${rug});f.appendChild(r);` : ''}
`;
const flat = (tex, light = true) => `const s=document.getElementById('s');s.innerHTML='<div style="position:absolute;inset:0" id="t"></div>${light ? '<div class=light></div><div class=v></div>' : ''}';document.getElementById('t').style.background=url(${tex})+' center/cover';`;
const WALL = 'linear-gradient(#efe9de,#e2d8c6)';
const IMGS = {
  'hero-1': [1920, 1080, room('medallion(1400,1400,"#f0e6d2","#2f4a3a","#9b4a3b","#b8963e")', 'linear-gradient(#f3eee5,#e5dccb)', 22, 58)],
  'hero-2': [1920, 1080, room('mosque(1400,1400)', 'linear-gradient(#f6f2e8,#e9e1cd)', 22, 60)],
  'hero-3': [1920, 1080, room('hotelCarpet(1400,1400)', 'linear-gradient(#e8e1d4,#d3c6b0)', 24, 64)],
  plain: [1200, 900, room('plain(1400,1400,"#cdbb9a")', WALL, 30, 60)],
  patterned: [1200, 900, room('medallion(1400,1400,"#7a2f34","#1f2f45","#d9c08b","#e8cf8f")', WALL, 30, 60)],
  rugs: [1200, 900, room('wood(1400,1400,false)', 'linear-gradient(#f1ece3,#ddd2bf)', 32, 62, 'medallion(1000,1400,"#e9dcc2","#24364f","#8b3a3a","#b8963e")')],
  vinyl: [1200, 900, room('wood(1400,1400,false)', WALL, 30, 62)],
  grass: [1200, 900, flat('grass(1200,900)')],
  tiles: [1200, 900, room('tiles(1400,1400,"#5b6670","#3e4850")', 'linear-gradient(#eceff1,#d6dbde)', 30, 60)],
  mosque: [1200, 900, room('mosque(1400,1400)', 'linear-gradient(#f6f2e8,#e9e1cd)', 30, 64)],
  projects: [1200, 900, room('hotelCarpet(1400,1400)', 'linear-gradient(#e8e1d4,#d3c6b0)', 34, 68)],
  underlay: [1200, 900, `const s=document.getElementById('s');s.innerHTML='<div id=a style="position:absolute;inset:0"></div><div id=b style="position:absolute;left:0;right:0;top:58%;bottom:0;box-shadow:0 -14px 30px rgba(0,0,0,.35)"></div><div style="position:absolute;left:0;right:0;top:56%;height:3%;background:linear-gradient(#e9edf0,#9aa3a8,#d4d9dc);box-shadow:0 4px 10px rgba(0,0,0,.35)"></div><div class=light></div><div class=v></div>';document.getElementById('a').style.background=url(felt(1200,900));document.getElementById('b').style.background=url(plain(1200,600,"#bfae8e"));`],
  about: [1200, 900, room('plain(1400,1400,"#a9a294")', 'linear-gradient(#f2eee6,#e3dbcd)', 36, 62, 'modern(1000,1400,"#e6e0d4",["#2f4a3a","#b8963e","#8a8f86"])')]
};
const browser = await chromium.launch();
for (const [name, [w, h, js]] of Object.entries(IMGS)) {
  const p = await browser.newPage({ viewport: { width: w, height: h }, deviceScaleFactor: 1 });
  await p.setContent(scene(js, w, h)); await p.waitForTimeout(200);
  await p.screenshot({ path: path.join(OUT, name + '.jpg'), type: 'jpeg', quality: 78 });
  await p.close(); console.log('✔', name);
}
await browser.close();
