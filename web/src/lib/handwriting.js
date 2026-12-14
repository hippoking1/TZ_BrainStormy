/**
 * HTML5 Pointer Events 壓感手寫畫布 ＋ 純瀏覽器端 Tesseract.js 繁體中文 OCR（按需懶載入）
 */
export class HandwritingPad {
  constructor(canvas, { onChange } = {}) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.onChange = onChange;
    this.strokes = [];
    this.currentStroke = null;
    this.isDrawing = false;
    this.penColor = '#1A2B3C';
    this.penWidth = 3.2;

    this.resize = this.resize.bind(this);
    this.onPointerDown = this.onPointerDown.bind(this);
    this.onPointerMove = this.onPointerMove.bind(this);
    this.onPointerUp = this.onPointerUp.bind(this);

    this.resize();
    this.bindEvents();
  }

  bindEvents() {
    this.canvas.addEventListener('pointerdown', this.onPointerDown);
    this.canvas.addEventListener('pointermove', this.onPointerMove);
    this.canvas.addEventListener('pointerup', this.onPointerUp);
    this.canvas.addEventListener('pointercancel', this.onPointerUp);
    window.addEventListener('resize', this.resize);
  }

  destroy() {
    this.canvas.removeEventListener('pointerdown', this.onPointerDown);
    this.canvas.removeEventListener('pointermove', this.onPointerMove);
    this.canvas.removeEventListener('pointerup', this.onPointerUp);
    this.canvas.removeEventListener('pointercancel', this.onPointerUp);
    window.removeEventListener('resize', this.resize);
  }

  resize() {
    const rect = this.canvas.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.canvas.width = Math.round(rect.width * dpr);
    this.canvas.height = Math.round(rect.height * dpr);
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    this.redraw();
  }

  getPoint(event) {
    const rect = this.canvas.getBoundingClientRect();
    const pressure = event.pressure && event.pressure > 0 ? event.pressure : 0.5;
    return {
      x: event.clientX - rect.left,
      y: event.clientY - rect.top,
      w: Math.max(1.8, this.penWidth * (0.65 + pressure * 0.8)),
    };
  }

  onPointerDown(event) {
    if (event.button !== 0 && event.pointerType === 'mouse') return;
    event.preventDefault();
    this.canvas.setPointerCapture(event.pointerId);
    this.isDrawing = true;
    const pt = this.getPoint(event);
    this.currentStroke = { color: this.penColor, points: [pt] };
    this.strokes.push(this.currentStroke);
    this.redraw();
    this.onChange?.(this.strokes.length);
  }

  onPointerMove(event) {
    if (!this.isDrawing || !this.currentStroke) return;
    event.preventDefault();
    const pt = this.getPoint(event);
    const prev = this.currentStroke.points[this.currentStroke.points.length - 1];
    this.currentStroke.points.push(pt);

    this.ctx.beginPath();
    this.ctx.strokeStyle = this.currentStroke.color;
    this.ctx.lineCap = 'round';
    this.ctx.lineJoin = 'round';
    this.ctx.lineWidth = pt.w;
    this.ctx.moveTo(prev.x, prev.y);
    this.ctx.lineTo(pt.x, pt.y);
    this.ctx.stroke();
  }

  onPointerUp() {
    this.isDrawing = false;
    this.currentStroke = null;
  }

  redraw() {
    const rect = this.canvas.getBoundingClientRect();
    this.ctx.clearRect(0, 0, rect.width, rect.height);
    for (const stroke of this.strokes) {
      if (stroke.points.length === 1) {
        const p = stroke.points[0];
        this.ctx.beginPath();
        this.ctx.fillStyle = stroke.color;
        this.ctx.arc(p.x, p.y, p.w / 2, 0, Math.PI * 2);
        this.ctx.fill();
        continue;
      }
      this.ctx.strokeStyle = stroke.color;
      this.ctx.lineCap = 'round';
      this.ctx.lineJoin = 'round';
      for (let i = 1; i < stroke.points.length; i++) {
        const prev = stroke.points[i - 1];
        const curr = stroke.points[i];
        this.ctx.beginPath();
        this.ctx.lineWidth = curr.w;
        this.ctx.moveTo(prev.x, prev.y);
        this.ctx.lineTo(curr.x, curr.y);
        this.ctx.stroke();
      }
    }
  }

  undo() {
    this.strokes.pop();
    this.redraw();
    this.onChange?.(this.strokes.length);
  }

  clear() {
    this.strokes = [];
    this.redraw();
    this.onChange?.(0);
  }

  setPenWidth(width) {
    this.penWidth = width;
  }

  isEmpty() {
    return this.strokes.length === 0;
  }

  /**
   * 輸出白底高對比圖片（供 OCR 辨識或下載草圖）
   */
  exportFlatCanvas() {
    const out = document.createElement('canvas');
    out.width = this.canvas.width;
    out.height = this.canvas.height;
    const octx = out.getContext('2d');
    octx.fillStyle = '#FFFFFF';
    octx.fillRect(0, 0, out.width, out.height);
    octx.drawImage(this.canvas, 0, 0);
    return out;
  }

  downloadPng(filename = 'brainstorm-sketch.png') {
    const flat = this.exportFlatCanvas();
    const link = document.createElement('a');
    link.href = flat.toDataURL('image/png');
    link.download = filename;
    link.click();
  }
}

/**
 * 純瀏覽器端繁體中文 OCR（懶載入 tesseract.js，0 伺服器與 0 API 費）
 */
export async function recognizeCanvasTraditionalChinese(canvasElement, onProgress) {
  onProgress?.('正在載入繁體中文辨識引擎（首次約需數秒）...');
  const { createWorker } = await import('tesseract.js');
  const worker = await createWorker('chi_tra', 1, {
    logger: (msg) => {
      if (msg.status === 'recognizing text') {
        const pct = Math.round((msg.progress || 0) * 100);
        onProgress?.(`辨識手寫文字中... ${pct}%`);
      } else if (msg.status) {
        onProgress?.(`準備模型：${msg.status}`);
      }
    },
  });

  try {
    const { data } = await worker.recognize(canvasElement);
    // 清理中文字之間多餘空格
    const cleaned = (data.text || '')
      .replace(/([\u4e00-\u9fff])\s+([\u4e00-\u9fff])/g, '$1$2')
      .replace(/\n{3,}/g, '\n\n')
      .trim();
    return cleaned;
  } finally {
    await worker.terminate();
  }
}
