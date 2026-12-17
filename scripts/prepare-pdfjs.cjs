// Keep PDF.js and its worker on the same legacy build for older POS browsers.
const fs = require('node:fs');
const path = require('node:path');
const root = path.dirname(require.resolve('pdfjs-dist/package.json'));
const output = path.join(__dirname, '../public/pdfjs');
fs.mkdirSync(output, { recursive: true });
for (const [source, target] of [
  ['pdf.min.mjs', 'pdf.legacy.min.mjs'],
  ['pdf.worker.min.mjs', 'pdf.worker.legacy.min.mjs'],
]) {
  fs.copyFileSync(path.join(root, 'legacy/build', source), path.join(output, target));
}
console.log('PDF.js legacy and matching worker prepared for POS compatibility.');
