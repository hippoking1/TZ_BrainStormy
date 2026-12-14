/**
 * 活動金頭腦（Event Ideation）— Google Apps Script 免費 Web App 後端橋接層
 *
 * 部署步驟：
 * 1. 開啟目標 Google Sheet → 擴充功能 → Apps Script → 貼上本檔案全部內容。
 * 2. 在上方函式下拉選單執行一次 `initSheets()`，自動建立 5 張分頁與表頭。
 * 3. （選配）到「專案設定 → 指令碼屬性」新增 `API_TOKEN`（例如一組團隊共用密碼），避免公開網址被亂灌資料。
 * 4. 點選「部署 → 新增部署作業 → 網頁應用程式」：
 *    - 執行身分：我（試算表擁有者）
 *    - 誰可以存取：所有人（讓前端靜態 Web App 可透過 fetch 呼叫，並靠 API_TOKEN 驗證）
 * 5. 複製產生的 Web App URL 貼進你的 Web App 前端設定即可（全程 0 伺服器費、0 LLM API 費）。
 */

const SHEET_SCHEMAS = {
  raw_inbox: [
    'raw_id',
    'raw_text',
    'contributor',
    'source_channel',
    'occasion_hint',
    'captured_at',
    'status',
    'linked_idea_id',
    'triage_note',
  ],
  canonical_ideas: [
    'idea_id',
    'title',
    'one_liner',
    'details',
    'occasions',
    'themes',
    'formats',
    'audiences',
    'venues',
    'budget_tier',
    'prep_lead_time',
    'volunteer_scale',
    'maturity',
    'mention_count',
    'contributors',
    'source_raw_ids',
    'related_idea_ids',
    'open_questions',
    'execution_history_json',
    'created_at',
    'updated_at',
  ],
  plan_requests: [
    'request_id',
    'requester',
    'event_name',
    'occasion',
    'target_date',
    'audiences',
    'venue',
    'budget_tier',
    'volunteer_scale',
    'duration_hours',
    'must_include',
    'constraints',
    'status',
    'output_plan_id',
    'requested_at',
  ],
  event_plans: [
    'plan_id',
    'request_id',
    'event_name',
    'occasion',
    'target_date',
    'summary',
    'used_idea_ids',
    'remix_notes',
    'markdown_doc',
    'schedule_csv',
    'status',
    'created_at',
    'updated_at',
  ],
  organize_logs: [
    'run_id',
    'run_at',
    'pending_found',
    'created_count',
    'merged_count',
    'needs_info_count',
    'digest_markdown',
  ],
  retro_inbox: [
    'retro_id',
    'event_name',
    'occasion',
    'event_date',
    'plan_id',
    'related_idea_ids',
    'rating',
    'what_worked',
    'lessons_learned',
    'actual_volunteers',
    'raw_retro_text',
    'reporter',
    'submitted_at',
    'status',
    'applied_idea_ids',
    'retro_note',
  ],
};

/**
 * 一鍵初始化 5 張分頁、表頭、凍結第一列與視覺底色
 */
function initSheets() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  Object.keys(SHEET_SCHEMAS).forEach(function (name) {
    let sheet = ss.getSheetByName(name);
    if (!sheet) {
      sheet = ss.insertSheet(name);
    }
    const headers = SHEET_SCHEMAS[name];
    const firstRow = sheet.getRange(1, 1, 1, headers.length).getValues()[0];
    const isEmpty = firstRow.every(function (v) {
      return String(v || '').trim() === '';
    });
    if (isEmpty) {
      sheet.getRange(1, 1, 1, headers.length).setValues([headers]);
      sheet.getRange(1, 1, 1, headers.length).setFontWeight('bold').setBackground('#E8F0FE');
      sheet.setFrozenRows(1);
    }
  });
}

function sanitizeCell_(value) {
  if (value === null || value === undefined) return '';
  const str = String(value);
  if (/^[=+\-@]/.test(str) && !/^[+-]?\d+(\.\d+)?$/.test(str)) {
    return "'" + str;
  }
  return str;
}

function jsonResponse_(payload) {
  return ContentService.createTextOutput(JSON.stringify(payload)).setMimeType(ContentService.MimeType.JSON);
}

function checkToken_(token) {
  const expected = PropertiesService.getScriptProperties().getProperty('API_TOKEN');
  if (!expected) return true; // 未設定 API_TOKEN 時不啟用阻擋
  return String(token || '') === expected;
}

function formatDateYmd_(date) {
  return Utilities.formatDate(date, 'Asia/Taipei', 'yyyyMMdd');
}

function formatIsoTaipei_(date) {
  return Utilities.formatDate(date, 'Asia/Taipei', "yyyy-MM-dd'T'HH:mm:ss+08:00");
}

function readSheetObjects_(sheetName) {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const sheet = ss.getSheetByName(sheetName);
  if (!sheet) return [];
  const values = sheet.getDataRange().getValues();
  if (values.length <= 1) return [];
  const headers = values[0];
  const rows = [];
  for (let i = 1; i < values.length; i++) {
    const row = values[i];
    if (row.every(function (c) { return String(c || '').trim() === ''; })) continue;
    const obj = {};
    for (let j = 0; j < headers.length; j++) {
      let val = row[j];
      if (typeof val === 'string' && val.length > 1 && val[0] === "'" && /^[=+\-@]/.test(val.slice(1))) {
        val = val.slice(1);
      }
      obj[headers[j]] = val;
    }
    rows.push(obj);
  }
  return rows;
}

/**
 * GET API（給 Web App 讀取資料與顯示／下載）
 * - ?action=ideas
 * - ?action=plans
 * - ?action=requests
 * - ?action=logs
 */
function doGet(e) {
  try {
    const params = (e && e.parameter) || {};
    if (!checkToken_(params.token)) {
      return jsonResponse_({ ok: false, error: 'Unauthorized' });
    }
    const action = params.action || 'ideas';
    if (action === 'ideas') {
      return jsonResponse_({ ok: true, items: readSheetObjects_('canonical_ideas') });
    }
    if (action === 'plans') {
      return jsonResponse_({ ok: true, items: readSheetObjects_('event_plans') });
    }
    if (action === 'requests') {
      return jsonResponse_({ ok: true, items: readSheetObjects_('plan_requests') });
    }
    if (action === 'logs') {
      return jsonResponse_({ ok: true, items: readSheetObjects_('organize_logs') });
    }
    if (action === 'retros') {
      return jsonResponse_({ ok: true, items: readSheetObjects_('retro_inbox') });
    }
    if (action === 'inbox') {
      return jsonResponse_({ ok: true, items: readSheetObjects_('raw_inbox') });
    }
    return jsonResponse_({ ok: false, error: 'Unknown action: ' + action });
  } catch (err) {
    return jsonResponse_({ ok: false, error: String(err) });
  }
}

/**
 * POST API（給 Web App 提交點子或活動申請單，使用 LockService 避免併發撞車）
 * Body JSON:
 * - { action: "capture", token, raw_text, contributor, occasion_hint, source_channel }
 * - { action: "request_plan", token, requester, event_name, occasion, target_date, audiences, venue, budget_tier, volunteer_scale, duration_hours, must_include, constraints }
 */
function doPost(e) {
  const lock = LockService.getScriptLock();
  try {
    lock.waitLock(10000);
    const body = JSON.parse((e && e.postData && e.postData.contents) || '{}');
    if (!checkToken_(body.token)) {
      return jsonResponse_({ ok: false, error: 'Unauthorized' });
    }

    const ss = SpreadsheetApp.getActiveSpreadsheet();
    const now = new Date();
    const ymd = formatDateYmd_(now);
    const iso = formatIsoTaipei_(now);

    if (body.action === 'capture') {
      const rawText = String(body.raw_text || '').trim();
      if (!rawText) return jsonResponse_({ ok: false, error: 'raw_text 不可為空' });

      const sheet = ss.getSheetByName('raw_inbox');
      const seq = String(sheet.getLastRow()).padStart(3, '0');
      const rawId = 'RAW-' + ymd + '-' + seq;
      const row = [
        rawId,
        sanitizeCell_(rawText),
        sanitizeCell_(String(body.contributor || '匿名').trim() || '匿名'),
        sanitizeCell_(body.source_channel || 'web'),
        sanitizeCell_(body.occasion_hint || ''),
        iso,
        'pending',
        '',
        '',
      ];
      sheet.appendRow(row);
      return jsonResponse_({ ok: true, raw_id: rawId, captured_at: iso });
    }

    if (body.action === 'request_plan') {
      const eventName = String(body.event_name || '').trim();
      if (!eventName) return jsonResponse_({ ok: false, error: 'event_name 不可為空' });

      const sheet = ss.getSheetByName('plan_requests');
      const seq = String(sheet.getLastRow()).padStart(3, '0');
      const requestId = 'REQ-' + ymd + '-' + seq;
      const audiences = Array.isArray(body.audiences) ? body.audiences.join(',') : String(body.audiences || 'general-public');
      const row = [
        requestId,
        sanitizeCell_(body.requester || '匿名'),
        sanitizeCell_(eventName),
        sanitizeCell_(body.occasion || 'any-occasion'),
        sanitizeCell_(body.target_date || ''),
        sanitizeCell_(audiences),
        sanitizeCell_(body.venue || 'indoor-community'),
        sanitizeCell_(body.budget_tier || 'unknown'),
        sanitizeCell_(body.volunteer_scale || 'unknown'),
        body.duration_hours ? String(body.duration_hours) : '',
        sanitizeCell_(body.must_include || ''),
        sanitizeCell_(body.constraints || ''),
        'requested',
        '',
        iso,
      ];
      sheet.appendRow(row);
      return jsonResponse_({ ok: true, request_id: requestId, requested_at: iso });
    }

    if (body.action === 'submit_retro') {
      const eventName = String(body.event_name || '').trim();
      if (!eventName) return jsonResponse_({ ok: false, error: 'event_name 不可為空' });

      const whatWorked = String(body.what_worked || '').trim();
      const lessonsLearned = String(body.lessons_learned || '').trim();
      const rawRetroText = String(body.raw_retro_text || '').trim();
      if (!whatWorked && !lessonsLearned && !rawRetroText) {
        return jsonResponse_({ ok: false, error: '請填寫亮點、踩雷提醒或檢討內容其中至少一項' });
      }

      let sheet = ss.getSheetByName('retro_inbox');
      if (!sheet) {
        initSheets();
        sheet = ss.getSheetByName('retro_inbox');
      }
      const seq = String(sheet.getLastRow()).padStart(3, '0');
      const retroId = 'RETRO-' + ymd + '-' + seq;
      const relatedIds = Array.isArray(body.related_idea_ids)
        ? body.related_idea_ids.join(',')
        : String(body.related_idea_ids || '');
      const ratingVal = body.rating ? String(body.rating) : '';

      const row = [
        retroId,
        sanitizeCell_(eventName),
        sanitizeCell_(body.occasion || 'any-occasion'),
        sanitizeCell_(body.event_date || Utilities.formatDate(now, 'Asia/Taipei', 'yyyy-MM-dd')),
        sanitizeCell_(body.plan_id || ''),
        sanitizeCell_(relatedIds),
        ratingVal,
        sanitizeCell_(whatWorked),
        sanitizeCell_(lessonsLearned),
        sanitizeCell_(body.actual_volunteers || ''),
        sanitizeCell_(rawRetroText),
        sanitizeCell_(String(body.reporter || '匿名').trim() || '匿名'),
        iso,
        'pending',
        '',
        '',
      ];
      sheet.appendRow(row);
      return jsonResponse_({ ok: true, retro_id: retroId, submitted_at: iso });
    }

    return jsonResponse_({ ok: false, error: 'Unknown action: ' + body.action });
  } catch (err) {
    return jsonResponse_({ ok: false, error: String(err) });
  } finally {
    lock.releaseLock();
  }
}
