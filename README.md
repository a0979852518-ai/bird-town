# 禾雀鎮

自動運轉的 3D 台灣小鎮，是鳥類模擬遊戲的地圖。車輛、行人、紅綠燈和日夜都會自己運作。

GitHub Pages 開啟後，網址是 https://a0979852518-ai.github.io/bird-town/

## 操作

| 裝置 | 移動 | 旋轉 | 縮放 | 跟隨 |
|---|---|---|---|---|
| 手機 | 單指拖曳 | 雙指旋轉 | 雙指開合 | 點車或人 |
| 電腦 | 左鍵拖曳、WASD | 右鍵拖曳、Q／E | 滾輪 | 點車或人 |

左上的「顯示停棲點」會標出鳥可以站的位置：黃色是露出的樹枝，橘色是被葉子遮住的樹枝，藍色是電線。滾輪可以一路拉近到樹枝旁邊。

## 檔案

| 路徑 | 內容 |
|---|---|
| `index.html` | 整個遊戲。`<script id="sim">` 是地圖資料與模擬邏輯，`<script id="view">` 是畫面與操作 |
| `vendor/three.min.js` | three.js r128，只給本機測試用；網頁版從 CDN 載入 |
| `tools/test_sim.js` | 交通測試：`node tools/test_sim.js 3600`（數字是模擬秒數） |
| `tools/test_map.js` | 地圖測試：建築、步道、樹、停棲點、巡覽路線 |
| `tools/test_page.py` | 網頁測試：按每個按鈕，並用射線檢查停棲點真的在樹枝或電線上（需要 playwright） |

## 更新網站

直接改 `index.html`，跑完三個測試後推上 `main`，網站會自動更新。

## 給鳥模組用的資料

1 單位 = 1 公尺；x 往東、y 往上、z 往南。

### 停棲點 `SIM.perches`

樹枝約 3.7 萬個、電線約 1.4 萬個。每一個是：

| 欄位 | 意思 |
|---|---|
| `x` `y` `z` | 鳥腳踩的位置，也就是枝條或電線的上緣 |
| `a` | 枝條走向（弧度，`Math.atan2(dx, dz)`）。鳥通常橫著抓，身體朝 `a + Math.PI / 2` 或反方向 |
| `r` | 枝條半徑（公尺），可以用來挑鳥抓得住的粗細 |
| `on` | `'樹枝'` 或 `'電線'` |
| `open` | `true` 表示頭頂沒有葉子遮住 |
| `tree` / `wire` | 屬於第幾棵樹（`SIM.trees`）或第幾段電線（`SIM.wires`） |

找附近的停棲點（由近到遠）：

```js
const spots = SIM.nearPerches(bird.x, bird.y, bird.z, 20);   // 20 公尺內
const spot = spots.find(p => p.on === '電線');
```

### 其他

- `SIM.solids`：建築碰撞框（`x0 x1 y0 y1 z0 z1`）。
- `SIM.trees`、`SIM.kinds`：每棵樹的位置、大小、角度、樹種，以及樹種的樹枝骨架。
- `SIM.wireAt(SIM.wires[i], k, t)`：第 i 段第 k 條電線（0 到 4）在 t（0 到 1）處的中心點。
- `SIM.cars`、`SIM.peds`：車輛和行人的即時位置。
- `SIM.T.hour`：遊戲內時刻（0 到 24）。
- `TOWN.scene`、`TOWN.cam`：three.js 的場景與鏡頭。

葉子會隨風晃動，樹枝和電線不會動，所以停棲點是固定的。

## 效能

- 105 公尺內最多 130 棵樹用完整枝葉，其餘用簡化樹形；看不到的樹不畫。
- 跟不上約 46 FPS 時會自動逐級降低畫質。

## 授權

交通核心改寫自 [RoadTrafficSimulator](https://github.com/volkhin/RoadTrafficSimulator)（MIT，Copyright (C) 2014 Artem Volkhin），完整授權聲明在 `index.html` 裡。樹木的分枝生長法改寫自 [EZ-Tree](https://github.com/dgreenheck/ez-tree)（MIT，Copyright (c) 2024 Daniel Greenheck）。three.js 也是 MIT 授權。
