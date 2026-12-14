import { recognizeCanvasTraditionalChinese } from './handwriting.js';

export const MAX_RAW_CHARS = 9500;

/**
 * 將超長文章依段落切分為符合 raw_inbox 單筆上限的多段文字
 */
export function splitLongText(text, maxChars = MAX_RAW_CHARS, sourceLabel = '') {
  const clean = String(text || '').trim();
  if (!clean) return [];
  if (clean.length <= maxChars) return [clean];

  const paragraphs = clean.split(/\n+/);
  const chunks = [];
  let buffer = '';

  for (const para of paragraphs) {
    if (para.length > maxChars) {
      if (buffer) {
        chunks.push(buffer.trim());
        buffer = '';
      }
      for (let i = 0; i < para.length; i += maxChars) {
        chunks.push(para.slice(i, i + maxChars));
      }
      continue;
    }

    const next = buffer ? `${buffer}\n${para}` : para;
    if (next.length > maxChars) {
      chunks.push(buffer.trim());
      buffer = para;
    } else {
      buffer = next;
    }
  }
  if (buffer.trim()) chunks.push(buffer.trim());

  if (chunks.length === 1) return chunks;
  return chunks.map((chunk, idx) => {
    const header = sourceLabel ? `[檔案分段 ${idx + 1}/${chunks.length}：${sourceLabel}]\n` : `[分段 ${idx + 1}/${chunks.length}]\n`;
    return `${header}${chunk}`;
  });
}

async function parsePdfFile(file, onProgress) {
  onProgress?.('載入 PDF 解析引擎...');
  const pdfjs = await import('pdfjs-dist');
  const workerUrl = (await import('pdfjs-dist/build/pdf.worker.min.mjs?url')).default;
  pdfjs.GlobalWorkerOptions.workerSrc = workerUrl;

  const buffer = await file.arrayBuffer();
  const pdf = await pdfjs.getDocument({ data: buffer }).promise;
  const pageTexts = [];

  for (let p = 1; p <= pdf.numPages; p++) {
    onProgress?.(`讀取 PDF 第 ${p} / ${pdf.numPages} 頁...`);
    const page = await pdf.getPage(p);
    const content = await page.getTextContent();
    const text = content.items
      .map((item) => ('str' in item ? item.str : ''))
      .join(' ')
      .replace(/\s+/g, ' ')
      .trim();
    if (text) pageTexts.push(text);
  }

  const combined = pageTexts.join('\n\n').trim();
  if (combined.length > 0) {
    return {
      text: combined,
      pages: pdf.numPages,
      scanned: false,
      note: `已擷取 PDF 共 ${pdf.numPages} 頁文字（${combined.length} 字）`,
    };
  }

  return {
    text: '',
    pages: pdf.numPages,
    scanned: true,
    note: `此 PDF（${pdf.numPages} 頁）不含可選取文字層（推測為掃描圖片檔），可點下方按鈕執行純前端 OCR 辨識前 3 頁。`,
  };
}

export async function ocrScannedPdf(file, onProgress, maxPages = 3) {
  const pdfjs = await import('pdfjs-dist');
  const workerUrl = (await import('pdfjs-dist/build/pdf.worker.min.mjs?url')).default;
  pdfjs.GlobalWorkerOptions.workerSrc = workerUrl;

  const buffer = await file.arrayBuffer();
  const pdf = await pdfjs.getDocument({ data: buffer }).promise;
  const limit = Math.min(pdf.numPages, maxPages);
  const results = [];

  for (let p = 1; p <= limit; p++) {
    onProgress?.(`轉繪 PDF 第 ${p}/${limit} 頁供 OCR 辨識...`);
    const page = await pdf.getPage(p);
    const viewport = page.getViewport({ scale: 1.8 });
    const canvas = document.createElement('canvas');
    canvas.width = viewport.width;
    canvas.height = viewport.height;
    await page.render({ canvasContext: canvas.getContext('2d'), viewport }).promise;
    const text = await recognizeCanvasTraditionalChinese(canvas, (msg) =>
      onProgress?.(`第 ${p}/${limit} 頁：${msg}`)
    );
    if (text) results.push(`【第 ${p} 頁】\n${text}`);
  }

  return results.join('\n\n').trim();
}

async function parseDocxFile(file, onProgress) {
  onProgress?.('載入 Word (.docx) 解析引擎...');
  const mammothModule = await import('mammoth');
  const mammoth = mammothModule.default ?? mammothModule;
  const buffer = await file.arrayBuffer();
  const result = await mammoth.extractRawText({ arrayBuffer: buffer });
  const text = (result.value || '').replace(/\n{3,}/g, '\n\n').trim();
  return {
    text,
    scanned: false,
    note: `已從 Word 檔抽取文字（${text.length} 字）`,
  };
}

export async function parseUploadedFile(file, onProgress) {
  const name = file.name || '';
  const ext = name.split('.').pop()?.toLowerCase() || '';

  if (ext === 'pdf') {
    return parsePdfFile(file, onProgress);
  }
  if (ext === 'docx') {
    return parseDocxFile(file, onProgress);
  }
  if (ext === 'doc') {
    throw new Error('舊版二進位 .doc 格式無法在純靜態瀏覽器解析，請先於 Word 或 Google 文件另存為 .docx 或 .pdf 後再上傳。');
  }
  if (ext === 'txt' || ext === 'md' || file.type.startsWith('text/')) {
    const text = (await file.text()).trim();
    return {
      text,
      scanned: false,
      note: `已讀取文字檔（${text.length} 字）`,
    };
  }

  throw new Error(`不支援的檔案格式（.${ext || '未知'}），目前支援 PDF、Word (.docx)、TXT 與 Markdown (.md)。`);
}
