# Google Sheets 6 分頁欄位契約（Sheet Schema）

所有 Google Sheets 操作都透過 `gsheets` CLI 執行（讀取用 `--json`，寫入優先用 `gsheets mutate batch <SPREADSHEET_ID> -f batch.json` 避免跳脫字元問題）。
所有欄位順序必須與 `scripts/sheets-codec.mjs` 完全一致。

## 分頁一：`raw_inbox`（原始點子收件箱）

| 欄 | 欄位名稱 | 型別／格式 | 說明 |
|---|---|---|---|
| A | `raw_id` | `RAW-YYYYMMDD-NNN` | 唯一鍵，寫入後永不修改 |
| B | `raw_text` | string | 提案人原話，**永不覆寫原文** |
| C | `contributor` | string | 提案人姓名或「匿名」 |
| D | `source_channel` | enum | `web` / `line` / `meeting` / `chat` / `sheet` |
| E | `occasion_hint` | string | 提案人當下想到的場合（選填） |
| F | `captured_at` | ISO-8601 | 投遞時間（含時區，例 `2026-12-14T14:30:00+08:00`） |
| G | `status` | enum | `pending` / `processed` / `needs_info` / `archived` |
| H | `linked_idea_id` | string | 整理後對應的 `IDEA-XXXX`（`needs_info` 時留空） |
| I | `triage_note` | string | 合併說明或給原提案人的補充提問 |

## 分頁二：`canonical_ideas`（正式點子庫）

| 欄 | 欄位名稱 | 型別／格式 | 說明 |
|---|---|---|---|
| A | `idea_id` | `IDEA-XXXX` | 四位數遞增唯一鍵 |
| B | `title` | string | 點子名稱（2–120 字） |
| C | `one_liner` | string | 一句話亮點摘要 |
| D | `details` | string | 整合後做法、細節與不同來源的互補／分歧筆記 |
| E | `occasions` | CSV slugs | 逗號分隔 `taxonomy.json` occasions slug |
| F | `themes` | CSV slugs | 逗號分隔 themes slug |
| G | `formats` | CSV slugs | 逗號分隔 formats slug |
| H | `audiences` | CSV slugs | 逗號分隔 audiences slug |
| I | `venues` | CSV slugs | 逗號分隔 venues slug |
| J | `budget_tier` | enum | `free` / `low` / `medium` / `high` / `unknown` |
| K | `prep_lead_time` | enum | `instant` / `short` / `medium` / `long` / `unknown` |
| L | `volunteer_scale` | enum | `solo` / `small` / `medium` / `large` / `unknown` |
| M | `maturity` | enum | `spark` / `draft` / `actionable` / `proven` |
| N | `mention_count` | integer | 被獨立提出或合併的次數 |
| O | `contributors` | CSV names | 逗號分隔所有貢獻者（合併時只增不刪） |
| P | `source_raw_ids` | CSV IDs | 逗號分隔所有來源 `RAW-...`（合併時只增不刪） |
| Q | `related_idea_ids` | CSV IDs | 關聯變體 `IDEA-...` |
| R | `open_questions` | ` \| ` 分隔 | 待釐清追問（以 ` \| ` 連接，避免與句中逗號衝突） |
| S | `execution_history_json` | JSON array | 歷次執行復盤紀錄陣列，預設 `[]` |
| T | `created_at` | ISO-8601 | 建立時間 |
| U | `updated_at` | ISO-8601 | 最後更新時間 |

## 分頁三：`plan_requests`（活動流程申請佇列）

讓志工透過 Web App 提交活動需求，由本機 `/automation` 或手動觸發接單產出。

| 欄 | 欄位名稱 | 型別／格式 | 說明 |
|---|---|---|---|
| A | `request_id` | `REQ-YYYYMMDD-NNN` | 唯一申請編號 |
| B | `requester` | string | 申請人姓名 |
| C | `event_name` | string | 活動名稱（例：115 年社區吉祥月親子祈福會） |
| D | `occasion` | slug | 對應 `taxonomy.json` occasions slug |
| E | `target_date` | string | 預計日期或月份 |
| F | `audiences` | CSV slugs | 目標族群 |
| G | `venue` | slug | 活動場域 |
| G+1 (H) | `budget_tier` | enum | 預算級距 |
| I | `volunteer_scale` | enum | 可動員志工規模 |
| J | `duration_hours` | number | 活動總時數（例 `2.5`） |
| K | `must_include` | string | 指定必含環節或指定 `IDEA-XXXX` |
| L | `constraints` | string | 限制條件（例如：需避開去年老梗、無障礙需求、無廚房） |
| M | `status` | enum | `requested` / `in_progress` / `completed` / `cancelled` |
| N | `output_plan_id` | string | 產出後回填對應 `PLAN-...` |
| O | `requested_at` | ISO-8601 | 提交時間 |

## 分頁四：`event_plans`（活動企劃與流程表 — Web App 展示與下載源）

| 欄 | 欄位名稱 | 型別／格式 | 說明 |
|---|---|---|---|
| A | `plan_id` | `PLAN-YYYYMMDD-NNN` | 唯一企劃編號 |
| B | `request_id` | string | 來源 `REQ-...`（本機直接產出時可留空） |
| C | `event_name` | string | 活動名稱 |
| D | `occasion` | slug | 主要場合 slug |
| E | `target_date` | string | 預計日期 |
| F | `summary` | string | 企劃摘要（顯示在 Web App 卡片） |
| G | `used_idea_ids` | CSV IDs | 引用的庫內 `IDEA-XXXX` |
| H | `remix_notes` | string | 跨場合 Remix 亮點摘要 |
| I | `markdown_doc` | string | 完整 Markdown 企劃書（上限 45,000 字元，供 Web App 渲染與下載 `.md` / `.docx`） |
| J | `schedule_csv` | string | 標準 CSV 流程表（供 Web App 一鍵下載 `.csv` 給 Excel 開啟） |
| K | `status` | enum | `draft` / `ready` / `archived` |
| L | `created_at` | ISO-8601 | 建立時間 |
| M | `updated_at` | ISO-8601 | 更新時間 |

## 分頁五：`organize_logs`（排程整理紀錄）

| 欄 | 欄位名稱 | 型別／格式 | 說明 |
|---|---|---|---|
| A | `run_id` | `RUN-YYYYMMDD-HHMMSS` | 執行編號 |
| B | `run_at` | ISO-8601 | 執行時間 |
| C | `pending_found` | integer | 掃描到的 pending 筆數 |
| D | `created_count` | integer | 本次新增點子數 |
| E | `merged_count` | integer | 本次合併進既有庫的筆數 |
| F | `needs_info_count` | integer | 本次標記待補筆數 |
| G | `digest_markdown` | string | 本次整理摘要與待追問清單 |

## 分頁六：`retro_inbox`（活動後復盤收件箱）

接收團隊在 Web App 提交的活動後成效回報或上傳的檢討會議紀錄（PDF／Word），等待 Skill 整理後回寫至 `canonical_ideas`。

| 欄 | 欄位名稱 | 型別／格式 | 說明 |
|---|---|---|---|
| A | `retro_id` | `RETRO-YYYYMMDD-NNN` | 唯一復盤編號 |
| B | `event_name` | string | 活動名稱 |
| C | `occasion` | slug | 對應 `taxonomy.json` occasions slug |
| D | `event_date` | `YYYY-MM-DD` | 活動舉辦日期 |
| E | `plan_id` | string | 對應 `event_plans` 的 `PLAN-...`（選填） |
| F | `related_idea_ids` | CSV IDs | 實際採用的 `IDEA-XXXX`（選填，由企劃帶入或手動勾選） |
| G | `rating` | integer (1–5) | 整體滿意度評分（純檢討檔未評分可留空） |
| H | `what_worked` | string | 成效亮點與受歡迎環節 |
| I | `lessons_learned` | string | 踩雷點、突發狀況與下次避坑提醒 |
| J | `actual_volunteers` | string | 實際動員志工數與人力負荷觀察 |
| K | `raw_retro_text` | string | 完整檢討心得或上傳 PDF／Word 會議紀錄全文，**永不覆寫原文** |
| L | `reporter` | string | 回報人姓名或「匿名」 |
| M | `submitted_at` | ISO-8601 | 提交時間 |
| N | `status` | enum | `pending` / `processed` / `needs_info` / `archived` |
| O | `applied_idea_ids` | CSV IDs | 整理後實際回寫（或新拆出變體）的 `IDEA-XXXX` |
| P | `retro_note` | string | 整理摘要（含拆出的新變體點子說明或追問） |

## 安全與冪等規範

1. **禁止整表清除重寫**：更新既有列一律定位精確列號（例：`canonical_ideas!A5:U5`）；新增列一律用 `append`。
2. **禁止覆寫原始輸入**：更新 `raw_inbox` 時只改 `G:I`（`status`, `linked_idea_id`, `triage_note`）；更新 `retro_inbox` 時只改 `N:P`（`status`, `applied_idea_ids`, `retro_note`）。
3. **公式注入防護**：透過 `scripts/sheets-codec.mjs` 編碼，任何以 `=`, `+`, `-`, `@` 開頭的文字自動加前置單引號 `'`。
4. **批次寫入格式**：使用 `gsheets mutate batch <SPREADSHEET_ID> -f batch.json`，每個 op 使用 `"data": [[...]]`（絕不使用 `"values"`）。
