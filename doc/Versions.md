# Versions

版本號規則：第 1 碼為大變動；第 2 碼為小變動，偶數 = 開發中、奇數 = 發佈（例如 1.1.1 發佈，之後小修為 1.1.2；繼續開發為 1.2.x，告一段落發佈 1.3.1）。介面預設只顯示「概要」（x.奇數.1），可切換成顯示全部細節。

### 2.0.5
- 變更: 「姿態正規化」的「?」說明，左右檢查補上修正方式（命令列 `lobj-view swap-lr`），並新增「用顏色目測」：檔案沒有自帶顏色時，預設 label 配色的 2、3 象限（病人左側）是亮色系、1、4 象限（病人右側）是暗色系，正規化後應該 −x 側亮、+x 側暗，反過來就是 label 左右標反（中 / English / Tiếng Việt）
- 工程師筆記: 依 `lobj::colors` 的 Unique 調色盤確認：arch 1–8（2x、3x）明度 0.75，arch 9–16（1x、4x）明度 0.30。訓練原始資料抽查的 .lobj2 都沒有自帶顏色，會用這組配色。tsc、vite build；說明視窗尚未在瀏覽器實際打開看

### 2.0.4
- 新功能: 命令列 `lobj-view swap-lr <poses.csv 或 .lobj2 ...> [--backup <資料夾>] [--dry-run]`：把 .lobj2 的 FDI label 左右對換（1x↔2x、3x↔4x、5x↔6x、7x↔8x，牙齦 / -1 / 其它值不動）。給 `poses.csv` 只換 verdict = swap 的檔，動手前重新檢查（已是 ok 就跳過，重跑不會換回去），預設備份到 `<資料夾名>_lr_backup`
- 工程師筆記: `src/swap_lr.rs`，先用 `lobj::format::read_from_bytes` 驗證，再只改 label 那段 bytes，寫暫存檔後改名。實跑 /home/shared/訓練原始資料：741 檔全部對換（原檔備份在 /home/shared/訓練原始資料_lr_backup，對換前的 csv 存成 poses.before-swap.csv），重跑 `pose-dir` 3532 檔全部 ok（swap / check / error 皆 0）；抽查 120984_upper_01 只有 label 區段改變（11→21…）；再跑一次 `swap-lr poses.csv` 為 0 個。cargo test 38

### 2.0.3
- 新功能: 命令列 `lobj-view pose-dir <資料夾> [--whole-mesh]`：對所有 .lobj2 批次做姿態正規化，輸出 `<資料夾>/poses.csv`（jaw、牙數、label 左右檢查 `lr_deg` 與判定 ok / swap / check / no-lr / error、U 形擬合殘差比與警告、平面度、標準座標系的原點與 x / y / z 三軸），終端機列出「第一層資料夾 × 上下顎」的判定統計
- 工程師筆記: `src/pose_dir.rs`，多執行緒（最多 16），與檢視頁共用 `pose::normalize`。實跑 /home/shared/訓練原始資料 3532 檔 2.8 秒（release）：Teeth3DS 上下顎 1800 全 ok；ACom 上顎 217 全 swap、下顎全 ok；兩批 BCom 上顎 514 全 swap，下顎另有 10 個 swap（c4awuv274hejyzfhdwnssmki 的 lower_01–08、120188 的 lower_16 / 28，同病例 lower_22 為 ok）；check 0、error 0；fit_warn 9 個（判定仍正確）。ok / swap 兩群與 0° / 180° 的偏差中位數約 2°、最大約 28°

### 2.0.2
- 變更: 姿態正規化改為解剖方向：z = 病人頭頂（下顎牙尖朝 +z、上顎牙尖朝 −z，同一人上下顎正規化後像咬合時上下相對）、y = 朝前、x = y × z = 病人右側。2.0.1 把上顎翻成牙尖朝上、又用 label 左右牙對定方向，遇到 label 左右與幾何相反的資料（例如 240703_241018_229_BCom/120984 的上顎）會前後顛倒
- 變更: 演算法改用使用者以前的流程：面積加權 PCA（最短軸 = 咬合面法向）→ 面積加權法向量總和決定牙尖方向（封閉模型總和接近 0 時改用頂點法向量直接加總）→ 咬合平面上二次曲線擬合 U 形決定前後 → 依上 / 下顎決定 z。不再需要 label 才能算
- 新功能: 「只用牙齒（需要 label）」勾選（預設開）；取消 = 用全部網格，可比較。沒有牙齒 label 的檔（.stl / .ply / .obj）也能正規化，上下顎依卡片 jaw / 檔名 regex
- 新功能: 結果顯示 U 形擬合殘差比（> 0.7 警告前後不確定）與 label 左右檢查（> 90° 警告幾何與 label 左右相反）
- 工程師筆記: 面積加權 PCA 取代以前「先簡化成約 2000 頂點」的用意（不受網格疏密影響）。抽樣實測：120984 上下顎 6 檔旋轉皆接近單位矩陣（資料原本就是解剖方向），只用牙齒與全部網格差 < 4°；Teeth3DS 8 檔左右檢查 1–4°；ACom、BCom 的上顎左右檢查全部約 168–179°（下顎正常），代表這兩批上顎的 label 左右與幾何相反（label 1x / 2x 標反，或模型是鏡像），待使用者確認。cargo test（合成上 / 下顎 × 有無 label、全網格與只用牙齒一致、特徵分解、錯誤輸入）、tsc、vite build、curl；尚未在瀏覽器實測

### 2.0.1
- 新功能: 檢視頁右側面板（作用中物件）新增「姿態正規化」試作：用 FDI label 算出標準座標系，產生一個轉到標準姿態的新物件（原物件不變、不寫檔）。z = 咬合面法向朝牙尖（上、下顎同一套，上顎正規化後也牙尖朝上）、y = 朝前、x = y × z（不鏡射：下顎 +x 為病人右側、上顎 +x 為病人左側）、原點 = 各牙重心平均。結果顯示牙數、左右牙對數、平面度、RMS 與前後檢查角；標題旁有「?」說明（中 / English / Tiếng Việt）
- 工程師筆記: 後端 `src/pose.rs`，`POST /api/pose`（限制同 `/api/downsample`）回傳 column-major 4×4 矩陣，前端複製來源網格套上矩陣。咬合平面 = 各牙重心的 PCA（3×3 Jacobi），不用全部頂點；z 正負號：牙齒頂點平均在牙齦（label 0）平均的 +z 側，沒有牙齦時用牙齒三角形面積加權法向量。x 用「左右牙對（同牙號兩側都有）左 − 右 的單位向量和」，不用「前牙 − 後牙」：case-test 的 upper_00OMSZGW_ 缺 26、27，前後法會偏 25–39°，牙對法讓上下顎 y 軸一致。「前牙 − 後牙」改當檢查值（> 90° 警告）；沒有左右牙對時才拿來當 y。cargo test（合成牙弓上 / 下顎、不對稱缺牙、特徵分解、錯誤輸入）、tsc、vite build、curl 實測 case-test 上 / 下顎；尚未在瀏覽器實測畫面

### 1.31.1
統整 1.30.1 ～ 1.30.7 的開發版，細節請看下方各舊版本。
- 新功能: downsample 新增方法「面積+隨機」、「頂點 FPS」、「面積+FPS」、「面積+Yuksel」（Poisson-disk / blue noise），面積類方法有「過採樣」參數；label / 顏色取所在三角形重心座標最大的頂點（1.30.1 ～ 1.30.3）
- 新功能: FPS / Yuksel 類方法新增「法向角」參數（預設 90°，0 = 不使用），避免牙縫兩側、咬合面等靠很近但面對面的曲面互相擠掉採樣點（1.30.4）
- 新功能: downsample 區塊新增「下載 CSV」與「清空結果」；第一個模型載入完成就顯示 downsample 區塊（1.30.5）
- 新功能: downsample 標題與「方法」旁、curv 旁新增紫色「?」說明（各方法適用情境與來源論文、曲率公式與用法；中 / English / Tiếng Việt）（1.30.6、1.30.7）
- 修正: 在 Linux 上，zip 內路徑接 `..` 會顯示「找不到路徑」（1.30.3）
- 工程師筆記: 由 1.30.* 統整而來，本版本身沒有程式碼變動，只調整版本號與版本紀錄；各項實測狀況見各舊版本（多項尚未在瀏覽器實測）

### 1.30.7
- 新功能: 右側設定的 curv 旁新增紫色「?」說明：曲率公式 κ = (Δn·e)/|e|² 與意義（1/mm、曲率半徑）、來源（AppLabelTooth Python 版；Rusinkiewicz 2004、Taubin 1995、Meyer et al. 2003）、凸凹 / max / min 三種模式、平滑、截斷百分位與看圖建議（中 / English / Tiếng Việt）
- 工程師筆記: 共用 downsample 的 `helpBtn` / `#help-dlg`，CSS class 改名為通用的 `.mini-help`；內容濃縮自 doc/curvature.md。tsc、vite build 通過；尚未在瀏覽器實測 #curvature

### 1.30.6
- 新功能: downsample 標題旁新增紫色「?」說明：各方法適用的情境（對照組、資料增強、對齊 PointNet++、一般推薦、最佳 blue noise）、參數怎麼設、結果怎麼看（CV = √變異數 ÷ 平均）與實測比較表
- 新功能: 「方法」選單旁新增「?」，介紹目前所選演算法：來源論文與年代（Osada 2002、Eldar 1997 / PointNet++ 2017、Yuksel 2015 等）、原理、什麼時候用、怎麼設參數、缺點（中 / English / Tiếng Việt）
- 工程師筆記: main.ts 動態建立 `#help-dlg`（共用 help.css），切換語言時重新填入；i18n `dsHelp*`、`dsAlgo[method]`。tsc、vite build 通過；尚未在瀏覽器實測 #downsample

### 1.30.5
- 新功能: downsample 區塊新增「下載 CSV」（下載病例資料夾上一層的 downsamples.csv）與「清空結果」（確認後刪除該 CSV，下次採樣重新建立表頭）按鈕
- 修正: 第一個模型載入完成時（等同被選為作用中物件），右側面板沒有出現 downsample 區塊，要再點一次檔名才會出現；現在載入完成就會顯示
- 工程師筆記: `POST /api/downsample/csv`（下載，沒有則 404）、`DELETE /api/downsample/csv`（刪檔，回 `{cleared, csv}`），限制同 `/api/downsample`；前端在作用中物件載入完成後改為 `renderPanel()`（詳細區塊是載入前建立的）。cargo test、tsc、vite build、curl 實測（下載 / 清空 / 再清空 / 缺標頭 403 / 越界路徑）；尚未在瀏覽器實測 #downsample

### 1.30.4
- 新功能: downsample 的「頂點 FPS」「面積+FPS」「面積+Yuksel」新增「法向角」參數（預設 90°，0 = 不使用）：兩點法向量夾角 ≥ 此角度時互不排擠，避免牙縫兩側、咬合面等靠很近但面對面的曲面互相擠掉採樣點；CSV 記 `normal=`
- 工程師筆記: `Gate`（頂點 FPS 用頂點法向量，面積類用所在三角形法向量）；FPS 不互相縮短距離、Yuksel 權重為 0。修正 FPS 的堆一開始要放入所有點（∞），否則與已選點都不相容的點永遠選不到。實測（上 / 下顎、1 萬點、×10；用 20 萬參考點量「到同側最近採樣點」距離）：p99.9 由 0.84–0.94 降到 0.57–0.62（2048 點：1.95–2.70 → 1.27–1.41），平均不變；但 3D 最近鄰 CV 由約 0.11 升到 0.17–0.21（牙縫兩側點靠得近、薄邊兩側各自採樣，屬預期），CSV 的 nn_var 開啟法向條件後不宜直接與關閉時比較。尚未在瀏覽器實測 #downsample

### 1.30.3
- 新功能: downsample 新增方法「面積+Yuksel」：先面積加權過採樣「點數 × 過採樣」個點，再用 Yuksel 2015 加權樣本淘汰（Poisson-disk / blue noise）留下精確的點數；label 規則同面積+隨機；共用「過採樣」參數
- 工程師筆記: `yuksel_eliminate`：r_max = sqrt(A / (2√3·N))（A = mesh 總面積），w = (1 - d̂/2r_max)^8，weight limiting（r_min = r_max·(1-(N/M)^1.5)·0.65）；索引式最大堆（decrease-key，比 lazy BinaryHeap 快約 3 倍），點先依格子重排；FPS 改用共用的 `Grid`（結果仍與樸素 FPS 相同）。curl 實測 18 萬頂點下顎 1 萬點（nn CV / 耗時）：×5 0.112 / 62 ms、×10 0.113 / 171 ms、×20 0.124 / 548 ms（成本約 ∝ 過採樣²）；同條件面積+FPS ×10 為 0.108 / 92 ms。尚未在瀏覽器實測 #downsample
- 修正: 在 Linux 上，zip 內路徑接 `..`（例如 `pack.zip/m/..`）會顯示「找不到路徑」：`resolve_ex` 照原樣 canonicalize 失敗時（Linux 對「檔案/..」回 ENOTDIR），改再試化簡過 `..` 的路徑（仍限 `--dir` 內）；`zip_as_folder` 測試恢復通過

### 1.30.2
- 新功能: downsample 新增方法「頂點 FPS」（在原始頂點上做最遠點採樣，seed 決定起點）與「面積+FPS」（先面積加權過採樣「點數 × 過採樣」個點，再 FPS 縮減；label 規則同面積+隨機）；選「面積+FPS」時多一個「過採樣」參數（1–100，預設 10），CSV 的 param2 記 `oversample=`
- 工程師筆記: `fps()` 用均勻格子 + 最大堆（lazy deletion），每選一點只更新半徑 D（當下最大距離）內的點，結果與樸素 O(n·k) FPS 完全相同（有測試對照）。curl 實測 18 萬頂點下顎 1 萬點（nn 變異係數 CV）：隨機頂點 0.601、面積+隨機 0.519、頂點 FPS 0.104（162 ms）、面積+FPS ×5 0.122（48 ms）、×10 0.108（89 ms）、×20 0.099（193 ms）；尚未在瀏覽器實測 #downsample

### 1.30.1
- 新功能: downsample 新增方法「面積+隨機」：依三角形面積比例選三角形、在三角形內均勻取點（Osada 2002），不受原始頂點密度影響；label / 顏色取所在三角形 3 頂點中重心座標最大者（不做空間最近鄰，避免相鄰但不相連的牙互相誤判）
- 工程師筆記: `Method::AreaRandom`，`run` 改回傳 `Samples { indices, points?, faces? }`；API 有 `points` 時前端用它當座標、`indices` 取顏色 / label。cargo test、tsc、vite build、curl 實測（18 萬頂點下顎 1 萬點：隨機頂點 nn_var 0.0369 → 面積+隨機 0.0297）；尚未在瀏覽器實測 #downsample

### 1.29.1
統整 1.28.1 ～ 1.28.5 的開發版，細節請看下方各舊版本。
- 新功能: 資料集統計（`/stat`）能辨識「矯正 case」（每個顎只讀第一個檔），統計表與 `stat.csv` 多 `ortho`；新增上 / 下顎「檔案數」（`upper_files` / `lower_files`），乳牙 FDI 病例數為 0 時不顯示（1.28.1、1.28.2）
- 新功能: 在資料集上一層按「統計」會併入各子資料夾已有的 `stat.csv`，可逐層彙整；`dataset_name` 每列各自保留；統計完自動輸出 `stat.csv`，移除「輸出 stat.csv」按鈕（1.28.1、1.28.3）
- 新功能: 統計頁標題旁新增紫色「?」說明視窗（中 / English / Tiếng Việt）（1.28.4）
- 新功能: 檢視頁右側面板新增「downsample」採樣試作（隨機頂點），產生點雲物件並附加到病例資料夾上一層的 `downsamples.csv`（1.28.5）
- 工程師筆記: 由 1.28.* 統整而來，本版本身沒有程式碼變動，只調整版本號與版本紀錄；各項實測狀況見各舊版本

### 1.28.5
- 新功能: 檢視頁右側面板（作用中物件）新增「downsample」採樣試作：方法（目前「隨機頂點」）、點數、seed；按「採樣」產生新的點雲物件（點保留原頂點的顏色與 label，可 h / s、調 alpha / color），作用中物件維持不變
- 新功能: 每次採樣附加一列到病例資料夾上一層的 `downsamples.csv`（沒有就建立）：case、filename、vertices、triangles、target_points、time_ms、nn_mean、nn_var（最近鄰距平均 / 變異數）、method、param1–3
- 工程師筆記: 後端新模組 `src/downsample.rs`，`POST /api/downsample`（只限本機或 `--admin`，需 `X-Lobj-Requested`）回傳頂點索引與統計；最近鄰用均勻格子。前端點雲以 InstancedMesh 八面體繪製（WebGPU 的 point 只有 1px），`applyProps` 對 InstancedMesh 只套 alpha / color。使用者在瀏覽器實測 OK #downsample

### 1.28.4
- 新功能: 統計頁標題旁新增紫色「?」說明按鈕，說明視窗（中 / English / Tiếng Việt）介紹操作、表格各項目（含檔案數 ≠ 病例數）、segment 與矯正 case 的判斷、彙整多個資料集、備註與 CSV 欄位
- 優化: 統計頁副標與「重新產生」提示改為符合「統計完自動輸出」的說明
- 工程師筆記: 說明視窗與 `?` 按鈕的 CSS 從 `organize.css` 抽成共用的 `help.css`（整理頁、統計頁都引用）；`stat.html` 加 `<dialog id="help-dlg">`，i18n 新增 `stHelpTip` / `stHelpTitle` / `stHelpBody`。使用者在瀏覽器實測 OK #stat-help

### 1.28.3
- 新功能: 在「資料集的上一層」資料夾按「統計」，會把底下各子資料夾已有的 `stat.csv` 併起來呈現（不重算、不再顯示「沒有 .lobj2」）；子資料夾沒有 `stat.csv` 的仍照原本方式統計。併好的結果自動存成該資料夾的 `stat.csv`，所以可以一層層往上彙整
- 優化: `stat.csv` 的 `dataset_name` 改為每列各自保留（彙整時沿用各資料集自己的名稱，舊 CSV 沒這欄就用子資料夾名）；重新載入時各列名稱都相同才填入名稱輸入框
- 優化: 移除「輸出 stat.csv」按鈕（統計完已自動輸出）
- 工程師筆記: 純前端變動（`stat.ts`）：`CaseRow` 多 `ds`，`run` 對每個子資料夾先呼叫 `loadCsv`（`/api/stat-csv`）。使用者在瀏覽器實測 OK #stat-merge

### 1.28.2
- 新功能: 資料集統計新增「檔案數」：`upper files`、`lower files`（檔案數，不是病例數，沒有 %），統計表放在 `lower` 之後；`stat.csv` 在 `upper`、`lower` 兩欄後多 `upper_files`、`lower_files` 兩欄（每個病例的檔案數）。檔案數包含 `_study` 檔與矯正 case 被略過的檔
- 優化: 統計表的乳牙 FDI（`[5-8][1-8]`）病例數為 0 就不顯示；`stat.csv` 仍保留全部 FDI 欄。舊的 `stat.csv` 沒有檔案數欄，載入時顯示 0，需「重新產生」
- 工程師筆記: `CaseStat` 多 `upper_files` / `lower_files`（以檔名判斷顎，檔名看不出來且有讀取時改看 label），`/api/stat-case` 回應多 `upper_files`、`lower_files`。使用者在瀏覽器實測 OK #stat-files

### 1.28.1
- 新功能: 資料集統計（`/stat`）能辨識「矯正 case」：同資料夾同一個顎有 2 個以上非 study 檔（如 `lower_01`、`lower_14`），或檔名含 `stage` / `step`。矯正 case 每個顎只讀第一個檔（自然排序），其餘略過，不再因拔牙造成各階段 FDI 不同而誤報；`lower` + `lower_study`（有底 / 沒底）仍視為一般 segment case，全部讀取
- 新功能: 統計表新增 `ortho` 項目（矯正 case 的病例數與 %），`stat.csv` 最後多一欄 `ortho`（1 / 0）；舊的 `stat.csv` 沒有這欄，載入時視為非矯正，需「重新產生」
- 優化: 按「統計」完成後自動輸出 `stat.csv` 到目前資料夾（已存在就覆蓋）；遠端無寫檔權限時略過，仍可「下載 .csv」；「輸出 stat.csv」按鈕保留
- 工程師筆記: `dataset_stat.rs` 新增 `select_files`（判斷矯正並挑檔）與 `natural_cmp`（自然排序），`CaseStat` 多 `ortho`，`/api/stat-case` 回應多 `ortho`，remark 會寫「矯正 case：每個顎只讀第一個檔，略過 N 個」。檔名無法判斷上下顎的檔照常讀取。「只看第一顆牙」解讀為每顎第一個檔。新增 4 個單元測試；使用者在瀏覽器實測 OK #stat-ortho

### 1.27.1
統整 1.26.1 ～ 1.26.3 的開發版，細節請看下方各舊版本。
- 優化: 處理檔名、處理資料夾名、重新命名資料夾、遮蔽 / 還原名稱時保持原有的修改時間（lastwritetime），改名不算內容變動（1.26.1）
- 優化: 「解壓縮」會還原 zip 裡記的修改時間；「壓縮資料夾」也會把檔案 / 資料夾的修改時間寫進 zip（1.26.1）
- 新功能: 檢視頁與整理頁的檔案清單可依「名稱 / 修改日期」排序，↑ / ↓ 切換漸增 / 漸減，設定記在瀏覽器（1.26.2）
- 新功能: 整理頁「資料夾操作」新增「校正日期」：依裡面內容從最裡層起重新計算資料夾修改日期，可選「最後的日期」或「最早的日期」（1.26.3）
- 工程師筆記: 由 1.26.* 統整而來，本版本身沒有程式碼變動，只調整版本號與版本紀錄；各項在瀏覽器 / Windows 的實測狀況見各舊版本

### 1.26.3
- 新功能: 整理頁「資料夾操作」新增「校正日期」：把所選資料夾與底下所有子資料夾的修改日期，依裡面內容重新計算，從最裡層開始。旁邊的下拉選單選模式：「最後的日期」（預設，資料夾日期＝裡面最晚的修改日期）或「最早的日期」；按下前會先確認
- 工程師筆記: 新增 `POST /api/dir-times`（`{path, mode: "latest"|"earliest", dry_run?}`，回 `{folders}`；與重新命名同一套限制：需 `--admin` 或本機、不能是根資料夾 / 其上層）。`zipsync.rs` 的 `fix_dir_times` 遞迴：子資料夾先算，結果再參與上一層；符號連結略過；沒有任何檔案的資料夾（含只有空資料夾）不動也不參與上層。新增 `set_dir_mtime`（Windows 以 FILE_FLAG_BACKUP_SEMANTICS 開資料夾；`restore_dir_times` 一併改用）。Linux 以 curl 驗證 latest / earliest 的結果；尚未在瀏覽器實測、Windows 未測 #dir-times

### 1.26.2
- 新功能: 檢視頁與整理頁的檔案清單可切換排序：「名稱 / 修改日期」下拉選單，加上 ↑ / ↓ 按鈕切換漸增 / 漸減（資料夾與 zip 仍排在檔案前面，各自排序；日期相同時依名稱）。設定記在瀏覽器（兩頁共用），預設名稱漸增（與以前相同）
- 工程師筆記: `/api/lobj` 回應多了 `mtimes`（項目名稱 → 最後修改時間，Unix 毫秒，資料夾 / zip / 檔案都有）；排序在前端 `sort.ts` 的 `sortListing`，變更時重新瀏覽目前資料夾（整理頁會清掉選取）。zip 內（快取解壓）的檔案時間是解壓當下，依日期排序沒有意義。以 curl 確認 `mtimes`、`tsc` / `vite build` 通過；尚未在瀏覽器實測 #sort-order

### 1.26.1
- 優化: 處理檔名、處理資料夾名（以及重新命名資料夾、遮蔽 / 還原名稱）時保持原有的修改時間（lastwritetime）：只有內容有變才該更新時間，改名不算
- 優化: 「解壓縮」會還原 zip 裡記的修改時間（檔案與資料夾）；「壓縮資料夾」也改為把檔案 / 資料夾的修改時間寫進 zip（之前一律寫成 1980-01-01，等於沒記）
- 工程師筆記: 壓縮同時寫 DOS 時間（本機時區；取不到就用 UTC）與 Extended Timestamp 0x5455（UTC 秒數，解壓時優先使用）；解壓時 DOS 時間若是 1980-01-01 00:00:00（舊版壓縮出來的 zip）視為沒記，維持解壓當下的時間。資料夾時間等全部寫完後由深到淺才設。`time` crate 加上 `local-offset`。Linux 實測壓縮→解壓時間完全一致
- 工程師筆記: 檔案 rename 後自己的 mtime 本來就不變，但所在資料夾的 mtime 會被系統更新（資料夾改名則連上一層也會）。`zipsync.rs` 新增 `snapshot_dir_times` / `restore_dir_times`：改名前記下受影響資料夾（所在資料夾、被改名的資料夾、所選資料夾）的 mtime，改完以 `File::set_modified` 還原；被改名資料夾的原路徑會換算成新路徑。套用在 `file_rule`、`dir_mask`、`dir_rename`。剪下貼上 / 拖放搬移、新增資料夾因為內容真的有變，不還原。以 curl 在 Linux 實測（檔名、資料夾名、重新命名後所有資料夾時間不變）；Windows 上對資料夾 `File::open` 可能無法設時間，失敗時會略過，尚未實測

### 1.25.1
統整 1.24.1 ～ 1.24.6 的開發版，細節請看下方各舊版本。
- 新功能: 整理頁最上方新增「新增資料夾」：在目前資料夾底下建立子資料夾（1.24.4）
- 新功能: 整理頁可用滑鼠拖放移動：選好資料夾 / zip（可複選）拖到旁邊的資料夾、清單最上方的「..」或「↑ 上一層」＝移動，按住 Ctrl 拖＝複製（1.24.5）
- 新功能: 整理頁標題列尾巴新增紫色「?」說明視窗：這一頁的用途、基本操作，以及處理檔名 / 資料夾名的規則與 regex capture（`$1`、`${1}`、`$$`）範例（1.24.6）
- 優化: 「處理檔名」/「處理資料夾名」按「執行」後對話框不再自動關閉，可接著換規則再執行，作用資料夾在開啟時固定；「取消」改名「關閉」（1.24.1）
- 優化: 切換分頁（檢視 / 整理 / 轉 lobj2 / 統計）時沿用目前所在的資料夾（1.24.3）
- 優化: 檢視頁左上角的 4 個分頁獨立成第 1 列；拿掉狀態列的「server: ok」（1.24.2）
- 工程師筆記: 由 1.24.* 統整而來，本版本身沒有程式碼變動，只調整版本號與版本紀錄；各項在瀏覽器的實測狀況見各舊版本 #versioning

### 1.24.6
- 新功能: 整理頁標題列尾巴新增紫色（Apple purple）的「?」按鈕，點開說明視窗：這一頁是什麼、什麼時候用、基本操作（選取 / 搬移 / 拖放 / 刪除）、處理檔名 / 資料夾名的規則怎麼用，以及用括號 capture（`$1`、`${1}`、`$$`）的範例表
- 工程師筆記: 說明內容是 `i18n.ts` 的 `orgHelpBody`（寫死的 HTML 字串，中 / 英 / 越；切換語言時重填），`organize.ts` 以 `<dialog id="help-dlg">` 顯示，點灰幕或 ✕ 關閉；樣式 `.intro-help` 參考 bible.fhl.net/NUI 的 `intro-help`。字串裡的 regex 反斜線在 template literal 要寫 `\\d`。使用者已在瀏覽器實測 #org-help

### 1.24.5
- 新功能: 整理頁可用滑鼠拖放移動：選好資料夾 / zip（單個或複選）後，拖到旁邊的資料夾上放開＝移動；也可拖到清單最上方新增的「..」或「↑ 上一層」按鈕＝移到上一層。按住 Ctrl 拖＝複製。拖的是沒選取的項目時，就只拖那一個
- 優化: 清單最上方（在有上一層時）多一列「..」，雙擊可回上一層
- 工程師筆記: 前端 `organize.ts` 的 `makeDropTarget` / `dropTo`，沿用 `POST /api/entries-paste`（與 Ctrl+X / V 同一個後端，名稱衝突、搬進自己裡面等檢查一樣）；zip 與選取項目本身 / 子孫不能當目標。使用者已在瀏覽器實測 #drag-move

### 1.24.4
- 新功能: 整理頁最上方新增「新增資料夾」按鈕：在目前所在的資料夾底下建立子資料夾（跳出視窗輸入名稱；同名已存在或名稱不合法會顯示錯誤；在 zip 內不可用）
- 工程師筆記: 新增 `POST /api/dir-create`（`{path, name}`，與重新命名同一套名稱檢查與 `--admin` 限制，用 `any_dir` 所以可在根資料夾底下建立）。以 curl 測過新增 / 同名 409 / 非法名稱 400；使用者已在瀏覽器實測按鈕與對話框 #dir-new

### 1.24.3
- 優化: 切換分頁（檢視 / 整理 / 轉 lobj2 / 統計）時，沿用目前所在的資料夾，不再每次回到根資料夾
- 工程師筆記: `picker.ts` 的 `recordRecent()`（四頁每次瀏覽成功都會呼叫）同時把路徑存進 sessionStorage（`lobj-view-cur-dir`，每個瀏覽器分頁各自一份），新增 `currentDir()`；各頁初次瀏覽改用它（統計 / 轉 lobj2 的 `?path=` 仍優先；檢視頁若是 `lobj-view <檔案>` 指定開檔則以指定的為準）。使用者已在瀏覽器實測 #cur-dir-sync

### 1.24.2
- 優化: 檢視頁左上角的 4 個分頁（檢視 / 整理 / 轉 lobj2 / 統計）獨立成第 1 列，「lobj-view @ccu-cadcam、版本、檢查更新、lang、renderer」移到第 2 列
- 優化: 拿掉狀態列的「server: ok」（連不上時整個頁面本來就載不進來，這個欄位沒有資訊量）
- 工程師筆記: `index.html` 以 `#status1` 包住第 2 列；`main.ts` 移除 `/api/health` 的前端呼叫與 `healthErr`（i18n 三語字串一併刪除），後端 `/api/health` 路由保留。使用者已在瀏覽器實測版面 #status-rows

### 1.24.1
- 優化: 整理頁「處理檔名」/「處理資料夾名」按「執行」後對話框不再自動關閉，可對同一組設定接著換規則再執行；原本的「取消」改名為「關閉」
- 修正: 對話框作用的資料夾在開啟時就固定（原本執行後清單重新整理會清掉選取，下一次執行退回目前瀏覽的資料夾）；執行後同時清掉舊的預覽
- 工程師筆記: `organize.ts` 的 rule-form submit 加 `preventDefault()`（`method="dialog"` 會自動關閉）；新增 `ruleDir` 於 `openRule()` 記住對象；新增 i18n 字串 `closeBtn`（中 / 英 / 越）。使用者已在瀏覽器實測 #dialog-keep-open

### 1.23.2
- 修正: 整理頁按「處理檔名」/「處理資料夾名」時，不再把工具列的「層」重設為 1（原本會被上次儲存的層數或預設 1 覆蓋，設成 2、3 也一樣）
- 工程師筆記: 只改前端 `organize.ts` 的 `openRule()`，拿掉對 `file-depth` 的預填；規則本身仍由編輯器預填上次的內容。瀏覽器內尚未實測 #depth-reset

### 1.23.1
統整 1.22.1 ～ 1.22.3 的開發版，細節請看下方各舊版本。
- 新功能: 整理頁可複選資料夾與 zip（Ctrl＋單擊加減、Shift＋單擊選範圍、Ctrl+A 全選），並用 Ctrl+X 剪下 / Ctrl+C 複製、Ctrl+V 貼到目前資料夾；搬移不改變檔案屬性（同磁碟 rename，跨磁碟複製並保留修改時間後刪除來源）（1.22.1）
- 新功能: 整理頁可刪除所選的資料夾 / zip（按「刪除」或 Delete 鍵）：空資料夾直接刪，非空資料夾先確認才連同內容刪除；不能刪根資料夾或它的上層（1.22.2）
- 優化: 「刪除」移到「資料夾操作：」那一列，zip 與資料夾操作列加上標籤；複選資料夾時只剩「刪除」（1.22.3）
- 工程師筆記: 由 1.22.* 統整而來，本版本身沒有程式碼變動，只調整版本號與版本紀錄。尚未在瀏覽器實測的項目：1.22.1 多選與快捷鍵、1.22.2 刪除按鈕 / Delete 鍵 / 確認視窗、1.22.3 #ops-rows（見各舊版本的 #tag）#versioning

### 1.22.3
- 優化: 整理頁的「刪除」從獨立一列移到「資料夾操作：」那一列（與重新命名、拿掉這層、遮蔽名稱同列）；zip 那一列加上「zip 操作：」標籤，資料夾那一列加上「資料夾操作：」標籤。複選資料夾時，資料夾操作列只剩「刪除」（顯示已選幾項），改名、拿掉這層、遮蔽 / 還原只在單選時出現；Delete 鍵仍可用
- 工程師筆記: 只改前端（`organize.html` / `organize.ts` 的 `applySel` / `organize.css`），後端不變；瀏覽器內尚未實測 #ops-rows

### 1.22.2
- 新功能: 整理頁可刪除所選的資料夾 / zip（複選也可以）：選取後按「刪除」或 Delete 鍵。空資料夾直接刪（剪下搬完後留下的空資料夾）；有不是空的資料夾時，先列出名稱問一次，同意才連同內容全部刪除。不能刪根資料夾或它的上層
- 工程師筆記: 新增 `POST /api/entries-delete`（`{ paths, recursive? }`；預設只用 `remove_dir`，整批先檢查，有非空資料夾就整批不動並回 409 `{ not_empty: [...] }`，前端確認後帶 `recursive: true` 重送；不跟著符號連結）。curl 實測：空資料夾刪除、非空 409、遞迴刪除、刪根 400 皆正確；瀏覽器內的按鈕、Delete 鍵與確認視窗尚未實測 #delete

### 1.22.1
- 新功能: 整理頁可複選資料夾與 zip（Ctrl＋單擊加減、Shift＋單擊選範圍、Ctrl+A 全選），並像檔案總管一樣用 Ctrl+X 剪下 / Ctrl+C 複製、到目的資料夾按 Ctrl+V 貼上（貼到目前所在的資料夾）。剪下的項目變淡，只能貼一次；複製可重複貼。輸入框與對話框內不攔截快捷鍵
- 新功能: 搬移不改變檔案屬性：同一個磁碟用 rename（內容與時間不動）；跨磁碟改成複製（保留檔案與資料夾的修改時間、權限）後刪除來源，複製失敗會清掉半成品並保留來源。複製也保留修改時間
- 工程師筆記: 新增 `POST /api/entries-paste`（`{ paths, dest, mode: "move" | "copy" }`，`zipsync.rs` 的 `entries_paste` / `move_entry` / `copy_tree`）；先整批檢查（不在 zip 內、非根資料夾或其上層、不放進自己裡面、同名 409），有問題整批不動；與其他管理操作同樣受 `--admin` / 本機限制。前端選取改成 Set（`selSet`），單選時才顯示單項操作列。用 curl 實測：搬移、複製、日期保留、同名 409、放進自己 400、`/tmp` → `/home` 跨磁碟搬移皆正確；瀏覽器內的多選與快捷鍵尚未實測；跨磁碟沒有進度條，多項目執行到一半失敗時前面已搬的不還原；擁有者等屬性跨磁碟不保證保留 #paste

### 1.21.1
統整 1.20.1 ～ 1.20.12 的開發版，細節請看下方各舊版本。
- 新功能: `--admin`：監聽 `0.0.0.0` 時，網頁也能做自動更新、壓縮 / 解壓縮、同步、刪除、轉 .lobj2、輸出 stat.csv 等管理操作（1.20.1）；副檔名關聯仍只限本機
- 新功能: 整理頁 `/organize`：壓縮、解壓縮、同步、刪除 zip、重新命名、拿掉這層、遮蔽 / 還原名稱都放在這一頁；各頁最上方有切換列（檢視 / 整理 / 轉 lobj2 / 統計）（1.20.2 ～ 1.20.6）
- 新功能: 「拿掉這層」可指定層數，執行前先列出預覽與衝突（1.20.4、1.20.5）
- 新功能: 「遮蔽名稱 / 還原名稱」：病患資料夾名稱以密碼遮蔽，與 no_user_info.py 相容（1.20.4）
- 新功能: 「處理檔名」與「處理資料夾名」：regex 規則（取代 / 保留、可命名儲存、預覽、不分大小寫、預覽有顏色），可指定層數，並記住上次的規則（1.20.7 ～ 1.20.12）
- 工程師筆記: 由 1.20.* 統整而來，本版本身沒有程式碼變動，只調整版本號與版本紀錄。尚未在瀏覽器實測的項目：1.20.2 解壓縮按鈕、1.20.6 整理頁各按鈕、1.20.7 / 1.20.8 / 1.20.9 的對話框、1.20.11 預覽顏色、1.20.12 資料夾名處理（見各舊版本的 #tag）；既有測試 `zip_as_folder` 失敗，1.20.6 已記載，與本次無關 #versioning

### 1.20.12
- 新功能: 新增「處理資料夾名」：用同一套 regex 規則（取代 / 保留、命名儲存、預覽）處理子資料夾的名稱，不需要密碼。資料夾名稱整個都算主檔名（名稱裡的 `.` 不當副檔名）。「層」：1＝直接的子資料夾、2＝再下一層…、0＝底下所有資料夾。檔名與資料夾名稱各自記住上次的規則與層數
- 工程師筆記: `POST /api/file-rule` 新增 `target: "dirs"`（預設 `files`）；資料夾由深到淺改名；根資料夾所在的資料夾略過。curl 驗證預覽與執行；瀏覽器內尚未實測 #folder-rule

### 1.20.11
- 優化: 檔名預覽改成有顏色（Apple 色票）：資料夾路徑灰色、取代前的主檔名橘色、取代後的主檔名綠色、副檔名藍色（前後同色）；規則沒符合或仍含原資料夾名稱的列前面加紅色 ⚠
- 工程師筆記: 只改前端（`organize.ts` 的 `pvName` / `organize.css`）；瀏覽器內尚未實測 #preview-colors

### 1.20.10
- 優化: 檔名規則的 regex 不分大小寫（例如 `upper` 也符合 `Upper` / `UPPER`），提示文字同步更新
- 工程師筆記: `parse_file_mode` 改用 `RegexBuilder::case_insensitive(true)`；不加開關，需要分大小寫可在 regex 裡寫 `(?-i)`。未另外測試

### 1.20.9
- 新功能: 「處理檔名」改成對「目前正在看的資料夾」操作（有選資料夾就用選的）：先看著檔案清單（可勾「所有檔案」）寫規則、預覽，層＝1 處理這個資料夾裡的檔案；成功後記住這條規則與層數，往上一層資料夾再開「處理檔名」會預填，改層＝2 就能套用到每個子資料夾裡的檔案（資料集結構一致時一次做完）。按鈕列移到清單上方、不必先選資料夾，層預設 1
- 工程師筆記: 只改前端（上次規則存 localStorage `lobj-view-last-file-rule`）；瀏覽器內尚未實測 #file-rule-flow

### 1.20.8
- 新功能: 資料夾操作列新增獨立的「處理檔名」：只處理所選資料夾底下的檔名（不改資料夾名稱、不需要密碼），用同一套 regex 規則（取代 / 保留、可命名儲存）與預覽。旁邊的「層」欄位：0＝底下所有檔案；N＝只處理第 N 層的檔案（1＝直接在所選資料夾裡；例如選資料集根資料夾填 2＝每個病例資料夾裡的檔案）。遮蔽名稱對話框裡的「檔名處理」保留，兩邊共用同一份儲存的規則
- 工程師筆記: 新增 `POST /api/file-rule`（`path`、`rule`、`depth`、`dry_run`；預覽格式同 `/api/dir-mask`，衝突回 409）。規則編輯器抽成 `mountRuleEditor`，兩個對話框各掛一份。curl 驗證層數 2 預覽 / 全部執行；瀏覽器內的對話框尚未實測 #file-rule

### 1.20.7
- 新功能: 遮蔽名稱對話框新增「檔名處理」：不動（預設）/ 檔名內的資料夾名稱一併編碼（1.20.6 的行為）/ 用規則。規則為 regex，作用在主檔名（不含副檔名）：「取代」＝符合的部分換成指定文字（空白＝刪除），「保留」＝只留第一個符合的部分。規則可命名儲存在瀏覽器（localStorage），內建範例 `_\d+A_.+$`（BCom 的「_編號A_姓名」）。規則不可逆，還原時不作用
- 新功能: 「預覽」按鈕：列出每個檔案「原名 → 新名」、規則沒符合的、處理後仍含原資料夾名稱的（紅字）與衝突；有衝突時整批不動
- 工程師筆記: `POST /api/dir-mask` 新增 `files`（`{mode: none|encode|rule, rule:{kind,pattern,replacement}}`）與 `dry_run`；新增 `regex` 相依（Rust 語法，無 lookaround，前端有提示）。計畫邏輯抽成 `mask_plan`。curl 驗證取代 / 保留預覽、壞 regex 回 400、實際執行；瀏覽器內的對話框尚未實測 #mask-file-rules

### 1.20.6
- 新功能: 新增「整理」頁 `/organize`：壓縮資料夾、解壓縮 / 同步 / 刪除 zip、資料夾重新命名 / 拿掉這層 / 遮蔽 / 還原名稱，都從檢視器主畫面搬到這一頁（與「檢視」無關）。單擊資料夾 / zip 選取，雙擊進入。檢視器的資料夾清單改為單擊進入
- 新功能: 每個頁面最上方（檢視器在左上角狀態列）有頁面切換列：檢視 / 整理 / 轉 lobj2 / 統計
- 新功能: 遮蔽 / 還原名稱時，檔名裡內嵌的資料夾名稱（例如 `Template4_upper_Stage1_step4_93413335A_姓名.lobj`）也一併換成同一個編碼；只換那一段，upper / lower 等不動。回傳多了 `files`
- 新功能: 整理頁也列出檔案（灰字、不可選取，只供辨認），「所有檔案」checkbox 預設不勾＝只列支援的類別（.lobj / .lobj2 / .stl / .obj / .ply），勾選後列出全部
- 工程師筆記: `GET /api/lobj` 新增 `all=1`（檔案不限副檔名）。既有測試 `zip_as_folder` 在我改動之前（git stash 後）就失敗，與本次無關，未處理。新增 Vite 入口 `organize.html` / `src/organize.ts`，後端 `/organize` 路由；`dir_mask` 先把資料夾與檔案的新名稱全部算好（衝突、檔名超過 255 bytes 就整批不動）。補上 `zip-del` 按鈕的處理（原本只有後端 API 與文字，前端沒接）。curl 驗證遮蔽 → 還原來回一致；`cargo test` 未跑；整理頁的各個按鈕（同步、壓縮等）未在瀏覽器逐一實測 #organize-page

### 1.20.5
- 新功能: 「拿掉這層」按下後先跳出預覽視窗：列出會處理的每個資料夾（含各有幾項）與總數；若有不符合的（上一層已有同名項目），以紅字列出「來源 → 已存在的路徑」讓你去查看，此時「確定」不能按；沒問題才按確定執行，取消則什麼都不動
- 工程師筆記: `POST /api/dir-flatten` 新增 `dry_run: true`（只預覽，回 `targets` 與 `clash_list`，各最多 300 筆；有衝突也回 200）；實際執行仍會重新檢查並在衝突時回 409。取代原本的 `confirm()`。curl 驗證預覽不動檔案、列出衝突；使用者已在瀏覽器實測可用（1.20.4 的層數與遮蔽名稱一併確認）#flatten-preview

### 1.20.4
- 新功能: 「拿掉這層」旁多一個「層」欄位：0（預設）＝所選資料夾本身；N ≥ 1＝所選資料夾底下第 N 層的每個資料夾一次全部拿掉。例如在 R（內有 aa1、aa2、aa3，各有 lobj/）填 2，`R/aa1/lobj`、`R/aa2/lobj` 的內容都移到 `R/aa1`、`R/aa2`，lobj 刪除；任一處有同名項目就整個不動並列出。所選資料夾 R 在這個模式下可以是根資料夾
- 新功能: 「遮蔽名稱」「還原名稱」：把所選資料夾底下第一層子資料夾的名稱（例如病患姓名）換成 a-z2-7 的字串，輸入密碼才能還原；演算法與 `no_user_info.py` 完全相容（同密碼可互相還原）。任何一個失敗（還原時密碼錯誤、名稱衝突）整批不動。這只是遮蔽，不是強加密；密碼不儲存，忘記就無法還原
- 工程師筆記: 新增 `src/namemask.rs`（PBKDF2-HMAC-SHA256 + HMAC 串流 + base32，新增 `hmac` 相依，單元測試含 Python 產生的向量）與 `POST /api/dir-mask`；`POST /api/dir-flatten` 新增 `level`。改名用暫名兩階段避免互相覆蓋。密碼經 HTTP body 傳送，區網請用預設的 HTTPS。curl 驗證：衝突 409、第 5 層不存在 400、遮蔽 / 還原 / 密碼錯誤；使用者已在瀏覽器實測可用 #dir-flatten-level #name-mask

### 1.20.3
- 新功能: 選取一般資料夾（單擊）後，下方多出兩個按鈕。「重新命名」：改這個資料夾的名稱（同一層，已有同名會拒絕，名稱不可含 `/ \ : * ? " < > |`）。「拿掉這層」：把資料夾裡的項目全部移到上一層，再刪掉這個空資料夾（例如 `aaa/lobj/xxx.stl` → `aaa/xxx.stl`）；上一層已有同名項目時整個不動並列出衝突，有確認視窗
- 工程師筆記: 新增 `POST /api/dir-rename`、`POST /api/dir-flatten`（`zipsync.rs`，走 `guard_with`，只限本機或 `--admin`）。兩者都不能動根資料夾或它的上層。拿掉這層最後用 `remove_dir`（只刪空資料夾），不會誤刪內容；搬移中途失敗不會回復已搬的項目。用 curl 驗證：衝突 409 且不動、搬移、改名、同名 409、非法名稱 400、根資料夾 400；使用者已在瀏覽器實測可用 #dir-rename #dir-flatten

### 1.20.2
- 新功能: 選取磁碟上的 .zip 後，除了「同步到…」「刪除」，多了「解壓縮」：解到 zip 同層，有進度列。zip 內只有一個最上層資料夾（例如「壓縮資料夾」產生的）就直接展開成該資料夾，否則放進「zip 檔名」資料夾；結果資料夾已存在會先問是否覆蓋（覆蓋＝同名檔覆蓋、其他檔保留）
- 工程師筆記: 新增 `POST /api/zip-extract`（NDJSON 進度，與 `/api/zip-dir` 同格式；走 `guard_with`，所以只限本機或 `--admin`）。用 `enclosed_name()` 略過含 `..` / 絕對路徑的 entry（zip-slip），不建立符號連結。用 curl 驗證：單一頂層、已存在 409、overwrite、多個頂層、`../evil.txt` 被略過、不存在 404；瀏覽器按鈕未實機點過 #unzip

### 1.20.1
- 新功能: 新增 `--admin`：即使監聽 `0.0.0.0`，網頁也能做自動更新、壓縮資料夾、同步到另一台電腦、刪除、轉 .lobj2、輸出 stat.csv 等原本只限本機的操作；寫入仍需 `X-Lobj-Requested` 標頭，Host 不再限制為 localhost
- 工程師筆記: `Shared` 新增 `admin` 旗標，放在 `assoc::guard_with`（所有管理端點共用）；副檔名關聯端點改走 `guard_impl(allow_admin=false)`，即使 `--admin` 也只限本機。瀏覽範圍（`local_only` → `unrestricted`）不變，仍限 `--dir`。`guard_rules` 單元測試已涵蓋；未在區網上實機操作。既有 `lobj_api::tests::zip_as_folder` 失敗與此無關 #admin

### 1.19.1
統整 1.18.1 ～ 1.18.3 的發佈版，細節請看下方各舊版本。
- 新功能: 獨立的資料集統計頁 `/stat`：選一個資料集資料夾，每個子資料夾視為一個病例，統計有無上 / 下顎與出現過哪些 FDI；顯示各項目的病例數與百分比（直式 / 轉置），可輸出 `stat.csv`（UTF-8 含 BOM）到資料夾，資料夾已有 `stat.csv` 時直接載入、可「重新產生」（1.18.1、1.18.2）
- 新功能: `/stat` 新增「下載 .csv」，在瀏覽器端組成 CSV，遠端瀏覽也能用（1.18.3）
- 工程師筆記: 由 1.18.* 統整而來，僅調整版本號與版本紀錄，功能無變動 #versioning

### 1.18.3
- 新功能: `/stat` 新增「⬇ 下載 .csv」：把目前顯示的資料（載入的或剛統計的）在瀏覽器端組成 CSV（UTF-8 含 BOM）下載，預設檔名 `stat-{資料集名稱}.csv`；不經伺服器，遠端瀏覽也能用
- 工程師筆記: 純前端（Blob + `<a download>`），與「輸出 stat.csv」共用 `buildCsv()`；檔名中的 `\ / : * ? " < > |` 換成 `_`。瀏覽器實際下載未點過 #download

### 1.18.2
- 新功能: `/stat` 改顯示「統計結果」而不是逐病例的 CSV 表：項目（upper、lower、各 FDI）× 病例數 / 百分比，預設直式（每項一列，適合手機），「⇄ 轉置」切成橫式（適合電腦，選擇會記住）；有備註的病例列在表下方
- 新功能: 資料夾裡已有 `stat.csv` 時直接載入顯示，「統計」按鈕變成「重新產生」；進入子資料夾（頁面上方的資料夾按鈕）若有 `stat.csv` 同樣直接載入。重新統計後才能「輸出 stat.csv」覆蓋
- 工程師筆記: 新增 `GET /api/stat-csv`（唯讀，沒有檔案回 404）；前端自帶小型 CSV 解析（引號、欄內逗號、BOM）。API 與 CSV 解析已驗證，瀏覽器畫面未實機點過 #stat #csv-load

### 1.18.1
統整 1.17.2 的發佈版，細節請看下方 1.17.2。
- 新功能: 獨立的資料集統計頁 `/stat`：每個子資料夾視為一個病例，統計有無上 / 下顎與出現過哪些 FDI，輸出 `stat.csv`（UTF-8 含 BOM）到資料集資料夾（1.17.2）
- 工程師筆記: 由 1.17.2 統整而來，僅調整版本號與版本紀錄，功能無變動 #versioning

### 1.17.2
- 新功能: 獨立的資料集統計頁 `/stat`：選一個資料集資料夾，每個子資料夾視為一個病例，讀取其中所有 `.lobj2`，統計有無上 / 下顎與出現過哪些 FDI（恆牙 32 + 乳牙 20 欄），可預覽後「輸出 stat.csv」到該資料夾（與 README.md 並排，UTF-8 含 BOM）。欄位：dataset_name、case name、upper、lower、各 FDI（0 / 1）、remark（讀取失敗、檔名與 label 的上下顎矛盾、study 與原檔 FDI 不同時填入）。dataset_name 預設為資料夾名去掉 `ACom_` 前綴，可修改
- 工程師筆記: Vite 第三入口 `stat.html` / `src/stat.ts`；後端 `src/dataset_stat.rs`：`GET /api/stat-case`（唯讀）、`POST /api/stat-save`（只限本機、需 `X-Lobj-Requested`，固定寫 `stat.csv`、覆蓋）。CSV 由前端組成。以 `ACom_230914_121` 實測 API：121 個病例，115 有上顎、116 有下顎、0 備註；`stat-save` 只寫到暫存資料夾驗證（含 BOM）。瀏覽器畫面未實機點過 #stat #dataset

### 1.17.1
統整 1.16.1 ～ 1.16.5 的發佈版，細節請看下方各舊版本。
- 新功能: 命令列 `lobj-view convert-dir <資料夾>`：把資料夾（含子資料夾）下檔名明確含 upper / lower 的 `.lobj` 批次轉成同名 `.lobj2`（寫出後讀回驗證）；無法判斷上下顎或 `.lobj2` 已存在的會略過並列出，預設保留原檔，`--delete-old` 才刪，`--dry-run` 只預覽（1.16.1）
- 新功能: 獨立的批次轉檔頁 `/to-lobj2`：瀏覽資料夾、列出 .lobj 與偵測到的上 / 下顎（可手動指定）、勾選後逐一轉成 .lobj2，有進度列；與檢視器共用資料夾選擇對話框、多語言與主題（1.16.2、1.16.3）
- 新功能: `/to-lobj2` 的「刪除已有 .lobj2 的 .lobj」按鈕，以及「包含次目錄」核取方塊（遞迴列出子資料夾內的 .lobj）（1.16.4、1.16.5）
- 工程師筆記: 由 1.16.* 統整而來，僅調整版本號與版本紀錄，功能無變動 #versioning

### 1.16.5
- 新功能: `/to-lobj2` 新增「包含次目錄」核取方塊：連子資料夾一起列出所有 .lobj（不進入 .zip），檔名欄顯示相對子路徑，掃描時顯示已找到的數量；勾選轉換與「刪除已有 .lobj2 的 .lobj」都對整批生效。適合像 `sets_141` 這種自己沒有檔案、檔案都在子資料夾的層級
- 工程師筆記: 純前端遞迴：逐層呼叫 `/api/lobj`（同時最多 8 個請求），後端不變；切換資料夾或核取方塊時以世代號丟棄過時的掃描。瀏覽器畫面未實機驗證（Chrome 擴充功能當時未連線） #recursive-scan

### 1.16.4
- 新功能: `/to-lobj2` 新增「刪除已有 .lobj2 的 .lobj」按鈕：先前已轉過、現在只想清掉舊 .lobj 時使用（原本只有「轉換成功後刪除」，沒有任何待轉檔就刪不了）。會刪除目前資料夾中所有同名 .lobj2 已存在的 .lobj，先確認、逐檔顯示結果
- 工程師筆記: 新增 `POST /api/lobj-delete-old`（只限本機、需 `X-Lobj-Requested`）；刪前讀回兩檔，頂點 / 三角形數一致才刪，找不到 .lobj2 回 409。API 以暫存複本測過（有 .lobj2 → 刪除、沒有 → 409、缺標頭 → 403），數量不一致的分支與瀏覽器畫面未實測 #delete-old

### 1.16.3
- 優化: 批次轉檔頁 `/to-lobj2` 改成 Vite 的第二個入口，與檢視器共用資料夾選擇對話框（「瀏覽…」、常用位置 / 釘選 / 最近）、多語言（中 / 英 / 越）、主題與樣式；功能不變（勾選、手動指定上下顎、進度列、可選刪原檔）
- 工程師筆記: `vite.config.ts` 設 `rollupOptions.input` 兩個入口（`index.html`、`to-lobj2.html`），共用程式碼自動拆成共用 chunk，to-lobj2 不載入 three.js；原 `web/public/to-lobj2.html` 刪除。`picker.ts` 不必改，只用 `initPicker` 的依賴介面接上（selected 集合 = 勾選的檔案），頁面需自帶 picker 的 HTML 區塊。瀏覽器畫面尚未實機點過，檢視器主畫面在新打包下也只確認了資源可取得 #vite #multi-page

### 1.16.2
- 新功能: 獨立的批次轉檔頁 `/to-lobj2`（不整合進檢視器主畫面）：瀏覽資料夾、列出 .lobj 與偵測到的上 / 下顎（檔名判斷不出的可手動指定）、勾選後逐一轉成 .lobj2，有進度列；可選轉換成功後刪除原檔，已有 .lobj2 的會標示並略過
- 工程師筆記: 純靜態頁 `web/public/to-lobj2.html`（vanilla JS，不經 Vite bundle），沿用 `/api/lobj` 與 `/api/lobj-convert`；`static_handler` 把 `/to-lobj2` 對到該檔；轉檔 API 仍限本機。瀏覽器畫面尚未實機點過，只驗證了頁面可取得與轉檔 API #static-page

### 1.16.1
- 新功能: 命令列 `lobj-view convert-dir <資料夾>`：把資料夾（含子資料夾）下所有檔名明確含 upper / lower 的 `.lobj` 批次轉成同名 `.lobj2`（保留原檔時間、寫出後讀回驗證）；檔名無法判斷上下顎或 `.lobj2` 已存在的會略過並列出，預設保留原 `.lobj`，加 `--delete-old` 才刪，`--dry-run` 只預覽
- 工程師筆記: 單檔轉換由 `/api/lobj-convert` 抽出成 `lobj_api::convert_real` 共用，批次邏輯在 `src/convert_dir.rs`；以 `/home/shared/訓練原始資料/sets_141`（434 個 .lobj，約 39 秒 debug 建置）試作，全數成功 #cli #batch-convert

### 1.15.1
統整 1.14.1 ～ 1.14.5 的發佈版，細節請看下方各舊版本。
- 新功能: 選擇檔案區新增「壓縮資料夾」按鈕，把目前資料夾（含子資料夾）壓成同層的「資料夾名.zip」，有進度列；同名已存在會先詢問是否覆蓋（1.14.1、1.14.3）
- 新功能: 選取磁碟上的 .zip 後可「同步到…」另一台電腦（rsync over ssh，可瀏覽並選擇遠端資料夾，密碼 / 金鑰密碼不儲存，有進度與速度）或「刪除」；資料夾 / .zip 改為單擊選取、雙擊進入（1.14.2、1.14.3）
- 新功能: 同步可「背景執行（tmux）」，關掉 ssh、網頁或重啟 lobj-view 都不中斷；背景工作清單可停止，已結束的紀錄可單獨或一次清除（1.14.4、1.14.5）
- 已知限制: 壓縮 / 同步只在伺服器監聽本機位址時可用；本機需有 `ssh` 與 `rsync`，背景執行需 `tmux`（Windows 不支援）；遠端需是 Linux / macOS 且 shell 支援 POSIX `{ }`；連接埠請寫在 `~/.ssh/config`
- 工程師筆記: 由 1.14.* 統整而來，僅調整版本號與版本紀錄，功能無變動 #versioning

### 1.14.5
- 新功能: 背景工作清單：每筆已結束（完成 / 失敗 / 已中止）的紀錄右側有 ✕ 可單獨清除，標題列另有「清除已結束」一次清掉全部；執行中的工作不會被清除
- 工程師筆記: `POST /api/sync-job-clear { id? }`（`zipsync.rs::sync_job_clear`）；沒有 `status` 檔且 tmux session 還在的視為執行中而略過，其餘刪除工作資料夾（同時刪掉殘留的 pass / askpass.sh）#ui #tmux

### 1.14.4
- 新功能: 同步視窗新增「背景執行（tmux）」：rsync 在跑 lobj-view 那台機器的 detached tmux session（`lobj-sync-<時間>`）裡執行，立刻回傳；關掉 ssh、關掉網頁、甚至重啟 lobj-view 都不會中斷
- 新功能: 視窗下方的「背景工作」清單顯示每個工作的進度 / 速度、完成、失敗（附錯誤訊息）、已中止，執行中可按「停止」；滑鼠移到該列會顯示 `tmux attach -t …` 指令，可 attach 看原始輸出。超過 7 天的已結束工作自動清除
- 已知限制: 需要本機安裝 tmux，Windows 不支援（此時選項停用，只能前景傳輸）；背景工作沒有密碼時一樣用 `BatchMode`，需要金鑰密碼 / 登入密碼請在密碼欄輸入；機器重開或 tmux 被結束的工作會顯示「已中止」，不會自動續傳（重新同步即可，rsync 會用 `--partial` 接續）
- 工程師筆記: `zipsync.rs::start_bg`：工作資料夾 `data_local_dir/lobj-view/sync-jobs/<id>/`（`run.sh`、`log`（tee）、`status`（退出碼，先寫 `rc` 再改名）、`job.json`）；密碼只暫存在權限 0600 的 `pass`，由 `askpass.sh` 讀取，工作結束 / 中止 / 判定遺失時刪除；`GET /api/sync-jobs`、`POST /api/sync-job-stop`；狀態以 `status` 檔與 `tmux has-session` 判斷，進度從 log 末段以 `parse_progress` 解析 #ui #tmux

### 1.14.3
- 新功能: 「壓縮資料夾」顯示進度列（依已處理位元組 / 資料夾總位元組換算百分比）；「同步到…」顯示進度列、百分比與傳輸速度（取自 rsync `--info=progress2`）
- 改變: 壓縮與同步的完成 / 失敗改在進度串流的最後一行回報；開始前的錯誤（沒權限、同名 zip 已存在、主機格式不對）仍是一般的錯誤訊息
- 已知限制: 同步很快（區網、小檔）時進度列可能一閃而過；壓縮目前沒有取消鈕（關掉頁面會中止並刪掉 `.partial`）
- 工程師筆記: `POST /api/zip-dir`、`/api/zip-sync` 改回傳 NDJSON 串流（`lobj_api.rs::ndjson_response`、`ZipProgress`；`zipsync.rs::rsync_run`、`parse_progress`），前端 `readStream` 解析；前端中斷連線時 `blocking_send` / `send` 失敗即停止，rsync 由 `kill_on_drop` 殺掉 #ui #progress

### 1.14.2
- 新功能: 選取磁碟上的 .zip 後出現「同步到…」與「刪除」：同步視窗輸入 `user@host`，按「連線」瀏覽遠端資料夾（點資料夾進入、`..` 回上層，空白＝家目錄），按「同步到這個資料夾」以 rsync（ssh）傳送；傳送中關閉視窗可中止。主機與最後的遠端資料夾會記在瀏覽器
- 新功能: 密碼欄（金鑰密碼或 ssh 登入密碼）：ssh-agent / 免密碼金鑰可留空；填了只用於該次連線，不儲存、不寫檔。遠端資料夾不可寫入時會提示並停用同步
- 改變: 左側清單的資料夾與 .zip 改為單擊＝選取（再點取消）、雙擊＝進入；`..` 仍是單擊。目前人在 zip 裡面時，裡面的 zip 不提供同步 / 刪除
- 已知限制: 只在伺服器監聽本機位址時可用；連接埠請寫在 `~/.ssh/config`（主機欄不接受 `:`）；遠端需是 Linux / macOS 且 shell 支援 POSIX `{ }`（bash / zsh / sh；fish 不行）；本機需有 `ssh` 與 `rsync`；第一次連線的遠端主機金鑰自動記下（`accept-new`）
- 工程師筆記: 新增 `src/zipsync.rs`（`POST /api/remote-ls`、`/api/zip-sync`、`/api/zip-delete`）；host 嚴格檢查避免被當成選項；密碼經 `SSH_ASKPASS` 指向本執行檔（`main` 開頭 `askpass_mode()`，密碼只放子行程環境變數），沒密碼時 `BatchMode=yes`，有密碼時 `NumberOfPasswordPrompts=1`；子行程 `kill_on_drop` #ui #zip #ssh

### 1.14.1
- 新功能: 選擇檔案區新增「壓縮資料夾」按鈕：把目前資料夾（含子資料夾）壓成與它同層的「資料夾名.zip」，用來傳到另一台電腦；不會觸發瀏覽器下載，完成後在下方資訊區顯示 zip 的完整路徑、檔案數與大小
- 改變: 不分副檔名全部壓縮（略過符號連結與無法開啟的檔案）；同名 zip 已存在時詢問是否覆蓋，先寫 `.partial` 完成才改名，失敗不會留下半套
- 已知限制: 只在伺服器監聽本機位址時可用（會在伺服器上寫檔，需 `X-Lobj-Requested` 標頭）；根目錄與 zip 內的資料夾不能壓縮；同步到別台電腦（rsync / ssh）尚未做
- 工程師筆記: 新增 `POST /api/zip-dir`（`lobj_api.rs::zip_dir`、`zip_add_dir`，用既有 `zip` crate，無新相依）；前端 `#zip-dir` 按鈕與 i18n `zipDir*` / `zip*` 三語 #ui #zip

### 1.13.3
- 改變: 預設 port 依建置模式決定：開發（debug）建置 8079，發行（release）建置 8080，讓開發版能與已安裝的穩定版同時執行；`--port` 仍可覆蓋
- 改變: `web` 的 Vite 開發 proxy 預設指向 8079（可用 `LOBJ_API` 覆蓋）
- 工程師筆記: `DEFAULT_PORT` 以 `cfg!(debug_assertions)` 決定 #dev

### 1.13.2
- 修正: 右側設定面板（alpha、wire、normal、curv、color / mix）原本是一份對所有物件共用的設定，改任何屬性都會讓全部物件一起變；現在只作用在「作用中物件」（點右側清單檔名切換），其他物件不受影響
- 改變: 每個物件各自記住自己的屬性，取消選取再選回來時沿用；曲率圖例也讀該物件自己的設定；solo 對 alpha 的規則不變（非 solo 物件 alpha 最高 0.5）
- 工程師筆記: 移除 `common: ObjProps`；`effProps(f)` 改為 `{ ...getProps(f), alpha }`，`buildSettings` 編輯 `getProps(activeFile())` 且 `updateAll` 只更新作用中物件；開發環境改在 Linux，`web/node_modules` 需在本機重裝（`npm install`）#ui #bugfix

### 1.13.1
統整 1.12.1 ～ 1.12.3 的發佈版，細節請看下方各舊版本。
- 新功能: 右側面板改成「共同設定」（alpha、wire、normal、curv、color 含自訂色，對所有物件一起生效）加物件清單；每列有 h（隱藏）與 s（solo，有 solo 時其他模型 alpha 最高 0.5）；物件資訊、jaw、轉 .lobj2、曲率圖例顯示「作用中」物件，點檔名切換並短暫顯示其 AABB（1.12.1）
- 改變: 左側檔案清單一般點擊＝加選／取消，Shift 範圍選取，雙擊＝只開這一個（1.12.2）
- 新功能: 選擇檔案區新增「瀏覽…」資料夾選擇對話框（常用位置、釘選、最近；可拖曳、改大小、調透明度），按「開啟」切換主畫面資料夾（1.12.3）
- 已知限制: 釘選與最近存在瀏覽器 localStorage，換瀏覽器不會跟著走；非本機模式（`--host 0.0.0.0`）左側只有 --dir
- 工程師筆記: 由 1.12.* 統整而來，僅調整版本號與版本紀錄，功能無變動 #versioning

### 1.12.3
- 新功能: 選擇檔案區新增「瀏覽…」按鈕，開啟資料夾選擇對話框（非遮蔽式浮動面板，可拖曳標題列移動）：左側有常用位置（--dir、使用者、桌面、文件、下載、磁碟機）、已釘選（📌）與最近開過的資料夾，右側列出該資料夾的子資料夾（含 `..`、zip）與支援的檔案
- 新功能: 對話框內點檔案＝加入選取、Ctrl/⌘ 加選、Shift 範圍選取、雙擊＝只開這一個（與主畫面清單一致、共用同一組選取）；按「開啟」才把主畫面切到這個資料夾
- 新功能: 對話框可從右下角拖曳改變寬高，標題列的 ◐ 滑桿可調背景透明度（預設 0.85），讓點選檔案時看得到後面主畫面的變化；大小與透明度會記住（localStorage）
- 已知限制: 釘選與最近存在瀏覽器的 localStorage，換瀏覽器不會跟著走；路徑相對於 --dir，換了 --dir 後舊項目可能失效（點了會顯示錯誤，可按 ✕ 移除）。非本機模式（`--host 0.0.0.0`）左側只有 --dir
- 工程師筆記: 新增 `GET /api/places`（`lobj_api.rs::places_for`）與前端 `web/src/picker.ts`（`initPicker` 以相依注入共用 main.ts 的 `selected`、`openOnly`、`browse`、`withBusy`）；`browse` 成功時呼叫 `recordRecent` #ui #picker

### 1.12.2
- 改變: 左側檔案清單的點擊行為：一般點擊＝加選／取消（原本需按 Ctrl，現在預設）；Shift+點擊、Ctrl+點擊維持原樣；雙擊＝清掉其他、只開這一個（原本的一般點擊）
- 工程師筆記: `clickFile` 移除「一般點擊＝只選這個」分支，並以 `e.detail > 1` 略過雙擊的第二下；新增 `openOnly`，由 `li` 的 `dblclick` 觸發 #ui

### 1.12.1
- 新功能: 右側面板改成「共同設定」一塊（alpha、wire、normal、curv、color / mix 對所有物件一起生效），下方是物件清單，每列有 h（hide，隱藏）與 s（solo）核取方塊
- 新功能: solo 規則：沒有任何 solo 勾選時依設定顯示；有 solo 勾選時，非 solo 的物件 alpha 若高於 0.5 就以 0.5 顯示（低於 0.5 用設定值），solo 的物件維持設定的 alpha
- 新功能: 物件資訊（頂點 / 三角形 / labels）、jaw、轉 .lobj2、曲率圖例也移到共同區，顯示「作用中」物件；點清單的檔名切換作用中物件，並以黃色外框顯示其 AABB 約 2 秒
- 新功能: wire 與 normal 併成一行；color 多一格彩虹圓「自訂」，開色彩對話框選任意顏色（以 `#rrggbb` 存）
- 已知限制: 沒有 label 的模型，color 為「原色」時仍各自用自動配的顏色；非點檔名造成的作用中物件改變不會觸發 AABB
- 工程師筆記: `common: ObjProps` 為共同設定，`effProps(f)` 合成實際屬性（含 solo 對 alpha 的調整），`hiddenSet` / `soloSet` 存 h / s，hide 用 `mesh.visible`；`buildCard` 拆成 `buildSettings` + `buildRow` #ui #solo

### 1.11.1
統整 1.10.1 ～ 1.10.5 的發佈版，細節請看下方各舊版本。
- 新功能: 伺服器只監聽本機位址（預設 localhost）時，瀏覽 / 開檔 / 轉檔不再限制在 `--dir` 之內，可到整台電腦的任何資料夾；`--host 0.0.0.0` 時維持只限 `--dir` 之內（1.10.1）
- 新功能: 左側（狀態列、選擇檔案）寬度可拖曳調整，雙擊還原預設，寬度會記住；寬度不足時選項自動換行（1.10.2）
- 新功能: 介面多語言：中文（預設）、English、Tiếng Việt，狀態列「lang」按鈕切換，選擇會記住（1.10.3、1.10.4）
- 新功能: 右側物件卡片的 labels 清單預設收合，只顯示「N 種label」，點開才看到各 label 的頂點數（1.10.5）
- 已知限制: 版本紀錄與後端訊息仍為中文；越南文為 AI 翻譯，尚待母語者校對
- 工程師筆記: 由 1.10.* 統整而來，僅調整版本號與版本紀錄，功能無變動 #versioning

### 1.10.5
- 新功能: 右側物件卡片的 labels 清單預設收合，只顯示「N 種label」（English: `N labels`、Tiếng Việt: `N nhãn`），點開才看到各 label 的頂點數；展開狀態在重繪 / 切換語言時保留
- 工程師筆記: `renderInfo` 用 `<details class="card-labels">`，展開的檔案記在 `labelsOpen`；`info.labelKinds` 為不同 label 數（含 -1）；字串 `t().labelKinds(n)` #ui #labels

### 1.10.4
- 新功能: 介面新增越南文（Tiếng Việt）：`lang` 選單多一個選項，與中文 / English 一樣即時切換、選擇會記住
- 已知限制: 同 1.10.3，版本紀錄與後端訊息仍為中文；越南文為 AI 翻譯，牙科術語（hàm trên / hàm dưới、nhãn、độ cong 等）尚待母語者校對
- 工程師筆記: `i18n.ts` 新增 `vi: Dict`，`Lang` 加 `'vi'`，列入 `DICTS` / `LANGS`（`html: 'vi'`）#i18n #vi

### 1.10.3
- 新功能: 介面多語言：預設中文，可切換成 English。狀態列「檢查更新」右邊的按鈕永遠寫 `lang`（不論目前是哪種語言都找得到），點開列出各語言（以該語言自己的名稱顯示），選擇會記住；切換時已載入的模型與卡片設定不受影響
- 已知限制: 版本紀錄（本頁）與後端回傳的錯誤訊息仍為中文；切換前已顯示的一次性訊息（例如「已轉成…」）維持原語言
- 工程師筆記: 字串集中在 `web/src/i18n.ts`（`zh` 為基準字典，其他語言型別為 `Dict`，缺 key 會編譯失敗）；靜態 HTML 用 `data-i18n` / `data-i18n-title` / `data-i18n-placeholder`，動態字串用 `t().xxx`，`onLangChange` 重繪；存 `localStorage['lobj-view-lang']`。新增語言（如越南文）只要加一份字典並列入 `DICTS` / `LANGS` #i18n #lang

### 1.10.2
- 新功能: 左側（狀態列、選擇檔案）寬度可拖曳調整：拖右邊緣改變寬度，雙擊還原預設，寬度會記住；寬度不足時，狀態列選項、路徑與 regex 輸入框自動換到下一行，檔案清單可橫向捲動
- 優化: 預設寬度縮短（約 34em）
- 工程師筆記: `#hud` 寬度由 CSS 變數 `--hud-w` 控制，`#hud-resize` 為拖曳把手（pointer events），存 `localStorage['lobj-view.hud-w']`；`#path` / `#jaw-re` 改為 flex 換行 #ui #resize

### 1.10.1
- 新功能: 伺服器只監聽本機位址（預設 localhost）時，瀏覽 / 開檔 / 轉檔不再限制在 `--dir` 之內，可到整台電腦的任何資料夾（「..」可一路往上；`--dir` 之外以 `D:/…` 這類絕對路徑表示）；`--host 0.0.0.0` 時維持原本只限 `--dir` 之內
- 工程師筆記: `resolve_ex` / `list_dir_ex` 加 `unrestricted`（= `Shared::local_only()`）；`Resolved.in_zip` 取代 `base != root` 判斷 zip；`virt_of` / `parent_virt`；`/api/lobj` 回應多 `up` 欄位，前端「..」改用它 #localhost #dir

### 1.9.1
統整 1.8.1 ～ 1.8.11 的發佈版，細節請看下方各舊版本。
- 新功能: 線上更新：版本號旁「檢查更新」，有新版時變綠色「⬆ 有新版 vX」，一鍵下載、驗證、替換並在同 port 重新啟動；命令列 `lobj-view update` / `update --check`；`--allow-remote-update` 可讓區網網頁也能更新（1.8.1）
- 新功能: 左上角狀態列新增「正交投影」與「單面」核取方塊，預設皆關閉（1.8.2、1.8.3）
- 新功能: 舊 `.lobj` 的上 / 下顎改由檔名 regex 判定（預設 `upper;_u_;u\d+-;ur`），卡片可個別覆蓋；檔案清單顯示綠色 `up` / `lo`，與檔名字面矛盾時顯示紅色 `er`（1.8.4、1.8.6 ～ 1.8.8）
- 新功能: 卡片「轉 lobj2」：`.lobj` / `.stl` / `.ply` / `.obj` 轉成 `.lobj2`（label 為 FDI），可選刪舊檔或保留，新檔沿用舊檔時間，同名不覆蓋，寫完讀回比對（1.8.5、1.8.9、1.8.10）
- 新功能: `.lobj2` 的上 / 下顎由牙位 FDI label 判定，沒有牙時退回檔名 regex（1.8.11）
- 已知限制: 線上更新需連 github.com 且執行檔資料夾可寫入；zip 內檔案不能轉檔；轉檔只在伺服器監聽本機位址時可用；建立時間只在 Windows 保留；`.stl` / `.ply` / `.obj` 轉出的 `.lobj2` 沒有 label
- 工程師筆記: 由 1.8.* 統整而來，僅調整版本號與版本紀錄，功能無變動 #versioning

### 1.8.11
- 新功能: `.lobj2` 的上 / 下顎判定：載入後看牙位 FDI label（11–48、51–85）判斷；沒有牙（例如沒有 label 的 stl / ply / obj 轉出、labels 全是 -1）就退回檔名 regex 判定。檔案清單載入後的 `.lobj2` 前面也有綠色 `up` / `lo`，滑鼠移上去說明依據；卡片資訊多一行 `jaw：…（依牙位 label / 依檔名 regex）`
- 優化: 牙位判斷與檔名字面矛盾（例如 label 是上顎牙但檔名含 `lower`），或 label 同時有上下顎的牙，顯示紅色 `er`
- 已知限制: `.lobj2` 要載入後才看得到 label，所以沒選取的 `.lobj2` 清單不顯示標記；卡片沒有 `.lobj2` 的 jaw 覆蓋選單
- 工程師筆記: 純前端：`jawFromLabels`（labels 已由後端轉為 FDI）、`Loaded.labelJaw`、`lobj2JawNote`；`renderInfo` 一併呼叫 `updateJawBadges` #jaw #lobj2 #FDI

### 1.8.10
- 優化: `.stl` / `.ply` / `.obj` 轉 `.lobj2` 不再自動更名（取消 1.8.9 加上 `upper_` / `lower_` 的做法），只改副檔名；檔名含相反字樣也不再拒絕。同名 `.lobj2` 已存在一樣不覆蓋
- 已知限制: `.stl` / `.ply` / `.obj` 沒有 label，轉出的 `.lobj2` labels 全是 -1，檔案本身看不出上 / 下顎（`.lobj2` 的上下顎是由 FDI 牙位 label 判斷）；這幾種格式轉換時的上 / 下顎判定目前不會寫進檔案
- 工程師筆記: 移除 `jaw_stem`；`convert` 一律 `with_extension("lobj2")`，非 `.lobj` 也不再需要 `jaw` #convert

### 1.8.9
- 新功能: `.stl` / `.ply` / `.obj` 的卡片也有「轉 lobj2」鈕，依判定的上 / 下顎轉存成 `.lobj2`（沒有 label，頂點 / 三角形 / 顏色照舊），同樣可選刪舊檔（預設）或保留，新檔沿用舊檔的建立 / 修改 / 存取時間
- 優化: 沒有 label 的 `.lobj2` 只能靠檔名記上下顎，所以新檔名若沒有 `upper` / `lower` 會在前面加 `upper_` / `lower_`（例如 `a.stl` → `upper_a.lobj2`）；已含判定的字就維持原名；含相反的字或兩個都含（紅色 `er` 的情形）會被拒絕並說明，需先改檔名；同名檔已存在一樣不覆蓋
- 工程師筆記: 後端 `convert` 依副檔名分流，新增 `jaw_stem`；`.stl` / `.ply` / `.obj` 一定要帶 `jaw`（缺少回 400）；前端的轉換鈕不再限舊 `.lobj` #convert #lobj2 #jaw_stem

### 1.8.8
- 優化: 檔案清單的上 / 下顎標記改為只顯示一個字：判定為 upper 顯示綠色 `up`、lower 顯示綠色 `lo`；判定與檔名字面矛盾（判成 upper 但檔名含 `lower`，或相反）時顯示紅色 `er`，滑鼠移上去看實際判定與說明（取代 1.8.7 的 `up lo` 兩字並列）
- 工程師筆記: 純前端，`updateJawBadges` 只產生一個 `<span>`（`.on` / `.bad`）#jaw #badge

### 1.8.7
- 新功能: 上 / 下顎判定（regex）也套用到 `.stl` / `.ply` / `.obj`（它們沒有 label，之後轉 `.lobj2` 要知道上下顎）；`.lobj2` 與 `.zip` 不判定。這些檔案的卡片也有 jaw 選單可個別覆蓋。目前只做判定，「轉 lobj2」仍只有舊 `.lobj`
- 優化: 檔案清單的標記改為 `up lo` 兩個字都寫，判定的那個用 iOS 綠色（`--systemGreen`），另一個淡灰；判定與檔名字面矛盾（判成 upper 但檔名含 `lower`，或相反）時判定的那個改紅色（`--systemRed`），滑鼠移上去說明
- 工程師筆記: 純前端：`isJawFile`、`jawConflict`、`updateJawBadges` 改為產生兩個 `<span>`（`.on` / `.bad`）；只有舊 `.lobj` 的載入受 jaw 影響，所以 jaw 變動時只重載 `.lobj`，後端不用改 #jaw #badge

### 1.8.6
- 新功能: 舊 `.lobj` 的上 / 下顎判定改用 regex（暫時作法）：左側「選擇檔案」原本的「jaw: 自動」下拉選單換成輸入框，預設 `upper;_u_;u\d+-;ur`；以 `;` 分隔（檔名不會有分號）、不分大小寫，檔名符合任一個就是 upper，否則一律 lower。輸入時即時生效，已載入且判定改變的檔案會自動重載
- 新功能: 檔案清單中每個 `.lobj` 前面多了小字 `up` / `lo`，表示目前此資料夾內該檔的判定結果（含卡片個別指定的覆蓋）；`.lobj2` / `.stl` / `.obj` / `.ply` 不需要所以留空
- 優化: regex 有語法錯誤的段落會略過並讓輸入框變紅（滑鼠移上去看哪一段）；右側卡片的 jaw 選單仍可個別覆蓋；因為一定判得出上 / 下顎，「轉 lobj2」鈕現在每個 `.lobj` 都有
- 已知限制: 不再使用檔名含 `upper` / `lower` 的內建判斷，只含 `lower` 的檔名是靠「不符合 upper」才判成 lower；regex 設定重新整理後會回到預設值
- 工程師筆記: 純前端：`main.ts` 的 `jawRegexes` / `parseJawRegexes` / `regexJaw` / `effectiveJaw` / `updateJawBadges`；`Loaded.jaw` 記錄載入時用的判定，regex 變動時只重載判定結果改變的檔案；後端不用改（對 `.lobj` 一律帶 `?jaw=`）#jaw #regex

### 1.8.5
- 新功能: 右側物件卡片上，已知上 / 下顎（卡片指定、左側預設、或檔名含 upper / lower）的 `.lobj` 出現「轉 lobj2」鈕：跳出視窗確認，預設「轉換後刪除舊檔」，也可選「保留舊檔」；轉出的 `.lobj2`（label 為 FDI）放在同資料夾、同主檔名，建立 / 修改 / 存取時間與舊檔相同，成功後選取自動換成新檔並更新檔案清單
- 優化: 同名 `.lobj2` 已存在時拒絕（不覆蓋）；寫完會讀回比對頂點、三角形與 label，不一致就刪掉新檔並放棄，確認無誤才刪舊檔
- 已知限制: zip 內的檔案不能轉；只在伺服器監聽本機位址時可用（會寫入 / 刪除檔案）；建立時間只在 Windows 保留
- 工程師筆記: 新增 `POST /api/lobj-convert`（`lobj_api.rs` 的 `convert`，沿用 `assoc::guard_with`：本機 + `X-Lobj-Requested`）；用 `lobj::load(jaw)` + `lobj::save`，時間以 `File::set_times`（Windows 加 `FileTimesExt::set_created`）；前端 `convertDialog` 使用原生 `<dialog>` #convert #lobj2 #FileTimes

### 1.8.4
- 新功能: 舊 `.lobj` 的上 / 下顎改為「每個檔案各自指定」：右側物件卡片（僅 `.lobj`）新增 jaw 選單（預設 / upper / lower），兩個檔名沒規律的檔案可以一個上顎、一個下顎同時載入；改選只會重新載入該檔案
- 優化: 左側原本的 jaw 選單變成「預設值」，只影響沒有自己指定的舊 `.lobj`；優先順序為 卡片指定 > 左側預設 > 檔名含 upper / lower 判斷
- 工程師筆記: 後端不用改（`?jaw=` 本來就是每個請求獨立）。前端 `main.ts` 新增 `jawOf: Map<檔案, 'upper'|'lower'>`、`effectiveJaw(f)`、`reloadFiles()`；載入途中 jaw 被改時以 `jawUsed` 比對丟棄過期結果。jaw 設定與 props 一樣取消選取後保留，不記入 localStorage #jaw #per-file

### 1.8.3
- 新功能: 左上角狀態列新增「單面」核取方塊，預設關閉（維持原本的雙面繪製）；勾選後網格只繪正面（三角形頂點逆時針的那一面），背面不畫，可從背面看穿模型，也可用來檢查三角形方向是否一致
- 工程師筆記: 原本材質固定 `THREE.DoubleSide`；改為 `meshSide()` 依 `singleSided` 回傳 `FrontSide` / `DoubleSide`，切換時逐一更新已載入模型的 `material.side` 並設 `needsUpdate`，之後新載入的模型沿用目前設定。wire / normal 線段不受影響。此選項不記入 localStorage #cull #FrontSide

### 1.8.2
- 新功能: 左上角狀態列（格線旁）新增「正交投影」核取方塊，預設關閉；勾選後改用正交相機（平行投影、沒有近大遠小），切換時視角與畫面大小維持不變，取消勾選回到透視
- 工程師筆記: `main.ts` 新增 `orthoCamera`，`camera` 改為可切換的 `let`，`setOrthographic` 換相機並同步 `controls.object`；正交可視範圍依目標點距離與 fov 計算（`updateOrthoFrustum`），滾輪縮放走 `zoom`，換回透視時把 zoom 換算成距離。此選項不記入 localStorage #ortho #camera

### 1.8.1
- 新功能: 線上更新：版本號旁新增「檢查更新」鈕，開頁時會安靜地查一次 GitHub，有新版時變成綠色「⬆ 有新版 vX」；點開後按「更新到 vX 並重新啟動」，會下載新版取代執行檔、伺服器在同一個 port 自動重新啟動，網頁等到新版上線就自動重新整理（已開的模型需重新載入）
- 新功能: 命令列 `lobj-view update`（下載並替換）與 `lobj-view update --check`（只檢查）；伺服器以 `--host 0.0.0.0` 對外開放時網頁預設不開放更新，請在伺服器上用這個指令
- 新功能: 啟動參數 `--allow-remote-update`：搭配 `--host 0.0.0.0` 時明確開啟，區網上的網頁也能按更新（預設關閉；開啟後任何能開網頁的人都能讓伺服器更新並重新啟動）
- 優化: 下載後先驗證大小與 GitHub 提供的 sha256，並試跑 `新檔 --version` 確認版本正確才替換；任何一步失敗都不動到原本的執行檔
- 已知限制: 需要能連上 github.com；執行檔所在資料夾要有寫入權限（例如裝在 Program Files 就不行）；GitHub 發佈後 Actions 還在建置時會顯示「還沒有這個平台的檔案，請過幾分鐘再試」；用 `cargo install` 從原始碼裝的也會被換成 Release 的預編譯檔
- 工程師筆記: 新增 `src/update.rs`：`/api/update`（GET 查詢，結果快取 10 分鐘，`?force=1` 略過；POST 更新，與副檔名關聯共用 `assoc::guard_with` 只允許本機 + `X-Lobj-Requested`；`--allow-remote-update` 時 `update::guard` 略過本機與 Host 檢查，但仍要 `X-Lobj-Requested`，重新啟動沿用原參數所以設定會保留）。ureq 3（rustls + ring）查 `releases/latest`，依 build.rs 傳入的 `LOBJ_VIEW_TARGET` 挑 asset（linux-gnu 對應 musl 版），zip / tar.gz 取出 `lobj-view(.exe)`，`self_replace` 換掉執行中的檔案。重新啟動：主迴圈的 `select!` 多等 `restart_requested()` → 清掉 `instance.txt` → 以相同參數加環境變數 `LOBJ_VIEW_RESTART=<pid>:<port>` 重新執行（Unix 用 `exec` 保留 pid；Windows 開子程序後結束，新程序以 sysinfo 等舊 pid 結束）→ 新程序沿用 port（`bind_retry`）、不開瀏覽器 #update #self_replace #ureq #restart

### 1.7.1
統整 1.6.1 ～ 1.6.2 的發佈版，細節請看下方各舊版本。
- 新功能: .zip 當資料夾用：檔案瀏覽裡的 .zip 顯示成 📦 資料夾，可點進去看裡面的模型檔，也可貼 `資料夾/a.zip/子資料夾/檔案.stl` 路徑（zip 裡的 zip 也可以）；原 .zip 不會被改動，第一次進入才在背景解壓到快取（1.6.1）
- 新功能: 太大的 zip 解壓或載入模型時，左側顯示「處理中… 名稱（N 秒）」與「取消」鈕，取消後不留半套檔案（1.6.1）
- 優化: 解壓只取模型檔與內層 zip；zip 被換掉會自動重新解壓；快取放系統 `lobj-view/zipcache`，超過 7 天沒用於下次啟動時清掉（1.6.1）
- 新功能: 左上角狀態列新增「伺服器」一列：人 / 分頁數、CPU、記憶體，有 NVIDIA 顯卡時另顯示 GPU；達 70% 變黃、90% 變紅（1.6.2）
- 已知限制: zip 內非 UTF-8 檔名（舊版 Windows 壓縮軟體的 Big5 / GBK）可能亂碼；加密 zip 無法開啟；「人」以來源 IP 計算，ssh -L 轉發只算一人
- 工程師筆記: 由 1.6.* 統整而來，僅調整版本號與版本紀錄，功能無變動；zip 實作在 `src/zipfs.rs`，伺服器狀態在 `src/stats.rs` 與 `instance.rs` 的 `tab_guard` #versioning #zip #stats

### 1.6.2
- 新功能: 左上角狀態列新增一列「伺服器」：目前有幾「人」/ 幾個分頁在使用、CPU 使用率、記憶體用量，伺服器有 NVIDIA 顯卡（`nvidia-smi`）時另顯示 GPU；達 70% 變黃、90% 變紅，滑鼠移上去看細節（lobj-view 本身的用量、顯卡型號與顯存）。覺得變慢時可以先看是不是伺服器忙
- 優化: 「人」以不同的來源 IP 計算；用 ssh -L 轉發的連線都來自 127.0.0.1，只會算成一人。GPU 是「伺服器」的，3D 繪圖用的是開瀏覽器那台電腦的 GPU，兩者不一定相同
- 工程師筆記: 新增 `src/stats.rs`（sysinfo）：背景執行緒每 3 秒取樣並快取，`/api/stats` 只讀快取，所以輪詢的人再多成本也固定；超過 20 秒沒人讀就暫停取樣；`nvidia-smi` 約每 6 秒一次、Windows 以 CREATE_NO_WINDOW 避免閃黑視窗，找不到就不再嘗試。`instance.rs` 的 `tab_guard(ip)` 以 `HashMap<IpAddr, 分頁數>` 記錄，伺服器改用 `into_make_service_with_connect_info` 取得來源位址。前端約每 5 秒輪詢（分頁隱藏時暫停）#stats #sysinfo #nvidia-smi #ConnectInfo
### 1.6.1
- 新功能: .zip 當資料夾用：檔案瀏覽裡的 .zip 會顯示成 📦 資料夾，點進去就能看到裡面的模型檔，也可以貼 `資料夾/a.zip/子資料夾/檔案.stl` 這種路徑，zip 裡的 zip 也可以；原 .zip 完全不會被改動（只讀取），第一次進入時才在背景解壓到快取，之後再進入是即時的
- 新功能: 太大的 zip 解壓要等時，左側會跳出「處理中… 名稱（N 秒）」提示與「取消」鈕，按下去就不會進去、也不會留下半套檔案，原本的畫面不變；載入模型時同樣可取消
- 優化: 解壓時只取模型檔（.lobj / .lobj2 / .stl / .obj / .ply）與內層 zip，其他檔案不解出來，更快也更省空間；zip 被換掉（大小或修改時間不同）會自動重新解壓
- 優化: 快取放在系統的 `lobj-view/zipcache` 資料夾，超過 7 天沒用會在下次啟動時自動清掉
- 工程師筆記: 新增 `src/zipfs.rs`（zip crate、deflate）：解壓到 `<key>.partial` 再改名、`AtomicBool` 取消旗標每個 chunk 檢查、同一 zip 以 per-key Mutex 避免重複解壓（等待者也可取消）、`enclosed_name` 擋路徑穿越、略過符號連結、總量 8 GB / 檔數 50000 上限。`lobj_api.rs` 的 `resolve` 回傳 `Resolved{real, virt, base}`，路徑穿過 zip 時以 lexical normalize 找出 zip 祖先再 `descend`（可巢狀）；列表 JSON 新增 `zips`。取消機制：前端 `AbortController` 中斷連線 → axum 丟棄 handler → `CancelOnDrop` 設旗標。前端 `withBusy`（400 ms 內完成不顯示提示）#zip #cancel #AbortController #spawn_blocking 詳見 261119m
- 已知限制: zip 內檔名若不是 UTF-8 旗標（舊版 Windows 壓縮軟體的 Big5 / GBK 檔名）可能顯示亂碼；加密 zip 無法開啟

### 1.5.1
統整 1.4.1 ～ 1.4.6 的發佈版，細節請看下方各舊版本。
- 新功能: 沒有 label 的模型（.stl / .obj / .ply，或 labels 全為 -1）載入後自動配色，優先挑畫面上還沒被用過的顏色；檔案自帶頂點色的預設疊加 0.2、保留原色（1.4.1）
- 新功能: 右側物件卡片新增 wire 核取方塊，顯示模型 mesh 的黑色邊線，隨 alpha 變化（1.4.2）
- 新功能: 新增 normal 核取方塊，在每個頂點畫出法向量；沒有法向量的檔案以計算出的頂點法向量顯示（1.4.3）
- 新功能: 新增 curv 核取方塊，以曲率上色（凸凹 / max |κ| / min |κ|），附色階與 κ 範圍；計算方式見 doc/curvature.md（1.4.4）
- 新功能: 曲率「截斷」百分位滑桿（p50–p100），即時調整色階範圍，雙擊回預設（1.4.5）
- 新功能: 曲率「平滑」滑桿（關、×1–×20），先平滑法向量再算曲率，壓掉口掃雜訊、保留牙齦線 / 牙尖（1.4.6）
- 工程師筆記: 由 1.4.* 統整而來，僅調整版本號與版本紀錄，功能無變動；曲率實作在 `web/src/curvature.ts`，物件屬性在 `props.ts`（`ObjProps.wire` / `normal` / `curvClip` / `curvSmooth`）#versioning #curvature #auto-color

### 1.4.6
- 新功能: curv 勾選後多一列「平滑」滑桿（關、×1–×20），算曲率前先把法向量與相鄰頂點平均幾次，壓掉口掃雜訊、保留牙齦線 / 牙尖這類較大尺度的凹凸；只影響曲率顏色，模型本身與 normal 線不變。放開滑桿才重算（18 萬頂點 ×5 約 0.8 秒），算過的次數會記住，切回去不必再算
- 工程師筆記: `curvature.ts` 的 `smoothNormals`（位置不動，只平滑法向量）；曾試先 Laplacian / Taubin 平滑頂點位置，但頂點沿切向漂移讓三角形變細長，|e| 變小反而讓 p99 從 6.1 升到 6.9，故改平滑法向量（×10 後 p99 6.1 → 1.4、p90 1.68 → 0.67；球面 ×10 仍為 1/R）。`ObjProps.curvSmooth`，曲率依次數快取於 `mesh.userData.curvBySmooth` #curvature #smoothing #normals

### 1.4.5
- 新功能: curv 勾選後多一列「截斷」滑桿（p50–p100），即時調整曲率色階範圍：凸凹模式 = ±|κ| 的該百分位，越小對比越強；max / min 模式 = 第 min(1, 100−p)–p 百分位，p99.5 即 Python 的 0.5%–99.5%。各模式分開記（預設凸凹 p90、max / min p95），雙擊滑桿回預設
- 工程師筆記: `curvature.ts` 快取各模式排序後的陣列（`Curvature.sorted`），拖滑桿只查表 + 重算顏色；`ObjProps.curvClip`、`DEFAULT_CLIP`；`curvatureColoring` 改以 `mode:clip` 為快取鍵 #curvature #percentile #slider

### 1.4.4
- 新功能: 右側物件卡片新增 curv 核取方塊，勾選後以曲率上色（取代 color），旁邊可選模式：凸凹（預設，紅 = 凸如牙尖 / 牙齒邊緣，藍 = 凹如牙齦線 / 窩溝，灰 = 平）、max |κ|、min |κ|；下方顯示色階與 κ 範圍（單位 1/mm，滑鼠移上去看對應曲率半徑）
- 工程師筆記: 新增 `web/src/curvature.ts`，移植 AppLabelTooth `compute_vertex_curvature_normal_variation_edge.py`（κ_edge = Δn·e / |e|²，每頂點取相鄰邊 |κ| 的 max / min），另加帶正負號的平均（signed）；球面測試得 κ = 1/R。不做 Python demo 的除標準差尺度正規化（保留物理單位）；口掃 mesh 的 κ 分佈尾巴很長，截斷改為 signed 取 |κ| 90 百分位、max / min 取 1%–95%（Python 為 0.5%–99.5%）。第一次勾選才計算並快取於 `mesh.userData.curv` #curvature #normal-variation #viridis

### 1.4.3
- 新功能: 右側物件卡片新增 normal 核取方塊，勾選後在每個頂點畫出法向量（藍色短線，長度為模型外接球半徑的 3%）；沒有法向量的檔案（.stl / .obj / .ply）以計算出的頂點法向量顯示
- 工程師筆記: `props.ts` 的 `ObjProps.normal` 與 `buildNormalLines`（每頂點一段 `LineSegments`，存於 `mesh.userData.normals`，第一次勾選才建立，`disposeMesh` 一併釋放）#normals #LineSegments

### 1.4.2
- 新功能: 右側物件卡片新增 wire 核取方塊，勾選後顯示該模型 mesh 的邊線（黑線）；邊線隨 alpha 透明度變化，取消選取再選回來設定仍保留
- 工程師筆記: `props.ts` 的 `ObjProps.wire`；邊線為 `WireframeGeometry` + `LineBasicMaterial` 的 `LineSegments`，第一次勾選才建立並掛在 mesh 底下（存於 `mesh.userData.wire`），`disposeMesh` 一併釋放；勾選時面材質加 polygonOffset 避免 z-fighting #wireframe #LineSegments #polygonOffset

### 1.4.1
- 新功能: 載入後若模型沒有 label（.stl / .obj / .ply，或 labels 全為 -1），自動配一個 color，並優先挑目前畫面上還沒被其他模型用過的顏色；同時載入的模型比色票多時才重複（挑用得最少的）。疊加比例：檔案自帶顏色（.ply / .obj 頂點色）預設 0.2，保留原色；沒有顏色預設 0.6；有 label 的維持 0.6。只配一次，之後你在物件卡片改的選擇不會被覆蓋
- 工程師筆記: `props.ts` 新增 `pickAutoColor`（色票排除 Gray，因為跟未標記的灰色太像）；後端 `/api/lobj/{name}` 回應加 `X-Lobj-File-Colors` 標頭（檔案本身有沒有顏色，後端依 labels 補的不算）；`main.ts` 的 `Loaded.unlabeled` 與 `autoColored` 集合，於載入完成、`applyProps` 之前決定顏色並重建物件面板 #auto-color #palette

### 1.3.1
統整 1.2.1 ～ 1.2.6 的發佈版，細節請看下方各舊版本。
- 新功能: 單一實例：`lobj-view <檔案或資料夾>` 會把路徑交給執行中的 lobj-view（網頁自動跳到該檔），沒有才自己啟動並開瀏覽器；`--new` 另起獨立實例、`--no-browser` 不自動開瀏覽器（1.2.2）
- 新功能: Windows 副檔名關聯：`lobj-view register | unregister | status` 與網頁「預設程式…」設定頁，只寫 HKCU、不需系統管理員，不會搶走其他程式的預設（1.2.3）
- 新功能: 註冊前記錄原狀，取消註冊時依記錄還原；曾被指定為預設時提示原本的預設程式（1.2.5）
- 新功能: 註冊後 lobj-view 出現在檔案右鍵「開啟檔案」清單，顯示為「lobj-view 3D 檢視器」並帶圖示；`register` 預設處理全部五種副檔名（1.2.6）
- 優化: Windows 執行檔與網頁分頁內嵌圖示（1.2.4）
- 優化: 新增 Windows 安裝文件（全程 cmd、預編譯），Ubuntu 安裝文件改為只用預編譯檔（1.2.1）
- 工程師筆記: 由 1.2.* 統整而來，僅調整版本號與版本紀錄，功能無變動；轉交走僅聽 127.0.0.1 的 IPC，網頁寫入端點檢查 Host 與 `X-Lobj-Requested` #versioning #single-instance #assoc

### 1.2.6
- 新功能: 註冊後，lobj-view 會出現在檔案右鍵「開啟檔案」清單（含「選擇其他應用程式」），顯示為「lobj-view 3D 檢視器」並帶圖示；.stl / .ply / .obj 即使已有其他預設程式也看得到
- 優化: `register` 不指定 `--ext` 時改為處理全部五種副檔名（只有沒有其他預設程式的才會成為預設，不會搶走別人的）；網頁設定頁預設全勾；移除 `--all`（不指定即全部）
- 工程師筆記: 新增 `HKCU\Software\Classes\Applications\lobj-view.exe`（`FriendlyAppName`、`shell\open\command`、`DefaultIcon`、`SupportedTypes`）與各副檔名的 `OpenWithList\lobj-view.exe`；備份多記 `HadOpenWithList`，取消註冊依序還原，最後一個副檔名取消時連同 Applications 與 ProgId 一併移除。用 `SHAssocEnumHandlers`（「開啟檔案」選單背後的 API）驗證清單 #assoc #open-with #Applications

### 1.2.5
- 新功能: 註冊前先記錄原狀（該副檔名的機碼原本是否存在、類別預設值、當時生效的預設程式），「取消註冊」改為依記錄**還原**：原本沒有的機碼刪除、原本有的值寫回。已註冊的副檔名會顯示「還原為：…」
- 優化: 若你曾在 Windows 設定把 lobj-view 指定為預設，還原時會提示原本的預設程式，請自己改回（UserChoice 有雜湊保護，程式無法代改）
- 工程師筆記: 備份存在 `HKCU\Software\lobj-view\AssocBackup\.ext`，已有備份時不覆蓋（避免把註冊後的狀態當成原狀）；1.2.4 以前註冊的沒有備份，取消註冊時只移除我們加的部分；最後一筆備份刪除時連同 `Software\lobj-view` 一併清掉 #assoc #backup #restore

### 1.2.4
- 優化: Windows 的 lobj-view.exe 內嵌圖示（`assets/lobj-view.ico`）：藍底圓角方塊上一顆貼著三角網格的牙齒，網格中幾個三角形塗上 label 色（呼應依牙齒標記上色）；16–256 共七種尺寸，16 / 24 px 改用沒有網格的簡化版以保持清晰，`assets/lobj-view.png` 為大圖；網頁分頁也使用同一個圖示（`web/public/favicon.ico`），檔案總管、工作列，以及註冊為預設程式後的 .lobj 等檔案都會顯示它
- 工程師筆記: 新增 `build.rs`（只在 Windows 目標以 `winresource` 嵌入圖示，需要 Windows SDK 的 rc.exe；找不到時只警告、不中斷建置）；`Cargo.toml` 的 `include` 加入 `build.rs` 與 `.ico`，`cargo install` 才編得起來 #icon #winresource #build-rs

### 1.2.3
- 新功能: Windows 副檔名關聯。`lobj-view register [--ext lobj,lobj2,stl,ply,obj | --all]`、`unregister`、`status`；不需要系統管理員（只寫 HKCU）。預設只處理 .lobj / .lobj2
- 新功能: 左側狀態列新增「預設程式…」設定頁，可勾選副檔名後註冊／取消註冊，顯示每個副檔名目前的預設程式，並可一鍵開啟 Windows「預設應用程式」設定
- 優化: .stl / .ply / .obj 已有其他預設程式時不會被搶走：只註冊為「開啟方式」候選，並提示到系統設定自己指定（Windows 10 的 UserChoice 有雜湊保護，程式無法靜默覆蓋）
- 工程師筆記: 網頁寫入端點只在 `--host` 為本機位址時啟用，並檢查 `Host`（擋 DNS rebinding）與自訂標頭 `X-Lobj-Requested`（觸發 CORS 預檢、擋 CSRF）；邏輯集中在 `assoc.rs`，CLI 與網頁共用。Linux / macOS 尚未支援 #assoc #registry #winreg

### 1.2.2
- 新功能: 單一實例。`lobj-view <檔案或資料夾>` 若發現已有執行中的 lobj-view，就把路徑交給它（根資料夾切到該檔所在資料夾並選取該檔、網頁自動跳過去）後結束；沒有才自己啟動，並自動開瀏覽器。為「雙擊 .lobj 開啟」鋪路
- 新功能: 新增 `--new`（另起獨立實例，不轉交也不登記）與 `--no-browser`（帶路徑啟動時不自動開瀏覽器）
- 優化: 已有網頁連著時不會再開新分頁；網頁以 `/api/events`（SSE）接收切換通知
- 工程師筆記: 根資料夾改為執行中可切換（`Shared.root`）。轉交走只聽 127.0.0.1 的獨立 IPC（`OPEN	<token>	<路徑>`），不放在 HTTP API，避免區網、CSRF、DNS rebinding 改到根資料夾；port 與 token 寫在 `<data_local_dir>/lobj-view/instance.txt`，以 `instance.lock` 處理同時啟動的競爭，殘留的登記檔以連線失敗判定作廢 #single-instance #ipc #sse

### 1.2.1
- 優化: 新增 Windows 安裝文件 `doc/windows-install-rust-and-binstall.md`，全程使用 cmd 與預編譯的 rustup / cargo-binstall（不需 MSVC、不需管理員權限），對應 Ubuntu 版
- 優化: Ubuntu 安裝文件改為只用預編譯檔：移除 `build-essential` 與 `cargo install cargo-binstall`，`cargo binstall` 加上 `--disable-strategies compile`
- 工程師筆記: cmd 貼上多行指令可能把下一行黏在前一行參數後（例如 `-ydel`），文件中每個指令獨立成區塊；已有 rustup 的機器執行 `rustup-init -y` 會順帶更新曾加過的 target（如 `x86_64-unknown-linux-musl`）#docs #windows #cmd

### 1.1.1
統整 0.0.1 ～ 0.0.11 的第一個正式發佈版，細節請看下方各舊版本。
- 新功能: 用瀏覽器開啟網址即可檢視 3D 牙模：預設 WebGPU，不支援時自動改用 WebGL2；單一執行檔，免裝 Node.js（0.0.1）
- 新功能: 可開啟 .lobj / .lobj2（依牙齒標記上色）、.stl、.obj、.ply 檔，含頂點顏色與數量統計（0.0.4、0.0.6、0.0.7）
- 新功能: 資料夾瀏覽（限制在 `--dir` 內）、路徑欄貼上路徑、檔案多選並同時顯示（0.0.5、0.0.8）
- 新功能: 右側「物件」面板，每個物件可調 alpha 透明度與 color 疊加（0.0.9）
- 新功能: 光源（固定／頭燈／三燈）、地面格線開關、五種主題（自動／淺／深／高對比淺／高對比深），選擇會被記住（0.0.9、0.0.10）
- 新功能: 左側狀態列顯示版本，點擊開啟版本紀錄視窗（0.0.9）
- 新功能: `--host 0.0.0.0` 自動改用 HTTPS，`lobj-view trust` 與 `/trust` 頁協助其他裝置信任本機 CA（0.0.2、0.0.11）
- 新功能: 預編譯執行檔（Linux x86_64/ARM、Windows、macOS Intel/Apple Silicon），可 `cargo binstall` 安裝（0.0.3）
- 優化: 世界座標改為 z 向上（CAD 慣用），格線與座標軸隨模型自動縮放（0.0.9）
- 優化: `lobj` 讀寫程式改為獨立 GitHub crate，單獨 checkout 本專案即可建置（0.0.11）
- 新功能: 版本紀錄視窗可切換「概要／細節」，預設只列發佈版（x.奇數.1）
- 工程師筆記: 由 0.0.* 統整而來，僅調整版本號與版本紀錄顯示，功能無變動 #versioning

### 0.0.11
- 優化: 本機 CA 憑證的主體改為 `O=ccu-cadcam`、`CN=ccu-cadcam lobj-view local CA`；從舊版升級後第一次啟動會自動重建 CA，所有裝置需重新匯入一次，舊的 `lobj-view` CA 可刪除
- 優化: `lobj` 讀寫程式改為 GitHub 上獨立的 crate（https://github.com/snowray712000/lobj ，tag v1.1.1），GitHub Actions 單獨 checkout 本專案即可建置
- 工程師筆記: `tls.rs` 新增 `ca.id` 標記檔，CA 主體（DN）變更時舊 CA 會被重建；不能只改 `ca_params()`，簽發伺服器憑證時 issuer DN 由它重建，與磁碟上舊 CA 不一致會使憑證鏈驗證失敗 #tls #rcgen #ca-id
- 工程師筆記: Cargo.toml 的 lobj 為 `git + tag` 相依，本機開發在上層 `rust-workspace/.cargo/config.toml` 用 `[patch]` 指回 `./lobj`（該檔不入版控）#cargo-patch #git-dependency

### 0.0.10
- 新功能: 狀態列新增「光源」下拉：固定（原本的光，不隨視角）、頭燈（光一直跟著眼睛位置，轉到哪看細節哪裡就亮）、三燈（眼睛＋左＋右各一盞）；選擇會記住
- 新功能: 狀態列新增「格線」checkbox，控制世界座標的地面格線顯示（預設關閉，選擇會記住；x-y-z 座標軸不受影響）
- 優化: 狀態列分成兩行，第二行放「光源」、「格線」與「主題」
- 工程師筆記: 跟隨型的燈為 DirectionalLight，每幀依相機 right/up/back 軸擺在 controls.target 周圍（距離 = 相機到目標點），切換時環境光降為 0.9、固定太陽光隱藏 #lighting #headlight #DirectionalLight

### 0.0.9
- 新功能: 畫面右側新增「物件」面板（預設展開，點標題可收合），每個已選檔案一張卡片，顯示頂點數、三角形數與標記數量
- 新功能: 每個物件可調 alpha 滑桿（0–1，預設 1），多個模型同時顯示時可調成半透明看到重疊處
- 新功能: 每個物件可選 color（Apple 系統色）；預設「原」＝不設定，維持牙齒標記色；選了顏色後以「疊加」滑桿決定與原色的混合比例（預設 0.6，1 = 完全換色）；取消選取再選回來時設定仍保留
- 新功能: 左側分成兩塊：上方狀態列「lobj-view @ccu-cadcam v版本 · server: ok · renderer: WebGPU」，點版本號開啟版本紀錄視窗（幾乎全畫面，Esc 或 ✕ 關閉）；下方「選擇檔案」半透明面板可收合（預設展開）
- 新功能: 狀態列最後新增「主題」下拉：自動（跟隨系統）、淺色、深色、高對比淺色、高對比深色；選擇會記住，介面、3D 背景與物件色調一起切換
- 優化: 左側不再顯示檔案資訊（移到右側物件卡片），只留路徑錯誤訊息；介面顏色改用 Apple 色票，不再有與背景難分辨的綠字
- 優化: 地面格線與 x-y-z 座標軸大小隨已載入模型自動調整，沒有模型時回到預設大小
- 優化: 世界座標改為 z 向上（CAD 慣用）：格線在水平面，預設從前方（-y）看向模型
- 工程師筆記: 新增 `web/src/props.ts`（alpha/color 套用）、`web/src/apple-color-ios.css`（複製自 FHLNUI `index/theme`，不手改）；屬性只存 CSS 變數名，套用時由目前主題解析；一律建立 color attribute、原色存 `orig`；alpha<1 時 `depthWrite=false` #theme #css-variables #alpha #three.js 261119e
- 工程師筆記: 新增 `/api/version`、`/api/versions`（`include_str!` 內嵌 doc/Versions.md，Cargo `include` 已加入）；格線 `niceCeil` 取 1/2/5×10ⁿ；z-up 需在建立 OrbitControls 前設 `camera.up`，GridHelper 旋轉 x 軸 90° #z-up #GridHelper #OrbitControls 261119e

### 0.0.8
- 新功能: 檔案清單可以多選：Ctrl（Mac 用 ⌘）點擊加選／取消，Shift 點擊選取範圍，一般點擊仍是只選一個
- 新功能: 選了多個檔案會同時載入並同時顯示在畫面上，相機自動對準全部模型；取消選取的檔案會從畫面移除
- 新功能: 資訊區會分檔列出各檔案的頂點、三角形與標記數量，單一檔案載入失敗不影響其他檔案
- 優化: 換資料夾時已選的檔案仍保留顯示；改 jaw 選單會重新載入所有已選檔案
- 工程師筆記: 純前端改動（`web/src/main.ts`）：`selected` / `loaded` 兩個 Map/Set 與 `syncSelection()` 做差異同步，後端 API 不變 #multi-select #three.js

### 0.0.7
- 新功能: 現在可以開啟 .obj 檔（支援多邊形面與頂點顏色），檔案清單也會列出 .obj
- 新功能: 現在可以開啟 .ply 檔（ASCII 與 binary 兩種格式皆可，含頂點顏色），檔案清單也會列出 .ply
- 優化: .obj / .ply 沒有牙齒標記，所以以「不確定」的顏色顯示；檔案本身若有頂點顏色則顯示該顏色
- 工程師筆記: 新增 `lobj/src/obj.rs`、`lobj/src/ply.rs`，`lobj::load` 依副檔名分派，僅能讀不能存；PLY 以 header 逐屬性消耗資料所以能跳過未知 element #obj #ply #BadObj #BadPly #binary_big_endian 詳見 261119d

### 0.0.6
- 新功能: 現在可以開啟 .stl 檔（支援 binary 與 ASCII 兩種格式），檔案清單也會列出 .stl
- 優化: .stl 沒有牙齒標記，所以整個模型以「不確定」的顏色顯示
- 工程師筆記: 新增 `lobj/src/stl.rs`，以長度 `84+50n` 判斷 binary（binary header 可能以 solid 開頭）、相同座標頂點合併、labels 全為 -1；`lobj::load` 對 .stl 直接走此模組，僅能讀不能存 #stl #binary-stl #ascii-stl 詳見 261119c

### 0.0.5
- 新功能: 檔案選擇改成資料夾瀏覽：清單最上方有 `..` 可回上一層，點資料夾可進入下一層
- 新功能: 路徑欄可直接貼上路徑（`/` 或 `\` 皆可，相對路徑或完整路徑都行），按 Enter 即跳到該資料夾；貼的是檔案就直接開啟
- 優化: 只能瀏覽 `--dir` 指定的資料夾以內，超出的路徑會被拒絕
- 工程師筆記: 後端 `resolve()` 以 canonicalize + starts_with 限制在 `--dir` 內，`/api/lobj?path=` 列出資料夾、`/api/lobj/{*path}` 讀子資料夾檔案 #path-traversal #axum 詳見 261119b

### 0.0.4
- 新功能: 現在可以開啟 .lobj / .lobj2 檔：啟動時用 `--dir` 指定資料夾，畫面左上角的 file 下拉選單選檔即可顯示，並依牙齒標記自動上色
- 新功能: 顯示頂點數、三角形數與各標記的數量；相機會自動對準模型
- 新功能: 舊格式 .lobj 若檔名沒有 upper / lower，可用畫面上的 jaw 選單指定上顎或下顎
- 優化: 原本的示範模型已移除
- 優化: README 更新目前版本說明，新增 `--dir` 選項與開啟 .lobj 的使用說明
- 工程師筆記: 新增共用 crate `lobj/`（自 tech-rust 移植）；後端 `/api/lobj`、`/api/lobj/{name}?jaw=` 以 .lobj binary stream 傳遞，labels 一律 FDI、缺 colors 由後端補；前端 `web/src/lobj.ts` 解析 #lobj #axum #binary-stream 詳見 261119a
- 工程師筆記: `#hud` 的 `pointer-events: none` 會讓內部下拉選單無法點擊，需對 select 另設 auto #css #pointer-events 261119a
- 工程師筆記: lobj 以 `../lobj` 路徑相依，現有 GitHub Actions 單獨 checkout 會建置失敗，發佈前需處理 #github-actions #path-dependency 261119a

### 0.0.3
- 新功能: 現在有 Linux（x86_64、ARM）、Windows、macOS（Intel、Apple Silicon）的預編譯執行檔，可直接到 GitHub Releases 下載
- 新功能: 可用 `cargo binstall lobj-view --git https://github.com/snowray712000/lobj-view` 直接安裝，不需要在本機編譯
- 優化: README 新增安裝說明；新增「GitHub 發佈流程」與「Ubuntu 用 rustup 安裝最新 cargo 與 cargo-binstall」兩份教學（doc 資料夾）
- 優化: 已實測在 Ubuntu 執行伺服器，Windows、Mac 的瀏覽器以 HTTPS 連線可正常使用
- 工程師筆記: GitHub Actions（cross 建 Linux musl、runner 原生建 Windows/macOS）+ Cargo.toml 的 `[package.metadata.binstall]` 對應 Release 檔名；tag 必須是 `v<版本>` #github-actions #cross #cargo-binstall 詳見 261118e

### 0.0.2
- 新功能: 使用 `--host 0.0.0.0` 時自動改用 HTTPS，區網內其他電腦的瀏覽器也能使用 WebGPU
- 新功能: 新增 `lobj-view trust` 指令，自動產生憑證並顯示其他裝置的信任步驟；加上 `--install` 可直接匯入本機信任清單（Windows、macOS）
- 新功能: 伺服器提供 `/trust` 說明頁與 `/ca.crt` 下載，其他電腦、手機可直接取得憑證
- 新功能: 可用 `--http` / `--https` 強制選擇連線方式，`--cert` / `--key` 使用自備憑證，`--san` 加入額外名稱
- 優化: 新增 README.md，說明區網使用、各系統匯入憑證步驟與常見問題（macOS 要選「系統」鑰匙圈、匯入後要完全重開瀏覽器）
- 工程師筆記: rcgen 本機 CA + 伺服器憑證，rustls/ring + axum-server；憑證存 data_local_dir/lobj-view/tls。#tls #rcgen #ring #secure-context 詳見 261118c 261118d
- 工程師筆記: 加入 ring 後無法從 Windows 交叉編譯 Linux musl（缺 C 編譯器） #musl #ring #cc-rs 詳見 261118c

### 0.0.1
- 新功能: 建立 lobj-view 檢視器雛形，執行後用瀏覽器開啟網址即可看到 3D 畫面（目前是示範模型，尚無法開啟 .lobj 檔）
- 新功能: 預設使用 WebGPU 繪圖，瀏覽器不支援時自動改用 WebGL2，畫面左上角會顯示目前使用哪一種
- 新功能: 預設的 port 被佔用時會自動改用其他 port，並在啟動時印出網址與遠端連線（ssh -L）的提示
- 新功能: 可用 `--host`、`--port` 指定監聽位址與 port
- 工程師筆記: axum + rust-embed 單一執行檔；web/dist 需先 build 並隨 crate 發佈（Cargo.toml include）。#rust-embed #WebGPURenderer #secure-context 詳見 261118a
- 工程師筆記: 畫布尺寸為 0 時 WebGPU 會報 texture size empty，已用 ResizeObserver 跳過繪製 #WebGPU #ResizeObserver 261118a
- 優化: 可打包成單一執行檔，複製到其他電腦（含 Ubuntu）直接執行，不需另外安裝 Node.js 或前端檔案
- 工程師筆記: Linux 版以 `x86_64-unknown-linux-musl` + rust-lld 從 Windows 交叉編譯，靜態連結不依賴 glibc #musl #cross-compile #rust-lld 詳見 261118b
