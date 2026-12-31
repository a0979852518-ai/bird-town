/* 鏡頭:整個畫面怎麼畫出來。
   1. 先畫近的、遠的陰影(輪流)、水面反射、環境方塊圖。
   2. 小鎮畫到一張有深度的圖上(4 倍抗鋸齒)。
   3. 動態模糊:用深度算出每個像素上一格在哪裡,沿著實際移動的方向取樣。
      自己的角色用自己的位移算,鏡頭跟著跑,所以身體是清楚的;開過去的車用車子的速度算,鏡頭不動也會糊。
      速度圖加取樣的分法參考 gkjohnson/threejs-sandbox 的 motionBlurPass(MIT,https://github.com/gkjohnson/threejs-sandbox),改成不必把每個物件多畫一次。
   4. 晚上從亮的地方(窗戶、招牌、車燈)取光暈疊回去。
   顯示卡跟不上時,這些從最貴的開始關;最低的幾級直接畫到畫面上,和以前一樣。 */
window.TownLens=function(E){'use strict';
const {THREE,gl,scene,cam,U}=E,{max,min,hypot,abs,exp}=Math,M4=THREE.Matrix4,calm=matchMedia('(prefers-reduced-motion:reduce)').matches;
/* 每一級開什麼。mir:幾格畫一次水面反射、ms:反射的解析度、cube:幾格拍一面環境圖、blur:動態模糊取幾點、glow:光暈、aa:抗鋸齒、far:遠陰影幾格一次、close:近陰影的半徑倍率 */
const LV=[{mir:2,ms:.5,cube:5,blur:12,glow:1,aa:4,far:3,near:1,close:1},{mir:2,ms:.42,cube:8,blur:10,glow:1,aa:4,far:4,near:2,close:1},{mir:3,ms:.36,cube:12,blur:8,glow:1,aa:4,far:4,near:2,close:.8},{mir:5,ms:.28,cube:0,blur:0,glow:0,aa:0,far:5,near:3,close:.7},{mir:0,ms:0,cube:0,blur:0,glow:0,aa:0,far:6,near:0,close:0},{mir:0,ms:0,cube:0,blur:0,glow:0,aa:0,far:10,near:0,close:0}];
const quad=new THREE.Mesh(new THREE.PlaneGeometry(2,2)),qs=new THREE.Scene,qc=new THREE.OrthographicCamera(-1,1,1,-1,0,1);quad.frustumCulled=false;qs.add(quad);
const VS='varying vec2 u;void main(){u=uv;gl_Position=vec4(position.xy,0.,1.);}',mat=(fs,un,df)=>new THREE.ShaderMaterial({depthTest:false,depthWrite:false,uniforms:un,defines:df||{},vertexShader:VS,fragmentShader:fs});
const num=v=>({value:v}),MAX=.045,CARS=6;
/* 速度圖:xy 是這格移動多少,z 是多遠,w 是不是自己 */
const vel=mat(`varying vec2 u;uniform sampler2D tD;uniform mat4 re,inv,pre;uniform vec4 me;uniform vec3 meD;uniform float foot,k;uniform vec4 cP[${CARS}],cD[${CARS}];uniform vec2 far;
void main(){float z=texture2D(tD,u).x;vec4 n=vec4(vec3(u,z)*2.-1.,1.),c=re*n;
 if(z<1.){vec4 w=inv*n;vec3 p=w.xyz/w.w,m=vec3(0.);if(distance(p,me.xyz)<me.w&&p.y>foot)m=meD;
  for(int i=0;i<${CARS};i++){vec4 C=cP[i];if(C.w<-90.)break;vec2 d=p.xz-C.xy;float s=sin(C.w),q=cos(C.w);if(abs(d.x*q-d.y*s)<cD[i].z&&abs(d.x*s+d.y*q)<cD[i].w&&p.y>.12&&p.y<C.z)m=vec3(cD[i].x,0.,cD[i].y);}
  if(m!=vec3(0.))c=pre*vec4(p-m,1.);}
 vec2 v=c.w>0.?(u-(c.xy/c.w*.5+.5))*k:vec2(0.);float l=length(v);if(l>${MAX})v*=${MAX}/l;gl_FragColor=vec4(v/${MAX}*.5+.5,0.,1.);}`,
 {tD:num(null),re:num(new M4),inv:num(new M4),pre:num(new M4),me:num(new THREE.Vector4),meD:num(new THREE.Vector3),foot:num(0),k:num(0),cP:num(Array.from({length:CARS},()=>new THREE.Vector4)),cD:num(Array.from({length:CARS},()=>new THREE.Vector4))});
const out=mat(`varying vec2 u;uniform sampler2D tC,tV,tG;uniform vec2 px;uniform float bl,gw;
vec2 V(vec2 p){vec2 v=texture2D(tV,p).xy-.5;return abs(v.x)+abs(v.y)<.009?vec2(0.):v*${2*MAX};}
void main(){vec4 a=texture2D(tC,u);vec3 c=a.rgb;
 if(bl>0.){vec2 v=V(u);float l=length(v/px);if(l>1.2){float n=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715)))),W=1.;float m=length(v);
  for(int i=0;i<16;i++){if(float(i)>=bl)break;vec2 q=u+v*((float(i)+n)/bl-.5);if(q.x<0.||q.y<0.||q.x>1.||q.y>1.)continue;float w=smoothstep(.15,.6,length(V(q))/m);c+=texture2D(tC,q).rgb*w;W+=w;}c/=W;}}
 if(gw>0.){vec3 g=texture2D(tG,u).rgb*gw;c+=g*(1.-c);}
 gl_FragColor=vec4(c,1.);}`,{tC:num(null),tV:num(null),tG:num(null),px:num(new THREE.Vector2),bl:num(0),gw:num(0)});
const pick=mat('varying vec2 u;uniform sampler2D t;uniform vec2 px;void main(){vec3 c=vec3(0.);for(int i=0;i<4;i++){vec2 o=vec2(i<2?-1.:1.,i==0||i==2?-1.:1.);vec3 q=texture2D(t,u+o*px).rgb;float m=max(q.r,max(q.g,q.b));c+=q*smoothstep(.62,.98,m);}gl_FragColor=vec4(c*.25,1.);}',{t:num(null),px:num(new THREE.Vector2)});
const soft=mat('varying vec2 u;uniform sampler2D t;uniform vec2 d;void main(){vec3 c=texture2D(t,u).rgb*.2042;c+=(texture2D(t,u+d*1.4073).rgb+texture2D(t,u-d*1.4073).rgb)*.3038;c+=(texture2D(t,u+d*3.2942).rgb+texture2D(t,u-d*3.2942).rgb)*.0941;gl_FragColor=vec4(c,1.);}',{t:num(null),d:num(new THREE.Vector2)});
const RT=(w,h)=>new THREE.WebGLRenderTarget(w,h,{depthBuffer:false,minFilter:THREE.LinearFilter,magFilter:THREE.LinearFilter,generateMipmaps:false});
let main=null,rv=null,g1=null,g2=null,g3=null,g4=null,W=0,H=0;const rz=new THREE.Vector2;
function size(){gl.getDrawingBufferSize(rz);if(main&&W===rz.x&&H===rz.y)return;W=rz.x;H=rz.y;drop();
 main=new THREE.WebGLMultisampleRenderTarget(W,H,{minFilter:THREE.LinearFilter,magFilter:THREE.LinearFilter,format:THREE.RGBAFormat,generateMipmaps:false});main.samples=4;main.depthTexture=new THREE.DepthTexture(W,H,THREE.UnsignedIntType);main.depthTexture.minFilter=main.depthTexture.magFilter=THREE.NearestFilter;
 const q=k=>[max(1,W/k|0),max(1,H/k|0)];rv=RT(...q(2));rv.texture.minFilter=rv.texture.magFilter=THREE.NearestFilter;g1=RT(...q(4));g2=RT(...q(4));g3=RT(...q(10));g4=RT(...q(10))}
function drop(){if(!main)return;main.depthTexture.dispose();for(const r of[main,rv,g1,g2,g3,g4])r.dispose();main=null}
function pass(m,to){quad.material=m;gl.setRenderTarget(to);gl.render(qs,qc)}
/* ---- 上一格 ---- */
const last={vp:new M4,on:false,p:null,c:new THREE.Vector3},vp=new M4,inv=new M4,stats={calls:0,triangles:0,blur:0,glow:0};
const o={blur:!calm,on:true,fixed:null};let n=0;
const lv=()=>o.fixed||LV[min(LV.length-1,E.level())];
function motion(dt,moving){ // 這一格要糊多少;0 是不用
 vp.multiplyMatrices(cam.projectionMatrix,cam.matrixWorldInverse);const me=E.me(),p=me&&me.p,jump=last.c.distanceTo(cam.position)>4+dt*70||!last.on||!!last.p!==!!p||p&&hypot(p[0]-last.p[0],p[1]-last.p[1],p[2]-last.p[2])>3+dt*70;let k=0;
 if(moving&&!jump&&dt>0){const v=vel.uniforms;inv.copy(vp).invert();v.inv.value.copy(inv);v.pre.value.copy(last.vp);v.re.value.multiplyMatrices(last.vp,inv);k=v.k.value=.55*min(2,(1/60)/dt);
  if(p){v.me.value.set(p[0],p[1],p[2],me.r);v.meD.value.set(p[0]-last.p[0],p[1]-last.p[1],p[2]-last.p[2]);v.foot.value=me.foot}else v.me.value.set(0,-999,0,0);
  const L=E.cars(CARS);for(let i=0;i<CARS;i++){const c=L[i];if(c){v.cP.value[i].set(c.x,c.z,c.h,c.a);v.cD.value[i].set(Math.sin(c.a)*c.v*dt,Math.cos(c.a)*c.v*dt,c.w,c.l)}else v.cP.value[i].w=-99}}
 last.vp.copy(vp);last.c.copy(cam.position);last.p=p?[...p]:null;last.on=true;return k}
/* ---- 畫一格 ---- */
function draw(dt,force){
 const L=lv(),bird=E.playing(),sh=gl.shadowMap;n++;
 // 陰影:遠的隔幾格一次,近的比較常
 const r=L.close&&bird?E.close()*L.close:0;E.near.place(cam,r);const far=force||n%L.far===0||!E.far.shadow.map,close=E.near.on&&(force||L.near&&n%L.near===(L.near>1?1:0)||!E.near.light.shadow.map);
 E.far.shadow.needsUpdate=far||E.stale;E.near.light.shadow.needsUpdate=close;E.stale=false;sh.needsUpdate=far||close||E.far.shadow.needsUpdate;
 // 反射那一輪不重算陰影,用同一張
 const post=o.on&&L.aa>0&&E.webgl2;if(E.mirror){const a=sh.needsUpdate;sh.needsUpdate=false;E.mirror.update({every:o.on?L.mir:0,scale:L.ms,cube:o.on?L.cube:0},dt||.016,force);sh.needsUpdate=a}
 const k=motion(dt,o.blur&&bird&&post&&L.blur>0&&!E.paused()),night=U.uNight.value;stats.blur=k;
 if(!post){gl.setRenderTarget(null);gl.render(scene,cam);stats.calls=gl.info.render.calls;stats.triangles=gl.info.render.triangles;stats.glow=0;return}
 size();gl.setRenderTarget(main);gl.render(scene,cam);stats.calls=gl.info.render.calls;stats.triangles=gl.info.render.triangles;
 const u=out.uniforms;u.tC.value=main.texture;u.bl.value=0;u.gw.value=0;u.px.value.set(1/W,1/H);
 if(k>0){vel.uniforms.tD.value=main.depthTexture;pass(vel,rv);u.tV.value=rv.texture;u.bl.value=L.blur}
 stats.glow=L.glow&&night>.05?min(1,night*1.2):0;if(stats.glow){pick.uniforms.t.value=main.texture;pick.uniforms.px.value.set(1.1/W,1.1/H);pass(pick,g1);const s=soft.uniforms;s.t.value=g1.texture;s.d.value.set(1/g1.width,0);pass(soft,g2);s.t.value=g2.texture;s.d.value.set(0,1/g1.height);pass(soft,g1);
  s.t.value=g1.texture;s.d.value.set(1.2/g3.width,0);pass(soft,g3);s.t.value=g3.texture;s.d.value.set(0,1.2/g3.height);pass(soft,g4);s.t.value=g4.texture;s.d.value.set(2/g3.width,0);pass(soft,g3);s.t.value=g3.texture;s.d.value.set(0,2/g3.height);pass(soft,g4);
  u.tG.value=g4.texture;u.gw.value=.95*stats.glow}
 pass(out,null)}
/* 停住不動拍一張(測試用) */
const still=()=>{last.on=false;draw(0,true)};
return{draw,still,stats,o,LV,lv,calm,drop,get main(){return main}}};
