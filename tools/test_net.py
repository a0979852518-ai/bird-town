"""連線測試:用本機的配對伺服器(tools/relay.js),讓 5 個瀏覽器視窗真的用 WebRTC 直連,檢查同步、互撞、死亡、暫停、滿員、離開。
需要 playwright 和 npm 的 ws 套件(用 NODE_PATH 指到有裝 ws 的 node_modules)。"""
import bisect, json, math, os, pathlib, subprocess, sys, time
from playwright.sync_api import sync_playwright
ROOT = pathlib.Path(__file__).resolve().parent.parent
ARGS = ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--disable-features=WebRtcHideLocalIpsWithMdns']
NAMES = ['小明', '阿華', '美美', '大雄', '第五人']; bad = 0
def ok(c, m):
    global bad; bad += not c; print(('PASS  ' if c else 'FAIL  ') + m)
LOOP = '''()=>{const G=TOWN.bird,S=SIM,gl=TOWN.gl;gl.render=()=>{};document.getElementById('goB').click();G.running=true;let last=performance.now();window.__hist=[];window.__mine=[];
setInterval(()=>{const t=performance.now(),dt=Math.min(.1,(t-last)/1000),T=performance.timeOrigin+t;last=t;S.step(dt);TOWN.render(dt);const m=[...G.net.mates.values()][0];if(m&&m.seen)__hist.push([T,m.p.x,m.p.y,m.p.z]);if(__hist.length>400)__hist.shift();__mine.push([T,G.bird.x,G.bird.y,G.bird.z]);if(__mine.length>400)__mine.shift()},16)}'''
PUT = '''(o)=>{const b=TOWN.bird.bird;b.reset();b.held=null;b.x=o.x;b.y=o.y;b.z=o.z;b.yaw=b.aimYaw=o.yaw||0;b.aimPitch=o.pit||0;const v=o.v||0;b.v=[-Math.sin(b.yaw)*v,0,Math.cos(b.yaw)*v];b.speed=v;b.state=v||o.fly?'Fly':'Idle';b.phase=v?[0,0]:[-1,-1];b.town.wait=0;for(const k in TOWN.bird.keys)delete TOWN.bird.keys[k];Object.assign(TOWN.bird.keys,o.k||{});TOWN.bird.snap()}'''
ST = '''()=>{const G=TOWN.bird,b=G.bird;return {me:b.state,hp:Math.round(b.hp),why:b.why,crash:b.crashes,mates:[...G.net.mates.values()].map(m=>({n:m.name,s:m.p.state,hp:Math.round(m.p.life*60),dead:m.p.dead,idle:m.p.idle,rag:!!m.p.rag}))}}'''
relay = subprocess.Popen(['node', str(ROOT / 'tools/relay.js'), '8124'], stdout=subprocess.DEVNULL); web = subprocess.Popen([sys.executable, '-m', 'http.server', '8125', '-d', str(ROOT)], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL); time.sleep(1)
def page(b, url, i):
    pg = b.new_context(viewport={'width': 640, 'height': 400}).new_page(); pg.err = []
    pg.on('pageerror', lambda e: pg.err.append(str(e))); pg.route('**/three.min.js', lambda r: r.fulfill(path=str(ROOT / 'vendor/three.min.js'), content_type='text/javascript')); pg.route('**/fonts.g*/**', lambda r: r.abort())
    pg.add_init_script("window.TOWN_MANUAL=1;window.BIRD_NET_TEST={urls:['ws://localhost:8124']};try{localStorage.setItem('sparrow-name','%s')}catch{}" % NAMES[i])
    pg.goto(url); pg.wait_for_function('window.TOWN', timeout=120000); return pg
def until(f, s=20):
    t = time.time()
    while time.time() - t < s:
        if f(): return time.time() - t
        time.sleep(.1)
    return None
try:
    with sync_playwright() as p:
        br = p.chromium.launch(args=ARGS); a = page(br, 'http://localhost:8125/index.html', 0); a.click('#nOpen'); a.wait_for_timeout(1200); link = a.input_value('#nLink'); b = page(br, link, 1)
        t = until(lambda: a.evaluate(ST)['mates'] and b.evaluate(ST)['mates']); ok(t is not None, f'開連結後 {t or 0:.1f} 秒互相看到')
        for q in (a, b): q.evaluate(LOOP)
        a.evaluate(PUT, dict(x=22, y=30, z=-140, v=10, k={'w': 1})); b.evaluate(PUT, dict(x=60, y=30, z=-140, v=10, k={'w': 1})); a.wait_for_timeout(1200); a.evaluate('()=>{TOWN.bird.keys.shift=1;TOWN.bird.bird.aimYaw+=.7}'); a.wait_for_timeout(2600)
        mine, rem = a.evaluate('__mine'), b.evaluate('__hist'); ts = [m[0] for m in mine]; best = (9,)
        for lag in range(40, 300, 5):
            e = []
            for h in rem[-120:]:
                i = bisect.bisect(ts, h[0] - lag)
                if 0 < i < len(mine): u = (h[0] - lag - ts[i-1]) / max(1, ts[i] - ts[i-1]); e.append(math.dist(h[1:4], [mine[i-1][k] + (mine[i][k] - mine[i-1][k]) * u for k in (1, 2, 3)]))
            if e: e.sort(); best = min(best, (e[len(e)//2], e[int(len(e) * .95)], lag))
        v = sorted(math.dist(rem[i][1:4], rem[i-1][1:4]) / max(1, rem[i][0] - rem[i-1][0]) * 1000 for i in range(len(rem) - 100, len(rem)))
        ok(best[0] < .1 and best[1] < .4, f'朋友加速飛行時,畫面延遲 {best[2]} 毫秒,位置誤差中位 {best[0]*100:.1f} 公分,95% 在 {best[1]*100:.1f} 公分內,畫面上速度 {v[5]*3.6:.0f}~{v[-6]*3.6:.0f} km/h')
        a.evaluate(PUT, dict(x=22, y=30, z=-20, v=12, k={'w': 1})); b.evaluate(PUT, dict(x=22, y=30, z=22, v=12, yaw=3.14159, k={'w': 1})); hit = until(lambda: a.evaluate(ST)['crash'] and b.evaluate(ST)['crash'], 6); A, B = a.evaluate(ST), b.evaluate(ST)
        ok(hit is not None and A['hp'] < 60 and B['hp'] < 60 and '相撞' in A['why'] + B['why'], f"對飛相撞,兩邊都翻滾扣血:{A['why']} 血量 {A['hp']};{B['why']} 血量 {B['hp']}")
        a.wait_for_timeout(300); ok(any(m['rag'] for m in a.evaluate(ST)['mates']), '看得到朋友的骨架彎折')
        a.evaluate(PUT, dict(x=22, y=20, z=0, fly=1, k={'s': 1})); b.evaluate(PUT, dict(x=22, y=20, z=-16, v=20, k={'w': 1, 'shift': 1})); until(lambda: a.evaluate(ST)['crash'], 4); A = a.evaluate(ST); ok(A['crash'] > 0 and A['hp'] < 58, f"停在空中被朋友高速撞上,血量剩 {A['hp']}")
        a.wait_for_timeout(3500); b.evaluate("()=>TOWN.bird.bird.hurt(500,'撞上牆')"); ok(until(lambda: a.evaluate(ST)['mates'][0]['dead'], 5) is not None, '朋友死亡,這邊看得到')
        # 朋友的貓抓到這隻麻雀
        until(lambda: a.evaluate("!!TOWN.bird.player&&TOWN.bird.become('cat')"), 60); at = b.evaluate("()=>{const f=TOWN.bird.flock,c=f.flocks[0].c;return[c[0],f.good(...c),c[1]]}"); got = None
        for k in range(5):
            b.evaluate(PUT, dict(x=at[0], y=at[1] + .02, z=at[2])); b.wait_for_timeout(700); a.evaluate("([x,y,z])=>{const G=TOWN.bird,P=G.player;for(const k in G.keys)delete G.keys[k];P.take(P.cat,[x,y,z+1.15],Math.PI);G.bird.aimYaw=-Math.PI;P.snap()}", at); a.wait_for_timeout(500); a.evaluate("()=>TOWN.bird.player.press('Mouse2')"); got = until(lambda: b.evaluate('!!TOWN.bird.bird.jaws'), 2.5)
            if got is not None: break
        b.wait_for_timeout(1200); B = b.evaluate(ST); m = a.evaluate("()=>{const m=[...TOWN.bird.net.mates.values()][0],P=TOWN.bird.player;const r=[m.p.dead,Math.hypot(m.p.x-P.p[0],m.p.z-P.p[2]),m.fig.body.visible,!!P.cat.prey];P.press('KeyE');return r}"); ok(got is not None and '抓住' in B['why'] and m[0] and m[1] < .6 and not m[2] and m[3] and until(lambda: a.evaluate("()=>!TOWN.bird.player.cat.prey"), 25) is not None, f"朋友的貓撲到這隻麻雀:「{B['why']}」,兩邊都看到在貓的嘴邊(離貓 {m[1]:.2f} 公尺),按 E 可以吃掉 {m}"); a.evaluate("()=>TOWN.bird.become('bird')")
        b.evaluate('()=>{for(const k in TOWN.bird.keys)delete TOWN.bird.keys[k];TOWN.bird.pause()}'); ok(until(lambda: a.evaluate(ST)['mates'][0]['idle'], 5) is not None, '朋友暫停,這邊顯示暫停中')
        n = a.evaluate('''()=>{const N=TOWN.bird.net,k=[...N.mates.keys()][0],m=N.mates.get(k),x=m.p.x;let e=0;for(const d of [new ArrayBuffer(3),new Float32Array(34).fill(NaN),new Float32Array(9),'x',null])try{N.test.onState(d,k)}catch{e++}for(const d of [null,{n:[1,2]},{n:[0,1,0],v:NaN},{n:['a',0,0],v:5}])try{N.test.onHit(d,k)}catch{e++}return e}'''); ok(n == 0, '亂給的封包會被丟掉,不會出錯')
        rest = [page(br, link, i) for i in (2, 3)]; t = until(lambda: all(len(q.evaluate(ST)['mates']) == 3 for q in [a, b, *rest]), 30); ok(t is not None, f'四個人互相都看得到({t or 0:.1f} 秒)')
        e = page(br, link, 4); e.wait_for_timeout(6000); s = e.evaluate('[TOWN.bird.net.mates.size,TOWN.bird.net.status]'); ok(s[0] == 0 and '滿' in s[1] and len(a.evaluate(ST)['mates']) == 3, f'第五個人進不來:{s[1]}')
        b.evaluate('()=>TOWN.bird.net.close()'); ok(until(lambda: len(a.evaluate(ST)['mates']) == 2, 10) is not None, '離開房間後,朋友從畫面消失')
        rest[0].close(); t = until(lambda: len(a.evaluate(ST)['mates']) == 1, 40); ok(t is not None, f'直接關掉網頁,{t or 0:.1f} 秒後消失')
        errs = [x for q in [a, b, rest[1], e] for x in q.err]; ok(not errs, f'沒有錯誤 {errs[:3]}'); br.close()
finally: relay.kill(); web.kill()
sys.exit(bad)
