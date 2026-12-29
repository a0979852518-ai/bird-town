"""把棕熊動作包裡的 Bear_Events.json 轉成可以用 <script> 載入的檔(內容不改,只拿掉遊戲用不到的 _Forward 和 Blender 影格)。
python3 tools/make_bear.py 解壓縮後的資料夾/Bear_Events.json bear/events.js
模型和動畫另外用 tools/pack_glb.py --model Bear_Motion.glb bear/brown.glb.js 片段名稱… 打包。"""
import json, pathlib, sys
d = json.loads(pathlib.Path(sys.argv[1]).read_text(encoding='utf-8-sig')); out = {}
for n, c in d['clips'].items():
    if n.endswith('_Forward'): continue
    out[n] = {'zh': c['label_zh'], 'T': c['duration_s'], 'loop': c['loop'], 'root': c['root_displacement_m'], 'yaw': c['root_yaw_deg']}
    if 'footfalls' in c: out[n].update(speed=c['reference_speed_mps'], stride_s=c['stride_s'], falls=[[f['bone'], f['time_s'], f['stance_s']] for f in c['footfalls']])
    if 'suggested_events' in c: out[n]['events'] = [{'id': e['event'], 'bone': e['bone'], 'window': e['window_s'], 't': e['time_s'], 'at': e['node_origin_m'], 'root': e['root_m'][2]} for e in c['suggested_events']]
pathlib.Path(sys.argv[2]).write_text('/* 由 Bear_Events.json 產生(tools/make_bear.py)。falls:[腳掌, 接觸地面的時間, 支撐多久];events:判定區間 window、接觸時間 t、骨頭那時的位置 at。單位是公尺和秒。 */\n(window.BEAR=window.BEAR||{}).events=' + json.dumps(out, ensure_ascii=False, separators=(',', ':')) + ';\n', encoding='utf-8')
print(len(out), '段動作')
