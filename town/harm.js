/* 受傷、流血、死亡。給路人和小鎮的貓用。
   傷口:每個傷口有「總共會流掉多少血」和「多久會凝固」,血流得越來越慢;淺的自己會止血,深的或很多個加起來就會失血過多。
   失血(佔全身的比例)照 ATLS 的失血分級:15% 以內還好、30% 走路不穩、36% 以上昏倒、45% 以上死亡。跑動時流得比較快。
   血滴從傷口真的掉下來,落在哪裡就留下血跡,人倒在哪裡就積成一灘;血跡會慢慢變暗,4 分鐘後消失。
   小孩不會受傷。機車騎士被用力打到會摔下車(town/fight.js),之後和其他人一樣。
   倒在地上還醒著的人會掙扎:用手擋、用腳踢、抱頭縮著,或趴著裝死。棕熊咬住人可以拖著走;重傷的手腳再被用力扯會斷開(town/limbs.js)。
   連線:誰弄的誰送出「傷口在哪裡、多深」,每台電腦各自流血;昏倒、死亡、消失由運轉小鎮的那台電腦決定。 */
window.TownHarm=function(E){'use strict';
 const {S,THREE,scene,people,town,fx,sound}=E,{sin,cos,hypot,abs,min,max,exp,sqrt,PI,round,floor}=Math,folk=people.folk,clamp=(v,a=0,b=1)=>v<a?a:v>b?b:v,mix=(a,b,t)=>a+(b-a)*t,smooth=(a,b,x)=>{x=clamp((x-a)/(b-a));return x*x*(3-2*x)},rnd=(a=1,b=0)=>b+(a-b)*Math.random(),add=(a,b,k=1)=>[a[0]+b[0]*k,a[1]+b[1]*k,a[2]+b[2]*k],sub=(a,b)=>[a[0]-b[0],a[1]-b[1],a[2]-b[2]],dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2],r3=v=>v.map(q=>+q.toFixed(3));
 const FAINT=.36,DEAD=.45,DROP=.0021,cats=()=>E.cats(),hurt=new Map,dolls=[]; // hurt:受傷的人和貓;dolls:正在往下掉的貓
 const who=k=>k>=0?folk[k]:cats()[-1-k],keyOf=v=>v.ped?v.fi:-1-v.id;
 const cry=(at,n,p=1)=>{const e=E.ear(),l=hypot(at[0]-e[0],at[1]-e[1],at[2]-e[2]);if(l<32&&sound.ctx&&sound.on&&!sound.quiet){const g=p*(1-l/32)**2;
  if(n==='claw'){sound.puff(3100,.07,.2*g+.0003,1.2,.5);sound.puff(700,.08,.16*g+.0003,.8,.5)}if(n==='rake'){sound.puff(2200,.14,.3*g+.0003,.9,.35);sound.puff(210,.18,.4*g+.0003,.7,.5)}if(n==='fall')sound.puff(150,.24,.42*g+.0003,.7,.45);
  if(n==='meow'&&sound.ctx){sound.tone(rnd(760,620),.34,.13*g+.0003,'sawtooth',1.7);setTimeout(()=>sound.ctx&&sound.on&&!sound.quiet&&sound.tone(980,.3,.1*g+.0003,'sawtooth',.55),190)}}};

 /* ============ 傷口和失血 ============ */
 function get(k){let V=hurt.get(k);if(V)return V;const t=who(k);if(!t)return null;V={k,p:t.ped?t:null,c:t.ped?null:t,L:0,W:[],q:0,d:0,n:0,out:0,home:0,dead:false,by:null,told:0};hurt.set(k,V);return V}
 // w:{v 位置(人:靜止站姿的座標), n 朝外, d 總共會流掉多少, f 馬上流掉多少, h 部位傷得多重, part 哪個部位}
 function open(k,w,by){const V=get(k);if(!V)return null;V.by=by??V.by;V.hitAt=people.now;if(V.p?.kid)return V;V.L=min(.6,V.L+(w.f||0));if(V.p&&w.part){const j=V.p.inj=V.p.inj||{};j[w.part]=min(1.2,(j[w.part]||0)+(w.h||0));V.last=w.part}let near=null;for(const q of V.W)if(hypot(...sub(q.v,w.v))<.05)near=q;const T=w.d>.12?17:w.d>.05?13:9;
  if(near){near.a=near.a*exp(-near.t/near.T)+w.d;near.t=0;near.T=max(near.T,T);near.s=min(1,near.s+w.d*3+.05)}else{V.W.push({v:w.v,n:w.n,a:w.d,T,t:0,s:clamp(.22+w.d*2.2)});if(V.W.length>7)V.W.shift()}return V}
 // 我弄傷了誰。告訴大家
 // by:誰弄的(預設是我;小鎮的熊自己攻擊時是熊的編號)
 function cut(k,w,who_=E.me()){const v={v:r3(w.v),n:r3(w.n),d:+w.d.toFixed(3),f:+(w.f||0).toFixed(3),...(w.part?{part:w.part,h:+(w.h||0).toFixed(2)}:{})},V=open(k,v,who_);if(V)E.tell({e:'cut',k,...v,by:who_});return V}
 const NEWS=[[.15,'流了不少血，走得越來越慢'],[.27,'流太多血，走路不穩了']];
 function flow(V,dt){
  let q=0;const t=V.p,run=t?t.mv>1.2?1.35:1:1;for(const w of V.W){w.t+=dt;w.r=V.dead?w.a/w.T*exp(-w.t/w.T)*.45:w.a/w.T*exp(-w.t/w.T);q+=w.r}V.q=q*run;V.L=min(.62,V.L+V.q*dt);if(V.q<5e-4&&!V.dead)V.L=max(0,V.L-.0015*dt); // 止血以後慢慢恢復
  if(t){t.lost=V.L;t.bad=V.q>.0012;const j=t.inj;if(j)for(const n in j)if((j[n]-=dt*.0035)<=0)delete j[n]}else V.c.slow=V.L>.03?clamp(1-V.L*1.9,.25,1):1;
  V.d+=V.q*dt;let n=0;while(V.d>DROP&&n++<5){V.d-=DROP;drip(V)}if(V.d>DROP*5)V.d=0;
  if(V.by===E.me()&&t&&!V.dead)for(let i=V.told;i<NEWS.length;i++)if(V.L>NEWS[i][0]&&!t.rider){V.told=i+1;E.note((V.p.role==='elder'?'長輩':V.p.name)+NEWS[i][1])}}
 const heal=k=>{const V=hurt.get(k);if(!V)return;hurt.delete(k);if(V.p){V.p.lost=0;V.p.bad=false;V.p.inj=V.p.off=null;V.p.hits=0}else V.c.slow=1};
 // 傷口現在在世界的哪裡
 function where(V,w){if(V.p){const h=people.stick(V.p,w.v);return h&&{p:h.o,q:h.q}}const c=V.c,B=c.motion?.body,i=c.motion?.m.id.Chest;if(!B||!c.group)return null;const m=c.group.matrix.elements,a=B.pos(i),v=[a[0]+w.v[0],a[1]+w.v[1],a[2]+w.v[2]];return{p:[m[0]*v[0]+m[4]*v[1]+m[8]*v[2]+m[12],m[1]*v[0]+m[5]*v[1]+m[9]*v[2]+m[13],m[2]*v[0]+m[6]*v[1]+m[10]*v[2]+m[14]],q:[0,0,0,1]}}

 /* ============ 血滴和血跡 ============ */
 const FRESH=[.5,.018,.016],OLD=[.17,.035,.026],MAXS=460,MAXD=70,MAXW=72,LIFE=240,stains=[],drops=[];let dirty=true,turn=0;
 const flat=seed=>{let q=seed;const r=()=>(q=q*16807%2147483647)/2147483647,P=[],n=13,R=[];for(let i=0;i<n;i++)R.push(.74+.34*r());for(let i=0;i<n;i++){const j=(i+1)%n,a=i/n*2*PI,b=j/n*2*PI;P.push(0,0,0,sin(a)*R[i],0,cos(a)*R[i],sin(b)*R[j],0,cos(b)*R[j])}for(let k=0;k<4;k++){const a=r()*6.28,d=1.05+r()*.35,s=.07+r()*.1,x=sin(a)*d,z=cos(a)*d;for(let i=0;i<5;i++){const u=i/5*2*PI,v=(i+1)/5*2*PI;P.push(x,0,z,x+sin(u)*s,0,z+cos(u)*s,x+sin(v)*s,0,z+cos(v)*s)}}const g=new THREE.BufferGeometry;g.setAttribute('position',new THREE.Float32BufferAttribute(P,3));g.computeVertexNormals();return g};
 const lit=window.TownLook.lit,mat=()=>lit({color:0xffffff,roughness:.2,polygonOffset:true,polygonOffsetFactor:-2,polygonOffsetUnits:-5}),make=(g,n,m)=>{const o=new THREE.InstancedMesh(g,m,n);o.frustumCulled=false;o.receiveShadow=true;o.instanceMatrix.setUsage(THREE.DynamicDrawUsage);o.setColorAt(0,new THREE.Color(1,1,1));o.instanceColor.setUsage(THREE.DynamicDrawUsage);o.count=0;o.visible=false;scene.add(o);return o};
 const G=[flat(77),flat(4021)],still=G.map(g=>make(g,MAXS,mat())),body=make(G[0],MAXW,mat()),fall=make(new THREE.SphereGeometry(1,6,4),MAXD,lit({color:0xffffff,roughness:.2}));
 const m4=new THREE.Matrix4(),X=new THREE.Vector3,Y=new THREE.Vector3,Z=new THREE.Vector3,col=new THREE.Color,tq=new THREE.Quaternion;
 const pose=(p,n,rot,r)=>{Y.set(...n);Z.set(...(abs(n[1])>.9?[0,0,1]:[0,1,0]));Z.addScaledVector(Y,-Z.dot(Y)).normalize().applyAxisAngle(Y,rot);X.crossVectors(Y,Z);m4.makeBasis(X.multiplyScalar(r),Y.multiplyScalar(r),Z.multiplyScalar(r));m4.setPosition(...p);return m4};
 // 落在地上:旁邊已經有就讓那一塊變大
 function stain(p,n,r){let b=null;for(let i=stains.length-1,k=0;i>=0&&k<26;i--,k++){const s=stains[i];if(s.fix)continue;if(hypot(s.p[0]-p[0],s.p[2]-p[2])<s.R*.75+.015&&abs(s.p[1]-p[1])<.05){b=s;break}}
  if(b&&b.R<.13){b.R=min(.13,sqrt(b.R*b.R+r*r));b.t=min(b.t,20);return b}const s={p:[p[0],p[1]+.003+(turn++%16)*.0005,p[2]],n,r:r*.5,R:r,a:Math.random()*6.28,g:turn%2,t:0};stains.push(s);if(stains.length>MAXS)stains.shift();dirty=true;return s}
 function drip(V){let q=0,u=Math.random()*V.W.reduce((s,w)=>s+(w.r||0),0),w=V.W[0];for(const x of V.W){q+=x.r||0;if(q>=u){w=x;break}}if(!w)return;const at=where(V,w);if(!at)return;
  const t=V.p,down=t?t.r?.kind==='down':!!V.c.doll&&!V.c.doll.pin;if(down){const o=V.pool,f=ground(at.p);if(f&&at.p[1]-f.y<.6){const c=t?t.r.F?.P||at.p:[V.c.x,0,V.c.z],top=t?.62:.2;if(!o||hypot(o.p[0]-c[0],o.p[2]-c[2])>top*1.6){V.pool=stain([mix(c[0],at.p[0],.6),f.y,mix(c[2],at.p[2],.6)],f.n,.05);V.pool.fix=true}else o.R=min(top,sqrt(o.R*o.R+(t?.0062:.0011))),o.t=min(o.t,30);return}}
  if(drops.length>=MAXD)drops.shift();const mv=t?t.mv||0:0,v=t?[sin(t.a)*mv,0,cos(t.a)*mv]:V.c.doll?[...(V.c.doll.vel||[0,0,0])]:[0,0,0];drops.push({p:[...at.p],v:[v[0]*.8+rnd(.25,-.25),v[1]*.8+rnd(.2,-.3),v[2]*.8+rnd(.25,-.25)],s:rnd(.017,.01)*(t?1:.8),t:0})}
 const ground=p=>{const f=town.floor(p[0],p[2],p[1]+.06);return f.water?null:{y:f.car?f.y:town.skin(p[0],p[2],f.y),n:f.n,car:f.car}};
 // 噴濺:抓下去的那一刻
 function spray(p,v,k){fx.burst('blood',p,round(4+k*14),.7+k*1.6,v,.18);for(let i=0;i<2+k*6&&drops.length<MAXD;i++)drops.push({p:[...p],v:[v[0]*.12+rnd(1.6,-1.6)*(.5+k),rnd(1.9,.2)*(.5+k),v[2]*.12+rnd(1.6,-1.6)*(.5+k)],s:rnd(.014,.008),t:0})}
 function wet(dt){for(let i=drops.length;i--;){const d=drops[i],y0=d.p[1];d.t+=dt;d.v[1]-=9.8*dt;for(let j=0;j<3;j++)d.p[j]+=d.v[j]*dt;const f=town.floor(d.p[0],d.p[2],y0+.03);if(d.p[1]<=f.y){if(f.water)fx.burst('water',[d.p[0],f.y,d.p[2]],1,.4);else if(!f.car||!(f.car.v>.1))stain([d.p[0],f.car?f.y:town.skin(d.p[0],d.p[2],f.y),d.p[2]],f.n,d.s*rnd(3.4,2));drops.splice(i,1)}else if(d.t>6||d.p[1]<-6)drops.splice(i,1)}
  for(let i=stains.length;i--;){const s=stains[i];s.t+=dt;if(s.r<s.R-.0004){s.r+=(s.R-s.r)*(1-exp(-(s.fix?.9:16)*dt));dirty=true}if(s.t>LIFE){s.R=0;s.r-=dt*.02+s.r*dt*.6;dirty=true;if(s.r<.006)stains.splice(i,1)}}}
 let slow=0;function paint(cam,dt){
  limbs?.paint(cam);
  if((slow-=dt)<0){slow=2.5;dirty=true} // 顏色慢慢變暗
  if(dirty){dirty=false;const n=[0,0];for(const s of stains){const o=still[s.g],i=n[s.g]++,k=smooth(6,100,s.t);o.setMatrixAt(i,pose(s.p,s.n,s.a,max(.001,s.r)));o.setColorAt(i,col.setRGB(mix(FRESH[0],OLD[0],k),mix(FRESH[1],OLD[1],k),mix(FRESH[2],OLD[2],k)))}still.forEach((o,i)=>{o.count=n[i];o.visible=n[i]>0;if(n[i])o.instanceMatrix.needsUpdate=o.instanceColor.needsUpdate=true})}
  let n=0;const c=cam.position;for(const V of hurt.values()){const o=V.p||V.c;if(V.p&&o.st==='in'||abs(o.x-c.x)>70||abs(o.z-c.z)>70)continue;for(const w of V.W){if(n>=MAXW)break;const h=where(V,w);if(!h)continue;const r=(V.p?.026:.03)+(V.p?.062:.03)*w.s*sqrt(clamp(w.t/5+.12));
    if(V.p){pose([0,0,0],w.n,w.v[0]*40+w.v[1]*9,r).premultiply(rm.makeRotationFromQuaternion(tq.set(...h.q))).setPosition(...h.p);body.setMatrixAt(n,m4)}else body.setMatrixAt(n,pose(h.p,[0,1,0],1,r));body.setColorAt(n++,col.setRGB(.42,.02,.018))}}
  if(n||body.count){body.count=n;body.visible=n>0;body.instanceMatrix.needsUpdate=body.instanceColor.needsUpdate=true}
  n=0;for(const d of drops){m4.makeScale(d.s,d.s*(1+min(1,abs(d.v[1])*.18)),d.s).setPosition(...d.p);fall.setMatrixAt(n,m4);fall.setColorAt(n++,col.setRGB(...FRESH))}if(n||fall.count){fall.count=n;fall.visible=n>0;fall.instanceMatrix.needsUpdate=fall.instanceColor.needsUpdate=true}}
 const rm=new THREE.Matrix4();
 const limbs=window.TownLimbs?window.TownLimbs({tell:d=>E.tell(d),S,THREE,scene,people,town,fx,mouth:k=>E.mouth?.(k),skull:k=>E.skull?.(k),cry,drip:(p,k)=>spray(p,[0,-.4,0],k)}):null;

 /* ============ 路人 ============ */
 const kidNote=()=>E.note('不能傷害小孩');
 const label=p=>p.role==='elder'?'長輩':p.name;
 const PART={face:'臉',head:'頭',armL:'左手',armR:'右手',chest:'胸口',belly:'肚子',back:'背',legL:'左腿',legR:'右腿'},BLOOD={face:.7,head:.9,armL:.65,armR:.65,chest:1.1,belly:1.1,back:.95,legL:.55,legR:.55};
 // 傷到某個部位以後會怎樣,第一次才說
 function news(V,part){const j=V.p.inj,K=V.said=V.said||{},say=(k,t)=>{if(!K[k]){K[k]=1;E.note(label(V.p)+t)}},H=people.HEAVY;if(j.legL>=H&&j.legR>=H)say('crawl','兩條腿都重傷，只能用爬的');else if(part[0]==='l'&&j[part]>.15)say(part,PART[part]+(j[part]>=H?'重傷，拖著腳走':'受傷，走路一跛一跛'));else if(part==='face'&&j.face>.25)say(part,'臉受傷了，摀著臉看不見路');else if(part[0]==='a'&&j[part]>.3)say(part,PART[part]+'受傷，舉不起來')}
 /* 傷到路人。o:{w 世界座標 或 th,y 身體上的角度和高度 或 part 部位, d 流多少血, h 部位傷多重, f 馬上流掉, v 攻擊的速度, tiny 只是小傷, knock 撞倒, by 誰弄的, push+at 被推出去的速度和碰到的位置(熊)} */
 function person(p,o){
  if(p.kid){if(!p.r?.g&&!p.busy)people.go(p,'after',{flee:true});kidNote();return false}if(p.st==='in')return false;
  let s=o.part?people.partSpot(p,o.part):o.w?people.spot(p,o.w):people.patchAt(p,o.th,o.y);if(p.off&&!people.stick(p,s.v))s=people.partSpot(p,s.part[0]==='a'?'chest':'belly');p.hitPart=s.part;const at=people.stick(p,s.v)?.o||[p.x,1.2,p.z],v=o.v||[0,0,0],V=cut(p.fi,{v:s.v,n:s.n,part:s.part,h:o.h??o.d*3,d:o.d*BLOOD[s.part]*(p.role==='elder'?1.15:1),f:o.f||0},o.by);if(!o.tiny&&!p.rider&&V.by===E.me())news(V,s.part);cry(at,o.d>.1?'rake':'claw',clamp(.45+o.d*2));if(!o.tiny)spray(at,v,clamp(o.d*2.4));E.tell({e:'spray',p:r3(at),v:r3(v),k:+clamp(o.d*2.4).toFixed(2),t:o.tiny?1:0});
  if(p.r?.kind==='down')return true;
  if(p.rider&&!p.r?.g&&(o.push||o.knock||o.d>.2)){thrown(p,o.push||v.map(q=>q*.3),o.push&&o.at,o.by||E.me());return true} // 騎士被打下車
  if(p.r?.g){p.r.g.hurt=s.part;people.provoke(p.r.g);return true}if(p.r?.kind==='held')return true;
  if(o.knock&&!p.rider){fell(p,o.push||v,false,{by:o.by||E.me(),...(o.push?{m:1,at:o.at}:{})});return true}
  people.go(p,'ouch',{part:s.part,by:o.by||E.me(),...(o.tiny?{tiny:true}:{}),...(o.d>.14?{hard:true}:{})});if(p.r){const h=people.rot([0,-sin(p.a/2),0,cos(p.a/2)],v);p.r.v[0]+=clamp(h[2]*.2,-3,3);p.r.v[1]-=clamp(h[0]*.2,-3,3);p.r.s=[clamp(v[0]*.08,-1,1),clamp(v[2]*.08,-1,1)]}
  if(!o.tiny)people.gather(p,{p:p.fi,y:1.2},o.d>.1?15:9,'blood');return true}
 // 倒下。v:被撞的速度
 // o.m:v 已經是這個人得到的速度(熊撞的,照動量算好了);o.at:碰到哪裡,那邊先被帶走,身體才會照撞擊的方向彎、轉
 function fell(p,v=[0,0,0],out=true,o=null,quiet){if(p.kid||p.r?.kind==='down')return;if(p.rider){thrown(p,v,null,o?.by,quiet);return}const V=get(p.fi);if(o?.by&&!V.by)V.by=o.by;V.home=0;V.out=0;V.play=0;people.go(p,'down',{v:r3(v.map(q=>clamp(q,-14,14))),out:out?1:0,...(o||{})},quiet)}
 // 騎士摔下車:帶著車速飛出去
 function thrown(p,v,at,by,quiet){const c=p.rider;if(!c)return;const f=[sin(c.a)*c.v*.85,0,cos(c.a)*c.v*.85];people.unseat(p,{how:'fell',by},quiet);if(p.rider)return;fell(p,add(f,v).map((q,i)=>i===1?max(q,.9):q),false,{m:1,by:by||null,...(at?{at}:{})},quiet)}
 // 已經倒在地上的人又被推、被壓
 function shove(p,at,v,quiet){const r=p.r,D=r?.doll;if(!D)return;if(!quiet)E.tell({e:'shove',i:p.fi,p:r3(at),v:r3(v)});r.fix=r.from=null;D.done=false;r.rest=0;r.t=min(r.t,6);D.x.forEach((q,i)=>{const d=hypot(q[0]-at[0],q[1]-at[1],q[2]-at[2]),w=exp(-d*d/.09);for(let j=0;j<3;j++)D.v[i][j]+=v[j]*(.25+1.1*w)})}
 // 地板是薄薄一層,腳不可以穿到下面去。剛倒下時(沒有 y0):腳陷在地板裡就整個人抬起來;之後:這一格從上面穿下去的點拉回來
 // 水裡:地板是水底,不是水面
 const dry=town.wade?town.wade({draft:99}):town;
 // 掉進水裡往哪裡游:原本站的地方;那裡也是深水(被拖下去的)就找最近的岸邊
 const bank=(o,c)=>town.deep?.(o[0],o[1],town.level(o[0],o[1]))>.45?town.bank(c[0],c[2])||o:o;
 function sunk(D,y0){let up=0;for(let i=0;i<D.x.length;i++){const q=D.x[i],r=D.r[i];if(!y0){if(q[1]<D.c[1]-.2){const f=dry.floor(q[0],q[2],q[1]+.16);if(!f.car)up=max(up,f.y+r-q[1])}continue}if(q[1]>=y0[i]-1e-4)continue;const f=dry.floor(q[0],q[2],y0[i]+.01);if(!f.car&&q[1]<f.y){q[1]=f.y+.02;if(D.v[i][1]<0)D.v[i][1]=0}}if(up>0){for(const q of D.x)q[1]+=up;D.c[1]+=up}}
 // 每一格由 town/people.js 呼叫:倒下的人的身體
 function lie(p,r,dt){
  r.t+=dt;if(p.on){p.on.peds--;p.on=null}p.walkOn=false;p.mv=0;const k=people.tall(p),V=hurt.get(p.fi),weak=!!(V?.dead||r.out||V&&V.L>FAINT);
  if(!r.doll){if(!window.TownDoll||!window.PET?.Soft){people.end(p);return}const J=people.joints(p),f=[sin(p.a),0,cos(p.a)],v=r.v0=Array.isArray(r.v)&&r.v.length===3?r.v:[0,0,0],hit=hypot(...v),u=people.spin,m=.11; // 4.5 公斤撞 60 公斤:速度大約留下一成
   const big=r.m?1:0,at=Array.isArray(r.at)&&r.at.length===3?r.at:null;let b=add(v.map(q=>q*m),f,hit>3?0:.45),s=hit>3?[v[2]*.16,0,-v[0]*.16]:[f[2]*1.1+rnd(.5,-.5),rnd(1,-1),-f[0]*1.1+rnd(.5,-.5)];
   if(r.trip||r.play){b=v.map((q,i)=>i===1?q:q*.92);s=r.trip?[v[2]*.62,0,-v[0]*.62]:[f[2]*1.5,0,-f[0]*1.5]}
   if(big){b=[...v];const c=[p.x,.95*k+.1,p.z],e=at?sub(at,c):[0,.3,0],x=[e[1]*v[2]-e[2]*v[1],e[2]*v[0]-e[0]*v[2],e[0]*v[1]-e[1]*v[0]],q=min(1,6/(hypot(...x)*2.6||1))*2.6;s=x.map(t=>t*q)}
   r.doll=window.TownDoll(J,k,town,b,s);r.doll.tame=true;sunk(r.doll,null);r.x=[0,0,0,0];r.v=[0,0,0,0];r.rest=0;r.org=[p.x,p.z];if(big&&at){const D=r.doll;let n=0,m=[0,0,0];const W=D.x.map(q=>{const d=hypot(...sub(q,at)),w=exp(-d*d/.07);n+=1;return w});W.forEach((w,i)=>{for(let j=0;j<3;j++){const g=v[j]*.8*w;D.v[i][j]+=g;m[j]+=g/n}});for(const q of D.v)for(let j=0;j<3;j++)q[j]-=m[j]}else if(hit>3)for(let i=0;i<3;i++){r.doll.v[1][i]+=v[i]*.16;r.doll.v[3][i]+=v[i]*.12}}
  const D=r.doll;D.pin=null;const act=dt>0?limbsMove(p,r,D,k,dt,V,weak):0;if(act||r.grip){r.fix=r.from=null;D.done=false;r.rest=0;r.idle=0}else r.idle=(r.idle||0)+dt;
  if(r.fix){r.ft=min(1,(r.ft||0)+dt*1.6);const s=smooth(0,1,r.ft);D.x=r.from.map((q,i)=>q.map((x,j)=>mix(x,r.fix[i][j],s)));D.done=true}
  else if(!D.done&&dt>0){const was=D.vel[1];const y0=D.x.map(q=>q[1]);D.step(min(dt,.06),r.t<.35?.5:.02,false);sunk(D,y0);bodyHit(D,g_(r),dt);if(r.grip&&!r.net)face(D,g_(r),E.skull?.(r.grip.by));if(r.net){const o=r.net,i=g_(r);o.t+=dt;if(i<0||o.t>1)r.net=null;else{const k=1-exp(-12*exp(-o.t*1.6)*dt),a=o.x[i],b=D.x[i];D.x.forEach((q,n)=>{if(n!==i)for(let j=0;j<3;j++){q[j]+=(b[j]+o.x[n][j]-a[j]-q[j])*k;D.v[n][j]*=1-k}})}}if(D.hit>1.6&&!r.boom){r.boom=true;cry([p.x,.5,p.z],'fall',.9);fx.burst('dust',[D.c[0],D.c[1]-.1,D.c[2]],7,.9)}r.rest=D.touches&&D.speed<.32?r.rest+dt:max(0,r.rest-dt);if(r.rest>1||r.idle>8&&r.t>9){D.done=true;if(E.boss())E.tell({e:'lie',i:p.fi,x:D.x.map(r3)})}}
  // 掉進水裡:浮著。還醒著的人會往岸上游;水圳的岸太高,游一陣子就當作有人拉他上來
  const wade=D.afloat&&!D.done&&(town.level?.(D.c[0],D.c[2])??-1e9)-dry.floor(D.c[0],D.c[2],D.c[1]+.3).y;if(wade!==false&&wade<=.5&&!weak&&dt>0)r.rest+=dt*1.6; // 水淺到站得住:不用再游,直接站起來
  if(D.afloat&&!D.done&&wade>.5&&!r.grip&&dt>0){r.idle=0;if(!weak){r.swim=(r.swim||0)+dt;r.t=min(r.t,2.2);const o=r.bank||(r.bank=bank(r.org||[p.x,p.z],D.c)),d=[o[0]-D.c[0],0,o[1]-D.c[2]],l=hypot(d[0],d[2])||1,k=l>.6?2.1*dt:0;D.v.forEach((q,i)=>{q[0]+=d[0]/l*k;q[2]+=d[2]/l*k;if(i>2&&i<6)q[1]+=3.2*dt});if(r.swim>9+l*1.1){const y=dry.floor(o[0],o[1],3).y+.35-D.c[1];for(const q of D.x){q[0]+=d[0];q[1]+=y;q[2]+=d[2]}for(const q of D.v)q.fill(0);D.c=[o[0],D.c[1]+y,o[1]];r.swim=0;r.t=max(r.t,2)}}}else if(dt>0){r.swim=0;r.bank=null}
  if(!D.done||!r.J||r.fix&&r.ft<1){r.J=D.joints;const c=r.J.P;p.x=c[0];p.z=c[2];r.F={P:r.J.P,q:r.J.q,N:r.J.N,h:r.J.h,k,pel:r.J.q}}
  r.face=weak||r.play&&!r.grip?6:act?r.t%1.7<.9?1:2:2}
 const g_=r=>r.grip?window.TownDoll.I[r.grip.n]:-1;
 // 躺著的身體碰到熊的腳和肚子:被擋住,不會穿過去
 // 被咬著的人撞到熊的臉:推開,不會穿進熊的頭。頭畫出來比質點大,多留一點。朋友拖著的人照他送來的姿勢,不自己推
 function face(D,skip,c){if(!c)return;for(let i=0;i<D.x.length;i++){if(i===skip)continue;const x=D.x[i],d=sub(x,c),l=hypot(...d)||1e-4,o=.17+D.r[i]+(i>2&&i<6?.07:.03)-l;if(o<=0)continue;const n=d.map(q=>q/l),v=dot(D.v[i],n);for(let j=0;j<3;j++){x[j]+=n[j]*o;if(v<0)D.v[i][j]-=n[j]*v}}}
 function bodyHit(D,skip,dt){const L=E.shapes?.(D.c[0],D.c[2]);if(!L?.length)return;for(const[a,b,R]of L){const u=sub(b,a),uu=dot(u,u)||1e-6;for(let i=0;i<D.x.length;i++){if(i===skip)continue;const x=D.x[i],t=clamp(dot(sub(x,a),u)/uu),c=add(a,u,t),d=sub(x,c),l=hypot(...d)||1e-4,o=R+D.r[i]*.8-l;if(o<=0)continue;let n=d.map(q=>q/l);if(R<.2){const h=hypot(n[0],n[2]);if(h>.05)n=[n[0]/h,0,n[2]/h]}const k=min(o,.03);for(let j=0;j<3;j++)x[j]+=n[j]*k;const v=dot(D.v[i],n),to=min(.6,o*6);if(v<to)for(let j=0;j<3;j++)D.v[i][j]+=n[j]*(to-v)*min(1,dt*24)}}}
 /* 醒著的人躺在地上會做什麼。回傳有沒有在動 */
 const TI=window.TownDoll?.I,TW=window.TownDoll?.W;
 function limbsMove(p,r,D,k,dt,V,weak){
  const g=r.grip;if(g){const m=E.mouth?.(g.by);if(!m){if((g.miss=(g.miss||0)+dt)>1.4)r.grip=null}else{g.miss=0;const i=TI[g.n],a=[...D.x[i]],s=1-exp(-(4+32*smooth(.05,.75,g.t=(g.t||0)+dt))*dt),b=a.map((q,j)=>mix(q,m[j],s));D.pin=(x,u)=>{for(let j=0;j<3;j++)x[i][j]=mix(a[j],b[j],u)};
    if((g.by===E.me()||g.by[0]==='b'&&E.boss())&&(g.tell=(g.tell||.3)-dt)<0){g.tell=.2;if(E.live())E.tell({e:'drag',i:p.fi,x:D.x.map(r3)})}}}
  if(weak)return 0;const f=people.foe?.(g?.by||V?.by||r.by),d=f?hypot(f.p[0]-D.c[0],f.p[2]-D.c[2]):99,bear=f?.kind==='bear',on=g||bear&&d<2.7&&(f.mood||0)>=1&&r.t>.45;if(!on&&!r.play)return 0;
  const mode=g?'drag':r.play?'play':p.likes==='scared'||p.role==='elder'&&p.likes!=='angry'?'curl':'guard',str=clamp(1.05-(V?.L||0)*2.3)*(p.role==='elder'?.7:1),t=r.t*p.r.rate,J=D.joints,q=J.q,w=(b,v)=>add(b,people.rot(q,v.map(x=>x*k))),aim={},s=sin(t*10.5),S=[s,-s],off=p.off||{};
  for(const i of[0,1]){const e=i?-1:1,n=i?'R':'L',A=!off['arm'+n],G=!off['leg'+n];
   if(mode==='play'){if(A)aim['w'+n]=[w(J.P,[e*.06,.7,-.13]),30];if(G){aim['k'+n]=[w(J.P,[e*.11,-.38,.02]),16];aim['a'+n]=[w(J.P,[e*.14,-.78,-.02]),16]}}
   else if(mode==='curl'){if(A)aim['w'+n]=[w(J.P,[e*.06,.74+.01*sin(t*23),-.08]),70];if(G){aim['k'+n]=[w(J.P,[e*.11,.1,.33]),46];aim['a'+n]=[w(J.P,[e*.1,-.2,.14]),46]}}
   else{const h=mode==='drag'?.5+.5*sin(t*6.3+i*PI):0; // 拖著的時候:一隻手抓地、另一隻去推熊的嘴
    if(A)aim['w'+n]=mode==='drag'?[h>.5&&f?lerp3(w(J.P,[e*.3,.6,.3]),f.p,.35):w(J.P,[e*.4,.3+.55*h,.05]),60]:[w(J.P,[e*(.1+.04*sin(t*13+i)),.74,.34]),85];
    if(G){aim['k'+n]=[w(J.P,[e*.13,.02+.13*S[i],.36]),62];aim['a'+n]=[w(J.P,[e*.12,-.2-.12*S[i],.34+.26*S[i]]),75]}}}
  const m=[0,0,0];let M=0;for(const n in aim){const i=TI[n];if(g&&g.n===n)continue;const[b,K]=aim[n],C=2*sqrt(K)*.62;let a=b.map((x,j)=>((x-D.x[i][j])*K*2.4-D.v[i][j]*C)*str);const l=hypot(...a),c=l>75?75/l:1;for(let j=0;j<3;j++){const u=a[j]*c*dt;D.v[i][j]+=u;m[j]+=u*TW[i]}}
  for(let i=0;i<10;i++)M+=TW[i];for(let i=0;i<10;i++)for(let j=0;j<3;j++)D.v[i][j]-=m[j]/M;
  if((r.cry=(r.cry??.3)-dt)<0){r.cry=rnd(2,.9);if(mode!=='play')people.voice(p,g||d<1.8?Math.random()<.55?'pain':'yell':'wah')}
  // 被咬著的人會戳眼睛、打鼻子:會痛,也可能因此鬆口。愈有膽、熊愈虛弱,愈容易掙脫
  if(g&&p.likes!=='scared'&&people.brave?.on!==false&&(r.jab=(r.jab??1)-dt)<0){const a=p.likes==='angry';r.jab=a?rnd(1.6,.9):rnd(2.6,1.6);if(!(off.armL&&off.armR))E.struck?.(g.by,{v:[0,0,0],n:a?7:4.5,why:`被${label(p)}戳了眼睛`,by:'m'+p.fi,npc:1,let:(a?.2:.12)*(1+(1-(f?.hp??1))*.9)*str})}
  return mode==='play'?0:1}
 const lerp3=(a,b,t)=>[mix(a[0],b[0],t),mix(a[1],b[1],t),mix(a[2],b[2],t)];

 /* ============ 咬住、拖著走 ============ */
 const NODE={armL:['wL','eL'],armR:['wR','eR'],legL:['aL','kL'],legR:['aR','kR'],chest:['sL','sR'],belly:['hL','hR'],back:['sL','sR'],face:['nek'],head:['nek']},sideOf=q=>q==='face'?'head':q;
 // 咬住了。ref 是哪一隻熊;part 咬到哪裡
 function grip(p,ref,part,quiet,node){part=sideOf(part);if(p.kid||p.rider||p.st==='in'||p.r?.g)return false;if(p.r?.kind!=='down')fell(p,[0,0,0],false,{by:ref},quiet);if(p.r?.kind!=='down')return false;let n=node;if(!n){const L=(NODE[part]||['sL']).slice(p.off?.[part]?1:0),m=E.mouth?.(ref),J=p.r.J||people.joints(p),at={w:J.wr,e:J.elb,a:J.ank,k:J.knee,s:J.sh,h:J.hip,n:[J.N,J.N]};n=L[0]||'sL';if(m){let b=9;for(const q of L){const d=hypot(...sub(at[q[0]][q[1]==='L'?0:1],m));if(d<b){b=d;n=q}}}}if(p.off?.[part]>1||TI[n]===undefined)return false;p.r.play=0;p.r.grip={by:ref,n,part,t:0};const V=get(p.fi);V.by=ref;V.hitAt=people.now;if(!quiet)E.tell({e:'grip',i:p.fi,by:ref,n,part});return true}
 /* 身上可以咬的地方:[部位, 位置]。整隻斷掉的就沒有了 */
 const plain=p=>{const F=people.frame(p),W=(x,y)=>add(F.P,people.rot(F.q,[x*F.k,y*F.k,0])),two=(x,y)=>[W(x,y),W(-x,y)];return{P:F.P,N:F.N,h:F.h,sh:two(.27,.53),elb:two(.29,.27),wr:two(.29,.03),hip:two(.1,0),knee:two(.1,-.42),ank:two(.1,-.78)}}; // 還在走路、沒有任何反應的人
 function spots(p){const J=p.r?.J||(p.r||p.rider?people.joints(p):plain(p)),k=people.tall(p),A=p.off||{},L=[['chest',lerp3(J.P,J.N,.72),.05],['belly',lerp3(J.P,J.N,.18),.05]];if(!A.head)L.push(['head',add(J.N,people.rot(J.h,[0,.18*k,0])),.15]);
  for(const i of[0,1]){const s=i?'R':'L',a=A['arm'+s]||0,l=A['leg'+s]||0;if(a<2)L.push(['arm'+s,lerp3(J.sh[i],J.elb[i],.75),.08]);if(a<1)L.push(['arm'+s,J.elb[i],.08],['arm'+s,J.wr[i],.08]);if(l<2)L.push(['leg'+s,lerp3(J.hip[i],J.knee[i],.7),.1]);if(l<1)L.push(['leg'+s,J.knee[i],.1],['leg'+s,J.ank[i],.1])}return L}
 // 準星對著哪裡:離視線最近的部位。o:眼睛,d:視線方向
 function aimAt(p,o,d){let b=1e9,n=null;for(const[part,x,r]of spots(p)){const v=sub(x,o),t=max(.1,dot(v,d)),g=hypot(...sub(v,d.map(q=>q*t)))-r;if(g<b){b=g;n={part,at:x}}}return n}
 // 沒有瞄準的時候(野生的熊)咬到哪裡:手最常擋在前面,再來是腳;m 是嘴巴在哪裡
 function chew(p,m){const L=spots(p),near=q=>{let b=1e9,n=null;for(const[part,x]of L)if(part.startsWith(q)){const d=m?hypot(...sub(x,m)):Math.random();if(d<b){b=d;n={part,at:x}}}return n},u=Math.random();return(u<.42?near('arm'):u<.7?near('leg'):u<.83?near('head'):null)||near('chest')}
 function drop(p,quiet){const r=p.r;if(!r?.grip)return;r.grip=null;if(r.doll){r.doll.pin=null;r.t=min(r.t,5);r.idle=0}if(!quiet)E.tell({e:'drop',i:p.fi,...(r.doll?{x:r.doll.x.map(r3)}:{})})}
 // 甩、扯:咬著的地方傷得更重。手腳撐不住就斷開,回傳有沒有斷
 function yank(p,ref,v){const g=p.r?.grip;if(!g)return false;const part=g.part,s=people.partSpot(p,part),at=people.stick(p,s.v)?.o||p.r.doll?.c||[p.x,.5,p.z];cut(p.fi,{v:s.v,n:s.n,part,d:.09*BLOOD[part],h:.3,f:.008},ref);spray(at,v,.4);E.tell({e:'spray',p:r3(at),v:r3(v),k:.4});cry(at,'rake',.9);const V=get(p.fi);if(ref===E.me()&&(p.inj?.[part]||0)<1)news(V,part);p.hitPart=part;return rend(p,'yank',v,ref)}

 /* ============ 手腳斷開 ============ */
 const LIMB=/^((arm|leg)[LR]|head)$/;
 // 這隻手(腳)已經重傷,又被熊用力打、咬、扯:撐不住了
 function rend(p,kind,v,ref){const part=sideOf(p.hitPart),j=(p.inj?.[part]||0)+(part==='head'?(p.inj?.face||0)-(kind==='yank'?.1:.2):0);if(!part||!LIMB.test(part)||p.kid||p.rider||j<1)return false; // 脖子比手腳粗,要多扯一下
  if(part==='head')return sever(p,'head',2,v,ref||null);const was=p.off?.[part]||0;if(was>1)return false;return sever(p,part,was?2:kind==='swipe'&&j>1.12?2:1,v,ref||null)}
 function sever(p,part,lv,v,held,quiet,X){
  if(!limbs||p.kid||p.st==='in'||p.rider||(p.off?.[part]||0)>=lv)return false;const was=p.r?.kind==='down';if(!was)fell(p,v.map(q=>q*.25),false,{m:1,by:hurt.get(p.fi)?.by||null},quiet);if(!p.r)return false;const J=X||limbs.joints(p,part).map(r3),b=limbs.cut(p,part,lv,v.map(q=>clamp(q*.55,-7,7)),held,J);if(!b)return false;b.own=!quiet;const V=get(p.fi),k=people.tall(p),e=part.endsWith('L')?1:-1,arm=part[0]==='a',at=J[lv===2?0:1];
  if(part==='head'){ // 頭斷了就是死了
   if(p.r?.grip?.part==='head'){p.r.grip=null;if(p.r.doll)p.r.doll.pin=null}V.W=V.W.filter(w=>people.stick(p,w.v));open(p.fi,{v:[0,1.42*k,0],n:[0,1,0],part:'chest',d:.5,h:.3,f:.06},V.by);spray(J[0],v,1);fx.burst('blood',J[0],20,2.4,v,.2);cry(J[0],'rake',1);if(!quiet)E.tell({e:'sever',i:p.fi,part,lv:2,v:r3(v),by:held,X:J});if(was&&p.r.doll){p.r.doll.done=false;p.r.fix=p.r.from=null;p.r.rest=0;p.r.idle=0}if(V.by===E.me())E.note(`${label(p)}的頭斷了`);V.dead=true;V.L=max(V.L,DEAD);return true}
  if(p.r?.grip?.part===part){p.r.grip=null;if(p.r.doll)p.r.doll.pin=null}V.W=V.W.filter(w=>people.stick(p,w.v));open(p.fi,{v:arm?lv===2?[e*.24*k,1.36*k,0]:[e*.29*k,1.13*k,0]:lv===2?[e*.1*k,.83*k,0]:[e*.1*k,.45*k,0],n:arm&&lv===2?[e,0,0]:[0,-1,0],part,d:arm?lv===2?.4:.3:lv===2?.46:.36,h:1.2,f:.03},V.by);
  spray(at,v,.9);fx.burst('blood',at,16,2.2,v,.2);cry(at,'rake',1);cry(at,'fall',.6);people.voice(p,'pain');if(!quiet)E.tell({e:'sever',i:p.fi,part,lv,v:r3(v),by:held,X:J});
  if(was&&p.r.doll){p.r.doll.done=false;p.r.fix=p.r.from=null;p.r.rest=0;p.r.idle=0}
  if(V.by===E.me())E.note(`${label(p)}的${PART[part]}斷了`);return true}
 // 旁邊的人幫忙按住傷口:血流得少一點、早點醒
 const sore=p=>{const V=hurt.get(p.fi);if(!V)return null;let b=null,q=0;for(const w of V.W)if((w.r||0)>=q){const h=where(V,w);if(h){q=w.r||0;b=h.p}}return b},tend=(p,h)=>{const V=hurt.get(p.fi);if(!V||V.dead)return;for(const w of V.W)w.a*=exp(-h*.2);if(V.p?.r?.out)V.out+=h*.6;V.aided=people.now},aided=p=>{const V=hurt.get(p.fi);return!!V&&((V.aided??-9)>people.now-1.2||(V.coming||0)>people.now)};
 function stages(V,dt){ // 只有運轉小鎮的電腦決定(被我抓著的人由我決定)
  const p=V.p,r=p.r;if(p.mount&&!p.rider&&V.dead!==true&&(p.off||people.cant(p)||V.L>.2))V.foot=(V.foot||0)+dt;if(p.st==='in'&&!r){V.home+=dt;if(V.home>8)heal(V.k);return}if(p.rider){V.L=min(V.L,.24);if(!r&&V.q<5e-4&&V.L<.02)heal(V.k);return}
  const mine=r?.g?true:r?.kind==='held'?false:E.boss();if(!mine)return;
  if(E.boss()&&(V.foot>55||p.off&&r?.kind==='bleed'&&(V.crawl=(V.crawl||0)+dt)>70)&&!r?.grip&&(V.foot>200||V.crawl>200||E.eyes().every(e=>hypot(e[0]-p.x,e[2]-p.z)>34))){bury(p);E.tell({e:'gone',i:p.fi});return} // 重傷又走不了的人,有人來接走
  if(V.L>FAINT&&r?.kind!=='down'){if(r?.g)people.release(r.g,null,false);fell(p);E.tell({e:'say',i:p.fi,n:1});say(V,1)}
  if(!E.boss())return;
  if(r?.kind==='down'){V.out+=dt;if(V.L>DEAD&&!V.dead){die(V);E.tell({e:'die',i:p.fi})}
   const D=r.doll,calm=D&&(D.done||D.touches&&D.speed<.7),wake=!V.dead&&!r.grip&&calm&&(r.out?V.q<8e-4&&V.out>16:V.L<FAINT-.02),m=E.menace?.(p);
   if(r.grip)V.out=min(V.out,.8);else if(wake&&r.play){V.play=m?0:(V.play||0)+dt;if(V.play>3.2){V.out=0;rise(p)}} // 裝死:等熊走遠了才起來
   else if(wake&&!m&&V.out>(r.trip?.9:2.6)&&!(aided(p)&&V.out<20)){V.out=0;V.L=min(V.L,.3);rise(p)}
   else if(wake&&m&&!r.out&&V.out>1.7){const f=people.foe?.(V.by||r.by),d=f?hypot(f.p[0]-p.x,f.p[2]-p.z):9;if(!f||d>1.25||V.out>4.5){V.out=0;if(people.cant(p)||V.L>.2)rise(p);else if(p.likes==='calm'&&!V.played){V.played=1;r.play=1;E.tell({e:'play',i:p.fi})}else scoot(p,f)}}
   if(V.dead){V.gone=(V.gone||0)+dt;const far=E.eyes().every(e=>hypot(e[0]-p.x,e[2]-p.z)>38);if(V.gone>80&&far||V.gone>260){bury(p);E.tell({e:'gone',i:p.fi})}}}
  else{V.out=0;if(!r&&(V.L>.07||V.q>.0012||people.hurtBad(p))&&p.st!=='in'&&V.L<FAINT&&!V.W.every(w=>w.a<.01))people.go(p,'bleed',{})}
  if(!r&&V.q<3e-4&&V.L<.01&&!people.hurtBad(p))heal(V.k)}
 // 醒著、熊還在旁邊:坐起來往後退
 function scoot(p,f){const c=p.r.J.P;if(f)p.a=p.want=Math.atan2(f.p[0]-c[0],f.p[2]-c[2]);p.x=c[0];p.z=c[2];people.go(p,'scoot',{by:hurt.get(p.fi)?.by||p.r.by||null});p.r.o=[p.x,p.z]}
 function rise(p){const c=p.r.J.P,h=p.r.J,f=sub(h.N,h.P);let x=c[0],z=c[2];const y=town.floor(x,z,c[1]+.5).y;if(town.contact(x,y+.9,z,.22,false)&&p.r.org){[x,z]=p.r.org}p.a=Math.atan2(f[0],f[2]);p.x=x;p.z=z;people.go(p,'rise',{by:hurt.get(p.fi)?.by||null});p.r.o=[x,z]}
 const say=(V,n)=>{if(V.by===E.me())E.note(label(V.p)+(n===1?'失血過多，昏倒了':'死了'))};
 function die(V){if(V.dead)return;V.dead=true;V.L=max(V.L,DEAD);if(V.p)say(V,2)}
 // 屍體消失,換一個新的居民從家裡出來
 function bury(p){const V=hurt.get(p.fi);heal(p.fi);p.hits=0;if(p.mount){if(p.r)people.end(p);if(V?.pool)V.pool.fix=false;p.off=null;people.renew(p);return}if(p.on){p.on.peds--;p.on=null}if(p.r)people.end(p);(p.to||p.at).n--;p.home.n++;p.at=p.home;p.to=null;p.path=null;p.st='in';p.x=p.home.x;p.z=p.home.z;p.dwell=rnd(200,90);p.hy=p.hp=0;p.look=null;p.wary=0;if(V?.pool)V.pool.fix=false}

 /* ============ 小鎮的貓:被抓著、掉下來、站起來或死掉 ============ */
 const mass=c=>4.2*(c.scale/.6)**3,fallHurt=v=>v<=9?0:((v-9)/6.8)**1.6;
 function hold(c){if(c.doll)return c.doll;const q=[0,sin(c.a/2),0,cos(c.a/2)];c.brain.on=false;c.stop();c.hop=null;c.prey&&(c.world.prey?.finish(c.prey),c.prey=null);const D=c.doll=new window.PET.Limp(c.motion,[c.x,c.y,c.z],q,c.scale,town,[sin(c.a)*(c.v||0),0,cos(c.a)*(c.v||0)],[0,0,0]);D.mine=true;D.rest=0;D.ht=0;E.tell({e:'take',c:c.id});dolls.push({c,D});return D}
 function see(c,D,shut){D.show(shut);PET.frame(c.group,D.c,[0,0,0,1],c.scale);c.group.visible=true;if(c.blob)c.blob.visible=false;c.x=D.c[0];c.y=D.c[1]-.12;c.z=D.c[2];c.a=D.heading(c.a);c.v=c.speed=c.w=0}
 // tone:掙扎的力氣 0~1
 function limp(c,D,dt,tone){if(!(dt>0))return;const V=hurt.get(-1-c.id),dead=!!V?.dead,out=dead||V&&V.L>FAINT,v0=D.vel;D.step(min(dt,.06),dead?.08:out?.12:D.pin?.35:D.touches?.35:1,out?0:D.pin?(tone>.12?tone*1.7:0):D.down?0:1);see(c,D,out);
  if(D.pin){D.rest=0;return}D.ht+=dt;if(D.hitN&&D.hit>2.4){const n=fallHurt(-dot(v0,D.hitN)+9.8*dt);cry(D.c,'fall',clamp(D.hit/14,.15,1));fx.burst('dust',[D.c[0],D.c[1]-.06,D.c[2]],round(3+D.hit*.7),.5+D.hit*.05);if(n>.02&&!(D.pain>=n)){const W=get(-1-c.id);W.by=E.me();W.L=min(.62,W.L+(n-(D.pain||0))*.46);D.pain=n;if(W.L>DEAD&&!W.dead){W.dead=true;E.note(c.name+'摔死了')}}}
  D.rest=D.touches&&D.speed<.5?D.rest+dt:max(0,D.rest-dt)}
 function settle(c,D){ // 落地以後
  const V=hurt.get(-1-c.id);if(V&&!V.dead&&V.L>DEAD){V.dead=true;if(V.by===E.me())E.note(c.name+'死了')}const f=town.floor(D.c[0],D.c[2],D.c[1]+.1);
  if(f.water&&!V?.dead&&D.c[1]<f.y+.25&&(D.wetT=(D.wetT||0)+.016)>1.2){D.c=[D.c[0],f.y-.185,D.c[2]];back(c,D.c,c.a,V?.L||0);return true} // 掉進水裡:浮起來,自己游回岸上(cat/cats.js 的 paddle)
  if(V?.dead){if(D.rest>1.1||D.ht>9||D.afloat&&D.ht>2.4&&D.speed<1.2){const X=D.x.map(a=>r3(sub(a,D.c))),m={e:'dead',c:c.id,p:r3(D.c),x:X};E.tell(m);D.still=true;D.mine=false;V.gone=0;return true}return false}
  if(V&&V.L>FAINT){if(D.rest>1&&V.q<8e-4&&(D.nap=(D.nap||0)+.016)>10)V.L=.3;return false}
  if(D.rest>.7||D.down>3.5){const y=town.floor(D.c[0],D.c[2],D.c[1]+.1).y;D.show(false);back(c,[D.c[0],y,D.c[2]],D.heading(c.a),V?.L||0,D);return true}return false}
 // 貓站起來,交還給小鎮
 function back(c,p,a,L,D){place(c,p,a,L,D);E.tell({e:'back',c:c.id,p:r3(p),a:+a.toFixed(2),L:+L.toFixed(3)})}
 function place(c,p,a,L,D){c.freeAt=performance.now();c.doll=null;c.away=false;[c.x,c.y,c.z]=p;c.a=a;c.speed=c.v=c.w=0;c.net=null;c.turn=undefined;if(D){c.ease=new window.PET.Ease(c.motion,D.c,[0,0,0,1],c.scale,.75)}c.motion.force('Rise');for(const l of c.motion.legs||[]){l.lock=l.step=null;l.off?.fill(0)}
  if(E.boss()){c.hop=c.to=null;c.brain.on=true;c.lost=!c.world.allowed(c.x,c.z)||c.y>c.homeY+.6;if(!c.lost)c.home={x:c.x,z:c.z,r:c.home.r};c.brain.scared=9;c.brain.excite=1;c.brain.start(E.foe()?'startle':'observe',E.foe())}
  if(L>0){const V=get(-1-c.id);V.L=max(V.L,L)}}
 function frozen(c,p,x){const V=get(-1-c.id);V.dead=true;V.L=max(V.L,DEAD);const k=c.scale,s=new window.PET.Skin(c.motion,[c.x,c.y,c.z],[0,sin(c.a/2),0,cos(c.a/2)],k),X=x.map(a=>add(a,p));s.apply(X,p,true);PET.frame(c.group,p,[0,0,0,1],k);c.group.visible=true;c.x=p[0];c.y=p[1]-.12;c.z=p[2];c.brain.on=false;c.doll={still:true,vel:[0,0,0]}}
 // 朋友的老鷹抓著的貓:照送來的質點擺。g:[編號, 失血, 死了嗎, 質點…]
 function show(id,p,x,dead,L,by){const c=cats()[id];if(!c||c.doll?.mine||c.doll?.still||performance.now()-(c.freeAt||-1e9)<700)return; // 已經落地了,晚到的姿勢不要
  if(!c.doll||c.doll.by!==by||!c.doll.skin)c.doll={by,skin:new window.PET.Skin(c.motion,[c.x,c.y,c.z],[0,sin(c.a/2),0,cos(c.a/2)],c.scale),vel:[0,0,0],pin:true};c.brain.on=false;c.doll.t=0;const o=x.slice(0,3).reduce((s,a)=>add(s,a,1/3),[0,0,0]);c.doll.skin.apply(x,o,dead);PET.frame(c.group,o,[0,0,0,1],c.scale);c.group.visible=true;if(c.blob)c.blob.visible=false;c.x=o[0];c.y=o[1]-.12;c.z=o[2]}
 function catTick(V,dt){const c=V.c,D=c.doll;if(V.dead&&D?.still&&E.boss()){V.gone=(V.gone||0)+dt;if(V.gone>80&&E.eyes().every(e=>hypot(e[0]-c.x,e[2]-c.z)>38)||V.gone>260){home(c);E.tell({e:'home',c:c.id})}}else if(!D&&V.L>FAINT&&E.boss()&&!c.player&&!c.away){hold(c).pin=null}else if(!D&&V.q<3e-4&&V.L<.01)heal(V.k)}
 function home(c){heal(-1-c.id);const h=c.start;c.doll=null;[c.x,c.y,c.z]=[h.x,h.y,h.z];c.home={x:h.x,z:h.z,r:h.r};c.lost=false;c.net=null;c.turn=undefined;c.motion.force('Move');if(E.boss()){c.brain.on=true;c.brain.start('observe')}}

 /* ============ 獵物:老鷹準星附近有什麼 ============ */
 const manMass=p=>round(48+p.c1*26+p.c3*10-(p.role==='elder'?7:0));
 function prey(x,z,R){const o=[],near=(q,r=R)=>abs(q.x-x)<r&&abs(q.z-z)<r;
  for(const b of E.flock?.list||[])if(b.st!=='away'&&b.st!=='held'&&near(b))o.push({kind:'bird',ref:b,m:b.m,name:b.kind?'鴿子':'小麻雀',x:b.x,y:b.y+.06*b.s,z:b.z});
  for(const c of cats())if(!c.player&&!c.away&&!c.doll&&near(c))o.push({kind:'cat',ref:c,m:mass(c),name:c.name,x:c.x,y:c.y+.2,z:c.z});
  for(const m of E.mateBirds())if(near(m.p))o.push({kind:'bird',ref:m,mate:true,m:.028,name:m.name,x:m.p.x,y:m.p.y+.05,z:m.p.z});
  for(const p of people.folk){if(p.rider&&near(p.rider))people.seat(p);if(!p.kid&&p.st!=='in'&&p.r?.kind!=='down'&&!p.r?.g&&p.r?.kind!=='held'&&near(p))o.push({kind:'man',ref:p,m:manMass(p),name:label(p),x:p.x,y:1.3,z:p.z})}return o}
 // 這隻獵物現在在哪裡、跑多快;不在了回傳 null
 function at(q){const r=q.ref;if(q.kind==='bird')return q.mate?r.seen&&!r.p.dead?{p:[r.p.x,r.p.y+.05,r.p.z],v:[...r.p.v]}:null:r.st==='held'||r.st==='away'?null:{p:[r.x,r.y+.06*r.s,r.z],v:r.st==='fly'?[...r.v]:[0,0,0]};
  if(q.kind==='cat')return r.doll||r.player||r.away?null:{p:[r.x,r.y+.2,r.z],v:[sin(r.a)*r.v,0,cos(r.a)*r.v]};if(r.st==='in'||r.r?.kind==='down')return null;if(r.rider)people.seat(r);const s=r.rider?r.rider.v:r.mv;return{p:people.partAt(r,q.part||'chest'),v:[sin(r.a)*s,0,cos(r.a)*s]}}
 // 貓在地上揮爪、麻雀在地上啄:面前有沒有人的腳
 function legs(p,f,R){let b=null,d0=R;for(const q of people.out){if(q.st==='in'||q.r?.kind==='down'||q.r?.g||abs(q.x-p[0])>1.2||abs(q.z-p[2])>1.2)continue;const d=hypot(q.x-p[0],q.z-p[2]);if(d<d0&&(q.x-p[0])*f[0]+(q.z-p[2])*f[2]>d*.35&&p[1]<1){d0=d;b=q}}return b}

 /* ============ 每一格 ============ */
 let beat=0,told=0;
 function update(dt){if(!(dt>0))return;for(let i=dolls.length;i--;){const{c,D}=dolls[i];if(c.doll!==D){dolls.splice(i,1);continue}if(D.pin)continue;limp(c,D,dt,1);if(settle(c,D))dolls.splice(i,1)}
  for(const c of cats())if(c.doll&&!c.doll.mine&&!c.doll.still&&(c.doll.t=(c.doll.t||0)+dt)>2.5&&E.boss())place(c,[c.x,town.floor(c.x,c.z,c.y+.5).y,c.z],c.a,0); // 抓著牠的人斷線了
  limbs?.update(dt);for(const V of[...hurt.values()]){flow(V,dt);if(V.p)stages(V,dt);else catTick(V,dt)}wet(dt);
  if(E.live()&&E.boss()&&(beat-=dt)<0){beat=1.5;const L=[...hurt.values()].map(V=>[V.k,+V.L.toFixed(3),V.dead?1:0]);if(L.length||told)E.tell({e:'lost',L});told=L.length}}

 /* ============ 連線 ============ */
 const num=(v,n)=>Array.isArray(v)&&v.length===n&&v.every(q=>Number.isFinite(q)&&abs(q)<2e3),good=k=>Number.isInteger(k)&&!!who(k);
 function remote(d,id){
  if(d.e==='cut'){if(good(d.k)&&num(d.v,3)&&num(d.n,3)&&d.d>=0&&d.d<1&&d.f>=0&&d.f<1)open(d.k,{v:d.v,n:d.n,d:d.d,f:d.f,part:people.PARTS.includes(d.part)?d.part:null,h:clamp(+d.h||0)},typeof d.by==='string'?d.by:null);return true}
  if(d.e==='spray'){if(num(d.p,3)&&num(d.v,3)){const k=clamp(+d.k||0);if(!d.t)spray(d.p,d.v,k);cry(d.p,k>.24?'rake':'claw',clamp(.45+k))}return true}
  if(d.e==='shove'){const p=folk[d.i];if(p&&num(d.p,3)&&num(d.v,3))shove(p,d.p,d.v.map(q=>clamp(q,-6,6)),true);return true}
  if(d.e==='say'){const V=hurt.get(d.i);if(V?.p)say(V,1);return true}if(d.e==='die'){const V=folk[d.i]&&get(d.i);if(V)die(V);return true}
  if(d.e==='gone'){const p=folk[d.i];if(p)bury(p);return true}
  if(d.e==='grip'){const p=folk[d.i];if(p&&!p.kid&&typeof d.by==='string'&&d.by.length<20&&TI[d.n]!==undefined&&NODE[d.part])grip(p,d.by,d.part,true,d.n);return true}
  if(d.e==='drag'||d.e==='drop'){const p=folk[d.i],D=p?.r?.doll;if(D&&Array.isArray(d.x)&&d.x.length===D.x.length&&d.x.every(q=>num(q,3)))if(d.e==='drag'&&p.r.grip&&hypot(...sub(d.x[0],D.x[0]))<2.5)p.r.net={x:d.x,t:0};else{const far=hypot(...sub(d.x[0],D.x[0]))>2.5,s=far?1:d.e==='drop'?.7:.5;D.x.forEach((q,i)=>{for(let j=0;j<3;j++)q[j]=mix(q[j],d.x[i][j],s)})}if(p&&d.e==='drop')drop(p,true);return true}
  if(d.e==='sever'){const p=folk[d.i];if(p&&!p.kid&&LIMB.test(d.part)&&(d.lv===1||d.lv===2)&&num(d.v,3)&&Array.isArray(d.X)&&d.X.length===3&&d.X.every(q=>num(q,3)))sever(p,d.part,d.lv,d.v,typeof d.by==='string'?d.by:null,true,d.X);return true}
  if(d.e==='bits'){limbs?.take(d.L);return true}if(d.e==='laid'){limbs?.laid(d.q);return true}if(d.e==='loose'){if(typeof d.by==='string')limbs?.drop(d.by);return true}if(d.e==='play'){const r=folk[d.i]?.r;if(r?.kind==='down')r.play=1;return true}
  if(d.e==='off'||d.e==='on'){people.remote2?.(d);return true}if(d.e==='swing'){people.swung?.(d);return true}
  if(d.e==='lie'){const r=folk[d.i]?.r;if(r?.kind==='down'&&r.doll&&Array.isArray(d.x)&&d.x.length===r.doll.x.length&&d.x.every(q=>num(q,3))){r.from=r.doll.x.map(q=>[...q]);r.fix=d.x;r.ft=0}return true}
  if(d.e==='lost'){if(!E.boss()&&Array.isArray(d.L)){const on=new Set;for(const[k,L,x]of d.L.slice(0,80)){if(!good(k)||!Number.isFinite(L))continue;on.add(k);const V=get(k);V.L+=(clamp(L,0,.62)-V.L)*.5;if(x&&!V.dead)V.dead=true;V.miss=0}for(const V of[...hurt.values()])if(!on.has(V.k)&&(V.miss=(V.miss||0)+1)>2)heal(V.k)}return true}
  if(d.e==='take'){const c=cats()[d.c];if(c&&!c.doll?.mine){c.brain.on=false;c.freeAt=0;c.doll={by:id,t:0,vel:[0,0,0],pin:true}}return true}
  if(d.e==='back'){const c=cats()[d.c];if(c&&num(d.p,3)&&Number.isFinite(d.a)&&!c.doll?.mine)place(c,d.p,d.a,clamp(+d.L||0,0,.6));return true}
  if(d.e==='dead'){const c=cats()[d.c];if(c&&!c.doll?.mine&&num(d.p,3)&&Array.isArray(d.x)&&d.x.length===window.PET.LIMP&&d.x.every(q=>num(q,3)))frozen(c,d.p,d.x);return true}
  if(d.e==='home'){const c=cats()[d.c];if(c&&!c.doll?.mine)home(c);return true}
  if(d.e==='freed'){const b=E.flock?.list[d.b];if(E.boss()&&b&&num(d.p,3)&&b.by===id)E.flock.free(b,d.p);return true}
  if(d.e==='sick'){ // 剛加入:已經受傷的人
   if(!good(d.k)||!Array.isArray(d.W))return true;const V=get(d.k);V.L=clamp(+d.L||0,0,.62);V.dead=!!d.x;if(V.p&&d.j&&typeof d.j==='object'){V.p.inj={};for(const n of people.PARTS)if(d.j[n]>0)V.p.inj[n]=clamp(+d.j[n],0,1.2)}V.W=d.W.slice(0,7).filter(w=>num(w,10)).map(w=>({v:w.slice(0,3),n:w.slice(3,6),a:w[6],T:max(1,w[7]),t:w[8],s:w[9]}));if(V.p&&d.o&&typeof d.o==='object'&&!V.p.kid){V.p.off={};for(const n of['armL','armR','legL','legR','head'])if(d.o[n]===1||d.o[n]===2)V.p.off[n]=d.o[n]}if(V.p&&d.J&&d.J.length===window.TownDoll.N&&d.J.every(q=>num(q,3))){const p=V.p;if(p.st==='in')p.st='stay';p.x=d.J[0][0];p.z=d.J[0][2];if(p.r)people.end(p);people.go(p,'down',{out:1},true);lie(p,p.r,0);p.r.from=d.J;p.r.fix=d.J;p.r.ft=.98;lie(p,p.r,0)}return true}
  return false}
 // 新加入的人:把現在所有受傷的告訴他
 function all(id){for(const V of hurt.values()){const D=V.p?.r?.kind==='down'&&V.p.r.doll;E.tell({e:'sick',k:V.k,L:+V.L.toFixed(3),x:V.dead?1:0,j:V.p?.inj||null,...(V.p?.off?{o:V.p.off}:{}),W:V.W.map(w=>[...r3(w.v),...r3(w.n),+w.a.toFixed(3),w.T,+w.t.toFixed(1),+w.s.toFixed(2)]),...(D?{J:D.x.map(r3)}:{})},id);if(V.c?.doll?.still&&V.c.doll.x)E.tell({e:'dead',c:V.c.id,p:r3(V.c.doll.c),x:V.c.doll.x.map(a=>r3(sub(a,V.c.doll.c)))},id)}if(limbs?.bits.length)E.tell({e:'bits',L:limbs.all()},id)}
 function left(id){for(const c of cats())if(c.doll&&!c.doll.mine&&!c.doll.still&&c.doll.by===id)c.doll.t=9}
 function clear(){for(const k of[...hurt.keys()])heal(k);stains.length=drops.length=0;dirty=true;limbs?.clear()}
 return{grip,plain,spots,aimAt,chew,drop,yank,rend,sever,sore,tend,aided,limbs,watching:()=>E.eyes(),cut,person,fell,shove,lie,update,paint,hold,limp,see,prey,at,legs,show,remote,all,left,clear,hurt,stains,drops,mass,manMass,spray,cry,place,back,home,dolls,FAINT,DEAD,kidNote,label,PART,get lost(){return p=>hurt.get(keyOf(p))?.L||0},of:v=>hurt.get(keyOf(v))}
};
