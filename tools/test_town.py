"""小鎮同步的測試:三個瀏覽器視窗用 WebRTC 直連,逐一比對車、行人、號誌、時間、小鎮的貓、小麻雀的位置;路人反應、抓人、抓小鳥、大便兩邊都一樣;負責運轉的人切走或離開時有人接手。
需要 playwright 和 npm 的 ws 套件(用 NODE_PATH 指到有裝 ws 的 node_modules)。"""
import json, pathlib, subprocess, sys, time
from playwright.sync_api import sync_playwright
ROOT = pathlib.Path(__file__).resolve().parent.parent; bad = 0
ARGS = ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--disable-features=WebRtcHideLocalIpsWithMdns']
def ok(c, m):
    global bad; bad += not c; print(('PASS  ' if c else 'FAIL  ') + m, flush=True)
relay = subprocess.Popen(['node', str(ROOT / 'tools/relay.js'), '8124'], stdout=subprocess.DEVNULL); web = subprocess.Popen([sys.executable, '-m', 'http.server', '8125', '-d', str(ROOT)], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL); time.sleep(1)
# 每一格都把整個小鎮的狀態記下來,用小鎮的時間當標籤
LOOP = r'''()=>{const G=TOWN.bird,S=SIM,Y=S.sync,gl=TOWN.gl;window.R0=gl.render;gl.render=()=>{};document.getElementById('goB').click();G.running=true;let last=performance.now(),k=0;window.LOG=[];window.CP=TOWN.people;window.ERR=[];const ci=console.info;console.info=(...a)=>{if(/資料/.test(a[0]))ERR.push(a.join(' '));ci(...a)};
window.SHOT=()=>({t:S.T.time*1000,h:S.T.hour,cars:S.cars.map(c=>[c.x,c.z,c.seg.si]),peds:S.peds.map(p=>[p.x,p.z,p.st==='in'?0:1,CP.kindOf(p)]),sig:S.nodes.filter(v=>v.sig).map(v=>[v.pi,v.t]),cats:TOWN.pets.list.map(c=>[c.x,c.z,c.motion.state,!!c.away,!!c.player]),birds:G.flock.list.map(b=>[b.x,b.y,b.z,b.st]),off:S.cars.reduce((a,c)=>Math.max(a,c.off?Math.hypot(c.off[0],c.off[1]):0),0)});
clearInterval(window.TICK);window.TICK=setInterval(()=>{if(window.STOP)return;const t=performance.now(),dt=Math.min(.1,(t-last)/1000);last=t;TOWN.advance(dt);if(++k%2===0){LOG.push(SHOT());if(LOG.length>90)LOG.shift()}},25)}'''
def page(b, url, i):
    pg = b.new_context(viewport={'width': 480, 'height': 300}).new_page(); pg.err = []
    pg.on('pageerror', lambda e: pg.err.append(str(e))); pg.route('**/three.min.js', lambda r: r.fulfill(path=str(ROOT / 'vendor/three.min.js'), content_type='text/javascript')); pg.route('**/fonts.g*/**', lambda r: r.abort())
    pg.add_init_script("window.TOWN_MANUAL=1;window.BIRD_NET_TEST={urls:['ws://localhost:8124']};try{localStorage.setItem('sparrow-name','%s')}catch{}" % ['小明', '阿華', '美美'][i])
    pg.goto(url); pg.wait_for_function('window.TOWN', timeout=120000); pg.evaluate('TOWN.pets.ready.then(()=>1)'); return pg
def until(f, s=20):
    t = time.time()
    while time.time() - t < s:
        if f(): return time.time() - t
        time.sleep(.1)
    return None
SY = "()=>{const y=TOWN.bird.sync;return{boss:y.boss,ready:y.ready,term:y.term,live:y.live,follow:y.follow,n:TOWN.bird.net.mates.size}}"
def compare(A, B, w=6):
    """B 每一格跟 A 在稍早的樣子比(延遲挑最合的)"""
    A.evaluate('STOP=1'); B.evaluate('STOP=1'); a, b = A.evaluate('LOG'), B.evaluate('LOG'); A.evaluate('STOP=0'); B.evaluate('STOP=0'); q = lambda L, p: (sorted(L)[min(len(L) - 1, int(len(L) * p))] if L else 0); best = res = None
    for lag in range(0, 420, 20):
        E = dict(car=[], ped=[], cat=[], bird=[]); st = dict(ped=0, sig=0, cat=0, bird=0, seg=0); n = dict(ped=0, sig=0, cat=0, bird=0, seg=0)
        for s in b[::w]:
            m = min(a, key=lambda o: abs(o['t'] - s['t'] + lag))
            if abs(m['t'] - s['t'] + lag) > 60: continue
            for x, y in zip(m['cars'], s['cars']): E['car'].append(((x[0] - y[0]) ** 2 + (x[1] - y[1]) ** 2) ** .5)
            for x, y in zip(m['peds'], s['peds']):
                n['ped'] += 1; st['ped'] += x[2] != y[2]
                if x[2] and y[2]: E['ped'].append(((x[0] - y[0]) ** 2 + (x[1] - y[1]) ** 2) ** .5)
            for x, y in zip(m['sig'], s['sig']): n['sig'] += 1; st['sig'] += x[0] != y[0]
            for x, y in zip(m['cats'], s['cats']):
                if x[3] or y[3] or x[4] or y[4]: continue
                E['cat'].append(((x[0] - y[0]) ** 2 + (x[1] - y[1]) ** 2) ** .5); n['cat'] += 1; st['cat'] += x[2] != y[2]
            for x, y in zip(m['birds'], s['birds']):
                n['bird'] += 1; st['bird'] += x[3] != y[3]
                if 'away' not in (x[3], y[3]): E['bird'].append(sum((x[k] - y[k]) ** 2 for k in range(3)) ** .5)
        if not E['car']: continue
        r = dict(lag=lag, **{k: (q(v, .5), q(v, .98), max(v or [0])) for k, v in E.items()}, **{'x' + k: st[k] / max(1, n[k]) for k in st})
        if best is None: best = {k: (r[k], lag) for k in E}; res = {k: r[k] for k in E}; res.update({k: v for k, v in r.items() if k[0] == 'x'}); L = {k: lag for k in E}
        for k in E:
            if r[k][1] < res[k][1]: res[k] = r[k]; L[k] = lag
        for k in st: res['x' + k] = min(res['x' + k], r['x' + k])
    res['lag'] = L; res['h'] = min(abs(m['h'] - o['h']) for o in b[-60::20] for m in a if abs(m['t'] - o['t']) < 60); return res
say = lambda r: f"車 {r['car'][0]:.2f}/{r['car'][1]:.2f}、人 {r['ped'][0]:.2f}/{r['ped'][1]:.2f}、貓 {r['cat'][0]:.2f}/{r['cat'][1]:.2f}、小鳥 {r['bird'][0]:.2f}/{r['bird'][1]:.2f} 公尺(中位/98%),延遲 {r['lag']}"
fits = lambda r: r['car'][0] < .5 and r['car'][1] < 2.5 and r['ped'][0] < .3 and r['ped'][1] < 1.2 and r['cat'][1] < .3 and r['bird'][1] < .6 and r['xsig'] < .02 and r['xped'] < .02 and r['h'] < .02
# 直接把貓放到某個人背上抓住(跳過去的過程在 test_people.py 測過)
GRAB = r'''([mood,rider])=>{const G=TOWN.bird,P=G.player,f=rider?CP.riders:SIM.peds;SIM.poseAll();const L=f.filter(p=>p.likes===mood&&!p.busy&&!p.kid&&!(p.shy>CP.now)&&(rider?p.rider.seg.lane:p.st==='walk'&&!p.on&&p.path.length-p.pi>4));for(const q of L){const x=rider?q.rider.x:q.x,z=rider?q.rider.z:q.z,a=rider?q.rider.a:q.a,y=rider?1.1:1.25,o=[x-Math.sin(a)*(rider?.42:.24),y,z-Math.cos(a)*(rider?.42:.24)];P.letGo();P.take(P.cat,[o[0],y-.17,o[2]],a);const g=CP.touch(o,[Math.sin(a),0,Math.cos(a)],[Math.sin(a),0,Math.cos(a)],true);if(g){P.cling(g);window.Q=g.ped;return g.ped.fi}}return -1}'''
MATE = "[...TOWN.bird.net.mates.values()][0]"
# 這個人現在的樣子:身體、兩隻手、頭、旁邊那隻貓,都換成以他站的地方為中心
BODY = r'''i=>{const p=CP.folk[i],r=p.r,m=[...TOWN.bird.net.mates.values()][0],P=TOWN.bird.player,c=[P.cat&&P.cat.player?P.cat:null,m?.isCat?m.cat.body:null].filter(Boolean).sort((a,b)=>Math.hypot(a.x-p.x,a.z-p.z)-Math.hypot(b.x-p.x,b.z-p.z))[0],x=p.x,z=p.z;if(!r)return{kind:'',st:p.st};SIM.poseAll();return{kind:r.kind,mode:r.mode,face:r.face,at:[p.x,p.z],hands:r.hands.map(h=>[h.p[0]-x,h.p[1],h.p[2]-z]),lean:[...r.x],cat:c&&[c.x-x,c.y,c.z-z],car:p.rider&&[p.rider.x-x,p.rider.z-z],t:r.t}}'''
D3 = lambda a, b: sum((x - y) ** 2 for x, y in zip(a, b)) ** .5
try:
    with sync_playwright() as p:
        br = p.chromium.launch(args=ARGS); a = page(br, 'http://localhost:8125/index.html', 0)
        a.evaluate('()=>{for(let i=0;i<900;i++)SIM.step(.05);SIM.T.hour=14}') # 兩邊的小鎮本來不一樣
        a.click('#nOpen'); a.wait_for_timeout(1000); link = a.input_value('#nLink'); a.evaluate(LOOP); a.wait_for_timeout(500); b = page(br, link, 1); b.evaluate(LOOP)
        t = until(lambda: b.evaluate(SY)['ready'] and not b.evaluate(SY)['boss'], 30); ok(t is not None and a.evaluate(SY)['boss'], '開房間的人運轉小鎮,加入的人跟著他')
        a.evaluate("()=>{window.BYTES=0;const N=TOWN.bird.net,f=N.town;N.town=(d,id)=>{BYTES+=d.byteLength;f(d,id)};window.T0=performance.now()}"); b.wait_for_timeout(9000); r = compare(a, b); ok(fits(r), '兩邊的小鎮一樣:' + say(r))
        k = a.evaluate('BYTES/(performance.now()-T0)*1000/1024'); ok(k < 25, f'同步小鎮每秒送 {k:.1f} KB 給每個朋友')
        # 大便砸到路人:兩邊同一個人、同一種反應
        a.evaluate("()=>{TOWN.bird.become('bird')}"); n = []
        for who in (b, a, b):
            i = who.evaluate(r"""()=>{const q=SIM.peds.find(p=>p.st==='walk'&&!p.busy&&!p.on);window.N0=TOWN.bird.poo.riders.length;TOWN.bird.poo.drop([q.x,2.6,q.z],[Math.sin(q.a)*q.mv,-3,Math.cos(q.a)*q.mv],.05);const d=TOWN.bird.poo.drops;d[d.length-1].p=[q.x+Math.sin(q.a)*.12,2.5,q.z+Math.cos(q.a)*.12];TOWN.bird.bird.x=q.x+3;TOWN.bird.bird.z=q.z;return q.fi}"""); a.wait_for_timeout(1500); A, B = a.evaluate(BODY, i), b.evaluate(BODY, i); n.append((A, B))
        good = [x for x in n if x[0]['kind'] == 'poo']; ok(len(good) >= 2 and all(x['mode'] == y['mode'] and y['kind'] == 'poo' and D3(x['at'], y['at']) < .15 and max(D3(u, v) for u, v in zip(x['hands'], y['hands'])) < .4 for x, y in good), f"大便砸到路人:兩邊是同一個人、同一種反應({'、'.join(x['mode'] for x, _ in good)})"); c = [q.evaluate('TOWN.bird.poo.riders.length') for q in (a, b)]; ok(c[0] == c[1] >= 2, f'身上的大便兩邊都有({c})')
        # 朋友的貓抓著路人
        for who, other, w in ((b, a, '跟著的人'), (a, b, '運轉的人')):
            who.evaluate("()=>{TOWN.bird.become('cat')}"); until(lambda: other.evaluate(f'!!{MATE}?.isCat'), 8)
            for mood, rider in (('angry', 0), ('love', 0), ('angry', 1), ('love', 1)):
                i = -1
                for _ in range(12):
                    i = who.evaluate(GRAB, [mood, rider])
                    if i >= 0: break
                    who.wait_for_timeout(700)
                who.wait_for_timeout(900); X = []
                for _ in range(5): X.append((who.evaluate(BODY, i), other.evaluate(BODY, i))); who.wait_for_timeout(120)
                X = [(x, y) for x, y in X if x['kind'] in ('shake', 'hug') and y['kind'] == 'held']; L = sorted(D3(x['cat'], y['cat']) for x, y in X); H = sorted(D3(u, v) for x, y in X for u, v in zip(x['hands'], y['hands']))
                name = {'angry': '生氣', 'love': '喜歡貓'}[mood] + ('的騎士' if rider else '的路人'); lim = .5 if mood == 'angry' else .25
                ok(len(X) >= 2 and L[len(L)//2] < lim and all(x['face'] == y['face'] or mood == 'angry' for x, y in X), f"{w}的貓抓著{name}:另一邊看到同一個人,貓的位置差 {L and round(L[len(L)//2] * 100)} 公分、手差 {H and round(H[len(H)//2] * 100)} 公分")
                who.evaluate("()=>{const P=TOWN.bird.player;if(P.mode==='hold')P.press('Space')}"); t = until(lambda: other.evaluate(BODY, i)['kind'] in ('after', 'bye', ''), 4); ok(t is not None and until(lambda: a.evaluate(BODY, i)['kind'] == b.evaluate(BODY, i)['kind'] == '', 8) is not None, f'放開後兩邊都恢復({name})')
        # 兩個人都當貓,不會拿到同一隻
        b.evaluate("()=>{TOWN.bird.become('cat')}"); b.wait_for_timeout(1500); ids = [q.evaluate("[TOWN.bird.player.cat.id,TOWN.pets.list.filter(c=>c.away).map(c=>c.id)]") for q in (a, b)]; ok(ids[0][0] != ids[1][0] and ids[0][1] == [ids[1][0]] and ids[1][1] == [ids[0][0]], f'兩個人都當貓:一個是 {ids[0][0]} 號、一個是 {ids[1][0]} 號,小鎮裡各少一隻')
        # 跟著的人抓小鳥、吃掉
        got = None
        for _ in range(16):
            z = b.evaluate(r"""()=>{const G=TOWN.bird,P=G.player,F=G.flock;for(const f of F.flocks.slice().sort(()=>Math.random()-.5)){const L=f.birds.filter(b=>b.st==='ground');if(L.length<2)continue;for(const q of L)for(let k=0;k<12;k++){const u=k*.52,x=q.x+Math.sin(u)*1.3,z=q.z+Math.cos(u)*1.3,y=F.good(x,z);if(y===null||G.town.ray([x,y+.2,z],[-Math.sin(u),0,-Math.cos(u)],1.3,false))continue;P.take(P.cat,[x,y,z],u+Math.PI);G.bird.aimYaw=-u-Math.PI;for(const k in G.keys)delete G.keys[k];P.press('Mouse2');return[q.i,q.st]}}return null}"""); got = until(lambda: b.evaluate("TOWN.bird.player.cat.prey?.i??null") is not None, 1.6)
            if got is not None: break
            b.wait_for_timeout(1200)
        i = b.evaluate("TOWN.bird.player.cat.prey?.i??-1"); b.wait_for_timeout(900); s = a.evaluate(f"[TOWN.bird.flock.list[{max(i, 0)}].st,!!{MATE}.cat.prey]"); ok(i >= 0 and s == ['held', True], f'跟著的人抓到 {i} 號小鳥,另一邊那隻也不見了,看得到在貓嘴裡'); b.evaluate("TOWN.bird.player.press('KeyE')"); ok(until(lambda: a.evaluate(f"TOWN.bird.flock.list[{max(i, 0)}].st") == 'away' and not a.evaluate(f"!!{MATE}.cat.prey"), 25) is not None, '吃完兩邊都沒了')
        # 喜歡貓的人摸朋友的貓:兩邊都看得到,貓會回血
        r = None
        for _ in range(14):
            i = b.evaluate(r"""()=>{const P=TOWN.bird.player,q=SIM.peds.find(p=>p.likes==='love'&&p.st==='walk'&&!p.busy&&!p.on&&!((p.petT||0)>CP.now));if(!q)return -1;P.take(P.cat,[q.x+Math.sin(q.a+.2)*1.3,.18,q.z+Math.cos(q.a+.2)*1.3],q.a);P.hp=50;return q.fi}"""); t = until(lambda: a.evaluate(BODY, i)['kind'] == 'pet', 2.5)
            if t is None: continue
            t = until(lambda: b.evaluate('TOWN.bird.player.hp') > 57, 6); r = b.evaluate(BODY, i)['kind']
            if t is not None: break
        ok(r == 'pet' and t is not None, '路人蹲下來摸跟著的人的貓,他的貓有回血')
        # 小鎮的貓抓跟著的人的麻雀(電腦忙的時候,運轉小鎮的可能已經換成另一個人)
        X, Z = (a, b) if a.evaluate(SY)['boss'] else (b, a); print('       運轉小鎮的是', '開房間的人' if X is a else '後來加入的人')
        Z.evaluate("()=>TOWN.bird.become('bird')"); X.evaluate("()=>TOWN.bird.become('eagle')"); w = None
        for k in range(8):
            y = Z.evaluate(r"""k=>{const G=TOWN.bird,B=G.bird,F=G.flock,f=F.flocks[k%F.flocks.length];if(B.dead||B.jaws)B.reset();const y=F.good(...f.c);B.reset();B.held=null;B.x=f.c[0];B.z=f.c[1];B.y=y+.02;B.v=[0,0,0];B.state='Idle';B.town.wait=0;window.SAID=[];if(!B.say0){B.say0=B.say;B.say=(m,n)=>{SAID.push(m);B.say0.call(B,m,n)}}return[f.c[0],y,f.c[1]]}""", k); Z.wait_for_timeout(700)
            X.evaluate(r"""([[X,Y,Z],k])=>{const W=TOWN.pets.world,L=TOWN.pets.list.filter(c=>!c.away&&!c.player),c=L[k%L.length];window.HC=c;for(const b of TOWN.bird.flock.list)if(b.st==='ground'){b.st='away';b.gone=60}for(let i=0;i<70;i++){const u=i*2.4,x=X+Math.sin(u)*1.6,z=Z+Math.cos(u)*1.6,y=TOWN.bird.flock.good(x,z);if(y===null||!W.allowed(x,z)||!W.free(x,z,y,.17))continue;Object.assign(c,{x,z,y,a:Math.atan2(X-x,Z-z),lost:false,prey:null});c.motion.force('Move');c.brain.hungry=0;c.brain.scared=0;c.brain.start('observe');if(c.brain.clear(X*.8+x*.2,Z*.8+z*.2))return}}""", [y, k])
            t = until(lambda: Z.evaluate('!!TOWN.bird.bird.jaws'), 14); w = Z.evaluate("[SAID,TOWN.bird.bird.why,TOWN.bird.bird.dead]")
            if t is not None: break
            print('      ', X.evaluate('[HC.name,HC.brain.name,HC.brain.log.slice(-4),HC.motion.state,TOWN.bird.role,TOWN.bird.net.easy().length,HC.world.prey.near(HC.x,HC.z,9).length,[...TOWN.bird.net.mates.values()].map(m=>[m.isCat,m.p.state,m.p.y-m.p.floorY,m.p.idle,m.p.dead,m.snaps[0]?.[34],Math.hypot(m.p.x-HC.x,m.p.z-HC.z)])]'), Z.evaluate('[TOWN.bird.role,TOWN.bird.running,TOWN.bird.easy(),TOWN.bird.bird.state,TOWN.bird.bird.dead,SAID]'))
        ok(t is not None and any('盯著你' in x or '撲' in x for x in w[0]) and '抓住' in w[1], f"小鎮的貓來抓跟著的人:先提醒「{(w[0] or [''])[0]}」,再「{w[1]}」"); Z.wait_for_timeout(900); g = Z.evaluate("()=>{const B=TOWN.bird.bird,c=TOWN.pets.list.find(c=>c.prey);const o=c&&Math.hypot(c.x-B.x,c.z-B.z);B.reset();return o??9}"); ok(g < .6, f'被叼在那隻貓嘴裡(離貓 {g:.2f} 公尺)')
        b.evaluate("()=>{const h=document.getElementById('hour');h.value=20;h.oninput({target:h})}"); ok(until(lambda: abs(a.evaluate('SIM.T.hour') - 20) < .2 and abs(b.evaluate('SIM.T.hour') - 20) < .2, 4) is not None, '跟著的人調時間,兩邊都變成晚上')
        # 運轉的人切到別的分頁
        HIDE = "h=>{Object.defineProperty(document,'hidden',{get:()=>h,configurable:true});document.dispatchEvent(new Event('visibilitychange'));window.STOP=h}"
        b.wait_for_timeout(2500); b.evaluate("()=>{window.JUMP=[];let L=null;window.JT=setInterval(()=>{const n=SIM.cars.map(c=>[c.x,c.z]);if(L)JUMP.push(Math.max(...n.map((q,i)=>Math.hypot(q[0]-L[i][0],q[1]-L[i][1]))));L=n},50)}"); a.evaluate(HIDE, True); t = until(lambda: b.evaluate(SY)['boss'], 6); h = b.evaluate('SIM.T.time'); b.wait_for_timeout(4000)
        s = b.evaluate("[SIM.T.time,Math.max(...JUMP),SIM.cars.filter(c=>c.v>1).length]"); ok(t is not None and s[0] > h + 2.5 and s[1] < 2.5 and s[2] > 30, f'運轉的人切走分頁:{t or 9:.1f} 秒內另一個人接手,車繼續開,沒有瞬移(一格最多動 {s[1]:.2f} 公尺)')
        a.evaluate(HIDE, False); t = until(lambda: a.evaluate(SY)['ready'] and not a.evaluate(SY)['boss'], 5); b.wait_for_timeout(8000); r = compare(b, a); ok(t is not None and fits(r), '他回來後改成跟著別人,兩邊又一樣:' + say(r))
        # 第三個人加入,運轉的人直接關掉網頁
        c = page(br, link, 2); c.evaluate(LOOP); t = until(lambda: c.evaluate(SY)['ready'] and not c.evaluate(SY)['boss'] and c.evaluate(SY)['n'] == 2, 40); c.wait_for_timeout(8000); r = compare(b, c); ok(t is not None and fits(r), '第三個人加入,看到的也一樣:' + say(r)); eb = b.err + b.evaluate('ERR'); b.close()
        t = until(lambda: sorted([a.evaluate(SY)['boss'], c.evaluate(SY)['boss']]) == [False, True], 40); a.wait_for_timeout(9000); boss = a if a.evaluate(SY)['boss'] else c; r = compare(boss, c if boss is a else a); ok(t is not None and fits(r), f'運轉的人關掉網頁,{t or 0:.1f} 秒後有人接手,剩下的兩個人還是一樣:' + say(r))
        n = a.evaluate(r"""()=>{const N=TOWN.bird.net,k=[...N.mates.keys()][0];let e=0;const T=N.test;for(const d of[new ArrayBuffer(3),new Uint8Array(500).fill(255),new Uint8Array(200),'x',null,{},new Float32Array(300).fill(NaN)])try{T.onTown(d,k)}catch{e++}for(const d of[null,1,{e:'go',i:3,k:'poo'},{e:'go',i:1e9,k:'pet',o:{}},{e:'go',i:2,k:'shake',o:{}},{e:'go',i:2,k:'photo',o:{at:[1,NaN,2]}},{e:'look',at:{p:1},L:[[1,'x',{}]]},{e:'nab',c:99},{e:'snatch',b:-1},{e:'hour',h:NaN}])try{T.onAct(d,k)}catch{e++}for(let i=0;i<30;i++)TOWN.advance(.016);return e}"""); ok(n == 0, '亂給的資料會被丟掉,不會出錯')
        a.evaluate('TOWN.bird.net.close()'); a.wait_for_timeout(1500); s = a.evaluate(SY); ok(s['boss'] and not s['follow'], '離開房間後自己運轉自己的小鎮'); er = [x for q in (a, c) for x in q.err + q.evaluate("ERR.filter(x=>!/數字|bounds|車|人|路|號誌|地點|小鳥|貓/.test(x))")] + eb; ok(not er, f'沒有錯誤 {er[:3]}'); br.close()
finally: relay.kill(); web.kill()
print('全部通過' if not bad else f'{bad} 項沒過'); sys.exit(bad)
