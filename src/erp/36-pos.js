/* ---------- نقطة البيع السريعة (تصميم حديث) ----------
 * سلة + بحث/مسح + أقسام، عميل سريع (اسم + جوال) دون فتح بطاقة كاملة،
 * دفع نقدي/مدى/مقسّم (نقدي + مدى) مع حساب الباقي، تعليق واسترجاع بيانات البيع، واختصارات F2/F4/F8/F9.
 */
const POS_HOLD_KEY = 't-pos-holds';
const posHolds = () => { try { return JSON.parse(localStorage.getItem(POS_HOLD_KEY) || '[]'); } catch { return []; } };
const posSaveHolds = h => { try { localStorage.setItem(POS_HOLD_KEY, JSON.stringify(h.slice(-20))); } catch { /* التخزين غير متاح */ } };
const normPhone = p => enDigits(p).replace(/\D/g, '').replace(/^(00966|966)/, '0').replace(/^5/, '05');
let POS = null;

/** يحدد عميل بيان البيع: عميل مختار، أو عميل سريع بالجوال (يُعاد استخدامه إن وجد)، أو العميل النقدي */
function posResolveCustomer(P) {
  if (P.custId) return P.custId;
  const ph = normPhone(P.qc.phone), nm = String(P.qc.name || '').trim();
  if (!ph && !nm) return (cashCustomer() || {}).id;
  if (ph && !/^05\d{8}$/.test(ph)) throw new Error('رقم الجوال غير صحيح (مثال 05xxxxxxxx)');
  const ex = ph && S.customers.find(c => normPhone(c.phone) === ph);
  if (ex) return ex.id;
  const c = { id: uid(), no: nextNo('C', 4), name: nm || ('عميل ' + ph), phone: ph, terms: 0, limit: 0, active: true, quick: true, createdAt: today() };
  S.customers.push(c); logAct('عميل سريع من نقطة البيع', c.name, c.id);
  return c.id;
}

/** طرق الدفع من حالة الشاشة: نقدي أو مدى أو مقسّم أو غيرها */
function posPays(P, total) {
  if (P.method === 'credit') return { pays: [], paid: 0 };
  if (P.method === 'split') {
    const cash = r2(Math.max(0, num(P.cashPart))), mada = r2(Math.max(0, total - cash));
    return { pays: [{ m: 'cash', a: cash }, { m: 'mada', a: mada }].filter(p => p.a > 0), paid: r2(cash + mada) };
  }
  return { pays: [{ m: P.method, a: total }], paid: total };
}

route('pos', () => {
  guard('sales'); setTitle('نقطة البيع السريعة');
  const sh = myShift();
  if (me().role === 'cashier' && !sh) { view().innerHTML = `<div class="card"><h3>افتح وردية أولاً</h3><p>الكاشير يحتاج وردية مفتوحة قبل البيع.</p><a class="btn primary" href="#/shifts">ورديات الكاشير</a></div>`; return; }
  const fresh = () => { const W = newDoc('inv'); W.branch = sh ? sh.branch : W.branch; return { W, custId: '', qc: { name: '', phone: '' }, method: 'cash', cashPart: '', tendered: '', dept: '', q: '' }; };
  if (!POS || POS.done) POS = fresh();
  const P = POS, W = P.W;

  const used = () => { const u = {}; W.lines.forEach(x => { if (x.rollId) u[x.rollId] = (u[x.rollId] || 0) + num(x.qty); }); return u; };
  const meters = (it, rem) => modal('كم متر؟ — ' + it.name, `${rem != null ? `<p class="muted">المتبقي في الرول: <b>${fmtQ(rem)} م</b></p>` : ''}${fld('الأمتار', '<input id="mq" type="number" step="0.01" min="0.1" inputmode="decimal" style="font-size:26px">')}`, { actions: [{ label: 'إضافة', cls: 'primary', onClick: ov => { const q = r3(num($('#mq', ov).value)); if (!(q > 0)) throw new Error('أدخل الأمتار'); if (rem != null && q > rem + 0.0001) throw new Error('الرول ما يكفي'); return q; } }, { label: 'إلغاء', value: null }] });
  const addItem = it => {
    if (!it) return;
    const ex = W.lines.find(l => l.itemId === it.id && !isRollItem(it)); if (ex) { ex.qty = num(ex.qty) + 1; return draw(); }
    const l = { itemId: it.id, qty: 1, price: it.price, disc: 0 };
    if (isRollItem(it)) { const s = suggestRoll(it.id, W.branch, 1, {}); if (s) l.rollId = s.roll.id; }
    W.lines.push(l); draw();
  };
  /** المسح: رول ← يختاره ويطلب الأمتار، قطعة مقصوصة ← الطول من الباركود، صنف بالمتر ← يطلب الأمتار ويقترح الرول، قطعة/كرتون ← +1 */
  const addScan = async raw => {
    raw = enDigits(String(raw || '')).trim(); if (!raw) return;
    let p = parseScan(raw); if (!p) { const it = S.items.find(x => x.active !== false && x.name.includes(raw)); p = it ? { kind: 'item', item: it } : null; }
    if (!p || p.kind === 'loc') return toast('الكود غير معروف: ' + raw, 'err');
    const it = p.item, u = used();
    if (p.kind === 'piece') { const pr = rollsOf(it.id, W.branch).find(r => r.piece && Math.abs(r.rem - (u[r.id] || 0) - p.qty) < 0.001); const s = pr ? { roll: pr } : suggestRoll(it.id, W.branch, p.qty, u); W.lines.push({ itemId: it.id, qty: p.qty, price: it.price, disc: 0, rollId: s ? s.roll.id : '' }); return draw(); }
    if (p.kind === 'roll') {
      if (p.roll.branch !== W.branch) return toast('الرول في فرع آخر: ' + branchName(p.roll.branch), 'err');
      const rem = r3(rollRemaining(p.roll.id) - (u[p.roll.id] || 0)); if (rem <= 0) return toast('الرول مستخدم بالكامل في هذا البيان', 'err');
      const q = p.roll.piece ? rem : await meters(it, rem); if (!q) return;
      W.lines.push({ itemId: it.id, qty: q, price: it.price, disc: 0, rollId: p.roll.id }); return draw();
    }
    if (isRollItem(it)) {
      const q = await meters(it); if (!q) return;
      const s = suggestRoll(it.id, W.branch, q, u); W.lines.push({ itemId: it.id, qty: q, price: it.price, disc: 0, rollId: s ? s.roll.id : '' });
      if (s && s.warn) toast('سيبقى من الرول ' + fmtQ(s.leftover) + ' م (أقل من ' + S.settings.minCut + ' م)', 'warn');
      if (!s) toast('لا يوجد رول واحد يكفي — اختر الرول يدوياً', 'warn');
      return draw();
    }
    addItem(it);
  };

  const tiles = () => {
    const q = enDigits(P.q).trim().toLowerCase();
    const list = S.items.filter(i => i.active !== false && (!P.dept || i.dept === P.dept) && (!q || (i.name + ' ' + i.code + ' ' + (i.barcode || '')).toLowerCase().includes(q)));
    return list.slice(0, 80).map(i => { const st = isStock(i) ? stockQty(i.id, W.branch) : null; return `<button class="pos-it${st !== null && st <= 0 ? ' out' : ''}" data-id="${i.id}"><b>${esc(i.name)}</b><span class="pos-it-m"><bdi dir="ltr">${esc(i.code)}</bdi><em>${money(i.price)}<small>/${esc(i.unit)}</small></em></span>${st !== null ? `<small class="pos-st">${fmtQ(st)} ${esc(i.unit)}</small>` : ''}</button>`; }).join('') || '<p class="muted">لا توجد أصناف مطابقة</p>';
  };

  const payBox = t => {
    const methods = [['cash', '💵', 'نقدي'], ['mada', '💳', 'مدى'], ['split', '➗', 'نقدي + مدى'], ['transfer', '🏦', 'تحويل'], ['tabby', 'T', 'تابي'], ['tamara', 'T', 'تمارا'], ['credit', '📒', 'آجل']];
    const pp = posPays(P, t.total), cash = P.method === 'cash' ? t.total : P.method === 'split' ? num(P.cashPart) : 0;
    const tend = num(P.tendered), change = tend > 0 && cash > 0 ? r2(tend - cash) : 0;
    return `<div class="pos-pm">${methods.map(([k, ic, l]) => `<button class="pos-m${P.method === k ? ' on' : ''}" data-m="${k}"><i>${ic}</i>${l}</button>`).join('')}</div>
      ${P.method === 'split' ? `<div class="pos-split">${fld('نقدي', `<input id="p-cash" type="number" step="0.01" value="${esc(P.cashPart)}" placeholder="0.00">`)}${fld('مدى (الباقي)', `<input id="p-mada" type="number" step="0.01" value="${r2(Math.max(0, t.total - num(P.cashPart)))}">`)}</div>` : ''}
      ${cash > 0 ? `<div class="pos-tend">${fld('المستلم نقداً (F8)', `<input id="p-tend" type="number" step="0.01" value="${esc(P.tendered)}" placeholder="${r2(cash)}">`)}<div class="pos-chg${change < 0 ? ' neg' : ''}"><span>${change < 0 ? 'ناقص' : 'الباقي للعميل'}</span><b>${money(Math.abs(change))}</b></div></div>
        <div class="pos-qcash">${[...new Set([r2(cash), Math.ceil(cash / 50) * 50, Math.ceil(cash / 100) * 100, Math.ceil(cash / 500) * 500])].filter(v => v > 0).map(v => `<button class="chip" data-tend="${v}">${fmt(v, v % 1 ? 2 : 0)}</button>`).join('')}</div>` : ''}
      ${P.method === 'credit' ? '<p class="small muted">آجل: يلزم عميل بالاسم والجوال.</p>' : ''}
      <input type="hidden" id="p-paid" value="${pp.paid}">`;
  };

  const knownCust = () => P.custId || ((P.qc.phone && S.customers.find(x => normPhone(x.phone) === normPhone(P.qc.phone))) || {}).id || (cashCustomer() || {}).id;
  const draw = () => {
    W.partner = knownCust(); W.coupon = P.coupon || ''; W.redeemPts = num(P.redeemPts) || 0;
    applyPricing(W);
    const t = docTotals(W), holds = posHolds(), depts = [...new Set(S.items.filter(i => i.active !== false).map(i => i.dept).filter(Boolean))];
    const c = P.custId && cust(P.custId), items = W.lines.reduce((s, l) => s + 1, 0);
    view().innerHTML = `<div class="pos2">
      <section class="pos2-l">
        <div class="pos-bar"><div class="pos-search"><span>🔎</span><input id="p-q" list="dl-items" autocomplete="off" placeholder="امسح الباركود أو ابحث بالاسم / رقم الصنف / رقم الرول (F2)" value="${esc(P.q)}"></div><button class="btn" id="p-cam" title="مسح بالكاميرا">📷</button>${oneBranch() ? '' : `<select id="p-b" class="pos-br">${branchOptions(W.branch)}</select>`}</div>${itemDatalist()}
        <div class="pos-depts"><button class="chip${!P.dept ? ' on' : ''}" data-dept="">الكل</button>${depts.map(d => `<button class="chip${P.dept === d ? ' on' : ''}" data-dept="${esc(d)}">${esc(d)}</button>`).join('')}</div>
        <div class="pos-items">${tiles()}</div>
      </section>
      <section class="pos2-r">
        <div class="pos-cust">${c ? `<div class="pos-cc"><b>${esc(c.name)}</b><small dir="ltr">${esc(c.phone || '')}</small><button class="btn sm ghost" id="p-cx">✕</button></div>`
          : `<div class="pos-qc"><input id="p-qn" placeholder="اسم العميل (اختياري)" value="${esc(P.qc.name)}"><input id="p-qp" inputmode="tel" dir="ltr" placeholder="05xxxxxxxx" value="${esc(P.qc.phone)}"><button class="btn sm" id="p-cs" title="اختيار عميل مسجّل">👤</button></div><small class="muted" id="p-qh">${P.qc.phone && S.customers.find(x => normPhone(x.phone) === normPhone(P.qc.phone)) ? '✔ عميل مسجّل: ' + esc(S.customers.find(x => normPhone(x.phone) === normPhone(P.qc.phone)).name) : 'عميل سريع: الاسم والجوال يكفيان — يُحفظ تلقائياً مع البيع'}</small>`}</div>
        <div id="p-crm"></div>
        ${priceModeBar()}<div class="pos-cart">${W.lines.length ? W.lines.map((l, i) => { const it = item(l.itemId); const lt = r2(num(l.qty) * num(l.price) * (1 - num(l.disc) / 100)); return `<div class="pos-ln" data-i="${i}">
            <div class="pos-ln-h"><b>${esc(it.name)}</b>${l.clearId ? ' ' + badge('تصفية', 'warn') : ''}${l.promo ? ' ' + badge(esc(l.promo), 'ok') : ''}<button class="pos-del" title="حذف">🗑</button></div>
            <div class="pos-ln-b">${isRollItem(it) ? `<select class="p-roll">${opt('', 'الرول —', l.rollId)}${rollsOf(it.id, W.branch).map(r => opt(r.id, r.no + ' (' + fmtQ(r.rem) + ')', l.rollId)).join('')}</select>` : ''}
              <span class="pos-step"><button class="p-dec">−</button><input class="p-qty" type="number" step="0.01" value="${esc(l.qty)}"><button class="p-inc">+</button></span>
              <label>× <input class="p-price" type="number" step="0.01" value="${esc(priceMode() === 'ex' ? exOfInc(l.price) : l.price)}" title="${priceMode() === 'ex' ? 'السعر قبل الضريبة' : 'السعر شامل الضريبة'}"><small class="muted pm-alt">${priceMode() === 'ex' ? 'شامل ' + fmt(l.price) : 'قبل ض ' + fmt(exOfInc(l.price))}</small></label><label>خصم% <input class="p-disc" type="number" step="0.01" value="${esc(l.disc || 0)}"></label><b class="pos-lt">${money(lt)}<small class="muted">ضريبة ${fmt(r2(lt - lt / (1 + vatRate())))}</small></b></div></div>`; }).join('')
          : '<div class="pos-empty">🛒<p>السلة فاضية — امسح أو اختر صنفاً</p></div>'}</div>
        <div class="pos-promo"><input id="p-cp" dir="ltr" placeholder="🎟 كوبون" value="${esc(P.coupon || '')}">${loyaltyCfg().on && W.partner && !(cust(W.partner) || {}).cash ? `<input id="p-pts" type="number" placeholder="⭐ نقاط (الرصيد ${custPoints(W.partner)})" value="${esc(P.redeemPts || '')}">` : ''}</div>
        ${W.couponErr ? `<small class="bad">${esc(W.couponErr)}</small>` : ''}${(W.promoInfo || []).length ? `<div class="pos-pi">${W.promoInfo.map(x => `<span>🎁 ${esc(x.name)} <b>−${money(x.amount)}</b></span>`).join('')}</div>` : ''}${W.cashbackPromo ? `<div class="pos-pi"><span>🎟 يستحق قسيمة استرداد للزيارة القادمة</span></div>` : ''}
        <div class="pos-sum"><div><span>الأصناف</span><b>${items}</b></div><div><span>قبل الضريبة</span><b>${money(r2(t.total - t.vat))}</b></div><div><span>الضريبة ${S.settings.vat || 15}%</span><b>${money(t.vat)}</b></div><div class="pos-grand"><span>الإجمالي</span><b>${money(t.total)}</b></div></div>
        <div class="pos-pay">${payBox(t)}</div>
        <div class="pos-act"><button class="btn primary big" id="p-go">✔ إتمام البيع <kbd>F9</kbd></button>
          <div class="pos-act2"><button class="btn" id="p-hold">⏸ تعليق <kbd>F4</kbd></button><button class="btn" id="p-holds">📂 المعلّقة${holds.length ? ` <span class="badge warn">${holds.length}</span>` : ''}</button><button class="btn" id="p-ret">↩ مرتجع</button><button class="btn danger ghost" id="p-clr">إفراغ</button></div>
          ${sh ? `<p class="small muted">الوردية ${esc(sh.no)}</p>` : ''}</div>
      </section></div>`;
    bind(t);
  };

  const bind = t => {
    const pb = $('#p-b'); if (pb) pb.onchange = e => { W.branch = e.target.value; W.lines.forEach(l => l.rollId = ''); draw(); };
    $$('.pos-it').forEach(b => b.onclick = () => addScan(item(b.dataset.id).code));
    $$('.pos-depts .chip').forEach(b => b.onclick = () => { P.dept = b.dataset.dept; $('.pos-items').innerHTML = tiles(); $$('.pos-depts .chip').forEach(x => x.classList.toggle('on', x === b)); $$('.pos-it').forEach(x => x.onclick = () => addScan(item(x.dataset.id).code)); });
    const q = $('#p-q');
    q.onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); const v = q.value; P.q = ''; q.value = ''; addScan(v); } else if (e.key === 'Escape') { P.q = ''; q.value = ''; $('.pos-items').innerHTML = tiles(); } };
    q.oninput = debounce(() => { P.q = q.value; $('.pos-items').innerHTML = tiles(); $$('.pos-it').forEach(x => x.onclick = () => addScan(item(x.dataset.id).code)); }, 150);
    $('#p-cam').onclick = async () => { const c = await scanCamera(); if (c) addScan(c); };
    // العميل
    const qn = $('#p-qn'), qp = $('#p-qp');
    if (qn) qn.oninput = () => { P.qc.name = qn.value; };
    if (qp) qp.oninput = () => { P.qc.phone = enDigits(qp.value); const ex = S.customers.find(x => normPhone(x.phone) === normPhone(P.qc.phone)); $('#p-qh').textContent = ex ? '✔ عميل مسجّل: ' + ex.name : 'عميل سريع: الاسم والجوال يكفيان — يُحفظ تلقائياً مع البيع'; if (ex && qn && !qn.value) { qn.value = ex.name; P.qc.name = ex.name; } };
    const cs = $('#p-cs'); if (cs) cs.onclick = async () => {
      const r = await modal('اختيار عميل', `${fld('العميل', `<select id="pc-s">${custOptions(W.partner)}</select>`)}`, { actions: [{ label: 'اختيار', cls: 'primary', onClick: ov => $('#pc-s', ov).value }, { label: 'عميل جديد بالتفاصيل', onClick: async () => { const c = await customerModal(); return c && c.id; } }, { label: 'إلغاء', value: null }] });
      if (r) { P.custId = r; draw(); }
    };
    const posCrm = () => { const el = $('#p-crm'); if (!el || typeof crmReturnCard !== 'function') return; const ph = typeof crmPhone === 'function' ? crmPhone(P.qc.phone) : ''; const id = P.custId || (ph.length >= 10 ? (S.customers.find(x => !x.mergedInto && !x.cash && crmPhones(x).includes(ph)) || {}).id : ''); el.innerHTML = id ? crmReturnCard(id, W, true) : ''; $$('.crm-upi', el).forEach(x => x.onclick = () => addScan(x.dataset.code)); };
    posCrm(); if (qp) qp.addEventListener('input', debounce(posCrm, 300));
    bindPriceMode(document, draw);
    const cx = $('#p-cx'); if (cx) cx.onclick = () => { P.custId = ''; draw(); };
    // السلة
    $$('.pos-ln').forEach(row => {
      const l = W.lines[+row.dataset.i], it = item(l.itemId);
      const reRoll = () => { if (isRollItem(it)) { const u = {}; W.lines.forEach(x => { if (x !== l && x.rollId) u[x.rollId] = (u[x.rollId] || 0) + num(x.qty); }); const s = suggestRoll(it.id, W.branch, l.qty, u); l.rollId = s ? s.roll.id : ''; } };
      $('.p-qty', row).onchange = e => { l.qty = num(e.target.value); reRoll(); draw(); };
      $('.p-inc', row).onclick = () => { l.qty = r3(num(l.qty) + 1); reRoll(); draw(); };
      $('.p-dec', row).onclick = () => { l.qty = r3(Math.max(0, num(l.qty) - 1)); if (!l.qty) W.lines.splice(+row.dataset.i, 1); else reRoll(); draw(); };
      $('.p-price', row).onchange = e => { l.price = priceMode() === 'ex' ? incOfEx(e.target.value) : num(e.target.value); draw(); };
      $('.p-disc', row).onchange = e => { l.disc = num(e.target.value); draw(); };
      const r = $('.p-roll', row); if (r) r.onchange = e => { l.rollId = e.target.value; draw(); };
      $('.pos-del', row).onclick = () => { W.lines.splice(+row.dataset.i, 1); draw(); };
    });
    const cp = $('#p-cp'); if (cp) cp.onchange = () => { P.coupon = enDigits(cp.value).trim().toUpperCase(); draw(); };
    const pts = $('#p-pts'); if (pts) pts.onchange = () => { P.redeemPts = num(pts.value); draw(); };
    // الدفع
    $$('.pos-m').forEach(b => b.onclick = () => { P.method = b.dataset.m; P.tendered = ''; if (P.method === 'split' && !P.cashPart) P.cashPart = ''; draw(); if (P.method === 'split') setTimeout(() => { const i = $('#p-cash'); i && i.focus(); }, 20); });
    const pc = $('#p-cash'); if (pc) pc.onchange = e => { P.cashPart = r2(Math.min(t.total, Math.max(0, num(e.target.value)))); draw(); };
    const pm = $('#p-mada'); if (pm) pm.onchange = e => { P.cashPart = r2(Math.max(0, t.total - Math.min(t.total, num(e.target.value)))); draw(); };
    const pt = $('#p-tend'); if (pt) pt.onchange = e => { P.tendered = num(e.target.value) || ''; draw(); };
    $$('[data-tend]').forEach(b => b.onclick = () => { P.tendered = num(b.dataset.tend); draw(); });
    // الأزرار
    $('#p-go').onclick = complete;
    $('#p-hold').onclick = hold;
    $('#p-holds').onclick = resume;
    $('#p-clr').onclick = async () => { if (!W.lines.length || await confirmBox('إفراغ السلة؟')) { POS = fresh(); ROUTES.pos(); } };
    $('#p-ret').onclick = returnFlow;
    setTimeout(() => { const qq = $('#p-q'); if (qq && !$('.modal-ov') && !$('.viewer') && matchMedia('(min-width:900px)').matches && !document.activeElement.closest('.pos2-r')) qq.focus(); }, 30);
  };

  const complete = async () => {
    try {
      if (!W.lines.length) throw new Error('السلة فاضية');
      applyPricing(W); const t = docTotals(W);
      if (P.method === 'split' && !(num(P.cashPart) > 0 && num(P.cashPart) < t.total)) throw new Error('الدفع المقسّم: أدخل المبلغ النقدي (أقل من الإجمالي) والباقي مدى');
      const cash = P.method === 'cash' ? t.total : P.method === 'split' ? num(P.cashPart) : 0;
      if (num(P.tendered) > 0 && num(P.tendered) + 0.004 < cash) throw new Error('المبلغ المستلم أقل من المطلوب نقداً');
      if (!(await pricingGuard(W))) return;
      const v = validateStockOut(W, W.branch); if (v.errs.length) throw new Error(v.errs.join('\n'));
      if (v.warns.length && !(await confirmBox(v.warns.join('\n') + '\nمتابعة؟'))) return;
      const nCust = S.customers.length;
      W.partner = posResolveCustomer(P);
      const pp = posPays(P, t.total);
      W.method = P.method; W.paid = pp.paid; if (P.method === 'split') W.pays = pp.pays; else delete W.pays;
      if (num(P.tendered) > 0) { W.tendered = num(P.tendered); W.change = r2(num(P.tendered) - cash); }
      if (sh) W.shiftId = sh.id;
      S.docs.push(W);
      try { postDoc(W); } catch (e) { S.docs = S.docs.filter(x => x !== W); if (S.customers.length > nCust && S.customers[S.customers.length - 1].quick) S.customers.length = nCust; throw e; }
      commit(); toast('تم البيع: ' + W.no + (W.change > 0 ? ' — الباقي ' + money(W.change) : '') + (W.cashbackCode ? ' — قسيمة العميل: ' + W.cashbackCode : ''));
      P.done = true; if (rcptAuto()) printReceipt(W); else openDocOutput(W);
      setTimeout(() => ROUTES.pos(), 0);
    } catch (e) { toast(e.message, 'err'); }
  };
  const hold = () => {
    if (!W.lines.length) return toast('السلة فاضية', 'err');
    const h = posHolds(); h.push({ id: uid(), at: new Date().toISOString(), by: (me() || {}).name, P: JSON.parse(JSON.stringify(P)), total: docTotals(W).total });
    posSaveHolds(h); POS = fresh(); toast('تم تعليق بيان البيع'); ROUTES.pos();
  };
  const resume = async () => {
    const h = posHolds(); if (!h.length) return toast('لا توجد بيانات بيع معلّقة');
    const id = await modal('بيانات البيع المعلّقة', `<div class="pos-hl">${h.map(x => `<button class="pos-hi" data-id="${x.id}"><b>${money(x.total)}</b><span>${esc((x.P.qc && (x.P.qc.name || x.P.qc.phone)) || (x.P.custId && (cust(x.P.custId) || {}).name) || 'بدون عميل')} — ${x.P.W.lines.length} صنف</span><small>${esc(String(x.at).slice(11, 16))} · ${esc(x.by || '')}</small></button>`).join('')}</div>`,
      { actions: [{ label: 'إغلاق', value: null }], onOpen: (ov, close) => $$('.pos-hi', ov).forEach(b => b.onclick = () => close(b.dataset.id)) });
    const pick = id; if (!pick) return;
    const x = h.find(y => y.id === pick); if (!x) return;
    if (W.lines.length) { const hh = posHolds(); hh.push({ id: uid(), at: new Date().toISOString(), by: (me() || {}).name, P: JSON.parse(JSON.stringify(P)), total: docTotals(W).total }); posSaveHolds(hh.filter(y => y.id !== pick)); } else posSaveHolds(h.filter(y => y.id !== pick));
    POS = x.P; POS.W.date = today(); ROUTES.pos();
  };
  const returnFlow = async () => {
    const no = await modal('مرتجع مبيعات', fld('رقم بيان البيع أو امسح باركودها', '<input id="rt-no" dir="ltr" placeholder="INV-00001">'), { actions: [{ label: 'متابعة', cls: 'primary', onClick: ov => { const v = enDigits($('#rt-no', ov).value).trim().toUpperCase(); if (!v) throw new Error('أدخل رقم بيان البيع'); return v; } }, { label: 'إلغاء', value: null }] });
    if (!no) return;
    const d = S.docs.find(x => x.type === 'inv' && live(x) && (String(x.no).toUpperCase() === no || String(x.no).toUpperCase().endsWith('-' + no.replace(/^\D+/, '').padStart(5, '0'))));
    if (!d) return toast('بيان البيع غير موجودة: ' + no, 'err');
    go('#/doc/sret/new?from=' + d.id);
  };
  draw();
});

/* اختصارات نقطة البيع */
document.addEventListener('keydown', e => {
  if (!/^#\/pos/.test(location.hash) || $('.modal-ov') || $('.viewer')) return;
  const k = { F2: () => { const q = $('#p-q'); q && (q.focus(), q.select()); }, F4: () => $('#p-hold') && $('#p-hold').click(), F8: () => { const t = $('#p-tend') || $('#p-cash'); t && (t.focus(), t.select && t.select()); }, F9: () => $('#p-go') && $('#p-go').click() }[e.key];
  if (k) { e.preventDefault(); k(); }
});
