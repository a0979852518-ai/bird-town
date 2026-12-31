"""水的連線測試:兩個瀏覽器在同一個房間裡,海浪一樣高;朋友下水、游泳、浮起來,兩邊看到的位置和深度一樣;水花和漣漪兩邊都有;掉進海裡的路人兩邊一樣。
開房間的工具借用 tools/test_town.py 的前半段。用法同 test_town.py。"""
import pathlib
_s = (pathlib.Path(__file__).resolve().parent / 'test_town.py').read_text(encoding='utf-8'); _h = _s[:_s.index("        a.evaluate(\"()=>{window.BYTES=0;")]
BODY = r'''
until(lambda: a.evaluate(SY)['n'] and b.evaluate(SY)['n'], 40); until(lambda: a.evaluate(SY)['ready'] and b.evaluate(SY)['ready'], 20); time.sleep(2)
F, H = (b, a) if a.evaluate(SY)['boss'] else (a, b)
INIT = "async()=>{window.G=TOWN.bird;window.HM=G.harm;window.S=SIM;window.T=SIM.T;window.CP=TOWN.people;CP.brave.on=false;await G.bears.ready;await G.ursa.load();await G.eagle.load();window.U=G.ursa;window.W=S.WATER;window.OUT=(x,d)=>{let z=W.z0+20;while(S.sand(x,z)>W.sea-d)z+=.1;return z};window.BE=async x=>{for(let i=0;i<60&&G.role!==x;i++){G.become(x);await new Promise(r=>setTimeout(r,100))}G.running=true}}"
for q in (F, H): q.evaluate(INIT)
dist = lambda x, y: ((x[0] - y[0]) ** 2 + (x[2] - y[2]) ** 2) ** .5
H.evaluate("()=>{T.hour=10;T.wx=1;const b=G.bird;b.held=null;b.x=-64;b.z=W.z0+48;b.y=G.town.floor(-64,b.z,3).y;b.state='Idle';b.aimYaw=Math.PI}"); time.sleep(2.5)
# 1 海浪:同一個時間、同一個地方一樣高
WV = "()=>{const o=[];for(const[x,z]of[[-60,62],[-20,70],[150,80],[30,120]])o.push(S.surf(x,W.z0+z));return{t:T.day*24+T.hour,y:o,amp:W.amp}}"
D = []
for k in range(6): x, y = F.evaluate(WV), H.evaluate(WV); D.append(max(abs(i - j) for i, j in zip(x['y'], y['y']))); time.sleep(.7)
ok(sorted(D)[3] < .06 and abs(x['amp'] - y['amp']) < .01, f"海浪兩邊一樣:同一個地方的水面最多差 {sorted(D)[3] * 100:.1f} 公分")
# 2 朋友下水
LOG = "()=>{window.SP=[];const w=G.water,s=w.splash;if(!w.o0){w.o0=s;const f=G.fx.burst;G.fx.burst=function(k,...a){if(k==='water')SP.push([Date.now(),...a[0]]);return f.call(this,k,...a)}}}"
for q in (F, H): q.evaluate(LOG)
for who, name in (('cat', '橘貓'), ('bear', '棕熊'), ('eagle', '老鷹'), ('bird', '麻雀')):
    F.evaluate("w=>BE(w)", who); F.evaluate("()=>{for(const c of TOWN.pets.list)if(!c.player&&Math.hypot(c.x+60,c.z-OUT(-60,1.4))<12){c.raft=null;c.x+=30;c.z=W.z0+12}}"); time.sleep(1); F.evaluate("()=>{SP.length=0}"); H.evaluate("()=>{SP.length=0}")
    F.evaluate("w=>{const z=OUT(-60,1.4),y=W.sea+1.2;G.bird.aimYaw=Math.PI;if(w==='cat'){G.player.take(G.player.cat,[-60,y,z],0);G.player.fall('Leap',.6);G.player.v=[0,0,1]}else if(w==='bear'){U.bear.place([-60,y,z],0)}else if(w==='eagle'){G.eagle.take([-60,y,z],0);G.eagle.leave([0,0,1],1,0)}else{const b=G.bird;b.reset();b.held=null;b.x=-60;b.y=y;b.z=z;b.v=[0,0,2];b.set('Fly')}}", who); time.sleep(4.5)
    me = F.evaluate("()=>{const r=G.role,b=U.bear;return{p:r==='cat'?[...G.player.p]:r==='bear'?[...b.p]:r==='eagle'?[...G.eagle.p]:[G.bird.x,G.bird.y,G.bird.z],w:r==='cat'?G.player.sw.swim:r==='bear'?b.sw.swim:r==='eagle'?G.eagle.sw.swim:G.bird.afloat,n:SP.length}}")
    he = H.evaluate("()=>{const c=G.water.seen;let q=null;for(const[k,v]of c)if(k!=='me'&&Math.hypot(v.x+60,v.z-OUT(-60,1.4))<9&&!/^[pdc]\\d/.test(String(k)))q=[String(k),v.x,v.y,v.z,v.in];return{q,n:SP.length}}")
    ok(me["w"] and he['q'] and he['q'][4] and dist(me['p'], he['q'][1:4]) < .8 and abs(me['p'][1] - he['q'][2]) < .4, f"{name}下水:朋友那邊也浮在同一個地方(差 {dist(me['p'], he['q'][1:4]) if he['q'] else 99:.2f} 公尺,高低差 {abs(me['p'][1] - he['q'][2]) if he['q'] else 99:.2f})"); ok(me['n'] > 0 and he['n'] > 0, f"{name}落水的水花兩邊都有({me['n']}、{he['n']} 次)")
# 3 游泳:位置跟得上
F.evaluate("w=>BE(w)", 'bear'); F.evaluate("()=>{U.bear.place([-60,W.sea-.8,OUT(-60,1.6)],0);G.bird.aimYaw=Math.PI;G.keys.w=1}"); time.sleep(5); p0, p1 = F.evaluate("()=>[...U.bear.p]"), H.evaluate("()=>{for(const[k,v]of G.water.seen)if(k!=='me'&&Math.hypot(v.x+60,v.z-OUT(-60,1.6))<25&&v.in&&!/^[pdc]\\d/.test(String(k)))return[v.x,v.y,v.z];return null}"); F.evaluate("()=>{delete G.keys.w}"); ok(p1 and dist(p0, p1) < 1.5, f"棕熊往外游,朋友看到的位置只差 {dist(p0, p1) if p1 else 99:.2f} 公尺")
# 4 路人掉進海裡
i = H.evaluate("()=>{for(const p of S.peds){if(p.kid||p.st==='in'||p.busy||p.on||p.r||p.z<W.z0+15)continue;p.likes='calm';p.z=OUT(p.x,1);HM.fell(p,[0,2.5,3],true);return p.fi}return -1}")
time.sleep(5); ST = "i=>{const p=S.peds.find(p=>p.fi===i),J=p.r&&p.r.F;return{k:p.r&&p.r.kind,P:J?J.P:[p.x,0,p.z],L:S.surf(p.x,p.z)}}"; x, y = F.evaluate(ST, i), H.evaluate(ST, i); ok(i >= 0 and x['k'] == y['k'] == 'down' and dist(x['P'], y['P']) < 1 and abs(x['P'][1] - x['L']) < .5, f"掉進海裡的人兩邊都浮在同一個地方(差 {dist(x['P'], y['P']):.2f} 公尺,離水面 {x['P'][1] - x['L']:.2f})")
ok(not F.err and not H.err, f'沒有錯誤 {(F.err + H.err)[:3]}')
'''
exec(compile(_h + '\n'.join('        ' + l for l in BODY.split('\n')) + "\n        br.close()\nfinally: relay.kill(); web.kill()\nprint('全部通過' if not bad else f'{bad} 項沒過'); sys.exit(bad)\n", __file__, 'exec'))
