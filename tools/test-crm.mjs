// اختبارات نظام العملاء الذكي Customer 360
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

// ── تجهيز: عملاء + بيانات بيع + سداد كامل وجزئي + مرتجع + عرض سعر
const sc = await p.evaluate(() => {
  const P = d => { d.id = uid(); d.status = 'draft'; S.docs.push(d); postDoc(d); return d; };
  const t = today(), br = S.branches[0].id, sp = S.suppliers[0], it = S.items.find(i => i.code === '1002');
  const sel = S.users.find(u => u.role === 'seller'), own = S.users.find(u => u.role === 'owner');
  P({ type: 'bill', date: t, branch: br, partner: sp.id, dueDate: addDays(t, 10), lines: [{ itemId: it.id, qty: 200, price: 40, rolls: '50,50,50,50' }] });
  const mk = (name, phone, o = {}) => { const c = { id: uid(), no: nextNo('C', 4), name, phone, active: true, createdAt: addDays(t, -400), terms: 30, limit: 0, ...o }; S.customers.push(c); return c; };
  const a = mk('عبدالله محمد الغامدي', '0551234567', { city: 'الطائف', ownerId: sel.id });
  const a2 = mk('عبد الله محمد الغامدى', '+966 55 123 4567', { city: 'الطائف' });
  const z = mk('مؤسسة الزهراني التجارية', '0509876543', { city: 'مكة', email: 'z@example.com' });
  const n = mk('نايف العتيبي', '0561112233');
  const i1 = P({ type: 'inv', date: addDays(t, -200), branch: br, partner: a.id, seller: sel.id, method: 'credit', lines: autoRolls([{ itemId: it.id, qty: 10, price: 115 }], br) });
  const i2 = P({ type: 'inv', date: addDays(t, -100), branch: br, partner: a.id, seller: sel.id, method: 'credit', lines: autoRolls([{ itemId: it.id, qty: 4, price: 115 }], br) });
  const i3 = P({ type: 'inv', date: addDays(t, -5), branch: br, partner: a2.id, seller: own.id, method: 'credit', lines: autoRolls([{ itemId: it.id, qty: 2, price: 115 }], br) });
  const i4 = P({ type: 'inv', date: addDays(t, -300), branch: br, partner: z.id, seller: own.id, method: 'credit', lines: autoRolls([{ itemId: it.id, qty: 6, price: 115 }], br) });
  const r1 = P({ type: 'rv', date: addDays(t, -190), branch: br, partyType: 'customer', partner: a.id, amount: 1150, method: 'cash', allocations: [{ id: i1.id, amount: 1150 }] });
  const r2_ = P({ type: 'rv', date: addDays(t, -90), branch: br, partyType: 'customer', partner: a.id, amount: 200, method: 'mada', allocations: [{ id: i2.id, amount: 200 }] });
  const q = P({ type: 'quote', date: addDays(t, -10), branch: br, partner: z.id, seller: own.id, lines: [{ itemId: it.id, qty: 3, price: 115 }] });
  commit(); _crmIdx = null;
  return { br, it: it.id, a: a.id, a2: a2.id, z: z.id, n: n.id, i1: i1.no, i2: i2.no, i2id: i2.id, i3: i3.no, i4: i4.no, r2: r2_.no, sel: sel.id, own: own.id, tot2: docTotals(i2).total, q: q.no };
});
ok('تجهيز سيناريو العملاء (4 عملاء، 4 بيانات بيع، سدادان، عرض سعر)', !!sc.i1 && !!sc.r2 && !!sc.q);

// 1) البحث بالجوال الكامل / آخر 4 أرقام / بمفتاح الدولة
const s1 = await p.evaluate(sc => { const f = Q => crmSearch(Q).filter(r => r.custId === sc.a).length; return { full: f({ q: '0551234567' }), last4: f({ q: '4567' }), cc: f({ q: '966551234567' }), z: crmSearch({ q: '4567' }).some(r => r.custId === sc.z) }; }, sc);
ok('1. البحث بالجوال كامل وجزئي وبمفتاح الدولة', s1.full > 0 && s1.last4 > 0 && s1.cc > 0 && !s1.z, JSON.stringify(s1));
// 2) البحث برقم بيان البيع
const s2 = await p.evaluate(sc => { const r = crmSearch({ q: sc.i2 }); return { n: r.length, hit: r.some(x => x.no === sc.i2 && x.custId === sc.a) }; }, sc);
ok('2. البحث برقم بيان البيع يرجع العميل والبيان', s2.hit, JSON.stringify(s2));
// 3) البحث بمبلغ الدفعة الجزئية + هامش + نطاق
const s3 = await p.evaluate(sc => { const k = Q => crmSearch(Q).map(r => r.kind + ':' + r.no + ':' + (r.payNo || '')); return { exact: k({ amount: 200 }), tol: k({ amount: 195, tol: 10 }), total: k({ amount: sc.tot2 }), range: crmSearch({ amtFrom: 1000, amtTo: 1200 }).length }; }, sc);
ok('3. البحث بمبلغ السداد يميّز الدفعة الجزئية وإجمالي البيان', s3.exact.some(x => x.startsWith('دفعة جزئية') && x.includes(sc.r2)) && s3.tol.some(x => x.includes(sc.r2)) && s3.total.some(x => x.startsWith('إجمالي مطابق')) && s3.range > 0, JSON.stringify(s3));
// 4) البحث بالصنف + تاريخ (معايير متعددة)
const s4 = await p.evaluate(sc => { const it = item(sc.it); const all = crmSearch({ item: it.code }), rec = crmSearch({ q: 'الغامدي', item: it.code, from: addDays(today(), -30) }).filter(r => r.no.startsWith('INV')); return { all: all.length, rec: rec.map(r => r.no), mixed: crmSearch({ q: '4567', amount: 200 }).length }; }, sc);
ok('4. البحث بالصنف مع تاريخ، وجوال مع مبلغ (معايير مجمعة)', s4.all >= 4 && s4.rec.length === 1 && s4.rec[0] === sc.i3 && s4.mixed >= 1, JSON.stringify(s4));
// 5) التسامح مع الأخطاء الإملائية
const s5 = await p.evaluate(sc => ({ a: crmSearch({ q: 'الغامدى' }).some(r => r.custId === sc.a), b: crmSearch({ q: 'عبدالله الغامدي' }).some(r => r.custId === sc.a2), c: crmSearch({ q: 'الزهرانى' }).some(r => r.custId === sc.z), typo: crmSearch({ q: 'العتيبى' }).some(r => r.custId === sc.n) }), sc);
ok('5. بحث ذكي يتسامح مع الهمزات والياء والمسافات', s5.a && s5.b && s5.c && s5.typo, JSON.stringify(s5));
// 6) ملف العميل: الأرقام مطابقة للمستندات
const s6 = await p.evaluate(sc => { const c = cust(sc.a), st = crmStats(c), invs = docsOf('inv', d => live(d) && d.partner === sc.a); return { sales: st.sales, exp: r2(sum(invs, d => docTotals(d).total)), paid: st.paid, expP: r2(sum(invs, invPaid)), due: st.due, expD: r2(sum(invs, invDue)), n: st.n, status: st.status, gap: st.avgGap }; }, sc);
ok('6. ملخص العميل (مشتريات/مدفوع/متبقي/عدد) يطابق المستندات', s6.sales === s6.exp && s6.paid === s6.expP && s6.due === s6.expD && s6.n === 2 && s6.gap === 100, JSON.stringify(s6));
// 7) التصنيف التلقائي وتعديل المعايير
const s7 = await p.evaluate(sc => { const c = cust(sc.a); const before = crmStats(c); S.settings.crmRules = { activeDays: 120 }; _crmIdx = null; const after = crmStats(c); delete S.settings.crmRules; _crmIdx = null; return { b: before.status, a: after.status, z: crmStats(cust(sc.z)).status, n: crmStats(cust(sc.n)).status }; }, sc);
ok('7. التصنيف التلقائي يتغير بتعديل المعايير (نشط/غير نشط/بدون مشتريات)', s7.b === 'غير نشط' && s7.a === 'نشط' && s7.n === 'بدون مشتريات', JSON.stringify(s7));
// 8) اكتشاف المكرر + الدمج بدون فقد بيانات البيع أو المدفوعات + التراجع
const s8 = await p.evaluate(sc => {
  const dup = crmDuplicates().some(g => g.cs.some(c => c.id === sc.a) && g.cs.some(c => c.id === sc.a2));
  const before = { a: crmMoney(sc.a), b: crmMoney(sc.a2) }, bal = r2(custBalance(sc.a) + custBalance(sc.a2));
  const m = crmMerge(sc.a2, sc.a, 'اختبار'); _crmIdx = null;
  const after = crmMoney(sc.a), balA = r2(custBalance(sc.a)), left = docsOf('inv', d => d.partner === sc.a2).length, merged = !!cust(sc.a2).mergedInto, phones = crmPhones(cust(sc.a));
  crmUnmerge(m.id); _crmIdx = null;
  const back = crmMoney(sc.a2);
  return { dup, inv: r2(before.a.inv + before.b.inv) === after.inv, paid: r2(before.a.paid + before.b.paid) === after.paid, bal: bal === balA, left, merged, back: back.inv === before.b.inv && !cust(sc.a2).mergedInto, phones };
}, sc);
ok('8. اكتشاف المكرر والدمج بدون فقد فواتير/مدفوعات + تراجع', s8.dup && s8.inv && s8.paid && s8.bal && s8.left === 0 && s8.merged && s8.back, JSON.stringify(s8));
// 9) الموافقة: تسجيل الرقم ليس موافقة، والموافقة تحتاج دليلاً
const s9 = await p.evaluate(sc => { const c = cust(sc.a); const none = crmConsent(c, 'wa'); let e = ''; try { crmSetConsent(c, 'wa', true, { method: 'نموذج ورقي موقّع' }); } catch (x) { e = x.message; } crmSetConsent(c, 'wa', true, { method: 'نموذج ورقي موقّع', proof: 'نموذج 15', src: 'المعرض' }); crmSetConsent(cust(sc.z), 'wa', true, { method: 'نموذج ورقي موقّع', proof: 'نموذج 16' }); return { none, e, on: crmConsent(c, 'wa'), log: c.consentLog.length, sms: crmConsent(c, 'sms') }; }, sc);
ok('9. لا موافقة افتراضية؛ الموافقة لكل قناة وتحتاج طريقة ودليلاً', !s9.none && /دليل/.test(s9.e) && s9.on && s9.log === 1 && !s9.sms, JSON.stringify(s9));
// 10) الحملة: لا تجهيز قبل الاعتماد، الجمهور قبل الإطلاق، غير الموافقين مستبعدون
const s10 = await p.evaluate(sc => {
  const k = crmSaveCampaign({ name: 'تخفيضات الموكيت', ch: 'wa', start: today(), end: addDays(today(), 10), text: 'مرحباً {الاسم}، خصم {العرض} على {الصنف}', disc: 20, depts: [], seg: {} });
  let e = ''; try { crmPrepare(k); } catch (x) { e = x.message; }
  const A = crmAudience(k); crmApprove(k); const r = crmPrepare(k); const r2 = crmPrepare(k);
  const msg = crmMsgFor(k, cust(sc.a));
  return { e, all: A.all.length, ok: A.ok.length, n: r.n, again: r2.n, ids: k.recipients.map(x => x.c), id: k.id, company: msg.includes('التضامن'), optout: msg.includes('إلغاء'), name: msg.includes(cust(sc.a).name) };
}, sc);
ok('10. الحملة تحتاج اعتماد، تعرض الجمهور قبل الإطلاق، وتستبعد غير الموافقين', /معتمدة/.test(s10.e) && s10.ok === 2 && s10.n === 2 && s10.all > s10.ok && s10.ids.includes(sc.a) && !s10.ids.includes(sc.n), JSON.stringify(s10));
ok('11. منع التكرار: التجهيز مرتين لا يضاعف الرسائل، والرسالة فيها اسم الشركة وطريقة الإلغاء', s10.again === 0 && s10.company && s10.optout && s10.name, JSON.stringify({ again: s10.again, company: s10.company, optout: s10.optout }));
// 12) فتح واتساب ليس إرسالاً؛ التأكيد اليدوي فقط يُحتسب؛ الإرسال المكرر ممنوع
const s12 = await p.evaluate(sc => { const k = S.crmCampaigns.find(x => x.id === sc.k), r = k.recipients.find(x => x.c === sc.a); crmMarkRec(k, r, 'opened'); const afterOpen = crmCampaignStats(k).sent; crmMarkRec(k, r, 'sent_manual'); const afterSent = crmCampaignStats(k).sent; let e = ''; try { crmMarkRec(k, r, 'sent_manual'); } catch (x) { e = x.message; } return { afterOpen, afterSent, e }; }, { ...sc, k: s10.id });
ok('12. فتح واتساب لا يُعد إرسالاً، والتأكيد مرة واحدة فقط', s12.afterOpen === 0 && s12.afterSent === 1 && /تكرار/.test(s12.e), JSON.stringify(s12));
// 13) إلغاء الاشتراك يوقف فوراً، ولا يعود بلا موافقة جديدة
const s13 = await p.evaluate(sc => { const k = S.crmCampaigns.find(x => x.id === sc.k), z = cust(sc.z); crmSetConsent(z, 'wa', false, { note: 'طلب العميل' }); const r = k.recipients.find(x => x.c === sc.z); let e = ''; try { crmMarkRec(k, r, 'sent_manual'); } catch (x) { e = x.message; } const sup = crmSuppressed().some(x => x.c.id === sc.z); const k2 = crmSaveCampaign({ name: 'حملة 2', ch: 'wa', start: today(), end: addDays(today(), 5), text: 'نص', seg: {} }); const A = crmAudience(k2); return { st: r.st, e, sup, inAud: A.ok.some(x => x.c.id === sc.z), why: (A.ex.find(x => x.c.id === sc.z) || {}).why }; }, { ...sc, k: s10.id });
ok('13. الإلغاء يوقف الرسائل الجاهزة فوراً ويُدرج في قائمة المنع', s13.st === 'suppressed' && /ألغى|موافقة/.test(s13.e) && s13.sup && !s13.inAud && /المنع/.test(s13.why || ''), JSON.stringify(s13));
// 14) الإسناد: مشتريات بعد إرسال مؤكد فقط
const s14 = await p.evaluate(sc => { const k = S.crmCampaigns.find(x => x.id === sc.k); const P = d => { d.id = uid(); d.status = 'draft'; S.docs.push(d); postDoc(d); return d; }; const d = P({ type: 'inv', date: today(), branch: sc.br, partner: sc.a, seller: sc.sel, method: 'cash', paid: 1e9, lines: autoRolls([{ itemId: sc.it, qty: 1, price: 230 }], sc.br) }); P({ type: 'inv', date: today(), branch: sc.br, partner: sc.n, seller: sc.sel, method: 'cash', paid: 1e9, lines: autoRolls([{ itemId: sc.it, qty: 1, price: 230 }], sc.br) }); commit(); _crmIdx = null; const s = crmCampaignStats(k); return { buyers: s.buyers, sales: s.sales, tot: docTotals(d).total }; }, { ...sc, k: s10.id });
ok('14. الإسناد يحتسب فقط من أُرسل له فعلاً واشترى بعد الإرسال', s14.buyers === 1 && s14.sales === s14.tot, JSON.stringify(s14));
// 15) الصلاحيات: البائع يرى عملاءه فقط، بلا ربحية ولا حملات ولا تصدير ولا دمج
const s15 = await p.evaluate(sc => { const u0 = SESSION.userId; SESSION.userId = sc.sel; _crmIdx = null; const vis = crmCustomers().map(c => c.id); const r = { a: vis.includes(sc.a), z: vis.includes(sc.z), search: crmSearch({ q: '0509876543' }).length, cost: canCost(), mkt: canX('crm_mkt'), exp: canX('crm_export'), merge: canX('crm_merge'), profitRep: REPORTS.find(x => x.id === 'c-profit').cost }; let e = ''; try { crmMerge(sc.a2, sc.a); } catch (x) { e = x.message; } r.e = e; SESSION.userId = u0; _crmIdx = null; return r; }, sc);
ok('15. البائع يرى عملاءه فقط، ولا يرى الربحية ولا يدير الحملات أو الدمج أو التصدير', s15.a && !s15.z && s15.search === 0 && !s15.cost && !s15.mkt && !s15.exp && !s15.merge && !!s15.profitRep && /صلاحية/.test(s15.e), JSON.stringify(s15));
// 16) تقارير العملاء تعمل بلا أخطاء + سجل عرض الملف
const s16 = await p.evaluate(() => { const F = { from: '2000-01-01', to: today(), b: '' }; const bad = []; let n = 0; for (const r of REPORTS.filter(r => r.cat === CRMC)) { n++; try { const o = r.run(F); if (!o || !Array.isArray(o.rows)) bad.push(r.id); } catch (e) { bad.push(r.id + ':' + e.message); } } const risk = REPORTS.find(r => r.id === 'c-risk').run(F).rows.length; return { n, bad, risk }; });
ok('16. تقارير «العملاء (CRM)» (' + s16.n + ') تعمل بلا أخطاء', s16.n >= 20 && !s16.bad.length, JSON.stringify(s16));

// ── المرحلة المتقدمة
const a17 = await p.evaluate(sc => { const it = item(sc.it); it.color = it.color || 'رمادي'; it.model = it.model || 'نقشة اختبار'; _crmIdx = null; const f = crmFingerprint(cust(sc.a)); return { col: f.colors[0] && f.colors[0].k, pat: f.patterns[0] && f.patterns[0].k, fav: f.favs.length, per: f.perYear, avg: f.avg }; }, sc);
ok('17. البصمة الشرائية: الألوان والنقشات والمفضلة والتكرار', !!a17.col && !!a17.pat && a17.fav >= 1 && a17.per > 0 && a17.avg > 0, JSON.stringify(a17));
const a18 = await p.evaluate(sc => { const own = crmSearch({ seller: sc.own }), sel = crmSearch({ seller: sc.sel }); const sc1 = crmSearch({ q: '0551234567' }); return { own: own.length && own.every(r => doc(r.docId).seller === sc.own), sel: sel.length && sel.every(r => doc(r.docId).seller === sc.sel), byName: crmSearch({ seller: 'بائع' }).length > 0, sorted: sc1.every((r, i) => !i || sc1[i - 1].score >= r.score), top: sc1[0] && sc1[0].match }; }, sc);
ok('18. البحث باسم الموظف + ترتيب النتائج حسب درجة التطابق', a18.own && a18.sel && a18.sorted && a18.top === 100, JSON.stringify(a18));
const a19 = await p.evaluate(() => { const L = crmRFM(); return { n: L.length, ok: L.every(x => x.R >= 1 && x.R <= 5 && x.F >= 1 && x.M >= 1 && x.seg), noZero: L.every(x => x.st.n > 0) }; });
ok('19. تصنيف RFM بدرجات 1-5 لعملاء لهم مشتريات فعلية فقط', a19.n > 0 && a19.ok && a19.noZero, JSON.stringify(a19));
const a20 = await p.evaluate(sc => {
  S.settings.loyalty = { on: true, earnPer: 10, pointValue: 0.1, minRedeem: 0, maxPct: 50, expiryMonths: 0 };
  const P = d => { d.id = uid(); d.status = 'draft'; S.docs.push(d); postDoc(d); return d; };
  const b0 = custPoints(sc.n);
  const d = P({ type: 'inv', date: today(), branch: sc.br, partner: sc.n, seller: sc.sel, method: 'cash', paid: 1e9, lines: autoRolls([{ itemId: sc.it, qty: 2, price: 115 }], sc.br) });
  const b1 = custPoints(sc.n); const again = custPoints(sc.n);
  const rt = P({ type: 'sret', date: today(), branch: sc.br, partner: sc.n, srcId: d.id, refund: 'credit', reason: 'عيب مصنعي', restock: true, lines: remainingLines(d, 'sret').map(l => ({ ...l, qty: 1 })) });
  const b2 = custPoints(sc.n); cancelDoc(rt, 'اختبار'); cancelDoc(d, 'اختبار'); const b3 = custPoints(sc.n);
  // انتهاء الصلاحية
  S.settings.loyalty.expiryMonths = 3; const old = P({ type: 'inv', date: addDays(today(), -200), branch: sc.br, partner: sc.n, seller: sc.sel, method: 'cash', paid: 1e9, lines: autoRolls([{ itemId: sc.it, qty: 1, price: 230 }], sc.br) });
  const L = custPointsLedger(sc.n); commit();
  return { b0, b1, again, b2, b3, exp: L.expired, bal: L.balance, kinds: [...new Set(L.rows.map(r => r.kind))] };
}, sc);
ok('20. الولاء: اكتساب بلا تكرار، خصم المرتجع، الإلغاء يعكس، انتهاء الصلاحية', a20.b1 - a20.b0 === 23 && a20.again === a20.b1 && a20.b2 === a20.b1 - 11 && a20.b3 === a20.b0 && a20.exp === 23 && a20.bal === a20.b0, JSON.stringify(a20));
const a21 = await p.evaluate(sc => { let e = ''; try { crmSaveMeasure({ custId: sc.a, room: 'مجلس', len: 0, wid: 4 }); } catch (x) { e = x.message; } const m = crmSaveMeasure({ custId: sc.a, room: 'مجلس رجال', len: 5.5, wid: 4, floor: 'بلاط', product: 'موكيت', date: today(), photos: [] }); return { e, area: m.area, no: m.no }; }, sc);
ok('21. ملف المقاسات: المساحة تلقائية والتحقق من الأبعاد', /أكبر من صفر/.test(a21.e) && a21.area === 22 && !!a21.no, JSON.stringify(a21));
const a22 = await p.evaluate(sc => { const c = cust(sc.a); crmSetPrefs(c, { colors: 'بيج، رمادي', budget: '5000' }, 'طلب العميل'); const same = crmSetPrefs(c, { colors: 'بيج، رمادي', budget: '5000' }); crmDeletePrefs(c); return { same, gone: !c.prefs, log: c.prefsLog.map(x => x.act).join('|') }; }, sc);
ok('22. التفضيلات: تحديث مع سجل، وحذف بطلب العميل', a22.same === false && a22.gone && a22.log === 'تحديث|حذف بطلب العميل', JSON.stringify(a22));
const a23 = await p.evaluate(sc => { S.settings.crmWarranty = { [item(sc.it).dept]: 12 }; const inv = docsOf('inv', d => live(d) && d.partner === sc.z)[0]; S.installs.push({ id: uid(), no: 'IN-T1', date: addDays(today(), -290), customerId: sc.z, refId: inv.id, status: 'منجز', doneAt: addDays(today(), -290), techs: [], address: 'حي الشهداء' }); const w = crmWarranties(sc.z)[0]; return { months: w.months, end: w.end, exp: addMonths(addDays(today(), -290), 12), st: w.status, site: w.site }; }, sc);
ok('23. الضمان من تاريخ التركيب المنجز ومدة المجموعة', a23.months === 12 && a23.end === a23.exp && a23.st === 'ساري' && a23.site === 'حي الشهداء', JSON.stringify(a23));
const a24 = await p.evaluate(sc => { const inv = docsOf('inv', d => live(d) && d.partner === sc.a)[0]; let e1 = ''; try { crmSaveTicket({ custId: sc.a, invId: docsOf('inv', d => d.partner === sc.z)[0].id, desc: 'x', kind: 'تركيب' }); } catch (x) { e1 = x.message; } const k = crmSaveTicket({ custId: sc.a, invId: inv.id, desc: 'تموج في الموكيت', kind: 'تركيب', slaDays: 2, date: addDays(today(), -5), pri: 2, owner: sc.own }); const late = crmTkLate(k); let e2 = ''; try { crmTicketStatus(k, 'closed', {}); } catch (x) { e2 = x.message; } crmTicketStatus(k, 'resolved', { resolution: 'إعادة شد', sat: 4 }); return { e1, late, e2, st: k.status, sat: k.sat, log: k.log.length, w: crmWarranties(sc.a).some(w => w.tickets) }; }, sc);
ok('24. الشكاوى: الربط بالبيان، مدة الحل، إلزام النتيجة، قياس الرضا', /لا يخص/.test(a24.e1) && a24.late && /نتيجة/.test(a24.e2) && a24.st === 'resolved' && a24.sat === 4 && a24.log >= 2 && a24.w, JSON.stringify(a24));
const a25 = await p.evaluate(sc => { const full = crmReturnCard(sc.a, { lines: [], branch: sc.br }); const u0 = SESSION.userId; SESSION.userId = sc.sel; const lim = crmReturnCard(sc.z, { lines: [], branch: sc.br }); SESSION.userId = u0; const up = crmUpsell(sc.a, [], sc.br); return { full: /عميل عائد/.test(full) && /إجمالي المشتريات/.test(full), lim: /خارج صلاحيتك/.test(lim) && !/إجمالي المشتريات/.test(lim), up: up.length, why: up.every(x => x.why.length) }; }, sc);
ok('25. تنبيه عودة العميل أثناء البيع حسب الصلاحية + اقتراحات بسبب', a25.full && a25.lim && a25.why, JSON.stringify(a25));
const a26 = await p.evaluate(sc => {
  S.settings.loyalty = { ...S.settings.loyalty, expiryMonths: 0, refPts: 100, refMin: 100 };
  const nc = { id: uid(), no: nextNo('C', 4), name: 'عميل محال جديد', phone: '0533334444', active: true, createdAt: today() }; S.customers.push(nc);
  const e = []; for (const [c, r] of [[nc, nc.id], [cust(sc.a), sc.z]]) { try { crmSetReferrer(c, r); } catch (x) { e.push(x.message); } }
  crmSetReferrer(nc, sc.z); try { crmSetReferrer(nc, sc.a); } catch (x) { e.push(x.message); }
  const P = d => { d.id = uid(); d.status = 'draft'; S.docs.push(d); postDoc(d); return d; };
  const d = P({ type: 'inv', date: today(), branch: sc.br, partner: nc.id, seller: sc.sel, method: 'credit', lines: autoRolls([{ itemId: sc.it, qty: 1, price: 230 }], sc.br) });
  const st1 = crmReferrals().find(x => x.c.id === nc.id).st; let e2 = ''; try { crmGrantReferral(nc.id); } catch (x) { e2 = x.message; }
  P({ type: 'rv', date: today(), branch: sc.br, partyType: 'customer', partner: nc.id, amount: 230, method: 'cash', allocations: [{ id: d.id, amount: 230 }] }); _crmIdx = null;
  const st2 = crmReferrals().find(x => x.c.id === nc.id).st; const b0 = custPoints(sc.z); crmGrantReferral(nc.id); const b1 = custPoints(sc.z);
  let e3 = ''; try { crmGrantReferral(nc.id); } catch (x) { e3 = x.message; }
  return { e, st1, e2, st2, gain: b1 - b0, e3 };
}, sc);
ok('26. الإحالات: منع التلاعب، الاستحقاق بعد السداد، الصرف مرة واحدة', a26.e.length === 3 && a26.st1 === 'بانتظار السداد' && /غير مستحقة/.test(a26.e2) && a26.st2 === 'مستحقة' && a26.gain === 100 && /التكرار|سابقاً/.test(a26.e3), JSON.stringify(a26));

// ── الواجهة: كل التبويبات + ملف 360 بكل تبويباته + سجل العرض
const tabs = ['dash', 'search', 'list', 'alerts', 'rfm', 'care', 'loy', 'seg', 'camp', 'tpl', 'consent', 'dup', 'set'];
const ui = [];
for (const t of tabs) { await p.evaluate(t => go('#/crm?t=' + t), t); await p.waitForTimeout(250); const bad = await p.evaluate(() => /تعذر العرض|undefined|NaN/.test($('#view').innerText)); if (bad) ui.push(t); }
ok('واجهة #/crm: كل التبويبات تُعرض بلا أخطاء', !ui.length, ui.join());
const ui2 = [];
for (const t of ['info', 'invs', 'pays', 'items', 'rets', 'quotes', 'proj', 'notes', 'comms', 'camps', 'consent', 'behav', 'fp', 'meas', 'prefs', 'warr', 'tick', 'loy', 'ref']) { await p.evaluate(([id, t]) => go('#/c360/' + id + '?t=' + t), [sc.a, t]); await p.waitForTimeout(200); const bad = await p.evaluate(() => /undefined|NaN|تعذر/.test($('#view').innerText)); if (bad) ui2.push(t); }
const viewLog = await p.evaluate(sc => S.activity ? S.activity.filter(a => a.action === 'عرض ملف عميل' && a.ref === sc.a).length : (S.log || []).filter(a => a.action === 'عرض ملف عميل' && a.ref === sc.a).length, sc);
ok('ملف العميل 360: 19 تبويب بلا أخطاء + تسجيل العرض مرة واحدة', !ui2.length && viewLog === 1, ui2.join() + ' log=' + viewLog);
await p.evaluate(id => go('#/doc/inv/new?customer=' + id), sc.a); await p.waitForTimeout(400);
const invCard = await p.evaluate(() => !!$('.crm-rc') && /عميل عائد/.test($('.crm-rc').innerText));
await p.evaluate(() => go('#/pos')); await p.waitForTimeout(400);
const posCard = await p.evaluate(async () => { const i = $('#p-qp'); if (!i) return 'no-input'; i.value = '0551234567'; i.dispatchEvent(new Event('input')); await new Promise(r => setTimeout(r, 500)); return !!$('#p-crm .crm-rc'); });
ok('تنبيه العميل العائد يظهر في بيان البيع ونقطة البيع', invCard && posCard === true, invCard + ',' + posCard);
await p.evaluate(q => go('#/crm?t=search&q=4567&amount=200'), 0); await p.waitForTimeout(300);
const clickTo = await p.evaluate(() => { const tr = $('#view tr.click'); if (!tr) return ''; tr.click(); return location.hash; });
await p.waitForTimeout(300);
ok('نتيجة البحث تفتح ملف العميل على البيان', /#\/c360\//.test(await p.evaluate(() => location.hash)), clickTo);
await p.evaluate(id => go('#/c360/' + id), sc.a); await p.waitForTimeout(300);
await p.screenshot({ path: path.join(OUT, 'crm-360.png'), fullPage: false });
await p.evaluate(() => go('#/crm?t=dash')); await p.waitForTimeout(300);
await p.screenshot({ path: path.join(OUT, 'crm-dash.png'), fullPage: false });

// الجوال
const mctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, isMobile: true, hasTouch: true });
const { p: mp, errs: merrs } = await login(mctx);
await mp.evaluate(() => go('#/crm?t=search')); await mp.waitForTimeout(400);
const ovf = await mp.evaluate(() => document.documentElement.scrollWidth - innerWidth);
await mp.screenshot({ path: path.join(OUT, 'crm-mobile.png') });
await mp.evaluate(() => { const c = S.customers.find(c => !c.cash); go('#/c360/' + c.id); }); await mp.waitForTimeout(400);
const ovf2 = await mp.evaluate(() => document.documentElement.scrollWidth - innerWidth);
await mp.screenshot({ path: path.join(OUT, 'crm-360-mobile.png') });
ok('الجوال: بلا تمرير أفقي في البحث وملف العميل', ovf <= 2 && ovf2 <= 2, ovf + ',' + ovf2);
ok('لا أخطاء JavaScript', !errs.length && !merrs.length, [...errs, ...merrs].slice(0, 3).join(' | '));

await b.close(); srv.close();
const f = results.filter(r => !r.pass).length;
console.log(`\n${results.length - f}/${results.length} نجح`);
process.exit(f ? 1 : 0);
