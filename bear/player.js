/* 棕熊 5/5:玩家操作。身體在 bear/bear.js,這裡只把滑鼠鍵盤換成「想往哪裡、多快、做什麼」,還有鏡頭、提示。
   WASD 走,Shift 跑起來並持續加速到衝鋒;放開慢慢停,快跑時按 S 用力煞車。左鍵揮掌(跑步中是撲擊,對倒地的人是低位壓制),右鍵咬,
   E 嗅聞,空白鍵站起來觀察,X 威嚇,C 跺地,Z 佯攻。 */
(function(){'use strict';
const BEAR=window.BEAR,PET=window.PET,{Q,math:{clamp,mix,smooth,wrap,damp}}=PET,{add,sub,len}=BEAR.v,{sin,cos,hypot,abs,min,max,atan2,exp,PI}=Math,UP=[0,1,0],SIDE=1.15,b_=t=>t.bear,PART={head:'頭',armL:'左手',armR:'右手',chest:'胸口',belly:'肚子',legL:'左腿',legR:'右腿'};
/* 模型檔比較大,第一次要用的時候才載入。玩家、小鎮的熊、朋友的熊共用一份 */
let wait=null;BEAR.load=(breed='brown')=>wait||(wait=(async()=>{const p=BEAR.breeds[breed];if(!PET.glb?.[p.model])await new Promise((ok,no)=>{const s=document.createElement('script');s.src=p.model;s.onload=ok;s.onerror=()=>no(Error('讀不到 '+p.model));document.head.append(s)});
 const m=new PET.Model(PET.decode(PET.glb[p.model]),p);delete PET.glb[p.model];for(const q of m.parts)q.geometry.boundingSphere.set(new THREE.Vector3(0,1,.2),2.6);BEAR.study(m,p);await m.ready;return BEAR.kit={model:m,profile:p}})().catch(e=>{wait=null;throw e}));

BEAR.Player=class{
 constructor(E){Object.assign(this,E);this.on=false;this.fp=false;this.bear=null;this.K={yaw:0,pit:0,dist:4.6,open:99,f:null,fov:56,eye:null,t:0};this.side=1}
 load(){return BEAR.load().then(k=>{if(!this.bear){const b=this.bear=new BEAR.Bear(this.body,k,'p');b.group.visible=false;this.scene.add(b.group);b.hp=k.profile.play.hp}return this})}
 kit(){return BEAR.kit||null}
 get ready(){return!!this.bear} get p(){return this.bear.p} get v(){const b=this.bear;return b.limp?b.limp.vel:b.facing.map(x=>x*b.v)} get speed(){return abs(this.bear.v)} get hp(){return this.bear.hp} get max(){return this.bear.profile.play.hp} get dead(){return!!this.bear?.dead} get deadT(){return this.bear.deadT} get why(){return this.bear.why} get flash(){return this.bear.flash} set flash(v){this.bear.flash=v} get limp(){return this.bear.limp} get ear(){return this.bear.ear}
 get view(){const e=this.bird;return[-sin(e.aimYaw)*cos(e.aimPitch),sin(e.aimPitch),cos(e.aimYaw)*cos(e.aimPitch)]}
 take(at,a){const b=this.bear,hp=b.hp;(this.me=this.me||new window.FirstPerson.Self(b.motion.body,b.motion.b.head,b.profile.view)).wear(true);this.on=true;this.pounce=null;this.rise=false;b.ref=this.ref();b.place(at,a);b.sw?.reset();b.hp=hp>0?hp:this.max;b.stamina=max(b.stamina,.6);b.group.visible=true;this.t=0;this.want=0;this.smelt=null;this.home=this.home||[...at];b.animate(0,true);this.world();this.snap()}
 drop(){const b=this.bear;this.me?.wear(false);this.on=false;b.group.visible=false;b.act=b.next=null;if(b.dead)b.hp=this.max;b.dead=false;b.limp=null}
 revive(){const b=this.bear;b.hp=this.max;b.stamina=1;this.take(b.safe,b.a)}
 snap(){const e=this.bird;this.K.yaw=e.aimYaw;this.K.pit=e.aimPitch;this.K.f=null;this.K.open=99;this.K.eye=null;window.FirstPerson.still(this.K)}
 /* ---- 按鍵 ---- */
 press(code){
  const b=this.bear;if(b.limp)return true;if(b.grip){if(code==='Mouse0')b.tug();return!['KeyV','KeyT','KeyQ'].includes(code)}const t=o=>this.game.pick(b,...o),A=b.act;
  if(code==='Mouse0'){
   const down=t([2.35,.95,q=>q.down&&q.kind==='man']);
   if(b.v>2.6){if(this.room(3.4)){const q=t([7.5,.4]);if(q&&q.d>4.1)this.pounce={d:q.d,till:this.t+.8};else b.start('RushAttack',{target:q?.p});return true}this.note('前面空間不夠，撲不出去')}
   if(down&&down.d<2.35){b.start('Maul',{target:down.p,slide:down.d-1.22});return true}
   const q=t([2.9,1.15]),side=q&&abs(q.e)>.12?(q.e>0?1:-1):this.side=-this.side;b.start(side>0?'Swipe_L':'Swipe_R',{target:q&&q.d<2.4?q.p:null,slide:q&&q.d<2.2?q.d-1.5:0});return true}
  if(code==='Mouse2'){const q=t([2.6,.8]),a=this.aiming(q);b.want=a?{p:q.ref,part:a.part,till:b.t+1.4+(q.d>2?.2:0)}:null;b.start('Bite',{target:a?a.at:q?.p,slide:q?q.d-1.5:0});return true}
  if(code==='KeyE'){if(b.v<1.6){b.start('Sniff');this.smelt=null}else this.note('停下來才聞得清楚');return true}
  if(code==='Space'){if(b.v<1.2)b.start('RearUp',{keep:true});else this.rise=true;return true}
  if(code==='KeyX'){b.start('Threat');return true}
  if(code==='KeyC'){b.start('Stomp');return true}
  if(code==='KeyZ'){if(this.room(2.2))b.start('BluffCharge');else this.note('前面空間不夠');return true}
  return false}
 // 準星對著這個人的哪裡
 aiming(q){return q?.kind==='man'&&!q.kid&&this.K.last?b_(this).E.harm?.()?.aimAt(q.ref,this.K.last,this.view):null}
 // 前面這段路(身體的寬度)是空的嗎
 room(L){const b=this.bear,f=b.facing,r=[f[2],0,-f[0]];for(const k of[-.34,0,.34])for(const y of[.55,1])if(b.town.ray([b.x+r[0]*k,b.y+y,b.z+r[2]*k],f,L,false))return false;const g=b.town.floor(b.x+f[0]*L,b.z+f[2]*L,b.y+.6);return!g.water&&!(g.depth>.5)&&b.y-g.y<.7}
 /* ---- 每一格 ---- */
 update(dt,k){
  const b=this.bear,e=this.bird,D=b.drive,E=BEAR.events;this.t+=dt;if(k.up||k.down)e.aimPitch=clamp(e.aimPitch+((k.up?1:0)-(k.down?1:0))*1.4*dt,-1.35,1.25);
  const Y=e.aimYaw,F=[-sin(Y),cos(Y)],L=[cos(Y),sin(Y)],iz=(k.w?1:0)-(k.s?1:0),ix=(k.a?1:0)-(k.d?1:0),any=!!(ix||iz),view=-Y;let dir=any?atan2(F[0]*iz+L[0]*ix,F[1]*iz+L[1]*ix):null;
  // 快跑時按 S:先煞車,慢下來才轉身
  if(this.rise){if(!k.jump||b.act)this.rise=false;else if(b.v<1.2){this.rise=false;b.start('RearUp',{keep:true})}} // 跑動中按住 Space:先煞停再站起來
  // 目標還太遠:繼續衝,到撲得到的距離才起跳(對方在跑就再追近一點)
  if(this.pounce&&dt>0){const u=this.pounce,q=this.game.pick(b,8,.5),v=q?(u.d-q.d)/dt:0;if(b.act||b.v<2.6||b.limp)this.pounce=null;else if(!q||this.t>u.till||q.d+clamp(b.v-v,0,4.5)*.5<4.05){this.pounce=null;if(this.room(3.4))b.start('RushAttack',{target:q?.p})}else u.d=q.d}
  const bk=this.fp&&iz<0&&!this.rise&&!b.act&&!b.grip;D.back=bk&&b.v<.25;if(bk)dir=b.v<.25?wrap(dir+PI):view; // 第一人稱按 S 是倒退走,身體一直朝著你看的方向
  const back=(bk?b.v>=.25:iz<0&&!ix)||!!this.rise;if(back&&b.v>1.1)this.stop=true;else if(!back||b.v<.35)this.stop=false;
  D.hard=!!this.stop;D.go=this.stop?0:D.back?.86:any?(k.shift?E.Charge.speed+.01:E.Walk.speed):0;D.dir=this.stop?null:dir;if(this.rise){D.go=0;D.hard=true;D.dir=null}
  if(!any&&this.fp&&!b.act&&b.v<.3){const w=abs(wrap(view-b.a));if(w>.95||this.facing&&w>.12){D.dir=view;this.facing=true}else this.facing=false}else this.facing=false;
  if(b.act?.clip==='RearUp'&&!k.jump)b.stop();
  // 頭:轉彎時先看要去的方向,平常看準星的方向
  const vy=wrap(view-b.a),err=D.dir!=null?wrap(D.dir-b.a):0,turn=smooth(.12,.5,abs(err)),yaw=mix(abs(vy)>2.3?0:vy,clamp(err,-1.2,1.2),any?max(.45,turn):0);D.look=[yaw,clamp(e.aimPitch*.8,-.7,.6),1];
  b.hold_=!!k.bite;if((b.grip||b.morsel)&&!k.bite)b.unhand();if(b.grip){D.haul=iz;D.veer=ix;D.go=0;D.dir=null;D.hard=false;this.stop=this.rise=false;if(!this.dragged){this.dragged=true;this.note('咬住了！按住右鍵拖著走，左鍵甩頭',3)}}
  b.voice=this.voice?.()||0;if(b.sw&&dt>0&&!b.limp){const n=b.sw.tick(dt,D.go>0,t=>this.note(t),()=>{const s=b.show,e=this.body;e.sound?.event('swish',1,0,this.bird);for(let i=0;i<5;i++)setTimeout(()=>e.fx?.burst('water',[s[0],s[1]+.9,s[2]],16,2.8,[0,1,0],.55),i*160)});if(n)b.hurt(n*2,'游不動，溺水了')}if(this.me&&b.sw)this.me.uni.uSoak.value=b.sw.wet;b.update(dt);if(this.fp&&dt>0)this.paws();
  const A=b.act;if(A?.clip==='Sniff'&&A.t>1.5&&!this.smelt){const s=this.game.smell(b);this.smelt=s||{};this.note(s?s.text:'沒聞到什麼特別的',2.6)}
  const mad=A&&/Swipe|Bite|Rush|Maul/.test(A.clip);this.rage=mad||b.grip?7:max(0,(this.rage||0)-dt);b.mood=mad||b.grip?3:A&&/Threat|Stomp|Bluff/.test(A.clip)||this.rage>0?2:b.v>3?2:b.up?1:0;this.world()}
 // 第一人稱出手:把真正的前掌舉到視線前面(只改自己看到的,判定和朋友看到的都不變)
 paws(){const b=this.bear,A=b.act;if(b.limp||!A||!/Swipe|Rush|Maul|Stomp|RearUp/.test(A.clip))return;
  const k=b.profile.scale,t=A.t,e=this.bird,p=e.aimPitch*.7-.05,cp=cos(p),d=[-sin(e.aimYaw)*cp,sin(p),cos(e.aimYaw)*cp],r=[-cos(e.aimYaw),0,-sin(e.aimYaw)],eye=add(b.show,this.K.eye||sub(this.me.eye(b.show,b.q,k),b.show)),L=b.motion.legs.filter(l=>l.front),at=(f,s,u)=>add(add(add(eye,d,f),r,s),UP,u),go=[];
  if(/^Swipe/.test(A.clip)){const i=A.clip==='Swipe_L'?0:1,s=i?1:-1,u=smooth(.4,.74,t),w=smooth(.3,.46,t)*(1-smooth(.76,1,t));go.push([i,at(.62+.16*sin(PI*u),s*mix(.52,-.34,u),mix(-.02,-.24,u)),w])}
  else if(A.clip==='RushAttack'){const w=smooth(.7,.95,t)*(1-smooth(1.22,1.5,t)),u=smooth(.95,1.2,t);for(const i of[0,1])go.push([i,at(.66,(i?1:-1)*.26,mix(.02,-.42,u)),w])}
  else if(A.clip==='Stomp'){const w=smooth(.12,.36,t)*(1-smooth(.72,.95,t)),u=smooth(.4,.62,t);for(const i of[0,1])go.push([i,at(.62,(i?1:-1)*.24,mix(-.06,-.6,u)),w])}
  else for(const i of[0,1]){const h=this.me.where(L[i],b.show,b.q,k)[1]-b.show[1],w=smooth(.3,.75,h);go.push([i,at(.6,(i?1:-1)*.27,A.clip==='RearUp'?-.4:mix(-.62,-.1,smooth(.3,1.1,h))),w])}
  let any=false;for(const[i,to,w]of go)if(w>.01){any=true;this.me.paw(L[i],to,b.show,b.q,k,w)}if(any)b.motion.body.commit()}
 pose(){const b=this.bear;if(b&&this.on)b.update(0)}
 world(){const b=this.bear,e=this.bird;e.x=b.p[0];e.y=b.p[1]+.6;e.z=b.p[2];e.v=[...this.v];e.speed=hypot(...e.v)}
 /* ---- 鏡頭 ---- 跟在後面,跑得越快退得越遠;重的東西鏡頭也慢一點 */
 // 咬著的東西甩到眼前時,眼睛往後上方讓開一點,畫面才不會切進別人的身體裡
 over(F,d,dt,held){const b=this.bear,K=this.K,l=hypot(d[0],d[2])||1,u=[-d[0]/l*.4,.917,-d[2]/l*.4];let need=0;if(held){const X=b.grip?.p.r?.doll,L=X?X.x.map((x,i)=>[x,.15+X.r[i]+(i>2&&i<6?.09:.03)]):(b.E.harm?.()?.limbs?.held(b.ref)?.X||[]).map(x=>[x,.34]);for(const[x,R]of L){const v=sub(x,F),t=v[0]*u[0]+v[1]*u[1]+v[2]*u[2],q=R*R-(v[0]*v[0]+v[1]*v[1]+v[2]*v[2]-t*t);if(q>0)need=max(need,t+Math.sqrt(q))}}K.lift=damp(K.lift||0,min(need,.42),need>(K.lift||0)?38:4,dt);return K.lift>.002?F.map((v,i)=>v+u[i]*K.lift):F}
 camera(dt,cam,zoom,view,calm){
  const K=this.K,b=this.bear,e=this.bird,T=this.town,FP=window.FirstPerson,fp=this.fp&&!b.limp,sp=abs(b.v),fast=smooth(3,6.4,sp),quick=this.fp?60:16;K.t+=dt;K.yaw+=wrap(e.aimYaw-K.yaw)*(1-exp(-quick*dt));K.pit=damp(K.pit,b.limp&&!this.fp?clamp(e.aimPitch,-.6,-.2):e.aimPitch,quick,dt);
  // 咬著人的時候鏡頭轉到側面,不然人整個被熊的身體擋住;放開就轉回來
  const held=!b.limp&&(b.grip||b.morsel);if(held&&!K.sd){let s=[1,-1].map(s=>{const a=K.yaw+s*SIDE,q=T.ray([b.mid[0],b.mid[1]+.4,b.mid[2]],[sin(a)*.95,.3,-cos(a)*.95],6,false);return q?q.t:6});K.sd=s[1]>s[0]+.4?-1:1}K.sw=damp(K.sw||0,held?1:0,held?2.6:3.4,dt);if(K.sw<.004&&!held){K.sw=0;K.sd=0}const sw=smooth(0,1,K.sw),yaw=K.yaw+(this.fp?0:sw*(K.sd||0)*SIDE),pit=clamp(K.pit-(this.fp?.62:.14)*sw,-1.35,1.35);
  const d=[-sin(yaw)*cos(pit),sin(pit),cos(yaw)*cos(pit)],n=(a,q)=>sin(K.t*a+q)*sin(K.t*a*.37+q*2),shake=calm?0:(b.kick||0)*.085+fast*.006;cam.up.set(0,1,0);let F,fov,nr=.12;
  if(fp){ // 眼睛放在真正的兩眼中間,自己的頭只留口鼻前端
   const eye=this.me.eye(b.show,b.q,b.profile.scale),rel=sub(eye,b.show),run=smooth(2,5,sp);K.eye=K.eye&&len(sub(rel,K.eye))<1.4?rel.map((v,i)=>damp(K.eye[i],v,i===1?mix(22,11,run):26,dt)):rel;F=add(b.show,K.eye);F[0]+=n(31,1)*shake*.5;F[1]+=n(37,2)*shake*.5;F=this.over(F,d,dt,held);F=FP.clear(T,add(b.show,UP,.95),F,.09);fov=[70+10*fast,4]}
  else{K.eye=null;const c=[b.mid[0],b.limp?b.mid[1]+.25:mix(b.show[1]+1.05-.35*sw,b.show[1]+1.65,b.up?1:0),b.mid[2]];if(sw>0){const q=b.facing;c[0]+=q[0]*.75*sw;c[2]+=q[2]*.75*sw}if(!K.f||len(sub(c,K.f))>6)K.f=[...c];const lead=b.facing.map(q=>q*b.v*dt);K.f=K.f.map((v,i)=>damp(v+(b.limp?0:lead[i]),c[i],i===1?5:9,dt));
   K.dist=damp(K.dist,b.limp?5:4.3+.24*sp+(b.up?.5:0),2.2,dt);const rt=[-cos(yaw),0,-sin(yaw)],up=[rt[1]*d[2]-rt[2]*d[1],rt[2]*d[0]-rt[0]*d[2],rt[0]*d[1]-rt[1]*d[0]],D=K.dist*zoom,off=add(d.map(v=>-v*D),up,D*.13),L=len(off),u=off.map(v=>v/L),q=T.ray(K.f,u,L+.2,false),seen=q?max(.9,q.t-.2):L;K.open=seen<K.open?damp(K.open,seen,24,dt):damp(K.open,seen,3,dt);if(!q&&K.open>L*.97)K.open=L;F=add(K.f,u,min(L,K.open));F[0]+=n(29,1)*shake*D*.22;F[1]+=n(33,2)*shake*D*.22;const g=T.floor(F[0],F[2],F[1]+.1);F[1]=max(F[1],g.y+.2);fov=[56+(calm?3:11)*fast,3]}
  F=FP.glide(K,fp?'eye':'back',F,b.limp?b.mid:b.show,dt,b.limp?.5:.35,!!b.limp);const inside=FP.inside(K,fp,this.fp);if(K.slide)F=FP.clear(T,add(b.show,UP,.95),F,.09);
  if(this.on){b.group.visible=true;const v=FP.veil(K,fp),w=max(v,fp?this.me.fade(b.q,d):.86*(1-FP.smooth(1.15,1.95,K.open)));this.me.set(inside||(fp?w:v)>0?1:0,w)} /* 第三人稱背後就是牆、鏡頭被擠到身上時,身體變透明 */if(fp)nr=FP.near(T,F,b.grip?null:this.people?.(),.04);
  cam.position.set(...F);cam.lookAt(F[0]+d[0],F[1]+d[1],F[2]+d[2]);K.fov=damp(K.fov,fov[0],fov[1],dt);if(abs(cam.fov-K.fov)>.02||abs(cam.near-nr)>.002){cam.fov=K.fov;cam.near=nr;cam.updateProjectionMatrix()}
  view.x=b.p[0]+d[0]*26;view.z=b.p[2]+d[2]*26;view.dist=40;return 66}
 tip(){const b=this.bear,A=b.act;if(b.limp||b.dead)return'';if(b.grip)return'S 往後拖　W 往前　A D 轉　左鍵 甩　放開右鍵 鬆口';if(b.morsel)return'放開右鍵 鬆口';if(b.up)return'放開 Space 放下前腳';if(b.blown)return'喘氣中，慢慢走恢復體力';if(this.t%.4<.03||this.near===undefined){const q=this.game.pick(b,2.35,.95,q=>q.down&&q.kind==='man');this.near=!!q}if(this.t%.12<.03){const q=this.game.pick(b,2.6,.8),a=this.aiming(q);this.aimed=a?PART[a.part]:null}if(this.near&&b.v<2)return`左鍵 低位壓制　右鍵 咬${this.aimed||''}（按住拖）`;if(this.aimed&&b.v<2.6)return`左鍵 揮掌　右鍵 咬${this.aimed}（按住拖，移動準星換部位）`;if(b.v>2.6)return this.t<60||b.v>5?'左鍵 衝鋒撲擊　S 煞車':'';return this.t<26&&!A?'WASD 走　Shift 跑　左鍵 揮掌　右鍵 咬　E 嗅聞　Space 站起來看　X 威嚇　C 跺地　Z 佯攻':''}
 pack(time,idle){return this.bear.pack(time,idle)}
};
})();
