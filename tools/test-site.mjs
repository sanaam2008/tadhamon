// اختبار الموقع: قواعد الحاسبة + أخطاء الـconsole مع CSP الفعلية + الجوال + لقطات
import { createRequire } from 'node:module';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DIR = path.join(ROOT, 'dist/site'), OUT = path.join(ROOT, 'test-output'); fs.mkdirSync(OUT, { recursive: true });
const results = []; const ok = (n, p, i = '') => { results.push({ n, p, i }); console.log((p ? '✔' : '✖') + ' ' + n + (i ? ' — ' + i : '')); };

// 2) المتصفح مع رؤوس CSP الفعلية من _headers
const hdr = fs.readFileSync(path.join(DIR, '_headers'), 'utf8').split('\n').filter(l => /^\s+[\w-]+:/.test(l) && !/Cache-Control/.test(l)).map(l => l.trim().split(/:\s(.+)/));
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.jpg': 'image/jpeg', '.png': 'image/png' };
const srv = http.createServer((q, s) => { let p = decodeURIComponent(q.url.split('?')[0]); if (p.endsWith('/')) p += 'index.html'; const f = path.join(DIR, p); if (!f.startsWith(DIR) || !fs.existsSync(f)) { s.writeHead(404); return s.end(); } const h = { 'Content-Type': TYPES[path.extname(f)] || 'application/octet-stream' }; if (f.endsWith('.html')) for (const [k, v] of hdr) h[k] = v; s.writeHead(200, h); fs.createReadStream(f).pipe(s); }).listen(0);
const URL0 = `http://127.0.0.1:${srv.address().port}/`;
const browser = await chromium.launch();
const errors = [], failed404 = [];
async function open(opts, hash = '') {
  const c = await browser.newContext(opts); const p = await c.newPage();
  p.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  p.on('pageerror', e => errors.push(e.message));
  p.on('response', r => { if (r.status() >= 400) failed404.push(r.url()); });
  await p.goto(URL0 + hash, { waitUntil: 'networkidle' }); return p;
}
const d = await open({ viewport: { width: 1440, height: 900 } });
await d.waitForTimeout(600);
ok('عنوان الشركة كامل في الترويسة', (await d.textContent('.brand b')) === 'شركة التضامن الأول للمفروشات والأثاث');
ok('عدد الأقسام 9', (await d.$$('.tile')).length === 9);
ok('المنتجات معروضة', (await d.$$('.prow')).length > 10);
const wa = await d.evaluate(() => { document.querySelector('.prow [data-wa]').click(); return [...document.querySelectorAll('#wa-list a')].map(a => a.href); });
ok('زر واتساب برسالة فيها اسم المنتج + 3 أرقام', wa.length === 3 && wa.every(h => h.startsWith('https://wa.me/9665') && decodeURIComponent(h).includes('موكيت')), wa[0]);
await d.keyboard.press('Escape');
await d.screenshot({ path: path.join(OUT, 'site-desktop-hero.png') });
await d.evaluate(() => document.querySelector('#sections').scrollIntoView()); await d.waitForTimeout(1300); await d.screenshot({ path: path.join(OUT, 'site-desktop-sections.png') });
await d.evaluate(() => document.querySelector('#products').scrollIntoView()); await d.waitForTimeout(1300); await d.screenshot({ path: path.join(OUT, 'site-desktop-products.png') });
ok('الحاسبة ملغاة من الموقع', !(await d.$('#calc')) && !(await d.$('a[href="#calc"]')));
await d.evaluate(() => document.querySelector('#open-policy').click()); await d.waitForTimeout(200);
ok('نافذة السياسة', await d.evaluate(() => document.querySelector('#policy').open));
await d.screenshot({ path: path.join(OUT, 'site-desktop-policy.png') });
await d.keyboard.press('Escape');
await d.evaluate(() => document.querySelector('#contact').scrollIntoView()); await d.waitForTimeout(600); await d.screenshot({ path: path.join(OUT, 'site-desktop-footer.png') });
// الجوال
const m = await open({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 });
await m.waitForTimeout(500);
const sw = await m.evaluate(() => document.documentElement.scrollWidth);
ok('الجوال 390: بدون تمرير أفقي', sw <= 390, 'scrollWidth=' + sw);
await m.screenshot({ path: path.join(OUT, 'site-mobile-hero.png') });
const gaps = await m.evaluate(() => { const ts = [...document.querySelectorAll('.tile')]; const L = ts.map(t => t.getBoundingClientRect()); return L.every(r => Math.abs(r.width - L[0].width) < 2); });
ok('الجوال: شبكة الأقسام بدون فراغات', gaps);
await m.evaluate(() => document.querySelector('#sections').scrollIntoView()); await m.waitForTimeout(1300); await m.screenshot({ path: path.join(OUT, 'site-mobile-sections.png') });
await m.tap('#menu'); await m.waitForTimeout(500); await m.screenshot({ path: path.join(OUT, 'site-mobile-menu.png') });
const sw2 = await m.evaluate(() => document.documentElement.scrollWidth); ok('الجوال: بدون تمرير أفقي بعد التفاعل', sw2 <= 390, String(sw2));
// رابط QR لبطاقة العرض: #p-<رقم الصنف>
const q = await open({ viewport: { width: 390, height: 844 }, isMobile: true }, '#p-1003');
await q.waitForTimeout(900);
const qr = await q.evaluate(() => { const el = document.getElementById('p-1003'); if (!el) return null; const r = el.getBoundingClientRect(); return { vis: r.top >= 0 && r.bottom <= innerHeight, hl: el.classList.contains('hl') }; });
ok('رابط بطاقة العرض (QR) يفتح المنتج ويبرزه', !!qr && qr.vis && qr.hl, JSON.stringify(qr));
// تقليل الحركة
const r = await open({ viewport: { width: 1200, height: 800 }, reducedMotion: 'reduce' });
ok('يحترم تقليل الحركة', await r.evaluate(() => getComputedStyle(document.querySelector('.rv')).opacity === '1'));
ok('لا أخطاء console (مع CSP)', errors.length === 0, errors.slice(0, 3).join(' | '));
ok('لا ملفات مفقودة (404)', failed404.length === 0, failed404.join(' '));
const html = fs.readFileSync(path.join(DIR, 'index.html'), 'utf8');
ok('الإنجيلة مكتوبة صح (مو النجيلة)', !/[^إ]النجيلة/.test(html.replace(/الإنجيلة/g, '')));
ok('ما فيه بيانات داخلية أو تكلفة في الموقع', !/cost|تكلفة الشراء|lastCost/.test(fs.readFileSync(path.join(ROOT, 'src/site/config.js'), 'utf8')));
await browser.close(); srv.close();
const f = results.filter(x => !x.p); console.log(`\n${results.length - f.length}/${results.length} نجح`); process.exit(f.length ? 1 : 0);
