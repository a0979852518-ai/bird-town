/* 小鎮同步:房間裡由一台電腦運轉小鎮(車、行人、號誌、時間、小鎮的貓、小麻雀),其他人跟著它,大家看到的一樣。
   車和行人:每台電腦都跑同一套模擬,但只有負責的那台做決定(去哪裡、什麼時候過馬路、換燈)。它每 0.1 秒送出剛做的決定,再輪流校正一部分,大約每秒校正完一輪;校正造成的位移會慢慢補上,不會瞬移。
   貓和小麻雀:直接送位置和動作,晚 0.15 秒平順地播。
   負責的人離開、關掉網頁、切到別的分頁時,由下一個人接手,從當下的樣子繼續。 */
window.TownSync=function(E){'use strict';
 const {S,people,flock}=E,Y=S.sync,{hypot,min,max,exp,PI,round,floor}=Math,clamp=(v,a=0,b=1)=>v<a?a:v>b?b:v,wrap=a=>Math.atan2(Math.sin(a),Math.cos(a)),now=()=>performance.now()/1000,
  VER=10,STEP=.1,LAG=.15,NO=65535,me=(Math.random()*4294967296>>>0).toString(36),segs=S.lanes.concat(S.conns),sigs=S.nodes.filter(v=>v.sig),ST=['in','stay','walk','wait'],cats=()=>E.pets()?.list||[];
 segs.forEach((g,i)=>g.si=i);S.places.forEach((p,i)=>p.ix=i);
 let boss=true,term=0,top=0,lead=null,ready=true,acc=0,at=[0,0,0],base=null,heard=0,asked=0,bad='';
 /* ---- 讀寫位元組 ---- */
 class Write{constructor(){this.b=new ArrayBuffer(16384);this.d=new DataView(this.b);this.i=0}
  room(n){if(this.i+n>this.b.byteLength){const b=new ArrayBuffer(this.b.byteLength*2);new Uint8Array(b).set(new Uint8Array(this.b));this.b=b;this.d=new DataView(b)}const i=this.i;this.i+=n;return i}
  u8(v){const i=this.room(1);this.d.setUint8(i,clamp(round(v)||0,0,255))} i8(v){const i=this.room(1);this.d.setInt8(i,clamp(round(v)||0,-128,127))} u16(v){const i=this.room(2);this.d.setUint16(i,clamp(round(v)||0,0,65535))} i16(v){const i=this.room(2);this.d.setInt16(i,clamp(round(v)||0,-32768,32767))} u32(v){const i=this.room(4);this.d.setUint32(i,v>>>0)} f32(v){const i=this.room(4);this.d.setFloat32(i,v||0)} f64(v){const i=this.room(8);this.d.setFloat64(i,v||0)}
  get out(){return this.b.slice(0,this.i)}}
 class Read{constructor(u){this.d=new DataView(u.buffer,u.byteOffset,u.byteLength);this.i=0}
  u8(){return this.d.getUint8(this.i++)} i8(){return this.d.getInt8(this.i++)} u16(){this.i+=2;return this.d.getUint16(this.i-2)} i16(){this.i+=2;return this.d.getInt16(this.i-2)} u32(){this.i+=4;return this.d.getUint32(this.i-4)}
  f32(){this.i+=4;const v=this.d.getFloat32(this.i-4);if(!Number.isFinite(v))throw Error('數字');return v} f64(){this.i+=8;const v=this.d.getFloat64(this.i-8);if(!Number.isFinite(v))throw Error('數字');return v}}
 const MOVE=new Set(['flee','wary','fight','throw','help','sos','cheer']); // 會自己跑來跑去的反應:位置要跟著校正
 const need=(v,t)=>{if(v===undefined)throw Error(t);return v};

 /* ---- 車 ---- */
 function carOut(W,c,full){
  const L=c.seg.lane?c.seg.outs:null,n=L&&c.next?L.indexOf(c.next):-1;W.u16(c.id);W.u16(c.seg.si);W.u16(c.s*64);W.u8(c.v*16);W.u8(n<0?255:n);W.u8((c.res?1:0)|(c.out?2:0)|(c.prev?4:0)|(c.done&&c.done===c.seg?8:0)|(c.halt>0?16:0)|(c.down?32:0));W.u8(c.wait*4);if(c.down){W.f32(c.down.x);W.f32(c.down.z);W.f32(c.down.a);W.f32(c.down.y)}if(c.out)W.u16(c.out.si);if(c.prev)W.u16(c.prev.si);if(c.t==='bus')W.u8(c.dwell*20);if(full){W.f32(c.v0);W.f32(c.lat)}}
 function carIn(B,full,late){
  const c=need(S.cars[B.u16()],'車'),g=need(segs[B.u16()],'路'),s=B.u16()/64,v=B.u8()/16,n=B.u8(),f=B.u8(),wait=B.u8()/4,D=f&32?[B.f32(),B.f32(),B.f32(),B.f32()]:null,out=f&2?need(segs[B.u16()],'路'):null,prev=f&4?need(segs[B.u16()],'路'):null;if(c.t==='bus')c.dwell=B.u8()/20;if(full){c.v0=B.f32();c.lat=B.f32()}
  const next=g.lane?g.outs[n]||g.outs[0]:null,res=f&1&&next?next:null,x=c.x,z=c.z,a=c.a;if(g.lane&&!next)throw Error('路');
  if(D){if(!c.down){S.lay(c,D[0],D[1],D[2],1,D[3])}else{Object.assign(c.down,{x:D[0],z:D[1],a:D[2],y:D[3]})}if(g.lane)c.seg=g;c.s=s;people.agree?.(c);return}
  if(c.down){if(c.down.t<2.5&&S.T.time-c.down.at<2.5)return;c.down=null;people.agree?.(c)} // 剛剛才倒的:負責的那台還不知道,先不要扶起來
  c.res?.users.delete(c);c.out?.users.delete(c);const i=c.seg.cars.indexOf(c);if(i>=0)c.seg.cars.splice(i,1);
  c.seg=g;c.s=clamp(s+v*clamp(late,-.3,.3),0,g.len);c.v=v;c.next=next;c.res=res;c.out=out?.users?out:null;c.prev=prev;c.wait=wait;c.done=f&8?g:null;if(f&16)c.halt=max(c.halt||0,.35);c.res?.users.add(c);c.out?.users.add(c);
  let j=g.cars.findIndex(q=>q.s<c.s);if(j<0)j=g.cars.length;g.cars.splice(j,0,c);
  c.off=null;S.pose(c);const o=[x-c.x,z-c.z,wrap(a-c.a)],l=hypot(o[0],o[1]);if(l<15&&(l>.03||Math.abs(o[2])>.02)){c.off=o;S.pose(c)}}

 /* ---- 行人 ---- */
 const cross=(p,w)=>{if((p.on||null)===w)return;if(p.on)p.on.peds--;p.on=w;if(w)w.peds++};
 function pedOut(W,p){W.u16(p.id);W.u8(ST.indexOf(p.st)|(p.on?4:0)|people.kindOf(p)<<3);W.u16(p.at.ix);W.u16(p.to?p.to.ix:NO);W.u8(p.pi||0);W.u16((p.x+400)*50);W.u16((p.z+400)*50);W.u8((wrap(p.a)+PI)/(2*PI)*255);W.u8(p.dwell);W.u8((p.rush||0)*8)}
 function pedIn(B,full){
  const p=need(S.peds[B.u16()],'人'),f=B.u8(),A=need(S.places[B.u16()],'地點'),k=B.u16(),to=k===NO?null:need(S.places[k],'地點'),pi=B.u8(),x=B.u16()/50-400,z=B.u16()/50-400,a=B.u8()/255*2*PI-PI,dwell=B.u8(),rush=B.u8()/8,st=ST[f&3],kind=f>>3&3,mine=people.kindOf(p);
  if(p.r?.g)return; // 我的貓正抓著他:以我這邊為準
  if(!kind&&mine&&(mine===1?p.r.t>1:p.r.miss>.5))people.quit(p);
  if(p.at!==A||p.to!==to){p.at=A;p.to=to;p.path=to?S.findPath(A.g,to.g):null;p.pi=0;count=true;if(!p.path&&(p.st==='walk'||p.st==='wait')){cross(p,null);p.st='stay'}} // 正在反應的人先不改狀態,但沒有路就不能留在「走路」
  if((st==='walk'||st==='wait')&&!p.path?.length)return;
  if(p.r&&!p.walkOn){p.dwell=dwell;if(MOVE.has(p.r.kind)&&!p.rider){const X=x-p.x,Z=z-p.z;if(hypot(X,Z)<9){p.x+=X*.4;p.z+=Z*.4}}return} // 正在反應:位置由反應自己決定(受傷還在走的人照樣校正)
  const was=p.st;p.st=st;p.dwell=dwell;p.rush=rush;if(p.path)p.pi=min(pi,p.path.length-1);cross(p,f&4&&p.path?p.path[p.pi].e.cw||null:null);p.pause=kind&&!p.r?1.4:0;
  const dx=x-p.x,dz=z-p.z;if(full||was==='in'||hypot(dx,dz)>2.5){p.x=x;p.z=z;p.a=p.want=a;p.fix=null}else{p.fix=hypot(dx,dz)>.05?[dx,dz]:null;if(st==='stay')p.want=a}}
 let count=false;const recount=()=>{count=false;for(const q of S.places)q.n=0;for(const p of S.peds)(p.to||p.at).n++};

 /* ---- 整包 ---- */
 const slice=(L,i,n)=>{const o=[];for(let k=0;k<n;k++)o.push(L[(at[i]+k)%L.length]);at[i]=(at[i]+n)%L.length;return o};
 function pack(full){
  const W=new Write,C=full?S.cars:[...new Set([...Y.cars,...slice(S.cars,0,22)])],P=full?S.peds:[...new Set([...Y.peds,...slice(S.peds,1,38)])],N=full?sigs:[...new Set([...Y.nodes,...slice(sigs,2,5)])];
  W.u8(full?2:1);W.u8(VER);W.u32(term);W.f64(S.T.time);W.f32(S.T.hour);W.u32(S.T.day);W.u32(S.T.seed);W.u8(S.T.wx);if(full){W.u16(S.cars.length);W.u16(S.peds.length);W.u16(segs.length);W.u16(S.places.length)}
  W.u16(C.length);for(const c of C)carOut(W,c,full);W.u16(P.length);for(const p of P)pedOut(W,p);W.u8(N.length);for(const v of N){W.u8(sigs.indexOf(v));W.u8(v.pi);W.u16(v.t*1000)}
  W.u8(flock?1:0);flock?.write(W,full);const Z=E.bears?.();if(Z)Z.write(W);else W.u8(0);const K=cats();W.u8(K.length);for(const c of K){const on=!c.away&&!c.player&&!c.doll;W.u8(on?1:0);if(on)c.write(W)}
  return W.out}
 function take(u,id){
  const B=new Read(u),type=B.u8(),ver=B.u8(),t=B.u32(),time=B.f64(),hour=B.f32(),day=B.u32(),seed=B.u32(),wx=B.u8(),full=type===2;if(ver!==VER||type<1||type>2)return;top=max(top,t);
  if(boss||id!==lead||t<1)return;if(!full&&!ready)return;heard=now();
  if(full&&(B.u16()!==S.cars.length||B.u16()!==S.peds.length||B.u16()!==segs.length||B.u16()!==S.places.length)){bad=id;return}
  const b=time-now();base=base===null||full||Math.abs(b-base)>1?b:max(base-.002,b);if(full||Math.abs(S.T.time-time)>2)S.T.time=time;S.T.hour=((hour%24)+24)%24;S.T.day=min(day,4e4);S.T.seed=seed;S.T.wx=wx<7?wx:0;const late=S.T.time-time;
  for(let i=B.u16();i--;)carIn(B,full,late);for(let i=B.u16();i--;)pedIn(B,full);if(count||full)recount();
  for(let i=B.u8();i--;){const v=need(sigs[B.u8()],'號誌'),k=B.u8(),q=B.u16()/1000;if(!v.ph[k])throw Error('號誌');if(v.pi!==k||Math.abs(v.t-q)>.25)v.t=q;v.pi=k}
  if(B.u8())flock.read(B,time);{const Z=E.bears?.();if(Z)Z.read(B);else for(let i=B.u8();i--;)for(let j=B.u8();j--;)B.f32()}const K=cats();if(K.length)for(let i=0,n=B.u8();i<n;i++)if(B.u8()){const c=need(K[i],'貓');c.read(B,time);if(c.player||c.away||c.doll)c.net=null} // 貓的模型還沒載入就先不管
  if(full)ready=true}

 /* ---- 誰負責:有在看的人優先,再看誰先接手(term 大),一樣就比代號。每台電腦算出來的結果相同 ---- */
 const mates=()=>E.net()?[...E.net().mates.values()].filter(m=>m.key&&m.ver===VER):[],awake=()=>!document.hidden;
 function decide(){
  const M=mates(),L=[{k:me,t:boss?term:0,w:awake()},...M.map(m=>({k:m.key,t:m.term||0,w:m.wake!==false&&!m.mute,m}))].sort((a,b)=>b.w-a.w||b.t-a.t||(a.k<b.k?-1:1)),q=L[0];for(const o of L)top=max(top,o.t);
  if(q.k===me){if(boss&&(term||!M.length)){Y.on=M.length>0;return}const was=boss;boss=true;lead=null;term=++top;if(!was)own();Y.on=M.length>0;E.net()?.hello();full()}
  else if(boss||lead!==q.m.id){boss=false;term=0;lead=q.m.id;ready=false;asked=heard=now();Y.on=false;Y.follow=true;for(const k of['cars','peds','nodes'])Y[k].clear();for(const b of flock?.list||[])b.w=null;for(const c of cats())c.net=null;E.net().hello();E.net().tell({e:'full'},lead)}}
 function own(){Y.follow=false;for(const p of S.peds){p.pause=0;p.fix=null}flock?.own();for(const c of cats())if(!c.player&&!c.away&&!c.doll)c.own();base=null}
 const full=id=>{if(boss&&mates().length){E.net().town(pack(true),id);E.harm?.()?.all(id)}};
 document.addEventListener('visibilitychange',()=>{if(!E.net()?.room)return;E.net().hello();decide();if(!boss&&awake()){asked=now();E.net().tell({e:'full'},lead)}});

 /* ---- 誰變成了哪一隻貓:那隻就不再自己活動;變回來時從那個位置繼續 ---- */
 function roles(){
  const P=E.player(),mineCat=P?.cat;for(const c of cats()){if(c.doll)continue;let m=null;for(const q of mates())if(q.isCat&&q.catId===c.id){m=q;break}
   if(m){c.away=true;const b=m.cat.body;c.last=[b.x,b.y,b.z,b.a];if(c===mineCat&&m.key<me&&P.mode==='ground'){const o=cats().find(k=>k!==c&&!k.away&&!k.doll&&!mates().some(q=>q.isCat&&q.catId===k.id));if(o){const p=[...P.p],a=P.a;P.drop();P.take(o,p,a)}}}
   else if(c.away){c.away=false;c.net=null;if(c.player||!c.last)continue;[c.x,c.y,c.z,c.a]=c.last;c.speed=c.w=0;if(boss){c.home={x:c.x,z:c.z,r:c.home.r};c.own();if(c.lost)c.home={x:c.start.x,z:c.start.z,r:c.start.r}}}}}

 /* ---- 每一格 ---- */
 function update(dt){
  const N=E.net();if(!N?.room){if(!boss){boss=true;own()}term=0;Y.on=false;return}roles();
  for(const c of S.cars)if(c.off){const k=exp(-3*dt);for(let i=0;i<3;i++)c.off[i]*=k;if(hypot(c.off[0],c.off[1])<.02&&Math.abs(c.off[2])<.01)c.off=null}
  if(boss){if((acc+=dt)<STEP)return;acc=min(acc-STEP,STEP);if(Y.on){N.town(pack(false));for(const k of['cars','peds','nodes'])Y[k].clear()}return}
  for(const p of S.peds)if(p.fix){const k=1-exp(-5*dt);if(p.r&&!p.walkOn){p.fix=null;continue}p.x+=p.fix[0]*k;p.z+=p.fix[1]*k;p.fix[0]*=1-k;p.fix[1]*=1-k;if(hypot(p.fix[0],p.fix[1])<.01)p.fix=null}
  const m=N.mates.get(lead),t=now();if(!m)decide();else if(t-heard>3.5){m.mute=true;decide()}else if(!ready&&t-asked>1.2){asked=t;N.tell({e:'full'},lead)}}
 // 模擬要走多快,才會跟負責的那台對齊
 const pace=()=>{if(boss||base===null)return 1;const d=now()+base-S.T.time;return clamp(1+d*.9,.5,1.6)};
 return{me,ver:VER,update,take,decide,full,pace,time:()=>base===null?S.T.time-LAG:now()+base-LAG,left(id){E.harm?.()?.left(id);if(boss)for(const b of flock?.list||[])if(b.by===id)flock.finish(b);decide()},
  open(mineRoom){term=mineRoom?1000:0;boss=true;top=term;bad=''},get hello(){return{v:VER,k:me,t:boss?term:0,w:awake()?1:0}},get follow(){return Y.follow},get boss(){return boss},get live(){return mates().length>0},get lead(){return lead},get ready(){return ready},get term(){return term},get bad(){return bad}}
};
