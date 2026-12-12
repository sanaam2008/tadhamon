/* =====================================================================
   محرر المستندات العام (بيع / شراء / مخزون / سندات / قيود)
   ===================================================================== */
const STOCK_OUT = ['dn', 'inv', 'pret', 'trf', 'adj', 'iss'];
const ROLL_IN = ['grn', 'ob', 'bill'];
const POST_LABEL = { quote: 'تأكيد العرض', so: 'تأكيد الأمر', po: 'تأكيد أمر الشراء', trf: 'إرسال التحويل' };

function newDoc(type, srcId) {
  const d = { id: uid(), type, date: today(), branch: defaultBranch(), lines: [], status: 'draft', seller: SESSION.userId, by: (me() || {}).name };
  if (type === 'inv') { d.method = 'cash'; d.partner = (cashCustomer() || {}).id; }
  if (type === 'rv') { d.partyType = 'customer'; d.method = 'cash'; }
  if (type === 'pv') { d.partyType = 'account'; d.method = 'cash'; d.acc = L('miscExp'); }
  if (type === 'tv') { d.fromAcc = branchCash(d.branch); d.toAcc = L('bank'); }
  if (type === 'mj') d.jl = [{ acc: '', dr: '', cr: '' }, { acc: '', dr: '', cr: '' }];
  if (type === 'adj') d.reason = ADJ_REASONS[0];
  if (type === 'iss') d.reason = ISS_REASONS[0];
  if (type === 'sret') { d.reason = ''; d.refund = 'credit'; d.restock = true; }
  if (type === 'trf') d.toBranch = (S.branches.find(b => b.id !== d.branch) || {}).id;
  const src = srcId && doc(srcId);
  if (src) {
    d.branch = src.branch; d.partner = src.partner; d.projectId = src.projectId || ''; d.srcId = src.id; d.seller = src.seller || d.seller; if (src.coSeller) { d.coSeller = src.coSeller; d.coShare = src.coShare; }
    if (['rv', 'pv'].includes(type)) { d.partyType = src.type === 'bill' ? 'supplier' : 'customer'; d.amount = src.type === 'bill' ? billDue(src) : invDue(src); d.memo = 'سداد ' + src.no; }
    else {
      d.lines = remainingLines(src, type).map(l => ({ ...l, rollId: type === 'pret' && src.type === 'bill' ? '' : (STOCK_OUT.includes(type) ? '' : l.rollId), rolls: '' }));
      if (type === 'inv') { d.method = 'credit'; d.paid = 0; }
      if (type === 'pret') d.lines.forEach(l => l.rollId = '');
      if (STOCK_OUT.includes(type) && type !== 'inv') d.lines = autoRolls(d.lines, d.branch, d.partner);
      if (type === 'sret') d.lines.forEach(l => l.rollId = '');
    }
    if (type === 'quote' || type === 'so') d.discount = src.discount;
  }
  if (CUR.q && CUR.q.get('customer')) d.partner = CUR.q.get('customer');
  if (CUR.q && CUR.q.get('project')) d.projectId = CUR.q.get('project');
  return d;
}
/** توزيع تلقائي على الرولات (وتقسيم السطر إذا ما كفى رول واحد) */
function autoRolls(lines, branch, partner) {
  const used = {}, out = [];
  for (const l of lines) {
    const it = item(l.itemId);
    if (!isRollItem(it) || l.rollId) { out.push(l); if (l.rollId) used[l.rollId] = (used[l.rollId] || 0) + num(l.qty); continue; }
    let need = num(l.qty);
    const lot = docLot(out, it.id, -1);
    const s = suggestRoll(it.id, branch, need, used, { lot, partner });
    if (s) { out.push({ ...l, rollId: s.roll.id }); used[s.roll.id] = (used[s.roll.id] || 0) + need; continue; }
    const rs = rollsOf(it.id, branch).filter(r => rollFree(r, partner)).map(r => ({ ...r, rem: r3(r.rem - (used[r.id] || 0)) })).filter(r => r.rem > 0).sort((a, b) => (b.lot === lot) - (a.lot === lot) || b.rem - a.rem);
    for (const r of rs) { if (need <= 0) break; const q = r3(Math.min(need, r.rem)); out.push({ ...l, rollId: r.id, qty: q }); used[r.id] = (used[r.id] || 0) + q; need = r3(need - q); }
    if (need > 0) out.push({ ...l, qty: need, rollId: '' });
  }
  return out;
}

route('doc', (type, id) => {
  const T = DOC_TYPES[type]; if (!T) return go('#/home');
  guard(T.mod);
  let d = id === 'new' ? null : doc(id);
  if (id !== 'new' && !d) return go('#/list/' + type);
  if (!d || d.status === 'draft') return editDoc(type, d ? JSON.parse(JSON.stringify(d)) : newDoc(type, CUR.q.get('from')));
  return viewDoc(d);
});

/* ---------- العرض بعد الترحيل ---------- */
function viewDoc(d) {
  const T = DOC_TYPES[d.type];
  setTitle(T.t + ' ' + d.no);
  const acts = [];
  const L = live(d);
  const rem = t => L && remainingLines(d, t).length;
  if (d.type === 'quote' && L) acts.push(['so', 'تحويل لأمر بيع', 'primary']);
  if (d.type === 'so' && rem('dn')) acts.push(['dn', 'تسليم البضاعة', 'primary']);
  if (d.type === 'dn' && rem('inv')) acts.push(['inv', 'إصدار بيان البيع', 'primary']);
  if (d.type === 'inv' && L) { if (invDue(d) > 0.004) acts.push(['rv', 'سند قبض']); if (rem('sret')) acts.push(['sret', 'مرتجع']); }
  if (d.type === 'so' && L && rem('dn') && d.lines.some(l => isRollItem(item(l.itemId)))) acts.push(['reserve', '🔒 حجز الرولات']);
  if (['so', 'inv'].includes(d.type) && L) acts.push(['install', 'جدولة تركيب']);
  if (d.type === 'po' && d.status === 'waiting') acts.push(['approve', 'اعتماد أمر الشراء', 'primary']);
  if (d.type === 'po' && d.status === 'confirmed' && rem('grn')) acts.push(['grn', 'استلام البضاعة', 'primary']);
  if (['grn', 'ob', 'bill'].includes(d.type) && L && d.lines.some(l => (l.rollIds || []).length)) acts.push(['labels', '🏷 ملصقات الرولات']);
  if (d.type === 'grn' && L && canCost()) acts.push(['landed', '📦 تكاليف إضافية (شحن/جمارك)']);
  if (d.type === 'grn' && L) { if (rem('bill')) acts.push(['bill', 'فاتورة المورد', 'primary']); if (rem('pret')) acts.push(['pret', 'مرتجع للمورد']); }
  if (d.type === 'bill' && L) { if (billDue(d) > 0.004) acts.push(['pv', 'سند صرف']); if (rem('pret')) acts.push(['pret', 'مرتجع للمورد']); }
  if (d.type === 'trf' && d.status === 'sent') acts.push(['receive', 'استلام التحويل', 'primary']);
  if (typeof gpNeeds === 'function' && L && gpNeeds(d) && canX('gp_req')) acts.push(['gp', '🚚 إذن خروج']);
  if (d.status !== 'cancelled' && !d.auto) acts.push(['cancel', 'إلغاء المستند', 'danger']);
  if ((d.jeIds || []).length) acts.push(['je', 'عرض القيد']);
  const t = docTotals(d);
  let info = '';
  if (d.type === 'inv') info = kpis([{ t: 'الإجمالي', v: money(t.total) }, { t: 'المدفوع', v: money(invPaid(d)) }, { t: 'المرتجع', v: money(invReturned(d)) }, { t: 'المتبقي', v: money(Math.max(0, invDue(d))), cls: invDue(d) > 0 ? 'warn' : 'ok' }]);
  if (d.type === 'bill') info = kpis([{ t: 'الإجمالي', v: money(t.total) }, { t: 'المدفوع', v: money(billPaid(d)) }, { t: 'المتبقي', v: money(Math.max(0, billDue(d))) }, { t: 'الاستحقاق', v: d.dueDate || '' }]);
  if (d.type === 'so') info = kpis([{ t: 'حالة التسليم', v: soStatus(d) }, { t: 'الإجمالي', v: money(t.total) }]);
  if (d.type === 'trf' && canCost() && typeof buyStats === 'function') {
    // تكلفة التحويل: كمية كل صنف × تكلفته عند الإرسال، ومتوسط سعر الشراء للفرع المستلم شاملاً الوارد بالتحويل
    const outs = S.moves.filter(m => m.refId === d.id && m.branch === d.branch && m.qty < 0), om = {};
    for (const m of outs) { const o = om[m.itemId] || (om[m.itemId] = { q: 0, v: 0 }); o.q += -m.qty; o.v += -mval(m); }
    const rows = Object.entries(om).map(([id, o]) => { const it = item(id) || {}, s = buyStats(id, { branch: d.toBranch }); return { code: it.code, name: it.name, q: r3(o.q), c: o.q ? r2(o.v / o.q) : 0, v: r2(o.v), last: buyStats(id).last, ia: s.inAvg }; });
    if (rows.length) info = kpis([{ t: 'قيمة التحويل بالتكلفة', v: money(sum(rows, 'v')) }, { t: 'الأصناف', v: rows.length }, { t: 'إلى', v: branchName(d.toBranch) }])
      + `<div class="card"><h3>تكلفة التحويل <small class="muted">بدون ضريبة</small></h3>${table([{ k: 'code', t: 'الرقم' }, { k: 'name', t: 'الصنف' }, { k: 'q', t: 'الكمية', f: 'num' }, { k: 'c', t: 'تكلفة الوحدة', f: 'money' }, { k: 'v', t: 'القيمة', f: 'money' }, { k: 'last', t: 'آخر سعر شراء', f: 'money' }, { k: 'ia', t: 'متوسط الوارد للفرع المستلم', f: 'money' }], rows, { total: { q: r3(sum(rows, 'q')), v: r2(sum(rows, 'v')) } })}</div>`;
  }
  view().innerHTML = `<div class="toolbar"><a class="btn" href="#/list/${d.type}">→ رجوع</a>${statusBadge(d.status)}
      <button class="btn" data-a="out">🖨 طباعة / PDF / Excel / واتساب</button>${acts.map(([a, l, c]) => `<button class="btn ${c || ''}" data-a="${a}">${esc(l)}</button>`).join('')}</div>
    ${d.status === 'cancelled' ? `<div class="alert bad">ملغي بواسطة ${esc(d.cancelledBy || '')} — ${esc(d.cancelReason || '')} (القيود والحركات معكوسة)</div>` : ''}
    ${d.approvedBy ? `<div class="alert info">معتمد من ${esc(d.approvedBy)}</div>` : ''}${typeof gpDocBox === 'function' ? gpDocBox(d) : ''}
    ${info}<div class="card doc-preview">${docPaper(d)}</div>`;
  $$('[data-a]', view()).forEach(b => b.onclick = () => docAction(d, b.dataset.a));
}
async function docAction(d, a) {
  try {
    if (a === 'out') return openDocOutput(d);
    if (a === 'gp') return go('#/gp/new?src=' + d.id);
    if (['so', 'dn', 'inv', 'sret', 'grn', 'bill', 'pret'].includes(a)) return go(`#/doc/${a}/new?from=${d.id}`);
    if (a === 'rv' || a === 'pv') return go(`#/doc/${a}/new?from=${d.id}`);
    if (a === 'install') return go(`#/installs?new=1&ref=${d.id}`);
    if (a === 'landed') { if (await landedDialog(d)) viewDoc(d); return; }
    if (a === 'reserve') { const r = reserveForSO(d); commit(); toast('حُجز ' + r.n + ' رول للعميل' + (r.miss.length ? ' — ما يكفي: ' + r.miss.join('، ') : ''), r.miss.length ? 'warn' : 'ok'); return viewDoc(d); }
    if (a === 'labels') return openLabels('roll', d.lines.flatMap(l => (l.rollIds || []).map(id => ({ item: item(l.itemId), roll: roll(id), qty: 1 }))).filter(x => x.roll));
    if (a === 'approve') {
      const u = await managerPin('اعتماد أمر شراء فوق ' + money(S.settings.poApproval), x => ['owner', 'gm'].includes(x.role)); if (!u) return;
      d.approvedBy = u.name; d.status = 'draft'; postDoc(d); commit(); toast('تم اعتماد أمر الشراء'); return viewDoc(d);
    }
    if (a === 'receive') {
      const u = me(); if (!(isOwner(u) || ['gm', 'accountant'].includes(u.role) || !u.branches || !u.branches.length || u.branches.includes(d.toBranch))) throw new Error('الاستلام لمستخدمي الفرع المستلم');
      receiveTransfer(d); commit(); toast('تم استلام التحويل'); return viewDoc(d);
    }
    if (a === 'cancel') {
      const reason = await promptBox('إلغاء ' + d.no, 'سبب الإلغاء (الإلغاء يعكس القيد والحركات ولا يحذف)'); if (reason == null) return;
      CANCEL_APPROVAL = null;
      if (!canX('doc_cancel')) { const u = await managerPin('إلغاء المستند ' + d.no, x => x.role === 'owner' || (x.xperms && x.xperms.doc_cancel !== undefined ? x.xperms.doc_cancel : xRoles('doc_cancel').includes(x.role)), 'doc_cancel', d.id); if (!u) return; CANCEL_APPROVAL = u._approval || null; logAct('اعتماد إلغاء', d.no + ' — ' + u.name); }
      cancelDoc(d, reason); commit(); toast('تم الإلغاء وعكس القيود'); return viewDoc(d);
    }
    if (a === 'je') {
      const js = S.journals.filter(j => j.refId === d.id || (d.jeIds || []).includes(j.id));
      return modal('القيود المرتبطة', js.map(j => `<h4>${esc(j.no)} — ${esc(j.date)} ${esc(j.time)} — ${esc(j.memo)}</h4>${table([{ k: 'acc', t: 'الحساب', v: l => accLabel(l.acc) }, { k: 'p', t: 'الطرف', v: l => l.party ? ((cust(l.party) || supp(l.party) || emp(l.party) || {}).name || '') : '' }, { k: 'dr', t: 'مدين', f: 'money' }, { k: 'cr', t: 'دائن', f: 'money' }], j.lines, { total: { dr: sum(j.lines, 'dr'), cr: sum(j.lines, 'cr') } })}`).join(''), { wide: true });
    }
  } catch (e) { toast(e.message, 'err'); }
}

/* ---------- التحرير ---------- */
function editDoc(type, W) {
  const T = DOC_TYPES[type];
  setTitle((W.no ? '' : 'جديد: ') + T.t);
  const sale = T.side === 'sale', buy = T.side === 'buy';
  const isItems = !['rv', 'pv', 'tv', 'mj'].includes(type);
  const render = () => {
    view().innerHTML = `<div class="toolbar"><a class="btn" href="#/list/${type}">→ رجوع</a><b>${esc(T.t)}</b>${W.srcId ? badge('من ' + (doc(W.srcId) || {}).no, 'info') : ''}</div>
      <div class="card"><div class="form-grid" id="hdr">${headerFields(type, W)}</div></div>
      ${isItems ? `<div class="card"><div id="lines"></div>${W.srcId && type !== 'bill' ? '' : '<div class="row lines-act"><button class="btn" id="add-line">+ سطر</button><button class="btn ghost" id="paste-lines" title="انسخ من Excel: رقم الصنف · الكمية · السعر · الخصم">📋 لصق من Excel</button><span class="muted small">تقدر تلصق مباشرة في خانة رقم الصنف</span></div>'}${itemDatalist()}</div><div class="card" id="tot"></div>` : ''}
      ${type === 'quote' ? '<div class="card" id="qx"></div>' : ''}
      ${type === 'mj' ? `<div class="card"><div id="jl"></div><button class="btn" id="add-jl">+ سطر</button></div>` : ''}
      <div class="toolbar sticky-actions"><button class="btn primary" id="post">${esc(POST_LABEL[type] || 'ترحيل')}</button><button class="btn" id="save">حفظ كمسودة</button><button class="btn" id="prev">معاينة</button>${doc(W.id) ? '<button class="btn danger" id="del">حذف المسودة</button>' : ''}</div>`;
    bindHeader(); if (isItems) { renderLines(); renderTotals(); }
    if (type === 'mj') renderJL();
    $('#add-line') && ($('#add-line').onclick = () => { W.lines.push({ itemId: '', qty: 1, price: 0, disc: 0 }); renderLines(); });
    $('#paste-lines') && ($('#paste-lines').onclick = async () => { const r = await pasteLinesModal(W, type); if (r) { renderLines(); renderTotals(); toast('أُضيف ' + r.n + ' سطر' + (r.miss.length ? ' — غير موجود: ' + r.miss.slice(0, 5).join('، ') : ''), r.miss.length ? 'warn' : ''); } });
    if (isItems && !(W.srcId && type !== 'bill')) $('#lines').addEventListener('paste', e => {
      const txt = (e.clipboardData || window.clipboardData).getData('text'); if (!/[\t\n]/.test(txt.trim())) return;
      const tr = e.target.closest('tr[data-i]'); e.preventDefault();
      const r = pasteLines(W, type, txt, tr ? +tr.dataset.i : null); renderLines(); renderTotals();
      toast('أُضيف ' + r.n + ' سطر من Excel' + (r.miss.length ? ' — غير موجود: ' + r.miss.slice(0, 5).join('، ') : ''), r.miss.length ? 'warn' : '');
    });
    $('#add-jl') && ($('#add-jl').onclick = () => { W.jl.push({ acc: '', dr: '', cr: '' }); renderJL(); });
    $('#save').onclick = () => { saveDraft(); toast('تم حفظ المسودة'); go('#/doc/' + type + '/' + W.id); };
    $('#prev').onclick = () => showOutput(T.t, docPaper(W));
    $('#del') && ($('#del').onclick = async () => { if (await confirmBox('حذف المسودة؟')) { S.docs = S.docs.filter(x => x.id !== W.id); commit(); go('#/list/' + type); } });
    $('#post').onclick = doPost;
  };
  const saveDraft = () => { readHeader(); const i = S.docs.findIndex(x => x.id === W.id); W.status = 'draft'; if (i >= 0) S.docs[i] = W; else S.docs.push(W); commit(); };
  const readHeader = () => { const f = readForm($('#hdr')); for (const [k, v] of Object.entries(f)) W[k] = v; W.restock = f.restock !== undefined ? !!f.restock : W.restock; W.vatIncluded = !!f.vatIncluded; };
  const bindHeader = () => {
    $('#hdr').addEventListener('change', e => {
      readHeader();
      if (['branch', 'partyType', 'method', 'partner', 'toBranch', 'coSeller', 'coupon', 'redeemPts'].includes(e.target.name)) {
        if (e.target.name === 'coupon') W.coupon = String(W.coupon || '').trim().toUpperCase();
        if (e.target.name === 'redeemPts') W.redeemPts = num(W.redeemPts);
        if (['coupon', 'redeemPts'].includes(e.target.name) && isItems) renderLines();
        if (e.target.name === 'branch' && isItems) W.lines.forEach(l => { if (STOCK_OUT.includes(type)) l.rollId = ''; });
        if (e.target.name === 'method' && type === 'inv') W.paid = W.method === 'credit' ? 0 : docTotals(W).total;
        $('#hdr').innerHTML = headerFields(type, W); if (isItems) { renderLines(); renderTotals(); }
      } else if (isItems) renderTotals();
    });
    const qa = $('#quick-cust'); if (qa) qa.onclick = async () => { const c = await customerModal(); if (c) { W.partner = c.id; $('#hdr').innerHTML = headerFields(type, W); bindHeader(); } };
  };
  const renderLines = () => {
    if (sale && type !== 'sret' && typeof applyPricing === 'function') applyPricing(W);
    const out = STOCK_OUT.includes(type), rin = ROLL_IN.includes(type), price = !['trf', 'adj', 'dn', 'iss'].includes(type);
    const cols = ['رقم الصنف', 'الصنف', 'المقاس'];
    if (out) cols.push('الرول'); if (rin) cols.push('الرولات: الأطوال · التشغيلة');
    cols.push(type === 'adj' ? 'الكمية (+ زيادة / − نقص)' : 'الكمية'); const pmEx = sale && price && priceMode() === 'ex';
    if (price) cols.push(type === 'ob' ? 'التكلفة' : buy ? 'السعر (غير شامل)' : pmEx ? 'السعر (قبل الضريبة)' : 'السعر (شامل الضريبة)');
    if (sale && price) cols.push('خصم %'); if (sale && price) cols.push('الضريبة'); if (price) cols.push(sale ? 'الإجمالي (شامل)' : 'الإجمالي'); cols.push('');
    const rows = W.lines.map((l, i) => {
      const it = item(l.itemId);
      const stock = it && isStock(it) ? stockQty(it.id, W.branch) : null;
      let rollCell = '';
      if (out) {
        if (isRollItem(it) && !(type === 'inv' && l.src) && !(type === 'adj' && num(l.qty) > 0)) {
          const rs = rollsOf(it.id, W.branch);
          const pl = docLot(W.lines, it.id, i);
          rollCell = `<td><select class="l-roll">${opt('', '— اختر —', l.rollId)}${rs.filter(r => rollFree(r, W.partner) || r.id === l.rollId).map(r => opt(r.id, r.no + ' (متبقٍ ' + fmtQ(r.rem) + ' م)' + (typeof clearFor === 'function' && clearFor(it, r.id, W.date, W.branch) ? ' · تصفية' : '') + (r.lot ? ' · ت ' + r.lot + (pl && r.lot === pl ? ' ✓' : '') : '') + (r.loc ? ' · ' + r.loc : '') + (resActive(r) ? ' 🔒' : ''), l.rollId)).join('')}</select>${l.rollId ? '' : ' <button class="btn sm l-sug" title="اقتراح أنسب رول">⚡</button>'}</td>`;
        } else rollCell = `<td class="muted">${type === 'inv' && l.src ? 'من سند التسليم' : '—'}</td>`;
      }
      return `<tr data-i="${i}"><td><input class="l-code" list="dl-items" value="${esc(it ? it.code : '')}" ${l.src && type !== 'pret' ? 'readonly' : ''} placeholder="رقم أو اسم"></td>
        <td class="l-name">${it ? esc(it.name) + (l.clearId ? ' ' + badge('تصفية', 'warn') : '') + (it.color ? ' <small>' + esc(it.color) + '</small>' : '') + (stock != null ? ` <small class="muted">(الرصيد ${fmtQ(stock)} ${esc(it.unit)})</small>` : '') : '<span class="muted">—</span>'}</td>
        <td><input class="l-size" value="${esc(l.size || '')}" placeholder="مثال 4×5"></td>${rollCell}
        ${rin ? `<td>${isRollItem(it) && !(l.src && type === 'bill') ? `<input class="l-rolls" value="${esc(l.rolls || '')}" placeholder="مثال: 30, 25"><input class="l-lot" value="${esc(l.lot || '')}" placeholder="التشغيلة (الصبغة)" title="رقم التشغيلة للرولات">${hasBins(W.branch) && type !== 'bill' ? `<input class="l-loc" dir="ltr" value="${esc(l.loc || '')}" placeholder="الموقع A-03-2">` : ''}` : '<span class="muted">—</span>'}</td>` : ''}
        <td><input class="l-qty" type="number" step="0.01" value="${esc(l.qty)}"></td>
        ${price ? `<td><input class="l-price" type="number" step="0.01" value="${esc(type === 'ob' ? (l.cost ?? l.price) : pmEx ? exOfInc(l.price) : l.price)}" ${type === 'sret' ? 'readonly' : ''}>${sale && l.itemId ? `<small class="muted pm-alt">${pmEx ? 'شامل: ' + fmt(l.price) : 'قبل الضريبة: ' + fmt(exOfInc(l.price))}</small>` : ''}</td>` : ''}
        ${sale && price ? `<td><input class="l-disc" type="number" step="0.1" value="${esc(l.disc || '')}" ${type === 'sret' ? 'readonly' : ''}></td>` : ''}
        ${sale && price ? `<td class="n muted">${fmt(lineVatInc(l))}</td>` : ''}${price ? `<td class="n">${fmt(lineTotal(l))}</td>` : ''}<td><button class="btn sm danger l-del" aria-label="حذف">×</button></td></tr>`;
    }).join('');
    $('#lines').innerHTML = (sale && price && type !== 'sret' ? priceModeBar() : '') + `<div class="tbl-wrap"><table class="tbl lines"><thead><tr>${cols.map(c => `<th>${esc(c)}</th>`).join('')}</tr></thead><tbody>${rows || `<tr><td colspan="${cols.length}" class="empty">أضف سطراً</td></tr>`}</tbody></table></div>`;
    bindPriceMode($('#lines'), () => { renderLines(); renderTotals(); });
    $$('#lines tr[data-i]').forEach(tr => {
      const i = +tr.dataset.i, l = W.lines[i];
      $('.l-code', tr).onchange = e => {
        const v = e.target.value.trim(); const sc = parseScan(v); const it = (sc && sc.item && sc.kind !== 'loc' ? sc.item : null) || S.items.find(x => x.name === v) || searchItems(v, { list: S.items.filter(x => x.active !== false), limit: 1 })[0];
        if (!it) { toast('صنف غير موجود', 'err'); return; }
        l.itemId = it.id; l.price = buy ? (it.lastCost || it.cost || 0) : type === 'ob' ? it.cost : it.price; l.cost = type === 'ob' ? (it.cost || 0) : l.cost; l.rollId = ''; l.size = lineAutoSize(it);
        if (sc && sc.kind === 'piece') l.qty = sc.qty;
        if (sc && sc.kind === 'roll' && out && sc.roll.branch === W.branch) { l.rollId = sc.roll.id; if (sc.roll.piece) l.qty = rollRemaining(sc.roll.id); }
        if (out && isRollItem(it) && type !== 'adj' && !l.rollId) { const s = suggestRoll(it.id, W.branch, num(l.qty), usedRolls(i), { lot: docLot(W.lines, it.id, i), partner: W.partner }); if (s) l.rollId = s.roll.id; }
        renderLines(); renderTotals();
      };
      const set = (cls, k, f = num) => { const el = $(cls, tr); if (el) el.onchange = e => { l[k] = f(e.target.value); if (k === 'price' && type === 'ob') l.cost = l.price; if (k === 'qty' && out && isRollItem(item(l.itemId)) && !l.rollId && type !== 'adj') { const s = suggestRoll(l.itemId, W.branch, num(l.qty), usedRolls(i), { lot: docLot(W.lines, l.itemId, i), partner: W.partner }); if (s) l.rollId = s.roll.id; } renderLines(); renderTotals(); }; };
      set('.l-qty', 'qty'); set('.l-price', 'price', v => pmEx ? incOfEx(v) : num(v)); set('.l-disc', 'disc'); set('.l-size', 'size', String); set('.l-rolls', 'rolls', String); set('.l-lot', 'lot', String); set('.l-loc', 'loc', v => String(v).trim().toUpperCase());
      const rs = $('.l-roll', tr); if (rs) rs.onchange = e => { l.rollId = e.target.value; renderLines(); };
      const sg = $('.l-sug', tr); if (sg) sg.onclick = () => { const s = suggestRoll(l.itemId, W.branch, num(l.qty), usedRolls(i), { lot: docLot(W.lines, l.itemId, i), partner: W.partner }); if (!s) return toast('لا يوجد رول واحد يكفي — سيتم التقسيم على أكثر من رول', 'err'), (W.lines.splice(i, 1, ...autoRolls([l], W.branch, W.partner)), renderLines()); l.rollId = s.roll.id; if (s.warn) toast('تنبيه: سيبقى من الرول ' + fmtQ(s.leftover) + ' م', 'err'); renderLines(); };
      $('.l-del', tr).onclick = () => { W.lines.splice(i, 1); renderLines(); renderTotals(); };
    });
  };
  const usedRolls = skip => { const u = {}; W.lines.forEach((l, j) => { if (j !== skip && l.rollId) u[l.rollId] = (u[l.rollId] || 0) + num(l.qty); }); return u; };
  const renderTotals = () => { if (type === 'quote' && typeof qxRender === 'function') qxRender(W);
    if (!$('#tot')) return;
    if (['trf', 'adj', 'dn', 'iss'].includes(type)) { $('#tot').innerHTML = `<b>عدد السطور: ${W.lines.length} — إجمالي الكمية: ${fmtQ(sum(W.lines, l => num(l.qty)))}</b>`; return; }
    const t = docTotals(W);
    $('#tot').innerHTML = `<div class="totals inline">${sale && type !== 'sret' ? `<label class="fld sm"><span>خصم إضافي (ر.س)</span><input id="t-disc" type="number" step="0.01" value="${esc(W.discount || '')}"></label>` : ''}
      <div><span>الإجمالي قبل الضريبة</span><b>${money(t.net)}</b></div><div><span>الضريبة ${S.settings.vat}%</span><b>${money(t.vat)}</b></div><div class="grand"><span>الإجمالي</span><b>${money(t.total)}</b></div>
      ${t.totalDiscount ? `<div><span>إجمالي الخصم</span><b>${money(t.totalDiscount)}</b></div>` : ''}<div class="words">${esc(tafqeet(t.total))}</div></div>`;
    const td = $('#t-disc'); if (td) td.onchange = e => { W.discount = num(e.target.value); renderTotals(); };
    if (type === 'inv' && W.method === 'split') { const m = $('#hdr [name=payMada]'); if (m && !m.dataset.touched) { W.payMada = r2(Math.max(0, t.total - num(W.payCash))); m.value = W.payMada; } }
    else if (type === 'inv' && W.method !== 'credit' && $('#hdr [name=paid]') && !$('#hdr [name=paid]').dataset.touched) { W.paid = t.total; $('#hdr [name=paid]').value = t.total; }
  };
  const renderJL = () => {
    $('#jl').innerHTML = `<div class="tbl-wrap"><table class="tbl lines"><thead><tr><th>الحساب</th><th>البيان</th>${costCenters().length ? '<th>مركز التكلفة</th>' : ''}<th>مدين</th><th>دائن</th><th></th></tr></thead><tbody>${W.jl.map((l, i) => `<tr data-i="${i}"><td><select class="j-acc">${opt('', '— اختر —', l.acc)}${accOptions(l.acc)}</select></td><td><input class="j-memo" value="${esc(l.memo || '')}"></td>${costCenters().length ? `<td><select class="j-cc">${ccOptions(l.cc)}</select></td>` : ''}<td><input class="j-dr" type="number" step="0.01" value="${esc(l.dr)}"></td><td><input class="j-cr" type="number" step="0.01" value="${esc(l.cr)}"></td><td><button class="btn sm danger j-del">×</button></td></tr>`).join('')}</tbody>
      <tfoot><tr><td colspan="2">الإجمالي</td><td class="n">${fmt(sum(W.jl, l => num(l.dr)))}</td><td class="n">${fmt(sum(W.jl, l => num(l.cr)))}</td><td>${Math.abs(sum(W.jl, l => num(l.dr)) - sum(W.jl, l => num(l.cr))) < 0.001 ? '✔️' : '⚠️'}</td></tr></tfoot></table></div>`;
    $$('#jl tr[data-i]').forEach(tr => { const l = W.jl[+tr.dataset.i]; $('.j-acc', tr).onchange = e => l.acc = e.target.value; $('.j-memo', tr).onchange = e => l.memo = e.target.value; if ($('.j-cc', tr)) $('.j-cc', tr).onchange = e => l.cc = e.target.value; $('.j-dr', tr).onchange = e => { l.dr = e.target.value; renderJL(); }; $('.j-cr', tr).onchange = e => { l.cr = e.target.value; renderJL(); }; $('.j-del', tr).onclick = () => { W.jl.splice(+tr.dataset.i, 1); renderJL(); }; });
  };
  const doPost = async () => {
    try {
      readHeader();
      if (isItems) {
        W.lines = W.lines.filter(l => l.itemId && num(l.qty) !== 0);
        if (!W.lines.length) throw new Error('أضف صنفاً واحداً على الأقل');
        if (type !== 'adj' && W.lines.some(l => num(l.qty) < 0)) throw new Error('الكمية لازم تكون موجبة');
      }
      if (W.date && W.date < addDays(today(), -num(secCfg().backdateDays)) && !canX('backdate')) {
        const u = await managerPin('ترحيل بتاريخ رجعي ' + W.date + ' (أقدم من ' + secCfg().backdateDays + ' يوم)', x => x.role === 'owner' || xRoles('backdate').includes(x.role)); if (!u) return;
        W.backdateBy = u.name; logAct('اعتماد تاريخ رجعي', type + ' ' + W.date + ' — ' + u.name);
      }
      if (sale && type !== 'sret') {
        applyPricing(W); if (!(await pricingGuard(W))) return;
      }
      if (type === 'adj' && ['تالف', 'مفقود'].includes(W.reason) && W.lines.some(l => num(l.qty) < 0)) {
        const u = isManager(me()) ? me() : await managerPin('اعتماد محضر ' + W.reason + ' (يخرج من المخزون كخسارة)'); if (!u) return;
        W.approvedBy = u.name; W.approvedAt = new Date().toISOString();
      }
      if (type === 'iss' && !isManager(me()) && !canX('iss_ok')) { const u = await managerPin('اعتماد إذن صرف (' + W.reason + ')'); if (!u) return; W.approvedBy = u.name; W.approvedAt = new Date().toISOString(); }
      if (STOCK_OUT.includes(type) && type !== 'adj') {
        const lines = type === 'inv' ? W.lines.filter(l => !l.src) : W.lines;
        const v = validateStockOut({ lines, type, partner: W.partner }, W.branch);
        if (v.errs.length) throw new Error(v.errs.join('\n'));
        if (v.warns.length && !(await confirmBox(v.warns.join('\n') + '\n\nهل تؤكد المتابعة؟'))) return;
      }
      if (['quote', 'so', 'inv'].includes(type)) {
        if ((W.qcName || W.qcPhone) && (!W.partner || (cust(W.partner) || {}).cash)) W.partner = posResolveCustomer({ custId: '', qc: { name: W.qcName, phone: W.qcPhone } });
        delete W.qcName; delete W.qcPhone;
      }
      if (type === 'inv') {
        if (W.method === 'split') { W.pays = [{ m: 'cash', a: r2(num(W.payCash)) }, { m: 'mada', a: r2(num(W.payMada)) }].filter(p => p.a > 0); W.paid = r2(sum(W.pays, 'a')); if (W.pays.length < 2) throw new Error('الدفع المقسّم: أدخل مبلغ النقدي ومبلغ المدى'); }
        else delete W.pays;
        delete W.payCash; delete W.payMada;
        const c = cust(W.partner), t = docTotals(W), unpaid = r2(t.total - Math.min(num(W.paid), t.total));
        if (c && unpaid > 0 && num(c.limit) > 0 && custBalance(c.id) + unpaid > num(c.limit) && !(await confirmBox('تحذير: العميل سيتجاوز حد الائتمان (' + money(c.limit) + '). الرصيد الحالي ' + money(custBalance(c.id)) + '. متابعة؟'))) return;
        const sh = myShift(); if (sh) W.shiftId = sh.id;
      }
      if (type === 'rv' || type === 'pv') { const sh = myShift(); if (sh) W.shiftId = sh.id; }
      S.docs = S.docs.filter(x => x.id !== W.id);
      const d = W; d.status = 'draft'; S.docs.push(d);
      try { postDoc(d); } catch (e) { d.status = 'draft'; d.jeIds = []; d.moveIds = []; throw e; }
      commit(); toast(T.t + ' ' + d.no + ' — تم');
      go('#/doc/' + type + '/' + d.id);
    } catch (e) { toast(e.message, 'err'); }
  };
  render();
}
function headerFields(type, W) {
  const T = DOC_TYPES[type], sale = T.side === 'sale', buy = T.side === 'buy';
  const h = [fld('الفرع', `<select name="branch">${branchOptions(W.branch)}</select>`), fld('التاريخ', `<input type="date" name="date" value="${esc(W.date)}">`)];
  if (sale) h.push(fld('العميل', `<div class="row"><select name="partner">${opt('', '— اختر —', W.partner)}${custOptions(W.partner)}</select><button type="button" class="btn sm" id="quick-cust">+</button></div>`), fld('البائع', `<select name="seller">${userOptions(W.seller)}</select>`));
  if (sale && W.partner && typeof crmReturnCard === 'function') { const rc = crmReturnCard(W.partner, W); if (rc) h.push(`<div class="fld wide crm-rc-w">${rc}</div>`); }
  if (['quote', 'so', 'inv'].includes(type)) h.push(fld('بائع مشارك (عمولة مشتركة)', `<select name="coSeller">${opt('', '— بدون —', W.coSeller)}${userOptions(W.coSeller)}</select>`), ...(W.coSeller ? [fld('حصة المشارك %', `<input type="number" step="1" min="1" max="99" name="coShare" value="${esc(W.coShare ?? 50)}">`)] : []));
  if (buy) h.push(fld('المورد', `<select name="partner">${opt('', '— اختر —', W.partner)}${suppOptions(W.partner)}</select>`));
  if (type === 'quote') h.push(fld('صالح حتى', `<input type="date" name="validUntil" value="${esc(W.validUntil || addDays(W.date, 7))}">`));
  if (type === 'po') h.push(fld('تاريخ التوريد المتوقع', `<input type="date" name="expected" value="${esc(W.expected || addDays(today(), 14))}">`));
  if (type === 'bill') h.push(fld('رقم فاتورة المورد', `<input name="supplierRef" value="${esc(W.supplierRef || '')}">`), fld('تاريخ الاستحقاق', `<input type="date" name="dueDate" value="${esc(W.dueDate || '')}">`));
  if (type === 'inv') h.push(fld('طريقة الدفع', `<select name="method">${payOptions(W.method, false, true)}</select>`), ...(W.method === 'split' ? [fld('💵 نقدي', `<input type="number" step="0.01" name="payCash" value="${esc(W.payCash ?? '')}" placeholder="0.00">`), fld('💳 مدى', `<input type="number" step="0.01" name="payMada" value="${esc(W.payMada ?? '')}" oninput="this.dataset.touched=1">`)] : [fld('المبلغ المدفوع الآن', `<input type="number" step="0.01" name="paid" value="${esc(W.paid ?? '')}" oninput="this.dataset.touched=1">`)]));
  if (['quote', 'so', 'inv'].includes(type)) h.push(fld('كوبون خصم', `<input name="coupon" dir="ltr" value="${esc(W.coupon || '')}" placeholder="CODE" style="text-transform:uppercase">${W.couponErr ? `<small class="bad">${esc(W.couponErr)}</small>` : ''}`));
  if (type === 'inv' && loyaltyCfg().on && W.partner && !(cust(W.partner) || {}).cash) h.push(fld(`نقاط الولاء (الرصيد ${custPoints(W.partner)})`, `<input type="number" name="redeemPts" value="${esc(W.redeemPts || '')}" placeholder="عدد النقاط للاستبدال">`));
  if (['quote', 'so', 'inv'].includes(type) && (!W.partner || (cust(W.partner) || {}).cash)) h.push(fld('عميل سريع — الاسم', `<input name="qcName" value="${esc(W.qcName || '')}" placeholder="اختياري">`), fld('عميل سريع — الجوال', `<input name="qcPhone" value="${esc(W.qcPhone || '')}" inputmode="tel" dir="ltr" placeholder="05xxxxxxxx">`));
  if (type === 'sret') h.push(fld('سبب الإرجاع', `<select name="reason">${opt('', '— اختر —', W.reason)}${RETURN_REASONS.map(r => opt(r, r, W.reason)).join('')}</select>`), fld('رد المبلغ', `<select name="refund">${opt('credit', 'رصيد دائن للعميل', W.refund)}${payOptions(W.refund, true)}</select>`), fld('إرجاع للمخزون', `<input type="checkbox" name="restock" ${W.restock !== false ? 'checked' : ''}>`, 'chk'));
  if (type === 'trf') h.push(fld('إلى فرع', `<select name="toBranch">${S.branches.map(b => opt(b.id, b.name, W.toBranch)).join('')}</select>`));
  if (type === 'adj') h.push(fld('السبب', `<select name="reason">${ADJ_REASONS.map(r => opt(r, r, W.reason)).join('')}</select>`));
  if (type === 'iss') h.push(fld('سبب الصرف', `<select name="reason">${ISS_REASONS.map(r => opt(r, r, W.reason)).join('')}</select>`), fld('المشروع (للصرف لمشروع)', `<select name="projectId">${opt('', '— بدون —', W.projectId)}${S.projects.map(p => opt(p.id, p.name, W.projectId)).join('')}</select>`), fld('الجهة / المستلم', `<input name="recipient" value="${esc(W.recipient || '')}">`));
  if (['inv', 'pv', 'rv', 'bill', 'mj', 'sret'].includes(type) && costCenters().length) h.push(fld('مركز التكلفة', `<select name="cc">${ccOptions(W.cc)}</select>`));
  if (['quote', 'so', 'inv', 'pv', 'rv'].includes(type) && S.projects.length) h.push(fld('المشروع', `<select name="projectId">${opt('', '— بدون —', W.projectId)}${S.projects.map(p => opt(p.id, p.name, W.projectId)).join('')}</select>`));
  if (type === 'rv') {
    h.push(fld('من', `<select name="partyType">${opt('customer', 'عميل', W.partyType)}${opt('account', 'حساب آخر', W.partyType)}</select>`));
    h.push(W.partyType === 'customer' ? fld('العميل', `<select name="partner">${opt('', '— اختر —', W.partner)}${custOptions(W.partner)}</select>`) : fld('الحساب الدائن', `<select name="acc">${opt('', '— اختر —', W.acc)}${accOptions(W.acc)}</select>`));
    if (W.partyType === 'customer' && W.partner) h.push(`<div class="fld"><span>رصيد العميل</span><b>${money(custBalance(W.partner))}</b></div>`);
  }
  if (type === 'pv') {
    h.push(fld('إلى', `<select name="partyType">${opt('account', 'مصروف / حساب', W.partyType)}${opt('supplier', 'مورد', W.partyType)}${opt('customer', 'عميل (رد مبلغ)', W.partyType)}</select>`));
    if (W.partyType === 'supplier') h.push(fld('المورد', `<select name="partner">${opt('', '— اختر —', W.partner)}${suppOptions(W.partner)}</select>`), W.partner ? `<div class="fld"><span>رصيد المورد</span><b>${money(suppBalance(W.partner))}</b></div>` : '');
    else if (W.partyType === 'customer') h.push(fld('العميل', `<select name="partner">${opt('', '— اختر —', W.partner)}${custOptions(W.partner)}</select>`));
    else h.push(fld('الحساب المدين', `<select name="acc">${accOptions(W.acc)}</select>`), fld('شامل الضريبة', `<input type="checkbox" name="vatIncluded" ${W.vatIncluded ? 'checked' : ''}>`, 'chk'));
  }
  if (['rv', 'pv'].includes(type)) h.push(fld('طريقة الدفع', `<select name="method">${payOptions(W.method, true)}</select>`));
  if (['rv', 'pv', 'tv'].includes(type)) h.push(fld('المبلغ', `<input type="number" step="0.01" name="amount" value="${esc(W.amount || '')}">`));
  if (type === 'tv') h.push(fld('من حساب', `<select name="fromAcc">${accOptions(W.fromAcc, a => isCashAcc(a.code))}</select>`), fld('إلى حساب', `<select name="toAcc">${accOptions(W.toAcc, a => isCashAcc(a.code) || a.code === L('custody'))}</select>`));
  if (['rv', 'pv', 'tv', 'mj'].includes(type)) h.push(fld('البيان', `<input name="memo" value="${esc(W.memo || '')}">`, 'wide'));
  else h.push(fld('ملاحظات', `<input name="notes" value="${esc(W.notes || '')}">`, 'wide'));
  return h.join('');
}
/** من يحق له تعديل حد الائتمان (مطابق لحماية الخادم) */
const LIMIT_ROLES = ['owner', 'gm', 'accountant', 'branch_manager', 'sales_manager'];
async function customerModal(c) {
  const isNew = !c; c = c || { id: uid(), terms: 0, limit: 0, active: true, createdAt: today() };
  return modal(isNew ? 'عميل جديد' : 'تعديل عميل', `<div class="form-grid">${fld('الاسم', `<input name="name" value="${esc(c.name || '')}">`)}${fld('الجوال', `<input name="phone" value="${esc(c.phone || '')}" inputmode="tel">`)}
    ${fld('الرقم الضريبي', `<input name="vatNo" value="${esc(c.vatNo || '')}">`)}${fld('عميل مميز', `<label class="chk"><input type="checkbox" name="vip" ${c.vip ? 'checked' : ''}> ⭐ VIP (عروض العملاء المميزين)</label>`, 'chk')}${fld('شروط الدفع (أيام)', `<input type="number" name="terms" value="${esc(c.terms)}">`)}
    ${fld('حد الائتمان (ر.س)', `<input type="number" name="limit" value="${esc(c.limit)}"${LIMIT_ROLES.includes((me() || {}).role) ? '' : ' disabled title="تعديل الحد للمدير والمحاسب فقط"'}>`)}${fld('العنوان', `<input name="address" value="${esc(c.address || '')}">`)}${fld('المدينة', `<input name="city" value="${esc(c.city || '')}">`)}${fld('جوالات إضافية (افصل بفاصلة)', `<input name="phones" value="${esc((c.phones || []).join('، '))}" inputmode="tel">`)}${fld('البريد الإلكتروني', `<input name="email" type="email" dir="ltr" value="${esc(c.email || '')}">`)}${fld('الحي/المنطقة', `<input name="area" value="${esc(c.area || '')}">`)}${fld('نوع العميل', `<select name="ctype">${opt('', 'تلقائي', c.ctype || '')}${['أفراد', 'تجاري', 'مشاريع'].map(x => opt(x, x, c.ctype || '')).join('')}</select>`)}${fld('الموظف المسؤول', `<select name="ownerId">${opt('', '—', c.ownerId || '')}${(S.users || []).filter(u => u.active !== false).map(u => opt(u.id, u.name, c.ownerId || '')).join('')}</select>`)}${fld('تفضيل التواصل', `<select name="contactPref">${opt('', '—', c.contactPref || '')}${['اتصال', 'واتساب', 'رسالة نصية', 'بريد'].map(x => opt(x, x, c.contactPref || '')).join('')}</select>`)}${fld('قائمة الأسعار', `<select name="priceList">${opt('', 'القطاعي (السعر الأساسي)', c.priceList || '')}${(S.priceLists || []).filter(l => l.active !== false || l.id === c.priceList).map(l => opt(l.id, l.name, c.priceList || '')).join('')}</select>`)}</div>`, {
    actions: [{ label: 'حفظ', cls: 'primary', onClick: ov => { const f = readForm(ov); if (!f.name.trim()) throw new Error('الاسم مطلوب'); Object.assign(c, f, { terms: num(f.terms), limit: LIMIT_ROLES.includes((me() || {}).role) ? num(f.limit) : num(c.limit), phones: String(f.phones || '').split(/[،,]/).map(x => x.trim()).filter(Boolean) }); if (isNew) { c.no = nextNo('C', 4); S.customers.push(c); } logAct(isNew ? 'إضافة عميل' : 'تعديل عميل', c.name); commit(); return c; } }, { label: 'إلغاء', value: null }]
  });
}
