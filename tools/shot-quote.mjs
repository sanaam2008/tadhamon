// فحص عرض السعر: الشروط الاختيارية، المواصفات، الحساب البنكي (ببيانات وهمية)
// الاستخدام: node tools/shot-quote.mjs <مجلد الإخراج>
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
for (const [w, h, tag] of [[1280, 900, 'd'], [390, 844, 'm']]) {
  const ctx = await b.newContext({ viewport: { width: w, height: h } });
  await ctx.addInitScript(() => { try { localStorage.setItem('t-cloud-off', '1'); } catch (e) { } });
  const p = await ctx.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.message)); p.on('console', m => m.type() === 'error' && errs.push(m.text()));
  await p.goto(URL0); await p.waitForSelector('#l-demo'); await p.click('#l-demo'); await p.waitForSelector('#l-go', { timeout: 30000 });
  await p.fill('#l-pin', '1234'); await p.click('#l-go'); await p.waitForSelector('#page-title');
  await p.evaluate(() => { Object.assign(S.settings, { bankName: 'بنك تجريبي', bankAcc: '0000000000000000', bankIban: 'SA0000000000000000000000' }); location.hash = '#/doc/quote/new'; });
  await p.waitForSelector('#qx .qx-t');
  // سطرين
  if (!(await p.$('#lines .l-code'))) await p.click('#add-line');
  await p.evaluate(() => { const its = S.items.filter(i => i.active !== false && isStock(i)).slice(0, 2); const ln = document.querySelector('#lines .l-code'); ln.value = its[0].code; ln.dispatchEvent(new Event('change', { bubbles: true })); });
  await p.waitForTimeout(300);
  await p.check('.qx-t[value="instIn"]'); await p.check('.qx-t[value="feltFree"]');
  const clash = await p.evaluate(() => document.querySelector('.qx-t[value="noInst"]').checked);
  await p.fill('.qx-extra', 'الدفع 50% مقدماً\nالتوريد خلال أسبوع');
  await p.check('.qx-sp'); await p.waitForSelector('.qx-s');
  await p.fill('.qx-s[data-k="origin"]', 'تركي'); await p.fill('.qx-s[data-k="pile"]', '12 مم'); await p.fill('.qx-s[data-k="weight"]', '2.1 كجم');
  await p.screenshot({ path: path.join(OUT, `q-edit-${tag}.png`), fullPage: true });
  await p.click('#prev'); await p.waitForSelector('.viewer .paper');
  const chk = await p.evaluate(() => { const P = document.querySelector('.viewer .paper'); return { land: P.classList.contains('landscape'), bank: !!P.querySelector('.qx-bank svg'), spec: !!P.querySelector('.qx-sec'), terms: [...P.querySelectorAll('.terms li')].map(x => x.textContent), itemSpec: (S.items.find(i => i.spec) || {}).spec }; });
  console.log(tag, 'noInst after instIn:', clash, JSON.stringify(chk));
  if (tag === 'd') await (await p.$('.viewer .paper')).screenshot({ path: path.join(OUT, 'q-paper.png') });
  console.log(tag, 'overflow', await p.evaluate(() => document.documentElement.scrollWidth - window.innerWidth), 'errors', errs);
  await ctx.close();
}
await b.close(); srv.close();
