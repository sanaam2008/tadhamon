// اختبارات المقارنات المالية الدورية: الفترات (ميلادي/هجري/غير مكتملة)، المعادلات، المشتريات، المصروفات،
// المطابقة مع الأستاذ، التحليل الذكي، التفاصيل المتدرجة، الفلاتر، التصدير، الصلاحيات، الجوال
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

// ١) محرك الفترات
const per = await p.evaluate(() => {
  const P = o => fcPeriods(new URLSearchParams(o)), t = today();
  const m = P('p=m&ref=2026-03-15'), q = P('p=q&ref=2026-05-02'), h = P('p=h&ref=2025-08-09&cmp=prev'), y = P('p=y&ref=2025-06-01&cmp=yoy'), w = P('p=w&ref=2026-11-04'), d = P('p=d&ref=2026-11-04'), c = P('p=c&from=2026-01-10&to=2026-01-19');
  const leap = P('p=d&ref=2028-02-29&cmp=yoy'), cur = P('p=m'), cy = P('p=m&cmp=yoy'), cus = P('p=m&ref=2026-03-01&cmp=custom&c2f=2025-01-01&c2t=2025-01-31');
  // هجري
  S.settings.fc = S.settings.fc || {}; const old = S.settings.fc.cal; S.settings.fc.cal = 'h';
  const hm = P('p=m&ref=2026-03-15'), hy = P('p=y&ref=2026-03-15'), hq = P('p=q&ref=2026-03-15');
  const hOk = hParts(hm.from).d === 1 && hParts(addDays(hm.toFull, 1)).d === 1 && hParts(hm.prev.from).d === 1 && hParts(addDays(hm.prev.to, 1)).d === 1 && hParts(hy.from).m === 1 && hParts(hy.from).d === 1 && (hParts(hq.from).m - 1) % 3 === 0;
  const hl = hm.label; S.settings.fc.cal = old;
  return {
    m: [m.from, m.toFull, m.prev.from, m.prev.to, m.yoy.from], q: [q.from, q.toFull, q.prev.from, q.prev.to], h: [h.from, h.toFull, h.prev.from, h.prev.to], y: [y.from, y.toFull, y.prev.from, y.prev.to],
    w: [w.from, w.toFull, w.prev.from], d: [d.from, d.prev.from], c: [c.from, c.to, c.prev.from, c.prev.to], leap: leap.prev.from, cur: { partial: cur.partial, el: cur.elapsed, prevDays: daysBetween(cur.prev.from, cur.prev.to) + 1, to: cur.to === t },
    cy: daysBetween(cy.prev.from, cy.prev.to) + 1 === cy.elapsed || !cy.partial, cus: [cus.prev.from, cus.prev.to], hOk, hl, hijri: fcHijriOk()
  };
});
ok('الفترة الشهرية والسابقة ونفس الشهر من العام الماضي', JSON.stringify(per.m) === JSON.stringify(['2026-03-01', '2026-03-31', '2026-02-01', '2026-02-28', '2025-03-01']), per.m.join(' '));
ok('الربع والربع السابق', JSON.stringify(per.q) === JSON.stringify(['2026-04-01', '2026-06-30', '2026-01-01', '2026-03-31']), per.q.join(' '));
ok('النصف الثاني مقابل النصف الأول', JSON.stringify(per.h) === JSON.stringify(['2025-07-01', '2025-12-31', '2025-01-01', '2025-06-30']), per.h.join(' '));
ok('السنة مقابل السنة السابقة', JSON.stringify(per.y) === JSON.stringify(['2025-01-01', '2025-12-31', '2024-01-01', '2024-12-31']), per.y.join(' '));
ok('الأسبوع (يبدأ السبت) والأسبوع السابق', JSON.stringify(per.w) === JSON.stringify(['2026-10-31', '2026-11-06', '2026-10-24']), per.w.join(' '));
ok('اليوم واليوم السابق', JSON.stringify(per.d) === JSON.stringify(['2026-11-04', '2026-11-03']));
ok('فترة مخصصة مقابل نفس الطول قبلها', JSON.stringify(per.c) === JSON.stringify(['2026-01-10', '2026-01-19', '2025-12-31', '2026-01-09']), per.c.join(' '));
ok('مقارنة فترتين يحددهما المستخدم', JSON.stringify(per.cus) === JSON.stringify(['2025-01-01', '2025-01-31']));
ok('29 فبراير يقابله 28 فبراير في السنة السابقة', per.leap === '2027-02-28', per.leap);
ok('الفترة غير المكتملة: مقارنة الأيام المنقضية بالمناظرة فقط', per.cur.partial && per.cur.to && per.cur.prevDays === per.cur.el && per.cy, JSON.stringify(per.cur));
ok('التقويم الهجري (أم القرى): حدود الشهر والربع والسنة', per.hijri && per.hOk, per.hl);

// ٢) المعادلات
const fx = await p.evaluate(() => ({ a: fcChg(110, 100), b: fcChg(50, 0), c: fcChg(0, 0), d: fcChg(-50, -100), e: fcChg(80, 100) }));
ok('نسبة التغير = (الحالية − السابقة) ÷ السابقة × 100', fx.a.p === 10 && fx.e.p === -20 && fx.a.d === 10);
ok('السابقة صفر ⇒ «جديد» أو «—» بدل نسبة غير صحيحة', fx.b.p === null && fx.b.tag === 'جديد' && fx.c.tag === '—');
ok('السابقة سالبة: الاتجاه صحيح (تحسن الخسارة = موجب)', fx.d.p === 50);

// ٣) المطابقة مع الأستاذ على الديمو (سنة)
const gl = await p.evaluate(() => {
  const F = { from: addDays(today(), -365), to: today(), b: '' }; FC_CACHE.clear(); const A = fcRun(F), IS = incomeStatement(F), e = (a, b) => Math.abs(r2(a - b)) < 0.02;
  const tb = r2(sum(trialBalance({ ...F, noClose: true }).filter(t => pfKind(t.acc) === 'exp'), t => t.dr - t.cr));
  const RC = fcRecon(A, F); const C = fcCompare('profit', A, A, A);
  return { net: e(A.SL.net, IS.netSales), np: e(r2(A.P.np + A.P.zakatEst), IS.net), exp: e(A.EX.total, tb), cashCredit: e(A.SL.cash + A.SL.credit, A.SL.docNet), gpm: e(A.P.gpm, A.P.net ? A.P.gp / A.P.net * 100 : 0), npm: e(A.P.npm, A.P.net ? A.P.np / A.P.net * 100 : 0), bad: RC.checks.filter(c => c.st !== 'ok').map(c => c.t + ' ' + c.a + '/' + c.b), n: A.SL.n, pn: A.PU.n, rows: C.length, v: [A.SL.net, A.PU.net, A.EX.total, A.P.np] };
});
ok('صافي المبيعات = قائمة الدخل في الأستاذ', gl.net, JSON.stringify(gl.v));
ok('صافي الربح = قائمة الدخل في الأستاذ', gl.np);
ok('مجموع المصروفات لكل حساب = ميزان المراجعة (بدون تكرار)', gl.exp);
ok('النقدي + الآجل = صافي مبيعات المستندات', gl.cashCredit);
ok('هامش مجمل الربح وهامش صافي الربح', gl.gpm && gl.npm);
ok('بنود المطابقة كلها مطابقة على بيانات الديمو', gl.bad.length === 0, gl.bad.join(' | ') || gl.n + ' فاتورة بيع · ' + gl.pn + ' فاتورة شراء');

// ٤) سيناريو مشتريات ومبيعات ومصروف (اليوم)
const sc = await p.evaluate(() => {
  const P = d => { d.id = uid(); d.status = 'draft'; S.docs.push(d); postDoc(d); return d; };
  const F = { from: today(), to: today(), b: '' }; FC_CACHE.clear(); PF_CACHE.clear();
  const A0 = fcRun(F), br = S.branches[0].id, it = S.items.find(i => i.code === '1002');
  const s = { id: uid(), no: nextNo('S', 4), name: 'مورد اختبار المقارنات', terms: 30 }; S.suppliers.push(s);
  const bill = P({ type: 'bill', date: today(), branch: br, partner: s.id, discount: 50, lines: [{ itemId: it.id, qty: 10, price: 40, disc: 5, rolls: '10' }, { itemId: it.id, qty: 5, price: 44, rolls: '5' }] });
  const pret = P({ type: 'pret', date: today(), branch: br, partner: s.id, srcId: bill.id, lines: autoRolls([{ itemId: it.id, qty: 2, price: 40, src: { id: bill.id, i: 0 } }], br) });
  const inv = P({ type: 'inv', date: today(), branch: br, partner: 'cash', method: 'cash', paid: 1e9, seller: S.users[0].id, lines: autoRolls([{ itemId: it.id, qty: 2, price: 90 }], br) });
  const exAcc = '62110002'; P({ type: 'pv', date: today(), branch: br, acc: exAcc, amount: 230, vatIncluded: true, method: 'cash', memo: 'كهرباء اختبار' });
  FC_CACHE.clear(); PF_CACHE.clear(); const A1 = fcRun(F), d = (o, k) => r2(A1[o][k] - A0[o][k]);
  const bt = docTotals(bill), rt = docTotals(pret);
  const bySupp = fcRun({ ...F, supp: s.id }), RC = fcRecon(A1, F);
  return {
    pgross: [d('PU', 'gross'), r2(10 * 40 + 5 * 44)], pdisc: [d('PU', 'disc'), r2(20 + 50)], pret: [d('PU', 'ret'), rt.net], pnet: [d('PU', 'net'), r2(bt.net - rt.net)], pn: d('PU', 'n'), credit: [d('PU', 'credit'), r2(bt.net - rt.net)],
    supp: [bySupp.PU.net, r2(bt.net - rt.net), bySupp.PU.supps], suppSalesSame: bySupp.SL.net === A1.SL.net,
    snet: [d('SL', 'net'), r2(180 / (1 + vatRate()))], scash: [d('SL', 'cash'), r2(180 / (1 + vatRate()))], sn: d('SL', 'n'),
    util: [r2((A1.EX.cats.utilities || 0) - (A0.EX.cats.utilities || 0)), 200], bad: RC.checks.filter(c => c.st !== 'ok').map(c => c.t + ' ' + c.a + '/' + c.b),
    flow: (() => { const f = fcStockFlow(F.from, F.to, ''); return Math.abs(r2(f.open + f.pur + f.pret + f.sale + f.sret + f.other - f.close)) < 0.02; })()
  };
});
const eq2 = ([a, b2]) => Math.abs(a - b2) < 0.02;
ok('إجمالي المشتريات (قبل الخصم، بدون ضريبة)', eq2(sc.pgross), JSON.stringify(sc.pgross));
ok('الخصومات المكتسبة (خصم السطر + خصم الفاتورة)', eq2(sc.pdisc), JSON.stringify(sc.pdisc));
ok('مردودات المشتريات', eq2(sc.pret), JSON.stringify(sc.pret));
ok('صافي المشتريات = الإجمالي − الخصومات − المردودات', eq2(sc.pnet), JSON.stringify(sc.pnet));
ok('عدد فواتير الشراء والمشتريات الآجلة', sc.pn === 1 && eq2(sc.credit), sc.pn + ' · ' + JSON.stringify(sc.credit));
ok('فلتر المورد يقيّد المشتريات ولا يغيّر المبيعات', eq2(sc.supp) && sc.supp[2] === 1 && sc.suppSalesSame);
ok('المبيعات النقدية وعدد الفواتير', eq2(sc.snet) && eq2(sc.scash) && sc.sn === 1, JSON.stringify(sc.snet));
ok('المصروف بدون الضريبة المستردة (كهرباء 230 شاملة ⇒ 200)', eq2(sc.util), JSON.stringify(sc.util));
ok('حركة المخزون: أول المدة + الحركات = آخر المدة', sc.flow);
ok('المطابقة بعد السيناريو (مشتريات، ضريبة مدخلات، مصروفات)', sc.bad.length === 0, sc.bad.join(' | '));

// ٥) التحليل الذكي وجسر الأرباح
const sm = await p.evaluate(() => {
  const q = new URLSearchParams('p=y'), PR = fcPeriods(q), F = { from: PR.from, to: PR.to, b: '' }, A = fcRun(F), B = fcRun({ ...F, ...PR.prev });
  const br = fcBridge(A.P, B.P), ins = fcInsights(A, B, PR, o => '#/fincmp?' + new URLSearchParams(o));
  return { check: br.check, vm: Math.abs(r2(br.vol + br.mar - (A.P.gp - B.P.gp))) < 0.02, n: ins.length, ok: ins.every(i => i.metric && i.text && i.per && i.href && i.ch != null), sample: ins.slice(0, 2).map(i => i.text) };
});
ok('جسر صافي الربح: مجموع الآثار = الفرق بالضبط', Math.abs(sm.check) < 0.02, String(sm.check));
ok('أثر الحجم + أثر الهامش = التغير في مجمل الربح', sm.vm);
ok('التنبيهات الذكية: مؤشر + قيمة التغير + الفترة + رابط التفاصيل', sm.ok, sm.n + ' تنبيه: ' + sm.sample.join(' | '));

// ٦) الواجهة
await p.evaluate(() => { location.hash = '#/fincmp?p=y'; }); await p.waitForSelector('.fc-hero');
ok('اللوحة التنفيذية: مؤشرات + إجابات الإدارة + 4 جداول مقارنة', await p.evaluate(() => document.querySelectorAll('.fc-hero .pfk').length >= 5 && document.querySelectorAll('.fc-qi').length >= 8 && document.querySelectorAll('table.fc-cmp').length === 4));
ok('أعمدة جدول المقارنة: البيان، الحالية، السابقة، الفرق، النسبة، الاتجاه', await p.evaluate(() => { const h = [...document.querySelector('table.fc-cmp thead tr').children].map(x => x.textContent); return h[0] === 'البيان' && h.includes('الفرق') && h.includes('نسبة التغير') && h.includes('الاتجاه'); }));
await p.screenshot({ path: path.join(OUT, 'fc-dash.png') });
for (const t of ['sales', 'pur', 'exp', 'profit', 'charts', 'smart', 'years', 'recon', 'saved']) {
  await p.evaluate(t => { location.hash = '#/fincmp?p=y&tab=' + t; }, t); await p.waitForTimeout(300);
  const r = await p.evaluate(() => ({ body: !!document.querySelector('.pf-body'), n: document.querySelectorAll('.pf-body table tbody tr').length, svg: document.querySelectorAll('.pf-body svg').length }));
  ok('تبويب ' + t, r.body && errs.length === 0, r.n + ' صف · ' + r.svg + ' رسم' + (errs.length ? ' | ' + errs.slice(0, 2).join(' ; ') : ''));
  await p.screenshot({ path: path.join(OUT, 'fc-' + t + '.png') });
}
ok('الرسوم البيانية العشرة + الرسم المخصص', await p.evaluate(async () => { location.hash = '#/fincmp?p=y&tab=charts'; await new Promise(r => setTimeout(r, 400)); return document.querySelectorAll('.pf-body .az-c').length >= 11; }));
const chg = await p.evaluate(async () => { const s = document.querySelector('[data-set="mt"]'); s.value = 'pnet'; s.dispatchEvent(new Event('change')); await new Promise(r => setTimeout(r, 400)); return location.hash; });
ok('اختيار المؤشر في الرسم', chg.includes('mt=pnet'));
// التفاصيل المتدرجة
await p.evaluate(() => { location.hash = '#/fincmp?p=y&tab=sales'; }); await p.waitForSelector('table.fc-cmp');
await p.click('table.fc-cmp tbody tr:nth-child(4) a'); await p.waitForSelector('.fc-drill');
ok('الضغط على صافي المبيعات يفتح فواتير البيع', await p.evaluate(() => document.querySelectorAll('.fc-drill a[href^="#/doc/inv/"]').length > 0));
await p.click('.fc-drill a[href^="#/doc/inv/"]'); await p.waitForTimeout(400);
ok('ومن الفاتورة إلى المستند الأصلي', (await p.evaluate(() => location.hash)).startsWith('#/doc/inv/'));
await p.evaluate(() => { location.hash = '#/fincmp?p=y&dr=exp'; }); await p.waitForSelector('.fc-drill a[href*="dr=acc"]');
await p.click('.fc-drill a[href*="dr=acc"]'); await p.waitForSelector('.fc-crumb');
const acc1 = await p.evaluate(() => ({ crumbs: document.querySelectorAll('.fc-crumb a').length, rows: document.querySelectorAll('.fc-drill tbody tr').length, src: document.querySelectorAll('.fc-drill a[href^="#/doc/"]').length }));
ok('المصروفات ← الحساب ← القيود والمستند الأصلي', acc1.crumbs >= 2 && acc1.rows > 0, JSON.stringify(acc1));
await p.evaluate(() => { location.hash = '#/fincmp?p=y&dr=pur'; }); await p.waitForSelector('.fc-drill');
ok('الضغط على المشتريات يفتح فواتير الشراء', await p.evaluate(() => document.querySelectorAll('.fc-drill a[href^="#/doc/bill/"]').length > 0));
await p.evaluate(() => { location.hash = '#/fincmp?p=y&dr=np'; }); await p.waitForSelector('.fc-drill');
ok('الضغط على صافي الربح يفتح مكوناته', await p.evaluate(() => document.querySelector('.fc-drill').textContent.includes('مجمل الربح')));
// الفلاتر وإعادة الضبط
await p.evaluate(() => { location.hash = '#/fincmp?p=y&tab=sales'; }); await p.waitForSelector('.fc-filters');
const k0 = await p.textContent('table.fc-cmp tbody tr:nth-child(4) td:nth-child(2)');
await p.selectOption('.fc-filters select[data-k="dept"]', { index: 1 }); await p.waitForTimeout(400);
const k1 = await p.textContent('table.fc-cmp tbody tr:nth-child(4) td:nth-child(2)');
ok('الفلتر يحدّث المقارنة مباشرة', k0 !== k1 && (await p.evaluate(() => location.hash)).includes('dept='), k0 + ' → ' + k1);
await p.click('.fc-fbar a.btn'); await p.waitForTimeout(300);
ok('زر إعادة ضبط الفلاتر', !(await p.evaluate(() => location.hash)).includes('dept='));
await p.evaluate(() => { location.hash = '#/fincmp?p=q'; }); await p.waitForSelector('#fc-qn');
await p.selectOption('#fc-qn', '1'); await p.waitForTimeout(300);
ok('اختيار الربع من الفلتر', await p.evaluate(() => fcPeriods(CUR.q).from.endsWith('-01-01') && location.hash.includes('ref=')));
await p.selectOption('#fc-cmp', 'yoy'); await p.waitForTimeout(300);
ok('تغيير نوع المقارنة إلى نفس الفترة من العام الماضي', await p.evaluate(() => fcPeriods(CUR.q).cmp === 'yoy' && document.querySelector('.fc-fbar').textContent.includes('العام الماضي')));
// اختيار الأعمدة
await p.evaluate(() => { location.hash = '#/fincmp?p=y'; }); await p.waitForSelector('.fc-col', { state: 'attached' });
await p.evaluate(() => { document.querySelector('.fc-colsel').open = true; const c = document.querySelector('.fc-col[value="yoy"]'); c.checked = false; c.dispatchEvent(new Event('change')); }); await p.waitForTimeout(400);
ok('تحديد أعمدة التقرير', await p.evaluate(() => ![...document.querySelector('table.fc-cmp thead tr').children].some(x => x.textContent.includes('العام الماضي') && !x.textContent.includes('التغير'))));
await p.evaluate(() => { try { localStorage.removeItem('fc_cols'); } catch (e) { } });
// التقويم الهجري من الواجهة
await p.evaluate(() => { location.hash = '#/fincmp?p=m'; }); await p.waitForSelector('#fc-cal');
await p.selectOption('#fc-cal', 'h'); await p.waitForTimeout(400);
const hj = await p.evaluate(() => ({ lbl: document.querySelector('.fc-per').textContent, d1: hParts(fcPeriods(CUR.q).from).d }));
ok('التبديل للتقويم الهجري من الواجهة', hj.lbl.includes('هـ') && hj.d1 === 1, hj.lbl);
await p.screenshot({ path: path.join(OUT, 'fc-hijri.png') });
await p.selectOption('#fc-cal', 'g'); await p.waitForTimeout(300);
// التصدير
await p.evaluate(() => { location.hash = '#/fincmp?p=y'; }); await p.waitForSelector('#fc-out-d');
await p.click('#fc-out-d'); await p.waitForSelector('.viewer .paper');
const ex = await p.evaluate(() => { const pp = document.querySelector('.viewer .paper'); return { h3: [...pp.querySelectorAll('h3')].map(h => h.textContent), meta: pp.textContent.includes('تاريخ الإصدار'), co: pp.textContent.includes('التضامن') }; });
ok('التقرير المالي التفصيلي: المنشأة والفترة والأقسام', ex.meta && ex.co && ex.h3.includes('مقارنة المبيعات') && ex.h3.includes('المصروفات لكل حساب') && ex.h3.includes('المطابقة'), ex.h3.join('، '));
const [dl] = await Promise.all([p.waitForEvent('download', { timeout: 20000 }).catch(() => null), p.click('.viewer [data-a="xls"]')]);
ok('تصدير Excel', !!dl, dl ? dl.suggestedFilename() : 'لا تنزيل');
await p.click('.viewer [data-a="close"]');
await p.click('#fc-out-s'); await p.waitForSelector('.viewer .paper');
ok('التقرير التنفيذي المختصر', await p.evaluate(() => { const t = document.querySelector('.viewer .paper').textContent; return t.includes('مقارنة الأرباح') && !t.includes('المصروفات لكل حساب'); }));
await p.click('.viewer [data-a="close"]');
const perOut = [];
for (const k of ['m', 'w', 'q', 'h', 'y']) { await p.selectOption('#fc-out-p', k); await p.waitForSelector('.viewer .paper'); perOut.push(await p.evaluate(() => document.querySelector('.viewer .paper').textContent.includes('تقرير المقارنة'))); await p.click('.viewer [data-a="close"]'); }
ok('تقارير المقارنة الشهرية والأسبوعية والربعية والنصفية والسنوية', perOut.every(Boolean), perOut.join(','));
// الحفظ والاعتماد
await p.evaluate(() => { location.hash = '#/fincmp?p=y'; }); await p.waitForSelector('#fc-save');
await p.click('#fc-save'); await p.waitForSelector('.modal input'); await p.click('.modal .btn.primary'); await p.waitForTimeout(300);
ok('حفظ المقارنة', await p.evaluate(() => (S.settings.fcSaved || []).length === 1 && S.settings.fcSaved[0].q.includes('p=y')));
const ap = await p.evaluate(async () => { const b2 = document.querySelector('#fc-ok'); const n0 = (S.settings.fcSnaps || []).length; if (!b2.disabled) b2.click(); await new Promise(r => setTimeout(r, 300)); return { dis: b2.disabled, n0, n1: (S.settings.fcSnaps || []).length }; });
ok('الاعتماد (متاح فقط عند المطابقة)', ap.dis ? ap.n1 === ap.n0 : ap.n1 === ap.n0 + 1, JSON.stringify(ap));
// الصلاحيات
const perm = await p.evaluate(async () => {
  const u0 = SESSION.userId, seller = S.users.find(u => u.role === 'seller'), accn = S.users.find(u => u.role === 'accountant');
  SESSION.userId = seller.id; location.hash = '#/fincmp?x=1'; await new Promise(r => setTimeout(r, 300)); const a = document.querySelector('#view').textContent.includes('لا تملك صلاحية');
  SESSION.userId = accn.id; const keep = accn.xperms; accn.xperms = { ...(accn.xperms || {}), fc_profit: false, fc_cost: false, fc_export: false }; location.hash = '#/fincmp?x=2'; await new Promise(r => setTimeout(r, 300));
  const tabs = [...document.querySelectorAll('.pf-nav a')].map(x => x.textContent), cmp = document.querySelectorAll('table.fc-cmp').length, exp = !!document.querySelector('#fc-out-s'), gp = document.querySelector('.pf-body').textContent.includes('مجمل الربح');
  accn.xperms = keep; SESSION.userId = u0; return { a, profitTab: tabs.some(t => t.includes('الأرباح')), cmp, exp, gp, perms: Object.keys(XPERMS).filter(k => k.startsWith('fc_')).length };
});
ok('الصلاحيات: البائع ممنوع من لوحة المقارنات', perm.a);
ok('الصلاحيات: إخفاء الأرباح والتكاليف والتصدير حسب الصلاحية', !perm.profitTab && perm.cmp === 3 && !perm.exp && !perm.gp, JSON.stringify(perm));
ok('الصلاحيات التسع في مصفوفة الصلاحيات', perm.perms === 9);
ok('الرابط في القائمة الرئيسية', await p.evaluate(() => !!document.querySelector('a[href="#/fincmp"]')));
ok('لا أخطاء في الـconsole (سطح المكتب)', errs.length === 0, errs.slice(0, 3).join(' | '));
await ctx.close();

// ٧) الجوال
const mctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 });
const m = await login(mctx);
for (const t of ['dash', 'sales', 'pur', 'exp', 'charts', 'smart', 'years']) {
  await m.p.evaluate(t => { location.hash = '#/fincmp?p=y&tab=' + t; }, t); await m.p.waitForTimeout(400);
  const w = await m.p.evaluate(() => document.documentElement.scrollWidth);
  ok('الجوال 390: ' + t + ' بدون تمرير أفقي للصفحة', w <= 392, 'العرض ' + w);
  await m.p.screenshot({ path: path.join(OUT, 'fc-m-' + t + '.png') });
}
ok('لا أخطاء في الـconsole (الجوال)', m.errs.length === 0, m.errs.slice(0, 3).join(' | '));
await b.close(); srv.close();
const failed = results.filter(r => !r.pass);
fs.writeFileSync(path.join(OUT, 'fincmp-results.json'), JSON.stringify(results, null, 1));
console.log(`\n${results.length - failed.length}/${results.length} نجح`);
process.exit(failed.length ? 1 : 0);
