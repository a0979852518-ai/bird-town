"""日期、天氣、路人反殺的連線測試:每個人的日期、時間、天氣、閃電都一樣,跟著的人也能換天氣;路人圍攻朋友,兩邊看到同樣的人、同樣的武器,朋友被打死兩邊都知道;晚加入的人也一樣。
開房間的工具借用 tools/test_town.py 的前半段。用法同 test_town.py。"""
import pathlib
_s = (pathlib.Path(__file__).resolve().parent / 'test_town.py').read_text(encoding='utf-8'); _h = _s[:_s.index("        a.evaluate(\"()=>{window.BYTES=0;")]
BODY = r'''
until(lambda: a.evaluate(SY)['n'] and b.evaluate(SY)['n'], 40); until(lambda: a.evaluate(SY)['ready'] and b.evaluate(SY)['ready'], 20); time.sleep(2)
F, H = (b, a) if a.evaluate(SY)['boss'] else (a, b)
INIT = "async()=>{window.G=TOWN.bird;window.HM=G.harm;window.S=SIM;window.T=SIM.T;window.W=TOWN.weather;window.CP=TOWN.people;window.BR=CP.brave;BR.on=false;await G.bears.ready;await G.ursa.load();window.U=G.ursa}"
for q in (F, H): q.evaluate(INIT)
dist = lambda x, y: ((x[0] - y[0]) ** 2 + (x[2] - y[2]) ** 2) ** .5
SKY = "()=>({day:T.day,seed:T.seed,wx:T.wx,hour:T.hour,name:W.name,...W.goal,hud:document.getElementById('mD').textContent})"
def same(x, y): return x['day'] == y['day'] and x['seed'] == y['seed'] and x['wx'] == y['wx'] and abs(x['hour'] - y['hour']) < .06 and all(abs(x[k] - y[k]) < .03 for k in ('cloud', 'rain', 'storm', 'fog')) and abs(x['temp'] - y['temp']) < .3 and abs(x['wind'] - y['wind']) < .3
# 1 日期、天氣
x, y = F.evaluate(SKY), H.evaluate(SKY); ok(same(x, y), f"日期、種子、時間、天氣兩邊一樣:{x['hud']} {x['name']}")
H.evaluate("()=>{T.wx=0;T.day=20650}"); R = []
for h in (3, 6.5, 12, 17, 22): H.evaluate("h=>{T.hour=h}", h); time.sleep(1.1); x, y = F.evaluate(SKY), H.evaluate(SKY); R.append((same(x, y), x['name'], y['name']))
ok(all(r[0] and r[1] == r[2] for r in R), f"自動天氣,一天裡五個時間都一樣:{[r[1] for r in R]}")
H.evaluate("()=>{T.hour=23.96}"); time.sleep(4); x, y = F.evaluate(SKY), H.evaluate(SKY); ok(x['day'] == y['day'] == 20651 and x['hour'] < 1 and x['hud'] == y['hud'], f"過午夜兩邊一起換日:{x['hud']}")
F.evaluate("()=>{T.wx=5;G.net.tell({e:'wx',k:5},G.sync.lead)}"); time.sleep(1.5); F.evaluate("()=>{T.hour=11;G.net.tell({e:'hour',h:11},G.sync.lead)}"); time.sleep(1.5); x, y = F.evaluate(SKY), H.evaluate(SKY); ok(x['wx'] == y['wx'] == 5 and y['name'] == '雷雨' and same(x, y), '跟著的人換天氣、調時間,大家一起變')
# 2 閃電:同一道、同一個地方
LOG = "()=>{window.BOLT=[];clearInterval(window.BI);window.BI=setInterval(()=>{const h=W.hit;if(h&&BOLT.at(-1)?.s!==h.s)BOLT.push({s:h.s,x:h.x,z:h.z,t:Date.now()})},20)}"
for q in (F, H): q.evaluate(LOG)
time.sleep(34); x, y = F.evaluate('BOLT'), H.evaluate('BOLT'); m = {q['s']: q for q in y}; c = [q for q in x if q['s'] in m]; ok(len(c) >= 2 and abs(len(x) - len(y)) <= 1 and len(c) >= max(len(x), len(y)) - 1 and all(abs(q['x'] - m[q['s']]['x']) < .01 for q in c), f"34 秒打了 {len(x)}、{len(y)} 道閃電,{len(c)} 道是同一道同一個地方,時間最多差 {max([abs(q['t'] - m[q['s']]['t']) for q in c] or [9999])} 毫秒")
# 3 路人圍攻朋友的貓
F.evaluate("()=>{G.become('cat')}"); time.sleep(1.5); O = [-91.6, .24, 60]
H.evaluate("([x,y,z])=>{const b=G.bird,f=G.town.floor(x+9,z+6,y+1);b.held=null;b.x=x+9;b.z=z+6;b.y=f.y}", O)
MM = "()=>{const c=document.getElementById('mm'),d=c.getContext('2d').getImageData(0,0,c.width,c.height).data;let n=0,x=0,y=0;for(let i=0;i<d.length;i+=4)if(d[i]>240&&d[i+1]>190&&d[i+1]<225&&d[i+2]<90){n++;x+=i/4%c.width;y+=i/4/c.width|0}return[n,n?x/n/c.width:0,n?y/n/c.height:0]}"
H.evaluate("()=>{T.wx=1;T.hour=12}"); time.sleep(1.5); F.evaluate("([x,y,z])=>{const P=G.player;P.take(P.cat,[x,y,z],0)}", O); V = {}
for w, dx in (('西', -14), ('東', 14)): H.evaluate("([x,y,z])=>{const b=G.bird,f=G.town.floor(x,z,y+1);b.held=null;b.x=x;b.z=z;b.y=f.y}", [O[0] + dx, O[1], O[2]]); time.sleep(1.6); V[w] = F.evaluate(MM)
ok(V['西'][0] > 8 and V['東'][0] > 8 and abs(V['西'][1] - V['東'][1]) + abs(V['西'][2] - V['東'][2]) > .15, f"小地圖上看得到朋友,朋友走到另一邊箭頭也換邊:{V}")
H.evaluate("([x,y,z])=>{const b=G.bird,f=G.town.floor(x+9,z+6,y+1);b.x=x+9;b.z=z+6;b.y=f.y}", O)
def field():
    for q in (H, F): q.evaluate("([x,y,z])=>{for(const p of S.peds)if(p.st!=='in'&&Math.hypot(p.x-x,p.z-z)<24&&!window.KEEP?.has(p.fi)){if(p.r)CP.end(p);if(p.on)p.on.peds--;p.on=null;p.st='in';p.dwell=1e9}}", O)
field(); L = H.evaluate("()=>S.peds.filter(p=>!p.kid&&p.likes==='angry'&&p.role!=='elder'&&p.st==='in'&&!HM.of(p)).slice(0,3).map(p=>p.fi)"); me = F.evaluate('()=>G.seen.me()')
for q in (H, F): q.evaluate("([L,O])=>{window.KEEP=new Set(L);L.forEach((i,k)=>{const p=CP.folk[i],a=k*2.1+.3;p.x=O[0]+Math.sin(a)*4;p.z=O[2]+Math.cos(a)*4;p.a=p.want=a+Math.PI;p.st='stay';p.dwell=1e9;p.path=null;p.to=null;p.on=null})}", [L, O])
F.evaluate("([x,y,z])=>{const P=G.player;for(const k in G.keys)delete G.keys[k];P.hp=100;P.take(P.cat,[x,y,z],0)}", O); time.sleep(.6); H.evaluate("([L,by])=>{for(const i of L)CP.go(CP.folk[i],'fight',{by,help:1})}", [L, me])
NOW = "L=>L.map(i=>{const p=CP.folk[i],r=p.r;return{k:r?.kind||p.st,arm:p.arm?p.arm.k:-1,n:r?.z?.n||0,P:[p.x,0,p.z],J:HM.of(p)?1:0}})"; D = []; A = []; dead = None; t0 = time.time()
while time.time() - t0 < 60:
    time.sleep(.4); x, y = F.evaluate(NOW, L), H.evaluate(NOW, L); hp = F.evaluate('()=>[G.player.hp,G.player.dead,G.player.why]')
    for u, v in zip(x, y):
        if u['k'] == v['k'] == 'fight': D.append(dist(u['P'], v['P'])); A.append(u['arm'] == v['arm']); N = (u['n'], v['n'])
    if hp[1]: dead = time.time() - t0; break
D.sort(); ok(dead is not None and len(D) > 6 and all(A) and D[len(D) // 2] < .5 and abs(N[0] - N[1]) <= 1, f"三個人圍攻朋友的貓:{dead or 60:.0f} 秒打死「{hp[2]}」;兩邊拿一樣的武器,位置差中位 {D[len(D) // 2] if D else 9:.2f}、最多 {D[-1] if D else 9:.2f} 公尺,出手次數 {N}")
time.sleep(1); x, y = F.evaluate(NOW, L), H.evaluate(NOW, L); m = H.evaluate("()=>[...G.net.mates.values()].some(m=>m.p.dead)"); ok(m and any(q['k'] == 'cheer' for q in x) and any(q['k'] == 'cheer' for q in y), f"打死之後兩邊都看到他們歡呼({[q['k'] for q in x]} / {[q['k'] for q in y]}),另一邊知道朋友死了")
# 4 跟著的人攻擊路人,會被圍
time.sleep(3); F.evaluate("()=>dispatchEvent(new KeyboardEvent('keydown',{code:'Space',bubbles:true}))"); time.sleep(.5); F.evaluate("()=>{G.become('bear')}"); time.sleep(1.5)
for q in (H, F): q.evaluate("()=>{BR.on=true;window.KEEP=null}")
field(); L = H.evaluate("()=>S.peds.filter(p=>!p.kid&&(p.likes==='angry'||p.likes==='calm')&&p.role!=='elder'&&p.st==='in'&&!HM.of(p)&&!((p.tired||0)>CP.now)).slice(0,8).map(p=>p.fi)")
for q in (H, F): q.evaluate("([L,O])=>{L.forEach((i,k)=>{const p=CP.folk[i],a=k*.785;p.x=O[0]+Math.sin(a)*6;p.z=O[2]+Math.cos(a)*6;p.a=p.want=a+Math.PI;p.st='stay';p.dwell=1e9;p.path=null;p.to=null;p.on=null;p.bearT=1e9})}", [L, O])
F.evaluate("([x,y,z])=>{for(const k in G.keys)delete G.keys[k];U.bear.place([x,y,z],0);U.bear.hp=260}", O); time.sleep(.6)
for i in L[:3]: F.evaluate("i=>HM.person(CP.folk[i],{part:'armL',d:.14,h:.4,f:.004,v:[2,0,1],by:G.seen.me()})", i); time.sleep(.5)
m = n = 0; h0 = F.evaluate('U.bear.hp')
for _ in range(24): time.sleep(.5); m = max(m, H.evaluate("k=>BR.fighters(k).length", me)); n = max(n, F.evaluate("k=>BR.fighters(k).length", me))
h1 = F.evaluate('U.bear.hp'); ok(m >= 2 and n >= 2 and h1 < h0 - 8, f"跟著的人的熊攻擊人:運轉的那台叫來 {m} 個人,他自己也看到 {n} 個,熊扣了 {h0 - h1:.0f} 滴")
# 5 晚加入
H.evaluate("()=>{T.wx=0;T.day=20590;T.hour=15}"); time.sleep(1); c3 = page(br, link, 2); c3.evaluate(LOOP); until(lambda: c3.evaluate(SY)['ready'] and c3.evaluate(SY)['n'] == 2, 60); time.sleep(2); c3.evaluate("()=>{window.T=SIM.T;window.W=TOWN.weather}"); time.sleep(1); x, y = c3.evaluate(SKY.replace(",hud:document.getElementById('mD').textContent", ',hud:0')), H.evaluate(SKY); ok(same(x, y), f"晚加入的人:日期、天氣直接接上({y['hud']} {y['name']})")
'''
exec(compile(_h + '\n'.join('        ' + l for l in BODY.split('\n')) + "\n        ok(not ERR, f'沒有錯誤 {ERR[:3]}') if 'ERR' in globals() else None\n        br.close()\nfinally: relay.kill(); web.kill()\nprint('全部通過' if not bad else f'{bad} 項沒過'); sys.exit(bad)\n", __file__, 'exec'))
