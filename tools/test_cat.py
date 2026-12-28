"""貓的測試:22 段動畫逐點和原檔比對、每段的銜接、腳滑、穿地、尾巴、不同 FPS,再放進小鎮活動 10 分鐘。
用法: python3 tools/test_cat.py [原檔 Tabby.glb] [原檔 Tabby_WallClimb.glb] [原檔 Tabby_Run_v2.glb]    需要 playwright;有給原檔時另外需要 numpy。"""
import json, math, pathlib, struct, sys
from playwright.sync_api import sync_playwright
ROOT = pathlib.Path(__file__).resolve().parent.parent; bad = 0
ARGS = ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist']
def ok(c, m):
    global bad; bad += not c; print(('PASS  ' if c else 'FAIL  ') + m, flush=True)
MEAS = r"""// 在 cat.html 裡量:腳滑、穿地、跳幀、尾巴
window.MEAS=function(o){const V=window.VIEW,{cat,M}=V,B=M.body,g=B.gp,m=V.model,sc=cat.scale,legs=M.legs,T=M.tail.ids;
 const wpos=i=>{const c=Math.cos(cat.a),s=Math.sin(cat.a),x=g[i*3],z=g[i*3+2];return[cat.x+(c*x+s*z)*sc,cat.y+g[i*3+1]*sc,cat.z+(-s*x+c*z)*sc]};
 let prevP=null,prevR=null,prevV=null,slide=0,slideMax=0,plant=0,low=9,lowAt='',pop=0,popAt='',tpop=0,tpopAt='',jerk=0,jerkAt='',n=0,steps=0,tl=0,states=[],was='';const slips0=M.slip||0;
 const N=Math.round(o.secs*o.fps),dt=1/o.fps;
 for(let k=0;k<N;k++){o.each&&o.each(k*dt,k);V.step(o.jit?dt*(.4+1.2*Math.random()):dt);const st=M.state;if(st!==was){states.push(st);was=st}
  const P=legs.map(l=>wpos(l.paw)),on=legs.map(l=>l.on&&!l.step),R=[];for(let i=1;i<m.N;i++)R.push(B.rot(i));
  if(prevP)legs.forEach((l,i)=>{if(on[i]&&prevP.on[i]){const d=Math.hypot(P[i][0]-prevP.P[i][0],P[i][2]-prevP.P[i][2]);slide+=d;slideMax=Math.max(slideMax,d/dt);plant+=dt}});
  if(prevR){const w=[];R.forEach((q,i)=>{const p=prevR[i],d=Math.min(1,Math.abs(q[0]*p[0]+q[1]*p[1]+q[2]*p[2]+q[3]*p[3])),a=2*Math.acos(d)/dt*57.3,id=i+1,isT=T.includes(id);w.push(a);if(isT){if(a>tpop){tpop=a;tpopAt=m.names[id]+'@'+(k*dt).toFixed(2)+st}}else if(a>pop&&!/Eye|Ear/.test(m.names[id])){pop=a;popAt=m.names[id]+'@'+(k*dt).toFixed(2)+st}
     if(prevV){const j=Math.abs(a-prevV[i]);if(!isT&&!/Eye|Ear/.test(m.names[id])&&j>jerk){jerk=j;jerkAt=m.names[id]+'@'+(k*dt).toFixed(2)+st}}});prevV=w}
  if(k%Math.max(1,Math.round(o.fps/15))===0){for(const v of B.skinned(0,7)){const y=v[1];if(y<low){low=y;lowAt=(k*dt).toFixed(2)+st}}}
  prevP={P,on};prevR=R}
 return{slideAvg:+(slide/Math.max(plant,1e-6)*100).toFixed(2),slideMax:+(slideMax*100).toFixed(1),low:+(low*sc*1000).toFixed(1)+' '+lowAt,pop:pop.toFixed(0)+' '+popAt,jerk:jerk.toFixed(0)+' '+jerkAt,tail:tpop.toFixed(0)+' '+tpopAt,slips:(M.slip||0)-slips0,states:states.join('>')}};
"""
def page(b, url, init):
    pg = b.new_page(viewport={'width': 1200, 'height': 700}); pg.err = []; pg.on('pageerror', lambda e: pg.err.append(str(e))); pg.on('console', lambda m: m.type == 'error' and 'net::' not in m.text and pg.err.append(m.text))
    pg.route('**/three.min.js', lambda r: r.fulfill(path=str(ROOT / 'vendor/three.min.js'), content_type='text/javascript')); pg.route('**/fonts.g*/**', lambda r: r.abort()); pg.add_init_script(init); pg.goto('file://' + str(ROOT / url)); return pg
def truth(path, skin=None):  # 用 numpy 另外算一次原檔的蒙皮,當作標準答案。skin:骨架權重用另一個檔的(整隻貓用的是 Tabby_Run_v2 的權重)
    import numpy as np
    b = open(path, 'rb').read(); n = struct.unpack('<I', b[12:16])[0]; j = json.loads(b[20:20+n]); o = 28 + n; T = {5126: '<f4', 5123: '<u2', 5125: '<u4', 5121: 'u1'}; W = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4, 'MAT4': 16}
    def acc(i): a = j['accessors'][i]; v = j['bufferViews'][a['bufferView']]; w = W[a['type']]; return np.frombuffer(b, T[a['componentType']], a['count'] * w, o + v.get('byteOffset', 0) + a.get('byteOffset', 0)).reshape(-1, w).squeeze()
    P = j['meshes'][0]['primitives'][0]['attributes']; V, J, X = acc(P['POSITION'])[::60], acc(P['JOINTS_0'])[::60], acc(P['WEIGHTS_0'])[::60]; sk = j['skins'][0]; IB = acc(sk['inverseBindMatrices']).reshape(-1, 4, 4).transpose(0, 2, 1); N = j['nodes']; par = {k: i for i, q in enumerate(N) for k in q.get('children', [])}; out = {}
    if skin: o_, j_, b_ = o, j, b; b = open(skin, 'rb').read(); n = struct.unpack('<I', b[12:16])[0]; j = json.loads(b[20:20+n]); o = 28 + n; P = j['meshes'][0]['primitives'][0]['attributes']; J, X = acc(P['JOINTS_0'])[::60], acc(P['WEIGHTS_0'])[::60]; o, j, b = o_, j_, b_
    def mat(t, q, s): x, y, z, w = q; R = np.array([[1-2*(y*y+z*z), 2*(x*y-z*w), 2*(x*z+y*w)], [2*(x*y+z*w), 1-2*(x*x+z*z), 2*(y*z-x*w)], [2*(x*z-y*w), 2*(y*z+x*w), 1-2*(x*x+y*y)]]) * np.array(s); M = np.eye(4); M[:3, :3] = R; M[:3, 3] = t; return M
    for a in j['animations']:
        tr = {(c['target']['node'], c['target']['path']): (acc(a['samplers'][c['sampler']]['input']), acc(a['samplers'][c['sampler']]['output'])) for c in a['channels']}; ts = acc(a['samplers'][0]['input']); f = len(ts); out[a['name']] = []
        def key(k, t):  # 每條軌道的關鍵影格時間可以不一樣
            q, v = tr[k]; i = min(max(int(np.searchsorted(q, t, 'right')) - 1, 0), len(q) - 2); u = min(1, (t - q[i]) / (q[i+1] - q[i])); x, y = v[i], v[i+1]
            if k[1] == 'rotation': y = y if x @ y >= 0 else -y; r = x + (y - x) * u; return r / np.linalg.norm(r)
            return x + (y - x) * u
        for i in (0, f // 4, f // 2, f * 3 // 4, f - 1):
            G = {}
            def glob(k): 
                if k not in G: q = N[k]; g = lambda p, d: key((k, p), float(ts[i])) if (k, p) in tr else q.get(p, d); m = mat(g('translation', [0, 0, 0]), g('rotation', [0, 0, 0, 1]), g('scale', [1, 1, 1])); G[k] = m if k not in par else glob(par[k]) @ m
                return G[k]
            M = np.array([glob(k) @ IB[e] for e, k in enumerate(sk['joints'])]); H = np.c_[V, np.ones(len(V))]; out[a['name']].append((float(ts[i]), sum(np.einsum('vab,vb->va', M[J[:, k]], H)[:, :3] * X[:, k:k+1] for k in range(4))))
    return out
with sync_playwright() as p:
    b = p.chromium.launch(args=ARGS); v = page(b, 'cat.html', 'window.VIEW_MANUAL=1'); v.wait_for_function('window.VIEW&&VIEW.ready', timeout=60000); v.add_script_tag(content=MEAS); v.evaluate('()=>{VIEW.world.floor=()=>({y:0})}')
    n = v.evaluate("()=>[VIEW.model.joints.length,Object.keys(VIEW.model.clips).length,VIEW.M.tail.n,Object.values(VIEW.model.clips).every(c=>['Run','Sprint'].includes(c.name)?c.tracks.some(t=>Math.abs(t.n/c.duration-120)<.01):Math.abs((c.frames-1)/c.duration-60)<.01),VIEW.model.textured,VIEW.model.clips.TailSway.tracks.concat(VIEW.model.clips.TailFlick.tracks).every(t=>VIEW.M.tail.ids.includes(t.node))]"); ok(n == [46, 26, 16, True, True, True], f'{n[0]} 根骨頭、{n[1]} 段動畫、{n[2]} 節尾巴,奔跑和衝刺 120 FPS、其他 60 FPS,貼圖有載入,TailSway/TailFlick 只動尾巴')
    if len(sys.argv) > 1:
        import numpy as np; w = 0
        for name, L in truth(sys.argv[1], *sys.argv[3:4]).items():
            if name == 'Run' and len(sys.argv) > 3: continue
            got = v.evaluate("([n,ts])=>{const{M,model}=VIEW,o=M.out;return ts.map(t=>{model.sample(model.clips[n],t,o);M.body.fk(o);M.body.commit();return M.body.skinned(0,60)})}", [name, [t for t, _ in L]]); w = max(w, max(float(np.abs(np.array(g) - r).max()) for g, (_, r) in zip(got, L)))
        ok(w < 1e-4, f'原本的動畫和原檔逐頂點比對,最大差 {w:.6f} 模型單位')
    if len(sys.argv) > 3:
        w = 0
        for name, L in truth(sys.argv[3]).items():
            if name in ('Run', 'Sprint'): got = v.evaluate("([n,ts])=>{const{M,model}=VIEW,o=M.out;return ts.map(t=>{model.sample(model.clips[n],t,o);M.body.fk(o);M.body.commit();return M.body.skinned(0,60)})}", [name, [t for t, _ in L]]); w = max(w, max(float(np.abs(np.array(g) - r).max()) for g, (_, r) in zip(got, L)))
        ok(w < 1e-4, f'新版奔跑、衝刺和原檔逐頂點比對,最大差 {w:.6f} 模型單位')
    if len(sys.argv) > 2:  # 爬牆:Root 的轉向由遊戲負責,所以把原檔的點轉回地面(牆外 -z 變成上、往上 +y 變成前)再比
        L = truth(sys.argv[2], *sys.argv[3:4])['ClimbWall_Loop']; got = v.evaluate("ts=>{const{M,model}=VIEW,o=M.out;return ts.map(t=>{model.sample(model.clips.ClimbWall_Loop,t,o);M.body.fk(o);M.body.commit();return M.body.skinned(0,60)})}", [t for t, _ in L]); w = max(float(np.abs(np.array(g) - np.c_[r[:, 0], -r[:, 2], r[:, 1]]).max()) for g, (_, r) in zip(got, L)); ok(w < 1e-4, f'爬牆動作和原檔逐頂點比對,最大差 {w:.6f} 模型單位')
    # 爬牆:不同速度下爪子抓住牆時有沒有滑、有沒有插進牆裡
    for sp, sd, fps in ((.1875, 0, 60), (.63, 0, 60), (1.33, 0, 60), (.63, 0, 30), (.63, 0, 144), (.2, 2, 60)):
        r = v.evaluate("""([sp,sd,f])=>{const{cat:c,M,play,step}=VIEW,$=i=>document.getElementById(i);play('Idle');for(let i=0;i<60;i++)step(1/60);c.x=-.6;play('ClimbWall_Loop');$('spd').max=9;$('spd').value=sp;$('trn').value=sd;for(let i=0;i<f;i++)step(1/f);const k=c.scale;let was=null,s=0,t=0,low=9,n=0,up=0,far=0;for(let i=0;i<f*(sd?2:5);i++){step(1/f);const q=M.legs.map(l=>{const p=M.body.pos(l.paw);return[c.x-p[0]*k,c.y+p[2]*k,p[1]*k,l.on]});if(was)q.forEach((a,j)=>{if(a[3]&&was[j][3]){const d=Math.hypot(a[0]-was[j][0],a[1]-was[j][1]);if(d<1){s+=d;t+=1/f}}});was=q;up+=q.filter(a=>a[3]).length;n++;if(i%4===0)for(const a of M.body.skinned(0,9))low=Math.min(low,a[1])}$('spd').max=3;$('trn').value=0;play('Idle');for(let i=0;i<60;i++)step(1/60);return[s/t*100,low*k*1000,up/n,M.cadence]}""", [sp, sd, fps])
        ok(r[0] < (1.5 if sd else 1) and r[1] > -8 and r[2] > 2, f"爬牆 每秒 {math.hypot(sp, sd*.25)*.6:.2f} 公尺{'(橫移)' if sd else ''},{fps} FPS:爪子滑動 {r[0]:.2f} 公分/秒,最深 {r[1]:+.1f} 毫米,平均 {r[2]:.1f} 隻腳抓著牆")
    raw = v.evaluate("()=>{const{model:m,M}=VIEW,T=M.tail.ids,o={};for(const n in m.clips){const c=m.clips[n],a=m.pose();let w=0,t=0,p=null;for(let i=0;i<=Math.round(c.duration*60);i++){m.sample(c,i/60,a);M.body.fk(a);const R=[];for(let k=1;k<m.N;k++)R.push(M.body.rot(k));if(p)R.forEach((q,k)=>{const x=p[k],v=2*Math.acos(Math.min(1,Math.abs(q[0]*x[0]+q[1]*x[1]+q[2]*x[2]+q[3]*x[3])))*3437.7;if(T.includes(k+1))t=Math.max(t,v);else if(!/Eye|Ear/.test(m.names[k+1]))w=Math.max(w,v)});p=R}o[n]=[w,t]}return o}")
    for name in raw:
        if name == 'ClimbWall_Loop': continue
        r = v.evaluate("([n])=>{const c=VIEW.cat;c.x=c.z=0;c.speed=0;VIEW.play('Idle');for(let i=0;i<150;i++)VIEW.step(1/60);let d=0;return MEAS({fps:60,secs:7,each:t=>{if(!d&&t>.3){d=1;VIEW.play(n)}}})}", [name]); low, tail, pop = float(r['low'].split()[0]), float(r['tail'].split()[0]), float(r['pop'].split()[0])
        authored = name in ('SitDown', 'SitIdle', 'StandUp', 'Stretch', 'Jump', 'Pounce', 'PawTap', 'Catch', 'Feast', 'Groom'); ok(low > -5 and r['slideAvg'] < (3 if authored else 1 if name in ('Run', 'Sprint') else .4) and tail < 1100 and pop < max(1000, raw[name][0] * 1.7), f"{name:11s} 腳滑 {r['slideAvg']:.2f} 公分/秒{'(原動作本來就有移腳)' if authored and r['slideAvg'] > .4 else ''},最低點 {low:+.1f} 毫米,身體最快 {pop:.0f}(原檔 {raw[name][0]:.0f}),尾巴最快 {tail:.0f} 度/秒,{r['states']}")
    for f, j in ((30, 0), (60, 0), (144, 0), (50, 1)):
        r = v.evaluate("([f,jit])=>{let s=7;const rnd=()=>(s=s*16807%2147483647)/2147483647,L=Object.keys(VIEW.model.clips).filter(n=>n!=='ClimbWall_Loop');let next=.5;return MEAS({fps:f,jit,secs:120,each:t=>{if(t>next){next=t+.15+rnd()*3.2;VIEW.play(L[rnd()*L.length|0]);if(rnd()<.4)document.getElementById('trn').value=rnd()*4-2}}})}", [f, j]); ok(float(r['low'].split()[0]) > -9 and float(r['tail'].split()[0]) < (1300 if not j else 3000) and r['slideAvg'] < 3, f"{f} FPS{'(忽快忽慢)' if j else ''} 隨機亂切 2 分鐘:腳滑 {r['slideAvg']} 公分/秒,最低點 {r['low'].split()[0]} 毫米,尾巴最快 {r['tail'].split()[0]} 度/秒")
    d = v.evaluate("()=>[30,60,144].map(f=>{const c=VIEW.cat;c.x=c.z=0;c.a=0;c.speed=0;c.w=0;document.getElementById('trn').value=0;VIEW.play('Idle');for(let i=0;i<f*2;i++)VIEW.step(1/f);c.x=c.z=0;VIEW.play('Walk');for(let i=0;i<f*4;i++)VIEW.step(1/f);return Math.hypot(c.x,c.z)})"); ok(max(d) - min(d) < .02, '30／60／144 FPS 走四秒的距離 ' + '／'.join(f'{x:.2f}' for x in d) + ' 公尺')
    ok(not v.err, f'檢視頁沒有錯誤 {v.err[:2]}'); v.close()
    t = page(b, 'index.html', 'window.TOWN_MANUAL=1'); t.wait_for_function('window.TOWN', timeout=120000); L = t.evaluate("TOWN.pets.ready.then(L=>L.map(c=>c.name+'('+c.where+')'))"); ok(len(L) == 6, '小鎮裡的貓:' + '、'.join(L))
    r = t.evaluate("""()=>{const P=TOWN.pets,L=P.list,W=P.world,s=L.map(()=>({road:0,inside:0,h:0,path:0}));let ms=0,n=0;for(let k=0;k<30*600;k++){if(k%2===0)SIM.step(1/15);const t=performance.now(),q=L.map(c=>[c.x,c.z]);for(const c of L)c.update(1/30,2);ms+=performance.now()-t;n++;L.forEach((c,i)=>{s[i].path+=Math.hypot(c.x-q[i][0],c.z-q[i][1]);if(k%10)return;if(!W.allowed(c.x,c.z))s[i].road++;if(c.hop)return;const f=W.floor(c.x,c.z,c.y+.2);if(!W.free(c.x,c.z,f.y,.09))s[i].inside++;if(Math.abs(f.y-c.y)>.06)s[i].h++})}const jobs=new Set(L.flatMap(c=>c.brain.log.map(x=>x[1])));return[s,ms/n,[...jobs]]}""")
    ok(all(q['road'] + q['inside'] + q['h'] == 0 and q['path'] > 15 for q in r[0]), '活動 10 分鐘:沒有走上馬路、沒有卡進東西、沒有浮空;各走了 ' + '、'.join(f"{q['path']:.0f}" for q in r[0]) + ' 公尺'); ok(len(r[2]) >= 9, f'做過 {len(r[2])} 種事:' + '、'.join(r[2])); ok(r[1] < 1.5, f'六隻全部精細計算,每格 {r[1]:.2f} 毫秒'); ok(not t.err, f'小鎮沒有錯誤 {t.err[:2]}'); b.close()
sys.exit(bad)
