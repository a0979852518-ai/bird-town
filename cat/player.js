/* 玩家操作的貓:走跑跳、爬牆、爬樹、翻上屋頂、鏡頭。
   動作還是用同一套 Motion;這裡只負責物理,以及告訴 Motion 身體在哪裡、朝哪裡、腳下的面在哪裡。
   血量:掉下來的速度越快傷得越重。太高的話空中就失去平衡,骨架放軟(cat/fall.js),可能摔死。 */
(function(){'use strict';
const PET=window.PET,{Q,math:{clamp,mix,smooth,wrap,damp}}=PET,{sin,cos,hypot,abs,min,max,atan2,exp,PI,sqrt,sign}=Math;
const add=(a,b,k=1)=>[a[0]+b[0]*k,a[1]+b[1]*k,a[2]+b[2]*k],dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2],unit=a=>{const l=hypot(...a)||1;return[a[0]/l,a[1]/l,a[2]/l]},cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]],UP=[0,1,0];
const M_=p=>p.cat.motion,c_=p=>p.cat,G=9.8,STEP=1/120,R={
 walk:.6,trot:1.62,run:13.9,sneak:.25, // 公尺/秒。W 是散步(Walk);按 Shift 先小跑(Trot)、奔跑(Run)再衝刺(Sprint),最快每小時 50 公里;C 是潛行(Stalk)
 jump:3.45,hold:9,holdTime:.2, // 起跳速度;按住空白鍵,前 0.2 秒少掉的重力
 up:.38,upRun:.8,down:.42,side:.36, // 爬牆(ClimbWall)。動作原速是每秒 0.11 公尺,這裡大約是 2 倍和 4 倍
 r:.1,step:.24,
 hp:100,heal:7, // 血量、坐著或站著不動時每秒恢復多少
 safe:9,deadly:15.8,tip:12.6,slip:6.5}; // 落地速度(公尺/秒):9 以下(約 4 公尺)沒事,15.8(約 14 公尺)滿血也會死;預計落地會超過 12.6(約 8 公尺)時,掉到每秒 6.5 就失去平衡
const R_HP=R.hp;
class Player{
 constructor(E){Object.assign(this,E);this.sw=window.TownWade?new window.TownWade('cat'):null;if(this.sw&&this.town.wade)this.town=this.town.wade(this.sw);this.cat=null;this.key={};this.K={yaw:0,pit:0,dist:1.8,open:9,f:null,fov:60,kick:0};this.fp=false}
 get on(){return!!this.cat}
 /* ---- 接手一隻貓、放開 ---- */
 take(c,at,yaw){
  if(this.cat!==c){this.hp=min(R.hp,(c.hp??R.hp)+(c.hpAt?(performance.now()-c.hpAt)/1000*R.heal:0));this.flash=0;this.calmT=0}
  this.letGo();this.limp=this.ease=null;this.dead=false;this.deadT=0;this.why='';this.cat=c;(this.me=c.self=c.self||new window.FirstPerson.Self(c.motion.body,c.motion.b.head,c.motion.p.view)).wear(true);this.rev=false;c.player=true;c.brain.on=false;c.stop();c.hop=null;c.lookAt=null;c.mood={};c.group.visible=true;c.late=0;if(at){[c.x,c.y,c.z]=at}
  if(yaw!=null)c.a=yaw;this.p=[c.x,c.y,c.z];this.out=null;this.show=[...this.p];this.v=[0,0,0];this.a=c.a;this.w=0;this.speed=0;this.acc=0;this.q=Q.axis(0,1,0,c.a);this.n=UP;this.mode='ground';this.hitBy=null;this.flung=null;this.left=0;this.push=0;this.cool=0;this.clock=0;this.t=0;this.low=false;this.sit=false;this.ride=null;this.path=null;this.safe=[...this.p];this.prep=0;this.dyno=0;this.tired=0;this.gait=0;this.act=null;this.still=0;this.bored=7;this.calm=0;this.watch=null;c.motion.force('Move');this.town.wait=0;this.sw?.reset();this.snap()}
 drop(){const c=this.cat;if(!c)return;this.letGo();this.me.wear(false);this.me=null;this.cat=null;this.limp=this.ease=null;c.hp=this.dead?R.hp:this.hp;c.hpAt=performance.now();this.dead=false;c.player=false;c.speed=0;c.v=0;c.w=0;const g=this.floor(c.x,c.z,c.y+.3),w=c.world;c.y=max(g.y,-3);c.motion.force('Move');c.brain.on=true;c.brain.focus=null;c.lost=!w.allowed(c.x,c.z)||g.water||g.y>c.homeY+.6;if(!c.lost)c.home={x:c.x,z:c.z,r:c.home.r};c.brain.start('observe')}
 snap(){const c=this.cat;this.K.yaw=this.bird.aimYaw;this.K.pit=this.bird.aimPitch;this.K.f=null;this.K.open=9;this.K.eye=null;window.FirstPerson.still(this.K)}
 /* ---- 腳下的面、面前的牆 ---- */
 floor(x,z,limit){const f=this.town.floor(x,z,limit);for(const e of this.town.live)if(!e.b&&!e.ped&&e.y1<=limit&&e.y1>f.y&&hypot(e.o.x-x,e.o.z-z)<e.r+.03)return{y:e.y1,n:UP,car:null,water:false,tree:true};return f}
 climbable(h){return h&&abs(h.n[1])<.42&&!(h.who&&(h.who.ped||h.who.b))} // 牆、柱子、電線桿、樹幹、雕像都可以;人和車不行
 cast(o,d,L){return this.town.ray(o,d,L,false)}
 // 牆面外面有多少空間。兩棟房子中間的窄縫裡,檢查點不能跑到對面的牆裡
 // 頭頂上有天花板(騎樓、陽台底下):往下放一點,身體才不會卡到天花板上面那一層
 duck(p,h){const q=this.cast([p[0],p[1]-.4,p[2]],UP,.4+h);if(q&&q.n[1]<-.3&&q.p[1]>p[1]-.3&&q.p[1]-h>this.town.floor(p[0],p[2],p[1]).y)p[1]=min(p[1],q.p[1]-h);return p}
 room(p,n,L){const h=this.cast(add(p,n,.004),n,L+.03);return h?max(.02,min(L,h.t-.02)):L}
 wall(p,dir,L=.34){for(const y of[.2,.1]){const h=this.cast([p[0],p[1]+y,p[2]],dir,L);if(this.climbable(h)&&dot(h.n,dir)<-.35&&this.room(h.p,unit(h.n),.2)>.12)return h}return null}
 /* ---- 按鍵 ---- */
 press(code){
  const c=this.cat,M=c.motion,g=this.mode==='ground';if(this.limp)return false;
  if(this.mode==='hold'&&this.harm&&(code==='KeyE'||code==='Mouse0'||code==='Mouse2')){this.claw(code==='Mouse2');return true}
  if(code==='Space'){if(this.mode==='hold')this.offBody([0,1,2].map(i=>this.n[i]*2.6+(i===1?3:0)));else if(this.mode==='wall')this.offWall();else if(g&&!this.prep){if(this.sit||M.group==='sit'){this.sit=false;M.want('Move')}else this.ready('Leap')}return true}
  if(code==='KeyC'){if(this.mode==='hold')this.offBody(this.n.map(v=>v*.9));else if(this.mode==='wall'){this.v=add([0,0,0],this.n,.7);this.fall('Leap')}else if(g){this.low=!this.low;this.sit=false;this.act=null}return true}
  if(code==='KeyX'){if(g){this.sit=!this.sit;this.low=false;this.act=null}return true}
  if(code==='KeyE'&&c.prey&&(this.act?.name==='Catch'||c.fresh)){this.eatNext=true;return true} // 還在咬:咬好就接著吃
  if((code==='KeyE'||code==='Mouse0')&&c.prey&&g&&!this.prep&&this.speed<1.6&&!['Feast','Catch'].includes(this.act?.name)){this.sit=this.low=false;this.act={name:'Feast',t:0,on:false,max:20};M.want('Feast',true);return true}
  if(code==='KeyE'||code==='Mouse0'){if(g&&!this.prep&&this.speed<1.2&&M.group!=='sit')this.doing('PawTap');return true}
  if(code==='KeyZ'){if(g&&!this.prep)this.doing('Stretch');return true}
  if(code==='Mouse2'){if(g&&!this.prep&&M.group!=='sit')this.ready('Dive');return true}
  return false}
 // 起跳前先蹲:用 Jump、Pounce 原本的預備動作,只是比原動作快,按了才不會覺得慢半拍
 ready(state){const run=this.speed>1,d=state==='Dive';this.prep=this.prep0=d?(run?.12:.24):run?.06:.13;this.dip=d?(this.low?.3:run?.32:.18):run?.36:.2;this.dive=d;this.act=null;this.sit=this.low=false;this.clock=this.dip;this.cat.motion.force(state)}
 // 做一個動作:once 是把循環動作從頭到尾做一次
 doing(name,once){this.act={name,once,t:0,on:false};this.sit=this.low=false;this.cat.motion.want(name,true)}
 /* 放著不動時,貓會自己找事做:左右張望、低頭嗅聞、伸懶腰;有車、鳥或別的貓從旁邊過去就警戒 */
 idle_(dt){const c=this.cat,e=this.bird,aim=e.aimYaw+e.aimPitch*3;if(abs(aim-(this.aim??aim))>.004)this.still=min(this.still,1);this.aim=aim;this.calm-=dt;if(this.fp){this.still=0;return} // 第一人稱不自己做小動作,不然畫面會無緣無故低頭
  if(this.mode!=='ground'||this.in.any||this.speed>.02||this.sit||this.low||this.act||this.prep||this.cat.motion.state!=='Move'){this.still=0;return}this.still+=dt;if(this.still<1.2)return;
  if(this.calm<0){this.calm=.4;let best=null;for(const m of c.world.movers(c.x,c.z,7)){if(m.id===c||m.speed<1.2||m.kind==='person')continue;const d=hypot(m.x-c.x,m.y-c.y,m.z-c.z);if(d<(m.kind==='car'?6:4)&&(!best||d<best.d))best={...m,d}}if(best){this.calm=15;this.watch=best;this.doing('Alert',true);return}}
  if(this.still>this.bored){this.bored=5+Math.random()*7;const u=Math.random();u<.5?this.doing('LookAround',true):u<.85?this.doing('Sniff',true):this.doing('Stretch')}}
 /* ---- 每一格 ---- */
 update(dt,k){
  const c=this.cat;this.t+=dt;this.cool=max(0,this.cool-dt);const T=this.town;T.refresh(this.p[0],this.p[2],dt);this.flash=max(0,this.flash-dt*1.3);
  this.calmT=this.mode==='ground'&&this.speed<.05&&!this.prep?this.calmT+dt:0;if(this.calmT>1.5&&this.hp<R.hp)this.hp=min(R.hp,this.hp+R.heal*dt);
  this.struck();
  if(this.limp){this.left=0;this.fallen(dt);this.pose(dt);return}
  if(this.ride){const o=this.ride,r={car:o.car,x:this.p[0],z:this.p[2],pose:o.pose},t=this.bird.carry(r);o.pose=r.pose;this.p[0]=r.x;this.p[2]=r.z;this.a=wrap(this.a+t);if(o.car.cat)this.p[1]=o.car.y+o.car.box[3]}
  if(this.sw&&this.mode!=='hold'){const n=this.sw.tick(dt,this.speed>.1,t=>this.note(t),()=>{this.shakeOff()});if(n)this.hurt(n,'游不動，溺水了')}
  if(this.act?.name==='PawTap'&&this.act.on&&!this.act.hit&&M_(this).top.t>.42){this.act.hit=true;const f=this.facing;this.fx.burst('leaf',[this.p[0]+f[0]*.2,this.p[1]+.03,this.p[2]+f[2]*.2],2,.25);if(this.pounce(true))this.bite();else if(this.harm)this.swipe()}
  if(this.harm)this.clawing(dt);
  // 滑鼠決定視線,WASD 相對於視線
  const Y=this.bird.aimYaw,F=[-sin(Y),0,cos(Y)],L=[cos(Y),0,sin(Y)],iz=(k.w||k.up?1:0)-(k.s||k.down?1:0),ix=(k.a?1:0)-(k.d?1:0),n=hypot(ix,iz)||1;this.wish=[(F[0]*iz+L[0]*ix)/n,0,(F[2]*iz+L[2]*ix)/n];this.in={ix,iz,L,any:!!(ix||iz),run:!!k.shift,jump:!!k.jump};this.idle_(dt);
  this.left=min(this.left+dt,.1);while(this.left>=STEP&&!this.limp){this.left-=STEP;this[{ground:'ground',air:'air',wall:'climb',move:'move',hold:'hold'}[this.mode]](STEP)}
  this.eating(dt);
  // 保險:每 0.2 秒查一次,萬一卡進房子裡就放回剛才還在外面的位置
  if((this.checkT=(this.checkT||0)-dt)<0&&!this.limp&&(this.mode==='ground'||this.mode==='air')){this.checkT=.2;const p=this.p;if(!this.town.buried(p[0],p[1]+.25,p[2]))this.out=[...p];else if(this.out){this.p=[...this.out];this.show=[...this.p];this.v=[0,0,0];this.speed=0;this.path=null;this.fall('Leap',.62)}}
  this.pose(dt)}
 /* ---- 血量、失去平衡、摔傷 ---- */
 fallHurt(v){return v<=R.safe?0:100*((v-R.safe)/(R.deadly-R.safe))**1.6}
 hurt(n,why){if(this.dead||n<1)return;this.hp=max(0,this.hp-n);this.flash=clamp(this.flash+.3+n/70);this.calmT=0;this.why=why;if(this.hp<=0){this.dead=true;this.deadT=0;this.sound.event('die',1,0,this.bird);if(!this.limp)this.lose([0,0,0])}}
 // 被車撞(town/crash.js):掃過頭、身體、屁股三點
 struck(){const C=this.cars;if(!C||this.mode==='hold'||this.mode==='wall')return;const p=this.p,f=this.facing,L=this.limp,H=this.hitBy=this.hitBy||new Map,h=C.find(L?[L.c]:[0,.15,-.13].map(d=>[p[0]+f[0]*d,p[1]+.16,p[2]+f[2]*d]),L?.13:.1,this.ride?.car,c=>this.t-(H.get(c)??-9)<.35);if(!h)return;
  const v=L?L.vel:this.mode==='ground'?f.map(x=>x*this.speed):this.v,R=C.solve(h,v,'cat');if(!R)return;H.set(h.car,this.t);const was=this.dead;this.v=[...R.v];if(!L)this.lose(R.spin);this.limp.kick(R,C);this.rest=0;this.flung={t:this.t,why:R.why};
  this.sound.event('slam',clamp(R.hit/12,.25,1),0,this.bird);this.fx.burst('fur',R.at,Math.round(4+R.hit*1.6),1.2+R.hit*.13,R.v,.12);this.fx.burst('dust',[R.at[0],this.floor(p[0],p[2],p[1]+.2).y+.03,R.at[2]],8,1.6);this.K.kick=1;if(!was){this.note(R.say);this.hurt(R.hurt*R_HP,R.why);C.react(R)}}
 // 骨架放軟。spin 是當下的轉速
 lose(spin){const c=this.cat;this.act=this.path=this.ride=null;this.prep=this.dyno=0;this.sit=this.low=false;this.mode='limp';this.n=UP;this.rest=0;this.hitAt=this.dealtAt=-9;this.dealt=0;this.limp=new PET.Limp(c.motion,this.show,this.q,c.scale,this.town,this.v,spin)}
 fallen(dt){const L=this.limp,c=this.cat;if(this.dead)this.deadT+=dt;
  if(!(this.dead&&this.rest>1.2)){const v0=L.vel;L.step(dt,this.dead?.1:L.touches?.35:1.1,!this.dead&&!L.down);
   // 傷害看整隻貓撞上去的速度;同一次落地分好幾格著地時,只補差額
   if(L.hitN){const n=this.fallHurt(-dot(v0,L.hitN)+G*dt);if(this.t-this.dealtAt>.6)this.dealt=0;if(n>this.dealt){this.hurt(n-this.dealt,this.flung&&this.t-this.flung.t<4?this.flung.why:'從太高的地方摔下來');this.dealt=n;this.dealtAt=this.t}}
   if(L.hit>2.4&&this.t-this.hitAt>.12){this.hitAt=this.t;const p=L.c;this.sound.event('crash',clamp(L.hit/20,.12,1),0,this.bird);this.fx.burst('dust',[p[0],p[1]-.06,p[2]],Math.round(4+L.hit),.5+L.hit*.06);this.K.kick=max(this.K.kick,clamp(L.hit/18))}
   this.rest=L.touches&&L.speed<.5?this.rest+dt:max(0,this.rest-dt)}
  const p=L.c,g=this.floor(p[0],p[2],p[1]+.1);this.p=[p[0],p[1]-.12,p[2]];this.v=[...L.vel];this.speed=hypot(this.v[0],this.v[2]);
  this.soakT=L.afloat&&g.swim?(this.soakT||0)+dt:0;if(g.depth&&!this.dead)this.sw?.at(g,dt);
  if(!this.dead&&(this.rest>.7||L.down>3.5||this.soakT>.7)){ // 爬起來:Rise 動作,從摔倒的姿勢慢慢接上
   L.show(false);this.a=L.heading(this.a);this.p=[p[0],g.y,p[2]];this.collide(this.p);this.p[1]=this.floor(this.p[0],this.p[2],p[1]+.1).y;this.ease=new PET.Ease(c.motion,p,[0,0,0,1],c.scale,.75);this.limp=null;this.mode='ground';this.show=[...this.p];this.q=Q.axis(0,1,0,this.a);this.v=[0,0,0];this.speed=this.acc=this.w=0;this.gn=UP;this.soft=1;for(const l of c.motion.legs){l.lock=l.step=null;l.off.fill(0)}c.motion.force('Rise')}}
 // 上岸甩水
 shakeOff(){this.sound.event('swish',1,0,this.bird);const s=this.show;for(let i=0;i<4;i++)setTimeout(()=>this.cat&&this.fx.burst('water',[s[0],s[1]+.17,s[2]],9,1.7,[0,.7,0],.16),i*170)}
 revive(){const c=this.cat;this.hp=R.hp;this.take(c,this.safe,this.a);this.flash=0}
 get facing(){return[sin(this.a),0,cos(this.a)]}
 // 身體用三顆球代表:中間、頭、屁股。頭或屁股已經伸到牆的另一邊時,要往中間那一側推,不能往另一邊拉
 collide(p,low=.17){let block=null;const f=this.facing;for(const[d,y]of[[0,low],[.15,low+.02],[-.12,low]])for(let i=0;i<2;i++){let q=null;if(d){const e=sign(d),u=[f[0]*e,0,f[2]*e],h=this.cast([p[0],p[1]+y,p[2]],u,abs(d));if(h&&abs(h.n[1])<.8)q=[...h.n,min(this.mode==='air'?.02:1,R.r-(abs(d)-h.t)*dot(u,h.n))]}q=q||this.town.contact(p[0]+f[0]*d,p[1]+y,p[2]+f[2]*d,R.r,false);if(!q)break;if(this.mode==='ground'&&q[1]>.62)break;const flat=this.mode==='ground';p[0]+=q[0]*q[3];if(!flat)p[1]+=q[1]*q[3];p[2]+=q[2]*q[3];if(!block||abs(q[1])<abs(block[1]))block=q}return block}
 // 牆很薄的時候,碰撞可能把身體往另一邊推。一步被推太遠、而且中間隔著牆,就退回去
 guard(s,p){const d=[p[0]-s[0],0,p[2]-s[2]],l=hypot(d[0],d[2]);if(l<.06)return;for(const y of[.1,.25]){const h=this.cast([s[0],s[1]+y,s[2]],[d[0]/l,0,d[2]/l],l+.02);if(h&&!h.who&&abs(h.n[1])<.6){p[0]=s[0];p[2]=s[2];p[1]=min(p[1],s[1]);const k=dot(this.v,h.n);if(k<0)for(let i=0;i<3;i++)this.v[i]-=h.n[i]*k;return}}}
 ground(h){
  const c=this.cat,M=c.motion,I=this.in,p=this.p,jumping=()=>M.state==='Leap'||M.state==='Dive';let want=0;
  if(I.any&&this.sit)this.sit=false;
  if(this.act){const A=this.act;A.t+=h;if(M.state===A.name)A.on=true;if(I.any&&A.t>({PawTap:.75,Catch:1.15}[A.name]||0)||A.on&&(M.state!==A.name||A.once&&M.top.t>M.m.clips[A.name].duration*.94)||A.t>(A.max||6)){this.act=null;this.watch=null;if(I.any&&M.state===A.name)M.force('Move')}} // 一按移動就停下手邊的動作
  if(!this.act&&!jumping()&&!this.prep){const goal=this.sit?'Sit':this.low?'Sneak':'Move',t=M.top.t;
   if(I.any||this.speed>.05){if((goal==='Sneak'&&M.group==='stand'||goal==='Move'&&M.group==='low')&&!M.busy||M.state==='StandUp'&&t>1||M.state==='Rise'&&t>.5||M.state==='Crouch'&&t>.4)M.force(goal)} // 邊走邊蹲低、還沒完全站好就要走:直接接過去
   if(M.goal!==goal)M.want(goal)}
  if(jumping()){if(this.prep)this.clock=mix(this.dive?.465:.45,this.dip,clamp(this.prep/this.prep0));else{this.clock+=h*(this.soft||1);if(this.clock>1.42||I.any&&this.clock>1.24)M.want('Move')}}
  const free=!M.busy&&!this.act&&(M.group==='stand'||M.group==='low'),act=!!this.act;
  /* 第一人稱按 S 是倒退走,身體一直朝著你看的方向;第三人稱才是轉身往回走。先停下來再換方向 */
  const bk=this.fp&&I.iz<0&&free&&!this.prep;if(bk&&!this.rev){if(this.speed<.3)this.rev=true}else if(!bk&&this.rev&&(this.speed<.12||!free||this.prep))this.rev=false;const wait=bk!==!!this.rev;
  if(this.prep)want=this.speed;else if(wait)want=0;else if(this.rev)want=this.low?R.sneak:R.walk*.72;else if(I.any&&free)want=this.low?R.sneak*(I.run?1.6:1):I.run?R.run:R.walk;
  if(jumping()&&!this.prep&&this.soft<1)want*=.3;
  if(this.sw){want=min(want,this.sw.cap(I.run));if(this.sw.swim){this.sit=this.low=false;if(this.act)this.act=null;if(!this.prep&&!M.busy&&M.state!=='Move')M.want('Move')}}
  const turnTo=!I.any&&this.fp&&free&&!act&&!this.sit&&(abs(wrap(-this.bird.aimYaw-this.a))>.7||this.facingView); // 第一人稱時,身體會轉去面對視線
  const goal=I.any&&wait?bk?-this.bird.aimYaw:this.a:I.any?this.rev?atan2(-this.wish[0],-this.wish[2]):atan2(this.wish[0],this.wish[2]):turnTo?-this.bird.aimYaw:this.a,err=wrap(goal-this.a);this.facingView=turnTo&&abs(err)>.08;if((I.any||turnTo)&&free){const top=this.speed>2?clamp(26/this.speed,1.7,4.2):this.speed>.5?6:7;this.w=damp(this.w,clamp(err*10,-top,top),16,h)}else this.w=damp(this.w,0,14,h);
  if(abs(err)>.7)want*=clamp(1.35-abs(err)*.5,this.speed>1?.12:.3,1);
  const was=this.speed,slow=this.speed>R.walk*.95&&this.speed<R.trot,a=clamp((want-this.speed)*14,-(want?(slow?2.4:6):8)-max(0,this.speed-4)*.9,this.speed<R.walk*.95?4:slow?1.7:this.speed<3.5?5:8);this.acc=damp(this.acc,a,24,h);this.speed=max(0,this.speed+this.acc*h);if(!want&&this.speed<.03)this.speed=0;this.a=wrap(this.a+this.w*h);
  const f=this.rev?this.facing.map(v=>-v):this.facing,s=[p[0],p[1],p[2]];p[0]+=f[0]*this.speed*h;p[2]+=f[2]*this.speed*h;
  const b=this.collide(p);this.guard(s,p);let into=false;if(b){const d=-(b[0]*f[0]+b[2]*f[2]);if(d>.25){this.speed*=1-min(1,h*18*d);into=I.any&&d>.45&&dot(this.wish,b)<-.45}}
  // 往牆上推:矮的直接跳上去,高的開始爬
  this.push=into&&free&&!this.prep&&!this.rev?this.push+h:max(0,this.push-h*3);if(this.push>.13&&!this.cool){this.push=0;const wh=unit([-b[0],0,-b[2]]),t=this.wall(p,wh,.42);if(this.step(p,wh))return;if(t){this.grab(t);return}}
  const g=this.floor(p[0],p[2],p[1]+R.step);
  this.sw?.at(g,h);this.sw?.drift(p,h);
  if(g.y<p[1]-.26||g.n[1]<.55){let near=null;for(const[x,z]of[[.05,0],[-.05,0],[0,.05],[0,-.05]]){const q=this.floor(p[0]+x,p[2]+z,p[1]+.05);if(q.y>p[1]-.1&&q.n[1]>.55)near=q}if(!near){this.v=[f[0]*this.speed,g.n[1]<.55?-.5:0,f[2]*this.speed];this.ride=null;this.fall('Leap',.7);return}p[1]=near.y;this.gn=near.n}
  else{p[1]=g.y;this.gn=g.n;if(!g.car)this.ride=null;else if(this.ride?.car!==g.car)this.ride={car:g.car,pose:null}}
  if(g.swim)this.gn=unit([-f[0]*.2,1,-f[2]*.2]); // 游泳時頭抬高
  this.n=unit(this.n.map((v,i)=>damp(v,this.gn[i],10,h)));if(!g.car&&!g.tree&&!g.depth&&c.world.allowed(p[0],p[2])&&p[1]>-.5)this.safe=[...p];
  if(this.prep&&(this.prep-=h)<=0){this.prep=0;const d=this.dive;this.dive=false;const go=d?max(this.speed+.7,2.3):this.speed>.2?min(this.speed*1.08+.15,this.speed+.5):I.any?1.25:0;this.v=[f[0]*go,(d?2.35:R.jump)*(g.swim?.72:1),f[2]*go];if(this.ride){const q=this.ride.car;this.v[0]+=sin(q.a)*q.v;this.v[2]+=cos(q.a)*q.v}this.ride=null;this.rise=d?0:R.holdTime;this.fall(d?'Dive':'Leap',d?.465:.45);this.sound.event('leap',1,0,this.bird)}
 }
 // 前面有可以一腳跨上去的東西(長椅、花台、雕像底座、矮牆)
 step(p,d){for(const r of[.24,.34]){const x=p[0]+d[0]*r,z=p[2]+d[2]*r,g=this.floor(x,z,p[1]+.62);if(g.y>p[1]+.16&&g.n[1]>.9&&!g.water&&!this.town.contact(x,g.y+.2,z,.09,false)){const to=[x,g.y,z];this.script([p,add(p,UP,g.y-p[1]+.16),add(to,UP,.13),to],.36,UP,d,'ground','Leap',[.45,1.12],g);return true}}return false}
 /* 照路徑移動(翻牆頂、繞過凸出物、跳上矮台) */
 script(pts,T,n,f,then,state,clock,g){this.dyno=0;this.path={pts:pts.map(x=>[...x]),t:0,T,q0:this.q,q1:Q.basis(n,f),n,f,then,clock,g};this.mode='move';this.speed=0;if(state)this.cat.motion.force(state)}
 move(h){const m=this.path;m.t+=h/m.T;const u=clamp(m.t),s=smooth(0,1,u)*.55+u*.45,P=m.pts,L=P.length-1,B=L===3?[(1-s)**3,3*s*(1-s)**2,3*s*s*(1-s),s**3]:[(1-s)**2,2*s*(1-s),s*s];const o=[...this.p];this.p=[0,1,2].map(j=>P.reduce((a,x,i)=>a+x[j]*B[i],0));this.v=this.p.map((x,j)=>(x-o[j])/h);this.q=Q.slerp(m.q0,m.q1,smooth(.15,.95,u));if(m.clock)this.clock=mix(m.clock[0],m.clock[1],u);this.speed=m.then==='wall'?1:0;
  if(u>=1){this.path=null;this.v=[0,0,0];if(m.then==='wall'){this.mode='wall';this.n=m.n;this.wv=[0,0];this.cat.motion.force('Climb')}else{this.mode='ground';this.n=m.n;this.gn=m.n;this.a=atan2(m.f[0],m.f[2]);this.w=0;this.speed=this.in.any?.5:0;this.soft=1;if(m.clock)this.clock=1.13;else this.cat.motion.force('Move');this.cool=.12}}}
 /* ---- 空中 ---- */
 fall(state,clock=.62){if(this.mode==='wall'){const n=this.n,e=min(.13,this.room(this.p,n,.3)*.5);this.p=this.duck(add(this.p,n,e),.38)} // 放開牆:先離開牆面一點。腳剛好在牆面上的話,在窄縫裡會被對面的牆推進房子
  this.mode='air';this.clock=clock;this.airT=0;this.top=this.p[1];this.path=null;this.dyno=0;if(this.rise===undefined)this.rise=0;this.cat.motion.force(state)}
 air(h){
  const I=this.in,p=this.p,v=this.v;this.airT+=h;v[1]-=G*h;if(this.rise>0&&I.jump&&v[1]>0){v[1]+=R.hold*h;this.rise-=h}else this.rise=0;v[1]=max(v[1],-24);if(v[1]<-R.slip){const u=this.floor(p[0],p[2],p[1]),y=u.y;if(!(u.depth>.5)&&sqrt(v[1]*v[1]+2*G*max(0,p[1]-y))>R.tip){const f=this.facing,s=Math.random()<.5?-1:1;this.lose([f[2]*3.2+f[0]*s*4.6,(Math.random()-.5)*3,-f[0]*3.2+f[2]*s*4.6]);return}} // 太高了:來不及轉正,開始翻滾
  
  if(I.any){const t=I.run?R.run:1.5,cur=v[0]*this.wish[0]+v[2]*this.wish[2];if(cur<t){v[0]+=this.wish[0]*5*h;v[2]+=this.wish[2]*5*h}}
  const sp=hypot(v[0],v[2]),face=this.fp&&(I.iz<0||v[0]*this.facing[0]+v[2]*this.facing[2]<-.2)?-this.bird.aimYaw:sp>.5?atan2(v[0],v[2]):I.any?atan2(this.wish[0],this.wish[2]):this.a;this.w=damp(this.w,clamp(wrap(face-this.a)*9,-9,9),18,h);this.a=wrap(this.a+this.w*h);this.speed=sp;this.top=max(this.top,p[1]);
  if(!this.cool&&this.people){const g=this.people.touch([p[0],p[1]+.17,p[2]],v,I.any?this.wish:null,this.cat.motion.state==='Dive');if(g){this.cling(g);return}} // 跳到人身上:抓住
  const c=this.cat;this.pounce(false);
  const y0=p[1],s=[...p],f0=v[0],f2=v[2];for(let i=0;i<3;i++)p[i]+=v[i]*h;const b=this.collide(p);this.guard(s,p);
  if(b){const into=dot(v,b);if(!this.cool&&abs(b[1])<.42&&I.any&&dot(this.wish,b)<-.35){const t=this.wall(p,unit([-b[0],0,-b[2]]),.45);if(t){this.grab(t);return}}if(into<0)for(let i=0;i<3;i++)v[i]-=b[i]*into;
   // 只有頭或屁股搭在車子邊緣:往外滑下去,不會卡在半空中
   if(b[1]>.6&&b[4]?.o&&v[1]<.3){const o=b[4].o,l=hypot(p[0]-o.x,p[2]-o.z)||1;v[0]+=(p[0]-o.x)/l*3*h;v[2]+=(p[2]-o.z)/l*3*h}}
  const g=this.floor(p[0],p[2],max(y0,p[1])+.06);if(g.y>=p[1]&&v[1]<=.1){
   if(g.n[1]<.55){const k=dot(v,g.n);for(let i=0;i<3;i++)v[i]-=g.n[i]*min(0,k);p[1]=g.y+.002;return}
   let hit=-v[1];if(g.depth>.04){this.sw?.plunge(hit);hit*=max(0,1-g.depth/.4)}const pain=this.fallHurt(hit);p[1]=g.y;this.mode='ground';this.rev=this.fp&&v[0]*this.facing[0]+v[2]*this.facing[2]<-.2;this.gn=g.n;this.ride=g.car?{car:g.car,pose:null}:null;this.speed=min(sp*(hit>9?.25:hit>6?.6:.92),R.run);if(this.cat.motion.state==='Dive'&&!I.any)this.speed=min(this.speed,R.walk); // 飛撲落地:播完原本的緩衝
   this.soft=hit>11?.45:hit>6.5?.7:1;this.clock=1.13;this.K.kick=max(this.K.kick,clamp(hit/22));this.acc=0;this.rise=0;this.cool=0;
   if(this.speed>R.walk&&hit<6)this.cat.motion.force('Move');if(hit>2){this.fx.burst('dust',[p[0],p[1]+.02,p[2]],Math.round(3+hit),.4+hit*.05);this.sound.event('land',clamp(hit/10,.2,1),0,this.bird)}if(pain>=1){this.sound.event('crash',clamp(hit/20),0,this.bird);this.v=[f0*.4,0,f2*.4];this.hurt(pain,'從太高的地方摔下來')}if(!this.limp&&(this.pounce(true)||c.fresh)){c.fresh=false;this.bite()}return}
  const t=v[1]>0?mix(.75,.47,clamp(v[1]/3.4)):mix(.75,1.07,clamp(-v[1]/4));this.clock=damp(this.clock,t,14,h);this.n=unit(this.n.map((x,i)=>damp(x,UP[i],9,h)))}
 /* ---- 抓在人身上 ---- 人怎麼甩、爪子還撐不撐得住由 town/people.js 算,這裡只管貓自己要往哪裡爬 */
 letGo(){if(this.held){this.people.release(this.held);this.held=null}}
 cling(g){this.mode='hold';this.held=g;this.holdT=0;this.n=g.n;this.p=g.p;this.wv=[0,0];this.v=[0,0,0];this.speed=0;this.push=this.dyno=this.tilt=this.prep=0;this.ride=this.path=this.act=null;this.cat.motion.phase=.3;this.cat.motion.force('Climb');this.fx.burst('dust',g.p,4,.5)}
 // 離開:p 從「貼著衣服的點」換成「腳底」,身體中心不動
 leave_(v,w){const n=this.n;this.held=null;this.p=[this.p[0]+n[0]*.16,this.p[1]+n[1]*.16-.17,this.p[2]+n[2]*.16];this.v=v;this.cool=.7;this.rise=0;this.about=w||[0,0,0];this.a=atan2(-n[0],-n[2]);this.fall('Leap',.6)}
 offBody(v){const g=this.held,w=g.vel;v=[v[0]+w[0]*.5,v[1]+clamp(w[1]*.5,-1,1),v[2]+w[2]*.5];this.people.release(g,v);this.leave_(v);if(v[1]>2)this.rise=R.holdTime;this.sound.event('leap',1,0,this.bird)}
 hold(h){
  const g=this.held,I=this.in,k=g.ped.kid?.92:1.1;this.holdT+=h;
  if(g.lost){const o=g.lost;const up=()=>{this.p[1]=max(this.p[1],this.floor(this.p[0],this.p[2],o.p[1]+.12).y+.02)};if(o.gentle){this.leave_(o.v);this.p=[o.p[0],o.p[1]-.17,o.p[2]];up();this.note('他把你放回地上了');return}this.leave_(o.v,g.fv.map(x=>clamp(x,-9,9)));this.p=[o.p[0],o.p[1]-.17,o.p[2]];up();this.note('被甩掉了');this.sound.event('whoosh',.6,0,this.bird);this.fx.burst('dust',o.p,5,.8);return}
  const low=g.y<.1&&I.iz>=0&&g.mood!=='calm'&&!(this.clawAt>this.t-4);if(!I.ix)this.hand=0;else if(!this.hand)this.hand=dot(cross(g.n,g.t),I.L)>=0?1:-1; // 抓得太低會自己往上爬到腰
  this.wv[0]=damp(this.wv[0],low?.95:I.iz>0?(I.run?R.upRun:R.up):I.iz<0?-R.down*(I.run?1.5:1):0,12,h);this.wv[1]=damp(this.wv[1],I.ix*this.hand*R.side*(I.run?1.5:1),10,h);
  if(g.y>=.46&&this.wv[0]>0)this.wv[0]=0;g.y=min(.46,g.y+this.wv[0]*h/k);g.th=wrap(g.th-this.wv[1]*h/(.2*k));if(!I.ix){const d=wrap((cos(g.th)<0?PI:0)-g.th);if(abs(d)>.4)g.th+=sign(d)*.6*h} // 手臂會動來動去,掛在側面時會慢慢挪到前面或背後
  this.tilt=damp(this.tilt,hypot(...this.wv)>.05?clamp(atan2(this.wv[1],max(.15,this.wv[0])),-.75,.75):0,8,h);
  if(g.y<g.low){g.y=g.low;if((this.lowT=(this.lowT||0)+h)>.55){this.lowT=0;this.offBody(this.n.map(v=>v*.6));return}}else this.lowT=0; // 滑到腿上可以停一下,繼續往下才會跳下來
  this.people.place(g);this.p=g.p;this.n=g.n;this.a=atan2(-g.n[0],-g.n[2])}
 /* ---- 牆上 ---- */
 grab(h){const n=unit(h.n),air=this.mode==='air';this.mode='wall';this.n=n;this.p=[h.p[0],this.p[1]+(air?.14:.32),h.p[2]];this.wv=[clamp(this.v[1]*.5,-1.5,2),0];this.v=[0,0,0];this.speed=0;this.push=0;this.ride=null;this.dyno=0;this.tilt=0;this.stuck=0;this.act=null;this.cat.motion.phase=.3;this.cat.motion.force('Climb');this.sound.event('step',1,0,this.bird);const e=this.room(this.p,n,.22),q=this.cast(add(this.p,n,e),n.map(x=>-x),e+.23);if(q&&this.climbable(q)){this.p=q.p;this.n=unit(q.n)}this.p[1]=this.duck(add(this.p,this.n,.09),.3)[1]}
 offWall(){const n=this.n,I=this.in,t=this.tangent();if(I.iz>0){if(this.dyno)return;this.dyno=1;this.clock=.45;this.cat.motion.force('Leap');this.sound.event('leap',1,0,this.bird);return}
  const s=dot(cross(n,t),I.L)>=0?1:-1,side=cross(n,t),o=I.ix*s;this.v=[n[0]*2.5+side[0]*o*1.6,3.1,n[2]*2.5+side[2]*o*1.6];this.cool=.35;this.rise=R.holdTime;this.fall('Leap',.45);this.sound.event('leap',1,0,this.bird)}
 tangent(){if(this.mode==='hold')return this.held.t;const n=this.n;return unit([-n[0]*n[1],1-n[1]*n[1],-n[2]*n[1]])}
}
// 牆上的每一小步
Player.prototype.climb=function(h){
 const I=this.in,n=this.n,t=this.tangent(),S=cross(n,t),run=I.run;if(!I.ix)this.hand=0;else if(!this.hand)this.hand=dot(S,I.L)>=0?1:-1;const dir=this.hand||1; // 一直按著左,繞過轉角後還是往左
 if(this.dyno){this.dyno=max(0,this.dyno-h*2.6);this.clock=mix(.95,.45,this.dyno);if(!this.dyno){const M=this.cat.motion;M.phase=.3;M.force('Climb')}} // 往上竄:四腳離牆跳一段,再抓住
 const wy=I.iz>0?(run?R.upRun:R.up):I.iz<0?-R.down*(run?1.5:1):0,wx=I.ix*dir*R.side*(run?1.5:1);this.wv[0]=damp(this.wv[0],(I.iz&&I.ix?wy*.8:wy),10,h);this.wv[1]=damp(this.wv[1],wx,10,h);const vy=this.wv[0]+this.dyno*2.6,vx=this.wv[1],sp=hypot(vy,vx);
 this.tilt=damp(this.tilt||0,vy>=-.1?clamp(atan2(vx,max(.15,vy)),-.75,.75)*smooth(.05,.3,sp):clamp(-vx*1.1,-.5,.5),8,h);
 const V=[0,1,2].map(i=>t[i]*vy+S[i]*vx),d=sp>.02?unit(V):t,P=add(this.p,V,h),neg=n.map(x=>-x);let free=true;
 // 前方被擋住
 if(sp>.03){const reach=d[1]>.3?.27:d[1]<-.3?.3:.2,q=this.cast(add(this.p,n,.1),d,reach);
  if(q&&dot(q.n,d)<-.3&&!(q.who&&q.who.ped)){
   if(q.n[1]<-.3&&d[1]>.2){if(this.around(q))return;free=false;this.stuck+=h}
   else if(q.n[1]>.6&&d[1]<-.2){this.toGround(q);return}
   else if(this.climbable(q)&&abs(d[1])<.8){this.script([this.p,add(add(this.p,n,.12),d,.04),q.p],.26,unit(q.n),t,'wall');return}
   else free=false}}
 if(vy<-.05){const g=this.floor(P[0]+n[0]*.17,P[2]+n[2]*.17,P[1]+.05);if(P[1]-g.y<.3){this.toGround({p:[P[0],g.y,P[2]],g});return}}
 if(!free){this.wv[0]*=1-min(1,h*20);if(this.stuck>.5){this.stuck=-2;this.note('上面被擋住了，往旁邊繞')}return}this.stuck=min(0,this.stuck)+(this.stuck<0?h:0);
 const e=this.room(P,n,.2),q=this.cast(add(P,n,e),neg,e+.22);
 if(q&&this.climbable(q)){const c=dot(n,q.n);if(c<-.2)return;this.p=q.p;this.n=unit(this.n.map((v,i)=>damp(v,q.n[i],c<.93?70:24,h)));if(c<.93)this.wv[1]*=1-min(1,h*14);return} // 轉過稜角時放慢,讓身體跟上
 if(q&&q.n[1]>=.42){this.top_(P,neg);return}
 if(vy>.02&&this.top_(P,neg))return;
 // 側面沒牆了:繞過外角
 if(abs(vx)>.02){const e=S.map(x=>x*sign(vx)),o=add(add(P,neg,.12),e,.3),r=this.cast(o,e.map(x=>-x),.42);if(r&&this.climbable(r)&&dot(r.n,e)>.3){this.script([this.p,add(add(this.p,e,.14),n,.1),add(r.p,neg,.04)],.24,unit(r.n),t,'wall');return}}
 this.wv[0]=min(0,this.wv[0]);this.wv[1]=0};
// 翻上牆頂。上面要站得下一隻貓
Player.prototype.top_=function(P,neg){const d=unit([neg[0],0,neg[2]]);for(const r of[.12,.2,.3,.07]){const x=P[0]+d[0]*r,z=P[2]+d[2]*r,g=this.floor(x,z,P[1]+.42);if(g.water||g.y<P[1]-.35||g.n[1]<.55)continue;if(this.town.contact(x,g.y+.21,z,.09,false))continue;if(this.town.buried(x,g.y+.21,z))continue; // 房子裡的樓板不是屋頂
 const to=[x,g.y,z],edge=[P[0]+this.n[0]*.1,g.y+.1,P[2]+this.n[2]*.1];this.script([this.p,edge,to],.4,g.n[1]>.8?g.n:UP,d,'ground',null,null,g);this.cat.motion.force('Climb');return true}return false};
// 凸出來的招牌、窗台、雨遮:凸得不多就翻過去
Player.prototype.around=function(q){const n=unit([this.n[0],0,this.n[2]]),y=q.p[1];for(let d=.1;d<=1.06;d+=.06){const o=[this.p[0]+n[0]*d,y-.42,this.p[2]+n[2]*d];if(this.cast(o,UP,.85))continue;const e=d+.22,r=this.cast([this.p[0]+n[0]*e,y+.2,this.p[2]+n[2]*e],n.map(x=>-x),e+.1);if(r&&this.climbable(r)){this.script([this.p,[this.p[0]+n[0]*(d+.16),y-.02,this.p[2]+n[2]*(d+.16)],r.p],.34,unit(r.n),UP,'wall');return true}
  const g=this.floor(this.p[0]+n[0]*(d-.1),this.p[2]+n[2]*(d-.1),y+.6);if(g.y>y-.35&&g.n[1]>.6&&!this.town.contact(this.p[0]+n[0]*(d-.1),g.y+.21,this.p[2]+n[2]*(d-.1),.09,false)&&!this.town.buried(this.p[0]+n[0]*(d-.1),g.y+.21,this.p[2]+n[2]*(d-.1))){const to=[this.p[0]+n[0]*(d-.1),g.y,this.p[2]+n[2]*(d-.1)];this.script([this.p,[this.p[0]+n[0]*(d+.2),g.y+.14,this.p[2]+n[2]*(d+.2)],to],.44,UP,n.map(x=>-x),'ground');this.cat.motion.force('Climb');return true}return false}return false};
Player.prototype.toGround=function(q){const n=unit([this.n[0],0,this.n[2]]),x=this.p[0]+n[0]*.27,z=this.p[2]+n[2]*.27,g=this.floor(x,z,this.p[1]+.12);this.script([this.p,[x,mix(this.p[1],g.y,.35),z],[x,g.y,z]],.34,UP,n.map(v=>-v),'ground');this.cool=.4};
/* ---- 把物理結果交給動作系統 ---- */
Player.prototype.pose=function(dt){
 const c=this.cat,M=c.motion,k=c.scale,held=this.mode==='hold'?this.held:null,wall=this.mode==='wall'||!!held,L=this.limp;let q;if(this.mode!=='air')this.about=null;
 if(L){const p=L.c,e=this.bird;L.show(this.dead);this.show=[...this.p];this.q=[0,0,0,1];this.a=L.heading(this.a);c.x=p[0];c.y=this.p[1];c.z=p[2];c.a=this.a;c.speed=c.v=c.w=0;PET.frame(c.group,p,this.q,k);e.x=p[0];e.y=this.p[1];e.z=p[2];e.v=[...L.vel];e.speed=L.speed;return}
 if(held){ // 用這一格人的姿勢擺,再加上被甩歪的角度(以前腳為支點)
  const g=this.people.place(held),C=this.people,f=add(g.t.map(x=>x*cos(this.tilt)),cross(g.n,g.t),sin(this.tilt)),J=this.lunge?.(),r=C.spin(J?add(g.f,cross(g.t,g.n),J.lean):g.f),v=add(g.p,g.t,.1),o0=add(v,C.rot(r,add(g.p,v,-1))),o=J?add(add(o0,g.n,-J.in),g.t,J.up):o0,u=1-exp(-mix(14,500,smooth(0,.3,this.holdT))*dt);this.p=g.p;this.n=g.n;q=this.q=Q.slerp(this.q,Q.mul(r,Q.basis(g.n,f)),u);this.show=this.show.map((x,i)=>mix(x,o[i],u))}
 else if(this.about){const w=this.about,l=smooth(.06,.42,this.airT);for(let i=0;i<3;i++)w[i]*=exp(-4*dt);q=Q.slerp(Q.mul(this.people.spin(w.map(x=>x*dt)),this.q),Q.axis(0,1,0,this.a),1-exp(-mix(1.5,14,l)*dt))} // 被甩出去:先翻轉,再像真的貓一樣在空中轉正
 else if(this.mode==='move')q=this.q;else if(wall){const t=this.tangent(),S=cross(this.n,t),f=add(t.map(x=>x*cos(this.tilt||0)),S,sin(this.tilt||0));q=Q.slerp(this.q,Q.basis(this.n,f),1-exp(-15*dt))}else{const up=this.mode==='ground'?this.n:UP,f=this.facing;let Z=f;if(this.mode==='air')Z=unit([f[0],clamp(this.v[1]*.09,-.38,.38),f[2]]);q=Q.slerp(this.q,Q.basis(this.mode==='air'?cross(Z,cross(UP,Z)):up,Z),1-exp(-(this.mode==='air'?9:16)*dt))}
 if(this.sw?.roll&&this.mode==='ground')q=Q.mul(q,Q.axis(0,0,1,this.sw.roll));if(this.me)this.me.uni.uSoak.value=this.sw?.wet||0;
 this.q=q;if(this.about){const c=[this.p[0],this.p[1]+.17,this.p[2]],b=add(c,Q.rot(q,UP),-.17);this.show=this.show.map((v,i)=>damp(v,b[i],40,dt))}else if(!held)this.show=this.show.map((v,i)=>damp(v,this.p[i],wall?20:i===1&&this.mode==='ground'?22:60,dt));if(hypot(this.show[0]-this.p[0],this.show[1]-this.p[1],this.show[2]-this.p[2])>.8)this.show=[...this.p];const s=this.show;
 let sp,turn=this.w,side=0,back=false;if(wall||this.mode==='move'&&M.state==='Climb'){turn=0;if(wall){const T=this.tilt||0,a=this.wv[0]*cos(T)+this.wv[1]*sin(T),b=this.wv[1]*cos(T)-this.wv[0]*sin(T);sp=hypot(a,b);back=a<-.01;side=sp>.02?b/k:0}else sp=.55}else sp=this.speed; // 身體斜著時,把速度換成「往前」和「往旁邊」
 const flying=this.mode==='air'||wall&&this.dyno>0||this.mode==='move'&&M.state!=='Climb',P=[s[0],s[1],s[2]],up=Q.rot(q,UP),neg=up.map(x=>-x),mid=Q.rot(q,[1,0,0]);
 // 腳掌往身體下方找真正的表面;細的東西(電線桿、樹幹)找不到就往中間靠
 const foot=(w)=>{if(held)return this.people.foot(held,w);if(this.mode==='ground')return this.floor(w[0],w[2],s[1]+.2).y-s[1];const d=[w[0]-s[0],w[1]-s[1],w[2]-s[2]],off=dot(d,mid),to=h=>[h.p[0]-w[0],h.p[1]-w[1],h.p[2]-w[2]];let h=this.cast(add(w,up,.14),neg,.24);if(h)return to(h);
  if(M.state==='Climb'){h=this.cast(add(w,neg,.07),mid.map(x=>-x*sign(off||1)),abs(off));if(h&&h.t>.004)return to(h); // 柱子、樹幹、牆角:從側面抱住
   const f=Q.rot(q,[0,0,1]);if(dot(d,f)>0){h=this.cast(add(w,neg,.08),f.map(x=>-x),.34);if(h&&h.t>.004)return to(h)}} // 前腳已經超過牆頂:搭在上面
  for(const u of[.55,.2]){h=this.cast(add(add(w,mid,off*(u-1)),up,.14),neg,.36);if(h)return to(h)}return null};
 const e=this.bird,look=[cos(e.aimPitch)*-sin(e.aimYaw),sin(e.aimPitch),cos(e.aimPitch)*cos(e.aimYaw)];
 M.update(dt,{wide:true,carry:!!c.prey,speed:(this.sw?.swim&&this.mode==='ground'?max(sp,.42):sp)/k,turn:this.mode==='ground'?turn:0,accel:this.mode==='ground'?clamp(this.acc/k*.5,-4,4)*(this.rev?-1:1):0,side,back:back||this.mode==='ground'&&!!this.rev,clock:this.clock,flying,place:{x:P[0],y:P[1],z:P[2],yaw:this.a,scale:k,q},look:M.busy?null:this.watch?[this.watch.x,this.watch.y+.1,this.watch.z]:wall?(()=>{const t=this.tangent();return add(add(P,add(t.map(x=>x*cos(this.tilt||0)),cross(this.n,t),sin(this.tilt||0)),3),this.n,1.1)})():add(add(P,UP,.25),look,7),mood:{rate:1,flick:sp>1?0:.16,tension:1},ground:foot},2);
 if(this.ease&&this.ease.step(dt,P,q,k))this.ease=null;if(this.fp&&!this.limp&&this.me)this.paws(dt,P,q,k);
 // 給其他程式用的位置
 c.air=this.mode==='air';c.held=this.mode==='hold';if(c.petted&&!this.dead)this.hp=min(R.hp,this.hp+(this.people?.now-c.petted<.2?5*dt:0));c.x=s[0];c.y=s[1];c.z=s[2];c.a=this.a;c.speed=sp/k;c.v=sp;c.w=this.w;c.q=q;PET.frame(c.group,P,q,k);const b=M.body.gp,B=M.b;c.box[3]=((b[B.pelvis*3+1]+b[B.spine[1]*3+1])/2+c.p.hump)*k;
 e.x=s[0];e.y=s[1];e.z=s[2];e.v=this.mode==='ground'?this.facing.map(x=>x*this.speed*(this.rev?-1:1)):this.mode==='wall'?[0,this.wv[0],0]:[...this.v];e.speed=hypot(...e.v)};
/* 第一人稱出手:貓的前腳平常在眼睛正下方,看不到。伸爪、飛撲、在人身上抓的時候,把真正的前腳伸到視線前面(只改自己看到的,判定和朋友看到的都不變) */
Player.prototype.paws=function(dt,P,q,k){
 const M=this.cat.motion,t=M.top?.t||0,e=this.bird,cp=cos(e.aimPitch*.8-.06),d=[-sin(e.aimYaw)*cp,sin(e.aimPitch*.8-.06),cos(e.aimYaw)*cp],r=[-cos(e.aimYaw),0,-sin(e.aimYaw)],eye=this.me.eye(P,q,k),L=M.legs.filter(l=>l.front),W=this.reach_=this.reach_||[0,0],go=[null,null],at=(f,s,u)=>add(add(add(eye,d,f),r,s),UP,u); // L[0] 左、L[1] 右
 const s=this.slash;if(M.state==='PawTap'&&t>.1&&t<.78){const u=smooth(.2,.6,t);go[1]=at(.17+.05*sin(PI*u),mix(.13,-.08,u),mix(.02,-.07,u))}
 else if(M.state==='Dive'&&this.mode==='air'){const w=smooth(.35,-.5,this.v[1]/3);for(const i of[0,1])go[i]=at(.19,(i?1:-1)*.06,mix(-.1,-.05,w))}
 else if(s&&!s.bite&&this.held){const u=clamp(s.t/s.T);go[1]=at(.13,mix(.12,-.08,u),mix(.07,-.08,u))}
 let any=false;for(const i of[0,1]){W[i]=damp(W[i],go[i]?1:0,go[i]?26:12,dt);if(go[i])(this.pawAt=this.pawAt||[])[i]=add(go[i],P,-1);if(W[i]>.02&&this.pawAt?.[i]){this.me.paw(L[i],add(P,this.pawAt[i]),P,q,k,W[i],.85);any=true}}if(any)M.body.commit()};
/* ---- 鏡頭 ---- */
Player.prototype.camera=function(dt,cam,zoom,view){
 const K=this.K,e=this.bird,s=this.show,c=this.cat,held=this.mode==='hold'?this.held:null,wall=this.mode==='wall';
 // 剛抓上牆時,視線慢慢轉向牆面,W 才會一直是往上
 if(wall&&this.in&&(this.in.iz>0||this.in.ix)){const y=atan2(this.n[0],-this.n[2]),d=wrap(y-e.aimYaw);if(abs(d)>.75)e.aimYaw+=d*(1-exp(-2.4*dt))}
 const FP=window.FirstPerson,fp=this.fp&&!this.limp,quick=this.fp?60:22;K.yaw+=wrap(e.aimYaw-K.yaw)*(1-exp(-quick*dt));K.pit=damp(K.pit,e.aimPitch,quick,dt);const d=[-sin(K.yaw)*cos(K.pit),sin(K.pit),cos(K.yaw)*cos(K.pit)],T=this.town;K.kick=damp(K.kick,0,6,dt);
 const at=this.limp?[s[0],s[1]+.1,s[2]]:s;let F,fov,nr=.05;
 if(fp){ // 眼睛放在真正的兩眼中間,自己的頭不畫。只平滑「眼睛相對於身體」的位置,跑快時才不會落後
  const own=add(s,Q.rot(this.q,[0,.3*c.scale,0])),eye=this.me.eye(s,this.q,c.scale),rel=add(eye,s,-1),run=smooth(2,7,this.speed);K.eye=K.eye&&hypot(...add(rel,K.eye,-1))<.5?rel.map((v,i)=>damp(K.eye[i],v,held?16:i===1?mix(38,15,run):38,dt)):rel;
  F=held?add(add(add(s,K.eye),this.n,.1),held.t,.05):wall?FP.clear(T,add(s,this.n,.12),add(add(add(s,K.eye),this.n,.07),this.tangent(),.05),.034):FP.clear(T,own,add(s,K.eye),.034);fov=[74+8*smooth(1.5,3.4,this.speed)+6*smooth(5,R.run,this.speed),5]}
 else{K.eye=null;const f=held?[held.ped.x+this.n[0]*.12,s[1]+.12,held.ped.z+this.n[2]*.12]:wall?add(add(s,this.n,.2),UP,.08):add(s,UP,.25);K.f=K.f&&hypot(f[0]-K.f[0],f[1]-K.f[1],f[2]-K.f[2])<3?f.map((v,i)=>damp(K.f[i],v,held?6:i===1?9+max(0,abs(this.v[1])-3)*3:17,dt)):f;
  K.dist=damp(K.dist,(held?2.7:this.mode==='air'?2.2:wall?2.05:1.75+.17*min(this.speed,3.9)+.075*max(0,this.speed-3.9))*1,3,dt);const rt=[-cos(K.yaw),0,-sin(K.yaw)],up=cross(rt,d),D=K.dist*zoom,off=add(d.map(x=>-x*D),up,D*.13),L=hypot(...off),u=off.map(x=>x/L),h=T.ray(K.f,u,L+.14,false),seen=h?max(.22,h.t-.12):L;K.open=seen<K.open?damp(K.open,seen,26,dt):damp(K.open,seen,3.5,dt);if(!h&&K.open>L*.97)K.open=L;
  const eye=add(K.f,u,min(L,K.open));eye[1]-=K.kick*.09;for(let i=0;i<3;i++){const q=T.contact(...eye,.1,false);if(!q)break;for(let j=0;j<3;j++)eye[j]+=q[j]*q[3]}const g=T.floor(eye[0],eye[2],eye[1]+.05);eye[1]=max(eye[1],g.y+.09);
  F=eye;fov=[60+9*smooth(1.6,R.run,this.speed)+(this.mode==='air'?4:0),4.5]}
 F=FP.glide(K,fp?'eye'+(held?'h':wall?'w':this.mode==='move'?'m':''):'back',F,at,dt,this.limp?.5:fp&&K.key?.startsWith('eye')?.2:.3,fp||!!this.limp);const inside=FP.inside(K,fp,this.fp);if(K.slide)F=FP.clear(T,add(s,UP,.2),F,.04);
 c.group.visible=true;{const w=max(FP.veil(K,fp),fp?this.me.fade(this.q,d):0);this.me.set(inside||w>0?1:0,w)}if(fp)nr=min(FP.near(T,F,held?null:this.people,.05),.02+.03*smooth(3,8,this.height()));
 cam.position.set(...F);cam.up.set(0,1,0);cam.lookAt(F[0]+d[0],F[1]+d[1],F[2]+d[2]);K.fov=damp(K.fov,fov[0],fov[1],dt);this.lens(cam,K.fov,nr);
 cam.updateMatrixWorld();view.x=s[0]+d[0]*22;view.z=s[2]+d[2]*22;view.dist=34;return 60};
Player.prototype.lens=function(cam,fov,near){if(abs(cam.fov-fov)>.02||abs(cam.near-near)>.002){cam.fov=fov;cam.near=near;cam.updateProjectionMatrix()}};
Player.prototype.tip=function(){
 const m=this.mode,I=this.in||{};if(m==='limp')return'';if(m==='hold')return this.clawTip?.()||'W 上　S 下　A D 繞到旁邊　Space 跳開　C 放手';if(m==='wall')return'W 上　S 下　A D 橫移　Shift 爬快　Space 蹬開（按著 W 是往上竄）　C 放手';if(m==='air')return this.v[1]<-3?'靠牆時按住往牆的方向可以抓住':'';if(m!=='ground')return'';
 if(c_(this).prey)return this.act?.name==='Feast'?'':'E 吃掉　（叼著也可以跑和跳）';if(this.t%.5<.02||this.near===undefined){const w=c_(this).world.prey;this.birds=!!w&&!!w.near(this.p[0],this.p[2],6).length;const f=this.facing;this.near=!!this.wall(this.p,f,.7);this.body=!!this.people?.near(this.p[0]+f[0]*.8,this.p[2]+f[2]*.8,.8)}if(this.birds&&!this.sit)return this.low?'慢慢靠近，右鍵飛撲':'有小鳥！按 C 伏低慢慢靠近，右鍵飛撲';if(this.body&&!this.sit)return'往人身上跳（W＋Space）可以抓住他';if(this.near&&this.speed<.4)return'往牆上走就會爬上去';if(this.sit)return'X 站起來';return this.t<14?'WASD 移動　Shift 跑　Space 跳　C 潛行　X 坐下　E 伸爪　右鍵 飛撲':''};
Player.prototype.height=function(){const g=this.town.floor(this.p[0]+this.n[0]*.25,this.p[2]+this.n[2]*.25,this.p[1]+.1);return max(0,this.p[1]-g.y)};
/* 連線:把貓的狀態壓成一小包;朋友那邊用同一套 Motion 重新播出來 */
const NAMES=()=>Object.keys(PET.breeds.tabby.states),N=31,LONG=N+PET.LIMP*3,HOLD=26,NONE=[0,0,0,0];
// 站在車上、抓著機車騎士時:附上那台車在我這邊的位置。朋友那邊的車差一點點,就用相對位置擺,才不會浮在車後面
PET.anchor=c=>c?.seg?[c.id+1,c.x,c.z,c.a]:NONE;
PET.onto=(a,b,u,i,cars)=>{const k=a[i],car=k&&k===b[i]?cars?.[k-1]:null;if(!car)return null;const x=mix(a[i+1],b[i+1],u),z=mix(a[i+2],b[i+2],u),d=wrap(car.a-a[i+3]-wrap(b[i+3]-a[i+3])*u),c=cos(d),s=sin(d);return{d,p:(X,Z)=>[car.x+c*(X-x)+s*(Z-z),car.z-s*(X-x)+c*(Z-z)]}};
// 朋友的貓抓著誰、那個人現在的姿勢
PET.holding=(a,b,u)=>{const has=f=>f.length===N+HOLD,c=has(b)&&(u>=.5||!has(a))?b:has(a)?a:null;if(!c||u<1&&!has(a))return null;const L=c.slice(N);if(has(a)&&has(b)&&a[N]===b[N])for(let i=2;i<HOLD-1;i++)L[i]=i===4?a[N+4]+wrap(b[N+4]-a[N+4])*u:mix(a[N+i],b[N+i],u);return[...L]};
Player.prototype.pack=function(time,idle){const c=this.cat,M=c.motion,d=M.last||{},s=this.show;return[time,100+NAMES().indexOf(M.state),this.clock,...s,...this.bird.v,this.a,d.speed||0,d.turn||0,d.side||0,(d.back?1:0)|(d.flying?2:0)|(this.mode==='wall'||this.mode==='hold'?4:0),M.phase,...this.q,c.scale,(this.dead?1:0)|(idle?2:0)|(c.prey?4:0)|c.id+1<<3,...(d.look?add(d.look,s,-1):[0,0,0]),d.accel||0,this.mode==='ground'?1:0,this.hp/R.hp,...PET.anchor(this.held?this.held.ped.rider:this.ride?.car),...(this.limp?this.limp.pack():this.held&&this.people.wearing(this.held)||[])]};
PET.isCat=f=>(f.length===N||f.length===LONG||f.length===N+HOLD)&&Number.isInteger(f[20])&&f[1]>=100&&f[1]<100+NAMES().length&&Number.isInteger(f[1])&&f[19]>.2&&f[19]<1.5&&abs(hypot(f[15],f[16],f[17],f[18])-1)<.05;
// 朋友的貓
PET.Puppet=class{
 constructor(kit){this.motion=new PET.Motion(kit.model,kit.profile);this.group=this.motion.body.group;this.group.matrixAutoUpdate=false;this.body={t:'cat',cat:true,x:0,y:-50,z:0,a:0,v:0,box:[.15,.31,.02,.28,-.02]}}
 show(a,b,u,late,dt,floor,cars){const n=i=>mix(a[i],b[i],u),c=u>=.5?b:a,M=this.motion,name=NAMES()[c[1]-100];let q=Q.slerp(a.slice(15,19),b.slice(15,19),u),k=c[19],go=c[20]&2?0:late,p=[n(3)+n(6)*go,n(4)+n(7)*go,n(5)+n(8)*go],f=c[13],on=PET.onto(a,b,u,27,cars);let yaw=a[9]+wrap(b[9]-a[9])*u;if(on){[p[0],p[2]]=on.p(p[0],p[2]);yaw+=on.d;q=Q.mul(Q.axis(0,1,0,on.d),q)}
  // 朋友的貓摔倒了:直接照送來的質點擺;站起來時慢慢接回動作
  if(c.length===LONG){if(!this.skin){this.skin=new PET.Skin(M,this.at||p,this.aq||q,k);this.ease=null}const e=a.length===b.length?u:0,o=[p[0],p[1]+.12,p[2]],x=[];for(let i=0;i<PET.LIMP;i++)x.push([0,1,2].map(j=>o[j]+(e?mix(a[N+i*3+j],b[N+i*3+j],u):c[N+i*3+j])));this.skin.apply(x,o,!!(c[20]&1));PET.frame(this.group,o,[0,0,0,1],k);this.at=o;this.aq=[0,0,0,1];const B=this.body;B.x=p[0];B.y=p[1];B.z=p[2];B.a=yaw;B.v=0;B.up=false;return p}
  if(this.skin){this.skin=null;this.ease=new PET.Ease(M,this.at,this.aq,k,.75);for(const l of M.legs){l.lock=l.step=null;l.off.fill(0)}}
  if(M.state!==name)M.force(name);let ph=a[14]+wrap((b[14]-a[14])*2*PI)/(2*PI)*u;const slip=wrap((ph-M.phase)*2*PI)/(2*PI);M.stride(abs(slip)>.08?slip:slip*min(1,dt*8));
  const l=[n(21),n(22),n(23)];this.prey=c[20]&4?(this.prey||{left:1}):null;M.update(dt,{wide:true,carry:!!this.prey,speed:n(10),turn:n(11),side:n(12),back:!!(f&1),flying:!!(f&2),accel:n(24),clock:a[1]===b[1]&&b[2]>=a[2]?n(2):c[2],place:{x:p[0],y:p[1],z:p[2],yaw,scale:k,q},look:hypot(...l)>.1?add(p,l):null,ground:c[25]?w=>floor(w[0],w[2],p[1]+.2).y-p[1]:null},2);
  if(this.ease&&this.ease.step(dt,p,q,k))this.ease=null;this.at=p;this.aq=q;
  PET.frame(this.group,p,q,k);const B=this.body,g=M.body.gp,m=M.b;B.x=p[0];B.y=p[1];B.z=p[2];B.a=yaw;B.v=c[25]?n(10)*k:0;B.box[3]=((g[m.pelvis*3+1]+g[m.spine[1]*3+1])/2+M.p.hump)*k;B.up=!(f&6);return p}};
PET.frame=(group,p,q,k)=>{const[x,y,z,w]=q,e=group.matrix.elements;e[0]=k*(1-2*(y*y+z*z));e[1]=k*2*(x*y+z*w);e[2]=k*2*(x*z-y*w);e[4]=k*2*(x*y-z*w);e[5]=k*(1-2*(x*x+z*z));e[6]=k*2*(y*z+x*w);e[8]=k*2*(x*z+y*w);e[9]=k*2*(y*z-x*w);e[10]=k*(1-2*(x*x+y*y));e[12]=p[0];e[13]=p[1];e[14]=p[2];group.matrixWorldNeedsUpdate=true};
PET.Player=Player;
})();
