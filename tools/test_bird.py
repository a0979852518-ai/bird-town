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
const free=(x,z)=>{const f=T.floor(x,z,3);return !f.water&&f.n[1]>.9&&!T.contact(x,f.y+.3,z,.25)};
// 1 起飛
b.index=0;b.reset();b.action();let t=run(3,{},()=>b.air),t2=run(4,{w:1},()=>b.speed>100/3.6);ok(t<1&&t2<3,`電線起飛 ${t.toFixed(2)} 秒離開,再 ${t2.toFixed(2)} 秒到時速 100`);
{const g=[];for(let i=0;i<3;i++){let x=45,z=-60;for(let q=0;q<400&&!free(x,z);q++){x=40+rnd()*12;z=-70+rnd()*300}put(x,T.floor(x,z,3).y,z,0,0,0,i);b.action();const a=run(6,{},()=>b.state==='Liftoff'||b.air);const y=b.y;run(1.2);g.push([a,b.air&&b.y>y])}ok(g.every(q=>q[0]<5&&q[1])&&g[0][0]<g[1][0]&&g[1][0]<g[2][0],'地面起飛,三種體型 '+g.map(q=>q[0].toFixed(2)).join(' / ')+' 秒')}
// 2 速度
{put(22,60,-140,0,0,20);run(4);const c=b.speed;run(4,{w:1});const w=b.speed;put(-200,110,60,-Math.PI/2,0,30);b.aimPitch=-.9;let m=0;run(1.9,{w:1,shift:0},()=>{m=Math.max(m,b.speed);b.aimPitch=-.9});b.aimPitch=.1;run(1,{w:1});const after=b.speed;ok(c>22&&w>50&&m>58&&after>50,`巡航 ${kmh(c)}、W 加速 ${kmh(w)}、俯衝最高 ${kmh(m)} km/h,拉平一秒後還有 ${kmh(after)}`)}
// 3 轉彎
{const r=[];for(const k of[{d:1},{w:1,d:1},{s:1,d:1}]){put(60,70,60,0,0,k.w?50:24);run(.3,k.w?{w:1}:{});const y=b.yaw;const q=run(3,k,()=>Math.abs(b.yaw-y)>Math.PI/2);r.push([q,b.speed*q/(Math.PI/2)])}ok(r[0][0]<.9&&r[1][0]<1.1&&r[2][0]<.8,'轉 90 度:'+['巡航','全速','煞車'].map((n,i)=>`${n} ${r[i][0].toFixed(2)} 秒(半徑約 ${f1(r[i][1])} 公尺)`).join('、'))}
// 4 每條街來回高速貼地
{let crash=0,km=0,v=0,n=0,wall=0,low=9;for(let i=0;i<8;i++)for(const d of[1,-1])for(const o of[-2.2,0,2.2]){put(S.VX[i]+o,.7,d>0?-148:270,d>0?0:Math.PI,-.03,45);let c=0;run(8,{w:1},()=>{if(b.crashes>c){c=b.crashes;if(b.z>280||b.z<-155)wall++;else crash++}if(b.air){v+=b.speed;n++;low=Math.min(low,b.alt)}km+=b.speed*H/1000;return b.z>286||b.z<-165})}ok(crash<km*.8&&low>-.01,`貼地直飛 ${f1(km)} 公里,平均 ${kmh(v/n)} km/h,自動跳過或閃過車輛,迎面撞上 ${crash} 次`)}
// 5 水圳:從橋下穿過
{put(63,-1.6,-60,0,-.02,40);let under=0,hi=-9;run(7,{w:1},()=>{b.aimPitch=-.02;if(S.HZ.some((z,j)=>j!==1&&Math.abs(z-b.z)<2)){under=Math.max(under,b.z);hi=Math.max(hi,b.y)}});ok(b.crashes===0&&hi<-.9,`貼水面穿過橋下,最高 ${hi.toFixed(2)} 公尺,撞擊 ${b.crashes} 次`)}
// 6 降落
{const land=(p,car)=>{for(let q=0;q<14;q++){const a=rnd()*6.283,x=p.x+Math.sin(a)*9,z=p.z-Math.cos(a)*9,y=p.y+2+rnd()*3;b.x=x;T.wait=0;T.refresh(x,z,1);if(T.contact(x,y,z,.6)||T.ray([x,y,z],V3(p.x-x,p.y+.3-y,p.z-z),Math.hypot(p.x-x,p.y+.3-y,p.z-z)-.3,false))continue;put(x,y,z,a,-.2,20);b.landAt(p);run(4.5,{},()=>b.state==='Idle');return b.state==='Idle'&&Math.hypot(b.x-(b.held||p).x,b.z-(b.held||p).z)<(car?9:.02)}return null};
 const V3=(x,y,z)=>{const l=Math.hypot(x,y,z);return[x/l,y/l,z/l]};
 for(const on of['電線','樹枝']){const L=S.perches.filter(p=>p.on===on&&p.open);let y=0,n=0,c=0;for(let i=0;i<40;i++){const r=land(L[rnd()*L.length|0]);if(r===null)continue;n++;if(r&&b.held?.on===on&&b.crashes===0)y++}ok(y>=n*.93&&n>25,`停在${on} ${y} / ${n}`)}
 let y=0,n=0,slip=0;for(const c of S.cars.filter(c=>c.t==='car'||c.t==='bus').slice(0,60)){if(c.x<S.BOX.x0||c.x>S.BOX.x1||c.v<3)continue;const h=c.t==='bus'?2.83:1.42,off=c.t==='bus'?2.5:-.15;const p=b.surface(c.x+Math.sin(c.a)*off,h,c.z+Math.cos(c.a)*off,c);const r=land(p,1);if(r===null)continue;n++;if(!r||!b.ride)continue;const L=()=>{const dx=b.x-c.x,dz=b.z-c.z;return[Math.cos(c.a)*dx-Math.sin(c.a)*dz,Math.sin(c.a)*dx+Math.cos(c.a)*dz]},l0=L();run(8);const l1=L(),s=Math.hypot(l1[0]-l0[0],l1[1]-l0[1]);slip=Math.max(slip,s);if(s<.02&&b.state==='Idle')y++}ok(y>=n*.8&&n>8,`停在行進中的車頂並跟著跑 8 秒 ${y} / ${n},滑動最多 ${(slip*100).toFixed(1)} 公分`);
 let g=0,m=0;for(let i=0;i<30;i++){const x=-190+rnd()*500,z=-140+rnd()*400,f=T.floor(x,z,60);if(f.water||f.n[1]<.9)continue;const r=land(b.surface(x,f.y,z,null));if(r===null)continue;m++;if(r)g++}ok(g>=m*.9&&m>10,`停在屋頂和地面 ${g} / ${m}`)}
// 7 撞擊
{const w=S.solids.find(s=>s.y1>12&&s.x1-s.x0>8);const r=[];for(let i=0;i<8;i++){put((w.x0+w.x1)/2+i*.4-1.4,4+i*.5,w.z0-12,0,0,50);if(T.contact(b.x,b.y,b.z,.4))continue;let spin=0;const hit=run(2,{w:1},()=>b.state==='Tumble');if(b.state!=='Tumble')continue;const back=run(6,{},()=>{spin=Math.max(spin,Math.hypot(...b.spin));return b.air||b.state==='Idle'});r.push([back,spin])}ok(r.length>=3&&r.every(q=>q[0]<4.5&&q[1]>2),`正面撞牆 ${r.length} 次都會翻滾,${f1(Math.max(...r.map(q=>q[0])))} 秒內恢復`);
 put(22,2.2,-60,0,0,20);b.crash([0,0,-1],20);b.v=[1,-3,6];let e=run(8,{},()=>b.state==='Idle');ok(e<6&&Math.abs(b.y-b.floorY)<.01,`墜地後翻滾、停住、站起來 ${f1(e)} 秒`)}
// 8 亂按
{b.index=0;b.reset();b.action();let bad=0,stuck=0,worst=0,ins=0,dist=0,air=0,N=0,k={},left=0,far=0,yr=0,pr=0,pc=b.middle,ps='';run(minutes*60,()=>{if((left-=H)<0){left=.15+rnd()*1.4;k={w:rnd()<.62?1:0,s:rnd()<.12?1:0,a:rnd()<.15?1:0,d:rnd()<.15?1:0,shift:rnd()<.1?1:0,jump:0};yr=(rnd()-.5)*(rnd()<.3?6:1.6);pr=(rnd()-.5)*.5-.06;if(rnd()<.05||b.ground)b.action()}b.aimYaw+=yr*H;b.aimPitch+=(pr-b.aimPitch)*2*H;return k},()=>{N++;if(b.air)air++;dist+=b.speed*H;if(![b.x,b.y,b.z,b.speed,b.yaw,...b.q].every(Number.isFinite))bad++;if(b.speed<.3&&!b.ground)stuck+=H;else{worst=Math.max(worst,stuck);stuck=0}
  {const c=b.middle,q=[c[0]-pc[0],c[1]-pc[1],c[2]-pc[2]],l=Math.hypot(...q);if(l>.02&&l<3&&b.state===ps&&b.state!=='GetUp'){const L=T.live;T.live=[];if(T.ray(pc,q.map(v=>v/l),l))ins++;T.live=L}pc=c;ps=b.state}far=Math.max(far,Math.abs(b.x-S.MID.x)-269,Math.abs(b.z-S.MID.z)-217)});
 ok(!bad&&worst<3&&ins<=minutes*3,`亂按 ${minutes} 分鐘:飛了 ${f1(dist/1000)} 公里,失控 ${b.crashes} 次,最久停住 ${worst.toFixed(1)} 秒,翻滾時擠過薄面 ${ins} 次,離鎮最遠 ${far.toFixed(0)} 公尺`)}
return out}'''
with sync_playwright() as p:
    b = p.chromium.launch(args=ARGS); pg = b.new_page(viewport={'width': 320, 'height': 180}); err = []
    pg.on('pageerror', lambda e: err.append(str(e))); pg.route('**/three.min.js', lambda r: r.fulfill(path=str(ROOT / 'vendor/three.min.js'), content_type='text/javascript')); pg.route('**/fonts.g*/**', lambda r: r.abort())
    pg.add_init_script('window.TOWN_MANUAL=1'); pg.goto((ROOT / 'index.html').as_uri()); pg.wait_for_function('window.TOWN', timeout=90000)
    res = pg.evaluate(JS, float(sys.argv[1]) if len(sys.argv) > 1 else 6); print('\n'.join(res)); print('錯誤', err); b.close()
sys.exit(1 if err or any(r.startswith('FAIL') for r in res) else 0)
