# Triage 整理與合併判定規則

對每一筆 `status = pending` 的 **Raw Capture**，先與 `canonical_ideas` 現有條目逐一比對語意，再依下表做唯一判定：

## 1. 四種分流判定

| 判定 | 觸發條件 | 寫入動作 |
|---|---|---|
| **`merge`（併入既有）** | 核心玩法、互動機制與目的與某筆既有 `IDEA-XXXX` 相同，只是換句話說、補充細節、或新增一個適用場合 | 更新既有列：`mention_count + 1`；合併聯集 `occasions`/`themes`/`formats`/`audiences`/`venues`、`contributors`、`source_raw_ids`；把新細節補入 `details`（保留衝突觀點）；`raw_inbox` 標記 `processed` + `linked_idea_id` |
| **`variant`（衍生變體）** | 借用既有核心機制，但目標族群、場域或主題大幅改變，實作做法已明顯不同（例：靜思堂長輩茶席版 vs 公園親子闖關版） | 建立新 `IDEA-YYYY`，雙方互填 `related_idea_ids`；`raw_inbox` 標記 `processed` + `linked_idea_id` |
| **`new`（全新點子）** | 庫內無相近核心機制，且包含足以辨識活動形態的資訊 | 建立新 `IDEA-YYYY`（`mention_count = 1`）；不足之處填入 `open_questions`、未知資源填 `unknown`；`raw_inbox` 標記 `processed` + `linked_idea_id` |
| **`needs_info`（資訊不足）** | 只有情緒口號或過於空泛（例：「辦個好玩的」「明年要更熱鬧」），無法辨識具體活動形式或玩法 | **不寫入 `canonical_ideas`**；`raw_inbox` 標記 `needs_info`，並在 `triage_note` 寫入 1–2 個具體追問交由原提案人補齊 |

## 2. 合併與標註鐵律

1. **只增不刪（Append-only Attribution）**：合併時永遠保留所有歷史 `contributors`（去重但保留順序）與 `source_raw_ids`，確保每位提案人的想法都可溯源致謝。
2. **分歧觀點並列，不擅自裁決**：若 A 建議「用實體集點卡」、B 建議「用 LINE 掃 QR 集點」，在 `details` 並列紀錄 `方案 A（實體卡—無手機長輩友善）` 與 `方案 B（LINE QR—年輕族群省紙）`，留待活動籌備會決定。
3. **拒絕腦補資源門檻**：原文未提預算、籌備期或人力時，對應欄位設為 `unknown`（僅在常識顯而易見時標低門檻，如口頭破冰遊戲設 `free`/`instant`），並在 `open_questions` 提出具體缺口問題。
4. **主動跨場合延展（Occasion Tagging）**：不要只填 `occasion_hint` 提到的單一場合；凡是機制本身天然適用於其他慈濟或通用場合，應一併標上（例：環保防災競賽的趣味搶答攤位，往往也適合 `campus-youth` 與 `eco-day`）。
5. **同批次內互查**：若本次 `pending` 清單內有兩筆以上的原話其實在講同一件事，先在批次內互相合併成單一 `Canonical Idea`（`mention_count` 直接累加、同時收錄所有 `source_raw_ids`），再寫回試算表。
6. **成熟度分級基準**：
   - `spark`：只有核心構想一句話，缺步驟與道具清單。
   - `draft`：有清楚玩法與流程輪廓，但缺人力／預算／物資細項。
   - `actionable`：步驟、受眾、場地與執行條件明確，可直接排進活動流程。
   - `proven`：僅由 **Retro Mode** 填寫實際執行紀錄後升格，不可於首次整理時直接標為 `proven`。
