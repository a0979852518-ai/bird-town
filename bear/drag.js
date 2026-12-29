/* 棕熊咬住人:拖著走、甩頭、扯斷、鬆口。
   咬到的時候還按著(玩家的右鍵,或野生棕熊決定要拖),嘴巴就不放。人的身體掛在牙齒上,由 town/harm.js 的骨架物理算;熊拖著六七十公斤的人走得慢、轉得慢,主要是倒退著拖。
   甩頭是真的把頭左右擺,對方的身體跟著被甩;重傷的手腳會被扯斷,斷掉的還叼在嘴裡,鬆口才掉。 */
(function(){'use strict';
const BEAR=window.BEAR,PET=window.PET,{math:{clamp,mix,smooth,damp}}=PET,{sin,cos,hypot,abs,max,min,PI}=Math,P=BEAR.Bear.prototype,SHAKE=.95;
P.seize=function(p,part){const H=this.E.harm?.();if(this.grip||!H)return false;if(!/^(arm|leg)/.test(part)&&Math.random()<.65)part=H.limbNear(p,this.ref)||part;if(!H.grip(p,this.ref,part))return false;this.grip={p,part,t:0,m:H.manMass(p),k:0,s:0,n:0,gone:0,aim:[0,0]};this.kick=max(this.kick,.5);return true};
// 鬆口
P.unhand=function(){const g=this.grip,H=this.E.harm?.();if(g){this.grip=null;if(g.p.r?.grip?.by===this.ref)H?.drop(g.p)}if(this.morsel){this.morsel=0;H?.limbs?.drop(this.ref,this.facing.map((q,i)=>i===1?.4:q*.6));this.E.tell?.({e:'loose',by:this.ref})}};
P.tug=function(){const g=this.grip;if(!g||g.s>0||this.act)return false;if(this.stamina<.05){this.tell('太累了，甩不動');return false}g.s=SHAKE;g.hit=false;this.stamina=max(0,this.stamina-.055);this.cry('growl',.9);return true};
/* 拖:D.haul -1 倒退、1 往前;D.veer 左右。回傳這一小步往前多少 */
P.haul=function(h){
 const g=this.grip,D=this.drive,r=g.p.r,ok=r?.kind==='down'&&r.grip?.by===this.ref;g.t+=h;if(ok)g.gone=0;else if((g.gone+=h)>.12){this.grip=null;return 0}
 const f=this.facing,T=this.town,load=clamp(g.m/110,.35,.75),want=g.s>0||this.rising?0:(D.haul||0)*(D.haul<0?1.12:.86)*(1-load*.35)*(this.blown?.6:1),a=want?1.7:3.2;this.v+=clamp(want-this.v,-a*h,a*h);this.acc=0;
 const w=(D.veer||0)*.72*(g.s>0?.2:1);this.w+=clamp(w-this.w,-2.4*h,2.4*h);this.a=Math.atan2(sin(this.a+this.w*h),cos(this.a+this.w*h));
 if(abs(this.v)>.02){const e=this.v<0?-1.35:1.25,q=T.floor(this.p[0]+f[0]*e,this.p[2]+f[2]*e,this.p[1]+.5);if(q.water||this.p[1]-q.y>.65||q.y-this.p[1]>.45){this.v=0;this.tell(q.water?'後面是水':'這邊過不去')}}
 return this.v*h};
// 每一格:頭要低到哪裡、甩頭
P.gripping=function(h){const g=this.grip;if(!g)return;g.k=min(1,g.k+h*2.6);let yaw=0,roll=0;if(g.s>0){g.s-=h;const u=1-max(0,g.s)/SHAKE,A=sin(PI*clamp(u*1.05)),z=u*SHAKE*2*PI*2.7;yaw=.62*A*sin(z);if(!g.hit&&u>.62){g.hit=true;g.n++;const v=[cos(this.a)*sin(z)*4,1.2,-sin(this.a)*sin(z)*4],H=this.E.harm();if(H.yank(g.p,this.ref,v)){this.morsel=1;this.grip=null;this.cry('snap',1);return}}}
 g.aim[0]=yaw;g.aim[1]=damp(g.aim[1],-.6*smooth(0,1,g.k)+(g.s>0?.16:0),8,h)};
})();
