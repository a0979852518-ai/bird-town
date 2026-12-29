/* 棕熊 4/5:打到誰、會怎樣。
   判定用的是動畫骨頭每 1/120 秒真正掃過的路徑(前一刻到這一刻),對上每個目標自己的身體(軀幹、頭、手腳各一根膠囊),所以 FPS 再低也不會漏,也不會隔空打到。
   中間隔著牆、樹、車就不算。每個判定區間對同一個目標只算一次。
   推力照動量算:掌的有效質量約 27 公斤、撲擊是整隻 210 公斤;人越重飛得越慢。撲倒的速度對照 Bear_Encounter.glb 的示範(身體被帶到每秒 6 公尺、往上 1.3、上半身先往後倒)。 */
(function(){'use strict';
const BEAR=window.BEAR,PET=window.PET,{Q,math:{clamp,mix,smooth,wrap}}=PET,{add,sub,dot,len,unit}=BEAR.v,{sin,cos,hypot,abs,max,min,atan2,round,random,PI}=Math,UP=[0,1,0];
// 兩條線段最近的兩點
function close(p,q,a,b){const u=sub(q,p),v=sub(b,a),w=sub(p,a),A=dot(u,u),B=dot(u,v),C=dot(v,v),D=dot(u,w),E=dot(v,w),den=A*C-B*B;let s=den>1e-9?clamp((B*E-C*D)/den):0,t=C>1e-9?clamp((B*s+E)/C):0;if(A>1e-9)s=clamp((B*t-D)/A);const x=add(p,u,s),y=add(a,v,t);return{d:len(sub(x,y)),x,y,s}}
BEAR.close=close;
/* E:{S, town, people, harm(), fx, sound, ear, cars, cats()→小鎮的貓, bears()→所有的熊, me()→{kind,ref,p,…}|null, mates()→朋友, hitMe(info), tell, boss()} */
BEAR.world=function(E){
 const {S,people,fx}=E,H=()=>E.harm();
 // 人的身體:倒在地上的用骨架現在的位置,站著的用姿勢
 function man(p){const F=people.frame(p),J=p.r?.J||(p.r?people.joints(p):H()?.plain?.(p)),k=F.k,at=(o,q,y,z=0)=>add(o,Q.rot(q,[0,y*k,z*k])),L=[[at(F.P,F.q,.02),F.N,.2*k],[at(F.N,F.h,.08),at(F.N,F.h,.29),.14*k]];
  if(J)for(const i of[0,1])L.push([J.hip[i],J.knee[i],.1],[J.knee[i],J.ank[i],.08],[J.sh[i],J.elb[i],.07],[J.elb[i],J.wr[i],.06]);else L.push([[F.P[0],F.P[1]-.05,F.P[2]],[F.P[0],F.P[1]-.72*k,F.P[2]],.17]);return L}
 const body=(x,y,z,a,l,r)=>[[[x-sin(a)*l,y,z-cos(a)*l],[x+sin(a)*l,y,z+cos(a)*l],r]];
 const beast=b=>{const M=b.motion,W=b.where,B=n=>M.point(W,n);if(!M.body.gp[4])return body(b.x,b.y+.8,b.z,b.a,.6,.42);return[[B('Pelvis'),B('Chest'),.42],[B('Neck'),B('Head'),.26]]};
 /* 這隻熊旁邊有哪些目標 */
 function targets(bear,R=4){
  const o=[],x=bear.x,z=bear.z,near=(q,r=R)=>abs(q.x-x)<r&&abs(q.z-z)<r;
  for(const p of people.folk){if(p.st==='in'||!near(p.rider||p,p.r?.kind==='down'?R+.8:R))continue;if(p.rider)people.frame(p);const sit=p.r?.kind==='scoot',down=sit||p.r?.kind==='down';o.push({kind:'man',key:'m'+p.fi,ref:p,m:p.kid?30:H().manMass(p),caps:man(p),down,sit,p:down&&p.r.J?p.r.J.P:[p.x,sit?.55:1.05,p.z],kid:p.kid})}
  for(const c of E.cats())if(!c.player&&!c.away&&near(c))o.push({kind:'cat',key:'c'+c.id,ref:c,m:H().mass(c),caps:body(c.x,c.y+.2,c.z,c.a,.17,.12),p:[c.x,c.y+.2,c.z],down:!!c.doll});
  for(const b of E.bears())if(b!==bear&&near(b,R+1))o.push({kind:'bear',key:b.ref,ref:b,m:b.profile.mass,caps:beast(b),p:[b.x,b.y+.8,b.z],down:b.mode==='limp'});
  const me=E.me();if(me&&me.ref!==bear&&me.kind!=='bear'&&near(me))o.push({...me,key:'me',caps:body(me.x,me.y,me.z,me.a||0,me.l,me.r),p:[me.x,me.y,me.z]});
  for(const q of E.mates())if(q.kind!=='bear'&&near(q))o.push({...q,key:'p'+q.id,caps:body(q.x,q.y,q.z,q.a||0,q.l,q.r),p:[q.x,q.y,q.z]});
  return o}
 // 面前最適合攻擊的目標:在 R 之內、偏離正前方不超過 cone
 function pick(bear,R,cone,want){let b=null,s0=1e9;for(const t of targets(bear,R+1)){if(t.kid||want&&!want(t))continue;const dx=t.p[0]-bear.x,dz=t.p[2]-bear.z,d=hypot(dx,dz),e=wrap(atan2(dx,dz)-bear.a);if(d>R||abs(e)>cone||abs(t.p[1]-bear.y-.8)>1.3)continue;const s=d+abs(e)*1.2;if(s<s0){s0=s;b={...t,d,e}}}return b}
 // 牆在中間嗎
 function blocked(bear,c,low){const o=[bear.x+sin(bear.a)*.25,bear.y+(low?.62:1),bear.z+cos(bear.a)*.25],D=sub(c,o),l=len(D);if(l<.2)return false;const T=Object.create(bear.town);T.live=bear.town.live.filter(e=>!e.o.cat);const h=T.ray(o,D.map(v=>v/l),l-.1,false);return!!h&&!(h.who?.car&&h.t>l-.45)}

 const WHY={swipe:'被棕熊一掌拍中',jaw:'被棕熊咬住',strike:'被棕熊撲倒',paw:'被棕熊壓住',bump:'被棕熊撞倒'},DMG={swipe:62,jaw:50,strike:105,paw:26,bump:24};
 const BLOOD={swipe:[.17,.62,.012],jaw:[.15,.6,.01],strike:[.16,.55,.012],paw:[.04,.3,.002],bump:[.016,.12,0]}; // [總共流多少血, 部位傷多重, 馬上流掉多少]
 /* 打中了。V:掌或嘴的速度;c:碰到的點 */
 function impact(bear,A,kind,t,c,V){
  const f=bear.facing,M=bear.profile.mass,m=t.m,eff=A?A.c.mass:M,root=f.map(v=>v*max(0,bear.v));let dv;
  if(kind==='strike'){const k=M/(M+m)*.86,s=sub(V,root),r=dot(s,[f[2],0,-f[0]]);dv=add(root.map(v=>v*k),[f[2],0,-f[0]],clamp(r*.3,-2.4,2.4));dv[1]=.35*clamp(62/m,.4,1.5)}
  else if(kind==='bump'){const k=M/(M+m)*1.2,w=unit([t.p[0]-bear.x,0,t.p[2]-bear.z]);dv=add(root.map(v=>v*k*.82),w,abs(bear.v)*.3);dv[1]=.35*bear.v*.4}
  else if(kind==='jaw')dv=add(add([0,0,0],f,A.clip==='Maul'?.5:-.9),[-f[2],0,f[0]],(random()-.5)*2.4);
  else if(kind==='paw')dv=[f[0]*.6,-1.4,f[2]*.6];
  else{const k=eff/(eff+m)*1.15;dv=[V[0]*k,max(.6,V[1]*k*.4+.9*k),V[2]*k]}
  const e=kind==='strike'?1:clamp(len(V)/9,.45,1.25),B=BLOOD[kind],mine=E.mine(bear);
  if(kind!=='bump'){BEAR.sound(E,'hit',kind==='paw'?.6:1,c);bear.kick=max(bear.kick||0,kind==='strike'?.9:.45)}
  if(t.kind==='man'){const p=t.ref;
   if(t.kid){if(p.r?.kind!=='flee')people.go(p,'flee',{by:bear.ref});if(mine)H().kidNote();return}
   const knock=t.sit||!t.down&&!p.rider&&(kind==='strike'||kind==='bump'||kind==='swipe'&&hypot(dv[0],dv[2])>1.9||kind==='jaw'&&random()<.45);if(p.rider)p.rider.halt=2.5;
   // 咬:玩家瞄準哪裡就咬哪裡;野生的熊看運氣,手最常擋在前面
   let part=null;if(kind==='jaw'&&(mine||E.boss())){const W=bear.want,m=bear.mouth();if(W&&W.p===p&&W.till>bear.t){const q=H().spots(p).filter(q=>q[0]===W.part).map(q=>len(sub(q[1],m)));if(q.length&&min(...q)<.95)part=W.part}else if(!W||W.p!==p)part=H().chew(p,m).part}
   H().person(p,{...(part?{part}:{w:c}),d:B[0]*e*(.85+random()*.3),h:B[1]*e,f:B[2]*e,v:V.map(v=>clamp(v,-14,14)),by:bear.ref,knock,push:dv.map(v=>+clamp(v,-9,9).toFixed(3)),at:c.map(v=>+v.toFixed(3)),tiny:kind==='bump'});if(t.down&&!t.sit)H().shove(p,c,dv.map(v=>v*(kind==='paw'?.8:.6)));
   if(kind!=='bump'&&!p.rider&&(mine||E.boss())){const h=bear.hold_&&kind==='jaw';if(H().rend(p,kind,V,h?bear.ref:null)){if(h)bear.morsel=1}else if(h)bear.seize(p,p.hitPart)} // 重傷的手腳撐不住;還按著就咬住不放
   if(!mine&&E.seenBy(c,34)&&(kind==='strike'||kind==='swipe'))E.note('棕熊攻擊了'+H().label(p));E.alarm?.(bear,p);return}
  if(t.kind==='cat'){const q=t.ref,h=H();if(q.doll&&!q.doll.mine)return;const D=h.hold(q);D.pin=null;D.down=D.rest=0;for(const v of D.v)for(let i=0;i<3;i++)v[i]+=clamp(dv[i],-9,9)*.8;if(kind!=='bump'){h.cut(-1-q.id,{v:[0,.1,0],n:UP,d:B[0]*e*1.6,f:.05*e},bear.ref);h.spray(c,V.map(v=>clamp(v,-12,12)),.5*e)}h.cry(c,'meow');return}
  if(t.kind==='bear'){const b=t.ref,n=DMG[kind]*e*.62;if(b.puppet)E.tell(b.town_?{e:'clawb',i:b.i,v:dv,n,why:WHY[kind],by:bear.ref}:{e:'claw',v:dv,n,why:WHY[kind]},b.town_?E.lead():b.mate);else{b.pushed(dv);b.hurt(n,WHY[kind],bear.ref);b.met?.(bear,n)}fx.burst('fur',c,round(4+n*.12),1.6,V,.12);if(kind!=='bump')fx.burst('blood',c,5,1);return}
  const n=DMG[kind]*e;if(t.key==='me')E.hitMe({v:dv,n,why:WHY[kind],at:c});else E.tell({e:'claw',v:dv.map(v=>+v.toFixed(2)),n:round(n),why:WHY[kind]},t.id);fx.burst(t.kind==='cat2'?'fur':'feather',c,12,2,V,.12)}

 function strike(bear,A,e,W,Z,h){
  const kind=/^swipe/.test(e.id)?'swipe':/^jaw/.test(e.id)?'jaw':/^paw/.test(e.id)?'paw':'strike',V=sub(Z[0][0],W[0][0]).map(v=>v/h),low=A.clip==='Maul';
  for(const t of targets(bear)){const key=e.id+'|'+t.key;if(A.hit.has(key))continue;let b=null;for(let k=0;k<Z.length;k++)for(const[a,q,r]of t.caps){const n=close(W[k][0],Z[k][0],a,q),g=n.d-r-Z[k][1];if(g<0&&(!b||g<b.g))b={...n,g,r}}
   // 玩家瞄準的部位就在嘴邊:算咬到
   if(!b&&kind==='jaw'&&t.kind==='man'&&!t.kid&&bear.want?.p===t.ref&&bear.want.till>bear.t){const q=bear.bite_(),m=q&&Z.map(z=>len(sub(z[0],q)));if(q&&min(...m)<.36){const i=m.indexOf(min(...m));b={x:Z[i][0],y:q,d:m[i],r:.06}}}
   if(!b)continue;const c=add(b.y,unit(sub(b.x,b.y)),min(b.r,b.d));if(blocked(bear,c,low))continue;A.hit.set(key,{t:A.t,at:c});impact(bear,A,kind,t,c,V)}
  // 打在牆、樹、車上
  if(!A.hit.has(e.id+'|wall')){const q=Z[0],n=bear.town.contact(q[0][0],q[0][1],q[0][2],q[1],false);if(n&&n[1]<.6&&!n[4]?.o?.cat){A.hit.set(e.id+'|wall',{t:A.t,at:q[0]});const car=n[4]?.car&&!n[4].car.cat?n[4].car:null;BEAR.sound(E,'slam',.7,q[0]);fx.burst(n[4]&&!car?'leaf':'dust',q[0],8,1.3);bear.kick=max(bear.kick||0,.3);if(car)E.cars?.stop(car,2.6)}}}
 // 站著的人不會和熊重疊:被身體擠開
 function nudge(bear){const s=sin(bear.a),c=cos(bear.a);for(const p of people.out){if(p.st==='in'||abs(p.x-bear.x)>1.9||abs(p.z-bear.z)>1.9||p.r?.g||p.r?.kind==='down'||p.r?.kind==='held')continue;for(const q of bear.hulls){const dx=p.x-(bear.x+q.x*c+q.z*s),dz=p.z-(bear.z-q.x*s+q.z*c),d=hypot(dx,dz)||1e-3,o=q.r*.9+.17-d;if(o<=0||bear.up&&q.head)continue;const k=min(o,.09)/d,x=p.x+dx*k,z=p.z+dz*k;if(people.way&&!people.way(x,z))continue;p.x=x;p.z=z;if(p.r){p.r.o[0]+=dx*k;p.r.o[1]+=dz*k}}}}
 // 跑著撞上去:身體三顆球碰到誰
 function bump(bear){if(bear.act?.clip==='BluffCharge')return;const f=bear.facing,s=bear.a;for(const t of targets(bear,2.6)){if(t.down||t.kind==='bear'&&t.ref.mode==='limp'||(bear.ran.get(t.key)||0)>bear.t||bear.act?.hit.has('strike|'+t.key))continue;let b=null;for(const q of bear.hulls){const w=[bear.x+q.x*cos(s)+q.z*sin(s),bear.y+q.y,bear.z-q.x*sin(s)+q.z*cos(s)];for(const[a,e,r]of t.caps){const n=close(w,w,a,e);if(n.d<r+q.r*.92&&(!b||n.d<b.d))b=n}}
   const l=(t.p[0]-bear.x)*f[0]+(t.p[2]-bear.z)*f[2];if(!b||l<.1)continue;if(bear.act?.clip==='RushAttack'&&bear.act.t<1.12&&t.kind==='man'&&!t.kid&&l>.5)continue; // 撲擊中:等掌打到。已經在胸口下面的就是被身體撞倒
   bear.ran.set(t.key,bear.t+1.6);impact(bear,bear.act,'bump',t,b.y,f.map(v=>v*bear.v));if(t.m>40)bear.v*=1-.35*t.m/bear.profile.mass}}
 // 嗅聞:聞到什麼、在哪個方向
 function smell(bear,R=45){let b=null;const go=(name,x,z,k)=>{const d=hypot(x-bear.x,z-bear.z);if(d<R&&d>1.5&&(!b||d*k<b.s))b={name,x,z,d,s:d*k}};for(const c of E.cats())if(!c.away&&!c.player)go(c.name,c.x,c.z,.8);for(const q of E.bears())if(q!==bear)go('別的熊',q.x,q.z,.7);for(const p of people.out)if(p.st!=='in')go(p.kid?'小孩':H().label(p),p.x,p.z,p.lost>.04?.3:1.3);
  if(!b)return null;const e=wrap(atan2(b.x-bear.x,b.z-bear.z)-bear.a),D=abs(e)<.5?'前面':abs(e)>2.6?'後面':e>0?(e<1?'左前方':e>2?'左後方':'左邊'):e>-1?'右前方':e<-2?'右後方':'右邊';return{...b,e,text:`聞到${b.name}的味道，在${D} ${round(b.d)} 公尺`}}
 return{targets,pick,strike,bump,nudge,smell,blocked,man,impact}};
})();
