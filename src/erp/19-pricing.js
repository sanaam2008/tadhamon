/* =====================================================================
   إدارة الأسعار والعروض
   - محرك السعر: قائمة أسعار العميل ← العرض الساري (أقل سعر) ← هدايا «اشترِ وخذ»
   - تعديل جماعي بفلاتر واسعة + مقارنة قبل/بعد مع التكلفة والهامش + اعتماد + جدولة
   - قوائم أسعار، عروض وتخفيضات، سجل أسعار، تنبيهات، حدود خصم لكل دور، حماية التكلفة
   ===================================================================== */
function PX() { for (const k of ['promos', 'priceLists', 'priceHist', 'priceBatches']) if (!Array.isArray(S[k])) S[k] = []; }
const DISC_DEF = { seller: 5, cashier: 5, storekeeper: 0, accountant: 5, branch_manager: 15, hr: 0 };
function discLimit(u) { if (!u) return 0; if (['owner', 'gm'].includes(u.role)) return 100; const L = S.settings.discLimits || {}; return num(L[u.role] ?? DISC_DEF[u.role] ?? S.settings.maxDiscount); }
const exVat = p => num(p) / (1 + vatRate());
const marginOf = (price, cost) => { const n = exVat(price); return n > 0 ? r2((n - num(cost)) / n * 100) : 0; };
const minMargin = () => num(S.settings.minMargin ?? 10);
const targetMargin = it => num((it && it.targetMargin) || S.settings.targetMargin || 35);
const ROUNDS = { '0.01': 'بدون تقريب', '0.5': 'لأقرب نصف ريال', '1': 'لأقرب ريال', '5': 'لأقرب 5', '9': 'ينتهي بـ9' };
function roundPrice(p, mode = S.settings.priceRound || '1') {
  p = num(p); if (p <= 0) return 0;
  if (mode === '0.01') return r2(p);
  if (mode === '0.5') return Math.round(p * 2) / 2;
  if (mode === '5') return Math.max(5, Math.round(p / 5) * 5);
  if (mode === '9') { const a = Math.floor(p / 10) * 10 + 9, b = a - 10; return b >= 9 && Math.abs(p - b) < Math.abs(a - p) ? b : a; }
  return Math.max(1, Math.round(p));
}
const priceFromMargin = (cost, m) => m >= 99.9 ? 0 : num(cost) / (1 - m / 100) * (1 + vatRate());
const priceFromMarkup = (cost, m) => num(cost) * (1 + m / 100) * (1 + vatRate());
function priceHistAdd(it, oldP, newP, reason, extra = {}) {
  PX(); if (r2(num(oldP)) === r2(num(newP))) return;
  S.priceHist.push({ id: uid(), itemId: it.id, at: new Date().toISOString(), date: today(), by: (me() || {}).name || '', old: r2(num(oldP)), new: r2(num(newP)), cost: num(it.cost), reason: reason || '', ...extra });
}
/* ---------- آخر بيع لكل صنف (للراكد) ---------- */
let _lsCache = { n: -1, m: {} };
function lastSaleMap() { if (_lsCache.n === S.moves.length) return _lsCache.m; const m = {}; for (const x of S.moves) if ((x.refType === 'inv' || x.refType === 'pos') && x.qty < 0 && (!m[x.itemId] || x.date > m[x.itemId])) m[x.itemId] = x.date; _lsCache = { n: S.moves.length, m }; return m; }
const staleDaysOf = it => { const d = lastSaleMap()[it.id]; return d ? daysBetween(d, today()) : 9999; };
/* ---------- النطاق: هل الصنف داخل نطاق عرض/فلتر ---------- */
const splitList = s => String(s || '').split(/[,،\s]+/).map(x => x.trim()).filter(Boolean);
function codeIn(code, spec) {
  if (!spec) return true; const c = String(code);
  return splitList(spec).some(p => { if (p.endsWith('*')) return c.toUpperCase().startsWith(p.slice(0, -1).toUpperCase()); const m = /^(\d+)-(\d+)$/.exec(p); return m && !/-/.test(c) ? +c >= +m[1] && +c <= +m[2] : c.toUpperCase() === p.toUpperCase(); });
}
function inScope(sc, it) {
  if (!sc) return true;
  if (sc.depts && sc.depts.length && !sc.depts.includes(it.dept)) return false;
  if (sc.codes && !codeIn(it.code, sc.codes)) return false;
  if (sc.widths && sc.widths.length && !sc.widths.includes(String(num(it.width)))) return false;
  if (sc.sizes && sc.sizes.length && !sc.sizes.includes(String(it.size || ''))) return false;
  if (sc.groups && sc.groups.length && !sc.groups.includes(it.group || '')) return false;
  if (sc.models && sc.models.length && !sc.models.includes(it.model || '')) return false;
  if (sc.suppliers && sc.suppliers.length && !sc.suppliers.includes(it.supplierId)) return false;
  if (sc.origins && sc.origins.length && !sc.origins.includes(it.origin || '')) return false;
  if (sc.colors && !splitList(sc.colors).some(c => (it.color || '').includes(c))) return false;
  if (sc.units && sc.units.length && !sc.units.includes(it.unit)) return false;
  return true;
}
/* ---------- العروض ---------- */
const PROMO_T = { pct: 'نسبة خصم %', amount: 'خصم مبلغ (ر.س)', fixed: 'سعر عرض ثابت', qty: 'خصم حسب الكمية', leftover: 'بواقي الرولات', stale: 'تصفية الراكد', gift: 'اشترِ وخذ هدية' };
function promoState(p, d = today()) { if (!p.active) return 'off'; if (p.from && d < p.from) return 'soon'; if (p.to && d > p.to) return 'ended'; return 'on'; }
function promoPrice(p, base) { const v = num(p.value); const x = p.type === 'amount' ? base - v : p.type === 'fixed' ? v : base * (1 - v / 100); return Math.max(0, r2(x)); }
function promoMatches(p, it, ctx = {}) {
  if (p.type === 'gift' || promoState(p, ctx.date || today()) !== 'on') return false;
  if (p.branches && p.branches.length && ctx.branch && !p.branches.includes(ctx.branch)) return false;
  if (p.retailOnly && ctx.list) return false;
  if (!inScope(p.scope, it)) return false;
  if (p.type === 'qty' && !(num(ctx.qty) >= num(p.minQty))) return false;
  if (p.type === 'leftover') { if (!ctx.rollId) return false; const r = roll(ctx.rollId); if (!r || rollRemaining(ctx.rollId) > num(p.leftoverM)) return false; }
  if (p.type === 'stale' && staleDaysOf(it) < num(p.staleDays)) return false;
  return true;
}
/* ---------- قوائم الأسعار ---------- */
function custList(custId) { PX(); const c = custId && cust(custId); return c && c.priceList ? S.priceLists.find(l => l.id === c.priceList && l.active !== false) : null; }
function listPriceOf(pl, it) { if (!pl) return num(it.price); const f = pl.prices && pl.prices[it.id]; if (f != null && f !== '') return num(f); return pl.kind === 'pct' ? roundPrice(num(it.price) * (1 + num(pl.pct) / 100), pl.round || S.settings.priceRound) : num(it.price); }
/** السعر النهائي لصنف في سياق: { customerId, branch, qty, rollId, date } */
function priceFor(it, ctx = {}) {
  PX(); const pl = custList(ctx.customerId), base = listPriceOf(pl, it);
  let best = null;
  for (const p of S.promos) if (promoMatches(p, it, { ...ctx, list: pl })) { const pr = promoPrice(p, base); if (pr < base - 0.004 && (!best || pr < best.price)) best = { price: pr, promo: p }; }
  // التصفية: سعرها يُطبّق لو أقل من العرض
  const clr = typeof clearFor === 'function' ? clearFor(it, ctx.rollId, ctx.date || today(), ctx.branch) : null;
  if (clr) { const pr = clrPrice(clr, base); if (pr < base - 0.004 && (!best || pr < best.price + 0.004)) best = { price: pr, clear: clr }; }
  return { base, price: best ? best.price : base, promo: best ? best.promo || null : null, clear: best ? best.clear || null : null, pct: best && base ? (base - best.price) / base * 100 : 0, list: pl };
}
/** تطبيق التسعير على مستند بيع (عرض سعر/أمر بيع/فاتورة/نقطة بيع) */
function applyPricing(W) {
  PX(); if (!W || !W.lines) return;
  const ctx = { customerId: W.partner, branch: W.branch, date: W.date || today() };
  for (const l of W.lines) {
    if (!l.itemId || l.gift) continue; const it = item(l.itemId); if (!it) continue;
    const pf = priceFor(it, { ...ctx, qty: num(l.qty), rollId: l.rollId });
    const fresh = l._pi === undefined ? r2(num(l.price)) === r2(num(it.price)) || !num(l.price) : l._pi !== l.itemId;
    if (fresh || r2(num(l.price)) === r2(num(l._base))) l.price = pf.base;
    if (l._pi === undefined && !fresh && l.promoDisc === undefined) l.promoDisc = num(l.disc) > 0 ? -1 : 0;
    l._base = pf.base; l._pi = l.itemId;
    const pd = pf.promo || pf.clear ? Math.round(pf.pct * 10000) / 10000 : 0;
    if (Math.abs(num(l.disc) - num(l.promoDisc)) < 1e-6) l.disc = pd;
    l.promoDisc = pd; l.promoId = pf.promo ? pf.promo.id : ''; l.promoName = pf.promo ? pf.promo.name : pf.clear ? 'تصفية: ' + pf.clear.name : '';
    l.clearId = pf.clear ? pf.clear.id : '';
  }
  // الهدايا
  const prev = W.lines.filter(l => l.gift); W.lines = W.lines.filter(l => !l.gift);
  for (const p of S.promos.filter(p => p.type === 'gift' && promoState(p, ctx.date) === 'on' && (!p.branches || !p.branches.length || p.branches.includes(W.branch)))) {
    const g = item(p.giftItemId); if (!g) continue;
    const q = sum(W.lines.filter(l => { const it = item(l.itemId); return it && inScope(p.scope, it); }), l => num(l.qty));
    const n = r3(Math.floor(q / Math.max(0.001, num(p.buyQty))) * num(p.giftQty)); if (!(n > 0)) continue;
    const old = prev.find(l => l.gift === p.id);
    const l = { itemId: g.id, qty: n, price: num(g.price), disc: 100, promoDisc: 100, gift: p.id, promoId: p.id, promoName: p.name, rollId: old ? old.rollId : '' };
    if (isRollItem(g) && (!l.rollId || rollRemaining(l.rollId) < n)) { const s = typeof suggestRoll === 'function' ? suggestRoll(g.id, W.branch, n, {}) : null; l.rollId = s ? s.roll.id : ''; }
    W.lines.push(l);
  }
}
/** حدود الخصم + حماية التكلفة قبل الحفظ */
async function pricingGuard(W) {
  const u = me() || {}, lim = discLimit(u), boss = ['owner', 'gm'].includes(u.role), t = docTotals(W);
  const over = W.lines.some(l => !l.gift && num(l.disc) > num(l.promoDisc) + lim + 1e-6) || (t.sub && num(W.discount) / t.sub * 100 > lim + 1e-6);
  if (over && !W.discApprovedBy) {
    if (boss) W.discApprovedBy = u.name;
    else { const a = await managerPin(`خصم يتجاوز حدك المسموح (${lim}%) — يحتاج اعتماد`, x => discLimit(x) > lim && isManager(x)); if (!a) return false; W.discApprovedBy = a.name; }
  }
  const below = W.lines.filter(l => { if (l.gift || !num(l.qty)) return false; const it = item(l.itemId); return it && isStock(it) && num(it.cost) > 0 && exVat(lineTotal(l) / num(l.qty)) < num(it.cost) - 0.005; });
  if (below.length && !W.belowCostBy) {
    if (boss) { if (!(await confirmBox('تنبيه: بيع تحت التكلفة للأصناف:\n' + below.map(l => item(l.itemId).name).join('\n') + '\nمتابعة؟'))) return false; W.belowCostBy = u.name; }
    else { const a = await managerPin('بيع تحت التكلفة: ' + below.map(l => item(l.itemId).name).join('، '), x => ['owner', 'gm'].includes(x.role)); if (!a) return false; W.belowCostBy = a.name; }
  }
  return true;
}
/* ---------- دفعات تعديل الأسعار ---------- */
function applyBatch(b) {
  PX(); const pl = b.target && b.target !== 'base' ? S.priceLists.find(l => l.id === b.target) : null;
  for (const r of b.rows) {
    const it = item(r.itemId); if (!it) continue;
    if (pl) { pl.prices = pl.prices || {}; const old = listPriceOf(pl, it); pl.prices[it.id] = r.new; priceHistAdd(it, old, r.new, b.reason, { batch: b.no, list: pl.name }); continue; }
    const old = num(it.price);
    priceHistAdd(it, old, r.new, b.reason, { batch: b.no });
    if (b.showOld && r.new < old) it.oldPrice = old; else if (r.new >= num(it.oldPrice)) it.oldPrice = 0;
    it.price = r.new; it.priceChangedAt = new Date().toISOString(); it.priceCost = num(it.cost); it.needPrint = true;
  }
  b.status = 'applied'; b.appliedAt = new Date().toISOString();
  logAct('تطبيق تعديل أسعار', b.no + ' — ' + b.rows.length + ' صنف');
}
function applyDueBatches() {
  PX(); const due = S.priceBatches.filter(b => b.status === 'scheduled' && b.effective <= today());
  if (!due.length) return 0; due.forEach(applyBatch); commit(); toast('طُبّق ' + due.length + ' تعديل أسعار مجدول', 'ok'); return due.length;
}
/* ---------- الفلاتر المشتركة ---------- */
const PB = { f: { depts: [], widths: [], sizes: [], groups: [], models: [] }, m: { target: 'base', type: 'pct', value: 5, round: '', guard: true, showOld: false, effective: '', reason: '' }, rows: null, sort: { k: 'code', d: 1 }, view: '' };
function itemFilter(f, br) {
  const sm = stockMap(br || undefined);
  return S.items.filter(it => it.active !== false && it.unit !== 'خدمة' || f.services).filter(it => {
    if (!inScope({ depts: f.depts, codes: f.codes, widths: f.widths, sizes: f.sizes, groups: f.groups, models: f.models, suppliers: f.supplier ? [f.supplier] : null, origins: f.origin ? [f.origin] : null, colors: f.color, units: f.unit ? [f.unit] : null }, it)) return false;
    if (f.q && !itemMatches(it, f.q)) return false;
    const p = num(it.price), c = num(it.cost), mg = marginOf(p, c), q = sm[it.id] || 0;
    if (f.pmin !== '' && f.pmin != null && p < num(f.pmin)) return false; if (f.pmax !== '' && f.pmax != null && p > num(f.pmax)) return false;
    if (f.cmin !== '' && f.cmin != null && c < num(f.cmin)) return false; if (f.cmax !== '' && f.cmax != null && c > num(f.cmax)) return false;
    if (f.mmin !== '' && f.mmin != null && mg < num(f.mmin)) return false; if (f.mmax !== '' && f.mmax != null && mg > num(f.mmax)) return false;
    if (f.stock === 'has' && !(q > 0)) return false; if (f.stock === 'none' && q > 0) return false;
    if (f.stock === 'stale' && staleDaysOf(it) < 90) return false; if (f.stock === 'below' && !(num(it.minQty) > 0 && q < num(it.minQty))) return false;
    if (f.flag === 'costup' && !costUp(it)) return false; if (f.flag === 'low' && !(mg < minMargin())) return false; if (f.flag === 'target' && !(mg < targetMargin(it))) return false; if (f.flag === 'noprice' && p > 0) return false;
    return true;
  });
}
const costUp = it => num(it.cost) > 0 && (num(it.priceCost) ? num(it.cost) > num(it.priceCost) * 1.005 : num(it.lastCost) > num(it.cost) * 1.005);
const distinct = f => [...new Set(S.items.map(f).filter(v => v !== '' && v != null && v !== 0))].sort((a, b) => String(a).localeCompare(String(b), 'ar', { numeric: true }));
function filterForm(f, cost) {
  const chips = (key, vals, lab = v => v) => `<div class="chips">${vals.map(v => `<button type="button" class="chip ${(f[key] || []).includes(String(v)) ? 'on' : ''}" data-ck="${key}" data-cv="${esc(String(v))}">${esc(lab(v))}</button>`).join('') || '<span class="muted small">—</span>'}</div>`;
  return `<div class="pfx">
    <div class="pf-row"><b>النوع (القسم)</b>${chips('depts', DEPTS)}</div>
    <div class="pf-row"><b>العرض</b>${chips('widths', distinct(i => num(i.width)).map(String), v => v + ' م')}</div>
    ${distinct(i => i.size).length ? `<div class="pf-row"><b>المقاس</b>${chips('sizes', distinct(i => i.size), szT)}</div>` : ''}
    ${distinct(i => i.group).length ? `<div class="pf-row"><b>المجموعة</b>${chips('groups', distinct(i => i.group), g => g + (groupName(g) ? ' ' + groupName(g) : ''))}</div>` : ''}
    ${distinct(i => i.model).length ? `<div class="pf-row"><b>الموديل</b>${chips('models', distinct(i => i.model))}</div>` : ''}
    <div class="form-grid">
      ${fld('رقم الصنف (مثال: 1001-1050, 2003, 06-123*)', `<input data-f="codes" dir="ltr" value="${esc(f.codes || '')}">`)}${fld('بحث ذكي (اسم، رقم، لون، مقاس، مجموعة)', `<input data-f="q" value="${esc(f.q || '')}">`)}
      ${fld('المورد', `<select data-f="supplier">${opt('', 'الكل', f.supplier)}${S.suppliers.map(s => opt(s.id, s.name, f.supplier)).join('')}</select>`)}${fld('المنشأ', `<select data-f="origin">${opt('', 'الكل', f.origin)}${distinct(i => i.origin).map(o => opt(o, o, f.origin)).join('')}</select>`)}
      ${fld('اللون يحتوي', `<input data-f="color" value="${esc(f.color || '')}">`)}${fld('الوحدة', `<select data-f="unit">${opt('', 'الكل', f.unit)}${UNITS.map(u => opt(u, u, f.unit)).join('')}</select>`)}
      ${fld('السعر من', `<input data-f="pmin" type="number" value="${esc(f.pmin ?? '')}">`)}${fld('السعر إلى', `<input data-f="pmax" type="number" value="${esc(f.pmax ?? '')}">`)}
      ${cost ? `${fld('التكلفة من', `<input data-f="cmin" type="number" value="${esc(f.cmin ?? '')}">`)}${fld('التكلفة إلى', `<input data-f="cmax" type="number" value="${esc(f.cmax ?? '')}">`)}${fld('الهامش % من', `<input data-f="mmin" type="number" value="${esc(f.mmin ?? '')}">`)}${fld('الهامش % إلى', `<input data-f="mmax" type="number" value="${esc(f.mmax ?? '')}">`)}` : ''}
      ${fld('المخزون', `<select data-f="stock">${[['', 'الكل'], ['has', 'فيه رصيد'], ['none', 'بدون رصيد'], ['stale', 'راكد +90 يوم'], ['below', 'تحت الحد الأدنى']].map(([k, t]) => opt(k, t, f.stock)).join('')}</select>`)}
      ${fld('تنبيه', `<select data-f="flag">${[['', '—'], ...(cost ? [['costup', 'التكلفة زادت والسعر ما تغيّر'], ['low', 'تحت الحد الأدنى للهامش'], ['target', 'تحت الهامش المستهدف']] : []), ['noprice', 'بدون سعر']].map(([k, t]) => opt(k, t, f.flag)).join('')}</select>`)}
    </div></div>`;
}
function bindFilter(root, f, redraw) {
  $$('[data-ck]', root).forEach(b => b.onclick = () => { const a = f[b.dataset.ck] || (f[b.dataset.ck] = []), v = b.dataset.cv, i = a.indexOf(v); if (i >= 0) a.splice(i, 1); else a.push(v); redraw(); });
  $$('[data-f]', root).forEach(el => { const set = () => { f[el.dataset.f] = el.value.trim(); redraw(); }; if (el.tagName === 'INPUT') liveInput(el, set, 350); else el.onchange = set; });
}
/* ---------- الصفحة ---------- */
const PTABS = [['cost', 'التكلفة والأسعار'], ['bulk', 'تعديل الأسعار الجماعي'], ['promos', 'العروض والتخفيضات'], ['lists', 'قوائم الأسعار'], ['hist', 'سجل الأسعار'], ['batches', 'دفعات التعديل'], ['alerts', 'تنبيهات التسعير'], ['clear', 'التصفية'], ['rules', 'الإعدادات']];
route('pricing', () => {
  guard('inventory'); PX(); applyDueBatches();
  const tab = CUR.q.get('t') || (canCost() ? 'cost' : 'bulk'); setTitle('الأسعار والعروض');
  view().innerHTML = `<div class="tabs">${PTABS.filter(([k]) => (k !== 'rules' || ['owner', 'gm'].includes(me().role)) && (k !== 'cost' || canCost())).map(([k, t]) => `<a class="tab ${k === tab ? 'on' : ''}" href="#/pricing?t=${k}">${t}</a>`).join('')}</div><div id="pv"></div>`;
  ({ cost: pCost, bulk: pBulk, promos: pPromos, lists: pLists, hist: pHist, batches: pBatches, alerts: pAlerts, clear: pClear, rules: pRules }[tab] || pBulk)($('#pv'));
});
/* ===== 1) التعديل الجماعي ===== */
function pBulk(box) {
  const cost = canCost(), f = PB.f, m = PB.m;
  if (CUR.q.get('flag')) { f.flag = CUR.q.get('flag'); PB.rows = null; }
  const matched = itemFilter(f);
  box.innerHTML = `<div class="card"><h3>1) اختر الأصناف <small class="muted">${matched.length} صنف مطابق</small></h3>${filterForm(f, cost)}<div class="toolbar"><button class="btn sm" id="pf-clr">مسح الفلاتر</button></div></div>
    <div class="card"><h3>2) طريقة التعديل</h3><div class="form-grid">
      ${fld('التعديل على', `<select id="pm-target">${opt('base', 'سعر البيع الأساسي (القطاعي)', m.target)}${S.priceLists.map(l => opt(l.id, 'قائمة: ' + l.name, m.target)).join('')}</select>`)}
      ${fld('الطريقة', `<select id="pm-type">${[['pct', 'زيادة/تخفيض بنسبة %'], ['amt', 'زيادة/تخفيض بمبلغ'], ['fixed', 'سعر ثابت'], ...(cost ? [['margin', 'التكلفة + هامش % (من السعر)'], ['markup', 'التكلفة + نسبة إضافة %'], ['lastcost', 'آخر تكلفة شراء + هامش %']] : [])].map(([k, t]) => opt(k, t, m.type)).join('')}</select>`)}
      ${fld(m.type === 'pct' ? 'النسبة % (سالب = تخفيض)' : m.type === 'amt' ? 'المبلغ (سالب = تخفيض)' : m.type === 'fixed' ? 'السعر الجديد' : 'الهامش/النسبة %', `<input id="pm-val" type="number" step="0.01" value="${esc(m.value)}">`)}
      ${fld('التقريب', `<select id="pm-round">${opt('', 'حسب الإعداد العام (' + ROUNDS[S.settings.priceRound || '1'] + ')', m.round)}${Object.entries(ROUNDS).map(([k, t]) => opt(k, t, m.round)).join('')}</select>`)}
      ${fld('يبدأ من تاريخ', `<input id="pm-eff" type="date" value="${esc(m.effective || today())}">`)}${fld('السبب', `<input id="pm-reason" value="${esc(m.reason || '')}" placeholder="مثال: زيادة المورد 7%">`)}
      ${cost ? fld('حماية الهامش', `<label class="chk"><input type="checkbox" id="pm-guard" ${m.guard ? 'checked' : ''}> لا تعتمد سعراً تحت التكلفة أو تحت ${minMargin()}% هامش</label>`, 'chk') : ''}
      ${fld('عرض السعر القديم', `<label class="chk"><input type="checkbox" id="pm-old" ${m.showOld ? 'checked' : ''}> عند التخفيض: اطبع السعر القديم مشطوباً على البطاقة</label>`, 'chk')}
    </div><div class="toolbar"><button class="btn primary" id="pm-prev">معاينة المقارنة قبل/بعد</button><button class="btn" id="pm-xdown">⬇ ورقة أسعار Excel</button><label class="btn">⬆ رفع أسعار من Excel<input type="file" id="pm-xup" accept=".xlsx,.xls" hidden></label></div></div>
    <div id="pm-out"></div>`;
  const redraw = () => { PB.rows = null; pBulk(box); };
  bindFilter(box, f, redraw);
  $('#pf-clr').onclick = () => { PB.f = { depts: [], widths: [], sizes: [], groups: [], models: [] }; PB.rows = null; go('#/pricing?t=bulk'); };
  const rd = () => { m.target = $('#pm-target').value; m.type = $('#pm-type').value; m.value = num($('#pm-val').value); m.round = $('#pm-round').value; m.effective = $('#pm-eff').value; m.reason = $('#pm-reason').value.trim(); m.guard = $('#pm-guard') ? $('#pm-guard').checked : true; m.showOld = $('#pm-old').checked; };
  $('#pm-type').onchange = () => { rd(); pBulk(box); };
  const curOf = it => m.target === 'base' ? num(it.price) : listPriceOf(S.priceLists.find(l => l.id === m.target), it);
  const calc = it => { const c = curOf(it), v = m.value, rm = m.round || S.settings.priceRound || '1'; let p = m.type === 'pct' ? c * (1 + v / 100) : m.type === 'amt' ? c + v : m.type === 'fixed' ? v : m.type === 'margin' ? priceFromMargin(it.cost, v) : m.type === 'markup' ? priceFromMarkup(it.cost, v) : priceFromMargin(num(it.lastCost) || num(it.cost), v); return roundPrice(p, rm); };
  const build = (newMap) => {
    const sm = stockMap();
    PB.rows = matched.map(it => { const c = curOf(it), n = newMap ? (newMap[it.id] ?? c) : calc(it); return { it, cur: c, nw: n, q: sm[it.id] || 0, sel: true, edited: !!newMap }; });
    PB.rows.forEach(r => { if (m.guard && cost && r.nw > 0 && marginOf(r.nw, r.it.cost) < minMargin()) r.sel = false; if (r2(r.nw) === r2(r.cur)) r.sel = false; });
    drawPrev();
  };
  $('#pm-prev').onclick = () => { rd(); if (!matched.length) return toast('لا توجد أصناف مطابقة', 'err'); build(); };
  $('#pm-xdown').onclick = () => { rd(); const aoa = [['رقم الصنف', 'الاسم', 'القسم', 'العرض', 'المقاس', ...(cost ? ['التكلفة'] : []), 'السعر الحالي', 'السعر الجديد']].concat(matched.map(it => [it.code, it.name, it.dept, num(it.width) || '', it.size || '', ...(cost ? [num(it.cost)] : []), curOf(it), ''])); const ws = XLSX.utils.aoa_to_sheet(aoa); ws['!cols'] = [{ wch: 10 }, { wch: 32 }, { wch: 16 }, { wch: 7 }, { wch: 8 }, { wch: 10 }, { wch: 12 }, { wch: 12 }]; const wb = XLSX.utils.book_new(); wb.Workbook = { Views: [{ RTL: true }] }; XLSX.utils.book_append_sheet(wb, ws, 'الأسعار'); XLSX.writeFile(wb, 'ورقة-الأسعار-' + today() + '.xlsx'); };
  $('#pm-xup').onchange = async e => {
    const fl = e.target.files[0]; e.target.value = ''; if (!fl) return; rd();
    try {
      const wb = XLSX.read(await fl.arrayBuffer(), { type: 'array' }); const rs = XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { defval: '' });
      const map = {}; let bad = [];
      for (const r of rs) { const code = String(r['رقم الصنف']).trim(), np = r['السعر الجديد']; if (!code || np === '' || np == null) continue; const it = S.items.find(i => String(i.code) === code); if (!it || !(num(np) > 0)) { bad.push(code); continue; } map[it.id] = r2(num(np)); }
      const ids = Object.keys(map); if (!ids.length) return toast('ما لقيت أسعار جديدة في الملف (عمود «السعر الجديد»)', 'err');
      PB.f = { depts: [], widths: [], sizes: [], groups: [], models: [] }; const sm = stockMap();
      PB.rows = ids.map(id => { const it = item(id), c = curOf(it); return { it, cur: c, nw: map[id], q: sm[id] || 0, sel: r2(c) !== map[id], edited: true }; });
      drawPrev(); toast(ids.length + ' سعر من Excel' + (bad.length ? ' — مرفوض: ' + bad.slice(0, 5).join('، ') : ''), bad.length ? 'warn' : 'ok');
    } catch (err) { toast('ملف غير صالح: ' + err.message, 'err'); }
  };
  function drawPrev() {
    const out = $('#pm-out'); if (!PB.rows) { out.innerHTML = ''; return; }
    const rows = PB.rows.map(r => ({ ...r, d: r2(r.nw - r.cur), dp: r.cur ? r2((r.nw - r.cur) / r.cur * 100) : 0, m0: marginOf(r.cur, r.it.cost), m1: marginOf(r.nw, r.it.cost), imp: r2((r.nw - r.cur) * r.q), bad: cost && r.nw > 0 && exVat(r.nw) < num(r.it.cost), low: cost && marginOf(r.nw, r.it.cost) < minMargin() }));
    const sk = PB.sort.k, dir = PB.sort.d, val = r => ({ code: +r.it.code || r.it.code, name: r.it.name, dept: r.it.dept, w: num(r.it.width), cost: num(r.it.cost), cur: r.cur, nw: r.nw, d: r.d, dp: r.dp, m0: r.m0, m1: r.m1, q: r.q, imp: r.imp }[sk]);
    rows.sort((a, b) => { const x = val(a), y = val(b); return (typeof x === 'number' && typeof y === 'number' ? x - y : String(x).localeCompare(String(y), 'ar', { numeric: true })) * dir; });
    const shown = rows.filter(r => !PB.view || (PB.view === 'sel' ? r.sel : PB.view === 'flag' ? r.bad || r.low : PB.view === 'up' ? r.d > 0 : r.d < 0));
    const sel = rows.filter(r => r.sel);
    const H = (k, t) => `<th class="srt" data-k="${k}">${t}${sk === k ? (dir > 0 ? ' ▲' : ' ▼') : ''}</th>`;
    out.innerHTML = `<div class="card"><h3>3) المقارنة قبل/بعد <small class="muted">${esc(m.target === 'base' ? 'سعر البيع الأساسي' : 'قائمة ' + (S.priceLists.find(l => l.id === m.target) || {}).name)} · الأسعار شاملة الضريبة${cost ? ' · الهامش محسوب على السعر قبل الضريبة' : ''}</small></h3>
      ${kpis([{ t: 'المحدد للاعتماد', v: sel.length + ' / ' + rows.length }, { t: 'متوسط التغير', v: pct(sel.length ? sum(sel, 'dp') / sel.length : 0) }, { t: 'زيادة', v: sel.filter(r => r.d > 0).length }, { t: 'تخفيض', v: sel.filter(r => r.d < 0).length }, ...(cost ? [{ t: 'تحت التكلفة', v: rows.filter(r => r.bad).length, cls: rows.some(r => r.bad) ? 'bad' : '' }, { t: 'تحت ' + minMargin() + '% هامش', v: rows.filter(r => r.low).length, cls: rows.some(r => r.low) ? 'warn' : '' }, { t: 'أثره على قيمة المخزون بسعر البيع', v: money(sum(sel, 'imp')) }] : [])])}
      <div class="toolbar">${[['', 'الكل'], ['sel', 'المحدد'], ['flag', 'تنبيهات'], ['up', 'زيادة'], ['down', 'تخفيض']].map(([k, t]) => `<button class="btn sm ${PB.view === k ? 'primary' : ''}" data-vw="${k}">${t}</button>`).join('')}<button class="btn sm" id="pv-all">تحديد الكل</button><button class="btn sm" id="pv-none">إلغاء التحديد</button><button class="btn sm" id="pv-out">طباعة / PDF / Excel / Word</button></div>
      <div class="tbl-wrap"><table class="tbl pcmp"><thead><tr><th></th>${H('code', 'الرقم')}${H('name', 'الصنف')}${H('dept', 'القسم')}${H('w', 'العرض/المقاس')}${cost ? H('cost', 'التكلفة') : ''}${H('cur', 'السعر الحالي')}${H('nw', 'السعر الجديد')}${H('d', 'الفرق')}${H('dp', 'الفرق %')}${cost ? H('m0', 'الهامش قبل') + H('m1', 'الهامش بعد') : ''}${H('q', 'الرصيد')}${cost ? H('imp', 'الأثر') : ''}<th></th></tr></thead><tbody>
      ${shown.map(r => `<tr class="${r.bad ? 'badrow' : r.low ? 'flagrow' : ''}" data-id="${r.it.id}"><td><input type="checkbox" class="pv-s" ${r.sel ? 'checked' : ''}></td><td class="nw">${esc(r.it.code)}</td><td>${esc(r.it.name)}</td><td>${esc(r.it.dept || '')}</td><td class="nw">${num(r.it.width) ? r.it.width + ' م' : ''}${r.it.size ? ' ' + esc(szT(r.it.size)) : ''}</td>${cost ? `<td class="n">${fmt(r.it.cost)}</td>` : ''}<td class="n">${fmt(r.cur)}</td><td><input class="pv-n" type="number" step="0.01" value="${r.nw}" style="width:92px"></td><td class="n ${r.d < 0 ? 'bad' : r.d > 0 ? 'okc' : ''}">${fmt(r.d)}</td><td class="n">${fmt(r.dp, 1)}%</td>${cost ? `<td class="n">${fmt(r.m0, 1)}%</td><td class="n ${r.low ? 'bad' : ''}">${fmt(r.m1, 1)}%</td>` : ''}<td class="n">${fmtQ(r.q)}</td>${cost ? `<td class="n">${fmt(r.imp)}</td>` : ''}<td>${r.bad ? badge('تحت التكلفة', 'bad') : r.low ? badge('هامش منخفض', 'warn') : ''}</td></tr>`).join('') || '<tr><td colspan="15" class="empty">لا شيء</td></tr>'}</tbody></table></div>
      <div class="toolbar sticky-actions"><button class="btn primary" id="pv-ok">اعتماد ${sel.length} سعر${m.effective && m.effective > today() ? ' (مجدول ' + esc(m.effective) + ')' : ''}</button><button class="btn" id="pv-cancel">إلغاء المعاينة</button></div></div>`;
    const R = id => PB.rows.find(r => r.it.id === id);
    $$('th.srt', out).forEach(th => th.onclick = () => { PB.sort = { k: th.dataset.k, d: PB.sort.k === th.dataset.k ? -PB.sort.d : 1 }; drawPrev(); });
    $$('[data-vw]', out).forEach(b => b.onclick = () => { PB.view = b.dataset.vw; drawPrev(); });
    $$('tr[data-id]', out).forEach(tr => { const r = R(tr.dataset.id); $('.pv-s', tr).onchange = e => { r.sel = e.target.checked; drawPrev(); }; $('.pv-n', tr).onchange = e => { r.nw = r2(num(e.target.value)); r.sel = r.nw > 0 && r2(r.nw) !== r2(r.cur); drawPrev(); }; });
    $('#pv-all').onclick = () => { shown.forEach(x => R(x.it.id).sel = true); drawPrev(); };
    $('#pv-none').onclick = () => { shown.forEach(x => R(x.it.id).sel = false); drawPrev(); };
    $('#pv-cancel').onclick = () => { PB.rows = null; drawPrev(); };
    $('#pv-out').onclick = () => { const cols = [C('code', 'الرقم'), C('name', 'الصنف'), C('dept', 'القسم'), ...(cost ? [C('cost', 'التكلفة', 'money')] : []), C('cur', 'السعر الحالي', 'money'), C('nw', 'السعر الجديد', 'money'), C('d', 'الفرق', 'money'), C('dp', 'الفرق %', 'pct'), ...(cost ? [C('m0', 'الهامش قبل', 'pct'), C('m1', 'الهامش بعد', 'pct')] : []), C('s', 'معتمد')]; showOutput('مقارنة الأسعار قبل وبعد', paper('مقارنة الأسعار قبل وبعد', metaGrid([['الطريقة', $('#pm-type').selectedOptions[0].text + ' ' + m.value], ['يبدأ', m.effective || today()], ['السبب', m.reason || '—'], ['الأصناف', rows.length]]) + table(cols, rows.map(r => ({ code: r.it.code, name: r.it.name, dept: r.it.dept, cost: num(r.it.cost), cur: r.cur, nw: r.nw, d: r.d, dp: r.dp, m0: r.m0, m1: r.m1, s: r.sel ? '✔' : '' }))), { kind: 'تقرير التسعير' }), { fileName: 'مقارنة-الأسعار' }); };
    $('#pv-ok').onclick = async () => {
      const ss = PB.rows.filter(r => r.sel && r.nw > 0); if (!ss.length) return toast('ما فيه أسعار محددة', 'err');
      if (cost && m.guard && ss.some(r => marginOf(r.nw, r.it.cost) < minMargin())) return toast('فيه أسعار تحت الحد الأدنى للهامش — ألغِ تحديدها أو أوقف حماية الهامش', 'err');
      if (!(await confirmBox(`اعتماد ${ss.length} سعر جديد${m.effective > today() ? ' يبدأ ' + m.effective : ' من اليوم'}؟`))) return;
      let ap = me(); if (!['owner', 'gm'].includes(ap.role)) { ap = await managerPin('اعتماد تعديل الأسعار', u => ['owner', 'gm'].includes(u.role)); if (!ap) return; }
      const b = { id: uid(), no: nextNo('PRC', 4), at: new Date().toISOString(), by: me().name, approvedBy: ap.name, effective: m.effective || today(), target: m.target, showOld: m.showOld, reason: m.reason || '', method: $('#pm-type').selectedOptions[0].text + ' ' + m.value, status: 'scheduled', rows: ss.map(r => ({ itemId: r.it.id, code: r.it.code, name: r.it.name, old: r.cur, new: r2(r.nw), cost: num(r.it.cost) })) };
      S.priceBatches.push(b); logAct('اعتماد تعديل أسعار', b.no + ' — ' + ss.length + ' صنف');
      if (b.effective <= today()) applyBatch(b);
      commit(); PB.rows = null;
      if (b.status === 'applied' && m.target === 'base' && await confirmBox(`تم تطبيق ${ss.length} سعر (${b.no}).\nتطبع بطاقات الأسعار الجديدة الحين؟`, 'طباعة البطاقات')) return openLabels('price', ss.map(r => ({ item: r.it, qty: 1 })));
      toast(b.status === 'applied' ? 'تم تطبيق الأسعار ' + b.no : 'تمت الجدولة ' + b.no + ' — تُطبّق ' + b.effective, 'ok'); go('#/pricing?t=batches');
    };
  }
  drawPrev();
}
/* ===== 2) العروض والتخفيضات ===== */
function pPromos(box) {
  const ST = { on: ['ساري', 'ok'], soon: ['قادم', 'info'], ended: ['منتهي', 'muted'], off: ['موقوف', 'muted'] };
  const rows = S.promos.slice().reverse();
  const scopeTxt = p => { const s = p.scope || {}; return [s.depts && s.depts.length ? s.depts.join('، ') : '', s.codes ? 'أرقام ' + s.codes : '', s.widths && s.widths.length ? 'عرض ' + s.widths.join('/') : '', s.sizes && s.sizes.length ? 'مقاس ' + s.sizes.join('/') : ''].filter(Boolean).join(' · ') || 'كل الأصناف'; };
  const valTxt = p => p.type === 'pct' || p.type === 'qty' || p.type === 'leftover' || p.type === 'stale' ? (p.type === 'amount' ? money(p.value) : p.value + '%') + (p.type === 'qty' ? ' من ' + p.minQty : p.type === 'leftover' ? ' للرول ≤ ' + p.leftoverM + ' م' : p.type === 'stale' ? ' للراكد ' + p.staleDays + ' يوم' : '') : p.type === 'amount' ? money(p.value) + ' خصم' : p.type === 'fixed' ? money(p.value) : p.type === 'gift' ? `كل ${p.buyQty} ← ${p.giftQty} ${(item(p.giftItemId) || {}).name || ''}` : '';
  box.innerHTML = `<div class="toolbar"><button class="btn primary" id="pr-new">+ عرض جديد</button><span class="muted small">العرض يتطبق تلقائياً في نقطة البيع والفواتير وعروض الأسعار، وتطلع البطاقة بسعر العرض والسعر القديم مشطوب.</span></div>
    <div class="card">${table([{ k: 'no', t: 'الرقم' }, { k: 'name', t: 'العرض' }, { k: 'type', t: 'النوع', v: p => PROMO_T[p.type] }, { k: 'val', t: 'القيمة', v: valTxt }, { k: 'sc', t: 'النطاق', v: scopeTxt }, { k: 'n', t: 'أصناف', f: 'num', v: p => S.items.filter(i => inScope(p.scope, i)).length }, { k: 'from', t: 'من' }, { k: 'to', t: 'إلى' }, { k: 'b', t: 'الفروع', v: p => p.branches && p.branches.length ? p.branches.map(branchName).join('، ') : 'كل الفروع' }, { k: 'st', t: 'الحالة', f: 'html', v: p => badge(...ST[promoState(p)]) }], rows, { onRow: 1, empty: 'لا توجد عروض' })}</div>`;
  bindRows(box, rows, p => promoModal(p));
  $('#pr-new').onclick = () => promoModal();
}
async function promoModal(p) {
  const isNew = !p; p = p ? JSON.parse(JSON.stringify(p)) : { id: uid(), type: 'pct', value: 10, from: today(), to: addDays(today(), 14), active: true, branches: [], scope: { depts: [], widths: [], sizes: [], groups: [], models: [] } };
  p.scope = p.scope || {}; ['depts', 'widths', 'sizes'].forEach(k => p.scope[k] = p.scope[k] || []);
  const body = () => `<div class="form-grid">${fld('اسم العرض', `<input id="pp-name" value="${esc(p.name || '')}" placeholder="مثال: تخفيضات الصيف">`)}${fld('النوع', `<select id="pp-type">${Object.entries(PROMO_T).map(([k, t]) => opt(k, t, p.type)).join('')}</select>`)}
    ${p.type !== 'gift' ? fld(p.type === 'amount' ? 'مبلغ الخصم (ر.س)' : p.type === 'fixed' ? 'سعر العرض (ر.س)' : 'نسبة الخصم %', `<input id="pp-val" type="number" step="0.01" value="${esc(p.value ?? '')}">`) : ''}
    ${p.type === 'qty' ? fld('الحد الأدنى للكمية في السطر', `<input id="pp-minq" type="number" step="0.01" value="${esc(p.minQty ?? 50)}">`) : ''}
    ${p.type === 'leftover' ? fld('الرول المتبقي منه أقل من أو يساوي (م)', `<input id="pp-left" type="number" step="0.1" value="${esc(p.leftoverM ?? 6)}">`) : ''}
    ${p.type === 'stale' ? fld('لم يُبع منذ (يوم)', `<input id="pp-stale" type="number" value="${esc(p.staleDays ?? 180)}">`) : ''}
    ${p.type === 'gift' ? `${fld('كل كمية مشتراة', `<input id="pp-buy" type="number" step="0.01" value="${esc(p.buyQty ?? 20)}">`)}${fld('الهدية (صنف)', `<select id="pp-gift">${S.items.map(i => opt(i.id, codeTxt(i.code) + ' ' + i.name, p.giftItemId)).join('')}</select>`)}${fld('كمية الهدية', `<input id="pp-gq" type="number" step="0.01" value="${esc(p.giftQty ?? 1)}">`)}` : ''}
    ${fld('من تاريخ', `<input id="pp-from" type="date" value="${esc(p.from || '')}">`)}${fld('إلى تاريخ', `<input id="pp-to" type="date" value="${esc(p.to || '')}">`)}
    ${fld('ساري', `<label class="chk"><input type="checkbox" id="pp-act" ${p.active ? 'checked' : ''}> مفعّل</label>`, 'chk')}${fld('العملاء', `<label class="chk"><input type="checkbox" id="pp-retail" ${p.retailOnly ? 'checked' : ''}> لعملاء القطاعي فقط (لا يُجمع مع قوائم الأسعار الخاصة)</label>`, 'chk')}</div>
    <h4>الفروع <small class="muted">(بدون تحديد = كل الفروع)</small></h4><div class="chips">${S.branches.map(b => `<button type="button" class="chip ${p.branches.includes(b.id) ? 'on' : ''}" data-pb="${b.id}">${esc(b.name)}</button>`).join('')}</div>
    <h4>النطاق <small class="muted">(بدون تحديد = كل الأصناف)</small></h4>
    <div class="pf-row"><b>النوع</b><div class="chips">${DEPTS.map(d => `<button type="button" class="chip ${p.scope.depts.includes(d) ? 'on' : ''}" data-ps="depts" data-v="${esc(d)}">${esc(d)}</button>`).join('')}</div></div>
    <div class="pf-row"><b>العرض</b><div class="chips">${distinct(i => num(i.width)).map(String).map(w => `<button type="button" class="chip ${p.scope.widths.includes(w) ? 'on' : ''}" data-ps="widths" data-v="${w}">${w} م</button>`).join('')}</div></div>
    ${distinct(i => i.size).length ? `<div class="pf-row"><b>المقاس</b><div class="chips">${distinct(i => i.size).map(w => `<button type="button" class="chip ${p.scope.sizes.includes(w) ? 'on' : ''}" data-ps="sizes" data-v="${esc(w)}">${esc(w)}</button>`).join('')}</div></div>` : ''}
    <div class="form-grid">${fld('أرقام الأصناف (مثال: 1001-1010, 2003)', `<input id="pp-codes" dir="ltr" value="${esc(p.scope.codes || '')}">`)}${fld('ملاحظة', `<input id="pp-note" value="${esc(p.note || '')}">`)}</div>
    <p class="muted small" id="pp-n"></p>`;
  return modal(isNew ? 'عرض جديد' : 'العرض ' + p.no, body(), {
    wide: true,
    onOpen: ov => {
      const rd = () => { p.name = $('#pp-name', ov).value.trim(); p.type = $('#pp-type', ov).value; const g = id => $(id, ov); if (g('#pp-val')) p.value = num(g('#pp-val').value); if (g('#pp-minq')) p.minQty = num(g('#pp-minq').value); if (g('#pp-left')) p.leftoverM = num(g('#pp-left').value); if (g('#pp-stale')) p.staleDays = num(g('#pp-stale').value); if (g('#pp-buy')) { p.buyQty = num(g('#pp-buy').value); p.giftItemId = g('#pp-gift').value; p.giftQty = num(g('#pp-gq').value); } p.from = g('#pp-from').value; p.to = g('#pp-to').value; p.active = g('#pp-act').checked; p.retailOnly = g('#pp-retail').checked; p.scope.codes = g('#pp-codes').value.trim(); p.note = g('#pp-note').value.trim(); };
      const wire = () => {
        $('#pp-type', ov).onchange = () => { rd(); $('.modal-b', ov).innerHTML = body(); wire(); };
        $$('[data-pb]', ov).forEach(b => b.onclick = () => { const i = p.branches.indexOf(b.dataset.pb); if (i >= 0) p.branches.splice(i, 1); else p.branches.push(b.dataset.pb); b.classList.toggle('on'); });
        $$('[data-ps]', ov).forEach(b => b.onclick = () => { const a = p.scope[b.dataset.ps], i = a.indexOf(b.dataset.v); if (i >= 0) a.splice(i, 1); else a.push(b.dataset.v); b.classList.toggle('on'); cnt(); });
        $('#pp-codes', ov).oninput = () => { p.scope.codes = $('#pp-codes', ov).value.trim(); cnt(); };
        cnt();
      };
      const cnt = () => { const xs = S.items.filter(i => inScope(p.scope, i)); $('#pp-n', ov).textContent = `يشمل ${xs.length} صنف${xs.length && xs.length <= 6 ? ': ' + xs.map(i => i.name).join('، ') : ''}`; };
      ov._rd = rd; wire();
    },
    actions: [{ label: 'حفظ', cls: 'primary', onClick: ov => {
      ov._rd(); if (!p.name) throw new Error('اكتب اسم العرض'); if (p.from && p.to && p.to < p.from) throw new Error('تاريخ النهاية قبل البداية');
      if (p.type !== 'gift' && !(num(p.value) > 0)) throw new Error('أدخل القيمة'); if (['pct', 'qty', 'leftover', 'stale'].includes(p.type) && p.value >= 100) throw new Error('النسبة لازم تكون أقل من 100%');
      if (p.type === 'gift' && !(p.buyQty > 0 && p.giftQty > 0 && item(p.giftItemId))) throw new Error('أكمل بيانات الهدية');
      if (canCost() && p.type !== 'gift') { const below = S.items.filter(i => inScope(p.scope, i) && isStock(i) && num(i.cost) > 0 && exVat(promoPrice(p, num(i.price))) < num(i.cost)); if (below.length && !confirm('تنبيه: سعر العرض تحت التكلفة لـ ' + below.length + ' صنف (' + below.slice(0, 3).map(i => i.name).join('، ') + '). حفظ؟')) return false; }
      const ex = S.promos.find(x => x.id === p.id);
      if (ex) Object.assign(ex, p); else { p.no = nextNo('PRM', 3); p.createdBy = me().name; p.createdAt = today(); S.promos.push(p); }
      S.items.filter(i => inScope(p.scope, i)).forEach(i => i.priceChangedAt = new Date().toISOString());
      logAct(ex ? 'تعديل عرض' : 'إضافة عرض', p.name); commit(); ROUTES.pricing(); return true;
    } }, ...(isNew ? [] : [{ label: p.active ? 'إيقاف العرض' : 'تفعيل', onClick: () => { const ex = S.promos.find(x => x.id === p.id); ex.active = !ex.active; logAct('تغيير حالة عرض', ex.name); commit(); ROUTES.pricing(); return true; } }, { label: '🏷 بطاقات العرض', onClick: () => { openLabels('price', S.items.filter(i => inScope(p.scope, i) && i.active !== false && i.unit !== 'خدمة').map(i => ({ item: i, qty: 1 }))); return true; } }]), { label: 'إلغاء', value: null }]
  });
}
/* ===== 3) قوائم الأسعار ===== */
function pLists(box) {
  const rows = S.priceLists;
  box.innerHTML = `<div class="toolbar"><button class="btn primary" id="pl-new">+ قائمة أسعار</button><span class="muted small">اربط العميل بقائمة من بطاقة العميل، ويطلع له سعرها تلقائياً.</span></div>
    <div class="card">${table([{ k: 'name', t: 'القائمة' }, { k: 'k', t: 'الطريقة', v: l => l.kind === 'pct' ? 'نسبة من سعر القطاعي: ' + (num(l.pct) > 0 ? '+' : '') + l.pct + '%' : 'أسعار محددة' }, { k: 'n', t: 'أسعار خاصة', f: 'num', v: l => Object.keys(l.prices || {}).length }, { k: 'c', t: 'العملاء', f: 'num', v: l => S.customers.filter(c => c.priceList === l.id).length }, { k: 'a', t: 'الحالة', f: 'html', v: l => badge(l.active === false ? 'موقوفة' : 'فعّالة', l.active === false ? 'muted' : 'ok') }], rows, { onRow: 1, empty: 'لا توجد قوائم — الكل على سعر القطاعي' })}</div><div id="pl-ed"></div>`;
  bindRows(box, rows, l => listEditor(l));
  $('#pl-new').onclick = async () => {
    const r = await modal('قائمة أسعار جديدة', `<div class="form-grid">${fld('الاسم', '<input id="pn-n" placeholder="مثال: الجملة، المقاولين، المشاريع">')}${fld('الطريقة', `<select id="pn-k">${opt('pct', 'نسبة من سعر القطاعي')}${opt('fixed', 'أسعار محددة لكل صنف')}</select>`)}${fld('النسبة % (سالب = أرخص)', '<input id="pn-p" type="number" step="0.1" value="-10">')}</div>`, { actions: [{ label: 'إنشاء', cls: 'primary', onClick: ov => { const n = $('#pn-n', ov).value.trim(); if (!n) throw new Error('اكتب الاسم'); return { n, k: $('#pn-k', ov).value, p: num($('#pn-p', ov).value) }; } }, { label: 'إلغاء', value: null }] });
    if (!r) return; const l = { id: uid(), name: r.n, kind: r.k, pct: r.p, prices: {}, active: true, round: '' }; S.priceLists.push(l); logAct('إنشاء قائمة أسعار', l.name); commit(); ROUTES.pricing(); listEditor(S.priceLists.find(x => x.id === l.id));
  };
}
function listEditor(l) {
  const ed = $('#pl-ed'), cost = canCost(); let q = '';
  const draw = () => {
    const xs = searchItems(q, { list: S.items.filter(i => i.active !== false) });
    ed.innerHTML = `<div class="card"><h3>القائمة: ${esc(l.name)}</h3><div class="form-grid">${fld('الاسم', `<input id="le-n" value="${esc(l.name)}">`)}${fld('الطريقة', `<select id="le-k">${opt('pct', 'نسبة من سعر القطاعي', l.kind)}${opt('fixed', 'أسعار محددة', l.kind)}</select>`)}${fld('النسبة %', `<input id="le-p" type="number" step="0.1" value="${esc(l.pct ?? 0)}">`)}${fld('التقريب', `<select id="le-r">${opt('', 'حسب الإعداد العام', l.round)}${Object.entries(ROUNDS).map(([k, t]) => opt(k, t, l.round)).join('')}</select>`)}${fld('الحالة', `<label class="chk"><input type="checkbox" id="le-a" ${l.active !== false ? 'checked' : ''}> فعّالة</label>`, 'chk')}</div>
      <div class="toolbar"><input id="le-q" placeholder="بحث" value="${esc(q)}" style="max-width:240px"><button class="btn sm" id="le-x">⬇ Excel</button><label class="btn sm">⬆ رفع أسعار القائمة<input type="file" id="le-u" accept=".xlsx,.xls" hidden></label><button class="btn primary sm" id="le-s">حفظ</button><button class="btn sm danger" id="le-d">حذف القائمة</button></div>
      <p class="muted small">اترك «سعر خاص» فاضي ليُحسب من النسبة. الأسعار شاملة الضريبة.</p>
      <div class="tbl-wrap"><table class="tbl"><thead><tr><th>الرقم</th><th>الصنف</th><th>القطاعي</th>${cost ? '<th>التكلفة</th>' : ''}<th>المحسوب</th><th>سعر خاص</th>${cost ? '<th>الهامش</th>' : ''}</tr></thead><tbody>${xs.map(i => { const lp = listPriceOf(l, i); return `<tr><td>${esc(i.code)}</td><td>${esc(i.name)}</td><td class="n">${fmt(i.price)}</td>${cost ? `<td class="n">${fmt(i.cost)}</td>` : ''}<td class="n">${fmt(l.kind === 'pct' ? roundPrice(num(i.price) * (1 + num(l.pct) / 100), l.round || S.settings.priceRound) : num(i.price))}</td><td><input class="le-v" data-id="${i.id}" type="number" step="0.01" value="${esc((l.prices || {})[i.id] ?? '')}" style="width:92px"></td>${cost ? `<td class="n ${marginOf(lp, i.cost) < minMargin() ? 'bad' : ''}">${fmt(marginOf(lp, i.cost), 1)}%</td>` : ''}</tr>`; }).join('')}</tbody></table></div></div>`;
    liveInput($('#le-q'), v => { q = v.trim(); draw(); });
    $$('.le-v', ed).forEach(el => el.onchange = () => { l.prices = l.prices || {}; const old = listPriceOf(l, item(el.dataset.id)); if (el.value === '') delete l.prices[el.dataset.id]; else l.prices[el.dataset.id] = r2(num(el.value)); priceHistAdd(item(el.dataset.id), old, listPriceOf(l, item(el.dataset.id)), 'تعديل قائمة', { list: l.name }); });
    $('#le-s').onclick = () => { l.name = $('#le-n').value.trim() || l.name; l.kind = $('#le-k').value; l.pct = num($('#le-p').value); l.round = $('#le-r').value; l.active = $('#le-a').checked; logAct('تعديل قائمة أسعار', l.name); commit(); toast('حُفظت القائمة'); ROUTES.pricing(); listEditor(l); };
    $('#le-d').onclick = async () => { if (S.customers.some(c => c.priceList === l.id)) return toast('القائمة مربوطة بعملاء — فك الربط أولاً', 'err'); if (!(await confirmBox('حذف القائمة ' + l.name + '؟'))) return; S.priceLists = S.priceLists.filter(x => x !== l); logAct('حذف قائمة أسعار', l.name); commit(); ROUTES.pricing(); };
    $('#le-x').onclick = () => { const ws = XLSX.utils.aoa_to_sheet([['رقم الصنف', 'الاسم', 'القطاعي', 'سعر القائمة']].concat(S.items.filter(i => i.active !== false).map(i => [i.code, i.name, num(i.price), (l.prices || {})[i.id] ?? '']))); const wb = XLSX.utils.book_new(); wb.Workbook = { Views: [{ RTL: true }] }; XLSX.utils.book_append_sheet(wb, ws, 'القائمة'); XLSX.writeFile(wb, 'قائمة-' + l.name + '.xlsx'); };
    $('#le-u').onchange = async e => { const f = e.target.files[0]; e.target.value = ''; if (!f) return; const wb = XLSX.read(await f.arrayBuffer(), { type: 'array' }); const rs = XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { defval: '' }); let n = 0; l.prices = l.prices || {}; for (const r of rs) { const it = S.items.find(i => String(i.code) === String(r['رقم الصنف']).trim()); if (!it) continue; const v = r['سعر القائمة']; const old = listPriceOf(l, it); if (v === '' || v == null) delete l.prices[it.id]; else { l.prices[it.id] = r2(num(v)); n++; } priceHistAdd(it, old, listPriceOf(l, it), 'رفع Excel', { list: l.name }); } logAct('رفع أسعار قائمة', l.name + ' ' + n); commit(); toast(n + ' سعر خاص'); draw(); };
  };
  draw(); ed.scrollIntoView({ behavior: 'smooth' });
}
/* ===== 4) سجل الأسعار ===== */
function histRows(F = {}) {
  PX(); const cost = canCost();
  return S.priceHist.filter(h => (!F.from || h.date >= F.from) && (!F.to || h.date <= F.to) && (cost || h.kind !== 'cost')).map(h => { const it = item(h.itemId) || {}; return { kind: h.kind === 'cost' ? 'تكلفة' : 'سعر بيع', jeNo: h.jeNo || '', date: h.date, code: it.code, name: it.name, dept: it.dept, list: h.kind === 'cost' ? '—' : h.list || 'القطاعي', old: h.old, new: h.new, d: r2(h.new - h.old), dp: h.old ? r2((h.new - h.old) / h.old * 100) : 0, cost: h.cost, m0: marginOf(h.old, h.cost), m1: marginOf(h.new, h.cost), by: h.by, batch: h.batch || '', reason: h.reason || '', itemId: h.itemId, _c: cost }; }).sort(by(r => r.date, true));
}
function pHist(box) {
  const cost = canCost(); let q = CUR.q.get('q') || '';
  const rows = histRows({ from: CUR.q.get('from') || '', to: CUR.q.get('to') || '' }).filter(r => !q || smartMatch(r.code + ' ' + r.name + ' ' + r.batch, q));
  const cols = [C('date', 'التاريخ'), ...(cost ? [C('kind', 'النوع')] : []), C('code', 'الرقم'), C('name', 'الصنف'), C('list', 'القائمة'), C('old', 'قبل', 'money'), C('new', 'بعد', 'money'), C('d', 'الفرق', 'money'), C('dp', 'الفرق %', 'pct'), ...(cost ? [C('cost', 'التكلفة وقتها', 'money'), C('m0', 'الهامش قبل', 'pct'), C('m1', 'الهامش بعد', 'pct')] : []), C('by', 'بواسطة'), C('batch', 'الدفعة'), ...(cost ? [C('jeNo', 'قيد التقييم')] : []), C('reason', 'السبب')];
  box.innerHTML = `<div class="toolbar"><input id="ph-q" placeholder="بحث بالصنف أو رقم الدفعة" value="${esc(q)}" style="max-width:260px"><input type="date" id="ph-f" value="${esc(CUR.q.get('from') || '')}" style="max-width:160px"><input type="date" id="ph-t" value="${esc(CUR.q.get('to') || '')}" style="max-width:160px"><button class="btn" id="ph-o">طباعة / تصدير</button></div><div class="card">${table(cols, rows, { empty: 'لا توجد تغييرات أسعار مسجلة' })}</div>`;
  const upd = () => go(`#/pricing?t=hist&q=${encodeURIComponent($('#ph-q').value)}&from=${$('#ph-f').value}&to=${$('#ph-t').value}`);
  liveInput($('#ph-q'), () => goQuiet(`#/pricing?t=hist&q=${encodeURIComponent($('#ph-q').value)}&from=${$('#ph-f').value}&to=${$('#ph-t').value}`)); $('#ph-f').onchange = upd; $('#ph-t').onchange = upd;
  $('#ph-o').onclick = () => showOutput('سجل الأسعار', paper('سجل تغييرات الأسعار', table(cols, rows), { kind: 'تقرير التسعير' }), { fileName: 'سجل-الأسعار' });
}
/* ===== 5) دفعات التعديل ===== */
function pBatches(box) {
  const rows = S.priceBatches.slice().reverse();
  const ST = { applied: ['مطبّق', 'ok'], scheduled: ['مجدول', 'warn'], cancelled: ['ملغي', 'muted'] };
  box.innerHTML = `<div class="card">${table([{ k: 'no', t: 'الرقم' }, { k: 'at', t: 'الاعتماد', v: b => b.at.slice(0, 10) }, { k: 'effective', t: 'يبدأ' }, { k: 'target', t: 'على', v: b => b.target === 'base' ? 'القطاعي' : (S.priceLists.find(l => l.id === b.target) || {}).name || '—' }, { k: 'method', t: 'الطريقة' }, { k: 'n', t: 'الأصناف', f: 'num', v: b => b.rows.length }, { k: 'by', t: 'أعده' }, { k: 'approvedBy', t: 'اعتمده' }, { k: 'reason', t: 'السبب' }, { k: 's', t: 'الحالة', f: 'html', v: b => badge(...ST[b.status]) }], rows, { onRow: 1, empty: 'لا توجد دفعات' })}</div>`;
  bindRows(box, rows, b => {
    const cost = canCost(), cols = [C('code', 'الرقم'), C('name', 'الصنف'), ...(cost ? [C('cost', 'التكلفة', 'money')] : []), C('old', 'قبل', 'money'), C('new', 'بعد', 'money'), C('d', 'الفرق', 'money'), C('dp', 'الفرق %', 'pct'), ...(cost ? [C('m0', 'الهامش قبل', 'pct'), C('m1', 'الهامش بعد', 'pct')] : [])];
    const rs = b.rows.map(r => ({ ...r, d: r2(r.new - r.old), dp: r.old ? r2((r.new - r.old) / r.old * 100) : 0, m0: marginOf(r.old, r.cost), m1: marginOf(r.new, r.cost) }));
    const content = metaGrid([['الدفعة', b.no], ['يبدأ', b.effective], ['الطريقة', b.method], ['السبب', b.reason || '—'], ['أعده', b.by], ['اعتمده', b.approvedBy]]) + table(cols, rs);
    modal('دفعة الأسعار ' + b.no, content, { wide: true, actions: [{ label: 'طباعة / تصدير', onClick: () => { showOutput('دفعة ' + b.no, paper('اعتماد تعديل الأسعار ' + b.no, content, { kind: 'تقرير التسعير', sig: ['أعده', 'المدير العام'] }), { fileName: 'دفعة-' + b.no }); return true; } }, ...(b.status === 'scheduled' ? [{ label: 'تطبيق الآن', cls: 'primary', onClick: () => { b.effective = today(); applyBatch(b); commit(); ROUTES.pricing(); return true; } }, { label: 'إلغاء الدفعة', cls: 'danger', onClick: () => { b.status = 'cancelled'; logAct('إلغاء دفعة أسعار', b.no); commit(); ROUTES.pricing(); return true; } }] : []), ...(b.status === 'applied' && b.target === 'base' ? [{ label: '🏷 بطاقات هذه الدفعة', onClick: () => { openLabels('price', b.rows.map(r => item(r.itemId)).filter(Boolean).map(it => ({ item: it, qty: 1 }))); return true; } }] : []), { label: 'إغلاق', value: null }] });
  });
}
/* ===== 6) تنبيهات ===== */
function pAlerts(box) {
  const cost = canCost(), act = S.items.filter(i => i.active !== false && i.unit !== 'خدمة');
  const groups = [['noprice', 'أصناف بدون سعر', act.filter(i => !(num(i.price) > 0))], ...(cost ? [['costup', 'التكلفة زادت والسعر ما تغيّر', act.filter(costUp)], ['low', 'هامش تحت الحد الأدنى (' + minMargin() + '%)', act.filter(i => num(i.price) > 0 && marginOf(i.price, i.cost) < minMargin())], ['target', 'هامش تحت المستهدف', act.filter(i => num(i.price) > 0 && marginOf(i.price, i.cost) < targetMargin(i))]] : []), ['cards', 'بطاقات سعر تحتاج طباعة', act.filter(i => i.priceChangedAt && (!i.labelPrintedAt || i.labelPrintedAt < i.priceChangedAt))]];
  const soon = S.promos.filter(p => promoState(p) === 'on' && p.to && daysBetween(today(), p.to) <= 3);
  box.innerHTML = kpis(groups.map(([k, t, xs]) => ({ t, v: xs.length, cls: xs.length ? 'warn' : 'ok' })).concat([{ t: 'عروض تنتهي خلال 3 أيام', v: soon.length, cls: soon.length ? 'warn' : '' }])) +
    groups.filter(g => g[2].length).map(([k, t, xs]) => `<div class="card"><h3>${esc(t)} <small class="muted">${xs.length}</small></h3>${table([{ k: 'code', t: 'الرقم' }, { k: 'name', t: 'الصنف' }, { k: 'dept', t: 'القسم' }, { k: 'price', t: 'السعر', f: 'money' }, ...(cost ? [{ k: 'cost', t: 'التكلفة', f: 'money' }, { k: 'lastCost', t: 'آخر تكلفة شراء', f: 'money' }, { k: 'm', t: 'الهامش', f: 'pct', v: i => marginOf(i.price, i.cost) }] : [])], xs.slice(0, 50))}<div class="toolbar">${k === 'cards' ? `<a class="btn sm primary" href="#/labels?t=price&chg=1">🏷 طباعتها</a>` : `<a class="btn sm primary" href="#/pricing?t=bulk&flag=${k}">عدّل أسعارها</a>`}</div></div>`).join('') + (soon.length ? `<div class="card"><h3>عروض تنتهي قريباً</h3>${table([{ k: 'name', t: 'العرض' }, { k: 'to', t: 'ينتهي' }], soon)}</div>` : '');
}
/* ===== 7) إعدادات التسعير ===== */
function pRules(box) {
  const L = { ...DISC_DEF, ...(S.settings.discLimits || {}) }, roles = Object.keys(DISC_DEF);
  box.innerHTML = `<div class="card"><h3>حدود الخصم لكل دور <small class="muted">المالك والمدير العام بدون حد · الخصم فوق الحد يحتاج رقم مدير</small></h3><div class="form-grid">${roles.map(r => fld((ROLES[r] || r) + ' %', `<input type="number" step="0.5" min="0" max="100" data-dl="${r}" value="${L[r]}">`)).join('')}</div>
    <h3>التسعير</h3><div class="form-grid">${fld('التقريب الافتراضي', `<select id="pr-r">${Object.entries(ROUNDS).map(([k, t]) => opt(k, t, S.settings.priceRound || '1')).join('')}</select>`)}${fld('الحد الأدنى للهامش % (حماية)', `<input id="pr-mm" type="number" step="0.5" value="${minMargin()}">`)}${fld('الهامش المستهدف % (للتقارير)', `<input id="pr-tm" type="number" step="0.5" value="${num(S.settings.targetMargin || 35)}">`)}</div>
    <div class="toolbar"><button class="btn primary" id="pr-s">حفظ</button></div></div>`;
  $('#pr-s').onclick = () => { const dl = {}; $$('[data-dl]', box).forEach(i => dl[i.dataset.dl] = Math.min(100, Math.max(0, num(i.value)))); S.settings.discLimits = dl; S.settings.priceRound = $('#pr-r').value; S.settings.minMargin = num($('#pr-mm').value); S.settings.targetMargin = num($('#pr-tm').value); logAct('تعديل إعدادات التسعير'); commit(); toast('حُفظت إعدادات التسعير'); };
}
/* ---------- جدولة: تطبيق الدفعات المستحقة عند فتح الرئيسية ونقطة البيع ---------- */
['home', 'pos'].forEach(k => { const f = ROUTES[k]; if (f) ROUTES[k] = (...a) => { try { PX(); applyDueBatches(); } catch (e) { console.warn(e); } return f(...a); }; });

/* ===================== تقارير التسعير والعروض ===================== */
RCODE['التسعير والعروض'] = 'Q'; RICON['التسعير والعروض'] = '🏷';
R('q-pricecmp', 'التسعير والعروض', 'مقارنة الأسعار قبل وبعد', F => { const rows = histRows(F); return { kpis: [{ t: 'تغييرات', v: rows.length }, { t: 'زيادة', v: rows.filter(r => r.d > 0).length }, { t: 'تخفيض', v: rows.filter(r => r.d < 0).length }, { t: 'متوسط التغير', v: pct(rows.length ? sum(rows, 'dp') / rows.length : 0) }], cols: [C('date', 'التاريخ'), C('code', 'الرقم'), C('name', 'الصنف'), C('list', 'القائمة'), C('old', 'قبل', 'money'), C('new', 'بعد', 'money'), C('d', 'الفرق', 'money'), C('dp', 'الفرق %', 'pct'), C('cost', 'التكلفة وقتها', 'money'), C('m0', 'الهامش قبل', 'pct'), C('m1', 'الهامش بعد', 'pct'), C('by', 'بواسطة'), C('batch', 'الدفعة')], rows, note: 'الأسعار شاملة الضريبة، والهامش = (السعر قبل الضريبة − التكلفة) ÷ السعر قبل الضريبة.' }; }, { cost: 1 });
R('q-margin', 'التسعير والعروض', 'هامش الأصناف مقابل المستهدف', F => { const rows = S.items.filter(i => i.active !== false && isStock(i) && (!F.dept || i.dept === F.dept)).map(i => { const m = marginOf(i.price, i.cost), t = targetMargin(i); return { code: i.code, name: i.name, dept: i.dept, price: num(i.price), net: r2(exVat(i.price)), cost: num(i.cost), m, t, gap: r2(m - t), need: r2(roundPrice(priceFromMargin(i.cost, t))) }; }).sort(by(r => r.gap)); return { kpis: [{ t: 'تحت المستهدف', v: rows.filter(r => r.gap < 0).length, cls: 'warn' }, { t: 'تحت الحد الأدنى', v: rows.filter(r => r.m < minMargin()).length, cls: 'bad' }, { t: 'متوسط الهامش', v: pct(rows.length ? sum(rows, 'm') / rows.length : 0) }], cols: [C('code', 'الرقم'), C('name', 'الصنف'), C('dept', 'القسم'), C('price', 'السعر', 'money'), C('net', 'قبل الضريبة', 'money'), C('cost', 'التكلفة', 'money'), C('m', 'الهامش', 'pct'), C('t', 'المستهدف', 'pct'), C('gap', 'الفجوة', 'pct'), C('need', 'السعر المطلوب للمستهدف', 'money')], rows, note: 'السعر المطلوب = التكلفة ÷ (1 − الهامش المستهدف) × (1 + الضريبة) مقرّباً.' }; }, { cost: 1, f: ['dept'] });
R('q-costup', 'التسعير والعروض', 'أصناف زادت تكلفتها ولم يتغير سعرها', F => { const rows = S.items.filter(costUp).map(i => ({ code: i.code, name: i.name, price: num(i.price), was: num(i.priceCost) || num(i.cost), cost: num(i.cost), last: num(i.lastCost), up: r2(((num(i.cost) || 0) / (num(i.priceCost) || num(i.cost) || 1) - 1) * 100), m: marginOf(i.price, i.cost), chg: (i.priceChangedAt || '').slice(0, 10) })); return { cols: [C('code', 'الرقم'), C('name', 'الصنف'), C('price', 'السعر', 'money'), C('was', 'التكلفة عند آخر تسعير', 'money'), C('cost', 'التكلفة الحالية', 'money'), C('last', 'آخر شراء', 'money'), C('up', 'زيادة التكلفة', 'pct'), C('m', 'الهامش الحالي', 'pct'), C('chg', 'آخر تعديل سعر')], rows, note: 'من «إدارة الأسعار ← التنبيهات» تقدر تعدل أسعارها دفعة واحدة.' }; }, { cost: 1 });
function discLines(F) { const out = []; for (const d of docsOf('inv', d => live(d) && inP(d.date, F) && inB(d.branch, F))) for (const l of d.lines) { const g = lineGross(l), ds = lineDisc(l); if (!(ds > 0)) continue; const promo = l.promoId ? S.promos.find(p => p.id === l.promoId) : null; const pd = r2(g * Math.min(num(l.promoDisc), num(l.disc)) / 100); out.push({ d, l, it: item(l.itemId) || {}, g, ds, promoD: pd, manD: r2(ds - pd), promo, seller: d.seller || d.createdBy, gift: !!l.gift }); } return out; }
R('q-disc-seller', 'التسعير والعروض', 'الخصومات حسب البائع والفرع', F => { const m = {}; for (const x of discLines(F)) { const k = (x.seller || '') + '|' + x.d.branch; const o = m[k] || (m[k] = { s: userName(x.seller) || x.seller || '—', b: branchName(x.d.branch), n: 0, g: 0, pr: 0, mn: 0, t: 0 }); o.n++; o.g = r2(o.g + x.g); o.pr = r2(o.pr + x.promoD); o.mn = r2(o.mn + x.manD); o.t = r2(o.t + x.ds); } const rows = Object.values(m).map(r => ({ ...r, rate: r.g ? r2(r.t / r.g * 100) : 0 })).sort(by(r => r.t, true)); return { cols: [C('s', 'البائع'), C('b', 'الفرع'), C('n', 'السطور', 'num'), C('g', 'قبل الخصم', 'money'), C('pr', 'خصم العروض', 'money'), C('mn', 'خصم يدوي', 'money'), C('t', 'إجمالي الخصم', 'money'), C('rate', 'النسبة', 'pct')], rows, total: totals(rows, ['n', 'g', 'pr', 'mn', 't']), note: 'الخصم اليدوي = ما زاد عن خصم العرض التلقائي.' }; });
R('q-promo-effect', 'التسعير والعروض', 'أثر العروض على المبيعات والربح', F => { const rows = S.promos.filter(p => p.from).map(p => { const to = p.to && p.to < today() ? p.to : today(), n = Math.max(1, daysBetween(p.from, to) + 1), pf = addDays(p.from, -n), pt = addDays(p.from, -1); const sv = (a, b) => { let q = 0, v = 0, c = 0, ds = 0; for (const d of docsOf('inv', d => live(d) && d.date >= a && d.date <= b && (!p.branches || !p.branches.length || p.branches.includes(d.branch)))) for (const l of d.lines) { const it = item(l.itemId); if (!it || !inScope(p.scope, it)) continue; q += num(l.qty); v += exVat(lineTotal(l)); c += num(l.qty) * num(it.cost); if (l.promoId === p.id) ds += lineDisc(l); } return { q: r3(q), v: r2(v), gp: r2(v - c), ds: r2(ds) }; }; const a = sv(pf, pt), b = sv(p.from, to); return { name: p.name, type: PROMO_T[p.type], per: p.from + ' ← ' + to, q0: a.q, q1: b.q, v0: a.v, v1: b.v, ch: a.v ? r2((b.v - a.v) / a.v * 100) : 0, g0: a.gp, g1: b.gp, ds: b.ds }; }); return { cols: [C('name', 'العرض'), C('type', 'النوع'), C('per', 'الفترة'), C('q0', 'الكمية قبل', 'num'), C('q1', 'الكمية أثناء', 'num'), C('v0', 'المبيعات قبل', 'money'), C('v1', 'المبيعات أثناء', 'money'), C('ch', 'التغير', 'pct'), C('g0', 'مجمل الربح قبل', 'money'), C('g1', 'مجمل الربح أثناء', 'money'), C('ds', 'الخصم الممنوح', 'money')], rows, note: 'المقارنة مع فترة مساوية قبل بداية العرض، لأصناف نطاق العرض وفروعه، بالمبيعات قبل الضريبة.' }; }, { cost: 1 });
R('q-belowmargin', 'التسعير والعروض', 'مبيعات تحت الهامش المستهدف', F => { const rows = []; for (const d of docsOf('inv', d => live(d) && inP(d.date, F) && inB(d.branch, F))) for (const l of d.lines) { const it = item(l.itemId); if (!it || !isStock(it) || l.gift || !num(l.qty)) continue; const u = exVat(lineTotal(l) / num(l.qty)), m = u ? r2((u - num(it.cost)) / u * 100) : -100; if (m < targetMargin(it)) rows.push({ no: d.no, date: d.date, code: it.code, name: it.name, qty: num(l.qty), u: r2(u), cost: num(it.cost), m, disc: num(l.disc), by: d.discApprovedBy || d.belowCostBy || '' }); } rows.sort(by(r => r.m)); return { kpis: [{ t: 'سطور', v: rows.length }, { t: 'تحت التكلفة', v: rows.filter(r => r.m < 0).length, cls: rows.some(r => r.m < 0) ? 'bad' : '' }], cols: [C('date', 'التاريخ'), C('no', 'الفاتورة'), C('code', 'الرقم'), C('name', 'الصنف'), C('qty', 'الكمية', 'num'), C('u', 'سعر الوحدة قبل الضريبة', 'money'), C('cost', 'التكلفة', 'money'), C('m', 'الهامش', 'pct'), C('disc', 'الخصم %', 'num'), C('by', 'اعتمد')], rows, note: '' }; }, { cost: 1 });
R('q-pricelist', 'التسعير والعروض', 'قائمة الأسعار الحالية (للطباعة للعملاء)', F => { PX(); const pl = F.list ? S.priceLists.find(l => l.id === F.list) : null; const rows = S.items.filter(i => i.active !== false && i.unit !== 'خدمة' && (!F.dept || i.dept === F.dept)).map(i => { const pf = priceFor(i, { branch: F.b || defaultBranch(), customerId: '' }); const base = pl ? listPriceOf(pl, i) : num(i.price); return { code: i.code, name: i.name, dept: i.dept, w: num(i.width) ? i.width + ' م' : (i.size || ''), unit: i.unit, price: base, promo: pf.promo && !pl ? pf.price : '', pn: pf.promo && !pl ? pf.promo.name : '' }; }).sort(by(r => r.dept + r.code)); return { cols: [C('code', 'الرقم'), C('name', 'الصنف'), C('dept', 'القسم'), C('w', 'العرض/المقاس'), C('unit', 'الوحدة'), C('price', pl ? 'سعر ' + pl.name : 'السعر', 'money'), C('promo', 'سعر العرض', 'money'), C('pn', 'العرض')], rows, note: 'الأسعار شاملة ضريبة القيمة المضافة.' }; }, { f: ['dept', 'list'] });
R('q-batches', 'التسعير والعروض', 'سجل اعتمادات تعديل الأسعار', F => { PX(); const rows = S.priceBatches.filter(b => inP(b.at.slice(0, 10), F)).map(b => ({ no: b.no, at: b.at.slice(0, 10), eff: b.effective, n: b.rows.length, up: b.rows.filter(r => r.new > r.old).length, dn: b.rows.filter(r => r.new < r.old).length, avg: b.rows.length ? r2(sum(b.rows, r => r.old ? (r.new - r.old) / r.old * 100 : 0) / b.rows.length) : 0, by: b.by, ap: b.approvedBy, st: { applied: 'مطبّق', scheduled: 'مجدول', cancelled: 'ملغي' }[b.status], reason: b.reason })); return { cols: [C('no', 'الدفعة'), C('at', 'الاعتماد'), C('eff', 'يبدأ'), C('n', 'الأصناف', 'num'), C('up', 'زيادة', 'num'), C('dn', 'تخفيض', 'num'), C('avg', 'متوسط التغير', 'pct'), C('by', 'أعده'), C('ap', 'اعتمده'), C('st', 'الحالة'), C('reason', 'السبب')], rows, note: '' }; });
R('q-promos', 'التسعير والعروض', 'العروض والتخفيضات (سارية وقادمة ومنتهية)', F => { PX(); const rows = S.promos.map(p => { const n = discLines({ ...F, from: p.from, to: p.to || today() }).filter(x => x.promo === p); return { no: p.no, name: p.name, type: PROMO_T[p.type], from: p.from, to: p.to, st: { on: 'ساري', soon: 'قادم', ended: 'منتهي', off: 'موقوف' }[promoState(p)], items: S.items.filter(i => inScope(p.scope, i)).length, lines: n.length, ds: r2(sum(n, 'promoD')) }; }); return { cols: [C('no', 'الرقم'), C('name', 'العرض'), C('type', 'النوع'), C('from', 'من'), C('to', 'إلى'), C('st', 'الحالة'), C('items', 'الأصناف', 'num'), C('lines', 'سطور البيع', 'num'), C('ds', 'الخصم الممنوح', 'money')], rows, total: totals(rows, ['lines', 'ds']), note: '' }; });
