"""把 GLB 原檔轉成可以用 <script> 載入的文字檔(這樣直接點開 index.html 也能玩)。
用法: python3 tools/pack_glb.py 模型.glb cat/新貓.glb.js   然後照 cat/tabby.profile.js 寫一份設定,model 填 cat/新貓.glb.js"""
import base64, os, pathlib, sys
src, dst = pathlib.Path(sys.argv[1]), pathlib.Path(sys.argv[2]); key = os.path.relpath(dst, pathlib.Path(__file__).resolve().parent.parent).replace(os.sep, '/')
dst.write_text('// %s 原檔,只轉成文字格式,內容沒有改動。用 tools/pack_glb.py 產生。\n(window.PET=window.PET||{}).glb={...window.PET.glb,"%s":"%s"};\n' % (src.name, key, base64.b64encode(src.read_bytes()).decode()), encoding='utf-8'); print(key, dst.stat().st_size)
