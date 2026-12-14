import sheetConfig from '@sheet-config';

const STORAGE_KEY = 'tz_brainstormy_connection_v1';

// 若想讓所有志工點開 GitHub Pages 就免設定直接連上正式 Google Sheet，
// 部署好 Apps Script 後把網址貼到 DEFAULT_APPS_SCRIPT_URL 並 push 即可。
export const DEFAULT_APPS_SCRIPT_URL =
  'https://script.google.com/macros/s/AKfycbzJ3yAblRk9VuXBjqhDXdgaog5j6_gw7tSo5WuRVj_1JxUqiT_1qD2sJOyU49msybEK/exec';
export const DEFAULT_API_TOKEN = '';
export const SPREADSHEET_META = sheetConfig;

export function loadConnectionConfig() {
  // 1. 網址參數優先（方便產生團隊一鍵分享連結）
  const params = new URLSearchParams(window.location.search);
  const queryApi = params.get('api')?.trim();
  const queryToken = params.get('token')?.trim() ?? '';
  if (queryApi) {
    const cfg = { apiUrl: queryApi, token: queryToken };
    saveConnectionConfig(cfg);
    // 清除網址列 token 避免外洩於瀏覽紀錄截圖
    const cleanUrl = `${window.location.pathname}${window.location.hash}`;
    window.history.replaceState({}, '', cleanUrl);
    return cfg;
  }

  // 2. 瀏覽器 localStorage
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || 'null');
    if (saved && typeof saved.apiUrl === 'string' && saved.apiUrl.trim()) {
      return { apiUrl: saved.apiUrl.trim(), token: String(saved.token || '').trim() };
    }
  } catch {
    // 忽略損壞的 localStorage
  }

  // 3. 預設設定檔
  return {
    apiUrl: DEFAULT_APPS_SCRIPT_URL.trim(),
    token: DEFAULT_API_TOKEN.trim(),
  };
}

export function saveConnectionConfig({ apiUrl = '', token = '' }) {
  const clean = { apiUrl: apiUrl.trim(), token: token.trim() };
  if (!clean.apiUrl) {
    localStorage.removeItem(STORAGE_KEY);
  } else {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(clean));
  }
  return clean;
}

export function buildShareLink({ apiUrl, token }) {
  const base = `${window.location.origin}${window.location.pathname}`;
  const params = new URLSearchParams();
  params.set('api', apiUrl.trim());
  if (token && token.trim()) params.set('token', token.trim());
  return `${base}?${params.toString()}`;
}
