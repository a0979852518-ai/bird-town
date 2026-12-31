// 和朋友一起飛:瀏覽器之間直接連線(WebRTC,用 Trystero 配對)。每個人算自己的鳥,把姿勢和說話聲送給大家;沒開房間時這個檔案不做任何事。
window.BirdNet=function(X){'use strict';
 const {D,S,bird,town,fx,sound,cam,group,figure,place,HP,Bird,Rig,RAG,Q,V,fromBase64,clamp,mix,wrap,$,save,put,state,mouth,mic,damp,envelope,player,role,kit,eagle,harm,poo,prints,jaws,eaten,sync,people,flock,cats,warn,easy:onGround,crash,ursa,bears,hitMe}=X,voice=window.BirdVoice?window.BirdVoice({sound,cam,bird,town,clamp,damp,envelope,state}):null,bed={cat:town.wade({draft:.185}),eagle:town.wade({draft:.4}),bear:town.wade({draft:.8})};
 const APP='bird-town.a0979852518-ai.github.io',SITE='https://a0979852518-ai.github.io/bird-town/',MAX=4,DELAY=.11,HEAD=38,
  STATES=['Idle','Hop','Peck','LaunchReady','Liftoff','Glide','Fly','Dive','Air_Brake','Landing','Tumble','GetUp'],JOINTS=Object.keys(RAG),ABC='ABCDEFGHJKMNPQRSTUVWXYZ23456789',
  able=/(^|\.)github\.io$|^localhost$|^127\./.test(location.hostname),mates=new Map,v3=new THREE.Vector3,now=()=>performance.now()/1000;
 let room=null,code='',born=0,send=0,sState,sHi,sHit,sPoo,sMark,sTown,sAct,frame=0,status='',tick=0,name=(save('sparrow-name')||'').slice(0,10);

 /* ---- 送出自己的姿勢 ---- */
 function pack(){
  if(role()==='cat')return new Float32Array(player.pack(now()-born,!state().running));if(role()==='eagle')return new Float32Array(eagle.pack(now()-born,!state().running));if(role()==='bear')return new Float32Array(ursa().pack(now()-born,!state().running));
  const b=bird,h=b.launch,s=state(),f=[now()-born,STATES.indexOf(b.state),b.time,b.x,b.y,b.z,...b.v,b.yaw,b.pitch,b.bank,b.roll,b.phase[0],b.tuck[0],b.brake,b.gear,b.load,b.hp,b.index,(b.dead?1:0)|(s.running?0:2),h.ready,h.beat,h.stride,h.speed,b.squat,b.flinch[0],b.flinch[1],b.rag?b.rag.id:0,b.heave,...b.q,...(window.PET?.anchor(b.ground||b.state==='LaunchReady'?b.ride?.car:null)||[0,0,0,0])];
  if(b.state==='Tumble'&&b.rag)for(const n of JOINTS)f.push(...b.rag.local[n]);return new Float32Array(f)}
 const beam=()=>{if(room&&mates.size)sState.send(pack()).catch(()=>{})},hello=target=>sHi.send({n:name||'麻雀',h:S.T.hour,a:now()-born,m:mouth.stream?1:0,...sync?.hello},target?{target}:undefined).catch(()=>{});

 /* ---- 收到朋友的姿勢 ---- */
 function read(d){ // 別人送來的資料要先檢查,格式不對就丟掉
  const u=d instanceof ArrayBuffer?new Uint8Array(d):ArrayBuffer.isView(d)?new Uint8Array(d.buffer,d.byteOffset,d.byteLength):null;if(!u||u.length%4)return null;
  const f=new Float32Array(u.slice().buffer);if(window.PET?.isCat?.(f)||window.RAPTOR?.isEagle?.(f)||window.BEAR?.isBear?.(f))return f.every(v=>Number.isFinite(v)&&Math.abs(v)<1e6)&&Math.abs(f[3])<2e3&&Math.abs(f[5])<2e3&&Math.abs(f[4])<500?f[1]>=200&&f[1]<300&&window.RAPTOR.split?window.RAPTOR.split(f):f:null;if(f.length!==HEAD&&f.length!==HEAD+JOINTS.length*3||!f.every(v=>Number.isFinite(v)&&Math.abs(v)<1e6)||!STATES[f[1]]||!D.profiles[f[19]]||Math.abs(f[3])>2e3||Math.abs(f[5])>2e3||Math.abs(f[4])>500)return null;return f}
 function join(id){
  if(mates.has(id)||mates.size>=MAX-1)return;
  const rig=new Rig(fromBase64(D.glb),D.skeleton),p=Object.create(Bird.prototype),fig=figure(rig),tag=document.createElement('div'),row=document.createElement('p');
  Object.assign(p,{profiles:D.profiles,index:0,events:[],state:'Idle',time:0,x:0,y:-50,z:0,yaw:0,pitch:0,bank:0,roll:0,v:[0,0,0],phase:[-1,-1],tuck:[0,0],brake:0,gear:0,load:1,speed:0,squat:0,shake:0,squash:0,squashN:[0,1,0],flinch:[0,0],floorY:0,floorN:[0,1,0],held:null,rag:null,dead:false,q:[0,0,0,1],launch:{ready:0,beat:-1,stride:0,speed:0,mask:3},spin:[0,0,0],life:1,heave:0});p.tune();
  tag.className='tag';tag.innerHTML='<b></b><span></span>';$('tags').append(tag);row.innerHTML='<b></b><i><u></u></i><span></span>';$('mates').insertBefore(row,$('mine'));fig.body.visible=fig.blob.visible=false;group.add(fig.body,fig.blob);
  mates.set(id,{id,name:'朋友',p,rig,fig,tag,row,snaps:[],off:null,met:-9,prev:null,seen:false,last:0,mic:false});hello(id);past(id);if(mouth.stream)share(mouth.stream,id);beam();say();sound.event('leap',1,0,bird)}
 function leave(id){const m=mates.get(id);if(!m)return;mates.delete(id);sync?.left(id);voice?.detach(id);m.tag.remove();m.row.remove();group.remove(m.fig.body,m.fig.blob);if(m.cat){group.remove(m.cat.group);town.guests?.delete(m.cat.body)}if(m.eagle)group.remove(m.eagle.group);if(m.bear)group.remove(m.bear.group);m.fig.body.material.dispose();m.fig.body.customDepthMaterial.dispose();m.fig.blob.material.dispose();bird.say(m.name+'離開了',1.6);say()}
 function onState(d,id){const m=mates.get(id),f=m&&read(d);if(!f)return;const t=now();m.last=t;const o=t-f[0];m.off=m.off===null||Math.abs(o-m.off)>3?o:o<m.off?o:m.off+(o-m.off)*.01; // 取最快到的那幾包當時間基準
  const L=m.snaps;if(L.length&&f[0]<=L[L.length-1][0])return;L.push(f);while(L.length>40)L.shift()}

 /* ---- 把朋友的鳥擺到稍早一點的位置,兩包之間補平順 ---- */
 function follow(m,dt){
  const L=m.snaps,p=m.p;if(!L.length)return;const t=(frame||now())-m.off-DELAY;while(L.length>2&&L[1][0]<=t)L.shift();if(L[0][1]>=100||L[1]?.[1]>=100&&L[1][0]<=t)return followBeast(m,t,dt);stow(m,'')
  const a=L[0],b=L[1]||a,far=Math.hypot(a[3]-b[3],a[4]-b[4],a[5]-b[5])>18,u=b===a||far?0:clamp((t-a[0])/(b[0]-a[0]||1)),late=clamp(t-Math.max(a[0],b===a?a[0]:b[0]),0,.25),n=i=>mix(a[i],b[i],u),c=u>=1?b:a,was=p.state;
  p.index=c[19];p.a.scale!==D.profiles[p.index].model.scale&&p.tune();p.state=STATES[c[1]];p.time=a[1]===b[1]&&b[2]>=a[2]?n(2):c[2]+Math.max(0,t-c[0]);
  const go=c[20]&2?0:late;p.x=n(3)+n(6)*go;p.y=n(4)+n(7)*go;p.z=n(5)+n(8)*go;p.v=[n(6),n(7),n(8)];p.speed=Math.hypot(...p.v);
  p.yaw=a[9]+wrap(b[9]-a[9])*u;{const on=window.PET?.onto(a,b,u,34,S.cars);if(on){[p.x,p.z]=on.p(p.x,p.z);p.yaw-=on.d}}p.pitch=n(10);p.bank=n(11);p.roll=n(12);const q=a[13],w=b[13],f=q<0||w<0?c[13]:(q+((w<q?w+1:w)-q)*u+go*5)%1;p.phase=[f,f];p.tuck=[n(14),n(14)];p.brake=n(15);p.gear=n(16);p.load=n(17);p.life=clamp(c[18]/HP);p.dead=!!(c[20]&1);p.idle=!!(c[20]&2);
  p.launch={ready:n(21),beat:c[22],stride:c[23],speed:n(24),mask:3};p.squat=n(25);p.flinch=[n(26),n(27)];p.heave=n(29);
  {const s=a[30]*b[30]+a[31]*b[31]+a[32]*b[32]+a[33]*b[33]<0?-1:1;p.q=Q.norm([30,31,32,33].map(i=>mix(a[i],b[i]*s,u)))}
  if(c.length>HEAD){const e=a.length===b.length?b:c,l={};JOINTS.forEach((k,i)=>{const j=HEAD+i*3;l[k]=[0,1,2].map(h=>mix(c===b?b[j+h]:a.length>HEAD?a[j+h]:c[j+h],e[j+h],u))});p.rag={id:c[28],local:l}}else if(p.state!=='GetUp')p.rag=null;
  const g=town.floor(p.x,p.z,p.y+.06);p.floorY=g.y;p.floorN=p.ground?g.n:[0,1,0];
  if(p.state==='Tumble'&&was!=='Tumble'&&m.seen){const d=Math.hypot(p.x-bird.x,p.y-bird.y,p.z-bird.z);if(d<60)fx.burst('feather',p.middle,p.dead?20:9,1.8,p.v,.1);if(d<25)sound.event('crash',.7*(1-d/25),0,bird)}
  m.seen=true;m.fig.body.visible=true;m.rig.update(p,dt,p.dead?0:voice?.lines.get(m.id)?.mouth||0);place(p,m.fig,false);const D2=(p.x-cam.position.x)**2+(p.z-cam.position.z)**2;m.fig.body.castShadow=D2<1600;m.fig.body.visible=D2<160000&&!(p.dead&&eaten(p));if(D2>2500)m.fig.blob.visible=false
 }
 // 收起不是現在這個角色的模型
 function stow(m,keep){if(m.isCat&&keep!=='cat'){m.isCat=false;m.cat.group.visible=false;m.cat.body.up=false}if(m.isEagle&&keep!=='eagle'){m.isEagle=false;m.prey=null;m.eagle.group.visible=false}if(m.isBear&&keep!=='bear'){m.isBear=false;m.bear.group.visible=false}}
 // 朋友現在是貓或老鷹:姿勢由同一套動作系統重播,這裡只補平順
 function followBeast(m,t,dt){
  const L=m.snaps,kind=Math.floor((L[0][1]>=100?L[0][1]:L[1][1])/100),same=f=>f&&Math.floor(f[1]/100)===kind;if(kind===2)return followEagle(m,t,dt,L,same);if(kind===3)return followBear(m,t,dt,L,same);
  const k=kit?.();if(!k){m.seen=false;return}stow(m,'cat');if(!m.cat){m.cat=new window.PET.Puppet(k);group.add(m.cat.group);(town.guests||(town.guests=new Set)).add(m.cat.body)}
  let a=same(L[0])?L[0]:L[1],b=same(L[1])?L[1]:a;const far=Math.hypot(a[3]-b[3],a[4]-b[4],a[5]-b[5])>6;if(far)a=b;const u=a===b?0:clamp((t-a[0])/(b[0]-a[0]||1)),late=clamp(t-(a===b?a[0]:Math.max(a[0],b[0])),0,.2),q=m.cat.show(a,b,u,late,dt,(x,z,l)=>bed.cat.floor(x,z,l),S.cars),c=u>=1?b:a,p=m.p;
  m.isCat=true;m.catId=(c[20]>>3&7)-1;m.air=!!(c[13]&2);m.held=c.length===57;m.seen=true;m.fig.body.visible=m.fig.blob.visible=false;p.state='Idle';p.rag=null;p.x=q[0];p.y=q[1]+.12;p.z=q[2];p.v=[mixv(a,b,6,u),mixv(a,b,7,u),mixv(a,b,8,u)];p.speed=Math.hypot(...p.v);p.life=clamp(c[26]);p.dead=!!(c[20]&1);p.idle=!!(c[20]&2);const D2=(q[0]-cam.position.x)**2+(q[2]-cam.position.z)**2;m.cat.group.visible=D2<22500;for(const o of m.cat.motion.body.meshes)o.castShadow=D2<900
 }
 function followEagle(m,t,dt,L,same){
  const k=eagle?.kit();if(!k){eagle?.load().catch(()=>{});m.seen=false;return}stow(m,'eagle');if(!m.eagle){m.eagle=new window.RAPTOR.Puppet(k);group.add(m.eagle.group)}
  let a=same(L[0])?L[0]:L[1],b=same(L[1])?L[1]:a;if(Math.hypot(a[3]-b[3],a[4]-b[4],a[5]-b[5])>18)a=b;const u=a===b?0:clamp((t-a[0])/(b[0]-a[0]||1)),late=clamp(t-(a===b?a[0]:Math.max(a[0],b[0])),0,.25),q=m.eagle.show(a,b,u,late,dt,(x,z,l)=>bed.eagle.floor(x,z,l)),c=u>=1?b:a,p=m.p;
  m.isEagle=true;m.seen=true;m.prey=window.RAPTOR.cargo?window.RAPTOR.cargo(a,b,u,q,harm,flock,m.id):null;m.fig.body.visible=m.fig.blob.visible=false;p.state='Idle';p.rag=null;p.x=q[0];p.y=q[1]+.4;p.z=q[2];p.v=[mixv(a,b,6,u),mixv(a,b,7,u),mixv(a,b,8,u)];p.speed=Math.hypot(...p.v);p.life=clamp(c[26]);p.dead=!!(c[20]&1);p.idle=!!(c[20]&2);const D2=(q[0]-cam.position.x)**2+(q[2]-cam.position.z)**2;m.eagle.group.visible=D2<360000;for(const o of m.eagle.motion.body.meshes)o.castShadow=D2<6400
 }
 // 朋友的棕熊
 function followBear(m,t,dt,L,same){
  const k=ursa()?.kit();if(!k){window.BEAR?.load().catch(()=>{});m.seen=false;return}stow(m,'bear');if(!m.bear){m.bear=new window.BEAR.Puppet(k,'p'+m.key);m.bear.mate=m.id;group.add(m.bear.group)}m.bear.ref='p'+m.key;
  let a=same(L[0])?L[0]:L[1],b=same(L[1])?L[1]:a;if(Math.hypot(a[3]-b[3],a[4]-b[4],a[5]-b[5])>12)a=b;const u=a===b?0:clamp((t-a[0])/(b[0]-a[0]||1)),late=clamp(t-(a===b?a[0]:Math.max(a[0],b[0])),0,.25),g=m.bear;g.voice=voice?.lines.get(m.id)?.mouth||0;const q=g.display(a,b,u,late,dt,(x,z,l)=>bed.bear.floor(x,z,l)),c=u>=1?b:a,p=m.p;
  m.isBear=true;m.seen=true;m.fig.body.visible=m.fig.blob.visible=false;p.state='Idle';p.rag=null;p.x=q[0];p.y=q[1]+.8;p.z=q[2];p.v=[mixv(a,b,6,u),mixv(a,b,7,u),mixv(a,b,8,u)];p.speed=Math.hypot(...p.v);p.life=clamp(c[26]);p.dead=!!(c[20]&1);p.idle=!!(c[20]&2);const D2=(q[0]-cam.position.x)**2+(q[2]-cam.position.z)**2;g.group.visible=D2<40000;for(const o of g.motion.body.meshes)o.castShadow=D2<3600;
  while(g.motion.steps.length){const s=g.motion.steps.shift();window.BEAR.sound({sound,ear:()=>[bird.x,bird.y,bird.z]},'step',Math.min(.6,.1+g.v*.075),g.motion.legs[s.leg].W)}const A=g.act;if(A&&(g.sid!==A.id||A.t<g.st)){g.sid=A.id;g.cries=(window.BEAR.cries[A.clip]||[]).filter(q=>q[0]>=A.t-.1)}g.st=A?.t||0;while(A&&g.cries?.length&&g.cries[0][0]<=A.t){const c=g.cries.shift();window.BEAR.sound({sound,ear:()=>[bird.x,bird.y,bird.z]},c[1],c[2],q)}
 }
 /* 每一格最先做:朋友的貓抓著誰,先把那個人擺成一樣的姿勢,人和貓才會對得起來 */
 function before(){if(!room||!people)return;frame=now();for(const m of mates.values()){const L=m.snaps;if(!m.isCat&&!m.isEagle||L.length<1)continue;const t=frame-m.off-DELAY;let i=0;while(i<L.length-1&&L[i+1][0]<=t)i++;const a=L[i],b=L[i+1]||a;if(m.isEagle){const z=t>=(b[0]+a[0])/2?b.cargo:a.cargo;if(z?.[0]===3){const w=[...z.slice(1)];if(people.folk[w[0]])people.wear(w)}continue}if(a[1]<100||a[1]>=200||b[1]<100||b[1]>=200)continue;const q=window.PET.holding(a,b,a===b?1:clamp((t-a[0])/(b[0]-a[0]||1)));if(q)people.wear(q)}}
 const mixv=(a,b,i,u)=>a[i]+(b[i]-a[i])*u;
 // 互撞:先發現的人算一次,同時通知對方
 function collide(){
  if(!room||bird.dead||role()!=='bird')return;const c=bird.middle,t=now();
  for(const m of mates.values()){const p=m.p,e=p.middle,o=m.prev;m.prev=[c,e];if(!o||!m.seen||m.isCat||m.isEagle||m.isBear||p.dead||p.idle||t-m.last>1||t-m.met<.9||bird.state==='Tumble')continue;
   const r0=V.sub(o[0],o[1]),r1=V.sub(c,e),d=V.sub(r1,r0),k=V.dot(d,d);if(k>100)continue;const u=k>1e-9?clamp(-V.dot(r0,d)/k):1,r=V.add(r0,V.scale(d,u)),l=Math.hypot(...r);if(l>.15*(bird.a.scale+p.a.scale)/2+.02)continue;
   const rv=V.sub(bird.v,p.v),s=Math.hypot(...rv);if(s<.8)continue;let n=l>.02?V.scale(r,1/l):V.scale(rv,-1/s);if(V.dot(rv,n)>-s*.35)n=V.norm(V.add(n,V.scale(rv,-1/s)));const vn=-V.dot(rv,n);if(vn<=.6)continue;
   m.met=t;sHit.send({n:n.map(v=>+(-v).toFixed(3)),v:+vn.toFixed(2)},{target:m.id}).catch(()=>{});bird.meet(n,vn,m.name)}
 }
 // 我的貓撲到朋友的麻雀
 function prey(p,r){for(const m of mates.values()){const q=m.p;if(!m.seen||m.isCat||m.isEagle||m.isBear||q.dead||q.idle||Math.hypot(q.x-p[0],q.y+.05-p[1],q.z-p[2])>r+.06)continue;sHit.send({cat:1},{target:m.id}).catch(()=>{});return m.name}return null}
 // 我的老鷹抓到朋友的麻雀
 const birds=()=>[...mates.values()].filter(m=>m.seen&&!m.isCat&&!m.isEagle&&!m.isBear&&!m.p.dead&&!m.p.idle),seize=id=>sHit.send({eagle:1},{target:id}).catch(()=>{});
 // 小鎮的貓在盯哪個朋友的麻雀(只有運轉小鎮的那台電腦會問)
 const down=id=>[...mates.values()].filter(m=>(!id||m.id===id)&&m.seen&&!m.isCat&&!m.isEagle&&!m.isBear&&!m.p.dead&&!m.p.idle&&['Idle','Hop','Peck'].includes(m.p.state)&&!m.snaps[0]?.[34]&&m.p.y-m.p.floorY<.05),tell=(d,target)=>{if(room&&mates.size)sAct.send(d,target?{target}:undefined).catch(()=>{})},hint=(id,c,n)=>tell({e:'warn',c:c.id,n},id);
 function nab(id,c,p,r){const m=down(id)[0];if(!m||Math.hypot(m.p.x-p[0],m.p.y+.05-p[1],m.p.z-p[2])>r+.08)return null;tell({e:'nab',c:c.id},id);return{...flock.ghost(),friend:m.name,mate:id}}
 // 小鎮裡發生的事:路人反應、抓到小鳥、改時間……
 function onAct(d,id){const m=mates.get(id);if(!m||!d||typeof d!=='object')return;if(d.e==='marks'){if(prints&&sync?.boss&&now()-(m.sheetAt||-9)>3){m.sheetAt=now();sheet(id,[...prints.folk],2,1)}return}try{const c=cats()[d.c],b=flock?.list[d.b];
   if(harm?.remote(d,id));else if(d.e==='claw'){if(Array.isArray(d.v)&&d.v.length===3&&d.v.every(q=>Number.isFinite(q)&&Math.abs(q)<20)&&d.n>0&&d.n<=160&&typeof d.why==='string'){const w=m.isBear&&Math.hypot(m.p.x-bird.x,m.p.z-bird.z)<7||(bears()?.wild||[]).some(q=>q.now&&Math.hypot(q.now.x-bird.x,q.now.z-bird.z)<7);if(w)hitMe({v:d.v,n:d.n,why:d.why.slice(0,16)})}}
   else if(d.e==='clawb'){if(sync.boss)bears()?.remote({...d,by:'p'+m.key})}else if(d.e==='go'||d.e==='look'||d.e==='hold')people?.remote(d);else if(d.e==='full')sync.full(id);
   else if(d.e==='warn'){if(c&&onGround())warn(c,d.n>1?2:1)}
   else if(d.e==='nab'){if(c&&onGround()&&Math.hypot(c.x-bird.x,c.z-bird.z)<2)jaws(c,c.name||'貓');else tell({e:'miss',c:d.c},id)}
   else if(d.e==='miss'){if(c?.prey?.mate===id)c.prey=null}
   else if(d.e==='lost'){const k=player?.cat;if(b&&k?.prey===b){k.prey=null;bird.say('被別的貓搶走了',1.6)}}
   else if(sync.boss){if(d.e==='snatch'&&b){if(b.st==='ground'||b.st==='fly'||b.st==='perch')flock.catch_(b,[b.x,b.y,b.z],id);else tell({e:'lost',b:d.b},id)}else if(d.e==='eaten'&&b&&b.by===id)flock.finish(b);else if(d.e==='crash')crash?.stop(S.cars[d.i],d.h);else if(d.e==='wx'&&Number.isInteger(d.k)&&d.k>=0&&d.k<7)S.T.wx=d.k;else if(d.e==='hour'&&Number.isFinite(d.h))S.T.hour=((d.h%24)+24)%24}}catch(e){console.info('連線資料',e.message)}}
 function onTown(d,id){const u=d instanceof ArrayBuffer?new Uint8Array(d):ArrayBuffer.isView(d)?new Uint8Array(d.buffer,d.byteOffset,d.byteLength):null;if(!u||!mates.has(id)||u.length>60000)return;try{sync.take(u.slice(),id)}catch(e){console.info('小鎮資料',e.message)}}
 function onHit(d,id){const m=mates.get(id),t=now();if(m&&d&&d.eagle===1){if(m.isEagle&&role()==='bird'&&state().running&&!bird.dead&&Math.hypot(m.p.x-bird.x,m.p.y-bird.y,m.p.z-bird.z)<14)jaws({at:()=>m.prey||{p:[m.p.x,m.p.y-.35,m.p.z]}},m.name);return}if(m&&d&&d.cat===1){if(m.isCat&&role()==='bird'&&state().running&&!bird.dead&&Math.hypot(m.p.x-bird.x,m.p.y-bird.y,m.p.z-bird.z)<2.5)jaws({motion:m.cat.motion,group:m.cat.group,get prey(){return m.cat.prey}},m.name);return}if(!m||role()!=='bird'||!state().running||t-m.met<.9||!d||!Array.isArray(d.n)||d.n.length!==3||!d.n.every(Number.isFinite)||!Number.isFinite(d.v))return;const l=Math.hypot(...d.n);if(l<.5||l>1.5||d.v<0)return;m.met=t;bird.meet(d.n.map(v=>v/l),Math.min(d.v,90),m.name)}
 function onHi(d,id){const m=mates.get(id);if(!m||!d)return;const first=m.name==='朋友';m.name=String(d.n||'麻雀').replace(/\s+/g,' ').trim().slice(0,10)||'麻雀';m.mic=!!d.m;if(!m.mic)voice?.detach(id);if(first&&!m.told){m.told=1;bird.say(m.name+'加入了',2)}
  const met=m.key;m.ver=d.v;m.key=typeof d.k==='string'?d.k.slice(0,12):'';m.term=Number.isFinite(d.t)?d.t:0;m.wake=d.w!==0;m.mute=false;if(sync){sync.decide();if(!met&&m.key&&sync.boss)sync.full(id)}say()}

 /* ---- 說話:開麥後把聲音直接送給每個朋友 ---- */
 const share=(s,target)=>room?.addStream(s,target?{target}:undefined)?.catch?.(e=>console.info('語音',e.message));
 mouth.changed=(s,old)=>{if(room){if(s)share(s);else try{room.removeStream(old)}catch{}hello()}mine()};
 function mine(){const on=mouth.state==='on';$('nMic').textContent=on?'關麥（R）':'開麥（R）';$('nMic').classList.toggle('on',on);put('mine',on?mouth.level>.12?'說話中…':'麥克風開著（R 關閉）':'按 R 開麥');$('mine').classList.toggle('on',on)}
 function heard(t){const e=$('vMsg');e.textContent=t||'';e.hidden=!t;clearTimeout(heard.t);if(t)heard.t=setTimeout(()=>heard(''),6000);mine()}

 /* ---- 大便:朋友的也看得到。剛連上時互相把以前的補給對方 ---- */
 function onPoo(d,id){const m=mates.get(id),u=d instanceof ArrayBuffer?new Uint8Array(d):ArrayBuffer.isView(d)?new Uint8Array(d.buffer,d.byteOffset,d.byteLength):null;if(!m||!poo||!u||!u.length||u.length%44||u.length>44*600||(m.poo||0)>6000)return;m.poo=(m.poo||0)+poo.receive(new Float32Array(u.slice().buffer),600)}
 /* ---- 沙灘上的腳印 ---- 第一個位元組:0 自己的、1 路人的、2 路人的(先清掉原本的),加 4 是補送以前的 */
 const mark=(t,u)=>{const b=new Uint8Array(u.length+1);b[0]=t;b.set(u,1);return b},sheet=async(id,L,t0,t)=>{for(let i=0;(i<L.length||i===0&&t0!==t)&&mates.has(id);i+=1500){await sMark.send(mark((i?t:t0)|4,prints.bytes(L.slice(i,i+1500))),{target:id}).catch(()=>{});await new Promise(r=>setTimeout(r,50))}};
 function onMark(d,id){const m=mates.get(id),u=d instanceof ArrayBuffer?new Uint8Array(d):ArrayBuffer.isView(d)?new Uint8Array(d.buffer,d.byteOffset,d.byteLength):null;if(!m||!prints||!u||!u.length||(u.length-1)%8||u.length>8*2000)return;const t=u[0]&3;if(t===3||t&&!(sync?.follow&&sync.lead===id))return;if(t===2)got=id;if(!t&&(m.marks=(m.marks||0)+(u.length-1)/8)>90000)return;prints.receive(u.subarray(1),t,!!(u[0]&4))}
 // 加入以後,跟運轉小鎮的人要路人的腳印
 let got=null,askT=0;function askMarks(dt){if(!prints||!sync?.follow||!sync.lead||!mates.has(sync.lead)){got=null;askT=0;return}if(got===sync.lead||(askT-=dt)>0)return;askT=5;tell({e:'marks'},sync.lead)}
 async function past(id){if(prints&&sMark)sheet(id,[...prints.own],0,0);if(!poo)return;const L=poo.own();for(let i=0;i<L.length&&mates.has(id);i+=400){await sPoo.send(poo.flat(L.slice(i,i+400)),{target:id}).catch(()=>{});await new Promise(r=>setTimeout(r,60))}}

 /* ---- 房間 ---- */
 const lib=()=>window.TRYSTERO?Promise.resolve():new Promise((ok,no)=>{const s=document.createElement('script');s.src='bird/trystero.min.js';s.onload=ok;s.onerror=()=>no(Error('連線程式沒有載入'));document.head.append(s)});
 async function open(c,mine0){
  if(room||code)return;if(!able){say('這個頁面不能連線，請用網站開房間');return}
  code=c;born=now();sync?.open(!!mine0);$('nRoom').hidden=false;$('nOpen').hidden=true;$('nLink').value=link();say('連線中…');
  try{
   await lib();const mine=code;if(mine!==c)return;const T=window.BIRD_NET_TEST||{};
   room=TRYSTERO.joinRoom({appId:APP,maxUsers:MAX,identity:'none',relayConfig:T.urls?{urls:T.urls}:{redundancy:7},...(T.rtc?{rtcConfig:T.rtc}:{})},'room-'+code);
   sState=room.makeAction('pose');sHi=room.makeAction('hi');sHit=room.makeAction('hit');sPoo=room.makeAction('poo');sMark=room.makeAction('mark');if(prints){prints.sent=(u,t)=>{if(mates.size&&u.length)sMark.send(mark(t,u)).catch(()=>{})};sMark.onMessage((d,{peerId})=>onMark(d,peerId))}sTown=room.makeAction('town');sAct=room.makeAction('act');sTown.onMessage((d,{peerId})=>onTown(d,peerId));sAct.onMessage((d,{peerId})=>onAct(d,peerId));if(poo){poo.sent=v=>{if(mates.size)sPoo.send(poo.flat([v])).catch(()=>{})};sPoo.onMessage((d,{peerId})=>onPoo(d,peerId))}
   sState.onMessage((d,{peerId})=>onState(d,peerId));sHi.onMessage((d,{peerId})=>onHi(d,peerId));sHit.onMessage((d,{peerId})=>onHit(d,peerId));room.onPeerStream((s,{peerId})=>{if(mates.has(peerId)&&s.getAudioTracks().length)voice?.attach(peerId,s)});
   room.onPeerJoin(({peerId})=>join(peerId));room.onPeerLeave(({peerId})=>leave(peerId));
   room.onError(e=>{console.info('連線',e.code,e.message);if(e.code==='room-full')say('房間滿了，最多 '+MAX+' 個人');else if(e.code==='relay-failed')say('連不到配對伺服器，換個網路再試');else if(e.code==='peer-connect-failed')say('有朋友連不上：其中一邊的網路擋住了直接連線，換成手機熱點再試')});
   const r=room;let ok=false;r.ready.then(()=>{ok=true;if(room===r&&!mates.size)say('等朋友打開連結…')}).catch(()=>{});setTimeout(()=>{if(room===r&&!ok&&!mates.size)say('連不到配對伺服器，換個網路再試')},20000)
  }catch(e){console.error(e);code='';room=null;$('nRoom').hidden=true;$('nOpen').hidden=false;say(e.message)}
 }
 function close(){const r=room;room=null;code='';for(const id of[...mates.keys()])leave(id);r?.leave().catch(()=>{});history.replaceState(null,'',location.pathname+location.search);$('nRoom').hidden=true;$('nOpen').hidden=false;$('mates').hidden=true;say('')}
 const link=()=>(able?location.origin+location.pathname:SITE)+'#room='+code;
 function say(t){if(t!==undefined)status=t;else if(room)status=!mates.size?'等朋友打開連結…':[...mates.values()].some(m=>m.name!=='朋友'&&m.ver!==sync?.ver)?'有人的網頁是舊版，請大家重新整理':`已連上 ${mates.size} 位朋友`;$('nMsg').textContent=status;$('nMsg').hidden=!status;$('mates').hidden=!room;put('mateT',room?mates.size?'一起玩':status:'')}

 /* ---- 每一格 ---- */
 function update(dt){askMarks(dt);
  if(!room){frame=0;return}for(const m of mates.values())follow(m,dt);frame=0;voice?.update(dt,mates);mine();
  const calm=role()==='bird'&&bird.state==='Idle'&&bird.hp>=HP;if((send-=dt)<=0){send=calm?.25:Math.max(0,send+.05);beam()}
 }
 setInterval(()=>{if(room&&(!state().running||document.hidden))beam()},500); // 暫停或切走時也讓朋友知道你還在
 // 名字和距離:在畫面外就貼在邊緣,讓你知道往哪裡找
 function tags(){
  if(!room)return;const W=innerWidth,H=innerHeight;
  for(const m of mates.values()){const p=m.p,d=Math.hypot(p.x-bird.x,p.y-bird.y,p.z-bird.z),e=m.tag;if(!m.seen){e.hidden=true;continue}e.hidden=false;
   v3.set(p.x,p.y+(m.isCat?.42:m.isEagle?1.05:m.isBear?1.1:.26),p.z).applyMatrix4(cam.matrixWorldInverse);const back=v3.z>-.05;if(back)v3.z=-Math.max(.05,Math.abs(v3.z));v3.applyMatrix4(cam.projectionMatrix);let x=v3.x,y=v3.y;if(back){const l=Math.max(Math.abs(x),Math.abs(y),1e-3);x*=1.5/l;y=-Math.abs(y)*1.5/l}
   const out=Math.abs(x)>.93||Math.abs(y)>.88;x=clamp(x,-.93,.93);y=clamp(y,-.88,.88);e.style.transform=`translate(${((x+1)/2*W).toFixed(1)}px,${((1-y)/2*H).toFixed(1)}px) translate(-50%,-100%)`;e.classList.toggle('out',out);
   const T=e.children,L=voice?.lines.get(m.id),talk=!!L&&L.talk>0,txt=p.dead?'死亡':p.idle?'暫停中':d<6&&!out?'':Math.round(d)+' 公尺';if(T[0].textContent!==m.name)T[0].textContent=m.name;if(T[1].textContent!==txt)T[1].textContent=txt;
   const R=m.row.children;if(R[0].textContent!==m.name)R[0].textContent=m.name;R[1].firstChild.style.transform=`scaleX(${p.life.toFixed(2)})`;if(R[2].textContent!==txt)R[2].textContent=txt||'旁邊';m.tag.classList.toggle('talk',talk);m.row.classList.toggle('talk',talk);m.row.classList.toggle('off',!m.mic)}
 }

 /* ---- 面板 ---- */
 $('nName').value=name;$('nName').oninput=e=>{name=e.target.value.trim().slice(0,10);save('sparrow-name',name);if(room)hello()};
 $('nOpen').onclick=()=>{const r=crypto.getRandomValues(new Uint8Array(6));const c=[...r].map(v=>ABC[v%ABC.length]).join('');if(able)history.replaceState(null,'','#room='+c);open(c,true)};
 $('nCopy').onclick=async()=>{const i=$('nLink');try{await navigator.clipboard.writeText(i.value)}catch{i.select();document.execCommand('copy')}$('nCopy').textContent='已複製';setTimeout(()=>$('nCopy').textContent='複製連結',1600)};
 $('nLeave').onclick=close;const off=e=>e.detail&&e.currentTarget.blur();$('nMic').onclick=e=>{off(e);sound.start(true);mic()};
 $('nTry').onclick=async e=>{off(e);sound.start(true);if(mouth.state==='off')await mic();if(mouth.stream)voice.test(mouth.stream,heard)};for(const n of['pointerdown','keydown'])addEventListener(n,()=>{if(room&&voice?.lines.size)voice.boot()});
 $('nLink').onclick=e=>e.target.select();if(!able){$('nOpen').disabled=true;$('nVoice').hidden=true;say('連線請用網站：a0979852518-ai.github.io/bird-town')}
 const invited=()=>/^#room=([A-Z0-9]{4,10})$/i.exec(location.hash)?.[1].toUpperCase();if(able&&invited())open(invited());
 addEventListener('hashchange',()=>{const c=invited();if(able&&c&&c!==code){if(room)close();history.replaceState(null,'','#room='+c);open(c)}});addEventListener('pagehide',()=>{room?.leave().catch(()=>{})});
 return{test:{onState,onHit,onTown,onAct},easy:down,birds,seize,nab,warn:hint,tell,hello,before,town:(d,target)=>{if(room)sTown.send(d,target?{target}:undefined).catch(()=>{})},watch(dt){if(room){for(const m of mates.values())follow(m,dt);frame=0}},prey,update,collide,tags,open,close,mates,voice,heard,get room(){return room},get code(){return code},get status(){return status},hide(){for(const m of mates.values())m.tag.hidden=true}}
};
