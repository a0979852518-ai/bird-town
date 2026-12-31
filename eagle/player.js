/* 玩家操作的老鷹。飛行的力在 flight.js,動畫在 motion.js;這裡決定什麼時候走路、助跑、離地、拍翼、降落,以及碰撞、血量、鏡頭。
   狀態:ground 地面 / hop 笨重地跳一下 / launch 平地起飛 / perch 高處起飛 / air 飛行 / land 降落 / limp 骨架放軟。
   方向:a 是朝向,往 +z 是 0;左翼是 0、右翼是 1。 */
(function(){'use strict';
const R=window.RAPTOR,PET=window.PET,{Q,math:{clamp,mix,smooth,wrap,damp}}=PET,{sin,cos,hypot,abs,min,max,atan2,asin,exp,PI,sqrt,sign,floor}=Math;
const add=(a,b,k=1)=>[a[0]+b[0]*k,a[1]+b[1]*k,a[2]+b[2]*k],sub=(a,b)=>[a[0]-b[0],a[1]-b[1],a[2]-b[2]],dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2],cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]],unit=a=>{const l=hypot(...a)||1;return[a[0]/l,a[1]/l,a[2]/l]},UP=[0,1,0],G=9.81,STEP=1/120,yawQ=a=>Q.axis(0,1,0,a);
// 原動畫的位移只拿來對時間:走了多遠,就播到哪裡
const root=(n,t)=>{const L=R.root.clips[n],x=clamp(t*60,0,L.length-1.001),i=x|0,f=x-i;return[1,2].map(j=>mix(L[i][j],L[i+1][j],f))},pace=(n,t)=>(root(n,t+.012)[1]-root(n,t-.012)[1])/.024;
const when=(n,z,a,b)=>{for(let i=0;i<18;i++){const m=(a+b)/2;root(n,m)[1]<z?a=m:b=m}return(a+b)/2};

class Player{
 constructor(E){Object.assign(this,E);this.sw=window.TownWade?new window.TownWade('eagle'):null;if(this.sw&&this.town.wade)this.town=this.town.wade(this.sw);this.on=false;this.ready=false;this.fp=false;this.K={yaw:0,pit:0,dist:3.4,open:99,f:null,fov:58,kick:0,lean:0,t:0};this.sky=new R.Air({mean:2.2,gust:.55,dir:.6,thermals:this.rising()})}
 // 曬得到太陽的空地會有上升氣流
 rising(){const S=this.S,mid=a=>[a.cx??(a.x0+a.x1)/2,a.cz??(a.z0+a.z1)/2],o=[];for(const t of['park','farm','market','school','forest','wetland'])for(const a of S.areas.filter(q=>q.t===t)){const[x,z]=mid(a);if(o.every(q=>hypot(q.x-x,q.z-z)>95))o.push({x,z,r:52,w:t==='forest'||t==='wetland'?4:5.4,top:t==='forest'?110:140})}return o}
 async load(breed='bald'){
  if(this.loading)return this.loading;return this.loading=(async()=>{const p=this.profile=R.breeds[breed];if(!PET.glb?.[p.model])await new Promise((ok,no)=>{const s=document.createElement('script');s.src=p.model;s.onload=ok;s.onerror=()=>no(Error('讀不到 '+p.model));document.head.append(s)});
   const m=this.model=new PET.Model(PET.decode(PET.glb[p.model]),p);delete PET.glb[p.model];await m.ready;this.motion=new R.Motion(m,p);this.s=p.play;this.f=new R.Flight(p.flight);const g=this.group=this.motion.body.group;g.matrixAutoUpdate=false;g.visible=false;this.scene?.add(g);this.specks?.();this.ready=true;return this})()}
 kit(){return this.ready?{model:this.model,profile:this.profile}:null}
 get flying(){return this.mode==='air'||this.mode==='land'&&!this.down||(this.mode==='launch'||this.mode==='perch')&&this.free}
 get facing(){return[sin(this.a),0,cos(this.a)]}
 get view(){const e=this.bird;return[-sin(e.aimYaw)*cos(e.aimPitch),sin(e.aimPitch),cos(e.aimYaw)*cos(e.aimPitch)]}
 get heading(){return-this.bird.aimYaw}
 get sgn(){return this.rev&&this.mode==='ground'?-1:1} // 倒退走
 /* ---- 開始、離開、重生 ---- */
 take(at,yaw,held=null){(this.me=this.me||new window.FirstPerson.Self(this.motion.body,this.motion.b.head,this.profile.view)).wear(true);this.rev=false;this.on=true;this.group.visible=true;this.hp??=this.s.hp;if(this.dead)this.hp=this.s.hp;this.dead=false;this.deadT=0;this.why='';this.flash=0;this.limp=this.ease=null;this.f.stamina=1;this.left=0;this.t=0;this.cool=0;this.calmT=0;this.flinch=[0,0];this.hurtAt=-9;this.lifted=0;this.gbank=this.gp=undefined;this.stats={air:0,flap:0};this.showP=null;this.seam=null;this.burst=null;this.motion.mode='';this.stand(at,yaw,held);this.snap()}
 drop(){this.me?.wear(false);this.loose?.(true);this.strike=null;this.on=false;this.group.visible=false;this.goal=null;if(this.dead){this.hp=this.s.hp;this.dead=false}this.limp=this.ease=null}
 stand(at,yaw,held=null){this.strike=null;this.pull=0;this.p=[...at];if(yaw!=null)this.a=yaw;this.held=held;this.v=[0,0,0];this.speed=0;this.w=0;this.n=UP;this.go=null;this.goal=null;this.sw?.reset();this.free=false;this.down=false;this.open=0;this.turnTo=null;this.mode='ground';this.burst=null;this.safe=[...at];this.safeHeld=held}
 revive(){this.hp=this.s.hp;this.dead=false;const S=this.S,q=S.nearPerches(this.p[0],14,this.p[2],90).find(o=>this.roomy(o)&&o.y>5);if(q)this.take([q.x,q.y,q.z],this.best(q),q);else this.take(this.safe,this.a,this.safeHeld)}
 // 從高處要朝哪邊站:前面最空曠的方向
 best(o){let far=-1,a=0;for(let i=0;i<32;i++){const b=(wire(o)?o.a:0)+i/32*PI*2;if(wire(o)&&abs(sin(b-o.a))<.98)continue;const h=this.town.ray([o.x,o.y+.5,o.z],[sin(b),0,cos(b)],90,false),l=(h?h.t:90)*clamp(this.slide(o,b)/9,.05,1);if(l>far){far=l;a=b}}this.room=far;return a}
 // 從這裡蹬出去,往下滑的路上(20 到 40 度)有多長的空間
 slide(o,b,L=9){const y=o.y??o[1],x=o.x??o[0],z=o.z??o[2];let t=L;for(const s of[.12,.4,.75])for(const k of[-.5,.5]){const d=[sin(b)*cos(s),-sin(s),cos(b)*cos(s)],h=this.cast([x+cos(b)*k+sin(b)*.2,y+.45,z-sin(b)*k+cos(b)*.2],d,L,false);if(h)t=min(t,h.t)}return t}
 snap(){this.K.yaw=this.bird.aimYaw;this.K.pit=this.bird.aimPitch;this.K.f=null;this.K.open=99;this.K.eye=null;window.FirstPerson.still(this.K)}
 cast(o,d,L,soft=false,fat=0){return this.town.ray(o,d,L,soft,fat)}
 roomy(q){return q.open!==false&&!this.town.contact(q.x,q.y+.62,q.z,.34,false)}
 // 這個方向在身體高度、左右各半個身體寬的範圍內,空的距離有多長
 clear(dir,L,o=this.p,ys=[.34,.72],wide=.34){const r=[dir[2],0,-dir[0]];let t=L;for(const y of ys)for(const k of[-wide,0,wide]){const h=this.cast([o[0]+r[0]*k,o[1]+y,o[2]+r[2]*k],dir,L,true);if(h&&h.n[1]<.8)t=min(t,h.t)}return t}
 // 前面多近的地方開始是懸空的,底下多深
 edge(dir,L=1.2){const p=this.p;for(let d=.12;d<=L;d+=.12){const f=this.town.floor(p[0]+dir[0]*d,p[2]+dir[2]*d,p[1]+.35),h=p[1]-f.y;if(h>.5){let deep=h;for(const e of[.6,1.4])deep=min(deep,p[1]-this.town.floor(p[0]+dir[0]*(d+e),p[2]+dir[2]*(d+e),p[1]+.35).y);return{d,h:deep}}}return null}
 // 換狀態時,畫面從原本的位置和角度慢慢接過去,不會跳一下
 join(T=.3){this.seam=this.showP?{p:[...this.showP],q:[...this.showQ],T,t:0,set:false}:null}
 /* ---- 按鍵 ---- */
 press(code){
  if(this.limp)return true;const m=this.mode;if(m==='latch'){if(code==='Space')this.loose(false);else if(code==='KeyE')this.rip();else if(code==='KeyX')this.loose(false);return true}
  if((code==='KeyE'||code==='KeyX')&&this.harm&&this.hunting(code))return true;
  if(code==='Space'){if(m==='ground')this.takeoff();else if(m==='air'){if(this.goal){this.goal=null;this.note('繼續飛')}else this.descend()}else if(m==='launch'&&!this.free)this.abort('取消起飛');return true}
  if(code==='KeyE'){if(m==='ground')this.hop();return true}
  return false}
 takeoff(){if(this.go||this.cool>0)return;if(this.f.stamina<.14){this.note('體力不夠起飛，先休息一下');return}this.go={t:0}}
 hop(){const s=this.s;if(this.held||this.go)return;if(this.hopAt>this.t){this.note('老鷹很重，沒辦法一直跳');return}if(this.f.stamina<s.hop_cost){this.note('先休息一下');return}this.hopAt=this.t+s.hop_wait;this.f.stamina-=s.hop_cost;this.mode='hop';this.clock=.26;this.free=false;this.vy=0}
 /* ---- 每一格 ---- */
 update(dt,k){
  this.t+=dt;this.cool=max(0,this.cool-dt);this.flash=max(0,this.flash-dt*1.4);for(let i=0;i<2;i++)this.flinch[i]=damp(this.flinch[i],0,5,dt);const T=this.town,e=this.bird;T.refresh(this.p[0],this.p[2],dt);this.sky.update(dt,this.S.T?.hour);this.sky.sun*=this.sunny?.()??1;
  if(k.up||k.down)e.aimPitch=clamp(e.aimPitch+((k.up?1:0)-(k.down?1:0))*1.4*dt,-1.35,1.25);
  const Y=e.aimYaw,F=[-sin(Y),0,cos(Y)],L=[cos(Y),0,sin(Y)],iz=(k.w?1:0)-(k.s?1:0),ix=(k.a?1:0)-(k.d?1:0),n=hypot(ix,iz)||1;this.in={back:iz<0,any:!!(ix||iz),wish:[(F[0]*iz+L[0]*ix)/n,0,(F[2]*iz+L[2]*ix)/n],run:!!k.shift,w:!!(k.w||k.fire),s:!!k.s,tuck:[k.a?1:0,k.d?1:0],raise:[k.z?1:0,k.c?1:0]};
  this.key_=!!k.e;this.haul?.(dt);
  if(this.struck()&&!this.limp)return this.pose(dt);
  if(this.limp){this.fallen(dt);this.pose(dt);return}
  this.calmT=this.mode==='ground'&&this.speed<.05?this.calmT+dt:0;if(this.calmT>1.5&&this.hp<this.s.hp)this.hp=min(this.s.hp,this.hp+this.s.heal*dt);
  if(this.sw&&!this.held){const n=this.sw.tick(dt,this.speed>.1&&!this.flying,t=>this.note(t),()=>{const s=this.showP||this.p;this.sound.event('swish',1,0,this.ear);for(let i=0;i<4;i++)setTimeout(()=>this.fx.burst('water',[s[0],s[1]+.4,s[2]],10,2,[0,1,0],.3),i*170)});if(n)this.hurt(n,'游不動，溺水了')}if(this.me)this.me.uni.uSoak.value=this.sw?.wet||0;
  if(!this.flying){this.f.stamina=min(1,this.f.stamina+dt*(this.speed<.1?.07:.03))}
  this.left=min(this.left+dt,.12);while(this.left>=STEP-1e-9&&!this.limp){this.left-=STEP;this[STEPS[this.mode]](STEP)}
  this.pose(dt)}
 // 被車撞到(town/crash.js):站著、走路、低空飛過都算
 struck(){const C=this.cars,L=this.limp,p=this.p;if(!C||this.held&&!L)return false;const H=this.hitBy=this.hitBy||new Map,h=C.find(L?[L.c]:this.flying&&this.mode!=='land'?[this.f.x,add(this.f.x,UP,-.28)]:[[p[0],p[1]+.4,p[2]],[p[0],p[1]+.72,p[2]]],L?.16:.17,this.under?.car,c=>this.t-(H.get(c)??-9)<.35);if(!h)return false;
  const v=L?L.vel:this.flying&&this.mode!=='land'?this.f.v:this.facing.map(x=>x*this.speed),R=C.solve(h,v,'eagle');if(!R)return false;H.set(h.car,this.t);const was=this.dead;this.v=[...R.v];if(!L)this.lose(R.spin);this.limp.kick(R,C);this.v=[...R.v];this.rest=0;this.why=R.why;
  this.sound.event('slam',clamp(R.hit/12,.25,1),0,this.ear);this.fx.burst('feather',R.at,Math.round(10+R.hit*2.4),1.6+R.hit*.12,R.v,.12);this.K.kick=1;if(!was){this.dealt=R.hurt*this.s.hp;this.dealtAt=this.t;this.note(R.say);this.hurt(R.hurt*this.s.hp,R.why);C.react(R)}return true}
 /* ---- 地面 ---- */
 push(p){let hit=null;for(const[y,r]of[[.4,.19],[.74,.12]])for(let i=0;i<2;i++){const q=this.town.contact(p[0],p[1]+y,p[2],r,true);if(!q||q[1]>.7)break;p[0]+=q[0]*q[3];p[2]+=q[2]*q[3];if(!hit||q[3]>hit[3])hit=q}return hit}
 ground(h){
  const I=this.in,s=this.s,p=this.p,W=this.held;let goal=null,want=0;
  if(this.go){this.go.t+=h;goal=wire(W)?this.across(W):this.heading;want=this.speed>1&&!W?s.run:0;if(abs(wrap(goal-this.a))<.22||this.go.t>2){if(this.begin())return}}
  else if(W){if(I.any)goal=wire(W)?this.across(W):atan2(I.wish[0],I.wish[2])}
  else if(this.fp&&this.in.back){ // 第一人稱按 S:停下來,再面向視線倒退走
   if(!this.rev&&this.speed>.25){goal=this.a;want=0}else{this.rev=true;goal=atan2(-I.wish[0],-I.wish[2]);want=s.walk*.7}}
  else if(this.rev&&this.speed>.12){goal=this.a;want=0}
  else if(I.any){this.rev=false;goal=atan2(I.wish[0],I.wish[2]);want=(I.run?s.run:s.walk)*(this.grip?1-min(.6,this.grip.m*.14):1)}
  else if(this.fp)goal=abs(wrap(this.heading-this.a))>.8||this.turning?this.heading:null;
  if(this.sw)want=min(want,this.sw.cap(I.run));
  // 很重:轉身要先轉得起來,停也要慢慢停
  const err=goal===null?0:wrap(goal-this.a),top=mix(s.turn,s.turn_run,smooth(.8,2,this.speed)),w=goal===null?0:clamp(err*4.2,-top,top);this.turning=this.fp&&abs(err)>.1;this.w+=clamp(w-this.w,-s.turn_acc*h,s.turn_acc*h);this.a=wrap(this.a+this.w*h);want*=clamp(1.25-abs(err)*.75,0,1);
  if(!I.any&&this.speed>.6){const f=this.facing,r=this.speed*.32+.25;if(p[1]-this.town.floor(p[0]+f[0]*r,p[2]+f[2]*r,p[1]+.32).y>.35)this.speed=max(.3,this.speed-9*h)} // 快到邊緣了,用力煞住
  const fast=this.speed>s.run*1.05,acc=want>this.speed?s.accel:-(fast?max(s.brake,this.speed*.95):s.brake);this.speed=want>this.speed?min(want,this.speed+acc*h):max(want,this.speed+acc*h);
  this.open=damp(this.open,this.sw?.swim?.3:fast?1:smooth(1.2,2.2,this.speed)*.55,fast?14:4,h);if(W){this.speed=0;return}
  if(this.speed<=.12&&!(this.fp&&I.back))this.rev=false;const f=this.rev?this.facing.map(v=>-v):this.facing,q=[p[0]+f[0]*this.speed*h,p[1],p[2]+f[2]*this.speed*h],b=this.push(q);if(b){const d=-(b[0]*f[0]+b[2]*f[2]);if(d>.2)this.speed*=1-min(1,h*14*d)}
  const g=this.town.floor(q[0],q[2],p[1]+.32),deep=p[1]-g.y;
  this.sw?.at(g,h);this.sw?.drift(q,h);
  if(g.n[1]<.6&&deep<.3){this.speed=0;return}
  if(deep>.3){ // 走到邊緣:跑得快就直接飛出去,慢的話停在邊上
   if(this.rev){this.speed=0;this.tell('後面是落差');return}if(deep<.75){this.leave(f,this.speed,0);return}if(I.any&&I.run&&this.speed>s.walk*1.3&&deep>s.edge){this.p=q;this.speed=max(this.speed,2);this.lift('perch',.6);return}
   this.speed=0;this.tell(deep>s.edge?'前面是懸空的，按 Space 蹬出去':'前面是落差');return}
  p[0]=q[0];p[2]=q[2];p[1]=damp(p[1],g.y,26,h);this.n=unit(this.n.map((v,i)=>damp(v,g.n[i],8,h)));this.car=g.car;if(!g.car&&!g.depth&&this.speed<3){this.safe=[p[0],g.y,p[2]];this.safeHeld=null}
  if(g.car&&g.car.v>.3&&!g.car.cat){p[0]+=sin(g.car.a)*g.car.v*h;p[2]+=cos(g.car.a)*g.car.v*h}}
 across(W){const v=this.heading;return sin(v-W.a)>=0?W.a+PI/2:W.a-PI/2} // 電線上只能面向兩側
 tell(t){if((this.toldAt||-9)<this.t-2.5){this.toldAt=this.t;this.note(t)}}
 // 小落差:張開翅膀跳下去
 leave(f,v,up){this.mode='hop';this.free=true;this.clock=.6;this.v=[f[0]*max(.7,v),up,f[2]*max(.7,v)]}
 hopStep(h){
  const p=this.p,s=this.s;if(!this.free){this.clock+=h*1.15;this.speed=damp(this.speed,this.speed*.9,4,h);if(this.clock>=.55){const f=this.facing,v=this.in.any?max(.9,this.speed*1.05):this.speed;this.free=true;this.v=[f[0]*v,s.hop,f[2]*v];this.sound.event('leap',1,0,this.ear);this.beatNoise(.7)}return}
  this.clock=min(1.05,this.clock+h*.8);const v=this.v;v[1]-=G*.82*h;for(let i=0;i<3;i++)p[i]+=v[i]*h;const b=this.push(p);if(b){const k=dot(v,b);if(k<0){v[0]-=b[0]*k;v[2]-=b[2]*k}}
  const g=this.town.floor(p[0],p[2],p[1]+.12);if(v[1]<=0&&p[1]<=g.y+.005){if(g.depth>.05)this.sw?.plunge(-v[1]);p[1]=g.y;this.settle(hypot(v[0],v[2]),-v[1])}}
 /* ---- 起飛 ---- */
 begin(){
  const s=this.s,d=this.facing,W=this.held,e=this.edge(d,W?1.6:1),deep=W?this.p[1]-this.town.floor(this.p[0]+d[0]*.9,this.p[2]+d[2]*.9,this.p[1]-.3).y:e?e.h:0;this.go=null;
  if(W||e&&e.h>=s.edge&&e.d<.95){ // 高處:先看前面和下面有沒有空間
   // 蹬出去以後往下滑的那條路,有多長是空的(最多看 40 公尺)
   const reach=b=>{const u=[sin(b),0,cos(b)],o=[this.p[0]+u[0]*.2,this.p[1]+.5,this.p[2]+u[2]*.2],at=(l,y)=>[o[0]+u[0]*l,o[1]-y,o[2]+u[2]*l];if(this.clear(u,6.5,this.p,[.3,.75],.6)<6||deep>2&&!this.open_(o,at(5,1.1),.95))return 0;let l=5;for(const[q,y]of[[11,1.6],[18,1.9],[28,1.9],[40,1.9]]){if(!this.open_(at(l,l<6?1.1:l<12?1.6:1.9),at(q,y),1.05))return l;l=q}return l};
   // 正前方不夠遠(電線對面就是房子):蹲下時先轉向街道空的那一側,再蹬出去
   let far=reach(this.a);this.twist=0;if(far<28)for(const b of[.45,-.45,.8,-.8,1.1,-1.1,1.4,-1.4]){const q=reach(this.a+b)-abs(b)*3;if(q>far+3){far=q;this.twist=b}}
   if(far<13){this.twist=0;this.note('前面太擠了，換個方向');return false}if(W&&this.slide(this.p,this.a,3)<2.9){if(this.clear(d,s.runway)<s.runway-.05){this.note('下面有東西擋著，換個方向');return false}this.stretch=1.4;this.lift('launch',0);return true}if(!W&&deep<1.1){this.note('下面空間不夠');return false}
   this.lift('perch',this.speed>1?.3:0);return true}
  if(this.grip?.m>2){this.note('太重了，從平地飛不起來。按 X 放開，或拖到高處再飛');return false}
  if(this.clear(d,s.runway)<s.runway-.05&&(!e||e.d>1)){this.note('前面空間不夠助跑，換個方向');return false}
  // 平地:頂風的時候不用跑那麼快。已經在跑就跳過蹲下和張翅
  const wind=-dot(this.sky.at(this.p[0],1,this.p[2]),d);this.stretch=clamp((s.off_speed-wind)/3.2,1.15,1.7);let t=0;if(this.speed>.7)for(t=.6;t<1.1&&pace('GroundLaunch',t)*this.stretch<this.speed;t+=.02);this.lift('launch',t);return true}
 lift(mode,t){if(mode!=='perch')this.twist=0;if(this.mode!==mode)this.join(.18);this.mode=mode;this.clock=t;this.free=false;this.goal=null;this.wait=0;this.deep=null;this.from=[...this.p]}
 abort(why){if(why)this.note(why);this.join(.3);this.mode='ground';this.open=1;this.cool=.6}
 launch(h){
  if(this.free)return this.soar(h);const W=this.sw;if(W?.swim)W.rise=damp(W.rise,.34*smooth(.6,4,this.speed),7,h); // 在水面上助跑:越快身體越往上抬
  const L=this.profile.launch,s=this.s,p=this.p,f=this.facing,t0=this.clock,t1=this.clock+=h;const v=max(this.speed>.7&&t0<1?this.speed:0,pace('GroundLaunch',t1)*this.stretch);this.speed=t1>L.open-.2?max(this.speed,v):v;
  if(t1>.3){this.w=damp(this.w,clamp(wrap(this.heading-this.a)*2,-.7,.7),6,h);this.a=wrap(this.a+this.w*h)}else this.w=damp(this.w,0,8,h);
  const need=this.speed*this.speed/7+.55;if(t1<L.off-.04&&this.speed>.5&&this.clear(f,need+.4)<need){this.abort('前面有東西，取消起飛');return}
  const q=[p[0]+f[0]*this.speed*h,p[1],p[2]+f[2]*this.speed*h],b=this.push(q);if(b&&-(b[0]*f[0]+b[2]*f[2])>.3){this.speed*=.3;this.abort('前面有東西，取消起飛');return}
  const g=this.town.floor(q[0],q[2],p[1]+.32);p[0]=q[0];p[2]=q[2];if(p[1]-g.y>.5){this.takeAir(this.speed,.7);return}p[1]=damp(p[1],g.y,26,h);if(g.car&&!g.car.cat){p[0]+=sin(g.car.a)*g.car.v*h;p[2]+=cos(g.car.a)*g.car.v*h}
  if(t1>=L.off){if(W?.swim)this.fx.burst('water',add(p,UP,.4),26,2.6,[f[0]*2,1.6,f[2]*2],.5);this.takeAir(max(this.speed,3.2*this.stretch),s.off_up*(W?.swim?1.35:1))}}
 perch(h){if(this.free)return this.soar(h);const L=this.profile.perch,s=this.s,f=this.facing;this.clock+=h;const v=max(this.speed,pace('PerchLaunch',this.clock)*.8);if(this.speed>0){this.p[0]+=f[0]*this.speed*h*.6;this.p[2]+=f[2]*this.speed*h*.6}
  if(this.twist){const u=min(1,h/max(h,L.off-.05-this.clock)),t=clamp(this.twist*u*1.6,-3.6*h,3.6*h);this.twist-=t;this.a=wrap(this.a+t);this.bird.aimYaw-=t}
  if(this.clock>=L.off)this.takeAir(max(s.push,this.speed+1.6),.55);else this.w=0}
 // 離開地面:之後的位置和姿勢全部交給飛行物理
 takeAir(v,up){const f=this.facing,c=this.profile.center,q=yawQ(this.a),car=this.car&&!this.car.cat?this.car:null;this.free=true;this.held=null;this.car=null;const V=[f[0]*v,up,f[2]*v];if(car){V[0]+=sin(car.a)*car.v;V[2]+=cos(car.a)*car.v}const st=this.f.stamina,off=Q.rot(q,c);this.f.reset(add(this.p,off),V,this.a,0);this.f.stamina=st;this.v=V;this.last=[...this.f.x];this.show=null;this.airT=0;this.offAt=[...this.p];this.lowest=this.p[1];this.sound.event('leap',1,0,this.ear);this.fx.burst('dust',add(this.p,UP,.03),9,.9)}
 /* ---- 飛行:這一小步要做什麼動作 ---- */
 soar(h){
  const f=this.f,s=this.s,I=this.in,e=this.bird,T=this.town,c={yaw:this.heading,pitch:e.aimPitch,tuck:[...I.tuck],raise:[...I.raise],brake:I.s?1:0,legs:0,beat:null,gain:1,ground:this.high};this.airT+=h;this.stats.air+=h;
  const launch=this.mode!=='air';
  if(launch){ // 起飛動畫還在播:拍翼的力道跟著動畫走
   const L=this.profile[this.mode],end=this.mode==='launch'?3.25:1.6,t=this.clock;c.tuck=[0,0];c.raise=[0,0];c.brake=0;c.beat=d=>{this.clock+=d;const b=this.motion.beat(L.clip,this.clock);this.beating(b);return b};c.launch=1;c.gain=s.gain[this.mode==='launch'?0:1];
   if(this.mode==='launch')c.pitch=clamp(e.aimPitch,.12,.24);else{const deep=this.high??9;c.pitch=t<1.15?-.42*smooth(2.4,6,deep):clamp(e.aimPitch,-.35,.12)}
   c.yaw=this.a+clamp(wrap(this.heading-this.a),-1,1)*smooth(L.off,L.off+1,t);if(t>=end||I.tuck[0]&&I.tuck[1]&&t>end*.6){this.mode='air';this.flapT=0;if(I.w)this.beat()}
  }else{
   if(this.goal){if(!this.goal.path){this.goal=null}else if(this.glidein(h))return}else this.gbank=this.gp=undefined;this.dash=I.run&&!this.goal&&!I.s&&f.stamina>.02?1:0;
   // 沒拍翼也沒刻意抬頭:用一點高度換速度,維持在一般飛行速度
   if(!this.goal&&!this.dash&&!I.s){const[a,b,d]=s.trim;c.pitch-=a*(1-smooth(b,d,f.air))*(1-smooth(.12,.3,e.aimPitch))*smooth(-.5,-.1,e.aimPitch)*smooth(1.5,10,this.high)*(this.burst||I.w?0:1)*(1-smooth(.4,1.7,this.lifted=damp(this.lifted||0,f.wind?.[1]||0,1.2,h)))} // 進到上升氣流就放慢,盤旋半徑才夠小
   this.power(c,h)}
  // 收單邊翅膀轉彎時,視線跟著身體轉;放開以後就朝新的方向飛
  const hand=abs(c.tuck[0]-c.tuck[1]+(c.raise[1]-c.raise[0])*.8)>.02;if(hand&&!launch){const y=f.head;if(this.head0!==undefined)e.aimYaw-=clamp(wrap(y-this.head0),-.1,.1);this.head0=y;c.yaw=y}else this.head0=undefined;
  // 飛出鎮外或飛太高,自己轉回來
  const S=this.S,x=f.x,B=S.BOX,m=s.margin,out=max(B.x0-m-x[0],x[0]-B.x1-m,B.z0-m-x[2],x[2]-B.z1-m-95);if(out>0){const to=atan2(S.MID.x-x[0],S.MID.z-x[2]);e.aimYaw+=clamp(wrap(-to-e.aimYaw),-1,1)*1.6*clamp(out/14)*h;this.tell('飛出鎮外了，帶你回頭')}
  if(x[1]>s.ceiling){c.pitch=min(c.pitch,-.12);this.tell('太高了，空氣變薄')}
  for(let i=0;i<2;i++)c.tuck[i]=max(c.tuck[i],this.flinch[i]*.8);
  // 快碰到地面時會自己拉平;刻意往下衝(看得很低)就不幫忙
  if(!launch&&!this.goal&&!this.strike?.q&&this.high<4&&e.aimPitch>-.5&&!(c.tuck[0]&&c.tuck[1]))c.pitch=max(c.pitch,mix(.04,e.aimPitch,smooth(1,4,this.high)));
  this.swoop?.(h,c);if(this.mode==='latch'||this.limp)return;
  f.update(h,c,(a,b,d)=>this.sky.at(a,b,d));this.ctl=c;this.v=[...f.v];this.speed=hypot(f.v[0],f.v[2]);this.a=f.head;this.after(h)}
 beating(b){if(b>1.15&&!(this.loud>1.15)){this.beatNoise(1);this.K.kick=max(this.K.kick,.1)}this.loud=b}
 beatNoise(p){const s=this.sound;if(s.ctx&&s.on&&!s.quiet){s.puff(230,.26,.3*p,.55,.42);s.puff(90,.2,.22*p,.7,.6)}}
 // 開始一輪強力拍翼(三下)
 beat(gain=1){if(this.burst||this.f.stamina<this.s.burst_min)return false;this.burst={t:.16,gain,w:0};return true}
 power(c,h){
  const f=this.f,s=this.s,I=this.in,V=f.air,b=this.burst;this.flapT=(this.flapT||0)+h;
  if(!b){
   const climb=c.pitch>.1,low=V<f_ref(f)*1.05,tuck=c.tuck[0]&&c.tuck[1];
   // 按 W:先拍一輪;一直按著,爬升或速度不夠就再拍,夠快了就滑翔
   if(this.dash){if(!tuck&&this.dash>0){if(f.stamina<s.burst_min)this.tell('沒力氣衝刺了，先滑翔恢復體力');else this.beat()}}
   else if(I.w&&!tuck&&!this.goal){if(f.stamina<s.burst_min){this.tell('沒力氣拍翼了，先滑翔恢復體力')}else if(!this.wasW||this.flapT>(climb||V<9?0:s.rest)&&(climb||V<s.cruise*.9))this.beat()}
   // 本能:快要撐不住、或失速以後機頭已經往下,就用力拍幾下
   // 剛離地:連續拍到有足夠的高度和速度為止
   else if(!tuck&&!this.goal&&!I.s&&this.airT<7&&f.stamina>.35&&abs(this.bird.aimPitch)<.35&&(V<14.5||this.high<5))this.beat();
   else if(!tuck&&!this.goal&&this.flapT>2.6&&f.stamina>.25&&this.bird.aimPitch<.3&&!I.s&&(f.stall>.45&&f.gamma<-.25||low&&this.high<7&&this.high>1.2))this.beat(.85)}
  this.wasW=I.w;if(this.dash){c.sprint=1;this.K.kick=max(this.K.kick,.02)}
  if(this.burst){const q=this.burst;c.gain=q.gain;c.beat=d=>{q.t+=d*s.rate;const p=this.motion.beat('PowerBurst',q.t);this.beating(p);return p};this.stats.flap+=h;
   // 還按著 W 又在爬升:中間不停,接著拍
   if(q.t>1.48-.002&&(this.dash||I.w&&!this.goal&&(c.pitch>.1||V<9))&&f.stamina>s.burst_min)q.t-=1.16;if(q.t>1.56||c.tuck[0]&&c.tuck[1]){this.burst=null;this.flapT=0}}}
 // 這一小步之後:離地多高、有沒有撞到
 after(h){
  const f=this.f,T=this.town,s=this.s,c=f.x,was=this.last||c,d=sub(c,was),l=hypot(...d);
  // 只查「上一小步到這一小步」中間有沒有牆,飛再快也不會穿過去。每一步都要更新 last,也絕對不能拿很久以前的位置來比
  if(l>.02&&l<1.5){const q=this.cast(was,d.map(v=>v/l),l+.05,true);if(q&&!q.who?.ped){for(let i=0;i<3;i++)c[i]=q.p[i]+q.n[i]*.06}}
  this.last=[...c];
  const g=T.floor(c[0],c[2],c[1]+.05);this.under=g;this.high=c[1]-this.profile.center[1]-g.y;this.p=[c[0],c[1]-this.profile.center[1],c[2]];
  for(let i=0;i<2;i++){const m=T.contact(c[0],c[1],c[2],s.body,true);if(!m||m[4]?.ped&&(this.strike||this.pull>0))break;if(!this.bump(m))return;}
  // 碰到水面:腳和肚子先在水上刮,慢下來就浮著
  if(g.depth>.05&&this.high<.05&&this.airT>.35&&!this.strike?.near&&!(this.mode==='launch'&&this.airT<1.8&&f.v[1]>-.5)){const v=hypot(f.v[0],f.v[2]),k=Math.exp(-(v>9?2.6:4.2)*(1/120));f.v[0]*=k;f.v[2]*=k;if(this.high<0){c[1]-=this.high*.5;if(f.v[1]<0){this.sw?.plunge(-f.v[1]);f.v[1]*=-.05}}if(this.airT-(this.skimAt||-9)>.12){this.skimAt=this.airT;this.fx.burst('water',[c[0],g.level+.02,c[2]],4+Math.round(v),1+v*.12,[f.v[0]*.35,1,f.v[2]*.35],.4)}if(v<7&&f.v[1]<.8){this.settle(min(v,2),0);this.note('浮在水上，按 Space 起飛')}return this.mode==='air'||this.mode==='launch'?this.tips():undefined}
  // 腳碰到地面
  if(this.high<.03&&this.airT>.35&&!this.strike?.near&&!g.water&&g.n[1]>.75&&f.v[1]<.2){const sink=-f.v[1],v=hypot(f.v[0],f.v[2]);if(sink<s.safe&&abs(f.bank)<.9){if(v<9.5){this.settle(v,sink);return}if(this.high<-.08){this.crash([0,1,0],max(sink,s.safe+.4+(v-9.5)*.3),'落地太快，翻了一圈');return}}}
  this.tips()}
 // 身體碰到東西。回傳 false 表示已經換狀態
 bump(m){const f=this.f,s=this.s,N=[m[0],m[1],m[2]],car=m[4]?.car,cv=car?[sin(car.a)*car.v,0,cos(car.a)*car.v]:[0,0,0],rv=sub(f.v,cv),vn=-dot(rv,N);for(let i=0;i<3;i++)f.x[i]+=N[i]*m[3];if(vn<=0)return true;
  if(N[1]>.75&&this.airT<.5&&vn<3){f.v[1]=max(f.v[1],.3);return true}
  if(N[1]>.75&&vn<s.safe&&!this.under.water){const v=hypot(rv[0],rv[2]);if(v<10){this.settle(v,vn);return false}}
  if(vn>s.safe){this.crash(N,vn,car?(car.cat?car.kind==='bear'?'撞到棕熊':'撞到貓':'撞上車子'):N[1]>.6?'摔到地上':m[4]?'撞上樹或車':'撞上牆');return false}
  for(let i=0;i<3;i++)f.v[i]+=N[i]*vn*1.15;this.scrape(vn,N);return true}
 scrape(vn,N,side=null){if(vn>1.2&&this.t-this.hurtAt>.25){this.hurtAt=this.t;this.sound.event('bump',clamp(vn/7,.2,1),0,this.ear);this.fx.burst('feather',this.f.x,2+Math.round(vn),1,this.v,.3);this.K.kick=max(this.K.kick,clamp(vn/10))}if(side!==null)this.flinch[side]=clamp(this.flinch[side]+vn*.12)}
 // 翅膀:從肩膀往翼尖看,伸出去的範圍裡有東西就會勾到
 tips(){const f=this.f,s=this.s,P=this.profile.flight;for(let i=0;i<2;i++){const w=f.wing[i],L=(P.span/2)*(P.span_min+(1-P.span_min)*clamp(w.ext))*s.reach,d=Q.rot(f.q,[w.s*cos(w.lift),sin(w.lift),0]),q=this.cast(f.x,d,L,true);if(!q||q.t<.12||q.who?.ped&&(this.strike||this.pull>0))continue;const r=d.map(v=>v*q.t),vt=add(f.v,cross(Q.rot(f.q,f.w),r)),vn=-dot(vt,q.n),over=(L-q.t)/L;if(this.airT<.6&&q.n[1]>.7)continue;
   if(vn>s.safe+2.4&&over>.45){this.crash(q.n,vn*.72,q.who?.car?'翅膀撞上車子':q.who?'翅膀撞到東西':'翅膀撞上牆');return}
   // 沒有撞得很重:翅膀彈回來,身體被推開、轉一點
   const j=(max(0,vn)*.5+over*2.2)*.16;for(let k=0;k<3;k++)f.v[k]+=q.n[k]*j;f.w[1]=clamp(f.w[1]-w.s*.05*over*max(1,vn),-2.5,2.5);if(vn>1.5){for(let k=0;k<3;k++)f.v[k]*=1-.012*over;this.scrape(vn*.6,q.n,i)}}}
 splash(){this.sound.event('splash',1,0,this.ear);this.fx.burst('water',add(this.p,UP,.1),30,3);this.note('掉進水裡，回到剛才的地方');this.join(.01);this.showP=null;this.stand(this.safe,this.a,this.safeHeld);this.snap()}
 /* ---- 降落 ---- */
 // 準星指到的位置:樹枝、電線、雕像,或任何夠平的地方
 pick(cam){const d=this.view,o=[cam.position.x,cam.position.y,cam.position.z],c=this.f.x,S=this.S;let best=null,sc=.22;for(const r of[9,24,44])for(const q of S.nearPerches(c[0]+d[0]*r,c[1]+d[1]*r,c[2]+d[2]*r,r*.5)){const e=sub([q.x,q.y,q.z],o),l=hypot(...e),t=dot(e,d)/l;if(t<.9)continue;const k=Math.acos(min(1,t))+l*.0015;if(k<sc&&this.roomy(q)){sc=k;best=q}}
  const h=this.cast(o,d,95,false);if(sc>.05&&h&&h.n[1]>.8&&h.p[1]>-1){const t=this.spot(h.p[0],h.p[2],h.p[1]+.06);if(t)return t}return best}
 spot(x,z,limit){const f=this.town.floor(x,z,limit);if(f.water||f.car||f.n[1]<.8||this.town.contact(x,f.y+.62,z,.4,true))return null;return{x,y:f.y,z,name:f.y>2.4?'屋頂':f.y>.3?'平台':f.y>.1?'人行道':'地面'}}
 descend(){const f=this.f,s=this.s;let L=this.aim?[this.aim]:[];if(!L.length){ // 沒有指到東西:沿著現在的方向往前找
   const v=hypot(f.v[0],f.v[2]),d=[sin(f.head),0,cos(f.head)],D=v*v/(2*s.flare)+3;for(let r=D+max(0,this.high-3)*1.5,i=0;i<30&&L.length<5;i++,r+=2.5)for(const w of[0,3,-3]){const q=this.spot(f.x[0]+d[0]*r+d[2]*w,f.x[2]+d[2]*r-d[0]*w,f.x[1]);if(q){L.push(q);break}}}
  for(const t of L){const path=this.plan(t);if(path){this.goal={...t,t:0,path,s:0};this.note('降落：'+(t.name||t.on));return}}
  this.note(L.length?'那裡被擋住了，換個角度再試':'這裡沒有地方可以降落')}
 // 這一段路(身體加翅膀的寬度)有沒有東西擋住
 open_(a,b,wide=.95,end=0,low=-.32){const d=sub(b,a),l=hypot(...d);if(l<.3)return true;const u=d.map(v=>v/l),r=unit([u[2],0,-u[0]]);for(const k of[0,wide,-wide,wide*.5,-wide*.5])for(const y of k?[abs(k)<wide?low*.6:.1]:[low,.35])if(this.cast([a[0]+r[0]*k,a[1]+y,a[2]+r[2]*k],u,l-end,false))return false;return true}
 // 最後一段貼近地面,逐點檢查身體會不會碰到長椅、車、花台
 strip(F,T){const n=Math.ceil(hypot(T[0]-F[0],T[2]-F[2])/.9);for(let i=0;i<n;i++){const u=i/n;if(this.town.contact(mix(F[0],T[0],u),mix(F[1],T[1],u)-.1,mix(F[2],T[2],u),.34,true))return false}return true}
 /* 進場路線。老鷹轉彎需要半徑,所以路線是「轉一個弧、直飛、再轉一個弧、對準目標滑下來」(Dubins 曲線)。
    試 24 個方向、三種坡度、四種轉法、先降或後降,從最短的開始檢查有沒有障礙,用第一條通的。 */
 plan(T){
  const s=this.s,f=this.f,h0=f.head,a=T.on?s.flare_perch:s.flare,hf=T.on?.9:1.7,top=[T.x,T.y+.62,T.z],now=max(8,hypot(f.v[0],f.v[2])),lead=now*.4,X=[f.x[0]+sin(h0)*lead,f.x[1]+clamp(f.v[1],-4,2)*.3,f.x[2]+cos(h0)*lead],L=[],B=this.S.BOX,R1=clamp(now*now/(G*1.05),16.5,40);
  const n=h=>[cos(h),-sin(h)],w2=v=>{v=((v%(2*PI))+2*PI)%(2*PI);return v>6.2?0:v},curve=(p,h,q,H,r1,r2,s1,s2)=>{const c1=[p[0]+s1*r1*n(h)[0],p[2]+s1*r1*n(h)[1]],c2=[q[0]+s2*r2*n(H)[0],q[2]+s2*r2*n(H)[1]],dx=c2[0]-c1[0],dz=c2[1]-c1[1],D=hypot(dx,dz),k=s2*r2-s1*r1;if(D<=abs(k)+.01)return null;const l=sqrt(D*D-k*k),go=atan2(dx,dz)-atan2(k,l),t1=w2(s1*(go-h)),t2=w2(s2*(H-go));return{c1,c2,t1,t2,l,go,len:r1*t1+r2*t2+l}};
  const line=(o,step=.3)=>{const P=[],{c1,c2,t1,t2,go}=o.k,arc=(c,r,s_,a0,t)=>{const m=Math.ceil(t/step);for(let i=0;i<=m;i++){const g=a0+s_*t*i/m;P.push([c[0]-s_*r*cos(g),0,c[1]+s_*r*sin(g)])}};if(t1>.02)arc(c1,o.r1,o.s1,h0,t1);else P.push([X[0],0,X[2]]);if(t2>.02)arc(c2,o.r2,o.s2,go,t2);else P.push([o.A[0],0,o.A[2]]);let q=0;const S=[0];for(let i=1;i<P.length;i++)S.push(q+=hypot(P[i][0]-P[i-1][0],P[i][2]-P[i-1][2]));const dy=o.A[1]-X[1],m=min(q,abs(dy)/.45)||1;P.forEach((v,i)=>{v[1]=X[1]+dy*(o.late?clamp((S[i]-(q-m))/m):q?S[i]/q:1)});P.unshift([...f.x]);P.push(o.F);return P};
  const slows=s.slow,town=this.town,near=q=>q.x>min(X[0],T.x)-55&&q.x<max(X[0],T.x)+55&&q.z>min(X[2],T.z)-55&&q.z<max(X[2],T.z)+55,keep=town.live;town.live=[...keep.filter(e=>e.car&&!e.car.cat),...town.still.filter(e=>near(e.o)),...town.trunks.filter(near).map(t=>({o:t,r:t.r,y0:t.y0,y1:t.y1}))]; // 遠一點的樹幹和停著的車也要算進去
  try{for(const va of[13,17]){const need=va*va/(2*a)+1,slow=max(0,(now*now-va*va)/(2*slows));for(let i=0;i<24;i++){const b=(wire(T)?T.a+PI/2:h0)+i/24*PI*2;if(wire(T)&&abs(sin(b-T.a))<.55)continue;const F=[T.x-sin(b)*need,T.y+.5+hf,T.z-cos(b)*need],run=T.on||[1,2,2.8].every(r=>abs(this.town.floor(T.x+sin(b)*r,T.z+cos(b)*r,T.y+.4).y-T.y)<.3&&!this.town.contact(T.x+sin(b)*r,T.y+.6,T.z+cos(b)*r,.25,true))?0:40;
   for(const[l,g]of[[10,.14],[14,.34],[20,.5]]){const A=[T.x-sin(b)*(need+l),T.y+.5+hf+l*g,T.z-cos(b)*(need+l)];for(const r2 of va>14?[28]:[17,23])for(const s1 of[1,-1])for(const s2 of[1,-1]){const k=curve(X,h0,A,b,R1,r2,s1,s2);if(!k||k.len-r2*k.t2<slow||k.len>380)continue;const dy=X[1]-A[1],q=dy/max(1,k.len);if(q>.8||q<-.13)continue;const c=run+(va>14?12:0)+k.len+l+need+(k.t1+k.t2)*7+(q>.6?55:q>.4?30:q>.25?12:0)+(r2<20?3:0);L.push({c,k,r1:R1,r2,s1,s2,A,F,b,run,va,need});if(dy>5)L.push({c:c+6,k,r1:R1,r2,s1,s2,A,F,b,run,va,need,late:1})}}}}
  L.sort((p,q)=>p.c-q.c);const bad=new Set,seen=new Set;let tries=0,cost=0;
  for(const o of L){const key=o.b.toFixed(2)+o.va;if(bad.has(key))continue;if(!seen.has(key)){seen.add(key);if(!this.open_(o.F,top,.75,.9)||!this.strip(o.F,top)){bad.add(key);continue}}if(++tries>140||cost>2200)break;const P=line(o);let good=true;for(const v of P)if(v[0]<B.x0-120||v[0]>B.x1+120||v[2]<B.z0-120||v[2]>B.z1+120){good=false;break}
   for(let i=1;i<P.length&&good;i++){const d=sub(P[i],P[i-1]),l=hypot(...d);cost++;if(l>.1&&this.cast(P[i-1],d.map(v=>v/l),l))good=false} // 先只看中線,通了再看整個寬度
   for(let i=1;i<P.length&&good;i++){cost+=5;const e=i===P.length-1;good=this.open_(P[i-1],P[i],e?1.05:1.6,0,e?-.5:-1.1)}
   if(!good)continue;const Q_=line(o,.05);{let g=.6,hit=false;for(let i=1;i<Q_.length-1&&!hit;i++){const l=hypot(Q_[i][0]-Q_[i-1][0],Q_[i][2]-Q_[i-1][2])||1e-6;for(;g<l&&!hit;g+=.6){const u=g/l;hit=!!town.contact(mix(Q_[i-1][0],Q_[i][0],u),mix(Q_[i-1][1],Q_[i][1],u),mix(Q_[i-1][2],Q_[i][2],u),.5,false)}g-=l;cost++}if(hit)continue} // 細的東西(招牌、電線桿)再逐點查一次
   Q_.push([T.x-sin(o.b)*.8,T.y+.75,T.z-cos(o.b)*.8]);const S=[0];for(let i=1;i<Q_.length;i++)S.push(S[i-1]+hypot(Q_[i][0]-Q_[i-1][0],Q_[i][2]-Q_[i-1][2]));return{P:Q_,S,b:o.b,va:o.va,need:o.need,tries,short:o.run>0}}
  return null}finally{town.live=keep}}
 /* 降落分兩段:先沿著算好的路線飛過去,夠近了再張翅煞車。速度越快,煞車距離越長。
    沿路線飛的時候,位置用加速度去追,所以不會瞬間轉向;側傾由轉彎的加速度算出來。取消時直接交回飛行物理。 */
 glidein(h){
  const g=this.goal,f=this.f,s=this.s,I=this.in,x=f.x,L=g.path,P=L.P,S=L.S;g.t+=h;if(I.w&&!this.wasW||I.tuck[0]&&I.tuck[1]){this.goal=null;this.wasW=I.w;this.note('繼續飛');return false}this.wasW=I.w;
  g.v??=max(6,hypot(f.v[0],f.v[2]));const dv=clamp(L.va-g.v,-s.slow*h,1.8*h);g.v+=dv;g.s+=g.v*h;const at=q=>{let i=g.i||1;while(i<P.length-1&&S[i]<q)i++;while(i>1&&S[i-1]>q)i--;g.i=i;const l=S[i]-S[i-1]||1,u=(q-S[i-1])/l;return[[0,1,2].map(j=>mix(P[i-1][j],P[i][j],u)),[(P[i][0]-P[i-1][0])/l,(P[i][1]-P[i-1][1])/l,(P[i][2]-P[i-1][2])/l]]},[p,d]=at(min(g.s,S[S.length-1]));
  const k=20,c=2*sqrt(k),nx=at(min(g.s+.8,S[S.length-1]))[1],bend=nx.map((q,j)=>(q-d[j])/.8*g.v*g.v),A=[0,1,2].map(j=>k*(p[j]-x[j])+c*(d[j]*g.v-f.v[j])+(j===1?0:clamp(bend[j],-14,14))),l=hypot(...A),lim=l>20?20/l:1,rt=[cos(f.head),0,-sin(f.head)];for(let j=0;j<3;j++){f.v[j]+=A[j]*lim*h;x[j]+=f.v[j]*h}
  const V=max(3,hypot(f.v[0],f.v[2])),head=atan2(f.v[0],f.v[2]),lat=dot(A,rt)*lim,left=S[S.length-1]-g.s;f.head=head;this.gbank=damp(this.gbank??f.bank,clamp(atan2(lat,G),-.95,.95),6,h);f.bank=f.cmd.bank=this.gbank;f.gamma=atan2(f.v[1],V);this.gp=damp(this.gp??f.pitch,f.gamma*.8+.05+.12*smooth(24,8,left),5,h);f.pitch=this.gp;f.q=Q.mul(yawQ(head),Q.mul(Q.axis(1,0,0,-this.gp),Q.axis(0,0,1,-this.gbank)));f.w=[0,0,0];f.stall=damp(f.stall,0,4,h);f.load=damp(f.load,sqrt(1+(lat/G)**2),6,h);f.wind=this.sky.at(...x);f.air=hypot(...sub(f.v,f.wind));f.up=f.v[1];
  const br=clamp(-dv/h/s.slow)*.8*smooth(.5,-.1,d[1]/.3+.2)+smooth(20,6,left)*.4;this.ctl={brake:br,legs:smooth(24,9,left),beat:this.burst?1:null};for(const w of f.wing){const q=w.s*f.bank>0?-.05:.03;w.ext=damp(w.ext,1,5,h);w.lift=damp(w.lift,f.p.dihedral+.05*f.load+q,6,h);w.inc=damp(w.inc,-w.s*clamp((lat/9.81)*.05,-.08,.08),6,h);w.sep=0}f.tail.spread=damp(f.tail.spread,.3+br*.6,5,h);f.tail.pitch=damp(f.tail.pitch,-br*.25,5,h);
  // 要爬升或速度不夠時拍翼
  const b=this.burst;if(!b&&f.stamina>s.burst_min&&(d[1]>.02||g.v<L.va-.4&&dv>0))this.beat(.8);if(this.burst){const q=this.burst;q.t+=h*s.rate;this.beating(this.motion.beat('PowerBurst',q.t));this.stats.flap+=h;f.stamina=max(0,f.stamina-f.p.energy.flap*h);if(q.t>1.56)this.burst=null}else f.stamina=min(1,f.stamina+f.p.energy.glide*h);
  this.v=[...f.v];this.speed=V;this.a=head;this.last=[...x];const T=this.town,u=T.floor(x[0],x[2],x[1]+.05);this.under=u;this.high=x[1]-this.profile.center[1]-u.y;this.p=[x[0],x[1]-this.profile.center[1],x[2]];
  const m=T.contact(x[0],x[1],x[2],s.body,true);if(m&&!m[4]?.ped&&!this.bump(m))return true;
  // 前面有車開過來:放棄,拉高
  if((g.look=(g.look||0)-h)<=0){g.look=.1;const q=this.cast(x,unit(f.v),V*.9+1,true);if(q?.who?.car?.v>1&&!q.who.car.cat&&hypot(q.p[0]-g.x,q.p[2]-g.z)>1.2){this.goal=null;this.beat();this.airT=3;this.note('前面有東西，重飛');return false}}
  const a=g.on?s.flare_perch:s.flare,vt=g.on?1:L.short?1.5:clamp(V*.27,...s.touch),D=hypot(g.x-x[0],g.z-x[2]);if(D<=(V*V-vt*vt)/(2*a)+.4&&abs(wrap(atan2(g.x-x[0],g.z-x[2])-head))<.3&&left<D+2.5||left<1.5)this.flare(g,V,vt,max(1.2,D));
  return true}
 flare(g,v,vt,D){const x=this.p,f=this.f;this.join(.45);this.goal=null;this.burst=null;this.mode='land';this.down=false;const d0=unit([f.v[0],0,f.v[2]]),d1=unit([g.x-x[0],0,g.z-x[2]]),h=x[1]-g.y;let e=unit(add(d1.map(q=>q*1.6),d0,-.6));if(wire(g)){const s=sin(atan2(d1[0],d1[2])-g.a)>=0?g.a+PI/2:g.a-PI/2;e=unit(add([sin(s),0,cos(s)],d1,.3))}
  this.land_={g,v0:v,vt,D,s:0,P:[...x],m0:[d0[0]*D,clamp(f.v[1]/v*D,-1.15*max(.3,h),1.5),d0[2]*D],m1:[e[0]*D,g.on?.3:-min(1.1*max(.2,h),.28*D),e[2]*D],T:[g.x,g.y,g.z],t:0,v};this.clock=.3;this.landInfo={v0:v,D,vt}}
 land(h){
  const s=this.s,L=this.land_;if(this.down)return this.ran(h);const I=this.in;L.t+=h;
  if(I.w&&!this.wasW&&L.s/L.D<.7){const f=this.f,st=f.stamina,q=this.showQ||yawQ(this.a);f.reset(add(this.p,Q.rot(yawQ(this.a),this.profile.center)),this.v,this.a,.1);f.stamina=st;this.last=[...f.x];this.join(.35);this.mode='air';this.airT=1;this.beat();this.note('重飛');return}this.wasW=I.w;
  // 煞車:速度隨距離遞減,最後剩一點往前的速度,由腳去停
  L.v=sqrt(max(L.vt*L.vt,L.v0*L.v0+(L.vt*L.vt-L.v0*L.v0)*(L.s/L.D)));L.s=min(L.D,L.s+L.v*h);const u=L.s/L.D,b=v=>{const w=v*v;return[2*w*v-3*w+1,w*v-2*w+v,-2*w*v+3*w,w*v-w]},[A,B,C,E]=b(u),o=this.p,P=[0,1,2].map(i=>L.P[i]*A+L.m0[i]*B+L.T[i]*C+L.m1[i]*E);
  this.v=sub(P,o).map(q=>q/h);const hv=hypot(this.v[0],this.v[2]);if(hv>.5)this.a=wrap(this.a+clamp(wrap(atan2(this.v[0],this.v[2])-this.a),-3.2*h,3.2*h));this.p=P;this.speed=L.v;this.high=max(0,P[1]-this.town.floor(P[0],P[2],P[1]+.1).y);
  const touch=this.profile.land.touch,z=[root('Landing',.3)[1],root('Landing',touch)[1]];this.clock=max(this.clock,when('Landing',mix(z[0],z[1],u),.3,touch));
  if(u<.93){const m=this.town.contact(P[0],P[1]+.5,P[2],.18,true);if(m&&!m[4]?.ped){const vn=-dot(this.v,m);if(vn>s.safe){this.crash([m[0],m[1],m[2]],vn,'降落時撞到東西');return}if(vn>1.5&&m[1]<.7){this.settleAir();return}}}
  if(u>=1){const g=L.g;this.p=[...L.T];this.held=g.on?g:null;this.settle(L.vt,.8,true);this.note('停在'+(g.name||g.on))}}
 settleAir(){const f=this.f,st=f.stamina;f.reset(add(this.p,Q.rot(yawQ(this.a),this.profile.center)),[this.v[0]*.4,min(0,this.v[1]),this.v[2]*.4],this.a,0);f.stamina=st;this.last=[...f.x];this.join(.3);this.mode='air';this.airT=1}
 // 腳碰到地面:蹲下吸收力道,剩下的速度用腳跑掉
 settle(v,sink,soft){if(this.sw)this.sw.rise=0;if(!soft&&this.mode!=='hop'){this.join(.22);this.p=[this.p[0],this.under?this.under.y:this.p[1],this.p[2]]}this.goal=null;this.burst=null;this.free=false;this.down=true;this.speed=v;this.touchV=v;this.touchAt=[...this.p];this.mode='land';this.w=0;this.n=UP;this.clock=this.profile.land.touch;this.crouch=clamp(sink/3,.2,1);this.car=null;
  if(this.held){this.speed=0;this.safe=[...this.p];this.safeHeld=this.held}else this.safeHeld=null;if(sink>1.2||v>3){this.fx.burst('dust',add(this.p,UP,.03),6+Math.round(v),.6+sink*.1);this.K.kick=max(this.K.kick,clamp(sink/9))}this.sound.event('land',clamp(.3+sink/5),0,this.ear);const n=this.pain(sink);if(n>=1)this.hurt(n,'落地太重')}
 ran(h){const s=this.s,f=this.facing,q=this.p;if(this.speed>s.run+.15){this.join(.25);this.mode='ground';this.open=1;return} // 落地還很快:張著翅膀往前跑幾步
  this.clock+=h*(this.clock<this.profile.land.settle?mix(1.25,.95,this.crouch):1.1);this.speed=max(0,this.speed-(2.2+this.speed*1.1)*h);if(this.speed>.01&&!this.held){const n=[q[0]+f[0]*this.speed*h,q[1],q[2]+f[2]*this.speed*h];this.push(n);const g=this.town.floor(n[0],n[2],q[1]+.32);if(q[1]-g.y<.3&&g.n[1]>.6)this.p=[n[0],damp(q[1],g.y,26,h),n[2]];else this.speed=0}
  if(this.sw&&!this.held){const g=this.town.floor(q[0],q[2],q[1]+.32);this.sw.at(g,h);if(g.swim){this.p[1]=damp(this.p[1],g.y,12,h);if(this.clock>2.5&&this.speed<.8){this.join(.3);this.mode='ground';this.open=.5;return}}} // 落在水上:翅膀不用慢慢收,很快就能划水或再起飛
  if(this.clock>=3.28||this.clock>2.45&&this.in.any){this.mode='ground';this.open=0}}
 /* ---- 血量、撞擊 ---- */
 pain(v){const s=this.s;return v<=s.safe?0:s.hp*((v-s.safe)/(s.deadly-s.safe))**1.6}
 hurt(n,why){if(this.dead||n<1)return;this.hp=max(0,this.hp-n);this.flash=clamp(this.flash+.3+n/70);this.calmT=0;this.why=why;this.sound.event('hurt',clamp(n/60),0,this.ear);if(this.hp<=0){this.dead=true;this.deadT=0;this.sound.event('die',1,0,this.ear);if(!this.limp)this.lose([0,0,0])}}
 lose(spin){this.loose?.(true);this.strike=null;this.pull=0;this.limp=new R.Limp(this.motion,this.showP||this.p,this.showQ||yawQ(this.a),this.profile.scale,this.town,this.v,spin);this.mode='limp';this.burst=this.goal=this.go=this.held=null;this.free=this.down=false;this.rest=0;this.hitAt=this.dealtAt=-9;this.dealt=0;this.seam=null}
 crash(N,vn,why){const f=this.f,w=this.flying?Q.rot(f.q,f.w):[0,0,0];if(this.flying&&this.mode!=='land')this.v=[...f.v];this.lose([w[0]+(Math.random()-.5)*2,w[1]+(Math.random()-.5)*2,w[2]+(Math.random()-.5)*2]);const c=this.limp.c;this.sound.event('crash',clamp(vn/14,.35,1),0,this.ear);this.fx.burst('feather',c,Math.round(8+vn*1.6),1.6+vn*.08,this.v,.12);this.K.kick=1;const n=this.pain(vn);this.dealt=n;this.dealtAt=this.t;this.note(why+'！');this.hurt(n,why)}
 fallen(dt){const L=this.limp;if(this.dead)this.deadT+=dt;
  if(!(this.dead&&this.rest>1.2)){const v0=L.vel;L.step(dt,this.dead?.08:L.touches?.3:.9,!this.dead&&!L.down&&L.vel[1]<-4);
   if(L.hitN){const n=this.pain((-dot(v0,L.hitN)+G*dt)*.92);if(this.t-this.dealtAt>.6)this.dealt=0;if(n>this.dealt){this.hurt(n-this.dealt,this.why||'摔到地上');this.dealt=n;this.dealtAt=this.t}}
   if(L.hit>2.4&&this.t-this.hitAt>.13){this.hitAt=this.t;const p=L.c;this.sound.event('crash',clamp(L.hit/20,.12,1),0,this.ear);this.fx.burst('dust',[p[0],p[1]-.1,p[2]],Math.round(4+L.hit),.6+L.hit*.06);this.fx.burst('feather',p,2+Math.round(L.hit*.4),1.2,L.vel,.1);this.K.kick=max(this.K.kick,clamp(L.hit/16))}
   this.rest=L.touches&&L.speed<.5?this.rest+dt:max(0,this.rest-dt)}
  const p=L.c,g=this.town.floor(p[0],p[2],p[1]+.1);this.p=[p[0],p[1]-.2,p[2]];this.v=[...L.vel];this.speed=hypot(this.v[0],this.v[2]);this.high=max(0,p[1]-.15-g.y);
  this.soakT=L.afloat&&g.swim?(this.soakT||0)+dt:0;if(g.depth&&!this.dead)this.sw?.at(g,dt);
  if(!this.dead&&(this.rest>.8||L.down>4||L.t>9||this.soakT>.9)){L.show(false);const a=L.heading(this.a),at=[p[0],g.y,p[2]];this.ease=new PET.Ease(this.motion,p,[0,0,0,1],this.profile.scale,1.1);this.limp=null;this.showP=null;this.stand(at,a);this.push(this.p);this.p[1]=this.town.floor(this.p[0],this.p[2],p[1]+.15).y;this.motion.mode='';this.cool=1.1}}
 /* ---- 把結果交給動畫和畫面 ---- */
 pose(dt){
  const M=this.motion,k=this.profile.scale,e=this.bird,f=this.f;
  if(this.limp){const L=this.limp,p=L.c;L.show(this.dead);this.showP=[p[0],p[1]-.3,p[2]];this.showQ=[0,0,0,1];PET.frame(this.group,p,this.showQ,k);this.mid=[...p];this.world([p[0],p[1]-.3,p[2]]);return}
  let P,q,d;const m=this.mode,fly=this.flying&&m!=='land',view=this.view;
  if(fly){const u=clamp(this.left/STEP);q=f.q;const x=add(f.x,f.v,this.left);P=sub(x,Q.rot(q,this.profile.center.map(v=>v*k)))}
  else{const up=unit(add(UP,this.n||UP,.6));q=Q.basis(m==='land'&&!this.down?UP:up,this.facing);P=add(this.p,this.mode==='ground'||m==='launch'||m==='land'&&this.down?this.facing.map(v=>v*this.speed*this.sgn):this.v,this.left);if(m==='perch'&&!this.free)P=[...this.p]}
  const S=this.seam;if(S){if(!S.set){S.set=true;S.d=sub(S.p,P);S.r=Q.mul(S.q,Q.inv(q))}S.t+=dt;const w=1-smooth(0,1,S.t/S.T);if(w<=0)this.seam=null;else{P=add(P,S.d,w);q=Q.mul(Q.slerp([0,0,0,1],S.r,w),q)}}
  if(this.sw?.roll&&this.mode==='ground')q=Q.mul(q,Q.axis(0,0,1,this.sw.roll));this.showP=P;this.showQ=q;this.mid=add(P,Q.rot(q,this.profile.center));const lv=Q.rot(Q.inv(q),view),look={yaw:atan2(lv[0],lv[2]),pitch:asin(clamp(lv[1],-1,1))},ground=w=>{const g=this.town.floor(w[0],w[2],this.p[1]+.3);return this.held?null:g.y-this.p[1]},place={p:P,q,k};
  const w=f.wing,wing=[0,1].map(i=>({ext:w[i].ext*(1-.35*this.flinch[i]),lift:w[i].lift,inc:w[i].inc}));
  if(fly){const b=this.burst,c=this.ctl||{};d={mode:m,t:this.clock,wing,bank:f.cmd.bank*.8+f.bank*.2,tail:{spread:f.tail.spread,pitch:f.tail.pitch},stall:smooth(.1,.8,f.stall),brake:m==='air'?damp(this.last_?.brake||0,(c.brake||0)*(c.beat?.4:1),6,dt):0,legs:damp(this.last_?.legs||0,c.legs||(this.high<2.2&&f.v[1]<-.5&&m==='air'?.8:0),5,dt),load:f.load,air:f.air,gust:abs(f.wind?.[1]||0)*.2,burst:b?{t:b.t,w:min(smooth(.16,.3,b.t),smooth(1.58,1.46,b.t)+(b.t<1.46?1:0))}:null,level:f.bank*.75,look,lookW:.8}}
  else if(m==='land')d={mode:'land',t:this.clock,touch:this.down,v:this.speed,air:this.speed,wing:null,tail:null,look,lookW:this.down?smooth(2.4,3.2,this.clock):.4,stretch:1};
  else if(m==='launch')d={mode:'launch',t:this.clock,v:this.speed,stretch:mix(1,this.stretch,smooth(.5,1,this.clock)),look,lookW:.4};
  else if(m==='perch')d={mode:'perch',t:this.clock,v:0,look,lookW:.4};
  else if(m==='latch'){const t=this.flapC||.32,u=Q.mul(yawQ(this.a),Q.axis(1,0,0,-.5));q=u;this.showQ=q;d={mode:'air',wing,bank:0,tail:{spread:.8,pitch:-.2},stall:0,brake:.55,legs:1,load:1,air:4,gust:0,burst:{t,w:1},level:0,look,lookW:.5}}
  else if(m==='hop')d=this.free||this.clock<.56?{mode:'perch',t:this.clock,v:0,look,lookW:.5}:{};
  else d={mode:'ground',v:this.speed*this.sgn,turn:this.w,open:this.open,look:abs(look.yaw)>2.2?{yaw:0,pitch:0}:look,lookW:1};
  d.place=place;d.ground=ground;d.tailUp=this.tailUp||0;d.peck=this.pecking?.()||0;this.last_=d;M.update(dt,d);if(this.ease&&this.ease.step(dt,P,q,k))this.ease=null;if(this.fp&&this.me)this.talons(dt,P,q,k,d.legs||0);PET.frame(this.group,P,q,k);this.clutch?.(dt);this.world(this.p)}
 // 第一人稱抓獵物:爪子伸到視線前面(只改自己看到的)
 talons(dt,P,q,k,legs){const s=this.strike,on=s||this.mode==='latch';this.tal=damp(this.tal||0,on?clamp(legs):0,on?12:9,dt);if(this.tal<.03)return;const v=this.view,eye=this.me.eye(P,q,k),r=unit(cross(v,UP)),u=cross(r,v);this.motion.legs.forEach((l,i)=>this.me.paw(l,add(add(add(eye,v,.42),r,(i?1:-1)*.085),u,-.2),P,q,k,this.tal));this.motion.body.commit()}
 // 給其他系統(連線、聲音、貓)用的位置
 world(p){const e=this.bird;e.x=p[0];e.y=p[1]+(this.flying?.3:0);e.z=p[2];e.v=this.flying||this.limp?[...this.v]:this.facing.map(v=>v*this.speed*this.sgn);e.speed=hypot(...e.v)}
 get ear(){return{a:{scale:4.5},x:this.p[0],y:this.p[1],z:this.p[2],flying:this.flying,state:this.limp?'Tumble':'',speed:hypot(...this.v),near:0,v:this.v}}
 /* ---- 鏡頭 ---- */
 camera(dt,cam,zoom,view,calm){
  const K=this.K,e=this.bird,f=this.f,T=this.town,fly=this.flying,sp=hypot(...this.v),fast=smooth(9,34,sp),FP=window.FirstPerson,fp=this.fp&&!this.limp,quick=this.fp?60:14,at=this.limp?this.mid||this.p:this.showP||this.p;K.t+=dt;K.kick=damp(K.kick,0,5,dt);K.yaw+=wrap(e.aimYaw-K.yaw)*(1-exp(-quick*dt));K.pit=damp(K.pit,this.limp&&!this.fp?clamp(e.aimPitch,-.6,-.2):e.aimPitch,quick,dt);
  const d=[-sin(K.yaw)*cos(K.pit),sin(K.pit),cos(K.yaw)*cos(K.pit)],n=(a,q)=>sin(K.t*a+q)*sin(K.t*a*.37+q*2),shake=calm?0:smooth(20,40,sp)*.016+K.kick*.07+(fly?f.stall*.02:0);let F,fov,nr=.12,air=false;
  K.lean=damp(K.lean,fly&&!calm&&!this.limp?f.bank*(this.fp?.55:.32):0,4,dt);cam.up.set(0,1,0);
  if(fp){ // 眼睛放在真正的兩眼中間,自己的頭只留喙的前端。平滑的是「眼睛相對於身體」的位置,飛再快也不會落後
   const q=this.showQ,eye=this.me.eye(this.showP,q,this.profile.scale),rel=sub(eye,this.showP);K.eye=K.eye&&hypot(...sub(rel,K.eye))<.6?rel.map((v,i)=>damp(K.eye[i],v,fly?14:26,dt)):rel;F=add(this.showP,K.eye);F[0]+=n(33,1)*shake*.4;F[1]+=n(39,2)*shake*.4;F=FP.clear(T,add(this.showP,Q.rot(q,this.profile.center)),F,.05);fov=[74+(calm?4:18)*fast,4];air=fly&&this.mode!=='latch'&&!this.grip}
  else{K.eye=null;const c=add(this.mid||this.p,UP,fly?.12:.22);if(!K.f||hypot(...sub(c,K.f))>9)K.f=[...c];K.f=K.f.map((v,i)=>damp(v+(fly?this.v[i]*dt:0),c[i],fly?7:10,dt));
   K.dist=damp(K.dist,this.limp?2.8:fly?4+.055*sp:2.7+.15*this.speed,2.2,dt);const rt=[-cos(K.yaw),0,-sin(K.yaw)],up=cross(rt,d),D=K.dist*zoom,off=add(d.map(v=>-v*D),up,D*.16),L=hypot(...off),u=off.map(v=>v/L),q=this.cast(K.f,u,L+.2,false),seen=q?max(.7,q.t-.18):L;K.open=seen<K.open?damp(K.open,seen,24,dt):damp(K.open,seen,3,dt);if(!q&&K.open>L*.97)K.open=L;F=add(K.f,u,min(L,K.open));F[0]+=n(31,1)*shake*D*.3;F[1]+=n(37,2)*shake*D*.3;const g=T.floor(F[0],F[2],F[1]+.1);F[1]=max(F[1],g.y+.18);fov=[57+(calm?5:22)*fast,3.5]}
  F=FP.glide(K,fp?this.mode==='latch'?'eyeL':'eye':'back',F,at,dt,this.limp?.5:fp&&K.key?.startsWith('eye')?.22:.35,!!this.limp||fp&&(this.mode==='latch')!==(K.key==='eyeL')&&K.key!=='back');const inside=FP.inside(K,fp,this.fp);if(K.slide)F=FP.clear(T,add(at,UP,.3),F,.08);
  {const w=max(FP.veil(K,fp),fp?this.me.fade(this.showQ,d):0);this.me.set(inside&&air?2:inside||w>0?1:0,w)}if(fp)nr=FP.near(T,F,air?null:this.people,air?.13:.03); // 在空中時自己另外畫,主畫面的裁切距離就能放大,遠處才不會閃爍
  cam.position.set(...F);cam.lookAt(F[0]+d[0],F[1]+d[1],F[2]+d[2]);cam.rotateZ(-K.lean);K.fov=damp(K.fov,fov[0],fov[1],dt);if(abs(cam.fov-K.fov)>.02||abs(cam.near-nr)>.002){cam.fov=K.fov;cam.near=nr;cam.updateProjectionMatrix()}
  view.x=this.p[0]+d[0]*(fly?40:26);view.z=this.p[2]+d[2]*(fly?40:26);view.dist=fly?55:40;return fly?90:66}
 tip(){const m=this.mode,f=this.f;if(this.dead||this.limp)return'';const T=this.huntTip?.();if(T)return T;if(this.go)return'轉向中…';if(m==='launch'&&!this.free)return'助跑…';if(m==='land')return this.down?'':'W 重飛';if(this.goal)return'降落中　W 取消';
  if(m==='air'){if(f.stall>.4)return'失速：把視線往下看，或按 W 拍翼';if(f.air<f_ref(f)*1.04)return'空速太低：往下看，或按 W 拍翼';return this.stats.air<30?'滑鼠 轉彎　W 拍翼　Shift 衝刺　A＋D 俯衝　S 煞車　E 抓獵物　Space 降落':''}
  if(m==='ground')return this.held?'Space 起飛':'WASD 走路　Shift 快走　E 跳　Space 起飛';return''}
}
const wire=o=>o?.on==='電線',f_ref=f=>sqrt(2*f.p.mass*G/(1.225*f.p.area*f.p.cl_max));
const STEPS={ground:'ground',hop:'hopStep',launch:'launch',perch:'perch',air:'soar',land:'land',latch:'latchStep'};
/* 連線:把動畫需要的狀態壓成一小包,朋友那邊用同一套 Motion 重新播。前 21 格和第 26 格的意義跟貓一樣 */
const MODES=['ground','hop','launch','perch','air','land','limp','latch'],N=43;
Player.prototype.pack=function(time,idle){const d=this.last_||{},w=d.wing||[{ext:1,lift:0,inc:0},{ext:1,lift:0,inc:0}],T=d.tail||{},b=d.burst||{},p=this.limp?this.p:this.showP||this.p,q=this.limp?[0,0,0,1]:this.showQ||yawQ(this.a),l=d.look||{};
 return[time,200+MODES.indexOf(this.mode),this.clock||0,...p,...(this.flying||this.limp?this.v:this.facing.map(v=>v*this.speed*this.sgn)),this.a,d.v||0,d.turn||0,d.open||0,d.touch?1:0,d.stretch||1,...q,this.profile.scale,(this.dead?1:0)|(idle?2:0),w[0].ext,w[0].lift,w[0].inc,w[1].ext,w[1].lift,this.hp/this.s.hp,w[1].inc,d.bank||0,T.spread??.3,T.pitch||0,d.stall||0,d.brake||0,d.legs||0,d.load||1,d.air||0,b.t||0,b.w||0,d.level||0,l.yaw||0,l.pitch||0,d.lookW??1,this.held?1:0,d.gust||0,...(this.limp?this.limp.x.flatMap(a=>sub(a,p)):[]),...(this.freight?.(p)||[])]};
R.isEagle=f=>(f.length===N+1||f.length===N+1+R.LIMP*3)&&Number.isInteger(f[1])&&f[1]>=200&&f[1]<200+MODES.length&&f[19]>.2&&f[19]<3&&abs(hypot(f[15],f[16],f[17],f[18])-1)<.05;
// 朋友的老鷹
R.Puppet=class{
 constructor(kit){this.motion=new R.Motion(kit.model,kit.profile);this.group=this.motion.body.group;this.group.matrixAutoUpdate=false}
 show(a,b,u,late,dt,floor){const n=i=>mix(a[i],b[i],u),c=u>=.5?b:a,M=this.motion,k=c[19],mode=MODES[c[1]-200],go=c[20]&2?0:late,p=[n(3)+n(6)*go,n(4)+n(7)*go,n(5)+n(8)*go],q=Q.slerp(a.slice(15,19),b.slice(15,19),u),H=N+1;
  if(c.length>H){if(!this.skin){this.skin=new R.Skin(M,this.at||p,this.aq||q,k);this.ease=null}const e=a.length===b.length,x=[];for(let i=0;i<R.LIMP;i++)x.push([0,1,2].map(j=>p[j]+(e?n(H+i*3+j):c[H+i*3+j])));this.skin.apply(x,p,!!(c[20]&1));PET.frame(this.group,p,[0,0,0,1],k);this.at=p;this.aq=[0,0,0,1];return p}
  if(this.skin){this.skin=null;this.ease=new PET.Ease(M,this.at,this.aq,k,1);M.mode=''}
  const same=a[1]===b[1]&&b[2]>=a[2],w=[{ext:n(21),lift:n(22),inc:n(23)},{ext:n(24),lift:n(25),inc:n(27)}],m=mode==='hop'?'perch':mode==='limp'?'ground':mode==='latch'?'air':mode;
  M.update(dt,{mode:m,t:same?n(2):c[2],v:n(10),turn:n(11),open:n(12),touch:!!c[13],stretch:n(14),wing:m==='air'||m==='launch'||m==='perch'?w:null,bank:n(28),tail:m==='air'||m==='launch'||m==='perch'?{spread:n(29),pitch:n(30)}:null,stall:n(31),brake:n(32),legs:n(33),load:n(34),air:n(35),burst:c[37]>0?{t:b[36]>=a[36]&&a[37]>0?n(36):c[36],w:c[37]}:null,level:n(38),look:{yaw:a[39]+wrap(b[39]-a[39])*u,pitch:n(40)},lookW:n(41),gust:n(43),place:{p,q,k},ground:c[42]?null:g=>floor(g[0],g[2],p[1]+.3).y-p[1]});
  if(this.ease&&this.ease.step(dt,p,q,k))this.ease=null;this.at=p;this.aq=q;PET.frame(this.group,p,q,k);return p}};
R.Player=Player;R.tool={root,pace,when,ref:f_ref};
})();
