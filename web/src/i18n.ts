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
<li>要壓縮成 zip 傳到另一台電腦，或解壓縮收到的 zip。</li>
</ul>
<h3>基本操作</h3>
<ul>
<li>單擊選取資料夾 / zip（Ctrl 加減、Shift 選範圍、Ctrl+A 全選），雙擊進入；「↑ 上一層」或雙擊「..」回上一層。</li>
<li>搬移：Ctrl+X → 進入目的地 → Ctrl+V（Ctrl+C 是複製）；目標就在旁邊時，直接拖到資料夾、「..」或「↑ 上一層」上放開（按住 Ctrl 拖＝複製）。</li>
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
<p>遮蔽 / 還原名稱：用密碼把資料夾名稱編碼（與 no_user_info.py 相容）。拿掉這層：把資料夾裡的東西移到上一層並刪掉空的資料夾。這些整理操作只在伺服器監聽本機位址（或用 --admin）時可用。</p>`,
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
  dsMethodTip: '隨機頂點：從原始頂點抽（受頂點密度影響）。面積+隨機：依三角形面積比例選三角形，在三角形內均勻取點；label 取所在三角形 3 頂點中重心座標最大者',
  dsCount: '點數',
  dsCountTip: (v: number) => `目標點數（此模型頂點 ${v}，超過則全取）`,
  dsSeedTip: '亂數種子：同種子得到同樣的結果',
  dsRun: '採樣',
  dsRunning: '採樣中…',
  dsDone: (n: number, ms: string, mean: string, v: string) => `${n} 點，${ms} ms，最近鄰距 平均 ${mean}、變異數 ${v}`,
  dsFail: (m: string) => `採樣失敗：${m}`,
  labelKinds: (n: number) => `${n} 種label`,
  cardJawTip: '這個檔案是上顎或下顎；「預設」= 依左側 regex 判定',
  jawDefault: '預設',
  jawUpper: 'upper（上）',
  jawLower: 'lower（下）',
  customColor: '自訂',
  customColorTip: '開啟色彩對話框自選顏色',
  hideTip: 'hide：隱藏此物件',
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
  navTip: '切換頁面',
  orgTitle: '整理資料夾',
  orgHint: '壓縮、解壓縮、同步、刪除 zip，以及資料夾的重新命名、拿掉這層、遮蔽名稱。單擊資料夾 / zip 選取，雙擊進入。只在伺服器監聽本機位址時可用。',
  dirOps: '資料夾操作：',
  zipOps: 'zip 操作：',
  selDel: '刪除',
  selDelTip: '刪除所選項目（Delete 鍵）；空資料夾直接刪，不是空的會先問',
  selCount: (n: number) => `已選 ${n} 項`,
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
  orgAllFiles: '所有檔案',
  orgAllFilesTip: '預設只列出支援的類別（.lobj / .lobj2 / .stl / .obj / .ply）；勾選後列出全部檔案',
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
<li>You want to zip a folder for another computer, or unzip one you received.</li>
</ul>
<h3>Basics</h3>
<ul>
<li>Click to select folders / zips (Ctrl toggles, Shift selects a range, Ctrl+A selects all); double-click to enter; "↑ Up" or double-click ".." goes up.</li>
<li>Move: Ctrl+X, go to the destination, Ctrl+V (Ctrl+C copies). For a nearby target, drag onto a folder, ".." or "↑ Up" (hold Ctrl to copy).</li>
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
<p>Mask / unmask names encodes folder names with a password (compatible with no_user_info.py). Flatten moves a folder's contents up one level and removes the empty folder. These operations are only available when the server listens on a local address (or with --admin).</p>`,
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
  dsMethodTip: 'Random vertices: pick original vertices (biased by vertex density). Area + random: pick triangles in proportion to area and a uniform point inside; the label comes from the triangle vertex with the largest barycentric weight',
  dsCount: 'points',
  dsCountTip: (v) => `Target point count (this model has ${v} vertices; all are taken if exceeded)`,
  dsSeedTip: 'Random seed: same seed gives the same result',
  dsRun: 'Sample',
  dsRunning: 'Sampling…',
  dsDone: (n, ms, mean, v) => `${n} points, ${ms} ms, NN distance mean ${mean}, variance ${v}`,
  dsFail: (m) => `Sampling failed: ${m}`,
  labelKinds: (n) => `${n} ${n === 1 ? 'label' : 'labels'}`,
  cardJawTip: 'Is this file the upper or lower jaw? "Default" = by the regex on the left',
  jawDefault: 'Default',
  jawUpper: 'upper',
  jawLower: 'lower',
  customColor: 'Custom',
  customColorTip: 'Pick any color from the color dialog',
  hideTip: 'hide: hide this object',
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
  navTip: 'Switch page',
  orgTitle: 'Organize folders',
  orgHint: 'Zip, unzip, sync, delete zips; rename a folder, remove a level, mask names. Click a folder / zip to select it, double-click to enter. Only available when the server listens on localhost.',
  dirOps: 'Folder actions:',
  zipOps: 'Zip actions:',
  selDel: 'Delete',
  selDelTip: 'Delete the selected items (Delete key); empty folders go right away, non-empty ones ask first',
  selCount: (n) => `${n} selected`,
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
  orgAllFiles: 'All files',
  orgAllFilesTip: 'By default only supported types are listed (.lobj / .lobj2 / .stl / .obj / .ply); check to list every file',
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
<li>Cần nén zip để chuyển sang máy khác, hoặc giải nén zip nhận được.</li>
</ul>
<h3>Thao tác cơ bản</h3>
<ul>
<li>Nhấp để chọn thư mục / zip (Ctrl thêm/bớt, Shift chọn dải, Ctrl+A chọn tất cả); nhấp đúp để vào; "↑ Lên" hoặc nhấp đúp ".." để lên một cấp.</li>
<li>Di chuyển: Ctrl+X, vào nơi đích, Ctrl+V (Ctrl+C là sao chép); nếu đích ở ngay bên cạnh, kéo thả vào thư mục, ".." hoặc "↑ Lên" (giữ Ctrl để sao chép).</li>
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
<p>Che / khôi phục tên: mã hóa tên thư mục bằng mật khẩu (tương thích no_user_info.py). Gỡ một cấp: chuyển nội dung thư mục lên cấp trên và xóa thư mục rỗng. Các thao tác này chỉ dùng được khi máy chủ lắng nghe địa chỉ cục bộ (hoặc có --admin).</p>`,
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
  dsMethodTip: 'Đỉnh ngẫu nhiên: lấy các đỉnh gốc (phụ thuộc mật độ đỉnh). Diện tích + ngẫu nhiên: chọn tam giác theo tỉ lệ diện tích rồi lấy một điểm đều bên trong; label lấy từ đỉnh của tam giác có trọng số tọa độ trọng tâm lớn nhất',
  dsCount: 'số điểm',
  dsCountTip: (v) => `Số điểm mục tiêu (mô hình có ${v} đỉnh; vượt quá thì lấy hết)`,
  dsSeedTip: 'Hạt giống ngẫu nhiên: cùng hạt giống cho cùng kết quả',
  dsRun: 'Lấy mẫu',
  dsRunning: 'Đang lấy mẫu…',
  dsDone: (n, ms, mean, v) => `${n} điểm, ${ms} ms, khoảng cách lân cận gần nhất TB ${mean}, phương sai ${v}`,
  dsFail: (m) => `Lấy mẫu thất bại: ${m}`,
  labelKinds: (n) => `${n} nhãn`,
  cardJawTip: 'Tệp này là hàm trên hay hàm dưới; "Mặc định" = theo regex bên trái',
  jawDefault: 'Mặc định',
  jawUpper: 'upper (trên)',
  jawLower: 'lower (dưới)',
  customColor: 'Tùy chỉnh',
  customColorTip: 'Chọn màu bất kỳ từ hộp thoại màu',
  hideTip: 'hide: ẩn đối tượng này',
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
  navTip: 'Chuyển trang',
  orgTitle: 'Sắp xếp thư mục',
  orgHint: 'Nén, giải nén, đồng bộ, xóa zip; đổi tên thư mục, bỏ một cấp, che tên. Nhấp để chọn thư mục / zip, nhấp đúp để vào. Chỉ dùng được khi máy chủ lắng nghe trên localhost.',
  dirOps: 'Thao tác thư mục:',
  zipOps: 'Thao tác zip:',
  selDel: 'Xóa',
  selDelTip: 'Xóa các mục đã chọn (phím Delete); thư mục trống xóa ngay, thư mục không trống sẽ hỏi trước',
  selCount: (n) => `Đã chọn ${n}`,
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
  orgAllFiles: 'Tất cả tệp',
  orgAllFilesTip: 'Mặc định chỉ liệt kê các loại được hỗ trợ (.lobj / .lobj2 / .stl / .obj / .ply); đánh dấu để liệt kê mọi tệp',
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
