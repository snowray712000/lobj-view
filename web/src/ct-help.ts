// CT 分頁的新手教學：每個控制項群組旁的「?」開它那一節，標題列的「?」顯示全部。
// 每一節固定是「是什麼 / 什麼時候用 / 怎麼用」。內容長，不放在 i18n.ts。改介面時記得一起改這裡。

import { getLang, onLangChange, type Lang } from './i18n';

const TOPICS = ['open', 'series', 'layout', 'proj', 'window', 'view', 'overlay', 'iso', 'vr', 'rt', 'dose', 'tags'] as const;
type Topic = (typeof TOPICS)[number];

interface Section {
  title: string;
  what: string;
  when: string;
  how: string;
}

interface Help {
  all: string;
  intro: string;
  heads: [string, string, string];
  topics: Record<Topic, Section>;
}

const li = (...items: string[]) => `<ul>${items.map((s) => `<li>${s}</li>`).join('')}</ul>`;

const zh: Help = {
  all: '新手教學',
  intro:
    '<p>CT（電腦斷層）是一疊人體橫切面的影像。每個點的數值叫 <b>HU</b>，代表組織的密度：空氣約 −1000、脂肪約 −100、水 0、軟組織約 20–60、骨頭 300 以上。</p>' +
    '<p><b>第一次使用，照這四步：</b></p><ol><li>開一個放 DICOM 檔的資料夾。</li><li>用滑鼠滾輪一張張看。</li><li>按「肺」「縱膈」「骨」切換明暗，看不同組織。</li><li>想看立體位置就按「MPR 三平面」。</li></ol>' +
    '<p>每組按鈕旁的 <b>?</b> 可單獨看那一節。本工具供觀察與研究，不能當作診斷依據。</p>',
  heads: ['是什麼', '什麼時候用', '怎麼用'],
  topics: {
    open: {
      title: '開啟資料夾',
      what: '<p>選要看的資料夾。CT 通常一張切片是一個 <code>.dcm</code> 檔，整個資料夾合起來才是一次掃描，所以這裡開的是<b>資料夾</b>。</p>',
      when: '<p>一開始，以及要換下一位病人或另一次掃描時。</p>',
      how: li(
        '雙擊下方的 📁 進入子資料夾；📦 是 zip，一樣雙擊（只讀得到副檔名是 <code>.dcm</code> 或 <code>.mha</code> 的檔）。',
        '研究資料常用的 <code>.mha</code>（MetaImage）也能開，一個檔就是一整組影像。',
        '「↑ 上一層」回上層；「瀏覽…」開選擇視窗，可以釘選常用資料夾。',
        '知道路徑的話貼進輸入框，按 Enter 或「前往」。',
        '畫面說「沒有 DICOM 影像」時，通常影像在更裡面的子資料夾（例如 <code>CT</code>）。',
      ),
    },
    series: {
      title: '序列與切片',
      what: '<p><b>序列</b>（series）是同一次掃描設定下的一組影像；一個資料夾可能有好幾組。<b>切片</b>是其中的某一張。</p>',
      when: '<p>資料夾裡有多組影像（例如不同重建方式、定位像）時選序列；要快速跳到某個高度時拉切片滑桿。</p>',
      how: li(
        '選單顯示「序列編號 · 種類 · 名稱（張數）」，預設是張數最多的那組。',
        '切片第 1 張通常最靠近頭，往後往腳的方向。',
        '也可用滾輪、方向鍵（一張）、PageUp / PageDown（十張）、Home / End（頭尾）。',
      ),
    },
    layout: {
      title: '版面：單張 / MPR / 3D',
      what:
        li(
          '<b>單張</b>：原始的橫切面，一次看一張。',
          '<b>MPR 三平面</b>：同一份資料重新切成軸切面（由下往上看）、冠狀面（正面看）、矢狀面（側面看）。',
          '<b>3D 等值面</b>：把某個密度的表面做成立體模型。',
          '<b>3D 體繪製</b>：整組資料當成半透明立體來看。',
        ),
      when: '<p>仔細看細節用單張；想知道病灶或骨頭上下左右延伸到哪裡用 MPR；想看整體外形用 3D。</p>',
      how: li(
        'MPR 裡在任一面<b>點一下</b>，三個面一起跳到那一點。',
        '彩色十字線代表另外兩個面的位置：紅＝軸切面、綠＝冠狀面、藍＝矢狀面。',
        '右上角 ⛶ 把那一面放大，再按一次還原。',
        '畫面邊緣的字母是方向：R 病人右、L 左、A 前、P 後、S 頭、I 腳。<b>畫面左邊是病人的右邊</b>。',
        '切到 MPR 或 3D 會下載整組切片，第一次要等一下。',
      ),
    },
    proj: {
      title: '投影：MIP / MinIP / 平均',
      what:
        '<p>把一段厚度內的多張影像壓成一張。</p>' +
        li('<b>MIP</b>：每個位置取最亮（最密）的值。', '<b>MinIP</b>：取最暗的值。', '<b>平均</b>：取平均值，雜訊較少。'),
      when: li(
        '找肺裡的小結節、看血管走向：MIP（搭配「肺」視窗，厚度 5–10 mm 起）。',
        '看氣管、支氣管、肺氣腫：MinIP。',
        '影像太粗糙、顆粒多：平均。',
        '一般看片保持「無」。',
      ),
      how: li(
        '從選單選方式，再用「投影厚度」滑桿調要壓多厚。',
        '厚度越大，看到的範圍越多，但前後重疊也越難分辨。',
        '單張和 MPR 版面都能用。',
      ),
    },
    window: {
      title: '視窗（明暗與對比）：C / W',
      what:
        '<p>CT 的數值範圍很大，螢幕的灰階有限，所以只挑一段範圍顯示，叫做「視窗」。<b>C</b>（中心）是中間灰對應的 HU；<b>W</b>（寬度）是黑到白涵蓋多少 HU。只改顯示，不改資料。</p>',
      when: '<p>要看的組織一片全黑、全白或分不出深淺時。看不同部位就換不同視窗。</p>',
      how:
        '<table><tr><th>按鈕</th><th>C / W</th><th>看什麼</th></tr><tr><td>肺</td><td>−600 / 1500</td><td>肺紋理、結節、氣道</td></tr><tr><td>縱膈</td><td>40 / 400</td><td>心臟、血管、淋巴結、腹部等軟組織</td></tr><tr><td>骨</td><td>400 / 1800</td><td>骨折、骨質</td></tr><tr><td>腦</td><td>40 / 80</td><td>腦組織的細微差異（頭部掃描）</td></tr></table>' +
        li(
          '「WINDOW1」「檔案」之類的按鈕是掃描儀器存在檔案裡的建議值。',
          '在影像上按住左鍵拖曳：往右 W 變大（對比變柔和），往下 C 變大（畫面變暗）。',
          '也可直接在 C、W 欄位輸入數字。',
        ),
    },
    view: {
      title: '滑鼠、觸控與重設縮放',
      what: '<p>在影像上移動、放大、讀數值的操作。</p>',
      when: '<p>要看局部細節，或想知道某一點的密度（例如分辨液體、脂肪、鈣化）。</p>',
      how: li(
        '縮放：Ctrl + 滾輪，平板用兩指捏合。',
        '平移：右鍵拖曳、或按住 Shift 拖曳。',
        '讀值：滑鼠停在一點上，左下角顯示像素座標與 HU。',
        '「重設縮放」或雙擊影像：大小與位置還原（不會改視窗）。',
      ),
    },
    overlay: {
      title: "劑量疊圖（.mha）",
      what: "<p>把劑量用顏色疊在影像上：藍色低、紅色高。影像與劑量都是 MetaImage（<code>.mha</code>）檔；一個 <code>.mha</code> 就是整個 3D 影像。</p>",
      when: "<p>看研究資料集（例如模擬劑量）裡，某個射束段的劑量落在身體哪裡。</p>",
      how:
        li(
          "開影像所在的資料夾（例如 <code>image</code>）；檔名含 <code>dose</code> 的是劑量檔，放在同一層、<code>dose/</code> 子資料夾或旁邊的 <code>dose/</code> 都找得到，找到才會出現這組控制項。",
          "選「單一射束段」後拉滑桿換檔；「全部相加」是把同一組（<code>_CP</code> 前面的名稱相同）加起來。",
          "顏色是相對於目前這份劑量的最大值；把游標移到影像上可讀數值與百分比（單位依檔案而定）。",
          "只疊在單張與 MPR 的切面上；開投影（MIP 等）時不顯示。",
        ) + "<p>相加時每個射束段的權重相同，不是治療計畫劑量，不能用於臨床。</p>",
    },
    iso: {
      title: '3D 等值面',
      what: '<p>把「HU 大於等於某個數值」的區域包成一層表面，做成 3D 模型。用顯示卡計算（GPU marching cubes）。</p>',
      when: '<p>想看骨架或體表的立體外形、要把模型拿到「檢視」分頁處理或匯出時。</p>',
      how:
        li(
          '<b>閾值</b>：按「骨」(300)、「皮膚」(−300)、「肺」(−500) 會直接產生；也可自己填數字再按「產生（GPU）」。閾值越高，留下的東西越密、越少。「肺」的結果會連體表一起出現。',
          '<b>面內解析度</b>：1/1 最細但最慢、檔案最大；1/2 適合一般觀看；1/4 快速預覽。網格太大時改小一點。',
          '<b>只留最大的一塊</b>：去掉床板和雜點；但沒有相連的骨頭（例如鎖骨）也可能一起被去掉。改了要重新產生。',
          '拖曳旋轉、滾輪縮放、右鍵拖曳平移。',
          '<b>下載 .ply</b>：存到你這台電腦，單位是 mm。<b>存到這個資料夾</b>：存在伺服器的 CT 資料夾（需在本機或已登入；zip 內不行；不會覆蓋舊檔），接著按出現的連結到檢視分頁開啟。',
        ) + '<p>無法使用時：請用支援 WebGPU 的瀏覽器，並以 <code>localhost</code> 或 https 開啟。狀態列若寫「軟體模擬」，表示沒有用到實體顯卡，會比較慢。</p>',
    },
    vr: {
      title: '3D 體繪製',
      what: '<p>不先做表面，直接把整組切片當成半透明的立體來看：每個 HU 值給一種顏色和不透明度，沿視線疊起來。</p>',
      when: '<p>想看骨架、體表、肺內血管的整體樣子，又不想為每個閾值重新產生模型時。要匯出模型請用「3D 等值面」。需要支援 WebGPU 的瀏覽器，並以 <code>localhost</code> 或 https 開啟。</p>',
      how: li(
        '<b>顯示什麼</b>：骨、皮膚、肺、透視（半透明軟組織加骨頭）。',
        '<b>閾值平移</b>：往右只留更密的組織，往左看到更多。<b>不透明度</b>：調濃淡（MIP 時是對比）。',
        '<b>MIP</b>：每條視線只取最密的值，適合看骨頭、鈣化、肺血管。',
        '<b>剖切</b>：從某一側切進去看內部。',
        '<b>去掉床板</b>：只留身體最大的一塊；和身體分開的部位（例如抬起的手臂）也會消失。',
        '拖曳旋轉、滾輪或兩指縮放、右鍵拖曳平移；轉動時畫面會暫時變粗。',
      ),
    },
    rt: {
      title: '放療示意',
      what: '<p>把放射治療計畫（RTPLAN）畫出來：機器從哪些角度照、每個角度葉片（MLC）開成什麼形狀，以及算好的劑量（RTDOSE）落在哪裡。</p>',
      when: '<p>想了解這個病人的治療是怎麼打的、檢查射束有沒有對著高劑量區時。</p>',
      how: li('開 CT 資料夾後按「放療示意」；隔壁的 <code>RTPLAN</code>、<code>RTDOSE</code> 資料夾會自動找到。', '▶ 播放，滑桿停在任一角度；拖曳 3D 畫面旋轉、滾輪縮放。', '右下角 <b>BEV</b> 是從射源往下看：黑色是開口、灰色被擋住、綠框是 jaw、紅點是 95% 劑量區的投影。', '弧上的顏色與長條圖是每一度給多少 <b>MU</b>（機器輸出量），紅色最多。', '<b>VMAT</b> 是邊轉邊改葉片形狀與劑量率；<b>FF / FFF</b> 表示有沒有均整濾器。') + '<p>這是幾何示意，不做劑量計算，不能用來驗證治療。</p>',
    },
    dose: {
      title: '簡化劑量',
      what: '<p>用計畫的角度、MLC、MU 加上 CT 密度，自己在 GPU 上估算劑量，再和治療計畫系統的 RTDOSE 比較。</p>',
      when: '<p>想理解劑量是怎麼累積出來的、簡化模型和正式系統差多少時。</p>',
      how: li('先把弧的滑桿停在想看的角度，按「算這個控制點」：只算這一小段弧。', '按「算整個計畫」：所有段加總，乘上療程次數，並列出和 RTDOSE 的差異。', '「內容」切換簡化計算 / RTDOSE / 差異；「切面」與滑桿換位置；取消「顯示劑量切面」回到 3D。') + '<p>「模型」可選：<b>Monte Carlo</b> 一顆一顆模擬光子和它打出的電子，原理上最準，也最花時間；結果帶有統計雜訊，「光子數」越多越平滑（四倍光子，雜訊減半）。這裡的射束來源仍是簡化的，所以「最準」指的是在病人體內的傳輸，不代表和這台機器完全一樣。<b>Collapsed cone</b>（預設）把射線放出的能量分成 64 個方向，沿密度傳出去，肺裡會自然走得比較遠，最接近正式系統的做法。<b>Pencil beam＋密度縮放</b>是在 pencil beam 上讓低密度處的側向散布變寬，屬於近似修正。<b>Pencil beam</b>把葉片開口和一支隨深度變化的「筆尖射束」散布函數做捲積，參數只由射束品質決定，沒有用 RTDOSE 調過；肺部側向散射不隨密度改變，是它已知的弱點。<b>基本</b>只算沿射線的衰減；<b>含側向散射</b>再讓散射往旁邊擴開（肺裡擴得更遠）、小開口輸出下降、加上葉片端漏射。兩者都是近似。「輸出校正」把含散射模型整體乘上一個係數（用 LUNG003 的高劑量區對 RTDOSE 擬合），LUNG003 自己的吻合度因此偏樂觀。只供教學，不可用於臨床。</p>',
    },
    tags: {
      title: 'DICOM 標籤',
      what: '<p>DICOM 檔除了影像，還帶有掃描資訊：病人代號、日期、層厚、像素間距、儀器設定等。</p>',
      when: '<p>要確認掃描條件、量測單位，或影像顯示怪怪的想查原因時。</p>',
      how:
        li('點開標題顯示目前這張切片的標籤。', '在過濾框輸入英文名稱的一部分，例如 <code>Thickness</code>、<code>Spacing</code>、<code>Patient</code>。') +
        '<p>標籤可能含病人個資，截圖或分享前請留意。</p>',
    },
  },
};

const en: Help = {
  all: 'Beginner guide',
  intro:
    '<p>A CT scan is a stack of cross-sections of the body. Each point has a <b>HU</b> value for tissue density: air about −1000, fat about −100, water 0, soft tissue about 20–60, bone 300 and above.</p>' +
    '<p><b>First time? Four steps:</b></p><ol><li>Open a folder of DICOM files.</li><li>Scroll through the slices with the mouse wheel.</li><li>Press “Lung”, “Mediastinum” or “Bone” to see different tissues.</li><li>Press “MPR” to see where things are in 3D.</li></ol>' +
    '<p>The <b>?</b> next to each group opens just that section. This tool is for viewing and research, not for diagnosis.</p>',
  heads: ['What it is', 'When to use it', 'How to use it'],
  topics: {
    open: {
      title: 'Opening a folder',
      what: '<p>Chooses what to view. A CT usually has one <code>.dcm</code> file per slice, so you open a <b>folder</b>, not a single file.</p>',
      when: '<p>At the start, and when switching to another patient or scan.</p>',
      how: li(
        'Double-click a 📁 below to enter it; 📦 is a zip and works the same (only files ending in <code>.dcm</code> are read).',
        '“↑ Up” goes to the parent; “Browse…” opens a chooser where folders can be pinned.',
        'If you know the path, paste it and press Enter.',
        '“No DICOM images” usually means they are one level deeper (for example <code>CT</code>).',
      ),
    },
    series: {
      title: 'Series and slice',
      what: '<p>A <b>series</b> is one set of images made with the same settings; a folder may hold several. A <b>slice</b> is one image in it.</p>',
      when: '<p>Pick a series when there is more than one; drag the slice slider to jump to a height.</p>',
      how: li(
        'The list shows “number · type · name (count)”; the largest series is selected first.',
        'Slice 1 is usually nearest the head.',
        'Also: wheel, arrow keys (1), PageUp / PageDown (10), Home / End.',
      ),
    },
    layout: {
      title: 'Layout: Single / MPR / 3D',
      what: li(
        '<b>Single</b>: the original cross-section, one at a time.',
        '<b>MPR</b>: the same data cut three ways: axial (from below), coronal (from the front), sagittal (from the side).',
        '<b>3D isosurface</b>: a 3D model of the surface at one density.',
        '<b>3D volume</b>: the whole scan as a translucent solid.',
      ),
      when: '<p>Single for detail; MPR to see how far something extends; 3D for overall shape.</p>',
      how: li(
        'In MPR, <b>click</b> in any view to move all three there.',
        'Crosshair colors show the other planes: red = axial, green = coronal, blue = sagittal.',
        '⛶ enlarges a view; press again to restore.',
        'Edge letters: R right, L left, A front, P back, S head, I feet. <b>The left of the screen is the patient’s right.</b>',
        'MPR and 3D download all slices, so the first time takes a moment.',
      ),
    },
    proj: {
      title: 'Projection: MIP / MinIP / Average',
      what: '<p>Flattens a thickness of slices into one image.</p>' + li('<b>MIP</b>: keeps the brightest (densest) value.', '<b>MinIP</b>: keeps the darkest.', '<b>Average</b>: less noise.'),
      when: li('Small lung nodules and vessels: MIP (Lung window, start at 5–10 mm).', 'Airways and emphysema: MinIP.', 'Grainy images: Average.', 'Otherwise leave it at “None”.'),
      how: li('Choose a type, then set “Slab thickness”.', 'Thicker shows more, but overlapping structures get harder to tell apart.', 'Works in Single and MPR.'),
    },
    window: {
      title: 'Window (brightness and contrast): C / W',
      what: '<p>CT values span far more than a screen can show, so only a range is mapped to gray. <b>C</b> (center) is the HU shown as mid-gray; <b>W</b> (width) is the range from black to white. The data is not changed.</p>',
      when: '<p>When the tissue you want is all black, all white, or flat.</p>',
      how:
        '<table><tr><th>Button</th><th>C / W</th><th>For</th></tr><tr><td>Lung</td><td>−600 / 1500</td><td>lung texture, nodules, airways</td></tr><tr><td>Mediastinum</td><td>40 / 400</td><td>heart, vessels, lymph nodes, soft tissue</td></tr><tr><td>Bone</td><td>400 / 1800</td><td>fractures, bone</td></tr><tr><td>Brain</td><td>40 / 80</td><td>subtle brain differences (head scans)</td></tr></table>' +
        li('“WINDOW1” or “From file” are suggestions stored by the scanner.', 'Left-drag on the image: right widens W (softer contrast), down raises C (darker).', 'Or type numbers into C and W.'),
    },
    view: {
      title: 'Mouse, touch and Reset zoom',
      what: '<p>Moving, magnifying and reading values on the image.</p>',
      when: '<p>To inspect a detail, or to check a density (fluid, fat, calcium).</p>',
      how: li('Zoom: Ctrl + wheel, or pinch.', 'Pan: right-drag or Shift-drag.', 'Hover to see the pixel position and HU at bottom left.', '“Reset zoom” or double-click restores size and position (not the window).'),
    },
    overlay: {
      title: "Dose overlay (.mha)",
      what: "<p>Dose drawn in colour over the image: blue is low, red is high. Images and doses are MetaImage (<code>.mha</code>) files; one <code>.mha</code> holds a whole 3D volume.</p>",
      when: "<p>To see where in the body a beam segment of a research dataset (for example a simulation) deposits dose.</p>",
      how:
        li(
          "Open the folder with the images (for example <code>image</code>). Files with <code>dose</code> in the name are doses; they are found in the same folder, in <code>dose/</code> or in a sibling <code>dose/</code>. The controls appear only when there are some.",
          "Pick “one segment” and move the slider to change file; “sum of all” adds the files sharing the name before <code>_CP</code>.",
          "Colours are relative to the maximum of the dose now shown; point at the image to read the value and percentage (units are those of the file).",
          "Drawn on single and MPR slices only; hidden while a projection (MIP etc.) is on.",
        ) + "<p>The sum gives every segment the same weight. It is not a plan dose and not for clinical use.</p>",
    },
    iso: {
      title: '3D isosurface',
      what: '<p>Wraps a surface around everything with HU at or above a value. Computed on the graphics card (GPU marching cubes).</p>',
      when: '<p>To see the skeleton or body surface, or to export a model or process it in the View tab.</p>',
      how:
        li(
          '<b>Threshold</b>: “Bone” (300), “Skin” (−300), “Lung” (−500) generate at once; or type a number and press “Generate (GPU)”. Higher keeps only denser things. The lung result includes the body surface.',
          '<b>In-plane resolution</b>: 1/1 finest and slowest; 1/2 for normal viewing; 1/4 for a quick preview.',
          '<b>Keep largest piece only</b>: removes the table and specks, but may also remove bones that are not connected. Generate again after changing it.',
          'Drag to rotate, wheel to zoom, right-drag to pan.',
          '<b>Download .ply</b> saves to your computer (mm). <b>Save to this folder</b> writes into the CT folder on the server (local or logged in; not inside zips; never overwrites); then use the link to open it in the viewer.',
        ) + '<p>Needs a WebGPU browser opened via <code>localhost</code> or https. “Software” in the status means no physical GPU is used.</p>',
    },
    vr: {
      title: '3D volume rendering',
      what: '<p>Shows the whole stack as a translucent solid without building a surface first: each HU value gets a color and opacity, blended along the line of sight.</p>',
      when: '<p>For an overall look at bones, body surface or lung vessels without regenerating a model per threshold. To export a model, use the isosurface. Needs a WebGPU browser opened via <code>localhost</code> or https.</p>',
      how: li(
        '<b>Show</b>: Bone, Skin, Lung, See-through (faint soft tissue plus bone).',
        '<b>Threshold shift</b>: right keeps only denser tissue, left shows more. <b>Opacity</b>: heavier or lighter (contrast in MIP).',
        '<b>MIP</b>: keeps the densest value on each ray; good for bone, calcium, lung vessels.',
        '<b>Cut</b>: slice into the volume from one side.',
        '<b>Remove table</b>: keeps the largest body region; separate parts (such as raised arms) disappear too.',
        'Drag to rotate, wheel or pinch to zoom, right-drag to pan; the image is coarser while moving.',
      ),
    },
    rt: {
      title: 'RT delivery',
      what: '<p>Draws a treatment plan (RTPLAN): the angles the machine irradiates from, the MLC leaf shape at each, and where the computed dose (RTDOSE) lands.</p>',
      when: '<p>To understand how a patient’s treatment is delivered, or check that beams aim at the high-dose region.</p>',
      how: li('Open the CT folder and press “RT delivery”; sibling <code>RTPLAN</code> and <code>RTDOSE</code> folders are found automatically.', '▶ plays; the slider stops at any angle. Drag to rotate, wheel to zoom.', '<b>BEV</b> (bottom right) looks down from the source: black is open, gray blocked, green the jaws, red dots the 95% dose region.', 'Arc colors and the bar chart show <b>MU</b> per degree; red is most.', '<b>VMAT</b> changes leaf shape and dose rate while rotating; <b>FF / FFF</b> means with or without a flattening filter.') + '<p>A geometric schematic without dose calculation; not for treatment verification.</p>',
    },
    dose: {
      title: 'Simplified dose',
      what: '<p>Estimates dose on the GPU from the plan angles, MLC, MU and CT density, then compares it with the planning system RTDOSE.</p>',
      when: '<p>To see how dose builds up, and how far a simple model is from the real system.</p>',
      how: li('Stop the arc slider at an angle and press “This control point”: only that short piece of arc.', '“Whole plan” sums every segment times the number of fractions and lists differences from RTDOSE.', '“Content” switches simplified / RTDOSE / difference; “Plane” and the slider move the slice; untick “Show dose slice” for 3D.') + '<p>“Model”: <b>Collapsed cone</b> (default) splits the released energy into 64 directions and carries it through the density, so it naturally travels farther in lung; closest to how planning systems work. <b>Pencil beam + density scaling</b> widens the lateral spread where density is low, an approximate fix. <b>Pencil beam</b> convolves the leaf openings with a depth-dependent pencil kernel set only by beam quality, never tuned to RTDOSE; its lateral scatter ignores density, a known weakness in lung. <b>Basic</b> only attenuates along the ray; <b>With lateral scatter</b> also spreads scatter sideways (farther in lung), lowers output for small openings and adds leaf-end leakage. Both are approximations. “Output calibration” multiplies the scatter model by one factor fitted on LUNG003’s high-dose region, so LUNG003 itself looks optimistic. Teaching only, not for clinical use. <b>Monte Carlo</b> follows photons and their electrons one by one; in principle the most accurate and the slowest, with statistical noise (four times the photons halves it). The source model is still simplified.</p>',
    },
    tags: {
      title: 'DICOM tags',
      what: '<p>Besides pixels, a DICOM file records patient ID, date, slice thickness, pixel spacing, scanner settings and more.</p>',
      when: '<p>To check scan conditions or find out why an image looks odd.</p>',
      how: li('Open the section to list the current slice’s tags.', 'Filter by part of the name, such as <code>Thickness</code> or <code>Patient</code>.') + '<p>Tags may contain personal data; take care when sharing screenshots.</p>',
    },
  },
};

const vi: Help = {
  all: 'Hướng dẫn cho người mới',
  intro:
    '<p>CT là một chồng ảnh cắt ngang cơ thể. Mỗi điểm có giá trị <b>HU</b> biểu thị mật độ mô: khí khoảng −1000, mỡ −100, nước 0, mô mềm 20–60, xương từ 300 trở lên.</p>' +
    '<p><b>Lần đầu dùng, làm bốn bước:</b></p><ol><li>Mở thư mục chứa tệp DICOM.</li><li>Lăn chuột để xem từng lát.</li><li>Bấm “Phổi”, “Trung thất”, “Xương” để xem các mô khác nhau.</li><li>Bấm “MPR” để xem vị trí trong không gian.</li></ol>' +
    '<p>Nút <b>?</b> cạnh mỗi nhóm mở riêng phần đó. Công cụ này để xem và nghiên cứu, không dùng để chẩn đoán.</p>',
  heads: ['Là gì', 'Khi nào dùng', 'Cách dùng'],
  topics: {
    open: {
      title: 'Mở thư mục',
      what: '<p>Chọn dữ liệu cần xem. CT thường mỗi lát là một tệp <code>.dcm</code>, nên bạn mở <b>thư mục</b> chứ không mở một tệp.</p>',
      when: '<p>Lúc bắt đầu, và khi đổi bệnh nhân hoặc lần chụp khác.</p>',
      how: li('Nhấp đúp 📁 để vào; 📦 là zip, làm tương tự (chỉ đọc tệp đuôi <code>.dcm</code>).', '“↑ Lên” về thư mục cha; “Duyệt…” mở cửa sổ chọn, có thể ghim thư mục.', 'Nếu biết đường dẫn, dán vào rồi nhấn Enter.', 'Báo “không có ảnh DICOM” thường là ảnh nằm sâu hơn một cấp (ví dụ <code>CT</code>).'),
    },
    series: {
      title: 'Chuỗi ảnh và lát cắt',
      what: '<p><b>Chuỗi</b> là một bộ ảnh cùng thiết lập chụp; một thư mục có thể có nhiều chuỗi. <b>Lát</b> là một ảnh trong đó.</p>',
      when: '<p>Chọn chuỗi khi có nhiều hơn một; kéo thanh trượt để nhảy đến độ cao cần xem.</p>',
      how: li('Danh sách ghi “số · loại · tên (số ảnh)”; mặc định chọn chuỗi nhiều ảnh nhất.', 'Lát 1 thường gần đầu nhất.', 'Cũng có thể dùng con lăn, phím mũi tên (1), PageUp / PageDown (10), Home / End.'),
    },
    layout: {
      title: 'Bố cục: Một ảnh / MPR / 3D',
      what: li('<b>Một ảnh</b>: lát cắt ngang gốc.', '<b>MPR</b>: cùng dữ liệu cắt theo mặt ngang (nhìn từ dưới), mặt trán (từ trước), mặt dọc (từ bên).', '<b>Mặt đẳng trị 3D</b>: mô hình 3D của bề mặt ở một mật độ.', '<b>Dựng khối 3D</b>: cả bộ ảnh như một khối bán trong suốt.'),
      when: '<p>Một ảnh để xem chi tiết; MPR để biết tổn thương lan đến đâu; 3D để xem hình dạng tổng thể.</p>',
      how: li('Trong MPR, <b>nhấp</b> vào một khung để cả ba chuyển đến điểm đó.', 'Màu đường chữ thập: đỏ = mặt ngang, xanh lá = mặt trán, xanh dương = mặt dọc.', '⛶ phóng to một khung; bấm lại để trở về.', 'Chữ ở mép: R phải, L trái, A trước, P sau, S đầu, I chân. <b>Bên trái màn hình là bên phải bệnh nhân.</b>', 'MPR và 3D tải toàn bộ lát nên lần đầu cần chờ.'),
    },
    proj: {
      title: 'Phép chiếu: MIP / MinIP / Trung bình',
      what: '<p>Ép nhiều lát trong một độ dày thành một ảnh.</p>' + li('<b>MIP</b>: lấy giá trị sáng nhất.', '<b>MinIP</b>: lấy giá trị tối nhất.', '<b>Trung bình</b>: ít nhiễu hơn.'),
      when: li('Nốt phổi nhỏ và mạch máu: MIP (cửa sổ Phổi, bắt đầu 5–10 mm).', 'Đường thở và khí phế thũng: MinIP.', 'Ảnh nhiễu hạt: Trung bình.', 'Bình thường để “Không”.'),
      how: li('Chọn kiểu rồi chỉnh “Độ dày lớp chiếu”.', 'Càng dày càng thấy nhiều, nhưng càng khó phân biệt cấu trúc chồng nhau.', 'Dùng được ở Một ảnh và MPR.'),
    },
    window: {
      title: 'Cửa sổ (độ sáng và tương phản): C / W',
      what: '<p>Dải giá trị CT rộng hơn nhiều so với màn hình, nên chỉ một khoảng được hiển thị. <b>C</b> là HU ứng với màu xám giữa; <b>W</b> là khoảng từ đen đến trắng. Dữ liệu không đổi.</p>',
      when: '<p>Khi mô cần xem bị đen hết, trắng hết hoặc không phân biệt được.</p>',
      how:
        '<table><tr><th>Nút</th><th>C / W</th><th>Để xem</th></tr><tr><td>Phổi</td><td>−600 / 1500</td><td>nhu mô phổi, nốt, đường thở</td></tr><tr><td>Trung thất</td><td>40 / 400</td><td>tim, mạch máu, hạch, mô mềm</td></tr><tr><td>Xương</td><td>400 / 1800</td><td>gãy xương, chất xương</td></tr><tr><td>Não</td><td>40 / 80</td><td>khác biệt nhỏ của mô não</td></tr></table>' +
        li('“WINDOW1” hoặc “Theo tệp” là giá trị máy chụp lưu sẵn.', 'Kéo chuột trái trên ảnh: sang phải W tăng (tương phản dịu), xuống C tăng (tối hơn).', 'Hoặc gõ số vào ô C và W.'),
    },
    view: {
      title: 'Chuột, cảm ứng và Đặt lại thu phóng',
      what: '<p>Di chuyển, phóng to và đọc giá trị trên ảnh.</p>',
      when: '<p>Để xem chi tiết hoặc kiểm tra mật độ (dịch, mỡ, vôi).</p>',
      how: li('Thu phóng: Ctrl + con lăn, hoặc chụm hai ngón.', 'Di chuyển: kéo chuột phải hoặc Shift + kéo.', 'Rê chuột để xem vị trí và HU ở góc dưới trái.', '“Đặt lại thu phóng” hoặc nhấp đúp để khôi phục (không đổi cửa sổ).'),
    },
    overlay: {
      title: "Chồng liều (.mha)",
      what: "<p>Liều được tô màu chồng lên ảnh: xanh là thấp, đỏ là cao. Ảnh và liều là tệp MetaImage (<code>.mha</code>); một tệp <code>.mha</code> chứa cả khối 3D.</p>",
      when: "<p>Để xem một đoạn chùm tia trong bộ dữ liệu nghiên cứu (ví dụ mô phỏng) đưa liều vào đâu trong cơ thể.</p>",
      how:
        li(
          "Mở thư mục chứa ảnh (ví dụ <code>image</code>). Tệp có <code>dose</code> trong tên là liều; được tìm trong cùng thư mục, trong <code>dose/</code> hoặc <code>dose/</code> bên cạnh. Chỉ khi có mới hiện các điều khiển.",
          "Chọn “một đoạn” rồi kéo thanh trượt để đổi tệp; “tổng cả” cộng các tệp có cùng tên trước <code>_CP</code>.",
          "Màu tính theo giá trị lớn nhất của liều đang hiện; đưa con trỏ lên ảnh để đọc giá trị và phần trăm (đơn vị theo tệp).",
          "Chỉ hiện trên lát đơn và MPR; ẩn khi bật phép chiếu (MIP, v.v.).",
        ) + "<p>Khi cộng, mọi đoạn có trọng số như nhau. Đây không phải liều kế hoạch và không dùng cho lâm sàng.</p>",
    },
    iso: {
      title: 'Mặt đẳng trị 3D',
      what: '<p>Bọc một bề mặt quanh vùng có HU từ một giá trị trở lên. Tính bằng card đồ họa (GPU marching cubes).</p>',
      when: '<p>Để xem khung xương hoặc bề mặt cơ thể, hoặc xuất mô hình sang trang Xem.</p>',
      how:
        li(
          '<b>Ngưỡng</b>: “Xương” (300), “Da” (−300), “Phổi” (−500) tạo ngay; hoặc gõ số rồi bấm “Tạo (GPU)”. Ngưỡng càng cao chỉ giữ phần càng đặc. Kết quả phổi gồm cả bề mặt cơ thể.',
          '<b>Độ phân giải trong mặt cắt</b>: 1/1 mịn nhất, chậm nhất; 1/2 để xem thường; 1/4 xem nhanh.',
          '<b>Chỉ giữ khối lớn nhất</b>: bỏ bàn chụp và hạt nhiễu, nhưng cũng có thể bỏ xương không nối liền. Đổi xong cần tạo lại.',
          'Kéo để xoay, con lăn để thu phóng, kéo chuột phải để di chuyển.',
          '<b>Tải .ply</b> về máy của bạn (mm). <b>Lưu vào thư mục này</b> ghi vào thư mục CT trên máy chủ (tại máy chủ hoặc đã đăng nhập; không được trong zip; không ghi đè), rồi bấm liên kết để mở ở trang Xem.',
        ) + '<p>Cần trình duyệt hỗ trợ WebGPU, mở qua <code>localhost</code> hoặc https. Nếu trạng thái báo giả lập phần mềm thì không dùng GPU thật.</p>',
    },
    vr: {
      title: 'Dựng khối 3D',
      what: '<p>Hiển thị cả bộ lát như một khối bán trong suốt, không cần tạo bề mặt: mỗi giá trị HU có một màu và độ mờ đục, được cộng dồn theo tia nhìn.</p>',
      when: '<p>Để xem tổng thể xương, bề mặt cơ thể hoặc mạch máu phổi. Muốn xuất mô hình, hãy dùng mặt đẳng trị. Cần trình duyệt hỗ trợ WebGPU, mở qua <code>localhost</code> hoặc https.</p>',
      how: li(
        '<b>Hiển thị</b>: Xương, Da, Phổi, Nhìn xuyên.',
        '<b>Dịch ngưỡng</b>: sang phải chỉ giữ mô đặc hơn. <b>Độ mờ đục</b>: đậm nhạt (tương phản khi dùng MIP).',
        '<b>MIP</b>: lấy giá trị đặc nhất trên mỗi tia.',
        '<b>Cắt</b>: cắt vào khối từ một phía.',
        '<b>Bỏ bàn máy</b>: giữ vùng cơ thể lớn nhất; phần tách rời (như tay giơ lên) cũng mất.',
        'Kéo để xoay, con lăn hoặc chụm để thu phóng, kéo chuột phải để di chuyển.',
      ),
    },
    rt: {
      title: 'Mô phỏng xạ trị',
      what: '<p>Vẽ kế hoạch xạ trị (RTPLAN): các góc máy chiếu, hình dạng lá MLC ở mỗi góc, và liều đã tính (RTDOSE) rơi vào đâu.</p>',
      when: '<p>Để hiểu cách điều trị được thực hiện, hoặc xem chùm tia có hướng vào vùng liều cao không.</p>',
      how: li('Mở thư mục CT rồi bấm “Mô phỏng xạ trị”; thư mục <code>RTPLAN</code>, <code>RTDOSE</code> bên cạnh được tìm tự động.', '▶ để phát, thanh trượt dừng ở góc bất kỳ. Kéo để xoay, con lăn để thu phóng.', '<b>BEV</b> (góc dưới phải) nhìn từ nguồn: đen là phần mở, xám bị che, khung xanh là jaw, chấm đỏ là vùng liều 95%.', 'Màu trên cung và biểu đồ cột là số <b>MU</b> mỗi độ; đỏ là nhiều nhất.', '<b>VMAT</b> vừa quay vừa đổi hình lá và suất liều; <b>FF / FFF</b> là có hay không có bộ lọc phẳng.') + '<p>Chỉ là sơ đồ hình học, không tính liều, không dùng để kiểm định điều trị.</p>',
    },
    dose: {
      title: 'Liều đơn giản',
      what: '<p>Ước tính liều trên GPU từ góc, MLC, MU của kế hoạch và mật độ CT, rồi so với RTDOSE của hệ lập kế hoạch.</p>',
      when: '<p>Để hiểu liều tích lũy thế nào và mô hình đơn giản lệch bao nhiêu.</p>',
      how: li('Dừng thanh trượt cung ở góc muốn xem rồi bấm “Điểm điều khiển này”: chỉ tính đoạn cung ngắn đó.', '“Cả kế hoạch” cộng mọi đoạn, nhân số buổi và liệt kê chênh lệch so với RTDOSE.', '“Nội dung” đổi đơn giản / RTDOSE / chênh lệch; “Mặt cắt” và thanh trượt đổi vị trí; bỏ chọn “Hiện lát cắt liều” để về 3D.') + '<p>“Mô hình”: <b>Collapsed cone</b> (mặc định) chia năng lượng giải phóng thành 64 hướng và truyền theo mật độ, nên tự đi xa hơn trong phổi; gần nhất với hệ lập kế hoạch. <b>Pencil beam + co giãn theo mật độ</b> mở rộng tán xạ ngang ở vùng mật độ thấp, là hiệu chỉnh gần đúng. <b>Pencil beam</b> tích chập phần mở của lá với nhân “tia bút chì” thay đổi theo độ sâu, chỉ phụ thuộc chất lượng tia, không hiệu chỉnh theo RTDOSE; tán xạ ngang không đổi theo mật độ, là điểm yếu đã biết ở phổi. <b>Cơ bản</b> chỉ tính suy giảm dọc tia; <b>Có tán xạ ngang</b> còn cho tán xạ lan sang bên (xa hơn trong phổi), giảm đầu ra ở khe nhỏ và thêm rò đầu lá. Cả hai đều là gần đúng. “Hiệu chỉnh đầu ra” nhân mô hình tán xạ với một hệ số khớp theo vùng liều cao của LUNG003, nên kết quả trên LUNG003 lạc quan hơn thực tế. Chỉ để học, không dùng lâm sàng. <b>Monte Carlo</b> mô phỏng từng photon và electron; chính xác nhất về nguyên tắc nhưng chậm nhất và có nhiễu thống kê (gấp bốn số photon thì nhiễu giảm một nửa). Nguồn tia vẫn là mô hình đơn giản.</p>',
    },
    tags: {
      title: 'Thẻ DICOM',
      what: '<p>Ngoài ảnh, tệp DICOM còn ghi mã bệnh nhân, ngày, độ dày lát, khoảng cách điểm ảnh, thông số máy…</p>',
      when: '<p>Để kiểm tra điều kiện chụp hoặc tìm lý do ảnh hiển thị lạ.</p>',
      how: li('Mở mục này để xem thẻ của lát hiện tại.', 'Lọc theo một phần tên, ví dụ <code>Thickness</code>, <code>Patient</code>.') + '<p>Thẻ có thể chứa dữ liệu cá nhân; cẩn thận khi chia sẻ ảnh chụp màn hình.</p>',
    },
  },
};

const HELP: Record<Lang, Help> = { zh, en, vi };

/** 接上所有 `[data-help]` 按鈕（值為節名；`all` = 全部） */
export function initCtHelp(): void {
  const dlg = document.getElementById('help-dlg') as HTMLDialogElement;
  let shown: Topic | 'all' = 'all';
  const fill = () => {
    const h = HELP[getLang()];
    const section = (s: Section) => ([s.what, s.when, s.how].map((body, i) => `<h3>${h.heads[i]}</h3>${body}`).join(''));
    document.getElementById('help-title')!.textContent = shown === 'all' ? h.all : h.topics[shown].title;
    document.getElementById('help-body')!.innerHTML =
      shown === 'all' ? h.intro + TOPICS.map((k) => `<h2>${h.topics[k].title}</h2>${section(h.topics[k])}`).join('') : section(h.topics[shown]);
    for (const b of document.querySelectorAll<HTMLButtonElement>('[data-help]')) {
      const k = b.dataset.help as Topic | 'all';
      b.title = k === 'all' ? h.all : h.topics[k].title;
      b.setAttribute('aria-label', b.title);
      if (k === 'all') b.textContent = `? ${h.all}`;
    }
  };
  for (const b of document.querySelectorAll<HTMLButtonElement>('[data-help]')) {
    b.addEventListener('click', (e) => {
      e.preventDefault(); // 在 <summary> 裡時不要連帶開合
      shown = b.dataset.help as Topic | 'all';
      fill();
      dlg.showModal();
      dlg.scrollTop = 0;
    });
  }
  document.getElementById('help-close')!.addEventListener('click', () => dlg.close());
  dlg.addEventListener('click', (e) => e.target === dlg && dlg.close()); // 點視窗外的灰幕也關閉
  onLangChange(fill);
  fill();
}
