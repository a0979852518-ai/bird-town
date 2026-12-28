"""鳥大便的測試:真的按滑鼠中鍵、落在各種表面、疊在一起、黏在車和路人身上、重新整理還在、兩萬坨的效能、清除,最後兩個瀏覽器連線看對方的。
需要 playwright 和 npm 的 ws 套件(用 NODE_PATH 指到有裝 ws 的 node_modules)。"""
import pathlib, subprocess, sys, time
from playwright.sync_api import sync_playwright
ROOT = pathlib.Path(__file__).resolve().parent.parent; bad = 0
ARGS = ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--disable-features=WebRtcHideLocalIpsWithMdns']
def ok(c, m):
    global bad; bad += not c; print(('PASS  ' if c else 'FAIL  ') + m, flush=True)
SETUP = '''()=>{const G=TOWN.bird;if(!G.active)G.enter();G.running=true;document.getElementById('go').hidden=true;document.getElementById('fly').hidden=false;window.G=G;window.PT=G.poo;window.B=G.bird;let s=7;window.rnd=()=>(s=s*16807%2147483647)/2147483647;
window.STEP=(n,k={})=>{for(const q in G.keys)delete G.keys[q];Object.assign(G.keys,k);for(let i=0;i<n;i++){SIM.step(1/60);SIM.poseAll();G.update(1/60)}};
window.ONE=(p,v=[0,0,0],r=.045)=>{const n=PT.count;PT.drop(p,v,r);for(let i=0;i<900&&PT.drops.length;i++)PT.update(1/60);return PT.count>n?PT.list[PT.list.length-1]:null};
window.PERCH=()=>{const q=SIM.perches.find(p=>p.on==='電線'&&p.y<8&&Math.abs(p.x-SIM.VX[3])<16);B.held=q;B.x=q.x;B.y=B.floorY=q.y;B.z=q.z;B.v=[0,0,0];B.state='Idle'}}'''
def page(b, url, init='window.TOWN_MANUAL=1', ctx=None):
    pg = (ctx or b.new_context(viewport={'width': 1000, 'height': 620})).new_page(); pg.err = []; pg.on('pageerror', lambda e: pg.err.append(str(e))); pg.on('console', lambda m: m.type == 'error' and 'net::' not in m.text and pg.err.append(m.text))
    pg.route('**/three.min.js', lambda r: r.fulfill(path=str(ROOT / 'vendor/three.min.js'), content_type='text/javascript')); pg.route('**/fonts.g*/**', lambda r: r.abort()); pg.add_init_script(init); pg.goto(url); pg.wait_for_function('window.TOWN&&TOWN.bird', timeout=120000); pg.evaluate(SETUP); return pg
def until(f, s=20):
    t = time.time()
    while time.time() - t < s:
        if f(): return time.time() - t
        time.sleep(.1)
URL = 'file://' + str(ROOT) + '/index.html'
with sync_playwright() as p:
    b = p.chromium.launch(args=ARGS); ctx = b.new_context(viewport={'width': 1000, 'height': 620}); g = page(b, URL, ctx=ctx); mid = lambda: (g.mouse.click(480, 200, button='middle'), g.wait_for_timeout(450))
    g.evaluate('PERCH()'); mid(); n = g.evaluate('PT.drops.length'); g.evaluate('STEP(150)'); a = g.evaluate('[PT.count,PT.list[0][1]]'); ok(n == 1 and a[0] == 1 and a[1] < 1, '麻雀停在電線上按滑鼠中鍵:掉下來黏在地上')
    for _ in range(5): mid(); g.evaluate('STEP(3)')
    g.evaluate('STEP(150)'); r = g.evaluate("()=>{const L=PT.list,x=L.map(v=>v[0]),z=L.map(v=>v[2]);return[PT.count,Math.max(...x)-Math.min(...x),Math.max(...z)-Math.min(...z)]}"); ok(r[0] == 6, f'同一個位置連按,6 坨都留著,散在 {r[1] * 100:.0f} × {r[2] * 100:.0f} 公分內')
    g.evaluate("()=>{const o=SIM.statue;B.held=null;B.x=o.x-30;B.z=o.z+17;B.y=12;B.yaw=B.aimYaw=-1.57;B.aimPitch=0;B.v=[12,0,0];B.set('Fly');window.X0=B.x}"); mid(); g.evaluate('STEP(150,{w:1})'); r = g.evaluate('[PT.count,PT.list[6]&&PT.list[6][0]-X0,PT.list[6]&&PT.list[6][8]]'); ok(r[0] == 7 and r[1] > 5 and r[2] > 1.1, f'邊飛邊大便:帶著速度往前飛 {r[1]:.0f} 公尺才落地,拉長成 {r[2]:.1f} 倍')
    g.evaluate("async()=>{await G.eagle.load();G.become('eagle')}"); mid(); g.evaluate('STEP(90)'); r = g.evaluate("[PT.count,PT.list[7]&&PT.list[7][6]]"); ok(r[0] == 8 and r[1] > .1, f'老鷹也可以,大小是半徑 {r[1] * 100:.0f} 公分')
    g.evaluate("()=>TOWN.pets?.ready"); r = g.evaluate("()=>{const a=G.become('cat');return a}")
    if r: mid(); g.evaluate('STEP(60)'); ok(g.evaluate('PT.count+PT.drops.length') == 8, '橘貓按中鍵不會有反應')
    g.evaluate("G.become('bird')")
    # 各種表面
    r = g.evaluate("""()=>{const S=SIM,T=G.town,out={n:0,ok:0,air:0,wall:0,wet:0,gone:0};for(let i=0;i<900;i++){const x=S.BOX.x0+rnd()*(S.BOX.x1-S.BOX.x0),z=S.BOX.z0+rnd()*(S.BOX.z1-S.BOX.z0),a=rnd()*6.28,s=rnd()*18,v=ONE([x,30+rnd()*10,z],[Math.sin(a)*s,0,Math.cos(a)*s],rnd()<.5?.045:.15);out.n++;if(!v){out.gone++;const f=T.floor(x,z,99);continue}if(v[10])continue;const n=v.slice(3,6);if(Math.abs(n[1])<.5)out.wall++;const U=Object.create(T);U.live=T.still.filter(q=>Math.abs(q.o.x-v[0])<8&&Math.abs(q.o.z-v[2])<8);const h=U.ray([v[0]+n[0]*.3,v[1]+n[1]*.3,v[2]+n[2]*.3],n.map(q=>-q),1,false),d=h?h.t-.3:9;if(d>-.12&&d<.06)out.ok++;else{out.air++;(out.bad=out.bad||[]).push([v.map(q=>+q.toFixed(2)).join(),d.toFixed(2)])}}return out}"""); ok(r['air'] <= 4 and r['wall'] > 10, f"從空中隨機丟 {r['n']} 次:{r['ok']} 坨貼在表面上(牆上 {r['wall']} 坨),{r['gone']} 次掉進水裡化掉,懸空 {r['air']} 坨 {r.get('bad', '')}")
    r = g.evaluate("""()=>{STEP(420);const c=SIM.cars.find(c=>(c.t==='car'||c.t==='taxi')&&c.v>4)||SIM.cars[0],v=ONE([c.x,3,c.z]);const w=SIM.peds.filter(p=>p.st!=='in').find(p=>!G.town.ray([p.x,8,p.z],[0,-1,0],5.5,false)),u=w&&ONE([w.x,3.4,w.z]);const at=o=>{for(let i=0;i<200;i++)PT.draw(TOWN.cam,.2);return 0};const a=[c.x,c.z];STEP(180);return[v&&v[10]>0&&SIM.cars[v[10]-1]===c,Math.hypot(c.x-a[0],c.z-a[1]),!!u&&u[10]<0]}"""); ok(r[0] and r[1] > 3 and r[2], f'黏在車頂(車開走 {r[1]:.0f} 公尺還跟著)、黏在路人頭上')
    # 重新整理還在
    n = g.evaluate('()=>{PT.store();return[PT.count,JSON.stringify(PT.list[3].map(q=>+q.toFixed(3)))]}'); g.close(); g = page(b, URL, ctx=ctx); m = g.evaluate('[PT.count,JSON.stringify(PT.list[3].map(q=>+q.toFixed(3)))]'); ok(n == m and n[0] > 500, f'關掉網頁再打開:{n[0]} 坨都還在,位置一樣'); ok(g.evaluate('PT.riders.length') >= 2, '黏在車和人身上的也還在')
    g.evaluate("()=>{PERCH();STEP(10)}"); g.mouse.click(480, 200, button='middle'); g.evaluate('STEP(150)'); g.evaluate("()=>window.dispatchEvent(new Event('pagehide'))"); n = g.evaluate('PT.count'); ok(n == m[0] + 1, '可以繼續累加')
    # 兩萬坨
    r = g.evaluate("""()=>{const S=SIM,L=PT.list.length;for(let i=L;i<PT.MAX;i++){const near=i<L+2500,x=near?22+rnd()*20:S.BOX.x0+rnd()*(S.BOX.x1-S.BOX.x0),z=near?-140+rnd()*30:S.BOX.z0+rnd()*(S.BOX.z1-S.BOX.z0);PT.receive(new Float32Array([x,.2,z,0,1,0,rnd()<.5?.045:.15,rnd()*6,1,rnd()*3|0,0]))}
      const c=TOWN.cam,t=[];for(let i=0;i<120;i++){c.position.set(30,3,-150+i*.5);c.updateMatrixWorld();const a=performance.now();PT.draw(c,1/60);t.push(performance.now()-a)}t.sort((a,b)=>a-b);let shown=0;TOWN.scene.traverse(o=>{if(o.isInstancedMesh&&o.geometry.attributes.position.count%3===0&&o.instanceMatrix.count===420)shown+=o.count});const a=performance.now();PT.store();return[PT.list.length,t.reduce((a,b)=>a+b)/120,t[119],shown,(localStorage.getItem('town-poo')||'').length/1024]}"""); ok(r[0] > 19900 and r[1] < 1 and r[2] < 20, f"{r[0]} 坨:每格平均 {r[1]:.2f} 毫秒、最久 {r[2]:.1f},同時畫 {r[3]} 坨")
    # 清除按鈕要按兩次
    r = g.evaluate("""()=>{const G=TOWN.bird,b=document.getElementById('goP');G.pause();const a=[b.hidden,b.textContent];b.click();const m=[PT.count>0,b.textContent];b.click();return[a,m,PT.count,PT.list.length,b.hidden,localStorage.getItem('town-poo')]}"""); ok(not r[0][0] and r[1][0] and r[2] == 0 and r[3] == 0 and r[4], f'暫停畫面「{r[0][1]}」按一次會再確認「{r[1][1]}」,再按才清空'); ok(not g.err, f'沒有錯誤 {g.err[:2]}'); b.close()
    # 連線
    relay = subprocess.Popen(['node', str(ROOT / 'tools/relay.js'), '8174'], stdout=subprocess.DEVNULL); web = subprocess.Popen([sys.executable, '-m', 'http.server', '8175', '-d', str(ROOT)], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL); time.sleep(1)
    try:
        b = p.chromium.launch(args=ARGS); I = "window.TOWN_MANUAL=1;window.BIRD_NET_TEST={urls:['ws://localhost:8174']}"; a = page(b, 'http://localhost:8175/index.html', I); a.evaluate("()=>{for(let i=0;i<30;i++)ONE([20+i*.5,5,-140])}"); a.evaluate("document.getElementById('nOpen').click()"); a.wait_for_timeout(1000); c = page(b, a.input_value('#nLink'), I)
        LOOP = "()=>{TOWN.gl.render=()=>{};let last=performance.now();setInterval(()=>{const t=performance.now(),dt=Math.min(.1,(t-last)/1000);last=t;TOWN.advance(dt)},16)}"
        for q in (a, c): q.evaluate(LOOP)
        t = until(lambda: c.evaluate('PT.list.length') >= a.evaluate('PT.own().length') > 0, 25); ok(t is not None, f"朋友加入 {t or 0:.1f} 秒後,看到之前就有的 {c.evaluate('PT.list.length')} 坨")
        n = a.evaluate('PT.list.length'); c.evaluate("()=>{ONE([30,5,-120])}"); t = until(lambda: a.evaluate('PT.list.length') == n + 1, 8); ok(t is not None and c.evaluate('PT.count') == 1, '朋友新大的一坨,這邊馬上出現;各自只存自己的')
        r = a.evaluate("()=>{const n=PT.list.length;PT.receive(new Float32Array([NaN,0,0,0,1,0,.05,0,1,0,0, 1e9,0,0,0,1,0,.05,0,1,0,0, 5,1,5,0,1,0,9,0,1,0,0, 5,1,5,0,1,0,.05,0,1,0,9999]));return PT.list.length-n}"); ok(r == 0 and not a.err + c.err, f'格式不對的資料會丟掉,連線沒有錯誤 {(a.err + c.err)[:2]}'); b.close()
    finally: relay.kill(); web.kill()
sys.exit(bad)
