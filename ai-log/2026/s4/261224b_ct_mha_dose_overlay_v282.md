# CT 分頁：.mha 讀取與劑量疊圖（2.8.2）

- 需求：「幫 lobj-view 的 CT 分頁加上 .mha 讀取和劑量疊圖」。測試資料 DoseRAD2026（`ct.mha` / `mr.mha` + 540 個 `dose/Dose_B*_CP*.mha`）。
- 決定：劑量檔以檔名含 `dose` 認定（影像與劑量都是 float，內容分不出）；切片重排成和 DICOM 相同方向，前端幾何不用分兩套；劑量另外取樣，格點可不同。
- 相加為等權重（資料沒有 MU），介面與說明有標示。
- 驗證：cargo test、npm run build；headless Chromium 操作 CT / MR、相加、單一射束段、游標讀值、DICOM 序列不受影響。CP045（gantry -90°）射束由病人右側打入，和資料集定義一致。
- 使用者自行測試回覆「測 ok」（沒有說明測了哪些項目）。
- 踩到的坑：加 `data-help` 按鈕時 `ct-help.ts` 的 `TOPICS` 與三種語言章節要一起加，否則整頁 JS 丟例外、序列載不出來（型別檢查抓不到）。
- 開發時資料夾原叫 `photon`，期間改名為 `DoseRAD2026`。
- 開發時的自動測試未涵蓋：3D 等值面 / 體繪製 / 放療示意開 `.mha`（測試環境無 GPU）、zip 內的 `.mha`、平板觸控、英文 / 越南文未校對。
- 未做：DICOM RTDOSE 不在這個疊圖裡（仍在「放療示意」）。
