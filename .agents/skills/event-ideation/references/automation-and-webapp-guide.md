# `/automation` 排程與 Web App 零成本整合指南

## 一、零 API Token 費架構運作模式

本系統將 **Google Sheets** 當作唯一資料中樞，AI 推理全部在本機 Antigravity 內完成，Web App 只負責純靜態表單與資料展示下載：

1. **Web App（靜態前端 + Google Apps Script 免費代理）**：
   - 前端可免費託管於 GitHub Pages / Cloudflare Pages / Vercel。
   - 透過部署 `resources/apps-script-api.gs` 取得 Web App URL，免費讀寫 Google Sheets：
     - `POST ?action=capture` → 新增一筆 `pending` 到 `raw_inbox`
     - `POST ?action=request_plan` → 新增一筆 `requested` 到 `plan_requests`
     - `POST ?action=submit_retro` → 新增一筆 `pending` 到 `retro_inbox`（活動後復盤表單或檢討會議檔）
     - `GET ?action=ideas` → 讀取 `canonical_ideas` 供搜尋篩選
     - `GET ?action=plans` → 讀取 `event_plans` 供預覽與下載
     - `GET ?action=retros` → 讀取 `retro_inbox` 檢視近期提交的活動復盤狀態
   - **前端零後端下載實作**：
     - 下載 `.md`：將 `plan.markdown_doc` 包成 `new Blob([md], { type: 'text/markdown;charset=utf-8' })` 觸發下載。
     - 下載 `.csv`：將 `plan.schedule_csv` 加上 `\uFEFF`（UTF-8 BOM）包成 `text/csv` 下載，Excel 開啟零亂碼。
     - 下載 `.docx`（Word）：前端引入輕量純瀏覽器套件（如 `docx` 或 `html-docx-js`）把 `markdown_doc` 轉檔下載，零後端運算。

## 二、本機 `/automation` 定期整理設定指南

建議先建立好 Google Sheet 並記下 `SPREADSHEET_ID`（網址 `/d/<SPREADSHEET_ID>/edit` 中間那段），再用 `/automation` 建立排程（推薦頻率：每週兩次或每天固定開機時段，例 `CRON_TZ=Asia/Taipei 0 21 * * 3,0` 每週三、日 21:00）。

### 建議自包含排程 Prompt 模板

> 請將 `<SPREADSHEET_ID>` 與 `<WORKSPACE_PATH>` 替換為實際值：

```text
請載入並執行 event-ideation Skill（位於 <WORKSPACE_PATH>/.agents/skills/event-ideation/SKILL.md），操作 Google Sheet（SPREADSHEET_ID: <SPREADSHEET_ID>）：
1. 執行 Organize Mode：讀取 raw_inbox 中 status 為 pending 的列。若沒有任何 pending 列，直接跳到步驟 2（不寫入空的 organize_logs）。若有 pending 列，讀取 canonical_ideas，依 triage-rules.md 進行去重合併與分類標籤化，使用 scripts/validate.mjs 驗證後，透過 gsheets mutate batch 回寫 canonical_ideas、更新 raw_inbox 狀態，並於 organize_logs 新增一筆摘要紀錄。
2. 巡檢 plan_requests 分頁：若存在 status 為 requested 的活動需求單，依 Plan Mode 讀取 canonical_ideas 產出完整活動企劃與 Run-of-Show 流程表，驗證並透過 scripts/export-plan.mjs 轉出 Markdown 與 CSV 後寫入 event_plans，並將對應的 plan_requests 狀態更新為 completed 與回填 output_plan_id。
3. 巡檢 retro_inbox 分頁：若存在 status 為 pending 的活動後復盤紀錄（含檢討會議檔全文），依 Retro Mode 拆解對應的 IDEA-XXXX，追加 execution_history 並將成熟度升格為 proven；若檢討內容提出明年改良版做法，自動拆出為新變體點子寫入 canonical_ideas，最後僅更新 retro_inbox 的 N:P 欄為 processed。
4. 最後回報本次整理的點子筆數、新產出的活動企劃編號與已回寫的復盤紀錄摘要。
```

### 排程實務防雷重點

1. **Test Run 授權必做**：建立 `/automation` 後務必接受 Test Run，讓 Antigravity 記錄 `gsheets readonly`、`gsheets mutate`、`node` 與工作區讀寫的精確權限，背景無人值守才不會被 auto-deny。
2. **電腦關機不漏單**：因為只掃 `status = pending` 與 `status = requested`，錯過排程時段只需下次排程自動補跑，或在 Automations Dashboard 按 **Run Now** 即可一次補齊。
3. **無新資料省額度**：若 `raw_inbox` 無 `pending` 且 `plan_requests` 無 `requested`，Skill 會在讀取完兩張表後立即收工，不產生多餘計算。
