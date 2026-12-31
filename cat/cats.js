/* 把動物放進禾雀鎮:地面、障礙、馬路、會動的東西都從小鎮讀,再交給 Pet/Brain。
   要加別的品種或動物,在 PLACES 加一筆,breed 填 PET.breeds 裡的名字。 */
(function(){'use strict';
const PET=window.PET,{Pet,Model,math:{clamp,mix}}=PET,{hypot,floor,abs,max,min,sin,cos,PI}=Math,NONE=[],GRID=8;
PET.town=function({S,game,scene,cam,gl,view}){
 const T=game.town,bird=game.bird,cats=[],near=new Map,roads=S.edges.map(e=>{const a=e.A,b=e.B,m=.45;return e.k%2?[min(a.x,b.x)-a.hv,max(a.x,b.x)+b.hv,a.z-e.h-m,a.z+e.h+m]:[a.x-e.h-m,a.x+e.h+m,min(a.z,b.z)-a.hh,max(a.z,b.z)+b.hh]});
 // 附近的馬路、樹幹、停著的車,每 8 公尺一格記起來
 const around=(x,z)=>{const i=floor(x/GRID),j=floor(z/GRID),k=i+','+j;let c=near.get(k);if(!c){const X=(i+.5)*GRID,Z=(j+.5)*GRID,R=GRID;c={roads:roads.filter(r=>X>r[0]-R&&X<r[1]+R&&Z>r[2]-R&&Z<r[3]+R),solids:S.solids.filter(b=>X>b.x0-R&&X<b.x1+R&&Z>b.z0-R&&Z<b.z1+R).map(b=>[b.x0,b.x1,b.z0,b.z1]),trunks:T.trunks.filter(t=>hypot(t.x-X,t.z-Z)<R),parked:S.parked.filter(p=>hypot(p.x-X,p.z-Z)<R+3)};near.set(k,c)}return c};
 const still=f=>{const L=T.live;T.live=NONE;try{return f()}finally{T.live=L}}; // 貓走路只看固定的東西;車在馬路上,貓不會去
 const world={
  floor:(x,z,limit)=>still(()=>T.floor(x,z,limit)),
  allowed(x,z){const c=around(x,z),q=r=>x>r[0]&&x<r[1]&&z>r[2]&&z<r[3];return!c.roads.some(q)&&!c.solids.some(q)}, // 不上馬路、不進房子
  free(x,z,y,r){const c=around(x,z);for(const t of c.trunks)if(hypot(t.x-x,t.z-z)<t.r+r&&y<t.y1&&y+.3>t.y0)return false;
   for(const p of c.parked){const b=T.boxes(p.t,1)[0],C=cos(p.a),s=sin(p.a),dx=x-p.x,dz=z-p.z;if(abs(C*dx-s*dz)<b[0]/2+r&&abs(s*dx+C*dz-b[4])<b[1]/2+r)return false}
   return still(()=>!T.contact(x,y+r+.07,z,r,true)&&!T.contact(x,y+.34,z,r*.7,true))},
  quick(){const o=[];if(game.active&&game.running&&(game.role==='bird'&&!bird.dead||game.role==='eagle'&&!game.eagle.dead))o.push({id:'bird',kind:'bird',x:bird.x,y:bird.y,z:bird.z,speed:bird.speed,size:game.role==='eagle'?.3:.05});if(game.net)for(const m of game.net.mates.values())if(m.seen&&!m.p.dead&&!m.p.idle&&!m.isCat&&!m.isBear)o.push({id:'mate'+m.id,kind:'bird',x:m.p.x,y:m.p.y,z:m.p.z,speed:m.p.speed,size:.05});return o},
  movers(x,z,R){const o=[],add=(id,kind,q,y,speed,size)=>{if(abs(q.x-x)<R&&abs(q.z-z)<R)o.push({id,kind,x:q.x,y,z:q.z,speed,size})};
   if(game.active&&(game.role==='bird'&&!bird.dead||game.role==='eagle'&&!game.eagle.dead))add('bird','bird',bird,bird.y,game.running?bird.speed:0,game.role==='eagle'?.3:.05);if(game.net)for(const m of game.net.mates.values())if(m.seen&&!m.p.dead&&!m.isBear)add('mate'+m.id,m.isCat?'cat':'bird',m.p,m.p.y,m.p.idle?0:m.p.speed,.05);
   for(const b of game.bears?.bears()||[])add(b,'bear',b,b.y+.5,abs(b.v),1.3);for(const c of S.cars)add(c,'car',c,.2,c.v,.7);for(const p of S.peds)if(p.st!=='in')add(p,'person',p,.2,p.mv||0,p.kid?1.1:1.5);for(const c of cats)if(!c.away&&!c.doll)add(c,'cat',c,c.y,c.v,.2);return o},
  // 可以跳上去的矮平台:長椅、雕像底座、花台
  ledges(x,z,R){const o=[],y=world.floor(x,z,T.floor(x,z,1.2).y+.1).y;const known=S.benches.map(b=>[b.x,b.z]);if(S.statue)for(let k=0;k<10;k++){const a=Math.random()*PI*2;known.push([S.statue.x+sin(a)*7,S.statue.z+cos(a)*7])}const pts=known.filter(q=>hypot(q[0]-x,q[1]-z)<R);for(let i=0;i<40;i++){const a=Math.random()*PI*2,r=Math.sqrt(Math.random())*R;pts.push([x+sin(a)*r,z+cos(a)*r])}
   for(const[X,Z]of pts){if(o.length>=4)break;const t=world.floor(X,Z,y+.56);if(t.water||t.y-y<.16||t.y-y>.5||t.n[1]<.97||!world.allowed(X,Z)||!world.free(X,Z,t.y,.14))continue;
    if(![[.13,0],[-.13,0],[0,.13],[0,-.13]].every(([p,q])=>abs(world.floor(X+p,Z+q,t.y+.1).y-t.y)<.02))continue;
    let best=null;for(let k=0;k<12;k++){const b=k/12*PI*2,u=sin(b),v=cos(b);for(let d=.14;d<.9;d+=.06){const f=world.floor(X+u*d,Z+v*d,t.y+.1);if(abs(f.y-y)<.07){const px=X+u*(d+.27),pz=Z+v*(d+.27);if((!best||d<best.d)&&abs(world.floor(px,pz,y+.2).y-y)<.07&&world.free(px,pz,y,.15)&&world.allowed(px,pz))best={d,x:px,z:pz};break}}}
    if(best)o.push({x:best.x,z:best.z,tx:X,tz:Z,ty:t.y})}return o},
  // 小鳥。玩家當麻雀時停在地上也算
  prey:game.flock&&{near(x,z,R){const o=game.flock.near(x,z,R).map(b=>({id:b.id,x:b.x,y:b.y,z:b.z}));if(game.easy?.()&&hypot(bird.x-x,bird.z-z)<R)o.push({id:'bird',x:bird.x,y:bird.y,z:bird.z});for(const m of game.net?.easy?.()||[])if(hypot(m.p.x-x,m.p.z-z)<R)o.push({id:'m'+m.id,x:m.p.x,y:m.p.y,z:m.p.z});return o},where:id=>id==='bird'?game.easy()?bird:null:id[0]==='m'?game.net.easy(id.slice(1))[0]?.p:game.flock.where(id),grab:(id,p,r,c)=>id==='bird'?game.nab(c,p,r):id[0]==='m'?game.net.nab(id.slice(1),c,p,r):game.flock.snatch(p,r,'n'+c.id),snatch:(p,r)=>game.snatch(p,r),finish:b=>game.flock.finish(b),warn(id,c,n){if(id==='bird')game.warn(c,n);else if(id[0]==='m')game.net.warn(id.slice(1),c,n)}},
  seen(c){game.people?.event([c.x,c.y+.2,c.z],'hunt')},
  feather(p,n){if(p)game.fx.burst('feather',p,n,.7)},
  leaf(x,y,z,big){game.fx.burst('leaf',[x,y+.02,z],big?6:2,big?.55:.16)}};
 // 腳下的柔和陰影:小鎮的太陽影子解析度照顧整條街,貓這麼小需要補一片
 const soft=(()=>{const c=document.createElement('canvas');c.width=c.height=64;const g=c.getContext('2d'),q=g.createRadialGradient(32,32,4,32,32,32);q.addColorStop(0,'rgba(16,21,26,.62)');q.addColorStop(.55,'rgba(16,21,26,.3)');q.addColorStop(1,'rgba(16,21,26,0)');g.fillStyle=q;g.fillRect(0,0,64,64);return new THREE.CanvasTexture(c)})(),plane=new THREE.PlaneGeometry(1,1).rotateX(-PI/2);
 const area=t=>S.areas.find(a=>a.t===t),mid=a=>a&&[a.cx??(a.x0+a.x1)/2,a.cz??(a.z0+a.z1)/2],h=bird.home||{x:0,z:0};
 const PLACES=[{name:'橘子',where:'榕樹街',at:[h.x-.6,h.z+7],r:3,range:7,size:1,nature:{energy:.6,nosy:.8,lazy:.4,shy:.3}},{name:'麻糬',where:'大雕像前',at:S.statue&&[S.statue.x+2,S.statue.z+12.5],range:12,size:.9,nature:{energy:.9,nosy:.7,lazy:.2}},{name:'阿福',where:'福雀宮',at:area('temple')&&[area('temple').cx,area('temple').z1-9],range:10,size:1.08,nature:{energy:.25,nosy:.4,lazy:.95}},
  {name:'小虎',where:'菜市場',at:mid(area('market')),range:9,nature:{energy:.7,nosy:.9,lazy:.3,shy:.6}},{name:'柚子',where:'三合院',at:mid(area('farm')),range:12,size:.96,nature:{energy:.45,nosy:.5,lazy:.7}},{name:'胖胖',where:'森林公園',at:mid(area('forest')),range:12,size:1.05,nature:{energy:.35,nosy:.6,lazy:.8}}];
 function clear(x,z){const f=world.floor(x,z,1.4);if(f.water||f.y<0||!world.allowed(x,z)||!world.free(x,z,f.y,.2))return null;let n=0;for(let k=0;k<8;k++){const a=k*PI/4,X=x+sin(a)*.8,Z=z+cos(a)*.8,g=world.floor(X,Z,1.4);if(abs(g.y-f.y)<.15&&world.allowed(X,Z)&&world.free(X,Z,g.y,.16))n++}return n>=6?f.y:null}
 function spawn(model,profile,q){if(!q.at)return;for(let i=0;i<260;i++){const r=(q.r||9)*Math.sqrt(i/120),a=i*2.4,x=q.at[0]+sin(a)*r,z=q.at[1]+cos(a)*r,y=clear(x,z);if(y===null)continue;const c=new Pet(model,profile,world,{...q,x,z,y,id:cats.length});c.where=q.where;c.late=0;c.homeY=y;c.start={x,y,z,r:q.range||9};const b=c.blob=new THREE.Mesh(plane,new THREE.MeshBasicMaterial({map:soft,transparent:true,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-3,polygonOffsetUnits:-3}));b.rotation.order='YXZ';scene.add(c.group,b);cats.push(c);return c}console.info('找不到地方放',q.name)}
 // 模型檔比較大,小鎮開好之後才在背景載入,不拖慢開始
 const load=file=>new Promise((ok,no)=>{if(PET.glb?.[file])return ok();const s=document.createElement('script');s.src=file;s.onload=ok;s.onerror=()=>no(Error('讀不到 '+file));document.head.append(s)});
 const models={},get=async b=>models[b]||(models[b]=(async()=>{const p=PET.breeds[b],E=p.extra||[];await Promise.all([p.model,...E].map(load));const m=new Model(PET.decode(PET.glb[p.model]),p);for(const e of E)m.extend(PET.decode(PET.glb[e]),p.root);for(const e of[p.model,...E])delete PET.glb[e];await m.ready;return[m,p]})());
 const ready=(async()=>{for(const q of PLACES){const[m,p]=await get(q.breed||'tabby');spawn(m,p,q);models.tabbyKit={model:m,profile:p}}T.pets=cats;if(cats[0]){cats[0].group.updateMatrixWorld(true);gl.compile(scene,cam)}return cats})().catch(e=>{console.error('貓沒有載入',e);return cats});
 /* 被丟在水裡的貓(玩家換角色、被人甩進水裡):游到最近的岸邊再繼續過日子 */
 function paddle(c,h,D){
  const L=T.level?.(c.x,c.z)??-1e9;if(!c.raft){if(L<-1e6||c.y>L+.12||T.deep(c.x,c.z,c.y)<.1)return false;c.raft=T.bank(c.x,c.z)||[c.start.x,c.start.z];c.motion.force('Move');c.hop=c.to=null}
  const[x,z]=c.raft,dx=x-c.x,dz=z-c.z,l=hypot(dx,dz)||1,dry=()=>{c.raft=null;c.y=world.floor(c.x,c.z,1).y;c.speed=0;c.home={x:c.x,z:c.z,r:3};c.lost=true;c.brain.start('observe')};
  const w=Math.atan2(dx,dz)-c.a,t=Math.atan2(sin(w),cos(w));c.w=clamp(t*2.4,-1.8,1.8);c.a+=c.w*h;c.speed=.62*max(.25,cos(t));const X=c.x+sin(c.a)*c.speed*h,Z=c.z+cos(c.a)*c.speed*h,d=T.deep(X,Z,min(c.y,L));
  if(L<-1e6||d<.05||l<.15||still(()=>T.contact(X,L+.3,Z,.14,false))){if(d<.05&&L>-1e6&&T.level(X,Z)>-1e6||L<-1e6){c.x=X;c.z=Z}else{c.x=x;c.z=z}dry();return true} // 踩得到底了;或是碰到水圳的牆,爬上去
  c.x=X;c.z=Z;c.y+=(max(L-d,L-.185)-c.y)*min(1,h*8);c.motion.want('Move');c.show(h,0,D);return true}
 const DO={stroll:'散步',observe:'東張西望',watch:'盯著東西看',sniff:'聞味道',sit:'坐著休息',stretch:'伸懶腰',tap:'伸爪拍東西',play:'玩落葉',ledge:'找高的地方',dash:'突然想跑',startle:'嚇了一跳',aside:'讓路',hunt:'抓小鳥',feast:'吃小鳥',enjoy:'給人摸'};
 return{list:cats,world,ready,kit:()=>models.tabbyKit,doing:c=>DO[c.brain.name]||'',
  nearest(x,z,skip){let b=null,d=1e9;for(const c of cats){if(c.away||c.doll)continue;const l=hypot(c.x-x,c.z-z);if(l<d&&c!==skip){d=l;b=c}}return b},
  update(dt){
   const e=cam.matrixWorld.elements,fx=-e[8],fy=-e[9],fz=-e[10];
   const far=!!game.sync?.follow,when=far?game.sync.time():0;
   for(const c of cats){if(c.doll){if(c.blob)c.blob.visible=false;c.group.visible=true;continue}if(c.away&&!c.player){c.group.visible=c.blob.visible=false;continue}if(c.player){c.blob.visible=c.group.visible;if(!game.active)game.idle?.(dt);const p=game.player,g=p.mode==='wall'?null:world.floor(c.x,c.z,c.y+.05);if(!g)c.blob.visible=false;else{const k=c.scale/(1+max(0,c.y-g.y)*1.6);c.blob.position.set(c.x,g.y+.01,c.z);c.blob.rotation.y=c.a;c.blob.scale.set(k*.5,1,k*.92);c.blob.material.opacity=.85/(1+max(0,c.y-g.y)*2.5)}for(const m of c.motion.body.meshes)m.castShadow=true;continue}
    if(c.lost&&!far&&!c.raft&&!(T.deep?.(c.x,c.z,c.y)>.1)){const far=hypot(c.x-e[12],c.z-e[14])>28;if(far){const h=c.start;c.x=h.x;c.y=h.y;c.z=h.z;c.home={x:h.x,z:h.z,r:h.r};c.lost=false;c.motion.force('Move');c.brain.start('observe')}} // 被玩家留在屋頂或馬路上的貓,等你走遠了就回自己的地盤
    const dx=c.x-e[12],dy=c.y-e[13],dz=c.z-e[14],d=hypot(dx,dy,dz)*(cam.fov>50?1:.7),seen=d<95&&(d<5||(dx*fx+dy*fy+dz*fz)>-1.5);
    c.late+=dt;const every=!seen?.1:d>38?.03:0;if(c.late<every)continue;const t=min(c.late,.4);c.late=0;c.group.visible=seen;
    if(seen){const far=d>30;for(const m of c.motion.body.meshes)m.castShadow=!far}
    for(let q=t;q>1e-6;q-=.05){const h=min(q,.05),D=!seen?0:d>38?1:2;if(far)c.mirror(h,D,when-max(0,q-h));else if(!paddle(c,h,D))c.update(h,D)}
    const b=c.blob;b.visible=seen&&d<45&&c.y>(T.level?.(c.x,c.z)??-1e9)-.05;if(b.visible){const B=c.motion.body.gp,m=c.motion.b,up=max(0,(B[m.pelvis*3+1]-.4)*c.scale),g=c.hop?world.floor(c.x,c.z,c.y+.05).y:c.y,k=c.scale/(1+up*2.4);b.position.set(c.x+sin(c.a)*.02,g+.008,c.z+cos(c.a)*.02);b.rotation.y=c.a;b.scale.set(k*.5,1,k*.92);b.material.opacity=.85/(1+up*6)}}}}
};
})();
