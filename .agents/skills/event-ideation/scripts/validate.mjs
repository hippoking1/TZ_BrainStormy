import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const SKILL_ROOT = path.resolve(__dirname, '..');
const TAXONOMY_PATH = path.join(SKILL_ROOT, 'references', 'taxonomy.json');

export const MAX_SHEET_CELL_CHARS = 45000;

let cachedTaxonomy = null;

export function loadTaxonomy() {
  if (!cachedTaxonomy) {
    cachedTaxonomy = JSON.parse(fs.readFileSync(TAXONOMY_PATH, 'utf8'));
  }
  return cachedTaxonomy;
}

export function getTaxonomySets() {
  const tax = loadTaxonomy();
  const toSet = (arr) => new Set(arr.map((item) => (typeof item === 'string' ? item : item.slug)));

  return {
    occasions: toSet(tax.facets.occasions),
    themes: toSet(tax.facets.themes),
    formats: toSet(tax.facets.formats),
    audiences: toSet(tax.facets.audiences),
    venues: toSet(tax.facets.venues),
    budget_tier: toSet(tax.enums.budget_tier),
    prep_lead_time: toSet(tax.enums.prep_lead_time),
    volunteer_scale: toSet(tax.enums.volunteer_scale),
    maturity: toSet(tax.enums.maturity),
    raw_status: toSet(tax.enums.raw_status),
    source_channel: toSet(tax.enums.source_channel),
    request_status: toSet(tax.enums.request_status),
    plan_status: toSet(tax.enums.plan_status),
    origin_type: toSet(tax.enums.origin_type),
  };
}

export function getLabelMap() {
  const tax = loadTaxonomy();
  const map = {};
  for (const [facetName, items] of Object.entries(tax.facets)) {
    map[facetName] = Object.fromEntries(items.map((it) => [it.slug, it.label]));
  }
  for (const [enumName, items] of Object.entries(tax.enums)) {
    if (Array.isArray(items) && items.length > 0 && typeof items[0] === 'object') {
      map[enumName] = Object.fromEntries(items.map((it) => [it.slug, it.label]));
    }
  }
  return map;
}

function isNonEmptyString(val) {
  return typeof val === 'string' && val.trim().length > 0;
}

function isIsoDateTime(val) {
  return typeof val === 'string' && !Number.isNaN(Date.parse(val));
}

function checkSlugArray(arr, allowedSet, fieldName, errors, { minItems = 1 } = {}) {
  if (!Array.isArray(arr)) {
    errors.push(`${fieldName} 必須是陣列`);
    return;
  }
  if (arr.length < minItems) {
    errors.push(`${fieldName} 至少需要 ${minItems} 個項目`);
    return;
  }
  for (const slug of arr) {
    if (!allowedSet.has(slug)) {
      errors.push(`${fieldName} 包含未定義於 taxonomy.json 的值：「${slug}」`);
    }
  }
}

export function validateRawCapture(obj) {
  const errors = [];
  const sets = getTaxonomySets();
  if (!obj || typeof obj !== 'object') {
    return { valid: false, errors: ['資料必須是物件'] };
  }
  if (!/^RAW-\d{8}-\d{3,}$/.test(obj.raw_id ?? '')) {
    errors.push(`raw_id 格式錯誤（應為 RAW-YYYYMMDD-NNN）：${obj.raw_id}`);
  }
  if (!isNonEmptyString(obj.raw_text)) {
    errors.push('raw_text 不可為空');
  } else if (obj.raw_text.length > 10000) {
    errors.push('raw_text 超過 10,000 字元上限');
  }
  if (!isNonEmptyString(obj.contributor)) {
    errors.push('contributor 不可為空（無署名請填「匿名」）');
  }
  if (!sets.source_channel.has(obj.source_channel)) {
    errors.push(`source_channel 無效：${obj.source_channel}`);
  }
  if (!isIsoDateTime(obj.captured_at)) {
    errors.push(`captured_at 非有效 ISO-8601 時間：${obj.captured_at}`);
  }
  if (!sets.raw_status.has(obj.status)) {
    errors.push(`status 無效：${obj.status}`);
  }
  return { valid: errors.length === 0, errors };
}

export function validateCanonicalIdea(obj) {
  const errors = [];
  const sets = getTaxonomySets();
  if (!obj || typeof obj !== 'object') {
    return { valid: false, errors: ['資料必須是物件'] };
  }
  if (!/^IDEA-\d{4,}$/.test(obj.idea_id ?? '')) {
    errors.push(`idea_id 格式錯誤（應為 IDEA-XXXX）：${obj.idea_id}`);
  }
  if (!isNonEmptyString(obj.title) || obj.title.trim().length < 2 || obj.title.length > 120) {
    errors.push('title 長度須介於 2–120 字');
  }
  if (!isNonEmptyString(obj.one_liner) || obj.one_liner.trim().length < 4 || obj.one_liner.length > 300) {
    errors.push('one_liner 長度須介於 4–300 字');
  }
  if (!isNonEmptyString(obj.details) || obj.details.length > 15000) {
    errors.push('details 不可為空且不可超過 15,000 字元');
  }

  checkSlugArray(obj.occasions, sets.occasions, 'occasions', errors);
  checkSlugArray(obj.themes, sets.themes, 'themes', errors);
  checkSlugArray(obj.formats, sets.formats, 'formats', errors);
  checkSlugArray(obj.audiences, sets.audiences, 'audiences', errors);
  checkSlugArray(obj.venues, sets.venues, 'venues', errors);

  if (!sets.budget_tier.has(obj.budget_tier)) {
    errors.push(`budget_tier 無效：${obj.budget_tier}`);
  }
  if (!sets.prep_lead_time.has(obj.prep_lead_time)) {
    errors.push(`prep_lead_time 無效：${obj.prep_lead_time}`);
  }
  if (!sets.volunteer_scale.has(obj.volunteer_scale)) {
    errors.push(`volunteer_scale 無效：${obj.volunteer_scale}`);
  }
  if (!sets.maturity.has(obj.maturity)) {
    errors.push(`maturity 無效：${obj.maturity}`);
  }
  if (!Number.isInteger(obj.mention_count) || obj.mention_count < 1) {
    errors.push(`mention_count 必須是 >= 1 的整數：${obj.mention_count}`);
  }
  if (!Array.isArray(obj.contributors) || obj.contributors.length < 1) {
    errors.push('contributors 至少需包含 1 位提議人');
  }
  if (!Array.isArray(obj.source_raw_ids) || obj.source_raw_ids.length < 1) {
    errors.push('source_raw_ids 至少需包含 1 筆來源 raw_id');
  }
  if (obj.execution_history !== undefined) {
    if (!Array.isArray(obj.execution_history)) {
      errors.push('execution_history 必須是陣列');
    } else {
      obj.execution_history.forEach((h, i) => {
        if (!isNonEmptyString(h.event_name)) errors.push(`execution_history[${i}].event_name 不可為空`);
        if (!/^\d{4}-\d{2}-\d{2}$/.test(h.date ?? '')) errors.push(`execution_history[${i}].date 須為 YYYY-MM-DD`);
        if (!Number.isInteger(h.rating) || h.rating < 1 || h.rating > 5) {
          errors.push(`execution_history[${i}].rating 須為 1–5 整數`);
        }
        if (!isNonEmptyString(h.what_worked)) errors.push(`execution_history[${i}].what_worked 不可為空`);
        if (h.occasion && !sets.occasions.has(h.occasion)) {
          errors.push(`execution_history[${i}].occasion 非合法 slug：${h.occasion}`);
        }
      });
    }
  }
  if (!isIsoDateTime(obj.created_at)) errors.push(`created_at 非有效 ISO-8601 時間：${obj.created_at}`);
  if (!isIsoDateTime(obj.updated_at)) errors.push(`updated_at 非有效 ISO-8601 時間：${obj.updated_at}`);

  return { valid: errors.length === 0, errors };
}

export function validatePlanRequest(obj) {
  const errors = [];
  const sets = getTaxonomySets();
  if (!obj || typeof obj !== 'object') {
    return { valid: false, errors: ['資料必須是物件'] };
  }
  if (!/^REQ-\d{8}-\d{3,}$/.test(obj.request_id ?? '')) {
    errors.push(`request_id 格式錯誤（應為 REQ-YYYYMMDD-NNN）：${obj.request_id}`);
  }
  if (!isNonEmptyString(obj.requester)) errors.push('requester 不可為空');
  if (!isNonEmptyString(obj.event_name)) errors.push('event_name 不可為空');
  if (!sets.occasions.has(obj.occasion)) errors.push(`occasion 非合法 slug：${obj.occasion}`);
  checkSlugArray(obj.audiences, sets.audiences, 'audiences', errors);
  if (!sets.venues.has(obj.venue)) errors.push(`venue 非合法 slug：${obj.venue}`);
  if (obj.budget_tier && !sets.budget_tier.has(obj.budget_tier)) {
    errors.push(`budget_tier 無效：${obj.budget_tier}`);
  }
  if (obj.volunteer_scale && !sets.volunteer_scale.has(obj.volunteer_scale)) {
    errors.push(`volunteer_scale 無效：${obj.volunteer_scale}`);
  }
  if (!sets.request_status.has(obj.status)) errors.push(`status 無效：${obj.status}`);
  if (!isIsoDateTime(obj.requested_at)) errors.push(`requested_at 非有效 ISO-8601 時間：${obj.requested_at}`);
  return { valid: errors.length === 0, errors };
}

export function validateEventPlan(obj) {
  const errors = [];
  const sets = getTaxonomySets();
  if (!obj || typeof obj !== 'object') {
    return { valid: false, errors: ['資料必須是物件'] };
  }
  if (!/^PLAN-\d{8}-\d{3,}$/.test(obj.plan_id ?? '')) {
    errors.push(`plan_id 格式錯誤（應為 PLAN-YYYYMMDD-NNN）：${obj.plan_id}`);
  }
  if (!isNonEmptyString(obj.event_name)) errors.push('event_name 不可為空');
  if (!sets.occasions.has(obj.occasion)) errors.push(`occasion 非合法 slug：${obj.occasion}`);
  if (!isNonEmptyString(obj.target_date)) errors.push('target_date 不可為空');
  checkSlugArray(obj.audiences, sets.audiences, 'audiences', errors);
  if (!sets.venues.has(obj.venue)) errors.push(`venue 非合法 slug：${obj.venue}`);
  if (obj.budget_tier && !sets.budget_tier.has(obj.budget_tier)) {
    errors.push(`budget_tier 無效：${obj.budget_tier}`);
  }
  if (!isNonEmptyString(obj.summary) || obj.summary.trim().length < 10) {
    errors.push('summary 至少需 10 字');
  }
  if (!Array.isArray(obj.idea_selections) || obj.idea_selections.length < 1) {
    errors.push('idea_selections 至少需 1 項');
  } else {
    obj.idea_selections.forEach((sel, i) => {
      if (!sets.origin_type.has(sel.origin_type)) {
        errors.push(`idea_selections[${i}].origin_type 無效：${sel.origin_type}`);
      }
      if ((sel.origin_type === 'existing' || sel.origin_type === 'remix') && (!Array.isArray(sel.source_idea_ids) || sel.source_idea_ids.length < 1)) {
        errors.push(`idea_selections[${i}] 為 ${sel.origin_type} 時必須填寫 source_idea_ids`);
      }
      if (!isNonEmptyString(sel.title)) errors.push(`idea_selections[${i}].title 不可為空`);
      if (!isNonEmptyString(sel.fit_reason)) errors.push(`idea_selections[${i}].fit_reason 不可為空`);
    });
  }
  if (!Array.isArray(obj.run_of_show) || obj.run_of_show.length < 1) {
    errors.push('run_of_show 至少需 1 個流程環節');
  } else {
    obj.run_of_show.forEach((slot, i) => {
      if (!isNonEmptyString(slot.time_slot)) errors.push(`run_of_show[${i}].time_slot 不可為空`);
      if (!Number.isInteger(slot.duration_min) || slot.duration_min < 1) {
        errors.push(`run_of_show[${i}].duration_min 須為正整數`);
      }
      if (!isNonEmptyString(slot.segment)) errors.push(`run_of_show[${i}].segment 不可為空`);
      if (!isNonEmptyString(slot.activity_detail)) errors.push(`run_of_show[${i}].activity_detail 不可為空`);
      if (!isNonEmptyString(slot.owner_team)) errors.push(`run_of_show[${i}].owner_team 不可為空`);
    });
  }
  if (!Array.isArray(obj.volunteer_roles)) {
    errors.push('volunteer_roles 必須是陣列');
  }
  if (!obj.checklist || typeof obj.checklist !== 'object') {
    errors.push('checklist 不可為空');
  } else {
    for (const key of ['eco_and_veg', 'accessibility_and_safety', 'rain_or_backup_plan']) {
      if (!Array.isArray(obj.checklist[key]) || obj.checklist[key].length < 1) {
        errors.push(`checklist.${key} 至少需 1 條檢核項目`);
      }
    }
  }
  if (!sets.plan_status.has(obj.status)) errors.push(`status 無效：${obj.status}`);
  if (!isIsoDateTime(obj.created_at)) errors.push(`created_at 非有效 ISO-8601 時間`);
  if (!isIsoDateTime(obj.updated_at)) errors.push(`updated_at 非有效 ISO-8601 時間`);

  return { valid: errors.length === 0, errors };
}

export function validateOrganizeDigest(obj) {
  const errors = [];
  if (!obj || typeof obj !== 'object') {
    return { valid: false, errors: ['資料必須是物件'] };
  }
  if (!/^RUN-\d{8}-\d{6}$/.test(obj.run_id ?? '')) {
    errors.push(`run_id 格式錯誤（應為 RUN-YYYYMMDD-HHMMSS）：${obj.run_id}`);
  }
  if (!isIsoDateTime(obj.run_at)) errors.push('run_at 非有效 ISO-8601 時間');
  for (const field of ['pending_found', 'created_count', 'merged_count', 'needs_info_count']) {
    if (!Number.isInteger(obj[field]) || obj[field] < 0) {
      errors.push(`${field} 須為 >= 0 整數`);
    }
  }
  if (!isNonEmptyString(obj.digest_markdown)) {
    errors.push('digest_markdown 不可為空');
  } else if (obj.digest_markdown.length > MAX_SHEET_CELL_CHARS) {
    errors.push(`digest_markdown 超過試算表儲存格安全上限 (${MAX_SHEET_CELL_CHARS} 字元)`);
  }
  return { valid: errors.length === 0, errors };
}

export function validateRetroSubmission(obj) {
  const errors = [];
  const sets = getTaxonomySets();
  if (!obj || typeof obj !== 'object') {
    return { valid: false, errors: ['資料必須是物件'] };
  }
  if (!/^RETRO-\d{8}-\d{3,}$/.test(obj.retro_id ?? '')) {
    errors.push(`retro_id 格式錯誤（應為 RETRO-YYYYMMDD-NNN）：${obj.retro_id}`);
  }
  if (!isNonEmptyString(obj.event_name) || obj.event_name.trim().length < 2) {
    errors.push('event_name 不可為空且至少 2 字');
  }
  if (!sets.occasions.has(obj.occasion)) {
    errors.push(`occasion 非合法 slug：${obj.occasion}`);
  }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(obj.event_date ?? '')) {
    errors.push(`event_date 格式錯誤（須為 YYYY-MM-DD）：${obj.event_date}`);
  }
  if (obj.rating !== undefined && obj.rating !== null && obj.rating !== '') {
    if (!Number.isInteger(obj.rating) || obj.rating < 1 || obj.rating > 5) {
      errors.push(`rating 須為 1–5 整數：${obj.rating}`);
    }
  }
  const hasContent =
    isNonEmptyString(obj.what_worked) || isNonEmptyString(obj.lessons_learned) || isNonEmptyString(obj.raw_retro_text);
  if (!hasContent) {
    errors.push('what_worked、lessons_learned 與 raw_retro_text 至少需填寫其中一項');
  }
  if (obj.raw_retro_text && obj.raw_retro_text.length > 15000) {
    errors.push('raw_retro_text 超過 15,000 字元上限');
  }
  if (!isNonEmptyString(obj.reporter)) {
    errors.push('reporter 不可為空（無署名請填「匿名」）');
  }
  if (!isIsoDateTime(obj.submitted_at)) {
    errors.push(`submitted_at 非有效 ISO-8601 時間：${obj.submitted_at}`);
  }
  if (!sets.raw_status.has(obj.status)) {
    errors.push(`status 無效：${obj.status}`);
  }
  return { valid: errors.length === 0, errors };
}

export function validateByType(type, payload) {
  const validators = {
    raw: validateRawCapture,
    idea: validateCanonicalIdea,
    request: validatePlanRequest,
    plan: validateEventPlan,
    digest: validateOrganizeDigest,
    retro: validateRetroSubmission,
  };
  const fn = validators[type];
  if (!fn) {
    return { valid: false, errors: [`未知驗證類型：${type}（支援 raw | idea | request | plan | digest | retro）`] };
  }
  if (Array.isArray(payload)) {
    const errors = [];
    payload.forEach((item, idx) => {
      const res = fn(item);
      if (!res.valid) {
        res.errors.forEach((e) => errors.push(`[#${idx}] ${e}`));
      }
    });
    return { valid: errors.length === 0, errors };
  }
  return fn(payload);
}

// CLI 入口
if (process.argv[1] && path.resolve(process.argv[1]) === __filename) {
  const args = process.argv.slice(2);
  const typeIdx = args.indexOf('--type');
  const fileIdx = args.indexOf('--file');
  const type = typeIdx >= 0 ? args[typeIdx + 1] : null;
  const file = fileIdx >= 0 ? args[fileIdx + 1] : null;

  if (!type || !file) {
    console.error('用法：node validate.mjs --type <raw|idea|request|plan|digest|retro> --file <json路徑>');
    process.exit(2);
  }

  try {
    const raw = fs.readFileSync(file, 'utf8');
    const data = JSON.parse(raw);
    const result = validateByType(type, data);
    if (result.valid) {
      console.log(JSON.stringify({ valid: true, type, count: Array.isArray(data) ? data.length : 1 }, null, 2));
      process.exit(0);
    } else {
      console.error(JSON.stringify({ valid: false, type, errors: result.errors }, null, 2));
      process.exit(1);
    }
  } catch (err) {
    console.error(`驗證失敗：${err.message}`);
    process.exit(1);
  }
}
