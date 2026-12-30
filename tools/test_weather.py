"""日期、天氣、小地圖的測試:同樣的種子算出來一樣、換日、六種天氣的畫面、雨、閃電和雷聲、路面濕、左上角面板、小地圖方向和標記、俯瞰的天氣按鈕、對老鷹上升氣流的影響、效能。
需要 playwright、pillow、node。用法:python3 tools/test_weather.py"""
import base64, io, json, pathlib, re, subprocess, sys
from PIL import Image, ImageStat
from playwright.sync_api import sync_playwright
ROOT = pathlib.Path(__file__).resolve().parent.parent; bad = 0
ARGS = ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist']
def ok(c, m):
    global bad; bad += not c; print(('PASS  ' if c else 'FAIL  ') + m, flush=True)
# ---- 純計算
r = json.loads(subprocess.run(['node', '-e', r"""const K=require('./town/weather.js'),o={};const T=(s,d,h,wx=0)=>({seed:s,day:d,hour:h,wx});
o.same=JSON.stringify(K.at(T(5,20817,13.2)))===JSON.stringify(K.at(T(5,20817,13.2)))&&JSON.stringify(K.at(T(5,20817,13.2)))!==JSON.stringify(K.at(T(6,20817,13.2)));
o.mid=0;for(let s=1;s<200;s++){const a=K.at(T(s,20817,23.999)),b=K.at(T(s,20818,.001));for(const k of['cloud','rain','storm','fog'])o.mid=Math.max(o.mid,Math.abs(a[k]-b[k]))}
o.jump=0;o.nan=0;const mo={};for(let m=0;m<12;m++){const day=K.today()-K.date(K.today()).d+15+Math.round((m-K.date(K.today()).m+1)*30.4),c={};let n=0,tp=0;for(let s=1;s<120;s++)for(let h=0;h<24;h+=.5){const w=K.at(T(s*977,day,h)),v=K.at(T(s*977,day,h+.02));o.jump=Math.max(o.jump,Math.abs(w.cloud-v.cloud));if(!Object.values(w).every(Number.isFinite))o.nan++;c[K.name(w,h)]=(c[K.name(w,h)]||0)+1;n++;tp+=w.temp}mo[m+1]=[Object.entries(c).filter(([k])=>/雨/.test(k)).reduce((a,[,v])=>a+v,0)/n,(c['雷雨']||0)/n,tp/n,Object.keys(c).length]}o.mo=mo;
o.d=[K.date(20817),K.date(20818+1)];o.bolt=0;for(let i=0;i<400;i++)if(K.bolt(T(3,1,1),i,1))o.bolt++;o.none=K.bolt(T(3,1,1),5,0);console.log(JSON.stringify(o))"""], cwd=ROOT, capture_output=True, text=True, check=True).stdout)
m = r['mo']; ok(r['same'] and r['nan'] == 0, '天氣只看種子、日期、時間:一樣就一樣,換種子就不同'); ok(r['mid'] < .03 and r['jump'] < .06, f"半夜換日不會跳({r['mid']:.3f}),變化是連續的")
ok(all(.08 < v[0] < .5 for v in m.values()) and m['7'][1] > m['1'][1] * 2 and m['7'][2] > m['1'][2] + 6 and all(v[3] >= 7 for v in m.values()), f"有季節:一月下雨 {m['1'][0]:.0%}、平均 {m['1'][2]:.0f} 度;七月下雨 {m['7'][0]:.0%}(雷雨 {m['7'][1]:.0%})、平均 {m['7'][2]:.0f} 度")
ok(r['d'][0] == {'y': 2026, 'm': 12, 'd': 30, 'w': '三'} and r['d'][1] == {'y': 2027, 'm': 1, 'd': 1, 'w': '五'} is not None and r['d'][1]['y'] == 2027, f"日期和星期對,會跨年:{r['d']}"); ok(120 < r['bolt'] < 330 and r['none'] is None, f"雷雨時平均每 {5.5 * 400 / r['bolt']:.0f} 秒一道閃電")
with sync_playwright() as p:
    b = p.chromium.launch(args=ARGS); g = b.new_page(viewport={'width': 1280, 'height': 720}); err = []; g.on('pageerror', lambda e: err.append(str(e) + str(e.stack)[:300])); g.on('console', lambda m: m.type in ('error', 'warning') and 'net::' not in m.text and ('shader' in m.text.lower() or m.type == 'error') and err.append(m.text[:300]))
    g.route('**/three.min.js', lambda r: r.fulfill(path=str(ROOT / 'vendor/three.min.js'), content_type='text/javascript')); g.route('**/fonts.g*/**', lambda r: r.abort()); g.add_init_script('window.TOWN_MANUAL=1'); g.goto('file://' + str(ROOT) + '/index.html'); g.wait_for_function('window.TOWN&&TOWN.bird&&TOWN.pets', timeout=120000)
    g.evaluate(r"""async()=>{const G=window.G=TOWN.bird,gl=TOWN.gl,R=gl.render;window.T=SIM.T;window.W=TOWN.weather;await TOWN.pets.ready;await G.eagle.load();window.GO=(t,k={},f)=>{for(const q in G.keys)delete G.keys[q];Object.assign(G.keys,k);for(let i=0,n=Math.round(t*60);i<n;i++){f&&f(i/60);gl.render=()=>{};TOWN.advance(1/60);gl.render=R}};window.PIC=()=>{gl.autoClear=true;gl.render(TOWN.scene,TOWN.cam);return gl.domElement.toDataURL('image/jpeg',.9)};G.enter();G.running=true;document.getElementById('go').hidden=true;document.getElementById('fly').hidden=false;while(G.role!=='cat'){G.become('cat');GO(.1)}T.hour=11;G.player.take(G.player.cat,[-91.6,.24,60],2.4);G.bird.aimYaw=-2.4;G.bird.aimPitch=.05;GO(1)}""")
    pic = lambda: Image.open(io.BytesIO(base64.b64decode(g.evaluate('PIC()').split(',')[1]))).convert('RGB'); lum = lambda im, box: sum(ImageStat.Stat(im.crop(box)).mean) / 3
    # ---- 六種天氣
    S = {}
    for k, n in enumerate(('晴', '多雲', '陰', '雨', '雷雨', '霧'), 1):
        g.evaluate("k=>{T.wx=k;T.hour=11;W.reset();GO(.7)}", k); im = pic(); w, h = im.size; top = ImageStat.Stat(im.crop((w // 3, 0, w * 2 // 3, h // 8))).mean; S[n] = dict(sky=lum(im, (w // 3, 0, w * 2 // 3, h // 8)), blue=top[2] - top[0], ground=lum(im, (w // 4, h * 3 // 4, w * 3 // 4, h)), far=ImageStat.Stat(im.crop((w // 2 - 60, h // 2 - 90, w // 2 + 160, h // 2 - 10)).convert('L')).stddev[0], **g.evaluate("()=>({name:W.name,rain:W.rain.visible,mw:document.getElementById('mW').textContent,icon:document.getElementById('mI').innerHTML.length,fog:TOWN.scene.fog.far,calls:TOWN.gl.info.render.calls,wet:W.now.wet})"))
    ok(all(v['name'] == n and v['mw'].startswith(n) and re.search(r'\d+°', v['mw']) and v['icon'] > 80 for n, v in S.items()), f"面板寫的天氣和畫面一樣:{[v['mw'] for v in S.values()]}")
    ok(S['晴']['blue'] > S['陰']['blue'] + 25 and S['晴']['ground'] > S['陰']['ground'] > S['雨']['ground'] > S['雷雨']['ground'] and S['雷雨']['sky'] < S['雨']['sky'] < S['晴']['sky'] + 40, f"愈來愈暗:地面亮度 {[round(v['ground']) for v in S.values()]}"); ok(S['霧']['far'] < S['晴']['far'] * .75 and S['霧']['fog'] < 200, f"起霧時遠處看不清楚(最遠 {S['霧']['fog']:.0f} 公尺)"); ok([v['rain'] for v in S.values()] == [False, False, False, True, True, False] and S['雨']['wet'] > .9 and S['晴']['wet'] == 0, '下雨才有雨絲,路面變濕'); ok(max(v['calls'] for v in S.values()) - S['晴']['calls'] <= 12, f"下雨只多畫 {max(v['calls'] for v in S.values()) - S['晴']['calls']} 次")
    # ---- 換天氣是慢慢變的;雨停了路面慢慢乾
    r = g.evaluate("()=>{T.wx=1;W.reset();GO(.3);const a=W.now.cloud;T.wx=5;GO(.5);const b=W.now.cloud;GO(6);return[a,b,W.now.cloud]}"); ok(r[1] - r[0] < .5 and r[2] > .95, f"天氣慢慢變:雲量 {r[0]:.2f} → 半秒後 {r[1]:.2f} → 6 秒後 {r[2]:.2f}")
    # ---- 閃電
    r = g.evaluate("()=>{T.wx=5;W.reset();let n=0,on=false,f=0,sky=0;const h=TOWN.scene.children.find(o=>o.isHemisphereLight),base=[];GO(60,{},()=>{const s=!!W.hit;if(s&&!on)n++;on=s;f=Math.max(f,W.now.flash);if(!s)base.push(h.intensity)});base.sort((a,b)=>a-b);return[n,f,base[0],base.at(-1)]}"); ok(3 <= r[0] <= 16 and r[1] > .15 and r[3] - r[2] < .12, f"雷雨 60 秒打 {r[0]} 道閃電,閃完亮度會回來")
    # ---- 日期、時間
    r = g.evaluate("()=>{T.wx=1;const t=()=>[document.getElementById('mT').textContent,document.getElementById('mD').textContent];T.day=20818;T.hour=23.98;GO(.2);const a=t();GO(1.6);const b=t();return[a,b,T.day]}"); ok(r[0][0] == '23:59' or r[0][0] == '23:58', f"時間 {r[0]}"); ok(r[0][1] == '2026年12月31日 週四' and r[1][1] == '2027年1月1日 週五' and r[1][0].startswith('00:') and r[2] == 20819, f"過了午夜換日:{r[0][1]} → {r[1][1]}")
    # ---- 小地圖:面板的位置、方向、標記
    r = g.evaluate("()=>{const q=i=>{const r=document.getElementById(i).getBoundingClientRect();return[r.left,r.top,r.right,r.bottom]};return[q('mini'),q('mm'),q('meter'),q('mW'),innerWidth,innerHeight]}"); a, m1, me, mw = r[:4]; ok(a[0] < 30 and a[1] < 30 and a[2] < 260 and a[3] < 290 and m1[2] - m1[0] > 150 and mw[2] <= a[2] - 8 and mw[0] >= a[0], f"在左上角,{a[2] - a[0]:.0f}×{a[3] - a[1]:.0f},字沒有超出框")
    mini = lambda: Image.open(io.BytesIO(base64.b64decode(g.evaluate("()=>{GO(.2);return document.getElementById('mm').toDataURL()}").split(',')[1]))).convert('RGB')
    def share(im, f): d = im.tobytes(); px = [d[i:i + 3] for i in range(0, len(d), 3)]; return sum(1 for q in px if f(q)) / len(px)
    g.evaluate("()=>{T.hour=11;G.player.take(G.player.cat,[-52,.05,-40],Math.PI);G.bird.aimYaw=-Math.PI;GO(1.2)}"); im = mini(); W_, H_ = im.size; road = lambda q: abs(q[0] - q[1]) < 22 and q[2] > q[0] and 110 < q[0] < 160; mid = im.crop((W_ // 2 - W_ // 10, 0, W_ // 2 + W_ // 10, H_ // 2)); side = im.crop((0, 0, W_ // 6, H_ // 2)); ok(share(mid, road) > .4 and share(mid, road) > share(side, road) + .2, f"站在南北向的中央路上看北邊:馬路在畫面中間直直往上({share(mid, road):.0%})")
    g.evaluate("()=>{G.bird.aimYaw=-Math.PI/2;GO(1.2)}"); im2 = mini(); mid2 = im2.crop((W_ // 2 - W_ // 10, 0, W_ // 2 + W_ // 10, H_ // 3)); ok(share(mid2, road) < share(mid, road) - .15, '轉頭看東邊,地圖跟著轉')
    red = lambda q: q[0] > 200 and q[1] < 90 and q[2] < 80; r0 = share(mini(), red); g.evaluate("()=>{TOWN.people.brave.on=false;const q=SIM.peds.find(q=>!q.kid&&q.st!=='in'&&!q.on&&q.likes==='angry');q.x=G.player.p[0]+6;q.z=G.player.p[2]-9;TOWN.people.go(q,'fight',{by:G.seen.me()})}"); g.evaluate('()=>GO(.3)'); r1 = share(mini(), red); ok(r1 > r0 and r1 > .0003, '正在攻擊你的人是紅點')
    r = g.evaluate("()=>{const L=[];for(let i=0;i<60;i++){const a=performance.now();G.chart.draw();L.push(performance.now()-a)}L.sort((a,b)=>a-b);return L[30]}"); ok(r < 4, f"畫一次小地圖 {r:.2f} 毫秒,每秒 12 次")
    # ---- 俯瞰:日期、天氣按鈕;小地圖收起來
    g.evaluate("()=>{T.wx=0;T.hour=11;TOWN.setMode('map');GO(.3);TOWN.hud()}"); r = [g.inner_text('#dDay'), g.inner_text('#bWx'), g.is_visible('#mini')]; g.click('#bWx'); g.click('#bWx'); r += [g.inner_text('#bWx'), g.evaluate('T.wx')]; ok('月' in r[0] and r[1].startswith('天氣：') and not r[2] and r[3] == '指定：多雲' and r[4] == 2, f"俯瞰:{r[0]}、{r[1]},按兩下變成「{r[3]}」")
    r = g.evaluate("()=>{T.wx=6;W.reset();GO(.6);const f=TOWN.scene.fog,a=[f.near,f.far,TOWN.view.dist];T.wx=0;return a}"); ok(r[1] > r[2] * 2, f"起霧時俯瞰還是看得到小鎮(看得到 {r[1]:.0f} 公尺,鏡頭離 {r[2]:.0f} 公尺)")
    # ---- 上升氣流靠太陽:陰天和下雨變弱
    r = g.evaluate("()=>{TOWN.setMode('bird');G.running=true;while(G.role!=='eagle'){G.become('eagle');GO(.1)}const o=[];for(const k of[1,4]){T.wx=k;T.hour=13;W.reset();GO(.4);o.push(G.eagle.sky.sun)}T.wx=1;return o}"); ok(r[0] > .8 and r[1] < .3, f"老鷹的上升氣流:晴天 {r[0]:.0%},下雨 {r[1]:.0%}")
    # ---- 效能
    r = g.evaluate("()=>{const o=[];for(const k of[1,5]){T.wx=k;W.reset();GO(1);const L=[];for(let i=0;i<120;i++){const a=performance.now();W.update(1/60,true);L.push(performance.now()-a)}L.sort((a,b)=>a-b);o.push(L[60])}T.wx=1;return o}"); ok(r[1] < 1, f"天氣每格計算:晴天 {r[0]:.2f}、雷雨 {r[1]:.2f} 毫秒")
    ok(not err, f'沒有錯誤 {err[:3]}'); b.close()
print('全部通過' if not bad else f'{bad} 項沒過'); sys.exit(bad)
