/* 居民的身體和反應。
   平常:走路、站著,整批用 InstancedMesh 畫。
   有事發生時,那個人換成「有肌肉的骨架」:軀幹是彈簧(前傾、側彎、扭轉、蹲),手是有慣性的質點,手腳用兩節 IK 接上去,所以甩動時手會跟著飛。
   貓抓在身上:每 1/120 秒算一次貓所在位置的加速度,那就是爪子要出的力;超過抓得住的力、或抓到沒力,就以當下的速度被甩出去。
   只有正在反應的人才會跑這些計算。 */
window.TownPeople=function(E){'use strict';
 const {S,THREE,Geo,C,inst,put,leg}=E,{sin,cos,hypot,abs,min,max,atan2,sqrt,exp,PI,sign}=Math;
 const clamp=(v,a=0,b=1)=>v<a?a:v>b?b:v,mix=(a,b,t)=>a+(b-a)*t,smooth=(a,b,x)=>{x=clamp((x-a)/(b-a));return x*x*(3-2*x)},damp=(a,b,k,h)=>a+(b-a)*(1-exp(-k*h)),wrap=a=>atan2(sin(a),cos(a)),rnd=(a=0,b=1)=>a+Math.random()*(b-a);
 const add=(a,b,k=1)=>[a[0]+b[0]*k,a[1]+b[1]*k,a[2]+b[2]*k],sub=(a,b)=>[a[0]-b[0],a[1]-b[1],a[2]-b[2]],dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2],cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]],len=a=>hypot(a[0],a[1],a[2]),unit=a=>{const l=len(a)||1;return[a[0]/l,a[1]/l,a[2]/l]},lerp=(a,b,t)=>[mix(a[0],b[0],t),mix(a[1],b[1],t),mix(a[2],b[2],t)];
 const qm=(a,b)=>[a[3]*b[0]+a[0]*b[3]+a[1]*b[2]-a[2]*b[1],a[3]*b[1]-a[0]*b[2]+a[1]*b[3]+a[2]*b[0],a[3]*b[2]+a[0]*b[1]-a[1]*b[0]+a[2]*b[3],a[3]*b[3]-a[0]*b[0]-a[1]*b[1]-a[2]*b[2]],qx=a=>[sin(a/2),0,0,cos(a/2)],qy=a=>[0,sin(a/2),0,cos(a/2)],qz=a=>[0,0,sin(a/2),cos(a/2)],inv=q=>[-q[0],-q[1],-q[2],q[3]],rot=(q,v)=>{const[x,y,z,w]=q,a=2*(y*v[2]-z*v[1]),b=2*(z*v[0]-x*v[2]),c=2*(x*v[1]-y*v[0]);return[v[0]+w*a+y*c-z*b,v[1]+w*b+z*a-x*c,v[2]+w*c+x*b-y*a]},spin=v=>{const l=len(v);if(l<1e-6)return[0,0,0,1];const s=sin(l/2)/l;return[v[0]*s,v[1]*s,v[2]*s,cos(l/2)]};
 const H=1/120,G=9.8,HIP=.82,NECK=.6,SH=[.27,.55],ARM=[.27,.25],LEG=[.42,.4]; // 髖、脖子、肩膀、手臂、腿(模型單位,再乘身高)
 const tall=p=>p.kid?.92:1.1,base=p=>p.on?0:.18;
 /* ---- 模型:每個零件的原點就是關節 ---- */
 const WH=C(0xffffff),SKIN=C(0xe8b894),HAIR=C(0x2a211d),mk=f=>{const g=new Geo;f(g);return g.build()};
 const bodyG=mk(g=>g.frus(0,0,0,.34,.24,.46,.27,.6,WH,{bot:1})),headG=mk(g=>{g.frus(0,0,0,.13,.13,.13,.13,.07,SKIN);g.frus(0,.06,.01,.22,.23,.25,.25,.18,SKIN,{bot:1});g.frus(0,.19,-.014,.28,.302,.22,.22,.16,HAIR,{bot:1});g.frus(0,.04,-.12,.26,.07,.27,.08,.2,HAIR,{bot:1})}),
  upG=mk(g=>g.frus(0,-.28,0,.11,.13,.13,.15,.3,WH,{bot:1})),foreG=mk(g=>{g.frus(0,-.21,0,.08,.09,.1,.11,.22,SKIN,{bot:1});g.frus(0,-.31,0,.07,.09,.08,.1,.1,SKIN,{bot:1})}),
  thighG=mk(g=>g.frus(0,-.43,0,.15,.17,.17,.2,.45,WH,{bot:1})),shinG=mk(g=>{g.frus(0,-.4,0,.13,.15,.15,.17,.42,WH);g.frus(0,-.4,.05,.14,.27,.13,.2,.09,C(0x444))});
 // 表情:平常、驚訝、嫌惡、生氣。用幾片薄薄的方塊拼成
 const face=k=>mk(g=>{const Z=.142,D=C(0x1d1816),W=C(0xfaf7f0),R=C(0x7a2c28),L=C(0xb0705c),q=(a,b,c,d,col,z=0)=>g.quad([a[0],a[1],Z+z],[b[0],b[1],Z+z],[c[0],c[1],Z+z],[d[0],d[1],Z+z],col),box=(x,y,w,h,col,z)=>q([x-w/2,y-h/2],[x+w/2,y-h/2],[x+w/2,y+h/2],[x-w/2,y+h/2],col,z),bar=(x0,y0,x1,y1,t,col)=>q([x0,y0-t/2],[x1,y1-t/2],[x1,y1+t/2],[x0,y0+t/2],col);
  for(const s of[-1,1]){const x=.055*s,o=(a,b,c,d,t,col)=>s>0?bar(a,b,c,d,t,col):bar(-c,d,-a,b,t,col);
   if(k===0){box(x,.142,.022,.032,D);o(.032,.178,.078,.176,.009,HAIR)}
   if(k===1){box(x,.146,.05,.056,W);box(x,.146,.02,.026,D,.002);o(.03,.196,.08,.203,.01,HAIR)}
   if(k===2){o(.034,.136,.078,.146,.011,D);o(.028,.158,.08,.178,.012,HAIR)}
   if(k===3){box(x,.138,.034,.026,W);box(x-.004*s,.137,.018,.024,D,.002);o(.02,.155,.08,.184,.014,HAIR)}}
  if(k===0)box(0,.088,.05,.008,L);if(k===1){q([-.014,.062],[.014,.062],[.026,.09],[-.026,.09],R);q([-.026,.09],[.026,.09],[.014,.114],[-.014,.114],R)}
  if(k===2){bar(-.042,.076,-.014,.094,.011,R);bar(-.014,.094,.014,.09,.011,R);bar(.014,.09,.044,.072,.011,R);q([-.012,.062],[.012,.062],[.013,.087],[-.012,.09],C(0xd9707a),.002)}
  if(k===3){q([-.036,.07],[.036,.07],[.03,.102],[-.03,.102],R);box(0,.095,.056,.012,W,.002)}});
 const np=S.peds.length,mB=inst(bodyG,np),mH=inst(headG,np),mU=inst(upG,np*2),mA=inst(foreG,np*2),mT=inst(thighG,np*2),mS=inst(shinG,np*2),mF=[0,1,2,3].map(k=>inst(face(k),k?24:np,undefined,0)),all=[mB,mH,mU,mA,mT,mS];
 const shirt=[0xe05a47,0xf2c14e,0x3f7fb0,0xf6f3ec,0x6fa56a,0xd98aa0,0x5c5f86,0x2f8f8a,0xe88f4a,0xbfc4c9].map(C),pant=[0x3a4256,0x5a5148,0x2b2d33,0x7a8794,0x8a7a62].map(C),tint=S.peds.map(p=>[p.kid?C(0xffd84a):shirt[p.c1*10|0],p.kid?C(0x2f4d7a):pant[p.c2*5|0],p.role==='elder'?C(0xffffff):C(0xf2e8e0)]);
 for(const o of all){o.setColorAt(0,WH);o.instanceColor.setUsage(THREE.DynamicDrawUsage)}for(const o of mF)for(let i=0;i<o.instanceMatrix.count;i++)o.setColorAt(i,WH);for(const o of[...all,...mF])o.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
 const set=(o,i,p,q,k)=>{const m=o.instanceMatrix.array,e=i*16,[x,y,z,w]=q;m[e]=k*(1-2*(y*y+z*z));m[e+1]=k*2*(x*y+z*w);m[e+2]=k*2*(x*z-y*w);m[e+3]=0;m[e+4]=k*2*(x*y-z*w);m[e+5]=k*(1-2*(x*x+z*z));m[e+6]=k*2*(y*z+x*w);m[e+7]=0;m[e+8]=k*2*(x*z+y*w);m[e+9]=k*2*(y*z-x*w);m[e+10]=k*(1-2*(x*x+y*y));m[e+11]=0;m[e+12]=p[0];m[e+13]=p[1];m[e+14]=p[2];m[e+15]=1};
 // 一節骨頭:從 a 指向 b,正面大致朝 f
 const bone=(o,i,a,b,f,k)=>{const Y=unit(sub(a,b));let X=cross(Y,f);X=len(X)<1e-3?[1,0,0]:unit(X);const Z=cross(X,Y),m=o.instanceMatrix.array,e=i*16;for(let j=0;j<3;j++){m[e+j]=X[j]*k;m[e+4+j]=Y[j]*k;m[e+8+j]=Z[j]*k;m[e+12+j]=a[j]}m[e+3]=m[e+7]=m[e+11]=0;m[e+15]=1};
 // 兩節 IK:回傳中間關節和實際碰得到的末端
 const reach=(a,t,l1,l2,hint)=>{let d=sub(t,a),l=len(d)||1e-6;const L=clamp(l,abs(l1-l2)+.02,(l1+l2)*.998);d=d.map(v=>v/l);const x=(l1*l1-l2*l2+L*L)/(2*L),y=sqrt(max(0,l1*l1-x*x));let n=add(hint,d,-dot(hint,d));n=len(n)<1e-3?[0,0,1]:unit(n);return[add(add(a,d,x),n,y),add(a,d,L)]};

 /* ---- 現在的姿勢:軀幹、頭在哪裡、朝哪裡 ---- */
 function frame(p){
  const r=p.r,k=tall(p);if(r?.F)return r.F;
  const w=p.gw||0,q=qy(p.a),P=[p.x,base(p)+HIP*k+abs(cos(p.ph))*.04*w,p.z],N=[p.x,P[1]+NECK*k,p.z];return{P,q,N,h:p.hy||p.hp?qm(q,qm(qy(p.hy||0),qx(p.hp||0))):q,k}}
 function pose(p,r){
  const k=tall(p),[ln,rl,tw,cr]=r.x,pel=qy(p.a+tw*.28),q=qm(qm(qy(p.a),qx(ln)),qm(qz(rl),qy(tw))),P=[p.x,base(p)+(HIP-cr)*k,p.z],N=add(P,rot(q,[0,NECK*k,0])),h=qm(q,qm(qm(qy(r.h[0]),qx(r.h[1])),qz(r.h[2])));return r.F={P,q,N,h,k,pel}}
 const world=(F,v)=>add(F.P,rot(F.q,v.map(x=>x*F.k))),local=(F,w)=>rot(inv(F.q),sub(w,F.P)).map(x=>x/F.k),crown=F=>add(F.N,rot(F.h,[0,.36*F.k,0])),eyes=F=>add(F.N,rot(F.h,[0,.14*F.k,.13*F.k]));
 /* 軀幹表面:圓角的方柱。th 是繞身體的角度(0 是胸前、PI 是背後),y 從髖部算起 */
 const skin=(th,y)=>{const u=clamp(y/.6),w=y<0?.17:mix(.175,.235,u),d=y<0?.115:mix(.125,.14,u),s=sin(th),c=cos(th),R=(abs(s/w)**4+abs(c/d)**4)**-.25,x=R*s,z=R*c;return{p:[x,y,z],n:unit([sign(x)*abs(x)**3/w**4,0,sign(z)*abs(z)**3/d**4])}};

 /* ---- 聲音:鋸齒波過三個共振峰,聽起來像人喊了一聲 ---- */
 const VOWEL={ah:[[820,1300,2700],[760,1200,2600]],ugh:[[620,1080,2500],[430,1180,2450]],eh:[[560,1750,2600],[520,1600,2500]],hn:[[380,1000,2400],[340,900,2300]]},CRY={wah:['ah',.42,[1.15,2,1.25],.5],yell:['ah',.3,[1.5,1.75,1.1],.42],eww:['ugh',.75,[1.25,.95,.62],.42],hey:['eh',.3,[1.1,1.45,.95],.38],hm:['hn',.17,[1,1.2,.8],.28]};
 function voice(p,name){
  const s=E.sound?.(),c=s?.ctx,e=E.ear?.();if(!c||!s.on||s.quiet||!e)return;const l=hypot(p.x-e[0],1.6-e[1],p.z-e[2]);if(l>38)return;
  const[v,T,f,g]=CRY[name],t=c.currentTime+.01,girl=p.c3<.5,f0=(p.kid?285:p.role==='elder'?(girl?185:118):girl?218:132)*(.92+p.c2*.16),o=c.createOscillator(),n=c.createBufferSource(),a=c.createGain(),ng=c.createGain();
  o.type='sawtooth';o.frequency.setValueAtTime(f0*f[0],t);o.frequency.exponentialRampToValueAtTime(f0*f[1],t+T*.3);o.frequency.exponentialRampToValueAtTime(f0*f[2],t+T);n.buffer=s.noise;ng.gain.value=name==='eww'?.35:.12;n.connect(ng);
  const vol=g*(1-l/38)**1.7+.0002;a.gain.setValueAtTime(.0001,t);a.gain.exponentialRampToValueAtTime(vol,t+.035);a.gain.setValueAtTime(vol,t+T*.55);a.gain.exponentialRampToValueAtTime(.0001,t+T);
  const k=(p.kid?1.25:girl?1.12:1);VOWEL[v][0].forEach((F,i)=>{const b=c.createBiquadFilter(),m=c.createGain();b.type='bandpass';b.Q.value=7+i*2;b.frequency.setValueAtTime(F*k,t);b.frequency.linearRampToValueAtTime(VOWEL[v][1][i]*k,t+T);m.gain.value=[1,.6,.22][i];o.connect(b);ng.connect(b);b.connect(m);m.connect(a)});a.connect(s.out);o.start(t);o.stop(t+T+.03);n.start(t,Math.random(),T+.03)}
 const thump=(at,g=.2)=>{const s=E.sound?.(),e=E.ear?.();if(!s?.ctx||!s.on||s.quiet||!e)return;const l=hypot(at[0]-e[0],at[1]-e[1],at[2]-e[2]);if(l<25)s.puff(420,.09,g*(1-l/25)**2+.0003,.8,.5)};

 /* ---- 開始、結束反應 ---- */
 const busy=new Set,heads=new Set;let now=0;
 function wake(p){
  if(p.r)return p.r;const F=frame(p),k=F.k,q=qy(p.a),w=(p.gw||0)*sin(p.ph)*.55,r=p.r={kind:'',t:0,x:[0,0,0,0],v:[0,0,0,0],to:[0,0,0,0],h:[p.hy||0,p.hp||0,0],look:null,s:[0,0],o:[p.x,p.z],yv:0,face:1,said:{},amp:0,ph:rnd(0,6),bt:0,on:false,job:[0,0],F:null,hands:[],feet:[],
   vigor:p.role==='elder'?.72:p.kid?.95:1,rate:rnd(.9,1.12)};
  for(const[i,e]of[[0,1],[1,-1]]){const fw=-sin(w*e)*.8*k,f=add([p.x,base(p),p.z],rot(q,[.1*e*k,0,fw]));r.feet.push({p:f,a:f,b:f,u:1});r.hands.push({p:world(F,[.29*e,.03,sin(w*e)*.25]),v:[0,0,0],to:[0,0,0],w:16})}
  p.busy=true;p.mv=0;p.look=null;busy.add(p);pose(p,r);return r}
 function go(p,kind){const r=wake(p);r.kind=kind;r.t=0;r.said={};r.job=[0,0];return r}
 const once=(r,n)=>r.said[n]?false:(r.said[n]=true);
 function end(p,rush){p.hy=p.r.h[0];p.hp=p.r.h[1];p.r=null;p.busy=false;p.gw=0;p.ph=0;p.want=p.a;p.rush=rush;busy.delete(p);heads.add(p)}
 // 旁邊的人轉頭看
 function gather(p,at,R=9){for(const o of S.peds){if(o===p||o.busy||o.st==='in'||hypot(o.x-p.x,o.z-p.z)>R||Math.random()<.15)continue;o.look={at,wait:rnd(.15,.7),t:rnd(1.8,3.6)};heads.add(o)}}

 /* ---- 貓抓上來、放開 ---- */
 const near=(x,z,R)=>S.peds.find(p=>p.st!=='in'&&hypot(p.x-x,p.z-z)<R);
 // 空中的貓碰到誰了。wish 是玩家按的方向
 function touch(c,v,wish,dive){
  for(const p of S.peds){if(p.st==='in'||abs(p.x-c[0])>.7||abs(p.z-c[2])>.7||p.r?.g||p.shy>now)continue;const F=frame(p),l=local(F,c);if(l[1]<-.62||l[1]>.72)continue;const th=atan2(l[0],l[2]),s=skin(th,l[1]),d=(hypot(l[0],l[2])-hypot(s.p[0],s.p[2]))*F.k;if(d>.17)continue;
   const to=unit([p.x-c[0],0,p.z-c[2]]),toward=wish&&dot(wish,to)>.2,above=l[1]>.5&&d<.05;if(!(toward||dive&&dot(v,to)>0||above))continue;return grab(p,th,l[1],v)}return null}
 function grab(p,th,y,v){
  const wary=p.wary>now,F=frame(p),r=go(p,'cat'),hit=rot(inv(qy(p.a)),v),g=r.g={ped:p,th,y:clamp(y,-.3,.46),grip:clamp(1-max(0,len(v)-6)*.05,.5,1),f:[0,0,0],fv:[0,0,0],age:0,lost:null,last:null,vel:[0,0,0],acc:[0,0,0],slip:0,need:0};
  r.wary=wary;r.v[0]+=clamp(hit[2]*.42,-3.4,3.4);r.v[1]-=clamp(hit[0]*.42,-3.4,3.4);r.v[2]+=clamp(hit[0]*cos(th)-hit[2]*sin(th),-6,6)*.35;r.s=[clamp(v[0]*.12,-1.3,1.3),clamp(v[2]*.12,-1.3,1.3)];r.on=false;r.bt=0;r.dir=Math.random()<.5?-1:1;
  place(g);gather(p,()=>g.p);thump(g.p,.3);return g}
 // 貓現在該在哪裡:p 是身體底下的點、n 是表面朝外、t 是沿著身體往上,f 是被甩歪的角度
 function place(g){const F=g.ped.r?.F||frame(g.ped),s=skin(g.th,g.y),p=world(F,s.p),n=rot(F.q,s.n),u=rot(F.q,[0,1,0]),t=unit(add(u,n,-dot(u,n)));g.p=p;g.n=n;g.t=t;return g}
 function release(g,v){const p=g.ped,r=p.r;if(!r||r.g!==g)return;r.g=null;p.shy=now+.9;p.wary=now+60;if(v){const h=rot(inv(qy(p.a)),v);r.v[0]-=h[2]*.3;r.v[1]+=h[0]*.3}go(p,'after')}
 // 腳掌要貼在衣服上的哪裡;離太遠就是抓不到
 function foot(g,w){const F=g.ped.r?.F;if(!F)return null;const l=local(F,w),s=skin(atan2(l[0],l[2]),clamp(l[1],-.5,.6)),d=sub(world(F,s.p),w);return len(d)>(g.grip<.55?.13:.24)?null:d}
 function clinging(p,r,h){ // 爪子要出多少力
  const g=r.g;g.age+=h;place(g);const at0=(th,y)=>{const q=skin(th,y);return world(r.F,add(q.p,q.n,.09))},c=at0(g.th,g.y);if(g.last&&(g.y!==g.y0||g.th!==g.th0))g.last=add(g.last,sub(c,at0(g.th0,g.y0)));g.y0=g.y;g.th0=g.th;if(!g.last){g.last=c;return} // 貓自己爬動的位移不算,只看人甩了多少
  const v=sub(c,g.last).map(x=>x/h);if(g.age>.03)g.acc=g.acc.map((x,i)=>damp(x,(v[i]-g.vel[i])/h,60,h));g.vel=v;g.last=c;
  const a=[g.acc[0],g.acc[1]+G,g.acc[2]],an=dot(a,g.n),at=len(add(a,g.n,-an)),need=g.need=hypot(max(0,-an)*1.15,at*.8),cap=58*g.grip;
  g.grip=clamp(g.grip+h*(need<14?.05:-.03-.5*max(0,need/52-.3)**1.4));
  // 身體跟著甩:以前腳為支點的擺。抓得越鬆擺得越大
  const R=rot(spin(g.f),add(g.t.map(x=>-x*.13),g.n,.09)),tq=cross(R,a.map(x=>-x)),K=mix(45,420,g.grip);for(let i=0;i<3;i++){g.fv[i]+=(tq[i]/.035-K*g.f[i]-2*.32*sqrt(K)*g.fv[i])*h;g.f[i]+=g.fv[i]*h}const fl=len(g.f);if(fl>1.1)for(let i=0;i<3;i++){g.f[i]*=1.1/fl;g.fv[i]*=.8}
  if(dot(R,g.n)<.05){const o=cross(g.n,unit(add(R,g.n,-dot(R,g.n)))),k=dot(g.fv,o);if(k>0)for(let i=0;i<3;i++)g.fv[i]-=o[i]*k;for(let i=0;i<3;i++)g.f[i]*=.985} // 不會甩進人的身體裡
  if(need>cap){g.slip+=h;const s=add(a,g.n,-an),k=rot(inv(r.F.q),s);g.y=clamp(g.y-k[1]*h*.012,-.3,.46);g.th-=(k[0]*cos(g.th)-k[2]*sin(g.th))*h*.03}else g.slip=max(0,g.slip-h*.5);
  // 爪子一根一根滑開,通常在甩得最快的那一刻整隻飛出去
  if(g.slip>.1&&hypot(v[0],v[2])>2.3||g.slip>.4||g.grip<.1){const w=add(v,cross(g.fv,R));w[0]+=g.n[0]*1.1;w[2]+=g.n[2]*1.1;const l=hypot(w[0],w[2]),m=min(1,7/l);const o={v:[w[0]*m,clamp(w[1],-1,3.5)+.6,w[2]*m],p:add(g.p,g.n,.14),ped:p};release(g);g.lost=o;r.threw=true;voice(p,'hey')}}

 /* ---- 每一種反應要怎麼動(只決定目標,真正的動作由彈簧和慣性算出來) ---- */
 const T=(r,ln,rl,tw,cr)=>{r.to[0]=ln;r.to[1]=rl;r.to[2]=tw;r.to[3]=cr},hand=(r,i,p,w=16)=>{r.hands[i].to=p;r.hands[i].w=w},rest=(F,i)=>world(F,[i?-.29:.29,.03,.02]);
 const ACT={
  cat(p,r,h){
   const g=r.g,F=r.F,t=r.t,t1=r.wary?.38:.8,back=cos(g.th)<0,cat=add(g.p,g.n,.11);r.look=add(cat,g.t,.1);
   if(t<.24){r.face=1;if(once(r,'a'))voice(p,'wah');T(r,back?.1:-.1,0,0,.09);for(const i of[0,1])hand(r,i,world(F,[(i?-1:1)*.42,.5,.22]),20);return}
   if(t<t1){r.face=1;T(r,back?.05:-.16,-.08*sin(g.th),0,.06);for(const i of[0,1])hand(r,i,world(F,[(i?-1:1)*.4,.42,.28]),14);return}
   // 甩一陣、停一下看看甩掉沒,再甩
   if((r.bt-=h)<=0){r.on=!r.on;r.bt=r.on?rnd(1.1,1.9):rnd(.28,.5);if(r.on){r.dir=Math.random()<.35?-r.dir:r.dir;voice(p,Math.random()<.5?'yell':'hey')}else if(Math.random()<.5)voice(p,'hm')}
   const hard=1+clamp((t-4)*.09,0,.55),f=(p.kid?2.45:2.05)*r.rate*mix(.85,1,r.vigor);r.amp=damp(r.amp,r.on?1:.12,r.on?6:9,h);r.ph+=h*2*PI*f;r.face=r.on?3:1;
   const A=.82*r.vigor*hard*r.amp,s=sin(r.ph);T(r,(back?.34:-.1)+.13*r.amp*sin(r.ph*2+.6),.16*r.amp*sin(r.ph+.9),A*s,.11+.05*r.amp*sin(r.ph*2)*hard);
   r.yv=damp(r.yv,(back?r.dir*1.5:r.dir*.5)*(.3+.7*r.amp)*r.vigor,3,h);
   // 手:一隻去撥貓,另一隻被甩開
   const side=sin(g.th),n0=abs(side)>.35?(side>0?0:1):-1;for(const i of[0,1]){const e=i?-1:1;r.job[i]-=h;if(r.job[i]<-.12&&(n0<0||n0===i)&&r.job[1-i]<.2&&t>t1+.25){r.job[i]=.52;r.hit=false}
    if(r.job[i]>0){const u=1-r.job[i]/.52,lat=rot(F.q,[e,0,0]),to=add(add(add(cat,lat,mix(.3,-.22,smooth(.25,.95,u))),g.n,mix(.12,.02,smooth(0,.5,u))),g.t,.05*sin(u*PI));hand(r,i,to,30);const H0=r.hands[i];if(!r.hit&&len(sub(H0.p,cat))<.19){r.hit=true;const hv=H0.v,kick=cross(add(g.t.map(x=>-x*.1),g.n,.1),hv);for(let j=0;j<3;j++)g.fv[j]+=clamp(kick[j]*9,-7,7);g.grip-=.055*r.vigor;thump(cat,.22)}}
    else hand(r,i,world(F,[e*(.36+.1*r.amp),.3+.12*sin(r.ph+i*PI),.12]),13)}},
  after(p,r,h){ // 貓離開了:往後縮、看著貓、拍拍衣服
   const F=r.F,t=r.t,c=E.cat?.();r.amp=0;r.yv=damp(r.yv,0,8,h);r.look=c&&hypot(c[0]-p.x,c[2]-p.z)<9?[c[0],c[1]+.2,c[2]]:null;r.face=t<.5?1:t<2.4?3:0;
   if(r.look&&t<2.2){const w=wrap(atan2(r.look[0]-p.x,r.look[2]-p.z)-p.a);r.yv=clamp(w*3.2,-3,3)}
   if(t<1.15){T(r,-.14,0,0,.05);for(const i of[0,1])hand(r,i,world(F,[(i?-1:1)*.27,.4,.33]),11);if(t>.55&&once(r,'b'))voice(p,r.threw?'hey':'hm')}
   else if(t<2.7){const u=(t-1.15)*2*PI*1.7;T(r,.12,.04*sin(u),.08*sin(u),.02);r.look=t<2?r.look:null;hand(r,0,world(F,[.02,.4-.2*(.5+.5*sin(u)),.2]),18);hand(r,1,world(F,[.12,.45-.18*(.5+.5*sin(u+PI)),.19]),18);if(sin(u)>.9&&t-(r.pat||0)>.4){r.pat=t;thump(F.P,.1)}}
   else{T(r,0,0,0,0);r.look=null;for(const i of[0,1])hand(r,i,rest(F,i),12);if(t>3.25){r.threw=false;end(p,12)}}},
  poo(p,r,h){ // 縮一下 → 抬頭找是誰 → 摸到 → 看手 → 嫌惡地甩手 → 在褲子上抹 → 生氣
   const F=r.F,t=r.t*r.rate,bird=E.ear?.(),K=r.k,e=K?-1:1,B=bird&&hypot(bird[0]-p.x,bird[2]-p.z)<60?bird:null,spot=r.head?crown(F):world(F,r.at),o=1-K;r.yv=damp(r.yv,0,8,h);
   const face2=q=>{if(q){const w=wrap(atan2(q[0]-p.x,q[2]-p.z)-p.a);r.yv=clamp(w*3,-3.4,3.4)*(abs(w)>.5?1:.4)}};
   if(t<.38){r.face=1;if(once(r,'a'))voice(p,'wah');r.look=null;r.nod=[0,r.head?.5:.2,r.head?0:-e*.25];T(r,.2,0,0,.11);for(const i of[0,1])hand(r,i,world(F,[(i?-1:1)*.34,.36,.24]),22)}
   else if(t<1.3){r.face=1;r.nod=null;r.look=B||add(eyes(F),[sin(p.a)*2,3,cos(p.a)*2]);face2(B);T(r,-.17,0,0,.02);hand(r,K,world(F,[e*.3,.5,.3]),10);hand(r,o,world(F,[-e*.34,.12,.12]),10)}
   else if(t<2){r.face=1;r.look=r.head?B:spot;T(r,0,r.head?0:-e*.06,0,.03);const u=(t-1.3)*2*PI*2.6;hand(r,K,add(add(spot,rot(r.head?F.h:F.q,[0,.02,0]),1),rot(F.q,[e*.03*sin(u),.02+.02*cos(u),.03]),1),20);hand(r,o,rest(F,o),10)}
   else if(t<2.75){const m=world(F,[e*.12,.52,.36]);r.look=m;r.face=t<2.3?1:2;T(r,.04,0,0,.02);hand(r,K,m,14);hand(r,o,rest(F,o),10);if(t>2.3&&once(r,'b'))voice(p,'eww')}
   else if(t<3.75){r.face=2;const u=r.t*2*PI*4.6;r.look=null;r.nod=[-e*.75,-.12,e*.2];T(r,-.17,e*.12,-e*.12+.05*sin(r.t*2*PI*6),.03);hand(r,K,world(F,[e*.42+.05*sin(u),.3+.09*sin(u),.4]),30);hand(r,o,world(F,[-e*.3,.3,.18]),10)}
   else if(t<4.65){r.face=2;const u=(t-3.75)*2*PI*2.2,m=world(F,[e*.21,-.12+.1*sin(u),.1]);r.look=m;r.nod=null;T(r,.2,e*.08,0,.05);hand(r,K,m,22);hand(r,o,rest(F,o),10)}
   else if(t<6.1&&r.angry){r.face=3;r.look=B;r.nod=null;face2(B);const u=r.t*2*PI*2.7;T(r,-.06,0,0,.01);hand(r,K,world(F,[e*.3,.95+.06*sin(u),.2+.08*sin(u)]),24);hand(r,o,rest(F,o),10);if(once(r,'c'))voice(p,'hey')}
   else{r.face=r.angry?0:2;r.look=null;const q=r.angry?6.1:4.65,u=t-q;r.nod=u<.8?[.3*sin(u*2*PI*2.4),.12,0]:null;T(r,0,0,0,0);for(const i of[0,1])hand(r,i,rest(F,i),12);if(u>1.1)end(p,14)}}};
 function hit(p,head,at){ // 被大便砸到
  if(p.r?.g)return;const again=p.r?.kind==='poo';const r=go(p,'poo');r.head=head;r.at=at;r.k=(at?.[0]||rnd(-1,1))>0?0:1;r.angry=again||Math.random()<.6;r.v[0]+=.7;r.v[3]+=.5;const e=()=>[p.x,1.6,p.z];gather(p,e,7)}

 /* ---- 每一小步 ---- */
 function step(p,r,h){
  r.t+=h;ACT[r.kind](p,r,h);if(!p.r)return;
  // 軀幹:前傾、側彎、扭轉、蹲。扭轉比較快
  for(let i=0;i<4;i++){const w=i===2?30:i===3?20:17,z=i===2?.62:.5;r.v[i]+=((r.to[i]-r.x[i])*w*w-2*z*w*r.v[i])*h;r.x[i]+=r.v[i]*h}
  p.a=wrap(p.a+r.yv*h);
  for(const[i,q]of[[0,'x'],[1,'z']]){p[q]+=r.s[i]*h;r.s[i]*=exp(-5*h)}const dx=p.x-r.o[0],dz=p.z-r.o[1],l=hypot(dx,dz);if(l>.35){p.x=r.o[0]+dx*.35/l;p.z=r.o[1]+dz*.35/l;r.s=[0,0]}
  const F=pose(p,r);
  // 頭
  let H0=r.nod||[0,0,0];if(r.look){const d=rot(inv(F.q),sub(r.look,add(F.N,[0,.16*F.k,0])));H0=[clamp(atan2(d[0],d[2]),-1.25,1.25),clamp(atan2(-d[1],hypot(d[0],d[2])),-.95,.75),0]}for(let i=0;i<3;i++)r.h[i]=damp(r.h[i],H0[i],11,h);
  // 手:質點,有慣性
  for(const i of[0,1]){const m=r.hands[i],w=m.w;for(let j=0;j<3;j++){m.v[j]+=((m.to[j]-m.p[j])*w*w-1.1*w*m.v[j])*h;m.p[j]+=m.v[j]*h}const s=world(F,[i?-SH[0]:SH[0],SH[1],0]),d=sub(m.p,s),q=len(d),L=(ARM[0]+ARM[1])*F.k;if(q>L){const n=d.map(v=>v/q);m.p=add(s,n,L);const k=dot(m.v,n);if(k>0)m.v=add(m.v,n,-k)}
   const c=local(F,m.p);if(c[1]>-.05&&c[1]<.6&&abs(c[0])<.25&&abs(c[2])<.17){c[2]=c[2]<0?-.17:.17;m.p=world(F,c)}}
  // 腳:踩著不動,離身體太遠才跨一步
  const u=r.feet;for(const i of[0,1]){const f=u[i],want=add([p.x,base(p),p.z],rot(F.pel,[(i?-1:1)*(.1+.05*clamp(r.x[3]*8))*F.k,0,0])),d=hypot(want[0]-f.p[0],want[2]-f.p[2]);if(f.u>=1&&u[1-i].u>=1&&d>(r.kind==='cat'?.15:.09)){f.u=0;f.a=f.p}if(f.u<1){f.u=min(1,f.u+h/.17);const s=smooth(0,1,f.u);f.p=[mix(f.a[0],want[0],s),base(p)+sin(f.u*PI)*.075,mix(f.a[2],want[2],s)]}}
  if(r.g)clinging(p,r,h)}
 function update(dt,frozen){
  now+=dt;const n=max(1,Math.ceil(dt/H-1e-6)),h=dt/n;if(dt>0)for(const p of busy){if(frozen&&p.r.g)continue;for(let i=0;i<n&&p.r;i++)step(p,p.r,h);if(p.r)p.r.F||pose(p,p.r)}
  for(const p of heads){const L=p.look;let a=0,b=0;if(p.busy){heads.delete(p);continue}if(L){if(L.wait>0)L.wait-=dt;else{const q=typeof L.at==='function'?L.at():L.at,k=tall(p),x=q[0]-p.x,z=q[2]-p.z,w=wrap(atan2(x,z)-p.a);if(p.st==='stay')p.want=atan2(x,z);if(abs(w)<2.3){a=clamp(w,-1.2,1.2);b=clamp(atan2(base(p)+1.56*k-q[1],hypot(x,z)),-.8,.6)}if((L.t-=dt)<0)p.look=null}}
   p.hy=damp(p.hy||0,a,6,dt);p.hp=damp(p.hp||0,b,6,dt);if(!p.look&&abs(p.hy)<.01&&abs(p.hp)<.01){p.hy=p.hp=0;heads.delete(p)}}}

 /* ---- 大便有沒有打到人:這一小段路 o → d 穿過頭或軀幹 ---- */
 function strike(o,d,L){
  for(const p of S.peds){if(p.st==='in'||abs(p.x-d[0])>1.2||abs(p.z-d[2])>1.2)continue;const F=frame(p),top=F.N[1]+.4*F.k;if(d[1]>top||o[1]<F.P[1]-.1)continue;
   for(let i=1;i<=4;i++){const w=lerp(o,d,i/4),far=len(sub(w,o));if(far>L)break;const a=rot(inv(F.h),sub(w,F.N)).map(v=>v/F.k);
    if(a[1]>.04&&a[1]<.36&&abs(a[0])<.155&&a[2]>-.17&&a[2]<.155){const up=a[1]>.24,x=clamp(a[0],-.1,.1),z=clamp(a[2],-.12,.07);let v,n;if(up){v=[x,1.772,z];n=[0,1,0]}else if(abs(a[0])>abs(a[2])){const s=sign(a[0]);v=[s*.14,1.42+a[1],z];n=[s,0,0]}else{const s=sign(a[2]);v=[x,1.42+max(a[1],.1),s>0?.138:-.162];n=[0,0,s]}return{p,head:true,at:null,v:v.map(q=>q*F.k),n,w}}
    const b=local(F,w);if(b[1]<-.02||b[1]>.62)continue;const th=atan2(b[0],b[2]),s=skin(th,clamp(b[1],0,.6)),arm=b[1]>.42&&abs(b[0])<.34&&abs(b[2])<.1;if(hypot(b[0],b[2])>hypot(s.p[0],s.p[2])+.015&&!arm)continue;
    const up=b[1]>.5||arm;const v=up?[clamp(b[0],-.2,.2),HIP+.603,clamp(b[2],-.1,.1)]:[s.p[0]*1.01,HIP+b[1],s.p[2]*1.01];return{p,head:false,at:[v[0],v[1]-HIP,v[2]],v:v.map(q=>q*F.k),n:up?[0,1,0]:s.n,w}}}return null}
 // 黏在人身上的東西:給靜止站姿的座標,回傳現在的位置和轉向
 function stick(p,v){const F=frame(p),h=v[1]>1.45*F.k;return h?{o:add(F.N,rot(F.h,[v[0],v[1]-(HIP+NECK)*F.k,v[2]])),q:F.h}:{o:add(F.P,rot(F.q,[v[0],v[1]-HIP*F.k,v[2]])),q:F.q}}

 /* ---- 畫面 ---- */
 let tick=0;
 function draw(see,t,cam){
  const dt=clamp(t-tick,0,.1);tick=t;let n=0;const f=[0,0,0,0],e=cam.matrixWorld.elements,cx=e[12],cy=e[13],cz=e[14];
  S.peds.forEach((p,i)=>{if(p.st==='in'||!see(p)){p.gw=p.mv?1:0;return}const k=tall(p),r=p.r,c=tint[i],j=n*2;let N,h;
   if(r?.F){const F=r.F,fw=rot(F.pel,[0,0,1]),fb=rot(F.q,[0,0,1]);set(mB,n,F.P,F.q,k);N=F.N;h=F.h;
    for(const s of[0,1]){const g=s?-1:1,a=add([p.x,base(p)+(.84-r.x[3])*k,p.z],rot(F.pel,[g*.1*k,0,0])),[b,q]=reach(a,r.feet[s].p,LEG[0]*k,LEG[1]*k,fw);bone(mT,j+s,a,b,fw,k);bone(mS,j+s,b,q,fw,k);
     const u=world(F,[g*SH[0],SH[1],0]),[m,w]=reach(u,r.hands[s].p,ARM[0]*k,ARM[1]*k,rot(F.q,[g*.7,-.55,-.5]));bone(mU,j+s,u,m,fb,k);bone(mA,j+s,m,w,fb,k)}}
   else{const y=base(p),a=p.a,g=p.gw=damp(p.gw??0,p.mv?1:0,12,dt),w=sin(p.ph)*.55*g,q=cos(p.ph),b=y+abs(q)*.04*g,X=cos(a)*k,Z=-sin(a)*k;put(mB,n,p.x,b+HIP*k,p.z,a,k,k,k);N=[p.x,b+(HIP+NECK)*k,p.z];h=p.hy||p.hp?qm(qy(a),qm(qy(p.hy||0),qx(p.hp||0))):null;
    for(const s of[0,1]){const o=s?-1:1,v=w*o,x=p.x+X*.1*o,z=p.z+Z*.1*o,H0=b+.84*k,l=LEG[0]*k;leg(mT,j+s,x,H0,z,a,v,k);leg(mS,j+s,x-l*sin(a)*sin(v),H0-l*cos(v),z-l*cos(a)*sin(v),a,v+.62*g*max(0,-q*o),k);
     const A=-v*.75,x1=p.x+X*SH[0]*o,z1=p.z+Z*SH[0]*o,y1=b+(HIP+SH[1])*k,m=ARM[0]*k;leg(mU,j+s,x1,y1,z1,a,A,k);leg(mA,j+s,x1-m*sin(a)*sin(A),y1-m*cos(A),z1-m*cos(a)*sin(A),a,A-.1-.25*g,k)}}
   if(h)set(mH,n,N,h,k);else put(mH,n,N[0],N[1],N[2],p.a,k,k,k);
   const x=cx-N[0],y=cy-N[1],z=cz-N[2];if(x*x+y*y+z*z<(r?3600:900)){const d=h?rot(h,[0,0,1]):[sin(p.a),0,cos(p.a)];if(d[0]*x+d[1]*y+d[2]*z>0){const K=r?r.face:0,o=mF[K];if(f[K]<o.instanceMatrix.count){if(h)set(o,f[K]++,N,h,k);else put(o,f[K]++,N[0],N[1],N[2],p.a,k,k,k)}}}
   mB.setColorAt(n,c[0]);mH.setColorAt(n,c[2]);for(const s of[0,1]){mU.setColorAt(j+s,c[0]);mA.setColorAt(j+s,c[2]);mT.setColorAt(j+s,c[1]);mS.setColorAt(j+s,c[1])}n++});
  for(const o of all){o.count=o===mB||o===mH?n:n*2;o.visible=n>0;o.instanceMatrix.needsUpdate=o.instanceColor.needsUpdate=true}mF.forEach((o,i)=>{o.count=f[i];o.visible=f[i]>0;if(f[i])o.instanceMatrix.needsUpdate=true})}
 return{update,draw,near,touch,place,foot,release,strike,hit,stick,frame,busy,voice,spin,rot,get now(){return now}}
};
