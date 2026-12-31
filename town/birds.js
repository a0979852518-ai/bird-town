/* 小鎮裡的小麻雀:一群一群在地上啄食、跳來跳去,有東西靠近就整群飛走,安全了再回來。貓會抓牠們(cat/brain.js、cat/player.js)。
   模型是玩家那隻麻雀的同一份,先烤成幾個固定姿勢(站、啄、跳、拍翅六格、垂下來),再用 InstancedMesh 整批畫,三十幾隻也幾乎不花時間。 */
window.TownBirds=function(E){'use strict';
 const {scene,S,town,fx,sound,rig,size}=E,{sin,cos,hypot,abs,min,max,PI,atan2,floor,sqrt,exp}=Math,rnd=(a=1,b=0)=>b+(a-b)*Math.random(),clamp=(v,a=0,b=1)=>v<a?a:v>b?b:v,damp=(a,b,k,h)=>a+(b-a)*(1-exp(-k*h)),wrap=a=>atan2(sin(a),cos(a)),mix=(a,b,t)=>a+(b-a)*t,MAX=48;
 /* ---- 烤姿勢 ---- */
 const C=rig.map.clips,G=rig.geo,N=G.vertices.length/17;
 function bake(f){const p=rig.empty();f(p);const J=rig.jointsFor(p),P=new Float32Array(N*3),M=new Float32Array(N*3),L=new Float32Array(N*3);
  for(let i=0;i<N;i++){const o=i*17,v=G.vertices;for(let k=0;k<4;k++){const w=v[o+13+k];if(!w)continue;const e=v[o+9+k]*16;for(let j=0;j<3;j++){P[i*3+j]+=w*(J[e+j]*v[o]+J[e+4+j]*v[o+1]+J[e+8+j]*v[o+2]+J[e+12+j]);M[i*3+j]+=w*(J[e+j]*v[o+3]+J[e+4+j]*v[o+4]+J[e+8+j]*v[o+5])}}for(let j=0;j<3;j++)L[i*3+j]=min(1,v[o+6+j]*1.08)}
  const jaw=rig.world[rig.id.Jaw],body=rig.world[rig.id[rig.map.body]];return{P,M,L,front:jaw[14]-body[14]}}
 const stand=bake(p=>rig.apply(p,C.Idle,0)),flip=stand.front<0?-1:1; // 轉成 +z 是前方
 const geo=(f,c=[0,0,0])=>{const b=f===stand?stand:bake(f),g=new THREE.BufferGeometry;for(let i=0;i<N;i++){b.P[i*3]=(b.P[i*3]*flip-c[0])*size;b.P[i*3+1]=(b.P[i*3+1]-c[1])*size;b.P[i*3+2]=(b.P[i*3+2]*flip-c[2])*size;b.M[i*3]*=flip;b.M[i*3+2]*=flip}g.setAttribute('position',new THREE.BufferAttribute(b.P,3));g.setAttribute('normal',new THREE.BufferAttribute(b.M,3));g.setAttribute('color',new THREE.BufferAttribute(b.L,3));g.setIndex(new THREE.BufferAttribute(G.indices,1));return g};
 const mid=[0,.22,0],GEO=[geo(p=>rig.apply(p,C.Idle,0)),geo(p=>rig.apply(p,C.Peck,.5)),geo(p=>rig.apply(p,C.Hop,.45)),...[0,1,2,3,4,5].map(i=>geo(p=>rig.apply(p,C.Fly,i/6),mid)),
  // 被叼住:頭和翅膀垂下來。原點在身體中間,方便放到嘴裡
  geo(p=>{rig.apply(p,C.Idle,0);rig.apply(p,C.legs,1,.7);rig.bend(p,'Head',0,-flip*.9);for(const[w,k]of[[rig.map.left,1],[rig.map.right,-1]]){rig.bend(p,w[0],2,-k*.55);rig.bend(p,w[1],2,-k*.3)}},[0,.2,0])];
 const BASE=GEO.length;for(let i=0;i<BASE;i++){const g=GEO[i].clone(),c=g.attributes.color.clone(),a=c.array;for(let j=0;j<a.length;j+=3){const l=min(1,(a[j]*.35+a[j+1]*.5+a[j+2]*.15)*.95+.1);a[j]=l*.84;a[j+1]=l*.89;a[j+2]=l}g.setAttribute('color',c);GEO.push(g)} // 鴿子:同一副骨架,灰色、體型兩倍
 const mat=window.TownLook.lit({vertexColors:true,roughness:.75},{FUR:1,MATTE:1}),mesh=GEO.map(g=>{const o=new THREE.InstancedMesh(g,mat,MAX);o.frustumCulled=false;o.castShadow=true;o.instanceMatrix.setUsage(THREE.DynamicDrawUsage);o.count=0;o.visible=false;scene.add(o);return o});
 /* ---- 一群一群的家:公園、廟埕、市場、三合院、榕樹街 ---- */
 const area=t=>S.areas.find(a=>a.t===t),cen=a=>a&&[a.cx??(a.x0+a.x1)/2,a.cz??(a.z0+a.z1)/2],up=[0,1,0];
 const good=(x,z)=>{const f=town.floor(x,z,1.2);return!f.water&&f.y>.1&&f.y<.75&&f.n[1]>.97&&!S.solids.some(b=>x>b.x0-.3&&x<b.x1+.3&&z>b.z0-.3&&z<b.z1+.3)&&!town.ray([x,f.y+.05,z],up,2.5,false)?f.y:null};
 const HOMES=[[E.home&&[E.home.x-.6,E.home.z+9],6],[S.statue&&[S.statue.x+3,S.statue.z+15],7],[area('temple')&&[area('temple').cx,area('temple').z1-7],6],[cen(area('market')),5],[cen(area('farm')),6],[cen(area('forest')),6],[area('temple')&&[area('temple').cx+7,area('temple').z1-3],5,1],[S.statue&&[S.statue.x-6,S.statue.z+13],5,1]];
 const flocks=[],list=[];
 for(const[at,n,kind]of HOMES){if(!at)continue;let c=null;for(let i=0;i<200&&!c;i++){const r=.9*sqrt(i),a=i*2.4,x=at[0]+sin(a)*r,z=at[1]+cos(a)*r;if([[0,0],[1,0],[-1,0],[0,1],[0,-1]].every(([p,q])=>good(x+p,z+q)!==null))c=[x,z]}if(!c)continue;
  const f={c,home:c,t:rnd(20,8),calm:0,birds:[],kind:kind||0};flocks.push(f);for(let i=0;i<n;i++)f.birds.push(born(f))}
 function born(f){const b={id:'p'+list.length,f,x:0,y:0,z:0,a:rnd(6.28),st:'ground',t:rnd(1),pose:0,tilt:0,v:[0,0,0],ph:rnd(1),fear:-1,hold:null,i:list.length,s:(f.kind?2.02:1)*(.94+.12*((list.length*.618)%1)),kind:f.kind,m:f.kind?.34:.028,hop:null,gone:0};put(b);list.push(b);return b}
 function put(b){for(let i=0;i<40;i++){const r=sqrt(Math.random())*1.9,a=rnd(6.28),x=b.f.c[0]+sin(a)*r,z=b.f.c[1]+cos(a)*r,y=good(x,z);if(y!==null){b.x=x;b.y=y;b.z=z;b.st='ground';b.v=[0,0,0];return true}}b.st='away';b.gone=5;return false}
 /* ---- 害怕:誰在靠近 ---- */
 const threats=f=>{const o=[],[X,Z]=f.c,R=20,near=(x,z,r=R)=>abs(x-X)<r&&abs(z-Z)<r;
  for(const c of E.cats())if(near(c.x,c.z)){const v=c.v||0,M=c.motion,st=M?.state,low=M?.group==='low';o.push({x:c.x,y:c.y,z:c.z,r:st==='Pounce'||st==='Dive'||c.air?2.3:v<.05?(low?.32:.6):low?.5+v*1.1:1.5+v*1.5,cat:true,pounce:st==='Pounce'||st==='Dive'||!!c.air})}
  for(const p of S.peds)if(p.st!=='in'&&near(p.x,p.z,6))o.push({x:p.x,y:0,z:p.z,r:p.busy?1.6:p.mv?1.15:.5});
  for(const c of S.cars)if(near(c.x,c.z,7)&&c.v>1)o.push({x:c.x,y:0,z:c.z,r:2});
  for(const q of E.flyers())if(near(q.x,q.z))o.push(q);return o};
 // 飛去哪裡:附近的樹枝、電線,或同一塊地的另一邊。路上不能穿過房子
 const clear=(a,b)=>{const d=[b[0]-a[0],b[1]-a[1],b[2]-a[2]],l=hypot(...d);return l<.2||!town.ray(a,d.map(v=>v/l),l-.15,false)};
 function flee(b,from){const o=[b.x,b.y+.12,b.z],L=S.nearPerches(b.x,5,b.z,24).filter(p=>p.open&&p.y-b.y>1.8&&hypot(p.x-b.x,p.z-b.z)>3);let to=null;
  for(let i=0;i<7&&!to&&L.length;i++){const p=L[floor(min(L.length,60)*Math.random())],q=[p.x,p.y,p.z];if(from&&(q[0]-b.x)*(b.x-from.x)+(q[2]-b.z)*(b.z-from.z)<-2)continue;if(list.some(k=>k!==b&&k.to&&hypot(k.to[0]-q[0],k.to[1]-q[1],k.to[2]-q[2])<.12))continue;if(clear([o[0],o[1]+1.3,o[2]],[q[0],q[1]+.12,q[2]]))to=q}
  if(!to){const a=from?atan2(b.x-from.x,b.z-from.z)+rnd(.8,-.8):rnd(6.28);for(let r=9;r>2&&!to;r-=1.5){const x=b.x+sin(a)*r,z=b.z+cos(a)*r,y=good(x,z);if(y!==null&&clear([o[0],o[1]+.8,o[2]],[x,y+.4,z]))to=[x,y,z]}}
  if(!to)to=[b.x,b.y+7,b.z];fly(b,to,from);b.stay=rnd(26,11)}
 function fly(b,to,from){const a=from?atan2(b.x-from.x,b.z-from.z):atan2(to[0]-b.x,to[2]-b.z);b.st='fly';b.to=to;b.t=0;b.pose=3;b.v=[sin(a)*1.4,3.3,cos(a)*1.4];b.fear=-1;b.hop=null;flap(b)}
 function flap(b){const e=E.ear(),l=hypot(b.x-e[0],b.y-e[1],b.z-e[2]);if(l<16&&sound.ctx&&sound.on&&!sound.quiet)sound.puff(900,.09,.09*(1-l/16)**2+.0002,.7,.5)}
 function chirp(b){const e=E.ear(),l=hypot(b.x-e[0],b.y-e[1],b.z-e[2]);if(l<20&&sound.ctx&&sound.on&&!sound.quiet)sound.tone(rnd(5200,3600),.06,.035*(1-l/20)**2+.0002,'sine',rnd(1.35,.75))}
 /* ---- 每一格 ---- */
 function step(b,h){
  b.t+=h;const f=b.f;
  if(b.st==='held')return;if(b.st==='away'){if((b.gone-=h)<0){if(!(E.ears?.()||[E.ear()]).some(e=>hypot(f.c[0]-e[0],f.c[1]-e[2])<14)||b.gone<-30){if(put(b))b.gone=0;else b.gone=6}}return}
  if(b.st==='ground'){
   if(b.fear>=0&&(b.fear-=h)<0){flee(b,b.why);return}
   if(b.hop){const H=b.hop,u=min(1,(H.t+=h)/H.T);b.x=mix(H.x0,H.x,u);b.z=mix(H.z0,H.z,u);b.y=mix(H.y0,H.y,u)+sin(u*PI)*H.h;b.pose=u<1?2:0;if(u>=1)b.hop=null;return}
   b.a=wrap(b.a+clamp(wrap((b.face??b.a)-b.a),-9*h,9*h));
   if((b.next=(b.next??rnd(.6))-h)<0){const r=Math.random();
    if(r<.52){b.n=1+floor(rnd(4));b.pk=0}else if(r<.82){const back=hypot(b.x-f.c[0],b.z-f.c[1]),a=back>1.8?atan2(f.c[0]-b.x,f.c[1]-b.z)+rnd(.6,-.6):b.a+rnd(1.2,-1.2),d=rnd(.17,.07),x=b.x+sin(a)*d,z=b.z+cos(a)*d,y=good(x,z);b.face=a;if(y!==null)b.hop={x0:b.x,z0:b.z,y0:b.y,x,z,y,t:0,T:rnd(.15,.11),h:rnd(.04,.02)}}else b.face=b.a+rnd(1.4,-1.4);
    b.next=rnd(.9,.25)+(b.n||0)*.26;if(Math.random()<.05)chirp(b)}
   if(b.n){b.pk+=h/.26;const u=b.pk%1;b.pose=u>.3&&u<.7?1:0;b.tilt=.3*sin(min(1,u)*PI);if(b.pk>=b.n){b.n=0;b.pose=0}}else{b.pose=0;b.tilt=damp(b.tilt,0,14,h)}return}
  if(b.st==='perch'){b.pose=0;b.tilt=0;if((b.next=(b.next??1)-h)<0){b.next=rnd(3,.8);b.face=b.a+rnd(1.2,-1.2);if(Math.random()<.25)chirp(b)}b.a=wrap(b.a+clamp(wrap((b.face??b.a)-b.a),-7*h,7*h));
   if((b.stay-=h)<0){if(f.calm>4){const a=rnd(6.28),r=rnd(1.7),x=f.c[0]+sin(a)*r,z=f.c[1]+cos(a)*r,y=good(x,z);if(y!==null&&clear([b.x,b.y+.3,b.z],[x,y+.5,z])){fly(b,[x,y,z]);b.stay=0;b.v[1]=1}else b.stay=rnd(3,1)}else b.stay=rnd(4,1.5)}return}
  // 飛:先往上竄,再轉向目標,快到時減速
  const d=[b.to[0]-b.x,b.to[1]-b.y,b.to[2]-b.z],l=hypot(...d),flat=hypot(d[0],d[2]);if(l<.12||b.t>14){[b.x,b.y,b.z]=b.to;b.v=[0,0,0];b.tilt=0;b.pose=0;b.st=good(b.x,b.z)===b.y?'ground':'perch';b.next=rnd(1.2,.3);b.face=b.a;if(b.to[1]-town.floor(b.x,b.z,b.y+.05).y>5&&!S.nearPerches(b.x,b.y,b.z,.3).length)put(b);return}
  const sp=min(8.5,.9+l*1.9),w=[d[0]/l*sp,d[1]/l*sp+(flat>3?1.1:0),d[2]/l*sp],k=1-exp(-(b.t<.25?1.2:b.t<.7?4:7)*h);for(let i=0;i<3;i++)b.v[i]+=(w[i]-b.v[i])*k;b.x+=b.v[0]*h;b.y+=b.v[1]*h;b.z+=b.v[2]*h;
  if(hypot(b.v[0],b.v[2])>.3)b.a=wrap(b.a+wrap(atan2(b.v[0],b.v[2])-b.a)*min(1,h*12));b.tilt=damp(b.tilt,-clamp(b.v[1]*.13,-.5,.75),9,h);b.ph=(b.ph+h*(l<1.5||b.v[1]>.5?15:11))%1;b.pose=3+floor(b.ph*6)%6}
 let scan=0,now=0;
 function update(dt){
  if(dt<=0)return;now+=dt;if(E.follow?.()){mirror(dt);return}scan-=dt;const look=scan<0;if(look)scan=.09;const e=E.ears?.()||[E.ear()];
  for(const f of flocks){const far=f.far=!e.some(q=>hypot(f.c[0]-q[0],f.c[1]-q[2])<160);
   if(look){const T=threats(f);f.calm=T.some(t=>hypot(t.x-f.c[0],t.z-f.c[1])<max(5,t.r+1))?0:f.calm+.09;
    if(T.length)for(const b of f.birds){if(b.st!=='ground'||b.fear>=0)continue;for(const t of T){const d=hypot(t.x-b.x,(t.y||0)-b.y,t.z-b.z),R=t.r*(b.n&&!t.pounce?.72:1);if(d<R){b.why=t;b.fear=t.pounce?rnd(1.2,.35):rnd(.22,.04);if(!t.pounce||Math.random()<.6)for(const o of f.birds)if(o!==b&&o.st==='ground'&&o.fear<0&&hypot(o.x-b.x,o.z-b.z)<4){o.why=t;o.fear=(t.pounce?rnd(1.2,.4):b.fear+rnd(.35,.05))}break}}}
    if((f.t-=.09)<0){f.t=rnd(30,12);const a=rnd(6.28),r=rnd(6,2),x=f.home[0]+sin(a)*r,z=f.home[1]+cos(a)*r;if(good(x,z)!==null&&clear([f.c[0],1,f.c[1]],[x,1,z]))f.c=[x,z]}}
   if(far&&!f.birds.some(b=>b.st==='held')){for(const b of f.birds)if(b.st==='away')step(b,dt);continue}for(const b of f.birds)step(b,min(dt,.05))}}
 /* ---- 被貓抓 ---- */
 const alive=b=>b.st==='ground'||b.st==='fly';
 function near(x,z,R){return list.filter(b=>b.st==='ground'&&hypot(b.x-x,b.z-z)<R)}
 const where=id=>{const b=list.find(q=>q.id===id);return b&&b.st==='ground'?b:null};
 function snatch(p,r,by){let best=null,d0=r;for(const b of list){if(!alive(b))continue;const d=hypot(b.x-p[0],(b.y+.05-p[1])*.8,b.z-p[2]);if(d<d0){d0=d;best=b}}if(!best)return null;return catch_(best,p,by)}
 function catch_(best,p,by){best.st='held';best.by=by;best.lock=now+1;best.w=null;best.fear=-1;best.hop=null;best.left=1;fx.burst('feather',[best.x,best.y+.06,best.z],7,1.1);chirp(best);for(const o of best.f.birds)if(o!==best&&o.st==='ground'){o.why={x:p[0],y:p[1],z:p[2]};o.fear=rnd(.25)}return best}
 // 從爪子裡逃掉
 function free(b,p){[b.x,b.y,b.z]=p;b.by=null;b.lock=now+1;b.w=null;if(E.follow?.()){b.st='fly';E.tell?.({e:'freed',b:b.i,p:p.map(v=>+v.toFixed(2))});return}flee(b,{x:p[0]+rnd(1,-1),z:p[2]+rnd(1,-1)})}
 const ghost=()=>({ghost:true,st:'held',left:1,s:1}); // 玩家的麻雀被抓時,貓嘴裡叼的這一隻
 function finish(b){if(b.ghost)return;b.st='away';b.by=null;b.gone=rnd(120,60);b.left=1;b.lock=now+1;if(E.follow?.())E.tell?.({e:'eaten',b:b.i})}
 /* ---- 連線:一台電腦負責讓小鳥活動,其他人收位置,晚 0.15 秒平順地畫出來 ---- */
 const ST=['ground','perch','fly','held','away'];
 // 每隻 10 個位元組:位置相對於牠那一群的中心
 function write(W,all){const L=flocks.filter(f=>all||!f.far||(f.tick=(f.tick||0)+1)%10===0);W.u8(L.length);for(const f of L){W.u8(flocks.indexOf(f));W.f32(f.c[0]);W.f32(f.c[1]);for(const b of f.birds){W.i16((b.x-f.c[0])*400);W.i16(b.y*400);W.i16((b.z-f.c[1])*400);W.i8(wrap(b.a)*40);W.u8(b.pose|ST.indexOf(b.st)<<4);W.i8(b.tilt*100);W.u8((b.ph||0)*250)}}}
 function read(B,t){const n=B.u8();for(let i=0;i<n;i++){const f=flocks[B.u8()];if(!f)throw Error('小鳥');f.c=[B.f32(),B.f32()];for(const b of f.birds){const q=[t,f.c[0]+B.i16()/400,B.i16()/400,f.c[1]+B.i16()/400,B.i8()/40,B.u8(),B.i8()/100,B.u8()/250];if(!ST[q[5]>>4])throw Error('小鳥');(b.w=b.w||[]).push(q);if(b.w.length>8)b.w.shift()}}}
 function mirror(dt){const t=E.time();for(const b of list){const L=b.w;if(!L?.length)continue;while(L.length>1&&L[1][0]<=t)L.shift();if(b.lock>now)continue;const p=L[0],q=L[1]||p,u=q===p?0:clamp((t-p[0])/(q[0]-p[0]||1)),far=hypot(p[1]-q[1],p[3]-q[3])>4,c=u>=1||far?q:p,st=ST[c[5]>>4],was=b.st;
   if(far)[b.x,b.y,b.z]=q.slice(1,4);else{b.x=mix(p[1],q[1],u);b.y=mix(p[2],q[2],u);b.z=mix(p[3],q[3],u)}b.a=wrap(p[4]+wrap(q[4]-p[4])*u);b.tilt=mix(p[6],q[6],u);b.st=st;b.pose=c[5]&15;if(b.pose>9)b.pose=0;
   if(st==='fly'){b.ph=((b.ph||0)+dt*12)%1;b.pose=3+floor(b.ph*6)%6;if(was==='ground'||was==='perch')flap(b)}if(st==='held'&&(was==='ground'||was==='fly'))fx.burst('feather',[b.x,b.y+.06,b.z],7,1.1)}}
 // 接手運轉:從現在看到的樣子繼續
 function own(){for(const b of list){b.w=null;b.fear=-1;b.hop=null;b.n=0;b.v=[0,0,0];if(b.st==='fly')b.t=0,b.to=b.to||[b.x,b.y,b.z],flee(b,null);if(b.st==='perch')b.stay=b.stay>0?b.stay:rnd(12,3);if(b.st==='away')b.gone=b.gone>0?b.gone:rnd(60,20);if(b.st==='held'&&!b.by)finish(b)}}
 /* ---- 畫面 ---- */
 const m4=new THREE.Matrix4(),qa=new THREE.Quaternion(),qb=new THREE.Quaternion(),pv=new THREE.Vector3(),sv=new THREE.Vector3(),X=new THREE.Vector3(1,0,0),Y=new THREE.Vector3(0,1,0);
 function draw(cam,holders){
  const c=cam.position,n=mesh.map(()=>0);for(const b of list){if(b.st==='away'||b.st==='held')continue;const dx=b.x-c.x,dz=b.z-c.z;if(dx*dx+dz*dz>8100)continue;const fl=b.pose>2,k=b.pose+(b.kind?BASE:0);if(n[k]>=MAX)continue;qa.setFromAxisAngle(Y,b.a).multiply(qb.setFromAxisAngle(X,b.tilt));m4.compose(pv.set(b.x,b.y+(fl?.22*size*b.s:0),b.z),qa,sv.setScalar(b.s));mesh[k].setMatrixAt(n[k]++,m4)}
  for(const h of holders){const K=(h.pose??BASE-1)+(h.k?BASE:0);if(n[K]>=MAX)break;const s=max(.35,.45+.55*(h.left??1))*(h.s||1);m4.compose(pv.set(...h.p),qa.set(...h.q),sv.setScalar(s));mesh[K].setMatrixAt(n[K]++,m4)}
  mesh.forEach((o,i)=>{o.count=n[i];o.visible=n[i]>0;if(n[i])o.instanceMatrix.needsUpdate=true})}
 return{free,BASE,update,draw,write,read,own,catch_,near,where,snatch,ghost,finish,list,flocks,good}
};
