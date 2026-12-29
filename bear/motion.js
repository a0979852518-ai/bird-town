/* 棕熊 1/5:動作。載入模型用貓那份 cat/rig.js(GLB、骨架、兩節 IK),其他都是熊自己的。
   走 → 快步 → 跑 → 衝鋒:四隻腳各有自己的步伐相位。踩著地的腳一定用身體實際的速度往後走,所以不會滑;
   換步態時只在腳離地的那一段提早或延後落腳,一步之內從左右交替變成跑步的節拍,不會突然切換,也不是把走路放快。
   單次動作疊在上面淡入淡出。Root 的位移和轉向從動畫裡抽出來交給物理(bear/bear.js),只走一次。
   全部用秒推進,和 FPS 無關。 */
(function(){'use strict';
const PET=window.PET,BEAR=window.BEAR,{Q,POSE:S,Body,math:{clamp,mix,smooth,wrap,damp}}=PET,{sin,cos,hypot,max,min,abs,atan2,exp,sqrt,floor,round,PI}=Math,FPS=120;
const frac=x=>x-floor(x),near=x=>x-round(x);

/* ---- 同一種熊只算一次:抽出 Root、把軌道分成身體和四條腿、量每段動作的腳在哪裡 ---- */
function study(model,P){
 if(model.bear)return model.bear;const E=BEAR.events,id=model.id,N=model.N,K=model.bear={root:{},feet:{},gait:[],rest:[]},R=id[P.root],own=new Int8Array(N),need=n=>{if(id[n]===undefined)throw Error('骨架裡沒有 '+n);return id[n]};
 P.legs.forEach((l,i)=>[l.pre,l.a,l.b,l.c,l.d,l.toe].forEach(n=>{if(n)own[need(n)]=i+1}));
 for(const n in model.clips){const c=model.clips[n],f=max(2,round(c.duration*FPS)+1),z=new Float32Array(f),yaw=new Float32Array(f),only={duration:c.duration,tracks:c.tracks.filter(t=>t.node===R)},p=model.pose();let last=0;
  for(let i=0;i<f;i++){if(only.tracks.length)model.sample(only,c.duration*i/(f-1),p);z[i]=p[R*S+2]-model.bind[R*S+2];const a=2*atan2(p[R*S+4],p[R*S+6]);last=i?last+wrap(a-last):a;yaw[i]=last}
  K.root[n]={T:c.duration,f,z,yaw,moves:abs(z[f-1])>.05||abs(yaw[f-1])>.05};c.tracks=c.tracks.filter(t=>t.node!==R);c.part=[0,1,2,3,4].map(g=>({duration:c.duration,tracks:c.tracks.filter(t=>own[t.node]===g)}))}
 const body=new Body(model),pose=model.pose(),toes=P.legs.map(l=>id[l.toe]);
 for(const n in model.clips){const c=model.clips[n],r=K.root[n],f=r.f,at=new Float32Array(f*12),down=new Uint8Array(f*4),w=new Float32Array(f*8);
  for(let i=0;i<f;i++){model.sample(c,c.duration*i/(f-1),pose);body.fk(pose);const s=sin(r.yaw[i]),k=cos(r.yaw[i]);toes.forEach((b,j)=>{const v=body.pos(b);at.set(v,i*12+j*3);w[i*8+j*2]=v[0]*k+v[2]*s;w[i*8+j*2+1]=v[2]*k-v[0]*s+r.z[i]})}
  // 不是步態的動作:腳夠低、在地面上又沒有移動,就是踩著
  for(let i=0;i<f;i++)for(let j=0;j<4;j++){const a=max(0,i-1),b=min(f-1,i+1),v=hypot(w[b*8+j*2]-w[a*8+j*2],w[b*8+j*2+1]-w[a*8+j*2+1])*FPS/(b-a);down[i*4+j]=at[i*12+j*3+1]<.082&&v<.42?1:0}
  K.feet[n]={at,down,f,T:c.duration}}
 body.tex.dispose();K.rest=[0,1,2,3].map(j=>Array.from(K.feet[P.idle].at.subarray(j*3,j*3+3)));
 for(const g of P.gaits){const e=E[g.clip],F=K.feet[g.clip],o={clip:g.clip,T:e.T,speed:e.speed,stride:e.speed*e.stride_s,cad:1/e.stride_s,laps:round(e.T/e.stride_s),c:[],d:[],mid:[],pat:[],lap:[]};
  P.legs.forEach((l,j)=>{const L=e.falls.filter(q=>q[0]===l.toe),c=L[0][1]/e.stride_s,d=L[0][2]/e.stride_s,m=[0,0,0];for(const q of L){const v=foot(F,(q[1]+q[2]/2)/e.T,j);for(let i=0;i<3;i++)m[i]+=v[i]/L.length}o.c.push(c);o.d.push(d);o.mid.push(m);const late=g.late===l.id?1:0;o.pat.push(c+(g.shift||0)+late);o.lap.push(late)});K.gait.push(o)}
 // 張嘴最大的時候,下顎相對於平常轉了多少
 const J=id[P.jaw],T=model.clips.Threat,q0=Array.from(model.sample(model.clips[P.idle],0,pose).subarray(J*S+3,J*S+7));let best=1,open=[0,0,0,1];for(let t=0;t<T.duration;t+=1/30){const q=Q.mul(Q.inv(q0),Array.from(model.sample(T,t,pose).subarray(J*S+3,J*S+7)));if(abs(q[3])<best){best=abs(q[3]);open=q}}K.jaw=open;
 return K}
// 某一隻腳在一段動作的某個比例(0~1)時的位置
function foot(F,u,j,o=[0,0,0]){const x=clamp(u)*(F.f-1),i=min(F.f-2,x|0),f=x-i,a=i*12+j*3;for(let k=0;k<3;k++)o[k]=mix(F.at[a+k],F.at[a+12+k],f);return o}
const at=(r,t,k)=>{const x=clamp(t*FPS,0,r.f-1.0001),i=x|0;return mix(r[k][i],r[k][i+1],x-i)};

class Motion{
 constructor(model,profile){
  this.m=model;this.p=profile;this.k=study(model,profile);this.body=new Body(model);const id=model.id;
  this.b={root:id[profile.root],pelvis:id[profile.pelvis],spine:profile.spine.map(n=>id[n]),chest:id[profile.spine[2]],neck:id[profile.neck],head:id[profile.head],jaw:id[profile.jaw]};
  this.legs=profile.legs.map((l,i)=>({i,front:l.front,a:id[l.a],b:id[l.b],c:id[l.c],toe:id[l.toe],ids:[l.pre,l.a,l.b,l.c,l.d,l.toe].filter(Boolean).map(n=>id[n]),from:null,fade:0,phi:0,lap:0,off:[0,0,0],g:0,yaw:0,lock:null,step:null,on:true,F:[0,0,0],W:[0,0,0]}));for(const l of this.legs)l.hinge=this.body.hinge(l.a,l.b,l.c);
  this.P=.34;this.G=0;this.fam=0;this.idleT=Math.random()*5;this.still=true;this.layers=[];this.lean=[0,0,0,0];this.leanV=[0,0,0,0];this.look=[0,0];this.lookV=[0,0];this.jaw=0;this.time=0;this.cad=0;this.amp=1;this.steps=[];this.spun=0;this.aw=0;this.tau={};
  this.A=model.pose();this.B=model.pose();this.out=model.pose();this.tmp=model.pose();this.prev=model.pose();this.dt=0;this.at_=[0,0,0]
 }
 /* 動作的 Root:從 a 秒到 b 秒往前走多少、轉多少 */
 travel(clip,a,b){const r=this.k.root[clip];return at(r,b,'z')-at(r,a,'z')}
 swing(clip,a,b){const r=this.k.root[clip];return at(r,b,'yaw')-at(r,a,'yaw')}
 pace(clip,t){return this.travel(clip,t-.02,t+.02)/.04}
 /* d:{place:{p,q,k}, a 朝向, v 前進速度, w 轉速, acc 加速度, look:[左右,上下,多少], jaw 0~1, act:{id,clip,t,scale}|null, aim:[左右,上下], ground(p)→地面高度, tired}
    detail:2 全部、1 不看地面高低、0 只推進時間(看不到的時候) */
 update(dt,d,detail=2,commit=true){
  this.time+=dt;this.dt=dt;const L=this.layers,top=L[L.length-1],A=d.act;
  if(A&&(!top||top.id!==A.id)){const c=this.p.acts[A.clip];L.push({id:A.id,clip:A.clip,t:A.t,w:0,age:0,fin:max(1e-3,A.fin??c.fin),fout:c.fout,jaw:!!c.jaw,look:c.look??1,end:0})}
  for(const l of L){const live=A&&l.id===A.id;const t0=l.t;l.age+=dt;if(live)l.t=A.t;else{l.t=min(l.t+dt,this.m.clips[l.clip].duration);if(l===L[L.length-1]&&!A||l.end)l.end+=dt}l.w=smooth(0,1,l.age/l.fin)*(1-smooth(0,1,l.end/l.fout));if(this.k.root[l.clip].yaw.at(-1)&&l.t>t0)this.spun+=this.swing(l.clip,t0,l.t)*l.w} // 轉身動作的腳掌本來就反著身體轉,不要再轉一次
  this.aw=d.a-this.spun;
  for(let i=L.length-1;i>=0;i--)if(L[i].end>=L[i].fout||L.slice(i+1).some(q=>q.w>.999&&!q.end))L.splice(i,1); // 已經被蓋住或淡出完的拿掉
  this.gait(dt,d);if(!detail){for(const l of this.legs){l.lock=l.step=null;l.off.fill(0)}return}
  this.compose(d);this.procedural(dt,d);this.plant(dt,d,detail);if(commit)this.body.commit()}

 /* ---- 步伐:四隻腳各自的相位 ---- */
 gait(dt,d){
  const K=this.k.gait,v=abs(d.v),w=d.w,ve=this.ve=max(v,abs(w)*.62),T=this.p.swap;this.idleT=(this.idleT+dt*(1+.9*(d.tired||0)))%this.k.root[this.p.idle].T;
  if(!this.fam&&v>T[0])this.fam=1;else if(this.fam&&v<T[1])this.fam=0;
  const [a,b]=this.fam?[2,3]:[0,1],want=a+clamp((v-K[a].speed)/(K[b].speed-K[a].speed)),cross=abs(want-this.G)>1e-3&&(this.G>1&&this.G<2||want<2!==this.G<2);
  this.G+=clamp(want-this.G,-1,1)*(cross?min(1,dt*2.5/max(1e-6,abs(want-this.G))):1-exp(-12*dt));if(abs(want-this.G)<1e-3)this.G=want;
  const i=min(2,floor(this.G)),f=this.G-i,X=K[i],Y=K[i+1],stride=mix(X.stride,Y.stride,f),ref=stride*mix(X.cad,Y.cad,f);this.mixes=[X,Y,f];
  const s=this.amp=clamp(sqrt(ve/ref),.42,1.12)*(1-.12*smooth(.5,1.7,abs(w))*smooth(1.5,2.3,v));this.cad=ve/(stride*s);this.duty=this.legs.map((_,j)=>mix(X.d[j]*X.stride,Y.d[j]*Y.stride,f)/stride);this.ref=ref;
  const pat=j=>mix(X.pat[j],Y.pat[j],f);this.idle=1-smooth(.05,.42,ve);
  if(ve<.05){if(!this.still)this.seam=true;this.still=true;this.cad=0;return}
  if(this.still){this.still=false;this.seam=true;this.begin(pat,d)}
  // 踩著地:照身體的速度走,不能改。離地:往這個步態該有的節拍靠
  const step=this.cad*dt;this.P+=step;for(const l of this.legs){const e=near(this.P-pat(l.i)-(l.lap+l.phi)),D=this.duty[l.i];let q=step;if(l.phi>D)q+=clamp(e,-.55*step,.85*step);const was=l.phi;l.phi+=q;while(l.phi>=1){l.phi-=1;l.lap++;this.fell(l,d)}l.lift=was<=D&&l.phi>D}
  if(this.P>64){this.P-=64;for(const l of this.legs)l.lap-=64}}
 // 重播別台電腦的熊:步伐對齊送來的相位
 sync(P,dt,skip){if(skip||this.still)return;const e=near(P-this.P),q=abs(e)>.15?e:e*min(1,dt*6);this.P+=q;for(const l of this.legs){l.phi+=q;while(l.phi>=1){l.phi-=1;l.lap++}while(l.phi<0){l.phi+=1;l.lap--}}}
 fell(l,d){this.steps.push({leg:l.i,v:d.v,G:this.G});if(this.steps.length>8)this.steps.shift()}
 // 起步:挑一個相位,讓四隻腳現在的位置離步伐最近。踩著而且落在後面的腳腿會不夠長,所以多扣一點分
 begin(pat,d){let best=1e9,P0=this.P;const o=[0,0,0],keep=this.amp;this.amp=.85;for(let k=0;k<40;k++){const P=k/40;let e=0;for(const l of this.legs){const x=P-pat(l.i),phi=frac(x);this.spot(l,phi,floor(x),d,o);const q=this.p.foot,on=phi<this.duty[l.i],cur=[this.k.rest[l.i][0]+l.off[0],this.k.rest[l.i][2]+l.off[2]],D=(o[0]-cur[0])**2+(o[2]-cur[1])**2,late=max(0,o[2]-cur[1]);e+=on?D*2+late*late*6*(1-phi/this.duty[l.i]*.6):D*.5}if(e<best){best=e;P0=P}}
  this.amp=keep;this.P=P0+floor(this.P)%8;for(const l of this.legs){const x=this.P-pat(l.i);l.lap=floor(x);l.phi=x-l.lap}}
 /* 這隻腳現在該在哪裡(模型座標)。腳的前後位移改成沿著「那個位置實際移動的方向」,所以轉彎時內側步子小、外側步子大,原地踏步轉身也不會滑 */
 spot(l,phi,lap,d,o){const[X,Y,f]=this.mixes,j=l.i,D=this.duty[j],on=phi<D,u=on?phi/D:(phi-D)/(1-D);let x=0,y=0,z=0,mx=0,mz=0;const v=this.tmpv||(this.tmpv=[0,0,0]);
  for(const[g,w]of[[X,1-f],[Y,f]]){if(w<1e-4)continue;const q=on?u*g.d[j]:g.d[j]+u*(1-g.d[j]),t=frac((lap+g.lap[j]+g.c[j]+q)/g.laps);foot(this.k.feet[g.clip],t,j,v);x+=w*v[0];y+=w*v[1];z+=w*v[2];mx+=w*g.mid[j][0];mz+=w*g.mid[j][2]}
  const s=this.amp,e=this.ve||1e-6,ux=d.w*mz/e,uz=(d.v-d.w*mx)/e,L=(z-mz)*s,R=this.k.rest[j][1];o[0]=mx+(x-mx)*s*.8+ux*L;o[1]=R+(y-R)*mix(.6,1,min(1,s));o[2]=mz+uz*L;return on}

 /* ---- 姿勢 ---- */
 compose(d){
  const m=this.m,[X,Y,f]=this.mixes,out=this.out,part=(g,buf)=>{const c=m.clips[g.clip],L=this.legs,psi=l=>{const D=this.duty[l.i],q=l.phi<D?l.phi/D*g.d[l.i]:g.d[l.i]+(l.phi-D)/(1-D)*(1-g.d[l.i]);return l.lap+g.lap[l.i]+g.c[l.i]+q},ref=psi(L[2]);let e=0;for(const l of L)e+=near(psi(l)-ref)/4;
   const T=this.tau[g.clip],P=T&&this.time-T.at<.1?T.p+this.cad*this.dt+near(ref+e-T.p-this.cad*this.dt)*(1-exp(-9*this.dt)):ref+e;this.tau[g.clip]={p:P,at:this.time}; // 身體的相位跟著四隻腳的平均,但不會突然跳
   buf.set(m.bind);m.sample(c.part[0],frac(P/g.laps)*c.duration,buf,true);for(const l of L)m.sample(c.part[l.i+1],frac(psi(l)/g.laps)*c.duration,buf,true)};
  if(this.idle<1){if(f<.9999)part(X,out);if(f>1e-4){if(f<.9999){part(Y,this.B);m.blend(out,this.B,f)}else part(Y,out)}}
  if(this.idle>0){const I=this.idle<1?this.A:out;m.sample(m.clips[this.p.idle],this.idleT,I);if(this.idle<1)m.blend(out,I,this.idle)}
  for(const l of this.legs)if(l.from){l.fade+=this.dt/.2;if(l.fade>=1){l.from=null;continue}const w=this.w||(this.w=new Float32Array(m.N));w.fill(0);for(const i of l.ids)w[i]=1-smooth(0,1,l.fade);m.blend(out,l.from,w)}
  this.prev.set(out);
  // 腳的目標:步伐、待機、動作依同樣的比重混合
  const o=this.at_;for(const l of this.legs){const on=this.idle<1?this.spot(l,l.phi,l.lap,d,l.F):true;if(this.idle>0){const r=this.k.rest[l.i];if(this.idle>=1)for(let i=0;i<3;i++)l.F[i]=r[i];else if(!this.still)for(let i=0;i<3;i++)l.F[i]=mix(l.F[i],r[i],this.idle*(i===1?0:1))}l.down=this.still?1:on&&l.phi>.012&&l.phi<this.duty[l.i]-.006?1:0}
  this.lookK=1;this.voice=1;this.busy=0;for(const n of this.layers){if(n.w<=0)continue;const F=this.k.feet[n.clip],c=m.clips[n.clip];m.sample(c,n.t,this.tmp);m.blend(out,this.tmp,n.w);const x=round(clamp(n.t/c.duration)*(F.f-1));
   for(const l of this.legs){foot(F,n.t/c.duration,l.i,o);for(let i=0;i<3;i++)l.F[i]=mix(l.F[i],o[i],n.w);l.down=mix(l.down,F.down[x*4+l.i],n.w)}
   this.lookK=mix(this.lookK,n.look,n.w);this.busy=mix(this.busy,1,n.w);if(n.jaw)this.voice*=1-n.w}
  // 起步、停下的那一刻目標換了:差多少先記在位移裡,腳不會跳
  for(const l of this.legs){const f0=l.F0||(l.F0=[0,0,0]);if((this.seam||l.seam)&&l.seen)for(let i=0;i<3;i++)l.off[i]+=f0[i]-l.F[i];for(let i=0;i<3;i++)f0[i]=l.F[i];l.seen=true;l.seam=false}this.seam=false;
  // 嘴巴:麥克風、喘氣。攻擊、咬、威嚇的時候由動作自己決定
  const open=max(clamp(d.jaw||0),(d.tired||0)*(.16+.1*sin(this.time*8.5)))*this.voice;if(open>.004){const j=this.b.jaw*S+3;out.set(Q.norm(Q.mul(Array.from(out.subarray(j,j+4)),Q.part(this.k.jaw,open*.85))),j)}}
 /* ---- 重量:加速時身體往後沉、煞車時重心往後坐、轉彎往內側斜而且脊椎跟著彎;頭先轉過去 ---- */
 procedural(dt,d){
  const B=this.body,b=this.b;B.fk(this.out);const acc=d.acc||0,go=1-this.busy*.75,W=[clamp(d.v*d.w*.026,-.14,.14)*go,(acc>0?-min(acc,4)*.014:min(-acc,6)*.004)*go,clamp(d.w*.24,-.4,.4)*go,(acc<0?min(-acc,6.5)*.021:0)*go],h=min(dt,.033);
  for(let i=0;i<4;i++){this.leanV[i]+=((W[i]-this.lean[i])*(i===2?70:58)-this.leanV[i]*(i===2?11:8.6))*h;this.lean[i]+=this.leanV[i]*h}
  const[roll,pitch,bend,sit]=this.lean;if(abs(roll)+abs(pitch)+abs(sit)>1e-4){B.turn(b.pelvis,Q.mul(Q.axis(0,0,1,-roll),Q.axis(1,0,0,pitch)));B.shift(b.pelvis,[roll*.3,-abs(roll)*.05-sit*.45,-sit])}
  if(abs(bend)>1e-4){for(const i of b.spine)B.turn(i,Q.axis(0,1,0,bend*.24));B.turn(b.neck,Q.axis(0,1,0,bend*.3))}
  // 喘氣:胸口起伏
  if(d.tired>.02){const q=sin(this.time*8.5)*.018*d.tired;B.turn(b.chest,Q.axis(1,0,0,q));B.shift(b.neck,[0,q*.4,0])}
  // 看東西:有慣性的彈簧。轉彎時頭先轉
  const g=this.p.gaze,lk=d.look||[0,0,0],K=(lk[2]??1)*this.lookK,to=[clamp(lk[0],-g.yaw,g.yaw)*K,clamp(lk[1],-g.down,g.up)*K];for(let i=0;i<2;i++){this.lookV[i]=clamp(this.lookV[i]+((to[i]-this.look[i])*48-this.lookV[i]*12.5)*h,-3.6,3.6);this.look[i]+=this.lookV[i]*h}
  const y=this.look[0]-bend*.45*clamp(1-this.busy),p=this.look[1],side=a=>[cos(a),0,-sin(a)];if(abs(y)+abs(p)>1e-4){if(abs(y)>.35)B.turn(b.chest,Q.axis(0,1,0,(y-Math.sign(y)*.35)*.22));B.turn(b.neck,Q.mul(Q.axis(...side(y*.4),-p*.42),Q.axis(0,1,0,y*.42)));B.turn(b.head,Q.mul(Q.axis(...side(y),-p*.58),Q.axis(0,1,0,y*.5)))}
  // 出掌、咬的時候,上半身對準目標(角度有限)
  const A=d.aim;this.free=null;if(A&&(A[0]||A[1])){const c=d.act?.clip||'',arm=c.startsWith('Swipe')?this.m.id['Arm.'+c.slice(-1)]:null;this.free=arm;B.turn(b.spine[1],Q.axis(0,1,0,A[0]*.5));B.turn(b.chest,Q.axis(0,1,0,A[0]*.5));if(A[1]){ // 目標比較低(貓、倒在地上的人):上半身壓下去,揮掌的那隻手往下打
   B.turn(b.chest,Q.axis(1,0,0,-A[1]*(arm?.34:.36)));B.turn(arm||b.neck,Q.axis(1,0,0,-A[1]*(arm?.8:.92)))}}}

 /* ---- 腳掌貼地:踩著地的腳固定在世界上的同一點、朝同一個方向;地面有高低時腳跟著地面 ---- */
 plant(dt,d,detail){
  const B=this.body,{p,q,k}=d.place,iq=Q.inv(q),R=this.p.foot,out=v=>{const r=Q.rot(q,v);return[p[0]+r[0]*k,p[1]+r[1]*k,p[2]+r[2]*k]},into=w=>Q.rot(iq,[(w[0]-p[0])/k,(w[1]-p[1])/k,(w[2]-p[2])/k]),stand=this.still&&!(d.act&&this.busy>.02),busy=this.legs.some(l=>l.step);let pick=null;
  for(const l of this.legs){const F=l.F,hit=l.down>.5,most=R.reach[l.front?0:1];if(!hit)l.skip=false;
   if(hit&&!l.skip){
    if(!l.lock){l.lock=out([F[0]+l.off[0],0,F[2]+l.off[2]]);l.turn=this.aw-l.yaw;l.step=null}
    const c=into(l.lock);let ox=c[0]-F[0],oz=c[2]-F[2];const n=hypot(ox,oz);
    if(!stand&&n<=most&&(n>.1||this.G>1&&this.G<2||l.phi>this.duty[l.i]*.72)&&this.far(l,F[0]+ox,F[1],F[2]+oz)){l.skip=true;l.lock=null;if(this.busy<.02&&this.idle<.5&&l.phi<this.duty[l.i]){l.phi=this.duty[l.i]+.002;l.seam=true;l.fade=0;l.from=this.prev.slice();this.early=(this.early||0)+1}} // 腿伸直了還不夠長:提早抬腳
    else if(n>most){if(stand){ox*=most/n;oz*=most/n;l.lock=out([F[0]+ox,0,F[2]+oz])}else{l.skip=true;l.lock=null;this.slip=(this.slip||0)+1}} // 跟不上了:抬起來換位置,不用拖的
    if(!l.skip){l.off[0]=ox;l.off[2]=oz;l.yaw=wrap(this.aw-l.turn);
     if(l.step){const e=l.step;e.t+=dt/R.time;const u=smooth(0,1,e.t);l.off[0]=e.x*(1-u);l.off[2]=e.z*(1-u);l.off[1]=sin(PI*clamp(e.t))*R.lift;l.yaw=e.y*(1-u);l.lock=out([F[0]+l.off[0],0,F[2]+l.off[2]]);l.turn=this.aw-l.yaw;if(e.t>=1){l.step=null;this.fell(l,d)}}
     else{l.off[1]=damp(l.off[1],0,14,dt);if(stand&&this.idle>=1&&!this.layers.length&&(n>R.slack||abs(l.yaw)>.3)){const c=n+abs(l.yaw)*.2;if(!pick||c>pick.c)pick={l,c}}}}}
   if(!hit||l.skip){l.lock=null;l.step=null;const e=1-exp(-dt*9);l.off[0]-=l.off[0]*e;l.off[2]-=l.off[2]*e;l.yaw=damp(l.yaw,0,8,dt);l.off[1]=damp(l.off[1],l.skip?.05:0,12,dt)}
   l.on=hit&&!l.skip&&!l.step;
   // 地面高低
   const X=F[0]+l.off[0],Z=F[2]+l.off[2],w=out([X,0,Z]);let g=0;if(detail>1&&d.ground){const y=d.ground(w,l);if(y!=null){g=(y-w[1])/k;if(abs(g)>R.uneven)g=0}}l.g=damp(l.g,g,l.on?26:15,dt);
   const T=B.pos(l.toe),up=Q.rot(iq,[0,l.g,0]),G=[X+up[0],max(F[1]+l.off[1],min(F[1],this.k.rest[l.i][1]))+up[1],Z+up[2]];l.W=w;l.toeAt=G;if(l.a===this.free&&!hit){const u=clamp((abs(d.aim[0])+abs(d.aim[1]))*8);for(let i=0;i<3;i++)G[i]=mix(G[i],T[i],u);G[1]=max(G[1],this.k.rest[l.i][1]+.02+up[1])} // 揮出去的那隻手照瞄準的方向走,不拉回原本的軌跡
   
   const C=B.pos(l.c),r=[C[0]-T[0],C[1]-T[1],C[2]-T[2]],y=clamp(-l.yaw,-.7,.7),c1=abs(y)>.004?Q.rot(Q.axis(0,1,0,y),r):r,to=[G[0]+c1[0],G[1]+c1[1],G[2]+c1[2]];
   if(abs(to[0]-C[0])+abs(to[1]-C[1])+abs(to[2]-C[2])>3e-4)B.reach(l.a,l.b,l.c,l.hinge,to);if(abs(y)>.004)B.turn(l.c,Q.axis(0,1,0,y))}
  if(pick&&!busy){const l=pick.l;l.step={t:0,x:l.off[0],z:l.off[2],y:l.yaw}}}
 far(l,x,y,z){const B=this.body,A=B.pos(l.a),b=B.pos(l.b),C=B.pos(l.c),T=B.pos(l.toe),L=hypot(b[0]-A[0],b[1]-A[1],b[2]-A[2])+hypot(C[0]-b[0],C[1]-b[1],C[2]-b[2]);return hypot(x+C[0]-T[0]-A[0],y+C[1]-T[1]-A[1],z+C[2]-T[2]-A[2])>L*.985}
 // 骨頭上的一點在世界的哪裡
 point(place,bone,v){const B=this.body,i=typeof bone==='string'?this.m.id[bone]:bone,a=B.pos(i),r=v?Q.rot(B.rot(i),v):[0,0,0],w=Q.rot(place.q,[a[0]+r[0],a[1]+r[1],a[2]+r[2]]),k=place.k;return[place.p[0]+w[0]*k,place.p[1]+w[1]*k,place.p[2]+w[2]*k]}
 forget(){for(const l of this.legs){l.lock=l.step=null;l.off.fill(0);l.yaw=0;l.skip=false}this.layers.length=0}
}
BEAR.Motion=Motion;BEAR.study=study;
})();
