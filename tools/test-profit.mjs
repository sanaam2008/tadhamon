// اختبارات تقرير الربح الفعلي الشامل: المعادلات، المرتجعات والخصومات، النقدي والآجل، اختلاف تكلفة الدفعات،
// التسويات، التوزيع وعدم الازدواج، المطابقة مع الأستاذ، الصلاحيات، التصدير والطباعة، الجوال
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

// ١) المعادلات المحاسبية والمطابقة مع الأستاذ على بيانات الديمو (سنة كاملة)
const eq = await p.evaluate(() => {
  const F = { from: addDays(today(), -365), to: today(), b: '' }, R = pfRun(F), P = R.P, IS = incomeStatement({ from: F.from, to: F.to });
  const e = (a, b2) => Math.abs(r2(a - b2)) < 0.011;
  const U = R.U, sA = k => r2(sum(U, k));
  return {
    net: e(P.net, P.gross - P.disc - P.ret), gp: e(P.gp, P.net - P.cogs - P.direct), op: e(P.op, P.gp - P.opex), pbt: e(P.pbt, P.op + P.otherRev - P.otherExp), np: e(P.np, P.pbt - P.zakat),
    glNet: e(r2(P.np + P.zakatEst), IS.net), glSales: e(P.net, IS.netSales), glCogs: e(P.cos, IS.cogs), glNetV: [P.np, IS.net],
    docNet: e(sA('net'), r2(P.sales - P.ret)), allocInd: e(sA('aInd'), r2(P.opex - R.commPool)), allocDir: e(sA('aDir'), P.direct), allocComm: e(sA('aComm'), R.commPool),
    noDouble: e(r2(sA('aInd') + sA('aDir') + sA('aComm')), r2(P.opex + P.direct)), lines: U.length, P: { gross: P.gross, net: P.net, gp: P.gp, np: P.np }
  };
});
ok('المعادلة: صافي المبيعات = الإجمالي − الخصومات − المردودات', eq.net);
ok('المعادلة: مجمل الربح = صافي المبيعات − تكلفة المبيعات', eq.gp);
ok('المعادلة: الربح التشغيلي = مجمل الربح − المصروفات التشغيلية', eq.op);
ok('المعادلة: الربح قبل الزكاة = التشغيلي + الإيرادات الأخرى − المصروفات الأخرى', eq.pbt);
ok('المعادلة: صافي الربح = قبل الزكاة − الزكاة', eq.np);
ok('مطابقة صافي الربح مع قائمة الدخل في الأستاذ', eq.glNet, JSON.stringify(eq.glNetV));
ok('مطابقة صافي المبيعات وتكلفة المبيعات مع الأستاذ', eq.glSales && eq.glCogs);
ok('سطور المستندات = إيرادات الأستاذ (بدون ضريبة)', eq.docNet, eq.lines + ' سطر');
ok('التوزيع: المصروفات غير المباشرة موزعة بالكامل', eq.allocInd);
ok('التوزيع: التكاليف المباشرة والعمولات موزعة بالكامل', eq.allocDir && eq.allocComm);
ok('عدم ازدواج التحميل: مجموع المحمّل = المصروفات مرة واحدة', eq.noDouble, JSON.stringify(eq.P));

// ٢) سيناريو: دفعتا شراء بتكلفتين مختلفتين، نقدي بخصم سطر، آجل بخصم فاتورة، مرتجع، تسوية عجز، مصروف إيجار شامل الضريبة
const sc = await p.evaluate(() => {
  const P = d => { d.id = uid(); d.status = 'draft'; S.docs.push(d); postDoc(d); return d; };
  const F = { from: today(), to: today(), b: '' }; PF_CACHE.clear();
  const A = pfRun(F).P, v1 = 1 + vatRate();
  const br = S.branches[0].id, it = S.items.find(i => i.code === '1002');
  const s = { id: uid(), no: nextNo('S', 4), name: 'مورد اختبار الربح', terms: 30 }; S.suppliers.push(s);
  const c0 = it.cost;
  P({ type: 'grn', date: today(), branch: br, partner: s.id, lines: [{ itemId: it.id, qty: 20, price: 36, rolls: '20' }] }); const c1 = it.cost;
  P({ type: 'grn', date: today(), branch: br, partner: s.id, lines: [{ itemId: it.id, qty: 20, price: 60, rolls: '20' }] }); const c2 = it.cost;
  const cash = P({ type: 'inv', date: today(), branch: br, partner: 'cash', method: 'cash', paid: 1e9, seller: S.users[0].id, lines: autoRolls([{ itemId: it.id, qty: 3, price: 75, disc: 10 }], br) });
  const c = { id: uid(), no: nextNo('C', 4), name: 'عميل اختبار الربح', terms: 30, active: true }; S.customers.push(c);
  const cred = P({ type: 'inv', date: today(), branch: br, partner: c.id, method: 'credit', paid: 0, discount: 20, seller: S.users[0].id, lines: autoRolls([{ itemId: it.id, qty: 4, price: 80 }], br) });
  const ret = P({ type: 'sret', date: today(), branch: br, partner: 'cash', srcId: cash.id, reason: 'عيب مصنعي', refund: 'cash', lines: [{ itemId: it.id, qty: 1, price: 75, disc: 10, src: { id: cash.id, i: 0 } }] });
  const adj = P({ type: 'adj', date: today(), branch: br, reason: 'عجز جرد', lines: [{ itemId: it.id, qty: -1, rollId: autoRolls([{ itemId: it.id, qty: 1 }], br)[0].rollId }] });
  P({ type: 'pv', date: today(), branch: br, acc: '62110001', amount: 1150, vatIncluded: true, method: 'cash', memo: 'إيجار اختبار' });
  PF_CACHE.clear(); const R = pfRun(F), B = R.P;
  const d = k => r2(B[k] - A[k]), e = (a, b2) => Math.abs(r2(a - b2)) < 0.02;
  const expGross = r2((3 * 75 + 4 * 80) / v1), expDisc = r2((22.5 + 20) / v1), expRet = r2(67.5 / v1);
  const cogsExp = r2(3 * cash.lines[0].cost + 4 * cred.lines[0].cost - 1 * ret.lines[0].cost);
  const IS = incomeStatement({ from: F.from, to: F.to });
  const it2 = pfAgg(R.lines.filter(l => l.itemId === it.id), l => l.itemId)[0];
  const invRow = pfAgg(R.lines.filter(l => l.inv.id === cred.id), l => l.inv.id)[0];
  const RC = pfRecon(F, R);
  return {
    costs: [c0, c1, c2], batchDiff: c1 !== c2, lineCost: [cash.lines[0].cost, cred.lines[0].cost],
    gross: [d('gross'), expGross], disc: [d('disc'), expDisc], ret: [d('ret'), expRet], net: [d('net'), r2(expGross - expDisc - expRet)],
    cogs: [d('cogs'), cogsExp], rent: [r2((B.cats.rent || 0) - (A.cats.rent || 0)), 1000], other: d('otherExp'), short: r2(it.cost),
    glNet: [r2(B.np + B.zakatEst), IS.net], credType: pfInvType(cred), cashType: pfInvType(cash), credSt: pfInvStatus(cred),
    item: it2 && { qty: it2.qty, net: it2.net, cost: it2.cost }, inv: invRow && { net: invRow.net, cost: invRow.cost, gp: invRow.gp, total: docTotals(cred).total },
    recon: RC.checks.map(x => x.k + ':' + x.st).join(' '), reconBad: RC.checks.filter(x => x.st !== 'ok').map(x => x.k + ' ' + x.a + '/' + x.b)
  };
});
ok('اختلاف تكلفة الصنف بين دفعتي الشراء (متوسط مرجح)', sc.batchDiff, 'التكلفة ' + sc.costs.join(' → ') + ' · تكلفة السطر ' + sc.lineCost.join(' / '));
ok('إجمالي المبيعات قبل الخصم وبدون ضريبة (نقدي + آجل)', Math.abs(sc.gross[0] - sc.gross[1]) < 0.02, sc.gross.join(' = '));
ok('الخصومات: خصم السطر + خصم الفاتورة بدون ضريبة', Math.abs(sc.disc[0] - sc.disc[1]) < 0.02, sc.disc.join(' = '));
ok('المرتجعات بالصافي بدون ضريبة', Math.abs(sc.ret[0] - sc.ret[1]) < 0.02, sc.ret.join(' = '));
ok('صافي المبيعات بعد الخصومات والمرتجعات', Math.abs(sc.net[0] - sc.net[1]) < 0.03, sc.net.join(' = '));
ok('تكلفة البضاعة = الكمية × تكلفة السطر الفعلية − تكلفة المرتجع', Math.abs(sc.cogs[0] - sc.cogs[1]) < 0.02, sc.cogs.join(' = '));
ok('المصروف شامل الضريبة: الضريبة القابلة للاسترداد مفصولة (1150 ← 1000)', Math.abs(sc.rent[0] - sc.rent[1]) < 0.01, sc.rent.join(' = '));
ok('تسوية العجز تظهر في المصروفات الأخرى', sc.other > 0, String(sc.other));
ok('صافي الربح بعد السيناريو = الأستاذ', Math.abs(sc.glNet[0] - sc.glNet[1]) < 0.011, sc.glNet.join(' = '));
ok('تمييز النقدي والآجل وحالة الفاتورة', sc.cashType === 'cash' && sc.credType === 'credit' && sc.credSt === 'unpaid', [sc.cashType, sc.credType, sc.credSt].join(' / '));
ok('ربحية الصنف والفاتورة من نفس السطور', !!sc.item && !!sc.inv && Math.abs(sc.inv.gp - (sc.inv.net - sc.inv.cost)) < 0.011, JSON.stringify({ item: sc.item, inv: sc.inv }));
ok('المراجعة والمطابقة بعد السيناريو', sc.reconBad.length === 0, sc.recon + (sc.reconBad.length ? ' | ' + sc.reconBad.join(' ; ') : ''));

// ٣) طرق التوزيع السبع: كل طريقة توزع الوعاء بالكامل
const meth = await p.evaluate(() => {
  const F = { from: addDays(today(), -365), to: today(), b: '' }, out = {}, cfg = pfCfg(), keep = JSON.stringify(cfg);
  cfg.manual = { mok: 40, sjd: 30, inj: 30 };
  for (const m of Object.keys(PF_METHODS)) { cfg.alloc = { direct: m, ind: m }; PF_CACHE.clear(); const R = pfRun(F); out[m] = Math.abs(r2(sum(R.U, 'aInd') - (R.PL.opex - R.commPool))) < 0.011 && Math.abs(r2(sum(R.U, 'aDir') - R.PL.direct)) < 0.011; }
  // يدوي: نصيب الأنشطة حسب النسب
  cfg.alloc = { ind: 'manual' }; PF_CACHE.clear(); const R = pfRun(F), pool = r2(R.PL.opex - R.commPool), sh = id => r2(sum(R.U.filter(l => l.act === id), 'aInd'));
  out.manualSplit = [sh('mok'), sh('sjd'), sh('inj'), pool];
  S.settings.pf = JSON.parse(keep); PF_CACHE.clear(); return out;
});
for (const m of ['sales', 'qty', 'count', 'hours', 'install', 'cost', 'manual']) ok('طريقة التوزيع: ' + m, meth[m]);
ok('التوزيع اليدوي بنسب المدير (40/30/30)', Math.abs(meth.manualSplit[0] - meth.manualSplit[3] * 0.4) < 1 && Math.abs(meth.manualSplit[1] - meth.manualSplit[3] * 0.3) < 1, meth.manualSplit.join(' / '));

// ٤) الفلاتر: الحساب يتغير، ومجموع البائعين = الإجمالي
const flt = await p.evaluate(() => {
  const F = { from: addDays(today(), -365), to: today(), b: '' }; PF_CACHE.clear(); const R = pfRun(F);
  const sellers = [...new Set(R.U.map(l => l.seller))];
  const parts = r2(sum(sellers, s => pfRun({ ...F, seller: s || undefined }).lines.reduce((a, l) => a + (l.seller === s ? l.net : 0), 0)));
  const one = pfRun({ ...F, seller: sellers.find(Boolean) }), it = R.U.find(l => l.stock) || {}, byItem = pfRun({ ...F, item: it.itemId });
  return { total: r2(sum(R.U, 'net')), parts, src: one.src, sellerNet: one.P.net, itemOnly: byItem.lines.every(l => l.itemId === it.itemId) && byItem.lines.length > 0, cust: pfRun({ ...F, itype: 'credit' }).lines.every(l => l.itype === 'credit') };
});
ok('الفلاتر: مجموع البائعين = إجمالي صافي المبيعات', Math.abs(flt.parts - flt.total) < 0.05, flt.parts + ' = ' + flt.total);
ok('الفلاتر: فلتر البائع والصنف والنوع يقيّد السطور ويغيّر المصدر', flt.src === 'docs' && flt.itemOnly && flt.cust, 'صافي البائع ' + flt.sellerNet);

// ٥) الواجهة: كل التبويبات بدون أخطاء
await p.evaluate(() => { location.hash = '#/profit?p=y'; }); await p.waitForSelector('.pf-kpis');
ok('اللوحة: 18 مؤشراً مع المقارنة', await p.$$eval('.pf-kpis .pfk', x => x.length) === 18);
await p.screenshot({ path: path.join(OUT, 'pf-dash.png'), fullPage: false });
for (const t of ['items', 'inv', 'emp', 'act', 'exp', 'alloc', 'stock', 'time', 'be', 'recon', 'snaps']) {
  await p.evaluate(t => { location.hash = '#/profit?p=y&tab=' + t; }, t); await p.waitForTimeout(250);
  const r = await p.evaluate(() => ({ body: !!document.querySelector('.pf-body'), n: document.querySelectorAll('.pf-body table tbody tr').length }));
  ok('تبويب ' + t, r.body && errs.length === 0, r.n + ' صف' + (errs.length ? ' | ' + errs.slice(0, 2).join(' ; ') : ''));
  if (['items', 'inv', 'emp', 'exp', 'recon', 'time'].includes(t)) await p.screenshot({ path: path.join(OUT, 'pf-' + t + '.png') });
}
// الفرز والبحث في جدول الأصناف
await p.evaluate(() => { location.hash = '#/profit?p=y&tab=items'; }); await p.waitForSelector('.pf-tbl');
const s1 = await p.evaluate(() => { const th = [...document.querySelectorAll('.pf-tbl th')].find(x => x.textContent === 'صافي المبيعات'); th.click(); th.click(); const col = [...th.parentNode.children].indexOf(th); const v = [...document.querySelectorAll('.pf-tbl tbody tr')].map(tr => parseFloat((tr.children[col] || {}).textContent.replace(/,/g, ''))).filter(x => !isNaN(x)); return v.every((x, i) => !i || v[i - 1] <= x + 1e-9); });
ok('فرز جدول الأصناف بالضغط على العمود', s1);
const s2 = await p.evaluate(async () => { const q = document.querySelector('.pf-q'), n0 = document.querySelectorAll('.pf-tbl tbody tr').length, name = document.querySelector('.pf-tbl tbody tr td:nth-child(2)').textContent; q.value = name; q.dispatchEvent(new Event('input')); await new Promise(r => setTimeout(r, 300)); return { n0, n1: document.querySelectorAll('.pf-tbl tbody tr').length }; });
ok('البحث داخل الجدول', s2.n1 >= 1 && s2.n1 <= s2.n0, JSON.stringify(s2));
// فتح الفاتورة الأصلية من رقمها
await p.evaluate(() => { location.hash = '#/profit?p=y&tab=inv'; }); await p.waitForSelector('.pf-tbl a[href^="#/doc/inv/"]');
await p.click('.pf-tbl a[href^="#/doc/inv/"]'); await p.waitForTimeout(400);
ok('فتح الفاتورة الأصلية بالضغط على رقمها', (await p.evaluate(() => location.hash)).startsWith('#/doc/inv/'));
// فلتر من الواجهة يغيّر المؤشرات مباشرة
await p.evaluate(() => { location.hash = '#/profit?p=y'; }); await p.waitForSelector('.pf-kpis');
const k0 = await p.textContent('.pf-kpis .pfk b');
await p.selectOption('.pf-filters select[data-k="itype"]', 'credit'); await p.waitForTimeout(400);
const k1 = await p.textContent('.pf-kpis .pfk b');
ok('تغيير الفلتر يحدّث المؤشرات فوراً', k0 !== k1 && (await p.evaluate(() => location.hash)).includes('itype=credit'), k0 + ' → ' + k1);
// التصدير والطباعة: مختصر وتفصيلي
await p.evaluate(() => { location.hash = '#/profit?p=y'; }); await p.waitForSelector('#pf-out-d');
await p.click('#pf-out-d'); await p.waitForSelector('.viewer .paper');
const ex = await p.evaluate(() => { const pp = document.querySelector('.viewer .paper'); return { h3: [...pp.querySelectorAll('h3')].map(h => h.textContent), meta: pp.querySelector('.meta').textContent.includes('تاريخ الإصدار'), co: pp.textContent.includes('التضامن') }; });
ok('التقرير التفصيلي: اسم المنشأة والفترة وتاريخ الإصدار والأقسام', ex.meta && ex.co && ex.h3.includes('قائمة الدخل') && ex.h3.includes('ربحية الأصناف') && ex.h3.includes('المراجعة والمطابقة'), ex.h3.join('، '));
const [dl] = await Promise.all([p.waitForEvent('download', { timeout: 20000 }).catch(() => null), p.click('.viewer [data-a="xls"]')]);
ok('تصدير Excel', !!dl, dl ? dl.suggestedFilename() : 'لا تنزيل');
await p.click('.viewer [data-a="close"]');
await p.click('#pf-out-s'); await p.waitForSelector('.viewer .paper');
ok('التقرير المختصر', await p.evaluate(() => !document.querySelector('.viewer .paper').textContent.includes('ربحية الأصناف') && document.querySelector('.viewer .paper').textContent.includes('صافي الربح')));
await p.click('.viewer [data-a="close"]');
// حفظ نسخة واعتماد
const sn = await p.evaluate(() => { const n0 = (S.settings.pfSnaps || []).length; document.querySelector('#pf-snap').click(); return { n0, n1: (S.settings.pfSnaps || []).length }; });
ok('حفظ نسخة شهرية', sn.n1 === sn.n0 + 1, JSON.stringify(sn));

// ٦) الصلاحيات: البائع لا يرى التقرير، والمحاسب بدون صلاحية صافي الربح لا يرى الصافي
const perm = await p.evaluate(async () => {
  const u0 = SESSION.userId, seller = S.users.find(u => u.role === 'seller'), accn = S.users.find(u => u.role === 'accountant');
  SESSION.userId = seller.id; location.hash = '#/profit?x=1'; await new Promise(r => setTimeout(r, 300)); const a = document.querySelector('#view').textContent.includes('لا تملك صلاحية');
  SESSION.userId = accn.id; const keep = accn.xperms; accn.xperms = { ...(accn.xperms || {}), pf_net: false, pf_emp: false }; location.hash = '#/profit?x=2'; await new Promise(r => setTimeout(r, 300));
  const hidden = [...document.querySelectorAll('.pfk')].filter(k => k.textContent.includes('لا تملك صلاحية')).length, empTab = [...document.querySelectorAll('.pf-nav a')].some(x => x.textContent.includes('الموظفون'));
  accn.xperms = keep; SESSION.userId = u0; return { a, hidden, empTab, perms: Object.keys(XPERMS).filter(k => k.startsWith('pf_')).length };
});
ok('الصلاحيات: البائع ممنوع من تقرير الأرباح', perm.a);
ok('الصلاحيات: إخفاء صافي الربح وأرباح الموظفين حسب الصلاحية', perm.hidden >= 3 && !perm.empTab, JSON.stringify(perm));
ok('الصلاحيات الثمانية في مصفوفة الصلاحيات', perm.perms === 8);
ok('لا أخطاء في الـconsole (سطح المكتب)', errs.length === 0, errs.slice(0, 3).join(' | '));
await ctx.close();

// ٧) الجوال
const mctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 });
const m = await login(mctx);
for (const t of ['dash', 'items', 'time', 'recon']) {
  await m.p.evaluate(t => { location.hash = '#/profit?p=y&tab=' + t; }, t); await m.p.waitForTimeout(350);
  const w = await m.p.evaluate(() => document.documentElement.scrollWidth);
  ok('الجوال 390: ' + t + ' بدون تمرير أفقي للصفحة', w <= 392, 'العرض ' + w);
  await m.p.screenshot({ path: path.join(OUT, 'pf-m-' + t + '.png') });
}
ok('لا أخطاء في الـconsole (الجوال)', m.errs.length === 0, m.errs.slice(0, 3).join(' | '));
await b.close(); srv.close();
const failed = results.filter(r => !r.pass);
fs.writeFileSync(path.join(OUT, 'profit-results.json'), JSON.stringify(results, null, 1));
console.log(`\n${results.length - failed.length}/${results.length} نجح`);
process.exit(failed.length ? 1 : 0);
