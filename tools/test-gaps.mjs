// اختبارات سد الفجوات: الإشعارات، الإعدام، القيود المتكررة، عروض الأسعار، تقييم الموردين، الاحتياج،
// الأصول (نقل/بيع/استبعاد/صيانة/جرد)، العقود، نهاية الخدمة، تقييم الأداء، جدول الكميات والمستخلصات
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

// 1) إشعار دائن لعميل يُخصم من بيان مفتوح
const t1 = await p.evaluate(() => {
  const inv = docsOf('inv', d => live(d) && invDue(d) > 50 && !(cust(d.partner) || {}).cash)[0]; if (!inv) return { skip: 1 };
  const c = inv.partner, bal0 = custBalance(c), due0 = invDue(inv), m = { id: uid(), side: 'cust', kind: 'cn', partner: c, date: today(), branch: inv.branch, total: 23, vat: true, reason: 'خصم لاحق', prefer: inv.id };
  memoPost(m); const j = S.journals.find(x => x.id === m.jeId);
  return { bal: r2(bal0 - custBalance(c)), due: r2(due0 - invDue(inv)), net: m.net, vat: m.vat, jl: j.lines.length, no: m.no, alloc: m.allocations[0] && m.allocations[0].id === inv.id, id: m.id };
});
ok('1. إشعار دائن لعميل: يخفض الرصيد والبيان المفتوح ويفصل الضريبة', t1.bal === 23 && t1.due === 23 && t1.net === 20 && t1.vat === 3 && t1.alloc && /^CN-/.test(t1.no), JSON.stringify(t1));

// 2) إلغاء الإشعار بقيد عكسي يرجع الرصيد
const t2 = await p.evaluate(id => { const m = S.memos.find(x => x.id === id), inv = docsOf('inv', d => d.id === m.allocations[0].id)[0], due0 = invDue(inv), bal0 = custBalance(m.partner); memoCancel(m, 'اختبار'); return { st: m.status, due: r2(invDue(inv) - due0), bal: r2(custBalance(m.partner) - bal0), rev: !!S.journals.find(j => j.id === m.jeId).reversedBy }; }, t1.id);
ok('2. إلغاء الإشعار بقيد عكسي يرجّع الرصيد والبيان', t2.st === 'cancelled' && t2.due === 23 && t2.bal === 23 && t2.rev, JSON.stringify(t2));

// 3) إشعار مدين لعميل ثم سند قبض يُخصص عليه
const t3 = await p.evaluate(() => {
  const c = S.customers.find(x => !x.cash && x.active !== false); const m = { id: uid(), side: 'cust', kind: 'dn', partner: c.id, date: today(), branch: defaultBranch(), total: 115, vat: true, reason: 'غرامة تأخير' };
  const b0 = custBalance(c.id); memoPost(m); const b1 = custBalance(c.id);
  // سند قبض يغطي البيانات المفتوحة + الإشعار
  const open = sum(docsOf('inv', d => live(d) && d.partner === c.id), invDue);
  const rv = newDoc('rv'); rv.partyType = 'customer'; rv.partner = c.id; rv.amount = r2(open + 115); rv.method = 'cash'; S.docs.push(rv); postDoc(rv);
  return { up: r2(b1 - b0), paid: memoPaid(m), due: memoDue(m), inAlloc: rv.allocations.some(a => a.id === m.id) };
});
ok('3. إشعار مدين لعميل يزيد الرصيد ويُسدَّد بسند القبض (بند مفتوح)', t3.up === 115 && t3.paid === 115 && t3.due === 0 && t3.inAlloc, JSON.stringify(t3));

// 4) إشعار دائن من مورد يُخصم من فاتورته + إشعار مدين لمورد
const t4 = await p.evaluate(() => {
  const bill = docsOf('bill', d => live(d) && billDue(d) > 100)[0]; if (!bill) return { skip: 1 };
  const s = bill.partner, sb0 = suppBalance(s), bd0 = billDue(bill);
  const m = { id: uid(), side: 'supp', kind: 'cn', partner: s, date: today(), branch: bill.branch, total: 57.5, vat: true, reason: 'خصم كمية', prefer: bill.id }; memoPost(m);
  const m2 = { id: uid(), side: 'supp', kind: 'dn', partner: s, date: today(), branch: bill.branch, total: 10, vat: false, reason: 'مصاريف' }; memoPost(m2);
  return { sb: r2(sb0 - suppBalance(s)), bd: r2(bd0 - billDue(bill)), vat: m.vat, d2: memoDue(m2) };
});
ok('4. إشعار دائن من مورد يخفض فاتورته ورصيده، والمدين يزيده', t4.sb === 47.5 && t4.bd === 57.5 && t4.vat === 7.5 && t4.d2 === 10, JSON.stringify(t4));

// 5) منع إشعار دائن أكبر من الرصيد
const t5 = await p.evaluate(() => { const c = S.customers.find(x => !x.cash); try { memoPost({ id: uid(), side: 'cust', kind: 'cn', partner: c.id, date: today(), total: custBalance(c.id) + 1000, vat: true, reason: 'x' }); return 'posted'; } catch (e) { return e.message; } });
ok('5. منع إشعار دائن أو إعدام يتجاوز رصيد الطرف', /أكبر من رصيد/.test(t5), t5);

// 6) إعدام دين من الشاشة (المالك بدون رقم)
const inv6 = await p.evaluate(() => { const inv = docsOf('inv', d => live(d) && invDue(d) > 20 && !(cust(d.partner) || {}).cash)[0]; return inv ? { c: inv.partner, due: invDue(inv), bal: custBalance(inv.partner), id: inv.id } : null; });
await nav('#/finx?t=wo'); await p.click('#fx-wo'); await p.waitForSelector('.modal-ov [name=partner]');
await p.selectOption('.modal-ov [name=partner]', inv6.c); await p.fill('.modal-ov [name=total]', '20'); await p.fill('.modal-ov [name=reason]', 'تعذّر التحصيل بعد المتابعة');
await p.click('.modal-ov:last-of-type .modal-f .btn.primary'); await p.waitForTimeout(250); await p.click('.modal-ov:last-of-type .modal-f .btn.primary'); await p.waitForTimeout(400);
const t6 = await p.evaluate(c => { const m = S.memos.filter(x => x.kind === 'wo').slice(-1)[0]; const j = m && S.journals.find(x => x.id === m.jeId); return m && { no: m.no, bal: custBalance(c), ap: m.approvedBy, exp: j.lines.find(l => l.dr > 0).acc, accOk: !!acc(L('badDebt')), vat: m.vat }; }, inv6.c);
await p.evaluate(() => document.querySelectorAll('.modal-ov').forEach(o => o.remove()));
ok('6. إعدام دين معدوم: قيد الديون المعدومة بدون ضريبة، يخفض الرصيد، باسم المعتمِد', t6 && /^WO-/.test(t6.no) && Math.abs(inv6.bal - t6.bal - 20) < 0.01 && t6.ap && t6.exp === '73110002' && t6.accOk && t6.vat === 0, JSON.stringify(t6));

// 7) القيود المتكررة: المستحق، الترحيل الذري، عدم التكرار
const t7 = await p.evaluate(() => {
  const st = addDays(today(), -75).slice(0, 8) + '01';
  const t = { id: uid(), no: nextNo('RJ', 3), name: 'إيجار اختبار', freq: 'month', day: 1, start: st, active: true, branch: defaultBranch(), lines: [{ acc: L('rentExp'), dr: 1000, cr: 0 }, { acc: L('bank'), dr: 0, cr: 1000 }], done: [] };
  S.recurJE.push(t); const due = recurDue(t).length, n = recurPostAll(), again = recurDue(t).length;
  let bad = ''; try { recurCheck({ name: 'x', lines: [{ acc: L('rentExp'), dr: 5 }, { acc: L('bank'), cr: 4 }] }); } catch (e) { bad = e.message; }
  return { due, n, again, posted: t.done.length, unb: /غير متوازن/.test(bad) };
});
ok('7. القيود المتكررة: يحسب الأشهر المستحقة ويرحّلها مرة واحدة ويرفض غير المتوازن', t7.due >= 2 && t7.n === t7.due && t7.again === 0 && t7.posted === t7.due && t7.unb, JSON.stringify(t7));
await nav('#/finx?t=rec');
const t7b = await p.evaluate(() => ({ rows: document.querySelectorAll('#rj-t tbody tr').length, tabs: document.querySelectorAll('.tabs .tab').length }));
ok('7ب. شاشة القيود المتكررة تعرض القوالب', t7b.rows >= 1 && t7b.tabs === 3, JSON.stringify(t7b));

// 8) طلب عرض سعر ← مقارنة ← ترسية ← أوامر شراء مسودة
const t8 = await p.evaluate(() => {
  const its = S.items.filter(i => i.active !== false && isStock(i)).slice(0, 3), [s1, s2] = S.suppliers;
  const r = { id: uid(), no: nextNo('RFQ', 4), date: today(), branch: defaultBranch(), title: 'اختبار', status: 'open', lines: its.map(i => ({ itemId: i.id, qty: 10 })), quotes: [{ sid: s1.id, prices: { 0: 50, 1: 30, 2: 20 }, received: true, lead: 5 }, { sid: s2.id, prices: { 0: 45, 1: 35, 2: 20 }, received: true, lead: 3 }] };
  S.rfqs.push(r); const best = rfqBest(r).map(x => x.sid === s1.id ? 1 : 2);
  const po0 = docsOf('po').length; const pos = rfqAward(r, rfqBest(r).map(x => x.sid));
  return { best: best.join(''), pos: pos.length, draft: pos.every(d => d.status === 'draft'), p1: pos.find(d => d.partner === s2.id).lines.map(l => l.price).join(','), st: r.status, n: docsOf('po').length - po0, id: r.id };
});
ok('8. مقارنة عروض الموردين: الأرخص لكل صنف (والأسرع عند التساوي) وترسية بأوامر شراء مسودة', t8.best === '212' && t8.pos === 2 && t8.draft && t8.p1 === '45,20' && t8.st === 'awarded' && t8.n === 2, JSON.stringify(t8));
await nav('#/rfq/' + t8.id);
const t8b = await p.evaluate(() => ({ best: document.querySelectorAll('.rfq-best').length, po: document.querySelectorAll('a[href^="#/doc/po/"]').length, title: document.querySelector('#page-title').textContent }));
ok('8ب. صفحة الطلب تعرض المقارنة والأوامر الناتجة', t8b.best === 3 && t8b.po >= 2, JSON.stringify(t8b));

// 9) واجهة إنشاء طلب عرض سعر
await nav('#/procx?t=rfq'); await p.click('#rfq-new'); await p.waitForSelector('.modal-ov .rq-c');
const code9 = await p.evaluate(() => S.items.find(i => i.active !== false).code);
await p.fill('.modal-ov .rq-c', code9); await p.dispatchEvent('.modal-ov .rq-c', 'change'); await p.fill('.modal-ov .rq-q', '7');
await p.check('#rq-s input >> nth=0'); await p.check('#rq-s input >> nth=1');
await p.click('.modal-ov:last-of-type .modal-f .btn.primary'); await p.waitForTimeout(400);
const t9 = await p.evaluate(() => { const r = S.rfqs.slice(-1)[0]; return { h: location.hash, n: r.lines.length, q: r.quotes.length, inputs: document.querySelectorAll('.rfq-p').length }; });
ok('9. إنشاء طلب عرض سعر من الواجهة وفتح جدول إدخال الأسعار', t9.h.startsWith('#/rfq/') && t9.n === 1 && t9.q === 2 && t9.inputs === 2, JSON.stringify(t9));

// 10) تقييم الموردين
const t10 = await p.evaluate(() => { const s = S.suppliers[0]; (s.evals = s.evals || []).push({ date: today(), quality: 5, service: 4, delivery: 3, by: 'x' }); const e = suppEval(s.id); return { man: e.manual, score: e.score, grade: e.grade }; });
await nav('#/procx?t=eval');
const t10b = await p.evaluate(() => document.querySelectorAll('#ev-t tbody tr').length);
ok('10. تقييم الموردين: درجة من البيانات الفعلية + التقييم اليدوي', t10.man === 4 && t10.score != null && t10.grade && t10b >= 1, JSON.stringify(t10) + ' rows ' + t10b);

// 11) طلب احتياج ← اعتماد ← تحويل مسودة
const t11 = await p.evaluate(() => {
  if (S.branches.length < 2) S.branches.push({ id: uid(), name: 'مستودع اختبار', active: true });
  const [b1, b2] = S.branches; const it = S.items.find(i => isStock(i) && !isRollItem(i) && i.active !== false);
  const r = { id: uid(), no: nextNo('SRQ', 4), date: today(), fromBranch: b1.id, toBranch: b2.id, branch: b1.id, lines: [{ itemId: it.id, qty: 2 }], status: 'pending', by: 'x' };
  S.stockReqs.push(r); const d = sreqApprove(r);
  return { st: r.status, ty: d.type, from: d.branch === b2.id, to: d.toBranch === b1.id, draft: d.status === 'draft', ss: sreqStatus(r) };
});
ok('11. طلب الاحتياج المعتمد ينشئ تحويلاً مسودة من المستودع للفرع الطالب', t11.st === 'approved' && t11.ty === 'trf' && t11.from && t11.to && t11.draft && t11.ss === 'approved', JSON.stringify(t11));
await nav('#/procx?t=req');
ok('11ب. شاشة طلبات الاحتياج', await p.evaluate(() => document.querySelectorAll('#sr-t tbody tr').length >= 1));

// 12) الأصول: نقل، صيانة بتكلفة، بيع بربح، استبعاد
const t12 = await p.evaluate(() => {
  const mk = (name, cost) => { const a = { id: uid(), no: nextNo('AS', 3), name, acc: L('fixedAsset'), date: addDays(today(), -400), cost, salvage: 0, life: 60, branch: S.branches[0].id, payAcc: L('bank'), depr: [] }; S.assets.push(a); postAssetPurchase(a); return a; };
  const a = mk('سيارة اختبار', 60000), a2 = mk('جهاز اختبار', 3000);
  (a.depr = a.depr || []).push({ month: monthOf(addDays(today(), -60)), amount: 12000 });
  postJE({ date: today(), memo: 'اهلاك اختبار', lines: [{ acc: L('depExp'), dr: 12000 }, { acc: L('accumDep'), cr: 12000 }] });
  const b2 = S.branches[1].id; assetTransfer(a, b2);
  const tb2 = accBalance(a.acc, { branch: b2 });
  assetMaint(a, { desc: 'تغيير زيت', cost: 115, vat: true, payAcc: branchCash(a.branch), next: addDays(today(), 10) });
  const e = assetSell(a, { price: 57500, vat: true, buyer: 'مشتري' });
  const r = assetRetire(a2, { reason: 'تلف غير قابل للإصلاح' });
  const sold = accBalance(a.acc, { branch: b2 });
  return { tb2, gain: e.gain, net: e.net, st: a.status, st2: a2.status, sold, loss: r.bv, maint: assetMaintCost(a), ev: assetEvents(a).length };
});
ok('12. الأصول: نقل بين الفروع، صيانة، بيع بربح (الصافي − الدفترية)، استبعاد بخسارة', t12.tb2 === 60000 && t12.net === 50000 && t12.gain === 2000 && t12.st === 'sold' && t12.st2 === 'disposed' && t12.sold === 0 && t12.loss === 3000 && t12.maint === 115 && t12.ev === 3, JSON.stringify(t12));
for (const t of ['reg', 'maint', 'count', 'log']) await nav('#/assetx?t=' + t);
const t12b = await p.evaluate(() => document.querySelectorAll('.card table tbody tr').length);
ok('12ب. شاشات الأصول (السجل، الصيانة، الجرد، الحركات)', t12b >= 2, 'rows ' + t12b);

// 13) جرد الأصول من الواجهة
await nav('#/assetx?t=count');
const t13pre = await p.evaluate(() => { const a = { id: uid(), no: nextNo('AS', 3), name: 'طاولة اختبار', acc: L('fixedAsset'), date: today(), cost: 500, salvage: 0, life: 60, branch: document.querySelector('#ac-b').value, depr: [] }; S.assets.push(a); return a.id; });
await p.click('#ac-new'); await p.waitForSelector('#ac-l');
await p.selectOption(`#ac-l tr[data-id="${t13pre}"] .ac-s`, 'missing');
await p.click('.modal-ov:last-of-type .modal-f .btn.primary'); await p.waitForTimeout(300);
const t13 = await p.evaluate(id => { const e = S.assetEvents.filter(x => x.kind === 'count').slice(-1)[0]; return e && { miss: e.items.find(x => x.assetId === id).st, st: S.assets.find(a => a.id === id).status || 'active' }; }, t13pre);
ok('13. جرد الأصول: المفقود يُسجل للمراجعة بدون استبعاد تلقائي', t13 && t13.miss === 'missing' && t13.st === 'active', JSON.stringify(t13));

// 14) مكافأة نهاية الخدمة وفق النظام
const t14 = await p.evaluate(() => { const e = { hireDate: '2020-01-01' }; const end = '2023-01-01', w = 6000; const a = eosCalc(e, { endDate: end, reason: 'resign', wage: w }), b2 = eosCalc(e, { endDate: end, reason: 'end', wage: w }), c = eosCalc({ hireDate: '2014-01-01' }, { endDate: '2026-01-01', reason: 'end', wage: w }), d = eosCalc({ hireDate: '2025-01-01' }, { endDate: '2026-06-01', reason: 'resign', wage: w }), f = eosCalc(e, { endDate: end, reason: 'art80', wage: w }); return { a: a.amount, b: b2.amount, c: c.amount, d: d.amount, f: f.amount, y: a.years }; });
ok('14. حساب المكافأة: استقالة 3 سنوات = الثلث، إنهاء = كاملة، 12 سنة، استقالة قبل سنتين = 0، المادة 80 = 0', Math.abs(t14.b - 9000) < 20 && Math.abs(t14.a - t14.b / 3) < 1 && Math.abs(t14.c / (15000 + 6000 * 7) - 1) < 0.005 && t14.d === 0 && t14.f === 0, JSON.stringify(t14));

// 15) ترحيل تصفية نهاية خدمة ثم إلغاؤها
const t15 = await p.evaluate(() => {
  const e = S.employees.find(x => x.active !== false); e.hireDate = '2019-01-01'; e.salary = 4000; e.housing = 1000; e.transport = 0; e.otherAllow = 0;
  const l = { id: uid(), empId: e.id, kind: 'سلفة', amount: 1200, installments: 4, startMonth: monthOf(today()), method: 'cash', date: today() }; addLoan(l);
  const c = eosCalc(e, { reason: 'end' });
  const x = { id: uid(), empId: e.id, branch: e.branch, endDate: today(), reason: 'end', wage: 5000, eos: c.amount, calcEos: c.amount, leaveDays: 10, leaveAmt: r2(10 * 5000 / 30), unpaidAmt: 0, otherAdd: 0, loanDed: empLoanRemain(e), otherDed: 0, useProv: true, approvedBy: 'المالك' };
  eosPost(x); const j = S.journals.find(y => y.id === x.jeId), d = r2(sum(j.lines, 'dr')), cr = r2(sum(j.lines, 'cr'));
  const r = { net: x.net, exp: r2(x.eos + x.leaveAmt - x.loanDed), ld: x.loanDed, act: e.active, d, cr, loanLeft: empLoanRemain(e), sal: j.lines.find(y => y.acc === L('salaries')).cr };
  eosCancel(x, 'اختبار'); r.back = e.active !== false; r.loanBack = empLoanRemain(e); return r;
});
ok('15. تصفية نهاية الخدمة: القيد متوازن، تخصم السلف، تنهي الخدمة، والإلغاء يرجّع كل شيء', Math.abs(t15.net - t15.exp) < 0.02 && t15.act === false && t15.d === t15.cr && t15.loanLeft === 0 && t15.sal === t15.net && t15.back && t15.loanBack === t15.ld && t15.ld >= 1200, JSON.stringify(t15));

// 16) العقود والتقييم من الواجهة
await nav('#/hrx?t=contracts');
const t16a = await p.evaluate(() => document.querySelectorAll('#hc-t tbody tr').length);
await p.click('#hc-t tbody tr'); await p.waitForTimeout(250); await p.click('.modal-ov:last-of-type .modal-f .btn.primary'); await p.waitForSelector('.modal-ov [name=months]');
await p.click('.modal-ov:last-of-type .modal-f .btn.primary'); await p.waitForTimeout(300);
const t16 = await p.evaluate(() => { const c = S.empContracts.slice(-1)[0]; const e = emp(c.empId); return { n: S.empContracts.length, end: c.end, ce: e.contractEnd === c.end, type: c.type }; });
ok('16. تسجيل عقد موظف وتحديث تاريخ نهاية العقد في ملفه', t16a >= 1 && t16.n === 1 && t16.end && t16.ce, JSON.stringify(t16));
await nav('#/hrx?t=apr'); await p.click('#ap-new'); await p.waitForSelector('#ap-s');
const nCrit = await p.evaluate(() => document.querySelectorAll('#ap-s tbody tr').length);
for (let i = 0; i < nCrit; i++) await p.check(`#ap-s input[name=s${i}][value="${i % 2 ? 4 : 5}"]`);
await p.click('.modal-ov:last-of-type .modal-f .btn.primary'); await p.waitForTimeout(300);
const t16b = await p.evaluate(() => { const a = S.appraisals.slice(-1)[0]; return a && { st: a.status, pct: aprPct(a), g: aprGrade(aprPct(a)) }; });
ok('16ب. تقييم الأداء: كل المعايير ← نسبة وتقدير معتمد', t16b && t16b.st === 'final' && t16b.pct >= 85 && t16b.pct <= 100, JSON.stringify(t16b));

// 17) جدول الكميات والمستخلصات
const t17 = await p.evaluate(() => {
  const c = S.customers.find(x => !x.cash); const p = { id: uid(), no: nextNo('PJ', 3), name: 'فندق اختبار', customerId: c.id, contractValue: 100000, status: 'جاري', branch: defaultBranch(), tasks: [], retPct: 10, advanceRecv: 10000,
    boq: [{ id: 'b1', code: '1', desc: 'موكيت غرف', unit: 'م²', qty: 1000, price: 80 }, { id: 'b2', code: '2', desc: 'تركيب', unit: 'م²', qty: 1000, price: 20 }] };
  S.projects.push(p);
  postJE({ date: today(), memo: 'دفعة مقدمة اختبار', lines: [{ acc: L('bank'), dr: 10000 }, { acc: L('deposits'), cr: 10000, party: c.id }] });
  const ar0 = custBalance(c.id), f0 = projectFin(p);
  const c1 = progCalc(p, { b1: 300, b2: 200 }, { retPct: 10, advance: 3000 });
  const b1 = { id: uid(), projectId: p.id, kind: 'bill', seq: 1, date: today(), branch: p.branch, retPct: 10, lines: c1.lines.map(l => ({ boqId: l.boqId, prev: l.prev, cum: l.cum, cur: l.cur, price: l.price, amt: l.amt })), gross: c1.gross, vat: c1.vat, retention: c1.retention, advance: c1.advance, due: c1.due, cumAmt: c1.cumAmt, pct: c1.pct };
  progPost(p, b1);
  const c2 = progCalc(p, { b1: 500, b2: 500 }, { retPct: 10 });
  const b2 = { id: uid(), projectId: p.id, kind: 'bill', seq: 2, date: today(), branch: p.branch, retPct: 10, lines: c2.lines.map(l => ({ boqId: l.boqId, prev: l.prev, cum: l.cum, cur: l.cur, price: l.price, amt: l.amt })), gross: c2.gross, vat: c2.vat, retention: c2.retention, advance: 0, due: c2.due, cumAmt: c2.cumAmt, pct: c2.pct };
  progPost(p, b2);
  const rel = { id: uid(), projectId: p.id, kind: 'release', date: today(), retention: projRetention(p), branch: p.branch }; const retBefore = projRetention(p); progPost(p, rel);
  const f1 = projectFin(p);
  let canc = ''; try { progCancel(b1, 'x'); } catch (e) { canc = e.message; }
  return { g1: c1.gross, due1: c1.due, g2: c2.gross, pct2: c2.pct, ret: retBefore, retAfter: projRetention(p), ar: r2(custBalance(c.id) - ar0), inv: r2(f1.invoiced - f0.invoiced), pg: f1.progGross, canc: /اللاحقة/.test(canc), id: p.id };
});
// المستخلص 1: 300×80 + 200×20 = 28000؛ الضريبة 4200؛ المحتجز 2800؛ المقدمة 3000 ⇒ المستحق 26400
// المستخلص 2: (500−300)×80 + (500−200)×20 = 22000؛ المحتجز 2200 ⇒ المستحق 22000+3300−2200 = 23100
ok('17. المستخلصات: قيمة الفترة = التراكمي − السابق، المحتجز، استرداد المقدمة، الضريبة، صرف المحتجزات', t17.g1 === 28000 && t17.due1 === 26400 && t17.g2 === 22000 && t17.pct2 === 50 && t17.ret === 5000 && t17.retAfter === 0 && Math.abs(t17.ar - (26400 + 23100 + 5000)) < 0.01 && t17.inv === 57500 && t17.pg === 50000 && t17.canc, JSON.stringify(t17));
await nav('#/projx/' + t17.id);
const t17b = await p.evaluate(() => ({ boq: document.querySelectorAll('.card table')[0].querySelectorAll('tbody tr').length, bills: document.querySelectorAll('#pb-t tbody tr').length }));
ok('17ب. صفحة المشروع تعرض جدول الكميات والمستخلصات', t17b.boq === 2 && t17b.bills === 3, JSON.stringify(t17b));

// 18) مستخلص من الواجهة
await p.evaluate(() => { const p = S.projects.slice(-1)[0]; S.progBills.filter(b => b.projectId === p.id).forEach(b => b.status = 'void'); });
await nav('#/projx/' + t17.id); await p.click('#pb-new'); await p.waitForSelector('#pbl');
await p.fill('#pbl tbody tr:nth-child(1) .pb-c', '100'); await p.dispatchEvent('#pbl tbody tr:nth-child(1) .pb-c', 'input');
const due18 = await p.evaluate(() => document.querySelector('#pb-k').textContent);
await p.click('.modal-ov:last-of-type .modal-f .btn.primary'); await p.waitForTimeout(250); await p.click('.modal-ov:last-of-type .modal-f .btn.primary'); await p.waitForTimeout(400);
const t18 = await p.evaluate(() => { const b = S.progBills.slice(-1)[0]; return { g: b.gross, st: b.status, seq: b.seq }; });
ok('18. إصدار مستخلص من الواجهة', t18.g === 8000 && t18.st === 'posted' && /8,000|8٬000|8000/.test(due18), JSON.stringify(t18));

// 19) توازن الدفاتر بعد كل العمليات
ok('19. ميزان المراجعة متوازن بعد كل العمليات', await balanced());

// 20) التقارير الجديدة تعمل
const t20 = await p.evaluate(() => { const ids = ['fx-memos', 'fx-baddebt', 'fx-recur', 'p-supp-eval', 'p-rfq', 'i-sreq', 'as-register', 'as-disposals', 'as-maint', 'h-contracts-all', 'h-eos-settled', 'h-appraisals', 'pr-progress', 'pr-bills']; const bad = []; for (const id of ids) { const r = REPORTS.find(x => x.id === id); if (!r) { bad.push(id + ':missing'); continue; } try { const o = r.run({ from: '2000-01-01', to: today(), b: '' }); if (!o || !Array.isArray(o.rows)) bad.push(id); } catch (e) { bad.push(id + ':' + e.message); } } return bad; });
ok('20. التقارير الجديدة (14 تقرير) تعمل', !t20.length, t20.join(' | '));

// 21) روابط الأنظمة
await nav('#/sys/purchases');
const t21 = await p.evaluate(() => ['#/procx?t=rfq', '#/procx?t=eval'].every(h => document.querySelector(`a[href="${h}"]`)));
await nav('#/sys/hr'); const t21b = await p.evaluate(() => !!document.querySelector('a[href="#/hrx?t=eos"]'));
await nav('#/sys/assets'); const t21c = await p.evaluate(() => !!document.querySelector('a[href="#/assetx"]'));
ok('21. الشاشات الجديدة مربوطة في صفحات الأنظمة', t21 && t21b && t21c, [t21, t21b, t21c].join());

// 22) الجوال: لا تمرير أفقي
const mob = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 });
const M = await login(mob);
const over = [];
for (const h of ['#/finx?t=memo', '#/finx?t=rec', '#/procx?t=rfq', '#/procx?t=eval', '#/assetx', '#/hrx?t=contracts', '#/hrx?t=eos', '#/projx']) { await M.p.evaluate(h => { location.hash = h; }, h); await M.p.waitForTimeout(300); const w = await M.p.evaluate(() => document.documentElement.scrollWidth - innerWidth); if (w > 2) over.push(h + ':' + w); }
await M.p.evaluate(() => { location.hash = '#/finx?t=memo'; }); await M.p.waitForTimeout(300); await M.p.screenshot({ path: path.join(OUT, 'gaps-mobile-memo.png') });
ok('22. الجوال: الشاشات الجديدة بدون تمرير أفقي', !over.length, over.join(' '));

// 23) البائع لا يرى التسويات المالية ولا تصفيات الرواتب
const sctx = await b.newContext({ viewport: { width: 1366, height: 900 } });
const S2 = await login(sctx, 0);
const sellerIdx = await S2.p.evaluate(() => S.users.findIndex(u => u.role === 'seller'));
await sctx.close();
const sctx2 = await b.newContext({ viewport: { width: 1366, height: 900 } });
const S3 = await login(sctx2, sellerIdx);
await S3.p.evaluate(() => { location.hash = '#/finx'; }); await S3.p.waitForTimeout(300);
const t23 = await S3.p.evaluate(() => ({ denied: /صلاحية/.test(document.querySelector('#view').textContent), role: me().role }));
await S3.p.evaluate(() => { location.hash = '#/hrx?t=eos'; }); await S3.p.waitForTimeout(300);
const t23b = await S3.p.evaluate(() => /صلاحية/.test(document.querySelector('#view').textContent));
ok('23. البائع ممنوع من التسويات المالية والتصفيات', t23.role === 'seller' && t23.denied && t23b, JSON.stringify(t23));

// لقطات
await nav('#/rfq/' + t8.id); await p.screenshot({ path: path.join(OUT, 'gaps-rfq.png') });
await nav('#/projx/' + t17.id); await p.screenshot({ path: path.join(OUT, 'gaps-projx.png') });
await nav('#/finx?t=memo'); await p.screenshot({ path: path.join(OUT, 'gaps-memo.png') });

const realErrs = errs.concat(M.errs).filter(e => !/صلاحية/.test(e));
ok('24. لا أخطاء JavaScript', !realErrs.length, realErrs.slice(0, 5).join(' | '));
await b.close(); srv.close();
const fail = results.filter(r => !r.pass).length;
console.log(`\n${results.length - fail}/${results.length} نجح`);
process.exit(fail ? 1 : 0);
