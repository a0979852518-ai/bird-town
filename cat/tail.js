/* 四足動物 2/4:尾巴。分成兩層,都只碰尾巴的骨頭:
   1. 動畫層:TailSway(整條慢擺)、TailFlick(尾尖甩),疊在目前動作自己的尾巴曲線上。
   2. 慣性層:只算「身體在世界裡的移動、轉彎、煞車、落地」造成的偏移,動畫本身的擺動不會再被放大一次。
   每一節的彈簧由根往尖越來越軟,而且只跟著前一節走,所以動作會從尾根一節一節傳到尾尖。 */
(function(){'use strict';
const PET=window.PET,{Q,POSE:S,math:{clamp,mix,smooth,damp}}=PET,{sin,cos,hypot,max,min,abs,sqrt,exp}=Math,STEP=1/120;
class Tail{
 constructor(model,names,opt={}){
  this.m=model;this.ids=names.map(n=>model.id[n]);this.n=this.ids.length;this.opt={sway:'TailSway',flick:'TailFlick',soft:9,firm:22,gain:1.7,limit:.1,counter:.2,floor:.022,...opt};
  this.sway={t:Math.random()*9,w:0,v:0,want:0,rest:1};this.flick={t:9,w:0,next:2+Math.random()*5,tip:false};
  this.rho=new Float32Array(this.n*3);this.vel=new Float32Array(this.n*3);this.left=0;this.prev=this.v=this.acc=null;this.on=true;this.layers=true;
  this.buf=model.pose();this.ref=model.pose();const f=model.clips[this.opt.flick];if(f)model.sample(f,0,this.ref,true);
  this.mask=new Float32Array(model.N)
 }
 // mood:{sway 0~1 想擺多大, rate 擺動快慢, flick 每秒甩幾次, tip 只動尾尖}
 layer(pose,mood,dt){
  if(!this.layers)return;const{m,sway:s,flick:f,ids,n}=this,W=m.clips[this.opt.sway],K=m.clips[this.opt.flick];
  if((s.rest-=dt)<0){s.rest=3+Math.random()*8;s.want=Math.random()<.28?.1:.45+Math.random()*.5} // 有時擺、有時停,每次幅度都不同
  const goal=mood.tip?0:s.want*mood.sway;s.v+=((goal-s.w)*9-s.v*6)*dt;s.w=clamp(s.w+s.v*dt);
  if(W){s.t=(s.t+dt*mood.rate)%W.duration;if(s.w>.004){m.sample(W,s.t,this.buf,true);this.mask.fill(0);ids.forEach((i,k)=>this.mask[i]=s.w*smooth(0,.12,s.w));m.blend(pose,this.buf,this.mask)}}
  if(!K)return;
  if(f.t>=K.duration){f.w=0;if((f.next-=dt*mood.flick)<0){f.t=0;f.fade=1;f.tip=mood.tip;f.next=.5+Math.random()*1.2;f.amp=.6+Math.random()*.4;f.rate=.85+Math.random()*.45}}
  else{f.t+=dt*f.rate;if(mood.tip!==f.tip)f.fade=max(0,(f.fade??1)-dt*5);else f.fade=min(1,(f.fade??1)+dt*5);f.w=f.amp*f.fade*smooth(0,.3,f.t)*smooth(0,.35,K.duration-f.t);
   if(f.w>.004){m.sample(K,f.t,this.buf,true);
    if(!f.tip){this.mask.fill(0);ids.forEach((i,k)=>this.mask[i]=f.w*smooth(-.1,.5,k/n));m.blend(pose,this.buf,this.mask)}
    else ids.forEach((i,k)=>{const w=f.w*smooth(.35,.75,k/(n-1));if(w<=0)return;const o=i*S+3,r=this.ref,b=this.buf,e=Q.mul(Q.inv([r[o],r[o+1],r[o+2],r[o+3]]),[b[o],b[o+1],b[o+2],b[o+3]]);pose.set(Q.norm(Q.mul([pose[o],pose[o+1],pose[o+2],pose[o+3]],Q.part(e,w))),o)})}} // 坐著、伏低時尾巴的形狀不變,只加上尾尖的甩動
 }
 // g:{x,y,z,yaw,scale, turn 轉速, accel 前後加速度(模型單位)};tension 1=平常,越大越硬
 physics(body,g,dt,tension=1){
  const{ids,n,rho,vel,opt}=this;if(!this.on){rho.fill(0);vel.fill(0);this.prev=this.acc=null;return}
  const P=ids.map(i=>body.pos(i)),E=[];for(let i=0;i<n-1;i++)E.push([P[i+1][0]-P[i][0],P[i+1][1]-P[i][1],P[i+1][2]-P[i][2]]);E.push(E[n-2].slice()); // 最後一節沒有子骨頭,方向沿用前一節
  // 尾根和尾尖如果固定在身體上,在世界裡會有多大的加速度(尾巴自己的動畫不算進去)
  const at=(o,r)=>{const v=Q.rot(o.q,[r[0],r[1]+(o.bob||0),r[2]]);return[o.x/o.scale+v[0],o.y/o.scale+v[1],o.z/o.scale+v[2]]},ends=[P[0],P[n-1]],now={x:g.x,y:g.y,z:g.z,q:g.q,scale:g.scale,bob:g.bob||0};
  if(this.prev&&dt>0&&dt<.12){const v=ends.map(r=>{const a=at(this.prev,r),b=at(now,r);return b.map((x,j)=>(x-a[j])/dt)}),f=1-exp(-dt/.05);
   if(this.v)this.acc=(this.acc||[[0,0,0],[0,0,0]]).map((A,k)=>A.map((x,j)=>x+(clamp((v[k][j]-this.v[k][j])/dt,-20,20)-x)*f));this.v=v}else{this.v=null;this.acc=null}
  this.prev=now;
  const back=Q.inv(g.q),hang=Q.rot(back,[0,-1,0]).map((v,j)=>(v+(j===1?1:0))*(opt.droop??2.2)),A=(this.acc||[[0,0,0],[0,0,0]]).map(a=>{const v=Q.rot(back,a);return[v[0]-hang[0],v[1]*.6-hang[1],v[2]-hang[2]]}); // 身體斜著或貼在牆上時,尾巴還是會往地面垂
  // 主動平衡:轉彎時往反方向偏,煞車時抬高、加速時往後伸
  const yaw=clamp((g.turn||0)*opt.counter,-.55,.55)/n,rise=clamp(-(g.accel||0)*.05,-.16,.3)/n;
  this.left=min(this.left+min(dt,.1),.1);
  while(this.left>=STEP){this.left-=STEP;for(let i=0;i<n;i++){const u=(i+1)/n,o=i*3,e=E[i],l=hypot(...e)||1e-6,w0=mix(opt.firm,opt.soft,u**.8)*tension,k=w0*w0,z=2*w0*mix(.9,.55,u),a=[0,1,2].map(j=>-mix(A[0][j],A[1][j],u)*opt.gain*u),
     push=[(e[1]*a[2]-e[2]*a[1])/l,(e[2]*a[0]-e[0]*a[2])/l,(e[0]*a[1]-e[1]*a[0])/l],bias=[rise,yaw,0]; // 慣性力 × 這一節的方向 = 讓它彎的力矩
    for(let j=0;j<3;j++){const goal=i?mix(bias[j],rho[o-3+j],.6):bias[j];vel[o+j]=clamp(vel[o+j]+(k*(goal-rho[o+j])-z*vel[o+j]+push[j])*STEP,-2.4,2.4);rho[o+j]=clamp(rho[o+j]+vel[o+j]*STEP,-opt.limit,opt.limit)}}} // 跟著前一節走:動作由根往尖傳
  // 每一節多轉「前面所有節累積的量」,長度不變;尾巴不會穿到地下
  let p=P[0],R=[0,0,0];const floor=opt.floor;for(let i=0;i<n;i++){R=[R[0]+rho[i*3],R[1]+rho[i*3+1],R[2]+rho[i*3+2]];const a=hypot(...R),q=a>1e-6?Q.axis(R[0]/a,R[1]/a,R[2]/a,a):[0,0,0,1],e=E[i],L=hypot(...e)||1e-6;let t=a>1e-6?Q.rot(q,e):e,turn=q;
   const own=P[i][1]+e[1],low=min(own,floor),gap=low-(p[1]+t[1]);if(gap>0){const y=t[1]+gap,h=hypot(t[0],t[2])||1e-6,f=sqrt(max(1e-10,L*L-min(L*L*.98,y*y)))/h;t=[t[0]*f,y,t[2]*f];turn=Q.fromTo(e,t)}
   if(a>1e-6||gap>0){body.setRot(ids[i],Q.mul(turn,body.rot(ids[i])))}body.setPos(ids[i],p);p=[p[0]+t[0],p[1]+t[1],p[2]+t[2]]}
 }
}
PET.Tail=Tail;
})();
