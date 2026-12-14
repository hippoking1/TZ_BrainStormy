import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { validateEventPlan, getLabelMap, MAX_SHEET_CELL_CHARS } from './validate.mjs';
import { encodeRow, sanitizeCell } from './sheets-codec.mjs';

const __filename = fileURLToPath(import.meta.url);

const ORIGIN_BADGE = {
  existing: '庫內既有',
  remix: '跨場合 Remix',
  net_new: '全新補白',
};

function labelOf(map, key, slug) {
  return map[key]?.[slug] ?? slug;
}

function escapeCsvCell(value) {
  const safe = sanitizeCell(value ?? '');
  if (/[",\r\n]/.test(safe)) {
    return `"${safe.replace(/"/g, '""')}"`;
  }
  return safe;
}

export function renderScheduleCsv(plan) {
  const header = ['時間段', '時長(分)', '環節名稱', '執行內容', '引用點子', '負責組別', '人力需求', '道具與注意事項'];
  const lines = [header.map(escapeCsvCell).join(',')];

  for (const row of plan.run_of_show) {
    lines.push(
      [
        row.time_slot,
        String(row.duration_min),
        row.segment,
        row.activity_detail,
        (row.idea_refs ?? []).join(' '),
        row.owner_team,
        row.volunteers_needed ?? '',
        row.props_and_notes ?? '',
      ]
        .map(escapeCsvCell)
        .join(',')
    );
  }

  return lines.join('\r\n');
}

export function renderPlanMarkdown(plan) {
  const labels = getLabelMap();
  const occasionLabel = labelOf(labels, 'occasions', plan.occasion);
  const venueLabel = labelOf(labels, 'venues', plan.venue);
  const audienceLabels = plan.audiences.map((a) => labelOf(labels, 'audiences', a)).join('、');
  const budgetLabel = plan.budget_tier ? labelOf(labels, 'budget_tier', plan.budget_tier) : '尚未評估';
  const totalMinutes = plan.run_of_show.reduce((sum, s) => sum + (s.duration_min || 0), 0);

  const lines = [];
  lines.push(`# ${plan.event_name}`);
  lines.push('');
  lines.push('| 項目 | 內容 |');
  lines.push('|---|---|');
  lines.push(`| 企劃編號 | \`${plan.plan_id}\`${plan.request_id ? `（來源申請：\`${plan.request_id}\`）` : ''} |`);
  lines.push(`| 活動場合 | ${occasionLabel} (\`${plan.occasion}\`) |`);
  lines.push(`| 預計日期 | ${plan.target_date} |`);
  lines.push(`| 活動場域 | ${venueLabel} |`);
  lines.push(`| 目標受眾 | ${audienceLabels} |`);
  lines.push(`| 預算級距 | ${budgetLabel} |`);
  lines.push(`| 預計總時長 | ${plan.duration_hours ?? (totalMinutes / 60).toFixed(1)} 小時（共 ${totalMinutes} 分鐘） |`);
  lines.push('');

  lines.push('## 一、企劃摘要與設計主軸');
  lines.push('');
  lines.push(plan.summary);
  lines.push('');

  lines.push('## 二、採用點子與原提議人溯源');
  lines.push('');
  lines.push('| 類型 | 點子名稱 | 來源編號 | 原提議人 | 適配理由與改編說明 |');
  lines.push('|---|---|---|---|---|');
  for (const sel of plan.idea_selections) {
    const badge = ORIGIN_BADGE[sel.origin_type] ?? sel.origin_type;
    const refs = (sel.source_idea_ids ?? []).length > 0 ? sel.source_idea_ids.join(', ') : '—';
    const contribs = (sel.contributors ?? []).length > 0 ? sel.contributors.join('、') : 'AI 補白';
    const note = sel.adaptation_notes ? `${sel.fit_reason}（改編：${sel.adaptation_notes}）` : sel.fit_reason;
    lines.push(`| [${badge}] | ${sel.title} | ${refs} | ${contribs} | ${note.replace(/\|/g, '／')} |`);
  }
  lines.push('');

  lines.push('## 三、活動流程表（Run-of-Show）');
  lines.push('');
  lines.push('| 時間段 | 時長 | 環節名稱 | 執行細節 | 引用點子 | 負責組別 | 道具與備註 |');
  lines.push('|---|---:|---|---|---|---|---|');
  for (const slot of plan.run_of_show) {
    const refs = (slot.idea_refs ?? []).join(', ') || '—';
    const props = [slot.volunteers_needed ? `人力：${slot.volunteers_needed}` : '', slot.props_and_notes ?? '']
      .filter(Boolean)
      .join('；');
    lines.push(
      `| ${slot.time_slot} | ${slot.duration_min}m | ${slot.segment} | ${slot.activity_detail.replace(/\|/g, '／')} | ${refs} | ${slot.owner_team} | ${props.replace(/\|/g, '／') || '—'} |`
    );
  }
  lines.push('');

  if (plan.volunteer_roles && plan.volunteer_roles.length > 0) {
    lines.push('## 四、志工分組分工');
    lines.push('');
    lines.push('| 功能組 | 建議人數 | 職責說明 |');
    lines.push('|---|---|---|');
    for (const r of plan.volunteer_roles) {
      lines.push(`| ${r.team} | ${r.headcount} | ${r.responsibilities.replace(/\|/g, '／')} |`);
    }
    lines.push('');
  }

  lines.push('## 五、行前檢核與應變清單');
  lines.push('');
  lines.push('### 環保茹素與減碳');
  plan.checklist.eco_and_veg.forEach((item) => lines.push(`- [ ] ${item}`));
  lines.push('');
  lines.push('### 無障礙與現場安全');
  plan.checklist.accessibility_and_safety.forEach((item) => lines.push(`- [ ] ${item}`));
  lines.push('');
  lines.push('### 雨備與突發狀況備案');
  plan.checklist.rain_or_backup_plan.forEach((item) => lines.push(`- [ ] ${item}`));
  if (plan.checklist.supplies && plan.checklist.supplies.length > 0) {
    lines.push('');
    lines.push('### 關鍵物資清單');
    plan.checklist.supplies.forEach((item) => lines.push(`- [ ] ${item}`));
  }

  return lines.join('\n');
}

export function buildEventPlanRecord(plan, { requestRowNumber = null } = {}) {
  const check = validateEventPlan(plan);
  if (!check.valid) {
    throw new Error(`event_plan 驗證失敗：\n- ${check.errors.join('\n- ')}`);
  }

  const markdown_doc = renderPlanMarkdown(plan);
  if (markdown_doc.length > MAX_SHEET_CELL_CHARS) {
    throw new Error(`markdown_doc 長度 ${markdown_doc.length} 超過 Google Sheets 儲存格安全上限 ${MAX_SHEET_CELL_CHARS}`);
  }
  const schedule_csv = renderScheduleCsv(plan);

  const usedIds = new Set();
  const remixParts = [];
  for (const sel of plan.idea_selections) {
    for (const id of sel.source_idea_ids ?? []) usedIds.add(id);
    if (sel.origin_type === 'remix') {
      remixParts.push(`${sel.title}（${(sel.source_idea_ids ?? []).join('+')}）`);
    }
  }
  for (const slot of plan.run_of_show) {
    for (const id of slot.idea_refs ?? []) usedIds.add(id);
  }

  const sheetRecord = {
    plan_id: plan.plan_id,
    request_id: plan.request_id ?? '',
    event_name: plan.event_name,
    occasion: plan.occasion,
    target_date: plan.target_date,
    summary: plan.summary,
    used_idea_ids: [...usedIds],
    remix_notes: remixParts.join('；'),
    markdown_doc,
    schedule_csv,
    status: plan.status,
    created_at: plan.created_at,
    updated_at: plan.updated_at,
  };

  const batchOps = [
    {
      op: 'append',
      range: 'event_plans!A1',
      data: [encodeRow('event_plans', sheetRecord)],
    },
  ];

  if (Number.isInteger(requestRowNumber) && requestRowNumber >= 2) {
    batchOps.push({
      op: 'write',
      range: `plan_requests!M${requestRowNumber}:N${requestRowNumber}`,
      data: [['completed', sanitizeCell(plan.plan_id)]],
    });
  }

  return { sheetRecord, markdown_doc, schedule_csv, batchOps };
}

// CLI 入口
if (process.argv[1] && path.resolve(process.argv[1]) === __filename) {
  const args = process.argv.slice(2);
  const inputIdx = args.indexOf('--input');
  const outDirIdx = args.indexOf('--out-dir');
  const reqRowIdx = args.indexOf('--request-row');

  const inputPath = inputIdx >= 0 ? args[inputIdx + 1] : null;
  const outDir = outDirIdx >= 0 ? args[outDirIdx + 1] : null;
  const requestRowNumber = reqRowIdx >= 0 ? Number.parseInt(args[reqRowIdx + 1], 10) : null;

  if (!inputPath) {
    console.error('用法：node export-plan.mjs --input <plan.json> [--out-dir <輸出資料夾>] [--request-row <列號>]');
    process.exit(2);
  }

  try {
    const plan = JSON.parse(fs.readFileSync(inputPath, 'utf8'));
    const { sheetRecord, markdown_doc, schedule_csv, batchOps } = buildEventPlanRecord(plan, { requestRowNumber });

    if (outDir) {
      fs.mkdirSync(outDir, { recursive: true });
      const mdPath = path.join(outDir, `${plan.plan_id}.md`);
      const csvPath = path.join(outDir, `${plan.plan_id}-schedule.csv`);
      const batchPath = path.join(outDir, `${plan.plan_id}-batch.json`);
      fs.writeFileSync(mdPath, markdown_doc, 'utf8');
      // 加上 UTF-8 BOM 確保 Windows Excel 直接點開不亂碼
      fs.writeFileSync(csvPath, `\uFEFF${schedule_csv}`, 'utf8');
      fs.writeFileSync(batchPath, JSON.stringify(batchOps, null, 2), 'utf8');
      console.log(
        JSON.stringify(
          {
            plan_id: sheetRecord.plan_id,
            used_idea_ids: sheetRecord.used_idea_ids,
            markdown_chars: markdown_doc.length,
            files: { mdPath, csvPath, batchPath },
          },
          null,
          2
        )
      );
    } else {
      console.log(JSON.stringify({ sheetRecord, batchOps }, null, 2));
    }
  } catch (err) {
    console.error(`匯出失敗：${err.message}`);
    process.exit(1);
  }
}
