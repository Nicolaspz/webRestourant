const { test } = require('node:test');
const assert = require('node:assert/strict');
const { spawnSync } = require('node:child_process');
const path = require('node:path');

test('the shipped legacy renderer opens a receipt without native Promise.withResolvers', () => {
  const script = `
    import assert from 'node:assert/strict';
    import { jsPDF } from 'jspdf';
    // Simulate the missing browser API shown by the POS, before loading PDF.js.
    delete Promise.withResolvers;
    assert.equal(Promise.withResolvers, undefined);
    const pdfjs = await import('./public/pdfjs/pdf.legacy.min.mjs');
    assert.equal(typeof Promise.withResolvers, 'function');
    pdfjs.GlobalWorkerOptions.workerSrc = new URL('./public/pdfjs/pdf.worker.legacy.min.mjs', import.meta.url).href;
    const receipt = new jsPDF({ unit: 'mm', format: [80, 120] });
    receipt.text('Consumo da Mesa 2', 5, 12);
    const task = pdfjs.getDocument({ data: new Uint8Array(receipt.output('arraybuffer')) });
    try {
      const pdf = await task.promise;
      assert.equal(pdf.numPages, 1);
      const page = await pdf.getPage(1);
      const content = await page.getTextContent();
      assert.ok(content.items.some(item => item.str.includes('Consumo da Mesa 2')));
    } finally { await task.destroy(); }
  `;
  const result = spawnSync(process.execPath, ['--input-type=module', '-e', script], {
    cwd: path.join(__dirname, '..'), encoding: 'utf8', timeout: 30000,
  });
  assert.equal(result.status, 0, result.stderr || result.stdout || String(result.error));
});
