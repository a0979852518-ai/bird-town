/* 左上角:小地圖、時間、日期、天氣。
   地圖先整張畫好(道路、房子、公園、水圳),玩的時候只把附近那一塊轉到「前面朝上」貼出來,每秒 12 次,很省。
   朋友超出範圍時會貼在邊上,所以看得出在哪個方向。日期和天氣見 town/weather.js。 */
window.TownMap=function(E){'use strict';
 const {S,$,put}=E,{floor,min,max,sin,cos,atan2,hypot,PI,round,abs}=Math,clamp=(v,a,b)=>v<a?a:v>b?b:v,Sky=window.TownSky,B=S.BOX,M=46,S1=230,K=2.4,X0=B.x0-M,Z0=B.z0-M,W=(B.x1-B.x0+2*M)*K,H=(B.z1-B.z0+M+S1)*K;
 const COL={land:'#c9cfb6',block:'#d9d6c9',walk:'#eceadf',road:'#8d96a3',big:'#7b8594',house:'#a79c8c',water:'#7db4d6',green:'#96bd7e',wood:'#6f9f62',sand:'#ead9ae',wet:'#cfbb8c',sea:'#5fa3cf',deep:'#4b8dbd',track:'#c98667',court:'#d8b98c'};
 let sheet=null;
 function paper(){
  const c=document.createElement('canvas');c.width=round(W);c.height=round(H);const g=c.getContext('2d'),box=(x0,z0,x1,z1,f)=>{g.fillStyle=f;g.fillRect((x0-X0)*K,(z0-Z0)*K,(x1-x0)*K,(z1-z0)*K)},P=(x,z)=>[(x-X0)*K,(z-Z0)*K],oval=(q,f)=>{g.fillStyle=f;g.beginPath();g.ellipse(...P(q.x,q.z),q.a*K,q.b*K,q.r||0,0,7);g.fill()};
  g.fillStyle=COL.land;g.fillRect(0,0,c.width,c.height);box(B.x0,B.z0,B.x1,B.z1,COL.block);
  const FILL={park:COL.green,forest:COL.wood,wetland:COL.green,farm:'#a9c07a',yard:'#b9cba0',school:'#cbd3b0',temple:'#e0cda6',market:'#dccbb4',estate:'#cfd4be',library:'#cfd4be'};
  for(const a of S.areas){if(FILL[a.t])box(a.x0,a.z0,a.x1,a.z1,FILL[a.t]);if(a.t==='school'&&a.tz)oval({x:a.cx,z:a.tz,a:20,b:32},COL.track),oval({x:a.cx,z:a.tz,a:13.5,b:25.5},COL.green)}
  // 南邊:沙灘和海。海岸線照沙灘的高度一小段一小段找
  const A=S.WATER,Zs=A.z0;box(X0,Zs,X0+W/K,Z0+H/K,COL.sand);const line=(d,f)=>{g.fillStyle=f;g.beginPath();g.moveTo(...P(X0,Z0+H/K));for(let x=X0;x<=X0+W/K+4;x+=4){let z=Zs+8;while(z<Zs+200&&S.sand(x,z)>d)z+=1.5;g.lineTo(...P(x,z))}g.lineTo(...P(X0+W/K,Z0+H/K));g.closePath();g.fill()};line(A.sea+.35,COL.wet);line(A.sea,COL.sea);line(A.sea-2.4,COL.deep);
  box(S.CANAL[0],B.z0-M,S.CANAL[1],A.mouth,COL.water);for(const[x0,x1]of[[S.CANAL[0]-1.7,S.CANAL[0]],[S.CANAL[1],S.CANAL[1]+1.7]])box(x0,Zs,x1,A.mouth,COL.walk);for(const r of S.ramps||[])box(r.x0,r.z-3,r.x1,r.z+12.4,COL.walk);
  for(const q of S.beach?.sets||[]){g.fillStyle=q.c;g.beginPath();g.arc(...P(q.x,q.z),1.3*K,0,7);g.fill()}for(const q of S.beach?.towers||[])box(q.x-1.5,q.z-1.5,q.x+1.5,q.z+1.5,'#d8432f');
  for(const a of S.areas){if(a.pond)oval(a.pond,COL.water);for(const q of a.ponds||[])oval(q,COL.water);if(a.path?.length>1){g.strokeStyle='#e6dcc2';g.lineWidth=2.4*K;g.lineJoin='round';g.beginPath();a.path.forEach((p,i)=>i?g.lineTo(...P(p.x,p.z)):g.moveTo(...P(p.x,p.z)));g.stroke()}}
  for(const s of[1,0])for(const e of S.edges){const w=e.h+(s?S.SW:0),a=e.A,b=e.B,f=s?COL.walk:e.n>1?COL.big:COL.road,m=s?S.SW:0;e.k%2?box(min(a.x,b.x)-(s?a.hv+m:0),a.z-w,max(a.x,b.x)+(s?b.hv+m:0),a.z+w,f):box(a.x-w,min(a.z,b.z)-(s?a.hh+m:0),a.x+w,max(a.z,b.z)+(s?b.hh+m:0),f)}
  g.strokeStyle='#ffffffb0';g.lineWidth=1;g.setLineDash([6,7]);for(const e of S.edges){g.beginPath();g.moveTo(...P(e.A.x+(e.k%2?e.A.hv:0),e.A.z+(e.k%2?0:e.A.hh)));g.lineTo(...P(e.B.x-(e.k%2?e.B.hv:0),e.B.z-(e.k%2?0:e.B.hh)));g.stroke()}g.setLineDash([]);
  for(const s of S.solids)if(s.y1-(s.y0||0)>2.4){const w=.9;box(s.x0+w,s.z0+w,s.x1+w,s.z1+w,'#0002');box(s.x0,s.z0,s.x1,s.z1,COL.house);box(s.x0+.8,s.z0+.8,s.x1-.8,s.z1-.8,'#b8ad9d')}
  g.fillStyle='#4f8a4a90';for(const t of S.trees){g.beginPath();g.arc(...P(t.x,t.z),2.1*(t.s||1)*K,0,7);g.fill()}
  if(S.statue){g.fillStyle='#6f675c';g.beginPath();g.arc(...P(S.statue.x,S.statue.z),4*K,0,7);g.fill()}
  return c}
 // 大一點的地方寫上名字,字永遠是正的
 const LAB={park:'公園',school:'國小',temple:'福雀宮',market:'菜市場',library:'圖書館',forest:'森林',wetland:'生態池',farm:'果園'},SPOT=S.areas.filter(a=>LAB[a.t]).map(a=>({n:LAB[a.t],x:(a.x0+a.x1)/2,z:(a.z0+a.z1)/2}));if(S.beach)for(const x of[-150,-20,190])SPOT.push({n:'沙灘',x,z:S.WATER.z0+26},{n:'海',x:x+40,z:S.WATER.z0+110});
 const TINT=['#ffd23f','#ff8ad1','#7df0c0'],RED='#e2412e',FONT='"Noto Sans TC","PingFang TC","Microsoft JhengHei",sans-serif';
 const cv=$('mm'),g=cv.getContext('2d');let wait=0,R=60,shown='',icon='';
 function draw(){
  sheet=sheet||paper();const me=E.me();if(!me)return;const d=min(2,devicePixelRatio||1),w=cv.clientWidth||180,h=cv.clientHeight||150;if(cv.width!==round(w*d)||cv.height!==round(h*d)){cv.width=round(w*d);cv.height=round(h*d)}
  const to=clamp(52+max(0,me.y)*1.5+me.v*1.4,52,200);R+=(to-R)*.16;const s=min(w,h)/2/R,cx=w/2,cy=h*.56,e=E.cam.matrixWorld.elements,yaw=atan2(-e[8],-e[10]),th=yaw-PI,co=cos(th),si=sin(th),at=(x,z)=>{const a=(x-me.x)*s,b=(z-me.z)*s;return[cx+a*co-b*si,cy+a*si+b*co]};
  g.setTransform(d,0,0,d,0,0);g.fillStyle=COL.land;g.fillRect(0,0,w,h);g.save();g.translate(cx,cy);g.rotate(th);g.scale(s/K,s/K);g.translate(-(me.x-X0)*K,-(me.z-Z0)*K);g.drawImage(sheet,0,0);g.restore();
  const night=E.night?.()||0;if(night>.05){g.fillStyle=`rgba(14,26,60,${(night*.42).toFixed(2)})`;g.fillRect(0,0,w,h)}
  g.textAlign='center';g.textBaseline='middle';g.font=`700 11px ${FONT}`;g.lineJoin='round';for(const q of SPOT){const p=at(q.x,q.z);if(p[0]<16||p[0]>w-16||p[1]<8||p[1]>h-8||hypot(p[0]-cx,p[1]-cy)<22)continue;g.lineWidth=3;g.strokeStyle='#ffffffd8';g.strokeText(q.n,...p);g.fillStyle='#2c3b2c';g.fillText(q.n,...p)}
  const dot=(p,r,f,o='#fff')=>{g.beginPath();g.arc(p[0],p[1],r,0,7);g.fillStyle=f;g.fill();g.lineWidth=1.5;g.strokeStyle=o;g.stroke()},edge=(p,m=8)=>{const x=p[0]-cx,y=p[1]-cy,k=max(1,x>0?x/(w-m-cx):-x/(cx-m),y>0?y/(h-m-cy):-y/(cy-m));return[cx+x/k,cy+y/k,k>1.001]},arrow=(p,a,r,f)=>{g.save();g.translate(p[0],p[1]);g.rotate(a);g.beginPath();g.moveTo(0,-r);g.lineTo(r*.74,r*.8);g.lineTo(0,r*.42);g.lineTo(-r*.74,r*.8);g.closePath();g.fillStyle=f;g.fill();g.lineWidth=1.6;g.strokeStyle='#0b2550';g.stroke();g.restore()};
  for(const p of E.foes())dot(edge(at(p.x,p.z),5),3.6,RED,"#fff"); // 正在打你的人
  for(const b of E.bears()){const p=at(b.x,b.z);if(p[0]>-4&&p[0]<w+4&&p[1]>-4&&p[1]<h+4){dot(p,5.5,b.mood>=2?RED:'#7a4a24');g.fillStyle='#fff';g.font=`900 8px ${FONT}`;g.fillText('熊',p[0],p[1]+.5)}}
  E.mates().forEach((m,i)=>{const p=edge(at(m.x,m.z),9);p[2]?dot(p,5,TINT[i%3],'#0b2550'):arrow(p,yaw-m.a,8,TINT[i%3]);g.font=`900 11px ${FONT}`;const y=p[1]<20?p[1]+14:p[1]-13;g.lineWidth=3;g.strokeStyle='#0b2550';g.strokeText(m.name,clamp(p[0],22,w-22),y);g.fillStyle='#fff';g.fillText(m.name,clamp(p[0],22,w-22),y)});
  arrow([cx,cy],yaw-me.a,9.5,'#fff');
  const n=edge([cx+si*1e3,cy-co*1e3],10);dot(n,7.5,'#0b4a9e');g.fillStyle='#fff';g.font=`900 9.5px ${FONT}`;g.fillText('北',n[0],n[1]+.5)}
 /* ---- 時間、日期、天氣 ---- */
 const L='fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"',CL='<path d="M7 17.5h9.5a3.8 3.8 0 0 0 .5-7.5 5.6 5.6 0 0 0-10.7-1.2A4.4 4.4 0 0 0 7 17.5z"/>',UP='<path d="M7 14h9.5a3.6 3.6 0 0 0 .5-7.1A5.4 5.4 0 0 0 6.6 5.6 4.3 4.3 0 0 0 7 14z"/>',svg=b=>`<svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true" ${L}>${b}</svg>`,
  ICON={sun:svg('<circle cx="12" cy="12" r="4.4"/><path d="M12 2.5v2.4M12 19.1v2.4M2.5 12h2.4M19.1 12h2.4M5.3 5.3 7 7M17 17l1.7 1.7M18.7 5.3 17 7M7 17l-1.7 1.7"/>'),moon:svg('<path d="M19.5 14.6A8 8 0 0 1 9.4 4.5a8 8 0 1 0 10.1 10.1z"/>'),part:svg('<path d="M9 3.2v1.4M3.2 9h1.4M4.9 4.9l1 1M13.1 4.9l-1 1M5.6 9.8A3.6 3.6 0 0 1 12 7"/><path d="M8 19h8.6a3.4 3.4 0 0 0 .4-6.8 5 5 0 0 0-9.5-1A3.9 3.9 0 0 0 8 19z"/>'),night:svg('<path d="M10.5 6.8A5 5 0 0 1 15 3a5 5 0 0 0 5 6.6"/><path d="M8 19h8.6a3.4 3.4 0 0 0 .4-6.8 5 5 0 0 0-9.5-1A3.9 3.9 0 0 0 8 19z"/>'),cloud:svg(CL),rain:svg(UP+'<path d="M8 17l-1 3M12.5 17l-1 3M17 17l-1 3"/>'),storm:svg(UP+'<path d="M12.6 14.5 10 18.4h3.4L11.4 22"/>'),fog:svg('<path d="M4 8h12M8 12h12M4 16h11M18.5 16h1.5M7 20h9"/>')};
 function words(){const T=S.T,w=E.weather.goal,D=Sky.date(T.day),m=floor(T.hour*60+1e-6),n=E.weather.name;put('mT',`${String(floor(m/60)%24).padStart(2,'0')}:${String(m%60).padStart(2,'0')}`);const i=E.weather.icon;if(i!==icon){icon=i;$('mI').innerHTML=ICON[i]}put('mW',`${n} ${round(w.temp)}°`);put('mD',`${D.y}年${D.m}月${D.d}日 週${D.w}`)}
 return{update(dt){if((wait-=dt)>0)return;wait=.08;draw();words()},draw,words,paper:()=>sheet=sheet||paper(),get R(){return R}}
};
