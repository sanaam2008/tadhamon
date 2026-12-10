// اختبارات مركز التقارير: تشغيل كل التقارير، الصلاحيات، المقارنة، الفرز، الروابط، الفلاتر الموحّدة،
// التدفقات النقدية والمطابقات، الإعدادات المحفوظة، الجدولة، المؤشرات، التصدير، الجوال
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
const login = async ctx => {
  await ctx.addInitScript(() => { try { if (!sessionStorage.getItem('t-test-init')) { localStorage.setItem('t-cloud-off', '1'); sessionStorage.setItem('t-test-init', '1'); } } catch (e) { } });
  const p = await ctx.newPage(), errs = []; p.on('pageerror', e => errs.push(e.message)); p.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
  await p.goto(URL0); await p.click('#l-demo'); await p.waitForSelector('#l-go', { timeout: 30000 });
  await p.selectOption('#l-user', { index: 0 }); await p.fill('#l-pin', '1234'); await p.click('#l-go'); await p.waitForSelector('#page-title'); return { p, errs };
};
const ctx = await b.newContext({ viewport: { width: 1366, height: 900 }, acceptDownloads: true });
const { p, errs } = await login(ctx);
const nav = async h => { await p.evaluate(h => { location.hash = h; }, h); await p.waitForTimeout(350); };

// ١) كل التقارير تعمل بدون أخطاء (تشغيل مباشر + عرض عبر الصفحة)
const runAll = await p.evaluate(() => {
  const bad = [], t = today(), F0 = { from: t.slice(0, 4) + '-01-01', to: t, b: '', month: monthOf(t), year: t.slice(0, 4), n: '', days: '', seller: (me() || {}).id };
  for (const r of REPORTS) { try { const o = r.run({ ...F0, n: r.nd != null ? String(r.nd) : '' }); if (!o || !Array.isArray(o.cols) || !Array.isArray(o.rows)) bad.push(r.id + ':shape'); } catch (e) { bad.push(r.id + ':' + e.message); } }
  const ids = ['cf-stmt', 'cf-oblig', 'ex-emp', 'ex-cc', 'ex-fixvar', 'ex-unusual', 'p-concent', 'ar-coll', 'ar-default', 'ar-debt', 'pr-estact', 's-empperf', 'my-sales', 'my-items', 'my-cust', 'my-ret'];
  return { n: REPORTS.length, bad, missing: ids.filter(i => !REPORTS.some(r => r.id === i)), dup: REPORTS.filter((r, i) => REPORTS.findIndex(x => x.id === r.id) !== i).map(r => r.id + '@' + r.cat).join(',') };
});
ok('كل التقارير (' + runAll.n + ') تعمل بدون استثناء', runAll.bad.length === 0, runAll.bad.slice(0, 5).join(' | '));
ok('التقارير الجديدة الـ16 موجودة ولا تكرار في المعرفات', !runAll.missing.length && !runAll.dup, runAll.missing.join(',') + ' dup=' + runAll.dup);
const routeAll = await p.evaluate(async () => {
  const bad = [];
  for (const r of visibleReports()) { location.hash = '#/reports?r=' + r.id + '&from=2026-01-01'; await new Promise(z => setTimeout(z, 25)); const v = document.querySelector('#view'); const th = v.querySelector('.report-paper thead th'); if (!th || (th.textContent === 'خطأ')) bad.push(r.id); }
  return { n: visibleReports().length, bad };
});
ok('عرض كل التقارير عبر الصفحة (' + routeAll.n + ') بدون صف خطأ', routeAll.bad.length === 0, routeAll.bad.slice(0, 8).join(','));

// ٢) سيناريو بيانات: مبيعات لعميلين وبائعين + مصروف + مشتريات
const scen = await p.evaluate(() => {
  const P = d => { d.id = uid(); d.status = 'draft'; S.docs.push(d); postDoc(d); return d; };
  const t = today(), br = S.branches[0].id, cs = S.customers.filter(c => !/نقدي/.test(c.name)).slice(0, 2), sp = S.suppliers[0], it = S.items.find(i => i.code === '1002');
  const sel = S.users.find(u => u.role === 'seller'), own = S.users.find(u => u.role === 'owner');
  const g = P({ type: 'bill', date: t, branch: br, partner: sp.id, dueDate: addDays(t, 10), lines: [{ itemId: it.id, qty: 20, price: 40, rolls: '20' }] });
  const a = P({ type: 'inv', date: t, branch: br, partner: cs[0].id, seller: sel.id, method: 'credit', lines: autoRolls([{ itemId: it.id, qty: 3, price: 115 }], br) });
  const c = P({ type: 'inv', date: t, branch: br, partner: cs[1].id, seller: own.id, method: 'cash', paid: 1e9, lines: autoRolls([{ itemId: it.id, qty: 1, price: 230 }], br) });
  const e = P({ type: 'pv', date: t, branch: br, partyType: 'account', acc: L('miscExp'), method: 'cash', amount: 57.5, empId: (S.employees[0] || {}).id, memo: 'مصروف اختبار' });
  commit(); return { a: a.no, c: c.no, sel: sel.id, cust: cs[0].id, bill: g.no, pv: e.no };
});
ok('سيناريو الاختبار رُحّل (فواتير + فاتورة مورد + سند صرف)', !!scen.a && !!scen.bill && !!scen.pv);

// ٣) قائمة التدفقات النقدية: أول الفترة + صافي التغير = آخر الفترة، ومطابقة أرصدة النقدية بالأستاذ
const cf = await p.evaluate(() => {
  const out = [];
  for (const F of [{ from: today().slice(0, 4) + '-01-01', to: today(), b: '' }, { from: '', to: today(), b: '' }, { from: monthOf(today()) + '-01', to: today(), b: S.branches[0].id }]) {
    const X = cashFlow(F), net = r2(X.op + X.inv + X.fin), tb = r2(sum(cashAccList(), a => accBalance(a, { to: F.to, branch: F.b || undefined })));
    out.push({ ok: Math.abs(X.open + net - X.close) < 0.02 && Math.abs(X.close - tb) < 0.02, d: r2(X.open + net - X.close) });
  }
  return out;
});
ok('التدفقات النقدية: أول الفترة + صافي التغير = آخر الفترة (سنة/من البداية/فرع)', cf.every(x => x.ok), JSON.stringify(cf));

// ٤) الفلاتر الموحّدة في سطور المبيعات والمشتريات
const flt = await p.evaluate(s => {
  const t = today(), F = { from: t, to: t };
  const all = saleLines(F), c = saleLines({ ...F, customer: s.cust }), sl = saleLines({ ...F, seller: s.sel });
  const it = all[0] && all[0].itemId, ii = saleLines({ ...F, item: it }), dp = all[0] && all[0].dept, dd = saleLines({ ...F, dept: dp });
  const sup = (S.docs.find(d => d.no === s.bill) || {}).partner, bl = buyLines({ ...F, supplier: sup }), bAll = buyLines(F);
  const rep = REPORTS.find(r => r.id === 's-daily').run({ ...F, customer: s.cust }), dir = docsOf('inv', d => live(d) && d.date === t && d.partner === s.cust).reduce((a, d) => a + docTotals(d).total, 0);
  return { c: c.length && c.every(l => l.partner === s.cust), sl: sl.length && sl.every(l => l.seller === s.sel || l.doc.coSeller === s.sel), ii: ii.every(l => l.itemId === it), dd: dd.every(l => l.dept === dp), bl: bl.length && bl.every(l => l.partner === sup) && bl.length <= bAll.length, rep: Math.abs(rep.total.total - dir) < 0.02, v: [rep.total.total, dir] };
}, scen);
ok('فلتر العميل في سطور المبيعات', !!flt.c);
ok('فلتر البائع في سطور المبيعات', !!flt.sl);
ok('فلتر الصنف والمجموعة', flt.ii && flt.dd);
ok('فلتر المورد في سطور المشتريات', !!flt.bl);
ok('تقرير قائم (المبيعات اليومية) يحترم فلتر العميل = مجموع فواتيره', flt.rep, JSON.stringify(flt.v));

// ٥) فترة المقارنة
const rng = await p.evaluate(() => ({
  m: rpCmpRange({ from: '2026-03-01', to: '2026-03-31' }, 'prev'), mtd: rpCmpRange({ from: '2026-03-01', to: '2026-03-15' }, 'prev'), q: rpCmpRange({ from: '2026-04-01', to: '2026-06-30' }, 'prev'),
  c: rpCmpRange({ from: '2026-01-10', to: '2026-01-19' }, 'prev'), y: rpCmpRange({ from: '2026-03-01', to: '2026-03-31' }, 'yoy'), leap: rpCmpRange({ from: '2028-02-29', to: '2028-02-29' }, 'yoy'), feb: rpCmpRange({ from: '2026-03-01', to: '2026-03-31' }, 'prev'),
  pm: rpPreset('pm', '2026-03-15'), py: rpPreset('py', '2026-03-15'), w: rpPreset('w', '2026-11-04')
}));
ok('مقارنة الشهر بالشهر السابق (آخر الشهر يقابل آخر الشهر)', rng.m.from === '2026-02-01' && rng.m.to === '2026-02-28', JSON.stringify(rng.m));
ok('الشهر الجاري (غير مكتمل) يقابل نفس الأيام من الشهر السابق', rng.mtd.from === '2026-02-01' && rng.mtd.to === '2026-02-15');
ok('الربع بالربع السابق', rng.q.from === '2026-01-01' && rng.q.to === '2026-03-31');
ok('فترة مخصصة بنفس الطول قبلها', rng.c.from === '2025-12-31' && rng.c.to === '2026-01-09', JSON.stringify(rng.c));
ok('نفس الفترة من العام الماضي (29 فبراير ⇐ 28)', rng.y.from === '2025-03-01' && rng.leap.from === '2027-02-28');
ok('الفترات الجاهزة: الشهر الماضي/السنة الماضية/الأسبوع من السبت', rng.pm.from === '2026-02-01' && rng.pm.to === '2026-02-28' && rng.py.from === '2025-01-01' && rng.py.to === '2025-12-31' && rng.w.from === '2026-10-31');

// ٦) المقارنة في الصفحة: أعمدة السابقة/الفرق والإجماليات = تشغيل منفصل للفترة السابقة
await nav('#/reports?r=s-dept&from=' + (await p.evaluate(() => monthOf(today()) + '-01')) + '&cmp=prev');
const cmpUI = await p.evaluate(() => {
  const ths = [...document.querySelectorAll('.report-paper table.tbl')].find(t => !t.closest('.rp-cmp'));
  const heads = ths ? [...ths.querySelectorAll('thead th')].map(t => t.textContent) : [];
  const box = document.querySelector('.rp-cmp'), rep = REPORTS.find(r => r.id === 's-dept'), F = { from: monthOf(today()) + '-01', to: today(), b: '' };
  const R2 = rpCmpRange(F, 'prev'), o2 = rep.run({ ...F, ...R2 }), o1 = rep.run(F);
  const mk = o1.cols.filter(c => c.f === 'money').pop();
  const cells = box ? [...box.querySelectorAll('tbody tr')].map(tr => [...tr.children].map(td => td.textContent)) : [];
  const row = cells.find(c => c[0] === mk.t);
  return { heads, box: !!box, row, exp: [money(o1.total[mk.k]), money(o2.total[mk.k])] };
});
ok('المقارنة: ملخص الإجماليات ظاهر', cmpUI.box);
ok('المقارنة: إجمالي الحالية والسابقة يطابق تشغيلاً منفصلاً للفترتين', !!cmpUI.row && cmpUI.row[1] === cmpUI.exp[0] && cmpUI.row[2] === cmpUI.exp[1], JSON.stringify([cmpUI.row, cmpUI.exp]));
ok('المقارنة: أعمدة السابقة/الفرق/التغير % لكل صف', cmpUI.heads.some(h => h.startsWith('السابقة')) && cmpUI.heads.includes('الفرق') && cmpUI.heads.includes('التغير %'), cmpUI.heads.join('|'));

// ٧) الفرز بالضغط على العنوان (والطباعة بنفس الترتيب)
await nav('#/reports?r=s-dept&from=2026-01-01');
const sortT = await p.evaluate(async () => {
  const tbl = () => [...document.querySelectorAll('.report-paper table.tbl')].find(t => !t.closest('.rp-cmp'));
  const ths = [...tbl().querySelectorAll('thead th')]; const i = ths.findIndex(t => t.classList.contains('n')); if (i < 0) return { skip: 1 };
  ths[i].click(); await new Promise(z => setTimeout(z, 350));
  const vals = d => [...tbl().querySelectorAll('tbody tr')].map(tr => num(String(tr.children[i].textContent).replace(/[^\d.\-]/g, '')));
  const a = vals(); const desc = a.every((v, k) => !k || a[k - 1] >= v);
  [...tbl().querySelectorAll('thead th')][i].click(); await new Promise(z => setTimeout(z, 350));
  const b2 = vals(); const asc = b2.every((v, k) => !k || b2[k - 1] <= v);
  return { desc, asc, url: location.hash.includes('sk=') };
});
ok('الفرز تنازلي ثم تصاعدي بالضغط على العنوان', sortT.skip || (sortT.desc && sortT.asc && sortT.url), JSON.stringify(sortT));

// ٨) الروابط التفصيلية
await nav('#/reports?r=my-sales&from=2026-01-01');
const dl1 = await p.evaluate(() => [...document.querySelectorAll('a.rp-dl')].map(a => a.getAttribute('href')));
ok('رابط المستند من رقم الفاتورة', dl1.some(h => h.startsWith('#/doc/inv/')), dl1.slice(0, 3).join(' '));
ok('رابط كشف حساب العميل من اسمه', dl1.some(h => h.includes('acc-cust-stmt&customer=')));
await nav('#/reports?r=acc-exp-item&from=2026-01-01');
await nav('#/reports?r=my-items&from=2026-01-01');
const dl2 = await p.evaluate(() => [...document.querySelectorAll('a.rp-dl')].map(a => a.getAttribute('href')));
ok('رابط كرت الصنف من اسم الصنف', dl2.some(h => h.includes('r=i-card&item=')));

// ٩) الصلاحيات
const perm = await p.evaluate(async () => {
  const u0 = SESSION.userId, R = role => S.users.find(u => u.role === role), as = async (u, h) => { SESSION.userId = u.id; location.hash = h; await new Promise(z => setTimeout(z, 300)); return document.querySelector('#view').textContent; };
  const sel = R('seller'), bm = R('branch_manager'), sm = R('sales_manager'), hr = R('hr'), acc0 = R('accountant'), sk = R('storekeeper');
  const out = {};
  SESSION.userId = sel.id; out.selCats = [...new Set(visibleReports().map(r => r.cat))]; out.selDaily = (await as(sel, '#/reports?r=s-daily')).includes('لا تملك صلاحية');
  const ms = REPORTS.find(r => r.id === 'my-sales'); SESSION.userId = sel.id; const F = { from: '2000-01-01', to: today(), seller: sel.id };
  out.selOwn = saleLines(F).every(l => l.seller === sel.id || l.doc.coSeller === sel.id) && (await as(sel, '#/reports?r=my-sales&from=2000-01-01')).includes('بيانات بيعي');
  out.selSeesOther = (await as(sel, '#/reports?r=my-sales&from=2000-01-01&seller=' + u0)).includes(S.docs.find(d => d.type === 'inv' && d.seller === u0 && live(d))?.no || '@@');
  SESSION.userId = bm.id; out.bmFin = visibleReports().some(r => r.cat === 'المحاسبة'); out.bmSales = visibleReports().some(r => r.cat === 'المبيعات'); out.bmCost = visibleReports().some(r => r.cost);
  out.bmTb = (await as(bm, '#/reports?r=acc-tb')).includes('لا تملك صلاحية');
  SESSION.userId = sm.id; out.smPur = visibleReports().some(r => r.cat === 'المشتريات'); out.smHr = visibleReports().some(r => r.cat === 'الموارد البشرية');
  SESSION.userId = hr.id; out.hrCats = [...new Set(visibleReports().map(r => r.cat))].filter(c => c !== 'تقاريري');
  SESSION.userId = acc0.id; out.accFin = visibleReports().some(r => r.id === 'cf-stmt') && visibleReports().some(r => r.id === 'pr-estact');
  if (sk) { SESSION.userId = sk.id; out.skEnter = !(await as(sk, '#/reports')).includes('لا تملك صلاحية') ? 'دخل' : 'ممنوع'; }
  // تخصيص فردي من مصفوفة الصلاحيات
  const keep = bm.xperms; bm.xperms = { ...(bm.xperms || {}), rp_fin: true }; SESSION.userId = bm.id; out.bmGrant = visibleReports().some(r => r.id === 'acc-tb'); bm.xperms = keep;
  SESSION.userId = u0; location.hash = '#/reports'; await new Promise(z => setTimeout(z, 200));
  out.permCount = Object.keys(XPERMS).filter(k => k.startsWith('rp_')).length;
  return out;
});
ok('البائع: يرى «تقاريري» فقط ولا يفتح تقارير المبيعات العامة', JSON.stringify(perm.selCats) === JSON.stringify(['تقاريري']) && perm.selDaily, JSON.stringify(perm.selCats));
ok('البائع: «بيانات بيعي» بياناته فقط، وتجاهل محاولة تمرير بائع آخر في الرابط', perm.selOwn && !perm.selSeesOther);
ok('مدير الفرع: مبيعات نعم، محاسبة وتكلفة لا (ميزان المراجعة ممنوع)', perm.bmSales && !perm.bmFin && !perm.bmCost && perm.bmTb);
ok('مدير المبيعات: لا مشتريات ولا موارد بشرية', !perm.smPur && !perm.smHr);
ok('الموارد البشرية: الموارد البشرية والنماذج والعمولات فقط', perm.hrCats.every(c => ['الموارد البشرية', 'النماذج', 'العمولات والحوافز', 'الذكاء المالي والإداري'].includes(c)), perm.hrCats.join('،'));
ok('المحاسب: التقارير المالية الجديدة والتكلفة', perm.accFin);
ok('أمين المستودع بدون وحدة التقارير لا يدخل المركز', !perm.skEnter || perm.skEnter === 'ممنوع', perm.skEnter);
ok('منح صلاحية قسم لمستخدم بعينه من المصفوفة يفتح تقاريره', perm.bmGrant);
ok('صلاحيات الأقسام مضافة لمصفوفة الصلاحيات (12)', perm.permCount === 12, String(perm.permCount));

// ١٠) مطابقات التقارير الجديدة
const rec = await p.evaluate(() => {
  const t = today(), F = { from: '', to: t, b: '' };
  const coll = collRows(F), arBal = accBalance(L('ar'), { to: t });
  const ob = REPORTS.find(r => r.id === 'cf-oblig').run(F), bills = docsOf('bill', d => live(d)).reduce((a, d) => a + Math.max(0, billDue(d) > 0.004 ? billDue(d) : 0), 0);
  const obBills = ob.rows.filter(r => r.type === 'فاتورة مورد').reduce((a, r) => a + r.amount, 0);
  const pc = REPORTS.find(r => r.id === 'p-concent').run({ from: '2000-01-01', to: t }), shares = pc.rows.reduce((a, r) => a + r.share, 0);
  const pcTot = buyLines({ from: '2000-01-01', to: t }).reduce((a, l) => a + l.total, 0);
  const fv = REPORTS.find(r => r.id === 'ex-fixvar').run({ from: t.slice(0, 4) + '-01-01', to: t }), ex = expRows({ from: t.slice(0, 4) + '-01-01', to: t }).reduce((a, x) => a + x.amount, 0);
  const yc = S.journals.some(j => j.refType === 'yclose' && j.date.slice(0, 4) === t.slice(0, 4));
  const ee = REPORTS.find(r => r.id === 'ex-emp').run({ from: t, to: t }), pvEmp = ee.rows.some(r => r.other >= 57.5 - 0.01);
  const perf = REPORTS.find(r => r.id === 's-empperf').run({ from: t, to: t }), sl = saleLines({ from: t, to: t }).reduce((a, l) => a + l.net, 0);
  return { coll: Math.abs(coll.reduce((a, r) => a + r.bal, 0) - arBal) < 0.05, cv: [r2(coll.reduce((a, r) => a + r.bal, 0)), r2(arBal)], ob: Math.abs(obBills - bills) < 0.02, shares: Math.abs(shares - 100) < 0.2 || !pc.rows.length, pcTot: Math.abs(pc.total.total - pcTot) < 0.02, fv: yc || Math.abs(fv.total.amount - ex) < 0.02, pvEmp, perf: Math.abs(perf.total.net - sl) < 0.05 };
});
ok('التحصيل: مجموع أرصدة العملاء = رصيد حساب العملاء في الأستاذ', rec.coll, JSON.stringify(rec.cv));
ok('الالتزامات: فواتير الموردين = مجموع المتبقي على الفواتير', rec.ob);
ok('الاعتماد على الموردين: الحصص = 100% والإجمالي = المشتريات', rec.shares && rec.pcTot);
ok('الثابتة والمتغيرة: الإجمالي = مصروفات الأستاذ', rec.fv);
ok('المصروفات حسب الموظف: سند الصرف باسم الموظف يظهر', rec.pvEmp);
ok('أداء الموظفين: مجموع صافي المبيعات = سطور المبيعات', rec.perf);

// ١١) الإعدادات المحفوظة + الجدولة + الصفحة الرئيسية
await nav('#/reports?r=s-dept&from=2026-01-01&cmp=prev');
await p.click('#r-fav'); await p.waitForSelector('.modal input'); await p.fill('.modal input', 'إعدادي للاختبار'); await p.click('.modal-f .btn.primary'); await p.waitForTimeout(300);
await nav('#/reports?c=fav');
const fav = await p.evaluate(() => ({ list: [...document.querySelectorAll('.rp-fav a')].map(a => [a.textContent, a.getAttribute('href')]) }));
ok('حفظ إعداد التقرير وظهوره في «تقاريري المحفوظة» مع الفلاتر', fav.list.some(([t, h]) => t === 'إعدادي للاختبار' && h.includes('cmp=prev') && h.includes('r=s-dept')), JSON.stringify(fav.list));
await nav('#/reports?r=s-dept&from=2026-01-01');
await p.click('#r-sch'); await p.waitForSelector('#rs-f'); await p.click('.modal-f .btn.primary'); await p.waitForTimeout(300);
const sch = await p.evaluate(async () => {
  const s = rpScheds()[rpScheds().length - 1]; const due = rpSchedDue().some(x => x.id === s.id);
  location.hash = '#/home'; await new Promise(z => setTimeout(z, 500)); const banner = !!document.querySelector('.rp-due');
  const link = rpSchedLink(s); const R0 = rpSchedRange('m');
  rpSchedSeen(s.id); const after = rpSchedDue().some(x => x.id === s.id);
  const sel = S.users.find(u => u.role === 'seller'), u0 = SESSION.userId; SESSION.userId = sel.id; const selDue = rpSchedDue().some(x => x.id === s.id); SESSION.userId = u0;
  return { due, banner, after, selDue, link: link.includes('from=' + R0.from) && link.includes('to=' + R0.to), freq: s.freq, roles: s.roles };
});
ok('الجدولة: تُحفظ وتظهر مستحقة للأدوار المختارة', sch.due && sch.freq === 'm' && sch.roles.includes('owner'), JSON.stringify(sch.roles));
ok('الجدولة: تنبيه داخل الرئيسية', sch.banner);
ok('الجدولة: الشهري يفتح الشهر المكتمل السابق', sch.link);
ok('الجدولة: «تم الاطلاع» يخفي التنبيه للدورة الحالية', !sch.after);
ok('الجدولة: لا تظهر لدور غير مشمول/غير مخول', !sch.selDue);
await nav('#/reports');
const home = await p.evaluate(() => {
  const ks = [...document.querySelectorAll('.rp-kpis .rp-k')].map(k => [k.querySelector('span').textContent, k.querySelector('b').textContent]);
  const F = { ...rpPreset('m'), b: '' }, A = fcRun(F);
  const net = ks.find(k => k[0] === 'صافي المبيعات');
  return { n: ks.length, net: net && net[1] === money(A.SL.net), side: document.querySelectorAll('.rp-side .rp-si').length, charts: document.querySelectorAll('.rp-main svg').length, upd: document.querySelector('.rp-main').textContent.includes('آخر تحديث للبيانات') };
});
ok('الرئيسية: 14 مؤشراً للمالك', home.n === 14, String(home.n));
ok('الرئيسية: صافي المبيعات = محرك المقارنات المالية', home.net);
ok('الرئيسية: القائمة الجانبية بالأقسام + رسوم + آخر تحديث', home.side >= 12 && home.charts >= 2 && home.upd, JSON.stringify(home));
await p.screenshot({ path: path.join(OUT, 'rc-home.png') });
await nav('#/reports?r=cf-stmt&from=2026-01-01');
await p.screenshot({ path: path.join(OUT, 'rc-cf.png') });
const meta = await p.evaluate(() => document.querySelector('.report-paper .meta').textContent.includes('آخر تحديث للبيانات'));
ok('آخر تحديث للبيانات في رأس كل تقرير', meta);

// ١٢) التصدير
await p.click('#r-out'); await p.waitForTimeout(500);
const outOk = await p.evaluate(() => { const v = document.querySelector('.viewer'); const r = !!v && /Excel/.test(v.textContent) && /PDF/.test(v.textContent) && !v.querySelector('a.rp-dl') && !!v.querySelector('.paper table'); if (v) v.querySelector('[data-a=close]').click(); return r; });
ok('نافذة الطباعة والتصدير (PDF/Excel) تعمل والمطبوع بدون روابط', outOk);
ok('لا أخطاء في الـconsole (سطح المكتب)', errs.length === 0, errs.slice(0, 3).join(' | '));

// ١٣) الجوال 390
const mctx = await b.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
const m = await login(mctx);
for (const h of ['#/reports', '#/reports?r=cf-stmt&from=2026-01-01', '#/reports?r=s-dept&from=2026-01-01&cmp=prev', '#/reports?c=sched']) {
  await m.p.evaluate(h => { location.hash = h; }, h); await m.p.waitForTimeout(500);
  const w = await m.p.evaluate(() => document.documentElement.scrollWidth);
  ok('الجوال 390: ' + h + ' بدون تمرير أفقي للصفحة', w <= 392, 'العرض ' + w);
}
await m.p.evaluate(() => { location.hash = '#/reports'; }); await m.p.waitForTimeout(500); await m.p.screenshot({ path: path.join(OUT, 'rc-m-home.png') });
ok('لا أخطاء في الـconsole (الجوال)', m.errs.length === 0, m.errs.slice(0, 3).join(' | '));
await b.close(); srv.close();
const failed = results.filter(r => !r.pass);
fs.writeFileSync(path.join(OUT, 'rc-results.json'), JSON.stringify(results, null, 1));
console.log(`\n${results.length - failed.length}/${results.length} نجح`);
process.exit(failed.length ? 1 : 0);
