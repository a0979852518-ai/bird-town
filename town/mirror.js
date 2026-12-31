/* 平面反射和環境方塊圖。
   平面反射:從水面底下對稱的位置再畫一次小鎮,貼回水面上。做法改寫自 three.js r128 的 examples/jsm/objects/Reflector.js(MIT,https://github.com/mrdoob/three.js),
   近裁切面貼齊水面的公式出自 Eric Lengyel "Oblique View Frustum Depth Projection and Clipping"。
   鎮上有兩種高度:地面(池塘、下雨時的馬路)和水圳。看得到哪一個才畫哪一個,兩個都看得到就輪流。
   環境方塊圖:在鏡頭附近往六個方向拍小鎮,每次只拍一面,給車漆、玻璃、鐵水塔反射用。 */
window.TownMirror=function(E){'use strict';
const {THREE,gl,scene,cam,U,noMir,noCube}=E,{max,min,abs,hypot,sign}=Math,V=THREE.Vector3,M4=THREE.Matrix4;
const rt=()=>{const r=new THREE.WebGLRenderTarget(4,4,{minFilter:THREE.LinearMipmapLinearFilter,magFilter:THREE.LinearFilter,generateMipmaps:true});return r};
const P={A:{y:0,rt:rt(),tex:'uMirA',k:'uMirAK',m:'uMirMA',seen:0,want:0},B:{y:E.canal.y,rt:rt(),tex:'uMirB',k:'uMirBK',m:'uMirMB',seen:0,want:0}};
const vc=new THREE.PerspectiveCamera(),pl=new THREE.Plane,cp=new THREE.Vector4,q=new THREE.Vector4,up=new V(0,1,0),FLIP=new M4().set(1,0,0,0,0,-1,0,0,0,0,1,0,0,0,0,1),bias=new M4().set(.5,0,0,.5,0,.5,0,.5,0,0,.5,.5,0,0,0,1),T=new M4,rz=new THREE.Vector2,frs=new THREE.Frustum,pm=new M4,box=new THREE.Box3;
vc.matrixAutoUpdate=false;let size=0,turn=0,scan=0,face=0,cubeN=0,n=0;const stats={mirror:0,cube:0,tri:0};
/* 看得到水嗎:在鏡頭範圍裡,而且中間沒有房子擋著 */
const eye=new V,pt=new V,SPOTS=[-.8,-.3,.3,.8].flatMap(x=>[-.92,-.6,-.3,-.08,.2].map(y=>[x,y])); // 海:從畫面上幾個點往水面看
function look(list){for(const[x,y,z]of list){pt.set(x,y,z);if(!frs.containsPoint(pt))continue;const d=pt.clone().sub(eye),l=d.length();if(l>E.reach)continue;if(l<9||!E.ray)return true;const h=E.ray([eye.x,eye.y,eye.z],[d.x/l,d.y/l,d.z/l],l-.6);if(!h)return true}return false}
function check(){
 cam.updateMatrixWorld();eye.setFromMatrixPosition(cam.matrixWorld);frs.setFromProjectionMatrix(pm.multiplyMatrices(cam.projectionMatrix,cam.matrixWorldInverse));
 const c=E.canal,L=[];if(eye.y>c.y+.1&&abs(eye.x-c.x)<150)for(const z of[0,-7,7,-16,16,-30,30,-52,52,-85,85])for(const x of[c.x,c.x-7,c.x+7])L.push([x,c.y+.05,eye.z+z]);
 if(E.sea&&eye.y>c.y+.1&&eye.y<60&&eye.z>E.sea.z-70)for(const[a,b]of SPOTS){pt.set(a,b,.5).unproject(cam).sub(eye).normalize();if(pt.y>-.004)continue;const t=(c.y-eye.y)/pt.y,x=eye.x+pt.x*t,z=eye.z+pt.z*t;if(t<130&&E.sea.wet(x,z))L.push([x,c.y+.12,z])}
 P.B.want=L.length&&look(L)?1:0;
 let near=null,nd=60;for(const o of E.ponds){const d=hypot(o.x-eye.x,o.z-eye.z)-max(o.a,o.b);if(d<nd){nd=d;const K=[[o.x,o.y+.05,o.z]];for(let i=0;i<8;i++)K.push([o.x+Math.cos(i*.785)*o.a*.86,o.y+.05,o.z+Math.sin(i*.785)*o.b*.86]);if(look(K))near=o}}
 const wet=U.uWet.value>.06&&eye.y<45;P.A.want=(near||wet)&&eye.y>.05?1:0;P.A.y=near&&(nd<14||!wet)?near.y:.03}
function draw(p){
 const y=p.y;if(eye.y<=y+.02){p.want=0;return}
 // 對水面鏡射鏡頭;再把上下翻回來,三角形的正反面才不會相反
 T.copy(FLIP);T.elements[13]=2*y;vc.matrixWorld.multiplyMatrices(T,cam.matrixWorld).multiply(FLIP);vc.matrixWorldInverse.copy(vc.matrixWorld).invert();vc.projectionMatrix.copy(cam.projectionMatrix);vc.near=cam.near;vc.far=cam.far;
 U[p.m].value.copy(bias).multiply(vc.projectionMatrix).multiply(vc.matrixWorldInverse);
 pl.set(up,-(y-.02)).applyMatrix4(vc.matrixWorldInverse);cp.set(pl.normal.x,pl.normal.y,pl.normal.z,pl.constant);const e=vc.projectionMatrix.elements;
 q.set((sign(cp.x)+e[8])/e[0],(sign(cp.y)+e[9])/e[5],-1,(1+e[10])/e[14]);cp.multiplyScalar(2/cp.dot(q));e[2]=cp.x;e[6]=cp.y;e[10]=cp.z+1-.003;e[14]=cp.w;vc.projectionMatrixInverse.copy(vc.projectionMatrix).invert();
 const a=U.uMirAK.value,b=U.uMirBK.value;U.uMirA.value=U.uMirB.value=noMir;U.uMirAK.value=U.uMirBK.value=0;const back=E.hide('mirror');
 const s=scene.autoUpdate,w=E.sky.position.clone();scene.autoUpdate=false;gl.setRenderTarget(p.rt);gl.clear();gl.render(scene,vc);gl.setRenderTarget(null);scene.autoUpdate=s;back();
 U.uMirA.value=P.A.rt.texture;U.uMirB.value=P.B.rt.texture;U.uMirAK.value=a;U.uMirBK.value=b;p.ready=true;stats.mirror++;stats.tri=gl.info.render.triangles}
/* 每一格叫一次。every:幾格畫一次反射(0 不畫);scale:解析度;cube:幾格拍一面方塊圖(0 不拍) */
function update({every,scale,cube},dt,force){
 n++;if(!every){U.uMirAK.value=U.uMirBK.value=0;P.A.ready=P.B.ready=false}
 else{gl.getDrawingBufferSize(rz);const w=max(64,rz.x*scale|0),h=max(36,rz.y*scale|0);if(size!==w*10000+h){size=w*10000+h;P.A.rt.setSize(w,h);P.B.rt.setSize(w,h);P.A.ready=P.B.ready=false}
  if((scan-=dt)<=0||force){scan=.18;check()}else eye.setFromMatrixPosition(cam.matrixWorld);
  if(n%every===0||force){const L=[P.A,P.B].filter(p=>p.want);if(L.length){if(force)L.forEach(draw);else draw(L.find(p=>!p.ready)||L[turn++%L.length])}}
  for(const p of[P.A,P.B]){if(!p.want&&p.seen<=0)p.ready=false;p.seen+=((p.want&&p.ready?1:0)-p.seen)*(force?1:min(1,dt*7));if(p.seen<.01)p.seen=0;U[p.k].value=p.ready?p.seen:0}}
 if(!cube){U.uEnvK.value=0;cubeN=0}else if(n%cube===0||force)for(let i=0;i<(force?6:1);i++)shoot()}
/* 環境方塊圖 */
let cc=null;function shoot(){
 if(!cc){const r=new THREE.WebGLCubeRenderTarget(128,{format:THREE.RGBAFormat,magFilter:THREE.LinearFilter,minFilter:THREE.LinearMipmapLinearFilter,generateMipmaps:true});cc=new THREE.CubeCamera(.4,2100,r);for(const c of cc.children)c.layers.set(3);cc.t=r;for(const l of E.lights)l.layers.enable(3)}
 if(face===0){const f=E.focus();cc.position.set(f[0],max(f[1],0)+1.7,f[2]);cc.updateMatrixWorld()}
 const k=U.uEnvK.value,a=U.uMirAK.value,b=U.uMirBK.value;U.uEnv.value=noCube;U.uEnvK.value=0;U.uMirAK.value=U.uMirBK.value=0;U.uMirA.value=U.uMirB.value=noMir;const s=scene.autoUpdate,w=E.sky.position.clone(),near=U.uNearK.value;scene.autoUpdate=false;U.uNearK.value=0;
 E.sky.position.copy(cc.position);E.sky.updateMatrixWorld();gl.setRenderTarget(cc.t,face);gl.clear();gl.render(scene,cc.children[face]);gl.setRenderTarget(null);E.sky.position.copy(w);E.sky.updateMatrixWorld();scene.autoUpdate=s;U.uNearK.value=near;
 U.uMirA.value=P.A.ready?P.A.rt.texture:noMir;U.uMirB.value=P.B.ready?P.B.rt.texture:noMir;U.uMirAK.value=a;U.uMirBK.value=b;U.uEnv.value=cc.t.texture;face=(face+1)%6;cubeN=min(6,cubeN+1);U.uEnvK.value=cubeN>=6?min(1,k+.1):0;stats.cube++}
return{update,check,stats,P,get cube(){return cc?.t}}};
