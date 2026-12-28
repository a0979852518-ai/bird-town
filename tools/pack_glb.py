"""把 GLB 原檔轉成可以用 <script> 載入的文字檔(這樣直接點開 index.html 也能玩)。
整隻貓:   python3 tools/pack_glb.py 模型.glb cat/新貓.glb.js            然後照 cat/tabby.profile.js 寫一份設定,model 填 cat/新貓.glb.js
追加動作: python3 tools/pack_glb.py 動作.glb cat/新動作.glb.js 片段名稱…  只留骨架和指定的動畫(關鍵影格一個位元組都不改),模型和貼圖共用原本那份;設定裡的 extra 加上這個檔"""
import base64, json, os, pathlib, struct, sys
src, dst, want = pathlib.Path(sys.argv[1]), pathlib.Path(sys.argv[2]), sys.argv[3:]
key = os.path.relpath(dst, pathlib.Path(__file__).resolve().parent.parent).replace(os.sep, '/')
data, note = src.read_bytes(), '原檔,只轉成文字格式,內容沒有改動'
if want:
    n = struct.unpack('<I', data[12:16])[0]; d = json.loads(data[20:20 + n]); raw = data[28 + n:]; out = bytearray(); views, accs, seen = [], [], {}
    SIZE = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4, 'MAT4': 16}; WIDE = {5120: 1, 5121: 1, 5122: 2, 5123: 2, 5125: 4, 5126: 4}
    def take(i):
        if i not in seen:
            a = dict(d['accessors'][i]); v = d['bufferViews'][a['bufferView']]; w = SIZE[a['type']] * WIDE[a['componentType']]; assert v.get('byteStride', w) == w
            at = v.get('byteOffset', 0) + a.get('byteOffset', 0); size = w * a['count']; views.append({'buffer': 0, 'byteOffset': len(out), 'byteLength': size}); out.extend(raw[at:at + size]); out.extend(b'\0' * (-len(out) % 4)); a['bufferView'] = len(views) - 1; a.pop('byteOffset', 0); accs.append(a); seen[i] = len(accs) - 1
        return seen[i]
    clips = []
    for name in want:
        a = next(a for a in d['animations'] if a['name'] == name)
        clips.append({'name': name, 'channels': a['channels'], 'samplers': [{**s, 'input': take(s['input']), 'output': take(s['output'])} for s in a['samplers']]})
    nodes = [{k: v for k, v in q.items() if k not in ('mesh', 'skin')} for q in d['nodes']]
    js = json.dumps({'asset': d['asset'], 'scene': 0, 'scenes': d['scenes'], 'nodes': nodes, 'animations': clips, 'accessors': accs, 'bufferViews': views, 'buffers': [{'byteLength': len(out)}]}, ensure_ascii=False, separators=(',', ':')).encode(); js += b' ' * (-len(js) % 4)
    data = struct.pack('<4sIIII', b'glTF', 2, 28 + len(js) + len(out), len(js), 0x4E4F534A) + js + struct.pack('<II', len(out), 0x004E4942) + bytes(out); note = '裡的動畫 %s,關鍵影格沒有改動,模型和貼圖共用 cat/tabby.glb.js' % '、'.join(want)
dst.write_text('// %s %s。用 tools/pack_glb.py 產生。\n(window.PET=window.PET||{}).glb={...window.PET.glb,"%s":"%s"};\n' % (src.name, note, key, base64.b64encode(data).decode()), encoding='utf-8'); print(key, dst.stat().st_size)
