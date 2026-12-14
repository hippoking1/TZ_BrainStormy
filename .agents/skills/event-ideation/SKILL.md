---
name: event-ideation
description: >-
  管理「活動金頭腦」點子庫並產出完整活動流程企劃（以慈濟活動如浴佛節、七月吉祥月、歲末祝福、新芽獎學金、PaGamO／Pogam 環保防災競賽為主，亦涵蓋通用社區活動）。
  適用四種情境：(1) 快速記錄零散活動點子或會議靈感；(2) 定期整理、去重合併與多維度分類 Google Sheets 中的待整理點子（含 /automation 排程）；
  (3) 依活動場合檢索舊點子、跨場合 Remix 並產出完整 Run-of-Show 活動流程表回寫供 Web App 下載；(4) 活動後回寫成效與踩雷復盤。
---

# 活動金頭腦（Event Ideation & Planning）

將團隊散落的靈感轉化為可檢索、可跨場合重組的活動資產，並以 **Google Sheets（透過 `gsheets` CLI）** 為零成本共享中樞，銜接 Web App 收件、展示與下載。

## 核心概念（Leading Words）

- **Raw Capture**：未整理的原始靈感（`raw_inbox`），永久保留原話與提議人，禁止改寫原文。
- **Canonical Idea**：整理、去重合併並標註多維度分類後的正式點子卡片（`canonical_ideas`）。
- **Triage**：對每筆 `pending` 的 Raw Capture 做四選一分流：`new`、`merge`、`variant`、`needs_info`。
- **Occasion Fit**：依目標場合、受眾、場域、資源門檻、團隊熱度與新鮮度對點子庫做匹配排序。
- **Remix**：從不同場合但相容受眾／主題的舊點子跨界混搭出新環節。
- **Run-of-Show**：時間軸連續、標註引用 `IDEA-XXXX` 與志工功能組分工的完整活動流程表（`event_plans`）。

## 資料存取模式判斷

開始前先確認操作目標：
- **正式模式（Google Sheets）**：使用者提供 `SPREADSHEET_ID`（或專案設定檔指定）時，所有讀寫皆透過 `gsheets` CLI，並先閱讀 [sheets-schema.md](./references/sheets-schema.md) 確認欄位順序；批次寫入一律透過 `scripts/sheets-codec.mjs` 產生 `batch.json` 後執行 `gsheets mutate batch <ID> -f batch.json`。
- **本機測試／Dry-Run 模式**：未指定試算表 ID 或使用者要求先本機試跑時，使用 `node scripts/local-store.mjs` 操作本地模擬試算表 JSON。

> **嚴禁事項**：禁止在未經明確要求下執行 `gsheets mutate delete`、`delete-sheet`、`delete-rows` 或整頁 `clear`；更新既有列一律定位精確列號。

---

## 分支路由（依任務選擇對應模式）

### Mode 1：Capture（快速收件）

當使用者丟入零散靈感、LINE 對話、會議紀錄要求記下來時執行：

1. 拆解輸入中的獨立點子，逐筆保留原話（不強行改寫或腦補細節），萃取 `contributor`（無則填 `"匿名"`）、`source_channel` 與選填的 `occasion_hint`。
2. 產生符合 `schemas/raw-capture.schema.json` 的紀錄（`status = "pending"`、`raw_id = RAW-YYYYMMDD-NNN`）。
3. 透過 `node scripts/validate.mjs --type raw` 驗證合法性。
4. 寫入 `raw_inbox`（`gsheets mutate batch` 的 `append` 或 `local-store.mjs capture`）。
5. **完成條件**：所有點子皆通過驗證並成功寫入 `raw_inbox`，回覆每筆 `raw_id` 與摘要供確認。

---

### Mode 2：Organize（定期批次整理 — `/automation` 主流程）

當使用者要求整理點子、收斂收件箱，或由 `/automation` 排程觸發時執行：

1. 載入 [taxonomy.json](./references/taxonomy.json)、[triage-rules.md](./references/triage-rules.md) 與 [sheets-schema.md](./references/sheets-schema.md)。
2. 讀取 `raw_inbox`；篩出所有 `status === "pending"` 的列。
   - **快速結束條件**：若 `pending` 為 0 筆，且無待處理 `plan_requests`，直接回報「目前無待整理點子」並結束，**不寫入空的 `organize_logs`**。
3. 讀取 `canonical_ideas` 全量索引（保留每筆實際列號 `rowNumber`，用於精確局部更新）。
4. 依 [triage-rules.md](./references/triage-rules.md) 對每筆 `pending`（含批次內彼此重複檢查）執行 **Triage**：
   - `merge`：更新既有 `Canonical Idea`（`mention_count + 1`、`contributors` 與 `source_raw_ids` 只增不刪、互補／分歧細節寫入 `details`）。
   - `variant`：建立新 `Canonical Idea`，並互填 `related_idea_ids`。
   - `new`：建立新 `Canonical Idea`（未知資源填 `unknown`，缺口寫入 `open_questions`）。
   - `needs_info`：不建正式點子，只將該列 `raw_inbox` 標記 `needs_info` 並在 `triage_note` 寫入具體追問。
5. 所有新增／更新後的 `Canonical Idea` 與 `Organize Digest` **必須通過** `node scripts/validate.mjs` 驗證（攔截任何不在 `taxonomy.json` 內的非法 slug）。
6. 透過 `scripts/sheets-codec.mjs` 產出批次寫入檔（或呼叫 `local-store.mjs apply-organize`）：
   - 既有更新用精確列號 `write`（例 `canonical_ideas!A5:U5`）
   - 新增點子用 `append`（`canonical_ideas!A1`）
   - `raw_inbox` 僅更新 `G:I` 欄（`status`, `linked_idea_id`, `triage_note`），保留原話不動
   - 新增 1 筆紀錄至 `organize_logs`
7. **完成條件**：每筆原始 `pending` 列皆已轉為 `processed` 或 `needs_info`；所有寫入皆通過驗證；輸出本次 **Organize Digest**（新增數、合併數、待追問清單）。

---

### Mode 3：Plan（活動發想 ＋ Run-of-Show 活動流程產出）

當使用者要為即將到來的活動發想點子、產出活動流程企劃，或巡檢 `plan_requests` 有 `status === "requested"` 的申請單時執行：

1. 載入 [taxonomy.json](./references/taxonomy.json)、[brainstorm-rubric.md](./references/brainstorm-rubric.md) 與 [plan-template.md](./references/plan-template.md)。
2. 確認活動需求 Brief（`event_name`、`occasion`、`target_date`、`audiences`、`venue`、`budget_tier`、`volunteer_scale`、`duration_hours`、`must_include`、`constraints`）。若來自 `plan_requests`，直接讀取該列並記下列號。
3. 讀取 `canonical_ideas` 全庫，依 [brainstorm-rubric.md](./references/brainstorm-rubric.md) 計算 **Occasion Fit** 排序，並檢查近 12 個月內是否已在同檔期辦過（防老梗提醒）。
4. **階段 A（點子組合與 Remix）**：
   - 優先消化庫內高適配點子（目標配比：約 60% `existing` / 25% 跨場合 `remix` / 至多 15% `net_new` 補白）。
   - 每項選用點子必標 `origin_type`、`source_idea_ids` 與原 `contributors`。
   - 若為互動對話且使用者尚未敲定點子組合，可先呈現候選提案清單供勾選，或在使用者要求「直接產出流程」／排程自動接單時直接進入階段 B。
5. **階段 B（活動流程產出與回寫）**：
   - 產出符合 `schemas/event-plan.schema.json` 的完整企劃 JSON（含連續時間軸 `run_of_show`、慈濟／通用功能組分工 `volunteer_roles`、四類檢核 `checklist`）。
   - 執行 `node scripts/validate.mjs --type plan --file <plan.json>` 驗證。
   - 執行 `node scripts/export-plan.mjs --input <plan.json> --out-dir <dir>` 產出：
     - `markdown_doc`（完整 Markdown 企劃書，確認 < 45,000 字元）
     - `schedule_csv`（UTF-8 BOM CSV 流程表）
     - `batch.json`（對應 `event_plans` 新增列與 `plan_requests` 狀態更新）
   - 透過 `gsheets mutate batch` 回寫 Google Sheets（或 `local-store.mjs save-plan`），讓 Web App 立即顯示並提供下載。
6. **完成條件**：企劃 JSON 通過驗證、`markdown_doc` 與 `schedule_csv` 成功寫入 `event_plans`（若來自 `plan_requests` 則更新為 `completed` 並回填 `output_plan_id`），並回覆企劃摘要、引用到的庫內 `IDEA-XXXX` 清單與本機備份檔路徑。

---

### Mode 4：Retro（活動後復盤整理與回寫）

當活動結束後，使用者口述回報成效／踩雷紀錄，或由 `/automation`／手動觸發整理 `retro_inbox` 分頁內 `status === "pending"` 的檢討紀錄（含上傳之檢討會議 PDF／Word 全文）時執行：

1. **讀取待整理復盤**：
   - 批次模式：讀取 `retro_inbox` 篩出 `status === "pending"` 的列；若為 0 筆則直接跳過。同時讀取 `canonical_ideas`（保留每列 `rowNumber`）與 `event_plans`（若 `plan_id` 有值可反查 `used_idea_ids`）。
   - 對話模式：由使用者輸入鎖定對應的 `IDEA-XXXX`。
2. **拆解與對應回寫（核心整理能力）**：
   - 根據 `related_idea_ids`、`plan_id` 或檢討內容語意，比對出本次活動涉及的每筆既有 `IDEA-XXXX`。
   - 為每筆受影響的 `IDEA-XXXX` 追加一筆 `execution_history`（`event_name`、`occasion`、`date`、`rating` 1–5、`what_worked`、`lessons_learned`、`actual_volunteers`），並將 `maturity` 升格為 `"proven"`。
   - **改良點子自動萃取**：若檢討內容（`raw_retro_text` 或 `lessons_learned`）明確提出「明年可改做 XXX」的全新改良做法，自動將其拆出為新 `Canonical Idea`（設為衍生變體 `variant`，並與原 `IDEA-XXXX` 互填 `related_idea_ids`），讓檢討會上的靈感不流失。
   - 若某筆 `retro_inbox` 無法對應任何既有點子、且本身描述過於空泛，標記為 `needs_info` 並在 `retro_note` 寫入追問。
3. **驗證與安全回寫**：
   - 所有更新／新增的 `Canonical Idea` 必過 `node scripts/validate.mjs --type idea`。
   - 使用 `scripts/sheets-codec.mjs` 的 `buildRetroBatch` 產出批次寫入檔（或呼叫 `local-store.mjs apply-retro`）：
     - 既有 `canonical_ideas` 精確列號更新
     - 新拆出改良變體 `append` 至 `canonical_ideas`
     - `retro_inbox` **僅更新 `N:P` 欄**（`status`, `applied_idea_ids`, `retro_note`），永久保留原始檢討內容
4. **完成條件**：每筆待處理復盤皆已轉為 `processed` 或 `needs_info`、對應點子已追加 `execution_history` 並升格 `proven`、回覆整理摘要（含踩雷提醒與新拆出的改良點子清單）。

---

## 參考文件與工具索引

- 分類單一真相來源：[references/taxonomy.json](./references/taxonomy.json)
- 試算表 5 分頁欄位契約：[references/sheets-schema.md](./references/sheets-schema.md)
- 去重與合併判定規則：[references/triage-rules.md](./references/triage-rules.md)
- 發想評分與 Remix 準則：[references/brainstorm-rubric.md](./references/brainstorm-rubric.md)
- 流程企劃輸出模板：[references/plan-template.md](./references/plan-template.md)
- `/automation` 與 Web App 整合指南：[references/automation-and-webapp-guide.md](./references/automation-and-webapp-guide.md)
- 驗證腳本：[scripts/validate.mjs](./scripts/validate.mjs)
- 試算表雙向編解碼器：[scripts/sheets-codec.mjs](./scripts/sheets-codec.mjs)
- 活動企劃匯出器：[scripts/export-plan.mjs](./scripts/export-plan.mjs)
- 本機模擬儲存工具：[scripts/local-store.mjs](./scripts/local-store.mjs)
