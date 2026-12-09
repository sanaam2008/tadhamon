// لقطات تصاميم الطباعة العشرة + فحص الاتجاه الافتراضي
// الاستخدام: node tools/shot-pt.mjs <مجلد الإخراج>
import { createRequire } from 'node:module';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'), DIR = path.join(ROOT, 'dist/erp');
const OUT = process.argv[2] || path.join(ROOT, 'test-output'); fs.mkdirSync(OUT, { recursive: true });
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.png': 'image/png' };
const srv = http.createServer((q, s) => { let p = decodeURIComponent(q.url.split('?')[0]); if (p.endsWith('/')) p += 'index.html'; const f = path.join(DIR, p); if (!f.startsWith(DIR) || !fs.existsSync(f)) { s.writeHead(404); return s.end(); } s.writeHead(200, { 'Content-Type': TYPES[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(s); }).listen(0);
const URL0 = `http://127.0.0.1:${srv.address().port}/`;
const b = await chromium.launch();
const login = async ctx => {
  await ctx.addInitScript(() => { try { localStorage.setItem('t-cloud-off', '1'); } catch (e) { } });
  const p = await ctx.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.message)); p.on('console', m => m.type() === 'error' && errs.push(m.text()));
  await p.goto(URL0); await p.waitForSelector('#l-demo'); await p.click('#l-demo'); await p.waitForSelector('#l-go', { timeout: 30000 });
  await p.fill('#l-pin', '1234'); await p.click('#l-go'); await p.waitForSelector('#page-title'); return { p, errs };
};
{ // سطح المكتب: كل تصميم بالحجم الكامل
  const ctx = await b.newContext({ viewport: { width: 1100, height: 1300 }, deviceScaleFactor: 2 });
  const { p, errs } = await login(ctx);
  await p.evaluate(() => { location.hash = '#/print-themes'; }); await p.waitForSelector('.pt-card'); await p.waitForTimeout(500);
  await p.screenshot({ path: path.join(OUT, 'pt-gallery-d.png') });
  for (let n = +process.argv[4] || 1; n <= (+process.argv[3] || 20); n++) {
    await p.click(`.pt-thumb[data-n="${n}"]`); await p.waitForSelector('.viewer .paper');
    const land = await p.evaluate(() => document.querySelector('.viewer .paper').classList.contains('landscape'));
    await (await p.$('.viewer .paper')).screenshot({ path: path.join(OUT, `pt-${String(n).padStart(2, '0')}.png`) });
    console.log('theme', n, 'landscape', land);
    await p.click('.viewer [data-a="close"]');
  }
  // فاتورة حقيقية من الديمو + تقرير: الاتجاه الافتراضي
  const ori = await p.evaluate(() => { const d = S.docs.find(x => x.type === 'inv' && x.no); const ov = showOutput('t', docPaper(d)); const r = { inv: $('.paper', ov).classList.contains('landscape'), cls: $('.paper', ov).className }; ov.remove(); return r; });
  console.log('invoice', JSON.stringify(ori));
  console.log('errors', errs); await ctx.close();
}
{ const ctx = await b.newContext({ viewport: { width: 390, height: 844 } }); const { p, errs } = await login(ctx);
  await p.evaluate(() => { location.hash = '#/print-themes'; }); await p.waitForSelector('.pt-card'); await p.waitForTimeout(500);
  console.log('m overflow', await p.evaluate(() => document.documentElement.scrollWidth - window.innerWidth));
  await p.screenshot({ path: path.join(OUT, 'pt-gallery-m.png') }); console.log('m errors', errs); await ctx.close(); }
await b.close(); srv.close();
