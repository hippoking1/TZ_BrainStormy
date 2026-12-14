import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);

export const SHEET_HEADERS = {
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

const FORMULA_TRIGGER_RE = /^[=+\-@]/;
const PURE_NUMBER_RE = /^[+-]?\d+(\.\d+)?$/;

export function sanitizeCell(value) {
  if (value === null || value === undefined) return '';
  const str = String(value);
  if (str.length > 0 && FORMULA_TRIGGER_RE.test(str) && !PURE_NUMBER_RE.test(str)) {
    return `'${str}`;
  }
  return str;
}

export function unsanitizeCell(value) {
  if (value === null || value === undefined) return '';
  const str = String(value);
  if (str.length > 1 && str[0] === "'" && FORMULA_TRIGGER_RE.test(str.slice(1))) {
    return str.slice(1);
  }
  return str;
}

function splitCsvField(str) {
  const clean = unsanitizeCell(str).trim();
  if (!clean) return [];
  return clean
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
}

function splitPipeField(str) {
  const clean = unsanitizeCell(str).trim();
  if (!clean) return [];
  return clean
    .split(/\s*\|\s*/)
    .map((s) => s.trim())
    .filter(Boolean);
}

export function encodeRow(sheetName, obj) {
  if (sheetName === 'raw_inbox') {
    return [
      sanitizeCell(obj.raw_id),
      sanitizeCell(obj.raw_text),
      sanitizeCell(obj.contributor ?? '匿名'),
      sanitizeCell(obj.source_channel ?? 'web'),
      sanitizeCell(obj.occasion_hint ?? ''),
      sanitizeCell(obj.captured_at),
      sanitizeCell(obj.status ?? 'pending'),
      sanitizeCell(obj.linked_idea_id ?? ''),
      sanitizeCell(obj.triage_note ?? ''),
    ];
  }

  if (sheetName === 'canonical_ideas') {
    return [
      sanitizeCell(obj.idea_id),
      sanitizeCell(obj.title),
      sanitizeCell(obj.one_liner),
      sanitizeCell(obj.details),
      sanitizeCell((obj.occasions ?? []).join(',')),
      sanitizeCell((obj.themes ?? []).join(',')),
      sanitizeCell((obj.formats ?? []).join(',')),
      sanitizeCell((obj.audiences ?? []).join(',')),
      sanitizeCell((obj.venues ?? []).join(',')),
      sanitizeCell(obj.budget_tier ?? 'unknown'),
      sanitizeCell(obj.prep_lead_time ?? 'unknown'),
      sanitizeCell(obj.volunteer_scale ?? 'unknown'),
      sanitizeCell(obj.maturity ?? 'spark'),
      String(obj.mention_count ?? 1),
      sanitizeCell((obj.contributors ?? []).join(',')),
      sanitizeCell((obj.source_raw_ids ?? []).join(',')),
      sanitizeCell((obj.related_idea_ids ?? []).join(',')),
      sanitizeCell((obj.open_questions ?? []).join(' | ')),
      JSON.stringify(obj.execution_history ?? []),
      sanitizeCell(obj.created_at),
      sanitizeCell(obj.updated_at),
    ];
  }

  if (sheetName === 'plan_requests') {
    return [
      sanitizeCell(obj.request_id),
      sanitizeCell(obj.requester),
      sanitizeCell(obj.event_name),
      sanitizeCell(obj.occasion),
      sanitizeCell(obj.target_date ?? ''),
      sanitizeCell((obj.audiences ?? []).join(',')),
      sanitizeCell(obj.venue),
      sanitizeCell(obj.budget_tier ?? 'unknown'),
      sanitizeCell(obj.volunteer_scale ?? 'unknown'),
      obj.duration_hours !== undefined && obj.duration_hours !== null ? String(obj.duration_hours) : '',
      sanitizeCell(obj.must_include ?? ''),
      sanitizeCell(obj.constraints ?? ''),
      sanitizeCell(obj.status ?? 'requested'),
      sanitizeCell(obj.output_plan_id ?? ''),
      sanitizeCell(obj.requested_at),
    ];
  }

  if (sheetName === 'event_plans') {
    return [
      sanitizeCell(obj.plan_id),
      sanitizeCell(obj.request_id ?? ''),
      sanitizeCell(obj.event_name),
      sanitizeCell(obj.occasion),
      sanitizeCell(obj.target_date ?? ''),
      sanitizeCell(obj.summary),
      sanitizeCell((obj.used_idea_ids ?? []).join(',')),
      sanitizeCell(obj.remix_notes ?? ''),
      sanitizeCell(obj.markdown_doc),
      sanitizeCell(obj.schedule_csv),
      sanitizeCell(obj.status ?? 'ready'),
      sanitizeCell(obj.created_at),
      sanitizeCell(obj.updated_at),
    ];
  }

  if (sheetName === 'organize_logs') {
    return [
      sanitizeCell(obj.run_id),
      sanitizeCell(obj.run_at),
      String(obj.pending_found ?? 0),
      String(obj.created_count ?? 0),
      String(obj.merged_count ?? 0),
      String(obj.needs_info_count ?? 0),
      sanitizeCell(obj.digest_markdown),
    ];
  }

  if (sheetName === 'retro_inbox') {
    return [
      sanitizeCell(obj.retro_id),
      sanitizeCell(obj.event_name),
      sanitizeCell(obj.occasion),
      sanitizeCell(obj.event_date),
      sanitizeCell(obj.plan_id ?? ''),
      sanitizeCell((obj.related_idea_ids ?? []).join(',')),
      obj.rating !== undefined && obj.rating !== null && obj.rating !== '' ? String(obj.rating) : '',
      sanitizeCell(obj.what_worked ?? ''),
      sanitizeCell(obj.lessons_learned ?? ''),
      sanitizeCell(obj.actual_volunteers ?? ''),
      sanitizeCell(obj.raw_retro_text ?? ''),
      sanitizeCell(obj.reporter ?? '匿名'),
      sanitizeCell(obj.submitted_at),
      sanitizeCell(obj.status ?? 'pending'),
      sanitizeCell((obj.applied_idea_ids ?? []).join(',')),
      sanitizeCell(obj.retro_note ?? ''),
    ];
  }

  throw new Error(`不支援的分頁名稱：${sheetName}`);
}

export function decodeRows(sheetName, rows2D) {
  const headers = SHEET_HEADERS[sheetName];
  if (!headers) throw new Error(`不支援的分頁名稱：${sheetName}`);
  if (!Array.isArray(rows2D) || rows2D.length === 0) return [];

  // 偵測第一列是否為表頭
  const hasHeader = rows2D[0]?.[0] === headers[0];
  const startIdx = hasHeader ? 1 : 0;
  const results = [];

  for (let i = startIdx; i < rows2D.length; i++) {
    const row = rows2D[i];
    if (!Array.isArray(row) || row.every((c) => !String(c ?? '').trim())) continue;
    const rowNumber = i + 1; // 1-based Google Sheets 列號
    const get = (idx) => unsanitizeCell(row[idx] ?? '');

    let data;
    if (sheetName === 'raw_inbox') {
      data = {
        raw_id: get(0),
        raw_text: get(1),
        contributor: get(2) || '匿名',
        source_channel: get(3) || 'web',
        occasion_hint: get(4),
        captured_at: get(5),
        status: get(6) || 'pending',
        linked_idea_id: get(7),
        triage_note: get(8),
      };
    } else if (sheetName === 'canonical_ideas') {
      let executionHistory = [];
      const rawHistory = (row[18] ?? '').trim();
      if (rawHistory) {
        try {
          const parsed = JSON.parse(rawHistory);
          if (Array.isArray(parsed)) executionHistory = parsed;
        } catch {
          executionHistory = [];
        }
      }
      data = {
        idea_id: get(0),
        title: get(1),
        one_liner: get(2),
        details: get(3),
        occasions: splitCsvField(row[4]),
        themes: splitCsvField(row[5]),
        formats: splitCsvField(row[6]),
        audiences: splitCsvField(row[7]),
        venues: splitCsvField(row[8]),
        budget_tier: get(9) || 'unknown',
        prep_lead_time: get(10) || 'unknown',
        volunteer_scale: get(11) || 'unknown',
        maturity: get(12) || 'spark',
        mention_count: Number.parseInt(get(13), 10) || 1,
        contributors: splitCsvField(row[14]),
        source_raw_ids: splitCsvField(row[15]),
        related_idea_ids: splitCsvField(row[16]),
        open_questions: splitPipeField(row[17]),
        execution_history: executionHistory,
        created_at: get(19),
        updated_at: get(20),
      };
    } else if (sheetName === 'plan_requests') {
      data = {
        request_id: get(0),
        requester: get(1),
        event_name: get(2),
        occasion: get(3),
        target_date: get(4),
        audiences: splitCsvField(row[5]),
        venue: get(6),
        budget_tier: get(7) || 'unknown',
        volunteer_scale: get(8) || 'unknown',
        duration_hours: get(9) ? Number.parseFloat(get(9)) : undefined,
        must_include: get(10),
        constraints: get(11),
        status: get(12) || 'requested',
        output_plan_id: get(13),
        requested_at: get(14),
      };
    } else if (sheetName === 'event_plans') {
      data = {
        plan_id: get(0),
        request_id: get(1),
        event_name: get(2),
        occasion: get(3),
        target_date: get(4),
        summary: get(5),
        used_idea_ids: splitCsvField(row[6]),
        remix_notes: get(7),
        markdown_doc: get(8),
        schedule_csv: get(9),
        status: get(10) || 'ready',
        created_at: get(11),
        updated_at: get(12),
      };
    } else if (sheetName === 'organize_logs') {
      data = {
        run_id: get(0),
        run_at: get(1),
        pending_found: Number.parseInt(get(2), 10) || 0,
        created_count: Number.parseInt(get(3), 10) || 0,
        merged_count: Number.parseInt(get(4), 10) || 0,
        needs_info_count: Number.parseInt(get(5), 10) || 0,
        digest_markdown: get(6),
      };
    } else if (sheetName === 'retro_inbox') {
      const ratingRaw = get(6);
      data = {
        retro_id: get(0),
        event_name: get(1),
        occasion: get(2),
        event_date: get(3),
        plan_id: get(4),
        related_idea_ids: splitCsvField(row[5]),
        rating: ratingRaw ? Number.parseInt(ratingRaw, 10) : null,
        what_worked: get(7),
        lessons_learned: get(8),
        actual_volunteers: get(9),
        raw_retro_text: get(10),
        reporter: get(11) || '匿名',
        submitted_at: get(12),
        status: get(13) || 'pending',
        applied_idea_ids: splitCsvField(row[14]),
        retro_note: get(15),
      };
    }

    results.push({ rowNumber, data });
  }

  return results;
}

/**
 * 產生嚴格符合 `gsheets mutate batch <ID> -f batch.json` 格式的操作陣列（一律使用 `data` 欄位）。
 */
export function buildInitHeaderBatch() {
  return Object.entries(SHEET_HEADERS).map(([sheetName, headers]) => ({
    op: 'write',
    range: `${sheetName}!A1`,
    data: [headers],
  }));
}

export function buildOrganizeBatch({ updatedIdeas = [], newIdeas = [], rawUpdates = [], digest = null }) {
  const ops = [];

  for (const { rowNumber, idea } of updatedIdeas) {
    if (!Number.isInteger(rowNumber) || rowNumber < 2) {
      throw new Error(`updatedIdeas 需要有效的 1-based rowNumber (>= 2)，收到：${rowNumber}`);
    }
    ops.push({
      op: 'write',
      range: `canonical_ideas!A${rowNumber}:U${rowNumber}`,
      data: [encodeRow('canonical_ideas', idea)],
    });
  }

  if (newIdeas.length > 0) {
    ops.push({
      op: 'append',
      range: 'canonical_ideas!A1',
      data: newIdeas.map((idea) => encodeRow('canonical_ideas', idea)),
    });
  }

  for (const { rowNumber, status, linked_idea_id = '', triage_note = '' } of rawUpdates) {
    if (!Number.isInteger(rowNumber) || rowNumber < 2) {
      throw new Error(`rawUpdates 需要有效的 1-based rowNumber (>= 2)，收到：${rowNumber}`);
    }
    // 嚴格只更新 G:I 欄，絕不觸碰 B 欄 raw_text 原話
    ops.push({
      op: 'write',
      range: `raw_inbox!G${rowNumber}:I${rowNumber}`,
      data: [[sanitizeCell(status), sanitizeCell(linked_idea_id), sanitizeCell(triage_note)]],
    });
  }

  if (digest) {
    ops.push({
      op: 'append',
      range: 'organize_logs!A1',
      data: [encodeRow('organize_logs', digest)],
    });
  }

  return ops;
}

/**
 * 產生 Retro Mode 批次寫入檔：更新受影響既有 IDEA（升格 proven）、新增拆出的改良變體點子、僅更新 retro_inbox N:P 欄。
 */
export function buildRetroBatch({ updatedIdeas = [], newVariantIdeas = [], retroUpdates = [] }) {
  const ops = [];

  for (const { rowNumber, idea } of updatedIdeas) {
    if (!Number.isInteger(rowNumber) || rowNumber < 2) {
      throw new Error(`updatedIdeas 需要有效的 1-based rowNumber (>= 2)，收到：${rowNumber}`);
    }
    ops.push({
      op: 'write',
      range: `canonical_ideas!A${rowNumber}:U${rowNumber}`,
      data: [encodeRow('canonical_ideas', idea)],
    });
  }

  if (newVariantIdeas.length > 0) {
    ops.push({
      op: 'append',
      range: 'canonical_ideas!A1',
      data: newVariantIdeas.map((idea) => encodeRow('canonical_ideas', idea)),
    });
  }

  for (const { rowNumber, status, applied_idea_ids = [], retro_note = '' } of retroUpdates) {
    if (!Number.isInteger(rowNumber) || rowNumber < 2) {
      throw new Error(`retroUpdates 需要有效的 1-based rowNumber (>= 2)，收到：${rowNumber}`);
    }
    // 嚴格只更新 N:P 欄，絕不覆寫原始檢討內容
    ops.push({
      op: 'write',
      range: `retro_inbox!N${rowNumber}:P${rowNumber}`,
      data: [[sanitizeCell(status), sanitizeCell(applied_idea_ids.join(',')), sanitizeCell(retro_note)]],
    });
  }

  return ops;
}

// CLI：快速產出初始化表頭 batch.json
if (process.argv[1] && path.resolve(process.argv[1]) === __filename) {
  const cmd = process.argv[2];
  if (cmd === 'init-headers') {
    const outIdx = process.argv.indexOf('--out');
    const ops = buildInitHeaderBatch();
    const json = JSON.stringify(ops, null, 2);
    if (outIdx >= 0 && process.argv[outIdx + 1]) {
      fs.writeFileSync(process.argv[outIdx + 1], json, 'utf8');
      console.log(`已輸出 5 分頁表頭批次檔：${process.argv[outIdx + 1]}`);
    } else {
      console.log(json);
    }
  } else {
    console.error('用法：node sheets-codec.mjs init-headers [--out batch-headers.json]');
    process.exit(2);
  }
}
