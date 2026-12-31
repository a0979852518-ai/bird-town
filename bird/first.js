/* 第一人稱共用的東西:眼睛看得到自己的身體,但看不到自己頭的裡面。
   1. 自己的頭:眼睛就放在真正的兩眼中間,頭的部分不畫,所以往下看得到胸口和腳,出手時看得到爪子。影子照樣是完整的。
   2. 往後看:超過脖子轉得到的角度,身體用網點慢慢淡掉。
   3. 換視角、摔倒、站起來:鏡頭滑過去,不會跳一下。
   4. 裁切距離:旁邊有東西時縮到 1 公分多,周圍空曠時拉大。一直用很小的距離,遠處的池塘和跑道會閃爍。
   貓、老鷹、棕熊都用這一份;麻雀的在 bird/bird.js,只用 3 和 4。 */
window.FirstPerson=(function(){'use strict';
const {hypot,min,max,abs,acos}=Math,clamp=(v,a=0,b=1)=>max(a,min(b,v)),mix=(a,b,t)=>a+(b-a)*t,smooth=(a,b,v)=>{const t=clamp((v-a)/(b-a));return t*t*(3-2*t)},RING=[.4,.27,.18,.12,.075,.045,.028];
let pass=null;
/* 換上自己專用的材質。body:PET.Body;head:頭骨編號;view:{eye:眼睛在頭骨的哪裡, snout:[往前多少以後留著, 多低以下留著]} */
class Self{
 constructor(body,head,view){
  const THREE=window.THREE,M=body.m,own=new Set([head,...M.below[head]].map(i=>M.joints.indexOf(i))),rest=new Float32Array(3),k=M.joints.indexOf(head)*16,V=M.inverse; // 原始姿勢裡頭骨的位置(頭骨在原始姿勢沒有旋轉)
  for(let j=0;j<3;j++)rest[j]=-V[k+12+j];
  this.body=body;this.head=head;this.view=view;this.uni={uSoak:{value:0},uSelf:{value:0},uFade:{value:0},uHead:{value:new THREE.Vector3(...rest)},uKeep:{value:new THREE.Vector2(...view.snout)}};
  this.mats=body.meshes.map(o=>{const g=o.geometry;if(!g.attributes.headW){const J=g.attributes.skinIndex.array,W=g.attributes.skinWeight.array,n=J.length/4,a=new Float32Array(n);for(let i=0;i<n;i++)for(let q=0;q<4;q++)if(own.has(J[i*4+q]))a[i]+=W[i*4+q];g.setAttribute('headW',new THREE.BufferAttribute(a,1))}
   const m=window.TownLook?window.TownLook.twin(o.material):o.material.clone();m.side=THREE.DoubleSide;m.shadowSide=THREE.BackSide;m.onBeforeCompile=s=>{Object.assign(s.uniforms,this.uni);
    s.vertexShader=s.vertexShader.replace('#include <common>','#include <common>\nattribute float headW;varying float vHW;varying vec3 vHP;').replace('#include <begin_vertex>','#include <begin_vertex>\nvHW=headW;vHP=position;');
    s.fragmentShader=s.fragmentShader.replace('#include <common>','#include <common>\nuniform float uSelf,uFade,uSoak;uniform vec3 uHead;uniform vec2 uKeep;varying float vHW;varying vec3 vHP;').replace('#include <clipping_planes_fragment>','#include <clipping_planes_fragment>\nif(uSelf>1.5)discard;if(uSelf>.5){vec3 q=vHP-uHead;if(vHW>.5&&!(gl_FrontFacing&&q.z>uKeep.x&&q.y<uKeep.y))discard;if(uFade>0.&&fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))))<uFade)discard;}').replace('#include <color_fragment>','#include <color_fragment>\nif(!gl_FrontFacing)diffuseColor.rgb*=.8;\ndiffuseColor.rgb*=1.-.3*uSoak;').replace('#include <roughnessmap_fragment>','#include <roughnessmap_fragment>\nroughnessFactor*=1.-.32*uSoak;')};
   return m});this.old=body.meshes.map(o=>o.material);this.on=false;this.wear(true)}
 wear(on){if(this.on===on)return;this.on=on;this.body.meshes.forEach((o,i)=>{o.material=on?this.mats[i]:this.old[i];if(!on)o.layers.disable(1)});if(!on)this.set(0)}
 /* how:0 整隻都畫、1 第一人稱(頭不畫)、2 分開畫(飛行時):主畫面只留影子,自己最後另外畫一次 */
 set(how,fade=0){this.uni.uSelf.value=how;this.uni.uFade.value=fade;const two=how===2;if(this.two!==two){this.two=two;for(const o of this.body.meshes)two?o.layers.enable(1):o.layers.disable(1)}pass=two?this:pass===this?null:pass}
 // 眼睛在世界的哪裡。at、q:身體的位置和方向;k:大小
 eye(at,q,k){const Q=window.PET.Q,B=this.body,o=Q.rot(q,(p=>p.map((v,i)=>v+Q.rot(B.rot(this.head),this.view.eye)[i]))(B.pos(this.head)));return at.map((v,i)=>v+o[i]*k)}
 /* 第一人稱出手時,爪子抬到看得到的地方(只有自己的畫面這樣,判定和朋友看到的都不變)。l:哪一隻腳,to:世界座標,w:多少 */
 paw(l,to,at,q,k,w,bend=0){const Q=window.PET.Q,B=this.body,C=B.pos(l.c),t=Q.rot(Q.inv(q),to.map((v,i)=>v-at[i])).map(v=>v/k),g=C.map((v,i)=>mix(v,t[i],w)),A=B.pos(l.a),E=B.pos(l.b),len=(a,b)=>hypot(a[0]-b[0],a[1]-b[1],a[2]-b[2]),L=(len(A,E)+len(E,C))*.94,D=len(g,A);if(D>L)B.shift(l.a,g.map((v,i)=>(v-A[i])*(1-L/D)));B.reach(l.a,l.b,l.c,l.hinge,g);if(bend){const c=B.pos(l.c),e=B.pos(l.b),z=len(c,e)||1,a=Q.fromTo([0,0,1],[c[0]-e[0],c[1]-e[1],c[2]-e[2]].map(v=>v/z));B.turn(l.c,Q.slerp([0,0,0,1],a,bend*w))}} // 手不夠長就連肩膀一起往前送
 // 腳現在在世界的哪裡
 where(l,at,q,k){return window.PET.Q.rot(q,this.body.pos(l.c)).map((v,i)=>at[i]+v*k)}
 // 視線離頭的正前方多遠,決定身體淡掉多少
 fade(q,d){const Q=window.PET.Q,off=f=>acos(clamp(f[0]*d[0]+f[1]*d[1]+f[2]*d[2],-1,1));return max(smooth(1.55,2.05,off(Q.rot(q,Q.rot(this.body.rot(this.head),[0,0,1])))),smooth(...(this.view.turn||[1.65,2.1]),off(Q.rot(q,[0,0,1]))))}
}
/* 裁切距離:鏡頭周圍多大的球是空的,就用多大(角落比正前方遠一點,所以打折)。most:自己的身體有多近 */
function near(T,eye,people,most=.13){let r=.02;for(const q of RING)if(!T.contact(eye[0],eye[1],eye[2],q,false)){r=q;break}
 if(people)for(const p of people.out){const o=p.r?.J?.P,x=(o?o[0]:p.rider?p.rider.x:p.x)-eye[0],z=(o?o[2]:p.rider?p.rider.z:p.z)-eye[2];if(p.st==='in'||abs(x)>1.4||abs(z)>1.4)continue;r=min(r,max(.045,hypot(x,z)-(o||p.rider?.95:.36)))}
 return clamp(r*.45,.012,most)}
/* 視角改變時滑過去。K:鏡頭狀態,key:現在是哪一種(eye 開頭是第一人稱),F:新的鏡頭位置,at:身體的位置;hop:身體自己也會瞬間換位置(抓上牆、抓到人),從鏡頭原本的世界位置滑過去 */
function glide(K,key,F,at,dt,T=.3,hop){
 if(K.key!==key){if(K.key&&K.last)K.slide={o:K.last.map((v,i)=>hop?v+(K.last2?v-K.last2[i]:0)-at[i]:v-K.lastAt[i]),t:0,T,u:0,same:K.key.slice(0,3)===key.slice(0,3)};K.key=key}
 const G=K.slide;if(G){G.t+=dt;const u=smooth(0,1,G.t/G.T);G.u=u;if(u>=1)K.slide=null;else F=F.map((v,i)=>mix(at[i]+G.o[i],v,u))}
 K.last2=K.last;K.last=[...F];K.lastAt=[...at];return F}
// 現在鏡頭在不在自己的頭裡(滑進滑出的途中,離頭夠遠就把頭畫出來)
const inside=(K,fp,on)=>{const G=K.slide;return!G||G.same?fp:fp?G.u>.7:on&&G.u<.2};
// 滑的途中會穿過自己的身體:這段先不畫自己(0 全畫、1 不畫)
const veil=(K,fp)=>{const G=K.slide;return!G||G.same?0:fp?smooth(.25,.45,G.u)*(1-smooth(.8,1,G.u)):1-smooth(.42,.65,G.u)};
const still=K=>{K.key=null;K.slide=null;K.last=K.last2=null};
/* 眼睛不能進到牆裡:從身體裡面往眼睛看,中間有東西就退回來,再推離表面 */
function clear(T,from,eye,r){const D=eye.map((v,i)=>v-from[i]),l=hypot(...D)||1e-6,h=T.ray(from,D.map(v=>v/l),l+r,false);if(h&&h.t<l+r){const w=max(0,h.t-r)/l;eye=from.map((v,i)=>v+D[i]*w)}
 for(let i=0;i<4;i++){const q=T.contact(eye[0],eye[1],eye[2],r,false);if(!q)break;for(let j=0;j<3;j++)eye[j]+=q[j]*q[3]}return eye}
// 第二次繪圖:只畫自己
let cam2=null;function draw(gl,scene,cam){if(!pass)return;const THREE=window.THREE;if(!cam2){cam2=new THREE.PerspectiveCamera(60,1,.012,6);cam2.layers.set(1);cam2.matrixAutoUpdate=false}
 const s=pass,u=s.uni.uSelf;cam2.fov=cam.fov;cam2.aspect=cam.aspect;cam2.updateProjectionMatrix();cam2.matrixWorld.copy(cam.matrixWorld);cam2.matrixWorldInverse.copy(cam.matrixWorldInverse);
 const a=gl.autoClear,b=scene.autoUpdate,c=gl.shadowMap.autoUpdate,n=gl.shadowMap.needsUpdate;gl.autoClear=false;scene.autoUpdate=false;gl.shadowMap.autoUpdate=false;gl.shadowMap.needsUpdate=false;gl.clearDepth();u.value=1;gl.render(scene,cam2);u.value=2;gl.autoClear=a;scene.autoUpdate=b;gl.shadowMap.autoUpdate=c;gl.shadowMap.needsUpdate=n}
return{Self,near,glide,inside,veil,still,clear,draw,smooth,get pass(){return pass},off(){pass?.set(0)}}})();
