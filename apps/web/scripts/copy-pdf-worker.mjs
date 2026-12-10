// Copies the PDF.js worker into /public so it is served as a plain static file.
// (Importing it through `new URL(..., import.meta.url)` makes Next 14's minifier treat
// the ES-module worker as a script and fail the production build.)
import { copyFileSync, existsSync, mkdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const pkgDir = dirname(require.resolve('pdfjs-dist/package.json'));
const src = join(pkgDir, 'build', 'pdf.worker.min.mjs');
if (!existsSync(src)) {
  console.error('pdf.worker.min.mjs not found in pdfjs-dist; run the package install first.');
  process.exit(1);
}
mkdirSync(join(root, 'public'), { recursive: true });
copyFileSync(src, join(root, 'public', 'pdf.worker.min.mjs'));
console.log('Copied pdf.worker.min.mjs to public/');
