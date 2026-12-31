"""受傷和抓獵物的連線測試:兩、三個瀏覽器視窗。跟著的人弄傷路人、抓走小鎮的貓和鴿子、抓住大人,運轉的人看到的要一樣;晚加入的人也看得到倒在地上的人。
開房間、比對的工具借用 tools/test_town.py 的前半段。用法同 test_town.py。"""
import pathlib
_s = (pathlib.Path(__file__).resolve().parent / 'test_town.py').read_text(encoding='utf-8'); _h = _s[:_s.index("        a.evaluate(\"()=>{window.BYTES=0;")]
BODY = r'''
until(lambda: a.evaluate(SY)['n'] and b.evaluate(SY)['n'], 40); until(lambda: a.evaluate(SY)['ready'] and b.evaluate(SY)['ready'], 20); time.sleep(3)
F, H = (b, a) if a.evaluate(SY)['boss'] else (a, b)
for q in (F, H): q.evaluate("()=>{window.G=TOWN.bird;window.HM=G.harm;TOWN.people.brave.on=false;window.S=SIM;SIM.T.hour=10}"); q.evaluate("async()=>{await G.eagle.load()}")
F.evaluate("()=>G.net.tell({e:'hour',h:10},G.sync.lead)"); time.sleep(4)
ST = "i=>{const p=CP.folk[i],V=HM.of(p);return{k:p.r&&p.r.kind,L:+(p.lost||0).toFixed(3),j:p.inj?Object.fromEntries(Object.entries(p.inj).map(([k,v])=>[k,+v.toFixed(2)])):null,w:V?V.W.length:0,dead:!!(V&&V.dead),x:p.x,z:p.z,st:p.st,cw:p.r&&p.r.cw||0,P:p.r&&p.r.J?p.r.J.P:null,A:p.r&&p.r.J?p.r.J.ank[0]:null,done:!!(p.r&&p.r.doll&&p.r.doll.done)}}"
PICKP = "()=>{const L=S.peds.filter(p=>!p.kid&&p.st==='walk'&&!p.busy&&!p.on&&p.path&&p.path.length-p.pi>2);return L[Math.random()*L.length|0].fi}"
d = lambda x, y: ((x['x'] - y['x']) ** 2 + (x['z'] - y['z']) ** 2) ** .5
# 1 跟著的人弄傷兩條腿:兩邊都用爬的
i = F.evaluate(PICKP); F.evaluate("i=>{const p=CP.folk[i];p.likes='calm';for(const n of['legL','legR'])HM.person(p,{part:n,d:.05,h:.9,v:[0,0,0]})}", i); time.sleep(5); x, y = F.evaluate(ST, i), H.evaluate(ST, i)
ok(x['k'] == y['k'] == 'bleed' and min(x['cw'], y['cw']) > .9 and x['w'] == y['w'] and d(x, y) < .5 and abs(x['L'] - y['L']) < .01, f"跟著的人弄傷一個人的雙腿:兩邊都看到他用爬的,位置差 {d(x, y):.2f} 公尺,失血 {x['L']} / {y['L']}")
# 2 傷重:昏倒、死亡,倒下的姿勢一樣
i = F.evaluate(PICKP); F.evaluate("i=>{const p=CP.folk[i];for(const n of['chest','belly','back'])HM.person(p,{part:n,d:.4,h:.6,v:[0,0,0]})}", i); t = until(lambda: H.evaluate(ST, i)['dead'] and F.evaluate(ST, i)['dead'], 60); time.sleep(2); x, y = F.evaluate(ST, i), H.evaluate(ST, i)
q = lambda n: sum((u - v) ** 2 for u, v in zip(x[n], y[n])) ** .5 if x[n] and y[n] else 9
ok(t is not None and x['k'] == y['k'] == 'down' and q('P') < .12 and q('A') < .2, f"失血過多:{t or 0:.0f} 秒後兩邊都死亡,倒下的位置差 {q('P'):.2f} 公尺、腳差 {q('A'):.2f} 公尺"); body = i
# 3 運轉的人弄傷,跟著的人看得到
i = H.evaluate(PICKP); H.evaluate("i=>{const p=CP.folk[i];p.likes='calm';HM.person(p,{part:'face',d:.07,h:.7,v:[0,0,0]})}", i); time.sleep(3); x, y = F.evaluate(ST, i), H.evaluate(ST, i); ok(x['k'] == y['k'] == 'bleed' and x['j'] and 'face' in x['j'] and d(x, y) < .5, f"運轉的人抓傷別人的臉:跟著的人也看到他摀著臉({x['j']}),位置差 {d(x, y):.2f} 公尺")
# 4 老鷹抓走貓
AIR = "()=>{const E=G.eagle,x=[S.MID.x,34,S.MID.z];E.loose(true);E.limp=null;E.dead=false;E.hp=100;E.stand([x[0],33,x[2]],0);E.mode='air';E.free=true;E.airT=9;E.f.reset(x,[0,0,19],0,0);E.f.stamina=1;E.last=[...x];E.v=[0,0,19];E.showP=null;E.pull=0;E.high=33;G.bird.aimYaw=0;G.bird.aimPitch=.05;G.keys.w=1}"
F.evaluate("()=>{G.become('eagle')}"); time.sleep(1.5); F.evaluate(AIR); time.sleep(.6)
c = F.evaluate("()=>{const E=G.eagle,c=TOWN.pets.list.find(c=>!c.doll&&!c.away);window.CC_=c.id;const w=[E.f.x[0],E.f.x[1]-.5,E.f.x[2]];c.x=w[0];c.y=w[1]-.2;c.z=w[2];E.seize({kind:'cat',ref:c,m:HM.mass(c),name:c.name},{p:w,v:[0,0,19]});E.grip.hold=1;return c.id}"); time.sleep(1.6)
CAT = "i=>{const c=TOWN.pets.list[i];return{doll:!!c.doll,mine:!!(c.doll&&c.doll.mine),x:c.x,y:c.y,z:c.z,brain:c.brain.on,L:HM.of(c)?.L||0,dead:!!HM.of(c)?.dead,vis:c.group.visible,st:c.motion.state}}"
MATE = "()=>{const m=[...G.net.mates.values()].find(m=>m.isEagle);return m?{x:m.p.x,y:m.p.y,z:m.p.z,prey:!!m.prey,err:ERR.length}:null}"
y, m = H.evaluate(CAT, c), H.evaluate(MATE); g = m and ((y['x'] - m['x']) ** 2 + (y['y'] - m['y'] + .4) ** 2 + (y['z'] - m['z']) ** 2) ** .5
ok(bool(m) and y['doll'] and not y['brain'] and g < 1, f"跟著的人的老鷹抓走貓:運轉的人看到貓在牠爪子底下(離 {g or 9:.2f} 公尺),小鎮的貓停止自己活動")
# 5 放開:從高處掉下來,兩邊的下場一樣
F.evaluate("()=>{G.eagle.loose()}"); until(lambda: (lambda u: not u['doll'] or u['dead'])(F.evaluate(CAT, c)), 25); time.sleep(3.5); x, y = F.evaluate(CAT, c), H.evaluate(CAT, c); ok(x['dead'] == y['dead'] and x['doll'] == y['doll'] and d(x, y) < 1.2 and abs(x['y'] - y['y']) < .4, f"從 30 公尺高放開:兩邊都看到牠{'摔死了' if x['dead'] else '站起來走了'},位置差 {d(x, y):.2f} 公尺 {'' if x['dead'] == y['dead'] and x['doll'] == y['doll'] and abs(x['y'] - y['y']) < .4 else (x, y)}")
# 6 抓鴿子
F.evaluate(AIR); time.sleep(.3); k = F.evaluate("()=>{const E=G.eagle,b=G.flock.list.find(b=>b.kind&&(b.st==='ground'||b.st==='perch'));E.seize({kind:'bird',ref:b,m:b.m,name:'鴿子'},{p:[...E.f.x],v:[0,0,19]});return b.i}"); time.sleep(1.2); r = H.evaluate("i=>({st:G.flock.list[i].st,by:!!G.flock.list[i].by})", k), H.evaluate(MATE); ok(r[0]['st'] == 'held' and r[1] and r[1]['prey'], f"抓走鴿子:運轉的人那邊那隻也不見了,看得到在爪子裡 {r}")
F.evaluate("()=>{G.eagle.loose()}"); time.sleep(1.2); r = H.evaluate("i=>G.flock.list[i].st", k); ok(r in ('fly', 'perch', 'ground'), f"放開還活著的鴿子:兩邊都飛走了({r})")
# 7 抓住大人
i = F.evaluate(PICKP); F.evaluate("i=>{const E=G.eagle,p=CP.folk[i];E.f.x=[p.x+.3,2.4,p.z+.3];E.key_=true;E.latch(p,{p:[p.x,1.6,p.z],v:[0,0,0]},[0,0,8],{m:62,name:'大人'});p.r.g.grip=9}", i); time.sleep(.9); x, y = F.evaluate(ST, i), H.evaluate(ST, i); m = H.evaluate(MATE); far = m and ((m['x'] - y['x']) ** 2 + (m['z'] - y['z']) ** 2) ** .5; ok(x['k'] == 'shake' and y['k'] == 'held' and d(x, y) < .4 and far < 1.2, f"抓住大人:對方看到同一個人在甩,老鷹在他身上(離 {far or 9:.2f} 公尺)"); F.evaluate("()=>{G.eagle.loose();delete G.keys.w}"); time.sleep(1.5); y = H.evaluate(ST, i); ok(y['k'] in ('ouch', 'bleed', 'fight', 'throw', 'cower', 'sos', 'flee', 'down') and y['w'] >= 1, f"放開後他受傷了,兩邊都看得到({y['k']})")
# 8 老鷹抓朋友的麻雀
H.evaluate("()=>{if(G.role!=='bird')G.become('bird');G.bird.respawn?.()}"); time.sleep(1.5); F.evaluate(AIR); F.evaluate("()=>{const E=G.eagle,m=[...G.net.mates.values()][0];E.f.x=[m.p.x+2,m.p.y+2.2,m.p.z];E.last=[...E.f.x];window.QM=G.net.birds().length}"); time.sleep(.35); r = F.evaluate("()=>{const E=G.eagle,m=G.net.birds()[0];if(!m)return null;E.f.x=[m.p.x,m.p.y+1,m.p.z];E.last=[...E.f.x];E.seize({kind:'bird',ref:m,mate:true,m:.028,name:m.name},{p:[m.p.x,m.p.y,m.p.z],v:[0,0,0]});return m.name}"); time.sleep(1.2); y = H.evaluate("()=>[G.bird.dead,G.bird.why,!!G.bird.jaws,G.role,G.bird.x,G.bird.y,G.bird.z]"); ok(bool(r) and y[0] and '抓住' in (y[1] or ''), f"老鷹抓走朋友的麻雀:對方看到「{y[1]}」{'' if y[0] else [r, y, H.evaluate(MATE)]}"); F.evaluate("()=>{G.eagle.loose(true);delete G.keys.w}")
# 9 晚加入的人
c3 = page(br, link, 2) if 'link' in globals() else None
if c3:
    c3.evaluate(LOOP); until(lambda: c3.evaluate(SY)['ready'] and c3.evaluate(SY)['n'] == 2, 60); time.sleep(3); c3.evaluate("()=>{window.G=TOWN.bird;window.HM=G.harm}"); x, y = c3.evaluate(ST, body), H.evaluate(ST, body); ok(x['dead'] == y['dead'] and x['k'] == y['k'] and q('P') < .15, f"晚加入的人也看到倒在地上的那個人({x['k']},位置差 {q('P'):.2f} 公尺)")
e = F.err + H.err + F.evaluate('ERR') + H.evaluate('ERR') + (c3.err + c3.evaluate('ERR') if c3 else []); ok(not e, f'沒有錯誤 {e[:3]}')
'''
exec(compile(_h + '\n'.join('        ' + l for l in BODY.split('\n')) + "\n        br.close()\nfinally: relay.kill(); web.kill()\nprint('全部通過' if not bad else f'{bad} 項沒過'); sys.exit(bad)\n", __file__, 'exec'))
