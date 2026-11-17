# GeoCity Asset Bible v1

## Purpose
Defines the visual standard for all GeoCity assets.

`GeoCity_Art_Direction_v1.md` 是地形、建築與人物共同遵循的上位美術規範；本文件負責各素材類型的尺寸、命名、零件與輸出細節。若兩者對光源、色階、陰影、透視或邊緣處理的描述不一致，應先依上位規範校正，再更新本文件的類型細則。固定驗收入口為 `asset-pipeline/img2threejs/shared/art-direction-comparison.html`，保存版位於 `asset-pipeline/img2threejs/shared/review/art-direction-comparison.png`。

## Global Style
- Educational city builder
- Modern Taiwan
- Semi-realistic
- Hand-painted
- High resolution
- Black background

共同方向為「手繪台灣地景上的等角城市模型」：地形保留繪製顆粒，建築維持清楚量體，人物保留半寫實敘事比例；三者共用左上暖主光、冷色補光、右下短接觸陰影、深青灰暗部及暖灰白亮部上限。

正式遊戲依高程分別校正平原、丘陵與山地，丘陵及山地逐級降低彩度與亮度；水域維持較高彩度。災害覆蓋色不得烘焙進地形素材，統一由執行期的豪雨鋼藍、洪水青藍、颱風琥珀橙、土石流土褐、落石岩褐與地震磚紅調色盤繪製。

## Camera (Locked)
- True isometric projection
- Fixed 45° view
- Camera never rotates
- Camera distance never changes
- Same perspective for every asset

## Tile Standard
- One square buildable tile
- Entire tile visible
- Tile centered
- No clipping
- No cropping
- Tile occupies about 50–55% of the canvas
- Leave 20–25% empty black border on every side

## Presentation
- Studio product render
- Floating architectural diorama
- Catalog product photography
- Not cinematic
- Not close-up

## Lighting
- Soft daylight
- Soft shadows
- Ambient occlusion
- Consistent light direction

## Restrictions
- No text
- No labels
- No logos
- No watermark
- No UI
- No people
- No fantasy

## 程序化 3D 試作素材

- 正式遊戲用的程序化離線渲染 PNG 統一放置於 `assets/buildings/procedural-3d/`；原始參考圖集中於 `assets/buildings/source/` 作為備援，舊版成品則封存於 `assets/archive/`，不得混入正式載入路徑。

- `img2threejs` 試作只用於離線建模與渲染；正式遊戲仍以 `Canvas 2D` 載入透明 PNG。
- 程序化模型必須保留命名零件階層，並以 `THREE.Group` 保存主樓、塔架、天線、能源設備及監測儀器等可編輯結構。
- 遊戲用輸出固定為 `1024 × 768`、透明背景、正交相機、約 `45°` 方位角及 `35°` 俯角，統一讀取 `asset-pipeline/img2threejs/shared/render-standard.js`。
- 主光由左上方照射，搭配冷色補光、柔和環境光及短接觸陰影；不得讓高塔或欄杆長陰影擴大素材有效寬度。
- 所有素材使用底部中央錨點；模型只可調整相機垂直注視高度，不可自行改變畫布、相機方向、光源與陰影參數。
- 試作素材須另外以 `64 px`、`72 px`、`90 px` 檢查輪廓，確保主要功能零件可辨識。
- 素材需保留原始圖片作為 fallback；只有通過地圖與建設卡實機檢查後，才優先載入新輸出。
- 正式地圖繪製由 `buildingVisualStyles` 統一加入低飽和類型色底座外緣；地圖邊色與都發局識別色分離管理，使用 `0.56` 透明度與 `2 px` 線寬。不得再依素材透明度疊加常駐粗剪影；建築外緣由模型量體、左上受光、色面交界與短接觸陰影形成。選取、災害定位、聯動及修復回饋的情境輪廓維持最上層。
- 十種程序化建築在離線渲染前統一經過 `applyIllustratedBuildingMaterials()`：一般表面彩度乘以 `0.82`、功能識別色乘以 `0.94`，依零件名稱加入最多約 `±2％` 明度差，並提高一般材質粗糙度；水面、玻璃、太陽能板與金屬保留各自材質性質。
- 類型色為：住宅藍 `#4C83A6`、商業金 `#C28A2C`、工業磚紅 `#9A514A`、觀光紫 `#8A6DA2`、生態綠 `#3F8A62`、避難靛 `#6676B9`、擋土牆棕 `#8A6A4A`、滯洪池水藍 `#3A86A8`、監測站鋼藍 `#46738F`、綠地草綠 `#65A157`。類型色只作輔助辨識，灰階時仍須能由形狀與設備區分。
- 陸地顯示統一將彩度降至 `90％`、對比降至 `97％`；河流、近海與河口使用 `104％` 彩度與 `99％` 對比，維持水陸辨識，不改透明邊界及等角錨點。人物由 `asset-pipeline/portraits/source-original/` 的未校色來源批次輸出，使用 `warm-cool-paper-v1` 的 `78％` 彩度、`91％` 對比、暖明部、冷暗部與 `±2％` 淡紙紋；正式介面不得重複使用 CSS 濾鏡。
- 立繪來源檔只可存放於 `asset-pipeline/portraits/source-original/`，不得直接覆寫。執行 `npm run assets:render-harmonized-portraits` 後輸出至 `assets/portraits/`，必須保留原尺寸、檔名、Alpha 透明格式與母檔輸出路徑；代表人物的舊版校色比較檔輸出至 `asset-pipeline/portraits/review/`，不供遊戲載入。
- `assets/terrain/`、`assets/buildings/procedural-3d/`、`assets/portraits/` 與 `assets/ui/badges/` 是高解析母檔，不直接作為一般瀏覽器的首選載入來源。執行 `npm run assets:runtime` 後，於 `assets/runtime/` 產生遊戲顯示尺寸的衍生 PNG：地形 `768 × 512`、建築 `512 × 384`、故事立繪 `384 × 576`、徽章 `128 × 128`。縮圖必須保留 Alpha、檔名與錨點比例，並由 `manifest.json` 記錄來源摘要及縮減量；不得以縮圖反向覆寫母檔。
- 正式 Web 遊戲優先載入 `assets/runtime/`。高解析建築來源只保留為載入失敗時的備援與素材驗收用途；每次地形、建築、立繪或徽章母檔更新後，必須重新執行 `npm run assets:runtime` 及 `npm run test:assets`。
- 地圖透明畫布倍率為：住宅、商業、工業、觀光、生態保護區 `0.82`；避難中心、滯洪池、防災監測站 `0.98`；擋土牆、綠地公園 `0.90`。殘破地基不套用此倍率與類型色。

### 防災監測站試作

- 正式輸出：`防災監測站-3d.png`。
- 原始備份：`assets/buildings/source/防災監測站.png`。
- 保留主樓、高塔、衛星碟、太陽能板及主要監測儀器。
- 排除外圍道路、車輛、完整圍牆及大部分景觀，以小型混凝土底座維持地塊銜接。
- 地圖顯示以 `98％` 透明畫布寬度及底部中央錨點為基準；卡片使用完整顯示而非裁切填滿。
- 牆面使用暖灰米色、深灰防水屋頂及低彩度藍灰飾帶；以面板接縫、窗面反光、短磨耗線與設備色差增加半寫實層次，不使用照片紋理。
- 太陽能板必須保留淺色格線及支腳，衛星碟保留金屬外圈，確保縮至遊戲尺寸時仍能辨識設施用途。
- 重損輸出為 `防災監測站-3d-damaged.png`，沿用相同相機、畫布、比例與底部錨點。

### 避難中心

- 正式輸出：`assets/buildings/procedural-3d/避難中心-3d.png`。
- 使用 `1024 × 768` 透明畫布、固定正交等角相機與底部中央錨點。
- 保留三層混凝土主樓、中央入口、綠色避難標誌、橘色樓層飾帶、屋頂太陽能板、物資棚及儲水槽。
- 移除完整道路、車輛、大部分圍牆與重複植栽，避免在單格地圖內產生擁擠感。
- 單張參考圖未顯示的背面與遮蔽區域屬近似重建；`assets/buildings/source/避難中心.png` 必須保留為 fallback。
- 重損輸出為 `assets/buildings/procedural-3d/避難中心-3d-damaged.png`，以歪斜太陽能板、下垂入口雨遮、物資棚屋頂變形、飾帶缺損及牆面裂痕表達損害；不得加入煙霧、火焰或擴大原有輪廓。
- 耐久度 `1～40` 顯示重損版，`41～100` 顯示正常版，耐久度 `0` 顯示殘破地基。

### 滯洪池

- 正式輸出：`assets/buildings/procedural-3d/滯洪池-3d.png`。
- 保留中央水池、草坡、混凝土擋牆、三個排水管口、泵房、控制閘及連續安全欄杆。
- 移除完整道路、外圍街廓、路口、大量植栽與重複街道家具。
- 水面波紋使用離線幾何細節，不在正式遊戲載入動態水面 shader。
- 地圖顯示使用 `98％` 透明畫布寬度與底部中央錨點；`assets/buildings/source/滯洪池.png` 保留為 fallback。
- 重損輸出為 `assets/buildings/procedural-3d/滯洪池-3d-damaged.png`，以低水位混濁水面、泥沙、擋牆裂縫、泵房與控制閘歪斜、局部欄杆缺損表達損害。
- 耐久度 `1～40` 顯示重損版，`41～100` 顯示正常版，耐久度 `0` 顯示殘破地基。

### 擋土牆

- 正式輸出：`assets/buildings/procedural-3d/擋土牆-3d.png`。
- 保留三階鋼筋混凝土牆體、面板接縫、規律排水孔、平台欄杆與上方植被坡地。
- 移除道路、路口、路燈、完整外圍圍欄與密集森林，避免高牆素材超出單格。
- 地圖顯示使用 `90％` 透明畫布寬度與底部中央錨點；`assets/buildings/source/擋土牆.png` 保留為 fallback。
- 重損輸出為 `assets/buildings/procedural-3d/擋土牆-3d-damaged.png`，以牆面裂縫、外露鋼筋、局部欄杆缺失、崩落土石與坡面滑動表達損害。
- 耐久度 `1～40` 顯示重損版，`41～100` 顯示正常版，耐久度 `0` 顯示殘破地基。
- 地下錨定與牆後排水路徑無法由單張參考圖判定，不納入可見模型。
- No medieval
- No sci-fi

### 綠地公園

- 正式輸出：`assets/buildings/procedural-3d/綠地公園-3d.png`。
- 保留中央池塘與木橋、環形步道、涼亭、遊戲區、座椅及周邊樹群。
- 移除完整道路、路口、入口門柱與過密植栽，使中央公共空間在小尺寸下仍可辨識。
- 地圖顯示使用 `90％` 透明畫布寬度與底部中央錨點；`assets/buildings/source/綠地公園.png` 保留為 fallback。
- 重損輸出為 `assets/buildings/procedural-3d/綠地公園-3d-damaged.png`，以混濁低水位、斷裂木橋、歪斜涼亭、倒伏樹木與枯黃草地表達損害。
- 耐久度 `1～40` 顯示重損版，`41～100` 顯示正常版，耐久度 `0` 顯示殘破地基。
- 單張參考圖遮蔽區與背面採風格一致的近似幾何，不視為精確測繪模型。

### 生態保護區

- 正式輸出：`assets/buildings/procedural-3d/生態保護區-3d.png`。
- 保留大片濕地水域、彎曲高架木棧道、觀察塔、蘆葦、岸邊岩石與較密樹群。
- 移除道路、路口、入口棚與重複告示牌，突出自然保育而非都市公園語意。
- 地圖顯示使用 `82％` 透明畫布寬度與底部中央錨點；`assets/buildings/source/生態保護區.png` 保留為 fallback。
- 重損輸出為 `assets/buildings/procedural-3d/生態保護區-3d-damaged.png`，以混濁低水位、斷裂棧道、傾斜觀察塔、枯黃蘆葦與倒伏樹木表達損害。
- 耐久度 `1～40` 顯示重損版，`41～100` 顯示正常版，耐久度 `0` 顯示殘破地基。
- 單張參考圖未呈現的塔樓背面與棧道下方結構採近似重建。

### 觀光區

- 正式輸出：`assets/buildings/procedural-3d/觀光區-3d.png`。
- 保留山體瀑布、山頂亭、景觀池、拱橋、入口商店、廣場與賞花樹木。
- 移除完整道路、人物、密集招牌與重複小物，避免主景在單格地圖中被淹沒。
- 地圖顯示使用 `82％` 透明畫布寬度與底部中央錨點；`assets/buildings/source/觀光區lv1_1.png` 保留為 fallback。
- 山體背面、室內與瀑布水流為風格化近似，不使用遊戲執行期動態水面。
- 重損輸出為 `assets/buildings/procedural-3d/觀光區-3d-damaged.png`，以混濁水景、斷裂步道、歪斜亭頂、受損遮棚與焦黑地表表達損害。
- 耐久度 `1～40` 顯示重損版，`41～100` 顯示正常版，耐久度 `0` 顯示殘破地基。

### 住宅區

- 正式輸出：`assets/buildings/procedural-3d/住宅區-3d.png`。
- 保留四棟二層住宅、三種屋頂色、前院綠籬、中央庭園、噴水池與十字步道。
- 移除完整道路與車輛，以緊湊街廓降低相鄰建築擁擠感。
- 地圖顯示使用 `82％` 透明畫布寬度與底部中央錨點；`assets/buildings/source/Residential Zone Lv1.png` 保留為 fallback。
- 台灣街區細節包含屋頂水塔、遮雨棚、冷氣外機、屋面接縫與較高密度的前院綠化；不加入品牌、門牌或可讀文字。
- 重損輸出為 `assets/buildings/procedural-3d/住宅區-3d-damaged.png`，以位移屋頂、破窗、傾倒水塔、斷裂遮雨棚、倒伏樹木與道路裂痕表達損害。
- 耐久度 `1～40` 顯示重損版，`41～100` 顯示正常版，耐久度 `0` 顯示殘破地基。

### 商業區

- 正式輸出：`assets/buildings/procedural-3d/商業區-3d.png`。
- 保留三棟二層店面、玻璃櫥窗、藍綠紅遮棚、屋頂機組與中央停車區。
- 移除完整道路與大型招牌，以店面色塊維持小尺寸辨識度。
- 地圖顯示使用 `82％` 透明畫布寬度與底部中央錨點；`assets/buildings/source/commercial Zone Lv1.png` 保留為 fallback。
- 台灣街區細節包含騎樓柱、直式招牌、遮雨棚、屋頂水塔、室外冷氣與停車格；招牌只使用色塊，不放可讀文字或商標。
- 重損輸出為 `assets/buildings/procedural-3d/商業區-3d-damaged.png`，以破損店面、垂落遮雨棚、歪斜招牌、屋頂位移、積泥與碎片表達損害。
- 耐久度 `1～40` 顯示重損版，`41～100` 顯示正常版，耐久度 `0` 顯示殘破地基。

### 工業區

- 正式輸出：`assets/buildings/procedural-3d/工業區-3d.png`。
- 保留三座廠房、兩座儲槽、處理塔、管線與貨櫃堆場。
- 移除完整道路、卡車與外圍圍牆，避免設備輪廓超出單格。
- 地圖顯示使用 `82％` 透明畫布寬度與底部中央錨點；`assets/buildings/source/Industrial Zone Lv1.png` 保留為 fallback。
- 台灣工業街廓細節包含藍綠鐵皮屋頂、屋脊線、屋頂水塔、外露冷氣、黃黑警示、儲槽梯具及貨櫃堆場。
- 重損輸出為 `assets/buildings/procedural-3d/工業區-3d-damaged.png`，以屋頂位移、破窗、傾倒水塔與煙囪、斷裂管線、儲槽偏斜及污染外洩表達損害。
- 耐久度 `1～40` 顯示重損版，`41～100` 顯示正常版，耐久度 `0` 顯示殘破地基。

### 發展區升級素材

- 住宅、商業、工業及觀光的 `Lv2／Lv3` 必須由目前程序化 `Lv1` 模型延伸；來源目錄中的舊版 `Lv2／Lv3` 不得載入正式遊戲，也不得作為 fallback。
- 四種模型工廠使用 `level: 1｜2｜3` 參數，共用相機、材質、左上光源、接觸陰影、底座尺寸與底部中央錨點。
- 正式輸出位於 `assets/buildings/procedural-3d/`，命名為 `{建築}-lv2-3d.png` 與 `{建築}-lv3-3d.png`；尺寸一律為 `1024 × 768` 透明 PNG。
- `Lv2` 採局部增建；`Lv3` 可增加高度及核心設施，但不得加入完整街廓、地塊外道路、車輛、煙霧、動畫或文字招牌。
- 地圖顯示寬度沿用 `82％` 上限，三等級不得改變底部錨點或遮住相鄰建築。
- 耐久 `41～100` 顯示實際等級素材；耐久 `1～40` 暫用同類型現有重損素材；耐久 `0` 使用殘破地基。修復後恢復原等級，倒塌不清除等級資料。
- 每次調整升級模型後，需產出三等級並排檢查與 `64／72／90 px` 縮小預覽。

## Terrain
- Plain
- Hill
- Mountain
- River
- Coast

## Buildings
Residential Lv1–Lv5
Commercial Lv1–Lv5
Industrial Lv1–Lv5
Disaster Prevention Center
Geological Survey Center
Weather Station
Seismic Station
Eco Park
Hospital
School
Fire Station
Police Station

## Master Prompt v5
Generate ONE complete isometric game asset.
Never crop the asset.
Center the asset.
Use a far camera.
Use a very wide framing.
The asset occupies about 50–55% of the canvas.
Leave 20–25% empty black border on every side.
True isometric projection.
Fixed 45-degree view.
Modern Taiwanese city.
Professional city-builder art.
Hand-painted.
Semi-realistic.
Black background.
No text.
No UI.
No watermark.
