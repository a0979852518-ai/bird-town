"""語音測試:用合成的人聲當假麥克風,讓兩三個瀏覽器真的用 WebRTC 通話,量收到的聲音有沒有變尖、左右對不對、遠近大小、隔著房子會不會變悶。
需要 numpy、playwright 和 npm 的 ws 套件(用 NODE_PATH 指到有裝 ws 的 node_modules)。可以在後面加一個 wav 檔當作說話聲。"""
import base64, pathlib, subprocess, sys, tempfile, time, wave
import numpy as np
from playwright.sync_api import sync_playwright
ROOT = pathlib.Path(__file__).resolve().parent.parent; bad = 0; SR = 48000; TMP = pathlib.Path(tempfile.mkdtemp())
def ok(c, m):
    global bad; bad += not c; print(('PASS  ' if c else 'FAIL  ') + m, flush=True)
def speech(path, f0):  # 聲帶脈衝 + 口腔共鳴,每 0.35 秒換一個母音
    out = []
    for k, F in enumerate([(730, 1090, 2440), (270, 2290, 3010), (570, 840, 2410), (530, 1840, 2480)] * 3):
        n = int(SR * .35); t = np.arange(n) / SR; f = f0 * (1.12 - .25 * t / .35); ph = np.cumsum(f) / SR; x = np.diff(np.floor(ph), prepend=0)
        for q in F:
            r = np.exp(-np.pi * 90 / SR); y = np.zeros(n); a, b = 2 * r * np.cos(2 * np.pi * q / SR), -r * r
            for i in range(n): y[i] = x[i] + a * y[i-1] + b * y[i-2] if i > 1 else x[i]
            x = y / np.abs(y).max()
        out.append(x * np.clip(np.minimum(t / .03, (.35 - t) / .12), 0, 1) * .5)
    d = (np.concatenate(out) * 32767).astype('<i2')
    with wave.open(str(path), 'wb') as w: w.setparams((1, 2, SR, 0, 'NONE', 'NONE')); w.writeframes(d.tobytes())
speech(TMP / 'low.wav', 120); speech(TMP / 'high.wav', 210)
if len(sys.argv) > 1: (TMP / 'low.wav').write_bytes(pathlib.Path(sys.argv[1]).read_bytes())
ARGS = ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--disable-features=WebRtcHideLocalIpsWithMdns', '--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream', '--autoplay-policy=no-user-gesture-required']
LOOP = '''()=>{const G=TOWN.bird;TOWN.gl.render=()=>{};document.getElementById('goB').click();G.running=true;let last=performance.now();setInterval(()=>{const t=performance.now(),dt=Math.min(.1,(t-last)/1000);last=t;SIM.step(dt);TOWN.render(dt)},16)}'''
PUT = '''(o)=>{const b=TOWN.bird.bird;b.reset();b.held=null;b.x=o.x;b.y=o.y;b.z=o.z;b.yaw=b.aimYaw=o.yaw||0;b.aimPitch=0;const v=o.v||0;b.v=[-Math.sin(b.yaw)*v,0,Math.cos(b.yaw)*v];b.speed=v;b.state=o.fly?'Fly':'Idle';b.phase=o.fly?[0,0]:[-1,-1];b.town.wait=0;for(const k in TOWN.bird.keys)delete TOWN.bird.keys[k];Object.assign(TOWN.bird.keys,o.k||{});TOWN.bird.snap()}'''
REC = '''(ms)=>new Promise(done=>{const {c,bus}=TOWN.bird.net.voice.kit,s=c.createScriptProcessor(4096,2,2),L=[],R=[],z=c.createGain();z.gain.value=0;s.onaudioprocess=e=>{L.push(e.inputBuffer.getChannelData(0).slice());R.push(e.inputBuffer.getChannelData(1).slice())};bus.connect(s);s.connect(z);z.connect(c.destination);
setTimeout(()=>{bus.disconnect(s);s.disconnect();const n=L.length*4096,o=new Float32Array(n*2);L.forEach((a,i)=>o.set(a,i*4096));R.forEach((a,i)=>o.set(a,n+i*4096));const u=new Uint8Array(o.buffer);let t='';for(let i=0;i<u.length;i+=32768)t+=String.fromCharCode(...u.subarray(i,i+32768));done([c.sampleRate,btoa(t)])},ms)})'''
def rec(pg, ms=1700):
    sr, d = pg.evaluate(REC, ms); a = np.frombuffer(base64.b64decode(d), '<f4').reshape(2, -1); return sr, a
rms = lambda x: float(np.sqrt((x ** 2).mean()) + 1e-9); dB = lambda x: 20 * np.log10(x)
def pitch(x, sr):
    out = []
    for i in range(0, len(x) - 2048, 1024):
        s = x[i:i+2048] * np.hanning(2048)
        if rms(s) < rms(x) * .5: continue
        a = np.fft.irfft(np.abs(np.fft.rfft(s, 8192)) ** 2); k0, k1 = int(sr / 900), int(sr / 90); k = k0 + a[k0:k1].argmax(); out.append(sr / k)
    return float(np.median(out)) if out else 0
def bright(x, sr): X = np.abs(np.fft.rfft(x)) ** 2; f = np.fft.rfftfreq(len(x), 1 / sr); return float((X * f).sum() / X.sum())
def until(f, s=20):
    t = time.time()
    while time.time() - t < s:
        if f(): return time.time() - t
        time.sleep(.1)
relay = subprocess.Popen(['node', str(ROOT / 'tools/relay.js'), '8134'], stdout=subprocess.DEVNULL); web = subprocess.Popen([sys.executable, '-m', 'http.server', '8135', '-d', str(ROOT)], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL); time.sleep(1)
def page(b, url, n):
    pg = b.new_context(viewport={'width': 640, 'height': 400}, permissions=['microphone']).new_page(); pg.err = []; pg.on('pageerror', lambda e: pg.err.append(str(e))); pg.on('console', lambda m: m.type == 'error' and '語音' in m.text and pg.err.append(m.text))
    pg.route('**/three.min.js', lambda r: r.fulfill(path=str(ROOT / 'vendor/three.min.js'), content_type='text/javascript')); pg.route('**/fonts.g*/**', lambda r: r.abort())
    pg.add_init_script("window.TOWN_MANUAL=1;window.BIRD_NET_TEST={urls:['ws://localhost:8134']};try{localStorage.setItem('sparrow-name','%s')}catch{}" % n); pg.goto(url); pg.wait_for_function('window.TOWN', timeout=120000); return pg
LINE = '()=>{const N=TOWN.bird.net,k=[...N.mates.keys()][0],l=N.voice.lines.get(k);return l&&l.n?{level:l.level,mouth:l.mouth,talk:l.talk,vol:l.vol,wall:l.wall,d:l.d,speed:l.n.w.parameters.get("speed").value}:null}'
try:
    with sync_playwright() as p:
        A = p.chromium.launch(args=ARGS + [f"--use-file-for-fake-audio-capture={TMP/'high.wav'}"]); B = p.chromium.launch(args=ARGS + [f"--use-file-for-fake-audio-capture={TMP/'low.wav'}"])
        a = page(A, 'http://localhost:8135/index.html', '小明'); a.click('#nOpen'); a.wait_for_timeout(1000); link = a.input_value('#nLink'); b = page(B, link, '阿華')
        until(lambda: a.evaluate('TOWN.bird.net.mates.size') and b.evaluate('TOWN.bird.net.mates.size')); [q.evaluate(LOOP) for q in (a, b)]; X, Y, Z = 22, 34, 0
        a.evaluate(PUT, dict(x=X, y=Y, z=Z, fly=1, k={'s': 1})); at = lambda dx, dz, **k: b.evaluate(PUT, dict(x=X + dx, y=Y, z=Z + dz, fly=1, k={'s': 1}, **k)); at(-3, 0)
        ok(a.evaluate('TOWN.bird.net.voice.lines.size') == 0, '沒開麥時不會送出聲音'); b.evaluate('TOWN.bird.mic()'); t = until(lambda: (a.evaluate(LINE) or {}).get('level', 0) > .02); ok(t is not None, f'阿華開麥後 {t or 0:.1f} 秒,小明聽到聲音')
        a.wait_for_timeout(1500); ln = a.evaluate(LINE); m = max(a.evaluate(LINE)['mouth'] for _ in range(12) if not a.wait_for_timeout(60)); ok(m > .2, f'朋友的鳥喙跟著聲音張開({m:.2f}),名字標記說話中:{a.evaluate("document.querySelector(`#mates p`).className")}')
        # yaw=0 時面向 +z,鏡頭右邊是 -x
        side = {}
        for n, dx in (('右', -3), ('左', 3)): at(dx, 0); a.wait_for_timeout(700); sr, w = rec(a); side[n] = dB(rms(w[1]) / rms(w[0]))
        f = pitch(w.mean(0), sr); ok(side['右'] > 4 and side['左'] < -4, f"方向:在右邊時右耳大 {side['右']:.0f} dB,在左邊時左耳大 {-side['左']:.0f} dB")
        if len(sys.argv) < 2: ok(230 < f < 330, f'音高從約 120 Hz 變成 {f:.0f} Hz(時間沒有變慢或變快)')
        V = []
        for d in (2, 10, 30, 100): at(0, d); a.wait_for_timeout(700); sr, w = rec(a); V.append(dB(rms(w)))
        ok(all(V[i] - V[i+1] > 2 for i in range(3)), '遠近:2／10／30／100 公尺的音量差 ' + '／'.join(f'{v-V[0]:.0f}' for v in V) + f' dB(2 公尺時 {V[0]:.0f} dBFS)')
        # 找一棟房子,兩隻鳥隔著房子
        spot = a.evaluate('''()=>{const T=TOWN.bird.town,hit=(x,y,z,dx,dz,L)=>T.ray([x,y,z],[dx,0,dz],L,false);for(let x=-60;x<120;x+=3)for(let z=-60;z<60;z+=3){const y=4;if(T.contact(x,y,z,1.2)||T.contact(x+24,y,z,1.2))continue;const p=hit(x,y,z,1,0,24),q=hit(x+24,y,z,-1,0,24);if(p&&q&&p.t+q.t<18&&p.t>3&&q.t>3)return[x,y,z]}}'''); x, y, z = spot
        a.evaluate(PUT, dict(x=x, y=y, z=z, fly=1, k={'s': 1})); b.evaluate(PUT, dict(x=x + 24, y=y, z=z, fly=1, k={'s': 1})); a.wait_for_timeout(1200); l1 = a.evaluate(LINE); sr, w1 = rec(a, 4300)
        a.evaluate(PUT, dict(x=X, y=Y, z=Z, fly=1, k={'s': 1})); at(24, 0); a.wait_for_timeout(1200); l2 = a.evaluate(LINE); sr, w2 = rec(a, 4300); ok(l1['wall'] and not l2['wall'] and dB(rms(w2) / rms(w1)) > 3 and bright(w1.mean(0), sr) < bright(w2.mean(0), sr), f"隔著房子:同樣 24 公尺,小聲 {dB(rms(w2)/rms(w1)):.0f} dB,聲音重心 {bright(w2.mean(0),sr):.0f} → {bright(w1.mean(0),sr):.0f} Hz")
        at(4, -45, v=26); b.evaluate("()=>{const k=TOWN.bird.keys;delete k.s;k.w=k.shift=1}"); sp = []; 
        for _ in range(45): l = a.evaluate(LINE); sp.append(l['speed']); a.wait_for_timeout(70)
        ok(max(sp) > 1.05 and min(sp) < .96, f'高速飛過身邊:靠近時音調 ×{max(sp):.2f},飛過後 ×{min(sp):.2f}')
        at(-3, 0); g = a.evaluate("()=>{TOWN.bird.sound.toggle();return TOWN.bird.sound.on}"); a.wait_for_timeout(900); sr, w = rec(a); ok(not g and rms(w) > .01 and a.evaluate('TOWN.bird.sound.out.gain.value') < .02, '按 N 關掉遊戲音效後,還是聽得到朋友'); a.evaluate('TOWN.bird.sound.toggle()')
        b.evaluate('TOWN.bird.pause()'); a.wait_for_timeout(600); sr, w = rec(a); ok(rms(w) > .01 and '關麥' in b.inner_text('#nMic'), '朋友按 Esc 暫停時,還是能說話')
        a.evaluate('TOWN.bird.mic()'); t = until(lambda: (b.evaluate(LINE) or {}).get('level', 0) > .02); ok(t is not None, f'兩邊同時開麥,互相都聽得到({t or 0:.1f} 秒)')
        for i in range(3):
            b.evaluate('TOWN.bird.mic()'); u = until(lambda: a.evaluate('TOWN.bird.net.voice.lines.size') == 0 and '沒開麥' in a.evaluate("getComputedStyle(document.querySelector('#mates .off span')||document.body,'::after').content"), 8); b.evaluate('TOWN.bird.mic()'); t = until(lambda: (a.evaluate(LINE) or {}).get('level', 0) > .02, 8)
        ok(u is not None and t is not None, '關麥、再開麥,重複三次都正常'); c = page(A, link, '美美'); c.evaluate(LOOP); t = until(lambda: c.evaluate('[...TOWN.bird.net.voice.lines.values()].filter(l=>l.level>.01).length') == 2, 30); ok(t is not None, '後來才加入的人,也聽得到已經開麥的兩個人')
        ms = a.evaluate('''()=>{const V=TOWN.bird.net.voice,M=TOWN.bird.net.mates,t=performance.now();for(let i=0;i<2000;i++)V.update(.0005,M);return (performance.now()-t)/2000}'''); ok(ms < .6, f'每一格花 {ms:.3f} 毫秒處理語音')
        s = c.evaluate('''async()=>{const L=[];await TOWN.bird.mic();const V=TOWN.bird.net.voice;let pk=0;const an=V.kit.c.createAnalyser(),d=new Float32Array(2048);await V.test(TOWN.bird.mouth.stream,t=>L.push(t));return L}'''); ok(len(s) == 5 and s[-1] == '', f'試聽流程:{"／".join(s[:4])}')
        b.evaluate('TOWN.bird.net.close()'); ok(until(lambda: a.evaluate('TOWN.bird.net.voice.lines.size') == 1 and b.evaluate('TOWN.bird.net.voice.lines.size') == 0, 8) is not None, '阿華離開房間後,兩邊都聽不到對方,美美的聲音還在')
        errs = [x for q in (a, b, c) for x in q.err]; ok(not errs, f'沒有錯誤 {errs[:3]}'); A.close(); B.close()
finally: relay.kill(); web.kill()
sys.exit(bad)
