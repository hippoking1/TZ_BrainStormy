# 鬼點子與他們的產地（TZ_BrainStormy）

> 慈濟與社區活動靈感共創筆記本 × Antigravity `event-ideation` Skill  
> **全程 0 伺服器託管費、0 額外 LLM API Token 費用**

- **靜態 Web App（GitHub Pages）**：https://hippoking1.github.io/TZ_BrainStormy/
- **專屬 Google Sheet（資料中樞）**：[鬼點子與他們的產地](https://docs.google.com/spreadsheets/d/1UveQQanO8izBmVrp3_T_PRaUBAtko1u_c045vHaPbRY/edit)（ID: `1UveQQanO8izBmVrp3_T_PRaUBAtko1u_c045vHaPbRY`）

---

## 系統運作閉環

```text
提案人 (手機 / 平板 / 桌機 Web App)
  │  打字 / 手寫畫布+OCR / 上傳 PDF & Word (.docx)
  ▼
Google Apps Script (免費代理，text/plain + LockService)
  │
  ▼
Google Sheets《鬼點子與他們的產地》(6 張分頁)
  ├─ raw_inbox        ← 原始靈感原話（永不覆寫）
  ├─ canonical_ideas  ← 整理去重合併後的正式點子庫
  ├─ plan_requests    ← 團隊提交的活動企劃申請單
  ├─ event_plans      ← 產出的活動企劃書與流程表（Web App 預覽下載 .docx/.csv/.md）
  ├─ retro_inbox      ← 活動後復盤表單與檢討會議 PDF/Word（待整理回寫點子庫）
  └─ organize_logs    ← 每次排程整理紀錄
  ▲
  │  定時 /automation 排程整理 & 本機呼叫 Skill 產出活動流程
本機 Antigravity + event-ideation Skill + Google Sheets Plugin
```

---

## 核心特色

### 1. 靜態 Web App（`web/`）
- **慈濟靜思人文 × 活潑首頁字標**：宣紙暖白底色與靜思靛藍視覺系統，首頁主標題 **「鬼點子與他們的產地」** 採台灣開源粉圓體（`Huninn`）＋霞鶩文楷繁中（`LXGW WenKai TC`），RWD 適配手機、平板與桌機。
- **三模態靈感投遞**：
  - **打字輸入**：支援場合快捷標籤（含浴佛節、七月吉祥月、歲末祝福、冬令發放、**新芽獎學金**、**環保防災競賽 PaGamO／Pogam** 等）與語音輸入輔助。
  - **手寫輸入**：Pointer Events 壓感宣紙畫布（支援滑鼠、觸控筆與手指、復原、清除、下載草圖），內建純瀏覽器端 `Tesseract.js` 繁中 OCR 轉文字（按需懶載入、0 API 費）。
  - **檔案上傳**：純前端解析 **PDF**（含掃描圖片型 PDF 的前端 OCR 補救）、**Word (`.docx`)**、`.txt` 與 `.md`，超過單筆字數上限自動依段落切分送出。
- **點子藏寶庫**：依 `taxonomy.json`（Single Source of Truth）提供場合、對象、場域與關鍵字篩選，點擊卡片檢視做法、原提議人與歷史復盤紀錄。
- **活動企劃與三格式下載**：線上檢視完整 Run-of-Show 活動流程表（`DOMPurify` 安全渲染），一鍵匯出 **Word (`.docx`)**、**Excel 流程表（UTF-8 BOM `.csv`）** 與 **Markdown (`.md`)**；另可直接提交「活動企劃需求單」進 `plan_requests` 佇列。
- **活動後復盤與檢討紀錄上傳**：可從已辦企劃一鍵帶入當次採用的 `IDEA-XXXX`，填寫 1–5 分評價、亮點與踩雷避坑提醒，或直接上傳檢討會議 **PDF／Word (`.docx`)** 寫入 `retro_inbox`，由 Skill 定期整理回寫點子庫並自動萃取明年改良變體。

### 2. Antigravity Skill 套件（`.agents/skills/event-ideation/`）
- **Capture Mode**：快速拆解對話／會議紀錄入庫 `raw_inbox`。
- **Organize Mode（排程主軸）**：去重合併、保留所有提議人與來源 ID、標記模糊靈感追問、嚴格通過 `validate.mjs` 檢查後批次寫回 Google Sheet。
- **Plan Mode（活動發想 ＋ Run-of-Show 流程產出）**：優先消化庫內點子（60% 既有 / 25% 跨場合 Remix / 15% 補白）、自動避開近 12 個月同檔期老梗、產出 Markdown + CSV 回寫 `event_plans`。
- **Retro Mode（活動後復盤整理與回寫）**：批次整理 `retro_inbox`（含檢討會議 PDF／Word 全文）或口述回報，將成效評分與踩雷筆記回寫至對應 `IDEA-XXXX` 升格為 `proven`，並自動將檢討會中的「明年改良版做法」拆出成衍生變體點子。

---

## 啟用與部署指南（只需 3 步）

### Step 1：部署免費 Google Apps Script（讓 Web App 連上試算表）
試算表 [鬼點子與他們的產地](https://docs.google.com/spreadsheets/d/1UveQQanO8izBmVrp3_T_PRaUBAtko1u_c045vHaPbRY/edit) 已初始化好 6 張分頁與表頭。
1. 打開試算表 → 上方選單 **擴充功能 → Apps Script**。
2. 貼上 [.agents/skills/event-ideation/resources/apps-script-api.gs](.agents/skills/event-ideation/resources/apps-script-api.gs) 全部程式碼並儲存。
3. （建議）到 **專案設定 → 指令碼屬性** 新增 `API_TOKEN`（例如自訂一組團隊共用密碼）。
4. 點 **部署 → 新增部署作業 → 網頁應用程式**：執行身分選「我」，誰可以存取選「所有人」，複製產生的 **Web App URL**。
5. 打開 [Web App](https://hippoking1.github.io/TZ_BrainStormy/) 點右上角 **「體驗模式」** 貼上網址與 Token 儲存，並點 **「複製團隊免設定分享連結」** 貼到群組，大家點開就自動連線免設定（或直接填進 `web/src/config.js` 的 `DEFAULT_APPS_SCRIPT_URL` 重新推送即可全站預設綁定）。

### Step 2：設定 GitHub Pages（如尚未開啟）
到 GitHub Repo **Settings → Pages → Build and deployment → Source** 選擇 **`GitHub Actions`**。之後每次 `git push` 到 `main`，[.github/workflows/deploy-pages.yml](.github/workflows/deploy-pages.yml) 會自動跑測試、建置並發佈上線。

### Step 3：設定本機 Antigravity `/automation` 定時整理
在 Antigravity 輸入 `/automation`，參考 [.agents/skills/event-ideation/references/automation-and-webapp-guide.md](.agents/skills/event-ideation/references/automation-and-webapp-guide.md) 填入試算表 ID `1UveQQanO8izBmVrp3_T_PRaUBAtko1u_c045vHaPbRY` 並完成一次 Test Run 授權即可定時自動整理點子與接單產出活動企劃。

---

## 本地開發與測試

```powershell
# 執行 Skill 自動化測試（8 項）
node --test ".agents/skills/event-ideation/tests/skill.test.mjs"

# 啟動 Web App 開發伺服器
npm --prefix web install
npm --prefix web run dev

# 執行 Web 單元測試與正式建置
npm --prefix web test
npm --prefix web run build
```

---

## 專案目錄結構

```text
.
├── .agents/skills/event-ideation/   # Antigravity Skill 套件（Single Source of Truth）
│   ├── SKILL.md
│   ├── references/                  # taxonomy.json、sheet-config.json、規則與指南
│   ├── schemas/                     # 4 份 JSON Schema 資料契約
│   ├── scripts/                     # validate / sheets-codec / export-plan / local-store
│   ├── resources/                   # apps-script-api.gs、sample-inbox.json
│   └── tests/                       # Skill 自動化測試
├── .github/workflows/
│   └── deploy-pages.yml             # GitHub Pages CI/CD（含自動化測試）
└── web/                             # 靜態 Web App（Vite + 原生 HTML5/CSS/ESM）
    ├── index.html
    ├── src/
    │   ├── styles/                  # tokens / base / hero / components
    │   ├── lib/                     # api / handwriting+OCR / file-parser / exporters / taxonomy
    │   └── ui/                      # capture-panel / ideas-vault / plan-studio / settings-dialog
    └── tests/                       # Web 單元測試
```
