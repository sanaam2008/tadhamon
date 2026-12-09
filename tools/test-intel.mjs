// اختبارات منظومة الذكاء المالي والإداري: المعادلات، المطابقة مع الأستاذ، المخزون مقابل الحركات،
// القص والهدر، الرقابة، الموظفين، التنبؤ، الإنذار، التوصيات، المساعد، الصلاحيات، التقارير، الجوال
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
const nav = async h => { await p.evaluate(h => { location.hash = h; }, h); await p.waitForTimeout(400); };

// ١) سيناريو: فاتورة مورد برول + مبيعات من الرول + مصروف
const sc = await p.evaluate(() => {
  const P = d => { d.id = uid(); d.status = 'draft'; S.docs.push(d); postDoc(d); return d; };
  const t = today(), br = S.branches[0].id, cs = S.customers.filter(c => !/نقدي/.test(c.name)).slice(0, 2), sp = S.suppliers[0], it = S.items.find(i => i.code === '1002');
  const sel = S.users.find(u => u.role === 'seller'), own = S.users.find(u => u.role === 'owner');
  P({ type: 'bill', date: t, branch: br, partner: sp.id, dueDate: addDays(t, 10), lines: [{ itemId: it.id, qty: 30, price: 40, rolls: '30' }] });
  const a = P({ type: 'inv', date: t, branch: br, partner: cs[0].id, seller: sel.id, method: 'credit', lines: autoRolls([{ itemId: it.id, qty: 4, price: 115 }], br) });
  P({ type: 'inv', date: t, branch: br, partner: cs[1].id, seller: own.id, method: 'cash', paid: 1e9, lines: autoRolls([{ itemId: it.id, qty: 2, price: 230 }], br) });
  commit(); return { rid: a.lines[0].rollId, it: it.id, br, sel: sel.id };
});
ok('سيناريو الاختبار رُحّل', !!sc.rid);

// ٢) نقطة التعادل: المعادلة متسقة
const be = await p.evaluate(() => { const F = { from: today().slice(0, 4) + '-01-01', to: today(), b: '' }, B = ixBreakEven(F), P = pfRun(F).P; return { B, okNet: Math.abs(B.net - P.net) < 0.01, okCm: Math.abs(B.cm - (B.net - B.varCost)) < 0.02, okBe: B.be == null || Math.abs(B.be * B.cmr / 100 - B.fixed) < Math.max(1, B.fixed * 0.001) }; });
ok('نقطة التعادل: صافي المبيعات = تقرير الربح، هامش المساهمة والتعادل صحيحان', be.okNet && be.okCm && be.okBe, JSON.stringify({ net: be.B.net, cm: be.B.cm, be: be.B.be, fixed: be.B.fixed }));

// ٣) رأس المال العامل يطابق الأستاذ
const wc = await p.evaluate(() => { const t = today(), W = ixWorkingCap(t, ''); const ca = r2(sum(S.accounts.filter(a => !a.group && a.code.startsWith('11')), a => accBalance(a.code, { to: t }))); const cl = r2(-sum(S.accounts.filter(a => !a.group && a.code.startsWith('21')), a => accBalance(a.code, { to: t }))); return { W, ok: Math.abs(W.ca - ca) < 0.01 && Math.abs(W.cl - cl) < 0.01 && Math.abs(W.wc - (ca - cl)) < 0.02 && (W.cur == null || Math.abs(W.cur - r2(ca / cl)) < 0.01) && Math.abs(W.inv - invBalance({ to: t })) < 0.01 }; });
ok('رأس المال العامل ونسبة التداول تطابق أرصدة الأستاذ', wc.ok, JSON.stringify({ ca: wc.W.ca, cl: wc.W.cl, cur: wc.W.cur, ccc: wc.W.ccc }));

// ٤) ربحية الرول: المباع = صادر الحركات، والمتبقي = rollRemaining، والإيراد = سطور الفواتير
const rl = await p.evaluate(rid => { const F = { from: today(), to: today() }, r = ixRolls(F).find(x => x.id === rid), ms = S.moves.filter(m => m.rollId === rid && ['inv', 'dn'].includes(m.refType) && m.date >= F.from && m.date <= F.to); return { r, sold: r3(-sum(ms, 'qty')), rem: rollRemaining(rid) }; }, sc.rid);
ok('ربحية الرول: المباع والمتبقي يطابقان الحركات', rl.r && Math.abs(rl.r.sold - rl.sold) < 0.001 && Math.abs(rl.r.rem - rl.rem) < 0.001 && rl.r.rev > 0, JSON.stringify({ msold: rl.sold, mrem: rl.rem,  sold: rl.r && rl.r.sold, rem: rl.r && rl.r.rem, rev: rl.r && rl.r.rev, profit: rl.r && rl.r.profit }));

// ٥) تسجيل القص والهدر: يخصم الرول + قيد تالف + ميزان متوازن + منع الهدر أكبر من المتبقي
const cut = await p.evaluate(({ rid }) => {
  const before = rollRemaining(rid), dmg0 = accBalance(L('invDamage'), {}), inv0 = invBalance({}), it = item(roll(rid).itemId);
  const e = S.employees[0]; const d = ixRecordCut({ rollId: rid, before, cutQty: 3, waste: 0.5, by: e.id, srcNo: 'INV-TEST' });
  const after = rollRemaining(rid), dmg1 = accBalance(L('invDamage'), {}), inv1 = invBalance({});
  let big = ''; try { ixRecordCut({ rollId: rid, waste: after + 5, by: e.id }); } catch (x) { big = x.message; }
  const tb = trialBalance({}), dr = r2(sum(tb, 'dr')), cr = r2(sum(tb, 'cr'));
  const W = ixWaste({ from: today(), to: today() });
  return { d: { no: d.no, status: d.status, reason: d.reason }, before, after, dLoss: r2(dmg1 - dmg0), dInv: r2(inv0 - inv1), cost: r2(0.5 * num(it.cost)), big, bal: Math.abs(dr - cr) < 0.01, w: W.rows.find(r => r.id === d.id) };
}, sc);
ok('القص: الهدر يُخصم من الرول ويُرحّل تسوية «تالف»', cut.d.status === 'posted' && cut.d.reason === 'تالف' && Math.abs(cut.before - cut.after - 0.5) < 0.001, JSON.stringify(cut.d) + ' ' + cut.before + '→' + cut.after);
ok('القص: قيد خسائر التلف = نقص المخزون = الهدر × التكلفة والميزان متوازن', Math.abs(cut.dLoss - cut.cost) < 0.02 && Math.abs(cut.dInv - cut.cost) < 0.02 && cut.bal, cut.dLoss + ' / ' + cut.dInv + ' / ' + cut.cost);
ok('القص: منع هدر أكبر من المتبقي + نسبة الهدر محسوبة', /أكبر من المتبقي/.test(cut.big) && cut.w && Math.abs(cut.w.p - Math.round(0.5 / 3.5 * 10000) / 100) < 0.01, cut.big + ' p=' + (cut.w && cut.w.p));

// ٦) الذكاء المخزني: الرصيد = الحركات، المتاح = الرصيد − المحجوز، معادلات نقطة الطلب وEOQ
const iv = await p.evaluate(itId => {
  const rows = ixInventory({}), r = rows.find(x => x.id === itId), mq = r3(sum(S.moves.filter(m => m.itemId === itId), 'qty'));
  const bad = rows.filter(x => Math.abs(x.avail - r3(x.q - x.rv)) > 0.001 || Math.abs(x.rop - r3(x.daily * x.lt + x.ss)) > 0.0005 * x.lt + 0.002 || (x.eoq > 0 && Math.abs(x.eoq - r3(Math.sqrt(2 * x.daily * 365 * ixNum('orderCost', 100) / (x.cost * ixNum('holdPct', 25) / 100)))) > Math.max(0.01, x.eoq * 0.005)));
  return { r: r && { q: r.q, daily: r.daily, rop: r.rop, eoq: r.eoq, cover: r.cover, cls: r.cls }, mq, n: rows.length, bad: bad.slice(0, 3).map(x => x.code) };
}, sc.it);
ok('المخزون: رصيد الصنف = مجموع الحركات', iv.r && Math.abs(iv.r.q - iv.mq) < 0.001, JSON.stringify(iv.r) + ' moves=' + iv.mq);
ok('المخزون: المتاح ونقطة الطلب وEOQ متسقة لكل الأصناف (' + iv.n + ')', !iv.bad.length, iv.bad.join(','));

// ٧) الرقابة: خصم مرتفع + بيع تحت التكلفة + إلغاء → وقائع، والحالة تُحفظ
const ct = await p.evaluate(({ br }) => {
  const P = d => { d.id = uid(); d.status = 'draft'; S.docs.push(d); postDoc(d); return d; };
  const it = S.items.find(i => isStock(i) && !isRollItem(i) && num(i.cost) > 5 && (stockMap(br)[i.id] || 0) >= 2), c = S.customers.find(x => !/نقدي/.test(x.name));
  const d = P({ type: 'inv', date: today(), branch: br, partner: c.id, method: 'cash', paid: 1e9, lines: [{ itemId: it.id, qty: 1, price: r2(num(it.cost) * 0.5), disc: 0 }] });
  const rs = ixControls({ from: today(), to: today() }), below = rs.find(r => r.key.startsWith('below:' + d.id));
  ixSetCase(below.key, 'review', 'تمت مراجعته مع البائع');
  const again = ixControls({ from: today(), to: today() }).find(r => r.key === below.key);
  return { n: rs.length, below: !!below, neutral: rs.every(r => !/احتيال|سرقة|اختلاس|متهم/.test(r.rule + r.detail + r.action)), st: again.status, note: again.note };
}, sc);
ok('الرقابة: البيع تحت التكلفة يظهر كواقعة', ct.below, 'وقائع=' + ct.n);
ok('الرقابة: صياغة محايدة بلا اتهام + حفظ حالة المراجعة', ct.neutral && ct.st === 'review' && /مراجعته/.test(ct.note));

// ٨) الموظفون: صافي المبيعات = تقرير المبيعات، والدرجة 0–100
const em = await p.evaluate(() => { const F = { from: today(), to: today() }, rs = ixEmployees(F); ixEmpScore(rs); const tot = r2(sum(saleLines(F), 'net')); return { n: rs.length, net: r2(sum(rs, 'net')), tot, sc: rs.every(r => r.score >= 0 && r.score <= 100.01), rank: rs.map(r => r.rank).join(',') }; });
ok('الموظفون: مجموع صافي المبيعات = سطور المبيعات (بدون ازدواج)', Math.abs(em.net - em.tot) < 0.05 && em.n >= 1, em.net + ' = ' + em.tot);
ok('الموظفون: الدرجة بين 0 و100 والترتيب متسلسل', em.sc && /^1(,\d+)*$/.test(em.rank), em.rank);

// ٩) التنبؤ: بيانات غير كافية تُعرض بوضوح، وعند توفر سلسلة يحسب التوقع والخطأ
const fc = await p.evaluate(() => {
  const real = ixForecast('sales', 3);
  const ser = Array.from({ length: 8 }, (_, i) => ({ m: '2025-' + String(i + 1).padStart(2, '0'), v: 1000 + i * 100 }));
  const M = ixModel(ser), M2 = ixModel(ser.slice(0, 2)), M3 = ixModel(ser.slice(0, 4));
  return { real: { ok: real.ok, why: real.why || '' }, trend: M.method, next: M.f(1), mape: M.mape, few: M2.ok, fewWhy: M2.why, ma: M3.method, maNext: M3.f(1) };
});
ok('التنبؤ: أقل من 3 أشهر = «البيانات غير كافية»', !fc.few && /غير كافية/.test(fc.fewWhy), fc.fewWhy);
ok('التنبؤ: اتجاه خطي يتوقع 1800 لسلسلة +100 شهرياً وبخطأ صفر', fc.trend === 'trend' && Math.abs(fc.next - 1800) < 0.01 && fc.mape === 0, fc.next + ' mape=' + fc.mape);
ok('التنبؤ: 3–5 أشهر = متوسط متحرك لآخر 3', fc.ma === 'ma' && Math.abs(fc.maNext - 1200) < 0.01, String(fc.maNext));
ok('التنبؤ الفعلي للنظام لا يخترع أرقاماً عند قلة التاريخ', fc.real.ok || /غير كافية/.test(fc.real.why), fc.real.why);

// ١٠) الإنذار والتوصيات والمساعد
const wr = await p.evaluate(() => { const W = ixWarnings(), R0 = ixRecommend(), A = ['كم صافي الربح هذا الشهر؟', 'أكثر 5 أصناف مبيعاً', 'مين أفضل بائع؟', 'المخزون الراكد', 'العملاء المتأخرين', 'توقع المبيعات', 'وش لون السماء'].map(q => ixAsk(q).html);
  const per = ixParsePeriod('الشهر الماضي'), p90 = ixParsePeriod('آخر ٣٠ يوم');
  return { wOk: W.ok ? W.rows.every(r => r.lvl >= 1 && r.lvl <= 4 && r.why && r.act) : /غير كافية/.test(W.why), rN: R0.length, rOk: R0.every(r => r.problem && r.evidence && r.action && r.owner && r.status), a: A.map(h => h.length), unk: /ما فهمت/.test(A[6]), profit: /صافي الربح/.test(A[0]) && /الفترة/.test(A[0]), per: per.t, p30: p90.from === addDays(today(), -29) };
});
ok('الإنذار المبكر: كل تنبيه له درجة وسبب وإجراء (أو «غير كافية»)', wr.wOk);
ok('التوصيات: مشكلة + دليل + إجراء + مسؤول + حالة', wr.rOk, 'عدد=' + wr.rN);
ok('المساعد: يجيب بالفترة والطريقة ويقترح عند عدم الفهم', wr.profit && wr.unk && wr.a.every(n => n > 20), wr.a.join(','));
ok('المساعد: استخراج الفترات (الشهر الماضي، آخر ٣٠ يوم بالأرقام العربية)', wr.per === 'الشهر الماضي' && wr.p30);

// ١١) اعتماد التوصية لصاحب الصلاحية فقط، ولا ينشئ مستندات تلقائياً
const ap = await p.evaluate(() => { const R0 = ixRecommend(); if (!R0.length) return { skip: 1 }; const n0 = S.docs.length; ixSetRec(R0[0].key, 'approved'); return { st: ixRecommend().find(r => r.key === R0[0].key).status, docs: S.docs.length - n0 }; });
ok('اعتماد التوصية يغير حالتها فقط ولا ينشئ مستندات', ap.skip || (ap.st === 'approved' && ap.docs === 0), JSON.stringify(ap));

// ١٢) تقارير مركز التقارير الجديدة تعمل
const rp = await p.evaluate(() => { const bad = [], t = today(); const ids = REPORTS.filter(r => r.cat === IXC).map(r => r.id); for (const id of ids) { try { const o = REPORTS.find(r => r.id === id).run({ from: t.slice(0, 4) + '-01-01', to: t, b: '', n: '' }); if (!Array.isArray(o.rows) || !Array.isArray(o.cols)) bad.push(id); } catch (e) { bad.push(id + ':' + e.message); } } return { ids, bad }; });
ok('تقارير الذكاء في مركز التقارير (' + rp.ids.length + ') تعمل', rp.ids.length >= 10 && !rp.bad.length, rp.bad.join(' | '));

// ١٣) الواجهة: كل التبويبات تُعرض بدون أخطاء
const tabs = ['exec', 'fin', 'furn', 'inv', 'ctrl', 'emp', 'fc', 'warn', 'recs', 'ai', 'cut', 'map'], tabBad = [];
for (const t of tabs) { await nav('#/intel?t=' + t); const h = await p.evaluate(() => document.querySelector('#view').innerText); if (/تعذر حساب/.test(h) || h.length < 40) tabBad.push(t); }
for (const s of ['rolls', 'waste', 'prod', 'color', 'vinyl', 'grass', 'proj']) { await nav('#/intel?t=furn&s=' + s); const h = await p.evaluate(() => document.querySelector('#view').innerText); if (/تعذر حساب/.test(h)) tabBad.push('furn/' + s); }
for (const s of ['need', 'risk', 'all', 'stale', 'rebal']) { await nav('#/intel?t=inv&s=' + s); const h = await p.evaluate(() => document.querySelector('#view').innerText); if (/تعذر حساب/.test(h)) tabBad.push('inv/' + s); }
ok('كل تبويبات منظومة الذكاء تُعرض بدون خطأ', !tabBad.length, tabBad.join(','));
await nav('#/intel?t=exec'); await p.screenshot({ path: path.join(OUT, 'intel-exec.png'), fullPage: false });
await nav('#/intel?t=ai'); await p.fill('#ix-q', 'أكثر 5 أصناف مبيعاً هذه السنة'); await p.click('#ix-ask'); await p.waitForTimeout(300);
const ans = await p.evaluate(() => document.querySelector('#ix-ans').innerText);
ok('المساعد يعمل من الواجهة', /الفترة/.test(ans) && /هذه السنة/.test(ans), ans.slice(0, 80));
await p.screenshot({ path: path.join(OUT, 'intel-ai.png') });

// ١٤) فلتر الفترة والفرع
await nav('#/intel?t=fin&p=pm'); const fl = await p.evaluate(() => ({ t: document.querySelector('.ix-bar').innerText, s: rpShiftM(monthOf(today()) + '-01', -1) }));
ok('فلتر الفترة يعمل (الشهر الماضي)', fl.t.includes(fl.s), fl.s);

// ١٥) الصلاحيات: البائع لا يدخل، والمحاسب لا يعتمد
const perm = await p.evaluate(() => { const U = me(), r0 = U.role, res = {}; U.role = 'seller'; res.seller = ixCanEnter(); res.sellerCost = canCost(); U.role = 'accountant'; res.accView = canX('ix_view'); res.accApprove = canX('ix_approve'); try { ixSetRec('x', 'approved'); res.accSet = 'allowed'; } catch (e) { res.accSet = e.message; } U.role = 'storekeeper'; res.skCut = canX('ix_cut'); res.skView = canX('ix_view'); U.role = r0; return res; });
ok('الصلاحيات: البائع لا يدخل المنظومة، والمحاسب يشاهد ولا يعتمد، وأمين المستودع يسجل القص فقط', !perm.seller && perm.accView && !perm.accApprove && /صاحب الصلاحية/.test(perm.accSet) && perm.skCut && !perm.skView, JSON.stringify(perm));

// ١٦) الأداء
const perf = await p.evaluate(() => { const t0 = performance.now(); ixInventory({}); ixControls({ from: today().slice(0, 4) + '-01-01', to: today() }); ixRolls({ from: today().slice(0, 4) + '-01-01', to: today() }); ixWarnings(); ixRecommend(); return Math.round(performance.now() - t0); });
ok('الأداء: المحركات الرئيسية مجتمعة أقل من 4 ثوانٍ', perf < 4000, perf + 'ms');

// ١٧) الجوال 390
const m = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, isMobile: true, hasTouch: true });
const { p: mp, errs: merrs } = await login(m);
let over = [];
for (const t of ['exec', 'inv', 'ai', 'cut', 'recs']) { await mp.evaluate(t => { location.hash = '#/intel?t=' + t; }, t); await mp.waitForTimeout(450); const w = await mp.evaluate(() => document.documentElement.scrollWidth); if (w > 392) over.push(t + ':' + w); }
await mp.evaluate(() => { location.hash = '#/intel?t=exec'; }); await mp.waitForTimeout(400); await mp.screenshot({ path: path.join(OUT, 'intel-mobile.png') });
ok('الجوال 390: لا تمرير أفقي في صفحات الذكاء', !over.length, over.join(','));
ok('لا أخطاء في الكونسول', !errs.length && !merrs.length, [...errs, ...merrs].slice(0, 3).join(' | '));

await b.close(); srv.close();
const f = results.filter(r => !r.pass);
console.log(`\n${results.length - f.length}/${results.length} ناجح`);
process.exit(f.length ? 1 : 0);
