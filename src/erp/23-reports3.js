/* ===================== المرحلة 5 (أ): تقارير المخزون والجرد والرقابة والتقييم والمشتريات ===================== */
/** تطوير تقرير موجود مع الإبقاء على رمزه، أو إضافته إذا غير موجود */
function RU(id, cat, t, run, o = {}) {
  const r = REPORTS.find(x => x.id === id);
  if (!r) return R(id, cat, t, run, o);
  Object.assign(r, { t, run, f: o.f || [], asOf: !!o.asOf, cost: !!o.cost, fn: o.fn, nd: o.nd, ft: o.ft, opts: o.opts, upgraded: true });
}
const SALE_OUT = ['inv', 'dn'];
const itemLbl = it => (it.code || '') + ' ' + (it.name || '');
/** الرصيد والقيمة لكل صنف حتى تاريخ */
function balMap(F, to = F.to) {
  const m = {};
  for (const x of S.moves) { if (to && x.date > to) continue; if (!inB(x.branch, F)) continue; const o = m[x.itemId] || (m[x.itemId] = { q: 0, v: 0 }); o.q += x.qty; o.v += mval(x); }
  for (const o of Object.values(m)) { o.q = r3(o.q); o.v = r2(o.v); }
  return m;
}
/** الصادر بالبيع في الفترة لكل صنف: الكمية، المرات، القيمة بالتكلفة، آخر تاريخ */
function outMap(F, from = F.from, to = F.to) {
  const m = {};
  for (const x of S.moves) { if (!(x.qty < 0 && SALE_OUT.includes(x.refType)) || !inB(x.branch, F) || (from && x.date < from) || (to && x.date > to)) continue; const o = m[x.itemId] || (m[x.itemId] = { q: 0, n: 0, v: 0, last: '' }); o.q = r3(o.q - x.qty); o.n++; o.v = r2(o.v - mval(x)); if (x.date > o.last) o.last = x.date; }
  return m;
}
/** الوارد المنتظر: أوامر شراء مؤكدة لم تُستلم + تحويلات في الطريق للفرع */
function incomingMap(F) {
  const m = {};
  for (const d of docsOf('po', d => d.status === 'confirmed' && inB(d.branch, F))) d.lines.forEach((l, i) => { const r = num(l.qty) - consumed(d.id, i, ['grn', 'bill']); if (r > 0) m[l.itemId] = r3((m[l.itemId] || 0) + r); });
  for (const d of docsOf('trf', d => d.status === 'sent' && (!F.b || d.toBranch === F.b))) for (const l of d.lines) m[l.itemId] = r3((m[l.itemId] || 0) + num(l.qty));
  return m;
}
const stockItems = F => S.items.filter(i => isStock(i) && (!F.dept || i.dept === F.dept) && (!F.item || i.id === F.item) && (!F.prod || prodOf(i) === F.prod));
const yearAgo = to => addDays(to || today(), -365);

/* ---------- أرصدة المخزون ---------- */
RU('i-balance', 'المخزون', 'الرصيد في تاريخ (الكمية والقيمة وحساب المخزون)', F => {
  const bm = balMap(F), acc = F.account;
  const rows = stockItems(F).map(i => { const b = bm[i.id] || { q: 0, v: 0 }; return { code: i.code, name: i.name, dept: i.dept, acc: DL(i.dept, 'inv'), unit: i.unit, q: b.q, avg: b.q ? r2(b.v / b.q) : num(i.cost), v: b.v }; }).filter(r => (Math.abs(r.q) > 0.0001 || Math.abs(r.v) > 0.004) && (!acc || r.acc === acc));
  return { kpis: [{ t: 'أصناف برصيد', v: rows.length }, { t: 'القيمة', v: money(sum(rows, 'v')) }], cols: [C('code', 'الرقم'), C('name', 'الصنف'), C('dept', 'المجموعة'), C('acc', 'حساب المخزون'), C('unit', 'الوحدة'), C('q', 'الكمية', 'num'), C('avg', 'متوسط التكلفة', 'money'), C('v', 'القيمة', 'money')], rows, total: { q: r3(sum(rows, 'q')), v: r2(sum(rows, 'v')) }, note: 'الرصيد = مجموع الحركات حتى نهاية التاريخ المختار (كما كان في ذاك اليوم). القيمة = Σ(الكمية × تكلفة الحركة) + تعديلات القيمة.' };
}, { f: ['dept', 'account'], asOf: 1, cost: 1 });
RU('i-reserved', 'المخزون', 'الرصيد المتاح للبيع (الفعلي − المحجوز + الوارد)', F => {
  const res = {}, rres = {}, inc = incomingMap(F);
  for (const d of docsOf('so', d => live(d) && inB(d.branch, F))) d.lines.forEach((l, i) => { const rem = num(l.qty) - consumed(d.id, i, ['dn', 'inv']); if (rem > 0) res[l.itemId] = r3((res[l.itemId] || 0) + rem); });
  for (const r of S.rolls) if (resActive(r) && !r.res.soId && inB(r.branch, F)) rres[r.itemId] = r3((rres[r.itemId] || 0) + rollRemaining(r.id));
  const ids = new Set([...Object.keys(res), ...Object.keys(rres), ...stockItems(F).filter(i => stockQty(i.id, F.b || undefined) > 0).map(i => i.id)]);
  const rows = [...ids].map(id => { const it = item(id) || {}; const have = stockQty(id, F.b || undefined), r = r3((res[id] || 0) + (rres[id] || 0)); return { code: it.code, name: it.name, have, so: res[id] || 0, rr: rres[id] || 0, inc: inc[id] || 0, free: r3(have - r), fut: r3(have - r + (inc[id] || 0)) }; }).filter(r => r.have || r.so || r.rr).sort(by(r => r.free));
  const neg = rows.filter(r => r.free < 0).length;
  return { kpis: [{ t: 'أصناف', v: rows.length }, { t: 'محجوز أكثر من الرصيد', v: neg, cls: neg ? 'bad' : 'ok' }], cols: [C('code', 'الرقم'), C('name', 'الصنف'), C('have', 'الفعلي', 'num'), C('so', 'محجوز لأوامر البيع', 'num'), C('rr', 'رولات محجوزة', 'num'), C('free', 'المتاح الآن', 'num'), C('inc', 'الوارد (شراء + تحويل)', 'num'), C('fut', 'المتاح بعد الوارد', 'num')], rows, note: 'المتاح = الفعلي − (كميات أوامر البيع غير المسلّمة + الرولات المحجوزة يدوياً). الوارد = أوامر شراء مؤكدة لم تُستلم + تحويلات في الطريق للفرع.' };
}, { f: ['dept'] });
RU('i-belowmin', 'المخزون', 'الأصناف تحت نقطة إعادة الطلب (والكمية المقترحة)', F => {
  const inc = incomingMap(F), sp = S.settings.safetyDays ?? 7;
  const rows = stockItems(F).filter(i => num(i.minQty) > 0).map(i => { const q = stockQty(i.id, F.b || undefined), mx = num(i.maxQty) || num(i.minQty) * 3, inq = inc[i.id] || 0; return { code: i.code, name: i.name, supp: (supp(i.supplierId) || {}).name || '', q, min: num(i.minQty), max: mx, inc: inq, sug: r3(Math.max(0, mx - (q + inq))) }; }).filter(r => r.q + r.inc < r.min).sort(by(r => r.supp + r.code));
  return { kpis: [{ t: 'تحت نقطة الطلب', v: rows.length, cls: rows.length ? 'warn' : 'ok' }], cols: [C('code', 'الرقم'), C('name', 'الصنف'), C('supp', 'المورد'), C('q', 'الرصيد', 'num'), C('min', 'الحد الأدنى', 'num'), C('max', 'الحد الأعلى', 'num'), C('inc', 'الوارد', 'num'), C('sug', 'الكمية المقترحة', 'num')], rows, note: 'المقترح = الحد الأعلى − (الرصيد + الوارد). الحد الأعلى من بطاقة الصنف، وإذا فاضي = 3 × الحد الأدنى. أيام الأمان ' + sp + '.' };
}, { f: ['dept', 'supplier'] });
R('i-overmax', 'المخزون', 'المخزون الزائد عن الحد الأعلى', F => {
  const bm = balMap(F);
  const rows = stockItems(F).filter(i => num(i.maxQty) > 0 || num(i.minQty) > 0).map(i => { const b = bm[i.id] || { q: 0, v: 0 }, mx = num(i.maxQty) || num(i.minQty) * 3, ex = r3(b.q - mx); return { code: i.code, name: i.name, dept: i.dept, q: b.q, max: mx, ex, val: r2(Math.max(0, ex) * (b.q ? b.v / b.q : num(i.cost))) }; }).filter(r => r.ex > 0.0001).sort(by(r => r.val, true));
  return { kpis: [{ t: 'أصناف زائدة', v: rows.length }, { t: 'قيمة الزائد', v: money(sum(rows, 'val')) }], cols: [C('code', 'الرقم'), C('name', 'الصنف'), C('dept', 'المجموعة'), C('q', 'الرصيد', 'num'), C('max', 'الحد الأعلى', 'num'), C('ex', 'الزائد', 'num'), C('val', 'قيمة الزائد', 'money')], rows, total: { val: r2(sum(rows, 'val')) }, note: 'الزائد = (الرصيد − الحد الأعلى) × متوسط التكلفة. رأس مال محجوز يمكن تصريفه بعرض أو تحويله لفرع يحتاجه.' };
}, { f: ['dept'], asOf: 1, cost: 1 });
RU('i-salevalue', 'المخزون', 'المخزون بسعر البيع والربح المتوقع', F => {
  const vat = 1 + vatRate(), m = {};
  for (const i of stockItems(F)) { const q = stockQty(i.id, F.b || undefined); if (q <= 0.0001) continue; const o = m[i.dept || '—'] || (m[i.dept || '—'] = { dept: i.dept || '—', n: 0, sale: 0, cost: 0 }); o.n++; o.sale = r2(o.sale + q * num(i.price) / vat); o.cost = r2(o.cost + q * num(i.cost)); }
  const rows = Object.values(m).map(o => ({ ...o, pr: r2(o.sale - o.cost), mg: o.sale ? r2((o.sale - o.cost) / o.sale * 100) : 0 })).sort(by(r => r.pr, true));
  return { kpis: [{ t: 'قيمة البيع قبل الضريبة', v: money(sum(rows, 'sale')) }, { t: 'الربح المتوقع', v: money(sum(rows, 'pr')) }], cols: [C('dept', 'المجموعة'), C('n', 'أصناف', 'num'), C('sale', 'قيمة البيع (قبل الضريبة)', 'money'), C('cost', 'التكلفة', 'money'), C('pr', 'الربح المتوقع', 'money'), C('mg', 'الهامش %', 'num')], rows, total: { sale: r2(sum(rows, 'sale')), cost: r2(sum(rows, 'cost')), pr: r2(sum(rows, 'pr')) }, note: 'الربح = (السعر ÷ ' + vat + ' − التكلفة) × الكمية، بسعر القطاعي الحالي.' };
}, { f: ['dept'], cost: 1 });
R('i-oos-demand', 'المخزون', 'الأصناف النافدة وعليها طلب', F => {
  const om = outMap(F, addDays(F.to || today(), -90), F.to || today());
  const rows = stockItems(F).filter(i => stockQty(i.id, F.b || undefined) <= 0.0001 && om[i.id]).map(i => { const lb = S.moves.filter(m => m.itemId === i.id && m.qty > 0 && ['grn', 'bill', 'ob'].includes(m.refType)).sort(by(m => m.date, true))[0]; return { code: i.code, name: i.name, last: om[i.id].last, q90: om[i.id].q, n: om[i.id].n, lb: lb ? lb.date : '', supp: (supp(i.supplierId) || {}).name || '' }; }).sort(by(r => r.q90, true));
  return { kpis: [{ t: 'نافد وعليه طلب', v: rows.length, cls: rows.length ? 'bad' : 'ok' }], cols: [C('code', 'الرقم'), C('name', 'الصنف'), C('last', 'آخر بيع'), C('q90', 'مبيعات 90 يوم', 'num'), C('n', 'مرات البيع', 'num'), C('lb', 'آخر شراء'), C('supp', 'المورد')], rows, note: 'الرصيد = صفر ومبيعات آخر 90 يوماً > 0 — مبيعات ضايعة، اطلبها أولاً.' };
}, { f: ['dept'] });

/* ---------- حركة الأصناف ---------- */
RU('i-card', 'المخزون', 'كرت الصنف (دفتر المخزون بالقيمة)', F => {
  if (!F.item) return { cols: [C('x', 'اختر الصنف من الفلتر')], rows: [], note: 'اختر صنفاً.' };
  const ms = S.moves.filter(m => m.itemId === F.item && inB(m.branch, F) && (!F.to || m.date <= F.to)).sort(by(m => m.date + m.at));
  let q = 0, v = 0; const rows = [];
  for (const m of ms) { q = r3(q + m.qty); v = r2(v + mval(m)); if (F.from && m.date < F.from) continue; rows.push({ date: m.date, doc: m.refNo, t: (DOC_TYPES[m.refType] || {}).t || (m.refType === 'cut' ? 'قص' : m.refType === 'rsplit' ? 'إعادة تقسيم' : m.refType), b: branchName(m.branch), roll: (roll(m.rollId) || {}).no || '', inq: m.qty > 0 ? m.qty : '', outq: m.qty < 0 ? -m.qty : '', bal: q, cost: m.cost, val: v }); }
  const open = rows.length ? r3(rows[0].bal - (rows[0].inq || 0) + (rows[0].outq || 0)) : q;
  return { kpis: [{ t: 'رصيد أول المدة', v: fmtQ(open) }, { t: 'رصيد آخر المدة', v: fmtQ(q) }, ...(canCost() ? [{ t: 'القيمة', v: money(v) }] : [])], cols: [C('date', 'التاريخ'), C('doc', 'المستند'), C('t', 'النوع'), C('b', 'الفرع'), C('roll', 'الرول'), C('inq', 'وارد', 'num'), C('outq', 'صادر', 'num'), C('bal', 'الرصيد', 'num'), ...(canCost() ? [C('cost', 'التكلفة', 'money'), C('val', 'القيمة المتراكمة', 'money')] : [])], rows, note: 'الرصيد التراكمي = السابق + وارد − صادر. القيمة المتراكمة تظهر للمخوّلين بالتكلفة.' };
}, { f: ['item'] });
R('i-fast', 'المخزون', 'الأصناف الأسرع حركة', F => {
  const om = outMap(F);
  const rows = Object.entries(om).map(([id, o]) => { const it = item(id) || {}; return { code: it.code, name: it.name, dept: it.dept, n: o.n, q: o.q, v: o.v }; }).sort((a, b) => b.n - a.n || b.q - a.q).slice(0, 100).map((r, i) => ({ rk: i + 1, ...r }));
  return { cols: [C('rk', '#', 'num'), C('code', 'الرقم'), C('name', 'الصنف'), C('dept', 'المجموعة'), C('n', 'مرات الصرف', 'num'), C('q', 'الكمية', 'num'), ...(canCost() ? [C('v', 'القيمة بالتكلفة', 'money')] : [])], rows, note: 'ترتيب بعدد مرات الصرف بالبيع ثم الكمية (أعلى 100).' };
}, { f: ['dept'] });
RU('i-stale', 'المخزون', 'الأصناف بطيئة الحركة (لم تُصرف منذ X يوم)', F => {
  const days = num(F.days) || 90, lim = addDays(F.to || today(), -days), last = {};
  for (const m of S.moves) if (m.qty < 0 && SALE_OUT.includes(m.refType) && inB(m.branch, F) && (!last[m.itemId] || m.date > last[m.itemId])) last[m.itemId] = m.date;
  const bm = balMap(F);
  const rows = stockItems(F).filter(i => (bm[i.id] || {}).q > 0.0001 && (!last[i.id] || last[i.id] < lim)).map(i => ({ code: i.code, name: i.name, dept: i.dept, last: last[i.id] || 'لم يُبع', days: last[i.id] ? daysBetween(last[i.id], F.to || today()) : '', q: bm[i.id].q, v: bm[i.id].v })).sort(by(r => r.v, true));
  return { kpis: [{ t: 'أصناف راكدة', v: rows.length }, ...(canCost() ? [{ t: 'القيمة', v: money(sum(rows, 'v')) }] : [])], cols: [C('code', 'الرقم'), C('name', 'الصنف'), C('dept', 'المجموعة'), C('last', 'آخر صرف'), C('days', 'أيام', 'num'), C('q', 'الرصيد', 'num'), ...(canCost() ? [C('v', 'القيمة', 'money')] : [])], rows, total: { v: r2(sum(rows, 'v')) }, note: 'لم يُصرف بالبيع منذ ' + days + ' يوماً والرصيد > 0.' };
}, { f: ['dept', 'days'], asOf: 1 });
RU('i-transfers', 'المخزون', 'التحويلات وفروقات الاستلام', F => {
  const rows = docsOf('trf', d => live(d) && inP(d.date, F) && (inB(d.branch, F) || inB(d.toBranch, F))).map(d => { const sent = r3(sum(d.lines, l => num(l.qty))); const recv = d.status === 'received' ? r3(sum(S.moves.filter(m => m.refId === d.id && m.qty > 0), 'qty')) : 0; return { no: d.no, date: d.date, from: branchName(d.branch), to: branchName(d.toBranch), st: d.status === 'received' ? 'مستلم' : 'في الطريق', sent, recv, diff: d.status === 'received' ? r3(sent - recv) : '', val: r2(sum(d.lines, l => num(l.qty) * num(l.cost))), rcvAt: (d.receivedAt || '').slice(0, 10), days: d.status === 'received' ? daysBetween(d.date, (d.receivedAt || d.date).slice(0, 10)) : daysBetween(d.date, today()) }; });
  const open = rows.filter(r => r.st === 'في الطريق').length, df = rows.filter(r => r.diff).length;
  return { kpis: [{ t: 'تحويلات', v: rows.length }, { t: 'في الطريق', v: open, cls: open ? 'warn' : '' }, { t: 'بفرق استلام', v: df, cls: df ? 'bad' : 'ok' }], cols: [C('no', 'الرقم'), C('date', 'الإرسال'), C('from', 'من'), C('to', 'إلى'), C('st', 'الحالة'), C('sent', 'المرسل', 'num'), C('recv', 'المستلم', 'num'), C('diff', 'الفرق', 'num'), ...(canCost() ? [C('val', 'القيمة', 'money')] : []), C('rcvAt', 'الاستلام'), C('days', 'أيام', 'num')], rows, note: 'الفرق = الكمية المرسلة − المستلمة. «أيام» للمستلم = مدة الوصول، وللي في الطريق = عمره.' };
});
R('i-proj-issue', 'المخزون', 'صرف المواد للمشاريع والتركيب', F => {
  const rows = S.moves.filter(m => m.projectId && m.qty < 0 && inP(m.date, F) && inB(m.branch, F) && (!F.project || m.projectId === F.project)).map(m => { const it = item(m.itemId) || {}, p = S.projects.find(x => x.id === m.projectId) || {}; return { pj: p.name || '', date: m.date, doc: m.refNo, name: itemLbl(it), q: -m.qty, v: r2(-mval(m)) }; });
  return { kpis: [{ t: 'سطور', v: rows.length }, ...(canCost() ? [{ t: 'التكلفة', v: money(sum(rows, 'v')) }] : [])], cols: [C('pj', 'المشروع'), C('date', 'التاريخ'), C('doc', 'المستند'), C('name', 'الصنف'), C('q', 'الكمية', 'num'), ...(canCost() ? [C('v', 'التكلفة', 'money')] : [])], rows, total: { q: r3(sum(rows, 'q')), v: r2(sum(rows, 'v')) }, note: 'Σ الصرف المرتبط بالمشروع (المستندات اللي عليها مشروع).' };
}, { f: ['project'] });
R('i-ret-reason', 'المخزون', 'المرتجعات الواردة والصادرة حسب السبب', F => {
  const m = {};
  for (const [tp, k] of [['sret', 'مرتجع عميل'], ['pret', 'مرتجع لمورد']]) for (const d of docsOf(tp, d => live(d) && inP(d.date, F) && inB(d.branch, F))) { const key = k + '|' + (d.reason || '—'); const o = m[key] || (m[key] = { t: k, reason: d.reason || '—', n: 0, q: 0, v: 0 }); o.n++; o.q = r3(o.q + sum(d.lines, l => num(l.qty))); o.v = r2(o.v + docTotals(d).total); }
  const rows = Object.values(m).sort(by(r => r.v, true));
  return { cols: [C('t', 'النوع'), C('reason', 'السبب'), C('n', 'المستندات', 'num'), C('q', 'الكمية', 'num'), C('v', 'القيمة', 'money')], rows, total: { n: sum(rows, 'n'), v: r2(sum(rows, 'v')) }, note: 'تجميع بالسبب ونوع المرتجع. السبب المتكرر في مرتجعات العملاء يحتاج معالجة (قياس، عيب، توقعات).' };
});
R('k-manual-adj', 'الجرد والرقابة', 'التسويات والأرصدة الافتتاحية حسب المستخدم', F => {
  const rows = [...docsOf('adj', d => live(d) && inP(d.date, F) && inB(d.branch, F)), ...docsOf('ob', d => live(d) && inP(d.date, F) && inB(d.branch, F))].filter(d => !F.user || d.by === F.user).map(d => ({ no: d.no, date: d.date, t: DOC_TYPES[d.type].t, b: branchName(d.branch), reason: d.reason || '', q: r3(sum(d.lines, l => num(l.qty))), v: r2(sum(S.moves.filter(m => m.refId === d.id), m => mval(m))), by: d.by || '', ap: d.approvedBy || ((d.notes || '').match(/اعتمد (.+)$/) || [])[1] || '' })).sort(by(r => r.date, true));
  return { cols: [C('no', 'المستند'), C('date', 'التاريخ'), C('t', 'النوع'), C('b', 'الفرع'), C('reason', 'السبب'), C('q', 'الكمية', 'num'), ...(canCost() ? [C('v', 'القيمة', 'money')] : []), C('by', 'أدخله'), C('ap', 'المعتمد')], rows, total: { v: r2(sum(rows, 'v')) }, note: 'كل تسوية ورصيد افتتاحي ومن أدخله ومن اعتمده.' };
}, { f: ['user'] });

/* ---------- الجرد والمطابقة ---------- */
const countPick = F => { const t = String(F.text || '').trim().toUpperCase(); return t ? (S.counts || []).find(c => c.no.toUpperCase() === t) : (S.counts || []).slice().reverse().find(c => c.status !== 'cancelled' && inB(c.branch, F)); };
R('k-blind', 'الجرد والرقابة', 'قائمة الجرد للعد الأعمى', F => {
  const b = F.b || (S.branches.find(x => x.code === 'WH') || S.branches[0]).id;
  const rows = countSnapshot(b, F.dept, { zone: F.text }).sort(by(s => (s.loc || 'ZZZ') + (item(s.itemId) || {}).code)).map((s, i) => { const it = item(s.itemId) || {}; return { n: i + 1, loc: s.loc, code: it.code, name: it.name, roll: s.rollNo, unit: it.unit, cnt: '' }; });
  return { kpis: [{ t: 'الفرع', v: branchName(b) }, { t: 'سطور العد', v: rows.length }], cols: [C('n', '#', 'num'), C('loc', 'الموقع'), C('code', 'الرقم'), C('name', 'الصنف'), C('roll', 'الرول'), C('unit', 'الوحدة'), C('cnt', 'المعدود ............')], rows, note: 'تُطبع بدون الكميات الدفترية (عد أعمى). مرتبة بالموقع لتسهيل المرور على الرفوف.' };
}, { f: ['dept', 'text'], ft: 'المنطقة/الرف (اختياري)' });
R('k-freeze', 'الجرد والرقابة', 'تجميد أرصدة الجرد', F => {
  const c = countPick(F); if (!c) return { cols: [C('x', 'لا توجد جلسة جرد')], rows: [], note: '' };
  const after = S.moves.filter(m => m.branch === c.branch && m.at > c.createdAt && c.snap.some(s => s.itemId === m.itemId)).length;
  const rows = c.snap.map(s => { const it = item(s.itemId) || {}; return { code: it.code, name: it.name, roll: s.rollNo, loc: s.loc, book: s.book, v: r2(s.book * s.cost) }; });
  return { kpis: [{ t: 'الجلسة', v: c.no }, { t: 'التجميد', v: c.createdAt.slice(0, 16).replace('T', ' ') }, { t: 'سطور', v: rows.length }, { t: 'حركات بعد التجميد', v: after, cls: after ? 'warn' : 'ok' }], cols: [C('code', 'الرقم'), C('name', 'الصنف'), C('roll', 'الرول'), C('loc', 'الموقع'), C('book', 'الدفتري لحظة التجميد', 'num'), ...(canCost() ? [C('v', 'القيمة', 'money')] : [])], rows, total: { v: r2(sum(rows, 'v')) }, note: 'لقطة الرصيد لحظة التجميد. الحركات بعدها (بيع، استلام) تعالج منفصلة: اعدّها قبل الحركة أو اكتبها في ملاحظة العد.' };
}, { f: ['text'], ft: 'رقم الجرد (فاضي = آخر جلسة)' });
R('k-result', 'الجرد والرقابة', 'نتيجة الجرد والفروقات', F => {
  const c = countPick(F); if (!c) return { cols: [C('x', 'لا توجد جلسة جرد')], rows: [], note: '' };
  const rows = countRows(c).filter(r => r.counted != null).map(r => ({ code: r.code, name: r.name, roll: r.rollNo, book: r.book, cnt: r.counted, diff: r.diff, pct: r.pct, v: r.value, fl: overLimit(r) ? 'فوق الحد' : '', rc: r.rc ? 'أُعيد العد' : '' }));
  return { kpis: [{ t: 'الجلسة', v: c.no + ' — ' + COUNT_ST[c.status] }, { t: 'المعدود', v: rows.length + ' / ' + c.snap.length }, { t: 'بفرق', v: rows.filter(r => r.diff).length }, ...(canCost() ? [{ t: 'صافي القيمة', v: money(sum(rows, 'v')) }] : [])], cols: [C('code', 'الرقم'), C('name', 'الصنف'), C('roll', 'الرول'), C('book', 'الدفتري', 'num'), C('cnt', 'المعدود', 'num'), C('diff', 'الفرق', 'num'), C('pct', 'النسبة %', 'num'), ...(canCost() ? [C('v', 'قيمة الفرق', 'money')] : []), C('fl', 'السماح'), C('rc', 'إعادة العد')], rows, total: { v: r2(sum(rows, 'v')) }, note: 'الفرق = المعدود − الدفتري؛ القيمة = الفرق × متوسط التكلفة. حد السماح ' + (S.settings.countPct || 2) + '% أو ' + (S.settings.countAmt || 500) + ' ر.س.' };
}, { f: ['text'], ft: 'رقم الجرد (فاضي = آخر جلسة)', cost: 0 });
R('k-over', 'الجرد والرقابة', 'فروقات الجرد فوق حد السماح', F => {
  const lim = num(F.n) || num(S.settings.countAmt || 500), rows = [];
  for (const c of (S.counts || []).filter(c => c.status !== 'cancelled' && inB(c.branch, F) && inP(c.createdAt.slice(0, 10), F))) for (const r of countRows(c)) if (r.diff != null && (Math.abs(r.value) > lim || Math.abs(r.pct) > num(S.settings.countPct || 2))) rows.push({ cnt: c.no, st: COUNT_ST[c.status], code: r.code, name: r.name, roll: r.rollNo, diff: r.diff, pct: r.pct, v: r.value, act: c.status === 'open' ? (r.rc ? 'أُعيد العد' : 'يحتاج إعادة عد') : 'اعتمده ' + (c.postedBy || '') });
  return { kpis: [{ t: 'فروقات فوق الحد', v: rows.length, cls: rows.length ? 'warn' : 'ok' }], cols: [C('cnt', 'الجرد'), C('st', 'الحالة'), C('code', 'الرقم'), C('name', 'الصنف'), C('roll', 'الرول'), C('diff', 'الفرق', 'num'), C('pct', '%', 'num'), C('v', 'القيمة', 'money'), C('act', 'الإجراء')], rows, note: '|قيمة الفرق| > الحد أو |النسبة| > ' + (S.settings.countPct || 2) + '%. فوق الحد يحتاج إعادة عد ثم اعتماد المدير العام.' };
}, { f: ['n'], fn: 'حد المبلغ (ر.س)', cost: 1 });
R('k-scan', 'الجرد والرقابة', 'جرد الرولات بالمسح: ممسوح وغير ممسوح وغير معروف', F => {
  const c = countPick(F); if (!c) return { cols: [C('x', 'لا توجد جلسة جرد')], rows: [], note: '' };
  const scanned = new Set(c.entries.filter(e => ['مسح', 'CSV'].includes(e.method)).map(e => e.key));
  const rows = c.snap.filter(s => s.rollId).map(s => { const it = item(s.itemId) || {}; return { roll: s.rollNo, name: itemLbl(it), loc: s.loc, st: scanned.has(s.key) ? 'ممسوح' : c.counted[s.key] != null ? 'مُدخل يدوياً' : 'غير ممسوح (مفقود محتمل)' }; });
  for (const x of c.extra || []) rows.push({ roll: x.rollNo, name: itemLbl(x), loc: x.loc, st: 'غير معروف (فرع آخر)' });
  const k = s => rows.filter(r => r.st.startsWith(s)).length;
  return { kpis: [{ t: 'ممسوح', v: k('ممسوح'), cls: 'ok' }, { t: 'يدوي', v: k('مُدخل') }, { t: 'غير ممسوح', v: k('غير ممسوح'), cls: k('غير ممسوح') ? 'warn' : 'ok' }, { t: 'غير معروف', v: k('غير معروف'), cls: k('غير معروف') ? 'bad' : 'ok' }], cols: [C('roll', 'الرول'), C('name', 'الصنف'), C('loc', 'الموقع'), C('st', 'الحالة')], rows: rows.sort(by(r => r.st)), note: 'مقارنة الباركودات الممسوحة مع رولات الفرع لحظة التجميد.' };
}, { f: ['text'], ft: 'رقم الجرد (فاضي = آخر جلسة)' });

/* ---------- الجرد الدوري ABC ---------- */
/** تصنيف ABC بقيمة الصرف (بالتكلفة) آخر 12 شهراً: A أعلى 80%، B الـ15% التالية، C الباقي */
function abcClass(F = {}, basis = 'v') {
  const to = F.to || today(), om = outMap({ b: F.b }, yearAgo(to), to), m = {};
  if (basis === 'p') for (const l of saleLines({ from: yearAgo(to), to, b: F.b })) if (l.itemId) m[l.itemId] = (m[l.itemId] || 0) + (l.net - l.cost);
  const rows = S.items.filter(isStock).map(i => ({ it: i, v: r2(basis === 'p' ? (m[i.id] || 0) : (om[i.id] || {}).v || 0), q: (om[i.id] || {}).q || 0 })).sort(by(r => r.v, true));
  const T = sum(rows, r => Math.max(0, r.v)) || 1; let cum = 0;
  for (const r of rows) { const prev = cum; cum += Math.max(0, r.v); r.cum = r2(cum / T * 100); r.cls = r.v <= 0 ? 'C' : prev / T < 0.8 ? 'A' : prev / T < 0.95 ? 'B' : 'C'; }
  return rows;
}
const ABC_DAYS = { A: 30, B: 90, C: 180 };
function lastCountOf(itemId, branch) {
  let d = '';
  for (const c of (S.counts || []).filter(c => c.status === 'posted' && (!branch || c.branch === branch))) if (c.snap.some(s => s.itemId === itemId && c.counted[s.key] != null)) { const x = (c.postedAt || c.createdAt).slice(0, 10); if (x > d) d = x; }
  return d;
}
function abcDue(branch, to = today()) {
  return abcClass({ b: branch, to }).filter(r => stockQty(r.it.id, branch) > 0.0001).map(r => { const lc = lastCountOf(r.it.id, branch), due = lc ? addDays(lc, ABC_DAYS[r.cls]) : to; return { ...r, lc, due }; }).filter(r => r.due <= to);
}
R('k-abc-plan', 'الجرد والرقابة', 'خطة الجرد الدوري ABC', F => {
  const b = F.b || (S.branches.find(x => x.code === 'WH') || S.branches[0]).id, to = F.to || today();
  const rows = abcClass({ b, to }).filter(r => stockQty(r.it.id, b) > 0.0001 && (!F.opt || r.cls === F.opt)).map(r => { const lc = lastCountOf(r.it.id, b), due = lc ? addDays(lc, ABC_DAYS[r.cls]) : to; return { cls: r.cls, code: r.it.code, name: r.it.name, v: r.v, lc: lc || 'لم يُجرد', due, st: due <= to ? 'مستحق' : 'لاحقاً' }; }).sort(by(r => r.cls + r.due));
  const n = rows.filter(r => r.st === 'مستحق').length;
  return { kpis: [{ t: 'الفرع', v: branchName(b) }, { t: 'مستحق الآن', v: n, cls: n ? 'warn' : 'ok' }, ...['A', 'B', 'C'].map(k => ({ t: 'فئة ' + k, v: rows.filter(r => r.cls === k).length }))], cols: [C('cls', 'الفئة'), C('code', 'الرقم'), C('name', 'الصنف'), ...(canCost() ? [C('v', 'قيمة الصرف 12 شهر', 'money')] : []), C('lc', 'آخر جرد'), C('due', 'الجرد المستحق'), C('st', 'الحالة')], rows, note: 'A شهرياً، B كل 3 أشهر، C كل 6 أشهر — بدل الجرد السنوي الشامل. ابدأ جلسة «جرد دوري ABC» من شاشة الجرد وتاخذ المستحق فقط.' };
}, { f: ['opt'], opts: ['الفئة', [['', 'الكل'], ['A', 'A'], ['B', 'B'], ['C', 'C']]] });
R('k-accuracy', 'الجرد والرقابة', 'دقة المخزون', F => {
  const rows = (S.counts || []).filter(c => c.status === 'posted' && inB(c.branch, F) && inP((c.postedAt || c.createdAt).slice(0, 10), F)).map(c => { const rs = countRows(c).filter(r => r.counted != null && !r.extra), ok = rs.filter(r => !r.diff).length; return { no: c.no, date: (c.postedAt || c.createdAt).slice(0, 10), b: branchName(c.branch), scope: c.dept || 'كل الأصناف', n: rs.length, ok, acc: rs.length ? r2(ok / rs.length * 100) : 0 }; });
  const N = sum(rows, 'n'), OK = sum(rows, 'ok');
  return { kpis: [{ t: 'الدقة الإجمالية', v: (N ? fmt(OK / N * 100, 1) : '0') + '%', cls: N && OK / N >= 0.95 ? 'ok' : 'warn' }, { t: 'سطور مجرودة', v: N }], cols: [C('no', 'الجرد'), C('date', 'التاريخ'), C('b', 'الفرع'), C('scope', 'النطاق'), C('n', 'المجرود', 'num'), C('ok', 'المطابق', 'num'), C('acc', 'الدقة %', 'num')], rows, total: { n: N, ok: OK }, note: 'الدقة = الأصناف/الرولات بدون فرق ÷ المجرودة. الهدف 95% فأكثر.' };
});
RU('i-recon', 'المخزون', 'مطابقة المخزون مع الأستاذ العام (لكل حساب قسم)', F => {
  const to = F.to || today(), mv = {}, tr = transitValue();
  for (const m of S.moves) if (m.date <= to) { const a = DL((item(m.itemId) || {}).dept, 'inv'); mv[a] = (mv[a] || 0) + mval(m); }
  for (const d of docsOf('trf', d => d.status === 'sent' && !d.transitJe)) for (const l of d.lines) { const a = DL((item(l.itemId) || {}).dept, 'inv'); mv[a] = (mv[a] || 0) + num(l.qty) * num(l.cost); }
  const manual = a => S.journals.filter(j => j.manual && j.date <= to && j.lines.some(l => l.acc === a)).length;
  const rows = invAccs().map(a => { const gl = accBalance(a, { to }), v = r2(mv[a] || 0), diff = r2(gl - v); return { acc: a, name: accLabel(a), v, gl, diff, why: Math.abs(diff) < 1 ? '' : manual(a) ? manual(a) + ' قيد يدوي على الحساب' : 'بيانات مستوردة أو قيد خارج المستندات' }; }).filter(r => r.v || r.gl);
  const tgl = accBalance(L('transit'), { to }), tt = r2(sum(docsOf('trf', d => d.status === 'sent' && d.transitJe), d => sum(d.lines, l => num(l.qty) * num(l.cost))));
  rows.push({ acc: L('transit'), name: accLabel(L('transit')), v: tt, gl: tgl, diff: r2(tgl - tt), why: Math.abs(tgl - tt) < 1 ? '' : 'تحويل بقيمة مختلفة عن تكلفة سطوره' });
  const D = r2(sum(rows, 'diff'));
  return { kpis: [{ t: 'القيمة المخزنية', v: money(sum(rows, 'v')) }, { t: 'رصيد الحسابات', v: money(sum(rows, 'gl')) }, { t: 'الفرق', v: money(D), cls: Math.abs(D) < 1 ? 'ok' : 'bad' }], cols: [C('acc', 'الحساب'), C('name', 'الاسم'), C('v', 'القيمة المخزنية', 'money'), C('gl', 'رصيد الأستاذ', 'money'), C('diff', 'الفرق', 'money'), C('why', 'السبب المحتمل')], rows, total: { v: r2(sum(rows, 'v')), gl: r2(sum(rows, 'gl')), diff: D }, note: 'الفرق = رصيد حسابات مخزون الأقسام وبضاعة في الطريق − Σ(الكمية × التكلفة). التحويلات القديمة بدون قيد طريق تُحسب ضمن حساب القسم المرسل.' };
}, { cost: 1, asOf: 1 });
R('k-trf-recon', 'الجرد والرقابة', 'مطابقة التحويلات (المرسل = المستلم)', F => {
  const rows = docsOf('trf', d => live(d) && inP(d.date, F)).map(d => { const sv = r2(sum(d.lines, l => num(l.qty) * num(l.cost))), rv = r2(sum(S.moves.filter(m => m.refId === d.id && m.qty > 0), m => mval(m))); return { no: d.no, date: d.date, from: branchName(d.branch), to: branchName(d.toBranch), st: d.status === 'received' ? 'مستلم' : 'في الطريق', sv, rv, diff: r2(sv - rv), days: daysBetween(d.date, today()) }; }).filter(r => r.st !== 'مستلم' || Math.abs(r.diff) >= 0.01);
  const gl = accBalance(L('transit'), { to: F.to }), open = r2(sum(rows.filter(r => r.st === 'في الطريق'), 'sv'));
  return { kpis: [{ t: 'رصيد «بضاعة في الطريق»', v: money(gl) }, { t: 'قيمة غير المستلم', v: money(open) }, { t: 'غير مغلقة أو بفرق', v: rows.length, cls: rows.length ? 'warn' : 'ok' }], cols: [C('no', 'التحويل'), C('date', 'التاريخ'), C('from', 'من'), C('to', 'إلى'), C('st', 'الحالة'), C('sv', 'قيمة المرسل', 'money'), C('rv', 'قيمة المستلم', 'money'), C('diff', 'الفرق', 'money'), C('days', 'العمر', 'num')], rows, note: 'قيمة المرسل − قيمة المستلم = رصيد «في الطريق». التحويلات المرسلة قبل تفعيل قيد الطريق ما تظهر في الحساب.' };
}, { cost: 1 });
R('k-cash-count', 'الجرد والرقابة', 'مطابقة جرد الصندوق', F => {
  const rows = S.shifts.filter(s => s.status === 'closed' && inB(s.branch, F) && inP((s.closeAt || '').slice(0, 10), F)).map(s => ({ no: s.no, b: branchName(s.branch), who: userName(s.cashierId), at: (s.closeAt || '').slice(0, 16).replace('T', ' '), exp: s.expected, cnt: s.counted, diff: s.diff, gl: accBalance(branchCash(s.branch), { to: (s.closeAt || '').slice(0, 10) }) })).sort(by(r => r.at, true));
  const D = r2(sum(rows, 'diff'));
  return { kpis: [{ t: 'جرد صندوق', v: rows.length }, { t: 'صافي الفروقات', v: money(D), cls: Math.abs(D) < 1 ? 'ok' : 'bad' }, { t: 'بفرق', v: rows.filter(r => Math.abs(r.diff) > 0.004).length }], cols: [C('no', 'الوردية'), C('b', 'الفرع'), C('who', 'الكاشير'), C('at', 'الإغلاق'), C('exp', 'المتوقع', 'money'), C('cnt', 'المعدود', 'money'), C('diff', 'الفرق', 'money'), C('gl', 'رصيد حساب الصندوق', 'money')], rows, total: { diff: D }, note: 'الفرق = المعدود − المتوقع حسب الحركات، ويُقيد تلقائياً على حساب فروقات النقدية.' };
});
R('k-archive', 'الجرد والرقابة', 'أرشيف محاضر الجرد المعتمدة', F => {
  const rows = (S.counts || []).filter(c => c.status === 'posted' && inB(c.branch, F) && inP((c.postedAt || c.createdAt).slice(0, 10), F)).map(c => { const rs = countRows(c).filter(r => r.diff); const adj = c.adjId && doc(c.adjId); return { no: c.no, b: branchName(c.branch), scope: c.dept || 'كل الأصناف', frz: c.createdAt.slice(0, 10), by: c.by, ap: c.postedBy || '', n: rs.length, v: r2(sum(rs, 'value')), adj: c.adjNo || 'بدون فروقات', je: adj ? (adj.jeIds || []).map(id => (S.journals.find(j => j.id === id) || {}).no).join('، ') : '' }; });
  return { cols: [C('no', 'المحضر'), C('b', 'الفرع'), C('scope', 'النطاق'), C('frz', 'التجميد'), C('by', 'فتحه'), C('ap', 'اعتمده'), C('n', 'فروقات', 'num'), ...(canCost() ? [C('v', 'صافي القيمة', 'money')] : []), C('adj', 'التسوية'), C('je', 'القيد')], rows, total: { v: r2(sum(rows, 'v')) }, note: 'محاضر الجرد المعتمدة وتسوياتها وقيودها.' };
});

/* ---------- تقييم المخزون ---------- */
R('i-val-acc', 'المخزون', 'التقييم حسب حساب المخزون', F => {
  const to = F.to || today(), m = {};
  for (const x of S.moves) if (x.date <= to && inB(x.branch, F)) { const it = item(x.itemId) || {}, a = DL(it.dept, 'inv'); const o = m[a] || (m[a] = { acc: a, name: accLabel(a), q: 0, v: 0, items: new Set() }); o.q += x.qty; o.v += mval(x); if (x.qty) o.items.add(x.itemId); }
  const rows = Object.values(m).map(o => ({ acc: o.acc, name: o.name, n: o.items.size, v: r2(o.v), gl: F.b ? '' : accBalance(o.acc, { to }) })).map(r => ({ ...r, diff: r.gl === '' ? '' : r2(r.gl - r.v) })).sort(by(r => r.acc));
  return { kpis: [{ t: 'القيمة', v: money(sum(rows, 'v')) }], cols: [C('acc', 'الحساب'), C('name', 'الاسم'), C('n', 'أصناف', 'num'), C('v', 'القيمة المخزنية', 'money'), C('gl', 'رصيد الحساب', 'money'), C('diff', 'الفرق', 'money')], rows, total: { v: r2(sum(rows, 'v')) }, note: 'تجميع القيمة بحساب مخزون القسم (1141…) ومطابقتها مع الأستاذ. مع فلتر فرع تظهر القيمة فقط.' };
}, { asOf: 1, cost: 1 });
R('i-costhist', 'المخزون', 'تاريخ تكلفة الصنف (المتوسط المرجّح)', F => {
  if (!F.item) return { cols: [C('x', 'اختر الصنف من الفلتر')], rows: [], note: '' };
  let q = 0, v = 0; const rows = [];
  for (const m of S.moves.filter(m => m.itemId === F.item).sort(by(m => m.date + m.at))) {
    const before = q > 0 ? r2(v / q) : 0;
    q = r3(q + m.qty); v = r2(v + mval(m));
    if ((m.qty > 0 && ['grn', 'bill', 'ob'].includes(m.refType)) || (!m.qty && m.val)) rows.push({ date: m.date, doc: m.refNo, t: m.qty ? (DOC_TYPES[m.refType] || {}).t : 'تعديل قيمة', q: m.qty, price: m.qty ? m.cost : '', val: m.val || '', before, after: q > 0 ? r2(v / q) : 0, bal: q });
  }
  return { kpis: [{ t: 'التكلفة الحالية', v: money((item(F.item) || {}).cost) }, { t: 'آخر شراء', v: money((item(F.item) || {}).lastCost || 0) }], cols: [C('date', 'التاريخ'), C('doc', 'المستند'), C('t', 'النوع'), C('q', 'الكمية', 'num'), C('price', 'السعر', 'money'), C('val', 'تعديل قيمة', 'money'), C('before', 'المتوسط قبل', 'money'), C('after', 'المتوسط بعد', 'money'), C('bal', 'الرصيد', 'num')], rows, note: 'المتوسط الجديد = (ك1×ت1 + ك2×ت2) ÷ (ك1 + ك2). «تعديل قيمة» = فرق سعر فاتورة مورد أو تكاليف إضافية.' };
}, { f: ['item'], cost: 1 });
R('i-cogs-dept', 'المخزون', 'تكلفة البضاعة المباعة حسب المجموعة', F => {
  const m = {};
  for (const l of saleLines(F)) { const k = l.dept || '—'; const o = m[k] || (m[k] = { dept: k, acc: DL(l.dept, 'cogs'), q: 0, cost: 0, net: 0 }); o.q = r3(o.q + l.qty); o.cost = r2(o.cost + l.cost); o.net = r2(o.net + l.net); }
  for (const l of retLines(F)) { const it = item(l.itemId) || {}, k = it.dept || '—'; const o = m[k] || (m[k] = { dept: k, acc: DL(it.dept, 'cogs'), q: 0, cost: 0, net: 0 }); o.q = r3(o.q - l.qty); o.cost = r2(o.cost - l.cost); o.net = r2(o.net - l.net); }
  const rows = Object.values(m).map(o => ({ ...o, gl: F.b ? '' : r2(accBalance(o.acc, { from: F.from, to: F.to })), mg: o.net ? r2((o.net - o.cost) / o.net * 100) : 0 })).sort(by(r => r.cost, true));
  return { kpis: [{ t: 'التكلفة', v: money(sum(rows, 'cost')) }, { t: 'المبيعات الصافية', v: money(sum(rows, 'net')) }], cols: [C('dept', 'المجموعة'), C('acc', 'حساب التكلفة'), C('q', 'الكمية', 'num'), C('net', 'المبيعات الصافية', 'money'), C('cost', 'التكلفة', 'money'), C('gl', 'رصيد الحساب', 'money'), C('mg', 'الهامش %', 'num')], rows, total: { cost: r2(sum(rows, 'cost')), net: r2(sum(rows, 'net')) }, note: 'Σ تكلفة الصادر بالبيع لكل قسم ناقص المرتجع، ومقارنتها برصيد حسابات 511x للفترة.' };
}, { cost: 1 });
RU('i-rollage', 'المخزون', 'أعمار المخزون بالقيمة', F => {
  const to = F.to || today(), B = ['0-90', '91-180', '181-365', '+365'], bk = a => a <= 90 ? 0 : a <= 180 ? 1 : a <= 365 ? 2 : 3, m = {};
  for (const it of stockItems(F)) {
    const o = m[it.dept || '—'] || (m[it.dept || '—'] = { dept: it.dept || '—', q: [0, 0, 0, 0], v: [0, 0, 0, 0] });
    if (isRollItem(it)) { for (const r of S.rolls.filter(r => r.itemId === it.id && inB(r.branch, F))) { const rem = rollRemaining(r.id); if (rem <= 0.0001) continue; const k = bk(daysBetween(r.at, to)); o.q[k] += rem; o.v[k] += rem * num(it.cost); } continue; }
    // القطعة: أحدث الاستلامات أولاً (الوارد الأول يصرف أولاً)
    let q = stockQty(it.id, F.b || undefined); if (q <= 0.0001) continue;
    for (const m2 of S.moves.filter(x => x.itemId === it.id && x.qty > 0 && ['grn', 'bill', 'ob', 'trf'].includes(x.refType) && inB(x.branch, F)).sort(by(x => x.date, true))) { if (q <= 0) break; const t = Math.min(q, m2.qty), k = bk(daysBetween(m2.date, to)); o.q[k] += t; o.v[k] += t * num(it.cost); q -= t; }
    if (q > 0) { o.q[3] += q; o.v[3] += q * num(it.cost); }
  }
  const rows = Object.values(m).map(o => ({ dept: o.dept, ...Object.fromEntries(B.map((b, i) => ['v' + i, r2(o.v[i])])), t: r2(sum(o.v)), old: sum(o.v) ? r2((o.v[2] + o.v[3]) / sum(o.v) * 100) : 0 })).filter(r => r.t).sort(by(r => r.t, true));
  return { kpis: B.map((b, i) => ({ t: b + ' يوم', v: money(sum(rows, 'v' + i)) })), cols: [C('dept', 'المجموعة'), ...B.map((b, i) => C('v' + i, b + ' يوم', 'money')), C('t', 'الإجمالي', 'money'), C('old', '% أكبر من 180 يوم', 'num')], rows, total: Object.fromEntries([...B.map((b, i) => ['v' + i, r2(sum(rows, 'v' + i))]), ['t', r2(sum(rows, 't'))]]), note: 'العمر للرول من تاريخ دخوله، وللقطعة من تواريخ الاستلام (الوارد أولاً يصرف أولاً). القيمة بمتوسط التكلفة الحالي.' };
}, { f: ['dept'], asOf: 1, cost: 1 });
R('i-reval-sim', 'المخزون', 'محاكاة إعادة التقييم', F => {
  if (!F.item) return { cols: [C('x', 'اختر الصنف واكتب السعر الجديد')], rows: [], note: '' };
  const it = item(F.item), np = num(F.n), rows = S.branches.map(b => { const q = stockQty(it.id, b.id); return { b: b.name, q, old: r2(q * num(it.cost)), nw: r2(q * np), diff: r2(q * (np - num(it.cost))) }; }).filter(r => Math.abs(r.q) > 0.0001);
  return { kpis: [{ t: 'المتوسط الحالي', v: money(it.cost) }, { t: 'السعر الجديد', v: money(np) }, { t: 'أثر إعادة التقييم', v: money(sum(rows, 'diff')), cls: sum(rows, 'diff') < 0 ? 'bad' : '' }], cols: [C('b', 'الفرع'), C('q', 'الكمية', 'num'), C('old', 'القيمة الحالية', 'money'), C('nw', 'القيمة بعد', 'money'), C('diff', 'الفرق', 'money')], rows, total: { old: r2(sum(rows, 'old')), nw: r2(sum(rows, 'nw')), diff: r2(sum(rows, 'diff')) }, note: 'محاكاة فقط — ما ينرحّل شي. الفرق = الرصيد × (السعر الجديد − المتوسط).' };
}, { f: ['item', 'n'], fn: 'السعر الجديد', cost: 1 });
R('i-gmroi', 'المخزون', 'العائد على المخزون GMROI حسب المجموعة', F => {
  const from = F.from || monthOf(today()) + '-01', to = F.to || today(), gp = {}, op = balMap(F, addDays(from, -1)), cl = balMap(F, to), inv = {};
  for (const l of saleLines({ ...F, from, to })) gp[l.dept || '—'] = (gp[l.dept || '—'] || 0) + l.net - l.cost;
  for (const it of S.items.filter(isStock)) { const k = it.dept || '—'; inv[k] = (inv[k] || 0) + (((op[it.id] || {}).v || 0) + ((cl[it.id] || {}).v || 0)) / 2; }
  const rows = [...new Set([...Object.keys(gp), ...Object.keys(inv)])].map(k => ({ dept: k, gp: r2(gp[k] || 0), avg: r2(inv[k] || 0), roi: inv[k] > 0 ? r2((gp[k] || 0) / inv[k]) : 0 })).filter(r => r.gp || r.avg).sort(by(r => r.roi, true));
  return { kpis: [{ t: 'GMROI الإجمالي', v: fmt(sum(rows, 'avg') ? sum(rows, 'gp') / sum(rows, 'avg') : 0, 2) }], cols: [C('dept', 'المجموعة'), C('gp', 'مجمل الربح', 'money'), C('avg', 'متوسط تكلفة المخزون', 'money'), C('roi', 'العائد (ريال لكل ريال مخزون)', 'num')], rows, total: { gp: r2(sum(rows, 'gp')), avg: r2(sum(rows, 'avg')) }, note: 'GMROI = مجمل الربح ÷ متوسط تكلفة المخزون (أول المدة + آخرها ÷ 2). أقل من 1 للفترة السنوية يعني مخزون ثقيل.' };
}, { f: ['dept'], cost: 1 });

/* ---------- المشتريات والموردين ---------- */
RU('p-leadtime', 'المشتريات', 'تقييم أداء الموردين (الموعد والنقص والمرتجع)', F => {
  const m = {};
  for (const po of docsOf('po', d => live(d) && inP(d.date, F))) {
    const o = m[po.partner] || (m[po.partner] = { name: (supp(po.partner) || {}).name || '', po: 0, ontime: 0, ord: 0, rec: 0, bill: 0, ret: 0, lead: [] });
    o.po++; o.ord += sum(po.lines, l => num(l.qty));
    const grns = docsOf('grn', g => live(g) && g.lines.some(l => l.src && l.src.id === po.id));
    if (grns.length) { const g0 = grns.sort(by(g => g.date))[0]; if (!po.expected || g0.date <= po.expected) o.ontime++; o.lead.push(daysBetween(po.date, g0.date)); }
    o.rec += sum(grns, g => sum(g.lines.filter(l => l.src && l.src.id === po.id), l => num(l.qty)));
  }
  for (const b of docsOf('bill', d => live(d) && inP(d.date, F))) { const o = m[b.partner]; if (o) o.bill += docTotals(b).total; }
  for (const r of docsOf('pret', d => live(d) && inP(d.date, F))) { const o = m[r.partner]; if (o) o.ret += docTotals(r).total; }
  const rows = Object.values(m).map(o => { const on = o.po ? o.ontime / o.po * 100 : 0, sh = o.ord ? Math.max(0, (o.ord - o.rec) / o.ord * 100) : 0, rt = o.bill ? o.ret / o.bill * 100 : 0; return { name: o.name, po: o.po, on: r2(on), lead: o.lead.length ? r2(sum(o.lead) / o.lead.length) : '', sh: r2(sh), rt: r2(rt), score: r2(0.5 * on + 0.3 * (100 - sh) + 0.2 * (100 - Math.min(100, rt * 5))) }; }).sort(by(r => r.score, true));
  return { cols: [C('name', 'المورد'), C('po', 'أوامر', 'num'), C('on', 'بالموعد %', 'num'), C('lead', 'متوسط مدة التوريد', 'num'), C('sh', 'نسبة النقص %', 'num'), C('rt', 'نسبة المرتجع %', 'num'), C('score', 'الدرجة من 100', 'num')], rows, note: 'الدرجة = 50% الالتزام بالموعد + 30% (100 − النقص) + 20% (100 − المرتجع × 5).' };
});
R('p-3way', 'المشتريات', 'المطابقة الثلاثية (الأمر · الاستلام · الفاتورة)', F => {
  const rows = [];
  for (const po of docsOf('po', d => live(d) && inP(d.date, F) && (!F.supplier || d.partner === F.supplier))) po.lines.forEach((l, i) => {
    const grnL = docsOf('grn', g => live(g)).flatMap(g => g.lines.filter(x => x.src && x.src.id === po.id && x.src.i === i).map(x => ({ g, x })));
    const rec = r3(sum(grnL, y => num(y.x.qty)));
    const billL = docsOf('bill', b => live(b)).flatMap(b => b.lines.filter(x => x.src && grnL.some(y => y.g.id === x.src.id)).filter(x => item(x.itemId) && x.itemId === l.itemId));
    const billed = r3(sum(billL, 'qty')), bp = billL.length ? r2(sum(billL, x => num(x.qty) * num(x.price)) / (billed || 1)) : '';
    const dq = r3(billed - rec), dp = bp === '' ? '' : r2(bp - num(l.price));
    rows.push({ po: po.no, supp: (supp(po.partner) || {}).name || '', name: itemLbl(item(l.itemId) || {}), ord: num(l.qty), rec, billed, dq, pp: num(l.price), bp, dp, st: !rec ? 'لم يُستلم' : Math.abs(dq) > 0.001 ? 'فرق كمية' : dp !== '' && Math.abs(dp) >= 0.01 ? 'فرق سعر' : billed ? 'مطابق' : 'لم يُفوتر' });
  });
  const bad = rows.filter(r => r.st.startsWith('فرق')).length;
  return { kpis: [{ t: 'سطور', v: rows.length }, { t: 'بفرق', v: bad, cls: bad ? 'bad' : 'ok' }], cols: [C('po', 'الأمر'), C('supp', 'المورد'), C('name', 'الصنف'), C('ord', 'المطلوب', 'num'), C('rec', 'المستلم', 'num'), C('billed', 'المفوتر', 'num'), C('dq', 'فرق الكمية', 'num'), C('pp', 'سعر الأمر', 'money'), C('bp', 'سعر الفاتورة', 'money'), C('dp', 'فرق السعر', 'money'), C('st', 'الحالة')], rows, note: 'فرق الكمية = المفوتر − المستلم؛ فرق السعر = سعر الفاتورة − سعر الأمر.' };
}, { f: ['supplier'], cost: 1 });
RU('p-returns', 'المشتريات', 'المرتجعات للموردين وأسبابها', F => {
  const rows = docsOf('pret', d => live(d) && inP(d.date, F) && inB(d.branch, F) && (!F.supplier || d.partner === F.supplier)).map(d => ({ no: d.no, date: d.date, supp: (supp(d.partner) || {}).name || '', reason: d.reason || '—', q: r3(sum(d.lines, l => num(l.qty))), v: docTotals(d).total, claim: billDue(d.srcId ? doc(d.srcId) || {} : {}) > 0 ? 'يخصم من بيان البيع' : 'مطالبة/رصيد دائن' }));
  const byR = agg(rows, r => r.reason, r => r.reason, ['v']);
  return { kpis: byR.map(x => ({ t: x.label, v: money(x.v) })).slice(0, 5), cols: [C('no', 'المرتجع'), C('date', 'التاريخ'), C('supp', 'المورد'), C('reason', 'السبب'), C('q', 'الكمية', 'num'), C('v', 'القيمة', 'money'), C('claim', 'المعالجة')], rows, total: { v: r2(sum(rows, 'v')) }, note: 'تجميع المرتجعات للموردين بالسبب والقيمة.' };
}, { f: ['supplier'] });
R('p-suggest', 'المشتريات', 'اقتراح الشراء (متوسط البيع × مدة التوريد + الأمان)', F => {
  const safety = num(F.n) || num(S.settings.safetyDays ?? 7), lead = num(S.settings.leadDays ?? 14), to = F.to || today(), om = outMap(F, addDays(to, -89), to), inc = incomingMap(F);
  const rows = stockItems(F).map(i => { const daily = ((om[i.id] || {}).q || 0) / 90, q = stockQty(i.id, F.b || undefined), lt = num(i.leadDays) || lead, sug = r3(Math.max(0, daily * (lt + safety) - (q + (inc[i.id] || 0)))); return { code: i.code, name: i.name, supp: (supp(i.supplierId) || {}).name || '', daily: r2(daily), q, inc: inc[i.id] || 0, lt, cover: daily ? r2(q / daily) : '', sug, v: r2(sug * num(i.lastCost || i.cost)) }; }).filter(r => r.sug > 0.0001).sort(by(r => r.supp + r.code));
  return { kpis: [{ t: 'أصناف مقترحة', v: rows.length }, ...(canCost() ? [{ t: 'قيمة تقديرية', v: money(sum(rows, 'v')) }] : [])], cols: [C('code', 'الرقم'), C('name', 'الصنف'), C('supp', 'المورد'), C('daily', 'متوسط البيع اليومي', 'num'), C('q', 'الرصيد', 'num'), C('inc', 'الوارد', 'num'), C('cover', 'يغطي (يوم)', 'num'), C('lt', 'مدة التوريد', 'num'), C('sug', 'المقترح', 'num'), ...(canCost() ? [C('v', 'القيمة التقديرية', 'money')] : [])], rows, total: { v: r2(sum(rows, 'v')) }, note: 'المقترح = متوسط البيع اليومي (90 يوم) × (مدة التوريد ' + lead + ' + أيام الأمان) − (الرصيد + الوارد).' };
}, { f: ['dept', 'n'], fn: 'أيام الأمان', nd: 7 });
RU('p-billsdue', 'المشتريات', 'المدفوعات المستحقة للموردين خلال مدة', F => {
  const days = num(F.n) || 30, lim = addDays(today(), days);
  const rows = docsOf('bill', d => live(d) && billDue(d) > 0.004 && inB(d.branch, F) && (!F.supplier || d.partner === F.supplier) && (d.dueDate || d.date) <= lim).map(d => ({ no: d.no, supp: (supp(d.partner) || {}).name || '', ref: d.supplierRef || '', date: d.date, due: d.dueDate || d.date, days: daysBetween(today(), d.dueDate || d.date), amt: r2(billDue(d)) })).sort(by(r => r.due));
  const late = rows.filter(r => r.days < 0);
  return { kpis: [{ t: 'مستحق خلال ' + days + ' يوم', v: money(sum(rows, 'amt')) }, { t: 'متأخر', v: money(sum(late, 'amt')), cls: late.length ? 'bad' : 'ok' }], cols: [C('no', 'الفاتورة'), C('supp', 'المورد'), C('ref', 'رقم المورد'), C('date', 'التاريخ'), C('due', 'الاستحقاق'), C('days', 'متبقٍ (يوم)', 'num'), C('amt', 'المتبقي', 'money')], rows, total: { amt: r2(sum(rows, 'amt')) }, note: 'بيانات بيع عليها متبقٍ واستحقاقها داخل المدة (السالب = متأخر).' };
}, { f: ['supplier', 'n'], fn: 'خلال كم يوم', nd: 30 });

/* ---------- الرقابة والتدقيق ---------- */
R('k-audit', 'الجرد والرقابة', 'سجل التدقيق على المخزون والأسعار', F => {
  const re = /صنف|سعر|رول|جرد|تسوية|تحويل|حجز|موقع|تكلفة|مخصص|قفل|باركود|ملصق/;
  const rows = S.log.filter(l => re.test(l.action) && inP(l.at.slice(0, 10), F) && (!F.user || l.user === F.user) && (!F.text || smartMatch(l.action + ' ' + l.detail, F.text))).slice().reverse().slice(0, 2000).map(l => ({ at: l.at.slice(0, 16).replace('T', ' '), user: l.user, action: l.action, detail: l.detail }));
  return { kpis: [{ t: 'عمليات', v: rows.length }], cols: [C('at', 'الوقت'), C('user', 'المستخدم'), C('action', 'العملية'), C('detail', 'التفاصيل (قبل ← بعد)')], rows, note: 'من سجل النشاط: إضافة وتعديل الأصناف والأسعار والرولات والجرد والتسويات والتحويلات والحجوزات.' };
}, { f: ['user', 'text'], ft: 'بحث (رقم صنف، رول…)' });
R('k-adj-over', 'الجرد والرقابة', 'التسويات فوق حد الصلاحية', F => {
  const lim = num(F.n) || num(S.settings.countAmt || 500);
  const rows = docsOf('adj', d => live(d) && inP(d.date, F) && inB(d.branch, F)).map(d => ({ no: d.no, date: d.date, b: branchName(d.branch), reason: d.reason || '', v: r2(sum(S.moves.filter(m => m.refId === d.id), m => mval(m))), by: d.by || '', ap: d.approvedBy || ((d.notes || '').match(/اعتمد (.+)$/) || [])[1] || '' })).filter(r => Math.abs(r.v) > lim).sort(by(r => Math.abs(r.v), true));
  const noAp = rows.filter(r => !r.ap).length;
  return { kpis: [{ t: 'تسويات فوق الحد', v: rows.length }, { t: 'بدون معتمد', v: noAp, cls: noAp ? 'bad' : 'ok' }], cols: [C('no', 'التسوية'), C('date', 'التاريخ'), C('b', 'الفرع'), C('reason', 'السبب'), C('v', 'القيمة', 'money'), C('by', 'رحّلها'), C('ap', 'اعتمدها')], rows, note: '|قيمة التسوية| > ' + lim + ' ر.س.' };
}, { f: ['n'], fn: 'الحد (ر.س)', cost: 1 });
R('k-below-cost', 'الجرد والرقابة', 'البيع بأقل من التكلفة', F => {
  const rows = saleLines(F).filter(l => l.qty > 0 && l.cost > 0 && l.net < l.cost - 0.01).map(l => ({ no: l.no, date: l.date, b: branchName(l.branch), name: (l.code || '') + ' ' + (l.name || ''), q: l.qty, unit: r2(l.net / l.qty), cost: r2(l.cost / l.qty), loss: r2(l.cost - l.net), seller: userName(l.seller) || '' })).sort(by(r => r.loss, true));
  return { kpis: [{ t: 'سطور', v: rows.length, cls: rows.length ? 'bad' : 'ok' }, { t: 'الخسارة', v: money(sum(rows, 'loss')) }], cols: [C('no', 'بيان البيع'), C('date', 'التاريخ'), C('b', 'الفرع'), C('name', 'الصنف'), C('q', 'الكمية', 'num'), C('unit', 'سعر الوحدة الصافي', 'money'), C('cost', 'التكلفة', 'money'), C('loss', 'الخسارة', 'money'), C('seller', 'البائع')], rows, total: { loss: r2(sum(rows, 'loss')) }, note: 'سعر المتر/القطعة الصافي (بعد الخصم وقبل الضريبة) أقل من متوسط التكلفة.' };
}, { cost: 1 });
R('k-disc-over', 'الجرد والرقابة', 'الخصومات فوق الصلاحية واعتماداتها', F => {
  const rows = docsOf('inv', d => live(d) && inP(d.date, F) && inB(d.branch, F)).map(d => { const t = docTotals(d), gross = r2(sum(d.lines, l => num(l.qty) * num(l.price))), dp = gross ? r2((gross - t.sub + num(d.discount)) / gross * 100) : 0, sl = S.users.find(u => u.id === d.seller || u.name === d.seller); return { no: d.no, date: d.date, b: branchName(d.branch), seller: sl ? sl.name : userName(d.seller) || '', dp, lim: sl ? discLimit(sl) : num(S.settings.maxDiscount), ap: d.discApprovedBy || '' }; }).filter(r => r.dp > r.lim + 0.01 || r.ap).sort(by(r => r.dp, true));
  const noAp = rows.filter(r => r.dp > r.lim + 0.01 && !r.ap).length;
  return { kpis: [{ t: 'بيانات بيع', v: rows.length }, { t: 'فوق الحد بدون اعتماد', v: noAp, cls: noAp ? 'bad' : 'ok' }], cols: [C('no', 'بيان البيع'), C('date', 'التاريخ'), C('b', 'الفرع'), C('seller', 'البائع'), C('dp', 'الخصم %', 'num'), C('lim', 'حد البائع %', 'num'), C('ap', 'المدير المعتمد')], rows, note: 'الخصم = (الإجمالي قبل الخصم − الصافي) ÷ الإجمالي. الحد من صلاحيات الخصم لكل دور.' };
});
R('k-backdated', 'الجرد والرقابة', 'الحركات بتاريخ رجعي', F => {
  const lim = num(F.n) || 3, jb = {}; for (const j of S.journals) if (j.refId && !jb[j.refId]) jb[j.refId] = j.at;
  const rows = S.docs.filter(d => live(d) && inB(d.branch, F) && jb[d.id] && inP(jb[d.id].slice(0, 10), F)).map(d => ({ no: d.no, t: (DOC_TYPES[d.type] || {}).t, date: d.date, ent: jb[d.id].slice(0, 10), lag: daysBetween(d.date, jb[d.id].slice(0, 10)), by: d.by || '' })).filter(r => r.lag > lim).sort(by(r => r.lag, true));
  return { kpis: [{ t: 'مستندات', v: rows.length, cls: rows.length ? 'warn' : 'ok' }], cols: [C('no', 'المستند'), C('t', 'النوع'), C('date', 'تاريخ المستند'), C('ent', 'تاريخ الإدخال'), C('lag', 'الفرق (يوم)', 'num'), C('by', 'المستخدم')], rows, note: 'تاريخ الإدخال − تاريخ المستند > ' + lim + ' يوم. قفل الفترات يمنع الترحيل على الشهور المقفلة.' };
}, { f: ['n'], fn: 'أكثر من كم يوم', nd: 3 });
R('k-sod', 'الجرد والرقابة', 'فصل المهام (المنشئ = المعتمد)', F => {
  const rows = [];
  for (const d of S.docs.filter(d => live(d) && d.approvedBy && d.by && d.approvedBy === d.by && inP(d.date, F) && inB(d.branch, F))) rows.push({ no: d.no, t: (DOC_TYPES[d.type] || {}).t, date: d.date, who: d.by, what: 'أنشأ واعتمد' });
  for (const c of (S.counts || []).filter(c => c.status === 'posted' && c.by === c.postedBy && inB(c.branch, F))) rows.push({ no: c.no, t: 'جرد', date: (c.postedAt || c.createdAt).slice(0, 10), who: c.by, what: 'فتح الجرد واعتمد فروقاته' });
  for (const f of (S.requests || []).filter(r => r.status === 'approved' && Object.entries(r.approvals || {}).some(([k, a]) => k !== 'EMP' && a.userId === r.createdBy) && inB(r.branch, F))) rows.push({ no: f.no, t: 'نموذج ' + (f.title || ''), date: (f.createdAt || '').slice(0, 10), who: userName(f.createdBy), what: 'قدّم واعتمد' });
  return { kpis: [{ t: 'حالات', v: rows.length, cls: rows.length ? 'warn' : 'ok' }], cols: [C('no', 'المستند'), C('t', 'النوع'), C('date', 'التاريخ'), C('who', 'الشخص'), C('what', 'الحالة')], rows, note: 'مستندات أنشأها واعتمدها نفس الشخص. المالك والمدير العام مسموح لهم، لكن الأفضل اعتماد طرف ثاني.' };
});
R('k-rolls-nosale', 'الجرد والرقابة', 'رولات استُنفدت بدون بيع', F => {
  const rows = [];
  for (const r of S.rolls.filter(r => inB(r.branch, F))) { const ms = S.moves.filter(m => m.rollId === r.id); if (!ms.length || Math.abs(sum(ms, 'qty')) > 0.0001) continue; const last = ms.sort(by(m => m.at, true))[0]; if (SALE_OUT.includes(last.refType) || last.refType === 'cut' || last.refType === 'trf') continue; if (!inP(last.date, F)) continue; rows.push({ no: r.no, name: itemLbl(item(r.itemId) || {}), b: branchName(r.branch), orig: r.origLen, last: last.date, t: (DOC_TYPES[last.refType] || {}).t || last.refType, doc: last.refNo, note: last.note || '' }); }
  return { kpis: [{ t: 'رولات', v: rows.length, cls: rows.length ? 'warn' : 'ok' }], cols: [C('no', 'الرول'), C('name', 'الصنف'), C('b', 'الفرع'), C('orig', 'الأصلي', 'num'), C('last', 'آخر حركة'), C('t', 'نوعها'), C('doc', 'المستند'), C('note', 'ملاحظة')], rows, note: 'رول متبقيه صفر وآخر حركة ليست بيعاً ولا قصاً ولا تحويلاً (تسوية أو تالف أو مرتجع).' };
});
R('k-manual-inv', 'الجرد والرقابة', 'قيود يدوية على حسابات المخزون', F => {
  const accs = new Set([...invAccs(), L('transit')]);
  const rows = S.journals.filter(j => j.manual && inP(j.date, F)).flatMap(j => j.lines.filter(l => accs.has(l.acc)).map(l => ({ no: j.no, date: j.date, acc: accLabel(l.acc), dr: l.dr, cr: l.cr, memo: j.memo, by: j.by })));
  return { kpis: [{ t: 'سطور', v: rows.length, cls: rows.length ? 'bad' : 'ok' }], cols: [C('no', 'القيد'), C('date', 'التاريخ'), C('acc', 'الحساب'), C('dr', 'مدين', 'money'), C('cr', 'دائن', 'money'), C('memo', 'البيان'), C('by', 'المستخدم')], rows, total: { dr: r2(sum(rows, 'dr')), cr: r2(sum(rows, 'cr')) }, note: 'المفروض صفر: أي قيد يدوي على حسابات المخزون يفسد المطابقة مع دفتر الحركات. صحّح بمستند مخزني بدل القيد.' };
});

/* ---------- سجل التقارير المصدرة (للمتابعة) ---------- */
R('k-issued', 'الجرد والرقابة', 'سجل التقارير المطبوعة والمصدّرة (بالرقم المتسلسل)', F => {
  const m = new Map();
  for (const l of S.log || []) {
    if (l.action !== 'إصدار تقرير') continue;
    const d = (l.at || '').slice(0, 10); if (F.from && d < F.from) continue; if (F.to && d > F.to) continue;
    const no = String(l.detail).split(' ')[0], x = m.get(l.ref) || { no, t: String(l.detail).slice(no.length + 1), first: l.at, by: l.user, n: 0, last: '', lastBy: '' };
    x.n++; x.last = l.at; x.lastBy = l.user; m.set(l.ref, x);
  }
  const rows = [...m.values()].map(x => ({ date: x.first.slice(0, 10), no: x.no, t: x.t, by: x.by, n: x.n, last: x.n > 1 ? x.last.slice(0, 16).replace('T', ' ') + ' — ' + x.lastBy : '' }));
  return { kpis: [{ t: 'تقارير مصدرة', v: rows.length }, { t: 'إعادات طباعة', v: rows.reduce((a, r) => a + r.n - 1, 0), cls: rows.some(r => r.n > 1) ? 'warn' : '' }],
    cols: [C('date', 'التاريخ'), C('no', 'الرقم المتسلسل'), C('t', 'البيان'), C('by', 'أصدره'), C('n', 'عدد النسخ', 'num'), C('last', 'آخر نسخة')], rows,
    note: 'كل تقرير (نفس الفترة والفرع والخيار) ياخذ رقماً متسلسلاً واحداً عند أول طباعة أو تصدير، وأي طباعة بعدها تظهر «نسخة n» وتُسجّل هنا.' };
});
