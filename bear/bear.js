/* 棕熊 2/5:身體。玩家和 AI 用同一隻 Bear:外面只說「想往哪裡、多快」(drive)和「做什麼動作」(start),
   加速、煞車、轉彎半徑、體力、上下坡、碰牆、攻擊判定、受傷都在這裡算,所以兩邊的熊一樣重。
   動作的 Root 位移在這裡走,而且只走一次;碰到牆就停,動作播完停在哪裡就是哪裡。 */
(function(){'use strict';
const PET=window.PET,BEAR=window.BEAR,{Q,math:{clamp,mix,smooth,wrap,damp}}=PET,{sin,cos,hypot,abs,min,max,atan2,ceil,exp,sqrt,PI,sign}=Math,G=9.8,STEP=1/120,UP=[0,1,0];
const add=(a,b,k=1)=>[a[0]+b[0]*k,a[1]+b[1]*k,a[2]+b[2]*k],sub=(a,b)=>[a[0]-b[0],a[1]-b[1],a[2]-b[2]],dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2],len=a=>hypot(a[0],a[1],a[2]),unit=a=>{const l=len(a)||1;return[a[0]/l,a[1]/l,a[2]/l]};
let count=0;
const frame=(group,p,q,k)=>{const[x,y,z,w]=q,e=group.matrix.elements;e[0]=k*(1-2*(y*y+z*z));e[1]=k*2*(x*y+z*w);e[2]=k*2*(x*z-y*w);e[4]=k*2*(x*y-z*w);e[5]=k*(1-2*(x*x+z*z));e[6]=k*2*(y*z+x*w);e[8]=k*2*(x*z+y*w);e[9]=k*2*(y*z-x*w);e[10]=k*(1-2*(x*x+y*y));e[12]=p[0];e[13]=p[1];e[14]=p[2];group.matrixWorldNeedsUpdate=true};

class Bear{
 /* E:{town, people, harm, fx, sound, cars, note?, strike(bear,事件,前一刻的形狀,這一刻的形狀,h), body?(撞到東西)…} */
 constructor(E,kit,ref){
  this.E=E;this.ref=ref;this.kind='bear';this.cat=true;this.t_='bear';this.profile=kit.profile;this.motion=new BEAR.Motion(kit.model,kit.profile);this.group=this.motion.body.group;this.group.matrixAutoUpdate=false;this.box=kit.profile.box;this.town=Object.create(E.town);if(ref==='p'&&window.TownWade)this.town.wading=this.sw=new window.TownWade('bear');this.town.live=[];this.town.trees=[];this.town.wait=0;
  this.hp=this.profile.play.hp;this.stamina=1;this.seen=2;this.drive={dir:null,go:0,hard:false,look:[0,0,1]};this.hulls=this.profile.hull.map(([b,z,y,r])=>({b:this.motion.m.id[b],f:z,x:0,z:0,y,r,head:b==='Head'}));this.id=++count}
 get x(){return this.p[0]} get y(){return this.p[1]} get z(){return this.p[2]} get facing(){return[sin(this.a),0,cos(this.a)]}
 get speed(){return abs(this.v)} get tired(){return this.blown?1:1-smooth(.05,.35,this.stamina)} get up(){return this.act?.clip==='RearUp'&&this.act.t>.7&&this.act.t<3.4}
 place(at,a){this.p=[...at];this.a=a;this.v=this.w=this.acc=0;if(this.grip||this.morsel)this.unhand();this.act=this.next=null;this.hold_=false;this.mode='ground';this.vy=0;this.high=at[1];this.tilt=0;this.grade=0;this.shove=[0,0];this.limp=this.ease=null;this.dead=false;this.deadT=0;this.why='';this.flash=0;this.calmT=0;this.t=0;this.blown=false;this.safe=[...at];this.out=null;this.checkT=0;this.bumpAt=this.hurtAt=this.flinchAt=this.hitAt=this.dealtAt=this.toldAt=-9;this.tramT=0;this.hitBy=new Map;this.ran=new Map;this.slope=0;this.town.wait=0;this.motion.forget();this.q=Q.axis(0,1,0,a);this.show=[...at];this.mid=add(at,UP,.8);this.measure()}
 say(t){this.E.note?.(t,this)}
 tell(t){if((this.toldAt||-9)<this.t-2.5){this.toldAt=this.t;this.say(t)}}
 cry(k,p=1,at){BEAR.sound?.(this.E,k,p,at||this.mouth())}
 mouth(){return this.motion.point(this.where,'Jaw',[0,0,.12])}
 // 兩眼中間:咬著的人和手腳不會穿進熊的臉(也不會擋進第一人稱的眼睛)
 skull(){return this.motion.point(this.where,'Head',this.profile.view.eye)}
 get where(){return{p:this.show,q:this.q,k:this.profile.scale}}

 /* ---- 動作 ---- */
 // 現在能不能開始別的動作
 get rising(){return!!this.ease&&this.ease.t<this.ease.T*.72} // 正在從地上爬起來
 get free(){const A=this.act;return this.mode==='ground'&&!this.rising&&!this.grip&&(!A||A.t>=A.c.exit||['Alert','Sniff','Turn_L','Turn_R'].includes(A.clip))}
 get fighting(){return!!this.act?.c.jaw&&this.act.t<this.act.c.exit}
 // o:{target:[x,y,z] 對準哪裡, scale 轉身的幅度, keep 站著不放, force}
 start(clip,o={}){
  const c=this.profile.acts[clip];if(!c||this.mode!=='ground'||this.limp)return false;if(this.sw?.swim&&!/Bite|Flinch|Swipe|Turn/.test(clip)){this.tell('在水裡站不起來');return false}
  if(!this.free&&!o.force){if(!this.act||this.grip)return false;if(this.act.clip==='RearUp')this.act.keep=false;if(this.act.clip!==clip||this.act.t>.35)this.next={clip,o,till:this.t+(this.act.clip==='RearUp'?2.4:.5)};return false} // 先記著,收力做完就接
  if(c.cost&&this.stamina<c.cost*.7&&!o.force){this.tell('太累了，先喘口氣');return false}
  if(c.cost)this.stamina=max(0,this.stamina-c.cost);const r=this.motion.k.root[clip];let t=0,ex=0;
  // 已經在跑:從動作裡速度相同的那一刻接進去,不用先停下來
  if((clip==='RushAttack'||clip==='BluffCharge')&&this.v>1){const top=clip==='RushAttack'?.9:.52;for(t=.26;t<top&&this.motion.pace(clip,t)<this.v;t+=.01);t=min(t,clip==='RushAttack'?.8:.5);ex=max(0,this.v-this.motion.pace(clip,t))}
  const A=this.act={id:this.actId=(this.actId||0)%4000+1,clip,c,t,t0:t,T:r.T,ev:BEAR.events[clip].events||[],was:{},hit:new Map,turned:0,scale:o.scale??1,half:!!o.half,ex,keep:!!o.keep,dir:1,target:o.target||null,from:[...this.p],aim:[0,0],cries:(BEAR.cries[clip]||[]).filter(q=>q[0]>=t),slid:0,slide:clamp(o.slide||0,-.3,.34)+(o.target&&/Swipe|Bite/.test(clip)?(clip==='Bite'?.38:.22)*smooth(.7,.2,o.target[1]-this.p[1]):0)};this.next=null;
  if(clip.startsWith('Turn'))A.quiet=true;return A}
 stop(){if(this.act)this.act.keep=false}
 // 瞄準的那個部位現在在哪裡(離嘴巴最近的一點)
 bite_(){const W=this.want,H=this.E.harm?.();if(!W||!H?.spots||W.p.st==='in')return null;const m=this.mouth();let b=1e9,n=null;for(const[k,x]of H.spots(W.p))if(k===W.part){const d=hypot(x[0]-m[0],x[1]-m[1],x[2]-m[2]);if(d<b){b=d;n=x}}return n}
 // 這個動作往前、轉身各走一小步
 acting(h){
  const A=this.act,c=A.c,M=this.motion,moves=M.k.root[A.clip].moves,D=this.drive;let t0=A.t,t1=min(A.T,t0+h);
  if(c.hold&&t1>c.hold[0]&&t0<=c.hold[1]+.02){if(A.keep){t1=t0+h*.45*A.dir;if(t1>c.hold[1]){t1=c.hold[1];A.dir=-1}if(t1<c.hold[0]&&A.dir<0){t1=c.hold[0];A.dir=1}}else if(A.dir<0)A.dir=1}
  A.t0=t0;A.t=t1;let dz=0;
  if(A.clip.startsWith('Turn')){const y=M.swing(A.clip,t0,t1)*A.scale;this.a=wrap(this.a+y);this.w=y/h;this.v=max(0,this.v-this.profile.move.brake*h)}
  else{
   // 只有預備的時候還能修正方向,而且角度有限;之後就鎖住,對方可以閃開
   let y=0;const goal=A.target?atan2(A.target[0]-this.p[0],A.target[2]-this.p[2]):c.turn&&D.dir!=null?D.dir:null;if(c.turn&&goal!=null&&t1<c.turn[0]&&A.turned<c.turn[2]){const e=wrap(goal-this.a);y=clamp(e*5,-c.turn[1],c.turn[1])}
   this.w=damp(this.w,y,11,h);this.a=wrap(this.a+this.w*h);A.turned+=abs(this.w)*h;
   if(moves){dz=M.travel(A.clip,t0,t1);if(A.ex>0){dz+=A.ex*h;A.ex*=exp(-2.6*h)}this.v=dz/h}
   else{this.v=max(0,this.v-this.profile.move.brake*1.15*h);dz=this.v*h}
   if(A.slide&&t1<.46&&t1>.08){const s=A.slide*(smooth(.08,.46,t1)-smooth(.08,.46,t0));dz+=s}
   // 咬的時候嘴巴跟著瞄準的部位走(對方會躲、會往後爬),嘴巴合起來之前還會多撲一點
   const W=A.clip==='Bite'&&t1<.5&&this.want;if(W&&W.till>this.t){const q=this.bite_();if(q){A.target=q;const D=hypot(q[0]-this.p[0],q[2]-this.p[2]);if(t1>.16&&D>1.42&&!(q[1]-this.p[1]>1.2&&D<1.6))dz+=min(D-1.42,1.5*h)}}
   if(c.phase){const w=smooth(.08,c.phase[1]-.06,t1)*(1-smooth(c.phase[2],c.phase[3],t1));if(A.target&&t1<c.phase[1]-.1){const T=A.target,e=wrap(atan2(T[0]-this.p[0],T[2]-this.p[2])-this.a),D=hypot(T[0]-this.p[0],T[2]-this.p[2]),y=T[1]-this.p[1];A.goal=[clamp(e,-.34,.34),A.clip==='Bite'?clamp(atan2(y-1.02,max(.7,D-.6))*(y<1?1.18:1),-1.08,.42):A.clip.startsWith('Swipe')?clamp((min(y,.97)-.97)*.95,-.75,0):0]}const g=A.goal||[0,0];A.aim=[g[0]*w,g[1]*w]}}
  while(A.cries.length&&A.cries[0][0]<=t1){const q=A.cries.shift();this.cry(q[1],q[2])}
  const wants=D.go>0||D.dir!=null&&abs(wrap(D.dir-this.a))>.9||this.next;
  if(t1>=A.T-1e-6||A.half&&t1>=c.half||t1>=c.exit&&wants&&!(c.hold&&A.keep)){this.act=null;if(moves)this.v=max(0,this.v);if(A.clip.startsWith('Turn'))this.w*=.4}
  return dz}

 /* ---- 每一小步 ---- */
 step(h){
  const P=this.profile,M=P.move,D=this.drive;this.t+=h;if(this.mode==='air'){this.drop(h);return}
  if(this.next){if(this.t>this.next.till)this.next=null;else if(this.free&&!(this.act&&this.act.clip==='RearUp')){const n=this.next;this.start(n.clip,n.o)}}
  let dz=0;if(this.act)dz=this.acting(h);else dz=this.grip?this.haul(h):this.walk(h);if(this.grip)this.gripping(h);
  const f=this.facing,q=[this.p[0]+f[0]*dz+this.shove[0]*h,this.p[1],this.p[2]+f[2]*dz+this.shove[1]*h];for(let i=0;i<2;i++)this.shove[i]*=exp(-4.5*h);
  const hit=this.block(q);if(hit){const d=-(hit[0]*f[0]+hit[2]*f[2]),into=this.v*d;if(d>.2){if(into>3.4&&this.t-this.bumpAt>.7)this.bonk(hit,into);else if(!this.act)this.v*=1-min(1,h*14*d);if(this.act)this.act.ex=0}}
  this.footing(q,h);
  // 體力
  const run=BEAR.events.Run.speed,W=P.wind,v=this.v;this.stamina=clamp(this.stamina+h*(this.act&&this.act.c.cost?0:v>run+.25?-W.charge*smooth(run,BEAR.events.Charge.speed,v)-W.run:v>3?-W.run:v>.2?W.walk:W.rest));if(this.stamina<=.015&&!this.blown){this.blown=true;this.tell('沒力氣了，要喘一下')}else if(this.blown&&this.stamina>W.back)this.blown=false}
 walk(h){
  if(this.drive.back||this.v<0)return this.reverse(h);const P=this.profile,M=P.move,D=this.drive,e=BEAR.events,fast=e.FastWalk.speed;let want=this.rising?0:max(0,D.go);if(this.blown)want=min(want,fast);if(this.sw)want=min(want,this.sw.cap(D.go>2.4));
  const goal=this.rising?null:D.dir,err=goal==null?0:wrap(goal-this.a),E=abs(err),v=this.v;
  // 站著要轉很多:原地踏步轉身
  if(goal!=null&&v<.32&&E>.92&&!this.act){const half=E<1.12,s=half?clamp(E/.77,.8,1.4):clamp(E/1.571,.75,1.12);if(this.start(err>0?'Turn_L':'Turn_R',{scale:s,half}))return this.acting(h)}
  // 越快轉得越慢:側向加速度超過腳抓得住的力就會打滑
  const top=min(M.spin+.35*smooth(.3,1.3,v),M.grip/max(.5,v)),w=clamp(err*2.7,-top,top),k=mix(M.turn_acc[0],M.turn_acc[1],smooth(1.5,5.5,v));this.w+=clamp((goal==null?0:w)-this.w,-k*h,k*h);this.a=wrap(this.a+this.w*h);
  if(want>1.5)want=mix(want,min(want,2.1),smooth(.5,1.5,E));if(E>2.1)want=min(want,.85);else if(E>1.2)want=min(want,1.5);
  // 坡:上坡慢、下坡要控制速度
  const g=this.grade;if(g>.03)want*=1-.6*clamp(g/.55);else if(g<-.12)want=min(want,mix(e.Charge.speed,fast,smooth(.12,.5,-g)));
  const push=(want<=e.Walk.speed*1.05?1.9:M.accel*max(.12,1-v/M.top))-G*.55*g,hard=D.hard||goal!=null&&E>1.7&&v>1.6,pull=(hard?M.brake:M.ease)*(want>0&&v<want+.6?.6:1)+G*.5*g,go=want>v?max(.2,push)*clamp((want-v)*3.2):-max(1.2,pull)*clamp((v-want)*3);
  this.acc=damp(this.acc,go,go<0?13:8,h);this.v=max(0,this.v+this.acc*h);if(want<=0&&this.v<.05){this.v=0;if(this.acc<0)this.acc*=1-min(1,h*20)}this.braking=hard&&v>1.6&&want<v-1;return this.v*h}
 // 倒退走(第一人稱按 S)。後面是水、落差就停
 reverse(h){const M=this.profile.move,D=this.drive,want=D.back&&!this.rising?-D.go*(this.blown?.6:1):0,err=D.back&&D.dir!=null?wrap(D.dir-this.a):0,w=clamp(err*2.4,-.9,.9);this.w+=clamp(w-this.w,-3*h,3*h);this.a=wrap(this.a+this.w*h);this.v=want<this.v?max(want,this.v-1.7*h):min(want,this.v+2.6*h);this.acc=0;this.braking=false;
  if(this.v<-.02){const f=this.facing,q=this.town.floor(this.p[0]-f[0]*1.3,this.p[2]-f[2]*1.3,this.p[1]+.5);if(q.water||this.p[1]-q.y>M.edge||q.y-this.p[1]>.45){this.v=0;this.tell(q.water?'後面是水':'後面過不去')}}return this.v*h}
 // 身體三顆球碰到牆、樹、車。位置用骨頭現在的位置,所以前撲、站起來時也算得準
 measure(){const B=this.motion.body,k=this.profile.scale;for(const H of this.hulls){const a=B.gp,i=H.b*3;H.x=(a[i]||0)*k;H.z=(a[i+2]||0)*k+H.f*(this.up?.2:1);H.Y=H.head||this.up?max(H.y*.45,(a[i+1]||H.y)*k):H.y}}
 block(p){let best=null;const T=this.town,s=sin(this.a),c=cos(this.a);for(const H of this.hulls)for(let i=0;i<2;i++){const q=T.contact(p[0]+H.x*c+H.z*s,p[1]+(H.Y||H.y),p[2]-H.x*s+H.z*c,H.r,false);if(!q||q[1]>.72||q[1]<-.85)break;const D=min(q[3],.045);p[0]+=q[0]*D;p[2]+=q[2]*D;if(!best||q[3]>best[3])best=[...q,H.head]}return best} // 一小步最多推開 4.5 公分,卡得深也是慢慢擠出來,不會瞬間跳開
 bonk(n,v){this.bumpAt=this.t;const c=add(this.p,this.facing,.95);this.E.fx?.burst('dust',[c[0],this.p[1]+.8,c[2]],10,1.4);this.cry('slam',clamp(v/7,.3,1));this.kick=1;this.v*=.15;this.acc=0;if(n[4]?.car&&!n[4].car.cat)this.E.cars?.stop(n[4].car,2.4);this.start('Flinch',{force:true});if(v>5)this.hurt((v-5)*9,'撞上牆')}
 // 腳下:前後兩個支點的高度決定身體多高、多斜
 footing(q,h){
  const T=this.town,M=this.profile.move,f=this.facing,y0=this.p[1]+M.step,at=d=>T.floor(q[0]+f[0]*d,q[2]+f[2]*d,y0),F=at(.55),B=at(-.6),C=at(0),low=g=>this.p[1]-g.y>M.edge||g.water,W=this.sw;if(W){W.at(C,h);W.drift(q,h)}
  if(F.water||low(F)&&!low(C)&&!(F.depth>.7&&this.drive.go>0)){if(this.v<3.5||F.water||this.act){this.v=0;this.acc=0;if(this.act)this.act.ex=0;this.tell(F.water?'前面是水':'前面是落差');const s=low(B)?0:.25*h;q=[this.p[0]-f[0]*s,this.p[1],this.p[2]-f[2]*s];if(low(at(0)))this.fall();else{this.p=q;return}}}
  if(low(C)&&(low(F)||F.depth>.7)){this.p=q;this.fall();return}
  if(C.n[1]<M.tip&&F.n[1]<M.tip){this.v=0;return}
  const yf=low(F)?C.y:F.y,yb=low(B)?C.y:B.y,Y=max((yf+yb)/2,C.y-.12);this.grade=damp(this.grade,clamp((yf-yb)/1.15,-1,1),6,h);this.tilt=damp(this.tilt,W?.swim?.17:atan2(yf-yb,1.15),W?.swim?3:9,h);this.p=[q[0],damp(this.p[1],Y,16,h),q[2]];this.car=C.car&&!C.car.cat?C.car:null;
  if(!C.car&&!C.water&&!C.depth&&C.n[1]>.9&&this.p[1]>-.4&&abs(yf-yb)<.1)this.safe=[...this.p]}
 fall(){this.mode='air';this.vy=0;this.act=this.next=null;this.airT=0;const y=this.town.floor(this.p[0],this.p[2],this.p[1]-.3);if(!y.water&&!(y.depth>.6)&&sqrt(2*G*max(0,this.p[1]-y.y))>this.profile.play.safe)this.lose([this.facing[2]*1.6,0,-this.facing[0]*1.6])}
 drop(h){const f=this.facing;this.airT+=h;this.vy-=G*h;const q=[this.p[0]+f[0]*this.v*h,this.p[1]+this.vy*h,this.p[2]+f[2]*this.v*h];if(this.block(q))this.v*=1-min(1,8*h);const g=this.town.floor(q[0],q[2],this.p[1]+.2);
  if(q[1]<=g.y){if(g.water){this.splash(g.y);return}q[1]=g.y;this.p=q;this.mode='ground';let hit=-this.vy;this.vy=0;if(g.depth>.15&&this.sw){this.sw.plunge(hit);this.v*=.8;hit*=max(0,1-g.depth/.8);if(hit<1)return}this.v*=.6;this.motion.leanV[3]+=min(1.6,hit*.22);this.kick=clamp(hit/9);this.cry('thud',clamp(hit/7,.3,1));this.E.fx?.burst('dust',add(q,UP,.05),Math.round(6+hit*2),.8+hit*.12);const n=this.pain(hit);if(n>1)this.hurt(n,'從高處摔下來');return}this.p=q}
 splash(y){this.E.sound?.event('splash',1,0,this.ear);this.E.fx?.burst('water',[this.p[0],y+.05,this.p[2]],34,3.4);this.say('掉進水裡，爬回岸上了');const s=this.stamina,H=this.hp,f=this.flash;this.place(this.safe,this.a);this.hp=H;this.flash=f;this.stamina=max(0,s-.15);this.mode='ground'}

 /* ---- 每一格 ---- */
 update(dt){
  const T=this.town;T.wait-=0;this.look_(dt);this.flash=max(0,this.flash-dt*1.4);this.kick=damp(this.kick||0,0,5,dt);
  if(dt>0)this.struck();if(this.limp){this.fallen(dt);return}
  if(dt>0){const calm=this.mode==='ground'&&this.v<.1&&!this.fighting;this.calmT=calm?this.calmT+dt:0;if(this.calmT>2&&this.hp<this.profile.play.hp)this.hp=min(this.profile.play.hp,this.hp+this.profile.play.heal*dt)}
  const n=max(1,ceil(dt/STEP-1e-6)),h=dt/n;let wait=0;
  for(let i=0;i<n&&dt>0;i++){this.step(h);wait+=h;if(this.limp)break;const A=this.act;this.sounds();this.trample(h);
   if(A&&this.live(A)){this.animate(wait,false);wait=0;this.claws(A,h)}else if(A)A.was={}}
  if(this.limp){this.fallen(0);return}
  this.animate(wait,true);if((this.checkT-=dt)<0){this.checkT=.25;const p=this.p;if(!T.buried(p[0],p[1]+.8,p[2]))this.out=[...p];else if(this.out){this.p=[...this.out];this.v=0;this.act=null}}}
 look_(dt){const T=this.town;T.refresh(this.p[0],this.p[2],dt);if(T.wait>=.0999)T.live=T.live.filter(e=>!e.ped&&e.o!==this&&!(e.b&&e.o.cat&&e.o.t_!=='bear'))}
 animate(dt,commit){
  const P=this.profile,D=this.drive,A=this.act,up=this.mode==='air'?UP:[-sin(this.a)*sin(this.tilt),cos(this.tilt),-cos(this.a)*sin(this.tilt)];this.high=this.p[1];this.q=Q.basis(up,this.facing);this.show=[...this.p];
  const T=this.town,y0=this.p[1],air=this.mode==='air';
  this.last={place:this.where,a:this.a,v:this.grip?this.v:max(this.sw?.swim?.8:0,this.v),w:this.w,acc:A?0:this.acc,look:this.grip?[0,0,0]:D.look,jaw:this.grip||this.morsel?max(.3,this.voice||0):this.voice||0,act:A?{id:A.id,clip:A.clip,t:A.t,scale:A.scale}:null,aim:this.grip?A?[A.aim[0]+this.grip.aim[0],min(A.aim[1],this.grip.aim[1])]:this.grip.aim:A?A.aim:null,tired:this.tired,ground:air?null:w=>T.floor(w[0],w[2],y0+P.move.step).y};
  this.motion.update(dt,this.last,this.seen,commit);if(this.seen)this.measure();if(commit){if(this.ease&&this.ease.step(dt,this.show,this.q,P.scale))this.ease=null;frame(this.group,this.show,this.sw?.roll?Q.mul(this.q,Q.axis(0,0,1,this.sw.roll*.7)):this.q,P.scale)}
  const B=this.motion.body,c=B.pos(this.motion.b.chest),r=Q.rot(this.q,[c[0]*.5,c[1]*.92,c[2]*.5-.1]);this.mid=this.seen?add(this.show,r):add(this.show,UP,.85)}
 // 腳步、跺地、煞車、落地
 sounds(){const A=this.act,M=this.motion;if(this.sw?.depth>.2){M.steps.length=0;return} // 水裡沒有腳步聲,水聲在 town/water.js
if(A)for(const e of A.ev)if(e.t>A.t0&&e.t<=A.t&&/stomp|brake|landing|paw/.test(e.id)){const w=this.paw(e.bone),big=e.id.startsWith('stomp')||e.id==='landing';this.cry('thud',big?1:.6,w);this.E.fx?.burst('dust',[w[0],this.p[1]+.03,w[2]],big?9:12,big?1.1:1.5,e.id==='brake'?this.facing.map(v=>v*3):[0,0,0]);if(big)this.kick=max(this.kick,.35);this.event?.(e.id,w)}
  while(M.steps.length){const s=M.steps.shift(),v=abs(this.v),p=clamp(.1+v*.075,0,.6),w=M.legs[s.leg].W;this.cry('step',p,w);if(v>3||this.braking)this.E.fx?.burst('dust',[w[0],this.p[1]+.02,w[2]],this.braking?5:2,this.braking?1.2:.6,this.facing.map(q=>q*v*(this.braking?.5:-.15)));if(v>3.4)this.kick=max(this.kick,.05+.02*v)}}
 paw(bone){return this.motion.point(this.where,bone,[0,-.05,.06])}

 /* ---- 攻擊判定:跟著真正的骨頭走 ---- */
 live(A){return A.ev.some(e=>/swipe|jaw|strike|paw/.test(e.id)&&A.t>e.window[0]-.018&&A.t0<=e.window[1])}
 shape(bone){return this.profile.hit[bone].map(([x,y,z,r])=>[this.motion.point(this.where,bone,[x,y,z]),r*this.profile.scale])}
 claws(A,h){for(const e of A.ev){if(!/swipe|jaw|strike|paw/.test(e.id))continue;if(!(A.t>e.window[0]-.018&&A.t0<=e.window[1])){A.was[e.id]=null;continue}const S=this.shape(e.bone),W=A.was[e.id];A.was[e.id]=S;if(!W||A.t<e.window[0]||A.t0>e.window[1])continue;this.E.strike?.(this,A,e,W,S,h)}}
 // 跑著撞到人
 trample(h){if(this.t<(this.tramT||0))return;this.tramT=this.t+1/40;if(this.v>=2.4)this.E.bump?.(this);this.E.nudge?.(this)}

 /* ---- 受傷 ---- */
 pain(v){const s=this.profile.play;return v<=s.safe?0:s.hp*((v-s.safe)/(s.deadly-s.safe))**1.6}
 // light:路人用棍子打。會痛、會縮一下,但熊正在揮掌、咬、撲的時候打不斷
 hurt(n,why,by,light){if(this.dead||n<1)return;this.hp=max(0,this.hp-n);this.flash=clamp(this.flash+.3+n/110);this.calmT=0;this.why=why;this.by=by||null;this.hurtAt=this.t;this.pained=(this.pained||0)+n;if(this.hp<=0){this.dead=true;this.deadT=0;this.cry('die',1);if(!this.limp)this.lose([0,0,0])}else if(n>5&&!this.limp){this.cry('yelp',clamp(n/40,.4,1));const A=this.act;if(this.mode==='ground'&&!(A?.clip==='RushAttack'&&A.t>.84&&A.t<1.2)&&!(light&&A)&&this.t-(this.flinchAt||-9)>(light?n>13?2.2:4:1.1)){this.flinchAt=this.t;this.start('Flinch',{force:true})}}}
 // 被東西推了一把:dv 是速度的改變
 pushed(dv){const l=hypot(dv[0],dv[2]);if(l>5.5){this.v=0;this.lose([dv[2]*.3,0,-dv[0]*.3],dv)}else{this.shove[0]+=dv[0];this.shove[1]+=dv[2]}}
 struck(){const C=this.E.cars,L=this.limp;if(!C)return false;const H=this.hitBy,s=this.show,pts=L?[L.c]:this.hulls.map(q=>{const w=Q.rot(this.q,[q.x,q.Y||q.y,q.z]);return add(s,w)}),h=C.find(pts,L?.45:.36,this.car,c=>this.t-(H.get(c)??-9)<.5);if(!h)return false;
  const v=L?L.vel:this.facing.map(q=>q*this.v),R=C.solve(h,v,'bear');if(!R)return false;H.set(h.car,this.t);this.kick=1;this.cry('slam',clamp(R.hit/10,.35,1),R.at);this.E.fx?.burst('fur',R.at,Math.round(6+R.hit*2),1.4+R.hit*.1,R.v,.12);this.E.fx?.burst('dust',[R.at[0],this.p[1]+.05,R.at[2]],10,1.8);C.stop(h.car,3);h.car.v*=R.keep??.6;const was=this.dead;
  if(R.hit>5.2||L){if(!L)this.lose(R.spin,null,R.v);this.limp.kick(R,C);this.why=R.why}else{this.shove=[R.v[0]*.8,R.v[2]*.8];this.v*=.3}
  if(!was){this.say(R.hit>5.2?R.say:'被'+R.name+'撞到了！');this.dealt=R.hurt*this.profile.play.hp;this.dealtAt=this.t;this.hurt(this.dealt,R.why);C.react(R)}return true}
 lose(spin,dv,v){const f=this.facing;this.unhand();this.act=this.next=null;const V=v||add(f.map(q=>q*this.v),dv||[0,0,0]);if(this.mode==='air')V[1]+=this.vy;this.limp=new BEAR.Limp(this.motion,this.show,this.q,this.profile.scale,this.town,V,spin);this.mode='limp';this.rest=0;this.dealt=0;this.dealtAt=this.hitAt=-9}
 fallen(dt){const L=this.limp;this.t+=dt;if(this.dead)this.deadT+=dt;
  if(dt>0&&!(this.dead&&this.rest>1.2)){const v0=L.vel;L.step(dt,this.dead?.05:L.touches?.3:.7,false);if(!this.dead&&L.touches&&L.down>.5&&L.speed<2.2)L.roll(dt);
   if(L.hitN){const n=this.pain((-dot(v0,L.hitN)+G*dt)*.95);if(this.t-this.dealtAt>.6)this.dealt=0;if(n>this.dealt){this.hurt(n-this.dealt,this.why||'從高處摔下來');this.dealt=n;this.dealtAt=this.t}}
   if(L.hit>1.8&&this.t-this.hitAt>.15){this.hitAt=this.t;const p=L.c;this.cry('thud',clamp(L.hit/8,.3,1),p);this.E.fx?.burst('dust',[p[0],p[1]-.3,p[2]],Math.round(6+L.hit*1.5),.8+L.hit*.08);this.kick=max(this.kick,clamp(L.hit/10))}
   this.rest=L.touches&&L.speed<.45?this.rest+dt:max(0,this.rest-dt)}
  const p=L.c,g=this.town.floor(p[0],p[2],p[1]+.15);this.p=[p[0],max(g.y,p[1]-.5),p[2]];this.v=hypot(L.vel[0],L.vel[2]);this.mid=[...p];this.a=L.heading(this.a);
  if(g.water&&p[1]<g.y+.3&&!this.dead){this.limp=null;this.splash(g.y);return}
  this.soakT=L.afloat&&g.swim?(this.soakT||0)+dt:0;if(g.depth&&!this.dead)this.sw?.at(g,dt);
  if(!this.dead&&(L.down>.9&&L.speed<1.1&&L.touches&&L.over().t**2<.3||L.down>6||L.t>10||this.soakT>1)){L.show(false);const at=[p[0],g.y,p[2]],a=L.heading(this.a);const up=new PET.Ease(this.motion,p,[0,0,0,1],this.profile.scale,1.5),H=this.hp,s=this.stamina,f=this.flash,t=this.t,S=this.safe;this.place(at,a);this.ease=up;this.hp=H;this.stamina=s;this.flash=f;this.t=t;this.safe=S;const q=[...this.p];this.block(q);this.p=q;this.p[1]=this.town.floor(q[0],q[2],p[1]+.3).y;this.animate(0,true);return}
  L.show(this.dead);this.show=[...p];this.q=[0,0,0,1];frame(this.group,p,this.q,this.profile.scale)}
 get ear(){return{a:{scale:20},x:this.p[0],y:this.p[1],z:this.p[2],flying:false,state:this.limp?'Tumble':'',speed:abs(this.v),near:0,v:this.facing.map(q=>q*this.v)}}

 /* ---- 連線:把動畫需要的狀態壓成一小包,別台電腦用同一套 Motion 重播 ---- */
 pack(time,idle){const A=this.act,d=this.last||{},l=d.look||[0,0,1],L=this.limp,p=L?L.c:this.show,f=this.facing;return[time,300+['ground','air','limp'].indexOf(this.mode),A?A.t:0,...p,...(L?L.vel:f.map(q=>q*this.v)),this.a,this.grip?this.v:max(0,this.v),this.w,this.act?0:this.acc,A?CLIPS().indexOf(A.clip)+1:0,A?A.id:0,...this.q,this.profile.scale,(this.dead?1:0)|(idle?2:0)|(this.grip||this.morsel?4:0),l[0],l[1],l[2]??1,d.aim?d.aim[0]:0,d.aim?d.aim[1]:0,this.hp/this.profile.play.hp,this.tired,this.motion.P%64,this.motion.G,this.mood||0,...(L?L.x.flatMap(a=>sub(a,p)):[])]}
}
const N=31,CLIPS=()=>Object.keys(BEAR.breeds.brown.acts);
BEAR.isBear=f=>(f.length===N||f.length===N+BEAR.LIMP*3)&&Number.isInteger(f[1])&&f[1]>=300&&f[1]<303&&f[19]>.3&&f[19]<2.5&&f[13]>=0&&f[13]<=CLIPS().length&&Number.isInteger(f[13])&&abs(hypot(f[15],f[16],f[17],f[18])-1)<.05;
BEAR.PACK=N;
/* 別人的熊(朋友的,或是由別台電腦運轉的小鎮的熊):照送來的狀態重播,兩包之間補平順 */
BEAR.Puppet=class{
 constructor(kit,ref){this.ref=ref;this.kind='bear';this.cat=true;this.t_='bear';this.puppet=true;this.profile=kit.profile;this.motion=new BEAR.Motion(kit.model,kit.profile);this.group=this.motion.body.group;this.group.matrixAutoUpdate=false;this.box=kit.profile.box;this.p=[0,-50,0];this.a=0;this.v=0;this.mode='ground';this.seen=2}
 get x(){return this.p[0]} get y(){return this.p[1]} get z(){return this.p[2]} get facing(){return[sin(this.a),0,cos(this.a)]} get speed(){return abs(this.v)} get up(){return this.act?.clip==='RearUp'&&this.act.t>.7&&this.act.t<3.4}
 get where(){return{p:this.show||this.p,q:this.q||[0,0,0,1],k:this.profile.scale}} mouth(){return this.motion.point(this.where,'Jaw',[0,0,.12])} skull(){return this.motion.point(this.where,'Head',this.profile.view.eye)}
 display(a,b,u,late,dt,floor){
  const n=i=>mix(a[i],b[i],u),c=u>=.5?b:a,M=this.motion,k=c[19],go=c[20]&2?0:late,p=[n(3)+n(6)*go,n(4)+n(7)*go*.5,n(5)+n(8)*go],q=Q.slerp(a.slice(15,19),b.slice(15,19),u),yaw=a[9]+wrap(b[9]-a[9])*u+n(11)*go,H=N;this.a=wrap(yaw);this.v=n(10);this.mood=c[30];this.dead=!!(c[20]&1);this.life=clamp(c[26]);
  if(c.length>H){if(!this.skin){this.skin=new BEAR.Skin(M,this.show||p,this.q||q,k);this.ease=null}const e=a.length===b.length,x=[];for(let i=0;i<BEAR.LIMP;i++)x.push([0,1,2].map(j=>p[j]+(e?n(H+i*3+j):c[H+i*3+j])));this.skin.apply(x,p,this.dead);frame(this.group,p,[0,0,0,1],k);this.show=p;this.q=[0,0,0,1];this.p=[p[0],p[1]-.5,p[2]];this.mode='limp';this.act=null;return p}
  if(this.skin){this.skin=null;this.ease=new PET.Ease(M,this.show,this.q,k,1.5);M.forget()}this.mode=c[1]===301?'air':'ground';
  const clip=c[13]?CLIPS()[c[13]-1]:null,same=a[13]===b[13]&&a[14]===b[14],t=clip?(same?n(2)+(u>=1?go:0):c[2]):0;this.act=clip?{id:c[14],clip,t}:null;M.sync(n(28),dt,abs(a[28]-b[28])>32);
  const y0=p[1];this.show=p;this.q=q;this.p=p;M.update(dt,{place:{p,q,k},a:this.a,v:c[20]&4?this.v:max(0,this.v),w:n(11),acc:n(12),look:[n(21),n(22),n(23)],jaw:c[20]&4?max(.3,this.voice||0):this.voice||0,act:this.act,aim:clip||c[20]&4?[n(24),n(25)]:null,tired:n(27),ground:this.mode==='air'?null:w=>floor(w[0],w[2],y0+.46).y},this.seen);
  if(this.ease&&this.ease.step(dt,p,q,k))this.ease=null;frame(this.group,p,q,k);return p}};
BEAR.Bear=Bear;BEAR.v={add,sub,dot,len,unit};
})();
