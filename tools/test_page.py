import pathlib
ROOT=pathlib.Path(__file__).resolve().parent.parent
from playwright.sync_api import sync_playwright
with sync_playwright() as p:
    b=p.chromium.launch(args=['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist'])
    c=b.new_context(viewport={'width':360,'height':640},has_touch=True,is_mobile=True);pg=c.new_page();err=[]
    pg.on('pageerror',lambda e:err.append(str(e)))
    pg.route('**/three.min.js',lambda r:r.fulfill(path=str(ROOT/'vendor/three.min.js'),content_type='text/javascript'))
    pg.route('**/fonts.g*/**',lambda r:r.abort())
    pg.goto((ROOT/'index.html').as_uri());pg.wait_for_function('window.TOWN',timeout=60000)
    st=lambda:pg.evaluate('({t:+SIM.T.time.toFixed(1),h:+SIM.T.hour.toFixed(2),mode:TOWN.view.mode,who:document.getElementById("wn").textContent+"|"+document.getElementById("wd").textContent,shown:!document.getElementById("who").hidden,x:+TOWN.view.G.x.toFixed(1),dist:+TOWN.view.G.dist.toFixed(0),spd:document.getElementById("bSpd").textContent,f:TOWN.gl.info.render.frame,load:!!document.getElementById("load")})')
    pg.wait_for_timeout(2500);print('run',st())
    pg.click('#bSpd');pg.wait_for_timeout(1500);print('3x',st())
    pg.click('#bPause');a=st();pg.wait_for_timeout(1200);print('paused stays',a['t'],st()['t'],pg.inner_text('#bPause'));pg.click('#bPause')
    pg.click('#bFol');pg.wait_for_timeout(1500);print('follow',st())
    pg.click('#wx');pg.wait_for_timeout(500);print('release',st())
    pg.click('#bFly');pg.wait_for_timeout(1500);print('tour',st())
    pg.click('#bMap');pg.wait_for_timeout(800);print('map',st())
    pg.evaluate("()=>{const e=document.getElementById('hour');e.value=20;e.dispatchEvent(new Event('input'))}");print('slider',st())
    pg.mouse.move(180,350);pg.mouse.down();pg.mouse.move(90,300,steps=5);pg.mouse.up();print('drag',st())
    pt=pg.evaluate("()=>{const T=TOWN;for(const c of SIM.cars){const v=new THREE.Vector3(c.x,1,c.z).project(T.cam);const x=(v.x+1)/2*innerWidth,y=(1-v.y)/2*innerHeight;if(v.z<1&&x>60&&x<300&&y>180&&y<480)return[x,y,c.name]}}");print(pt)
    if pt: pg.mouse.click(pt[0],pt[1]);pg.wait_for_timeout(400);print('tap',st())
    print('overflow',pg.evaluate('document.documentElement.scrollWidth'),'errors',err)
    b.close()
