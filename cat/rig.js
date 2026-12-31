/* 四足動物 1/4:模型與骨架。
   讀標準 glTF 2.0(GLB),骨頭數量、貼圖、動畫數量都不寫死;和鳥的載入器(bird/bird.js)完全分開,鳥的骨架設定不會套到這裡。
   Model = 一份模型資料(同品種共用);Body = 一隻動物自己的姿勢和畫面物件。 */
(function(){'use strict';
const PET=window.PET=window.PET||{};
const {sin,cos,sqrt,hypot,atan2,abs,min,max,PI,exp}=Math;
const clamp=(v,a=0,b=1)=>v<a?a:v>b?b:v,mix=(a,b,t)=>a+(b-a)*t,smooth=(a,b,x)=>{const v=clamp((x-a)/(b-a));return v*v*(3-2*v)},wrap=a=>atan2(sin(a),cos(a)),damp=(a,b,k,dt)=>mix(a,b,1-exp(-k*dt));
/* ---- 四元數,都是 [x,y,z,w] ---- */
const Q={
 mul(a,b){const[x,y,z,w]=a,[e,f,g,h]=b;return[w*e+x*h+y*g-z*f,w*f-x*g+y*h+z*e,w*g+x*f-y*e+z*h,w*h-x*e-y*f-z*g]},
 inv:a=>[-a[0],-a[1],-a[2],a[3]],
 axis(x,y,z,t){const s=sin(t/2);return[x*s,y*s,z*s,cos(t/2)]},
 norm(a){const l=hypot(a[0],a[1],a[2],a[3])||1;return[a[0]/l,a[1]/l,a[2]/l,a[3]/l]},
 rot(q,v){const[x,y,z,w]=q,a=y*v[2]-z*v[1]+w*v[0],b=z*v[0]-x*v[2]+w*v[1],c=x*v[1]-y*v[0]+w*v[2];return[v[0]+2*(y*c-z*b),v[1]+2*(z*a-x*c),v[2]+2*(x*b-y*a)]},
 fromTo(a,b){const la=hypot(...a)||1,lb=hypot(...b)||1,d=(a[0]*b[0]+a[1]*b[1]+a[2]*b[2])/(la*lb);if(d<-.9999)return[1,0,0,0];return Q.norm([(a[1]*b[2]-a[2]*b[1])/(la*lb),(a[2]*b[0]-a[0]*b[2])/(la*lb),(a[0]*b[1]-a[1]*b[0])/(la*lb),1+d])},
 slerp(a,b,t){let d=a[0]*b[0]+a[1]*b[1]+a[2]*b[2]+a[3]*b[3];const s=d<0?-1:1;return Q.norm([0,1,2,3].map(i=>a[i]*(1-t)+b[i]*s*t))},
 // 上方是 up、盡量朝向 fwd 的方向
 basis(up,fwd){const l=hypot(...up)||1,y=up.map(v=>v/l),d=fwd[0]*y[0]+fwd[1]*y[1]+fwd[2]*y[2];let z=[fwd[0]-y[0]*d,fwd[1]-y[1]*d,fwd[2]-y[2]*d];let n=hypot(...z);if(n<1e-5){z=abs(y[1])<.9?[-y[0]*y[1],1-y[1]*y[1],-y[2]*y[1]]:[0,0,1];n=hypot(...z)}z=z.map(v=>v/n);const x=[y[1]*z[2]-y[2]*z[1],y[2]*z[0]-y[0]*z[2],y[0]*z[1]-y[1]*z[0]];
  const m00=x[0],m11=y[1],m22=z[2],t=m00+m11+m22;let q;if(t>0){const s=sqrt(t+1)*2;q=[(y[2]-z[1])/s,(z[0]-x[2])/s,(x[1]-y[0])/s,s/4]}else if(m00>m11&&m00>m22){const s=sqrt(1+m00-m11-m22)*2;q=[s/4,(y[0]+x[1])/s,(z[0]+x[2])/s,(y[2]-z[1])/s]}else if(m11>m22){const s=sqrt(1+m11-m00-m22)*2;q=[(y[0]+x[1])/s,s/4,(z[1]+y[2])/s,(z[0]-x[2])/s]}else{const s=sqrt(1+m22-m00-m11)*2;q=[(z[0]+x[2])/s,(z[1]+y[2])/s,s/4,(x[1]-y[0])/s]}return Q.norm(q)},
 part(q,t){const s=q[3]<0?-1:1;return Q.norm([q[0]*t*s,q[1]*t*s,q[2]*t*s,mix(1,q[3]*s,t)])} // 只取這個旋轉的一部分
};
const S=10; // 每根骨頭的姿勢:位移 3、旋轉 4、縮放 3

const WIDTH={SCALAR:1,VEC2:2,VEC3:3,VEC4:4,MAT4:16},KIND={5120:Int8Array,5121:Uint8Array,5122:Int16Array,5123:Uint16Array,5125:Uint32Array,5126:Float32Array},NORM={5120:127,5121:255,5122:32767,5123:65535};
function open(buf){
 const dv=new DataView(buf);if(dv.getUint32(0,true)!==0x46546c67||dv.getUint32(4,true)!==2)throw Error('需要 GLB 2.0');const n=dv.getUint32(12,true),off=n+28,d=JSON.parse(new TextDecoder().decode(new Uint8Array(buf,20,n)));
 // 任何排列方式的 accessor 都讀成連續陣列
 const read=(i,float=false)=>{const a=d.accessors[i],v=d.bufferViews[a.bufferView],K=KIND[a.componentType],w=WIDTH[a.type],at=off+(v.byteOffset||0)+(a.byteOffset||0),step=v.byteStride||w*K.BYTES_PER_ELEMENT;let o;
  if(step===w*K.BYTES_PER_ELEMENT&&at%K.BYTES_PER_ELEMENT===0)o=new K(buf,at,a.count*w);
  else{o=new K(a.count*w);const src=new Uint8Array(buf),dst=new Uint8Array(o.buffer),l=w*K.BYTES_PER_ELEMENT;for(let k=0;k<a.count;k++)dst.set(src.subarray(at+k*step,at+k*step+l),k*l)}
  return float&&a.normalized?Float32Array.from(o,x=>max(-1,x/NORM[a.componentType])):o};
 return{d,off,read}}

class Model{
 constructor(buf,profile){
  this.profile=profile;const{d,off,read}=open(buf);this.data=d;
  /* 骨架:父在前、子在後 */
  const nodes=d.nodes,N=this.N=nodes.length,parent=this.parent=new Int16Array(N).fill(-1);nodes.forEach((q,i)=>(q.children||[]).forEach(k=>parent[k]=i));
  this.names=nodes.map((q,i)=>q.name||'node'+i);this.id={};this.names.forEach((s,i)=>this.id[s]=i);
  this.order=[];const walk=i=>{this.order.push(i);(nodes[i].children||[]).forEach(walk)};nodes.forEach((_,i)=>{if(parent[i]<0)walk(i)});
  this.below=nodes.map((_,i)=>{const o=[],go=k=>(nodes[k].children||[]).forEach(c=>{o.push(c);go(c)});go(i);return o});
  this.bind=new Float32Array(N*S);nodes.forEach((q,i)=>{if(q.matrix)throw Error('骨架節點請用位移/旋轉/縮放');this.bind.set([...(q.translation||[0,0,0]),...(q.rotation||[0,0,0,1]),...(q.scale||[1,1,1])],i*S)});
  const skin=d.skins[0];this.joints=skin.joints;this.inverse=read(skin.inverseBindMatrices);
  /* 網格:可以有多個材質區塊,有沒有貼圖、頂點顏色都可以 */
  this.parts=d.meshes[nodes.find(q=>q.mesh!==undefined&&q.skin!==undefined).mesh].primitives.map(p=>{
   const g=new THREE.BufferGeometry,A=p.attributes,add=(name,key,w)=>{if(A[key]!==undefined)g.setAttribute(name,new THREE.BufferAttribute(read(A[key],true),w))};
   add('position','POSITION',3);add('normal','NORMAL',3);add('uv','TEXCOORD_0',2);
   if(A.COLOR_0!==undefined)add('color','COLOR_0',WIDTH[d.accessors[A.COLOR_0].type]);
   g.setAttribute('skinIndex',new THREE.BufferAttribute(Uint16Array.from(read(A.JOINTS_0)),4));add('skinWeight','WEIGHTS_0',4);if(p.indices!==undefined)g.setIndex(new THREE.BufferAttribute(read(p.indices),1));
   if(!g.attributes.normal)g.computeVertexNormals();g.boundingSphere=new THREE.Sphere(new THREE.Vector3(0,.38,-.1),1.05);
   return{geometry:g,material:this.material(p.material,buf,off,!!g.attributes.color)}});
  /* 動畫:所有關鍵影格照原檔保留(位移、旋轉、縮放都讀) */
  this.clips={};this.clip(d,read,i=>i);
  this.scratch=this.pose()
 }
 clip(d,read,to){
  const N=this.N;for(const a of d.animations){let T=0,frames=0;const touched=new Uint8Array(N);
   const tracks=a.channels.map(c=>{const s=a.samplers[c.sampler],ts=read(s.input),vs=read(s.output,true),path={translation:0,rotation:3,scale:7}[c.target.path],node=to(c.target.node);if(path===undefined)return null;
    touched[node]=1;T=max(T,ts[ts.length-1]);frames=max(frames,ts.length);const n=ts.length-1,even=n>0&&ts.every((x,i)=>abs(x-ts[n]*i/n)<2e-4);return{node,at:node*S+path,w:path===3?4:3,ts,vs,n,even,hold:s.interpolation==='STEP',cubic:s.interpolation==='CUBICSPLINE'}}).filter(Boolean);
   this.clips[a.name]={name:a.name,tracks,duration:T,frames,touched}}}
 /* 追加另一個 GLB 裡的動作:骨頭用名字對應,同名的動作用新的蓋掉。檔案裡有帶骨架權重的話,整隻也改用新的權重(同一個網格、同樣的關節順序)。
    root:有些動作(爬牆)的 Root 已經把身體轉到牆面上;遊戲裡身體貼哪一面牆由物理決定,所以把這個轉向整個抽出來,只轉一次,不會重複轉。 */
 extend(buf,root){const{d,read}=open(buf),old=new Set(Object.keys(this.clips));this.clip(d,read,i=>{const k=this.id[d.nodes[i].name];if(k===undefined)throw Error('骨架對不起來:'+d.nodes[i].name);return k});
  (d.meshes?.[0].primitives||[]).forEach((p,i)=>{const g=this.parts[i].geometry,j=read(p.attributes.JOINTS_0),w=read(p.attributes.WEIGHTS_0,true);if(j.length!==g.attributes.skinIndex.array.length)throw Error('骨架權重的頂點數對不起來');g.setAttribute('skinIndex',new THREE.BufferAttribute(Uint16Array.from(j),4));g.setAttribute('skinWeight',new THREE.BufferAttribute(w,4))});
  const r=this.id[root];for(const n in this.clips){if(old.has(n))continue;const L=this.clips[n].tracks.filter(t=>t.node===r),q=L.find(t=>t.w===4);if(!q)continue;const back=Q.mul(Array.from(this.bind.subarray(r*S+3,r*S+7)),Q.inv(Array.from(q.vs.subarray(0,4))));this.clips[n].turned=back;
   for(const t of L){const v=Float32Array.from(t.vs);for(let i=0;i<v.length;i+=t.w)if(t.w===4)v.set(Q.mul(back,Array.from(v.subarray(i,i+4))),i);else if(t.at===r*S)v.set(Q.rot(back,Array.from(v.subarray(i,i+3))),i);t.vs=v}}
  return this}
 material(i,buf,off,colors){
  const d=this.data,m=d.materials?.[i]||{},p=m.pbrMetallicRoughness||{},c=p.baseColorFactor||[1,1,1,1],o=window.TownLook?window.TownLook.lit({skinning:true,vertexColors:colors,roughness:.74},{FUR:1,MATTE:1}):new THREE.MeshLambertMaterial({skinning:true,vertexColors:colors});o.color.setRGB(...c.slice(0,3).map(x=>x<.0031308?12.92*x:1.055*x**(1/2.4)-.055));
  if(m.doubleSided)o.side=THREE.DoubleSide;if(m.alphaMode==='MASK')o.alphaTest=m.alphaCutoff??.5;if(m.alphaMode==='BLEND')o.transparent=true;
  if(p.baseColorTexture){const t=d.textures[p.baseColorTexture.index],im=d.images[t.source],v=d.bufferViews[im.bufferView],s=d.samplers?.[t.sampler]||{},blob=new Blob([new Uint8Array(buf,off+(v.byteOffset||0),v.byteLength)],{type:im.mimeType}),x=new THREE.Texture;
   x.flipY=false;x.anisotropy=4;x.wrapS=s.wrapS===33071?THREE.ClampToEdgeWrapping:THREE.RepeatWrapping;x.wrapT=s.wrapT===33071?THREE.ClampToEdgeWrapping:THREE.RepeatWrapping;o.map=x;
   this.ready=createImageBitmap(blob,{premultiplyAlpha:'none',colorSpaceConversion:'none'}).then(b=>{x.image=b;x.needsUpdate=true;this.textured=true})}
  return o}
 pose(){return this.bind.slice()}
 /* 取某一刻的姿勢寫進 out。沒有軌道的骨頭:全身動作回到原始姿勢;局部動作(例如只有尾巴)就不碰。 */
 sample(clip,t,out,partial=false){
  if(!partial)out.set(this.bind);
  for(const k of clip.tracks){const{ts,vs,n,w,at}=k;let i,f;
   if(k.even){const x=clamp(t/ts[n])*n;i=min(n-1,x|0);f=x-i}else{let a=0,b=n;while(b-a>1){const m=a+b>>1;ts[m]<=t?a=m:b=m}i=a;f=n?clamp((t-ts[a])/(ts[b]-ts[a]||1)):0}
   if(k.hold)f=0;const st=k.cubic?w*3:w,A=i*st+(k.cubic?w:0),B=min(i+1,n)*st+(k.cubic?w:0);
   if(w===3){for(let j=0;j<3;j++)out[at+j]=vs[A+j]+(vs[B+j]-vs[A+j])*f}
   else{let s=0;for(let j=0;j<4;j++)s+=vs[A+j]*vs[B+j];s=s<0?-1:1;let l=0;for(let j=0;j<4;j++){const v=vs[A+j]+(vs[B+j]*s-vs[A+j])*f;out[at+j]=v;l+=v*v}l=1/sqrt(l||1);for(let j=0;j<4;j++)out[at+j]*=l}}
  return out}
 /* a ← a 和 b 混合。w 是數字,或每根骨頭自己的權重(尾巴由根往尖慢慢跟上就是靠這個)。 */
 blend(a,b,w){const each=typeof w!=='number';for(let i=0;i<this.N;i++){const t=each?w[i]:w;if(t<=0)continue;const o=i*S;if(t>=1){for(let j=0;j<S;j++)a[o+j]=b[o+j];continue}
   for(const j of[0,1,2,7,8,9])a[o+j]+=(b[o+j]-a[o+j])*t;let s=a[o+3]*b[o+3]+a[o+4]*b[o+4]+a[o+5]*b[o+5]+a[o+6]*b[o+6];s=s<0?-1:1;let l=0;for(let j=3;j<7;j++){const v=a[o+j]+(b[o+j]*s-a[o+j])*t;a[o+j]=v;l+=v*v}l=1/sqrt(l||1);for(let j=3;j<7;j++)a[o+j]*=l}return a}
}

/* 一隻動物身體的骨頭在「模型座標」裡的位置 gp、方向 gr。所有程序化修正(看東西、重心、腳、尾巴)都直接改這兩個。 */
class Body{
 constructor(model){
  this.m=model;const N=model.N;this.gp=new Float32Array(N*3);this.gr=new Float32Array(N*4);this.gs=new Float32Array(N*3);
  const J=model.joints.length;let size=max(4,2**Math.ceil(Math.log2(sqrt(J*4))));this.matrices=new Float32Array(size*size*4);
  const tex=new THREE.DataTexture(this.matrices,size,size,THREE.RGBAFormat,THREE.FloatType);
  // 借用 three.js 的 SkinnedMesh(影子、霧、燈光都能用),但骨頭矩陣由這裡自己算,不必建立幾十個 Object3D
  const skeleton={bones:[],boneMatrices:this.matrices,boneTexture:tex,boneTextureSize:size,frame:-1,update(){},computeBoneTexture(){return this},dispose(){tex.dispose()},init(){},calculateInverses(){},pose(){},clone(){return this}};this.skeleton=skeleton;this.tex=tex;
  this.group=new THREE.Group;this.meshes=model.parts.map(p=>{const o=new THREE.SkinnedMesh(p.geometry,p.material);o.bindMode='detached';o.skeleton=skeleton;o.bindMatrix.identity();o.bindMatrixInverse.identity();o.castShadow=o.receiveShadow=true;o.matrixAutoUpdate=false;o.updateMatrixWorld=function(){this.matrixWorld.copy(this.parent.matrixWorld)};this.group.add(o);return o})
 }
 fk(pose){const{order,parent}=this.m,{gp,gr,gs}=this;for(const i of order){const o=i*S,p=parent[i],a=i*3,b=i*4;
   if(p<0){for(let j=0;j<3;j++){gp[a+j]=pose[o+j];gs[a+j]=pose[o+7+j]}for(let j=0;j<4;j++)gr[b+j]=pose[o+3+j];continue}
   const c=p*3,q=p*4,x=gr[q],y=gr[q+1],z=gr[q+2],w=gr[q+3],vx=pose[o]*gs[c],vy=pose[o+1]*gs[c+1],vz=pose[o+2]*gs[c+2],u=y*vz-z*vy+w*vx,v=z*vx-x*vz+w*vy,k=x*vy-y*vx+w*vz;
   gp[a]=gp[c]+vx+2*(y*k-z*v);gp[a+1]=gp[c+1]+vy+2*(z*u-x*k);gp[a+2]=gp[c+2]+vz+2*(x*v-y*u);
   const e=pose[o+3],f=pose[o+4],g=pose[o+5],h=pose[o+6];gr[b]=w*e+x*h+y*g-z*f;gr[b+1]=w*f-x*g+y*h+z*e;gr[b+2]=w*g+x*f-y*e+z*h;gr[b+3]=w*h-x*e-y*f-z*g;for(let j=0;j<3;j++)gs[a+j]=pose[o+7+j]*gs[c+j]}
 }
 pos(i){return[this.gp[i*3],this.gp[i*3+1],this.gp[i*3+2]]}
 rot(i){return[this.gr[i*4],this.gr[i*4+1],this.gr[i*4+2],this.gr[i*4+3]]}
 setPos(i,v){this.gp.set(v,i*3)} setRot(i,q){this.gr.set(q,i*4)}
 // 骨頭 i 連同底下所有骨頭,繞著它自己轉 q(模型座標)
 turn(i,q,pivot=this.pos(i)){for(const k of[i,...this.m.below[i]]){const p=this.pos(k),r=Q.rot(q,[p[0]-pivot[0],p[1]-pivot[1],p[2]-pivot[2]]);this.setPos(k,[r[0]+pivot[0],r[1]+pivot[1],r[2]+pivot[2]]);this.setRot(k,Q.mul(q,this.rot(k)))}}
 shift(i,v){for(const k of[i,...this.m.below[i]])for(let j=0;j<3;j++)this.gp[k*3+j]+=v[j]}
 /* 兩節骨頭的腿:讓 c 關節移到 to,彎曲方向照原本的姿勢,c 以下(腳掌)的方向不變 */
 hinge(a,b,c){const p=this.m.pose();this.fk(p);const A=this.pos(a),B=this.pos(b),C=this.pos(c),u=[B[0]-A[0],B[1]-A[1],B[2]-A[2]],v=[C[0]-B[0],C[1]-B[1],C[2]-B[2]],n=[u[1]*v[2]-u[2]*v[1],u[2]*v[0]-u[0]*v[2],u[0]*v[1]-u[1]*v[0]],l=hypot(...n)||1;return Q.rot(Q.inv(this.rot(a)),n.map(x=>x/l))}
 reach(a,b,c,hinge,to){
  const A=this.pos(a),B=this.pos(b),C=this.pos(c),sub=(p,q)=>[p[0]-q[0],p[1]-q[1],p[2]-q[2]],len=v=>hypot(v[0],v[1],v[2]),u=sub(B,A),v=sub(C,B),l1=len(u),l2=len(v),want=sub(to,A),L=l1+l2,soft=max(L*.94,min(L*.997,len(sub(C,A)))),far=len(want),d=max(abs(l1-l2)*1.02+1e-4,far>soft?soft+(L*.9985-soft)*(1-exp(-(far-soft)/(L*.9985-soft+1e-6))):far); // 快伸直時漸漸變硬,膝蓋才不會彈
  let n=[u[1]*v[2]-u[2]*v[1],u[2]*v[0]-u[0]*v[2],u[0]*v[1]-u[1]*v[0]],l=len(n);{const h=Q.rot(this.rot(a),hinge),k=(h[0]*u[0]+h[1]*u[1]+h[2]*u[2])/(l1*l1);let e=[h[0]-u[0]*k,h[1]-u[1]*k,h[2]-u[2]*k];const q=len(e)||1,w=smooth(.06,.3,l/(l1*l2));n=n.map((x,i)=>x/(l||1)*w+e[i]/q*(1-w));const z=len(n)||1;n=n.map(x=>x/z)} // 腿快打直時方向不準,改用關節本來的彎曲方向
  const now=Math.acos(clamp((u[0]*v[0]+u[1]*v[1]+u[2]*v[2])/(l1*l2),-1,1)),need=PI-Math.acos(clamp((l1*l1+l2*l2-d*d)/(2*l1*l2),-1,1)),bend=Q.axis(...n,need-now),v1=Q.rot(bend,v),C1=[B[0]+v1[0],B[1]+v1[1],B[2]+v1[2]],swing=Q.fromTo(sub(C1,A),want);
  const B2=Q.rot(swing,u),B3=[A[0]+B2[0],A[1]+B2[1],A[2]+B2[2]],v2=Q.rot(swing,v1),C2=[B3[0]+v2[0],B3[1]+v2[1],B3[2]+v2[2]];
  this.setRot(a,Q.mul(swing,this.rot(a)));this.setRot(b,Q.mul(swing,Q.mul(bend,this.rot(b))));this.setPos(b,B3);this.shift(c,sub(C2,C))
 }
 // 算出蒙皮矩陣
 commit(){const{joints,inverse}=this.m,{gp,gr,gs,matrices:o}=this;for(let k=0;k<joints.length;k++){const i=joints[k],x=gr[i*4],y=gr[i*4+1],z=gr[i*4+2],w=gr[i*4+3],a=gs[i*3],b=gs[i*3+1],c=gs[i*3+2];
   const m0=a*(1-2*(y*y+z*z)),m1=a*2*(x*y+z*w),m2=a*2*(x*z-y*w),m4=b*2*(x*y-z*w),m5=b*(1-2*(x*x+z*z)),m6=b*2*(y*z+x*w),m8=c*2*(x*z+y*w),m9=c*2*(y*z-x*w),m10=c*(1-2*(x*x+y*y)),t0=gp[i*3],t1=gp[i*3+1],t2=gp[i*3+2],e=k*16;
   for(let j=0;j<4;j++){const p=inverse[e+j*4],q=inverse[e+j*4+1],r=inverse[e+j*4+2],s=inverse[e+j*4+3];o[e+j*4]=m0*p+m4*q+m8*r+t0*s;o[e+j*4+1]=m1*p+m5*q+m9*r+t1*s;o[e+j*4+2]=m2*p+m6*q+m10*r+t2*s;o[e+j*4+3]=s}}
  this.tex.needsUpdate=true}
 // 測試用:算出頂點實際的位置
 skinned(part=0,step=1){const g=this.m.parts[part].geometry,P=g.attributes.position.array,J=g.attributes.skinIndex.array,W=g.attributes.skinWeight.array,o=[],M=this.matrices;for(let i=0;i<P.length/3;i+=step){const x=P[i*3],y=P[i*3+1],z=P[i*3+2],r=[0,0,0];for(let k=0;k<4;k++){const w=W[i*4+k];if(!w)continue;const e=J[i*4+k]*16;for(let j=0;j<3;j++)r[j]+=w*(M[e+j]*x+M[e+4+j]*y+M[e+8+j]*z+M[e+12+j])}o.push(r)}return o}
}
Object.assign(PET,{Model,Body,Q,POSE:S,math:{clamp,mix,smooth,wrap,damp},
 decode(t){const r=atob(t),v=new Uint8Array(r.length);for(let i=0;i<r.length;i++)v[i]=r.charCodeAt(i);return v.buffer}});
})();
