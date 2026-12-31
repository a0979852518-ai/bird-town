/* 材質和光(PBR)。要在任何材質畫出來之前載入。
   全鎮的材質都用 three.js 的 MeshStandardMaterial(粗糙度、金屬感),但打光的部分換成這裡寫的:
   1. 太陽(月亮):GGX 高光 + 兩層陰影(近的一張只管鏡頭附近,小動物的影子才清楚;遠的一張管整條街)。
   2. 環境光照:天空、地平線、地面三種顏色照亮物體;光滑的東西反射天空,再疊上鏡頭附近實拍的環境方塊圖(town/mirror.js 拍的)。
   3. 自發光:窗戶、招牌、車燈、路燈;晚上離鏡頭最近的四盞路燈會真的照亮旁邊的東西。
   4. 水和濕掉的地面:平面反射(town/mirror.js)、水波、雨滴漣漪、水窪。
   5. 樹葉:邊緣用透明度抗鋸齒,背光時會透光。
   顏色都照原本的(sRGB)寫,進到這裡才換成線性去算光,最後再轉回來,所以沒換成這種材質的東西(天空、雨、光點)照舊。
   色調映射用 Khronos PBR Neutral 的公式(https://github.com/KhronosGroup/ToneMapping,Apache-2.0),一般亮度的顏色不會變調。 */
window.TownLook=(function(){'use strict';
const THREE=window.THREE;if(!THREE)return null;
const {max,min,pow,sin,cos,PI,round,hypot,floor,sqrt}=Math,clamp=(v,a=0,b=1)=>v<a?a:v>b?b:v;
const GL2=(()=>{try{return!!document.createElement('canvas').getContext('webgl2')}catch{return false}})();
const dot1=(r,g,b,a=255)=>{const t=new THREE.DataTexture(new Uint8Array([r,g,b,a]),1,1,THREE.RGBAFormat);t.needsUpdate=true;return t};
const noCube=(()=>{const c=document.createElement('canvas');c.width=c.height=1;const t=new THREE.CubeTexture([c,c,c,c,c,c]);t.needsUpdate=true;return t})(),noMir=dot1(0,0,0),noWave=dot1(128,128,255);
const col=()=>({value:new THREE.Color(0)}),num=(v=0)=>({value:v});
/* 全部材質共用的數值:只有這一份,改了大家一起變 */
const U={uSun:col(),uUp:col(),uHor:col(),uDn:col(),uSkyA:col(),uSkyB:col(),uGnd:col(),uNight:num(),uWet:num(),uRain:num(),uTime:num(),uWind:num(.05),uNearK:num(),
 uEnv:{value:noCube},uEnvK:num(),uMirA:{value:noMir},uMirB:{value:noMir},uMirAK:num(),uMirBK:num(),uMirMA:{value:new THREE.Matrix4()},uMirMB:{value:new THREE.Matrix4()},uWave:{value:noWave},uSoil:{value:noMir},uSoilN:{value:noWave},uSea:{value:new THREE.Vector4()},uShore:{value:new THREE.Vector3(293,.16,368)},uRip:{value:noWave},uRipB:{value:new THREE.Vector4(0,0,1,0)},
 uLampP:{value:Array.from({length:4},()=>new THREE.Vector4(0,-99,0,0))},uLampC:col(),uMe:{value:new THREE.Vector4(0,-99,0,1)},uPrint:{value:noWave},uFogD:{value:new THREE.Vector2(300,900)}};
// r128 的 MeshStandardMaterial 用的是 physical 這一份著色器
const SL=THREE.ShaderLib.physical,UU=THREE.UniformsUtils,copy=UU.clone;
UU.clone=s=>s===SL.uniforms?Object.assign(copy(s),U):copy(s); // three.js 會替每個材質複製一份數值;共用的這幾個不能複製

/* ---- 頂點 ---- */
/* 沙灘的高度和海浪:和 index.html 裡 SIM 的 sand、surf 同一條公式 */
const COAST=`uniform vec4 uSea;uniform vec3 uShore; /* uSea:四個浪的相位;uShore:[沙灘從哪裡開始, 浪高, 出海口] */
float sandH(vec2 p){float e=p.y-uShore.x,d=e+(5.*sin(p.x*.013)+3.*sin(p.x*.031+1.))*clamp((e-8.)/22.,0.,1.);return d<8.?.05:max(-9.,.05-.052*min(d-8.,67.)-.085*max(0.,d-75.)+.09*sin(p.x*.21+p.y*.13)*sin(p.y*.24)*clamp(min((d-8.)/6.,(46.-d)/10.),0.,1.));}
float surfH(vec2 p){float k=clamp((-2.3-sandH(p))/2.4,0.,1.),m=clamp((abs(p.x-67.)-9.)/14.+max(0.,p.y-uShore.z)/14.,0.,1.);return -2.3+m*(uShore.y*k*(.55*sin(p.y*.21+p.x*.03+uSea.x)+.3*sin(p.y*.13-p.x*.07+uSea.y+1.7)+.15*sin(p.y*.45+p.x*.19+uSea.z))*2.2+.11*(1.-k)*sin(uSea.w+p.x*.021)+.05*(1.-k)*sin(uSea.y+p.x*.06));}
`;
const swap=(s,a,b)=>{if(!s.includes(a))throw Error('three.js 的著色器和預期不同:'+a);return s.replace(a,b)};
SL.vertexShader=[['#include <common>','#include <common>\nattribute vec4 surf;varying vec4 vSurf;varying vec3 vWP;\n#if defined(GROUND)||defined(WATER)\nuniform mat4 uMirMA,uMirMB;varying vec4 vMir;\n#endif\n#ifdef POND\nvarying vec2 vPd;\n#endif\n#ifdef SEA\n'+COAST+'#endif\n#ifdef PRINT\nattribute vec4 iP;varying vec2 vPq;varying vec4 vPr;varying vec3 vPT,vPB;\n#endif\n#ifdef GRASS\nuniform vec4 uMe;uniform float uTime,uWind;\n#endif'],
 ['#include <begin_vertex>',`#include <begin_vertex>
#ifdef SEA
 transformed.y=surfH(position.xz);
#endif
#ifdef GRASS
 { vec3 g0=(modelMatrix*vec4(instanceMatrix[3].xyz,1.)).xyz; float gd=distance(g0.xz,cameraPosition.xz), k=1.-smoothstep(float(GRASS)*.62,float(GRASS),gd);
   k*=mix(.16,1.,smoothstep(uMe.w*.5,uMe.w*1.7,distance(g0,uMe.xyz)));   /* 腳邊的草壓下去,不會擋住自己 */
   float s=position.y*(.5+uWind)*.55, w=uTime*2.1+g0.x*.7+g0.z*.5; transformed.y*=k; transformed.xz*=mix(.6,1.,k); transformed.x+=sin(w)*s; transformed.z+=cos(w*.8)*s*.7; }
#endif`],
 ['#include <worldpos_vertex>',`vec4 worldPosition=vec4(transformed,1.);
#ifdef USE_INSTANCING
 worldPosition=instanceMatrix*worldPosition;
#endif
 worldPosition=modelMatrix*worldPosition; vWP=worldPosition.xyz; vSurf=surf;
#ifdef PRINT
 vPq=position.xz;vPr=iP;vPT=(viewMatrix*vec4(instanceMatrix[0].xyz,0.)).xyz;vPB=(viewMatrix*vec4(instanceMatrix[2].xyz,0.)).xyz;
#endif
#ifdef POND
 vPd=uv;
#endif
#if defined(CANAL)||defined(SAND)
 vMir=uMirMB*worldPosition;
#elif defined(GROUND)||defined(WATER)
 vMir=uMirMA*worldPosition;
#endif`]].reduce((s,[a,b])=>swap(s,a,b),SL.vertexShader);

/* ---- 像素 ---- */
const PARS=`#include <clipping_planes_pars_fragment>
varying vec4 vSurf;varying vec3 vWP;
#ifdef PRINT
uniform sampler2D uPrint;uniform vec2 uFogD;varying vec2 vPq;varying vec4 vPr;varying vec3 vPT,vPB;
#endif
uniform vec3 uSun,uUp,uHor,uDn,uSkyA,uSkyB,uGnd,uLampC;uniform float uNight,uWet,uRain,uTime,uWind,uNearK,uEnvK;uniform samplerCube uEnv;uniform vec4 uLampP[4];
#if defined(GROUND)||defined(WATER)
varying vec4 vMir;uniform sampler2D uWave;
#ifdef POND
varying vec2 vPd;
#endif
#ifdef SOIL
uniform sampler2D uSoil,uSoilN;
#endif
#if defined(SEA)||defined(SAND)
${COAST}#endif
#ifdef WATER
uniform sampler2D uRip;uniform vec4 uRipB;
#endif
#if defined(CANAL)||defined(SAND)
uniform sampler2D uMirB;uniform float uMirBK;
#define MIR uMirB
#define MIRK uMirBK
#else
uniform sampler2D uMirA;uniform float uMirAK;
#define MIR uMirA
#define MIRK uMirAK
#endif
float h1(vec2 p){return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453);}
/* 雨滴打在水面上的漣漪 */
vec2 ripple(vec2 p){vec2 n=vec2(0.);for(int k=0;k<2;k++){vec2 q=p*(k==0?3.3:2.1)+float(k)*17.3,c=floor(q);float h=h1(c+float(k)),u=fract(uTime*1.3+h);vec2 d=fract(q)-.5-(vec2(h1(c+3.1),h1(c+7.7))-.5)*.5;float r=length(d),e=r-u*.42;n+=d/(r+.001)*sin(e*46.)*smoothstep(.07,0.,abs(e))*(1.-u);}return n;}
#endif
vec3 toLin(vec3 c){return c*(c*(c*.305306011+.682171111)+.012522878);}
vec3 toS(vec3 c){return max(1.055*pow(max(c,vec3(0.)),vec3(.4166667))-.055,vec3(0.));}
vec3 tone(vec3 c){float x=min(c.r,min(c.g,c.b)),o=x<.08?x-6.25*x*x:.04;c-=o;float p=max(c.r,max(c.g,c.b));if(p<.76)return c;float n=1.-.0576/(p-.52);c*=n/p;return mix(c,vec3(n),1.-1./(.15*(p-n)+1.));}
vec3 amb(float y){return y>0.?mix(uHor,uUp,y):mix(uHor,uDn,-y);}
/* 往 r 的方向看出去是什麼顏色,ro 越大越糊 */
vec3 envAt(vec3 r,float ro){vec3 s=r.y>0.?mix(uSkyB,uSkyA,pow(clamp(r.y*1.5,0.,1.),mix(.6,1.,ro))):mix(uSkyB,uGnd,smoothstep(0.,mix(.05,.6,ro),-r.y));s=mix(s,mix(uGnd,mix(uSkyB,uSkyA,.5),clamp(r.y*.7+.5,0.,1.)),ro*.8);
#ifndef PLAIN_ENV
 if(uEnvK>0.)s=mix(s,toLin(textureCubeLodEXT(uEnv,r,ro*5.5).rgb),uEnvK*(1.-smoothstep(.55,.9,ro)));
#endif
 return s;}
vec2 brdf(float ro,float nv){vec4 r=ro*vec4(-1.,-.0275,-.572,.022)+vec4(1.,.0425,1.04,-.04);float a=min(r.x*r.x,exp2(-9.28*nv))*r.x+r.y;return vec2(-1.04,1.04)*a+r.zw;}
float ggx(float nh,float nl,float nv,float ro){float a=ro*ro,a2=a*a,d=nh*nh*(a2-1.)+1.;return a2/(d*d)*.5/max(mix(2.*nl*nv,nl+nv,a),.02);}
#if defined(USE_SHADOWMAP)&&NUM_DIR_LIGHT_SHADOWS>1
float cheap(sampler2D m,vec2 z,vec3 c){vec2 p=c.xy*z-.5,f=fract(p),b=(floor(p)+.5)/z,d=1./z;return mix(mix(texture2DCompare(m,b,c.z),texture2DCompare(m,b+vec2(d.x,0.),c.z),f.x),mix(texture2DCompare(m,b+vec2(0.,d.y),c.z),texture2DCompare(m,b+d,c.z),f.x),f.y);}
float shade(){if(!receiveShadow)return 1.;vec3 c=vDirectionalShadowCoord[1].xyz,q=abs(c-.5);float e=uNearK*(1.-smoothstep(.42,.49,max(q.x,max(q.y,q.z)))),s=1.;
 if(e<1.){vec3 w=vDirectionalShadowCoord[0].xyz,o=abs(w-.5);float k=max(o.x,o.y);if(k<.495&&w.z<1.){w.z+=directionalLightShadows[0].shadowBias;s=vViewPosition.z>42.?cheap(directionalShadowMap[0],directionalLightShadows[0].shadowMapSize,w):getShadow(directionalShadowMap[0],directionalLightShadows[0].shadowMapSize,0.,1.,vec4(w,1.));s=mix(s,1.,smoothstep(.45,.495,k));}}
 if(e>0.)s=mix(s,getShadow(directionalShadowMap[1],directionalLightShadows[1].shadowMapSize,directionalLightShadows[1].shadowBias,1.,vec4(c,1.)),e);return s;}
#else
float shade(){return 1.;}
#endif`;
/* 沙灘上的腳印(town/prints.js):不畫顏色,只算「有凹下去」和「沒有凹下去」的亮度差幾倍,乘在原本的沙子上。
   輸出 0.5 是不變;混合的時候是 2 × 這個 × 沙子,所以邊緣翻起來的地方可以比沙子亮 */
const PRINT=`
 { vec3 N0=normalize(vNormal),L=directionalLights[0].direction,T=normalize(vPT),Q=normalize(vPB);float side=sign(vPr.w),R=abs(vPr.w),dist=length(vViewPosition),k=floor(vPr.x+.5);vec2 c=vec2(mod(k,4.),floor(k/4.)),q=clamp(vec2(vPq.x*side,vPq.y)+.5,.01,.99),cell=vec2(.25,.5);
  vec4 t=texture2D(uPrint,(c+q)*cell,vPr.z);float str=vPr.y*smoothstep(R,R*.6,dist)*(1.-smoothstep(uFogD.x,uFogD.y,dist)),dp=clamp((.5-t.z)*2.,0.,1.);vec2 s=(t.xy*2.-1.)*2.*str;s.x*=side;
  vec3 N1=normalize(N0+T*s.x+Q*s.y);float nl=max(dot(N0,L),0.),sh=nl>0.?shade():0.;
  vec2 o=clamp(vec2(dot(L,T)*side,dot(L,Q))/max(nl,.2),-1.8,1.8)*.05;float wall=texture2D(uPrint,(c+clamp(q+o,.01,.99))*cell,vPr.z).z,own=1.-clamp((wall-t.z)*2.6-.2,0.,1.)*.75*min(str,1.); /* 坑的邊緣擋住太陽 */
  vec3 a=uSun*(nl*sh)+amb(inverseTransformDirection(N0,viewMatrix).y),b=uSun*(max(dot(N1,L),0.)*sh*own)+amb(inverseTransformDirection(N1,viewMatrix).y)*(1.-.5*dp*min(str,1.));
  gl_FragColor=vec4(pow(clamp(b/max(a,vec3(1e-4))*(1.-.12*dp*str),0.,4.),vec3(.4545))*.5,1.); }
`;
const BODY=`
 vec3 wUp=viewMatrix[1].xyz,V=normalize(vViewPosition),N=normal,alb=toLin(diffuseColor.rgb);float ro=clamp(roughnessFactor+vSurf.x,.045,1.),me=clamp(metalnessFactor+vSurf.y,0.,1.),dist=length(vViewPosition),mirK=0.,rip=0.;vec2 mirO=vec2(0.);
#ifdef LEAF
 N=normalize(vNormal);
#endif
#ifdef SOIL
 { float g=smoothstep(.015,.09,vColor.g-max(vColor.r,vColor.b)),e=smoothstep(9.,2.,dist);vec2 P=vWP.xz*.25;vec3 s=texture2D(uSoil,P).rgb,b=texture2D(uSoil,P*.093+.37).rgb;vec4 n=texture2D(uSoilN,P);float v=mix(s.r,s.g,g)/.76;
   if(e>0.){vec3 s2=texture2D(uSoil,P*4.7+.13).rgb;vec4 n2=texture2D(uSoilN,P*4.7+.13);v*=mix(1.,mix(s2.r,s2.g,g)/.76,e*.8);n=mix(n,n*.5+n2*.5,e*.9);}
#ifdef SAND
   g=0.;v=mix(1.,v,.75);
#endif
   alb*=v*mix(vec3(.86,.87,.9),vec3(1.1,1.09,1.06),b.b);vec2 q=mix(n.xy,n.zw,g)*2.-1.;N=normalize(N+(viewMatrix*vec4(q.x,0.,-q.y,0.)).xyz*mix(.75,.95,g)*smoothstep(70.,12.,dist));ro=mix(ro,ro-.1,(1.-g)*b.b); }
#endif
#ifdef WATER
 { vec2 P=vWP.xz;
 #ifdef CANAL
   P.y-=uTime*.32;
 #endif
   vec2 a=texture2D(uWave,P*.21+uTime*vec2(.013,.019)).xy-.5,b=texture2D(uWave,P*.063-uTime*vec2(.009,-.007)).xy-.5,w=(a*.75+b)*uWind;
#ifdef SEA
   { float e=.35;vec2 p=vWP.xz;w=w*.8+vec2(surfH(p-vec2(e,0.))-surfH(p+vec2(e,0.)),surfH(p-vec2(0.,e))-surfH(p+vec2(0.,e)))/(2.*e)*1.6; }
#endif
   if(uRipB.w>0.){vec2 q=(vWP.xz-uRipB.xy)/uRipB.z+.5;if(q.x>.02&&q.y>.02&&q.x<.98&&q.y<.98){float e=1./256.;vec2 g=vec2(texture2D(uRip,q-vec2(e,0.)).r-texture2D(uRip,q+vec2(e,0.)).r,texture2D(uRip,q-vec2(0.,e)).r-texture2D(uRip,q+vec2(0.,e)).r);float f=smoothstep(.5,.4,max(abs(q.x-.5),abs(q.y-.5)));g*=f;w+=clamp(g*5.,-.9,.9);rip=length(g);}}
   if(uRain>.01&&dist<30.)w+=ripple(vWP.xz)*uRain*.16*smoothstep(30.,12.,dist);w/=1.+dist*.02;
   N=normalize((viewMatrix*vec4(w.x,1.,w.y,0.)).xyz);ro=.045;me=0.;mirK=MIRK;mirO=w; }
#elif defined(SAND)
 { float L0=surfH(vWP.xz),w=max(uWet*.7,smoothstep(-1.93,-2.1,vWP.y+.05*sin(vWP.x*.9+sin(vWP.z*1.7)))),film=smoothstep(.09,.0,vWP.y-L0)*step(-.02,vWP.y-L0);alb*=1.-.46*w;ro=mix(mix(ro,.36,w*.85),.1,film);N=normalize(mix(N,normalize(vNormal),max(w*.6,film)));mirK=MIRK*w*mix(.35,1.,film)*step(L0-.02,vWP.y);
   if(vWP.y<L0){float dp=L0-vWP.y;vec2 q=vWP.xz*.33;float c=min(texture2D(uWave,q+uTime*vec2(.021,.013)).x,texture2D(uWave,q*1.23-uTime*vec2(.017,.019)).y);alb*=1.+smoothstep(.5,.58,c)*1.1*smoothstep(3.,.2,dp)*smoothstep(0.,.12,dp);} } /* 淺水底下晃動的光 */
#elif defined(GROUND)
 if(uWet>.01){float gr=smoothstep(.015,.09,vColor.g-max(vColor.r,vColor.b)),w=uWet*(1.-.8*gr),flat1=smoothstep(.8,.97,dot(normalize(vNormal),wUp));vec2 P=vWP.xz;
   float pd=smoothstep(.1,.75,sin(P.x*.83+sin(P.y*.41)*1.7)*sin(P.y*.67+sin(P.x*.37)*1.9))*w*flat1;
   alb*=1.-.42*w;ro=mix(mix(ro,.34,w*.8),.05,pd);N=normalize(mix(N,wUp,pd*.94));
   if(uRain>.01&&dist<26.&&pd>.05){vec2 q=ripple(P)*uRain*pd*.3*smoothstep(26.,10.,dist);N=normalize(N+(viewMatrix*vec4(q.x,0.,q.y,0.)).xyz);mirO=q*.5;}
   mirK=MIRK*flat1*w*mix(.75,1.,pd);}
#elif !defined(LEAF)
 if(uWet>.01){float w=uWet*clamp(dot(N,wUp)*1.3-.1,0.,1.);alb*=1.-.22*w;ro=mix(ro,min(ro,.3),w*.75);}
#endif
 vec3 L=directionalLights[0].direction,wN=inverseTransformDirection(N,viewMatrix);float nl=dot(N,L),nv=max(dot(N,V),.001),sh=1.;
#ifndef LEAF
 if(nl>0.)
#endif
 sh=shade();nl=max(nl,0.);
#if defined(MATTE)||defined(SAND)
 vec3 F0=mix(vec3(.018),alb,me);
#else
 vec3 F0=mix(vec3(.04),alb,me);
#endif
 vec3 base=alb*(1.-me),light=uSun*(nl*sh)+amb(wN.y),spec=vec3(0.);
 if(nl*sh>0.){vec3 H=normalize(L+V);float vh=max(dot(V,H),0.);spec=uSun*(nl*sh)*min(ggx(max(dot(N,H),0.),nl,nv,ro),24.)*(F0+(1.-F0)*pow(1.-vh,5.));}
#ifdef FUR
 base=mix(vec3(dot(base,vec3(.21,.72,.07))),base,.9)*.84;
#endif
#ifdef LEAF
 base*=1.1;light+=uSun*sh*vec3(1.1,1.15,.45)*(.14+.75*pow(max(dot(-V,L),0.),3.));
#endif
#ifdef FUR
 light+=amb(wN.y)*pow(1.-nv,3.)*.35;
#endif
 if(uNight>.04)for(int i=0;i<4;i++){vec3 d=uLampP[i].xyz-vWP;float q=dot(d,d);if(q<300.&&uLampP[i].w>0.){float l=sqrt(q);d/=l;float k=1.-q/300.;vec3 e=uLampC*(uLampP[i].w*k*k/(1.+q*.03)*smoothstep(.1,.6,d.y));float n=max(dot(wN,d),0.);
 #ifdef GROUND
   light+=e*n*.3;
 #else
   light+=e*(n*.9+.1);
 #endif
   vec3 vd=(viewMatrix*vec4(d,0.)).xyz,H=normalize(vd+V);spec+=e*n*min(ggx(max(dot(N,H),0.),max(n,.001),nv,ro),24.)*F0;}}
 vec3 R=inverseTransformDirection(reflect(-V,N),viewMatrix);
#ifdef WATER
 R.y=abs(R.y);
#endif
 vec3 env=envAt(R,ro);
#if defined(WATER)||defined(GROUND)
 if(mirK>.004){vec2 q=vMir.xy/vMir.w+mirO*vec2(.55,.8)/(1.+dist*.04);
   env=mix(env,toLin(texture2D(MIR,clamp(q,.002,.998),ro*7.).rgb),mirK);}
#endif
 float occ=mix(mix(.5,1.,sh),1.,smoothstep(.55,.15,ro));
#ifdef WATER
 #ifdef SEA
 float deep=max(vWP.y-sandH(vWP.xz),0.);
 #elif defined(CANAL)
 float deep=1.1;
 #else
 float pr=length(vPd-.5)*1.97,deep=max(1.35*(1.-pow(min(pr,1.),1.7))-.1,0.);
 #endif
 float fr=.025+.975*pow(1.-nv,4.2),up=max(dot(normalize(V),wUp),.18),dim=1.-exp(-deep/up*1.15);vec3 outL=(base*(uSun*(max(dot(wUp,L),0.)*sh*.6)+amb(1.)*.95)*dim*(1.-fr)+env*fr+spec);
 float A=1.-(1.-dim)*(1.-fr),foam=smoothstep(.05,.16,rip)*.5;
 #ifdef SEA
 { vec2 p=vWP.xz;float n1=texture2D(uWave,p*.17+uTime*vec2(.004,-.02)).x,n2=texture2D(uWave,p*.53-uTime*vec2(.01,.03)).y,c=sin(p.y*.21+p.x*.03+uSea.x);
   foam=max(foam,smoothstep(.2,.02,deep)*smoothstep(.44,.52,n1*.6+n2*.4+(.1-deep)*.5));                                   /* 推上沙灘的白邊 */
   foam=max(foam,smoothstep(.93,1.,c)*smoothstep(1.5,.7,deep)*smoothstep(.2,.45,deep)*smoothstep(.49,.58,n1*.45+n2*.55)*.85); /* 快到岸邊時碎掉的浪 */
   foam*=smoothstep(170.,60.,dist);if(dist<7.)foam*=mix(1.,smoothstep(.42,.55,texture2D(uWave,p*2.1+uTime*.01).x*.6+texture2D(uWave,p*4.7-uTime*.013).y*.4),smoothstep(7.,1.5,dist)*.75); } /* 靠近看時泡沫是碎的 */
 #endif
 vec3 white=vec3(.86)*(uSun*(max(dot(wUp,L),0.)*sh*.8)+amb(1.));outL=mix(outL/max(A,.02),white,foam);A=max(A,foam*.92);diffuseColor.a=A;
#else
 vec2 ab=brdf(ro,nv);vec3 outL=base*light+spec+env*(F0*ab.x+ab.y*(1.-.55*step(.5,ro)*(1.-me)))*occ;
#endif
 outL+=toLin(totalEmissiveRadiance)*1.35+alb*max(vSurf.z,0.)*(uNight*5.);
 gl_FragColor=vec4(toS(tone(outL)),diffuseColor.a);
`;
{let f=SL.fragmentShader;for(const q of['cube_uv_reflection_fragment','envmap_common_pars_fragment','envmap_physical_pars_fragment','lights_physical_pars_fragment'])f=swap(f,`#include <${q}>`,'');
 f=swap(f,'#include <clipping_planes_pars_fragment>',PARS);
 f=swap(f,'#include <alphatest_fragment>',`#ifdef CUT
 { vec2 z=vUv*float(CUT);float l=.5*log2(max(dot(dFdx(z),dFdx(z)),dot(dFdy(z),dFdy(z)))+1e-6);diffuseColor.a*=1.+max(l,0.)*.22;diffuseColor.a=clamp((diffuseColor.a-ALPHATEST)/max(fwidth(diffuseColor.a),.0001)+.5,0.,1.);if(diffuseColor.a<.02)discard; }
#else
 #include <alphatest_fragment>
#endif`);
 const a=f.indexOf('#include <lights_physical_fragment>'),e='gl_FragColor = vec4( outgoingLight, diffuseColor.a );',b=f.indexOf(e);if(a<0||b<0)throw Error('three.js 的著色器和預期不同');
 f=f.slice(0,a)+'#ifdef PRINT\n'+PRINT+'#else\n'+BODY+'\n#endif\n'+f.slice(b+e.length);if(!GL2)f=f.replace('textureCubeLodEXT(uEnv,r,ro*5.5)','textureCube(uEnv,r)');SL.fragmentShader=f}
Object.assign(SL.uniforms,U);

/* ---- 做材質 ----
   o:MeshStandardMaterial 的選項;K:種類 {GROUND 地面, WATER 水, CANAL 水圳, LEAF 樹葉, CUT 透明貼圖的大小, FUR 皮毛, MATTE 不反光, GRASS 看得到多遠} */
function lit(o,K={}){const m=new THREE.MeshStandardMaterial({roughness:.86,metalness:0,...o});for(const k in K)m.defines[k]=K[k]===1?'':K[k];m.defaultAttributeValues={surf:[0,0,0,1]};return m}
const twin=m=>{const n=m.clone();n.defines={...m.defines};n.defaultAttributeValues=m.defaultAttributeValues;return n};
/* 替顏色加上材質:粗糙度、金屬感、晚上自己發多少光。Geo 會把它寫進頂點,所以同一個 mesh 裡可以有鐵、有漆、有玻璃 */
const tag=(c,r=.86,m=0,g=0)=>{c.surf=[round(clamp((r-.86)*127,-127,127)),round(m*127),round(g*127),127];return c};

/* ---- 貼圖:從高低差算法線 ---- */
function normalOf(h,n,k,m=n){const d=new Uint8Array(n*m*4),q=(x,y)=>h[((y+m)%m)*n+(x+n)%n];for(let y=0;y<m;y++)for(let x=0;x<n;x++){const a=(q(x-1,y)-q(x+1,y))*k,b=(q(x,y+1)-q(x,y-1))*k,l=1/hypot(a,b,1),i=((m-1-y)*n+x)*4;d[i]=(a*l*.5+.5)*255;d[i+1]=(b*l*.5+.5)*255;d[i+2]=(l*.5+.5)*255;d[i+3]=255}return data(d,n,m)}
function data(d,n,m=n){const t=new THREE.DataTexture(d,n,m,THREE.RGBAFormat);t.wrapS=t.wrapT=THREE.RepeatWrapping;t.minFilter=THREE.LinearMipmapLinearFilter;t.magFilter=THREE.LinearFilter;t.generateMipmaps=true;t.anisotropy=8;t.needsUpdate=true;return t}
// 從 canvas 讀亮度當高低差
const heightOf=c=>{const w=c.width,h=c.height,d=c.getContext('2d').getImageData(0,0,w,h).data,o=new Float32Array(w*h);for(let i=0;i<o.length;i++)o[i]=d[i*4]/255;return o};
const hash=(a,b)=>{let h=Math.imul(a|0,374761393)+Math.imul(b|0,668265263)|0;h=Math.imul(h^h>>>13,1274126177);return((h^h>>>16)>>>0)/4294967296};
// 可以無縫重複的雜訊
function fbm(n,p0,oct,s=1){const o=new Float32Array(n*n);for(let k=0,p=p0,a=.5;k<oct;k++,p*=2,a*=.5)for(let y=0;y<n;y++)for(let x=0;x<n;x++){const u=x/n*p,v=y/n*p,i=floor(u),j=floor(v),f=u-i,g=v-j,A=f*f*(3-2*f),B=g*g*(3-2*g),h=(q,w)=>hash(q%p+k*57+s,w%p+k*31+s*7);const t=h(i,j)+(h(i+1,j)-h(i,j))*A,b=h(i,j+1)+(h(i+1,j+1)-h(i,j+1))*A;o[y*n+x]+=a*(t+(b-t)*B)}return o}
const lazy={};
const wave=()=>lazy.w||(lazy.w=normalOf(fbm(256,5,5,3),256,9));

/* ---- 每一格:把天色換成線性的光 ---- */
const lin=(o,c,k=1)=>o.setRGB(pow(c.r,2.2)*k,pow(c.g,2.2)*k,pow(c.b,2.2)*k),lum=c=>c.r*.2126+c.g*.7152+c.b*.0722,A=new THREE.Color,B=new THREE.Color,H=new THREE.Color,W=new THREE.Color(1,1,1);
function sky({sun,hemi,a,b,night,wet,rain,wind,time,map}){
 const s=pow(sun.intensity/.78,2.2)*1.38,h=pow(hemi.intensity/.54,2.2)*.42,dy=sun.userData.d.y;
 lin(U.uSun.value,sun.color,s);lin(U.uSkyA.value,a);lin(U.uSkyB.value,b);lin(H,hemi.color);{const l=max(.05,lum(H)),k=min(.55,night*.6);B.setRGB(l,l,l);H.lerp(B,k).multiplyScalar(pow(l,-.62));const m=lum(U.uSun.value);U.uSun.value.lerp(B.setRGB(m,m,m),k)} // 晚上眼睛會適應:不會全黑,也比較看不出顏色
 const n=(o,c,k)=>{o.copy(c);const l=max(lum(o),.002);return o.multiplyScalar(1/l).lerp(W,1-k).multiply(H).multiplyScalar(h)};
 n(U.uUp.value,U.uSkyA.value,.3);n(U.uHor.value,U.uSkyB.value,.3).multiplyScalar(.84);
 lin(A,hemi.groundColor);{const l=max(lum(A),.02);A.multiplyScalar(1/l).lerp(W,.62).multiplyScalar(pow(l,.6)*.62)}U.uDn.value.copy(A).multiply(H).multiplyScalar(h);B.copy(U.uSun.value).multiplyScalar(dy*.12);U.uDn.value.r+=B.r*.95;U.uDn.value.g+=B.g;U.uDn.value.b+=B.b*.86; // 地面反彈的光
 U.uGnd.value.copy(U.uDn.value).multiplyScalar(.55).add(A.copy(U.uSkyB.value).multiplyScalar(.12));
 U.uNight.value=night;U.uWet.value=wet;U.uRain.value=rain;U.uTime.value=time%4096;U.uWind.value=.05+clamp(wind/9)*.13;if(U.uWave.value===noWave)U.uWave.value=wave()}

/* ---- 近的那張陰影 ---- 只畫鏡頭附近,每公尺的格子是遠的那張的好幾倍 */
function closeSun(E){
 const {scene,sun}=E,s2=new THREE.DirectionalLight(0x000000,0),R=E.phone?0:1;s2.castShadow=true;s2.shadow.mapSize.setScalar(E.phone?512:2048);s2.shadow.bias=-.00009;s2.shadow.normalBias=.022;scene.add(s2,s2.target);sun.shadow.autoUpdate=s2.shadow.autoUpdate=false;
 const sc=s2.shadow.camera,f=new THREE.Vector3;let r0=0,on=false;s2.updateMatrixWorld();
 // 兩張陰影要畫的東西不一樣:近的那張不畫遠樹,近樹也只畫最近的幾棵
 const wrap=(l,fn)=>{const old=l.shadow.updateMatrices;l.shadow.updateMatrices=function(...a){old.apply(this,a);fn()}};wrap(sun,()=>E.trees(false));wrap(s2,()=>E.trees(true));
 return{light:s2,get on(){return on},
  /* cam:鏡頭;r:半徑(公尺),0 就關掉 */
  place(cam,r){on=R&&r>0;U.uNearK.value=on?1:0;if(!on)return;if(r!==r0){r0=r;sc.left=sc.bottom=-r;sc.right=sc.top=r;sc.near=1;sc.far=300;sc.updateProjectionMatrix()}
   const g=r*2/s2.shadow.mapSize.x*4,e=cam.matrixWorld.elements,d=sun.userData.d;f.set(cam.position.x-e[8]*r*.62,cam.position.y-e[9]*r*.62,cam.position.z-e[10]*r*.62);f.x=round(f.x/g)*g;f.y=round(f.y/g)*g;f.z=round(f.z/g)*g;
   s2.target.position.copy(f);s2.position.copy(f).addScaledVector(d,180);s2.target.updateMatrixWorld();s2.updateMatrixWorld()}}}
return{U,GL2,lit,twin,tag,sky,closeSun,normalOf,heightOf,fbm,data,hash,noCube,noMir};
})();
