/* =====================================================================
   الصفحات: نقطة البيع، العملاء، الموردون، الورديات، المحتملون، التركيب،
   الأصناف، الرولات، الجرد، القيود، الحسابات، الأصول، الموازنات
   ===================================================================== */
/** نافذة تعديل عامة: fields = [{k,t,type,opts,req}] */
function editModal(title, fields, obj, { onSave, wide, pre = '', onOpen } = {}) {
  const inp = f => {
    const v = obj[f.k] ?? '';
    if (f.type === 'select') return `<select name="${f.k}">${(typeof f.opts === 'function' ? f.opts() : f.opts).map(o => Array.isArray(o) ? opt(o[0], o[1], v) : opt(o, o, v)).join('')}</select>`;
    if (f.type === 'textarea') return `<textarea name="${f.k}" rows="3">${esc(v)}</textarea>`;
    if (f.type === 'checkbox') return `<input type="checkbox" name="${f.k}" ${v ? 'checked' : ''}>`;
    if (f.type === 'multi') return `<select name="${f.k}" multiple size="4" data-multi="1">${(typeof f.opts === 'function' ? f.opts() : f.opts).map(o => `<option value="${esc(o[0])}" ${(v || []).includes(o[0]) ? 'selected' : ''}>${esc(o[1])}</option>`).join('')}</select>`;
    return `<input name="${f.k}" type="${f.type || 'text'}" ${f.type === 'number' ? 'step="0.01"' : ''} value="${esc(v)}" ${f.list ? `list="${f.list}"` : ''}>`;
  };
  return modal(title, pre + `<div class="form-grid">${fields.map(f => fld(f.t, inp(f), f.type === 'textarea' ? 'wide' : f.type === 'checkbox' ? 'chk' : '')).join('')}</div>`, {
    wide, actions: [{
      label: 'حفظ', cls: 'primary', onClick: async ov => {
        const out = {};
        for (const f of fields) {
          const el = $(`[name="${f.k}"]`, ov);
          let v = f.type === 'checkbox' ? el.checked : f.type === 'multi' ? Array.from(el.selectedOptions).map(o => o.value) : el.value;
          if (f.type === 'number') v = num(v);
          if (f.req && (v === '' || v == null)) throw new Error('الحقل مطلوب: ' + f.t);
          out[f.k] = v;
        }
        const snap = { ...obj };
        Object.assign(obj, out);
        if (onSave) { try { await onSave(obj); } catch (e) { for (const k of Object.keys(obj)) if (!(k in snap)) delete obj[k]; Object.assign(obj, snap); throw e; } }
        commit(); return obj;
      }
    }, { label: 'إلغاء', value: null }], onOpen
  });
}
function listPage({ title, mod, rows, cols, onNew, onRow, extra = '', newLabel = '+ جديد', exportName, search }) {
  guard(mod); setTitle(title);
  view().innerHTML = `<div class="toolbar">${onNew ? `<button class="btn primary" id="lp-new">${esc(newLabel)}</button>` : ''}<input type="search" id="lp-s" placeholder="بحث ذكي — من أول حرف، الكلمات بأي ترتيب"><button class="btn" id="lp-out">طباعة / تصدير</button>${extra}</div><div class="card" id="lp-t"></div>`;
  const draw = () => { const q = $('#lp-s').value.trim(); const txt = r => cols.filter(c => c.f !== 'html').map(c => c.v ? c.v(r) : r[c.k]).join(' '); const rs = !q ? rows : search ? search(q, rows) : smartFilter(rows, q, txt); $('#lp-s').dataset.n = rs.length; $('#lp-t').innerHTML = table(cols, rs, { onRow: !!onRow }); if (onRow) bindRows($('#lp-t'), rs, onRow); };
  $('#lp-s').oninput = debounce(draw, 150); draw();
  if (onNew) $('#lp-new').onclick = onNew;
  $('#lp-out').onclick = () => showOutput(title, paper(title, table(cols.filter(c => c.f !== 'html'), rows)), { fileName: exportName || title });
}

/* ---------- نقطة البيع السريعة ---------- */
route('pos', () => {
  guard('sales'); setTitle('نقطة البيع السريعة');
  const sh = myShift();
  if (me().role === 'cashier' && !sh) { view().innerHTML = `<div class="card"><h3>افتح وردية أولاً</h3><p>الكاشير يحتاج وردية مفتوحة قبل البيع.</p><a class="btn primary" href="#/shifts">ورديات الكاشير</a></div>`; return; }
  const W = newDoc('inv'); W.branch = sh ? sh.branch : W.branch;
  const draw = () => {
    applyPricing(W);
    const t = docTotals(W);
    view().innerHTML = `<div class="pos">
      <div class="card pos-left"><div class="row">${fld('الفرع', `<select id="p-b">${branchOptions(W.branch)}</select>`)}${fld('امسح الباركود أو ابحث', `<input id="p-q" list="dl-items" autocomplete="off" placeholder="باركود، رقم صنف، رقم رول أو الاسم">`)}<button class="btn sm" id="p-cam" title="مسح بالكاميرا">📷</button></div>${itemDatalist()}
        <div class="pos-items">${S.items.filter(i => i.active !== false).slice(0, 60).map(i => `<button class="pos-it" data-id="${i.id}"><b>${esc(i.name)}</b><small><bdi dir="ltr">${esc(i.code)}</bdi> · ${money(i.price)}/${esc(i.unit)}</small>${isStock(i) ? `<small class="muted">رصيد ${fmtQ(stockQty(i.id, W.branch))}</small>` : ''}</button>`).join('')}</div></div>
      <div class="card pos-right"><div class="row">${fld('العميل', `<select id="p-c">${custOptions(W.partner)}</select>`)}<button class="btn sm" id="p-nc">+</button></div>
        <div class="tbl-wrap"><table class="tbl"><thead><tr><th>الصنف</th><th>الرول</th><th>الكمية</th><th>السعر</th><th>خصم%</th><th>الإجمالي</th><th></th></tr></thead><tbody>
        ${W.lines.map((l, i) => { const it = item(l.itemId); return `<tr data-i="${i}"><td>${esc(it.name)}${l.clearId ? ' ' + badge('تصفية', 'warn') : ''}</td><td>${isRollItem(it) ? `<select class="p-roll">${opt('', '—', l.rollId)}${rollsOf(it.id, W.branch).map(r => opt(r.id, r.no + ' (' + fmtQ(r.rem) + ')', l.rollId)).join('')}</select>` : '—'}</td><td><input class="p-qty" type="number" step="0.01" value="${l.qty}"></td><td><input class="p-price" type="number" step="0.01" value="${l.price}"></td><td><input class="p-disc" type="number" step="0.1" value="${l.disc || ''}"></td><td class="n">${fmt(lineTotal(l))}</td><td><button class="btn sm danger p-del">×</button></td></tr>`; }).join('') || '<tr><td colspan="7" class="empty">اختر الأصناف</td></tr>'}</tbody></table></div>
        <div class="pos-total"><span>الإجمالي شامل الضريبة</span><b>${money(t.total)}</b><small>الضريبة ${money(t.vat)}</small></div>
        <div class="row">${fld('طريقة الدفع', `<select id="p-m">${payOptions(W.method)}</select>`)}${fld('المدفوع', `<input id="p-paid" type="number" step="0.01" value="${W.method === 'credit' ? 0 : (W.paidTouched ? W.paid : t.total)}">`)}</div>
        <button class="btn primary block big" id="p-go">إتمام البيع</button>${sh ? `<p class="small muted">الوردية ${esc(sh.no)}</p>` : ''}</div></div>`;
    $('#p-b').onchange = e => { W.branch = e.target.value; W.lines.forEach(l => l.rollId = ''); draw(); };
    $('#p-c').onchange = e => { W.partner = e.target.value; draw(); };
    $('#p-nc').onclick = async () => { const c = await customerModal(); if (c) { W.partner = c.id; draw(); } };
    $('#p-m').onchange = e => { W.method = e.target.value; W.paidTouched = false; draw(); };
    $('#p-paid').onchange = e => { W.paid = num(e.target.value); W.paidTouched = true; };
    const addItem = it => {
      if (!it) return;
      const ex = W.lines.find(l => l.itemId === it.id && !isRollItem(it)); if (ex) { ex.qty = num(ex.qty) + 1; return draw(); }
      const l = { itemId: it.id, qty: 1, price: it.price, disc: 0 };
      if (isRollItem(it)) { const s = suggestRoll(it.id, W.branch, 1, {}); if (s) l.rollId = s.roll.id; }
      W.lines.push(l); draw();
    };
    const used = () => { const u = {}; W.lines.forEach(x => { if (x.rollId) u[x.rollId] = (u[x.rollId] || 0) + num(x.qty); }); return u; };
    const meters = (it, rem) => modal('كم متر؟ — ' + it.name, `${rem != null ? `<p class="muted">المتبقي في الرول: <b>${fmtQ(rem)} م</b></p>` : ''}${fld('الأمتار', '<input id="mq" type="number" step="0.01" min="0.1" inputmode="decimal" style="font-size:26px">')}`, { actions: [{ label: 'إضافة', cls: 'primary', onClick: ov => { const q = r3(num($('#mq', ov).value)); if (!(q > 0)) throw new Error('أدخل الأمتار'); if (rem != null && q > rem + 0.0001) throw new Error('الرول ما يكفي'); return q; } }, { label: 'إلغاء', value: null }], onOpen: ov => { const i = $('#mq', ov); i.onkeydown = e => { if (e.key === 'Enter') $('.modal-f .primary', ov).click(); }; } });
    /** المسح: رول ← يختاره ويطلب الأمتار، قطعة مقصوصة ← الطول من الباركود، صنف بالمتر ← يطلب الأمتار ويقترح الرول، قطعة/كرتون ← +1 */
    const addScan = async raw => {
      raw = String(raw || '').trim(); if (!raw) return;
      let p = parseScan(raw); if (!p) { const it = S.items.find(x => x.name.includes(raw)); p = it ? { kind: 'item', item: it } : null; }
      if (!p || p.kind === 'loc') return toast('الكود غير معروف: ' + raw, 'err');
      const it = p.item, u = used();
      if (p.kind === 'piece') { const pr = rollsOf(it.id, W.branch).find(r => r.piece && Math.abs(r.rem - (u[r.id] || 0) - p.qty) < 0.001); const s = pr ? { roll: pr } : suggestRoll(it.id, W.branch, p.qty, u); W.lines.push({ itemId: it.id, qty: p.qty, price: it.price, disc: 0, rollId: s ? s.roll.id : '' }); return draw(); }
      if (p.kind === 'roll') {
        if (p.roll.branch !== W.branch) return toast('الرول في فرع آخر: ' + branchName(p.roll.branch), 'err');
        const rem = r3(rollRemaining(p.roll.id) - (u[p.roll.id] || 0)); if (rem <= 0) return toast('الرول مستخدم بالكامل في هذه الفاتورة', 'err');
        const q = p.roll.piece ? rem : await meters(it, rem); if (!q) return;
        W.lines.push({ itemId: it.id, qty: q, price: it.price, disc: 0, rollId: p.roll.id }); return draw();
      }
      if (isRollItem(it)) { const q = await meters(it); if (!q) return; const s = suggestRoll(it.id, W.branch, q, u); W.lines.push({ itemId: it.id, qty: q, price: it.price, disc: 0, rollId: s ? s.roll.id : '' }); if (s && s.warn) toast('سيبقى من الرول ' + fmtQ(s.leftover) + ' م (أقل من ' + S.settings.minCut + ' م)', 'warn'); if (!s) toast('لا يوجد رول واحد يكفي — اختر الرول يدوياً', 'err'); return draw(); }
      addItem(it);
    };
    $$('.pos-it').forEach(b => b.onclick = () => addScan(item(b.dataset.id).code));
    $('#p-q').onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); const v = e.target.value; e.target.value = ''; addScan(v); } };
    $('#p-q').onchange = e => { const v = e.target.value; if (v) { e.target.value = ''; addScan(v); } };
    $('#p-cam').onclick = async () => { const c = await scanCamera(); if (c) addScan(c); };
    setTimeout(() => { const q = $('#p-q'); if (q && !$('.modal-ov') && !$('.viewer') && matchMedia('(min-width:900px)').matches) q.focus(); }, 30);
    $$('.pos-right tr[data-i]').forEach(tr => {
      const l = W.lines[+tr.dataset.i];
      $('.p-qty', tr).onchange = e => { l.qty = num(e.target.value); const it = item(l.itemId); if (isRollItem(it)) { const u = {}; W.lines.forEach(x => { if (x !== l && x.rollId) u[x.rollId] = (u[x.rollId] || 0) + num(x.qty); }); const s = suggestRoll(it.id, W.branch, l.qty, u); l.rollId = s ? s.roll.id : ''; } draw(); };
      $('.p-price', tr).onchange = e => { l.price = num(e.target.value); draw(); };
      $('.p-disc', tr).onchange = e => { l.disc = num(e.target.value); draw(); };
      const r = $('.p-roll', tr); if (r) r.onchange = e => { l.rollId = e.target.value; draw(); };
      $('.p-del', tr).onclick = () => { W.lines.splice(+tr.dataset.i, 1); draw(); };
    });
    $('#p-go').onclick = async () => {
      try {
        if (!W.lines.length) throw new Error('السلة فاضية');
        W.paid = num($('#p-paid').value);
        applyPricing(W); if (!(await pricingGuard(W))) return;
        const v = validateStockOut(W, W.branch); if (v.errs.length) throw new Error(v.errs.join('\n'));
        if (v.warns.length && !(await confirmBox(v.warns.join('\n') + '\nمتابعة؟'))) return;
        if (sh) W.shiftId = sh.id;
        S.docs.push(W);
        try { postDoc(W); } catch (e) { S.docs = S.docs.filter(x => x !== W); throw e; }
        commit(); toast('تم البيع: ' + W.no); openDocOutput(W);
        setTimeout(() => route && ROUTES.pos(), 0);
      } catch (e) { toast(e.message, 'err'); }
    };
  };
  draw();
});

/* ---------- العملاء والموردون ---------- */
route('customers', () => listPage({
  title: 'العملاء', mod: 'sales', rows: S.customers,
  cols: [{ k: 'no', t: 'الرقم' }, { k: 'name', t: 'الاسم' }, { k: 'phone', t: 'الجوال' }, { k: 'vatNo', t: 'الرقم الضريبي' }, { k: 'terms', t: 'شروط الدفع (يوم)', f: 'num' }, { k: 'limit', t: 'حد الائتمان', f: 'money' }, { k: 'bal', t: 'الرصيد', f: 'money', v: c => custBalance(c.id) }],
  onNew: async () => { if (await customerModal()) ROUTES.customers(); },
  onRow: c => customerCard(c)
}));
function customerCard(c) {
  const invs = docsOf('inv', d => d.partner === c.id && live(d));
  modal(c.name, `${kpis([{ t: 'الرصيد', v: money(custBalance(c.id)) }, { t: 'حد الائتمان', v: money(c.limit) }, { t: 'عدد الفواتير', v: invs.length }, { t: 'إجمالي المبيعات', v: money(sum(invs, d => docTotals(d).total)) }])}
    ${table([{ k: 'no', t: 'الفاتورة' }, { k: 'date', t: 'التاريخ' }, { k: 't', t: 'الإجمالي', f: 'money', v: d => docTotals(d).total }, { k: 'due', t: 'المتبقي', f: 'money', v: invDue }], invs)}`, {
    wide: true, actions: [{ label: 'تعديل', onClick: async () => { await customerModal(c); ROUTES.customers(); } }, { label: 'كشف حساب', onClick: () => { go('#/reports?r=acc-cust-stmt&customer=' + c.id); } }, { label: 'عرض سعر', onClick: () => go('#/doc/quote/new?customer=' + c.id) }, { label: 'سند قبض', onClick: () => go('#/doc/rv/new?customer=' + c.id) }, { label: 'إغلاق', value: null }]
  });
}
route('suppliers', () => listPage({
  title: 'الموردون', mod: 'purchases', rows: S.suppliers,
  cols: [{ k: 'no', t: 'الرقم' }, { k: 'name', t: 'الاسم' }, { k: 'phone', t: 'الجوال' }, { k: 'vatNo', t: 'الرقم الضريبي' }, { k: 'country', t: 'الدولة' }, { k: 'terms', t: 'شروط الدفع', f: 'num' }, { k: 'bal', t: 'الرصيد المستحق', f: 'money', v: s => suppBalance(s.id) }],
  onNew: () => supplierModal(),
  onRow: s => supplierModal(s)
}));
async function supplierModal(s) {
  const isNew = !s; s = s || { id: uid(), terms: 30 };
  const r = await editModal(isNew ? 'مورد جديد' : s.name, [{ k: 'name', t: 'الاسم', req: 1 }, { k: 'phone', t: 'الجوال' }, { k: 'vatNo', t: 'الرقم الضريبي' }, { k: 'country', t: 'الدولة' }, { k: 'terms', t: 'شروط الدفع (يوم)', type: 'number' }, { k: 'contact', t: 'المسؤول' }], s, { onSave: o => { if (isNew) { o.no = nextNo('S', 4); S.suppliers.push(o); } logAct(isNew ? 'إضافة مورد' : 'تعديل مورد', o.name); } });
  if (r) ROUTES.suppliers();
}

/* ---------- ورديات الكاشير ---------- */
route('shifts', () => {
  guard('sales'); setTitle('ورديات الكاشير');
  const sh = myShift();
  const rows = S.shifts.slice().sort(by(s => s.openAt, true));
  view().innerHTML = `<div class="toolbar">${sh ? `<button class="btn primary" id="sh-close">إغلاق ومطابقة الوردية ${esc(sh.no)}</button>` : `<button class="btn primary" id="sh-open">فتح وردية</button>`}</div>
    ${sh ? kpis([{ t: 'نقد متوقع في الدرج', v: money(shiftCash(sh).expected) }, { t: 'رصيد افتتاحي', v: money(sh.float) }, { t: 'مقبوضات نقدية', v: money(shiftCash(sh).cashIn) }]) : ''}
    <div class="card">${table([{ k: 'no', t: 'الوردية' }, { k: 'b', t: 'الفرع', v: s => branchName(s.branch) }, { k: 'c', t: 'الكاشير', v: s => userName(s.cashierId) }, { k: 'o', t: 'الفتح', v: s => s.openAt.slice(0, 16).replace('T', ' ') }, { k: 'cl', t: 'الإغلاق', v: s => (s.closeAt || '').slice(0, 16).replace('T', ' ') }, { k: 'expected', t: 'المتوقع', f: 'money' }, { k: 'counted', t: 'الفعلي', f: 'money' }, { k: 'diff', t: 'الفرق', f: 'money' }, { k: 'st', t: 'الحالة', f: 'html', v: s => s.status === 'open' ? badge('مفتوحة', 'warn') : badge('مغلقة', 'ok') }], rows)}</div>`;
  if (sh) $('#sh-close').onclick = async () => { const v = await promptBox('إغلاق الوردية', 'النقد الفعلي المعدود في الدرج', '', 'number'); if (v == null) return; closeShift(sh, num(v)); commit(); toast('أُغلقت الوردية — الفرق ' + money(sh.diff)); ROUTES.shifts(); };
  else $('#sh-open').onclick = async () => {
    const r = await modal('فتح وردية', fld('الفرع', `<select id="so-b">${branchOptions(defaultBranch())}</select>`) + fld('الرصيد الافتتاحي (فكة)', '<input id="so-f" type="number" value="0">'), { actions: [{ label: 'فتح', cls: 'primary', onClick: ov => ({ b: $('#so-b', ov).value, f: num($('#so-f', ov).value) }) }, { label: 'إلغاء', value: null }] });
    if (r) { openShift(r.b, r.f); commit(); ROUTES.shifts(); }
  };
});

/* ---------- العملاء المحتملون ---------- */
const LEAD_SOURCES = ['سناب شات', 'تيك توك', 'انستقرام', 'واتساب', 'زيارة المعرض', 'اتصال', 'إحالة', 'جوجل'];
const LEAD_STAGES = ['جديد', 'تم التواصل', 'قياس / زيارة موقع', 'عرض سعر', 'تفاوض', 'مكسوب', 'خاسر'];
const LOST_REASONS = ['السعر', 'اشترى من منافس', 'لم يرد', 'أجّل الشراء', 'المنتج غير متوفر', 'أخرى'];
route('leads', () => {
  guard('leads'); setTitle('العملاء المحتملون');
  const stage = CUR.q.get('stage') || '';
  const rows = S.leads.filter(l => !stage || l.stage === stage).sort(by(l => l.date, true));
  view().innerHTML = `<div class="toolbar"><button class="btn primary" id="ld-new">+ عميل محتمل</button><select id="ld-st">${opt('', 'كل المراحل', stage)}${LEAD_STAGES.map(s => opt(s, s, stage)).join('')}</select></div>
    <div class="kanban">${LEAD_STAGES.map(s => `<div class="kcol"><h4>${esc(s)} <small>${S.leads.filter(l => l.stage === s).length}</small></h4>${S.leads.filter(l => l.stage === s).slice(0, 30).map(l => `<button class="kcard" data-id="${l.id}"><b>${esc(l.name)}</b><small>${esc(l.source)} · ${money(l.value || 0)}</small>${l.nextDate && l.nextDate <= today() && !['مكسوب', 'خاسر'].includes(l.stage) ? '<small class="bad">متابعة مستحقة</small>' : ''}</button>`).join('')}</div>`).join('')}</div>
    <div class="card">${table([{ k: 'no', t: 'الرقم' }, { k: 'name', t: 'الاسم' }, { k: 'phone', t: 'الجوال' }, { k: 'source', t: 'المصدر' }, { k: 'stage', t: 'المرحلة' }, { k: 'o', t: 'المسؤول', v: l => userName(l.ownerId) }, { k: 'value', t: 'القيمة المتوقعة', f: 'money' }, { k: 'nextDate', t: 'المتابعة القادمة' }], rows, { onRow: 1 })}</div>`;
  bindRows(view(), rows, leadModal);
  $$('.kcard').forEach(b => b.onclick = () => leadModal(S.leads.find(l => l.id === b.dataset.id)));
  $('#ld-new').onclick = () => leadModal();
  $('#ld-st').onchange = e => go('#/leads?stage=' + e.target.value);
});
async function leadModal(l) {
  const isNew = !l; l = l || { id: uid(), date: today(), stage: 'جديد', source: LEAD_SOURCES[0], ownerId: SESSION.userId, followups: [] };
  const fu = (l.followups || []).map(f => `<li><b>${esc(f.date)}</b> — ${esc(f.note)} <small>(${esc(f.by || '')})</small></li>`).join('');
  const r = await modal(isNew ? 'عميل محتمل جديد' : l.name, `<div class="form-grid">
    ${fld('الاسم', `<input name="name" value="${esc(l.name || '')}">`)}${fld('الجوال', `<input name="phone" value="${esc(l.phone || '')}">`)}
    ${fld('المصدر', `<select name="source">${LEAD_SOURCES.map(s => opt(s, s, l.source)).join('')}</select>`)}${fld('المرحلة', `<select name="stage">${LEAD_STAGES.map(s => opt(s, s, l.stage)).join('')}</select>`)}
    ${fld('سبب الخسارة', `<select name="lostReason">${opt('', '—', l.lostReason)}${LOST_REASONS.map(s => opt(s, s, l.lostReason)).join('')}</select>`)}${fld('المسؤول', `<select name="ownerId">${userOptions(l.ownerId)}</select>`)}
    ${fld('القيمة المتوقعة', `<input type="number" name="value" value="${esc(l.value || '')}">`)}${fld('الفرع', `<select name="branch">${branchOptions(l.branch || defaultBranch())}</select>`)}
    ${fld('الاهتمام', `<input name="interest" value="${esc(l.interest || '')}">`, 'wide')}
    ${fld('ملاحظة متابعة جديدة', '<input name="fuNote">', 'wide')}${fld('موعد المتابعة القادمة', `<input type="date" name="nextDate" value="${esc(l.nextDate || '')}">`)}</div>
    ${fu ? `<h4>سجل المتابعات</h4><ul class="timeline">${fu}</ul>` : ''}`, {
    wide: true, actions: [
      { label: 'حفظ', cls: 'primary', onClick: ov => saveLead(ov, l, isNew) },
      ...(l.phone ? [{ label: 'واتساب', cls: 'wa', onClick: () => { window.open(waLink(l.phone, 'السلام عليكم ' + (l.name || '') + '، معك ' + S.settings.company), '_blank', 'noopener'); return false; } }] : []),
      ...(!isNew ? [{ label: 'تحويل لعميل + عرض سعر', onClick: ov => { saveLead(ov, l, false); let c = l.customerId && cust(l.customerId); if (!c) { c = { id: uid(), no: nextNo('C', 4), name: l.name, phone: l.phone, terms: 0, limit: 0, active: true, createdAt: today(), source: l.source }; S.customers.push(c); l.customerId = c.id; } l.stage = l.stage === 'مكسوب' ? l.stage : 'عرض سعر'; logAct('تحويل عميل محتمل', l.name); commit(); go('#/doc/quote/new?customer=' + c.id); } }] : []),
      { label: 'إغلاق', value: null }]
  });
  if (r) ROUTES.leads();
}
function saveLead(ov, l, isNew) {
  const f = readForm(ov); if (!f.name.trim()) throw new Error('الاسم مطلوب');
  if (f.stage === 'خاسر' && !f.lostReason) throw new Error('اختر سبب الخسارة');
  if (f.fuNote) (l.followups = l.followups || []).push({ date: today(), note: f.fuNote, by: me().name });
  delete f.fuNote; Object.assign(l, f, { value: num(f.value) });
  if (f.stage === 'مكسوب' && !l.wonAt) l.wonAt = today();
  if (isNew) { l.no = nextNo('LD', 4); S.leads.push(l); }
  logAct(isNew ? 'إضافة عميل محتمل' : 'تحديث عميل محتمل', l.name + ' — ' + l.stage); commit(); return l;
}

/* ---------- جدولة التركيب ---------- */
const INSTALL_ST = ['مجدول', 'جاري', 'منجز', 'مؤجل', 'ملغي'];
const PERIODS = ['صباحي', 'ظهر', 'مسائي', 'طوال اليوم'];
route('installs', () => {
  guard('installs'); setTitle('جدولة التركيب');
  const rows = S.installs.slice().sort(by(i => i.date, true));
  listPage({
    title: 'جدولة التركيب', mod: 'installs', rows,
    cols: [{ k: 'no', t: 'الرقم' }, { k: 'date', t: 'التاريخ' }, { k: 'period', t: 'الفترة' }, { k: 'c', t: 'العميل', v: i => (cust(i.customerId) || {}).name || '' }, { k: 'tech', t: 'الفنيون', v: i => (i.techs || []).map(t => (emp(t) || {}).name).join('، ') }, { k: 'address', t: 'العنوان' }, { k: 'ref', t: 'المرجع', v: i => (doc(i.refId) || {}).no || (S.projects.find(p => p.id === i.projectId) || {}).name || '' }, { k: 'meters', t: 'الأمتار المركبة', f: 'num' }, { k: 'status', t: 'الحالة' }],
    onNew: () => installModal(), onRow: i => installModal(i)
  });
  if (CUR.q.get('new')) installModal(null, CUR.q.get('ref'));
});
async function installModal(i, refId) {
  const isNew = !i; const ref = refId && doc(refId);
  i = i || { id: uid(), date: addDays(today(), 1), period: 'صباحي', status: 'مجدول', techs: [], refId: refId || '', customerId: ref ? ref.partner : '', branch: ref ? ref.branch : defaultBranch(), meters: ref ? sum(ref.lines.filter(l => (item(l.itemId) || {}).unit !== 'خدمة'), l => num(l.qty)) : 0, address: ref ? ((cust(ref.partner) || {}).address || '') : '' };
  const techs = S.employees.filter(e => /فني|تركيب/.test(e.job || '')).concat(S.employees.filter(e => !/فني|تركيب/.test(e.job || '')));
  const r = await editModal(isNew ? 'موعد تركيب جديد' : 'موعد التركيب ' + i.no, [
    { k: 'date', t: 'التاريخ', type: 'date', req: 1 }, { k: 'period', t: 'الفترة', type: 'select', opts: PERIODS },
    { k: 'techs', t: 'الفنيون', type: 'multi', opts: () => techs.map(e => [e.id, e.name + (e.job ? ' — ' + e.job : '')]) },
    { k: 'customerId', t: 'العميل', type: 'select', opts: () => [['', '—']].concat(S.customers.map(c => [c.id, c.name])) },
    { k: 'branch', t: 'الفرع', type: 'select', opts: () => S.branches.map(b => [b.id, b.name]) },
    { k: 'refId', t: 'مرتبط بفاتورة / أمر بيع', type: 'select', opts: () => [['', '—']].concat(S.docs.filter(d => ['inv', 'so'].includes(d.type) && live(d)).slice(-200).reverse().map(d => [d.id, d.no + ' — ' + partnerName(d)])) },
    { k: 'projectId', t: 'المشروع', type: 'select', opts: () => [['', '—']].concat(S.projects.map(p => [p.id, p.name])) },
    { k: 'address', t: 'العنوان', type: 'textarea' }, { k: 'meters', t: 'الأمتار المركبة', type: 'number' },
    { k: 'status', t: 'الحالة', type: 'select', opts: INSTALL_ST }, { k: 'notes', t: 'ملاحظات', type: 'textarea' }
  ], i, { wide: true, onSave: o => { if (isNew) { o.no = nextNo('IN', 4); S.installs.push(o); } if (o.status === 'منجز' && !o.doneAt) o.doneAt = today(); logAct(isNew ? 'جدولة تركيب' : 'تحديث تركيب', o.no + ' — ' + o.status); } });
  if (r) {
    if (await confirmBox('تم الحفظ. تبي تفتح "محضر تركيب" معبّى ببيانات الموعد؟', 'محضر تركيب')) return openInstallForm(r);
    ROUTES.installs();
  }
}

/* ---------- الأصناف والرولات ---------- */
route('items', () => {
  const cost = canCost(), stock = stockMap();
  listPage({
    title: 'الأصناف', mod: 'inventory', rows: S.items, search: (q, rows) => searchItems(q, { list: rows }),
    cols: [{ k: 'code', t: 'الرقم الكامل' }, { k: 'name', t: 'الاسم' }, { k: 'dept', t: 'المجموعة' }, { k: 'pg', t: 'رقم الصنف', v: i => prodOf(i) || (isMiscItem(i) ? 'متنوع' : '') }, { k: 'color', t: 'اللون' }, { k: 'origin', t: 'المنشأ' }, { k: 's', t: 'المورد', v: i => (supp(i.supplierId) || {}).name || '' }, { k: 'width', t: 'العرض', f: 'num' }, { k: 'size', t: 'المقاس', v: i => szT(i.size) }, { k: 'unit', t: 'الوحدة' }, { k: 'price', t: 'سعر البيع', f: 'money' }, ...(cost ? [{ k: 'cost', t: 'التكلفة', f: 'money' }] : []), { k: 'q', t: 'الرصيد', f: 'num', v: i => stock[i.id] || 0 }, { k: 'minQty', t: 'الحد الأدنى', f: 'num' }, { k: 'w', t: 'بالموقع', v: i => i.web ? '✔' : '' }, { k: 'bc', t: 'الباركود', v: i => itemBarcode(i) }, { k: 'pc', t: 'البطاقة', f: 'html', v: i => i.priceChangedAt && (!i.labelPrintedAt || i.labelPrintedAt < i.priceChangedAt) ? badge('تحتاج طباعة', 'warn') : '' }],
    onNew: () => itemModal(), onRow: i => itemModal(i),
    extra: `<a class="btn" href="#/products">🔢 أرقام الأصناف</a><a class="btn" href="#/missing">⚠ أصناف ناقصة</a><button class="btn" id="exp-web">تصدير أصناف الموقع</button><button class="btn" id="it-price">🏷 بطاقات السعر</button><button class="btn" id="it-lbl">ملصقات الباركود</button><button class="btn" id="it-disp">بطاقات العرض (QR)</button>`
  });
  $('#exp-web').onclick = exportWebProducts;
  const its = () => S.items.filter(i => i.active !== false && i.unit !== 'خدمة').map(it => ({ item: it, qty: 1 }));
  $('#it-price').onclick = () => openLabels('price', its());
  $('#it-lbl').onclick = () => openLabels('item', its());
  $('#it-disp').onclick = () => openLabels('display', its().filter(x => x.item.web));
});
async function itemModal(it) {
  const isNew = !it; it = it || { id: uid(), unit: 'م طولي', dept: DEPTS[0], width: 4, web: true, active: true, cost: 0 };
  const before = { price: it.price, oldPrice: it.oldPrice, ownPrice: !!it.ownPrice };
  const hasMvI = !isNew && S.moves.some(m => m.itemId === it.id); let codeCheck = null;
  const r = await editModal(isNew ? 'صنف جديد' : it.name, [
    { k: 'code', t: 'الرقم الكامل (المجموعة-رقم الصنف-اللون/المقاس)', req: 1 }, { k: 'name', t: 'الاسم', req: 1 }, { k: 'dept', t: 'المجموعة', type: 'select', opts: DEPTS },
    { k: 'color', t: 'اللون' }, { k: 'origin', t: 'المنشأ' }, { k: 'supplierId', t: 'المورد', type: 'select', opts: () => [['', '—']].concat(S.suppliers.map(s => [s.id, s.name])) },
    { k: 'width', t: 'العرض (م)', type: 'number' }, { k: 'size', t: 'المقاس (للزل والسجاد مثل 200×300)' }, { k: 'unit', t: 'الوحدة', type: 'select', opts: UNITS }, { k: 'price', t: 'سعر البيع (شامل الضريبة) — فاضي = سعر رقم الصنف', type: 'number' }, { k: 'ownPrice', t: 'سعر خاص (ما يتبع السعر الموحد لرقم الصنف)', type: 'checkbox' },
    { k: 'oldPrice', t: 'السعر قبل العرض (اختياري)', type: 'number' }, { k: 'barcode', t: 'باركود المصنع (اختياري)' }, { k: 'minQty', t: 'الحد الأدنى', type: 'number' }, { k: 'maxQty', t: 'الحد الأعلى (لإعادة الطلب)', type: 'number' }, ...(canCost() ? [{ k: 'targetMargin', t: 'الهامش المستهدف % (اختياري)', type: 'number' }] : []), { k: 'noRolls', t: 'بدون تتبع رولات', type: 'checkbox' }, { k: 'web', t: 'يظهر في الموقع', type: 'checkbox' }, { k: 'desc', t: 'وصف للموقع', type: 'textarea' }
  ], it, { wide: true, pre: codeBuilderHtml(it, isNew), onOpen: ov => { codeCheck = bindCodeBuilder(ov, { isNew, hasMv: hasMvI }); }, onSave: async o => { o.code = String(o.code).trim(); if (S.items.some(x => x.id !== o.id && String(x.code) === String(o.code))) throw new Error('رقم الصنف مكرر'); if (codeCheck) await codeCheck(o); { const hasMv = !isNew && S.moves.some(m => m.itemId === o.id); const u0 = o.unit; const ic = applyItemCode(o); if (hasMv && o.unit !== u0) o.unit = u0; if (ic.notes.length) toast('من رقم الصنف: ' + ic.notes.join(' · '), 'warn'); } if (o.barcode && S.items.some(x => x.id !== o.id && (x.barcode === o.barcode || itemEan(x) === o.barcode))) throw new Error('الباركود مستخدم لصنف آخر'); prodPriceOnSave(o, before, isNew); if (isNew && !o.createdAt) o.createdAt = new Date().toISOString(); if (isNew || num(before.price) !== num(o.price) || num(before.oldPrice) !== num(o.oldPrice)) { o.priceChangedAt = new Date().toISOString(); o.priceCost = num(o.cost); } if (!isNew && num(before.price) !== num(o.price)) priceHistAdd(o, before.price, o.price, 'تعديل يدوي من بطاقة الصنف'); if (isNew) S.items.push(o); logAct(isNew ? 'إضافة صنف' : 'تعديل صنف', o.code + ' ' + o.name); } });
  if (r) ROUTES.items();
}
function exportWebProducts() {
  const lines = S.items.filter(i => i.web && i.active !== false).map(i => `  { id: '${String(i.code).replace(/'/g, '')}', section: '${sectionKey(i.dept)}', name: '${i.name.replace(/'/g, '’')}', price: ${num(i.price) || 0}, unit: '${i.unit}', img: 'img/${sectionKey(i.dept)}.jpg', desc: '${(i.desc || i.color || '').replace(/'/g, '’').replace(/\n/g, ' ')}' },`);
  const txt = '/* صُدّر من النظام بتاريخ ' + today() + ' — الصقه مكان PRODUCTS في الموقع */\nconst PRODUCTS = [\n' + lines.join('\n') + '\n];\n';
  downloadFile('products-' + today() + '.js', txt, 'text/javascript');
  logAct('تصدير أصناف الموقع', lines.length + ' صنف');
}
function sectionKey(dept) { return { 'موكيت سادة': 'plain', 'موكيت سجاد': 'patterned', 'قطع سجاد': 'rugs', 'فينيل (مشمع)': 'vinyl', 'الإنجيلة الصناعية': 'grass', 'بلاطات الموكيت': 'tiles', 'سجاد المساجد': 'mosque', 'مصليات': 'mosque', 'المشاريع': 'projects', 'لباد وبراويز': 'underlay', 'خدمات التركيب': 'projects' }[dept] || 'plain'; }
route('rolls', () => {
  const br = CUR.q.get('b') || '', st = CUR.q.get('st') || '';
  const rows = S.rolls.map(r => { const rem = rollRemaining(r.id); return { ...r, rem, st: rollStatus(r, rem) }; }).filter(r => r.rem > 0.0001 && (!br || r.branch === br) && (!st || r.st === st)).sort(by(r => r.rem));
  listPage({
    title: 'الرولات', mod: 'inventory', rows,
    cols: [{ k: 'no', t: 'رقم الرول' }, { k: 'c', t: 'الصنف', v: r => (item(r.itemId) || {}).code + ' ' + (item(r.itemId) || {}).name }, { k: 'b', t: 'الفرع', v: r => r.branch === 'transit' ? 'في الطريق' : branchName(r.branch) }, { k: 'lot', t: 'التشغيلة' }, { k: 'loc', t: 'الموقع' }, { k: 'origLen', t: 'الأصلي', f: 'num' }, { k: 'rem', t: 'المتبقي', f: 'num' }, { k: 'age', t: 'العمر (يوم)', f: 'num', v: r => daysBetween(r.at, today()) }, { k: 'st', t: 'الحالة', f: 'html', v: r => badge(r.st, ROLL_ST_CLS[r.st]) + (resActive(r) ? ' <small>' + esc(partyName(r.res.partner)) + '</small>' : '') }],
    onRow: r => rollModal(roll(r.id)),
    extra: `<select id="rl-b">${branchOptions(br, true)}</select><select id="rl-st">${[['', 'كل الحالات'], ...['كامل', 'مفتوح', 'بواقي', 'محجوز', 'تالف'].map(x => [x, x])].map(([v, t]) => opt(v, t, st)).join('')}</select><button class="btn" id="rl-lbl">🏷 ملصقات الرولات المعروضة</button><button class="btn" id="rl-scan">📷 مسح رول</button>${myBranches().some(b => hasBins(b.id)) ? '<button class="btn" id="rl-pa">📍 تخزين في المواقع</button>' : ''}`
  });
  const nav = () => go('#/rolls?' + new URLSearchParams(Object.entries({ b: $('#rl-b').value, st: $('#rl-st').value }).filter(x => x[1])));
  $('#rl-b').onchange = nav; $('#rl-st').onchange = nav;
  $('#rl-lbl').onclick = () => openLabels('roll', rows.map(r => ({ item: item(r.itemId), roll: roll(r.id), qty: 1 })));
  $('#rl-scan').onclick = async () => { const c = await scanCamera('امسح ملصق الرول'); const p = c && parseScan(c); if (p && p.roll) rollModal(p.roll); else if (c) toast('ليس رقم رول: ' + c, 'err'); };
  const pa = $('#rl-pa'); if (pa) pa.onclick = async () => { const b = br && hasBins(br) ? br : binBranches().find(x => myBranches().some(m => m.id === x)); await putawayModal(b); ROUTES.rolls(); };
});
function rollModal(r) {
  const it = item(r.itemId), rem = rollRemaining(r.id), stt = rollStatus(r, rem), bins = hasBins(r.branch), mgr = isManager(me()) || ['storekeeper'].includes((me() || {}).role);
  modal('الرول ' + r.no, `${kpis([{ t: 'الصنف', v: it.name }, { t: 'الأصلي', v: fmtQ(r.origLen) + ' م' }, { t: 'المتبقي', v: fmtQ(rem) + ' م' }, { t: 'الفرع', v: branchName(r.branch) }, { t: 'الحالة', v: stt, cls: ROLL_ST_CLS[stt] }])}
    ${resActive(r) ? `<div class="alert info">🔒 محجوز لـ <b>${esc(partyName(r.res.partner))}</b> حتى ${esc(r.res.until)}${r.res.soNo ? ' — ' + esc(r.res.soNo) : ''} (بواسطة ${esc(r.res.by || '')})</div>` : r.res ? `<div class="alert warn">انتهى حجز ${esc(partyName(r.res.partner))} في ${esc(r.res.until)}</div>` : ''}
    <div class="form-grid">${fld('التشغيلة (الصبغة)', `<input id="rm-lot" value="${esc(r.lot || '')}">`)}${fld(bins ? 'الموقع (منطقة-صف-رف)' : 'الموقع (للمستودع الرئيسي فقط)', `<input id="rm-loc" dir="ltr" value="${esc(r.loc || '')}" ${bins ? '' : 'disabled'} placeholder="A-03-2">`)}${r.piece ? '' : fld('قص قطعة بطول (م)', '<input id="rm-cut" type="number" step="0.01" min="0.1">')}
      ${fld('حجز لعميل', `<select id="rm-cu">${opt('', '— بدون —', resActive(r) ? r.res.partner : '')}${custOptions(resActive(r) ? r.res.partner : '')}</select>`)}${fld('الحجز حتى', `<input id="rm-un" type="date" value="${esc(resActive(r) ? r.res.until : addDays(today(), 7))}">`)}
      ${mgr ? fld('تالف (يمنع البيع والتحويل)', `<input type="checkbox" id="rm-dmg" ${r.damaged ? 'checked' : ''}>`, 'chk') : ''}</div>
    <h4>الحركات</h4>${table([{ k: 'date', t: 'التاريخ' }, { k: 'refNo', t: 'المستند' }, { k: 'qty', t: 'الكمية', f: 'num' }, { k: 'note', t: 'ملاحظة' }], S.moves.filter(m => m.rollId === r.id))}
    ${(r.locLog || []).length ? `<h4>سجل المواقع</h4>${table([{ k: 'at', t: 'الوقت', v: x => x.at.slice(0, 16).replace('T', ' ') }, { k: 'from', t: 'من' }, { k: 'to', t: 'إلى' }, { k: 'by', t: 'بواسطة' }], r.locLog.slice().reverse())}` : ''}`, {
    wide: true, actions: [
      { label: 'حفظ', cls: 'primary', onClick: ov => {
        r.lot = $('#rm-lot', ov).value.trim(); if (bins) setRollLoc(r, $('#rm-loc', ov).value);
        const cu = $('#rm-cu', ov).value; if (cu && (!resActive(r) || r.res.partner !== cu || r.res.until !== $('#rm-un', ov).value)) reserveRoll(r, { partner: cu, until: $('#rm-un', ov).value }); else if (!cu && r.res) releaseRoll(r, 'يدوي');
        const dm = $('#rm-dmg', ov); if (dm && !!r.damaged !== dm.checked) { r.damaged = dm.checked; logAct(dm.checked ? 'تعليم رول تالف' : 'إلغاء تعليم تالف', r.no); }
        logAct('تعديل بيانات رول', r.no); commit(); toast('تم الحفظ'); return true; } },
      { label: '🏷 طباعة ملصق الرول', onClick: () => openLabels(r.piece ? 'piece' : 'roll', [{ item: it, roll: r, piece: r.piece ? r.origLen : 0, qty: 1 }]) },
      ...(r.piece ? [] : [{ label: '✂ قص وطباعة ملصق القطعة', onClick: ov => { const pr = cutPiece(r.id, $('#rm-cut', ov).value); toast('القطعة ' + pr.no + ' جاهزة'); openLabels('piece', [{ item: it, roll: pr, piece: pr.origLen, qty: 1 }]); } }]),
      { label: '🔎 تتبّع', onClick: () => { go('#/reports?r=i-roll-trace&text=' + encodeURIComponent(r.no)); return true; } },
      { label: 'إغلاق', value: null }]
  });
}
/* الجرد الفعلي: إدخال الكمية المعدودة ← تسوية تلقائية */
route('stocktake', () => {
  guard('inventory'); setTitle('جرد فعلي');
  const b = CUR.q.get('b') || defaultBranch();
  const its = S.items.filter(i => isStock(i));
  view().innerHTML = `<div class="toolbar">${fld('الفرع', `<select id="st-b">${branchOptions(b)}</select>`)}${fld('السبب', `<select id="st-r">${ADJ_REASONS.map(r => opt(r, r)).join('')}</select>`)}<button class="btn primary" id="st-go">ترحيل الفروقات كتسوية</button></div>
    <p class="muted small">للأصناف بالرولات: أدخل المعدود لكل رول. الفرق = المعدود − رصيد الدفتر.</p>
    <div class="card"><div class="tbl-wrap"><table class="tbl"><thead><tr><th>الصنف</th><th>الرول</th><th>رصيد الدفتر</th><th>المعدود فعلياً</th></tr></thead><tbody>
    ${its.flatMap(i => isRollItem(i) ? rollsOf(i.id, b).map(r => `<tr><td>${esc(i.code + ' ' + i.name)}</td><td>${esc(r.no)}</td><td class="n">${fmtQ(r.rem)}</td><td><input class="st-q" type="number" step="0.01" data-item="${i.id}" data-roll="${r.id}" data-book="${r.rem}" placeholder="${r.rem}"></td></tr>`) : [`<tr><td>${esc(i.code + ' ' + i.name)}</td><td>—</td><td class="n">${fmtQ(stockQty(i.id, b))}</td><td><input class="st-q" type="number" step="0.01" data-item="${i.id}" data-book="${stockQty(i.id, b)}" placeholder="${stockQty(i.id, b)}"></td></tr>`]).join('')}
    </tbody></table></div></div>`;
  $('#st-b').onchange = e => go('#/stocktake?b=' + e.target.value);
  $('#st-go').onclick = () => {
    const lines = $$('.st-q').filter(x => x.value !== '').map(x => ({ itemId: x.dataset.item, rollId: x.dataset.roll || '', qty: r3(num(x.value) - num(x.dataset.book)) })).filter(l => Math.abs(l.qty) > 0.0001);
    if (!lines.length) return toast('لا توجد فروقات', 'err');
    const d = { id: uid(), type: 'adj', date: today(), branch: b, reason: $('#st-r').value, lines, status: 'draft', notes: 'من شاشة الجرد الفعلي' };
    S.docs.push(d);
    try { postDoc(d); commit(); toast('تم ترحيل التسوية ' + d.no); go('#/doc/adj/' + d.id); } catch (e) { S.docs = S.docs.filter(x => x !== d); toast(e.message, 'err'); }
  };
});

/* ---------- المحاسبة ---------- */
route('journals', () => {
  guard('accounting'); setTitle('القيود اليومية');
  const rows = S.journals.slice().reverse().slice(0, 500);
  view().innerHTML = `<div class="toolbar"><a class="btn primary" href="#/doc/mj/new">+ قيد يدوي</a><button class="btn" id="dep">ترحيل الإهلاك الشهري</button><button class="btn" id="nrv">مخصص انخفاض المخزون</button>${(me() || {}).role === 'owner' ? '<button class="btn" id="yclose">إقفال السنة</button>' : ''}${['owner', 'gm'].includes((me() || {}).role) ? `<button class="btn" id="lock">🔒 قفل الفترة${S.settings.lockTo ? ' (' + esc(S.settings.lockTo) + ')' : ''}</button>` : ''}</div>
    <div class="card">${table([{ k: 'no', t: 'رقم القيد' }, { k: 'date', t: 'التاريخ' }, { k: 'time', t: 'الوقت' }, { k: 'memo', t: 'البيان' }, { k: 'ref', t: 'المرجع' }, { k: 't', t: 'النوع', v: j => j.manual ? 'يدوي' : 'تلقائي' }, { k: 'amt', t: 'المبلغ', f: 'money', v: j => sum(j.lines, 'dr') }, { k: 'r', t: '', f: 'html', v: j => j.reversedBy ? badge('معكوس', 'bad') : j.reversalOf ? badge('عكسي', 'muted') : '' }], rows, { onRow: 1 })}</div>`;
  bindRows(view(), rows, j => modal('قيد ' + j.no, `<p>${esc(j.date)} ${esc(j.time)} — ${esc(j.memo)} — بواسطة ${esc(j.by)}</p>` + table([{ k: 'acc', t: 'الحساب', v: l => accLabel(l.acc) }, { k: 'p', t: 'الطرف', v: l => l.party ? ((cust(l.party) || supp(l.party) || emp(l.party) || {}).name || '') : '' }, { k: 'b', t: 'الفرع', v: l => branchName(l.branch || j.branch) }, { k: 'dr', t: 'مدين', f: 'money' }, { k: 'cr', t: 'دائن', f: 'money' }], j.lines, { total: { dr: sum(j.lines, 'dr'), cr: sum(j.lines, 'cr') } }), { wide: true }));
  $('#dep').onclick = async () => { const m = await promptBox('الإهلاك الشهري', 'الشهر', monthOf(today()), 'month'); if (!m) return; try { const t = runDepreciation(m); commit(); toast('تم ترحيل إهلاك ' + money(t)); ROUTES.journals(); } catch (e) { toast(e.message, 'err'); } };
  $('#nrv').onclick = async () => { const m = await promptBox('مخصص انخفاض المخزون (صافي القيمة القابلة للتحقق)', 'الشهر', monthOf(addDays(today().slice(0, 8) + '01', -1)), 'month'); if (!m) return; try { const r = runNrv(m); commit(); toast((r.delta > 0 ? 'تكوين ' : 'رد ') + money(Math.abs(r.delta)) + ' — المخصص ' + money(r.target)); ROUTES.journals(); } catch (e) { toast(e.message, 'err'); } };
  const yc = $('#yclose'); if (yc) yc.onclick = async () => { const y = await promptBox('إقفال السنة: الإيرادات والمصروفات ← نتيجة السنة ← الأرباح المرحلة', 'السنة', String(+yearOf(today()) - 1), 'number'); if (!y) return; const p = yearClosePreview(String(y)); if (!(await confirmBox('إقفال سنة ' + y + ' بصافي نتيجة ' + money(p.result) + '؟ (يمكن عكسه بإلغاء القيدين)'))) return; try { const r = closeYear(String(y)); commit(); toast('أُقفلت السنة — ' + r.j1.no + ' و ' + r.j2.no); ROUTES.journals(); } catch (e) { toast(e.message, 'err'); } };
  const lk = $('#lock'); if (lk) lk.onclick = async () => { try { if (await lockDialog()) ROUTES.journals(); } catch (e) { toast(e.message, 'err'); } };
});
route('accounts', () => {
  guard('accounting');
  const tb = trialBalance(), bal = c => { const x = tb.find(t => t.acc === c); return x ? r2(x.bdr - x.bcr) : 0; };
  const rows = S.accounts.slice().sort(by(a => a.code)).map(a => ({ ...a, bal: a.group ? accBalance(a.code, { prefix: true }) : bal(a.code) }));
  listPage({ title: 'دليل الحسابات', mod: 'accounting', rows, cols: [{ k: 'code', t: 'الرمز' }, { k: 'name', t: 'اسم الحساب', v: a => (a.group ? '' : '   ') + a.name }, { k: 't', t: 'النوع', v: a => ACC_TYPES[a.type] }, { k: 'g', t: 'تجميعي', v: a => a.group ? '✔' : '' }, { k: 'bal', t: 'الرصيد (مدين +)', f: 'money' }],
    onNew: async () => { const a = { type: 'X' }; const r = await editModal('حساب جديد', [{ k: 'code', t: 'الرمز', req: 1 }, { k: 'name', t: 'الاسم', req: 1 }, { k: 'type', t: 'النوع', type: 'select', opts: Object.entries(ACC_TYPES) }], a, { onSave: o => { if (acc(o.code)) throw new Error('الرمز موجود'); S.accounts.push(o); logAct('إضافة حساب', o.code); } }); if (r) ROUTES.accounts(); },
    onRow: a => go('#/reports?r=acc-ledger&account=' + a.code) });
});
route('cash', () => {
  guard('accounting'); setTitle('الصناديق والبنوك');
  const rows = postable().filter(a => isCashAcc(a.code) || [L('tabby'), L('tamara'), L('custody')].includes(a.code)).map(a => ({ code: a.code, name: a.name, bal: accBalance(a.code), today: r2(sum(S.journals.filter(j => j.date === today()).flatMap(j => j.lines.filter(l => l.acc === a.code)), l => l.dr - l.cr)) }));
  view().innerHTML = `<div class="toolbar"><a class="btn primary" href="#/doc/tv/new">سند تحويل بين الصناديق</a><a class="btn" href="#/doc/rv/new">سند قبض</a><a class="btn" href="#/doc/pv/new">سند صرف</a></div>${kpis([{ t: 'إجمالي النقد والبنوك', v: money(sum(rows, 'bal')) }])}<div class="card">${table([{ k: 'code', t: 'الحساب' }, { k: 'name', t: 'الاسم' }, { k: 'today', t: 'حركة اليوم', f: 'money' }, { k: 'bal', t: 'الرصيد', f: 'money' }], rows, { onRow: 1, total: { bal: sum(rows, 'bal'), today: sum(rows, 'today') } })}</div>`;
  bindRows(view(), rows, a => go('#/reports?r=acc-ledger&account=' + a.code));
});
route('assets', () => {
  guard('accounting');
  listPage({
    title: 'الأصول والإهلاك', mod: 'accounting', rows: S.assets,
    cols: [{ k: 'no', t: 'الرقم' }, { k: 'name', t: 'الأصل' }, { k: 'a', t: 'الحساب', v: a => accName(a.acc) }, { k: 'date', t: 'تاريخ الشراء' }, { k: 'cost', t: 'التكلفة', f: 'money' }, { k: 'life', t: 'العمر (شهر)', f: 'num' }, { k: 'm', t: 'الإهلاك الشهري', f: 'money', v: assetMonthly }, { k: 'acc', t: 'مجمع الإهلاك', f: 'money', v: a => assetAccum(a) }, { k: 'bv', t: 'القيمة الدفترية', f: 'money', v: a => r2(a.cost - assetAccum(a)) }],
    onNew: async () => { const a = { id: uid(), acc: L('fixedAsset'), date: today(), life: 60, salvage: 0, branch: defaultBranch(), payAcc: L('bank'), depr: [] }; const r = await editModal('أصل جديد', [{ k: 'name', t: 'اسم الأصل', req: 1 }, { k: 'acc', t: 'الحساب', type: 'select', opts: () => postable().filter(x => /^12[2-8]/.test(x.code)).map(x => [x.code, x.name]) }, { k: 'date', t: 'تاريخ الشراء', type: 'date' }, { k: 'cost', t: 'التكلفة', type: 'number', req: 1 }, { k: 'salvage', t: 'القيمة التخريدية', type: 'number' }, { k: 'life', t: 'العمر الإنتاجي (شهر)', type: 'number' }, { k: 'branch', t: 'الفرع', type: 'select', opts: () => S.branches.map(b => [b.id, b.name]) }, { k: 'payAcc', t: 'الدفع من', type: 'select', opts: () => postable().filter(x => isCashAcc(x.code) || x.code === L('ap') || x.code === L('capital') || x.code === L('owner')).map(x => [x.code, x.code + ' ' + x.name]) }], a, { onSave: o => { o.no = nextNo('AS', 3); S.assets.push(o); postAssetPurchase(o); logAct('إضافة أصل', o.name); } }); if (r) ROUTES.assets(); },
    extra: `<button class="btn" id="as-dep">ترحيل إهلاك شهر</button>`
  });
  $('#as-dep').onclick = async () => { const m = await promptBox('الإهلاك الشهري', 'الشهر', monthOf(today()), 'month'); if (!m) return; try { const t = runDepreciation(m); commit(); toast('تم ترحيل إهلاك ' + money(t)); ROUTES.assets(); } catch (e) { toast(e.message, 'err'); } };
});
route('budgets', () => {
  guard('accounting'); setTitle('الموازنات');
  const y = CUR.q.get('y') || yearOf(today());
  const rows = S.budgets.filter(b => b.year === y);
  view().innerHTML = `<div class="toolbar"><button class="btn primary" id="bg-new">+ موازنة حساب</button>${fld('السنة', `<input id="bg-y" type="number" value="${esc(y)}">`)}<a class="btn" href="#/reports?r=acc-budget">الموازنة مقابل الفعلي</a></div>
    <div class="card">${table([{ k: 'a', t: 'الحساب', v: b => accLabel(b.acc) }, { k: 'b', t: 'الفرع', v: b => b.branch ? branchName(b.branch) : 'كل الفروع' }, ...MONTHS.map((m, i) => ({ k: 'm' + i, t: m, f: 'money', v: b => b.months[i] })), { k: 't', t: 'السنة', f: 'money', v: b => sum(b.months) }], rows, { onRow: 1 })}</div>`;
  $('#bg-y').onchange = e => go('#/budgets?y=' + e.target.value);
  const edit = async b => {
    const isNew = !b; b = b || { id: uid(), year: y, acc: L('mktExp'), branch: '', months: Array(12).fill(0) };
    const r = await modal(isNew ? 'موازنة جديدة' : 'تعديل موازنة', `<div class="form-grid">${fld('الحساب', `<select name="acc">${accOptions(b.acc, a => /^[45678]/.test(a.code))}</select>`)}${fld('الفرع', `<select name="branch">${branchOptions(b.branch, true)}</select>`)}${fld('توزيع مبلغ سنوي بالتساوي', '<input name="annual" type="number">')}${MONTHS.map((m, i) => fld(m, `<input name="m${i}" type="number" value="${b.months[i]}">`)).join('')}</div>`, {
      wide: true, actions: [{ label: 'حفظ', cls: 'primary', onClick: ov => { const f = readForm(ov); b.acc = f.acc; b.branch = f.branch; b.months = MONTHS.map((_, i) => num(f.annual) ? r2(num(f.annual) / 12) : num(f['m' + i])); if (isNew) S.budgets.push(b); logAct('حفظ موازنة', accLabel(b.acc) + ' ' + y); commit(); return b; } }, { label: 'إلغاء', value: null }]
    });
    if (r) ROUTES.budgets();
  };
  $('#bg-new').onclick = () => edit(); bindRows(view(), rows, edit);
});
