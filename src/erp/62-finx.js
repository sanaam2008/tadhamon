/* =====================================================================
   الإشعارات المدينة والدائنة (عملاء وموردين) · إعدام الديون · القيود المتكررة
   • كل إشعار يرحّل قيده فوراً، والإلغاء بقيد عكسي (لا حذف)
   • الإشعار الدائن يُخصَّم من بيانات البيع/فواتير الموردين المفتوحة بالأقدم أولاً
   • الإشعار المدين يصير بنداً مفتوحاً يُسدَّد بسند القبض/الصرف
   • القيود المتكررة لا تُرحَّل تلقائياً: تظهر «مستحقة» ويرحّلها المحاسب بضغطة
   ===================================================================== */
Object.assign(LINK_DEF, {
  custAllow: ['44110002', 'خصومات ومسموحات المبيعات'],
  badDebt: ['73110002', 'الديون المعدومة'],
  suppAllow: ['81110003', 'خصومات وتسويات الموردين'],
  assetGain: ['81110002', 'أرباح بيع الأصول'],
  assetLoss: ['73110003', 'خسائر بيع واستبعاد الأصول'],
  eosExp: ['61110003', 'مكافأة نهاية الخدمة'],
  eosProv: ['22310001', 'مخصص مكافأة نهاية الخدمة'],
  retention: ['11310004', 'محتجزات ضمان لدى العملاء']
});
const FX_ACC_TYPE = { custAllow: 'R', badDebt: 'X', suppAllow: 'R', assetGain: 'R', assetLoss: 'X', eosExp: 'X', eosProv: 'L', retention: 'A' };
/** حساب ربط مضمون: ينشئ الحساب تحت مجموعته إن لم يوجد (مرة واحدة) */
function fxAcc(key) {
  const c = L(key); if (acc(c)) return c;
  const [code, name] = LINK_DEF[key];
  S.accounts.push({ code, name, type: FX_ACC_TYPE[key] || 'X' });
  logAct('إضافة حساب', code + ' ' + name);
  return code;
}
Object.assign(XPERMS, {
  memo_post: ['إصدار الإشعارات المدينة والدائنة', ['owner', 'gm', 'accountant']],
  bad_debt: ['إعدام الديون المعدومة', ['owner', 'gm']],
  recur_je: ['إدارة وترحيل القيود المتكررة', ['owner', 'gm', 'accountant']]
});

const MEMO_KIND = { cn: 'إشعار دائن', dn: 'إشعار مدين', wo: 'إعدام دين' };
const MEMO_SIDE = { cust: 'عميل', supp: 'مورد' };
const memoTitle = m => MEMO_KIND[m.kind] + (m.kind === 'wo' ? '' : ' — ' + MEMO_SIDE[m.side]);
const memoParty = m => m.side === 'supp' ? (supp(m.partner) || {}).name || '—' : (cust(m.partner) || {}).name || '—';
/** المسدد من الإشعار المدين عبر سندات القبض/الصرف */
function memoPaid(m) {
  const t = m.side === 'supp' ? 'pv' : 'rv'; let p = 0;
  for (const d of S.docs) if (d.type === t && live(d)) for (const a of d.allocations || []) if (a.id === m.id) p += num(a.amount);
  return r2(p);
}
const memoDue = m => m.kind === 'dn' && m.status === 'posted' ? r2(num(m.total) - memoPaid(m)) : 0;
/** الأرقام: الإجمالي شامل الضريبة ← الصافي والضريبة */
function memoSplit(total, withVat) { total = r2(total); if (!withVat) return { net: total, vat: 0, total }; const net = r2(total / (1 + vatRate())); return { net, vat: r2(total - net), total }; }
function memoDefaultAcc(side, kind) {
  if (kind === 'wo') return fxAcc('badDebt');
  if (side === 'cust') return kind === 'cn' ? fxAcc('custAllow') : L('otherRev');
  return kind === 'cn' ? fxAcc('suppAllow') : L('miscExp');
}
/** ترحيل الإشعار — يرجع الإشعار بعد الترحيل */
function memoPost(m) {
  if (!['cn', 'dn', 'wo'].includes(m.kind) || !['cust', 'supp'].includes(m.side)) throw new Error('نوع الإشعار غير صحيح');
  if (m.kind === 'wo' && m.side !== 'cust') throw new Error('الإعدام لديون العملاء فقط');
  const party = m.side === 'cust' ? cust(m.partner) : supp(m.partner);
  if (!party) throw new Error('اختر ' + MEMO_SIDE[m.side]);
  const total = r2(num(m.total)); if (!(total > 0)) throw new Error('أدخل المبلغ');
  if (!String(m.reason || '').trim()) throw new Error('اكتب سبب الإشعار');
  const bal = m.side === 'cust' ? custBalance(m.partner) : suppBalance(m.partner);
  if (m.kind !== 'dn' && total > bal + 0.009) throw new Error('المبلغ أكبر من رصيد ' + party.name + ' المستحق (' + money(bal) + ')');
  const sp = memoSplit(total, m.kind !== 'wo' && m.vat !== false), counter = m.acc && acc(m.acc) ? m.acc : memoDefaultAcc(m.side, m.kind);
  const ctl = m.side === 'cust' ? L('ar') : L('ap'), vatAcc = m.side === 'cust' ? L('vatOut') : L('vatIn');
  let lines;
  if (m.side === 'cust' && m.kind !== 'dn') lines = [{ acc: counter, dr: sp.net }, { acc: vatAcc, dr: sp.vat }, { acc: ctl, cr: total, party: m.partner }];
  else if (m.side === 'cust') lines = [{ acc: ctl, dr: total, party: m.partner }, { acc: counter, cr: sp.net }, { acc: vatAcc, cr: sp.vat }];
  else if (m.kind === 'cn') lines = [{ acc: ctl, dr: total, party: m.partner }, { acc: counter, cr: sp.net }, { acc: vatAcc, cr: sp.vat }];
  else lines = [{ acc: counter, dr: sp.net }, { acc: vatAcc, dr: sp.vat }, { acc: ctl, cr: total, party: m.partner }];
  const no = m.no || nextNo(m.kind === 'cn' ? 'CN' : m.kind === 'dn' ? 'DBN' : 'WO', 5);
  const j = postJE({ date: m.date || today(), memo: memoTitle(m) + ' ' + no + ' — ' + party.name + ' — ' + m.reason, ref: no, refType: 'memo', refId: m.id, branch: m.branch, lines });
  Object.assign(m, { no, net: sp.net, vat: sp.vat, total, acc: counter, jeId: j && j.id, status: 'posted', at: new Date().toISOString(), by: (me() || {}).name });
  m.allocations = m.kind === 'dn' ? [] : allocateOldest(m.side === 'cust' ? 'customer' : 'supplier', m.partner, total, m.prefer);
  if (!S.memos.includes(m)) S.memos.push(m);
  logAct('ترحيل ' + memoTitle(m), no + ' — ' + party.name + ' ' + money(total), m.id);
  return m;
}
function memoCancel(m, reason) {
  if (m.status !== 'posted') throw new Error('الإشعار غير مرحّل');
  if (m.kind === 'dn' && memoPaid(m) > 0.004) throw new Error('الإشعار عليه سداد — ألغِ سند السداد أولاً');
  if (m.jeId) reverseJE(m.jeId, 'إلغاء ' + memoTitle(m) + ' ' + m.no);
  m.status = 'cancelled'; m.cancelReason = reason || ''; m.cancelledBy = (me() || {}).name; m.cancelledAt = new Date().toISOString();
  logAct('إلغاء ' + memoTitle(m), m.no + (reason ? ' — ' + reason : ''), m.id);
}
/** البنود المفتوحة للطرف (لعرضها قبل الإصدار) */
function fxOpenItems(side, partner) {
  if (!partner) return [];
  const rows = side === 'cust' ? docsOf('inv', d => live(d) && d.partner === partner).map(d => ({ no: d.no, date: d.date, total: docTotals(d).total, due: invDue(d) }))
    : docsOf('bill', d => live(d) && d.partner === partner).map(d => ({ no: d.no, date: d.date, total: docTotals(d).total, due: billDue(d) }));
  return rows.filter(r => r.due > 0.004).sort(by(r => r.date));
}
function memoPaper(m) {
  const body = metaGrid([['النوع', memoTitle(m)], ['الرقم', m.no], ['التاريخ', m.date], [MEMO_SIDE[m.side], memoParty(m)], ['الفرع', branchName(m.branch)], ['السبب', m.reason], ['الحساب المقابل', accLabel(m.acc)], ['أصدره', m.by], ['اعتمده', m.approvedBy || '']])
    + table([C('l', 'البيان'), C('v', 'المبلغ', 'money')], [{ l: 'الصافي', v: m.net }, { l: 'ضريبة القيمة المضافة', v: m.vat }, { l: 'الإجمالي', v: m.total }])
    + ((m.allocations || []).length ? '<h4>خُصم من</h4>' + table([C('no', 'المستند'), C('amount', 'المبلغ', 'money')], m.allocations) : '');
  return paper(memoTitle(m) + ' ' + m.no, body, { kind: memoTitle(m), sigs: ['المحاسب', 'المدير العام'] });
}

/* ---------- القيود المتكررة ---------- */
/** الأشهر المستحقة لقالب (من بدايته حتى الشهر الحالي، بعد يوم الاستحقاق، غير المرحّلة) */
function recurDue(t, asOf = today()) {
  if (t.active === false || !t.start) return [];
  const out = [], done = new Set((t.done || []).map(x => x.month));
  let m = monthOf(t.start); const last = t.end ? monthOf(t.end) : '9999-12', cur = monthOf(asOf), step = t.freq === 'quarter' ? 3 : t.freq === 'year' ? 12 : 1;
  for (let guard = 0; m <= cur && m <= last && guard < 240; guard++) {
    const day = Math.min(28, Math.max(1, num(t.day) || 1)), date = m + '-' + String(day).padStart(2, '0');
    if (date >= t.start && date <= asOf && !done.has(m)) out.push({ month: m, date });
    const [y, mm] = m.split('-').map(Number), k = y * 12 + (mm - 1) + step; m = Math.floor(k / 12) + '-' + String(k % 12 + 1).padStart(2, '0');
  }
  return out;
}
function recurCheck(t) {
  const ls = (t.lines || []).filter(l => l.acc && (num(l.dr) || num(l.cr)));
  if (!String(t.name || '').trim()) throw new Error('اكتب اسم القيد');
  if (ls.length < 2) throw new Error('القيد يحتاج سطرين على الأقل');
  for (const l of ls) if (!acc(l.acc)) throw new Error('حساب غير موجود: ' + l.acc);
  const d = r2(sum(ls, l => num(l.dr))), c = r2(sum(ls, l => num(l.cr)));
  if (Math.abs(d - c) > 0.004) throw new Error('القيد غير متوازن: مدين ' + fmt(d) + ' / دائن ' + fmt(c));
  return ls;
}
function recurPost(t, month, date) {
  const ls = recurCheck(t);
  if ((t.done || []).some(x => x.month === month)) throw new Error('مرحّل من قبل لشهر ' + monthName(month));
  const j = postJE({ date, memo: t.name + ' — ' + monthName(month), ref: t.no + '-' + month, refType: 'recur', refId: t.id, branch: t.branch, cc: t.cc || '', lines: ls.map(l => ({ acc: l.acc, dr: num(l.dr), cr: num(l.cr), memo: l.memo || '' })) });
  (t.done = t.done || []).push({ month, jeId: j && j.id, at: new Date().toISOString(), by: (me() || {}).name });
  logAct('ترحيل قيد متكرر', t.name + ' — ' + monthName(month), t.id);
  return j;
}
/** ترحيل كل المستحق (ذرّي: أي خطأ يرجّع الكل) */
function recurPostAll(asOf = today()) {
  const snapJ = S.journals.length, snapSeq = { ...S.seq }, snapDone = S.recurJE.map(t => [t, (t.done || []).slice()]);
  let n = 0;
  try { for (const t of S.recurJE) for (const x of recurDue(t, asOf)) { recurPost(t, x.month, x.date); n++; } }
  catch (e) { S.journals.length = snapJ; S.seq = snapSeq; for (const [t, d] of snapDone) t.done = d; throw e; }
  return n;
}
const recurDueCount = () => sum(S.recurJE || [], t => recurDue(t).length);

/* ---------- الشاشة ---------- */
const FX_TABS = [['memo', 'الإشعارات المدينة والدائنة'], ['wo', 'إعدام الديون'], ['rec', 'القيود المتكررة']];
route('finx', () => {
  guard('accounting'); setTitle('التسويات المالية');
  const tab = CUR.q.get('t') || 'memo';
  view().innerHTML = `<div class="tabs">${FX_TABS.map(([k, t]) => `<a class="tab ${k === tab ? 'on' : ''}" href="#/finx?t=${k}">${t}${k === 'rec' && recurDueCount() ? ' <span class="badge warn">' + recurDueCount() + '</span>' : ''}</a>`).join('')}</div><div id="fx-v"></div>`;
  const box = $('#fx-v');
  if (tab === 'rec') return fxRecurPane(box);
  const rows = S.memos.filter(m => tab === 'wo' ? m.kind === 'wo' : m.kind !== 'wo').slice().sort(by(m => (m.date || '') + (m.no || ''), true));
  const okPost = canX(tab === 'wo' ? 'bad_debt' : 'memo_post');
  const live0 = rows.filter(m => m.status === 'posted');
  box.innerHTML = `${kpis(tab === 'wo' ? [{ t: 'ديون معدومة (مرحّلة)', v: money(sum(live0, 'total')) }, { t: 'عددها', v: live0.length }]
    : [{ t: 'إشعارات دائنة للعملاء', v: money(sum(live0.filter(m => m.side === 'cust' && m.kind === 'cn'), 'total')) }, { t: 'إشعارات مدينة للعملاء', v: money(sum(live0.filter(m => m.side === 'cust' && m.kind === 'dn'), 'total')) }, { t: 'إشعارات دائنة من الموردين', v: money(sum(live0.filter(m => m.side === 'supp' && m.kind === 'cn'), 'total')) }, { t: 'إشعارات مدينة للموردين', v: money(sum(live0.filter(m => m.side === 'supp' && m.kind === 'dn'), 'total')) }])}
    <div class="toolbar">${okPost ? (tab === 'wo' ? `<button class="btn primary" id="fx-wo">+ إعدام دين عميل</button>` : `<button class="btn primary" data-new="cust:cn">+ إشعار دائن لعميل</button><button class="btn" data-new="cust:dn">+ إشعار مدين لعميل</button><button class="btn" data-new="supp:cn">+ إشعار دائن من مورد</button><button class="btn" data-new="supp:dn">+ إشعار مدين لمورد</button>`) : '<span class="muted small">الإصدار للمخوّلين فقط</span>'}<input type="search" id="fx-s" placeholder="بحث برقم الإشعار أو الطرف أو السبب"></div>
    <p class="muted small">${tab === 'wo' ? 'الإعدام يشطب رصيد عميل لا يُحصَّل: مدين «الديون المعدومة» ودائن «العملاء»، ويحتاج اعتماد المالك أو المدير العام. لا يُعدّل ضريبة المخرجات.' : 'الدائن يخفّض المستحق (خصم لاحق، فرق سعر، تعويض) ويُخصم من البيانات المفتوحة بالأقدم أولاً. المدين يزيد المستحق (غرامة، فرق سعر، مصاريف) ويُسدد بسند قبض/صرف.'}</p>
    <div class="card" id="fx-t"></div>`;
  const cols = [C('no', 'الرقم'), C('date', 'التاريخ'), { k: 'k', t: 'النوع', v: memoTitle }, { k: 'p', t: 'الطرف', v: memoParty }, C('reason', 'السبب'), C('total', 'المبلغ', 'money'), { k: 'd', t: 'المتبقي', f: 'money', v: m => m.kind === 'dn' ? memoDue(m) : '' }, C('by', 'أصدره'), { k: 'st', t: 'الحالة', f: 'html', v: m => statusBadge(m.status) }];
  const draw = () => { const q = $('#fx-s').value.trim(); const rs = q ? smartFilter(rows, q, m => [m.no, memoParty(m), m.reason, memoTitle(m)].join(' ')) : rows; $('#fx-t').innerHTML = table(cols, rs, { onRow: 1, empty: 'لا توجد إشعارات' }); bindRows($('#fx-t'), rs, fxMemoView); };
  $('#fx-s').oninput = debounce(draw, 150); draw();
  $$('[data-new]', box).forEach(b => b.onclick = () => { const [side, kind] = b.dataset.new.split(':'); fxMemoNew(side, kind); });
  if ($('#fx-wo')) $('#fx-wo').onclick = () => fxMemoNew('cust', 'wo');
});
async function fxMemoNew(side, kind, pre = {}) {
  const m = { id: uid(), side, kind, date: today(), branch: defaultBranch(), vat: kind !== 'wo', total: 0, reason: '', partner: pre.partner || '', ...pre };
  const accs = side === 'cust' ? (kind === 'dn' ? a => /^[48]/.test(a.code) : a => /^[47]/.test(a.code)) : (kind === 'dn' ? a => /^[56]/.test(a.code) : a => /^[58]/.test(a.code));
  const reasons = kind === 'wo' ? ['تعذّر التحصيل بعد المتابعة', 'إفلاس أو إغلاق نشاط العميل', 'تسوية ودية', 'أخرى'] : side === 'cust' ? (kind === 'cn' ? ['خصم لاحق', 'فرق سعر', 'تعويض عن تأخير أو عيب', 'تسوية رصيد'] : ['فرق سعر', 'غرامة تأخير', 'مصاريف نقل أو تركيب إضافية', 'تسوية رصيد']) : (kind === 'cn' ? ['خصم كمية من المورد', 'فرق سعر', 'تعويض عن تالف', 'تسوية رصيد'] : ['فرق سعر', 'مصاريف إضافية من المورد', 'تسوية رصيد']);
  const r = await modal('إصدار ' + memoTitle(m), `<div class="form-grid">
    ${fld(MEMO_SIDE[side], `<select name="partner"><option value="">— اختر —</option>${side === 'cust' ? custOptions(m.partner) : suppOptions(m.partner)}</select>`)}
    ${fld('التاريخ', `<input type="date" name="date" value="${esc(m.date)}">`)}${fld('الفرع', `<select name="branch">${branchOptions(m.branch)}</select>`)}
    ${fld(kind === 'wo' ? 'المبلغ المعدوم' : 'المبلغ' + (kind === 'wo' ? '' : ' (شامل الضريبة إن وُجدت)'), `<input type="number" step="0.01" name="total" value="">`)}
    ${kind !== 'wo' ? fld('ضريبة القيمة المضافة', `<label class="chk"><input type="checkbox" name="vat" checked> المبلغ شامل ضريبة ${S.settings.vat || 15}%</label>`, 'chk') : ''}
    ${fld('السبب', `<input name="reason" list="fx-rs"><datalist id="fx-rs">${reasons.map(x => `<option value="${esc(x)}">`).join('')}</datalist>`)}
    ${fld('الحساب المقابل', `<select name="acc">${accOptions(memoDefaultAcc(side, kind), accs)}</select>`)}
    ${fld('ملاحظات', `<textarea name="note" rows="2"></textarea>`, 'wide')}</div><div id="fx-open" class="muted small"></div>`, {
    wide: true,
    onOpen: ov => { const sh = () => { const pid = $('[name=partner]', ov).value; if (!pid) { $('#fx-open', ov).innerHTML = ''; return; } const bal = side === 'cust' ? custBalance(pid) : suppBalance(pid), its = fxOpenItems(side, pid); $('#fx-open', ov).innerHTML = `<p>الرصيد المستحق: <b>${money(bal)}</b></p>` + (its.length ? table([C('no', 'المستند'), C('date', 'التاريخ'), C('total', 'الإجمالي', 'money'), C('due', 'المتبقي', 'money')], its.slice(0, 30)) : '<p>لا توجد بيانات مفتوحة.</p>'); }; $('[name=partner]', ov).onchange = sh; sh(); },
    actions: [{ label: kind === 'wo' ? 'اعتماد الإعدام' : 'ترحيل الإشعار', cls: 'primary', onClick: async ov => {
      const f = readForm(ov); Object.assign(m, { partner: f.partner, date: f.date || today(), branch: f.branch, total: r2(num(f.total)), vat: kind === 'wo' ? false : !!f.vat, reason: String(f.reason || '').trim(), acc: f.acc, note: f.note || '' });
      if (kind === 'wo') { let ap = me(); if (!['owner', 'gm'].includes(ap.role)) { ap = await managerPin('اعتماد إعدام دين ' + memoParty(m) + ' بمبلغ ' + money(m.total), u => ['owner', 'gm'].includes(u.role)); if (!ap) return false; } m.approvedBy = ap.name; }
      if (!(await confirmBox(`${memoTitle(m)} بمبلغ ${money(m.total)} على ${memoParty(m)}؟\nيرحَّل القيد فوراً ولا يُعدَّل (الإلغاء بقيد عكسي).`))) return false;
      const snap = { j: S.journals.length, seq: { ...S.seq }, a: S.accounts.length };
      try { memoPost(m); } catch (e) { S.journals.length = snap.j; S.seq = snap.seq; S.accounts.length = snap.a; S.memos = S.memos.filter(x => x !== m); throw e; }
      commit(); return m;
    } }, { label: 'إلغاء', value: null }]
  });
  if (r) { toast('تم ترحيل ' + memoTitle(r) + ' ' + r.no); if (CUR.name === 'finx') ROUTES.finx(); fxMemoView(r); }
  return r;
}
function fxMemoView(m) {
  const content = memoPaper(m);
  modal(memoTitle(m) + ' ' + m.no, `${m.status === 'cancelled' ? '<p class="badge bad">ملغي — ' + esc(m.cancelReason || '') + '</p>' : ''}${metaGrid([['الطرف', memoParty(m)], ['التاريخ', m.date], ['السبب', m.reason], ['الصافي', money(m.net)], ['الضريبة', money(m.vat)], ['الإجمالي', money(m.total)], ...(m.kind === 'dn' ? [['المسدد', money(memoPaid(m))], ['المتبقي', money(memoDue(m))]] : []), ['الحساب المقابل', accLabel(m.acc)], ['أصدره', m.by], ['اعتمده', m.approvedBy || '']])}${(m.allocations || []).length ? '<h4>خُصم من</h4>' + table([C('no', 'المستند'), C('amount', 'المبلغ', 'money')], m.allocations) : ''}`, {
    wide: true, actions: [{ label: 'طباعة / PDF', onClick: () => { showOutput(memoTitle(m) + ' ' + m.no, content, { fileName: m.no }); return false; } },
      ...(m.status === 'posted' && canX(m.kind === 'wo' ? 'bad_debt' : 'memo_post') && canX('doc_cancel') ? [{ label: 'إلغاء (قيد عكسي)', cls: 'danger', onClick: async () => { const rs = await promptBox('إلغاء ' + memoTitle(m), 'سبب الإلغاء'); if (!rs) return false; memoCancel(m, rs); commit(); toast('أُلغي ' + m.no); if (CUR.name === 'finx') ROUTES.finx(); return true; } }] : []),
      { label: 'إغلاق', value: null }]
  });
}
function fxRecurPane(box) {
  const ok = canX('recur_je'), rows = S.recurJE.slice().sort(by(t => t.no || ''));
  const due = rows.flatMap(t => recurDue(t).map(x => ({ t, ...x })));
  const FQ = { month: 'شهري', quarter: 'ربع سنوي', year: 'سنوي' };
  box.innerHTML = `${kpis([{ t: 'قوالب فعّالة', v: rows.filter(t => t.active !== false).length }, { t: 'قيود مستحقة الترحيل', v: due.length, cls: due.length ? 'warn' : '' }, { t: 'إجمالي المستحق', v: money(sum(due, x => sum(x.t.lines || [], l => num(l.dr)))) }])}
    <div class="toolbar">${ok ? `<button class="btn primary" id="rj-new">+ قيد متكرر</button>${due.length ? `<button class="btn" id="rj-all">ترحيل كل المستحق (${due.length})</button>` : ''}` : '<span class="muted small">للمحاسب والإدارة</span>'}</div>
    <p class="muted small">مثل الإيجار والاشتراكات والتأمين. ما يترحّل شي تلقائياً: يظهر القيد «مستحق» في يوم استحقاقه وترحّله أنت.</p>
    ${due.length ? `<div class="card"><h4>المستحق الآن</h4>${table([{ k: 'n', t: 'القيد', v: x => x.t.name }, { k: 'm', t: 'الشهر', v: x => monthName(x.month) }, C('date', 'التاريخ'), { k: 'a', t: 'المبلغ', f: 'money', v: x => sum(x.t.lines || [], l => num(l.dr)) }, { k: 'b', t: '', f: 'html', v: x => ok ? `<button class="btn sm primary" data-post="${esc(x.t.id)}|${esc(x.month)}|${esc(x.date)}">ترحيل</button>` : '' }], due)}</div>` : ''}
    <div class="card" id="rj-t">${table([C('no', 'الرقم'), C('name', 'القيد'), { k: 'f', t: 'التكرار', v: t => FQ[t.freq || 'month'] }, C('day', 'يوم الاستحقاق', 'num'), C('start', 'من'), C('end', 'إلى'), { k: 'a', t: 'المبلغ', f: 'money', v: t => sum(t.lines || [], l => num(l.dr)) }, { k: 'd', t: 'مرحّل', f: 'num', v: t => (t.done || []).length }, { k: 's', t: 'الحالة', v: t => t.active === false ? 'موقوف' : 'فعّال' }], rows, { onRow: 1, empty: 'لا توجد قيود متكررة' })}</div>`;
  bindRows($('#rj-t'), rows, t => fxRecurEdit(t));
  if ($('#rj-new')) $('#rj-new').onclick = () => fxRecurEdit();
  if ($('#rj-all')) $('#rj-all').onclick = async () => { if (!(await confirmBox('ترحيل ' + due.length + ' قيد مستحق؟'))) return; try { const n = recurPostAll(); commit(); toast('رُحّل ' + n + ' قيد'); } catch (e) { toast(e.message, 'err'); } ROUTES.finx(); };
  $$('[data-post]', box).forEach(b => b.onclick = async () => { const [id, mth, dt] = b.dataset.post.split('|'); const t = S.recurJE.find(x => x.id === id); const snap = { j: S.journals.length, seq: { ...S.seq } }; try { recurPost(t, mth, dt); commit(); toast('رُحّل ' + t.name); } catch (e) { S.journals.length = snap.j; S.seq = snap.seq; toast(e.message, 'err'); } ROUTES.finx(); });
}
async function fxRecurEdit(t) {
  if (!canX('recur_je')) return toast('لا تملك صلاحية', 'err');
  const isNew = !t; const x = t ? JSON.parse(JSON.stringify(t)) : { id: uid(), freq: 'month', day: 1, start: today().slice(0, 8) + '01', end: '', branch: defaultBranch(), active: true, lines: [{ acc: L('rentExp'), dr: 0, cr: 0 }, { acc: L('bank'), dr: 0, cr: 0 }], done: [] };
  const lrow = (l, i) => `<tr data-i="${i}"><td><select class="rl-a">${accOptions(l.acc)}</select></td><td><input class="rl-d" type="number" step="0.01" value="${num(l.dr) || ''}"></td><td><input class="rl-c" type="number" step="0.01" value="${num(l.cr) || ''}"></td><td><input class="rl-m" value="${esc(l.memo || '')}"></td><td><button type="button" class="btn sm rl-x">✕</button></td></tr>`;
  const r = await modal(isNew ? 'قيد متكرر جديد' : x.name, `<div class="form-grid">${fld('اسم القيد', `<input name="name" value="${esc(x.name || '')}" placeholder="مثال: إيجار المعرض">`)}${fld('التكرار', `<select name="freq">${[['month', 'شهري'], ['quarter', 'ربع سنوي'], ['year', 'سنوي']].map(([k, v]) => opt(k, v, x.freq)).join('')}</select>`)}${fld('يوم الاستحقاق (1-28)', `<input type="number" name="day" min="1" max="28" value="${esc(x.day)}">`)}${fld('من تاريخ', `<input type="date" name="start" value="${esc(x.start)}">`)}${fld('إلى تاريخ (اختياري)', `<input type="date" name="end" value="${esc(x.end || '')}">`)}${fld('الفرع', `<select name="branch">${branchOptions(x.branch)}</select>`)}${fld('فعّال', `<input type="checkbox" name="active" ${x.active !== false ? 'checked' : ''}>`, 'chk')}</div>
    <div class="tbl-wrap"><table class="tbl" id="rl"><thead><tr><th>الحساب</th><th>مدين</th><th>دائن</th><th>البيان</th><th></th></tr></thead><tbody>${x.lines.map(lrow).join('')}</tbody></table></div><button type="button" class="btn sm" id="rl-add">+ سطر</button> <span id="rl-sum" class="muted small"></span>`, {
    wide: true,
    onOpen: ov => { const rd = () => $$('#rl tbody tr', ov).map(tr => ({ acc: $('.rl-a', tr).value, dr: num($('.rl-d', tr).value), cr: num($('.rl-c', tr).value), memo: $('.rl-m', tr).value })); const tot = () => { const ls = rd(); $('#rl-sum', ov).textContent = 'مدين ' + fmt(sum(ls, 'dr')) + ' · دائن ' + fmt(sum(ls, 'cr')); }; const bind = () => { $$('.rl-x', ov).forEach(b => b.onclick = () => { b.closest('tr').remove(); tot(); }); $$('#rl input', ov).forEach(i => i.oninput = tot); }; $('#rl-add', ov).onclick = () => { $('#rl tbody', ov).insertAdjacentHTML('beforeend', lrow({ acc: L('miscExp') }, 99)); bind(); }; bind(); tot(); ov._rd = rd; },
    actions: [{ label: 'حفظ', cls: 'primary', onClick: ov => { const f = readForm(ov); Object.assign(x, { name: String(f.name || '').trim(), freq: f.freq, day: Math.min(28, Math.max(1, num(f.day) || 1)), start: f.start, end: f.end, branch: f.branch, active: !!f.active, lines: ov._rd().filter(l => l.dr || l.cr) }); recurCheck(x); if (!x.start) throw new Error('حدد تاريخ البداية'); if (isNew) { x.no = nextNo('RJ', 3); S.recurJE.push(x); } else Object.assign(t, x); logAct(isNew ? 'إضافة قيد متكرر' : 'تعديل قيد متكرر', x.name); commit(); return x; } }, { label: 'إلغاء', value: null }]
  });
  if (r) ROUTES.finx();
}

/* ---------- التقارير ---------- */
R('fx-memos', 'المحاسبة', 'سجل الإشعارات المدينة والدائنة', F => { const rows = S.memos.filter(m => m.kind !== 'wo' && m.status === 'posted' && inP(m.date, F) && inB(m.branch, F)).sort(by(m => m.date)).map(m => ({ no: m.no, date: m.date, k: memoTitle(m), p: memoParty(m), reason: m.reason, net: m.net, vat: m.vat, total: m.total, by: m.by })); return { cols: [C('no', 'الرقم'), C('date', 'التاريخ'), C('k', 'النوع'), C('p', 'الطرف'), C('reason', 'السبب'), C('net', 'الصافي', 'money'), C('vat', 'الضريبة', 'money'), C('total', 'الإجمالي', 'money'), C('by', 'أصدره')], rows, total: totals(rows, ['net', 'vat', 'total']), note: 'المرحّلة فقط — الملغاة لها قيد عكسي.' }; });
R('fx-baddebt', 'المحاسبة', 'الديون المعدومة', F => { const rows = S.memos.filter(m => m.kind === 'wo' && m.status === 'posted' && inP(m.date, F) && inB(m.branch, F)).sort(by(m => m.date)).map(m => ({ no: m.no, date: m.date, p: memoParty(m), reason: m.reason, total: m.total, by: m.by, ap: m.approvedBy })); return { cols: [C('no', 'الرقم'), C('date', 'التاريخ'), C('p', 'العميل'), C('reason', 'السبب'), C('total', 'المبلغ', 'money'), C('by', 'أعدّه'), C('ap', 'اعتمده')], rows, total: totals(rows, ['total']), note: '' }; }, { cost: 1 });
R('fx-recur', 'المحاسبة', 'جدول القيود المتكررة', F => { const rows = (S.recurJE || []).map(t => ({ no: t.no, name: t.name, a: r2(sum(t.lines || [], l => num(l.dr))), done: (t.done || []).length, due: recurDue(t).length, last: ((t.done || []).slice(-1)[0] || {}).month || '—', st: t.active === false ? 'موقوف' : 'فعّال' })); return { cols: [C('no', 'الرقم'), C('name', 'القيد'), C('a', 'المبلغ', 'money'), C('done', 'مرحّل', 'num'), C('due', 'مستحق', 'num'), C('last', 'آخر شهر'), C('st', 'الحالة')], rows, note: '' }; });
