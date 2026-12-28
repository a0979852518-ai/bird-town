/* 老鷹撞到東西、摔到地上時的骨架。物理用 cat/fall.js 的 PET.Soft,質點和活動範圍是老鷹自己的。
   80 根骨頭分成幾段,每段由兩個質點決定方向,其他小骨頭(羽毛、眼睛)跟著自己那一段走。 */
(function(){'use strict';
const R=window.RAPTOR,PET=window.PET,{Q,math:{clamp}}=PET,{hypot}=Math;
const sub=(a,b)=>[a[0]-b[0],a[1]-b[1],a[2]-b[2]],add=(a,b,k=1)=>[a[0]+b[0]*k,a[1]+b[1]*k,a[2]+b[2]*k],cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]],two=f=>['L','R'].flatMap(f);
// 名字: [骨頭, 半徑, 質量的倒數, 相對那根骨頭的位移]
const P={bod:['Body',.12,1],tal:['Tail',.07,1.1],nek:['Neck',.08,1],shL:['Shoulder.L',.06,1.1],shR:['Shoulder.R',.06,1.1],lgL:['Leg.L',.06,1.2],lgR:['Leg.R',.06,1.2],hed:['Head',.06,1.4],crn:['Head',.045,1.8,[0,.13,.02]],bek:['Head',.03,2,[0,.07,.15]],
 rec:['Tail',.02,4,[0,-.12,-.2]],...Object.fromEntries(two(s=>[['el'+s,['Elbow.'+s,.03,2.4]],['wr'+s,['Wrist.'+s,.028,3]],['pr'+s,['Primaries.'+s,.02,4.5]],['ti'+s,['Fingertips.'+s,.014,6]],['ta'+s,['Tarsus.'+s,.03,2.6]],['fo'+s,['Foot.'+s,.028,3]],['tl'+s,['Talons.'+s,.02,4]]]))};
const CORE=['bod','tal','nek','shL','shR','lgL','lgR'],LINK=[];CORE.forEach((a,i)=>CORE.slice(0,i).forEach(b=>LINK.push([a,b])));
LINK.push(['nek','hed'],['hed','crn'],['hed','bek'],['crn','bek'],['tal','rec'],...two(s=>[['sh'+s,'el'+s],['el'+s,'wr'+s],['wr'+s,'pr'+s],['pr'+s,'ti'+s],['lg'+s,'ta'+s],['ta'+s,'fo'+s],['fo'+s,'tl'+s]]));
const RANGE=[['crn','bod',.62,1.15],['bek','bod',.5,1.3],['crn','shL',.7,1.4],['crn','shR',.7,1.4],['rec','bod',.8,1.08],['rec','lgL',.55,1.35],['rec','lgR',.55,1.35],...two(s=>{const o=s==='L'?'R':'L';return[['sh'+s,'wr'+s,.18,1.02],['el'+s,'pr'+s,.3,1.02],['wr'+s,'ti'+s,.6,1.02],['el'+s,'sh'+o,.62,1.1],['wr'+s,'sh'+o,.42,1.1],['pr'+s,'sh'+o,.3,1.1],['el'+s,'bod',.55,1.3],['wr'+s,'bod',.34,1.3],['lg'+s,'fo'+s,.45,1.12],['ta'+s,'lg'+o,.7,1.6],['fo'+s,'bod',.5,1.15]]}),['foL','foR',.4,2.4]];
const NAMES=Object.keys(P),I=Object.fromEntries(NAMES.map((n,i)=>[n,i]));
// 每一段:最上面的骨頭, 從哪個質點, 指向哪個質點, 接在哪一段後面
const SEG=[['Body','bod',null,null],['Neck','nek',null,'mid'],['Head','hed',null,'head'],['Tail','tal','rec','Body'],...two(s=>[['Shoulder.'+s,'sh'+s,'el'+s,'Body'],['Elbow.'+s,'el'+s,'wr'+s,'Shoulder.'+s],['Wrist.'+s,'wr'+s,'pr'+s,'Elbow.'+s],['Primaries.'+s,'pr'+s,'ti'+s,'Wrist.'+s],['Leg.'+s,'lg'+s,'ta'+s,'Body'],['Tarsus.'+s,'ta'+s,'fo'+s,'Leg.'+s],['Foot.'+s,'fo'+s,'tl'+s,'Tarsus.'+s]])];

class Skin{
 constructor(motion,p,q,k){this.M=motion;const m=this.m=motion.m,B=motion.body;this.k=k;this.X0=[];this.W0=[];for(let i=0;i<m.N;i++){this.X0.push(add(p,Q.rot(q,B.pos(i)),k));this.W0.push(Q.mul(q,B.rot(i)))}
  this.x0=NAMES.map(n=>{const[b,,,o]=P[n],i=m.id[b];return o?add(this.X0[i],Q.rot(this.W0[i],o),k):[...this.X0[i]]});this.F0=this.frames(this.x0);
  if(!m.segments){const root={};SEG.forEach((s,j)=>root[m.id[s[0]]]=j);m.segments=Array.from({length:m.N},(_,i)=>{let a=i;while(a>=0&&root[a]===undefined)a=m.parent[a];return a<0?0:root[a]})}
  this.lids=motion.lids.map(t=>{let a=0;for(let i=0;i<=t.n;i++)if(t.vs[i*3+1]<t.vs[a*3+1])a=i;return[t.node,Array.from(t.vs.subarray(a*3,a*3+3))]})}
 frames(x){const z=sub(x[I.nek],x[I.tal]),y=cross(z,sub(x[I.shL],x[I.shR]));return{p:Q.basis(y,z),h:Q.basis(sub(x[I.crn],x[I.hed]),sub(x[I.bek],x[I.hed]))}}
 apply(x,c,shut){
  const{m,X0,W0,x0,F0,k}=this,B=this.M.body,F=this.frames(x),dp=Q.mul(F.p,Q.inv(F0.p)),dh=Q.mul(F.h,Q.inv(F0.h)),D={},J=[];
  SEG.forEach(([b,a,e,up],j)=>{const from=up==='mid'?Q.slerp(dp,dh,.5):up==='head'?dh:up?D[up]:dp;D[b]=e?Q.mul(Q.fromTo(Q.rot(from,sub(x0[I[e]],x0[I[a]])),sub(x[I[e]],x[I[a]])),from):from;J[j]=[D[b],x[I[a]],X0[m.id[b]]]});
  for(let i=0;i<m.N;i++){const[d,at,o]=J[m.segments[i]],r=Q.rot(d,sub(X0[i],o));B.setPos(i,[(at[0]+r[0]-c[0])/k,(at[1]+r[1]-c[1])/k,(at[2]+r[2]-c[2])/k]);B.setRot(i,Q.mul(d,W0[i]))}
  if(shut)for(const[i,v]of this.lids)B.gs.set(v,i*3);B.commit()}
}
const SPEC={P,LINK,RANGE,core:10,mid:['bod','nek','tal'],size:1.15,air:[.006,.05],own:true,axis:['nek','tal'],rest:m=>m.sample(m.clips.LookAround,0,m.pose()),
 flail:[['tiL',0,'p',[0,1,0]],['tiR',.6,'p',[0,1,0]],['prL',.3,'p',[0,1,0]],['prR',.9,'p',[0,1,0]]],
 pull:[...two(s=>[['el'+s,'sh'+s,'p'],['wr'+s,'sh'+s,'p'],['pr'+s,'sh'+s,'p'],['ti'+s,'sh'+s,'p'],['ta'+s,'lg'+s,'p'],['fo'+s,'lg'+s,'p'],['tl'+s,'lg'+s,'p']]),['crn','nek','p'],['bek','nek','p'],['rec','tal','p']]};
class Limp extends PET.Soft{constructor(motion,p,q,k,town,v,spin){super(SPEC,new Skin(motion,p,q,k),town,v,spin);const c=this.x[I.bod]; // 撞上去那一刻翅膀可能已經插在牆裡:先收回身體這一側
  for(let i=1;i<this.x.length;i++){const d=sub(this.x[i],c),l=hypot(...d);if(l<.05)continue;const h=town.ray(c,d.map(a=>a/l),l+this.r[i]*.5,false);if(h)this.x[i]=add(h.p,h.n,this.r[i]+.002)}}}
R.Skin=Skin;R.Limp=Limp;R.LIMP=NAMES.length;
})();
