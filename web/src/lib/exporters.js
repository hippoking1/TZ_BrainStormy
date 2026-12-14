function triggerBlobDownload(blob, filename) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function safeFilename(name, fallback = 'event-plan') {
  const cleaned = String(name || fallback)
    .replace(/[\\/:*?"<>|]/g, '_')
    .trim();
  return cleaned || fallback;
}

export function ensureUtf8Bom(csvText) {
  const str = String(csvText || '');
  return str.startsWith('\uFEFF') ? str : `\uFEFF${str}`;
}

export function downloadPlanMarkdown(plan) {
  const blob = new Blob([plan.markdown_doc || ''], { type: 'text/markdown;charset=utf-8' });
  triggerBlobDownload(blob, `${safeFilename(plan.event_name || plan.plan_id)}.md`);
}

export function downloadPlanCsv(plan) {
  const csvWithBom = ensureUtf8Bom(plan.schedule_csv || '');
  const blob = new Blob([csvWithBom], { type: 'text/csv;charset=utf-8' });
  triggerBlobDownload(blob, `${safeFilename(plan.event_name || plan.plan_id)}-流程表.csv`);
}

/**
 * 純前端將 Markdown 活動企劃轉成可編輯 Word (.docx) 檔案（含標題、清單與流程表格）
 */
export async function downloadPlanDocx(plan) {
  const { Document, Packer, Paragraph, HeadingLevel, Table, TableRow, TableCell, WidthType, TextRun } = await import(
    'docx'
  );

  const lines = String(plan.markdown_doc || '').split(/\r?\n/);
  const children = [];

  const flushTable = (tableLines) => {
    const parsedRows = tableLines
      .map((line) =>
        line
          .trim()
          .replace(/^\|/, '')
          .replace(/\|$/, '')
          .split('|')
          .map((c) => c.trim())
      )
      .filter((cells, idx) => !(idx === 1 && cells.every((c) => /^:?-+:?$/.test(c))));

    if (parsedRows.length === 0) return;

    const table = new Table({
      width: { size: 100, type: WidthType.PERCENTAGE },
      rows: parsedRows.map(
        (cells, rowIdx) =>
          new TableRow({
            tableHeader: rowIdx === 0,
            children: cells.map(
              (cellText) =>
                new TableCell({
                  children: [
                    new Paragraph({
                      children: [
                        new TextRun({
                          text: cellText.replace(/`/g, ''),
                          bold: rowIdx === 0,
                          size: 20,
                        }),
                      ],
                    }),
                  ],
                })
            ),
          })
      ),
    });
    children.push(table);
    children.push(new Paragraph({ text: '' }));
  };

  let i = 0;
  while (i < lines.length) {
    const line = lines[i];
    if (line.trim().startsWith('|') && line.trim().endsWith('|')) {
      const tableLines = [];
      while (i < lines.length && lines[i].trim().startsWith('|')) {
        tableLines.push(lines[i]);
        i++;
      }
      flushTable(tableLines);
      continue;
    }

    if (line.startsWith('# ')) {
      children.push(new Paragraph({ text: line.slice(2).trim(), heading: HeadingLevel.HEADING_1 }));
    } else if (line.startsWith('## ')) {
      children.push(new Paragraph({ text: line.slice(3).trim(), heading: HeadingLevel.HEADING_2 }));
    } else if (line.startsWith('### ')) {
      children.push(new Paragraph({ text: line.slice(4).trim(), heading: HeadingLevel.HEADING_3 }));
    } else if (/^- \[ \] /.test(line)) {
      children.push(new Paragraph({ text: `☐ ${line.slice(6).trim()}` }));
    } else if (/^- /.test(line)) {
      children.push(new Paragraph({ text: line.slice(2).trim(), bullet: { level: 0 } }));
    } else if (line.trim()) {
      children.push(new Paragraph({ text: line.replace(/`/g, '').trim() }));
    }
    i++;
  }

  const doc = new Document({
    sections: [{ children }],
  });

  const blob = await Packer.toBlob(doc);
  triggerBlobDownload(blob, `${safeFilename(plan.event_name || plan.plan_id)}.docx`);
}
