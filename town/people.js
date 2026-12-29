/* 居民的身體和反應。
   平常:走路、站著,整批用 InstancedMesh 畫。
   有事發生時,那個人換成「有肌肉的骨架」:軀幹是彈簧(前傾、側彎、扭轉、蹲),手是有慣性的質點,手腳用兩節 IK 接上去,所以甩動時手會跟著飛。
   貓抓在身上:每 1/120 秒算一次貓所在位置的加速度,那就是爪子要出的力;超過抓得住的力、或抓到沒力,就以當下的速度被甩出去。
   機車騎士是同一套身體坐在車上:反應前會先煞車、腳撐地。
   每個人對貓、對鳥屎的反應不一樣,由 moodOf 決定,同一個人每次都一樣。
   只有正在反應的人才會跑這些計算。
   連線時:反應的開始由一台電腦決定,送出「誰、哪一種、亂數種子」,每台電腦自己演,看起來一樣;被貓抓著的人由抓的那台電腦算,姿勢直接送給大家(town/sync.js)。 */
window.TownPeople=function(E){'use strict';
 const {S,THREE,Geo,C,inst,put,leg}=E,{sin,cos,hypot,abs,min,max,atan2,sqrt,exp,PI,sign}=Math;
 const clamp=(v,a=0,b=1)=>v<a?a:v>b?b:v,mix=(a,b,t)=>a+(b-a)*t,smooth=(a,b,x)=>{x=clamp((x-a)/(b-a));return x*x*(3-2*x)},damp=(a,b,k,h)=>a+(b-a)*(1-exp(-k*h)),wrap=a=>atan2(sin(a),cos(a)),rand=()=>R0?R0():Math.random(),rnd=(a=0,b=1)=>a+rand()*(b-a),seeded=s=>()=>{s=s+0x6D2B79F5|0;let t=Math.imul(s^s>>>15,1|s);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296};let R0=null;
 const add=(a,b,k=1)=>[a[0]+b[0]*k,a[1]+b[1]*k,a[2]+b[2]*k],sub=(a,b)=>[a[0]-b[0],a[1]-b[1],a[2]-b[2]],dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2],cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]],len=a=>hypot(a[0],a[1],a[2]),unit=a=>{const l=len(a)||1;return[a[0]/l,a[1]/l,a[2]/l]},lerp=(a,b,t)=>[mix(a[0],b[0],t),mix(a[1],b[1],t),mix(a[2],b[2],t)];
 const qm=(a,b)=>[a[3]*b[0]+a[0]*b[3]+a[1]*b[2]-a[2]*b[1],a[3]*b[1]-a[0]*b[2]+a[1]*b[3]+a[2]*b[0],a[3]*b[2]+a[0]*b[1]-a[1]*b[0]+a[2]*b[3],a[3]*b[3]-a[0]*b[0]-a[1]*b[1]-a[2]*b[2]],qx=a=>[sin(a/2),0,0,cos(a/2)],qy=a=>[0,sin(a/2),0,cos(a/2)],qz=a=>[0,0,sin(a/2),cos(a/2)],inv=q=>[-q[0],-q[1],-q[2],q[3]],rot=(q,v)=>{const[x,y,z,w]=q,a=2*(y*v[2]-z*v[1]),b=2*(z*v[0]-x*v[2]),c=2*(x*v[1]-y*v[0]);return[v[0]+w*a+y*c-z*b,v[1]+w*b+z*a-x*c,v[2]+w*c+x*b-y*a]},spin=v=>{const l=len(v);if(l<1e-6)return[0,0,0,1];const s=sin(l/2)/l;return[v[0]*s,v[1]*s,v[2]*s,cos(l/2)]};
 const H=1/120,G=9.8,HIP=.82,NECK=.6,SH=[.27,.55],ARM=[.27,.25],LEG=[.42,.4]; // 髖、脖子、肩膀、手臂、腿(模型單位,再乘身高)
 const tall=p=>p.rider?1:p.kid?.92:1.1,base=p=>p.rider?-.02:p.on?0:.18;
 /* ---- 模型:每個零件的原點就是關節 ---- */
 const WH=C(0xffffff),SKIN=C(0xe8b894),HAIR=C(0x2a211d),mk=f=>{const g=new Geo;f(g);return g.build()};
 const bodyG=mk(g=>g.frus(0,0,0,.34,.24,.46,.27,.6,WH,{bot:1})),headG=mk(g=>{g.frus(0,0,0,.13,.13,.13,.13,.07,SKIN);g.frus(0,.06,.01,.22,.23,.25,.25,.18,SKIN,{bot:1});g.frus(0,.19,-.014,.28,.302,.22,.22,.16,HAIR,{bot:1});g.frus(0,.04,-.12,.26,.07,.27,.08,.2,HAIR,{bot:1})}),
  upG=mk(g=>g.frus(0,-.28,0,.11,.13,.13,.15,.3,WH,{bot:1})),foreG=mk(g=>{g.frus(0,-.21,0,.08,.09,.1,.11,.22,SKIN,{bot:1});g.frus(0,-.31,0,.07,.09,.08,.1,.1,SKIN,{bot:1})}),
  thighG=mk(g=>g.frus(0,-.43,0,.15,.17,.17,.2,.45,WH,{bot:1})),shinG=mk(g=>{g.frus(0,-.4,0,.13,.15,.15,.17,.42,WH);g.frus(0,-.4,.05,.14,.27,.13,.2,.09,C(0x444))});
 // 表情:平常、驚訝、嫌惡、生氣、開心、難過。用幾片薄薄的方塊拼成
 const face=k=>mk(g=>{const Z=.142,D=C(0x1d1816),W=C(0xfaf7f0),R=C(0x7a2c28),L=C(0xb0705c),q=(a,b,c,d,col,z=0)=>g.quad([a[0],a[1],Z+z],[b[0],b[1],Z+z],[c[0],c[1],Z+z],[d[0],d[1],Z+z],col),box=(x,y,w,h,col,z)=>q([x-w/2,y-h/2],[x+w/2,y-h/2],[x+w/2,y+h/2],[x-w/2,y+h/2],col,z),bar=(x0,y0,x1,y1,t,col)=>q([x0,y0-t/2],[x1,y1-t/2],[x1,y1+t/2],[x0,y0+t/2],col);
  for(const s of[-1,1]){const x=.055*s,o=(a,b,c,d,t,col)=>s>0?bar(a,b,c,d,t,col):bar(-c,d,-a,b,t,col);
   if(k===0){box(x,.142,.022,.032,D);o(.032,.178,.078,.176,.009,HAIR)}
   if(k===1){box(x,.146,.05,.056,W);box(x,.146,.02,.026,D,.002);o(.03,.196,.08,.203,.01,HAIR)}
   if(k===2){o(.034,.136,.078,.146,.011,D);o(.028,.158,.08,.178,.012,HAIR)}
   if(k===3){box(x,.138,.034,.026,W);box(x-.004*s,.137,.018,.024,D,.002);o(.02,.155,.08,.184,.014,HAIR)}}
  if(k===4)for(const s of[-1,1]){bar(.055*s-.024,.138,.055*s,.152,.01,D);bar(.055*s,.152,.055*s+.024,.138,.01,D);bar(.055*s-.022,.184,.055*s+.022,.184,.009,HAIR)}
  if(k===4){q([-.03,.074],[.03,.074],[.042,.098],[-.042,.098],R);box(0,.093,.06,.01,W,.002)}
  if(k===5){for(const s of[-1,1]){bar(.055*s-.022,.14,.055*s+.022,.14,.012,D);q([.055*s-.007,.098],[.055*s+.007,.098],[.055*s+.007,.134],[.055*s-.007,.134],C(0x8fc7ea))}bar(-.075,.17,-.03,.19,.011,HAIR);bar(.03,.19,.075,.17,.011,HAIR);q([-.03,.062],[.03,.062],[.018,.098],[-.018,.098],R)}
  if(k===0)box(0,.088,.05,.008,L);if(k===1){q([-.014,.062],[.014,.062],[.026,.09],[-.026,.09],R);q([-.026,.09],[.026,.09],[.014,.114],[-.014,.114],R)}
  if(k===2){bar(-.042,.076,-.014,.094,.011,R);bar(-.014,.094,.014,.09,.011,R);bar(.014,.09,.044,.072,.011,R);q([-.012,.062],[.012,.062],[.013,.087],[-.012,.09],C(0xd9707a),.002)}
  if(k===3){q([-.036,.07],[.036,.07],[.03,.102],[-.03,.102],R);box(0,.095,.056,.012,W,.002)}});
 // 機車騎士
 const riders=S.cars.filter(c=>c.t==='scooter').map((c,i)=>({ped:1,rider:c,id:1000+i,role:'rider',name:'機車騎士',kid:false,st:'ride',x:c.x,z:c.z,a:c.a,mv:0,ph:0,on:null,c1:(i*.377+.11)%1,c2:(i*.619+.3)%1,c3:(i*.271+.07)%1})),folk=S.peds.concat(riders);folk.forEach((p,i)=>p.fi=i);
 const helmG=mk(g=>{g.frus(0,.2,-.018,.315,.34,.305,.325,.09,WH,{bot:1});g.frus(0,.29,-.018,.305,.325,.215,.235,.105,WH);g.frus(0,.1,-.115,.3,.15,.31,.146,.1,WH,{bot:1});g.frus(0,.2,.17,.26,.07,.25,.05,.018,C(0x30343a))}),phoneG=mk(g=>{g.frus(0,-.075,0,.076,.012,.076,.012,.15,C(0x24272c),{bot:1});g.quad([.034,-.066,-.0075],[-.034,-.066,-.0075],[-.034,.066,-.0075],[.034,.066,-.0075],C(0xbfe3ff))});
 const np=folk.length,mB=inst(bodyG,np),mH=inst(headG,np),mU=inst(upG,np*2),mA=inst(foreG,np*2),mT=inst(thighG,np*2),mS=inst(shinG,np*2),mF=[0,1,2,3,4,5].map(k=>inst(face(k),k?36:np,undefined,0)),mC=inst(helmG,riders.length),mP=inst(phoneG,16),HELM=[0xf4f4f0,0xf4f4f0,0xc9372c,0x2a2e35,0x3b6ea8,0xe7b23c].map(C),all=[mB,mH,mU,mA,mT,mS];
 const shirt=[0xe05a47,0xf2c14e,0x3f7fb0,0xf6f3ec,0x6fa56a,0xd98aa0,0x5c5f86,0x2f8f8a,0xe88f4a,0xbfc4c9].map(C),pant=[0x3a4256,0x5a5148,0x2b2d33,0x7a8794,0x8a7a62].map(C),tint=folk.map(p=>[p.kid?C(0xffd84a):shirt[p.c1*10|0],p.kid?C(0x2f4d7a):pant[p.c2*5|0],p.role==='elder'?C(0xffffff):C(0xf2e8e0)]);
 for(const o of all){o.setColorAt(0,WH);o.instanceColor.setUsage(THREE.DynamicDrawUsage)}for(const o of mF)for(let i=0;i<o.instanceMatrix.count;i++)o.setColorAt(i,WH);for(const o of[mC,mP])for(let i=0;i<o.instanceMatrix.count;i++)o.setColorAt(i,o===mC?HELM[(riders[i].c2*HELM.length)|0]:WH);for(const o of[...all,...mF,mC,mP])o.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
 const set=(o,i,p,q,k)=>{const m=o.instanceMatrix.array,e=i*16,[x,y,z,w]=q;m[e]=k*(1-2*(y*y+z*z));m[e+1]=k*2*(x*y+z*w);m[e+2]=k*2*(x*z-y*w);m[e+3]=0;m[e+4]=k*2*(x*y-z*w);m[e+5]=k*(1-2*(x*x+z*z));m[e+6]=k*2*(y*z+x*w);m[e+7]=0;m[e+8]=k*2*(x*z+y*w);m[e+9]=k*2*(y*z-x*w);m[e+10]=k*(1-2*(x*x+y*y));m[e+11]=0;m[e+12]=p[0];m[e+13]=p[1];m[e+14]=p[2];m[e+15]=1};
 // 一節骨頭:從 a 指向 b,正面大致朝 f
 const bone=(o,i,a,b,f,k)=>{const Y=unit(sub(a,b));let X=cross(Y,f);X=len(X)<1e-3?[1,0,0]:unit(X);const Z=cross(X,Y),m=o.instanceMatrix.array,e=i*16;for(let j=0;j<3;j++){m[e+j]=X[j]*k;m[e+4+j]=Y[j]*k;m[e+8+j]=Z[j]*k;m[e+12+j]=a[j]}m[e+3]=m[e+7]=m[e+11]=0;m[e+15]=1};
 // 兩節 IK:回傳中間關節和實際碰得到的末端
 const reach=(a,t,l1,l2,hint)=>{let d=sub(t,a),l=len(d)||1e-6;const L=clamp(l,abs(l1-l2)+.02,(l1+l2)*.998);d=d.map(v=>v/l);const x=(l1*l1-l2*l2+L*L)/(2*L),y=sqrt(max(0,l1*l1-x*x));let n=add(hint,d,-dot(hint,d));n=len(n)<1e-3?[0,0,1]:unit(n);return[add(add(a,d,x),n,y),add(a,d,L)]};

 /* ---- 現在的姿勢:軀幹、頭在哪裡、朝哪裡 ---- */
 const SEAT=-.17,LEAN=.2,seat=p=>{const c=p.rider;p.a=c.a;p.x=c.x+sin(c.a)*SEAT;p.z=c.z+cos(c.a)*SEAT};
 function frame(p){
  const r=p.r,k=tall(p);if(r?.F)return r.F;
  if(p.rider){seat(p);const q=qm(qy(p.a),qx(LEAN)),P=[p.x,base(p)+HIP*k,p.z];return{P,q,N:add(P,rot(q,[0,NECK*k,0])),h:qm(qy(p.a),qm(qy(p.hy||0),qx((p.hp||0)+.04))),k,pel:qy(p.a)}}
  const w=p.gw||0,q=qy(p.a),P=[p.x,base(p)+HIP*k+abs(cos(p.ph))*.04*w,p.z],N=[p.x,P[1]+NECK*k,p.z];return{P,q,N,h:p.hy||p.hp?qm(q,qm(qy(p.hy||0),qx(p.hp||0))):q,k}}
 function pose(p,r){
  const k=tall(p),[ln,rl,tw,cr]=r.x,pel=qy(p.a+(p.rider?0:tw*.28)),q=qm(qm(qy(p.a),qx(ln)),qm(qz(rl),qy(tw+(r.tw||0)))),P=[p.x,base(p)+(HIP-(p.rider?cr*.12:cr))*k+(p.walkOn?abs(sin(r.gait||0))*.025:0),p.z],N=add(P,rot(q,[0,NECK*k,0])),h=qm(q,qm(qm(qy(r.h[0]),qx(r.h[1])),qz(r.h[2])));return r.F={P,q,N,h,k,pel}}
 const world=(F,v)=>add(F.P,rot(F.q,v.map(x=>x*F.k))),local=(F,w)=>rot(inv(F.q),sub(w,F.P)).map(x=>x/F.k),crown=F=>add(F.N,rot(F.h,[0,.36*F.k,0])),eyes=F=>add(F.N,rot(F.h,[0,.14*F.k,.13*F.k]));
 /* 軀幹表面:圓角的方柱。th 是繞身體的角度(0 是胸前、PI 是背後),y 從髖部算起 */
 const skin=(th,y)=>{const u=clamp(y/.6),w=y<0?.17:mix(.175,.235,u),d=y<0?.115:mix(.125,.14,u),s=sin(th),c=cos(th),R=(abs(s/w)**4+abs(c/d)**4)**-.25,x=R*s,z=R*c;return{p:[x,y,z],n:unit([sign(x)*abs(x)**3/w**4,0,sign(z)*abs(z)**3/d**4])}};

 /* ---- 聲音:鋸齒波過三個共振峰,聽起來像人喊了一聲 ---- */
 const VOWEL={ah:[[820,1300,2700],[760,1200,2600]],ugh:[[620,1080,2500],[430,1180,2450]],eh:[[560,1750,2600],[520,1600,2500]],hn:[[380,1000,2400],[340,900,2300]],oh:[[520,900,2500],[420,780,2400]]},CRY={wah:['ah',.42,[1.15,2,1.25],.5],yell:['ah',.3,[1.5,1.75,1.1],.42],eww:['ugh',.75,[1.25,.95,.62],.42],hey:['eh',.3,[1.1,1.45,.95],.38],hm:['hn',.17,[1,1.2,.8],.28],aww:['oh',.7,[1.35,1.7,1.05],.36],ha:['ah',.13,[1.5,1.6,1.25],.34],yay:['eh',.5,[1.4,2.1,1.9],.42],sigh:['hn',.6,[1.05,.95,.7],.25],sob:['ugh',.5,[1.9,1.6,1.3],.4]};
 function voice(p,name){
  const s=E.sound?.(),c=s?.ctx,e=E.ear?.();if(!c||!s.on||s.quiet||!e)return;const l=hypot(p.x-e[0],1.6-e[1],p.z-e[2]);if(l>38)return;
  const[v,T,f,g]=CRY[name],t=c.currentTime+.01,girl=p.c3<.5,f0=(p.kid?285:p.role==='elder'?(girl?185:118):girl?218:132)*(.92+p.c2*.16),o=c.createOscillator(),n=c.createBufferSource(),a=c.createGain(),ng=c.createGain();
  o.type='sawtooth';o.frequency.setValueAtTime(f0*f[0],t);o.frequency.exponentialRampToValueAtTime(f0*f[1],t+T*.3);o.frequency.exponentialRampToValueAtTime(f0*f[2],t+T);n.buffer=s.noise;ng.gain.value=name==='eww'?.35:.12;n.connect(ng);
  const vol=g*(1-l/38)**1.7+.0002;a.gain.setValueAtTime(.0001,t);a.gain.exponentialRampToValueAtTime(vol,t+.035);a.gain.setValueAtTime(vol,t+T*.55);a.gain.exponentialRampToValueAtTime(.0001,t+T);
  const k=(p.kid?1.25:girl?1.12:1);VOWEL[v][0].forEach((F,i)=>{const b=c.createBiquadFilter(),m=c.createGain();b.type='bandpass';b.Q.value=7+i*2;b.frequency.setValueAtTime(F*k,t);b.frequency.linearRampToValueAtTime(VOWEL[v][1][i]*k,t+T);m.gain.value=[1,.6,.22][i];o.connect(b);ng.connect(b);b.connect(m);m.connect(a)});a.connect(s.out);o.start(t);o.stop(t+T+.03);n.start(t,Math.random(),T+.03)}
 const from=(at,R)=>{const s=E.sound?.(),e=E.ear?.();if(!s?.ctx||!s.on||s.quiet||!e)return 0;const l=hypot(at[0]-e[0],at[1]-e[1],at[2]-e[2]);return l<R?(1-l/R)**2:0};
 // 貓呼嚕、機車喇叭
 const purr=at=>{const v=from(at,9);if(v)for(let i=0;i<9;i++)setTimeout(()=>E.sound?.()?.ctx&&E.sound().puff(170,.05,.16*v+.0002,.7,.8),i*46)},horn=at=>{const v=from(at,45);if(v)for(const f of[392,494])for(const t of[0,170])setTimeout(()=>E.sound?.()?.ctx&&E.sound().tone(f,.12,.07*v+.0002,'square',1),t)};
 const thump=(at,g=.2)=>{const s=E.sound?.(),e=E.ear?.();if(!s?.ctx||!s.on||s.quiet||!e)return;const l=hypot(at[0]-e[0],at[1]-e[1],at[2]-e[2]);if(l<25)s.puff(420,.09,g*(1-l/25)**2+.0003,.8,.5)};

 /* ---- 個性:同一個人每次都一樣 ---- */
 const hash=(p,k)=>((p.id+1)*k)%1;
 for(const p of folk){const a=hash(p,.6180339),b=hash(p,.7548777);p.likes=a<(p.kid?.45:.33)?'love':a<.53?'scared':a<.68?'calm':'angry';p.poo=p.kid&&b<.4?'cry':b<.3?'disgust':b<.5?'laugh':b<.63?'lucky':b<.76?'calm':'angry'}
 /* ---- 開始、結束反應 ---- */
 const busy=new Set,heads=new Set,phones=[];let now=0;
 // 靜止時手和腳該在哪裡。騎士是握著把手、踩著踏板;停下來時左腳撐地
 const onCar=(p,v)=>{const a=p.a,c=cos(a),s=sin(a);return[p.x+c*v[0]+s*v[2],v[1],p.z-s*v[0]+c*v[2]]},BAR=i=>[i?-.27:.27,1.08,.38-SEAT-.03],PEG=i=>[i?-.13:.13,.37,.16-SEAT],FOOT=[.36,0,.08-SEAT];
 const rest=(F,i,p)=>p?.rider?onCar(p,BAR(i)):world(F,[i?-.29:.29,.03,.02]);
 function wake(p){
  if(p.r)return p.r;const K0=R0;R0=null;const F=frame(p),k=F.k,q=qy(p.a),w=(p.gw||0)*sin(p.ph)*.55,r=p.r={kind:'',t:0,x:[p.rider?LEAN:0,0,0,0],v:[0,0,0,0],to:[0,0,0,0],h:[p.hy||0,p.hp||0,0],look:null,s:[0,0],o:[p.x,p.z],yv:0,tw:0,face:1,said:{},amp:0,ph:rnd(0,6),bt:0,on:false,job:[0,0],F:null,hands:[],feet:[],down:p.rider&&p.rider.v<.5?1:0,gait:0,
   vigor:(p.role==='elder'?.72:p.kid?.95:1),rate:rnd(.9,1.12)};
  for(const[i,e]of[[0,1],[1,-1]]){const fw=-sin(w*e)*.8*k,f=p.rider?onCar(p,PEG(i)):add([p.x,base(p),p.z],rot(q,[.1*e*k,0,fw]));r.feet.push({p:f,a:f,b:f,u:1});r.hands.push({p:p.rider?rest(F,i,p):world(F,[.29*e,.03,sin(w*e)*.25]),v:[0,0,0],to:[0,0,0],w:16})}
  p.busy=true;p.mv=0;p.look=null;p.X=[p.x,p.z,p.a];busy.add(p);pose(p,r);R0=K0;return r}
 /* 開始一種反應。o 是這次反應的細節,只放可以傳給別台電腦的東西:s 亂數種子、c 哪一隻貓、by 哪一個玩家、at 看哪裡。quiet 是別台電腦通知的,不用再送出去 */
 const OWN=new Set(['shake','hug','lift','held']);
 function go(p,kind,o={},quiet){
  const s=o.s??(Math.random()*2147483647|0),r=wake(p);r.rng=seeded(s);R0=r.rng;r.ph=rnd(0,6);r.rate=rnd(.9,1.12);R0=null;r.kind=kind;r.t=0;r.said={};r.job=[0,0];r.nod=null;r.phone=false;r.wait=0;p.walkOn=false;for(const k of['pr','ok','off','quit','dn','lim','lt','pat'])r[k]=undefined;
  const{s:_,c,...f}=o;Object.assign(r,f);r.cat=c?E.thing?.(c):null;if(!quiet&&!OWN.has(kind))E.tell?.({e:'go',i:p.fi,k:kind,o:{...o,s},p:[p.x,p.z,p.a].map(v=>+v.toFixed(3))});return r}
 // 要看的地方:固定的點、某個人(身上的貓)、某隻貓、某個玩家
 const seek=q=>{if(!q)return null;if(Array.isArray(q))return q;if(q.p!=null){const p=folk[q.p];return p?p.r?.g?p.r.g.p:[p.x,q.y||1.25,p.z]:null}if(q.c){const c=E.thing?.(q.c);return c?[c.x,c.y+.2,c.z]:null}return q.b?E.where?.(q.b)||null:null};
 const once=(r,n)=>r.said[n]?false:(r.said[n]=true);
 function end(p,rush=0){p.hy=p.r.h[0];p.hp=p.r.h[1];p.r=null;p.busy=p.walkOn=false;p.gw=0;p.ph=0;p.want=p.a;p.rush=rush;busy.delete(p);heads.add(p)}
 // 旁邊的人:大多轉頭看,有的拿手機拍,有的笑,有的摀嘴。what 是發生了什麼事
 function gather(p,at,R=9,what=''){let cam=0;const L=[];for(const o of folk){if(o===p||o.busy||o.st==='in'||hypot(o.x-p.x,o.z-p.z)>R||Math.random()<.12)continue;const free=!o.rider&&!o.on&&hypot(o.x-p.x,o.z-p.z)>1.3,u=Math.random();
   if(free&&what==='crash'&&u>.2)go(o,'gasp',{at,wait:rnd(0,.35)});else if(free&&what!=='crash'&&u<(o.likes==='love'||what==='poo'?.3:.14)&&cam<3){cam++;go(o,'photo',{at,wait:rnd(.2,.8)})}else if(free&&what==='poo'&&u>.78)go(o,'giggle',{at,wait:rnd(.7,1.6)});else if(free&&what==='hunt'&&u>.6)go(o,'gasp',{at,wait:rnd(.1,.5)});
   else{const w=rnd(.15,.7),t=rnd(1.8,3.6);o.look={at,wait:w,t};heads.add(o);L.push([o.fi,+w.toFixed(2),+t.toFixed(2)])}}if(L.length)E.tell?.({e:'look',at,L})}

 /* ---- 貓抓上來、放開 ---- */
 const near=(x,z,R)=>folk.find(p=>p.st!=='in'&&hypot(p.x-x,p.z-z)<R);
 // 空中的貓碰到誰了。wish 是玩家按的方向
 function touch(c,v,wish,dive){
  for(const p of folk){if(p.rider)seat(p);if(p.st==='in'||abs(p.x-c[0])>.7||abs(p.z-c[2])>.7||p.r?.g||p.r?.kind==='held'||p.shy>now)continue;const F=frame(p),l=local(F,c);if(l[1]<(p.rider?-.45:-.62)||l[1]>.72)continue;const th=atan2(l[0],l[2]),s=skin(th,l[1]),d=(hypot(l[0],l[2])-hypot(s.p[0],s.p[2]))*F.k;if(d>(p.rider?abs(th)>2.2?.6:.3:.17))continue; // 機車尾巴會擋著,所以騎士的背從遠一點就抓得到
   const to=unit([p.x-c[0],0,p.z-c[2]]),toward=wish&&dot(wish,to)>.2,above=l[1]>.5&&d<.05;if(!(toward||dive&&dot(v,to)>0||above))continue;return grab(p,th,l[1],v)}return null}
 function grab(p,th,y,v){
  const wary=p.wary>now,F=frame(p),r=go(p,p.likes==='love'?'hug':p.likes==='calm'?'lift':'shake'),hit=rot(inv(qy(p.a)),v),g=r.g={ped:p,th,y:clamp(y,p.rider?.04:-.3,.46),grip:clamp(1-max(0,len(v)-6)*.05,.5,1),f:[0,0,0],fv:[0,0,0],age:0,lost:null,last:null,vel:[0,0,0],acc:[0,0,0],slip:0,need:0,low:p.rider?.02:-.3,mood:p.likes};
  r.wary=wary;r.v[0]+=clamp(hit[2]*.42,-3.4,3.4);r.v[1]-=clamp(hit[0]*.42,-3.4,3.4);r.v[2]+=clamp(hit[0]*cos(th)-hit[2]*sin(th),-6,6)*.35;r.s=[clamp(v[0]*.12,-1.3,1.3),clamp(v[2]*.12,-1.3,1.3)];r.on=false;r.bt=0;r.dir=Math.random()<.5?-1:1;
  if(p.likes==='scared'){r.vigor*=1.12;r.rate*=1.18}pose(p,r);place(g);E.tell?.({e:'hold',i:p.fi});gather(p,{p:p.fi},9,'cat');thump(g.p,.3);return g}
 // 貓現在該在哪裡:p 是身體底下的點、n 是表面朝外、t 是沿著身體往上,f 是被甩歪的角度
 function place(g){const F=g.ped.r?.F||frame(g.ped),s=skin(g.th,g.y),n=rot(F.q,s.n),p=add(world(F,s.p),n,g.out||0),u=rot(F.q,[0,1,0]),t=unit(add(u,n,-dot(u,n)));g.p=p;g.n=n;g.t=t;return g}
 function release(g,v,threw){const p=g.ped,r=p.r;if(!r||r.g!==g)return;r.g=null;p.shy=now+.9;if(p.likes!=='love')p.wary=now+60;p.petT=now+rnd(20,45);if(v){const h=rot(inv(qy(p.a)),v);r.v[0]-=h[2]*.3;r.v[1]+=h[0]*.3}const soft=p.likes==='love'||p.likes==='calm';go(p,soft?'bye':'after',{flee:p.likes==='scared',threw:!!threw,c:E.me?.()})}
 // 腳掌要貼在衣服上的哪裡;離太遠就是抓不到
 function foot(g,w){const F=g.ped.r?.F;if(!F)return null;const l=local(F,w),s=skin(atan2(l[0],l[2]),clamp(l[1],-.5,.6)),d=sub(world(F,s.p),w);return len(d)>(g.grip<.55?.13:.24)?null:d}
 function clinging(p,r,h){ // 爪子要出多少力
  const g=r.g,kind=r.kind!=='shake';g.age+=h;place(g);const at0=(th,y)=>{const q=skin(th,y);return world(r.F,add(q.p,q.n,.09))},c=at0(g.th,g.y);if(g.last&&(g.y!==g.y0||g.th!==g.th0))g.last=add(g.last,sub(c,at0(g.th0,g.y0)));g.y0=g.y;g.th0=g.th;if(!g.last){g.last=c;return} // 貓自己爬動的位移不算,只看人甩了多少
  const v=sub(c,g.last).map(x=>x/h);if(g.age>.03)g.acc=g.acc.map((x,i)=>damp(x,(v[i]-g.vel[i])/h,60,h));g.vel=v;g.last=c;
  const a=[g.acc[0],g.acc[1]+G,g.acc[2]],an=dot(a,g.n),at=len(add(a,g.n,-an)),need=g.need=hypot(max(0,-an)*1.15,at*.8),cap=58*g.grip;
  g.grip=kind?min(1,g.grip+h*.3):clamp(g.grip+h*(need<14?.05:-.03-.5*max(0,need/52-.3)**1.4)); // 被抱著就不費力
  // 身體跟著甩:以前腳為支點的擺。抓得越鬆擺得越大
  const R=rot(spin(g.f),add(g.t.map(x=>-x*.13),g.n,.09)),tq=cross(R,a.map(x=>-x)),K=kind?620:mix(45,420,g.grip);for(let i=0;i<3;i++){g.fv[i]+=(tq[i]/.035-K*g.f[i]-2*.32*sqrt(K)*g.fv[i])*h;g.f[i]+=g.fv[i]*h}const fl=len(g.f);if(fl>1.1)for(let i=0;i<3;i++){g.f[i]*=1.1/fl;g.fv[i]*=.8}
  if(dot(R,g.n)<.05){const o=cross(g.n,unit(add(R,g.n,-dot(R,g.n)))),k=dot(g.fv,o);if(k>0)for(let i=0;i<3;i++)g.fv[i]-=o[i]*k;for(let i=0;i<3;i++)g.f[i]*=.985} // 不會甩進人的身體裡
  if(kind)return;
  if(need>cap){g.slip+=h;const s=add(a,g.n,-an),k=rot(inv(r.F.q),s);g.y=clamp(g.y-k[1]*h*.012,g.low,.46);g.th-=(k[0]*cos(g.th)-k[2]*sin(g.th))*h*.03}else g.slip=max(0,g.slip-h*.5);
  // 爪子一根一根滑開,通常在甩得最快的那一刻整隻飛出去
  if(g.slip>.1&&hypot(v[0],v[2])>2.3||g.slip>.4||g.grip<.1){const w=add(v,cross(g.fv,R));w[0]+=g.n[0]*1.1;w[2]+=g.n[2]*1.1;const l=hypot(w[0],w[2]),m=min(1,7/l);letgo(p,r,[w[0]*m,clamp(w[1],-1,3.5)+.6,w[2]*m],false,true);voice(p,'hey')}}
 function letgo(p,r,v,gentle,threw){const g=r.g,o={v,p:add(g.p,g.n,.14),ped:p,gentle};release(g,null,threw);g.lost=o}
 // 反應的對象(貓)現在在哪裡
 const catOf=r=>r.cat&&[r.cat.x,r.cat.y,r.cat.z];

 /* ---- 每一種反應要怎麼動(只決定目標,真正的動作由彈簧和慣性算出來) ---- */
 const T=(r,ln,rl,tw,cr)=>{r.to[0]=ln;r.to[1]=rl;r.to[2]=tw;r.to[3]=cr},hand=(r,i,p,w=16)=>{r.hands[i].to=p;r.hands[i].w=w};
 // 身體慢慢轉向某個東西(騎士坐著,只能扭上半身)
 const turnTo=(p,r,q,sp=3)=>{if(!q){r.yv=0;return}const w=wrap(atan2(q[0]-p.x,q[2]-p.z)-p.a-(p.rider?r.tw:0));r.yv=clamp(w*sp,-3.4,3.4)*(abs(w)>.5?1:.4)};
 const both=(p,r,f,w)=>{for(const i of[0,1])hand(r,i,f(i?-1:1,i),w)};
 // 嚇一跳:每一種被貓抓到的反應都從這裡開始
 const flinch=(p,r,g,F)=>{const back=cos(g.th)<0;r.face=1;if(once(r,'a'))voice(p,'wah');T(r,back?.1:-.1,0,0,.09);both(p,r,e=>world(F,[e*.42,.5,.22]),20)};
 const ACT={
  shake(p,r,h){ // 生氣、害怕:想辦法甩掉
   const g=r.g,F=r.F,t=r.t,panic=p.likes==='scared',t1=r.wary||panic?.38:.8,back=cos(g.th)<0,cat=add(g.p,g.n,.11);r.look=add(cat,g.t,.1);
   if(t<.24){flinch(p,r,g,F);return}
   if(t<t1){r.face=1;T(r,back?.05:-.16,-.08*sin(g.th),0,.06);both(p,r,e=>world(F,[e*.4,.42,.28]),14);return}
   // 甩一陣、停一下看看甩掉沒,再甩。害怕的人不會停
   if((r.bt-=h)<=0){r.on=panic||!r.on;r.bt=r.on?rnd(1.1,1.9):rnd(.28,.5);if(r.on){r.dir=rand()<.35?-r.dir:r.dir;voice(p,panic?'wah':rand()<.5?'yell':'hey')}else if(rand()<.5)voice(p,'hm')}
   const hard=1+clamp((t-4)*.09,0,.55),f=(p.kid?2.45:2.05)*r.rate*mix(.85,1,r.vigor),soft=p.rider&&p.rider.v>.8?.4:1;r.amp=damp(r.amp,(r.on?1:.12)*soft,r.on?6:9,h);r.ph+=h*2*PI*f;r.face=panic?1:r.on?3:1;
   const A=.82*r.vigor*hard*r.amp,s=sin(r.ph);T(r,(back?.34:-.1)+.13*r.amp*sin(r.ph*2+.6),.16*r.amp*sin(r.ph+.9),A*s,.11+.05*r.amp*sin(r.ph*2)*hard);
   r.yv=damp(r.yv,(back||panic?r.dir*(panic?2.4:1.5):r.dir*.5)*(.3+.7*r.amp)*r.vigor,3,h);
   const side=sin(g.th),n0=abs(side)>.35?(side>0?0:1):-1; // 手:一隻去撥貓,另一隻被甩開
   for(const i of[0,1]){const e=i?-1:1;r.job[i]-=h;if(r.job[i]<-.12&&(n0<0||n0===i)&&r.job[1-i]<.2&&t>t1+.25){r.job[i]=.52;r.hit=false}
    if(r.job[i]>0){const u=1-r.job[i]/.52,lat=rot(F.q,[e,0,0]),to=add(add(add(cat,lat,mix(.3,-.22,smooth(.25,.95,u))),g.n,mix(.12,.02,smooth(0,.5,u))),g.t,.05*sin(u*PI));hand(r,i,to,30);const H0=r.hands[i];if(!r.hit&&len(sub(H0.p,cat))<.19){r.hit=true;const hv=H0.v,kick=cross(add(g.t.map(x=>-x*.1),g.n,.1),hv);for(let j=0;j<3;j++)g.fv[j]+=clamp(kick[j]*9,-7,7);g.grip-=.055*r.vigor;thump(cat,.22)}}
    else hand(r,i,world(F,[e*(.36+.1*r.amp),(panic?.62:.3)+.12*sin(r.ph+i*PI),.12]),13)}},
  hug(p,r,h){ // 喜歡貓:嚇一跳之後發現是貓,抱著摸,還會帶著貓繼續走
   const g=r.g,F=r.F,t=r.t,back=cos(g.th)<0,cat=add(g.p,g.n,.12);
   if(t<.24){flinch(p,r,g,F);return}
   r.look=t%5<3.4||t<1.6?add(cat,g.t,.16):null;r.face=t<.75?1:4;if(t>.8&&once(r,'b')){voice(p,'aww');E.say?.(p.rider?'他喜歡貓，要載你去兜風':'他喜歡貓，抱著你不放')}
   const near0=sin(g.th)>=0?0:1,st=sin(t*2*PI*.85),lat=rot(F.q,[near0?-1:1,0,0]);r.gait+=h*7;
   T(r,back?.12:-.05,.05*sin(t*1.9),.07*sin(t*1.9+1),.02);r.yv=0;
   hand(r,near0,back?add(add(cat,g.t,.1+.08*st),g.n,.05):add(add(add(cat,g.t,.06+.09*st),g.n,.06),lat,.03),15); // 順著毛摸
   hand(r,1-near0,back?(p.walkOn||p.rider?rest(F,1-near0,p):world(F,[near0?.2:-.2,.16,.2])):add(add(g.p,g.t,-.12),g.n,.1),13); // 另一隻手托著
   if(p.rider&&p.rider.v>.6)for(const i of[0,1])if(back||i!==near0)hand(r,i,rest(F,i,p),16);
   if((r.pr=(r.pr||1.2)-h)<0){r.pr=rnd(1.3,2.1);purr(cat)}if(st>.97&&rand()<h*1.2)voice(p,'aww');
   const last=p.path&&p.pi>=p.path.length-1;p.walkOn=t>3.6&&(!!p.rider||p.st==='walk'&&!last||p.st==='wait');if(last&&t>9)r.kind='lift',r.t=.95;if(!p.rider&&p.st==='stay'&&t>14)r.kind='lift',r.t=.95},
  lift(p,r,h){ // 冷靜的人:兩手把貓抱下來,放回地上
   const g=r.g,F=r.F,t=r.t,cat=add(g.p,g.n,.1),lat=rot(F.q,[1,0,0]);p.walkOn=false;
   if(t<.24){flinch(p,r,g,F);return}
   r.look=add(cat,g.t,.1);r.face=p.likes==='love'?4:t<.6?1:0;r.yv=0;if(t>.75&&once(r,'s'))voice(p,p.likes==='love'?'aww':'sigh');
   if(t<.95){T(r,.02,0,0,.02);both(p,r,(e,i)=>rest(F,i,p),12);return}
   const u=t-.95;both(p,r,e=>add(add(cat,lat,.1*e),g.n,.02),20); // 抓住兩側
   if(u>.45){const d=wrap(0-g.th);g.th=wrap(g.th+clamp(d,-3.2*h,3.2*h));if(abs(d)<.25&&u>.9){const q=clamp((u-.9)/.9),dn=p.rider?.25:1;T(r,.62*smooth(0,1,q)*dn,0,0,.14*smooth(0,1,q)*dn);g.y=max(g.low,g.y-h*.5);g.out=.26*smooth(0,.7,q);if(q>=1||(r.lt=(r.lt||0)+h)>1.6){const f=[sin(p.a),0,cos(p.a)];letgo(p,r,p.rider?[cos(p.a)*2,.8,-sin(p.a)*2]:[f[0]*.9,-.2,f[2]*.9],true)}}else T(r,.05,0,-.35*sign(d),.03)}},
  bye(p,r,h){ // 跟貓說再見
   const F=r.F,t=r.t,c=catOf(r);r.look=c&&hypot(c[0]-p.x,c[2]-p.z)<9?[c[0],c[1]+.2,c[2]]:null;turnTo(p,r,r.look);r.face=p.likes==='love'?4:0;T(r,.1*smooth(1.7,.4,t),0,0,.02);
   if(t<1.9){hand(r,1,world(F,[-.33+.1*sin(t*2*PI*2.2),.72,.26]),17);hand(r,0,rest(F,0,p),11)}else both(p,r,(e,i)=>rest(F,i,p),12);if(t>2.4)end(p)},
  after(p,r,h){ // 甩掉了:往後縮、看著貓、拍拍衣服。怕貓的直接跑掉
   const F=r.F,t=r.t,c=catOf(r);r.amp=0;r.yv=0;r.look=c&&hypot(c[0]-p.x,c[2]-p.z)<9?[c[0],c[1]+.2,c[2]]:null;r.face=r.flee?1:t<.5?1:t<2.4?3:0;
   if(r.look&&t<2.2)turnTo(p,r,r.look);
   if(r.flee){T(r,-.2,0,0,.05);both(p,r,e=>world(F,[e*.3,.5,.3]),12);if(once(r,'b'))voice(p,'wah');if(r.look&&!p.rider)r.s=[-(r.look[0]-p.x)*.6,-(r.look[2]-p.z)*.6].map(v=>clamp(v,-.8,.8));if(t>1){r.threw=false;end(p,22)}return}
   if(t<1.15){T(r,-.14,0,0,.05);both(p,r,e=>world(F,[e*.27,.4,.33]),11);if(t>.55&&once(r,'b'))voice(p,r.threw?'hey':'hm')}
   else if(t<2.7){const u=(t-1.15)*2*PI*1.7;T(r,.12,.04*sin(u),.08*sin(u),.02);r.look=t<2?r.look:null;hand(r,0,world(F,[.02,.4-.2*(.5+.5*sin(u)),.2]),18);hand(r,1,world(F,[.12,.45-.18*(.5+.5*sin(u+PI)),.19]),18);if(sin(u)>.9&&t-(r.pat||0)>.4){r.pat=t;thump(F.P,.1)}}
   else{T(r,0,0,0,0);r.look=null;both(p,r,(e,i)=>rest(F,i,p),12);if(t>3.25){r.threw=false;end(p,12)}}},
  held(){}, // 被朋友的貓抓著:姿勢由 wear 直接擺
  pet(p,r,h){ // 喜歡貓的人看到貓:蹲下來招手,貓靠近就摸
   if(!r.cat){end(p);return}const F=r.F,t=r.t,c=r.cat,at=[c.x,c.y+(c.box?.[3]||.28),c.z],d=hypot(c.x-p.x,c.z-p.z),fwd=[sin(c.a),0,cos(c.a)],close=d<1&&!c.air&&(c.v||0)<1.3;r.face=4;r.look=add(at,[0,.05,0]);turnTo(p,r,at,4);
   const gap=d>.66&&!r.quit&&t<2.4;if(gap&&(r.dn||0)<.3){r.lim=1.6;r.s=[(c.x-p.x)/d*1.1,(c.z-p.z)/d*1.1]}r.dn=damp(r.dn||0,r.quit||gap?0:1,5,h);T(r,.58*r.dn,0,0,.46*r.dn);const K=r.k,e=K?-1:1;hand(r,1-K,world(F,[-e*.2,-.12,.3]),12);
   if(once(r,'a'))voice(p,'aww');
   if(!r.quit&&close&&r.dn>.75){r.ok=(r.ok||0)+h;const u=r.ok*2*PI*.8,s=.5-.5*cos(u);hand(r,K,add(add(at,fwd,mix(.14,-.13,s)*(sin(u)>0?1:1)),[0,sin(u)>0?.012:.07,0]),15);if(!r.on){r.on=true;c.brain?.on&&(!E.boss||E.boss())&&c.brain.enjoy_?.(p);if(c===E.mine?.())E.say?.('他在摸你')}c.petted=now;if((r.pr=(r.pr||.4)-h)<0){r.pr=rnd(1.2,2);purr(at)}}
   else hand(r,K,world(F,[e*.14,.08+.03*sin(t*2*PI*2.6),.5]),13);
   if(!r.quit&&(r.ok>r.long||!r.ok&&t>4.2||d>2.6||c.held||r.ok&&!close&&(r.off=(r.off||0)+h)>1.2))r.quit=t;if(r.quit&&r.dn<.12){r.kind='bye';r.t=1;p.petT=now+rnd(25,60)}},
  shy(p,r,h){ // 怕貓的人:貓靠近就往後退
   if(!r.cat){end(p);return}const F=r.F,t=r.t,c=r.cat;r.face=1;r.look=[c.x,c.y+.2,c.z];turnTo(p,r,r.look,4);T(r,-.2,0,0,.05);both(p,r,e=>world(F,[e*.24,.45,.34]),14);if(once(r,'a'))voice(p,'wah');if(t<1.1&&!p.rider){const l=hypot(c.x-p.x,c.z-p.z)||1;r.s=[-(c.x-p.x)/l*.9,-(c.z-p.z)/l*.9]}if(t>1.5){p.petT=now+rnd(18,40);end(p,14)}},
  photo(p,r,h){ // 拿手機拍
   const F=r.F,t=r.t-(r.wait||0),q=seek(r.at)||eyes(r.F);if(t<0){r.face=1;r.look=q;both(p,r,(e,i)=>rest(F,i,p),12);return}r.look=q;turnTo(p,r,q);r.face=4;T(r,-.04,0,0,.02);if(t<(r.len||3.2)){both(p,r,e=>world(F,[e*.065,.6,.42]),13);r.phone=t>.35}else{r.phone=false;both(p,r,(e,i)=>rest(F,i,p),12);if(t>(r.len||3.2)+.5)end(p)}},
  giggle(p,r,h){ // 旁邊的人偷笑
   const F=r.F,t=r.t-(r.wait||0),q=seek(r.at)||eyes(r.F);r.look=q;if(t<0){r.face=1;both(p,r,(e,i)=>rest(F,i,p),12);return}turnTo(p,r,q);r.face=4;const u=t*2*PI*4.4;T(r,.12+.05*sin(t*3),0,.03*sin(u),.02+.012*sin(u));if((r.pr=(r.pr||0)-h)<0&&t<2.2){r.pr=.21;voice(p,'ha')}hand(r,1,t<1.2?world(F,[-.12,.42,.55]):world(F,[-.05,.1,.2]),15);hand(r,0,world(F,[.05,.62,.2]),14);if(t>2.6)end(p)},
  gasp(p,r,h){ // 看到貓吃鳥:摀嘴
   const F=r.F,t=r.t-(r.wait||0),q=seek(r.at)||eyes(r.F);r.look=q;r.face=1;if(t<0)return both(p,r,(e,i)=>rest(F,i,p),12);turnTo(p,r,q);if(once(r,'a'))voice(p,'wah');T(r,-.12,0,0,.02);both(p,r,e=>world(F,[e*.05,.68,.21]),15);if(t>2.2)end(p)},
  duck(p,r,h){ // 鳥貼著頭飛過去:縮一下,再轉頭看是什麼
   const F=r.F,t=r.t,b=seek({b:r.by});r.face=1;r.yv=0;if(once(r,'a'))voice(p,'hm');if(t<.45){r.look=null;r.nod=[0,.6,0];T(r,.38,.1*r.side,0,p.rider?0:.16);if(p.rider)both(p,r,(e,i)=>rest(F,i,p),20);else both(p,r,e=>world(F,[e*.16,.74,.12]),24)}else{r.nod=null;r.look=b;T(r,0,0,0,0);both(p,r,(e,i)=>rest(F,i,p),12);if(t>1.6)end(p)}},
  honk(p,r,h){ // 騎士:貓擋在前面。停下來按喇叭、揮手叫牠走開
   if(!r.cat){end(p);return}const F=r.F,t=r.t,c=r.cat,love=p.likes==='love';r.look=[c.x,c.y+.2,c.z];r.yv=0;r.face=t<.5?1:love?4:3;T(r,.02,0,0,0);hand(r,0,rest(F,0,p),16);
   if(t<.5||p.rider.v>.8){if(once(r,'a')){horn(F.P);if(!love)voice(p,'yell')}hand(r,1,rest(F,1,p),18)}else{const u=t*2*PI*1.9;hand(r,1,world(F,love?[-.33+.09*sin(u),.7,.28]:[-.36+.16*sin(u),.45,.42]),17);if((r.pr=(r.pr||1.4)-h)<0){r.pr=rnd(1.6,2.6);love?voice(p,'aww'):horn(F.P)}}
   if(t>13&&p.rider.v<.5){p.petT=now+12;end(p);return} // 等太久就不等了,慢慢擠過去
   if(!ahead(p,c,1.6)){if((r.off=(r.off||0)+h)>.7)end(p)}else r.off=0},
  poo(p,r,h){ // 縮一下 → 抬頭找是誰 → 摸到 → 看手 → 接下來每個人不一樣
   const F=r.F,t=r.t*r.rate,bird=seek({b:r.by}),K=r.k,e=K?-1:1,B=bird&&hypot(bird[0]-p.x,bird[2]-p.z)<60?bird:null,spot=r.head?crown(F):world(F,r.at),o=1-K,mode=r.mode;r.yv=0;
   if(t<.38){r.face=1;if(once(r,'a'))voice(p,mode==='calm'?'hm':'wah');r.look=null;r.nod=[0,r.head?.5:.2,r.head?0:-e*.25];T(r,.2,0,0,.11);both(p,r,q=>world(F,[q*.34,.36,.24]),22);return}
   if(t<1.3){r.face=1;r.nod=null;r.look=B||add(eyes(F),[sin(p.a)*2,3,cos(p.a)*2]);turnTo(p,r,B);T(r,-.17,0,0,.02);hand(r,K,world(F,[e*.3,.5,.3]),10);hand(r,o,rest(F,o,p),10);return}
   if(t<2){r.face=1;r.look=r.head?B:spot;T(r,0,r.head?0:-e*.06,0,.03);const u=(t-1.3)*2*PI*2.6;hand(r,K,add(add(spot,rot(r.head?F.h:F.q,[0,.02,0]),1),rot(F.q,[e*.03*sin(u),.02+.02*cos(u),.03]),1),20);hand(r,o,rest(F,o,p),10);return}
   if(t<2.75){const m=world(F,[e*.12,.52,.36]);r.look=m;r.face=t<2.3?1:mode==='laugh'||mode==='lucky'?1:mode==='cry'?5:mode==='calm'?0:2;T(r,.04,0,0,.02);hand(r,K,m,14);hand(r,o,rest(F,o,p),10);if(t>2.3&&(mode==='disgust'||mode==='angry')&&once(r,'b'))voice(p,'eww');return}
   const q=t-2.75;r.look=null;r.nod=null;
   if(mode==='laugh'){ // 笑自己倒楣
    if(q<3){r.face=4;const u=r.t*2*PI*4.2;T(r,q<1.4?.3+.05*sin(r.t*4):-.2,0,.03*sin(u),.03+.014*sin(u));if((r.pr=(r.pr||0)-h)<0){r.pr=q%1.5<1?.2:.7;voice(p,'ha')}hand(r,o,world(F,[-e*.06,.14,.2]),14);hand(r,K,q<1.8?world(F,[e*.1,.7,.18]):world(F,[e*.3,.55,.3]),13);return}
    r.face=4;T(r,0,0,0,0);both(p,r,(s,i)=>rest(F,i,p),12);if(q>3.6)end(p,0);return}
   if(mode==='lucky'){ // 有人說被鳥屎砸到會走運
    if(q<.6){r.face=1;T(r,0,0,0,0);hand(r,K,world(F,[e*.12,.52,.36]),14);return}if(q<2.9){r.face=4;const u=(q-.6)*2*PI*1.9,j=max(0,sin(u));if(once(r,'y')||q>1.7&&once(r,'y2'))voice(p,'yay');r.look=B;T(r,-.12,0,.05*sin(u),p.rider?0:.13-.17*j);both(p,r,s=>world(F,[s*.3,.86+.1*j,.12]),20);return}
    r.face=4;T(r,0,0,0,0);both(p,r,(s,i)=>rest(F,i,p),12);if(q>3.5)end(p,14);return}
   if(mode==='cry'){ // 小朋友哭了
    if(q<4.2){r.face=5;const u=r.t*2*PI*1.6;r.nod=[0,.42,0];T(r,.2+.04*sin(u*2),0,.04*sin(u),.05);both(p,r,(s,i)=>world(F,[s*(.07+.02*sin(u*2+i*PI)),.72,.24]),16);if((r.pr=(r.pr||0)-h)<0){r.pr=.75;voice(p,'sob')}return}
    T(r,0,0,0,0);r.face=5;both(p,r,(s,i)=>rest(F,i,p),12);if(q>4.9)end(p,14);return}
   if(mode==='calm'){ // 嘆口氣,抹一抹就算了
    if(q<1.5){const u=q*2*PI*1.1,m=world(F,[e*.21,-.12+.08*sin(u),.1]);r.face=0;r.look=q<.9?m:null;if(once(r,'s'))voice(p,'sigh');T(r,.14,0,0,.03);hand(r,K,m,16);hand(r,o,rest(F,o,p),10);return}
    r.nod=q<2.3?[.24*sin((q-1.5)*2*PI*2.2),.16,0]:null;r.face=0;T(r,0,0,0,0);both(p,r,(s,i)=>rest(F,i,p),12);if(q>2.6)end(p,0);return}
   // 嫌惡:甩手、在褲子上抹;生氣的還會對鳥揮拳頭
   if(q<1){r.face=2;const u=r.t*2*PI*4.6;r.nod=[-e*.75,-.12,e*.2];T(r,-.17,e*.12,-e*.12+.05*sin(r.t*2*PI*6),.03);hand(r,K,world(F,[e*.42+.05*sin(u),.3+.09*sin(u),.4]),30);hand(r,o,world(F,[-e*.3,.3,.18]),10);return}
   if(q<1.9){r.face=2;const u=(q-1)*2*PI*2.2,m=world(F,[e*.21,-.12+.1*sin(u),.1]);r.look=m;T(r,.2,e*.08,0,.05);hand(r,K,m,22);hand(r,o,rest(F,o,p),10);return}
   if(mode==='angry'&&q<3.4){r.face=3;r.look=B;turnTo(p,r,B);const u=r.t*2*PI*2.7;T(r,-.06,0,0,.01);hand(r,K,world(F,[e*.3,.95+.06*sin(u),.2+.08*sin(u)]),24);hand(r,o,rest(F,o,p),10);if(once(r,'c'))voice(p,'hey');return}
   const u=q-(mode==='angry'?3.4:1.9);r.face=mode==='angry'?3:2;r.nod=u<.8?[.3*sin(u*2*PI*2.4),.12,0]:null;T(r,0,0,0,0);both(p,r,(s,i)=>rest(F,i,p),12);if(u>1.1)end(p,14)}};
 function hit(p,head,at){ // 被大便砸到
  if(p.r?.g||p.r?.kind==='held')return;const r=go(p,'poo',{head,at,k:(at?.[0]||rnd(-1,1))>0?0:1,mode:p.r?.kind==='poo'?'angry':p.poo,by:E.me?.()});r.v[0]+=.7;r.v[3]+=.5;gather(p,{p:p.fi,y:1.6},7,'poo')}
 // 看到有趣的事(貓抓到鳥)
 const event=(at,what)=>gather({x:at[0],z:at[2]},at.map(v=>+v.toFixed(2)),what==='crash'?14:8,what);

 /* ---- 貓、鳥在附近走動時,路人和騎士自己會注意到 ---- */
 const ahead=(p,c,more=0)=>{const dx=c.x-p.x,dz=c.z-p.z,s=sin(p.a),k=cos(p.a),f=dx*s+dz*k,l=dx*k-dz*s;return f>.3&&f<2.6+more+p.rider.v*1.15&&abs(l)<.75+more*.1&&c.y<1.2};
 let scan=0;const flew=new Map;
 function notice(dt){ // 只有負責運轉小鎮的那台電腦做這件事
  if(E.boss&&!E.boss())return;const C=E.cats?.()||[];
  for(const c of C)if(c.player&&!c.held)for(const p of riders)if(!p.busy&&p.rider.v>.6&&!((p.petT||0)>now)&&p.rider.seg.lane&&abs(c.x-p.rider.x)<22&&abs(c.z-p.rider.z)<22){seat(p);if(ahead(p,c))go(p,'honk',{c:c.ref})}
  for(const b of E.birds?.()||[])if(b.speed>6)for(const p of folk){const at=p.rider||p;if(p.busy||p.st==='in'||abs(at.x-b.x)>1.4||abs(at.z-b.z)>1.4||(flew.get(p)||0)>now)continue;if(p.rider)seat(p);const h=base(p)+1.62*tall(p);if(hypot(p.x-b.x,h-b.y,p.z-b.z)>b.near)continue;flew.set(p,now+7);go(p,'duck',{side:(b.x-p.x)*cos(p.a)-(b.z-p.z)*sin(p.a)>0?1:-1,by:b.ref});if(b.big)gather(p,{b:b.ref},9)}
  if((scan-=dt)>0)return;scan=.22;
  for(const c of C){if(c.held||c.air||c.group&&!c.group.visible&&!c.player)continue;const v=c.v||0,S0=c.motion?.state,shyR=c.prey?2:v>.9?1.9:1.15;
   for(const p of S.peds){if(p.busy||p.on||p.st!=='walk'&&p.st!=='stay'||(p.petT||0)>now||abs(p.x-c.x)>2.2||abs(p.z-c.z)>2.2)continue;const d=hypot(p.x-c.x,p.z-c.z);
    if(p.likes==='scared'&&d<shyR&&rand()<.5){go(p,'shy',{c:c.ref})}
    else if(p.likes==='love'&&d<2&&v<.9&&!c.prey&&!['Sneak','Wiggle','Pounce','Dive'].includes(S0)&&!busyWith(c)&&rand()<.22)go(p,'pet',{c:c.ref,k:rand()<.5?0:1,long:rnd(4,8)})}}}
 const busyWith=c=>{for(const p of busy)if(p.r?.kind==='pet'&&p.r.cat===c)return true;return false};

 /* ---- 每一小步 ---- */
 function step(p,r,h){
  r.t+=h;R0=r.rng;ACT[r.kind](p,r,h);R0=null;if(!p.r)return;const c=p.rider;
  if(c){ // 還沒停下來:手留在把手上,先煞車,停好再做後面的動作
   if(!p.walkOn&&r.kind!=='duck')c.halt=.3;if(c.v>.8&&!p.walkOn){both(p,r,(e,i)=>rest(r.F,i,p),20);if(r.kind==='poo'||r.kind==='lift')r.t=min(r.t,r.kind==='poo'?.36:.7)}
   r.down=damp(r.down,c.v<.6?1:0,7,h);r.to[0]+=LEAN*(1-.55*r.down);r.tw=clamp(r.tw+r.yv*h,-.85,.85);if(!r.yv)r.tw=damp(r.tw,0,2.5,h)}
  // 軀幹:前傾、側彎、扭轉、蹲。扭轉比較快
  for(let i=0;i<4;i++){const w=i===2?30:i===3?20:17,z=i===2?.62:.5;r.v[i]+=((r.to[i]-r.x[i])*w*w-2*z*w*r.v[i])*h;r.x[i]+=r.v[i]*h}
  if(!c&&!p.walkOn){p.a=wrap(p.a+r.yv*h);for(const[i,q]of[[0,'x'],[1,'z']]){p[q]+=r.s[i]*h;r.s[i]*=exp(-5*h)}const dx=p.x-r.o[0],dz=p.z-r.o[1],l=hypot(dx,dz);const lim=r.lim||.35;if(l>lim){p.x=r.o[0]+dx*lim/l;p.z=r.o[1]+dz*lim/l;r.s=[0,0]}}else r.o=[p.x,p.z];
  const F=pose(p,r);
  // 頭
  let H0=r.nod||[0,0,0];if(r.look){const d=rot(inv(F.q),sub(r.look,add(F.N,[0,.16*F.k,0])));H0=[clamp(atan2(d[0],d[2]),-1.25,1.25),clamp(atan2(-d[1],hypot(d[0],d[2])),-.95,.75),0]}else if(c&&!r.nod)H0=[0,-r.x[0]+.04,0];for(let i=0;i<3;i++)r.h[i]=damp(r.h[i],H0[i],11,h);
  // 手:質點,有慣性
  for(const i of[0,1]){const m=r.hands[i],w=m.w;for(let j=0;j<3;j++){m.v[j]+=((m.to[j]-m.p[j])*w*w-1.1*w*m.v[j])*h;m.p[j]+=m.v[j]*h}const s=world(F,[i?-SH[0]:SH[0],SH[1],0]),d=sub(m.p,s),q=len(d),L=(ARM[0]+ARM[1])*F.k;if(q>L){const n=d.map(v=>v/q);m.p=add(s,n,L);const k=dot(m.v,n);if(k>0)m.v=add(m.v,n,-k)}
   const b=local(F,m.p);if(b[1]>-.05&&b[1]<.6&&abs(b[0])<.25&&abs(b[2])<.17){b[2]=b[2]<0?-.17:.17;m.p=world(F,b)}}
  // 腳:踩著不動,離身體太遠才跨一步。騎士踩踏板,停下來左腳撐地
  const u=r.feet;if(c){for(const i of[0,1])u[i].p=onCar(p,i?PEG(1):lerp(PEG(0),FOOT,smooth(0,1,r.down)))}
  else for(const i of[0,1]){const f=u[i],mv=p.walkOn?p.mv*.2:0,want=add(add([p.x,base(p),p.z],rot(F.pel,[(i?-1:1)*(.1+.05*clamp(r.x[3]*8)-.03*clamp((r.x[3]-.2)*4))*F.k,0,0])),[sin(p.a),0,cos(p.a)],mv),d=hypot(want[0]-f.p[0],want[2]-f.p[2]);if(f.u>=1&&u[1-i].u>=(mv?.75:1)&&d>(mv?.2+mv*.6:r.kind==='shake'?.15:.09)){f.u=0;f.a=f.p}if(f.u<1){f.u=min(1,f.u+h/(mv?.24:.17));const s=smooth(0,1,f.u);f.p=[mix(f.a[0],want[0],s),base(p)+sin(f.u*PI)*.075,mix(f.a[2],want[2],s)]}else f.p[1]=base(p)}
  if(r.g)clinging(p,r,h)}
 function update(dt,frozen){
  now+=dt;E.before?.();const n=max(1,Math.ceil(dt/H-1e-6)),h=dt/n;if(dt>0){let any=false;for(const p of busy)if(p.rider)any=true;if(any)S.poseAll();notice(dt);
   for(const p of busy){if(p.r.kind==='held'){if((p.r.miss=(p.r.miss||0)+dt)>1.6)go(p,'after',{},true);continue}if(frozen&&p.r.g)continue;if(p.st==='in'){if(p.r.g)letgo(p,p.r,[0,0,0],true);if(p.r)end(p);continue}
    // 會自己移動的(車上的、抱著貓走路的):這一格的位移分成小步走,貓才不會被當成瞬間移動
    const X=p.X||[p.x,p.z,p.a];if(p.rider)seat(p);const Y=[p.x,p.z,p.a],glide=(p.rider||p.walkOn)&&hypot(Y[0]-X[0],Y[1]-X[1])<3;
    for(let i=0;i<n&&p.r;i++){if(glide){const u=(i+1)/n;p.x=mix(X[0],Y[0],u);p.z=mix(X[1],Y[1],u);p.a=wrap(X[2]+wrap(Y[2]-X[2])*u)}step(p,p.r,h)}
    p.X=[p.x,p.z,p.a];if(p.r)p.r.F||pose(p,p.r)}}
  for(const p of heads){const L=p.look;let a=0,b=0;if(p.busy){heads.delete(p);continue}if(L){if(L.wait>0)L.wait-=dt;else{const q=seek(L.at)||[p.x,1.6,p.z],k=tall(p),x=q[0]-p.x,z=q[2]-p.z,w=wrap(atan2(x,z)-p.a);if(p.st==='stay')p.want=atan2(x,z);if(abs(w)<2.3){a=clamp(w,-1.2,1.2);b=clamp(atan2(base(p)+1.56*k-q[1],hypot(x,z)),-.8,.6)}if((L.t-=dt)<0)p.look=null}}
   p.hy=damp(p.hy||0,a,6,dt);p.hp=damp(p.hp||0,b,6,dt);if(!p.look&&abs(p.hy)<.01&&abs(p.hp)<.01){p.hy=p.hp=0;heads.delete(p)}}}

 /* ---- 連線 ---- */
 const fine=v=>typeof v==='number'?Number.isFinite(v)&&abs(v)<1e10:v===null||typeof v==='boolean'||typeof v==='string'&&v.length<40||Array.isArray(v)&&v.length<=4&&v.every(x=>typeof x==='number'&&Number.isFinite(x))||typeof v==='object'&&Object.values(v).every(x=>typeof x==='number'||typeof x==='string'&&x.length<40);
 // 別台電腦說某個人開始反應了
 function remote(m){
  if(m.e==='look'){if(!fine(m.at)||!Array.isArray(m.L))return;for(const q of m.L.slice(0,60)){const o=folk[q[0]];if(o&&!o.busy&&o.st!=='in'){o.look={at:m.at,wait:clamp(+q[1]||0,0,2),t:clamp(+q[2]||2,0,5)};heads.add(o)}}return}
  const p=folk[m.i];if(!p||p.r?.g)return;if(p.st==='in')p.st='stay';if(m.e==='hold'){if(p.r?.kind!=='held')go(p,'held',{},true);p.r.miss=0;return}
  if(m.e!=='go'||!ACT[m.k]||OWN.has(m.k)||!m.o||!Object.values(m.o).every(fine))return;if(!p.rider&&fine(m.p)&&m.p?.length===3){if(p.r)p.r.o=[m.p[0],m.p[1]];[p.x,p.z,p.a]=m.p}p.bare=now+.6;
  const r=go(p,m.k,m.o,true);if(m.k==='poo'){r.v[0]+=.7;r.v[3]+=.5}if(m.k==='bye'||m.k==='after'){p.shy=now+.9;p.petT=now+30;if(m.k==='after')p.wary=now+60}}
 // 我的貓抓著的人現在的姿勢,跟著貓的姿勢一起送。座標都相對於這個人站的位置和方向
 const HOLD=26;
 function wearing(g){const p=g.ped,r=p.r;if(!r||r.g!==g)return null;const L=v=>{const x=v[0]-p.x,z=v[2]-p.z,c=cos(p.a),s=sin(p.a);return[c*x-s*z,v[1],s*x+c*z]};return[p.fi,(p.walkOn?1:0)|(p.on?2:0)|r.face<<2,p.x,p.z,p.a,...r.x,r.tw||0,...r.h,...L(r.hands[0].p),...L(r.hands[1].p),...L(r.feet[0].p),...L(r.feet[1].p),p.pi||0]}
 function wear(q){const p=folk[q[0]];if(!p||p.r?.g||p.r?.kind!=='held'&&p.bare>now)return null;if(p.st==='in')p.st='stay';const r=p.r?.kind==='held'?p.r:go(p,'held',{},true),f=q[1];r.miss=0;r.F=null;
  if(p.rider){seat(p);if(!(f&1))p.rider.halt=.3}else{p.x=q[2];p.z=q[3];p.a=q[4];if(p.path){p.pi=clamp(q[25]|0,0,p.path.length-1);const w=f&2&&p.path[p.pi].e.cw||null;if((p.on||null)!==w){if(p.on)p.on.peds--;p.on=w;if(w)w.peds++}}}
  r.o=[p.x,p.z];r.x=q.slice(5,9);r.tw=q[9];r.h=q.slice(10,13);r.face=clamp(f>>2&7,0,5);const W=i=>{const c=cos(p.a),s=sin(p.a),[x,y,z]=q.slice(i,i+3);return[p.x+c*x+s*z,y,p.z-s*x+c*z]};for(const i of[0,1]){r.hands[i].p=W(13+i*3);r.feet[i].p=W(19+i*3)}pose(p,r);return p}
 // 車撞到動物:按喇叭;機車騎士自己也嚇到
 const shock=(R,c)=>{const p=c.t==='scooter'&&riders.find(q=>q.rider===c);if(p){seat(p);if(!p.busy)go(p,'gasp',{at:R.at.map(v=>+v.toFixed(2)),wait:.1})}else setTimeout(()=>horn(R.at),260);event(R.at,'crash')};
 const kindOf=p=>p.r?OWN.has(p.r.kind)?2:1:0,quit=p=>{if(p.r&&!p.r.g)end(p)};

 /* ---- 大便有沒有打到人:這一小段路 o → d 穿過頭或軀幹 ---- */
 function strike(o,d,L){
  for(const p of folk){if(p.rider&&abs(p.rider.x-d[0])<3&&abs(p.rider.z-d[2])<3)seat(p);if(p.st==='in'||abs(p.x-d[0])>1.2||abs(p.z-d[2])>1.2)continue;const F=frame(p),top=F.N[1]+.4*F.k;if(d[1]>top||o[1]<F.P[1]-.1)continue;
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
  let nc=0,nh=0;phones.length=0;
  folk.forEach((p,i)=>{const car=p.rider;if(p.st==='in'||!see(car||p)){p.gw=p.mv?1:0;return}const k=tall(p),r=p.r,c=tint[i],j=n*2;let N,h;
   if(r?.F||car){const F=r?.F||frame(p),fw=rot(F.pel,car?[0,.75,.6]:[0,0,1]),fb=rot(F.q,[0,0,1]);set(mB,n,F.P,F.q,k);N=F.N;h=F.h;
    for(const s of[0,1]){const g=s?-1:1,a=add([p.x,car?base(p)+.84:base(p)+(.84-r.x[3])*k,p.z],rot(F.pel,[g*.1*k,0,0])),[b,q]=reach(a,r?r.feet[s].p:onCar(p,PEG(s)),LEG[0]*k,LEG[1]*k,fw);bone(mT,j+s,a,b,fw,k);bone(mS,j+s,b,q,rot(F.pel,[0,0,1]),k);
     const u=world(F,[g*SH[0],SH[1],0]),[m,w]=reach(u,r?r.hands[s].p:onCar(p,BAR(s)),ARM[0]*k,ARM[1]*k,rot(F.q,[g*.7,-.55,-.5]));bone(mU,j+s,u,m,fb,k);bone(mA,j+s,m,w,fb,k)}
    if(car){set(mC,nc,N,h,k);mC.setColorAt(nc++,HELM[p.c2*HELM.length|0])}if(r?.phone&&nh<16)set(mP,nh++,add(lerp(r.hands[0].p,r.hands[1].p,.5),rot(F.h,[0,.05,.01])),F.h,k)}
   else{const y=base(p),a=p.a,g=p.gw=damp(p.gw??0,p.mv?1:0,12,dt),w=sin(p.ph)*.55*g,q=cos(p.ph),b=y+abs(q)*.04*g,X=cos(a)*k,Z=-sin(a)*k;put(mB,n,p.x,b+HIP*k,p.z,a,k,k,k);N=[p.x,b+(HIP+NECK)*k,p.z];h=p.hy||p.hp?qm(qy(a),qm(qy(p.hy||0),qx(p.hp||0))):null;
    for(const s of[0,1]){const o=s?-1:1,v=w*o,x=p.x+X*.1*o,z=p.z+Z*.1*o,H0=b+.84*k,l=LEG[0]*k;leg(mT,j+s,x,H0,z,a,v,k);leg(mS,j+s,x-l*sin(a)*sin(v),H0-l*cos(v),z-l*cos(a)*sin(v),a,v+.62*g*max(0,-q*o),k);
     const A=-v*.75,x1=p.x+X*SH[0]*o,z1=p.z+Z*SH[0]*o,y1=b+(HIP+SH[1])*k,m=ARM[0]*k;leg(mU,j+s,x1,y1,z1,a,A,k);leg(mA,j+s,x1-m*sin(a)*sin(A),y1-m*cos(A),z1-m*cos(a)*sin(A),a,A-.1-.25*g,k)}}
   if(h)set(mH,n,N,h,k);else put(mH,n,N[0],N[1],N[2],p.a,k,k,k);
   const x=cx-N[0],y=cy-N[1],z=cz-N[2];if(x*x+y*y+z*z<(r?3600:900)){const d=h?rot(h,[0,0,1]):[sin(p.a),0,cos(p.a)];if(d[0]*x+d[1]*y+d[2]*z>0){const K=r?r.face:0,o=mF[K];if(f[K]<o.instanceMatrix.count){if(h)set(o,f[K]++,N,h,k);else put(o,f[K]++,N[0],N[1],N[2],p.a,k,k,k)}}}
   mB.setColorAt(n,c[0]);mH.setColorAt(n,c[2]);for(const s of[0,1]){mU.setColorAt(j+s,c[0]);mA.setColorAt(j+s,c[2]);mT.setColorAt(j+s,c[1]);mS.setColorAt(j+s,c[1])}n++});
  for(const o of all){o.count=o===mB||o===mH?n:n*2;o.visible=n>0;o.instanceMatrix.needsUpdate=o.instanceColor.needsUpdate=true}for(const[o,q]of[[mC,nc],[mP,nh]]){o.count=q;o.visible=q>0;if(q)o.instanceMatrix.needsUpdate=true}mC.instanceColor.needsUpdate=true;mF.forEach((o,i)=>{o.count=f[i];o.visible=f[i]>0;if(f[i])o.instanceMatrix.needsUpdate=true})}
 return{riders,folk,hosts:folk,shock,remote,wearing,wear,HOLD,kindOf,quit,event,go,update,draw,near,touch,place,foot,release,strike,hit,stick,frame,busy,voice,spin,rot,get now(){return now}}
};
