// 多語言：介面字串集中在這裡。中文（zh）是基準字典，其他語言必須有一樣的 key（型別檢查會擋缺漏）。
// 新增語言（例如泰文 th）：1. 加一份 `const th: Dict = { ... }`；2. 加到 `type Lang`、`DICTS` 與 `LANGS`。
// 靜態 HTML 用 data-i18n（textContent）/ data-i18n-title / data-i18n-placeholder 標記，切換時由 applyStatic 套用；
// 動態產生的字串直接用 `t().xxx`，切換語言時由 main.ts 的 onLangChange 回呼重繪。

const zh = {
  // --- index.html：狀態列 ---
  hudResizeTip: '拖曳調整左側寬度（雙擊還原）',
  verTip: '查看版本紀錄',
  updateTip: '檢查 GitHub 上有沒有新版',
  checkUpdate: '檢查更新',
  langTip: '切換語言',
  light: '光源:',
  lightTip: '固定：光源不隨視角；頭燈：光隨眼睛位置；三燈：頭燈加左右各一',
  lightFixed: '固定',
  lightHead: '頭燈（跟隨眼睛）',
  lightThree: '三燈（眼睛＋左＋右）',
  grid: '格線',
  ortho: '正交投影',
  single: '單面',
  singleTip: '只繪網格的正面（三角形逆時針那一面），背面不畫',
  theme: '主題:',
  themeAuto: '自動（系統）',
  themeLight: '淺色',
  themeDark: '深色',
  themeHcLight: '高對比淺色',
  themeHcDark: '高對比深色',
  assocOpen: '預設程式…',
  assocOpenTip: '把 lobj-view 設成副檔名的開啟程式（雙擊檔案即開啟）',
  status3Tip: '伺服器狀態（約每 5 秒更新）',
  serverLoading: '伺服器：…',
  // --- 選擇檔案 ---
  browser: '選擇檔案',
  pathPh: '貼上路徑後按 Enter（/ 或 \\ 皆可）',
  jawRePh: 'upper 的 regex，; 分隔',
  selectHint: 'Ctrl/⌘ 點擊加選、Shift 點擊範圍選取、雙擊只開這一個；資料夾／.zip 單擊選取、雙擊進入',
  cancel: '取消',
  closeBtn: '關閉',
  pickerBtn: '瀏覽…',
  pickerBtnTip: '開啟資料夾選擇對話框（左側常用位置、釘選與最近開過的資料夾）',
  zipDir: '壓縮資料夾',
  zipDirTip: '把目前資料夾（含子資料夾）壓縮成同層的「資料夾名.zip」，用來傳到另一台電腦（不會下載）',
  zipping: '壓縮中…',
  zipOverwrite: '要覆蓋嗎？',
  zipEx: '壓縮排除規則',
  zipExNoCase: '不分大小寫',
  zipExTip: '語法同 .gitignore，相對於目前資料夾，每行一條。**/pydosert/ 排除任何一層的 pydosert 資料夾；*.tmp 排除該副檔名；/lung01/pydosert/ 只排除這一個；! 反向；# 註解。',
  zipExcluded: (l: string[]) => `已排除 ${l.length} 項：\n${l.slice(0, 20).join('\n')}${l.length > 20 ? '\n…' : ''}`,
  zipSync: '同步到…',
  zipSyncTip: '用 rsync（ssh）把所選的 zip 傳到另一台電腦',
  dirNew: '新增資料夾',
  dirNewTip: '在目前所在的資料夾底下新增一個子資料夾',
  dirNewPrompt: '新資料夾的名稱：',
  dirNewDone: (n: string) => `已新增資料夾「${n}」`,
  dragUpTip: '把選取的項目拖到這裡＝移到上一層（按住 Ctrl 拖＝複製）',
  orgHelpTip: '這一頁怎麼用？',
  orgHelpTitle: '整理頁說明',
  orgHelpBody: `
<h3>這是什麼</h3>
<p>整理資料集用的工具頁：不看 3D，只處理磁碟上的資料夾、zip 與檔名。要看模型請回「檢視」頁。</p>
<h3>什麼時候用</h3>
<ul>
<li>資料夾 / 檔名裡有病患姓名，要遮蔽或刪掉。</li>
<li>要把一批資料夾搬到別處、整層拿掉、改名、新增或刪除。</li>
<li>要壓縮成 zip 傳到另一台電腦（「壓縮排除規則」可像 .gitignore 一樣略過某些檔案 / 資料夾），或解壓縮收到的 zip。</li>
</ul>
<h3>基本操作</h3>
<ul>
<li>單擊選取資料夾 / zip（Ctrl 加減、Shift 選範圍、Ctrl+A 全選），雙擊進入；「↑ 上一層」或雙擊「..」回上一層。</li>
<li>搬移：Ctrl+X → 進入目的地 → Ctrl+V（Ctrl+C 是複製）；目標就在旁邊時，直接拖到資料夾、「..」或「↑ 上一層」上放開（按住 Ctrl 拖＝複製）。</li>
<li>雙擊 .md / .txt / .json / .csv / .xlsx 檔可以看內容（不用勾「所有檔案」）。</li>
<li>Delete 鍵或「刪除」：空資料夾直接刪，非空會先確認。</li>
<li>切換頁面時會沿用目前所在的資料夾。</li>
</ul>
<h3>處理檔名 / 處理資料夾名</h3>
<p>用規則（regex，不分大小寫）批次改名；「層」＝要處理到第幾層（1＝目前資料夾裡，0＝全部）。副檔名一律保留。<b>一定要先按「預覽」</b>，被刪掉的名字無法還原；有衝突時整批不動。</p>
<ul>
<li><b>取代</b>：符合的部分換成指定文字，空白＝刪除。</li>
<li><b>保留</b>：只留第一個符合的部分。</li>
<li>規則可命名儲存，下次直接選。</li>
</ul>
<h3>用括號留下一部分（capture）</h3>
<p>在規則裡用 <code>( )</code> 圈起想留的部分，依左括號順序編成 1、2、3…，在「取代成」用 <code>$1</code>、<code>$2</code> 放回去。規則要涵蓋整個檔名，沒符合到的部分會原樣留下。</p>
<table>
<tr><th>目的</th><th>規則</th><th>取代成</th><th>結果</th></tr>
<tr><td>只留編號</td><td><code>^.*_(\\d+A)_.*$</code></td><td><code>$1</code></td><td>BCom_123A_王小明 → 123A</td></tr>
<tr><td>對調兩段</td><td><code>^(\\d+)_(.+)$</code></td><td><code>$2_$1</code></td><td>123_abc → abc_123</td></tr>
<tr><td>只換掉名字</td><td><code>^(.*_\\d+A_).*$</code></td><td><code>\${1}X</code></td><td>BCom_123A_王小明 → BCom_123A_X</td></tr>
</table>
<p>注意：<code>$1</code> 後面緊接字母或數字時要寫成 <code>\${1}</code>；要輸出真正的 $ 寫 <code>$$</code>；不支援 lookaround。</p>
<h3>其他</h3>
<p>遮蔽 / 還原名稱：用密碼把資料夾名稱編碼（與 no_user_info.py 相容）。拿掉這層：把資料夾裡的東西移到上一層並刪掉空的資料夾。這些整理操作只在伺服器監聽本機位址（或登入後）可用。</p>`,
  dirRename: '重新命名',
  dirRenameTip: '重新命名所選的資料夾',
  dirRenamePrompt: (n: string) => `「${n}」的新名稱：`,
  dirLevel: '層',
  dirLevelTip: '0＝所選資料夾本身；N＝所選資料夾底下第 N 層的每個資料夾（例如在 R 填 2，R/aa1/lobj、R/aa2/lobj 都被拿掉）',
  dirFlattenLevelConfirm: (n: string, l: number) => `把「${n}」底下第 ${l} 層的每個資料夾裡的項目移到上一層，並刪除這些資料夾？`,
  dirFlattenDoneN: (n: number, f: number) => `已處理 ${f} 個資料夾，移出 ${n} 個項目`,
  flatTitle: (n: string, lv: number) => (lv === 0 ? `拿掉「${n}」這層` : `拿掉「${n}」底下第 ${lv} 層`),
  flatSummary: (f: number, m: number) => `將處理 ${f} 個資料夾，移出 ${m} 個項目到上一層後刪除這些資料夾：`,
  flatItems: (n: number) => `${n} 項`,
  flatClashHead: (n: number) => `有 ${n} 個項目不符合（上一層已有同名項目），請先處理，目前不會變更任何東西：`,
  flatMore: '（只列出前 300 筆）',
  dirMask: '遮蔽名稱',
  dirMaskTip: '把所選資料夾底下第一層子資料夾的名稱遮蔽成 a-z2-7（可用密碼還原；用於病患姓名）',
  dirUnmask: '還原名稱',
  dirUnmaskTip: '用密碼把遮蔽過的子資料夾名稱還原',
  maskPass: '密碼',
  maskMaskTitle: (n: string) => `遮蔽「${n}」底下的子資料夾名稱`,
  maskUnmaskTitle: (n: string) => `還原「${n}」底下的子資料夾名稱`,
  maskHint: '只改第一層子資料夾；密碼不會儲存，請自行記住（忘記就無法還原）。這只是遮蔽，不是強加密。',
  maskDone: (n: number) => `已完成：${n} 個資料夾`,
  dirFlatten: '拿掉這層',
  dirFlattenTip: '把所選資料夾裡的項目全部移到上一層，再刪除這個空資料夾',
  dirTimes: '校正日期',
  dirTimesTip: '把所選資料夾與底下所有子資料夾的修改日期，改成裡面內容的最後（或最早）修改日期，從最裡層開始算',
  timeLatest: '最後的日期',
  timeEarliest: '最早的日期',
  dirTimesConfirm: (n: string, m: string) => `把 ${n} 與底下所有子資料夾的修改日期，改成裡面${m}？`,
  timeLatestWord: '最後',
  timeEarliestWord: '最早',
  dirTimesDone: (n: number) => `已更新 ${n} 個資料夾的修改日期`,
  dirFlattenConfirm: (n: string) => `把「${n}」裡的項目移到上一層，並刪除「${n}」？`,
  dirFlattenDone: (n: number) => `已移出 ${n} 個項目`,
  zipExtract: '解壓縮',
  zipExtractTip: '把所選的 zip 解壓縮到同層（內容只有一個最上層資料夾就直接展開，否則放進「zip 檔名」資料夾）',
  unzipping: '解壓縮中…',
  unzipDone: (p: string, size: number, n: number) => `已解壓縮 ${n} 個檔案（${(size / 1048576).toFixed(1)} MB）：${p}`,
  zipDel: '刪除',
  zipDelTip: '刪除所選的 zip 檔（無法復原）',
  zipDelConfirm: (n: string) => `確定刪除 ${n}？無法復原。`,
  syncTitle: '同步到另一台電腦',
  syncConnect: '連線',
  syncDirPh: '遠端資料夾（空白＝家目錄），Enter 列出',
  syncGo: '同步到這個資料夾',
  syncPassPh: '密碼（金鑰密碼或 ssh 登入密碼；有 ssh-agent / 免密碼金鑰可留空）',
  syncPassHint: '請在上方「密碼」欄輸入金鑰密碼（金鑰有設密碼時）或 ssh 登入密碼（只用於這次連線，不會儲存）；若已輸入仍失敗，可能是密碼打錯，或這台主機沒有收這把金鑰。',
  syncReadOnly: '這個資料夾沒有寫入權限，請選別的資料夾（例如你的家目錄底下）。',
  syncBg: '背景執行（tmux）',
  syncBgTip: '在本機的 tmux 裡執行：關掉 ssh 或網頁都不會中斷',
  syncBgNoTmux: '找不到 tmux（或此系統不支援），只能在前景傳輸',
  syncBgStarted: (s: string) => `已在背景開始（tmux：${s}）。可關閉視窗；也可用 tmux attach -t ${s} 查看。`,
  syncJobs: '背景工作',
  jobDone: '完成',
  jobFailed: '失敗',
  jobStopped: '已中止',
  jobClear: '清除這筆紀錄',
  jobClearAll: '清除已結束',
  jobClearAllTip: '清除所有已結束（完成 / 失敗 / 已中止）的紀錄，執行中的不受影響',
  jobStop: '停止',
  syncListing: '連線中…',
  syncRunning: '傳輸中…（關閉視窗可中止）',
  syncDone: (d: string) => `完成：${d}`,
  zipDone: (p: string, size: number, n: number) => `已壓縮 ${n} 個檔案（${(size / 1048576).toFixed(1)} MB）：${p}`,
  pickerTitle: '選擇資料夾與檔案',
  pickerPlaces: '常用位置',
  pickerAlphaTip: '背景透明度（越左越透明，可看到後面主畫面的變化）',
  pickerPinned: '已釘選',
  pickerRecent: '最近',
  place_root: '--dir（根資料夾）',
  place_home: '使用者',
  place_desktop: '桌面',
  place_documents: '文件',
  place_downloads: '下載',
  pickerPin: '釘選',
  pickerUnpin: '取消釘選',
  pickerRemove: '從最近移除',
  pickerLoading: '載入中…',
  pickerOpen: '開啟',
  pickerOpenTip: '主畫面切換到這個資料夾',
  pickerHint: '點擊加入選取、Ctrl/⌘ 加選、Shift 範圍選取、雙擊只開這一個；按「開啟」才切換主畫面的資料夾',
  details: '細節',
  assocTitle: '預設開啟程式',
  updateTitle: '更新 lobj-view',

  // --- renderer / server ---
  notSecure: ' — 非 secure context，請改用 localhost / ssh -L',

  // --- 上 / 下顎標記 ---
  jawSrcManual: '個別指定',
  jawSrcRegex: '依 regex 判定',
  jawSrcLabel: '依牙位 label',
  jawSrcNoTooth: 'label 無牙，依檔名 regex 判定',
  jawWhyConflict: '；異常：檔名文字與判定結果矛盾',
  jawWhyBoth: '；異常：label 同時有上顎與下顎的牙',
  jawBadgeTip: (j: string, src: string, why: string) => `${j}（${src}）${why}`,
  jawReBad: (segs: string[]) => `語法錯誤已略過：${segs.join('、')}\n`,
  jawReTip: '舊 .lobj 的上 / 下顎（暫時作法）：檔名符合任一個 regex 就是 upper，否則 lower。\n以 ; 分隔、不分大小寫。個別檔案可在右側物件卡片各自指定。',

  // --- 轉 lobj2 ---
  convTitle: (name: string) => `轉成 .lobj2：${name}`,
  convDescLobj: (jaw: string) => `以 ${jaw} 將 label 換成 FDI，存成同資料夾同名的 .lobj2；新檔的建立 / 修改 / 存取時間與舊檔相同。`,
  convDescOther: '只改副檔名存成同資料夾同名的 .lobj2（沒有 label，labels 全是 -1）；新檔的建立 / 修改 / 存取時間與舊檔相同。',
  convDelete: '轉換後刪除舊檔（預設）',
  convKeep: '保留舊檔',
  convOk: '轉換',
  converting: '轉換中…',
  convDone: (p: string, deleted: boolean) => `已轉成 ${p}${deleted ? '，舊檔已刪除' : ''}`,
  failed: (e: string) => `失敗：${e}`,
  convBtn: '轉 lobj2',
  convBtnTip: (jaw: string, legacy: boolean) =>
    `依 ${jaw} 把這個檔案轉存成 .lobj2${legacy ? '（label 改為 FDI）' : '（沒有 label，只改副檔名）'}，新檔沿用舊檔的日期`,

  // --- 物件面板 / 卡片 ---
  objects: (n: number) => `物件 (${n})`,
  noSelection: '尚未選取檔案',
  meshInfo: (v: number, t: number) => `頂點 ${v}、三角形 ${t}`,
  pointInfo: (n: number) => `點雲 ${n} 點`,
  dsTip: '採樣試作：由後端從此模型取點，產生新的點雲物件，結果附加到病例資料夾上一層的 downsamples.csv',
  dsMethod: '方法',
  dsRandomVertex: '隨機頂點',
  dsAreaRandom: '面積+隨機',
  dsMethodTip:
    '隨機頂點：從原始頂點抽（受頂點密度影響）。面積+隨機：依三角形面積比例選三角形，在三角形內均勻取點；label 取所在三角形 3 頂點中重心座標最大者。頂點 FPS：在原始頂點上做最遠點採樣（頂點稀疏處點也少）。面積+FPS：先面積加權過採樣，再做最遠點採樣；label 規則同面積+隨機。面積+Yuksel：先面積加權過採樣，再用 Yuksel 2015 加權樣本淘汰（Poisson-disk / blue noise），點數精確',
  dsFps: '頂點 FPS',
  dsAreaFps: '面積+FPS',
  dsAreaYuksel: '面積+Yuksel',
  dsNormal: '法向角',
  dsNormalTip:
    '法向量條件（度）：兩點法向量夾角 ≥ 此角度時互不排擠，避免牙縫兩側、咬合面等「靠很近但面對面」的曲面互相擠掉採樣點。0 = 不使用；預設 90。頂點 FPS 用頂點法向量，其餘用所在三角形法向量',
  dsOversample: '過採樣',
  dsOversampleTip: '面積+FPS / 面積+Yuksel：先在三角形上取「點數 × 過採樣」個點，再用 FPS 或樣本淘汰縮減到目標點數（1–100，越大越均勻、越慢）',
  dsCount: '點數',
  dsCountTip: (v: number) => `目標點數（此模型頂點 ${v}，超過則全取）`,
  dsSeedTip: '亂數種子：同種子得到同樣的結果',
  poseTitle: '姿態正規化',
  poseTip: '算出牙弓的標準座標系，產生一個轉到標準姿態的新物件（試作）',
  poseTeethOnly: '只用牙齒（需要 label）',
  poseTeethOnlyTip: '有牙齒 label 時只用牙齒的網格算；取消勾選 = 用全部網格（含牙齦、底座），等同沒有 label 時的作法，可用來比較',
  poseRobust: '穩健（封閉模型看底座）',
  poseRobustTip: '用全部網格時：封閉模型（有底座）改用「平坦底座朝牙根」判斷牙尖方向，並去掉底座那半邊重算咬合平面。開口掃描不受影響',
  poseRun: '正規化',
  poseRunning: '計算中…',
  poseFail: (m: string) => `姿態正規化失敗：${m}`,
  poseDone: (r: { jaw: string; used: string; teeth: number; z_from: string; planarity: number; fit_ratio: number; lr_deg: number | null; ms: number }) =>
    `${r.jaw === 'upper' ? '上顎' : '下顎'}，${r.used === 'teeth' ? `只用牙齒（${r.teeth} 顆）` : r.used === 'all-robust' ? '全部網格（穩健）' : '全部網格'}，${r.ms.toFixed(2)} ms\n` +
    `牙尖方向：${r.z_from === 'area-normals' ? '面積加權法向量' : r.z_from === 'flat-base' ? '平坦底座（封閉模型）' : '頂點法向量加總'}；平面度 ${r.planarity.toFixed(3)}\n` +
    `U 形擬合殘差比 ${r.fit_ratio.toFixed(3)}${r.fit_ratio > 0.7 ? '　⚠ 前後方向不確定' : ''}\n` +
    `左右檢查 ${r.lr_deg == null ? '—（沒有兩側的牙齒 label）' : `${r.lr_deg.toFixed(1)}°${r.lr_deg > 90 ? '　⚠ 幾何與 label 左右相反' : ''}`}`,
  poseAiTitle: 'AI 姿態（pose-ai）',
  poseAiTip: '在伺服器上用內嵌模型算 AI 的標準座標系（不需要 Python），寫成網格旁的 <檔名>.pose.json 並套用；看過後可接受 / 退回，結果寫回 sidecar。也可以先用 lobj-view pose-ai 批次算好',
  poseAiApply: '套用 AI 姿態',
  poseAiReload: '重新讀取 sidecar',
  poseAiAccept: '✓ 接受',
  poseAiReject: '✗ 退回',
  poseAiClear: '清除審核',
  poseAiNote: '備註（退回原因，選填）',
  poseAiLoading: '讀取 sidecar…',
  poseAiRun: '計算 AI 姿態',
  poseAiRerun: '重算',
  poseAiRunning: '計算中…（TTA 16 次，約幾秒）',
  poseAiRerunConfirm: '已有審核結果，重算會清除。繼續？',
  poseAiK: 'TTA 次數',
  poseAiKTip: 'TTA 次數（1–64，預設 16）：越多越穩、越慢；分散度（信心指標）至少要 2 次才有意義',
  poseAiJawAuto: '上下顎：自動',
  poseAiModelPose: '模型：自訓 DGCNN',
  poseAiModelNorm: '模型：IOS-Normalizer（只適合全口）',
  poseAiJawUpper: '上顎',
  poseAiJawLower: '下顎',
  poseAiInfo: (d: { jaw: string; jaw_from: string; scan: string; method: string; spread_deg: number; confidence?: number; low_conf: boolean; model: string; created: string; review: null | { status: string; note: string; at: string } }) =>
    `${d.jaw === 'upper' ? '上顎' : '下顎'}（${d.jaw_from === 'label' ? 'label' : d.jaw_from === 'name' ? '檔名' : d.jaw_from === 'arg' ? '指定' : '猜的'}），` +
    `${d.scan === 'full' ? '全口' : d.scan === 'partial' ? '局部' : '全口（假設）'}，${d.method}\n` +
    `${d.method === 'normalizer' ? '分類信心' : 'TTA 分散度'} ${d.method === 'normalizer' ? `${((d.confidence ?? 0) * 100).toFixed(0)}%` : `${d.spread_deg.toFixed(1)}°`}${d.low_conf ? '　⚠ 低信心，請目測' : ''}\n` +
    `模型 ${d.model}，${d.created.slice(0, 16).replace('T', ' ')}\n` +
    `審核：${d.review == null ? '未審' : `${d.review.status === 'accept' ? '✓ 接受' : '✗ 退回'}（${d.review.at.slice(0, 16).replace('T', ' ')}）${d.review.note ? `：${d.review.note}` : ''}`}`,
  poseHelpTip: '姿態正規化怎麼算？',
  poseHelpTitle: '姿態正規化說明',
  poseHelpBody: `
<h3>這是什麼</h3>
<p>把模型轉到「標準座標系」，產生一個新物件（原物件不變、不寫檔）。有牙齒 label 時只看牙齒，沒有 label（.stl 等）時用整個網格。</p>
<h3>座標定義（解剖方向）</h3>
<ul>
<li><b>z</b>：朝病人頭頂。<b>下顎</b>咬合面朝 +z（牙尖朝上），<b>上顎</b>咬合面朝 −z（牙尖朝下）；同一人的上下顎正規化後會像咬合時那樣上下相對。</li>
<li><b>y</b>：朝前（門牙那一側）。</li>
<li><b>x</b> = y × z：病人右側。</li>
<li><b>原點</b>：所用表面的面積加權質心。</li>
</ul>
<h3>怎麼算</h3>
<ol>
<li>PCA：以三角形面積為權重做主成分分析（等同在表面上均勻取點，不受網格疏密影響）。最短的主軸 = 咬合面法向。</li>
<li>牙尖朝哪邊：面積加權法向量總和（牙冠是開口朝牙根的殼，總和指向牙尖）。模型若是封閉的（有底座）總和接近 0，改用頂點法向量直接加總（牙齒網格較密，總和偏向牙尖）。勾選「穩健」時改看平坦底座：法向量幾乎平行咬合面法向的面積，多的那側是底座 = 牙根側（實測 240703 BCom 的封閉模型，頂點法向量法有 5–13% 選反，底座法降到約 1%）；再只留朝牙尖那半邊（去掉底座）重算咬合平面。開口掃描不做這步：留下的牙齦、上顎腭兩側不對稱，反而越修越歪。</li>
<li>前後：在咬合平面上用二次曲線擬合牙弓（兩個主軸方向各試一次，取殘差小的），U 形開口朝後，頂點那側是前方。</li>
<li>上下顎：下顎 z = 牙尖方向，上顎 z = 牙尖的反方向；x = y × z。</li>
</ol>
<h3>結果怎麼看</h3>
<ul>
<li><b>平面度</b> = λ最小 ÷ λ中間：越小越像平面。</li>
<li><b>U 形擬合殘差比</b>：選中方向的殘差 ÷ 另一個方向。越小越確定；接近 1 表示看不出 U 形（例如局部掃描），前後可能判錯。</li>
<li><b>左右檢查</b>（有 label 才有）：右側牙（1、4 象限）− 左側牙 的方向與 +x 的夾角。接近 0° 正常；接近 180° 表示幾何與 label 左右相反：label 左右標反，或模型本身是鏡像。label 左右標反可用命令列 <code>lobj-view swap-lr</code> 對換。</li>
<li><b>用顏色目測</b>（檔案本身沒有顏色、用預設 label 配色時）：2、3 象限（病人左側）是亮色系，1、4 象限（病人右側）是暗色系。正規化後應該是 −x 那側亮、+x 那側暗；反過來就是 label 左右標反。</li>
</ul>`,
  dsRun: '採樣',
  dsRunning: '採樣中…',
  dsDone: (n: number, ms: string, mean: string, v: string) => `${n} 點，${ms} ms，最近鄰距 平均 ${mean}、變異數 ${v}`,
  dsFail: (m: string) => `採樣失敗：${m}`,
  dsCsvDl: '下載 CSV',
  dsCsvDlTip: '下載此病例資料夾上一層的 downsamples.csv（所有採樣測試結果）',
  dsCsvClear: '清空結果',
  dsCsvClearTip: '刪除此病例資料夾上一層的 downsamples.csv；下次採樣會重新建立',
  dsCsvClearConfirm: '確定要清空 downsamples.csv 的所有測試結果？（無法復原）',
  dsCsvCleared: (p: string) => `已清空 ${p}`,
  dsCsvNone: '還沒有 downsamples.csv',
  dsHelpTip: '各採樣方法該什麼時候用？',
  dsHelpTitle: 'downsample 說明：該選哪個方法',
  dsHelpBody: `
<h3>這是什麼</h3>
<p>從目前模型取出固定點數的點雲（例如訓練 point cloud 分割網路用的 1 萬點），並量測點的分布有多均勻。每次採樣都會附加一列到病例資料夾上一層的 <code>downsamples.csv</code>，方便比較不同方法與參數。</p>
<h3>依情境挑方法</h3>
<table>
<tr><th>情境</th><th>建議方法</th></tr>
<tr><td>只想要一個對照組，看「什麼都不做」的結果</td><td>隨機頂點</td></tr>
<tr><td>訓練時每個 epoch 重新抽點當資料增強，要快、不在意局部成團</td><td>面積+隨機</td></tr>
<tr><td>要跟 PointNet++ 等論文的前處理一致，且模型頂點很密、目標點數遠少於頂點數</td><td>頂點 FPS</td></tr>
<tr><td>一般用途：要均勻、不受掃描頂點疏密影響，速度也要好（<b>預設首選</b>）</td><td>面積+FPS</td></tr>
<tr><td>要最好的 blue-noise 分布（點距最一致、不規則排列），可以多花一點時間</td><td>面積+Yuksel</td></tr>
</table>
<h3>為什麼要「面積」類方法</h3>
<p>口掃模型的頂點不是均勻的：牙尖、邊緣頂點密，牙齦平坦處頂點稀。直接從頂點取點（隨機或 FPS）會繼承這個疏密。面積類方法先在三角形<b>表面</b>上依面積均勻取點，再縮減，所以不受頂點密度影響。</p>
<p>表面上取出的點沒有自己的 label，一律取<b>所在三角形 3 個頂點中重心座標最大者</b>的 label，不做空間最近鄰：兩顆牙靠得很近但網格不相連時，不會被判成對方的牙。</p>
<h3>參數</h3>
<ul>
<li><b>點數</b>：目標點數。</li>
<li><b>seed</b>：亂數種子，同 seed 結果相同；做多次比較時換 seed。</li>
<li><b>過採樣</b>（面積+FPS / 面積+Yuksel）：先在表面取「點數 × 過採樣」個候選點。5–10 通常夠；越大越均勻但越慢（Yuksel 約與過採樣² 成正比）。</li>
<li><b>法向角</b>（FPS 類 / Yuksel）：兩點法向量夾角 ≥ 此角度時互不排擠。牙縫兩側、上下咬合面靠很近但面對面，不開的話會互相擠掉點；建議 90，0 = 不使用。</li>
</ul>
<h3>怎麼看結果</h3>
<p>結果顯示「最近鄰距」的平均與變異數（CSV 的 <code>nn_mean</code>、<code>nn_var</code>）。比較均勻度時看變異係數 CV = √變異數 ÷ 平均，越小越均勻。參考實測（18 萬頂點下顎、1 萬點）：</p>
<table>
<tr><th>方法</th><th>CV</th><th>耗時</th></tr>
<tr><td>隨機頂點</td><td>0.60</td><td>極快</td></tr>
<tr><td>面積+隨機</td><td>0.52</td><td>極快</td></tr>
<tr><td>頂點 FPS</td><td>0.10</td><td>約 160 ms</td></tr>
<tr><td>面積+FPS ×10</td><td>0.11</td><td>約 90 ms</td></tr>
<tr><td>面積+Yuksel ×10</td><td>0.11</td><td>約 170 ms</td></tr>
</table>
<p>注意：開啟法向角後，牙縫兩側的點在 3D 上會靠很近，CV 會變大（約 0.17–0.21），這是預期的，不要拿來跟沒開的直接比。</p>
<p>選了方法後，「方法」右邊的 <b>?</b> 有該演算法的來源論文與細節。</p>
`,
  dsAlgoTip: '這個演算法的來源與用法',
  smTitle: '簡化網格',
  smTip: '簡化網格：由後端減少三角形數，產生新的網格物件（原模型不變）',
  smMethod: '方法',
  smQem: 'QEM（Garland & Heckbert 1997）',
  smMethodTip: '簡化演算法',
  smTarget: '目標面數',
  smTargetTip: (v: number) => `目標三角形數（此模型 ${v} 個三角形）`,
  smThreshold: 't 配對距離',
  smThresholdTip: '0 = 只收縮網格的邊；> 0 = 距離小於 t 的兩點也可配對合併（單位同模型座標）',
  smProtectBoundary: '邊界保護',
  smProtectBoundaryTip: '保護開放邊界（例如牙齦切面的邊緣）：邊界上的點不會往內縮，只能沿邊界滑動',
  smProtectLabel: 'label 保護',
  smProtectLabelTip: '保護 label 交界（牙 / 牙齦、牙與牙）：不同 label 的點不會合併，交界上的點不會移動',
  smRun: '簡化',
  smRunning: '簡化中…',
  smDone: (a: number, b: number, v: number, ms: string) => `${a} → ${b} 個三角形（頂點 ${v}），${ms} ms`,
  smNotSaved: '未登入：不寫檔，結果只在這個頁面中顯示（重新整理後消失）',
  smFail: (m: string) => `簡化失敗：${m}`,
  smHelpTip: '簡化網格說明',
  smHelpTitle: '簡化網格說明：QEM',
  smHelpBody: `
<h3>這是什麼</h3>
<p>把網格的三角形數減少（例如 20 萬面降到 2 萬面），產生一個新的網格物件，原模型不變。頂點的 label / 顏色取自「離新位置最近的原始頂點」。</p>
<h3>QEM（Garland &amp; Heckbert 1997，原始版本）</h3>
<p>每個頂點累加它周圍所有三角形平面的「距離平方」二次式 Q；收縮一條邊 (v1, v2) 的代價 = v̄ᵀ(Q1+Q2)v̄，v̄ 是使代價最小的新位置（解 3×3 線性系統；矩陣不可逆時改選 v1、v2、中點中最小者）。每次都收縮代價最小的一對，直到三角形數 ≤ 目標。平坦處代價為 0，所以先被簡化；牙尖、牙縫等彎曲處最後才動。</p>
<ul>
<li><b>目標三角形數</b>：簡化到不超過這個數量。有些邊因會造成法向量翻轉或破壞流形而不能收縮，實際數量可能略多。</li>
<li><b>t（配對距離）</b>：0 = 只收縮網格的邊；&gt; 0 時，距離小於 t 的兩點（即使不相連）也可以配對合併，可把相鄰的零碎部分接起來，但可能把牙縫兩側黏在一起，請從小值試起。</li>
<li><b>邊界保護</b>：對開放邊界的每條邊加上很重的懲罰平面（Garland &amp; Heckbert 1998 的做法），邊界點只能沿邊界滑動。</li>
<li><b>label 保護</b>：不同 label 的兩點不合併；有不同 label 鄰居的點只會收縮到原本某個頂點的位置，不會漂移，所以牙 / 牙齦與牙間的交界線不會被磨平（代價是交界附近的面數較難降到很低）。</li>
</ul>
<p>注意：原始 QEM 沒有保護邊界與 label 邊界，牙齦切面的邊緣與牙 / 牙齦的交界會稍微被磨平。</p>
`,
  smCluster: '頂點叢集（Rossignac & Borrel 1993）',
  smCells: '格數',
  smCellsTip: '包圍盒最長邊切成幾格（格子是正立方體），落在同一格的頂點合併成一個；愈小愈簡化，面數由格數決定、不能直接指定',
  smRep: '代表頂點',
  smRepMean: '加權重心（平滑）',
  smRepMax: '最大權重頂點（保留細節位置）',
  smRepTip: '每個叢集用什麼點取代：加權重心 = 以權重（銳利度 × 最長邊）加權平均，結果較平滑；最大權重頂點 = 直接用叢集內最重要的原頂點，不改變保留下來的面',
  smClusterInfo: (c: number, e: number, p: number) => `叢集 ${c} 個；消除掉的懸邊 ${e}、孤點 ${p}（輸出檔只有三角形，不含懸邊 / 孤點）`,
  smHelpTitleCluster: '簡化網格說明：頂點叢集',
  smHelpBodyCluster: `
<h3>頂點叢集（Rossignac &amp; Borrel 1993）</h3>
<p>最原始、最快的簡化方法：把空間切成均勻的格子，落在同一格的頂點合併成一個代表頂點，再把三角形的頂點換成代表頂點，退化與重複的面丟掉。一趟掃描完成（約 O(n)），不需要鄰接結構或堆積，但品質不如 QEM；對牙齒這類細節，格子太大會把相鄰牙或牙縫黏在一起。</p>
<h3>步驟（對應論文第 3 節）</h3>
<ol>
<li><b>Grading</b>：每個頂點一個權重 W = 相接邊最長長度 ÷ 相接邊兩兩夾角的最大值（弧度）。夾角小（尖銳、易在輪廓上）與靠近大面的頂點權重大。論文沒規定兩項怎麼合併，這裡取乘積。</li>
<li><b>Triangulation</b>：本程式的網格本來就是三角形，略過。</li>
<li><b>Clustering</b>：包圍盒最長邊切成「格數」格，格子為正立方體；同格頂點成一個叢集。</li>
<li><b>Synthesis</b>：每個叢集的代表頂點——加權重心（較平滑）或最大權重的原頂點（不擾動保留下來的面）。label / 顏色取自離代表點最近（最大權重則為其本身）的原頂點，因此同一叢集內有不同 label 時會被併成其中一種。</li>
<li><b>Elimination</b>：三個頂點落在同叢集的三角形變成點、兩個同叢集的變成邊；去掉重複三角形、被三角形包住的邊與點。懸邊與孤點在論文中另外繪製，本程式的輸出檔只有三角形，所以只回報數量。</li>
</ol>
<ul>
<li><b>格數</b>：沒有「目標面數」，面數由格數決定（約與格數² 成正比）。先用 20 ～ 60 試，看結果面數再調。</li>
<li>牙齦切面的邊緣、牙 / 牙齦交界沒有任何保護；需要保護時請用 QEM。</li>
</ul>
<p>論文也提到用八元樹把相鄰叢集再合併成多層級（LOD），這裡每次只做單一格數；要多層級就用不同格數各跑一次。</p>
`,
  smOocs: 'OoCS（Lindstrom 2000）',
  smRestrict: '位置限制',
  smRestrictClamp: '夾進格子（clamp）',
  smRestrictPull: '往中心拉（pull）',
  smRestrictTip: '二次式的解跑出格子外時怎麼辦：clamp = 三個座標各自夾在格子範圍內；pull = 沿著往格子中心的方向拉回，剛好進入格子',
  smOocsInfo: (c: number, r: number) => `叢集 ${c} 個，其中 ${r} 個的二次式奇異（有奇異值被捨棄，取離格子中心最近的解）`,
  smHelpTitleOocs: '簡化網格說明：OoCS',
  smHelpBodyOocs: `
<h3>OoCS（Lindstrom 2000）</h3>
<p>在頂點叢集（同一格的頂點合併）的基礎上，用誤差二次式決定每個叢集的代表頂點，而不是取平均或挑一個原頂點，所以牙尖、邊緣等細節保留得比單純叢集好。一趟掃描、不需要鄰接結構，速度跟頂點叢集同等級。</p>
<h3>步驟（對應論文第 3 節）</h3>
<ol>
<li><b>分格與丟面</b>：包圍盒最長邊切成「格數」格（正立方體）。三角形有兩個以上頂點在同一格就丟掉（變成邊或點），其餘保留。</li>
<li><b>二次式</b>：每個保留的三角形算 Q = n nᵀ，n = (x₁×x₂ + x₂×x₃ + x₃×x₁ ; −[x₁,x₂,x₃])（面積加權法向量與三重積；面積大的三角形影響大），加到它三個頂點所在的叢集。每叢集只存 9 個數。</li>
<li><b>求代表頂點</b>：解 A x = b，x 是使叢集內三角形與 x 形成的四面體體積平方和最小的點。</li>
<li><b>穩健求逆</b>：平坦或圓柱狀的區域 A 是奇異的。程式對 A 做 SVD，奇異值 σᵢ/σ₁ ≤ 10⁻³ 的捨棄，取解空間中<b>離格子中心最近</b>的點（x = x̂ + VΣ⁺Uᵀ(b − A x̂)）；可逆時就是 A⁻¹b。有奇異值被捨棄的叢集數會顯示在結果訊息裡（平坦處多是正常的）。</li>
<li><b>位置限制</b>：兩片幾乎平行的面可能使解跑到格子外很遠，所以要限制：<b>clamp</b> 把三個座標各自夾進格子；<b>pull</b> 往格子中心拉到剛好進入格子（方向不變）。</li>
</ol>
<ul>
<li><b>格數</b>：同頂點叢集，沒有目標面數，面數由格數決定。</li>
<li>label / 顏色取自叢集內離代表點最近的原頂點；叢集內有不同 label 時會併成其中一種。</li>
<li>輸出只含三角形（去除完全重複的）；牙齦切面邊緣與牙 / 牙齦交界沒有保護，需要保護時請用 QEM。</li>
</ul>
<p>論文為 out-of-core 設計（三角形湯、單趟串流）；這裡網格已在記憶體，結果與串流版相同。</p>
`,
  dsAlgo: {
    'random-vertex': {
      title: '隨機頂點（random vertex subsampling）',
      body: `
<h3>原理</h3>
<p>從原始頂點中不重複地隨機抽出 N 個。沒有特定的出處，是最基本的做法。</p>
<h3>在文獻中</h3>
<p>許多牙齒分割網路的前處理會先把 mesh 簡化，再從頂點或三角形（cell）中隨機抽固定數量當輸入，例如 MeshSegNet（Lian et al., IEEE TMI 2020）在訓練時從簡化後的 mesh 隨機抽取 cells。</p>
<h3>什麼時候用</h3>
<ul>
<li>當作<b>對照組</b>，量出「不做均勻化」的基準。</li>
<li>每個 epoch 重新抽一次當資料增強（需要的是隨機性，而不是均勻）。</li>
</ul>
<h3>缺點</h3>
<ul>
<li>完全繼承頂點密度：牙尖點多、牙齦平坦處點少。</li>
<li>隨機抽樣會局部成團、局部留洞（實測 CV 約 0.6，最高）。</li>
</ul>
<h3>怎麼用</h3>
<p>只需要「點數」與 seed。點就是原始頂點，label 與顏色直接沿用。</p>
`,
    },
    'area-random': {
      title: '面積+隨機（area-weighted random surface sampling）',
      body: `
<h3>來源與年代</h3>
<ul>
<li>依面積在三角形 mesh 上取隨機點的做法在 1990 年代已普遍使用（例如 Turk, <i>Re-Tiling Polygonal Surfaces</i>, SIGGRAPH 1992）。</li>
<li>三角形內均勻取點的公式常引用 Osada, Funkhouser, Chazelle, Dobkin, <i>Shape Distributions</i>, ACM TOG 2002：<code>p = (1-√r1)A + √r1(1-r2)B + √r1·r2·C</code>。</li>
<li>PointNet（Qi et al., CVPR 2017）的 ModelNet40 點雲就是「依面積在 mesh 表面均勻取點」產生的，之後的 point cloud 論文大多沿用。</li>
</ul>
<h3>原理</h3>
<ol>
<li>依三角形面積比例抽出 N 個三角形（大三角形較常被抽中，可重複）。</li>
<li>在每個三角形內用上面的公式均勻取一點。</li>
<li>label：所在三角形 3 個頂點中重心座標最大者。</li>
</ol>
<h3>什麼時候用</h3>
<ul>
<li>想要「期望上」均勻、不受頂點疏密影響，但不在意局部成團。</li>
<li>訓練時每個 epoch 重抽當資料增強（很快）。</li>
<li>它也是面積+FPS、面積+Yuksel 的第一步。</li>
</ul>
<h3>缺點</h3>
<p>整體密度均勻，但純隨機仍會成團與留洞（實測 CV 約 0.52）。</p>
`,
    },
    fps: {
      title: '頂點 FPS（farthest point sampling）',
      body: `
<h3>來源與年代</h3>
<ul>
<li>貪婪的「每次取離已選點最遠的點」源自 k-center 問題的 2-近似演算法（Gonzalez, 1985）。</li>
<li>在取樣領域的命名與推廣：Eldar, Lindenbaum, Porat, Zeevi, <i>The Farthest Point Strategy for Progressive Image Sampling</i>, IEEE TIP 1997。</li>
<li>PointNet++（Qi et al., NeurIPS 2017）把 FPS 用在 set abstraction 層，之後成為點雲深度學習的標準降採樣，許多牙齒分割網路（如 TSegNet, 2021）也用 FPS。</li>
</ul>
<h3>原理</h3>
<p>由 seed 選起點，之後每一步都選「到已選點集合最近距離最大」的頂點，直到 N 個。本實作用格子加速，結果與樸素 O(n·N) 版本完全相同。</p>
<h3>什麼時候用</h3>
<ul>
<li>要跟 PointNet++ 類論文的前處理一致。</li>
<li>頂點遠比目標點數密時效果很好（實測 CV 約 0.10）。</li>
</ul>
<h3>缺點</h3>
<ul>
<li>只能從頂點中選：目標點距接近頂點間距時（例如牙齦平坦區頂點稀），那裡的點會偏少，分布跟著頂點密度走。</li>
<li>容易選到邊界、尖角等「最遠」的離群點。</li>
</ul>
<h3>怎麼用</h3>
<p>點數、seed（決定起點），法向角建議 90（使用頂點法向量，避免牙縫兩側互相排擠）。</p>
`,
    },
    'area-fps': {
      title: '面積+FPS（area oversampling + FPS）',
      body: `
<h3>來源</h3>
<p>兩階段組合，不是單一篇論文：先用「面積+隨機」（Osada 2002 / PointNet 的做法）在表面取大量候選點，再用 FPS（Eldar 1997 / PointNet++ 2017）縮減。PyTorch3D 的 <code>sample_points_from_meshes</code> 接 FPS 就是這種常見流程。</p>
<h3>原理</h3>
<ol>
<li>在三角形表面依面積均勻取「點數 × 過採樣」個候選點（各自帶著所在三角形與 label）。</li>
<li>在候選點上做 FPS 選出 N 個。</li>
</ol>
<p>候選點的密度已經均勻，所以 FPS「受頂點密度影響」的缺點不再存在。</p>
<h3>什麼時候用</h3>
<ul>
<li><b>一般推薦的預設</b>：均勻（實測 CV 約 0.11）、點數精確、速度快（1 萬點約 90 ms）。</li>
<li>掃描模型頂點疏密差很多（牙尖密、牙齦稀）時。</li>
</ul>
<h3>怎麼用</h3>
<ul>
<li>過採樣：5–10 通常夠；越大越接近「在連續表面上做 FPS」，但越慢。</li>
<li>法向角：建議 90（用所在三角形的法向量）。</li>
</ul>
<h3>缺點</h3>
<p>FPS 的點排列較規則，邊界上的點略多；需要真正 blue-noise 分布時用面積+Yuksel。</p>
`,
    },
    'area-yuksel': {
      title: '面積+Yuksel（weighted sample elimination）',
      body: `
<h3>來源與年代</h3>
<ul>
<li>Cem Yuksel, <i>Sample Elimination for Generating Poisson Disk Sample Sets</i>, Computer Graphics Forum（Eurographics）2015。</li>
<li>背景：Poisson-disk / blue-noise 取樣（任兩點不小於某距離、又不呈規則格狀）可追溯到 Cook, <i>Stochastic Sampling in Computer Graphics</i>, ACM TOG 1986；在 mesh 上的版本如 Corsini, Cignoni, Scopigno, TVCG 2012（MeshLab 的 Poisson-disk sampling）。</li>
<li>Open3D 的 <code>sample_points_poisson_disk</code> 就是用 Yuksel 的方法（預設過採樣 5 倍）。</li>
</ul>
<h3>原理</h3>
<ol>
<li>在表面依面積取「點數 × 過採樣」個候選點。</li>
<li>每個點依「半徑 r_max 內鄰居有多近」計算權重（越擠權重越大）。</li>
<li>反覆刪掉權重最大的點並更新鄰居權重，直到剩下 N 個。</li>
</ol>
<p>不必猜 Poisson-disk 的半徑，點數精確；本實作用 r_max = √(A / (2√3·N))（A = 總面積）、權重 (1 − d / 2r_max)⁸，並使用論文中的 weight limiting。</p>
<h3>什麼時候用</h3>
<ul>
<li>要最好的 blue-noise 分布：點距一致又沒有規則排列，邊界也不會特別多點。</li>
<li>需要精確點數的 Poisson-disk 取樣。</li>
</ul>
<h3>怎麼用</h3>
<ul>
<li>過採樣：5–10 即可；成本約與過採樣² 成正比（×20 會明顯變慢）。</li>
<li>法向角：建議 90（面對面的兩點權重為 0，不互相淘汰）。</li>
</ul>
<h3>缺點</h3>
<p>比面積+FPS 慢約 2 倍（1 萬點 ×10 約 170 ms）；均勻度數值（CV）與面積+FPS 相近。</p>
`,
    },
  },
  labelKinds: (n: number) => `${n} 種label`,
  cardJawTip: '這個檔案是上顎或下顎；「預設」= 依左側 regex 判定',
  jawDefault: '預設',
  jawUpper: 'upper（上）',
  jawLower: 'lower（下）',
  customColor: '自訂',
  customColorTip: '開啟色彩對話框自選顏色',
  hideTip: 'hide：隱藏此物件',
  removeTip: '從目前檢視移除此物件（不會刪除檔案）',
  ctxCopyPath: '複製完整路徑',
  ctxDelete: '刪除檔案',
  ctxDeleteConfirm: (p: string) => `確定要刪除檔案？（無法復原）\n${p}`,
  ctxDeleted: (p: string) => `已刪除：${p}`,
  ctxDeleteFail: (m: string) => `刪除失敗：${m}`,
  ctxCopied: (p: string) => `已複製：${p}`,
  ctxCopyFail: '複製失敗（瀏覽器不允許存取剪貼簿）',
  soloTip: 'solo：只強調此物件；有任何 solo 勾選時，其他物件的 alpha 若高於 0.5 就以 0.5 顯示',
  wireTip: '顯示 mesh 的邊線（黑線）',
  normalTip: '顯示每個頂點的法向量（藍線）',
  curvTip: '以曲率上色（Normal Variation，沿邊計算），會取代 color',
  curvSigned: '凸凹',
  curvSignedTip: '相鄰邊法曲率的平均（帶正負號）：紅 = 凸（牙尖、牙脊），藍 = 凹（窩溝、牙齦線）',
  curvMaxTip: '相鄰邊 |κ| 的最大值：邊緣、稜線最亮',
  curvMinTip: '相鄰邊 |κ| 的最小值：各方向都彎的地方（如牙尖頂）才亮',
  clip: '截斷',
  clipTipSigned: (v: number) => `色階範圍 = ±|κ| 的第 ${v} 百分位；越小對比越強（細微凹凸也上色），越大越不受雜訊極值影響`,
  clipTipSeq: (lo: number, v: number) => `色階範圍 = 第 ${lo}–${v} 百分位；99.5 即 Python clip_percentile 的設定`,
  smooth: '平滑',
  smoothTip: '算曲率前先把法向量與相鄰頂點平均幾次（頂點位置不動），壓掉掃描雜訊、保留較大尺度的凹凸；只影響曲率顏色。0 = 不平滑',
  smoothOff: '關',
  curvHelpTip: '曲率怎麼算、怎麼看？',
  curvHelpTitle: 'curv 說明：曲率的計算與看法',
  curvHelpBody: `
<h3>一句話</h3>
<p>沿著每一條三角形的邊，看「法向量轉了多少」除以「邊有多長」。轉得越快，表面越彎：平坦處接近 0，牙尖、牙齒邊緣、牙齦線很大。</p>
<h3>公式（Normal Variation，沿 edge）</h3>
<p>對每條邊 v₁ → v₂：<code>e = v₂ − v₁</code>、<code>Δn = n₂ − n₁</code>（單位法向量差），<code>κ_edge = (Δn · e) / |e|²</code>。</p>
<p>這是邊方向上<b>法曲率</b>的離散估計：沿 e 走 |e|，法向量約轉 κ·|e|，投影回 e 再除以 |e|² 就得到 κ。驗算：半徑 R 的球每條邊都剛好得到 1/R。</p>
<p>單位是 1/模型長度（牙齒模型通常 mm → <b>1/mm</b>）；倒數是曲率半徑，κ = 0.5 表示彎得像半徑 2 mm 的圓。滑鼠移到圖例上會顯示曲率半徑。</p>
<h3>來源</h3>
<ul>
<li>程式移植自 AppLabelTooth 的 <code>compute_vertex_curvature_normal_variation_edge.py</code>（AI 前處理用）。</li>
<li>「用邊上法向量的差估計曲率」是三角網格曲率估計的經典做法：Rusinkiewicz, <i>Estimating Curvatures and Their Derivatives on Triangle Meshes</i>, 3DPVT 2004 用的正是每條邊的 Δn 與 e（再擬合成曲率張量）。相關的還有 Taubin, ICCV 1995（沿邊的方向法曲率）與 Meyer et al., 2003（cotangent 離散微分算子）。</li>
<li>這裡不擬合張量、不求主曲率，直接把邊上的值合成頂點值，簡單快速，適合上色檢視。</li>
</ul>
<h3>三種模式</h3>
<table>
<tr><th>模式</th><th>每個頂點取</th><th>適合看</th></tr>
<tr><td>凸凹（預設）</td><td>相鄰邊 κ 的平均（帶正負號，近似平均曲率）；紅 = 凸、藍 = 凹、灰 = 平</td><td>牙尖、牙脊（凸）與牙齦線、窩溝、牙間（凹）</td></tr>
<tr><td>max |κ|</td><td>相鄰邊 |κ| 的最大值</td><td>稜線、邊緣：只要一個方向很彎就亮</td></tr>
<tr><td>min |κ|</td><td>相鄰邊 |κ| 的最小值</td><td>各方向都彎的點（例如牙尖頂）</td></tr>
</table>
<ul>
<li>凸凹的紅藍假設法向量朝外；某檔法向量朝內時紅藍會整個顛倒。</li>
<li>min |κ| 不等於最小主曲率：馬鞍形處總有某方向不彎，會接近 0。max / min 用來和 Python 版結果對照。</li>
</ul>
<h3>平滑（關、×1–×20）</h3>
<p>掃描雜訊會讓法向量在小範圍亂跳，曲率圖滿是紅藍斑點。平滑會在計算<b>之前</b>，把每個頂點的法向量換成「自己 + 相鄰頂點」的平均，重複 N 次。</p>
<ul>
<li>只平滑法向量、不動頂點位置（移動頂點會讓三角形變細長、|e| 變小，κ 反而爆大）。</li>
<li>×1–×3 去掉細碎雜訊；×10 以上只剩牙齦線、牙尖等大結構。球面平滑後仍是 1/R。</li>
</ul>
<h3>截斷（p50–p100）</h3>
<p>曲率的分布尾巴很長（中位數約 0.36，最大 1% 超過 6），用最小～最大當色階會幾乎整片同色，所以先截斷，超出的當端點顏色。</p>
<ul>
<li>凸凹：±（|κ| 的第 p 百分位），預設 p90。max / min：第 min(1, 100−p) ～ 第 p 百分位，預設 p95。</li>
<li>越小對比越強；越大越接近原始範圍。雙擊滑桿回預設。</li>
</ul>
<h3>看圖建議</h3>
<ol>
<li>先用預設（凸凹、平滑關、p90）看整體。</li>
<li>斑點太多 → 平滑 ×3–×5。</li>
<li>想看細微起伏 → 截斷往左（例如 p70）；被少數極值洗白 → 往右。</li>
<li>和 Python 前處理對照 → max 或 min、截斷 p99.5、平滑關。</li>
</ol>
<p>第一次勾選才計算並快取（18 萬頂點約 0.2 秒，平滑 ×5 約 0.8 秒）。完整說明見 <code>doc/curvature.md</code>。</p>
`,
  mix: '疊加',
  origShort: '原',
  origTip: '原色（不設定）',
  legendPending: '載入後計算…',
  concave: '凹',
  convex: '凸',
  legendTipSigned: (hi: string, r: string, clip: number) => `κ 單位 1/mm；±${hi} ≈ 曲率半徑 ${r} mm（|κ| ${clip} 百分位截斷）`,
  legendTipSeq: (lo: number, hi: number) => `κ 單位 1/mm；${lo}%–${hi}% 百分位截斷後上色`,
  lobj2JawBoth: '\njaw：上下顎的牙都有（異常）',
  lobj2JawLabel: (j: string) => `\njaw：${j}（依牙位 label）`,
  lobj2JawRegex: (j: string) => `\njaw：${j}（label 沒有牙，依檔名 regex）`,
  loadFailed: (e: string) => `載入失敗：${e}`,
  loading: '載入中…',

  // --- 處理中 / 瀏覽 ---
  busyMore: (n: number) => `等 ${n} 項`,
  busyText: (what: string, secs: number) => `處理中… ${what}（${secs} 秒）`,
  busyTip: (label: string) => `${label}\n第一次進入 .zip 需要解壓縮；按取消就不會進去（原 zip 不會被改動）`,
  emptyDir: '--dir 資料夾內沒有 .lobj / .lobj2 / .stl / .obj / .ply',
  browseCanceled: '已取消（停留在原資料夾）',
  cannotOpenPath: (e: string) => `無法開啟路徑：${e}`,

  // --- 伺服器狀態 ---
  serverPrefix: '伺服器：',
  people: (p: number, t: number) => `${p} 人 / ${t} 分頁`,
  peopleTip: '人＝不同的來源 IP；經 ssh -L 轉發的連線都來自 127.0.0.1，只算一人',
  cpuTip: (cores: number, proc: number) => `伺服器 ${cores} 邏輯核心的整體使用率；lobj-view 本身約 ${proc}%`,
  mem: (u: string, t: string) => `記憶體 ${u}/${t} GB`,
  memTip: (mb: string) => `伺服器整體；lobj-view 本身 ${mb} MB`,
  gpuTip: (name: string, u: number, t: number) => `${name}；顯存 ${u}/${t} MB。這是伺服器的 GPU，3D 繪圖用的是開瀏覽器那台電腦的 GPU`,
  sampling: '資源取樣中…',

  // --- 版本紀錄 / 更新 ---
  versionsErr: (e: string) => `無法取得版本紀錄：${e}`,
  hasUpdate: (v: string) => `⬆ 有新版 v${v}`,
  updCurrent: (c: string, l: string) => `目前版本 v${c}，GitHub 最新版 v${l}`,
  updViewOnGithub: '在 GitHub 查看這個版本',
  updLatest: '已是最新版。',
  updCannot: '目前無法線上更新',
  updApply: (v: string) => `更新到 v${v} 並重新啟動`,
  updApplyHint: '會下載新版取代目前的執行檔，伺服器重新啟動後此頁自動重新整理（已開的模型需重新載入）。',
  updDownloading: (v: string) => `下載 v${v} 中…（依網路速度約數秒到一分鐘）`,
  updFailed: (e: string) => `更新失敗：${e}`,
  updRestarting: (v: string) => `已更新到 v${v}，重新啟動中…`,
  updTimeout: '等候伺服器重新啟動逾時，請手動重新整理此頁（或重新執行 lobj-view）。',
  updChecking: '檢查中…',
  updCheckErr: (e: string) => `無法檢查更新：${e}`,

  // --- 副檔名關聯 ---
  assocDefault: '✓ 預設',
  assocRegisteredCur: (c: string) => `已註冊（目前預設：${c}）`,
  assocRegistered: '已註冊',
  assocUnregCur: (c: string) => `未註冊（目前預設：${c}）`,
  assocUnreg: '未註冊',
  assocRestore: (p: string | null) => `　↩ 還原為：${p ?? '無預設'}`,
  assocUnsupported: '目前只支援 Windows 的副檔名關聯（Linux / macOS 尚未支援）。',
  assocRegister: '註冊所選',
  assocUnregister: '取消註冊並還原所選',
  assocSysSettings: '開啟 Windows 預設應用程式設定',
  assocHint:
    '註冊後，lobj-view 會出現在檔案右鍵「開啟檔案」的清單裡；雙擊檔案會交給執行中的 lobj-view（沒有就啟動並開瀏覽器）。.lobj / .lobj2 沒有其他程式佔用時會直接成為預設；' +
    '.stl / .ply / .obj 通常已有預設程式，Windows 不允許程式自行覆蓋，註冊後請按右邊按鈕，到系統設定自己指定。',
  assocExe: (exe: string) => `執行檔：${exe}`,
  assocErr: (e: string) => `無法取得關聯狀態：${e}`,
  assocNeedOne: '請至少勾選一個副檔名',
  assocDoneReg: '已註冊',
  assocDoneUnreg: '已取消註冊並還原',
  l2Title: '批次轉 .lobj2',
  l2Hint: '把資料夾裡的 .lobj 轉成同名 .lobj2。上 / 下顎由檔名（upper / lower）判斷，判斷不出來的請在該列手動指定。只在伺服器監聽本機位址時可用。',
  l2Back: '回檢視器',
  navView: '檢視',
  navOrganize: '整理',
  navToLobj2: '轉 lobj2',
  navStat: '統計',
  navCt: 'CT',
  ctSeries: '序列',
  ctSlice: '切片',
  ctWindow: '視窗（HU）',
  ctReset: '重設縮放',
  ctHint: '滾輪 / 方向鍵：換張\n點一下（MPR）：三個平面跳到該處\n左鍵拖曳：左右調寬度、上下調中心\n右鍵或 Shift 拖曳：平移\nCtrl + 滾輪 / 兩指捏合：縮放\n雙擊：重設縮放',
  ctRt: '放療示意',
  ctRtBeam: '射束',
  ctRtSpeed: '速度',
  ctRtChart: '每度給的 MU（沿弧）',
  ctRtD95: '95% 劑量',
  ctRtD80: '80% 劑量',
  ctRtD50: '50% 劑量',
  ctRtLoading: '讀取治療計畫與劑量…',
  ctRtNone: '找不到和這組 CT 同座標系的 RTPLAN（會找這個資料夾、上一層與旁邊的資料夾）。',
  ctRtNoDose: '沒有整個計畫的 RTDOSE，只畫射束。',
  ctRtOnlyHfs: '注意：此示意只處理頭先進仰臥（HFS）、治療床 0°，這個計畫的射束方向可能畫錯。',
  ctRtNote: '示意圖：射束依計畫幾何繪製，劑量為治療計畫系統的 RTDOSE；射源距離未按比例。',
  ctDose: '簡化劑量（自己算）',
  ctDoseCp: '算這個控制點',
  ctDosePlan: '算整個計畫',
  ctDoseOn: '顯示劑量切面',
  ctDoseShow: '內容',
  ctDoseMine: '簡化計算',
  ctDoseDiff: '差異',
  ctDoseAxis: '切面',
  ctDoseAxial: '橫切面',
  ctDoseCoronal: '冠狀面',
  ctDoseSagittal: '矢狀面',
  ctDoseModel: '模型',
  ctDosePencil: (tpr: string) => `Pencil beam（TPR20/10 = ${tpr}，未用 RTDOSE 擬合）`,
  ctDosePencilRhoOpt: 'Pencil beam＋密度縮放',
  ctDosePencilRho: (tpr: string) => `Pencil beam，橫向依密度縮放（TPR20/10 = ${tpr}，未用 RTDOSE 擬合）`,
  ctDoseCcc: (tpr: string, mu: string) => `Collapsed cone（TPR20/10 = ${tpr} → μ = ${mu}/cm，未用 RTDOSE 擬合）`,
  ctDoseScatter: '含側向散射',
  ctDoseBasic: '基本',
  ctDoseCal: '輸出校正（用 LUNG003 擬合）',
  ctDoseMcN: '光子數',
  ctDoseMcPrepare: '先用水假體定絕對值（只算一次）…',
  ctDoseMcRunning: (p: string) => `Monte Carlo 計算中… ${p}%`,
  ctDoseMc: (e: string) => `Monte Carlo：光子與電子傳輸，能譜 E·exp(−E/${e})（只由射束品質決定，未用 RTDOSE 擬合）`,
  ctDoseMcNoise: (n: string, p: string) => `${n} 顆光子；高劑量區的統計雜訊約 ±${p}%（1σ，占最大值）`,
  ctDoseCalOn: (x: string) => `已套用輸出校正 ×${x}`,
  ctDoseWhole: '整個計畫（全部療程）',
  ctDoseRegion: 'RTDOSE ≥ 50% 處方劑量的區域（差異以處方劑量為 100%）',
  ctDoseAll: '全部',
  ctDoseLung: '肺（密度 < 0.6）',
  ctDoseTissue: '軟組織與骨',
  ctDoseWarn: '簡化模型、射束參數是概略值：只供教學，不可用於臨床。',
  ctDoseSeg: (b: string, i: number, g0: string, g1: string, mu: string) => `${b} 第 ${i} 段：機架 ${g0}° → ${g1}°，${mu} MU`,
  ctDoseRunning: (n: number, total: number) => `計算中… ${n} / ${total} 段`,
  ctDoseMax: (x: string) => `最大劑量 ${x} cGy（一次療程的這一段）`,
  ctDoseHigh: (calc: string, ref: string, d: string) => `95% 區域平均：簡化 ${calc} Gy、RTDOSE ${ref} Gy（${d}）`,
  ctDoseStat: (mean: string, within: string) => `平均差 ${mean}%，${within}% 的點在 ±5% 內`,
  ctDoseScaled: (s: string) => `把簡化結果乘上 ${s}（讓 95% 區域平均相同）後，只比形狀：`,
  ctDoseLegend: (name: string, lo: string, hi: string) => `${name}：${lo}（藍）～ ${hi}（紅）`,
  ctDoseLegendDiff: (x: string) => `紅 = 簡化算得比 RTDOSE 高，藍 = 低；顏色到底 = ±${x}`,
  ctRtBev: '射源視角',
  ctRtArc: '弧形照射',
  ctRtStatic: '固定角度',
  ctRtMachine: '機器',
  ctRtTech: '技術',
  ctRtEnergy: '能量',
  ctRtDose: '劑量',
  ctRtPlan: '計畫',
  ctRtNow: (g: string, c: string, mu: string, total: string, d: string) => `機架 ${g}° · 準直儀 ${c}°\n已給 ${mu} / ${total} MU · ${d} MU/°`,
  ctRtBeams: (n: number) => `${n} 個射束`,
  ctRtMany: (n: number, f: string) => `找到 ${n} 個計畫，顯示 ${f}`,
  ctIso: '3D 等值面',
  ctIsoLevel: '閾值（HU）',
  ctSkin: '皮膚',
  ctIsoStep: '面內解析度',
  ctIsoLargest: '只留最大的一塊',
  ctIsoRun: '產生（GPU）',
  ctIsoDownload: '⬇ 下載 .ply',
  ctIsoSave: '存到這個資料夾',
  ctIsoOpen: '在檢視分頁開啟',
  ctIsoLoading: '載入整組切片…',
  ctIsoRunning: 'GPU 計算中…',
  ctIsoEmpty: '這個閾值沒有任何表面。',
  ctIsoTotal: '含後處理',
  ctIsoSoftware: '注意：瀏覽器目前用軟體模擬 WebGPU，不是實體 GPU（請檢查硬體加速與顯示卡驅動）。',
  ctIsoNoGpu: '這個瀏覽器無法使用 WebGPU（需要支援的瀏覽器，且以 localhost 或 https 開啟）。',
  ctIsoTooBig: '網格太大：請降低面內解析度或提高閾值。',
  ctIsoThin: '切片太少，無法建立等值面。',
  ctIsoMissing: '有切片載入失敗，無法建立等值面。',
  ctIsoStats: (t: string, v: string) => `${t} 三角形 · ${v} 頂點`,
  ctLayout: '版面',
  ctSingle: '單張',
  ctMpr: 'MPR 三平面',
  ctVr: '3D 體繪製',
  ctVrPreset: '顯示什麼',
  ctVrXray: '透視',
  ctVrMode: '方式',
  ctVrDvr: '體繪製',
  ctVrShift: '閾值平移',
  ctVrOpacity: '不透明度 / 對比',
  ctVrShade: '打光（立體感）',
  ctVrNoTable: '去掉床板',
  ctVrReset: '重設視角',
  ctVrBuilding: '準備體資料…',
  ctVrThin: '切片太少，無法體繪製。',
  ctVrMissing: '有切片載入失敗，無法體繪製。',
  ctVrFail: '體繪製失敗：',
  ctVrLost: '顯示卡連線中斷，請再按一次「3D 體繪製」。',
  ctVrFrom: (side: string) => `剖切：從 ${side} 側`,
  ctProj: '投影',
  ctProjNone: '無',
  ctMean: '平均',
  ctSlab: '投影厚度',
  ctAxial: '軸切面',
  ctCoronal: '冠狀面',
  ctSagittal: '矢狀面',
  ctLoadingVol: (n: number, total: number) => `載入整組切片… ${n} / ${total}`,
  ctTags: 'DICOM 標籤（目前這張）',
  ctOd: '劑量疊圖',
  ctOdAlpha: '不透明度',
  ctOdLow: '低於此值不顯示',
  ctOdNone: '不顯示',
  ctOdSingle: (g: string) => `${g}：單一射束段`,
  ctOdSum: (g: string, n: number) => `${g}：全部 ${n} 個相加`,
  ctOdLoading: (n: number) => `劑量讀取中（${n} 個檔）…`,
  ctOdSumNote: '各射束段等權重相加（檔案沒有 MU），不是治療計畫劑量',
  ctOdDose: '劑量',
  ctOdOnly: '這個資料夾只有劑量檔，請開影像（ct.mha / mr.mha）所在的資料夾。',
  ctFilter: '過濾標籤…',
  ctThick: '厚度',
  ctBadSize: '像素數與序列不符',
  ctLung: '肺',
  ctMediastinum: '縱膈',
  ctBone: '骨',
  ctBrain: '腦',
  ctFromFile: '檔案',
  ctLoading: '讀取中…',
  ctSkipped: (n: number) => `（另有 ${n} 個 DICOM 檔不是可顯示的影像，已略過）`,
  ctNone: '這個資料夾沒有 DICOM 影像，請進入子資料夾。',
  navTip: '切換頁面',
  orgTitle: '整理資料夾',
  orgHint: '壓縮、解壓縮、同步、刪除 zip，以及資料夾的重新命名、拿掉這層、遮蔽名稱。單擊資料夾 / zip 選取，雙擊進入。只在伺服器監聽本機位址時可用。',
  dirOps: '資料夾操作：',
  zipOps: 'zip 操作：',
  selDel: '刪除',
  selDelTip: '刪除所選項目（Delete 鍵）；空資料夾直接刪，不是空的會先問',
  selCount: (n: number) => `已選 ${n} 項`,
  selDelete: (n: number) => `刪除所選 ${n} 項`,
  delNotEmpty: (n: number) => `有 ${n} 個資料夾不是空的，要連同裡面的內容全部刪除嗎？（無法復原）`,
  delDone: (n: number) => `已刪除 ${n} 項`,
  clipCut: (n: number) => `已剪下 ${n} 項，到目的資料夾按 Ctrl+V 貼上`,
  clipCopied: (n: number) => `已複製 ${n} 項，到目的資料夾按 Ctrl+V 貼上`,
  clipMoved: (n: number) => `已移動 ${n} 項到這裡`,
  clipPasted: (n: number) => `已貼上 ${n} 項`,
  orgEmpty: '這個資料夾裡沒有子資料夾或 zip',
  sortTip: '排序方式',
  sortName: '名稱',
  sortMtime: '修改日期',
  sortAscTip: '漸增（點一下改漸減）',
  sortDescTip: '漸減（點一下改漸增）',
  orgNoSel: '先單擊一個資料夾或 zip 來選取',
  maskFiles: '檔名處理',
  fileRule: '處理檔名',
  fileRuleTip: '只處理所選資料夾底下的檔名（regex 取代或保留，可儲存規則；不改資料夾名稱，不需要密碼）',
  fileRuleTitle: (n: string) => `處理「${n}」底下的檔名`,
  fileRuleDepthTip: '處理對象：有選資料夾就是它，否則是目前正在看的資料夾。1＝直接在裡面的檔案（看著清單寫規則）；2＝再往下一層的資料夾裡（往上一層後沿用同規則）；0＝底下所有檔案',
  fileRuleDone: (n: number) => `已完成：${n} 個檔案改名`,
  fileRuleRun: '執行',
  folderRule: '處理資料夾名',
  folderRuleTip: '用同一套規則處理子資料夾的名稱（整個名稱都算主檔名；層 1＝直接的子資料夾，0＝底下所有資料夾）。不需要密碼',
  folderRuleTitle: (n: string) => `處理「${n}」底下的資料夾名稱`,
  folderRuleDone: (n: number) => `已完成：${n} 個資料夾改名`,
  folderRulePreviewSummary: (changed: number, unmatched: number) => `${changed} 個資料夾會改名；規則沒符合 ${unmatched} 個`,
  maskFilesNone: '不動',
  maskFilesEncode: '檔名內的資料夾名稱一併編碼',
  maskFilesRule: '用規則（不可還原）',
  maskKindReplace: '取代',
  maskKindKeep: '保留',
  maskPattern: 'regex（Rust 語法、不分大小寫；作用於主檔名，不含副檔名）',
  maskReplacement: '取代成（空白＝刪除）',
  maskRuleSaved: '已儲存的規則',
  maskRuleNew: '（新規則）',
  maskRuleName: '規則名稱',
  maskRuleSave: '儲存',
  maskRuleDel: '刪除規則',
  maskPreview: '預覽',
  maskPreviewSummary: (folders: number, changed: number, unmatched: number, leaks: number) => `${folders} 個資料夾、${changed} 個檔案會改名；規則沒符合 ${unmatched} 個；仍含原資料夾名稱 ${leaks} 個`,
  maskPreviewConflict: (m: string) => `衝突：${m}，無法執行`,
  maskPreviewMore: '…（只列前 300 筆）',
  maskRuleHint: '取代：符合的部分換成指定文字；保留：只留第一個符合的部分。副檔名一律保留。被刪掉的檔名無法還原，請先預覽。',
  pvPickSheet: '請先選上面的工作表',
  pvCut: (r: number, tr: number, c: number, tc: number) => `只顯示前 ${r} 列（共 ${tr}）、${c} 欄（共 ${tc}）`,
  orgAllFiles: '所有檔案',
  orgAllFilesTip: '預設只列出模型檔（.lobj / .lobj2 / .stl / .obj / .ply）與文件（.md / .txt / .json / .csv / .xlsx）；勾選後列出全部檔案',
  l2Up: '↑ 上一層',
  l2Go: '前往',
  l2PathPh: '資料夾路徑（相對 --dir 或完整路徑），Enter 前往',
  l2ColName: '檔名',
  l2ColJaw: '上 / 下顎',
  l2ColSize: '大小',
  l2ColState: '狀態',
  l2Upper: '上顎',
  l2Lower: '下顎',
  l2Exists: '.lobj2 已存在',
  l2NeedJaw: '需指定上 / 下顎',
  l2Pending: '待轉換',
  l2Converting: '轉換中…',
  l2Converted: (del: boolean): string => (del ? '✓ 已轉換（已刪原檔）' : '✓ 已轉換'),
  l2Failed: (m: string) => `失敗：${m}`,
  l2Empty: '這個資料夾沒有 .lobj 檔',
  l2Delete: '轉換成功後刪除原本的 .lobj',
  l2Run: '轉換勾選的檔案',
  l2Count: (n: number, total: number) => `勾選 ${n} / ${total} 個`,
  l2ConfirmDel: (n: number) => `轉換成功後會刪除 ${n} 個原本的 .lobj，確定？`,
  l2Summary: (ok: number, fail: number) => `完成：成功 ${ok} 個，失敗 ${fail} 個`,
  l2DelOld: '刪除已有 .lobj2 的 .lobj',
  l2DelOldTip: '刪除這個資料夾中「同名 .lobj2 已存在」的 .lobj（刪前會讀回比對頂點 / 三角形數）',
  l2DelOldConfirm: (n: number) => `刪除 ${n} 個已有同名 .lobj2 的 .lobj？`,
  l2Deleted: '✓ 已刪除 .lobj',
  l2DelSummary: (ok: number, fail: number) => `刪除完成：成功 ${ok} 個，失敗 ${fail} 個`,
  l2Recursive: '包含次目錄',
  l2RecursiveTip: '連子資料夾一起列出所有 .lobj（不進入 .zip）',
  l2Scanning: (n: number) => `掃描中…已找到 ${n} 個 .lobj`,
  stTitle: '資料集統計',
  stHint: '以子資料夾為一個病例，統計有無上 / 下顎、檔案數與出現過哪些 FDI；統計完自動輸出 stat.csv 到這個資料夾。輸出只在伺服器監聽本機位址時可用。',
  stHelpTip: '這一頁怎麼用？',
  stHelpTitle: '統計頁說明',
  stHelpBody: `
<h3>這是什麼</h3>
<p>資料集統計：把一個資料集資料夾裡的每個子資料夾視為一個病例，讀取其中的 <code>.lobj2</code>，統計各項目的病例數與百分比。</p>
<h3>基本操作</h3>
<ul>
<li>用「瀏覽…」或路徑列進到<b>資料集資料夾</b>（它的子資料夾才是各個病例），按「統計」。</li>
<li>統計完會自動輸出 <code>stat.csv</code> 到目前資料夾（已存在就覆蓋；只限本機）；之後再開這個資料夾會直接載入它，按「重新產生」才重算。</li>
<li>「⬇ 下載 .csv」把目前顯示的資料下載到瀏覽器那台電腦；「⇄ 轉置」切換直式（手機）/ 橫式（電腦）。</li>
</ul>
<h3>表格的項目</h3>
<table>
<tr><th>項目</th><th>意思</th></tr>
<tr><td>upper / lower</td><td>有上 / 下顎的病例數與 %</td></tr>
<tr><td>upper files / lower files</td><td>上 / 下顎的<b>檔案數</b>（不是病例數，沒有 %）。檔案數 ≠ 病例數，因為一個病例可能有多個檔</td></tr>
<tr><td>ortho</td><td>矯正 case 的病例數與 %</td></tr>
<tr><td>11–48 …</td><td>各 FDI 牙位出現的病例數與 %；乳牙（51–85）病例數為 0 時不顯示</td></tr>
</table>
<h3>segment case 與矯正 case</h3>
<ul>
<li><b>segment case</b>：同顎有 2 檔時是 <code>lower</code> 與 <code>lower_study</code>（有底 / 沒底），這些檔都會讀取，FDI 取聯集。</li>
<li><b>矯正 case</b>：同資料夾同一個顎有 2 個以上非 study 的檔（如 <code>lower_01</code>、<code>lower_14</code>），或檔名含 <code>stage</code> / <code>step</code>。矯正過程可能拔牙、各階段 FDI 不同，所以<b>每個顎只讀第一個檔</b>（依檔名自然排序），其餘略過；備註會註明。</li>
</ul>
<h3>彙整多個資料集</h3>
<p>在「資料集的上一層」按「統計」時，若子資料夾自己已有 <code>stat.csv</code>，就直接把它的各列併進來（不重算），沒有 <code>stat.csv</code> 的才讀 <code>.lobj2</code>。CSV 的 <code>dataset_name</code> 每列各自保留，所以可以一層層往上彙整。已存的 <code>stat.csv</code> 是當時的內容，資料有變動要先到該資料集按「重新產生」。</p>
<h3>備註</h3>
<p>讀不到檔、檔名與 label 的上下顎矛盾、study 與原檔 FDI 不同、沒有 <code>.lobj2</code>、矯正 case 略過檔案等情況，會列在表格下方「有備註的病例」。</p>
<h3>CSV 欄位</h3>
<p><code>dataset_name</code>、<code>case name</code>、<code>upper</code>、<code>lower</code>、<code>upper_files</code>、<code>lower_files</code>、各 FDI（0 / 1，含乳牙）、<code>remark</code>、<code>ortho</code>。</p>`,
  stName: '資料集名稱',
  stNameTip: 'CSV 第一欄 dataset_name。預設為資料夾名稱去掉 ACom_ 前綴，可自行修改',
  stRun: '統計',
  stRerun: '重新產生',
  stDownload: '⬇ 下載 .csv',
  stDownloadTip: '把目前顯示的資料下載成 stat-{資料集名稱}.csv（下載到瀏覽器那台電腦，不寫入伺服器）',
  stRerunTip: '這個資料夾已有 stat.csv，目前顯示的是它的內容；按此重新統計（完成後會自動覆蓋原檔）',
  stTranspose: '⇄ 轉置',
  stTransposeTip: '直式（適合手機）/ 橫式（適合電腦）切換',
  stColItem: '項目',
  stColCount: '病例數',
  stColPct: '%',
  stRemarks: '有備註的病例',
  stLoaded: (n: number) => `已載入 stat.csv（${n} 個病例）`,
  stColCase: '病例',
  stColRemark: '備註',
  stRunning: (i: number, n: number) => `統計中… ${i} / ${n}`,
  stSummary: (n: number, u: number, l: number, r: number) => `${n} 個病例：有上顎 ${u}、有下顎 ${l}、有備註 ${r}`,
  stSaved: (p: string) => `已輸出：${p}`,
  stEmpty: '這個資料夾沒有子資料夾（每個子資料夾視為一個病例）',
  sentenceSep: '。',
};

export type Dict = typeof zh;

const en: Dict = {
  hudResizeTip: 'Drag to resize the left panel (double-click to reset)',
  verTip: 'View version history',
  updateTip: 'Check GitHub for a newer version',
  checkUpdate: 'Check for updates',
  langTip: 'Switch language',
  light: 'Light:',
  lightTip: 'Fixed: light does not follow the view; Headlight: light follows the eye; Three: headlight plus one on each side',
  lightFixed: 'Fixed',
  lightHead: 'Headlight (follows eye)',
  lightThree: 'Three lights (eye + left + right)',
  grid: 'Grid',
  ortho: 'Orthographic',
  single: 'Single-sided',
  singleTip: 'Draw only the front faces (counter-clockwise side); back faces are culled',
  theme: 'Theme:',
  themeAuto: 'Auto (system)',
  themeLight: 'Light',
  themeDark: 'Dark',
  themeHcLight: 'High-contrast light',
  themeHcDark: 'High-contrast dark',
  assocOpen: 'Default app…',
  assocOpenTip: 'Make lobj-view the app that opens these file types (double-click a file to open it)',
  status3Tip: 'Server status (updated about every 5 s)',
  serverLoading: 'Server: …',
  browser: 'Select files',
  pathPh: 'Paste a path and press Enter (/ or \\)',
  jawRePh: 'regex for upper, ; separated',
  selectHint: 'Ctrl/⌘-click to add, Shift-click to select a range, double-click to open only this one; folder / .zip: click to select, double-click to enter',
  cancel: 'Cancel',
  closeBtn: 'Close',
  pickerBtn: 'Browse…',
  pickerBtnTip: 'Open the folder picker (places, pinned and recent folders on the left)',
  zipDir: 'Zip folder',
  zipDirTip: 'Zip the current folder (with subfolders) into <folder>.zip beside it, e.g. to copy to another computer (no download)',
  zipping: 'Zipping…',
  zipOverwrite: 'Overwrite it?',
  zipEx: 'Zip exclude rules',
  zipExNoCase: 'Ignore case',
  zipExTip: '.gitignore syntax, relative to the current folder, one per line. **/pydosert/ skips pydosert folders at any depth; *.tmp skips by extension; /lung01/pydosert/ skips only that one; ! re-includes; # comment.',
  zipExcluded: (l) => `Excluded ${l.length}:\n${l.slice(0, 20).join('\n')}${l.length > 20 ? '\n…' : ''}`,
  zipSync: 'Sync to…',
  zipSyncTip: 'Send the selected zip to another computer with rsync (ssh)',
  dirNew: 'New folder',
  dirNewTip: 'Create a subfolder in the current folder',
  dirNewPrompt: 'Name of the new folder:',
  dirNewDone: (n) => `Created folder "${n}"`,
  dragUpTip: 'Drop the selected items here to move them up one level (hold Ctrl to copy)',
  orgHelpTip: 'How does this page work?',
  orgHelpTitle: 'Organize page help',
  orgHelpBody: `
<h3>What is it</h3>
<p>A housekeeping page for datasets: no 3D, just folders, zips and file names on disk. Go back to "View" to look at models.</p>
<h3>When to use it</h3>
<ul>
<li>Folder / file names contain patient names that must be masked or removed.</li>
<li>You want to move, flatten, rename, create or delete folders in bulk.</li>
<li>You want to zip a folder for another computer ("Zip exclude rules" skips files / folders like .gitignore), or unzip one you received.</li>
</ul>
<h3>Basics</h3>
<ul>
<li>Click to select folders / zips (Ctrl toggles, Shift selects a range, Ctrl+A selects all); double-click to enter; "↑ Up" or double-click ".." goes up.</li>
<li>Move: Ctrl+X, go to the destination, Ctrl+V (Ctrl+C copies). For a nearby target, drag onto a folder, ".." or "↑ Up" (hold Ctrl to copy).</li>
<li>Double-click a .md / .txt / .json / .csv / .xlsx file to view it (no need to tick “All files”).</li>
<li>Delete key or "Delete": empty folders are removed directly, non-empty ones ask first.</li>
<li>Switching pages keeps the current folder.</li>
</ul>
<h3>File names / folder names</h3>
<p>Rename in bulk with a rule (regex, case-insensitive); "Level" = how deep to go (1 = inside the current folder, 0 = everything). The extension is always kept. <b>Always preview first</b>: deleted text cannot be restored, and on any clash nothing is renamed.</p>
<ul>
<li><b>Replace</b>: matched text becomes the given text; empty = delete.</li>
<li><b>Keep</b>: only the first match is kept.</li>
<li>Rules can be saved by name and reused.</li>
</ul>
<h3>Keeping part of a name (capture)</h3>
<p>Wrap the part you want in <code>( )</code>; groups are numbered 1, 2, 3… by their opening parenthesis. Put them back in "Replace with" using <code>$1</code>, <code>$2</code>. The rule must cover the whole name, otherwise unmatched text stays as it is.</p>
<table>
<tr><th>Goal</th><th>Pattern</th><th>Replace with</th><th>Result</th></tr>
<tr><td>Keep the ID only</td><td><code>^.*_(\\d+A)_.*$</code></td><td><code>$1</code></td><td>BCom_123A_John → 123A</td></tr>
<tr><td>Swap two parts</td><td><code>^(\\d+)_(.+)$</code></td><td><code>$2_$1</code></td><td>123_abc → abc_123</td></tr>
<tr><td>Replace only the name</td><td><code>^(.*_\\d+A_).*$</code></td><td><code>\${1}X</code></td><td>BCom_123A_John → BCom_123A_X</td></tr>
</table>
<p>Notes: write <code>\${1}</code> when a letter or digit follows the group; write <code>$$</code> for a literal $; lookaround is not supported.</p>
<h3>More</h3>
<p>Mask / unmask names encodes folder names with a password (compatible with no_user_info.py). Flatten moves a folder's contents up one level and removes the empty folder. These operations are only available when the server listens on a local address (or after logging in).</p>`,
  dirRename: 'Rename',
  dirRenameTip: 'Rename the selected folder',
  dirRenamePrompt: (n) => `New name for "${n}":`,
  dirLevel: 'Level',
  dirLevelTip: '0 = the selected folder itself; N = every folder N levels below it (e.g. 2 under R removes R/aa1/lobj and R/aa2/lobj)',
  dirFlattenLevelConfirm: (n, l) => `Move the contents of every folder ${l} level(s) below "${n}" up one level and delete those folders?`,
  dirFlattenDoneN: (n, f) => `Processed ${f} folders, moved ${n} items up`,
  flatTitle: (n, lv) => (lv === 0 ? `Remove the level "${n}"` : `Remove level ${lv} under "${n}"`),
  flatSummary: (f, m) => `Will process ${f} folders: move ${m} items up one level, then delete those folders:`,
  flatItems: (n) => `${n} items`,
  flatClashHead: (n) => `${n} items do not fit (the parent already has the same name). Resolve them first; nothing will be changed:`,
  flatMore: '(first 300 shown)',
  dirMask: 'Mask names',
  dirMaskTip: 'Mask the names of the first-level subfolders (a-z2-7, restorable with the password; for patient names)',
  dirUnmask: 'Restore names',
  dirUnmaskTip: 'Restore masked subfolder names with the password',
  maskPass: 'Password',
  maskMaskTitle: (n) => `Mask subfolder names under "${n}"`,
  maskUnmaskTitle: (n) => `Restore subfolder names under "${n}"`,
  maskHint: 'Only first-level subfolders change. The password is not stored; remember it (it cannot be recovered). This is obfuscation, not strong encryption.',
  maskDone: (n) => `Done: ${n} folders`,
  dirFlatten: 'Remove this level',
  dirFlattenTip: 'Move everything in the selected folder up one level, then delete the emptied folder',
  dirTimes: 'Fix dates',
  dirTimesTip: 'Set the modified date of the selected folder and every subfolder to the latest (or earliest) modified date of its contents, starting from the innermost',
  timeLatest: 'Latest date',
  timeEarliest: 'Earliest date',
  dirTimesConfirm: (n: string, m: string) => `Set the modified date of ${n} and all its subfolders to the ${m} date of their contents?`,
  timeLatestWord: 'latest',
  timeEarliestWord: 'earliest',
  dirTimesDone: (n: number) => `Updated ${n} folders`,
  dirFlattenConfirm: (n) => `Move the contents of "${n}" up one level and delete "${n}"?`,
  dirFlattenDone: (n) => `Moved ${n} items up`,
  zipExtract: 'Unzip',
  zipExtractTip: 'Extract the selected zip next to it (a single top-level folder is expanded as is; otherwise into a folder named after the zip)',
  unzipping: 'Unzipping…',
  unzipDone: (p, size, n) => `Extracted ${n} files (${(size / 1048576).toFixed(1)} MB): ${p}`,
  zipDel: 'Delete',
  zipDelTip: 'Delete the selected zip file (cannot be undone)',
  zipDelConfirm: (n: string) => `Delete ${n}? This cannot be undone.`,
  syncTitle: 'Sync to another computer',
  syncConnect: 'Connect',
  syncDirPh: 'Remote folder (empty = home), Enter to list',
  syncGo: 'Sync into this folder',
  syncPassPh: 'Password (key passphrase or ssh login password; leave empty with ssh-agent / passwordless key)',
  syncPassHint: 'Enter your key passphrase (if the key has one) or ssh login password in the password field above (used only for this connection, never stored). If you already did, it may be mistyped or the host does not accept your key.',
  syncReadOnly: 'You cannot write to this folder. Pick another one (e.g. under your home directory).',
  syncBg: 'Run in background (tmux)',
  syncBgTip: 'Runs inside tmux on this machine: closing ssh or the page will not interrupt it',
  syncBgNoTmux: 'tmux not found (or unsupported here); foreground transfer only',
  syncBgStarted: (s: string) => `Started in the background (tmux: ${s}). You can close this window, or run: tmux attach -t ${s}`,
  syncJobs: 'Background jobs',
  jobDone: 'done',
  jobFailed: 'failed',
  jobStopped: 'stopped',
  jobClear: 'Remove this entry',
  jobClearAll: 'Clear finished',
  jobClearAllTip: 'Remove all finished (done / failed / stopped) entries; running jobs are kept',
  jobStop: 'Stop',
  syncListing: 'Connecting…',
  syncRunning: 'Transferring… (close this window to cancel)',
  syncDone: (d: string) => `Done: ${d}`,
  zipDone: (p, size, n) => `Zipped ${n} files (${(size / 1048576).toFixed(1)} MB): ${p}`,
  pickerTitle: 'Choose folder and files',
  pickerPlaces: 'Places',
  pickerAlphaTip: 'Background opacity (drag left for more transparency so you can see the main view change)',
  pickerPinned: 'Pinned',
  pickerRecent: 'Recent',
  place_root: '--dir (root folder)',
  place_home: 'Home',
  place_desktop: 'Desktop',
  place_documents: 'Documents',
  place_downloads: 'Downloads',
  pickerPin: 'Pin',
  pickerUnpin: 'Unpin',
  pickerRemove: 'Remove from recent',
  pickerLoading: 'Loading…',
  pickerOpen: 'Open',
  pickerOpenTip: 'Switch the main list to this folder',
  pickerHint: 'Click to add, Ctrl/⌘-click to add more, Shift-click for a range, double-click to open only that one; "Open" switches the main list to this folder',
  details: 'Details',
  assocTitle: 'Default app',
  updateTitle: 'Update lobj-view',

  notSecure: ' — not a secure context; use localhost / ssh -L',

  jawSrcManual: 'set per file',
  jawSrcRegex: 'by regex',
  jawSrcLabel: 'by tooth labels',
  jawSrcNoTooth: 'no teeth in labels, by filename regex',
  jawWhyConflict: '; problem: filename contradicts the verdict',
  jawWhyBoth: '; problem: labels contain both upper and lower teeth',
  jawBadgeTip: (j, src, why) => `${j} (${src})${why}`,
  jawReBad: (segs) => `Invalid regex skipped: ${segs.join(', ')}\n`,
  jawReTip: 'Upper / lower jaw for legacy .lobj (temporary): a filename matching any regex is upper, otherwise lower.\nSeparated by ;, case-insensitive. Each file can be overridden on its object card on the right.',

  convTitle: (name) => `Convert to .lobj2: ${name}`,
  convDescLobj: (jaw) => `Convert labels to FDI as ${jaw} and save as a .lobj2 with the same name in the same folder; the new file keeps the old file's created / modified / accessed times.`,
  convDescOther: 'Save as a .lobj2 with the same name in the same folder, changing only the extension (no labels; all labels are -1); the new file keeps the old file\'s created / modified / accessed times.',
  convDelete: 'Delete the old file afterwards (default)',
  convKeep: 'Keep the old file',
  convOk: 'Convert',
  converting: 'Converting…',
  convDone: (p, deleted) => `Converted to ${p}${deleted ? '; old file deleted' : ''}`,
  failed: (e) => `Failed: ${e}`,
  convBtn: 'to lobj2',
  convBtnTip: (jaw, legacy) =>
    `Save this file as .lobj2 as ${jaw}${legacy ? ' (labels converted to FDI)' : ' (no labels, extension only)'}; the new file keeps the old dates`,

  objects: (n) => `Objects (${n})`,
  noSelection: 'No file selected',
  meshInfo: (v, t) => `${v} vertices, ${t} triangles`,
  pointInfo: (n) => `point cloud, ${n} points`,
  dsTip: 'Sampling trial: the backend picks points from this model and creates a new point-cloud object; results are appended to downsamples.csv one level above the case folder',
  dsMethod: 'method',
  dsRandomVertex: 'random vertices',
  dsAreaRandom: 'area + random',
  dsMethodTip:
    'Random vertices: pick original vertices (biased by vertex density). Area + random: pick triangles in proportion to area and a uniform point inside; the label comes from the triangle vertex with the largest barycentric weight. Vertex FPS: farthest point sampling on the original vertices (sparse where vertices are sparse). Area + FPS: area-weighted oversampling, then farthest point sampling; labels as in area + random. Area + Yuksel: area-weighted oversampling, then Yuksel 2015 weighted sample elimination (Poisson disk / blue noise) with an exact point count',
  dsFps: 'vertex FPS',
  dsAreaFps: 'area + FPS',
  dsAreaYuksel: 'area + Yuksel',
  dsNormal: 'normal°',
  dsNormalTip:
    'Normal condition (degrees): two points whose normals differ by at least this angle do not suppress each other, so close but facing surfaces (both sides of an interdental gap, occlusal contacts) keep their samples. 0 = off; default 90. Vertex FPS uses vertex normals, the others use the normal of the triangle the point lies on',
  dsOversample: 'oversample',
  dsOversampleTip: 'Area + FPS / area + Yuksel: first sample “points × oversample” points on the triangles, then reduce to the target count with FPS or sample elimination (1–100; larger is more uniform but slower)',
  dsCount: 'points',
  dsCountTip: (v) => `Target point count (this model has ${v} vertices; all are taken if exceeded)`,
  dsSeedTip: 'Random seed: same seed gives the same result',
  poseTitle: 'pose normalization',
  poseTip: 'Compute the canonical frame of the arch and add a new object moved into the canonical pose (prototype)',
  poseTeethOnly: 'teeth only (needs labels)',
  poseTeethOnlyTip: 'With tooth labels, use only the tooth mesh; unchecked = whole mesh (gingiva, base included), the same as without labels, for comparison',
  poseRobust: 'robust (closed models: use the base)',
  poseRobustTip: 'Whole mesh only: for closed models (with a base) the flat base marks the root side for the cusp direction, and the base half is dropped before refitting the occlusal plane. Open scans are unaffected',
  poseRun: 'Normalize',
  poseRunning: 'Computing…',
  poseFail: (m) => `Pose normalization failed: ${m}`,
  poseDone: (r) =>
    `${r.jaw === 'upper' ? 'upper' : 'lower'} jaw, ${r.used === 'teeth' ? `teeth only (${r.teeth})` : r.used === 'all-robust' ? 'whole mesh (robust)' : 'whole mesh'}, ${r.ms.toFixed(2)} ms\n` +
    `cusp direction: ${r.z_from === 'area-normals' ? 'area-weighted normals' : r.z_from === 'flat-base' ? 'flat base (closed model)' : 'sum of vertex normals'}; planarity ${r.planarity.toFixed(3)}\n` +
    `U-fit residual ratio ${r.fit_ratio.toFixed(3)}${r.fit_ratio > 0.7 ? '  ⚠ front/back uncertain' : ''}\n` +
    `left/right check ${r.lr_deg == null ? '— (no tooth labels on both sides)' : `${r.lr_deg.toFixed(1)}°${r.lr_deg > 90 ? '  ⚠ geometry and labels are left/right opposite' : ''}`}`,
  poseAiTitle: 'AI pose (pose-ai)',
  poseAiTip: 'Computes the AI canonical frame on the server with the built-in model (no Python), writes <file>.pose.json next to the mesh and applies it; after checking you can accept / reject, written back to the sidecar. You can also batch it first with lobj-view pose-ai',
  poseAiApply: 'Apply AI pose',
  poseAiReload: 'Reload sidecar',
  poseAiAccept: '✓ Accept',
  poseAiReject: '✗ Reject',
  poseAiClear: 'Clear review',
  poseAiNote: 'note (reason for rejecting, optional)',
  poseAiLoading: 'Reading sidecar…',
  poseAiRun: 'Compute AI pose',
  poseAiRerun: 'Recompute',
  poseAiRunning: 'Computing… (TTA ×16, a few seconds)',
  poseAiRerunConfirm: 'This file has a review; recomputing clears it. Continue?',
  poseAiK: 'TTA runs',
  poseAiKTip: 'Number of TTA runs (1–64, default 16): more = steadier but slower; the spread (confidence) needs at least 2',
  poseAiJawAuto: 'Jaw: auto',
  poseAiModelPose: 'Model: own DGCNN',
  poseAiModelNorm: 'Model: IOS-Normalizer (full arch only)',
  poseAiJawUpper: 'Upper',
  poseAiJawLower: 'Lower',
  poseAiInfo: (d) =>
    `${d.jaw === 'upper' ? 'upper' : 'lower'} jaw (${d.jaw_from === 'label' ? 'labels' : d.jaw_from === 'name' ? 'file name' : d.jaw_from === 'arg' ? 'given' : 'guessed'}), ` +
    `${d.scan === 'full' ? 'full arch' : d.scan === 'partial' ? 'partial' : 'full arch (assumed)'}, ${d.method}\n` +
    `${d.method === 'normalizer' ? 'class confidence' : 'TTA spread'} ${d.method === 'normalizer' ? `${((d.confidence ?? 0) * 100).toFixed(0)}%` : `${d.spread_deg.toFixed(1)}°`}${d.low_conf ? '  ⚠ low confidence, check by eye' : ''}\n` +
    `model ${d.model}, ${d.created.slice(0, 16).replace('T', ' ')}\n` +
    `review: ${d.review == null ? 'not reviewed' : `${d.review.status === 'accept' ? '✓ accepted' : '✗ rejected'} (${d.review.at.slice(0, 16).replace('T', ' ')})${d.review.note ? `: ${d.review.note}` : ''}`}`,
  poseHelpTip: 'How is pose normalization computed?',
  poseHelpTitle: 'Pose normalization',
  poseHelpBody: `
<h3>What it is</h3>
<p>Moves the model into a canonical frame and adds it as a new object (the original is unchanged; nothing is written). With tooth labels only the teeth are used; without labels (.stl etc.) the whole mesh is used.</p>
<h3>Frame (anatomical)</h3>
<ul>
<li><b>z</b>: toward the top of the head. <b>Lower</b> jaw occlusal surface faces +z (cusps up), <b>upper</b> faces −z (cusps down); both jaws of one patient end up facing each other as in occlusion.</li>
<li><b>y</b>: forward (incisor side).</li>
<li><b>x</b> = y × z: the patient's right.</li>
<li><b>Origin</b>: area-weighted centroid of the used surface.</li>
</ul>
<h3>How</h3>
<ol>
<li>PCA weighted by triangle area (same as sampling the surface uniformly, so mesh density does not matter). Shortest axis = occlusal normal.</li>
<li>Which way the cusps are: area-weighted normal sum (a crown is a shell open toward the root, so the sum points to the cusps). For a closed model (with a base) the sum is near 0, so the plain sum of vertex normals is used instead (teeth are meshed more densely, so it leans toward the cusps). With “robust” the flat base is used instead: the side with more area whose normals are almost parallel to the occlusal normal is the base = root side (on 240703 BCom closed models the vertex-normal rule picks the wrong side 5–13% of the time, the base rule about 1%); then only the cusp-side half is kept (base dropped) to refit the occlusal plane. Open scans skip this step: the remaining gingiva / palate is asymmetric and the plane gets worse.</li>
<li>Front/back: fit a quadratic to the arch in the occlusal plane (both principal directions are tried, the smaller residual wins); the U opens backward, its apex is the front.</li>
<li>Jaw: lower z = cusp direction, upper z = opposite; x = y × z.</li>
</ol>
<h3>Reading the result</h3>
<ul>
<li><b>Planarity</b> = λmin ÷ λmid: smaller is flatter.</li>
<li><b>U-fit residual ratio</b>: residual of the chosen direction ÷ the other one. Smaller is more certain; near 1 means no clear U (e.g. a partial scan) and front/back may be wrong.</li>
<li><b>Left/right check</b> (labels only): angle between (right teeth, quadrants 1/4 − left teeth) and +x. Near 0° is fine; near 180° means geometry and labels are left/right opposite: the labels are swapped or the model itself is mirrored. Swapped labels can be fixed with the command <code>lobj-view swap-lr</code>.</li>
<li><b>Check by color</b> (when the file has no colors of its own and the default label colors are used): quadrants 2/3 (patient left) are bright, quadrants 1/4 (patient right) are dark. After normalization the −x side should be bright and the +x side dark; the other way round means the labels are swapped left/right.</li>
</ul>`,
  dsRun: 'Sample',
  dsRunning: 'Sampling…',
  dsDone: (n, ms, mean, v) => `${n} points, ${ms} ms, NN distance mean ${mean}, variance ${v}`,
  dsFail: (m) => `Sampling failed: ${m}`,
  dsCsvDl: 'Download CSV',
  dsCsvDlTip: 'Download downsamples.csv one level above this case folder (all sampling results)',
  dsCsvClear: 'Clear results',
  dsCsvClearTip: 'Delete downsamples.csv one level above this case folder; the next sampling run recreates it',
  dsCsvClearConfirm: 'Clear all test results in downsamples.csv? (cannot be undone)',
  dsCsvCleared: (p) => `Cleared ${p}`,
  dsCsvNone: 'No downsamples.csv yet',
  dsHelpTip: 'When should each sampling method be used?',
  dsHelpTitle: 'downsample help: choosing a method',
  dsHelpBody: `
<h3>What it is</h3>
<p>Takes a fixed number of points from the current model (for example the 10k points used to train a point-cloud segmentation network) and measures how evenly they are spread. Each run appends a row to <code>downsamples.csv</code> one level above the case folder, so methods and parameters can be compared.</p>
<h3>Pick by scenario</h3>
<table>
<tr><th>Scenario</th><th>Method</th></tr>
<tr><td>You only want a baseline: what happens if nothing is done</td><td>random vertices</td></tr>
<tr><td>Re-sample every training epoch as augmentation; speed matters, local clumping does not</td><td>area + random</td></tr>
<tr><td>Match PointNet++-style preprocessing, and the mesh is much denser than the target count</td><td>vertex FPS</td></tr>
<tr><td>General use: even spacing regardless of scan vertex density, and fast (<b>default choice</b>)</td><td>area + FPS</td></tr>
<tr><td>Best blue-noise distribution (most consistent spacing, no regular pattern), a bit slower</td><td>area + Yuksel</td></tr>
</table>
<h3>Why the “area” methods</h3>
<p>Intraoral scan vertices are not uniform: dense on cusps and edges, sparse on flat gums. Picking from vertices (random or FPS) inherits that density. Area methods first sample the triangle <b>surface</b> uniformly by area and then reduce, so vertex density does not matter.</p>
<p>A surface point has no label of its own; it always takes the label of the <b>vertex with the largest barycentric coordinate in its own triangle</b>, never a spatial nearest neighbor, so two teeth that are close but not connected in the mesh are never confused.</p>
<h3>Parameters</h3>
<ul>
<li><b>points</b>: target count.</li>
<li><b>seed</b>: random seed; same seed, same result. Change it for repeated comparisons.</li>
<li><b>oversample</b> (area + FPS / area + Yuksel): first take “points × oversample” candidates on the surface. 5–10 is usually enough; larger is more even but slower (Yuksel ≈ oversample²).</li>
<li><b>normal°</b> (FPS methods / Yuksel): two points whose normals differ by at least this angle do not suppress each other. Interdental gaps and occlusal surfaces are close but face each other; without it they push each other’s points out. 90 recommended, 0 = off.</li>
</ul>
<h3>Reading the result</h3>
<p>The result shows the mean and variance of nearest-neighbor distance (CSV <code>nn_mean</code>, <code>nn_var</code>). For evenness use the coefficient of variation CV = √variance ÷ mean; smaller is more even. Measured on a 180k-vertex lower jaw, 10k points:</p>
<table>
<tr><th>Method</th><th>CV</th><th>Time</th></tr>
<tr><td>random vertices</td><td>0.60</td><td>instant</td></tr>
<tr><td>area + random</td><td>0.52</td><td>instant</td></tr>
<tr><td>vertex FPS</td><td>0.10</td><td>~160 ms</td></tr>
<tr><td>area + FPS ×10</td><td>0.11</td><td>~90 ms</td></tr>
<tr><td>area + Yuksel ×10</td><td>0.11</td><td>~170 ms</td></tr>
</table>
<p>注意：原始 QEM 沒有邊界與 label 保護，兩個保護都取消勾選就是原始行為（牙齦切面的邊緣與牙 / 牙齦交界會稍微被磨平）。預設兩個都開啟。</p>
<p>After choosing a method, the <b>?</b> next to “method” explains that algorithm, its source papers and details.</p>
`,
  dsAlgoTip: 'Source and usage of this algorithm',
  smTitle: 'Simplify mesh',
  smTip: 'Simplify mesh: the backend reduces the triangle count and creates a new mesh object (the original is unchanged)',
  smMethod: 'method',
  smQem: 'QEM (Garland & Heckbert 1997)',
  smMethodTip: 'Simplification algorithm',
  smTarget: 'target faces',
  smTargetTip: (v) => `Target triangle count (this model has ${v} triangles)`,
  smThreshold: 't pair distance',
  smThresholdTip: '0 = contract mesh edges only; > 0 = also allow vertices closer than t to be merged (model units)',
  smProtectBoundary: 'protect boundary',
  smProtectBoundaryTip: 'Protect open boundaries (e.g. the rim of the gum cut): boundary points cannot shrink inward, they only slide along the boundary',
  smProtectLabel: 'protect label',
  smProtectLabelTip: 'Protect label borders (tooth / gum, tooth / tooth): points with different labels are never merged and border points do not move',
  smRun: 'Simplify',
  smRunning: 'Simplifying…',
  smDone: (a, b, v, ms) => `${a} → ${b} triangles (${v} vertices), ${ms} ms`,
  smNotSaved: 'Not logged in: nothing is written to the server; the result exists only in this page (gone after reload)',
  smFail: (m) => `Simplify failed: ${m}`,
  smHelpTip: 'Simplify mesh help',
  smHelpTitle: 'Simplify mesh help: QEM',
  smHelpBody: `
<h3>What is this</h3>
<p>Reduces the number of triangles (for example 200k faces down to 20k) and creates a new mesh object; the original model is unchanged. Each vertex takes its label / color from the original vertex nearest to its new position.</p>
<h3>QEM (Garland &amp; Heckbert 1997, original version)</h3>
<p>Each vertex accumulates a quadric Q (sum of squared distances to the planes of its surrounding triangles). Contracting an edge (v1, v2) costs v̄ᵀ(Q1+Q2)v̄, where v̄ is the position minimizing it (solving a 3×3 linear system; if the matrix is singular, the cheapest of v1, v2 and the midpoint is used). The cheapest pair is contracted each time until the triangle count is ≤ the target. Flat areas cost 0 so they go first; curved places such as cusps and gaps between teeth are touched last.</p>
<ul>
<li><b>Target triangles</b>: simplify until at most this many. Some edges cannot be contracted because they would flip normals or break the manifold, so the result may be slightly above the target.</li>
<li><b>t (pair distance)</b>: 0 = contract mesh edges only; &gt; 0 also lets two vertices closer than t (even if not connected) be merged, which can join nearby fragments but may glue the two sides of a gap between teeth together — start with small values.</li>
<li><b>Protect boundary</b>: adds a heavily weighted penalty plane for every open-boundary edge (as in Garland &amp; Heckbert 1998), so boundary points only slide along the boundary.</li>
<li><b>Protect label</b>: two points with different labels are never merged; points with a neighbor of another label only collapse onto an existing vertex position and never drift, so tooth / gum and tooth / tooth borders are not eroded (at the cost that faces near borders are harder to reduce).</li>
</ul>
<p>Note: original QEM has no boundary or label protection; untick both for the original behavior (the rim of the gum cut and the tooth / gum border get slightly eroded). Both are on by default.</p>
`,
  smCluster: 'Vertex clustering (Rossignac & Borrel 1993)',
  smCells: 'cells',
  smCellsTip: 'Number of cells along the longest side of the bounding box (cells are cubes); vertices in the same cell are merged. Smaller = more simplification; the face count follows from this and cannot be set directly',
  smRep: 'representative',
  smRepMean: 'weighted mean (smooth)',
  smRepMax: 'max-weight vertex (keeps detail)',
  smRepTip: 'What replaces a cluster: weighted mean = average weighted by (sharpness × longest edge), smoother; max-weight vertex = the most important original vertex of the cluster, which does not perturb the retained faces',
  smClusterInfo: (c, e, p) => `${c} clusters; eliminated ${e} dangling edges and ${p} isolated points (the output file holds triangles only)`,
  smHelpTitleCluster: 'Simplify mesh help: vertex clustering',
  smHelpBodyCluster: `
<h3>Vertex clustering (Rossignac &amp; Borrel 1993)</h3>
<p>The oldest and fastest simplification: divide space into a uniform grid, merge the vertices in each cell into one representative vertex, replace triangle corners by the representatives and drop degenerate and duplicate faces. One pass (about O(n)), no adjacency structure or heap, but lower quality than QEM; for teeth, a coarse grid glues neighboring teeth or the gaps between them.</p>
<h3>Steps (section 3 of the paper)</h3>
<ol>
<li><b>Grading</b>: each vertex gets a weight W = longest incident edge ÷ largest angle (radians) between any two incident edges. Sharp vertices (likely on the silhouette) and vertices next to large faces weigh more. The paper does not say how to combine the two factors; the product is used here.</li>
<li><b>Triangulation</b>: the mesh is already triangles, skipped.</li>
<li><b>Clustering</b>: the longest side of the bounding box is cut into <i>cells</i> cells (cubic cells); vertices in one cell form a cluster.</li>
<li><b>Synthesis</b>: the representative of a cluster is the weighted mean (smoother) or the original vertex of maximal weight (does not perturb retained faces). Label / color come from the original vertex nearest to the representative (the vertex itself for max-weight), so a cluster with mixed labels takes one of them.</li>
<li><b>Elimination</b>: a triangle whose three vertices fall in one cluster becomes a point, two in one cluster an edge; duplicate triangles, edges bounding a triangle and points bounding an edge or triangle are removed. The paper draws dangling edges and isolated points separately; the output file here holds triangles only, so only their counts are reported.</li>
</ol>
<ul>
<li><b>cells</b>: there is no target face count; the face count follows from the cell count (roughly proportional to cells²). Try 20–60 first, then adjust.</li>
<li>There is no protection of the gum-cut rim or the tooth / gum border; use QEM when you need it.</li>
</ul>
<p>The paper also merges neighboring clusters through an octree to build multiple levels of detail; here each run uses a single cell count — run it with different counts for several levels.</p>
`,
  smOocs: 'OoCS (Lindstrom 2000)',
  smRestrict: 'position limit',
  smRestrictClamp: 'clamp to cell',
  smRestrictPull: 'pull to center',
  smRestrictTip: 'What to do when the quadric solution falls outside its cell: clamp = clamp each coordinate to the cell bounds; pull = move it toward the cell center until it just enters the cell',
  smOocsInfo: (c, r) => `${c} clusters, ${r} with a singular quadric (singular values discarded; the solution closest to the cell center was used)`,
  smHelpTitleOocs: 'Simplify mesh help: OoCS',
  smHelpBodyOocs: `
<h3>OoCS (Lindstrom 2000)</h3>
<p>Builds on vertex clustering (vertices in one grid cell are merged) but places each cluster's representative vertex with an error quadric instead of averaging or picking an original vertex, so cusps and edges survive better than with plain clustering. One pass, no connectivity structure, same speed class as vertex clustering.</p>
<h3>Steps (paper section 3)</h3>
<ol>
<li><b>Grid and discarding</b>: the longest side of the bounding box is split into "cells" cubes. A triangle with two or more vertices in the same cell is dropped (it becomes an edge or a point); the others are kept.</li>
<li><b>Quadric</b>: each kept triangle gets Q = n nᵀ with n = (x₁×x₂ + x₂×x₃ + x₃×x₁ ; −[x₁,x₂,x₃]) (area-weighted normal and triple product, so larger triangles count more) and Q is added to the clusters of its three vertices. Only 9 numbers per cluster.</li>
<li><b>Representative</b>: solve A x = b; x minimizes the sum of squared volumes of the tetrahedra formed by x and the cluster's triangles.</li>
<li><b>Robust inversion</b>: A is singular on flat or cylinder-like regions. A is decomposed with SVD, singular values with σᵢ/σ₁ ≤ 10⁻³ are zeroed, and the solution closest to the <b>cell center</b> is taken (x = x̂ + VΣ⁺Uᵀ(b − A x̂)); when A is invertible this is A⁻¹b. The number of clusters with discarded singular values is shown in the result (many on flat areas is normal).</li>
<li><b>Position limit</b>: two nearly parallel sheets can push the solution far outside the cell, so it is limited: <b>clamp</b> clamps each coordinate to the cell; <b>pull</b> moves it toward the cell center until it just enters the cell (direction unchanged).</li>
</ol>
<ul>
<li><b>cells</b>: as in vertex clustering, there is no target face count; the cell count decides it.</li>
<li>Labels / colors come from the original vertex nearest to the representative; mixed-label clusters become one of them.</li>
<li>The output has triangles only (exact duplicates removed). Gum-cut borders and tooth/gum boundaries are not protected; use QEM if you need that.</li>
</ul>
<p>The paper is designed for out-of-core use (triangle soup, one streaming pass); here the mesh is already in memory and the result is the same as the streaming version.</p>
`,
  dsAlgo: {
    'random-vertex': {
      title: 'Random vertices (random vertex subsampling)',
      body: `
<h3>How it works</h3>
<p>Draws N distinct vertices at random from the original mesh. No specific source; it is the most basic approach.</p>
<h3>In the literature</h3>
<p>Many tooth-segmentation pipelines simplify the mesh and then randomly draw a fixed number of vertices or cells as input; for example MeshSegNet (Lian et al., IEEE TMI 2020) randomly samples cells from the simplified mesh during training.</p>
<h3>When to use</h3>
<ul>
<li>As a <b>baseline</b> to measure “no uniformization”.</li>
<li>Re-drawing every epoch as augmentation (you want randomness, not evenness).</li>
</ul>
<h3>Drawbacks</h3>
<ul>
<li>Fully inherits vertex density: many points on cusps, few on flat gums.</li>
<li>Random draws clump and leave holes (measured CV ≈ 0.6, the worst).</li>
</ul>
<h3>How to use</h3>
<p>Only points and seed. Points are original vertices, so labels and colors are taken as-is.</p>
`,
    },
    'area-random': {
      title: 'Area + random (area-weighted random surface sampling)',
      body: `
<h3>Source and era</h3>
<ul>
<li>Random points on a triangle mesh in proportion to area were common by the 1990s (e.g. Turk, <i>Re-Tiling Polygonal Surfaces</i>, SIGGRAPH 1992).</li>
<li>The uniform-in-triangle formula is usually cited from Osada, Funkhouser, Chazelle, Dobkin, <i>Shape Distributions</i>, ACM TOG 2002: <code>p = (1-√r1)A + √r1(1-r2)B + √r1·r2·C</code>.</li>
<li>PointNet (Qi et al., CVPR 2017) built its ModelNet40 point clouds by sampling the mesh surface uniformly by area; most later point-cloud papers follow it.</li>
</ul>
<h3>How it works</h3>
<ol>
<li>Draw N triangles with probability proportional to area (large triangles more often, repeats allowed).</li>
<li>Take one uniform point inside each with the formula above.</li>
<li>Label: the vertex of that triangle with the largest barycentric coordinate.</li>
</ol>
<h3>When to use</h3>
<ul>
<li>You want density that is even in expectation and independent of vertex density, and local clumping is acceptable.</li>
<li>Per-epoch re-sampling as augmentation (very fast).</li>
<li>It is also the first stage of area + FPS and area + Yuksel.</li>
</ul>
<h3>Drawbacks</h3>
<p>Overall density is even, but pure randomness still clumps and leaves holes (measured CV ≈ 0.52).</p>
`,
    },
    fps: {
      title: 'Vertex FPS (farthest point sampling)',
      body: `
<h3>Source and era</h3>
<ul>
<li>The greedy “always take the point farthest from those chosen” comes from the 2-approximation for the k-center problem (Gonzalez, 1985).</li>
<li>Named and popularized for sampling by Eldar, Lindenbaum, Porat, Zeevi, <i>The Farthest Point Strategy for Progressive Image Sampling</i>, IEEE TIP 1997.</li>
<li>PointNet++ (Qi et al., NeurIPS 2017) uses FPS in its set-abstraction layers; it became the standard downsampling for point-cloud deep learning and is used by many tooth-segmentation networks (e.g. TSegNet, 2021).</li>
</ul>
<h3>How it works</h3>
<p>The seed picks the start; each step then takes the vertex whose distance to the chosen set is largest, until N. This implementation uses a grid for speed and gives exactly the same result as the naive O(n·N) version.</p>
<h3>When to use</h3>
<ul>
<li>To match PointNet++-style preprocessing.</li>
<li>Works very well when vertices are much denser than the target (measured CV ≈ 0.10).</li>
</ul>
<h3>Drawbacks</h3>
<ul>
<li>Can only pick vertices: when target spacing approaches vertex spacing (e.g. sparse flat gums) those areas get fewer points, so the result follows vertex density.</li>
<li>Tends to pick boundary and sharp “farthest” outliers.</li>
</ul>
<h3>How to use</h3>
<p>Points, seed (sets the start), normal° 90 recommended (uses vertex normals so both sides of a gap do not suppress each other).</p>
`,
    },
    'area-fps': {
      title: 'Area + FPS (area oversampling + FPS)',
      body: `
<h3>Source</h3>
<p>A two-stage combination rather than one paper: first “area + random” (Osada 2002 / the PointNet approach) to get many surface candidates, then FPS (Eldar 1997 / PointNet++ 2017) to reduce them. PyTorch3D’s <code>sample_points_from_meshes</code> followed by FPS is this common pipeline.</p>
<h3>How it works</h3>
<ol>
<li>Sample “points × oversample” candidates uniformly by area on the surface (each carries its triangle and label).</li>
<li>Run FPS on the candidates to choose N.</li>
</ol>
<p>The candidates are already evenly dense, so FPS no longer depends on vertex density.</p>
<h3>When to use</h3>
<ul>
<li><b>Recommended default</b>: even (measured CV ≈ 0.11), exact count, fast (~90 ms for 10k points).</li>
<li>Scans whose vertex density varies a lot (dense cusps, sparse gums).</li>
</ul>
<h3>How to use</h3>
<ul>
<li>oversample: 5–10 is usually enough; larger approaches FPS on the continuous surface but is slower.</li>
<li>normal°: 90 recommended (uses each point’s triangle normal).</li>
</ul>
<h3>Drawbacks</h3>
<p>FPS points are somewhat regular and slightly denser on boundaries; use area + Yuksel for a true blue-noise distribution.</p>
`,
    },
    'area-yuksel': {
      title: 'Area + Yuksel (weighted sample elimination)',
      body: `
<h3>Source and era</h3>
<ul>
<li>Cem Yuksel, <i>Sample Elimination for Generating Poisson Disk Sample Sets</i>, Computer Graphics Forum (Eurographics) 2015.</li>
<li>Background: Poisson-disk / blue-noise sampling (no two points closer than a distance, yet no regular grid) goes back to Cook, <i>Stochastic Sampling in Computer Graphics</i>, ACM TOG 1986; a mesh version is Corsini, Cignoni, Scopigno, TVCG 2012 (MeshLab’s Poisson-disk sampling).</li>
<li>Open3D’s <code>sample_points_poisson_disk</code> uses Yuksel’s method (default oversample 5).</li>
</ul>
<h3>How it works</h3>
<ol>
<li>Sample “points × oversample” candidates on the surface by area.</li>
<li>Give each point a weight from how close its neighbors within r_max are (more crowded = heavier).</li>
<li>Repeatedly remove the heaviest point and update its neighbors until N remain.</li>
</ol>
<p>No Poisson-disk radius to guess and the count is exact. This implementation uses r_max = √(A / (2√3·N)) (A = total area), weight (1 − d / 2r_max)⁸, and the paper’s weight limiting.</p>
<h3>When to use</h3>
<ul>
<li>Best blue-noise distribution: consistent spacing without a regular pattern and no extra points on boundaries.</li>
<li>Poisson-disk sampling with an exact point count.</li>
</ul>
<h3>How to use</h3>
<ul>
<li>oversample: 5–10; cost grows about with oversample² (×20 is noticeably slower).</li>
<li>normal°: 90 recommended (facing points get weight 0 and do not eliminate each other).</li>
</ul>
<h3>Drawbacks</h3>
<p>About 2× slower than area + FPS (~170 ms for 10k points ×10); the evenness number (CV) is similar to area + FPS.</p>
`,
    },
  },
  labelKinds: (n) => `${n} ${n === 1 ? 'label' : 'labels'}`,
  cardJawTip: 'Is this file the upper or lower jaw? "Default" = by the regex on the left',
  jawDefault: 'Default',
  jawUpper: 'upper',
  jawLower: 'lower',
  customColor: 'Custom',
  customColorTip: 'Pick any color from the color dialog',
  hideTip: 'hide: hide this object',
  removeTip: 'Remove this object from the current view (the file is not deleted)',
  ctxCopyPath: 'Copy full path',
  ctxDelete: 'Delete file',
  ctxDeleteConfirm: (p) => `Delete this file? (cannot be undone)\n${p}`,
  ctxDeleted: (p) => `Deleted: ${p}`,
  ctxDeleteFail: (m) => `Delete failed: ${m}`,
  ctxCopied: (p: string) => `Copied: ${p}`,
  ctxCopyFail: 'Copy failed (the browser blocked clipboard access)',
  soloTip: 'solo: emphasize this object; while any solo is checked, other objects with alpha above 0.5 are shown at 0.5',
  wireTip: 'Show mesh edges (black lines)',
  normalTip: 'Show the normal of every vertex (blue lines)',
  curvTip: 'Color by curvature (normal variation along edges); replaces color',
  curvSigned: 'convex/concave',
  curvSignedTip: 'Mean signed normal curvature of adjacent edges: red = convex (cusps, ridges), blue = concave (fissures, gum line)',
  curvMaxTip: 'Max |κ| of adjacent edges: edges and ridges are brightest',
  curvMinTip: 'Min |κ| of adjacent edges: bright only where it curves in every direction (e.g. cusp tips)',
  clip: 'clip',
  clipTipSigned: (v) => `Color range = ${v}th percentile of ±|κ|; smaller = more contrast (subtle bumps colored), larger = less affected by noisy extremes`,
  clipTipSeq: (lo, v) => `Color range = ${lo}–${v}th percentile; 99.5 matches Python clip_percentile`,
  smooth: 'smooth',
  smoothTip: 'Average normals with neighbouring vertices this many times before computing curvature (vertices do not move); removes scan noise and keeps larger features. Affects curvature colors only. 0 = off',
  smoothOff: 'off',
  curvHelpTip: 'How is curvature computed and read?',
  curvHelpTitle: 'curv help: computing and reading curvature',
  curvHelpBody: `
<h3>In one sentence</h3>
<p>Along every triangle edge, look at how much the normal turns divided by how long the edge is. The faster it turns, the more curved the surface: near 0 on flat areas, large on cusps, tooth edges and the gum line.</p>
<h3>Formula (normal variation along edges)</h3>
<p>For each edge v₁ → v₂: <code>e = v₂ − v₁</code>, <code>Δn = n₂ − n₁</code> (difference of unit normals), <code>κ_edge = (Δn · e) / |e|²</code>.</p>
<p>This is a discrete estimate of the <b>normal curvature</b> in the edge direction: walking |e| along e turns the normal by about κ·|e|; projecting onto e and dividing by |e|² leaves κ. Check: on a sphere of radius R every edge gives exactly 1/R.</p>
<p>Units are 1 / model length (tooth models are usually mm → <b>1/mm</b>); the reciprocal is the radius of curvature, so κ = 0.5 bends like a circle of radius 2 mm. Hover the legend to see the radius.</p>
<h3>Source</h3>
<ul>
<li>Ported from AppLabelTooth’s <code>compute_vertex_curvature_normal_variation_edge.py</code> (AI preprocessing).</li>
<li>Estimating curvature from normal differences along edges is a classic triangle-mesh technique: Rusinkiewicz, <i>Estimating Curvatures and Their Derivatives on Triangle Meshes</i>, 3DPVT 2004 uses exactly the per-edge Δn and e (then fits a curvature tensor). Related: Taubin, ICCV 1995 (directional normal curvature along edges) and Meyer et al., 2003 (cotangent discrete operators).</li>
<li>Here no tensor is fitted and no principal curvatures are solved; edge values are combined per vertex directly, which is simple and fast for coloring.</li>
</ul>
<h3>Three modes</h3>
<table>
<tr><th>Mode</th><th>Per vertex</th><th>Good for</th></tr>
<tr><td>convex/concave (default)</td><td>mean of adjacent edge κ (signed, ≈ mean curvature); red = convex, blue = concave, gray = flat</td><td>cusps, ridges (convex) vs gum line, fissures, interdental areas (concave)</td></tr>
<tr><td>max |κ|</td><td>largest adjacent |κ|</td><td>ridges and edges: lights up if any direction bends strongly</td></tr>
<tr><td>min |κ|</td><td>smallest adjacent |κ|</td><td>points curved in every direction (e.g. cusp tips)</td></tr>
</table>
<ul>
<li>Red/blue assumes outward normals; if a file’s normals point inward the colors flip.</li>
<li>min |κ| is not the minimum principal curvature: at saddles some direction does not bend, so it is near 0. max / min exist for comparison with the Python version.</li>
</ul>
<h3>smooth (off, ×1–×20)</h3>
<p>Scan noise makes normals jitter locally, covering the map with red/blue speckles. Smoothing replaces each vertex normal with the average of itself and its neighbors, N times, <b>before</b> computing.</p>
<ul>
<li>Only normals are smoothed, never positions (moving vertices makes thin triangles, smaller |e|, and κ blows up).</li>
<li>×1–×3 removes fine noise; ×10+ keeps only large structures such as the gum line and cusps. A sphere still gives 1/R after smoothing.</li>
</ul>
<h3>clip (p50–p100)</h3>
<p>Curvature has a very long tail (median ≈ 0.36, top 1% above 6); a min–max color range would paint almost everything one color, so values are clipped and outliers take the end colors.</p>
<ul>
<li>Convex/concave: ±(p-th percentile of |κ|), default p90. max / min: min(1, 100−p)-th to p-th percentile, default p95.</li>
<li>Lower = more contrast; higher = closer to the raw range. Double-click the slider to reset.</li>
</ul>
<h3>Suggested workflow</h3>
<ol>
<li>Start with defaults (convex/concave, smoothing off, p90).</li>
<li>Too speckled → smoothing ×3–×5.</li>
<li>Want finer relief → move clip left (e.g. p70); washed out by a few extremes → move right.</li>
<li>Compare with Python preprocessing → max or min, clip p99.5, smoothing off.</li>
</ol>
<p>Computed and cached on first check (180k vertices ≈ 0.2 s, smoothing ×5 ≈ 0.8 s). Full notes in <code>doc/curvature.md</code>.</p>
`,
  mix: 'mix',
  origShort: '∅',
  origTip: 'Original color (unset)',
  legendPending: 'computed after loading…',
  concave: 'concave',
  convex: 'convex',
  legendTipSigned: (hi, r, clip) => `κ in 1/mm; ±${hi} ≈ radius of curvature ${r} mm (clipped at the ${clip}th percentile of |κ|)`,
  legendTipSeq: (lo, hi) => `κ in 1/mm; colored after clipping to the ${lo}%–${hi}% percentiles`,
  lobj2JawBoth: '\njaw: both upper and lower teeth (problem)',
  lobj2JawLabel: (j) => `\njaw: ${j} (by tooth labels)`,
  lobj2JawRegex: (j) => `\njaw: ${j} (no teeth in labels, by filename regex)`,
  loadFailed: (e) => `Failed to load: ${e}`,
  loading: 'Loading…',

  busyMore: (n) => `${n} items`,
  busyText: (what, secs) => `Working… ${what} (${secs} s)`,
  busyTip: (label) => `${label}\nThe first visit to a .zip extracts it; Cancel stays out (the zip itself is never modified)`,
  emptyDir: 'No .lobj / .lobj2 / .stl / .obj / .ply in the --dir folder',
  browseCanceled: 'Canceled (stayed in the current folder)',
  cannotOpenPath: (e) => `Cannot open path: ${e}`,

  serverPrefix: 'Server: ',
  people: (p, t) => `${p} ${p === 1 ? 'person' : 'people'} / ${t} ${t === 1 ? 'tab' : 'tabs'}`,
  peopleTip: 'People = distinct source IPs; connections forwarded by ssh -L all come from 127.0.0.1 and count as one',
  cpuTip: (cores, proc) => `Overall usage of the server's ${cores} logical cores; lobj-view itself about ${proc}%`,
  mem: (u, t) => `Memory ${u}/${t} GB`,
  memTip: (mb) => `Whole server; lobj-view itself ${mb} MB`,
  gpuTip: (name, u, t) => `${name}; VRAM ${u}/${t} MB. This is the server's GPU; 3D rendering uses the GPU of the computer running the browser`,
  sampling: 'Sampling resources…',

  versionsErr: (e) => `Cannot load version history: ${e}`,
  hasUpdate: (v) => `⬆ New v${v}`,
  updCurrent: (c, l) => `Current v${c}, latest on GitHub v${l}`,
  updViewOnGithub: 'View this release on GitHub',
  updLatest: 'You are up to date.',
  updCannot: 'Online update is not available right now',
  updApply: (v) => `Update to v${v} and restart`,
  updApplyHint: 'Downloads the new version to replace the current executable; after the server restarts this page reloads (open models need to be reloaded).',
  updDownloading: (v) => `Downloading v${v}… (a few seconds to a minute, depending on the network)`,
  updFailed: (e) => `Update failed: ${e}`,
  updRestarting: (v) => `Updated to v${v}, restarting…`,
  updTimeout: 'Timed out waiting for the server to restart; reload this page manually (or run lobj-view again).',
  updChecking: 'Checking…',
  updCheckErr: (e) => `Cannot check for updates: ${e}`,

  assocDefault: '✓ default',
  assocRegisteredCur: (c) => `registered (current default: ${c})`,
  assocRegistered: 'registered',
  assocUnregCur: (c) => `not registered (current default: ${c})`,
  assocUnreg: 'not registered',
  assocRestore: (p) => `  ↩ restores to: ${p ?? 'no default'}`,
  assocUnsupported: 'File associations are only supported on Windows (not yet on Linux / macOS).',
  assocRegister: 'Register selected',
  assocUnregister: 'Unregister and restore selected',
  assocSysSettings: 'Open Windows default apps settings',
  assocHint:
    'Once registered, lobj-view appears in the "Open with" list of the right-click menu; double-clicking a file hands it to the running lobj-view (or starts it and opens the browser). .lobj / .lobj2 become the default if no other app owns them; ' +
    '.stl / .ply / .obj usually already have a default app that Windows does not let programs override, so after registering use the button on the right to choose it in system settings.',
  assocExe: (exe) => `Executable: ${exe}`,
  assocErr: (e) => `Cannot read association status: ${e}`,
  assocNeedOne: 'Select at least one extension',
  assocDoneReg: 'Registered',
  assocDoneUnreg: 'Unregistered and restored',
  l2Title: 'Batch convert to .lobj2',
  l2Hint: 'Convert the .lobj files in a folder to .lobj2 with the same name. The jaw is taken from the file name (upper / lower); set it by hand on rows where it cannot be told. Only available when the server listens on localhost.',
  l2Back: 'Back to viewer',
  navView: 'View',
  navOrganize: 'Organize',
  navToLobj2: 'To lobj2',
  navStat: 'Stats',
  navCt: 'CT',
  ctSeries: 'Series',
  ctSlice: 'Slice',
  ctWindow: 'Window (HU)',
  ctReset: 'Reset zoom',
  ctHint: 'Wheel / arrow keys: change slice\nClick (MPR): move all planes there\nLeft drag: horizontal = width, vertical = center\nRight or Shift drag: pan\nCtrl + wheel / pinch: zoom\nDouble-click: reset zoom',
  ctRt: 'RT delivery',
  ctRtBeam: 'Beam',
  ctRtSpeed: 'Speed',
  ctRtChart: 'MU per degree (along the arc)',
  ctRtD95: '95% dose',
  ctRtD80: '80% dose',
  ctRtD50: '50% dose',
  ctRtLoading: 'Loading plan and dose…',
  ctRtNone: 'No RTPLAN in the same frame of reference as this CT (looked in this folder, its parent and siblings).',
  ctRtNoDose: 'No plan RTDOSE; drawing beams only.',
  ctRtOnlyHfs: 'Note: only head-first supine with couch 0° is handled; beam directions may be wrong for this plan.',
  ctRtNote: 'Schematic: beams drawn from plan geometry; dose is the planning system RTDOSE; source distance not to scale.',
  ctDose: 'Simplified dose (own)',
  ctDoseCp: 'This control point',
  ctDosePlan: 'Whole plan',
  ctDoseOn: 'Show dose slice',
  ctDoseShow: 'Content',
  ctDoseMine: 'Simplified',
  ctDoseDiff: 'Difference',
  ctDoseAxis: 'Plane',
  ctDoseAxial: 'Axial',
  ctDoseCoronal: 'Coronal',
  ctDoseSagittal: 'Sagittal',
  ctDoseModel: 'Model',
  ctDosePencil: (tpr: string) => `Pencil beam (TPR20/10 = ${tpr}, not fitted to RTDOSE)`,
  ctDosePencilRhoOpt: 'Pencil beam + density scaling',
  ctDosePencilRho: (tpr: string) => `Pencil beam, lateral density scaling (TPR20/10 = ${tpr}, not fitted to RTDOSE)`,
  ctDoseCcc: (tpr: string, mu: string) => `Collapsed cone (TPR20/10 = ${tpr} → μ = ${mu}/cm, not fitted to RTDOSE)`,
  ctDoseScatter: 'With lateral scatter',
  ctDoseBasic: 'Basic',
  ctDoseCal: 'Output calibration (fitted on LUNG003)',
  ctDoseMcN: 'Photons',
  ctDoseMcPrepare: 'Setting the absolute scale with a water phantom (once)…',
  ctDoseMcRunning: (p: string) => `Monte Carlo running… ${p}%`,
  ctDoseMc: (e: string) => `Monte Carlo: photon and electron transport, spectrum E·exp(−E/${e}) (set from beam quality only, not fitted to RTDOSE)`,
  ctDoseMcNoise: (n: string, p: string) => `${n} photons; statistical noise in the high-dose region about ±${p}% (1σ, of maximum)`,
  ctDoseCalOn: (x: string) => `Output calibration ×${x} applied`,
  ctDoseWhole: 'Whole plan (all fractions)',
  ctDoseRegion: 'Where RTDOSE ≥ 50% of prescription (differences as % of prescription)',
  ctDoseAll: 'All',
  ctDoseLung: 'Lung (density < 0.6)',
  ctDoseTissue: 'Soft tissue and bone',
  ctDoseWarn: 'Simplified model with rough beam parameters: teaching only, not for clinical use.',
  ctDoseSeg: (b: string, i: number, g0: string, g1: string, mu: string) => `${b} segment ${i}: gantry ${g0}° → ${g1}°, ${mu} MU`,
  ctDoseRunning: (n: number, total: number) => `Computing… ${n} / ${total} segments`,
  ctDoseMax: (x: string) => `Max dose ${x} cGy (this segment, one fraction)`,
  ctDoseHigh: (calc: string, ref: string, d: string) => `Mean in 95% region: simplified ${calc} Gy, RTDOSE ${ref} Gy (${d})`,
  ctDoseStat: (mean: string, within: string) => `mean diff ${mean}%, ${within}% of points within ±5%`,
  ctDoseScaled: (s: string) => `After scaling by ${s} (same mean in the 95% region), shape only:`,
  ctDoseLegend: (name: string, lo: string, hi: string) => `${name}: ${lo} (blue) – ${hi} (red)`,
  ctDoseLegendDiff: (x: string) => `Red = higher than RTDOSE, blue = lower; full color = ±${x}`,
  ctRtBev: 'beam’s eye view',
  ctRtArc: 'Arc',
  ctRtStatic: 'Static angles',
  ctRtMachine: 'Machine',
  ctRtTech: 'Technique',
  ctRtEnergy: 'Energy',
  ctRtDose: 'Dose',
  ctRtPlan: 'Plan',
  ctRtNow: (g: string, c: string, mu: string, total: string, d: string) => `Gantry ${g}° · collimator ${c}°\n${mu} / ${total} MU · ${d} MU/°`,
  ctRtBeams: (n: number) => `${n} beam(s)`,
  ctRtMany: (n: number, f: string) => `${n} plans found, showing ${f}`,
  ctIso: '3D isosurface',
  ctIsoLevel: 'Threshold (HU)',
  ctSkin: 'Skin',
  ctIsoStep: 'In-plane resolution',
  ctIsoLargest: 'Keep largest piece only',
  ctIsoRun: 'Generate (GPU)',
  ctIsoDownload: '⬇ Download .ply',
  ctIsoSave: 'Save to this folder',
  ctIsoOpen: 'Open in viewer',
  ctIsoLoading: 'Loading all slices…',
  ctIsoRunning: 'Running on GPU…',
  ctIsoEmpty: 'No surface at this threshold.',
  ctIsoTotal: 'total',
  ctIsoSoftware: 'Note: the browser is emulating WebGPU in software, not using a physical GPU (check hardware acceleration and the graphics driver).',
  ctIsoNoGpu: 'WebGPU is not available (needs a supporting browser, opened via localhost or https).',
  ctIsoTooBig: 'Mesh too large: lower the in-plane resolution or raise the threshold.',
  ctIsoThin: 'Too few slices for an isosurface.',
  ctIsoMissing: 'Some slices failed to load; cannot build the isosurface.',
  ctIsoStats: (t: string, v: string) => `${t} triangles · ${v} vertices`,
  ctLayout: 'Layout',
  ctSingle: 'Single',
  ctMpr: 'MPR',
  ctVr: '3D volume',
  ctVrPreset: 'Show',
  ctVrXray: 'See-through',
  ctVrMode: 'Method',
  ctVrDvr: 'Volume',
  ctVrShift: 'Threshold shift',
  ctVrOpacity: 'Opacity / contrast',
  ctVrShade: 'Shading',
  ctVrNoTable: 'Remove table',
  ctVrReset: 'Reset view',
  ctVrBuilding: 'Preparing volume…',
  ctVrThin: 'Too few slices for volume rendering.',
  ctVrMissing: 'Some slices failed to load; cannot render the volume.',
  ctVrFail: 'Volume rendering failed:',
  ctVrLost: 'Lost the graphics device. Click “3D volume” again.',
  ctVrFrom: (side: string) => `Cut from ${side} side`,
  ctProj: 'Projection',
  ctProjNone: 'None',
  ctMean: 'Average',
  ctSlab: 'Slab thickness',
  ctAxial: 'Axial',
  ctCoronal: 'Coronal',
  ctSagittal: 'Sagittal',
  ctLoadingVol: (n: number, total: number) => `Loading all slices… ${n} / ${total}`,
  ctTags: 'DICOM tags (current slice)',
  ctOd: 'Dose overlay',
  ctOdAlpha: 'Opacity',
  ctOdLow: 'Hide below',
  ctOdNone: 'Off',
  ctOdSingle: (g: string) => `${g}: one segment`,
  ctOdSum: (g: string, n: number) => `${g}: sum of all ${n}`,
  ctOdLoading: (n: number) => `Loading dose (${n} file(s))…`,
  ctOdSumNote: 'Segments are added with equal weight (the files carry no MU); this is not a plan dose',
  ctOdDose: 'Dose',
  ctOdOnly: 'This folder only has dose files; open the folder with the images (ct.mha / mr.mha).',
  ctFilter: 'Filter tags…',
  ctThick: 'thickness',
  ctBadSize: 'Pixel count does not match the series',
  ctLung: 'Lung',
  ctMediastinum: 'Mediastinum',
  ctBone: 'Bone',
  ctBrain: 'Brain',
  ctFromFile: 'From file',
  ctLoading: 'Loading…',
  ctSkipped: (n: number) => `(${n} DICOM file(s) skipped: not displayable images)`,
  ctNone: 'No DICOM images in this folder. Open a subfolder.',
  navTip: 'Switch page',
  orgTitle: 'Organize folders',
  orgHint: 'Zip, unzip, sync, delete zips; rename a folder, remove a level, mask names. Click a folder / zip to select it, double-click to enter. Only available when the server listens on localhost.',
  dirOps: 'Folder actions:',
  zipOps: 'Zip actions:',
  selDel: 'Delete',
  selDelTip: 'Delete the selected items (Delete key); empty folders go right away, non-empty ones ask first',
  selCount: (n) => `${n} selected`,
  selDelete: (n) => `Delete ${n} selected`,
  delNotEmpty: (n) => `${n} folder(s) are not empty. Delete them with all their contents? (cannot be undone)`,
  delDone: (n) => `Deleted ${n} item(s)`,
  clipCut: (n) => `Cut ${n} item(s). Press Ctrl+V in the target folder`,
  clipCopied: (n) => `Copied ${n} item(s). Press Ctrl+V in the target folder`,
  clipMoved: (n) => `Moved ${n} item(s) here`,
  clipPasted: (n) => `Pasted ${n} item(s)`,
  orgEmpty: 'No subfolders or zips in this folder',
  sortTip: 'Sort by',
  sortName: 'Name',
  sortMtime: 'Date modified',
  sortAscTip: 'Ascending (click for descending)',
  sortDescTip: 'Descending (click for ascending)',
  orgNoSel: 'Click a folder or zip to select it first',
  maskFiles: 'File names',
  fileRule: 'File names',
  fileRuleTip: 'Only process file names under the selected folder (regex replace / keep, saved rules; folder names are not changed, no password)',
  fileRuleTitle: (n: string) => `File names under "${n}"`,
  fileRuleDepthTip: 'Target: the selected folder, otherwise the folder you are viewing. 1 = files directly inside (write the rule while looking at the list); 2 = inside the subfolders (reuse the same rule one level up); 0 = all files below',
  fileRuleDone: (n: number) => `Done: ${n} files renamed`,
  fileRuleRun: 'Run',
  folderRule: 'Folder names',
  folderRuleTip: 'Apply the same rule to subfolder names (the whole name counts as the stem; level 1 = direct subfolders, 0 = all folders below). No password',
  folderRuleTitle: (n: string) => `Folder names under "${n}"`,
  folderRuleDone: (n: number) => `Done: ${n} folders renamed`,
  folderRulePreviewSummary: (changed: number, unmatched: number) => `${changed} folders will be renamed; ${unmatched} not matched by the rule`,
  maskFilesNone: 'Leave as is',
  maskFilesEncode: 'Encode the folder name inside file names too',
  maskFilesRule: 'Use a rule (irreversible)',
  maskKindReplace: 'Replace',
  maskKindKeep: 'Keep',
  maskPattern: 'regex (Rust syntax, case-insensitive; applied to the stem, without the extension)',
  maskReplacement: 'Replace with (empty = delete)',
  maskRuleSaved: 'Saved rules',
  maskRuleNew: '(new rule)',
  maskRuleName: 'Rule name',
  maskRuleSave: 'Save',
  maskRuleDel: 'Delete rule',
  maskPreview: 'Preview',
  maskPreviewSummary: (folders: number, changed: number, unmatched: number, leaks: number) => `${folders} folders, ${changed} files will be renamed; ${unmatched} not matched by the rule; ${leaks} still contain the folder name`,
  maskPreviewConflict: (m: string) => `Conflict: ${m}; cannot run`,
  maskPreviewMore: '… (first 300 only)',
  maskRuleHint: 'Replace: matched text becomes the given text. Keep: only the first match is kept. The extension is always kept. Deleted names cannot be restored, so preview first.',
  pvPickSheet: 'Pick a sheet above',
  pvCut: (r: number, tr: number, c: number, tc: number) => `Showing ${r} of ${tr} rows, ${c} of ${tc} columns`,
  orgAllFiles: 'All files',
  orgAllFilesTip: 'By default only model files (.lobj / .lobj2 / .stl / .obj / .ply) and documents (.md / .txt / .json / .csv / .xlsx) are listed; check to list every file',
  l2Up: '↑ Up',
  l2Go: 'Go',
  l2PathPh: 'Folder path (relative to --dir or absolute), Enter to go',
  l2ColName: 'File',
  l2ColJaw: 'Jaw',
  l2ColSize: 'Size',
  l2ColState: 'Status',
  l2Upper: 'Upper',
  l2Lower: 'Lower',
  l2Exists: '.lobj2 already exists',
  l2NeedJaw: 'Choose upper / lower',
  l2Pending: 'Pending',
  l2Converting: 'Converting…',
  l2Converted: (del) => (del ? '✓ Converted (original deleted)' : '✓ Converted'),
  l2Failed: (m) => `Failed: ${m}`,
  l2Empty: 'No .lobj files in this folder',
  l2Delete: 'Delete the original .lobj after a successful conversion',
  l2Run: 'Convert selected files',
  l2Count: (n, total) => `${n} / ${total} selected`,
  l2ConfirmDel: (n) => `Delete ${n} original .lobj file(s) after conversion?`,
  l2Summary: (ok, fail) => `Done: ${ok} succeeded, ${fail} failed`,
  l2DelOld: 'Delete .lobj that already have a .lobj2',
  l2DelOldTip: 'Delete the .lobj files in this folder whose same-name .lobj2 exists (vertex / triangle counts are checked first)',
  l2DelOldConfirm: (n) => `Delete ${n} .lobj file(s) that already have a .lobj2?`,
  l2Deleted: '✓ .lobj deleted',
  l2DelSummary: (ok, fail) => `Deleted: ${ok} succeeded, ${fail} failed`,
  l2Recursive: 'Include subfolders',
  l2RecursiveTip: 'List the .lobj files of all subfolders too (.zip files are not entered)',
  l2Scanning: (n) => `Scanning… ${n} .lobj found`,
  stTitle: 'Dataset statistics',
  stHint: 'Each subfolder is one case. Jaws, file counts and the FDI teeth present are counted, and stat.csv is written into this folder automatically when done (only when the server listens on localhost).',
  stHelpTip: 'How does this page work?',
  stHelpTitle: 'Stat page help',
  stHelpBody: `
<h3>What is this</h3>
<p>Dataset statistics: every subfolder of a dataset folder is one case; its <code>.lobj2</code> files are read and the number / percentage of cases per item is shown.</p>
<h3>Basics</h3>
<ul>
<li>Browse to the <b>dataset folder</b> (its subfolders are the cases) and press "Compute".</li>
<li>When done, <code>stat.csv</code> is written into the current folder automatically (overwritten if present; localhost only). Opening the folder later loads it directly; press "Recompute" to recalculate.</li>
<li>"Download .csv" saves the displayed data on the browser's computer; "Transpose" switches vertical (phone) / horizontal (desktop).</li>
</ul>
<h3>Table items</h3>
<table>
<tr><th>Item</th><th>Meaning</th></tr>
<tr><td>upper / lower</td><td>cases that have an upper / lower jaw, and %</td></tr>
<tr><td>upper files / lower files</td><td>number of <b>files</b> per jaw (not cases, no %). Files ≠ cases: one case may have several files</td></tr>
<tr><td>ortho</td><td>orthodontic cases and %</td></tr>
<tr><td>11–48 …</td><td>cases containing each FDI tooth, and %; primary teeth (51–85) with 0 cases are hidden</td></tr>
</table>
<h3>Segment cases vs. orthodontic cases</h3>
<ul>
<li><b>Segment case</b>: two files for one jaw are <code>lower</code> and <code>lower_study</code> (with / without base); all are read and FDI is the union.</li>
<li><b>Orthodontic case</b>: two or more non-study files for the same jaw in one folder (e.g. <code>lower_01</code>, <code>lower_14</code>), or <code>stage</code> / <code>step</code> in a file name. Teeth may be extracted between stages so FDI can differ; therefore <b>only the first file of each jaw</b> (natural name order) is read and the rest are skipped (noted in remarks).</li>
</ul>
<h3>Combining datasets</h3>
<p>Pressing "Compute" in the folder <i>above</i> datasets merges the rows of each subfolder's existing <code>stat.csv</code> (no recompute); only subfolders without one are read from <code>.lobj2</code>. <code>dataset_name</code> is kept per row, so you can combine level by level. A saved <code>stat.csv</code> is a snapshot; if data changed, recompute that dataset first.</p>
<h3>Remarks</h3>
<p>Unreadable files, file name vs. label jaw mismatch, study vs. original FDI differences, no <code>.lobj2</code>, and files skipped in orthodontic cases are listed under the table.</p>
<h3>CSV columns</h3>
<p><code>dataset_name</code>, <code>case name</code>, <code>upper</code>, <code>lower</code>, <code>upper_files</code>, <code>lower_files</code>, every FDI (0 / 1, primary teeth included), <code>remark</code>, <code>ortho</code>.</p>`,
  stName: 'Dataset name',
  stNameTip: 'First CSV column (dataset_name). Defaults to the folder name without the ACom_ prefix; editable',
  stRun: 'Compute',
  stRerun: 'Regenerate',
  stDownload: '⬇ Download .csv',
  stDownloadTip: 'Download the data shown as stat-{dataset name}.csv (saved on the browser machine; nothing is written to the server)',
  stRerunTip: 'This folder already has stat.csv and its content is shown; click to recompute (stat.csv is overwritten automatically when done)',
  stTranspose: '⇄ Transpose',
  stTransposeTip: 'Vertical (phone) / horizontal (desktop)',
  stColItem: 'Item',
  stColCount: 'Cases',
  stColPct: '%',
  stRemarks: 'Cases with remarks',
  stLoaded: (n) => `Loaded stat.csv (${n} cases)`,
  stColCase: 'Case',
  stColRemark: 'Remark',
  stRunning: (i, n) => `Computing… ${i} / ${n}`,
  stSummary: (n, u, l, r) => `${n} cases: ${u} with upper, ${l} with lower, ${r} with remarks`,
  stSaved: (p) => `Saved: ${p}`,
  stEmpty: 'This folder has no subfolders (each subfolder is treated as one case)',
  sentenceSep: '. ',
};

// 越南文（1.10.4）：術語以牙科 / 3D 常用說法為主（hàm trên / hàm dưới = 上 / 下顎，nhãn = label，độ cong = 曲率）
const vi: Dict = {
  hudResizeTip: 'Kéo để đổi độ rộng khung bên trái (nhấp đúp để khôi phục)',
  verTip: 'Xem lịch sử phiên bản',
  updateTip: 'Kiểm tra phiên bản mới trên GitHub',
  checkUpdate: 'Kiểm tra cập nhật',
  langTip: 'Đổi ngôn ngữ',
  light: 'Ánh sáng:',
  lightTip: 'Cố định: ánh sáng không đổi theo góc nhìn; Đèn đầu: ánh sáng theo vị trí mắt; Ba đèn: đèn đầu thêm một đèn mỗi bên',
  lightFixed: 'Cố định',
  lightHead: 'Đèn đầu (theo mắt)',
  lightThree: 'Ba đèn (mắt + trái + phải)',
  grid: 'Lưới',
  ortho: 'Chiếu trực giao',
  single: 'Một mặt',
  singleTip: 'Chỉ vẽ mặt trước của lưới (mặt ngược chiều kim đồng hồ), không vẽ mặt sau',
  theme: 'Giao diện:',
  themeAuto: 'Tự động (hệ thống)',
  themeLight: 'Sáng',
  themeDark: 'Tối',
  themeHcLight: 'Sáng tương phản cao',
  themeHcDark: 'Tối tương phản cao',
  assocOpen: 'Ứng dụng mặc định…',
  assocOpenTip: 'Đặt lobj-view làm ứng dụng mở các loại tệp này (nhấp đúp vào tệp để mở)',
  status3Tip: 'Trạng thái máy chủ (cập nhật khoảng mỗi 5 giây)',
  serverLoading: 'Máy chủ: …',
  browser: 'Chọn tệp',
  pathPh: 'Dán đường dẫn rồi nhấn Enter (/ hoặc \\ đều được)',
  jawRePh: 'regex cho hàm trên, phân cách bằng ;',
  selectHint: 'Ctrl/⌘ + nhấp để chọn thêm, Shift + nhấp để chọn một dải, nhấp đúp để chỉ mở file này; thư mục / .zip: nhấp để chọn, nhấp đúp để vào',
  cancel: 'Hủy',
  closeBtn: 'Đóng',
  pickerBtn: 'Duyệt…',
  pickerBtnTip: 'Mở hộp thoại chọn thư mục (vị trí thường dùng, đã ghim và gần đây ở bên trái)',
  zipDir: 'Nén thư mục',
  zipDirTip: 'Nén thư mục hiện tại (kèm thư mục con) thành <tên thư mục>.zip cùng cấp, để chép sang máy khác (không tải về)',
  zipping: 'Đang nén…',
  zipOverwrite: 'Ghi đè?',
  zipEx: 'Quy tắc loại trừ khi nén',
  zipExNoCase: 'Không phân biệt hoa thường',
  zipExTip: 'Cú pháp như .gitignore, tính từ thư mục hiện tại, mỗi dòng một quy tắc. **/pydosert/ bỏ thư mục pydosert ở mọi cấp; *.tmp bỏ theo đuôi tệp; /lung01/pydosert/ chỉ bỏ đúng thư mục đó; ! lấy lại; # chú thích.',
  zipExcluded: (l) => `Đã loại trừ ${l.length} mục:\n${l.slice(0, 20).join('\n')}${l.length > 20 ? '\n…' : ''}`,
  zipSync: 'Đồng bộ tới…',
  zipSyncTip: 'Gửi tệp zip đã chọn sang máy khác bằng rsync (ssh)',
  dirNew: 'Thư mục mới',
  dirNewTip: 'Tạo thư mục con trong thư mục hiện tại',
  dirNewPrompt: 'Tên thư mục mới:',
  dirNewDone: (n) => `Đã tạo thư mục "${n}"`,
  dragUpTip: 'Thả mục đã chọn vào đây để chuyển lên một cấp (giữ Ctrl để sao chép)',
  orgHelpTip: 'Trang này dùng thế nào?',
  orgHelpTitle: 'Hướng dẫn trang Sắp xếp',
  orgHelpBody: `
<h3>Đây là gì</h3>
<p>Trang dọn dẹp bộ dữ liệu: chỉ xử lý thư mục, zip và tên tệp trên đĩa, không xem 3D. Muốn xem mô hình hãy quay lại trang "Xem".</p>
<h3>Khi nào dùng</h3>
<ul>
<li>Tên thư mục / tệp chứa tên bệnh nhân cần che hoặc xóa.</li>
<li>Cần di chuyển, đổi tên, tạo hoặc xóa hàng loạt thư mục.</li>
<li>Cần nén zip để chuyển sang máy khác ("Quy tắc loại trừ khi nén" bỏ qua tệp / thư mục như .gitignore), hoặc giải nén zip nhận được.</li>
</ul>
<h3>Thao tác cơ bản</h3>
<ul>
<li>Nhấp để chọn thư mục / zip (Ctrl thêm/bớt, Shift chọn dải, Ctrl+A chọn tất cả); nhấp đúp để vào; "↑ Lên" hoặc nhấp đúp ".." để lên một cấp.</li>
<li>Di chuyển: Ctrl+X, vào nơi đích, Ctrl+V (Ctrl+C là sao chép); nếu đích ở ngay bên cạnh, kéo thả vào thư mục, ".." hoặc "↑ Lên" (giữ Ctrl để sao chép).</li>
<li>Nhấp đúp vào tệp .md / .txt / .json / .csv / .xlsx để xem nội dung (không cần chọn “Tất cả tệp”).</li>
<li>Phím Delete hoặc "Xóa": thư mục rỗng xóa ngay, thư mục không rỗng sẽ hỏi trước.</li>
<li>Khi chuyển trang, thư mục hiện tại được giữ nguyên.</li>
</ul>
<h3>Tên tệp / tên thư mục</h3>
<p>Đổi tên hàng loạt bằng quy tắc (regex, không phân biệt hoa thường); "Cấp" = đi sâu tới đâu (1 = trong thư mục hiện tại, 0 = tất cả). Phần mở rộng luôn được giữ. <b>Luôn xem trước</b>: phần đã xóa không khôi phục được, nếu có xung đột thì không đổi gì cả.</p>
<ul>
<li><b>Thay thế</b>: phần khớp được thay bằng văn bản đã cho; trống = xóa.</li>
<li><b>Giữ lại</b>: chỉ giữ phần khớp đầu tiên.</li>
<li>Quy tắc có thể lưu theo tên để dùng lại.</li>
</ul>
<h3>Giữ một phần của tên (capture)</h3>
<p>Đặt phần muốn giữ trong <code>( )</code>; các nhóm được đánh số 1, 2, 3… theo dấu ngoặc mở. Dùng <code>$1</code>, <code>$2</code> trong ô "Thay bằng". Quy tắc phải bao trọn tên, nếu không phần không khớp vẫn còn nguyên.</p>
<table>
<tr><th>Mục đích</th><th>Quy tắc</th><th>Thay bằng</th><th>Kết quả</th></tr>
<tr><td>Chỉ giữ mã số</td><td><code>^.*_(\\d+A)_.*$</code></td><td><code>$1</code></td><td>BCom_123A_John → 123A</td></tr>
<tr><td>Đổi chỗ hai phần</td><td><code>^(\\d+)_(.+)$</code></td><td><code>$2_$1</code></td><td>123_abc → abc_123</td></tr>
<tr><td>Chỉ thay tên</td><td><code>^(.*_\\d+A_).*$</code></td><td><code>\${1}X</code></td><td>BCom_123A_John → BCom_123A_X</td></tr>
</table>
<p>Lưu ý: viết <code>\${1}</code> khi sau nhóm là chữ hoặc số; viết <code>$$</code> cho dấu $ thật; không hỗ trợ lookaround.</p>
<h3>Khác</h3>
<p>Che / khôi phục tên: mã hóa tên thư mục bằng mật khẩu (tương thích no_user_info.py). Gỡ một cấp: chuyển nội dung thư mục lên cấp trên và xóa thư mục rỗng. Các thao tác này chỉ dùng được khi máy chủ lắng nghe địa chỉ cục bộ (hoặc sau khi đăng nhập).</p>`,
  dirRename: 'Đổi tên',
  dirRenameTip: 'Đổi tên thư mục đã chọn',
  dirRenamePrompt: (n) => `Tên mới cho "${n}":`,
  dirLevel: 'Cấp',
  dirLevelTip: '0 = chính thư mục đã chọn; N = mọi thư mục ở N cấp bên dưới (vd. 2 dưới R bỏ R/aa1/lobj và R/aa2/lobj)',
  dirFlattenLevelConfirm: (n, l) => `Chuyển nội dung của mọi thư mục ở ${l} cấp dưới "${n}" lên một cấp và xóa các thư mục đó?`,
  dirFlattenDoneN: (n, f) => `Đã xử lý ${f} thư mục, chuyển ${n} mục lên`,
  flatTitle: (n, lv) => (lv === 0 ? `Bỏ cấp "${n}"` : `Bỏ cấp ${lv} dưới "${n}"`),
  flatSummary: (f, m) => `Sẽ xử lý ${f} thư mục: chuyển ${m} mục lên một cấp rồi xóa các thư mục đó:`,
  flatItems: (n) => `${n} mục`,
  flatClashHead: (n) => `${n} mục không phù hợp (cấp trên đã có tên trùng). Hãy xử lý trước; sẽ không thay đổi gì:`,
  flatMore: '(hiển thị 300 mục đầu)',
  dirMask: 'Che tên',
  dirMaskTip: 'Che tên các thư mục con cấp một (a-z2-7, khôi phục bằng mật khẩu; dùng cho tên bệnh nhân)',
  dirUnmask: 'Khôi phục tên',
  dirUnmaskTip: 'Khôi phục tên thư mục con đã che bằng mật khẩu',
  maskPass: 'Mật khẩu',
  maskMaskTitle: (n) => `Che tên thư mục con dưới "${n}"`,
  maskUnmaskTitle: (n) => `Khôi phục tên thư mục con dưới "${n}"`,
  maskHint: 'Chỉ đổi thư mục con cấp một. Mật khẩu không được lưu; hãy tự nhớ (quên là không khôi phục được). Đây chỉ là che giấu, không phải mã hóa mạnh.',
  maskDone: (n) => `Xong: ${n} thư mục`,
  dirFlatten: 'Bỏ cấp này',
  dirFlattenTip: 'Chuyển mọi thứ trong thư mục đã chọn lên một cấp, rồi xóa thư mục rỗng',
  dirTimes: 'Chỉnh ngày',
  dirTimesTip: 'Đặt ngày sửa đổi của thư mục đã chọn và mọi thư mục con thành ngày muộn nhất (hoặc sớm nhất) của nội dung, bắt đầu từ trong cùng',
  timeLatest: 'Ngày muộn nhất',
  timeEarliest: 'Ngày sớm nhất',
  dirTimesConfirm: (n: string, m: string) => `Đặt ngày sửa đổi của ${n} và mọi thư mục con theo ngày ${m} của nội dung?`,
  timeLatestWord: 'muộn nhất',
  timeEarliestWord: 'sớm nhất',
  dirTimesDone: (n: number) => `Đã cập nhật ${n} thư mục`,
  dirFlattenConfirm: (n) => `Chuyển nội dung của "${n}" lên một cấp và xóa "${n}"?`,
  dirFlattenDone: (n) => `Đã chuyển ${n} mục lên`,
  zipExtract: 'Giải nén',
  zipExtractTip: 'Giải nén tệp zip đã chọn ngay bên cạnh (một thư mục gốc duy nhất được giải nén nguyên trạng; nếu không thì vào thư mục theo tên zip)',
  unzipping: 'Đang giải nén…',
  unzipDone: (p, size, n) => `Đã giải nén ${n} tệp (${(size / 1048576).toFixed(1)} MB): ${p}`,
  zipDel: 'Xóa',
  zipDelTip: 'Xóa tệp zip đã chọn (không thể hoàn tác)',
  zipDelConfirm: (n: string) => `Xóa ${n}? Không thể hoàn tác.`,
  syncTitle: 'Đồng bộ sang máy khác',
  syncConnect: 'Kết nối',
  syncDirPh: 'Thư mục từ xa (trống = thư mục home), Enter để liệt kê',
  syncGo: 'Đồng bộ vào thư mục này',
  syncPassPh: 'Mật khẩu (mật khẩu khóa hoặc mật khẩu đăng nhập ssh; để trống nếu có ssh-agent / khóa không mật khẩu)',
  syncPassHint: 'Hãy nhập mật khẩu khóa (nếu khóa có mật khẩu) hoặc mật khẩu đăng nhập ssh vào ô mật khẩu ở trên (chỉ dùng cho lần kết nối này, không lưu). Nếu đã nhập, có thể bạn gõ sai hoặc máy chủ không nhận khóa này.',
  syncReadOnly: 'Bạn không có quyền ghi vào thư mục này. Hãy chọn thư mục khác (ví dụ trong thư mục home).',
  syncBg: 'Chạy nền (tmux)',
  syncBgTip: 'Chạy trong tmux trên máy này: đóng ssh hoặc trang web sẽ không làm gián đoạn',
  syncBgNoTmux: 'Không tìm thấy tmux (hoặc không được hỗ trợ), chỉ truyền ở tiền cảnh',
  syncBgStarted: (s: string) => `Đã bắt đầu chạy nền (tmux: ${s}). Có thể đóng cửa sổ này, hoặc chạy: tmux attach -t ${s}`,
  syncJobs: 'Tác vụ nền',
  jobDone: 'xong',
  jobFailed: 'lỗi',
  jobStopped: 'đã dừng',
  jobClear: 'Xóa mục này',
  jobClearAll: 'Xóa mục đã xong',
  jobClearAllTip: 'Xóa mọi mục đã kết thúc (xong / lỗi / đã dừng); tác vụ đang chạy được giữ lại',
  jobStop: 'Dừng',
  syncListing: 'Đang kết nối…',
  syncRunning: 'Đang truyền… (đóng cửa sổ để hủy)',
  syncDone: (d: string) => `Xong: ${d}`,
  zipDone: (p, size, n) => `Đã nén ${n} tệp (${(size / 1048576).toFixed(1)} MB): ${p}`,
  pickerTitle: 'Chọn thư mục và tệp',
  pickerPlaces: 'Vị trí',
  pickerAlphaTip: 'Độ mờ nền (kéo sang trái để mờ hơn, thấy được màn hình chính phía sau)',
  pickerPinned: 'Đã ghim',
  pickerRecent: 'Gần đây',
  place_root: '--dir (thư mục gốc)',
  place_home: 'Người dùng',
  place_desktop: 'Màn hình nền',
  place_documents: 'Tài liệu',
  place_downloads: 'Tải xuống',
  pickerPin: 'Ghim',
  pickerUnpin: 'Bỏ ghim',
  pickerRemove: 'Xóa khỏi gần đây',
  pickerLoading: 'Đang tải…',
  pickerOpen: 'Mở',
  pickerOpenTip: 'Chuyển danh sách chính sang thư mục này',
  pickerHint: 'Nhấp để thêm, Ctrl/⌘ + nhấp để chọn thêm, Shift + nhấp để chọn dải, nhấp đúp để chỉ mở file này; "Mở" sẽ chuyển danh sách chính sang thư mục này',
  details: 'Chi tiết',
  assocTitle: 'Ứng dụng mặc định',
  updateTitle: 'Cập nhật lobj-view',

  notSecure: ' — không phải secure context, hãy dùng localhost / ssh -L',

  jawSrcManual: 'chỉ định riêng',
  jawSrcRegex: 'theo regex',
  jawSrcLabel: 'theo nhãn răng',
  jawSrcNoTooth: 'nhãn không có răng, theo regex tên tệp',
  jawWhyConflict: '; bất thường: tên tệp mâu thuẫn với kết quả',
  jawWhyBoth: '; bất thường: nhãn có cả răng hàm trên và hàm dưới',
  jawBadgeTip: (j, src, why) => `${j} (${src})${why}`,
  jawReBad: (segs) => `Đã bỏ qua regex sai cú pháp: ${segs.join(', ')}\n`,
  jawReTip: 'Hàm trên / hàm dưới của .lobj cũ (cách tạm thời): tên tệp khớp bất kỳ regex nào là upper, ngược lại là lower.\nPhân cách bằng ;, không phân biệt hoa thường. Có thể chỉ định riêng từng tệp trên thẻ đối tượng bên phải.',

  convTitle: (name) => `Chuyển sang .lobj2: ${name}`,
  convDescLobj: (jaw) => `Đổi nhãn sang FDI theo ${jaw} và lưu thành .lobj2 cùng tên, cùng thư mục; tệp mới giữ thời gian tạo / sửa / truy cập của tệp cũ.`,
  convDescOther: 'Chỉ đổi phần mở rộng, lưu thành .lobj2 cùng tên, cùng thư mục (không có nhãn, tất cả nhãn là -1); tệp mới giữ thời gian tạo / sửa / truy cập của tệp cũ.',
  convDelete: 'Xóa tệp cũ sau khi chuyển (mặc định)',
  convKeep: 'Giữ tệp cũ',
  convOk: 'Chuyển',
  converting: 'Đang chuyển…',
  convDone: (p, deleted) => `Đã chuyển thành ${p}${deleted ? ', đã xóa tệp cũ' : ''}`,
  failed: (e) => `Thất bại: ${e}`,
  convBtn: 'sang lobj2',
  convBtnTip: (jaw, legacy) =>
    `Lưu tệp này thành .lobj2 theo ${jaw}${legacy ? ' (nhãn đổi sang FDI)' : ' (không có nhãn, chỉ đổi phần mở rộng)'}; tệp mới giữ ngày của tệp cũ`,

  objects: (n) => `Đối tượng (${n})`,
  noSelection: 'Chưa chọn tệp nào',
  meshInfo: (v, t) => `${v} đỉnh, ${t} tam giác`,
  pointInfo: (n) => `đám mây điểm, ${n} điểm`,
  dsTip: 'Thử lấy mẫu: backend lấy điểm từ mô hình này và tạo đối tượng đám mây điểm mới; kết quả được ghi thêm vào downsamples.csv ở thư mục cha của ca',
  dsMethod: 'phương pháp',
  dsRandomVertex: 'đỉnh ngẫu nhiên',
  dsAreaRandom: 'diện tích + ngẫu nhiên',
  dsMethodTip:
    'Đỉnh ngẫu nhiên: lấy các đỉnh gốc (phụ thuộc mật độ đỉnh). Diện tích + ngẫu nhiên: chọn tam giác theo tỉ lệ diện tích rồi lấy một điểm đều bên trong; label lấy từ đỉnh của tam giác có trọng số tọa độ trọng tâm lớn nhất. FPS đỉnh: lấy mẫu điểm xa nhất trên các đỉnh gốc (thưa nơi đỉnh thưa). Diện tích + FPS: lấy mẫu dày theo diện tích rồi lấy mẫu điểm xa nhất; label như diện tích + ngẫu nhiên. Diện tích + Yuksel: lấy mẫu dày theo diện tích rồi loại bỏ mẫu có trọng số của Yuksel 2015 (Poisson disk / blue noise), số điểm chính xác',
  dsFps: 'FPS đỉnh',
  dsAreaFps: 'diện tích + FPS',
  dsAreaYuksel: 'diện tích + Yuksel',
  dsNormal: 'góc pháp tuyến',
  dsNormalTip:
    'Điều kiện pháp tuyến (độ): hai điểm có pháp tuyến lệch nhau từ góc này trở lên sẽ không loại trừ nhau, để các bề mặt gần nhau nhưng đối diện (hai bên kẽ răng, mặt khớp cắn) giữ được điểm mẫu. 0 = không dùng; mặc định 90. FPS đỉnh dùng pháp tuyến đỉnh, các phương pháp khác dùng pháp tuyến của tam giác chứa điểm',
  dsOversample: 'lấy dư',
  dsOversampleTip: 'Diện tích + FPS / diện tích + Yuksel: trước tiên lấy “số điểm × lấy dư” điểm trên các tam giác, rồi giảm về số điểm mục tiêu bằng FPS hoặc loại bỏ mẫu (1–100; càng lớn càng đều nhưng càng chậm)',
  dsCount: 'số điểm',
  dsCountTip: (v) => `Số điểm mục tiêu (mô hình có ${v} đỉnh; vượt quá thì lấy hết)`,
  dsSeedTip: 'Hạt giống ngẫu nhiên: cùng hạt giống cho cùng kết quả',
  poseTitle: 'chuẩn hóa tư thế',
  poseTip: 'Tính hệ tọa độ chuẩn của cung răng và thêm một đối tượng mới đã đưa về tư thế chuẩn (thử nghiệm)',
  poseTeethOnly: 'chỉ dùng răng (cần nhãn)',
  poseTeethOnlyTip: 'Có nhãn răng thì chỉ dùng lưới răng; bỏ chọn = dùng toàn bộ lưới (gồm nướu, đế), giống như khi không có nhãn, để so sánh',
  poseRobust: 'ổn định (mô hình kín: dựa vào đế)',
  poseRobustTip: 'Chỉ khi dùng toàn bộ lưới: mô hình kín (có đế) dùng mặt đế phẳng (phía chân răng) để xác định hướng múi, và bỏ nửa phía đế rồi tính lại mặt nhai. Bản quét hở không bị ảnh hưởng',
  poseRun: 'Chuẩn hóa',
  poseRunning: 'Đang tính…',
  poseFail: (m) => `Chuẩn hóa tư thế thất bại: ${m}`,
  poseDone: (r) =>
    `hàm ${r.jaw === 'upper' ? 'trên' : 'dưới'}, ${r.used === 'teeth' ? `chỉ dùng răng (${r.teeth})` : r.used === 'all-robust' ? 'toàn bộ lưới (ổn định)' : 'toàn bộ lưới'}, ${r.ms.toFixed(2)} ms\n` +
    `hướng múi răng: ${r.z_from === 'area-normals' ? 'pháp tuyến có trọng số diện tích' : r.z_from === 'flat-base' ? 'đế phẳng (mô hình kín)' : 'tổng pháp tuyến đỉnh'}; độ phẳng ${r.planarity.toFixed(3)}\n` +
    `tỉ lệ sai số khớp chữ U ${r.fit_ratio.toFixed(3)}${r.fit_ratio > 0.7 ? '  ⚠ trước/sau chưa chắc chắn' : ''}\n` +
    `kiểm tra trái/phải ${r.lr_deg == null ? '— (không có nhãn răng hai bên)' : `${r.lr_deg.toFixed(1)}°${r.lr_deg > 90 ? '  ⚠ hình học và nhãn ngược trái/phải' : ''}`}`,
  poseAiTitle: 'tư thế AI (pose-ai)',
  poseAiTip: 'Tính hệ tọa độ chuẩn của AI trên máy chủ bằng mô hình tích hợp (không cần Python), ghi <tên tệp>.pose.json cạnh lưới và áp dụng; sau khi xem có thể chấp nhận / từ chối, kết quả ghi lại vào sidecar. Cũng có thể tính hàng loạt trước bằng lobj-view pose-ai',
  poseAiApply: 'Áp dụng tư thế AI',
  poseAiReload: 'Đọc lại sidecar',
  poseAiAccept: '✓ Chấp nhận',
  poseAiReject: '✗ Từ chối',
  poseAiClear: 'Xóa đánh giá',
  poseAiNote: 'ghi chú (lý do từ chối, tùy chọn)',
  poseAiLoading: 'Đang đọc sidecar…',
  poseAiRun: 'Tính tư thế AI',
  poseAiRerun: 'Tính lại',
  poseAiRunning: 'Đang tính… (TTA ×16, vài giây)',
  poseAiRerunConfirm: 'Tệp đã có đánh giá; tính lại sẽ xóa. Tiếp tục?',
  poseAiK: 'Số lần TTA',
  poseAiKTip: 'Số lần TTA (1–64, mặc định 16): nhiều hơn = ổn định hơn nhưng chậm hơn; độ phân tán (độ tin cậy) cần ít nhất 2 lần',
  poseAiJawAuto: 'Hàm: tự động',
  poseAiModelPose: 'Mô hình: DGCNN tự huấn luyện',
  poseAiModelNorm: 'Mô hình: IOS-Normalizer (chỉ toàn hàm)',
  poseAiJawUpper: 'Hàm trên',
  poseAiJawLower: 'Hàm dưới',
  poseAiInfo: (d) =>
    `hàm ${d.jaw === 'upper' ? 'trên' : 'dưới'} (${d.jaw_from === 'label' ? 'nhãn' : d.jaw_from === 'name' ? 'tên tệp' : d.jaw_from === 'arg' ? 'chỉ định' : 'đoán'}), ` +
    `${d.scan === 'full' ? 'toàn hàm' : d.scan === 'partial' ? 'một phần' : 'toàn hàm (giả định)'}, ${d.method}\n` +
    `${d.method === 'normalizer' ? 'độ tin cậy lớp' : 'độ phân tán TTA'} ${d.method === 'normalizer' ? `${((d.confidence ?? 0) * 100).toFixed(0)}%` : `${d.spread_deg.toFixed(1)}°`}${d.low_conf ? '  ⚠ độ tin cậy thấp, hãy kiểm tra bằng mắt' : ''}\n` +
    `mô hình ${d.model}, ${d.created.slice(0, 16).replace('T', ' ')}\n` +
    `đánh giá: ${d.review == null ? 'chưa xem' : `${d.review.status === 'accept' ? '✓ chấp nhận' : '✗ từ chối'} (${d.review.at.slice(0, 16).replace('T', ' ')})${d.review.note ? `: ${d.review.note}` : ''}`}`,
  poseHelpTip: 'Chuẩn hóa tư thế được tính thế nào?',
  poseHelpTitle: 'Chuẩn hóa tư thế',
  poseHelpBody: `
<h3>Đây là gì</h3>
<p>Đưa mô hình về hệ tọa độ chuẩn và thêm thành một đối tượng mới (đối tượng gốc không đổi, không ghi tệp). Có nhãn răng thì chỉ dùng răng; không có nhãn (.stl …) thì dùng toàn bộ lưới.</p>
<h3>Hệ tọa độ (theo giải phẫu)</h3>
<ul>
<li><b>z</b>: hướng lên đỉnh đầu. Mặt nhai <b>hàm dưới</b> hướng +z (múi lên), <b>hàm trên</b> hướng −z (múi xuống); hai hàm của cùng bệnh nhân sẽ đối diện nhau như khi cắn.</li>
<li><b>y</b>: hướng ra trước (phía răng cửa).</li>
<li><b>x</b> = y × z: bên phải bệnh nhân.</li>
<li><b>Gốc</b>: trọng tâm theo diện tích của bề mặt được dùng.</li>
</ul>
<h3>Cách tính</h3>
<ol>
<li>PCA có trọng số diện tích tam giác (như lấy mẫu đều trên bề mặt, không phụ thuộc mật độ lưới). Trục ngắn nhất = pháp tuyến mặt nhai.</li>
<li>Múi răng hướng về đâu: tổng pháp tuyến có trọng số diện tích (thân răng là vỏ hở về phía chân răng, tổng hướng về múi). Mô hình kín (có đế) thì tổng gần 0, khi đó dùng tổng pháp tuyến đỉnh (răng có lưới dày hơn nên tổng nghiêng về múi). Khi chọn “ổn định” thì dựa vào đế phẳng: phía có nhiều diện tích với pháp tuyến gần song song pháp tuyến mặt nhai là đế = phía chân răng (đo trên mô hình kín 240703 BCom: cách pháp tuyến đỉnh chọn sai 5–13%, cách đế khoảng 1%); sau đó chỉ giữ nửa phía múi (bỏ đế) để tính lại mặt nhai. Bản quét hở bỏ qua bước này: nướu / vòm miệng còn lại không đối xứng nên mặt phẳng càng lệch.</li>
<li>Trước/sau: khớp đường cong bậc hai cho cung răng trên mặt nhai (thử cả hai trục chính, lấy sai số nhỏ hơn); chữ U mở về phía sau, đỉnh là phía trước.</li>
<li>Hàm: hàm dưới z = hướng múi, hàm trên z = ngược lại; x = y × z.</li>
</ol>
<h3>Đọc kết quả</h3>
<ul>
<li><b>Độ phẳng</b> = λnhỏ nhất ÷ λgiữa: càng nhỏ càng phẳng.</li>
<li><b>Tỉ lệ sai số khớp chữ U</b>: sai số hướng được chọn ÷ hướng còn lại. Càng nhỏ càng chắc; gần 1 là không thấy rõ chữ U (ví dụ quét một phần), trước/sau có thể sai.</li>
<li><b>Kiểm tra trái/phải</b> (chỉ khi có nhãn): góc giữa (răng bên phải, góc phần tư 1/4 − bên trái) và +x. Gần 0° là bình thường; gần 180° là hình học và nhãn ngược trái/phải: nhãn bị đổi hoặc mô hình bị lấy đối xứng. Nhãn bị đổi trái/phải có thể sửa bằng lệnh <code>lobj-view swap-lr</code>.</li>
<li><b>Kiểm tra bằng màu</b> (khi tệp không có màu riêng và dùng màu nhãn mặc định): góc phần tư 2/3 (bên trái bệnh nhân) màu sáng, góc phần tư 1/4 (bên phải bệnh nhân) màu tối. Sau khi chuẩn hóa, phía −x phải sáng và phía +x tối; ngược lại nghĩa là nhãn bị đổi trái/phải.</li>
</ul>`,
  dsRun: 'Lấy mẫu',
  dsRunning: 'Đang lấy mẫu…',
  dsDone: (n, ms, mean, v) => `${n} điểm, ${ms} ms, khoảng cách lân cận gần nhất TB ${mean}, phương sai ${v}`,
  dsFail: (m) => `Lấy mẫu thất bại: ${m}`,
  dsCsvDl: 'Tải CSV',
  dsCsvDlTip: 'Tải downsamples.csv ở thư mục cha của ca này (tất cả kết quả lấy mẫu)',
  dsCsvClear: 'Xóa kết quả',
  dsCsvClearTip: 'Xóa downsamples.csv ở thư mục cha của ca này; lần lấy mẫu sau sẽ tạo lại',
  dsCsvClearConfirm: 'Xóa tất cả kết quả thử nghiệm trong downsamples.csv? (không thể hoàn tác)',
  dsCsvCleared: (p) => `Đã xóa ${p}`,
  dsCsvNone: 'Chưa có downsamples.csv',
  dsHelpTip: 'Khi nào nên dùng từng phương pháp lấy mẫu?',
  dsHelpTitle: 'Hướng dẫn downsample: chọn phương pháp',
  dsHelpBody: `
<h3>Đây là gì</h3>
<p>Lấy một số điểm cố định từ mô hình hiện tại (ví dụ 10k điểm để huấn luyện mạng phân đoạn point cloud) và đo mức độ phân bố đều của các điểm. Mỗi lần chạy sẽ ghi thêm một dòng vào <code>downsamples.csv</code> ở thư mục cha của ca, để so sánh các phương pháp và tham số.</p>
<h3>Chọn theo tình huống</h3>
<table>
<tr><th>Tình huống</th><th>Phương pháp</th></tr>
<tr><td>Chỉ cần nhóm đối chứng: kết quả khi không làm gì</td><td>đỉnh ngẫu nhiên</td></tr>
<tr><td>Lấy mẫu lại mỗi epoch để tăng cường dữ liệu; cần nhanh, không ngại điểm bị cụm</td><td>diện tích + ngẫu nhiên</td></tr>
<tr><td>Muốn giống tiền xử lý của PointNet++, và lưới dày hơn nhiều so với số điểm cần</td><td>FPS đỉnh</td></tr>
<tr><td>Dùng chung: phân bố đều, không phụ thuộc mật độ đỉnh của bản quét, nhanh (<b>lựa chọn mặc định</b>)</td><td>diện tích + FPS</td></tr>
<tr><td>Phân bố blue-noise tốt nhất (khoảng cách đều nhất, không theo lưới), chậm hơn một chút</td><td>diện tích + Yuksel</td></tr>
</table>
<h3>Vì sao dùng nhóm “diện tích”</h3>
<p>Đỉnh của bản quét trong miệng không đều: dày ở núm răng và cạnh, thưa ở nướu phẳng. Lấy từ đỉnh (ngẫu nhiên hay FPS) sẽ thừa hưởng mật độ đó. Nhóm diện tích lấy mẫu đều trên <b>bề mặt</b> tam giác theo diện tích rồi mới rút gọn, nên không phụ thuộc mật độ đỉnh.</p>
<p>Điểm trên bề mặt không có nhãn riêng; luôn lấy nhãn của <b>đỉnh có tọa độ trọng tâm lớn nhất trong chính tam giác của nó</b>, không dùng láng giềng gần nhất trong không gian, nên hai răng gần nhau nhưng không nối trong lưới sẽ không bị nhầm.</p>
<h3>Tham số</h3>
<ul>
<li><b>số điểm</b>: số điểm mục tiêu.</li>
<li><b>seed</b>: hạt giống ngẫu nhiên; cùng seed cho cùng kết quả. Đổi seed khi so sánh nhiều lần.</li>
<li><b>lấy dư</b> (diện tích + FPS / diện tích + Yuksel): trước tiên lấy “số điểm × lấy dư” ứng viên trên bề mặt. 5–10 thường là đủ; lớn hơn thì đều hơn nhưng chậm hơn (Yuksel ≈ bình phương hệ số).</li>
<li><b>góc pháp tuyến</b> (nhóm FPS / Yuksel): hai điểm có pháp tuyến lệch nhau ít nhất góc này sẽ không loại nhau. Kẽ răng và mặt khớp cắn gần nhau nhưng đối diện; nếu không bật, chúng sẽ đẩy mất điểm của nhau. Khuyên dùng 90, 0 = tắt.</li>
</ul>
<h3>Đọc kết quả</h3>
<p>Kết quả hiển thị trung bình và phương sai của khoảng cách lân cận gần nhất (CSV <code>nn_mean</code>, <code>nn_var</code>). Để so độ đều, dùng hệ số biến thiên CV = √phương sai ÷ trung bình; càng nhỏ càng đều. Đo trên hàm dưới 180k đỉnh, 10k điểm:</p>
<table>
<tr><th>Phương pháp</th><th>CV</th><th>Thời gian</th></tr>
<tr><td>đỉnh ngẫu nhiên</td><td>0.60</td><td>tức thì</td></tr>
<tr><td>diện tích + ngẫu nhiên</td><td>0.52</td><td>tức thì</td></tr>
<tr><td>FPS đỉnh</td><td>0.10</td><td>~160 ms</td></tr>
<tr><td>diện tích + FPS ×10</td><td>0.11</td><td>~90 ms</td></tr>
<tr><td>diện tích + Yuksel ×10</td><td>0.11</td><td>~170 ms</td></tr>
</table>
<p>Lưu ý: khi bật điều kiện pháp tuyến, điểm ở hai bên kẽ răng nằm gần nhau trong 3D nên CV tăng (khoảng 0.17–0.21). Đây là điều bình thường; đừng so trực tiếp với lần chạy tắt điều kiện.</p>
<p>Sau khi chọn phương pháp, nút <b>?</b> cạnh “phương pháp” giải thích thuật toán đó, bài báo gốc và chi tiết.</p>
`,
  dsAlgoTip: 'Nguồn gốc và cách dùng thuật toán này',
  smTitle: 'Đơn giản hóa lưới',
  smTip: 'Đơn giản hóa lưới: backend giảm số tam giác và tạo đối tượng lưới mới (mô hình gốc không đổi)',
  smMethod: 'phương pháp',
  smQem: 'QEM (Garland & Heckbert 1997)',
  smMethodTip: 'Thuật toán đơn giản hóa',
  smTarget: 'số mặt mục tiêu',
  smTargetTip: (v) => `Số tam giác mục tiêu (mô hình có ${v} tam giác)`,
  smThreshold: 't khoảng cách ghép',
  smThresholdTip: '0 = chỉ thu gọn cạnh của lưới; > 0 = cho phép gộp các đỉnh gần nhau hơn t (đơn vị của mô hình)',
  smProtectBoundary: 'bảo vệ biên',
  smProtectBoundaryTip: 'Bảo vệ biên hở (ví dụ mép cắt nướu): điểm biên không co vào trong, chỉ trượt dọc theo biên',
  smProtectLabel: 'bảo vệ label',
  smProtectLabelTip: 'Bảo vệ ranh giới label (răng / nướu, răng / răng): điểm khác label không bao giờ được gộp và điểm ở ranh giới không di chuyển',
  smRun: 'Đơn giản hóa',
  smRunning: 'Đang đơn giản hóa…',
  smDone: (a, b, v, ms) => `${a} → ${b} tam giác (${v} đỉnh), ${ms} ms`,
  smNotSaved: 'Chưa đăng nhập: không ghi tệp lên máy chủ; kết quả chỉ tồn tại trong trang này (mất khi tải lại)',
  smFail: (m) => `Đơn giản hóa thất bại: ${m}`,
  smHelpTip: 'Hướng dẫn đơn giản hóa lưới',
  smHelpTitle: 'Hướng dẫn đơn giản hóa lưới: QEM',
  smHelpBody: `
<h3>Đây là gì</h3>
<p>Giảm số tam giác của lưới (ví dụ từ 200k xuống 20k) và tạo một đối tượng lưới mới; mô hình gốc không đổi. Label / màu của mỗi đỉnh lấy từ đỉnh gốc gần vị trí mới nhất.</p>
<h3>QEM (Garland &amp; Heckbert 1997, bản gốc)</h3>
<p>Mỗi đỉnh cộng dồn một dạng toàn phương Q (tổng bình phương khoảng cách tới các mặt phẳng của tam giác xung quanh). Chi phí thu gọn cạnh (v1, v2) = v̄ᵀ(Q1+Q2)v̄, với v̄ là vị trí làm chi phí nhỏ nhất (giải hệ tuyến tính 3×3; nếu ma trận suy biến thì chọn nhỏ nhất trong v1, v2 và trung điểm). Mỗi lần thu gọn cặp có chi phí nhỏ nhất cho đến khi số tam giác ≤ mục tiêu. Vùng phẳng có chi phí 0 nên được đơn giản hóa trước; vùng cong như múi răng và khe giữa các răng được động đến sau cùng.</p>
<ul>
<li><b>Số tam giác mục tiêu</b>: đơn giản hóa đến không quá số này. Một số cạnh không thu gọn được vì sẽ làm lật pháp tuyến hoặc phá manifold nên kết quả có thể nhỉnh hơn mục tiêu một chút.</li>
<li><b>t (khoảng cách ghép cặp)</b>: 0 = chỉ thu gọn cạnh của lưới; &gt; 0 cho phép gộp hai đỉnh gần nhau hơn t (dù không nối nhau), có thể nối các mảnh gần nhau nhưng cũng có thể dính hai bên khe giữa các răng — hãy thử từ giá trị nhỏ.</li>
<li><b>Bảo vệ biên</b>: thêm mặt phẳng phạt trọng số lớn cho mỗi cạnh biên hở (như Garland &amp; Heckbert 1998), điểm biên chỉ trượt dọc biên.</li>
<li><b>Bảo vệ label</b>: hai điểm khác label không bao giờ được gộp; điểm có láng giềng khác label chỉ co về vị trí một đỉnh sẵn có và không trôi, nên ranh giới răng / nướu và răng / răng không bị mòn (đổi lại số mặt gần ranh giới khó giảm sâu).</li>
</ul>
<p>Lưu ý: QEM gốc không có bảo vệ biên và label; bỏ chọn cả hai để có hành vi gốc (mép cắt nướu và ranh giới răng / nướu bị mòn nhẹ). Mặc định cả hai được bật.</p>
`,
  smCluster: 'Gom cụm đỉnh (Rossignac & Borrel 1993)',
  smCells: 'số ô',
  smCellsTip: 'Số ô dọc theo cạnh dài nhất của hộp bao (ô là hình lập phương); các đỉnh trong cùng một ô được gộp. Càng nhỏ càng đơn giản; số mặt phụ thuộc vào đây, không đặt trực tiếp được',
  smRep: 'đỉnh đại diện',
  smRepMean: 'trọng tâm có trọng số (mượt)',
  smRepMax: 'đỉnh trọng số lớn nhất (giữ chi tiết)',
  smRepTip: 'Thay cụm bằng gì: trọng tâm có trọng số = trung bình theo (độ nhọn × cạnh dài nhất), mượt hơn; đỉnh trọng số lớn nhất = đỉnh gốc quan trọng nhất của cụm, không làm xê dịch các mặt còn lại',
  smClusterInfo: (c, e, p) => `${c} cụm; đã loại ${e} cạnh treo và ${p} điểm cô lập (tệp xuất chỉ chứa tam giác)`,
  smHelpTitleCluster: 'Hướng dẫn đơn giản hóa lưới: gom cụm đỉnh',
  smHelpBodyCluster: `
<h3>Gom cụm đỉnh (Rossignac &amp; Borrel 1993)</h3>
<p>Phương pháp đơn giản hóa cổ điển và nhanh nhất: chia không gian thành lưới ô đều, gộp các đỉnh trong mỗi ô thành một đỉnh đại diện, thay các đỉnh của tam giác bằng đỉnh đại diện rồi bỏ các mặt suy biến và trùng lặp. Một lượt duyệt (khoảng O(n)), không cần cấu trúc kề hay heap, nhưng chất lượng kém QEM; với răng, ô quá lớn sẽ dính các răng kề nhau hoặc khe giữa chúng.</p>
<h3>Các bước (mục 3 của bài báo)</h3>
<ol>
<li><b>Grading</b>: mỗi đỉnh có trọng số W = cạnh kề dài nhất ÷ góc lớn nhất (radian) giữa hai cạnh kề bất kỳ. Đỉnh nhọn (dễ nằm trên đường viền) và đỉnh cạnh mặt lớn có trọng số lớn. Bài báo không nêu cách kết hợp hai yếu tố; ở đây dùng tích.</li>
<li><b>Triangulation</b>: lưới vốn là tam giác nên bỏ qua.</li>
<li><b>Clustering</b>: cạnh dài nhất của hộp bao chia thành <i>số ô</i> ô (ô lập phương); các đỉnh cùng ô thành một cụm.</li>
<li><b>Synthesis</b>: đại diện của cụm là trọng tâm có trọng số (mượt hơn) hoặc đỉnh gốc có trọng số lớn nhất (không làm xê dịch mặt còn lại). Label / màu lấy từ đỉnh gốc gần đại diện nhất (chính nó với trọng số lớn nhất), nên cụm có nhiều label sẽ lấy một trong số đó.</li>
<li><b>Elimination</b>: tam giác có ba đỉnh cùng cụm thành điểm, hai đỉnh cùng cụm thành cạnh; loại tam giác trùng, cạnh nằm trong tam giác và điểm nằm trong cạnh hoặc tam giác. Bài báo vẽ riêng cạnh treo và điểm cô lập; tệp xuất ở đây chỉ chứa tam giác nên chỉ báo số lượng.</li>
</ol>
<ul>
<li><b>Số ô</b>: không có số mặt mục tiêu; số mặt phụ thuộc số ô (xấp xỉ tỉ lệ với ô²). Thử 20–60 trước rồi điều chỉnh.</li>
<li>Không bảo vệ mép cắt nướu hay ranh giới răng / nướu; cần bảo vệ thì dùng QEM.</li>
</ul>
<p>Bài báo còn dùng octree để gộp các cụm kề thành nhiều mức chi tiết; ở đây mỗi lần chạy dùng một số ô — chạy với các số ô khác nhau để có nhiều mức.</p>
`,
  smOocs: 'OoCS (Lindstrom 2000)',
  smRestrict: 'giới hạn vị trí',
  smRestrictClamp: 'kẹp vào ô (clamp)',
  smRestrictPull: 'kéo về tâm (pull)',
  smRestrictTip: 'Khi nghiệm của dạng toàn phương nằm ngoài ô: clamp = kẹp từng tọa độ vào phạm vi ô; pull = kéo về phía tâm ô cho đến khi vừa vào trong ô',
  smOocsInfo: (c, r) => `${c} cụm, trong đó ${r} cụm có dạng toàn phương suy biến (đã loại giá trị kỳ dị; dùng nghiệm gần tâm ô nhất)`,
  smHelpTitleOocs: 'Hướng dẫn đơn giản hóa lưới: OoCS',
  smHelpBodyOocs: `
<h3>OoCS (Lindstrom 2000)</h3>
<p>Dựa trên gom cụm đỉnh (các đỉnh trong cùng một ô được gộp) nhưng đặt đỉnh đại diện của mỗi cụm bằng dạng toàn phương sai số thay vì lấy trung bình hoặc chọn một đỉnh gốc, nên các chỏm và cạnh được giữ tốt hơn gom cụm thuần túy. Một lượt quét, không cần cấu trúc kề, tốc độ tương đương gom cụm đỉnh.</p>
<h3>Các bước (mục 3 của bài báo)</h3>
<ol>
<li><b>Chia ô và bỏ mặt</b>: cạnh dài nhất của hộp bao được chia thành "số ô" khối lập phương. Tam giác có từ hai đỉnh trở lên trong cùng một ô bị bỏ (thành cạnh hoặc điểm); các tam giác còn lại được giữ.</li>
<li><b>Dạng toàn phương</b>: mỗi tam giác được giữ có Q = n nᵀ, n = (x₁×x₂ + x₂×x₃ + x₃×x₁ ; −[x₁,x₂,x₃]) (pháp tuyến nhân diện tích và tích hỗn tạp, tam giác lớn có ảnh hưởng lớn hơn), cộng vào các cụm của ba đỉnh. Mỗi cụm chỉ lưu 9 số.</li>
<li><b>Đỉnh đại diện</b>: giải A x = b; x làm cực tiểu tổng bình phương thể tích các tứ diện tạo bởi x và các tam giác của cụm.</li>
<li><b>Nghịch đảo bền vững</b>: A suy biến ở vùng phẳng hoặc dạng trụ. A được phân rã SVD, các giá trị kỳ dị có σᵢ/σ₁ ≤ 10⁻³ bị loại, lấy nghiệm <b>gần tâm ô nhất</b> (x = x̂ + VΣ⁺Uᵀ(b − A x̂)); khi A khả nghịch thì đó là A⁻¹b. Số cụm bị loại giá trị kỳ dị được hiển thị trong kết quả (nhiều ở vùng phẳng là bình thường).</li>
<li><b>Giới hạn vị trí</b>: hai tấm gần song song có thể đẩy nghiệm ra xa ngoài ô, nên cần giới hạn: <b>clamp</b> kẹp từng tọa độ vào ô; <b>pull</b> kéo về phía tâm ô cho đến khi vừa vào ô (giữ nguyên hướng).</li>
</ol>
<ul>
<li><b>Số ô</b>: như gom cụm đỉnh, không có số mặt mục tiêu; số ô quyết định số mặt.</li>
<li>Nhãn / màu lấy từ đỉnh gốc gần đỉnh đại diện nhất; cụm có nhiều nhãn sẽ thành một trong số đó.</li>
<li>Kết quả chỉ có tam giác (đã loại mặt trùng hệt). Mép cắt nướu và ranh giới răng / nướu không được bảo vệ; cần bảo vệ thì dùng QEM.</li>
</ul>
<p>Bài báo thiết kế cho out-of-core (tam giác rời, một lượt streaming); ở đây lưới đã nằm trong bộ nhớ và kết quả giống bản streaming.</p>
`,
  dsAlgo: {
    'random-vertex': {
      title: 'Đỉnh ngẫu nhiên (random vertex subsampling)',
      body: `
<h3>Nguyên lý</h3>
<p>Rút ngẫu nhiên N đỉnh không trùng từ lưới gốc. Không có nguồn cụ thể; đây là cách cơ bản nhất.</p>
<h3>Trong tài liệu</h3>
<p>Nhiều quy trình phân đoạn răng đơn giản hóa lưới rồi rút ngẫu nhiên một số đỉnh hoặc cell cố định làm đầu vào; ví dụ MeshSegNet (Lian et al., IEEE TMI 2020) lấy ngẫu nhiên các cell từ lưới đã đơn giản hóa khi huấn luyện.</p>
<h3>Khi nào dùng</h3>
<ul>
<li>Làm <b>nhóm đối chứng</b> để đo trường hợp “không làm đều”.</li>
<li>Rút lại mỗi epoch để tăng cường dữ liệu (cần tính ngẫu nhiên, không cần đều).</li>
</ul>
<h3>Nhược điểm</h3>
<ul>
<li>Thừa hưởng hoàn toàn mật độ đỉnh: nhiều điểm ở núm răng, ít ở nướu phẳng.</li>
<li>Rút ngẫu nhiên tạo cụm và lỗ trống (CV đo được ≈ 0.6, tệ nhất).</li>
</ul>
<h3>Cách dùng</h3>
<p>Chỉ cần số điểm và seed. Điểm là đỉnh gốc nên nhãn và màu giữ nguyên.</p>
`,
    },
    'area-random': {
      title: 'Diện tích + ngẫu nhiên (area-weighted random surface sampling)',
      body: `
<h3>Nguồn gốc và thời điểm</h3>
<ul>
<li>Lấy điểm ngẫu nhiên trên lưới tam giác theo tỉ lệ diện tích đã phổ biến từ thập niên 1990 (ví dụ Turk, <i>Re-Tiling Polygonal Surfaces</i>, SIGGRAPH 1992).</li>
<li>Công thức lấy điểm đều trong tam giác thường được trích từ Osada, Funkhouser, Chazelle, Dobkin, <i>Shape Distributions</i>, ACM TOG 2002: <code>p = (1-√r1)A + √r1(1-r2)B + √r1·r2·C</code>.</li>
<li>PointNet (Qi et al., CVPR 2017) tạo point cloud ModelNet40 bằng cách lấy mẫu đều trên bề mặt lưới theo diện tích; hầu hết các bài báo point cloud sau đó đều làm theo.</li>
</ul>
<h3>Nguyên lý</h3>
<ol>
<li>Rút N tam giác với xác suất tỉ lệ diện tích (tam giác lớn được chọn nhiều hơn, có thể trùng).</li>
<li>Lấy một điểm đều trong mỗi tam giác bằng công thức trên.</li>
<li>Nhãn: đỉnh của tam giác đó có tọa độ trọng tâm lớn nhất.</li>
</ol>
<h3>Khi nào dùng</h3>
<ul>
<li>Muốn mật độ đều theo kỳ vọng, không phụ thuộc mật độ đỉnh, và chấp nhận điểm bị cụm cục bộ.</li>
<li>Lấy mẫu lại mỗi epoch để tăng cường dữ liệu (rất nhanh).</li>
<li>Đây cũng là bước đầu của diện tích + FPS và diện tích + Yuksel.</li>
</ul>
<h3>Nhược điểm</h3>
<p>Mật độ tổng thể đều, nhưng ngẫu nhiên thuần vẫn tạo cụm và lỗ (CV đo được ≈ 0.52).</p>
`,
    },
    fps: {
      title: 'FPS đỉnh (farthest point sampling)',
      body: `
<h3>Nguồn gốc và thời điểm</h3>
<ul>
<li>Chiến lược tham lam “luôn lấy điểm xa nhất so với các điểm đã chọn” xuất phát từ thuật toán xấp xỉ bậc 2 cho bài toán k-center (Gonzalez, 1985).</li>
<li>Được đặt tên và phổ biến cho lấy mẫu bởi Eldar, Lindenbaum, Porat, Zeevi, <i>The Farthest Point Strategy for Progressive Image Sampling</i>, IEEE TIP 1997.</li>
<li>PointNet++ (Qi et al., NeurIPS 2017) dùng FPS trong các lớp set abstraction; từ đó nó trở thành cách giảm mẫu chuẩn cho học sâu trên point cloud và được nhiều mạng phân đoạn răng dùng (ví dụ TSegNet, 2021).</li>
</ul>
<h3>Nguyên lý</h3>
<p>Seed chọn điểm bắt đầu; mỗi bước lấy đỉnh có khoảng cách tới tập đã chọn lớn nhất, cho đến khi đủ N. Bản cài đặt này dùng lưới ô để tăng tốc và cho kết quả giống hệt bản O(n·N) đơn giản.</p>
<h3>Khi nào dùng</h3>
<ul>
<li>Muốn giống tiền xử lý kiểu PointNet++.</li>
<li>Rất tốt khi số đỉnh dày hơn nhiều so với số điểm cần (CV đo được ≈ 0.10).</li>
</ul>
<h3>Nhược điểm</h3>
<ul>
<li>Chỉ chọn được trong các đỉnh: khi khoảng cách mục tiêu gần bằng khoảng cách giữa các đỉnh (ví dụ nướu phẳng thưa đỉnh), vùng đó sẽ ít điểm hơn, kết quả theo mật độ đỉnh.</li>
<li>Dễ chọn các điểm “xa nhất” ở biên và góc nhọn.</li>
</ul>
<h3>Cách dùng</h3>
<p>Số điểm, seed (quyết định điểm bắt đầu), góc pháp tuyến khuyên dùng 90 (dùng pháp tuyến đỉnh để hai bên kẽ răng không loại nhau).</p>
`,
    },
    'area-fps': {
      title: 'Diện tích + FPS (lấy dư theo diện tích + FPS)',
      body: `
<h3>Nguồn gốc</h3>
<p>Kết hợp hai bước chứ không phải một bài báo: trước dùng “diện tích + ngẫu nhiên” (Osada 2002 / cách của PointNet) để có nhiều ứng viên trên bề mặt, rồi dùng FPS (Eldar 1997 / PointNet++ 2017) để rút gọn. <code>sample_points_from_meshes</code> của PyTorch3D rồi FPS chính là quy trình phổ biến này.</p>
<h3>Nguyên lý</h3>
<ol>
<li>Lấy “số điểm × lấy dư” ứng viên đều theo diện tích trên bề mặt (mỗi điểm mang theo tam giác và nhãn của nó).</li>
<li>Chạy FPS trên các ứng viên để chọn N điểm.</li>
</ol>
<p>Ứng viên đã có mật độ đều nên FPS không còn phụ thuộc mật độ đỉnh.</p>
<h3>Khi nào dùng</h3>
<ul>
<li><b>Mặc định được khuyên dùng</b>: đều (CV đo được ≈ 0.11), số điểm chính xác, nhanh (~90 ms cho 10k điểm).</li>
<li>Bản quét có mật độ đỉnh chênh lệch nhiều (núm răng dày, nướu thưa).</li>
</ul>
<h3>Cách dùng</h3>
<ul>
<li>lấy dư: 5–10 thường là đủ; lớn hơn thì gần với FPS trên bề mặt liên tục nhưng chậm hơn.</li>
<li>góc pháp tuyến: khuyên dùng 90 (dùng pháp tuyến tam giác của từng điểm).</li>
</ul>
<h3>Nhược điểm</h3>
<p>Điểm FPS hơi đều đặn theo kiểu lưới và dày hơn một chút ở biên; cần phân bố blue-noise thật sự thì dùng diện tích + Yuksel.</p>
`,
    },
    'area-yuksel': {
      title: 'Diện tích + Yuksel (weighted sample elimination)',
      body: `
<h3>Nguồn gốc và thời điểm</h3>
<ul>
<li>Cem Yuksel, <i>Sample Elimination for Generating Poisson Disk Sample Sets</i>, Computer Graphics Forum (Eurographics) 2015.</li>
<li>Bối cảnh: lấy mẫu Poisson-disk / blue-noise (không có hai điểm nào gần hơn một khoảng cách, nhưng cũng không thành lưới đều) bắt nguồn từ Cook, <i>Stochastic Sampling in Computer Graphics</i>, ACM TOG 1986; phiên bản trên lưới có Corsini, Cignoni, Scopigno, TVCG 2012 (Poisson-disk sampling của MeshLab).</li>
<li><code>sample_points_poisson_disk</code> của Open3D dùng phương pháp của Yuksel (mặc định lấy dư 5).</li>
</ul>
<h3>Nguyên lý</h3>
<ol>
<li>Lấy “số điểm × lấy dư” ứng viên trên bề mặt theo diện tích.</li>
<li>Mỗi điểm có trọng số theo độ gần của các láng giềng trong bán kính r_max (càng chen chúc càng nặng).</li>
<li>Lặp lại: xóa điểm nặng nhất và cập nhật láng giềng, cho đến khi còn N điểm.</li>
</ol>
<p>Không cần đoán bán kính Poisson-disk và số điểm chính xác. Bản cài đặt này dùng r_max = √(A / (2√3·N)) (A = tổng diện tích), trọng số (1 − d / 2r_max)⁸, và weight limiting như trong bài báo.</p>
<h3>Khi nào dùng</h3>
<ul>
<li>Phân bố blue-noise tốt nhất: khoảng cách đều, không theo lưới và không dồn thêm điểm ở biên.</li>
<li>Lấy mẫu Poisson-disk với số điểm chính xác.</li>
</ul>
<h3>Cách dùng</h3>
<ul>
<li>lấy dư: 5–10; chi phí tăng khoảng theo bình phương hệ số (×20 chậm rõ rệt).</li>
<li>góc pháp tuyến: khuyên dùng 90 (hai điểm đối diện có trọng số 0, không loại nhau).</li>
</ul>
<h3>Nhược điểm</h3>
<p>Chậm hơn diện tích + FPS khoảng 2 lần (~170 ms cho 10k điểm ×10); chỉ số đều (CV) tương đương diện tích + FPS.</p>
`,
    },
  },
  labelKinds: (n) => `${n} nhãn`,
  cardJawTip: 'Tệp này là hàm trên hay hàm dưới; "Mặc định" = theo regex bên trái',
  jawDefault: 'Mặc định',
  jawUpper: 'upper (trên)',
  jawLower: 'lower (dưới)',
  customColor: 'Tùy chỉnh',
  customColorTip: 'Chọn màu bất kỳ từ hộp thoại màu',
  hideTip: 'hide: ẩn đối tượng này',
  removeTip: 'Gỡ đối tượng này khỏi khung nhìn hiện tại (không xóa tệp)',
  ctxCopyPath: 'Sao chép đường dẫn đầy đủ',
  ctxDelete: 'Xóa tệp',
  ctxDeleteConfirm: (p) => `Xóa tệp này? (không thể hoàn tác)\n${p}`,
  ctxDeleted: (p) => `Đã xóa: ${p}`,
  ctxDeleteFail: (m) => `Xóa thất bại: ${m}`,
  ctxCopied: (p: string) => `Đã sao chép: ${p}`,
  ctxCopyFail: 'Sao chép thất bại (trình duyệt chặn clipboard)',
  soloTip: 'solo: nhấn mạnh đối tượng này; khi có solo được chọn, các đối tượng khác có alpha trên 0.5 sẽ hiện ở 0.5',
  wireTip: 'Hiện cạnh của lưới (đường đen)',
  normalTip: 'Hiện pháp tuyến của mỗi đỉnh (đường xanh)',
  curvTip: 'Tô màu theo độ cong (Normal Variation, tính dọc theo cạnh); thay cho color',
  curvSigned: 'lồi/lõm',
  curvSignedTip: 'Trung bình độ cong pháp tuyến có dấu của các cạnh kề: đỏ = lồi (múi răng, gờ), xanh = lõm (rãnh, đường viền nướu)',
  curvMaxTip: '|κ| lớn nhất của các cạnh kề: mép và gờ sáng nhất',
  curvMinTip: '|κ| nhỏ nhất của các cạnh kề: chỉ sáng ở nơi cong theo mọi hướng (như đỉnh múi răng)',
  clip: 'cắt',
  clipTipSigned: (v) => `Dải màu = phân vị thứ ${v} của ±|κ|; càng nhỏ tương phản càng mạnh (lồi lõm nhỏ cũng có màu), càng lớn càng ít bị nhiễu cực trị ảnh hưởng`,
  clipTipSeq: (lo, v) => `Dải màu = phân vị ${lo}–${v}; 99.5 tương ứng clip_percentile của Python`,
  smooth: 'làm mịn',
  smoothTip: 'Trước khi tính độ cong, lấy trung bình pháp tuyến với các đỉnh kề bấy nhiêu lần (đỉnh không di chuyển) để khử nhiễu quét, giữ lồi lõm ở tỉ lệ lớn; chỉ ảnh hưởng màu độ cong. 0 = tắt',
  smoothOff: 'tắt',
  curvHelpTip: 'Độ cong được tính và đọc thế nào?',
  curvHelpTitle: 'Hướng dẫn curv: tính và đọc độ cong',
  curvHelpBody: `
<h3>Một câu</h3>
<p>Dọc theo mỗi cạnh tam giác, xem pháp tuyến xoay bao nhiêu chia cho độ dài cạnh. Xoay càng nhanh, bề mặt càng cong: gần 0 ở vùng phẳng, lớn ở núm răng, cạnh răng và đường viền nướu.</p>
<h3>Công thức (biến thiên pháp tuyến dọc cạnh)</h3>
<p>Với mỗi cạnh v₁ → v₂: <code>e = v₂ − v₁</code>, <code>Δn = n₂ − n₁</code> (hiệu pháp tuyến đơn vị), <code>κ_edge = (Δn · e) / |e|²</code>.</p>
<p>Đây là ước lượng rời rạc của <b>độ cong pháp</b> theo hướng cạnh: đi |e| dọc e thì pháp tuyến xoay khoảng κ·|e|; chiếu lên e rồi chia |e|² còn lại κ. Kiểm tra: trên mặt cầu bán kính R mọi cạnh đều cho đúng 1/R.</p>
<p>Đơn vị là 1 / độ dài mô hình (mô hình răng thường là mm → <b>1/mm</b>); nghịch đảo là bán kính cong, κ = 0.5 nghĩa là cong như đường tròn bán kính 2 mm. Rê chuột lên chú giải để xem bán kính.</p>
<h3>Nguồn gốc</h3>
<ul>
<li>Chuyển từ <code>compute_vertex_curvature_normal_variation_edge.py</code> của AppLabelTooth (tiền xử lý AI).</li>
<li>Ước lượng độ cong từ hiệu pháp tuyến dọc cạnh là kỹ thuật kinh điển trên lưới tam giác: Rusinkiewicz, <i>Estimating Curvatures and Their Derivatives on Triangle Meshes</i>, 3DPVT 2004 dùng chính Δn và e của từng cạnh (rồi khớp tensor độ cong). Liên quan: Taubin, ICCV 1995 (độ cong pháp theo hướng cạnh) và Meyer et al., 2003 (toán tử rời rạc cotangent).</li>
<li>Ở đây không khớp tensor, không tính độ cong chính; giá trị trên cạnh được gộp thẳng vào đỉnh, đơn giản và nhanh cho việc tô màu.</li>
</ul>
<h3>Ba chế độ</h3>
<table>
<tr><th>Chế độ</th><th>Mỗi đỉnh lấy</th><th>Phù hợp để xem</th></tr>
<tr><td>lồi/lõm (mặc định)</td><td>trung bình κ các cạnh kề (có dấu, ≈ độ cong trung bình); đỏ = lồi, xanh = lõm, xám = phẳng</td><td>núm răng, gờ (lồi) và viền nướu, rãnh, kẽ răng (lõm)</td></tr>
<tr><td>max |κ|</td><td>|κ| lớn nhất của các cạnh kề</td><td>gờ, cạnh: sáng nếu có một hướng cong mạnh</td></tr>
<tr><td>min |κ|</td><td>|κ| nhỏ nhất của các cạnh kề</td><td>điểm cong theo mọi hướng (ví dụ đỉnh núm răng)</td></tr>
</table>
<ul>
<li>Đỏ/xanh giả định pháp tuyến hướng ra ngoài; nếu pháp tuyến của tệp hướng vào trong thì màu bị đảo.</li>
<li>min |κ| không phải độ cong chính nhỏ nhất: ở điểm yên ngựa luôn có hướng không cong nên gần 0. max / min dùng để đối chiếu với bản Python.</li>
</ul>
<h3>Làm mịn (tắt, ×1–×20)</h3>
<p>Nhiễu quét làm pháp tuyến dao động cục bộ, bản đồ đầy đốm đỏ xanh. Làm mịn thay pháp tuyến mỗi đỉnh bằng trung bình của chính nó và các đỉnh kề, lặp N lần, <b>trước khi</b> tính.</p>
<ul>
<li>Chỉ làm mịn pháp tuyến, không di chuyển đỉnh (di chuyển đỉnh làm tam giác mảnh, |e| nhỏ, κ tăng vọt).</li>
<li>×1–×3 bỏ nhiễu nhỏ; ×10 trở lên chỉ còn cấu trúc lớn như viền nướu, núm răng. Mặt cầu vẫn cho 1/R sau khi làm mịn.</li>
</ul>
<h3>cắt (p50–p100)</h3>
<p>Phân bố độ cong có đuôi rất dài (trung vị ≈ 0.36, 1% lớn nhất trên 6); dùng min–max làm thang màu thì gần như cả mô hình cùng một màu, nên giá trị được cắt và giá trị ngoài ngưỡng lấy màu đầu mút.</p>
<ul>
<li>Lồi/lõm: ±(phân vị thứ p của |κ|), mặc định p90. max / min: phân vị min(1, 100−p) đến p, mặc định p95.</li>
<li>Nhỏ hơn = tương phản mạnh hơn; lớn hơn = gần phạm vi gốc hơn. Nhấp đúp thanh trượt để đặt lại.</li>
</ul>
<h3>Gợi ý</h3>
<ol>
<li>Bắt đầu với mặc định (lồi/lõm, tắt làm mịn, p90).</li>
<li>Quá nhiều đốm → làm mịn ×3–×5.</li>
<li>Muốn thấy chi tiết nhỏ → kéo thanh cắt sang trái (ví dụ p70); bị vài cực trị làm nhạt → kéo sang phải.</li>
<li>Đối chiếu với tiền xử lý Python → max hoặc min, cắt p99.5, tắt làm mịn.</li>
</ol>
<p>Chỉ tính và lưu đệm khi bật lần đầu (180k đỉnh ≈ 0.2 s, làm mịn ×5 ≈ 0.8 s). Chi tiết đầy đủ trong <code>doc/curvature.md</code>.</p>
`,
  mix: 'trộn',
  origShort: '∅',
  origTip: 'Màu gốc (không đặt)',
  legendPending: 'tính sau khi tải…',
  concave: 'lõm',
  convex: 'lồi',
  legendTipSigned: (hi, r, clip) => `κ đơn vị 1/mm; ±${hi} ≈ bán kính cong ${r} mm (cắt ở phân vị ${clip} của |κ|)`,
  legendTipSeq: (lo, hi) => `κ đơn vị 1/mm; tô màu sau khi cắt ở phân vị ${lo}%–${hi}%`,
  lobj2JawBoth: '\njaw: có răng của cả hai hàm (bất thường)',
  lobj2JawLabel: (j) => `\njaw: ${j} (theo nhãn răng)`,
  lobj2JawRegex: (j) => `\njaw: ${j} (nhãn không có răng, theo regex tên tệp)`,
  loadFailed: (e) => `Tải thất bại: ${e}`,
  loading: 'Đang tải…',

  busyMore: (n) => `${n} mục`,
  busyText: (what, secs) => `Đang xử lý… ${what} (${secs} giây)`,
  busyTip: (label) => `${label}\nLần đầu mở .zip cần giải nén; nhấn Hủy để không vào (tệp zip gốc không bị thay đổi)`,
  emptyDir: 'Thư mục --dir không có .lobj / .lobj2 / .stl / .obj / .ply',
  browseCanceled: 'Đã hủy (vẫn ở thư mục cũ)',
  cannotOpenPath: (e) => `Không mở được đường dẫn: ${e}`,

  serverPrefix: 'Máy chủ: ',
  people: (p, t) => `${p} người / ${t} tab`,
  peopleTip: 'Người = địa chỉ IP nguồn khác nhau; các kết nối chuyển tiếp qua ssh -L đều đến từ 127.0.0.1 nên chỉ tính là một',
  cpuTip: (cores, proc) => `Mức sử dụng tổng của ${cores} lõi logic trên máy chủ; riêng lobj-view khoảng ${proc}%`,
  mem: (u, t) => `Bộ nhớ ${u}/${t} GB`,
  memTip: (mb) => `Toàn máy chủ; riêng lobj-view ${mb} MB`,
  gpuTip: (name, u, t) => `${name}; VRAM ${u}/${t} MB. Đây là GPU của máy chủ; vẽ 3D dùng GPU của máy đang mở trình duyệt`,
  sampling: 'Đang lấy mẫu tài nguyên…',

  versionsErr: (e) => `Không lấy được lịch sử phiên bản: ${e}`,
  hasUpdate: (v) => `⬆ Có bản mới v${v}`,
  updCurrent: (c, l) => `Phiên bản hiện tại v${c}, mới nhất trên GitHub v${l}`,
  updViewOnGithub: 'Xem phiên bản này trên GitHub',
  updLatest: 'Đã là phiên bản mới nhất.',
  updCannot: 'Hiện không thể cập nhật trực tuyến',
  updApply: (v) => `Cập nhật lên v${v} và khởi động lại`,
  updApplyHint: 'Sẽ tải phiên bản mới thay cho tệp thực thi hiện tại; sau khi máy chủ khởi động lại, trang này tự tải lại (các mô hình đang mở cần tải lại).',
  updDownloading: (v) => `Đang tải v${v}… (vài giây đến một phút tùy tốc độ mạng)`,
  updFailed: (e) => `Cập nhật thất bại: ${e}`,
  updRestarting: (v) => `Đã cập nhật lên v${v}, đang khởi động lại…`,
  updTimeout: 'Hết thời gian chờ máy chủ khởi động lại; hãy tự tải lại trang này (hoặc chạy lại lobj-view).',
  updChecking: 'Đang kiểm tra…',
  updCheckErr: (e) => `Không kiểm tra được cập nhật: ${e}`,

  assocDefault: '✓ mặc định',
  assocRegisteredCur: (c) => `đã đăng ký (mặc định hiện tại: ${c})`,
  assocRegistered: 'đã đăng ký',
  assocUnregCur: (c) => `chưa đăng ký (mặc định hiện tại: ${c})`,
  assocUnreg: 'chưa đăng ký',
  assocRestore: (p) => `  ↩ khôi phục về: ${p ?? 'không có mặc định'}`,
  assocUnsupported: 'Hiện chỉ hỗ trợ liên kết loại tệp trên Windows (chưa hỗ trợ Linux / macOS).',
  assocRegister: 'Đăng ký mục đã chọn',
  assocUnregister: 'Hủy đăng ký và khôi phục mục đã chọn',
  assocSysSettings: 'Mở cài đặt ứng dụng mặc định của Windows',
  assocHint:
    'Sau khi đăng ký, lobj-view sẽ xuất hiện trong danh sách "Mở bằng" khi nhấp chuột phải vào tệp; nhấp đúp vào tệp sẽ giao cho lobj-view đang chạy (nếu chưa chạy thì khởi động và mở trình duyệt). .lobj / .lobj2 sẽ trở thành mặc định nếu chưa có ứng dụng khác chiếm; ' +
    '.stl / .ply / .obj thường đã có ứng dụng mặc định và Windows không cho chương trình tự ghi đè, nên sau khi đăng ký hãy nhấn nút bên phải để tự chọn trong cài đặt hệ thống.',
  assocExe: (exe) => `Tệp thực thi: ${exe}`,
  assocErr: (e) => `Không lấy được trạng thái liên kết: ${e}`,
  assocNeedOne: 'Hãy chọn ít nhất một phần mở rộng',
  assocDoneReg: 'Đã đăng ký',
  assocDoneUnreg: 'Đã hủy đăng ký và khôi phục',
  l2Title: 'Chuyển hàng loạt sang .lobj2',
  l2Hint: 'Chuyển các tệp .lobj trong thư mục thành .lobj2 cùng tên. Hàm trên / dưới được suy ra từ tên tệp (upper / lower); nếu không suy ra được hãy chọn thủ công ở dòng đó. Chỉ dùng được khi máy chủ lắng nghe trên localhost.',
  l2Back: 'Về trình xem',
  navView: 'Xem',
  navOrganize: 'Sắp xếp',
  navToLobj2: 'Sang lobj2',
  navStat: 'Thống kê',
  navCt: 'CT',
  ctSeries: 'Chuỗi ảnh',
  ctSlice: 'Lát cắt',
  ctWindow: 'Cửa sổ (HU)',
  ctReset: 'Đặt lại thu phóng',
  ctHint: 'Con lăn / phím mũi tên: đổi lát\nNhấp (MPR): chuyển cả ba mặt đến vị trí đó\nKéo chuột trái: ngang = độ rộng, dọc = tâm\nKéo chuột phải hoặc Shift: di chuyển\nCtrl + con lăn / chụm hai ngón: thu phóng\nNhấp đúp: đặt lại',
  ctRt: 'Mô phỏng xạ trị',
  ctRtBeam: 'Chùm tia',
  ctRtSpeed: 'Tốc độ',
  ctRtChart: 'MU mỗi độ (theo cung)',
  ctRtD95: 'Liều 95%',
  ctRtD80: 'Liều 80%',
  ctRtD50: 'Liều 50%',
  ctRtLoading: 'Đang đọc kế hoạch và liều…',
  ctRtNone: 'Không tìm thấy RTPLAN cùng hệ tọa độ với CT này (đã tìm trong thư mục này, thư mục cha và thư mục bên cạnh).',
  ctRtNoDose: 'Không có RTDOSE của cả kế hoạch; chỉ vẽ chùm tia.',
  ctRtOnlyHfs: 'Lưu ý: chỉ xử lý tư thế nằm ngửa đầu vào trước (HFS), bàn 0°; hướng chùm tia của kế hoạch này có thể sai.',
  ctRtNote: 'Sơ đồ minh họa: chùm tia vẽ theo hình học kế hoạch; liều là RTDOSE của hệ lập kế hoạch; khoảng cách nguồn không theo tỷ lệ.',
  ctDose: 'Liều đơn giản (tự tính)',
  ctDoseCp: 'Điểm điều khiển này',
  ctDosePlan: 'Cả kế hoạch',
  ctDoseOn: 'Hiện lát cắt liều',
  ctDoseShow: 'Nội dung',
  ctDoseMine: 'Tính đơn giản',
  ctDoseDiff: 'Chênh lệch',
  ctDoseAxis: 'Mặt cắt',
  ctDoseAxial: 'Ngang',
  ctDoseCoronal: 'Trán',
  ctDoseSagittal: 'Dọc',
  ctDoseModel: 'Mô hình',
  ctDosePencil: (tpr: string) => `Pencil beam (TPR20/10 = ${tpr}, không khớp theo RTDOSE)`,
  ctDosePencilRhoOpt: 'Pencil beam + co giãn theo mật độ',
  ctDosePencilRho: (tpr: string) => `Pencil beam, co giãn ngang theo mật độ (TPR20/10 = ${tpr}, không khớp theo RTDOSE)`,
  ctDoseCcc: (tpr: string, mu: string) => `Collapsed cone (TPR20/10 = ${tpr} → μ = ${mu}/cm, không khớp theo RTDOSE)`,
  ctDoseScatter: 'Có tán xạ ngang',
  ctDoseBasic: 'Cơ bản',
  ctDoseCal: 'Hiệu chỉnh đầu ra (khớp theo LUNG003)',
  ctDoseMcN: 'Số photon',
  ctDoseMcPrepare: 'Đang định thang tuyệt đối bằng phantom nước (một lần)…',
  ctDoseMcRunning: (p: string) => `Đang tính Monte Carlo… ${p}%`,
  ctDoseMc: (e: string) => `Monte Carlo: vận chuyển photon và electron, phổ E·exp(−E/${e}) (chỉ theo chất lượng chùm tia, không khớp với RTDOSE)`,
  ctDoseMcNoise: (n: string, p: string) => `${n} photon; nhiễu thống kê vùng liều cao khoảng ±${p}% (1σ, so với cực đại)`,
  ctDoseCalOn: (x: string) => `Đã áp dụng hiệu chỉnh đầu ra ×${x}`,
  ctDoseWhole: 'Cả kế hoạch (tất cả buổi)',
  ctDoseRegion: 'Vùng RTDOSE ≥ 50% liều chỉ định (chênh lệch tính theo % liều chỉ định)',
  ctDoseAll: 'Tất cả',
  ctDoseLung: 'Phổi (mật độ < 0,6)',
  ctDoseTissue: 'Mô mềm và xương',
  ctDoseWarn: 'Mô hình đơn giản, tham số chùm tia gần đúng: chỉ để học, không dùng lâm sàng.',
  ctDoseSeg: (b: string, i: number, g0: string, g1: string, mu: string) => `${b} đoạn ${i}: gantry ${g0}° → ${g1}°, ${mu} MU`,
  ctDoseRunning: (n: number, total: number) => `Đang tính… ${n} / ${total} đoạn`,
  ctDoseMax: (x: string) => `Liều lớn nhất ${x} cGy (đoạn này, một buổi)`,
  ctDoseHigh: (calc: string, ref: string, d: string) => `Trung bình vùng 95%: đơn giản ${calc} Gy, RTDOSE ${ref} Gy (${d})`,
  ctDoseStat: (mean: string, within: string) => `chênh trung bình ${mean}%, ${within}% điểm trong ±5%`,
  ctDoseScaled: (s: string) => `Sau khi nhân ${s} (cùng trung bình vùng 95%), chỉ so hình dạng:`,
  ctDoseLegend: (name: string, lo: string, hi: string) => `${name}: ${lo} (xanh) – ${hi} (đỏ)`,
  ctDoseLegendDiff: (x: string) => `Đỏ = cao hơn RTDOSE, xanh = thấp hơn; màu đậm nhất = ±${x}`,
  ctRtBev: 'nhìn từ nguồn',
  ctRtArc: 'Cung',
  ctRtStatic: 'Góc cố định',
  ctRtMachine: 'Máy',
  ctRtTech: 'Kỹ thuật',
  ctRtEnergy: 'Năng lượng',
  ctRtDose: 'Liều',
  ctRtPlan: 'Kế hoạch',
  ctRtNow: (g: string, c: string, mu: string, total: string, d: string) => `Gantry ${g}° · chuẩn trực ${c}°\n${mu} / ${total} MU · ${d} MU/°`,
  ctRtBeams: (n: number) => `${n} chùm tia`,
  ctRtMany: (n: number, f: string) => `Tìm thấy ${n} kế hoạch, đang hiện ${f}`,
  ctIso: 'Mặt đẳng trị 3D',
  ctIsoLevel: 'Ngưỡng (HU)',
  ctSkin: 'Da',
  ctIsoStep: 'Độ phân giải trong mặt cắt',
  ctIsoLargest: 'Chỉ giữ khối lớn nhất',
  ctIsoRun: 'Tạo (GPU)',
  ctIsoDownload: '⬇ Tải .ply',
  ctIsoSave: 'Lưu vào thư mục này',
  ctIsoOpen: 'Mở trong trang xem',
  ctIsoLoading: 'Đang tải toàn bộ lát…',
  ctIsoRunning: 'Đang tính trên GPU…',
  ctIsoEmpty: 'Không có bề mặt ở ngưỡng này.',
  ctIsoTotal: 'tổng',
  ctIsoSoftware: 'Lưu ý: trình duyệt đang giả lập WebGPU bằng phần mềm, không dùng GPU thật (hãy kiểm tra tăng tốc phần cứng và trình điều khiển).',
  ctIsoNoGpu: 'Không dùng được WebGPU (cần trình duyệt hỗ trợ, mở qua localhost hoặc https).',
  ctIsoTooBig: 'Lưới quá lớn: hãy giảm độ phân giải hoặc tăng ngưỡng.',
  ctIsoThin: 'Quá ít lát để tạo mặt đẳng trị.',
  ctIsoMissing: 'Một số lát tải lỗi; không thể tạo mặt đẳng trị.',
  ctIsoStats: (t: string, v: string) => `${t} tam giác · ${v} đỉnh`,
  ctLayout: 'Bố cục',
  ctSingle: 'Một ảnh',
  ctMpr: 'MPR',
  ctVr: 'Khối 3D',
  ctVrPreset: 'Hiển thị',
  ctVrXray: 'Nhìn xuyên',
  ctVrMode: 'Cách dựng',
  ctVrDvr: 'Khối',
  ctVrShift: 'Dịch ngưỡng',
  ctVrOpacity: 'Độ mờ đục / tương phản',
  ctVrShade: 'Đổ bóng',
  ctVrNoTable: 'Bỏ bàn máy',
  ctVrReset: 'Đặt lại góc nhìn',
  ctVrBuilding: 'Đang chuẩn bị khối…',
  ctVrThin: 'Quá ít lát để dựng khối.',
  ctVrMissing: 'Một số lát tải lỗi; không thể dựng khối.',
  ctVrFail: 'Dựng khối thất bại:',
  ctVrLost: 'Mất kết nối card đồ họa. Hãy bấm “Khối 3D” lần nữa.',
  ctVrFrom: (side: string) => `Cắt từ phía ${side}`,
  ctProj: 'Phép chiếu',
  ctProjNone: 'Không',
  ctMean: 'Trung bình',
  ctSlab: 'Độ dày lớp chiếu',
  ctAxial: 'Mặt ngang',
  ctCoronal: 'Mặt trán',
  ctSagittal: 'Mặt dọc',
  ctLoadingVol: (n: number, total: number) => `Đang tải toàn bộ lát… ${n} / ${total}`,
  ctTags: 'Thẻ DICOM (lát hiện tại)',
  ctOd: 'Chồng liều',
  ctOdAlpha: 'Độ đậm',
  ctOdLow: 'Ẩn dưới mức',
  ctOdNone: 'Tắt',
  ctOdSingle: (g: string) => `${g}: một đoạn chùm tia`,
  ctOdSum: (g: string, n: number) => `${g}: tổng cả ${n}`,
  ctOdLoading: (n: number) => `Đang đọc liều (${n} tệp)…`,
  ctOdSumNote: 'Các đoạn được cộng với trọng số bằng nhau (tệp không có MU); đây không phải liều kế hoạch',
  ctOdDose: 'Liều',
  ctOdOnly: 'Thư mục này chỉ có tệp liều; hãy mở thư mục chứa ảnh (ct.mha / mr.mha).',
  ctFilter: 'Lọc thẻ…',
  ctThick: 'dày',
  ctBadSize: 'Số điểm ảnh không khớp với chuỗi',
  ctLung: 'Phổi',
  ctMediastinum: 'Trung thất',
  ctBone: 'Xương',
  ctBrain: 'Não',
  ctFromFile: 'Theo tệp',
  ctLoading: 'Đang tải…',
  ctSkipped: (n: number) => `(Bỏ qua ${n} tệp DICOM không hiển thị được)`,
  ctNone: 'Thư mục này không có ảnh DICOM. Hãy mở thư mục con.',
  navTip: 'Chuyển trang',
  orgTitle: 'Sắp xếp thư mục',
  orgHint: 'Nén, giải nén, đồng bộ, xóa zip; đổi tên thư mục, bỏ một cấp, che tên. Nhấp để chọn thư mục / zip, nhấp đúp để vào. Chỉ dùng được khi máy chủ lắng nghe trên localhost.',
  dirOps: 'Thao tác thư mục:',
  zipOps: 'Thao tác zip:',
  selDel: 'Xóa',
  selDelTip: 'Xóa các mục đã chọn (phím Delete); thư mục trống xóa ngay, thư mục không trống sẽ hỏi trước',
  selCount: (n) => `Đã chọn ${n}`,
  selDelete: (n) => `Xóa ${n} mục đã chọn`,
  delNotEmpty: (n) => `${n} thư mục không trống. Xóa cùng toàn bộ nội dung? (không thể hoàn tác)`,
  delDone: (n) => `Đã xóa ${n} mục`,
  clipCut: (n) => `Đã cắt ${n} mục. Nhấn Ctrl+V ở thư mục đích`,
  clipCopied: (n) => `Đã sao chép ${n} mục. Nhấn Ctrl+V ở thư mục đích`,
  clipMoved: (n) => `Đã di chuyển ${n} mục đến đây`,
  clipPasted: (n) => `Đã dán ${n} mục`,
  orgEmpty: 'Thư mục này không có thư mục con hoặc zip',
  sortTip: 'Sắp xếp theo',
  sortName: 'Tên',
  sortMtime: 'Ngày sửa đổi',
  sortAscTip: 'Tăng dần (bấm để giảm dần)',
  sortDescTip: 'Giảm dần (bấm để tăng dần)',
  orgNoSel: 'Hãy nhấp chọn một thư mục hoặc zip trước',
  maskFiles: 'Tên tệp',
  fileRule: 'Tên tệp',
  fileRuleTip: 'Chỉ xử lý tên tệp trong thư mục đã chọn (regex thay thế / giữ lại, quy tắc có thể lưu; không đổi tên thư mục, không cần mật khẩu)',
  fileRuleTitle: (n: string) => `Tên tệp trong "${n}"`,
  fileRuleDepthTip: 'Đối tượng: thư mục đã chọn, nếu không thì thư mục đang xem. 1 = tệp ngay bên trong (viết quy tắc khi nhìn danh sách); 2 = trong các thư mục con (dùng lại quy tắc ở cấp trên); 0 = mọi tệp bên dưới',
  fileRuleDone: (n: number) => `Xong: đã đổi tên ${n} tệp`,
  fileRuleRun: 'Chạy',
  folderRule: 'Tên thư mục',
  folderRuleTip: 'Áp dụng cùng quy tắc cho tên thư mục con (cả tên tính là phần tên; cấp 1 = thư mục con trực tiếp, 0 = mọi thư mục bên dưới). Không cần mật khẩu',
  folderRuleTitle: (n: string) => `Tên thư mục trong "${n}"`,
  folderRuleDone: (n: number) => `Xong: đã đổi tên ${n} thư mục`,
  folderRulePreviewSummary: (changed: number, unmatched: number) => `${changed} thư mục sẽ đổi tên; ${unmatched} không khớp quy tắc`,
  maskFilesNone: 'Giữ nguyên',
  maskFilesEncode: 'Mã hóa cả tên thư mục trong tên tệp',
  maskFilesRule: 'Dùng quy tắc (không khôi phục được)',
  maskKindReplace: 'Thay thế',
  maskKindKeep: 'Giữ lại',
  maskPattern: 'regex (cú pháp Rust, không phân biệt hoa thường; áp dụng cho tên tệp không gồm phần mở rộng)',
  maskReplacement: 'Thay bằng (trống = xóa)',
  maskRuleSaved: 'Quy tắc đã lưu',
  maskRuleNew: '(quy tắc mới)',
  maskRuleName: 'Tên quy tắc',
  maskRuleSave: 'Lưu',
  maskRuleDel: 'Xóa quy tắc',
  maskPreview: 'Xem trước',
  maskPreviewSummary: (folders: number, changed: number, unmatched: number, leaks: number) => `${folders} thư mục, ${changed} tệp sẽ đổi tên; ${unmatched} tệp không khớp quy tắc; ${leaks} tệp vẫn chứa tên thư mục`,
  maskPreviewConflict: (m: string) => `Xung đột: ${m}; không thể chạy`,
  maskPreviewMore: '… (chỉ 300 đầu)',
  maskRuleHint: 'Thay thế: phần khớp được thay bằng văn bản đã cho. Giữ lại: chỉ giữ phần khớp đầu tiên. Phần mở rộng luôn được giữ. Tên đã xóa không khôi phục được, hãy xem trước.',
  pvPickSheet: 'Hãy chọn một trang tính ở trên',
  pvCut: (r: number, tr: number, c: number, tc: number) => `Hiển thị ${r}/${tr} hàng, ${c}/${tc} cột`,
  orgAllFiles: 'Tất cả tệp',
  orgAllFilesTip: 'Mặc định chỉ liệt kê tệp mô hình (.lobj / .lobj2 / .stl / .obj / .ply) và tài liệu (.md / .txt / .json / .csv / .xlsx); đánh dấu để liệt kê mọi tệp',
  l2Up: '↑ Lên',
  l2Go: 'Đi',
  l2PathPh: 'Đường dẫn thư mục (tương đối với --dir hoặc tuyệt đối), Enter để đi',
  l2ColName: 'Tệp',
  l2ColJaw: 'Hàm',
  l2ColSize: 'Kích thước',
  l2ColState: 'Trạng thái',
  l2Upper: 'Hàm trên',
  l2Lower: 'Hàm dưới',
  l2Exists: '.lobj2 đã tồn tại',
  l2NeedJaw: 'Chọn hàm trên / dưới',
  l2Pending: 'Chờ chuyển',
  l2Converting: 'Đang chuyển…',
  l2Converted: (del) => (del ? '✓ Đã chuyển (đã xóa tệp gốc)' : '✓ Đã chuyển'),
  l2Failed: (m) => `Lỗi: ${m}`,
  l2Empty: 'Thư mục này không có tệp .lobj',
  l2Delete: 'Xóa .lobj gốc sau khi chuyển thành công',
  l2Run: 'Chuyển các tệp đã chọn',
  l2Count: (n, total) => `Đã chọn ${n} / ${total}`,
  l2ConfirmDel: (n) => `Xóa ${n} tệp .lobj gốc sau khi chuyển?`,
  l2Summary: (ok, fail) => `Xong: ${ok} thành công, ${fail} lỗi`,
  l2DelOld: 'Xóa .lobj đã có .lobj2',
  l2DelOldTip: 'Xóa các tệp .lobj trong thư mục này đã có .lobj2 cùng tên (kiểm tra số đỉnh / tam giác trước)',
  l2DelOldConfirm: (n) => `Xóa ${n} tệp .lobj đã có .lobj2?`,
  l2Deleted: '✓ Đã xóa .lobj',
  l2DelSummary: (ok, fail) => `Đã xóa: ${ok} thành công, ${fail} lỗi`,
  l2Recursive: 'Gồm thư mục con',
  l2RecursiveTip: 'Liệt kê cả tệp .lobj trong các thư mục con (không vào tệp .zip)',
  l2Scanning: (n) => `Đang quét… tìm thấy ${n} tệp .lobj`,
  stTitle: 'Thống kê bộ dữ liệu',
  stHint: 'Mỗi thư mục con là một ca. Thống kê hàm trên / dưới, số tệp và các răng FDI có mặt; xong sẽ tự ghi stat.csv vào thư mục này (chỉ khi máy chủ lắng nghe trên localhost).',
  stHelpTip: 'Trang này dùng thế nào?',
  stHelpTitle: 'Hướng dẫn trang Thống kê',
  stHelpBody: `
<h3>Đây là gì</h3>
<p>Thống kê tập dữ liệu: mỗi thư mục con của thư mục tập dữ liệu là một ca; đọc các tệp <code>.lobj2</code> trong đó và hiển thị số ca / phần trăm cho từng mục.</p>
<h3>Thao tác cơ bản</h3>
<ul>
<li>Vào <b>thư mục tập dữ liệu</b> (các thư mục con là các ca) rồi bấm "Thống kê".</li>
<li>Xong sẽ tự ghi <code>stat.csv</code> vào thư mục hiện tại (ghi đè nếu đã có; chỉ localhost). Lần sau mở thư mục sẽ tải thẳng tệp này; bấm "Tạo lại" để tính lại.</li>
<li>"Tải .csv" lưu dữ liệu đang hiển thị về máy của trình duyệt; "Chuyển vị" đổi dọc (điện thoại) / ngang (máy tính).</li>
</ul>
<h3>Các mục trong bảng</h3>
<table>
<tr><th>Mục</th><th>Ý nghĩa</th></tr>
<tr><td>upper / lower</td><td>số ca có hàm trên / dưới và %</td></tr>
<tr><td>upper files / lower files</td><td>số <b>tệp</b> của mỗi hàm (không phải số ca, không có %). Số tệp ≠ số ca vì một ca có thể có nhiều tệp</td></tr>
<tr><td>ortho</td><td>số ca chỉnh nha và %</td></tr>
<tr><td>11–48 …</td><td>số ca có từng răng FDI và %; răng sữa (51–85) có 0 ca thì ẩn</td></tr>
</table>
<h3>Ca segment và ca chỉnh nha</h3>
<ul>
<li><b>Ca segment</b>: hai tệp của một hàm là <code>lower</code> và <code>lower_study</code> (có đế / không đế); đọc tất cả, FDI lấy hợp.</li>
<li><b>Ca chỉnh nha</b>: trong một thư mục có từ 2 tệp không phải study trở lên cho cùng một hàm (vd <code>lower_01</code>, <code>lower_14</code>), hoặc tên tệp có <code>stage</code> / <code>step</code>. Có thể nhổ răng giữa các giai đoạn nên FDI khác nhau; vì vậy <b>chỉ đọc tệp đầu tiên của mỗi hàm</b> (theo thứ tự tên tự nhiên), bỏ qua phần còn lại (ghi trong ghi chú).</li>
</ul>
<h3>Gộp nhiều tập dữ liệu</h3>
<p>Bấm "Thống kê" ở thư mục <i>bên trên</i> các tập dữ liệu sẽ gộp các dòng của <code>stat.csv</code> sẵn có trong từng thư mục con (không tính lại); chỉ thư mục con chưa có mới đọc <code>.lobj2</code>. <code>dataset_name</code> được giữ riêng từng dòng nên có thể gộp từng cấp. <code>stat.csv</code> đã lưu là ảnh chụp tại thời điểm đó; nếu dữ liệu đổi, hãy tạo lại ở tập dữ liệu đó trước.</p>
<h3>Ghi chú</h3>
<p>Tệp không đọc được, tên tệp và nhãn mâu thuẫn về hàm, FDI của study khác tệp gốc, không có <code>.lobj2</code>, tệp bị bỏ qua ở ca chỉnh nha sẽ được liệt kê dưới bảng.</p>
<h3>Các cột CSV</h3>
<p><code>dataset_name</code>, <code>case name</code>, <code>upper</code>, <code>lower</code>, <code>upper_files</code>, <code>lower_files</code>, mọi FDI (0 / 1, gồm răng sữa), <code>remark</code>, <code>ortho</code>.</p>`,
  stName: 'Tên bộ dữ liệu',
  stNameTip: 'Cột đầu của CSV (dataset_name). Mặc định là tên thư mục bỏ tiền tố ACom_; có thể sửa',
  stRun: 'Thống kê',
  stRerun: 'Tạo lại',
  stDownload: '⬇ Tải .csv',
  stDownloadTip: 'Tải dữ liệu đang hiển thị thành stat-{tên bộ dữ liệu}.csv (lưu trên máy của trình duyệt, không ghi vào máy chủ)',
  stRerunTip: 'Thư mục này đã có stat.csv và đang hiển thị nội dung của nó; bấm để tính lại (xong sẽ tự ghi đè stat.csv)',
  stTranspose: '⇄ Chuyển vị',
  stTransposeTip: 'Dọc (điện thoại) / ngang (máy tính)',
  stColItem: 'Mục',
  stColCount: 'Số ca',
  stColPct: '%',
  stRemarks: 'Các ca có ghi chú',
  stLoaded: (n) => `Đã tải stat.csv (${n} ca)`,
  stColCase: 'Ca',
  stColRemark: 'Ghi chú',
  stRunning: (i, n) => `Đang thống kê… ${i} / ${n}`,
  stSummary: (n, u, l, r) => `${n} ca: ${u} có hàm trên, ${l} có hàm dưới, ${r} có ghi chú`,
  stSaved: (p) => `Đã xuất: ${p}`,
  stEmpty: 'Thư mục này không có thư mục con (mỗi thư mục con là một ca)',
  sentenceSep: '. ',
};

export type Lang = 'zh' | 'en' | 'vi';

/** 可選語言：value 與該語言自己的名稱（選單上用原文顯示，不隨介面語言翻譯）。 */
export const LANGS: readonly { code: Lang; name: string; html: string }[] = [
  { code: 'zh', name: '中文', html: 'zh-Hant' },
  { code: 'en', name: 'English', html: 'en' },
  { code: 'vi', name: 'Tiếng Việt', html: 'vi' },
];

const DICTS: Record<Lang, Dict> = { zh, en, vi };
const DEFAULT_LANG: Lang = 'zh';
const KEY = 'lobj-view-lang';

let cur: Lang = DEFAULT_LANG;
try {
  const saved = localStorage.getItem(KEY);
  if (saved && saved in DICTS) cur = saved as Lang;
} catch {
  /* localStorage 不可用就用預設 */
}

export const getLang = (): Lang => cur;
/** 目前語言的字典。 */
export const t = (): Dict => DICTS[cur];

const listeners: (() => void)[] = [];
export const onLangChange = (fn: () => void): void => void listeners.push(fn);

export function setLang(l: Lang): void {
  if (l === cur) return;
  cur = l;
  try {
    localStorage.setItem(KEY, l);
  } catch {
    /* 忽略 */
  }
  applyStatic();
  for (const fn of listeners) fn();
}

const str = (k: string): string | null => {
  const v = (t() as Record<string, unknown>)[k];
  return typeof v === 'string' ? v : null;
};

/** 套用靜態 HTML 上的 data-i18n / data-i18n-title / data-i18n-placeholder。 */
export function applyStatic(root: ParentNode = document): void {
  document.documentElement.lang = LANGS.find((x) => x.code === cur)!.html;
  for (const el of root.querySelectorAll<HTMLElement>('[data-i18n]')) {
    const s = str(el.dataset.i18n!);
    if (s !== null) el.textContent = s;
  }
  for (const el of root.querySelectorAll<HTMLElement>('[data-i18n-title]')) {
    const s = str(el.dataset.i18nTitle!);
    if (s !== null) el.title = s;
  }
  for (const el of root.querySelectorAll<HTMLInputElement>('[data-i18n-placeholder]')) {
    const s = str(el.dataset.i18nPlaceholder!);
    if (s !== null) el.placeholder = s;
  }
}
