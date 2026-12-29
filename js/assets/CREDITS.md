# 素材與函式庫來源

`js/assets/*.js` 由 `tools/build-assets.js` 從下列來源下載、轉成 base64。角色與動物只保留用到的動畫。

| 內容 | 作者 | 授權 | 來源 |
|------|------|------|------|
| 建築、樹、石頭、道具 | Kay Lousberg（KayKit Medieval Hexagon Pack） | CC0 1.0 | <https://github.com/KayKit-Game-Assets/KayKit-Medieval-Hexagon-Pack-1.0> |
| 角色與動畫 | Kay Lousberg（KayKit Character Pack: Adventurers） | CC0 1.0 | <https://github.com/KayKit-Game-Assets/KayKit-Character-Pack-Adventures-1.0> |
| 綿羊 | Quaternius | CC0 1.0 | <https://poly.pizza/m/rgJXF570ZK> |
| 鹿 | Quaternius | CC0 1.0 | <https://poly.pizza/m/tQdzbZ1Cmw> |
| 馬 | Quaternius | CC0 1.0 | <https://poly.pizza/m/qvTrSG9pZF> |
| 野豬（用豬模型染色） | Quaternius | CC0 1.0 | <https://poly.pizza/m/u35l6uP5vj> |
| `js/vendor/`（three.js r147、GLTFLoader、SkeletonUtils） | three.js authors | MIT | <https://github.com/mrdoob/three.js> |

## 字型

`fonts/JetGothic-TW.woff2`（杰黑體台版 0.60，原檔未修改）：Transparence1，SIL OFL 1.1（[授權全文](LICENSE-jetgothic.txt)），
來源 <https://github.com/Transparence1/JetGothic>。保留字型名稱 JetGothic：若裁字或修改字形，必須改用其他名稱。

## 背景音樂

| 曲目 | 作者 | 授權 | 來源 | 處理 |
|------|------|------|------|------|
| 和平曲 `music/bards-tale.ogg`（Medieval: The Bard's Tale，循環版） | RandomMind | CC0 1.0 | <https://opengameart.org/content/medieval-the-bards-tale> | 由 WAV 轉成 OGG |
| 戰鬥曲 `music/war-theme.ogg`（War Theme，`war theme.ogg`） | Spring Spring | CC0 1.0 | <https://opengameart.org/content/war-theme> | 原檔 |

城牆、城門、攻城器械、武器、漿果叢等沒有對應素材的部分，由 `js/view3d/` 以幾何圖形組成。
