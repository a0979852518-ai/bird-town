/* 小鎮的棕熊自己怎麼想。
   大部分時間在森林公園裡慢慢晃、停下來聞、張望、找東西吃、休息。牠靠聽到、看到、聞到才知道旁邊有誰;每個對象有自己的「壓力」:越近、越快靠過來、越吵,壓力越大;
   安靜待著不動,牠會慢慢習慣。壓力變大時一步一步來:停下來看 → 站起來確認 → 走開 → 張口威嚇、跺地 → 佯攻(衝到前面就煞住)→ 真的攻擊。
   對方退開牠就消氣;只有被逼到很近、警告過還一直靠近、或被打傷才會真的動手,打完幾下就離開,不會一直追。 */
(function(){'use strict';
const BEAR=window.BEAR,{math:{clamp,mix,smooth,wrap,damp}}=window.PET,{sin,cos,hypot,abs,min,max,atan2,random,PI,sign}=Math,R=(a,b=0)=>b+(a-b)*random(),chance=p=>random()<p;
const BASE={man:1,kid:.7,cat:.2,bird:.04,eagle:.45,bear:1.5,car:.8};
BEAR.DOING={roam:'慢慢散步',sniff:'低頭聞味道',look:'停下來張望',rest:'站著休息',forage:'找東西吃',watch:'盯著看',stand:'站起來觀察',avoid:'走開',warn:'威嚇',bluff:'佯攻',attack:'攻擊',drag:'拖著人',leave:'離開',flee:'逃跑'};
BEAR.Mind=class{
 // E:{near(bear,R)→[{key,kind,ref,x,y,z,speed,loud,down}], allowed(x,z), time?}  home:{x0,x1,z0,z1, food:[[x,z],…]}
 constructor(bear,E,home){this.b=bear;this.E=E;this.home=home;this.known=new Map;this.state='look';this.t=0;this.T=3;this.clock=0;this.think=0;this.fear=0;this.anger=0;this.hunger=R(.8,.3);this.weary=.2;this.warned=0;this.blows=0;this.calmT=0;this.focus=null;this.to=null;this.scan=0;bear.met=(by,n)=>this.hurt(by,n)}
 set(s,T=3,to=null){this.state=s;this.t=0;this.T=T;this.did=0;if(to!==undefined)this.to=to;this.path=null}
 get mood(){return{watch:1,stand:1,avoid:0,warn:2,bluff:2,attack:3,drag:3,flee:2,leave:1}[this.state]||0}
 hurt(by,n){this.fear=clamp(this.fear+n/170);this.anger=clamp(this.anger+.35+n/90);const k=[...this.known.values()].find(q=>q.key===by||q.ref===by||q.ref?.ref===by);if(k){this.focus=k;k.hostile=30;k.known=1;k.bored=0}}

 /* ---- 感覺:看、聽、聞 ---- */
 sense(dt){
  const b=this.b,L=this.E.near(b,34),on=new Set;let crowd=0;
  for(const q of L){on.add(q.key);let k=this.known.get(q.key);const d=hypot(q.x-b.x,q.z-b.z);if(!k)this.known.set(q.key,k={key:q.key,d,known:0,bored:0,close:0,hostile:0,met:this.clock});
   Object.assign(k,{ref:q.ref,kind:q.kind,x:q.x,y:q.y,z:q.z,speed:q.speed,down:q.down});const e=abs(wrap(atan2(q.x-b.x,q.z-b.z)-b.a-(b.motion.look?.[0]||0)));
   k.close=damp(k.close,clamp((k.d-d)/dt-(d>.3?b.v*(sin(b.a)*(q.x-b.x)+cos(b.a)*(q.z-b.z))/d:0),-7,7),5,dt); // 只算對方自己靠過來多快,熊自己走過去不算
   k.d=d;k.hostile=max(0,k.hostile-dt);
   const loud=clamp((q.loud||0)+(q.kind==='car'?.25+q.speed*.04:q.speed*(q.kind==='man'||q.kind==='kid'?.13:q.kind==='bear'?.12:.03))),hear=clamp(1.35-d/(5+30*loud)),see=e<1.9&&d<28?clamp(1.25-d/28)*(q.speed>.3?1:.45)*(e<.9?1:.55):0,smell=clamp(1.1-d/11)*.5;
   const was=k.known;k.known=clamp(k.known+dt*(max(hear,see,smell)*2.4-.12));if(q.kind==='car'&&d>9)k.known=min(k.known,.4);
   // 一直沒發現,突然就在旁邊:嚇一跳
   if(was<.55&&k.known>=.55){k.first=this.clock;if(d<4.6&&q.kind!=='bird'&&q.kind!=='cat'){this.fear=clamp(this.fear+.3);this.anger=clamp(this.anger+.32);k.shock=3;this.focus=k}}
   k.shock=max(0,(k.shock||0)-dt);if(k.known>.5){const still=k.speed<.5&&k.close<.4;k.bored=clamp(k.bored+dt*(still?.03:k.close>.6?-.12:.008),0,.7);if((q.kind==='man'||q.kind==='kid')&&d<10)crowd++}
   k.stress=k.known<.5?0:(BASE[q.kind]||.5)*smooth(17,2.2,d)*(1+clamp(k.close,-1.2,5)*.34+loud*.5)*(1-k.bored)*(k.down?.35:1)+(k.hostile>0?.55*smooth(26,6,d):0)+(k.shock?.35:0)}
  for(const[key,k]of this.known)if(!on.has(key)){k.known-=dt*.2;k.stress=0;k.close=0;if(k.known<=0)this.known.delete(key)}
  let best=null;for(const k of this.known.values())if(k.stress>0&&(!best||k.stress>best.stress+(k===this.focus?-.12:.12)))best=k;this.focus=best;this.stress=(best?.stress||0)*(1+.12*max(0,crowd-1));
  this.anger=max(0,this.anger-dt*(this.stress>.55?0:.055));this.fear=max(0,this.fear-dt*.03);if(this.stress>.75&&best.d<6.5&&best.close>-.3)this.anger=clamp(this.anger+dt*.075*this.stress);if(best&&best.close<-.6)this.anger=max(0,this.anger-dt*.16);
  if(this.stress<.2){this.calmT+=dt;if(this.calmT>9){this.warned=0;this.blows=0}}else this.calmT=0}

 /* ---- 走路:選沒有東西擋著的方向 ---- */
 open(x,z,wild){const b=this.b,H=this.home,T=b.town;if(!wild&&(x<H.x0||x>H.x1||z<H.z0||z>H.z1))return false;const g=T.floor(x,z,b.y+.55);if(g.water||abs(g.y-b.y)>.55||g.n[1]<.8)return false;if(!wild&&!this.E.allowed(x,z))return false;const q=T.contact(x,g.y+.82,z,.55,false);return!q||q[1]>.7}
 steer(x,z,go,wild){
  const b=this.b,D=b.drive,want=atan2(x-b.x,z-b.z);if((this.navT=(this.navT||0)-this.dt)<=0){this.navT=.16;let best=-1e9,dir=want,room=0;const far=1.6+b.v*1.15;
   for(const o of[0,.3,-.3,.6,-.6,1,-1,1.45,-1.45,2,-2,2.7]){const a=want+o;let l=0;while(l<far+1.5&&this.open(b.x+sin(a)*(l+1.35),b.z+cos(a)*(l+1.35),wild))l+=.75;const s=min(l,far+1.5)*1.3-abs(o)*1.5-abs(wrap(a-b.a))*.35-(this.nav!=null?abs(wrap(a-this.nav))*.5:0);if(s>best){best=s;dir=a;room=l}}
   this.nav=dir;this.space=room;this.jam=room<.7?(this.jam||0)+.16:0}
  D.dir=this.nav;D.go=this.space<1.4?min(go,1.1):go;return hypot(x-b.x,z-b.z)}
 // 家裡隨便一個走得到的地方
 spot(r0=6,r1=20,away){const b=this.b,H=this.home;let best=null,s0=-1e9;for(let i=0;i<26;i++){const a=R(2*PI),r=R(r1,r0),x=clamp(b.x+sin(a)*r,H.x0+1.5,H.x1-1.5),z=clamp(b.z+cos(a)*r,H.z0+1.5,H.z1-1.5);if(!this.open(x,z))continue;let s=random();for(const k of this.known.values())if(k.kind!=='car'&&k.kind!=='bird'&&k.known>.3)s-=1.6*smooth(9,3,hypot(x-k.x,z-k.z));if(away){const d=hypot(x-away.x,z-away.z);s=d-hypot(x-b.x,z-b.z)*.35+(sin(atan2(x-b.x,z-b.z)-atan2(b.x-away.x,b.z-away.z)+PI/2))*5}if(s>s0){s0=s;best=[x,z]}}return best}
 face(k,most=.35){const b=this.b,a=atan2(k.x-b.x,k.z-b.z);b.drive.go=0;b.drive.dir=abs(wrap(a-b.a))>most?a:null;return abs(wrap(a-b.a))}
 // 前面這段路是空的,撲得過去
 clear(k,L){const b=this.b,a=atan2(k.x-b.x,k.z-b.z),f=[sin(a),0,cos(a)];for(const y of[.55,1]){const h=b.town.ray([b.x+f[0]*.6,b.y+y,b.z+f[2]*.6],f,max(.2,L-.6),false);if(h)return false}for(let l=1;l<L;l+=1){const g=b.town.floor(b.x+f[0]*l,b.z+f[2]*l,b.y+.6);if(g.water||b.y-g.y>.5)return false}return true}

 /* ---- 決定接下來做什麼 ---- */
 idle(){const u=random();if(this.hunger>.55&&chance(.45)&&this.home.food?.length){const b=this.b,F=this.home.food.map(q=>[q,hypot(q[0]-b.x,q[1]-b.z)]).filter(q=>q[1]>2.5&&q[1]<30&&![...this.known.values()].some(k=>(k.kind==='man'||k.kind==='kid'||k.kind==='bear')&&hypot(q[0][0]-k.x,q[0][1]-k.z)<7)).sort((a,b)=>a[1]-b[1]);if(F.length)return this.set('forage',40,F[min(F.length-1,R(5)|0)][0])}
  if(this.weary>.6&&chance(.6))return this.set('rest',R(24,10));if(u<.52){const s=this.spot();if(s)return this.set('roam',45,s)}if(u<.7)return this.set('sniff',4.4);if(u<.88)return this.set('look',R(7,2.5));this.set('rest',R(16,7))}
 react(){
  const k=this.focus,s=this.stress,b=this.b,S=this.state;if(!k)return false;const near=k.d,low=b.hp<b.profile.play.hp*.42;
  if(low&&(this.fear>.45||k.hostile>0)&&s>.3||k.kind==='car'&&near<5&&k.close>1.5){if(S!=='flee')this.set('flee',R(9,6),this.spot(14,34,k));return true}
  if(S==='warn'&&near<2.1&&this.t>.9&&!k.down&&k.kind!=='kid'&&(k.kind==='man'||k.hostile>0)){this.set('attack',9);return true} // 威嚇的時候還貼上來
  if(S==='drag'||S==='attack'||S==='bluff'||S==='warn'||S==='flee'||S==='leave'&&this.t<2.5)return true; // 正在做的先做完
  if(k.kind==='cat'||k.kind==='bird'){if(s>.16&&near<4&&S!=='watch'&&!(k.told>this.clock)){k.told=this.clock+R(26,14);this.set('watch',R(3,1.6))}return S==='watch'}
  const cornered=!this.spot(5,16,k),pushy=k.close>.45,hot=k.hostile>0||k.shock>0;
  // 真的攻擊:被打、被嚇到又貼得很近,或警告過還一直靠近
  const mad=this.anger+(hot?.3:0)+(cornered?.15:0);
  if(k.kind!=='kid'&&!k.down&&this.blows<3&&(near<2.7&&(hot||pushy&&this.warned>0||mad>.55)||near<7&&mad>.92&&(this.warned>1||k.hostile>0))){this.set('attack',9);return true}
  if(k.kind!=='kid'&&k.down&&near<3.2&&this.blows>0&&this.blows<3&&!this.pressed&&mad>.5){this.pressed=true;this.set('attack',7);return true}
  if(s>.72&&near<6.8&&near>3.1&&(this.warned>=1&&this.warnAt>this.clock-30)&&(k.close>-.3)&&!(this.bluffAt>this.clock-9)&&this.clear(k,min(near-1.2,3.6))){this.set('bluff',5);return true}
  if(s>.55&&(this.warned<1||this.warnAt<this.clock-6)&&(near<5.6&&(cornered||pushy||this.anger>.22||near<4.2)||near<8&&(cornered&&pushy||this.anger>.4))){this.set('warn',5);return true}
  if(s>.42&&S!=='avoid'&&!(this.avoidAt>this.clock-3)){const q=this.spot(8,24,k);if(q){this.set('avoid',16,q);return true}}
  if(s>.2&&!['watch','stand','avoid','leave'].includes(S)&&!(k.told>this.clock)){k.told=this.clock+R(20,11);this.set(near>8.5&&near<26&&chance(.45)?'stand':'watch',R(5,2.4));return true}
  return['watch','stand','avoid','leave'].includes(S)}

 update(dt){
  const b=this.b,D=b.drive;this.dt=dt;this.clock+=dt;this.t+=dt;this.hunger=clamp(this.hunger+dt*.004);this.weary=clamp(this.weary+dt*(b.v>1?.006:-.003));if(b.limp||b.mode!=='ground'){D.go=0;D.dir=null;return}
  if((this.think-=dt)<=0){const h=.14-this.think;this.think=.14;this.sense(h);this.react()}
  const k=this.focus;D.hard=false;D.haul=D.veer=0;D.look=[0,0,1];b.voice=0;const look=(x,y,z,w=1)=>{const a=wrap(atan2(x-b.x,z-b.z)-b.a),d=hypot(x-b.x,z-b.z);D.look=[clamp(a,-1.15,1.15),clamp(atan2(y-b.y-1.15,d),-.6,.5),abs(a)>2.3?.2:w]},eye=k&&(k.x!==undefined)?()=>look(k.x,k.y+.9,k.z):()=>{},done=this.t>this.T;
  const near=k&&k.known>.5&&k.d<18;this[this.state](k,look,eye,done);b.mood=this.mood;if(near&&['roam','look','rest'].includes(this.state)&&!D.look[0]&&this.clock%7<2.6)eye()}

 /* ---- 每種狀態怎麼做 ---- */
 roam(k,look,eye,done){const d=this.steer(this.to[0],this.to[1],BEAR.events.Walk.speed*(.8+.2*sin(this.home.x0+this.T)));if(d<1.4||done||this.jam>1.6){this.weary=clamp(this.weary+.05);chance(.55)?this.set(chance(.6)?'sniff':'look',R(5,3.4)):this.idle()}}
 look(k,l,eye,done){const b=this.b;b.drive.go=0;b.drive.dir=null;b.drive.look=[.75*sin(this.clock*.55)*smooth(0,1,this.t),.08*sin(this.clock*.9),1];if(this.t>1&&!this.did&&chance(.004)){this.did=1;b.start('Alert')}if(done)this.idle()}
 rest(k,l,eye,done){const b=this.b;b.drive.go=0;b.drive.dir=null;b.drive.look=[.18*sin(this.clock*.21),-.3,1];this.weary=clamp(this.weary-this.dt*.03);if(done)this.idle()}
 sniff(k,l,eye,done){const b=this.b;b.drive.go=0;b.drive.dir=null;if(!this.did&&b.v<.05){this.did=1;b.start('Sniff')}if(this.did&&!b.act&&this.t>1||done)this.idle()}
 // 走到樹下、長椅旁:聞一聞,低頭吃一下
 forage(k,look,eye,done){const b=this.b,[x,z]=this.to;if(!this.did){const d=this.steer(x,z,BEAR.events.Walk.speed);if(d<2||this.space<.8&&d<3.2){this.did=1;this.t=0}else if(done||this.jam>2)this.idle();return}b.drive.go=0;if(this.did===1){const e=abs(wrap(atan2(x-b.x,z-b.z)-b.a));b.drive.dir=e>.5?atan2(x-b.x,z-b.z):null;if(e<=.5&&b.v<.05||this.t>4){this.did=2;b.start('Sniff');this.t=0}return}
  b.drive.dir=null;if(this.did===2&&!b.act&&this.t>1){this.did=3;this.t=0}if(this.did===3){b.drive.look=[.12*sin(this.clock*1.3),-.62,1];b.voice=.12+.16*max(0,sin(this.clock*7.5));this.hunger=clamp(this.hunger-this.dt*.09);if(this.t>7||this.hunger<.12)this.idle()}}
 watch(k,look,eye,done){const b=this.b;if(!k)return done&&this.idle();if(this.face(k,.7)<.8&&!this.did&&b.v<.1){this.did=1;b.start('Alert')}eye();if(done){k.bored=clamp(k.bored+.2);this.idle()}}
 stand(k,look,eye,done){const b=this.b;if(!k)return done&&this.idle();if(this.face(k,.5)<.6&&!this.did&&b.v<.05){this.did=1;this.t=0;b.start('RearUp',{keep:true})}eye();if(this.did&&this.t>this.T||this.t>this.T+4){b.stop();if(!b.act||b.act.t>3.9){k.bored=clamp(k.bored+.15);this.idle()}}}
 avoid(k,look,eye,done){this.avoidAt=this.clock;const s=this.stress,d=this.steer(this.to[0],this.to[1],s>.75?BEAR.events.FastWalk.speed:BEAR.events.Walk.speed*1.02);if(k&&this.clock%3<1)eye();if(d<1.6||done||this.jam>1.4||this.t>4&&s<.12){this.avoidAt=this.clock-1.5;if(this.stress<.35)this.idle();else this.set('watch',R(3,1.5))}}
 warn(k,look,eye,done){const b=this.b;if(!k)return this.set('look',3);eye();const e=this.face(k,.55);if(!this.did&&b.v<.25&&(e<.7||this.t>2.4)){this.did=1;this.warned++;this.warnAt=this.clock;b.start(this.warned>1&&chance(.5)?'Stomp':'Threat');return}if(this.did&&!b.act||done)this.after(k)}
 bluff(k,look,eye,done){const b=this.b;if(!k)return this.set('look',3);eye();const e=this.face(k,.3);if(!this.did&&b.v<.3&&e<.4){this.did=1;this.warned++;this.bluffAt=this.clock;b.start('BluffCharge');return}if(this.did&&!b.act||done)this.after(k)}
 // 警告完,看對方有沒有退開
 after(k){if(k.close<-.25||k.d>10){this.anger=max(0,this.anger-.25);k.bored=0;this.set('watch',R(4,2))}else if(this.stress>.42){const s=this.spot(8,24,k);if(s&&this.anger<.6)this.set('avoid',14,s);else this.set('look',.4)}else this.set('watch',2)}
 attack(k,look,eye,done){
  const b=this.b;if(!k||done||k.kind==='kid')return this.quit(k);eye();if(b.act&&!b.free){b.drive.go=0;return}const e=wrap(atan2(k.x-b.x,k.z-b.z)-b.a),E=abs(e),at=[k.x,k.y+(k.down?.2:1),k.z];
  if(k.down&&k.kind==='man'&&k.d<3.4&&b.free&&!(this.hauled>this.clock-70)&&this.drags!==k){this.drags=k;if(chance(.55)){this.hauled=this.clock;this.blows++;this.bit=0;this.prize=k;this.set('drag',R(7,3.6));return}} // 有時候會咬住拖走
  if(this.did>=(k.down&&this.drags===k?1:2)||this.blows>=3||k.d>9||k.down&&this.pressed===2)return this.quit(k);
  if(k.down){if(k.d<1.95&&E<.6){this.did++;this.blows++;this.pressed=2;b.start('Maul',{target:[k.x,k.y,k.z],slide:k.d-1.22})}else if(k.d<1.1){this.quit(k)}else{b.drive.dir=b.a+e;b.drive.go=k.d>1.9?1.2:0}return}
  if(k.d>3.2&&k.d<4.75&&E<.35&&this.clear(k,k.d-.4)){this.did++;this.blows++;b.start('RushAttack',{target:at});return} // 中距離、前面沒有東西才撲
  if(k.d<2.1&&E<.75&&b.v<1.4){this.did++;this.blows++;const bite=k.d<1||E<.35&&chance(.4);b.start(bite?'Bite':e>0?'Swipe_L':'Swipe_R',{target:at,slide:k.d-1.5});return}
  b.drive.dir=b.a+e;b.drive.go=k.d>4.7?BEAR.events.Run.speed:k.d>2.1?BEAR.events.FastWalk.speed:0;b.drive.hard=k.d<2.6}
 drag(_,look,eye,done){const b=this.b,D=b.drive,g=b.grip,k=this.prize;D.go=0;D.dir=null;
  if(!g&&!this.bit){const e=k?wrap(atan2(k.x-b.x,k.z-b.z)-b.a):0;if(!k?.down||k.d>4.5||this.t>6||k.kind==='kid')return this.quit(k);look(k.x,k.y+.2,k.z);if(k.d<1.75&&abs(e)<.45&&b.v<.9&&b.free){this.bit=1;this.t=0;b.hold_=true;b.start('Bite',{target:[k.x,b.y+.22,k.z],slide:k.d-1.4});return}if(!b.act||b.free){D.dir=b.a+e;D.go=k.d>1.7?1.25:0}return}
  if(g){this.did=1;if(g.t>.9){D.haul=-1;D.veer=.4*sin(this.home.x0+this.T*9)}if(g.t>2&&g.n<1&&chance(.012))b.tug()}if(g&&g.t>this.T||!g&&(this.did||this.t>2.6)){b.hold_=false;b.unhand();this.quit(k)}}
 // 打完就走,一段時間內不再找他
 quit(k){this.anger=clamp(this.anger-.55);if(k){k.hostile=0;k.bored=.2}const s=this.spot(14,34,k||this.b);this.pressed=false;this.set('leave',R(14,8),s||[this.b.x,this.b.z])}
 leave(k,look,eye,done){const d=this.steer(this.to[0],this.to[1],this.t<4?BEAR.events.FastWalk.speed:BEAR.events.Walk.speed*1.1);if(k&&this.clock%4<.9)eye();if(d<1.6||done||this.jam>1.6)this.set('look',R(6,3))}
 flee(k,look,eye,done){if(!this.to)this.to=[this.home.cx,this.home.cz];const d=this.steer(this.to[0],this.to[1],BEAR.events.Run.speed);this.fear=max(0,this.fear-this.dt*.05);if(d<2||done||this.jam>1.6)this.set(chance(.6)?'look':'rest',R(9,4))}
};
})();
