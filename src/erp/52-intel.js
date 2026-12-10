/* =====================================================================
   منظومة الذكاء المالي والإداري (ERP Intelligence) — المحركات
   كل الأرقام من بيانات النظام الفعلية: المستندات (S.docs) والقيود (S.journals)
   والحركات (S.moves) والرولات (S.rolls) والموظفين والعمولات والأهداف.
   لا بيانات افتراضية؛ وعند نقص التاريخ يُعرض «البيانات غير كافية».
   ===================================================================== */
const IX_PERMS = {
  ix_view: ['منظومة الذكاء: اللوحة التنفيذية والتحليلات', ['owner', 'gm', 'accountant']],
  ix_ctrl: ['منظومة الذكاء: الرقابة ومنع الخسائر', ['owner', 'gm', 'accountant']],
  ix_emp: ['منظومة الذكاء: أداء الموظفين', ['owner', 'gm', 'accountant', 'hr', 'sales_manager', 'branch_manager']],
  ix_ai: ['منظومة الذكاء: مساعد المدير', ['owner', 'gm', 'accountant', 'branch_manager', 'sales_manager']],
  ix_approve: ['منظومة الذكاء: اعتماد التوصيات ومعالجة التنبيهات', ['owner', 'gm']],
  ix_cut: ['تسجيل القص والهدر للرولات', ['owner', 'gm', 'accountant', 'branch_manager', 'storekeeper']]
};
Object.assign(XPERMS, IX_PERMS);
const IXC = 'الذكاء المالي والإداري';
RCATS.push(IXC); RCODE[IXC] = 'Z'; RICON[IXC] = '🧠'; RP_CATPERM[IXC] = 'ix_view';
const ixSet = () => S.settings.ix || (S.settings.ix = {});
const ixNum = (k, d) => { const v = (S.settings.ix || {})[k]; return v == null || v === '' ? d : num(v); };
const monthsBetween = (a, b) => (+b.slice(0, 4) * 12 + +b.slice(5, 7)) - (+a.slice(0, 4) * 12 + +a.slice(5, 7));
const mEnd = m => addDays(rpShiftM(m + '-01', 1), -1);
/** أول تاريخ فيه بيانات تشغيلية (بيان بيع أو قيد غير افتتاحي) */
function ixFirstDate() {
  let f = '';
  for (const d of S.docs) if (d.type === 'inv' && live(d) && (!f || d.date < f)) f = d.date;
  for (const j of S.journals) if (j.refType !== 'ob' && j.refType !== 'yclose' && (!f || j.date < f)) f = j.date;
  return f;
}
const ixHistMonths = () => { const f = ixFirstDate(); return f ? monthsBetween(f, today()) + 1 : 0; };

/* =========================== القسم 2: الذكاء المالي =========================== */
/** نقطة التعادل: التكاليف الثابتة ÷ نسبة هامش المساهمة */
function ixBreakEven(F) {
  const R0 = pfRun({ from: F.from, to: F.to, b: F.b }), P = R0.P;
  const ex = agg(expLines(F), x => x.acc, x => accLabel(x.acc), ['amount']);
  let fixed = 0, varOp = 0; const rows = [];
  for (const e of ex) { const [k] = expBehavior(e.key, F); if (k === 'متغير') varOp += e.amount; else fixed += e.amount; rows.push({ label: e.label, kind: k === 'متغير' ? 'متغير' : 'ثابت', amount: e.amount }); }
  const varCost = r2(P.cos + varOp), cm = r2(P.net - varCost), cmr = P.net ? cm / P.net : 0;
  const months = Math.max(1, monthsBetween(F.from || ixFirstDate() || F.to, F.to) + 1);
  const be = cmr > 0 ? r2(fixed / cmr) : null;
  return { net: P.net, cos: P.cos, varOp: r2(varOp), varCost, fixed: r2(fixed), cm, cmr: r2(cmr * 100), be, beMonth: be != null ? r2(be / months) : null, mos: be != null && P.net ? r2((P.net - be) / P.net * 100) : null, months, rows: rows.sort((a, b) => a.kind.localeCompare(b.kind) || b.amount - a.amount), np: P.np };
}
/** أرصدة مجموعة حسابات (بادئة) */
const ixBal = (prefix, to, b) => r2(sum(S.accounts.filter(a => !a.group && a.code.startsWith(prefix)), a => accBalance(a.code, { to, branch: b || undefined })));
/** رأس المال العامل والسيولة ودورة النقد */
function ixWorkingCap(to, b, days = 90) {
  const ca = ixBal('11', to, b), cl = r2(-ixBal('21', to, b)), inv = invBalance({ to, branch: b || undefined });
  const cash = r2(sum(cashAccList(), a => accBalance(a, { to, branch: b || undefined })));
  const ar = r2(accBalance(L('ar'), { to, branch: b || undefined })), ap = r2(-accBalance(L('ap'), { to, branch: b || undefined }));
  const from = addDays(to, -(days - 1));
  let crSales = 0, purch = 0;
  for (const j of S.journals) { if (j.date < from || j.date > to || j.refType === 'yclose') continue; for (const l of j.lines) { if (b && lineBr(l, j) !== b) continue; if (l.acc === L('ar')) crSales += Math.max(0, num(l.dr)); if (l.acc === L('ap')) purch += Math.max(0, num(l.cr)); } }
  const cogs = (() => { try { return pfRun({ from, to, b }).P.cos; } catch (e) { return 0; } })();
  const dso = crSales ? r2(ar / (crSales / days)) : null, dio = cogs > 0 ? r2(inv / (cogs / days)) : null, dpo = purch ? r2(ap / (purch / days)) : null;
  return { ca, cl, wc: r2(ca - cl), cur: cl ? r2(ca / cl) : null, quick: cl ? r2((ca - inv) / cl) : null, cashR: cl ? r2(cash / cl) : null, cash, ar, ap, inv, dso, dio, dpo, ccc: dso != null && dio != null && dpo != null ? r2(dso + dio - dpo) : null, days };
}

/* =========================== القسم 3: المفروشات =========================== */
const ixMovesByRoll = () => { const m = new Map(); for (const x of S.moves) if (x.rollId) { const a = m.get(x.rollId); if (a) a.push(x); else m.set(x.rollId, [x]); } return m; };
/** إيراد كل رول (صافي بدون ضريبة بعد الخصومات) من سطور بيانات البيع والمرتجعات */
function ixRollRevenue(F) {
  const rev = new Map(), add = (rid, v, q) => { const o = rev.get(rid) || { v: 0, q: 0 }; o.v += v; o.q += q; rev.set(rid, o); };
  for (const d of S.docs) {
    if (!['inv', 'sret'].includes(d.type) || !live(d) || (F.from && d.date < F.from) || (F.to && d.date > F.to) || (F.b && d.branch !== F.b)) continue;
    const t = docTotals(d), k = t.sub ? t.net / t.sub : 0, s = d.type === 'inv' ? 1 : -1;
    for (const l of d.lines || []) if (l.rollId) add(l.rollId, s * lineTotal(l) * k, s * num(l.qty));
  }
  return rev;
}
/** سجلات القص والهدر (تسويات «هدر قص» المرحّلة) */
const ixCutDocs = F => docsOf('adj', d => live(d) && d.cut && (!F || ((!F.from || d.date >= F.from) && (!F.to || d.date <= F.to) && (!F.b || d.branch === F.b))));
function ixRolls(F) {
  const mv = ixMovesByRoll(), rev = ixRollRevenue(F), wasteBy = {}, stale = num(S.settings.staleDays) || 180, mc = num(S.settings.minCut) || 5, t = F.to || today();
  for (const d of ixCutDocs(F)) wasteBy[d.cut.rollId] = r3((wasteBy[d.cut.rollId] || 0) + num(d.cut.waste));
  const out = [];
  for (const r of S.rolls) {
    const it = item(r.itemId); if (!it || (F.b && r.branch !== F.b) || (F.dept && it.dept !== F.dept)) continue;
    const ms = mv.get(r.id) || []; if (!ms.length) continue;
    const inb = ms.filter(x => x.qty > 0 && !['sret', 'trf'].includes(x.refType)).sort(by(x => x.date))[0] || ms[0];
    const cpm = r2(num(inb.cost) || num(it.cost)), orig = num(r.origLen) || r3(sum(ms.filter(x => x.qty > 0 && x.refType !== 'sret'), 'qty'));
    let sold = 0, cogs = 0, last = '';
    for (const x of ms) { if (!SALE_OUT.includes(x.refType) && x.refType !== 'sret') continue; if ((F.from && x.date < F.from) || x.date > t) continue; sold -= x.qty; cogs -= mval(x); if (x.qty < 0 && x.date > last) last = x.date; }
    let lastAll = ''; for (const x of ms) if (x.qty < 0 && SALE_OUT.includes(x.refType) && x.date > lastAll) lastAll = x.date;
    const rem = rollRemaining(r.id), rv = rev.get(r.id) || { v: 0, q: 0 }, waste = wasteBy[r.id] || 0;
    const age = daysBetween(inb.date, t), idle = lastAll ? daysBetween(lastAll, t) : age;
    out.push({ id: r.id, no: r.no, itemId: it.id, code: it.code, name: it.name, dept: it.dept, prod: prodOf(it), color: it.colorName || it.color || varOf(it), branch: r.branch, orig: r3(orig), sold: r3(sold), rem, cpm, price: num(it.price), pm: sold > 0 ? r2(rv.v / sold) : 0, rev: r2(rv.v), cogs: r2(cogs), profit: r2(rv.v - cogs), ppm: sold > 0 ? r2((rv.v - cogs) / sold) : 0, waste, wasteP: sold + waste > 0 ? r2(waste / (sold + waste) * 100) : 0, wasteV: r2(waste * cpm), remV: r2(rem * cpm), remnant: rem > 0.0001 && rem < mc, stale: rem > 0.0001 && idle >= stale, idle, last: lastAll });
  }
  return out;
}
/** النقشة (= رقم الصنف/الموديل) واللون: الطلب والربح والمخزون والركود والموسمية */
function ixPatterns(F, key = 'prod') {
  const ls = saleLines(F), rs = retLines(F), sm = stockMap(F.b), m = {}, stale = num(S.settings.staleDays) || 180, t = F.to || today();
  const K = it => key === 'prod' ? (prodOf(it) || it.code) : (it.colorName || it.color || varOf(it) || '—');
  const o = k => m[k] || (m[k] = { key: k, qty: 0, net: 0, cost: 0, ret: 0, n: new Set(), stock: 0, stockV: 0, last: '', q: [0, 0, 0, 0] });
  for (const l of ls) { const it = item(l.itemId); if (!it) continue; const x = o(K(it)); x.qty += l.qty; x.net += l.net; x.cost += l.cost; x.n.add(l.no); x.q[Math.floor((+l.date.slice(5, 7) - 1) / 3)] += l.net; }
  for (const r of rs) { const it = item(r.itemId); if (!it) continue; o(K(it)).ret += r.net; }
  for (const it of S.items) { if (!isStock(it) || (F.dept && it.dept !== F.dept)) continue; const q = sm[it.id] || 0; if (q <= 0) continue; const x = o(K(it)); x.stock += q; x.stockV += q * num(it.cost); }
  const lastSale = {}; for (const x of S.moves) if (x.qty < 0 && SALE_OUT.includes(x.refType) && (!F.b || x.branch === F.b)) { const it = item(x.itemId); if (!it) continue; const k = K(it); if (!lastSale[k] || x.date > lastSale[k]) lastSale[k] = x.date; }
  return Object.values(m).map(x => { const last = lastSale[x.key] || ''; const gp = x.net - x.ret - x.cost; const qs = x.q.map(v => r2(v)); const pk = qs.indexOf(Math.max(...qs));
    return { key: x.key, label: key === 'prod' ? prodLabel(x.key) : x.key, qty: r3(x.qty), n: x.n.size, net: r2(x.net), ret: r2(x.ret), gp: r2(gp), gpm: x.net ? r2(gp / x.net * 100) : 0, stock: r3(x.stock), stockV: r2(x.stockV), last, idle: last ? daysBetween(last, t) : null, stale: x.stock > 0 && (!last || daysBetween(last, t) >= stale), q1: qs[0], q2: qs[1], q3: qs[2], q4: qs[3], peak: x.net > 0 ? 'الربع ' + (pk + 1) : '' }; });
}
/** تسجيل القص والهدر: يُرحَّل الهدر كتسوية مخزون (تالف) على الرول نفسه، والبواقي تبقى في الرول للبيع */
function ixRecordCut({ rollId, before, cutQty, waste, remnantOk = true, by, srcNo, note, date }) {
  if (!canX('ix_cut')) throw new Error('تحتاج صلاحية «تسجيل القص والهدر»');
  const r = roll(rollId); if (!r) throw new Error('اختر الرول');
  const rem = rollRemaining(r.id), w = r3(num(waste)); if (!(w > 0)) throw new Error('أدخل كمية الهدر');
  if (w > rem + 1e-9) throw new Error('الهدر (' + w + ') أكبر من المتبقي في الرول (' + rem + ')');
  const it = item(r.itemId);
  const d = { id: uid(), type: 'adj', date: date || today(), branch: r.branch, reason: 'تالف', memo: 'هدر قص — رول ' + r.no + (srcNo ? ' — ' + srcNo : ''), lines: [{ itemId: r.itemId, qty: -w, rollId: r.id, price: num(it.cost) }], status: 'draft',
    cut: { rollId: r.id, rollNo: r.no, before: r3(num(before) || rem), cutQty: r3(num(cutQty)), waste: w, after: r3(rem - w), remnantOk: !!remnantOk, by: by || '', srcNo: srcNo || '', note: note || '', at: new Date().toISOString(), user: (me() || {}).name || '' } };
  S.docs.push(d); postDoc(d); logAct('تسجيل هدر قص', r.no + ' — ' + w + ' ' + (it.unit || ''), d.id); commit(); return d;
}
function ixWaste(F) {
  const rows = ixCutDocs(F).map(d => { const it = item(d.lines[0].itemId) || {}, c = d.cut, cost = num(d.lines[0].cost) || num(it.cost); return { id: d.id, no: d.no, date: d.date, roll: c.rollNo, itemId: it.id, code: it.code, name: it.name, dept: it.dept, by: c.by, emp: (emp(c.by) || {}).name || c.by || '—', before: c.before, cut: c.cutQty, waste: c.waste, after: c.after, p: c.cutQty + c.waste > 0 ? r2(c.waste / (c.cutQty + c.waste) * 100) : 100, v: r2(c.waste * cost), src: c.srcNo, user: c.user }; });
  const ps = rows.map(r => r.p), mean = ps.length ? sum(ps, x => x) / ps.length : 0, sd = ps.length ? Math.sqrt(sum(ps, x => (x - mean) ** 2) / ps.length) : 0, lim = ixNum('wasteMax', 5);
  for (const r of rows) r.abn = r.p > lim || (ps.length >= 5 && r.p > mean + 2 * sd);
  return { rows, mean: r2(mean), lim };
}

/* =========================== القسم 4: الذكاء المخزني =========================== */
/** الكمية المحجوزة: أوامر بيع لم تُسلّم + رولات محجوزة سارية */
function ixReserved(b) {
  const res = {};
  for (const d of docsOf('so', d => live(d) && (!b || d.branch === b))) d.lines.forEach((l, i) => { const rem = num(l.qty) - consumed(d.id, i, ['dn', 'inv']); if (rem > 0) res[l.itemId] = r3((res[l.itemId] || 0) + rem); });
  if (typeof resActive === 'function') for (const r of S.rolls) if ((!b || r.branch === b) && resActive(r)) res[r.itemId] = r3((res[r.itemId] || 0) + rollRemaining(r.id));
  return res;
}
/**
 * لكل صنف: الطلب اليومي (آخر 90 يوماً)، الانحراف الأسبوعي، مخزون الأمان = z × σ اليومي × √مدة التوريد،
 * نقطة إعادة الطلب = الطلب اليومي × مدة التوريد + مخزون الأمان، الكمية الاقتصادية EOQ = √(2 × الطلب السنوي × تكلفة الطلب ÷ تكلفة الاحتفاظ)،
 * أيام التغطية = المتاح ÷ الطلب اليومي، وتاريخ النفاد المتوقع.
 */
function ixInventory(F = {}) {
  const to = F.to || today(), days = ixNum('demandDays', 90), from = addDays(to, -(days - 1)), b = F.b || '';
  const sm = stockMap(b), inc = incomingMap({ b }), res = ixReserved(b), z = ixNum('serviceZ', 1.65), oc = ixNum('orderCost', 100), hc = ixNum('holdPct', 25) / 100;
  const lead0 = num(S.settings.leadDays ?? 14), stale = num(S.settings.staleDays) || 180;
  const wk = {}, tot = {}, last = {};
  for (const x of S.moves) {
    if (!(x.qty < 0 && SALE_OUT.includes(x.refType)) || (b && x.branch !== b)) continue;
    if (!last[x.itemId] || x.date > last[x.itemId]) last[x.itemId] = x.date;
    if (x.date < from || x.date > to) continue;
    const w = Math.min(Math.floor(daysBetween(from, x.date) / 7), Math.ceil(days / 7) - 1);
    (wk[x.itemId] || (wk[x.itemId] = Array(Math.ceil(days / 7)).fill(0)))[w] -= x.qty; tot[x.itemId] = (tot[x.itemId] || 0) - x.qty;
  }
  const rows = [];
  for (const it of S.items) {
    if (!isStock(it) || it.active === false || (F.dept && it.dept !== F.dept) || (F.item && it.id !== F.item)) continue;
    const q = r3(sm[it.id] || 0), rv = r3(res[it.id] || 0), incoming = r3(inc[it.id] || 0), avail = r3(q - rv), pos = r3(avail + incoming);
    if (!q && !tot[it.id] && !incoming) continue;
    const daily = (tot[it.id] || 0) / days, ws = wk[it.id] || [], wm = ws.length ? sum(ws, x => x) / ws.length : 0, wsd = ws.length ? Math.sqrt(sum(ws, x => (x - wm) ** 2) / ws.length) : 0;
    const lt = num(it.leadDays) || lead0, sdD = wsd / Math.sqrt(7), ss = r3(z * sdD * Math.sqrt(lt)), rop = r3(daily * lt + ss);
    const cost = num(it.lastCost || it.cost), H = cost * hc, D = daily * 365, eoq = H > 0 && D > 0 ? r3(Math.sqrt(2 * D * oc / H)) : 0;
    const cover = daily > 0 ? r2(avail / daily) : null, out = cover != null ? addDays(to, Math.floor(Math.max(0, cover))) : null;
    const need = pos <= rop && daily > 0 ? r3(Math.max(eoq, rop + ss - pos, 0)) : 0;
    const idle = last[it.id] ? daysBetween(last[it.id], to) : null, cls = daily <= 0 ? (q > 0 && (idle == null || idle >= stale) ? 'راكد' : 'بطيء جداً') : cover != null && cover <= 30 ? 'سريع' : cover != null && cover > 180 ? 'بطيء' : 'متوسط';
    rows.push({ it, id: it.id, code: it.code, name: it.name, dept: it.dept, unit: it.unit, q, rv, avail, incoming, pos, daily: r3(daily), sd: r3(sdD), lt, ss, rop, eoq, need, cover, out, risk: cover != null && cover < lt ? (avail <= 0 ? 'نافد' : 'سينفد قبل وصول التوريد') : '', cls, idle, cost, value: r2(q * num(it.cost)), saleValue: r2(q * num(it.price)) });
  }
  return rows;
}
/** إعادة توزيع البضاعة بين الفروع: فائض (تغطية > 120 يوماً) في فرع ونقص (تغطية < مدة التوريد) في فرع آخر */
function ixRebalance(F = {}) {
  const per = S.branches.map(b => ({ b, m: new Map(ixInventory({ ...F, b: b.id }).map(r => [r.id, r])) }));
  const out = [];
  for (const it of S.items) {
    if (!isStock(it)) continue;
    const short = per.map(p => ({ b: p.b, r: p.m.get(it.id) })).filter(x => x.r && x.r.daily > 0 && (x.r.cover ?? 0) < x.r.lt);
    const extra = per.map(p => ({ b: p.b, r: p.m.get(it.id) })).filter(x => x.r && x.r.avail > 0 && (x.r.daily <= 0 || x.r.cover > 120));
    for (const s of short) for (const e of extra) {
      if (e.b.id === s.b.id) continue;
      const give = r3(Math.min(e.r.avail - (e.r.daily * 60), s.r.rop + s.r.ss - s.r.pos)); if (give <= 0.0001) continue;
      out.push({ code: it.code, name: it.name, from: e.b.name, fromId: e.b.id, to: s.b.name, toId: s.b.id, qty: give, fromCover: e.r.cover, toCover: s.r.cover, v: r2(give * num(it.cost)) });
    }
  }
  return out.sort(by(r => r.v, true));
}

/* =========================== القسم 5: الرقابة ومنع الخسائر =========================== */
const IX_SEV = { 4: 'حرج', 3: 'مرتفع', 2: 'متوسط', 1: 'منخفض' };
const ixSevBy = (v, a = 500, b = 2000, c = 10000) => v >= c ? 4 : v >= b ? 3 : v >= a ? 2 : 1;
const ixCases = () => ixSet().cases || (ixSet().cases = {});
const IX_CST = { new: 'جديد', review: 'قيد المراجعة', ok: 'تمت المعالجة', dismiss: 'لا يستوجب إجراء' };
/** قواعد الرقابة: كل نتيجة واقعة تستوجب المراجعة (ليست اتهاماً) */
function ixControls(F) {
  const out = [], minM = typeof minMargin === 'function' ? minMargin() : 10, push = o => out.push({ ...o, value: r2(o.value || 0), status: (ixCases()[o.key] || {}).st || 'new', note: (ixCases()[o.key] || {}).note || '' });
  const inPer = d => (!F.from || d >= F.from) && (!F.to || d <= F.to);
  for (const d of S.docs) {
    if (!inPer(d.date) || (F.b && d.branch !== F.b)) continue;
    if (d.type === 'inv' && live(d)) {
      const t = docTotals(d), sub = t.sub || 0;
      for (const l of d.lines || []) {
        const it = item(l.itemId); if (!it || !isStock(it) || l.gift || !num(l.qty)) continue;
        const unitNet = lineTotal(l) / num(l.qty) * (sub ? t.net / sub : 1 / (1 + vatRate())), cost = num(l.cost ?? it.cost); if (!(cost > 0)) continue;
        const m = unitNet ? (unitNet - cost) / unitNet * 100 : -100;
        if (unitNet < cost - 0.005) push({ key: 'below:' + d.id + ':' + l.itemId, rule: 'البيع بأقل من التكلفة (الحد الأدنى المعتمد)', date: d.date, user: userName(d.seller) || d.by || '', value: (cost - unitNet) * num(l.qty), ref: d.no, href: '#/doc/inv/' + d.id, sev: 3, detail: it.code + ' — سعر الوحدة الصافي ' + fmt(unitNet) + ' مقابل تكلفة ' + fmt(cost), action: 'مراجعة سبب السعر والاعتماد' });
        else if (m < minM) push({ key: 'lowm:' + d.id + ':' + l.itemId, rule: 'هامش ربح منخفض', date: d.date, user: userName(d.seller) || '', value: (unitNet * minM / 100 - (unitNet - cost)) * num(l.qty), ref: d.no, href: '#/doc/inv/' + d.id, sev: 1, detail: it.code + ' — الهامش ' + pct(m) + ' أقل من ' + pct(minM), action: 'مراجعة التسعير' });
      }
      const dp = sub ? (sum(d.lines || [], l => lineDisc(l)) + num(d.discount)) / (sub + sum(d.lines || [], l => lineDisc(l))) * 100 : 0, lim = ixNum('discMax', 15);
      if (dp > lim) push({ key: 'disc:' + d.id, rule: 'خصم مرتفع', date: d.date, user: userName(d.seller) || '', value: sum(d.lines || [], l => lineDisc(l)) + num(d.discount), ref: d.no, href: '#/doc/inv/' + d.id, sev: dp > lim * 2 ? 3 : 2, detail: 'نسبة الخصم ' + pct(dp) + (d.discApprovedBy ? ' — اعتمده ' + d.discApprovedBy : ' — بدون اعتماد مسجل'), action: d.discApprovedBy ? 'التحقق من مبرر الاعتماد' : 'مراجعة الخصم مع البائع' });
    }
    if (d.status === 'cancelled' && inPer((d.cancelledAt || d.date).slice(0, 10)) && ['inv', 'bill', 'rv', 'pv', 'sret', 'adj'].includes(d.type)) push({ key: 'cancel:' + d.id, rule: 'إلغاء مستند مرحّل', date: (d.cancelledAt || d.date).slice(0, 10), user: d.cancelledBy || '', value: docTotals(d).total || num(d.amount), ref: d.no, href: '#/doc/' + d.type + '/' + d.id, sev: ixSevBy(docTotals(d).total || num(d.amount)), detail: 'السبب: ' + (d.cancelReason || 'غير مذكور'), action: 'التحقق من مبرر الإلغاء' });
  }
  // تعديل الأسعار: خفض أكبر من 20% أو سعر تحت التكلفة
  for (const h of S.priceHist || []) {
    if (h.kind === 'cost' || !inPer(h.date)) continue; const drop = h.old ? (h.old - h.new) / h.old * 100 : 0, it = item(h.itemId) || {};
    if (drop >= ixNum('priceDrop', 20) || (num(h.cost) > 0 && h.new / (1 + vatRate()) < num(h.cost))) push({ key: 'price:' + h.id, rule: 'تعديل سعر صنف (خفض كبير أو تحت التكلفة)', date: h.date, user: h.by, value: 0, ref: it.code || '', href: '#/reports?r=i-card&item=' + h.itemId, sev: 2, detail: fmt(h.old) + ' ← ' + fmt(h.new) + (h.reason ? ' — ' + h.reason : ''), action: 'التأكد من اعتماد التعديل' });
  }
  // عكس القيود والقيود اليدوية الكبيرة
  for (const j of S.journals) {
    if (!inPer(j.date)) continue;
    if (j.reversalOf) { const o = S.journals.find(x => x.id === j.reversalOf); if (o && o.refType === 'mj') push({ key: 'rev:' + j.id, rule: 'عكس قيد يدوي', date: j.date, user: j.by, value: sum(j.lines, 'dr'), ref: o.no, href: '#/journals', sev: 2, detail: o.memo || '', action: 'مراجعة سبب العكس' }); }
    if (j.manual && sum(j.lines, 'dr') >= ixNum('mjBig', 10000)) push({ key: 'mj:' + j.id, rule: 'قيد يدوي بمبلغ كبير', date: j.date, user: j.by, value: sum(j.lines, 'dr'), ref: j.no, href: '#/journals', sev: 2, detail: j.memo || '', action: 'مراجعة المستندات المؤيدة' });
  }
  // خروج بضاعة بتجاوز عدم المطابقة + اختلاف الكمية بين المستند والصرف
  for (const g of S.gatePasses || []) {
    if (!inPer(g.date) || (F.b && g.branch !== F.b)) continue;
    if (g.force) push({ key: 'gpf:' + g.id, rule: 'خروج بضاعة بتجاوز عدم المطابقة', date: g.date, user: g.force.by, value: sum(g.lines || [], l => num(l.out) * num((item(l.itemId) || {}).cost)), ref: g.no, href: '#/exits', sev: 3, detail: g.force.reason || '', action: 'مطابقة البضاعة الخارجة بالمستند' });
    for (const l of g.lines || []) if (num(l.out) > 0 && !l.ok && !g.force) { const it = item(l.itemId) || {}; push({ key: 'gpm:' + g.id + ':' + l.itemId, rule: 'اختلاف الكمية بين المستند والصرف', date: g.date, user: g.by || '', value: Math.abs(num(l.out) - num(l.sc)) * num(it.cost), ref: g.no, href: '#/exits', sev: 2, detail: it.code + ' — المطلوب ' + l.out + ' والممسوح ' + num(l.sc), action: 'إعادة المطابقة' }); }
  }
  // فروقات الجرد
  for (const c of S.counts || []) {
    if (c.status !== 'posted' || !c.adjId || !inPer((c.postedAt || c.date || '').slice(0, 10))) continue;
    const v = sum(S.moves.filter(m => m.refType === 'adj' && m.refId === c.adjId), m => mval(m)), a = Math.abs(v);
    if (a > 0.5) push({ key: 'cnt:' + c.id, rule: 'فرق بين المخزون الفعلي والدفتري', date: (c.postedAt || c.date).slice(0, 10), user: c.postedBy || '', value: a, ref: c.adjNo || c.no || '', href: '#/reports?r=k-var', sev: ixSevBy(a), detail: (v < 0 ? 'عجز ' : 'زيادة ') + money(a), action: 'تحليل أسباب الفرق ومعالجته' });
  }
  // المصروفات غير المعتادة
  try { for (const r of REPORTS.find(x => x.id === 'ex-unusual').run({ from: F.from || monthOf(today()) + '-01', to: F.to || today(), b: F.b, n: '200' }).rows) push({ key: 'exp:' + (F.from || '') + ':' + r.label, rule: 'مصروف غير معتاد', date: F.to || today(), user: '', value: Math.max(0, r.amount - r.base), ref: r.bigRef.split(' · ')[0], href: '#/reports?r=ex-unusual', sev: ixSevBy(r.amount - r.base), detail: r.label + ' — ' + r.ratio + ' من المعتاد', action: 'مراجعة المصروف ومستنداته' }); } catch (e) { console.warn(e); }
  // تكرار الإرجاع: عميل له 3 مرتجعات فأكثر في الفترة
  const rc = {}; for (const d of docsOf('sret', d => live(d) && inPer(d.date) && (!F.b || d.branch === F.b))) (rc[d.partner] || (rc[d.partner] = [])).push(d);
  for (const [p, ds] of Object.entries(rc)) if (ds.length >= ixNum('retRepeat', 3)) push({ key: 'ret:' + p + ':' + (F.from || ''), rule: 'تكرار عمليات الإرجاع', date: ds[ds.length - 1].date, user: [...new Set(ds.map(d => userName(d.by) || d.by || '').filter(Boolean))].join('، '), value: sum(ds, d => docTotals(d).total), ref: ds.map(d => d.no).join('، '), href: '#/reports?r=acc-cust-stmt&customer=' + p, sev: 2, detail: (cust(p) || {}).name + ' — ' + ds.length + ' مرتجعات', action: 'مراجعة أسباب الإرجاع' });
  // تأخر التحصيل: أكثر من 60 يوماً
  try { for (const r of collRows({ from: '', to: F.to || today(), b: F.b }).filter(r => r.over > 0.004 && r.days > 60)) push({ key: 'late:' + r.id + ':' + monthOf(F.to || today()), rule: 'تأخر التحصيل', date: F.to || today(), user: '', value: r.over, ref: r.name, href: '#/reports?r=acc-cust-stmt&customer=' + r.id, sev: r.days > 120 ? 3 : 2, detail: 'متأخر ' + r.days + ' يوماً', action: 'متابعة التحصيل مع العميل' }); } catch (e) { console.warn(e); }
  // عمليات خارج الصلاحية أو فترة مقفلة أو دخول فاشل
  for (const l of S.log || []) { if (!inPer((l.at || '').slice(0, 10))) continue; if (/مرفوض|محاولة دخول فاشلة|بدون صلاحية|رفض الخادم/.test(l.action)) push({ key: 'log:' + (l.id || l.at + l.action), rule: 'عملية خارج الصلاحية أو مرفوضة', date: l.at.slice(0, 10), user: l.user, value: 0, ref: '', href: '#/reports?r=d-log', sev: /دخول/.test(l.action) ? 2 : 1, detail: l.action + ' — ' + (l.detail || ''), action: 'التحقق من المستخدم' }); }
  return out.sort((a, b) => b.sev - a.sev || b.value - a.value);
}
function ixSetCase(key, st, note) {
  if (!canX('ix_approve') && !canX('ix_ctrl')) throw new Error('بدون صلاحية');
  ixCases()[key] = { st, note: note || '', by: (me() || {}).name, at: new Date().toISOString() };
  logAct('معالجة تنبيه رقابي', key + ' ← ' + IX_CST[st], key); commit();
}

/* =========================== القسم 6: أداء الموظفين =========================== */
function ixEmployees(F) {
  const ls = saleLines(F), rs = retLines(F), m = {}, cost = canCost();
  const o = id => m[id] || (m[id] = { id, name: userName(id) || '—', gross: 0, disc: 0, net: 0, cost: 0, inv: new Set(), ret: 0, tot: 0, paid: 0, custs: new Set() });
  for (const l of ls) { const x = o(l.seller || ''); x.gross += l.total + l.disc; x.disc += l.disc; x.net += l.net; x.cost += l.cost; x.inv.add(l.doc.id); if (l.partner) x.custs.add(l.partner); }
  for (const x of Object.values(m)) for (const id of x.inv) { const d = S.docs.find(z => z.id === id); if (!d) continue; const t = docTotals(d).total; x.tot += t; x.paid += Math.min(t, invPaid(d)); }
  for (const r of rs) { const s = r.doc.seller || ((r.doc.srcId && S.docs.find(z => z.id === r.doc.srcId)) || {}).seller || ''; o(s).ret += r.net; }
  // العملاء المستقطبون: أول بيان بيع للعميل في تاريخ النظام كانت لهذا البائع وضمن الفترة
  const first = {}; for (const d of S.docs) if (d.type === 'inv' && live(d) && d.partner && cust(d.partner) && !/نقدي/.test((cust(d.partner) || {}).name || '')) { const f = first[d.partner]; if (!f || d.date < f.date) first[d.partner] = d; }
  const acq = {}; for (const d of Object.values(first)) if (inP(d.date, F) && inB(d.branch, F)) (acq[d.seller || ''] || (acq[d.seller || ''] = [])).push(d.partner);
  const tg = typeof visibleTargets === 'function' ? (() => { try { return S.targets || []; } catch (e) { return []; } })() : [];
  return Object.values(m).filter(x => x.inv.size || x.ret).map(x => {
    const e = typeof empOfUser === 'function' ? empOfUser(x.id) : null, gp = x.net - x.ret - x.cost;
    let tgt = 0, ach = 0; if (e) for (const t of tg) { if (t.scope !== 'emp' || t.emp !== e.id || t.metric === 'qty' || t.to < (F.from || '') || t.from > F.to) continue; try { const a = targetAch(t, F.to); tgt += num(t.value ?? t.target); ach += num((a.byEmp || {})[e.id] ?? a.ach); } catch (er) { } }
    const cb = e && typeof commBalance === 'function' ? commBalance(e.id, F.to) : null;
    return { id: x.id, name: x.name, n: x.inv.size, gross: r2(x.gross), disc: r2(x.disc), discP: x.gross ? r2(x.disc / x.gross * 100) : 0, net: r2(x.net), avg: x.inv.size ? r2(x.net / x.inv.size) : 0, ret: r2(x.ret), retP: x.net ? r2(x.ret / x.net * 100) : 0, gp: cost ? r2(gp) : '', gpm: cost && x.net ? r2(gp / x.net * 100) : '', coll: x.tot ? r2(x.paid / x.tot * 100) : 0, custs: x.custs.size, acq: (acq[x.id] || []).length, acqNames: (acq[x.id] || []).map(c => (cust(c) || {}).name).join('، '), target: r2(tgt), achP: tgt ? r2(ach / tgt * 100) : '', commDue: cb ? r2(cb.bal + cb.pend) : '', commPaid: cb ? cb.paid : '' };
  });
}
function ixEmpScore(rows) {
  const cost = canCost(), mx = k => Math.max(1e-9, ...rows.map(r => num(r[k])));
  const W = cost ? { net: 30, gp: 30, coll: 20, ret: 10, disc: 10 } : { net: 50, coll: 25, ret: 15, disc: 10 };
  for (const r of rows) r.score = r2(W.net * Math.max(0, r.net) / mx('net') + (cost ? W.gp * Math.max(0, r.gp) / mx('gp') : 0) + W.coll * r.coll / 100 + W.ret * Math.max(0, 1 - r.retP / 20) + W.disc * Math.max(0, 1 - r.discP / 20));
  rows.sort(by(r => r.score, true)); rows.forEach((r, i) => r.rank = i + 1); return W;
}

/* =========================== القسم 7: التنبؤ =========================== */
/** سلسلة شهرية فعلية لمؤشر (آخر n شهراً مكتملاً + الشهر الجاري) */
const IX_MET = {
  sales: ['صافي المبيعات', P => P.net, 'cost0'], gp: ['مجمل الربح', P => P.gp, 'cost'], np: ['صافي الربح', P => P.np, 'cost'], exp: ['المصروفات التشغيلية', P => r2(P.opex + P.otherExp), 'fin']
};
function ixSeries(metric, n = 24, b = '') {
  const cur = monthOf(today()), out = [], f = ixFirstDate();
  for (let k = n; k >= 1; k--) { const m = rpShiftM(cur + '-01', -k).slice(0, 7); if (f && m < monthOf(f)) continue; const P = pfRun({ from: m + '-01', to: mEnd(m), b }).P; out.push({ m, v: r2(IX_MET[metric][1](P)) }); }
  return out;
}
/** نموذج التنبؤ: يختار المنهجية حسب طول التاريخ، ويقيس الخطأ باختبار رجعي على آخر 3 أشهر */
function ixModel(ser) {
  const n = ser.length, v = ser.map(x => x.v);
  if (n < 3) return { ok: false, why: 'البيانات غير كافية: يلزم 3 أشهر مكتملة على الأقل (المتوفر ' + n + ')' };
  const lin = a => { const k = a.length, mx = (k - 1) / 2, my = sum(a, x => x) / k; let sxy = 0, sxx = 0; a.forEach((y, i) => { sxy += (i - mx) * (y - my); sxx += (i - mx) ** 2; }); const s = sxx ? sxy / sxx : 0; return { s, c: my - s * mx }; };
  const method = n >= 24 ? 'seas' : n >= 6 ? 'trend' : 'ma';
  const fit = (hist, step) => {
    const k = hist.length;
    if (method === 'ma') return sum(hist.slice(-3), x => x) / Math.min(3, k);
    const L0 = lin(hist.slice(-12)), base = L0.c + L0.s * (Math.min(12, k) - 1 + step);
    if (method === 'trend') return base;
    const avg = sum(hist.slice(-12), x => x) / 12, idx = avg ? hist[k - 12 + ((step - 1) % 12)] / avg : 1;   // مؤشر موسمي من نفس الشهر قبل سنة
    return base * (isFinite(idx) && idx > 0 ? idx : 1);
  };
  const errs = []; for (let h = 3; h >= 1; h--) { if (n - h < 3) continue; const pr = fit(v.slice(0, n - h), 1), ac = v[n - h]; if (Math.abs(ac) > 0.01) errs.push(Math.abs(pr - ac) / Math.abs(ac)); }
  const mape = errs.length ? r2(sum(errs, x => x) / errs.length * 100) : null;
  return { ok: true, method, label: { ma: 'متوسط متحرك لآخر 3 أشهر', trend: 'اتجاه خطي لآخر 12 شهراً (أو المتوفر)', seas: 'اتجاه خطي × مؤشر موسمي من نفس الشهر في السنة السابقة' }[method], mape, f: step => r2(fit(v, step)), n };
}
function ixForecast(metric, horizon = 3, b = '') {
  const ser = ixSeries(metric, 24, b), M = ixModel(ser), cur = monthOf(today());
  if (!M.ok) return { metric, name: IX_MET[metric][0], ser, ok: false, why: M.why };
  const rows = []; for (let s = 1; s <= horizon; s++) { const m = rpShiftM(cur + '-01', s - 1).slice(0, 7), v = M.f(s), e = M.mape != null ? Math.abs(v) * M.mape / 100 : null; rows.push({ m, v, lo: e != null ? r2(v - e) : null, hi: e != null ? r2(v + e) : null }); }
  return { metric, name: IX_MET[metric][0], ser, ok: true, method: M.label, mape: M.mape, conf: M.mape == null ? 'غير محدد' : M.mape <= 10 ? 'عالية' : M.mape <= 25 ? 'متوسطة' : 'منخفضة', rows, n: M.n };
}
/** أرشفة التوقعات لمقارنتها بالفعلي لاحقاً (مرة لكل شهر ومؤشر) */
function ixArchive(fc) {
  if (!fc.ok || !canX('ix_view')) return;
  const A = ixSet().fcArch || (ixSet().fcArch = []), r = fc.rows[0]; if (!r) return;
  if (A.some(a => a.metric === fc.metric && a.m === r.m)) return;
  A.push({ metric: fc.metric, m: r.m, v: r.v, lo: r.lo, hi: r.hi, method: fc.method, at: today() }); if (A.length > 240) A.splice(0, A.length - 240); commit();
}
function ixFcVsActual() {
  const cur = monthOf(today());
  return (ixSet().fcArch || []).filter(a => a.m < cur).map(a => { const P = pfRun({ from: a.m + '-01', to: mEnd(a.m) }).P, act = r2(IX_MET[a.metric][1](P)); return { ...a, name: IX_MET[a.metric][0], act, err: act ? r2((a.v - act) / Math.abs(act) * 100) : null, inRange: a.lo != null ? act >= a.lo && act <= a.hi : null }; });
}
/** توقع السيولة أسبوعياً: النقدية + المتحصلات المتوقعة − الالتزامات القادمة */
function ixCashForecast(weeks = 8) {
  const t = today(), cash = r2(sum(cashAccList(), a => accBalance(a, {}))), ob = obligations({ to: t });
  const inflow = {}; for (const d of docsOf('inv', d => live(d))) { const due = invDue(d); if (due <= 0.004) continue; const c = cust(d.partner) || {}, dd = d.dueDate || addDays(d.date, num(c.creditDays) || 0); const w = dd < t ? 0 : Math.floor(daysBetween(t, dd) / 7); if (w < weeks) inflow[w] = (inflow[w] || 0) + due; }
  const fs = ixForecast('sales', 1), weekly = fs.ok ? r2(fs.rows[0].v * (1 + vatRate()) / 4.33) : 0, cashShare = (() => { const A = fcRun({ from: addDays(t, -89), to: t }); return A.SL.net ? A.SL.cash / A.SL.net : 0; })();
  const out = []; let bal = cash;
  for (let w = 0; w < weeks; w++) {
    const s = addDays(t, w * 7), e = addDays(s, 6), outW = r2(sum(ob.filter(o => (w === 0 && o.due < s) || (o.due >= s && o.due <= e)), 'amount')), inW = r2((inflow[w] || 0) + weekly * cashShare);
    bal = r2(bal + inW - outW); out.push({ w: w + 1, from: s, to: e, inflow: inW, outflow: outW, bal, warn: bal < 0 });
  }
  return { cash, rows: out, salesBasis: fs.ok, cashShare: r2(cashShare * 100) };
}
/** الطلب الموسمي: مؤشر كل شهر = متوسط مبيعات الشهر ÷ المتوسط العام (من كامل التاريخ) */
function ixSeasonality(dept) {
  const m = Array(12).fill(0), seen = {};
  for (const l of saleLines({})) { if (dept && l.dept !== dept) continue; const k = +l.date.slice(5, 7) - 1; m[k] += l.net; seen[l.date.slice(0, 7)] = 1; }
  const yrs = Array(12).fill(0); Object.keys(seen).forEach(k => yrs[+k.slice(5, 7) - 1]++);
  const avgM = m.map((v, i) => yrs[i] ? v / yrs[i] : 0), mean = sum(avgM.filter(Boolean), x => x) / (avgM.filter(Boolean).length || 1);
  return { months: Object.keys(seen).length, rows: avgM.map((v, i) => ({ m: FC_GM ? FC_GM[i] : String(i + 1), avg: r2(v), idx: mean && v ? r2(v / mean * 100) : null, years: yrs[i] })) };
}

/* =========================== القسم 8: الإنذار المبكر =========================== */
function ixWarnings(b = '') {
  const t = today(), d0 = monthOf(t) + '-01', el = daysBetween(d0, t) + 1, out = [], add = (lvl, k, why, cur, base, per, act, href) => out.push({ lvl, sev: IX_SEV[lvl], k, why, cur, base, per, act, href });
  if (ixHistMonths() < 2) return { ok: false, why: 'البيانات غير كافية: الإنذار المبكر يحتاج شهرين من الحركة على الأقل لبناء خط الأساس.', rows: [] };
  const P1 = fcRun({ from: d0, to: t, b }), base = [1, 2, 3].map(k => { const s = rpShiftM(d0, -k); return fcRun({ from: s, to: addDays(s, el - 1) < mEnd(s.slice(0, 7)) ? addDays(s, el - 1) : mEnd(s.slice(0, 7)), b }); });
  const avg = f => sum(base, f) / base.length, chg = (a, b2) => b2 ? (a - b2) / Math.abs(b2) * 100 : null, per = 'من ' + d0 + ' (' + el + ' يوماً) مقابل متوسط نفس الأيام في الأشهر الثلاثة السابقة';
  const lv = (p, a, b2, c) => p <= -c ? 4 : p <= -b2 ? 3 : p <= -a ? 2 : 0;
  const s1 = P1.SL.net, s0 = avg(x => x.SL.net), cs = chg(s1, s0); if (cs != null && lv(cs, 15, 30, 50)) add(lv(cs, 15, 30, 50), 'انخفاض المبيعات', 'صافي المبيعات ' + money(s1) + ' مقابل ' + money(s0) + ' (' + fmt(cs, 1) + '%)', s1, s0, per, 'تحليل المبيعات حسب المجموعة والبائع والعميل لمعرفة مصدر الانخفاض', '#/fincmp?t=sales');
  if (canCost()) { const g1 = P1.P.gpm, g0 = avg(x => x.P.gpm), d = g1 - g0; if (s1 > 0 && d <= -3) add(d <= -10 ? 4 : d <= -6 ? 3 : 2, 'انخفاض هامش الربح', 'هامش المجمل ' + pct(g1) + ' مقابل ' + pct(g0), g1, g0, per, 'مراجعة الأصناف منخفضة الهامش والخصومات وأسعار الشراء', '#/reports?r=q-belowmargin'); }
  if (canX('rp_fin')) {
    const e1 = P1.EX.total, e0 = avg(x => x.EX.total), ce = chg(e1, e0); if (ce != null && ce >= 20) add(ce >= 60 ? 4 : ce >= 40 ? 3 : 2, 'زيادة المصروفات', 'المصروفات ' + money(e1) + ' مقابل ' + money(e0) + ' (+' + fmt(ce, 1) + '%)', e1, e0, per, 'مراجعة تقرير المصروفات غير المعتادة', '#/reports?r=ex-unusual');
    const cr = collRows({ from: d0, to: t, b }), bs = sum(cr, r => r.open + r.sales - r.ret), cl = bs ? sum(cr, 'coll') / bs * 100 : null;
    const pm = rpShiftM(d0, -1), cr0 = collRows({ from: pm, to: mEnd(pm.slice(0, 7)), b }), bs0 = sum(cr0, r => r.open + r.sales - r.ret), cl0 = bs0 ? sum(cr0, 'coll') / bs0 * 100 : null;
    if (cl != null && cl0 != null && cl0 - cl >= 10) add(cl0 - cl >= 30 ? 3 : 2, 'تراجع التحصيل', 'نسبة التحصيل ' + pct(cl) + ' مقابل ' + pct(cl0) + ' الشهر السابق', cl, cl0, 'الشهر الحالي مقابل السابق', 'متابعة العملاء المتأخرين', '#/reports?r=ar-default');
    const ar1 = accBalance(L('ar'), { to: t, branch: b || undefined }), ar0 = accBalance(L('ar'), { to: addDays(d0, -1), branch: b || undefined }), ca = chg(ar1, ar0); if (ca != null && ca >= 25 && ar1 > 1000) add(ca >= 60 ? 3 : 2, 'ارتفاع المديونية', 'أرصدة العملاء ' + money(ar1) + ' مقابل ' + money(ar0) + ' أول الشهر', ar1, ar0, 'منذ أول الشهر', 'مراجعة حدود الائتمان والتحصيل', '#/reports?r=ar-coll');
    const W = ixWorkingCap(t, b), ob30 = sum(obligations({ to: t, b }).filter(o => daysBetween(t, o.due) <= 30), 'amount');
    if (ob30 > 0 && W.cash < ob30) add(W.cash < ob30 * 0.5 ? 4 : 3, 'نقص السيولة', 'النقدية ' + money(W.cash) + ' أقل من التزامات 30 يوماً ' + money(ob30), W.cash, ob30, 'الثلاثين يوماً القادمة', 'جدولة السداد وتسريع التحصيل', '#/reports?r=cf-oblig');
  }
  const inv = ixInventory({ b }), sv = sum(inv.filter(r => r.cls === 'راكد'), 'value'), tv = sum(inv, 'value') || 1, sp = sv / tv * 100;
  if (canCost() && sp >= 30) add(sp >= 50 ? 3 : 2, 'ارتفاع المخزون الراكد', 'الراكد ' + money(sv) + ' = ' + pct(sp) + ' من قيمة المخزون', sv, tv, 'حتى اليوم (ركود ' + (num(S.settings.staleDays) || 180) + ' يوماً)', 'تصفية الراكد وإيقاف شرائه', '#/intel?t=inv');
  const w1 = ixWaste({ from: d0, to: t, b }), w0 = ixWaste({ from: rpShiftM(d0, -3), to: addDays(d0, -1), b });
  if (w1.rows.length && w1.mean > Math.max(w0.mean * 1.5, w1.lim)) add(3, 'زيادة الهدر', 'متوسط الهدر ' + pct(w1.mean) + ' مقابل ' + pct(w0.mean), w1.mean, w0.mean, 'الشهر الحالي مقابل 3 أشهر سابقة', 'مراجعة عمليات القص حسب الموظف والصنف', '#/intel?t=furn');
  const r1 = P1.SL.ret, r0 = avg(x => x.SL.ret), rp1 = s1 ? r1 / (s1 + r1) * 100 : 0, rp0 = avg(x => x.SL.net + x.SL.ret ? x.SL.ret / (x.SL.net + x.SL.ret) * 100 : 0);
  if (r1 > 0 && rp1 - rp0 >= 3) add(rp1 - rp0 >= 10 ? 3 : 2, 'زيادة المرتجعات', 'نسبة المرتجعات ' + pct(rp1) + ' مقابل ' + pct(rp0), r1, r0, per, 'مراجعة أسباب الإرجاع والأصناف المرتجعة', '#/reports?r=s-returns');
  const sellers = new Set(saleLines({ from: d0, to: t, b }).map(l => l.seller)).size, prod1 = sellers ? s1 / sellers : 0, prod0 = avg(x => x.SL.net) / Math.max(1, sellers);
  if (sellers && prod0 && chg(prod1, prod0) <= -25) add(2, 'انخفاض إنتاجية الموظفين', 'صافي المبيعات لكل بائع ' + money(prod1) + ' مقابل ' + money(prod0), prod1, prod0, per, 'مراجعة أداء الموظفين والأهداف', '#/intel?t=emp');
  return { ok: true, rows: out.sort((a, b2) => b2.lvl - a.lvl) };
}

/* =========================== القسم 11: التوصيات =========================== */
const ixRecSt = () => ixSet().recs || (ixSet().recs = {});
const IX_RST = { new: 'مقترحة', approved: 'معتمدة', done: 'منفذة', rejected: 'مرفوضة' };
function ixRecommend(b = '') {
  const t = today(), out = [], add = o => out.push({ ...o, impact: r2(o.impact || 0), status: (ixRecSt()[o.key] || {}).st || 'new', by: (ixRecSt()[o.key] || {}).by || '' });
  const inv = ixInventory({ b }), cost = canCost();
  const buy = inv.filter(r => r.need > 0); if (buy.length) add({ key: 'buy:' + t.slice(0, 7), pr: buy.some(r => r.risk) ? 4 : 3, problem: buy.length + ' صنفاً وصل لنقطة إعادة الطلب', evidence: buy.slice(0, 5).map(r => r.code + ': متاح ' + r.avail + '، تغطية ' + (r.cover ?? '—') + ' يوم، نقطة الطلب ' + r.rop).join(' · '), impact: sum(buy, r => r.need * r.cost), impactT: 'قيمة الشراء المقترحة', action: 'إنشاء أوامر شراء مسودة بالكميات المقترحة بعد المراجعة', owner: 'المشتريات', href: '#/intel?t=inv' });
  const st = inv.filter(r => r.cls === 'راكد' && r.value > 0); if (st.length && cost) add({ key: 'stale:' + t.slice(0, 7), pr: 2, problem: st.length + ' صنفاً راكداً بقيمة ' + money(sum(st, 'value')), evidence: st.sort(by(r => r.value, true)).slice(0, 5).map(r => r.code + ' ' + money(r.value)).join(' · '), impact: sum(st, 'value'), impactT: 'رأس مال مجمّد', action: 'إيقاف شرائها مؤقتاً وعرضها في التصفية', owner: 'المشتريات والمبيعات', href: '#/intel?t=inv' });
  if (cost) { const lm = ixPatterns({ from: addDays(t, -89), to: t, b }).filter(r => r.net > 500 && r.gpm < (typeof minMargin === 'function' ? minMargin() : 10)); if (lm.length) add({ key: 'margin:' + t.slice(0, 7), pr: 3, problem: lm.length + ' رقم صنف بهامش أقل من المستهدف', evidence: lm.slice(0, 5).map(r => r.label + ' ' + pct(r.gpm)).join(' · '), impact: sum(lm, r => r.net * ((typeof minMargin === 'function' ? minMargin() : 10) - r.gpm) / 100), impactT: 'الربح الإضافي لو وصل الهامش للمستهدف (90 يوماً)', action: 'مراجعة أسعار البيع أو تكلفة الشراء', owner: 'الإدارة والتسعير', href: '#/reports?r=q-belowmargin' }); }
  if (canX('rp_fin')) {
    try { const ux = REPORTS.find(x => x.id === 'ex-unusual').run({ from: monthOf(t) + '-01', to: t, b, n: '150' }).rows; if (ux.length) add({ key: 'exp:' + t.slice(0, 7), pr: 2, problem: ux.length + ' حساب مصروف تجاوز معدله المعتاد', evidence: ux.slice(0, 5).map(r => r.label + ' ' + r.ratio).join(' · '), impact: sum(ux, r => Math.max(0, r.amount - r.base)), impactT: 'الزيادة عن المعتاد', action: 'مراجعة المصروفات ومستنداتها', owner: 'المحاسب', href: '#/reports?r=ex-unusual' }); } catch (e) { }
    const late = collRows({ from: '', to: t, b }).filter(r => r.over > 0.004 && r.days >= 30); if (late.length) add({ key: 'late:' + t.slice(0, 7), pr: late.some(r => r.days > 90) ? 4 : 3, problem: late.length + ' عميلاً متأخراً في السداد', evidence: late.sort(by(r => r.over, true)).slice(0, 5).map(r => r.name + ' ' + money(r.over) + ' (' + r.days + ' يوم)').join(' · '), impact: sum(late, 'over'), impactT: 'مبالغ متأخرة', action: 'متابعة التحصيل وإيقاف البيع الآجل للمتجاوزين', owner: 'المحاسب ومدير المبيعات', href: '#/reports?r=ar-default' });
  }
  if (canX('ix_ctrl')) { const cs = ixControls({ from: addDays(t, -29), to: t, b }); const dc = cs.filter(c => c.rule === 'خصم مرتفع' && c.status === 'new'); if (dc.length) add({ key: 'disc:' + t.slice(0, 7), pr: 2, problem: dc.length + ' بيان بيع بخصم مرتفع خلال 30 يوماً', evidence: dc.slice(0, 5).map(c => c.ref + ' ' + c.detail).join(' · '), impact: sum(dc, 'value'), impactT: 'قيمة الخصومات', action: 'مراجعة الخصومات مع البائعين وحدود الخصم', owner: 'مدير المبيعات', href: '#/intel?t=ctrl' });
    const cv = cs.filter(c => c.rule.startsWith('فرق بين المخزون')); if (cv.length) add({ key: 'count:' + t.slice(0, 7), pr: 3, problem: cv.length + ' جرد بفروقات', evidence: cv.slice(0, 5).map(c => c.ref + ' ' + c.detail).join(' · '), impact: sum(cv, 'value'), impactT: 'قيمة الفروقات', action: 'تحليل أسباب الفروقات ومعالجتها وإعادة جرد الأصناف A', owner: 'أمين المستودع والمحاسب', href: '#/intel?t=ctrl' }); }
  const rb = ixRebalance({ b: '' }); if (rb.length && S.branches.length > 1) add({ key: 'rebal:' + t.slice(0, 7), pr: 2, problem: rb.length + ' فرصة لنقل بضاعة من فرع فائض إلى فرع ناقص', evidence: rb.slice(0, 5).map(r => r.code + ': ' + r.qty + ' من ' + r.from + ' إلى ' + r.to).join(' · '), impact: sum(rb, 'v'), impactT: 'قيمة البضاعة المنقولة بدل الشراء', action: 'إنشاء سندات تحويل بعد المراجعة', owner: 'أمين المستودع', href: '#/intel?t=inv' });
  return out.sort((a, b2) => b2.pr - a.pr || b2.impact - a.impact);
}
function ixSetRec(key, st) { if (!canX('ix_approve')) throw new Error('اعتماد التوصيات لصاحب الصلاحية فقط'); ixRecSt()[key] = { st, by: (me() || {}).name, at: new Date().toISOString() }; logAct('توصية: ' + IX_RST[st], key, key); commit(); }

/* =========================== القسم 1: خريطة مصادر البيانات =========================== */
const IX_MAP = [
  ['صافي المبيعات', 'S.docs (inv, sret) + S.journals', 'إجمالي المبيعات بدون ضريبة − الخصومات − المرتجعات'],
  ['تكلفة المبيعات', 'S.moves (inv, dn, sret) + قيود 51/52/53', 'الكمية × تكلفة الحركة (متوسط مرجّح) + فروقات أسعار الشراء + التركيب المباشر'],
  ['مجمل / صافي الربح', 'pfRun على القيود والمستندات', 'صافي المبيعات − تكلفة المبيعات − المصروفات (6، 7) ± الإيرادات الأخرى − الزكاة'],
  ['نقطة التعادل', 'pfRun + قيود المصروفات', 'التكاليف الثابتة ÷ (هامش المساهمة ÷ صافي المبيعات)؛ هامش الأمان = (المبيعات − التعادل) ÷ المبيعات'],
  ['رأس المال العامل', 'أرصدة الحسابات 11 و21', 'الأصول المتداولة − الخصوم المتداولة؛ التداول = 11 ÷ 21؛ السريعة = (11 − المخزون) ÷ 21'],
  ['دورة النقد', 'حساب العملاء/الموردين + تكلفة المبيعات (90 يوماً)', 'DSO + DIO − DPO'],
  ['ربحية الرول', 'S.rolls + S.moves(rollId) + سطور بيانات البيع بالرول', 'إيراد سطور الرول الصافي − تكلفة الصادر منه؛ الهدر من تسويات «هدر قص»'],
  ['الهدر', 'S.docs adj بحقل cut', 'الهدر ÷ (المقصوص + الهدر) × 100؛ غير طبيعي إذا تجاوز الحد أو المتوسط + انحرافين معياريين'],
  ['النقشة واللون', 'رقم الصنف (الموديل) ولون الصنف + سطور المبيعات', 'تجميع المبيعات والربح والمخزون بالنقشة أو اللون'],
  ['إعادة الطلب', 'S.moves (صادر البيع 90 يوماً) + أوامر الشراء + المحجوز', 'نقطة الطلب = الطلب اليومي × مدة التوريد + مخزون الأمان (z × σ × √المدة)؛ EOQ = √(2DS/H)'],
  ['الرقابة', 'S.docs + S.priceHist + S.journals + S.gatePasses + S.counts + S.log', 'قواعد ثابتة بحدود قابلة للتعديل — وقائع للمراجعة وليست اتهاماً'],
  ['أداء الموظف', 'سطور المبيعات + المرتجعات + المدفوع + الأهداف + العمولات', 'الدرجة = مبيعات 30 + ربح 30 + تحصيل 20 + مرتجعات 10 + خصومات 10'],
  ['التنبؤ', 'سلسلة شهرية من pfRun', '3–5 أشهر: متوسط متحرك؛ 6–23: اتجاه خطي؛ 24+: اتجاه × موسمية؛ الخطأ MAPE من اختبار رجعي'],
  ['الإنذار المبكر', 'fcRun للشهر الجاري ومتوسط 3 أشهر لنفس الأيام', 'حدود نسبية للتغير تحدد الدرجة: حرج/مرتفع/متوسط/منخفض'],
  ['التوصيات', 'نتائج المحركات أعلاه', 'لا تُنفذ إلا باعتماد صاحب الصلاحية']
];
