/* 日期和天氣。
   天氣是「算出來的」:種子 S.T.seed、第幾天 S.T.day、幾點 S.T.hour 一樣,結果就一樣。所以連線時只要同步這三個數字,每個人的雲、雨、霧、閃電都相同,晚加入的人也直接接上。
   S.T.wx 是手動指定的天氣(0 自動),同樣會同步。
   雨絲的做法(繞著鏡頭循環的雨箱、依強度決定畫幾滴)改寫自 procedural-weather-threejs  https://github.com/CK42BB/procedural-weather-threejs
   MIT License  Copyright (c) 2026 Kingsley(授權條款與 index.html 開頭相同) */
(function(){'use strict';
const {floor,min,max,exp,sin,cos,PI,abs,hypot,round}=Math,clamp=(v,a=0,b=1)=>v<a?a:v>b?b:v,mix=(a,b,t)=>a+(b-a)*t,smooth=(a,b,x)=>{x=clamp((x-a)/(b-a));return x*x*(3-2*x)};
// 0~1 的固定亂數:同樣的種子和格子永遠一樣
const H=(s,i)=>{let t=Math.imul(s^s>>>15^Math.imul(i|0,0x9E3779B1),1|s);t=t+Math.imul(t^t>>>7,61|t)^t;t=Math.imul(t^t>>>14,0x2545F491);return((t^t>>>16)>>>0)/4294967296},wave=(s,x)=>{const i=floor(x),f=x-i,u=f*f*(3-2*f);return mix(H(s,i),H(s,i+1),u)};
/* 南台灣的一年:[雲多不多, 雷雨, 霧, 清晨幾度, 中午幾度] */
const YEAR=[[-.03,.15,.9,16,25],[-.01,.15,1,17,26],[.02,.3,.9,19,28],[.05,.5,.6,22,30],[.1,.8,.3,24,32],[.13,1,.1,26,33],[.1,1,.1,26,33],[.12,1,.1,26,33],[.07,.8,.2,25,32],[0,.4,.4,23,31],[-.03,.2,.7,20,29],[-.04,.15,.9,17,26]];
const NAME=['自動','晴','多雲','陰','雨','雷雨','霧'],SET=[null,{cloud:.12},{cloud:.5},{cloud:.7},{cloud:.86,rain:.62},{cloud:1,rain:1,storm:1},{cloud:.45,fog:1}];
const date=day=>new Date(day*864e5),month=day=>date(day).getUTCMonth();
const Sky={NAME,HOUR:50, // 遊戲裡一小時是 50 秒
 today:()=>floor((Date.now()-new Date().getTimezoneOffset()*6e4)/864e5),
 // 某一天某一刻的天氣:雲 0~1、雨 0~1、雷 0~1、霧 0~1、風(公尺/秒和方向)、溫度
 at(T,back=0){const x=T.day*24+T.hour-back,day=floor(x/24),h=x-day*24,s=T.seed>>>0,Y=YEAR[month(day)],f=SET[T.wx||0],swell=max(0,sin((h-11)/9*PI))*(h>11&&h<20?1:0);
  const raw=.445+(wave(s,x/8)-.5)*1.45+(wave(s^0x51ed,x/3)-.5)*.28+Y[0]+swell*Y[1]*.12;let cloud=clamp(raw),rain=smooth(.74,1.12,raw),storm=smooth(.95,1.12,raw)*mix(.5,1,Y[1]),fog=smooth(.52,.8,wave(s^0x7a3d,x/9))*smooth(2.5,5,h)*(1-smooth(7.5,10,h))*Y[2]*(1-rain)*1.1;
  if(f){cloud=f.cloud;rain=f.rain||0;storm=f.storm||0;fog=f.fog||0}fog=clamp(fog);
  const wa=wave(s^0x33c1,x/8)*4*PI,wind=.6+wave(s^0x1f7b,x/3)*2.4+rain*2.2+storm*4,sun=smooth(6,13,h)*(1-smooth(14.5,22,h)),temp=mix(Y[3],Y[4],sun)+(wave(s^0x6e21,x/24)-.5)*5-smooth(.45,.9,cloud)*2.6*sun-rain*2.4;
  return{cloud,rain,storm,fog,wind,dir:wa,temp}},
 // 地面有多濕:最近下過的雨慢慢乾
 wet(T){let w=0;for(let i=0;i<7;i++)w=max(w,smooth(0,.35,Sky.at(T,i*.3).rain)*(1-i/7));return w},
 name(w,h){return w.storm>.42?'雷雨':w.rain>.62?'大雨':w.rain>.2?'雨':w.rain>.03?'小雨':w.fog>.35?'霧':w.cloud>.62?'陰':w.cloud>.44?'多雲':w.cloud>.3?(h>=6&&h<18?'晴時多雲':'少雲'):'晴'},
 icon(w,h){const n=Sky.name(w,h);return n==='雷雨'?'storm':/雨/.test(n)?'rain':n==='霧'?'fog':n==='陰'||n==='多雲'?'cloud':n==='晴'?h>=5.6&&h<18.4?'sun':'moon':h>=5.6&&h<18.4?'part':'night'},
 date(day){const d=date(day);return{y:d.getUTCFullYear(),m:d.getUTCMonth()+1,d:d.getUTCDate(),w:'日一二三四五六'[d.getUTCDay()]}},
 // 閃電:每 5.5 秒一格,這一格有沒有、什麼時候、落在哪裡。t 是遊戲從頭算起的秒數
 bolt(T,i,storm){if(!(storm>.3)||H(T.seed^0x9b1,i)>.2+.42*storm)return null;const a=H(T.seed^0x9b2,i)*2*PI,r=180+620*H(T.seed^0x9b3,i);return{t:i*5.5+H(T.seed^0x9b4,i)*4,x:cos(a)*r,z:sin(a)*r,s:i}},SLOT:5.5};
const Win=typeof window==='undefined'?{}:window;Win.TownSky=Sky;if(typeof module!=='undefined'&&module.exports)module.exports=Sky;

/* ============ 畫面和聲音 ============ */
Win.TownWeather=function(E){
 const {S,THREE,scene,cam,sky,sun,hemi,road,pave,cloud:far,MID}=E,T=S.T,C=h=>new THREE.Color(h),calm=matchMedia('(prefers-reduced-motion:reduce)').matches;
 const now={...Sky.at(T),wet:0,g:0,flash:0},goal={...now};let first=true,scan=0,clock=0,seen=-1,hit=null,nf0=0,base=.5,quiet=true;const last=new THREE.Vector3(),vel=[0,0,0],rel=new THREE.Vector3();
 /* ---- 雲:天空球上兩層流動的雜訊 ---- */
 const noise=(()=>{const n=128,d=new Uint8Array(n*n*4),v=(x,y,p,s)=>{const i=floor(x),j=floor(y),f=x-i,g=y-j,a=f*f*(3-2*f),b=g*g*(3-2*g),q=(u,w)=>H(s,(((u%p)+p)%p)*131+((w%p)+p)%p);return mix(mix(q(i,j),q(i+1,j),a),mix(q(i,j+1),q(i+1,j+1),a),b)};for(let y=0;y<n;y++)for(let x=0;x<n;x++){let s=0,a=.5;for(let o=0,p=4;o<5;o++,p*=2,a*=.5)s+=a*v(x/n*p,y/n*p,p,77+o);const k=(y*n+x)*4;d[k]=d[k+1]=d[k+2]=clamp((s/.97-.5)*1.5+.5)*255;d[k+3]=255}const t=new THREE.DataTexture(d,n,n,THREE.RGBAFormat);t.wrapS=t.wrapT=THREE.RepeatWrapping;t.minFilter=THREE.LinearMipmapLinearFilter;t.magFilter=THREE.LinearFilter;t.generateMipmaps=true;t.needsUpdate=true;return t})();
 const U=sky.material.uniforms;Object.assign(U,{N:{value:noise},cov:{value:0},veil:{value:0},fl:{value:0},cl:{value:C(0xffffff)},cd:{value:C(0x9aa3ad)},o1:{value:new THREE.Vector2()},o2:{value:new THREE.Vector2()}});
 sky.material.fragmentShader='varying vec3 d;uniform vec3 a,b,s,c,cl,cd;uniform sampler2D N;uniform float cov,veil,fl;uniform vec2 o1,o2;void main(){vec3 n=normalize(d);float t=pow(clamp(n.y*1.5,0.,1.),.6);float k=max(dot(n,s),0.);vec3 q=mix(b,a,t)+c*(pow(k,350.)*1.2+pow(k,9.)*.18);if(cov>.01&&n.y>0.){vec2 p=n.xz/(n.y+.14);float f=texture2D(N,p*.09+o1).r*.6+texture2D(N,p*.27+o2).r*.28+texture2D(N,p*.8+o2*1.7).r*.12,e=1.02-cov*1.05,m=smoothstep(e,e+.26,f)*smoothstep(0.,.15,n.y);q=mix(q,mix(cl,cd,clamp((f-e)*1.7,0.,1.)),m*.94);}q=mix(q,b,veil*(1.-.18*t));gl_FragColor=vec4(q+fl*vec3(.55,.6,.75)*(.35+.65*t),1.);}';sky.material.needsUpdate=true;
 /* ---- 濕掉的路:變深、斜著看會映出天空 ---- */
 const WU={wet:{value:0},wsky:{value:C(0x8899aa)}};
 for(const m of[road,pave]){m.onBeforeCompile=s=>{Object.assign(s.uniforms,WU);s.vertexShader='varying vec3 wV,wN;varying vec2 wP;\n'+s.vertexShader.replace('#include <project_vertex>','#include <project_vertex>\n wV=mvPosition.xyz;wN=(viewMatrix*vec4(0.,1.,0.,0.)).xyz;wP=(modelMatrix*vec4(transformed,1.)).xz;');s.fragmentShader='varying vec3 wV,wN;varying vec2 wP;uniform float wet;uniform vec3 wsky;\n'+s.fragmentShader.replace('#include <fog_fragment>','if(wet>.01){float gr=smoothstep(.015,.09,vColor.g-max(vColor.r,vColor.b)),wt=wet*(1.-.8*gr);float nv=clamp(dot(normalize(-wV),wN),0.,1.),fr=pow(1.-nv,4.),pd=smoothstep(.1,.75,sin(wP.x*.83+sin(wP.y*.41)*1.7)*sin(wP.y*.67+sin(wP.x*.37)*1.9));gl_FragColor.rgb=mix(gl_FragColor.rgb*(1.-.36*wt),wsky,wt*(.05+.34*fr+pd*(.1+.4*fr)));}\n#include <fog_fragment>')};m.needsUpdate=true}
 /* ---- 雨絲 ---- */
 const N=E.phone?900:4200,BOX=[26,17,26],rg=new THREE.BufferGeometry(),A=new Float32Array(N*16),K=new Float32Array(N*8),I=new Uint32Array(N*6);for(let i=0;i<N;i++){const q=[H(5,i*4),H(5,i*4+1),H(5,i*4+2),(i+.5)/N];for(let j=0;j<4;j++){A.set(q,(i*4+j)*4);K[(i*4+j)*2]=j%2?1:-1;K[(i*4+j)*2+1]=j>1?1:0}I.set([0,1,2,2,1,3].map(v=>v+i*4),i*6)}
 rg.setAttribute('position',new THREE.BufferAttribute(new Float32Array(N*12),3));rg.setAttribute('a',new THREE.BufferAttribute(A,4));rg.setAttribute('k',new THREE.BufferAttribute(K,2));rg.setIndex(new THREE.BufferAttribute(I,1));
 const RU={eye:{value:new THREE.Vector3()},off:{value:new THREE.Vector3()},rel:{value:rel},box:{value:new THREE.Vector3(...BOX)},amt:{value:0},col:{value:C(0xb9c8d6)},al:{value:.4}},rain=new THREE.Mesh(rg,new THREE.ShaderMaterial({transparent:true,depthWrite:false,side:THREE.DoubleSide,uniforms:RU,vertexShader:'attribute vec4 a;attribute vec2 k;uniform vec3 eye,off,rel,box;uniform float amt;varying float v;void main(){vec3 p=mod(a.xyz*box+off-eye,box)-box*.5;float l=length(p);float w=mix(.0028,.0062,clamp(l/9.,0.,1.));vec3 e=p-rel*k.y,s=normalize(cross(rel,p+vec3(1e-3)));v=step(a.w,amt)*smoothstep(12.5,7.,length(p.xz))*smoothstep(.8,2.4,l)*(1.-.55*k.y);gl_Position=v<=0.?vec4(2.,2.,2.,1.):projectionMatrix*viewMatrix*vec4(eye+e+s*w*k.x,1.);}',fragmentShader:'uniform vec3 col;uniform float al;varying float v;void main(){gl_FragColor=vec4(col,v*al);}'}));rain.frustumCulled=false;rain.visible=false;rain.renderOrder=3;scene.add(rain);
 /* ---- 雨打在地上的水花 ---- */
 const NS=72,ring=new THREE.RingGeometry(.72,1,9).rotateX(-PI/2),spl=new THREE.InstancedMesh(ring,new THREE.MeshBasicMaterial({color:0xdfe9f2,transparent:true,opacity:.42,depthWrite:false}),NS),drops=Array.from({length:NS},(_,i)=>({t:-i/NS*.4,p:null})),M4=new THREE.Matrix4();spl.frustumCulled=false;spl.count=0;spl.visible=false;spl.renderOrder=2;scene.add(spl);
 function splash(dt){const f=E.floor?.(),on=now.rain>.05&&f&&!E.phone;if(!on){spl.visible=false;return}const e=cam.position,n=round(NS*clamp(now.rain*1.2+.2));let c=0;for(let i=0;i<n;i++){const o=drops[i];o.t+=dt;if(o.t>.34||!o.p){if(o.t<0&&!o.p)continue;const a=Math.random()*2*PI,r=.5+Math.random()**.7*9,x=e.x+cos(a)*r,z=e.z+sin(a)*r,g=f(x,z,e.y+1.5);o.t=0;o.p=e.y-g.y<9&&g.n[1]>.8?[x,g.y+.012,z]:null;if(!o.p){o.t=.2;continue}}const u=o.t/.34,s=(.01+.05*u)*(u<.75?1:(1-u)*4);M4.makeScale(s,1,s).setPosition(...o.p);spl.setMatrixAt(c++,M4)}spl.count=c;spl.visible=c>0;spl.instanceMatrix.needsUpdate=true}
 /* ---- 閃電 ---- */
 const bg=new THREE.BufferGeometry();bg.setAttribute('position',new THREE.BufferAttribute(new Float32Array(9*80*6),3));const boltM=new THREE.Mesh(bg,new THREE.MeshBasicMaterial({color:0xf2f4ff,transparent:true,fog:false,side:THREE.DoubleSide,depthWrite:false}));boltM.frustumCulled=false;boltM.visible=false;scene.add(boltM);
 function strike(b){const P=bg.attributes.position.array;let n=0,q=0;const R=()=>H(b.s^0x5bd1,q++),x0=MID.x+b.x,z0=MID.z+b.z,e=cam.position,sx=-(z0-e.z),sz=x0-e.x,sl=hypot(sx,sz)||1,D=hypot(x0-e.x,z0-e.z),seg=(a,c,w)=>{if(n>P.length-18)return;const X=sx/sl*w,Z=sz/sl*w;for(const[p,s]of[[a,-1],[a,1],[c,1],[a,-1],[c,1],[c,-1]]){P[n++]=p[0]+X*s;P[n++]=p[1];P[n++]=p[2]+Z*s}},run=(p,h,w,k)=>{while(p[1]>h){const c=[p[0]+(R()-.5)*34,p[1]-9-R()*17,p[2]+(R()-.5)*34];seg(p,c,w);if(k&&R()<.24)run(c,c[1]-50-R()*60,w*.45,0);p=c}};run([x0+(R()-.5)*120,330,z0+(R()-.5)*120],0,max(.5,D*.0022),1);bg.setDrawRange(0,n/3);bg.attributes.position.needsUpdate=true;hit={...b,d:hypot(D,120),at:clock};boom(hit.d)}
 /* ---- 聲音:雨聲一直循環,雷聲依距離晚到 ---- */
 let snd=null;const ctx=()=>{const s=E.sound?.();return s?.ctx&&s.on?s:null};
 function audio(t){const s=E.sound?.();if(!s?.ctx)return;if(!snd||snd.c!==s.ctx){const c=s.ctx,l=(type,f,q)=>{const n=c.createBufferSource(),e=c.createBiquadFilter(),g=c.createGain();n.buffer=s.noise;n.loop=true;e.type=type;e.frequency.value=f;e.Q.value=q;g.gain.value=0;n.connect(e);e.connect(g);g.connect(s.out);n.start(0,Math.random());return g};snd={c,hiss:l('highpass',2600,.4),body:l('bandpass',780,.5),low:l('lowpass',190,.6)}}const v=quiet||s.quiet?0:now.rain,k=snd.c.currentTime;snd.hiss.gain.setTargetAtTime(v*.055,k,.5);snd.body.gain.setTargetAtTime(v*v*.1+v*.02,k,.5);snd.low.gain.setTargetAtTime((quiet?0:clamp((now.wind-3)/7))*.16,k,.8)}
 function boom(d){setTimeout(()=>{const s=ctx();if(!s||s.quiet||quiet)return;const v=clamp(1.15-d/1000,.12,1),near=clamp(1-d/420);if(near>0){s.puff(1500,.22,.32*near,.5,.3);s.puff(420,.5,.5*near,.5,.4)}for(const[t,f,l,g]of[[0,95,1.5,.75],[.5,70,1.9,.5],[1.3,55,2.4,.34]])setTimeout(()=>ctx()&&!s.quiet&&!quiet&&s.puff(f,l,g*v,.7,.6),t*1000)},min(4,d/340)*1000)}

 /* ---- 每一格 ---- */
 function update(dt,on){
  quiet=!on;if((scan-=dt)<0||first){scan=.2;Object.assign(goal,Sky.at(T));goal.wet=Sky.wet(T)}const k=first?1:1-exp(-dt*.75);first=false;for(const q of['cloud','rain','storm','fog','wind','temp','wet'])now[q]+=(goal[q]-now[q])*k;now.dir=goal.dir;now.g=smooth(.38,.82,now.cloud);
  const t=T.day*1200+T.hour*50,i=floor(t/Sky.SLOT);if(seen<0||abs(i-seen)>2)seen=i;const b=Sky.bolt(T,i,goal.storm);if(b&&t>=b.t&&t<b.t+1&&hit?.s!==b.s)strike(b);seen=i;clock+=dt;
  let fl=0;if(hit){const u=clock-hit.at;fl=u<1?(exp(-u*13)+(u>.14?.75*exp(-(u-.14)*15):0)+(u>.3?.35*exp(-(u-.3)*9):0))*clamp(1.25-hit.d/1100,.25,1):0;if(calm)fl*=.18;boltM.visible=u<.34&&(u<.09||u>.13);boltM.material.opacity=clamp(1.1-u*2.6);if(u>=1){hit=null;boltM.visible=false}}now.flash=fl;U.fl.value=fl*.5;hemi.intensity=base+fl*.55;
  const w=[cos(now.dir)*now.wind,sin(now.dir)*now.wind];U.o1.value.set((t*.00016)%1,(t*.00009)%1);U.o2.value.set((t*.00031)%1,(-t*.00012)%1);
  // 雨:鏡頭飛得快的時候雨絲會往後倒
  const e=cam.position;if(dt>0){const f=1-exp(-dt*9),v=[e.x-last.x,e.y-last.y,e.z-last.z].map(q=>q/dt);if(hypot(...v)<90)for(let j=0;j<3;j++)vel[j]+=(v[j]-vel[j])*f}last.copy(e);const a=clamp(now.rain);rain.visible=a>.015&&e.y<260;if(rain.visible){const V=[w[0]*.7,-9.4,w[1]*.7];['x','y','z'].forEach((q,j)=>{RU.off.value[q]=((RU.off.value[q]+V[j]*dt)%BOX[j]+BOX[j])%BOX[j];rel[q]=(V[j]-vel[j]*.8)*.026});RU.eye.value.copy(e);RU.amt.value=smooth(0,1,a)*.9*E.detail()+.06*min(1,a*8);RU.al.value=mix(.3,.46,a)*mix(1,.62,nf0);RU.col.value.copy(U.b.value).lerp(C(0xffffff),.34)}
  splash(dt);audio()}
 /* 由 daylight 呼叫:把當下的天色改成現在的天氣。回傳要開多少燈(0~1) */
 function tint(nf,day){
  nf0=nf;const g=now.g,r=now.rain,s=now.storm,f=now.fog,dk=1-.3*r-.32*s,m=(a,b,t)=>a.lerp(b,t),gt=C(0x8794a3).lerp(C(0x0d1119),nf).multiplyScalar(dk),gh=C(0xb7c1c9).lerp(C(0x1a1f2a),nf).multiplyScalar(dk+.06*s),fh=C(0xd3dade).lerp(C(0x20252f),nf),a=C(0).copy(U.a.value),b=C(0).copy(U.b.value);
  m(a,gt,g*.9);m(b,gh,g*.9);m(b,fh,f*.85);U.a.value=a;U.b.value=b;U.c.value=C(0).copy(U.c.value).multiplyScalar((1-g)*(1-f*.8));U.cov.value=clamp(now.cloud*.95-.05);U.veil.value=clamp(f*1.1);U.cl.value=C(0xffffff).lerp(gh,.25+.75*g).lerp(C(0x2a3244),nf*.85);U.cd.value=C(0xa9b2bc).lerp(gt,.4+.6*g).lerp(C(0x141a26),nf*.85).multiplyScalar(1-.25*s);
  scene.fog.color=b;sun.intensity*=(1-.72*g)*(1-.5*f);hemi.intensity*=1+.1*g+.12*f-.3*s-.12*r;base=hemi.intensity;WU.wet.value=now.wet;WU.wsky.value=C(0).copy(b).lerp(a,.35);
  if(far){far.material.color.lerp(C(0),g);far.material.emissive.lerp(b,g);far.visible=g<.9&&f<.3}
  return max(nf,clamp((g*.18+r*.24+s*.34+f*.3)*(day?1:.4)))}
 // 看得多遠:[霧從哪裡開始, 到哪裡全白] 的倍率
 const haze=map=>{const k=map?.3:1,v=1-clamp(.62*now.rain+.16*now.storm)*k,f=now.fog*k;return[mix(v,.008,f)*mix(1,.35,now.rain*k),mix(v,.085,smooth(0,1,f))]};
 return{now,goal,update,tint,haze,get name(){return Sky.name(goal,T.hour)},get icon(){return Sky.icon(goal,T.hour)},sunny:()=>1-.85*now.g,reset(){first=true},get hit(){return hit},rain,Sky}};
})();
