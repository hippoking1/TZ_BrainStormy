import { TAXONOMY, getLabel, splitPipe, splitSlugs } from '../lib/taxonomy.js';
import { escapeHtml } from '../lib/markdown-safe.js';

export function mountIdeasVault(container, { onOpenIdea }) {
  let allIdeas = [];

  container.innerHTML = `
    <div class="panel-card">
      <div class="panel-head">
        <div>
          <h2 class="panel-title">點子藏寶庫</h2>
          <p class="panel-desc">依場合、對象、場域檢索已分類整合的點子，點擊卡片檢視完整做法與歷史復盤</p>
        </div>
        <span class="mono-meta" id="vault-count-label">共 0 筆點子</span>
      </div>

      <search>
        <div class="filter-bar">
          <div class="field">
            <label class="sr-only" for="vault-q">關鍵字搜尋</label>
            <input id="vault-q" type="search" class="input" placeholder="搜尋關鍵字、做法或原提議人..." />
          </div>
          <div class="field">
            <label class="sr-only" for="vault-occasion">依活動場合篩選</label>
            <select id="vault-occasion" class="select">
              <option value="">所有場合</option>
              ${TAXONOMY.facets.occasions
                .map((o) => `<option value="${escapeHtml(o.slug)}">${escapeHtml(o.label)}</option>`)
                .join('')}
            </select>
          </div>
          <div class="field">
            <label class="sr-only" for="vault-audience">依目標受眾篩選</label>
            <select id="vault-audience" class="select">
              <option value="">所有受眾</option>
              ${TAXONOMY.facets.audiences
                .map((a) => `<option value="${escapeHtml(a.slug)}">${escapeHtml(a.label)}</option>`)
                .join('')}
            </select>
          </div>
          <div class="field">
            <label class="sr-only" for="vault-venue">依場域篩選</label>
            <select id="vault-venue" class="select">
              <option value="">所有場域</option>
              ${TAXONOMY.facets.venues
                .map((v) => `<option value="${escapeHtml(v.slug)}">${escapeHtml(v.label)}</option>`)
                .join('')}
            </select>
          </div>
        </div>
      </search>

      <div id="vault-grid" class="cards-grid"></div>
    </div>
  `;

  const qInput = container.querySelector('#vault-q');
  const occSelect = container.querySelector('#vault-occasion');
  const audSelect = container.querySelector('#vault-audience');
  const venSelect = container.querySelector('#vault-venue');
  const countLabel = container.querySelector('#vault-count-label');
  const grid = container.querySelector('#vault-grid');

  function renderGrid() {
    const q = qInput.value.trim().toLowerCase();
    const occ = occSelect.value;
    const aud = audSelect.value;
    const ven = venSelect.value;

    const filtered = allIdeas.filter((idea) => {
      const occasions = splitSlugs(idea.occasions);
      const audiences = splitSlugs(idea.audiences);
      const venues = splitSlugs(idea.venues);
      if (occ && !occasions.includes(occ) && !occasions.includes('any-occasion')) return false;
      if (aud && !audiences.includes(aud) && !audiences.includes('cross-gen')) return false;
      if (ven && !venues.includes(ven)) return false;
      if (q) {
        const hay = `${idea.idea_id} ${idea.title} ${idea.one_liner} ${idea.details} ${idea.contributors}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    countLabel.textContent = `顯示 ${filtered.length} / ${allIdeas.length} 筆點子`;

    if (filtered.length === 0) {
      grid.innerHTML = '<div class="empty-state" style="grid-column:1 / -1;">找不到符合條件的點子，試著放寬篩選條件或投遞新靈感</div>';
      return;
    }

    grid.innerHTML = filtered
      .map((idea) => {
        const occLabels = splitSlugs(idea.occasions)
          .slice(0, 3)
          .map((s) => `<span class="tag-item">${escapeHtml(getLabel('occasions', s))}</span>`)
          .join('');
        const maturityLabel = getLabel('maturity', idea.maturity || 'draft').split('（')[0];
        const contributors = splitSlugs(idea.contributors).join('、') || '匿名';
        const mentions = Number(idea.mention_count) || 1;

        return `
          <button type="button" class="idea-card" data-idea-id="${escapeHtml(idea.idea_id)}">
            <div class="card-top">
              <span class="stamp-tag">${escapeHtml(idea.idea_id)}</span>
              <span class="maturity-badge">
                <span class="maturity-dot" data-level="${escapeHtml(idea.maturity || 'draft')}" aria-hidden="true"></span>
                <span>${escapeHtml(maturityLabel)}</span>
              </span>
            </div>
            <h3 class="card-title">${escapeHtml(idea.title)}</h3>
            <p class="card-summary">${escapeHtml(idea.one_liner)}</p>
            <div class="tag-list">${occLabels}</div>
            <div class="card-footer">
              <span>提議：${escapeHtml(contributors)}</span>
              <span class="mono-meta">${mentions} 次共鳴</span>
            </div>
          </button>
        `;
      })
      .join('');

    grid.querySelectorAll('.idea-card').forEach((card) => {
      card.addEventListener('click', () => {
        const target = allIdeas.find((i) => i.idea_id === card.dataset.ideaId);
        if (target) onOpenIdea(target);
      });
    });
  }

  [qInput, occSelect, audSelect, venSelect].forEach((el) => el.addEventListener('input', renderGrid));

  return {
    setIdeas(ideas) {
      allIdeas = Array.isArray(ideas) ? ideas : [];
      renderGrid();
    },
  };
}

export function renderIdeaDetailHtml(idea) {
  const occs = splitSlugs(idea.occasions).map((s) => getLabel('occasions', s));
  const themes = splitSlugs(idea.themes).map((s) => getLabel('themes', s));
  const formats = splitSlugs(idea.formats).map((s) => getLabel('formats', s));
  const audiences = splitSlugs(idea.audiences).map((s) => getLabel('audiences', s));
  const venues = splitSlugs(idea.venues).map((s) => getLabel('venues', s));
  const questions = splitPipe(idea.open_questions);

  let history = [];
  if (typeof idea.execution_history_json === 'string' && idea.execution_history_json.trim()) {
    try {
      const parsed = JSON.parse(idea.execution_history_json);
      if (Array.isArray(parsed)) history = parsed;
    } catch {
      history = [];
    }
  }

  return `
    <p style="font-size:16px;color:var(--ink-primary);margin-bottom:16px;">${escapeHtml(idea.one_liner)}</p>
    <div style="background:var(--bg-paper);border:1px solid var(--border-hairline);border-radius:12px;padding:16px;margin-bottom:20px;white-space:pre-line;font-size:15px;">${escapeHtml(idea.details)}</div>

    <dl style="display:grid;grid-template-columns:repeat(auto-fit,minmax(180px,1fr));gap:12px;margin-bottom:20px;font-size:14px;">
      <div><dt style="color:var(--ink-muted);font-size:12px;">適用場合</dt><dd>${escapeHtml(occs.join('、'))}</dd></div>
      <div><dt style="color:var(--ink-muted);font-size:12px;">核心主題</dt><dd>${escapeHtml(themes.join('、'))}</dd></div>
      <div><dt style="color:var(--ink-muted);font-size:12px;">活動形式</dt><dd>${escapeHtml(formats.join('、'))}</dd></div>
      <div><dt style="color:var(--ink-muted);font-size:12px;">目標受眾</dt><dd>${escapeHtml(audiences.join('、'))}</dd></div>
      <div><dt style="color:var(--ink-muted);font-size:12px;">場域條件</dt><dd>${escapeHtml(venues.join('、'))}</dd></div>
      <div><dt style="color:var(--ink-muted);font-size:12px;">預算／籌備／人力</dt><dd>${escapeHtml(getLabel('budget_tier', idea.budget_tier))} · ${escapeHtml(getLabel('prep_lead_time', idea.prep_lead_time))} · ${escapeHtml(getLabel('volunteer_scale', idea.volunteer_scale))}</dd></div>
      <div><dt style="color:var(--ink-muted);font-size:12px;">原提議人</dt><dd>${escapeHtml(splitSlugs(idea.contributors).join('、') || '匿名')}</dd></div>
      <div><dt style="color:var(--ink-muted);font-size:12px;">來源編號</dt><dd class="mono-meta">${escapeHtml(splitSlugs(idea.source_raw_ids).join(', '))}</dd></div>
    </dl>

    ${
      questions.length > 0
        ? `<div style="margin-bottom:20px;"><h3 style="font-size:15px;margin-bottom:8px;">籌備待釐清提問</h3><ul style="padding-inline-start:20px;color:var(--ink-secondary);font-size:14px;">${questions
            .map((q) => `<li>${escapeHtml(q)}</li>`)
            .join('')}</ul></div>`
        : ''
    }

    ${
      history.length > 0
        ? `<div><h3 style="font-size:15px;margin-bottom:8px;">實戰復盤紀錄</h3>${history
            .map(
              (h) => `
          <div style="border-inline-start:3px solid var(--sage);padding-inline-start:12px;margin-bottom:12px;font-size:14px;">
            <div style="font-weight:600;">${escapeHtml(h.event_name)}（${escapeHtml(h.date)} · 評價 ${escapeHtml(h.rating)}/5）</div>
            <div>亮點：${escapeHtml(h.what_worked)}</div>
            ${h.lessons_learned ? `<div style="color:var(--terracotta);">踩雷提醒：${escapeHtml(h.lessons_learned)}</div>` : ''}
          </div>`
            )
            .join('')}</div>`
        : ''
    }
  `;
}
