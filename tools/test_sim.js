const fs=require('fs');const h=fs.readFileSync(__dirname+'/../index.html','utf8');
const code=h.match(/<script id="sim">([\s\S]*?)<\/script>/)[1];const m={exports:{}};new Function('module',code)(m);const S=m.exports;
const pr=(...a)=>console.log(...a);
pr('nodes',S.nodes.length,'signals',S.nodes.filter(v=>v.sig).length,'edges',S.edges.length,'lanes',S.lanes.length,'conns',S.conns.length,'blds',S.blds.length,'trees',S.trees.length,'places',S.places.length,'G',S.G.length,'cars',S.cars.length,'peds',S.peds.length,'poles',S.poles.length,'wires',S.wires.length,'lamps',S.lamps.length,'stops',S.stops.length);
pr('lanes no exit',S.lanes.filter(l=>!l.outs.length).length,'lanes no entry',S.lanes.filter(l=>!S.conns.some(c=>c.to===l)).length);
let bad=0;const a=S.places[0].g;for(const p of S.places)if(p.g!==a&&!S.findPath(a,p.g))bad++;pr('unreachable places',bad);
// building/road overlap
let ov=0;for(const b of S.solids)for(const e of S.edges){const x0=Math.min(e.A.x,e.B.x)-(e.k===2?e.h:0),x1=Math.max(e.A.x,e.B.x)+(e.k===2?e.h:0),z0=Math.min(e.A.z,e.B.z)-(e.k===1?e.h:0),z1=Math.max(e.A.z,e.B.z)+(e.k===1?e.h:0);if(b.x0<x1&&b.x1>x0&&b.z0<z1&&b.z1>z0)ov++}
let bb=0;S.solids.forEach((a,i)=>S.solids.forEach((b,j)=>{if(j>i&&a.x0+.1<b.x1&&a.x1-.1>b.x0&&a.z0+.1<b.z1&&a.z1-.1>b.z0)bb++}));pr('bld on road',ov,'bld overlap',bb,'trees in bld',S.trees.filter(t=>S.solids.some(b=>t.x>b.x0&&t.x<b.x1&&t.z>b.z0&&t.z<b.z1)).length);
const dt=1/25;let red=0,col=0,ran=0,pedhit=0,maxw=0,cross=0,pedred=0,mv=0,n=0,seen=new Map,colP=new Set,passed=0;
const t0=Date.now(),T=+process.argv[2]||1800;const prev=new Map;let worst=null;
for(let i=0;i<T/dt;i++){
  for(const c of S.cars)prev.set(c,c.seg);const on=S.peds.map(p=>!!p.on);
  S.step(dt);
  for(const c of S.cars){if(prev.get(c).lane&&!c.seg.lane){passed++;if(S.light(c.seg.v,c.seg.k,c.seg.turn)==='R')red++}mv+=c.v;n++;if(c.wait>maxw){maxw=c.wait;worst=[c.t,c.seg.name,c.wait|0,c.next&&c.next.turn,c.seg.b&&c.seg.b.i+','+c.seg.b.j]}}
  S.peds.forEach((p,k)=>{if(p.on&&!on[k]){cross++;if(S.walk(p.on.v,p.on.k)!=='G')pedred++}});
  if(i%5===0){S.poseAll();
    for(let a=0;a<S.cars.length;a++)for(let b=a+1;b<S.cars.length;b++){const A=S.cars[a],B=S.cars[b];if(Math.abs(A.x-B.x)>11||Math.abs(A.z-B.z)>11)continue;
      const W={car:1.8,taxi:1.8,truck:1.75,bus:2.5,scooter:.7},rc=c=>{const s=Math.sin(c.a),k=Math.cos(c.a);return{x:c.x,z:c.z,ax:[[s,k],[k,-s]],h:[c.len/2,W[c.t]/2]}},P=rc(A),Q=rc(B);let sep=false;for(const ax of P.ax.concat(Q.ax)){const r=o=>Math.abs(o.ax[0][0]*ax[0]+o.ax[0][1]*ax[1])*o.h[0]+Math.abs(o.ax[1][0]*ax[0]+o.ax[1][1]*ax[1])*o.h[1];if(Math.abs((P.x-Q.x)*ax[0]+(P.z-Q.z)*ax[1])>r(P)+r(Q)-.05){sep=true;break}}
      if(!sep){col++;const k=a+'-'+b;if(!colP.has(k)){colP.add(k);if(colP.size<6)pr(' overlap',A.t,B.t,'t',(i*dt)|0,A.seg.lane?'lane':'conn'+A.seg.turn,B.seg.lane?'lane':'conn'+B.seg.turn,A.x.toFixed(1),A.z.toFixed(1),B.x.toFixed(1),B.z.toFixed(1))}}}
    for(const p of S.peds)if(p.st!=='in'&&p.st!=='stay')for(const c of S.cars){const dx=p.x-c.x,dz=p.z-c.z,s=Math.sin(c.a),k=Math.cos(c.a),f=dx*s+dz*k,l=dx*k-dz*s;if(Math.abs(f)<c.len/2+.1&&Math.abs(l)<(c.t==='bus'?1.25:c.t==='scooter'?.35:.9)+.15){pedhit++;if(pedhit<6)pr(' ped contact',c.t,c.seg.lane?'lane s'+c.s.toFixed(1):'conn'+c.seg.turn+' '+c.seg.v.i+','+c.seg.v.j,'v'+c.v.toFixed(1),p.st,p.on?'on crosswalk':'off',p.x.toFixed(1),p.z.toFixed(1))}}}
  if(i%(300/dt)===0)pr('t',i*dt|0,'hour',S.T.hour.toFixed(1),'out',S.peds.filter(p=>p.st!=='in').length,'walk',S.peds.filter(p=>p.st==='walk').length,'wait',S.peds.filter(p=>p.st==='wait').length,'stay',S.peds.filter(p=>p.st==='stay').length,'stopped',S.cars.filter(c=>c.v<.3).length);
}
pr('sim s',T,'wall ms',Date.now()-t0,'avg speed km/h',(mv/n*3.6).toFixed(1),'junction passes',passed,'red-light entries',red,'overlap frames',col,'pairs',colP.size,'ped crossings',cross,'ped on red',pedred,'ped-car contacts',pedhit,'max wait',maxw|0,worst);
