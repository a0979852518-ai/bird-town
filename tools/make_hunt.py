"""把 tools/hunt_clips.js 裡自己做的抓鳥、吃鳥動作烤成關鍵影格,存成 GLB(可以用 Blender 打開),再打包給遊戲用。
用法:python3 tools/make_hunt.py 有模型的原檔.glb 輸出/Tabby_Hunt.glb     需要 playwright。原檔只拿來提供模型、貼圖、骨架,不會被改。"""
import json, pathlib, struct, subprocess, sys
from playwright.sync_api import sync_playwright
ROOT = pathlib.Path(__file__).resolve().parent.parent; src, dst = pathlib.Path(sys.argv[1]), pathlib.Path(sys.argv[2])
with sync_playwright() as p:
    b = p.chromium.launch(args=['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist']); v = b.new_page(); v.route('**/three.min.js', lambda r: r.fulfill(path=str(ROOT / 'vendor/three.min.js'), content_type='text/javascript')); v.route('**/fonts.g*/**', lambda r: r.abort()); v.add_init_script('window.VIEW_MANUAL=1')
    v.goto('file://' + str(ROOT) + '/cat.html'); v.wait_for_function('window.VIEW&&VIEW.ready', timeout=60000); v.add_script_tag(path=str(ROOT / 'tools/hunt_clips.js')); clips = v.evaluate('HUNT_CLIPS(VIEW.model,PET)'); b.close()
raw = src.read_bytes(); n = struct.unpack('<I', raw[12:16])[0]; d = json.loads(raw[20:20 + n]); old = raw[28 + n:]; out = bytearray(); views, accs, seen = [], [], {}
SIZE = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4, 'MAT4': 16}; WIDE = {5120: 1, 5121: 1, 5122: 2, 5123: 2, 5125: 4, 5126: 4}
def put(data): out.extend(data); views.append({'buffer': 0, 'byteOffset': len(out) - len(data), 'byteLength': len(data)}); out.extend(b'\0' * (-len(out) % 4)); return len(views) - 1
def take(i):
    if i not in seen: a = dict(d['accessors'][i]); w = d['bufferViews'][a['bufferView']]; at = w.get('byteOffset', 0) + a.get('byteOffset', 0); a['bufferView'] = put(old[at:at + SIZE[a['type']] * WIDE[a['componentType']] * a['count']]); a.pop('byteOffset', 0); accs.append(a); seen[i] = len(accs) - 1
    return seen[i]
def floats(v, kind): w = SIZE[kind]; accs.append({'bufferView': put(struct.pack('<%df' % len(v), *v)), 'componentType': 5126, 'count': len(v) // w, 'type': kind, **({'min': [min(v)], 'max': [max(v)]} if w == 1 else {})}); return len(accs) - 1
meshes = [{**m, 'primitives': [{**q, 'attributes': {k: take(a) for k, a in q['attributes'].items()}, 'indices': take(q['indices'])} for q in m['primitives']]} for m in d['meshes']]; skins = [{**k, 'inverseBindMatrices': take(k['inverseBindMatrices'])} for k in d['skins']]
images = [{**{k: x for k, x in im.items() if k != 'bufferView'}, 'bufferView': put(old[d['bufferViews'][im['bufferView']].get('byteOffset', 0):][:d['bufferViews'][im['bufferView']]['byteLength']])} for im in d['images']]
ids = {q['name']: i for i, q in enumerate(d['nodes'])}; anims = []
for c in clips:
    t = floats([i / c['fps'] for i in range(c['count'])], 'SCALAR'); a = {'name': c['name'], 'channels': [], 'samplers': []}
    for name, q in c['nodes'].items():
        for key, path, kind in (('t', 'translation', 'VEC3'), ('r', 'rotation', 'VEC4')):
            if key in q: a['channels'].append({'sampler': len(a['samplers']), 'target': {'node': ids[name], 'path': path}}); a['samplers'].append({'input': t, 'output': floats(q[key], kind), 'interpolation': 'LINEAR'})
    anims.append(a); print(c['name'], round(c['duration'], 2), '秒', c['count'], '格', len(a['channels']), '軌')
js = json.dumps({'asset': {'version': '2.0', 'generator': 'bird-town tools/make_hunt.py'}, 'scene': 0, 'scenes': d['scenes'], 'nodes': d['nodes'], 'meshes': meshes, 'skins': skins, 'images': images, **{k: d[k] for k in ('materials', 'textures', 'samplers') if k in d}, 'animations': anims, 'accessors': accs, 'bufferViews': views, 'buffers': [{'byteLength': len(out)}]}, ensure_ascii=False, separators=(',', ':')).encode(); js += b' ' * (-len(js) % 4)
dst.write_bytes(struct.pack('<4sIIII', b'glTF', 2, 28 + len(js) + len(out), len(js), 0x4E4F534A) + js + struct.pack('<II', len(out), 0x004E4942) + bytes(out)); print(dst.name, dst.stat().st_size)
subprocess.run([sys.executable, str(ROOT / 'tools/pack_glb.py'), str(dst), str(ROOT / 'cat/tabby-hunt.glb.js'), *[c['name'] for c in clips]], check=True)
