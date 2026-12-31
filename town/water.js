/* 下水。
   Wade:會下水的動物身上帶一個,交給 town.wade()(bird/bird.js 的 Town)。水面就不再是地板:淺的地方踩在水底,深的地方浮著,
        「腳下的地板」變成水面往下一個身體的高度,所以原本走路、轉彎、起跳的程式照樣能用,只是變慢、會累。
   TownWater:水面的反應。漣漪是一張跟著鏡頭走的高低圖,每 1/60 秒算一次波(顯示卡算);誰在水裡、動多快,就在那裡推一下水。
        進出水的水花和聲音由每台電腦看位置自己判斷,所以朋友下水也有。 */
(function(){'use strict';
const {max,min,hypot,abs,exp,sin,cos,floor,round,PI,sqrt}=Math,clamp=(v,a=0,b=1)=>v<a?a:v>b?b:v,mix=(a,b,t)=>a+(b-a)*t;
/* draft 浮著時身體沉多深;go、dash 游泳的速度;air 游多久會累(秒);stay 沉下去以後多快浮起來;name 說明 */
const KIND={cat:{draft:.185,go:.62,dash:1.05,air:55,stay:4.6,why:'橘貓游得很慢，快上岸'},bear:{draft:.8,go:1.35,dash:2.15,air:260,stay:2.6,why:'棕熊很會游泳'},eagle:{draft:.4,go:.5,dash:.85,air:110,stay:4,why:'老鷹用翅膀划水，按 Space 起飛'}};
class Wade{
 constructor(kind){Object.assign(this,KIND[kind]);this.kind=kind;this.reset()}
 reset(){this.rise=0;this.bob=this.bobV=this.tired=this.wet=this.depth=this.t=0;this.swim=this.was=false;this.shook=true;this.said=-99;this.out=9;this.shake=0;this.hurtT=0}
 // 掉進水裡:往下沉一段再浮起來
 plunge(v){this.bobV=max(this.bobV,min(3.2,v*.42))}
 // 每一小步:g 是 town.floor 的結果
 at(g,h){this.rise*=1-min(1,h*2);const d=g?.depth||0;this.depth=d;this.swim=!!g?.swim;const k=this.stay;this.bobV+=(-k*k*this.bob-1.5*k*this.bobV)*h;this.bob=clamp(this.bob+this.bobV*h,-.05,1.4);if(!this.swim&&this.bobV<=0)this.bob=min(this.bob,.02)}
 // 這樣的水深最快能走多快
 cap(run){if(this.depth<=0)return 1e9;const full=run?this.dash:this.go;if(this.swim)return full*(this.tired>=1?.5:1);const u=clamp(this.depth/this.draft);return u<.25?1e9:mix(full*4,full*1.15,clamp((u-.25)/.75))}
 /* 海水會推人:岸邊的浪把身體往岸上推、退的時候往外拉;游得太遠有一股往回的水流,越遠越強。p 直接改 */
 drift(p,h){const s=Wade.S;this.far=false;if(!s||this.depth<=.12||p[2]<s.WATER.z0+20)return;const W=s.WATER,k=clamp((this.depth-.12)/.5)*clamp((2.4-this.depth)/1.4),a=.26*W.amp/.16*k*sin(p[2]*.21+p[0]*.03+s.wave.ph[0]);p[2]-=a*h;
  const out=max(p[2]-(W.z0+130),s.BOX.x0-60-p[0],p[0]-s.BOX.x1-60);if(out<=0)return;const v=min(4,out*.16);this.far=out>2;if(p[2]-(W.z0+130)>0)p[2]-=v*h;if(p[0]<s.BOX.x0-60)p[0]+=v*h;else if(p[0]>s.BOX.x1+60)p[0]-=v*h}
 /* 每一格:累、濕、上岸甩水。回傳要扣的血 */
 tick(dt,moving,say,shake){
  this.t+=dt;if(this.swim){this.tired=min(1,this.tired+dt/this.air*(moving?1.35:.7));this.out=0;this.shook=false}else{this.tired=max(0,this.tired-dt/(this.air*.22));this.out+=dt}
  this.wet=this.depth>.03?min(1,this.wet+dt*2.5*clamp(this.depth/this.draft+.2)):max(0,this.wet-dt/28);this.shake=max(0,this.shake-dt);
  if(this.far&&this.t-this.said>6){this.said=this.t;say('外海的水流太強，被推回來了')}
  if(this.swim&&!this.was&&this.t-this.said>12){this.said=this.t;say(this.why)}this.was=this.swim;
  if(this.wet>.45&&!this.shook&&this.out>.9&&this.depth<.02&&!moving){this.shook=true;this.shake=.95;this.wet*=.45;shake()}
  if(this.swim&&this.tired>=1){if((this.hurtT+=dt)>.6){this.hurtT=0;return 4}if(this.t-this.said>5){this.said=this.t;say('沒力氣了，快要沉下去，快上岸')}}else{this.hurtT=0;if(this.swim&&this.tired>.68&&this.t-this.said>9){this.said=this.t;say('游累了，找地方上岸')}}
  return 0}
 // 甩水時身體左右擺多少
 get roll(){return this.shake>0?sin(this.shake*52)*.3*sin(clamp(this.shake/.95)*PI):0}
}
window.TownWade=Wade; // Wade.S:小鎮的資料(bird/bird.js 設),沒有就沒有海

window.TownWater=function(E){
 const {THREE,gl,U,town,fx,sound}=E,N=256,SZ=22,MAX=14;let on=false;const seen=new Map;
 /* ---- 漣漪 ---- r:高低、g:速度 */
 const ok=!!gl&&U&&gl.capabilities.isWebGL2&&!!(gl.extensions.get('EXT_color_buffer_float')||gl.extensions.get('EXT_color_buffer_half_float'));
 let A=null,B=null,quad,scene,cam,mat,cx=0,cz=0,left=0,quiet=99;const pokes=[];
 if(ok){const rt=()=>new THREE.WebGLRenderTarget(N,N,{type:THREE.HalfFloatType,format:THREE.RGBAFormat,minFilter:THREE.LinearFilter,magFilter:THREE.LinearFilter,depthBuffer:false,generateMipmaps:false});A=rt();B=rt();scene=new THREE.Scene;cam=new THREE.OrthographicCamera(-1,1,1,-1,0,1);
  mat=new THREE.ShaderMaterial({depthTest:false,depthWrite:false,uniforms:{t:{value:null},sh:{value:new THREE.Vector2},clr:{value:1},P:{value:Array.from({length:MAX},()=>new THREE.Vector4)}},vertexShader:'varying vec2 u;void main(){u=uv;gl_Position=vec4(position.xy,0.,1.);}',
   fragmentShader:`varying vec2 u;uniform sampler2D t;uniform vec2 sh;uniform float clr;uniform vec4 P[${MAX}];void main(){vec2 q=u+sh;const float e=${(1/N).toFixed(8)};vec2 s=texture2D(t,q).rg;float a=(texture2D(t,q+vec2(e,0.)).r+texture2D(t,q-vec2(e,0.)).r+texture2D(t,q+vec2(0.,e)).r+texture2D(t,q-vec2(0.,e)).r)*.25;
    if(q.x<0.||q.y<0.||q.x>1.||q.y>1.||clr>.5){s=vec2(0.);a=0.;}float v=(s.g+(a-s.r)*1.25)*.982,h=(s.r+v)*.994;for(int i=0;i<${MAX};i++){vec4 p=P[i];if(p.z<=0.)continue;vec2 d=(u-p.xy)*${SZ.toFixed(1)};float e2=dot(d,d)/(p.z*p.z);v+=p.w*(1.-e2)*exp(-e2);} /* 推下去的和擠起來的一樣多,水面才不會越推越低 */
    vec2 b=smoothstep(vec2(0.),vec2(.04),u)*smoothstep(vec2(0.),vec2(.04),1.-u);gl_FragColor=vec4(clamp(h,-.6,.6)*b.x*b.y,clamp(v,-.6,.6)*b.x*b.y,0.,1.);}`});
  quad=new THREE.Mesh(new THREE.PlaneGeometry(2,2),mat);quad.frustumCulled=false;scene.add(quad)}
 let fresh=true;
 function ripple(dt,f){
  if(!ok)return;if(pokes.length)quiet=0;else quiet+=dt;if(quiet>7){U.uRipB.value.w=0;fresh=true;return}
  left=min(left+dt,.05);let first=true;while(left>=1/60){left-=1/60;const g=SZ/N,x=round(f[0]/g)*g,z=round(f[2]/g)*g,u=mat.uniforms,far=abs(x-cx)>SZ*.6||abs(z-cz)>SZ*.6;u.clr.value=fresh||far?1:0;u.sh.value.set((x-cx)/SZ,(z-cz)/SZ);cx=x;cz=z;fresh=false;
   for(let i=0;i<MAX;i++){const p=first&&pokes[i];p?u.P.value[i].set((p[0]-cx)/SZ+.5,(p[1]-cz)/SZ+.5,max(.12,p[2]),p[3]):u.P.value[i].set(0,0,0,0)}first=false;
   u.t.value=A.texture;const r=gl.getRenderTarget();gl.setRenderTarget(B);gl.render(scene,cam);gl.setRenderTarget(r);[A,B]=[B,A]}
  if(!first)pokes.length=0;U.uRip.value=A.texture;U.uRipB.value.set(cx,cz,SZ,1)}
 /* x、z 的水面推一下。r:多大;k:多用力(負的是往下壓) */
 function poke(x,z,r,k){if(pokes.length<MAX&&abs(x-cx)<SZ*.6&&abs(z-cz)<SZ*.6||quiet>6&&pokes.length<MAX)pokes.push([x,z,r,clamp(k,-.3,.3)])}
 /* 水花:p 大約是落水的速度 × 大小 */
 function splash(x,y,z,p,r,v=[0,0,0]){const n=clamp(p,.1,8),e=E.ear(),d=hypot(x-e[0],y-e[1],z-e[2]);if(d>70)return;fx.burst('water',[x,y+.04,z],round(5+n*9),.7+n*.62,v,.18+r*.5);if(n>2)fx.burst('water',[x,y+.1,z],round(n*5),1.6+n*.7,[v[0]*.4,2+n*.35,v[2]*.4],r*.25);poke(x,z,r*1.35,-min(.28,.05+n*.05));if(d<40)sound.event('splash',clamp(n/6,.08,1)*clamp(1.25-d/40),0,E.bird)}
 /* ---- 誰在水裡 ---- {id, x, y 腳底, z, r 半徑, h 身高, m 份量} */
 function update(dt){
  if(!(dt>0))return;const L=E.bodies(),now=new Set;on=false;
  for(const b of L){const s=town.level(b.x,b.z);now.add(b.id);let q=seen.get(b.id);const vx=q?(b.x-q.x)/dt:0,vy=q?(b.y-q.y)/dt:0,vz=q?(b.z-q.z)/dt:0,far=q&&hypot(vx,vy,vz)>75;if(!q||far){seen.set(b.id,q={x:b.x,y:b.y,z:b.z,in:s>-1e6&&b.y<s-.01&&b.y+b.h>s,t:0,v:0,drop:0});continue}
   q.x=b.x;q.y=b.y;q.z=b.z;const over=s>-1e6,dip=s-b.y,into=over&&dip>.01&&b.y+b.h>s-.4,sp=hypot(vx,vz);q.v+=(sp-q.v)*min(1,dt*10);q.t-=dt;
   if(into&&!q.in){const p=(max(0,-vy)*.8+sp*.18)*b.m;if(p>.12)splash(b.x,s,b.z,p,b.r,[vx*.25,0,vz*.25])}else if(!into&&q.in&&over&&vy>.6)fx.burst('water',[b.x,s+.05,b.z],round(3+6*b.m),.8,[vx*.4,vy*.4,vz*.4],b.r);
   q.in=into;if(!into){ // 貼著水面飛過去:翅膀的風吹出水紋
    if(over&&b.fly&&dip>-.9&&sp>3&&q.t<=0){q.t=.05;poke(b.x,b.z,b.r*1.2,-.012*min(12,sp)*(1+dip/.9));if(dip>-.28&&(q.drop+=dt*sp)>.25){q.drop=0;fx.burst('water',[b.x,s+.02,b.z],3,1.2,[vx*.3,.8,vz*.3],b.r)}}continue}
   on=true;const k=clamp(q.v/2.4);if(q.t<=0){q.t=.05+.02*Math.random();const a=Math.atan2(vx,vz);poke(b.x+sin(a)*b.r*.7*k,b.z+cos(a)*b.r*.7*k,b.r*(.62+.3*k),-(.006+.05*k)*clamp(dip/.05)+abs(vy)*-.012);}
   if((q.drop+=dt*q.v*b.m)>.55&&q.v>.35){q.drop=0;fx.burst('water',[b.x+vx*.05,s+.03,b.z+vz*.05],round(1+2.4*k*b.m+1),.55+.7*k*b.m,[vx*.35,.35,vz*.35],b.r*.7);const e=E.ear();if(hypot(b.x-e[0],b.z-e[2])<16)sound.event('swish',clamp(.18+.5*k*b.m),0,E.bird)}}
  for(const k of seen.keys())if(!now.has(k))seen.delete(k);
  sea(dt)}
 /* ---- 海浪的聲音:離海越近越大聲,跟著浪一陣一陣 ---- */
 let snd=null;function sea(dt){const s=sound;if(!s.ctx)return;if(!snd||snd.c!==s.ctx){const c=s.ctx,l=(type,f,q)=>{const n=c.createBufferSource(),e=c.createBiquadFilter(),g=c.createGain();n.buffer=s.noise;n.loop=true;e.type=type;e.frequency.value=f;e.Q.value=q;g.gain.value=0;n.connect(e);e.connect(g);g.connect(s.out);n.start(0,Math.random());return g};snd={c,t:0,low:l('lowpass',420,.4),hiss:l('bandpass',1900,.5)}}
  if((snd.t-=dt)>0)return;snd.t=.1;const e=E.ear(),z=town.shore+48-e[2],d=hypot(max(0,z),max(0,e[1]+2)*.7),k=s.quiet||!s.on?0:clamp(1-d/95)**1.7,p=town.S.wave.ph,w=.5+.5*sin(p[3]),u=.5+.5*sin(p[0]+e[0]*.03),t=snd.c.currentTime;snd.low.gain.setTargetAtTime(k*(.1+.13*w),t,.3);snd.hiss.gain.setTargetAtTime(k*(.012+.05*u*u+.03*w),t,.22)}
 return{update,draw:(dt,f)=>ripple(dt,f),poke,splash,get on(){return on},get rt(){return A},ok,seen}};
})();
