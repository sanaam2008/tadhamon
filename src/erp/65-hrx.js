/* =====================================================================
   الموارد البشرية المتقدمة: عقود الموظفين وتجديدها وتنبيهات انتهائها
   تصفية نهاية الخدمة (نظام العمل السعودي) بقيد واعتماد · تقييم الأداء الدوري
   المبالغ المرتبطة بالرواتب لا تظهر إلا للمالك والمدير العام والمحاسب والموارد البشرية
   ===================================================================== */
Object.assign(XPERMS, {
  hr_contracts: ['إدارة عقود الموظفين', ['owner', 'gm', 'hr']],
  hr_eos: ['إعداد تصفية نهاية الخدمة', ['owner', 'gm', 'hr', 'accountant']],
  hr_appraise: ['تقييم أداء الموظفين', ['owner', 'gm', 'hr', 'branch_manager', 'sales_manager']]
});
const CONTRACT_TYPES = ['محدد المدة', 'غير محدد المدة', 'تجربة', 'دوام جزئي'];
const EOS_REASONS = {
  end: 'انتهاء العقد أو إنهاؤه من صاحب العمل', resign: 'استقالة', art80: 'فصل وفق المادة 80 (بدون مكافأة)',
  force: 'قوة قاهرة / وفاة / عجز', marriage: 'استقالة عاملة خلال 6 أشهر من الزواج أو 3 من الوضع (مكافأة كاملة)'
};
const empContracts = e => (S.empContracts || []).filter(c => c.empId === e.id).sort(by(c => c.start || ''));
const empContract = e => empContracts(e).filter(c => c.status !== 'ended').slice(-1)[0] || null;
const contractDaysLeft = c => c && c.end ? daysBetween(today(), c.end) : null;

/** مكافأة نهاية الخدمة: نصف أجر شهر عن كل سنة من أول 5، وأجر شهر عن كل سنة بعدها؛ والاستقالة: 0 قبل سنتين، الثلث 2-5، الثلثان 5-10، كاملة 10+ */
function eosCalc(e, { endDate = today(), reason = 'end', wage } = {}) {
  const days = Math.max(0, daysBetween(e.hireDate || endDate, endDate) + 1), y = days / 365, w = wage != null ? num(wage) : empGross(e);
  const full = y <= 5 ? w / 2 * y : w / 2 * 5 + w * (y - 5);
  let factor = 1, why = 'مكافأة كاملة';
  if (reason === 'art80') { factor = 0; why = 'لا يستحق مكافأة (المادة 80)'; }
  else if (reason === 'resign') { if (y < 2) { factor = 0; why = 'استقالة قبل سنتين: لا مكافأة'; } else if (y < 5) { factor = 1 / 3; why = 'استقالة 2-5 سنوات: ثلث المكافأة'; } else if (y < 10) { factor = 2 / 3; why = 'استقالة 5-10 سنوات: ثلثا المكافأة'; } else why = 'استقالة 10 سنوات فأكثر: مكافأة كاملة'; }
  return { days, years: r2(y), wage: r2(w), full: r2(full), factor, amount: r2(full * factor), why };
}
const empLoanRemain = e => r2(sum((S.loans || []).filter(l => l.empId === e.id && l.status !== 'cancelled'), l => Math.max(0, num(l.amount) - num(l.paidCount) * num(l.monthly))));
/** ترحيل التصفية: مكافأة + إجازات + أيام غير مدفوعة + إضافات − سلف − خصومات = الصافي المستحق */
function eosPost(x) {
  const e = emp(x.empId); if (!e) throw new Error('اختر الموظف');
  if (e.active === false && !x.allowInactive) throw new Error('الموظف منتهية خدمته من قبل');
  if ((S.eosSettles || []).some(s => s.empId === e.id && s.status === 'posted')) throw new Error('يوجد تصفية مرحّلة لهذا الموظف');
  const eosAmt = r2(num(x.eos)), leaveAmt = r2(num(x.leaveAmt)), unpaid = r2(num(x.unpaidAmt)), other = r2(num(x.otherAdd)), loans = r2(num(x.loanDed)), ded = r2(num(x.otherDed));
  const net = r2(eosAmt + leaveAmt + unpaid + other - loans - ded);
  if (net < 0) throw new Error('الصافي سالب — راجع الخصومات');
  const provBal = r2(-accBalance(fxAcc('eosProv')));
  const fromProv = x.useProv ? r2(Math.min(eosAmt, Math.max(0, provBal))) : 0;
  const lines = [{ acc: fxAcc('eosProv'), dr: fromProv }, { acc: fxAcc('eosExp'), dr: r2(eosAmt - fromProv) }, { acc: L('salaryExp'), dr: r2(leaveAmt + unpaid + other) },
    { acc: L('empAdv'), cr: loans, party: e.id }, { acc: L('miscExp'), cr: ded }, { acc: L('salaries'), cr: net, party: e.id }];
  const no = nextNo('EOS', 4);
  const j = postJE({ date: x.endDate, memo: 'تصفية نهاية خدمة ' + e.name + ' — ' + EOS_REASONS[x.reason], ref: no, refType: 'eos', refId: x.id, branch: e.branch, lines });
  x.loanSnap = (S.loans || []).filter(l => l.empId === e.id && l.status !== 'cancelled').map(l => [l.id, l.paidCount]);
  if (loans > 0) for (const l of S.loans) if (l.empId === e.id && l.status !== 'cancelled') { l.paidCount = Math.max(num(l.paidCount), num(l.installments)); l.settledBy = no; }
  Object.assign(x, { no, net, fromProv, jeId: j && j.id, status: 'posted', at: new Date().toISOString(), by: (me() || {}).name, prevActive: e.active !== false, prevEnd: e.endDate || '' });
  e.active = false; e.endDate = x.endDate; e.endReason = EOS_REASONS[x.reason];
  if (!S.eosSettles.includes(x)) S.eosSettles.push(x);
  logAct('تصفية نهاية خدمة', no + ' — ' + e.name, x.id);
  return x;
}
function eosCancel(x, reason) {
  if (x.status !== 'posted') throw new Error('التصفية غير مرحّلة');
  if (x.jeId) reverseJE(x.jeId, 'إلغاء تصفية ' + x.no);
  for (const [id, pc] of x.loanSnap || []) { const l = S.loans.find(y => y.id === id); if (l) { l.paidCount = pc; delete l.settledBy; } }
  const e = emp(x.empId); if (e && x.prevActive) { e.active = true; e.endDate = x.prevEnd || ''; delete e.endReason; }
  x.status = 'cancelled'; x.cancelReason = reason; x.cancelledBy = (me() || {}).name;
  logAct('إلغاء تصفية نهاية خدمة', x.no + ' — ' + reason, x.id);
}

/* ---------- تقييم الأداء ---------- */
const APR_CRIT_DEF = ['الالتزام بالدوام والانضباط', 'جودة العمل ودقته', 'تحقيق الأهداف والمبيعات', 'التعامل مع العملاء', 'التعاون والعمل الجماعي', 'المبادرة والتطوير'];
const aprCriteria = () => (S.settings.aprCriteria && S.settings.aprCriteria.length ? S.settings.aprCriteria : APR_CRIT_DEF);
const aprPct = a => { const sc = (a.scores || []).filter(s => num(s.v) > 0); return sc.length ? Math.round(sum(sc, s => num(s.v)) / (sc.length * 5) * 100) : 0; };
const aprGrade = p => p >= 90 ? 'ممتاز' : p >= 80 ? 'جيد جداً' : p >= 65 ? 'جيد' : p >= 50 ? 'مقبول' : 'يحتاج تطوير';
/** مؤشرات فعلية تساعد المقيّم (لا تُحتسب تلقائياً): الغياب والتأخير ونسبة تحقيق المبيعات إن وُجد هدف */
function aprFacts(e, from, to) {
  const att = (S.attendance || []).filter(a => a.empId === e.id && a.date >= from && a.date <= to);
  const u = S.users.find(x => x.empId === e.id);
  const sales = u ? r2(sum(docsOf('inv', d => live(d) && d.seller === u.id && d.date >= from && d.date <= to), d => docTotals(d).net)) : null;
  return { absent: att.filter(a => a.status === 'absent').length, late: att.filter(a => a.status === 'late').length, days: att.length, sales };
}

/* ---------- الشاشة ---------- */
const HX_TABS = [['contracts', 'العقود'], ['eos', 'تصفية نهاية الخدمة'], ['apr', 'تقييم الأداء']];
route('hrx', () => {
  guard('hr'); setTitle('الموارد البشرية — العقود والتصفيات والتقييم');
  const tab = CUR.q.get('t') || 'contracts';
  view().innerHTML = `<div class="tabs">${HX_TABS.map(([k, t]) => `<a class="tab ${k === tab ? 'on' : ''}" href="#/hrx?t=${k}">${t}</a>`).join('')}</div><div id="hx-v"></div>`;
  const box = $('#hx-v');
  if (tab === 'eos') return hxEosPane(box);
  if (tab === 'apr') return hxAprPane(box);
  const act = S.employees.filter(e => e.active !== false);
  const rows = act.map(e => { const c = empContract(e); return { e, c, left: c ? contractDaysLeft(c) : (e.contractEnd ? daysBetween(today(), e.contractEnd) : null) }; }).sort(by(r => r.left == null ? 99999 : r.left));
  const soon = rows.filter(r => r.left != null && r.left <= 60);
  box.innerHTML = `${kpis([{ t: 'موظفون على رأس العمل', v: act.length }, { t: 'عقود تنتهي خلال 60 يوم', v: soon.filter(r => r.left >= 0).length, cls: soon.length ? 'warn' : '' }, { t: 'عقود منتهية لم تُجدد', v: rows.filter(r => r.left != null && r.left < 0).length, cls: rows.some(r => r.left != null && r.left < 0) ? 'bad' : '' }, { t: 'بدون عقد مسجل', v: rows.filter(r => !r.c).length }])}
    <div class="card" id="hc-t">${table([{ k: 'n', t: 'الموظف', v: r => r.e.name }, { k: 'j', t: 'الوظيفة', v: r => r.e.job }, { k: 'b', t: 'الفرع', v: r => branchName(r.e.branch) }, { k: 't', t: 'نوع العقد', v: r => r.c ? r.c.type : '—' }, { k: 's', t: 'البداية', v: r => r.c ? r.c.start : r.e.hireDate }, { k: 'en', t: 'النهاية', v: r => r.c ? r.c.end || 'مفتوح' : r.e.contractEnd }, { k: 'pr', t: 'نهاية التجربة', v: r => r.c ? r.c.probationEnd || '' : '' }, { k: 'l', t: 'المتبقي (يوم)', f: 'num', v: r => r.left }, { k: 'st', t: 'التنبيه', f: 'html', v: r => r.left == null ? '' : r.left < 0 ? badge('منتهي', 'bad') : r.left <= 30 ? badge('ينتهي قريباً', 'bad') : r.left <= 60 ? badge('خلال شهرين', 'warn') : badge('ساري', 'ok') }], rows, { onRow: 1, empty: 'لا يوجد موظفون' })}</div>`;
  bindRows($('#hc-t'), rows, r => hxContracts(r.e));
});
async function hxContracts(e) {
  const list = empContracts(e), ok = canX('hr_contracts');
  const r = await modal('عقود ' + e.name, `${table([C('no', 'الرقم'), C('type', 'النوع'), C('start', 'البداية'), C('end', 'النهاية'), C('probationEnd', 'نهاية التجربة'), { k: 's', t: 'الحالة', v: c => ({ active: 'ساري', renewed: 'مُجدَّد', ended: 'منتهي' })[c.status] || c.status }, C('note', 'ملاحظات'), C('by', 'بواسطة')], list.slice().reverse(), { empty: 'لا توجد عقود مسجلة — المسجل في ملف الموظف: نهاية العقد ' + (e.contractEnd || '—') })}`, {
    wide: true, actions: [...(ok ? [{ label: list.length ? 'تجديد / عقد جديد' : 'تسجيل العقد', cls: 'primary', onClick: () => 'new' }] : []), { label: 'إغلاق', value: null }]
  });
  if (r !== 'new') return;
  const last = empContract(e), start = last && last.end ? addDays(last.end, 1) : (e.hireDate || today());
  const res = await modal('عقد ' + e.name, `<div class="form-grid">${fld('نوع العقد', `<select name="type">${CONTRACT_TYPES.map(t => opt(t, t, last ? last.type : 'محدد المدة')).join('')}</select>`)}${fld('البداية', `<input type="date" name="start" value="${esc(start)}">`)}${fld('المدة (أشهر) — للمحدد', '<input type="number" name="months" value="12">')}${fld('النهاية', `<input type="date" name="end" value="${esc(addDays(start, 364))}">`)}${fld('نهاية فترة التجربة', `<input type="date" name="probationEnd" value="${last ? '' : esc(addDays(start, 89))}">`)}${fld('ملاحظات', '<input name="note">', 'wide')}</div>`, {
    wide: true, onOpen: ov => { const upd = () => { const s = $('[name=start]', ov).value, m = num($('[name=months]', ov).value); if (s && m) { const d = new Date(s + 'T12:00:00'); d.setMonth(d.getMonth() + m); d.setDate(d.getDate() - 1); $('[name=end]', ov).value = d.toISOString().slice(0, 10); } }; $('[name=months]', ov).oninput = upd; $('[name=start]', ov).onchange = upd; $('[name=type]', ov).onchange = () => { if ($('[name=type]', ov).value === 'غير محدد المدة') $('[name=end]', ov).value = ''; }; },
    actions: [{ label: 'حفظ', cls: 'primary', onClick: ov => { const f = readForm(ov); if (!f.start) throw new Error('حدد البداية'); if (f.type !== 'غير محدد المدة' && !f.end) throw new Error('حدد النهاية'); if (f.end && f.end < f.start) throw new Error('النهاية قبل البداية'); if (last) last.status = 'renewed'; const c = { id: uid(), no: nextNo('EC', 4), empId: e.id, branch: e.branch, type: f.type, start: f.start, end: f.type === 'غير محدد المدة' ? '' : f.end, probationEnd: f.probationEnd, note: f.note, status: 'active', by: (me() || {}).name, at: new Date().toISOString() }; S.empContracts.push(c); e.contractEnd = c.end; logAct(last ? 'تجديد عقد' : 'تسجيل عقد', e.name + ' ' + c.no, c.id); commit(); return c; } }, { label: 'إلغاء', value: null }]
  });
  if (res) { toast('حُفظ العقد'); ROUTES.hrx(); }
}
function hxEosPane(box) {
  const pay = canPayData(), rows = (S.eosSettles || []).slice().sort(by(x => x.endDate || '', true));
  box.innerHTML = `${pay && canX('hr_eos') ? `<div class="toolbar"><select id="eo-e">${S.employees.filter(e => e.active !== false).map(e => opt(e.id, e.name + (e.job ? ' — ' + e.job : ''))).join('')}</select><button class="btn primary" id="eo-new">+ تصفية نهاية خدمة</button><a class="btn" href="#/reports?r=h-eosb">المستحقات التقديرية لكل الموظفين</a></div>` : `<p class="muted">${pay ? 'الإعداد للمخوّلين فقط.' : 'مبالغ التصفيات للمالك والمدير العام والمحاسب والموارد البشرية فقط.'}</p>`}
    <p class="muted small">الحساب وفق نظام العمل: نصف أجر شهر عن كل سنة من أول 5 سنوات وأجر شهر عن كل سنة بعدها، والأجر = الأساسي + البدلات الثابتة. الاستقالة: لا شيء قبل سنتين، الثلث 2-5، الثلثان 5-10، كاملة بعد 10. راجع الحالات الخاصة مع المختص قبل الاعتماد.</p>
    <div class="card" id="eo-t">${table([C('no', 'الرقم'), { k: 'n', t: 'الموظف', v: x => (emp(x.empId) || {}).name }, C('endDate', 'آخر يوم عمل'), { k: 'r', t: 'السبب', v: x => EOS_REASONS[x.reason] }, ...(pay ? [C('eos', 'المكافأة', 'money'), C('net', 'الصافي المستحق', 'money')] : []), C('approvedBy', 'اعتمده'), { k: 's', t: 'الحالة', f: 'html', v: x => statusBadge(x.status) }], rows, { onRow: pay ? 1 : 0, empty: 'لا توجد تصفيات' })}</div>`;
  if (pay) bindRows($('#eo-t'), rows, hxEosView);
  if ($('#eo-new')) $('#eo-new').onclick = () => { const e = emp($('#eo-e').value); if (e) hxEosNew(e); };
}
async function hxEosNew(e) {
  if (!canPayData() || !canX('hr_eos')) return toast('لا تملك صلاحية', 'err');
  const x = { id: uid(), empId: e.id, branch: e.branch, endDate: today(), reason: 'end', useProv: true };
  const lb = leaveBalance(e), loan = empLoanRemain(e);
  const r = await modal('تصفية نهاية خدمة — ' + e.name, `<div class="form-grid">${fld('آخر يوم عمل', `<input type="date" name="endDate" value="${today()}">`)}${fld('سبب انتهاء الخدمة', `<select name="reason">${Object.entries(EOS_REASONS).map(([k, v]) => opt(k, v, 'end')).join('')}</select>`)}${fld('الأجر الشهري المعتمد', `<input type="number" step="0.01" name="wage" value="${empGross(e)}">`)}${fld('المكافأة', '<input type="number" step="0.01" name="eos">')}${fld('رصيد الإجازات (يوم)', `<input type="number" step="0.5" name="leaveDays" value="${Math.max(0, lb)}">`)}${fld('بدل الإجازات', '<input type="number" step="0.01" name="leaveAmt">')}${fld('أيام عمل غير مدفوعة', '<input type="number" name="unpaidDays" value="0">')}${fld('مبلغها', '<input type="number" step="0.01" name="unpaidAmt" value="0">')}${fld('إضافات أخرى', '<input type="number" step="0.01" name="otherAdd" value="0">')}${fld('خصم السلف المتبقية', `<input type="number" step="0.01" name="loanDed" value="${loan}">`)}${fld('خصومات أخرى (عهد، تلفيات)', '<input type="number" step="0.01" name="otherDed" value="0">')}${fld('من مخصص نهاية الخدمة', '<label class="chk"><input type="checkbox" name="useProv" checked> حمّل المكافأة على المخصص المكوَّن أولاً</label>', 'chk')}${fld('ملاحظات', '<input name="note">', 'wide')}</div><div id="eo-calc" class="card"></div>`, {
    wide: true,
    onOpen: ov => {
      const calc = (keep) => { const f = readForm(ov), c = eosCalc(e, { endDate: f.endDate, reason: f.reason, wage: num(f.wage) }), dw = num(f.wage) / 30;
        if (!keep || keep === 'eos') $('[name=eos]', ov).value = c.amount;
        if (!keep || keep === 'leave') $('[name=leaveAmt]', ov).value = r2(num(f.leaveDays) * dw);
        if (!keep || keep === 'unpaid') $('[name=unpaidAmt]', ov).value = r2(num(f.unpaidDays) * dw);
        const g = readForm(ov), net = r2(num(g.eos) + num(g.leaveAmt) + num(g.unpaidAmt) + num(g.otherAdd) - num(g.loanDed) - num(g.otherDed));
        $('#eo-calc', ov).innerHTML = kpis([{ t: 'مدة الخدمة', v: fmt(c.years) + ' سنة', s: c.days + ' يوم' }, { t: 'المكافأة الكاملة', v: money(c.full) }, { t: 'المستحق', v: money(c.amount), s: c.why }, { t: 'الصافي للموظف', v: money(net), cls: net < 0 ? 'bad' : '' }]); };
      ['endDate', 'reason', 'wage'].forEach(n => $(`[name=${n}]`, ov).onchange = () => calc());
      $('[name=leaveDays]', ov).oninput = () => calc('leave'); $('[name=unpaidDays]', ov).oninput = () => calc('unpaid');
      ['eos', 'leaveAmt', 'unpaidAmt', 'otherAdd', 'loanDed', 'otherDed'].forEach(n => $(`[name=${n}]`, ov).oninput = () => calc('none'));
      calc();
    },
    actions: [{ label: 'اعتماد وترحيل', cls: 'primary', onClick: async ov => {
      const f = readForm(ov); const c = eosCalc(e, { endDate: f.endDate, reason: f.reason, wage: num(f.wage) });
      Object.assign(x, { endDate: f.endDate, reason: f.reason, wage: num(f.wage), years: c.years, eos: r2(num(f.eos)), calcEos: c.amount, leaveDays: num(f.leaveDays), leaveAmt: r2(num(f.leaveAmt)), unpaidDays: num(f.unpaidDays), unpaidAmt: r2(num(f.unpaidAmt)), otherAdd: r2(num(f.otherAdd)), loanDed: r2(num(f.loanDed)), otherDed: r2(num(f.otherDed)), useProv: !!f.useProv, note: f.note });
      let ap = me(); if (!['owner', 'gm'].includes(ap.role)) { ap = await managerPin('اعتماد تصفية نهاية خدمة ' + e.name, u => ['owner', 'gm'].includes(u.role)); if (!ap) return false; }
      x.approvedBy = ap.name;
      if (!(await confirmBox('ترحيل تصفية ' + e.name + '؟ ينهي خدمة الموظف ويرحّل القيد (الصافي يُسجَّل مستحقاً للموظف ويُصرف بسند صرف).'))) return false;
      const snap = { j: S.journals.length, seq: { ...S.seq }, a: S.accounts.length, loans: S.loans.map(l => [l, l.paidCount, l.settledBy]), act: e.active, end: e.endDate, er: e.endReason };
      try { eosPost(x); } catch (er) { S.journals.length = snap.j; S.seq = snap.seq; S.accounts.length = snap.a; for (const [l, p, s] of snap.loans) { l.paidCount = p; if (s === undefined) delete l.settledBy; else l.settledBy = s; } e.active = snap.act; e.endDate = snap.end; e.endReason = snap.er; S.eosSettles = S.eosSettles.filter(y => y !== x); throw er; }
      commit(); return x;
    } }, { label: 'إلغاء', value: null }]
  });
  if (r) { toast('رُحّلت التصفية ' + r.no); ROUTES.hrx(); hxEosView(r); }
}
function hxEosView(x) {
  const e = emp(x.empId) || {};
  const body = metaGrid([['الرقم', x.no], ['الموظف', e.name], ['الوظيفة', e.job], ['تاريخ المباشرة', e.hireDate], ['آخر يوم عمل', x.endDate], ['مدة الخدمة', fmt(x.years) + ' سنة'], ['السبب', EOS_REASONS[x.reason]], ['الأجر المعتمد', money(x.wage)], ['اعتمده', x.approvedBy], ['أعدّه', x.by]])
    + table([C('l', 'البند'), C('v', 'المبلغ', 'money')], [{ l: 'مكافأة نهاية الخدمة' + (Math.abs(num(x.eos) - num(x.calcEos)) > 0.01 ? ' (المحسوبة ' + fmt(x.calcEos) + ')' : ''), v: x.eos }, { l: 'بدل الإجازات (' + fmtQ(x.leaveDays) + ' يوم)', v: x.leaveAmt }, { l: 'أيام عمل غير مدفوعة (' + fmtQ(x.unpaidDays) + ')', v: x.unpaidAmt }, { l: 'إضافات أخرى', v: x.otherAdd }, { l: 'خصم السلف', v: -num(x.loanDed) }, { l: 'خصومات أخرى', v: -num(x.otherDed) }, { l: 'الصافي المستحق', v: x.net }]);
  const pp = paper('مخالصة نهاية خدمة ' + x.no, body + '<p class="small">أقر أنا الموظف المذكور أعلاه باستلام كامل مستحقاتي الموضحة، وأنه لا يوجد لي أي مطالبات أخرى لدى الشركة.</p>', { kind: 'مخالصة نهاية خدمة', sigs: ['الموظف', 'الموارد البشرية', 'المدير العام'] });
  modal('تصفية ' + x.no + ' — ' + (e.name || ''), (x.status === 'cancelled' ? badge('ملغاة — ' + (x.cancelReason || ''), 'bad') : '') + body, {
    wide: true, actions: [{ label: 'طباعة المخالصة', onClick: () => { showOutput('مخالصة ' + x.no, pp, { fileName: x.no }); return false; } }, ...(x.status === 'posted' && ['owner', 'gm'].includes((me() || {}).role) ? [{ label: 'إلغاء (قيد عكسي)', cls: 'danger', onClick: async () => { const rs = await promptBox('إلغاء التصفية', 'السبب'); if (!rs) return false; eosCancel(x, rs); commit(); ROUTES.hrx(); return true; } }] : []), { label: 'إغلاق', value: null }]
  });
}
function hxAprPane(box) {
  const ok = canX('hr_appraise'), per = CUR.q.get('p') || yearOf(today());
  const rows = (S.appraisals || []).filter(a => !per || String(a.period || '').startsWith(per)).sort(by(a => (a.period || '') + (a.at || ''), true));
  const fin = rows.filter(a => a.status === 'final');
  box.innerHTML = `${kpis([{ t: 'تقييمات معتمدة', v: fin.length }, { t: 'متوسط الأداء', v: fin.length ? Math.round(sum(fin, aprPct) / fin.length) + '%' : '—' }, { t: 'ممتاز وجيد جداً', v: fin.filter(a => aprPct(a) >= 80).length }, { t: 'يحتاج تطوير', v: fin.filter(a => aprPct(a) < 50).length }])}
    <div class="toolbar">${fld('السنة', `<input id="ap-p" type="number" value="${esc(per)}">`)}${ok ? `<select id="ap-e">${S.employees.filter(e => e.active !== false).map(e => opt(e.id, e.name)).join('')}</select><button class="btn primary" id="ap-new">+ تقييم أداء</button>` : ''}${['owner', 'gm', 'hr'].includes((me() || {}).role) ? '<button class="btn" id="ap-crit">معايير التقييم</button>' : ''}</div>
    <div class="card" id="ap-t">${table([{ k: 'n', t: 'الموظف', v: a => (emp(a.empId) || {}).name }, C('period', 'الفترة'), { k: 'p', t: 'النتيجة', f: 'pct', v: aprPct }, { k: 'g', t: 'التقدير', v: a => aprGrade(aprPct(a)) }, C('by', 'المقيّم'), { k: 's', t: 'الحالة', f: 'html', v: a => a.status === 'final' ? badge('معتمد', 'ok') : badge('مسودة', 'muted') }, { k: 'k', t: 'اطلاع الموظف', v: a => a.ack ? '✔ ' + a.ack : '' }], rows, { onRow: 1, empty: 'لا توجد تقييمات' })}</div>`;
  $('#ap-p').onchange = ev => go('#/hrx?t=apr&p=' + ev.target.value);
  bindRows($('#ap-t'), rows, a => hxAprEdit(emp(a.empId), a));
  if ($('#ap-new')) $('#ap-new').onclick = () => { const e = emp($('#ap-e').value); if (e) hxAprEdit(e); };
  if ($('#ap-crit')) $('#ap-crit').onclick = async () => { const v = await modal('معايير التقييم', `<label class="fld wide"><span>معيار في كل سطر</span><textarea id="ac-c" rows="8">${esc(aprCriteria().join('\n'))}</textarea></label>`, { actions: [{ label: 'حفظ', cls: 'primary', onClick: ov => $('#ac-c', ov).value.split('\n').map(s => s.trim()).filter(Boolean) }, { label: 'إلغاء', value: null }] }); if (v && v.length) { S.settings.aprCriteria = v; logAct('تعديل معايير التقييم', v.length + ' معيار'); commit(); ROUTES.hrx(); } };
}
async function hxAprEdit(e, a) {
  if (!e) return;
  const isNew = !a, ok = canX('hr_appraise') && (!a || a.status !== 'final');
  const x = a ? JSON.parse(JSON.stringify(a)) : { id: uid(), empId: e.id, branch: e.branch, period: yearOf(today()) + '-H' + (+today().slice(5, 7) <= 6 ? 1 : 2), scores: aprCriteria().map(k => ({ k, v: 0 })), status: 'draft' };
  const [y, h] = String(x.period).split('-H'), from = y + (h === '2' ? '-07-01' : '-01-01'), to = y + (h === '2' ? '-12-31' : '-06-30');
  const fc = aprFacts(e, from, to);
  const r = await modal('تقييم أداء — ' + e.name, `<p class="muted small">وقائع الفترة للاستئناس: حضور مسجل ${fc.days} يوم · غياب ${fc.absent} · تأخير ${fc.late}${fc.sales != null && canCost() ? ' · صافي مبيعاته ' + money(fc.sales) : ''}</p>
    <div class="form-grid">${fld('الفترة', `<select name="period" ${ok ? '' : 'disabled'}>${[yearOf(today()) - 1, yearOf(today())].flatMap(yy => [yy + '-H1', yy + '-H2']).map(p => opt(p, p.replace('-H1', ' — النصف الأول').replace('-H2', ' — النصف الثاني'), x.period)).join('')}</select>`)}</div>
    <div class="tbl-wrap"><table class="tbl" id="ap-s"><thead><tr><th>المعيار</th>${[1, 2, 3, 4, 5].map(v => `<th class="c">${v}</th>`).join('')}</tr></thead><tbody>${x.scores.map((s, i) => `<tr><td class="wr">${esc(s.k)}</td>${[1, 2, 3, 4, 5].map(v => `<td class="c"><input type="radio" name="s${i}" value="${v}" ${num(s.v) === v ? 'checked' : ''} ${ok ? '' : 'disabled'}></td>`).join('')}</tr>`).join('')}</tbody></table></div>
    <p class="small">1 ضعيف · 2 مقبول · 3 جيد · 4 جيد جداً · 5 ممتاز — <b id="ap-r"></b></p>
    <div class="form-grid">${fld('نقاط القوة', `<textarea name="strengths" rows="2" ${ok ? '' : 'disabled'}>${esc(x.strengths || '')}</textarea>`, 'wide')}${fld('مجالات التطوير', `<textarea name="improve" rows="2" ${ok ? '' : 'disabled'}>${esc(x.improve || '')}</textarea>`, 'wide')}${fld('الأهداف للفترة القادمة', `<textarea name="goals" rows="2" ${ok ? '' : 'disabled'}>${esc(x.goals || '')}</textarea>`, 'wide')}</div>`, {
    wide: true,
    onOpen: ov => { const sh = () => { const sc = x.scores.map((s, i) => ({ k: s.k, v: num(($(`input[name=s${i}]:checked`, ov) || {}).value) })), p = aprPct({ scores: sc }); $('#ap-r', ov).textContent = p ? 'النتيجة ' + p + '% — ' + aprGrade(p) : ''; }; $$('input[type=radio]', ov).forEach(i => i.onchange = sh); sh(); },
    actions: [...(ok ? [{ label: 'حفظ مسودة', onClick: ov => hxAprSave(x, a, ov, 'draft') }, { label: 'اعتماد التقييم', cls: 'primary', onClick: ov => hxAprSave(x, a, ov, 'final') }] : []),
      ...(a && a.status === 'final' && !a.ack ? [{ label: 'تسجيل اطلاع الموظف', onClick: () => { a.ack = today(); logAct('اطلاع موظف على تقييم', e.name); commit(); ROUTES.hrx(); return true; } }] : []),
      ...(a && a.status === 'final' ? [{ label: 'طباعة', onClick: () => { showOutput('تقييم ' + e.name, paper('تقييم أداء ' + e.name + ' — ' + a.period, metaGrid([['الموظف', e.name], ['الوظيفة', e.job], ['الفترة', a.period], ['النتيجة', aprPct(a) + '% — ' + aprGrade(aprPct(a))], ['المقيّم', a.by]]) + table([C('k', 'المعيار'), C('v', 'الدرجة /5', 'num')], a.scores) + metaGrid([['نقاط القوة', a.strengths], ['مجالات التطوير', a.improve], ['الأهداف', a.goals]]), { kind: 'تقييم أداء', sigs: ['المقيّم', 'الموظف', 'الموارد البشرية'] })); return false; } }] : []),
      { label: 'إغلاق', value: null }]
  });
  if (r) ROUTES.hrx();
}
function hxAprSave(x, a, ov, status) {
  const f = readForm(ov);
  x.scores = x.scores.map((s, i) => ({ k: s.k, v: num(($(`input[name=s${i}]:checked`, ov) || {}).value) }));
  if (status === 'final' && x.scores.some(s => !s.v)) throw new Error('قيّم كل المعايير قبل الاعتماد');
  if (!a && (S.appraisals || []).some(y => y.empId === x.empId && y.period === f.period)) throw new Error('يوجد تقييم لهذا الموظف في نفس الفترة');
  Object.assign(x, { period: f.period || x.period, strengths: f.strengths, improve: f.improve, goals: f.goals, status, pct: aprPct(x), by: (me() || {}).name, at: new Date().toISOString() });
  if (a) Object.assign(a, x); else S.appraisals.push(x);
  logAct(status === 'final' ? 'اعتماد تقييم أداء' : 'حفظ تقييم أداء', (emp(x.empId) || {}).name + ' ' + x.period); commit(); return x;
}

/* ---------- التقارير ---------- */
R('h-contracts-all', 'الموارد البشرية', 'العقود وتواريخ انتهائها', F => { const rows = S.employees.filter(e => e.active !== false && inB(e.branch, F)).map(e => { const c = empContract(e), end = c ? c.end : e.contractEnd; return { name: e.name, job: e.job, b: branchName(e.branch), t: c ? c.type : '—', s: c ? c.start : e.hireDate, end: end || 'مفتوح', pr: c ? c.probationEnd || '' : '', left: end ? daysBetween(today(), end) : null }; }).sort(by(r => r.left == null ? 99999 : r.left)); return { cols: [C('name', 'الموظف'), C('job', 'الوظيفة'), C('b', 'الفرع'), C('t', 'النوع'), C('s', 'البداية'), C('end', 'النهاية'), C('pr', 'نهاية التجربة'), C('left', 'المتبقي (يوم)', 'num')], rows, note: 'السالب = عقد منتهٍ لم يُجدَّد.' }; });
R('h-eos-settled', 'الموارد البشرية', 'تصفيات نهاية الخدمة المرحّلة', F => { const rows = (S.eosSettles || []).filter(x => x.status === 'posted' && inP(x.endDate, F)).map(x => ({ no: x.no, n: (emp(x.empId) || {}).name, d: x.endDate, r: EOS_REASONS[x.reason], y: x.years, eos: x.eos, lv: x.leaveAmt, ded: r2(num(x.loanDed) + num(x.otherDed)), net: x.net, ap: x.approvedBy })); return { cols: [C('no', 'الرقم'), C('n', 'الموظف'), C('d', 'آخر يوم'), C('r', 'السبب'), C('y', 'السنوات', 'num'), C('eos', 'المكافأة', 'money'), C('lv', 'الإجازات', 'money'), C('ded', 'الخصومات', 'money'), C('net', 'الصافي', 'money'), C('ap', 'اعتمده')], rows, total: totals(rows, ['eos', 'lv', 'ded', 'net']), note: '' }; }, { cost: 1 });
R('h-appraisals', 'الموارد البشرية', 'نتائج تقييم الأداء', F => { const rows = (S.appraisals || []).filter(a => a.status === 'final' && inB(a.branch, F)).map(a => { const e = emp(a.empId) || {}; return { n: e.name, job: e.job, b: branchName(e.branch), p: a.period, pct: aprPct(a), g: aprGrade(aprPct(a)), by: a.by, ack: a.ack || '' }; }).sort(by(r => r.pct, true)); return { cols: [C('n', 'الموظف'), C('job', 'الوظيفة'), C('b', 'الفرع'), C('p', 'الفترة'), C('pct', 'النتيجة', 'pct'), C('g', 'التقدير'), C('by', 'المقيّم'), C('ack', 'اطلاع الموظف')], rows, note: '' }; });
