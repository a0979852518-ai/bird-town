/* 四足動物 3/4:動作。狀態機 + CrossFade + 依速度混合步態 + 重心 + 看東西 + 腳掌貼地。
   全部用秒(deltaTime)推進,和 FPS 無關。 */
(function(){'use strict';
const PET=window.PET,{Q,POSE:S,Body,Tail,math:{clamp,mix,smooth,wrap,damp}}=PET,{sin,cos,hypot,max,min,abs,atan2,exp,sqrt,log,sign,floor,PI}=Math;

/* 先把每段動作的「腳掌位置」和「有沒有踩地」算好,同品種共用一次 */
function study(model,P){
 if(model.feet)return model.feet;const legs=P.legs,g=model.parts[0].geometry,pos=g.attributes.position.array,J=g.attributes.skinIndex.array,W=g.attributes.skinWeight.array,body=new Body(model),pose=model.pose();
 const soles=legs.map(l=>{const own=new Set([model.id[l.paw],...model.below[model.id[l.paw]]].map(i=>model.joints.indexOf(i))),L=[];for(let i=0;i<pos.length/3;i++){let w=0;for(let k=0;k<4;k++)if(own.has(J[i*4+k]))w+=W[i*4+k];if(w>.95)L.push(i)}return L.sort((a,b)=>pos[a*3+1]-pos[b*3+1]).filter((v,i,A)=>i%max(1,A.length*.35/10|0)===0).slice(0,10)});
 const inv=model.inverse,point=(v)=>{let y=0;const x0=pos[v*3],y0=pos[v*3+1],z0=pos[v*3+2];for(let k=0;k<4;k++){const w=W[v*4+k];if(!w)continue;const e=J[v*4+k],i=model.joints[e],q=e*16,a=[inv[q]*x0+inv[q+4]*y0+inv[q+8]*z0+inv[q+12],inv[q+1]*x0+inv[q+5]*y0+inv[q+9]*z0+inv[q+13],inv[q+2]*x0+inv[q+6]*y0+inv[q+10]*z0+inv[q+14]];y+=w*(Q.rot(body.rot(i),a)[1]+body.gp[i*3+1])}return y};
 const gait=new Map(Object.values(P.states).flatMap(s=>[...(s.gaits||[]),...(s.wide||[])].map(g=>[g.clip,g.steps||1]))),out={}; // 步態的動作 → 這段動作裡有幾步
 for(const n in model.clips){const c=model.clips[n];if(c.touched[model.id[P.root]]===0&&!c.touched[model.id[legs[0].a]])continue; // 只有尾巴的動作沒有腳
  const f=min(c.frames,Math.round(c.duration*120)+1),K=gait.get(n)||1,paw=new Float32Array(f*12),down=new Uint8Array(f*4);for(let i=0;i<f;i++){model.sample(c,c.duration*i/(f-1),pose);body.fk(pose);legs.forEach((l,k)=>{paw.set(body.pos(model.id[l.paw]),i*12+k*3);let y=9;for(const v of soles[k])y=min(y,point(v));down[i*4+k]=y<P.height*.018?1:0})}
  // 步態:剛碰地和剛要離地時腳掌的速度還不對,不算踩穩
  if(gait.has(n))for(let k=0;k<4;k++){const L=[],dt=c.duration/(f-1),vz=i=>(paw[((i+1)%(f-1))*12+k*3+2]-paw[((i+f-2)%(f-1))*12+k*3+2])/(2*dt);for(let i=0;i<f-1;i++)if(down[i*4+k])L.push(vz(i));const med=L.sort((a,b)=>a-b)[L.length>>1];for(let i=0;i<f;i++)if(down[i*4+k]&&abs(vz(i%(f-1))-med)>abs(med)*.22)down[i*4+k]=0}
  // 每隻腳:踩地的中心時間 c、佔一步多少 d(一段動作有好幾步時取平均),以及踩地時前後走到哪裡(放大步子時要用)
  const hold=gait.has(n)?legs.map((l,k)=>{const F=f-1,runs=[];for(let i=0,run=0;i<2*F;i++){run=down[(i%F)*4+k]?min(run+1,F):0;if(run&&(run===F||!down[((i+1)%F)*4+k]))runs.push([i,run])}
   const best=runs.sort((a,b)=>b[1]-a[1]).filter((r,i,A)=>A.findIndex(q=>(q[0]-r[0])%F===0)===i).slice(0,K).map(([e,len])=>{const z=[];for(let i=0;i<len;i++)z.push(paw[((e-i)%F)*12+k*3+2]);const a=min(...z),b=max(...z);return{c:(e-(len-1)/2)/F*K%1,d:len/F*K,mid:(a+b)/2,end:l.front?b:a}});
   const avg=j=>best.reduce((s,q)=>s+q[j],0)/best.length,c0=best[0].c;return{c:(c0+best.reduce((s,q)=>s+q.c-c0-Math.round(q.c-c0),0)/best.length+1)%1,d:avg('d'),mid:avg('mid'),end:avg('end')}}):null;
  out[n]={paw,down,f,T:c.duration,hold,steps:K}}
 body.tex.dispose();return model.feet=out}

class Motion{
 constructor(model,profile){
  this.m=model;this.p=profile;this.body=new Body(model);const id=n=>{const i=model.id[n];if(i===undefined)throw Error('骨架裡沒有 '+n);return i};
  this.b={root:id(profile.root),pelvis:id(profile.pelvis),spine:profile.spine.map(id),neck:id(profile.neck),head:id(profile.head),ears:profile.ears.map(id),eyes:profile.eyes.map(id)};
  this.legs=profile.legs.map(l=>({a:id(l.a),b:id(l.b),c:id(l.c),paw:id(l.paw),off:[0,0,0],lock:null,step:null,g:[0,0,0],down:true,front:l.front}));for(const l of this.legs)l.hinge=this.body.hinge(l.a,l.b,l.c);
  this.feet=study(model,profile);this.tail=new Tail(model,profile.tail,profile.tailOptions);
  this.lag=new Float32Array(model.N);this.tail.ids.forEach((i,k)=>this.lag[i]=k/(this.tail.n-1)*.2); // 換動作時,尾巴由根到尖晚 0~0.2 秒跟上
  this.bufs=[model.pose(),model.pose(),model.pose()];this.out=model.pose();this.w=new Float32Array(model.N);
  const eyes=new Set(this.b.eyes),idle=model.clips[profile.blink];this.blink=idle?{...idle,tracks:idle.tracks.filter(k=>eyes.has(k.node)&&k.at%S>=7)}:null;this.blinkT=Math.random()*5;
  this.phase=Math.random();this.lap=0;this.nodes=[this.node('Move',0)];this.goal='Move';this.time=0;this.lean=[0,0,0];this.leanV=[0,0,0];this.look={yaw:0,pitch:0,vy:0,vp:0,w:0,seen:0,target:null};this.ear=[0,0].map(()=>({y:0,t:0,next:1+Math.random()*5}));this.speed=0;this.log=[];this.ik=true
 }
 // 步伐往前走 x 步。phase 是這一步走到哪(0~1),lap 是第幾步(有些動作一段裡有好幾步,每步略有不同)
 stride(x){const p=this.phase+x,f=floor(p);this.phase=p-f;this.lap=((this.lap+f)%12+12)%12}
 get state(){return this.nodes[this.nodes.length-1].name} get top(){return this.nodes[this.nodes.length-1]}
 node(name,fade,t){const s=this.p.states[name];if(!s)throw Error('沒有這個狀態 '+name);const loop=s.kind==='loop'||s.kind==='gait';if(s.kind==='manual')t=t??0;return{name,s,fade,age:fade?0:9,t:t??(loop&&!s.fresh?Math.random()*this.m.clips[s.clip||s.idle||s.gaits[0].clip].duration:0),rate:(s.rate||1)*(.94+Math.random()*.12),pose:this.m.pose(),paw:new Float32Array(12),down:new Float32Array(4),slide:new Float32Array(12)}}
 get group(){return this.top.s.to||this.top.s.group}
 // 要求做某個動作;中間該有的過渡(坐下、站起、伏低、起身)會自動排進去
 want(name,again){if(!this.p.states[name])throw Error('沒有這個狀態 '+name);this.goal=name;this.again=!!again}
 // 不走過渡、直接換(起跳、抓住牆、落地這種瞬間的事)
 force(name){this.goal=name;this.again=false;if(this.state!==name)this.go(name)}
 get settled(){return this.state===this.goal&&!this.again}
 get busy(){return this.top.s.kind==='once'}
 // 下一個該播的狀態
 route(){
  const G=this.p.states[this.goal],now=this.group,need=G.group;if(this.state===this.goal&&!this.again)return null;
  if(now===need||G.also?.includes(now))return this.goal;return this.p.bridge[now+'>'+need]||this.p.bridge[now+'>stand']}
 go(name){this.turns=(this.turns||0)+1;const from=this.top,s=this.p.states[name],f=this.p.fades,fade=f[from.name+'>'+name]??f['>'+name]??f[from.name+'>']??.3,low=from.s.to==='low'||from.s.group==='low';
  this.nodes.push(this.node(name,fade,s.kind==='once'?(low&&s.lowStart||0):undefined));if(name===this.goal)this.again=false;this.log.push([this.time,name,fade]);if(this.log.length>80)this.log.shift()}
 /* d:{speed 前進速度(模型單位/秒), turn 轉速(弧度/秒), accel, place:{x,y,z,yaw,scale}, ground(x,z)→高度或 null, look:[x,y,z]|null, mood} */
 update(dt,d,detail=2){
  this.lite=!detail;this.last=d;  this.time+=dt;this.speed=d.speed;this.q=d.place.q||Q.axis(0,1,0,d.place.yaw);const top=this.top,s=top.s;
  // 狀態機:單次動作要播到能接的時間點才換;除了步態以外的動作要先停下來
  const next=(s.kind!=='once'||top.t>=(s.exit??this.m.clips[s.clip].duration-.16))?(s.kind==='once'&&!this.again&&this.state===this.goal?(this.goal=s.next,s.next):this.route()):null;
  if(next&&next!==this.state||next&&this.again){const still=d.speed<.05,q=this.p.states[next];if(q.kind==='gait'||still||q.moving)this.go(next)}
  /* 各層動作往前走 */
  for(const n of this.nodes){n.age+=dt;if(!n.frozen)this.play(n,dt,d)}
  if(this.lite){const n=this.top;this.nodes=[n];n.age=9;this.air=s.kind==='once'&&s.air?clamp((top.t-s.air[0])/(s.air[1]-s.air[0])):0;for(const l of this.legs){l.lock=l.step=null;l.off.fill(0)}return}
  let k=this.nodes.length-1;while(k>0&&this.nodes[k].age<this.nodes[k].fade+.2)k--;if(k>0)this.nodes.splice(0,k);
  while(this.nodes.length>5){const[a,b]=this.nodes,f=b.fade||1e-6,w=smooth(0,1,b.age/f);for(let j=0;j<this.w.length;j++)this.w[j]=this.lag[j]?smooth(0,1,(b.age-this.lag[j])/f):w;this.m.blend(a.pose,b.pose,this.w);for(let j=0;j<12;j++)a.paw[j]=mix(a.paw[j],b.paw[j],w);for(let j=0;j<4;j++)a.down[j]=mix(a.down[j],b.down[j],w);a.slide.fill(0);a.frozen=true;this.nodes.splice(1,1)} // 連續打斷太多次:把最舊的兩層先壓成一張定格
  const out=this.out,paw=this.paw=(this.paw||new Float32Array(12)),down=this.down=(this.down||new Float32Array(4)),slide=new Float32Array(12);
  this.nodes.forEach((n,i)=>{if(!i){out.set(n.pose);paw.set(n.paw);down.set(n.down);slide.set(n.slide);return}const f=n.fade||1e-6,w=smooth(0,1,n.age/f);for(let j=0;j<this.w.length;j++)this.w[j]=this.lag[j]?smooth(0,1,(n.age-this.lag[j])/f):w;this.m.blend(out,n.pose,this.w);for(let j=0;j<12;j++){paw[j]=mix(paw[j],n.paw[j],w);slide[j]=mix(slide[j],n.slide[j],w)}for(let j=0;j<4;j++)down[j]=mix(down[j],n.down[j],w)});
  const air=this.air=s.kind==='once'&&s.air?clamp((top.t-s.air[0])/(s.air[1]-s.air[0])):0;
  if(this.blink&&(s.kind==='gait'&&(this.speed>.03||s.group==='low'||s.hold))){this.blinkT=(this.blinkT+dt)%this.blink.duration;this.m.sample(this.blink,this.blinkT,out,true)}
  const mood=this.mood={...this.p.tails.default,...this.p.tails[this.state],...d.mood};if(s.kind==='gait'&&this.speed>.12)mood.sway=0;
  this.tail.layer(out,mood,dt);
  const B=this.body;B.fk(out);this.weight(dt,d);if(s.hold)B.shift(this.b.pelvis,[0,.0045*sin(this.time*2.5),0]);this.gaze(dt,d,s);if(this.ik&&detail>1)this.plant(dt,d,paw,down,slide);
  const py=B.gp[this.b.pelvis*3+1];this.bob=py*.35;this.tail.physics(B,{...d.place,q:this.q,turn:d.turn,accel:d.accel,bob:this.bob},dt,mood.tension||1);B.commit()
 }
 /* 起步、換步態時,身體很快就換好,但尾巴要慢慢抬起或放下,而且由根到尖一節一節跟上。每一節尾巴自己記住各步態的比重。 */
 tailMix(n,dt,list,at){
  const T=this.tail.ids,m=this.m,K=list.length,W=n.tw;if(!W||W[0].length!==K){n.tw=T.map(()=>list.map(q=>q.w))}const w=n.tw,part=name=>(m.tails=m.tails||{})[name]||(m.tails[name]={...m.clips[name],tracks:m.clips[name].tracks.filter(k=>T.includes(k.node))});
  T.forEach((_,k)=>{const f=1-exp(-dt/(.13+.2*k/T.length));list.forEach((q,j)=>{const from=k?w[k-1][j]:q.w;w[k][j]+=(mix(q.w,from,.7)-w[k][j])*f})});
  let sum=T.map(()=>0),first=true;list.forEach((q,j)=>{if(!w.some(x=>x[j]>.002))return;m.sample(part(q.clip),at(q),this.bufs[2],true);if(first){T.forEach((i,k)=>{for(let o=0;o<S;o++)n.pose[i*S+o]=this.bufs[2][i*S+o];sum[k]=w[k][j]});first=false}else{this.w.fill(0);T.forEach((i,k)=>{sum[k]+=w[k][j];this.w[i]=sum[k]>1e-6?w[k][j]/sum[k]:0});m.blend(n.pose,this.bufs[2],this.w)}})
 }
 /* 比原動作快的時候,不能只把動作加速(看起來會像快轉)。一半靠步頻,一半靠步子:
    amp 每一步跨大一點、hop 踩地的時間縮短(跑的時候四腳離地久一點)。上限是設定裡的 long 和 hop。
    比原動作慢的時候反過來:步子縮小(最小到 short),不會變成慢動作。 */
 gear(g,v){const most=(g.long||1)*(g.hop||1),least=g.short||1,s=most>1||least<1?clamp(max(sqrt(v*this.m.clips[g.clip].duration/(g.steps||1)/g.stride),g.cad?v/(g.stride*g.cad):0),least,most):1,u=s>1?log(s)/log(most):0;return{s,amp:s<1?s:(g.long||1)**u,hop:(g.hop||1)**u,ends:g.ends}}
 // 播放一個狀態:算出姿勢、腳掌該在哪、有沒有踩地
 play(n,dt,d){
  const m=this.m,s=n.s,put=(name,t,w,first,feet=1,z=null)=>{const F=this.feet[name];if(first){n.paw.fill(0);n.down.fill(0)}
   for(let k=0;k<4;k++){let x=clamp(t/F.T);const H=z&&F.hold&&F.hold[k];if(H&&z.hop>1.001){let u=x*F.steps-H.c;const r=Math.round(u);u-=r;const a=H.d/2/z.hop,b=H.d/2,q=abs(u);x=(r+H.c+(q<=a?u*b/a:sign(u)*(b+(q-a)*(.5-b)/(.5-a))))/F.steps;x-=floor(x)}
    x*=F.f-1;const i=min(F.f-2,x|0),f=x-i,A=i*12+k*3,p=[0,1,2].map(j=>mix(F.paw[A+j],F.paw[A+12+j],f));
    if(H){const[dx,dz]=n.dir||[0,1],l=(p[2]-H.mid)*z.amp;p[0]+=dx*l;p[2]=H.mid+(z.ends?(H.mid-H.end)*(z.amp-1)*dz*dz:0)+dz*l}
    for(let j=0;j<3;j++)n.paw[k*3+j]+=w*p[j];n.down[k]+=feet*F.down[(f<.5?i:i+1)*4+k]}};
  n.slide.fill(0);
  if(s.kind==='manual'){ // 時間由外面決定(跳躍的高度交給物理),動作本身的垂直位移拿掉,才不會加兩次
   const r=this.b.root*S+1,c=m.clips[s.clip];if(n===this.top)n.t=clamp(d.clock??n.t,0,c.duration);if(this.lite)return;m.sample(c,n.t,n.pose);put(s.clip,n.t,1,true);const h=n.pose[r]-m.bind[r];n.pose[r]=m.bind[r];for(let j=1;j<12;j+=3)n.paw[j]-=h;if(d.flying||n!==this.top)n.down.fill(d.flying?0:1);return}
  if(s.kind!=='gait'){const c=m.clips[s.clip],t0=n.t;n.t+=dt*n.rate;if(s.kind==='loop')n.t%=c.duration;else n.t=min(n.t,c.duration);if(this.lite){n.had=false;return}m.sample(c,n.t,n.pose);const was=n.had?n.paw.slice():null;put(s.clip,n.t,1,true);if(was&&n.t>=t0)for(let j=0;j<12;j++)n.slide[j]=n.paw[j]-was[j];n.had=true;return}
  // 爬牆:只有一段動作。抓著不動時先把這一步踩完,停在四隻腳都抓住牆的地方
  if(s.hold){const g=s.gaits[0],F=this.feet[g.clip],live=n===this.top;if(live){const v=n.v=d.speed,q=v>.03?clamp((d.side||0)/v,-1,1):0;n.way=v>.03?(d.back?-1:1):n.way||1;const to=[q*n.way,sqrt(1-q*q)];n.dir=n.dir?[damp(n.dir[0],to[0],12,dt),damp(n.dir[1],to[1],12,dt)]:to;
    const lat=abs(n.dir[0]); // 往旁邊跨時手腳伸不了那麼遠,步子縮小、步頻加快
    n.z=this.gear({...g,long:mix(g.long,1,lat)},v);n.z.amp*=1-.32*lat;n.z.s*=1-.32*lat;const grip=[-.015,0,.015].every(e=>{const i=Math.round(((this.phase+e+1)%1)*(F.f-1))*4;return F.down[i]+F.down[i+1]+F.down[i+2]+F.down[i+3]===4});this.cadence=v>.03?v/(g.stride*n.z.s):grip?0:1.2;this.duty=F.hold[0].d/n.z.hop;this.phase=((this.phase+this.cadence*dt*(n.way||1))%1+1)%1;n.phase=this.phase}
   if(this.lite)return;const t=(n.phase||0)*F.T;m.sample(m.clips[g.clip],t,n.pose);put(g.clip,t,1,true,1,n.z);return}
  // 步態:依速度混合待機、走、小跑、跑;步伐週期 = 速度 ÷ 步幅,腳就不會滑
  const live=n===this.top,G=live?(n.G=d.wide&&s.wide||s.gaits):n.G||s.gaits,v=live?(n.v=d.speed):n.v||0,spin=live?(n.spin=abs(d.turn)):n.spin||0;let a=0; // 正在淡出的步態保持當時的速度,姿勢才不會突然變成待機
  while(a<G.length-1&&v>G[a+1].from)a++;const lo=G[a],hi=G[a+1],h=hi?smooth(lo.until,hi.from,v):0,idle=1-smooth(.015,s.start||.15,v+spin*.03),zl=this.gear(lo,v),zh=hi?this.gear(hi,v):zl,stride=mix(lo.stride*zl.s,hi?hi.stride*zh.s:lo.stride*zl.s,h);
  const ic=m.clips[s.idle];n.t=(n.t+dt*n.rate)%ic.duration;if(live){this.cadence=(v+spin*this.p.turnArm)/(stride*max(.4,1-idle));this.stride(this.cadence*dt*(d.back?-1:1));this.duty=mix(lo.duty/zl.hop,hi?hi.duty/zh.hop:lo.duty/zl.hop,h)}
  if(this.lite)return;
  if(live&&idle>=1)this.fresh=true;else if(live&&this.fresh){this.fresh=false;const F=this.feet[lo.clip],I=this.feet[s.idle];let best=1e9;for(let k=0;k<48;k++){const i=Math.round((k/48+lo.phase)%1*(F.f-1));let e=0;for(let j=0;j<4;j++){const dz=F.paw[i*12+j*3+2]-I.paw[j*3+2];e+=F.down[i*4+j]?dz*dz:dz*dz*.25}if(e<best){best=e;this.phase=k/48}}}
  if(live){n.phase=this.phase;n.lap=this.lap}const at=g=>{const K=g.steps||1;return(((n.lap||0)+(n.phase||0)+g.phase)%K)/K*m.clips[g.clip].duration};
  const list=[{clip:s.idle,w:idle},...G.map((g,i)=>({clip:g.clip,g,w:(1-idle)*(i===a?1-h:i===a+1?h:0)}))],when=q=>q.g?at(q.g):n.t;
  if(idle>=1){m.sample(ic,n.t,n.pose);put(s.idle,n.t,1,true);this.tailMix(n,dt,list,when);return}
  m.sample(m.clips[lo.clip],at(lo),n.pose);put(lo.clip,at(lo),1-h,true,h<.5?1:0,zl);if(h>0){m.sample(m.clips[hi.clip],at(hi),this.bufs[0]);m.blend(n.pose,this.bufs[0],h);put(hi.clip,at(hi),h,false,h<.5?0:1,zh)}
  if(idle>0){const p=n.paw.slice(),q=n.down.slice();m.sample(ic,n.t,this.bufs[1]);m.blend(n.pose,this.bufs[1],idle);put(s.idle,n.t,1,true);for(let j=0;j<12;j++)n.paw[j]=mix(p[j],n.paw[j],idle);for(let j=0;j<4;j++)n.down[j]=idle>.93?1:q[j]}
  this.tailMix(n,dt,list,when)
 }
 // 重心:加速時往後坐、煞車時往前傾、轉彎時身體往內側斜,脊椎跟著彎
 weight(dt,d){
  const B=this.body,b=this.b,want=[clamp(d.speed*d.turn*.055,-.17,.17),clamp(-(d.accel||0)*.035,-.1,.1),clamp(d.turn*.16,-.38,.38)];
  for(let i=0;i<3;i++){const k=i===2?60:90;this.leanV[i]+=((want[i]-this.lean[i])*k-this.leanV[i]*(i===2?14:12))*min(dt,.03);this.lean[i]+=this.leanV[i]*min(dt,.03)}
  const[roll,pitch,bend]=this.lean;if(abs(roll)+abs(pitch)+abs(bend)<1e-4)return;
  // +z 是前方、+x 是左側;轉速為正代表往 +x 轉
  B.turn(b.pelvis,Q.mul(Q.axis(0,0,1,-roll),Q.axis(1,0,0,pitch)));B.shift(b.pelvis,[roll*.16,-abs(roll)*.03,pitch*.18]);
  for(const i of b.spine)B.turn(i,Q.axis(0,1,0,bend/b.spine.length*.8));B.turn(b.neck,Q.axis(0,1,0,bend*.4))
 }
 // 看東西:頭先快速轉過去再停住,耳朵比頭快,還會偶爾抖一下
 gaze(dt,d,s){
  const B=this.body,b=this.b,L=this.look,h=B.pos(b.head),free=s.look??1;let wy=0,wp=0;
  this.lift=damp(this.lift||0,d.carry&&s.look!==0?1:0,6,dt);if(this.lift>.01){B.turn(b.neck,Q.axis(1,0,0,-.2*this.lift));B.turn(b.head,Q.axis(1,0,0,.08*this.lift))} // 叼著東西:脖子抬高一點
  if(d.look&&free>0){const g=d.place,t=Q.rot(Q.inv(this.q),[(d.look[0]-g.x)/g.scale,(d.look[1]-g.y)/g.scale,(d.look[2]-g.z)/g.scale]),y=t[1],X=t[0]-h[0],Z=t[2]-h[2],yaw=atan2(X,Z),R=this.p.gaze;
   if(abs(yaw)<R.give){wy=clamp(yaw,-R.yaw,R.yaw);wp=clamp(atan2(y-h[1],hypot(X,Z)),-R.down,R.up)}}
  L.w=damp(L.w,free,6,dt);const q=min(dt,.03),k=95,c=17;L.vy=clamp(L.vy+((wy-L.yaw)*k-L.vy*c)*q,-7,7);L.yaw+=L.vy*q;L.vp=clamp(L.vp+((wp-L.pitch)*k-L.vp*c)*q,-6,6);L.pitch+=L.vp*q;
  const y=L.yaw*L.w,p=L.pitch*L.w,side=a=>[cos(a),0,-sin(a)];
  if(abs(y)+abs(p)>1e-4){if(abs(y)>.5)B.turn(b.spine[b.spine.length-1],Q.axis(0,1,0,(y-Math.sign(y)*.5)*.22));B.turn(b.neck,Q.mul(Q.axis(...side(y*.4),-p*.35),Q.axis(0,1,0,y*.36)));B.turn(b.head,Q.mul(Q.axis(...side(y),-p*.65),Q.axis(0,1,0,y*.6)))}
  b.ears.forEach((i,e)=>{const E=this.ear[e];if((E.next-=dt)<0){E.next=1.5+Math.random()*7;E.t=.2}E.t=max(0,E.t-dt);const out=e?-1:1,left=wy-L.yaw;E.y=damp(E.y,clamp(left*.7+(d.mood?.back||0)*out,-.55,.55),18,dt);const tw=E.t>0?sin((.2-E.t)/.2*PI*2)*.4*out:0;if(abs(E.y+tw)>.002){const up=Q.rot(B.rot(b.head),[0,1,0]);B.turn(i,Q.axis(...up,E.y+tw))}})
 }
 /* 腳掌貼地:踩著地的腳固定在世界上的同一點;停下來後位置不對的腳會抬起來補一小步,不用滑的 */
 plant(dt,d,paw,down,slide){
  const B=this.body,g=d.place,q=this.q,iq=Q.inv(q),k=g.scale,top=this.top.s,slack=top.slack||this.p.foot.slack,out=v=>{const r=Q.rot(q,v);return[g.x+r[0]*k,g.y+r[1]*k,g.z+r[2]*k]},into=p=>Q.rot(iq,[(p[0]-g.x)/k,(p[1]-g.y)/k,(p[2]-g.z)/k]),moving=top.kind==='gait'&&(d.speed>.02||abs(d.turn)>.05||abs(d.side||0)>.02),R=this.p.foot,sw=moving?clamp(d.turn*(this.duty||.6)/max(.3,this.cadence||1)*.5,-.4,.4):0,cs=cos(sw),sn=sin(sw);
  const busy=this.legs.filter(l=>l.step).length;let pick=null;
  this.legs.forEach((l,i)=>{
   const D=[paw[i*3],paw[i*3+1],paw[i*3+2]],hit=down[i]>.5&&!(this.air>0&&this.air<1&&down[i]<.99);if(!hit||!moving)l.skip=false;const on=hit&&!l.skip;let X=D[0],Z=D[2];
   if(on){
    if(!l.lock){l.lock=out([X+l.off[0],0,Z+l.off[2]]);l.step=null}
    if(!moving){ // 站著時動作本身有移腳(例如坐下時後腳往前收),照動作走
     const v=Q.rot(q,[slide[i*3],0,slide[i*3+2]]);for(let j=0;j<3;j++)l.lock[j]+=v[j]*k}
    const at=into(l.lock);let ox=at[0]-X,oz=at[2]-Z,n=hypot(ox,oz);const most=moving?R.reach:R.reach*1.5;if(n>most&&moving){l.skip=true;this.slip=(this.slip||0)+1} // 跟不上了:抬起來換位置,不用拖的
    if(n>most&&!moving){ox*=most/n;oz*=most/n;n=most;l.lock=out([X+ox,0,Z+oz])}
    l.off[0]=ox;l.off[2]=oz;
    if(!moving){if(l.step){const e=l.step;e.t+=dt/R.time;const u=smooth(0,1,e.t);l.off[0]=e.x*(1-u);l.off[2]=e.z*(1-u);l.off[1]=max(sin(PI*clamp(e.t))*R.lift,damp(l.off[1],0,16,dt));if(e.t>=1)l.step=null;l.lock=out([X+l.off[0],0,Z+l.off[2]])}
     else{l.off[1]=damp(l.off[1],0,16,dt);if(n>slack&&(!pick||n>pick.n))pick={l,n,i}}}
    else{l.step=null;l.off[1]=damp(l.off[1],0,16,dt)}
   }else{l.lock=null;l.step=null;const a=1-exp(-dt*(this.air?16:11)),px=cs*X+sn*Z-X,pz=-sn*X+cs*Z-Z;l.off[0]+=(px-l.off[0])*a;l.off[2]+=(pz-l.off[2])*a;l.off[1]=damp(l.off[1],l.skip?.03:0,14,dt)} // 抬腳時先對準轉彎後會踩到的位置
   // 地面高低
   let gv=[0,0,0];const sole=out([X+l.off[0],0,Z+l.off[2]]);if(d.ground&&!d.flying&&!(this.air>0&&this.air<1)){const y=d.ground(sole,l);if(y!=null){gv=typeof y==='number'?[0,y/k,0]:Q.rot(iq,y.map(v=>v/k));if(hypot(...gv)>(top.uneven||R.uneven))gv=[0,0,0]}}for(let j=0;j<3;j++)l.g[j]=damp(l.g[j],gv[j],d.flying?6:14,dt);
   const F=B.pos(l.paw),t=[D[0]+l.off[0]+l.g[0]-F[0],D[1]+l.off[1]+l.g[1]-F[1],D[2]+l.off[2]+l.g[2]-F[2]];if(abs(t[0])+abs(t[1])+abs(t[2])>2e-4){const C=B.pos(l.c);B.reach(l.a,l.b,l.c,l.hinge,[C[0]+t[0],C[1]+t[1],C[2]+t[2]])}l.on=on;l.world=sole
  });
  if(pick&&!busy)pick.l.step={t:0,x:pick.l.off[0],z:pick.l.off[2]}
 }
}
PET.Motion=Motion;PET.study=study;
})();
