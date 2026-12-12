/* =====================================================================
   العمليات: دورات المستندات (مبيعات/مشتريات/مخزون/سندات/رواتب/أصول)
   كل مستند مرحّل يسوّي قيده تلقائياً، والإلغاء يعكس ولا يحذف.
   ===================================================================== */
const PAY = { cash: 'نقدي', mada: 'مدى', transfer: 'تحويل بنكي', tabby: 'تابي', tamara: 'تمارا', credit: 'آجل', split: 'مقسّم (نقدي + مدى)' };
const RETURN_REASONS = ['تغيير المقاس', 'عدم رغبة العميل', 'عيب مصنعي', 'اختلاف اللون', 'خطأ في الطلب', 'أخرى'];
const ADJ_REASONS = ['فرق جرد', 'تالف', 'مفقود', 'فرق قياس'];
/** إذن الصرف (خروج بدون بيع): السبب يحدد حساب المصروف */
const ISS_REASONS = ['صرف لمشروع', 'عينات', 'استخدام داخلي'];
const issAcc = (d, it) => d.reason === 'عينات' ? L('sampleExp') : d.reason === 'استخدام داخلي' ? L('internalUse') : DL(it.dept, 'cogs');
const DOC_TYPES = {
  quote: { p: 'QT', t: 'عرض سعر', mod: 'sales', side: 'sale' },
  so: { p: 'SO', t: 'أمر بيع', mod: 'sales', side: 'sale' },
  dn: { p: 'DN', t: 'سند تسليم', mod: 'sales', side: 'sale' },
  inv: { p: 'INV', t: 'بيان البيع', mod: 'sales', side: 'sale' },
  sret: { p: 'SR', t: 'مرتجع مبيعات', mod: 'sales', side: 'sale' },
  po: { p: 'PO', t: 'أمر شراء', mod: 'purchases', side: 'buy' },
  grn: { p: 'GRN', t: 'سند استلام بضاعة', mod: 'purchases', side: 'buy' },
  bill: { p: 'BL', t: 'فاتورة مورد', mod: 'purchases', side: 'buy' },
  pret: { p: 'PR', t: 'مرتجع مشتريات', mod: 'purchases', side: 'buy' },
  trf: { p: 'TR', t: 'تحويل بين الفروع', mod: 'inventory', side: 'stock' },
  adj: { p: 'ADJ', t: 'تسوية مخزنية', mod: 'inventory', side: 'stock' },
  ob: { p: 'OB', t: 'رصيد افتتاحي', mod: 'inventory', side: 'stock' },
  iss: { p: 'IS', t: 'إذن صرف', mod: 'inventory', side: 'stock' },
  rv: { p: 'RV', t: 'سند قبض', mod: 'accounting', side: 'cash' },
  pv: { p: 'PV', t: 'سند صرف', mod: 'accounting', side: 'cash' },
  tv: { p: 'TV', t: 'سند تحويل', mod: 'accounting', side: 'cash' },
  mj: { p: 'MJ', t: 'قيد يدوي', mod: 'accounting', side: 'cash' }
};
const STATUS = { draft: 'مسودة', waiting: 'بانتظار الاعتماد', confirmed: 'مؤكد', posted: 'مرحّل', sent: 'مُرسل (في الطريق)', received: 'مُستلم', cancelled: 'ملغي', done: 'منجز' };

const doc = id => S.docs.find(d => d.id === id);
const docsOf = (type, f) => S.docs.filter(d => d.type === type && (!f || f(d)));
const live = d => d && d.status !== 'cancelled' && d.status !== 'draft';
const cust = id => S.customers.find(c => c.id === id);
const supp = id => S.suppliers.find(c => c.id === id);
const partnerName = d => d ? ((DOC_TYPES[d.type] || {}).side === 'buy' || d.partyType === 'supplier' ? (supp(d.partner) || {}).name : (cust(d.partner) || {}).name) || d.partnerName || '—' : '—';
const cashCustomer = () => S.customers.find(c => c.cash) || null;
const vatRate = () => (S.settings.vat || 15) / 100;
/** مقاس قطعة السجاد تلقائياً من رقم الصنف (أو اسمه) — فارغ للرولات والخدمات */
const lineAutoSize = it => { try { const p = typeof pieceSize === 'function' ? pieceSize(it) : null; return p ? p.size : ''; } catch (e) { return ''; } };
/** طريقة إدخال سعر البيع: شامل الضريبة (inc) أو قبل الضريبة (ex) — يُخزَّن السعر دائماً شاملاً الضريبة */
const priceMode = () => { try { return localStorage.getItem('t-price-mode') === 'ex' ? 'ex' : 'inc'; } catch (e) { return 'inc'; } };
const setPriceMode = m => { try { localStorage.setItem('t-price-mode', m === 'ex' ? 'ex' : 'inc'); } catch (e) { } };
const exOfInc = p => r2(num(p) / (1 + vatRate()));
const incOfEx = p => r2(num(p) * (1 + vatRate()));
const lineVatInc = l => { const t = lineTotal(l); return r2(t - t / (1 + vatRate())); };
const priceModeBar = () => { const m = priceMode(); return `<div class="pm-bar"><span class="muted small">إدخال السعر:</span><button type="button" class="chip ${m === 'inc' ? 'on' : ''}" data-pm="inc">شامل الضريبة</button><button type="button" class="chip ${m === 'ex' ? 'on' : ''}" data-pm="ex">قبل الضريبة</button><span class="muted small">يُحوَّل آلياً ويُحفظ شاملاً الضريبة ${S.settings.vat || 15}%</span></div>`; };
const bindPriceMode = (root, redraw) => $$('[data-pm]', root).forEach(b => b.onclick = () => { setPriceMode(b.dataset.pm); redraw(); });

/** طرق دفع بيان البيع: d.pays = [{m:'cash',a},{m:'mada',a}] للدفع المقسّم، وإلا طريقة واحدة بالمبلغ المدفوع */
const invPays = d => d.method === 'credit' && !(d.pays || []).length ? [] : (d.pays || []).length ? d.pays.filter(p => p && p.m && p.m !== 'credit' && num(p.a) > 0).map(p => ({ m: p.m, a: r2(num(p.a)) })) : num(d.paid) > 0 ? [{ m: d.method || 'cash', a: r2(num(d.paid)) }] : [];
const autoRvIds = d => d.autoRvs || (d.autoRv ? [d.autoRv] : []);
const payLabel = d => { const p = invPays(d); return p.length > 1 ? p.map(x => (PAY[x.m] || x.m) + ' ' + fmt(x.a)).join(' + ') : (PAY[d.method] || d.method || ''); };
function payAcc(method, branch) {
  switch (method) {
    case 'cash': return branchCash(branch);
    case 'mada': return L('mada');
    case 'transfer': return L('bank');
    case 'tabby': return L('tabby');
    case 'tamara': return L('tamara');
    default: return null;
  }
}

/* ---------- الإجماليات ---------- */
function lineGross(l) { return r2(num(l.qty) * num(l.price)); }
function lineDisc(l) { return r2(lineGross(l) * num(l.disc) / 100); }
function lineTotal(l) { return r2(lineGross(l) - lineDisc(l)); }
function docTotals(d) {
  const side = (DOC_TYPES[d.type] || {}).side;
  const lines = d.lines || [];
  const sub = r2(sum(lines, lineTotal));
  const discount = r2(num(d.discount));
  const after = r2(sub - discount);
  let net, vat, total;
  if (side === 'buy') { net = after; vat = r2(net * vatRate()); total = r2(net + vat); }
  else { total = after; net = r2(total / (1 + vatRate())); vat = r2(total - net); }
  const lineDiscs = r2(sum(lines, lineDisc));
  return { sub, discount, totalDiscount: r2(lineDiscs + discount), net, vat, total };
}
/** تقسيم الصافي بين بضاعة وخدمات (لحسابات مبيعات الأقسام وإيراد الخدمات) */
function splitNet(d) {
  const t = docTotals(d), sub = t.sub || 1;
  let svc = 0;
  for (const l of d.lines) if ((item(l.itemId) || {}).unit === 'خدمة') svc += lineTotal(l);
  const ratio = t.sub ? svc / sub : 0;
  const svcNet = r2(t.net * ratio);
  return { goods: r2(t.net - svcNet), services: svcNet, vat: t.vat, total: t.total, net: t.net };
}

/* ---------- الكميات المتبقية (كل مستند يتحول للي بعده بالمتبقي فقط) ---------- */
function consumed(srcId, idx, types) {
  let q = 0;
  for (const d of S.docs) {
    if (!types.includes(d.type) || !live(d)) continue;
    for (const l of d.lines) if (l.src && l.src.id === srcId && l.src.i === idx) q += num(l.qty);
  }
  return r3(q);
}
const NEXT = { quote: ['so'], so: ['dn'], dn: ['inv'], inv: ['sret'], po: ['grn'], grn: ['bill', 'pret'], bill: ['pret'] };
function remainingLines(src, nextType) {
  return src.lines.map((l, i) => {
    const used = consumed(src.id, i, [nextType]);
    return { ...l, rollId: nextType === 'sret' || nextType === 'pret' ? l.rollId : (nextType === 'dn' ? '' : l.rollId), qty: r3(num(l.qty) - used), src: { id: src.id, i } };
  }).filter(l => l.qty > 0.0001);
}
function soStatus(so) {
  const q = sum(so.lines, l => num(l.qty)), dl = sum(so.lines.map((l, i) => consumed(so.id, i, ['dn'])));
  if (so.status === 'cancelled') return 'ملغي';
  if (dl <= 0) return 'لم يُسلّم';
  if (dl + 0.0001 < q) return 'مسلّم جزئياً';
  const dns = docsOf('dn', d => live(d) && d.lines.some(l => l.src && l.src.id === so.id));
  const inv = dns.every(dn => dn.lines.every((l, i) => consumed(dn.id, i, ['inv']) + 0.0001 >= num(l.qty)));
  return inv ? 'مفوتر بالكامل' : 'مسلّم';
}

/* ---------- المدفوعات والتحصيل ---------- */
function invPaid(inv) {
  let p = 0;
  for (const d of S.docs) if (d.type === 'rv' && live(d)) for (const a of d.allocations || []) if (a.id === inv.id) p += num(a.amount);
  for (const m of S.memos || []) if (m.status === 'posted' && m.side === 'cust' && m.kind !== 'dn') for (const a of m.allocations || []) if (a.id === inv.id) p += num(a.amount);
  return r2(p);
}
function invReturned(inv) { return r2(sum(docsOf('sret', d => live(d) && d.srcId === inv.id), d => docTotals(d).total)); }
function invDue(inv) { return r2(docTotals(inv).total - invPaid(inv) - invReturned(inv)); }
function billPaid(b) {
  let p = 0;
  for (const d of S.docs) if (d.type === 'pv' && live(d)) for (const a of d.allocations || []) if (a.id === b.id) p += num(a.amount);
  for (const m of S.memos || []) if (m.status === 'posted' && m.side === 'supp' && m.kind === 'cn') for (const a of m.allocations || []) if (a.id === b.id) p += num(a.amount);
  return r2(p);
}
function billReturned(b) { return r2(sum(docsOf('pret', d => live(d) && d.srcId === b.id), d => docTotals(d).total)); }
function billDue(b) { return r2(docTotals(b).total - billPaid(b) - billReturned(b)); }
function custBalance(id, to) { return accBalance(L('ar'), { party: id, to }); }
function suppBalance(id, to) { return r2(-accBalance(L('ap'), { party: id, to })); }
/** التوزيع على بيانات البيع بالأقدم أولاً */
function allocateOldest(type, partner, amount, preferId) {
  const open = (type === 'customer' ? docsOf('inv', d => live(d) && d.partner === partner).map(d => ({ d, due: invDue(d) }))
    : docsOf('bill', d => live(d) && d.partner === partner).map(d => ({ d, due: billDue(d) })))
    .concat((S.memos || []).filter(m => m.status === 'posted' && m.kind === 'dn' && m.side === (type === 'customer' ? 'cust' : 'supp') && m.partner === partner).map(m => ({ d: m, due: memoDue(m) }))).filter(x => x.due > 0.004)
    .sort((a, b) => (a.d.id === preferId ? -1 : b.d.id === preferId ? 1 : (a.d.date + a.d.no).localeCompare(b.d.date + b.d.no)));
  const out = []; let left = r2(amount);
  for (const x of open) { if (left <= 0) break; const a = r2(Math.min(left, x.due)); out.push({ id: x.d.id, no: x.d.no, amount: a }); left = r2(left - a); }
  return out;
}

/* ---------- التحقق من المخزون والرولات ---------- */
function validateStockOut(d, branch) {
  const errs = [], warns = [], perItem = {}, perRoll = {};
  for (const l of d.lines) {
    const it = item(l.itemId);
    if (!it) { errs.push('صنف غير معروف في أحد السطور'); continue; }
    if (!isStock(it)) continue;
    const q = num(l.qty);
    if (q <= 0) { errs.push('كمية غير صحيحة للصنف ' + it.name); continue; }
    perItem[it.id] = (perItem[it.id] || 0) + q;
    if (isRollItem(it)) {
      if (!l.rollId) { errs.push('اختر الرول للصنف ' + it.name); continue; }
      const r = roll(l.rollId);
      if (!r || r.branch !== branch) { errs.push('الرول غير موجود في هذا الفرع: ' + it.name); continue; }
      if (d.type !== 'adj') {
        if (r.damaged) errs.push('الرول ' + r.no + ' معلّم تالف — صرفه بتسوية «تالف»');
        else if (resActive(r) && r.res.partner !== d.partner) errs.push('الرول ' + r.no + ' محجوز للعميل ' + partyName(r.res.partner) + ' حتى ' + r.res.until + (r.res.soNo ? ' (' + r.res.soNo + ')' : ''));
      }
      perRoll[l.rollId] = (perRoll[l.rollId] || 0) + q;
    }
  }
  for (const [id, q] of Object.entries(perItem)) {
    const have = stockQty(id, branch);
    if (q > have + 0.0001) errs.push('لا يوجد رصيد كافٍ: ' + item(id).name + ' (المتوفر ' + fmtQ(have) + ' والمطلوب ' + fmtQ(q) + ')');
  }
  for (const [rid, q] of Object.entries(perRoll)) {
    const rem = rollRemaining(rid), r = roll(rid);
    if (q > rem + 0.0001) errs.push('الرول ' + r.no + ' متبقٍ منه ' + fmtQ(rem) + ' م فقط ولا يكفي المطلوب ' + fmtQ(q) + ' م (منع تكرار الرول بما يتجاوز طوله)');
    else { const left = r3(rem - q); if (left > 0.0001 && left < S.settings.minCut) warns.push('الرول ' + r.no + ' سيبقى منه ' + fmtQ(left) + ' م (أقل من ' + S.settings.minCut + ' م)'); }
  }
  for (const x of lotMix(d.lines)) warns.push('الصنف ' + x.item.name + ' من تشغيلات مختلفة (' + x.lots.join('، ') + ') — ممكن يختلف اللون');
  return { errs, warns };
}
function stockOut(d, branch, sign = -1, projectId, base) {
  const ids = []; base = base || d.lines;
  for (const l of d.lines) {
    const it = item(l.itemId); if (!isStock(it)) continue;
    // بواقي الرول: الرول كان أقل من حد القص قبل هذا البيع (يُستخدم في جدول العمولة)
    if (d.type === 'inv' && sign < 0 && l.rollId) { const r = roll(l.rollId); l.remnant = !!(r && !r.piece && rollRemaining(l.rollId) < num(S.settings.minCut) - 1e-9); }
    const m = addMove({ date: d.date, itemId: it.id, branch, qty: sign * num(l.qty), cost: it.cost, rollId: l.rollId, refType: d.type, refId: d.id, refNo: d.no, projectId, li: base.indexOf(l) });
    l.cost = it.cost; ids.push(m.id);
  }
  return ids;
}
/** [[حساب القسم، حركة]] لحركات مستند */
const mvPairs = (ids, kind) => S.moves.filter(m => ids.includes(m.id)).map(m => [typeof kind === 'function' ? kind(m) : DL((item(m.itemId) || {}).dept, kind), m]);
const cogsOf = d => r2(sum(d.lines, l => { const it = item(l.itemId); return isStock(it) ? num(l.qty) * num(l.cost ?? it.cost) : 0; }));

/* ---------- الترحيل حسب النوع ---------- */
/** ترحيل ذرّي: أي خطأ في المنتصف يرجّع كل شيء (قيود، حركات، رولات، ترقيم، تكلفة) */
function postDoc(d, opts = {}) {
  const snap = { j: S.journals.length, m: S.moves.length, r: S.rolls.length, dc: S.docs.length, seq: { ...S.seq }, cost: S.items.map(i => [i, i.cost, i.lastCost]), no: d.no, st: d.status, je: (d.jeIds || []).slice(), mv: (d.moveIds || []).slice() };
  try { const res = postDocInner(d, opts); afterPostRolls(d); if (d.type === 'inv' && typeof promoAfterPost === 'function') promoAfterPost(d); return res; }
  catch (e) {
    S.journals.length = snap.j; S.moves.length = snap.m; S.rolls.length = snap.r; S.docs.length = snap.dc; S.seq = snap.seq;
    for (const [i, c, lc] of snap.cost) { i.cost = c; i.lastCost = lc; }
    d.no = snap.no; d.status = snap.st === 'posted' ? 'draft' : snap.st; d.jeIds = snap.je; d.moveIds = snap.mv; delete d.autoRv; delete d.autoRvs; delete d.autoPv;
    throw e;
  }
}
function postDocInner(d, opts = {}) {
  if (d.status === 'posted' || d.status === 'cancelled') throw new Error('المستند مرحّل أو ملغي');
  const T = DOC_TYPES[d.type];
  d.no = d.no || nextNo(T.p);
  d.date = d.date || today(); d.time = d.time || nowTime();
  for (const l of d.lines || []) if (!l.size) { const sz = lineAutoSize(item(l.itemId)); if (sz) l.size = sz; }
  d.jeIds = d.jeIds || []; d.moveIds = d.moveIds || [];
  d.by = d.by || (me() || {}).name;
  const ref = d.no;
  const pj = d.projectId || '';
  const je = (memo, lines) => { const j = postJE({ date: d.date, memo, ref, refType: d.type, refId: d.id, branch: d.branch, lines, projectId: pj, cc: d.cc || '' }); if (j) d.jeIds.push(j.id); return j; };

  switch (d.type) {
    case 'quote': d.status = 'confirmed'; d.validUntil = d.validUntil || addDays(d.date, 7); break;
    case 'so': d.status = 'confirmed'; break;
    case 'dn': {
      const v = validateStockOut(d, d.branch); if (v.errs.length) throw new Error(v.errs.join('\n'));
      const ids = stockOut(d, d.branch, -1, pj); d.moveIds.push(...ids);
      je('تكلفة ' + T.t + ' ' + ref, costMode() ? [...mvLines(mvPairs(ids, 'cogs'), 'dr'), ...mvLines(mvPairs(ids, 'inv'), 'cr')] : [...byAcc(cogsPairs(d, 'cogs'), 'dr'), ...byAcc(cogsPairs(d, 'inv'), 'cr')]);
      d.status = 'posted'; break;
    }
    case 'inv': {
      const c0 = cust(d.partner);
      if (!c0) throw new Error('اختر العميل');
      const t = docTotals(d), pays = invPays(d), paid = r2(Math.max(0, Math.min(sum(pays, p => p.a), t.total)));
      if (paid + 0.004 < t.total && c0.cash) throw new Error('بيان البيع الآجل أو الجزئي تحتاج عميل بالاسم (مو "عميل نقدي")');
      const direct = d.lines.some(l => !l.src);
      if (direct) {
        const sd = { ...d, lines: d.lines.filter(l => !l.src) };
        const v = validateStockOut(sd, d.branch); if (v.errs.length) throw new Error(v.errs.join('\n'));
      }
      const sp = splitNet(d);
      je('بيان بيع ' + ref, [{ acc: L('ar'), dr: sp.total, party: d.partner }, ...byAcc(salesPairs(d, sp.goods), 'cr'), { acc: L('services'), cr: sp.services }, { acc: L('vatOut'), cr: sp.vat }]);
      if (direct) {
        const sd = { ...d, lines: d.lines.filter(l => !l.src) };
        const ids = stockOut(sd, d.branch, -1, pj, d.lines); d.moveIds.push(...ids);
        d.lines.forEach(l => { if (!l.src) { const s = sd.lines.find(x => x === l); if (s) l.cost = s.cost; } });
        je('تكلفة مبيعات ' + ref, costMode() ? [...mvLines(mvPairs(ids, 'cogs'), 'dr'), ...mvLines(mvPairs(ids, 'inv'), 'cr')] : [...byAcc(cogsPairs(sd, 'cogs'), 'dr'), ...byAcc(cogsPairs(sd, 'inv'), 'cr')]);
      } else {
        d.lines.forEach(l => { const dn = doc(l.src.id); const dl = dn && dn.lines[l.src.i]; if (dl) { l.cost = dl.cost; l.rollId = dl.rollId; } });
      }
      d.dueDate = d.dueDate || addDays(d.date, c0.terms || S.settings.creditDays || 0);
      d.status = 'posted';
      if (paid > 0) {
        // دفع مقسّم (نقدي + مدى …): سند قبض آلي لكل طريقة، والزيادة (الباقي للعميل) تُخصم من النقدي
        let left = paid; const ids = [];
        for (const p of pays.slice().sort((a, b) => (a.m === 'cash') - (b.m === 'cash'))) {
          const a = r2(Math.min(p.a, left)); if (a <= 0) continue; left = r2(left - a);
          const rv = { id: uid(), type: 'rv', date: d.date, branch: d.branch, partyType: 'customer', partner: d.partner, amount: a, method: p.m, memo: 'تحصيل بيان بيع ' + ref + (pays.length > 1 ? ' — ' + (PAY[p.m] || p.m) : ''), auto: true, shiftId: d.shiftId, allocations: [] };
          S.docs.push(rv); postDoc(rv, { prefer: d.id }); ids.push(rv.id);
        }
        d.autoRv = ids[0]; if (ids.length > 1) d.autoRvs = ids; else delete d.autoRvs;
      }
      break;
    }
    case 'sret': {
      if (!d.reason) throw new Error('اختر سبب الإرجاع');
      const src = doc(d.srcId); if (!src) throw new Error('المرتجع لازم يكون من بيان بيع');
      for (const l of d.lines) { const sl = src.lines[l.src.i]; const avail = r3(num(sl.qty) - consumed(src.id, l.src.i, ['sret'])); if (num(l.qty) > avail + 0.0001) throw new Error('كمية المرتجع أكبر من المتبقي في بيان البيع'); }
      const sp = splitNet(d);
      je('مرتجع مبيعات ' + ref, [{ acc: L('salesRet'), dr: r2(sp.goods + sp.services) }, { acc: L('vatOut'), dr: sp.vat }, { acc: L('ar'), cr: sp.total, party: d.partner }]);
      if (d.restock !== false) {
        for (const l of d.lines) {
          const it = item(l.itemId); if (!isStock(it)) continue;
          const sl = src.lines[l.src.i]; l.cost = sl.cost ?? it.cost;
          let rid = '';
          if (isRollItem(it)) rid = newRoll(it.id, d.branch, num(l.qty), nextNo('RB', 4)).id;
          d.moveIds.push(addMove({ date: d.date, itemId: it.id, branch: d.branch, qty: num(l.qty), cost: l.cost, rollId: rid, refType: 'sret', refId: d.id, refNo: ref, li: d.lines.indexOf(l), src: l.src }).id);
          l.rollId = rid;
        }
        const ids = S.moves.filter(m => m.refId === d.id && m.refType === 'sret').map(m => m.id);
        je('إرجاع تكلفة ' + ref, costMode() ? [...mvLines(mvPairs(ids, 'inv'), 'dr'), ...mvLines(mvPairs(ids, 'cogs'), 'cr')] : [...byAcc(cogsPairs(d, 'inv'), 'dr'), ...byAcc(cogsPairs(d, 'cogs'), 'cr')]);
      }
      d.status = 'posted';
      if (d.refund && d.refund !== 'credit') {
        const pv = { id: uid(), type: 'pv', date: d.date, branch: d.branch, partyType: 'customer', partner: d.partner, acc: L('ar'), amount: docTotals(d).total, method: d.refund, memo: 'رد مبلغ مرتجع ' + ref, auto: true, allocations: [] };
        S.docs.push(pv); postDoc(pv); d.autoPv = pv.id;
      }
      break;
    }
    case 'po': {
      const t = docTotals(d);
      if (t.total > S.settings.poApproval && !d.approvedBy) { d.status = 'waiting'; return d; }
      d.status = 'confirmed'; break;
    }
    case 'grn': case 'ob': {
      let val = 0;
      for (const l of d.lines) {
        const it = item(l.itemId); if (!it || !isStock(it)) continue;
        const q = num(l.qty), cost = num(d.type === 'ob' ? (l.cost ?? l.price) : l.price);
        updateAvgCost(it.id, q, cost);
        const lens = isRollItem(it) ? parseRolls(l.rolls, q) : [q];
        l.rollIds = [];
        for (const len of lens) {
          const r = isRollItem(it) ? newRoll(it.id, d.branch, len) : null;
          if (r) { l.rollIds.push(r.id); if (l.lot) r.lot = String(l.lot).trim(); if (l.loc && hasBins(d.branch)) setRollLoc(r, l.loc); }
          d.moveIds.push(addMove({ date: d.date, itemId: it.id, branch: d.branch, qty: len, cost, rollId: r ? r.id : '', refType: d.type, refId: d.id, refNo: ref, li: d.lines.indexOf(l), pc: cost }).id);
        }
        l.cost = cost; val += q * cost;
      }
      val = r2(val); const invP = byAcc(cogsPairs(d, 'inv'), 'dr'); const dv = r2(val - sum(invP, 'dr')); if (invP.length && dv) invP[invP.length - 1].dr = r2(invP[invP.length - 1].dr + dv);
      if (d.type === 'grn') je('استلام بضاعة ' + ref, [...invP, { acc: L('grni'), cr: val }]);
      else je('رصيد افتتاحي للمخزون ' + ref, [...invP, { acc: L('openBal'), cr: val }]);
      d.status = 'posted'; break;
    }
    case 'bill': {
      if (!supp(d.partner)) throw new Error('اختر المورد');
      const t = docTotals(d);
      const fromGrn = d.lines.filter(l => l.src), direct = d.lines.filter(l => !l.src);
      let grnVal = 0, directVal = 0, directExp = 0; const dInv = [];
      const revalue = [];
      for (const l of fromGrn) {
        const g = doc(l.src.id); const gl = g && g.lines[l.src.i]; const gp = num(gl ? gl.price : l.price);
        grnVal += num(l.qty) * gp;
        // فرق سعر الفاتورة عن الاستلام: الجزء الموجود في المخزون يعدّل تكلفته، والمُباع يروح لفروقات الأسعار
        const it = item(l.itemId), ld = r2(lineTotal(l) - num(l.qty) * gp);
        if (it && isStock(it) && Math.abs(ld) >= 0.01) { const onHand = Math.max(0, Math.min(num(l.qty), stockQty(it.id))); const part = r2(ld * (num(l.qty) ? onHand / num(l.qty) : 0)); if (part) revalue.push({ it, part, onHand }); }
      }
      const dReval = [];
      for (const { it, part } of revalue) {
        const q = stockQty(it.id); if (q <= 0) continue;
        if (!costMode()) it.cost = r2(num(it.cost) + part / q);
        const byB = {}; for (const m of S.moves) if (m.itemId === it.id) byB[m.branch] = (byB[m.branch] || 0) + m.qty;
        const bs = Object.entries(byB).filter(([, x]) => x > 0.0001), tq = sum(bs, x => x[1]); let used = 0;
        bs.forEach(([b, x], i) => { const v = i < bs.length - 1 ? r2(part * x / tq) : r2(part - used); used += v; if (v) d.moveIds.push(addMove({ date: d.date, itemId: it.id, branch: b, qty: 0, cost: 0, val: v, pval: v, refType: 'bill', refId: d.id, refNo: ref, note: 'فرق سعر الفاتورة' }).id); });
        dReval.push([DL(it.dept, 'inv'), part]);
      }
      for (const l of direct) {
        const it = item(l.itemId); if (!it) continue;
        if (isStock(it)) {
          const q = num(l.qty), uc = q ? r2(lineTotal(l) / q) : num(l.price); updateAvgCost(it.id, q, uc); // تكلفة الوحدة بعد خصم السطر = نفس المقيد على المخزون
          const lens = isRollItem(it) ? parseRolls(l.rolls, q) : [q];
          for (const len of lens) { const r = isRollItem(it) ? newRoll(it.id, d.branch, len) : null; if (r && l.lot) r.lot = String(l.lot).trim(); d.moveIds.push(addMove({ date: d.date, itemId: it.id, branch: d.branch, qty: len, cost: uc, rollId: r ? r.id : '', refType: 'bill', refId: d.id, refNo: ref, li: d.lines.indexOf(l), pc: uc }).id); }
        }
        if (isStock(it)) { directVal += lineTotal(l); dInv.push([DL(it.dept, 'inv'), lineTotal(l)]); } else directExp += lineTotal(l);
      }
      grnVal = r2(grnVal); directVal = r2(directVal); directExp = r2(directExp);
      // فرق السعر بين الاستلام والفاتورة (أو الخصم العام) يُقيد على فروقات المخزون حتى يبقى حساب مخزون القسم مطابقاً لدفتر الحركات
      const revalT = r2(sum(dReval, x => x[1]));
      const diff = r2(t.net - grnVal - directVal - directExp - revalT);
      const revP = byAcc(dReval.filter(x => x[1] > 0), 'dr'), revN = byAcc(dReval.filter(x => x[1] < 0).map(([a, v]) => [a, -v]), 'cr');
      je('فاتورة مورد ' + ref + (d.supplierRef ? ' (' + d.supplierRef + ')' : ''), [
        { acc: L('grni'), dr: grnVal }, ...byAcc(dInv, 'dr'), ...revP, ...revN, { acc: L('miscExp'), dr: directExp }, { acc: L('priceDiff'), dr: Math.max(0, diff) }, { acc: L('vatIn'), dr: t.vat },
        { acc: L('priceDiff'), cr: Math.max(0, -diff) }, { acc: L('ap'), cr: t.total, party: d.partner }]);
      d.dueDate = d.dueDate || addDays(d.date, (supp(d.partner) || {}).terms || 30);
      d.status = 'posted'; break;
    }
    case 'pret': {
      const v = validateStockOut(d, d.branch); if (v.errs.length) throw new Error(v.errs.join('\n'));
      const t = docTotals(d);
      const ids = stockOut(d, d.branch, -1); d.moveIds.push(...ids);
      const cv = cogsOf(d), pdiff = r2(t.net - cv);
      // المخزون يخرج بمتوسط التكلفة، والفرق مع سعر الإرجاع على فروقات المخزون
      if (costMode()) je('مرتجع مشتريات ' + ref, [{ acc: L('ap'), dr: t.total, party: d.partner }, ...mvLines(mvPairs(ids, 'inv'), 'cr'), { acc: L('vatIn'), cr: t.vat }, { acc: L('priceDiff'), rest: 1, dr: 0, cr: 0 }]);
      else je('مرتجع مشتريات ' + ref, [{ acc: L('ap'), dr: t.total, party: d.partner }, { acc: L('priceDiff'), dr: Math.max(0, -pdiff) }, ...byAcc(cogsPairs(d, 'inv'), 'cr'), { acc: L('priceDiff'), cr: Math.max(0, pdiff) }, { acc: L('vatIn'), cr: t.vat }]);
      d.status = 'posted'; break;
    }
    case 'trf': {
      if (!d.toBranch || d.toBranch === d.branch) throw new Error('اختر فرعاً مستلماً مختلفاً');
      const v = validateStockOut(d, d.branch); if (v.errs.length) throw new Error(v.errs.join('\n'));
      const outIds = stockOut(d, d.branch, -1); d.moveIds.push(...outIds);
      // القيد: مدين بضاعة في الطريق [الفرع المستلم] / دائن مخزون القسم [الفرع المرسل]
      const outs = S.moves.filter(m => outIds.includes(m.id));
      const cr = byAcc(outs.map(m => [DL((item(m.itemId) || {}).dept, 'inv'), -mval(m)]), 'cr').map(l => ({ ...l, branch: d.branch }));
      const tv = r2(sum(cr, 'cr'));
      if (costMode() && outs.length) { je('إرسال تحويل ' + ref + ' إلى ' + branchName(d.toBranch), [{ acc: L('transit'), rest: 1, dr: 0, cr: 0, branch: d.toBranch }, ...mvLines(mvPairs(outIds, 'inv'), 'cr').map(l => ({ ...l, branch: d.branch }))]); d.transitJe = true; }
      else if (tv) { je('إرسال تحويل ' + ref + ' إلى ' + branchName(d.toBranch), [{ acc: L('transit'), dr: tv, branch: d.toBranch }, ...cr]); d.transitJe = true; }
      d.status = 'sent'; d.sentAt = new Date().toISOString(); break;
    }
    case 'iss': {
      if (!ISS_REASONS.includes(d.reason)) throw new Error('اختر سبب الصرف');
      if (d.reason === 'صرف لمشروع' && !d.projectId) throw new Error('اختر المشروع');
      const v = validateStockOut(d, d.branch); if (v.errs.length) throw new Error(v.errs.join('\n'));
      const ids = stockOut(d, d.branch, -1, pj); d.moveIds.push(...ids);
      const outs = S.moves.filter(m => ids.includes(m.id));
      const dr = byAcc(outs.map(m => [issAcc(d, item(m.itemId) || {}), -mval(m)]), 'dr'), cr = byAcc(outs.map(m => [DL((item(m.itemId) || {}).dept, 'inv'), -mval(m)]), 'cr');
      if (costMode()) { if (outs.length) je(d.reason + ' — ' + T.t + ' ' + ref, [...mvLines(mvPairs(ids, m => issAcc(d, item(m.itemId) || {})), 'dr'), ...mvLines(mvPairs(ids, 'inv'), 'cr')]); }
      else if (r2(sum(dr, 'dr'))) je(d.reason + ' — ' + T.t + ' ' + ref, [...dr, ...cr]);
      d.status = 'posted'; break;
    }
    case 'adj': {
      if (!d.reason) throw new Error('اختر سبب التسوية');
      const outs = d.lines.filter(l => num(l.qty) < 0).map(l => ({ ...l, qty: -num(l.qty) }));
      if (outs.length) { const v = validateStockOut({ lines: outs, type: 'adj' }, d.branch); if (v.errs.length) throw new Error(v.errs.join('\n')); }
      let val = 0;
      for (const l of d.lines) {
        const it = item(l.itemId); if (!isStock(it)) continue;
        const q = num(l.qty); let rid = l.rollId;
        if (q > 0 && isRollItem(it) && !rid) rid = newRoll(it.id, d.branch, q).id;
        d.moveIds.push(addMove({ date: d.date, itemId: it.id, branch: d.branch, qty: q, cost: it.cost, rollId: rid, refType: 'adj', refId: d.id, refNo: ref, note: d.reason, li: d.lines.indexOf(l) }).id);
        l.cost = it.cost; val += q * it.cost;
      }
      val = r2(val);
      { const lossAcc = d.reason === 'تالف' ? L('invDamage') : d.reason === 'مفقود' ? L('invLost') : L('invShort');
        const pr = d.lines.map(l => { const it = item(l.itemId); return isStock(it) ? [DL(it.dept, 'inv'), num(l.qty) * num(l.cost)] : null; }).filter(Boolean);
        const inc = byAcc(pr.filter(p => p[1] > 0), 'dr'), dec = byAcc(pr.filter(p => p[1] < 0).map(([a, v]) => [a, -v]), 'cr');
        const gain = r2(sum(inc, 'dr')), loss = r2(sum(dec, 'cr'));
        if (costMode()) {
          const ms = S.moves.filter(m => m.refId === d.id && m.refType === 'adj'), pos = ms.filter(m => m.qty > 0).map(m => m.id), neg = ms.filter(m => m.qty < 0).map(m => m.id);
          if (ms.length) je('تسوية مخزنية (' + d.reason + ') ' + ref, [...mvLines(mvPairs(pos, 'inv'), 'dr'), ...mvLines(mvPairs(neg, () => lossAcc), 'dr'), ...mvLines(mvPairs(neg, 'inv'), 'cr'), ...mvLines(mvPairs(pos, () => L('invGain')), 'cr')]);
        } else if (gain || loss) je('تسوية مخزنية (' + d.reason + ') ' + ref, [...inc, { acc: lossAcc, dr: loss }, ...dec, { acc: L('invGain'), cr: gain }]); }
      d.status = 'posted'; break;
    }
    case 'rv': {
      const a = payAcc(d.method, d.branch); if (!a) throw new Error('طريقة دفع غير صالحة لسند القبض');
      const amt = r2(num(d.amount)); if (amt <= 0) throw new Error('أدخل المبلغ');
      if (d.partyType === 'customer') {
        if (!cust(d.partner)) throw new Error('اختر العميل');
        d.allocations = allocateOldest('customer', d.partner, amt, opts.prefer);
        je(d.memo || ('سند قبض من ' + cust(d.partner).name), [{ acc: a, dr: amt, memo: PAY[d.method] }, { acc: L('ar'), cr: amt, party: d.partner }]);
      } else {
        if (!acc(d.acc)) throw new Error('اختر الحساب الدائن');
        je(d.memo || 'سند قبض', [{ acc: a, dr: amt }, { acc: d.acc, cr: amt }]);
      }
      d.status = 'posted'; break;
    }
    case 'pv': {
      const a = payAcc(d.method, d.branch); if (!a) throw new Error('طريقة دفع غير صالحة لسند الصرف');
      const amt = r2(num(d.amount)); if (amt <= 0) throw new Error('أدخل المبلغ');
      if (d.partyType === 'supplier') {
        if (!supp(d.partner)) throw new Error('اختر المورد');
        d.allocations = allocateOldest('supplier', d.partner, amt);
        je(d.memo || ('سند صرف للمورد ' + supp(d.partner).name), [{ acc: L('ap'), dr: amt, party: d.partner }, { acc: a, cr: amt }]);
      } else if (d.partyType === 'customer') {
        je(d.memo || 'رد مبلغ لعميل', [{ acc: L('ar'), dr: amt, party: d.partner }, { acc: a, cr: amt }]);
      } else {
        if (!acc(d.acc)) throw new Error('اختر الحساب المدين');
        if (d.vatIncluded) { const net = r2(amt / (1 + vatRate())); je(d.memo || 'سند صرف', [{ acc: d.acc, dr: net, party: d.empId || '' }, { acc: L('vatIn'), dr: r2(amt - net) }, { acc: a, cr: amt }]); }
        else je(d.memo || 'سند صرف', [{ acc: d.acc, dr: amt, party: d.empId || '' }, { acc: a, cr: amt }]);
      }
      d.status = 'posted'; break;
    }
    case 'tv': {
      const amt = r2(num(d.amount)); if (amt <= 0) throw new Error('أدخل المبلغ');
      if (!acc(d.fromAcc) || !acc(d.toAcc) || d.fromAcc === d.toAcc) throw new Error('اختر حسابين مختلفين');
      je(d.memo || 'سند تحويل', [{ acc: d.toAcc, dr: amt }, { acc: d.fromAcc, cr: amt }]);
      d.status = 'posted'; break;
    }
    case 'mj': {
      const lines = d.jl.map(l => ({ acc: l.acc, dr: num(l.dr), cr: num(l.cr), memo: l.memo, party: l.party || '', cc: l.cc || '', branch: l.branch || '' }));
      const dd = r2(sum(lines, 'dr')), cc = r2(sum(lines, 'cr'));
      if (Math.abs(dd - cc) > 0.001) throw new Error('القيد غير متوازن: مدين ' + fmt(dd) + ' / دائن ' + fmt(cc));
      const j = postJE({ date: d.date, memo: d.memo, ref, refType: 'mj', refId: d.id, branch: d.branch, lines, manual: true });
      d.jeIds.push(j.id); d.status = 'posted'; break;
    }
  }
  logAct('ترحيل ' + T.t, ref, d.id);
  return d;
}
function parseRolls(s, q) {
  const a = String(s || '').split(/[,،+\s]+/).map(num).filter(x => x > 0);
  if (!a.length) return [q];
  const t = r3(sum(a));
  if (Math.abs(t - q) > 0.001) throw new Error('مجموع أطوال الرولات (' + fmtQ(t) + ') لا يساوي الكمية (' + fmtQ(q) + ')');
  return a;
}
function receiveTransfer(d) {
  if (d.status !== 'sent') throw new Error('التحويل ليس في الطريق');
  d.lines.forEach((l, li) => {
    const it = item(l.itemId); if (!isStock(it)) return;
    if (l.rollId) {
      const r = roll(l.rollId);
      const remAtSource = rollRemaining(l.rollId);
      if (remAtSource <= 0.0001 && r) { r.branch = d.toBranch; r.loc = ''; d.moveIds.push(addMove({ date: today(), itemId: it.id, branch: d.toBranch, qty: num(l.qty), cost: l.cost, rollId: r.id, refType: 'trf', refId: d.id, refNo: d.no, li }).id); l.toRoll = r.id; }
      else { const nr = newRoll(it.id, d.toBranch, num(l.qty), (r ? r.no : 'R') + '-T'); if (r && r.lot) nr.lot = r.lot; d.moveIds.push(addMove({ date: today(), itemId: it.id, branch: d.toBranch, qty: num(l.qty), cost: l.cost, rollId: nr.id, refType: 'trf', refId: d.id, refNo: d.no, li }).id); l.toRoll = nr.id; }
    } else d.moveIds.push(addMove({ date: today(), itemId: it.id, branch: d.toBranch, qty: num(l.qty), cost: l.cost, refType: 'trf', refId: d.id, refNo: d.no, li }).id);
  });
  if (d.transitJe) {
    const ins = S.moves.filter(m => m.refId === d.id && m.qty > 0 && m.branch === d.toBranch);
    const dr = byAcc(ins.map(m => [DL((item(m.itemId) || {}).dept, 'inv'), mval(m)]), 'dr');
    const tv = r2(sum(dr, 'dr'));
    const j = costMode() ? (ins.length ? postJE({ date: today(), memo: 'استلام تحويل ' + d.no + ' من ' + branchName(d.branch), ref: d.no, refType: 'trf', refId: d.id, branch: d.toBranch, lines: [...mvLines(ins.map(m => [DL((item(m.itemId) || {}).dept, 'inv'), m]), 'dr'), { acc: L('transit'), rest: 1, dr: 0, cr: 0 }] }) : null) : tv && postJE({ date: today(), memo: 'استلام تحويل ' + d.no + ' من ' + branchName(d.branch), ref: d.no, refType: 'trf', refId: d.id, branch: d.toBranch, lines: [...dr, { acc: L('transit'), cr: tv }] });
    if (j) d.jeIds.push(j.id);
  }
  d.status = 'received'; d.receivedAt = new Date().toISOString(); d.receivedBy = (me() || {}).name;
  logAct('استلام تحويل', d.no, d.id);
}

/* ---------- الإلغاء: يعكس القيد وحركات المخزون ---------- */
function downstream(d) {
  return S.docs.filter(x => live(x) && x.id !== d.id && ((x.lines || []).some(l => l.src && l.src.id === d.id) || x.srcId === d.id || (x.allocations || []).some(a => a.id === d.id && !autoRvIds(d).includes(x.id))));
}
/** معرّف موافقة المدير المسجّلة في الخادم (للإلغاء من مستخدم بدون صلاحية) */
let CANCEL_APPROVAL = null;
function cancelDoc(d, reason) {
  if (d.status === 'cancelled') return;
  if (typeof gpGuardCancel === 'function') gpGuardCancel(d);
  if (d.type === 'so') for (const r of S.rolls) if (r.res && r.res.soId === d.id) releaseRoll(r, 'إلغاء ' + d.no);
  const ds = downstream(d).filter(x => !autoRvIds(d).includes(x.id) && x.id !== d.autoPv);
  if (ds.length) throw new Error('لا يمكن الإلغاء: يوجد مستندات مرتبطة (' + ds.map(x => x.no).join('، ') + ')');
  for (const id of autoRvIds(d)) { const rv = doc(id); if (rv && rv.status !== 'cancelled') cancelDoc(rv, 'إلغاء تلقائي مع ' + d.no); }
  if (d.autoPv) { const pv = doc(d.autoPv); if (pv && pv.status !== 'cancelled') cancelDoc(pv, 'إلغاء تلقائي مع ' + d.no); }
  for (const id of d.jeIds || []) reverseJE(id, 'إلغاء ' + d.no + (reason ? ' — ' + reason : ''));
  const rev = [];
  for (const id of d.moveIds || []) {
    const m = S.moves.find(x => x.id === id); if (!m) continue;
    rev.push(addMove({ date: today(), itemId: m.itemId, branch: m.branch, qty: -m.qty, cost: m.cost, val: -(m.val || 0), rollId: m.rollId, refType: d.type, refId: d.id, refNo: d.no, note: 'إلغاء', rev: m.id }).id);
    if (d.type === 'trf' && m.qty > 0 && m.rollId) { const r = roll(m.rollId); if (r && r.branch === d.toBranch && rollRemaining(r.id) <= 0.0001) r.branch = d.branch; }
  }
  if (d.type === 'trf') for (const l of d.lines) if (l.rollId) { const r = roll(l.rollId); if (r && r.branch !== d.branch && d.status === 'sent') r.branch = d.branch; }
  d.cancelMoves = rev;
  d.status = 'cancelled'; d.cancelledAt = new Date().toISOString(); d.cancelledBy = (me() || {}).name; d.cancelReason = reason || '';
  if (CANCEL_APPROVAL) d.cancelApproval = CANCEL_APPROVAL;
  logAct('إلغاء ' + DOC_TYPES[d.type].t, d.no + (reason ? ' — ' + reason : ''), d.id);
}

/* ---------- الرواتب ---------- */
const emp = id => S.employees.find(e => e.id === id);
function empGross(e) { return r2(num(e.salary) + num(e.housing) + num(e.transport) + num(e.otherAllow)); }
function loanDue(l, month) { if (l.status === 'cancelled') return 0; const paid = num(l.paidCount); if (paid >= num(l.installments)) return 0; if (l.startMonth && month < l.startMonth) return 0; return r2(Math.min(num(l.monthly), r2(num(l.amount) - paid * num(l.monthly)))); }
function payrollPreview(month, branch) {
  return S.employees.filter(e => e.active !== false && (!branch || e.branch === branch)).map(e => {
    const gross = empGross(e);
    const absent = S.attendance.filter(a => a.empId === e.id && monthOf(a.date) === month && a.status === 'absent').length;
    const absenceDed = r2(gross / 30 * absent);
    const ot = r2(sum(S.overtime.filter(o => o.empId === e.id && o.month === month && !o.payrunId), 'amount'));
    const loans = S.loans.filter(l => l.empId === e.id);
    const loanDed = r2(sum(loans, l => loanDue(l, month)));
    const comm = r2(sum((S.commPays || []).filter(p => p.emp === e.id && p.status === 'pending' && !p.payrunId), 'amount'));
    const g = gosiCalc(e, month), gosiEmp = g.emp, gosiEr = g.er;
    const net = r2(gross - absenceDed + ot + comm - loanDed - gosiEmp);
    return { empId: e.id, name: e.name, branch: e.branch, basic: num(e.salary), allow: r2(gross - num(e.salary)), gross, absent, absenceDed, ot, comm, loanDed, gosiBase: g.base, gosiEmp, gosiEr, net };
  });
}
function runPayroll(month, branch) {
  if (S.payruns.some(p => p.month === month && p.status !== 'cancelled' && (!p.branch || !branch || p.branch === branch))) throw new Error('مسير هذا الشهر مرحّل مسبقاً');
  const lines = payrollPreview(month, branch);
  if (!lines.length) throw new Error('لا يوجد موظفون');
  const pr = { id: uid(), no: nextNo('PAY', 4), month, branch: branch || '', lines, date: today(), status: 'posted', jeIds: [], by: (me() || {}).name };
  const byBranch = groupBy(lines, l => l.branch);
  for (const [b, ls] of Object.entries(byBranch)) {
    const sal = r2(sum(ls, l => l.gross - l.absenceDed)), ot = r2(sum(ls, 'ot')), loan = r2(sum(ls, 'loanDed')), net = r2(sum(ls, 'net'));
    const jl = [{ acc: L('salaryExp'), dr: sal, branch: b }, { acc: L('otExp'), dr: ot, branch: b }];
    for (const l of ls) if (l.comm) jl.push({ acc: L('commPay'), dr: l.comm, party: l.empId, branch: b });   // العمولات مصروفة مسبقاً عند اعتماد الدورة
    for (const l of ls) if (l.loanDed) jl.push({ acc: L('empAdv'), cr: l.loanDed, party: l.empId, branch: b });
    const gE = r2(sum(ls, l => num(l.gosiEmp))), gR = r2(sum(ls, l => num(l.gosiEr)));
    if (gR) jl.push({ acc: L('gosiExp'), dr: gR, branch: b });
    if (gE + gR) jl.push({ acc: L('gosiPay'), cr: r2(gE + gR), branch: b });
    jl.push({ acc: L('salaries'), cr: net, branch: b });
    const j = postJE({ date: today(), memo: 'مسير رواتب ' + monthName(month) + ' — ' + branchName(b), ref: pr.no, refType: 'pay', refId: pr.id, branch: b, lines: jl });
    if (j) pr.jeIds.push(j.id);
  }
  for (const l of lines) {
    for (const ln of S.loans.filter(x => x.empId === l.empId)) if (loanDue(ln, month) > 0) { ln.paidCount = num(ln.paidCount) + 1; (ln.deductions = ln.deductions || []).push({ month, payrun: pr.id }); }
    for (const o of S.overtime.filter(o => o.empId === l.empId && o.month === month && !o.payrunId)) o.payrunId = pr.id;
    if (l.comm) for (const p of (S.commPays || []).filter(p => p.emp === l.empId && p.status === 'pending' && !p.payrunId)) { p.status = 'paid'; p.payrunId = pr.id; p.paidDate = today(); }
  }
  S.payruns.push(pr); logAct('ترحيل مسير رواتب', monthName(month), pr.id);
  return pr;
}
function cancelPayroll(pr) {
  for (const id of pr.jeIds) reverseJE(id, 'إلغاء ' + pr.no);
  for (const ln of S.loans) if (ln.deductions) { const n = ln.deductions.length; ln.deductions = ln.deductions.filter(x => x.payrun !== pr.id); ln.paidCount = Math.max(0, num(ln.paidCount) - (n - ln.deductions.length)); }
  for (const o of S.overtime) if (o.payrunId === pr.id) o.payrunId = '';
  for (const p of S.commPays || []) if (p.payrunId === pr.id) { p.status = 'pending'; p.payrunId = ''; delete p.paidDate; }
  pr.status = 'cancelled'; logAct('إلغاء مسير رواتب', pr.no, pr.id);
}
/** صرف السلفة: قيد مدين سلف الموظفين */
function postLoan(l) {
  const e = emp(l.empId);
  const j = postJE({ date: l.date || today(), memo: (l.kind || 'سلفة') + ' — ' + (e ? e.name : ''), ref: l.no, refType: 'loan', refId: l.id, branch: e && e.branch, lines: [{ acc: L('empAdv'), dr: num(l.amount), party: l.empId }, { acc: payAcc(l.method || 'cash', e && e.branch), cr: num(l.amount) }] });
  l.jeId = j && j.id; l.status = 'posted';
}

/* ---------- الأصول والإهلاك الشهري ---------- */
function assetMonthly(a) { return r2((num(a.cost) - num(a.salvage)) / Math.max(1, num(a.life))); }
function assetAccum(a, to) { return r2(sum((a.depr || []).filter(x => !to || x.month <= to), 'amount')); }
function runDepreciation(month) {
  let total = 0; const done = [];
  for (const a of S.assets) {
    if (a.status === 'disposed' || (a.depr || []).some(x => x.month === month) || monthOf(a.date) > month) continue;
    const remaining = r2(num(a.cost) - num(a.salvage) - assetAccum(a));
    const amt = r2(Math.min(assetMonthly(a), remaining)); if (amt <= 0) continue;
    (a.depr = a.depr || []).push({ month, amount: amt }); total += amt; done.push(a);
  }
  total = r2(total);
  if (!total) throw new Error('لا يوجد إهلاك مستحق لهذا الشهر');
  const j = postJE({ date: month + '-28', memo: 'الإهلاك الشهري ' + monthName(month), ref: 'DEP-' + month, refType: 'dep', lines: [{ acc: L('depExp'), dr: total }, { acc: L('accumDep'), cr: total }] });
  for (const a of done) a.depr[a.depr.length - 1].jeId = j.id;
  logAct('ترحيل الإهلاك', monthName(month));
  return total;
}
function postAssetPurchase(a) {
  const j = postJE({ date: a.date, memo: 'شراء أصل: ' + a.name, ref: a.no, refType: 'asset', refId: a.id, branch: a.branch, lines: [{ acc: a.acc, dr: num(a.cost) }, { acc: a.payAcc || L('bank'), cr: num(a.cost) }] });
  a.jeId = j && j.id;
}

/* ---------- ورديات الكاشير ---------- */
function openShift(branch, float) {
  if (S.shifts.some(s => s.status === 'open' && s.cashierId === SESSION.userId)) throw new Error('لديك وردية مفتوحة');
  const sh = { id: uid(), no: nextNo('SH', 5), branch, cashierId: SESSION.userId, openAt: new Date().toISOString(), float: r2(float), status: 'open' };
  S.shifts.push(sh); logAct('فتح وردية', sh.no, sh.id); return sh;
}
function shiftCash(sh) {
  const cashAcc = branchCash(sh.branch);
  const end = sh.closeAt || '9999';
  let inflow = 0, byMethod = {};
  for (const d of S.docs) {
    if (!live(d) || (d.type !== 'rv' && d.type !== 'pv')) continue;
    if (d.shiftId !== sh.id) continue;
    const sign = d.type === 'rv' ? 1 : -1;
    byMethod[d.method] = r2((byMethod[d.method] || 0) + sign * num(d.amount));
    if (payAcc(d.method, d.branch) === cashAcc) inflow += sign * num(d.amount);
  }
  return { expected: r2(sh.float + inflow), cashIn: r2(inflow), byMethod, end };
}
function closeShift(sh, counted) {
  const c = shiftCash(sh);
  sh.closeAt = new Date().toISOString(); sh.counted = r2(counted); sh.expected = c.expected; sh.diff = r2(counted - c.expected); sh.byMethod = c.byMethod; sh.status = 'closed';
  if (Math.abs(sh.diff) > 0.004) {
    const cash = branchCash(sh.branch);
    const lines = sh.diff < 0 ? [{ acc: L('cashDiff'), dr: -sh.diff }, { acc: cash, cr: -sh.diff }] : [{ acc: cash, dr: sh.diff }, { acc: L('cashDiff'), cr: sh.diff }];
    const j = postJE({ memo: 'فرق نقدية الوردية ' + sh.no, ref: sh.no, refType: 'shift', refId: sh.id, branch: sh.branch, lines }); sh.jeId = j.id;
  }
  logAct('إغلاق وردية', sh.no + ' — الفرق ' + fmt(sh.diff), sh.id);
}
const myShift = () => S.shifts.find(s => s.status === 'open' && s.cashierId === SESSION.userId);
