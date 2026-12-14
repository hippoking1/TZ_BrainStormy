import { TAXONOMY, getLabel, splitSlugs } from '../lib/taxonomy.js';
import { escapeHtml } from '../lib/markdown-safe.js';
import { downloadPlanCsv, downloadPlanDocx, downloadPlanMarkdown } from '../lib/exporters.js';
import { iconSvg } from './icons.js';

export function mountPlanStudio(container, { api, onOpenPlan, onOpenRetroForPlan, onRequestCreated, showToast }) {
  let plans = [];
  let requests = [];

  container.innerHTML = `
    <div class="plans-layout">
      <div class="panel-card">
        <div class="panel-head">
          <div>
            <h2 class="panel-title">已產出活動企劃與流程表</h2>
            <p class="panel-desc">由本機 Antigravity 整合舊點子產出回寫，可線上預覽並下載 Word、Markdown 或 Excel 流程表修改</p>
          </div>
          <span class="mono-meta" id="plans-count-label">0 份企劃</span>
        </div>
        <div id="plan-list" class="plan-list"></div>
      </div>

      <aside class="panel-card" aria-label="提交活動流程企劃申請">
        <div class="panel-head" style="margin-bottom:18px;">
          <div>
            <h3 class="panel-title" style="font-size:20px;">提交活動企劃需求單</h3>
            <p class="panel-desc">寫入 plan_requests 佇列，下次本機排程自動組裝庫內點子產出流程</p>
          </div>
        </div>

        <form id="plan-request-form" class="form-grid" novalidate>
          <div class="field">
            <label class="field-label" for="req-name">活動名稱（必填）</label>
            <input id="req-name" name="event_name" type="text" class="input" required placeholder="例：116年新芽獎學金頒獎典禮" />
          </div>

          <div class="form-row-2">
            <div class="field">
              <label class="field-label" for="req-occasion">活動場合</label>
              <select id="req-occasion" name="occasion" class="select">
                ${TAXONOMY.facets.occasions
                  .map((o) => `<option value="${escapeHtml(o.slug)}">${escapeHtml(o.label)}</option>`)
                  .join('')}
              </select>
            </div>
            <div class="field">
              <label class="field-label" for="req-venue">場域</label>
              <select id="req-venue" name="venue" class="select">
                ${TAXONOMY.facets.venues
                  .map((v) => `<option value="${escapeHtml(v.slug)}">${escapeHtml(v.label)}</option>`)
                  .join('')}
              </select>
            </div>
          </div>

          <div class="form-row-2">
            <div class="field">
              <label class="field-label" for="req-date">預計日期或月份</label>
              <input id="req-date" name="target_date" type="text" class="input" placeholder="例：2027-08-15 或 2027年10月" />
            </div>
            <div class="field">
              <label class="field-label" for="req-hours">預計時數（小時）</label>
              <input id="req-hours" name="duration_hours" type="number" step="0.5" min="0.5" max="12" value="3" class="input" />
            </div>
          </div>

          <div class="form-row-2">
            <div class="field">
              <label class="field-label" for="req-budget">預算級距</label>
              <select id="req-budget" name="budget_tier" class="select">
                ${TAXONOMY.enums.budget_tier
                  .map((b) => `<option value="${escapeHtml(b.slug)}">${escapeHtml(b.label)}</option>`)
                  .join('')}
              </select>
            </div>
            <div class="field">
              <label class="field-label" for="req-volunteers">可動員志工規模</label>
              <select id="req-volunteers" name="volunteer_scale" class="select">
                ${TAXONOMY.enums.volunteer_scale
                  .map((v) => `<option value="${escapeHtml(v.slug)}">${escapeHtml(v.label)}</option>`)
                  .join('')}
              </select>
            </div>
          </div>

          <div class="field">
            <label class="field-label" for="req-audience">主要對象</label>
            <select id="req-audience" name="audiences" class="select">
              ${TAXONOMY.facets.audiences
                .map((a) => `<option value="${escapeHtml(a.slug)}">${escapeHtml(a.label)}</option>`)
                .join('')}
            </select>
          </div>

          <div class="field">
            <label class="field-label" for="req-requester">申請人姓名</label>
            <input id="req-requester" name="requester" type="text" class="input" placeholder="例：怡君" />
          </div>

          <div class="field">
            <label class="field-label" for="req-must">必含元素或限制條件（選填）</label>
            <textarea id="req-must" name="constraints" class="textarea" style="min-height:92px;" placeholder="例：公園無廚房需備雨備、照顧長輩座位、想納入 IDEA-0003 大轉盤"></textarea>
          </div>

          <button type="submit" id="req-submit-btn" class="btn btn-primary">送出企劃需求單</button>
        </form>

        <div style="margin-top:24px;padding-top:16px;border-top:1px solid var(--border-hairline);">
          <h4 style="font-size:14px;margin-bottom:10px;color:var(--ink-secondary);">待處理申請佇列</h4>
          <ul id="req-queue-list" class="recent-list"></ul>
        </div>
      </aside>
    </div>
  `;

  const planList = container.querySelector('#plan-list');
  const plansCountLabel = container.querySelector('#plans-count-label');
  const reqForm = container.querySelector('#plan-request-form');
  const reqSubmitBtn = container.querySelector('#req-submit-btn');
  const reqQueueList = container.querySelector('#req-queue-list');

  function renderPlans() {
    plansCountLabel.textContent = `${plans.length} 份企劃`;
    if (plans.length === 0) {
      planList.innerHTML =
        '<div class="empty-state">目前還沒有已產出的活動企劃，可在右側送出需求單，或於本機 Antigravity 呼叫 event-ideation 產出</div>';
      return;
    }

    planList.innerHTML = plans
      .map((plan) => {
        const usedIds = splitSlugs(plan.used_idea_ids);
        return `
          <article class="plan-card">
            <div class="card-top">
              <span class="stamp-tag">${escapeHtml(plan.plan_id)}</span>
              <span class="mono-meta">${escapeHtml(plan.target_date || '')} · ${escapeHtml(getLabel('occasions', plan.occasion))}</span>
            </div>
            <h3 class="card-title">${escapeHtml(plan.event_name)}</h3>
            <p class="card-summary">${escapeHtml(plan.summary)}</p>
            ${
              usedIds.length > 0
                ? `<div class="tag-list">${usedIds.map((id) => `<span class="tag-item mono-meta">${escapeHtml(id)}</span>`).join('')}</div>`
                : ''
            }
            <div class="plan-actions">
              <button type="button" class="btn btn-primary" data-preview-plan="${escapeHtml(plan.plan_id)}">線上檢視完整流程</button>
              <button type="button" class="btn btn-secondary" data-dl-docx="${escapeHtml(plan.plan_id)}">${iconSvg('download')}<span>Word (.docx)</span></button>
              <button type="button" class="btn btn-ghost" data-dl-csv="${escapeHtml(plan.plan_id)}">${iconSvg('download')}<span>Excel (.csv)</span></button>
              <button type="button" class="btn btn-ghost" data-dl-md="${escapeHtml(plan.plan_id)}">${iconSvg('download')}<span>Markdown</span></button>
              <button type="button" class="btn btn-ghost" data-retro-plan="${escapeHtml(plan.plan_id)}">${iconSvg('retro')}<span>填寫活動復盤</span></button>
            </div>
          </article>
        `;
      })
      .join('');

    planList.querySelectorAll('[data-preview-plan]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const p = plans.find((x) => x.plan_id === btn.dataset.previewPlan);
        if (p) onOpenPlan(p);
      });
    });

    planList.querySelectorAll('[data-dl-md]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const p = plans.find((x) => x.plan_id === btn.dataset.dlMd);
        if (p) downloadPlanMarkdown(p);
      });
    });

    planList.querySelectorAll('[data-retro-plan]').forEach((btn) => {
      btn.addEventListener('click', () => {
        onOpenRetroForPlan?.(btn.dataset.retroPlan);
      });
    });

    planList.querySelectorAll('[data-dl-csv]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const p = plans.find((x) => x.plan_id === btn.dataset.dlCsv);
        if (p) downloadPlanCsv(p);
      });
    });

    planList.querySelectorAll('[data-dl-docx]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const p = plans.find((x) => x.plan_id === btn.dataset.dlDocx);
        if (!p) return;
        btn.disabled = true;
        try {
          await downloadPlanDocx(p);
          showToast('已匯出 Word (.docx) 企劃書');
        } catch (err) {
          showToast(`Word 匯出失敗：${err.message}`, true);
        } finally {
          btn.disabled = false;
        }
      });
    });
  }

  function renderRequests() {
    if (requests.length === 0) {
      reqQueueList.innerHTML = '<li style="font-size:13px;color:var(--ink-muted);">目前無待處理申請單</li>';
      return;
    }
    reqQueueList.innerHTML = requests
      .slice(0, 5)
      .map(
        (r) => `
        <li class="recent-item">
          <div class="recent-item-top">
            <span class="mono-meta">${escapeHtml(r.request_id)}</span>
            <span>${escapeHtml(r.status === 'completed' ? '已完成' : '待產出')}</span>
          </div>
          <p class="recent-item-text">${escapeHtml(r.event_name)}（${escapeHtml(getLabel('occasions', r.occasion))}）</p>
        </li>`
      )
      .join('');
  }

  reqForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    const eventName = reqForm.event_name.value.trim();
    if (!eventName) {
      showToast('請填寫活動名稱', true);
      reqForm.event_name.focus();
      return;
    }
    reqSubmitBtn.disabled = true;
    reqSubmitBtn.textContent = '送出中...';
    try {
      const res = await api.createPlanRequest({
        requester: reqForm.requester.value.trim() || '匿名',
        event_name: eventName,
        occasion: reqForm.occasion.value,
        target_date: reqForm.target_date.value.trim(),
        audiences: [reqForm.audiences.value],
        venue: reqForm.venue.value,
        budget_tier: reqForm.budget_tier.value,
        volunteer_scale: reqForm.volunteer_scale.value,
        duration_hours: Number.parseFloat(reqForm.duration_hours.value) || 3,
        must_include: '',
        constraints: reqForm.constraints.value.trim(),
      });
      reqForm.reset();
      showToast(`已送出企劃需求（${res.request_id}），等待本機排程產出`);
      onRequestCreated?.();
    } catch (err) {
      showToast(`送出申請失敗：${err.message}`, true);
    } finally {
      reqSubmitBtn.disabled = false;
      reqSubmitBtn.textContent = '送出企劃需求單';
    }
  });

  return {
    setData({ plans: nextPlans, requests: nextRequests }) {
      plans = Array.isArray(nextPlans) ? nextPlans : [];
      requests = Array.isArray(nextRequests) ? nextRequests : [];
      renderPlans();
      renderRequests();
    },
  };
}
