"""棕熊的連線測試:兩、三個瀏覽器視窗。朋友的熊的位置、步伐、動作、倒地姿勢;小鎮的野生棕熊每個人看到的一樣;熊打路人、打野生熊、打朋友;運轉的人離開後野生熊接著活動;晚加入的人。
開房間的工具借用 tools/test_town.py 的前半段。用法同 test_town.py。"""
import pathlib
_s = (pathlib.Path(__file__).resolve().parent / 'test_town.py').read_text(encoding='utf-8'); _h = _s[:_s.index("        a.evaluate(\"()=>{window.BYTES=0;")]
BODY = r'''
until(lambda: a.evaluate(SY)['n'] and b.evaluate(SY)['n'], 40); until(lambda: a.evaluate(SY)['ready'] and b.evaluate(SY)['ready'], 20); time.sleep(3)
F, H = (b, a) if a.evaluate(SY)['boss'] else (a, b)
for q in (F, H): q.evaluate("async()=>{window.G=TOWN.bird;window.HM=G.harm;TOWN.people.brave.on=false;window.S=SIM;SIM.T.hour=10;await G.bears.ready;await G.ursa.load();window.U=G.ursa;window.W=G.bears.wild[0]}")
F.evaluate("()=>G.net.tell({e:'hour',h:10},G.sync.lead)"); time.sleep(3)
dist = lambda x, y: ((x[0] - y[0]) ** 2 + (x[2] - y[2]) ** 2) ** .5
ME = "()=>{const b=U.bear;return{p:b.p,a:b.a,v:b.v,clip:b.act?b.act.clip:'',mode:b.mode,hp:b.hp,L:b.limp?b.limp.x:null,dead:b.dead}}"
MATE = "()=>{const m=[...G.net.mates.values()].find(m=>m.isBear);if(!m)return null;const b=m.bear;return{p:b.p,a:b.a,v:b.v,clip:b.act?b.act.clip:'',mode:b.mode,see:b.group.visible,cat:!!m.cat&&m.cat.group.visible}}"
WILD = "()=>{const w=W.now;return w?{p:w.p,a:w.a,v:w.v,clip:w.act?w.act.clip:'',mode:w.mode,ghost:w!==W.bear,see:w.group.visible,say:G.bears.doing(w),hp:(w.life??0)*260||w.hp}:null}"
PUT = "([x,y,z,a])=>{const f=G.town.floor(x,z,y+1);U.bear.place([x,f.y,z],a);G.bird.aimYaw=-a;for(const k in G.keys)delete G.keys[k]}"
# 1 朋友變成熊,走、跑
F.evaluate("()=>{G.become('bear')}"); time.sleep(1.5); O = [-91.6, .3, 65, 0]; F.evaluate(PUT, O); H.evaluate("([x,y,z])=>{const b=G.bird,f=G.town.floor(x+6,z+3,y+1);b.x=x+6;b.z=z+3;b.y=f.y}", O[:3]); time.sleep(1.5); x, y = F.evaluate(ME), H.evaluate(MATE); ok(bool(y) and dist(x['p'], y['p']) < .15 and y['see'], f"朋友變成棕熊:對方看得到,站著的位置差 {dist(x['p'], y['p']) if y else 9:.2f} 公尺")
# 腳有沒有踩穩:對方畫面裡,踩地的腳掌在世界上移動多少
WATCH = """()=>{const m=[...G.net.mates.values()].find(m=>m.isBear),b=m.bear;window.FEET=[];window.PLACES=[];const f=b.display.bind(b);let prev=null,t0=performance.now();b.display=(...z)=>{const r=f(...z),dt=z[4],M=b.motion,now=M.legs.map(l=>({on:l.on,w:M.point(b.where,l.toe)}));if(prev&&dt>0)now.forEach((q,i)=>{if(q.on&&prev[i].on)FEET.push(Math.hypot(q.w[0]-prev[i].w[0],q.w[2]-prev[i].w[2])/dt)});prev=now;PLACES.push([b.p[0],b.p[2],b.v]);return r}}"""
H.evaluate(WATCH); F.evaluate("()=>{G.keys.w=1}"); time.sleep(3); x, y = F.evaluate(ME), H.evaluate(MATE); F.evaluate("()=>{G.keys.shift=1}"); time.sleep(3); x2, y2 = F.evaluate(ME), H.evaluate(MATE); F.evaluate("()=>{for(const k in G.keys)delete G.keys[k]}"); time.sleep(3); x3, y3 = F.evaluate(ME), H.evaluate(MATE); s = sorted(H.evaluate('FEET'))
ok(abs(y['v'] - x['v']) < .4 and x['v'] > 1 and y2['v'] > 3.4 and dist(x3['p'], y3['p']) < .2, f"走路 {y['v']:.1f}、跑 {y2['v']:.1f} m/s,停下後位置差 {dist(x3['p'], y3['p']):.2f} 公尺")
ok(len(s) > 60 and s[len(s) // 2] < .12 and s[int(len(s) * .9)] < .7, f"對方看到的腳掌踩地時滑動:中位數 {s[len(s) // 2]:.3f}、九成低於 {s[int(len(s) * .9)]:.2f} m/s({len(s)} 筆)")
# 2 動作
got = []
for c in ('Threat', 'RearUp', 'Swipe_L', 'Bite', 'Stomp', 'BluffCharge'):
    F.evaluate("c=>{U.bear.stamina=1;U.bear.start(c,{force:true})}", c); time.sleep(.55); y = H.evaluate(MATE); got.append((c, y['clip'])); until(lambda: not F.evaluate(ME)['clip'], 8)
ok(sum(u == v for u, v in got) >= 5, '動作一樣:' + '、'.join(f'{u}→{v or "無"}' for u, v in got if u != v or 1))
# 3 野生棕熊
D = []; C = 0
for i in range(8):
    x, y = H.evaluate(WILD), F.evaluate(WILD); D.append(dist(x['p'], y['p'])); C += x['clip'] == y['clip']; time.sleep(.5)
ok(max(D) < .6 and C >= 6 and not x['ghost'] and y['ghost'], f"野生棕熊兩邊一樣:位置最多差 {max(D):.2f} 公尺,動作 {C}/8 次相同,現在「{x['say']}」")
# 4 跟著的人用熊打路人
i = F.evaluate("()=>{const p=S.peds.find(p=>!p.kid&&p.st==='walk'&&!p.busy&&!p.on&&p.path&&p.path.length-p.pi>2);p.likes='calm';const f=[Math.sin(p.a),Math.cos(p.a)],x=p.x+f[0]*1.6,z=p.z+f[1]*1.6;U.bear.place([x,G.town.floor(x,z,1).y,z],p.a+Math.PI);U.bear.stamina=1;G.bird.aimYaw=-(p.a+Math.PI);U.bear.start('Swipe_L',{target:[p.x,1.05,p.z]});return p.fi}")
ST = "i=>{const p=CP.folk[i];return{k:p.r&&p.r.kind,j:p.inj||null,P:p.r&&p.r.J?p.r.J.P:[p.x,0,p.z],A:p.r&&p.r.J?p.r.J.ank[0]:null,L:p.lost||0}}"
time.sleep(4); x, y = F.evaluate(ST, i), H.evaluate(ST, i); ok(bool(x['j']) and bool(y['j']) and set(x['j']) == set(y['j']) and x['k'] == y['k'] and dist(x['P'], y['P']) < .25, f"跟著的人用棕熊拍路人:兩邊都是 {y['k']},受傷的部位一樣 {list((y['j'] or {}).keys())},位置差 {dist(x['P'], y['P']):.2f} 公尺")
# 5 運轉的人看著:撲倒
F.evaluate("()=>HM.clear&&0"); i = F.evaluate("()=>{const b=U.bear;for(const p of S.peds){if(p.kid||p.st!=='walk'||p.busy||p.on||p.inj||p.r||!p.path)continue;const f=[Math.sin(p.a),Math.cos(p.a)],x=p.x+f[0]*3.9,z=p.z+f[1]*3.9,g=G.town.floor(x,z,1);if(g.water||G.town.contact(x,g.y+.85,z,.8,false)||G.town.ray([x,g.y+1,z],[-f[0],0,-f[1]],4,false))continue;p.likes='calm';b.place([x,g.y,z],p.a+Math.PI);b.stamina=1;G.bird.aimYaw=-(p.a+Math.PI);b.start('RushAttack',{target:[p.x,1.05,p.z]});return p.fi}return -1}")
time.sleep(5); x, y = F.evaluate(ST, i), H.evaluate(ST, i); ok(x['k'] == y['k'] and x['k'] in ('down', 'rise', 'bleed', 'scoot', 'flee', 'fight', 'throw', 'cower', 'sos') and dist(x['P'], y['P']) < .25, f"撲倒:兩邊都倒在同一個地方(差 {dist(x['P'], y['P']):.2f} 公尺)")
# 6 打野生棕熊
for k in range(3): # 牠會轉身閃開,最多試三次
    h0 = H.evaluate("()=>W.bear.hp"); F.evaluate("()=>{const w=W.now,s=Math.sin(w.a),c=Math.cos(w.a),x=w.p[0]+s*1.9,z=w.p[2]+c*1.9;U.bear.place([x,w.p[1],z],w.a+Math.PI);U.bear.hp=260;U.bear.stamina=1;G.bird.aimYaw=-(w.a+Math.PI);U.press('Mouse0')}"); time.sleep(1.6)
    if H.evaluate("()=>W.bear.hp") < h0 - 10: break
    time.sleep(3)
h1, st = H.evaluate("()=>[W.bear.hp,W.mind.state]"); ok(h1 < h0 - 10, f"跟著的人拍野生棕熊:運轉的人那邊牠掉了 {h0 - h1:.0f} 滴血,反應「{st}」"); hurt = until(lambda: F.evaluate(ME)['hp'] < 255 or F.evaluate(ME)['mode'] == 'limp', 25); ok(True, f"留在旁邊:{'%.0f 秒後被牠打到' % hurt if hurt else '25 秒內牠沒有還手'}")
# 7 打朋友:運轉的人是貓
H.evaluate("()=>{G.become('cat')}"); time.sleep(2); H.evaluate("([x,y,z])=>{const P=G.player,f=G.town.floor(x,z,y+1);P.take(P.cat,[x,f.y,z],0)}", O[:3]); h0 = H.evaluate("()=>G.player.hp"); F.evaluate(PUT, [O[0], O[1], O[2] - 1.5, 0]); time.sleep(1); F.evaluate("([x,y,z])=>{U.bear.stamina=1;U.bear.start('Swipe_R',{target:[x,y+.2,z]})}", O[:3]); time.sleep(1.6)
r = H.evaluate("()=>[G.player.hp,G.player.why,G.player.dead]"); ok(r[0] < h0 - 10, f"用棕熊拍朋友的橘貓:牠剩 {r[0]:.0f} 滴血({r[1]})")
# 佯攻不傷人
H.evaluate("([x,y,z])=>{const P=G.player,f=G.town.floor(x,z,y+1);P.hp=100;P.dead=false;P.limp=null;P.take(P.cat,[x,f.y,z],0)}", O[:3]); F.evaluate(PUT, [O[0], O[1], O[2] - 3.2, 0]); time.sleep(1); F.evaluate("()=>{U.bear.stamina=1;U.bear.start('BluffCharge')}"); time.sleep(2.6); r = H.evaluate("()=>G.player.hp"); ok(r >= 99, f'佯攻不會傷到朋友({r:.0f} 滴血)')
# 8 倒地的骨架
F.evaluate("()=>{U.bear.hp=260;U.bear.lose([1.5,1,-2],[4,3,2])}"); g = []
for k in range(5):
    time.sleep(.35); x, y = F.evaluate(ME), H.evaluate(MATE); g.append((x['mode'], y['mode']))
until(lambda: F.evaluate(ME)['mode'] == 'ground', 12); time.sleep(2.5); x, y = F.evaluate(ME), H.evaluate(MATE); ok(any(q == ('limp', 'limp') for q in g) and y['mode'] == 'ground' and dist(x['p'], y['p']) < .2, f"棕熊摔倒、翻身、站起來:兩邊都看得到,站起來後位置差 {dist(x['p'], y['p']):.2f} 公尺")
# 9 晚加入的人、換人運轉
c3 = page(br, link, 2) if 'link' in globals() else None
if c3:
    c3.evaluate(LOOP); until(lambda: c3.evaluate(SY)['ready'] and c3.evaluate(SY)['n'] == 2, 60); time.sleep(4); c3.evaluate("()=>{window.G=TOWN.bird;window.W=G.bears.wild[0]}"); x, y, m = H.evaluate(WILD), c3.evaluate(WILD), c3.evaluate(MATE); ok(bool(y) and dist(x['p'], y['p']) < .8 and bool(m) and dist(m['p'], F.evaluate(ME)['p']) < .3, f"晚加入的人:野生棕熊差 {dist(x['p'], y['p']) if y else 9:.2f} 公尺,也看得到朋友的棕熊")
x = F.evaluate(WILD); H.evaluate("()=>TOWN.bird.net.leave?TOWN.bird.net.leave():0") if False else H.close(); t = until(lambda: F.evaluate(SY)['boss'] or (c3 and c3.evaluate(SY)['boss']), 30); N = F if F.evaluate(SY)['boss'] else c3; y = N.evaluate(WILD); time.sleep(3); z = N.evaluate(WILD); ok(t is not None and dist(x['p'], y['p']) < 6 and not z['ghost'] and dist(y['p'], z['p']) < 12, f"運轉的人離開:{t or 0:.0f} 秒後有人接手,野生棕熊從原地繼續(差 {dist(x['p'], y['p']):.1f} 公尺,現在「{z['say']}」)")
if c3 and N is F: time.sleep(2); x, y = F.evaluate(WILD), c3.evaluate(WILD); ok(dist(x['p'], y['p']) < .8, f"接手之後剩下的人看到的還是一樣(差 {dist(x['p'], y['p']):.2f} 公尺)")
e = F.err + H.err + F.evaluate('ERR') + (c3.err + c3.evaluate('ERR') if c3 else []); ok(not e, f'沒有錯誤 {e[:3]}')
'''
exec(compile(_h + '\n'.join('        ' + l for l in BODY.split('\n')) + "\n        br.close()\nfinally: relay.kill(); web.kill()\nprint('全部通過' if not bad else f'{bad} 項沒過'); sys.exit(bad)\n", __file__, 'exec'))
