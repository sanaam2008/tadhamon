// لقطات سريعة لصفحات ذكاء الأعمال (سطح المكتب والجوال) — للمراجعة البصرية
// الاستخدام: node tools/shot-bi.mjs <مجلد الإخراج>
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
for (const [w, h, tag] of [[1366, 900, 'd'], [390, 844, 'm']]) {
  const ctx = await b.newContext({ viewport: { width: w, height: h } });
  await ctx.addInitScript(() => { try { localStorage.setItem('t-cloud-off', '1'); } catch (e) { } });
  const p = await ctx.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.message)); p.on('console', m => m.type() === 'error' && errs.push(m.text()));
  await p.goto(URL0); await p.waitForSelector('#l-demo'); await p.click('#l-demo'); await p.waitForSelector('#l-go', { timeout: 30000 });
  await p.fill('#l-pin', '1234'); await p.click('#l-go'); await p.waitForSelector('#page-title');
  for (const pg of ['sales', 'inv', 'fin', 'cust', 'promo']) {
    await p.evaluate(x => { location.hash = x === 'sales' ? '#/analytics?p=y12' : '#/bi?pg=' + x + '&p=y12'; }, pg); await p.waitForTimeout(800);
    const ov = await p.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    await p.screenshot({ path: path.join(OUT, `bi-${pg}-${tag}.png`), fullPage: true });
    console.log(tag, pg, 'overflow', ov);
  }
  console.log(tag, 'errors', errs);
  await ctx.close();
}
await b.close(); srv.close();
