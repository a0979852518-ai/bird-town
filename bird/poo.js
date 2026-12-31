/* 鳥大便。從鳥身上帶著飛行速度掉下來,落在哪裡就黏在哪裡,永遠留著(存在這台電腦的瀏覽器裡,重新整理還在)。
   一坨 = 一筆 [x,y,z, 法線x,y,z, 半徑, 轉角, 拉長, 樣式, 黏在誰身上]。黏在車或人身上的,座標是相對那台車、那個人。
   畫面只畫鏡頭附近看得到的,用 InstancedMesh 一次畫完,累積幾千坨也不影響 FPS。 */
window.BirdPoo=function(E){'use strict';
 const {scene,S,town,people,fx,sound,save,note,ear}=E;
 const {sin,cos,hypot,abs,min,max,PI,atan2,floor,sqrt}=Math,clamp=(v,a=0,b=1)=>v<a?a:v>b?b:v,KEY='town-poo',MAX=20000,CELL=16,NEAR=420,RIDE=80,FALL=32,H=1/120;
 const list=[],cells=new Map,riders=[],drops=[],seen=new Set;let dirty=0,stale=true,at=[1e9,0,0],wait=0,mine=0,look=0;
 /* ---- 形狀:一灘白色,中間一點深色,旁邊幾滴 ---- */
 const white=[.95,.94,.89],rim=[.84,.83,.76],dark=[.27,.26,.17],mid=[.62,.6,.46];
 const splat=seed=>{let q=seed;const r=()=>(q=q*16807%2147483647)/2147483647,P=[],C=[],tri=(a,b,c,x,y,z)=>{P.push(...a,...b,...c);C.push(...x,...y,...z)},blot=(cx,cz,R,n,h,edge,core,hc)=>{const e=[];for(let i=0;i<n;i++){const a=i/n*PI*2,k=R*(.8+.32*r());e.push([cx+sin(a)*k,.0,cz+cos(a)*k])}const top=e.map(([x,,z])=>[cx+(x-cx)*.55,h,cz+(z-cz)*.55]);for(let i=0;i<n;i++){const j=(i+1)%n;tri(e[i],e[j],top[j],edge,edge,core);tri(e[i],top[j],top[i],edge,core,core);tri([cx,h*1.15,cz],top[i],top[j],hc,core,core)}};
  blot(0,0,.82,14,.09,rim,white,white);blot(.08*(r()-.5),.1*(r()-.5),.3,6,.17,mid,dark,dark);for(let i=0;i<4;i++){const a=r()*6.28,d=.86+r()*.5;blot(sin(a)*d,cos(a)*d,.07+r()*.11,5,.04,rim,white,white)}
  const g=new THREE.BufferGeometry;g.setAttribute('position',new THREE.Float32BufferAttribute(P,3));g.setAttribute('color',new THREE.Float32BufferAttribute(C,3));g.computeVertexNormals();return g};
 const lit=(window.TownLook?window.TownLook.lit:o=>new THREE.MeshLambertMaterial(o)),mat=lit({vertexColors:true,roughness:.34,polygonOffset:true,polygonOffsetFactor:-2,polygonOffsetUnits:-4}),make=(g,n,m=mat)=>{const o=new THREE.InstancedMesh(g,m,n);o.frustumCulled=false;o.castShadow=false;o.receiveShadow=true;o.instanceMatrix.setUsage(THREE.DynamicDrawUsage);o.count=0;o.visible=false;scene.add(o);return o};
 const shapes=[splat(11),splat(523),splat(9001)],still=shapes.map(g=>make(g,NEAR)),ride=make(shapes[0],RIDE);
 const blob=(()=>{const g=new THREE.SphereGeometry(1,7,5);g.scale(.62,.62,1.5);const p=g.attributes.position,c=new Float32Array(p.count*3);for(let i=0;i<p.count;i++)c.set(p.getZ(i)>.75?dark:white,i*3);g.setAttribute('color',new THREE.BufferAttribute(c,3));return g})(),fall=make(blob,FALL,lit({vertexColors:true,roughness:.3}));fall.castShadow=true;
 /* ---- 擺放 ---- */
 const m4=new THREE.Matrix4(),turn=new THREE.Matrix4(),tq=new THREE.Quaternion(),X=new THREE.Vector3,Y=new THREE.Vector3,Z=new THREE.Vector3;
 // 平面上的基準方向。牆面朝下,地面朝 +z
 const base=n=>{const d=abs(n[1])>.9?[0,0,1]:[0,-1,0],k=d[0]*n[0]+d[1]*n[1]+d[2]*n[2],v=d.map((q,i)=>q-n[i]*k),l=hypot(...v);return v.map(q=>q/l)};
 const pose=(p,n,rot,r,long,turn=0)=>{Y.set(...n);Z.set(...base(n));if(rot)Z.applyAxisAngle(Y,rot);X.crossVectors(Y,Z);const w=r/sqrt(long);m4.makeBasis(X.multiplyScalar(w),Y.multiplyScalar(r),Z.multiplyScalar(r*long));if(turn){const c=cos(turn),s=sin(turn),e=m4.elements;for(const i of[0,4,8]){const x=e[i],z=e[i+2];e[i]=c*x+s*z;e[i+2]=-s*x+c*z}}m4.setPosition(p[0],p[1],p[2]);return m4};
 const cellOf=(x,z)=>floor(x/CELL)+','+floor(z/CELL),host=h=>h>0?S.cars[h-1]:(people?people.folk:S.peds)[-h-1],name=v=>v.slice(0,3).map(q=>q.toFixed(2)).join()+v[10];
 // 自己拉的一定會留下;朋友重新連線時會把舊的再送一次,那種才跳過重複的
 function add(v,friend){const k=name(v);if(friend&&seen.has(k))return false;if(v[10]&&!host(v[10]))return false;seen.add(k);list.push(v);if(v[10])riders.push(v);else{const c=cellOf(v[0],v[2]);let L=cells.get(c);if(!L)cells.set(c,L=[]);L.push(v)}stale=true;look=0;return true}
 // 滿了(2 萬坨)才會從最舊的開始換掉
 function room(){if(list.length<MAX)return;const v=list.shift(),L=v[10]?riders:cells.get(cellOf(v[0],v[2])),i=L.indexOf(v);if(i>=0)L.splice(i,1);seen.delete(name(v));if(v.mine)mine--}
 /* ---- 存檔 ---- */
 const pack=v=>v.map((q,i)=>i<3?Math.round(q*200):i<6?Math.round(q*100):i<9?Math.round(q*1000):q),open=a=>a.map((q,i)=>i<3?q/200:i<6?q/100:i<9?q/1000:q);
 const good=v=>Array.isArray(v)&&v.length===11&&v.every(Number.isFinite)&&abs(v[0])<2e3&&abs(v[2])<2e3&&v[1]>-5&&v[1]<400&&abs(hypot(v[3],v[4],v[5])-1)<.1&&v[6]>.004&&v[6]<.4&&v[8]>=1&&v[8]<4&&[0,1,2].includes(v[9])&&Number.isInteger(v[10]);
 // 南邊以前是房子,現在是沙灘:那一帶懸空的就不留
 const held=v=>v[10]||v[2]<S.WATER.z0-3||(v[4]>.6?abs(town.floor(v[0],v[2],v[1]+.08).y-v[1])<.25:!!town.contact(v[0],v[1],v[2],.12,false));
 try{for(const a of JSON.parse(save(KEY)||'[]').slice(-MAX)){const v=open(a);if(good(v)&&held(v)&&add(v)){v.mine=true;mine++}}}catch{}
 function store(){if(!dirty)return;dirty=0;save(KEY,JSON.stringify(list.filter(v=>v.mine).map(pack)))}
 addEventListener('pagehide',store);document.addEventListener('visibilitychange',()=>document.hidden&&store());
 /* ---- 掉下來 ---- */
 function drop(p,v,r){if(drops.length>=FALL)drops.shift();const j=()=>(Math.random()-.5)*.24;drops.push({p:[...p],v:[v[0]+j(),v[1]+j(),v[2]+j()],r:r*(.85+Math.random()*.35),t:0,left:0});const e=ear();if(sound.ctx&&sound.on&&!sound.quiet){sound.puff(r>.08?300:900,.09,.16,1.2,.5);sound.tone(r>.08?150:420,.07,.07,'sine',.6)}}
 // 附近會動的東西:車(黏上去跟著走)、停著的車、樹幹、人
 function around(x,y,z){const T=Object.create(town),L=T.live=[],near=(o,R)=>abs(o.x-x)<R&&abs(o.z-z)<R;for(const c of S.cars)if(near(c,9)&&!c.down)for(const b of c.t==='scooter'&&people?town.boxes(c.t,1):town.boxes(c.t))L.push({b,o:c,y:0,car:c});for(const q of town.still)if(near(q.o,9))L.push(q);for(const t of town.trunks)if(near(t,4))L.push({o:t,r:t.r,y0:t.y0,y1:t.y1});return T}
 function land(d,q,T){
  const n=q.n,flat=abs(n[1])>.6,vh=hypot(d.v[0],d.v[2]),car=q.who?.car&&!q.who.car.cat?q.who.car:null;let[x,y,z]=q.p;
  if(!car&&!q.who&&flat){const f=T.floor(x,z,y+.06);if(f.water){fx.burst('water',[x,y,z],r0(d)>.08?9:4,r0(d)>.08?1.6:.8);plop(d,q.p,.5);return}y=town.skin(x,z,y)}
  const b=base(n),side=[n[1]*b[2]-n[2]*b[1],n[2]*b[0]-n[0]*b[2],n[0]*b[1]-n[1]*b[0]],along=k=>d.v[0]*k[0]+d.v[1]*k[1]+d.v[2]*k[2],spin=flat?(vh>1.5?atan2(along(side),along(b)):Math.random()*6.28):(Math.random()-.5)*.3,long=flat?1+clamp(vh/22,0,1.1):1.5+Math.random()*.9;
  // 窄牆頂、屋簷邊:往裡面挪,放不下就縮小,不要懸在半空中
  let R=d.r;if(!car&&flat)for(let i=0;i<5;i++){const off=(sx,sz)=>T.floor(x+sx*R*.85,z+sz*R*.85,y+.08).y<y-.05,a=off(1,0),b=off(-1,0),c=off(0,1),e=off(0,-1);if(!(a||b||c||e))break;if(a&&b||c&&e)R*=.72;else{x+=((b?1:0)-(a?1:0))*R*.35;z+=((e?1:0)-(c?1:0))*R*.35;y=town.skin(x,z,T.floor(x,z,y+.08).y)}}
  const up=.004+(car?0:under(x,y,z,R)*R*.035);let v=[x+n[0]*up,y+n[1]*up,z+n[2]*up,...n,max(R,.012),spin,R<d.r*.99?1:long,Math.random()*3|0,0];
  if(car){const c=cos(car.a),s=sin(car.a),dx=v[0]-car.x,dz=v[2]-car.z;v=[c*dx-s*dz,v[1],s*dx+c*dz,c*n[0]-s*n[2],n[1],s*n[0]+c*n[2],d.r,0,long,0,S.cars.indexOf(car)+1];note('黏在車上了')}
  plop(d,q.p);keep(v)}
 // 底下已經有幾坨:疊在上面,不會互相穿插閃爍
 const under=(x,y,z,r)=>{let n=0;for(let i=-1;i<2;i++)for(let j=-1;j<2;j++){if(i&&floor((x+i*.5)/CELL)===floor(x/CELL)||j&&floor((z+j*.5)/CELL)===floor(z/CELL))continue;for(const v of cells.get(cellOf(x+i*.5,z+j*.5))||[])if(hypot(v[0]-x,v[2]-z)<(v[6]+r)*.75&&abs(v[1]-y)<.3)n++}return min(n,60)};
 const r0=d=>d.r;
 function plop(d,p,k=1){const e=ear(),l=hypot(p[0]-e[0],p[1]-e[1],p[2]-e[2]);if(l<30&&sound.ctx&&sound.on&&!sound.quiet){const g=k*(1-l/30)**2;sound.puff(d.r>.08?420:1300,.08,.2*g+.0003,.9,.35)}}
 function keep(v){v=open(pack(v));room();if(!add(v))return;v.mine=true;mine++;dirty++;out.sent?.(v);if(dirty>=20)store()}
 function hit(d,o,q){ // 有沒有掉在路人身上。頭頂、臉、肩膀、背都算,那個人會有反應
  const h=people?.strike(o,d.p,q?hypot(q.p[0]-o[0],q.p[1]-o[1],q.p[2]-o[2]):9);if(!h)return false;
  note(h.head?'正中路人的頭':'砸到路人身上了');plop(d,h.w);fx.burst('dust',h.w,3,.3);keep([...h.v,...h.n,min(d.r,h.n[1]>.5?.1:.085),h.n[1]>.5?Math.random()*6.28:0,h.n[1]>.5?1:1.4,Math.random()*3|0,-1-people.folk.indexOf(h.p)]);people.hit(h.p,h.head,h.at);return true}
 function update(dt){
  for(let i=drops.length;i--;){const d=drops[i],vt=d.r>.08?24:15;d.t+=dt;d.left=min(d.left+dt,.1);const T=around(...d.p);let done=d.t>25;
   while(d.left>=H&&!done){d.left-=H;const V=hypot(...d.v),k=9.8/(vt*vt)*V;d.v[1]-=9.8*H;for(let j=0;j<3;j++)d.v[j]*=Math.exp(-k*H);const o=[...d.p],l=hypot(...d.v)*H||1e-6,q=T.ray(o,d.v.map(v=>v*H/l),l+.004,false);for(let j=0;j<3;j++)d.p[j]+=d.v[j]*H;if(hit(d,o,q))done=true;else if(q){land(d,q,T);done=true}}
   if(done)drops.splice(i,1)}
  if(dirty&&(wait-=dt)<0){wait=4;store()}}
 /* ---- 畫面 ---- */
 const show=(o,n)=>{o.count=n;o.visible=n>0;if(n)o.instanceMatrix.needsUpdate=true};
 function draw(cam,dt){
  const e=cam.matrixWorld.elements,x=e[12],y=e[13],z=e[14],far=v=>max(14,v[6]*950);
  if((look-=dt)<=0&&(stale||hypot(x-at[0],y-at[1],z-at[2])>3)){look=.15;stale=false;at=[x,y,z];const L=[],R=150,a=floor((x-R)/CELL),b=floor((x+R)/CELL),c=floor((z-R)/CELL),g=floor((z+R)/CELL);
   for(let i=a;i<=b;i++)for(let j=c;j<=g;j++){const C=cells.get(i+','+j);if(C)for(const v of C){const l=hypot(v[0]-x,v[1]-y,v[2]-z);if(l<far(v)+4)L.push([l/v[6],v])}}
   if(L.length>NEAR*2)L.sort((p,q)=>p[0]-q[0]);const n=[0,0,0];for(const[,v]of L){const k=v[9];if(n[k]>=NEAR)continue;still[k].setMatrixAt(n[k]++,pose(v,v.slice(3,6),v[7],v[6],v[8]))}still.forEach((o,i)=>show(o,n[i]))}
  let n=0;for(const v of riders){if(n>=RIDE)break;const o=host(v[10]);if(v[10]<0&&o.st==='in')continue;const dx=o.x-x,dz=o.z-z;if(dx*dx+dz*dz>(far(v)+6)**2)continue;if(v[10]<0){const h=people?.stick(o,v);if(!h)continue;pose([0,0,0],v.slice(3,6),v[7],v[6],v[8]).premultiply(turn.makeRotationFromQuaternion(tq.set(...h.q))).setPosition(...h.o);ride.setMatrixAt(n++,m4);continue}const c=cos(o.a),s=sin(o.a);ride.setMatrixAt(n++,pose([o.x+c*v[0]+s*v[2],v[1],o.z-s*v[0]+c*v[2]],v.slice(3,6),v[7],v[6],v[8],o.a))}if(n||ride.count)show(ride,n);
  n=0;for(const d of drops){const l=hypot(...d.v)||1;Z.set(...d.v).multiplyScalar(1/l);X.set(0,1,0).cross(Z);if(X.lengthSq()<1e-4)X.set(1,0,0);X.normalize();Y.crossVectors(Z,X);const r=d.r*.34,k=1+min(1.4,l*.06);m4.makeBasis(X.clone().multiplyScalar(r),Y.clone().multiplyScalar(r),Z.clone().multiplyScalar(r*k));m4.setPosition(...d.p);fall.setMatrixAt(n++,m4)}if(n||fall.count)show(fall,n)}
 /* ---- 連線:黏在車上、人身上的也送,因為大家的車和人是同步的 ---- */
 const own=()=>list.filter(v=>v.mine).slice(-4000);
 function flat(L){const f=new Float32Array(L.length*11);L.forEach((v,i)=>f.set(v,i*11));return f}
 function receive(f,limit=6000){let n=0;for(let i=0;i+11<=f.length&&n<limit;i+=11){const v=open(pack([...f.subarray(i,i+11)]));if(good(v)&&(!v[10]||(v[10]>0?S.cars[v[10]-1]:people?.folk[-v[10]-1]))){room();if(add(v,true))n++}}return n}
 function clear(){list.length=riders.length=drops.length=0;cells.clear();seen.clear();mine=0;stale=true;look=0;dirty=0;save(KEY,'[]')}
 const out={drop,update,draw,store,clear,own,flat,receive,list,drops,riders,sent:null,get count(){return mine},MAX};return out
};
