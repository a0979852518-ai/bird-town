/* 被車撞。玩家的貓、麻雀、老鷹共用。
   車一格會走半公尺,所以不是看「現在有沒有重疊」,而是看車從上一格開到這一格的路上有沒有掃到身體,再快也不會穿過去。
   撞到以後照真實的碰撞算:車重太多,速度幾乎不變;動物被帶到車速再彈出去一點。車頭撞到的位置決定往哪邊飛,低的保險桿先掃到腳,所以身體會往車頭方向翻。 */
window.TownCrash=function(E){'use strict';
 const {S}=E,{hypot,sin,cos,min,max,abs,exp,round,random}=Math,clamp=(v,a=0,b=1)=>v<a?a:v>b?b:v,add=(a,b,k=1)=>[a[0]+b[0]*k,a[1]+b[1]*k,a[2]+b[2]*k],sub=(a,b)=>[a[0]-b[0],a[1]-b[1],a[2]-b[2]],dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2],cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]],unit=a=>{const l=hypot(...a)||1;return a.map(v=>v/l)};
 // 會撞到人的部分:[左右一半的寬, 底, 頂, 後, 前]。保險桿下緣算到離地 5 公分,麻雀才不會從車底鑽過去。up:撞上去往上帶多少(引擎蓋斜的帶得多,公車平的帶得少)
 const CAR={hit:[[.9,.05,.82,-2.12,2.12],[.75,.8,1.1,-1.17,.82],[.7,1.08,1.42,-1,.45]],up:[1.3,.6]},TYPE={car:CAR,taxi:CAR,truck:{hit:[[.86,.05,1.9,.67,2.33],[.87,.05,1.17,-2.45,.75]],up:[1.4,.42]},bus:{hit:[[1.25,.05,2.83,-4.95,4.95]],up:[1.4,.36]},scooter:{hit:[[.2,.03,.9,-.75,.75],[.22,.8,1.7,-.43,-.07]],up:[1.3,.46]}},NAME={car:'汽車',taxi:'計程車',truck:'貨車',bus:'公車',scooter:'機車'};
 // 每種動物:safe 以下只是被推開,deadly 滿血也會死(公尺/秒);e 彈性;up 往上飛的程度(越重越低)
 const BODY={cat:{safe:2.4,deadly:9,e:.24,up:1.15},bird:{safe:1.8,deadly:7.5,e:.3,up:1.1},eagle:{safe:2.6,deadly:9.2,e:.18,up:1.2},bear:{safe:4.4,deadly:16.5,e:.12,up:.34,m:210}},HEFT={car:1350,taxi:1400,truck:3400,bus:9500,scooter:175},SLOW=2.2; // m:夠重的動物(熊)要算動量,車也會被撞慢
 const was=new Map,local=(x,z,a,p)=>{const X=p[0]-x,Z=p[2]-z,c=cos(a),s=sin(a);return[c*X-s*Z,p[1],s*X+c*Z]};
 // 每一格最後記下所有車的位置
 function keep(){for(const c of S.cars){const q=was.get(c);if(q){q[0]=c.x;q[1]=c.z;q[2]=c.a}else was.set(c,[c.x,c.z,c.a])}}
 /* 這一格有沒有被車掃到。points:身體上的幾個點;r:粗細;skip:正站在上面的車;cool:剛撞過的車先不算 */
 function find(points,r,skip,cool){let best=null;const o=points[0];
  for(const c of S.cars){if(!(c.v>1.2)||c===skip||abs(c.x-o[0])>12||abs(c.z-o[2])>12||cool?.(c))continue;const q=was.get(c);if(!q)continue;const go=hypot(c.x-q[0],c.z-q[1]);if(go<1e-4||go>4)continue;
   for(const p of points){const A=local(q[0],q[1],q[2],p),B=local(c.x,c.z,c.a,p),D=sub(B,A);
    for(const[w,y0,y1,z0,z1]of TYPE[c.t].hit){const lo=[-w-r,y0-r,z0-r],hi=[w+r,y1+r*.4,z1+r];let a=0,b=1,ax=-1;for(let i=0;i<3&&a<=b;i++){if(abs(D[i])<1e-9){if(A[i]<lo[i]||A[i]>hi[i])b=-1;continue}let m=(lo[i]-A[i])/D[i],n=(hi[i]-A[i])/D[i];if(m>n)[m,n]=[n,m];if(m>a){a=m;ax=i}b=min(b,n)}
     if(a>b||ax===1)continue;if(ax<0){ax=hi[2]-A[2]<hi[0]-abs(A[0])+.6?2:0;if(A[1]>y1-.04)continue} // 本來就貼著
     const L=add(A,D,a);if(ax===2&&L[2]<(z0+z1)/2)continue; // 自己撞上車尾,不算被車撞
     if(!best||a<best.u)best={u:a,car:c,ax,l:L,w,z1,p}}}}
  return best}
 /* 撞完之後的速度。body:動物種類;v:撞之前自己的速度 */
 function solve(h,v,body){
  const c=h.car,K=BODY[body],T=TYPE[c.t],F=[sin(c.a),0,cos(c.a)],X=[cos(c.a),0,-sin(c.a)],cv=F.map(q=>q*c.v),s=clamp(h.l[0]/h.w,-1,1),j=k=>(random()-.5)*k;let n,out,hit,spin;
  if(h.ax===2){n=unit(add(F,X,.42*s));const k=dot(cv,n),vn=k-dot(v,n);if(vn<SLOW)return null;hit=vn;const side=add(v,n,-dot(v,n));out=add(side.map(q=>q*.35),n,K.m?dot(v,n)+(1+K.e)*vn*HEFT[c.t]/(HEFT[c.t]+K.m):k+K.e*vn);out[1]=max(0,v[1]*.3)+min(9,(T.up[0]+T.up[1]*vn)*K.up);
   spin=add(add(cross([0,1,0],n).map(q=>-q*clamp(vn*1.1,3,14)),[0,1,0],-s*vn*.55),[j(4),j(4),j(4)]).map(q=>K.m?q*.4:q)}
  else{const e=h.l[0]>0?1:-1,slip=dot(sub(cv,v),F);if(slip<4.2)return null;n=X.map(q=>q*e);hit=slip*.42+max(0,-dot(v,n))*.35;out=add(add(v.map(q=>q*.3),F,slip*.4),n,1.5+slip*.12);out[1]=1+slip*.1;spin=[j(5),-e*slip*.9,j(5)]} // 被車身側面刮到:往前帶、轉一圈
  if(K.m&&c.t==='scooter')hit*=.42;const keep=K.m?clamp(1-(1+K.e)*K.m/(HEFT[c.t]+K.m)*(h.ax===2?1:.3),.05,1):1,u=(hit-K.safe)/(K.deadly-K.safe),name=NAME[c.t],kmh=round(c.v*3.6),at=add([c.x+cos(c.a)*h.l[0]+sin(c.a)*h.l[2],h.l[1],c.z-sin(c.a)*h.l[0]+cos(c.a)*h.l[2]],n,-.02);
  return{car:c,name,keep,front:h.ax===2,w:h.w,z1:h.z1,e:h.l[0]>0?1:-1,n,v:out,spin,hit,at,hurt:u<=0?0:u**1.45,say:hit>5?`被${name}撞飛了！`:`被${name}撞到了！`,why:`被時速 ${kmh} 公里的${name}撞到`}}
 /* 骨架放軟之後,把撞擊的力加在碰到車的那一邊:那裡先被推走,身體就照著撞擊的方向彎。
    車這一格已經開到更前面了,所以先把身體整個移到車頭(或車身側面)外面,不然會卡在車裡、被往旁邊擠掉速度 */
 function fold(x,v,R,size,W){const C=R.car,A=[sin(C.a),0,cos(C.a)],B=[cos(C.a),0,-sin(C.a)],L=x.map(q=>local(C.x,C.z,C.a,q)),d=R.front?R.z1+.04-min(...L.map(q=>q[2])):R.w+.04-min(...L.map(q=>q[0]*R.e));if(d>0&&d<1.8){const D=R.front?A:B.map(q=>q*R.e);for(const q of x)for(let i=0;i<3;i++)q[i]+=D[i]*d;for(let i=0;i<3;i++)R.at[i]+=D[i]*d}
  const w=x.map(q=>exp(-(hypot(...sub(q,R.at))**2)/(2*(size*.3)**2))),c=mean(x,W);for(let i=0;i<x.length;i++)v[i]=add(cross(R.spin,sub(x[i],c)),R.n,min(R.hit,11)*.8*w[i]);const m=mean(v,W);for(const q of v)for(let i=0;i<3;i++)q[i]+=R.v[i]-m[i]} // 不管怎麼轉、怎麼彎,重心的速度剛好是 R.v
 // 剛被撞的 0.6 秒內,整隻的速度不會比撞出去的時候更快:腳刮到地、翅膀卡到車的時候,骨架會被硬推開,少了這個會憑空多出力氣、飛到十幾公尺高
 const mean=(x,W)=>{const o=[0,0,0];let s=0;for(let i=0;i<x.length;i++){const k=1/W[i];s+=k;for(let j=0;j<3;j++)o[j]+=x[i][j]*k}return o.map(q=>q/s)}; // 重心(W 是質量的倒數)
 function leash(R,W){let t=.6;const top=hypot(...R.v)*1.04,up=max(1.5,R.v[1]);return(v,h)=>{if((t-=h)<=0)return false;const m=mean(v,W),s=hypot(...m),k=s>top?top/s:1,d=[m[0]*(k-1),min(m[1]*k,up)-m[1],m[2]*(k-1)];if(k<1||d[1]<0)for(const q of v)for(let i=0;i<3;i++)q[i]+=d[i];return true}}
 // 駕駛踩煞車,旁邊的人嚇一跳
 function react(R){const c=R.car,h=1.8+random()*1.6;stop(c,h);E.tell?.({e:'crash',i:c.id,h:+h.toFixed(1)});E.shock?.(R,c)}
 const stop=(c,h)=>{if(!c)return;c.halt=max(c.halt||0,clamp(+h||0,0,4));c.slam=true};
 return{keep,find,solve,fold,leash,react,stop,BODY,TYPE}
};
