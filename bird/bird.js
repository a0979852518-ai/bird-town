// 鳥在禾雀鎮裡飛。物理、動作、鏡頭、操作都在這個檔案;模型資料在 data.js。單位是公尺。
(()=>{'use strict';
/* ============ 0. 數學與模型骨架 ============ */
// Minimal glTF 2.0 runtime for Sparrow.glb. Column-major transforms. No external library.
const TAU=Math.PI*2, clamp=(v,a=0,b=1)=>Math.min(b,Math.max(a,v)), mix=(a,b,t)=>a+(b-a)*t;
const smooth=(a,b,x)=>{let v=clamp((x-a)/(b-a));return v*v*(3-2*v)};
const toward=(v,b,t)=>v+clamp(b-v,-t,t), damp=(a,b,s,dt)=>mix(a,b,1-Math.exp(-s*dt));
const {sin,cos,sqrt,hypot,atan2,abs,min,max}=Math;
const V={add:(a,b)=>[a[0]+b[0],a[1]+b[1],a[2]+b[2]],sub:(a,b)=>[a[0]-b[0],a[1]-b[1],a[2]-b[2]],scale:(v,s)=>v.map(x=>x*s),
 cross:([a,b,c],[x,y,z])=>[b*z-c*y,c*x-a*z,a*y-b*x],dot:(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2],norm:v=>V.scale(v,1/(hypot(...v)||1))};
const M={
 mul(a,b){const o=new Float32Array(16);for(let i=0;i<16;i+=4)for(let j=0;j<4;++j)
 o[i+j]=a[j]*b[i]+a[4+j]*b[i+1]+a[8+j]*b[i+2]+a[12+j]*b[i+3];return o},
 from(t=[0,0,0],q=[0,0,0,1],s=[1,1,1]){
 const [a,b,c]=s,[x,y,z,w]=q;return new Float32Array([
 a*(1-2*y*y-2*z*z),a*2*(x*y+z*w),a*2*(x*z-y*w),0,
 b*2*(x*y-z*w),b*(1-2*x*x-2*z*z),b*2*(y*z+x*w),0,
 c*2*(x*z+y*w),c*2*(y*z-x*w),c*(1-2*x*x-2*y*y),0,...t,1])},
 rot(axis,d){let q=[0,0,0,cos(d/2)];q[axis]=sin(d/2);return M.from(undefined,q)},
 view(eye,target){let z=V.norm(V.sub(eye,target)),x=V.norm(V.cross([0,1,0],z)),y=V.cross(z,x);
 return [x[0],y[0],z[0],0,x[1],y[1],z[1],0,x[2],y[2],z[2],0,-V.dot(eye,x),-V.dot(eye,y),-V.dot(eye,z),1]},
 persp(aspect,fov,near=.03,far=310){const f=1/Math.tan(fov/2);return [f/aspect,0,0,0,0,f,0,0,0,0,(near+far)/(near-far),-1,0,0,2*near*far/(near-far),0]},
 point:(m,[x,y,z])=>[0,1,2,3].map(i=>m[i]*x+m[i+4]*y+m[i+8]*z+m[i+12])
};
function blendVec(a,b,t){
 if(t===0)return a;if(t===1)return b;
 if(a.length===3)return [mix(a[0],b[0],t),mix(a[1],b[1],t),mix(a[2],b[2],t)];
 // Normalized quaternion interpolation, respecting shortest arc.
 const sign=a[0]*b[0]+a[1]*b[1]+a[2]*b[2]+a[3]*b[3]<0?-1:1;
 const q=[0,1,2,3].map(k=>mix(a[k],b[k]*sign,t)),l=hypot(...q)||1;
 return q.map(v=>v/l)
}
function fromBase64(data){let raw=atob(data),v=new Uint8Array(raw.length);for(let i=0;i<raw.length;i++)v[i]=raw.charCodeAt(i);return v.buffer}
const qmul=([a,b,c,d],[x,y,z,w])=>[d*x+a*w+b*z-c*y,d*y-a*z+b*w+c*x,d*z+a*y-b*x+c*w,d*w-a*x-b*y-c*z];
// 布娃娃的質點:[骨頭, 沿骨頭的距離, 半徑, 質量倒數],長度單位是翼展
const RAG={hd:['Head',0,.075,1],tl:['Tail',0,.066,1],shL:['Wing_Upper.L',0,.074,1],shR:['Wing_Upper.R',0,.074,1],lgL:['Leg_Upper.L',0,.055,1],lgR:['Leg_Upper.R',0,.055,1],
 crown:['Head',.15,.072,1.5],beak:['Jaw',.07,.013,2.6],tail1:['Tail',.2,.014,5],
 elL:['Wing_Fore.L',0,.016,4],wrL:['Wing_Tip.L',0,.014,6],tpL:['Wing_Tip.L',.17,.01,9],elR:['Wing_Fore.R',0,.016,4],wrR:['Wing_Tip.R',0,.014,6],tpR:['Wing_Tip.R',.17,.01,9],
 knL:['Leg_Lower.L',0,.012,7],anL:['Foot.L',0,.01,8],toL:['Foot.L',.07,.01,9],knR:['Leg_Lower.R',0,.012,7],anR:['Foot.R',0,.01,8],toR:['Foot.R',.07,.01,9]};
class Rig{
 constructor(buf,map){
  this.map=map;
  const view=new DataView(buf),u=i=>view.getUint32(i,true),n=u(12),offset=n+28;
  if(u(0)!==0x46546c67||u(4)!==2)throw Error("需要 GLB 2.0");
  const d=this.data=JSON.parse(new TextDecoder().decode(new Uint8Array(buf,20,n)));
  function read(i){const a=d.accessors[i],b=d.bufferViews[a.bufferView],
    Type={5126:Float32Array,5123:Uint16Array,5125:Uint32Array,5121:Uint8Array}[a.componentType];
    if(b.byteStride||a.sparse||!Type)throw Error("目前的模型讀取器需要無壓縮、連續排列的資料");
    return new Type(buf,offset+(b.byteOffset||0)+(a.byteOffset||0),a.count*({SCALAR:1,VEC3:3,VEC4:4,MAT4:16}[a.type]))}
  this.bind=d.nodes.map(node=>({translation:node.translation||[0,0,0],rotation:node.rotation||[0,0,0,1],scale:node.scale||[1,1,1]}));
  this.skin=d.skins[0];this.inv=read(this.skin.inverseBindMatrices);
  this.joints=new Float32Array(this.skin.joints.length*16);
  let vertices=[],indices=[];
  for(const prim of d.meshes[0].primitives){
   const attrs=prim.attributes, pos=read(attrs.POSITION),normal=read(attrs.NORMAL),joint=read(attrs.JOINTS_0),wt=read(attrs.WEIGHTS_0);
   const color=d.materials[prim.material].pbrMetallicRoughness.baseColorFactor.slice(0,3).map(x=>x<.0031308?12.92*x:1.055*x**(1/2.4)-.055);
   const first=vertices.length/17;
   for(let i=0;i<pos.length/3;i++)vertices.push(...pos.subarray(i*3,i*3+3),...normal.subarray(i*3,i*3+3),...color,...joint.subarray(i*4,i*4+4),...wt.subarray(i*4,i*4+4));
   for(const k of read(prim.indices))indices.push(k+first)
  }
  this.geo={vertices:new Float32Array(vertices),indices:new Uint32Array(indices)};
  this.clips={};
  for(const a of d.animations){
   let duration=0;
   const tracks=a.channels.map(c=>{
    const s=a.samplers[c.sampler],ts=read(s.input),vs=read(s.output),node=c.target.node,path=c.target.path;
    duration=max(duration,ts[ts.length-1]);const size=path==='rotation'?4:3;
    return {node,name:d.nodes[node].name,path,ts,vs,size}
   });
   this.clips[a.name]={tracks,duration,loop:a.extras?.loop||false}
  }
  this.pose=this.empty();this.prevState='';this.age=1;this.parent=[];
  this.data.nodes.forEach((n,i)=>(n.children||[]).forEach(k=>this.parent[k]=i));
  // Local axes that equal the model's forward axis in the glide pose, for physical wing flex.
  const g=this.empty();this.apply(g,this.map.clips.Glide,.3);this.jointsFor(g);this.id={};
  this.data.nodes.forEach((n,i)=>{this.id[n.name]=i});
  this.axes={};
  for(const name of [...this.map.left,...this.map.right,...this.map.feet,'Tail','Head']){
   const i=this.id[name],p=this.parent[i];if(i===undefined||p===undefined)continue;
   const m=this.world[p],local=k=>V.norm([0,1,2].map(j=>m[j*4+k]/(hypot(m[j*4],m[j*4+1],m[j*4+2])||1)));
   this.axes[name]=[local(0),local(1),local(2)]
  }
  this.flop=[0,0];this.flopV=[0,0];this.flex=0;this.lastV=[0,0,0];this.tailLag=0
 }
 empty(){return this.bind.map(e=>({...e}))}
 apply(pose,name,t,weight=1,mask=null){
  if(weight<=0)return;
  const c=this.clips[name];if(!c)throw Error('缺少動作 '+name);
  for(const {node,path,name:bone,ts,vs,size} of c.tracks){
   if(mask&&!mask(bone))continue;
   const f=clamp(t)*(ts.length-1),i=Math.floor(f),j=min(i+1,ts.length-1);
   const v=blendVec(vs.subarray(i*size,(i+1)*size),vs.subarray(j*size,(j+1)*size),f-i);
   pose[node][path]=blendVec(pose[node][path],v,weight)
  }
 }
 // Extra rotation of one bone about a model axis (0 = side, 1 = up, 2 = forward).
 bend(pose,name,axis,t){
  if(!t||!this.axes[name])return;const a=this.axes[name][axis],s=Math.sin(t/2),d=[a[0]*s,a[1]*s,a[2]*s,Math.cos(t/2)],i=this.id[name];
  const [x,y,z,w]=d,[e,f,g,h]=pose[i].rotation;
  pose[i].rotation=[w*e+x*h+y*g-z*f,w*f-x*g+y*h+z*e,w*g+x*f-y*e+z*h,w*h-x*e-y*f-z*g]
 }
 jointsFor(pose){
  const world=this.world=[];
  const visit=(i,parent)=>{const p=pose[i],m=M.mul(parent,M.from(p.translation,p.rotation,p.scale));world[i]=m;
    for(const k of this.data.nodes[i].children||[])visit(k,m)};
  for(const i of this.data.scenes[0].nodes)visit(i,M.from());
  this.skin.joints.forEach((node,i)=>this.joints.set(M.mul(world[node],this.inv.subarray(i*16,i*16+16)),i*16));
  return this.joints
 }
 // 模型座標裡某根骨頭的矩陣與旋轉
 chain(p,i){let m=M.from(),q=[0,0,0,1];const L=[];for(let k=i;k!==undefined;k=this.parent[k])L.push(k);for(const k of L.reverse()){m=M.mul(m,M.from(p[k].translation,p[k].rotation,p[k].scale));q=qmul(q,p[k].rotation)}return{m,q}}
 // 拍翅動畫一個週期裡,翅尖往下的速度平方 = 那一刻拍出來的力;整個週期平均是 1
 stroke(n=60){
  const h=[],f=[];for(let i=0;i<=n;i++){const p=this.empty();this.apply(p,'Fly',i/n);h.push(this.chain(p,this.id['Wing_Tip.L']).m);h[i]=M.point(h[i],[0,.17,0])[1]}
  for(let i=0;i<n;i++)f.push(max(0,h[i]-h[i+1])**2);const m=f.reduce((a,b)=>a+b,0)/n;return f.map(v=>v/m)
 }
 // 布娃娃每個質點現在的模型座標
 points(){const o={};for(const n in RAG){const[b,d]=RAG[n];o[n]=M.point(this.world[this.id[b]],[0,d,0]).slice(0,3)}return o}
 limp(p,T){
  const swing=(bone,d,at,axis)=>{ // 把 bone 上的一點轉到 at;有 axis 時只能繞著它轉
   const i=this.id[bone],{m}=this.chain(p,i),par=this.chain(p,this.parent[i]).q,o=M.point(m,[0,0,0]).slice(0,3);let a=V.sub(d,o),b=V.sub(at,o);
   if(axis){const x=V.norm(V.sub(axis,o));a=V.sub(a,V.scale(x,V.dot(a,x)));b=V.sub(b,V.scale(x,V.dot(b,x)))}
   a=V.norm(a);b=V.norm(b);const w=1+V.dot(a,b);if(!(w>.0004))return;const c=V.cross(a,b),l=hypot(...c,w)||1,q=[c[0]/l,c[1]/l,c[2]/l,w/l],inv=[-par[0],-par[1],-par[2],par[3]];
   p[i].rotation=qmul(qmul(inv,qmul(q,par)),p[i].rotation)},
  on=(b,d)=>M.point(this.chain(p,this.id[b]).m,[0,d,0]).slice(0,3);
  swing('Head',on('Head',.15),T.crown);swing('Head',on('Jaw',.07),T.beak,T.crown);swing('Tail',on('Tail',.2),T.tail1);
  for(const s of['L','R']){swing('Wing_Upper.'+s,on('Wing_Fore.'+s,0),T['el'+s]);swing('Wing_Fore.'+s,on('Wing_Tip.'+s,0),T['wr'+s]);swing('Wing_Tip.'+s,on('Wing_Tip.'+s,.17),T['tp'+s]);
   swing('Leg_Upper.'+s,on('Leg_Lower.'+s,0),T['kn'+s]);swing('Leg_Lower.'+s,on('Foot.'+s,0),T['an'+s]);swing('Foot.'+s,on('Foot.'+s,.07),T['to'+s])}
 }
 update(g,dt,mouth){
  const p=this.empty(),s=g.state,h=g.launch,c=g.profile,C=this.map.clips,both=[...this.map.left,...this.map.right];
  if(s!==this.prevState){this.previous=this.pose;this.age=this.prevState?0:1;this.soft=this.prevState==='Tumble';this.prevState=s}
  // 失控時:從撞上那一刻的姿勢開始,每根骨頭轉向布娃娃裡對應的關節
  if(s==='Tumble'&&g.rag){
   if(this.ragId!==g.rag.id){this.ragId=g.rag.id;this.frozen=this.pose}
   for(let i=0;i<p.length;i++)p[i]={...this.frozen[i]};
   this.limp(p,g.rag.local);this.bent=p
  }else if(s==='GetUp'&&this.bent){
   const u=smooth(.12,.95,g.time/.62);this.apply(p,C.Idle,(g.time/3)%1);
   for(let i=0;i<p.length;i++)for(const k of ['rotation','translation','scale'])p[i][k]=blendVec(this.bent[i][k],p[i][k],u)
  }else if(s==='LaunchReady'){
   this.apply(p,C[s],h.ready);
   if(c.mode==='run')this.apply(p,C.RunUp,h.stride,smooth(0,.29,h.speed)*smooth(.1,.95,h.ready));
   if(h.beat>=0)this.apply(p,C.GroundBeat,h.beat,1,b=>both.includes(b)&&(this.map.left.includes(b)?h.mask&1:h.mask&2));
  }else{
   const clip=this.clips[C[s]],dur=s==='Liftoff'?c.launch_duration:clip.duration;
   this.apply(p,C[s],s==='Fly'?max(0,g.phase[0]):clip.loop?(g.time/dur)%1:clamp(g.time/dur));
   if(g.air){
    if(s!=='Dive')for(let i=0;i<2;i++){
     const side=i?'R':'L',u=g.phase[i];
     if(s!=='Fly'&&u>=0)this.apply(p,C['stroke'+side],u,smooth(0,.1,u)*(1-smooth(.88,1,u)));
     if(g.tuck[i]>.001)this.apply(p,C['fold'+side],.62,g.tuck[i]*.9)
    }
    this.apply(p,C.tail,1,clamp(max(g.brake,abs(g.bank)*.5)));
    if(g.gear>.01)this.apply(p,C.legs,1,g.gear);
    // Wings bow under load. The tail and head lag behind a roll.
    this.flex=damp(this.flex,clamp((g.load-1)*.085,-.12,.3)*(1-.7*(g.tuck[0]+g.tuck[1])/2),14,dt);
    for(const [w,k] of [[this.map.left,1],[this.map.right,-1]]){this.bend(p,w[1],2,this.flex*k);this.bend(p,w[2],2,this.flex*1.3*k)}
    if(g.flinch)for(const [w,k,f] of [[this.map.left,1,g.flinch[0]],[this.map.right,-1,g.flinch[1]]])if(f>.01){this.bend(p,w[0],2,f*.7*k);this.bend(p,w[1],2,-f*1.1*k);this.bend(p,w[1],1,f*.9*k)}
   this.tailLag=damp(this.tailLag,clamp(g.roll*.09,-.35,.35),7,dt);this.bend(p,'Tail',2,-this.tailLag);this.bend(p,'Head',2,-clamp(g.bank*.55,-.6,.6))
   }
   if(s==='Landing'){ // running off the speed that friction has not taken yet
    const w=smooth(.55,.75,g.time/clip.duration)*smooth(.1,.5,g.speed);if(w)this.apply(p,C.RunUp,h.stride,w)
   }
   if(g.ground||s==='Landing'){const w=clamp(g.squat*7);if(w>.01)this.apply(p,C.Landing,.75,w*.9)}
  }
  this.age+=dt;
  const fade=s==='Tumble'||s==='GetUp'?0:this.soft?.3:s==='Hop'?.04:s==='Liftoff'?.068:s==='LaunchReady'?.05:s==='Tumble'?.09:s==='Fly'||s==='Glide'?.07:.115;
  if(this.age<fade){
   const w=smooth(0,fade,this.age);
   for(let i=0;i<p.length;i++)for(const k of ['rotation','translation','scale'])p[i][k]=blendVec(this.previous[i][k],p[i][k],w)
  }
  if(g.tailUp>.01&&s!=='Tumble')this.bend(p,'Tail',0,g.tailUp); // 大便時翹尾巴
  this.apply(p,C.mouth,clamp(mouth));
  this.pose=p;
  return this.jointsFor(p)
 }
}
/* 麥克風只在本機算音量,控制鳥喙;不錄音、不上傳 */
// Local speech envelope only. No MediaRecorder, output connection or network sink.
function mouthEnvelope(samples){
 let sm=0;for(let i=0;i<samples.length;i++)sm+=samples[i]*samples[i];
 const rms=sqrt(sm/samples.length);
 return Math.pow(clamp((rms-.009)/.107),.67)
}
class Mouth{
 constructor(report){this.report=report;this.gen=0;this.level=0;this.state='off'}
 stop(){
  this.gen++;
  this.state='off';
  if(this.stream)for(const t of this.stream.getTracks())t.stop();
  const old=this.stream;this.source?.disconnect();this.analyser?.disconnect();this.ctx?.close().catch(()=>{});
  this.ctx=this.stream=this.source=this.analyser=null;if(old)this.changed?.(null,old)
 }
 async toggle(){
  if(this.state!=='off'){this.stop();this.report('麥克風已關閉');return}
  const n=++this.gen;
  if(!navigator.mediaDevices?.getUserMedia||!window.isSecureContext){
   this.report('這個頁面不能用麥克風');return
  }
  this.state='waiting';
  try{
   const ctx=this.ctx=new (window.AudioContext||window.webkitAudioContext)();
   const resume=ctx.resume().catch(()=>{});
   const stream=await navigator.mediaDevices.getUserMedia({audio:{echoCancellation:true,noiseSuppression:true,autoGainControl:true,channelCount:1},video:false});
   if(n!==this.gen){stream.getTracks().forEach(t=>t.stop());return}
   this.stream=stream;
   stream.getAudioTracks()[0].onended=()=>{if(n===this.gen){this.stop();this.report('收音已中斷')}};
   await resume;if(n!==this.gen)return;
   if(ctx.state!=='running')throw Error('suspended');
   this.source=ctx.createMediaStreamSource(stream);
   this.analyser=ctx.createAnalyser();this.analyser.fftSize=1024;
   this.samples=new Float32Array(this.analyser.fftSize);
   this.source.connect(this.analyser);this.state='on';this.report('已開麥');this.changed?.(stream);
  }catch(e){
   if(n!==this.gen)return;
   this.stop();this.report(e.name==='NotFoundError'?'找不到麥克風':e.name==='NotAllowedError'?'麥克風被瀏覽器擋住了，點網址列左邊的圖示改成允許':'無法開啟麥克風')
  }
 }
 sample(dt,override){
  let target=0;
  if(this.analyser){this.analyser.getFloatTimeDomainData(this.samples);target=mouthEnvelope(this.samples)}
  if(override)target=1;
  this.level=damp(this.level,target,target>this.level?35:15,dt);
  if(this.level<.002)this.level=0;
  return this.level
 }
}
/* ============ 1. 碰撞:直接用小鎮畫面上的三角形,看得到的就碰得到 ============ */
const U=.24; // 一隻麻雀的翼展(公尺),也是模型的 1 單位
const wrap=a=>atan2(sin(a),cos(a)),dirOf=(yaw,p)=>[-sin(yaw)*cos(p),sin(p),cos(yaw)*cos(p)];
const WHEELS=(x,z0,z1,r,w)=>[z0,z1].flatMap(z=>[-x,x].map(q=>[w,r*1.5,.01,r*1.6,z,q]));
const BOXES={ // 寬、長、底、頂、前後位移、左右位移
 car:[[1.8,4.25,.2,.82,0],[1.5,2.05,.8,1.42,-.15],...WHEELS(.8,-1.3,1.35,.33,.26)],truck:[[1.7,1.65,.3,1.9,1.5],[1.74,3.2,.3,1.17,-.85],[1.3,2,1.15,1.45,-.7],...WHEELS(.72,-1.5,1.55,.34,.24)],
 bus:[[2.5,9.9,.3,2.83,0],[1.45,2.3,2.8,3.05,-1],...WHEELS(1.1,-3,3.1,.48,.32)],scooter:[[.42,1.5,.02,.9,0],[.44,.36,.8,1.74,-.25]],cat:[[.15,.31,.02,.28,-.02]]};
const own=(o,L)=>Object.defineProperty(o,'live',{value:L,writable:true,configurable:true}); // 自己一份 live,不要寫回原來的世界
class Town{
 constructor(S,soup){
  this.S=S;this.canal=S.CANAL;this.cells=new Map();this.thin=new Map(); // thin:畫在地上的薄薄一層(標線、田),不用碰撞,但東西要貼在它上面
  this.live=[];this.trees=[];this.wait=0;const W=S.WATER;this.pools=S.areas.flatMap(a=>a.pond?[a.pond]:a.ponds||[]);this.shore=W.z0;this.mouth=W.mouth;this.W=W;this.wading=null; // wading:會下水的動物(town/water.js 的 Wade),水面不再是地板
  let n=0;for(const g of soup)n+=g.i.length/3;
  const T=this.t=new Float32Array(n*9),N=this.n=new Float32Array(n*3);let k=0;
  for(const {p,i,mark} of soup)for(let q=0;q<i.length;q+=3){
   const o=k*9;for(let j=0;j<3;j++)for(let c=0;c<3;c++)T[o+j*3+c]=p[i[q+j]*3+c];
   const lo=min(T[o+1],T[o+4],T[o+7]),hi=max(T[o+1],T[o+4],T[o+7]);if(mark||lo>-.06&&hi<.07){if(hi>.004){const t=T.slice(o,o+9);for(let x=Math.floor(min(t[0],t[3],t[6])/8);x<=Math.floor(max(t[0],t[3],t[6])/8);x++)for(let z=Math.floor(min(t[2],t[5],t[8])/8);z<=Math.floor(max(t[2],t[5],t[8])/8);z++){const key=x*4096+z;let c=this.thin.get(key);if(!c)this.thin.set(key,c=[]);c.push(t)}}continue} // 路面和田:用 y=0 的地面代替
   const a=[T[o],T[o+1],T[o+2]],m=V.cross(V.sub([T[o+3],T[o+4],T[o+5]],a),V.sub([T[o+6],T[o+7],T[o+8]],a)),l=hypot(...m);if(l<1e-7)continue;
   N[k*3]=m[0]/l;N[k*3+1]=m[1]/l;N[k*3+2]=m[2]/l;
   const x0=Math.floor(min(T[o],T[o+3],T[o+6])/4),x1=Math.floor(max(T[o],T[o+3],T[o+6])/4),z0=Math.floor(min(T[o+2],T[o+5],T[o+8])/4),z1=Math.floor(max(T[o+2],T[o+5],T[o+8])/4);
   for(let x=x0;x<=x1;x++)for(let z=z0;z<=z1;z++){const key=x*4096+z;let c=this.cells.get(key);if(!c)this.cells.set(key,c=[]);c.push(k)}
   k++}
  this.count=k;
  this.trunks=S.trees.map(t=>{const K=S.kinds[t.sp],full=K.whorl||K.palm;return{x:t.x,z:t.z,r:K.rad[0]*t.s*(full?.8:.95)+.02,y0:0,y1:t.y+K.len[0]*t.s*(full?.97:.9),cy:t.y+K.H*t.s*.66,rx:K.R*t.s*.86,ry:K.H*t.s*.36,leaf:K.L.length>0}});
  this.still=S.parked.flatMap(p=>this.boxes(p.t,1).map(b=>({b,o:p,y:p.t==='scooter'?.18:0})))
 }
 // 地面上有沒有標線之類的薄層,有的話回傳它的高度
 skin(x,z,y){let h=y;for(const t of this.thin.get(Math.floor(x/8)*4096+Math.floor(z/8))||[]){const q=max(t[1],t[4],t[7]);if(q<=h||q>y+.08)continue;const s=(a,b)=>(t[b]-t[a])*(z-t[a+2])-(t[b+2]-t[a+2])*(x-t[a]),u=s(0,3),v=s(3,6),w=s(6,0);if(u>=-1e-6&&v>=-1e-6&&w>=-1e-6||u<=1e-6&&v<=1e-6&&w<=1e-6)h=q}return h}
 boxes(t,parked){const b=BOXES[t==='taxi'?'car':t];return parked&&t==='scooter'?b.slice(0,1):b}
 /* 水。level:這裡的水面多高(沒有水就很低);waterline:不算浪的水面;solid:沒有三角形的地方,最下面的地板(水圳、池塘、沙灘的底是三角形,在別的地方查) */
 pond(x,z){for(const o of this.pools){const u=(x-o.x)/o.a,v=(z-o.z)/o.b;if(u*u+v*v<1)return o}return null}
 waterline(x,z){if(x>this.canal[0]&&x<this.canal[1]&&z<this.mouth)return this.W.canal;if(z>this.shore)return this.W.sea;return this.pond(x,z)?this.W.pond:-1e9}
 level(x,z){if(z>this.shore&&!(x>this.canal[0]&&x<this.canal[1]&&z<this.mouth))return this.S.surf(x,z);return this.waterline(x,z)}
 solid(x,z){if(x>this.canal[0]&&x<this.canal[1]&&z<this.mouth)return -20;if(z>this.shore){const h=this.S.sand(x,z);return h>-.12?h:-20}return this.pond(x,z)?-20:0} // 沙灘最靠路的那一段是平的(5 公分高),三角形和路面一樣被省略
 ground(x,z){const g=this.solid(x,z);return g<-1&&!this.wading?this.level(x,z):g}
 // y 附近這個地方的水有多深(沒有水、或是站在水面上方的東西上,就是 0)
 deep(x,z,y){const L=this.level(x,z);if(L<y-.12)return 0;return max(0,L-(this.bedW||(this.bedW=this.wade({draft:99}))).floor(x,z,max(y,L)+.1).y)}
 // 最近的岸邊 [x,z]:往十六個方向找站得住的地方
 bank(x,z){let at=null,bd=90;const bed=this.bedW||(this.bedW=this.wade({draft:99}));for(let i=0;i<16;i++){const a=i*.3927,s=Math.sin(a),c=Math.cos(a);for(let d=1;d<bd;d+=1.5){const X=x+s*d,Z=z+c*d,L=this.level(X,Z),f=bed.floor(X,Z,1);if(f.y<-2.35||L>-1e6&&L-f.y>.05)continue;at=[X+s*.5,Z+c*.5];bd=d;break}}return at}
 // 給會下水的東西用的同一個世界。o:{draft 浮著的時候身體沉多深}
 wade(o){const t=this,w=Object.create(t);w.wading=o;for(const k of['live','trees','wait'])Object.defineProperty(w,k,{get:()=>t[k],set:v=>{t[k]=v}});w.refresh=(...a)=>t.refresh(...a);return w}
 // 泡在水裡的質點:浮力和水的阻力。回傳水面高度,不在水裡就是 null
 soak(p,v,h,float=1.12,size=.12){const L=this.level(p[0],p[2]);if(p[1]>L+size)return null;const k=clamp((L-p[1])/(2*size)+.5),d=Math.exp(-(2.2+.5*hypot(...v))*k*h);v[1]+=9.8*float*k*h;for(let j=0;j<3;j++)v[j]*=d;return L}
 // 附近會動的東西:車、人、樹幹
 refresh(x,z,dt){
  if((this.wait-=dt)>0)return;this.wait=.1;const S=this.S,L=this.live=[],R=48,near=(o,r=R)=>abs(o.x-x)<r&&abs(o.z-z)<r;
  for(const c of S.cars)if(near(c)){if(c.down)L.push({b:[.95,1.7,.02,.46,0],o:c,y:c.down.y});else for(const b of this.boxes(c.t))L.push({b,o:c,y:0,car:c})}
  for(const q of this.still)if(near(q.o))L.push(q);
  for(const P of[this.pets,this.guests])if(P)for(const c of P)if(!c.player&&!c.doll&&c.up!==false&&near(c))L.push({b:c.box,o:c,y:c.y,car:c}); // 貓的背也站得上去,會跟著貓走
  for(const b of this.beasts?.()||[])if(near(b))L.push({b:b.box,o:b,y:b.y,car:b,beast:true}); // 棕熊
  for(const p of S.peds)if(p.st!=='in'&&near(p,40)){const g=p.z>this.shore?S.sand(p.x,p.z):0;L.push({ped:p,o:p,r:.24,y0:g+.1,y1:g+(p.r?.kind==='down'?.35:p.r?.cw>.5?.7:p.kid?1.6:1.9)})}
  this.trees=this.trunks.filter(t=>near(t));for(const t of this.trees)L.push({o:t,r:t.r,y0:t.y0,y1:t.y1})
 }
 // 一顆球和場景的最深接觸:[nx,ny,nz,深度,是誰]
 contact(x,y,z,r,soft=true){
  let best=null;const T=this.t;
  const g=this.ground(x,z);if(y-r<g&&y>g-1.5)best=[0,1,0,g+r-y,null];
  for(let i=Math.floor((x-r)/4);i<=Math.floor((x+r)/4);i++)for(let j=Math.floor((z-r)/4);j<=Math.floor((z+r)/4);j++){
   const c=this.cells.get(i*4096+j);if(!c)continue;
   for(const k of c){
    const o=k*9,ax=T[o],ay=T[o+1],az=T[o+2],nx=this.n[k*3],ny=this.n[k*3+1],nz=this.n[k*3+2],h=(x-ax)*nx+(y-ay)*ny+(z-az)*nz;
    if(h>r||h<-r)continue;
    const p=closest(x,y,z,T,o),dx=x-p[0],dy=y-p[1],dz=z-p[2],l=hypot(dx,dy,dz);
    if(l>=r)continue;const q=r-l;if(best&&best[3]>=q)continue;
    if(l>1e-4)best=[dx/l,dy/l,dz/l,q,null];else{const s=h<0?-1:1;best=[nx*s,ny*s,nz*s,q,null]}
   }}
  for(const e of this.live){
   if(e.ped&&!soft)continue;const dx=x-e.o.x,dz=z-e.o.z;
   if(e.b){const[w,l,y0,y1,off,lat=0]=e.b,c=cos(e.o.a),s=sin(e.o.a),u=c*dx-s*dz-lat,v=s*dx+c*dz-off,pu=w/2+r-abs(u),pv=l/2+r-abs(v),top=y1+e.y+r-y,low=y-y0-e.y+r,m=min(pu,pv,top,low);
    if(m<=0||best&&best[3]>=m)continue;
    if(m===top)best=[0,1,0,m,e];else if(m===low)best=[0,-1,0,m,e];else if(m===pu){const g=u<0?-1:1;best=[g*c,0,-g*s,m,e]}else{const g=v<0?-1:1;best=[g*s,0,g*c,m,e]}
   }else{const d=hypot(dx,dz)||1e-6,side=e.r+r-d,top=e.y1+r-y,m=min(side,top);if(m<=0||y<e.y0||best&&best[3]>=m)continue;best=m===top?[0,1,0,m,e]:[dx/d,0,dz/d,m,e]}
  }
  return best
 }
 // 只留下某一點附近的三角形。布娃娃一格要查幾百次碰撞,先篩一次就快很多(大雕像旁邊有兩萬多個三角形)
 around(c,R){
  const o=Object.create(this),T=this.t,M=o.cells=new Map,out=(a,b,e,m)=>min(a,b,e)>m+R||max(a,b,e)<m-R;
  for(let i=Math.floor((c[0]-R)/4);i<=Math.floor((c[0]+R)/4);i++)for(let j=Math.floor((c[2]-R)/4);j<=Math.floor((c[2]+R)/4);j++){const k=i*4096+j,L=this.cells.get(k);if(L)M.set(k,L.filter(q=>{const a=q*9;return!(out(T[a+1],T[a+4],T[a+7],c[1])||out(T[a],T[a+3],T[a+6],c[0])||out(T[a+2],T[a+5],T[a+8],c[2]))}))}
  return own(o,this.live.filter(e=>abs(e.o.x-c[0])<R+7&&abs(e.o.z-c[2])<R+7))}
 // 不算棕熊的方盒子:倒下的人和斷掉的手腳另外用熊的身體形狀去推。當成障礙物的話,只有朋友那邊會推開,兩邊就不一樣
 get tame(){if(!this.live.some(e=>e.beast))return this;return own(Object.create(this),this.live.filter(e=>!e.beast))}
 // 是不是在房子裡面:往四周看,看到的幾乎都是牆的背面
 buried(x,y,z){let n=0;for(let i=0;i<8;i++){const a=i*Math.PI/4+.1,h=this.ray([x,y,z],[sin(a),0,cos(a)],40,false);if(h?.back)n++;if(n+7-i<6)return false}return true}
 // 不高於 limit 的最高落腳面
 floor(x,z,limit=1e9){
  let y=this.ground(x,z),n=[0,1,0],who=null,water=!this.wading&&this.solid(x,z)<-1;const T=this.t,c=this.cells.get(Math.floor(x/4)*4096+Math.floor(z/4));
  if(c)for(const k of c){
   const ny=this.n[k*3+1];if(abs(ny)<.25)continue;const o=k*9,ax=T[o],az=T[o+2],e=T[o+3]-ax,f=T[o+5]-az,g=T[o+6]-ax,h=T[o+8]-az,D=e*h-g*f;if(abs(D)<1e-9)continue;
   const px=x-ax,pz=z-az,u=(px*h-g*pz)/D,v=(e*pz-px*f)/D;if(u<-1e-5||v<-1e-5||u+v>1.00001)continue;
   const q=T[o+1]+u*(T[o+4]-T[o+1])+v*(T[o+7]-T[o+1]);if(q>limit||q<=y)continue;y=q;n=ny<0?[-this.n[k*3],-ny,-this.n[k*3+2]]:[this.n[k*3],ny,this.n[k*3+2]];water=false
  }
  for(const e of this.live)if(e.b){const top=e.b[3]+e.y;if(top>limit||top<=y)continue;const dx=x-e.o.x,dz=z-e.o.z,C=cos(e.o.a),s=sin(e.o.a);if(abs(C*dx-s*dz-(e.b[5]||0))<e.b[0]/2&&abs(s*dx+C*dz-e.b[4])<e.b[1]/2){y=top;n=[0,1,0];who=e.car||null;water=false}}
  if(this.wading&&this.solid(x,z)<-1){const L=this.level(x,z),W=this.wading,deep=L-y;if(deep>0){const f=L-W.draft-(W.bob||0)+(W.rise||0);return f>y?{y:f,n:[0,1,0],car:null,water:false,swim:true,depth:deep,level:L}:{y,n,car:who,water:false,swim:false,depth:deep,level:L}}}
  return{y,n,car:who,water}
 }
 // 射線:回傳 {t,n,car} 或 null
 ray(o,d,L,soft=true,fat=0){
  let best=L,nn=null,who=null,back=false;const T=this.t,[ox,oy,oz]=o,[dx,dy,dz]=d;
  if(dy<0)for(const g of[.1,.05,0,-2.3]){const t=(oy-g)/-dy;if(!(t>0&&t<best))continue;const x=ox+dx*t,z=oz+dz*t,s=this.solid(x,z);if(s===g||s<-1&&!this.wading&&this.waterline(x,z)===g){best=t;nn=[0,1,0];break}}
  let cx=Math.floor(ox/4),cz=Math.floor(oz/4);const sx=dx>0?1:-1,sz=dz>0?1:-1,ix=abs(dx)>1e-9?4/abs(dx):1e9,iz=abs(dz)>1e-9?4/abs(dz):1e9;
  let tx=abs(dx)>1e-9?((cx+(sx>0?1:0))*4-ox)/dx:1e9,tz=abs(dz)>1e-9?((cz+(sz>0?1:0))*4-oz)/dz:1e9,t0=0;
  for(let q=0;q<400&&t0<best;q++){
   const c=this.cells.get(cx*4096+cz);
   if(c)for(const k of c){
    const nx=this.n[k*3],ny=this.n[k*3+1],nz=this.n[k*3+2],v=nx*dx+ny*dy+nz*dz;if(abs(v)<1e-7)continue;const a=k*9,t=((T[a]-ox)*nx+(T[a+1]-oy)*ny+(T[a+2]-oz)*nz)/v;if(t<=0||t>=best)continue;
    const px=ox+dx*t,py=oy+dy*t,pz=oz+dz*t;if(!inTri(px,py,pz,T,a,nx,ny,nz))continue;best=t;const s=v>0?-1:1;nn=[nx*s,ny*s,nz*s];who=null;back=v>0}
   if(tx<tz){t0=tx;tx+=ix;cx+=sx}else{t0=tz;tz+=iz;cz+=sz}
  }
  for(const e of this.live){
   if(e.ped&&!soft)continue;const x=ox-e.o.x,z=oz-e.o.z;
   if(e.b){const[w,l,y0,y1,off,lat=0]=e.b,C=cos(e.o.a),s=sin(e.o.a),P=[C*x-s*z-lat,oy-e.y,s*x+C*z-off],Q=[C*dx-s*dz,dy,s*dx+C*dz],lo=[-w/2-fat,y0,-l/2-fat],hi=[w/2+fat,y1+fat*.3,l/2+fat];let a=0,b=best,ax=-1;
    for(let i=0;i<3&&a<=b;i++){if(abs(Q[i])<1e-9){if(P[i]<lo[i]||P[i]>hi[i])b=-1;continue}let p=(lo[i]-P[i])/Q[i],q=(hi[i]-P[i])/Q[i];if(p>q)[p,q]=[q,p];if(p>a){a=p;ax=i}b=min(b,q)}
    if(a>b||ax<0||a>=best)continue;best=a;who=e;const g=Q[ax]>0?-1:1;nn=ax===1?[0,g,0]:ax===0?[C*g,0,-s*g]:[s*g,0,C*g]
   }else{const A=dx*dx+dz*dz;if(A<1e-9)continue;const r=e.r+.05,B=x*dx+z*dz,D=B*B-A*(x*x+z*z-r*r);if(D<0)continue;const t=(-B-sqrt(D))/A,y=oy+dy*t;if(t<=0||t>=best||y<e.y0||y>e.y1)continue;best=t;who=e;nn=[(x+dx*t)/r,0,(z+dz*t)/r]}
  }
  return nn?{t:best,n:nn,who,back:back&&!who,p:[ox+dx*best,oy+dy*best,oz+dz*best]}:null
 }
 leaves(x,y,z){for(const t of this.trees)if(t.leaf){const q=((x-t.x)**2+(z-t.z)**2)/(t.rx*t.rx)+((y-t.cy)/t.ry)**2;if(q<1)return t}return null}
}
function inTri(px,py,pz,T,a,nx,ny,nz){
 for(let i=0;i<3;i++){const p=a+i*3,q=a+(i+1)%3*3,ex=T[q]-T[p],ey=T[q+1]-T[p+1],ez=T[q+2]-T[p+2],wx=px-T[p],wy=py-T[p+1],wz=pz-T[p+2];
  if((ey*wz-ez*wy)*nx+(ez*wx-ex*wz)*ny+(ex*wy-ey*wx)*nz<-1e-7)return false}
 return true
}
function closest(x,y,z,T,o){ // 三角形上離點最近的位置(Ericson)
 const ax=T[o],ay=T[o+1],az=T[o+2],bx=T[o+3],by=T[o+4],bz=T[o+5],cx=T[o+6],cy=T[o+7],cz=T[o+8];
 const e=bx-ax,f=by-ay,g=bz-az,h=cx-ax,i=cy-ay,j=cz-az;let px=x-ax,py=y-ay,pz=z-az;
 const d1=e*px+f*py+g*pz,d2=h*px+i*py+j*pz;if(d1<=0&&d2<=0)return[ax,ay,az];
 px=x-bx;py=y-by;pz=z-bz;const d3=e*px+f*py+g*pz,d4=h*px+i*py+j*pz;if(d3>=0&&d4<=d3)return[bx,by,bz];
 const vc=d1*d4-d3*d2;if(vc<=0&&d1>=0&&d3<=0){const v=d1/(d1-d3);return[ax+v*e,ay+v*f,az+v*g]}
 px=x-cx;py=y-cy;pz=z-cz;const d5=e*px+f*py+g*pz,d6=h*px+i*py+j*pz;if(d6>=0&&d5<=d6)return[cx,cy,cz];
 const vb=d5*d2-d1*d6;if(vb<=0&&d2>=0&&d6<=0){const w=d2/(d2-d6);return[ax+w*h,ay+w*i,az+w*j]}
 const va=d3*d6-d5*d4;if(va<=0&&d4-d3>=0&&d5-d6>=0){const w=(d4-d3)/((d4-d3)+(d5-d6));return[bx+w*(cx-bx),by+w*(cy-by),bz+w*(cz-bz)]}
 const q=1/(va+vb+vc),v=vb*q,w=vc*q;return[ax+e*v+h*w,ay+f*v+i*w,az+g*v+j*w]
}

/* ============ 2. 鳥:起飛、飛行、降落、撞擊 ============ */
function newLaunch(){return{speed:0,ready:0,distance:0,effort:0,strokes:0,beat:-1,mask:0,stride:0,since:10}}
// 起飛規則沿用鳥模組:蹲下蓄力,靠雙翼下拍累積速度、距離和拍翼量,三項都夠才離地。單位是翼展。
function stepLaunch(h,p,dt){
 const run=p.mode==='run';h.since+=dt;h.ready=min(1,h.ready+dt/p.prep);h.effort*=Math.exp(-.41*dt);
 if(h.ready<1)h.speed=toward(h.speed,0,.31*dt);else if(run)h.speed=toward(h.speed,p.max_speed,p.run_accel*dt);else h.speed=toward(h.speed,0,.67*dt);
 if(h.ready>=1&&h.beat<0){h.beat=0;h.mask=3;if(!run)h.speed=h.strokes?max(h.speed,p.kick):min(p.max_speed,h.speed+p.kick)}
 if(h.beat>=0){const b=h.beat;h.beat+=dt/p.beat;if(b<.5&&h.beat>=.5&&(!run||h.speed>.08)){h.speed=max(h.speed,min(p.max_speed,h.speed+p.impulse));h.strokes++;h.effort++;h.since=0}if(h.beat>=1-1e-9){h.beat=-1;h.mask=0}}
 const dx=h.speed*dt;h.distance+=dx;h.stride=(h.stride+dx/p.stride)%1;
 return h.ready>=1&&h.since<=p.beat*.19&&h.speed>.15&&h.distance>=p.min_distance&&h.speed>=p.min_speed&&h.effort>=p.min_effort
}
const Q={
 mul:([a,b,c,d],[x,y,z,w])=>[d*x+a*w+b*z-c*y,d*y-a*z+b*w+c*x,d*z+a*y-b*x+c*w,d*w-a*x-b*y-c*z],
 axis:(i,t)=>{const q=[0,0,0,cos(t/2)];q[i]=sin(t/2);return q},norm:q=>{const l=hypot(...q)||1;return q.map(v=>v/l)},
 turn:([x,y,z,w],v)=>{const t=V.scale(V.cross([x,y,z],v),2);return V.add(V.add(v,V.scale(t,w)),V.cross([x,y,z],t))},
 spin:(q,o,dt)=>{const d=Q.mul([o[0]*dt/2,o[1]*dt/2,o[2]*dt/2,0],q);return Q.norm(q.map((v,i)=>v+d[i]))}};
/* 布娃娃:21 個關節質點,用骨長約束連起來(position based dynamics)。
   從撞上那一刻的姿勢和速度開始,每個關節各自碰到地板、牆、車,所以先著地的部位先停,其他部位繼續往前折。 */
const TORSO=['hd','tl','shL','shR','lgL','lgR'],BONES=[['hd','crown'],['hd','beak'],['crown','beak'],['tl','tail1'],...['L','R'].flatMap(s=>[['sh'+s,'el'+s],['el'+s,'wr'+s],['wr'+s,'tp'+s],['lg'+s,'kn'+s],['kn'+s,'an'+s],['an'+s,'to'+s]])];
for(let i=0;i<6;i++)for(let j=0;j<i;j++)BONES.push([TORSO[i],TORSO[j]]);
// 關節活動範圍:兩點之間最少要隔多遠(相對於完全伸直的長度)
const LIMIT=[['crown','tl',.3],['crown','shL',.13],['crown','shR',.13],['tail1','hd',.27],...['L','R'].flatMap(s=>[['sh'+s,'wr'+s,.1],['el'+s,'tp'+s,.12],['el'+s,'sh'+(s==='L'?'R':'L'),.17],['wr'+s,'sh'+(s==='L'?'R':'L'),.15],['lg'+s,'an'+s,.05],['kn'+s,'lg'+(s==='L'?'R':'L'),.07]])];
let ragCount=0;
class Rag{
 constructor(b,rig,vel,spin){
  this.id=++ragCount;const L=this.L=b.a.size,P=rig.points(),N=this.names=Object.keys(RAG),c=b.middle,off=[0,b.a.center,0];this.rest=P;
  this.n=N.length;this.x=[];this.v=[];this.r=[];this.w=[];this.idx={};this.touch=new Uint8Array(this.n);
  N.forEach((k,i)=>{this.idx[k]=i;const arm=Q.turn(b.q,V.sub(V.scale(P[k],L),off));let x=V.add(c,arm);const l=hypot(...arm);
   if(l>.02){const h=b.town.ray(c,V.scale(arm,1/l),l,false);if(h)x=V.add(h.p,V.scale(h.n,RAG[k][2]*L+.001))} // 翅膀本來就插在牆裡的話,先收回牆外
   this.x.push(x);this.v.push(V.add(vel,V.cross(spin,arm)));this.r.push(RAG[k][2]*L);this.w.push(RAG[k][3])});
  const d=(a,q)=>hypot(...V.sub(P[a],P[q]))*L;this.C=BONES.map(([a,q])=>[this.idx[a],this.idx[q],d(a,q)]);this.M=LIMIT.map(([a,q,m])=>[this.idx[a],this.idx[q],min(m*L,d(a,q))]);
  this.T=TORSO.map(k=>this.idx[k]);this.mean=[0,1,2].map(i=>TORSO.reduce((s,k)=>s+P[k][i],0)/6);this.F0=this.frame(TORSO.map(k=>P[k]));this.hit=0;this.local={};this.read(b)
 }
 frame([hd,tl,l,r]){const z=V.norm(V.sub(hd,tl)),x=V.sub(l,r),y=V.norm(V.cross(z,x));return[V.cross(y,z),y,z]}
 step(dt,b,tone){
  if(!(dt>0))return;const {x,v,r,w}=this,T=b.town,L=this.L;let top=0;for(const q of v)top=max(top,hypot(...q));
  const n=clamp(Math.ceil(max(dt*420,top*dt/.012)),1,40),h=dt/n;this.hit=0;this.hitN=null;this.touches=0;this.car=null;
  for(let s=0;s<n;s++){
   const old=x.map(q=>[...q]),pre=v.map(q=>[...q]);this.touch.fill(0);const norm=[];
   const c=x[0],near=T.contact((c[0]+x[1][0])/2,(c[1]+x[1][1])/2,(c[2]+x[1][2])/2,L*.75+top*h,false);
   for(let i=0;i<this.n;i++){
    const q=v[i],sp=hypot(...q),k=Math.exp(-sp*(i<8?.03:.2)*h);q[1]-=9.8*h;for(let j=0;j<3;j++){q[j]*=k;x[i][j]+=q[j]*h}
    if(near&&sp*h>r[i]*.5){const l=sp*h,u=V.scale(V.sub(x[i],old[i]),1/l),m=T.ray(old[i],u,l+r[i]*.6,false);if(m){x[i]=V.add(m.p,V.scale(m.n,r[i]));norm[i]=m.n;this.touch[i]=1;if(m.who?.car)this.car=m.who.car}}
   }
   for(let it=0;it<5;it++){
    for(const[a,q,d]of this.C){const dx=x[a][0]-x[q][0],dy=x[a][1]-x[q][1],dz=x[a][2]-x[q][2],l=hypot(dx,dy,dz)||1e-6,e=(l-d)/l/(w[a]+w[q]);const p=e*w[a],o=e*w[q];x[a][0]-=dx*p;x[a][1]-=dy*p;x[a][2]-=dz*p;x[q][0]+=dx*o;x[q][1]+=dy*o;x[q][2]+=dz*o}
    for(const[a,q,d]of this.M){const dx=x[a][0]-x[q][0],dy=x[a][1]-x[q][1],dz=x[a][2]-x[q][2],l=hypot(dx,dy,dz)||1e-6;if(l>=d)continue;const e=(l-d)/l/(w[a]+w[q])*.5,p=e*w[a],o=e*w[q];x[a][0]-=dx*p;x[a][1]-=dy*p;x[a][2]-=dz*p;x[q][0]+=dx*o;x[q][1]+=dy*o;x[q][2]+=dz*o}
    if(near&&it>1)for(let i=0;i<this.n;i++){const m=T.contact(x[i][0],x[i][1],x[i][2],r[i],false);if(!m)continue;for(let j=0;j<3;j++)x[i][j]+=m[j]*m[3];norm[i]=[m[0],m[1],m[2]];this.touch[i]=1;if(m[4]?.car)this.car=m[4].car}
   }
   if(tone>0)this.pull(tone*h);
   for(let i=0;i<this.n;i++){
    const q=v[i];for(let j=0;j<3;j++)q[j]=(x[i][j]-old[i][j])/h;if(!this.touch[i])continue;this.touches++;
    const N=norm[i],a=V.dot(pre[i],N),z=V.dot(q,N),want=max(z>0?min(z,this.leash?max(1.2,a):1.2):0,a<-1.2?-a*(i<8?.36:.08):0),t=V.sub(q,V.scale(N,z)),tl=hypot(...t),grip=min(1,.4*max(0,want-a)/(tl||1)+5*h);
    for(let j=0;j<3;j++)q[j]=t[j]*(1-grip)+N[j]*want;if(i<8&&-a>this.hit){this.hit=-a;this.hitN=N}}
   for(let i=0;i<this.n;i++)for(let j=0;j<3;j++)v[i][j]=clamp(v[i][j],-60,60);if(this.leash&&!this.leash(v,h))this.leash=null
  }
  this.read(b)
 }
 // 還活著的時候有一點點肌肉張力,把四肢慢慢拉回來
 pull(k){for(const n in this.rest){const i=this.idx[n];if(this.T.includes(i))continue;const g=this.world(this.rest[n]);for(let j=0;j<3;j++)this.x[i][j]+=(g[j]-this.x[i][j])*min(.2,k)}}
 world(p){return V.add(this.c,this.R(V.scale(V.sub(p,this.mean),this.L)))}
 R(a){const[X,Y,Z]=this.F,[x,y,z]=this.F0,u=V.dot(a,x),v=V.dot(a,y),w=V.dot(a,z);return[0,1,2].map(i=>X[i]*u+Y[i]*v+Z[i]*w)}
 I(a){const[X,Y,Z]=this.F,[x,y,z]=this.F0,u=V.dot(a,X),v=V.dot(a,Y),w=V.dot(a,Z);return[0,1,2].map(i=>x[i]*u+y[i]*v+z[i]*w)}
 // 由軀幹六點算出身體的位置和方向,再把四肢換回身體座標給骨架用
 read(b){
  const x=this.x,T=this.T.map(i=>x[i]);this.F=this.frame(T);this.c=[0,1,2].map(i=>T.reduce((s,q)=>s+q[i],0)/6);
  const m=[this.R([1,0,0]),this.R([0,1,0]),this.R([0,0,1])],t=m[0][0]+m[1][1]+m[2][2];let q;
  if(t>0){const s=sqrt(t+1)*2;q=[(m[1][2]-m[2][1])/s,(m[2][0]-m[0][2])/s,(m[0][1]-m[1][0])/s,s/4]}else{const i=m[0][0]>m[1][1]?(m[0][0]>m[2][2]?0:2):m[1][1]>m[2][2]?1:2,j=(i+1)%3,k=(i+2)%3,s=sqrt(max(1e-9,1+m[i][i]-m[j][j]-m[k][k]))*2;q=[0,0,0,(m[j][k]-m[k][j])/s];q[i]=s/4;q[j]=(m[j][i]+m[i][j])/s;q[k]=(m[k][i]+m[i][k])/s}
  b.q=Q.norm(q);const off=[0,b.a.center,0],o=V.sub(this.world([0,0,0]),V.sub(off,Q.turn(b.q,off)));b.x=o[0];b.y=o[1];b.z=o[2];
  for(const n in this.rest){const i=this.idx[n];this.local[n]=V.add(this.mean,V.scale(this.I(V.sub(x[i],this.c)),1/this.L))}
  b.v=[0,1,2].map(i=>this.T.reduce((s,k)=>s+this.v[k][i],0)/6);b.speed=hypot(...b.v)
 }
}
const HP=60; // 麻雀的血量(貓是 100,在 cat/player.js)
const GRAV=13,AUTO=330; // 飛行用重力、閃避時的最大加速度(m/s²)
class Bird{
 constructor(profiles,town,home){this.profiles=profiles;this.town=town;this.home=home;this.index=0;this.reset()}
 get profile(){return this.profiles[this.index]}
 get air(){return this.state==='Glide'||this.state==='Fly'||this.state==='Dive'||this.state==='Air_Brake'}
 get flying(){return this.air||this.state==='Liftoff'}
 get ground(){return this.state==='Idle'||this.state==='Hop'||this.state==='Peck'}
 get limp(){return this.state==='Tumble'||this.state==='GetUp'}
 get forward(){return[-sin(this.yaw),0,cos(this.yaw)]}
 get middle(){return[this.x,this.y+this.a.center,this.z]}
 get attitude(){return Q.mul(Q.mul(Q.axis(1,-this.yaw),Q.axis(2,this.bank)),Q.axis(0,-this.pitch))}
 set(s){if(s!==this.state){this.state=s;this.time=0}}
 say(m,t=1.8){this.notice=m;this.ttl=t}
 emit(n,p=1,side=0){if(this.events.length<16)this.events.push([n,p,side])}
 tune(){const p=this.profile,s=p.model.scale,m=this.pace||1;this.a={...p.flight,fast:p.flight.fast*m,walk:p.flight.walk*m,pace:m,scale:s,size:U*s,center:.22*U*s,r:.062+.012*s}}
 reset(){
  const h=this.home;this.tune();this.state='Idle';this.time=0;this.clock??=0;this.x=h.x;this.y=h.y;this.z=h.z;this.yaw=this.aimYaw=h.yaw;this.aimPitch=-.04;
  this.pitch=this.bank=this.roll=this.speed=0;this.v=[0,0,0];this.w=[0,0,0];this.launch=newLaunch();this.held=h.held||null;this.ride=null;this.spot=null;this.approach=false;
  this.phase=[-1,-1];this.tuck=[0,0];this.brake=this.gear=this.alt=this.prox=this.near=0;this.load=1;this.work=0;this.squat=this.squatV=this.shake=0;this.events=[];this.notice='';this.ttl=0;
  this.q=[0,0,0,1];this.spin=[0,0,0];this.crashes=0;this.best=0;this.rhythm=0;this.floorY=h.y;this.floorN=[0,1,0];this.water=false;this.rustle=0;this.whooshAt=-1;this.bumpAt=-1;this.dodge=0;this.touchOn='';this.hp=HP;this.dead=false;this.jaws=null;this.hitBy=this.flung=null;this.why='';this.hurtAt=-9;this.flash=0;this.flinch=[0,0];this.rag=null;this.squash=0;this.squashV=0;this.squashN=[0,1,0];this.soaked=0;this.afloat=false;this.cold=0;this.hov=0;this.stun=0;this.calm=0;this.hv=this.heave=0;this.stall=0;this.push=0;this.effort=0;this.going=false
 }
 select(i){if(this.state!=='Idle'){this.say('先停下來，才能換體型');return}if(!this.profiles[i])return;this.index=i;this.tune();this.launch=newLaunch();this.say(this.profile.title.split(' · ')[0]+'鳥',1.1)}
 // Space:在地上起飛,在空中降落
 action(target){
  if(this.dead)return;
  if(this.ground){this.launch=newLaunch();this.set('LaunchReady')}
  else if(this.air){if(this.approach){this.approach=false;this.say('繼續飛',.7)}else this.landAt(target||this.below())}
 }
 landAt(s){if(!s){this.say('這裡沒有地方可以停',1.2);return}this.spot=s;this.approach=true;this.hov=0;this.arriveT=0;this.say('降落：'+(s.name||s.on),1.1)}
 below(){const f=this.forward,s=1.2+this.speed*.22;for(const k of[s,s*.5,.3,0]){const x=this.x+f[0]*k,z=this.z+f[2]*k,g=this.town.floor(x,z,this.y+.1);if(!g.water&&g.n[1]>.74&&this.y-g.y<25)return this.surface(x,g.y,z,g.car)}return null}
 surface(x,y,z,car){return car?{x,y,z,car,name:'車頂'}:{x,y,z,name:y>2.4?'屋頂':y>.3?'平台':y>.1?'人行道':'馬路'}}
 // 車頂會動,停在上面就跟著走
 carry(o){const c=o.car;if(!o.pose){o.pose=[c.x,c.z,c.a]}const[x,z,a]=o.pose,t=wrap(c.a-a),C=cos(t),s=sin(t),dx=o.x-x,dz=o.z-z;o.x=c.x+C*dx+s*dz;o.z=c.z-s*dx+C*dz;o.pose=[c.x,c.z,c.a];return t}
 tick(dt,k){
  this.time+=dt;this.clock+=dt;this.ttl-=dt;this.town.refresh(this.x,this.z,dt);
  this.squatV+=(-230*this.squat-19*this.squatV)*dt;this.squat+=this.squatV*dt;this.shake=max(0,this.shake-dt);
  this.flash=max(0,this.flash-dt*1.6);for(let i=0;i<2;i++)this.flinch[i]=damp(this.flinch[i],0,7,dt);
  this.squashV+=(-900*this.squash-22*this.squashV)*dt;this.squash=clamp(this.squash+this.squashV*dt,-.12,.42);
  // 停著休息會慢慢恢復
  this.calm=this.ground?this.calm+dt:0;if(this.calm>1.5&&this.hp<HP)this.hp=min(HP,this.hp+7*dt);
  if(this.afloat){const L=this.town.level(this.x,this.z);if(!this.ground&&this.state!=='LaunchReady'&&this.state!=='Landing'&&this.state!=='GetUp'||L<-1e6)this.afloat=false;else{if(this.town.deep(this.x,this.z,this.y)<.012){this.afloat=false;const f=this.town.floor(this.x,this.z,this.y+.1);this.y=this.floorY=f.y;this.floorN=f.n}else this.y=this.floorY=L-.04*this.a.scale;this.soaked=1;this.calm=0;if((this.cold+=dt)>5){this.cold-=.8;this.hurt(1.4,'泡在水裡太久');if(!this.dead)this.say('羽毛濕透了，快按 Space 起飛！',1.4)}}}else if(this.ground&&!this.held&&!/Launch|Landing|GetUp/.test(this.state)&&this.town.deep(this.x,this.z,this.y)>.04)this.dunk(0);else{this.cold=0;const w=this.soaked;this.soaked=max(0,w-dt/(this.ground?6:15));if(this.ground&&w>.35&&this.calm>.7){this.soaked=.3;this.shake=.5;this.emit('shake',.6);this.emit('drip')}}
  this.struck();
  if(this.ride){const o=this.ride;o.x=this.x;o.z=this.z;const t=this.carry(o);this.x=o.x;this.z=o.z;this.yaw-=t;this.aimYaw-=t;if(o.car.cat&&this.ground)this.y=this.floorY=o.car.y+o.car.box[3]}
  if(this.jaws){const h=this.jaws.at?this.jaws.at():window.PET?.preyAt?.(this.jaws);this.deadT+=dt;if(h){this.x=h.p[0];this.y=h.p[1]-this.a.center;this.z=h.p[2]}this.v=[0,0,0];this.speed=0;return} // 被貓叼著
  if(this.state==='Tumble')return this.tumble(dt,k);
  this.stun=max(0,this.stun-dt);
  if(this.state==='GetUp')return this.getUp(dt);
  if(this.state==='Landing')return this.landing(dt);
  if(this.state==='LaunchReady')return this.ready(dt);
  if(this.ground)return this.stand(dt,k);
  this.approach?this.arrive(dt,k):this.fly(dt,k)
 }
 // ---- 地面 ----
 walk(dx,angle){
  if(this.afloat){const T=this.town,x=this.x-sin(angle)*dx*.95,z=this.z+cos(angle)*dx*.95,L=T.level(x,z),f=T.floor(x,z,this.y+.26);if(T.contact(x,max(f.y,this.y)+.12,z,.045))return'wall';this.x=x;this.z=z;if(f.water)this.y=this.floorY=L-.04*this.a.scale;else{this.afloat=false;this.y=this.floorY=f.y;this.floorN=f.n}return true} // 在水面上拍著翅膀往前划
  const T=this.town,x=this.x-sin(angle)*dx,z=this.z+cos(angle)*dx,f=T.floor(x,z,this.y+.26);
  if(T.contact(x,max(f.y,this.y)+.12,z,.045))return'wall';
  if(f.water||f.y<this.y-.3){this.x=x;this.z=z;return'edge'}
  if(f.n[1]<.6)return'wall';
  this.x=x;this.z=z;this.y=this.floorY=f.y;this.floorN=f.n;if(!f.car)this.ride=null;else if(this.ride?.car!==f.car)this.ride={car:f.car,x,z};return true
 }
 stand(dt,k){
  this.bank=damp(this.bank,0,12,dt);this.pitch=damp(this.pitch,0,12,dt);this.gear=0;
  if(this.state==='Peck'&&this.time>=58/60)this.set('Idle');
  const f=(k.w?1:0)-(k.s?1:0),r=(k.d?1:0)-(k.a?1:0);
  if(this.state!=='Hop'&&(f||r)){
   const to=this.aimYaw+atan2(r,f);this.yaw0=this.yaw;this.turn=clamp(wrap(to-this.yaw),-1.5,1.5);this.hopTo=null;this.hopLen=.13*this.a.scale**.7;
   if(this.held){const d=dirOf(to,0),h=this.held;this.hopTo=this.town.S.nearPerches(h.x,h.y,h.z,1.7).find(p=>p!==h&&p.wire===h.wire&&p.tree===h.tree&&((p.x-h.x)*d[0]+(p.z-h.z)*d[2])>.55*hypot(p.x-h.x,p.z-h.z,p.y-h.y))||null;this.hopLen=0}
   this.from=[this.x,this.y,this.z];this.set('Hop')
  }
  if(this.state!=='Hop'){this.speed=0;return}
  this.time+=dt*.35;const u=this.time/(26/60),v=(this.time-dt*1.35)/(26/60),e=smooth(.2,.76,u);
  this.yaw=this.yaw0+this.turn*smooth(.05,.7,u);
  if(this.hopTo){const p=this.hopTo;this.x=mix(this.from[0],p.x,e);this.z=mix(this.from[2],p.z,e);this.y=this.floorY=mix(this.from[1],p.y,e)+.1*sin(Math.PI*e)}
  else if(this.hopLen){const dx=(e-smooth(.2,.76,v))*this.hopLen,go=this.walk(dx,this.yaw);this.speed=dx/dt;if(go==='edge'){this.leap(1.1,.5);return}}
  if(u>=1){this.speed=0;if(this.hopTo)this.held=this.hopTo;this.emit('step',.4);this.set('Idle')}
 }
 ready(dt){
  const h=this.launch,p=this.profile;this.yaw+=wrap(this.aimYaw-this.yaw)*(1-Math.exp(-13*dt));this.bank=damp(this.bank,0,12,dt);
  const go=stepLaunch(h,p,dt);this.speed=h.speed*U;
  if(this.held){if(h.ready>=1&&h.beat>.45)this.leap(2.4,1.7);return} // 從電線或樹枝上蹬出去
  const w=this.walk(this.speed*dt,this.yaw);if(w==='edge'){this.leap(1.6,.9);return}
  if(w==='wall'&&h.ready>=1){this.yaw+=dt*4}
  if(go)this.leap(2.6,2.2,'Liftoff')
 }
 leap(f,up,s='Glide'){
  const c=this.ride?.car,b=this.forward;this.v=[b[0]*f,up,b[2]*f];if(this.afloat){this.afloat=false;this.y+=.05;this.v[1]+=.5}if(c){this.v[0]+=sin(c.a)*c.v;this.v[2]+=cos(c.a)*c.v}
  this.held=this.ride=null;this.hov=0;this.hv=this.heave=0;this.stall=0;this.push=1.1;this.w=[0,0,0];this.phase=[0,0];this.tuck=[0,0];this.roll=0;this.approach=false;this.lift0=1;this.set(s);this.emit('leap')
 }
 // ---- 飛行 ----
 // 飛行的力都來自翅膀:只有往下拍的那一段有推力和升力,往上收的時候身體會沉。
 // 推進拍翅週期,回傳這一刻的力道(平均 1,往上收時 0);沒有在拍就是 0
 flap(dt,beat,want,loud){
  const o=this.phase[0];if(o<0){if(want)this.phase=[0,0];return 0}
  const n=o+dt/beat;this.phase[0]=this.phase[1]=n>=1?(want?n%1:-1):n;if(o<.5&&n>=.5)this.emit('flap',loud);
  const f=this.beatForce;return f[min(f.length-1,Math.floor(o*f.length))]
 }
 // 拍翅的力忽大忽小,身體跟著上下起伏;長期平均的高度由飛行方向決定
 bob(dt,force){this.hv+=(9.8*force-25*this.heave-5*this.hv)*dt;this.heave=clamp(this.heave+this.hv*dt,-.3,.3)}
 // 失速:沒有拍翅,速度又不夠,升力撐不住體重,就往下掉
 fall(dt){
  const a=this.a;let V0=hypot(...this.v);const k=Math.exp(-.11*V0*dt);for(let i=0;i<3;i++)this.v[i]*=k;this.v[1]-=9.8*(1-.28*clamp(V0/6))*dt;this.speed=V0=hypot(...this.v);
  this.flap(dt,a.beat,false,.4);this.bob(dt,0);this.w=[0,0,0];this.effort=0;
  const t=wrap(this.aimYaw-this.yaw)*(1-Math.exp(-1.6*dt)),c=cos(t),s=sin(t),x=this.v[0];this.yaw+=t;this.v[0]=x*c-this.v[2]*s;this.v[2]=x*s+this.v[2]*c;
  const b0=this.bank;this.bank=damp(this.bank,.22*sin(this.clock*5.3)*clamp(-this.v[1]/4),6,dt);this.roll=(this.bank-b0)/dt;this.pitch=damp(this.pitch,clamp(Math.asin(clamp(this.v[1]/max(V0,.5),-1,1))*.8,-.95,.2),2.6,dt);
  this.brake=damp(this.brake,.15,5,dt);this.gear=damp(this.gear,0,5,dt);this.load=damp(this.load,1+V0/9,8,dt);this.tuck[0]=this.tuck[1]=damp(this.tuck[0],0,12,dt);this.dodge=damp(this.dodge,0,6,dt);
  this.move(dt);if(!this.flying)return;this.set(this.phase[0]>=0?'Fly':'Glide');this.sense(dt)
 }
 // 往 goal 方向轉,轉得多快由速度和可用的加速度決定
 steer(goal,V0,amax,dt,gain=7){
  let d=V0>.2?V.scale(this.v,1/V0):this.forward,ax=V.cross(d,goal),l=hypot(...ax),e=atan2(l,V.dot(d,goal));
  if(l<1e-5){ax=[0,1,0];l=1}
  const want=V.scale(ax,min(e*gain,amax/max(V0,6),9)/l),s=1-Math.exp(-20*dt);for(let i=0;i<3;i++)this.w[i]+=(want[i]-this.w[i])*s;
  return V.norm(V.add(d,V.scale(V.cross(this.w,d),dt)))
 }
 fly(dt,k){
  const a=this.a,T=this.town,S=T.S,slow=!!k.s,sprint=!!k.shift&&!slow,boost=(!!k.w||sprint||this.push>0)&&!slow,steer=(k.d?1:0)-(k.a?1:0),lift0=this.state==='Liftoff';
  this.aimYaw+=steer*dt*(boost?2.9:2.4);this.aimPitch=clamp(this.aimPitch+((k.up?1:0)-(k.down?1:0))*1.8*dt,-1.35,1.25);
  let V0=hypot(...this.v);
  const tuck=sprint&&V0>6&&this.v[1]<-.42*V0; // 加速往下衝就收翅
  this.push=max(0,this.push-dt);this.going=boost||slow;
  if(slow&&(V0<6||this.hov)&&!lift0)return this.hover(dt,k); // 按住 S:用力拍翅撐在空中
  if(this.hov){this.hov=0;if(boost){this.w=[0,0,0];this.v=V.add(V.scale(this.v,.5),V.scale(dirOf(this.aimYaw,this.aimPitch),1.6));V0=hypot(...this.v)}}
  // 都放開就不拍翅,張開翅膀滑翔,速度慢慢流失;低於失速速度就掉下去。往下看可以用高度換回速度。
  if(this.going||lift0)this.stall=0;else if(V0<4.8)this.stall=1;else if(this.stall&&V0>6.5&&this.aimPitch<-.3)this.stall=0;
  if(this.stall)return this.fall(dt);
  let d=V0>.4?V.scale(this.v,1/V0):this.forward;
  const c=V.sub(this.middle,[0,this.heave,0]),yawV=hypot(d[0],d[2])>.05?atan2(-d[0],d[2]):this.yaw,flat=max(.1,hypot(d[0],d[2]));
  this.aimYaw=yawV+clamp(wrap(this.aimYaw-yawV),-2.1,2.1);
  // 飛出鎮外或太高就帶回來
  const mx=max(S.BOX.x0-95-this.x,this.x-S.BOX.x1-95,S.BOX.z0-95-this.z,this.z-S.BOX.z1-190);
  if(mx>0){const e=wrap(atan2(this.x-S.MID.x,S.MID.z-this.z)-this.aimYaw);this.aimYaw+=clamp(e,-1,1)*3*clamp(mx/12)*dt;if(this.ttl<=0)this.say('飛出鎮外了，帶你回頭',1.4)}
  if(this.y>135)this.aimPitch=damp(this.aimPitch,-.15,3,dt);
  let pitch=lift0?max(this.aimPitch,.3):this.going?this.aimPitch:this.aimPitch-.14*(1-smooth(5,13,V0)),goal=dirOf(this.aimYaw,pitch),amax=(62+1.7*V0)*a.agility*(slow?1.5:1)*(steer?1.25:1),gain=7;
  // 往前看:腳下保留一點空隙、跳過車頂、順著牆面滑開。按住 W 正對著牆衝會撞;沒按 W 時會自己轉開。
  this.dodge=damp(this.dodge,0,6,dt);
  // 刻意往地上衝(準星壓很低)就不幫忙拉起來
  const save=smooth(-1.05,-.75,this.aimPitch);
  if(V0>3&&!lift0){
   const clear=.16+.0035*V0+a.r,L=V0*.8+.5,hit=T.ray(c,d,L,true,.28),far=hit?hit.t:L,R=1.3*V0*V0/AUTO;let F=-99,F0=null,up=-9;
   for(const t of[.02,.07,.14,.23,.34,.48]){const s=V0*t;if(s>far)break;const y=c[1]+d[1]*s;const y1=T.floor(c[0]+d[0]*s,c[2]+d[2]*s,y+.04).y;F0??=y1;F=max(F,y1)}
   if(hit&&hit.n[1]>.5)F=max(F,hit.p[1]);
   const h=c[1]-F-clear-max(0,-d[1]*V0)*.04;let least=h<=0?F-F0>.3?min(.45,-h*5):Math.asin(min(.5,-h*11/V0)):-Math.acos(clamp(1-h/R,0,1));
   if(hit&&hit.n[1]<=-.5){const g=hypot(goal[0],goal[2])||1;goal=[goal[0]/g,min(-.01,goal[1]),goal[2]/g];amax=max(amax,AUTO);gain=14}
   if(hit&&hit.n[1]<=.5&&hit.n[1]>-.5){
    const top=T.floor(hit.p[0]+d[0]/flat*.3,hit.p[2]+d[2]/flat*.3,c[1]+2.9),veh=hit.who?.b?T.boxes(hit.who.o.t,!hit.who.car).reduce((m,b)=>max(m,b[3]),0)+hit.who.y:0;if(veh>top.y)top.y=veh;const rise=top.y+clear-c[1],q=hit.who?.car,gone=q?max(.3,hit.t*V0/max(1,V0-(sin(q.a)*d[0]+cos(q.a)*d[2])*q.v)-.35):max(.3,hit.t-.35),n=V.norm([hit.n[0],0,hit.n[2]]);
    // 平飛就過得去(從橋下、車頂上)就改平飛,不要硬跳
    if(abs(d[1])<.35&&!T.ray(c,[d[0]/flat,0,d[2]/flat],hit.t+1.5,true,.2)){const g=hypot(goal[0],goal[2])||1;if(hit.p[1]>c[1])goal=[goal[0]/g,min(0,goal[1]),goal[2]/g];else least=max(least,.01);amax=max(amax,AUTO*.8);gain=12}
    else if(top.y>hit.p[1]-.05&&rise/gone<1.9&&!T.ray([c[0],top.y+clear,c[2]],[d[0]/flat,0,d[2]/flat],hit.t+.5))up=Math.atan2(rise,gone);
    else{ // 牆、柱子:先看旁邊空不空,再決定從哪邊滑過
     const r=[-d[2]/flat,0,d[0]/flat],inc=-V.dot(d,n),gap=.55,free=s=>!T.ray(V.add(c,V.scale(r,s*gap)),d,min(L,hit.t+1.2)),want=V.dot(goal,r)>=0?1:-1;
     const side=free(want)?want:free(-want)?-want:0,close=clamp(1.5-hit.t/(V0*(hit.who?.46:.34)));
     if(side&&close>0){goal=V.norm(V.add(V.scale(d,hit.t),V.scale(r,side*(gap+.25))));amax=max(amax,AUTO*close);gain=16;this.dodge=1}
     else if((inc<.88||!boost)&&close>0){const s=inc>.9?V.norm(V.add(V.scale(r,want),V.scale(n,.3))):V.norm(V.add(V.sub(d,V.scale(n,V.dot(d,n))),V.scale(n,.14)));goal=V.norm([0,1,2].map(i=>mix(goal[i],s[i],close)));amax=max(amax,AUTO*close);gain=13;this.dodge=1;this.aimYaw+=clamp(wrap(atan2(-s[0],s[2])-this.aimYaw),-1,1)*2.4*close*dt}
    }}
   // 身體有寬度:中線過得去,翅膀或背還是可能擦到橫桿,往另一邊讓一點
   {const R0=[-d[2]/flat,0,d[0]/flat],U0=V.cross(R0,d),m=a.r+.07;for(const[o,g]of[[U0,1],[U0,-1],[R0,1.25],[R0,-1.25]]){const h=T.ray(V.add(c,V.scale(o,g*m)),d,V0*.42+.3);if(!h||h.n[1]>.5||hit&&hit.t<h.t+.6)continue;const u=clamp(1.35-h.t/(V0*.3));if(u<=0)continue;goal=V.norm(V.add(goal,V.scale(o,-Math.sign(g)*.5*u)));amax=max(amax,AUTO*u);gain=max(gain,13)}}
   const now=Math.asin(clamp(goal[1],-1,1)),need=max(mix(-1.5,least,save),up);
   if(need>now){const g=hypot(goal[0],goal[2])||1;goal=[goal[0]/g*cos(need),sin(need),goal[2]/g*cos(need)];const urge=up>now||h<R*.5;if(urge){amax=max(amax,AUTO);gain=max(gain,12)}else amax=max(amax,AUTO*.8)}
  }
  // 拍翅:越用力拍越快。加速夠快以後,拍幾下、收翅衝一小段(麻雀本來就這樣飛),貼地時不收。
  const heavy=1-.42*this.soaked,top=(sprint?a.fast:a.walk)*heavy,Vt=lift0?max(6,boost?top:0):boost?top:0;
  this.rhythm+=dt;const rest=sprint&&V0>Vt*.8&&this.alt>1.6&&this.dodge<.05&&this.near<.3&&this.rhythm%.95>.74,want=slow||lift0||boost&&!tuck&&!rest,n=this.flap(dt,a.beat*(sprint?mix(1.05,.8,this.effort):mix(1.5,.95,this.effort)),want,sprint?.9:.5),beating=this.phase[0]>=0;
  // 升力:翅膀的升力和速度平方成正比,拍翅再多撐一些。撐不住體重的部分就往下沉,剩下的才能拿來轉彎。
  const weight=9.8*flat,cap=9.8*(V0/4.7)**2*(1-.6*this.tuck[0])+(beating?9.8*(lift0?3:2.2):0),sag=lift0?0:max(0,weight-cap);
  d=this.steer(goal,V0,lift0?amax:min(amax,max(cap-weight,.12*cap)),dt,gain);
  // 阻力和推力:推力只在往下拍的時候有
  const drag=1.3*((V0/7)**1.6+(7/max(V0,3.5))**2);let acc,thrust=0;
  if(slow)acc=-(26+V0*1.1);else if(tuck)acc=-.08*V0-.011*V0*V0;else{thrust=beating?max(0,(V0<Vt?min((sprint?24:14)*a.pace,(Vt-V0)*1.9+2):-(V0-Vt)*.8)+drag):0;acc=thrust*n-drag}
  this.effort=damp(this.effort,slow?.8:clamp((thrust+13*max(0,d[1]))/(sprint?24:14)),6,dt);
  this.bob(dt,beating?(sprint?1.6:mix(1.15,1.5,this.effort))*(n-1):rest?-.6:0);
  acc-=(boost?GRAV:9.8)*(tuck?1.9:1)*d[1]+hypot(...this.w)*V0*.035;
  const leaf=T.leaves(...c);if(leaf){acc-=V0*.5;if((this.rustle-=dt)<0){this.rustle=.07;this.emit('rustle',clamp(V0/40))}}
  const V9=V0;V0=max(.6,V0+acc*dt);if(V0>a.fast)V0=max(a.fast,V9-14*dt); // 衝刺速度就是上限,往下衝也不會超過
  this.v=V.scale(d,V0);this.v[1]-=sag*dt+(this.soaked>.05?3.4*this.soaked*dt*(this.v[1]>-1?1:0):0);
  {const l=hypot(...this.v);if(l>a.fast&&l>V0)this.v=V.scale(this.v,V0/l)}
  this.speed=V0=hypot(...this.v);this.best=max(this.best,V0);
  // 姿態
  const lat=(this.w[1]*-1)*V0*flat;this.load=damp(this.load,1+hypot(...this.w)*V0/38,12,dt);
  const b=clamp(Math.atan(lat/17),-1.42,1.42),b0=this.bank;this.bank=damp(this.bank,b,12,dt);this.roll=(this.bank-b0)/dt;
  this.yaw+=wrap(atan2(-this.v[0],this.v[2])-this.yaw)*(1-Math.exp(-26*dt));
  this.brake=damp(this.brake,slow?clamp(V0/9,.45,1):0,9,dt);
  this.pitch=damp(this.pitch,Math.asin(clamp(d[1],-1,1))+.05+.42*this.brake+(this.going?(V0<9?.3:0):.55*clamp(25/(V0*V0),0,.8)),15,dt);
  const t=tuck?1:rest&&!beating?.75:0;this.tuck[0]=this.tuck[1]=damp(this.tuck[0],t,tuck?13:18,dt);
  this.gear=damp(this.gear,0,8,dt);
  this.move(dt);if(!this.flying)return;
  if(lift0){if(this.time>=this.profile.launch_duration*.8)this.set('Fly')}else this.set(slow?'Air_Brake':tuck?'Dive':this.phase[0]>=0?'Fly':'Glide');
  this.sense(dt);
  if(slow&&this.alt<.5&&V0<7){const s=this.below();if(s){this.spot=s;this.approach=true;this.arriveT=0}}
 }
 // 按住 S:翅膀用力快拍,撐住體重停在空中
 hover(dt,k){
  const a=this.a,f=dirOf(this.aimYaw,0),S=this.town.S;this.hov=1;const des=[0,.05*sin(this.clock*4.1),0],e=V.sub(des,this.v),l=hypot(...e)||1,push=min(l,24*dt),dv=V.scale(e,push/l);this.v=V.add(this.v,dv);
  const V0=this.speed=hypot(...this.v),side=V.dot(dv,[-cos(this.yaw),0,-sin(this.yaw)])/dt,b0=this.bank;this.bank=damp(this.bank,clamp(side*.03,-.5,.5),6,dt);this.roll=(this.bank-b0)/dt;
  this.yaw+=wrap(this.aimYaw-this.yaw)*(1-Math.exp(-9*dt));this.w=[0,0,0];this.pitch=damp(this.pitch,.58+clamp(V.dot(this.v,this.forward)*.09,-.25,.35),7,dt);this.brake=damp(this.brake,.55,6,dt);this.gear=damp(this.gear,.55,5,dt);this.load=damp(this.load,1.25,8,dt);this.tuck[0]=this.tuck[1]=damp(this.tuck[0],0,12,dt);
  this.effort=.8;{const n=this.flap(dt,a.beat*.9,true,.55);this.bob(dt,this.phase[0]>=0?1.9*(n-1):0)}
  this.dodge=damp(this.dodge,0,6,dt);this.move(dt);if(!this.flying)return;this.set('Fly');this.sense(dt);
  if(k.s&&this.alt<.5){const s=this.below();if(s){this.spot=s;this.approach=true;this.arriveT=0;this.hov=0}}
 }
 // 附近有沒有東西:用來給貼地加速、風切聲和鏡頭晃動
 sense(dt){
  const c=this.middle,f=this.town.floor(this.x,this.z,this.y+.1);this.floorY=f.y;this.floorN=f.n;this.alt=max(0,this.y-f.y);this.water=f.water;
  const R=1.7,h=this.town.contact(c[0],c[1],c[2],R),near=h?clamp(h[3]/(R-.25)):0,was=this.near;this.near=near;
  this.prox=damp(this.prox,near>.12?1:0,near>.12?4:1.3,dt);
  if(h&&near>.35&&was<=.35&&this.speed>9&&this.clock-this.whooshAt>.16){this.whooshAt=this.clock;const r=[-cos(this.yaw),0,-sin(this.yaw)];this.emit('whoosh',clamp(this.speed/32),-Math.sign(V.dot(h,r)))}
 }
 move(dt){
  const T=this.town,a=this.a,n=Math.ceil(hypot(...this.v)*dt/.07)||1,h=dt/n;
  for(let i=0;i<n;i++){
   if(this.dead)return;this.x+=this.v[0]*h;this.y+=(this.v[1]+this.hv)*h;this.z+=this.v[2]*h;
   for(let j=0;j<3;j++){
    const m=T.contact(this.x,this.y+a.center,this.z,a.r);if(!m)break;
    if(!m[4]&&m[1]>.9&&!this.approach&&this.v[1]<=.05&&T.level(this.x,this.z)>this.y-.1){this.dunk(-this.v[1]);return}
    const N=m,e=m[4],cv=e?.car?[sin(e.car.a)*e.car.v,0,cos(e.car.a)*e.car.v]:[0,0,0];this.x+=N[0]*m[3];this.y+=N[1]*m[3];this.z+=N[2]*m[3];
    const rv=V.sub(this.v,cv),vn=V.dot(rv,N);if(this.hv*N[1]<0)this.hv=0;if(vn>=0)continue;const V1=hypot(...rv),s=-vn/V1;
    if(!this.approach&&!e?.ped&&(-vn>10||s>.6&&-vn>5.5)){this.crash(N,-vn,e?.car?(e.car.cat?e.car.kind==='bear'?'撞到棕熊':'撞到貓':'撞上車子'):N[1]>.6?'摔到地上':e?'撞上樹或停放的車':'撞上牆',e?.car);return}
    const keep=1-.22*s;this.v=V.add(V.scale(V.sub(rv,V.scale(N,vn*1.12)),keep),cv);
    if(N[1]>.6&&!this.approach&&!this.going){ // 沒有拍翅又碰到地:在地上滑一下,慢了就站住
     const g=T.floor(this.x,this.z,this.y+.12);if(!g.water&&g.n[1]>.7){if(hypot(rv[0],rv[2])<4.5){this.spot=this.surface(this.x,g.y,this.z,g.car);this.squatV+=clamp(-vn)*3;this.touch();return}const q=Math.exp(-7*h);this.v[0]*=q;this.v[2]*=q}}
    if(!this.approach&&-vn>2.2&&this.clock-(this.bumpAt??-1)>.12){this.bumpAt=this.clock;this.emit('bump',clamp(-vn/9,.15,1));const side=V.dot(N,[-cos(this.yaw),0,-sin(this.yaw)]);this.flinch[side>0?0:1]=clamp(-vn/6,.3,1);if(-vn>4)this.hurt((-vn)**2*.07,'擦撞太多次')}
   }}
 }
 // ---- 降落:飛向選好的位置,煞車,伸腳 ----
 arrive(dt,k){
  const s=this.spot,a=this.a;if(k.w||k.shift){this.approach=false;this.say('繼續飛',.7);return this.fly(dt,k)}
  let sv=[0,0,0];if(s.car){this.carry(s);sv=[sin(s.car.a)*s.car.v,0,cos(s.car.a)*s.car.v]}
  const dx=s.x-this.x,dz=s.z-this.z,h=hypot(dx,dz),to=[dx,s.y-this.y+min(.45,h*.2),dz],D=hypot(...to),V0=hypot(...this.v),rel=min(max(V0,7),sqrt(2*42*D)*.85+.3),des=V.add(V.scale(to,rel/(D||1)),sv);
  const e=V.sub(des,this.v),l=hypot(...e)||1;this.v=V.add(this.v,V.scale(e,min(1,(D<5?230:150)*dt/l)));
  this.arriveT+=dt;const V1=this.speed=hypot(...this.v),b0=this.bank;
  if(h>.12)this.yaw+=clamp(wrap(atan2(-this.v[0],this.v[2])-this.yaw),-1,1)*(1-Math.exp(-14*dt));this.bank=damp(this.bank,0,8,dt);this.roll=(this.bank-b0)/dt;
  const near=clamp(1-(D-.4)/3.2);this.brake=damp(this.brake,near,10,dt);this.gear=damp(this.gear,D<1.1?1:0,9,dt);this.pitch=damp(this.pitch,.75*near+(1-near)*Math.asin(clamp(this.v[1]/max(V1,1),-1,1)),12,dt);this.load=damp(this.load,1+near,8,dt);
  {const n=this.flap(dt,a.beat*.85,D<3||V1<10||to[1]>.5,.6);this.bob(dt,this.phase[0]>=0?1.3*clamp((D-.15)/1.5)*(n-1):0)}
  this.tuck[0]=this.tuck[1]=damp(this.tuck[0],0,12,dt);this.set(near>.05?'Air_Brake':'Glide');this.move(dt);if(!this.flying)return;this.sense(dt);
  if(D<.055||h<.07&&this.y-s.y<.09)return this.touch();
  if(this.arriveT>4||this.arriveT>1&&V1<.7&&D>.6){this.approach=false;this.say('那裡過不去，換個位置',1.4)}
 }
 // 掉進水裡:浮在水面上,羽毛濕了就不好飛
 dunk(v){const L=this.town.level(this.x,this.z),sp=hypot(this.v[0],this.v[2]);this.rag=null;if(v>9)this.hurt((v-9)*2.2,'重重拍在水面上');if(this.dead)return;this.pitch=this.bank=this.roll=0;this.soaked=1;this.spot={x:this.x,y:L-.04*this.a.scale,z:this.z,name:'水面'};this.v=[0,0,0];this.touch();this.afloat=true;this.squatV+=clamp(v/6)*4;this.say(sp>7?'衝進水裡了！':'濕了！按 Space 起飛',1.6)}
 touch(){
  const s=this.spot;this.hv=this.heave=this.stall=0;this.impact=hypot(...this.v);this.v=[0,0,0];this.x=s.x;this.y=this.floorY=s.y;this.z=s.z;this.alt=0;this.held=s.on?s:null;this.ride=s.car?{car:s.car,x:s.x,z:s.z}:null;
  this.touchOn=s.name||s.on;this.approach=false;this.spot=null;this.phase=[-1,-1];this.speed=0;this.thud=false;this.set('Landing');this.floorN=s.n||[0,1,0];this.near=this.prox=0;this.best=0
 }
 landing(dt){
  this.time+=dt*.7;const f=clamp(this.time/.75);this.bank=damp(this.bank,0,10,dt);this.pitch=damp(this.pitch,0,10,dt);this.gear=1-f;this.brake=damp(this.brake,0,8,dt);
  if(!this.thud&&f>.3){this.thud=true;this.squatV+=3.2;this.emit('land',.35);this.say('停在'+this.touchOn,1.2)}
  if(f>=1){this.tuck=[0,0];this.set('Idle')}
 }
 // ---- 血量:傷害和撞擊動能成正比(速度的平方) ----
 hurt(n,why){
  if(this.dead||n<1)return;this.hp=max(0,this.hp-n/sqrt(this.a.scale));this.flash=clamp(this.flash+.25+n/70);this.hurtAt=this.clock;this.why=why;this.emit('hurt',clamp(n/60));
  if(this.hp<=0){this.dead=true;this.deadT=0;this.approach=false;this.emit('die');if(this.state!=='Tumble')this.loose(this.v,[0,0,0])}
 }
 // 和別人的鳥相撞:兩隻一樣重,各分到一半多一點的速度變化。n 是自己被推開的方向,vn 是相對速度
 meet(n,vn,who){
  if(this.dead||this.state==='Tumble')return;const hit=vn*.6,v=V.add(this.v,V.scale(n,vn*.7));
  if(hit>3.6){this.v=V.add(v,[0,this.flying?0:.9,0]);this.crash(n,hit,'和'+who+'相撞')}
  else if(this.flying){this.v=v;this.emit('bump',clamp(hit/4,.15,1))}
 }
 // 被車撞到(town/crash.js):站著、起降、飛行、摔在地上都算
 struck(){const C=this.cars;if(!C||this.held||this.jaws)return;const L=this.state==='Tumble'?this.rag:null,H=this.hitBy=this.hitBy||new Map,h=C.find([this.middle],.05*this.a.scale,this.ride?.car,c=>this.clock-(H.get(c)??-9)<.35);if(!h)return;
  const R=C.solve(h,this.ground?[0,0,0]:this.v,'bird');if(!R)return;H.set(h.car,this.clock);const was=this.dead;this.v=[...R.v];if(!L){this.crashes++;this.loose(R.v,R.spin)}C.fold(this.rag.x,this.rag.v,R,this.a.size*.7,this.rag.w);this.rag.leash=C.leash(R,this.rag.w);this.restT=0;this.flung={t:this.clock,why:R.why};
  this.squashN=R.n;this.squash=clamp(R.hit/40,0,.36);this.squashV=0;this.stun=max(this.stun,clamp(.6+R.hit*.12,.6,2));this.lastHit=this.clock;this.emit('slam',clamp(R.hit/12,.25,1));this.emit('crash',clamp(R.hit/14,.3,1));if(!was){this.say(R.say,1.6);this.hurt(R.hurt*HP*sqrt(this.a.scale),R.why);C.react(R)}}
 // 骨架放軟:每個關節帶著撞上那一刻的速度開始自己動
 loose(v,spin){
  this.q=this.attitude;this.rag=new Rag(this,this.rig,v,spin);this.approach=false;this.held=this.ride=this.spot=null;this.phase=[-1,-1];this.brake=this.gear=this.hov=this.hv=this.heave=this.stall=0;this.restT=0;this.near=this.prox=0;this.set('Tumble')
 }
 crash(n,hit,why='撞上牆',car=null){
  const f=this.forward;let v=this.v;if(car&&!car.cat&&car.v>1){const cv=[sin(car.a)*car.v,0,cos(car.a)*car.v],r=V.sub(v,cv);v=V.add(V.add(V.scale(V.sub(r,V.scale(n,V.dot(r,n)*1.25)),.6),cv),[0,.8,0])} // 撞上開動中的車:會被車的速度帶走
  this.crashes++;this.loose(v,[f[0]*this.roll*.4+(Math.random()-.5)*4,(Math.random()-.5)*5,f[2]*this.roll*.4+(Math.random()-.5)*4]);
  this.squashN=[n[0],n[1],n[2]];this.squash=clamp(hit/70,0,.36);this.squashV=0;const dmg=hit*hit*.19;this.stun=clamp(.45+dmg/45,.45,2.2);this.lastHit=this.clock;
  this.emit('crash',clamp(hit/22,.3,1));this.say(why+'！',1.2);this.hurt(dmg,why)
 }
 tumble(dt,k){
  const T=this.town,g=this.rag;this.stun=max(0,this.stun-dt);if(this.dead)this.deadT+=dt;
  if(this.dead&&this.restT>1.2&&!T.live.some(e=>e.car&&abs(e.o.x-this.x)<4&&abs(e.o.z-this.z)<4))return;
  g.step(dt,this,this.dead?0:clamp(this.time-.8)*3);
  const f=T.floor(this.x,this.z,this.y+this.a.center*2+.04);this.floorY=f.y;this.floorN=f.n;this.alt=max(0,this.y+this.a.center*.5-f.y);
  if(g.hit>2.2&&this.clock-(this.bumpAt??-1)>.09){this.bumpAt=this.clock;this.emit('crash',clamp(g.hit/24,.12,.8));this.squashN=g.hitN;this.squash=max(this.squash,clamp(g.hit/70,0,.3));if(this.clock-this.lastHit>.12&&g.hit>4.5){this.lastHit=this.clock;this.hurt(g.hit**2*.09,this.flung&&this.clock-this.flung.t<4?this.flung.why:g.car?'被車撞到':'摔到地上');this.stun=max(this.stun,.5)}}
  if(this.dead){this.restT=this.speed<.25?this.restT+dt:0;return}
  if(f.water&&this.alt<.07&&this.time>.12){this.stun=0;this.dunk(1);return}
  if(this.stun<=0&&!g.touches&&this.alt>.4&&(k.w||k.shift||k.jump||this.time>1.1&&this.alt>1.6))return this.recover('穩住了！');
  if(g.touches&&this.speed<.4)this.restT+=dt*(k.w||k.jump?2:1);else this.restT=max(0,this.restT-dt);
  if(this.stun<=0&&this.restT>.55||this.time>9){const e=Q.turn(this.q,[0,0,1]);if(hypot(e[0],e[2])>.2)this.yaw=atan2(-e[0],e[2]);this.from={q:this.q,y:this.y+this.a.center};this.pitch=this.bank=this.roll=0;this.aimPitch=clamp(this.aimPitch,-.45,.3);this.set('GetUp')}
 }
 recover(m){this.aimPitch=clamp(this.aimPitch,-.45,.5);this.yaw=this.aimYaw;this.v=V.scale(this.v,.35);this.w=[0,0,0];this.bank=0;this.pitch=.3;this.phase=[0,0];this.rag=null;this.push=.9;this.stall=0;this.set('Fly');this.say(m,.9)}
 // 重生:停在附近的電線上,朝比較空的方向
 respawn(){
  const S=this.town.S,p=S.nearPerches(this.x,8,this.z,75).find(p=>p.on==='電線'&&p.open),h=p?{x:p.x,y:p.y,z:p.z,held:p,yaw:0}:this.home,i=this.index;
  if(p){this.town.wait=0;this.town.refresh(p.x,p.z,1);let far=-1;for(const t of[p.a,p.a+Math.PI]){const d=[sin(t),0,cos(t)],q=this.town.ray([p.x,p.y+.06,p.z],d,90,false),l=q?q.t:90;if(l>far){far=l;h.yaw=-t}}}
  const o=this.home;this.home=h;this.reset();this.home=o;this.index=i;this.tune()
 }
 getUp(dt){
  const u=clamp(this.time/.62),e=smooth(.05,.85,u),t=Q.axis(1,-this.yaw),a=this.from.q,s=a[0]*t[0]+a[1]*t[1]+a[2]*t[2]+a[3]*t[3]<0?-1:1;this.q=Q.norm(a.map((v,i)=>mix(v,t[i]*s,e)));this.speed=0;this.v=[0,0,0];
  const f=this.town.floor(this.x,this.z,this.from.y+.05);this.floorY=f.y;this.floorN=f.n;if(f.car&&!this.ride)this.ride={car:f.car,x:this.x,z:this.z};
  this.y=mix(this.from.y-this.a.center,f.y,e)+.16*this.a.size*sin(Math.PI*u);
  if(u>=1){this.y=f.y;this.shake=.5;this.squatV+=3;this.emit('shake',.5);this.set('Idle')}
 }
}
/* ============ 3. 聲音:全部即時合成,第一次按鍵或點擊後才開始;開麥時靜音 ============ */
class Sound{
 constructor(){this.on=true;this.ctx=null}
 start(force){
  if(this.ctx){if(this.ctx.state==='suspended')this.ctx.resume().catch(()=>{});return this.ctx}if(!this.on&&!force)return;const X=window.AudioContext||window.webkitAudioContext;if(!X)return;
  try{const c=this.ctx=new X();this.out=c.createGain();this.out.gain.value=this.on?.55:0;this.out.connect(c.destination);
   const n=c.sampleRate*2,b=this.noise=c.createBuffer(1,n,c.sampleRate),d=b.getChannelData(0);let s=7;for(let i=0;i<n;i++){s=Math.imul(s,1103515245)+12345>>>0;d[i]=(s>>>8)/8388608-1}
   const layer=(type,f,q)=>{const s=c.createBufferSource(),e=c.createBiquadFilter(),g=c.createGain();s.buffer=b;s.loop=true;e.type=type;e.frequency.value=f;e.Q.value=q;g.gain.value=0;s.connect(e);e.connect(g);g.connect(this.out);s.start(0,Math.random());return{e,g}};
   this.wind=layer('bandpass',400,.6);this.roar=layer('lowpass',160,.5);c.resume?.()
  }catch{this.ctx=null}return this.ctx}
 // N 只關遊戲音效,朋友說話還是聽得到。朋友在旁邊說話時,遊戲音效自動小聲一點。
 toggle(){this.on=!this.on;if(this.on)this.start();this.level=-1;this.duck(this.low||0);return this.on}
 duck(v){this.low=v;const g=this.on?.55*(1-.45*v):0;if(this.ctx&&abs(g-(this.level??.55))>.01){this.level=g;this.out.gain.setTargetAtTime(g,this.ctx.currentTime,.12)}}
 puff(freq,len,gain,q=.8,slide=.6,pan=0){
  const c=this.ctx,t=c.currentTime,s=c.createBufferSource(),f=c.createBiquadFilter(),g=c.createGain();s.buffer=this.noise;f.type='bandpass';f.Q.value=q;f.frequency.setValueAtTime(freq,t);f.frequency.exponentialRampToValueAtTime(max(40,freq*slide),t+len);
  g.gain.setValueAtTime(.0001,t);g.gain.exponentialRampToValueAtTime(max(.0002,gain),t+len*.25);g.gain.exponentialRampToValueAtTime(.0001,t+len);s.connect(f);f.connect(g);
  if(pan&&c.createStereoPanner){const p=c.createStereoPanner();p.pan.value=pan*.75;g.connect(p);p.connect(this.out)}else g.connect(this.out);s.start(t,this.seed=((this.seed||0)+.37)%1.5,len+.05)}
 tone(freq,len,gain,type='sine',slide=1){const c=this.ctx,t=c.currentTime,o=c.createOscillator(),g=c.createGain();o.type=type;o.frequency.setValueAtTime(freq,t);o.frequency.exponentialRampToValueAtTime(freq*slide,t+len);g.gain.setValueAtTime(.0001,t);g.gain.exponentialRampToValueAtTime(gain,t+.012);g.gain.exponentialRampToValueAtTime(.0001,t+len);o.connect(g);g.connect(this.out);o.start(t);o.stop(t+len+.03)}
 event(n,p,side,b){
  if(!this.ctx||!this.on||this.quiet)return;const low=1/sqrt(b.a.scale);
  if(n==='flap')this.puff(640*low,.1,.14*p,.7,.45);
  if(n==='leap')this.puff(420*low,.16,.24,.7,.5);
  if(n==='step')this.puff(900,.04,.05);
  if(n==='land'){this.puff(260*low,.12,.16,.9,.5);this.tone(120*low,.1,.12,'sine',.6)}
  if(n==='crash'){this.puff(190*low,.22,.2+.45*p,.7,.4);this.tone(92*low,.18,.16+.3*p,'triangle',.5)}
  if(n==='slam'){this.puff(120,.3,.5+.4*p,.6,.35);this.tone(62,.24,.35+.3*p,'sine',.45);this.puff(2400,.09,.12+.2*p,.5,.4);setTimeout(()=>this.ctx&&this.on&&!this.quiet&&this.puff(1750,.55,.1+.12*p,5,.72),70)} // 悶響、車殼的喀一聲、輪胎煞車
  if(n==='bump'){this.puff(1500,.14,.1+.16*p,.6,.5);this.tone(170*low,.07,.12*p+.03,'sine',.7)}
  if(n==='rustle')this.puff(2600,.09,.1+.1*p,.5,.7);
  if(n==='splash'){this.puff(1100-600*p,.28+.4*p,.1+.42*p,.5,.4);if(p>.35){this.puff(260,.4+.3*p,.42*p,.6,.45);setTimeout(()=>this.ctx&&this.on&&!this.quiet&&this.puff(2100,.5,.1*p,.6,.6),120)}}
  if(n==='swish')this.puff(620+500*p,.22,.05+.12*p,.7,1.5);
  if(n==='whoosh')this.puff(700+500*p,.3,.12+.34*p*p,.8,.35,side);
  if(n==='die'){this.tone(320,.7,.2,'triangle',.35);this.puff(150,.5,.3,.7,.5)}
  if(n==='hurt')this.tone(980,.09,.05+.1*p,'square',.6);
  if(n==='boost')this.puff(240,.5,.3,.6,2.4);
  if(n==='shake')for(let i=0;i<4;i++)setTimeout(()=>this.ctx&&this.on&&!this.quiet&&this.puff(1100,.05,.07),i*70)}
 update(b,quiet,off){
  this.quiet=quiet;if(!this.ctx||!this.on)return;const v=off||quiet?0:b.flying||b.state==='Tumble'?b.speed:0,t=this.ctx.currentTime;
  this.wind.g.gain.setTargetAtTime(clamp((v-3)/28)**1.4*.38,t,.1);this.wind.e.frequency.setTargetAtTime(240+v*44,t,.1);this.roar.g.gain.setTargetAtTime(clamp((v-13)/20)**1.6*(.5+.35*b.near),t,.12);this.roar.e.frequency.setTargetAtTime(110+v*8,t,.1)}
}

/* ============ 4. 小碎片:羽毛、灰塵、葉子、水花、翼尖拖尾 ============ */
class Fx{
 constructor(town){this.town=town;this.bits=[];this.tr=[[],[]];this.N=620;this.g=new THREE.BufferGeometry();const f=(n,s)=>{const a=new THREE.BufferAttribute(new Float32Array(this.N*6*s),s);a.setUsage(THREE.DynamicDrawUsage);this.g.setAttribute(n,a);return a.array};
  this.p=f('position',3);this.c=f('color',4);this.mesh=new THREE.Mesh(this.g,new THREE.MeshBasicMaterial({vertexColors:true,transparent:true,depthWrite:false,side:THREE.DoubleSide}));this.mesh.frustumCulled=false;this.mesh.renderOrder=3}
 r(a,b){return a+(b-a)*Math.random()}
 burst(kind,p,n,power,base=[0,0,0],keep=.3){
  const C={feather:[0x8a4a2a,0xb0683c,0xf1e2c4,0x6b3a24],dust:[0xcfc6b2,0xbdb5a4,0xe0d8c6],leaf:[0x7fb24a,0x9cc75c,0x5f9440,0xb5cf62],water:[0xdff3f7,0xbfe2ea,0xffffff],fur:[0xd98336,0xf0b46a,0xf6e6cc,0xb8601f],blood:[0x8e0b0b,0x6f0808,0xa81410]}[kind];
  for(let i=0;i<n;i++){if(this.bits.length>260)this.bits.shift();const t=this.r(0,6.283),s=this.r(.3,1)*power,h=C[Math.random()*C.length|0];
   this.bits.push({kind,p:[p[0]+cos(t)*.03,p[1]+this.r(-.02,.03),p[2]+sin(t)*.03],v:[base[0]*keep+cos(t)*s,base[1]*keep*.5+this.r(.3,1)*power*.9,base[2]*keep+sin(t)*s],s:kind==='feather'?this.r(.014,.024):kind==='fur'?this.r(.008,.016):kind==='leaf'?this.r(.02,.045):this.r(.012,.03),c:[(h>>16)/255,(h>>8&255)/255,(h&255)/255],life:kind==='feather'?this.r(2,4):kind==='leaf'?this.r(1,2.2):this.r(.3,.7),age:0,a:this.r(0,6.3),w:this.r(-6,6)})}}
 event(n,p,b){const c=b.middle,foot=[b.x,b.floorY+.02,b.z];
  if(n==='die')this.burst('feather',c,26,2.4,b.v,.1);
  if(n==='crash'){this.burst('feather',c,Math.round(3+p*13),1+p*2,b.v,.15);if(b.alt<.3)this.burst('dust',foot,8,1.4,b.v,.2)}
  if(n==='bump'){this.burst('feather',c,1+Math.round(p*3),1,b.v,.3);this.burst('dust',c,4,1.2,b.v,.35)}
  if(n==='rustle')this.burst('leaf',c,2+Math.round(p*4),1.6,b.v,.35);
  if(n==='land'||n==='leap')this.burst('dust',foot,5,.5);if(n==='shake')this.burst('feather',c,2,.6);if(n==='drip')this.burst('water',c,12,1.3);if(n==='splash')this.burst('water',foot,26,3)}
 step(dt,b){
  // 貼地高速飛過會捲起灰塵,貼水面會拖出水花
  if(b.air&&(b.speed>9||b.hov&&b.alt<.7)&&b.alt<1.3&&(this.wake=(this.wake||0)+dt*max(9,b.speed)*(1.4-b.alt)*1.1)>1){this.wake=0;const f=V.scale(b.v,-.012);this.burst(b.water?'water':Math.random()<.2?'leaf':'dust',[b.x+f[0],b.floorY+.03,b.z+f[2]],b.water?4:2,b.water?2.2:1.2,b.v,.22)}
  for(const e of this.bits){e.age+=dt;const k=Math.exp(-(e.kind==='feather'?4.5:e.kind==='water'||e.kind==='blood'?1.4:e.kind==='leaf'?2.6:3.4)*dt);for(let i=0;i<3;i++)e.v[i]*=k;e.v[1]-=(e.kind==='feather'?1.6:e.kind==='water'||e.kind==='blood'?9:e.kind==='leaf'?3:.6)*dt;for(let i=0;i<3;i++)e.p[i]+=e.v[i]*dt;e.a+=e.w*dt;const g=max(this.town.solid(e.p[0],e.p[2]),this.town.level(e.p[0],e.p[2]))+.03;if(e.p[1]<g&&e.v[1]<0){e.p[1]=g;e.v=[0,0,0];e.w=0}}
  this.bits=this.bits.filter(e=>e.age<e.life)}
 tips(b,pts,dt){const on=b.air?clamp(clamp((b.speed-15)/20)*.2+(b.load-2.4)*.35):0;this.tr.forEach((t,i)=>{for(const p of t)p.age+=dt;while(t.length&&t[0].age>.2)t.shift();t.push({p:pts[i],age:0,on})})}
 vert(p,c,a){const i=this.n++;this.p.set(p,i*3);this.c.set(c,i*4);this.c[i*4+3]=a}
 quad(a,b,c,d,col,x=1,y=1){if(this.n+6>this.N*6)return;this.vert(a,col,x);this.vert(b,col,x);this.vert(c,col,y);this.vert(a,col,x);this.vert(c,col,y);this.vert(d,col,y)}
 draw(cam){
  this.n=0;const m=cam.matrixWorld.elements,R=[m[0],m[1],m[2]],P=[m[4],m[5],m[6]];
  for(const e of this.bits){const f=clamp((e.life-e.age)*3),s=e.s*(e.kind==='dust'?1+e.age*3:1),c=cos(e.a)*s,q=sin(e.a)*s,u=V.add(V.scale(R,c),V.scale(P,q)),w=V.scale(V.add(V.scale(R,-q),V.scale(P,c)),e.kind==='feather'?.35:e.kind==='leaf'?.55:1);this.quad(V.sub(e.p,u),V.add(e.p,w),V.add(e.p,u),V.sub(e.p,w),e.c,f*(e.kind==='dust'?.55:.95),f*(e.kind==='dust'?.55:.95))}
  for(const t of this.tr)for(let i=1;i<t.length;i++){const a=t[i-1],b=t[i],x=min(a.on,b.on);if(x<.03)continue;const d=V.sub(b.p,a.p),n=V.scale(V.norm(V.cross(d,V.sub([m[12],m[13],m[14]],b.p))),.005),q=e=>x*.55*(1-e.age/.2);this.quad(V.add(a.p,n),V.sub(a.p,n),V.sub(b.p,n),V.add(b.p,n),[1,1,1],q(a),q(b))}
  this.g.setDrawRange(0,this.n);this.g.attributes.position.needsUpdate=this.g.attributes.color.needsUpdate=true}
}

/* ============ 5. 接到小鎮:畫面、鏡頭、操作、儀表 ============ */
window.BirdGame=function(E){
 const {scene,cam,gl,S,view,el}=E,D=window.BIRD_DATA,$=i=>document.getElementById(i),calm=matchMedia('(prefers-reduced-motion:reduce)').matches;
 const rig=new Rig(fromBase64(D.glb),D.skeleton),town=new Town(S,E.soup);
 // 起點:榕樹街的電線上,正對著長長的街道
 const spot=S.perches.filter(p=>p.on==='電線'&&abs(abs(p.x-S.VX[3])-S.half(3)-.8)<1.2&&p.z>-115&&p.z<-104).sort((a,b)=>abs(a.x-S.VX[3])-abs(b.x-S.VX[3])||b.y-a.y||a.z-b.z).filter((p,i,L)=>p.x===L[0].x&&p.y>L[0].y-.2&&p.z>-114.6).sort((a,b)=>a.z-b.z)[0]||S.perches.find(p=>p.on==='電線');
 const home={x:spot.x,y:spot.y,z:spot.z,yaw:0,held:spot},bird=new Bird(D.profiles,town,home),fx=new Fx(town),sound=new Sound();
 bird.rig=rig;bird.beatForce=rig.stroke();const note=m=>{bird.say(m,3);net?.heard(m)},mouth=new Mouth(note);let net=null;
 // 鳥的模型:骨架動作在 CPU 算,頂點在 GPU 變形
 const g=new THREE.BufferGeometry(),ib=new THREE.InterleavedBuffer(rig.geo.vertices,17),at=(n,s,o)=>g.setAttribute(n,new THREE.InterleavedBufferAttribute(ib,s,o));
 at('position',3,0);at('normal',3,3);at('color',3,6);at('jn',4,9);at('wt',4,13);g.setIndex(new THREE.BufferAttribute(rig.geo.indices,1));
 const skin='mat4 rg=bones[int(jn.x)]*wt.x+bones[int(jn.y)]*wt.y+bones[int(jn.z)]*wt.z+bones[int(jn.w)]*wt.w;',head='attribute vec4 jn,wt;uniform mat4 bones[19];\n';
 const shadeG=new THREE.CircleGeometry(1,20).rotateX(-Math.PI/2),shadeM=new THREE.MeshBasicMaterial({color:0x10151a,transparent:true,opacity:.35,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-3,polygonOffsetUnits:-3});
 function figure(rig){
  const uni={value:rig.joints},mat=window.TownLook.lit({vertexColors:true,roughness:.72},{FUR:1,MATTE:1}),dep=new THREE.MeshDepthMaterial({depthPacking:THREE.RGBADepthPacking});
  mat.onBeforeCompile=o=>{o.uniforms.bones=uni;o.vertexShader=head+o.vertexShader.replace('#include <beginnormal_vertex>',skin+'vec3 objectNormal=mat3(rg)*normal;').replace('#include <begin_vertex>','vec3 transformed=(rg*vec4(position,1.)).xyz;');o.fragmentShader=o.fragmentShader.replace('#include <color_fragment>','#include <color_fragment>\ndiffuseColor.rgb*=1.18;').replace('#include <emissivemap_fragment>','totalEmissiveRadiance+=diffuseColor.rgb*.17;')};
  dep.onBeforeCompile=o=>{o.uniforms.bones=uni;o.vertexShader=head+o.vertexShader.replace('#include <begin_vertex>',skin+'vec3 transformed=(rg*vec4(position,1.)).xyz;')};
  const body=new THREE.Mesh(g,mat);body.customDepthMaterial=dep;body.castShadow=true;body.frustumCulled=false;body.matrixAutoUpdate=false;
  const blob=new THREE.Mesh(shadeG,shadeM.clone());return{rig,body,blob}
 }
 const me=figure(rig),{body,blob}=me;
 // 風絲:固定在世界裡,飛得越快拖得越長
 const LN=170,lp=new Float32Array(LN*6),seeds=Array.from({length:LN},()=>[Math.random()*30,Math.random()*15,Math.random()*30]),lg=new THREE.BufferGeometry();lg.setAttribute('position',new THREE.BufferAttribute(lp,3).setUsage(THREE.DynamicDrawUsage));
 const lines=new THREE.LineSegments(lg,new THREE.LineBasicMaterial({color:0xffffff,transparent:true,opacity:0,depthWrite:false,fog:false}));lines.frustumCulled=false;lines.renderOrder=2;
 const group=new THREE.Group();group.add(body,blob,lines,fx.mesh);group.visible=false;scene.add(group);

 /* ---- 操作 ---- */
 const keys={},M1=new Set();let active=false,running=false,free=false,zoom=1,mx=0,my=0,target=null,scan=0,wasBoost=false,quiet=false;
 const MAP={KeyW:'w',ArrowUp:'up',KeyS:'s',ArrowDown:'down',KeyA:'a',KeyD:'d',ArrowLeft:'a',ArrowRight:'d',ShiftLeft:'shift',ShiftRight:'shift',Space:'jump',KeyM:'m',KeyZ:'z',KeyC:'c',KeyE:'e'};
 const clear=()=>{for(const k in keys)delete keys[k];M1.clear();mx=my=0};
 const lock=()=>{try{const p=el.requestPointerLock?.();p?.catch?.(()=>loose());if(!el.requestPointerLock)loose()}catch{loose()}};
 const loose=()=>{if(document.pointerLockElement!==el)free=true};
 document.addEventListener('pointerlockerror',loose);
 let over=false;
 const save=(k,v)=>{try{if(v==null)return localStorage.getItem(k);localStorage.setItem(k,v)}catch{return null}},pace=v=>{bird.pace=clamp(+v||1,.5,1);bird.tune();$('pace').value=bird.pace;$('paceT').textContent=`${Math.round(bird.a.walk*3.6)}，加速 ${Math.round(bird.a.fast*3.6)}`};pace(save('sparrow-pace2')||1);
 $('pace').oninput=e=>{pace(e.target.value);save('sparrow-pace2',e.target.value)};
 function again(){over=false;$('dead').hidden=true;document.body.classList.remove('gone');if(role==='cat')player.revive();else if(role==='eagle')eagle.revive();else if(role==='bear')ursa.revive();else bird.respawn();fx.bits.length=0;snap()}
 const gone=()=>role==='cat'?player.dead:role==='eagle'?eagle.dead:role==='bear'?ursa.dead:bird.dead;
 function resume(){running=true;$('go').hidden=true;$('fly').hidden=false;sound.start();el.focus?.()}
 function start(){if(!free)lock();start.done=true;resume()}
 function pause(){if(!running)return;running=false;window.TOWN?.showQ?.();poo?.store();prints?.store();pooNote();clear();$('go').hidden=false;$('goT').textContent='暫停中';$('goB').textContent='點一下繼續';document.exitPointerLock?.()}
 // 第一次開麥時瀏覽器會問要不要允許,先把滑鼠放出來才按得到
 async function mic(){if(mouth.state==='off'&&running&&document.pointerLockElement){let s='prompt';try{s=(await navigator.permissions.query({name:'microphone'})).state}catch{}if(s==='prompt'){pause();net?.heard('瀏覽器會問能不能用麥克風，請按允許')}}return mouth.toggle()}
 document.addEventListener('pointerlockchange',()=>{if(document.pointerLockElement===el)free=false;else if(active&&running&&!free)pause()});
 $('go').addEventListener('click',e=>{if(e.target.closest('#goM,#goS,#goN,#goR0,#goP,#goF,#goQ'))return;start()});
 function stand(x,z,f,yaw){const k=bird.index,h=bird.hp;bird.reset();bird.hp=h;bird.index=k;bird.tune();bird.held=null;bird.x=x;bird.z=z;bird.y=bird.floorY=f.y;bird.floorN=f.n;bird.state='Idle';bird.alt=0;bird.yaw=bird.aimYaw=yaw;bird.aimPitch=0;town.wait=0;fx.bits.length=0;snap()}
 /* ---- 換角色:麻雀和貓 ---- */
 const crash=window.TownCrash?window.TownCrash({S,tell:d=>{if(sync?.follow)net.tell(d,sync.lead)},shock:(R,c)=>E.people?.shock(R,c)}):null;bird.cars=crash;
 let role='bird';const note2=t=>bird.say(t,1.8),player=window.PET?.Player?new window.PET.Player({cars:crash,bird,town,people:E.people,fx,sound,note:note2}):null,eagle=window.RAPTOR?.Player?new window.RAPTOR.Player({people:E.people,cars:crash,bird,town,fx,sound,S,scene,note:note2}):null,ORDER=['bird','cat','eagle','bear'],WHO={bird:'麻雀',cat:'橘貓',eagle:'老鷹',bear:'棕熊'};let ursa=null,bears=null; // ursa:我的熊;bears:小鎮的熊(bear/town.js)
 // 現在的角色飛得多快(風絲、邊緣模糊用)
 const soar=()=>role==='eagle'?(eagle.flying?hypot(...eagle.v):0):bird.air?bird.speed:0,soarV=()=>role==='eagle'?eagle.v:bird.v;
 /* ---- 大便:滑鼠中鍵。麻雀和老鷹都可以 ---- */
 // 地上的小麻雀,和「被貓抓到」
 const flock=window.TownBirds?window.TownBirds({scene,S,town,fx,sound,home,size:U,rig:new Rig(fromBase64(D.glb),D.skeleton),ear:()=>active?[bird.x,bird.y,bird.z]:cam.position.toArray(),
  ears:()=>[active?[bird.x,bird.y,bird.z]:cam.position.toArray(),...(net?[...net.mates.values()].filter(m=>m.seen).map(m=>[m.p.x,m.p.y,m.p.z]):[])],follow:()=>sync?.follow,time:()=>sync.time(),tell:d=>net?.tell(d,sync.lead),
  cats:()=>cats(),flyers:()=>{const o=[];if(active&&role==='eagle'&&!eagle.dead)o.push({x:eagle.p[0],y:eagle.p[1],z:eagle.p[2],r:eagle.flying?11:4});if(net)for(const m of net.mates.values())if(m.seen&&m.isEagle)o.push({x:m.p.x,y:m.p.y,z:m.p.z,r:11});for(const b of bears?.bears()||[])o.push({x:b.x,y:b.y+.6,z:b.z,r:b.v>1.6?6:b.v>.2?3.2:1.6});return o}}):null;
 const asCat=m=>m.asCat||(m.asCat={puppet:true,player:true,get ref(){return'p'+m.key},get x(){return m.p.x},get y(){return m.p.y-.12},get z(){return m.p.z},get a(){return m.cat.body.a},get v(){return m.p.speed},get box(){return m.cat.body.box},get held(){return m.held},get air(){return m.air},get motion(){return m.cat.motion},get group(){return m.cat.group},get prey(){return m.cat.prey}});
 const mateCats=()=>net?[...net.mates.values()].filter(m=>m.seen&&m.isCat&&m.cat).map(asCat):[];
 // 小鎮裡現在有哪些貓(被朋友拿去玩的那隻,算朋友的)
 const town1=()=>(E.pets?.()?.list||[]).filter(c=>!c.away&&!c.doll),cats=()=>{const L=town1();for(const c of L)c.ref=c.player?'p'+(sync?.me||''):'n'+c.id;return[...L,...mateCats()]};
 const mateOf=k=>net&&[...net.mates.values()].find(m=>'p'+m.key===k);
 const easy=()=>active&&running&&role==='bird'&&!bird.dead&&bird.ground&&!bird.ride&&!bird.held; // 停在地上,貓抓得到
 const jaws=(c,who)=>{bird.jaws=c;bird.hurt(9999,`被${who}抓住了`);return flock.ghost()};
 const nab=(c,p,r)=>{const m=bird.middle;return active&&running&&role==='bird'&&!bird.dead&&hypot(m[0]-p[0],m[1]-p[1],m[2]-p[2])<r+.05?jaws(c,c.name||'貓'):null};
 const warn=(c,n)=>{bird.say(n>1?`${c.name}要撲過來了，快飛！`:`${c.name}在盯著你，慢慢靠過來了`,n>1?1.6:2.6);if(n>1)bird.flash=max(bird.flash,.35)};
 // 玩家的貓撲到的:小鎮的小鳥,或朋友的麻雀
 const snatch=(p,r)=>{const b=flock?.snatch(p,r,'me');if(b){if(sync?.follow)net.tell({e:'snatch',b:b.i},sync.lead);return b}const m=net?.prey?.(p,r);return m?{...flock.ghost(),friend:m}:null};
 const eaten=p=>[...town1(),...mateCats()].some(c=>c.prey&&hypot(c.x-p.x,c.z-p.z)<.8)||!!eagle?.grip?.friend&&hypot(eagle.p[0]-p.x,eagle.p[2]-p.z)<1.6||!!net&&[...net.mates.values()].some(m=>m.isEagle&&m.prey&&hypot(m.p.x-p.x,m.p.z-p.z)<1.6);
 // 受傷、流血、死亡(town/harm.js)
 const harm=window.TownHarm&&E.people?window.TownHarm({S,THREE,scene,people:E.people,town,fx,sound,bird,flock,cats:()=>E.pets?.()?.list||[],ear:()=>active?[bird.x,bird.y,bird.z]:cam.position.toArray(),eyes:()=>[active?[bird.x,bird.y,bird.z]:cam.position.toArray(),...(net?[...net.mates.values()].filter(m=>m.seen).map(m=>[m.p.x,m.p.y,m.p.z]):[])],
  note:t=>bird.say(t,2.4),me:()=>'p'+(sync?.me||''),boss:()=>!sync?.follow,live:()=>!!sync?.live,tell:(d,id)=>net?.tell(d,id),mateBirds:()=>net?.birds?.()||[],menace:p=>!!bears?.menace(p),mouth:k=>bears?.bears().find(b=>b.ref===k)?.mouth?.(),skull:k=>bears?.bears().find(b=>b.ref===k)?.skull?.(),struck:(k,o)=>near1.struck(k,o),shapes:(x,z)=>(bears?.bears()||[]).filter(b=>abs(b.x-x)<2.6&&abs(b.z-z)<2.6&&b.mode!=='limp'&&b.motion.body.gp[4]).flatMap(b=>{const W=b.where,q=n=>b.motion.point(W,n);return[[q('Pelvis'),q('Chest'),.33],...['Arm.L|FrontPaw.L','Arm.R|FrontPaw.R','Shin.L|BackPaw.L','Shin.R|BackPaw.R'].map(n=>{const[a,c]=n.split('|');return[q(a),q(c),.12]})]}),foe:()=>active?{x:bird.x,y:bird.y,z:bird.z,id:'bird',kind:'bird',speed:9,size:.3}:null}):null;if(harm)E.people.harm=harm;
 const poo=window.BirdPoo?window.BirdPoo({scene,S,people:E.people,town,fx,sound,save,note:t=>bird.say(t,1.4),ear:()=>[bird.x,bird.y,bird.z]}):null;let pooAt=-9;
 function relieve(){const t=performance.now()/1000,big=role==='eagle';if(!poo||role==='cat'||role==='bear'||gone()||t-pooAt<(big?.4:.18))return;let p,v,q;
  if(big){if(eagle.limp)return;q=eagle.showQ||[0,sin(eagle.a/2),0,cos(eagle.a/2)];const b=Q.turn(q,[0,-.12,-1]);p=V.add(eagle.mid||eagle.p,V.scale(b,.3));v=V.add(eagle.flying?eagle.v:V.scale(eagle.facing,eagle.speed),V.scale(b,1.9));eagle.tailUp=.55}
  else{if(bird.limp)return;const s=bird.a.scale,b=Q.turn(bird.attitude,[0,-.35,-1]);p=V.add(bird.middle,V.scale(b,.055*s));v=V.add(bird.flying?bird.v:[0,0,0],V.scale(b,.5));bird.squatV+=1.6;bird.tailUp=.35}
  pooAt=t;poo.drop(p,v,big?.15:.045*bird.a.scale)}
 // 沙灘上的腳印(town/prints.js):自己的動物自己記,路人由運轉小鎮的那台記
 const prints=window.TownPrints&&window.TownBeach?window.TownPrints({THREE,S,LOOK:window.TownLook,scene,town,save,facet:window.TownBeach.facet,boss:()=>!sync?.follow,folk:()=>E.people?.folk||[],cats:()=>E.pets?.()?.list||[],me:()=>active&&running&&!gone()?{role,bird,cat:player,eagle,bear:ursa?.bear}:null}):null;
 const printNote=()=>{const e=$('goF');if(!e||!prints)return;e.hidden=!prints.count;e.dataset.sure='';e.textContent=`抹平沙灘上的腳印（我的 ${prints.count} 個）`};
 if($('goF'))$('goF').onclick=e=>{const b=e.currentTarget;if(!b.dataset.sure){b.dataset.sure='1';b.textContent='抹平就沒有了，再按一次確定';return}prints.clear();printNote()};
 const pooNote=()=>{printNote();const e=$('goP');if(!e||!poo)return;e.hidden=!poo.count;e.dataset.sure='';e.textContent=`清掉我的大便（${poo.count} 坨）`};
 if($('goP'))$('goP').onclick=e=>{const b=e.currentTarget;if(!b.dataset.sure){b.dataset.sure='1';b.textContent='清掉就沒有了，再按一次確定';return}poo.clear();pooNote()};
 // 離開現在的角色,回傳人在哪裡
 function part(){if(gone())again();target=null;$('mark').hidden=true;if(role==='cat'){const p=[...player.p];player.fp=false;player.drop();return p}if(role==='eagle'){const p=[...eagle.p];eagle.fp=false;eagle.drop();return p}if(role==='bear'){const p=[...ursa.p];ursa.fp=false;ursa.drop();return p}if(F.on)setView(false);snap();body.visible=blob.visible=lines.visible=false;return[bird.x,bird.y,bird.z]}
 const fp=()=>role==='cat'?player.fp:role==='eagle'?eagle.fp:role==='bear'?ursa.fp:F.on;
 // 在水裡換角色:新的角色從最近的岸邊開始
 const shore=p=>{if(!(town.deep(p[0],p[2],p[1])>.08))return p;const q=town.bank(p[0],p[2]);return q?[q[0],town.floor(q[0],q[1],1).y,q[1]]:p};
 function become(r){
  if(r===role||!ORDER.includes(r))return false;const late=t=>{bird.say(t+'還在路上，等一下再試',1.6);net?.heard?.(t+'還在載入，等一下再試');return false},v=fp();
  if(r==='cat'){const L=player&&E.pets?.()&&town1();if(!L?.length)return late('貓');const was=shore(part()),near=c=>hypot(c.x-was[0],c.z-was[2],c.y-was[1]),c=L.slice().sort((a,b)=>near(a)-near(b))[0];let at=null;
   if(near(c)>14)for(let i=0;i<90&&!at;i++){const q=i*2.4,d=.32*sqrt(i),x=was[0]+sin(q)*d,z=was[2]+cos(q)*d,f=town.floor(x,z,was[1]+.3);if(!f.water&&!f.car&&f.n[1]>.75&&!town.contact(x,f.y+.2,z,.15,false))at=[x,f.y,z]}
   player.fp=v;player.take(c,at,at?-bird.aimYaw:null);if(!at)bird.aimYaw=-c.a;bird.aimPitch=-.18;player.snap();role='cat'}
  else if(r==='eagle'){if(!eagle)return false;if(!eagle.ready){eagle.load().catch(e=>{console.error(e);bird.say('老鷹載入失敗',2)});return late('老鷹')}const was=shore(part());
   // 老鷹需要大一點的空地。附近找不到,就從雕像頭頂開始
   let at=null;for(let i=0;i<220&&!at;i++){const q=i*2.4,d=.55*sqrt(i),x=was[0]+sin(q)*d,z=was[2]+cos(q)*d,f=town.floor(x,z,was[1]+.3);if(!f.water&&!f.car&&f.n[1]>.9&&!town.contact(x,f.y+.7,z,.5,true)&&eagle.clear([-sin(bird.aimYaw),0,cos(bird.aimYaw)],4,[x,f.y,z])>=4)at=[x,f.y,z]}
   eagle.fp=v;if(at)eagle.take(at,-bird.aimYaw);else high();bird.aimPitch=-.08;eagle.snap();role='eagle'}
  else if(r==='bear'){if(!ursa)return false;if(!ursa.ready){ursa.load().catch(e=>{console.error(e);bird.say('棕熊載入失敗',2)});return late('棕熊')}const was=shore(part());
   // 棕熊身體大,要找一塊站得下的空地
   const at=den(was[0],was[2],was[1]+.4)||den(home.x,home.z+6,1.5)||[was[0],town.floor(was[0],was[2],was[1]+.3).y,was[2]];ursa.fp=v;role='bear';ursa.take(at,-bird.aimYaw);bird.aimPitch=-.14;ursa.snap()}
  else{const p=shore(part());role='bird';body.visible=true;let ok=false;for(let i=0;i<60&&!ok;i++){const q=bird.aimYaw+i*2.4,d=.38+.05*i,x=p[0]+sin(q)*d,z=p[2]+cos(q)*d,f=town.floor(x,z,p[1]+.3);if(!f.water&&f.n[1]>.75&&abs(f.y-p[1])<.6&&!town.contact(x,f.y+.12,z,.07,false)){stand(x,z,f,bird.aimYaw);ok=true}}if(!ok){bird.x=p[0];bird.z=p[2];bird.respawn()}if(v)setView(true);snap()}
  document.body.classList.toggle('cat',role==='cat');document.body.classList.toggle('eagle',role==='eagle');document.body.classList.toggle('bear',role==='bear');for(const[k,i]of[['bird','rBird'],['cat','rCat'],['eagle','rEagle'],['bear','rBear']])$(i).ariaPressed=role===k;save('sparrow-role',role);ht=0;return true}
 // 站得下一隻熊的空地:不在房子裡、不在水上、旁邊沒有車
 function den(x0,z0,top){for(let i=0;i<420;i++){const q=i*2.4,d=.5*sqrt(i),x=x0+sin(q)*d,z=z0+cos(q)*d,f=town.floor(x,z,top);if(f.water||f.car||f.n[1]<.95||f.y>2.2||f.y<-.5&&z<S.WATER.z0)continue;if(town.contact(x,f.y+.85,z,.6,false)||town.buried(x,f.y+.8,z))continue;const a=-bird.aimYaw,s=sin(a),c=cos(a);if([.75,-.7].some(l=>town.contact(x+s*l,f.y+.85,z+c*l,.42,false)||abs(town.floor(x+s*l,z+c*l,f.y+.5).y-f.y)>.35))continue;if((bears?.wild||[]).some(w=>w.now&&hypot(w.now.x-x,w.now.z-z)<4))continue;return[x,f.y,z]}return null}
 // 老鷹的起點:雕像頭頂,視野好、下面空
 function high(){const L=S.perches.filter(p=>/^雕像(頭頂|瀏海|後腦)$/.test(p.name)),R=(L.length?L:S.perches.filter(p=>p.open).slice(0,20)).map(o=>[eagle.best(o),eagle.room,o]).sort((a,b)=>b[1]-a[1])[0],[a,,o]=R;eagle.take([o.x,o.y,o.z],a,o);bird.aimYaw=-a}
 $('rBird').onclick=()=>become('bird');$('rCat').onclick=()=>become('cat');$('rEagle').onclick=()=>become('eagle');$('rBear').onclick=()=>become('bear');
 // C:到貓的旁邊。先去最近的,再按就換下一隻
 let met=[];function visit(){const P=E.pets?.();const Z=town1();if(!P||!Z.length){bird.say('貓還在路上，等一下再試',1.6);return}if(met.length>=Z.length)met=met.slice(-1);const c=(Z.some(q=>!met.includes(q))?Z:(met=[],Z)).filter(q=>!met.includes(q)).sort((a,b)=>hypot(a.x-bird.x,a.z-bird.z)-hypot(b.x-bird.x,b.z-bird.z))[0];met.push(c);
  for(let i=0;i<40;i++){const a=c.a+(i%2?1:-1)*(i>>1)*.3,r=1.7+i*.02,x=c.x+sin(a)*r,z=c.z+cos(a)*r,f=town.floor(x,z,c.y+.6);if(f.water||abs(f.y-c.y)>.35||!P.world.free(x,z,f.y,.16)||!P.world.allowed(x,z))continue;
   stand(x,z,f,atan2(-(c.x-x),c.z-z));bird.say(`${c.name}，在${c.where}，正在${P.doing(c)}`,2.6);return}bird.say('那邊擠不進去，再按一次',1.4)}
 $('goM').onclick=()=>E.setMode('map');
 addEventListener('keydown',e=>{
  if(!active||e.ctrlKey||e.metaKey||e.altKey)return;if(e.target.tagName==='INPUT'){if(e.code==='Enter')e.target.blur();return}
  if(e.code==='Tab'){e.preventDefault();if(!e.repeat)E.setMode('map');return}
  if(!running){if((e.code==='Space'||e.code==='Enter')&&!e.repeat){if(e.target.tagName==='BUTTON')return;e.preventDefault();start()}else if(e.code==='KeyR'&&!e.repeat)mic();return}
  if(e.code==='Escape'||e.code==='KeyH'){pause();return}
  if(gone()){e.preventDefault();if(over&&!e.repeat&&(e.code==='Space'||e.code==='Enter'))again();return}
  const k=MAP[e.code];if(k){e.preventDefault();keys[k]=1}if(e.repeat)return;sound.start();
  if(e.code==='KeyQ'){const i=ORDER.indexOf(role);if([1,2,3].some(n=>become(ORDER[(i+n)%4])))bird.say(role==='cat'?`你是${player.cat.name}`:'你是'+WHO[role],1.4);return}
  if(role==='cat'){if(e.code==='KeyT'){const h=player.cat.start;player.take(player.cat,[h.x,h.y,h.z]);return}if(e.code==='KeyV'){player.fp=!player.fp;player.K.eye=null;bird.say(player.fp?'第一人稱':'第三人稱',.9);return}if(player.press(e.code)||!['KeyN','KeyF','KeyR'].includes(e.code))return}
  if(role==='eagle'){if(e.code==='KeyT'){high();eagle.snap();return}if(e.code==='KeyV'){eagle.fp=!eagle.fp;eagle.K.eye=null;bird.say(eagle.fp?'第一人稱':'第三人稱',.9);return}if(e.code==='Space')eagle.aim=eagle.mode==='air'?eagle.pick(cam):null;if(eagle.press(e.code)||!['KeyN','KeyF','KeyR'].includes(e.code))return}
  if(role==='bear'){if(e.code==='KeyT'){const q=den(home.x,home.z+6,1.5);if(q){ursa.bear.place(q,-bird.aimYaw);ursa.snap()}return}if(e.code==='KeyV'){ursa.fp=!ursa.fp;ursa.K.eye=null;bird.say(ursa.fp?'第一人稱':'第三人稱',.9);return}if(ursa.press(e.code)||!['KeyN','KeyF','KeyR'].includes(e.code))return}
  if(e.code==='Space')bird.action(bird.air&&!bird.approach?pick():null);
  else if(e.code==='KeyE'){if(bird.state==='Idle'){bird.set('Peck');const f=[-sin(bird.yaw),0,cos(bird.yaw)],q=harm?.legs([bird.x,bird.y,bird.z],f,.55);if(q)harm.person(q,{w:[bird.x,bird.y+.1,bird.z],d:.006,h:.05,v:[0,0,0],tiny:true})}}
  else if(e.code==='KeyT'){const i=bird.index;bird.reset();bird.index=i;bird.tune();fx.bits.length=0;snap()}
  else if(e.code==='KeyN')bird.say(sound.toggle()?'聲音開啟':'聲音關閉',.9);
  else if(e.code==='KeyF'){showF=!showF;ft=0;$('fps').hidden=!showF}
  else if(e.code==='KeyV'){setView(!F.on);bird.say(F.on?'第一人稱':'第三人稱',.9)}
  else if(e.code==='KeyR')mic();
  else if(e.code==='KeyC')visit();
  else if(/^Digit[123]$/.test(e.code))bird.select(+e.code.slice(-1)-1)});
 addEventListener('keyup',e=>{const k=MAP[e.code];if(k)delete keys[k]});
 addEventListener('blur',()=>{if(active)pause()});document.addEventListener('visibilitychange',()=>{if(document.hidden&&active)pause()});
 el.addEventListener('mousedown',e=>{if(e.button===1&&active){e.preventDefault();if(running){sound.start();relieve()}return}if(active&&running&&gone()){if(over)again();return}if(active&&running){M1.add(e.button);if(!free&&document.pointerLockElement!==el)lock();if(role==='cat'){if(document.pointerLockElement===el||free)player.press('Mouse'+e.button)}else if(role==='bear'){if(document.pointerLockElement===el||free)ursa.press('Mouse'+e.button)}else if(role==='bird'&&bird.ground&&e.button===0)bird.action()}});
 addEventListener('mouseup',e=>M1.delete(e.button));
 addEventListener('mousemove',e=>{if(!active||!running)return;
  if(document.pointerLockElement===el){bird.aimYaw+=clamp(e.movementX,-160,160)*.0021;bird.aimPitch=clamp(bird.aimPitch-clamp(e.movementY,-160,160)*.0019,-1.35,1.25)}
  else{mx=clamp(e.clientX/innerWidth*2-1,-1,1);my=clamp(e.clientY/innerHeight*2-1,-1,1)}});
 el.addEventListener('wheel',e=>{if(active){e.preventDefault();zoom=clamp(zoom*Math.exp(e.deltaY*.0009),.55,2.6)}},{passive:false});

 /* ---- 鏡頭 ---- */
 const m4=new THREE.Matrix4(),v3=new THREE.Vector3();let drawn=M.from();
 const FP=window.FirstPerson,K={yaw:0,pit:0,dist:1.3,fov:60,lean:0,acc:0,v:0,open:9,kick:0,t:0,f:null,fly:0};
 function snap(){FP.still(K);K.yaw=bird.aimYaw;K.pit=bird.aimPitch;K.f=null;K.open=9}
 // 第一人稱:鏡頭放在鳥的兩眼之間。平常像真的鳥一樣把頭保持穩定,只跟著滑鼠和傾斜;失控和啄地時跟著真正的頭走。
 const EYE=[-.003,.146,-.044],F={on:false,rel:null,loose:0,q:new THREE.Quaternion()},qa=new THREE.Quaternion(),hm=new THREE.Matrix4(),em=new THREE.Matrix4();
 const near2=new THREE.PerspectiveCamera(60,1,.002,2);near2.layers.set(1);near2.matrixAutoUpdate=false;scene.traverse(o=>{if(o.isLight)o.layers.enable(1)});
 function setView(on){F.on=on;F.rel=null;F.loose=0;if(!on)body.layers.set(0)}
 function eyes(dt){
  const b=bird,sp=b.speed,air=b.flying||b.limp;K.t+=dt;K.v=sp;
  const quick=b.flying?30:60;K.yaw+=wrap(b.aimYaw-K.yaw)*(1-Math.exp(-quick*dt));K.pit=damp(K.pit,b.aimPitch,quick,dt);K.lean=damp(K.lean,b.air&&!calm?b.bank*.5:0,7,dt);
  // 頭骨在世界裡的位置和方向
  hm.fromArray(M.mul(drawn,rig.world[rig.id.Head]));const o=v3.set(...EYE).applyMatrix4(hm),rel=[o.x-b.x,o.y-b.y,o.z-b.z];F.rel=F.rel?F.rel.map((v,i)=>damp(v,rel[i],b.limp?40:15,dt)):rel;
  const real=b.limp||b.state==='Peck';F.loose=real?min(1,F.loose+dt*9):max(0,F.loose-dt*2.2);
  const d=dirOf(K.yaw,K.pit);cam.up.set(0,1,0);cam.position.set(0,0,0);cam.lookAt(...d);cam.rotateZ(-K.lean);
  if(F.loose>0){if(real){em.extractRotation(hm);qa.setFromRotationMatrix(em);F.q.slerp(qa,F.loose<1?1:1-Math.exp(-22*dt))}const u=F.loose;cam.quaternion.slerp(F.q,u*u*(3-2*u))}else F.q.copy(cam.quaternion);
  const eye=[b.x+F.rel[0],b.y+F.rel[1]-b.heave*.5,b.z+F.rel[2]];K.kick=damp(K.kick,0,5,dt);const j=calm?0:smooth(20,38,sp)*.0035+b.near*smooth(13,26,sp)*.002+K.kick*.012,n=(a,q)=>sin(K.t*a+q)*sin(K.t*a*.37+q*2);eye[0]+=j*n(33,1);eye[1]+=j*n(39,2);eye[2]+=j*n(29,3);
  // 頭會超出身體的碰撞範圍:從身體中間往眼睛看,有牆就退回來,才不會看到牆的另一邊
  const own=[b.x,b.y+.07*b.a.size,b.z],G=FP.glide(K,'eye',FP.clear(town,own,eye,.03),b.middle,dt,.3),far=!FP.inside(K,true,true);cam.position.set(...(K.slide?FP.clear(town,own,G,.04):G));body.layers.set(far?0:1);
  K.fov=damp(K.fov,72+(calm?6:24)*smooth(9,32,sp),5,dt);const nr=FP.near(town,[cam.position.x,cam.position.y,cam.position.z],E.people,.12);if(abs(cam.fov-K.fov)>.02||abs(cam.near-nr)>.001){cam.fov=K.fov;cam.near=nr;cam.updateProjectionMatrix()}
  cam.updateMatrixWorld();
  // 自己的喙和翅膀:把整隻鳥接在鏡頭後面,頭對齊視線(鏡頭還在滑進來的時候先照原本的樣子畫)
  if(!far){const z=b.a.size;em.fromArray(rig.world[rig.id.Head]);em.multiply(m4.makeTranslation(...EYE)).invert();body.matrix.copy(cam.matrixWorld).multiply(m4.makeScale(z,z,z)).multiply(em);body.matrixWorldNeedsUpdate=true}
  view.x=b.x+d[0]*26;view.z=b.z+d[2]*26;view.dist=40;return 66
 }
 function self(){ // 第二次繪圖:只畫自己,用很近的裁切距離
  near2.fov=68;near2.aspect=cam.aspect;near2.near=.041*bird.a.size; /* 切掉眼珠,只留喙 */near2.updateProjectionMatrix();near2.matrixWorld.copy(cam.matrixWorld);near2.matrixWorldInverse.copy(cam.matrixWorldInverse);
  const a=gl.autoClear,u=scene.autoUpdate;gl.autoClear=false;scene.autoUpdate=false;gl.clearDepth();gl.render(scene,near2);gl.autoClear=a;scene.autoUpdate=u
 }
 // 鏡頭不會掉到水面下
 function camera(dt){const r=camera_(dt),L=town.level(cam.position.x,cam.position.z)+(role==='bird'?.05:.09);if(L>-1e6&&cam.position.y<L&&cam.position.y>L-3.5){cam.position.y=L;cam.updateMatrixWorld()}return r}
 function camera_(dt){
  if(role==='cat')return player.camera(dt,cam,zoom,view);if(role==='eagle')return eagle.camera(dt,cam,zoom,view,calm);if(role==='bear')return ursa.camera(dt,cam,zoom,view,calm);
  if(F.on)return eyes(dt);
  const b=bird,sp=b.speed,fast=smooth(7,33,sp),air=b.flying||b.state==='Tumble';K.t+=dt;
  K.yaw+=wrap(b.aimYaw-K.yaw)*(1-Math.exp(-20*dt));K.pit=damp(K.pit,b.limp?clamp(b.aimPitch,-.62,-.3):b.aimPitch,b.limp||K.soft>0?5:20,dt);K.soft=b.limp?.8:max(0,(K.soft||0)-dt);
  if(dt>0)K.acc=damp(K.acc,(sp-K.v)/dt,6,dt);K.v=sp;
  const s=.6+.4*b.a.scale;K.dist=damp(K.dist,(b.limp?.78:air?1.5+.008*sp+clamp(K.acc*.014,-.25,.4):1.05)*s,air?3.2:2.6,dt);
  const c=V.sub(b.middle,[0,b.heave*.85,0]);if(!K.f||hypot(...V.sub(c,K.f))>4)K.f=[...c];const ff=b.flying?1:0;K.f=K.f.map((v,i)=>damp(v+b.v[i]*dt*ff,c[i],b.flying?16:11,dt));
  const d=dirOf(K.yaw,K.pit),rt=[-cos(K.yaw),0,-sin(K.yaw)],up=V.cross(rt,d),dist=K.dist*zoom;
  let off=V.add(V.scale(d,-dist),V.scale(up,dist*.17)),L=hypot(...off),u=V.scale(off,1/L);
  const h=town.ray(K.f,u,L+.12,false),seen=h?max(.16,h.t-.1):L;K.open=seen<K.open?damp(K.open,seen,30,dt):damp(K.open,seen,3.5,dt);if(!h&&K.open>L*.97)K.open=L;off=V.scale(u,min(L,K.open));
  K.kick=damp(K.kick,0,5,dt);const j=calm?0:(smooth(24,40,sp)*.004+b.near*smooth(13,26,sp)*.003)*dist+K.kick*.09,n=(a,q)=>sin(K.t*a+q)*sin(K.t*a*.37+q*2);
  const eye=V.add(K.f,off);eye[0]+=j*n(33,1);eye[1]+=j*n(39,2);eye[2]+=j*n(29,3);for(let i=0;i<3;i++){const q=town.contact(...eye,.2,false);if(!q||q[4]&&sp>12)break;for(let a=0;a<3;a++)eye[a]+=q[a]*q[3]}const fl=town.floor(eye[0],eye[2],eye[1]+.05);eye[1]=max(eye[1],fl.y+.09);
  K.lean=damp(K.lean,b.air&&!calm?b.bank*.3:0,5,dt);K.fov=damp(K.fov,60+(calm?6:23)*fast+(air?4:0),4.5,dt);
  const at=FP.glide(K,'back',eye,b.middle,dt,.3);cam.position.set(...at);cam.up.set(0,1,0);cam.lookAt(at[0]+d[0],at[1]+d[1],at[2]+d[2]);cam.rotateZ(-K.lean);
  const nr=air?.09:.05;if(abs(cam.fov-K.fov)>.02||abs(cam.near-nr)>.01){cam.fov=K.fov;cam.near=nr;cam.updateProjectionMatrix()}
  view.x=b.x+d[0]*26;view.z=b.z+d[2]*26;view.dist=40;return 66
 }

 /* ---- 每一格 ---- */
 function pick(){ // 準星附近可以停的地方
  const d=dirOf(bird.aimYaw,bird.aimPitch),o=[cam.position.x,cam.position.y,cam.position.z],c=bird.middle;let best=null,sc=.3;
  for(const r of[6,16])for(const p of S.nearPerches(c[0]+d[0]*r,c[1]+d[1]*r,c[2]+d[2]*r,r*.62)){if(p===bird.held)continue;const q=V.sub([p.x,p.y,p.z],o),l=hypot(...q),t=V.dot(q,d)/l;if(t<.8)continue;const s=Math.acos(min(1,t))+l*.004+(p.open?0:.05);if(s<sc){sc=s;best=p}}
  const h=town.ray(o,d,38,false);if(sc>.09&&h&&h.n[1]>.74&&h.p[1]>-1){const f=town.floor(h.p[0],h.p[2],h.p[1]+.05);return bird.surface(h.p[0],f.y,h.p[2],f.car)}return best
 }
 // 依照鳥的位置、姿勢擺好模型和腳下的影子
 function place(b,{body,blob},own){
  const a=b.a,ce=a.center,shake=b.shake>0?sin(b.shake*52)*.2*clamp(b.shake*3):0,N=b.floorN,tilt=b.ground||b.state==='LaunchReady'?M.mul(M.rot(0,atan2(N[2],N[1])),M.rot(2,-atan2(N[0],N[1]))):M.from();
  const turn=b.limp?M.from(undefined,b.q):M.mul(tilt,M.mul(M.rot(1,-b.yaw),M.mul(M.rot(2,b.bank+shake),M.rot(0,-b.pitch*.9)))),abt=b.ground?[0,0,0]:[0,ce,0];
  let mm=M.mul(M.mul(M.from(V.add([b.x,b.y-b.squat*.02,b.z],abt)),turn),M.from(V.scale(abt,-1),undefined,[a.size,a.size,a.size]));const sq=b.squash;if(abs(sq)>.004){const n=b.squashN,k=-sq,w=sq*.45,S=new Float32Array(16);for(let i=0;i<3;i++)for(let j=0;j<3;j++)S[i*4+j]=(i===j?1+w:0)+n[i]*n[j]*(k-w);S[15]=1;const o=b.middle;mm=M.mul(M.mul(M.mul(M.from(o),S),M.from(V.scale(o,-1))),mm)}body.matrix.fromArray(mm);body.matrixWorldNeedsUpdate=true;
  const f=b.held?town.floor(b.x,b.z,b.y-.2):{y:b.floorY},h=b.y-f.y;blob.visible=h<7;blob.position.set(b.x,f.y+.012,b.z);const w=a.size*(.34+min(.5,h*.12));blob.scale.set(w,1,w);blob.material.opacity=.4*clamp(1-h/7)*(own&&F.on?clamp(h/.6-.25):1);return mm
 }
 let asked=false;function update(dt){
  if(!active)return;
  if(!asked&&E.pets?.()){asked=true;E.pets().ready.then(()=>{const w=save('sparrow-role');if(role==='bird'&&!start.done&&w==='cat')become('cat');eagle?.load().then(()=>{if(role==='bird'&&!start.done&&w==='eagle')become('eagle');gl.compile(scene,cam)}).catch(e=>console.error('老鷹沒有載入',e)).then(()=>ursa?.load()).then(()=>{if(role==='bird'&&!start.done&&w==='bear')become('bear');gl.compile(scene,cam)}).catch(e=>console.error('棕熊沒有載入',e))})} // 記得上次選的角色
  if(running){
   if(free&&document.pointerLockElement!==el){const q=v=>Math.sign(v)*max(0,abs(v)-.06)**1.5;bird.aimYaw+=q(mx)*3.1*dt;bird.aimPitch=clamp(damp(bird.aimPitch,-my*1.15,5,dt),-1.35,1.25)}
   if(role==='cat')player.update(dt,keys);else if(role==='eagle')eagle.update(dt,{...keys,fire:M1.has(0)&&eagle.mode!=='ground',s:keys.s||M1.has(2)});else if(role==='bear')ursa.update(dt,M1.has(2)?{...keys,bite:1}:keys);else{
   const k={...keys};if(M1.has(0)&&!bird.ground)k.w=1;if(M1.has(2))k.s=1;
   if(k.shift&&!k.s&&!wasBoost&&bird.air&&!bird.approach)sound.event('boost',1,0,bird);wasBoost=!!k.shift;
   const n=Math.ceil(dt*120-1e-6);for(let i=0;i<n;i++)bird.tick(dt/n,k); // dt 是 0 的時候不能算,不然速度會變成無效數字
   if(net)net.collide();}
   for(const[a,p,s]of bird.events){fx.event(a,p,bird);sound.event(a,p,s,bird);if(a==='crash'||a==='bump'&&p>.4)K.kick=max(K.kick,p)}bird.events.length=0;fx.step(dt,bird);poo?.update(dt);bird.tailUp=damp(bird.tailUp||0,0,5,dt);if(eagle)eagle.tailUp=damp(eagle.tailUp||0,0,4,dt);
   if((scan-=dt)<0){scan=.12;target=role==='eagle'?(eagle.mode==='air'&&!eagle.goal?eagle.quarry?.(cam)||eagle.pick(cam):null):bird.air&&!bird.approach&&bird.speed<15?pick():null}
  }
  net?.update(dt);water?.update(running?dt:0);
  sound.update(role==='eagle'?eagle.ear:role==='bear'?ursa.ear:bird,mouth.state==='on'&&!net?.room,!running);
  if(role==='cat'){mouth.sample(dt,0);if(!running)player.pose(dt);return}
  if(role==='eagle'){mouth.sample(dt,0);if(!running)eagle.pose(0);specks(dt);return}
  if(role==='bear'){mouth.sample(dt,keys.m);if(!running)ursa.pose();return}
  rig.update(bird,running?dt:0,mouth.sample(dt,keys.m));
  const b=bird,mm=drawn=place(b,me,true);body.visible=!b.jaws;if(b.jaws)blob.visible=false;
  fx.tips(b,['left','right'].map(k=>M.point(M.mul(mm,rig.world[rig.id[rig.map[k][2]]]),[0,.17,0]).slice(0,3)),dt);
 }
 /* 誰在水邊、水裡(town/water.js 用來推水波、濺水花)。自己、朋友、熊、泡在水裡的人和手腳、站在淺水的路人 */
 if(window.TownWade)window.TownWade.S=S;const water=window.TownWater?window.TownWater({THREE,gl,U:window.TownLook?.U,town,fx,sound,bird,ear:()=>active?[bird.x,bird.y,bird.z]:cam.position.toArray(),bodies(){
  const o=[],e=active?[bird.x,bird.y,bird.z]:cam.position.toArray(),far=(x,z,R=45)=>abs(x-e[0])>R||abs(z-e[2])>R,K={bird:[.055,.1,.22],cat:[.15,.3,.8],eagle:[.32,.5,1.1],bear:[.55,1.15,3]},add=(id,k,p,fly)=>{const[r,h,m]=K[k];o.push({id,x:p[0],y:p[1],z:p[2],r,h,m,fly})};
  if(active){if(role==='bird')add('me','bird',[bird.x,bird.y-(bird.afloat?.03:0),bird.z],bird.flying);else if(role==='cat')add('me','cat',player.limp?add3(player.limp.c,-.14):player.p);else if(role==='eagle')add('me','eagle',eagle.limp?add3(eagle.limp.c,-.2):eagle.p,eagle.flying);else if(ursa?.bear)add('me','bear',ursa.bear.limp?add3(ursa.bear.limp.c,-.5):ursa.bear.p)}
  if(net)for(const m of net.mates.values())if(m.seen&&!m.p.idle&&!far(m.p.x,m.p.z))add('m'+m.id,m.isBear?'bear':m.isCat?'cat':m.isEagle?'eagle':'bird',[m.p.x,m.p.y-(m.isBear?.8:m.isEagle?.4:m.isCat?.12:.03),m.p.z],!m.isCat&&!m.isBear);
  const P=E.people;if(P)for(const p of P.folk){if(p.st==='in'||far(p.x,p.z,40))continue;const D=p.r?.doll;if(D){if(town.waterline(D.c[0],D.c[2])>-1e6)o.push({id:'d'+p.fi,x:D.c[0],y:D.c[1]-.16,z:D.c[2],r:.3,h:.35,m:1.7})}else if(p.z>town.shore+36){const y=S.sand(p.x,p.z);if(y<S.WATER.sea+.2)o.push({id:'p'+p.fi,x:p.x,y,z:p.z,r:.17,h:1.7,m:.8})}}
  for(const c of E.pets?.()?.list||[])if(c.raft&&!c.player&&!c.away&&!far(c.x,c.z))add('c'+c.id,'cat',[c.x,c.y,c.z]);
  for(const b of harm?.limbs?.bits||[]){const q=b.X[0];if(!far(q[0],q[2],30)&&town.waterline(q[0],q[2])>-1e6)o.push({id:b,x:q[0],y:q[1]-.06,z:q[2],r:.12,h:.2,m:.5})}
  return o}}):null,add3=(p,y)=>[p[0],p[1]+y,p[2]];
 function wind(dt){ water?.draw(dt,active?[bird.x,0,bird.z]:[cam.position.x,0,cam.position.z]); // 畫面定案後再擺風絲和碎片
  const s=soar(),k=calm?0:clamp((s-12)/20),fv=soarV();lines.visible=k>.01&&E.level()<4;
  if(lines.visible){const p=cam.position,L=.018+.02*k,w=[30,15,30],q=[p.x,p.y,p.z];for(let i=0;i<LN;i++){for(let j=0;j<3;j++){const b=q[j]-w[j]/2,x=b+(((seeds[i][j]-b)%w[j])+w[j])%w[j];lp[i*6+j]=x;lp[i*6+3+j]=x-fv[j]*L}}lg.attributes.position.needsUpdate=true;lines.material.opacity=.42*k}
  fx.draw(cam)
 }
 function post(){if(active&&role==='bird'&&F.on&&body.layers.mask===2)self();if(active)window.FirstPerson.draw(gl,scene,cam)}

 // 上升氣流裡往上飄的細塵,讓你看得出來哪裡有風可以爬升(只有老鷹看得到)
 const SN=240,sg=new THREE.BufferGeometry(),sp=new Float32Array(SN*3),SD=Array.from({length:SN},()=>[Math.random(),Math.random()*TAU,Math.random()]);sg.setAttribute('position',new THREE.BufferAttribute(sp,3).setUsage(THREE.DynamicDrawUsage));
 const dust=new THREE.Points(sg,new THREE.PointsMaterial({color:0xfff6da,size:.34,transparent:true,opacity:0,depthWrite:false,sizeAttenuation:true}));dust.frustumCulled=false;dust.visible=false;group.add(dust);
 function specks(){const T=eagle.sky.thermals,p=eagle.p;let t=null,d=230;for(const q of T){const l=hypot(q.x-p[0],q.z-p[2]);if(l<d){d=l;t=q}}const a=t?eagle.sky.sun*smooth(230,150,d)*.62:0;dust.visible=a>.02;if(!dust.visible)return;const b=eagle.sky.base,c=eagle.sky.t;for(let i=0;i<SN;i++){const[u,v,w]=SD[i],y=4+((u*t.top+c*t.w*(.6+.4*w))%t.top),r=t.r*(.15+.8*sqrt(w)),q=v+c*(.1+.12*u);sp[i*3]=t.x+sin(q)*r+b[0]*y*.12;sp[i*3+1]=y;sp[i*3+2]=t.z+cos(q)*r+b[2]*y*.12}sg.attributes.position.needsUpdate=true;dust.material.opacity=a}
 let ht=0,showF=false,ft=0;const put=(i,t)=>{const e=$(i);if(e.textContent!==t)e.textContent=t};
 // 血量條、受傷時畫面變紅、死亡畫面:麻雀和貓共用
 function life(r,hp,b){put('hp',String(Math.ceil(hp)));$('hbar').style.transform=`scaleX(${r.toFixed(3)})`;$('hbar').style.background=r<.3?'#ff5a45':r<.6?'#ffc04a':'#7be08a';$('red').style.opacity=(b.flash*.75+(r<.3&&!b.dead?.16+.08*sin(performance.now()/200):0)).toFixed(2);
  if(b.dead&&b.deadT>1.4&&!over){over=true;$('dead').hidden=false;put('deadH',WHO[role]+'死了');put('deadT',String(b.why||'').replace(/(打|踢)中(鼻子)?$/,'$1死了'))}if(b.dead)document.body.classList.add('gone')}
 // 左上角的小地圖、時間、天氣(town/map.js)
 const chart=window.TownMap&&E.weather?.()?window.TownMap({S,$,put,cam,weather:E.weather(),night:E.night,me:()=>role==='cat'?{x:player.p[0],y:0,z:player.p[2],a:player.a,v:hypot(...player.v||[0])}:role==='eagle'?{x:eagle.p[0],y:eagle.flying?eagle.high||0:0,z:eagle.p[2],a:eagle.a,v:hypot(...eagle.v)}:role==='bear'?{x:ursa.bear.x,y:0,z:ursa.bear.z,a:ursa.bear.a,v:ursa.bear.v}:{x:bird.x,y:bird.flying?bird.alt:0,z:bird.z,a:-bird.yaw,v:bird.speed},
  mates:()=>net?[...net.mates.values()].filter(m=>m.seen).map(m=>({name:m.name,x:m.p.x,z:m.p.z,a:m.isCat?m.cat?.body.a??0:m.isBear?m.bear?.a??0:m.isEagle?atan2(m.p.v[0],m.p.v[2]):-m.p.yaw})):[],bears:()=>(bears?.wild||[]).map(w=>w.now).filter(b=>b&&!b.dead),foes:()=>{const k='p'+(sync?.me||''),o=[];for(const p of E.people?.busy||[])if(p.r?.by===k&&(p.r.kind==='fight'||p.r.kind==='throw'))o.push(p);return o}}):null;
 function hud(dt){
  chart?.update(dt);
  net?.tags(dt);if(showF&&(ft-=dt)<0){ft=.5;const[q,l,m]=E.fps();put('fps',`${q} FPS　畫質 ${l} / ${m}`)}
  if(role==='cat'){const p=player,h=p.height();put('kmh',String(Math.round(bird.speed*3.6)));put('alt',h<10?h.toFixed(1):String(Math.round(h)));$('kbar').style.transform=`scaleX(${clamp(p.speed/13.9).toFixed(3)})`;$('say').hidden=!(bird.ttl>0&&bird.notice);if(bird.ttl>0){bird.ttl-=dt;put('say',bird.notice)}life(p.hp/100,p.hp,p);$('mark').hidden=true;put('tip',p.tip());put('mic',mouth.state==='on'?'麥克風開':'');return}
  if(role==='eagle'){const p=eagle,f=p.f,h=p.flying||p.limp?max(0,p.high||0):0,v=p.flying?f.air:hypot(...p.v);put('kmh',String(Math.round((p.flying?v:p.speed)*3.6)));put('alt',h<10?h.toFixed(1):String(Math.round(h)));$('kbar').style.transform=`scaleX(${clamp(v/42).toFixed(3)})`;$('say').hidden=!(bird.ttl>0&&bird.notice);if(bird.ttl>0){bird.ttl-=dt;put('say',bird.notice)}life(p.hp/p.s.hp,p.hp,p);
   const st=f.stamina,w=p.flying&&p.mode!=='land'?f.wing.map(q=>clamp(q.ext)):[0,0],up=p.flying?p.v[1]:0,lift=p.flying&&f.wind?f.wind[1]:0;$('ebar').style.transform=`scaleX(${st.toFixed(3)})`;$('ebar').style.background=st<.15?'#ff5a45':st<.4?'#ffc04a':'#8fd3ff';$('wL').style.transform=`scaleX(${w[0].toFixed(2)})`;$('wR').style.transform=`scaleX(${w[1].toFixed(2)})`;put('vs',(up>=.05?'↑ ':up<=-.05?'↓ ':'')+abs(up).toFixed(1));put('eSay',p.flying&&f.stall>.4?'失速':lift>.8?'上升氣流':'');$('eSay').classList.toggle('bad',p.flying&&f.stall>.4);
   put('tip',p.tip());put('mic',mouth.state==='on'?'麥克風開':'');mark(p.goal||target,!!p.goal);return}
  if(role==='bear'){const p=ursa,b=p.bear,st=b.stamina,A=b.act;put('kmh',String(Math.round(hypot(p.v[0],p.v[2])*3.6)));put('alt','0.0');$('kbar').style.transform=`scaleX(${clamp(p.speed/6.32).toFixed(3)})`;$('say').hidden=!(bird.ttl>0&&bird.notice);if(bird.ttl>0){bird.ttl-=dt;put('say',bird.notice)}life(p.hp/p.max,p.hp,b);
   $('bbar').style.transform=`scaleX(${st.toFixed(3)})`;$('bbar').style.background=b.blown?'#ff5a45':st<.4?'#ffc04a':'#8fd3ff';put('bSay',b.blown?'喘氣中':b.v>5?'衝鋒':'');put('tip',p.tip());put('mic',mouth.state==='on'?'麥克風開':'');$('mark').hidden=true;return}
  const b=bird,air=b.flying||b.state==='Tumble';put('kmh',String(Math.round(b.speed*3.6)));put('alt',(air?b.alt:0)<10?(air?b.alt:0).toFixed(1):String(Math.round(b.alt)));$('kbar').style.transform=`scaleX(${clamp(b.speed/(b.a.fast*1.02)).toFixed(3)})`;
  $('say').hidden=!(b.ttl>0&&b.notice);if(b.ttl>0)put('say',b.notice);
  life(b.hp/HP,b.hp,b);
  let t='';if(b.ground)t='Space 起飛　WASD 跳動　E 啄';else if(b.state==='LaunchReady')t='蹲低、拍翼…';else if(b.dead)t='';else if(b.state==='Tumble')t=b.alt>.4?'W 穩住':'';else if(b.state==='GetUp')t='';else if(b.approach)t='W 取消降落';else if(b.stall)t='按 W 拍翅';else if(b.air&&(ht+=dt)<16)t='W 拍翅前進　Shift 加速　S 停在空中　Space 降落　V 切換視角';put('tip',t);
  put('mic',mouth.state==='on'?'麥克風開':'');mark(b.approach?b.spot:target,b.approach)}
 function mark(s,going){const m=$('mark');
  if(s&&running){v3.set(s.x,s.y+.03,s.z).project(cam);const on=v3.z<1&&abs(v3.x)<1&&abs(v3.y)<1;m.hidden=!on;if(on){m.style.transform=`translate(${((v3.x+1)/2*innerWidth).toFixed(1)}px,${((1-v3.y)/2*innerHeight).toFixed(1)}px)`;put('markT',going?'':(s.name||s.on))}}else m.hidden=true
 }
 function enter(){active=true;pooNote();group.visible=true;document.body.classList.add('bird');clear();if(!running){$('go').hidden=false;$('fly').hidden=true}snap();el.style.cursor='none'}
 function leave(){active=false;player?.me?.set(0);eagle?.me?.set(0);ursa?.me?.set(0);dust.visible=false;running=false;group.visible=false;document.body.classList.remove('bird');$('go').hidden=true;$('fly').hidden=true;$('mark').hidden=true;$('dead').hidden=true;$('red').style.opacity=0;document.body.classList.remove('gone');if(gone())again();clear();mouth.stop();sound.update(bird,true,true);net?.hide();document.exitPointerLock?.();el.style.cursor='';if(start.done){$('goT').textContent='暫停中';$('goB').textContent='點一下繼續'}cam.fov=46;cam.updateProjectionMatrix();view.G.x=bird.x;view.G.z=bird.z}
 // 連線模組在另一個檔案;沒有開房間就完全不會動到
 const sync=window.TownSync&&E.people?window.TownSync({bears:()=>bears,harm:()=>harm,S,people:E.people,flock,pets:()=>E.pets?.(),net:()=>net,player:()=>player}):null;
 net=window.BirdNet?window.BirdNet({ursa:()=>ursa,bears:()=>bears,hitMe:o=>hitMe(o),sync,crash,harm,people:E.people,flock,cats:()=>E.pets?.()?.list||[],warn,easy,poo,prints,jaws,eaten,player,eagle,role:()=>role,kit:()=>E.pets?.()?.kit(),mouth,mic,envelope:mouthEnvelope,D,S,bird,town,fx,sound,cam,group,figure,place,HP,Bird,Rig,RAG,Q,V,fromBase64,clamp,mix,wrap,damp,$,save,put,calm,state:()=>({active,running,started:!!start.done}),note}):null;
 if(player)player.harm=harm;if(eagle)Object.assign(eagle,{harm,flock,net,sync,sunny:()=>E.weather?.()?.sunny()??1});
 /* ---- 棕熊 ---- 小鎮的熊、我的熊、朋友的熊用同一套判定(bear/world.js) */
 // 我現在是什麼、在哪裡(給熊的感覺和攻擊判定用)
 const selfAt=()=>{if(!active||!running||gone())return null;if(role==='bear')return{kind:'bear',ref:ursa.bear};if(role==='cat'){const p=player.p;return player.mode==='hold'?null:{kind:'cat2',x:p[0],y:p[1]+.2,z:p[2],a:player.a,l:.17,r:.12,m:4.2,speed:hypot(...bird.v)}}if(role==='eagle'){const p=eagle.mid||eagle.p;return{kind:'eagle',x:p[0],y:p[1],z:p[2],a:eagle.a,l:.2,r:.2,m:4.5,speed:hypot(...eagle.v)}}const c=bird.middle;return{kind:'bird',x:c[0],y:c[1],z:c[2],a:-bird.yaw,l:.03,r:.05,m:.028,speed:bird.speed}};
 const others=()=>net?[...net.mates.values()].filter(m=>m.seen&&!m.p.dead&&!m.p.idle).map(m=>m.isBear?{kind:'bear',id:m.id}:{kind:m.isCat?'cat2':m.isEagle?'eagle':'bird',id:m.id,x:m.p.x,y:m.p.y+(m.isEagle?0:m.isCat?.08:.05),z:m.p.z,a:m.isCat?m.cat.body.a:0,l:m.isCat?.17:m.isEagle?.2:.03,r:m.isCat?.12:m.isEagle?.2:.05,m:m.isCat?4.2:m.isEagle?4.5:.028,speed:m.p.speed}):[];
 // 熊打到我:被推出去、受傷。掙扎的程度看體重
 function hitMe(o){if(!active||!running||gone())return;const v=o.v,n=o.n,spin=[v[2]*1.4,(Math.random()-.5)*5,-v[0]*1.4];
  if(role==='bear'){ursa.bear.pushed(v);ursa.bear.hurt(n,o.why,null,!!o.npc)}else if(role==='cat'){player.letGo();player.v=[...v];player.K.kick=1;if(!player.limp)player.lose(spin);player.flung={t:player.t,why:o.why};player.hurt(n,o.why)}
  else if(role==='eagle'){eagle.v=[...v];if(!eagle.limp)eagle.lose(spin);eagle.why=o.why;eagle.hurt(n,o.why)}else{bird.v=[...v];bird.loose(v,spin);bird.flung={t:bird.clock,why:o.why};bird.hurt(n,o.why)}
  if(!gone())bird.say(o.why+'！',1.8);bird.flash=max(bird.flash||0,.4)}
 // 被路人打:不一定會倒,倒在地上還是會繼續被打(比較輕)
 let stomp=0,upAt=-9;function beaten(o){if(!active||!running||gone())return;const X=role==='cat'?player:role==='eagle'?eagle:role==='bear'?null:bird,on=role==='cat'&&player.mode==='hold'||role==='eagle'&&eagle.mode==='latch',flat=role==='bird'?bird.state==='Tumble':!!X?.limp,t=S.T.time;
  if(flat)upAt=t; // 剛站起來的一秒多不會馬上又被打倒,才有機會跑掉
  if(!X||!flat&&!o.grab&&(o.n>=X.hp||t-upAt>1.7&&Math.random()<o.down)){hitMe(o);return}
  if(flat){if(t-stomp<.8)return;stomp=t;X.hurt(o.n*.55,o.why)}else{if(on&&o.n>=X.hp){hitMe(o);return}X.hurt(o.n,o.why);if(X.K)X.K.kick=max(X.K.kick||0,.5);if(role==='bird'){bird.v=bird.v.map((q,i)=>q+o.v[i]*.5);bird.flinch[Math.random()<.5?0:1]=1}}
  if(!gone())bird.say(o.why+'！',1.6);bird.flash=max(bird.flash||0,.4)}
 if(window.BEAR?.town&&E.people){
  const lanes=S.edges.map(e=>{const a=e.A,b=e.B,m=.2;return e.k%2?[min(a.x,b.x)-a.hv,max(a.x,b.x)+b.hv,a.z-e.h-m,a.z+e.h+m]:[a.x-e.h-m,a.x+e.h+m,min(a.z,b.z)-a.hh,max(a.z,b.z)+b.hh]}),walk=(x,z)=>!lanes.some(r=>x>r[0]&&x<r[1]&&z>r[2]&&z<r[3])&&!S.solids.some(b=>x>b.x0-.15&&x<b.x1+.15&&z>b.z0-.15&&z<b.z1+.15);
  E.people.solid=(x,y,z,r,all)=>{const c=town.contact(x,y,z,r,false);return c&&(all?c[1]<.7:true)?c:null};E.people.crashed=(c,v)=>{fx.burst('dust',[c.x,.25,c.z],8+min(10,v|0),1.4);if(v>2&&hypot(c.x-bird.x,c.z-bird.z)<30)sound.event('step',1,0,{...bird})};const bed=town.wade({draft:99});E.people.land=(x,z)=>{const f=bed.floor(x,z,.9);return f.y<-.3&&z<S.WATER.z0&&!f.depth||f.depth>1.3?null:f.y};E.people.off=(x,z)=>!walk(x,z);
  E.people.way=(x,z,road)=>{if(road?S.solids.some(b=>x>b.x0-.15&&x<b.x1+.15&&z>b.z0-.15&&z<b.z1+.15):!walk(x,z))return false;const f=town.floor(x,z,.75);return!f.water&&(f.y>-.3||z>S.WATER.z0)&&!town.contact(x,f.y+.85,z,.24,false)};
  bears=window.BEAR.town({S,scene,cam,town,people:E.people,fx,sound,cars:crash,harm:()=>harm,cats:()=>town1(),ear:()=>active?[bird.x,bird.y,bird.z]:cam.position.toArray(),me:selfAt,mates:others,mateBears:()=>net?[...net.mates.values()].filter(m=>m.isBear&&m.seen&&m.bear&&!m.p.idle).map(m=>m.bear):[],mine:()=>role==='bear'&&ursa?.on?ursa.bear:null,hitMe,tell:(d,id)=>net?.tell(d,id),lead:()=>sync?.lead,boss:()=>!sync?.follow,time:()=>sync.time(),note:(t,s)=>bird.say(t,s||1.8),allowed:walk});
  ursa=new window.BEAR.Player({people:()=>E.people,bird,town,scene,game:bears.game,body:bears.body,note:(t,s)=>bird.say(t,s||1.8),ref:()=>'p'+(sync?.me||''),voice:()=>mouth.level});bears.ready.catch(e=>console.error('棕熊沒有載入',e))}
 function birds(dt){crash?.keep();if(!active)net?.watch(dt);if(!flock)return;flock.update(dt);const H=[];for(const c of[...town1(),...mateCats()])if(c.prey&&c.group.visible){const h=window.PET.preyAt(c);if(h)H.push({...h,s:c.prey.s,k:c.prey.kind})}for(const h of eagle?.held_?.()||[])H.push(h);if(net)for(const m of net.mates.values())if(m.isEagle&&m.seen&&m.prey)H.push(m.prey);flock.draw(cam,H);harm?.update(dt);harm?.paint(cam,dt);bears?.update(dt)}
  /* ---- 給 town/people.js 用的:誰在哪裡 ---- */
 const near1={me:()=>'p'+(sync?.me||''),mine:()=>role==='cat'?player.cat:null,cats,boss:()=>!sync?.follow,tell:d=>net?.tell(d),before:()=>net?.before(),
  thing:k=>typeof k!=='string'?null:k[0]==='n'?E.pets?.()?.list[+k.slice(1)]||null:k==='p'+sync?.me?(role==='cat'?player.cat:null):(m=>m?.isCat&&m.cat?asCat(m):null)(mateOf(k)),
  bears:()=>bears?.bears()||[],
  // 自己的身體在哪裡、多大(動態模糊用:自己跟著鏡頭走,不能糊掉)。第一人稱時身體另外畫,不用管
  body(){if(!active||(role==='bird'?F.on:role==='cat'?player.fp:role==='eagle'?eagle.fp:ursa?.fp))return null;if(role==='bird')return{p:[...bird.middle],r:.22,foot:bird.y+.006};if(role==='cat')return{p:[player.show[0],player.show[1]+.16,player.show[2]],r:.55,foot:player.mode==='ground'?player.show[1]+.02:-99};if(role==='eagle'){const p=eagle.showP||eagle.p;return{p:[p[0],p[1]+.2,p[2]],r:1.35,foot:eagle.flying?-99:p[1]+.02}}const p=ursa.bear.show||ursa.bear.p;return{p:[p[0],p[1]+.75,p[2]],r:1.5,foot:p[1]+.05}},
  where:k=>k?.[0]==='b'?(w=>w&&[w.x,w.y+.4,w.z])(bears?.wild[+k.slice(1)]?.now):k==='p'+(sync?.me||'')?[bird.x,bird.y,bird.z]:(m=>m?.seen?[m.p.x,m.p.y,m.p.z]:null)(mateOf(k)),
  // 攻擊的人是誰、在哪裡;反擊打到了怎麼辦(只有自己的電腦決定自己有沒有受傷)
  foe(k){if(typeof k!=='string')return null;const B=(b,hp)=>{const p=b.motion?.body?.gp[4]?b.mouth():[b.x,b.y+1,b.z],f=b.facing;return{kind:'bear',p,v:f.map(q=>q*b.v),r:.4,mood:b.mood||0,ref:k,hp,pts:[[p,.3,true],[[b.x+f[0]*.25,b.y+.75,b.z+f[2]*.25],.42],[[b.x-f[0]*.5,b.y+.72,b.z-f[2]*.5],.42]]}};if(k[0]==='b'){const w=bears?.wild[+k.slice(1)],q=w?.now;return q&&!q.dead?B(q,clamp((w.bear?.hp??260)/260)):null}
   if(k==='p'+(sync?.me||'')){if(!active||!running||gone())return null;if(role==='bear'){const b=ursa.bear;return b.dead?null:B(b,b.hp/ursa.max)}if(role==='cat')return{kind:'cat',p:[player.p[0],player.p[1]+.16,player.p[2]],v:[...bird.v],r:.2,mood:0,ref:k,hp:player.hp/100};if(role==='eagle'){const q=eagle.mid||eagle.p;return{kind:'eagle',p:[...q],v:[...eagle.v],r:.34,mood:0,ref:k,hp:eagle.hp/eagle.s.hp}}return{kind:'bird',p:[...bird.middle],v:[...bird.v],r:.09,mood:0,ref:k,hp:bird.hp/HP}}
   const m=mateOf(k);if(!m?.seen||m.p.dead||m.p.idle)return null;const b=m.isBear&&m.bear;return b?B(b,m.p.life??1):{hp:m.p.life??1,kind:m.isCat?'cat':m.isEagle?'eagle':'bird',p:[m.p.x,m.p.y+(m.isCat?.05:.04),m.p.z],v:m.p.v||[0,0,0],r:m.isCat?.2:m.isEagle?.34:.09,mood:0,ref:k}},
  // 打架的對象是不是死了(路人才會歡呼);武器打中時掉毛、噴血
  slain:k=>k==='p'+(sync?.me||'')?active&&gone():k?.[0]==='b'?!!bears?.wild[+k.slice(1)]?.now?.dead:!!mateOf(k)?.p.dead,
  whack(at,kind,n){fx.burst(kind==='bear'||kind==='cat'?'fur':'feather',at,3+Math.round(n*.22),1.5);if(n>12&&kind!=='bird')fx.burst('blood',at,2+Math.round(n*.1),1.2)},
  struck(k,o){if(k==='p'+(sync?.me||'')){if(role==='bear'&&ursa?.bear.grip&&Math.random()<o.let){ursa.bear.unhand();bird.say('他掙脫了，你鬆口了',1.8)}if(o.npc){beaten(o);return}if(role==='cat'&&(player.mode==='hold'||player.limp)||role==='eagle'&&(eagle.limp||eagle.mode==='latch')||role==='bird'&&bird.state==='Tumble')return;hitMe(o)} // 已經倒地就不再打
  else if(k?.[0]==='b'&&!sync?.follow){const w=bears?.wild[+k.slice(1)];if(!w||w.follow)return;w.bear.hurt(o.n*(o.npc?.7:1),o.why,o.by,!!o.npc);w.mind.hurt(o.by,o.n);if(w.bear.grip&&Math.random()<o.let*2)w.bear.unhand()}},
  birds(){const o=[],ref='p'+(sync?.me||'');if(active&&running){if(role==='bird'&&!bird.dead)o.push({ref,x:bird.x,y:bird.y,z:bird.z,speed:bird.speed,near:.55});else if(role==='eagle'&&eagle.flying)o.push({ref,x:eagle.p[0],y:eagle.p[1]+.3,z:eagle.p[2],speed:hypot(...eagle.v),near:1.5,big:true})}
   if(net)for(const m of net.mates.values())if(m.seen&&!m.isCat&&!m.isBear&&!m.p.dead&&!m.p.idle)o.push({ref:'p'+m.key,x:m.p.x,y:m.p.y-(m.isEagle?.1:0),z:m.p.z,speed:m.p.speed,near:m.isEagle?1.5:.55,big:!!m.isEagle});return o}};
 return{chart,harm,water,people:E.people,sync,seen:near1,flock,birds,easy,nab,warn,snatch,poo,prints,relieve,net,bird,town,rig,fx,sound,mouth,mic,player,eagle,get ursa(){return ursa},get bears(){return bears},hitMe,den,become,high,pick:()=>target,idle:dt=>player?.on&&player.pose(dt),get role(){return role},enter,leave,update,camera,wind,post,hud,start,pause,keys,K,F,setView,snap,get active(){return active},get running(){return running},set running(v){running=v}}
};
})();
