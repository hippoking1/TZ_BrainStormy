import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

import { splitLongText } from '../src/lib/file-parser.js';
import { ensureUtf8Bom, safeFilename } from '../src/lib/exporters.js';

describe('Web App 純邏輯單元測試', () => {
  it('splitLongText 正確處理短文與超長文件段落分段', () => {
    assert.deepEqual(splitLongText('簡短點子', 100), ['簡短點子']);

    const para = '這是一段測試文字。'.repeat(15); // 135 chars
    const longText = `${para}\n\n${para}\n\n${para}`;
    const chunks = splitLongText(longText, 200, '企劃草案.docx');
    assert.equal(chunks.length, 3);
    assert.ok(chunks[0].startsWith('[檔案分段 1/3：企劃草案.docx]\n'));
    assert.ok(chunks[2].startsWith('[檔案分段 3/3：企劃草案.docx]\n'));
  });

  it('ensureUtf8Bom 補上 BOM 且不重複添加', () => {
    const csv = '時間段,環節\r\n09:00,報到';
    const withBom = ensureUtf8Bom(csv);
    assert.equal(withBom.charCodeAt(0), 0xfeff);
    assert.equal(ensureUtf8Bom(withBom), withBom);
  });

  it('safeFilename 移除 Windows/macOS 非法檔名字元', () => {
    assert.equal(safeFilename('116年/吉祥月:活動*企劃?.md'), '116年_吉祥月_活動_企劃_.md');
  });
});
