/* 貓抓小鳥:小鎮的貓自己會抓(Brain),玩家操作的貓也會(Player)。動作是自己做的四段:扭屁股、按住咬住、趴著吃、洗臉。
   小鳥在哪裡、抓不抓得到,由 town/birds.js 決定;這裡只管貓怎麼靠近、什麼時候撲、叼去哪裡吃。 */
(function(){'use strict';
const PET=window.PET,{Q,Brain,Player,math:{clamp,mix,smooth,wrap,damp}}=PET,{sin,cos,hypot,max,min,abs,atan2,PI}=Math,R=(a=1,b=0)=>b+(a-b)*Math.random(),add=(a,b,k=1)=>[a[0]+b[0]*k,a[1]+b[1]*k,a[2]+b[2]*k];
/* ---- 獵物現在在哪裡、朝哪裡:嘴巴裡,或按在兩隻前腳中間 ---- */
const point=(c,v)=>{const m=c.group.matrix.elements;return[m[0]*v[0]+m[4]*v[1]+m[8]*v[2]+m[12],m[1]*v[0]+m[5]*v[1]+m[9]*v[2]+m[13],m[2]*v[0]+m[6]*v[1]+m[10]*v[2]+m[14]]};
PET.mouth=c=>{const M=c.motion,B=M.body,h=M.b.head,r=B.rot(h),back=M.headBack||(M.headBack=(()=>{const p=M.m.pose(),b=B.gr.slice(),g=B.gp.slice(),s=B.gs.slice();B.fk(p);const q=Q.inv(B.rot(h));B.gr.set(b);B.gp.set(g);B.gs.set(s);return q})());return{p:point(c,add(B.pos(h),Q.rot(r,M.p.prey.mouth))),q:Q.mul(M.q||[0,0,0,1],Q.mul(r,back))}};
PET.preyAt=c=>{
 const M=c.motion,P=M.p.prey;if(!P||!M.q||!c.group.visible)return null;const s=M.state,B=M.body;
 if(c.fresh){const a=B.pos(M.legs[0].paw),b=B.pos(M.legs[1].paw);return{p:point(c,[(a[0]+b[0])/2,(a[1]+b[1])/2-.02,(a[2]+b[2])/2+.06]),q:Q.mul(M.q,Q.mul(Q.axis(0,1,0,.9),Q.axis(0,0,1,1.35))),left:1}} // 還在空中:夾在兩隻前腳中間
 const t=M.top.t,m=PET.mouth(c),side=Q.mul(m.q,Q.mul(Q.axis(0,0,1,.5*PI),Q.axis(0,1,0,PI/2))); // 橫著叼
 let g=0;if(s==='Catch')g=1-smooth(P.bite,P.bite+.05,t);else if(s==='Feast'){g=1;for(const[a,b]of P.tug)g=min(g,1-.45*smooth(a,a+.2,t)*(1-smooth(b-.12,b+.05,t)));g*=smooth(0,.3,M.top.age)}
 if(g<=0)return{p:m.p,q:side,left:c.prey?.left};const G=[...P.ground];if(s==='Feast')G[2]+=.012*sin(t*29)*(t%2.7<.5?1:0);const lie=Q.mul(M.q,Q.mul(Q.axis(0,1,0,.9),Q.axis(0,0,1,1.35)));
 return{p:m.p.map((v,i)=>mix(v,point(c,G)[i],g)),q:Q.slerp(side,lie,g),left:c.prey?.left}};
// 吃:每扯一下飛出幾根羽毛,越吃越小
const munch=(c,dt,rate)=>{const M=c.motion,b=c.prey;if(!b||M.state!=='Feast'||M.top.age<.4)return false;const t=M.top.t,w=c.world;for(const[a]of M.p.prey.tug)if(t>=a+.1&&(c.ate??0)<a+.1){w.feather?.(PET.preyAt(c)?.p,3)}c.ate=t;b.left-=dt*rate;return b.left<=0};
const done=c=>{const b=c.prey;c.prey=null;c.fresh=false;if(b)c.world.prey?.finish(b)};

/* ============ 小鎮的貓 ============ */
// 餓了、而且看得到走得到的小鳥:去抓
Brain.prototype.smell=function(){const c=this.pet,w=c.world,n=this.n;if(!w.prey||c.prey||this.scared>0)return;this.hungry??=R(50,8);if(this.t<this.hungry||!['stroll','observe','sniff','dash','watch','sit'].includes(this.name)||this.M.busy)return;
 const L=w.prey.near(c.x,c.z,9).filter(m=>abs(m.y-c.y)<.35).sort((a,b)=>hypot(a.x-c.x,a.z-c.z)-hypot(b.x-c.x,b.z-c.z));for(const m of L.slice(0,3)){const d=hypot(m.x-c.x,m.z-c.z),f=d>.7?(d-.6)/d:0;if(d<.4||!this.clear(mix(c.x,m.x,f),mix(c.z,m.z,f)))continue;this.start('hunt',m);return}this.hungry=this.t+R(5,2)};
Brain.prototype.hunt=function*(m){
 const c=this.pet,W=c.world,P=W.prey,k=c.scale,id=m.id,t0=this.t;let at=[m.x,m.y,m.z];const see=()=>{const q=P.where(id);if(q)at=[q.x,q.y,q.z];return q},d=()=>hypot(at[0]-c.x,at[2]-c.z),want=.41*k,REACH=1.05*k/.6+want;
 const miss=function*(b){c.stop();b.hungry=b.t+R(45,18);yield()=>c.still;yield*b.stance('Alert');yield R(2.4,1.2);yield*b.stance('Move');yield R(1)};
 const eye=()=>{this.eye=[at[0],at[1]+.05,at[2]];this.glanceT=2;this.focus=null};
 this.excite=.7;yield*this.halt();if(this.M.group==='sit')yield*this.stance('Move');eye();yield R(.7,.2);
 if(d()>3.4){yield*this.stance('Move');c.go(at[0],at[2],.55);yield()=>{if(!see())return true;eye();return d()<3.2||!c.to||!this.ok(c.x+sin(c.a)*.3*k/.6,c.z+cos(c.a)*.3*k/.6)};c.stop();if(!see()){yield*miss(this);return}}
 if(abs(wrap(atan2(at[0]-c.x,at[2]-c.z)-c.a))>.5)yield*this.face(at[0],at[2],.2);
 yield*this.stance('Sneak');P.warn?.(id,c,1);let hold=0,pause=this.t+R(2.4,1);
 while(true){ // 潛行:走一段、停住、再走
  if(!see()||d()>6||this.t-t0>45){yield*miss(this);return}eye();if(d()<REACH&&(d()<REACH*.75||Math.random()<.25))break;
  if(this.t>pause){c.stop();yield R(1.1,.35);pause=this.t+R(2.8,1.2)}
  c.go(at[0],at[2],d()>2?.42:.3);if(!this.ok(c.x+sin(c.a)*.22*k/.6,c.z+cos(c.a)*.22*k/.6)&&d()>.6){if(++hold>6){yield*miss(this);return}}yield .15}
 c.stop();yield()=>c.still;if(abs(wrap(atan2(at[0]-c.x,at[2]-c.z)-c.a))>.12){c.go(at[0],at[2],.2);const t=this.t;yield()=>!see()||abs(wrap(atan2(at[0]-c.x,at[2]-c.z)-c.a))<.1||this.t-t>1.2;c.stop()}
 yield*this.stance('Wiggle');P.warn?.(id,c,2);yield R(1.25,.7);if(!see()){yield*miss(this);return}
 // 撲:落地時獵物剛好在兩隻前腳底下
 const a=atan2(at[0]-c.x,at[2]-c.z),L=clamp(d()-want,.06,REACH),x=c.x+sin(a)*L,z=c.z+cos(a)*L;if(!this.ok(x,z)){yield*miss(this);return}
 c.leap('Pounce',x,z,W.floor(x,z,c.y+.24).y);yield()=>this.M.state==='Pounce'||this.M.goal!=='Pounce';let q=null;yield()=>{const u=this.M.air||0,f=[sin(c.a),cos(c.a)];if(u>.55&&!q){q=P.grab(id,[c.x+f[0]*want,c.y+.06+.2*k*max(0,.9-u),c.z+f[1]*want],.2*k/.6,c);if(q){c.prey=q;c.fresh=true}}return q&&u>=.97||u>=1||this.M.state!=='Pounce'};
 if(!q){W.leaf?.(c.x+sin(c.a)*want,c.y+.05,c.z+cos(c.a)*want);yield()=>this.M.state!=='Pounce';yield*miss(this);return}
 c.fresh=false;c.ate=9;this.M.force('Catch');this.log.push([+this.t.toFixed(1),'抓到']);W.seen?.(c);yield()=>this.M.state!=='Catch';yield*this.feast()};
// 叼到旁邊安靜的地方,趴下來吃完,再坐著洗臉
Brain.prototype.feast=function*(){
 const c=this.pet;this.name='feast';this.eye=null;const p=this.spot(1.4,4.5,c.world.crowd?.(c.x,c.z));if(p)yield*this.walk(p.x,p.z,R(.95,.7));yield*this.halt();if(!c.prey)return;yield*this.stance('Feast');let t=this.t;c.ate=9;const rate=1/R(12,8);yield()=>{const h=this.t-t;t=this.t;return!c.prey||munch(c,h,rate)};
 done(c);this.hungry=this.t+R(190,80);yield R(.6,.2);if(Math.random()<.85){yield*this.stance('Groom');yield R(9,5)}else yield*this.stance('Move');this.rested=10};

/* ============ 玩家的貓 ============ */
// 撲到或跳到小鳥身上
Player.prototype.pounce=function(landed){
 const c=this.cat,k=c.scale,f=this.facing,w=c.world.prey;if(!w||c.prey||this.cool&&!landed)return false;const p=this.p,z=landed?.41*k:.3*k,dive=c.motion.state==='Dive',q=w.snatch([p[0]+f[0]*z,p[1]+(landed?.06:.17),p[2]+f[2]*z],landed?(dive?.25:.16):dive?.22:.15);if(!q)return false;
 c.prey=q;c.fresh=true;c.ate=9;this.note(q.friend?'抓到'+q.friend+'了！':'抓到了！按 E 吃掉');this.sound.event('step',1,0,this.bird);return true};
Player.prototype.bite=function(){const c=this.cat;c.fresh=false;this.speed=0;this.v=[0,0,0];this.act={name:'Catch',t:0,on:false};this.sit=this.low=false;c.motion.force('Catch');c.world.seen?.(c)};
// 每一格:吃的進度、補血
Player.prototype.eating=function(dt){const c=this.cat,b=c.prey;if(!b){this.eatNext=false;return}if(this.limp||this.dead){done(c);return}if(this.eatNext&&!c.fresh&&this.mode==='ground'&&!this.act){this.eatNext=false;this.press('KeyE')}if(this.act?.name!=='Feast')return;if(c.motion.state==='Feast')this.hp=min(100,this.hp+4.5*dt);
 if(munch(c,dt,1/7.5)){done(c);this.meals=(this.meals||0)+1;this.note('吃飽了'+(this.meals>1?`，今天第 ${this.meals} 隻`:''));this.act={name:'Groom',t:0,on:false,max:4.2};c.motion.want('Groom',true)}};
})();
