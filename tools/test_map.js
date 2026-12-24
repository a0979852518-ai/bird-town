// 地圖測試:建築、步道、樹、停棲點、巡覽路線
const fs=require('fs');const h=fs.readFileSync(__dirname+'/../index.html','utf8');const m={exports:{}};new Function('module',h.match(/<script id="sim">([\s\S]*?)<\/script>/)[1])(m);const S=m.exports;
const say=(n,v,ok)=>console.log(ok===undefined?'  ':ok?'✓ ':'✗ ',n,v);
const inS=(x,z,p=0,y=1)=>S.solids.find(b=>x>b.x0-p&&x<b.x1+p&&z>b.z0-p&&z<b.z1+p&&y<b.y1+p);
say('範圍(公尺)',(S.BOX.x1-S.BOX.x0)+' x '+(S.BOX.z1-S.BOX.z0));say('路口/紅綠燈/建築/樹/地點/步行點',[S.nodes.length,S.nodes.filter(v=>v.sig).length,S.blds.length,S.trees.length,S.places.length,S.G.length].join(' '));say('車/人',S.cars.length+' '+S.peds.length);
let o=0;for(const b of S.solids)for(const e of S.edges){const v=e.k===2,x0=e.A.x-(v?e.h:0),x1=e.B.x+(v?e.h:0),z0=e.A.z-(v?0:e.h),z1=e.B.z+(v?0:e.h);if(b.x0<x1&&b.x1>x0&&b.z0<z1&&b.z1>z0)o++}say('建築壓到馬路',o,!o);
o=0;S.solids.forEach((a,i)=>S.solids.forEach((b,j)=>{if(j>i&&a.x0+.1<b.x1&&a.x1-.1>b.x0&&a.z0+.1<b.z1&&a.z1-.1>b.z0)o++}));say('建築互相重疊',o,!o);
const bt=S.trees.filter(t=>inS(t.x,t.z,.2));say('樹幹在建築裡',bt.length+' '+bt.slice(0,4).map(t=>[t.x|0,t.z|0]).join(' '),!bt.length);
o=0;const a0=S.places[0].g;for(const p of S.places)if(p.g!==a0&&!S.findPath(a0,p.g))o++;say('走不到的地點',o,!o);
o=[];const seen=new Set;for(const g of S.G)for(const e of g.e){if(seen.has(e))continue;seen.add(e);const n=Math.ceil(e.len*2);let c=0;for(let i=0;i<=n;i++){const t=i/n;if(inS(e.a.x+(e.b.x-e.a.x)*t,e.a.z+(e.b.z-e.a.z)*t,-.1))c+=e.len/n}if(c>3.2)o.push([e.a.x|0,e.a.z|0,e.b.x|0,e.b.z|0].join())}say('步道穿牆',o.length+' '+o.slice(0,5).join(' | '),!o.length);
say('車道沒有出口',S.lanes.filter(l=>!l.outs.length).length,S.lanes.every(l=>l.outs.length));
for(const k of S.kinds){const c=n=>n.reduce((a,b)=>a+b,0);console.log('   ',k.name.padEnd(5,'　'),'高',k.H.toFixed(1),'半徑',k.R.toFixed(1),'枝',k.B.length,'葉叢',k.L.length,'停棲點',k.pc.length,'(露出',k.pc.filter(p=>p.open).length+')','三角形',c(k.B.map(b=>(b.sec.length-1)*b.n*2))+k.L.length*2)}
const tp=S.perches.filter(p=>p.on==='樹枝'),wp=S.perches.filter(p=>p.on==='電線');say('停棲點 樹枝/電線',tp.length+' / '+wp.length,tp.length>0&&wp.length>0);
const cnt=new Map;for(const p of tp)cnt.set(p.tree,(cnt.get(p.tree)||0)+1);say('沒有停棲點的樹',S.trees.length-cnt.size);say('停棲點在建築裡',S.perches.filter(p=>inS(p.x,p.z,0,p.y)).length,!S.perches.some(p=>inS(p.x,p.z,0,p.y)));
say('nearPerches 查詢',S.nearPerches(tp[0].x,tp[0].y,tp[0].z,5).length,S.nearPerches(tp[0].x,tp[0].y,tp[0].z,5)[0]===tp[0]);
const THREE=require('../vendor/three.min.js');const src=h.match(/const fly=new THREE\.CatmullRomCurve3\((\[\[[\s\S]*?\]\])\.map/)[1];const f=new THREE.CatmullRomCurve3(eval(src).map(p=>new THREE.Vector3(...p)),true,'centripetal');const hs=new Set;for(let i=0;i<3000;i++){const p=f.getPointAt(i/3000),b=inS(p.x,p.z,2,p.y-3);if(b)hs.add([p.x|0,p.y|0,p.z|0].join())}say('巡覽路線撞到建築',hs.size+' '+[...hs].slice(0,6).join(' | '),!hs.size);
