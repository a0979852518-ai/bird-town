/* 大型鳥的動畫。輸入是物理算出來的狀態(速度、左右翼、側傾、失速…),輸出整副骨架。
   一層一層疊:基本動作 → 側傾 → 強力拍翼 → 左右翼各自收展、抬壓、翼面角度 → 尾羽 → 頭 → 腳掌貼地。
   身體的側傾、俯仰、位移都由物理負責,動畫裡同樣的成分會拿掉,不會加兩次。骨架載入器和貓共用(cat/rig.js),設定完全分開。 */
(function(){'use strict';
const R=window.RAPTOR=window.RAPTOR||{},PET=window.PET,{Q,POSE:S,Body,math:{clamp,mix,smooth,wrap,damp}}=PET,{sin,cos,hypot,max,min,abs,atan2,exp,PI,sqrt,sign}=Math;

// 先算好:腳什麼時候著地、拍翼每一刻往下的力道
function study(model,P){
 if(model.raptor)return model.raptor;const body=new Body(model),pose=model.pose(),g=model.parts[0].geometry,pos=g.attributes.position.array,J=g.attributes.skinIndex.array,W=g.attributes.skinWeight.array,out={feet:{},beat:{}},inv=model.inverse;
 const soles=['L','R'].map(s=>{const own=new Set(P.toes.map(b=>model.joints.indexOf(model.id[b+'.'+s]))),L=[];for(let i=0;i<pos.length/3;i++){let w=0;for(let k=0;k<4;k++)if(own.has(J[i*4+k]))w+=W[i*4+k];if(w>.6)L.push(i)}return L.sort((a,b)=>pos[a*3+1]-pos[b*3+1]).filter((v,i,A)=>i%max(1,A.length*.4/14|0)===0).slice(0,14)});
 const point=v=>{let y=0,x0=pos[v*3],y0=pos[v*3+1],z0=pos[v*3+2];for(let k=0;k<4;k++){const w=W[v*4+k];if(!w)continue;const e=J[v*4+k],i=model.joints[e],q=e*16;y+=w*(Q.rot(body.rot(i),[inv[q]*x0+inv[q+4]*y0+inv[q+8]*z0+inv[q+12],inv[q+1]*x0+inv[q+5]*y0+inv[q+9]*z0+inv[q+13],inv[q+2]*x0+inv[q+6]*y0+inv[q+10]*z0+inv[q+14]])[1]+body.gp[i*3+1])}return y};
 for(const n of['LookAround','Walk','GroundLaunch','PerchLaunch','Landing']){const c=model.clips[n],f=c.frames,at=new Float32Array(f*6),down=new Uint8Array(f*2);for(let i=0;i<f;i++){model.sample(c,c.duration*i/(f-1),pose);body.fk(pose);['L','R'].forEach((s,k)=>{at.set(body.pos(model.id[P.leg[2]+'.'+s]),i*6+k*3);let y=9;for(const v of soles[k])y=min(y,point(v));down[i*2+k]=y<.014?1:0})}out.feet[n]={at,down,f,T:c.duration}}
 for(const[n,a,b]of P.beats){const c=model.clips[n],f=c.frames,h=[],o=new Float32Array(f);for(let i=0;i<f;i++){model.sample(c,c.duration*i/(f-1),pose);body.fk(pose);h.push((body.pos(model.id['Primaries.L'])[1]+body.pos(model.id['Primaries.R'])[1])/2-body.pos(model.id['Shoulder.L'])[1])}let sum=0,m=0;for(let i=1;i<f-1;i++){const v=max(0,(h[i-1]-h[i+1])*30);o[i]=i/60>=a-.05&&i/60<=b+.05?v:0;if(i/60>=a&&i/60<=b){sum+=o[i];m++}}for(let i=0;i<f;i++)o[i]/=sum/m;out.beat[n]=o}
 body.tex.dispose();return model.raptor=out}

class Motion{
 constructor(model,p){
  this.m=model;this.p=p;this.body=new Body(model);const id=n=>{const i=model.id[n];if(i===undefined)throw Error('骨架裡沒有 '+n);return i};this.info=study(model,p);
  this.b={body:id(p.body),neck:id(p.neck),head:id(p.head),tail:id(p.tail),fan:p.fan.map(id)};const under=n=>[id(n),...model.below[id(n)]];
  this.wing=['L','R'].map(s=>({s:s==='L'?1:-1,ids:p.wing.map(b=>id(b+'.'+s)),all:under(p.wing[0]+'.'+s)}));this.legs=['L','R'].map(s=>({a:id(p.leg[0]+'.'+s),b:id(p.leg[1]+'.'+s),c:id(p.leg[2]+'.'+s),all:under(p.leg[0]+'.'+s),lock:null,off:[0,0,0],g:0}));for(const l of this.legs)l.hinge=this.body.hinge(l.a,l.b,l.c);
  const mask=ids=>{const w=new Float32Array(model.N);for(const i of ids)w[i]=1;return w};this.mask={wings:this.wing.map(w=>mask(w.all)),legs:mask(this.legs.flatMap(l=>l.all)),noBody:(()=>{const w=new Float32Array(model.N).fill(1);w[this.b.body]=0;w[id(p.root)]=0;return w})()};
  this.out=model.pose();this.tmp=model.pose();this.tmp2=model.pose();this.old=model.pose();this.fade=1;this.fadeT=.2;this.mode='';this.w=new Float32Array(model.N);
  this.clock=Math.random()*4;this.phase=0;this.walk=0;this.head={y:0,p:0,vy:0,vp:0};this.roll=0;this.blink=0;this.time=0;
  const e=p.eyes.map(id),c=model.clips.LookAround;this.lids=c.tracks.filter(t=>e.includes(t.node)&&t.at%S>=7)}
 clip(n,t,out,loop){const c=this.m.clips[n];return this.m.sample(c,loop?((t%c.duration)+c.duration)%c.duration:clamp(t,0,c.duration),out)}
 beat(n,t){const b=this.info.beat[n],x=clamp(t*60,0,b.length-1.001),i=x|0;return mix(b[i],b[i+1],x-i)}
 part(a,b,mask,k){for(let i=0;i<this.w.length;i++)this.w[i]=mask[i]*k;this.m.blend(a,b,this.w)}
 // 收翅的姿勢:用 Landing 最後把翅膀收起來的那一段,從張開到收好
 folded(e,out){return this.clip('Landing',mix(this.p.fold[1],this.p.fold[0],clamp(e)),out)}

 /* d:{mode ground|launch|perch|air|land, t 起飛降落動畫播到幾秒, v 地面速度, turn, open 走路時張翅 0~1, burst:{t,w}, wing:[{ext,lift,inc}×2], bank 側傾指令, tail:{spread,pitch}, stall, brake, legs, load, wind,
      place:{p,q,k}, look:{yaw,pitch} 相對身體, ground(w)→高低差, moving 腳要不要固定} */
 update(dt,d){
  const m=this.m,P=this.p,B=this.body,out=this.out,tmp=this.tmp;this.time+=dt;this.last=d;
  if(d.mode!==this.mode){this.old.set(this.out);this.fade=this.mode?0:1;this.fadeT=P.fades[this.mode+'>'+d.mode]??P.fades['>'+d.mode]??.22;this.mode=d.mode;if(d.mode==='air')this.clock=0}
  this.clock+=dt;let foot=null,stand=0;
  /* ---- 基本動作 ---- */
  if(d.mode==='ground'){
   const v=abs(d.v||0),nat=P.stride/m.clips.Walk.duration,s=clamp(sqrt(v/nat),1,P.stride_most);this.walk=damp(this.walk,smooth(.03,.16,v+abs(d.turn||0)*.08),9,dt);this.phase=((this.phase+(v+abs(d.turn||0)*.1)*sign(d.v||1)*dt/(P.stride*s))%1+1)%1;this.gear=s;
   this.clip('LookAround',this.clock,out,true);if(this.walk>.001){this.clip('Walk',this.phase*m.clips.Walk.duration,tmp);m.blend(out,tmp,this.walk)}
   if(d.open>.001){this.clip('GroundLaunch',P.launch.open,tmp);for(const w of this.mask.wings)this.part(out,tmp,w,smooth(0,1,d.open))}
   foot=[{n:'LookAround',t:this.clock%m.clips.LookAround.duration,w:1-this.walk},{n:'Walk',t:this.phase*m.clips.Walk.duration,w:this.walk,s}];stand=1}
  else if(d.mode==='launch'||d.mode==='perch'){const L=P[d.mode];this.clip(L.clip,d.t,out);if(d.t<L.off+.05){foot=[{n:L.clip,t:d.t,w:1,s:d.stretch||1}];stand=1}}
  else if(d.mode==='land'){this.clip('Landing',d.t,out);if(d.touch){foot=[{n:'Landing',t:d.t,w:1,s:d.stretch||1}];stand=1}}
  else{
   this.clip('Glide',this.clock,out,true);
   // 側傾:BankLeft / BankRight 播到對應的深度,只取翅膀、尾巴、頭的動作,身體的側傾交給物理
   const b=d.bank||0,k=clamp(abs(b)/P.bank_full);if(k>.02){this.clip(b>0?'BankLeft':'BankRight',P.bank_peak*k,tmp);this.part(out,tmp,this.mask.noBody,smooth(.02,.3,k))}
   if(d.brake>.01){this.clip('Landing',P.brake_pose,tmp);this.part(out,tmp,this.mask.noBody,smooth(0,1,d.brake)*.75)}
   if(d.legs>.01){this.clip('Landing',P.legs_pose,tmp);this.part(out,tmp,this.mask.legs,smooth(0,1,d.legs))}
   if(d.burst&&d.burst.w>0){this.clip('PowerBurst',d.burst.t,tmp);m.blend(out,tmp,d.burst.w)}}
  const fly=d.mode==='air'?1:d.mode==='launch'||d.mode==='perch'?smooth(P[d.mode].off,P[d.mode].off+.5,d.t)*.8:d.mode==='land'?(d.touch?0:smooth(1.4,.6,d.t)):0;this.fly=damp(this.fly??fly,fly,10,dt);
  // 收翅:左右各自
  if(d.wing&&fly>0)d.wing.forEach((q,i)=>{const e=clamp(q.ext);if(e<.985){this.folded(e,tmp);this.part(out,tmp,this.mask.wings[i],fly*smooth(1,P.fold_full,e))}});
  if(this.fade<1){this.fade=min(1,this.fade+dt/this.fadeT);const u=smooth(0,1,this.fade);tmp.set(this.old);m.blend(tmp,out,u);out.set(tmp)}
  B.fk(out);
  if(fly>0||this.fly>.01)this.air(dt,d,this.fly);
  if(stand)this.sway(d);if(d.tailUp>.01)B.turn(this.b.tail,Q.axis(1,0,0,d.tailUp));if(d.peck>.01){B.turn(this.b.body,Q.axis(1,0,0,.62*d.peck));B.turn(this.b.neck,Q.axis(1,0,0,.85*d.peck));B.turn(this.b.head,Q.axis(1,0,0,.5*d.peck))}this.look(dt,d);
  if(foot&&this.fade>.02)this.plant(dt,d,foot);else for(const l of this.legs){l.lock=null;l.off.fill(0);l.g=damp(l.g,0,8,dt)}
  B.commit()}

 /* 翅膀:抬升、下壓、翼面角度分配到肩、肘、腕;被升力往上彎;翼尖跟著氣流微微抖,失速時抖得很厲害 */
 air(dt,d,k){
  const B=this.body,P=this.p,t=this.time,F=Q.rot(B.rot(this.b.body),this.m.raptorZ||(this.m.raptorZ=(()=>{const o=this.m.pose();this.clip('Glide',0,o);const b=new Body(this.m);b.fk(o);b.tex.dispose();return Q.rot(Q.inv(b.rot(this.b.body)),[0,0,1])})())),X=[1,0,0],st=d.stall||0,vib=(.35+.65*clamp((d.air||0)/20))*(1+(d.gust||0)); // F:身體的前方(模型座標)
  if(d.wing)this.wing.forEach((w,i)=>{const q=d.wing[i],s=w.s,e=clamp(q.ext),up=(q.lift-P.flight.dihedral)*k,inc=clamp(q.inc*P.inc_show,-.4,.4)*k,flap=st*(sin(t*(23+s*3)+s)*.10+sin(t*(37-s*4)+s*2)*.05),ids=w.ids;
   P.bend.forEach((b,j)=>{const a=(up*b[0]+flap*b[1]+sin(t*(5.1+j*.7)+s*1.3+j)*.0045*b[1]*vib+sin(t*(11.3+j)+s*2)*.0022*b[1]*vib)*mix(.35,1,e)*s,c=-inc*b[2];if(abs(a)+abs(c)<1e-5)return;B.turn(ids[j],Q.mul(Q.axis(...F,a),Q.axis(...X,c)))})});
  const T=d.tail;if(T){const tw=clamp(-(d.bank||0)*.45,-.4,.4)*k,pi=clamp(T.pitch*.55,-.35,.35)*k;B.turn(this.b.tail,Q.mul(Q.axis(...F,tw+sin(t*3.1)*.006*vib),Q.axis(...X,-pi+sin(t*4.3)*.006*vib)));const U=Q.rot(B.rot(this.b.tail),this.m.raptorT||(this.m.raptorT=(()=>{const o=this.m.pose();this.clip('Glide',0,o);const b=new Body(this.m);b.fk(o);b.tex.dispose();return Q.rot(Q.inv(b.rot(this.b.tail)),[0,1,0])})()));
   this.b.fan.forEach((i,j)=>B.turn(i,Q.axis(...U,-(j-3)/3*(T.spread-.3)*P.fan_open*k+sin(t*6+j)*.004*vib)))}}
 // 走路時身體左右晃
 sway(d){const B=this.body,a=this.walk*(d.mode==='ground'?1:0);if(a<.01)return;const s=sin(this.phase*PI*2+this.p.sway[2]);B.turn(this.b.body,Q.mul(Q.axis(0,0,1,s*this.p.sway[0]*a),Q.axis(0,1,0,s*this.p.sway[0]*-.7*a)));B.shift(this.b.body,[-s*this.p.sway[1]*a,0,0])}
 // 頭:看向玩家的視線;飛行時身體側傾,頭保持水平
 look(dt,d){const B=this.body,h=this.head,L=d.look||{yaw:0,pitch:0},most=d.mode==='ground'?1.15:.75,wy=clamp(abs(L.yaw)>2.4?0:L.yaw,-most,most),wp=clamp(L.pitch,-.6,.5),q=min(dt,.03),k=70,c=14;h.vy=clamp(h.vy+((wy-h.y)*k-h.vy*c)*q,-6,6);h.y+=h.vy*q;h.vp=clamp(h.vp+((wp-h.p)*k-h.vp*c)*q,-5,5);h.p+=h.vp*q;this.roll=damp(this.roll,clamp(d.level||0,-.75,.75),9,dt);const w=d.lookW??1,y=h.y*w,p=h.p*w,r=this.roll;
  if(abs(y)+abs(p)+abs(r)<1e-4)return;const side=a=>[cos(a),0,-sin(a)];B.turn(this.b.neck,Q.mul(Q.axis(0,0,1,r*.45),Q.mul(Q.axis(...side(y*.4),-p*.4),Q.axis(0,1,0,y*.42))));B.turn(this.b.head,Q.mul(Q.axis(0,0,1,r*.55),Q.mul(Q.axis(...side(y),-p*.6),Q.axis(0,1,0,y*.58))))}
 /* 腳掌:踩著地的腳固定在世界上同一點;步子比原動作大的時候用 IK 補 */
 plant(dt,d,list){
  const B=this.body,g=d.place,k=g.k,iq=Q.inv(g.q),out=v=>{const r=Q.rot(g.q,v);return[g.p[0]+r[0]*k,g.p[1]+r[1]*k,g.p[2]+r[2]*k]},into=p=>Q.rot(iq,[(p[0]-g.p[0])/k,(p[1]-g.p[1])/k,(p[2]-g.p[2])/k]);
  this.legs.forEach((l,i)=>{let D=[0,0,0],on=0,tot=0;for(const q of list){if(q.w<=0)continue;const F=this.info.feet[q.n],x=clamp(q.t/F.T)*(F.f-1),a=min(F.f-2,x|0),f=x-a,A=a*6+i*3,z0=this.p.hip,z=mix(F.at[A+2],F.at[A+8],f);D[0]+=q.w*mix(F.at[A],F.at[A+6],f);D[1]+=q.w*mix(F.at[A+1],F.at[A+7],f);D[2]+=q.w*(z0+(z-z0)*(q.s||1));on+=q.w*F.down[(f<.5?a:a+1)*2+i];tot+=q.w}D=D.map(v=>v/tot);on/=tot;
   if(on>.6){if(!l.lock)l.lock=out([D[0]+l.off[0],0,D[2]+l.off[2]]);const a=into(l.lock);let x=a[0]-D[0],z=a[2]-D[2],n=hypot(x,z);if(n>.13){if(abs(d.v||0)>.05||abs(d.turn||0)>.1){l.lock=null;x*=.13/n;z*=.13/n}else{x*=.13/n;z*=.13/n;l.lock=out([D[0]+x,0,D[2]+z])}}l.off[0]=x;l.off[2]=z}
   else{l.lock=null;const a=1-exp(-dt*13);l.off[0]*=1-a;l.off[2]*=1-a}
   let gy=0;if(d.ground){const y=d.ground(out([D[0]+l.off[0],0,D[2]+l.off[2]]));if(y!=null&&abs(y)<.22)gy=y/k}l.g=damp(l.g,gy,16,dt);
   l.to=[D[0]+l.off[0],D[1]+l.g,D[2]+l.off[2]];l.on=on>.6;l.world=l.lock});
  // 步子大、腿快打直時,身體往下沉一點,踩著的腳才不會被拖著走
  let low=0;for(const l of this.legs){l.need=0;if(!l.on)continue;const A=B.pos(l.a),K=B.pos(l.b),C=B.pos(l.c),L=(hypot(A[0]-K[0],A[1]-K[1],A[2]-K[2])+hypot(K[0]-C[0],K[1]-C[1],K[2]-C[2]))*.972,h=hypot(A[0]-l.to[0],A[2]-l.to[2]);l.need=A[1]-l.to[1]-sqrt(max(.0004,L*L-h*h));low=max(low,l.need)}
  low=clamp(low,0,.1);this.hold=max(low,(this.hold||0)*exp(-dt*.7));this.sink=damp(this.sink||0,this.hold*.92,9,dt);if(this.sink>.0005)B.shift(this.b.body,[0,-this.sink,0]);
  for(const l of this.legs){const F=B.pos(l.c),t=l.to,over=l.need-this.sink;if(over>.003&&l.on&&d.mode==='ground'){l.lock=null;l.on=false;t[1]+=min(.1,over*1.4)} // 腿已經拉到底:後腳提早離地、前腳晚一點踩下
   if(abs(t[0]-F[0])+abs(t[1]-F[1])+abs(t[2]-F[2])>3e-4)B.reach(l.a,l.b,l.c,l.hinge,t)}}
}
R.Motion=Motion;R.study=study;
})();
