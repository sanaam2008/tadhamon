// اختبار شامل للنظام: كل الصفحات والتقارير والنماذج + الدورات + التوازن + PDF/Excel + الجوال
import { createRequire } from 'node:module';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DIR = path.join(ROOT, 'dist/erp');
const OUT = path.join(ROOT, 'test-output'); fs.mkdirSync(OUT, { recursive: true });
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.png': 'image/png' };
const srv = http.createServer((q, s) => { let p = decodeURIComponent(q.url.split('?')[0]); if (p.endsWith('/')) p += 'index.html'; const f = path.join(DIR, p); if (!f.startsWith(DIR) || !fs.existsSync(f)) { s.writeHead(404); return s.end(); } s.writeHead(200, { 'Content-Type': TYPES[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(s); }).listen(0);
const URL0 = `http://127.0.0.1:${srv.address().port}/`;
const results = []; const ok = (name, pass, info = '') => { results.push({ name, pass, info }); console.log((pass ? '✔' : '✖') + ' ' + name + (info ? ' — ' + info : '')); };
const browser = await chromium.launch();
const ctx = await browser.newContext({ acceptDownloads: true, viewport: { width: 1366, height: 900 } });
const page = await ctx.newPage();
const errors = [];
page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
page.on('pageerror', e => errors.push('pageerror: ' + e.message));
await page.goto(URL0);
await page.waitForSelector('#l-demo');
ok('شاشة أول تشغيل', true);
await page.click('#l-demo');
await page.waitForSelector('#l-go', { timeout: 30000 });
ok('تحميل البيانات التجريبية', true);
await page.selectOption('#l-user', { index: 0 });
await page.fill('#l-pin', '1234'); await page.click('#l-go');
await page.waitForSelector('#page-title');
ok('الدخول بالمالك', (await page.textContent('.who')).includes('المالك'));

const bal = async label => { const r = await page.evaluate(() => { const c = checkBalanced(); return { tb: c.tbOk, bs: c.bsOk, d: c.d, c: c.c }; }); ok('توازن ' + label, r.tb && r.bs, `مدين ${r.d} / دائن ${r.c} — الميزانية ${r.bs ? 'متوازنة' : 'غير متوازنة'}`); return r; };
await bal('بعد البيانات التجريبية');

// كل الصفحات
const routes = await page.evaluate(() => { const hs = []; for (const n of NAV) (n.items ? n.items.map(i => i[0]) : [n.href]).forEach(h => hs.push(h)); return hs.concat(['#/doc/quote/new', '#/doc/inv/new', '#/doc/po/new', '#/doc/grn/new', '#/doc/trf/new', '#/doc/adj/new', '#/doc/ob/new', '#/doc/rv/new', '#/doc/pv/new', '#/doc/tv/new', '#/doc/mj/new', '#/approvals', '#/requests', ...['company', 'branches', 'rules', 'users', 'excel', 'backup', 'import', 'demo', 'log'].map(t => '#/settings?tab=' + t)]); });
let pageErr = 0;
for (const h of routes) {
  const before = errors.length;
  await page.evaluate(h => { location.hash = h; }, h); await page.waitForTimeout(120);
  const bad = await page.evaluate(() => !!document.querySelector('#view h3') && document.querySelector('#view h3').textContent === 'حدث خطأ');
  if (bad || errors.length > before) { pageErr++; ok('صفحة ' + h, false, errors.slice(before).join(' | ') || 'حدث خطأ'); }
}
ok('فتح كل الصفحات (' + routes.length + ')', pageErr === 0);
// كل المستندات المرحلة
const docIds = await page.evaluate(() => S.docs.map(d => '#/doc/' + d.type + '/' + d.id));
let docErr = 0;
for (const h of docIds) { const b = errors.length; await page.evaluate(h => { location.hash = h; }, h); await page.waitForTimeout(40); if (errors.length > b) { docErr++; ok('مستند ' + h, false, errors.slice(b).join(' | ')); } }
ok('فتح كل المستندات (' + docIds.length + ')', docErr === 0);
// كل التقارير
const reps = await page.evaluate(() => REPORTS.map(r => r.id));
ok('عدد التقارير ≥ 240', reps.length >= 240, String(reps.length));
let repErr = 0;
for (const id of reps) {
  const b = errors.length;
  await page.evaluate(id => { location.hash = '#/reports?r=' + id + '&from=2000-01-01'; }, id); await page.waitForTimeout(60);
  const txt = await page.evaluate(() => document.querySelector('#view').innerText);
  if (errors.length > b || txt.includes('خطأ\n') || /undefined|NaN/.test(txt)) { repErr++; ok('تقرير ' + id, false, (errors.slice(b).join(' | ') || (txt.match(/.{0,40}(undefined|NaN).{0,40}/) || [''])[0])); }
}
ok('فتح كل التقارير', repErr === 0);
// كل النماذج
const forms = await page.evaluate(() => FORMS.map(f => f.key));
ok('عدد النماذج = 107', forms.length === 107, String(forms.length));
let formErr = 0;
for (const k of forms) { const b = errors.length; await page.evaluate(k => { location.hash = '#/form/' + k; }, k); await page.waitForTimeout(40); if (errors.length > b) { formErr++; ok('نموذج ' + k, false, errors.slice(b).join(' | ')); } }
ok('فتح كل النماذج', formErr === 0);
const reqIds = await page.evaluate(() => S.requests.map(r => r.id));
for (const id of reqIds) { const b = errors.length; await page.evaluate(id => { location.hash = '#/request/' + id; }, id); await page.waitForTimeout(40); if (errors.length > b) ok('طلب ' + id, false, errors.slice(b).join(' | ')); }

// دورة بيع كاملة عبر الواجهة: عرض سعر ← أمر ← تسليم ← فاتورة ← سند قبض
const cyc = await page.evaluate(() => {
  const out = {};
  const c = { id: uid(), no: nextNo('C', 4), name: 'عميل اختبار', terms: 0, limit: 0, active: true, createdAt: today() }; S.customers.push(c); const it = S.items.find(i => i.code === '1002'), br = S.branches[0].id;
  const P = d => { d.id = uid(); d.status = 'draft'; S.docs.push(d); postDoc(d); return d; };
  const q = P({ type: 'quote', date: today(), branch: br, partner: c.id, lines: [{ itemId: it.id, qty: 7.5, price: 75 }] });
  const so = P({ type: 'so', date: today(), branch: br, partner: c.id, lines: remainingLines(q, 'so') });
  const dn = P({ type: 'dn', date: today(), branch: br, partner: c.id, lines: autoRolls(remainingLines(so, 'dn').map(l => ({ ...l, rollId: '' })), br) });
  const inv = P({ type: 'inv', date: today(), branch: br, partner: c.id, method: 'credit', paid: 0, lines: remainingLines(dn, 'inv') });
  const rv = P({ type: 'rv', date: today(), branch: br, partyType: 'customer', partner: c.id, amount: docTotals(inv).total, method: 'mada' });
  const oc = S.customers.find(x => x.name.startsWith('فندق النخبة')); const oldInv = docsOf('inv', d => live(d) && d.partner === oc.id).sort(by(d => d.date))[0]; const dueBefore = invDue(oldInv); P({ type: 'rv', date: today(), branch: br, partyType: 'customer', partner: oc.id, amount: 100, method: 'cash' }); out.oldest = r2(dueBefore - invDue(oldInv));
  out.sale = { q: q.no, so: so.no, dn: dn.no, inv: inv.no, rv: rv.no, due: invDue(inv), soStatus: soStatus(so) };
  // منع البيع بدون رصيد
  try { P({ type: 'inv', date: today(), branch: br, partner: 'cash', method: 'cash', paid: 1e9, lines: [{ itemId: it.id, qty: 99999, price: 75, rollId: rollsOf(it.id, br)[0].id }] }); out.noStock = 'لم يُمنع'; } catch (e) { out.noStock = 'مُنع'; S.docs.pop(); }
  // الآجل يحتاج عميل بالاسم
  try { P({ type: 'inv', date: today(), branch: br, partner: 'cash', method: 'credit', paid: 0, lines: [{ itemId: S.items.find(i => i.unit === 'خدمة').id, qty: 1, price: 100 }] }); out.credit = 'لم يُمنع'; } catch (e) { out.credit = 'مُنع'; S.docs.pop(); }
  // دورة شراء
  const s = { id: uid(), no: nextNo('S', 4), name: 'مورد اختبار', terms: 30 }; S.suppliers.push(s); const wh = S.branches.find(b => b.code === 'WH').id;
  const po = P({ type: 'po', date: today(), branch: wh, partner: s.id, expected: today(), lines: [{ itemId: it.id, qty: 50, price: 36 }] });
  const grn = P({ type: 'grn', date: today(), branch: wh, partner: s.id, lines: remainingLines(po, 'grn').map(l => ({ ...l, rolls: '25,25' })) });
  const bill = P({ type: 'bill', date: today(), branch: wh, partner: s.id, lines: remainingLines(grn, 'bill') });
  const pv = P({ type: 'pv', date: today(), branch: wh, partyType: 'supplier', partner: s.id, amount: docTotals(bill).total, method: 'transfer' });
  out.buy = { po: po.no, grn: grn.no, bill: bill.no, pv: pv.no, due: billDue(bill), rolls: rollsOf(it.id, wh).length };
  // تحويل
  const tr = P({ type: 'trf', date: today(), branch: wh, toBranch: br, lines: autoRolls([{ itemId: it.id, qty: 25 }], wh) });
  receiveTransfer(tr); out.trf = tr.status;
  // إلغاء يعكس
  const before = stockQty(it.id, br); const inv2 = P({ type: 'inv', date: today(), branch: br, partner: 'cash', method: 'cash', paid: 1e9, lines: autoRolls([{ itemId: it.id, qty: 2, price: 75 }], br) });
  cancelDoc(inv2, 'اختبار'); out.cancel = Math.abs(stockQty(it.id, br) - before) < 0.001 ? 'الرصيد رجع' : 'خطأ';
  // مسير رواتب لهذا الشهر
  try { runPayroll(monthOf(today()), S.branches[0].id); out.payroll = 'مرحّل'; } catch (e) { out.payroll = e.message; }
  // نموذج من الرفع للاعتماد للترحيل
  const f = formDef('FI05'); const r = { id: uid(), formKey: 'FI05', no: nextNo('FI05'), title: f.name, cat: f.cat, branch: br, createdBy: SESSION.userId, createdAt: new Date().toISOString(), data: { f0: 'اختبار', f1: 500, f2: '6199', f3: 'اختبار' }, items: [], attachments: [], approvals: {}, notes: [], timeline: [], status: 'pending' };
  S.requests.push(r);
  for (const role of PATHS[f.path]) applySignature(r, role, { userId: me().id, name: me().name, sig: me().signature, by: me().name });
  const j = postJE({ date: today(), memo: 'test', ref: r.no, refType: 'req', refId: r.id, branch: br, lines: [{ acc: '6199', dr: 500 }, { acc: branchCash(br), cr: 500 }] }); r.posted = { jeId: j.id, no: j.no, amount: 500, dr: '6199', cr: branchCash(br) };
  out.form = r.status;
  commit();
  return out;
});
ok('دورة البيع الكاملة', cyc.sale.due === 0 && cyc.sale.soStatus === 'مفوتر بالكامل', JSON.stringify(cyc.sale));
ok('التحصيل بالأقدم أولاً', cyc.oldest === 100, String(cyc.oldest));
ok('منع البيع بدون رصيد', cyc.noStock === 'مُنع');
ok('الآجل يحتاج عميل بالاسم', cyc.credit === 'مُنع');
ok('دورة الشراء الكاملة', cyc.buy.due === 0, JSON.stringify(cyc.buy));
ok('التحويل على خطوتين', cyc.trf === 'received');
ok('الإلغاء يعكس الحركات', cyc.cancel === 'الرصيد رجع');
ok('مسير الرواتب', cyc.payroll === 'مرحّل', cyc.payroll);
ok('نموذج: رفع ← اعتماد ← ترحيل', cyc.form === 'approved');
await bal('بعد الدورات');
// استيراد من Excel: قالب ← تعبئة ← معاينة ← استيراد
const xl = await page.evaluate(() => {
  const wb = xlBook(false); const put = (name, rows) => { const ws = wb.Sheets[name]; XLSX.utils.sheet_add_aoa(ws, rows, { origin: 'A2' }); };
  const b = S.branches[0].name;
  put('الموردون', [['مورد إكسل', '0500009999', '', 'الصين', 45, '']]);
  put('الأصناف', [['X100', 'موكيت إكسل', 'موكيت سادة', 'أزرق', 'السعودية', 'مورد إكسل', 4, 'م طولي', 70, 20, 'لا', 'نعم', ''], ['1001', 'موكيت سادة بيج فاخر', '', '', '', '', '', '', 90, '', '', '', ''], ['X200', 'خطأ', 'قسم غلط', '', '', '', '', '', 1, '', '', '', '']]);
  put('العملاء', [['عميل إكسل', '0500008888', '', 30, 10000, 'الطائف', 'الطائف']]);
  put('الموظفون', [['موظف إكسل', 'بائع', b, '', '2025-01-01', '2027-01-01', 4000, 1000, 400, 0, 21, 5]]);
  put('رصيد المخزون الافتتاحي', [[b, 'X100', 55, 33, '30,25'], [b, 'X100', 10, 33, '4,4']]);
  put('أرصدة الحسابات الافتتاحية', [['1104', 'عميل إكسل', b, 2500, '', 'رصيد سابق'], ['2101', 'مورد إكسل', '', '', 4000, ''], ['110201', '', '', 1500, '', '']]);
  const out = XLSX.write(wb, { type: 'array', bookType: 'xlsx' });
  const plan = xlPlan(XLSX.read(out, { type: 'array', cellDates: true }));
  const res = xlApply(plan);
  const it = itemByCode('X100'), c = S.customers.find(x => x.name === 'عميل إكسل');
  return { errors: plan.errors.length, price1001: itemByCode('1001').price, stock: it ? stockQty(it.id) : 0, rolls: it ? rollsOf(it.id).length : 0, cust: c ? custBalance(c.id) : null, supp: suppBalance(S.suppliers.find(x => x.name === 'مورد إكسل').id), emp: !!S.employees.find(e => e.name === 'موظف إكسل'), je: res.je, docs: res.docs.length };
});
ok('استيراد Excel: أصناف/عملاء/موردون/موظفون', xl.price1001 === 90 && xl.emp && xl.errors === 2, JSON.stringify(xl));
ok('استيراد Excel: رصيد مخزون بالرولات (ورفض سطر أطواله لا تساوي الكمية)', xl.stock === 55 && xl.rolls === 2);
ok('استيراد Excel: أرصدة الحسابات الافتتاحية', xl.cust === 2500 && xl.supp === 4000 && !!xl.je);
await bal('بعد استيراد Excel');
const integ = await page.evaluate(() => REPORTS.find(x => x.id === 'acc-integrity').run({ from: '', to: today(), b: '' }).rows.filter(r => !r.s.startsWith('✔')).map(r => r.k + ' ' + r.d));
ok('فحص سلامة النظام المحاسبي (8 فحوص)', !integ.length, integ.join(' | '));
// تقرير طويل متعدد الصفحات: ترويسة متكررة + رأس الجدول + ترقيم
await page.evaluate(() => { location.hash = '#/reports?r=acc-journal&from=2000-01-01'; }); await page.waitForSelector('#r-out');
ok('التقرير على الشاشة بالترويسة والشعار', await page.evaluate(() => !!document.querySelector('.report-paper .ph-logo') && document.querySelector('.report-paper .ph-co h1').textContent.includes('التضامن')));
await page.click('#r-out'); await page.waitForSelector('.viewer');
const [lp] = await Promise.all([page.waitForEvent('download', { timeout: 60000 }), page.click('.viewer [data-a=pdf]')]);
const lpp = path.join(OUT, 'journal-multipage.pdf'); await lp.saveAs(lpp);
const pagesN = (fs.readFileSync(lpp, 'latin1').match(/\/Type\s*\/Page[^s]/g) || []).length;
ok('PDF متعدد الصفحات', pagesN > 1, pagesN + ' صفحة');
await page.click('.viewer [data-a=close]');

// نقطة البيع عبر الواجهة
await page.evaluate(() => { location.hash = '#/pos'; }); await page.waitForSelector('.pos-it');
await page.click('.pos-it >> nth=0'); await page.waitForTimeout(150);
await page.click('#p-go'); await page.waitForSelector('.viewer', { timeout: 10000 });
ok('بيع من نقطة البيع (واجهة)', true);
// PDF و Excel
const [pdf] = await Promise.all([page.waitForEvent('download', { timeout: 30000 }), page.click('.viewer [data-a=pdf]')]);
const pdfPath = path.join(OUT, 'invoice.pdf'); await pdf.saveAs(pdfPath);
ok('تصدير PDF لمستند', fs.statSync(pdfPath).size > 20000, (fs.statSync(pdfPath).size / 1024).toFixed(0) + ' KB');
const [xls] = await Promise.all([page.waitForEvent('download'), page.click('.viewer [data-a=xls]')]);
const xlsPath = path.join(OUT, 'invoice.xlsx'); await xls.saveAs(xlsPath);
ok('تصدير Excel لمستند', fs.statSync(xlsPath).size > 3000);
await page.screenshot({ path: path.join(OUT, 'erp-invoice-viewer.png') });
await page.click('.viewer [data-a=close]');
await page.evaluate(() => { location.hash = '#/reports?r=acc-tb&from=2000-01-01'; }); await page.waitForSelector('#r-out');
await page.click('#r-out'); await page.waitForSelector('.viewer');
const [pdf2] = await Promise.all([page.waitForEvent('download', { timeout: 30000 }), page.click('.viewer [data-a=pdf]')]);
const p2 = path.join(OUT, 'trial-balance.pdf'); await pdf2.saveAs(p2);
ok('تصدير PDF لتقرير', fs.statSync(p2).size > 20000);
const [x2] = await Promise.all([page.waitForEvent('download'), page.click('.viewer [data-a=xls]')]);
const xp2 = path.join(OUT, 'trial-balance.xlsx'); await x2.saveAs(xp2); ok('تصدير Excel لتقرير', fs.statSync(xp2).size > 3000);
await page.click('.viewer [data-a=close]');
// لقطات الكمبيوتر
for (const [h, n] of [['#/home', 'erp-home'], ['#/reports?r=d-gm&from=2000-01-01', 'erp-gm'], ['#/list/inv', 'erp-invoices'], ['#/forms', 'erp-forms'], ['#/leads', 'erp-leads']]) { await page.evaluate(h => { location.hash = h; }, h); await page.waitForTimeout(250); await page.screenshot({ path: path.join(OUT, n + '.png') }); }
// الجوال 390
const m = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, isMobile: true, hasTouch: true });
const mp = await m.newPage(); mp.on('pageerror', e => errors.push('mobile: ' + e.message));
const state = await page.evaluate(() => JSON.stringify(S));
await mp.goto(URL0); await mp.waitForTimeout(400);
await mp.evaluate(async st => { S = JSON.parse(st); await Store.save(S); }, state);
await mp.reload(); await mp.waitForSelector('#l-go'); await mp.fill('#l-pin', '1234'); await mp.click('#l-go'); await mp.waitForSelector('#menu-btn');
let overflow = [];
for (const h of ['#/home', '#/list/inv', '#/pos', '#/reports?r=acc-tb', '#/forms', '#/request/' + reqIds[0], '#/settings?tab=excel', '#/leads', '#/doc/quote/new', '#/settings?tab=users']) {
  await mp.evaluate(h => { location.hash = h; }, h); await mp.waitForTimeout(200);
  const w = await mp.evaluate(() => document.documentElement.scrollWidth);
  if (w > 392) overflow.push(h + ':' + w);
}
ok('الجوال 390: بدون تمرير أفقي للصفحة', !overflow.length, overflow.join(' '));
await mp.evaluate(() => { location.hash = '#/home'; }); await mp.waitForTimeout(200); await mp.screenshot({ path: path.join(OUT, 'erp-mobile-home.png') });
await mp.click('#menu-btn'); await mp.waitForTimeout(350); await mp.screenshot({ path: path.join(OUT, 'erp-mobile-menu.png') });
await mp.evaluate(() => { location.hash = '#/reports?r=s-daily'; }); await mp.waitForTimeout(250); await mp.screenshot({ path: path.join(OUT, 'erp-mobile-report.png') });
ok('لا أخطاء في الـconsole', errors.length === 0, errors.slice(0, 5).join(' | '));
await browser.close(); srv.close();
const failed = results.filter(r => !r.pass);
fs.writeFileSync(path.join(OUT, 'erp-results.json'), JSON.stringify(results, null, 1));
console.log(`\n${results.length - failed.length}/${results.length} نجح`);
process.exit(failed.length ? 1 : 0);
