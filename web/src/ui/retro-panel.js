import { TAXONOMY, getLabel, splitSlugs } from '../lib/taxonomy.js';
import { ocrScannedPdf, parseUploadedFile } from '../lib/file-parser.js';
import { escapeHtml } from '../lib/markdown-safe.js';
import { iconSvg } from './icons.js';

function todayYmd() {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function mountRetroPanel(container, { api, onSubmitted, showToast }) {
  let plans = [];
  let ideas = [];
  let retros = [];
  let selectedRating = 4;
  let selectedIdeaIds = new Set();
  let lastUploadedFile = null;

  container.innerHTML = `
    <div class="capture-layout">
      <div class="panel-card">
        <div class="panel-head">
          <div>
            <h2 class="panel-title">活動後復盤與檢討紀錄上傳</h2>
            <p class="panel-desc">記錄成效、踩雷避坑與實際志工數，或直接上傳檢討會議 PDF／Word (.docx)，排程將自動回寫對應點子庫並萃取明年改良靈感</p>
          </div>
        </div>

        <form id="retro-form" class="form-grid" novalidate>
          <div class="field">
            <label class="field-label" for="retro-plan-select">
              <span>套用既有活動企劃（選填，選擇後自動帶入採用點子）</span>
            </label>
            <select id="retro-plan-select" name="plan_id" class="select">
              <option value="">— 自行填寫活動（未關聯企劃） —</option>
            </select>
          </div>

          <div class="form-row-2">
            <div class="field">
              <label class="field-label" for="retro-event-name">活動名稱（必填）</label>
              <input id="retro-event-name" name="event_name" type="text" class="input" required placeholder="例：116年社區七月吉祥月親子推素祈福嘉年華" />
            </div>
            <div class="field">
              <label class="field-label" for="retro-date">活動日期（必填）</label>
              <input id="retro-date" name="event_date" type="date" class="input" required value="${todayYmd()}" />
            </div>
          </div>

          <div class="form-row-2">
            <div class="field">
              <label class="field-label" for="retro-occasion">活動場合</label>
              <select id="retro-occasion" name="occasion" class="select">
                ${TAXONOMY.facets.occasions
                  .map((o) => `<option value="${escapeHtml(o.slug)}">${escapeHtml(o.label)}</option>`)
                  .join('')}
              </select>
            </div>
            <div class="field">
              <label class="field-label" for="retro-volunteers">實際動員志工數（選填）</label>
              <input id="retro-volunteers" name="actual_volunteers" type="text" class="input" maxlength="80" placeholder="例：28人（機動組較吃緊）" />
            </div>
          </div>

          <div class="field">
            <span class="field-label">
              <span>本次實際採用的庫內點子（可複選，利於精準回寫）</span>
              <span class="field-hint" id="retro-idea-count">已選 0 項</span>
            </span>
            <div class="chip-row" id="retro-idea-chips"></div>
          </div>

          <div class="field">
            <span class="field-label">整體成效評分（1–5 分）</span>
            <div class="rating-group" role="radiogroup" aria-label="活動成效評分">
              ${[1, 2, 3, 4, 5]
                .map(
                  (score) =>
                    `<button type="button" class="rating-btn${score === selectedRating ? ' is-selected' : ''}" data-rating="${score}" aria-checked="${score === selectedRating}">${score} 分</button>`
                )
                .join('')}
            </div>
          </div>

          <div class="form-row-2">
            <div class="field">
              <label class="field-label" for="retro-worked">做得好的亮點（建議填寫）</label>
              <textarea id="retro-worked" name="what_worked" class="textarea" style="min-height:110px;" placeholder="例：30秒大轉盤讓親子排隊超踴躍、樹蔭長輩休憩區評價很高..."></textarea>
            </div>
            <div class="field">
              <label class="field-label" for="retro-lessons">踩雷點與下次避坑提醒（建議填寫）</label>
              <textarea id="retro-lessons" name="lessons_learned" class="textarea" style="min-height:110px;" placeholder="例：戶外風太大看板吹倒兩次，下次必綁沙包；拓印關卡速度慢建議開兩組..."></textarea>
            </div>
          </div>

          <div class="field">
            <span class="field-label">
              <span>上傳活動檢討會議紀錄（選填：PDF / Word .docx / TXT / MD）</span>
              <span class="field-hint">全程瀏覽器端解析，自動填入下方檢討全文</span>
            </span>
            <div id="retro-dropzone" class="dropzone" tabindex="0" role="button" aria-label="點擊或拖放檢討會議 PDF 或 Word 檔案" style="margin-bottom:8px;padding:18px 16px;">
              <div class="dropzone-icon" aria-hidden="true">${iconSvg('upload')}</div>
              <p class="dropzone-title">點擊選擇或拖放檢討會議紀錄（PDF / Word .docx）</p>
              <p class="dropzone-sub">Skill 整理時會自動拆解各環節復盤回寫點子庫，並把「明年改進建議」拆成新變體點子</p>
              <input type="file" id="retro-file-input" class="sr-only" accept=".pdf,.docx,.doc,.txt,.md" />
            </div>
            <div id="retro-file-meta" class="file-parse-meta" hidden></div>
          </div>

          <div class="field">
            <label class="field-label" for="retro-raw-text">完整檢討紀錄／明年改良建議（選填，或由上方檔案自動帶入）</label>
            <textarea id="retro-raw-text" name="raw_retro_text" class="textarea" style="min-height:120px;" placeholder="可貼上會議紀錄逐字重點，或直接寫下明年想調整的新做法..."></textarea>
          </div>

          <div class="form-row-2">
            <div class="field">
              <label class="field-label" for="retro-reporter">回報人（選填，留空為匿名）</label>
              <input id="retro-reporter" name="reporter" type="text" class="input" maxlength="40" autocomplete="name" placeholder="例：怡君 / 總協組" />
            </div>
            <div style="display:flex;align-items:flex-end;justify-content:flex-end;">
              <button type="submit" id="retro-submit-btn" class="btn btn-primary" style="width:100%;">送出活動復盤紀錄</button>
            </div>
          </div>
        </form>
      </div>

      <aside class="panel-card" aria-label="近期活動復盤紀錄">
        <div class="panel-head" style="margin-bottom:16px;">
          <div>
            <h3 class="panel-title" style="font-size:18px;">近期活動復盤紀錄</h3>
            <p class="panel-desc">送出後進入 retro_inbox，待本機排程整理回寫至對應點子</p>
          </div>
        </div>
        <ul id="retro-recent-list" class="recent-list"></ul>
      </aside>
    </div>
  `;

  const form = container.querySelector('#retro-form');
  const planSelect = container.querySelector('#retro-plan-select');
  const ideaChipsEl = container.querySelector('#retro-idea-chips');
  const ideaCountEl = container.querySelector('#retro-idea-count');
  const ratingBtns = container.querySelectorAll('.rating-btn');
  const dropzone = container.querySelector('#retro-dropzone');
  const fileInput = container.querySelector('#retro-file-input');
  const fileMeta = container.querySelector('#retro-file-meta');
  const rawRetroInput = container.querySelector('#retro-raw-text');
  const submitBtn = container.querySelector('#retro-submit-btn');
  const recentList = container.querySelector('#retro-recent-list');

  function updateIdeaChipsUi() {
    ideaCountEl.textContent = `已選 ${selectedIdeaIds.size} 項`;
    ideaChipsEl.querySelectorAll('.chip-btn').forEach((btn) => {
      btn.classList.toggle('is-selected', selectedIdeaIds.has(btn.dataset.ideaId));
    });
  }

  function renderPlanOptions() {
    const current = planSelect.value;
    planSelect.innerHTML =
      '<option value="">— 自行填寫活動（未關聯企劃） —</option>' +
      plans
        .map(
          (p) =>
            `<option value="${escapeHtml(p.plan_id)}">${escapeHtml(p.event_name)}（${escapeHtml(p.target_date || p.plan_id)}）</option>`
        )
        .join('');
    if (current) planSelect.value = current;
  }

  function renderIdeaChips() {
    if (ideas.length === 0) {
      ideaChipsEl.innerHTML = '<span class="field-hint">尚無已入庫點子，可直接於下方填寫檢討內容</span>';
      return;
    }
    ideaChipsEl.innerHTML = ideas
      .map(
        (idea) =>
          `<button type="button" class="chip-btn${selectedIdeaIds.has(idea.idea_id) ? ' is-selected' : ''}" data-idea-id="${escapeHtml(idea.idea_id)}">${escapeHtml(idea.idea_id)} ${escapeHtml(idea.title.slice(0, 14))}</button>`
      )
      .join('');

    ideaChipsEl.querySelectorAll('.chip-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = btn.dataset.ideaId;
        if (selectedIdeaIds.has(id)) selectedIdeaIds.delete(id);
        else selectedIdeaIds.add(id);
        updateIdeaChipsUi();
      });
    });
    updateIdeaChipsUi();
  }

  function renderRecentRetros() {
    if (retros.length === 0) {
      recentList.innerHTML = '<li class="empty-state" style="padding:24px 12px;">尚無活動復盤紀錄，辦完活動後記得來記錄亮點與避雷經驗</li>';
      return;
    }
    recentList.innerHTML = retros
      .slice(0, 8)
      .map((r) => {
        const statusLabel = r.status === 'processed' ? '已回寫點子庫' : r.status === 'needs_info' ? '待補充' : '待排程整理';
        const snippet = r.lessons_learned || r.what_worked || r.raw_retro_text || '';
        return `
          <li class="recent-item">
            <div class="recent-item-top">
              <span class="mono-meta">${escapeHtml(r.retro_id)} · ${r.rating ? `${escapeHtml(r.rating)}分` : '檢討檔'}</span>
              <span>${escapeHtml(statusLabel)}</span>
            </div>
            <div style="font-size:14px;font-weight:600;margin-bottom:4px;">${escapeHtml(r.event_name)}（${escapeHtml(getLabel('occasions', r.occasion))}）</div>
            <p class="recent-item-text">${escapeHtml(snippet)}</p>
          </li>
        `;
      })
      .join('');
  }

  function prefillFromPlan(planId) {
    const plan = plans.find((p) => p.plan_id === planId);
    if (!plan) return;
    planSelect.value = plan.plan_id;
    form.event_name.value = plan.event_name || '';
    if (plan.occasion) form.occasion.value = plan.occasion;
    if (/^\d{4}-\d{2}-\d{2}$/.test(plan.target_date || '')) {
      form.event_date.value = plan.target_date;
    }
    selectedIdeaIds = new Set(splitSlugs(plan.used_idea_ids));
    updateIdeaChipsUi();
  }

  planSelect.addEventListener('change', () => {
    if (planSelect.value) prefillFromPlan(planSelect.value);
  });

  ratingBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      selectedRating = Number.parseInt(btn.dataset.rating, 10);
      ratingBtns.forEach((b) => {
        const active = Number.parseInt(b.dataset.rating, 10) === selectedRating;
        b.classList.toggle('is-selected', active);
        b.setAttribute('aria-checked', String(active));
      });
    });
  });

  // 檢討會議紀錄檔案解析（PDF / DOCX / TXT / MD）
  async function handleRetroFile(file) {
    if (!file) return;
    lastUploadedFile = file;
    fileMeta.hidden = false;
    fileMeta.classList.remove('is-warn');
    fileMeta.textContent = `解析中：${file.name}...`;

    try {
      const result = await parseUploadedFile(file, (msg) => {
        fileMeta.textContent = `${file.name} — ${msg}`;
      });
      if (result.scanned) {
        fileMeta.classList.add('is-warn');
        fileMeta.innerHTML = `
          <span>${escapeHtml(result.note)}</span>
          <button type="button" class="btn btn-primary" id="retro-pdf-ocr-btn" style="min-height:36px;padding:6px 12px;font-size:13px;">純前端 OCR 辨識前 3 頁</button>
        `;
        fileMeta.querySelector('#retro-pdf-ocr-btn').addEventListener('click', async (ev) => {
          const btn = ev.currentTarget;
          btn.disabled = true;
          try {
            const text = await ocrScannedPdf(lastUploadedFile, (msg) => {
              btn.textContent = msg;
            });
            if (text) {
              rawRetroInput.value = `[檢討會議檔案：${file.name}]\n${text}`;
              fileMeta.classList.remove('is-warn');
              fileMeta.textContent = `已完成掃描檔 OCR 辨識（${text.length} 字）`;
              showToast('掃描檢討檔已擷取至下方檢討全文欄');
            }
          } catch (err) {
            showToast(`OCR 失敗：${err.message}`, true);
          } finally {
            btn.disabled = false;
          }
        });
        return;
      }

      const prefix = `[檢討會議檔案：${file.name}]\n`;
      rawRetroInput.value = rawRetroInput.value.trim()
        ? `${rawRetroInput.value.trim()}\n\n${prefix}${result.text}`
        : `${prefix}${result.text}`;
      fileMeta.textContent = `${file.name} — ${result.note}`;
      showToast(`已擷取檢討檔 ${file.name} 內容`);
    } catch (err) {
      fileMeta.classList.add('is-warn');
      fileMeta.textContent = err.message;
      showToast(err.message, true);
    }
  }

  dropzone.addEventListener('click', () => fileInput.click());
  dropzone.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      fileInput.click();
    }
  });
  fileInput.addEventListener('change', () => {
    if (fileInput.files?.[0]) handleRetroFile(fileInput.files[0]);
    fileInput.value = '';
  });
  dropzone.addEventListener('dragover', (e) => {
    e.preventDefault();
    dropzone.classList.add('is-dragover');
  });
  dropzone.addEventListener('dragleave', () => dropzone.classList.remove('is-dragover'));
  dropzone.addEventListener('drop', (e) => {
    e.preventDefault();
    dropzone.classList.remove('is-dragover');
    if (e.dataTransfer?.files?.[0]) handleRetroFile(e.dataTransfer.files[0]);
  });

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const eventName = form.event_name.value.trim();
    if (!eventName) {
      showToast('請填寫活動名稱', true);
      form.event_name.focus();
      return;
    }

    submitBtn.disabled = true;
    submitBtn.textContent = '送出中...';
    try {
      const res = await api.submitRetro({
        event_name: eventName,
        occasion: form.occasion.value,
        event_date: form.event_date.value || todayYmd(),
        plan_id: form.plan_id.value,
        related_idea_ids: [...selectedIdeaIds],
        rating: selectedRating,
        what_worked: form.what_worked.value.trim(),
        lessons_learned: form.lessons_learned.value.trim(),
        actual_volunteers: form.actual_volunteers.value.trim(),
        raw_retro_text: form.raw_retro_text.value.trim(),
        reporter: form.reporter.value.trim() || '匿名',
      });

      form.reset();
      form.event_date.value = todayYmd();
      selectedIdeaIds = new Set();
      updateIdeaChipsUi();
      fileMeta.hidden = true;
      showToast(`已送出活動復盤紀錄（${res.retro_id}），等待排程回寫點子庫`);
      onSubmitted?.();
    } catch (err) {
      showToast(`送出失敗：${err.message}`, true);
    } finally {
      submitBtn.disabled = false;
      submitBtn.textContent = '送出活動復盤紀錄';
    }
  });

  return {
    setData({ plans: nextPlans, ideas: nextIdeas, retros: nextRetros }) {
      plans = Array.isArray(nextPlans) ? nextPlans : [];
      ideas = Array.isArray(nextIdeas) ? nextIdeas : [];
      retros = Array.isArray(nextRetros) ? nextRetros : [];
      renderPlanOptions();
      renderIdeaChips();
      renderRecentRetros();
    },
    prefillFromPlan,
  };
}
