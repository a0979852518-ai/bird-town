/* 被攻擊之後怎麼辦、機車騎士下車,還有旁邊的人來幫忙。
   answer 決定被打的人接下來做什麼:反抗(揮拳、踢)、拿東西丟、裝死、縮著護住頭、邊跑邊打電話、按著傷口離開。看個性、對方是什麼動物、傷得多重、這是第幾次被打,所以同一個人也不會每次都一樣。
   反擊真的會打到:拳頭或鞋子的位置碰到你才算,你可以躲開。打到誰由那個人自己的電腦判斷。
   騎士:靠邊停下、跳下車,或被撞下車摔倒;機車倒在路邊,沒事了再回來牽。路上有人倒著時,車會放慢繞過去。
   身體的彈簧、手腳的慣性都用 town/people.js 那一套,這裡只決定目標。 */
window.TownFight=function(K){'use strict';
 const {E,E2,S,THREE,C,mk,inst,T,hand,both,turnTo,voice,world,rest,seek,once,go,end,way,thump,horn,rnd,rand,hash,folk,riders,out,tall,base,seat}=K,{sin,cos,hypot,abs,min,max,atan2,sqrt,exp,PI,sign,floor}=Math;
 const clamp=(v,a=0,b=1)=>v<a?a:v>b?b:v,mix=(a,b,t)=>a+(b-a)*t,smooth=(a,b,x)=>{x=clamp((x-a)/(b-a));return x*x*(3-2*x)},damp=(a,b,k,h)=>a+(b-a)*(1-exp(-k*h)),wrap=a=>atan2(sin(a),cos(a)),add=(a,b,k=1)=>[a[0]+b[0]*k,a[1]+b[1]*k,a[2]+b[2]*k],sub=(a,b)=>[a[0]-b[0],a[1]-b[1],a[2]-b[2]],lerp=(a,b,t)=>[mix(a[0],b[0],t),mix(a[1],b[1],t),mix(a[2],b[2],t)],rest2=(p,r,w=12)=>both(p,r,(e,i)=>rest(r.F,i,p),w);
 const boss=()=>!E.boss||E.boss(),HM=()=>E2.harm,far=(p,x,z)=>hypot(p.x-x,p.z-z);
 /* 攻擊他的是誰、在哪裡。{kind, p, v, r 身體多大, mood 熊的情緒, grip 咬著誰} */
 const foe=k=>k?E.foe?.(k)||null:null;
 const leg=p=>max(p.inj?.legL||0,p.inj?.legR||0),spry=p=>(p.role==='elder'?.68:1)*(1-.6*clamp(leg(p)*1.15))*(1-1.7*clamp(p.lost||0,0,.42));

 /* ---- 接下來怎麼辦 ---- */
 const BIG={angry:['fight','throw','throw','sos'],calm:['dead','sos','throw','dead'],scared:['flee','cower','flee','sos'],love:['sos','flee','dead','cower']},SMALL={angry:['fight','fight','throw','fight'],calm:['fight','bleed','sos','throw'],scared:['flee','cower','sos','flee'],love:['bleed','sos','flee','bleed']};
 function answer(p,r){
  const f=foe(r.by),j=p.inj||{},L=p.lost||0;p.hits=(p.hits||0)+1;if(!f||p.kid)return'bleed';const d=far(p,f.p[0],f.p[2]),big=f.kind==='bear';if(E2.cant(p)||L>.21||(j.face||0)>.4||d>(big?24:11)||r.tiny)return'bleed';
  let k=(big?BIG:SMALL)[p.likes][floor((hash(p,.4142)+p.hits*.618)%1*4)];const arms=2-(p.off?.armL?1:0)-(p.off?.armR?1:0);
  if((k==='throw'||k==='sos')&&(p.off?.armR||(j.armR||0)>.5))k=big?'dead':'bleed';if(k==='fight'&&arms<1)k='bleed';if((k==='flee'||k==='sos')&&leg(p)>.5)k=big?'dead':'cower';if(p.role==='elder'&&k==='fight'&&big)k='cower';if(k==='dead'&&d>9)k='flee';
  if(k==='dead'){r.z.dead=true;return'cower'}return k}
 // 反應做完了:有傷就按著傷口離開,沒事就走
 function done(p,r,rush=14){p.bearT=0;const b=api.danger(p,9);if(b&&r.kind!=='flee'&&leg(p)<.5&&(p.lost||0)<.2){turn(r,'flee');r.by=b;return}r.phone=false;r.nod=null;r.hop=null;r.run=0;p.mv=0;if(p.lost>.04||p.bad||E2.hurtBad(p)){r.kind='bleed';r.t=0;r.said={};r.pr=undefined;return}end(p,rush)}
 const turn=(r,k)=>{r.kind=k;r.t=0;r.said={};r.z={};r.pr=r.nav=r.hd=undefined;r.phone=false;r.nod=null;r.hop=null};

 /* ---- 跑:往 hd 的方向,最快 top ---- */
 function dash(p,r,h,hd,top,lean=1){const w=wrap(hd-p.a);r.lim=1e9;r.run=damp(r.run||0,top*(abs(w)>1.2?.3:1),r.run>top?5:2.6,h);r.yv=clamp(w*6,-5.5,5.5);r.s=[sin(p.a)*r.run,cos(p.a)*r.run];p.mv=r.run;r.stride=(r.stride||0)+h*(1.05+r.run*.2)*(r.run>.15?1:0);const s=sin(r.stride*2*PI),q=clamp(r.run/3);
  T(r,(.03+.2*q)*lean,0,.13*s*q,.03+.04*q+.022*cos(r.stride*4*PI)*q);both(p,r,(e,i)=>world(r.F,[e*.27,.1+.14*q+.13*max(0,e*s)*q,.06+.06*q+.25*e*s*q]),18);return s}
 // 找一條走得過去的路:goal 是想去的方向
 function steer(p,r,h,goal,L=3.6){if((r.nav=(r.nav||0)-h)<=0){r.nav=.2;let best=-9;for(const o of[0,.35,-.35,.7,-.7,1.15,-1.15,1.7,-1.7,2.4,-2.4]){const a=goal+o;let l=0;while(l<L&&way(p.x+sin(a)*(l+.6),p.z+cos(a)*(l+.6)))l+=.6;const s=l*1.1-abs(o)*1.15-abs(wrap(a-(r.hd??goal)))*.4;if(s>best){best=s;r.hd=a}}r.stuck=best<-1.4}return r.hd}
 const halt=(p,r,h)=>{r.run=damp(r.run||0,0,9,h);p.mv=0;if(r.run<.3)r.run=0;r.s=[sin(p.a)*r.run,cos(p.a)*r.run]};
 // 動手:這一下真的碰到了嗎
 const hitFoe=(p,r,f,at,R,o)=>{const d=hypot(...sub(at,f.p));if(d>f.r+R)return false;const a=atan2(f.p[0]-p.x,f.p[2]-p.z),m=f.kind==='bear'?.05:f.kind==='bird'?1:.8;thump(at,.45);E.struck?.(r.by,{v:[sin(a)*o.v*m,o.up*m,cos(a)*o.v*m],n:o.n,why:o.why,by:'m'+p.fi,let:o.let||0});return true};
 const WHO=p=>p.rider||p.mount?'騎士':p.role==='elder'?'長輩':'路人';

 /* ---- 丟出去的東西:鞋子、包包、瓶子 ---- */
 const things=[],shoeG=mk(g=>{g.frus(0,-.045,.02,.09,.25,.08,.2,.07,C(0x3b3f48),{bot:1});g.frus(0,.02,-.04,.08,.12,.07,.1,.05,C(0xd8d4c8))}),bagG=mk(g=>{g.frus(0,-.1,0,.26,.11,.24,.1,.2,C(0x8a4b3a),{bot:1});g.frus(0,.1,0,.1,.03,.08,.03,.06,C(0x5c3127))}),botG=mk(g=>{g.frus(0,-.1,0,.065,.065,.065,.065,.14,C(0x7fc4d8),{bot:1});g.frus(0,.04,0,.065,.065,.03,.03,.04,C(0x7fc4d8));g.frus(0,.08,0,.034,.034,.034,.034,.025,C(0xf4f4f0))}),MT=[shoeG,bagG,botG].map(g=>{const o=inst(g,14),w=C(0xffffff);for(let i=0;i<14;i++)o.setColorAt(i,w);o.instanceMatrix.setUsage(THREE.DynamicDrawUsage);o.count=0;o.visible=false;return o}),NAME=['鞋子','包包','水瓶'];
 function toss(p,r,f,from){const d=max(.8,hypot(...sub(f.p,from))),t=clamp(d/10.5,.18,.85),q=f.p.map((x,i)=>x+(f.v?.[i]||0)*t*.8+(rnd(-1,1))*.05*d*.5),v=q.map((x,i)=>(x-from[i])/t);v[1]+=4.9*t;const k=(hash(p,.2718)*3+(p.threw=(p.threw||0)+1))%3|0;things.push({k,p:[...from],v,w:[rnd(-9,9),rnd(-5,5),rnd(-9,9)],q:[0,0,0,1],by:p.fi,foe:r.by,t:0,hit:false});if(things.length>36)things.shift()}
 const qmul=(a,b)=>[a[3]*b[0]+a[0]*b[3]+a[1]*b[2]-a[2]*b[1],a[3]*b[1]-a[0]*b[2]+a[1]*b[3]+a[2]*b[0],a[3]*b[2]+a[0]*b[1]-a[1]*b[0]+a[2]*b[3],a[3]*b[3]-a[0]*b[0]-a[1]*b[1]-a[2]*b[2]];
 function fly(dt){for(let i=things.length;i--;){const o=things[i];o.t+=dt;if(o.t>26){things.splice(i,1);continue}if(o.still)continue;const n=max(1,Math.ceil(dt*120)),h=dt/n;for(let k=0;k<n;k++){o.v[1]-=9.8*h;for(let j=0;j<3;j++)o.p[j]+=o.v[j]*h;const l=hypot(...o.w)*h/2;if(l>1e-5){const s=sin(l)/l*h/2;o.q=qmul([o.w[0]*s,o.w[1]*s,o.w[2]*s,cos(l)],o.q)}
    if(!o.hit&&o.t<1.6){const f=foe(o.foe);if(f&&hypot(...sub(o.p,f.p))<f.r+.13){o.hit=true;const s=hypot(...o.v),m=f.kind==='bear'?.02:f.kind==='bird'?.55:.3;thump(o.p,.4);E.struck?.(o.foe,{v:o.v.map((x,j)=>x*m+(j===1?1.2*m:0)),n:(f.kind==='bear'?3:f.kind==='bird'?11:6)*clamp(s/9,.5,1.3),why:`被丟過來的${NAME[o.k]}砸中`,by:'m'+o.by,let:.2});o.v=o.v.map(x=>-x*.18);o.v[1]+=1.2}}
    const c=E2.solid?.(o.p[0],o.p[1],o.p[2],.07);if(c){const a=o.v[0]*c[0]+o.v[1]*c[1]+o.v[2]*c[2];for(let j=0;j<3;j++){o.p[j]+=c[j]*c[3];o.v[j]-=c[j]*a*(a<0?1.32:0)}if(a<-1.2&&!o.thud){o.thud=true;thump(o.p,.3)}const m=exp(-7*h);o.v[0]*=m;o.v[2]*=m;o.w=o.w.map(x=>x*exp(-9*h));if(hypot(...o.v)<.16&&c[1]>.7&&o.t>.6){o.still=true;break}}}}}
 const m4=new THREE.Matrix4(),v3=new THREE.Vector3(),q4=new THREE.Quaternion(),s3=new THREE.Vector3();
 function paint(){const n=[0,0,0];for(const o of things){const M=MT[o.k];if(n[o.k]>=14)continue;const s=o.t>25?max(.01,26-o.t):1;M.setMatrixAt(n[o.k]++,m4.compose(v3.set(...o.p),q4.set(...o.q),s3.set(s,s,s)))}MT.forEach((M,i)=>{if(n[i]||M.count){M.count=n[i];M.visible=n[i]>0;M.instanceMatrix.needsUpdate=true}})}

 const ACT={
  fight(p,r,h){ // 反抗:靠過去,揮拳、踢。矮的用腳,飛著的改用丟的
   const F=r.F,t=r.t,m=r.z,f=foe(r.by);p.walkOn=false;if(!f||t>13||(p.lost||0)>.26||E2.cant(p)){done(p,r);return}const q=f.p,d=far(p,q[0],q[2]),y=q[1]-base(p),low=y<.62,big=f.kind==='bear',R=big?1.42:low?.92:.86;r.face=3;r.look=q;m.n=m.n||0;m.cd=(m.cd??.15)-h;
   if(once(r,'a'))voice(p,'hey');if(m.s===undefined&&(y>2.2||d>6)){if(t>1.2||y>2.2){turn(r,p.off?.armR?'cower':'throw');return}}
   const away=big&&(f.mood||0)>=3&&d<2.6&&m.s===undefined&&m.n>1;if(away){turn(r,'flee');return}
   if(m.s===undefined&&d>R+.12){const a=steer(p,r,h,atan2(q[0]-p.x,q[2]-p.z));dash(p,r,h,a,min(3.1,1.2+d)*spry(p));if(r.stuck&&t>3){turn(r,'throw');return}both(p,r,e=>world(F,[e*.17,.5,.27]),16)}
   else{halt(p,r,h);turnTo(p,r,q,7);const g=sin(t*9);T(r,.08,.03*g,.05*g,.07);both(p,r,(e,i)=>world(F,[e*.15,.55+.02*sin(t*9+i),.3-.05*i]),20); // 兩手舉在前面
    if(m.s===undefined&&m.cd<0){m.s=0;m.n++;const A=p.off||{},i=A.armR?0:A.armL?1:m.n%2;m.i=i;m.kick=low&&leg(p)<.4||!big&&!low&&m.n%4===3&&leg(p)<.3;if(low&&!m.kick)m.kick=false;m.hit=false;if(rand()<.6)voice(p,rand()<.5?'yell':'hey')}}
   if(m.s!==undefined){m.s+=h;const s=m.s,i=m.i,e=i?-1:1;turnTo(p,r,q,4);
    if(m.kick){const u=smooth(.12,.3,s)*smooth(.62,.42,s);r.hop=s<.6?[i,mix(.1,clamp(y,.12,.6),u)+.1*smooth(0,.12,s),mix(-.22,.62,u)]:null;T(r,mix(.1,-.3,u),0,-e*.22*u,.06);both(p,r,k=>world(F,[k*.4,.42,.05]),16);if(!m.hit&&s>.24&&s<.42)m.hit=hitFoe(p,r,f,r.feet[i].p,.24,{v:big?1:5.2,up:1.9,n:big?3:f.kind==='bird'?16:9,why:`被${WHO(p)}踢了一腳`,let:.16})}
    else{const wind=smooth(0,.2,s)*(1-smooth(.2,.3,s)),out_=smooth(.2,.32,s)*(1-smooth(.4,.62,s)),aim=d<1.7?q:world(F,[0,.5,.6]);T(r,mix(.04,.24,out_)+(low?.35:0),0,e*(-.5*wind+.62*out_),.06+(low?.2:0));hand(r,i,lerp(world(F,[e*mix(.18,.36,wind),mix(.5,.46,wind),mix(.24,-.1,wind)]),aim,out_*.96),out_>.1?34:22);if(!m.hit&&s>.26&&s<.44)m.hit=hitFoe(p,r,f,r.hands[i].p,.2,{v:big?1:4.4,up:1.5,n:big?3:f.kind==='bird'?14:8,why:`被${WHO(p)}打了一拳`,let:.16})}
    if(s>.68){m.s=undefined;r.hop=null;m.cd=rnd(.25,.8);if(m.hit&&f.kind!=='bear'&&d>1.6||m.n>=(p.likes==='angry'?6:3)){if(once(r,'z'))voice(p,'hm');done(p,r,18)}}}},
  throw(p,r,h){ // 拿東西丟。旁邊的人來幫忙時也用這個:先跑近一點,一邊喊一邊丟
   const F=r.F,t=r.t,m=r.z,f=foe(r.by);p.walkOn=false;if(!f||t>16||E2.cant(p)||(p.lost||0)>.27){done(p,r);return}const q=f.p,d=far(p,q[0],q[2]),big=f.kind==='bear',near=big?(f.mood>=3?3.4:2.3):1.1;r.face=3;r.look=q;m.n=m.n||0;
   if(m.s===undefined){if(d<near){turn(r,big||rand()<.4?'flee':'fight');return}if(d>(r.help?7:10)){if(t>9||d>30){done(p,r);return}const a=steer(p,r,h,atan2(q[0]-p.x,q[2]-p.z));dash(p,r,h,a,3.3*spry(p));if(r.stuck&&t>2.5)done(p,r);return}m.s=0;m.got=m.n>0&&rand()<.35}
   m.s+=h;const s=m.s,g=m.got?.18:.62;turnTo(p,r,q,6);if(d<near+1.6&&big){let a=atan2(p.x-q[0],p.z-q[2]);if(way(p.x+sin(a)*.7,p.z+cos(a)*.7)){r.lim=1e9;r.s=[sin(a)*.8,cos(a)*.8]}}else halt(p,r,h);
   if(s<g){ // 彎腰脫鞋子、撿東西
    const u=sin(PI*clamp(s/g));T(r,.85*u,0,0,.34*u);hand(r,1,world(F,[-.12,mix(.2,-.42,u),.24]),18);hand(r,0,world(F,[.26,.2,.2]),12);if(s>g*.5&&once(r,'a'+m.n)&&rand()<.7)voice(p,'hey');return}
   const k=s-g,wind=smooth(0,.3,k)*(1-smooth(.34,.44,k)),go_=smooth(.34,.46,k)*(1-smooth(.62,.95,k));T(r,mix(0,-.2,wind)+.4*go_,.1*wind,-.75*wind+.6*go_,.05);hand(r,1,world(F,k<.36?[-.34,mix(.5,.86,wind),mix(.1,-.24,wind)]:[-.12+.1*go_,.62,.52]),k<.36?17:36);hand(r,0,world(F,[.22,.5,.34*(1-go_)]),14);
   if(k>.44&&!m.out){m.out=true;toss(p,r,f,r.hands[1].p);if(rand()<.7)voice(p,'yell')}
   if(k>1.15){m.s=undefined;m.out=false;m.n++;if(m.n>=(r.help?4:3)){done(p,r,18)}}},
  cower(p,r,h){ // 蹲下來縮成一團護住頭;被熊攻擊時冷靜的人會趴下裝死
   const F=r.F,t=r.t,f=foe(r.by),d=f?far(p,f.p[0],f.p[2]):30;p.walkOn=false;halt(p,r,h);if(r.z.dead){r.look=null;r.face=1;if(f)turnTo(p,r,[2*p.x-f.p[0],0,2*p.z-f.p[2]],7);T(r,.7,0,0,.5);both(p,r,e=>world(F,[e*.2,.2,.42]),16);if(t>.75){const a=p.a;HM()?.fell(p,[sin(a)*.8,-.2,cos(a)*.8],false,{play:1,by:r.by},true)}return}
   const u=smooth(0,.4,t);if(once(r,'a'))voice(p,'wah');r.look=t%2.3>1.9&&f?f.p:null;r.nod=r.look?null:[.05*sin(t*19),.62,0];r.face=t%3<1.6?2:5;T(r,.78*u,.03*sin(t*21),.03*sin(t*17),.44*u);both(p,r,(e,i)=>world(F,[e*.07,.8+.012*sin(t*23+i),.13]),19);if((r.pr=(r.pr??.9)-h)<0){r.pr=rnd(.9,1.7);voice(p,rand()<.6?'sob':'wah')}
   if(t>3.2&&d>8||t>9){if(d<12&&leg(p)<.5)turn(r,'flee');else done(p,r)}},
  sos(p,r,h){ // 邊跑邊打電話;跑遠了停下來,指著那邊把話說完
   const F=r.F,t=r.t,m=r.z,f=foe(r.by),d=f?far(p,f.p[0],f.p[2]):40;p.walkOn=false;r.face=1;r.phone=t>.8?2:false;
   if(!m.stop){if(once(r,'a'))voice(p,'wah');const a=steer(p,r,h,f?atan2(p.x-f.p[0],p.z-f.p[2]):p.a);dash(p,r,h,a,(3.5+p.c2*.8)*spry(p));r.look=f&&t%1.7<.4?f.p:null;if((d>13||r.stuck)&&t>2||t>8)m.stop=t}
   else{const u=t-m.stop;halt(p,r,h);r.look=f?.p||null;if(f)turnTo(p,r,f.p,4);T(r,.05+.03*sin(t*7),0,.05*sin(t*2.4),.03);hand(r,0,f?add(world(F,[.22,.5,.3]),[0,.05*sin(t*8),0]):rest(F,0,p),13);if(d<7&&leg(p)<.5){m.stop=0;turn(r,'flee');return}if(u>5.2){r.phone=false;E2.called?.(p,r.by);done(p,r,18);return}}
   if(t>.8)hand(r,1,world(F,[-.13,.72,.06]),22);if((r.pr=(r.pr??1)-h)<0){r.pr=rnd(.55,1.2);voice(p,rand()<.55?'hey':'hm')}},
  scoot(p,r,h){ // 跌坐在地上,用手腳撐著往後退
   const F=r.F,t=r.t,m=r.z,f=foe(r.by),q=f?.p,d=q?far(p,q[0],q[2]):20;p.walkOn=false;r.face=1;r.look=q?[q[0],q[1]+.3,q[2]]:null;r.lim=1e9;if(once(r,'a'))voice(p,'wah');const up=m.up?clamp((t-m.up)/.85):0,k=1-smooth(0,1,up);turnTo(p,r,q,3);
   T(r,mix(.1,-.62,k),.05*sin(t*7)*k,.1*sin(t*7+1)*k,mix(.05,.63,k));r.gait+=h*7;const g=sin(r.gait),go_=t>.35&&!m.up&&d<9;
   for(const i of[0,1]){const e=i?-1:1,s=i?-g:g,w=add([F.P[0],base(p)+.05+.05*max(0,-s),F.P[2]],K.rotY(p.a,[e*.27,0,-.3-.07*s]));hand(r,i,k>.5?w:rest(F,i,p),k>.5?20:12)}
   if(k>.35)r.stepTo=[0,1].map(i=>{const e=i?-1:1,s=i?g:-g;return add([F.P[0],base(p)+.03+.05*max(0,s),F.P[2]],K.rotY(p.a,[e*.15,0,.5+.13*s]))});
   if(go_){const a=q?atan2(p.x-q[0],p.z-q[2]):p.a+PI;for(const o of[0,.7,-.7,1.4,-1.4])if(way(p.x+sin(a+o)*.6,p.z+cos(a+o)*.6)){const v=.62+.3*max(0,g);r.s=[sin(a+o)*v,cos(a+o)*v];break}}
   if((r.pr=(r.pr??.8)-h)<0){r.pr=rnd(.9,1.8);voice(p,'wah')}if(!m.up&&(t>2.4&&d>4.2||t>5.5))m.up=t;if(up>=1){if(d<16&&f)turn(r,p.likes==='angry'?'throw':'flee');else done(p,r)}},
  help(p,r,h){ // 旁邊的人跑過來,跪下幫忙按住傷口
   const F=r.F,t=r.t,m=r.z,q=folk[r.who],J=q?.r?.J;p.walkOn=false;if(!q||q.st==='in'||q.rider||t>32||E2.danger?.(p,9)){if(E2.danger?.(p,12)&&!p.kid){const b=E2.danger(p,12);turn(r,'flee');r.by=b;return}done(p,r,8);return}
   const at=J?lerp(J.P,J.N,.5):[q.x,base(p)+.7,q.z],d=far(p,at[0],at[2]);r.look=J?J.N:[q.x,1.4,q.z];r.face=d>2?1:5;
   if(!m.k&&d>.72){if(once(r,'a'))voice(p,'wah');const a=steer(p,r,h,atan2(at[0]-p.x,at[2]-p.z),min(3.6,max(.6,d-.5)));dash(p,r,h,a,min(3.4,.7+d*1.1)*spry(p));if(r.stuck&&t>4)done(p,r,0);return}
   halt(p,r,h);turnTo(p,r,at,5);if(!m.k){m.k=t;m.n=0}const u=t-m.k,dn=smooth(0,.6,u)*(1-smooth(0,.6,u-(m.end||99)));T(r,.55*dn,0,.03*sin(t*3),.47*dn);const w=HM()?.sore?.(q)||at;both(p,r,(e,i)=>add(add(w,K.rotY(p.a,[e*.045,0,0])),[0,.05+.012*sin(t*5+i),0]),20);if(u>.7){HM()?.tend?.(q,h);if((r.pr=(r.pr??.5)-h)<0){r.pr=rnd(1.4,2.8);voice(p,'hm')}}
   if(m.end===undefined&&(u>11||q.r?.kind!=='down'&&u>(E2.cant(q)?12:3)||HM()?.of(q)?.dead&&u>4))m.end=u;if(m.end!==undefined&&u>m.end+.7){if(HM()?.of(q)?.dead){turn(r,'gasp');r.at={p:q.fi};r.wait=0}else done(p,r,0)}},

  /* ---- 騎士 ---- */
  bail(p,r,h){ // 還在車上:有的人催油門騎走,有的靠邊停下來跳車
   const c=p.rider,F=r.F,t=r.t,m=r.z,f=foe(r.by),d=f?far(p,f.p[0],f.p[2]):30;if(!c){turn(r,'flee');return}r.look=f&&t%1.4<.6?f.p:null;r.face=1;T(r,.05,0,0,0);rest2(p,r,20);if(r.stay&&t<(r.lag||0)){p.walkOn=false;return} // 嚇到愣住一下才反應過來
   if(m.k===undefined){const big=f?.kind==='bear';m.k=!r.stay&&!(p.lost>.12)&&!(big&&d<7&&c.v<4)&&hash(p,.5772)<(p.likes==='scared'?.6:.35)&&!(p.hits>1)?'zoom':'stop'}
   if(m.k==='zoom'){p.walkOn=true;c.rushT=max(c.rushT||0,5);if(t<.4&&once(r,'a'))voice(p,'wah');if(t>1.4&&c.v<.6&&d<9){m.k='stop'}else if(t>4){p.walkOn=false;end(p)}return}
   const hard=d<8||t>2.2;if(!hard&&c.v>1.5){p.walkOn=true;c.slowT=.4;c.want=1.1}else p.walkOn=false;if(c.v<.9||t>5)unseat(p,{how:'jump',by:r.by},true)},
  off(p,r,h){ // 從車上跳下來:往旁邊落地,屈腿緩衝
   const F=r.F,t=r.t,e=r.side||1;p.walkOn=false;r.face=1;const u=clamp(t/.42);r.lim=1e9;if(t<.42)r.s=[cos(p.a)*e*2.1+sin(p.a)*.5,-sin(p.a)*e*2.1+cos(p.a)*.5];p.gy=t<.42?(E2.land?.(p.x,p.z)??0)+.3*sin(PI*u):p.gy;T(r,t<.42?.2:.45*smooth(.95,.42,t),-e*.12*(1-u),0,t<.42?.05:.26*smooth(.95,.42,t));both(p,r,k=>world(F,[k*.4,.45,.15]),16);if(once(r,'a'))voice(p,'wah');
   if(t>.95){const f=foe(r.by),k=f?answer(p,r):null;if(!f)turn(r,'back');else if(k==='bleed'||k==='cower'&&!r.z.dead){turn(r,far(p,f.p[0],f.p[2])<14&&leg(p)<.5?'flee':'bleed')}else{const z=r.z.dead;turn(r,k);r.z.dead=z}}},
  back(p,r,h){ // 沒事了,走回去把機車扶起來
   const c=p.mount,F=r.F,t=r.t,m=r.z,D=c?.down;p.walkOn=false;if(!c||p.rider){end(p);return}if(!D){r.face=0;halt(p,r,h);rest2(p,r);if(t>3)mount(p,true);return}const b=E2.danger?.(p,11);if(b){turn(r,'flee');r.by=b;return}
   const s=D.side,x=D.x+cos(D.a)*s*.62,z=D.z-sin(D.a)*s*.62,d=far(p,x,z);r.face=0;r.look=d<4?[D.x,.4,D.z]:null;
   if(!m.k&&d>.4){const a=steer(p,r,h,atan2(x-p.x,z-p.z),min(3.6,max(.6,d-.3)));dash(p,r,h,a,min(d<3?1.3:1.9,.5+d*1.2)*max(.35,spry(p)));if(t>45||r.stuck&&t>8&&d>3){p.x+=(x-p.x)*min(1,h*2);p.z+=(z-p.z)*min(1,h*2)}return}
   halt(p,r,h);m.k=(m.k||0)+h;const u=clamp(m.k/1.3);turnTo(p,r,[D.x,.4,D.z],6);T(r,.8*sin(PI*u),0,0,.36*sin(PI*u));both(p,r,(e,i)=>u<1?add([D.x,D.y+.35+.45*u,D.z],K.rotY(D.a,[0,0,i?.3:-.25])):rest(F,i,p),17);if(m.k>1.35&&boss())mount(p)}
 };

 /* ---- 上車、下車 ---- */
 // 路邊在哪裡:往右找到人行道
 function curb(c){const R=[-cos(c.a),sin(c.a)],F=[sin(c.a),cos(c.a)],go_=min(3.2,c.v*.42);let l=0;for(;l<6.4;l+=.2){const y=E2.land?.(c.x+R[0]*l,c.z+R[1]*l);if(y!=null&&y>.1)break}if(l>=6.4)l=1.1;else l+=.3;for(const g of[go_,go_*.5,0,-1]){const x=c.x+R[0]*l+F[0]*g,z=c.z+R[1]*l+F[1]*g,y=E2.land?.(x,z)??0;if(!E2.solid?.(x,y+.5,z,.4,true))return{x,z,y}}return{x:c.x+R[0]*(l-.6),z:c.z+R[1]*(l-.6),y:0}}
 /* how:'jump' 自己跳下來、'fell' 被打下來(接著由 harm.fell 倒地)。quiet:每台電腦自己都會走到這一步,不用再通知 */
 function unseat(p,o={},quiet){
  const c=p.rider;if(!c)return false;seat(p);const q=o.at&&{x:o.at[0],z:o.at[1],y:o.at[2]}||curb(c),e=1,sp=c.v;S.lay(c,q.x,q.z,c.a+(o.a??clamp(sp*.06,0,.5)),e,q.y,[c.x,c.z,c.a]);p.rider=null;p.st='foot';p.gy=0;p.footT=0;if(!out.includes(p))out.push(p);K.heads.delete(p);thump([c.x,.4,c.z],.6);E2.crashed?.(c,sp);
  if(!quiet)E.tell?.({e:'off',i:p.fi,how:o.how||'jump',by:o.by||null,at:[c.down.x,c.down.z,c.down.y].map(v=>+v.toFixed(2)),a:+(c.down.a-c.down.from[2]).toFixed(2)});
  if(o.how!=='fell'&&!p.r?.g)go(p,'off',{by:o.by||null,side:e},true);return true}
 function mount(p,quiet){const c=p.mount;if(!c||p.rider)return false;if(c.down&&!S.raise(c,quiet?{any:1}:null))return false;p.rider=c;p.st='ride';p.gy=null;p.mv=0;const i=out.indexOf(p);if(i>=0)out.splice(i,1);if(p.r)end(p);p.rush=0;p.busy=false;p.gw=0;seat(p);if(!quiet)E.tell?.({e:'on',i:p.fi});return true}
 // 死掉的、傷重被送走的騎士:換一個人,從別的地方騎出來
 function renew(p){const c=p.mount;if(!c)return;if(c.down)S.raise(c,{far:q=>(E2.harm?.watching?.()||[]).every(e=>hypot(e[0]-q.x,e[2]-q.z)>70)});if(!c.down)mount(p,true)}
 // 沒有路線的人受傷時往哪裡走:離攻擊他的遠一點,往路邊
 function stroll(p,r,h,v){const f=foe(r.by),D=p.mount?.down,q=f&&far(p,f.p[0],f.p[2])<16?null:D,g=q?atan2(q.x-p.x,q.z-p.z):f?atan2(p.x-f.p[0],p.z-f.p[2]):p.a;if(q&&far(p,q.x,q.z)<1.2){p.mv=0;return}const a=steer(p,r,h,g),s=v||1.35*(p.wk||.6);p.a=p.want=wrap(p.a+clamp(wrap(a-p.a),-2.2*h,2.2*h));if(!r.stuck&&way(p.x+sin(p.a)*.4,p.z+cos(p.a)*.4)){p.x+=sin(p.a)*s*h;p.z+=cos(p.a)*s*h;p.mv=s}else p.mv=0}

 /* ---- 每一格 ---- */
 let slow=0,look=0,care=0;
 function tick(dt,frozen){
  if(!(dt>0))return;fly(dt);paint();if((look-=dt)<0){look=.12;around()}
  for(const p of riders)if(!p.rider)p.footT=(p.footT||0)+dt;
  if(!boss())return;if((slow-=dt)<0){slow=.3;
   for(const p of riders){if(p.rider){const c=p.rider;if(!p.busy&&c.v<3.2)for(const b of E.bears?.()||[]){const d=hypot(b.x-c.x,b.z-c.z),at=sin(b.a)*(c.x-b.x)+cos(b.a)*(c.z-b.z);if(d<(b.mood>=2?7:4.4)&&(b.v>1||b.mood>=2||d<3.2)&&at>0){go(p,'bail',{by:b.ref,stay:1,lag:+(.45+.75*hash(p,.7071)).toFixed(2)});break}}continue}
    if(p.busy||p.st!=='foot')continue;const b=E2.danger?.(p,13);if(b)go(p,'flee',{by:b});else go(p,'back',{})}}
  if((care-=dt)<0){care=.9;nurse()}}
 // 路上有人、有倒著的機車:車放慢,往旁邊繞
 function around(){
  const L=[];for(const p of out)if(p.st!=='in'&&(p.gy!=null&&p.gy<.1||p.r?.kind==='down')&&E2.off?.(p.x,p.z))L.push([p.x,p.z,p.r?.kind==='down'?1:0,.35]);for(const p of riders){const D=p.mount?.down;if(D&&D.y<.1)L.push([D.x,D.z,1,.5])}
  for(const[x,z,flat,w]of L)for(const c of S.cars){if(c.down)continue;const dx=x-c.x,dz=z-c.z;if(abs(dx)>24||abs(dz)>24)continue;const s=sin(c.a),k=cos(c.a),f=dx*s+dz*k-c.len*.5,l=-dx*k+dz*s+(c.veer||0),W=c.len>9?1.35:c.t==='scooter'?.35:.95;if(f<-c.len-.6||f>5+c.v*1.7||abs(l)>W+w+.35)continue;
    if(!flat&&f>0&&c.wait<5){if(f<1.6+c.v*c.v/7){c.halt=max(c.halt||0,.35);c.slam=c.v>4}if(c.wait>1.2&&!((c.honkT||0)>S.T.time)){c.honkT=S.T.time+6;horn([c.x,1,c.z])}continue}
    const near=abs(l)<.7&&c.want&&c.slowT>0?-sign(c.want):l>0?1:-1,need=W+w+.12-abs(l-(c.veer||0)); // 選好一邊就不換,不然車會左右搖擺,從人身上開過去
    if(f>-.4&&(f<c.v*c.v/9||need>0&&f<need*1.6+c.v*.5+.5))c.halt=max(c.halt||0,.15);c.slowT=.6;c.veer??=0;c.want=l-near*(W+w+.5);c.tight=need>0&&f>-.4&&f<4}}
 // 旁邊的人:有人正在被攻擊就去趕走動物,動物走了就去幫倒在地上的人
 function nurse(){const H=HM();if(!H)return;for(const V of H.hurt.values()){const p=V.p;if(!p||V.dead||p.st==='in'||p.rider)continue;const f=foe(V.by),hot=f&&V.hitAt!==undefined&&E2.now-V.hitAt<5&&far(p,f.p[0],f.p[2])<6,L=out.filter(q=>q!==p&&!q.kid&&!q.on&&q.st!=='in'&&q.st!=='foot'&&!H.of(q)&&far(q,p.x,p.z)<(hot?15:22)&&(!q.busy||['gasp','photo','call','wary','giggle'].includes(q.r?.kind))).sort((a,b)=>far(a,p.x,p.z)-far(b,p.x,p.z));
   if(hot){if((V.aid||0)<E2.now){V.aid=E2.now+4.5;let n=0;for(const q of L){if(n>=2)break;if(q.likes==='angry'||q.likes==='calm'&&Math.random()<.5){go(q,'throw',{by:V.by,help:1});n++}}}continue}
   if((p.r?.kind==='down'||E2.cant(p))&&V.q>1e-4&&!E2.danger?.(p,12)&&!folk.some(q=>q.r?.kind==='help'&&q.r.who===p.fi)&&(V.calm=(V.calm||0)+1)>2){const q=L.find(q=>q.likes!=='scared');if(q){V.coming=E2.now+min(9,far(q,p.x,p.z)/3+2.5);go(q,'help',{who:p.fi})}}}}
 // 連線
 function remote(d){const p=folk[d.i];if(!p?.mount)return;if(d.e==='off'){if(p.rider&&Array.isArray(d.at)&&d.at.length===3&&d.at.every(v=>Number.isFinite(v)&&abs(v)<2e3))unseat(p,{how:d.how==='fell'?'fell':'jump',by:typeof d.by==='string'?d.by:null,at:d.at,a:clamp(+d.a||0,-1,1)},true)}else if(d.e==='on')mount(p,true)}
 // 別台電腦送來的車子狀態:倒著,可是我這邊人還在車上(或反過來)
 function agree(c){const p=riders.find(q=>q.mount===c);if(!p)return;if(c.down&&p.rider){p.rider=null;p.st='foot';p.footT=0;p.gy=0;if(!out.includes(p))out.push(p);const D=c.down;p.x=D.x+cos(D.a)*.7;p.z=D.z-sin(D.a)*.7}else if(!c.down&&!p.rider&&p.r?.kind!=='down')mount(p,true)}
 const api={unseat,mount,renew,stroll,tick,things,toss,remote2:remote,agree,foe,danger(p,R){for(const b of E.bears?.()||[])if(!b.dead&&far(p,b.x,b.z)<R*(b.mood>=2?1:b.v>2.2?.8:.5))return b.ref;return null},called(p,by){if(by&&by===E.me?.())E.say?.(`${WHO(p)}打電話報警了`)}};
 return{ACT,answer,DASH:['sos','fight','throw','help','back'],api}
};
