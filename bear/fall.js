/* 棕熊 3/5:被車撞倒、摔倒時的骨架。物理用 cat/fall.js 的 PET.Soft(和貓、老鷹、人同一套),質點、關節活動範圍、換回骨頭的方式是熊自己的。 */
(function(){'use strict';
const BEAR=window.BEAR,PET=window.PET,{Q}=PET,sub=(a,b)=>[a[0]-b[0],a[1]-b[1],a[2]-b[2]],add=(a,b,k=1)=>[a[0]+b[0]*k,a[1]+b[1]*k,a[2]+b[2]*k],cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]],two=f=>['L','R'].flatMap(f);
// 名字: [骨頭, 半徑, 質量的倒數, 相對那根骨頭的位移]。前 11 個是軀幹和頭:傷害只看這些
const P={pel:['Pelvis',.34,1],spi:['Spine',.35,1],che:['Chest',.35,1],nek:['Neck',.24,1.1],hed:['Head',.2,1.3],crn:['Head',.09,1.9,[0,.27,-.03]],nos:['Head',.07,2,[0,.02,.36]],hL:['Thigh.L',.22,1.2],hR:['Thigh.R',.22,1.2],sL:['Arm.L',.17,1.2],sR:['Arm.R',.17,1.2],
 ...Object.fromEntries(two(s=>[['e'+s,['Forearm.'+s,.12,2]],['p'+s,['FrontPaw.'+s,.11,2.4]],['t'+s,['FrontToes.'+s,.08,3]],['k'+s,['Shin.'+s,.14,1.8]],['o'+s,['Hock.'+s,.1,2.2]],['b'+s,['BackPaw.'+s,.08,2.6]],['u'+s,['BackToes.'+s,.07,3]]]))};
const NAMES=Object.keys(P),I=Object.fromEntries(NAMES.map((n,i)=>[n,i]));
const LINK=[['pel','hL'],['pel','hR'],['hL','hR'],['spi','pel'],['spi','hL'],['spi','hR'],['che','sL'],['che','sR'],['sL','sR'],['nek','che'],['nek','sL'],['nek','sR'],['spi','che'],['nek','hed'],['hed','crn'],['hed','nos'],['crn','nos'],...two(s=>[['s'+s,'e'+s],['e'+s,'p'+s],['p'+s,'t'+s],['h'+s,'k'+s],['k'+s,'o'+s],['o'+s,'b'+s],['b'+s,'u'+s]])];
// 熊的身體粗、關節硬,活動範圍比貓小
const RANGE=[['pel','che',.9,1.03],['spi','nek',.9,1.03],['hL','sL',.78,1.08],['hR','sR',.78,1.08],['hL','sR',.84,1.08],['hR','sL',.84,1.08],['crn','che',.74,1.2],['crn','spi',.8,1.18],['nos','che',.66,1.2],['nos','sL',.66,1.5],['nos','sR',.66,1.5],['crn','sL',.72,1.3],['crn','sR',.72,1.3],
 ...two(s=>{const o=s==='L'?'R':'L';return[['s'+s,'p'+s,.55,1.04],['e'+s,'t'+s,.62,1.12],['h'+s,'o'+s,.6,1.2],['k'+s,'b'+s,.6,1.16],['o'+s,'u'+s,.6,1.3],['e'+s,'che',.74,1.4],['p'+s,'che',.62,1.35],['k'+s,'che',.66,1.25],['k'+s,'pel',.8,1.2],['b'+s,'pel',.5,1.2],['e'+s,'s'+o,.78,1.4],['k'+s,'h'+o,.78,1.4]]}),['pL','pR',.45,2.4],['eL','eR',.55,2],['kL','kR',.62,2.1],['bL','bR',.45,2.6]];

class Skin{
 constructor(motion,p,q,k){this.M=motion;const m=this.m=motion.m,B=motion.body;this.k=k;this.X0=[];this.W0=[];for(let i=0;i<m.N;i++){this.X0.push(add(p,Q.rot(q,B.pos(i)),k));this.W0.push(Q.mul(q,B.rot(i)))}
  this.x0=NAMES.map(n=>{const[b,,,o]=P[n],i=m.id[b];return o?add(this.X0[i],Q.rot(this.W0[i],o),k):[...this.X0[i]]});this.F0=this.frames(this.x0);
  if(!m.lids){m.lids=[];const e=motion.p.eyes.map(n=>m.id[n]),c=m.clips[motion.p.blink];for(const t of c.tracks)if(e.includes(t.node)&&t.at%PET.POSE===7){let a=0;for(let i=0;i<=t.n;i++)if(t.vs[i*3+1]<t.vs[a*3+1])a=i;m.lids.push([t.node,Array.from(t.vs.subarray(a*3,a*3+3))])}}}
 frames(x){const f=(l,r,a,b)=>{const z=sub(x[I[b]],x[I[a]]);return Q.basis(cross(z,sub(x[I[l]],x[I[r]])),z)};return{p:f('hL','hR','pel','spi'),c:f('sL','sR','che','nek'),h:Q.basis(sub(x[I.crn],x[I.hed]),sub(x[I.nos],x[I.hed]))}}
 apply(x,c,shut){
  const{m,X0,W0,x0,F0,k}=this,B=this.M.body,id=m.id,F=this.frames(x),D=n=>Q.mul(F[n],Q.inv(F0[n])),dp=D('p'),dc=D('c'),dh=D('h'),at=n=>x[I[n]];
  const set=(b,X,d)=>{const i=id[b];B.setPos(i,sub(X,c).map(v=>v/k));B.setRot(i,Q.mul(d,W0[i]))},hang=(b,from,X,d)=>{if(id[b]!==undefined)set(b,add(X,Q.rot(d,sub(X0[id[b]],X0[id[from]]))),d)},bone=(a,b,d)=>Q.mul(Q.fromTo(Q.rot(d,sub(x0[I[b]],x0[I[a]])),sub(at(b),at(a))),d);
  set('Pelvis',at('pel'),dp);hang('Root','Pelvis',at('pel'),dp);hang('Tail','Pelvis',at('pel'),dp);const mid=Q.slerp(dp,dc,.3),spi=Q.slerp(dp,dc,.6);hang('Lumbar','Spine',at('spi'),mid);set('Spine',at('spi'),spi);set('Chest',at('che'),dc);set('Neck',at('nek'),Q.slerp(dc,dh,.5));set('Head',at('hed'),dh);for(const b of['Jaw','Ear.L','Ear.R','Eye.L','Eye.R'])hang(b,'Head',at('hed'),dh);
  for(const s of['L','R']){hang('Scapula.'+s,'Arm.'+s,at('s'+s),dc);const a=bone('s'+s,'e'+s,dc),f=bone('e'+s,'p'+s,a),w=bone('p'+s,'t'+s,f);set('Arm.'+s,at('s'+s),a);set('Forearm.'+s,at('e'+s),f);set('FrontPaw.'+s,at('p'+s),w);set('FrontToes.'+s,at('t'+s),w);
   const t=bone('h'+s,'k'+s,dp),n=bone('k'+s,'o'+s,t),h=bone('o'+s,'b'+s,n),u=bone('b'+s,'u'+s,h);set('Thigh.'+s,at('h'+s),t);set('Shin.'+s,at('k'+s),n);set('Hock.'+s,at('o'+s),h);set('BackPaw.'+s,at('b'+s),u);set('BackToes.'+s,at('u'+s),u)}
  if(shut)for(const[i,v]of m.lids)B.gs.set(v,i*3);B.commit()}
}
const SPEC={P,LINK,RANGE,core:11,mid:['pel','spi','che'],size:1.35,air:[.0007,.0015],axis:['nek','pel'],twist:['hL','hR','sL','sR','spi','che',.6],flail:[],
 pull:[...two(s=>[['e'+s,'s'+s,'c'],['p'+s,'s'+s,'c'],['t'+s,'s'+s,'c'],['k'+s,'h'+s,'p'],['o'+s,'h'+s,'p'],['b'+s,'h'+s,'p'],['u'+s,'h'+s,'p']]),['crn','nek','c'],['nos','nek','c']]};
BEAR.Limp=class extends PET.Soft{
 constructor(motion,p,q,k,town,v,spin){super(SPEC,new Skin(motion,p,q,k),town,v,spin);this.lean=0}
 // 又重又軟的身體在地上滾很快就停:毛皮和肚子一直在吸收速度
 step(dt,tone,flail){super.step(dt,tone,flail);if(this.touches&&dt>0){const f=Math.exp(-.45*dt*Math.min(1,this.touches/8));for(const v of this.v){v[0]*=f;v[2]*=f}}}
 // 仰躺或側躺的時候背朝下多少(弧度,0 = 四腳朝下),正負是要往哪邊滾
 over(){const F=this.skin.frames(this.x),up=Q.rot(Q.mul(F.p,Q.inv(this.S0.p)),[0,1,0]),a=sub(this.x[I.nek],this.x[I.pel]),l=Math.hypot(...a)||1,n=a.map(v=>v/l),k=up[0]*n[0]+up[1]*n[1]+up[2]*n[2],u=add(up,n,-k),y=add([0,1,0],n,-n[1]),c=cross(u,y),t=Math.atan2(c[0]*n[0]+c[1]*n[1]+c[2]*n[2],u[0]*y[0]+u[1]*y[1]+u[2]*y[2]);return{t,n}}
 // 自己翻身:210 公斤要先把身體滾過來,四腳朝下才站得起來。靠腳和背推地,所以要碰到地才有力氣
 roll(dt){
  const{t,n}=this.over();this.lean=Math.abs(t);if(!this.touches)return;const f=Math.exp(-2.6*dt),V=this.vel;for(const v of this.v)for(const j of[0,2])v[j]=V[j]*f+(v[j]-V[j])*Math.exp(-1.6*dt);if(this.lean<.3)return; // 手腳撐住地面,慢慢停下來
  if(!this.way||this.lean<2.4)this.way=Math.sign(t)||1;
  const c=this.c;let L=0,M=0;this.x.forEach((x,i)=>{const r=sub(x,c),h=cross(n,r),m=1/this.w[i];L+=m*(h[0]*this.v[i][0]+h[1]*this.v[i][1]+h[2]*this.v[i][2]);M+=m*(h[0]*h[0]+h[1]*h[1]+h[2]*h[2])});
  const go=(this.way*Math.min(2.7,.9+this.lean*1.1)-L/(M||1))*Math.min(1,dt*24);this.x.forEach((x,i)=>{const h=cross(n,sub(x,c));for(let j=0;j<3;j++)this.v[i][j]+=h[j]*go})}
};
BEAR.Skin=Skin;BEAR.LIMP=NAMES.length;
})();
