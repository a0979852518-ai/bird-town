/* 地面的細節:柏油、草地、地磚的貼圖,挖池塘,路面上的透明貼圖(人孔蓋、水溝蓋、裂縫、補丁、油漬、落葉),還有草叢。都是程式現畫的。 */
window.TownGround=(function(){'use strict';
const {sin,cos,PI,floor,min,max,abs,hypot,round,random}=Math,clamp=(v,a=0,b=1)=>v<a?a:v>b?b:v;
const seq=s=>()=>{s=Math.imul(s^s>>>15,s|1);s^=s+Math.imul(s^s>>>7,s|61);return((s^s>>>14)>>>0)/4294967296}; // 每台電腦都一樣的亂數
const sheet=(w,h,f)=>{const c=document.createElement('canvas');c.width=w;c.height=h;f(c.getContext('2d'),w,h);return c};
function textures(L){
 const THREE=window.THREE,N=512,r=seq(91),pic=(c,rep=1)=>{const t=new THREE.CanvasTexture(c);if(rep)t.wrapS=t.wrapT=THREE.RepeatWrapping;t.anisotropy=8;return t};
 // 柏油:細石子。草地:一撮一撮的短草。1 格 4 公尺
 const fine=L.fbm(N,96,3,5),big=L.fbm(N,4,5,9),wrapDraw=(g,x,y,m,f)=>{for(const a of[0,-N,N])for(const b of[0,-N,N])if(x+a>-m&&x+a<N+m&&y+b>-m&&y+b<N+m){g.save();g.translate(x+a,y+b);f(g);g.restore()}};
 const road=sheet(N,N,g=>{g.fillStyle='#8c8c8c';g.fillRect(0,0,N,N);for(let i=0;i<9000;i++){const v=round(90+r()*120),s=.8+r()*1.9;g.fillStyle=`rgba(${v},${v},${v},.75)`;g.beginPath();g.ellipse(r()*N,r()*N,s,s*(.6+r()*.4),r()*3,0,6.3);g.fill()}}),
  turf=sheet(N,N,g=>{g.fillStyle='#6f6f6f';g.fillRect(0,0,N,N);g.lineCap='round';for(let i=0;i<17000;i++){const x=r()*N,y=r()*N,a=r()*PI*2,l=2.5+r()*5.5,v=round(82+i/17000*46+r()*74),w=.8+r()*1.1;wrapDraw(g,x,y,18,g=>{g.strokeStyle=`rgb(${v},${v},${v})`;g.lineWidth=w;g.beginPath();g.moveTo(0,0);g.quadraticCurveTo(cos(a)*l*.5,sin(a)*l*.5,cos(a+.4)*l,sin(a+.4)*l);g.stroke()})}});
 const hr=L.heightOf(road),ht=L.heightOf(turf);for(let i=0;i<hr.length;i++)hr[i]=hr[i]*.6+fine[i]*.6;
 const nr=L.normalOf(hr,N,1.5).image.data,nt=L.normalOf(ht,N,1.5).image.data,d=new Uint8Array(N*N*4),e=new Uint8Array(N*N*4);let ma=0,mb=0;for(let i=0;i<N*N;i++){ma+=hr[i];mb+=ht[i]}ma/=N*N;mb/=N*N;
 for(let y=0;y<N;y++)for(let x=0;x<N;x++){const i=y*N+x,o=((N-1-y)*N+x)*4;d[o]=clamp(.76+(hr[i]-ma)*.62)*255;d[o+1]=clamp(.76+(ht[i]-mb)*.7)*255;d[o+2]=clamp((big[i]/.97-.5)*1.7+.5)*255;d[o+3]=255;e[o]=nr[o];e[o+1]=nr[o+1];e[o+2]=nt[o];e[o+3]=nt[o+1]} // 平均 0.76,著色器再除回來
 L.U.uSoil.value=L.data(d,N);L.U.uSoilN.value=L.data(e,N);
 // 地磚:和以前一樣的排法,多了溝縫和磨損
 const T=seq(17),cut=[];for(let j=0;j<8;j++)for(let i=0;i<5;i++)cut.push([T(),T(),T()]);
 const brick=(g,k)=>{for(let j=0;j<8;j++)for(let i=0;i<5;i++){const q=cut[j*5+i%4],x=i*128-(j%2)*64,y=j*64;k(g,x,y,q)}};
 const tile=sheet(N,N,g=>{g.fillStyle='#fff';g.fillRect(0,0,N,N);brick(g,(g,x,y,q)=>{g.fillStyle=`rgba(90,50,30,${q[0]*.15})`;g.fillRect(x,y,128,64)});for(let i=0;i<5200;i++){const v=r()<.6?60:255;g.fillStyle=`rgba(${v},${v},${v},${r()*.09})`;const s=1+r()*3;g.fillRect(r()*N,r()*N,s,s)}g.strokeStyle='#0004';g.lineWidth=4;brick(g,(g,x,y)=>g.strokeRect(x,y,128,64))}),
  high=sheet(N,N,g=>{g.fillStyle='#999';g.fillRect(0,0,N,N);brick(g,(g,x,y,q)=>{const v=round(140+q[1]*34);g.fillStyle=`rgb(${v},${v},${v})`;g.fillRect(x,y,128,64)});for(let i=0;i<5000;i++){const v=round(110+r()*90);g.fillStyle=`rgba(${v},${v},${v},.35)`;g.fillRect(r()*N,r()*N,2,2)}for(const[w,c]of[[9,'#8a8a8a'],[5,'#4a4a4a']]){g.strokeStyle=c;g.lineWidth=w;brick(g,(g,x,y)=>g.strokeRect(x,y,128,64))}});
 // 站牌的玻璃:透明,上下有磨砂帶,中間貼一張公車路線圖
 const pane=sheet(512,256,(g,w,h)=>{g.clearRect(0,0,w,h);g.fillStyle='rgba(196,222,226,.2)';g.fillRect(0,0,w,h);g.fillStyle='rgba(238,246,246,.72)';g.fillRect(0,0,w,26);g.fillRect(0,h-34,w,34);for(let i=0;i<26;i++)g.fillRect(i*20,h-58,12,8);
  g.fillStyle='rgba(250,250,246,.97)';g.fillRect(170,48,172,136);g.fillStyle='#0b4a9e';g.fillRect(170,48,172,22);g.lineWidth=5;[['#d8432f',96],['#2f8f5a',120],['#e3a93a',146]].forEach(([c,y])=>{g.strokeStyle=c;g.beginPath();g.moveTo(184,y);g.lineTo(230,y+(y>120?-10:8));g.lineTo(328,y);g.stroke();g.fillStyle='#fff';for(let k=0;k<4;k++){g.beginPath();g.arc(196+k*38,y+(k===1?(y>120?-7:6):1),4,0,7);g.fill()}});
  for(let i=0;i<40;i++){g.fillStyle=`rgba(255,255,255,${r()*.1})`;g.beginPath();g.ellipse(r()*w,r()*h,8+r()*30,3+r()*8,r()*3,0,7);g.fill()}});
 return{tile:pic(tile),tileN:L.normalOf(L.heightOf(high),N,1.7),pane:pic(pane,0)}}

/* 在地面上挖一個凸多邊形的洞:把蓋到洞的三角形切開,留下洞外面的部分 */
function punch(g,P,y0,y1){
 const n=P.length,c=[0,0];let X0=1e9,X1=-1e9,Z0=1e9,Z1=-1e9;for(const p of P){c[0]+=p[0]/n;c[1]+=p[1]/n;X0=min(X0,p[0]);X1=max(X1,p[0]);Z0=min(Z0,p[1]);Z1=max(Z1,p[1])}
 const E=P.map((a,i)=>{const b=P[(i+1)%n];let x=b[1]-a[1],z=a[0]-b[0];if((c[0]-a[0])*x+(c[1]-a[1])*z>0){x=-x;z=-z}return[x,z,a[0]*x+a[1]*z]}),I=[],Y=k=>g.p[k*3+1];
 const get=k=>({p:g.p.slice(k*3,k*3+3),n:g.n.slice(k*3,k*3+3),c:g.c.slice(k*3,k*3+3),u:g.u.slice(k*2,k*2+2),s:g.s.slice(k*4,k*4+4)}),mixv=(a,b,t)=>{const m=(x,y)=>x.map((v,i)=>v+(y[i]-v)*t);return{p:m(a.p,b.p),n:a.n,c:m(a.c,b.c),u:m(a.u,b.u),s:a.s}},add=v=>{const k=g.p.length/3;g.p.push(...v.p);g.n.push(...v.n);g.c.push(...v.c);g.u.push(...v.u);g.s.push(...v.s);return k};
 let hit=0;for(let q=0;q<g.i.length;q+=3){const t=[g.i[q],g.i[q+1],g.i[q+2]],xs=t.map(k=>g.p[k*3]),zs=t.map(k=>g.p[k*3+2]);
  if(t.some(k=>Y(k)<y0||Y(k)>y1)||max(...xs)<=X0||min(...xs)>=X1||max(...zs)<=Z0||min(...zs)>=Z1||max(...t.map(Y))-min(...t.map(Y))>.01){I.push(...t);continue}
  let rest=t.map(get);const out=[];for(const e of E){const D=rest.map(v=>v.p[0]*e[0]+v.p[2]*e[1]-e[2]),a=[],b=[];for(let i=0;i<rest.length;i++){const j=(i+1)%rest.length,v=rest[i],d=D[i],f=D[j];(d>0?b:a).push(v);if(d>0!==f>0){const w=mixv(v,rest[j],d/(d-f));a.push(w);b.push(w)}}if(b.length>2)out.push(b);rest=a;if(rest.length<3)break}
  if(rest.length<3){I.push(...t);continue}hit++;for(const o of out){const k=o.map(add);for(let i=1;i<k.length-1;i++)I.push(k[0],k[i],k[i+1])}}
 g.i=I;return hit}

/* 從畫出來的地面讀回「這裡最上面是什麼」:草叢只長在綠色的地方,不會長在步道、水裡、牆邊 */
function survey(CH,B){
 const C=.5,x0=B.x0-10,z0=B.z0-10,W=floor((B.x1-B.x0+20)/C),H=floor((B.z1-B.z0+20)/C),top=new Float32Array(W*H).fill(-9),ok=new Uint8Array(W*H);
 for(const[key,g]of CH){if(key.startsWith('mark')||key.startsWith('glass'))continue;for(let q=0;q<g.i.length;q+=3){const a=g.i[q]*3,b=g.i[q+1]*3,c=g.i[q+2]*3,p=g.p,lo=min(p[a+1],p[b+1],p[c+1]),hi=max(p[a+1],p[b+1],p[c+1]);if(lo>.6||hi<.1)continue;const X=[p[a],p[b],p[c]],Z=[p[a+2],p[b+2],p[c+2]],flat=hi-lo<.02&&hi<.3;
   const i0=max(0,floor((min(...X)-x0)/C)),i1=min(W-1,floor((max(...X)-x0)/C)),j0=max(0,floor((min(...Z)-z0)/C)),j1=min(H-1,floor((max(...Z)-z0)/C));if(i1<i0||j1<j0)continue;
   if(!flat){if(hi>.3)for(let i=i0;i<=i1;i++)for(let j=j0;j<=j1;j++){top[j*W+i]=9;ok[j*W+i]=0}continue}
   const green=g.c[a+1]-max(g.c[a],g.c[a+2])>.05?1:0,D=(Z[1]-Z[2])*(X[0]-X[2])+(X[2]-X[1])*(Z[0]-Z[2]);if(abs(D)<1e-9)continue;
   for(let j=j0;j<=j1;j++)for(let i=i0;i<=i1;i++){const x=x0+(i+.5)*C,z=z0+(j+.5)*C,u=((Z[1]-Z[2])*(x-X[2])+(X[2]-X[1])*(z-Z[2]))/D,v=((Z[2]-Z[0])*(x-X[2])+(X[0]-X[2])*(z-Z[2]))/D;if(u<-1e-6||v<-1e-6||u+v>1.000001)continue;const k=j*W+i;if(hi>=top[k]){top[k]=hi;ok[k]=green}}}}
 const look=(x,z)=>{const i=floor((x-x0)/C),j=floor((z-z0)/C);if(i<1||j<1||i>W-2||j>H-2)return null;const k=j*W+i;return ok[k]&&ok[k-1]&&ok[k+1]&&ok[k-W]&&ok[k+W]?top[k]:null};
 look.top=(x,z)=>{const i=floor((x-x0)/C),j=floor((z-z0)/C);return i<0||j<0||i>=W||j>=H?-9:top[j*W+i]};return look}

/* 草叢:三片交叉的透明貼圖 */
function grass(E){
 const {THREE,S,L,at,inst,put,chunk,C}=E,r=seq(4242),T=sheet(256,256,(g,w,h)=>{g.fillStyle='#5f8a34';g.fillRect(0,0,w,h);for(let i=0;i<54;i++){const x=w*(.06+.88*r()),l=h*(.35+.62*r())*(1-abs(x/w-.5)*.7),b=(x-w/2)*.45+(r()-.5)*50,k=5+r()*6,q=['#86b04c','#6d9a3c','#9cc060','#587f30','#a9c56a'][r()*5|0];g.fillStyle=q;g.beginPath();g.moveTo(x-k/2,h);g.quadraticCurveTo(x+b*.25-k*.4,h-l*.6,x+b,h-l);g.quadraticCurveTo(x+b*.25+k*.5,h-l*.6,x+k/2,h);g.fill()}});
 // 透明度另外存一張,邊緣才不會有黑框
 const r2=seq(4242),A=sheet(256,256,(g,w,h)=>{g.fillStyle='#000';g.fillRect(0,0,w,h);g.fillStyle='#fff';for(let i=0;i<54;i++){const x=w*(.06+.88*r2()),l=h*(.35+.62*r2())*(1-abs(x/w-.5)*.7),b=(x-w/2)*.45+(r2()-.5)*50,k=5+r2()*6;r2();g.beginPath();g.moveTo(x-k/2,h);g.quadraticCurveTo(x+b*.25-k*.4,h-l*.6,x+b,h-l);g.quadraticCurveTo(x+b*.25+k*.5,h-l*.6,x+k/2,h);g.fill()}});
 const tx=c=>{const t=new THREE.CanvasTexture(c);t.anisotropy=4;return t},m=L.lit({map:tx(T),alphaMap:tx(A),alphaTest:.4,alphaToCoverage:true,side:THREE.DoubleSide,vertexColors:true,roughness:.8},{LEAF:1,MATTE:1,CUT:256,GRASS:44});
 const g=new E.Geo,w=.34,h=.24,up=[0,1,0];for(let i=0;i<3;i++){const a=i*PI/3+.2,x=cos(a)*w,z=sin(a)*w,k=g.p.length/3,d=C(0xb9c79a),t=C(0xffffff);g.v([-x,-.02,-z],up,d,0,0);g.v([x,-.02,z],up,d,1,0);g.v([x,h,z],up,t,1,1);g.v([-x,h,-z],up,t,0,1);g.i.push(k,k+1,k+2,k,k+2,k+3)}
 const P=[];for(const a of S.areas){const f={park:1,forest:1.15,wetland:1.2,estate:.7,yard:.8,library:.6,school:.42}[a.t];if(!f)continue;const n=min(9000,(a.x1-a.x0)*(a.z1-a.z0)*1.5|0);for(let i=0;i<n;i++){const x=a.x0+r()*(a.x1-a.x0),z=a.z0+r()*(a.z1-a.z0),y=at(x,z),s=f*(.55+r()*.75),q=r();if(y!==null&&(a.t!=='school'||q<.6))P.push([x,y,z,q*6.283,s])}}
 for(const[x0,x1]of[[43.5,S.CANAL[0]-3.2],[S.CANAL[1]+3.2,90.5]])for(let i=0;i<4200;i++){const x=x0+r()*(x1-x0),z=S.BOX.z0+r()*(S.BOX.z1-S.BOX.z0),y=at(x,z),q=r(),s=.6+r()*.7;if(y!==null)P.push([x,y,z,q*6.283,s])}
 if(!P.length)return[];const o=inst(g.build(),P.length,m,0),c=C(0);P.forEach(([x,y,z,a,s],i)=>{put(o,i,x,y,z,a,s*1.05,s,s*1.05);o.setColorAt(i,c.setHSL(.24+.035*sin(x*.11+z*.07)+.012*sin(a*7),.42+.1*sin(a*3),.62+.09*sin(a*5+x)))});o.receiveShadow=true;return chunk(o,18,44)}

/* 路面上的透明貼圖。圖集 4×2 格 */
function decals(E){
 const {THREE,S,L,scene,at}=E,r=seq(777),K=256,cell=(g,i,f)=>{g.save();g.translate(i%4*K,(i>>2)*K);g.beginPath();g.rect(0,0,K,K);g.clip();f(g);g.restore()},jag=(g,x,y,a,l,w,s)=>{const q=seq(s);g.lineWidth=w;g.beginPath();g.moveTo(x,y);const B=[];while(l>0){a+=(q()-.5)*.9;x+=cos(a)*14;y+=sin(a)*14;l-=14;g.lineTo(x,y);if(q()<.2&&w>1.4)B.push([x,y,a+(q()<.5?1:-1)*.9,l*.45,w*.6,s*3+l|0])}g.stroke();for(const b of B)jag(g,...b)};
 const lid=(g,a,b,c)=>{g.fillStyle=a;g.beginPath();g.arc(128,128,112,0,7);g.fill();g.fillStyle=b;g.beginPath();g.arc(128,128,100,0,7);g.fill();g.fillStyle=c;for(let y=-5;y<=5;y++)for(let x=-5;x<=5;x++){const u=128+x*17+(y&1)*8.5,v=128+y*17;if(hypot(u-128,v-128)<84){g.beginPath();g.ellipse(u,v,6,3,(x+y)&1?.8:-.8,0,7);g.fill()}}},
  grate=(g,a,b)=>{g.fillStyle=a;g.fillRect(6,70,244,116);g.fillStyle=b;for(let i=0;i<14;i++)g.fillRect(17+i*16.2,82,8,92)};
 const seedL=k=>{const q=seq(50+k);return Array.from({length:k?46:70},()=>[128+(q()-.5)*228*q(),128+(q()-.5)*228,q()*7,7+q()*8,q()])};
 const paint=(mode)=>sheet(1024,512,(g)=>{ // mode 0:顏色和透明度、1:粗糙度(綠)和金屬(藍)
  if(mode){g.fillStyle='#00d000';g.fillRect(0,0,1024,512);cell(g,0,g=>lid(g,'#006ec8','#0084dc','#0048dc'));cell(g,1,g=>grate(g,'#0070d0','#00e000'));cell(g,5,g=>{g.fillStyle='#003800';g.fillRect(0,0,K,K)});return}
  cell(g,0,g=>lid(g,'#3b3d40','#55585b','#74777a'));cell(g,1,g=>grate(g,'#5a5e60','#0c0d0e'));
  cell(g,2,g=>{g.strokeStyle='rgba(24,25,28,.8)';jag(g,10,60,.35,300,3.4,5);jag(g,250,190,2.9,190,2.4,9)});cell(g,3,g=>{g.strokeStyle='rgba(24,25,28,.75)';jag(g,128,250,-1.5,260,3,31);jag(g,20,128,.1,200,2.2,77)});
  cell(g,4,g=>{g.fillStyle='rgba(52,55,60,.82)';g.fillRect(14,40,228,176);g.strokeStyle='rgba(20,21,24,.9)';g.lineWidth=5;g.strokeRect(14,40,228,176);for(let i=0;i<900;i++){const v=40+r()*60|0;g.fillStyle=`rgba(${v},${v},${v+3},.5)`;g.fillRect(16+r()*224,42+r()*172,2,2)}});
  cell(g,5,g=>{for(const[x,y,R,a]of[[120,130,92,.5],[160,110,50,.35],[84,160,40,.3]]){const q=g.createRadialGradient(x,y,2,x,y,R);q.addColorStop(0,`rgba(18,18,22,${a})`);q.addColorStop(.6,`rgba(18,18,22,${a*.55})`);q.addColorStop(1,'rgba(18,18,22,0)');g.fillStyle=q;g.fillRect(0,0,K,K)}});
  for(const k of[0,1])cell(g,6+k,g=>{for(const[x,y,a,s,t]of seedL(k)){g.save();g.translate(x,y);g.rotate(a);g.fillStyle=['#a8743a','#c79a4a','#8c5a2c','#b9a653','#7f8a3c'][t*5|0];g.beginPath();g.moveTo(-s,0);g.quadraticCurveTo(0,-s*.62,s,0);g.quadraticCurveTo(0,s*.62,-s,0);g.fill();g.strokeStyle='rgba(60,36,16,.55)';g.lineWidth=1;g.beginPath();g.moveTo(-s,0);g.lineTo(s*1.25,0);g.stroke();g.restore()}})});
 const tx=c=>{const t=new THREE.CanvasTexture(c);t.anisotropy=8;return t},rm=tx(paint(1)),m=L.lit({map:tx(paint(0)),roughnessMap:rm,metalnessMap:rm,roughness:1,metalness:1,transparent:true,depthWrite:false,vertexColors:true,polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-2},{GROUND:1});
 const G=new Map,W=E.C(0xffffff),lay=(i,x,z,y,sx,sz,a)=>{const k=floor(x/110)+'|'+floor(z/110);let g=G.get(k);if(!g)G.set(k,g=new E.Geo);const c=cos(a),s=sin(a),p=(u,v)=>[x+u*sx*c+v*sz*s,y,z-u*sx*s+v*sz*c],e=.004,u0=i%4/4+e,u1=(i%4+1)/4-e,v0=1-((i>>2)+1)/2+e,v1=1-(i>>2)/2-e;g.quad(p(-.5,.5),p(.5,.5),p(.5,-.5),p(-.5,-.5),W,[u0,v0,u1,v1])};
 let n=0;for(const e of S.edges){const v=e.k===2,A=e.A,B=e.B,s=v?A.z+A.hh+9:A.x+A.hv+9,t=v?B.z-B.hh-9:B.x-B.hv-9,o=v?A.x:A.z,P=(p,q)=>v?[o+q,p]:[p,o+q],turn=v?PI/2:0;if(t<s)continue;
  for(let p=s+r()*12;p<t;p+=26+r()*18){const[x,z]=P(p,(r()<.5?-1:1)*e.h*(.4+r()*.2));lay(0,x,z,.006,.78,.78,r()*7);n++}
  for(const q of[-1,1])for(let p=s+r()*8;p<t;p+=13+r()*6){const[x,z]=P(p,q*(e.h-.3));lay(1,x,z,.006,1.05,1.05,turn);n++}
  for(let p=s;p<t;p+=9+r()*13){const k=r(),[x,z]=P(p,(r()*2-1)*(e.h-1.6));if(k<.42)lay(2+(r()<.5?1:0),x,z,.005,2.6+r()*1.8,2.6+r()*1.8,r()*7);else if(k<.62)lay(4,x,z,.005,2.2+r()*2.4,1.5+r()*1.6,turn);else lay(5,x,z,.005,1.2+r()*1.3,1.2+r()*1.3,r()*7);n++}}
 for(const t of S.trees){if(t.sp>3||r()<.35)continue;const x=t.x+(r()-.5)*2.4,z=t.z+(r()-.5)*2.4,q=[[0,0],[1.1,0],[-1.1,0],[0,1.1],[0,-1.1]].map(([a,b])=>at.top(x+a,z+b));if(q.some(y=>y<.1||y>.3||abs(y-q[0])>.012))continue;lay(6+(r()<.5?1:0),x,z,q[0]+.008,2.3,2.3,r()*7);n++}
 const out=[];for(const g of G.values()){const o=new THREE.Mesh(g.build(),m);o.receiveShadow=true;o.matrixAutoUpdate=false;o.renderOrder=.5;scene.add(o);out.push(o)}out.n=n;return out}
return{textures,punch,survey,grass,decals}})();
