import { DEMO_IDEAS, DEMO_PLANS } from './demo-data.js';

const DEMO_INBOX_KEY = 'tz_brainstormy_demo_inbox_v1';
const DEMO_REQUESTS_KEY = 'tz_brainstormy_demo_requests_v1';
const DEMO_RETROS_KEY = 'tz_brainstormy_demo_retros_v1';

function readDemoList(key) {
  try {
    const parsed = JSON.parse(localStorage.getItem(key) || '[]');
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function writeDemoList(key, list) {
  localStorage.setItem(key, JSON.stringify(list));
}

function formatYmd(date = new Date()) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}${m}${d}`;
}

export class BrainStormyApi {
  constructor(config) {
    this.apiUrl = config?.apiUrl?.trim() || '';
    this.token = config?.token?.trim() || '';
  }

  get isLive() {
    return Boolean(this.apiUrl);
  }

  updateConfig({ apiUrl = '', token = '' }) {
    this.apiUrl = apiUrl.trim();
    this.token = token.trim();
  }

  async getJson(action) {
    const url = new URL(this.apiUrl);
    url.searchParams.set('action', action);
    if (this.token) url.searchParams.set('token', this.token);
    const res = await fetch(url.toString(), { method: 'GET' });
    if (!res.ok) throw new Error(`連線失敗（HTTP ${res.status}）`);
    const data = await res.json();
    if (!data.ok) throw new Error(data.error || 'Apps Script 回傳錯誤');
    return data;
  }

  async postJson(payload) {
    // 重要：Google Apps Script 不支援 CORS OPTIONS Preflight，
    // 使用 text/plain;charset=utf-8（Simple Request）傳 JSON 字串，後端 JSON.parse 可完美解析。
    const res = await fetch(this.apiUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify({ ...payload, token: this.token }),
    });
    if (!res.ok) throw new Error(`寫入失敗（HTTP ${res.status}）`);
    const data = await res.json();
    if (!data.ok) throw new Error(data.error || '寫入時發生錯誤');
    return data;
  }

  async testConnection() {
    if (!this.isLive) return { ok: false, error: '尚未設定 Apps Script 網址' };
    await this.getJson('ideas');
    return { ok: true };
  }

  async fetchIdeas() {
    if (!this.isLive) return [...DEMO_IDEAS];
    const data = await this.getJson('ideas');
    return Array.isArray(data.items) ? data.items : [];
  }

  async fetchPlans() {
    if (!this.isLive) return [...DEMO_PLANS];
    const data = await this.getJson('plans');
    return Array.isArray(data.items) ? data.items : [];
  }

  async fetchRequests() {
    if (!this.isLive) return readDemoList(DEMO_REQUESTS_KEY);
    const data = await this.getJson('requests');
    return Array.isArray(data.items) ? data.items : [];
  }

  async fetchRetros() {
    if (!this.isLive) return readDemoList(DEMO_RETROS_KEY);
    const data = await this.getJson('retros');
    return Array.isArray(data.items) ? data.items : [];
  }

  async fetchInbox() {
    if (!this.isLive) return readDemoList(DEMO_INBOX_KEY);
    try {
      const data = await this.getJson('inbox');
      return Array.isArray(data.items) ? data.items : [];
    } catch (err) {
      // 若 Apps Script 尚未部署含 action=inbox 的新版，降級回本機暫存避免整個同步中斷
      if (String(err.message || '').includes('Unknown action')) {
        return readDemoList(DEMO_INBOX_KEY);
      }
      throw err;
    }
  }

  getLocalRecentCaptures() {
    return readDemoList(DEMO_INBOX_KEY);
  }

  async captureIdea({ raw_text, contributor = '匿名', occasion_hint = '', source_channel = 'web' }) {
    const cleanText = String(raw_text || '').trim();
    if (!cleanText) throw new Error('請輸入點子內容');

    const recent = readDemoList(DEMO_INBOX_KEY);

    if (!this.isLive) {
      const item = {
        raw_id: `RAW-${formatYmd()}-${String(recent.length + 1).padStart(3, '0')}`,
        raw_text: cleanText,
        contributor: contributor.trim() || '匿名',
        occasion_hint: occasion_hint.trim(),
        source_channel,
        captured_at: new Date().toISOString(),
        status: 'pending',
      };
      writeDemoList(DEMO_INBOX_KEY, [item, ...recent].slice(0, 20));
      return { ok: true, mode: 'demo', raw_id: item.raw_id, item };
    }

    const res = await this.postJson({
      action: 'capture',
      raw_text: cleanText,
      contributor: contributor.trim() || '匿名',
      occasion_hint: occasion_hint.trim(),
      source_channel,
    });

    const record = {
      raw_id: res.raw_id,
      raw_text: cleanText,
      contributor: contributor.trim() || '匿名',
      occasion_hint: occasion_hint.trim(),
      captured_at: res.captured_at || new Date().toISOString(),
      status: 'pending',
    };
    writeDemoList(DEMO_INBOX_KEY, [record, ...recent].slice(0, 20));
    return { ok: true, mode: 'live', raw_id: res.raw_id, item: record };
  }

  async createPlanRequest(payload) {
    if (!payload.event_name?.trim()) throw new Error('請填寫活動名稱');

    if (!this.isLive) {
      const list = readDemoList(DEMO_REQUESTS_KEY);
      const item = {
        ...payload,
        request_id: `REQ-${formatYmd()}-${String(list.length + 1).padStart(3, '0')}`,
        status: 'requested',
        output_plan_id: '',
        requested_at: new Date().toISOString(),
      };
      writeDemoList(DEMO_REQUESTS_KEY, [item, ...list]);
      return { ok: true, mode: 'demo', request_id: item.request_id };
    }

    const res = await this.postJson({
      action: 'request_plan',
      ...payload,
    });
    return { ok: true, mode: 'live', request_id: res.request_id };
  }

  async submitRetro(payload) {
    if (!payload.event_name?.trim()) throw new Error('請填寫活動名稱');
    const hasBody =
      Boolean(payload.what_worked?.trim()) ||
      Boolean(payload.lessons_learned?.trim()) ||
      Boolean(payload.raw_retro_text?.trim());
    if (!hasBody) throw new Error('請填寫活動亮點、踩雷提醒或檢討紀錄內容其中至少一項');

    if (!this.isLive) {
      const list = readDemoList(DEMO_RETROS_KEY);
      const item = {
        ...payload,
        retro_id: `RETRO-${formatYmd()}-${String(list.length + 1).padStart(3, '0')}`,
        related_idea_ids: Array.isArray(payload.related_idea_ids)
          ? payload.related_idea_ids.join(',')
          : String(payload.related_idea_ids || ''),
        status: 'pending',
        applied_idea_ids: '',
        retro_note: '',
        submitted_at: new Date().toISOString(),
      };
      writeDemoList(DEMO_RETROS_KEY, [item, ...list]);
      return { ok: true, mode: 'demo', retro_id: item.retro_id };
    }

    const res = await this.postJson({
      action: 'submit_retro',
      ...payload,
    });
    return { ok: true, mode: 'live', retro_id: res.retro_id };
  }
}
