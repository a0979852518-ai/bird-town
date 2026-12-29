/* 四足動物 4/4:身體移動(Pet)和自然行為(Brain)。
   Brain 用 generator 寫成一段一段的「正在做的事」,每次的長度、順序、對象都不同;看到有興趣的東西會停下來看。
   抓小鳥寫在 cat/hunt.js。貓和貓之間沒有戰鬥。 */
(function(){'use strict';
const PET=window.PET,{Motion,math:{clamp,mix,smooth,wrap,damp}}=PET,{sin,cos,hypot,max,min,abs,atan2,exp,PI,sqrt}=Math;
const R=(a=1,b=0)=>b+(a-b)*Math.random(),chance=p=>Math.random()<p,span=m=>m*(.45+.55*(Math.random()+Math.random())); // span:平均 m,每次都不同

// 跳躍往前的距離:起跳時漸漸加速、落地後漸漸停住
const glide=(t,a,b,r=.2)=>{const x=clamp((t-a)/(b-a)),k=1/(1-r);return x<r?k*x*x/(2*r):x>1-r?1-k*(1-x)*(1-x)/(2*r):k*(x-r/2)};

class Pet{
 /* world:{floor(x,z,limit)→{y,water}, free(x,z,y,r)→可不可以站, allowed(x,z)→能不能去, movers(x,z,R)→[{id,kind,x,y,z,speed,size}], ledges?(x,z,R), leaf?(x,y,z)} */
 constructor(model,profile,world,o={}){
  this.t='cat';this.cat=true;this.world=world;this.p=profile;this.scale=profile.scale*(o.size||1);this.x=o.x||0;this.z=o.z||0;this.a=o.a??R(PI*2);this.y=world.floor(this.x,this.z,1e9).y;if(o.y!=null)this.y=o.y;
  this.motion=new Motion(model,profile);this.v=0;this.w=0;this.acc=0;this.speed=0;this.to=null;this.pace=.45;this.lookAt=null;this.mood={};this.hop=null;this.id=o.id||0;this.name=o.name||'';this.home={x:this.x,z:this.z,r:o.range||9};this.box=[.15*this.scale/.6,.31*this.scale/.6,.02,profile.back*this.scale,-.02*this.scale/.6]; // 身體的碰撞盒:寬、長、底、頂、前後位移
  this.brain=new Brain(this,o.nature||{});this.skipped=0;this.group=this.motion.body.group;this.group.matrixAutoUpdate=false
 }
 stop(){this.to=null} go(x,z,pace){this.to=[x,z];this.pace=pace}
 get moving(){return this.speed>.03} get still(){return this.speed<.04&&abs(this.w)<.2}
 // 跳躍、飛撲:動作自己有垂直高度,這裡只負責往前移動,以及起點和落點的高低差
 leap(name,x,z,y){this.hop={name,x0:this.x,z0:this.z,y0:this.y,x,z,y};this.motion.want(name,true)}
 update(dt,detail=2){
  if(dt<=0)return;this.brain.update(dt);const M=this.motion,s=M.top.s,k=this.scale;let want=0,turn=0;
  if(s.kind==='gait'&&this.to&&M.state===M.goal){const dx=this.to[0]-this.x,dz=this.to[1]-this.z,d=hypot(dx,dz)/k,err=wrap(atan2(dx,dz)-this.a);
   if(d<.1||d<.45&&abs(err)>1.1&&this.speed<.7)this.to=null; // 已經到了(太近又在旁邊就不繞圈)
   else{want=min(this.pace,sqrt(2*1.5*max(0,d-.06))+.05)*(abs(err)>.8?clamp(1.55-abs(err)*.62,.3,1):1);if(abs(err)>.8)want=min(want,.8);want=max(want,.16)*(this.slow||1);turn=clamp(err*3.4,-1,1)*min(2.3,(this.speed>.9?2:1.3)/max(.35,this.speed))*smooth(.02,.16,this.speed)}}
  if(s.kind==='gait'&&this.spin&&!this.to)turn=this.spin;else if(this.to)this.spin=0;
  // 慣性:加速度和轉速都有上限,而且是漸變的
  const top=want>1.4?3.2:1.5,a=clamp((want-this.speed)*5,-2.4,top);this.acc=damp(this.acc,a,14,dt);const was=this.speed;this.speed=max(0,this.speed+this.acc*dt);if(!want&&this.speed<.02)this.speed=0;const acc=(this.speed-was)/dt;this.w=damp(this.w,turn,7,dt);if(!want&&this.speed===0&&abs(this.w)<.02)this.w=0;this.a=wrap(this.a+this.w*dt);
  if(s.kind!=='gait'){this.speed=0;this.acc=0;this.w=damp(this.w,0,16,dt)}
  const mv=this.speed*k*dt,nx=this.x+sin(this.a)*mv,nz=this.z+cos(this.a)*mv;
  if(mv&&!this.hop){this.x=nx;this.z=nz}
  if(this.hop){const h=this.hop;if(M.state===h.name){h.on=true;const u=glide(M.top.t,s.air[0]-.09,s.air[1]+.13);this.x=mix(h.x0,h.x,u);this.z=mix(h.z0,h.z,u);this.y=h.y>h.y0?mix(h.y0,h.y,smooth(0,.45,u)):mix(h.y0,h.y,smooth(.25,1,u));if(M.top.t>s.air[1]+.14)this.hop=null}else if(h.on||M.goal!==h.name)this.hop=null}
  if(!this.hop){const c=cos(this.a)*k,n=sin(this.a)*k,f=(q)=>this.world.floor(this.x+n*q,this.z+c*q,this.y+.3*k/.6).y,y0=this.world.floor(this.x,this.z,this.y+.3*k/.6).y;let y=(f(.12)+f(-.2))/2;if(abs(y-y0)>.12)y=y0;this.y+=clamp((y-this.y)*min(1,dt*11),-1.6*dt,1.2*dt)}
  this.show(dt,acc,detail)
 }
 // 把身體的位置和速度交給動作系統
 show(dt,acc,detail){const M=this.motion,k=this.scale;
  this.v=this.speed*k;
  const place=this.place={x:this.x,y:this.y,z:this.z,yaw:this.a,scale:k};
  M.update(dt,{speed:this.speed,turn:this.w,accel:clamp(acc,-4,4),place,carry:!!this.prey,look:this.lookAt,mood:this.mood,ground:detail>1?p=>this.world.floor(p[0],p[2],this.y+.2*k/.6).y-this.y:null},detail);
  if(detail){const b=M.body.gp,p=M.b;const h=b[p.pelvis*3+1],q=b[p.spine[p.spine.length-1]*3+1];this.box[3]=((h+q)/2+this.p.hump+max(0,q-h)*.45)*k}
  const c=cos(this.a)*k,n=sin(this.a)*k,e=this.group.matrix.elements;e[0]=c;e[1]=0;e[2]=-n;e[4]=0;e[5]=k;e[6]=0;e[8]=n;e[9]=0;e[10]=c;e[12]=this.x;e[13]=this.y;e[14]=this.z;this.group.matrixWorldNeedsUpdate=true;if(this.ease&&this.ease.step(dt,[this.x,this.y,this.z],[0,Math.sin(this.a/2),0,Math.cos(this.a/2)],k))this.ease=null // 剛從地上爬起來
 }
 /* ---- 連線:一台電腦負責讓小鎮的貓活動,其他人收位置和動作,自己播 ---- */
 write(W){const M=this.motion,l=this.lookAt;W.u8((this.prey?1:0)|(this.hop?2:0)|(l?4:0));W.u8((M.turns||0)&255);W.u8(NAMES(this).indexOf(M.state));for(const v of[this.x,this.y,this.z,this.a,this.speed,this.w])W.f32(v);W.u8(clamp(this.prey?.left??1)*250);if(l)for(const v of[l[0]-this.x,l[1]-this.y,l[2]-this.z])W.i16(clamp(v,-120,120)*250)}
 read(B,t){const f=B.u8(),q={t,f,turn:B.u8(),state:NAMES(this)[B.u8()],v:[0,0,0,0,0,0].map(()=>B.f32()),left:B.u8()/250,look:null};if(!q.state||!q.v.every(v=>abs(v)<2e3))throw Error('貓');if(f&4)q.look=[0,0,0].map(()=>B.i16()/250);(this.net=this.net||[]).push(q);if(this.net.length>12)this.net.shift()}
 mirror(dt,detail,t){
  const L=this.net,M=this.motion;if(!L?.length){this.show(dt,0,detail);return}while(L.length>1&&L[1].t<=t)L.shift();const a=L[0],b=L[1]||a,far=hypot(a.v[0]-b.v[0],a.v[2]-b.v[2])>3,u=a===b?0:far?1:clamp((t-a.t)/(b.t-a.t||1)),c=u>=1?b:a,A=a.v,B=b.v,was=this.speed;
  this.x=mix(A[0],B[0],u);this.y=mix(A[1],B[1],u);this.z=mix(A[2],B[2],u);this.a=wrap(A[3]+wrap(B[3]-A[3])*u);this.speed=max(0,mix(A[4],B[4],u));this.w=mix(A[5],B[5],u);this.hop=null;this.to=null;this.mood={};
  if(this.turn!==c.turn){const s=M.p.states[c.state];if(this.turn===undefined||M.state!==c.state||s.kind==='once')M.go(c.state);M.goal=c.state;M.again=false;this.turn=c.turn}
  this.prey=c.f&1?(this.prey||{ghost:true}):null;if(this.prey)this.prey.left=c.left;this.lookAt=c.look?[this.x+c.look[0],this.y+c.look[1],this.z+c.look[2]]:null;
  this.show(dt,clamp((this.speed-was)/dt,-4,4),detail)
 }
 // 接手:從現在的樣子繼續
 own(){this.net=null;this.turn=undefined;this.hop=this.to=null;this.spin=0;this.brain.focus=null;this.lost=!this.world.allowed(this.x,this.z)||this.homeY!=null&&this.y>this.homeY+.6;if(!this.prey)this.motion.want('Move');this.brain.on=true;this.brain.start(this.prey?'feast':'observe')}
}
const NAMES=c=>c.names||(c.names=Object.keys(c.p.states));

class Brain{
 // nature:{energy 好動, nosy 好奇, lazy 懶, shy 膽小},都是 0~1
 constructor(pet,n){this.pet=pet;this.n={energy:.5,nosy:.5,lazy:.5,shy:.4,...n};this.t=0;this.job=null;this.wait=null;this.name='';this.last={};this.focus=null;this.bored=new Map;this.scan=R(.4);this.glance=null;this.glanceT=0;this.on=true;this.log=[];this.tired=R(.5);this.rested=0;this.start('observe')}
 get M(){return this.pet.motion}
 start(name,...a){this.name=name;this.last[name]=this.t;this.job=this[name](...a);this.wait=null;this.log.push([+this.t.toFixed(1),name]);if(this.log.length>200)this.log.shift();this.step(0)}
 step(dt){for(let i=0;i<6;i++){if(typeof this.wait==='number'){this.wait-=dt;dt=0;if(this.wait>0)return}else if(typeof this.wait==='function'&&!this.wait())return;const r=this.job.next();if(r.done){this.choose();return}this.wait=r.value??0}}
 update(dt){
  this.t+=dt;const c=this.pet;if(!this.on)return;this.tired=clamp(this.tired+(c.moving?.012*(1.4-this.n.energy)*(.5+c.speed):-.02)*dt);
  this.sense(dt);this.step(dt);
  c.lookAt=this.focus?[this.focus.x,this.focus.y+(this.focus.size||.1),this.focus.z]:this.eye;
  c.mood=this.mood()}
 // 尾巴和耳朵跟著情緒:興奮時擺得快、累了就慢
 mood(){const k=this.pet.motion.p.tails[this.pet.motion.state]||{},d=this.pet.motion.p.tails.default,x=this.excite||0;return{rate:(k.rate??d.rate)*mix(.8,1.45,clamp(x+.25*(1-this.tired)))*(this.beat||1),flick:(k.flick??d.flick)*mix(.7,2.6,x),tension:(k.tension??d.tension)*mix(.92,1.25,x),back:this.scared>0?.5:0}}
 choose(){
  if(this.pet.prey){this.start('feast');return} // 嘴裡還叼著獵物
  const n=this.n,c=this.pet,sit=this.M.group==='sit',ago=k=>1-exp(-(this.t-(this.last[k]??-200))/({observe:9,sit:45,stretch:90,sniff:22,tap:70,play:80,ledge:60,dash:75}[k]||12)); // 剛做過的事比較不會馬上再做
  const L={stroll:3.2*(1-this.tired*.8)*(.5+n.energy),observe:1.5*(.5+n.nosy),sniff:1.3*(.4+n.nosy),sit:1.4*(.3+n.lazy+this.tired*1.6),stretch:.5+(this.rested>14?1.6:0),tap:.35*(.4+n.energy),play:.55*n.energy*(1-this.tired),dash:.4*n.energy*(1-this.tired),ledge:c.world.ledges?.6*(.4+n.energy):0};
  let sum=0;const A=Object.entries(L).map(([k,v])=>[k,v*=ago(k)*(k===this.name?.25:1),sum+=v]),r=R(sum);this.rested=this.name==='sit'?this.rested:0;this.beat=R(1.25,.8);this.start((A.find(q=>q[2]>=r)||A[0])[0])}
 /* ---- 看周圍:會動、靠近、沒看膩的東西才會引起注意 ---- */
 sense(dt){
  const c=this.pet,n=this.n;this.excite=damp(this.excite||0,this.focus?clamp(this.focus.score*.55):0,1.6,dt);this.scared=max(0,(this.scared||0)-dt);for(const[k,v]of this.bored)this.bored.set(k,max(0,v-dt*(this.focus?.id===k?0:.035)));
  if(this.focus)this.bored.set(this.focus.id,min(1,(this.bored.get(this.focus.id)||0)+dt*.13*(1.4-n.nosy)));
  if((this.glanceT-=dt)<0){this.glanceT=span(chance(.5)?1.1:3);const w=chance(c.moving?.65:.35);if(w)this.eye=null;else{const a=c.a+R(1.25,-1.25),r=R(6,1.5);this.eye=[c.x+sin(a)*r,c.y+R(1.6,.05),c.z+cos(a)*r]}}
  // 飛很快的東西每一格都看,不然兩次掃視之間就飛過去了
  if(c.world.quick){const was=this.seen||(this.seen=new Map);for(const m of c.world.quick()){const p=was.get(m.id);was.set(m.id,[m.x,m.y,m.z]);if(!p||m.speed<4||this.calm>this.t||this.M.group!=='stand'||this.M.busy)continue;const d=[m.x-p[0],m.y-p[1],m.z-p[2]],l=d[0]*d[0]+d[1]*d[1]+d[2]*d[2];if(l>400)continue;const u=clamp(((c.x-p[0])*d[0]+(c.y+.2-p[1])*d[1]+(c.z-p[2])*d[2])/(l||1)),q=hypot(p[0]+d[0]*u-c.x,p[1]+d[1]*u-c.y-.2,p[2]+d[2]*u-c.z);
    if(q<1.2){this.calm=this.t+R(20,9);this.focus={...m,score:2,d:q};this.scared=R(5,2.5);this.start('startle',m);return}}}
  if((this.scan-=dt)>0)return;this.scan=R(.34,.16);let best=null;
  for(const m of c.world.movers(c.x,c.z,16)){const d=hypot(m.x-c.x,(m.y-c.y)*.7,m.z-c.z);if(m.id===c||d>(m.kind==='car'?13:16))continue;const ang=abs(wrap(atan2(m.x-c.x,m.z-c.z)-c.a)),w={bird:1.7,cat:1.1,car:.55,person:.5}[m.kind]||.6,s=w*(.18+clamp(m.speed/(m.kind==='car'?9:3)))*(1.15-smooth(1.2,2.8,ang)*.75)/(1+(d/5)**1.4)*(1-.85*(this.bored.get(m.id)||0))*(this.focus?.id===m.id?1.35:1);
   if(!best||s>best.score)best={...m,score:s,d};
   if(d<1.1&&m.speed>4&&m.kind!=='bird'&&!(this.calm>this.t)&&this.M.group==='stand'&&!this.M.busy){this.calm=this.t+R(20,9);this.focus={...m,score:2,d};this.scared=R(5,2.5);this.start('startle',m);return}
   if(m.kind==='bear'&&d<(m.speed>2.3?8:3.6)&&!(this.calm>this.t)&&(this.M.group==='stand'&&!this.M.busy||d<2.4)){this.calm=this.t+R(9,5);this.focus={...m,score:2,d};this.scared=R(9,5);this.start('startle',m);return} // 熊:離得遠遠的
   if(m.kind==='person'&&d<.75&&m.speed>.4&&!(this.dodge>this.t)&&this.M.group==='stand'&&!this.M.busy){this.dodge=this.t+4;this.start('aside',m);return}}
  const old=this.focus;this.smell?.();
  if(best&&best.score>(old?.id===best.id?.1:.2+.12*n.lazy))this.focus=best;else if(old)this.focus=null;
  // 新東西:停下來看清楚
  if(this.focus&&this.focus.id!==old?.id&&this.focus.score>.42-.15*n.nosy&&this.t>(this.next||0)&&['stroll','observe','sniff','dash'].includes(this.name)){this.next=this.t+R(16,5);this.start('watch')}
 }
 follow(m){const q=this.pet.world.movers(this.pet.x,this.pet.z,20).find(x=>x.id===m.id);return q&&Object.assign(m,q)}
 /* ---- 動作片段 ---- */
 *halt(){this.pet.stop();yield()=>this.pet.still&&!this.M.busy}
 *do(name){this.M.want(name,true);yield()=>this.M.state===name;yield()=>this.M.state!==name}
 *stance(name){this.M.want(name);yield()=>this.M.state===name}
 // 走到某點;路上被擋住就停
 *walk(x,z,pace){const c=this.pet,off=()=>abs(wrap(atan2(x-c.x,z-c.z)-c.a)),ahead=()=>[1,1.9].every(q=>{const r=(.3+c.speed*.45)*c.scale*q;return this.ok(c.x+sin(c.a)*r,c.z+cos(c.a)*r)});yield*this.stance('Move');
  if(c.still&&(off()>1.5||off()>.5&&!ahead()))yield*this.face(x,z,.4); // 目標在背後、或面前是牆:先原地轉身
  c.go(x,z,pace);let t=0,turned=0;const t0=this.t;yield()=>{if(!c.to)return true;if(this.t-t0>30){c.stop();return true}if(this.t>t){t=this.t+.16;if(!ahead()){if(off()>.35&&turned<1&&hypot(x-c.x,z-c.z)>.4)turned=1;c.stop();return true}}return false};
  if(turned){yield()=>c.still;yield*this.face(x,z,.25);if(ahead())yield*this.walk(x,z,pace)}}
 ok(x,z){const w=this.pet.world,y=this.pet.y,f=w.floor(x,z,y+.24);return!f.water&&abs(f.y-y)<.2&&w.allowed(x,z)&&w.free(x,z,f.y,.17*this.pet.scale/.6)}
 clear(x,z){const c=this.pet,d=hypot(x-c.x,z-c.z),n=Math.ceil(d/.16);let y=c.y;for(let i=1;i<=n;i++){const X=mix(c.x,x,i/n),Z=mix(c.z,z,i/n),f=c.world.floor(X,Z,y+.24);if(f.water||abs(f.y-y)>.2||!c.world.allowed(X,Z)||!c.world.free(X,Z,f.y,.17*c.scale/.6))return false;y=f.y}return true}
 // 找一個走得到的地方:偏好前方,離家太遠就往回走
 spot(lo,hi,from){const c=this.pet,h=c.home;let best=null;for(let i=0;i<14;i++){const a=c.a+(chance(.72)?R(1.1,-1.1):R(PI,-PI)),r=R(hi,lo),x=c.x+sin(a)*r,z=c.z+cos(a)*r;if(!this.clear(x,z))continue;const far=hypot(x-h.x,z-h.z),s=R(.6)-max(0,far-h.r)*.5-abs(wrap(a-c.a))*.18+(from?hypot(x-from.x,z-from.z)*.4:0);if(!best||s>best.s)best={x,z,s}}return best}
 /* ---- 正在做的事 ---- */
 *stroll(){const n=1+(R(3.4)|0);let pace=R(.56,.34);if(chance(.22+.2*this.n.energy))pace=R(1.15,.9);for(let i=0;i<n;i++){const p=this.spot(1,pace>.8?7:4.5);if(!p){yield span(1.2);return}if(!this.focus&&chance(.7))this.eye=[p.x,this.pet.y+.15,p.z];yield*this.walk(p.x,p.z,pace*R(1.1,.92));if(chance(.45))yield span(1.4)}yield*this.halt();yield span(.8)}
 *dash(){const p=this.spot(3,9);if(!p)return;yield*this.walk(p.x,p.z,R(2.7,1.9));yield*this.halt();yield*this.stance('Alert');yield span(1.2);this.M.want('Move');yield span(1)}
 *observe(){yield*this.halt();if(this.M.group==='sit'){yield span(4);return}if(chance(.5)){yield*this.stance('LookAround');yield span(5.5);yield*this.stance('Move')}else yield*this.stance('Move');yield span(2.6)}
 *watch(){yield*this.halt();const f=this.focus;if(!f)return;const near=f.d<4.5;if(f.kind==='bird'&&near&&f.speed<2&&chance(.55)){yield*this.stance('Sneak');yield span(5);if(chance(.6))return;yield*this.stance('Move')}
  else{if(f.score>.5||chance(.5)){yield*this.stance('Alert');yield span(2.6)}yield*this.stance('Move');yield span(2);if(this.focus&&chance(.35))yield*this.sit(9)}}
 *sniff(){const p=chance(.6)&&this.spot(.4,1.6);if(p){this.eye=[p.x,this.pet.y,p.z];yield*this.walk(p.x,p.z,R(.45,.3))}yield*this.halt();yield*this.stance('Sniff');yield span(4.4);yield*this.stance('Move');yield span(.7);if(chance(.3))yield*this.do('PawTap')}
 *sit(t){yield*this.halt();yield*this.stance('Sit');const L=span(t||13+22*this.n.lazy),t0=this.t;yield()=>this.t-t0>L;this.rested=L;this.tired*=.4;if(chance(.8)||L>25){yield*this.stance('Move');if(L>12&&chance(.6)){yield span(.4);yield*this.stretch()}}}
 *stretch(){yield*this.halt();this.last.stretch=this.t;yield*this.do('Stretch');yield span(.8)}
 *tap(){yield*this.halt();const c=this.pet;this.eye=[c.x+sin(c.a)*.4,c.y,c.z+cos(c.a)*.4];this.glanceT=3;yield span(.5);yield*this.do('PawTap');if(chance(.4)){yield span(.3);yield*this.do('PawTap')}yield span(.8)}
 // 玩落葉:伏低 → 潛行 → 盯著 → 飛撲 → 拍一拍
 *play(){yield*this.halt();const c=this.pet,k=c.scale;let L=null;for(let i=0;i<8&&!L;i++){const a=c.a+R(.7,-.7),r=R(2,1.2),x=c.x+sin(a)*r,z=c.z+cos(a)*r;if(this.clear(x,z))L=[x,z]}if(!L)return;
  c.world.leaf?.(L[0],c.y+.05,L[1]);this.eye=[L[0],c.y,L[1]];this.glanceT=30;this.excite=.6;yield*this.stance('Sneak');yield span(1);const jump=.72*k/.6*.6+.2;
  const d=()=>hypot(L[0]-c.x,L[1]-c.z);if(d()>jump+.12){c.go(L[0],L[1],R(.34,.22));let t=0;yield()=>{if(d()<=jump+.08||!c.to)return true;if(this.t>t){t=this.t+.2;if(!this.ok(c.x+sin(c.a)*.2,c.z+cos(c.a)*.2)){return true}}return false}}
  c.stop();yield()=>c.still;yield span(1.3);const D=min(d()-.16*k,jump),x=c.x+sin(c.a)*max(.12,D),z=c.z+cos(c.a)*max(.12,D);
  if(this.ok(x,z)){c.leap('Pounce',x,z,c.world.floor(x,z,c.y+.24).y);yield()=>this.M.state==='Pounce';yield()=>(this.M.air||0)>=1;c.world.leaf?.(c.x+sin(c.a)*.18,c.y+.08,c.z+cos(c.a)*.18,true);yield()=>this.M.state!=='Pounce';yield span(.4);yield*this.do('PawTap');if(chance(.5)){yield*this.stance('Sniff');yield span(3)}}
  yield*this.stance('Move');this.glanceT=0;yield span(1)}
 // 跳上矮的地方坐一下,再跳下來
 *ledge(){const c=this.pet,L=c.world.ledges(c.x,c.z,7).filter(q=>this.clear(q.x,q.z));if(!L.length)return;const q=L[R(L.length)|0];this.eye=[q.tx,q.ty,q.tz];this.glanceT=8;yield*this.walk(q.x,q.z,R(.6,.4));if(hypot(c.x-q.x,c.z-q.z)>.16)return;yield*this.halt();yield*this.face(q.tx,q.tz);this.eye=[q.tx,q.ty,q.tz];yield span(.8);
  const up={x:c.x,z:c.z,y:c.y};c.leap('Jump',q.tx,q.tz,q.ty);yield()=>this.M.state==='Jump';yield()=>this.M.state!=='Jump';yield span(1);if(chance(.75)){yield*this.stance('Sit');yield span(14)}yield*this.stance('Move');yield span(1);yield*this.face(up.x,up.z);yield span(.6);c.leap('Jump',up.x,up.z,up.y);yield()=>this.M.state==='Jump';yield()=>this.M.state!=='Jump';yield span(1)}
 // 站著慢慢轉身,腳會跟著一步一步踩
 *face(x,z,near=.06){const c=this.pet;yield*this.stance('Move');const t0=this.t;yield()=>{const e=wrap(atan2(x-c.x,z-c.z)-c.a);if(abs(e)<near||this.t-t0>6){c.spin=0;return true}c.spin=clamp(e*3,-1.5,1.5);return false}}
 *startle(m){const c=this.pet;c.stop();if(c.still&&chance(.65))c.leap('Jump',c.x,c.z,c.y),yield()=>this.M.state==='Jump',yield()=>this.M.state!=='Jump';const p=this.spot(1.5,6,m);if(p)yield*this.walk(p.x,p.z,R(2.4,1.3));yield*this.halt();yield*this.stance('Alert');yield span(3);yield*this.stance('Move');yield span(1)}
 // 有人蹲下來摸:坐著享受,抬頭看著他,摸完再走
 enjoy_(p){if(['hunt','feast','enjoy','startle'].includes(this.name)||this.M.busy)return;this.start('enjoy',p)}
 *enjoy(p){yield*this.halt();this.focus=null;this.next=this.t+12;this.eye=[p.x,this.pet.y+.9,p.z];this.glanceT=20;this.beat=.6;if(chance(.6))yield*this.stance('Sit');const t0=this.t;yield()=>{this.focus=null;return p.r?.kind!=='pet'||this.t-t0>14};yield span(1);this.glanceT=0;yield*this.stance('Move');yield span(.6)}
 *aside(m){const p=this.spot(.8,3,m);if(p)yield*this.walk(p.x,p.z,R(1.15,.7));yield*this.halt();yield span(1)}
}
PET.Pet=Pet;PET.Brain=Brain;
})();
