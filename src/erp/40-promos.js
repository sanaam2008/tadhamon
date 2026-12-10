/* =====================================================================
   محرك العروض المتقدم: BOGO، الثانية بخصم، الباقات (Mix & Match)، الشرائح،
   خصم بيان البيع عند حد شراء، تركيب/توصيل مجاني، الكوبونات، نقاط الولاء، قسيمة الاسترداد
   + الأولوية والتجميع (stack)، حدود الاستخدام والميزانية، أوقات وأيام العرض، الاعتماد
   ===================================================================== */
const DAYS_AR = ['الأحد', 'الاثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت'];
const loyaltyCfg = () => ({ on: false, earnPer: 10, pointValue: 0.1, minRedeem: 100, maxPct: 20, ...(S.settings.loyalty || {}) });

/* ---------- الاستخدام والميزانية (مخزّن مؤقتاً حسب عدد المستندات) ---------- */
let _pu = { k: '', m: {} };
function promoUsageMap() {
  const k = S.docs.length + ':' + (S.docs[S.docs.length - 1] || {}).status;
  if (_pu.k === k) return _pu.m;
  const m = {};
  for (const d of S.docs) {
    if (d.type !== 'inv' || !live(d)) continue;
    const seen = new Set();
    for (const l of d.lines) {
      const ids = [l.promoId, ...Object.keys(l.cpa || {})].filter(Boolean);
      for (const id of ids) {
        const u = m[id] = m[id] || { uses: 0, amount: 0, custs: {} };
        if (!seen.has(id)) { u.uses++; u.custs[d.partner] = (u.custs[d.partner] || 0) + 1; seen.add(id); }
        u.amount = r2(u.amount + (l.cpa && l.cpa[id] != null ? num(l.cpa[id]) : id === l.promoId ? r2(lineGross(l) * num(l.promoDisc) / 100) : 0));
      }
    }
  }
  _pu = { k, m }; return m;
}
const promoUsage = p => promoUsageMap()[p.id] || { uses: 0, amount: 0, custs: {} };
function promoExhausted(p) { const u = promoUsage(p); return (num(p.maxUses) > 0 && u.uses >= num(p.maxUses)) || (num(p.budget) > 0 && u.amount >= num(p.budget)); }

/* ---------- نقاط الولاء: الرصيد محسوب من بيانات البيع (الإلغاء يعكسه تلقائياً) ---------- */
const LOY_TIERS0 = [{ name: 'برونزي', min: 0, mult: 1 }, { name: 'فضي', min: 10000, mult: 1 }, { name: 'ذهبي', min: 30000, mult: 1 }, { name: 'بلاتيني', min: 75000, mult: 1 }];
const loyTiers = () => { const t = loyaltyCfg().tiers; return (Array.isArray(t) && t.length ? t : LOY_TIERS0).slice().sort((a, b) => num(a.min) - num(b.min)); };
/** مستوى العضوية = مشتريات آخر 12 شهراً قبل التاريخ (بدون المستند نفسه) */
function loyTierAt(cid, date, exceptId) {
  const from = addDays(date, -365); let v = 0;
  for (const d of S.docs) if (d.partner === cid && live(d) && d.id !== exceptId && d.date >= from && d.date <= date) { if (d.type === 'inv') v += docTotals(d).total; else if (d.type === 'sret') v -= docTotals(d).total; }
  let t = loyTiers()[0]; for (const x of loyTiers()) if (v >= num(x.min)) t = x; return { ...t, spend: r2(v) };
}
/** دفتر نقاط العميل: يُبنى من بيانات البيع والمرتجعات المرحّلة والتسويات المعتمدة فقط — تعديل/إلغاء البيان يعكسه تلقائياً ولا يتكرر الاحتساب */
function custPointsLedger(cid) {
  const L = loyaltyCfg(), per = Math.max(1, num(L.earnPer)), rows = [];
  if (!cid) return { rows, balance: 0 };
  const mult = {};
  for (const d of S.docs) if (d.type === 'inv' && live(d) && d.partner === cid) {
    const m = L.tiers === false ? 1 : num(loyTierAt(cid, d.date, d.id).mult) || 1; mult[d.id] = m;
    const e = Math.floor(docTotals(d).total / per * m);
    if (e) rows.push({ date: d.date, kind: 'earn', t: 'اكتساب', pts: e, ref: d.no, refId: d.id, note: m !== 1 ? 'مضاعف ' + m : '' });
    if (num(d.redeemPts)) rows.push({ date: d.date, kind: 'redeem', t: 'استبدال على بيان', pts: -num(d.redeemPts), ref: d.no, refId: d.id });
  }
  for (const d of S.docs) if (d.type === 'sret' && live(d) && d.partner === cid) { const p = Math.floor(docTotals(d).total / per * (mult[d.srcId] || 1)); if (p) rows.push({ date: d.date, kind: 'return', t: 'خصم مرتجع', pts: -p, ref: d.no, refId: d.id }); }
  for (const a of S.loyaltyAdj || []) if (a.custId === cid && a.status === 'approved') {
    if (a.invId && !(doc(a.invId) && live(doc(a.invId)))) continue; // مكافأة مرتبطة ببيان أُلغي
    rows.push({ date: a.date, kind: a.kind, t: a.t || (a.kind === 'referral' ? 'مكافأة إحالة' : a.kind === 'reward' ? 'استبدال مكافأة' : 'تسوية'), pts: num(a.pts), ref: a.no, refId: a.id, note: a.note || '' });
  }
  rows.sort((a, b) => a.date.localeCompare(b.date) || (b.pts - a.pts));
  // انتهاء النقاط: كل دفعة مكتسبة تنتهي بعد المدة، والخصم يستهلك الأقدم أولاً
  const exp = num(L.expiryMonths), out = [], lots = []; let bal = 0;
  const expireUntil = dt => { for (const l of lots) if (l.left > 0 && l.exp <= dt) { out.push({ date: l.exp, kind: 'expire', t: 'انتهاء صلاحية', pts: -l.left, ref: l.ref, note: 'اكتُسبت ' + l.date }); bal -= l.left; l.left = 0; } };
  for (const r of rows) {
    if (exp > 0) expireUntil(r.date);
    out.push(r); bal += r.pts;
    if (r.pts > 0) lots.push({ date: r.date, exp: addDays(r.date, Math.round(exp * 30.44)), left: r.pts, ref: r.ref });
    else { let need = -r.pts; for (const l of lots) { if (need <= 0) break; const x = Math.min(l.left, need); l.left -= x; need -= x; } }
    if (bal < 0) bal = 0;
  }
  if (exp > 0) expireUntil(today());
  out.sort((a, b) => a.date.localeCompare(b.date));
  const soon = exp > 0 ? lots.filter(l => l.left > 0 && l.exp <= addDays(today(), 30)).reduce((a, l) => a + l.left, 0) : 0;
  const nextExp = exp > 0 ? (lots.filter(l => l.left > 0).sort(by(l => l.exp))[0] || {}).exp || '' : '';
  return { rows: out, balance: Math.max(0, bal), earned: sum(out.filter(r => r.pts > 0), 'pts'), used: -sum(out.filter(r => r.kind === 'redeem' || r.kind === 'reward'), 'pts'), expired: -sum(out.filter(r => r.kind === 'expire'), 'pts'), soon, nextExp };
}
const custPoints = cid => custPointsLedger(cid).balance;

/* ---------- محرك السلة ---------- */
function applyCartPromos(W) {
  if (!W || !W.lines || !['inv', 'quote', 'so'].includes(W.type)) return;
  const d = W.date || today(), ctx = { branch: W.branch };
  const L = W.lines.filter(l => l.itemId && !l.gift && num(l.qty) > 0 && num(l.price) > 0);
  const track = new Map(L.map(l => [l, Math.abs(num(l.disc) - num(l.promoDisc)) < 1e-6]));
  L.forEach(l => { l.cpa = {}; });
  W.promoInfo = []; W.cashbackPromo = '';
  const unitNet = l => num(l.price) * (1 - num(l.promoDisc) / 100);
  const lineNet = l => r2(num(l.qty) * unitNet(l) - sum(Object.values(l.cpa), v => num(v)));
  const okFor = (p, l) => { const it = item(l.itemId); return it && inScope(p.scope, it) && (p.stack || !l.promoId || l.promoId === p.id); };
  const live0 = p => CART_TYPES.includes(p.type) && promoState(p, d) === 'on' && (!p.branches || !p.branches.length || p.branches.includes(ctx.branch)) && !(p.retailOnly && custList(W.partner));
  const give = (p, alloc) => { let tot = 0; for (const [l, a] of alloc) { const x = r2(Math.min(a, lineNet(l))); if (x > 0) { l.cpa[p.id] = r2(num(l.cpa[p.id]) + x); tot = r2(tot + x); } } if (tot > 0) W.promoInfo.push({ id: p.id, name: p.name, amount: tot }); return tot; };
  const prop = (lines, amount) => { const base = sum(lines, lineNet); return base > 0 ? lines.map(l => [l, amount * lineNet(l) / base]) : []; };
  /** يوزّع كمية «مجانية/مخفّضة» على أرخص الوحدات أولاً */
  const cheapest = (lines, freeQty, pct) => { const out = []; for (const l of lines.slice().sort((a, b) => unitNet(a) - unitNet(b))) { if (freeQty <= 0) break; const q = Math.min(freeQty, num(l.qty)); out.push([l, q * unitNet(l) * pct / 100]); freeQty = r3(freeQty - q); } return out; };
  const cands = S.promos.filter(live0).sort((a, b) => num(b.prio) - num(a.prio));
  let exclusiveDone = false;
  for (const p of cands) {
    if (!p.stack && exclusiveDone) continue;
    const el = L.filter(l => okFor(p, l)), qty = sum(el, l => num(l.qty)), sub = sum(el, lineNet), cartSub = sum(L, lineNet);
    let alloc = [];
    if (p.type === 'bxgy' || p.type === 'nth') { const n = num(p.buyQty) || 1, m = num(p.getQty) || 1, sets = Math.floor(qty / (n + m) + 1e-9); if (sets > 0) alloc = cheapest(el, sets * m, p.type === 'bxgy' ? 100 : num(p.value)); }
    else if (p.type === 'bundle') { const n = num(p.buyQty) || 2, sets = Math.floor(qty / n + 1e-9); if (sets > 0) { const units = el.slice().sort((a, b) => unitNet(a) - unitNet(b)); let left = sets * n; const used = []; for (const l of units) { if (left <= 0) break; const q = Math.min(left, num(l.qty)); used.push([l, q]); left = r3(left - q); } const reg = sum(used, ([l, q]) => q * unitNet(l)), disc = reg - sets * num(p.value); if (disc > 0) alloc = used.map(([l, q]) => [l, disc * q * unitNet(l) / reg]); } }
    else if (p.type === 'cart') { if (cartSub >= num(p.minSpend)) alloc = prop(el, num(p.value) > 0 && p.mode !== 'amount' ? sub * num(p.value) / 100 : num(p.value)); }
    else if (p.type === 'svc') { if (cartSub >= num(p.minSpend)) alloc = el.filter(l => (item(l.itemId) || {}).unit === 'خدمة' || isService(item(l.itemId))).map(l => [l, lineNet(l)]); }
    else if (p.type === 'coupon') {
      if (!W.coupon || String(W.coupon).trim().toUpperCase() !== String(p.code || '').toUpperCase()) continue;
      if (cartSub < num(p.minSpend)) { W.couponErr = 'الكوبون يتطلب حد شراء ' + money(p.minSpend); continue; }
      if (p.forCust && p.forCust !== W.partner) { W.couponErr = 'الكوبون مخصص لعميل آخر'; continue; }
      if (num(p.perCust) > 0 && W.partner && (promoUsage(p).custs[W.partner] || 0) >= num(p.perCust)) { W.couponErr = 'تجاوز العميل حد استخدام الكوبون'; continue; }
      alloc = prop(el, p.mode === 'amount' ? Math.min(num(p.value), sub) : sub * num(p.value) / 100);
    }
    else if (p.type === 'cashback') { if (cartSub >= num(p.minSpend)) W.cashbackPromo = p.id; continue; }
    if (alloc.length && give(p, alloc) > 0 && !p.stack) exclusiveDone = true;
  }
  if (W.coupon && !W.promoInfo.some(x => (S.promos.find(p => p.id === x.id) || {}).type === 'coupon')) W.couponErr = W.couponErr || 'كوبون غير صالح أو منتهي'; else delete W.couponErr;
  // استبدال نقاط الولاء
  const LC = loyaltyCfg();
  if (LC.on && num(W.redeemPts) > 0) {
    const bal = custPoints(W.partner) + (W.no ? num(W.redeemPts) : 0), pts = Math.min(num(W.redeemPts), bal), amt = Math.min(pts * num(LC.pointValue), sum(L, lineNet) * num(LC.maxPct) / 100);
    W.redeemPts = amt > 0 ? Math.floor(amt / num(LC.pointValue)) : 0;
    if (W.redeemPts > 0) give({ id: 'loyalty', name: 'استبدال ' + W.redeemPts + ' نقطة' }, prop(L, W.redeemPts * num(LC.pointValue)));
  }
  // تحويل المبالغ إلى نسبة خصم السطر
  for (const l of L) {
    const extra = sum(Object.values(l.cpa), v => num(v)), gross = num(l.qty) * num(l.price);
    if (!extra) { delete l.cpa; continue; }
    const pd = Math.min(100, Math.round((num(l.promoDisc) + extra / gross * 100) * 10000) / 10000);
    if (track.get(l)) l.disc = pd; l.promoDisc = pd;
    const names = Object.keys(l.cpa).map(id => id === 'loyalty' ? 'نقاط' : (S.promos.find(p => p.id === id) || {}).name).filter(Boolean);
    l.promoName = [l.promoName, ...names].filter(Boolean).join(' + ');
  }
}
const isService = it => !!it && (it.unit === 'خدمة' || it.service === true);

/** بعد ترحيل بيان البيع: إصدار قسيمة الاسترداد كوبون للزيارة القادمة */
function promoAfterPost(d) {
  if (d.type !== 'inv' || !d.cashbackPromo) return;
  const p = S.promos.find(x => x.id === d.cashbackPromo); if (!p) return;
  const c = cust(d.partner); if (!c || c.cash) return;
  const code = 'CB' + String(d.no || '').replace(/\D/g, '').slice(-5) + Math.random().toString(36).slice(2, 5).toUpperCase();
  S.promos.push({ id: uid(), no: nextNo('PRM', 3), name: 'قسيمة استرداد ' + d.no, type: 'coupon', code, mode: 'amount', value: num(p.value), minSpend: num(p.nextMin), forCust: c.id, maxUses: 1, active: true, from: today(), to: addDays(today(), num(p.validDays) || 30), branches: [], scope: {}, auto: true, createdBy: 'آلي', createdAt: today() });
  d.cashbackCode = code;
}

const promoValTxt = p => ({
  tier: () => (p.tiers || []).map(t => t.min + '+ ← ' + t.pct + '%').join(' · '),
  cust: () => p.value + '% ' + (p.vipAll ? 'لعملاء VIP' : (p.custIds || []).length + ' عميل'),
  bxgy: () => `اشترِ ${p.buyQty} وخذ ${p.getQty} مجاناً`,
  nth: () => `اشترِ ${p.buyQty} وخذ ${p.getQty} بخصم ${p.value}%`,
  bundle: () => `أي ${p.buyQty} بـ ${money(p.value)}`,
  cart: () => (p.mode === 'amount' ? money(p.value) : p.value + '%') + ' عند ' + money(p.minSpend),
  svc: () => 'مجاني عند ' + money(p.minSpend),
  coupon: () => `كود ${p.code} — ${p.mode === 'amount' ? money(p.value) : p.value + '%'}`,
  cashback: () => `قسيمة ${money(p.value)} عند ${money(p.minSpend)}`
}[p.type] || (() => ''))();

/* ---------- محرر العروض ---------- */
async function promoModal(p) {
  const isNew = !p, boss = isManager(me());
  p = p ? JSON.parse(JSON.stringify(p)) : { id: uid(), type: 'pct', value: 10, from: today(), to: addDays(today(), 14), active: true, branches: [], scope: { depts: [], widths: [], sizes: [], groups: [], models: [] }, prio: 0, stack: false };
  p.scope = p.scope || {}; ['depts', 'widths', 'sizes'].forEach(k => p.scope[k] = p.scope[k] || []); p.days = p.days || []; p.tiers = p.tiers || [{ min: 10, pct: 5 }, { min: 50, pct: 10 }];
  const T = p.type, num0 = (id, label, v, st = '0.01') => fld(label, `<input id="${id}" type="number" step="${st}" value="${esc(v ?? '')}">`);
  const body = () => { const T = p.type; return `<div class="form-grid">${fld('اسم العرض', `<input id="pp-name" value="${esc(p.name || '')}" placeholder="مثال: الثانية بنصف السعر">`)}${fld('النوع', `<select id="pp-type">${Object.entries(PROMO_T).map(([k, t]) => opt(k, t, T)).join('')}</select>`)}
    ${['pct', 'amount', 'fixed', 'qty', 'leftover', 'stale', 'cust', 'nth'].includes(T) ? num0('pp-val', T === 'amount' ? 'مبلغ الخصم (ر.س)' : T === 'fixed' ? 'سعر العرض (ر.س)' : 'نسبة الخصم %', p.value) : ''}
    ${T === 'qty' ? num0('pp-minq', 'الحد الأدنى للكمية في السطر', p.minQty ?? 50) : ''}
    ${T === 'leftover' ? num0('pp-left', 'الرول المتبقي منه ≤ (م)', p.leftoverM ?? 6, '0.1') : ''}
    ${T === 'stale' ? num0('pp-stale', 'لم يُبع منذ (يوم)', p.staleDays ?? 180, '1') : ''}
    ${T === 'gift' ? `${num0('pp-buy', 'كل كمية مشتراة', p.buyQty ?? 20)}${fld('الهدية (صنف)', `<select id="pp-gift">${S.items.map(i => opt(i.id, codeTxt(i.code) + ' ' + i.name, p.giftItemId)).join('')}</select>`)}${num0('pp-gq', 'كمية الهدية', p.giftQty ?? 1)}` : ''}
    ${['bxgy', 'nth'].includes(T) ? `${num0('pp-buy', 'اشترِ (X)', p.buyQty ?? 1)}${num0('pp-get', 'وخذ (Y)', p.getQty ?? 1)}` : ''}
    ${T === 'bundle' ? `${num0('pp-buy', 'عدد القطع في الباقة (N)', p.buyQty ?? 3)}${num0('pp-val', 'سعر الباقة (ر.س شامل)', p.value)}` : ''}
    ${['cart', 'coupon'].includes(T) ? `${fld('نوع الخصم', `<select id="pp-mode">${opt('pct', 'نسبة %', p.mode)}${opt('amount', 'مبلغ ر.س', p.mode)}</select>`)}${num0('pp-val', 'القيمة', p.value)}` : ''}
    ${['cart', 'svc', 'coupon', 'cashback'].includes(T) ? num0('pp-min', 'حد الشراء الأدنى (ر.س)', p.minSpend ?? (T === 'coupon' ? 0 : 1000)) : ''}
    ${T === 'coupon' ? `${fld('كود الكوبون', `<input id="pp-code" dir="ltr" value="${esc(p.code || '')}" placeholder="SUMMER10" style="text-transform:uppercase">`)}${num0('pp-perc', 'مرات الاستخدام لكل عميل (0 = بلا حد)', p.perCust ?? 1, '1')}` : ''}
    ${T === 'cashback' ? `${num0('pp-val', 'قيمة القسيمة (ر.س)', p.value ?? 50)}${num0('pp-vd', 'صلاحية القسيمة (يوم)', p.validDays ?? 30, '1')}${num0('pp-nm', 'حد شراء لاستخدام القسيمة', p.nextMin ?? 0)}` : ''}
    ${fld('من تاريخ', `<input id="pp-from" type="date" value="${esc(p.from || '')}">`)}${fld('إلى تاريخ', `<input id="pp-to" type="date" value="${esc(p.to || '')}">`)}
    ${fld('من ساعة', `<input id="pp-hf" type="time" value="${esc(p.hFrom || '')}">`)}${fld('إلى ساعة', `<input id="pp-ht" type="time" value="${esc(p.hTo || '')}">`)}
    ${num0('pp-prio', 'الأولوية (الأعلى يُطبّق أولاً)', p.prio ?? 0, '1')}${num0('pp-max', 'حد مرات الاستخدام (0 = بلا حد)', p.maxUses ?? 0, '1')}${num0('pp-bud', 'سقف ميزانية الخصم ر.س (0 = بلا حد)', p.budget ?? 0)}
    ${fld('التجميع', `<label class="chk"><input type="checkbox" id="pp-stack" ${p.stack ? 'checked' : ''}> يُجمع مع العروض الأخرى</label>`, 'chk')}
    ${fld('ساري', `<label class="chk"><input type="checkbox" id="pp-act" ${p.active ? 'checked' : ''}> مفعّل</label>`, 'chk')}${fld('العملاء', `<label class="chk"><input type="checkbox" id="pp-retail" ${p.retailOnly ? 'checked' : ''}> لعملاء القطاعي فقط</label>`, 'chk')}</div>
    ${T === 'tier' ? `<h4>الشرائح <small class="muted">(الكمية في السطر ← نسبة الخصم)</small></h4><div id="pp-tiers">${p.tiers.map((t, i) => `<div class="row" data-ti="${i}"><input type="number" class="t-min" value="${esc(t.min)}" placeholder="من كمية"><input type="number" class="t-pct" value="${esc(t.pct)}" placeholder="خصم %"><button class="btn sm danger t-del">×</button></div>`).join('')}</div><button class="btn sm" id="pp-tadd">+ شريحة</button>` : ''}
    ${T === 'cust' ? `<h4>العملاء</h4><label class="chk"><input type="checkbox" id="pp-vip" ${p.vipAll ? 'checked' : ''}> كل العملاء المعلَّمين VIP</label><div class="chips">${S.customers.filter(c => !c.cash && c.active !== false).slice(0, 200).map(c => `<button type="button" class="chip ${(p.custIds || []).includes(c.id) ? 'on' : ''}" data-pc="${c.id}">${esc(c.name)}${c.vip ? ' ⭐' : ''}</button>`).join('')}</div>` : ''}
    <h4>أيام العرض <small class="muted">(بدون تحديد = كل الأيام)</small></h4><div class="chips">${DAYS_AR.map((n, i) => `<button type="button" class="chip ${p.days.includes(i) ? 'on' : ''}" data-pd="${i}">${n}</button>`).join('')}</div>
    <h4>الفروع <small class="muted">(بدون تحديد = كل الفروع)</small></h4><div class="chips">${activeBranches().map(b => `<button type="button" class="chip ${p.branches.includes(b.id) ? 'on' : ''}" data-pb="${b.id}">${esc(b.name)}</button>`).join('')}</div>
    ${T !== 'coupon' || true ? `<h4>النطاق <small class="muted">(بدون تحديد = كل الأصناف)</small></h4><div id="pp-scp">${scopePanel(p.scope)}</div>
    <div class="form-grid">${fld('أرقام الأصناف (مثال: 1001-1010, 2003)', `<input id="pp-codes" dir="ltr" value="${esc(p.scope.codes || '')}">`)}${fld('ملاحظة', `<input id="pp-note" value="${esc(p.note || '')}">`)}</div>` : ''}
    ${!isNew ? `<p class="small muted">الاستخدام: ${promoUsage(p).uses} مرة — خصم ممنوح ${money(promoUsage(p).amount)}</p>` : ''}
    ${!boss ? '<p class="small warn">⚠ العرض يحتاج اعتماد المدير قبل أن يسري.</p>' : ''}<p class="muted small" id="pp-n"></p>`; };
  return modal(isNew ? 'عرض جديد' : 'العرض ' + p.no, body(), {
    wide: true,
    onOpen: ov => {
      const g = id => $(id, ov), nv = id => g(id) ? num(g(id).value) : undefined;
      const rd = () => {
        p.name = g('#pp-name').value.trim(); p.type = g('#pp-type').value;
        for (const [id, k] of [['#pp-val', 'value'], ['#pp-minq', 'minQty'], ['#pp-left', 'leftoverM'], ['#pp-stale', 'staleDays'], ['#pp-buy', 'buyQty'], ['#pp-gq', 'giftQty'], ['#pp-get', 'getQty'], ['#pp-min', 'minSpend'], ['#pp-perc', 'perCust'], ['#pp-vd', 'validDays'], ['#pp-nm', 'nextMin'], ['#pp-prio', 'prio'], ['#pp-max', 'maxUses'], ['#pp-bud', 'budget']]) if (g(id)) p[k] = nv(id);
        if (g('#pp-gift')) p.giftItemId = g('#pp-gift').value; if (g('#pp-mode')) p.mode = g('#pp-mode').value; if (g('#pp-code')) p.code = g('#pp-code').value.trim().toUpperCase();
        if (g('#pp-vip')) p.vipAll = g('#pp-vip').checked;
        if (g('#pp-tiers')) p.tiers = $$('[data-ti]', ov).map(r => ({ min: num($('.t-min', r).value), pct: num($('.t-pct', r).value) })).filter(t => t.min > 0 && t.pct > 0);
        p.from = g('#pp-from').value; p.to = g('#pp-to').value; p.hFrom = g('#pp-hf').value; p.hTo = g('#pp-ht').value;
        p.active = g('#pp-act').checked; p.retailOnly = g('#pp-retail').checked; p.stack = g('#pp-stack').checked;
        if (g('#pp-codes')) p.scope.codes = g('#pp-codes').value.trim(); if (g('#pp-note')) p.note = g('#pp-note').value.trim();
      };
      const redraw = () => { rd(); $('.modal-b', ov).innerHTML = body(); wire(); };
      const wire = () => {
        g('#pp-type').onchange = redraw;
        $$('[data-pb]', ov).forEach(b => b.onclick = () => { const i = p.branches.indexOf(b.dataset.pb); if (i >= 0) p.branches.splice(i, 1); else p.branches.push(b.dataset.pb); b.classList.toggle('on'); });
        $$('[data-pd]', ov).forEach(b => b.onclick = () => { const v = +b.dataset.pd, i = p.days.indexOf(v); if (i >= 0) p.days.splice(i, 1); else p.days.push(v); b.classList.toggle('on'); });
        $$('[data-pc]', ov).forEach(b => b.onclick = () => { p.custIds = p.custIds || []; const i = p.custIds.indexOf(b.dataset.pc); if (i >= 0) p.custIds.splice(i, 1); else p.custIds.push(b.dataset.pc); b.classList.toggle('on'); });
        const ta = g('#pp-tadd'); if (ta) ta.onclick = () => { rd(); p.tiers.push({ min: '', pct: '' }); redraw(); };
        $$('.t-del', ov).forEach(b => b.onclick = () => { rd(); p.tiers.splice(+b.closest('[data-ti]').dataset.ti, 1); redraw(); });
        const sp = g('#pp-scp'); if (sp) { const scp = () => bindScopePanel(sp, p.scope, () => { sp.innerHTML = scopePanel(p.scope); scp(); cnt(); }); scp(); g('#pp-codes').oninput = () => { p.scope.codes = g('#pp-codes').value.trim(); cnt(); }; }
        cnt();
      };
      const cnt = () => { const xs = S.items.filter(i => inScope(p.scope, i)); $('#pp-n', ov).textContent = `يشمل ${xs.length} صنف${xs.length && xs.length <= 6 ? ': ' + xs.map(i => i.name).join('، ') : ''}`; };
      ov._rd = rd; wire();
    },
    actions: [{ label: 'حفظ', cls: 'primary', onClick: ov => {
      ov._rd(); const T = p.type;
      if (!p.name) throw new Error('اكتب اسم العرض'); if (p.from && p.to && p.to < p.from) throw new Error('تاريخ النهاية قبل البداية');
      if (['pct', 'amount', 'fixed', 'qty', 'leftover', 'stale', 'cust', 'nth', 'bundle', 'cart', 'coupon', 'cashback'].includes(T) && !(num(p.value) > 0)) throw new Error('أدخل القيمة');
      if (['pct', 'qty', 'leftover', 'stale', 'cust'].includes(T) && p.value >= 100) throw new Error('النسبة لازم تكون أقل من 100%');
      if (T === 'gift' && !(p.buyQty > 0 && p.giftQty > 0 && item(p.giftItemId))) throw new Error('أكمل بيانات الهدية');
      if (['bxgy', 'nth'].includes(T) && !(p.buyQty > 0 && p.getQty > 0)) throw new Error('أدخل X و Y');
      if (T === 'bundle' && !(p.buyQty >= 2)) throw new Error('الباقة قطعتين على الأقل');
      if (T === 'tier' && !p.tiers.length) throw new Error('أضف شريحة واحدة على الأقل');
      if (T === 'coupon') { if (!/^[A-Z0-9-]{3,20}$/.test(p.code || '')) throw new Error('كود الكوبون: 3-20 حرف إنجليزي/رقم'); if (S.promos.some(x => x.id !== p.id && x.type === 'coupon' && x.code === p.code)) throw new Error('الكود مستخدم'); }
      if (T === 'cust' && !p.vipAll && !(p.custIds || []).length) throw new Error('اختر العملاء أو فعّل VIP');
      const ex = S.promos.find(x => x.id === p.id);
      p.approval = boss ? 'ok' : 'pending'; if (boss) { p.approvedBy = me().name; p.approvedAt = today(); }
      if (ex) Object.assign(ex, p); else { p.no = nextNo('PRM', 3); p.createdBy = me().name; p.createdAt = today(); S.promos.push(p); }
      S.items.filter(i => inScope(p.scope, i)).forEach(i => i.priceChangedAt = new Date().toISOString());
      logAct(ex ? 'تعديل عرض' : 'إضافة عرض', p.name + (boss ? '' : ' (بانتظار الاعتماد)')); commit(); ROUTES.pricing(); return true;
    } }, ...(isNew ? [] : [
      ...(boss && p.approval === 'pending' ? [{ label: '✔ اعتماد العرض', onClick: () => { const ex = S.promos.find(x => x.id === p.id); ex.approval = 'ok'; ex.approvedBy = me().name; ex.approvedAt = today(); logAct('اعتماد عرض', ex.name); commit(); ROUTES.pricing(); return true; } }] : []),
      { label: p.active ? 'إيقاف العرض' : 'تفعيل', onClick: () => { const ex = S.promos.find(x => x.id === p.id); ex.active = !ex.active; logAct('تغيير حالة عرض', ex.name); commit(); ROUTES.pricing(); return true; } },
      { label: '🏷 بطاقات العرض', onClick: () => { openLabels('price', S.items.filter(i => inScope(p.scope, i) && i.active !== false && i.unit !== 'خدمة').map(i => ({ item: i, qty: 1 }))); return true; } }]), { label: 'إلغاء', value: null }]
  });
}

/* ---------- إعداد نقاط الولاء ---------- */
async function loyaltyModal() {
  const L = loyaltyCfg();
  const r = await modal('برنامج نقاط الولاء', `<div class="form-grid">${fld('تفعيل البرنامج', `<label class="chk"><input type="checkbox" name="on" ${L.on ? 'checked' : ''}> مفعّل</label>`, 'chk')}
    ${fld('نقطة لكل (ر.س)', `<input type="number" name="earnPer" value="${esc(L.earnPer)}">`)}${fld('قيمة النقطة (ر.س)', `<input type="number" step="0.01" name="pointValue" value="${esc(L.pointValue)}">`)}
    ${fld('أقل نقاط للاستبدال', `<input type="number" name="minRedeem" value="${esc(L.minRedeem)}">`)}${fld('أقصى نسبة من بيان البيع يُدفع بالنقاط %', `<input type="number" name="maxPct" value="${esc(L.maxPct)}">`)}</div>
    <h4>الصلاحية والمستويات</h4><div class="form-grid">${fld('انتهاء النقاط بعد (شهر، 0 = لا تنتهي)', `<input type="number" name="expiryMonths" value="${esc(L.expiryMonths || 0)}">`)}</div>
    <table class="tbl"><tr><th>المستوى</th><th>مشتريات 12 شهراً ≥</th><th>مضاعف النقاط</th></tr>${[0, 1, 2, 3].map(i => { const t = loyTiers()[i] || {}; return `<tr><td><input name="tn${i}" value="${esc(t.name || '')}"></td><td><input type="number" name="tm${i}" value="${esc(t.min ?? '')}"></td><td><input type="number" step="0.05" name="tx${i}" value="${esc(t.mult ?? '')}"></td></tr>`; }).join('')}</table>
    <h4>المكافآت (تُستبدل بالنقاط باعتماد)</h4><textarea name="rewards" rows="3" placeholder="سطر لكل مكافأة: الاسم | النقاط">${esc((L.rewards || []).map(x => x.name + ' | ' + x.pts).join('\n'))}</textarea>
    <h4>مكافأة الإحالة</h4><div class="form-grid">${fld('نقاط للمُحيل', `<input type="number" name="refPts" value="${esc(L.refPts ?? 200)}">`)}${fld('أقل قيمة لأول شراء للعميل المُحال', `<input type="number" name="refMin" value="${esc(L.refMin ?? 1000)}">`)}</div>
    <p class="muted small">النقاط تُحسب تلقائياً من بيانات بيع العميل المرحّلة (الملغاة والمرتجعات تُخصم، وتعديل البيان لا يكرر الاحتساب)، والاستبدال يظهر خصماً على بيان البيع. مكافأة الإحالة تُستحق بعد سداد أول بيان للعميل المُحال بالكامل، وتحتاج اعتماداً، ومرة واحدة لكل عميل.</p>`, { wide: true, actions: [{ label: 'حفظ', cls: 'primary', onClick: ov => readForm(ov) }, { label: 'إلغاء', value: null }] });
  if (!r) return;
  const tiers = [0, 1, 2, 3].map(i => ({ name: String(r['tn' + i] || '').trim(), min: num(r['tm' + i]), mult: num(r['tx' + i]) || 1 })).filter(t => t.name);
  const rewards = String(r.rewards || '').split('\n').map(x => x.split('|')).filter(x => x[0].trim() && num(x[1]) > 0).map(x => ({ name: x[0].trim(), pts: num(x[1]) }));
  S.settings.loyalty = { on: !!r.on, earnPer: num(r.earnPer) || 10, pointValue: num(r.pointValue) || 0.1, minRedeem: num(r.minRedeem), maxPct: Math.min(100, num(r.maxPct) || 20), expiryMonths: Math.max(0, num(r.expiryMonths)), tiers, rewards, refPts: num(r.refPts), refMin: num(r.refMin) };
  logAct('إعداد نقاط الولاء', JSON.stringify(S.settings.loyalty)); commit(); toast('تم الحفظ');
}
