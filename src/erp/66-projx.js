/* =====================================================================
   المشاريع: جدول الكميات (BOQ) والمستخلصات
   • جدول الكميات: بنود المشروع بالوحدة والكمية وسعر الوحدة (قبل الضريبة)
   • المستخلص: الكمية المنفذة تراكمياً لكل بند ← قيمة الفترة = التراكمي − السابق
     مدين العملاء (الصافي) + محتجزات الضمان + استرداد الدفعة المقدمة / دائن إيراد المشاريع + ضريبة المخرجات
   • صرف المحتجزات عند التسليم النهائي بقيد مستقل
   ===================================================================== */
Object.assign(XPERMS, {
  proj_boq: ['إعداد جدول الكميات', ['owner', 'gm', 'accountant', 'branch_manager', 'sales_manager']],
  proj_bill: ['ترحيل المستخلصات', ['owner', 'gm', 'accountant']]
});
const boqTotal = p => r2(sum(p.boq || [], b => num(b.qty) * num(b.price)));
const projBills = p => (S.progBills || []).filter(b => b.projectId === p.id).sort(by(b => (b.date || '') + (b.no || '')));
const projBillsLive = p => projBills(p).filter(b => b.status === 'posted');
/** التراكمي المنفذ لكل بند حتى آخر مستخلص مرحّل */
function boqCum(p, exceptId) { const m = {}; const last = projBillsLive(p).filter(b => b.id !== exceptId).slice(-1)[0]; for (const l of (last && last.lines) || []) m[l.boqId] = num(l.cum); return m; }
const projBilledGross = p => r2(sum(projBillsLive(p).filter(b => b.kind !== 'release'), 'gross'));
const projRetention = p => r2(sum(projBillsLive(p), b => b.kind === 'release' ? -num(b.retention) : num(b.retention)));
const projAdvRecovered = p => r2(sum(projBillsLive(p), 'advance'));
/** حساب المستخلص من الكميات التراكمية */
function progCalc(p, cumMap, { retPct = 0, advance = 0 } = {}) {
  const prev = boqCum(p);
  const lines = (p.boq || []).map(b => { const cum = Math.min(num(cumMap[b.id] ?? prev[b.id] ?? 0), num(b.qty) * 1.1); const pq = num(prev[b.id] || 0); return { boqId: b.id, desc: b.desc, unit: b.unit, qty: num(b.qty), price: num(b.price), prev: pq, cum, cur: r3(cum - pq), amt: r2((cum - pq) * num(b.price)), cumAmt: r2(cum * num(b.price)) }; });
  const gross = r2(sum(lines, 'amt')), retention = r2(gross * num(retPct) / 100), adv = r2(Math.min(num(advance), gross)), vat = r2(gross * vatRate()), due = r2(gross + vat - retention - adv);
  return { lines, gross, retention, advance: adv, vat, due, cumAmt: r2(sum(lines, 'cumAmt')), pct: boqTotal(p) ? r2(sum(lines, 'cumAmt') / boqTotal(p) * 100) : 0 };
}
function progPost(p, b) {
  const c = cust(p.customerId); if (!c) throw new Error('حدد عميل المشروع أولاً');
  if (b.kind === 'release') {
    const amt = r2(num(b.retention)); if (!(amt > 0)) throw new Error('لا توجد محتجزات');
    if (amt > projRetention(p) + 0.009) throw new Error('المبلغ أكبر من المحتجزات (' + money(projRetention(p)) + ')');
    b.no = nextNo('PBR', 4);
    const j = postJE({ date: b.date, memo: 'صرف محتجزات الضمان — ' + p.name, ref: b.no, refType: 'progbill', refId: b.id, branch: p.branch, projectId: p.id, lines: [{ acc: L('ar'), dr: amt, party: c.id }, { acc: fxAcc('retention'), cr: amt, party: c.id }] });
    Object.assign(b, { jeId: j && j.id, status: 'posted', gross: 0, vat: 0, due: amt });
  } else {
    if (!(num(b.gross) > 0)) throw new Error('لا توجد كميات منفذة جديدة في هذا المستخلص');
    if (num(b.advance) > r2(num(p.advanceRecv) - projAdvRecovered(p)) + 0.009) throw new Error('استرداد الدفعة المقدمة أكبر من المتبقي منها');
    b.no = nextNo('PB', 4);
    const rev = DL('المشاريع', 'sales');
    const j = postJE({ date: b.date, memo: 'مستخلص ' + b.seq + ' — ' + p.name, ref: b.no, refType: 'progbill', refId: b.id, branch: p.branch, projectId: p.id, lines: [
      { acc: L('ar'), dr: b.due, party: c.id }, { acc: fxAcc('retention'), dr: b.retention, party: c.id }, { acc: L('deposits'), dr: b.advance, party: c.id },
      { acc: rev, cr: b.gross }, { acc: L('vatOut'), cr: b.vat }] });
    Object.assign(b, { jeId: j && j.id, status: 'posted' });
  }
  b.by = (me() || {}).name; b.at = new Date().toISOString();
  if (!S.progBills.includes(b)) S.progBills.push(b);
  logAct(b.kind === 'release' ? 'صرف محتجزات' : 'ترحيل مستخلص', b.no + ' — ' + p.name, b.id);
  return b;
}
function progCancel(b, reason) {
  const p = S.projects.find(x => x.id === b.projectId);
  if (b.kind !== 'release' && projBillsLive(p).slice(-1)[0] !== b) throw new Error('ألغِ المستخلصات اللاحقة أولاً');
  if (b.jeId) reverseJE(b.jeId, 'إلغاء ' + b.no);
  b.status = 'cancelled'; b.cancelReason = reason; b.cancelledBy = (me() || {}).name;
  logAct('إلغاء مستخلص', b.no + ' — ' + reason, b.id);
}
/* إيراد المستخلصات يدخل في ملخص المشروع (المفوتر والربح) */
{ const pf0 = projectFin; projectFin = function (p) { const f = pf0(p), bs = projBillsLive(p).filter(b => b.kind !== 'release'), g = r2(sum(bs, 'gross')), t = r2(sum(bs, b => num(b.gross) + num(b.vat))); return { ...f, invoiced: r2(f.invoiced + t), profit: r2(f.profit + g), remaining: r2(f.remaining - t), progGross: g }; }; }

/* ---------- الشاشة ---------- */
route('projx', id => {
  guard('projects');
  const p = S.projects.find(x => x.id === id);
  if (!p) { setTitle('جداول الكميات والمستخلصات'); const rows = S.projects.filter(x => x.status !== 'ملغي'); view().innerHTML = `<div class="toolbar"><a class="btn" href="#/projects">المشاريع</a></div><p class="muted small">اختر مشروعاً لإعداد جدول الكميات وإصدار المستخلصات.</p><div class="card" id="pj-t">${table([C('no', 'الرقم'), C('name', 'المشروع'), { k: 'c', t: 'العميل', v: x => (cust(x.customerId) || {}).name }, C('contractValue', 'قيمة العقد', 'money'), { k: 'bq', t: 'جدول الكميات', f: 'money', v: boqTotal }, { k: 'n', t: 'المستخلصات', f: 'num', v: x => projBillsLive(x).filter(b => b.kind !== 'release').length }, { k: 'g', t: 'المنفذ', f: 'money', v: projBilledGross }, { k: 'pc', t: 'نسبة الإنجاز', f: 'pct', v: x => boqTotal(x) ? r2(projBilledGross(x) / boqTotal(x) * 100) : 0 }, C('status', 'الحالة')], rows, { onRow: 1, empty: 'لا توجد مشاريع' })}</div>`; bindRows($('#pj-t'), rows, x => go('#/projx/' + x.id)); return; }
  setTitle('المشروع ' + p.no + ' — ' + p.name);
  const okB = canX('proj_boq'), okP = canX('proj_bill'), bills = projBills(p), done = projBilledGross(p), tot = boqTotal(p), ret = projRetention(p);
  const prev = boqCum(p);
  view().innerHTML = `<div class="toolbar"><a class="btn" href="#/projx">→ المشاريع</a><b>${esc(p.no)} — ${esc(p.name)}</b>${badge(p.status, 'info')}<span class="muted">العميل: ${esc((cust(p.customerId) || {}).name || '—')}</span></div>
    ${kpis([{ t: 'قيمة العقد', v: money(p.contractValue) }, { t: 'جدول الكميات', v: money(tot), s: tot && num(p.contractValue) && Math.abs(tot - num(p.contractValue)) > 1 ? 'يختلف عن العقد بـ ' + fmt(tot - num(p.contractValue)) : '' }, { t: 'المنفذ والمستخلص', v: money(done), s: tot ? r2(done / tot * 100) + '% إنجاز' : '' }, { t: 'محتجزات الضمان', v: money(ret) }, { t: 'الدفعة المقدمة المتبقية', v: money(r2(num(p.advanceRecv) - projAdvRecovered(p))) }])}
    <div class="card"><div class="toolbar"><h4>جدول الكميات</h4>${okB ? '<button class="btn sm" id="bq-ed">تعديل البنود</button><button class="btn sm" id="bq-set">إعدادات المستخلص</button>' : ''}</div>
    ${table([C('code', 'البند'), C('desc', 'الوصف'), C('unit', 'الوحدة'), C('qty', 'الكمية', 'num'), C('price', 'سعر الوحدة', 'money'), { k: 't', t: 'الإجمالي', f: 'money', v: b => r2(num(b.qty) * num(b.price)) }, { k: 'd', t: 'المنفذ', f: 'num', v: b => prev[b.id] || 0 }, { k: 'pc', t: 'الإنجاز', f: 'pct', v: b => num(b.qty) ? r2((prev[b.id] || 0) / num(b.qty) * 100) : 0 }], p.boq || [], { empty: 'لا توجد بنود — أضف بنود جدول الكميات', total: { t: tot } })}</div>
    <div class="card"><div class="toolbar"><h4>المستخلصات</h4>${okP && (p.boq || []).length ? '<button class="btn primary" id="pb-new">+ مستخلص جديد</button>' : ''}${okP && ret > 0 ? '<button class="btn" id="pb-rel">صرف المحتجزات</button>' : ''}</div>
    <div id="pb-t">${table([C('no', 'الرقم'), C('seq', 'المستخلص', 'num'), C('date', 'التاريخ'), { k: 'k', t: 'النوع', v: b => b.kind === 'release' ? 'صرف محتجزات' : 'مستخلص' }, C('gross', 'قيمة الأعمال', 'money'), C('vat', 'الضريبة', 'money'), C('retention', 'المحتجز', 'money'), C('advance', 'استرداد المقدمة', 'money'), C('due', 'المستحق', 'money'), C('pct', 'الإنجاز التراكمي', 'pct'), { k: 's', t: 'الحالة', f: 'html', v: b => statusBadge(b.status) }], bills, { onRow: 1, empty: 'لا توجد مستخلصات' })}</div></div>`;
  bindRows($('#pb-t'), bills, b => pjBillView(p, b));
  if ($('#bq-ed')) $('#bq-ed').onclick = () => pjBoqEdit(p);
  if ($('#bq-set')) $('#bq-set').onclick = async () => { const r = await editModal('إعدادات مستخلصات ' + p.name, [{ k: 'retPct', t: 'نسبة محتجز الضمان %', type: 'number' }, { k: 'advanceRecv', t: 'الدفعة المقدمة المستلمة (مسجلة في عربون العملاء)', type: 'number' }, { k: 'advPct', t: 'نسبة استرداد المقدمة من كل مستخلص %', type: 'number' }], p, { onSave: o => logAct('إعدادات مستخلصات', o.name) }); if (r) ROUTES.projx(p.id); };
  if ($('#pb-new')) $('#pb-new').onclick = () => pjBillNew(p);
  if ($('#pb-rel')) $('#pb-rel').onclick = async () => { const v = await promptBox('صرف محتجزات الضمان', 'المبلغ (المتاح ' + fmt(ret) + ')', ret, 'number'); if (!v) return; const b = { id: uid(), projectId: p.id, kind: 'release', date: today(), retention: r2(num(v)), branch: p.branch }; const snap = { j: S.journals.length, seq: { ...S.seq }, a: S.accounts.length }; try { progPost(p, b); commit(); toast('رُحّل صرف المحتجزات'); } catch (e) { S.journals.length = snap.j; S.seq = snap.seq; S.accounts.length = snap.a; S.progBills = S.progBills.filter(x => x !== b); toast(e.message, 'err'); } ROUTES.projx(p.id); };
});
async function pjBoqEdit(p) {
  const used = new Set(projBillsLive(p).flatMap(b => (b.lines || []).filter(l => num(l.cum) > 0).map(l => l.boqId)));
  const row = b => `<tr data-id="${esc(b.id || '')}"><td><input class="bq-c" value="${esc(b.code || '')}" size="5"></td><td><input class="bq-d" value="${esc(b.desc || '')}"></td><td><input class="bq-u" value="${esc(b.unit || 'م²')}" size="5"></td><td><input class="bq-q" type="number" step="0.01" value="${num(b.qty) || ''}"></td><td><input class="bq-p" type="number" step="0.01" value="${num(b.price) || ''}"></td><td>${used.has(b.id) ? '<span class="muted small">عليه مستخلص</span>' : '<button type="button" class="btn sm bq-x">✕</button>'}</td></tr>`;
  const r = await modal('جدول كميات ' + p.name, `<p class="muted small">الأسعار قبل الضريبة. يمكنك لصق بنود من Excel (الوصف، الوحدة، الكمية، السعر) في الجدول.</p><div class="tbl-wrap"><table class="tbl" id="bq"><thead><tr><th>البند</th><th>الوصف</th><th>الوحدة</th><th>الكمية</th><th>سعر الوحدة</th><th></th></tr></thead><tbody>${(p.boq || []).map(row).join('')}${(p.boq || []).length ? '' : row({ code: '1' })}</tbody></table></div><button type="button" class="btn sm" id="bq-add">+ بند</button> <b id="bq-sum"></b>`, {
    wide: true,
    onOpen: ov => { const tot = () => { $('#bq-sum', ov).textContent = 'الإجمالي ' + fmt(sum($$('#bq tbody tr', ov), tr => num($('.bq-q', tr).value) * num($('.bq-p', tr).value))); }; const bind = () => { $$('.bq-x', ov).forEach(b => b.onclick = () => { b.closest('tr').remove(); tot(); }); $$('#bq input', ov).forEach(i => i.oninput = tot); }; $('#bq-add', ov).onclick = () => { $('#bq tbody', ov).insertAdjacentHTML('beforeend', row({ code: String($$('#bq tbody tr', ov).length + 1) })); bind(); }; bind(); tot();
      $('#bq', ov).addEventListener('paste', e => { const t = (e.clipboardData || window.clipboardData).getData('text'); if (!t || !/\t/.test(t)) return; e.preventDefault(); for (const ln of t.split(/\r?\n/).filter(x => x.trim())) { const c = ln.split('\t'); const n = c.length >= 5 ? 1 : 0; $('#bq tbody', ov).insertAdjacentHTML('beforeend', row({ code: n ? c[0] : String($$('#bq tbody tr', ov).length + 1), desc: c[n], unit: c[n + 1], qty: num(String(c[n + 2] || '').replace(/,/g, '')), price: num(String(c[n + 3] || '').replace(/,/g, '')) })); } bind(); tot(); }); },
    actions: [{ label: 'حفظ', cls: 'primary', onClick: ov => { const boq = $$('#bq tbody tr', ov).map(tr => ({ id: tr.dataset.id || uid(), code: $('.bq-c', tr).value.trim(), desc: $('.bq-d', tr).value.trim(), unit: $('.bq-u', tr).value.trim(), qty: num($('.bq-q', tr).value), price: num($('.bq-p', tr).value) })).filter(b => b.desc && b.qty > 0); for (const id of used) if (!boq.some(b => b.id === id)) throw new Error('لا يمكن حذف بند عليه مستخلص'); const cum = boqCum(p); for (const b of boq) if (num(cum[b.id]) > b.qty * 1.1 + 1e-9) throw new Error('كمية البند «' + b.desc + '» أقل من المنفذ'); p.boq = boq; logAct('تعديل جدول الكميات', p.name + ' — ' + boq.length + ' بند'); commit(); return true; } }, { label: 'إلغاء', value: null }]
  });
  if (r) ROUTES.projx(p.id);
}
async function pjBillNew(p) {
  const prev = boqCum(p), seq = projBillsLive(p).filter(b => b.kind !== 'release').length + 1, advLeft = r2(num(p.advanceRecv) - projAdvRecovered(p));
  const r = await modal('المستخلص رقم ' + seq + ' — ' + p.name, `<div class="form-grid">${fld('التاريخ', `<input type="date" name="date" value="${today()}">`)}${fld('عن الفترة', `<input name="period" placeholder="مثال: حتى نهاية ${esc(monthName(monthOf(today())))}">`)}${fld('محتجز الضمان %', `<input type="number" step="0.01" name="retPct" value="${num(p.retPct)}">`)}${fld('استرداد الدفعة المقدمة (المتبقي ' + fmt(advLeft) + ')', `<input type="number" step="0.01" name="advance" value="0">`)}</div>
    <p class="muted small">أدخل الكمية المنفذة <b>تراكمياً</b> حتى تاريخ المستخلص (تشمل السابق).</p>
    <div class="tbl-wrap"><table class="tbl" id="pbl"><thead><tr><th>البند</th><th>الوصف</th><th class="n">كمية العقد</th><th class="n">السابق</th><th>التراكمي الحالي</th><th class="n">الحالي</th><th class="n">القيمة</th></tr></thead><tbody>${(p.boq || []).map(b => `<tr data-id="${esc(b.id)}"><td>${esc(b.code)}</td><td class="wr">${esc(b.desc)}</td><td class="n">${fmtQ(b.qty)} ${esc(b.unit)}</td><td class="n">${fmtQ(prev[b.id] || 0)}</td><td><input class="pb-c" type="number" step="0.01" value="${num(prev[b.id] || 0)}"></td><td class="n pb-q"></td><td class="n pb-a"></td></tr>`).join('')}</tbody></table></div><div id="pb-k"></div>`, {
    wide: true,
    onOpen: ov => { const calc = () => { const m = {}; $$('#pbl tbody tr', ov).forEach(tr => m[tr.dataset.id] = num($('.pb-c', tr).value)); const f = readForm(ov), c = progCalc(p, m, { retPct: num(f.retPct), advance: Math.min(num(f.advance), advLeft) }); $$('#pbl tbody tr', ov).forEach((tr, i) => { const l = c.lines[i]; $('.pb-q', tr).textContent = fmtQ(l.cur); $('.pb-a', tr).textContent = fmt(l.amt); $('.pb-c', tr).classList.toggle('bad', l.cur < -1e-9); }); $('#pb-k', ov).innerHTML = kpis([{ t: 'قيمة الأعمال', v: money(c.gross) }, { t: 'الضريبة', v: money(c.vat) }, { t: 'محتجز الضمان', v: money(c.retention) }, { t: 'استرداد المقدمة', v: money(c.advance) }, { t: 'المستحق للدفع', v: money(c.due) }, { t: 'الإنجاز التراكمي', v: c.pct + '%' }]); ov._c = c; ov._m = m; };
      $$('input', ov).forEach(i => i.oninput = calc); if (num(p.advPct) && advLeft > 0) { setTimeout(() => { const m = {}; calc(); $('[name=advance]', ov).value = Math.min(advLeft, r2(ov._c.gross * num(p.advPct) / 100)); calc(); }, 0); } calc(); },
    actions: [{ label: 'ترحيل المستخلص', cls: 'primary', onClick: async ov => {
      const c = ov._c, f = readForm(ov);
      if (c.lines.some(l => l.cur < -1e-9)) throw new Error('الكمية التراكمية أقل من السابق لبعض البنود (للتخفيض ألغِ المستخلص السابق)');
      if (!(c.gross > 0)) throw new Error('لا توجد أعمال منفذة جديدة');
      if (!(await confirmBox('ترحيل المستخلص ' + seq + ' بقيمة أعمال ' + money(c.gross) + '، المستحق ' + money(c.due) + '؟'))) return false;
      const b = { id: uid(), projectId: p.id, kind: 'bill', seq, date: f.date || today(), period: f.period, branch: p.branch, retPct: num(f.retPct), lines: c.lines.map(l => ({ boqId: l.boqId, prev: l.prev, cum: l.cum, cur: l.cur, price: l.price, amt: l.amt })), gross: c.gross, vat: c.vat, retention: c.retention, advance: c.advance, due: c.due, cumAmt: c.cumAmt, pct: c.pct };
      const snap = { j: S.journals.length, seq: { ...S.seq }, a: S.accounts.length };
      try { progPost(p, b); } catch (e) { S.journals.length = snap.j; S.seq = snap.seq; S.accounts.length = snap.a; S.progBills = S.progBills.filter(x => x !== b); throw e; }
      commit(); return b;
    } }, { label: 'إلغاء', value: null }]
  });
  if (r) { toast('رُحّل المستخلص ' + r.no); ROUTES.projx(p.id); }
}
function pjBillView(p, b) {
  const c = cust(p.customerId) || {};
  const rows = (b.lines || []).map(l => { const q = (p.boq || []).find(x => x.id === l.boqId) || {}; return { code: q.code, desc: q.desc, unit: q.unit, qty: q.qty, prev: l.prev, cur: l.cur, cum: l.cum, price: l.price, amt: l.amt }; }).filter(r => num(r.cum) || num(r.cur));
  const body = metaGrid([['المشروع', p.no + ' — ' + p.name], ['العميل', c.name], ['الرقم الضريبي للعميل', c.vatNo || ''], [b.kind === 'release' ? 'صرف محتجزات' : 'المستخلص رقم', b.kind === 'release' ? b.no : b.seq + ' — ' + b.no], ['التاريخ', b.date], ['عن الفترة', b.period || '']])
    + (b.kind === 'release' ? '' : table([C('code', 'البند'), C('desc', 'الوصف'), C('unit', 'الوحدة'), C('qty', 'كمية العقد', 'num'), C('prev', 'السابق', 'num'), C('cur', 'الحالي', 'num'), C('cum', 'التراكمي', 'num'), C('price', 'سعر الوحدة', 'money'), C('amt', 'القيمة', 'money')], rows))
    + table([C('l', 'البيان'), C('v', 'المبلغ', 'money')], b.kind === 'release' ? [{ l: 'محتجزات الضمان المصروفة', v: b.retention }] : [{ l: 'قيمة الأعمال المنفذة في الفترة', v: b.gross }, { l: 'ضريبة القيمة المضافة ' + (S.settings.vat || 15) + '%', v: b.vat }, { l: 'يخصم: محتجز الضمان ' + fmt(b.retPct) + '%', v: -num(b.retention) }, { l: 'يخصم: استرداد الدفعة المقدمة', v: -num(b.advance) }, { l: 'المستحق للدفع', v: b.due }, { l: 'نسبة الإنجاز التراكمية', v: b.pct }]);
  const pp = paper((b.kind === 'release' ? 'صرف محتجزات ' : 'مستخلص رقم ' + b.seq + ' ') + '— ' + p.name, body, { kind: 'مستخلص', sigs: ['المهندس المشرف', 'المحاسب', 'المدير العام', 'العميل'] });
  modal((b.no || '') + ' — ' + p.name, (b.status === 'cancelled' ? badge('ملغي — ' + (b.cancelReason || ''), 'bad') : '') + body, {
    wide: true, actions: [{ label: 'طباعة / PDF', onClick: () => { showOutput(b.no, pp, { fileName: b.no, phone: c.phone, waText: 'مستخلص ' + (b.seq || '') + ' لمشروع ' + p.name + ' من ' + S.settings.company + ' بمبلغ ' + money(b.due) }); return false; } },
      ...(b.status === 'posted' && canX('proj_bill') && canX('doc_cancel') ? [{ label: 'إلغاء (قيد عكسي)', cls: 'danger', onClick: async () => { const rs = await promptBox('إلغاء ' + b.no, 'السبب'); if (!rs) return false; progCancel(b, rs); commit(); ROUTES.projx(p.id); return true; } }] : []), { label: 'إغلاق', value: null }]
  });
}

/* ---------- التقارير ---------- */
R('pr-progress', 'المشاريع والتركيب', 'إنجاز المشاريع والمستخلصات', F => { const rows = S.projects.filter(p => inB(p.branch, F) && (p.boq || []).length).map(p => { const t = boqTotal(p), g = projBilledGross(p); return { no: p.no, name: p.name, c: (cust(p.customerId) || {}).name, cv: num(p.contractValue), boq: t, g, pct: t ? r2(g / t * 100) : 0, rem: r2(t - g), ret: projRetention(p), n: projBillsLive(p).filter(b => b.kind !== 'release').length }; }); return { cols: [C('no', 'الرقم'), C('name', 'المشروع'), C('c', 'العميل'), C('cv', 'قيمة العقد', 'money'), C('boq', 'جدول الكميات', 'money'), C('g', 'المنفذ', 'money'), C('pct', 'الإنجاز', 'pct'), C('rem', 'المتبقي', 'money'), C('ret', 'المحتجزات', 'money'), C('n', 'المستخلصات', 'num')], rows, total: totals(rows, ['cv', 'boq', 'g', 'rem', 'ret']), note: 'قبل الضريبة.' }; });
R('pr-bills', 'المشاريع والتركيب', 'سجل المستخلصات', F => { const rows = (S.progBills || []).filter(b => b.status === 'posted' && inP(b.date, F) && inB(b.branch, F)).sort(by(b => b.date)).map(b => { const p = S.projects.find(x => x.id === b.projectId) || {}; return { no: b.no, date: b.date, p: p.name, k: b.kind === 'release' ? 'صرف محتجزات' : 'مستخلص ' + b.seq, g: b.gross, vat: b.vat, ret: b.kind === 'release' ? -num(b.retention) : b.retention, adv: b.advance || 0, due: b.due }; }); return { cols: [C('no', 'الرقم'), C('date', 'التاريخ'), C('p', 'المشروع'), C('k', 'النوع'), C('g', 'قيمة الأعمال', 'money'), C('vat', 'الضريبة', 'money'), C('ret', 'المحتجز', 'money'), C('adv', 'استرداد المقدمة', 'money'), C('due', 'المستحق', 'money')], rows, total: totals(rows, ['g', 'vat', 'ret', 'adv', 'due']), note: 'المحتجز السالب = صرف محتجزات.' }; });
