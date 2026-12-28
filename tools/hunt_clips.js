/* 貓抓鳥、吃鳥的動作,自己做的(不是從模型檔來的)。用 tools/make_hunt.py 執行,輸出 GLB 和 cat/tabby-hunt.glb.js。
   做法:先取原本動作的一格當底,再照時間表移動骨盆、讓嘴巴去碰目標、把腳掌固定在指定的位置(兩節 IK),最後把結果烤成 60 FPS 的關鍵影格。
   單位是模型單位(貓的肩高大約 0.4),+z 是前方、+x 是左邊。 */
window.HUNT_CLIPS=(model,PET)=>{'use strict';
 const{Q,Body,POSE:S,math:{clamp,mix,smooth}}=PET,{sin,cos,PI,hypot,min,max,abs}=Math,P=model.profile,B=new Body(model),id=model.id,pose=model.pose(),tmp=model.pose(),TAU=PI*2;
 const b={pelvis:id[P.pelvis],spine:P.spine.map(n=>id[n]),neck:id[P.neck],head:id[P.head],ears:P.ears.map(n=>id[n])},legs=P.legs.map(l=>({a:id[l.a],b:id[l.b],c:id[l.c],paw:id[l.paw]}));for(const l of legs)l.hinge=B.hinge(l.a,l.b,l.c);
 B.fk(model.pose());const HEAD=B.rot(b.head),MOUTH=[0,-.034,.163],rotX=a=>Q.axis(1,0,0,a),rotY=a=>Q.axis(0,1,0,a),rotZ=a=>Q.axis(0,0,1,a),sub=(p,q)=>p.map((v,i)=>v-q[i]),add=(p,q,k=1)=>p.map((v,i)=>v+q[i]*k),lerp=(p,q,t)=>p.map((v,i)=>mix(v,q[i],t));
 // 時間表:[[時間,值],…],值可以是數字或陣列;兩點之間慢進慢出
 const key=(L,t)=>{let i=0;while(i<L.length-2&&t>L[i+1][0])i++;const[a,p]=L[i],[c,q]=L[i+1],u=smooth(0,1,(t-a)/(c-a||1));return typeof p==='number'?mix(p,q,u):lerp(p,q,u)};
 const wave=(t,a,c,f,fade=.12)=>t<a||t>c?0:sin((t-a)*TAU*f)*smooth(a,a+fade,t)*(1-smooth(c-fade,c,t));
 /* 擺一格。o:{base:[[動作,時間],…權重], hips:[x,y,z] 骨盆位移, tilt:[俯仰,偏轉,側傾], bend:脊椎往下彎, mouth:嘴巴要在哪, face:[俯仰,偏轉,側傾], paws:{0:[x,y,z]…}, curl:{0:角度} 腳掌往內勾, ears } */
 function frame(o){
  const[n,t]=o.base;model.sample(model.clips[n],t%model.clips[n].duration,pose);if(o.into){const[c,s,w]=o.into;model.sample(model.clips[c],s%model.clips[c].duration,tmp);model.blend(pose,tmp,w)}
  B.fk(pose);const feet=legs.map(l=>B.pos(l.paw)),sole=legs.map(l=>B.rot(l.paw));
  if(o.tilt)B.turn(b.pelvis,Q.mul(rotY(o.tilt[1]),Q.mul(rotX(o.tilt[0]),rotZ(o.tilt[2]))));if(o.hips)B.shift(b.pelvis,o.hips);
  if(o.bend)b.spine.forEach((i,k)=>{const v=Array.isArray(o.bend)?o.bend[k]:o.bend/2;B.turn(i,Array.isArray(v)?Q.mul(rotY(v[1]),rotX(v[0])):rotX(v))});
  if(o.mouth){const R=Q.mul(rotY(o.face[1]),Q.mul(rotX(o.face[0]),rotZ(o.face[2]))),want=Q.mul(R,HEAD),at=sub(o.mouth,Q.rot(R,MOUTH));
   for(let k=0;k<14;k++)for(const[i,w]of[[b.neck,.8],[b.spine[1],.3],[b.spine[0],.18]]){const c=B.pos(i),q=Q.fromTo(sub(B.pos(b.head),c),sub(at,c));B.turn(i,Q.part(q,w))}
   B.turn(b.head,Q.mul(want,Q.inv(B.rot(b.head))))}
  legs.forEach((l,k)=>{const T=o.paws?.[k]||feet[k],p=B.pos(l.paw),C=B.pos(l.c);B.reach(l.a,l.b,l.c,l.hinge,add(C,sub(T,p)));if(o.curl?.[k])B.turn(l.paw,rotX(o.curl[k]));else B.turn(l.paw,Q.mul(sole[k],Q.inv(B.rot(l.paw))))}); // 沒有要勾的腳掌保持平貼地面
  if(o.ears)b.ears.forEach((i,k)=>B.turn(i,Q.mul(rotY(o.ears*(k?-1:1)),rotX(-abs(o.ears)*.5))));
  // 換回每根骨頭相對父骨頭的姿勢
  const out=new Float32Array(model.N*7),{parent}=model;for(let i=0;i<model.N;i++){const p=parent[i];let q=B.rot(i),v=B.pos(i);if(p>=0){const iq=Q.inv(B.rot(p));q=Q.mul(iq,q);v=Q.rot(iq,sub(v,B.pos(p))).map((x,j)=>x/B.gs[p*3+j])}out.set(v,i*7);out.set(Q.norm(q),i*7+3)}return out}
 const bake=(name,T,f,fps=60)=>{const n=Math.round(T*fps),F=[];for(let i=0;i<=n;i++)F.push(frame(f(i/fps,T)));
  const nodes={};for(let k=0;k<model.N;k++){const v=[],r=[];let dv=0,dr=0;for(let i=0;i<=n;i++){const x=Array.from(F[i].subarray(k*7,k*7+3)),q=Array.from(F[i].subarray(k*7+3,k*7+7));if(i){const p=r.slice(-4);if(p[0]*q[0]+p[1]*q[1]+p[2]*q[2]+p[3]*q[3]<0)for(let j=0;j<4;j++)q[j]*=-1}v.push(...x);r.push(...q)}
   for(let j=0;j<3;j++)for(let i=0;i<=n;i++)dv=max(dv,abs(v[i*3+j]-model.bind[k*S+j]));for(let j=0;j<4;j++)for(let i=0;i<=n;i++)dr=max(dr,abs(abs(r[i*4+j])-abs(model.bind[k*S+3+j])));
   if(dv>1e-5||dr>1e-5)nodes[model.names[k]]={...(dv>1e-5?{t:v}:{}),...(dr>1e-5?{r}:{})}}return{name,duration:n/fps,fps,count:n+1,nodes}};
 const FL=[.104,.051,.221],FR=[-.104,.051,.221],BL=[.082,.051,-.233],BR=[-.082,.051,-.233],lift=(p,q,t,a,c,h)=>{const u=clamp((t-a)/(c-a)),s=smooth(0,1,u),r=lerp(p,q,s);r[1]+=sin(u*PI)*h;return r};
 return[
  /* 撲之前扭屁股:頭和前腳不動,骨盆左右晃,後腳輪流踩 */
  bake('Wiggle',1.4,(t,T)=>{const a=t/T*TAU*4,s=sin(a);return{base:['CrouchIdle',0],hips:[.021*s,.012,.02],tilt:[.05,.1*s,.07*s],bend:[[.1,-.07*s],[.06,-.05*s]],mouth:[0,.262,.42],face:[.08,0,0],ears:.12,paws:{0:FL,1:FR,2:[BL[0],BL[1]+max(0,s)*.022,BL[2]],3:[BR[0],BR[1]+max(0,-s)*.022,BR[2]]}}}),
  /* 按住 → 低頭咬 → 甩幾下 → 叼起來站好。獵物在嘴巴正前方 z=.40 的地上 */
  bake('Catch',1.75,t=>{const up=smooth(1.05,1.7,t),prey=[0,.066,.41],sh=wave(t,.56,1.12,6.2,.1);
   const mouth=key([[0,[0,.32,.41]],[.17,[0,.35,.38]],[.31,prey],[.48,prey],[.62,[0,.27,.43]],[1.1,[0,.33,.43]],[1.75,[0,.435,.423]]],t),yaw=.5*sh,k=1-up;
   return{base:['Idle',0],hips:[0,key([[0,-.02],[.2,-.03],[.5,-.045],[.75,-.03],[1.1,-.015],[1.7,0]],t),key([[0,.02],[.3,.05],[.55,.045],[.85,.01],[1.7,0]],t)],tilt:[key([[0,.1],[.3,.2],[.48,.19],[.72,.05],[1.1,.02],[1.65,0]],t),.05*sh,.05*sh],bend:key([[0,.06],[.3,.13],[.48,.12],[.72,.02],[1.65,0]],t),
    mouth:up<1?add(mouth,[.075*sh,0,-.02*abs(sh)]):null,face:[key([[0,.6],[.17,.45],[.31,.95],[.48,.95],[.62,.4],[1.1,.15],[1.7,0]],t),yaw,.35*sh],ears:.28*k,
    paws:{0:t<.72?[.05,.058-.007*smooth(.2,.3,t),.41]:lift([.05,.051,.41],FL,t,.72,.94,.05),1:t<.9?[-.05,.058-.007*smooth(.2,.3,t),.41]:lift([-.05,.051,.41],FR,t,.9,1.12,.05),2:BL,3:BR}}}),
  /* 趴著吃:啃 → 扯 → 抬頭嚼 → 換邊再來 → 吞下去。頭尾相接可以一直循環 */
  bake('Feast',5.2,(t,T)=>{const D=[0,.07,.405],gn=wave(t,.02,.52,4.6,.08)+wave(t,2.28,2.72,4.6,.08),ch=wave(t,.98,1.88,3.4,.1)+wave(t,3.12,4.12,3.4,.1),br=sin(t/T*TAU*2)*.004;
   const m=key([[0,D],[.52,D],[.76,[.05,.12,.385]],[.95,[.045,.205,.36]],[1.9,[.02,.215,.365]],[2.28,[-.02,.072,.4]],[2.7,[-.02,.072,.4]],[2.94,[-.06,.125,.38]],[3.12,[-.05,.21,.355]],[3.6,[.02,.25,.36]],[4.12,[.03,.25,.36]],[4.42,[0,.285,.35]],[4.66,[0,.235,.36]],[5.2,D]],t),
    f=key([[0,[.95,0,.12]],[.52,[.95,0,.12]],[.76,[.62,.3,.42]],[.95,[.3,.2,.3]],[1.9,[.34,.05,.05]],[2.28,[.92,-.08,-.3]],[2.7,[.92,-.08,-.3]],[2.94,[.62,-.36,-.5]],[3.12,[.28,-.22,-.28]],[3.6,[.12,.32,0]],[4.12,[.12,.42,.05]],[4.42,[-.24,.08,0]],[4.66,[.3,0,0]],[5.2,[.95,0,.12]]],t);
   return{base:['CrouchIdle',0],hips:[.01*sin(t/T*TAU),-.022+br,.0],tilt:[-.03,0,0],bend:.03,mouth:add(m,[0,.012*gn+.006*ch,.008*gn]),face:[f[0]+.09*ch+.1*gn,f[1]+.1*gn,f[2]+.05*ch],ears:.1,paws:{0:[.052,.051,.4],1:[-.052,.051,.388],2:BL,3:BR}}}),
  /* 坐著洗臉:舔腳掌幾下,往臉和耳朵抹兩次 */
  bake('Groom',3.8,(t,T)=>{const lick=wave(t,.35,1.5,2.7,.15)+wave(t,2.15,2.75,2.7,.12),wipe=max(smooth(1.55,1.75,t)*(1-smooth(1.95,2.1,t)),smooth(2.8,3,t)*(1-smooth(3.2,3.4,t))),lean=.014;
   const paw=key([[0,[.055,.285,.3]],[1.5,[.055,.285,.3]],[1.75,[.14,.44,.275]],[1.95,[.1,.33,.33]],[2.12,[.055,.285,.3]],[2.76,[.055,.285,.3]],[3,[.142,.468,.26]],[3.22,[.1,.34,.33]],[3.42,[.055,.285,.3]],[3.8,[.055,.285,.3]]],t);
   return{base:['SitIdle',0],hips:[-lean,0,0],tilt:[0,0,.03],mouth:[mix(.035,.0,wipe),mix(.322,.4,wipe)+.014*lick,mix(.315,.335,wipe)],face:[mix(.55,.3,wipe)+.16*lick,mix(.1,-.2,wipe),mix(.05,-.3,wipe)],ears:.14*wipe,paws:{0:paw,1:[-.07,.051,.176],2:null,3:null},curl:{0:mix(-1.15,-.75,wipe)}}})
 ]};
