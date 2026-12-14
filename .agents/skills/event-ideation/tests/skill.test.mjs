import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  loadTaxonomy,
  validateRawCapture,
  validateCanonicalIdea,
  validateEventPlan,
  validateOrganizeDigest,
  validateRetroSubmission,
} from '../scripts/validate.mjs';
import {
  SHEET_HEADERS,
  sanitizeCell,
  unsanitizeCell,
  encodeRow,
  decodeRows,
  buildInitHeaderBatch,
  buildOrganizeBatch,
  buildRetroBatch,
} from '../scripts/sheets-codec.mjs';
import { buildEventPlanRecord } from '../scripts/export-plan.mjs';
import { LocalSheetStore } from '../scripts/local-store.mjs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const SAMPLE_PATH = path.resolve(__dirname, '..', 'resources', 'sample-inbox.json');

describe('1. Taxonomy 單一真相來源完整性', () => {
  it('所有 facet slug 唯一，且涵蓋慈濟核心大檔（含新芽獎學金與 PaGamO／Pogam）', () => {
    const tax = loadTaxonomy();
    for (const [facet, items] of Object.entries(tax.facets)) {
      const slugs = items.map((i) => i.slug);
      assert.equal(new Set(slugs).size, slugs.length, `facet ${facet} 出現重複 slug`);
    }

    const occasionSlugs = new Set(tax.facets.occasions.map((o) => o.slug));
    for (const required of [
      'vesak',
      'auspicious-month',
      'year-end-blessing',
      'sprout-scholarship',
      'eco-disaster-pagamo',
      'eco-day',
      'any-occasion',
    ]) {
      assert.ok(occasionSlugs.has(required), `缺少必要場合 slug：${required}`);
    }

    const pagamo = tax.facets.occasions.find((o) => o.slug === 'eco-disaster-pagamo');
    assert.ok(pagamo.aliases.includes('PaGamO') && pagamo.aliases.includes('Pogam'));
  });
});

describe('2. validate.mjs 正反向檢核', () => {
  it('攔截不在 taxonomy.json 內的非法 slug', () => {
    const badIdea = {
      idea_id: 'IDEA-0001',
      title: '測試點子',
      one_liner: '一句話說明測試點子的亮點',
      details: '詳細做法內容',
      occasions: ['not-a-real-occasion'],
      themes: ['vegetarian-eco'],
      formats: ['booth-game'],
      audiences: ['families-kids'],
      venues: ['outdoor-park'],
      budget_tier: 'low',
      prep_lead_time: 'short',
      volunteer_scale: 'small',
      maturity: 'draft',
      mention_count: 1,
      contributors: ['小明'],
      source_raw_ids: ['RAW-20261214-001'],
      created_at: '2026-12-14T10:00:00+08:00',
      updated_at: '2026-12-14T10:00:00+08:00',
    };
    const res = validateCanonicalIdea(badIdea);
    assert.equal(res.valid, false);
    assert.ok(res.errors.some((e) => e.includes('not-a-real-occasion')));
  });

  it('攔截 existing/remix 卻漏填 source_idea_ids 的活動企劃', () => {
    const badPlan = {
      plan_id: 'PLAN-20261214-001',
      event_name: '測試活動',
      occasion: 'vesak',
      target_date: '2027-05-09',
      audiences: ['families-kids'],
      venue: 'jingsi-hall',
      budget_tier: 'low',
      summary: '這是一段超過十個字的企劃摘要測試內容',
      idea_selections: [
        {
          origin_type: 'remix',
          source_idea_ids: [],
          title: '漏填來源的 Remix',
          fit_reason: '測試用',
        },
      ],
      run_of_show: [
        {
          time_slot: '09:00-09:30',
          duration_min: 30,
          segment: '開場',
          activity_detail: '報到與引導',
          owner_team: '接待引導',
        },
      ],
      volunteer_roles: [],
      checklist: {
        eco_and_veg: ['自備環保杯'],
        accessibility_and_safety: ['預留長輩座位'],
        rain_or_backup_plan: ['改室內靜思堂大廳'],
      },
      status: 'ready',
      created_at: '2026-12-14T10:00:00+08:00',
      updated_at: '2026-12-14T10:00:00+08:00',
    };
    const res = validateEventPlan(badPlan);
    assert.equal(res.valid, false);
    assert.ok(res.errors.some((e) => e.includes('source_idea_ids')));
  });

  it('sample-inbox.json 內所有範例原始點子皆符合 Raw Capture schema', () => {
    const sample = JSON.parse(fs.readFileSync(SAMPLE_PATH, 'utf8'));
    assert.ok(sample.raw_inbox.length >= 8);
    for (const item of sample.raw_inbox) {
      const res = validateRawCapture(item);
      assert.equal(res.valid, true, `範例 ${item.raw_id} 驗證失敗：${res.errors.join(', ')}`);
    }
  });
});

describe('3. sheets-codec.mjs 雙向編解碼與安全性', () => {
  it('防範試算表公式注入並可正確還原', () => {
    assert.equal(sanitizeCell('=HYPERLINK("http://evil")'), `'=HYPERLINK("http://evil")`);
    assert.equal(sanitizeCell('+cmd'), `'+cmd`);
    assert.equal(sanitizeCell('@SUM(A1)'), `'@SUM(A1)`);
    assert.equal(sanitizeCell('-10'), '-10'); // 純數字不應被改寫
    assert.equal(unsanitizeCell(`'=SUM(A1:A5)`), '=SUM(A1:A5)');
  });

  it('canonical_ideas 完整雙向編解碼不丟失陣列、追問與 execution_history', () => {
    const idea = {
      idea_id: 'IDEA-0001',
      title: '浴佛親子奉茶拍立得感恩區',
      one_liner: '小朋友端靜思茶給長輩並拍下紀念照（紙本／電子雙軌）',
      details: '方案 A：現場拍立得貼感恩卡。\n方案 B：掃 QR 下載電子相片省紙。',
      occasions: ['vesak', 'family-fun'],
      themes: ['filial-gratitude', 'humanism'],
      formats: ['ceremony-ritual', 'publicity-hook'],
      audiences: ['families-kids', 'cross-gen'],
      venues: ['jingsi-hall', 'outdoor-park'],
      budget_tier: 'low',
      prep_lead_time: 'short',
      volunteer_scale: 'small',
      maturity: 'draft',
      mention_count: 2,
      contributors: ['明華師姊', '阿凱'],
      source_raw_ids: ['RAW-20261210-001', 'RAW-20261210-002'],
      related_idea_ids: [],
      open_questions: ['拍立得底片預計準備幾張？', '茶席動線如何避開浴佛排隊人潮？'],
      execution_history: [
        {
          event_name: '115年浴佛節',
          occasion: 'vesak',
          date: '2026-05-10',
          rating: 5,
          what_worked: '親子互動熱絡、長輩非常感動',
          lessons_learned: '拍立得底片提早用完，下次需備 200 張並強化 QR 數位版引導',
          actual_volunteers: '6人',
        },
      ],
      created_at: '2026-12-14T10:00:00+08:00',
      updated_at: '2026-12-14T12:00:00+08:00',
    };

    const row = encodeRow('canonical_ideas', idea);
    assert.equal(row.length, SHEET_HEADERS.canonical_ideas.length);
    const decoded = decodeRows('canonical_ideas', [SHEET_HEADERS.canonical_ideas, row]);
    assert.equal(decoded.length, 1);
    assert.equal(decoded[0].rowNumber, 2);
    assert.deepEqual(decoded[0].data, idea);
  });

  it('buildOrganizeBatch 嚴格產出 gsheets batch 格式（使用 data 欄位、只改 raw_inbox G:I）', () => {
    const initOps = buildInitHeaderBatch();
    assert.equal(initOps.length, 6);
    initOps.forEach((op) => {
      assert.ok('data' in op && !('values' in op));
    });

    const digest = {
      run_id: 'RUN-20261214-143000',
      run_at: '2026-12-14T14:30:00+08:00',
      pending_found: 2,
      created_count: 1,
      merged_count: 1,
      needs_info_count: 0,
      digest_markdown: '本次整理 2 筆，合併成 1 筆新點子。',
    };
    assert.equal(validateOrganizeDigest(digest).valid, true);

    const ops = buildOrganizeBatch({
      rawUpdates: [{ rowNumber: 2, status: 'processed', linked_idea_id: 'IDEA-0001', triage_note: '合併自同批次' }],
      digest,
    });
    assert.equal(ops[0].range, 'raw_inbox!G2:I2');
    assert.ok(Array.isArray(ops[0].data) && Array.isArray(ops[0].data[0]));
    assert.equal(ops[1].op, 'append');
    assert.equal(ops[1].range, 'organize_logs!A1');
  });
});

describe('4. 端對端閉環測試（LocalSheetStore + export-plan）', () => {
  it('完整跑通 Capture → Organize（合併+待補）→ Search → Plan 流程產出 → Retro 升格', () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'event-ideation-test-'));
    try {
      const storePath = path.join(tmpDir, 'sheets.json');
      const store = new LocalSheetStore(storePath);
      store.init({ force: true });

      const sample = JSON.parse(fs.readFileSync(SAMPLE_PATH, 'utf8'));
      for (const raw of sample.raw_inbox) store.capture(raw);
      for (const req of sample.plan_requests) store.addPlanRequest(req);

      const pending = store.listPending();
      assert.equal(pending.length, 8);

      // 模擬整理：合併前兩筆浴佛奉茶點子、建立吉祥月與 PaGamO 點子、標記第 7 筆為 needs_info
      const now = '2026-12-14T14:30:00+08:00';
      const newIdeas = [
        {
          idea_id: 'IDEA-0001',
          title: '浴佛親子奉茶感恩拍照區（實體／電子雙軌）',
          one_liner: '小朋友端靜思茶給長輩並拍紀念照，可選實體拍立得小卡或 QR 環保電子檔',
          details: '方案 A（明華師姊）：現場拍立得貼感恩卡帶走。\n方案 B（阿凱）：掃 QR 下載電子相片減碳省紙。',
          occasions: ['vesak', 'family-fun'],
          themes: ['filial-gratitude', 'humanism', 'vegetarian-eco'],
          formats: ['ceremony-ritual', 'publicity-hook'],
          audiences: ['families-kids', 'cross-gen'],
          venues: ['jingsi-hall', 'outdoor-park'],
          budget_tier: 'low',
          prep_lead_time: 'short',
          volunteer_scale: 'small',
          maturity: 'draft',
          mention_count: 2,
          contributors: ['明華師姊', '阿凱'],
          source_raw_ids: ['RAW-20261210-001', 'RAW-20261210-002'],
          related_idea_ids: [],
          open_questions: ['預計準備多少份拍立得底片？'],
          execution_history: [],
          created_at: now,
          updated_at: now,
        },
        {
          idea_id: 'IDEA-0002',
          title: '減碳茹素護照四關闖關集點',
          one_liner: '透過蔬食盲測、不燒金紙碳排測驗、舊布袋拓印與許願樹四關體驗推素減碳',
          details: '集滿四關換環保折疊杯或蔬食便當折價，適合公園與市集親子互動。',
          occasions: ['auspicious-month', 'eco-day', 'family-fun'],
          themes: ['vegetarian-eco', 'filial-gratitude', 'family-education'],
          formats: ['booth-game', 'diy-workshop', 'gift-souvenir'],
          audiences: ['families-kids', 'general-public'],
          venues: ['outdoor-park', 'eco-station'],
          budget_tier: 'medium',
          prep_lead_time: 'medium',
          volunteer_scale: 'medium',
          maturity: 'actionable',
          mention_count: 1,
          contributors: ['怡君'],
          source_raw_ids: ['RAW-20261211-003'],
          related_idea_ids: [],
          open_questions: [],
          execution_history: [],
          created_at: now,
          updated_at: now,
        },
        {
          idea_id: 'IDEA-0003',
          title: '環保防災 30 秒快問快答大轉盤（PaGamO 實體化）',
          one_liner: '將 PaGamO 題庫改編成現場組隊搶答大轉盤，讓等待的家長與親友同樂',
          details: '題庫可彈性切換防災或減碳蔬食主題，30 秒快節奏提升現場熱度。',
          occasions: ['eco-disaster-pagamo', 'campus-youth', 'family-fun'],
          themes: ['youth-tech', 'charity-relief', 'family-education'],
          formats: ['booth-game', 'icebreaker'],
          audiences: ['families-kids', 'youth-genz', 'general-public'],
          venues: ['campus', 'outdoor-park', 'indoor-community'],
          budget_tier: 'low',
          prep_lead_time: 'short',
          volunteer_scale: 'small',
          maturity: 'actionable',
          mention_count: 1,
          contributors: ['志明師兄'],
          source_raw_ids: ['RAW-20261211-004'],
          related_idea_ids: [],
          open_questions: [],
          execution_history: [],
          created_at: now,
          updated_at: now,
        },
      ];

      store.applyOrganize({
        newIdeas,
        rawUpdates: [
          { rowNumber: 2, status: 'processed', linked_idea_id: 'IDEA-0001', triage_note: '與 RAW-20261210-002 合併' },
          { rowNumber: 3, status: 'processed', linked_idea_id: 'IDEA-0001', triage_note: '併入 IDEA-0001 增補 QR 環保版' },
          { rowNumber: 4, status: 'processed', linked_idea_id: 'IDEA-0002', triage_note: '新增' },
          { rowNumber: 5, status: 'processed', linked_idea_id: 'IDEA-0003', triage_note: '新增' },
          {
            rowNumber: 8,
            status: 'needs_info',
            linked_idea_id: '',
            triage_note: '構想偏泛，請問希望用哪類形式（如市集、數位闖關、手作）吸引年輕人？',
          },
        ],
        digest: {
          run_id: 'RUN-20261214-143000',
          run_at: now,
          pending_found: 8,
          created_count: 3,
          merged_count: 1,
          needs_info_count: 1,
          digest_markdown: '測試整理完成：合併 2 筆浴佛點子、標記 1 筆資訊不足。',
        },
      });

      // 驗證 raw_inbox 原話未被覆寫且狀態已更新
      const rawRows = store.readSheet('raw_inbox');
      assert.ok(rawRows[0].data.raw_text.includes('奉茶打卡區'));
      assert.equal(rawRows[0].data.status, 'processed');
      assert.equal(rawRows[6].data.status, 'needs_info');

      // 驗證檢索
      const auspiciousHits = store.searchIdeas({ occasion: 'auspicious-month' });
      assert.equal(auspiciousHits.length, 1);
      assert.equal(auspiciousHits[0].data.idea_id, 'IDEA-0002');

      // 驗證 Plan 產出（含既有 + 跨場合 Remix）並回填 plan_requests
      const reqRows = store.listRequests('requested');
      assert.equal(reqRows.length, 1);

      const plan = {
        plan_id: 'PLAN-20261214-001',
        request_id: reqRows[0].data.request_id,
        event_name: reqRows[0].data.event_name,
        occasion: 'auspicious-month',
        target_date: '2027-08-15',
        audiences: ['families-kids', 'general-public', 'seniors'],
        venue: 'outdoor-park',
        budget_tier: 'medium',
        duration_hours: 3,
        summary: '以「減碳茹素護照」為主軸，並跨界 Remix PaGamO 大轉盤為「正信減碳快問快答」，兼顧親子互動與長輩休憩。',
        idea_selections: [
          {
            origin_type: 'existing',
            source_idea_ids: ['IDEA-0002'],
            contributors: ['怡君'],
            title: '減碳茹素護照四關闖關集點',
            fit_reason: '完全契合吉祥月公園親子推素主軸',
          },
          {
            origin_type: 'remix',
            source_idea_ids: ['IDEA-0003'],
            contributors: ['志明師兄'],
            title: '吉祥月正信減碳 30 秒大轉盤（源自 PaGamO 實體化）',
            fit_reason: '將原屬環保防災競賽的搶答轉盤改題為不燒金紙與蔬食迷思破解',
            adaptation_notes: '增加長輩座位區與大字體題卡',
          },
        ],
        run_of_show: [
          {
            time_slot: '09:00-09:30',
            duration_min: 30,
            segment: '報到領取減碳護照',
            activity_detail: '發放實體集點護照（免手機）並引導長輩至樹蔭休憩區',
            idea_refs: ['IDEA-0002'],
            owner_team: '接待引導',
            volunteers_needed: '4人',
            props_and_notes: '紙本護照、大字版動線圖',
          },
          {
            time_slot: '09:30-11:00',
            duration_min: 90,
            segment: '四關闖關與 30 秒正信大轉盤',
            activity_detail: '親子分流進行蔬食盲測、拓印與大轉盤組隊搶答',
            idea_refs: ['IDEA-0002', 'IDEA-0003'],
            owner_team: '課務／企劃',
            volunteers_needed: '10人',
            props_and_notes: '備妥防風重物固定轉盤與看板',
          },
          {
            time_slot: '11:00-12:00',
            duration_min: 60,
            segment: '祈福感恩與兌獎賦歸',
            activity_detail: '社區合心祈福、集點兌換環保好禮與場復',
            idea_refs: ['IDEA-0002'],
            owner_team: '總協',
            volunteers_needed: '6人',
            props_and_notes: '全素點心皆由事先備妥，公園不明火烹煮',
          },
        ],
        volunteer_roles: [
          { team: '接待引導', headcount: '4人', responsibilities: '報到、發護照、長輩引導入座' },
          { team: '課務／企劃', headcount: '10人', responsibilities: '四關關主與大轉盤主持' },
        ],
        checklist: {
          eco_and_veg: ['全程不提供一次性餐具', '所有試吃皆為全素並標示過敏原'],
          accessibility_and_safety: ['帳篷下設置 20 張長輩椅與補水站', '闖關採實體印章免手機'],
          rain_or_backup_plan: ['若降雨機率 > 60%，前一日 18:00 通知改至鄰近聯絡處室內舉行'],
          supplies: ['大轉盤 1 座', '防風沙包 8 個', '減碳護照 200 份'],
        },
        status: 'ready',
        created_at: now,
        updated_at: now,
      };

      const exported = buildEventPlanRecord(plan, { requestRowNumber: reqRows[0].rowNumber });
      assert.ok(exported.markdown_doc.includes('七月吉祥月'));
      assert.ok(exported.markdown_doc.includes('[跨場合 Remix]'));
      assert.ok(exported.markdown_doc.includes('志明師兄'));
      assert.ok(exported.schedule_csv.includes('時間段,時長(分),環節名稱'));
      assert.equal(exported.batchOps.length, 2);
      assert.equal(exported.batchOps[1].range, 'plan_requests!M2:N2');

      store.savePlan(plan, { requestRowNumber: reqRows[0].rowNumber });
      assert.equal(store.listRequests('requested').length, 0);
      assert.equal(store.listRequests('completed')[0].data.output_plan_id, 'PLAN-20261214-001');

      // 驗證 Retro 批次整理閉環（retro_inbox → 更新既有 IDEA 升格 proven ＋ 拆出明年改良變體點子）
      const retroRecord = {
        retro_id: 'RETRO-20270816-001',
        event_name: '116年社區七月吉祥月親子推素祈福嘉年華',
        occasion: 'auspicious-month',
        event_date: '2027-08-15',
        plan_id: 'PLAN-20261214-001',
        related_idea_ids: ['IDEA-0002', 'IDEA-0003'],
        rating: 5,
        what_worked: '蔬食盲測與 30 秒大轉盤超受親子歡迎',
        lessons_learned: '舊布袋拓印排隊較久，建議明年改用快乾環保印章',
        actual_volunteers: '28人',
        raw_retro_text: '檢討會共識：明年可以把大轉盤改良成「銀髮護腦大字版」，專供長照據點與吉祥月長輩組使用。',
        reporter: '怡君',
        submitted_at: '2027-08-16T20:00:00+08:00',
        status: 'pending',
        applied_idea_ids: [],
        retro_note: '',
      };
      assert.equal(validateRetroSubmission(retroRecord).valid, true);
      store.submitRetro(retroRecord);
      const pendingRetros = store.listPendingRetros();
      assert.equal(pendingRetros.length, 1);

      const idea2Row = store.listIdeas().find((r) => r.data.idea_id === 'IDEA-0002');
      const updatedIdea2 = {
        ...idea2Row.data,
        maturity: 'proven',
        execution_history: [
          ...idea2Row.data.execution_history,
          {
            event_name: retroRecord.event_name,
            occasion: retroRecord.occasion,
            date: retroRecord.event_date,
            rating: 5,
            what_worked: retroRecord.what_worked,
            lessons_learned: retroRecord.lessons_learned,
            actual_volunteers: retroRecord.actual_volunteers,
          },
        ],
        updated_at: '2027-08-17T09:00:00+08:00',
      };
      const variantIdea = {
        idea_id: 'IDEA-0004',
        title: '銀髮護腦大字版 30 秒互動轉盤（源自吉祥月復盤改良）',
        one_liner: '將快問快答轉盤改為高對比大字體與放慢節奏版，專供長輩與長照據點互動',
        details: '源自 116 年吉祥月檢討會改良建議，衍生自 IDEA-0003。',
        occasions: ['auspicious-month', 'community-outreach'],
        themes: ['elder-care', 'community-bonding'],
        formats: ['booth-game', 'icebreaker'],
        audiences: ['seniors', 'cross-gen'],
        venues: ['indoor-community', 'jingsi-hall'],
        budget_tier: 'low',
        prep_lead_time: 'short',
        volunteer_scale: 'small',
        maturity: 'draft',
        mention_count: 1,
        contributors: ['怡君'],
        source_raw_ids: ['RETRO-20270816-001'],
        related_idea_ids: ['IDEA-0003'],
        open_questions: ['字體大小是否統一印製 A4 護貝題卡？'],
        execution_history: [],
        created_at: '2027-08-17T09:00:00+08:00',
        updated_at: '2027-08-17T09:00:00+08:00',
      };

      const retroBatchOps = buildRetroBatch({
        updatedIdeas: [{ rowNumber: idea2Row.rowNumber, idea: updatedIdea2 }],
        newVariantIdeas: [variantIdea],
        retroUpdates: [
          {
            rowNumber: pendingRetros[0].rowNumber,
            status: 'processed',
            applied_idea_ids: ['IDEA-0002', 'IDEA-0004'],
            retro_note: '已回寫 IDEA-0002 並拆出改良變體 IDEA-0004',
          },
        ],
      });
      assert.equal(retroBatchOps[2].range, 'retro_inbox!N2:P2');

      store.applyRetroBatch({
        updatedIdeas: [{ rowNumber: idea2Row.rowNumber, idea: updatedIdea2 }],
        newVariantIdeas: [variantIdea],
        retroUpdates: [
          {
            rowNumber: pendingRetros[0].rowNumber,
            status: 'processed',
            applied_idea_ids: ['IDEA-0002', 'IDEA-0004'],
            retro_note: '已回寫 IDEA-0002 並拆出改良變體 IDEA-0004',
          },
        ],
      });

      assert.equal(store.listPendingRetros().length, 0);
      const afterIdeas = store.listIdeas();
      assert.equal(afterIdeas.find((r) => r.data.idea_id === 'IDEA-0002').data.maturity, 'proven');
      assert.ok(afterIdeas.some((r) => r.data.idea_id === 'IDEA-0004'));
      assert.ok(store.readSheet('retro_inbox')[0].data.raw_retro_text.includes('銀髮護腦大字版'));
    } finally {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });
});
