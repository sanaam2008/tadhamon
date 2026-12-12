// اختبارات الالتزامات النظامية: التأمينات الاجتماعية في المسير، ملف رواتب البنك، الفوترة الإلكترونية (XML + سلسلة التجزئة)
import { createRequire } from 'node:module';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DIR = path.join(ROOT, 'dist/erp'), OUT = process.argv[2] || path.join(ROOT, 'test-output'); fs.mkdirSync(OUT, { recursive: true });
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.png': 'image/png' };
const srv = http.createServer((q, s) => { let p = decodeURIComponent(q.url.split('?')[0]); if (p.endsWith('/')) p += 'index.html'; const f = path.join(DIR, p); if (!f.startsWith(DIR) || !fs.existsSync(f)) { s.writeHead(404); return s.end(); } s.writeHead(200, { 'Content-Type': TYPES[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(s); }).listen(0);
const URL0 = `http://127.0.0.1:${srv.address().port}/`;
const results = []; const ok = (name, pass, info = '') => { results.push({ name, pass, info }); console.log((pass ? '✔' : '✖') + ' ' + name + (info ? ' — ' + info : '')); };
const b = await chromium.launch();
const login = async (ctx, idx = 0) => {
  await ctx.addInitScript(() => { try { if (!sessionStorage.getItem('t-test-init')) { localStorage.setItem('t-cloud-off', '1'); sessionStorage.setItem('t-test-init', '1'); } } catch (e) { } });
  const p = await ctx.newPage(), errs = []; p.on('pageerror', e => errs.push(e.message)); p.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
  await p.goto(URL0); await p.click('#l-demo'); await p.waitForSelector('#l-go', { timeout: 30000 });
  await p.selectOption('#l-user', { index: idx }); await p.fill('#l-pin', '1234'); await p.click('#l-go'); await p.waitForSelector('#page-title'); return { p, errs };
};
const ctx = await b.newContext({ viewport: { width: 1366, height: 900 } });
const { p, errs } = await login(ctx);
const nav = async h => { await p.evaluate(h => { location.hash = h; }, h); await p.waitForTimeout(300); };
const balanced = () => p.evaluate(() => { let d = 0, c = 0; for (const j of S.journals) for (const l of j.lines) { d += l.dr; c += l.cr; } return Math.abs(d - c) < 0.05; });


// 1) احتساب التأمينات
const g = await p.evaluate(() => ({
  sa: gosiCalc({ salary: 5000, housing: 1250, saudi: true }, '2026-12'),
  sn: gosiCalc({ salary: 5000, housing: 1250, saudi: true, gosiNew: true }, '2026-12'),
  sn25: gosiCalc({ salary: 5000, housing: 1250, saudi: true, gosiNew: true }, '2025-03'),
  ns: gosiCalc({ salary: 3000, housing: 750, transport: 300 }, '2026-12'),
  cap: gosiCalc({ salary: 60000, housing: 0, saudi: true }, '2026-12'),
}));
ok('1. سعودي: موظف 9.75% ومنشأة 11.75% من الأساسي+السكن', g.sa.base === 6250 && g.sa.emp === 609.38 && g.sa.er === 734.38, JSON.stringify(g.sa));
ok('2. مشترك جديد: المعاشات تزيد 0.5% كل يوليو', g.sn.emp === 671.88 && g.sn25.emp === 609.38, JSON.stringify([g.sn, g.sn25]));
ok('3. غير سعودي: 2% أخطار على المنشأة فقط', g.ns.emp === 0 && g.ns.er === 75, JSON.stringify(g.ns));
ok('4. الحد الأعلى للأجر الخاضع 45,000', g.cap.base === 45000, JSON.stringify(g.cap));

// 2) المسير: الخصم والقيد المتوازن
const pr = await p.evaluate(() => {
  const e = S.employees.find(x => x.active !== false); e.saudi = true; e.iban = 'SA0380000000608010167519'; e.idNo = '1012345678';
  const m = '2031-01', pv = payrollPreview(m).find(l => l.empId === e.id);
  const r = runPayroll(m); const js = S.journals.filter(j => r.jeIds.includes(j.id));
  const bal = js.every(j => Math.abs(sum(j.lines, 'dr') - sum(j.lines, 'cr')) < 0.01);
  const gp = js.flatMap(j => j.lines).filter(l => l.acc === L('gosiPay')).reduce((a, l) => a + num(l.cr), 0);
  const w = wpsFile(r); return { pv, bal, gp: r2(gp), exp: r2(sum(r.lines, l => num(l.gosiEmp) + num(l.gosiEr))), csv: w.csv.split('\r\n').length, miss: w.miss.length, hasIban: w.csv.includes('SA0380000000608010167519'), n: r.lines.length };
});
ok('5. المسير يخصم حصة الموظف من الصافي', pr.pv.gosiEmp > 0 && Math.abs(pr.pv.net - (pr.pv.gross - pr.pv.absenceDed + pr.pv.ot + pr.pv.comm - pr.pv.loanDed - pr.pv.gosiEmp)) < 0.01, JSON.stringify(pr.pv));
ok('6. قيد المسير متوازن ويثبت التأمينات المستحقة', pr.bal && pr.gp === pr.exp && pr.gp > 0, pr.gp + ' / ' + pr.exp);
ok('7. ملف البنك: سطر لكل موظف مع الآيبان، وينبّه للناقص', pr.csv === pr.n + 1 && pr.hasIban && pr.miss === pr.n - 1, JSON.stringify({ csv: pr.csv, n: pr.n, miss: pr.miss }));
ok('8. الدفاتر متوازنة', await balanced());
await nav('#/gosi'); ok('9. شاشة التأمينات تفتح', (await p.textContent('#view')).includes('حصة المنشأة'));

// 3) الفوترة الإلكترونية
const z = await p.evaluate(async () => {
  const d = docsOf('inv', x => x.status === 'posted')[0]; const ch = await zatcaChain(d.branch); const r = ch.find(x => x.d.id === d.id);
  const xml = new DOMParser().parseFromString(r.xml, 'application/xml'); const err = xml.getElementsByTagName('parsererror').length;
  const get = t => xml.getElementsByTagNameNS('*', t)[0]?.textContent;
  const lines = [...xml.getElementsByTagNameNS('*', 'InvoiceLine')].map(l => +l.getElementsByTagNameNS('*', 'LineExtensionAmount')[0].textContent);
  const linked = ch.every((x, i) => i === 0 ? x.pih === ZATCA_PIH0 : x.pih === ch[i - 1].hash);
  const ch2 = await zatcaChain(d.branch); const stable = ch2.map(x => x.hash).join() === ch.map(x => x.hash).join();
  const t = docTotals(d);
  return { err, id: get('ID') === d.no, uuid: !!d.zuuid, net: +get('TaxExclusiveAmount'), tnet: t.net, tot: +get('TaxInclusiveAmount'), ttot: t.total, lsum: Math.round(lines.reduce((a, b) => a + b, 0) * 100) / 100, linked, stable, n: ch.length };
});
ok('10. XML صالح ويحمل رقم الفاتورة وUUID', !z.err && z.id && z.uuid, JSON.stringify(z));
ok('11. المبالغ تطابق الفاتورة ومجموع البنود يساوي الصافي', z.net === z.tnet && z.tot === z.ttot && z.lsum === z.tnet, JSON.stringify(z));
ok('12. سلسلة التجزئة مترابطة وثابتة (لا تتغير بإعادة التوليد)', z.linked && z.stable && z.n > 1, 'عدد ' + z.n);
await nav('#/zatca'); await p.waitForTimeout(500); ok('13. شاشة الفوترة الإلكترونية تعرض الجاهزية والسلسلة', (await p.textContent('#view')).includes('قائمة الجاهزية'));
await p.setViewportSize({ width: 390, height: 844 }); await nav('#/gosi'); await p.waitForTimeout(300);
ok('14. الجوال: بدون تمرير أفقي للصفحة', await p.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1));
await p.screenshot({ path: path.join(OUT, 'gosi-mobile.png') });
ok('15. لا أخطاء JavaScript', !errs.length, errs.slice(0, 5).join(' | '));
await b.close(); srv.close();
const fail = results.filter(r => !r.pass).length;
console.log(`\n${results.length - fail}/${results.length} نجح`);
process.exit(fail ? 1 : 0);
