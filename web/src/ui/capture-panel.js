import { TAXONOMY } from '../lib/taxonomy.js';
import { HandwritingPad, recognizeCanvasTraditionalChinese } from '../lib/handwriting.js';
import { MAX_RAW_CHARS, ocrScannedPdf, parseUploadedFile, splitLongText } from '../lib/file-parser.js';
import { escapeHtml } from '../lib/markdown-safe.js';
import { iconSvg } from './icons.js';

export function mountCapturePanel(container, { api, onCaptured, showToast }) {
  let activeMode = 'typing';
  let selectedOccasion = '';
  let pad = null;
  let lastUploadedFile = null;
  let lastUploadedFileName = '';
  let recognition = null;
  let isListening = false;
  let remoteInbox = null;

  const quickOccasions = TAXONOMY.facets.occasions.filter((o) => o.group === 'tzuchi' || o.slug === 'any-occasion');
  const SpeechRec = window.SpeechRecognition || window.webkitSpeechRecognition;

  container.innerHTML = `
    <div class="capture-layout">
      <div class="panel-card">
        <div class="panel-head">
          <div>
            <h2 class="panel-title">先把靈感留住，整理交給排程</h2>
            <p class="panel-desc">支援打字、手寫畫布轉文字，或直接拖入 PDF／Word (.docx) 企劃草稿</p>
          </div>
        </div>

        <div class="mode-switcher" role="tablist" aria-label="點子輸入方式">
          <button type="button" class="mode-btn is-active" data-input-mode="typing" role="tab" aria-selected="true">
            ${iconSvg('keyboard')}<span>打字輸入</span>
          </button>
          <button type="button" class="mode-btn" data-input-mode="handwriting" role="tab" aria-selected="false">
            ${iconSvg('brush')}<span>手寫輸入</span>
          </button>
          <button type="button" class="mode-btn" data-input-mode="file" role="tab" aria-selected="false">
            ${iconSvg('upload')}<span>上傳 PDF / Word</span>
          </button>
        </div>

        <!-- 手寫畫布區域 -->
        <div id="hw-section" class="handwriting-box" hidden>
          <div class="handwriting-toolbar">
            <div class="hw-tools-group">
              <button type="button" class="btn btn-ghost" id="hw-undo-btn">${iconSvg('undo')}<span>復原</span></button>
              <button type="button" class="btn btn-ghost" id="hw-clear-btn">${iconSvg('trash')}<span>清除</span></button>
              <button type="button" class="btn btn-ghost" id="hw-save-png-btn">${iconSvg('download')}<span>下載草圖</span></button>
            </div>
            <button type="button" class="btn btn-primary" id="hw-ocr-btn">辨識手寫轉文字</button>
          </div>
          <div class="hw-canvas-wrap">
            <canvas id="hw-canvas" class="hw-canvas" aria-label="手寫點子畫布"></canvas>
            <div id="hw-placeholder" class="hw-placeholder">用手指、觸控筆或滑鼠在此書寫靈感，寫完按「辨識手寫轉文字」（行動裝置亦可直接於下方文字框使用系統手寫鍵盤）</div>
          </div>
          <div class="ocr-status">
            <span id="hw-ocr-status">就緒：純瀏覽器端繁中辨識，不消耗 API 費用</span>
          </div>
        </div>

        <!-- 檔案上傳區域 -->
        <div id="file-section" hidden>
          <div id="file-dropzone" class="dropzone" tabindex="0" role="button" aria-label="點擊或拖放 PDF、Word(.docx)、TXT 或 Markdown 檔案">
            <div class="dropzone-icon" aria-hidden="true">${iconSvg('file')}</div>
            <p class="dropzone-title">點擊選擇或拖放檔案到此處</p>
            <p class="dropzone-sub">支援 PDF、Word (.docx)、TXT、Markdown (.md)，全程於本機瀏覽器解析不上傳雲端</p>
            <input type="file" id="file-input" class="sr-only" accept=".pdf,.docx,.doc,.txt,.md" />
          </div>
          <div id="file-parse-meta" class="file-parse-meta" hidden></div>
        </div>

        <form id="capture-form" class="form-grid" novalidate>
          <div class="field">
            <div class="field-label">
              <label for="raw-text-input">點子內容（必填）</label>
              <div style="display:flex;align-items:center;gap:8px;">
                ${SpeechRec ? `<button type="button" id="voice-btn" class="btn btn-ghost" aria-pressed="false">${iconSvg('mic')}<span>語音輸入</span></button>` : ''}
                <span class="field-hint mono-meta" id="char-counter">0 / ${MAX_RAW_CHARS} 字</span>
              </div>
            </div>
            <textarea
              id="raw-text-input"
              name="raw_text"
              class="textarea"
              required
              placeholder="想到什麼就寫什麼，例：新芽獎學金頒獎可以設時光郵筒，讓孩子寫給明年自己的一張明信片..."
            ></textarea>
          </div>

          <div class="field">
            <span class="field-label">
              <span>聯想到的場合（選填，可點選）</span>
              <span class="field-hint">不確定可略過，整理時會自動分類</span>
            </span>
            <div class="chip-row" id="occasion-chips">
              ${quickOccasions
                .map(
                  (o) =>
                    `<button type="button" class="chip-btn" data-occasion-label="${escapeHtml(o.label)}">${escapeHtml(o.label)}</button>`
                )
                .join('')}
            </div>
          </div>

          <div class="form-row-2">
            <div class="field">
              <label class="field-label" for="contributor-input">提議人（選填，留空為匿名）</label>
              <input id="contributor-input" name="contributor" type="text" class="input" maxlength="40" autocomplete="name" placeholder="例：怡君 / 明華師姊" />
            </div>
            <div class="field">
              <label class="field-label" for="occasion-custom-input">其他場合補充（選填）</label>
              <input id="occasion-custom-input" name="occasion_hint" type="text" class="input" maxlength="60" placeholder="點上方標籤或自由輸入" />
            </div>
          </div>

          <div style="display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:12px;margin-top:4px;">
            <span class="field-hint" id="chunk-hint">送出後進入 raw_inbox 等待定期整理</span>
            <button type="submit" id="capture-submit-btn" class="btn btn-primary">送出鬼點子</button>
          </div>
        </form>
      </div>

      <aside class="panel-card" aria-label="近期投遞收件紀錄">
        <div class="panel-head" style="margin-bottom:16px;">
          <div>
            <h3 class="panel-title" style="font-size:18px;">剛投遞的靈感</h3>
            <p class="panel-desc" id="recent-capture-desc">顯示團隊最近送進收件箱的紀錄</p>
          </div>
        </div>
        <ul id="recent-capture-list" class="recent-list"></ul>
      </aside>
    </div>
  `;

  const modeBtns = container.querySelectorAll('[data-input-mode]');
  const hwSection = container.querySelector('#hw-section');
  const hwCanvas = container.querySelector('#hw-canvas');
  const hwPlaceholder = container.querySelector('#hw-placeholder');
  const hwStatus = container.querySelector('#hw-ocr-status');
  const fileSection = container.querySelector('#file-section');
  const dropzone = container.querySelector('#file-dropzone');
  const fileInput = container.querySelector('#file-input');
  const fileMeta = container.querySelector('#file-parse-meta');
  const rawInput = container.querySelector('#raw-text-input');
  const charCounter = container.querySelector('#char-counter');
  const chunkHint = container.querySelector('#chunk-hint');
  const occasionCustom = container.querySelector('#occasion-custom-input');
  const form = container.querySelector('#capture-form');
  const submitBtn = container.querySelector('#capture-submit-btn');
  const recentList = container.querySelector('#recent-capture-list');

  function updateCounter() {
    const len = rawInput.value.trim().length;
    charCounter.textContent = `${len} / ${MAX_RAW_CHARS} 字`;
    if (len > MAX_RAW_CHARS) {
      const parts = splitLongText(rawInput.value, MAX_RAW_CHARS, lastUploadedFileName).length;
      chunkHint.textContent = `內容較長，送出時將自動切分為 ${parts} 筆連續投遞保留完整全文`;
    } else {
      chunkHint.textContent = '送出後進入 raw_inbox 等待定期整理';
    }
  }

  function renderRecent() {
    const rawList = Array.isArray(remoteInbox) ? [...remoteInbox] : api.getLocalRecentCaptures();
    const source = rawList.sort((a, b) => String(b.captured_at || '').localeCompare(String(a.captured_at || '')));
    const descEl = container.querySelector('#recent-capture-desc');
    if (descEl) {
      descEl.textContent = api.isLive ? '顯示 Google Sheet raw_inbox 最新收件' : '目前顯示體驗模式本機暫存紀錄';
    }
    if (source.length === 0) {
      recentList.innerHTML = '<li class="empty-state" style="padding:24px 12px;">還沒有投遞紀錄，馬上寫下第一個靈感吧</li>';
      return;
    }
    recentList.innerHTML = source
      .slice(0, 6)
      .map((item) => {
        const statusText = item.status === 'processed' ? '已整理' : item.status === 'needs_info' ? '待補充' : '待整理';
        return `
        <li class="recent-item">
          <div class="recent-item-top">
            <span class="mono-meta">${escapeHtml(item.raw_id)} · ${escapeHtml(statusText)}</span>
            <span>${escapeHtml(item.contributor || '匿名')}</span>
          </div>
          <p class="recent-item-text">${escapeHtml(item.raw_text)}</p>
        </li>`;
      })
      .join('');
  }

  function switchMode(mode) {
    activeMode = mode;
    modeBtns.forEach((btn) => {
      const isAct = btn.dataset.inputMode === mode;
      btn.classList.toggle('is-active', isAct);
      btn.setAttribute('aria-selected', String(isAct));
    });
    hwSection.hidden = mode !== 'handwriting';
    fileSection.hidden = mode !== 'file';

    if (mode === 'handwriting') {
      if (!pad) {
        pad = new HandwritingPad(hwCanvas, {
          onChange: (count) => {
            hwPlaceholder.hidden = count > 0;
          },
        });
      } else {
        requestAnimationFrame(() => pad.resize());
      }
    }
  }

  modeBtns.forEach((btn) => {
    btn.addEventListener('click', () => switchMode(btn.dataset.inputMode));
  });

  // 手寫畫布按鈕
  container.querySelector('#hw-undo-btn').addEventListener('click', () => pad?.undo());
  container.querySelector('#hw-clear-btn').addEventListener('click', () => {
    pad?.clear();
    hwStatus.textContent = '已清除畫布';
  });
  container.querySelector('#hw-save-png-btn').addEventListener('click', () => {
    if (!pad || pad.isEmpty()) {
      showToast('畫布目前是空的，請先書寫再下載草圖', true);
      return;
    }
    pad.downloadPng(`idea-sketch-${Date.now()}.png`);
  });

  const ocrBtn = container.querySelector('#hw-ocr-btn');
  ocrBtn.addEventListener('click', async () => {
    if (!pad || pad.isEmpty()) {
      showToast('請先在畫布上書寫內容再辨識', true);
      return;
    }
    ocrBtn.disabled = true;
    try {
      const flat = pad.exportFlatCanvas();
      const text = await recognizeCanvasTraditionalChinese(flat, (msg) => {
        hwStatus.textContent = msg;
      });
      if (!text) {
        hwStatus.textContent = '未能辨識出文字，建議字體寫大一些、筆畫拉開再試一次';
        showToast('辨識不到清晰文字，可微調筆畫重試或直接於文字框補充', true);
      } else {
        rawInput.value = rawInput.value.trim() ? `${rawInput.value.trim()}\n${text}` : text;
        updateCounter();
        hwStatus.textContent = `已完成辨識並填入下方文字框（共 ${text.length} 字），可直接微調後送出`;
        showToast('手寫文字已填入內容欄，請確認微調後送出');
        rawInput.focus();
      }
    } catch (err) {
      hwStatus.textContent = `辨識失敗：${err.message}`;
      showToast(`手寫辨識失敗：${err.message}`, true);
    } finally {
      ocrBtn.disabled = false;
    }
  });

  // 檔案上傳解析（PDF / DOCX / TXT / MD）
  async function handleFile(file) {
    if (!file) return;
    lastUploadedFile = file;
    lastUploadedFileName = file.name;
    fileMeta.hidden = false;
    fileMeta.classList.remove('is-warn');
    fileMeta.textContent = `處理中：${file.name}...`;

    try {
      const result = await parseUploadedFile(file, (msg) => {
        fileMeta.textContent = `${file.name} — ${msg}`;
      });

      if (result.scanned) {
        fileMeta.classList.add('is-warn');
        fileMeta.innerHTML = `
          <span>${escapeHtml(result.note)}</span>
          <button type="button" class="btn btn-primary" id="scanned-pdf-ocr-btn" style="min-height:36px;padding:6px 12px;font-size:13px;">純前端 OCR 辨識前 3 頁</button>
        `;
        fileMeta.querySelector('#scanned-pdf-ocr-btn').addEventListener('click', async (ev) => {
          const btn = ev.currentTarget;
          btn.disabled = true;
          try {
            const text = await ocrScannedPdf(lastUploadedFile, (msg) => {
              btn.textContent = msg;
            });
            if (!text) {
              showToast('掃描檔未辨識到清楚文字', true);
            } else {
              rawInput.value = `[來源檔案：${file.name}]\n${text}`;
              updateCounter();
              fileMeta.classList.remove('is-warn');
              fileMeta.textContent = `已完成掃描 PDF OCR 辨識（${text.length} 字）`;
              showToast('掃描 PDF 文字已擷取至內容欄');
            }
          } catch (err) {
            showToast(`PDF OCR 失敗：${err.message}`, true);
          } finally {
            btn.disabled = false;
          }
        });
        return;
      }

      const prefix = `[來源檔案：${file.name}]\n`;
      rawInput.value = rawInput.value.trim() ? `${rawInput.value.trim()}\n\n${prefix}${result.text}` : `${prefix}${result.text}`;
      updateCounter();
      fileMeta.textContent = `${file.name} — ${result.note}`;
      showToast(`已擷取 ${file.name} 內容，可於下方檢視微調後送出`);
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
    if (fileInput.files?.[0]) handleFile(fileInput.files[0]);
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
    if (e.dataTransfer?.files?.[0]) handleFile(e.dataTransfer.files[0]);
  });

  // 語音輸入（漸進增強）
  const voiceBtn = container.querySelector('#voice-btn');
  if (voiceBtn && SpeechRec) {
    voiceBtn.addEventListener('click', () => {
      if (isListening && recognition) {
        recognition.stop();
        return;
      }
      recognition = new SpeechRec();
      recognition.lang = 'zh-TW';
      recognition.interimResults = false;
      recognition.onstart = () => {
        isListening = true;
        voiceBtn.setAttribute('aria-pressed', 'true');
        voiceBtn.querySelector('span').textContent = '聆聽中...';
      };
      recognition.onresult = (event) => {
        const transcript = event.results[0]?.[0]?.transcript || '';
        if (transcript) {
          rawInput.value = rawInput.value.trim() ? `${rawInput.value.trim()} ${transcript}` : transcript;
          updateCounter();
        }
      };
      recognition.onerror = () => showToast('語音輸入中斷或未授予麥克風權限', true);
      recognition.onend = () => {
        isListening = false;
        voiceBtn.setAttribute('aria-pressed', 'false');
        voiceBtn.querySelector('span').textContent = '語音輸入';
      };
      recognition.start();
    });
  }

  // 場合快捷點選
  container.querySelectorAll('#occasion-chips .chip-btn').forEach((chip) => {
    chip.addEventListener('click', () => {
      const label = chip.dataset.occasionLabel;
      if (selectedOccasion === label) {
        selectedOccasion = '';
        chip.classList.remove('is-selected');
        occasionCustom.value = '';
      } else {
        selectedOccasion = label;
        container.querySelectorAll('#occasion-chips .chip-btn').forEach((c) => c.classList.remove('is-selected'));
        chip.classList.add('is-selected');
        occasionCustom.value = label;
      }
    });
  });

  rawInput.addEventListener('input', updateCounter);

  // 送出表單（支援超長檔案自動分段）
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const rawText = rawInput.value.trim();
    if (!rawText) {
      showToast('請先輸入點子內容（或完成手寫辨識／檔案解析）', true);
      rawInput.focus();
      return;
    }

    const contributor = form.contributor.value.trim() || '匿名';
    const occasionHint = form.occasion_hint.value.trim();
    const chunks = splitLongText(rawText, MAX_RAW_CHARS, lastUploadedFileName);

    submitBtn.disabled = true;
    submitBtn.textContent = chunks.length > 1 ? `分段寫入中（共 ${chunks.length} 筆）...` : '寫入中...';

    try {
      const ids = [];
      for (const chunk of chunks) {
        const res = await api.captureIdea({
          raw_text: chunk,
          contributor,
          occasion_hint: occasionHint,
          source_channel: 'web',
        });
        ids.push(res.raw_id);
      }

      rawInput.value = '';
      lastUploadedFile = null;
      lastUploadedFileName = '';
      fileMeta.hidden = true;
      pad?.clear();
      updateCounter();
      renderRecent();
      onCaptured?.();

      const modeText = api.isLive ? '已寫入 Google Sheet 收件箱' : '已暫存於體驗模式本機清單';
      showToast(`${modeText}（${ids.join(', ')}）`);
    } catch (err) {
      showToast(`送出失敗：${err.message}`, true);
    } finally {
      submitBtn.disabled = false;
      submitBtn.textContent = '送出鬼點子';
    }
  });

  renderRecent();
  return {
    refresh: renderRecent,
    setInbox(items) {
      remoteInbox = Array.isArray(items) ? items : null;
      renderRecent();
    },
  };
}
