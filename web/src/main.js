import './styles/tokens.css';
import './styles/base.css';
import './styles/hero.css';
import './styles/components.css';

import { loadConnectionConfig } from './config.js';
import { BrainStormyApi } from './lib/api.js';
import { renderSafeMarkdown } from './lib/markdown-safe.js';
import { downloadPlanCsv, downloadPlanDocx, downloadPlanMarkdown } from './lib/exporters.js';
import { iconSvg } from './ui/icons.js';
import { mountCapturePanel } from './ui/capture-panel.js';
import { mountIdeasVault, renderIdeaDetailHtml } from './ui/ideas-vault.js';
import { mountPlanStudio } from './ui/plan-studio.js';
import { mountRetroPanel } from './ui/retro-panel.js';
import { renderSettingsDialog } from './ui/settings-dialog.js';

// Modern Web Guidance: <dialog closedby="any"> Safari light-dismiss fallback
function attachLightDismissFallback(dialog) {
  if ('closedBy' in HTMLDialogElement.prototype) return;
  dialog.addEventListener('click', (event) => {
    if (event.target !== dialog) return;
    const rect = dialog.getBoundingClientRect();
    const inside =
      rect.top <= event.clientY &&
      event.clientY <= rect.top + rect.height &&
      rect.left <= event.clientX &&
      event.clientX <= rect.left + rect.width;
    if (!inside) dialog.close();
  });
}

document.querySelectorAll('dialog[closedby="any"]').forEach(attachLightDismissFallback);

// 注入分頁 SVG 圖示
document.querySelectorAll('[data-icon]').forEach((el) => {
  el.innerHTML = iconSvg(el.dataset.icon);
});

let connectionConfig = loadConnectionConfig();
const api = new BrainStormyApi(connectionConfig);

const toastRegion = document.querySelector('#toast-region');
function showToast(message, isError = false) {
  const el = document.createElement('div');
  el.className = `toast${isError ? ' is-error' : ''}`;
  el.textContent = message;
  toastRegion.appendChild(el);
  setTimeout(() => el.remove(), 4000);
}

// 狀態列更新
const connectionDot = document.querySelector('#connection-dot');
const connectionLabel = document.querySelector('#connection-label');
const heroSyncTime = document.querySelector('#hero-sync-time');
const statIdeas = document.querySelector('#stat-ideas-count');
const statPlans = document.querySelector('#stat-plans-count');
const statPending = document.querySelector('#stat-pending-count');

function updateConnectionIndicator() {
  connectionDot.classList.toggle('is-live', api.isLive);
  connectionLabel.textContent = api.isLive ? '已連線試算表' : '體驗模式';
}

// Tab 切換邏輯
const tabTriggers = document.querySelectorAll('[data-tab-trigger]');
const tabPanels = {
  capture: document.querySelector('#panel-capture'),
  vault: document.querySelector('#panel-vault'),
  plans: document.querySelector('#panel-plans'),
  retro: document.querySelector('#panel-retro'),
};

function activateTab(tabName) {
  tabTriggers.forEach((btn) => {
    const isAct = btn.dataset.tabTrigger === tabName;
    btn.classList.toggle('is-active', isAct);
    if (btn.getAttribute('role') === 'tab') {
      btn.setAttribute('aria-selected', String(isAct));
    }
  });
  Object.entries(tabPanels).forEach(([key, panel]) => {
    panel.hidden = key !== tabName;
  });
}

tabTriggers.forEach((btn) => {
  btn.addEventListener('click', () => activateTab(btn.dataset.tabTrigger));
});

document.querySelectorAll('[data-jump-tab]').forEach((btn) => {
  btn.addEventListener('click', () => {
    activateTab(btn.dataset.jumpTab);
    document.querySelector('#main-workspace')?.scrollIntoView({ behavior: 'smooth' });
  });
});

// Dialog 實例
const ideaDialog = document.querySelector('#idea-dialog');
const planDialog = document.querySelector('#plan-dialog');
const settingsDialog = document.querySelector('#settings-dialog');

function openIdeaModal(idea) {
  document.querySelector('#idea-dialog-id').textContent = idea.idea_id;
  document.querySelector('#idea-dialog-title').textContent = idea.title;
  document.querySelector('#idea-dialog-body').innerHTML = renderIdeaDetailHtml(idea);
  ideaDialog.showModal();
}

function openPlanModal(plan) {
  document.querySelector('#plan-dialog-id').textContent = plan.plan_id;
  document.querySelector('#plan-dialog-title').textContent = plan.event_name;
  document.querySelector('#plan-dialog-body').innerHTML = renderSafeMarkdown(plan.markdown_doc);

  const toolbar = document.querySelector('#plan-dialog-toolbar');
  toolbar.innerHTML = `
    <button type="button" class="btn btn-primary" id="modal-dl-docx">${iconSvg('download')}<span>下載 Word (.docx)</span></button>
    <button type="button" class="btn btn-secondary" id="modal-dl-csv">${iconSvg('download')}<span>下載 Excel 流程表 (.csv)</span></button>
    <button type="button" class="btn btn-ghost" id="modal-dl-md">${iconSvg('download')}<span>下載 Markdown (.md)</span></button>
  `;
  toolbar.querySelector('#modal-dl-md').addEventListener('click', () => downloadPlanMarkdown(plan));
  toolbar.querySelector('#modal-dl-csv').addEventListener('click', () => downloadPlanCsv(plan));
  toolbar.querySelector('#modal-dl-docx').addEventListener('click', async (ev) => {
    const btn = ev.currentTarget;
    btn.disabled = true;
    try {
      await downloadPlanDocx(plan);
      showToast('已匯出 Word (.docx) 企劃書');
    } catch (err) {
      showToast(`Word 匯出失敗：${err.message}`, true);
    } finally {
      btn.disabled = false;
    }
  });

  planDialog.showModal();
}

function openSettingsModal() {
  renderSettingsDialog(document.querySelector('#settings-dialog-body'), {
    config: connectionConfig,
    api,
    showToast,
    onSaved: async (saved) => {
      connectionConfig = saved;
      settingsDialog.close();
      await syncAllData();
    },
  });
  settingsDialog.showModal();
}

document.querySelector('#open-settings-btn').addEventListener('click', openSettingsModal);
document.querySelector('#footer-settings-btn').addEventListener('click', openSettingsModal);

// 掛載三個工作區面板
const capturePanel = mountCapturePanel(tabPanels.capture, {
  api,
  showToast,
  onCaptured: () => syncAllData(),
});

const vaultPanel = mountIdeasVault(tabPanels.vault, {
  onOpenIdea: openIdeaModal,
});

const retroPanel = mountRetroPanel(tabPanels.retro, {
  api,
  showToast,
  onSubmitted: () => syncAllData(),
});

const planPanel = mountPlanStudio(tabPanels.plans, {
  api,
  showToast,
  onOpenPlan: openPlanModal,
  onOpenRetroForPlan: (planId) => {
    retroPanel.prefillFromPlan(planId);
    activateTab('retro');
    document.querySelector('#main-workspace')?.scrollIntoView({ behavior: 'smooth' });
  },
  onRequestCreated: () => syncAllData(),
});

async function syncAllData() {
  updateConnectionIndicator();
  try {
    const [ideas, plans, requests, retros, inbox] = await Promise.all([
      api.fetchIdeas(),
      api.fetchPlans(),
      api.fetchRequests(),
      api.fetchRetros(),
      api.fetchInbox(),
    ]);
    vaultPanel.setIdeas(ideas);
    planPanel.setData({ plans, requests });
    retroPanel.setData({ plans, ideas, retros });
    capturePanel.setInbox(inbox);
    statIdeas.textContent = String(ideas.length);
    statPlans.textContent = String(plans.length);
    const pendingCount = inbox.filter((item) => (item.status || 'pending') === 'pending').length;
    statPending.textContent = String(pendingCount);
    heroSyncTime.textContent = api.isLive
      ? `已同步 ${new Date().toLocaleTimeString('zh-TW', { hour: '2-digit', minute: '2-digit' })}`
      : '離線體驗資料';
  } catch (err) {
    showToast(`同步資料失敗：${err.message}`, true);
  }
}

syncAllData();
