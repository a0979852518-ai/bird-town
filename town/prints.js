/* 沙灘上的腳印。踩下去的那一刻在沙上留一個印子,和大便一樣一直留著(存在這台電腦的瀏覽器裡,重新整理還在),朋友也看得到。
   會不見只有兩種情況:浪真的沖上來把它抹平,或是被後來的腳踩在上面蓋掉。
   一個腳印存成兩個 32 位元的整數(8 個位元組),四萬個也只有 0.4 MB。高度和傾斜不用存,從沙灘的形狀算。
   誰負責記:自己的動物自己記,再送給朋友;路人和小鎮的貓由運轉小鎮的那台電腦記。所以每個人看到的腳印是同一批。
   畫法:一張 8 格的高低圖(形狀都是這裡用算的),貼在沙上只改變明暗,所以乾沙、濕沙、陰影裡都對。著色器在 town/look.js 的 PRINT。 */
window.TownPrints=function(E){'use strict';
const {THREE,S,LOOK,scene,town,save,facet}=E,{sin,cos,hypot,abs,min,max,PI,atan2,floor,round,exp,sqrt}=Math,clamp=(v,a=0,b=1)=>v<a?a:v>b?b:v,smooth=(a,b,v)=>{v=clamp((v-a)/(b-a));return v*v*(3-2*v)};
const W=S.WATER,X0=S.BOX.x0-150,Z0=W.z0,KEY='town-prints',KEY2='town-prints-folk',OWN=40000,FOLK=30000,CELL=5,CAP=6000,D=.085;
/* L:一格貼圖在世界上多大(公尺);腳大約佔 85% */
const KIND=[{n:'麻雀',L:.042},{n:'貓',L:.068},{n:'老鷹',L:.25},{n:'熊前掌',L:.47},{n:'熊後掌',L:.47},{n:'鞋子',L:.345},{n:'拖痕',L:.5},{n:'小拖痕',L:.12}],SPARROW=0,CAT=1,EAGLE=2,PAW=3,SOLE=4,SHOE=5,DRAG=6,RUB=7;

/* ---- 形狀 ---- u 往右、v 往前,範圍 -0.5～0.5。el:橢圓、ca:兩頭不一樣粗的膠囊;回傳離邊緣多遠(負的在裡面) */
const el=(x,y,a,b,r=0)=>{const c=cos(r),s=sin(r);return(u,v)=>{const p=u-x,q=v-y,m=(c*p+s*q)/a,n=(-s*p+c*q)/b;return(sqrt(m*m+n*n)-1)*min(a,b)}},ca=(x,y,X,Y,r,R)=>{const a=X-x,b=Y-y,l=a*a+b*b;return(u,v)=>{const t=clamp(((u-x)*a+(v-y)*b)/l);return hypot(u-x-a*t,v-y-b*t)-(r+(R-r)*t)}};
const fan=(L,r)=>L.map(([x,y,a,b],i)=>el(x,y,a,b,i<L.length/2?r*(1-i/(L.length/2)):-r*(i-L.length/2+1)/(L.length/2))),claws=(L,d,l,r)=>L.map(([x,y])=>ca(x*(1+d*.35),y+d,x*(1+d*.55),y+d+l,r,r*.5));
const FT=[[-.27,.05,.07,.082],[-.145,.135,.074,.088],[0,.165,.076,.09],[.145,.135,.074,.088],[.27,.05,.07,.082]],HT=[[-.215,.17,.056,.066],[-.112,.215,.058,.07],[0,.232,.06,.072],[.112,.215,.058,.07],[.215,.17,.056,.066]];
const SHAPE=[
 [ca(0,-.03,-.2,.3,.036,.024),ca(0,-.03,0,.4,.038,.024),ca(0,-.03,.2,.3,.036,.024),ca(0,-.03,0,-.4,.034,.018),el(0,-.03,.06,.055)],
 [el(0,-.13,.2,.13),el(-.125,-.225,.1,.085),el(0,-.24,.1,.08),el(.125,-.225,.1,.085),el(-.29,.06,.085,.118,.34),el(-.105,.25,.09,.128,.1),el(.105,.25,.09,.128,-.1),el(.29,.06,.085,.118,-.34)],
 [el(0,-.06,.1,.09),ca(0,-.05,-.25,.17,.062,.046),ca(0,-.05,0,.32,.064,.048),ca(0,-.05,.25,.17,.062,.046),ca(0,-.06,.03,-.3,.056,.044),ca(-.3,.25,-.335,.315,.02,.009),ca(0,.41,0,.475,.021,.009),ca(.3,.25,.335,.315,.02,.009),ca(.035,-.385,.04,-.455,.022,.009)],
 [el(0,-.17,.3,.12),el(-.17,-.205,.14,.1),el(.17,-.205,.14,.1),...fan(FT,.3),...claws(FT,.12,.075,.017)],
 [ca(0,-.33,0,-.03,.125,.2),el(0,-.02,.255,.12),...fan(HT,.2),...claws(HT,.1,.055,.015)],
 [el(0,.17,.2,.26),el(0,-.3,.165,.14),ca(0,-.3,0,.12,.13,.17)],null,null];
let atlas=null;
function paint(){
 if(atlas)return atlas;const N=256,Wd=N*4,d=new Uint8Array(Wd*N*2*4),fb=LOOK.fbm(N,8,4,21),fine=LOOK.fbm(N,32,2,5);
 for(let k=0;k<8;k++){const h=new Float32Array(N*N),P=SHAPE[k];
  for(let j=0;j<N;j++)for(let i=0;i<N;i++){const u=(i+.5)/N-.5,v=(j+.5)/N-.5,o=j*N+i,win=smooth(.5,.46,max(abs(u),abs(v))),q=fb[o]-.47,g=fine[o]-.38;let y;
   if(P){let e=9;for(const f of P){const t=f(u,v);if(t<e)e=t}e+=q*.02;const m=smooth(0,.05,-e);let deep=1;if(k===SHOE)deep=v<-.13?1:v<-.05?.45:1-.4*smooth(-.1,.35,sin(v*78+abs(u)*46));y=-D*m*deep+.3*D*(1-m)*exp(-(max(e,0)**2)/.0013)+D*m*(.22*q+.16*g)}
   else{const s=.26*(1-.35*smooth(0,.5,abs(v))),m=exp(-((u/s)**2)*1.6)*smooth(.5,.22,abs(v)),line=fb[(((v*.5+.5)*N*.22|0)%N)*N+i]-.47;y=-D*.62*m*(1+1.1*line)+.2*D*exp(-(((abs(u)-s*1.35)/.06)**2))*smooth(.48,.2,abs(v))+D*.14*g*m}
   h[o]=y*win}
  const cx=k%4*N,cy=(k>>2)*N,at=(i,j)=>h[clamp(j,0,N-1)*N+clamp(i,0,N-1)];
  for(let j=0;j<N;j++)for(let i=0;i<N;i++){const a=(at(i-1,j)-at(i+1,j))*N/2,b=(at(i,j-1)-at(i,j+1))*N/2,o=((cy+j)*Wd+cx+i)*4;d[o]=clamp(a*.25+.5)*255;d[o+1]=clamp(b*.25+.5)*255;d[o+2]=clamp(.5+.5*h[j*N+i]/D)*255;d[o+3]=255}}
 const t=LOOK.data(d,Wd,N*2);t.wrapS=t.wrapT=THREE.ClampToEdgeWrapping;t.anisotropy=8;LOOK.U.uPrint.value=t;return atlas=t}

/* ---- 一個腳印 ⇄ 8 個位元組 ----
   A:x(公釐)20 位、種類 3、左右 1、方向 8;B:z(公釐)17 位、大小 7、多深 6 */
const TAU=PI*2,pack=(k,x,z,a,rel,q,side)=>[((round((x-X0)*1000)&0xfffff)|k<<20|(side<0?1:0)<<23|(round(((a%TAU)+TAU)%TAU/TAU*256)&255)<<24)>>>0,((round((z-Z0)*1000)&0x1ffff)|(clamp(round((rel-.5)*100),0,127))<<17|(clamp(round(q*63),0,63))<<24)>>>0];
function open(A,B){const k=A>>>20&7,x=(A&0xfffff)/1000+X0,z=(B&0x1ffff)/1000+Z0,f=facet(x,z);if(!f||f.y<W.sea-1.2)return null;return{A,B,k,x,z,a:(A>>>24)/256*TAU,side:A>>>23&1?-1:1,s:KIND[k].L*(.5+(B>>>17&127)/100),q:(B>>>24&63)/63,y:f.y,n:f.n,slot:-1,wash:0}}
const own=new Set,folk=new Set,pals=new Set,cells=new Map,low=[];let dirty=0,dirty2=0,wait=0,turn=0;
const cid=(x,z)=>floor((x-X0)/CELL)*64+floor((z-Z0)/CELL);
function drop(r){if(!r.of)return;const L=cells.get(cid(r.x,r.z)),i=L?L.indexOf(r):-1;if(i>=0){L[i]=L.at(-1);L.pop()}r.of.delete(r);if(r.of===own)dirty++;else if(r.of===folk)dirty2++;r.of=null;if(r.slot>=0)blank(r)}
const around=(x,z,R,f)=>{const a=floor((x-R-X0)/CELL),b=floor((x+R-X0)/CELL),c=max(0,floor((z-R-Z0)/CELL)),d=min(63,floor((z+R-Z0)/CELL));for(let i=a;i<=b;i++)for(let j=c;j<=d;j++){const L=cells.get(i*64+j);if(L)for(let n=L.length;n--;)f(L[n])}};
/* old:以前留下的(存檔、朋友補送的),照原樣放回去,不互相蓋掉 */
function add(r,of,old){
 if(!r)return false;let twin=false;if(old){for(const o of cells.get(cid(r.x,r.z))||[])if(o.A===r.A&&o.B===r.B){twin=true;break}if(twin)return false}
 else{const R=r.s*.4,gone=[];around(r.x,r.z,R,o=>{if(o.s<=r.s*1.7&&hypot(o.x-r.x,o.z-r.z)<R)gone.push(o)});gone.forEach(drop)} // 踩在舊的上面:舊的就沒了
 const most=of===folk?FOLK:OWN;if(of.size>=most)drop(of.values().next().value);
 r.of=of;of.add(r);if(of===own)dirty++;else if(of===folk)dirty2++;const c=cid(r.x,r.z);let L=cells.get(c);if(!L)cells.set(c,L=[]);L.push(r);if(r.y<W.sea+1.3)low.push(r);show(r);return true}

/* ---- 存檔 ---- */
const bytes=L=>{const u=new Uint32Array(L.length*2);L.forEach((r,i)=>{u[i*2]=r.A;u[i*2+1]=r.B});return new Uint8Array(u.buffer)},words=u=>{const v=new DataView(u.buffer,u.byteOffset,u.byteLength),o=[];for(let i=0;i+8<=u.length;i+=8)o.push([v.getUint32(i,true),v.getUint32(i+4,true)]);return o};
const text=L=>{const u=bytes(L);let s='';for(let i=0;i<u.length;i+=8192)s+=String.fromCharCode(...u.subarray(i,i+8192));return btoa(s)},load=(key,of)=>{try{const s=atob(save(key)||''),u=new Uint8Array(s.length);for(let i=0;i<s.length;i++)u[i]=s.charCodeAt(i);for(const[a,b]of words(u))add(open(a,b),of,true)}catch{}};
function store(){if(dirty){dirty=0;save(KEY,text([...own]))}if(dirty2&&E.boss()){dirty2=0;save(KEY2,text([...folk]))}}
addEventListener('pagehide',store);document.addEventListener('visibilitychange',()=>document.hidden&&store());

/* ---- 踩下去 ---- */
const onMat=(x,z)=>{for(const q of S.beach?.sets||[]){const dx=x-q.x,dz=z-q.z;if(dx*dx+dz*dz>2.6)continue;const c=cos(q.a),s=sin(q.a),u=dx*c-dz*s,v=dx*s+dz*c-.3;if(abs(abs(u)-.75)<.4&&abs(v)<.9)return true}return false};
const out={sent:null},send=[[],[]];let flush=0;
/* 在 (x,z) 留一個印子。y:腳現在多高,離沙子太遠就不算;q:多用力 0～1。水裡、海灘巾上、突堤上不留 */
function press(k,x,y,z,a,rel,q,side,of){
 if(z<Z0+.3||z>Z0+110)return false;const f=facet(x,z);if(!f||abs(y-f.y)>max(.05,KIND[k].L*.22)||f.y<W.sea-.6||f.y<W.sea+1.4&&S.surf(x,z)>f.y+.012||onMat(x,z))return false;
 const top=town.floor(x,z,f.y+.3);if(!top.water&&top.y>f.y+.03&&!top.car)return false; // 踩在漂流木、台階上
 const[A,B]=pack(k,x,z,a,rel,q,side),r=open(A,B);if(!add(r,of))return false;send[of===own?0:1].push(r);return true}
/* 每隻腳記得自己上一個印子在哪:原地站著、只挪一點點不會一直蓋 */
const last=new Map;function step(id,k,x,y,z,a,rel,q,side,of,gap=.45){const o=last.get(id);if(o&&hypot(o[0]-x,o[1]-z)<KIND[k].L*rel*gap)return;if(press(k,x,y,z,a,rel,q,side,of))last.set(id,[x,z])}
const rub=(id,k,c,down,rel,of)=>{const f=c[2]>Z0?facet(c[0],c[2]):null,o=last.get(id);if(!f||c[1]-f.y>down){last.delete(id);return}if(!o){last.set(id,[c[0],c[2]]);return}const dx=c[0]-o[0],dz=c[2]-o[1],l=hypot(dx,dz);if(l>KIND[k].L*rel*.55){last.set(id,[c[0],c[2]]);if(l<2)press(k,c[0]-dx/2,f.y,c[2]-dz/2,atan2(dx,dz),rel,clamp(.45+l),1,of)}};
/* 貓、老鷹:動作系統裡踩住的腳有 lock(世界座標),每踩一次是一個新的 */
function legs(id,M,k,a,rel,fwd,q,of){for(let i=0;i<M.legs.length;i++){const l=M.legs[i],p=l.lock;if(!p){l.inked=null;continue}if(l.inked===p)continue;l.inked=p;const side=i%2?-1:1;step(id+i,k,p[0]+sin(a)*fwd,p[1],p[2]+cos(a)*fwd,a+side*(k===EAGLE?.16:.06),rel,q,side,of)}}
function bear(id,b,of){const M=b.motion;for(const l of M.legs){const on=l.down>.5&&!!l.W;if(!on){l.inked=false;continue}if(l.inked&&!(b.act||M.still))continue;l.inked=true;const hind=l.i>1,side=l.i%2?-1:1,d=hind?-.075:-.045;step(id+l.i,hind?SOLE:PAW,l.W[0]+sin(b.a)*d,l.W[1]-(hind?.05:0),l.W[2]+cos(b.a)*d,b.a+side*(hind?-.05:.1),1,clamp(.72+abs(b.v)*.05),side,of)}}
const tall=p=>p.kid?.92:1.1;
function man(p){
 const id='p'+p.fi,k=tall(p),r=p.r,sole=(i,x,y,z,a,q)=>{if(!(p.off?.[i?'legR':'legL']))step(id+i,SHOE,x+sin(a)*.05*k,y,z+cos(a)*.05*k,a+(i?-.1:.1),k/1.1,q,i?-1:1,folk)};let w=p.mark||(p.mark={n:null,on:[0,0]});
 if(r?.doll){const d=r.doll;if(!d.done)rub(id+'d',DRAG,d.c,.34,k/1.1,folk);w.n=null;return}
 if(r){w.n=null;if(r.kind==='held')return;if(r.cw>.45){rub(id+'d',DRAG,[p.x,(facet(p.x,p.z)?.y??0)+.1,p.z],.3,.85,folk);return}const y=facet(p.x,p.z)?.y;if(y===undefined||!r.feet)return;r.feet.forEach((f,i)=>{const on=f.p[1]-y<.03&&f.u>=1;if(on&&!w.on[i])sole(i,f.p[0],y,f.p[2],p.a,r.run>.4?.85:.6);w.on[i]=on});return}
 if(p.mv){const n=floor(p.ph/PI-.5);if(w.n===null){w.n=n;w.stood=false;return}if(n===w.n)return;w.n=n;w.stood=false;const i=n&1?0:1,o=i?-1:1,g=.37*k;sole(i,p.x+cos(p.a)*.1*k*o+sin(p.a)*g,facet(p.x,p.z)?.y??9,p.z-sin(p.a)*.1*k*o+cos(p.a)*g,p.a,.62)}
 else if(!w.stood){w.stood=true;w.n=null;for(const i of[0,1]){const o=i?-1:1;sole(i,p.x+cos(p.a)*.1*k*o,facet(p.x,p.z)?.y??9,p.z-sin(p.a)*.1*k*o,p.a,.7)}}}

let perch=null;
function me(){
 const g=E.me();if(!g)return;const{role,bird:b,cat:c,eagle:e,bear:u}=g;
 if(role==='bird'){if(b.z<Z0||b.held||b.afloat||b.dead||b.rag){if(b.rag&&b.z>Z0)rub('me',RUB,[b.x,b.y,b.z],.09,.62,own);perch=null;return}if(!b.ground||b.state==='Hop'){perch=null;return}if(perch&&hypot(perch[0]-b.x,perch[1]-b.z)<.012)return;const hard=!perch;perch=[b.x,b.z];const a=-b.yaw,k=b.a.scale;for(const s of[1,-1])step('b'+s,SPARROW,b.x+(cos(a)*.0125*s+sin(a)*.006)*k,b.floorY,b.z+(-sin(a)*.0125*s+cos(a)*.006)*k,a+s*.12,k,hard?.8:.65,s,own,.3);return}
 if(role==='cat'){if(c.p[2]<Z0||!c.cat)return;if(c.limp){rub('me',RUB,c.limp.c,.24,1.7,own);return}if(c.mode==='ground'&&!(c.sw?.depth>.03))legs('c',c.cat.motion,CAT,c.a,c.cat.scale/.6,.014*c.cat.scale/.6,clamp(.55+(c.speed||0)*.035),own);return}
 if(role==='eagle'){if(e.p[2]<Z0)return;if(e.limp){rub('me',DRAG,e.limp.c,.34,.7,own);return}if(!e.held&&!e.flying&&!(e.sw?.depth>.03))legs('e',e.motion,EAGLE,e.a,1,.115,clamp(.6+(e.speed||0)*.04),own);return}
 if(role==='bear'&&u){if(u.p[2]<Z0)return;if(u.limp){rub('me',DRAG,u.limp.c,.7,1.77,own);return}if(u.mode==='ground'&&!(u.sw?.depth>.05))bear('b',u,own)}}
/* 每一格叫一次。海浪:水面蓋過腳印,過一下就抹平了 */
function update(dt){
 if(!(dt>0))return;me();
 if(E.boss()){for(const p of E.folk())if(p.z>Z0&&p.st!=='in'&&!p.rider)man(p);else if(p.mark)p.mark=null;for(const c of E.cats())if(c.z>Z0&&!c.player&&!c.doll&&!c.away&&!c.raft)legs('t'+c.id,c.motion,CAT,c.a,c.scale/.6,.014*c.scale/.6,.55,folk)}
 for(let n=min(260,low.length);n--;){turn=(turn+1)%max(1,low.length);const r=low[turn];if(!r)break;if(!r.of){low[turn]=low.at(-1);low.pop();continue}if(!r.wash&&S.surf(r.x,r.z)>r.y+.006)washing.add(r)}
 for(const r of washing){r.wash+=dt*1.3;if(!r.of||r.wash>=1){washing.delete(r);drop(r)}else if(r.slot>=0)tint(r)}
 if((flush-=dt)<0){flush=.35;for(const t of[0,1]){const L=send[t];if(L.length){send[t]=[];out.sent?.(bytes(L.filter(r=>r.of)),t)}}}
 if((dirty||dirty2)&&(wait-=dt)<0){wait=8;store()}}
const washing=new Set;

/* ---- 畫面 ---- */
let mesh=null,iP=null,used=0,lo=1e9,hi=-1,stale=true,at=[1e9,0,0],look=0,full=false;const m4=new THREE.Matrix4,X=new THREE.Vector3,Y=new THREE.Vector3,Z=new THREE.Vector3,zero=new THREE.Matrix4().makeScale(0,0,0),shown=[],reach=r=>min(76,r.s*235);
function build(){const g=new THREE.PlaneGeometry(1,1).rotateX(-PI/2),m=LOOK.lit({transparent:true,depthWrite:false,fog:false,blending:THREE.CustomBlending,blendEquation:THREE.AddEquation,blendSrc:THREE.DstColorFactor,blendDst:THREE.SrcColorFactor,blendSrcAlpha:THREE.ZeroFactor,blendDstAlpha:THREE.OneFactor,polygonOffset:true,polygonOffsetFactor:-2,polygonOffsetUnits:-6},{PRINT:1});
 paint();iP=new THREE.InstancedBufferAttribute(new Float32Array(CAP*4),4);iP.setUsage(THREE.DynamicDrawUsage);g.setAttribute('iP',iP);mesh=new THREE.InstancedMesh(g,m,CAP);mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);mesh.frustumCulled=false;mesh.receiveShadow=true;mesh.renderOrder=-.7;mesh.count=0;mesh.visible=false;scene.add(mesh);out.mesh=mesh}
const touch=i=>{lo=min(lo,i);hi=max(hi,i)};
function tint(r){const wet=clamp((-1.8-r.y)/.25);iP.setXYZW(r.slot,r.k,(.55+.55*r.q)*(1-smooth(0,1,r.wash))*(.86+.14*wet),.9*(1-wet),reach(r)*r.side);touch(r.slot)}
function put(r,i){r.slot=i;shown[i]=r;Y.set(...r.n);Z.set(sin(r.a),0,cos(r.a));Z.addScaledVector(Y,-Z.dot(Y)).normalize();X.crossVectors(Y,Z);m4.makeBasis(X.multiplyScalar(r.s),Y,Z.multiplyScalar(r.s));m4.setPosition(r.x+r.n[0]*.003,r.y+.003,r.z+r.n[2]*.003);mesh.setMatrixAt(i,m4);tint(r)}
function blank(r){mesh.setMatrixAt(r.slot,zero);touch(r.slot);shown[r.slot]=null;r.slot=-1}
function show(r){if(!mesh||!mesh.visible)return;if(hypot(r.x-at[0],r.y-at[1],r.z-at[2])>reach(r)+5)return;if(used>=CAP){stale=true;return}put(r,used++);mesh.count=used}
function draw(cam,dt,fog){
 const e=cam.matrixWorld.elements,x=e[12],y=e[13],z=e[14];if(z<Z0-80||y>95||!(own.size+folk.size+pals.size)){if(mesh?.visible){mesh.visible=false;stale=true}return}
 if(!mesh)build();if(fog)LOOK.U.uFogD.value.set(fog.near,max(fog.near+1,fog.far));look-=dt;
 if(stale||look<=0&&hypot(x-at[0],y-at[1],z-at[2])>3.5||used>=CAP&&full===false){look=.12;stale=false;at=[x,y,z];for(const r of shown)if(r)r.slot=-1;shown.length=0;let L=[];around(x,z,82,r=>{const d=hypot(r.x-x,r.y-y,r.z-z);if(d<reach(r)+5){r.d=d/r.s;L.push(r)}});full=L.length>CAP;if(full){L.sort((a,b)=>a.d-b.d);L.length=CAP-600}used=0;for(const r of L)put(r,used++);mesh.count=used;mesh.visible=true;lo=0;hi=max(hi,used-1)}
 // 只送改過的那一段;上一次的還沒送到顯示卡就合在一起
 if(hi>=lo){for(const[a,n]of[[mesh.instanceMatrix,16],[iP,4]]){const g=a.updateRange;let p=lo*n,q=(hi+1)*n;if(g.count>0){p=min(p,g.offset);q=max(q,g.offset+g.count)}g.offset=p;g.count=q-p;a.needsUpdate=true}lo=1e9;hi=-1}}

/* ---- 連線 ---- t:0 朋友自己的、1 路人的、2 路人的,先把原本的清掉;old:補送以前的 */
function receive(u,t,old){if(t===2)for(const r of[...folk])drop(r);let n=0;for(const[a,b]of words(u)){const r=open(a,b);if(r&&add(r,t?folk:pals,old||t===2))n++}return n}
function clear(){for(const s of[own,folk,pals])s.clear();cells.clear();low.length=0;washing.clear();last.clear();send[0].length=send[1].length=0;for(const r of shown)if(r){r.slot=-1;r.of=null}shown.length=0;used=0;stale=true;if(mesh)mesh.count=0;dirty=dirty2=0;save(KEY,'');save(KEY2,'')}
load(KEY,own);load(KEY2,folk);dirty=dirty2=0;
Object.defineProperties(out,{count:{get:()=>own.size},drawn:{get:()=>mesh?.visible?used:0}});return Object.assign(out,{update,draw,store,clear,press,receive,bytes,own,folk,pals,cells,KIND,atlas:paint,near:(x,z,R)=>{const o=[];around(x,z,R,r=>{if(hypot(r.x-x,r.z-z)<R)o.push(r)});return o}})
};
