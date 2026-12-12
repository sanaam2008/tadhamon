/* =====================================================================
   المشتريات المتقدمة: طلب عرض سعر ← ردود الموردين ← المقارنة ← الترسية ← أوامر شراء مسودة
   تقييم الموردين (من البيانات الفعلية + تقييم يدوي) · طلب الاحتياج المخزني بين الفروع
   لا شيء يُرحَّل تلقائياً: الترسية تنشئ أوامر شراء «مسودة»، والاحتياج المعتمد ينشئ تحويلاً «مسودة»
   ===================================================================== */
Object.assign(XPERMS, {
  rfq_manage: ['طلبات عروض الأسعار والمقارنة', ['owner', 'gm', 'accountant', 'branch_manager', 'storekeeper']],
  rfq_award: ['ترسية عروض الموردين', ['owner', 'gm']],
  supp_eval: ['تقييم الموردين', ['owner', 'gm', 'accountant', 'branch_manager']],
  sreq_ok: ['اعتماد طلبات الاحتياج المخزني', ['owner', 'gm', 'branch_manager', 'storekeeper']]
});
const RFQ_ST = { open: ['مفتوح', 'info'], awarded: ['تمت الترسية', 'ok'], cancelled: ['ملغي', 'bad'] };
const rfqItem = l => item(l.itemId) || { code: '', name: l.desc || '—', unit: l.unit || '' };
/** سعر المورد لسطر (قبل الضريبة) */
const rfqPrice = (q, i) => { const v = q && q.prices ? q.prices[i] : null; return v === '' || v == null ? null : num(v); };
/** أفضل مورد لكل سطر: الأقل سعراً، وعند التساوي الأسرع توريداً */
function rfqBest(r) {
  return (r.lines || []).map((l, i) => {
    let best = null;
    for (const q of r.quotes || []) { const p = rfqPrice(q, i); if (p == null || p <= 0) continue; if (!best || p < best.p - 1e-9 || (Math.abs(p - best.p) < 1e-9 && num(q.lead) < num(best.q.lead))) best = { q, p }; }
    return best ? { sid: best.q.sid, price: best.p } : null;
  });
}
function rfqTotals(r) { return (r.quotes || []).map(q => ({ sid: q.sid, total: r2((r.lines || []).reduce((t, l, i) => t + (rfqPrice(q, i) || 0) * num(l.qty), 0)), n: (r.lines || []).filter((l, i) => rfqPrice(q, i) > 0).length })); }
/** الترسية: award = [sid لكل سطر] ← أوامر شراء مسودة لكل مورد */
function rfqAward(r, award) {
  if (r.status !== 'open') throw new Error('الطلب غير مفتوح');
  const groups = {};
  (r.lines || []).forEach((l, i) => { const sid = award[i]; if (!sid) return; const q = (r.quotes || []).find(x => x.sid === sid), p = rfqPrice(q, i); if (!(p > 0)) throw new Error('لا يوجد سعر من ' + ((supp(sid) || {}).name || '') + ' للسطر ' + (i + 1)); if (!l.itemId) throw new Error('السطر ' + (i + 1) + ' بدون صنف معرّف — عرّفه قبل الترسية'); (groups[sid] = groups[sid] || []).push({ itemId: l.itemId, qty: num(l.qty), price: r2(p), disc: 0 }); });
  if (!Object.keys(groups).length) throw new Error('اختر مورداً لسطر واحد على الأقل');
  const out = [];
  for (const [sid, lines] of Object.entries(groups)) {
    const q = r.quotes.find(x => x.sid === sid), d = newDoc('po');
    d.branch = r.branch || d.branch; d.partner = sid; d.lines = lines; d.memo = 'ترسية طلب عرض السعر ' + r.no; d.rfqId = r.id; d.auto = 'rfq';
    if (num(q.lead)) d.expected = addDays(today(), num(q.lead));
    S.docs.push(d); out.push(d);
  }
  Object.assign(r, { status: 'awarded', award, poIds: out.map(d => d.id), awardedBy: (me() || {}).name, awardedAt: new Date().toISOString() });
  logAct('ترسية طلب عرض سعر', r.no + ' — ' + out.length + ' أمر شراء مسودة', r.id);
  return out;
}

/* ---------- تقييم الموردين ---------- */
/** المقاييس الفعلية: الالتزام بالموعد، مدة التوريد، نسبة المرتجع، فرق السعر عن متوسط السوق، التقييم اليدوي */
function suppEval(sid, { from, to } = {}) {
  const inR = d => (!from || d >= from) && (!to || d <= to);
  const pos = docsOf('po', d => d.partner === sid && ['confirmed', 'received', 'done', 'posted'].includes(d.status) && inR(d.date));
  let onTime = 0, measured = 0, leadSum = 0;
  for (const po of pos) {
    const g = docsOf('grn', d => live(d) && d.srcId === po.id).sort(by(d => d.date))[0]; if (!g) continue;
    measured++; leadSum += Math.max(0, daysBetween(po.date, g.date)); if (!po.expected || g.date <= po.expected) onTime++;
  }
  const bills = docsOf('bill', d => live(d) && d.partner === sid && inR(d.date)), billV = sum(bills, d => docTotals(d).net);
  const retV = sum(docsOf('pret', d => live(d) && d.partner === sid && inR(d.date)), d => docTotals(d).net);
  // فرق السعر: متوسط سعر المورد للصنف ÷ متوسط سعر الصنف من كل الموردين
  const all = {}, mine = {};
  for (const b of docsOf('bill', d => live(d) && inR(d.date))) for (const l of b.lines || []) { if (!l.itemId || !(num(l.qty) > 0)) continue; const k = l.itemId, v = lineTotal(l), q = num(l.qty); const A = all[k] || (all[k] = { v: 0, q: 0, s: new Set() }); A.v += v; A.q += q; A.s.add(b.partner); if (b.partner === sid) { const M = mine[k] || (mine[k] = { v: 0, q: 0 }); M.v += v; M.q += q; } }
  let pw = 0, pv = 0;
  for (const [k, M] of Object.entries(mine)) { const A = all[k]; if (!A || A.s.size < 2 || !M.q || !A.q) continue; const diff = (M.v / M.q) / (A.v / A.q) - 1; pv += diff * M.v; pw += M.v; }
  const evs = ((supp(sid) || {}).evals || []).filter(e => inR(e.date));
  const man = evs.length ? r2(sum(evs, e => (num(e.quality) + num(e.service) + num(e.delivery)) / 3) / evs.length) : null;
  const m = { pos: pos.length, measured, onTime: measured ? r2(onTime / measured * 100) : null, lead: measured ? r2(leadSum / measured) : null, purchases: r2(billV), retPct: billV ? r2(retV / billV * 100) : null, priceDiff: pw ? r2(pv / pw * 100) : null, manual: man, evals: evs.length };
  // الدرجة من 100: موعد 35 · مرتجع 20 · سعر 20 · يدوي 25 (المقاييس بدون بيانات تُستبعد ويُعاد التوزيع)
  const parts = [];
  if (m.onTime != null) parts.push([35, m.onTime]);
  if (m.retPct != null) parts.push([20, Math.max(0, 100 - m.retPct * 10)]);
  if (m.priceDiff != null) parts.push([20, Math.max(0, Math.min(100, 70 - m.priceDiff * 3))]);
  if (m.manual != null) parts.push([25, m.manual / 5 * 100]);
  const w = sum(parts, p => p[0]); m.score = w ? Math.round(sum(parts, p => p[0] * p[1]) / w) : null;
  m.grade = m.score == null ? '—' : m.score >= 85 ? 'ممتاز' : m.score >= 70 ? 'جيد جداً' : m.score >= 55 ? 'جيد' : 'يحتاج مراجعة';
  return m;
}

/* ---------- طلب الاحتياج المخزني ---------- */
const SREQ_ST = { pending: ['بانتظار الاعتماد', 'warn'], approved: ['معتمد — تحويل مسودة', 'info'], done: ['مُنفّذ', 'ok'], rejected: ['مرفوض', 'bad'], cancelled: ['ملغي', 'muted'] };
function sreqStatus(r) { if (r.status === 'approved' && r.trfId) { const t = doc(r.trfId); if (t && live(t)) return 'done'; } return r.status; }
function sreqApprove(r, approver) {
  if (r.status !== 'pending') throw new Error('الطلب ليس بانتظار الاعتماد');
  if (!r.fromBranch || !r.toBranch || r.fromBranch === r.toBranch) throw new Error('حدد الفرع الطالب والفرع المورّد');
  const lines = (r.lines || []).filter(l => l.itemId && num(l.qty) > 0); if (!lines.length) throw new Error('لا توجد أصناف');
  const d = newDoc('trf'); d.branch = r.toBranch; d.toBranch = r.fromBranch; d.memo = 'تنفيذ طلب الاحتياج ' + r.no; d.sreqId = r.id;
  d.lines = lines.map(l => ({ itemId: l.itemId, qty: num(l.qty), price: 0, disc: 0 }));
  S.docs.push(d);
  Object.assign(r, { status: 'approved', trfId: d.id, approvedBy: (approver || me() || {}).name, approvedAt: new Date().toISOString() });
  logAct('اعتماد طلب احتياج', r.no + ' → تحويل مسودة', r.id);
  return d;
}

/* ---------- الشاشة ---------- */
const PX_TABS = [['rfq', 'طلبات عروض الأسعار'], ['eval', 'تقييم الموردين'], ['req', 'طلبات الاحتياج المخزني']];
route('procx', () => {
  const tab = CUR.q.get('t') || 'rfq';
  guard(tab === 'req' ? 'inventory' : 'purchases'); setTitle(tab === 'req' ? 'طلبات الاحتياج المخزني' : 'المشتريات المتقدمة');
  const tabs = PX_TABS.filter(([k]) => can(k === 'req' ? 'inventory' : 'purchases'));
  view().innerHTML = `<div class="tabs">${tabs.map(([k, t]) => `<a class="tab ${k === tab ? 'on' : ''}" href="#/procx?t=${k}">${t}</a>`).join('')}</div><div id="px-v"></div>`;
  const box = $('#px-v');
  if (tab === 'eval') return pxEvalPane(box);
  if (tab === 'req') return pxReqPane(box);
  const ok = canX('rfq_manage'), rows = S.rfqs.slice().sort(by(r => (r.date || '') + (r.no || ''), true));
  box.innerHTML = `${kpis([{ t: 'طلبات مفتوحة', v: rows.filter(r => r.status === 'open').length }, { t: 'بانتظار ردود', v: rows.filter(r => r.status === 'open' && (r.quotes || []).some(q => !q.received)).length }, { t: 'تمت ترسيتها', v: rows.filter(r => r.status === 'awarded').length }])}
    <div class="toolbar">${ok ? '<button class="btn primary" id="rfq-new">+ طلب عرض سعر</button>' : ''}<input type="search" id="rfq-s" placeholder="بحث برقم الطلب أو الصنف أو المورد"></div>
    <p class="muted small">ترسل الطلب لأكثر من مورد، تدخل أسعارهم، يحدد النظام الأرخص لكل صنف، وبعد الترسية ينشئ أمر شراء مسودة لكل مورد (يمر على اعتماد أوامر الشراء المعتاد).</p><div class="card" id="rfq-t"></div>`;
  const cols = [C('no', 'الرقم'), C('date', 'التاريخ'), C('title', 'الموضوع'), { k: 'n', t: 'الأصناف', f: 'num', v: r => (r.lines || []).length }, { k: 's', t: 'الموردون', v: r => (r.quotes || []).map(q => (supp(q.sid) || {}).name).filter(Boolean).join('، ') }, { k: 'rc', t: 'الردود', v: r => (r.quotes || []).filter(q => q.received).length + '/' + (r.quotes || []).length }, C('validTo', 'آخر موعد'), { k: 'st', t: 'الحالة', f: 'html', v: r => badge(...RFQ_ST[r.status]) }];
  const draw = () => { const q = $('#rfq-s').value.trim(); const rs = q ? smartFilter(rows, q, r => [r.no, r.title, ...(r.lines || []).map(l => rfqItem(l).name + ' ' + rfqItem(l).code), ...(r.quotes || []).map(x => (supp(x.sid) || {}).name)].join(' ')) : rows; $('#rfq-t').innerHTML = table(cols, rs, { onRow: 1, empty: 'لا توجد طلبات' }); bindRows($('#rfq-t'), rs, r => go('#/rfq/' + r.id)); };
  $('#rfq-s').oninput = debounce(draw, 150); draw();
  if ($('#rfq-new')) $('#rfq-new').onclick = () => pxRfqEdit();
});
async function pxRfqEdit(r, pre = {}) {
  if (!canX('rfq_manage')) return toast('لا تملك صلاحية', 'err');
  const isNew = !r; const x = r ? JSON.parse(JSON.stringify(r)) : { id: uid(), date: today(), validTo: addDays(today(), 7), branch: defaultBranch(), title: '', lines: pre.lines || [{ itemId: '', qty: 1 }], quotes: [], status: 'open' };
  const lrow = l => { const it = item(l.itemId); return `<tr><td><input class="rq-c" list="dl-items" value="${esc(it ? it.code : '')}" placeholder="رقم الصنف"></td><td class="rq-n wr">${esc(it ? it.name : (l.desc || ''))}</td><td><input class="rq-d" value="${esc(it ? '' : (l.desc || ''))}" placeholder="أو وصف حر"></td><td><input class="rq-q" type="number" step="0.01" value="${num(l.qty) || ''}"></td><td><button type="button" class="btn sm rq-x">✕</button></td></tr>`; };
  const sel = new Set((x.quotes || []).map(q => q.sid));
  const res = await modal(isNew ? 'طلب عرض سعر جديد' : 'تعديل ' + x.no, `${itemDatalist()}<div class="form-grid">${fld('الموضوع', `<input name="title" value="${esc(x.title)}" placeholder="مثال: موكيت مشروع الفندق">`)}${fld('التاريخ', `<input type="date" name="date" value="${esc(x.date)}">`)}${fld('آخر موعد للرد', `<input type="date" name="validTo" value="${esc(x.validTo || '')}">`)}${fld('الفرع', `<select name="branch">${branchOptions(x.branch)}</select>`)}${fld('ملاحظات للمورد', `<textarea name="note" rows="2">${esc(x.note || '')}</textarea>`, 'wide')}</div>
    <h4>الأصناف المطلوبة</h4><div class="tbl-wrap"><table class="tbl" id="rq-l"><thead><tr><th>رقم الصنف</th><th>الاسم</th><th>وصف حر</th><th>الكمية</th><th></th></tr></thead><tbody>${x.lines.map(lrow).join('')}</tbody></table></div><button type="button" class="btn sm" id="rq-add">+ صنف</button>
    <h4>الموردون</h4><div class="chips" id="rq-s">${S.suppliers.filter(s => s.active !== false).map(s => `<label class="chk"><input type="checkbox" value="${esc(s.id)}" ${sel.has(s.id) ? 'checked' : ''}> ${esc(s.name)}</label>`).join(' ') || '<span class="muted">لا يوجد موردون</span>'}</div>`, {
    wide: true,
    onOpen: ov => { const bind = () => { $$('.rq-x', ov).forEach(b => b.onclick = () => b.closest('tr').remove()); $$('.rq-c', ov).forEach(i => i.onchange = () => { const it = itemByCode(i.value); $('.rq-n', i.closest('tr')).textContent = it ? it.name : 'غير موجود'; }); }; $('#rq-add', ov).onclick = () => { $('#rq-l tbody', ov).insertAdjacentHTML('beforeend', lrow({ qty: 1 })); bind(); }; bind(); },
    actions: [{ label: 'حفظ', cls: 'primary', onClick: ov => {
      const f = readForm(ov);
      const lines = $$('#rq-l tbody tr', ov).map(tr => { const it = itemByCode($('.rq-c', tr).value); return { itemId: it ? it.id : '', desc: it ? '' : $('.rq-d', tr).value.trim(), unit: it ? it.unit : '', qty: num($('.rq-q', tr).value) }; }).filter(l => (l.itemId || l.desc) && l.qty > 0);
      if (!lines.length) throw new Error('أضف صنفاً واحداً على الأقل بكمية');
      const sids = $$('#rq-s input:checked', ov).map(i => i.value); if (!sids.length) throw new Error('اختر مورداً واحداً على الأقل');
      const old = {}; (x.quotes || []).forEach(q => old[q.sid] = q);
      const sameLines = !isNew && JSON.stringify((r.lines || []).map(l => [l.itemId, l.desc])) === JSON.stringify(lines.map(l => [l.itemId, l.desc]));
      Object.assign(x, { title: String(f.title || '').trim() || lines.map(l => rfqItem(l).name).slice(0, 2).join('، '), date: f.date, validTo: f.validTo, branch: f.branch, note: f.note, lines, quotes: sids.map(sid => old[sid] && sameLines ? old[sid] : { sid, prices: {}, received: false }) });
      if (isNew) { x.no = nextNo('RFQ', 4); x.by = (me() || {}).name; S.rfqs.push(x); } else Object.assign(r, x);
      logAct(isNew ? 'طلب عرض سعر' : 'تعديل طلب عرض سعر', x.no, x.id); commit(); return x;
    } }, { label: 'إلغاء', value: null }]
  });
  if (res) go('#/rfq/' + res.id);
  return res;
}
function rfqPaper(r, q) {
  const s = q ? supp(q.sid) : null;
  const body = metaGrid([['رقم الطلب', r.no], ['التاريخ', r.date], ['آخر موعد للرد', r.validTo], ...(s ? [['السادة', s.name]] : []), ['الموضوع', r.title], ['ملاحظات', r.note || '']])
    + table([C('i', 'م', 'num'), C('code', 'رقم الصنف'), C('name', 'الصنف'), C('unit', 'الوحدة'), C('qty', 'الكمية', 'num'), C('p', 'سعر الوحدة قبل الضريبة'), C('lead', 'مدة التوريد')], (r.lines || []).map((l, i) => { const it = rfqItem(l); return { i: i + 1, code: it.code, name: it.name, unit: it.unit, qty: l.qty, p: '', lead: '' }; }))
    + '<p class="muted small">نرجو تزويدنا بأفضل سعر ومدة التوريد وشروط الدفع وصلاحية العرض.</p>';
  return paper('طلب عرض سعر ' + r.no, body, { kind: 'طلب عرض سعر', sigs: ['المشتريات', 'المدير العام'] });
}
route('rfq', id => {
  guard('purchases');
  const r = S.rfqs.find(x => x.id === id); if (!r) return go('#/procx?t=rfq');
  setTitle('طلب عرض سعر ' + r.no);
  const ok = canX('rfq_manage') && r.status === 'open', best = rfqBest(r), tots = rfqTotals(r);
  const award = r.award || best.map(b => b ? b.sid : '');
  const qs = r.quotes || [];
  const head = qs.map(q => `<th class="c">${esc((supp(q.sid) || {}).name || '—')}<br><small>${q.received ? badge('وصل الرد', 'ok') : badge('بانتظار', 'warn')}</small></th>`).join('');
  const body = (r.lines || []).map((l, i) => { const it = rfqItem(l); return `<tr><td class="nw">${esc(it.code)}</td><td class="wr">${esc(it.name)}</td><td class="n">${fmtQ(l.qty)}</td>${qs.map(q => { const p = rfqPrice(q, i), isB = best[i] && best[i].sid === q.sid; return `<td class="n ${isB ? 'rfq-best' : ''}">${ok ? `<input class="rfq-p" type="number" step="0.01" data-s="${esc(q.sid)}" data-i="${i}" value="${p == null ? '' : p}">` : (p == null ? '—' : fmt(p))}${r.status !== 'cancelled' ? `<label class="rfq-aw"><input type="radio" name="aw${i}" value="${esc(q.sid)}" ${award[i] === q.sid ? 'checked' : ''} ${ok ? '' : 'disabled'}> ترسية</label>` : ''}</td>`; }).join('')}</tr>`; }).join('');
  const meta = qs.map(q => `<td>${ok ? `<input class="rfq-m" data-s="${esc(q.sid)}" data-k="lead" type="number" placeholder="أيام التوريد" value="${esc(q.lead || '')}"><input class="rfq-m" data-s="${esc(q.sid)}" data-k="terms" placeholder="شروط الدفع" value="${esc(q.terms || '')}"><input class="rfq-m" data-s="${esc(q.sid)}" data-k="valid" type="date" title="صلاحية العرض" value="${esc(q.valid || '')}">` : `<small>${esc(q.lead ? q.lead + ' يوم' : '')} ${esc(q.terms || '')}</small>`}</td>`).join('');
  view().innerHTML = `<div class="toolbar"><a class="btn" href="#/procx?t=rfq">→ رجوع</a><b>${esc(r.no)} — ${esc(r.title)}</b>${badge(...RFQ_ST[r.status])}${ok ? '<button class="btn" id="rfq-ed">تعديل</button>' : ''}<button class="btn" id="rfq-pr">طباعة الطلب</button>${ok ? '<button class="btn" id="rfq-sv">حفظ الأسعار</button>' : ''}${ok && canX('rfq_award') ? '<button class="btn primary" id="rfq-aw">ترسية وإنشاء أوامر الشراء</button>' : ''}${ok ? '<button class="btn danger" id="rfq-cx">إلغاء الطلب</button>' : ''}</div>
    ${kpis(tots.map(t => ({ t: (supp(t.sid) || {}).name || '—', v: money(t.total), s: t.n + ' من ' + (r.lines || []).length + ' صنف مسعّر' })))}
    <div class="card"><h4>مقارنة العروض (سعر الوحدة قبل الضريبة) — الأخضر الأرخص</h4><div class="tbl-wrap"><table class="tbl rfq-tbl"><thead><tr><th>رقم الصنف</th><th>الصنف</th><th class="n">الكمية</th>${head}</tr></thead><tbody>${body}<tr class="rfq-meta"><td colspan="3">التوريد والشروط</td>${meta}</tr></tbody><tfoot><tr><td colspan="3">إجمالي العرض</td>${tots.map(t => `<td class="n">${fmt(t.total)}</td>`).join('')}</tr></tfoot></table></div>
    ${ok ? `<div class="toolbar">${qs.map(q => `<label class="chk"><input type="checkbox" class="rfq-rc" data-s="${esc(q.sid)}" ${q.received ? 'checked' : ''}> وصل رد ${esc((supp(q.sid) || {}).name || '')}</label>`).join(' ')}<button class="btn sm" id="rfq-best">اختيار الأرخص لكل صنف</button></div>` : ''}</div>
    ${(r.poIds || []).length ? `<div class="card"><h4>أوامر الشراء الناتجة</h4>${(r.poIds || []).map(pid => { const d = doc(pid); return d ? `<a class="btn sm" href="#/doc/po/${esc(d.id)}">${esc(d.no || 'مسودة')} — ${esc(partnerName(d))} — ${money(docTotals(d).total)}</a>` : ''; }).join(' ')}</div>` : ''}`;
  const read = () => { for (const q of qs) { q.prices = q.prices || {}; $$(`.rfq-p[data-s="${CSS.escape(q.sid)}"]`).forEach(i => { q.prices[i.dataset.i] = i.value === '' ? '' : num(i.value); }); $$(`.rfq-m[data-s="${CSS.escape(q.sid)}"]`).forEach(i => { q[i.dataset.k] = i.dataset.k === 'lead' ? num(i.value) : i.value; }); const rc = $(`.rfq-rc[data-s="${CSS.escape(q.sid)}"]`); q.received = rc ? rc.checked : q.received || Object.values(q.prices).some(v => v !== ''); } r.award = (r.lines || []).map((l, i) => { const c = $(`input[name="aw${i}"]:checked`); return c ? c.value : ''; }); };
  if ($('#rfq-ed')) $('#rfq-ed').onclick = () => pxRfqEdit(r);
  $('#rfq-pr').onclick = async () => { if (qs.length > 1) { const sid = await modal('طباعة الطلب', `<label class="fld"><span>لمن؟</span><select id="rp-s"><option value="">نسخة عامة</option>${qs.map(q => opt(q.sid, (supp(q.sid) || {}).name || '')).join('')}</select></label>`, { actions: [{ label: 'طباعة', cls: 'primary', onClick: ov => $('#rp-s', ov).value || '_' }, { label: 'إلغاء', value: null }] }); if (!sid) return; const q = qs.find(x => x.sid === sid), s = q && supp(q.sid); showOutput('طلب عرض سعر ' + r.no, rfqPaper(r, q), { fileName: 'RFQ-' + r.no, phone: s && s.phone, waText: 'طلب عرض سعر ' + r.no + ' من ' + S.settings.company }); } else { const q = qs[0], s = q && supp(q.sid); showOutput('طلب عرض سعر ' + r.no, rfqPaper(r, q), { fileName: 'RFQ-' + r.no, phone: s && s.phone, waText: 'طلب عرض سعر ' + r.no + ' من ' + S.settings.company }); } };
  if ($('#rfq-sv')) $('#rfq-sv').onclick = () => { read(); logAct('تحديث أسعار طلب عرض', r.no, r.id); commit(); toast('حُفظت الأسعار'); ROUTES.rfq(r.id); };
  if ($('#rfq-best')) $('#rfq-best').onclick = () => { read(); const b = rfqBest(r); r.award = b.map(x => x ? x.sid : ''); commit(); ROUTES.rfq(r.id); };
  if ($('#rfq-aw')) $('#rfq-aw').onclick = async () => {
    read(); const aw = r.award, n = aw.filter(Boolean).length;
    const by = {}; (r.lines || []).forEach((l, i) => { if (aw[i]) by[aw[i]] = r2((by[aw[i]] || 0) + (rfqPrice(r.quotes.find(q => q.sid === aw[i]), i) || 0) * num(l.qty)); });
    if (!(await confirmBox(`ترسية ${n} من ${(r.lines || []).length} صنف:\n${Object.entries(by).map(([s, v]) => '• ' + ((supp(s) || {}).name || '') + ': ' + money(v) + ' قبل الضريبة').join('\n')}\n\nينشئ أمر شراء مسودة لكل مورد.`))) return;
    try { const pos = rfqAward(r, aw); commit(); toast('أُنشئ ' + pos.length + ' أمر شراء مسودة'); ROUTES.rfq(r.id); } catch (e) { toast(e.message, 'err'); }
  };
  if ($('#rfq-cx')) $('#rfq-cx').onclick = async () => { const rs = await promptBox('إلغاء الطلب', 'السبب'); if (!rs) return; r.status = 'cancelled'; r.cancelReason = rs; logAct('إلغاء طلب عرض سعر', r.no + ' — ' + rs, r.id); commit(); ROUTES.rfq(r.id); };
});
function pxEvalPane(box) {
  const y = CUR.q.get('y') || yearOf(today()), from = y + '-01-01', to = y + '-12-31';
  const rows = S.suppliers.map(s => ({ s, ...suppEval(s.id, { from, to }) })).filter(r => r.pos || r.purchases || r.evals).sort(by(r => r.score == null ? -1 : r.score, true));
  const ok = canX('supp_eval'), cls = g => ({ 'ممتاز': 'ok', 'جيد جداً': 'info', 'جيد': 'muted', 'يحتاج مراجعة': 'bad' }[g] || 'muted');
  box.innerHTML = `<div class="toolbar">${fld('السنة', `<input id="ev-y" type="number" value="${esc(y)}">`)}<a class="btn" href="#/reports?r=p-supp-eval">التقرير الكامل</a></div>
    <p class="muted small">الدرجة من 100: الالتزام بموعد التوريد 35% · نسبة المرتجع 20% · السعر مقارنة بباقي الموردين لنفس الصنف 20% · تقييمك اليدوي (الجودة والتعامل والتوريد) 25%. المقياس اللي ما له بيانات يُستبعد. التقييم وقائع للمراجعة وليس حكماً على المورد.</p>
    <div class="card" id="ev-t">${table([{ k: 'n', t: 'المورد', v: r => r.s.name }, C('pos', 'أوامر الشراء', 'num'), { k: 'ot', t: 'في الموعد', f: 'pct', v: r => r.onTime }, { k: 'ld', t: 'متوسط التوريد (يوم)', f: 'num', v: r => r.lead }, C('purchases', 'المشتريات', 'money'), { k: 'rt', t: 'المرتجع', f: 'pct', v: r => r.retPct }, { k: 'pd', t: 'فرق السعر عن المتوسط', f: 'pct', v: r => r.priceDiff }, { k: 'mn', t: 'التقييم اليدوي /5', f: 'num', v: r => r.manual }, { k: 'sc', t: 'الدرجة', f: 'num', v: r => r.score }, { k: 'g', t: 'التصنيف', f: 'html', v: r => badge(r.grade, cls(r.grade)) }], rows, { onRow: ok ? 1 : 0, empty: 'لا توجد بيانات شراء لهذه السنة' })}</div>
    ${ok ? `<div class="toolbar"><select id="ev-s">${suppOptions('')}</select><button class="btn" id="ev-add">+ تقييم يدوي لمورد</button></div>` : ''}`;
  $('#ev-y').onchange = e => go('#/procx?t=eval&y=' + e.target.value);
  if (ok) { bindRows($('#ev-t'), rows, r => pxEvalAdd(r.s)); $('#ev-add').onclick = () => { const s = supp($('#ev-s').value); if (s) pxEvalAdd(s); }; }
}
async function pxEvalAdd(s) {
  const sc = n => `<select name="${n}">${[5, 4, 3, 2, 1].map(v => opt(v, v + ' — ' + ['', 'ضعيف', 'مقبول', 'جيد', 'جيد جداً', 'ممتاز'][v], 4)).join('')}</select>`;
  const hist = (s.evals || []).slice().reverse();
  const r = await modal('تقييم ' + s.name, `<div class="form-grid">${fld('التاريخ', `<input type="date" name="date" value="${today()}">`)}${fld('جودة البضاعة', sc('quality'))}${fld('التعامل والاستجابة', sc('service'))}${fld('الالتزام بالتوريد', sc('delivery'))}${fld('ملاحظات', '<textarea name="note" rows="2"></textarea>', 'wide')}</div>${hist.length ? '<h4>التقييمات السابقة</h4>' + table([C('date', 'التاريخ'), C('quality', 'الجودة', 'num'), C('service', 'التعامل', 'num'), C('delivery', 'التوريد', 'num'), C('note', 'ملاحظات'), C('by', 'بواسطة')], hist) : ''}`, {
    wide: true, actions: [{ label: 'حفظ', cls: 'primary', onClick: ov => { const f = readForm(ov); (s.evals = s.evals || []).push({ date: f.date || today(), quality: num(f.quality), service: num(f.service), delivery: num(f.delivery), note: f.note || '', by: (me() || {}).name }); logAct('تقييم مورد', s.name); commit(); return true; } }, { label: 'إغلاق', value: null }]
  });
  if (r) ROUTES.procx();
}
function pxReqPane(box) {
  const mine = myBranches().map(b => b.id), all = ['owner', 'gm', 'accountant'].includes((me() || {}).role);
  const rows = S.stockReqs.filter(r => all || mine.includes(r.fromBranch) || mine.includes(r.toBranch)).slice().sort(by(r => (r.date || '') + (r.no || ''), true));
  const pend = rows.filter(r => r.status === 'pending');
  box.innerHTML = `${kpis([{ t: 'بانتظار الاعتماد', v: pend.length, cls: pend.length ? 'warn' : '' }, { t: 'معتمدة لم تُنفّذ', v: rows.filter(r => sreqStatus(r) === 'approved').length }, { t: 'منفّذة', v: rows.filter(r => sreqStatus(r) === 'done').length }])}
    <div class="toolbar"><button class="btn primary" id="sr-new">+ طلب احتياج</button></div>
    <p class="muted small">الفرع يطلب أصنافاً من مستودع أو فرع آخر. بعد الاعتماد ينشئ النظام «تحويل بين الفروع» مسودة، والتحويل يترحّل بالطريقة المعتادة بعد تجهيز البضاعة.</p>
    <div class="card" id="sr-t">${table([C('no', 'الرقم'), C('date', 'التاريخ'), { k: 'f', t: 'الفرع الطالب', v: r => branchName(r.fromBranch) }, { k: 't', t: 'من مستودع', v: r => branchName(r.toBranch) }, { k: 'n', t: 'الأصناف', f: 'num', v: r => (r.lines || []).length }, C('need', 'مطلوب قبل'), C('by', 'الطالب'), { k: 'st', t: 'الحالة', f: 'html', v: r => badge(...SREQ_ST[sreqStatus(r)]) }], rows, { onRow: 1, empty: 'لا توجد طلبات' })}</div>`;
  bindRows($('#sr-t'), rows, pxReqView);
  $('#sr-new').onclick = () => pxReqNew();
}
async function pxReqNew() {
  if (S.branches.length < 2) return toast('يحتاج فرعين على الأقل', 'err');
  const fromB = defaultBranch(), toB = (S.branches.find(b => b.id !== fromB && b.active !== false) || {}).id;
  const lrow = () => `<tr><td><input class="sl-c" list="dl-items" placeholder="رقم الصنف"></td><td class="sl-n wr"></td><td class="sl-h n"></td><td><input class="sl-q" type="number" step="0.01"></td><td><input class="sl-m"></td><td><button type="button" class="btn sm sl-x">✕</button></td></tr>`;
  const r = await modal('طلب احتياج مخزني', `${itemDatalist()}<div class="form-grid">${fld('الفرع الطالب', `<select name="fromBranch">${branchOptions(fromB, false)}</select>`)}${fld('من مستودع / فرع', `<select name="toBranch">${activeBranches().map(b => opt(b.id, b.name, toB)).join('')}</select>`)}${fld('مطلوب قبل', `<input type="date" name="need" value="${addDays(today(), 3)}">`)}${fld('السبب', '<input name="reason" placeholder="مثال: نقص في المعرض / طلب عميل">')}</div>
    <div class="tbl-wrap"><table class="tbl" id="sl"><thead><tr><th>رقم الصنف</th><th>الصنف</th><th class="n">المتوفر عند المورّد</th><th>الكمية</th><th>ملاحظة</th><th></th></tr></thead><tbody>${lrow()}</tbody></table></div><button type="button" class="btn sm" id="sl-add">+ صنف</button>`, {
    wide: true,
    onOpen: ov => { const bind = () => { $$('.sl-x', ov).forEach(b => b.onclick = () => b.closest('tr').remove()); $$('.sl-c', ov).forEach(i => i.onchange = () => { const it = itemByCode(i.value), tr = i.closest('tr'); $('.sl-n', tr).textContent = it ? it.name : 'غير موجود'; $('.sl-h', tr).textContent = it ? fmtQ(stockQty(it.id, $('[name=toBranch]', ov).value)) : ''; }); }; $('#sl-add', ov).onclick = () => { $('#sl tbody', ov).insertAdjacentHTML('beforeend', lrow()); bind(); }; bind(); },
    actions: [{ label: 'إرسال الطلب', cls: 'primary', onClick: ov => {
      const f = readForm(ov); if (f.fromBranch === f.toBranch) throw new Error('اختر مستودعاً مختلفاً عن الفرع الطالب');
      const lines = $$('#sl tbody tr', ov).map(tr => { const it = itemByCode($('.sl-c', tr).value); return { itemId: it ? it.id : '', qty: num($('.sl-q', tr).value), note: $('.sl-m', tr).value }; }).filter(l => l.itemId && l.qty > 0);
      if (!lines.length) throw new Error('أضف صنفاً بكمية');
      const x = { id: uid(), no: nextNo('SRQ', 4), date: today(), fromBranch: f.fromBranch, toBranch: f.toBranch, branch: f.fromBranch, need: f.need, reason: f.reason, lines, status: 'pending', by: (me() || {}).name, byId: SESSION.userId };
      S.stockReqs.push(x); logAct('طلب احتياج مخزني', x.no, x.id); commit(); return x;
    } }, { label: 'إلغاء', value: null }]
  });
  if (r) { toast('أُرسل الطلب ' + r.no); ROUTES.procx(); }
}
function pxReqView(r) {
  const st = sreqStatus(r), okA = canX('sreq_ok') && r.status === 'pending' && (['owner', 'gm'].includes((me() || {}).role) || myBranches().some(b => b.id === r.toBranch));
  const content = metaGrid([['الرقم', r.no], ['التاريخ', r.date], ['الفرع الطالب', branchName(r.fromBranch)], ['من مستودع', branchName(r.toBranch)], ['مطلوب قبل', r.need], ['السبب', r.reason], ['الطالب', r.by], ['اعتمده', r.approvedBy || ''], ['سبب الرفض', r.rejectReason || '']])
    + table([C('code', 'رقم الصنف'), C('name', 'الصنف'), C('qty', 'المطلوب', 'num'), C('have', 'المتوفر عند المورّد', 'num'), C('note', 'ملاحظة')], (r.lines || []).map(l => { const it = item(l.itemId) || {}; return { code: it.code, name: it.name, qty: l.qty, have: stockQty(l.itemId, r.toBranch), note: l.note }; }));
  modal('طلب احتياج ' + r.no, badge(...SREQ_ST[st]) + content, {
    wide: true, actions: [{ label: 'طباعة', onClick: () => { showOutput('طلب احتياج ' + r.no, paper('طلب احتياج مخزني ' + r.no, content, { kind: 'طلب احتياج مخزني', sigs: ['الطالب', 'أمين المستودع', 'المدير'] }), { fileName: r.no }); return false; } },
      ...(okA ? [{ label: 'اعتماد وإنشاء تحويل', cls: 'primary', onClick: () => { const d = sreqApprove(r); commit(); toast('أُنشئ تحويل مسودة'); go('#/doc/trf/' + d.id); return true; } }, { label: 'رفض', cls: 'danger', onClick: async () => { const rs = await promptBox('رفض الطلب', 'السبب'); if (!rs) return false; r.status = 'rejected'; r.rejectReason = rs; r.approvedBy = (me() || {}).name; logAct('رفض طلب احتياج', r.no + ' — ' + rs, r.id); commit(); ROUTES.procx(); return true; } }] : []),
      ...(r.status === 'pending' && r.byId === SESSION.userId ? [{ label: 'سحب الطلب', onClick: () => { r.status = 'cancelled'; logAct('سحب طلب احتياج', r.no, r.id); commit(); ROUTES.procx(); return true; } }] : []),
      ...(r.trfId && doc(r.trfId) ? [{ label: 'فتح التحويل', onClick: () => { go('#/doc/trf/' + r.trfId); return true; } }] : []),
      { label: 'إغلاق', value: null }]
  });
}

/* ---------- التقارير ---------- */
R('p-supp-eval', 'المشتريات', 'تقييم الموردين', F => { const rows = S.suppliers.map(s => ({ s, ...suppEval(s.id, F) })).filter(r => r.pos || r.purchases || r.evals).sort(by(r => r.score == null ? -1 : r.score, true)).map(r => ({ name: r.s.name, pos: r.pos, ot: r.onTime, lead: r.lead, pur: r.purchases, ret: r.retPct, pd: r.priceDiff, man: r.manual, sc: r.score, g: r.grade })); return { cols: [C('name', 'المورد'), C('pos', 'أوامر الشراء', 'num'), C('ot', 'في الموعد', 'pct'), C('lead', 'متوسط التوريد (يوم)', 'num'), C('pur', 'المشتريات', 'money'), C('ret', 'المرتجع', 'pct'), C('pd', 'فرق السعر عن المتوسط', 'pct'), C('man', 'التقييم اليدوي /5', 'num'), C('sc', 'الدرجة', 'num'), C('g', 'التصنيف')], rows, note: 'فرق السعر موجب = أغلى من متوسط باقي الموردين لنفس الصنف. التقييم وقائع للمراجعة.' }; }, { cost: 1 });
R('p-rfq', 'المشتريات', 'سجل طلبات عروض الأسعار', F => { const rows = S.rfqs.filter(r => inP(r.date, F) && inB(r.branch, F)).map(r => { const t = rfqTotals(r).filter(x => x.n), lo = t.length ? Math.min(...t.map(x => x.total)) : 0, hi = t.length ? Math.max(...t.map(x => x.total)) : 0; return { no: r.no, date: r.date, title: r.title, n: (r.lines || []).length, s: (r.quotes || []).length, rc: (r.quotes || []).filter(q => q.received).length, lo, hi, save: r2(hi - lo), st: RFQ_ST[r.status][0] }; }); return { cols: [C('no', 'الرقم'), C('date', 'التاريخ'), C('title', 'الموضوع'), C('n', 'الأصناف', 'num'), C('s', 'الموردون', 'num'), C('rc', 'الردود', 'num'), C('lo', 'أقل عرض', 'money'), C('hi', 'أعلى عرض', 'money'), C('save', 'الفرق', 'money'), C('st', 'الحالة')], rows, total: totals(rows, ['save']), note: 'الفرق = ما وُفّر باختيار أقل عرض بدل أعلاه.' }; });
R('i-sreq', 'المخزون', 'طلبات الاحتياج المخزني', F => { const rows = S.stockReqs.filter(r => inP(r.date, F) && (!F.b || r.fromBranch === F.b || r.toBranch === F.b)).map(r => ({ no: r.no, date: r.date, f: branchName(r.fromBranch), t: branchName(r.toBranch), n: (r.lines || []).length, need: r.need, by: r.by, ap: r.approvedBy || '', st: SREQ_ST[sreqStatus(r)][0], late: sreqStatus(r) === 'pending' && r.need && r.need < today() ? 'متأخر' : '' })); return { cols: [C('no', 'الرقم'), C('date', 'التاريخ'), C('f', 'الطالب'), C('t', 'المورّد'), C('n', 'الأصناف', 'num'), C('need', 'مطلوب قبل'), C('by', 'بواسطة'), C('ap', 'اعتمده'), C('st', 'الحالة'), C('late', 'تنبيه')], rows, note: '' }; });
