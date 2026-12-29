/* 老鷹抓獵物。
   準星對著獵物按 E:自己修正方向衝過去,用爪子抓。獵物越重,掙扎越厲害、飛起來越吃力:
   小麻雀(28 公克)抓了就走;鴿子(340 公克)會拍翅膀掙扎一下;貓(3 到 5 公斤,跟老鷹差不多重)會拼命扭、反抓,抓不緊就被掙脫,也飛不太高;
   成人提不起來:點一下 E 是俯衝抓傷就飛走,按住 E 是抓著不放,會被甩開。
   抓著的時候按住 E 抓緊(花體力,獵物也會流血、慢慢沒力氣),X 放開,在地上按 E 吃。傷口和流血在 town/harm.js。 */
(function(){'use strict';
const R=window.RAPTOR,PET=window.PET,P=R.Player.prototype,{Q,math:{clamp,mix,smooth,wrap,damp}}=PET,{sin,cos,hypot,abs,min,max,atan2,asin,acos,PI,round}=Math,UP=[0,1,0];
const add=(a,b,k=1)=>[a[0]+b[0]*k,a[1]+b[1]*k,a[2]+b[2]*k],sub=(a,b)=>[a[0]-b[0],a[1]-b[1],a[2]-b[2]],dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2],rnd=(a=1,b=0)=>b+(a-b)*Math.random();
const HOLD={bird:.36,cat:.46,man:.5},weigh=m=>m<1?round(m*1000)+' 公克':(m<20?m.toFixed(1):round(m))+' 公斤';
// 掙扎的程度:跟獵物的體重和老鷹體重的比例有關
const wild=(m,M)=>clamp((m/M)**.6,.03,1.3);
P.feel=function(m){const r=m/this.profile.flight.mass;return r<.02?'抓了就走':r<.2?'會掙扎一下':r<1.5?'很重，會拼命掙扎':'提不起來'};
/* ---- 準星附近的獵物。人還會看準星指著哪個部位 ---- */
P.quarry=function(cam){const H=this.harm;this.mark_=null;if(!H||this.grip||this.strike)return null;const d=this.view,o=[cam.position.x,cam.position.y,cam.position.z],x=this.f.x;let best=null,sc=.16;
 for(const q of H.prey(x[0]+d[0]*24,x[2]+d[2]*24,38)){const e=sub([q.x,q.y,q.z],o),l=hypot(...e),t=dot(e,d)/l;if(t<.9||l<3||dot(sub([q.x,q.y,q.z],x),d)<1)continue;const k=acos(min(1,t))-(q.kind==='man'?.8:q.kind==='cat'?.2:0)/l+l*.0007;if(k<sc){sc=k;best=q}}
 if(!best)return null;if(best.kind==='man'){let s=9;for(const n of this.people.PARTS){const w=this.people.partAt(best.ref,n),e=sub(w,o),l=hypot(...e),k=acos(min(1,dot(e,d)/l));if(k<s){s=k;best.part=n;[best.x,best.y,best.z]=w}}}
 const e=sub([best.x,best.y,best.z],x),l=hypot(...e),h=this.cast(x,e.map(v=>v/l),l-.5,false);if(h)return null;
 best.title=best.name;best.name=best.kind==='man'?`E 抓${best.name}的${H.PART[best.part]}　${weigh(best.m)}，${this.feel(best.m)}`:`E 抓${best.name}　${weigh(best.m)}，${this.feel(best.m)}`;this.mark_=best;this.markAt=this.t;return best};
/* ---- 按鍵 ---- 回傳 true 表示處理掉了 */
P.hunting=function(code){const g=this.grip,m=this.mode;
 if(code==='KeyX'){if(g)this.loose(false);return true}
 if(g){if(g.kind==='man'){this.rip();return true}if(m==='ground'){if(g.kind==='bird'||g.dead||g.e<.12)this.feed();else this.note('先按住 E 抓緊，等牠沒力氣')}return true}
 if(m==='air'&&!this.goal){const q=this.mark_&&this.t-this.markAt<.5?this.mark_:null;this.strike={t:0,q};this.sound.event('whoosh',.5,0,this.ear);return true}
 if(m==='ground'){const f=this.facing,p=this.p,q=this.harm.prey(p[0]+f[0]*.7,p[2]+f[2]*.7,1).filter(q=>q.kind!=='man'||q.ref).sort((a,b)=>hypot(a.x-p[0],a.z-p[2])-hypot(b.x-p[0],b.z-p[2]))[0];if(q&&hypot(q.x-p[0]-f[0]*.5,q.z-p[2]-f[2]*.5)<.95){if(q.kind==='man'){const F=[p[0]+f[0]*.4,.6,p[2]+f[2]*.4];this.harm.person(q.ref,{w:F,d:.05,h:.25,v:f.map(v=>v*3)});return true}this.seize(q,this.harm.at(q)||{p:[q.x,q.y,q.z],v:[0,0,0]});return true}}
 return false};
/* ---- 俯衝抓取:這一小步怎麼修正 ---- */
P.swoop=function(h,c){const f=this.f,g=this.grip,s=this.strike;f.cargo=g&&g.kind!=='man'?g.m*.55:0; // 真的照 4 公斤算會完全飛不動,算一半多一點
 if(this.pull>0){this.pull-=h;if(!this.goal){c.pitch=max(c.pitch,.3);c.tuck=[0,0]}if(!this.burst)this.beat()}
 if(g?.jolt){for(let i=0;i<3;i++){f.w[i]+=g.jolt[i]*h;f.v[i]+=g.push[i]*h}}
 if(!s)return;s.t+=h;c.legs=1;const q=s.q,T=q&&this.harm.at(q);if(!q||!T){if(q||s.t>1.2){this.strike=null;if(q)this.note('牠跑掉了')}else if(s.t>.12&&(s.look=(s.look||0)-h)<0){s.look=.03;const p=add(f.x,this.reach_());for(const n of this.harm.prey(p[0],p[2],1.2)){const w=this.harm.at(n);if(w&&hypot(...sub(w.p,p))<HOLD[n.kind]+.12){this.seize(n,w);return}}}return}
 const D=sub(T.p,add(f.x,this.reach_())),l=hypot(...D),rv=sub(f.v,T.v),v2=max(1,dot(rv,rv)),tau=dot(D,rv)/v2;if(l<HOLD[q.kind]){this.seize(q,T);return}
 if(l<9)s.near=true;if(s.t>7||s.near&&tau<0||tau<-.4){this.strike=null;this.pull=.8;this.note('沒抓到');return}
 // 往「到達時獵物會在的地方」飛;最後 1.6 秒直接修正身體的軌跡,修正的力道有上限
 const lead=add(D,T.v,clamp(tau,0,1.5));c.yaw=atan2(lead[0],lead[2]);c.pitch=clamp(atan2(lead[1],hypot(lead[0],lead[2])),-1.2,.5);c.tuck=l>7?[.4,.4]:[0,0];c.raise=[0,0];c.brake=0;s.on=true; // 半收翅俯衝,翅膀才不會刮到旁邊的房子
 if(tau>.015&&tau<1.6){const Z=add(D,rv,-tau),k=3/(tau*tau+.01),A=Z.map(z=>z*k),a=hypot(...A),lim=min(1,34/(a||1));for(let i=0;i<3;i++)f.v[i]+=A[i]*lim*h}};
P.reach_=function(){return this.clawOff||[0,-.42,0]};
// 抓到的那一刻拉平:往下衝的力道轉成往前,身體抬平,不會一頭栽到地上
P.level_=function(up,keep=1){const f=this.f,s=hypot(...f.v)*keep,h=hypot(f.v[0],f.v[2])||1,k=Math.sqrt(max(.1,s*s-up*up))/h,a=atan2(f.v[0],f.v[2]);f.v=[f.v[0]*k,up,f.v[2]*k];this.join(.3);f.q=Q.mul(Q.axis(0,1,0,a),Q.axis(1,0,0,-.16));f.w=[0,0,0];f.ad=f.ai=0;f.al0=undefined;f.stall=0;f.cmd.bank=0;this.v=[...f.v];this.airT=max(this.airT,1)};
/* ---- 抓到了 ---- */
P.seize=function(q,T){const f=this.f,name=q.title||q.name,air=this.mode==='air',v=air?[...f.v]:this.facing.map(x=>x*this.speed),rv=sub(v,T.v),sp=hypot(...rv),H=this.harm,M=this.profile.flight.mass;this.strike=null;this.pull=air?1.3:0;this.K.kick=max(this.K.kick,clamp(q.m/6,.1,.9));
 if(q.kind==='bird'){let b=q.ref,friend=null;if(q.mate){this.net.seize(b.id);friend=name;b=this.flock.ghost()}else{this.flock.catch_(b,T.p,'me');if(this.sync?.follow)this.net?.tell({e:'snatch',b:b.i},this.sync.lead)}
  this.grip={kind:'bird',b,friend,m:q.m,name,t:0,e:1,hold:1,amp:0,on:true,bt:.5,wild:wild(q.m,M)};this.fx.burst('blood',T.p,3,.5);this.sound.event('step',1,0,this.ear);this.note(friend?`抓到${friend}了！`:`抓到${name}了`);if(air)this.level_(1.6);return}
 if(q.kind==='cat'){const c=q.ref,D=H.hold(c);if(air)this.level_(1.5,M/(M+q.m*.4));D.own=hypot(...sub(D.x[2],D.x[1]));D.t0=0;this.grip={kind:'cat',c,D,m:q.m,name:c.name,t:0,e:1,hold:1,amp:0,on:true,bt:.7,wild:wild(q.m,M)};D.pin=(x,u)=>this.pins(D,x,u);H.cut(-1-c.id,{v:[0,.1,-.02],n:UP,d:clamp(.07+sp*.003,.07,.16),f:.01});H.spray(T.p,v,.35);H.cry(T.p,'meow');H.cry(T.p,'rake',.7);this.people.gather({x:c.x,z:c.z},[c.x,.4,c.z].map(v=>+v.toFixed(2)),12,'hunt');this.note(`抓到${c.name}了！按住 E 抓緊`);return}
 const p=q.ref,n=q.part||'chest';if(this.key_&&!p.rider&&air||sp<11&&air){this.latch(p,T,v,q);return}
 const d=clamp(.05+.0105*(sp-5),.06,.5);if(H.person(p,{part:n,d,h:clamp(.25+.03*(sp-5),.3,1.15),f:clamp(.01+sp*.0009,0,.05),v,knock:sp>25&&n!=='armL'&&n!=='armR'})&&!H.of(p)?.said?.[n])this.note(`抓傷${H.label(p)}的${H.PART[n]}`);
 if(air)this.level_(3,.86)};
/* ---- 抓著人:提不起來,會被甩開 ---- */
P.latch=function(p,T,v,q){const F=this.people.frame(p),d=sub(this.f.x,[p.x,this.f.x[1],p.z]),g=this.people.grab(p,wrap(atan2(d[0],d[2])-p.a),.44,v,true);g.heavy=1.12;g.grip=.95;if(p.r)p.r.vigor*=clamp(q.m/62,.8,1.3);this.grip={kind:'man',g,p,m:q.m,name:q.title||q.name,t:0,ripT:.25};this.join(.18);this.mode='latch';this.burst=null;this.goal=null;this.pull=0;this.flapC=.32;this.harm.person(p,{th:g.th,y:.4,d:.07,h:.3,f:.006,v});this.note(`抓住${q.title||q.name}了，${weigh(q.m)}提不起來。連按 E 抓傷他`)};
P.rip=function(){const g=this.grip;if(!g||g.ripT>0)return;g.ripT=.42;this.jab=.3;const y=clamp(g.g.y+rnd(.35,-.2),.05,.8);this.harm.person(g.p,{th:g.g.th+rnd(.6,-.6),y,d:.065,h:.24,f:.004,v:g.g.n.map(v=>v*2)});this.beatNoise(.5)};
P.latchStep=function(h){const G=this.grip,g=G?.g,f=this.f;if(!g){this.mode='air';return}G.t+=h;G.ripT-=h;this.jab=max(0,(this.jab||0)-h);f.stamina=max(0,f.stamina-.055*h);this.flapC+=h*1.25;if(this.flapC>1.46)this.flapC-=1.14;this.beating(this.motion.beat('PowerBurst',this.flapC));
 if(g.lost||!g.ped.r||g.ped.r.g!==g){const v=g.lost?.v||[0,1,0];this.grip=null;this.spring([v[0]*1.2+g.n[0]*2,max(v[1],0)+3.4,v[2]*1.2+g.n[2]*2]);this.note('被甩開了');this.fx.burst('feather',this.p,8,1.6);return}
 if(f.stamina<=0){this.note('沒力氣抓了');this.loose(false);return}
 this.people.place(g);const n=g.n;this.a=atan2(-n[0],-n[2]);this.v=[...g.vel];this.speed=0;this.p=add(add(g.p,n,.16),UP,-.06)};
// 離開人身上,回到飛行
P.spring=function(v){const f=this.f,st=f.stamina,a0=hypot(v[0],v[2])>.5?atan2(v[0],v[2]):this.a+PI;let a=a0,far=-1;for(const b of[0,.6,-.6,1.2,-1.2,1.9,-1.9,2.6]){const d=[sin(a0+b),0,cos(a0+b)],l=this.clear(d,12,this.p,[.3,.9],.7)-abs(b);if(l>far+.5){far=l;a=a0+b}}v=[sin(a)*9.5,max(v[1],4.2),cos(a)*9.5];this.a=wrap(a);this.bird.aimYaw=-this.a;this.bird.aimPitch=max(this.bird.aimPitch,.05);this.join(.3);f.reset(add(this.p,Q.rot(Q.axis(0,1,0,this.a),this.profile.center)),v,this.a,.15);f.stamina=st;this.v=[...v];this.last=[...f.x];this.mode='air';this.free=true;this.airT=1;this.pull=1;this.goal=null;this.burst=null;this.beat()};
/* ---- 放開 ---- why:掙脫、摔倒之類;quiet 不顯示訊息 */
P.loose=function(quiet,why){const g=this.grip;if(!g)return;this.grip=null;this.meal=null;if(this.f)this.f.cargo=0;const at=this.claws||add(this.p,UP,.1),v=this.flying?[...this.v]:[0,0,0];
 if(g.kind==='man'){if(g.g.ped.r?.g===g.g)this.people.release(g.g,[0,1,0]);if(this.mode==='latch')this.spring([g.g.n[0]*3,3.6,g.g.n[2]*3]);return}
 if(g.kind==='bird'){if(g.friend||g.b.ghost)return;if(g.dead){(this.lost_=this.lost_||[]).push({b:g.b,p:[...at],v:v.map(q=>q*.9),q:this.showQ||[0,0,0,1],t:0});return}this.flock.free(g.b,at);this.fx.burst('feather',at,4,.8);if(!quiet)this.note(why||g.name+'飛走了');return}
 g.D.pin=null;g.D.vel=v;g.D.down=g.D.rest=g.D.ht=0;g.D.pain=0;if(!quiet)this.note(why||'放開'+g.name)};
/* ---- 每一格:獵物的掙扎 ---- */
P.haul=function(dt){const g=this.grip,f=this.f;if(this.lost_)for(let i=this.lost_.length;i--;){const o=this.lost_[i];o.t+=dt;o.v[1]-=9.8*dt;for(let j=0;j<3;j++)o.p[j]+=o.v[j]*dt;const y=this.town.floor(o.p[0],o.p[2],o.p[1]+.3).y+.03;if(o.p[1]<y){o.p[1]=y;o.v=[0,0,0]}if(o.t>25){this.flock.finish(o.b);this.lost_.splice(i,1)}}
 if(!g||g.kind==='man'||dt<=0)return;g.t+=dt;const small=g.kind==='bird',V=small?null:this.harm.of(g.c);if(V?.dead&&!g.dead){g.dead=true;this.note(g.name+'不動了')}
 // 掙扎是一陣一陣的:沒力氣以後,停得比動得久
 if((g.bt-=dt)<0){g.on=!g.on;g.bt=g.on?rnd(1.1,.5)*(.5+g.e*.5):rnd(.6,.2)+(1-g.e)*1.6}const want=g.dead||g.e<=.02?0:(g.on?1:.12)*g.wild*mix(.25,1,g.e);g.amp=damp(g.amp,want,9,dt);
 const tight=this.key_&&f.stamina>.03&&!this.meal;if(tight){f.stamina=max(0,f.stamina-(small?.008:.045)*dt);if(!small&&(g.nip=(g.nip||.4)-dt)<0){g.nip=.7;this.harm.cut(-1-g.c.id,{v:[rnd(.05,-.05),.09,rnd(.06,-.08)],n:UP,d:.035,f:.002})}}
 g.e=max(0,g.e-dt*(small?.32+(tight?.5:0):.022+(V?V.q*3.2:0)+(tight?.028:0)));if(small&&!g.dead&&g.e<=0){g.dead=true;if(!g.friend)this.note(g.name+'不動了')}
 g.hold=clamp(g.hold+dt*((tight?.4:.04)-.33*g.amp));
 const t=g.t,a=g.amp;g.jolt=this.flying?[5.5*a*sin(t*13),2.6*a*sin(t*7.1+1),9*a*sin(t*10.3+2)]:[0,0,0];g.push=this.flying?[7*a*sin(t*8.3),4.5*a*sin(t*11.7+1)-1.4*a,7*a*sin(t*6.1+2)]:[0,0,0];
 if(!small&&a>.3){if((g.cry=(g.cry||.6)-dt)<0){g.cry=rnd(2.2,1);this.harm.cry(this.claws||this.p,'meow',a)}if((g.back=(g.back||1)-dt)<0){g.back=rnd(1.1,.6);this.hurt(1.2+2.6*a,`被${g.name}抓傷`);this.fx.burst('feather',this.claws||this.p,2,.7)}} // 貓會反抓
 if(g.hold<=0){this.K.kick=.5;this.loose(false,g.name+'掙脫了！');return}
 if(this.meal)this.dine(dt)};
/* ---- 吃 ---- */
P.feed=function(){if(this.meal)return;this.meal={t:0};this.speed=0;this.note('吃'+this.grip.name)};
P.dine=function(dt){const m=this.meal,g=this.grip;if(this.mode!=='ground'||this.in.any||this.go){this.meal=null;return}const t0=m.t;m.t+=dt;const T=1.15,k=m.t%T;if((t0%T)<.5&&k>=.5){const at=this.claws||this.p;this.fx.burst(g.kind==='bird'?'feather':'fur',at,g.kind==='bird'?4:3,.7);this.fx.burst('blood',at,2,.4);this.sound.event('rustle',.4,0,this.ear)}this.hp=min(this.s.hp,this.hp+5*dt);
 if(g.kind==='bird'){g.b.left=max(0,1-m.t/(g.m>.1?9:5));if(g.b.left<=0){this.flock.finish(g.b);this.grip=null;this.meal=null;this.note('吃飽了')}}else if(m.t>10){this.meal=null;this.note('吃飽了');this.loose(true)}};
P.pecking=function(){const m=this.meal;if(m){const k=(m.t%1.15)/1.15;return smooth(0,.3,k)*smooth(1,.62,k)*.9+.1}return this.jab>0?.8*sin(PI*this.jab/.3):0};
/* ---- 爪子在哪裡,獵物就在哪裡 ---- */
P.clutch=function(dt){const B=this.motion.body,id=this.model.id,k=this.profile.scale,w=n=>add(this.showP,Q.rot(this.showQ,B.pos(id['Talons.'+n])),k),a=w('L'),b=w('R'),c=a.map((v,i)=>(v+b[i])/2);this.claws0=this.claws||c;this.claws=c;if(this.mode==='air'&&dt>0){const o=sub(c,this.mid);this.clawOff=(this.clawOff||o).map((v,i)=>damp(v,o[i],12,dt))}
 const g=this.grip;if(g?.kind==='cat'){if(dt>0)this.harm.limp(g.c,g.D,dt,g.amp)}};
// 貓被抓著背:胸口和脊椎兩點跟著爪子,其他部位自己晃
P.pins=function(D,x,u){const f=[sin(this.a),0,cos(this.a)],m=[0,1,2].map(i=>mix(this.claws0[i],this.claws[i],u)),fl=this.flying,y=fl?m[1]-.07:max(m[1]-.03,this.p[1]+.085),q=add([m[0],y,m[2]],f,fl?.05:.16),s=D.x===x&&D.t<.18?smooth(0,.18,D.t):1,d=D.own;for(const[i,o]of[[2,.5],[1,-.5]])for(let j=0;j<3;j++)x[i][j]=mix(x[i][j],q[j]+f[j]*d*o,s)};
// 給畫面用:爪子裡的小鳥
P.held_=function(){const o=[],g=this.grip;if(g?.kind==='bird'&&this.on&&this.claws){const a=g.amp/g.wild||0,j=a>.2&&!g.dead,q=Q.mul(Q.axis(0,1,0,this.a),Q.mul(Q.axis(1,0,0,.25*a*sin(g.t*31)),Q.axis(0,0,1,.4*a*sin(g.t*23))));o.push({p:add(this.claws,UP,g.m>.1?-.045:-.02),q,left:g.b.left??1,s:g.b.s||1,k:g.b.kind||0,pose:j?3+(g.t*17|0)%6:undefined})}for(const l of this.lost_||[])o.push({p:l.p,q:l.q,left:1,s:l.b.s,k:l.b.kind});return o};
/* ---- 連線:爪子裡的東西接在老鷹的封包後面 ---- 1 小鳥、2 貓、3 抓著的人 */
const N=44,L0=R.LIMP*3,SIZE={1:11,2:88,3:27},r=sub;
P.freight=function(p){const g=this.grip;if(g?.kind==='bird'){const h=this.held_()[0];return h?[1,g.b.i??-1,h.left,h.pose??-1,...r(h.p,p),...h.q]:[]}if(g?.kind==='man'){const w=this.people.wearing(g.g);return w?[3,...w]:[]}
 const D=g?.kind==='cat'?{c:g.c,D:g.D}:this.harm?.dolls.find(d=>d.D.mine&&!d.D.still);if(!D)return[];const V=this.harm.of(D.c);return[2,D.c.id,V?.L||0,V?.dead||V?.L>this.harm.FAINT?1:0,0,0,0,...D.D.x.flatMap(a=>r(a,p))]};
R.split=f=>{for(const b of[N,N+L0])for(const t of[1,2,3])if(f.length===b+SIZE[t]&&f[b]===t){const o=f.slice(0,b);o.cargo=f.slice(b);return o}return f};
const was=R.isEagle;R.isEagle=f=>was(f)||f.length>N&&f[1]>=200&&was(R.split(f));
// 朋友的老鷹:爪子裡的東西擺到對的位置。回傳小鳥
R.cargo=(a,b,u,p,harm,flock,id)=>{const x=b.cargo||a.cargo,y=a.cargo&&b.cargo&&a.cargo[0]===b.cargo[0]&&a.cargo[1]===b.cargo[1]?a.cargo:x;if(!x)return null;const n=i=>mix(y[i],x[i],u);if(x[0]===1){const o=flock?.list[x[1]];return{p:[p[0]+n(4),p[1]+n(5),p[2]+n(6)],q:[...x.slice(7,11)],left:x[2],s:o?.s||1,k:o?.kind||0,pose:x[3]>=0&&x[3]<9?x[3]|0:undefined}}
 if(x[0]===2&&harm){const pts=[];for(let i=0;i<27;i++)pts.push([0,1,2].map(j=>p[j]+n(7+i*3+j)));harm.show(x[1],p,pts,!!x[3],x[2],id)}return null};
/* ---- 提示 ---- */
P.huntTip=function(){const g=this.grip;if(!g)return this.strike?'伸爪…':'';if(g.kind==='man')return'E 抓傷他　Space 放開飛走';const bar=v=>'▮'.repeat(round(v*5))+'▯'.repeat(5-round(v*5));if(this.meal)return'吃東西中，移動就停下';if(g.kind==='bird'||g.dead)return(this.mode==='ground'?'E 吃掉　':'找地方降落再吃　')+'X 放開';return`${g.name} 掙扎 ${bar(clamp(g.amp/1.1))}　抓力 ${bar(g.hold)}　按住 E 抓緊　X 放開`};
})();
