"""沙灘腳印的連線測試:朋友走過留下的腳印兩邊是同一批;路人的腳印跟運轉小鎮的人一樣;加入以前就有的腳印,加入後互相看得到;晚加入的人也一樣。
開房間的工具借用 tools/test_town.py 的前半段。用法同 test_town.py。"""
import pathlib
_s = (pathlib.Path(__file__).resolve().parent / 'test_town.py').read_text(encoding='utf-8'); _h = _s[:_s.index("        a.evaluate(\"()=>{window.BYTES=0;")]
BODY = r'''
until(lambda: a.evaluate(SY)['n'] and b.evaluate(SY)['n'], 40); until(lambda: a.evaluate(SY)['ready'] and b.evaluate(SY)['ready'], 20); time.sleep(2)
F, H = (b, a) if a.evaluate(SY)['boss'] else (a, b)
INIT = "async()=>{window.G=TOWN.bird;window.PR=G.prints;window.S=SIM;window.T=SIM.T;window.W=S.WATER;TOWN.people.brave.on=false;await G.bears.ready;await G.ursa.load();window.BE=async x=>{for(let i=0;i<60&&G.role!==x;i++){G.become(x);await new Promise(r=>setTimeout(r,100))}G.running=true};window.IDS=s=>[...PR[s]].map(r=>r.A*4096+r.B%4096+'|'+r.B)}"
for q in (F, H): q.evaluate(INIT)
H.evaluate("()=>{T.hour=10;T.wx=1}"); time.sleep(1)
WALK = "async([w,x])=>{await BE(w);const z=W.z0+16,y=G.town.floor(x,z,3).y;G.bird.aimYaw=Math.PI;if(w==='cat'){G.player.take(G.player.cat,[x,y,z],0)}else G.ursa.bear.place([x,y,z],0);G.keys.w=1;return[S.sand(x,z),y,G.role]}"
STOP = "()=>{for(const k in G.keys)delete G.keys[k]}"
F.evaluate(WALK, ['cat', -100]); H.evaluate(WALK, ['bear', -106]); time.sleep(7); F.evaluate(STOP); H.evaluate(STOP); time.sleep(2.5)
def match(x, y):
    x, y = set(x), set(y); return len(x), len(y), len(x & y)
n, m, k = match(F.evaluate("IDS('own')"), H.evaluate("IDS('pals')")); ok(n > 10 and k >= n * .95 and m <= n * 1.05, f"跟著的人的貓走過:他有 {n} 個腳印,運轉的人那邊有 {m} 個,{k} 個一模一樣")
n, m, k = match(H.evaluate("IDS('own')"), F.evaluate("IDS('pals')")); ok(n > 5 and k >= n * .95 and m <= n * 1.05, f"運轉的人的熊走過:他有 {n} 個,跟著的人那邊有 {m} 個,{k} 個一模一樣")
time.sleep(4); n, m, k = match(H.evaluate("IDS('folk')"), F.evaluate("IDS('folk')")); ok(n > 60 and k > n * .93 and m < n * 1.05, f"路人的腳印兩邊是同一批:{n}、{m} 個,{k} 個一樣")
# 晚加入
c = page(br, link, 2); c.evaluate(LOOP); until(lambda: c.evaluate(SY)['ready'] and c.evaluate(SY)['n'] == 2, 60); c.evaluate(INIT); until(lambda: c.evaluate("PR.pals.size") >= F.evaluate("PR.own.size") + H.evaluate("PR.own.size") - 3 and c.evaluate("PR.folk.size") > 60, 20); time.sleep(3)
x = F.evaluate("IDS('own')") + H.evaluate("IDS('own')"); n, m, k = match(x, c.evaluate("IDS('pals')")); ok(k >= n * .95, f"晚加入的人看得到之前的腳印:{k} / {n} 個"); n, m, k = match(H.evaluate("IDS('folk')"), c.evaluate("IDS('folk')")); ok(k > n * .92 and m < n * 1.06, f"晚加入的人看到的路人腳印也一樣:{k} / {n} 個")
# 自己電腦裡的存檔不會混到朋友的
r = F.evaluate("()=>{PR.store();return[PR.own.size,localStorage.getItem('town-prints').length,!!localStorage.getItem('town-prints-folk')]}"); ok(abs(r[1] - r[0] * 8 * 4 / 3) < 8, f"存檔只存自己的 {r[0]} 個,朋友的不會混進來")
ok(not F.err and not H.err and not c.err, f'沒有錯誤 {(F.err + H.err + c.err)[:3]}')
'''
exec(compile(_h + '\n'.join('        ' + l for l in BODY.split('\n')) + "\n        br.close()\nfinally: relay.kill(); web.kill()\nprint('全部通過' if not bad else f'{bad} 項沒過'); sys.exit(bad)\n", __file__, 'exec'))
