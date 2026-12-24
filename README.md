# 禾雀鎮

自動運轉的 3D 台灣小鎮，是鳥類模擬遊戲的地圖。車輛、行人、紅綠燈和日夜都會自己運作。

GitHub Pages 開啟後，網址是 https://a0979852518-ai.github.io/bird-town/

## 操作

| 裝置 | 移動 | 旋轉 | 縮放 | 跟隨 |
|---|---|---|---|---|
| 手機 | 單指拖曳 | 雙指旋轉 | 雙指開合 | 點車或人 |
| 電腦 | 左鍵拖曳、WASD | 右鍵拖曳、Q／E | 滾輪 | 點車或人 |

## 檔案

| 路徑 | 內容 |
|---|---|
| `index.html` | 整個遊戲。`<script id="sim">` 是地圖資料與模擬邏輯，`<script id="view">` 是畫面與操作 |
| `vendor/three.min.js` | three.js r128，只給本機測試用；網頁版從 CDN 載入 |
| `tools/test_sim.js` | 交通測試：`node tools/test_sim.js 3600`（數字是模擬秒數） |
| `tools/test_page.py` | 網頁測試：在模擬手機畫面裡操作每個按鈕（需要 playwright） |

## 更新網站

直接改 `index.html`，跑完兩個測試後推上 `main`，網站會自動更新。

## 座標與可用資料

- 1 單位 = 1 公尺；x 往東、y 往上、z 往南。
- `SIM.solids`：建築碰撞框（`x0 x1 y0 y1 z0 z1`）。
- `SIM.trees`、`SIM.poles`、`SIM.wires`、`SIM.lamps`：樹、電線桿、電線、路燈的位置。
- `SIM.cars`、`SIM.peds`：車輛和行人的即時位置。
- `SIM.T.hour`：遊戲內時刻（0 到 24）。
- `TOWN.scene`、`TOWN.cam`：three.js 的場景與鏡頭。

## 授權

交通核心改寫自 [RoadTrafficSimulator](https://github.com/volkhin/RoadTrafficSimulator)（MIT，Copyright (C) 2014 Artem Volkhin），完整授權聲明在 `index.html` 裡。three.js 也是 MIT 授權。
