/* 貓失去平衡和摔落:骨架放軟。
   Skin  = 把 27 個質點換回整副骨架(自己的貓和朋友的貓共用)。
   Limp  = 質點的物理:從失去平衡那一刻的姿勢和速度開始,每個部位各自碰到地板、牆、車,用骨長約束連在一起。
   Ease  = 站起來時,從摔倒的姿勢慢慢接回動作。
   和麻雀的布娃娃(bird/bird.js 的 Rag)分開。物理(PET.Soft)可以給別的動物用:質點、連結、活動範圍都由設定決定,老鷹的在 eagle/fall.js。 */
(function(){'use strict';
const PET=window.PET,{Q,math:{clamp,mix,smooth}}=PET,{hypot,max,min,abs,sin,ceil}=Math;
const sub=(a,b)=>[a[0]-b[0],a[1]-b[1],a[2]-b[2]],add=(a,b,k=1)=>[a[0]+b[0]*k,a[1]+b[1]*k,a[2]+b[2]*k],dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2],cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]],len=a=>hypot(a[0],a[1],a[2]);
/* ---- 貓的設定 ---- 名字: [骨頭, 半徑(模型單位), 質量的倒數, 相對那根骨頭的位移(只有頭頂和鼻子用)] */
const P={pel:['Pelvis',.13,1],spi:['Spine',.13,1],che:['Chest',.13,1],nek:['Neck',.1,1],hed:['Head',.11,1.1],crn:['Head',.05,1.6,[0,.15,-.01]],nos:['Head',.05,1.6,[0,.03,.16]],
 hL:['Thigh.L',.075,1.2],hR:['Thigh.R',.075,1.2],sL:['Arm.L',.07,1.2],sR:['Arm.R',.07,1.2],
 eL:['Forearm.L',.045,2.2],eR:['Forearm.R',.045,2.2],pL:['FrontPaw.L',.045,3],pR:['FrontPaw.R',.045,3],kL:['Shin.L',.055,2],kR:['Shin.R',.055,2],oL:['Hock.L',.04,2.4],oR:['Hock.R',.04,2.4],bL:['BackPaw.L',.045,3],bR:['BackPaw.R',.045,3],
 t0:['Tail.01',.04,1.6],t1:['Tail.04',.035,3],t2:['Tail.07',.035,4],t3:['Tail.10',.035,4.5],t4:['Tail.13',.035,5],t5:['Tail.16',.035,5.5]};
const NAMES=Object.keys(P),I={};NAMES.forEach((k,i)=>I[k]=i); // 前 11 個是軀幹和頭:傷害只看這些
const side=f=>['L','R'].flatMap(f);
// 固定長度
const LINK=[['pel','hL'],['pel','hR'],['hL','hR'],['spi','pel'],['spi','hL'],['spi','hR'],['che','sL'],['che','sR'],['sL','sR'],['nek','che'],['nek','sL'],['nek','sR'],['spi','che'],['nek','hed'],['hed','crn'],['hed','nos'],['crn','nos'],['t0','pel'],['t0','hL'],['t0','hR'],['t0','spi'],['t0','t1'],['t1','t2'],['t2','t3'],['t3','t4'],['t4','t5'],...side(s=>[['s'+s,'e'+s],['e'+s,'p'+s],['h'+s,'k'+s],['k'+s,'o'+s],['o'+s,'b'+s]])];
// 關節能彎到哪:兩點之間的距離最少、最多是原本站姿的幾倍
const RANGE=[['pel','che',.86,1.04],['spi','nek',.88,1.04],['hL','sL',.62,1.12],['hR','sR',.62,1.12],['hL','sR',.76,1.12],['hR','sL',.76,1.12],['crn','che',.72,1.2],['crn','spi',.78,1.2],['nos','che',.6,1.25],['nos','sL',.6,1.6],['nos','sR',.6,1.6],['crn','sL',.7,1.35],['crn','sR',.7,1.35],['t1','spi',.75,1.1],['t2','t0',.7,1.1],['t3','t1',.7,1.1],['t4','t2',.7,1.1],['t5','t3',.7,1.1],
 ...side(s=>{const o=s==='L'?'R':'L';return[['s'+s,'p'+s,.45,1.09],['h'+s,'o'+s,.55,1.22],['k'+s,'b'+s,.55,1.2],['e'+s,'che',.7,1.6],['p'+s,'che',.55,1.5],['k'+s,'che',.6,1.3],['k'+s,'pel',.75,1.2],['b'+s,'pel',.4,1.25],['e'+s,'s'+o,.75,1.5],['k'+s,'h'+o,.75,1.5]]}),['pL','pR',.4,3],['eL','eR',.5,2.4],['kL','kR',.6,2.4],['bL','bR',.4,3]];

class Skin{
 // 記住現在的姿勢(世界座標),之後都從這個姿勢換算
 constructor(motion,p,q,k){this.M=motion;const m=this.m=motion.m,B=motion.body,N=m.N;this.k=k;this.X0=[];this.W0=[];for(let i=0;i<N;i++){this.X0.push(add(p,Q.rot(q,B.pos(i)),k));this.W0.push(Q.mul(q,B.rot(i)))}
  this.x0=NAMES.map(n=>{const[b,,,o]=P[n],i=m.id[b];return o?add(this.X0[i],Q.rot(this.W0[i],o),k):[...this.X0[i]]});this.F0=this.frames(this.x0);this.tail=motion.tail.ids;
  const e=motion.p.eyes.map(n=>m.id[n]),c=m.clips[motion.p.blink];this.lids=[];if(c)for(const t of c.tracks)if(e.includes(t.node)&&t.at%PET.POSE===7){let a=0;for(let i=0;i<=t.n;i++)if(t.vs[i*3+1]<t.vs[a*3+1])a=i;this.lids.push([t.node,Array.from(t.vs.subarray(a*3,a*3+3))])}} // 眨眼動作裡眼睛閉起來的那一格
 frames(x){const f=(l,r,a,b)=>{const z=sub(x[I[b]],x[I[a]]),y=cross(z,sub(x[I[l]],x[I[r]]));return Q.basis(y,z)};return{p:f('hL','hR','pel','spi'),c:f('sL','sR','che','nek'),h:Q.basis(sub(x[I.crn],x[I.hed]),sub(x[I.nos],x[I.hed]))}}
 // x:質點的世界座標;c:畫面物件放在哪裡
 apply(x,c,shut){
  const{m,X0,W0,x0,F0,k}=this,B=this.M.body,id=m.id,F=this.frames(x),D=n=>Q.mul(F[n],Q.inv(F0[n])),dp=D('p'),dc=D('c'),dh=D('h');
  const set=(b,X,d)=>{const i=typeof b==='string'?id[b]:b;B.setPos(i,sub(X,c).map(v=>v/k));B.setRot(i,Q.mul(d,W0[i]))},hang=(b,from,X,d)=>{const i=id[b];if(i!==undefined)set(b,add(X,Q.rot(d,sub(X0[i],X0[id[from]]))),d)},at=n=>x[I[n]];
  set('Pelvis',at('pel'),dp);if(id.Root!==undefined)hang('Root','Pelvis',at('pel'),dp);set('Spine',at('spi'),Q.slerp(dp,dc,.5));set('Chest',at('che'),dc);set('Neck',at('nek'),Q.slerp(dc,dh,.5));set('Head',at('hed'),dh);for(const b of['Ear.L','Ear.R','Eye.L','Eye.R'])hang(b,'Head',at('hed'),dh);
  const bone=(a,b,d)=>Q.mul(Q.fromTo(Q.rot(d,sub(x0[I[b]],x0[I[a]])),sub(at(b),at(a))),d);
  for(const s of['L','R']){hang('Shoulder.'+s,'Chest',at('che'),dc);const a=bone('s'+s,'e'+s,dc),f=bone('e'+s,'p'+s,a);set('Arm.'+s,at('s'+s),a);set('Forearm.'+s,at('e'+s),f);set('FrontPaw.'+s,at('p'+s),f);hang('FrontToes.'+s,'FrontPaw.'+s,at('p'+s),f);
   const t=bone('h'+s,'k'+s,dp),n=bone('k'+s,'o'+s,t),h=bone('o'+s,'b'+s,n);set('Thigh.'+s,at('h'+s),t);set('Shin.'+s,at('k'+s),n);set('Hock.'+s,at('o'+s),h);set('BackPaw.'+s,at('b'+s),h);hang('BackToes.'+s,'BackPaw.'+s,at('b'+s),h)}
  // 尾巴:6 個質點之間用平滑曲線補成 16 節
  const T=this.tail,n=T.length,C=[0,1,2,3,4,5].map(i=>at('t'+i)),pt=j=>{const u=j/(n-1)*5,i=min(4,u|0),f=u-i,a=C[max(0,i-1)],b=C[i],e=C[i+1],g=C[min(5,i+2)];return[0,1,2].map(h=>.5*(2*b[h]+(e[h]-a[h])*f+(2*a[h]-5*b[h]+4*e[h]-g[h])*f*f+(3*b[h]-a[h]-3*e[h]+g[h])*f*f*f))};
  let d=dp;const L=T.map((_,j)=>pt(j));T.forEach((b,j)=>{const i=min(j,n-2);d=Q.mul(Q.fromTo(Q.rot(d,sub(X0[T[i+1]],X0[T[i]])),sub(L[i+1],L[i])),d);set(b,L[j],d)});
  if(shut)for(const[i,v]of this.lids)B.gs.set(v,i*3);B.commit()}
}

const spot=(m,b,P,n)=>{const[o,,,e]=P[n],i=m.id[o];return e?add(b.pos(i),Q.rot(b.rot(i),e)):b.pos(i)};
/* 物理本身。C:{P 質點, LINK 固定長度, RANGE 活動範圍, core 前幾個算軀幹, mid 用哪幾點算中心, size 大小, air 空氣阻力[軀幹,四肢], own 長度照當下的姿勢(翅膀收著和張開時長度不同), rest 放鬆的姿勢, twist 脊椎限制, flail 空中亂划的部位, pull 肌肉把四肢拉回來的順序} */
class Soft{
 /* town:要有 contact(x,y,z,r,soft) 和 ray(o,d,L,soft)。v 速度、spin 轉速(世界座標,弧度/秒) */
 constructor(C,skin,town,v,spin){
  const{P,LINK,RANGE}=C,NAMES=C.names||(C.names=Object.keys(P)),I=C.index||(C.index=Object.fromEntries(NAMES.map((n,i)=>[n,i]))),motion=skin.M,k=skin.k;this.K=C;this.skin=skin;this.town=town.wading||!town.wade?town:town.wade({draft:0});this.x=this.skin.x0.map(a=>[...a]);this.r=NAMES.map(n=>P[n][1]*k);this.w=NAMES.map(n=>P[n][2]);const c=this.c=this.mid();this.v=this.x.map(a=>add(v,cross(spin,sub(a,c))));
  // 長度用站姿量,不管是從哪個姿勢開始放軟
  const m=motion.m,s=m.stand||(m.stand=(()=>{const b=new PET.Body(m);b.fk(m.pose());const o=NAMES.map(n=>spot(m,b,P,n));if(C.rest){b.fk(C.rest(m));m.calm=NAMES.map(n=>spot(m,b,P,n))}b.tex.dispose();return o})()),d=(a,e)=>len(sub(s[I[a]],s[I[e]]))*k,own=(a,e)=>C.own?len(sub(this.x[I[a]],this.x[I[e]])):d(a,e);this.stand=(m.calm||s).map(a=>a.map(v=>v*k));this.S0=this.skin.frames(this.stand);
  this.C=LINK.map(([a,e])=>[I[a],I[e],own(a,e)]);this.R=RANGE.map(([a,e,lo,hi])=>[I[a],I[e],d(a,e)*lo,d(a,e)*hi]);this.touch=new Uint8Array(NAMES.length);this.hit=0;this.t=0;this.touches=0;this.speed=len(v);this.vel=v}
 // 又被撞了一下
 kick(R,crash){crash.fold(this.x,this.v,R,this.K.size,this.w);this.c=this.mid();this.vel=[...R.v];this.speed=len(R.v);this.down=0;this.leash=crash.leash(R,this.w)}
 mid(){const L=this.K.mid;return[0,1,2].map(j=>L.reduce((s,n)=>s+this.x[this.K.index[n]][j],0)/L.length)}
 // tone:肌肉還有多少力氣。空中掙扎、落地後想站起來時會把四肢拉回來
 step(dt,tone,flail){
  if(!(dt>0))return;
  const{x,v,r,w,K}=this,I=K.index,CORE=K.core,Z=K.size,[air0,air1]=K.air||[.002,.006],n0=x.length;let top=0;for(const q of v)top=max(top,len(q));const T=(this.tame&&this.town.tame||this.town).around(this.c,Z+.13+top*dt*1.2),sea=T.level?T.level(this.c[0],this.c[2]):-1e9,wet=this.afloat=sea>-1e6&&this.c[1]<sea+Z+.2,soon=T.contact(...this.c,Z+.08+top*dt*1.2,false),n=clamp(ceil(soon?max(dt*420,top*dt/.02):dt*240),1,40),h=dt/n;this.hit=0;this.hitN=null;this.touches=0;this.t+=dt;
  for(let s=0;s<n;s++){
   const old=x.map(q=>[...q]),pre=v.map(q=>[...q]),norm=[];this.touch.fill(0);const near=soon&&T.contact(...this.mid(),Z+top*h,false);
   for(let i=0;i<n0;i++){const q=v[i],sp=len(q),e=Math.exp(-sp*(i<CORE?air0:air1)*h);q[1]-=9.8*h;for(let j=0;j<3;j++)q[j]*=e;if(wet)T.soak(x[i],q,h,this.K.float||1.13,max(.05,r[i]));for(let j=0;j<3;j++)x[i][j]+=q[j]*h;
    if(near&&sp*h>r[i]*.45){const l=sp*h,u=sub(x[i],old[i]).map(a=>a/l),m=T.ray(old[i],u,l+r[i]*.6,false);if(m){x[i]=add(m.p,m.n,r[i]);norm[i]=m.n;this.touch[i]=1}}}
   if(flail)this.inner(()=>{for(const[a,f,fr,dir]of K.flail){const F=this.now||(this.now=this.skin.frames(x)),u=Q.rot(F[fr],dir),g=sin(this.t*17+f)*26*flail*h*h;for(let j=0;j<3;j++)x[I[a]][j]+=u[j]*g}}); // 四腳在空中亂划
   this.untwist();
   for(let it=0;it<6;it++){
    for(const[a,b,d]of this.C){const e=sub(x[a],x[b]),l=len(e)||1e-6,g=(l-d)/l/(w[a]+w[b]);for(let j=0;j<3;j++){x[a][j]-=e[j]*g*w[a];x[b][j]+=e[j]*g*w[b]}}
    for(const[a,b,lo,hi]of this.R){const e=sub(x[a],x[b]),l=len(e)||1e-6,d=l<lo?lo:l>hi?hi:0;if(!d)continue;const g=(l-d)/l/(w[a]+w[b])*.35;for(let j=0;j<3;j++){x[a][j]-=e[j]*g*w[a];x[b][j]+=e[j]*g*w[b]}}
    if(near&&it>1)for(let i=0;i<n0;i++){const m=T.contact(x[i][0],x[i][1],x[i][2],r[i],false);if(!m)continue;for(let j=0;j<3;j++)x[i][j]+=m[j]*m[3];norm[i]=[m[0],m[1],m[2]];this.touch[i]=1}
    this.pin?.(x,(s+1)/n)} // 被老鷹抓著:這幾點跟著爪子
   if(tone>0)this.inner(()=>this.pull(tone*h));
   for(let i=0;i<n0;i++){const q=v[i];for(let j=0;j<3;j++)q[j]=clamp((x[i][j]-old[i][j])/h,-40,40);if(!this.touch[i])continue;this.touches++;
    const N=norm[i],a=dot(pre[i],N),z=dot(q,N),want=max(z>0?min(z,this.leash?max(.8,a):.8):0,a<-1.5?-a*(i<CORE?.1:.04):0),t=add(q,N,-z),l=len(t),grip=min(1,.55*max(0,want-a)/(l||1)+7*h);for(let j=0;j<3;j++)q[j]=t[j]*(1-grip)+N[j]*want;if(i<CORE&&-a>this.hit){this.hit=-a;this.hitN=N}}
   if(this.leash&&!this.leash(v,h))this.leash=null;this.now=null}
  if(this.touches)this.down=(this.down||0)+dt;this.c=this.mid();this.vel=[0,1,2].map(j=>K.mid.reduce((s,n)=>s+v[I[n]][j],0)/K.mid.length);this.speed=len(this.vel)}
 // 脊椎最多扭 60 度左右,頭和胸口也是
 untwist(){const x=this.x,I=this.K.index;if(!this.K.twist)return;const go=(a,b,c,d,o,e,most)=>{const u=sub(x[I[a]],x[I[b]]),v=sub(x[I[c]],x[I[d]]),z=sub(x[I[e]],x[I[o]]),l=len(z)||1e-6,n=z.map(q=>q/l),t=Math.atan2(dot(cross(u,v),n),dot(u,v)-dot(u,n)*dot(v,n)),k=abs(t)-most;if(k<=0)return;const f=min(.25,k*.3)*(t>0?1:-1);for(const[p,q,s]of[[a,b,1],[c,d,-1]]){const g=cross(n,sub(x[I[p]],x[I[q]]));for(let j=0;j<3;j++){x[I[p]][j]+=g[j]*f*s*.25;x[I[q]][j]-=g[j]*f*s*.25}}};
  go(...this.K.twist)}
 // 自己的肌肉只能改變姿勢,不能把整隻貓推走(動量守恆)
 inner(f){const o=this.x.map(a=>[...a]);f();const s=[0,0,0];let m=0;this.x.forEach((a,i)=>{const k=1/this.w[i];m+=k;for(let j=0;j<3;j++)s[j]+=(a[j]-o[i][j])*k});for(const a of this.x)for(let j=0;j<3;j++)a[j]-=s[j]/m}
 pull(a){const I=this.K.index,F=this.skin.frames(this.x),D={},g=min(.2,a);for(const k in F)D[k]=Q.mul(F[k],Q.inv(this.S0[k]));
  for(const[n,o,f]of this.K.pull){const t=add(this.x[I[o]],Q.rot(D[f],sub(this.stand[I[n]],this.stand[I[o]])));for(let j=0;j<3;j++)this.x[I[n]][j]+=(t[j]-this.x[I[n]][j])*g}}
 // 身體朝哪邊(站起來時用)
 heading(or){const[f,b]=this.K.axis,z=sub(this.x[this.K.index[f]],this.x[this.K.index[b]]);return hypot(z[0],z[2])>.08?Math.atan2(z[0],z[2]):or}
 show(shut){this.skin.apply(this.x,this.c,shut)}
 pack(){return this.x.flatMap(a=>sub(a,this.c))}
}
const CAT={P,LINK,RANGE,core:11,mid:['pel','spi','che'],size:.62,axis:['nek','pel'],twist:['hL','hR','sL','sR','spi','che',1.05],flail:[['pL',0,'c',[0,-.4,1]],['pR',2.2,'c',[0,-.4,1]],['bL',3.4,'p',[0,-.4,1]],['bR',5.1,'p',[0,-.4,1]]],
 pull:[...['L','R'].flatMap(s=>[['e'+s,'s'+s,'c'],['p'+s,'s'+s,'c'],['k'+s,'h'+s,'p'],['o'+s,'h'+s,'p'],['b'+s,'h'+s,'p']]),['crn','nek','c'],['nos','nek','c'],...[1,2,3,4,5].map(i=>['t'+i,'t0','p'])]};
class Limp extends Soft{constructor(motion,p,q,k,town,v,spin){super(CAT,new Skin(motion,p,q,k),town,v,spin)}}
class Ease{
 constructor(motion,p,q,k,T=.6){const B=motion.body;this.M=motion;this.T=T;this.t=0;this.X=[];this.W=[];for(let i=0;i<motion.m.N;i++){this.X.push(add(p,Q.rot(q,B.pos(i)),k));this.W.push(Q.mul(q,B.rot(i)))}}
 // 動作算完以後再呼叫。做完會回傳 true
 step(dt,p,q,k){this.t+=dt;const u=smooth(0,1,this.t/this.T);if(u>=1)return true;const B=this.M.body,iq=Q.inv(q);for(let i=0;i<this.X.length;i++){const a=Q.rot(iq,sub(this.X[i],p)),b=B.pos(i);B.setPos(i,[0,1,2].map(j=>mix(a[j]/k,b[j],u)));B.setRot(i,Q.slerp(Q.mul(iq,this.W[i]),B.rot(i),u))}B.commit();return false}
}
PET.Soft=Soft;PET.Skin=Skin;PET.Limp=Limp;PET.Ease=Ease;PET.LIMP=NAMES.length;
})();
