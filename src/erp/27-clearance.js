/* =====================================================================
   أصناف التصفية
   • تحديد التصفية على: صنف أو أكثر / رولات محددة / مجموعة (قسم، أرقام، مجموعة، موديل)
   • لها فترة (من ← إلى) وسعر أو نسبة خصم وسبب، وتسجيل من حددها
   • السعر يتطبق تلقائياً في بيانات البيع ونقطة البيع، والسطر يتعلّم «تصفية»
   • العمولة تُحسب من عمود «تصفية» في جدول العمولة
   • التالف يبقى ممنوع البيع (التصفية ما تفك منع الرول التالف)
   ===================================================================== */
const CLR_EDIT = ['owner', 'gm', 'accountant', 'branch_manager'];
const CLR_REASONS = ['موديل موقوف', 'مخزون قديم', 'لون غير مطلوب', 'بواقي', 'نهاية موسم', 'أخرى'];
const CLR_TARGET = { items: 'أصناف محددة', rolls: 'رولات محددة', scope: 'مجموعة (قسم / أرقام / مجموعة / موديل)' };
const CX = () => { if (!Array.isArray(S.clearance)) S.clearance = []; };
const clrState = (c, d = today()) => c.active === false ? 'off' : c.from && d < c.from ? 'soon' : c.to && d > c.to ? 'ended' : 'on';
const clrScopeEmpty = sc => !sc || !((sc.depts || []).length || sc.codes || (sc.groups || []).length || (sc.models || []).length || (sc.sizes || []).length || (sc.sizeBand || []).length || (sc.widths || []).length);
function clrMatches(c, it, rollId, date) {
  if (!it || clrState(c, date || today()) !== 'on') return false;
  if (c.target === 'rolls') return !!rollId && (c.rolls || []).includes(rollId);
  if (c.target === 'items') return (c.items || []).includes(it.id);
  return !clrScopeEmpty(c.scope) && inScope(c.scope, it);
}
/** تصفية سارية على صنف (ورول) في تاريخ — الأحدث يفوز */
function clearFor(it, rollId, date, branch) {
  CX();
  return S.clearance.filter(c => clrMatches(c, it, rollId, date) && (!branch || !(c.branches || []).length || c.branches.includes(branch))).sort(by(c => c.from || '', true))[0] || null;
}
const clrPrice = (c, base) => c.price !== '' && c.price != null && num(c.price) > 0 ? num(c.price) : Math.max(0, r2(base * (1 - num(c.disc) / 100)));
const clrItems = c => c.target === 'items' ? (c.items || []).map(item).filter(Boolean) : c.target === 'rolls' ? [...new Set((c.rolls || []).map(id => (roll(id) || {}).itemId))].map(item).filter(Boolean) : S.items.filter(i => inScope(c.scope, i));
/** مبيعات التصفية: السطور المعلّمة بها وقت البيع */
function clrSales(c) {
  let qty = 0, net = 0, n = 0;
  for (const d of S.docs) {
    if (d.type !== 'inv' || !live(d)) continue;
    const t = docTotals(d), k = t.sub ? t.net / t.sub : 0;
    for (const l of d.lines || []) if (l.clearId === c.id) { qty += num(l.qty); net += lineTotal(l) * k; n++; }
  }
  return { qty: r3(qty), net: r2(net), n };
}
function clrRemaining(c) {
  if (c.target === 'rolls') return r3(sum(c.rolls || [], id => roll(id) ? rollRemaining(id) : 0));
  return r3(sum(clrItems(c).filter(isStock), i => stockQty(i.id)));
}

/* ---------- الشاشة: تبويب «التصفية» في الأسعار والعروض ---------- */
function pClear(box) {
  CX();
  const ST = { on: ['سارية', 'ok'], soon: ['قادمة', 'info'], ended: ['منتهية', 'muted'], off: ['موقوفة', 'muted'] };
  const can = CLR_EDIT.includes(me().role), rows = S.clearance.slice().sort(by(c => c.from || '', true));
  const tgt = c => c.target === 'items' ? clrItems(c).map(i => i.code).slice(0, 4).join('، ') + ((c.items || []).length > 4 ? ' …' : '') : c.target === 'rolls' ? (c.rolls || []).map(id => (roll(id) || {}).no).filter(Boolean).slice(0, 4).join('، ') + ((c.rolls || []).length > 4 ? ' …' : '') : [(c.scope.depts || []).join('، '), c.scope.codes ? 'أرقام ' + c.scope.codes : '', (c.scope.groups || []).length ? 'مجموعة ' + c.scope.groups.join('/') : '', (c.scope.models || []).length ? 'موديل ' + c.scope.models.join('/') : ''].filter(Boolean).join(' · ');
  box.innerHTML = `<div class="toolbar">${can ? '<button class="btn primary" id="cl-new">+ تصفية جديدة</button>' : ''}<span class="muted small">أصناف التصفية يتطبق سعرها تلقائياً في البيع، وتتعلّم «تصفية» في السطر، وعمولتها من عمود «تصفية» في جدول العمولة. الرول التالف يبقى ممنوع البيع.</span></div>
    <div class="card">${table([C('no', 'الرقم'), C('name', 'التصفية'), C('t', 'على', '', c => CLR_TARGET[c.target]), C('w', 'الأصناف / الرولات', '', tgt), C('p', 'السعر', '', c => num(c.price) > 0 ? money(c.price) : 'خصم ' + num(c.disc) + '%'), C('reason', 'السبب'), C('from', 'من'), C('to', 'إلى'), C('rem', 'المتبقي', 'num', clrRemaining), C('sq', 'المباع', 'num', c => clrSales(c).qty), C('sn', 'قيمة المباع', 'money', c => clrSales(c).net), C('s', 'الحالة', 'html', c => badge(...ST[clrState(c)])), C('by', 'بواسطة')], rows, { onRow: 1, empty: 'لا توجد أصناف تصفية' })}</div>`;
  bindRows(box, rows, c => clrModal(c));
  if ($('#cl-new')) $('#cl-new').onclick = () => clrModal();
}
function saveClear(f, c0) {
  CX();
  if (!CLR_EDIT.includes(me().role)) throw new Error('تحديد التصفية للمالك والمدير العام ومدير الفرع والمحاسب');
  if (!String(f.name || '').trim()) throw new Error('اسم التصفية مطلوب');
  if (!f.from) throw new Error('تاريخ البداية مطلوب');
  if (f.to && f.to < f.from) throw new Error('تاريخ النهاية قبل البداية');
  if (!(num(f.price) > 0) && !(num(f.disc) > 0 && num(f.disc) < 100)) throw new Error('حدد سعر التصفية أو نسبة خصم (أقل من 100%)');
  const o = { name: String(f.name).trim(), target: f.target, from: f.from, to: f.to || '', price: num(f.price) > 0 ? num(f.price) : '', disc: num(f.price) > 0 ? 0 : num(f.disc), reason: f.reason || '', note: f.note || '', active: f.active !== false && f.active !== '', items: [], rolls: [], scope: {}, branches: f.branch ? [f.branch] : [] };
  const toks = String(f.list || '').split(/[,،\s\n]+/).map(x => x.trim()).filter(Boolean);
  if (o.target === 'items') {
    for (const t of toks) { const it = S.items.find(i => String(i.code).toUpperCase() === t.toUpperCase()); if (!it) throw new Error('صنف غير موجود: ' + t); o.items.push(it.id); }
    if (!o.items.length) throw new Error('اكتب أرقام الأصناف');
  } else if (o.target === 'rolls') {
    for (const t of toks) { const r = S.rolls.find(x => String(x.no).toUpperCase() === t.toUpperCase()); if (!r) throw new Error('رول غير موجود: ' + t); if (r.damaged) throw new Error('الرول ' + r.no + ' تالف — التالف ممنوع بيعه'); o.rolls.push(r.id); }
    if (!o.rolls.length) throw new Error('اكتب أرقام الرولات');
  } else {
    o.scope = f._scope ? { ...f._scope, codes: String(f.codes || '').trim() } : { depts: f.dept ? [f.dept] : [], codes: String(f.codes || '').trim(), groups: splitList(f.groups || ''), models: splitList(f.models || '') };
    if (clrScopeEmpty(o.scope)) throw new Error('حدد المجموعة أو الأرقام أو رقم الصنف أو الموديل');
  }
  let c = c0;
  if (c) Object.assign(c, o, { editedBy: me().name, editedAt: new Date().toISOString() });
  else { c = { id: uid(), no: nextNo('CLR', 4), ...o, by: me().name, at: new Date().toISOString() }; S.clearance.push(c); }
  logAct('تحديد أصناف تصفية', c.no + ' ' + c.name + ' — ' + CLR_TARGET[c.target], c.id);
  return c;
}
async function clrModal(c) {
  CX();
  const can = CLR_EDIT.includes(me().role), dis = can ? '' : 'disabled', x = c || { target: 'items', from: today(), reason: CLR_REASONS[0], scope: {}, active: true };
  const list = x.target === 'items' ? (x.items || []).map(id => (item(id) || {}).code).filter(Boolean).join(', ') : x.target === 'rolls' ? (x.rolls || []).map(id => (roll(id) || {}).no).filter(Boolean).join(', ') : '';
  const sc = x.scope || {}, scp0 = { depts: [...(sc.depts || [])], groups: [...(sc.groups || [])], sizes: [...(sc.sizes || [])], sizeBand: [...(sc.sizeBand || [])], widths: [...(sc.widths || [])], models: [...(sc.models || [])] };
  const body = `<div class="form-grid">${fld('اسم التصفية', `<input name="name" value="${esc(x.name || '')}" ${dis}>`)}${fld('التصفية على', `<select name="target" ${dis}>${Object.entries(CLR_TARGET).map(([k, v]) => opt(k, v, x.target)).join('')}</select>`)}${fld('السبب', `<select name="reason" ${dis}>${CLR_REASONS.map(r => opt(r, r, x.reason)).join('')}</select>`)}
      ${fld('أرقام الأصناف أو الرولات (افصل بفاصلة)', `<textarea name="list" rows="2" dir="ltr" ${dis}>${esc(list)}</textarea>`, 'wide')}
      ${fld('أرقام (مثل 06-123* أو 06-123-200300)', `<input name="codes" dir="ltr" value="${esc(sc.codes || '')}" ${dis}>`)}</div>
      <div id="cl-scp" class="${x.target === 'scope' ? '' : 'muted'}"><h4>النطاق <small class="muted">(لـ«مجموعة»: المجموعة ورقم الصنف والمقاس والعرض والموديل)</small></h4>${scopePanel(scp0)}</div><div class="form-grid">
      ${fld('سعر التصفية (شامل الضريبة)', `<input type="number" step="0.01" name="price" value="${esc(x.price || '')}" ${dis}>`)}${fld('أو نسبة الخصم %', `<input type="number" step="0.1" name="disc" value="${esc(x.disc || '')}" ${dis}>`)}${fld('من', `<input type="date" name="from" value="${esc(x.from || '')}" ${dis}>`)}${fld('إلى (فاضي = حتى ينفد)', `<input type="date" name="to" value="${esc(x.to || '')}" ${dis}>`)}
      ${fld('الفرع', `<select name="branch" ${dis}>${branchOptions((x.branches || [])[0] || '', true)}</select>`)}${fld('سارية', `<select name="active" ${dis}>${opt('1', 'نعم', x.active === false ? '' : '1')}${opt('', 'موقوفة', x.active === false ? '' : '1')}</select>`)}${fld('ملاحظات', `<input name="note" value="${esc(x.note || '')}" ${dis}>`, 'wide')}</div>
    ${c ? metaGrid([['الأصناف', clrItems(c).length], ['المتبقي', fmtQ(clrRemaining(c))], ['المباع', fmtQ(clrSales(c).qty) + ' · ' + money(clrSales(c).net)], ['حددها', (c.by || '—') + ' ' + String(c.at || '').slice(0, 10)]]) : ''}
    <p class="muted small">الأصناف المحددة: «أرقام الأصناف». الرولات المحددة: «أرقام الرولات» (الرول التالف ما يدخل). رقم الصنف: المجموعة أو الأرقام بنجمة أو رقم الصنف أو الموديل.</p>`;
  const acts = can ? [{ label: 'حفظ', cls: 'primary', onClick: ov => { const f = readForm(ov); f.active = f.active === '1'; f._scope = scp0; return saveClear(f, c); } }] : [];
  acts.push({ label: 'إغلاق', value: null });
  const r = await modal(c ? c.no + ' — ' + c.name : 'تصفية جديدة', body, { wide: true, actions: acts, onOpen: ov => { const b = () => bindScopePanel($('#cl-scp', ov), scp0, () => { $('#cl-scp [data-scp]', ov).outerHTML = scopePanel(scp0); b(); }); if (can) b(); } });
  if (r) { commit(); toast('تم حفظ التصفية'); ROUTES.pricing(); }
}

/* ---------- تقرير ---------- */
R('q-clearance', 'التسعير والعروض', 'أصناف التصفية: المتبقي والمباع والعمولات', F => {
  CX();
  const rows = S.clearance.map(c => {
    const s = clrSales(c);
    return { no: c.no, name: c.name, t: CLR_TARGET[c.target], reason: c.reason, from: c.from, to: c.to || '—', st: { on: 'سارية', soon: 'قادمة', ended: 'منتهية', off: 'موقوفة' }[clrState(c)], rem: clrRemaining(c), sq: s.qty, n: s.n, net: s.net };
  });
  return { cols: [C('no', 'الرقم'), C('name', 'التصفية'), C('t', 'على'), C('reason', 'السبب'), C('from', 'من'), C('to', 'إلى'), C('st', 'الحالة'), C('rem', 'المتبقي', 'num'), C('n', 'سطور البيع', 'num'), C('sq', 'الكمية المباعة', 'num'), C('net', 'قيمة المباع بدون ضريبة', 'money')], rows, total: totals(rows, ['rem', 'sq', 'net']), note: 'العمولات على مبيعات التصفية في تقرير «كشف عمولات البائع» (القاعدة: جدول العمولة — عمود تصفية).' };
});
