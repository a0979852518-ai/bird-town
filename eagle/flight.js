/* 大型鳥的飛行物理。不碰畫面、不碰按鍵,換一份參數就是另一種鳥(參數在 bald.profile.js 的 flight)。
   座標:x 朝鳥的左邊、y 朝上、z 朝前。單位:公尺、公斤、秒、牛頓、弧度。
   做法:左翼、右翼、尾羽、身體各自看「自己那個位置的氣流」算升力和阻力,力施加在真的位置上。
   側傾是左右升力不同造成的;失速是迎角太大、氣流分離;俯衝加速和拉升減速是能量守恆的結果,都不是另外寫的效果。
   固定 1/240 秒算一步,和畫面 FPS 無關。 */
(function(root){'use strict';
const {sin,cos,tan,atan,atan2,asin,acos,sqrt,abs,min,max,exp,hypot,PI,sign}=Math,G=9.81,RHO=1.225,H=1/240;
const clamp=(v,a=0,b=1)=>v<a?a:v>b?b:v,mix=(a,b,t)=>a+(b-a)*t,smooth=(a,b,x)=>{const v=clamp((x-a)/(b-a));return v*v*(3-2*v)},wrap=a=>atan2(sin(a),cos(a));
const dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2],cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
const rot=(q,v)=>{const[x,y,z,w]=q,a=y*v[2]-z*v[1]+w*v[0],b=z*v[0]-x*v[2]+w*v[1],c=x*v[1]-y*v[0]+w*v[2];return[v[0]+2*(y*c-z*b),v[1]+2*(z*a-x*c),v[2]+2*(x*b-y*a)]},back=(q,v)=>rot([-q[0],-q[1],-q[2],q[3]],v);
const mul=(a,b)=>{const[x,y,z,w]=a,[e,f,g,h]=b;return[w*e+x*h+y*g-z*f,w*f-x*g+y*h+z*e,w*g+x*f-y*e+z*h,w*h-x*e-y*f-z*g]};

class Flight{
 constructor(p){this.p=p;this.reset([0,0,0],[0,0,0],0)}
 // a 是朝向:往 +z 是 0,往 +x(左)轉為正
 reset(x,v,a,pitch=0){this.x=[...x];this.v=[...v];this.q=mul([0,sin(a/2),0,cos(a/2)],[sin(-pitch/2),0,0,cos(pitch/2)]);this.w=[0,0,0];this.left=0;this.t=0;
  // 每隻翅膀:ext 展開(1 全開、0 收起)、lift 上反角、inc 翼面迎角;sep 氣流分離的程度
  this.wing=[1,-1].map(s=>({s,ext:1,lift:this.p.dihedral,inc:0,ve:0,vl:0,vi:0,sep:0,al:0,cl:0,F:0}));this.tail={pitch:0,spread:.25,twist:0};
  this.stamina=1;this.bank=0;this.pitch=pitch;this.air=hypot(...v);this.gamma=0;this.aoa=0;this.stall=0;this.load=1;this.up=0;this.cost=0;this.prev={x:[...x],q:[...this.q]};this.cmd={bank:0,pitch:0};this.al0=undefined;this.ad=this.ai=0;this.head=a}
 get speed(){return hypot(...this.v)}
 // 升力和阻力係數:先是一般機翼,迎角太大就變成像一塊擋風的板子
 polar(al,ext,sep,ge){const p=this.p,A=p.area_min+(1-p.area_min)*ext,B=p.span_min+(1-p.span_min)*ext,AR=p.span*p.span/p.area*B*B/A,att=clamp(p.cl_slope*(al+p.camber),-1,p.cl_max*1.08),flat=p.cl_flat*sin(2*al);
  return[mix(att,flat,sep),p.cd_wing+ge*att*att/(PI*p.oswald*AR)*(1-sep)+sep*p.cd_flat*sin(al)**2,A]}
 separate(al){const p=this.p,hi=p.cl_max/p.cl_slope-p.camber;return max(1/(1+exp(-(al-hi)/.017)),1/(1+exp((al+.24)/.017)))}
 /* 推進一格畫面。
    c:{yaw,pitch 想飛的方向, tuck:[左,右] 收翼 0~1, raise:[左,右] 抬翼 0~1, brake 0~1, legs 0~1, beat:t=>這一刻往下拍的力道(整輪平均 1)|null, gain 出力, sprint 衝刺 0~1, ground 離地高度, free 不要自動控制}
    wind(x,y,z)→[風] */
 update(dt,c,wind){this.left=min(this.left+dt,.12);while(this.left>=H-1e-9){this.left-=H;this.prev={x:this.x,q:this.q};this.step(c,wind)}const u=this.left/H,a=this.prev;return{x:[0,1,2].map(i=>mix(a.x[i],this.x[i],u)),q:(()=>{const d=a.q[0]*this.q[0]+a.q[1]*this.q[1]+a.q[2]*this.q[2]+a.q[3]*this.q[3]<0?-1:1,r=[0,1,2,3].map(i=>a.q[i]*(1-u)+this.q[i]*d*u),l=hypot(...r);return r.map(v=>v/l)})()}}
 step(c,wind){
  const p=this.p,mass=p.mass+(this.cargo||0),W=mass*G,W0=p.mass*G;this.t+=H;const wc=wind?wind(...this.x):[0,0,0],va=[this.v[0]-wc[0],this.v[1]-wc[1],this.v[2]-wc[2]],V=max(.3,hypot(...va)),ua=back(this.q,va),qd=.5*RHO*V*V;this.air=V;this.wind=wc;
  const X=rot(this.q,[1,0,0]),Y=rot(this.q,[0,1,0]),Z=rot(this.q,[0,0,1]);this.bank=atan2(-X[1],Y[1]);this.pitch=asin(clamp(Z[1],-1,1));
  const gam=this.gamma=asin(clamp(va[1]/V,-1,1)),head=hypot(va[0],va[2])>.4?atan2(va[0],va[2]):atan2(Z[0],Z[2]);this.head=head;
  const al=this.aoa=atan2(-ua[1],ua[2]),beta=asin(clamp(ua[0]/V,-1,1));
  /* ---- 肌肉:把想飛的方向變成左右翼和尾羽的動作。能做到多少由氣流決定:飛得慢,同樣的動作就沒什麼力 ---- */
  const stall=this.stall,weak=1-.6*stall,ref=sqrt(2*W/(RHO*p.area*p.cl_max)),room=.5*RHO*V*V*p.area*p.cl_slope*(p.aoa_max+p.camber+p.setting)/W; // room:平常的迎角最多能撐起幾倍體重
  const most=min(p.bank_max,max(.2,acos(clamp(1.14/max(1.14,room),0,1)))),k=c.tuck[0]-c.tuck[1]+(c.raise[1]-c.raise[0])*.8,hand=abs(k)>.02;
  let bd=hand?clamp(k,-1,1)*p.bank_hand:clamp(atan(V*clamp(wrap(c.yaw-head)*p.turn_gain,-p.turn_rate,p.turn_rate)/G),-most,most);if(c.level)bd*=1-c.level;this.cmd.bank+=clamp(bd-this.cmd.bank,-p.bank_rate*H,p.bank_rate*H);
  const rate=-this.w[2],dr=clamp(wrap(this.cmd.bank-this.bank)*p.roll_kp-rate*p.roll_kd,-1,1)*p.inc_max*weak;
  const cb=max(.34,cos(this.bank)),gd=min(clamp(c.pitch,-1.45,.95),c.beat?mix(c.launch?.12:.02,.95,smooth(ref*.85,ref*1.55,V)):9),over=smooth(1.25,1.7,abs(this.bank)),n=mix(clamp((G*cos(gam)+V*p.path_gain*(gd-gam))/(G*cb),-.4,p.load_max),.25,over); // 翻過頭時先放鬆升力,等身體轉正
  const sEff=this.wing.reduce((s,q)=>s+p.area/2*(p.area_min+(1-p.area_min)*q.ext),0)+.03,lim=p.aoa_max+c.brake*p.aoa_brake+(c.beat?0:smooth(.35,.8,c.pitch)*.13)-smooth(ref*.95,ref*.6,V)*.05*(1-c.brake)-(c.pitch<.35?stall*.12:0),ad=clamp(n*W/(max(8,qd)*sEff*p.cl_slope)-p.camber-p.setting,-.14,lim);this.cmd.pitch=ad;
  /* ---- 翅膀和尾羽有自己的慣性,不會瞬間到位 ---- */
  const both=min(c.tuck[0],c.tuck[1]),aS=p.cl_max/p.cl_slope-p.camber;
  this.wing.forEach((q,i)=>{const t=max(c.tuck[i]*(c.tuck[1-i]>.5?1:p.tuck_one*(1-.7*smooth(p.bank_hand*.7,p.bank_hand*1.05,this.bank*q.s))),0),inner=clamp((q.s>0?1:-1)*this.cmd.bank/p.bank_max,0,1),drop=clamp((q.s>0?1:-1)*dr/p.inc_max), // 要往下沉的那隻翅膀
    we=c.fold!==undefined?1-c.fold:(1-t-inner*.06*(1-t))*(1-drop*p.roll_tuck)*(1-.45*smooth(p.load_max,p.load_max*1.6,this.load))*(1-max((c.sprint||0)*p.sprint_fold,p.fast_fold*smooth(p.cruise*.75,p.cruise*1.35,V))*(1-smooth(1.2,2,abs(n))))*(1-.85*smooth(.2,.6,over*stall)),wl=p.dihedral+c.raise[i]*p.raise+inner*-.1+(inner?0:abs(this.cmd.bank)/p.bank_max*.08)+c.brake*.16-both*.05+clamp(q.F/W-.5,-.6,2.6)*p.flex,wi=min((q.s>0?-1:1)*dr,max(0,aS-.03-(q.al-q.inc)))+c.raise[i]*p.raise_inc;
   const go=(key,vel,want,f)=>{const e=want-q[key];q[vel]+=(e*f*f-2*.9*f*q[vel])*H;q[key]+=q[vel]*H};go('ext','ve',clamp(we,0,1),p.wing_speed);go('lift','vl',wl,p.wing_speed*1.5);go('inc','vi',wi,p.wing_speed*3.2)});
  const T=this.tail;T.spread+=(clamp(.22+c.brake*.78+smooth(ref*1.5,ref*.95,V)*.35+abs(this.bank)*.15-both*.2)-T.spread)*H*5;
  /* ---- 力 ---- */
  const F=[0,0,0],M=[0,0,0],push=(r,f)=>{for(let i=0;i<3;i++)F[i]+=f[i];const m=cross(r,f);for(let i=0;i<3;i++)M[i]+=m[i]},ge=c.ground===undefined?1:(()=>{const h=(16*max(.05,c.ground)/p.span)**2;return h/(1+h)})();let lift=0,sepSum=0;
  const uf=(r)=>{const o=cross(this.w,r);return[ua[0]+o[0],ua[1]+o[1],ua[2]+o[2]]};
  for(const q of this.wing){const s=q.s,B=p.span_min+(1-p.span_min)*q.ext,y=p.shoulder+.43*(p.span/2-p.shoulder)*B,cg=cos(q.lift),sg=sin(q.lift),N=[-s*sg,cg,0],r=[s*y*cg,.03+y*sg,p.wing_z-(1-q.ext)*p.sweep+c.brake*.035],u=uf(r);
   if(wind){const a=rot(this.q,r),g=wind(this.x[0]+a[0],this.x[1]+a[1],this.x[2]+a[2]),d=back(this.q,[g[0]-wc[0],g[1]-wc[1],g[2]-wc[2]]);for(let i=0;i<3;i++)u[i]-=d[i]} // 一邊翅膀先碰到上升氣流,那邊就會被抬起來
   const un=dot(u,N),uz=u[2],v2=un*un+uz*uz,v=sqrt(v2)||1e-6,a=atan2(-un,uz)+q.inc+p.setting,want=this.separate(c.beat?a-.09*sign(a):a);q.sep+=(want-q.sep)*H/(want>q.sep?p.stall_in:p.stall_out);q.al=a;
   const[cl,cd,A]=this.polar(a,q.ext,q.sep,ge),k0=.5*RHO*v2*p.area/2*A,L=k0*cl,D=k0*cd;q.cl=cl;q.F=L;lift+=L;sepSum+=q.sep;
   const jig=q.sep*sin(this.t*(31+s*4)+s)*.16*k0; // 失速時氣流不穩,左右翼輪流抖
   push(r,[0,1,2].map(i=>(L+jig)*(uz*N[i]-(i===2?un:0))/v-D*(un*N[i]+(i===2?uz:0))/v))}
  this.stall+=(sepSum/2-this.stall)*H*9;
  {// 尾羽:在後面,所以能讓身體抬頭或低頭
   const S=p.tail_area*(.45+.55*T.spread),r=[0,0,-p.tail_arm],u=uf(r),a0=atan2(-u[1],u[2])-.3*al,v2=u[1]*u[1]+u[2]*u[2],k0=.5*RHO*v2*S;
   const da=clamp(wrap(al-(this.al0??al))/H,-20,20);this.al0=al;this.ad=(this.ad||0)+(da-(this.ad||0))*H*45;this.ai=clamp((this.ai||0)*(1-stall*H*4)+(ad-al)*H*p.pitch_ki*(1-stall),-14,14);const need=p.pitch_i*(p.pitch_kp*(ad-al)+this.ai-p.pitch_kd*this.ad)*(1-.5*stall)-stall*p.stall_drop*W*.1*clamp(al/.25,-1,1); // 失速時頭會往下掉(永遠是轉向氣流來的方向)
   const wingM=this.wing.reduce((m,q)=>m+q.F*(p.wing_z-(1-q.ext)*p.sweep),0),ask=-(need-wingM)/p.tail_arm;const d=clamp(ask/(k0*2.7+.02)-a0,-.62,.55);T.pitch+=(d-T.pitch)*H*22;
   const a=clamp(a0+T.pitch,-.6,.6),cl=2.7*a,cd=.02+.3*cl*cl+T.spread*c.brake*.5;push(r,[-u[0]*k0*.8/max(1,sqrt(v2)),k0*cl,-k0*cd]);
   // 翅膀前後移動也能抬頭低頭,飛很慢、尾羽沒力的時候靠這個
   const most_=max(.05,min(1.5,lift/W))*W*p.shift*(1-.7*stall);M[0]-=clamp(need+cross(r,[0,k0*cl,0])[0]-wingM,-most_,most_)}
  // 身體和腳的阻力;側滑時身體側面會擋風,把機頭拉回來
  const A=p.body_drag+c.legs*p.leg_drag+p.dive_drag*smooth(p.v_dive*.6,p.v_dive*1.15,V)+(this.cargo?.0015+.0026*this.cargo:0),kb=.5*RHO*V;for(let i=0;i<3;i++)F[i]-=kb*ua[i]*(i===2?A:i===0?p.side_area:.035);
  M[1]+=qd*p.yaw_hold*beta*1-this.w[1]*p.yaw_damp*(.4+V*.12);M[0]-=this.w[0]*.12*V*.06;M[2]-=this.w[2]*(.1+stall*p.stall_damp);if(over*stall>.1)M[2]-=clamp(wrap(this.cmd.bank-this.bank)*1.2-rate*.4,-1,1)*over*stall*p.righting*W; // 仰躺著往下掉:靠甩動翅膀和身體翻正
  if(stall>.05){M[2]+=stall*sin(this.t*2.3+1)*p.stall_roll*W*.03}
  /* ---- 拍翼:力道跟著動畫往下拍的時候才有。功率有上限,所以飛越快推力越小;慢的時候主要往上撐,但撐不起整個體重,沒辦法原地懸停 ---- */
  let thrust=0;if(c.beat){const b=c.beat(H),tired=mix(.42,1,smooth(0,.22,this.stamina)),f=b*min(p.flap_force*W0*(c.launch?c.gain??1:1),(c.sprint?p.sprint_power*(1-smooth(p.top*.97,p.top*1.02,V)):mix(p.flap_power,p.fast_power,smooth(p.cruise*.5,p.cruise*.85,V))*(1-.8*smooth(p.cruise*1.05,p.cruise*1.22,V)))*(c.gain??1)/(V+1.4))*tired,a=mix(p.flap_up,p.flap_up_fast,smooth(5,13,V)),r=[0,.02,.02];thrust=f*cos(a);push(r,[0,f*sin(a),f*cos(a)]);lift+=f*sin(a)}
  this.thrust=thrust;const load=this.load+=(lift/W-this.load)*H*20;
  /* ---- 體力(1 = 滿)。強力爬升 > 起飛 > 加速拍翼 > 急轉彎 > 普通飛行 > 滑翔 ---- */
  const e=p.energy,turn=max(0,load-1.35),climb=max(0,this.v[1]-max(0,wc[1]));this.cost=c.beat?(c.launch?e.launch:c.sprint?e.sprint:mix(e.flap,e.climb,smooth(.4,2.2,climb)))*(c.gain??1)*(1+.8*(this.cargo||0)/p.mass):turn>0?e.turn*min(2,turn):abs(this.cmd.bank)>.35||c.brake>.3?e.fly:-e.glide*(wc[1]>.6?1.6:1);this.stamina=clamp(this.stamina-this.cost*H);
  /* ---- 積分 ---- */
  const f=rot(this.q,F);for(let i=0;i<3;i++)this.v[i]+=(f[i]/mass-(i===1?G:0))*H;this.x=[0,1,2].map(i=>this.x[i]+this.v[i]*H);this.up=this.v[1];
  const I=[p.pitch_i,p.yaw_i,p.roll_i],gy=cross(this.w,[I[0]*this.w[0],I[1]*this.w[1],I[2]*this.w[2]]);for(let i=0;i<3;i++)this.w[i]=clamp(this.w[i]+(M[i]-gy[i])/I[i]*H,-9,9);
  const d=mul(this.q,[this.w[0]*H/2,this.w[1]*H/2,this.w[2]*H/2,0]);this.q=this.q.map((v,i)=>v+d[i]);const l=hypot(...this.q);this.q=this.q.map(v=>v/l)
 }
}
/* 空氣:平均風、陣風、熱上升氣流(中間往上、外圈微微往下) */
class Air{
 constructor(o={}){this.t=0;this.dir=o.dir??.7;this.mean=o.mean??2;this.gust=o.gust??.5;this.thermals=o.thermals||[];this.sun=1}
 update(dt,hour){this.t+=dt;if(hour!==undefined)this.sun=smooth(7,10.5,hour)*(1-smooth(15.5,18.5,hour))}
 get base(){const g=1+this.gust*(sin(this.t*.21)*.5+sin(this.t*.53+1)*.3+sin(this.t*1.3+2)*.2),a=this.dir+sin(this.t*.037)*.35;return[sin(a)*this.mean*g,0,cos(a)*this.mean*g]}
 // 越靠近地面風越小
 at(x,y,z){const b=this.base,k=clamp(.35+.2*Math.log(1+max(0,y)/1.5));let up=.18*this.gust*sin(x*.11+this.t*.8)*sin(z*.09-this.t*.6)*clamp(y/8);
  for(const t of this.thermals){const lean=max(0,y)*.12,dx=x-t.x-b[0]*lean,dz=z-t.z-b[2]*lean,r2=(dx*dx+dz*dz)/(t.r*t.r);if(r2<6)up+=t.w*this.sun*(1-r2*.75)*exp(-r2)*smooth(3,22,y)*(1-smooth(t.top*.75,t.top,y))}
  return[b[0]*k,up,b[2]*k]}
}
const API={Flight,Air,G,RHO,STEP:H,math:{clamp,mix,smooth,wrap,dot,cross,rot,back,mul}};
if(typeof module!=='undefined'&&module.exports)module.exports=API;else(root.RAPTOR=root.RAPTOR||{},Object.assign(root.RAPTOR,API));
})(typeof window!=='undefined'?window:globalThis);
