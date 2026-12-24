# lobj-view

用瀏覽器檢視 `.lobj`（帶 label 的二進位 3D 物件）檔案的小工具。單一執行檔，內含前端，執行後用瀏覽器開網址即可，不需安裝 Node.js。

> 目前版本 2.9.1：統整 2.8.* 為發佈版：整理頁直接列出 `.md` `.txt` `.json` `.csv` `.xlsx` 並可雙擊預覽；CT 分頁可開 `.mha`（MetaImage）影像，並把劑量 `.mha` 疊在切面上（只供研究觀察，不可用於臨床）。以下為 2.8.* 細節。2.8.2：CT 分頁可開 `.mha`（MetaImage）影像，並把劑量 `.mha` 疊在切面上（單一射束段或整組相加，只供研究觀察，不可用於臨床）。以下為 2.8.1：整理頁不用勾「所有檔案」就列出 `.md` `.txt` `.json` `.csv` `.xlsx`，雙擊用接近視窗寬度的對話框預覽（Markdown 排版顯示、txt / json 純文字、csv / xlsx 表格，xlsx 多個工作表時先選；表格最多 2000 列、200 欄，不套用 Excel 的數字格式）；修正沒選到 zip 時也顯示「zip 操作」列。以下為 2.7.1：統整 2.6.* 為發佈版：新增「CT」分頁（`/ct`）顯示 DICOM 影像——MPR 三平面與 MIP / MinIP / 平均投影、3D 等值面（可匯出 .ply）與 3D 體繪製、放療示意（RTPLAN / RTDOSE）與「簡化劑量」（Collapsed cone / Pencil beam / Monte Carlo 等模型，只供教學，不可用於臨床）、新手教學；3D 功能需要 WebGPU。整理頁「壓縮資料夾」新增排除規則（語法同 `.gitignore`），並修正長資料夾名稱讓清單位移、雙擊進不去。以下為 2.6.* 細節。2.6.14：修正整理頁選到很長的資料夾名稱時，操作列換行讓清單位移、雙擊進不去。以下為 2.6.13：整理頁的「壓縮資料夾」新增排除規則（語法同 `.gitignore`，例如 `**/pydosert/`），可勾選不分大小寫。以下為 2.6.12：「簡化劑量」新增「Monte Carlo」模型（在 GPU 上逐顆模擬光子與電子）。以下為 2.6.11：「簡化劑量」新增 Collapsed cone（預設）與「Pencil beam＋密度縮放」兩個模型，肺部明顯改善。以下為 2.6.10：「簡化劑量」新增 Pencil beam 模型（預設；參數只由射束品質 TPR20/10 決定，不用 RTDOSE 擬合）。以下為 2.6.9：「簡化劑量」新增輸出校正（用 LUNG003 擬合 ×1.098，預設開啟），在另外兩個病例上高劑量區差 +1.3% / +3.7%。以下為 2.6.8：「簡化劑量」新增「含側向散射」模型（可和原本的「基本」切換）：劑量分布形狀更接近 RTDOSE，絕對值偏低約 6–9%。以下為 2.6.7：「放療示意」新增「簡化劑量」（試作）：用計畫的角度、MLC、MU 在 GPU 上估算單一控制點或整個計畫的劑量，並和 RTDOSE 比較（只供教學，不可用於臨床）。以下為 2.6.6：CT 分頁新增「放療示意」（試作，需要 WebGPU）：讀 RTPLAN / RTDOSE，畫出弧形照射、MLC 射束形狀與劑量區。以下為 2.6.5：CT 分頁新增「3D 體繪製」（試作，需要 WebGPU）。以下為 2.6.4：CT 分頁加上新手教學（各控制項旁的「?」）。以下為 2.6.3：CT 分頁新增「3D 等值面」（GPU marching cubes，需要 WebGPU），可匯出 .ply 並在檢視分頁開啟。以下為 2.6.2：CT 分頁新增 MPR 三平面與 MIP / MinIP / 平均投影。以下為 2.6.1：新增「CT」分頁（`/ct`）顯示 DICOM 影像（未壓縮、單一影格；`.zip` 內的 `.dcm` 也可）。以下為 2.5.3：新增 `lobj-view --start` / `--stop`（啟動腳本內嵌在執行檔裡，不用另外下載）、`--get-start` 可展開腳本。以下為 2.5.2：發佈包新增啟動腳本（Linux / macOS：`start.sh` / `stop.sh`；Windows：`start.ps1` / `stop.ps1` 與 `.bat` 啟動器）。以下為 2.5.1：統整 2.4.* 為發佈版：檢視頁右側面板新增「簡化網格」（QEM〔Garland & Heckbert 1997〕、頂點叢集〔Rossignac & Borrel 1993〕、OoCS〔Lindstrom 2000〕三種方法；QEM 可選邊界保護 / label 保護；結果存成同資料夾的 `<檔名>_simp<面數>.lobj2`，沒登入時只顯示在記憶體、不寫檔），產生新物件後作用中物件自動切到新物件；姿態正規化新增第二個模型 IOS-Normalizer（Federico 2026，內嵌 ONNX）；網頁登入（單一管理密碼）取代 `--admin`、`--host` 可同時監聽多個位址、新增 `start.sh` / `stop.sh`；整理分頁的檔案可選取並與資料夾混合複選、一次刪除；檔案長按（或右鍵）選單新增「刪除檔案」。以下為 2.4.4：檢視頁右側面板新增「簡化網格」（原始 QEM，後端 Rust + faer；可選邊界保護 / label 保護與配對距離 t；結果存成同資料夾的 `<檔名>_simp<面數>.lobj2`，之後可再簡化 / downsample / 姿態正規化）；檔案長按（或右鍵）選單新增「刪除檔案」（先確認，只在本機或 `--admin` 開放）。以下為 2.3.1：統整 2.2.* 為發佈版：檢視、整理、轉 lobj2、統計四個分頁（含「瀏覽…」對話框）的檔案 / 資料夾可長按（平板也能用，右鍵亦可）跳出功能選單，第一項「複製完整路徑」；資料夾、.zip、「..」改為雙擊進入；檢視頁右側物件清單每列新增 ×（從目前檢視移除，不刪檔案）；新增命令列 `lobj-view curvature-dir`（後端批次計算每頂點凸凹曲率，輸出 `.curv.npy` 與 `curvature.csv`）。以下為 2.2.* 細節。2.2.4：檢視、整理、轉 lobj2、統計四個分頁（含「瀏覽…」對話框）的檔案 / 資料夾可長按（平板也能用，右鍵亦可）跳出功能選單，第一項「複製完整路徑」（一律用 /）。2.2.3：新增命令列 `lobj-view curvature-dir`，後端批次計算每頂點凸凹曲率（平滑、截斷百分位可調），輸出 `.curv.npy` 與 `curvature.csv`。2.2.2：資料夾、.zip、「..」改為雙擊進入（檢視頁、瀏覽對話框、轉 lobj2、統計頁，與整理頁、Windows 習慣一致）。2.2.1：檢視頁右側物件清單每列新增 ×（從目前檢視移除此物件，不刪檔案）。2.1.1：統整 2.0.* 為發佈版：姿態正規化——檢視頁「姿態正規化」與「AI 姿態」（內嵌 ONNX 模型，不需要 Python；可計算 / 套用 / 接受 / 退回），命令列 `pose-dir`、`swap-lr`、`pose-eval`、`crop-dir`、`pose-ai`。以下為 2.0.* 細節。2.0.11：AI 姿態改用 Rust 內嵌模型（ONNX + tract，不需要 Python）：檢視頁「AI 姿態」新增「計算 AI 姿態」按鈕，命令列 `lobj-view pose-ai <資料夾>` 批次產生 sidecar 與 `poses_ai.csv`。2.0.10：姿態正規化試作第 7 步（接進前處理）：`pose-ai/infer.py` 對任意 .lobj2 / .lobj / .stl 推論 AI 姿態，在網格旁寫 sidecar `<檔名>.pose.json`（4×4 矩陣，不改網格）與 `poses_ai.csv`；檢視頁「姿態正規化」新增「AI 姿態」區塊，可套用、接受 / 退回（寫回 sidecar）。2.0.9：姿態正規化試作第 5 步（AI 對齊）：新專案 `pose-ai/`（DGCNN 從全口或局部掃描預測整個牙弓的標準座標系，輸出 `--pred` csv）；`pose-eval` 新增 `--subset`（只評估清單內的檔）與 `--out`（輸出資料夾）。2.0.8：姿態正規化試作第 4 步（局部掃描產生器）：新增命令列 `lobj-view crop-dir`，從有 label 的全口 .lobj2 裁出前牙 / 象限 / 後牙 / 隨機連續 k 顆的局部掃描（含 5 mm 牙齦，座標不動）並輸出 `crops.csv`（含整個牙弓的 GT 座標系）；`pose-eval` 新增 `--crops`，在局部掃描上評估各方法。2.0.7：姿態正規化試作第 3 步（無 label 的 SVD 基準）：「姿態正規化」新增「穩健」勾選（用全部網格時，封閉模型改看平坦底座判斷牙尖方向、去掉底座那半邊重算），`pose-eval` 新增方法 `pca-robust` 與 `pca-teeth-d<mm>`（牙齒遮罩往牙齦多切幾 mm 時的誤差）。2.0.6：新增命令列 `lobj-view pose-eval <資料夾>`，評估姿態正規化方法的誤差（以只用牙齒 label 的結果當 GT，含隨機旋轉，輸出 `pose_eval.csv` 與 `pose_eval_summary.csv`）。2.0.5：「姿態正規化」的「?」說明新增用顏色目測 label 左右（預設配色 2、3 象限亮、1、4 象限暗，正規化後應 −x 亮、+x 暗）與 `swap-lr` 修正方式。2.0.4：新增命令列 `lobj-view swap-lr`，把 .lobj2 的 FDI label 左右對換（1x↔2x、3x↔4x、5x↔6x、7x↔8x）；給 `poses.csv` 時只換 verdict = swap 的檔並先備份。2.0.3：新增命令列 `lobj-view pose-dir <資料夾>`，對所有 .lobj2 批次做姿態正規化並輸出 `poses.csv`（label 左右檢查判定 ok / swap / check、U 形擬合、標準座標系的原點與三軸）。2.0.2：「姿態正規化」改為解剖方向（z = 頭頂：下顎牙尖朝上、上顎朝下；y = 朝前；x = 病人右側），演算法改成面積加權 PCA ＋ 法向量定牙尖方向 ＋ 二次曲線擬合 U 形定前後，可勾選「只用牙齒」或用全部網格（沒有 label 的 .stl 等也能用），並顯示 label 左右檢查。2.0.1：檢視頁右側面板新增「姿態正規化」試作（產生轉到標準姿態的新物件，附「?」說明）。以下為 1.31.1 細節。1.31.1：統整 1.30.* 為發佈版：檢視頁右側面板的 downsample 新增多種採樣方法（面積+隨機、頂點 FPS、面積+FPS、面積+Yuksel〔Poisson-disk / blue noise〕），可調過採樣倍數與「法向角」條件（避免牙縫兩側互相擠掉採樣點）；可下載 / 清空 `downsamples.csv`、第一個模型載入後就顯示 downsample 區塊；downsample 與 curv 旁新增「?」說明（各方法適用情境、來源論文、曲率公式與用法，中 / English / Tiếng Việt）；修正 Linux 上 zip 內路徑接 `..` 會顯示「找不到路徑」。以下為 1.30.* 細節。1.30.7：curv（曲率上色）旁新增「?」說明（公式、來源論文、三種模式、平滑與截斷怎麼用）。1.30.6：downsample 標題與「方法」旁新增「?」說明（各方法適用情境、演算法來源論文與用法）。1.30.5：downsample 可下載 / 清空 `downsamples.csv`，第一個模型載入後就顯示 downsample 區塊。1.30.4：downsample 新增「法向角」條件（法向量夾角過大的兩點互不排擠，避免牙縫兩側互相擠掉採樣點）。1.30.3：downsample 新增「面積+Yuksel」（面積加權過採樣後以 Yuksel 加權樣本淘汰取得 Poisson-disk 分布）。1.30.2：downsample 新增「頂點 FPS」與「面積+FPS」（面積加權過採樣後做最遠點採樣，可調過採樣倍數）。1.30.1：downsample 新增「面積+隨機」（依三角形面積在三角形內均勻取點，label 取所在三角形重心座標最大的頂點）。1.29.1：統整 1.28.* 為發佈版：資料集統計 `/stat` 能辨識「矯正 case」（每顎只讀第一個檔，統計表與 `stat.csv` 多 `ortho`）、新增上 / 下顎檔案數（`upper_files` / `lower_files`）、在資料集上一層可併入各子資料夾的 `stat.csv`（逐層彙整）、統計完自動輸出 `stat.csv`、標題旁有「?」說明視窗；檢視頁右側面板新增 downsample 採樣試作（隨機頂點，後端 Rust，產生點雲物件並附加到 `downsamples.csv`）。以下為 1.28.* 細節。1.28.5：檢視頁右側面板新增 downsample（採樣試作，後端 Rust 實作，產生點雲物件並附加到 `downsamples.csv`）。1.28.4：統計頁新增「?」說明視窗。1.28.3：在資料集上一層按「統計」會併入各子資料夾已有的 `stat.csv`（可逐層彙整），`stat.csv` 的 `dataset_name` 每列各自保留，並移除「輸出 stat.csv」按鈕（統計完自動輸出）。1.28.2：資料集統計新增上 / 下顎「檔案數」（統計表與 `stat.csv` 的 `upper_files` / `lower_files`），乳牙 FDI 病例數為 0 時不顯示。1.28.1：資料集統計 `/stat` 新增「矯正 case」辨識（同顎多個非 study 檔、或檔名含 stage / step 時，每顎只讀第一個檔；統計表與 `stat.csv` 多 `ortho`），並在統計完成後自動輸出 `stat.csv`。1.27.1：統整 1.26.* 為發佈版：改名（處理檔名 / 資料夾名、重新命名、遮蔽 / 還原）不動修改時間；壓縮 / 解壓縮 zip 會記錄並還原修改時間；檢視頁與整理頁的檔案清單可依名稱或修改日期排序（漸增 / 漸減）；整理頁新增資料夾「校正日期」（依裡面內容，從最裡層起把資料夾修改日期設成最後 / 最早的日期）。以下為 1.26.* 細節。1.26.3：整理頁新增資料夾「校正日期」（依裡面內容，從最裡層起把資料夾修改日期設成最後 / 最早的日期）。1.26.2：檢視頁與整理頁的檔案清單可依名稱或修改日期排序（漸增 / 漸減）。1.26.1：整理頁的「處理檔名」/「處理資料夾名」、重新命名資料夾與遮蔽 / 還原名稱，只改名稱不動修改時間（所在資料夾的修改時間維持原樣）。1.25.1：統整 1.24.* 為發佈版：整理頁新增「新增資料夾」、可用滑鼠拖放移動（拖到資料夾、「..」或「↑ 上一層」，Ctrl＝複製）、標題列有紫色「?」說明視窗（含 regex capture 用法）；「處理檔名」/「處理資料夾名」執行後對話框不再自動關閉（可連續套用多個規則）；切換分頁時沿用目前資料夾；檢視頁左上角的分頁切換列獨立成第 1 列，並拿掉狀態列的「server: ok」。以下為 1.24.* 細節。1.24.6：整理頁新增「?」說明視窗（含 regex capture 用法）。1.24.5：整理頁可拖放移動（拖到資料夾、「..」或「↑ 上一層」，Ctrl＝複製）。1.24.4：整理頁新增「新增資料夾」。1.24.3：切換分頁時沿用目前資料夾。1.24.2：檢視頁左上角的分頁切換列獨立成第 1 列，並拿掉狀態列的「server: ok」。1.24.1：整理頁「處理檔名」/「處理資料夾名」執行後對話框不再自動關閉（可連續套用多個規則，作用資料夾固定），「取消」改為「關閉」。1.23.2：修正整理頁按「處理檔名」會把工具列的層數重設為 1。1.23.1：統整 1.22.* 為發佈版：整理頁可複選資料夾與 zip（Ctrl / Shift 單擊、Ctrl+A），用 Ctrl+X / Ctrl+C / Ctrl+V 剪下、複製、貼上（跨磁碟搬移保留修改時間）；可刪除所選資料夾 / zip（空資料夾直接刪，非空先確認）；刪除搬到「資料夾操作：」列，zip 與資料夾操作列加上標籤。以下為 1.22.* 細節。1.22.3：刪除移進資料夾操作列並加上列標籤。1.22.2：整理頁可刪除所選資料夾 / zip。1.22.1：整理頁複選與 Ctrl+X/C/V。以下為 1.21.1 與 1.20.* 細節。1.21.1：統整 1.20.* 為發佈版：新增 `--admin`（區網可用管理操作）、整理頁 `/organize`、「拿掉這層」可指定層數並先預覽衝突、遮蔽 / 還原名稱（與 no_user_info.py 相容）、「處理檔名」與「處理資料夾名」（regex 規則、預覽、可指定層數、記住規則）、解壓縮 zip、重新命名資料夾。以下為 1.20.* 細節。1.20.12：新增「處理資料夾名」（同一套 regex 規則處理子資料夾名稱）。1.20.11：檔名預覽有顏色（取代前 / 後 / 副檔名）。1.20.10：檔名規則 regex 不分大小寫。1.20.9：「處理檔名」對目前資料夾操作，記住上次規則，往上一層可沿用。1.20.8：整理頁新增獨立的「處理檔名」（regex 規則、預覽、可指定層數，不需密碼）。1.20.7：遮蔽名稱可選「檔名處理」（不動 / 一併編碼 / regex 取代或保留規則，可儲存，含預覽）。1.20.6：新增「整理」頁 `/organize`（壓縮 / 解壓縮 / 同步 / 刪除 zip、重新命名、拿掉這層、遮蔽名稱從主畫面搬到這裡；遮蔽時檔名內的資料夾名稱一併處理），各頁最上方有切換列。1.20.5：「拿掉這層」先跳出預覽清單（含不符合的路徑）再確定。1.20.4：「拿掉這層」可指定層數（一次拿掉底下第 N 層）；新增「遮蔽名稱 / 還原名稱」（病患資料夾名稱以密碼遮蔽，與 no_user_info.py 相容）。1.20.3：選取資料夾後可「重新命名」或「拿掉這層」（把裡面的項目移到上一層並刪掉空資料夾）。1.20.2：選取 .zip 後新增「解壓縮」按鈕（解到同層）。1.20.1：新增 `--admin`。1.19.1：新增資料集統計頁 `/stat`：每個子資料夾視為一個病例，統計有無上 / 下顎與各 FDI 的病例數與百分比（可轉置），可輸出 `stat.csv`、資料夾已有 `stat.csv` 時直接載入（可「重新產生」），也可「下載 .csv」。以下為 1.18.* 與 1.17.1 細節。1.18.3：`/stat` 新增「下載 .csv」。1.18.2：`/stat` 顯示統計結果、可載入既有 `stat.csv`。1.18.1：新增 `/stat`（輸出 `stat.csv`）。1.17.1：新增命令列 `lobj-view convert-dir <資料夾>` 與網頁版批次轉檔頁 `/to-lobj2`，把 .lobj 批次轉成 .lobj2（可包含次目錄、可刪除已轉過的舊 .lobj）。以下為 1.16.* 細節。1.16.5：`/to-lobj2` 新增「包含次目錄」。1.16.1：新增命令列 `convert-dir` 批次把資料夾下的 .lobj 轉成 .lobj2。1.15.1：選擇檔案區新增「壓縮資料夾」（把目前資料夾壓成同層的「資料夾名.zip」，有進度列）；選取 .zip 後可「解壓縮」（1.20.2，解到同層）、「同步到…」另一台電腦（rsync over ssh，可瀏覽遠端資料夾，可選「背景執行（tmux）」、關掉 ssh 也不中斷，背景工作清單可停止 / 清除已結束）或「刪除」。以下為 1.14.* 細節。1.14.4：同步視窗新增「背景執行（tmux）」：rsync 在本機的 detached tmux session 裡跑，關掉 ssh、網頁或重啟 lobj-view 都不會中斷；視窗內的「背景工作」清單顯示進度、完成 / 失敗，可停止，也可用 `tmux attach -t lobj-sync-…` 查看（需要安裝 tmux，Windows 不支援）。1.14.3：壓縮資料夾與同步到另一台電腦都有進度列（壓縮顯示百分比，同步顯示百分比與傳輸速度）。1.14.2：選取磁碟上的 .zip 後可「同步到…」另一台電腦（rsync over ssh：輸入 user@host，可瀏覽並選擇遠端資料夾；有 ssh-agent 或免密碼金鑰不必輸入密碼，否則在密碼欄輸入金鑰密碼或登入密碼，不會儲存）或「刪除」；資料夾 / .zip 改為單擊選取、雙擊進入。1.14.1：選擇檔案區新增「壓縮資料夾」按鈕，把目前資料夾（含子資料夾，不分副檔名，略過符號連結）壓成同層的「資料夾名.zip」，用來傳到另一台電腦（只在本機模式可用，不會觸發下載；同名已存在會先問是否覆蓋）。1.13.3：開發（debug）建置預設 port 8079、release 預設 8080，可與已安裝的穩定版同時執行。1.13.2：修正右側設定面板原本對所有物件一起生效的問題，現在 alpha、color、wire、normal、curv 只改「作用中物件」。1.13.1：選擇檔案區新增「瀏覽…」資料夾選擇對話框（左側常用位置 / 釘選 / 最近，右側列出資料夾與檔案，按「開啟」切換主畫面資料夾；可拖曳右下角改大小、◐ 滑桿調透明度）。1.12.2：左側檔案清單單擊＝加選 / 取消（不清掉已載入的）、Shift 單擊範圍選取、雙擊＝只開這一個。1.12.1：右側面板改為共同設定 + 物件清單（h 隱藏 / s solo）。1.11.1：介面支援多語言（預設中文，狀態列的「lang」按鈕可切換成 English / Tiếng Việt，選擇會記住）。版本號旁的「檢查更新」可一鍵更新到 GitHub 最新版並自動重新啟動（見「更新」）。可用 `--dir` 指定根資料夾，在畫面左側瀏覽子資料夾或貼上路徑來開啟 `.lobj` / `.lobj2` / `.stl` / `.obj` / `.ply`（可多選同時顯示），依 label 上色；右側「物件」面板上方是作用中物件的設定（資訊、jaw、轉 .lobj2 顯示點選的作用中物件；alpha、color 含自訂色、wire / normal / curv 只對作用中物件生效、各物件各自記住），下方物件清單每列有 h（隱藏）/ s（solo：有 solo 時其他模型 alpha 最高 0.5）核取方塊，點檔名切換作用中物件並短暫顯示其 AABB（沒有 label 的模型載入後會自動配色，盡量不重複；可勾選 wire 顯示黑色邊線、normal 顯示頂點法向量、curv 以曲率上色（凸凹 / max / min，可先平滑、可用滑桿調截斷百分位）），計算方式見 [doc/curvature.md](doc/curvature.md)；另有光源（固定 / 頭燈 / 三燈）、正交投影、單面繪製（左上狀態列 checkbox，預設關閉）、主題（淺 / 深 / 高對比）切換與 z 向上的世界座標。

## 安裝

預編譯執行檔（Linux x86_64 / aarch64、Windows、macOS Intel / Apple Silicon）由 GitHub Actions 建置，發佈在 repo 的 Releases。

### 方法 A：`cargo binstall`（推薦，免編譯）

```bash
cargo binstall lobj-view --git https://github.com/snowray712000/lobj-view
```

會下載對應平台的 Release 檔，裝到 `~/.cargo/bin`（Windows 為 `%USERPROFILE%\.cargo\bin`）。
尚未安裝 cargo / cargo-binstall 的使用者（皆使用預編譯檔，免編譯）：
- Ubuntu 見 [doc/ubuntu-install-rust-and-binstall.md](doc/ubuntu-install-rust-and-binstall.md)（不用 `apt install cargo`，改用 rustup）。
- Windows 見 [doc/windows-install-rust-and-binstall.md](doc/windows-install-rust-and-binstall.md)（全程 cmd 指令，不需 MSVC、不需管理員權限，ssh 到 Windows 也適用）。

### 方法 B：`cargo install`（從原始碼編譯）

```bash
cargo install --git https://github.com/snowray712000/lobj-view
```

需要 Rust 1.85 以上與 C 編譯器（Ubuntu：`sudo apt install build-essential`）；不需要 Node.js（`web/dist` 已提交）。

### 方法 C：直接下載

到 Releases 下載 `lobj-view-v<版本>-<target>.tar.gz`（Windows 為 `.zip`），解壓縮後把執行檔放進 PATH。

發佈流程（GitHub Actions cross-compile）見 [doc/github-cross-compile.md](doc/github-cross-compile.md)。

### 更新

1.8.1 起可以直接從網頁更新：版本號旁的「檢查更新」在有新版時會變成綠色「⬆ 有新版 vX」，點開後按「更新到 vX 並重新啟動」即可——會下載這個平台的 Release 檔、驗證後替換執行檔，伺服器在同一個 port 重新啟動，網頁自動重新整理。

```bash
lobj-view update --check   # 只檢查
lobj-view update           # 下載並替換（執行中的 lobj-view 要重新啟動才會換成新版）
```

- 網頁更新預設只在伺服器監聽本機（預設 `127.0.0.1`）時可用；`--host 0.0.0.0` 時請在伺服器上用 `lobj-view update`，或加上 `--allow-remote-update` 啟動，讓區網上的網頁也能按更新（開啟後任何能開這個網頁的人都能讓伺服器更新並重新啟動，請只在信任的網路使用）。
- 需要能連上 github.com，且執行檔所在資料夾有寫入權限；剛推 tag 時 Actions 還在建置，會提示稍後再試。
- 1.7.1 以前的版本沒有這個功能，要先用上面任一種方法裝一次 1.8.1。

## 快速開始（本機使用）

## 簡化網格

檢視頁右側面板的「簡化網格」（downsample 下方）減少網格的三角形數。目前方法是 Garland & Heckbert 1997 的原始 QEM（Quadric Error Metrics）：每個頂點累加周圍三角形平面的誤差二次式 Q，反覆收縮代價 v̄ᵀ(Q1+Q2)v̄ 最小的邊（最佳位置 v̄ 以 faer 的 LU 解 3×3 線性系統，不可逆時改選兩端點或中點）。

- **目標面數**：簡化到不超過此數量（有些邊會造成法向量翻轉或破壞流形而不能收縮，實際數量可能略多）。
- **t（配對距離）**：0 = 只收縮網格的邊；> 0 = 距離小於 t 的兩點（即使不相連）也可配對合併。
- **邊界保護**：開放邊界（例如牙齦切面的邊緣）加重權重的懲罰平面，邊界點只能沿邊界滑動。
- **label 保護**：不同 label 的點不合併，交界上的點不漂移（牙 / 牙齦、牙與牙的交界不被磨平）。沒有 label 的模型不顯示。兩個保護都取消 = 原始 QEM。
- 結果由後端存成同資料夾的 `<檔名>_simp<面數>.lobj2`（已存在則加 `_2`、`_3`…）並自動選起來；label / 顏色取自離新位置最近的原始頂點。zip 內的檔案不能簡化（請先解壓縮）。只在伺服器監聽本機位址或登入後才寫檔；沒登入的遠端仍可簡化，但不寫檔，結果只存在目前頁面的記憶體中（重新整理後消失）。
- API：`POST /api/simplify`（沒寫入權限時回 `saved:false` 與頂點 / 三角形 / `src` 索引，而非 `new_path`），body `{ path, jaw?, method: "qem", target, threshold?, protect_boundary?, protect_label? }`。

## 批次姿態正規化

```bash
lobj-view pose-dir <資料夾> [--whole-mesh]
```

對資料夾（含子資料夾）下所有 `.lobj2` 做姿態正規化（同檢視頁的「姿態正規化」），輸出 `<資料夾>/poses.csv`，並在終端機列出「第一層資料夾 × 上下顎」的判定統計。每列一個檔：`verdict` 依 label 左右檢查 `lr_deg` 判定——`ok`（< 30°）、`swap`（> 150°，label 左右相反，該用左右交換工具）、`check`（中間，需人工看）、`no-lr`（沒有兩側的牙）、`error`；`fit_warn = 1` 表示 U 形擬合殘差比 > 0.7、前後方向不確定；`ox..oz`、`xx..zz` 是標準座標系的原點與三軸（原座標下），前處理可直接用 p' = [x·(p−o), y·(p−o), z·(p−o)]。預設有牙齒 label 時只用牙齒，`--whole-mesh` 一律用全部網格。

## 姿態正規化誤差評估

```bash
lobj-view pose-eval <資料夾> [--methods pca-all,pca-robust,pca-teeth,pca-teeth-d1] [--pred <csv> ...] [--rot 1] [--seed 0] [--tol-deg 10] [--crops full,ant,q-r,q-l,post-r,post-l,rand3] [--gum-mm 5] [--subset <清單>] [--out <資料夾>]
```

以「只用牙齒 label」的正規化結果當正確答案（GT；label 左右檢查不是 ok、或 U 形擬合不確定的檔不列入），評估其他方法算得多準。每個檔做 trial 0（原姿態）與 `--rot` 次隨機旋轉 + 平移（由路徑與 `--seed` 決定，可重現），方法在轉過的網格上計算後轉回原座標比較。內建方法：`pca-all`（拿掉 label、用全部網格，基準線）、`pca-robust`（同 `pca-all`，加上封閉模型看平坦底座、去底座重算）、`pca-teeth`（同 GT 算法，應為 0 誤差，用來檢查流程）、`pca-teeth-d<mm>`（只用牙齒，再加上與牙齒測地距離 ≤ mm 的牙齦，例如 `pca-teeth-d1`：模擬 AI 牙齒分割往牙齦多切一圈，看 SVD 對遮罩誤差有多敏感）。`--pred` 可給外部預測（欄位同 `poses.csv`：`path`、`ox..zz`，原始座標），之後 AI 的輸出用這個格式就能直接比較。

輸出 `<資料夾>/pose_eval.csv`（每檔 × 方法 × trial 一列：`up_deg` / `fwd_deg` 為 z / y 軸夾角，> 90° 即正負號翻轉〔`flip` 欄〕；`up_axis_deg` / `fwd_axis_deg` 不管正負號；`rot_deg` 為整體旋轉誤差；`dx dy dz t_mm` 為 GT 座標系下的原點差；`pass` = rot_deg < `--tol-deg`）與 `pose_eval_summary.csv`（方法 × 裁切 × 第一層資料夾 × 上下顎：通過率、翻轉率、中位數 / p90 / 最大值），終端機列出合計。

`--crops`（預設 `full`）在局部掃描上評估：每個檔依裁切種類（見下節）裁出局部網格，方法在局部網格上算，GT 仍是整個牙弓的座標系（含原點）。`rand<k>` 每個 trial 換一段牙。`--pred` 的 key：`full` 用 `path`，裁切用 `path#種類`（例如 `a/lower.lobj2#q-l`）。

`--subset` 給一個文字檔（每行一個相對於資料夾的路徑，例如 AI 的驗證集 `val_files.txt`），只評估這些檔；`--out` 指定輸出 csv 的資料夾（預設是資料夾本身，評估子集時建議另外指定，以免蓋掉全資料集的結果）。AI 對齊（第 5 步）見 `../pose-ai/README.md`。

## 局部掃描產生器

```bash
lobj-view crop-dir <資料夾> --out <輸出資料夾> [--crops ant,q-r,q-l,post-r,post-l,rand3,rand5] [--gum-mm 5] [--rand-n 1] [--seed 0]
```

從有 FDI label 的全口 `.lobj2` 裁出臨床常見的局部掃描，存成 `<輸出資料夾>/<來源相對路徑去掉副檔名>__<種類>.lobj2`（座標不動，label 保留），並輸出 `crops.csv`（`path`、`src`、`crop`、`jaw`、保留的牙號 `teeth`、頂點 / 三角形數，以及**整個牙弓**的 GT 座標系 `ox..zz`——局部掃描的正確答案就是把它放回全牙弓的位置）。裁切種類：`full`（不裁）、`ant`（前牙，兩側 1–3 號）、`q-r` / `q-l`（病人右 / 左象限）、`post-r` / `post-l`（右 / 左後牙 4–8 號）、`rand<k>`（隨機連續 k 顆，缺牙跳過，`--rand-n` 份）。牙齦 = 沿網格與保留牙齒測地距離 ≤ `--gum-mm` 的牙齦，不會長進沒選到的鄰牙；少於 2 顆牙或 GT 不可靠的檔略過。輸出資料夾不能在來源資料夾裡面。

## label 左右對換

```bash
lobj-view swap-lr <poses.csv 或 .lobj2 ...> [--backup <資料夾>] [--dry-run]
```

把 `.lobj2` 的 FDI label 左右對換（1x↔2x、3x↔4x，乳牙 5x↔6x、7x↔8x），只改 label 那段 bytes，其它內容不動。給 `pose-dir` 產生的 `poses.csv` 時，只處理 `verdict = swap` 的檔，動手前會重新檢查（現在已經是 ok 的跳過，所以重跑不會換回去），並預設把原檔備份到 csv 所在資料夾旁的 `<資料夾名>_lr_backup`（保留相對路徑、已有的備份不覆蓋）；直接給 `.lobj2` 則不檢查、直接對換（有 `--backup` 才備份）。換完再跑一次 `pose-dir` 確認。

## 批次轉 .lobj2

```bash
lobj-view convert-dir <資料夾> [--dry-run] [--delete-old]
```

資料集統計：開 `http://localhost:8080/stat`，選資料集資料夾（每個子資料夾一個病例），統計上 / 下顎與 FDI 並輸出 `stat.csv`（統計完自動輸出，只限本機；矯正 case 每顎只讀第一個檔並標記 `ortho`）。結果以「項目 × 病例數 / %」顯示，預設直式（手機），「⇄ 轉置」切成橫式（電腦）；資料夾已有 `stat.csv` 就直接載入，按「重新產生」才重新讀取 `.lobj2`。「⬇ 下載 .csv」把目前顯示的資料下載成 `stat-{資料集名稱}.csv`（存在瀏覽器那台電腦）。

網頁版：啟動後開 `http://localhost:8080/to-lobj2`，瀏覽資料夾、勾選檔案後轉換，也能一鍵刪除「已有 .lobj2 的 .lobj」（只限本機）。

命令列遞迴轉換資料夾下檔名明確含 `upper` / `lower` 的 `.lobj` 為同名 `.lobj2`；無法判斷上下顎的略過。預設保留原檔。

```bash
lobj-view
```

開啟印出的網址（release 版預設 `http://localhost:8080`，開發（debug）版預設 `http://localhost:8079`；port 被佔用會自動往上找）。

| 選項 | 說明 |
|---|---|
| `--host <IP>` | 監聽位址，預設 `127.0.0.1` |
| `-p, --port <N>` | 偏好的 port，release 預設 8080、debug 預設 8079 |
| `-d, --dir <資料夾>` | 提供 `.lobj` / `.lobj2` / `.stl` / `.obj` / `.ply` 的資料夾（可瀏覽其子資料夾，但不能超出此資料夾），預設目前資料夾 |
| `[PATH]` | 要開啟的檔案或資料夾；已有執行中的 lobj-view 就交給它，否則啟動並自動開瀏覽器（見「單一實例」） |
| `--new` / `--no-browser` | 另起獨立實例 / 帶 PATH 時不自動開瀏覽器 |
| `--admin` | 已淘汰、無效（會印警告）。改為在網頁右上方「登入」，登入後才有管理權限（見「登入與管理權限」） |
| `--allow-remote-update` | 監聽非本機位址時也允許網頁觸發線上更新（預設關閉，見「更新」） |
| `--http` / `--https` | 強制使用 HTTP / HTTPS（見下） |
| `--cert <pem> --key <pem>` | 自備憑證 |
| `--san <名稱或IP>` | 額外寫入憑證的名稱（可重複） |

## 開啟 .lobj

```bash
lobj-view --dir path/to/models
```

畫面左側有狀態列（版本、server、renderer、主題，以及一列伺服器資源：幾人 / 分頁、CPU、記憶體、有 NVIDIA 顯卡時的 GPU；點版本號可看版本紀錄）與「選擇檔案」面板（可收合）：點資料夾進入下一層、點 `📁 ..` 回上一層，也可貼上路徑（`/` 或 `\` 皆可，相對或 `--dir` 底下的絕對路徑）後按 Enter；路徑不可超出 `--dir`。`.zip` 檔會顯示成 📦 資料夾，點進去就能直接看裡面的模型（原 zip 不會被改動，第一次進入時在背景解壓到快取；太大可按左側「處理中」提示的「取消」中斷）。點檔案即載入；Ctrl（⌘）點擊加選、Shift 點擊範圍選取，可同時顯示多個檔案。

右側「物件」面板（可收合）每個已選檔案一張卡片，顯示頂點數、三角形數與各 label 數量，並可調整：

- **alpha**：0–1，預設 1；多個模型重疊時調成半透明。
- **color**：預設「原」（不設定，維持 label / 頂點顏色）；選 Apple 系統色後，用「疊加」滑桿決定與原色的混合比例（1 = 完全換色）。

- `.lobj2` 的 label 是 FDI；舊 `.lobj` 是 arch_index，需要知道上顎或下顎。上 / 下顎的判定（暫時作法）：左側「選擇檔案」的 regex 輸入框（預設 `upper;_u_;u\d+-;ur`，以 `;` 分隔、不分大小寫）——檔名符合任一個就是 upper，否則 lower；檔案清單每個 `.lobj` / `.stl` / `.ply` / `.obj` 前面的綠色 `up` / `lo` 就是目前的判定結果；若判定與檔名字面矛盾（例如判成 upper 但檔名含 `lower`）改顯示紅色 `er`（滑鼠移上去看實際判定）（regex 語法錯誤的段落會略過並讓輸入框變紅）。`.stl` / `.ply` / `.obj` 的判定用於轉 `.lobj2`（見下）。個別檔案可在右側物件卡片的 jaw 選單覆蓋（卡片 > regex）。每個 `.lobj` / `.stl` / `.ply` / `.obj` 的卡片上有「轉 lobj2」鈕：跳出確認視窗（預設「轉換後刪除舊檔」，也可選保留），在同資料夾存成同主檔名的 `.lobj2`（只改副檔名；`.stl` / `.ply` / `.obj` 沒有 label，轉出的 labels 全是 -1）。`.lobj2` 載入後會看牙位 label 判斷上 / 下顎，沒有牙（例如 labels 全是 -1）就退回檔名 regex 判定，清單標記與卡片的 jaw 一行都會顯示，新檔的建立 / 修改 / 存取時間與舊檔相同；同名 `.lobj2` 已存在時不會覆蓋，zip 內的檔案不能轉，且只在伺服器監聽本機位址時可用。
- 檔案若沒有頂點顏色，後端會依 label 補上。
- API（前後端以 `.lobj` 二進位串流傳遞，labels 一律 FDI）：`GET /api/lobj`（列表）、`GET /api/lobj/<檔名>[?jaw=upper|lower]`。

## 單一實例（開檔交給執行中的 lobj-view）

```bash
lobj-view path/to/model.lobj
```

- 已有 lobj-view 在跑：把這個檔案交給它（根資料夾切到該檔所在的資料夾並選取，網頁自動跳過去），這個程序隨即結束；若沒有任何網頁連著，會自動開瀏覽器。
- 沒有：啟動伺服器，根資料夾為該檔所在的資料夾，並自動開瀏覽器（`--no-browser` 可關）。
- `--new` 另起獨立實例。交接走只聽 `127.0.0.1` 的 IPC 加 token（`<data_local_dir>/lobj-view/instance.txt`），不經 HTTP，區網上的人無法切換你的資料夾。
- 同時開多個檔案（例如檔案總管多選）時，目前只會顯示最後一個。

### 雙擊檔案就開啟（Windows）

```bash
lobj-view register            # 全部五種副檔名
lobj-view register --ext stl,obj   # 只處理指定的
lobj-view status              # 各副檔名目前由誰開啟
lobj-view unregister          # 取消註冊並還原成註冊前的樣子
```

也可以在網頁左側狀態列按「預設程式…」勾選後註冊。只寫目前使用者的登錄（`HKCU`），不需要系統管理員。

- 註冊後 lobj-view 會出現在檔案右鍵「開啟檔案」（與「選擇其他應用程式」）的清單，五種副檔名都有。
- `.lobj` / `.lobj2` 若沒有其他程式佔用，會直接成為預設。
- `.stl` / `.ply` / `.obj` 通常已有預設程式，Windows 10 不允許程式自行覆蓋，只會註冊成「開啟方式」候選；請到「設定 > 預設應用程式」自己指定。
- 註冊前會先記錄原狀（登錄 `HKCU\Software\lobj-view\AssocBackup`），`unregister` 依記錄還原；若你曾在系統設定把 lobj-view 指定成預設，會提示原本的預設程式，需自己改回。
- 網頁的變更功能只在監聽本機位址時可用（`--host 0.0.0.0` 時停用），CLI 不受影響。
- Linux / macOS 尚未支援。
- 檔案圖示：Windows 的 exe 內嵌 `assets/lobj-view.ico`（多尺寸；`assets/lobj-view.png` 為大圖），註冊後 `.lobj` 等檔案會顯示它；若沒立刻更新，重開檔案總管或清除圖示快取。

## 為什麼需要 HTTPS

畫面預設使用 WebGPU，瀏覽器只在 **secure context** 提供它：`localhost` 或 `https`。
所以從區網其他電腦用 `http://192.168.x.x` 連線時只能退回 WebGL2（畫面左上角的狀態列會顯示目前用哪一種）。

因此 `--host` 設為非本機位址（例如 `0.0.0.0`）時，程式會**自動啟用 HTTPS**，並用自己產生的「本機 CA」簽發憑證。
每台要連線的電腦只要**匯入一次這個 CA**，之後不會再有警告；區網 IP 改變時憑證會自動重簽，不必重新匯入。

> 注意：`--host 0.0.0.0` 會對區網開放，且**沒有任何驗證**。只在可信任的網路使用。

## 區網使用步驟（半自動）

### 1. 在執行伺服器的機器上

```bash
lobj-view trust --install
lobj-view --host 0.0.0.0
```

- `trust` 會產生 CA 與伺服器憑證（存放位置見下）並印出涵蓋的 IP / 名稱。
- `--install` 同時把 CA 匯入**這台機器**的信任清單（Windows、macOS；Linux 請參考下方手動步驟）。
- 本機不需要下載 `ca.crt`，**但執行完後請完全重新啟動瀏覽器**，否則仍會看到憑證警告。
- 不加 `--install` 只產生憑證並印出說明。
- 啟動後會列出 `https://<區網IP>:<port>` 網址。

### 2. 在其他要連線的電腦／手機上

1. 瀏覽器開 `https://<伺服器IP>:<port>/trust`（第一次會有憑證警告，選擇繼續）。
2. 下載 `ca.crt`（`/ca.crt`）。
3. 依系統匯入為「受信任的根憑證授權單位」：

| 系統 | 步驟 |
|---|---|
| Windows | 雙擊 `ca.crt` → 安裝憑證 → 目前使用者 → 「將所有憑證放入以下存放區」→ 受信任的根憑證授權單位。或：`certutil -user -addstore Root ca.crt` |
| macOS | 雙擊 `ca.crt`，鑰匙圈**選「系統」**（不要用預設的「登入」或「本機項目」，否則會出錯），輸入本機登入密碼 → 開啟該憑證 → 信任 → 「永遠信任」 |
| Linux 桌面 | Chrome/Edge：設定 → 隱私權和安全性 → 安全性 → 管理憑證 → 授權單位 → 匯入。Firefox：設定 → 隱私權與安全性 → 憑證 → 檢視憑證 → 授權單位 → 匯入 |
| Android | 設定 → 安全性 → 加密與憑證 → 安裝憑證 → CA 憑證 |
| iOS | 開啟 `ca.crt` → 安裝描述檔，再到 設定 → 一般 → 關於 → 憑證信任設定 開啟完全信任 |

4. **完全重新啟動瀏覽器**，再開 `https://<伺服器IP>:<port>`。

> CA 主體為 `O=ccu-cadcam`、`CN=ccu-cadcam lobj-view local CA`。從舊版（主體只有 `lobj-view`）升級後，第一次啟動會自動重建 CA，**所有裝置需重新匯入一次**，舊的 `lobj-view` CA 可在憑證管理員中刪除。

### 常見坑

- 匯入後仍有警告 → 瀏覽器沒有完全重開（關掉所有視窗再開）。
- macOS 匯入時出錯 → 鑰匙圈要選「系統」並輸入登入密碼。
- 連的網址不在憑證涵蓋範圍（例如新的 DNS 名稱）→ 用 `--san 名稱` 重新啟動，憑證會自動重簽（CA 不變，不需重新匯入）。
- 伺服器重新產生 CA（刪過憑證目錄）→ 所有裝置需重新匯入新的 CA。
- Windows 上用 `curl` 驗證私有 CA 要加 `--ssl-no-revoke`。
- **Firefox 開 `/trust` 只有「進階」、沒有「接受風險並繼續」**，錯誤碼 `SEC_ERROR_BAD_SIGNATURE`（Edge 卻正常）：
  - 原因：Firefox 勾選了「允許 Firefox 自動信任您安裝的第三方根憑證」（`security.enterprise_roots.enabled`），因此也會採用 Windows 憑證庫裡的 CA。若那裡留有**同名但金鑰不同的舊 CA**（例如伺服器重新產生過 CA），簽章驗不過，Firefox 視為不可略過的錯誤。
  - 作法：到 設定 → 隱私權與安全性 → 憑證，**取消勾選**「允許 Firefox 自動信任您安裝的第三方根憑證」，重新整理即會出現「接受風險並繼續」。
  - 根治：在 Windows 用 `certmgr.msc`（目前使用者）與 `certlm.msc`（本機電腦）刪掉舊的同名 CA，再依上表匯入新的 `ca.crt`，之後可把該選項勾回來。
  - 若按過「繼續」，Firefox 會記成永久例外（設定 → 憑證 → 檢視憑證 → 伺服器），匯入正確 CA 後建議刪除該例外。

## 憑證存放位置

`trust` 會印出實際路徑。Windows 為 `%LOCALAPPDATA%\lobj-view\tls\`，檔案：

| 檔案 | 說明 |
|---|---|
| `ca.crt` | CA 公開憑證（可散布給其他裝置） |
| `ca.key` | CA 私鑰，**不要外流** |
| `server.crt` / `server.key` | 伺服器憑證與私鑰（有效 1 年，快到期或位址變動時自動重簽） |
| `server.san` | 上次簽發涵蓋的名稱清單 |

## 遠端的另一種作法：ssh 轉發

不想匯入憑證時，可讓伺服器保持預設的本機監聽，再由使用者端轉發：

```bash
ssh -L 8080:localhost:8080 <伺服器>
```

然後在本機開 `http://localhost:8080`（`localhost` 本身就是 secure context，有 WebGPU）。

## 建置

`lobj` 讀寫程式是 GitHub 上的 [lobj](https://github.com/snowray712000/lobj)（`Cargo.toml` 以 git tag 相依，一般建置會自動下載）。若本機同層有 `lobj` 資料夾想直接改它，可在上層資料夾建立 `.cargo/config.toml`：`[patch."https://github.com/snowray712000/lobj"]` 加上 `lobj = { path = "lobj" }`。

```bash
cd web && npm install && npm run build   # 先建前端（輸出 web/dist）
cd .. && cargo build --release           # 前端會嵌入執行檔
```

`cargo install` 的安裝端不需要 Node.js，但發佈前必須先 build 好 `web/dist`。
注意：TLS 使用 `ring`，含 C 程式碼，從 Windows 交叉編譯 Linux musl 需要 C 編譯器，請用 GitHub Actions 建置（見 [doc/github-cross-compile.md](doc/github-cross-compile.md)）。

## 開發時

```bash
# 在 lobj-view 目錄下
cargo run -- --dir --host 0.0.0.0
```

## 登入與管理權限

- 網頁右上方（頁面切換列旁）有「登入」。登入後的權限等同過去的 `--admin`：自動更新、壓縮、同步、刪除、轉檔、輸出統計等原本只限本機的操作（副檔名關聯仍只限本機，瀏覽範圍仍限 `--dir`）。沒登入時，原本就能做的事照常能做。
- 只有一組管理密碼，預設 `admin`（請改掉）。只存 argon2 雜湊（`~/.config/lobj-view/admin.json`）。改密碼：用 `./start.sh` 輸入，或啟動時設環境變數 `LOBJ_VIEW_ADMIN_PASSWORD`。
- 非本機來源登入必須走 HTTPS；連續輸錯 5 次，該 IP 鎖 1 分鐘；session 閒置 12 小時逾時。
- `--host` 可重複或用逗號分隔，同時監聽多個位址（例如 `--host 127.0.0.1,192.168.1.5`，同一個 port）。

## start.sh / stop.sh

不想另外下載腳本時，直接用內嵌版：`lobj-view --start`（參數與 `./start.sh` 相同，例如 `lobj-view --start -y --port 8081`）、`lobj-view --stop`；「上次的輸入」記在設定資料夾的 `start.env`（Linux `~/.config/lobj-view/`，只有一份）。`lobj-view --get-start [資料夾]` 把腳本展開出來可自行修改；內嵌版沒有 `--dev`。Windows 為 PowerShell 腳本，參數用 PowerShell 寫法（`lobj-view --start -Yes -Port 8081`）。

`./start.sh` 在 tmux 的 detached session（預設名稱 `lobj-view`）裡啟動，逐項詢問模式、dir、host（可多選，例如 `1,3`；列出本機所有 IPv4 與 `0.0.0.0`）、port、管理密碼，每項都有預設值（上次的輸入，記在 `.start.env`；沒有時 dir = 執行時所在資料夾、host = 127.0.0.1）。`-y` 全用預設；tmux session 若已是 Pane is dead 會直接清掉。dev 模式（`--dev`）在前景跑 `cargo run --release`，預設 port 8079、不用 tmux，不會和 8080 的 tmux 實例衝突。也可 `--dir` `--host` `--port` `--name` `--restart`。`./stop.sh` 停止。
