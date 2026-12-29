/* 把棕熊放進禾雀鎮:一隻住在森林公園的野生棕熊,加上「現在有哪些熊」「打到我怎麼辦」這些和小鎮接起來的部分。
   連線時由運轉小鎮的那台電腦決定牠做什麼,其他人照送來的狀態重播,所以每個人看到的一樣。 */
(function(){'use strict';
const BEAR=window.BEAR,PET=window.PET,{hypot,abs,sin,cos,max,min,atan2,random,PI,round}=Math,clamp=(v,a=0,b=1)=>v<a?a:v>b?b:v;
/* E:{S,scene,town,people,fx,sound,ear,cars,harm(),cats(),me(),mates(),mateBears(),mine()→我的熊或 null,hitMe,tell,lead(),boss(),time(),note,cam,allowed,flying()} */
BEAR.town=function(E){
 const {S,town,people}=E,wild=[],bears=()=>{const o=wild.map(w=>w.now).filter(Boolean),m=E.mine();if(m)o.push(m);for(const q of E.mateBears())o.push(q);return o};
 const seenBy=(c,R)=>{const e=E.ear();return hypot(c[0]-e[0],c[2]-e[2])<R},base={S,town,people,harm:E.harm,fx:E.fx,sound:E.sound,ear:E.ear,cars:E.cars,cats:E.cats,bears,me:E.me,mates:E.mates,hitMe:E.hitMe,tell:E.tell,lead:E.lead,note:E.note,mine:b=>b===E.mine(),seenBy},game=BEAR.world(base);base.boss=E.boss;
 base.strike=(...a)=>game.strike(...a);base.bump=b=>game.bump(b);base.nudge=b=>{if(E.boss()||b===E.mine())game.nudge(b)};
 // 熊自己的提示(「前面是落差」之類)只在是我的熊時顯示
 const body=mine=>({...base,cars:mine?E.cars:E.cars,note:mine?t=>E.note(t):null});
 const A=S.areas.find(a=>a.t==='forest'),home=A&&{x0:A.x0+2,x1:A.x1-2,z0:A.z0+2,z1:A.z1-2,cx:A.cx,cz:A.cz,food:[...town.trunks.filter(t=>t.x>A.x0+4&&t.x<A.x1-4&&t.z>A.z0+4&&t.z<A.z1-4).map(t=>[t.x,t.z]),...S.benches.filter(b=>b.x>A.x0&&b.x<A.x1&&b.z>A.z0&&b.z<A.z1).map(b=>[b.x,b.z])]};
 // 熊感覺得到的東西
 function near(b,R){const o=[],on=q=>abs(q.x-b.x)<R&&abs(q.z-b.z)<R;for(const p of people.out)if(p.st!=='in'&&on(p)){const r=p.r;o.push({key:'m'+p.fi,ref:p,kind:p.kid?'kid':'man',x:p.x,y:0.1,z:p.z,speed:r?.run||p.mv||(r?.kind==='wary'?.6:0),loud:r?(r.kind==='flee'||r.kind==='brace'?.35:.08):0,down:r?.kind==='down'||r?.kind==='scoot'})}
  for(const c of E.cats())if(!c.player&&!c.away&&!c.doll&&on(c))o.push({key:'c'+c.id,ref:c,kind:'cat',x:c.x,y:c.y-.7,z:c.z,speed:c.v||0});
  for(const q of bears())if(q!==b&&on(q))o.push({key:q.ref,ref:q,kind:'bear',x:q.x,y:q.y,z:q.z,speed:abs(q.v||0),loud:q.mood>=2?.6:0,down:q.mode==='limp'});
  const me=E.me();if(me&&me.kind!=='bear'&&on(me))o.push({key:'me',ref:'me',kind:me.kind==='cat2'?'cat':me.kind,x:me.x,y:me.y-.9,z:me.z,speed:me.speed||0});for(const q of E.mates())if(q.kind!=='bear'&&on(q))o.push({key:'p'+q.id,ref:q.id,kind:q.kind==='cat2'?'cat':q.kind,x:q.x,y:q.y-.9,z:q.z,speed:q.speed||0});
  for(const c of S.cars)if(on(c)&&hypot(c.x-b.x,c.z-b.z)<16)o.push({key:'k'+c.id,ref:c,kind:'car',x:c.x,y:0,z:c.z,speed:c.v});return o}
 class Wild{
  constructor(kit,i){this.i=i;this.ref='b'+i;this.kit=kit;const b=this.bear=new BEAR.Bear(body(false),kit,this.ref),g=this.ghost=new BEAR.Puppet(kit,this.ref);b.town_=g.town_=true;b.i=g.i=i;b.name=g.name='棕熊';for(const q of[b,g]){q.group.visible=false;E.scene.add(q.group)}this.mind=new BEAR.Mind(b,{near,allowed:E.allowed},home);this.snaps=[];this.follow=false;this.gone=0;this.settle(home.cx+26,home.cz+8)}
  settle(x0,z0,far){const m=this.mind;let p=null;for(let i=0;i<300&&!p;i++){const a=i*2.4,r=1.2*Math.sqrt(i),x=x0+sin(a)*r,z=z0+cos(a)*r;if(x<home.x0+2||x>home.x1-2||z<home.z0+2||z>home.z1-2||!E.allowed(x,z))continue;const g=town.floor(x,z,1);if(g.water||g.n[1]<.95||town.contact(x,g.y+.8,z,.95,true)||E.cats().some(c=>hypot(c.x-x,c.z-z)<6))continue;p=[x,g.y,z]}this.bear.place(p||[x0,town.floor(x0,z0,1).y,z0],random()*6.28);this.bear.hp=this.bear.profile.play.hp;this.bear.stamina=1;m.known.clear();m.fear=m.anger=0;m.set('look',3)}
  get now(){return this.follow?this.live?this.ghost:null:this.bear}
  // 看得到的時候才算完整的骨架
  detail(b){const e=E.cam.matrixWorld.elements,dx=b.x-e[12],dz=b.z-e[14],d=hypot(dx,dz),front=dx*-e[8]+dz*-e[10]>-4;b.seen=d<8||front&&d<130?(d<60?2:1):0;b.group.visible=b.seen>0&&d<170;for(const m of b.motion.body.meshes)m.castShadow=d<55;return d}
  run(dt){
   if(!E.boss()){this.mirror(dt);return}const b=this.bear;if(this.follow){this.follow=false;this.ghost.group.visible=false;if(this.live){const g=this.ghost;b.place([...g.p],g.a);b.hp=max(1,(g.life??1)*b.profile.play.hp);if(g.dead){b.hp=0;b.dead=true}}}
   const d=this.detail(b);if(!(dt>0))return;this.mind.update(dt);if(b.seen===0&&b.act&&b.act.c.phase)b.seen=1;this.late=(this.late||0)+dt;if(b.seen===0&&!b.limp&&this.late<.05)return;b.update(min(this.late,.12));this.late=0;
   if(b.dead){this.gone+=dt;if(this.gone>50&&d>40||this.gone>200){this.gone=0;b.limp=null;b.dead=false;this.settle(home.cx+(random()-.5)*60,home.cz)}}else if(!b.limp&&(b.x<home.x0-6||b.x>home.x1+6||b.z<home.z0-6||b.z>home.z1+6)&&d>70)this.settle(home.cx,home.cz)}
  /* ---- 連線 ---- */
  write(W,t){const f=this.bear.pack(t,false);W.u8(f.length);for(const v of f)W.f32(v)}
  read(f){if(!BEAR.isBear(f)||!f.every(v=>Number.isFinite(v)&&abs(v)<1e6))return;const L=this.snaps;if(L.length&&f[0]<=L[L.length-1][0]-2)L.length=0;if(L.length&&f[0]<=L[L.length-1][0])return;L.push(f);while(L.length>20)L.shift()}
  mirror(dt){const L=this.snaps,g=this.ghost;if(!this.follow){this.follow=true;this.bear.group.visible=false;this.live=false}if(!L.length)return;const t=E.time();while(L.length>2&&L[1][0]<=t)L.shift();let a=L[0],b=L[1]||a;if(hypot(a[3]-b[3],a[5]-b[5])>12)a=b;const u=a===b?0:clamp((t-a[0])/(b[0]-a[0]||1)),late=clamp(t-max(a[0],b===a?a[0]:b[0]),0,.25);if(!this.live){this.live=true;g.p=[a[3],a[4],a[5]]}this.detail(g);if(g.seen===0)g.seen=1;g.display(a,b,u,late,max(0,dt),(x,z,l)=>town.floor(x,z,l));
   // 腳步聲、叫聲
   const M=g.motion;while(M.steps.length){const s=M.steps.shift();BEAR.sound(base,'step',clamp(.1+abs(g.v)*.075,0,.6),M.legs[s.leg].W)}const c=g.act;if(c&&(g.sid!==c.id||c.t<g.st)){g.sid=c.id;g.cries=(BEAR.cries[c.clip]||[]).filter(q=>q[0]>=c.t-.1)}g.st=c?.t||0;while(c&&g.cries?.length&&g.cries[0][0]<=c.t){const q=g.cries.shift();BEAR.sound(base,q[1],q[2],g.where.p)}}
 }
 // 駕駛看到熊在前面會煞車、按喇叭;熊突然衝出來、來不及停就會撞上
 let look=0;function traffic(dt){if((look-=dt)>0)return;look=.1;for(const b of bears())for(const c of S.cars){const dx=b.x-c.x,dz=b.z-c.z;if(abs(dx)>26||abs(dz)>26)continue;const s=sin(c.a),k=cos(c.a),f=dx*s+dz*k,l=abs(dx*k-dz*s);if(f<0||l>1.75||f>3.4+c.v*.9+c.v*c.v/9)continue;c.halt=max(c.halt||0,.4);c.slam=c.v>4;if(c.v>2.5&&!((c.honkT||0)>S.T.time)){c.honkT=S.T.time+5;people.honkAt?.([c.x,1,c.z])}}}
 // 有熊在旁邊:倒在地上的人先不要爬起來
 const menace=p=>bears().some(b=>hypot(b.x-p.x,b.z-p.z)<(b.mood>=2?8:4.2));
 const ready=BEAR.load().then(k=>{if(home)wild.push(new Wild(k,0));town.beasts=()=>bears().filter(b=>b!==E.mine()&&b.mode!=='limp');return k});
 return{wild,bears,game,ready,menace,body:body(true),near,home,doing:b=>{const w=wild.find(w=>w.now===b);return b===E.mine()?'你':w&&!w.follow?BEAR.DOING[w.mind.state]||'':b.act?BEAR.events[b.act.clip]?.zh||'':b.v>3?'奔跑':b.v>.2?'走動':'待著'},
  update(dt){if(dt>0&&E.boss())traffic(dt);for(const w of wild)w.run(dt)},
  write(W){W.u8(wild.length);for(const w of wild)w.write(W,S.T.time)},
  read(B){for(let i=0,n=B.u8();i<n;i++){const f=new Float32Array(B.u8());for(let j=0;j<f.length;j++)f[j]=B.f32();wild[i]?.read(f)}},
  // 別人打到小鎮的熊
  remote(d){const w=wild[d.i];if(w&&!w.follow&&Array.isArray(d.v)&&d.v.length===3&&d.v.every(q=>abs(q)<30)&&d.n>0){w.bear.pushed(d.v);w.bear.hurt(min(d.n,160),String(d.why||'').slice(0,20),d.by);w.mind.hurt(d.by,min(d.n,160))}}}};
})();
