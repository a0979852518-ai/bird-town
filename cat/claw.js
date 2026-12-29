/* 玩家的貓攻擊人。抓在人身上時:左鍵或 E 用爪子抓、右鍵用嘴咬,抓到哪裡看你爬到哪裡(腿、肚子、胸口、背、臉);在地上時 E 抓腳。
   傷口、流血、人的反應都在 town/harm.js。 */
(function(){'use strict';
const PET=window.PET,P=PET.Player.prototype,{math:{clamp,smooth}}=PET,{sin,cos,PI}=Math;
// 現在這個位置抓得到哪裡:身體上的角度和高度
P.spot_=function(g){const y=g.y>.33?.74:g.y<-.02?clamp(g.y-.05,-.32,-.08):g.y+.1;return{th:g.th,y}};
P.claw=function(bite){const g=this.held;if(!g||g.lost||this.slashT>0)return;if(g.ped.kid){this.harm.kidNote();return}this.slash={t:0,T:bite?.6:.28,bite,done:false};this.slashT=bite?.75:.33;this.clawAt=this.t};
P.clawing=function(dt){this.slashT=Math.max(0,(this.slashT||0)-dt);const s=this.slash,g=this.held;if(!s)return;s.t+=dt;if(!g||g.lost||s.t>=s.T){this.slash=null;return}
 if(!s.done&&s.t>s.T*.42){s.done=true;const q=this.spot_(g),n=g.n;this.harm.person(g.ped,{th:q.th+(Math.random()-.5)*(q.y>.6?.3:.7),y:q.y+(Math.random()-.5)*.05,d:s.bite?.095:.036,h:s.bite?.4:.19,f:s.bite?.008:.003,v:n.map(v=>v*2.2)});this.K.kick=Math.max(this.K.kick,s.bite?.3:.16)}};
// 揮爪時身體往前撲一下。回傳往牆裡、往上各動多少,和前傾多少
P.lunge=function(){const s=this.slash;if(!s)return null;const u=s.t/s.T,z=sin(PI*clamp(u))*(s.bite?1.25:1);return{in:.05*z,up:(s.bite?.05:.03)*z,lean:.32*z}};
// 站在地上抓腳
P.swipe=function(){const q=this.harm?.legs(this.p,this.facing,.72);if(!q)return false;const p=this.p,f=this.facing;return this.harm.person(q,{w:[p[0]+f[0]*.2,.32,p[2]+f[2]*.2],d:.036,h:.24,f:.003,v:f.map(v=>v*1.6)})};
P.clawTip=function(){const g=this.held;if(!g||!this.harm)return'';if(g.ped.kid)return'W 上　S 下　Space 跳開　C 放手';const q=this.spot_(g),s=this.people.patchAt(g.ped,q.th,q.y);return`左鍵 抓${this.harm.PART[s.part]}　右鍵 咬　W S A D 換位置　Space 跳開　C 放手`};
})();
