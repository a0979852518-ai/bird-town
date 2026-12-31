"""網頁測試:在瀏覽器裡實際開啟、按每個按鈕,並用射線檢查每個停棲點真的踩在樹枝或電線上。需要 playwright。"""
import json, pathlib
from playwright.sync_api import sync_playwright
ROOT = pathlib.Path(__file__).resolve().parent.parent
ARGS = ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist']

def page(b, err, manual=False):
    pg = b.new_page(viewport={'width': 1280, 'height': 720})
    pg.on('pageerror', lambda e: err.append(str(e)))
    pg.route('**/three.min.js', lambda r: r.fulfill(path=str(ROOT / 'vendor/three.min.js'), content_type='text/javascript'))
    pg.route('**/fonts.g*/**', lambda r: r.abort())
    pg.add_init_script('window.TOWN_MAP=1')
    if manual: pg.add_init_script('window.TOWN_MANUAL=1')
    pg.goto((ROOT / 'index.html').as_uri(), timeout=180000); pg.wait_for_function('window.TOWN', timeout=90000)
    return pg

PERCH = '''()=>{const T=TOWN,V=T.view,ray=new THREE.Raycaster(),down=new THREE.Vector3(0,-1,0),out={};
const cast=(p,m,dx=0,dz=0)=>{ray.set(new THREE.Vector3(p.x+dx,p.y+.05,p.z+dz),down);ray.far=.15;const h=ray.intersectObject(m);return h.length?Math.abs(h[0].distance-.05):null};
const sum=(n,ds)=>({點:n,踩到:ds.filter(d=>d!==null).length,最大誤差公分:+(Math.max(0,...ds.filter(d=>d!==null))*100).toFixed(2)});
T.render(0);
for(let sp=0;sp<SIM.kinds.length;sp++){const ds=[];let bad=0;for(const [t,i] of SIM.trees.map((t,i)=>[t,i]).filter(q=>q[0].sp===sp).slice(0,5)){
  Object.assign(V.G,{x:t.x,z:t.z,dist:14,pit:.5,yaw:.3,y:4});Object.assign(V,V.G);T.render(0);T.render(0);T.scene.updateMatrixWorld();const m=T.near[sp][0];
  for(const p of SIM.perches)if(p.tree===i){ds.push(cast(p,m));if(cast(p,m,Math.cos(p.a)*(p.r+.03),-Math.sin(p.a)*(p.r+.03))!==null)bad++}}
  out[SIM.kinds[sp].name]={...sum(ds.length,ds),對照組旁移後踩到:bad}}
const ds=[];let bad=0;SIM.perches.filter(p=>p.on==='電線').filter((_,i)=>i%23===0).forEach(p=>{let d=null,b=null;for(const m of T.cables)if(Math.hypot(m.userData.x-p.x,m.userData.z-p.z)<110){d=d??cast(p,m);b=b??cast(p,m,Math.cos(p.a)*.05,-Math.sin(p.a)*.05)}ds.push(d);if(b!==null)bad++});
out['電線']={...sum(ds.length,ds),對照組旁移後踩到:bad};return out}'''

with sync_playwright() as p:
    b = p.chromium.launch(args=ARGS); err = []
    pg = page(b, err, manual=True)
    for k, v in pg.evaluate(PERCH).items(): print(k, json.dumps(v, ensure_ascii=False))
    pg.close(); pg = page(b, err)
    st = lambda: pg.evaluate('({t:+SIM.T.time.toFixed(1),mode:TOWN.view.mode,who:document.getElementById("who").hidden?"":document.getElementById("wn").textContent+"｜"+document.getElementById("wd").textContent,dist:+TOWN.view.G.dist.toFixed(1),y:+TOWN.view.G.y.toFixed(1),spd:document.getElementById("bSpd").textContent})')
    pg.wait_for_timeout(2500); print('開啟', st())
    pg.click('#bSpd'); pg.wait_for_timeout(800); print('加速', st())
    pg.click('#bPause'); a = st()['t']; pg.wait_for_timeout(900); print('暫停', a == st()['t']); pg.click('#bPause')
    pg.click('#bFol'); pg.wait_for_timeout(1200); print('跟隨', st())
    pg.click('#wx'); pg.click('#bFly'); pg.wait_for_timeout(1200); print('巡覽', st())
    pg.click('#bMap'); pg.click('#bPer'); pg.mouse.move(640, 360)
    for _ in range(14): pg.mouse.wheel(0, -240); pg.wait_for_timeout(40)
    pg.wait_for_timeout(1500); print('停棲點+拉近', st(), pg.inner_text('#bPer'))
    x0 = pg.evaluate('TOWN.view.G.yaw'); pg.mouse.down(button='right'); pg.mouse.move(760, 340, steps=4); pg.mouse.up(button='right'); print('右鍵旋轉', pg.evaluate('TOWN.view.G.yaw') != x0)
    pg.evaluate("()=>{const e=document.getElementById('hour');e.value=20;e.dispatchEvent(new Event('input'))}"); print('調時間', pg.inner_text('#hhmm'))
    # 當鳥:真的按鍵盤和滑鼠
    pg.set_viewport_size({'width': 640, 'height': 360})
    bird = lambda: pg.evaluate("(()=>{const g=TOWN.bird,b=g.bird;return [b.state,Math.round(b.speed*3.6)+' km/h',g.running?'進行':'暫停',TOWN.view.mode]})()")
    pg.click('#bBird'); pg.wait_for_timeout(900); pg.click('#goB', position={'x': 60, 'y': 20}); pg.wait_for_timeout(600); print('開始', bird()); pg.keyboard.press('Space'); pg.wait_for_timeout(1500); print('起飛', bird())
    pg.keyboard.down('w'); pg.wait_for_timeout(3000); print('W 慢飛', bird()); pg.keyboard.down('Shift'); pg.wait_for_timeout(3000); print('加按 Shift', bird()); pg.keyboard.press('v'); pg.wait_for_timeout(900); print('V', pg.evaluate('[TOWN.bird.F.on,TOWN.cam.position.distanceTo(new THREE.Vector3(...TOWN.bird.bird.middle)).toFixed(2)]')); pg.keyboard.press('v'); pg.wait_for_timeout(900); print('V', pg.evaluate('[TOWN.bird.F.on,TOWN.cam.position.distanceTo(new THREE.Vector3(...TOWN.bird.bird.middle)).toFixed(2)]')); pg.keyboard.up('Shift'); pg.keyboard.up('w'); pg.wait_for_function('!TOWN.bird.bird.flying', timeout=60000); print('放開後落地', bird())
    y = pg.evaluate('TOWN.bird.bird.aimYaw'); pg.evaluate("dispatchEvent(new MouseEvent('mousemove',{movementX:100,movementY:-20}))"); print('滑鼠轉向', round(pg.evaluate('TOWN.bird.bird.aimYaw') - y, 2))
    pg.keyboard.press('Escape'); pg.wait_for_timeout(300); print('Esc', bird()); pg.keyboard.press('Space'); pg.wait_for_timeout(300); print('繼續', bird()); pg.keyboard.press('Tab'); pg.wait_for_timeout(300); print('Tab', bird())
    pg.click('#bBird'); pg.wait_for_timeout(300); f0 = pg.evaluate('TOWN.bird.bird.a.fast'); pg.evaluate("()=>{const e=document.getElementById('pace');e.value=.8;e.dispatchEvent(new Event('input'))}"); pg.click('#nName'); pg.keyboard.type('w a'); print('打名字不會觸發操作', pg.input_value('#nName'), pg.is_visible('#go')); print('速度滑桿', pg.inner_text('#paceT'), pg.evaluate('TOWN.bird.bird.a.fast') < f0, '還停在說明', pg.is_visible('#go'))
    pg.click('#goB'); pg.wait_for_timeout(500); pg.evaluate('()=>{const b=TOWN.bird.bird;b.hurt(500,"撞上牆")}'); pg.wait_for_function("!document.getElementById(\"dead\").hidden", timeout=60000); print('死亡畫面', pg.is_visible('#dead'), pg.inner_text('#deadT'), pg.inner_text('#hp')); pg.keyboard.press('Space'); pg.wait_for_timeout(900); print('重生', bird(), pg.inner_text('#hp'), pg.is_visible('#dead'))
    print('錯誤', err); b.close()
