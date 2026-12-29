/* 斷開的手腳。
   人身上:p.off 記哪一隻、斷到哪裡(1 = 手肘或膝蓋以下,2 = 整隻),身上那一節不畫,斷面蓋一塊深色的平面。
   掉下來的:兩三個質點用骨長連著,有重力、會彈、會滾、會停在斜坡和車上,也可以被熊叼著。4 分鐘後消失。
   低多邊形的樣子,只有一塊平的斷面。小孩不會。 */
window.TownLimbs=function(E){'use strict';
 const {S,THREE,scene,people,town,fx}=E,{hypot,min,max,abs,exp,sqrt,PI}=Math,add=(a,b,k=1)=>[a[0]+b[0]*k,a[1]+b[1]*k,a[2]+b[2]*k],sub=(a,b)=>[a[0]-b[0],a[1]-b[1],a[2]-b[2]],dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2],r3=v=>v.map(q=>+q.toFixed(3)),MAX=24,LIFE=240;
 const LIMB=['armL','armR','legL','legR'],bits=[],G=people.GEO,rnd=(a=1,b=-1)=>b+(a-b)*Math.random();
 const mesh=(g,n)=>{const o=people.inst(g,n);o.setColorAt(0,new THREE.Color(1,1,1));o.instanceColor.setUsage(THREE.DynamicDrawUsage);o.instanceMatrix.setUsage(THREE.DynamicDrawUsage);o.count=0;o.visible=false;return o},M={up:mesh(G.up,MAX),fore:mesh(G.fore,MAX),thigh:mesh(G.thigh,MAX),shin:mesh(G.shin,MAX),cut:mesh(G.cut,MAX)};
 // 現在這隻手(腳)的關節在哪裡
 function joints(p,part){const J=p.r?.J||people.joints(p),i=/R$/.test(part)?1:0;return part[0]==='a'?[J.sh[i],J.elb[i],J.wr[i]]:[J.hip[i],J.knee[i],J.ank[i]]}
 /* 斷開。lv:1 下半節、2 整隻;v:飛出去的速度;by:被誰叼著(沒有就掉在地上) */
 function cut(p,part,lv,v=[0,0,0],by=null,X=null){
  if(p.kid||!LIMB.includes(part))return null;const o=p.off=p.off||{},was=o[part]||0;if(was>=lv)return null;o[part]=lv;
  const J=X||joints(p,part).slice(was?0:lv===1?1:0,was?2:3).map(r3),b={p:p.fi,part,arm:part[0]==='a',from:was?0:lv===1?1:0,X:J.map(q=>[...q]),V:J.map((q,i)=>[v[0]+rnd()*.5,v[1]+rnd()*.4+.5*i*(by?0:1),v[2]+rnd()*.5]),by,t:0,calm:0,r:part[0]==='a'?.05:.07};b.L=b.X.slice(1).map((q,i)=>max(.1,hypot(...sub(q,b.X[i]))));bits.push(b);if(bits.length>MAX)bits.shift();return b}
 const sleep=b=>{b.calm=9;b.V.forEach(q=>q.fill(0))};
 function step(b,h){
  const n=b.X.length,old=b.X.map(q=>[...q]),hold=b.by&&E.mouth?.(b.by);if(b.by&&!hold){b.miss=(b.miss||0)+h;if(b.miss>1)b.by=null}
  for(let i=0;i<n;i++){b.V[i][1]-=9.8*h;for(let j=0;j<3;j++)b.X[i][j]+=b.V[i][j]*h}
  const N=[];for(let k=0;k<5;k++){if(hold)b.X[0]=[...hold];for(let i=1;i<n;i++){const d=sub(b.X[i],b.X[i-1]),l=hypot(...d)||1e-6,g=(l-b.L[i-1])/l,a=hold&&i===1?0:.5;for(let j=0;j<3;j++){b.X[i-1][j]+=d[j]*g*a;b.X[i][j]-=d[j]*g*(1-a)}}
   if(n===3){const d=sub(b.X[2],b.X[0]),l=hypot(...d)||1e-6,lo=(b.L[0]+b.L[1])*.45;if(l<lo)for(let j=0;j<3;j++){const g=(l-lo)/l*.25*d[j];b.X[0][j]+=hold?0:g;b.X[2][j]-=g}}
   if(k>1)for(let i=0;i<n;i++){const c=town.contact(...b.X[i],b.r,false);if(c){for(let j=0;j<3;j++)b.X[i][j]+=c[j]*c[3];N[i]=c}}}
  let top=0;for(let i=0;i<n;i++){const V=b.V[i],pre=V.slice();for(let j=0;j<3;j++)V[j]=(b.X[i][j]-old[i][j])/h;const c=N[i];if(c){const m=[c[0],c[1],c[2]],a=dot(pre,m),z=dot(V,m),out=a<-1.4?-a*.22:max(0,min(z,.3)),t=add(V,m,-z),k=exp(-9*h);for(let j=0;j<3;j++)V[j]=t[j]*k+m[j]*out;if(a<-1.6&&!b.thud){b.thud=true;E.cry?.(b.X[i],'fall',.35);if(b.t<8)E.drip?.(b.X[0],.05)}}top=max(top,hypot(...V))}
  b.calm=!hold&&N.length&&top<.22?b.calm+h:0}
 function update(dt){if(!(dt>0))return;for(let i=bits.length;i--;){const b=bits[i];b.t+=dt;if(b.t>LIFE+3){bits.splice(i,1);continue}if(b.to){const k=1-exp(-9*dt);let m=0;b.X.forEach((q,n)=>{for(let j=0;j<3;j++){const d=b.to[n][j]-q[j];q[j]+=d*k;m=max(m,abs(d))}});if(m<.004)b.to=null;b.calm=9;continue}if(b.by)b.calm=0;if(b.calm>.6){if(b.own){b.own=false;E.tell?.({e:'laid',q:[b.p,b.part,b.from,b.X.map(r3)]})}continue}const n=min(12,max(1,Math.ceil(dt*120)));for(let k=0;k<n;k++)step(b,dt/n);if(b.X.some(q=>!Number.isFinite(q[0])||q[1]<-6)){bits.splice(i,1);continue}if(b.t<7&&(b.d=(b.d||0)-dt)<0){b.d=.25+b.t*.12;E.drip?.(b.X[0],.02)}}}
 const RED=new THREE.Color(.36,.02,.018);
 function paint(cam){const n={up:0,fore:0,thigh:0,shin:0,cut:0},e=cam.position;
  for(const b of bits){const k=b.t>LIFE?max(.01,1-(b.t-LIFE)/3):1,p=people.folk[b.p],K=people.tall(p)*k,C=people.tint[b.p],d=sub(b.X[1],b.X[0]),f=abs(d[1])/(hypot(...d)||1)>.9?[1,0,0]:[0,1,0];if(hypot(b.X[0][0]-e.x,b.X[0][2]-e.z)>110)continue;
   for(let i=1;i<b.X.length;i++){const low=b.from+i-1>0,t=b.arm?low?'fore':'up':low?'shin':'thigh',o=M[t];people.bone(o,n[t],b.X[i-1],b.X[i],f,K);o.setColorAt(n[t]++,b.arm&&low?C[2]:C[b.arm?0:1])}
   people.bone(M.cut,n.cut,b.X[0],b.X[1],f,K*(b.arm?.72:1)*(b.from?.85:1));M.cut.setColorAt(n.cut++,RED)}
  for(const t in M){const o=M[t],q=n[t];if(q||o.count){o.count=q;o.visible=q>0;o.instanceMatrix.needsUpdate=o.instanceColor.needsUpdate=true}}}
 const drop=(ref,v)=>{for(const b of bits)if(b.by===ref){b.by=null;b.calm=0;if(v)b.V.forEach(q=>{for(let j=0;j<3;j++)q[j]=v[j]})}},num=(v,n)=>Array.isArray(v)&&v.length===n&&v.every(q=>Number.isFinite(q)&&abs(q)<2e3);
 // 停下來了:每台電腦各算各的,最後的位置照弄斷它的那台
 const laid=q=>{if(!Array.isArray(q)||!Array.isArray(q[3]))return;const b=bits.findLast(b=>b.p===q[0]&&b.part===q[1]&&b.from===q[2]);if(b&&q[3].length===b.X.length&&q[3].every(v=>num(v,3))){b.by=null;b.V.forEach(v=>v.fill(0));b.to=q[3]}};
 // 晚加入的人
 const all=()=>bits.map(b=>[b.p,b.part,b.from,b.X.map(r3),+b.t.toFixed(1)]);
 function take(L){if(!Array.isArray(L))return;bits.length=0;for(const q of L.slice(0,MAX)){const p=people.folk[q[0]];if(!p||p.kid||!LIMB.includes(q[1])||!Array.isArray(q[3])||q[3].length<2||q[3].length>3||!q[3].every(v=>num(v,3)))continue;const arm=q[1][0]==='a',b={p:q[0],part:q[1],arm,from:q[2]?1:0,X:q[3],V:q[3].map(()=>[0,0,0]),by:null,t:Math.min(LIFE,Math.max(0,+q[4]||0)),calm:0,r:arm?.05:.07};b.L=b.X.slice(1).map((v,i)=>max(.1,hypot(...sub(v,b.X[i]))));bits.push(b)}}
 return{cut,update,paint,bits,drop,laid,all,take,LIMB,joints,held:ref=>bits.find(b=>b.by===ref),clear(){bits.length=0}}
};
