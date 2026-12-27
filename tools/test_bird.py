"""鳥的測試:在瀏覽器裡用真正的小鎮碰撞資料跑飛行物理(不畫畫面,所以很快)。需要 playwright。
用法: python3 tools/test_bird.py [亂按測試的分鐘數,預設 6]"""
import pathlib, sys
from playwright.sync_api import sync_playwright
ROOT = pathlib.Path(__file__).resolve().parent.parent
ARGS = ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist']
JS = r'''(minutes)=>{const G=TOWN.bird,b=G.bird,T=G.town,S=SIM,out=[],H=1/120;let tick=0,seed=5;const rnd=()=>{seed=seed+0x6D2B79F5|0;let t=Math.imul(seed^seed>>>15,1|seed);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296};
const ok=(c,m)=>out.push((c?'PASS  ':'FAIL  ')+m),f1=v=>v.toFixed(1),kmh=v=>(v*3.6).toFixed(0);
const put=(x,y,z,yaw,pit,v,i=0)=>{b.index=i;b.reset();b.held=null;b.x=x;b.y=y;b.z=z;b.yaw=b.aimYaw=yaw;b.aimPitch=pit;const c=Math.cos(pit);b.v=[-Math.sin(yaw)*v*c,Math.sin(pit)*v,Math.cos(yaw)*v*c];b.speed=v;b.state=v?'Fly':'Idle';b.phase=v?[0,0]:[-1,-1];T.wait=0;b.floorY=y};
const run=(s,k={},f)=>{for(let i=0;i<Math.round(s*120);i++){if(tick++%5===0){S.step(H*5);S.poseAll()}b.tick(H,typeof k==='function'?k():k);b.events.length=0;if(f?.()===true)return i*H}return s};
const V2=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
const free=(x,z)=>{const f=T.floor(x,z,3);return !f.water&&f.n[1]>.9&&!T.contact(x,f.y+.3,z,.25)};
// 1 起飛
b.index=0;b.reset();b.action();let t=run(3,{},()=>b.air),t2=run(4,{w:1,shift:1},()=>b.speed>80/3.6);ok(t<1&&t2<3,`電線起飛 ${t.toFixed(2)} 秒離開,再 ${t2.toFixed(2)} 秒到時速 80`);
{const g=[];for(let i=0;i<3;i++){let x=45,z=-60;for(let q=0;q<400&&!free(x,z);q++){x=40+rnd()*12;z=-70+rnd()*300}put(x,T.floor(x,z,3).y,z,0,0,0,i);b.action();const a=run(6,{},()=>b.state==='Liftoff'||b.air);const y=b.y;run(1.2);g.push([a,b.air&&b.y>y])}ok(g.every(q=>q[0]<5&&q[1])&&g[0][0]<g[1][0]&&g[1][0]<g[2][0],'地面起飛,三種體型 '+g.map(q=>q[0].toFixed(2)).join(' / ')+' 秒')}
// 2 速度、停得下來
{put(22,60,-140,0,0,4);run(4,{w:1});const n0=b.speed;run(3,{w:1,shift:1});const w=b.speed;run(4,{w:1});const n1=b.speed;run(3,{shift:1});const only=b.speed;put(-200,110,60,-Math.PI/2,0,20);b.aimPitch=-1;let m=0;let fold=0;run(3,{shift:1},()=>{m=Math.max(m,b.speed);fold=Math.max(fold,b.tuck[0]);b.aimPitch=-1});ok(n0>9&&n0<11&&Math.abs(n1-n0)<1.2&&w>24&&w<30&&Math.abs(only-w)<1&&m>w*1.15&&m<50&&fold>.9,`W ${kmh(n0)} km/h,加按 Shift ${kmh(w)},放開 Shift 回到 ${kmh(n1)},往下衝自動收翅最高 ${kmh(m)}`);
 put(22,60,-140,0,0,8);run(5,{w:1,shift:1});let z=b.z;const t=run(8,{},()=>b.speed<.3),l=b.z-z;const q=b.middle;run(6);const e=Math.hypot(...b.middle.map((v,i)=>v-q[i]));put(22,60,-140,0,0,8);run(5,{w:1,shift:1});z=b.z;const t2=run(8,{s:1},()=>b.speed<3),l2=b.z-z;run(1.5,{s:1});const back=V2(b.v,b.forward);ok(t<3.5&&t2<1.2&&e<.25&&back<-1,`全速時全部放開 ${t.toFixed(1)} 秒停在空中(滑行 ${f1(l)} 公尺),6 秒內只飄 ${(e*100).toFixed(0)} 公分;按 S ${t2.toFixed(2)} 秒煞停(${f1(l2)} 公尺),再按著會後退`)}
// 3 轉彎
{const r=[];for(const k of[{d:1},{w:1,d:1},{w:1,shift:1,d:1}]){put(60,70,60,0,0,k.shift?26:k.w?10:2);run(.3,{...k,d:0});const y=b.yaw;const q=run(3,k,()=>Math.abs(b.yaw-y)>Math.PI/2);r.push([q,b.speed*q/(Math.PI/2)])}ok(r[0][0]<1.1&&r[1][0]<1.1&&r[2][0]<1.1,'轉 90 度:'+['停在空中','慢飛','加速'].map((n,i)=>`${n} ${r[i][0].toFixed(2)} 秒(半徑約 ${f1(r[i][1])} 公尺)`).join('、'))}
// 4 每條街來回高速貼地
{let crash=0,km=0,v=0,n=0,wall=0,low=9;for(let i=0;i<8;i++)for(const d of[1,-1])for(const o of[-2.2,0,2.2]){put(S.VX[i]+o,.7,d>0?-148:270,d>0?0:Math.PI,-.03,25);let c=0;run(16,{w:1,shift:1},()=>{b.hp=100;if(b.crashes>c){c=b.crashes;if(b.z>280||b.z<-155)wall++;else crash++}if(b.air){v+=b.speed;n++;low=Math.min(low,b.alt)}km+=b.speed*H/1000;return b.z>286||b.z<-165})}ok(crash<km*.8&&low>-.01,`貼地直飛 ${f1(km)} 公里,平均 ${kmh(v/n)} km/h,自動跳過或閃過車輛,迎面撞上 ${crash} 次`)}
// 5 水圳:從橋下穿過
{put(63,-1.6,-60,0,-.02,25);let under=0,hi=-9;run(13,{w:1,shift:1},()=>{b.aimPitch=-.02;if(S.HZ.some((z,j)=>j!==1&&Math.abs(z-b.z)<2)){under=Math.max(under,b.z);hi=Math.max(hi,b.y)}});ok(b.crashes===0&&hi<-.9,`貼水面穿過橋下,最高 ${hi.toFixed(2)} 公尺,撞擊 ${b.crashes} 次`)}
// 6 降落
{const land=(p,car)=>{for(let q=0;q<14;q++){const a=rnd()*6.283,x=p.x+Math.sin(a)*9,z=p.z-Math.cos(a)*9,y=p.y+2+rnd()*3;b.x=x;T.wait=0;T.refresh(x,z,1);if(T.contact(x,y,z,.6)||T.ray([x,y,z],V3(p.x-x,p.y+.3-y,p.z-z),Math.hypot(p.x-x,p.y+.3-y,p.z-z)-.3,false))continue;put(x,y,z,a,-.2,14);b.landAt(p);run(4.5,{},()=>b.state==='Idle');return b.state==='Idle'&&Math.hypot(b.x-(b.held||p).x,b.z-(b.held||p).z)<(car?9:.02)}return null};
 const V3=(x,y,z)=>{const l=Math.hypot(x,y,z);return[x/l,y/l,z/l]};
 for(const on of['電線','樹枝']){const L=S.perches.filter(p=>p.on===on&&p.open);let y=0,n=0,c=0;for(let i=0;i<40;i++){const r=land(L[rnd()*L.length|0]);if(r===null)continue;n++;if(r&&b.held?.on===on&&b.crashes===0)y++}ok(y>=n*.93&&n>25,`停在${on} ${y} / ${n}`)}
 let y=0,n=0,slip=0;for(const c of S.cars.filter(c=>c.t==='car'||c.t==='bus').slice(0,60)){if(c.x<S.BOX.x0||c.x>S.BOX.x1||c.v<3)continue;const h=c.t==='bus'?2.83:1.42,off=c.t==='bus'?2.5:-.15;const p=b.surface(c.x+Math.sin(c.a)*off,h,c.z+Math.cos(c.a)*off,c);const r=land(p,1);if(r===null)continue;n++;if(!r||!b.ride)continue;const L=()=>{const dx=b.x-c.x,dz=b.z-c.z;return[Math.cos(c.a)*dx-Math.sin(c.a)*dz,Math.sin(c.a)*dx+Math.cos(c.a)*dz]},l0=L();run(8);const l1=L(),s=Math.hypot(l1[0]-l0[0],l1[1]-l0[1]);slip=Math.max(slip,s);if(s<.02&&b.state==='Idle')y++}ok(y>=n*.8&&n>8,`停在行進中的車頂並跟著跑 8 秒 ${y} / ${n},滑動最多 ${(slip*100).toFixed(1)} 公分`);
 let g=0,m=0;for(let i=0;i<30;i++){const x=-190+rnd()*500,z=-140+rnd()*400,f=T.floor(x,z,60);if(f.water||f.n[1]<.9)continue;const r=land(b.surface(x,f.y,z,null));if(r===null)continue;m++;if(r)g++}ok(g>=m*.9&&m>10,`停在屋頂和地面 ${g} / ${m}`)}
// 7 撞擊、骨架、血量、死亡
{const w=S.solids.find(s=>s.y1>12&&s.x1-s.x0>8),r=[];for(const v of[9,14,20,27])for(let i=0;i<3;i++){put((w.x0+w.x1)/2+i*1.1-1.1,5+i*.6,w.z0-6,0,0,v);b.aimPitch=0;if(T.contact(b.x,b.y,b.z,.4))continue;b.v=[0,0,v];b.rig.update(b,H,0);b.crash([0,0,-1],v,'撞上牆');r.push([v,100-b.hp,b.dead])}
 const dm=v=>{const q=r.filter(x=>x[0]===v);return q.reduce((a,x)=>a+x[1],0)/q.length};ok(dm(9)>5&&dm(9)<30&&dm(14)>dm(9)*1.8&&dm(20)>60&&r.filter(x=>x[0]===27).every(x=>x[2]),`撞牆傷害:時速 32 扣 ${dm(9).toFixed(0)}、50 扣 ${dm(14).toFixed(0)}、72 扣 ${dm(20).toFixed(0)}、97 直接死亡`)}
{const g=T.floor(48,20,3).y,shape=(v,pitch,bank)=>{put(48,g+.25,20,0,-1.3,0);b.v=v;b.pitch=pitch;b.bank=bank;b.state='Fly';b.phase=[.4,.4];for(let i=0;i<4;i++)b.rig.update(b,.05,0);let st=0,low=9,ext={};const base=b.rig.points();b.crash([0,1,0],8,'摔到地上');b.hp=100;b.dead=false;
  run(2.2,{},()=>{if(!b.rag||b.state!=='Tumble')return true;for(const[a,c,d]of b.rag.C)st=Math.max(st,Math.abs(Math.hypot(...b.rag.x[a].map((q,k)=>q-b.rag.x[c][k]))-d)/d);low=Math.min(low,...b.rag.x.map((q,i)=>q[1]-b.rag.r[i]-g));const L=b.rag.local;for(const n of['crown','tpL','tpR','tail1','toL']){const e=Math.hypot(...L[n].map((q,k)=>q-base[n][k]));ext[n]=Math.max(ext[n]||0,e)}});return{st,low,ext}};
 const A=shape([0,-8,5],-1.1,0),B=shape([0,-8,2],0,1.3),C=shape([0,-8,2],0,-1.3),cm=v=>(v*24).toFixed(0);
 ok([A,B,C].every(q=>q.st<.12&&q.low>-.02),`骨架彎折時骨頭長度最多變 ${(Math.max(A.st,B.st,C.st)*100).toFixed(1)}%,關節陷進地板最多 ${(Math.max(0,-Math.min(A.low,B.low,C.low))*100).toFixed(1)} 公分`);
 ok(A.ext.crown>.03&&A.ext.tpL>.15&&A.ext.tail1>.03,`頭先著地:頭、左翅尖、右翅尖、尾巴、腳各位移 ${['crown','tpL','tpR','tail1','toL'].map(n=>cm(A.ext[n])).join(' / ')} 公分;右翼先著地 ${['crown','tpL','tpR','tail1','toL'].map(n=>cm(B.ext[n])).join(' / ')};左翼先著地 ${['crown','tpL','tpR','tail1','toL'].map(n=>cm(C.ext[n])).join(' / ')}`)}
{put(48,1.5,20,0,-.3,8);b.crash([0,1,0],8,'摔到地上');const h=b.hp,e=run(8,{},()=>b.state==='Idle');run(6);ok(e<6&&b.hp>h+10&&Math.abs(b.y-b.floorY)<.01,`輕摔 ${f1(e)} 秒後自己站起來,休息 6 秒血量 ${h.toFixed(0)} → ${b.hp.toFixed(0)}`);
 put(48,30,20,0,-1.3,0);b.aimPitch=-1.3;b.v=[0,-20,0];b.state='Fly';const d=run(6,{w:1,shift:1},()=>b.dead);const was=b.dead,why=b.why;run(4);const still=b.state==='Tumble'&&b.speed<.3;b.respawn();ok(was&&still&&b.hp===100&&b.state==='Idle'&&b.held?.on==='電線',`從 30 公尺高俯衝砸地:${why},死亡後不再動,重生停在附近電線上`)}
{let n=0,h=0;for(const c of S.cars){if(c.t==='bus'||!c.seg.lane||c.v<6||c.seg.len-c.s<30)continue;const o=c.t==='scooter'?0:c.t==='truck'?.72:.8,x=c.x+Math.sin(c.a)*9+Math.cos(c.a)*o,z=c.z+Math.cos(c.a)*9-Math.sin(c.a)*o;put(x,0,z,0,0,0);T.wait=0;run(3,{},()=>b.crashes>0);n++;if(b.crashes)h++;if(n>7)break}ok(h>=n*.6&&n>2,`站在車輪前面被車撞飛 ${h} / ${n}`)}
// 第一人稱:鏡頭要在頭的位置、不能鑽進牆裡、正常飛行時畫面要穩
{const V3=THREE.Vector3,c=TOWN.cam;G.running=true;G.setView(true);put(22,1.2,-140,0,0,10);let clip=0,n=0,far=0,jit=0,l=null,l2=null;for(const k in G.keys)delete G.keys[k];G.keys.w=1;
 for(let i=0;i<900;i++){if(i===300)G.keys.shift=1;S.step(1/60);S.poseAll();b.hp=100;if(i%150===149)b.aimYaw+=1.4;G.update(1/60);G.camera(1/60);const e=c.position;n++;if(T.contact(e.x,e.y,e.z,.012,false))clip++;far=Math.max(far,Math.hypot(e.x-b.x,e.y-b.y-b.a.center,e.z-b.z));const f=new V3(0,0,-1).applyQuaternion(c.quaternion).toArray();if(b.air&&l&&l2&&i%150>60&&i%150<148)jit=Math.max(jit,Math.hypot(...f.map((v,k)=>v-2*l[k]+l2[k])));if(!b.air)l=null;l2=l;l=b.air?f:null}
 G.setView(false);delete G.keys.w;delete G.keys.shift;ok(clip<=n*.01&&far<.2&&jit<.02,`第一人稱飛 15 秒:鏡頭離身體中心最多 ${(far*100).toFixed(0)} 公分,鑽進牆 ${clip} / ${n} 格,直飛時畫面晃動 ${(jit*100).toFixed(2)}%`)}
// 8 亂按
{b.index=0;b.reset();b.action();let bad=0,stuck=0,die=0,cr=0,lc=0,worst=0,ins=0,dist=0,air=0,N=0,k={},left=0,far=0,yr=0,pr=0,pc=b.middle,ps='';run(minutes*60,()=>{if((left-=H)<0){left=.15+rnd()*1.4;k={w:rnd()<.72?1:0,s:rnd()<.12?1:0,a:rnd()<.15?1:0,d:rnd()<.15?1:0,shift:rnd()<.5?1:0,jump:0};yr=(rnd()-.5)*(rnd()<.3?6:1.6);pr=(rnd()-.5)*.5-.06;if(rnd()<.05||b.ground)b.action();if(b.dead&&b.deadT>1.5){die++;b.respawn()}}b.aimYaw+=yr*H;b.aimPitch+=(pr-b.aimPitch)*2*H;return k},()=>{N++;if(b.crashes<lc)lc=0;if(b.crashes>lc){cr+=b.crashes-lc;lc=b.crashes}if(b.air)air++;dist+=b.speed*H;if(![b.x,b.y,b.z,b.speed,b.yaw,...b.q].every(Number.isFinite))bad++;if(b.speed<.3&&b.state!=='Idle'&&!b.hov&&!b.dead)stuck+=H;else{worst=Math.max(worst,stuck);stuck=0}
  {const c=b.middle,q=[c[0]-pc[0],c[1]-pc[1],c[2]-pc[2]],l=Math.hypot(...q);if(l>.02&&l<3&&b.state===ps&&!b.limp){const L=T.live;T.live=[];if(T.ray(pc,q.map(v=>v/l),l))ins++;T.live=L}pc=c;ps=b.state}far=Math.max(far,Math.abs(b.x-S.MID.x)-269,Math.abs(b.z-S.MID.z)-217)});
 ok(!bad&&worst<3&&ins<=2,`亂按 ${minutes} 分鐘:飛了 ${f1(dist/1000)} 公里,失控 ${cr} 次、死亡 ${die} 次,最久卡住 ${worst.toFixed(1)} 秒,飛行中穿過牆面 ${ins} 次,離鎮最遠 ${far.toFixed(0)} 公尺`)}
return out}'''
with sync_playwright() as p:
    b = p.chromium.launch(args=ARGS); pg = b.new_page(viewport={'width': 320, 'height': 180}); err = []
    pg.on('pageerror', lambda e: err.append(str(e))); pg.route('**/three.min.js', lambda r: r.fulfill(path=str(ROOT / 'vendor/three.min.js'), content_type='text/javascript')); pg.route('**/fonts.g*/**', lambda r: r.abort())
    pg.add_init_script('window.TOWN_MANUAL=1'); pg.goto((ROOT / 'index.html').as_uri()); pg.wait_for_function('window.TOWN', timeout=90000)
    res = pg.evaluate(JS, float(sys.argv[1]) if len(sys.argv) > 1 else 6); print('\n'.join(res)); print('錯誤', err); b.close()
sys.exit(1 if err or any(r.startswith('FAIL') for r in res) else 0)
