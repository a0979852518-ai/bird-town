/* 人倒下時的身體:骨架放軟。物理用 cat/fall.js 的 PET.Soft(和貓、老鷹同一套),質點和關節活動範圍是人自己的。
   輸入、輸出都是「關節在哪裡」(J),畫的方式在 town/people.js。單位是模型單位,再乘身高。 */
(function(){'use strict';
const PET=()=>window.PET,sub=(a,b)=>[a[0]-b[0],a[1]-b[1],a[2]-b[2]],add=(a,b,k=1)=>[a[0]+b[0]*k,a[1]+b[1]*k,a[2]+b[2]*k],cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]],two=f=>['L','R'].flatMap(f);
// 名字: [半徑, 質量的倒數, 站著的時候在哪裡]。前 10 個是軀幹和頭
const PT={pel:[.13,1,[0,.82,0]],che:[.13,1,[0,1.3,0]],nek:[.07,1.1,[0,1.42,0]],hed:[.13,1.3,[0,1.58,0]],crn:[.08,1.7,[0,1.74,0]],nos:[.05,2,[0,1.56,.14]],hL:[.09,1.2,[.1,.84,0]],hR:[.09,1.2,[-.1,.84,0]],sL:[.08,1.2,[.27,1.37,0]],sR:[.08,1.2,[-.27,1.37,0]],
 eL:[.05,2.2,[.29,1.1,0]],eR:[.05,2.2,[-.29,1.1,0]],wL:[.045,3,[.29,.85,0]],wR:[.045,3,[-.29,.85,0]],kL:[.07,1.6,[.1,.42,.01]],kR:[.07,1.6,[-.1,.42,.01]],aL:[.06,2.4,[.1,.05,0]],aR:[.06,2.4,[-.1,.05,0]]};
const NAMES=Object.keys(PT),I=Object.fromEntries(NAMES.map((n,i)=>[n,i])),BODY=['pel','che','nek','hL','hR','sL','sR'],LINK=[];BODY.forEach((a,i)=>BODY.slice(0,i).forEach(b=>LINK.push([a,b])));LINK.push(['nek','hed'],['hed','crn'],['hed','nos'],['crn','nos'],...two(s=>[['s'+s,'e'+s],['e'+s,'w'+s],['h'+s,'k'+s],['k'+s,'a'+s]]));
const RANGE=[['crn','che',.74,1.04],['nos','che',.6,1.15],['crn','sL',.74,1.3],['crn','sR',.74,1.3],['kL','kR',.7,3.6],['aL','aR',.6,4.6],...two(s=>{const o=s==='L'?'R':'L';return[['s'+s,'w'+s,.35,1.01],['h'+s,'a'+s,.42,1.01],['e'+s,'s'+o,.72,1.42],['w'+s,'che',.5,1.5],['k'+s,'h'+o,.7,1.42],['k'+s,'che',.55,1.02],['a'+s,'pel',.4,1.02]]})];
const SPEC={P:Object.fromEntries(NAMES.map(n=>[n,['',PT[n][0],PT[n][1]]])),LINK,RANGE,core:10,mid:['pel','che'],size:1.05,air:[.002,.004],axis:['nek','pel'],flail:[],
 pull:[...two(s=>[['e'+s,'s'+s,'p'],['w'+s,'s'+s,'p'],['k'+s,'h'+s,'p'],['a'+s,'h'+s,'p']]),['crn','nek','p'],['nos','nek','p']]};
const STAND=NAMES.map(n=>PT[n][2]);
let Doll=null;
// J:{P,q,N,h, hip,knee,ank,sh,elb,wr:[左,右]};v 速度、spin 轉速
window.TownDoll=function(J,k,town,v,spin){
 const {Q,Soft}=PET();if(!Doll)Doll=class extends Soft{constructor(...a){super(SPEC,...a)}
  // 換回關節
  get joints(){const x=this.x,F=this.skin.frames(x),g=n=>['L','R'].map(s=>[...x[I[n+s]]]),fr=Q.rot(F.p,[0,0,1]);return{P:[...x[I.pel]],q:F.p,N:[...x[I.nek]],h:F.h,hip:g('h'),knee:g('k'),ank:g('a'),sh:g('s'),elb:g('e'),wr:g('w'),fw:fr,ft:fr,fb:fr}}};
 const at=(o,q,y,z=0)=>add(o,Q.rot(q,[0,y*k,z*k])),x0=[J.P,at(J.P,J.q,.48),J.N,at(J.N,J.h,.16),at(J.N,J.h,.32),at(J.N,J.h,.14,.14),...['hip','sh','elb','wr','knee','ank'].flatMap(n=>[J[n][0],J[n][1]])].map(a=>[...a]);
 const skin={M:{m:{stand:STAND}},k,x0,frames:x=>({p:Q.basis(sub(x[I.nek],x[I.pel]),cross(sub(x[I.sL],x[I.sR]),sub(x[I.nek],x[I.pel]))),h:Q.basis(sub(x[I.crn],x[I.hed]),sub(x[I.nos],x[I.hed]))})};
 return new Doll(skin,town,v,spin)};
window.TownDoll.N=NAMES.length;window.TownDoll.I=I;window.TownDoll.W=NAMES.map(n=>1/PT[n][1]);
})();
