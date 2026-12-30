"""路人被攻擊的連線測試:朋友的熊咬住人、拖著走、甩斷手腳,騎士摔車、跳車、回來牽車,反抗與求救,每個人看到的都要一樣;晚加入的人也看得到斷掉的手腳和倒著的機車。
開房間的工具借用 tools/test_town.py 的前半段。用法同 test_town.py。"""
import pathlib
_s = (pathlib.Path(__file__).resolve().parent / 'test_town.py').read_text(encoding='utf-8'); _h = _s[:_s.index("        a.evaluate(\"()=>{window.BYTES=0;")]
BODY = r'''
until(lambda: a.evaluate(SY)['n'] and b.evaluate(SY)['n'], 40); until(lambda: a.evaluate(SY)['ready'] and b.evaluate(SY)['ready'], 20); time.sleep(3)
F, H = (b, a) if a.evaluate(SY)['boss'] else (a, b)
INIT = "async()=>{window.G=TOWN.bird;window.HM=G.harm;TOWN.people.brave.on=false;window.S=SIM;window.CP=TOWN.people;SIM.T.hour=10;await G.bears.ready;await G.ursa.load();window.U=G.ursa;window.W=G.bears.wild[0]}"
for q in (F, H): q.evaluate(INIT)
F.evaluate("()=>G.net.tell({e:'hour',h:10},G.sync.lead)"); time.sleep(2)
dist = lambda x, y: ((x[0] - y[0]) ** 2 + (x[2] - y[2]) ** 2) ** .5
ST = "i=>{const p=CP.folk[i],r=p.r;return{k:r&&r.kind,st:p.st,P:r&&r.J?r.J.P:[p.x,0,p.z],N:r&&r.J?r.J.N:null,L:p.lost||0,off:p.off||null,grip:r&&r.grip?[r.grip.by,r.grip.n]:null,ride:!!p.rider,down:p.mount&&p.mount.down?[p.mount.x,0,p.mount.z]:null,phone:r&&r.phone||0,bits:HM.limbs.bits.length}}"
O = [-91.6, .3, 62]
def two(i): return F.evaluate(ST, i), H.evaluate(ST, i)
# 兩邊放同一個人到同一個地方(由運轉的人決定,再送給對方)
SETP = "([i,x,z,a])=>{const p=CP.folk[i];if(p.r)CP.end(p);if(p.on)p.on.peds--;p.on=null;p.x=x;p.z=z;p.a=p.want=a;p.st='stay';p.dwell=1e9;p.path=null;p.to=null;p.likes='love'}"
FIND = "n=>S.peds.filter(p=>!p.kid&&p.role!=='elder'&&p.st==='walk'&&!p.busy&&!p.on&&!HM.of(p)).slice(0,n).map(p=>p.fi)"
F.evaluate("()=>{G.become('bear')}"); time.sleep(1.5); H.evaluate("([x,y,z])=>{const b=G.bird,f=G.town.floor(x+7,z+4,y+1);b.x=x+7;b.z=z+4;b.y=f.y}", O)
L = H.evaluate(FIND, 17)
def put(i, dz):
    for q in (H, F): q.evaluate(SETP, [i, O[0] + .25, O[2] + dz, 3.14])
def bear(z=0): F.evaluate("([x,y,z])=>{const f=G.town.floor(x,z,y+1);for(const k in G.keys)delete G.keys[k];U.bear.place([x,f.y,z],0);U.bear.hp=260;U.bear.stamina=1;G.bird.aimYaw=0}", [O[0], O[1], O[2] + z])
# 1 咬住、拖
for k in range(12):
    i = L[5 + k]; bear(); put(i, 1.6); F.evaluate("()=>{G.keys.bite=1;U.press('Mouse2')}"); time.sleep(1.7); x, y = two(i)
    if x['grip'] and x['grip'][1][0] in 'weak': break # 咬到手腳才扯得斷,咬到肚子就換一個人
    F.evaluate("()=>{delete G.keys.bite}"); time.sleep(1); H.evaluate("i=>{const p=CP.folk[i];HM.of(p)&&(HM.of(p).foot=0);p.x+=60}", i)
ok(bool(x['grip']) and x['grip'] == y['grip'] and x['k'] == y['k'] == 'down', f"朋友的熊咬住人:兩邊都是咬著 {y['grip']}")
F.evaluate("()=>{G.keys.s=1}"); D = []; Q = []; p0 = y['P']; GAP = "i=>{const r=CP.folk[i].r,g=r&&r.grip,b=G.bears.bears().find(b=>g&&b.ref===g.by),m=b&&b.mouth();if(!m||!r.doll)return 9;const x=r.doll.x[TownDoll.I[g.n]];return Math.hypot(x[0]-m[0],x[1]-m[1],x[2]-m[2])}"
for k in range(9):
    time.sleep(.45); x, y = two(i); D.append(dist(x['P'], y['P'])); Q.append(H.evaluate(GAP, i))
F.evaluate("()=>{delete G.keys.s}"); time.sleep(1.9); x, y = two(i); ok(dist(p0, y['P']) > 1.2 and max(D) < 1.2 and max(Q) < .3 and dist(x['P'], y['P']) < .5, f"拖著走:對方看到人被拖了 {dist(p0, y['P']):.1f} 公尺,一直掛在他看到的熊嘴上(最多差 {max(Q) * 100:.0f} 公分);兩邊的位置邊走邊差 {max(D):.2f} 公尺(網路延遲),停下來差 {dist(x['P'], y['P']):.2f} 公尺")
# 2 甩斷
for k in range(7):
    F.evaluate("()=>{U.bear.stamina=1;U.press('Mouse0')}"); time.sleep(1.4); x = F.evaluate(ST, i)
    if x['off']: break
time.sleep(.8); x, y = two(i); HELD = "()=>[...HM.limbs.bits].map(b=>[b.part,b.lv,...b.X[0]])"; m, n = F.evaluate(HELD), H.evaluate(HELD); ok(bool(x['off']) and x['off'] == y['off'] and len(m) == len(n) == 1 and m[0][:2] == n[0][:2], f"甩斷:兩邊都是 {y['off']},斷掉的部分都叼在嘴裡(差 {dist(m[0][2:], n[0][2:]) if m and n else 9:.2f} 公尺)")
F.evaluate("()=>{delete G.keys.bite}"); until(lambda: F.evaluate('()=>HM.limbs.bits.every(b=>b.calm>.6)'), 12); time.sleep(1.5); m, n = F.evaluate(HELD), H.evaluate(HELD); x, y = two(i); ok(m and n and dist(m[0][2:], n[0][2:]) < .1 and not x['grip'] and not y['grip'] and abs(x['L'] - y['L']) < .03, f"放開:掉在地上的位置差 {dist(m[0][2:], n[0][2:]):.2f} 公尺,失血量 {x['L'] * 100:.0f}% / {y['L'] * 100:.0f}%")
time.sleep(5); x, y = two(i); ok(x['k'] == y['k'] and dist(x['P'], y['P']) < .5, f"之後:兩邊都是 {y['k']},位置差 {dist(x['P'], y['P']):.2f} 公尺")
# 3 反應
for n, (kind, dz) in enumerate((('fight', 3.4), ('throw', 5.5), ('cower', 4), ('sos', 5))):
    j = L[1 + n]; bear(); put(j, dz); time.sleep(.4); H.evaluate("([i,k,by])=>{const p=CP.folk[i];CP.go(p,k,{by})}", [j, kind, F.evaluate("()=>G.seen.me()")]); time.sleep(2.6); x, y = two(j); h = F.evaluate("()=>U.bear.hp"); ok(x['k'] == y['k'] and dist(x['P'], y['P']) < .8, f"反應「{kind}」:兩邊都是 {y['k']},位置差 {dist(x['P'], y['P']):.2f} 公尺" + (f",朋友的熊扣了 {260 - h:.0f} 滴血" if kind in ('fight', 'throw') else ''))
    time.sleep(1)
# 4 騎士被打下車(跟著的人打的)
SCO = "()=>{const q=CP.riders.find(q=>q.rider&&!q.busy&&!HM.of(q)&&q.rider.seg.lane&&q.rider.v>4&&q.rider.seg.len-q.rider.s>24&&q.rider.s>10);return q?q.fi:-1}"
F.evaluate("()=>G.become('bird')"); time.sleep(1); i = until(lambda: (lambda v: v if v >= 0 else None)(F.evaluate(SCO)), 20) and F.evaluate(SCO)
F.evaluate("i=>{const q=CP.folk[i],c=q.rider;G.bird.x=c.x+9;G.bird.z=c.z;HM.person(q,{part:'chest',d:.02,h:.15,f:0,v:[2,0,2],push:[1.5,1,1.5],at:[c.x,1.2,c.z],by:G.seen.me()})}", i); time.sleep(3); x, y = two(i)
ok(not x['ride'] and not y['ride'] and x['down'] and y['down'] and dist(x['down'], y['down']) < .1 and x['k'] == y['k'] and dist(x['P'], y['P']) < .4, f"騎士被打下車:兩邊都是 {y['k']},機車倒的位置差 {dist(x['down'], y['down']) if x['down'] and y['down'] else 9:.2f} 公尺,人差 {dist(x['P'], y['P']):.2f} 公尺")
j = until(lambda: (lambda v: v if v >= 0 else None)(H.evaluate(SCO)), 20) and H.evaluate(SCO); H.evaluate("i=>{const q=CP.folk[i],c=q.rider;G.bird.x=c.x+9;G.bird.z=c.z;TOWN.people.unseat(q,{how:'jump',by:G.seen.me()})}", j); time.sleep(.8); x, y = two(j); ok(not x['ride'] and not y['ride'] and bool(x['down']) and bool(y['down']), f"騎士跳車:兩邊都下車了({x['k']}/{y['k']})")
t = until(lambda: H.evaluate(ST, i)['ride'] and H.evaluate(ST, j)['ride'], 90); time.sleep(1.5); x, y = two(i); z, w = two(j); ok(t is not None and x['ride'] and z['ride'] and not x['down'] and not z['down'], f"{t or 90:.0f} 秒後兩個騎士都牽車騎走,兩邊一樣")
CAR = "i=>{const c=CP.folk[i].mount;return[c.x,0,c.z,c.v]}"; time.sleep(3); x, y = F.evaluate(CAR, i), H.evaluate(CAR, i); ok(dist(x, y) < 2.5, f"騎走之後機車位置差 {dist(x, y):.1f} 公尺")
# 5 晚加入的人
k = until(lambda: (lambda v: v if v >= 0 else None)(H.evaluate(SCO)), 20) and H.evaluate(SCO); H.evaluate("i=>{const q=CP.folk[i],c=q.rider;G.bird.x=c.x+9;G.bird.z=c.z;HM.person(q,{part:'chest',d:.3,h:.5,f:.05,v:[2,0,2],push:[1.5,1,1.5],at:[c.x,1.2,c.z],by:G.seen.me()});HM.of(q).L=.5}", k); time.sleep(4)
z = H.evaluate(FIND, 1)[0]; H.evaluate("i=>{const p=CP.folk[i];HM.sever(p,'armR',2,[1,1,1],null)}", z)
hd = F.evaluate(FIND, 3)[2]; F.evaluate("i=>{const p=CP.folk[i];HM.sever(p,'head',2,[1,2,1],null)}", hd); time.sleep(6); x, y = two(hd); hb = "i=>HM.limbs.bits.filter(b=>b.p===i&&b.part==='head').map(b=>b.X[1])[0]"; p, q = F.evaluate(hb, hd), H.evaluate(hb, hd); DD = "i=>!!HM.of(CP.folk[i])?.dead"
ok(x['off'] == y['off'] == {'head': 2} and F.evaluate(DD, hd) and H.evaluate(DD, hd) and p and q and dist(p, q) < .4, f"頭斷了:兩邊都是當場死亡,頭滾到的位置差 {dist(p, q) if p and q else 9:.2f} 公尺")
c3 = page(br, link, 2); c3.evaluate(LOOP); until(lambda: c3.evaluate(SY)['ready'] and c3.evaluate(SY)['n'] == 2, 60); time.sleep(4); c3.evaluate(INIT); m, n = H.evaluate(HELD), c3.evaluate(HELD); x, y = H.evaluate(ST, k), c3.evaluate(ST, k); u, v = H.evaluate(ST, z), c3.evaluate(ST, z)
ok(len(m) == len(n) and all(dist(p[2:], q[2:]) < .35 for p, q in zip(sorted(m), sorted(n))) and u['off'] and u['off'] == v['off'] and c3.evaluate(ST, hd)['off'] == {'head': 2} and c3.evaluate(DD, hd), f"晚加入的人:看得到掉在地上的 {len(n)} 段手腳,那個人也是 {v['off']}"); ok(bool(y['down']) and not y['ride'] and dist(x['down'], y['down']) < .1 and x['k'] == y['k'] and dist(x['P'], y['P']) < .4, f"晚加入的人:昏倒的騎士({y['k']})和倒著的機車都在一樣的地方(差 {dist(x['P'], y['P']):.2f} 公尺)")
'''
exec(compile(_h + '\n'.join('        ' + l for l in BODY.split('\n')) + "\n        br.close()\nfinally: relay.kill(); web.kill()\nprint('全部通過' if not bad else f'{bad} 項沒過'); sys.exit(bad)\n", __file__, 'exec'))
