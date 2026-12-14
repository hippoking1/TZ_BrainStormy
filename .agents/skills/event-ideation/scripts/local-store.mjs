import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { SHEET_HEADERS, encodeRow, decodeRows } from './sheets-codec.mjs';
import {
  validateRawCapture,
  validateCanonicalIdea,
  validatePlanRequest,
  validateOrganizeDigest,
  validateRetroSubmission,
} from './validate.mjs';
import { buildEventPlanRecord } from './export-plan.mjs';

const __filename = fileURLToPath(import.meta.url);

export class LocalSheetStore {
  constructor(filePath) {
    this.filePath = path.resolve(filePath);
  }

  init({ force = false } = {}) {
    if (!force && fs.existsSync(this.filePath)) {
      return this.loadWorkbook();
    }
    const workbook = {};
    for (const [name, headers] of Object.entries(SHEET_HEADERS)) {
      workbook[name] = [headers];
    }
    this.saveWorkbook(workbook);
    return workbook;
  }

  loadWorkbook() {
    if (!fs.existsSync(this.filePath)) {
      return this.init();
    }
    return JSON.parse(fs.readFileSync(this.filePath, 'utf8'));
  }

  saveWorkbook(workbook) {
    fs.mkdirSync(path.dirname(this.filePath), { recursive: true });
    fs.writeFileSync(this.filePath, JSON.stringify(workbook, null, 2), 'utf8');
  }

  readSheet(sheetName) {
    const wb = this.loadWorkbook();
    return decodeRows(sheetName, wb[sheetName] ?? [SHEET_HEADERS[sheetName]]);
  }

  capture(rawObj) {
    const check = validateRawCapture(rawObj);
    if (!check.valid) throw new Error(`raw_capture 驗證失敗：${check.errors.join('；')}`);
    const wb = this.loadWorkbook();
    wb.raw_inbox.push(encodeRow('raw_inbox', rawObj));
    this.saveWorkbook(wb);
    return rawObj;
  }

  addPlanRequest(reqObj) {
    const check = validatePlanRequest(reqObj);
    if (!check.valid) throw new Error(`plan_request 驗證失敗：${check.errors.join('；')}`);
    const wb = this.loadWorkbook();
    wb.plan_requests.push(encodeRow('plan_requests', reqObj));
    this.saveWorkbook(wb);
    return reqObj;
  }

  submitRetro(retroObj) {
    const check = validateRetroSubmission(retroObj);
    if (!check.valid) throw new Error(`retro_submission 驗證失敗：${check.errors.join('；')}`);
    const wb = this.loadWorkbook();
    if (!wb.retro_inbox) wb.retro_inbox = [SHEET_HEADERS.retro_inbox];
    wb.retro_inbox.push(encodeRow('retro_inbox', retroObj));
    this.saveWorkbook(wb);
    return retroObj;
  }

  listPendingRetros() {
    return this.readSheet('retro_inbox').filter((r) => r.data.status === 'pending');
  }

  listPending() {
    return this.readSheet('raw_inbox').filter((r) => r.data.status === 'pending');
  }

  listIdeas() {
    return this.readSheet('canonical_ideas');
  }

  listRequests(status = null) {
    const rows = this.readSheet('plan_requests');
    return status ? rows.filter((r) => r.data.status === status) : rows;
  }

  searchIdeas({ occasion, audience, venue, theme, keyword } = {}) {
    return this.listIdeas().filter(({ data }) => {
      if (occasion && !data.occasions.includes(occasion) && !data.occasions.includes('any-occasion')) {
        return false;
      }
      if (audience && !data.audiences.includes(audience) && !data.audiences.includes('cross-gen')) {
        return false;
      }
      if (venue && !data.venues.includes(venue)) return false;
      if (theme && !data.themes.includes(theme)) return false;
      if (keyword) {
        const hay = `${data.title} ${data.one_liner} ${data.details}`.toLowerCase();
        if (!hay.includes(keyword.toLowerCase())) return false;
      }
      return true;
    });
  }

  applyOrganize({ updatedIdeas = [], newIdeas = [], rawUpdates = [], digest = null }) {
    for (const item of updatedIdeas) {
      const check = validateCanonicalIdea(item.idea);
      if (!check.valid) throw new Error(`更新點子 ${item.idea?.idea_id} 驗證失敗：${check.errors.join('；')}`);
    }
    for (const idea of newIdeas) {
      const check = validateCanonicalIdea(idea);
      if (!check.valid) throw new Error(`新增點子 ${idea?.idea_id} 驗證失敗：${check.errors.join('；')}`);
    }
    if (digest) {
      const check = validateOrganizeDigest(digest);
      if (!check.valid) throw new Error(`organize_digest 驗證失敗：${check.errors.join('；')}`);
    }

    const wb = this.loadWorkbook();

    for (const { rowNumber, idea } of updatedIdeas) {
      if (!wb.canonical_ideas[rowNumber - 1]) {
        throw new Error(`canonical_ideas 列號 ${rowNumber} 不存在`);
      }
      wb.canonical_ideas[rowNumber - 1] = encodeRow('canonical_ideas', idea);
    }

    for (const idea of newIdeas) {
      wb.canonical_ideas.push(encodeRow('canonical_ideas', idea));
    }

    for (const { rowNumber, status, linked_idea_id = '', triage_note = '' } of rawUpdates) {
      const row = wb.raw_inbox[rowNumber - 1];
      if (!row) throw new Error(`raw_inbox 列號 ${rowNumber} 不存在`);
      // 只修改 G:I 欄，保留原話
      row[6] = status;
      row[7] = linked_idea_id;
      row[8] = triage_note;
    }

    if (digest) {
      wb.organize_logs.push(encodeRow('organize_logs', digest));
    }

    this.saveWorkbook(wb);
    return {
      updated: updatedIdeas.length,
      created: newIdeas.length,
      rawUpdated: rawUpdates.length,
    };
  }

  savePlan(plan, { requestRowNumber = null } = {}) {
    const { sheetRecord, markdown_doc, schedule_csv } = buildEventPlanRecord(plan, { requestRowNumber });
    const wb = this.loadWorkbook();
    wb.event_plans.push(encodeRow('event_plans', sheetRecord));
    if (Number.isInteger(requestRowNumber) && requestRowNumber >= 2) {
      const reqRow = wb.plan_requests[requestRowNumber - 1];
      if (!reqRow) throw new Error(`plan_requests 列號 ${requestRowNumber} 不存在`);
      reqRow[12] = 'completed';
      reqRow[13] = plan.plan_id;
    }
    this.saveWorkbook(wb);
    return { sheetRecord, markdown_doc, schedule_csv };
  }

  appendRetro(ideaId, retroEntry) {
    const ideas = this.listIdeas();
    const target = ideas.find((r) => r.data.idea_id === ideaId);
    if (!target) throw new Error(`找不到點子：${ideaId}`);
    const updated = {
      ...target.data,
      maturity: 'proven',
      execution_history: [...target.data.execution_history, retroEntry],
      updated_at: new Date().toISOString(),
    };
    const check = validateCanonicalIdea(updated);
    if (!check.valid) throw new Error(`retro 更新驗證失敗：${check.errors.join('；')}`);
    const wb = this.loadWorkbook();
    wb.canonical_ideas[target.rowNumber - 1] = encodeRow('canonical_ideas', updated);
    this.saveWorkbook(wb);
    return updated;
  }

  applyRetroBatch({ updatedIdeas = [], newVariantIdeas = [], retroUpdates = [] }) {
    for (const item of updatedIdeas) {
      const check = validateCanonicalIdea(item.idea);
      if (!check.valid) throw new Error(`復盤更新點子 ${item.idea?.idea_id} 驗證失敗：${check.errors.join('；')}`);
    }
    for (const idea of newVariantIdeas) {
      const check = validateCanonicalIdea(idea);
      if (!check.valid) throw new Error(`復盤拆出變體 ${idea?.idea_id} 驗證失敗：${check.errors.join('；')}`);
    }

    const wb = this.loadWorkbook();
    for (const { rowNumber, idea } of updatedIdeas) {
      if (!wb.canonical_ideas[rowNumber - 1]) throw new Error(`canonical_ideas 列號 ${rowNumber} 不存在`);
      wb.canonical_ideas[rowNumber - 1] = encodeRow('canonical_ideas', idea);
    }
    for (const idea of newVariantIdeas) {
      wb.canonical_ideas.push(encodeRow('canonical_ideas', idea));
    }
    for (const { rowNumber, status, applied_idea_ids = [], retro_note = '' } of retroUpdates) {
      const row = wb.retro_inbox?.[rowNumber - 1];
      if (!row) throw new Error(`retro_inbox 列號 ${rowNumber} 不存在`);
      // 只更新 N:P 欄，保留原始檢討紀錄
      row[13] = status;
      row[14] = applied_idea_ids.join(',');
      row[15] = retro_note;
    }

    this.saveWorkbook(wb);
    return {
      updatedIdeas: updatedIdeas.length,
      newVariantIdeas: newVariantIdeas.length,
      retroUpdated: retroUpdates.length,
    };
  }

  stats() {
    const raw = this.readSheet('raw_inbox');
    const ideas = this.listIdeas();
    const requests = this.readSheet('plan_requests');
    const plans = this.readSheet('event_plans');
    const logs = this.readSheet('organize_logs');
    const retros = this.readSheet('retro_inbox');
    return {
      raw_inbox: {
        total: raw.length,
        pending: raw.filter((r) => r.data.status === 'pending').length,
        processed: raw.filter((r) => r.data.status === 'processed').length,
        needs_info: raw.filter((r) => r.data.status === 'needs_info').length,
      },
      canonical_ideas: {
        total: ideas.length,
        proven: ideas.filter((r) => r.data.maturity === 'proven').length,
      },
      plan_requests: {
        total: requests.length,
        requested: requests.filter((r) => r.data.status === 'requested').length,
      },
      event_plans: plans.length,
      organize_logs: logs.length,
      retro_inbox: {
        total: retros.length,
        pending: retros.filter((r) => r.data.status === 'pending').length,
        processed: retros.filter((r) => r.data.status === 'processed').length,
      },
    };
  }
}

// CLI 入口
if (process.argv[1] && path.resolve(process.argv[1]) === __filename) {
  const args = process.argv.slice(2);
  const cmd = args[0];
  const getArg = (flag) => {
    const idx = args.indexOf(flag);
    return idx >= 0 ? args[idx + 1] : null;
  };

  const dataPath = getArg('--data') ?? path.resolve(process.cwd(), 'data', 'local-sheets.json');
  const store = new LocalSheetStore(dataPath);

  try {
    if (cmd === 'init') {
      store.init({ force: args.includes('--force') });
      console.log(`已初始化本機模擬試算表：${dataPath}`);
    } else if (cmd === 'import-sample') {
      const sampleFile = getArg('--file');
      if (!sampleFile) throw new Error('請提供 --file <sample-inbox.json>');
      store.init({ force: args.includes('--force') });
      const sample = JSON.parse(fs.readFileSync(sampleFile, 'utf8'));
      for (const raw of sample.raw_inbox ?? []) store.capture(raw);
      for (const req of sample.plan_requests ?? []) store.addPlanRequest(req);
      console.log(JSON.stringify({ imported: true, stats: store.stats() }, null, 2));
    } else if (cmd === 'list-pending') {
      console.log(JSON.stringify(store.listPending(), null, 2));
    } else if (cmd === 'list-ideas') {
      console.log(JSON.stringify(store.listIdeas(), null, 2));
    } else if (cmd === 'list-requests') {
      console.log(JSON.stringify(store.listRequests(getArg('--status')), null, 2));
    } else if (cmd === 'search-ideas') {
      const results = store.searchIdeas({
        occasion: getArg('--occasion'),
        audience: getArg('--audience'),
        venue: getArg('--venue'),
        theme: getArg('--theme'),
        keyword: getArg('--keyword'),
      });
      console.log(JSON.stringify(results, null, 2));
    } else if (cmd === 'apply-organize') {
      const payloadFile = getArg('--file');
      if (!payloadFile) throw new Error('請提供 --file <organize-payload.json>');
      const payload = JSON.parse(fs.readFileSync(payloadFile, 'utf8'));
      console.log(JSON.stringify(store.applyOrganize(payload), null, 2));
    } else if (cmd === 'save-plan') {
      const planFile = getArg('--file');
      if (!planFile) throw new Error('請提供 --file <plan.json>');
      const reqRow = getArg('--request-row');
      const plan = JSON.parse(fs.readFileSync(planFile, 'utf8'));
      const res = store.savePlan(plan, { requestRowNumber: reqRow ? Number.parseInt(reqRow, 10) : null });
      console.log(JSON.stringify({ saved: true, plan_id: res.sheetRecord.plan_id, used_idea_ids: res.sheetRecord.used_idea_ids }, null, 2));
    } else if (cmd === 'stats') {
      console.log(JSON.stringify(store.stats(), null, 2));
    } else {
      console.error(
        '用法：node local-store.mjs <init|import-sample|list-pending|list-ideas|list-requests|search-ideas|apply-organize|save-plan|stats> --data <path>'
      );
      process.exit(2);
    }
  } catch (err) {
    console.error(`錯誤：${err.message}`);
    process.exit(1);
  }
}
