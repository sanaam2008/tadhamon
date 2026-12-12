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
await ctx.addInitScript(() => { try { if (!sessionStorage.getItem('t-test-init')) { localStorage.setItem('t-cloud-off', '1'); sessionStorage.setItem('t-test-init', '1'); } } catch (e) { } });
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
  const f = formDef('FI05'); const r = { id: uid(), formKey: 'FI05', no: nextNo('FI05'), title: f.name, cat: f.cat, branch: br, createdBy: SESSION.userId, createdAt: new Date().toISOString(), data: { f0: 'اختبار', f1: 500, f2: '65110009', f3: 'اختبار' }, items: [], attachments: [], approvals: {}, notes: [], timeline: [], status: 'pending' };
  S.requests.push(r);
  for (const role of PATHS[f.path]) applySignature(r, role, { userId: me().id, name: me().name, sig: me().signature, by: me().name });
  const j = postJE({ date: today(), memo: 'test', ref: r.no, refType: 'req', refId: r.id, branch: br, lines: [{ acc: '65110009', dr: 500 }, { acc: branchCash(br), cr: 500 }] }); r.posted = { jeId: j.id, no: j.no, amount: 500, dr: '65110009', cr: branchCash(br) };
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
  put('الأصناف', [['X100', 'موكيت إكسل', 'موكيت سادة', 'أزرق', 'السعودية', 'مورد إكسل', 4, 'م طولي', 70, 85, 20, 'لا', 'نعم', ''], ['1001', 'موكيت سادة بيج فاخر', '', '', '', '', '', '', 90, '', '', '', '', ''], ['06-777-160230RED', 'سجاد ترميز', 'موكيت سادة', '', '', '', '', 'قطعة', 300, '', '', '', '', '', '120×170'], ['X200', 'خطأ', 'قسم غلط', '', '', '', '', '', 1, '', '', '', '', '']]);
  put('العملاء', [['عميل إكسل', '0500008888', '', 30, 10000, 'الطائف', 'الطائف']]);
  put('الموظفون', [['موظف إكسل', 'بائع', b, '', '2025-01-01', '2027-01-01', 4000, 1000, 400, 0, 21, 5]]);
  put('رصيد المخزون الافتتاحي', [[b, 'X100', 55, 33, '30,25'], [b, 'X100', 10, 33, '4,4']]);
  put('أرصدة الحسابات الافتتاحية', [['11310001', 'عميل إكسل', b, 2500, '', 'رصيد سابق'], ['21110001', 'مورد إكسل', '', '', 4000, ''], ['11210001', '', '', 1500, '', '']]);
  const out = XLSX.write(wb, { type: 'array', bookType: 'xlsx' });
  const plan = xlPlan(XLSX.read(out, { type: 'array', cellDates: true }));
  const res = xlApply(plan);
  const it = itemByCode('X100'), c = S.customers.find(x => x.name === 'عميل إكسل');
  return { old: it ? it.oldPrice : null, errors: plan.errors.length, price1001: itemByCode('1001').price, stock: it ? stockQty(it.id) : 0, rolls: it ? rollsOf(it.id).length : 0, cust: c ? custBalance(c.id) : null, supp: suppBalance(S.suppliers.find(x => x.name === 'مورد إكسل').id), emp: !!S.employees.find(e => e.name === 'موظف إكسل'), je: res.je, docs: res.docs.length };
});
const xic = await page.evaluate(() => { const it = itemByCode('06-777-160230RED'); return it && { dept: it.dept, size: it.size, area: it.area, color: it.color, unit: it.unit, group: it.group, inGrp: inScope({ groups: ['06-777'] }, it), pre: codeIn(it.code, '06-777*') }; });
ok('استيراد Excel برقم صنف مرمّز: القسم والمقاس والمساحة واللون من الرقم', xic && xic.dept === 'قطع سجاد' && xic.size === '160×230' && xic.area === 3.68 && xic.color === 'أحمر' && xic.unit === 'قطعة' && xic.inGrp && xic.pre, JSON.stringify(xic));
ok('استيراد Excel: أصناف/عملاء/موردون/موظفون', xl.price1001 === 90 && xl.emp && xl.errors === 2, JSON.stringify(xl));
ok('استيراد Excel: رصيد مخزون بالرولات (ورفض سطر أطواله لا تساوي الكمية) + السعر قبل العرض', xl.stock === 55 && xl.rolls === 2 && xl.old === 85, JSON.stringify(xl));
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
if (await page.$('#mq')) { await page.fill('#mq', '3'); await page.press('#mq', 'Enter'); await page.waitForTimeout(150); }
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
// ===== الباركود والملصقات والجرد والتصدير ولوحة التحكم =====
const bc = await page.evaluate(() => {
  const its = S.items.filter(isStock), eans = its.map(itemEan);
  const okCheck = eans.every(e => /^20\d{11}$/.test(e) && eanCheck(e.slice(0, 12)) === e[12]);
  const uniq = new Set(eans).size === eans.length;
  const it = its[0], p1 = parseScan(itemEan(it));
  const rl = S.rolls.find(r => !r.piece && r.branch === defaultBranch() && rollRemaining(r.id) > 12), ri = item(rl.itemId);
  const p2 = parseScan(rl.no), p3 = parseScan(pieceEan(ri, 3.25)), p4 = parseScan('LOC-A-01-2');
  return { okCheck, uniq, n: eans.length, p1: p1 && p1.kind === 'item' && p1.item.id === it.id, p2: p2 && p2.kind === 'roll' && p2.roll.id === rl.id, p3: p3 && p3.kind === 'piece' && p3.qty === 3.25 && p3.item.id === ri.id, p4: p4 && p4.kind === 'loc' && p4.loc === 'A-01-2', rollId: rl.id };
});
ok('باركود EAN-13 لكل صنف (رقم تحقق صحيح وبدون تكرار)', bc.okCheck && bc.uniq, bc.n + ' صنف');
ok('قراءة الباركود: صنف / رول / قطعة بطولها / موقع', bc.p1 && bc.p2 && bc.p3 && bc.p4, JSON.stringify(bc));
const cut = await page.evaluate(id => { const r = roll(id), before = rollRemaining(id), st = stockQty(r.itemId, r.branch); const p = cutPiece(id, 2.5); return { parent: r3(before - rollRemaining(id)), piece: rollRemaining(p.id), same: Math.abs(stockQty(r.itemId, r.branch) - st) < 1e-6, no: p.no, pid: p.id }; }, bc.rollId);
ok('قص قطعة من رول (الرصيد ثابت والقطعة رول مستقل)', cut.parent === 2.5 && cut.piece === 2.5 && cut.same, JSON.stringify(cut));
await bal('بعد قص قطعة');
// البيع بالمسح في نقطة البيع: قطعة + رول + صنف بالمتر
await page.evaluate(() => { location.hash = '#/pos'; }); await page.waitForSelector('#p-q');
const posInfo = await page.evaluate(pid => { const r = roll(pid), it = item(r.itemId); const other = S.rolls.find(x => x.itemId !== it.id && !x.piece && x.branch === POS.W.branch && rollRemaining(x.id) > 6); return { piece: pieceEan(it, 2.5), rollNo: other ? other.no : '', rollItem: other ? item(other.itemId).code : '' }; }, cut.pid);
await page.fill('#p-q', posInfo.piece); await page.press('#p-q', 'Enter'); await page.waitForTimeout(150);
if (posInfo.rollNo) { await page.fill('#p-q', posInfo.rollNo); await page.press('#p-q', 'Enter'); await page.waitForSelector('#mq'); await page.fill('#mq', '4'); await page.press('#mq', 'Enter'); await page.waitForTimeout(150); }
const posLines = await page.$$eval('.pos-ln', trs => trs.length);
ok('نقطة البيع بالمسح: قطعة مقصوصة بطولها + رول بالأمتار', posLines >= (posInfo.rollNo ? 2 : 1), posLines + ' سطر');
await page.click('#p-go'); await page.waitForSelector('.viewer', { timeout: 10000 }); await page.click('.viewer [data-a=close]');
ok('القطعة المباعة انتهى رصيدها', await page.evaluate(pid => rollRemaining(pid) === 0, cut.pid));
await bal('بعد البيع بالمسح');
// استوديو الملصقات: كل نوع وكل تصميم يُرسم بباركود صالح
const lbl = await page.evaluate(async () => {
  const out = [];
  for (const [t, T] of Object.entries(DES)) {
    lblDefaults(t);
    if (t === 'roll' || t === 'piece') { const r = S.rolls.find(r => rollRemaining(r.id) > 0); LBL.list = [{ item: item(r.itemId), roll: r, piece: t === 'piece' ? 2 : 0, qty: 1 }]; }
    else if (t === 'loc') LBL.list = [{ item: S.items[0], loc: 'A-01-1', qty: 1 }];
    else LBL.list = S.items.filter(isStock).slice(0, 2).map(it => ({ item: it, qty: 1 }));
    for (let di = 0; di < T.d.length; di++) {
      LBL.design = di; location.hash = '#/labels?x=' + t + di; await new Promise(r => setTimeout(r, 160));
      const L = document.querySelectorAll('#lb-prev .L, .lbl-mat .L');
      const bad = document.querySelectorAll('.lbl-mat .bc-err').length, bars = document.querySelectorAll('.lbl-mat svg.bc rect').length;
      const over = [...L].some(l => { const z = l.getBoundingClientRect(); return [...l.querySelectorAll('p,span,svg,img,.qr')].some(e => { const a = e.getBoundingClientRect(); return a.width && (a.bottom > z.bottom + 1.5 || a.top < z.top - 1.5 || a.left < z.left - 1.5 || a.right > z.right + 1.5); }); });
      out.push({ t, di, n: L.length, bad, bars, over, svgs: document.querySelectorAll('.lbl-mat svg.bc').length, qrs: document.querySelectorAll('.lbl-mat .qr svg').length });
    }
  }
  return out;
});
const lblBad = lbl.filter(x => !x.n || x.bad || (x.svgs && !x.bars) || (!x.svgs && !x.qrs) || x.over);
ok('الملصقات: ' + lbl.length + ' تصميم في 6 أنواع ترسم بدون أخطاء وبدون فيضان', !lblBad.length, JSON.stringify(lblBad));
await page.evaluate(() => { lblDefaults('price'); LBL.list = S.items.filter(isStock).slice(0, 3).map(it => ({ item: it, qty: 1 })); location.hash = '#/labels?t=price'; }); await page.waitForTimeout(300);
await page.screenshot({ path: path.join(OUT, 'erp-labels.png') });
const [lpdf] = await Promise.all([page.waitForEvent('download', { timeout: 60000 }), page.click('#lb-pdf')]);
const lpdfP = path.join(OUT, 'price-cards.pdf'); await lpdf.saveAs(lpdfP);
ok('PDF بطاقات الأسعار بالمقاس', fs.statSync(lpdfP).size > 15000, (fs.statSync(lpdfP).size / 1024).toFixed(0) + ' KB');
ok('تسجيل طباعة البطاقة على الصنف', await page.evaluate(() => S.items.filter(isStock).slice(0, 3).every(i => i.labelPrintedAt)));
await page.evaluate(() => { lblDefaults('item'); LBL.mode = 'a4'; LBL.list = [{ item: S.items.find(isStock), qty: 40 }]; location.hash = '#/labels?t=item&a4=1'; }); await page.waitForTimeout(300);
const [lpdf2] = await Promise.all([page.waitForEvent('download', { timeout: 60000 }), page.click('#lb-pdf')]);
const lp2 = path.join(OUT, 'item-labels-a4.pdf'); await lpdf2.saveAs(lp2);
ok('PDF ملصقات على ورق A4 (توزيع تلقائي)', fs.statSync(lp2).size > 15000);
// الجرد: تجميد ← مسح ← Excel ← CSV ← ترحيل
await page.evaluate(() => { location.hash = '#/count'; }); await page.waitForSelector('#cn-new');
await page.click('#cn-new'); await page.waitForSelector('#cn-b'); await page.click('.modal-f .btn.primary'); await page.waitForSelector('#cs-in');
const cinfo = await page.evaluate(() => { const c = S.counts[S.counts.length - 1]; const rs = c.snap.filter(s => s.rollId); const us = c.snap.filter(s => !s.rollId); return { id: c.id, n: c.snap.length, r1: rs[0] && roll(rs[0].rollId).no, rk: rs.slice(1, 4).map(s => s.key), uk: us[0] ? itemEan(item(us[0].itemId)) : '', ukey: us[0] && us[0].key, book: us[0] && us[0].book, rbook: rs.slice(1, 4).map(s => s.book) }; });
await page.fill('#cs-in', 'LOC-B-02-1'); await page.press('#cs-in', 'Enter'); await page.waitForTimeout(100);
await page.fill('#cs-in', cinfo.r1); await page.press('#cs-in', 'Enter'); await page.waitForTimeout(150);
// ورقة Excel: تنزيل ← تعبئة ← رفع
const [sh] = await Promise.all([page.waitForEvent('download'), page.click('#cs-sheet')]);
const shP = path.join(OUT, 'count-sheet.xlsx'); await sh.saveAs(shP);
const XLSX = require('xlsx'); const wb = XLSX.readFile(shP); const rows = XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { defval: '' });
const blind = !Object.keys(rows[0] || {}).includes('الدفتري');
for (const r of rows) { const i = cinfo.rk.indexOf(r['المفتاح (لا تعدّله)']); if (i >= 0) r['المعدود'] = i === 0 ? cinfo.rbook[0] - 1.5 : cinfo.rbook[i]; }
const wb2 = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(wb2, XLSX.utils.json_to_sheet(rows), 'العد'); const up = path.join(OUT, 'count-sheet-filled.xlsx'); XLSX.writeFile(wb2, up);
await page.setInputFiles('#cs-xl', up); await page.waitForTimeout(300);
fs.writeFileSync(path.join(OUT, 'count.csv'), 'barcode,qty\n' + cinfo.uk + ',' + (cinfo.book + 2) + '\n');
if (cinfo.uk) { await page.setInputFiles('#cs-csv', path.join(OUT, 'count.csv')); await page.waitForTimeout(300); }
const cst = await page.evaluate(id => { const c = countOf(id); return { counted: Object.keys(c.counted).length, loc: roll(c.snap.find(s => s.rollId).rollId).loc, rows: countRows(c).filter(r => r.diff).map(r => r.diff) }; }, cinfo.id);
ok('الجرد: ورقة Excel عمياء (بدون الكمية الدفترية)', blind);
ok('الجرد: مسح الموقع والرول + رفع Excel + ملف CSV', cst.counted >= (cinfo.uk ? 5 : 4) && cst.loc === 'B-02-1', JSON.stringify(cst));
await page.screenshot({ path: path.join(OUT, 'erp-count.png') });
const stBefore = await page.evaluate(() => checkBalanced());
await page.click('#cs-post'); await page.waitForSelector('.modal-f .btn.primary'); await page.click('.modal-f .btn.primary'); await page.waitForTimeout(500);
const posted = await page.evaluate(id => { const c = countOf(id); const d = S.docs.find(x => x.id === c.adjId); return { st: c.status, adj: d && d.status, reason: d && d.reason, lines: d && d.lines.length }; }, cinfo.id);
ok('ترحيل الجرد بتسوية «فرق جرد» مرحّلة', posted.st === 'posted' && posted.adj === 'posted' && posted.reason === 'فرق جرد', JSON.stringify(posted));
await bal('بعد ترحيل الجرد');
// لوحة التحكم
await page.evaluate(() => { location.hash = '#/home?p=d30'; }); await page.waitForSelector('.dline');
const dash = await page.evaluate(() => ({ kpi: document.querySelectorAll('.dash-k .kpi').length, hero: !!document.querySelector('.kpi.hero'), line: document.querySelectorAll('.dline path').length, bars: document.querySelectorAll('.hb').length, cols: document.querySelectorAll('.vc').length }));
ok('لوحة التحكم: مؤشرات بمقارنة + منحنى + أعمدة', dash.kpi >= 8 && dash.hero && dash.line >= 3 && dash.bars > 3 && dash.cols === 12, JSON.stringify(dash));
await page.click('.dash-f .chip[data-p=year]'); await page.waitForTimeout(200);
ok('لوحة التحكم: تغيير الفترة', await page.evaluate(() => location.hash.includes('p=year') && document.querySelector('.chip.on').dataset.p === 'year'));
await page.screenshot({ path: path.join(OUT, 'erp-dashboard.png'), fullPage: true });
// التصدير: Word و Excel المنسّق و PDF أفقي
await page.evaluate(() => { location.hash = '#/reports?r=acc-tb&from=2000-01-01'; }); await page.waitForSelector('#r-out');
await page.click('#r-out'); await page.waitForSelector('.viewer');
const [dw] = await Promise.all([page.waitForEvent('download', { timeout: 60000 }), page.click('.viewer [data-a=doc]')]);
const dwP = path.join(OUT, 'trial-balance.docx'); await dw.saveAs(dwP);
const unz = p => { try { return require('child_process').execSync(`unzip -p "${p}" word/document.xml`, { maxBuffer: 64 << 20 }).toString(); } catch (e) { return ''; } };
const dx = unz(dwP);
ok('تصدير Word (.docx) بالترويسة والجدول واتجاه RTL', dx.includes('التضامن') && dx.includes('<w:bidiVisual/>') && dx.includes('<w:tblHeader/>') && /word\/media\//.test(require('child_process').execSync(`unzip -l "${dwP}"`).toString()), (fs.statSync(dwP).size / 1024).toFixed(0) + ' KB');
const [xw] = await Promise.all([page.waitForEvent('download', { timeout: 60000 }), page.click('.viewer [data-a=xls]')]);
const xwP = path.join(OUT, 'trial-balance-pro.xlsx'); await xw.saveAs(xwP);
const xsheet = require('child_process').execSync(`unzip -p "${xwP}" xl/worksheets/sheet1.xml`).toString();
const xlist = require('child_process').execSync(`unzip -l "${xwP}"`).toString();
ok('تصدير Excel منسّق (RTL + شعار + معادلات SUM + تثبيت الرأس)', xsheet.includes('rightToLeft="1"') && /<f>SUM\(/.test(xsheet) && xsheet.includes('state="frozen"') && /xl\/media\//.test(xlist));
await page.selectOption('.viewer select.ori', 'l');
const [pl] = await Promise.all([page.waitForEvent('download', { timeout: 60000 }), page.click('.viewer [data-a=pdf]')]);
const plP = path.join(OUT, 'trial-balance-landscape.pdf'); await pl.saveAs(plP);
const plTxt = fs.readFileSync(plP, 'latin1'); const mb = plTxt.match(/\/MediaBox\s*\[\s*0\s+0\s+([\d.]+)\s+([\d.]+)/);
ok('PDF أفقي عالي الدقة', mb && +mb[1] > +mb[2], mb ? mb[1] + '×' + mb[2] : '');
await page.click('.viewer [data-a=close]');
// ===== الملصقات: المعلومات الاختيارية وإخفاء التصاميم =====
await page.evaluate(() => { location.hash = '#/labels?t=price&x=1'; }); await page.waitForSelector('#lb-none');
const lb0 = await page.evaluate(() => ({ svg: document.querySelectorAll('#lb-prev svg').length, n: document.querySelectorAll('[data-o]').length }));
await page.click('#lb-none'); await page.waitForTimeout(300);
const lb1 = await page.evaluate(() => ({ svg: document.querySelectorAll('#lb-prev svg, #lb-prev canvas, #lb-prev img.qr').length, txt: document.querySelector('#lb-prev').innerText.trim().length }));
await page.click('#lb-all'); await page.waitForTimeout(200);
await page.fill('#lb-txt', 'عرض نهاية الأسبوع'); await page.dispatchEvent('#lb-txt', 'input'); await page.waitForTimeout(250);
const lb2 = await page.evaluate(() => document.querySelector('#lb-prev').innerText.includes('عرض نهاية الأسبوع'));
ok('الملصقات: كل معلومة اختيارية (إخفاء الكل/إظهار الكل) + سطر نص حر', lb0.n >= 15 && lb0.svg > 0 && lb1.svg === 0 && lb2, JSON.stringify({ lb0, lb1, lb2 }));
await page.evaluate(() => document.querySelectorAll('details.lb-sec').forEach(d => d.open = true)); await page.uncheck('[data-hd="1"]'); await page.waitForTimeout(250);
const hid = await page.evaluate(() => ({ h: S.settings.lblHidden.price, lab: [...document.querySelectorAll('#lb-d option')].some(o => o.textContent.includes('مخفي عن الموظفين')) }));
await page.click('#lb-save'); await page.waitForTimeout(150);
const saved = await page.evaluate(() => !!S.settings['lblf_price_' + LBL.design]);
ok('الملصقات: إخفاء تصميم عن الموظفين + حفظ الإعداد', hid.h.includes(1) && hid.lab && saved, JSON.stringify(hid));
await page.evaluate(() => { S.settings.lblHidden = {}; commit(); });
// ===== التسعير: التعديل الجماعي والمقارنة والاعتماد =====
await page.evaluate(() => { location.hash = '#/pricing?t=bulk'; }); await page.waitForSelector('#pm-prev');
const dept0 = await page.evaluate(() => { const d = S.items.find(i => i.unit !== 'خدمة' && num(i.price) > 0).dept; return d; });
await page.click(`[data-sk=depts][data-sv="${dept0}"]`); await page.waitForTimeout(200);
await page.selectOption('#pm-type', 'pct'); await page.waitForTimeout(200);
await page.fill('#pm-val', '10'); await page.fill('#pm-reason', 'اختبار زيادة 10%');
await page.click('#pm-prev'); await page.waitForSelector('table.pcmp tbody tr');
const pv = await page.evaluate(() => ({ rows: PB.rows.length, sel: PB.rows.filter(r => r.sel).length, cost: [...document.querySelectorAll('table.pcmp th')].some(t => t.textContent.includes('التكلفة')), m: [...document.querySelectorAll('table.pcmp th')].some(t => t.textContent.includes('الهامش بعد')), ok: PB.rows.every(r => r.nw === roundPrice(r.cur * 1.1)) }));
await page.click('table.pcmp th.srt[data-k=dp]'); await page.waitForTimeout(100);
ok('التسعير: معاينة المقارنة قبل/بعد مع التكلفة والهامش', pv.rows > 0 && pv.sel > 0 && pv.cost && pv.m && pv.ok, JSON.stringify(pv));
await page.screenshot({ path: path.join(OUT, 'erp-pricing.png'), fullPage: true });
const pick = await page.evaluate(() => { const r = PB.rows.find(r => r.sel); return { id: r.it.id, nw: r.nw, cur: r.cur, n: PB.rows.filter(r => r.sel).length }; });
await page.click('#pv-ok'); await page.waitForSelector('.modal-f .btn.primary'); await page.click('.modal-f .btn.primary');
await page.waitForSelector('.modal-f .btn'); await page.waitForTimeout(150);
await page.click('.modal-f .btn:not(.primary)'); await page.waitForTimeout(400);
const ap = await page.evaluate(p => { const it = item(p.id), b = S.priceBatches[S.priceBatches.length - 1]; return { price: it.price, st: b.status, n: b.rows.length, hist: S.priceHist.some(h => h.itemId === p.id && h.batch === b.no && h.old === p.cur && h.new === p.nw), chg: !!it.priceChangedAt }; }, pick);
ok('التسعير: الاعتماد يطبّق الأسعار ويسجّلها في سجل الأسعار', ap.price === pick.nw && ap.st === 'applied' && ap.n === pick.n && ap.hist && ap.chg, JSON.stringify(ap));
const sch = await page.evaluate(() => { const it = S.items.find(i => i.unit !== 'خدمة' && num(i.price) > 0), p0 = it.price; const b = { id: uid(), no: nextNo('PRC', 4), at: new Date().toISOString(), by: 'test', approvedBy: 'test', effective: addDays(today(), 3), target: 'base', reason: 'مجدول', method: 'ثابت', status: 'scheduled', rows: [{ itemId: it.id, old: p0, new: p0 + 7, cost: it.cost }] }; S.priceBatches.push(b); const n0 = applyDueBatches(); const still = it.price === p0; b.effective = today(); const n1 = applyDueBatches(); return { still, n0, n1, now: it.price === p0 + 7, st: b.status }; });
ok('التسعير: دفعة مجدولة تتطبق في تاريخها فقط', sch.still && sch.n0 === 0 && sch.n1 === 1 && sch.now && sch.st === 'applied', JSON.stringify(sch));
// ===== المحرك: العروض وقوائم الأسعار والهدايا والحدود =====
const eng = await page.evaluate(() => {
  const it = S.items.find(i => isStock(i) && num(i.price) > 50 && i.unit !== 'خدمة'), br = defaultBranch();
  const lim = { seller: discLimit({ role: 'seller' }), bm: discLimit({ role: 'branch_manager' }), gm: discLimit({ role: 'gm' }) };
  const p = { id: uid(), no: 'PRM-T1', name: 'تخفيض اختبار', type: 'pct', value: 10, from: today(), to: addDays(today(), 5), active: true, branches: [], scope: { depts: [it.dept], widths: [], sizes: [] } };
  S.promos.push(p);
  const pf = priceFor(it, { branch: br });
  const fx = { ...p, id: uid(), name: 'سعر ثابت', type: 'fixed', value: r2(it.price * 0.8), scope: { codes: String(it.code) } }; S.promos.push(fx);
  const pf2 = priceFor(it, { branch: br }); fx.active = false;
  const soon = { ...p, id: uid(), name: 'قادم', from: addDays(today(), 2), value: 50 }; S.promos.push(soon);
  const pf3 = priceFor(it, { branch: br });
  const pl = { id: uid(), name: 'الجملة', kind: 'pct', pct: -15, prices: {}, active: true }; S.priceLists.push(pl);
  const c = S.customers[0]; const oldPl = c.priceList; c.priceList = pl.id;
  const lp = priceFor(it, { customerId: c.id, branch: br });
  const ro = { ...p, id: uid(), name: 'قطاعي فقط', value: 30, retailOnly: true }; S.promos.push(ro);
  const lp2 = priceFor(it, { customerId: c.id, branch: br }); const rp2 = priceFor(it, { branch: br }); ro.active = false;
  c.priceList = oldPl;
  const g = S.items.find(i => i.id !== it.id && isStock(i) && !isRollItem(i)) || it;
  const gp = { id: uid(), no: 'PRM-T2', name: 'هدية', type: 'gift', buyQty: 10, giftItemId: g.id, giftQty: 1, from: today(), to: today(), active: true, branches: [], scope: { codes: String(it.code) } }; S.promos.push(gp);
  const W = newDoc('inv'); W.branch = br; W.lines = [{ itemId: it.id, qty: 25, price: it.price, disc: 0 }]; applyPricing(W);
  const gl = W.lines.find(l => l.gift); gp.active = false; applyPricing(W);
  const r = { lim, base: pf.base, p10: pf.price === r2(it.price * 0.9), promoName: pf.promo && pf.promo.name, fixedWins: pf2.price === r2(it.price * 0.8), soonIgnored: pf3.price === r2(it.price * 0.9), list: lp.base === roundPrice(it.price * 0.85), listPromo: lp.price === r2(lp.base * 0.9), retailOnly: lp2.price === lp.price && rp2.price === r2(it.price * 0.7), gift: gl && gl.qty === 2 && gl.disc === 100 && lineTotal(gl) === 0, giftGone: !W.lines.some(l => l.gift), lineDisc: Math.abs(W.lines[0].disc - 10) < 1e-6 };
  S.promos = S.promos.filter(x => x.id !== soon.id && x.id !== ro.id && x.id !== gp.id && x.id !== fx.id); commit(); return r;
});
ok('العروض: نسبة/سعر ثابت/قادم/قطاعي فقط — أقل سعر يفوز', eng.p10 && eng.fixedWins && eng.soonIgnored && eng.retailOnly && eng.lineDisc, JSON.stringify(eng));
ok('قوائم الأسعار: سعر الجملة للعميل المربوط + العرض فوقه', eng.list && eng.listPromo);
ok('اشترِ وخذ: سطر هدية تلقائي مجاني ويختفي بانتهاء العرض', eng.gift && eng.giftGone);
ok('حدود الخصم: البائع 5% · مدير الفرع 15% · المدير العام بدون حد', eng.lim.seller === 5 && eng.lim.bm === 15 && eng.lim.gm === 100, JSON.stringify(eng.lim));
// العرض في نقطة البيع + البيع + التوازن + البطاقة
await page.evaluate(() => { location.hash = '#/pos'; }); await page.waitForSelector('#p-q');
const posItem = await page.evaluate(() => { const p = S.promos.find(x => x.no === 'PRM-T1'); const br = POS.W.branch; const it = S.items.find(i => inScope(p.scope, i) && isStock(i) && !isRollItem(i) && stockQty(i.id, br) >= 2) || S.items.find(i => inScope(p.scope, i) && isStock(i) && stockQty(i.id, br) >= 2); return it && { id: it.id, roll: isRollItem(it), price: it.price }; });
if (posItem) {
  await page.click(`.pos-it[data-id="${posItem.id}"]`);
  if (posItem.roll) { await page.waitForSelector('.modal-b input'); await page.fill('.modal-b input', '2'); await page.click('.modal-f .btn.primary'); }
  await page.waitForTimeout(300);
  const pl = await page.evaluate(() => { const tr = document.querySelector('.pos-ln[data-i="0"]'); return { disc: +tr.querySelector('.p-disc').value, n: S.docs.length }; });
  await page.click('#p-go'); await page.waitForTimeout(700);
  const ms = await page.$('.modal-f .btn.primary'); if (ms) { await ms.click(); await page.waitForTimeout(500); }
  const sold = await page.evaluate(n => { const d = S.docs.filter(x => x.type === 'inv').pop(); const m = document.querySelector('.modal'); return { ok: S.docs.length > n, promo: d.lines[0].promoName, disc: d.lines[0].disc, modal: m ? m.innerText.slice(0, 120) : '', toast: (document.querySelector('.toast') || {}).innerText || '' }; }, pl.n);
  ok('نقطة البيع: العرض ينطبق تلقائياً ويتم البيع', Math.abs(pl.disc - 10) < 0.01 && sold.ok && sold.promo === 'تخفيض اختبار', JSON.stringify({ pl, sold }));
  if (await page.$('.viewer [data-a=close]')) await page.click('.viewer [data-a=close]'); await page.waitForTimeout(200);
} else ok('نقطة البيع: العرض ينطبق تلقائياً ويتم البيع', false, 'لا يوجد صنف برصيد');
await bal('بعد البيع بعرض');
const card = await page.evaluate(() => { const p = S.promos.find(x => x.no === 'PRM-T1'); const it = S.items.find(i => inScope(p.scope, i) && i.unit !== 'خدمة'); const d = labelData({ item: it, qty: 1 }); return { price: d.price, old: d.old, promo: d.promo, exp: r2(it.price * 0.9) }; });
ok('بطاقة السعر: سعر العرض والسعر القديم مشطوب', card.price === card.exp && card.old > card.price && card.promo === 'تخفيض اختبار', JSON.stringify(card));
// حماية التكلفة
const gid = await page.evaluate(() => { const it = S.items.find(i => isStock(i) && num(i.cost) > 5 && !isRollItem(i)); const W = newDoc('inv'); W.lines = [{ itemId: it.id, qty: 1, price: r2(it.cost * 0.5), disc: 0, promoDisc: 0 }]; window.__g = pricingGuard(W); return it.name; });
await page.waitForSelector('.modal .pre'); const gtxt = await page.textContent('.modal .pre');
await page.click('.modal-f .btn:not(.primary)'); const gres = await page.evaluate(() => window.__g);
ok('حماية التكلفة: البيع تحت التكلفة يوقف ويطلب تأكيد', gtxt.includes('تحت التكلفة') && gtxt.includes(gid) && gres === false);
// تقارير التسعير
const qr = await page.evaluate(() => REPORTS.filter(r => r.cat === 'التسعير والعروض').map(r => { try { const o = r.run({ from: '2000-01-01', to: today(), b: '' }); return r.id + ':' + o.rows.length; } catch (e) { return r.id + ':ERR ' + e.message; } }));
ok('تقارير التسعير والعروض (' + qr.length + ')', qr.length >= 9 && !qr.some(x => x.includes('ERR')) && qr.find(x => x.startsWith('q-pricecmp')).split(':')[1] > 0, qr.join(' '));
await page.evaluate(() => { location.hash = '#/pricing?t=alerts'; }); await page.waitForTimeout(300); await page.screenshot({ path: path.join(OUT, 'erp-pricing-alerts.png'), fullPage: true });
await page.evaluate(() => { location.hash = '#/pricing?t=promos'; }); await page.waitForTimeout(300); await page.screenshot({ path: path.join(OUT, 'erp-promos.png') });
await page.click('#pr-new'); await page.waitForSelector('#pp-name'); await page.fill('#pp-name', 'بواقي الرولات'); await page.selectOption('#pp-type', 'leftover'); await page.waitForSelector('#pp-left');
await page.fill('#pp-val', '25'); await page.click('#pp-scp [data-sk=depts]'); await page.waitForTimeout(100); const ppn = await page.textContent('#pp-n');
await page.click('.modal-f .btn.primary'); await page.waitForTimeout(300);
const npr = await page.evaluate(() => { const p = S.promos.find(x => x.name === 'بواقي الرولات'); return p && { t: p.type, v: p.value, m: p.leftoverM, d: p.scope.depts.length, no: p.no }; });
ok('العروض: إنشاء عرض «بواقي الرولات» من الشاشة', npr && npr.t === 'leftover' && npr.v === 25 && npr.m === 6 && npr.d === 1 && /يشمل \d+/.test(ppn), JSON.stringify(npr) + ' ' + ppn);
await page.screenshot({ path: path.join(OUT, 'erp-promos.png') });
// P6: محرك العروض المتقدم
const p6 = await page.evaluate(() => {
  const keep = JSON.stringify({ promos: S.promos, loyalty: S.settings.loyalty });
  const its = S.items.filter(i => isStock(i) && !isRollItem(i) && num(i.price) > 20 && !S.promos.some(p => p.active && inScope(p.scope, i))).slice(0, 3);
  const [a, b, c] = its; const codes = its.map(i => i.code).join(',');
  const cu = S.customers.find(x => !x.cash);
  const base = { from: today(), to: today(), active: true, branches: [], scope: { codes }, prio: 0 };
  const mk = (extra, lines, w = {}) => { S.promos = JSON.parse(keep).promos.concat(extra.map((e, i) => ({ id: 'tp' + i, no: 'TP' + i, name: 'ت' + i, ...base, ...e }))); const W = newDoc('inv'); Object.assign(W, w); W.lines = lines.map(([it, q]) => ({ itemId: it.id, qty: q, price: it.price, disc: 0, promoDisc: 0 })); applyPricing(W); return { W, sub: r2(sum(W.lines, l => num(l.qty) * num(l.price))), net: r2(sum(W.lines, l => lineGross(l) * (1 - num(l.disc) / 100))) }; };
  const out = {};
  // BOGO: اشتر 1 وخذ 1 — الأرخص مجاناً
  let r = mk([{ type: 'bxgy', buyQty: 1, getQty: 1 }], [[a, 1], [b, 1]]);
  out.bogo = Math.abs((r.sub - r.net) - Math.min(a.price, b.price)) < 0.05;
  // الثانية بخصم 50%
  r = mk([{ type: 'nth', buyQty: 1, getQty: 1, value: 50 }], [[a, 2]]);
  out.nth = Math.abs((r.sub - r.net) - a.price * 0.5) < 0.05;
  // باقة: أي 3 بسعر ثابت
  const bp = r2((a.price + b.price + c.price) * 0.7);
  r = mk([{ type: 'bundle', buyQty: 3, value: bp }], [[a, 1], [b, 1], [c, 1]]);
  out.bundle = Math.abs(r.net - bp) < 0.05;
  // خصم الفاتورة عند حد شراء
  r = mk([{ type: 'cart', value: 10, minSpend: 1, scope: {} }], [[a, 1]]);
  out.cart = Math.abs(r.net - a.price * 0.9) < 0.05;
  r = mk([{ type: 'cart', value: 10, minSpend: a.price * 5, scope: {} }], [[a, 1]]);
  out.cartMin = Math.abs(r.net - a.price) < 0.01;
  // الشرائح
  r = mk([{ type: 'tier', tiers: [{ min: 2, pct: 5 }, { min: 5, pct: 15 }] }], [[a, 5]]);
  out.tier = Math.abs(r.W.lines[0].promoDisc - 15) < 0.01;
  // كوبون صحيح وخاطئ
  r = mk([{ type: 'coupon', code: 'SAVE20', value: 20, scope: {} }], [[a, 1]], { coupon: 'save20' });
  out.coupon = Math.abs(r.net - a.price * 0.8) < 0.05 && !r.W.couponErr;
  r = mk([{ type: 'coupon', code: 'SAVE20', value: 20, scope: {} }], [[a, 1]], { coupon: 'XXX' });
  out.couponBad = !!r.W.couponErr && Math.abs(r.net - a.price) < 0.01;
  r = mk([{ type: 'coupon', code: 'BIG', value: 20, minSpend: 999999, scope: {} }], [[a, 1]], { coupon: 'BIG' });
  out.couponMin = /حد شراء/.test(r.W.couponErr || '');
  // بانتظار الاعتماد = لا يطبق
  r = mk([{ type: 'cart', value: 10, minSpend: 0, scope: {}, approval: 'pending' }], [[a, 1]]);
  out.pending = Math.abs(r.net - a.price) < 0.01;
  // الأولوية + عدم التجميع: الأعلى أولوية فقط
  r = mk([{ type: 'cart', value: 10, minSpend: 0, scope: {}, prio: 1 }, { type: 'cart', value: 30, minSpend: 0, scope: {}, prio: 5 }], [[a, 1]]);
  out.prio = Math.abs(r.net - a.price * 0.7) < 0.05;
  r = mk([{ type: 'cart', value: 10, minSpend: 0, scope: {}, stack: true }, { type: 'cart', value: 10, minSpend: 0, scope: {}, stack: true }], [[a, 1]]);
  out.stack = Math.abs(r.net - a.price * 0.81) < 0.05;
  // أيام العرض
  const dow = new Date(today() + 'T12:00:00').getDay();
  r = mk([{ type: 'cart', value: 10, minSpend: 0, scope: {}, days: [(dow + 1) % 7] }], [[a, 1]]);
  out.days = Math.abs(r.net - a.price) < 0.01;
  // استرداد نقدي يعلّم الفاتورة
  r = mk([{ type: 'cashback', value: 50, minSpend: 1, scope: {} }], [[a, 1]], { partner: cu.id });
  out.cashback = r.W.cashbackPromo === 'tp0';
  // حد الاستخدام: maxUses=0 مقابل استخدامات موجودة
  out.valTxt = promoValTxt({ type: 'bxgy', buyQty: 2, getQty: 1 }).includes('2');
  S.promos = JSON.parse(keep).promos; S.settings.loyalty = JSON.parse(keep).loyalty; if (S.settings.loyalty === undefined) delete S.settings.loyalty;
  return out;
});
ok('العروض المتقدمة: BOGO/الثانية بخصم/الباقة/الشرائح', p6.bogo && p6.nth && p6.bundle && p6.tier, JSON.stringify(p6));
ok('العروض المتقدمة: خصم الفاتورة بحد شراء + الكوبونات وأخطاؤها', p6.cart && p6.cartMin && p6.coupon && p6.couponBad && p6.couponMin, JSON.stringify(p6));
ok('العروض المتقدمة: الاعتماد، الأولوية، التجميع، أيام العرض، الاسترداد النقدي', p6.pending && p6.prio && p6.stack && p6.days && p6.cashback && p6.valTxt, JSON.stringify(p6));
// ترحيل فاتورة بكوبون + استرداد: القيود متوازنة وتصدر قسيمة
const p6b = await page.evaluate(() => {
  const keep = JSON.stringify(S.promos);
  const br = activeBranches()[0].id;
  const it = S.items.find(i => isStock(i) && !isRollItem(i) && num(i.price) > 20 && stockQty(i.id, br) >= 1 && !S.promos.some(p => p.active && inScope(p.scope, i)));
  const cu = S.customers.find(x => !x.cash);
  S.promos.push({ id: 'tpc', no: 'TPC', name: 'كوبون ت', type: 'coupon', code: 'TST15', value: 15, from: today(), to: today(), active: true, branches: [], scope: {} });
  S.promos.push({ id: 'tpk', no: 'TPK', name: 'استرداد ت', type: 'cashback', value: 25, minSpend: 1, validDays: 30, stack: true, from: today(), to: today(), active: true, branches: [], scope: {} });
  const W = newDoc('inv'); W.branch = br; W.partner = cu.id; W.coupon = 'TST15'; W.method = 'credit'; W.paid = 0; W.date = today();
  W.lines = [{ itemId: it.id, qty: 1, price: it.price, disc: 0, promoDisc: 0 }]; applyPricing(W);
  const n = S.docs.length; let err = '';
  W.id = uid(); W.status = 'draft'; S.docs.push(W); try { postDoc(W); } catch (e) { err = e.message; }
  const d = S.docs[S.docs.length - 1];
  const tb = sum(S.journals || [], j => sum(j.lines || [], l => num(l.dr) - num(l.cr)));
  const cb = d && d.cashbackCode && S.promos.find(p => p.code === d.cashbackCode);
  const used = promoUsage({ id: 'tpc' }).uses;
  if (d && d.type === 'inv' && S.docs.length > n) { try { cancelDoc(d, 'اختبار'); } catch (e) {} }
  S.promos = JSON.parse(keep); commit();
  return { err, posted: S.docs.length > n, disc: d && Math.abs(d.lines[0].disc - 15) < 0.01, cb: !!cb && cb.forCust === cu.id && cb.value === 25, used, tb: Math.abs(tb) < 0.01 };
});
ok('العروض: ترحيل فاتورة بكوبون يصدر قسيمة استرداد للعميل والقيود متوازنة', p6b.posted && p6b.disc && p6b.cb && p6b.used >= 1 && p6b.tb, JSON.stringify(p6b));
const bcx = await page.evaluate(() => { const a = { id: uid(), code: '06-123-200300NAV', name: 'ت1', dept: 'قطع سجاد', unit: 'قطعة', price: 1, cost: 1 }, b = { id: uid(), code: '06-124-B7-200300RED', name: 'ت2', dept: 'قطع سجاد', unit: 'قطعة', price: 1, cost: 1 }; S.items.push(a, b); const ea = itemEan(a), eb = itemEan(b), pa = parseScan(ea), pb = parseScan(eb), pc = parseScan(pieceEan(b, 2.5)); const all = new Set(S.items.map(i => itemEan(i))); const r = { diff: ea !== eb, a: pa && pa.item.id === a.id, b: pb && pb.item.id === b.id, piece: pc && pc.item.id === b.id && pc.qty === 2.5, uniq: all.size === S.items.length }; S.items.splice(-2); return r; });
ok('الباركود الداخلي فريد لكل صنف حتى لو تشابهت آخر أرقام رقم الصنف', bcx.diff && bcx.a && bcx.b && bcx.piece && bcx.uniq, JSON.stringify(bcx));
const icp = await page.evaluate(() => { const P = c => parseItemCode(c); const a = P('06-123-200300NAV'), b = P('06-123-B7-300200'), c = P('06-200-400'), d = P('06-123-20030'), e = P('ABC-1'), f0 = P('11-123-400'); S.settings.deptCodes = { '11': 'موكيت سادة' }; const f1 = P('11-123-400'); const o = { code: '11-500-0366GRY', unit: 'متر' }; applyItemCode(o); delete S.settings.deptCodes;
  return { a: a.kind === 'piece' && a.size === '200×300' && a.area === 6 && a.color === 'NAV' && a.dept === 'قطع سجاد' && a.group === '06-123', b: b.model === 'B7' && b.size === '200×300', c: c.kind === 'roll' && c.width === 4, d: d.kind === 'odd', e: e === null, f: f0.dept === '' && f1.dept === 'موكيت سادة', o: o.unit === 'م طولي' && o.width === 3.66 && o.color === 'رمادي' && o.dept === 'موكيت سادة' }; });
ok('تفكيك رقم الصنف: قطعة/رول/موديل/لون/قسم/وحدة النظام السابق', Object.values(icp).every(Boolean), JSON.stringify(icp));
const mus = await page.evaluate(() => { const p = parseItemCode('07-100-070120GRN'); const i = S.accounts.findIndex(a => a.code === '11410002'); const had = i >= 0; if (had) S.accounts.splice(i, 1); const n = ensureCoaAccounts(); return { dept: p.dept, size: p.size, inv: DL('مصليات', 'inv'), sales: DL('مصليات', 'sales'), had, n, back: !!acc('11410002'), inDepts: DEPTS.includes('مصليات') }; });
ok('قسم «مصليات» (رمز 07) بحسابات مخزون ومبيعات وتكلفة خاصة + إضافة الحسابات الناقصة للبيانات القائمة', mus.dept === 'مصليات' && mus.size === '70×120' && mus.inv === '11410002' && mus.sales === '41110002' && mus.n === 1 && mus.back && mus.inDepts, JSON.stringify(mus));
await page.evaluate(() => { location.hash = '#/settings?tab=itemcode'; }); await page.waitForSelector('#ic-try'); await page.fill('#ic-try', '06-123-B7-300200NAV'); await page.waitForTimeout(150);
const ict = await page.textContent('#ic-out');
ok('شاشة ترميز الأصناف: تجربة رقم', ict.includes('200×300') && ict.includes('B7') && ict.includes('كحلي'), ict.slice(0, 120));
await page.screenshot({ path: path.join(OUT, 'erp-itemcode.png') });
// شاشة الصنف: بناء الرقم من القوائم
const lastOv = () => page.locator('.modal-ov').last();
await page.evaluate(() => { itemModal(); }); await page.waitForSelector('#ib-dept');
await page.selectOption('#ib-dept', 'قطع سجاد'); await page.fill('#ib-grp', '321'); await page.selectOption('#ib-kind', 'piece'); await page.fill('#ib-w', '230'); await page.fill('#ib-l', '160'); await page.fill('#ib-col', 'red');
const ib1 = await page.evaluate(() => ({ code: $('.modal [name=code]').value, size: $('.modal [name=size]').value, unit: $('.modal [name=unit]').value, dlock: $('.modal [name=dept]').disabled, sum: $('#ib-sum').textContent, sug: $('#ib-sug').textContent }));
await page.fill('.modal [name=name]', 'سجاد مبني'); await page.fill('.modal [name=price]', '450'); await page.click('.modal-f .btn.primary'); await page.waitForTimeout(250);
const ib1s = await page.evaluate(() => { const i = itemByCode('06-321-160230RED'); return i && { dept: i.dept, area: i.area, color: i.color, unit: i.unit, group: i.group }; });
ok('شاشة الصنف: بناء الرقم من القوائم يعبّي الرقم والمقاس والوحدة ويقفل القسم', ib1.code === '06-321-160230RED' && ib1.size === '160×230' && ib1.unit === 'قطعة' && ib1.dlock && ib1.sum.includes('3.68') && ib1s && ib1s.area === 3.68 && ib1s.color === 'أحمر' && ib1s.dept === 'قطع سجاد', JSON.stringify({ ib1, ib1s }));
await page.evaluate(() => { itemModal(); }); await page.waitForSelector('#ib-dept');
await page.fill('.modal [name=code]', '06-321-1-200'); await page.dispatchEvent('.modal [name=code]', 'input');
const ib2 = await page.evaluate(() => ({ grp: $('#ib-grp').value, mod: $('#ib-mod').value, kind: $('#ib-kind').value, w: $('#ib-w').value, width: $('.modal [name=width]').value, ro: $('.modal [name=width]').readOnly, unit: $('.modal [name=unit]').value }));
ok('شاشة الصنف: كتابة الرقم تعبّي القوائم والحقول (رول عرض 2 م)', ib2.grp === '321' && ib2.mod === '1' && ib2.kind === 'roll' && ib2.w === '200' && ib2.width === '2' && ib2.ro && ib2.unit === 'م طولي', JSON.stringify(ib2));
await page.fill('.modal [name=code]', 'ZZ-9'); await page.dispatchEvent('.modal [name=code]', 'input'); await page.fill('.modal [name=name]', 'بدون ترميز');
await page.click('.modal-f .btn.primary'); await page.waitForTimeout(200);
const askd = await lastOv().textContent(); await lastOv().locator('.modal-f .btn:not(.primary)').click(); await page.waitForTimeout(200);
const ib3 = await page.evaluate(() => ({ saved: !!itemByCode('ZZ-9'), open: !!$('#ib-dept') }));
ok('شاشة الصنف: رقم بدون ترميز يسأل قبل الحفظ', askd.includes('ما يطابق صيغة الترميز') && !ib3.saved && ib3.open, JSON.stringify(ib3));
await page.selectOption('#ib-dept', 'المشاريع'); await page.waitForSelector('#ib-dc'); await page.fill('#ib-dc', '22'); await page.fill('#ib-grp', '100'); await page.fill('#ib-mod', ''); await page.selectOption('#ib-kind', 'roll'); await page.fill('#ib-w', '200');
await page.click('.modal-f .btn.primary'); await page.waitForTimeout(250);
const ib4 = await page.evaluate(() => { const i = itemByCode('22-100-200'); const dc = (S.settings.deptCodes || {})['22']; return { dept: i && i.dept, width: i && i.width, dc, code: ($('.modal [name=code]') || {}).value, toast: [...document.querySelectorAll('.toast')].map(t => t.textContent).slice(-2) }; });
ok('شاشة الصنف: تعريف رمز قسم جديد من الشاشة (للمدير)', ib4.dept === 'المشاريع' && ib4.width === 2 && ib4.dc === 'المشاريع', JSON.stringify(ib4));
await page.evaluate(() => document.querySelectorAll('.modal-ov').forEach(o => o.remove()));
const dupBefore = await page.evaluate(() => { const i = itemByCode('22-100-200') || itemByCode('06-321-160230RED'); itemModal(i); return i.code; }); await page.waitForSelector('#ib-dept');
await page.fill('.modal [name=code]', dupBefore === '06-321-160230RED' ? '1001' : '06-321-160230RED'); await page.click('.modal-f .btn.primary'); await page.waitForTimeout(200);
const dupAfter = await page.evaluate(c => { const r = itemByCode(c); return r ? r.code : 'MISSING'; }, dupBefore);
await page.click('.modal .x');
ok('تعديل صنف برقم مكرر: يُرفض والصنف يبقى بدون تغيير', dupAfter === dupBefore, dupAfter);
await page.evaluate(() => { delete S.settings.deptCodes['22']; commit(); });
const aik = await page.evaluate(() => FORMS.find(f => f.effect === 'additem').key);
await page.evaluate(k => { location.hash = '#/form/' + k; }, aik); await page.waitForSelector('#ff');
const aiCode = await page.evaluate(k => { const f = formDef(k); return f.fields.find(x => x.label === 'رقم الصنف').k; }, aik);
await page.fill(`[name="${aiCode}"]`, '06-555-080150BLU'); await page.dispatchEvent(`[name="${aiCode}"]`, 'input');
const ai = await page.evaluate(k => { const f = formDef(k), v = l => document.querySelector(`[name="${f.fields.find(x => x.label === l).k}"]`).value; return { dept: v('القسم'), color: v('اللون'), unit: v('الوحدة'), sum: document.querySelector('#ai-sum').textContent }; }, aik);
ok('نموذج «طلب إضافة صنف»: الرقم يعبّي القسم واللون والوحدة', ai.dept === 'قطع سجاد' && ai.color === 'أزرق' && ai.unit === 'قطعة' && ai.sum.includes('1.2'), JSON.stringify(ai));
// ===== دليل الحسابات الجديد (المرحلة 1) =====
const coa = await page.evaluate(() => {
  const bad = S.journals.flatMap(j => j.lines).filter(l => !/^\d{8}$/.test(l.acc) || !acc(l.acc));
  const byInv = {}; for (const m of S.moves) { const a = DL((item(m.itemId) || {}).dept, 'inv'); byInv[a] = (byInv[a] || 0) + mval(m); }
  for (const d of docsOf('trf', d => d.status === 'sent' && !d.transitJe)) for (const l of d.lines) { const a = DL((item(l.itemId) || {}).dept, 'inv'); byInv[a] = (byInv[a] || 0) + num(l.qty) * num(l.cost); }
  const deptDiff = invAccs().map(a => [a, r2(accBalance(a) - (byInv[a] || 0))]).filter(x => Math.abs(x[1]) > 1);
  const sales = [...new Set(S.journals.flatMap(j => j.lines).filter(l => /^41/.test(l.acc)).map(l => l.acc))];
  return { bad: bad.length, sample: bad.slice(0, 3).map(l => l.acc), deptDiff, sales: sales.length, ver: S.settings.coaVer, n: postable().length };
});
ok('الدليل الجديد: كل سطور القيود على حسابات 8 خانات موجودة', coa.bad === 0 && coa.ver === 2, JSON.stringify(coa));
ok('المخزون لكل قسم = قيمة حركات أصنافه (حساب مخزون لكل قسم)', !coa.deptDiff.length && coa.sales >= 3, JSON.stringify(coa.deptDiff) + ' أقسام مبيعات: ' + coa.sales);
// ===== المرحلة 2: الطريق، إعادة التقييم، المخصص، القفل =====
const ph2 = await page.evaluate(() => {
  const P = d => { d.id = uid(); d.status = 'draft'; S.docs.push(d); postDoc(d); return d; };
  const rep = id => REPORTS.find(r => r.id === id).run({});
  const kd = () => r2(invBalance() - moveValue() - transitValue());
  const wh = S.branches.find(b => b.code === 'WH').id, br = S.branches.find(b => b.id !== wh && b.code !== 'WH').id, out = {};
  const t0 = accBalance(L('transit')), d0 = kd(); out.d0 = d0;
  const it = { id: uid(), code: '06-777-100150', name: 'قطعة اختبار المرحلة 2', dept: 'قطع سجاد', unit: 'قطعة', price: 115, cost: 0 }; S.items.push(it);
  const s = { id: uid(), no: nextNo('S', 4), name: 'مورد المرحلة 2', terms: 30 }; S.suppliers.push(s);
  const grn = P({ type: 'grn', date: today(), branch: wh, partner: s.id, lines: [{ itemId: it.id, qty: 10, price: 80 }] });
  // فاتورة بسعر أعلى من الاستلام: 10 × 90 بدل 80 ← +100 على المخزون (كله موجود)
  const bill = P({ type: 'bill', date: today(), branch: wh, partner: s.id, lines: remainingLines(grn, 'bill').map(l => ({ ...l, price: 90 })) });
  out.cost = it.cost; out.billDiff = kd(); out.pd = r2(sum(S.journals.filter(j => bill.jeIds.includes(j.id)).flatMap(j => j.lines).filter(l => l.acc === L('priceDiff')), l => l.dr - l.cr));
  const tr = P({ type: 'trf', date: today(), branch: wh, toBranch: br, lines: [{ itemId: it.id, qty: 4 }] });
  out.transit = r2(accBalance(L('transit')) - t0); out.sentDiff = kd();
  receiveTransfer(tr); out.transitAfter = r2(accBalance(L('transit')) - t0); out.recvDiff = kd();
  out.stockVal = r2(sum(S.moves.filter(m => m.itemId === it.id), m => mval(m)));
  // المخصص: سعر بيع 115 شامل ← 100 قبل الضريبة ← NRV 90 (تكلفة البيع 10%) والتكلفة 90 ← صفر؛ نخفض السعر لـ 69 ← 60 ← NRV 54 ← مخصص (90−54)×10 = 360
  it.price = 69; const m = monthOf(today());
  const n1 = runNrv(m); out.nrv1 = n1.delta; out.prov = accBalance(L('nrvProv'));
  try { runNrv(m); out.dup = 'سُمح'; } catch (e) { out.dup = 'مُنع'; }
  out.nrvRep = rep('i-nrv').kpis.map(k => k.v); out.nrvM = m;
  // القفل
  setLock(addDays(today(), -1)); out.locked = S.settings.lockTo;
  try { postJE({ date: addDays(today(), -2), memo: 'اختبار القفل', lines: [{ acc: L('cash'), dr: 1 }, { acc: L('miscExp'), cr: 1 }] }); out.lockPost = 'سُمح'; } catch (e) { out.lockPost = 'مُنع: ' + e.message.slice(0, 20); }
  try { runNrv(monthOf(addDays(today(), -40))); out.lockNrv = 'سُمح'; } catch (e) { out.lockNrv = e.message.slice(0, 25); }
  try { setLock(today()); out.future = 'سُمح'; } catch (e) { out.future = 'مُنع'; }
  setLock(''); out.unlocked = S.settings.lockTo;
  commit(); return out;
});
ok('التحويل: قيد إرسال على «بضاعة في الطريق» والمطابقة صفر', ph2.transit === 360 && Math.abs(ph2.sentDiff - ph2.d0) < 0.02, JSON.stringify(ph2));
ok('فاتورة مورد بسعر أعلى: يعدّل تكلفة المخزون الموجود (لا فروقات أسعار) والمطابقة صفر', ph2.cost === 90 && ph2.pd === 0 && Math.abs(ph2.billDiff - ph2.d0) < 0.02 && ph2.stockVal === 900, JSON.stringify(ph2));
ok('استلام التحويل: يقفل حساب الطريق والمطابقة صفر', ph2.transitAfter === 0 && Math.abs(ph2.recvDiff - ph2.d0) < 0.02, JSON.stringify(ph2));
ok('مخصص انخفاض المخزون: 360 ومنع التكرار والتقرير مطابق', ph2.nrv1 === 360 && ph2.prov === -360 && ph2.dup === 'مُنع' && ph2.nrvRep[2].startsWith('0.00'), JSON.stringify(ph2));
ok('قفل الفترة: يمنع الترحيل بتاريخ مقفل ولا يقبل اليوم', ph2.locked && ph2.lockPost.startsWith('مُنع') && ph2.future === 'مُنع' && ph2.unlocked === '', JSON.stringify(ph2));
await bal('بعد قيود المرحلة 2');
const pinAr = await page.evaluate(async () => { const u = {}; await setPin(u, '١٢٣٤'); return { ok: pinOk('٢٥٨٠') && pinOk('۲۵۸۰') && !pinOk('١٢٣') && !pinOk('١٢٣٤'), same: await checkPin(u, '1234'), ar: await checkPin(u, '١٢٣٤'), wrong: await checkPin(u, '1235') }; });
ok('الرقم السري يقبل الأرقام العربية ويطابق الإنجليزية', pinAr.ok && pinAr.same && pinAr.ar && !pinAr.wrong, JSON.stringify(pinAr));
// ===== المرحلة 3: التشغيلة، المواقع، الحجز =====
const ph3 = await page.evaluate(() => {
  const P = d => { d.id = uid(); d.status = 'draft'; S.docs.push(d); postDoc(d); return d; };
  const wh = S.branches.find(b => b.code === 'WH').id, br = S.branches.find(b => b.id !== wh && b.code !== 'WH').id, out = {};
  const it = { id: uid(), code: '01-888-400NAV', name: 'موكيت اختبار المرحلة 3', dept: 'موكيت سادة', unit: 'م طولي', width: 4, price: 60, cost: 0 }; S.items.push(it);
  const s = S.suppliers[0];
  const g = P({ type: 'grn', date: today(), branch: wh, partner: s.id, lines: [{ itemId: it.id, qty: 50, price: 30, rolls: '30,20', lot: 'L1', loc: 'a-01-1' }, { itemId: it.id, qty: 40, price: 30, rolls: '40', lot: 'L2' }] });
  const rs = S.rolls.filter(r => r.itemId === it.id);
  out.lots = rs.map(r => r.lot).join(','); out.loc = rs.filter(r => r.loc).map(r => r.loc).join(',');
  try { setRollLoc(rs[0], 'BAD'); out.badLoc = 'قُبل'; } catch (e) { out.badLoc = 'رُفض'; }
  // تشغيلة مفضّلة: أول سطر من L2 ← الاقتراح للسطر الثاني من L2
  const r40 = rs.find(r => r.lot === 'L2'), lines = [{ itemId: it.id, qty: 10, rollId: r40.id }, { itemId: it.id, qty: 5 }];
  const sg = suggestRoll(it.id, wh, 5, { [r40.id]: 10 }, { lot: docLot(lines, it.id, 1) }); out.sameLot = sg && roll(sg.roll.id).lot;
  const mix = validateStockOut({ type: 'trf', lines: [{ itemId: it.id, qty: 5, rollId: r40.id }, { itemId: it.id, qty: 5, rollId: rs.find(r => r.lot === 'L1').id }] }, wh);
  out.mixWarn = mix.warns.some(w => w.includes('تشغيلات مختلفة'));
  // الحجز
  const [cA, cB] = S.customers.filter(c => !c.cash);
  reserveRoll(rs[0], { partner: cA.id, until: addDays(today(), 3) });
  const vB = validateStockOut({ type: 'inv', partner: cB.id, lines: [{ itemId: it.id, qty: 2, rollId: rs[0].id }] }, wh); out.blockOther = vB.errs.some(e => e.includes('محجوز'));
  out.sugSkip = (suggestRoll(it.id, wh, 29, {}, { partner: cB.id }) || {}).roll?.id !== rs[0].id;
  const inv = P({ type: 'inv', date: today(), branch: wh, partner: cA.id, method: 'cash', paid: 1e9, lines: [{ itemId: it.id, qty: 2, price: 60, rollId: rs[0].id }] });
  out.released = !rs[0].res; out.st = rollStatus(rs[1]);
  rs[1].damaged = true; out.dmg = validateStockOut({ type: 'trf', lines: [{ itemId: it.id, qty: 1, rollId: rs[1].id }] }, wh).errs.some(e => e.includes('تالف')); rs[1].damaged = false;
  // أمر بيع ← حجز رولات ← الإلغاء يفك
  const so = P({ type: 'so', date: today(), branch: wh, partner: cB.id, expected: addDays(today(), 5), lines: [{ itemId: it.id, qty: 35, price: 60 }] });
  const rr = reserveForSO(so); out.soRes = rr.n; out.soResM = r3(sum(S.rolls.filter(r => r.res && r.res.soId === so.id), r => rollRemaining(r.id)));
  cancelDoc(so, 'اختبار'); out.soRel = !S.rolls.some(r => r.res && r.res.soId === so.id);
  out.trace = REPORTS.find(r => r.id === 'i-roll-trace').run({ text: rs[0].no }).rows.length;
  commit(); return out;
});
ok('التشغيلة والموقع يُسجلان عند الاستلام، والموقع بصيغة منطقة-صف-رف', ph3.lots.split(',').sort().join() === 'L1,L1,L2' && ph3.loc === 'A-01-1,A-01-1' && ph3.badLoc === 'رُفض', JSON.stringify(ph3));
ok('اقتراح الرول من نفس التشغيلة + تنبيه خلط التشغيلات', ph3.sameLot === 'L2' && ph3.mixWarn, JSON.stringify(ph3));
ok('الحجز: يمنع البيع لعميل آخر، ويتخطاه الاقتراح، وينفك بعد البيع لصاحبه', ph3.blockOther && ph3.sugSkip && ph3.released, JSON.stringify(ph3));
ok('الرول التالف ممنوع، وحجز أمر البيع ينفك بإلغائه', ph3.dmg && ph3.soRes >= 1 && ph3.soResM >= 35 && ph3.soRel && ph3.trace >= 2, JSON.stringify(ph3));
// ===== المرحلة 4: إعادة العد وABC =====
const ph4 = await page.evaluate(() => {
  const wh = S.branches.find(b => b.code === 'WH').id, out = {};
  const c = { id: uid(), no: nextNo('CNT', 4), branch: wh, dept: 'موكيت سادة', blind: true, status: 'open', createdAt: new Date().toISOString(), by: me().name, snap: countSnapshot(wh, 'موكيت سادة'), counted: {}, entries: [], extra: [] };
  S.counts.push(c);
  for (const sn of c.snap) c.counted[sn.key] = sn.book;
  const k = c.snap.find(x => x.rollId && x.book > 10).key; c.counted[k] = 1;
  out.n = requestRecount(c); out.cleared = c.counted[k] == null && c.first[k] === 1;
  c.counted[k] = c.snap.find(x => x.key === k).book; out.after = countRows(c).filter(overLimit).length;
  c.status = 'cancelled';
  const abc = abcClass({ to: today() }); out.cls = [...new Set(abc.filter(r => r.v > 0).map(r => r.cls))].sort().join('');
  const due = abcDue(wh); out.due = due.length; out.abcSnap = countSnapshot(wh, '', { abc: true }).length; out.zone = countSnapshot(wh, '', { zone: 'A-01' }).length;
  commit(); return out;
});
ok('إعادة العد: الفروقات فوق الحد تُفرّغ ويُحفظ العد الأول', ph4.n >= 1 && ph4.cleared && ph4.after === 0, JSON.stringify(ph4));
ok('الجرد الدوري ABC والمنطقة: لقطة بالمستحق فقط وبالرف', ph4.cls.includes('A') && ph4.due > 0 && ph4.abcSnap > 0 && ph4.zone >= 1, JSON.stringify(ph4));
// ===== المرحلة 5: التكاليف الإضافية، إقفال السنة، رفض الترحيل، كل التقارير بالفلاتر =====
const ph5 = await page.evaluate(() => {
  const P = d => { d.id = uid(); d.status = 'draft'; S.docs.push(d); postDoc(d); return d; };
  const wh = S.branches.find(b => b.code === 'WH').id, out = {}, kd = () => r2(invBalance() - moveValue() - transitValue()), d0 = kd();
  const it = { id: uid(), code: '06-999-100150', name: 'قطعة التكاليف الإضافية', dept: 'قطع سجاد', unit: 'قطعة', price: 230, cost: 0 }; S.items.push(it);
  const g = P({ type: 'grn', date: today(), branch: wh, partner: S.suppliers[0].id, lines: [{ itemId: it.id, qty: 10, price: 100 }] });
  landedCost(g, { amount: 100, basis: 'value', credit: L('ap'), partner: S.suppliers[0].id, memo: 'شحن' });
  out.cost = it.cost; out.recon = r2(kd() - d0); out.landedRep = REPORTS.find(r => r.id === 'p-landed').run({}).rows.length;
  // إقفال السنة الماضية
  const y = String(+yearOf(today()) - 1), b = S.branches[0].id;
  postJE({ date: y + '-06-15', memo: 'إيراد سنة سابقة', branch: b, lines: [{ acc: branchCash(b), dr: 1000 }, { acc: L('otherRev'), cr: 1000 }] });
  const before = incomeStatement({ from: y + '-01-01', to: y + '-12-31' }).net;
  const r = closeYear(y); out.result = r.result; out.isAfter = incomeStatement({ from: y + '-01-01', to: y + '-12-31' }).net === before;
  out.pnlZero = trialBalance({ to: y + '-12-31' }).filter(t => ['R', 'X'].includes((acc(t.acc) || {}).type)).every(t => Math.abs(t.bdr - t.bcr) < 0.01);
  try { closeYear(y); out.dup = 'سُمح'; } catch (e) { out.dup = 'مُنع'; }
  // محاولة ترحيل بفترة مقفلة تُسجّل
  setLock(addDays(today(), -1)); try { postJE({ date: addDays(today(), -3), memo: 'محاولة', lines: [{ acc: L('miscExp'), dr: 1 }, { acc: branchCash(b), cr: 1 }] }); } catch (e) { } setLock('');
  out.rej = REPORTS.find(r => r.id === 'c-lock').run({}).rows.some(x => x.action.startsWith('ترحيل مرفوض'));
  out.close = REPORTS.find(r => r.id === 'c-close-list').run({ month: monthOf(today()) }).rows.length;
  // كل التقارير بعدة فلاتر
  const bad = [], combos = [{ from: '2000-01-01', to: today(), b: '' }, { from: '', to: today(), b: wh, item: it.id, n: '5', text: 'A', opt: 'A', dept: 'قطع سجاد' }, { from: monthOf(today()) + '-01', to: today(), b: S.branches[1].id, month: monthOf(today()), year: yearOf(today()) }];
  for (const rp of REPORTS) for (const F0 of combos) { const F = { from: '', to: today(), b: '', item: '', account: '', customer: '', supplier: '', month: monthOf(today()), year: yearOf(today()), days: '', dept: '', list: '', cc: '', project: '', text: '', n: '', user: '', opt: '', ...F0 }; try { const o = rp.run(F); const txt = JSON.stringify(o.rows.slice(0, 50)) + JSON.stringify(o.kpis || []); if (/undefined|NaN|null,"/.test(txt.replace(/"[a-z]+":null/g, ''))) bad.push(rp.id + ':' + (txt.match(/.{0,30}(undefined|NaN).{0,20}/) || [''])[0]); } catch (e) { bad.push(rp.id + ' ERR ' + e.message); } }
  out.bad = bad.slice(0, 6); out.nBad = bad.length; out.nRep = REPORTS.length; out.upg = REPORTS.filter(r => r.upgraded).length;
  commit(); return out;
});
ok('التكاليف الإضافية: ترفع التكلفة (100 → 110) والمطابقة ما تتغير', ph5.cost === 110 && Math.abs(ph5.recon) < 0.02 && ph5.landedRep >= 1, JSON.stringify(ph5));
ok('إقفال السنة: الإيرادات تصفر في الميزان، وقائمة الدخل ما تتأثر، ويمنع التكرار', ph5.result > 0 && ph5.isAfter && ph5.pnlZero && ph5.dup === 'مُنع', JSON.stringify(ph5));
ok('محاولة الترحيل بفترة مقفلة تظهر في تقرير القفل + قائمة الإقفال 12 مهمة', ph5.rej && ph5.close === 12, JSON.stringify(ph5));
ok('كل التقارير (' + ph5.nRep + ') تشتغل بثلاث مجموعات فلاتر بدون أخطاء أو undefined/NaN', ph5.nBad === 0, ph5.bad.join(' | '));
ok('التقارير المطوّرة بنفس رموزها ≥ 21', ph5.upg >= 21, String(ph5.upg));
await bal('بعد المراحل 3-5');
// ===== المرحلة 6: لوحة التحكم لكل دور =====
const ph6 = {};
for (const role of ['owner', 'gm', 'accountant', 'branch_manager', 'sales_manager', 'seller', 'cashier', 'storekeeper', 'hr']) {
  const b = errors.length;
  const r = await page.evaluate(role => { const u = me(); u._r = u._r || u.role; u.role = role; location.hash = '#/home?x=' + role; return true; }, role);
  await page.waitForTimeout(150);
  ph6[role] = await page.evaluate(() => ({ card: !!document.querySelector('.role-card') || !!document.querySelector('.ages'), cards: document.querySelectorAll('#view .card').length }));
  if (errors.length > b) ph6[role].err = errors.slice(b).join(' | ');
}
await page.evaluate(() => { const u = me(); u.role = u._r; delete u._r; location.hash = '#/home'; });
ok('لوحة التحكم تختلف حسب الدور (9 أدوار) بدون أخطاء', Object.values(ph6).every(x => x.card && !x.err) && ph6.owner.cards > ph6.storekeeper.cards && ph6.storekeeper.cards > ph6.hr.cards - 1, JSON.stringify(ph6));
// نقل بيانات على الدليل القديم ← الجديد والتحقق من الأرصدة
const mig = await page.evaluate(() => {
  const keep = S;
  const O = (code, name, type, group) => ({ code, name, type, group: !!group });
  S = emptyState();
  S.accounts = [O('1', 'الأصول', 'A', 1), O('11', 'متداولة', 'A', 1), O('1101', 'الصناديق', 'A', 1), O('110101', 'صندوق الطائف', 'A'), O('110201', 'البنك', 'A'), O('1104', 'العملاء', 'A'), O('1201', 'المخزون', 'A'), O('2', 'الخصوم', 'L', 1), O('2101', 'الموردون', 'L'), O('2103', 'ضريبة المخرجات', 'L'), O('3', 'حقوق', 'E', 1), O('3101', 'رأس المال', 'E'), O('4', 'الإيرادات', 'R', 1), O('4101', 'المبيعات', 'R'), O('5', 'التكلفة', 'X', 1), O('5101', 'تكلفة المبيعات', 'X'), O('5102', 'فروقات', 'X'), O('6', 'المصروفات', 'X', 1), O('6101', 'الرواتب', 'X'), O('6150', 'مصروف خاص مضاف', 'X')];
  S.branches = [{ id: 'b1', code: '91', name: 'الطائف', cashAcc: '110101' }];
  S.items = [{ id: 'i1', code: 'A1', name: 'سجاد', dept: 'قطع سجاد', unit: 'قطعة', cost: 100, price: 200 }, { id: 'i2', code: 'A2', name: 'فينيل', dept: 'فينيل (مشمع)', unit: 'م طولي', cost: 50, price: 100 }];
  const J = (id, refType, refId, lines) => ({ id, no: id, date: '2026-01-0' + (S.journals.length + 1), at: '', branch: 'b1', refType, refId, memo: id, lines: lines.map(([acc, dr, cr]) => ({ acc, dr, cr, branch: 'b1' })) });
  S.docs = [{ id: 'g1', type: 'grn', branch: 'b1', lines: [{ itemId: 'i1', qty: 10, cost: 100 }, { itemId: 'i2', qty: 4, cost: 50 }] },
    { id: 'd1', type: 'inv', branch: 'b1', discount: 0, lines: [{ itemId: 'i1', qty: 2, price: 200, disc: 0 }, { itemId: 'i2', qty: 2, price: 100, disc: 0 }] },
    { id: 'a1', type: 'adj', branch: 'b1', reason: 'تالف', lines: [{ itemId: 'i1', qty: -0.5, cost: 100 }] }];
  S.moves = [{ itemId: 'i1', qty: 10, cost: 100, refId: 'g1', branch: 'b1' }, { itemId: 'i2', qty: 4, cost: 50, refId: 'g1', branch: 'b1' }, { itemId: 'i1', qty: -2, cost: 100, refId: 'd1', branch: 'b1' }, { itemId: 'i2', qty: -2, cost: 50, refId: 'd1', branch: 'b1' }, { itemId: 'i1', qty: -0.5, cost: 100, refId: 'a1', branch: 'b1' }];
  S.journals = [J('j0', 'mj', '', [['110101', 5000, 0], ['3101', 0, 5000]]), J('j1', 'grn', 'g1', [['1201', 1200, 0], ['2101', 0, 1200]]),
    J('j2', 'inv', 'd1', [['110101', 690, 0], ['4101', 0, 600], ['2103', 0, 90], ['5101', 300, 0], ['1201', 0, 300]]),
    J('j3', 'adj', 'a1', [['5102', 50, 0], ['1201', 0, 50]]), J('j4', 'pv', '', [['6101', 1000, 0], ['110201', 0, 1000]]), J('j5', 'pv', '', [['6150', 70, 0], ['110101', 0, 70]])];
  const before = coaSnapshot();
  const rep = coaUpgrade();
  const after = coaSnapshot(), cb = checkBalanced();
  const left = S.journals.flatMap(j => j.lines).filter(l => !/^\d{8}$/.test(l.acc));
  const out = { ok: rep && rep.check && rep.check.ok, before, after, tb: cb.tbOk, bs: cb.bsOk, left: left.length, rug: accBalance(DL('قطع سجاد', 'inv')), vin: accBalance(DL('فينيل (مشمع)', 'inv')), srug: -accBalance(DL('قطع سجاد', 'sales')), dmg: accBalance(L('invDamage')), custom: rep && rep.custom, cash: S.branches[0].cashAcc, vat: -accBalance(L('vatOut')) };
  S = keep;
  return out;
});
ok('نقل الدليل القديم: ميزان المراجعة والميزانية وقيمة المخزون وصافي الربح نفسها قبل وبعد', mig.ok && mig.tb && mig.bs && mig.left === 0 && mig.before.inv === mig.after.inv && mig.before.pnl === mig.after.pnl, JSON.stringify({ b: mig.before, a: mig.after }));
ok('نقل الدليل القديم: توزيع المخزون والمبيعات على الأقسام + التالف + الحسابات المضافة', mig.rug === 750 && mig.vin === 100 && mig.srug === 400 && mig.dmg === 50 && mig.vat === 90 && mig.cash === '11110001' && mig.custom.length === 1, JSON.stringify(mig));
await page.evaluate(() => { location.hash = '#/settings?tab=links'; }); await page.waitForSelector('#lk-save');
await page.selectOption('[name="lk_miscExp"]', '65110001'); await page.click('#lk-save'); await page.waitForTimeout(300);
const lk = await page.evaluate(() => L('miscExp'));
await page.click('#cc-new'); await page.waitForSelector('.modal [name=code]'); await page.fill('.modal [name=code]', 'CC1'); await page.fill('.modal [name=name]', 'معرض الطائف'); await page.click('.modal-f .btn.primary'); await page.waitForTimeout(300);
const dim = await page.evaluate(() => { const b = S.branches[0].id; postJE({ date: today(), memo: 'اختبار بعد', branch: b, cc: 'CC1', lines: [{ acc: L('rentExp'), dr: 300 }, { acc: branchCash(b), cr: 300 }] }); const r = REPORTS.find(x => x.id === 'acc-tb-dim').run({ from: '2000-01-01', to: today(), b: '', cc: 'CC1', project: '' }); return { rows: r.rows.length, dr: r.total.dr }; });
await page.evaluate(() => { S.settings.links = {}; commit(); });
ok('شاشة حسابات الربط: تعديل الحساب يسري + مركز تكلفة + ميزان حسب البُعد', lk === '65110001' && dim.rows === 2 && dim.dr === 300, JSON.stringify({ lk, dim }));
await page.screenshot({ path: path.join(OUT, 'erp-coa-links.png'), fullPage: false });
await bal('بعد اختبارات الدليل');
// ===== العمولات والحوافز (الدفعة أ) =====
const cm = await page.evaluate(() => {
  const P = d => { d.id = uid(); d.status = 'draft'; S.docs.push(d); postDoc(d); return d; };
  const D = n => addDays(today(), -n), out = {};
  const br = S.branches.find(b => b.code !== 'WH').id, sup = S.suppliers[0].id;
  const A = { id: uid(), code: '06-901-100100', name: 'سجادة عمولة', dept: 'قطع سجاد', unit: 'قطعة', price: 1150, cost: 0 }, B = { id: uid(), code: '09-901-100100', name: 'لباد عمولة', dept: 'لباد وبراويز', unit: 'قطعة', price: 575, cost: 0 };
  S.items.push(A, B);
  const cu = { id: uid(), no: nextNo('C', 4), name: 'عميل العمولات', terms: 30, limit: 100000, active: true, createdAt: D(40) }; S.customers.push(cu);
  const mkE = n => { const e = { id: uid(), no: nextNo('E', 4), name: n, job: 'بائع', branch: br, salary: 4000, active: true, hireDate: D(300) }; S.employees.push(e); return e; };
  const E1 = mkE('بائع العمولة 1'), E2 = mkE('بائع العمولة 2');
  const U1 = { id: uid(), name: 'مستخدم بائع 1', role: 'seller', branches: [br], empId: E1.id, active: true }, U2 = { id: uid(), name: 'مستخدم بائع 2', role: 'seller', branches: [br], empId: E2.id, active: true }; S.users.push(U1, U2);
  const pl = (name, rules, earnOn) => { const p = { id: uid(), key: uid(), ver: 1, no: nextNo('CMP', 4), name, status: 'draft', from: D(60), earnOn, combine: 'sum', rules }; S.commPlans.push(p); approvePlan(p); return p; };
  const PA = pl('خطة أ', [{ type: 'dept', def: 1, rates: { 'قطع سجاد': 3 } }, { type: 'perInv', amount: 10, min: 0 }, { type: 'tiers', tiers: '0:0, 1000:1' }], 'sale');
  const PB = pl('خطة ب', [{ type: 'pct', rate: 2 }], 'collection');
  Object.assign(E1, { commPlan: PA.key, commFrom: D(60), salesTarget: 3000 }); Object.assign(E2, { commPlan: PB.key, commFrom: D(60) });
  // تشغيل الدورات القديمة للتجريبي أولاً حتى تبدأ دوراتنا من D(27)
  S.commCycles.push({ id: uid(), no: 'CMC-0000', period: 'month', from: '2000-01-01', to: D(28), status: 'approved', total: 0, count: 0 });
  P({ type: 'grn', date: D(30), branch: br, partner: sup, lines: [{ itemId: A.id, qty: 10, price: 500 }, { itemId: B.id, qty: 10, price: 100 }] });
  const inv1 = P({ type: 'inv', date: D(22), branch: br, partner: cu.id, seller: U1.id, coSeller: U2.id, coShare: 40, method: 'credit', paid: 0, lines: [{ itemId: A.id, qty: 2, price: 1150, disc: 0 }, { itemId: B.id, qty: 1, price: 575, disc: 0 }] });
  const sumE = (c, e, k) => r2(sum(S.commLines.filter(l => l.cycleId === c.id && l.emp === e.id && (!k || l.kind === k)), 'amount'));
  // دورة 1: E1 = (2000×3% + 500×1%)×60% + 10×60% + شريحة (1500−1000)×1% = 39 + 6 + 5 = 50 ، E2 تحصيل صفر
  const c1 = newCommCycle('week', D(27)); out.c1e1 = sumE(c1, E1); out.c1e2 = sumE(c1, E2); out.c1tier = sumE(c1, E1, 'cycle');
  const t1 = c1.total; computeCommCycle(c1); out.recalcSame = c1.total === t1;
  const keep = SESSION.userId; SESSION.userId = U1.id; out.scopeSeller = commScope().map(e => e.id).join() === E1.id; try { approveCommCycle(c1); out.sellerApprove = 'سُمح'; } catch (e) { out.sellerApprove = 'مُنع'; } SESSION.userId = keep;
  approveCommCycle(c1);
  // تحصيل جزئي + مرتجع قطعة سجاد
  P({ type: 'rv', date: D(18), branch: br, partyType: 'customer', partner: cu.id, amount: 1150, method: 'cash' });
  P({ type: 'sret', date: D(16), branch: br, partner: cu.id, srcId: inv1.id, reason: 'عيب مصنعي', refund: 'cash', restock: true, lines: remainingLines(inv1, 'sret').filter(l => l.itemId === A.id).map(l => ({ ...l, qty: 1 })) });
  const c2 = newCommCycle('week', D(20)); out.c2e1 = sumE(c2, E1); out.c2claw = sumE(c2, E1, 'claw'); out.c2e2 = sumE(c2, E2);
  approveCommCycle(c2);
  // سداد الباقي + فاتورة ثانية + تسوية
  P({ type: 'rv', date: D(9), branch: br, partyType: 'customer', partner: cu.id, amount: invDue(inv1), method: 'cash' });
  const inv2 = P({ type: 'inv', date: D(12), branch: br, partner: cu.id, seller: U1.id, method: 'cash', lines: [{ itemId: A.id, qty: 1, price: 1150, disc: 0 }] });
  addCommAdj({ emp: E1.id, amount: -5, reason: 'خصم اختبار', date: D(8) });
  const c3 = newCommCycle('week', D(13)); out.c3e1 = sumE(c3, E1); out.e2cum = r2(sum(S.commLines.filter(l => l.emp === E2.id), 'amount'));
  approveCommCycle(c3);
  // إلغاء الفاتورة الثانية ← استرداد 40
  cancelDoc(inv2, 'اختبار');
  const c4 = newCommCycle('week', D(6)); out.c4e1 = sumE(c4, E1);
  try { newCommCycle('week', D(6)); out.dupCycle = 'سُمح'; } catch (e) { out.dupCycle = 'مُنع'; }
  approveCommCycle(c4);
  // لا تكرار: مجموع كل مفتاح = المستحق النهائي
  const fin = invEntitlements(today(), commCtx(), []); out.noDup = [...fin.values()].filter(x => x.emp === E1.id || x.emp === E2.id).every(x => Math.abs(r2(sum(S.commLines.filter(l => l.key === x.key), 'amount')) - x.amount) < 0.011);
  out.bal1 = commBalance(E1.id).bal;   // 50 − 18 + 40 − 5 − 40 = 27
  // صرف نقدي 10 + تحويل 17 للمسيّر
  payComm({ emp: E1.id, amount: 10, method: 'cash', date: today(), branch: br });
  try { payComm({ emp: E1.id, amount: 100, method: 'cash' }); out.over = 'سُمح'; } catch (e) { out.over = 'مُنع'; }
  const sp = payComm({ emp: E1.id, amount: 17, method: 'salary' });
  const m = monthOf(addMonths(today().slice(0, 8) + '01', 1)); out.prComm = (payrollPreview(m, br).find(l => l.empId === E1.id) || {}).comm;
  const ledger = () => r2(-accBalance(L('commPay')));
  const expect = () => r2(sum(S.employees, e => { const b = commBalance(e.id); return b.bal + b.pend; }));
  out.ledgerOk1 = Math.abs(ledger() - expect()) < 0.02;
  let pr = null; try { pr = runPayroll(m, br); } catch (e) { out.prErr = e.message; }
  out.paidBySalary = sp.status === 'paid' && !!sp.payrunId; out.ledgerOk2 = Math.abs(ledger() - expect()) < 0.02; out.balAfter = commBalance(E1.id).bal;
  if (pr) cancelPayroll(pr); out.backPending = sp.status === 'pending';
  cancelCommPay(sp); out.ledgerOk3 = Math.abs(ledger() - expect()) < 0.02;
  // خطة: نسخة جديدة تغلق القديمة ولا تغيّر التاريخ
  const nv = { ...JSON.parse(JSON.stringify(PA)), id: uid(), no: nextNo('CMP', 4), ver: 2, status: 'draft', from: today(), approvedAt: '', approvedBy: '', rules: [{ type: 'pct', rate: 9 }] }; S.commPlans.push(nv); approvePlan(nv);
  out.supersede = PA.status === 'superseded' && PA.to === addDays(today(), -1) && commPlanAt(E1, D(22)).id === PA.id && commPlanAt(E1, today()).id === nv.id;
  const fin2 = invEntitlements(today(), commCtx(), S.commLines.filter(l => l.status === 'approved')); out.histSame = [...fin2.values()].filter(x => x.emp === E1.id).every(x => Math.abs(r2(sum(S.commLines.filter(l => l.key === x.key), 'amount')) - x.amount) < 0.011);
  // التقارير
  for (const id of ['m-sales', 'm-stmt', 'm-bonus', 'm-target', 'm-due', 'm-paid', 'm-cost', 'm-adj']) out['r_' + id] = REPORTS.find(r => r.id === id).run({ from: '2000-01-01', to: today(), b: '', emp: '' }).rows.length;
  out.dueRep = r2(REPORTS.find(r => r.id === 'm-due').run({ from: '', to: today(), b: '', emp: E1.id }).total.bal);
  commit(); return out;
});
ok('العمولة لكل فاتورة حسب القسم + مبلغ الفاتورة + الشرائح + البائع المشارك 60/40', cm.c1e1 === 50 && cm.c1tier === 5 && cm.c1e2 === 0 && cm.recalcSame, JSON.stringify(cm));
ok('المرتجع يسترد عمولته تلقائياً (−18) والتحصيل يستحق بنسبته، ولا تكرار للفاتورة', cm.c2claw === -18 && cm.c2e1 === -18 && cm.c2e2 > 0 && cm.c2e2 < 12 && cm.e2cum === 12 && cm.noDup, JSON.stringify(cm));
ok('الإلغاء يسترد العمولة + التسوية الموثقة + منع تداخل الدورات', cm.c3e1 === 35 && cm.c4e1 === -40 && cm.dupCycle === 'مُنع' && cm.bal1 === 27, JSON.stringify(cm));
ok('الصلاحيات: البائع يشوف نفسه بس وما يعتمد', cm.scopeSeller && cm.sellerApprove === 'مُنع', JSON.stringify(cm));
ok('الصرف اختياري: نقدي + مع الراتب (المسيّر) + منع الصرف فوق المستحق + الإلغاء', cm.over === 'مُنع' && cm.prComm === 17 && cm.paidBySalary && cm.balAfter === 0 && cm.backPending, JSON.stringify(cm));
ok('حساب العمولات المستحقة في الميزان = أرصدة البائعين (قبل وبعد المسيّر)', cm.ledgerOk1 && cm.ledgerOk2 && cm.ledgerOk3 && cm.dueRep === 17, JSON.stringify(cm));
ok('نسخة خطة جديدة ما تغيّر العمولات التاريخية', cm.supersede && cm.histSame, JSON.stringify(cm));
ok('تقارير العمولات الثمانية تشتغل', ['m-sales', 'm-stmt', 'm-bonus', 'm-target', 'm-due', 'm-paid', 'm-cost', 'm-adj'].every(id => cm['r_' + id] > 0), JSON.stringify(cm));
// ===== العمولات (ب) و(ج): أنواع العمولة الجديدة + الأهداف + مكافآت الدورة =====
const cb = await page.evaluate(() => {
  const P = d => { d.id = uid(); d.status = 'draft'; S.docs.push(d); postDoc(d); return d; };
  const D = n => addDays(today(), -n), out = {};
  const br = S.branches.find(b => b.code !== 'WH').id, sup = S.suppliers[0].id;
  const A = S.items.find(i => i.code === '06-901-100100'), B = S.items.find(i => i.code === '09-901-100100');
  const N = { id: uid(), code: '06-902-100100', name: 'صنف جديد', dept: 'قطع سجاد', unit: 'قطعة', price: 230, cost: 0 }, St = { id: uid(), code: '06-903-100100', name: 'صنف راكد', dept: 'قطع سجاد', unit: 'قطعة', price: 115, cost: 0, createdAt: D(200) + 'T08:00:00.000Z' };
  S.items.push(N, St);
  P({ type: 'grn', date: D(3), branch: br, partner: sup, lines: [{ itemId: N.id, qty: 5, price: 100 }, { itemId: St.id, qty: 5, price: 50 }] });
  const cuNew = { id: uid(), no: nextNo('C', 4), name: 'عميل جديد للعمولات', terms: 30, limit: 100000, active: true }, cuOld = { id: uid(), no: nextNo('C', 4), name: 'عميل منقطع', terms: 30, limit: 100000, active: true };
  S.customers.push(cuNew, cuOld);
  const fake = { id: uid(), type: 'inv', no: 'OLD-1', date: D(400), branch: br, partner: cuOld.id, status: 'posted', lines: [] }; S.docs.push(fake);
  const E3 = { id: uid(), no: nextNo('E', 4), name: 'بائع العمولة 3', job: 'بائع', branch: br, salary: 4000, active: true, hireDate: D(300), salesTarget: 5000 }; S.employees.push(E3);
  const U3 = { id: uid(), name: 'مستخدم بائع 3', role: 'seller', branches: [br], empId: E3.id, active: true }; S.users.push(U3);
  const Q = P({ type: 'quote', date: D(4), branch: br, partner: cuNew.id, seller: U3.id, lines: [{ itemId: A.id, qty: 1, price: 1150, disc: 0 }] });
  const X1 = P({ type: 'inv', date: D(2), branch: br, partner: cuNew.id, seller: U3.id, srcId: Q.id, method: 'cash', lines: [{ itemId: A.id, qty: 1, price: 1150, disc: 0 }, { itemId: B.id, qty: 1, price: 575, disc: 0 }] });
  const X2 = P({ type: 'inv', date: D(1), branch: br, partner: cuNew.id, seller: U3.id, method: 'cash', lines: [{ itemId: N.id, qty: 1, price: 230, disc: 0 }, { itemId: St.id, qty: 1, price: 115, disc: 0 }] });
  const X3 = P({ type: 'inv', date: D(1), branch: br, partner: cuOld.id, seller: U3.id, method: 'cash', lines: [{ itemId: A.id, qty: 1, price: 1150, disc: 0 }] });
  const ctx = commCtx(), ra = (d, ru) => invRuleAmounts(d, { rules: [ru] }, invRows(d, today(), ctx), ctx)[0].amount;
  const md = D(2).slice(5);
  out.inv = {
    newCust: [ra(X1, { type: 'newCust', rate: 1, amount: 20 }), ra(X2, { type: 'newCust', rate: 1, amount: 20 })],
    repeat: [ra(X2, { type: 'repeatCust', months: 12, rate: 1 }), ra(X1, { type: 'repeatCust', months: 12, rate: 1 })],
    recovered: [ra(X3, { type: 'recovered', months: 12, rate: 2, amount: 10 }), ra(X2, { type: 'recovered', months: 12, rate: 2, amount: 10 })],
    cross: [ra(X1, { type: 'cross', minDepts: 2, rate: 1 }), ra(X2, { type: 'cross', minDepts: 2, rate: 1 })],
    upsell: [ra(X1, { type: 'upsell', rate: 10 }), ra(X3, { type: 'upsell', rate: 10 })],
    points: ra(X1, { type: 'points', per: 100, val: 2 }),
    season: [ra(X1, { type: 'season', from: md, to: md, rate: 1 }), ra(X2, { type: 'season', from: md, to: md, rate: 1 })],
    newItem: ra(X2, { type: 'newItem', days: 15, rate: 2 }),
    stale: ra(X2, { type: 'stale', days: 30, rate: 5 })
  };
  out.kinds = [custKind(X1, ctx), custKind(X2, ctx), custKind(X3, ctx)].join();
  // الأهداف
  const T = o => { const t = { id: uid(), no: nextNo('TGT', 4), name: 'اختبار', period: 'day', from: D(2), to: D(1), scope: 'emp', emp: E3.id, branch: '', dept: '', itemId: '', metric: 'sales', value: 2000, bonus: 0, split: 'sales', ...o }; S.targets.push(t); return t; };
  const tg1 = T({ bonus: 100 }), tgD = T({ dept: 'لباد وبراويز', value: 400 }), tgQ = T({ metric: 'qty', value: 10 });
  out.ach = [targetAch(tg1, today()).ach, targetAch(tgD, today()).ach, targetAch(tgQ, today()).ach, tgtState(tgQ, targetAch(tgQ, today()))];
  const E1b = S.employees.find(e => e.name === 'بائع العمولة 1'), tgR = T({ emp: E1b.id, from: D(25), to: D(5), value: 100 });
  out.retSame = [targetAch(tgR, today()).ach, empSalesNet(E1b.id, D(25), D(5))];
  S.targets = S.targets.filter(t => t !== tgR);
  out.tFor = targetFor({ id: 'x', salesTarget: 3100 }, '2026-01-01', '2026-01-15');
  const tm = { id: uid(), period: 'month', from: '2026-01-01', to: '2026-01-31', scope: 'emp', emp: E3.id, metric: 'sales', value: 3100 }; S.targets.push(tm);
  out.tFor2 = targetFor(E3, '2026-01-01', '2026-01-15'); S.targets = S.targets.filter(t => t !== tm);
  out.ends = [periodEndsIn('perfM', '2026-01-15', '2026-03-10').map(x => x.join('>')).join(), periodEndsIn('perfW', '2026-12-01', '2026-12-07').map(x => x.join('>')).join(), periodEndsIn('perfY', '2025-06-01', '2026-02-01').length];
  out.gen1 = genMonthGoals(); out.gen2 = genMonthGoals(); out.genE3 = S.targets.some(t => t.emp === E3.id && t.period === 'month' && t.value === 5000);
  // مكافآت الدورة: خطة فيها الفريق وأفضل بائع والنمو + مكافأة الهدف (مرة وحدة)
  const PC = { id: uid(), key: uid(), ver: 1, no: nextNo('CMP', 4), name: 'خطة الحوافز', status: 'draft', from: D(10), earnOn: 'sale', combine: 'sum', rules: [{ type: 'pct', rate: 1 }, { type: 'team', target: 1, rate: 1, split: 'equal' }, { type: 'best', amount: 50, min: 100, scope: 'all' }, { type: 'growth', minPct: 10, rate: 5 }] };
  S.commPlans.push(PC); approvePlan(PC); Object.assign(E3, { commPlan: PC.key, commFrom: D(10) });
  const tc = { id: uid(), no: 'TST', period: 'week', from: D(2), to: D(1), status: 'draft' };
  const run = () => { const ls = computeCommCycle(tc).filter(l => l.emp === E3.id); const k = r => r2(sum(ls.filter(l => l.rule === r), 'amount')); return { pct: k('pct'), team: k('team'), best: k('best'), growth: k('growth'), tgt: k('target') }; };
  const r1 = run(), r1b = run(); out.cyc = r1; out.recalc = JSON.stringify(r1) === JSON.stringify(r1b);
  out.teamExp = r2(branchSalesNet(br, D(2), D(1)) * 0.01);
  for (const l of S.commLines.filter(l => l.cycleId === tc.id)) l.status = 'approved';
  const tc2 = { ...tc, id: uid() }; out.tgtAgain = r2(sum(computeCommCycle(tc2).filter(l => l.rule === 'target'), 'amount'));
  out.locked = tgtLocked(tg1); try { saveGoal({ name: 'x', period: 'day', from: D(2), scope: 'emp', emp: E3.id, value: 1, metric: 'sales' }, tg1); out.lockEdit = 'سُمح'; } catch (e) { out.lockEdit = 'مُنع'; }
  S.commLines = S.commLines.filter(l => l.cycleId !== tc.id && l.cycleId !== tc2.id);
  // التقارير الجديدة
  const F0 = { from: '2000-01-01', to: today(), b: '', emp: '', item: '' };
  for (const id of ['m-tiers', 'm-profit', 'm-items', 'm-depts', 'm-branches', 'm-newcust', 'm-returns', 'm-disc', 'm-collect', 'm-compare', 'm-rank', 'm-shared', 'm-goals', 'm-points']) { try { out['r_' + id] = REPORTS.find(r => r.id === id).run(F0).rows.length; } catch (e) { out['r_' + id] = 'ERR ' + e.message; } }
  const nc = REPORTS.find(r => r.id === 'm-newcust').run({ ...F0, emp: E3.id }).rows[0] || {}; out.nc = [nc.newN, nc.repN, nc.recN].join();
  out.cnt = REPORTS.filter(r => r.cat === 'العمولات والحوافز').length;
  S.docs = S.docs.filter(d => d !== fake);
  commit(); return out;
});
const iv = cb.inv;
ok('أنواع العمولة لكل فاتورة: عميل جديد/متكرر/مسترجع + بيع متقاطع + رفع القيمة + نقاط + موسمية + أصناف جديدة وراكدة', iv.newCust.join() === '35,0' && iv.repeat.join() === '3,0' && iv.recovered.join() === '30,0' && iv.cross.join() === '15,0' && iv.upsell.join() === '50,0' && iv.points === 30 && iv.season.join() === '15,0' && iv.newItem === 4 && iv.stale === 5 && cb.kinds === 'new,repeat,recovered', JSON.stringify(cb));
ok('الأهداف: المحقق بالمبيعات والقسم والكمية + المرتجع بتاريخه مثل لوحة البائعين + التناسب مع الأيام + نهايات الفترات + توليد أهداف الشهر', cb.ach.join() === '2800,500,5,لم يتحقق' && cb.tFor === 1550 && cb.tFor2 === 1500 && cb.ends[0] === '2026-01-01>2026-01-31,2026-02-01>2026-02-28' && /^2026-11-29>2026-12-05$/.test(cb.ends[1]) && cb.ends[2] === 1 && cb.gen1 > 0 && cb.gen2 === 0 && cb.genE3 && cb.retSame[0] === cb.retSame[1] && cb.retSame[0] !== 0, JSON.stringify(cb));
ok('مكافآت الدورة: الفريق + أفضل بائع + مكافأة الهدف مرة وحدة + لا نمو بدون فترة سابقة', cb.cyc.pct === 28 && cb.cyc.team === cb.teamExp && cb.cyc.team > 0 && cb.cyc.best === 50 && cb.cyc.growth === 0 && cb.cyc.tgt === 100 && cb.recalc && cb.tgtAgain === 0 && cb.locked && cb.lockEdit === 'مُنع', JSON.stringify(cb));
ok('تقارير العمولات الـ22 تشتغل (14 جديدة)', cb.cnt === 22 && ['m-tiers', 'm-profit', 'm-items', 'm-depts', 'm-branches', 'm-newcust', 'm-compare', 'm-rank', 'm-goals'].every(id => cb['r_' + id] > 0) && ['m-returns', 'm-disc', 'm-collect', 'm-shared', 'm-points'].every(id => typeof cb['r_' + id] === 'number') && cb.nc === '1,1,1', JSON.stringify(cb));
// ===== جدول العمولة (القسم × نوع البيع) + أصناف التصفية =====
const mx = await page.evaluate(() => {
  const P = d => { d.id = uid(); d.status = 'draft'; S.docs.push(d); postDoc(d); return d; }, out = {};
  const br = S.branches.find(b => b.code !== 'WH').id, cu = S.customers.find(c => c.name === 'عميل جديد للعمولات').id;
  const r0 = S.rolls.find(r => r.branch === br && !r.piece && !r.damaged && !r.res && rollRemaining(r.id) > num(S.settings.minCut) + 3);
  const it = item(r0.itemId), left = rollRemaining(r0.id);
  const pc = S.items.find(i => i.dept === 'قطع سجاد' && !isMeterUnit(i.unit) && isStock(i) && stockQty(i.id) >= 1);
  // بيع قص 2م + بيع يترك بواقي + قطعة
  const cut = P({ type: 'inv', date: today(), branch: br, partner: cu, method: 'cash', lines: [{ itemId: it.id, qty: 2, price: 100, disc: 0, rollId: r0.id }, { itemId: pc.id, qty: 1, price: 500, disc: 0 }] });
  const big = P({ type: 'inv', date: today(), branch: br, partner: cu, method: 'cash', lines: [{ itemId: it.id, qty: r3(left - 2 - 1), price: 100, disc: 0, rollId: r0.id }] });
  const rem = P({ type: 'inv', date: today(), branch: br, partner: cu, method: 'cash', lines: [{ itemId: it.id, qty: 1, price: 100, disc: 0, rollId: r0.id }] });
  out.remnant = [cut.lines[0].remnant, big.lines[0].remnant, rem.lines[0].remnant, rollStatus(r0)].join();
  // تصفية على الصنف بخصم 40% ← السعر والختم
  const c = saveClear({ name: 'تصفية اختبار', target: 'items', list: pc.code, from: today(), to: '', disc: 40, price: '', reason: 'مخزون قديم', active: true });
  const W = { type: 'inv', date: today(), branch: br, partner: cu, lines: [{ itemId: pc.id, qty: 1, price: pc.price }] }; applyPricing(W);
  out.clrLine = [W.lines[0].clearId === c.id, r2(W.lines[0].disc), W.lines[0].promoName.startsWith('تصفية')];
  const cl = P({ type: 'inv', date: today(), branch: br, partner: cu, method: 'cash', lines: W.lines.map(l => ({ ...l })) });
  // الرول التالف مرفوض في التصفية
  const dmg = S.rolls.find(r => !r.damaged); dmg.damaged = true;
  try { saveClear({ name: 'تالف', target: 'rolls', list: dmg.no, from: today(), disc: 10 }); out.dmg = 'سُمح'; } catch (e) { out.dmg = /تالف/.test(e.message) ? 'مُنع' : e.message; }
  dmg.damaged = false;
  // الجدول: قص = 1 ريال/متر، بواقي = 5%، قطعة = 10 ريال، تصفية = 2%
  const D1 = it.dept, D2 = pc.dept, cells = {}; (cells[D1] = {}).cut = { m: 'unit', v: 1 }; cells[D1].rem = { m: 'pct', v: 5 }; (cells[D2] = cells[D2] || {}).piece = { m: 'unit', v: 10 }; cells[D2].clear = { m: 'pct', v: 2 };
  const plan = { rules: [{ type: 'matrix', cells }] }, ctx = commCtx(), amt = d => r2(invRuleAmounts(d, plan, invRows(d, today(), ctx), ctx)[0].amount);
  const t = d => r2(docTotals(d).net);
  out.amts = [amt(cut), amt(rem), amt(cl)];
  out.exp = [r2(2 * 1 + 10), r2(t(rem) * 0.05), r2(t(cl) * 0.02)];
  out.kinds = invRows(cut, today(), ctx).map(r => r.kind).sort().join();
  // مرتجع جزئي من سطر القطعة ← ينقص بنفس النوع
  const sr = P({ type: 'sret', date: today(), branch: br, partner: cu, srcId: cut.id, reason: 'عيب مصنعي', refund: 'cash', restock: true, lines: remainingLines(cut, 'sret').filter(l => l.itemId === cut.lines[1].itemId) });
  const ctx2 = commCtx(); out.afterRet = r2(invRuleAmounts(cut, plan, invRows(cut, today(), ctx2), ctx2)[0].amount);
  // خطة جديدة: الجدول فاضي افتراضياً
  out.def = JSON.stringify(defaultPlan ? defaultPlan().rules : null);
  out.rep = REPORTS.find(r => r.id === 'q-clearance').run({ from: '2000-01-01', to: today() }).rows.find(r => r.no === c.no);
  commit(); return out;
});
ok('ختم البواقي: البيع من رول صار أقل من أقل قص يتعلّم بواقي (مثل حالة الرول)', mx.remnant === 'false,false,true,مستنفد', JSON.stringify(mx));
ok('التصفية: السعر يتطبق تلقائياً والسطر يتعلّم، والرول التالف مرفوض', mx.clrLine.join() === 'true,40,true' && mx.dmg === 'مُنع', JSON.stringify(mx));
ok('جدول العمولة: قص بالمتر + قطعة بالريال + بواقي % + تصفية % + المرتجع ينقص', mx.amts.join() === mx.exp.join() && mx.kinds === 'cut,piece' && mx.afterRet === 2 && /matrix/.test(mx.def), JSON.stringify(mx));
const rw = await page.evaluate(() => ['02-001-0532|مشمع بلجيكي رقم 532', '07-005-0150|سجاد ممرات مقاس 1.5*25 متر', '09-002-010|لباد اندرلي 1000 عرض 4 متر', '01-613-0736|موكيت سمارت رقم 51736', '01-003-01106|موكيت وطني رقم 1106', '01-888-400|موكيت اختبار'].map(x => { const [code, name] = x.split('|'), o = { code, name, unit: 'متر' }; applyItemCode(o); return (o.width ?? '') + '/' + (o.colorNo || '') + '/' + o.unit; }).join(' '));
ok('رقم الرول: الرقم اللي في الاسم = رقم لون، والعرض من الاسم أو الرقم', rw === '/0532/م طولي 1.5//م طولي 4//م طولي /0736/م طولي /01106/م طولي 4//م طولي', rw);
const szt = await page.evaluate(() => { const T = ['200*300', '300*200', '2*3', '2.50*3.50', '2500*3500', '3500*2500', '25*35', '0.80*1.50', '080*150', '1.5*2.20', '500*800'].map(t => (sizeFromText('سجاد ' + t) || {}).size).join(','); const it = { code: '06-034-655-250350NAV', name: 'سجاد قطع اوسكار NAVY 2500*3500', unit: 'قطعة', dept: 'قطع سجاد' }; const p = pieceSize(it); const o = REPORTS.find(r => r.id === 'i-balance').run({ b: '', to: today() }); addSizeCol(o); return { T, p: p.size + '|' + p.status, col: o.cols.some(c => c.k === 'psize'), meter: pieceSize({ code: '06-071-4890-2500125', name: 'قبله 2500*125', unit: 'م طولي' }) }; });
ok('المقاس الأصلي لقطع السجاد: تصحيح الصفر الزائد/الناقص والمتر والقلب + عمود المقاس في التقارير', szt.T === '200×300,200×300,200×300,250×350,250×350,250×350,250×350,80×150,80×150,150×220,500×800' && szt.p === '250×350|خطأ كتابة في الاسم (مصحّح)' && szt.col && szt.meter === null, JSON.stringify(szt));
const rc = await page.evaluate(() => ['01-571-12|موكيت ساده صيني جيلي GREY رقم 12', '03-140-D.GREY-L.GREY|سجاد سوفت بازل', '03-406-BLUE/CREAM|سجاد ارجوان', '05-010-30-GREEN|الإنجيلة الصناعية بوليفارد 30 مل', '04-213-BLUE|سجاد مساجد محراب', '09-001-033|لباد 10 مم - 1م عرض * 50م طول', '09-001-028|لباد 10 مل طبقتين ازرق', '124-D.BROWN|قديم'].map(x => { const [code, name] = x.split('|'), o = { code, name }; const r = applyItemCode(o); return r.p ? [o.group, o.unit, o.colorNo || '', o.color || '', o.pile || '', o.width || ''].join('/') : 'x'; }).join(' | '));
ok('ترميز الرولات: القسم-المجموعة-اللون (رقم/اسم لون، والإنجيلة سماكة-لون) والعرض من الاسم', rc === '01-571/م طولي/12/// | 03-140/م طولي//رمادي غامق / رمادي فاتح// | 03-406/م طولي//أزرق / كريمي// | 05-010/م طولي//أخضر/30/ | 04-213/م طولي//أزرق// | 09-001/م طولي////1 | 09-001/م طولي//// | x', rc);
const rc2 = await page.evaluate(() => [['01-424-022250', 'موكيت توبشير ماهير 8640 رقم 22250', 'م طولي'], ['06-071-4890-2500125', 'قبله 2500*125', 'م طولي'], ['06-071-4890-1252500', 'قبله 2500*125', 'قطعة'], ['06-123-200300NAV', 'سجاد 200*300', 'قطعة']].map(([code, name, unit]) => { const o = { code, name, unit }; applyItemCode(o); return [o.size || '', o.colorNo || '', o.unit].join('/'); }).join(' | '));
ok('رقم لون من 6 خانات في رول ما ينقرأ مقاس، و7 خانات تنقسم صح (2500125 = 125×2500)', rc2 === '/022250/م طولي | 125×2500//م طولي | 125×2500//قطعة | 200×300//قطعة', rc2);

// ---------- محرك البحث ----------
const se = await page.evaluate(() => {
  const base = S.items[0], mk = (code, name, x = {}) => { const it = { ...base, id: 'se-' + code, code, name, barcode: '', ean: '', color: '', groupName: '', dept: 'موكيت سجاد', supplierId: '', origin: '', model: '', group: '', ...x }; S.items.push(it); return it; };
  mk('03-127-BEIGE', 'موكيت سجاد تركي'); mk('03-127-GREY', 'موكيت سجاد تركي'); mk('06-123-200300', 'قطعة سجادة كلاسيك', { unit: 'قطعة', dept: 'قطع سجاد' });
  mk('01-571-12', 'موكيت سادة أسود فاخر'); mk('05-010-30-GREEN', 'الإنجيلة الصناعية 30 مل');
  const f = q => searchItems(q, { list: S.items.filter(i => String(i.id).startsWith('se-')) }).map(i => i.code).join(',');
  const r = { beige: f('beige'), arColor: f('بيج'), noDash: f('03127'), arDigits: f('٠٣-١٢٧'), hamza: f('اسود'), taMarbuta: f('سجاده كلاسيك'), anyOrder: f('تركي 03-127 grey'), size: f('300x200'), sizeM: f('2*3'), syn: f('عشب'), excl: f('تركي -grey'), exact: f('03-127-GREY').split(',')[0], prefix: f('03').split(',')[0], none: f('xyzxyz') };
  r.hl = hl('موكيت سادة أسود', 'اسود'); S.items = S.items.filter(i => !String(i.id).startsWith('se-') || i.code === '03-127-BEIGE'); return r;
});
ok('البحث: يتجاهل الحروف الكبيرة والصغيرة، واللون بالعربي يلقى الإنجليزي (بيج = BEIGE)', se.beige === '03-127-BEIGE' && se.arColor === '03-127-BEIGE', JSON.stringify(se));
ok('البحث: الرقم بدون شرطات وبالأرقام العربية (03127 و٠٣-١٢٧)', se.noDash.split(',').length === 2 && se.arDigits.split(',').length === 2, se.noDash + ' / ' + se.arDigits);
ok('البحث: الهمزات وة/ه والكلمات بأي ترتيب', se.hamza === '01-571-12' && se.taMarbuta === '06-123-200300' && se.anyOrder === '03-127-GREY', [se.hamza, se.taMarbuta, se.anyOrder].join(' / '));
ok('البحث: المقاس بأي صيغة (300x200 = 2*3) والمرادفات (عشب = الإنجيلة الصناعية)', se.size === '06-123-200300' && se.sizeM === '06-123-200300' && se.syn === '05-010-30-GREEN', [se.size, se.sizeM, se.syn].join(' / '));
ok('البحث: الاستثناء بـ«-» وترتيب الرقم المطابق أولاً وتلوين المطابق', se.excl === '03-127-BEIGE' && se.exact === '03-127-GREY' && se.none === '' && se.hl.includes('<mark>أسود</mark>'), [se.excl, se.exact, se.hl].join(' / '));
// البحث الحي في قائمة الأصناف (من أول حرف بدون Enter)
await page.evaluate(() => { location.hash = '#/items'; }); await page.waitForSelector('#lp-s');
await page.type('#lp-s', 'bei', { delay: 40 }); await page.waitForTimeout(450);
const live1 = await page.evaluate(() => ({ n: $('#lp-s').dataset.n, txt: $('#lp-t').innerText.includes('03-127-BEIGE'), focus: document.activeElement.id }));
ok('البحث الحي في الأصناف: النتيجة تظهر من أول الحروف بدون Enter', live1.txt && +live1.n >= 1 && live1.focus === 'lp-s', JSON.stringify(live1));
// سجل المستندات: البحث يشتغل وأنت تكتب والمؤشر يبقى في الخانة
await page.evaluate(() => { location.hash = '#/list/inv'; }); await page.waitForSelector('#f-s');
await page.type('#f-s', 'INV', { delay: 40 }); await page.waitForTimeout(600);
const live2 = await page.evaluate(() => ({ h: location.hash, focus: document.activeElement.id, v: $('#f-s').value }));
ok('سجل المستندات: بحث حي بدون فقد المؤشر', live2.h.includes('s=INV') && live2.focus === 'f-s' && live2.v === 'INV', JSON.stringify(live2));
// اقتراحات الصنف داخل الفاتورة من أول حرف + Enter يختار
await page.evaluate(() => { location.hash = '#/doc/inv/new'; }); await page.waitForSelector('#add-line'); await page.waitForTimeout(300); await page.evaluate(() => document.querySelectorAll('.modal-ov').forEach(m => m.remove())); if (!(await page.$('.l-code'))) await page.click('#add-line'); await page.waitForSelector('.l-code');
await page.click('.l-code'); await page.keyboard.type('بيج', { delay: 40 }); await page.waitForSelector('.sg-box .sg-it', { timeout: 3000 }).catch(() => {});
const sg = await page.evaluate(() => ({ n: $$('.sg-box .sg-it').length, first: ($('.sg-box .sg-it') || {}).innerText || '', all: $('.sg-box').innerText }));
await page.keyboard.press('Enter'); await page.waitForTimeout(300);
const picked = await page.evaluate(() => ({ code: ($('.l-code') || {}).value, row: ($('#lines tr[data-i]') || {}).innerText || '', box: !!$('.sg-box') }));
ok('الفاتورة: اقتراحات الصنف من أول حرف (بيج) وEnter يختار', sg.n >= 2 && sg.all.includes('03-127-BEIGE') && picked.code === sg.first.split('\n')[0] && picked.row.includes(sg.first.split('\n')[1]) && !picked.box, JSON.stringify({ sg, picked }));
// البحث العام Ctrl+K
await page.keyboard.press('Escape'); await page.evaluate(() => { location.hash = '#/home'; }); await page.waitForTimeout(200);
await page.keyboard.press('Control+k'); await page.waitForSelector('#gs-q'); await page.keyboard.type('03127', { delay: 30 }); await page.waitForTimeout(400);
const gs = await page.evaluate(() => ({ groups: $$('.gs-g').map(g => g.firstChild.textContent.trim()), txt: $('#gs-r').innerText.includes('03-127-BEIGE') }));
await page.keyboard.press('Control+a'); await page.keyboard.type('ميزان', { delay: 30 }); await page.waitForTimeout(400);
const gs2 = await page.evaluate(() => $('#gs-r').innerText.includes('ميزان'));
await page.keyboard.press('Escape');
ok('البحث العام (Ctrl+K): يلقى الصنف بالرقم بدون شرطات، والتقارير بالاسم', gs.txt && gs.groups.includes('الأصناف') && gs2 && !(await page.$('#gs-ov')), JSON.stringify(gs));
await page.evaluate(() => { S.items = S.items.filter(i => !String(i.id).startsWith('se-')); location.hash = '#/home'; }); await page.waitForTimeout(200);
// ---------- أعلى وأقل سعر بيع ----------
const prr = await page.evaluate(() => { const F = { from: '2000-01-01', to: '2099-12-31', b: '' }, out = {};
  for (const id of ['s-item', 's-margin', 's-top', 'm-items']) { const r = REPORTS.find(x => x.id === id).run(F); const ks = r.cols.map(c => c.k); const rs = r.rows.filter(x => x.pmax > 0);
    out[id] = { cols: ['pmax', 'pmin', 'pavg', 'pmaxAt', 'pminAt', 'pspread'].every(k => ks.includes(k)), n: rs.length, ok: rs.every(x => x.pmax + 0.01 >= x.pavg && x.pavg + 0.01 >= x.pmin && /^[A-Z]+-\d+ · \d{4}-/.test(x.pmaxAt)) }; }
  // مثال محسوب يدوياً: أعلى/أقل سعر لصنف من سطور الفواتير مباشرة
  const ls = saleLines(F), it0 = ls.find(l => l.qty > 0); const us = ls.filter(l => l.itemId === it0.itemId && l.qty > 0).map(l => l.total / l.qty);
  const row = REPORTS.find(x => x.id === 's-item').run(F).rows.find(r => r.key === it0.itemId); out.manual = Math.abs(row.pmax - r2(Math.max(...us))) < 0.011 && Math.abs(row.pmin - r2(Math.min(...us))) < 0.011; return out; });
ok('أعلى/أقل سعر بيع (شامل الضريبة) في 4 تقارير مبيعات حسب الصنف مع رقم الفاتورة', Object.values(prr).every(x => x === true || (x.cols && x.ok)) && prr['s-item'].n > 0 && prr.manual, JSON.stringify(prr));
// ---------- التكلفة والأسعار ----------
const cst9 = await page.evaluate(() => {
  const it = S.items.find(i => isStock(i) && stockQty(i.id) > 1 && num(i.cost) > 0), q = stockQty(it.id), c0 = num(it.cost), acc = DL(it.dept, 'inv');
  const invB0 = accBalance(acc), ob0 = accBalance(L('openBal')), val0 = r2(sum(S.moves.filter(m => m.itemId === it.id), mval)), h0 = S.priceHist.length;
  const r = costApply([{ it, cost: r2(c0 + 10), price: r2(num(it.price) + 20) }], { reason: 'اختبار', counter: 'openBal' });
  const val1 = r2(sum(S.moves.filter(m => m.itemId === it.id), mval)), je = r.je;
  const out = { delta: r.reval, exp: r2(q * 10), invMove: r2(accBalance(acc) - invB0), obMove: r2(accBalance(L('openBal')) - ob0), valMove: r2(val1 - val0), jeBal: je && Math.abs(sum(je.lines, l => num(l.dr)) - sum(je.lines, l => num(l.cr))) < 0.01, hist: S.priceHist.slice(h0).map(h => h.kind).join(','), np: it.needPrint, cost: it.cost, tb: checkBalanced() };
  // بدون رصيد: ما فيه قيد
  const it2 = S.items.find(i => isStock(i) && Math.abs(stockQty(i.id)) < 0.0001) || S.items.find(i => i.unit === 'خدمة'); const j0 = S.journals.length;
  const r2_ = costApply([{ it: it2, cost: num(it2.cost) + 5 }], {}); out.noStockJE = !r2_.je && S.journals.length === j0;
  // سعر المجموعة × المساحة لقطعة سجاد
  const pc = S.items.find(i => costBasis(i).k === 'm2'); out.piece = pc ? { f: costBasis(pc).f, ok: r2(100 * costBasis(pc).f) > 0 } : null;
  return out;
});
ok('التكلفة والأسعار: تعديل تكلفة صنف عليه رصيد = قيد إعادة تقييم متوازن (المخزون = الرصيد × الفرق) والميزان متوازن', cst9.delta === cst9.exp && cst9.invMove === cst9.exp && cst9.obMove === -cst9.exp && cst9.valMove === cst9.exp && cst9.jeBal && cst9.tb.tbOk && cst9.tb.bsOk, JSON.stringify(cst9));
ok('التكلفة والأسعار: السجل (سعر + تكلفة)، علامة «تحتاج طباعة»، وبدون رصيد ما فيه قيد', cst9.hist === 'price,cost' && cst9.np === true && cst9.noStockJE, JSON.stringify({ h: cst9.hist, np: cst9.np, ns: cst9.noStockJE, piece: cst9.piece }));
for (const v of ['g', 'i', 'p']) { await page.evaluate(v => { location.hash = '#/pricing?t=cost&v=' + v; }, v); await page.waitForSelector('#cv'); await page.waitForTimeout(250); }
await page.evaluate(() => { location.hash = '#/pricing?t=cost&v=i'; }); await page.waitForSelector('.ci-c');
await page.fill('#cf-q', ''); const firstId = await page.$eval('#ci-t tr[data-id]', tr => tr.dataset.id);
await page.fill(`#ci-t tr[data-id="${firstId}"] .ci-p`, '999'); await page.waitForTimeout(100);
const cui9 = await page.evaluate(() => ({ n: $('#ci-n').textContent, m: $('#ci-t tr.hl .ci-m').textContent }));
await page.click('#ci-go'); await page.waitForSelector('.modal #cp-r'); await page.fill('.modal #cp-r', 'اختبار الشاشة'); await page.click('.modal .btn.primary'); await page.waitForTimeout(300);
const cui92 = await page.evaluate(id => ({ p: item(id).price, np: item(id).needPrint, hist: S.priceHist.slice(-1)[0].reason }), firstId);
await page.evaluate(() => { location.hash = '#/pricing?t=cost&v=p'; }); await page.waitForSelector('#cv'); const npN9 = await page.$$eval('#cv tbody tr', t => t.length);
ok('شاشة التكلفة والأسعار: تعديل سعر صنف → معاينة → اعتماد → يظهر في «تحتاج طباعة»', cui9.n === '1' && cui92.p === 999 && cui92.np && cui92.hist === 'اختبار الشاشة' && npN9 >= 2, JSON.stringify({ cui9, cui92, npN9 }));
// ---------- لوحة اختيار الأصناف ----------
const scp = await page.evaluate(() => {
  const base = S.items[0], mk = (code, name, x) => S.items.push({ ...base, id: 'sc-' + code, code, name, barcode: '', ...x });
  mk('06-501-080150', 'قطعة صغيرة', { unit: 'قطعة', dept: 'قطع سجاد', group: '06-501', size: '', width: 0 }); mk('06-501-200300', 'قطعة متوسطة', { unit: 'قطعة', dept: 'قطع سجاد', group: '06-501', size: '', width: 0 });
  mk('06-502-300400', 'قطعة كبيرة', { unit: 'قطعة', dept: 'قطع سجاد', group: '06-502', size: '', width: 0 }); mk('01-501-12', 'موكيت', { unit: 'م طولي', dept: 'موكيت سادة', group: '01-501', width: 4 });
  const pool = S.items.filter(i => String(i.id).startsWith('sc-')), sc = { depts: ['قطع سجاد'] };
  const h = scopePanel(sc, { pool }), d = document.createElement('div'); d.innerHTML = h; document.body.appendChild(d);
  const out = { groups: [...new Set(pool.filter(i => scopeHit(sc, i, 'groups')).map(i => i.group))].join(','), hasSizes: !!d.querySelector('[data-sec=sizes]'), hasWidths: !!d.querySelector('[data-sec=widths]'), sizeOrder: [...d.querySelectorAll('[data-sk=sizes]')].map(b => b.dataset.sv).join('|') };
  sc.sizeBand = ['l']; out.large = pool.filter(i => inScope(sc, i)).map(i => i.code).join(',');
  sc.sizeBand = []; sc.depts = ['موكيت سادة']; d.innerHTML = scopePanel(sc, { pool }); out.rollW = !!d.querySelector('[data-sec=widths]') && !d.querySelector('[data-sec=sizes]');
  out.sum = scopeSummary({ depts: ['قطع سجاد'], groups: ['06-501'], sizeBand: ['s'] }).join(' | ');
  d.remove(); S.items = S.items.filter(i => !String(i.id).startsWith('sc-')); return out;
});
ok('لوحة الاختيار: المجموعات حسب القسم، المقاس للقطع فقط مرتب بالمساحة، العرض للرولات فقط، وفئة الحجم', scp.groups === '06-501,06-502' && scp.hasSizes && !scp.hasWidths && scp.sizeOrder === '80×150|200×300|300×400' && scp.large === '06-502-300400' && scp.rollW && /المجموعة: قطع سجاد/.test(scp.sum) && /رقم الصنف: 06-501/.test(scp.sum), JSON.stringify(scp));
const agn = await page.evaluate(() => {
  const base = S.items[0], mk = (code, name, group) => S.items.push({ ...base, id: 'gn-' + code, code, name, group, barcode: '' });
  mk('03-901-BEIGE', 'سجاد كافيار 8235 بيج - كريم', '03-901'); mk('03-901-WHITE', 'سجاد كافيار 8235 ابيض - كريم', '03-901');
  mk('01-902-0701', 'موكيت كاتلوب لين 7473 رقم 701', '01-902'); mk('06-903-1', 'سجاد قطع BRITA بريتا ( 411 )', '06-903'); mk('03-904-1', 'سجاد لازوردي 93 عرض 5 م بيج - بني', '03-904'); mk('03-904-2', 'سجاد لازوردي 93 عرض 5 م كريم - سماوي', '03-904'); mk('06-903-2', 'سجاد قطع BRITA بريتا ( 412 )', '06-903');
  const saved = S.settings.groupNames; S.settings.groupNames = { ...(saved || {}), '03-901': 'كافيار' };
  const o = { saved: groupName('03-901'), a1: groupName('01-902'), a2: groupName('06-903'), a3: groupName('03-904'), un: savedGroupName('01-902'), ver: /نسخة \d{4}-\d\d-\d\d \d\d:\d\d/.test(document.querySelector('.app-ver')?.textContent || '') };
  S.settings.groupNames = { ...(saved || {}) }; delete S.settings.groupNames['03-901']; o.auto = groupName('03-901');
  if (!saved) delete S.settings.groupNames; S.items = S.items.filter(i => !String(i.id).startsWith('gn-')); return o;
});
ok('اسم المجموعة التلقائي من أسماء أصنافها (المحفوظ يغلب)', agn.saved === 'كافيار' && agn.auto === 'سجاد كافيار 8235' && agn.a1 === 'موكيت كاتلوب لين 7473' && agn.a2 === 'سجاد قطع BRITA بريتا' && agn.a3 === 'سجاد لازوردي 93' && agn.un === '' && agn.ver, JSON.stringify(agn));
await page.evaluate(() => { PB.f = { depts: [], widths: [], sizes: [], sizeBand: [], groups: [], models: [] }; PB.rows = null; location.hash = '#/pricing?t=bulk&x=1'; }); await page.waitForSelector('[data-scp]');
const d0 = await page.$eval('[data-sk=depts]', b => b.dataset.sv); await page.click(`[data-sk=depts][data-sv="${d0}"]`); await page.waitForTimeout(250);
let gN = -1, gN0 = 0; if (await page.$('.scp-gq')) { gN = await page.$$eval('.scp-gl [data-g]', xs => xs.length); await page.fill('.scp-gq', 'zzzz'); await page.waitForTimeout(250); gN0 = await page.$$eval('.scp-gl [data-g]', xs => xs.length); await page.fill('.scp-gq', ''); await page.waitForTimeout(250); }
const sumT = await page.textContent('.scp-sum'); await page.click('[data-sa=clear]'); await page.waitForTimeout(250); const sumT2 = await page.textContent('.scp-sum');
ok('لوحة الاختيار في التعديل الجماعي: ملخص، بحث المجموعات، ومسح الكل', sumT.includes('المجموعة: ' + d0) && gN0 === 0 && sumT2.includes('كل الأصناف'), JSON.stringify({ gN, gN0, sumT: sumT.slice(0, 80), sumT2: sumT2.slice(0, 40) }));
ok('تقرير أصناف التصفية', mx.rep && mx.rep.sq === 1 && mx.rep.n === 1, JSON.stringify(mx.rep));
let cmErr = errors.length;
for (const h of ['#/reports?r=i-sizes', '#/pricing?t=clear', '#/reports?r=q-clearance', '#/comm', '#/comm?t=plans', '#/comm?t=sellers', '#/comm?t=goals', '#/comm?t=cycles', '#/comm?t=pay', '#/comm?t=mine', '#/reports?r=m-sales', '#/reports?r=m-due', '#/reports?r=m-goals', '#/reports?r=m-newcust', '#/reports?r=m-depts', '#/reports?r=m-rank']) { await page.evaluate(h => { location.hash = h; }, h); await page.waitForTimeout(150); }
await page.evaluate(() => { location.hash = '#/comm?t=cycles'; }); await page.waitForTimeout(150); await page.click('#cm-v tr.click'); await page.waitForSelector('.modal'); await page.screenshot({ path: path.join(OUT, 'erp-comm-cycle.png') }); await page.click('.modal .x');
await page.evaluate(() => { location.hash = '#/comm?t=plans'; }); await page.waitForTimeout(150); await page.click('#cm-v tr.click'); await page.waitForSelector('.modal'); await page.click('.modal .x');
await page.evaluate(() => { location.hash = '#/comm?t=goals'; }); await page.waitForTimeout(150); await page.screenshot({ path: path.join(OUT, 'erp-comm-goals.png') }); await page.click('#cm-v tr.click'); await page.waitForSelector('.modal'); await page.click('.modal .x');
await page.click('#tg-new'); await page.waitForSelector('.modal [name=value]'); await page.fill('.modal [name=name]', 'هدف من الواجهة'); await page.fill('.modal [name=value]', '9000'); await page.selectOption('.modal [name=emp]', { index: 1 }); await page.fill('.modal [name=value]', '9000'); await page.waitForFunction(() => document.querySelector('.modal [name=value]').value === '9000'); await page.click('.modal-f .btn.primary'); await page.waitForTimeout(250);
const uiGoal = await page.evaluate(() => !!S.targets.find(t => t.name === 'هدف من الواجهة' && t.value === 9000 && t.to === periodEnd('month', t.from)));
ok('إضافة هدف من شاشة الأهداف', uiGoal);
await page.evaluate(() => { location.hash = '#/comm'; }); await page.waitForTimeout(150); await page.screenshot({ path: path.join(OUT, 'erp-comm-dash.png'), fullPage: true });
ok('شاشات العمولات (7 تبويبات + نافذة الدورة والخطة والهدف) بدون أخطاء', errors.length === cmErr, errors.slice(cmErr).join(' | '));
await bal('بعد العمولات');
// لقطات الكمبيوتر
for (const [h, n] of [['#/home', 'erp-home'], ['#/reports?r=d-gm&from=2000-01-01', 'erp-gm'], ['#/list/inv', 'erp-invoices'], ['#/forms', 'erp-forms'], ['#/leads', 'erp-leads']]) { await page.evaluate(h => { location.hash = h; }, h); await page.waitForTimeout(250); await page.screenshot({ path: path.join(OUT, n + '.png') }); }
// الجوال 390
const m = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, isMobile: true, hasTouch: true });
await m.addInitScript(() => { try { localStorage.setItem('t-cloud-off', '1'); } catch (e) { } });
// ===== رقم الصنف: الوراثة، سعر خاص، القطع بالمتر المربع، أسعار الشراء، التقارير والتحليلات =====
const pr = await page.evaluate(() => {
  const mk = (id, code, name, dept, unit, size) => { const o = { id, code, name, dept, unit, active: true, cost: 0, price: 0 }; if (size) o.size = size; applyItemCode(o); S.items.push(o); return o; };
  const a = mk('pt-a', '01-777-0101', 'موكيت تجربة 777 رقم 101', 'موكيت سادة', 'م طولي'), b = mk('pt-b', '01-777-0102', 'موكيت تجربة 777 رقم 102', 'موكيت سادة', 'م طولي');
  const c = mk('pt-c', '06-778-200300', 'سجاد قطع تجربة 778 200*300', 'قطع سجاد', 'قطعة'), d = mk('pt-d', '06-778-160230', 'سجاد قطع تجربة 778 160*230', 'قطع سجاد', 'قطعة');
  const z = mk('pt-z', '993-55-1', 'متنوع تجربة', 'قطع سجاد', 'قطعة'); prodTouch();
  const o = { pa: prodOf(a), pz: prodOf(z), misc: isMiscItem(z), v: varOf(a), n: prodItems('01-777').length, basis: prodBasis('06-778') };
  gpAll()['01-777'] = { price: 50 }; gpAll()['06-778'] = { price: 100 };
  o.inhA = prodInherit(a); o.inhC = prodInherit(c); o.r600 = roundPrice(100 * costBasis(c).f); o.fC = costBasis(c).f; o.inhD = prodInherit(d);
  const e = mk('pt-e', '01-777-0103', 'موكيت تجربة 777 رقم 103', 'موكيت سادة', 'م طولي'); prodFillNew(e); o.newE = e.price; prodTouch();
  b.price = 55; prodPriceOnSave(b, { price: 50 }, false); o.ownB = b.ownPrice;
  b.ownPrice = false; prodPriceOnSave(b, { price: 55, ownPrice: true }, false); o.backB = b.price;
  c.price = o.inhC; o.m2C = priceM2(c);
  // أسعار الشراء: استلامين بسعرين + فرق فاتورة + تحويل لفرع ثاني
  const br = S.branches[0].id, br2 = (S.branches[1] || S.branches[0]).id;
  addMove({ date: '2026-01-05', itemId: 'pt-a', branch: br, qty: 100, cost: 20, refType: 'grn', refId: 'x1', refNo: 'GRN-T1' });
  addMove({ date: '2026-02-05', itemId: 'pt-a', branch: br, qty: 50, cost: 26, refType: 'grn', refId: 'x2', refNo: 'GRN-T2' });
  addMove({ date: '2026-02-06', itemId: 'pt-a', branch: br, qty: 0, cost: 0, val: 150, refType: 'bill', refId: 'x3', refNo: 'BILL-T' });
  addMove({ date: '2026-02-07', itemId: 'pt-a', branch: br2, qty: 30, cost: 22, refType: 'trf', refId: 'x4', refNo: 'TRF-T' });
  const s1 = buyStats('pt-a'), s2 = buyStats('pt-a', { branch: br2 });
  Object.assign(o, { last: s1.last, avg: s1.avg, qty: s1.qty, ld: s1.lastDate, tq: s2.trfQty, ta: s2.trfAvg, same: br === br2 });
  const rep = id => REPORTS.find(r => r.id === id);
  const sp = rep('s-prod'), ip = rep('i-prod').run({ to: today(), prod: '01-777' }), pb = rep('p-buy-avg').run({ to: today(), prod: '01-777' });
  o.rep = !!sp && ip.rows.length === 3 && pb.rows.some(r => r.code === '01-777-0101' && r.last === 26);
  o.filt = rep('s-item').f.includes('prod') && rep('i-val') ? rep('i-val').f.includes('prod') : rep('s-item').f.includes('prod');
  return o;
});
ok('رقم الصنف: يُستخرج من الرقم، و993 متنوع بدون رقم صنف، والقطع أساسها المتر المربع', pr.pa === '01-777' && pr.pz === '' && pr.misc && pr.v === '0101' && pr.n === 2 && pr.basis === 'm2', JSON.stringify(pr));
ok('السعر الموحد يورَث للألوان والجديد، والقطعة = سعر م² × مساحتها', pr.inhA === 50 && pr.newE === 50 && pr.fC === 6 && pr.inhC === pr.r600 && pr.inhC > pr.inhD && Math.abs(pr.m2C - pr.inhC / 6) < 0.01, JSON.stringify(pr));
ok('تعديل السعر يدوياً يعلّم «سعر خاص»، وإلغاؤه يرجّع السعر الموحد', pr.ownB === true && pr.backB === 50, JSON.stringify(pr));
ok('سعر الشراء الأساسي (الأخير) والمتوسط المرجّح مع فرق الفاتورة والتحويل للفرع', pr.last === 26 && pr.avg === 23 && pr.qty === 150 && pr.ld === '2026-02-05' && (pr.same || (pr.tq === 30 && pr.ta === 22)), JSON.stringify(pr));
ok('تقارير رقم الصنف (مبيعات/مخزون بالألوان/أسعار الشراء) وفلتر رقم الصنف بالتقارير', pr.rep && pr.filt, JSON.stringify(pr));
const pgs = {};
for (const h of ['#/products', '#/product?g=01-777', '#/product?g=06-778', '#/analytics', '#/analytics?p=y12&prod=01-777', '#/reports?r=s-prod', '#/reports?r=i-prod&prod=01-777', '#/reports?r=p-buy-avg', '#/home']) {
  await page.evaluate(h => { location.hash = h; }, h); await page.waitForTimeout(250);
  pgs[h] = await page.evaluate(() => ({ t: document.querySelector('main, #view, .view')?.textContent.length || document.body.textContent.length, err: /خطأ|undefined|NaN/.test(document.querySelector('#view')?.textContent || '') }));
}
await page.evaluate(() => { location.hash = '#/product?g=01-777'; }); await page.waitForTimeout(250); await page.screenshot({ path: path.join(OUT, 'erp-product.png'), fullPage: true });
const pcard = await page.evaluate(() => ({ rows: document.querySelectorAll('#pp-t tbody tr').length, edit: !!document.querySelector('a[href*="pricing?t=edit&v=g&g=01-777"]'), inp: document.querySelectorAll('.pp-ip').length, crumb: document.querySelector('.pcode')?.textContent || '', kpi: document.querySelector('.kpis')?.textContent || '' }));
ok('بطاقة رقم الصنف: المجموعة ← رقم الصنف ← الألوان، الكمية الكاملة وكل لون، والسعر يتعدّل من الشاشة الموحّدة', pcard.rows >= 3 && pcard.edit && !pcard.inp && /01/.test(pcard.crumb) && /777/.test(pcard.crumb) && /الكمية الكاملة/.test(pcard.kpi), JSON.stringify(pcard));
await page.evaluate(() => { location.hash = '#/analytics?p=y12'; }); await page.waitForTimeout(300); await page.screenshot({ path: path.join(OUT, 'erp-analytics.png'), fullPage: true });
const azc = await page.evaluate(() => ({ cards: document.querySelectorAll('.az-c').length, bars: document.querySelectorAll('.azb-r').length, line: !!document.querySelector('.az-line path.cur') }));
await page.evaluate(() => { const b = document.querySelector('.azb-r[data-f=dept]'); if (b) b.click(); }); await page.waitForTimeout(300);
azc.cross = await page.evaluate(() => /dept=/.test(location.hash) && !!document.querySelector('.az-chip'));
ok('التحليلات: شرائح، مؤشرات، اتجاه، أعمدة تفلتر الصفحة كلها، وجدول لكل رسم', azc.cards >= 6 && azc.line && (azc.bars === 0 || azc.cross), JSON.stringify(azc));
ok('صفحات رقم الصنف والتحليلات تفتح بدون أخطاء', Object.values(pgs).every(x => !x.err), JSON.stringify(pgs));
// سجل خروج البضاعة: إذن خروج جزئي بالمسح + منع الرول الخطأ + منع إلغاء فاتورة خرجت + إذن صرف عينات بقيده + التقارير
const ex = await page.evaluate(async () => {
  const o = {}, br = S.branches[0].id, it = S.items.find(i => i.code === '1002');
  const P = d => { d.id = uid(); d.status = 'draft'; S.docs.push(d); postDoc(d); return d; };
  const inv = P({ type: 'inv', date: today(), branch: br, partner: 'cash', method: 'cash', paid: 1e9, lines: autoRolls([{ itemId: it.id, qty: 3, price: 75 }], br) });
  o.needs = gpNeeds(inv); o.door0 = gpDoor(inv);
  const g = gpNewFrom(inv), l0 = g.lines[0], rl = roll(l0.rollId), other = S.rolls.find(r => r.itemId === it.id && r.id !== l0.rollId);
  try { gpScan(g, other.no); o.wrong = 'لم يُمنع'; } catch (e) { o.wrong = 'مُنع'; }
  try { const g2 = JSON.parse(JSON.stringify(g)); g2.lines[0].out = 99; gpCheck(g2); o.over = 'لم يُمنع'; } catch (e) { o.over = 'مُنع'; }
  l0.out = 1; o.scan = gpScan(g, rl.no).startsWith('✔') && l0.ok; g.lines = [l0];
  g.status = 'out'; g.outBy = 'اختبار'; g.outAt = new Date().toISOString(); gpSave(g);
  o.door1 = gpDoor(inv); o.needs1 = gpNeeds(inv); o.rem1 = gpRemLines(inv).map(l => l.rem).join(',');
  const g3 = gpNewFrom(inv); g3.lines.forEach(l => { l.ok = true; }); g3.status = 'delivered'; gpSave(g3);
  o.door2 = gpDoor(inv); o.needs2 = gpNeeds(inv);
  try { cancelDoc(inv, 'اختبار'); o.cancelOut = 'لم يُمنع'; } catch (e) { o.cancelOut = /خرجت/.test(e.message) ? 'مُنع' : e.message; }
  const inv2 = P({ type: 'inv', date: today(), branch: br, partner: 'cash', method: 'cash', paid: 1e9, lines: autoRolls([{ itemId: it.id, qty: 1, price: 75 }], br) });
  const gd = gpNewFrom(inv2); gpSave(gd); cancelDoc(inv2, 'اختبار'); o.draftCancelled = gpFind(gd.id).status;
  try { P({ type: 'iss', date: today(), branch: br, reason: 'صرف لمشروع', projectId: '', lines: autoRolls([{ itemId: it.id, qty: 1 }], br) }); o.noProj = 'لم يُمنع'; } catch (e) { o.noProj = 'مُنع'; S.docs = S.docs.filter(d => d.status !== 'draft' || d.type !== 'iss'); }
  const j0 = S.journals.length, q0 = stockQty(it.id, br);
  const iss = P({ type: 'iss', date: today(), branch: br, reason: 'عينات', recipient: 'معرض', lines: autoRolls([{ itemId: it.id, qty: 1.5 }], br) });
  const je = S.journals.slice(j0).find(j => j.refId === iss.id) || S.journals[S.journals.length - 1];
  o.iss = { st: iss.status, dq: r3(stockQty(it.id, br) - q0), dr: (je.lines.find(l => num(l.dr) > 0) || {}).acc === L('sampleExp'), bal: Math.abs(sum(je.lines, l => num(l.dr)) - sum(je.lines, l => num(l.cr))) < 0.01, gp: gpNeeds(iss) };
  const rep = id => REPORTS.find(r => r.id === id).run({ from: today(), to: today() });
  const xr = rep('x-reg'), xn = rep('x-noinv'), xp = rep('x-pending'), xk = rep('x-kind'), xs = rep('x-samples');
  o.rep = { reg: xr.rows.some(r => r.docNo === inv.no && r.k === 'بيع' && r.sales > 0 && r.party) && !xr.cols.some(c => ['by', 'ap', 'door', 'br'].includes(c.k)) && !xr.note && xr.cols.some(c => c.k === 'sales'), noinv: xn.rows.some(r => r.docNo === iss.no), pend: xp.rows.some(r => r.no === iss.no) && !xp.rows.some(r => r.no === inv.no), kind: xk.rows.some(r => r.name === 'عينات'), samples: xs.rows.length > 0, cancelled: !xr.rows.some(r => r.docNo === inv2.no) };
  const dd = REPORTS.find(r => r.id === 'x-daily-d').run({ from: today(), to: today() }), ddM = REPORTS.find(r => r.id === 'x-daily-d').run({ from: today(), to: today(), opt: 'cash' });
  o.dd = { item: dd.rows.some(r => r.docNo === inv.no && r.code === it.code && r.pay === 'نقدي' && /اختبار/.test(r.out)), ap: dd.rows.some(r => r.docNo === iss.no && /صرف:/.test(r.ap) === !!iss.approvedBy && r.pay === '—'), sum: dd.rows.some(r => /^مجموع /.test(r.docNo) && /نقدي/.test(r.pay)), kpi: dd.kpis.some(k => k.t === 'نقدي'), filt: ddM.rows.every(r => /^مجموع /.test(r.docNo) || r.pay === 'نقدي') && !ddM.rows.some(r => r.docNo === iss.no) };
  o.xn = REPORTS.filter(r => r.cat === 'خروج البضاعة').length;
  commit(); window.__exInv = inv.id; window.__exIss = iss.id; return o;
});
ok('خروج البضاعة: إذن خروج جزئي بالمسح ثم الباقي — حالة الباب لم تخرج ← جزئياً ← كاملة', ex.needs && ex.door0 === 'none' && ex.scan && ex.door1 === 'partial' && ex.needs1 && ex.door2 === 'full' && !ex.needs2, JSON.stringify(ex));
ok('خروج البضاعة: يرفض رول غير المسجّل وكمية أكبر من المتبقي', ex.wrong === 'مُنع' && ex.over === 'مُنع', JSON.stringify(ex));
ok('خروج البضاعة: يمنع إلغاء فاتورة خرجت بضاعتها، ويلغي الأذونات اللي ما خرجت', ex.cancelOut === 'مُنع' && ex.draftCancelled === 'cancelled', JSON.stringify(ex));
ok('إذن صرف عينات: ينقص المخزون وقيده مدين العينات المجانية ومتوازن، والمشروع بدون اختيار يُمنع', ex.iss.st === 'posted' && ex.iss.dq === -1.5 && ex.iss.dr && ex.iss.bal && ex.iss.gp && ex.noProj === 'مُنع', JSON.stringify(ex.iss));
ok('الخروج اليومي التفصيلي: الأصناف + طريقة الدفع + المعتمد ومن اعتمد الخروج + مجموع كل يوم لكل طريقة دفع + فلتر الدفع', Object.values(ex.dd).every(Boolean), JSON.stringify(ex.dd));
ok('تقارير خروج البضاعة: السجل، مفوتر وما طلع، بدون فاتورة، حسب السبب، العينات (' + ex.xn + ' تقرير)', Object.values(ex.rep).every(Boolean) && ex.xn >= 20, JSON.stringify(ex.rep));
const exPg = {};
for (const h of ['#/reports?r=x-daily-d', '#/exits?t=reg', '#/exits?t=pending', '#/exits?t=gps', '#/exits?t=set', '#/list/iss', '#/gp/new?src=' + await page.evaluate(() => window.__exIss), '#/doc/inv/' + await page.evaluate(() => window.__exInv), '#/reports?r=x-reg', '#/reports?r=x-daily-d', '#/home']) {
  const b = errors.length; await page.evaluate(h => { location.hash = h; }, h); await page.waitForTimeout(300);
  exPg[h] = await page.evaluate(() => ({ len: (document.querySelector('#view')?.textContent || '').length, bad: /undefined|NaN|\[object/.test(document.querySelector('#view')?.textContent || '') })); exPg[h].err = errors.length - b;
}
exPg.scanUI = await page.evaluate(async () => { location.hash = '#/gp/new?src=' + window.__exIss; await new Promise(r => setTimeout(r, 300)); const i = document.querySelector('#gp-code'); if (!i) return 'no-input'; const g = gpNewFrom(doc(window.__exIss)); const r = roll(g.lines[0].rollId); i.value = r ? r.no : (item(g.lines[0].itemId) || {}).code; i.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter' })); await new Promise(r => setTimeout(r, 100)); return document.querySelector('#gp-msg')?.textContent || ''; });
await page.screenshot({ path: path.join(OUT, 'erp-gp.png'), fullPage: true });
await page.evaluate(() => { location.hash = '#/exits?t=reg'; }); await page.waitForTimeout(300); await page.screenshot({ path: path.join(OUT, 'erp-exits.png'), fullPage: true });
ok('شاشات خروج البضاعة (السجل، الانتظار، الأذونات، الإعدادات، إذن جديد بالمسح) بدون أخطاء', Object.entries(exPg).filter(([k]) => k !== 'scanUI').every(([, v]) => !v.bad && !v.err && v.len > 50) && /✔/.test(exPg.scanUI), JSON.stringify(exPg));
await bal('بعد خروج البضاعة');
const xc = await page.evaluate(async () => {
  const has = () => [...document.querySelectorAll('.report-paper th')].some(th => /التكلفة/.test(th.textContent));
  location.hash = '#/reports?r=x-reg'; await new Promise(r => setTimeout(r, 400)); const off = has(), box = !!document.querySelector('#r-f [name=xc]');
  document.querySelector('#r-f [name=xc]').checked = true; document.querySelector('#r-go').click(); await new Promise(r => setTimeout(r, 400)); const on = has(), url = /xc=true/.test(location.hash);
  document.querySelector('#r-out').click(); await new Promise(r => setTimeout(r, 300)); const prOn = [...document.querySelectorAll('.viewer th')].some(th => /التكلفة/.test(th.textContent)); document.querySelector('.viewer [data-a=close]').click();
  document.querySelector('#r-f [name=xc]').checked = false; document.querySelector('#r-go').click(); await new Promise(r => setTimeout(r, 400));
  document.querySelector('#r-out').click(); await new Promise(r => setTimeout(r, 300)); const prOff = [...document.querySelectorAll('.viewer th')].some(th => /التكلفة/.test(th.textContent)); document.querySelector('.viewer [data-a=close]').click();
  location.hash = '#/exits?t=reg'; await new Promise(r => setTimeout(r, 300)); const sOff = [...document.querySelectorAll('#view th')].some(th => th.textContent === 'التكلفة');
  location.hash = '#/exits?t=reg&xc=1'; await new Promise(r => setTimeout(r, 300)); const sOn = [...document.querySelectorAll('#view th')].some(th => th.textContent === 'التكلفة');
  return { box, off, on, url, prOn, prOff, sOff, sOn };
});
const psg = await page.evaluate(async () => {
  location.hash = '#/reports?r=x-reg&from=2026-01-01'; await new Promise(r => setTimeout(r, 500));
  const pp = document.querySelector('.report-paper .paper'), sig = paperPsigs(pp);
  const blob = await toPdf(pp), txt = await blob.text(), pages = (txt.match(/\/Type\s*\/Page[^s]/g) || []).length;
  const durl = await new Promise(r => { const fr = new FileReader(); fr.onload = () => r(fr.result); fr.readAsDataURL(blob); });
  const daily = REPORTS.find(r => r.id === 'x-daily-d').run({ from: today(), to: today() });
  const holder = document.createElement('div'); holder.id = 'print-root'; holder.appendChild(pp.cloneNode(true)); const st = document.createElement('style'); st.textContent = printPageCss(pp.closest('.paper') || pp); holder.appendChild(st); document.body.appendChild(holder); document.body.classList.add('printing');
  return { durl, sig: sig.join('|'), pages, noDoor: !daily.cols.some(c => c.k === 'door'), word: [...pp.querySelectorAll('.sigs .sig b')].map(b => b.textContent).join('|') };
});
fs.writeFileSync(path.join(OUT, 'erp-exit-topdf.pdf'), Buffer.from(psg.durl.split(',')[1], 'base64')); delete psg.durl;
const rsn = await page.evaluate(() => { const rep = REPORTS.find(r => r.id === 'x-daily-d'), a = rptIssue(rep, { from: '2026-12-08', to: '2026-12-08', b: '' }), a2 = rptIssue(rep, { from: '2026-12-08', to: '2026-12-08', b: '' }), b = rptIssue(rep, { from: '2026-12-07', to: '2026-12-07', b: '' }), k = REPORTS.find(r => r.id === 'k-issued').run({ from: '', to: today() });
  return { a: a.label, a2: a2.label, b: b.label, diff: a.no !== b.no && a.no === a2.no, reg: k.rows.length >= 2 }; });
ok('كل تقرير يومي برقم متسلسل مختلف، وإعادة الطباعة «نسخة n»، وسجل التقارير المصدرة', rsn.diff && /نسخة 2/.test(rsn.a2) && rsn.reg, JSON.stringify(rsn));
await page.emulateMedia({ media: 'print' }); await page.pdf({ path: path.join(OUT, 'erp-exit-print.pdf'), format: 'A4', landscape: true, preferCSSPageSize: true }); await page.emulateMedia({ media: 'screen' });
await page.evaluate(() => { document.getElementById('print-root').remove(); document.body.classList.remove('printing'); });
ok('تقارير الخروج: توقيع مسؤول الفرع والمحاسب أسفل كل صفحة (PDF وطباعة وWord) وبدون عمود الباب في اليومي التفصيلي', psg.sig === 'مسؤول الفرع|المحاسب' && psg.pages >= 1 && psg.noDoor && psg.word === 'مسؤول الفرع|المحاسب', JSON.stringify(psg));
ok('التكلفة في تقارير الخروج اختيارية: مخفية افتراضياً وفي الطباعة، وتظهر بخيار «إظهار التكلفة»', xc.box && !xc.off && xc.on && xc.url && xc.prOn && !xc.prOff && !xc.sOff && xc.sOn, JSON.stringify(xc));
await page.evaluate(() => { location.hash = '#/reports?r=x-daily-d'; }); await page.waitForTimeout(500); await page.screenshot({ path: path.join(OUT, 'erp-exit-daily.png') });
const tv = await page.evaluate(async () => { const d = S.docs.find(x => x.type === 'trf' && ['sent', 'posted'].includes(x.status)); if (!d) return { none: true }; location.hash = '#/doc/trf/' + d.id; await new Promise(r => setTimeout(r, 300)); const c = [...document.querySelectorAll('.card h3')].find(h => h.textContent.includes('تكلفة التحويل')); return { ok: !!c, rows: c ? c.closest('.card').querySelectorAll('tbody tr').length : 0 }; });
ok('التحويل المخزني يعرض تكلفة كل صنف وقيمته ومتوسط الوارد للفرع المستلم', tv.none || (tv.ok && tv.rows > 0), JSON.stringify(tv));
// أصناف ناقصة: سعر + رصيد افتتاحي يدوي
await page.evaluate(() => { location.hash = '#/missing?g=01-777'; }); await page.waitForSelector('#ms-t');
const ms0 = await page.evaluate(() => ({ rows: document.querySelectorAll('#ms-t tbody tr').length, j: S.journals.length, ob: S.docs.filter(d => d.type === 'ob').length }));
await page.fill('.ms-i[data-id="pt-b"][data-k="price"]', '61'); await page.fill('.ms-i[data-id="pt-b"][data-k="qty"]', '40'); await page.fill('.ms-i[data-id="pt-b"][data-k="cost"]', '18'); await page.fill('.ms-i[data-id="pt-b"][data-k="rolls"]', '25,15');
await page.click('#ms-save'); await page.waitForSelector('.modal'); await page.click('.modal .btn.primary'); await page.waitForTimeout(400);
const ms1 = await page.evaluate(() => { const it = item('pt-b'), d = S.docs.filter(d => d.type === 'ob').pop(), j = S.journals[S.journals.length - 1]; return { price: it.price, own: it.ownPrice, q: stockQty('pt-b'), rolls: S.rolls.filter(r => r.itemId === 'pt-b').length, cost: it.cost, ob: S.docs.filter(d => d.type === 'ob').length, st: d.status, bal: j ? Math.abs(j.lines.reduce((a, l) => a + (+l.dr || 0) - (+l.cr || 0), 0)) < 0.01 : false, v: j ? j.lines.reduce((a, l) => a + (+l.dr || 0), 0) : 0 }; });
ok('أصناف ناقصة: سعر يدوي (سعر خاص) + كمية وتكلفة ورولات ← رصيد افتتاحي مرحّل بقيد متوازن', ms0.rows >= 1 && ms1.price === 61 && ms1.own === true && ms1.q === 40 && ms1.rolls === 2 && ms1.cost === 18 && ms1.ob === ms0.ob + 1 && ms1.st === 'posted' && ms1.bal && Math.abs(ms1.v - 720) < 0.01, JSON.stringify({ ms0, ms1 }));
// إدخال الأرقام: إنجليزية + انتقال بإنتر/تاب + فرع واحد
await page.evaluate(() => { location.hash = '#/doc/inv/new'; }); await page.waitForTimeout(600);
const ni = await page.evaluate(() => { const ins = [...document.querySelectorAll('#view input')]; return { num: ins.filter(i => i.dataset.num).length, raw: ins.filter(i => i.type === 'number').length, conv: enDigits('١٢٫٥ ۳') }; });
if (await page.$('#add-line')) { await page.click('#add-line'); await page.waitForTimeout(150); }
const q1 = await page.$('#lines .l-qty');
let nav = { skip: true };
if (q1) { await q1.click(); await page.keyboard.type('١٢'); const v = await page.evaluate(() => document.activeElement.value); await page.keyboard.press('Enter'); await page.waitForTimeout(200); nav = await page.evaluate(v => ({ v, moved: !document.activeElement.classList.contains('l-qty') && document.activeElement.tagName === 'INPUT' }), v); }
ok('إدخال الأرقام: تحويل الأرقام العربية للإنجليزية، حقول نصية رقمية، وإنتر ينقل للحقل التالي', ni.num > 0 && ni.raw === 0 && ni.conv === '12.5 3' && (nav.skip || (nav.v === '12' && nav.moved)), JSON.stringify({ ni, nav }));
// نقطة البيع الحديثة: عميل سريع + دفع مقسّم نقدي + مدى + الباقي + تعليق واسترجاع
await page.evaluate(() => { POS = null; location.hash = '#/home'; }); await page.waitForTimeout(100);
await page.evaluate(() => { location.hash = '#/pos'; }); await page.waitForSelector('#p-q');
const spItem = await page.evaluate(() => { const it = S.items.find(i => i.active !== false && isStock(i) && !isRollItem(i) && stockQty(i.id, POS.W.branch) >= 3); return it && it.id; });
await page.click(`.pos-it[data-id="${spItem}"]`); await page.waitForTimeout(150);
await page.click('#p-hold'); await page.waitForTimeout(200);
const held = await page.evaluate(() => ({ n: posHolds().length, empty: POS.W.lines.length === 0 }));
await page.click('#p-holds'); await page.waitForSelector('.pos-hi'); await page.click('.pos-hi >> nth=-1'); await page.waitForTimeout(250);
const resumed = await page.evaluate(() => POS.W.lines.length);
await page.click('.pos-ln .p-inc'); await page.waitForTimeout(150);
await page.fill('#p-qn', 'عميل سريع اختبار'); await page.fill('#p-qp', '٠٥٥١٢٣٤٥٦٧');
await page.click('.pos-m[data-m="split"]'); await page.waitForSelector('#p-cash');
const tot = await page.evaluate(() => docTotals(POS.W).total);
await page.fill('#p-cash', '100'); await page.press('#p-cash', 'Tab'); await page.waitForTimeout(200);
await page.fill('#p-tend', '200'); await page.press('#p-tend', 'Tab'); await page.waitForTimeout(200);
const chg = await page.evaluate(() => $('.pos-chg b').textContent);
const nC = await page.evaluate(() => S.customers.length);
await page.click('#p-go'); await page.waitForSelector('.viewer', { timeout: 10000 }); await page.click('.viewer [data-a=close]');
const sp = await page.evaluate(nC => { const d = S.docs.filter(x => x.type === 'inv').pop(), c = cust(d.partner); const rvs = (d.autoRvs || []).map(doc); const cashAcc = branchCash(d.branch);
  const r = { method: d.method, pays: JSON.stringify(d.pays), rvs: rvs.map(v => v.method + ':' + v.amount).join(','), due: invDue(d), cust: c && c.name, phone: c && c.phone, quick: !!(c && c.quick), newC: S.customers.length - nC, change: d.change, lab: payLabel(d), cashRv: rvs.some(v => v.method === 'cash' && payAcc(v.method, v.branch) === cashAcc) };
  cancelDoc(d, 'اختبار'); r.cancelled = rvs.every(v => v.status === 'cancelled'); const c2 = checkBalanced(); r.bal = c2.tbOk && c2.bsOk; return r; }, nC);
ok('نقطة البيع: تعليق واسترجاع + عميل سريع (اسم وجوال بأرقام عربية) + دفع مقسّم نقدي 100 + مدى الباقي + الباقي للعميل 100 + الإلغاء يعكس السندين', held.n >= 1 && held.empty && resumed === 1 && sp.method === 'split' && sp.rvs === `mada:${Math.round((tot - 100) * 100) / 100},cash:100` && sp.due === 0 && sp.phone === '0551234567' && sp.quick && sp.newC === 1 && sp.change === 100 && /نقدي 100.00 \+ مدى|مدى .* \+ نقدي/.test(sp.lab) && sp.cashRv && sp.cancelled && sp.bal && /100/.test(chg), JSON.stringify({ held, resumed, tot, chg, sp }));
await page.evaluate(() => { location.hash = '#/home'; }); await page.waitForTimeout(150);
// استيراد الفواتير من Excel (خطة + ترحيل ذرّي) + اللصق من Excel + الدفع المقسّم في الفاتورة + عميل سريع
const imp = await page.evaluate(() => {
  const its = S.items.filter(i => i.active !== false && isStock(i) && !isRollItem(i) && stockQty(i.id, defaultBranch()) >= 4).slice(0, 2);
  const roll = S.items.find(i => isRollItem(i) && rollsOf(i.id, defaultBranch()).some(r => r.rem >= 3));
  const H = diCols('inv').map(c => c[0]), row = o => Object.fromEntries(H.map((h, i) => [h, o[diCols('inv')[i][1]] ?? '']));
  const raw = [row({ key: 'A1', party: 'عميل استيراد', phone: '0559998887', code: its[0].code, qty: 2, method: 'مقسّم', cash: 50, mada: '' }), row({ key: 'A1', code: roll.code, qty: '٣' }), row({ key: 'A2', code: its[1].code, qty: 1, method: 'مدى' })];
  const plan = docImportPlan('inv', raw); const t1 = plan[0].total; plan[0].W.pays[1] = { m: 'mada', a: r2(t1 - 50) }; plan[0].W.paid = t1;
  const bad = docImportPlan('inv', [row({ key: 'B', code: 'لا-يوجد', qty: 1 })]);
  const nd = S.docs.length, nj = S.journals.length;
  let atomic = false; const bad2 = docImportPlan('inv', [row({ key: 'C1', code: its[0].code, qty: 1 }), row({ key: 'C2', code: its[1].code, qty: 1, method: 'آجل' })]);
  try { docImportRun('inv', bad2, 'post'); } catch (e) { atomic = S.docs.length === nd && S.journals.length === nj; }
  const done = docImportRun('inv', plan, 'post'); const a = done[0], b = done[1], c2 = checkBalanced();
  // اللصق
  const W = newDoc('inv'); const r = pasteLines(W, 'inv', its[0].code + '\t5\t99\t10\n' + its[1].code + '\t٢\nXXX\t1', null);
  return { plan: plan.length, lines: plan[0].n, rollOk: !!a.lines.find(l => l.itemId === roll.id && l.rollId), split: a.method === 'split' && (a.autoRvs || []).length === 2 && invDue(a) === 0, mada: b.method === 'mada' && invDue(b) === 0, newCust: (cust(a.partner) || {}).phone === '0559998887', bad: bad[0].errs.length > 0, atomic, bal: c2.tbOk && c2.bsOk, paste: r.n === 2 && W.lines[0].qty === 5 && W.lines[0].price === 99 && W.lines[0].disc === 10 && W.lines[1].qty === 2 && r.miss[0] === 'XXX' };
});
ok('استيراد فواتير من Excel: تجميع بالرقم، رول تلقائي، دفع مقسّم ومدى، عميل سريع، أخطاء بالمعاينة، ترحيل ذرّي، ولصق سطور من Excel', imp.plan === 2 && imp.lines === 2 && imp.rollOk && imp.split && imp.mada && imp.newCust && imp.bad && imp.atomic && imp.bal && imp.paste, JSON.stringify(imp));
// الفاتورة عبر الواجهة: مقسّم + عميل سريع
await page.evaluate(() => { location.hash = '#/doc/inv/new'; }); await page.waitForSelector('#hdr');
await page.selectOption('#hdr [name=method]', 'split'); await page.waitForSelector('#hdr [name=payCash]');
await page.click('#add-line'); const ic = await page.evaluate(() => S.items.find(i => i.active !== false && isStock(i) && !isRollItem(i) && stockQty(i.id, defaultBranch()) >= 2).code);
await page.fill('#lines .l-code', ic); await page.press('#lines .l-code', 'Tab'); await page.waitForTimeout(200);
await page.fill('#hdr [name=payCash]', '30'); await page.press('#hdr [name=payCash]', 'Tab'); await page.waitForTimeout(150);
await page.fill('#hdr [name=qcName]', 'عميل فاتورة سريع'); await page.fill('#hdr [name=qcPhone]', '0551112223'); await page.press('#hdr [name=qcPhone]', 'Tab');
await page.click('#post'); await page.waitForTimeout(700);
const ui = await page.evaluate(() => { const d = S.docs.filter(x => x.type === 'inv' && live(x)).pop(); return { m: d.method, pays: (d.pays || []).map(p => p.m + ':' + p.a).join(','), due: invDue(d), c: (cust(d.partner) || {}).name, junk: 'qcName' in d || 'payCash' in d, rvs: (d.autoRvs || []).length }; });
ok('الفاتورة: دفع مقسّم نقدي 30 + مدى الباقي آلياً + عميل سريع من الترويسة', ui.m === 'split' && /^cash:30,mada:/.test(ui.pays) && ui.due === 0 && ui.c === 'عميل فاتورة سريع' && !ui.junk && ui.rvs === 2, JSON.stringify(ui));
await page.evaluate(() => { location.hash = '#/home'; }); await page.waitForTimeout(150);
// الأنظمة: كل نظام يعرض عملياته وتقاريره، وكل الروابط لمسارات موجودة
const sy = await page.evaluate(async () => { const bad = [], res = [];
  const chk = h => { const r = h.replace(/^#\//, '').split('?')[0].split('/')[0]; if (!ROUTES[r]) bad.push(h); };
  NAV.forEach(n => (n.items || [[n.href]]).forEach(([h]) => chk(h)));
  for (const x of SYSTEMS) { [...x.ops.map(o => o[0]), ...x.master.map(o => o[0])].forEach(chk); location.hash = '#/sys/' + x.id; await new Promise(r => setTimeout(r, 120)); res.push(x.id + ':' + document.querySelectorAll('.sys-ops a').length + '/' + document.querySelectorAll('.sys-reps a').length); }
  location.hash = '#/systems'; await new Promise(r => setTimeout(r, 120));
  return { bad, res, tiles: document.querySelectorAll('.shc').length, reps: SYSTEMS.reduce((n, x) => n + sysReports(x).length, 0), all: visibleReports().length }; });
ok('الأنظمة المتكاملة: ' + sy.tiles + ' نظام، لكل نظام عملياته وتقاريره وروابط سليمة', !sy.bad.length && sy.tiles >= 14 && sy.res.every(r => !/:0\//.test(r)) && sy.reps >= sy.all * 0.8, JSON.stringify(sy));
await page.screenshot({ path: path.join(OUT, 'erp-systems.png'), fullPage: true });
await page.evaluate(() => { location.hash = '#/sys/sales'; }); await page.waitForTimeout(200); await page.screenshot({ path: path.join(OUT, 'erp-sys-sales.png'), fullPage: true });
// الإيصال الحراري 80 مم + QR الزكاة + زر الإيصال في العارض
const rcp = await page.evaluate(() => { const d = S.docs.filter(x => x.type === 'inv' && live(x) && x.method === 'split').pop() || S.docs.filter(x => x.type === 'inv' && live(x)).pop();
  const h = receiptHtml(d), box = document.createElement('div'); box.innerHTML = h; document.body.appendChild(box); hydrateCodes(box);
  const w = box.querySelector('.receipt').getBoundingClientRect().width, qr = !!box.querySelector('.rc-qr svg'); box.remove();
  const raw = atob(zatcaQR('ش', '300', '2026-01-01T00:00:00Z', 115, 15)); const tags = []; for (let i = 0; i < raw.length;) { tags.push(raw.charCodeAt(i)); i += 2 + raw.charCodeAt(i + 1); }
  openDocOutput(d); const btn = !!document.querySelector('.viewer [data-a=rcpt]'); document.querySelector('.viewer [data-a=close]').click();
  return { w: Math.round(w), qr, tags: tags.join(','), btn, pay: /مدى|نقدي/.test(h), title: /بيان البيع/.test(h) && !/فاتورة ضريبية/.test(h) }; });
ok('إيصال حراري 80 مم: عرض 72 مم، QR الزكاة (5 حقول TLV)، طرق الدفع، وزر الإيصال في عارض المستند', rcp.w >= 265 && rcp.w <= 280 && rcp.qr && rcp.tags === '1,2,3,4,5' && rcp.btn && rcp.pay && rcp.title, JSON.stringify(rcp));
const ob = await page.evaluate(() => { const save = S.branches.map(b => b.active); S.branches.forEach((b, i) => { b.active = i === 0; }); const r = { one: oneBranch(), act: activeBranches().length, opts: branchOptions('', true).includes('كل الفروع') }; S.branches.forEach((b, i) => { b.active = save[i]; }); return r; });
ok('وضع الفرع الواحد: إخفاء اختيار الفرع و«كل الفروع»', ob.one && ob.act === 1 && !ob.opts, JSON.stringify(ob));
await page.evaluate(() => { location.hash = '#/home'; }); await page.waitForTimeout(300); await page.screenshot({ path: path.join(OUT, 'erp-home.png'), fullPage: true });
await page.evaluate(() => { S.items = S.items.filter(i => !String(i.id).startsWith('pt-')); S.moves = S.moves.filter(m => !/^x\d$/.test(m.refId)); delete gpAll()['01-777']; delete gpAll()['06-778']; prodTouch(); });
const mp = await m.newPage(); mp.on('pageerror', e => errors.push('mobile: ' + e.message));
const state = await page.evaluate(() => JSON.stringify(S));
await mp.goto(URL0); await mp.waitForTimeout(400);
await mp.evaluate(async st => { S = JSON.parse(st); await Store.save(S); }, state);
await mp.reload(); await mp.waitForSelector('#l-go'); await mp.fill('#l-pin', '1234'); await mp.click('#l-go'); await mp.waitForSelector('#menu-btn');
let overflow = [];
// P7: إعادة الطلب الذكية ← أوامر شراء مسودة لكل مورد
const ro = await page.evaluate(() => {
  const b = defaultBranch(), its = S.items.filter(i => isStock(i) && i.active !== false && i.supplierId).slice(0, 2);
  its.forEach(i => { i.minQty = stockQty(i.id, b) + 1000; i.maxQty = stockQty(i.id, b) + 2000; });
  const mine = reorderPlan({ b, method: 'min' }).filter(r => its.includes(r.it));
  return { n: mine.length, need: mine.map(r => r.need), keep: its.map(i => i.id) };
});
await page.evaluate(() => { location.hash = '#/reorder?m=min'; }); await page.waitForSelector('#ro-t');
const ro2 = await page.evaluate(() => ({ rows: $$('.ro-c').length, n0: S.docs.filter(d => d.type === 'po').length }));
await page.evaluate(ids => { $('#ro-all').checked = false; $('#ro-all').dispatchEvent(new Event('change')); ids.forEach(id => { const c = $(`.ro-c[data-id="${id}"]`); if (c) { c.checked = true; c.dispatchEvent(new Event('change')); } }); }, ro.keep);
await page.click('#ro-go'); await page.waitForTimeout(500);
const ro3 = await page.evaluate(({ ids, n0 }) => {
  const pos = S.docs.filter(d => d.type === 'po' && d.auto === 'reorder'), lines = pos.flatMap(d => d.lines);
  const r = { made: S.docs.filter(d => d.type === 'po').length - n0, ok: ids.every(id => lines.some(l => l.itemId === id && l.qty >= 1000)), sup: pos.every(d => d.lines.every(l => item(l.itemId).supplierId === d.partner)), draft: pos.every(d => d.status === 'draft'), h: location.hash };
  S.docs = S.docs.filter(d => !(d.type === 'po' && d.auto === 'reorder')); ids.forEach(id => { const i = item(id); delete i.minQty; delete i.maxQty; }); commit(); return r;
}, { ids: ro.keep, n0: ro2.n0 });
ok('إعادة الطلب الذكية: تحت الحد الأدنى ← أوامر شراء مسودة مجمّعة حسب المورد', ro.n === 2 && ro2.rows >= 2 && ro3.made >= 1 && ro3.ok && ro3.sup && ro3.draft, JSON.stringify({ ro, ro2, ro3 }));
const axz = await page.evaluate(() => { const o = REPORTS.find(r => r.id === 'i-abcxyz').run({ from: '', to: today(), b: '' }); return { n: o.rows.length, cls: [...new Set(o.rows.map(r => r.cls))].every(c => /^[ABC][XYZ]$/.test(c)), share: Math.round(o.rows.reduce((s, r) => s + r.share, 0)) }; });
ok('تحليل ABC-XYZ: فئات صحيحة ومجموع الحصص 100%', axz.n > 0 && axz.cls && Math.abs(axz.share - 100) <= 1, JSON.stringify(axz));
// P8: الأمان والصلاحيات
const sec = await page.evaluate(() => {
  const o = {};
  o.pin = [pinOk('1234'), pinOk('1111'), pinOk('9876'), pinOk('123'), pinOk('2580'), pinOk('٢٥٨٠')].join();
  const me0 = SESSION.userId, keep = JSON.stringify({ rm: S.settings.roleMods, rx: S.settings.roleX });
  const sel = { id: 'tsel', name: 'بائع اختبار', role: 'seller', branches: [], active: true };
  S.users.push(sel);
  o.def = userMods(sel).includes('leads') && !userMods(sel).includes('accounting');
  S.settings.roleMods = { seller: ['home', 'sales'] };
  o.roleMx = !userMods(sel).includes('leads') && userMods(sel).includes('sales');
  sel.mods = ['home', 'sales', 'accounting'];
  o.userOv = userMods(sel).includes('accounting');
  SESSION.userId = sel.id;
  o.canAcc = can('accounting'); o.cancel = canX('doc_cancel'); o.exp = canX('export'); o.back = canX('backdate');
  S.settings.roleX = { export: ['owner', 'gm'] }; o.expOff = !canX('export');
  sel.xperms = { doc_cancel: true }; o.userX = canX('doc_cancel');
  SESSION.userId = me0; o.ownerAll = canX('doc_cancel') && canX('backdate') && can('settings');
  S.users = S.users.filter(u => u.id !== 'tsel'); const k = JSON.parse(keep); S.settings.roleMods = k.rm; S.settings.roleX = k.rx;
  return o;
});
ok('سياسة الرقم السري: رفض المتسلسل والمكرر والقصير وقبول الأرقام العربية', sec.pin === 'false,false,false,false,true,true', sec.pin);
ok('مصفوفة الصلاحيات: الدور ← الوحدات، والتخصيص الفردي يغلب الدور، والمالك له كل شيء', sec.def && sec.roleMx && sec.userOv && sec.canAcc && !sec.cancel && sec.exp && !sec.back && sec.expOff && sec.userX && sec.ownerAll, JSON.stringify(sec));
// قفل الشاشة + قفل الحساب بعد محاولات خاطئة + فتحه من صفحة الأمان
await page.evaluate(() => { S.settings.sec = { ...secCfg(), maxFails: 2, lockMin: 15 }; lockScreen(); });
await page.waitForSelector('#lock-ov');
await page.fill('#lk-p', '0000'); await page.click('#lk-go'); await page.waitForTimeout(200);
await page.fill('#lk-p', '1234'); await page.click('#lk-go'); await page.waitForTimeout(300);
const lk1 = await page.evaluate(() => ({ open: !!$('#lock-ov'), fails: me().fails }));
await page.evaluate(() => { const ov = $('#lock-ov'); if (ov) ov.remove(); IDLE.locked = false; lockScreen(); });
await page.fill('#lk-p', '0000'); await page.click('#lk-go'); await page.waitForTimeout(200);
await page.fill('#lk-p', '0000'); await page.click('#lk-go'); await page.waitForTimeout(200);
const lk2 = await page.evaluate(() => ({ locked: me().lockUntil > Date.now(), log: S.log.some(l => l.action === 'قفل حساب') }));
await page.fill('#lk-p', '1234'); await page.click('#lk-go'); await page.waitForTimeout(200);
const lk3 = await page.evaluate(() => ({ still: !!$('#lock-ov'), msg: $('#lk-e').textContent }));
await page.evaluate(() => { $('#lock-ov').remove(); IDLE.locked = false; location.hash = '#/security?t=users'; });
await page.waitForSelector('.su'); await page.click('.su'); await page.waitForTimeout(300);
const lk4 = await page.evaluate(() => { const r = { unlocked: !(me().lockUntil > Date.now()) }; S.settings.sec = undefined; commit(); return r; });
ok('قفل الشاشة: الرقم الصحيح يفتح، والمحاولات الخاطئة تقفل الحساب، والمالك يفتحه', !lk1.open && !lk1.fails && lk2.locked && lk2.log && lk3.still && /مقفل/.test(lk3.msg) && lk4.unlocked, JSON.stringify({ lk1, lk2, lk3, lk4 }));
// حفظ مصفوفة الوحدات من الشاشة
await page.evaluate(() => { location.hash = '#/security?t=mods'; }); await page.waitForSelector('.sec-m');
await page.evaluate(() => { const c = $('.sec-m[data-r="seller"][data-m="leads"]'); c.checked = false; }); await page.click('#sc-save'); await page.waitForTimeout(300);
const smx = await page.evaluate(() => { const r = { saved: !roleMods('seller').includes('leads') && roleMods('seller').includes('sales'), log: S.log.some(l => l.action === 'تعديل الصلاحيات') }; S.settings.roleMods = undefined; commit(); return r; });
ok('شاشة مصفوفة الصلاحيات: الحفظ يطبق على الدور ويُسجّل', smx.saved && smx.log, JSON.stringify(smx));
// P9: ذكاء الأعمال متعدد الصفحات
const bi = {};
for (const pg of ['inv', 'fin', 'cust', 'promo']) {
  await page.evaluate(x => { location.hash = '#/bi?pg=' + x + '&p=y12'; }, pg); await page.waitForSelector('.bi-nav'); await page.waitForTimeout(200);
  bi[pg] = await page.evaluate(() => ({ cards: $$('.az-c').length, kpis: $$('.az-k .kpi').length, svg: $$('.az-c svg').length + $$('.tm-c').length + $$('.azb-r').length }));
}
ok('ذكاء الأعمال: صفحات المخزون/المالية/العملاء/العروض فيها مؤشرات ورسوم', Object.values(bi).every(x => x.cards >= 4 && x.kpis >= 4 && x.svg > 0), JSON.stringify(bi));
await page.evaluate(() => { location.hash = '#/bi?pg=inv'; }); await page.waitForSelector('.dn-li[data-f="dept"]');
const dv = await page.evaluate(() => $('.dn-li[data-f="dept"]').dataset.v);
await page.click(`.dn-li[data-f="dept"][data-v="${dv}"]`); await page.waitForTimeout(400);
const bif = await page.evaluate(() => ({ h: decodeURIComponent(location.hash.replace(/\+/g, ' ')), chip: !!$('.az-chip'), dim: $$('.dn-li.dim').length }));
ok('ذكاء الأعمال: الضغط على شريحة يفلتر اللوحة (Cross-filter)', bif.h.includes('dept=' + dv) && bif.chip && bif.dim > 0, JSON.stringify(bif));
await page.click('#bi-exp'); await page.waitForSelector('.viewer');
const bie = await page.evaluate(() => ({ secs: $$('.viewer .bi-ps').length, tables: $$('.viewer table').length, btns: ['pdf', 'doc', 'xls', 'share'].filter(a => $(`.viewer [data-a=${a}]`)).length }));
await page.evaluate(() => { $('.viewer [data-a=close]').click(); });
ok('تصدير اللوحة: ورقة فيها الرسوم وجداولها مع PDF/Word/Excel/واتساب', bie.secs >= 4 && bie.tables >= 3 && bie.btns === 4, JSON.stringify(bie));
await page.evaluate(() => { location.hash = '#/analytics?p=y12'; }); await page.waitForSelector('#bi-exp'); await page.click('#bi-exp'); await page.waitForSelector('.viewer');
const bis = await page.evaluate(() => { const r = $$('.viewer .bi-ps').length; $('.viewer [data-a=close]').click(); return r; });
ok('لوحة المبيعات: شريط الصفحات وتصدير اللوحة', bis >= 5, String(bis));
for (const h of ['#/systems', '#/sys/sales', '#/sys/pos', '#/sys/purchases', '#/sys/inventory', '#/sys/promos', '#/sys/gl', '#/sys/treasury', '#/sys/assets', '#/sys/hr', '#/sys/projects', '#/sys/commissions', '#/sys/forms', '#/sys/bi', '#/sys/admin', '#/exits?t=reg', '#/exits?t=pending', '#/exits?t=gps', '#/list/iss', '#/reports?r=x-reg', '#/missing', '#/products', '#/analytics', '#/analytics?p=y12', '#/comm', '#/comm?t=cycles', '#/comm?t=sellers', '#/comm?t=goals', '#/reports?r=m-goals', '#/reports?r=m-depts', '#/home', '#/journals', '#/reports?r=i-nrv', '#/rolls', '#/count', '#/reports?r=k-abc-plan', '#/reports?r=i-rolls', '#/reports?r=c-close-list', '#/list/inv', '#/pos', '#/reports?r=acc-tb', '#/forms', '#/request/' + reqIds[0], '#/settings?tab=excel', '#/leads', '#/doc/quote/new', '#/settings?tab=users', '#/labels', '#/count', '#/count/' + cinfo.id, '#/pricing?t=bulk', '#/settings?tab=links', '#/reports?r=acc-tb-dim', '#/settings?tab=itemcode', '#/pricing?t=promos', '#/pricing?t=lists', '#/pricing?t=hist', '#/pricing?t=alerts', '#/pricing?t=clear', '#/reports?r=q-clearance', '#/reports?r=i-sizes', '#/reports?r=i-balance', '#/reorder', '#/reorder?u=1', '#/reports?r=i-abcxyz', '#/security', '#/security?t=acts', '#/security?t=limits', '#/security?t=policy', '#/security?t=users', '#/security?t=log', '#/bi?pg=inv', '#/bi?pg=fin', '#/bi?pg=cust', '#/bi?pg=promo', '#/bi?pg=fin&p=d30']) {
  await mp.evaluate(h => { location.hash = h; }, h); await mp.waitForTimeout(200);
  const w = await mp.evaluate(() => document.documentElement.scrollWidth);
  if (w > 392) overflow.push(h + ':' + w);
  if (h === '#/reports?r=x-daily-d') await mp.screenshot({ path: path.join(OUT, 'erp-exit-daily-m.png') });
}
ok('الجوال 390: بدون تمرير أفقي للصفحة', !overflow.length, overflow.join(' '));
await mp.evaluate(() => { location.hash = '#/comm?t=plans'; }); await mp.waitForTimeout(200); await mp.click('#pl-new'); await mp.waitForSelector('.modal .tbl.mx');
const mpm = await mp.evaluate(() => ({ w: document.documentElement.scrollWidth, mw: document.querySelector('.modal').scrollWidth, cw: document.querySelector('.modal').clientWidth, cells: document.querySelectorAll('.modal .tbl.mx input').length }));
await mp.screenshot({ path: path.join(OUT, 'erp-mobile-matrix.png') }); await mp.click('.modal .x');
ok('الجوال 390: جدول العمولة داخل الخطة بدون تمرير أفقي للصفحة', mpm.w <= 392 && mpm.mw <= mpm.cw + 1 && mpm.cells > 0, JSON.stringify(mpm));
await mp.evaluate(() => { location.hash = '#/items'; itemModal(); }); await mp.waitForSelector('#ib-dept'); await mp.selectOption('#ib-dept', 'قطع سجاد'); await mp.selectOption('#ib-kind', 'piece'); await mp.fill('#ib-grp', '123'); await mp.fill('#ib-w', '200'); await mp.fill('#ib-l', '300'); await mp.waitForTimeout(150);
const mib = await mp.evaluate(() => ({ w: document.documentElement.scrollWidth, mw: document.querySelector('.modal').scrollWidth, cw: document.querySelector('.modal').clientWidth, code: document.querySelector('.modal [name=code]').value }));
await mp.screenshot({ path: path.join(OUT, 'erp-mobile-item.png') }); await mp.click('.modal .x');
ok('الجوال 390: شاشة الصنف بالترميز بدون تمرير أفقي', mib.w <= 392 && mib.mw <= mib.cw + 1 && /^\d{2}-123-200300$/.test(mib.code), JSON.stringify(mib));
await mp.evaluate(() => { location.hash = '#/home'; }); await mp.waitForTimeout(200); await mp.screenshot({ path: path.join(OUT, 'erp-mobile-home.png') });
await mp.click('#menu-btn'); await mp.waitForTimeout(350); await mp.screenshot({ path: path.join(OUT, 'erp-mobile-menu.png') });
await mp.evaluate(() => { location.hash = '#/reports?r=s-daily'; }); await mp.waitForTimeout(250); await mp.screenshot({ path: path.join(OUT, 'erp-mobile-report.png') });
ok('لا أخطاء في الـconsole', errors.length === 0, errors.slice(0, 5).join(' | '));
await browser.close(); srv.close();
const failed = results.filter(r => !r.pass);
fs.writeFileSync(path.join(OUT, 'erp-results.json'), JSON.stringify(results, null, 1));
console.log(`\n${results.length - failed.length}/${results.length} نجح`);
process.exit(failed.length ? 1 : 0);
