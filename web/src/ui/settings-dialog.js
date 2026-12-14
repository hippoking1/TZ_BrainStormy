import { SPREADSHEET_META, buildShareLink, saveConnectionConfig } from '../config.js';
import { escapeHtml } from '../lib/markdown-safe.js';

export function renderSettingsDialog(bodyEl, { config, api, onSaved, showToast }) {
  bodyEl.innerHTML = `
    <div class="form-grid">
      <div style="background:var(--bg-paper);border:1px solid var(--border-hairline);border-radius:12px;padding:14px;font-size:14px;">
        <div style="font-weight:600;margin-bottom:4px;">對應的 Google 試算表</div>
        <a href="${escapeHtml(SPREADSHEET_META.url)}" target="_blank" rel="noopener noreferrer">${escapeHtml(SPREADSHEET_META.title)}（開啟試算表）</a>
        <p style="font-size:12px;color:var(--ink-muted);margin-top:6px;">
          貼上部署好的 Apps Script 網頁應用程式網址後，即可即時讀寫此試算表（0 伺服器費、0 LLM API 費）。留空則使用離線體驗模式。
        </p>
      </div>

      <form id="settings-form" class="form-grid">
        <div class="field">
          <label class="field-label" for="cfg-api-url">Apps Script Web App URL</label>
          <input id="cfg-api-url" name="apiUrl" type="url" class="input" value="${escapeHtml(config.apiUrl || '')}" placeholder="https://script.google.com/macros/s/xxxxx/exec" />
        </div>
        <div class="field">
          <label class="field-label" for="cfg-token">共用密碼 Token（選填，對應 Apps Script 指令碼屬性 API_TOKEN）</label>
          <input id="cfg-token" name="token" type="password" class="input" value="${escapeHtml(config.token || '')}" placeholder="若 Apps Script 未設定 API_TOKEN 可留空" />
        </div>

        <div style="display:flex;flex-wrap:wrap;gap:10px;justify-content:space-between;align-items:center;margin-top:6px;">
          <div style="display:flex;flex-wrap:wrap;gap:8px;">
            <button type="submit" class="btn btn-primary" id="cfg-save-btn">儲存並重新同步</button>
            <button type="button" class="btn btn-secondary" id="cfg-share-btn">複製團隊免設定分享連結</button>
          </div>
          <button type="button" class="btn btn-ghost" id="cfg-demo-btn">切回體驗模式</button>
        </div>
      </form>
    </div>
  `;

  const form = bodyEl.querySelector('#settings-form');
  const saveBtn = bodyEl.querySelector('#cfg-save-btn');

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const apiUrl = form.apiUrl.value.trim();
    const token = form.token.value.trim();
    saveBtn.disabled = true;
    saveBtn.textContent = '測試連線中...';
    try {
      api.updateConfig({ apiUrl, token });
      if (apiUrl) {
        await api.testConnection();
      }
      const saved = saveConnectionConfig({ apiUrl, token });
      showToast(apiUrl ? '已成功連線至 Google Sheet' : '已切換為離線體驗模式');
      await onSaved(saved);
    } catch (err) {
      showToast(`連線測試失敗：${err.message}`, true);
    } finally {
      saveBtn.disabled = false;
      saveBtn.textContent = '儲存並重新同步';
    }
  });

  bodyEl.querySelector('#cfg-share-btn').addEventListener('click', async () => {
    const apiUrl = form.apiUrl.value.trim();
    const token = form.token.value.trim();
    if (!apiUrl) {
      showToast('請先填入 Apps Script 網址再產生分享連結', true);
      return;
    }
    const shareUrl = buildShareLink({ apiUrl, token });
    try {
      await navigator.clipboard.writeText(shareUrl);
      showToast('已複製團隊專屬連結，貼到群組大家點開就能直接用');
    } catch {
      window.prompt('請複製下方分享連結：', shareUrl);
    }
  });

  bodyEl.querySelector('#cfg-demo-btn').addEventListener('click', async () => {
    const saved = saveConnectionConfig({ apiUrl: '', token: '' });
    api.updateConfig(saved);
    showToast('已切換為離線體驗模式');
    await onSaved(saved);
  });
}
