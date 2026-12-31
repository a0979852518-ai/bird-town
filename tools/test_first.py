"""第一人稱的測試:麻雀、橘貓、老鷹、棕熊。
貼牆轉頭看不到牆裡面、看不到自己頭的裡面、按 S 是倒退走、出手看得到爪子、按 V 滑順、滑鼠不延遲、影子完整、換角色會還原。
需要 playwright、pillow。用法:python3 tools/test_first.py"""
import base64, io, pathlib, sys
from PIL import Image, ImageChops
from playwright.sync_api import sync_playwright
ROOT = pathlib.Path(__file__).resolve().parent.parent; bad = 0
ARGS = ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist']
def ok(c, m):
    global bad; bad += not c; print(('PASS  ' if c else 'FAIL  ') + m, flush=True)
INIT = r"""async()=>{const G=window.G=TOWN.bird,gl=TOWN.gl;window.S=SIM;window.T=G.town;window.cam=TOWN.cam;window.HM=G.harm;await TOWN.pets.ready;await G.bears.ready;await G.ursa.load();await G.eagle.load();if(!G.active)G.enter();S.T.hour=10;for(const id of['go','fly'])document.getElementById(id).hidden=true;G.running=true;G.bears.wild.forEach(w=>w.settle(300,300));
window.LOG=[];const R=gl.render;window.GO=(t,k={},f,dt=1/60)=>{const n=Math.round(t/dt);for(const q in G.keys)delete G.keys[q];Object.assign(G.keys,k);for(let i=0;i<n;i++){f&&f(i*dt);gl.render=()=>{};TOWN.advance(dt);gl.render=R;const e=cam.position,d=new THREE.Vector3(0,0,-1).applyQuaternion(cam.quaternion),h=Math.tan(cam.fov*Math.PI/360),r=cam.near*Math.hypot(1,h,h*cam.aspect),c=T.contact(e.x,e.y,e.z,r,false);LOG.push({e:[e.x,e.y,e.z],d:[d.x,d.y,d.z],c:c?1:0,b:T.buried(e.x,e.y,e.z)?1:0,fl:e.y-T.floor(e.x,e.z,e.y+.3).y<r?1:0,n:cam.near})}};
window.RPT=()=>{const L=LOG;LOG=[];let j=0,a=0,s=0;for(let i=2;i<L.length;i++){const D=(k,q)=>L[k][q].map((v,m)=>v-L[k-1][q][m]),x=D(i,'e'),y=D(i-1,'e');j=Math.max(j,Math.hypot(...x.map((v,m)=>v-y[m])));s=Math.max(s,Math.hypot(...x))}return{n:L.length,clip:L.filter(l=>l.c||l.b||l.fl).length,jerk:j,step:s,near:[Math.min(...L.map(l=>l.n)),Math.max(...L.map(l=>l.n))],nan:L.some(l=>!l.e.concat(l.d).every(Number.isFinite))}};
window.BE=r=>{let n=0;while(G.role!==r&&n++<90){G.become(r);GO(.05)}G.running=true;window.P=r==='cat'?G.player:r==='eagle'?G.eagle:r==='bear'?G.ursa:G.bird;window.B=G.ursa.bear};
window.V1=on=>{const now=G.role==='bird'?G.F.on:P.fp;if(now!==on)dispatchEvent(new KeyboardEvent('keydown',{code:'KeyV',bubbles:true}))};
window.SET=(p,a)=>{const r=G.role;for(const c of G.town.pets||[])if(!c.player&&Math.hypot(c.x-p[0],c.z-p[2])<3){c.x+=8;c.z+=1} // 換角色後留在原地的貓,別踩在牠身上
G.bird.aimYaw=-a;G.bird.aimPitch=0;if(r==='bird'){const K=G.bird;K.reset();K.held=null;K.x=p[0];K.z=p[2];K.y=p[1]+.01;K.v=[0,0,0];K.yaw=-a;K.state='Idle'}else if(r==='cat'){P.hp=100;P.take(P.cat,p,a);P.cool=9}else if(r==='eagle'){P.hp=100;P.take(p,a)}else{B.place(p,a);B.hp=260;B.stamina=1;B.blown=false}};
window.AT=()=>{const r=G.role;return r==='bird'?[G.bird.x,G.bird.y,G.bird.z]:r==='bear'?[...B.p]:[...P.p]};window.FACE=()=>G.role==='bear'?B.a:G.role==='bird'?-G.bird.yaw:P.a;window.BODY=()=>G.role==='cat'?P.cat.group:G.role==='eagle'?P.group:B.group;
window.WALL=r=>{for(const[x0,z0]of[[-91.6,60],[0,6],[30,30],[-40,-40],[60,-20],[-60,20]])for(let i=0;i<24;i++){const a=i*.2618,h=T.ray([x0,.8,z0],[Math.sin(a),0,Math.cos(a)],40,false);if(!h||Math.abs(h.n[1])>.05||h.who)continue;const p=[h.p[0]+h.n[0]*r,0,h.p[2]+h.n[2]*r],f=T.floor(p[0],p[2],2);if(f.water||f.y>.6||f.n[1]<.95)continue;const t=[h.n[2],0,-h.n[0]];let k=true;for(const s of[-1.2,1.2]){const q=T.ray([p[0]+t[0]*s,.9,p[2]+t[2]*s],h.n.map(v=>-v),r+.4,false);if(!q||Math.abs(q.t-r)>.05)k=false}if(!k||T.contact(p[0],f.y+1,p[2],Math.min(.8,r*.8),false))continue;return{p:[p[0],f.y,p[2]],a:Math.atan2(-h.n[0],-h.n[2])}}};
window.PIC=()=>{gl.autoClear=true;gl.render(TOWN.scene,cam);G.post();return gl.domElement.toDataURL('image/png')};window.O=[-91.6,.24,60];
window.EMPTY=()=>{for(const p of S.peds)if(p.st!=='in'&&Math.hypot(p.x-O[0],p.z-O[2])<34){if(p.on)p.on.peds--;p.on=null;p.st='in';p.dwell=1e9}}}"""
NAME = {'bird': '麻雀', 'cat': '橘貓', 'eagle': '老鷹', 'bear': '棕熊'}
with sync_playwright() as p:
    b = p.chromium.launch(args=ARGS); g = b.new_page(viewport={'width': 480, 'height': 270}); err = []; g.on('pageerror', lambda e: err.append(str(e) + str(e.stack)[:300])); g.on('console', lambda m: m.type == 'error' and 'net::' not in m.text and err.append(m.text))
    g.route('**/three.min.js', lambda r: r.fulfill(path=str(ROOT / 'vendor/three.min.js'), content_type='text/javascript')); g.route('**/fonts.g*/**', lambda r: r.abort()); g.add_init_script('window.TOWN_MANUAL=1'); g.goto('file://' + str(ROOT) + '/index.html'); g.wait_for_function('window.TOWN&&TOWN.bird&&TOWN.pets', timeout=120000); g.evaluate(INIT)
    pic = lambda: Image.open(io.BytesIO(base64.b64decode(g.evaluate('PIC()').split(',')[1]))).convert('RGB').resize((160, 90))
    # 自己的身體佔畫面多少:有身體和沒身體的差別
    def own(cut=None):
        a = pic(); v = g.evaluate('BODY().visible'); g.evaluate('()=>{BODY().visible=false}'); c = pic(); g.evaluate('v=>{BODY().visible=v}', v); d = ImageChops.difference(a, c).convert('L').point(lambda q: 255 if q > 14 else 0)
        if cut: d = d.crop(cut)
        return sum(1 for q in d.tobytes() if q) / (d.width * d.height)
    for role in NAME:
        n = NAME[role]; g.evaluate("r=>{BE(r);SET(O,0);V1(false);GO(.6);EMPTY();GO(.3)}", role)
        # 1 牆
        r = g.evaluate("""r=>{const w=WALL({bird:.35,cat:.9,eagle:1.2,bear:2.2}[r]);SET(w.p,w.a);V1(true);GO(.9);LOG=[];GO(1.3,{w:1},()=>{if(r==='cat')P.cool=9});const y=G.bird.aimYaw;GO(2.4,{},t=>{if(r==='cat')P.cool=9;G.bird.aimYaw=y+Math.sin(t*4)*1.5;G.bird.aimPitch=-.1+Math.sin(t*2.7)*.9});return RPT()}""", role); ok(r['clip'] == 0 and not r['nan'], f"{n}:頂著牆轉頭看 {r['n']} 格,{r['clip']} 格看穿牆或地板")
        # 2 空曠處裁切距離拉大,遠處才不會閃
        r = g.evaluate("""r=>{SET(O,0);V1(true);GO(1);LOG=[];GO(.5);const a=RPT();SET(O,0);GO(.8,{w:1});LOG=[];GO(.6,{w:1,shift:1});return[a,RPT()]}""", role); ok(r[0]['near'][0] >= {'bird': .03, 'cat': .02, 'eagle': .03, 'bear': .04}[role] - 1e-6 and not r[1]['nan'], f"{n}:空曠處的裁切距離 {r[0]['near'][0] * 100:.1f} 公分")
        # 3 按 V 進出:鏡頭是滑過去的
        r = g.evaluate("""()=>{const o=[];SET(O,0);V1(false);GO(1.2);for(const on of[true,false]){LOG=[];GO(.05);V1(on);GO(.8);o.push(RPT())}V1(true);GO(.08);V1(false);GO(.05);V1(true);LOG=[];GO(.8);o.push(RPT());return o}"""); far = {'bird': .35, 'cat': .45, 'eagle': .7, 'bear': .8}[role]; ok(all(q['step'] < far and not q['nan'] for q in r), f"{n}:按 V 切換、連按,鏡頭每一格最多移動 {max(q['step'] for q in r) * 100:.0f} 公分")
        # 4 滑鼠:轉多少就是多少
        r = g.evaluate("""()=>{SET(O,0);V1(true);GO(1);G.bird.aimYaw+=.35;G.bird.aimPitch=.2;GO(3/60);const d=new THREE.Vector3(0,0,-1).applyQuaternion(cam.quaternion),e=G.bird,v=[-Math.sin(e.aimYaw)*Math.cos(e.aimPitch),Math.sin(e.aimPitch),Math.cos(e.aimYaw)*Math.cos(e.aimPitch)];return Math.acos(Math.min(1,d.x*v[0]+d.y*v[1]+d.z*v[2]))*57.3}"""); ok(r < 4, f"{n}:滑鼠轉 20 度,3 格以後只差 {r:.1f} 度")
        # 5 dt=0(分頁剛切回來)不會壞
        r = g.evaluate("""()=>{LOG=[];GO(.1,{w:1},null,1/60);for(let i=0;i<4;i++){const R=TOWN.gl.render;TOWN.gl.render=()=>{};TOWN.advance(0);TOWN.gl.render=R}GO(.2);return RPT().nan||!AT().every(Number.isFinite)}"""); ok(not r, f"{n}:沒有時間經過的那一格不會壞掉")
        if role == 'bird': continue
        # 6 倒退走:身體一直朝著看的方向,不會轉過來露出自己身體裡面
        r = g.evaluate("""()=>{SET(O,0);V1(true);GO(.8);const a=AT();let m=0;GO(1.8,{s:1},()=>{const e=((FACE()+G.bird.aimYaw+Math.PI)%(2*Math.PI)+2*Math.PI)%(2*Math.PI)-Math.PI;m=Math.max(m,Math.abs(e))});const c=AT();return[c[2]-a[2],m]}"""); s = own(); ok(r[0] < -.4 and r[1] < .35 and s < .12, f"{n}:按 S 倒退 {-r[0]:.1f} 公尺,身體最多偏 {r[1] * 57:.0f} 度,畫面上自己佔 {s * 100:.0f}%")
        # 7 快速轉頭、往下看、往上看
        w = []
        for yaw, pitch in ((0, 0), (0, -1.2), (0, 1.1), (1.5, 0), (3, 0), (-1.5, -.5)):
            g.evaluate("([y,p])=>{SET(O,0);V1(true);GO(.6);G.bird.aimYaw=y;G.bird.aimPitch=p;GO(4/60)}", [yaw, pitch]); w.append(own((0, 0, 160, 62)))
        ok(max(w[:1] + w[2:]) < .16, f"{n}:平視、抬頭、快速轉頭時,自己的身體最多蓋住畫面上半部 {max(w[:1] + w[2:]) * 100:.0f}%")
        # 8 影子完整、換回第三人稱身體完整、換角色材質還原
        r = g.evaluate("""()=>{const o=[];V1(true);GO(.6);const M=(P.me||{}),m=[];BODY().traverse(q=>{if(q.isMesh&&q.isSkinnedMesh)m.push(q)});o.push(M.uni.uSelf.value,m.every(q=>q.castShadow&&!q.customDepthMaterial));V1(false);GO(.8);o.push(M.uni.uSelf.value,M.uni.uFade.value);return o}"""); ok(r[0] in (1, 2) and r[1] and r[2] == 0 and r[3] == 0, f"{n}:第一人稱只有頭不畫,影子完整;切回第三人稱身體是完整的")
    # 9 出手看得到爪子
    for role, key, t, lab in (('cat', 'Mouse0', (.08, .14, .22), '揮爪'), ('bear', 'Mouse0', (.3, .42, .55), '揮掌'), ('bear', 'KeyC', (.5, .8, 1.1), '跺地')):
        best = 0
        for k in t: g.evaluate("([r,c,t])=>{BE(r);SET(O,0);V1(true);GO(1.2);P.press(c);GO(t)}", [role, key, k]); best = max(best, own())
        ok(best > .015, f"{NAME[role]}{lab}:爪子佔畫面 {best * 100:.0f}%"); g.evaluate('GO(1.5)')
    # 10 摔倒、站起來
    r = g.evaluate("""()=>{BE('cat');SET(O,0);V1(true);GO(.6);P.p[1]=9;P.mode='air';LOG=[];GO(4);const a=RPT();BE('bear');SET(O,0);V1(true);GO(1);LOG=[];B.pushed([4,3,4]);B.hurt(30,'車子');GO(5);return[a,RPT()]}"""); ok(all(not q['nan'] and q['jerk'] < .9 for q in r), f"摔下來、被撞倒:鏡頭最大的頓一下 {max(q['jerk'] for q in r) * 100:.0f} 公分")
    # 11 換角色
    r = g.evaluate("""()=>{BE('bear');SET(O,0);V1(true);GO(.8);const a=G.ursa.me;BE('cat');GO(.4);const c=G.player.me,o=[a.on,a.uni.uSelf.value,c.on];BE('bird');GO(.4);return[...o,c.on,FirstPerson.pass]}"""); ok(r[0] is False and r[1] == 0 and r[2] is True and r[3] is False and r[4] is None, '換角色:原本那隻的身體還原')
    # 12 效能
    r = g.evaluate("""()=>{const o=[];const R=TOWN.gl.render;for(const r of['bird','cat','eagle','bear']){BE(r);SET(O,0);const t=[];for(const on of[false,true]){V1(on);GO(.8);TOWN.gl.render=()=>{};const L=[];for(let i=0;i<120;i++){const a=performance.now();G.update(1/60);G.camera?.(1/60);L.push(performance.now()-a)}TOWN.gl.render=R;L.sort((a,b)=>a-b);t.push(L[60])}o.push(t)}return o}"""); ok(all(q[1] < 4 for q in r), '每格計算時間(第三/第一人稱,毫秒):' + '、'.join(f"{a:.1f}/{c:.1f}" for a, c in r))
    ok(not err, f'沒有錯誤 {err[:3]}'); b.close()
print('全部通過' if not bad else f'{bad} 項沒過'); sys.exit(bad)
