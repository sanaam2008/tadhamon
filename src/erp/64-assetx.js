/* =====================================================================
   الأصول الثابتة المتقدمة: بطاقة الأصل وسجله · النقل بين الفروع · البيع · الاستبعاد
   الصيانة وتكاليفها · جرد الأصول الفعلي
   كل عملية مالية ترحّل قيدها فوراً، وتُحفظ في سجل الأصل (assetEvents)
   ===================================================================== */
Object.assign(XPERMS, {
  asset_ops: ['نقل وبيع واستبعاد الأصول', ['owner', 'gm', 'accountant']],
  asset_maint: ['تسجيل صيانة وجرد الأصول', ['owner', 'gm', 'accountant', 'branch_manager']]
});
const AX_KIND = { transfer: 'نقل', sale: 'بيع', retire: 'استبعاد', maint: 'صيانة', count: 'جرد' };
const assetBV = a => r2(num(a.cost) - assetAccum(a));
const assetEvents = a => (S.assetEvents || []).filter(e => e.assetId === a.id).sort(by(e => e.date + (e.at || '')));
const assetMaintCost = a => r2(sum(assetEvents(a).filter(e => e.kind === 'maint' && e.status !== 'cancelled'), 'cost'));
/** أشهر لم يُرحَّل إهلاكها حتى تاريخ معين (للتنبيه قبل البيع/الاستبعاد) */
function assetDepGap(a, date) {
  const done = new Set((a.depr || []).map(x => x.month)), out = []; let m = monthOf(a.date); const last = monthOf(addDays(date.slice(0, 8) + '01', -1));
  for (let g = 0; m <= last && g < 600; g++) { if (!done.has(m) && assetAccum(a) < num(a.cost) - num(a.salvage) - 0.01) out.push(m); const [y, mm] = m.split('-').map(Number), k = y * 12 + mm; m = Math.floor(k / 12) + '-' + String(k % 12 + 1).padStart(2, '0'); }
  return out;
}
function axEvent(a, kind, o) { const e = { id: uid(), assetId: a.id, assetNo: a.no, kind, date: o.date || today(), at: new Date().toISOString(), by: (me() || {}).name, branch: o.branch || a.branch, ...o }; S.assetEvents.push(e); return e; }
const axActive = a => a.status !== 'disposed' && a.status !== 'sold';

function assetTransfer(a, toBranch, { date = today(), note = '' } = {}) {
  if (!axActive(a)) throw new Error('الأصل مستبعد أو مباع');
  if (!toBranch || toBranch === a.branch) throw new Error('اختر فرعاً مختلفاً');
  const accum = assetAccum(a), from = a.branch;
  const j = postJE({ date, memo: 'نقل أصل ' + a.no + ' ' + a.name + ' من ' + branchName(from) + ' إلى ' + branchName(toBranch), ref: a.no, refType: 'asset-trf', refId: a.id, lines: [
    { acc: a.acc, dr: num(a.cost), branch: toBranch }, { acc: a.acc, cr: num(a.cost), branch: from },
    { acc: L('accumDep'), dr: accum, branch: from }, { acc: L('accumDep'), cr: accum, branch: toBranch }] });
  a.branch = toBranch;
  const e = axEvent(a, 'transfer', { date, from, to: toBranch, note, jeId: j && j.id, branch: toBranch });
  logAct('نقل أصل', a.no + ' → ' + branchName(toBranch), a.id); return e;
}
/** البيع: المبلغ شامل الضريبة؛ الربح/الخسارة = الصافي − القيمة الدفترية */
function assetSell(a, { date = today(), price, vat = true, payAcc, buyer = '', partner = '', note = '' }) {
  if (!axActive(a)) throw new Error('الأصل مستبعد أو مباع');
  const total = r2(num(price)); if (!(total >= 0)) throw new Error('أدخل مبلغ البيع');
  const net = vat ? r2(total / (1 + vatRate())) : total, tax = r2(total - net), accum = assetAccum(a), bv = assetBV(a), gl = r2(net - bv);
  const recv = partner ? L('ar') : (payAcc && acc(payAcc) ? payAcc : branchCash(a.branch));
  const lines = [{ acc: recv, dr: total, party: partner || undefined }, { acc: L('accumDep'), dr: accum }, { acc: a.acc, cr: num(a.cost) }, { acc: L('vatOut'), cr: tax }];
  if (gl > 0) lines.push({ acc: fxAcc('assetGain'), cr: gl }); else if (gl < 0) lines.push({ acc: fxAcc('assetLoss'), dr: -gl });
  const j = postJE({ date, memo: 'بيع أصل ' + a.no + ' ' + a.name + (buyer ? ' إلى ' + buyer : ''), ref: a.no, refType: 'asset-sale', refId: a.id, branch: a.branch, lines });
  a.status = 'sold'; a.disposedAt = date;
  const e = axEvent(a, 'sale', { date, price: total, net, vat: tax, bv, gain: gl, buyer, partner, note, jeId: j && j.id });
  logAct('بيع أصل', a.no + ' — ' + money(total) + (gl >= 0 ? ' ربح ' : ' خسارة ') + money(Math.abs(gl)), a.id); return e;
}
function assetRetire(a, { date = today(), reason = '', note = '' }) {
  if (!axActive(a)) throw new Error('الأصل مستبعد أو مباع');
  if (!String(reason).trim()) throw new Error('اكتب سبب الاستبعاد');
  const accum = assetAccum(a), bv = assetBV(a);
  const j = postJE({ date, memo: 'استبعاد أصل ' + a.no + ' ' + a.name + ' — ' + reason, ref: a.no, refType: 'asset-retire', refId: a.id, branch: a.branch, lines: [{ acc: L('accumDep'), dr: accum }, { acc: fxAcc('assetLoss'), dr: bv }, { acc: a.acc, cr: num(a.cost) }] });
  a.status = 'disposed'; a.disposedAt = date;
  const e = axEvent(a, 'retire', { date, reason, bv, note, jeId: j && j.id });
  logAct('استبعاد أصل', a.no + ' — ' + reason, a.id); return e;
}
/** الصيانة: التكلفة اختيارية؛ إن وُجدت ترحّل مصروف الصيانة (+ ضريبة المدخلات إن وُجدت) */
function assetMaint(a, { date = today(), desc, vendor = '', cost = 0, vat = false, payAcc, next = '', kind = 'دورية' }) {
  if (!String(desc || '').trim()) throw new Error('اكتب وصف الصيانة');
  const total = r2(num(cost)); let j = null, net = total, tax = 0;
  if (total > 0) {
    if (!payAcc || !acc(payAcc)) throw new Error('اختر حساب الدفع');
    if (vat) { net = r2(total / (1 + vatRate())); tax = r2(total - net); }
    j = postJE({ date, memo: 'صيانة أصل ' + a.no + ' ' + a.name + ' — ' + desc, ref: a.no, refType: 'asset-maint', refId: a.id, branch: a.branch, lines: [{ acc: L('maintExp'), dr: net }, { acc: L('vatIn'), dr: tax }, { acc: payAcc, cr: total }] });
  }
  const e = axEvent(a, 'maint', { date, desc: String(desc).trim(), vendor, cost: total, net, vat: tax, payAcc: payAcc || '', next, mkind: kind, jeId: j && j.id, status: 'done' });
  logAct('صيانة أصل', a.no + ' — ' + desc + (total ? ' ' + money(total) : ''), a.id); return e;
}

/* ---------- الشاشة ---------- */
const AX_TABS = [['reg', 'سجل الأصول'], ['maint', 'الصيانة'], ['count', 'جرد الأصول'], ['log', 'حركات الأصول']];
route('assetx', () => {
  guard('accounting'); setTitle('الأصول الثابتة');
  const tab = CUR.q.get('t') || 'reg';
  view().innerHTML = `<div class="tabs">${AX_TABS.map(([k, t]) => `<a class="tab ${k === tab ? 'on' : ''}" href="#/assetx?t=${k}">${t}</a>`).join('')}</div><div id="ax-v"></div>`;
  const box = $('#ax-v');
  if (tab === 'maint') return axMaintPane(box);
  if (tab === 'count') return axCountPane(box);
  if (tab === 'log') { const rows = S.assetEvents.slice().sort(by(e => e.date + (e.at || ''), true)); box.innerHTML = `<div class="card">${table([C('date', 'التاريخ'), C('assetNo', 'الأصل'), { k: 'n', t: 'الاسم', v: e => (S.assets.find(a => a.id === e.assetId) || {}).name }, { k: 'k', t: 'العملية', v: e => AX_KIND[e.kind] }, { k: 'd', t: 'البيان', v: e => e.kind === 'transfer' ? branchName(e.from) + ' ← ' + branchName(e.to) : e.kind === 'sale' ? (e.buyer || '') + ' ' + money(e.price) : e.kind === 'maint' ? e.desc : e.kind === 'retire' ? e.reason : e.result || '' }, { k: 'c', t: 'المبلغ', f: 'money', v: e => e.kind === 'maint' ? e.cost : e.kind === 'sale' ? e.price : '' }, C('by', 'بواسطة')], rows, { empty: 'لا توجد حركات' })}</div>`; return; }
  const st = CUR.q.get('st') || 'active';
  const rows = S.assets.filter(a => st === 'all' || (st === 'active' ? axActive(a) : !axActive(a))).slice().sort(by(a => a.no || ''));
  const act = S.assets.filter(axActive);
  box.innerHTML = `${kpis([{ t: 'أصول قائمة', v: act.length }, { t: 'التكلفة', v: money(sum(act, a => num(a.cost))) }, { t: 'مجمع الإهلاك', v: money(sum(act, a => assetAccum(a))) }, { t: 'القيمة الدفترية', v: money(sum(act, assetBV)) }])}
    <div class="toolbar"><a class="btn primary" href="#/assets?new=1">+ أصل جديد</a><a class="btn" href="#/assets">الإهلاك الشهري</a>${['active', 'gone', 'all'].map(k => `<a class="btn sm ${st === k ? 'primary' : ''}" href="#/assetx?t=reg&st=${k}">${{ active: 'القائمة', gone: 'المباعة والمستبعدة', all: 'الكل' }[k]}</a>`).join('')}<input type="search" id="ax-s" placeholder="بحث بالرقم أو الاسم أو الفرع"></div>
    <div class="card" id="ax-t"></div>`;
  const cols = [C('no', 'الرقم'), C('name', 'الأصل'), { k: 'b', t: 'الفرع', v: a => branchName(a.branch) }, { k: 'ac', t: 'الحساب', v: a => accName(a.acc) }, C('date', 'تاريخ الشراء'), C('cost', 'التكلفة', 'money'), { k: 'ad', t: 'مجمع الإهلاك', f: 'money', v: a => assetAccum(a) }, { k: 'bv', t: 'القيمة الدفترية', f: 'money', v: assetBV }, { k: 'mc', t: 'تكاليف الصيانة', f: 'money', v: assetMaintCost }, { k: 'st', t: 'الحالة', f: 'html', v: a => a.status === 'sold' ? badge('مباع', 'muted') : a.status === 'disposed' ? badge('مستبعد', 'bad') : badge('قائم', 'ok') }];
  const draw = () => { const q = $('#ax-s').value.trim(); const rs = q ? smartFilter(rows, q, a => [a.no, a.name, branchName(a.branch), accName(a.acc)].join(' ')) : rows; $('#ax-t').innerHTML = table(cols, rs, { onRow: 1, empty: 'لا توجد أصول' }); bindRows($('#ax-t'), rs, axCard); };
  $('#ax-s').oninput = debounce(draw, 150); draw();
});
function axCard(a) {
  const ev = assetEvents(a), ok = canX('asset_ops') && axActive(a), okM = canX('asset_maint') && axActive(a);
  const body = metaGrid([['الرقم', a.no], ['الاسم', a.name], ['الحساب', accLabel(a.acc)], ['الفرع', branchName(a.branch)], ['تاريخ الشراء', a.date], ['التكلفة', money(a.cost)], ['القيمة التخريدية', money(a.salvage)], ['العمر', a.life + ' شهر'], ['الإهلاك الشهري', money(assetMonthly(a))], ['مجمع الإهلاك', money(assetAccum(a))], ['القيمة الدفترية', money(assetBV(a))], ['تكاليف الصيانة', money(assetMaintCost(a))], ['الرقم التسلسلي', a.serial || ''], ['الموقع', a.location || ''], ['المسؤول', a.custodian || '']])
    + '<h4>سجل الأصل</h4>' + table([C('date', 'التاريخ'), { k: 'k', t: 'العملية', v: e => AX_KIND[e.kind] }, { k: 'd', t: 'البيان', v: e => e.kind === 'transfer' ? branchName(e.from) + ' ← ' + branchName(e.to) : e.kind === 'sale' ? (e.buyer || '') + (e.gain >= 0 ? ' — ربح ' : ' — خسارة ') + fmt(Math.abs(e.gain)) : e.kind === 'maint' ? e.desc + (e.vendor ? ' — ' + e.vendor : '') : e.kind === 'retire' ? e.reason : e.result || '' }, { k: 'c', t: 'المبلغ', f: 'money', v: e => e.kind === 'maint' ? e.cost : e.kind === 'sale' ? e.price : '' }, C('by', 'بواسطة')], ev, { empty: 'لا توجد حركات بعد' })
    + '<h4>الإهلاك المرحّل</h4>' + table([{ k: 'm', t: 'الشهر', v: x => monthName(x.month) }, C('amount', 'المبلغ', 'money')], (a.depr || []).slice().reverse().slice(0, 24), { empty: 'لم يُرحّل إهلاك بعد' });
  modal(a.no + ' — ' + a.name, body, {
    wide: true, actions: [
      ...(okM ? [{ label: '🔧 صيانة', onClick: async () => { await axMaintNew(a); return true; } }] : []),
      ...(ok ? [{ label: 'بيانات إضافية', onClick: async () => { await editModal('بيانات ' + a.name, [{ k: 'serial', t: 'الرقم التسلسلي' }, { k: 'location', t: 'الموقع داخل الفرع' }, { k: 'custodian', t: 'المسؤول عن الأصل' }, { k: 'note', t: 'ملاحظات', type: 'textarea' }], a, { onSave: o => logAct('تعديل بيانات أصل', o.no) }); axCard(a); return true; } },
        { label: 'نقل لفرع', onClick: async () => { await axTransferNew(a); return true; } }, { label: 'بيع', onClick: async () => { await axSellNew(a); return true; } }, { label: 'استبعاد', cls: 'danger', onClick: async () => { await axRetireNew(a); return true; } }] : []),
      { label: 'طباعة', onClick: () => { showOutput('بطاقة أصل ' + a.no, paper('بطاقة أصل ' + a.no, body, { kind: 'بطاقة أصل' })); return false; } }, { label: 'إغلاق', value: null }]
  });
}
const axRefresh = () => { if (CUR.name === 'assetx') ROUTES.assetx(); };
async function axTransferNew(a) {
  const r = await modal('نقل ' + a.name, `<div class="form-grid">${fld('من', `<input disabled value="${esc(branchName(a.branch))}">`)}${fld('إلى فرع', `<select name="to">${activeBranches().filter(b => b.id !== a.branch).map(b => opt(b.id, b.name)).join('')}</select>`)}${fld('التاريخ', `<input type="date" name="date" value="${today()}">`)}${fld('ملاحظات', '<input name="note">')}</div><p class="muted small">ينقل التكلفة ومجمع الإهلاك لفرع الوجهة بقيد بين الفرعين (لا يغيّر القيمة).</p>`, {
    actions: [{ label: 'نقل', cls: 'primary', onClick: ov => { const f = readForm(ov); const snap = { j: S.journals.length, seq: { ...S.seq }, b: a.branch }; try { assetTransfer(a, f.to, { date: f.date, note: f.note }); } catch (e) { S.journals.length = snap.j; S.seq = snap.seq; a.branch = snap.b; throw e; } commit(); return true; } }, { label: 'إلغاء', value: null }]
  });
  if (r) { toast('نُقل الأصل'); axRefresh(); }
}
async function axSellNew(a) {
  const gap = assetDepGap(a, today());
  const r = await modal('بيع ' + a.name, `${gap.length ? `<p class="badge warn">تنبيه: ${gap.length} شهر بدون إهلاك مرحّل (آخرها ${esc(monthName(gap[gap.length - 1]))}) — رحّل الإهلاك أولاً لتكون القيمة الدفترية صحيحة.</p>` : ''}${kpis([{ t: 'التكلفة', v: money(a.cost) }, { t: 'مجمع الإهلاك', v: money(assetAccum(a)) }, { t: 'القيمة الدفترية', v: money(assetBV(a)) }])}
    <div class="form-grid">${fld('مبلغ البيع', '<input type="number" step="0.01" name="price">')}${fld('الضريبة', `<label class="chk"><input type="checkbox" name="vat" checked> شامل ضريبة ${S.settings.vat || 15}%</label>`, 'chk')}${fld('المشتري', '<input name="buyer">')}${fld('عميل مسجّل (آجل)', `<select name="partner"><option value="">— نقداً —</option>${custOptions('')}</select>`)}${fld('القبض في', `<select name="payAcc">${cashAccs().map(x => opt(x.code, x.code + ' ' + x.name, branchCash(a.branch))).join('')}</select>`)}${fld('التاريخ', `<input type="date" name="date" value="${today()}">`)}${fld('ملاحظات', '<input name="note">', 'wide')}</div><div id="ax-gl" class="muted small"></div>`, {
    wide: true, onOpen: ov => { const sh = () => { const f = readForm(ov), t = num(f.price), n = f.vat ? r2(t / (1 + vatRate())) : t, g = r2(n - assetBV(a)); $('#ax-gl', ov).textContent = t ? 'الصافي ' + fmt(n) + ' — ' + (g >= 0 ? 'ربح ' : 'خسارة ') + fmt(Math.abs(g)) : ''; }; $$('input', ov).forEach(i => i.oninput = sh); },
    actions: [{ label: 'ترحيل البيع', cls: 'primary', onClick: async ov => { const f = readForm(ov); if (!(num(f.price) >= 0) || f.price === '') throw new Error('أدخل مبلغ البيع'); if (!(await confirmBox('بيع ' + a.name + ' بمبلغ ' + money(num(f.price)) + '؟ يرحّل القيد ويُخرج الأصل من السجل.'))) return false; const snap = { j: S.journals.length, seq: { ...S.seq }, a: S.accounts.length, e: S.assetEvents.length }; try { assetSell(a, { date: f.date, price: num(f.price), vat: !!f.vat, payAcc: f.payAcc, buyer: f.buyer, partner: f.partner, note: f.note }); } catch (e) { S.journals.length = snap.j; S.seq = snap.seq; S.accounts.length = snap.a; S.assetEvents.length = snap.e; delete a.status; throw e; } commit(); return true; } }, { label: 'إلغاء', value: null }]
  });
  if (r) { toast('رُحّل بيع الأصل'); axRefresh(); }
}
async function axRetireNew(a) {
  const gap = assetDepGap(a, today());
  const r = await modal('استبعاد ' + a.name, `${gap.length ? `<p class="badge warn">تنبيه: ${gap.length} شهر بدون إهلاك مرحّل — رحّله أولاً.</p>` : ''}<p>القيمة الدفترية <b>${money(assetBV(a))}</b> تُحمَّل خسارة استبعاد.</p><div class="form-grid">${fld('السبب', '<input name="reason" list="ax-rr"><datalist id="ax-rr"><option value="تلف غير قابل للإصلاح"><option value="فقدان"><option value="انتهاء العمر الإنتاجي"><option value="تقادم"></datalist>')}${fld('التاريخ', `<input type="date" name="date" value="${today()}">`)}${fld('ملاحظات', '<input name="note">', 'wide')}</div>`, {
    actions: [{ label: 'استبعاد', cls: 'danger', onClick: async ov => { const f = readForm(ov); if (!(await confirmBox('استبعاد ' + a.name + ' نهائياً؟'))) return false; const snap = { j: S.journals.length, seq: { ...S.seq }, a: S.accounts.length, e: S.assetEvents.length }; try { assetRetire(a, { date: f.date, reason: f.reason, note: f.note }); } catch (e) { S.journals.length = snap.j; S.seq = snap.seq; S.accounts.length = snap.a; S.assetEvents.length = snap.e; delete a.status; throw e; } commit(); return true; } }, { label: 'إلغاء', value: null }]
  });
  if (r) { toast('استُبعد الأصل'); axRefresh(); }
}
async function axMaintNew(a) {
  const pays = postable().filter(x => isCashAcc(x.code) || x.code === L('ap') || x.code === L('custody'));
  const r = await modal('صيانة ' + a.name, `<div class="form-grid">${fld('النوع', `<select name="kind">${['دورية', 'إصلاح عطل', 'فحص', 'قطع غيار'].map(k => opt(k, k)).join('')}</select>`)}${fld('الوصف', '<input name="desc" placeholder="مثال: تغيير زيت وفحص فرامل">')}${fld('الجهة المنفذة', '<input name="vendor">')}${fld('التاريخ', `<input type="date" name="date" value="${today()}">`)}${fld('التكلفة (اختياري)', '<input type="number" step="0.01" name="cost">')}${fld('الضريبة', '<label class="chk"><input type="checkbox" name="vat"> التكلفة شاملة ضريبة</label>', 'chk')}${fld('الدفع من', `<select name="payAcc">${pays.map(x => opt(x.code, x.code + ' ' + x.name, branchCash(a.branch))).join('')}</select>`)}${fld('موعد الصيانة القادمة', '<input type="date" name="next">')}</div>`, {
    wide: true, actions: [{ label: 'حفظ', cls: 'primary', onClick: ov => { const f = readForm(ov); const snap = { j: S.journals.length, seq: { ...S.seq }, e: S.assetEvents.length }; try { assetMaint(a, { date: f.date, desc: f.desc, vendor: f.vendor, cost: num(f.cost), vat: !!f.vat, payAcc: f.payAcc, next: f.next, kind: f.kind }); } catch (e) { S.journals.length = snap.j; S.seq = snap.seq; S.assetEvents.length = snap.e; throw e; } commit(); return true; } }, { label: 'إلغاء', value: null }]
  });
  if (r) { toast('سُجّلت الصيانة'); axRefresh(); }
}
function axMaintPane(box) {
  const rows = S.assetEvents.filter(e => e.kind === 'maint').sort(by(e => e.date, true));
  const due = S.assets.filter(axActive).map(a => { const last = assetEvents(a).filter(e => e.kind === 'maint' && e.next).slice(-1)[0]; return last ? { a, next: last.next } : null; }).filter(x => x && x.next <= addDays(today(), 14)).sort(by(x => x.next));
  const y = yearOf(today());
  box.innerHTML = `${kpis([{ t: 'تكاليف الصيانة هذه السنة', v: money(sum(rows.filter(e => e.date >= y + '-01-01'), 'cost')) }, { t: 'عمليات الصيانة', v: rows.length }, { t: 'صيانة مستحقة خلال 14 يوم', v: due.length, cls: due.length ? 'warn' : '' }])}
    ${canX('asset_maint') ? `<div class="toolbar"><select id="am-a">${S.assets.filter(axActive).map(a => opt(a.id, a.no + ' — ' + a.name)).join('')}</select><button class="btn primary" id="am-new">+ تسجيل صيانة</button></div>` : ''}
    ${due.length ? `<div class="card"><h4>صيانة مستحقة</h4>${table([{ k: 'n', t: 'الأصل', v: x => x.a.no + ' — ' + x.a.name }, { k: 'b', t: 'الفرع', v: x => branchName(x.a.branch) }, C('next', 'الموعد'), { k: 's', t: '', f: 'html', v: x => x.next < today() ? badge('متأخرة', 'bad') : badge('قريبة', 'warn') }], due)}</div>` : ''}
    <div class="card">${table([C('date', 'التاريخ'), C('assetNo', 'الأصل'), { k: 'n', t: 'الاسم', v: e => (S.assets.find(a => a.id === e.assetId) || {}).name }, C('mkind', 'النوع'), C('desc', 'الوصف'), C('vendor', 'المنفذ'), C('cost', 'التكلفة', 'money'), C('next', 'القادمة'), C('by', 'بواسطة')], rows, { empty: 'لا توجد صيانة مسجلة' })}</div>`;
  if ($('#am-new')) $('#am-new').onclick = () => { const a = S.assets.find(x => x.id === $('#am-a').value); if (a) axMaintNew(a); };
}
/** جرد الأصول: جلسة لكل فرع، لكل أصل (موجود/مفقود/تالف) — المفقود والتالف وقائع للمراجعة، والاستبعاد قرار منفصل */
function axCountPane(box) {
  const sessions = S.assetEvents.filter(e => e.kind === 'count').sort(by(e => e.date + e.at, true));
  box.innerHTML = `${canX('asset_maint') ? `<div class="toolbar"><select id="ac-b">${branchOptions(defaultBranch())}</select><button class="btn primary" id="ac-new">+ جلسة جرد أصول</button></div>` : ''}
    <p class="muted small">تمر على الأصول وتحدد حالة كل أصل. المفقود والتالف يظهر للمراجعة، والاستبعاد قرار منفصل من بطاقة الأصل بعد التأكد.</p>
    <div class="card" id="ac-t">${table([C('date', 'التاريخ'), { k: 'b', t: 'الفرع', v: e => branchName(e.branch) }, { k: 'n', t: 'الأصول', f: 'num', v: e => (e.items || []).length }, { k: 'f', t: 'موجود', f: 'num', v: e => (e.items || []).filter(x => x.st === 'found').length }, { k: 'm', t: 'مفقود', f: 'num', v: e => (e.items || []).filter(x => x.st === 'missing').length }, { k: 'd', t: 'تالف', f: 'num', v: e => (e.items || []).filter(x => x.st === 'damaged').length }, C('by', 'بواسطة')], sessions, { onRow: 1, empty: 'لا توجد جلسات جرد' })}</div>`;
  bindRows($('#ac-t'), sessions, e => modal('جرد أصول ' + branchName(e.branch) + ' ' + e.date, table([C('no', 'الأصل'), C('name', 'الاسم'), { k: 's', t: 'الحالة', f: 'html', v: x => badge({ found: 'موجود', missing: 'مفقود', damaged: 'تالف' }[x.st], { found: 'ok', missing: 'bad', damaged: 'warn' }[x.st]) }, C('note', 'ملاحظة')], e.items || []), { wide: true }));
  if ($('#ac-new')) $('#ac-new').onclick = async () => {
    const b = $('#ac-b').value, list = S.assets.filter(a => axActive(a) && a.branch === b);
    if (!list.length) return toast('لا توجد أصول قائمة في هذا الفرع', 'err');
    const r = await modal('جرد أصول ' + branchName(b), `<div class="tbl-wrap"><table class="tbl" id="ac-l"><thead><tr><th>الأصل</th><th>الاسم</th><th>الموقع</th><th>الحالة</th><th>ملاحظة</th></tr></thead><tbody>${list.map(a => `<tr data-id="${esc(a.id)}"><td class="nw">${esc(a.no)}</td><td class="wr">${esc(a.name)}</td><td>${esc(a.location || '')}</td><td><select class="ac-s">${[['found', 'موجود'], ['missing', 'مفقود'], ['damaged', 'تالف']].map(([k, v]) => opt(k, v, 'found')).join('')}</select></td><td><input class="ac-n"></td></tr>`).join('')}</tbody></table></div>`, {
      wide: true, actions: [{ label: 'حفظ الجرد', cls: 'primary', onClick: ov => { const items = $$('#ac-l tbody tr', ov).map(tr => { const a = S.assets.find(x => x.id === tr.dataset.id); return { assetId: a.id, no: a.no, name: a.name, st: $('.ac-s', tr).value, note: $('.ac-n', tr).value }; }); const e = { id: uid(), kind: 'count', assetId: '', date: today(), at: new Date().toISOString(), branch: b, items, by: (me() || {}).name, result: items.filter(x => x.st !== 'found').length + ' ملاحظة' }; S.assetEvents.push(e); logAct('جرد أصول', branchName(b) + ' — ' + e.result); commit(); return e; } }, { label: 'إلغاء', value: null }]
    });
    if (r) { toast('حُفظ الجرد'); ROUTES.assetx(); }
  };
}

/* ---------- التقارير ---------- */
R('as-register', 'المحاسبة', 'سجل الأصول والقيمة الدفترية', F => { const to = F.to || today(); const rows = S.assets.filter(a => a.date <= to && inB(a.branch, F)).map(a => ({ no: a.no, name: a.name, b: branchName(a.branch), acc: accName(a.acc), date: a.date, cost: num(a.cost), ad: assetAccum(a, monthOf(to)), bv: r2(num(a.cost) - assetAccum(a, monthOf(to))), mc: assetMaintCost(a), st: a.status === 'sold' ? 'مباع' : a.status === 'disposed' ? 'مستبعد' : 'قائم' })); return { cols: [C('no', 'الرقم'), C('name', 'الأصل'), C('b', 'الفرع'), C('acc', 'الحساب'), C('date', 'الشراء'), C('cost', 'التكلفة', 'money'), C('ad', 'مجمع الإهلاك', 'money'), C('bv', 'القيمة الدفترية', 'money'), C('mc', 'الصيانة', 'money'), C('st', 'الحالة')], rows, total: totals(rows, ['cost', 'ad', 'bv', 'mc']), note: '' }; }, { cost: 1, asOf: 1 });
R('as-disposals', 'المحاسبة', 'الأصول المباعة والمستبعدة', F => { const rows = S.assetEvents.filter(e => (e.kind === 'sale' || e.kind === 'retire') && inP(e.date, F) && inB(e.branch, F)).map(e => ({ date: e.date, no: e.assetNo, name: (S.assets.find(a => a.id === e.assetId) || {}).name, k: AX_KIND[e.kind], bv: e.bv, price: e.kind === 'sale' ? e.net : 0, gl: e.kind === 'sale' ? e.gain : -num(e.bv), why: e.kind === 'sale' ? e.buyer : e.reason })); return { cols: [C('date', 'التاريخ'), C('no', 'الأصل'), C('name', 'الاسم'), C('k', 'العملية'), C('bv', 'القيمة الدفترية', 'money'), C('price', 'صافي البيع', 'money'), C('gl', 'ربح / (خسارة)', 'money'), C('why', 'المشتري / السبب')], rows, total: totals(rows, ['bv', 'price', 'gl']), note: '' }; }, { cost: 1 });
R('as-maint', 'المحاسبة', 'تكاليف صيانة الأصول', F => { const rows = agg(S.assetEvents.filter(e => e.kind === 'maint' && inP(e.date, F) && inB(e.branch, F)).map(e => ({ a: e.assetId, cost: e.cost })), x => x.a, x => { const a = S.assets.find(y => y.id === x.a) || {}; return (a.no || '') + ' — ' + (a.name || ''); }, ['cost']).map(r => { const a = S.assets.find(y => y.id === r.key) || {}; return { ...r, pct: num(a.cost) ? r2(r.cost / num(a.cost) * 100) : 0 }; }).sort(by(r => r.cost, true)); return { cols: [C('label', 'الأصل'), C('count', 'مرات الصيانة', 'num'), C('cost', 'التكلفة', 'money'), C('pct', 'نسبة من تكلفة الأصل', 'pct')], rows, total: totals(rows, ['count', 'cost']), note: 'نسبة عالية تعني أن الاستبدال قد يكون أوفر — للمراجعة.' }; });
