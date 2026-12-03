# TODO

## 重要
- [x] lobj 讀寫：共用 crate `../lobj`（自 tech-rust 移植，含 tests）；前端 `web/src/lobj.ts` 對應解析
- [x] 後端 `GET /api/lobj`、`GET /api/lobj/{name}[?jaw=]`（`--dir` 指定資料夾），以 .lobj binary stream 傳遞；labels 一律 FDI、缺 colors 由後端補
- [x] 瀏覽器內實機確認畫面（使用者已確認可用；修正了下拉選單被 pointer-events 擋住的問題，見 261119a）
- [ ] 0.0.7（含 0.0.6、0.0.5、0.0.4）尚未打 tag / 推送發佈（專案未 git init；CI 需先解決 lobj 路徑相依）
- [x] 檔案選擇改為資料夾瀏覽（`..`、點資料夾、貼路徑，限制在 `--dir` 內，見 261119b）
- [ ] 資料夾瀏覽尚未在瀏覽器實機操作驗證（只有單元測試與 build）
- [ ] 後端依 CAD/CAM 需求處理 mesh 後，結果以 .lobj 串流回前端（POST 路徑尚未做）
- [x] CI 單獨 checkout 時 `lobj` 路徑相依無法建置：已改為 git 相依（tag v1.1.1），本機以上層 `.cargo/config.toml` 的 `[patch]` 改用 `../lobj`；尚未實際跑一次 GitHub Actions 驗證
- [ ] tech-rust 的 src/lobj 與 `../lobj` 目前是兩份拷貝，之後讓 tech-rust 改用 path 相依
- [ ] 建立 git 版本控制（目前專案尚未 git init）
- [x] 驗證 release build（Windows、Linux musl 單一執行檔皆可獨立執行，見 261118b）
- [ ] 驗證 `cargo install --git`（從原始碼編譯）與 `cargo package` 的 web/dist 是否正確帶入；`cargo binstall` 已驗證可用

- [x] 實機驗證 HTTPS：Windows 本機與區網 Mac mini 皆成功（見 261118d）
- [x] 反向測試：Ubuntu（無畫面）當 server、Windows / Mac 當 client，HTTPS 皆可使用（見 261118e）
- [x] Linux 單一執行檔：改走 GitHub Actions + cross，已可建出 Linux / Windows / macOS（見 261118e）

## 次要
- [ ] 姿態正規化（2.0.2，261203b）：curl 抽測各資料集約 30 檔，瀏覽器內的面板、新物件位置與「?」說明尚未實機操作；批次已有 `pose-dir`（2.0.3，poses.csv 含原點與三軸）；前處理尚未讀取它
- [x] 資料修正：`/home/shared/訓練原始資料` 的 741 檔 label 左右相反（ACom / BCom 全部上顎 + 10 個下顎），已用 `swap-lr`（2.0.4）對換，重跑 `pose-dir` 全為 ok；原檔備份在 `/home/shared/訓練原始資料_lr_backup`，確認無誤後可刪
- [ ] 姿態正規化後續（規劃第 2–7 步）：誤差指標與 csv、無 label 的 SVD 基準、局部掃描裁切產生器、AI 對齊、混合微調、接進前處理
- [ ] 整理頁刪除（1.22.2，261130a）：後端用 curl 實測，瀏覽器內的按鈕、Delete 鍵與確認視窗尚未實機操作；刪除直接移除，沒有垃圾桶 / 復原
- [ ] 整理頁多選與 Ctrl+X / C / V（1.22.1，261127d）：後端用 curl 實測（含跨磁碟），瀏覽器內的多選、快捷鍵、剪下變淡尚未實機操作
- [ ] 跨磁碟搬移沒有進度條（大資料夾會等很久）；多項目執行到一半失敗時，已完成的不還原；跨磁碟不保證保留擁有者
- [ ] 貼上目前只支援資料夾與 zip，尚不能選取一般檔案；遇到同名只回 409，沒有「覆蓋 / 合併 / 重新命名」選項
- [ ] `--admin`（1.20.1）目前沒有任何驗證；之後要加 SSO 登入，登入後才開放管理操作（更新、壓縮、同步、刪除、轉檔、輸出 stat.csv）；區網實機尚未操作驗證
- [ ] 1.8.4 每檔 jaw（261120a）與 1.8.5「轉 lobj2」（261120b）：API 已用真實檔實測（日期保留、同名拒絕、缺標頭 403），卡片 jaw 選單與轉檔視窗尚未在瀏覽器實機操作；批次轉檔、非 Windows 的建立時間尚未支援
- [ ] 1.8.1 線上更新（261119o）：Windows 已實測 1.6.9 → 1.7.1；Linux / macOS 的 `exec` 重新啟動與 tar.gz 解壓尚未實機驗證；1.8.1 → 下一版要等有更新的 Release 才能實測
- [ ] 1.6.2 伺服器狀態列（261119n）：GPU（nvidia-smi）與多人計數尚未實機驗證；AMD / Intel GPU 未支援
- [ ] zip 當資料夾（1.6.1，261119m）只有單元測試與一次瀏覽器取消實測；尚未用真實的大型 zip（含中文檔名）操作
- [ ] zip 內檔名非 UTF-8（Big5 / GBK）的處理；加密 zip 的提示
- [ ] 解壓進度（目前只有已經過秒數，沒有百分比）
- [ ] 0.0.9 的右側物件面板、左側分塊、主題切換、z-up 與格線自動大小，只有 build / cargo check 通過，尚未在瀏覽器實機操作驗證（261119e）
- [ ] 主題預設值待使用者試用後決定（目前為「自動：跟隨系統」）
- [ ] 資料不是 z-up 時（例如 y-up 的 .obj / .stl）可考慮加「上方向」切換
- [ ] 版本紀錄視窗只做簡易渲染（標題與項目），未支援完整 markdown
- [ ] 物件面板可再加：顯示 / 隱藏、自訂顏色（color picker）
- [x] 曲率截斷百分位滑桿（1.4.5，261119l）
- [x] 曲率：先平滑法向量再算（1.4.6，261119l）
- [ ] 用真實 .stl / .obj / .ply 檔在瀏覽器實機確認（目前只有單元測試，見 261119c、261119d）
- [ ] .ply 改善：ASCII 內容非 UTF-8 時的錯誤訊息不準確；list 數量異常大時未防護（261119d）
- [ ] 視需要支援寫出 .obj / .ply，或讀取 .mtl 材質（目前只能讀幾何）
- [ ] 視需要支援寫出 .stl（目前只能讀）
- [ ] 格式確定後，考慮把 lobj 讀寫拆成獨立 crate 以便共用
- [ ] 命令列直接指定檔案：`lobj-view model.lobj`
- [ ] 監看檔案變更並自動重新載入畫面
- [x] 實測遠端 `ssh -L` 使用流程與 `--host 0.0.0.0` 模式（ssh -L 可用；0.0.0.0 會失去 WebGPU，符合預期）
- [ ] 實測 WebGL2 退回路徑與 `npm run dev` 開發流程
- [x] GitHub Actions 發佈流程（多平台 build、tag 自動 release）已完成，說明見 doc/github-cross-compile.md
- [ ] 視需要加入 release profile（strip / lto）縮小執行檔
- [ ] 尚未實測 macOS / Windows 的 release 檔（只驗證了 Linux x86_64 用 binstall 安裝）；aarch64 Linux 也未實測
- [ ] release 檔未簽章；macOS 下載的執行檔可能被 Gatekeeper 擋，需要時再處理
