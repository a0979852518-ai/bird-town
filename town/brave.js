/* 路人反殺:拿起手邊的東西、圍上來、一起打。
   誰敢上:brave() 看個性、身邊有幾個人、對方剩多少血、鬧得多大(heat)、自己傷得多重。沒膽了就跑。
   武器:看身分和天氣,同一個人每次拿的一樣。出手前會先舉起來,看得到就躲得掉;打到誰看武器的尖端有沒有碰到你。
   連線:要不要上、什麼時候出手由運轉小鎮的那台決定(go、swing),每台都演同一下;有沒有打中,由被打的人自己的電腦判斷。
   小孩不會參加。 */
window.TownBrave=function(K,F0){'use strict';
 const {E,E2,THREE,C,mk,inst,T,hand,both,turnTo,voice,world,rest,once,go,way,thump,rnd,rand,hash,folk,out,base}=K,{turn,done,steer,dash,halt,foe,leg,spry,WHO,things,MT,NAME,boss,HM}=F0,{sin,cos,hypot,abs,min,max,atan2,exp,PI,floor}=Math;
 const clamp=(v,a=0,b=1)=>v<a?a:v>b?b:v,mix=(a,b,t)=>a+(b-a)*t,smooth=(a,b,x)=>{x=clamp((x-a)/(b-a));return x*x*(3-2*x)},wrap=a=>atan2(sin(a),cos(a)),add=(a,b,k=1)=>[a[0]+b[0]*k,a[1]+b[1]*k,a[2]+b[2]*k],sub=(a,b)=>[a[0]-b[0],a[1]-b[1],a[2]-b[2]],lerp=(a,b,t)=>[mix(a[0],b[0],t),mix(a[1],b[1],t),mix(a[2],b[2],t)],unit=a=>{const l=hypot(...a)||1;return[a[0]/l,a[1]/l,a[2]/l]},far=(p,x,z)=>hypot(p.x-x,p.z-z);

 /* ---- 武器 ---- 握的地方是原點,往 +Y 是尖端。hit:打熊、貓和老鷹、麻雀各扣多少;T:一下要多久;down:多容易把小動物打倒 */
 const WOOD=C(0x9a6b3f),DARK=C(0x3a3f46),RED=C(0xc23a2e),STEEL=C(0xb9c0c6),STRAW=C(0xd9b45a),BLUE=C(0x2f5f9e);
 const ARMS=[
  {name:'雨傘',len:.72,T:.82,hit:[6.5,14,24],down:.35,g:g=>{g.frus(0,-.13,0,.035,.05,.03,.03,.14,DARK,{bot:1});g.frus(0,.01,0,.05,.05,.115,.115,.1,BLUE);g.frus(0,.11,0,.115,.115,.03,.03,.5,BLUE);g.frus(0,.61,0,.014,.014,.01,.01,.12,STEEL)}},
  {name:'木棍',len:.82,T:.86,hit:[9.5,20,30],down:.6,g:g=>{g.frus(0,-.12,0,.036,.036,.05,.05,.95,WOOD,{bot:1})}},
  {name:'掃把',len:1.02,T:.96,hit:[6.5,13,26],down:.45,g:g=>{g.frus(0,-.42,0,.03,.03,.03,.03,1.2,WOOD,{bot:1});g.frus(0,.76,0,.07,.05,.3,.08,.3,STRAW,{bot:1})}},
  {name:'折凳',len:.5,T:1.18,two:1,hit:[14,27,36],down:.95,g:g=>{for(const x of[-.13,.13]){g.frus(x,-.1,0,.025,.03,.025,.03,.62,STEEL,{bot:1});g.frus(x,.1,.09,.025,.03,.025,.03,.34,STEEL,{bot:1})}g.frus(0,.4,.03,.33,.3,.33,.3,.05,RED,{bot:1})}},
  {name:'拐杖',len:.74,T:.9,hit:[5.5,12,22],down:.35,g:g=>{g.frus(0,-.03,0,.028,.028,.024,.024,.78,WOOD,{bot:1});g.frus(0,-.07,.045,.034,.15,.034,.13,.04,WOOD,{bot:1})}},
  {name:'大鎖',len:.44,T:.84,hit:[11,22,32],down:.7,g:g=>{g.frus(0,-.09,0,.05,.05,.05,.05,.12,DARK,{bot:1});for(const x of[-.06,.06])g.frus(x,.02,0,.026,.026,.026,.026,.36,STEEL);g.frus(0,.37,0,.17,.05,.17,.05,.055,RED,{bot:1})}}],
  FIST={name:'拳頭',len:.04,T:.68,hit:[4,9,16],down:.3},KICK={T:.66,hit:[5,11,20],down:.55},UMB=0,CANE=4,LOCK=5;
 const brick=MT.length;MT.push(prop(mk(g=>g.frus(0,-.045,0,.21,.1,.21,.1,.085,C(0xa8553a),{bot:1})),14));NAME[brick]='磚塊';const first=MT.length,mesh=ARMS.map(a=>prop(mk(a.g),14)),loose=ARMS.map(a=>{const m=prop(mk(a.g),14);MT.push(m);return m});
 function prop(geo,n){const o=inst(geo,n),w=C(0xffffff);for(let i=0;i<n;i++)o.setColorAt(i,w);o.instanceMatrix.setUsage(THREE.DynamicDrawUsage);o.count=0;o.visible=false;return o}
 // 這個人手邊會有什麼。下雨天撐著傘的人就用傘
 const umbrella=p=>!p.mount&&hash(p,.7320508)<.74,raining=()=>(E.rain?.()||0)>.06;
 const own=p=>p.mount?LOCK:raining()&&umbrella(p)?UMB:p.role==='elder'?CANE:p.role==='clerk'?(hash(p,.5497)<.5?2:3):p.role==='worker'?(hash(p,.5497)<.4?UMB:1):hash(p,.5497)<.4?2:hash(p,.5497)<.75?1:3;
 // 小動物有時候直接用手腳;拿不了東西的人也是
 const armFor=(p,f)=>(p.off?.armR||(p.inj?.armR||0)>.5)?-1:f.kind==='bear'||f.kind==='eagle'||hash(p,.8191)<.62?own(p):-1;

 /* ---- 膽子 ---- */
 const heat=new Map,seenHit=new Map,fighters=(k,x)=>{const o=[];for(const q of E2.busy)if(q!==x&&q.r?.by===k&&(q.r.kind==='fight'||q.r.kind==='throw'))o.push(q);return o};
 function brave(p,f,n=fighters(f.ref,p).length){const j=p.inj||{};if(p.kid||(p.off?.armL&&p.off?.armR))return-1;return({angry:.8,calm:.52,love:.3,scared:.06}[p.likes]??.4)-(p.role==='elder'?.12:0)+min(.42,n*.12)+(1-(f.hp??1))*.5+min(.24,(heat.get(f.ref)||0)*.08)-(f.kind==='bear'?.2:0)-(f.kind==='bear'&&f.mood>=3?.08:0)-max(leg(p),(j.armR||0)*.6,(j.face||0)*.8)*.55-(p.lost||0)*2.2}

 /* ---- 打 ---- */
 const near=(p,f)=>{let b=null,d=9e9;for(const q of f.pts||[[f.p,f.r]]){const l=far(p,q[0][0],q[0][2])-q[1];if(l<d){d=l;b=q}}return b};
 function swing(p,style){const m=p.r.z;m.s=0;m.style=style;m.n=(m.n||0)+1;m.hit=false}
 function strike(p,r,f,A,a,b,part){ // a→b 這一段有沒有碰到牠
  for(const[c,R,head]of f.pts||[[f.p,f.r]]){const d=sub(b,a),u=clamp(((c[0]-a[0])*d[0]+(c[1]-a[1])*d[1]+(c[2]-a[2])*d[2])/(d[0]*d[0]+d[1]*d[1]+d[2]*d[2]||1)),q=add(a,d,u),l=hypot(...sub(q,c));if(l>R+.09)continue;
   const k=f.kind==='bear'?0:f.kind==='bird'?2:1,to=atan2(c[0]-p.x,c[2]-p.z),crit=head&&k===0&&rand()<.45,n=A.hit[k]*(p.role==='elder'?.8:1)*rnd(.85,1.15)*(crit?1.6:1)*(k?1:.88),v=[.35,3.6,4.6][k],up=[.05,1.7,2][k];thump(q,.75);E2.whack?.(q,f.kind,n);
   E.struck?.(r.by,{v:[sin(to)*v,up,cos(to)*v],n,why:`被${WHO(p)}${part==='foot'?'踢中':A===FIST?'打了一拳':`用${A.name}打中${crit?'鼻子':''}`}`,by:'m'+p.fi,let:(crit?.42:.2)*(A===FIST?.8:1),npc:1,down:A.down});return true}return false}
 function fight(p,r,h){
  const F=r.F,t=r.t,m=r.z,f=foe(r.by),B=boss();p.walkOn=false;
  if(!f){if(E.slain?.(r.by)&&(m.n||r.help)&&!m.over){m.over=1;if(B){go(p,'cheer',{by:r.by});return}}if(B||t>24)done(p,r,12);else halt(p,r,h);return}
  const q=near(p,f),c=q[0],d=far(p,c[0],c[2]),y=c[1]-base(p),big=f.kind==='bear',low=y<.62;r.face=3;r.look=c;
  if(m.w===undefined){m.w=p.arm?p.arm.k:armFor(p,f);m.cd=rnd(.05,.45);if(m.w>=0&&!p.arm)p.arm={k:m.w,d:[0,1,0],u:0,fi:p.fi};if(r.by===E.me?.()&&m.w>=0&&!p.warned){p.warned=true;warn(p,ARMS[m.w].name)}}
  if(once(r,'a'))voice(p,r.help?'yell':'hey');const W=m.w>=0&&p.arm?ARMS[p.arm.k]:null,A=W||FIST;if(p.arm)p.arm.u=min(1,p.arm.u+h/.5);
  // 還敢不敢打(運轉的那台決定)
  if(B&&(m.ask=(m.ask??.8)-h)<0){m.ask=.7;const n=brave(p,f);if(t>26||d>24||E2.cant(p)||(p.lost||0)>.27){done(p,r);return}if(n<.2){go(p,leg(p)>.5?'cower':'flee',{by:r.by});return}}
  if(!B&&t>30){done(p,r);return}
  const R=q[1]+(W?.34+W.len*.62:.62),reach=y<2.15||p.gy>1;
  if(!reach){m.up=(m.up||0)+h;if(m.up>1.3&&B){go(p,p.off?.armR?'cower':'throw',{by:r.by,help:r.help?1:0});return}}else m.up=0;
  m.cd-=h;const busy_=m.s!==undefined;
  if(!busy_){
   // 走過去:每個人挑一個方位,把牠圍起來
   if((m.pick=(m.pick||0)-h)<=0){m.pick=.35;let a=atan2(p.x-c[0],p.z-c[2]);for(const o of fighters(r.by,p)){const w=wrap(a-atan2(o.x-c[0],o.z-c[2]));if(abs(w)<.85)a+=(w>=0?1:-1)*(.85-abs(w))*.6}m.a=a}
   const back=m.cd>.25&&d<R+(big?.55:.1)?big?.75:.2:0,gx=c[0]+sin(m.a)*(R*.9+back),gz=c[2]+cos(m.a)*(R*.9+back),g=hypot(gx-p.x,gz-p.z);
   if(back&&d<R*.95+back){const a=atan2(p.x-c[0],p.z-c[2]);r.lim=1e9;r.run=0;turnTo(p,r,c,8);if(way(p.x+sin(a)*.6,p.z+cos(a)*.6))r.s=[sin(a)*1.35*spry(p),cos(a)*1.35*spry(p)]} // 打完退一步
   else if(d>R+.1||g>.75&&d>R*.8){const a=steer(p,r,h,atan2(gx-p.x,gz-p.z),min(3.4,max(.6,g)));if(g>1.3)dash(p,r,h,a,min(r.help?4.1:3.7,1.1+g)*spry(p));else{r.lim=1e9;r.run=0;turnTo(p,r,c,8);r.s=[sin(a)*1.7*spry(p),cos(a)*1.7*spry(p)]}if(r.stuck&&t>4&&B&&d>R+1.2){go(p,'throw',{by:r.by,help:r.help?1:0});return}}
   else{halt(p,r,h);turnTo(p,r,c,8)}
   guard(p,r,F,W,t);
   if(B&&m.cd<0&&reach&&d<R+.16&&abs(wrap(atan2(c[0]-p.x,c[2]-p.z)-p.a))<.55&&(!W||p.arm.u>=1)){const k=low&&leg(p)<.35&&(!W||rand()<.22)?3:W?W.two?0:p.arm.k===UMB||p.arm.k===CANE?rand()<.5?2:1:rand()<.6?0:1:4;swing(p,k);E.tell?.({e:'swing',i:p.fi,k});if(rand()<.6)voice(p,rand()<.6?'yell':'hey')}}
  if(m.s!==undefined){
   m.s+=h;const X=m.style===3?KICK:A,u=m.s/X.T,wind=smooth(0,.34,u)*(1-smooth(.36,.5,u)),hit=smooth(.36,.54,u)*(1-smooth(.68,1,u)),on=u>.38&&u<.62;turnTo(p,r,c,u<.4?7:2.5);if(u<.5&&d>R*.85&&d<R+.6){const a=atan2(c[0]-p.x,c[2]-p.z);r.lim=1e9;if(way(p.x+sin(a)*.4,p.z+cos(a)*.4))r.s=[sin(a)*1.5,cos(a)*1.5]}else if(u<.6)halt(p,r,h);
   if(m.style===3){r.hop=u<.95?[0,mix(.1,clamp(y,.12,.6),hit)+.12*wind,mix(-.24,.64,smooth(.3,.5,u)*(1-smooth(.66,.95,u)))]:null;T(r,mix(.1,-.28,hit),0,-.22*hit,.06);both(p,r,(e,i)=>i&&W?world(F,[-.34,.5,.05]):world(F,[e*.4,.42,.05]),16);if(p.arm)p.arm.to=[-.1,.95,-.2];if(!m.hit&&on)m.hit=strike(p,r,f,KICK,r.feet[0].p,r.feet[0].p,'foot')}
   else if(m.style===4){const i=p.off?.armR?0:p.off?.armL?1:m.n%2,e=i?-1:1;T(r,mix(.04,.24,hit)+(low?.4:0),0,e*(-.5*wind+.62*hit),.06+(low?.22:0));hand(r,i,lerp(world(F,[e*mix(.18,.36,wind),mix(.5,.46,wind),mix(.24,-.1,wind)]),d<1.9?c:world(F,[0,.5,.6]),hit*.96),hit>.1?34:22);hand(r,1-i,world(F,[-e*.15,.55,.28]),18);if(!m.hit&&on)m.hit=strike(p,r,f,FIST,r.hands[i].p,r.hands[i].p)}
   else{ // 0 從頭上往下砸、1 橫著掃、2 往前戳
    const H=[[-.16,.98,-.12],[-.46,.55,-.12],[-.3,.38,-.16]][m.style],aim=sub(c,add(F.N,[0,-.08,0])),l=hypot(...aim)||1,S=world(F,[-.1,.42,.1]),to=add(S,unit(sub(c,S)),min(.5,l*.5));T(r,mix(0,-.2,wind)+hit*(low?.82:.34),.1*wind,-.7*wind+(m.style===1?.75:.42)*hit,.05+hit*(low?.26:.07));
    hand(r,1,lerp(world(F,H),to,smooth(.34,.5,u)*(1-smooth(.74,1,u))),u<.34?18:38);hand(r,0,W?.two?add(r.hands[1].p,p.arm.d,.16):world(F,[.24,.42,.3*(1-hit)]),W?.two?40:14);
    p.arm.to=u<.36?[[-.05,.55,-.85],[-.8,.35,-.5],[0,.1,1]][m.style]:null;p.arm.at=u>=.36&&u<.72?c:null;p.arm.q=u<.36?13:m.style===2?30:26;if(!m.hit&&on)m.hit=strike(p,r,f,A,r.hands[1].p,add(r.hands[1].p,p.arm.d,A.len))}
   if(u>=1){m.s=undefined;r.hop=null;m.cd=(W?rnd(.55,1.25):rnd(.3,.85))*(p.role==='elder'?1.35:1);if(p.arm)p.arm.at=p.arm.to=null;if(B&&!r.help&&!big&&m.n>=(p.likes==='angry'?9:5)&&(heat.get(r.by)||0)<.8){done(p,r,18)}}}}
 // 沒出手時:武器舉在胸前;空手就握拳
 function guard(p,r,F,W,t){if(r.run>.4){if(!W)both(p,r,e=>world(F,[e*.17,.5,.27]),16);else{hand(r,1,world(F,[-.3,.52,.16]),18);hand(r,0,W.two?add(r.hands[1].p,p.arm.d,.16):world(F,[.26,.35,.1+.2*sin((r.stride||0)*2*PI)]),16);p.arm.to=[-.1,.95,-.05]}return}
  const g=sin(t*8+p.fi);T(r,.08,.03*g,.05*g,.07);if(!W){both(p,r,(e,i)=>world(F,[e*.15,.55+.02*sin(t*9+i),.3-.05*i]),20);return}hand(r,1,world(F,[-.22,.46+.02*g,.26]),18);hand(r,0,W.two?add(r.hands[1].p,p.arm.d,.16):world(F,[.2,.5,.3]),W.two?30:16);p.arm.to=[.12,.86,.42+.08*g]}
 // 打贏了:舉起手歡呼
 function cheer(p,r,h){const F=r.F,t=r.t,f=E.where?.(r.by);p.walkOn=false;halt(p,r,h);r.face=4;r.look=f&&t<1?f:null;const u=t*2*PI*1.7+p.fi,j=max(0,sin(u));if(once(r,'a')||t>1.3&&once(r,'b'))voice(p,'yay');T(r,-.1,0,.05*sin(u),.1-.12*j);both(p,r,(e,i)=>world(F,[e*.3,(i||!p.arm?.88:.7)+.1*j,.1]),20);if(p.arm){p.arm.to=[-.15,.98,.05];p.arm.at=null}if(t>2.6+hash(p,.41)*1.4)done(p,r,0)}
 let told=0;const warn=(p,n)=>{if(E2.now-told<5)return;told=E2.now;E.say?.(`${WHO(p)}拿著${n}過來了！`)};

 /* ---- 圍攻 ---- 運轉的那台決定誰加入。只要有人被攻擊,附近有膽子的大人就會過來 */
 const FREE=new Set(['gasp','photo','call','wary','giggle','brace','flee','after']);let scan=0;
 function rally(dt){
  if((scan-=dt)>0)return;const step=.42-scan;scan=.42;const H=HM();if(!H)return;
  for(const V of H.hurt.values()){if(!V.p||!V.by)continue;const s=seenHit.get(V.k);if(V.hitAt!==undefined&&s?.at!==V.hitAt||V.dead&&!s?.dead)heat.set(V.by,min(4,(heat.get(V.by)||0)+(V.dead&&!s?.dead?1.1:V.p.r?.tiny?.02:.3)));seenHit.set(V.k,{at:V.hitAt,dead:V.dead})}
  for(const k of seenHit.keys())if(!H.hurt.has(k))seenHit.delete(k);
  for(const[k,w]of heat){const n=w*exp(-step/40);if(n<.12){heat.delete(k);continue}heat.set(k,n);if(n<.28)continue;const f=foe(k);if(!f)continue;
   const L=fighters(k),cap=k[0]==='b'?2:f.kind==='bear'?min(5,1+n*2):f.kind==='eagle'?min(4,1+n*1.4):f.kind==='cat'?min(3,.6+n):min(2,.3+n*.8);if(L.length>=floor(cap))continue;
   const S=f.kind==='bear'?20:14;let b=null,s0=-9;for(const q of out){if(q.kid||q.on||q.st==='in'||q.st==='foot'&&!q.mount||q.rider||q.r?.g||q.busy&&!FREE.has(q.r?.kind)||q.tired>E2.now)continue;const d=far(q,f.p[0],f.p[2]);if(d>S)continue;const v=brave(q,f,L.length);if(v<.42+.1*hash(q,.927))continue;const s=v-d*.03;if(s>s0){s0=s;b=q}}
   if(!b)continue;b.tired=E2.now+20;go(b,hash(b,.6641)<.2&&L.length?'throw':'fight',{by:k,help:1})}}

 /* ---- 每一格:武器的方向、畫出來、掉到地上 ---- */
 const M=new THREE.Matrix4(),armed=new Set;
 function tick(dt){
  if(boss()&&api.on)rally(dt);const n=ARMS.map(()=>0);
  for(const p of E2.busy)if(p.arm)armed.add(p);
  for(const p of armed){const a=p.arm,r=p.r;if(!a){armed.delete(p);continue}if(!r||p.st==='in'||p.rider){p.arm=null;p.warned=false;armed.delete(p);continue}
   if(r.kind==='down'||p.off?.armR){const at=r.J?.wr?.[1]||[p.x,.8,p.z];things.push({k:first+a.k,p:[...at],v:[rnd(-1,1),1.2,rnd(-1,1)],w:[rnd(-5,5),rnd(-3,3),rnd(-5,5)],q:quat(a.d),by:p.fi,foe:null,t:0,hit:true});if(things.length>36)things.shift();p.arm=null;armed.delete(p);continue}
   const F=r.F;if(!F||!r.hands[1])continue;const H=r.hands[1].p,to=a.at?unit(sub(a.at,H)):K.rotQ(F.q,unit(a.to||[-.1,.97,.1]));if(r.kind!=='fight'&&r.kind!=='cheer'){a.to=[-.05,-.85,.35];a.at=null}const k=1-exp(-(a.q||12)*dt);a.d=unit(add(lerp(a.d,to,k),[1e-4,0,0]));
   const o=mesh[a.k],i=n[a.k];if(i>=14||a.u<.35)continue;const s=smooth(.35,1,a.u);n[a.k]++;basis(o,i,H,a.d,K.rotQ(F.q,[0,0,1]),s)}
  mesh.forEach((o,i)=>{if(n[i]||o.count){o.count=n[i];o.visible=n[i]>0;o.instanceMatrix.needsUpdate=true}})}
 const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
 function basis(o,i,p,Y,f,k){let X=cross(Y,f);X=hypot(...X)<1e-3?[1,0,0]:unit(X);const Z=cross(X,Y),m=o.instanceMatrix.array,e=i*16;for(let j=0;j<3;j++){m[e+j]=X[j]*k;m[e+4+j]=Y[j]*k;m[e+8+j]=Z[j]*k;m[e+12+j]=p[j]}m[e+3]=m[e+7]=m[e+11]=0;m[e+15]=1}
 const q0=new THREE.Quaternion(),v0=new THREE.Vector3(),v1=new THREE.Vector3(0,1,0),quat=d=>q0.setFromUnitVectors(v1,v0.set(...d)).toArray();
 // 連線:運轉的那台說某個人出手了
 function remote(d){const p=folk[d.i];if(!p||boss()||!Number.isInteger(d.k)||d.k<0||d.k>4)return;const r=p.r;if(r?.kind!=='fight'||r.z.w===undefined||d.k<3&&!p.arm)return;if(p.arm)p.arm.u=1;swing(p,d.k)}
 const api={on:true, /* 測試別的東西時可以關掉圍攻 */ ACT:{fight,cheer},brave,rally,tick,remote,heat,ARMS,brick,umbrella,own,fighters,raining};return api};
