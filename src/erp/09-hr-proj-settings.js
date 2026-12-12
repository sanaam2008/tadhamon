/* =====================================================================
   الموارد البشرية، المشاريع، حاسبة الأمتار، الإعدادات
   ===================================================================== */
const LEAVE_TYPES = ['سنوية', 'مرضية', 'اضطرارية', 'بدون راتب', 'زواج', 'وفاة', 'أمومة / أبوة'];
function leaveBalance(e) {
  if (!e) return 0;
  const days = Math.max(0, daysBetween(e.hireDate || today(), today()));
  const accrued = num(e.annualLeave || 21) * days / 365;
  const used = sum(S.leaves.filter(l => l.empId === e.id && l.type === 'سنوية' && l.status !== 'cancelled'), 'days');
  return Math.round((num(e.leaveOpening) + accrued - used) * 10) / 10;
}
route('employees', () => listPage({
  title: 'الموظفون', mod: 'hr', rows: S.employees,
  cols: [{ k: 'no', t: 'الرقم' }, { k: 'name', t: 'الاسم' }, { k: 'job', t: 'الوظيفة' }, { k: 'b', t: 'الفرع', v: e => branchName(e.branch) }, { k: 'salary', t: 'الأساسي', f: 'money' }, { k: 'g', t: 'الإجمالي', f: 'money', v: empGross }, { k: 'contractEnd', t: 'نهاية العقد' }, { k: 'lb', t: 'رصيد الإجازات', f: 'num', v: leaveBalance }, { k: 'a', t: 'الحالة', v: e => e.active === false ? 'منتهي' : 'على رأس العمل' }],
  onNew: () => empModal(), onRow: e => empModal(e)
}));
async function empModal(e) {
  const isNew = !e; e = e || { id: uid(), branch: defaultBranch(), hireDate: today(), contractEnd: addDays(today(), 365), annualLeave: 21, active: true };
  const r = await editModal(isNew ? 'موظف جديد' : e.name, [{ k: 'name', t: 'الاسم', req: 1 }, { k: 'job', t: 'الوظيفة' }, { k: 'branch', t: 'الفرع', type: 'select', opts: () => S.branches.map(b => [b.id, b.name]) }, { k: 'phone', t: 'الجوال' },
    { k: 'hireDate', t: 'تاريخ المباشرة', type: 'date' }, { k: 'contractEnd', t: 'نهاية العقد', type: 'date' }, { k: 'salary', t: 'الراتب الأساسي', type: 'number' }, { k: 'housing', t: 'بدل السكن', type: 'number' },
    { k: 'transport', t: 'بدل النقل', type: 'number' }, { k: 'otherAllow', t: 'بدلات أخرى', type: 'number' }, { k: 'annualLeave', t: 'الإجازة السنوية (يوم)', type: 'number' }, { k: 'leaveOpening', t: 'رصيد إجازات افتتاحي', type: 'number' }, { k: 'saudi', t: 'سعودي الجنسية (للتأمينات)', type: 'checkbox' }, { k: 'gosiNew', t: 'مشترك جديد بالتأمينات بعد 3-7-2024', type: 'checkbox' },
    ...(canPayData() ? [{ k: 'idNo', t: 'رقم الهوية/الإقامة' }, { k: 'gosiNo', t: 'رقم الاشتراك بالتأمينات' }, { k: 'bank', t: 'البنك' }, { k: 'iban', t: 'الآيبان (SA...)' }] : []), { k: 'active', t: 'على رأس العمل', type: 'checkbox' }],
    e, { wide: true, onSave: o => { if (isNew) { o.no = nextNo('E', 4); S.employees.push(o); } logAct(isNew ? 'إضافة موظف' : 'تعديل موظف', o.name); } });
  if (r) ROUTES.employees();
}
route('attendance', () => {
  guard('hr'); setTitle('الحضور');
  const d = CUR.q.get('d') || today(), b = CUR.q.get('b') || '';
  const es = S.employees.filter(e => e.active !== false && (!b || e.branch === b));
  const st = { present: 'حاضر', absent: 'غائب', late: 'متأخر', leave: 'إجازة' };
  view().innerHTML = `<div class="toolbar">${fld('التاريخ', `<input type="date" id="at-d" value="${d}">`)}${fld('الفرع', `<select id="at-b">${branchOptions(b, true)}</select>`)}<button class="btn primary" id="at-save">حفظ الحضور</button><button class="btn" id="at-all">الكل حاضر</button></div>
    <div class="card"><div class="tbl-wrap"><table class="tbl"><thead><tr><th>الموظف</th><th>الفرع</th><th>الحالة</th><th>دقائق التأخير</th></tr></thead><tbody>${es.map(e => { const a = S.attendance.find(x => x.empId === e.id && x.date === d) || {}; return `<tr data-id="${e.id}"><td>${esc(e.name)}</td><td>${esc(branchName(e.branch))}</td><td><select class="at-s">${opt('', '—', a.status)}${Object.entries(st).map(([k, v]) => opt(k, v, a.status)).join('')}</select></td><td><input class="at-m" type="number" value="${esc(a.lateMin || '')}"></td></tr>`; }).join('')}</tbody></table></div></div>`;
  const upd = () => go(`#/attendance?d=${$('#at-d').value}&b=${$('#at-b').value}`);
  $('#at-d').onchange = upd; $('#at-b').onchange = upd;
  $('#at-all').onclick = () => $$('.at-s').forEach(s => { if (!s.value) s.value = 'present'; });
  $('#at-save').onclick = () => {
    $$('tr[data-id]').forEach(tr => {
      const s = $('.at-s', tr).value; S.attendance = S.attendance.filter(x => !(x.empId === tr.dataset.id && x.date === d));
      if (s) S.attendance.push({ id: uid(), empId: tr.dataset.id, date: d, status: s, lateMin: num($('.at-m', tr).value) });
    });
    logAct('تسجيل الحضور', d); commit(); toast('تم حفظ الحضور');
  };
});
route('leaves', () => listPage({
  title: 'الإجازات', mod: 'hr', rows: S.leaves.slice().reverse(),
  cols: [{ k: 'no', t: 'الرقم' }, { k: 'e', t: 'الموظف', v: l => (emp(l.empId) || {}).name }, { k: 'type', t: 'النوع' }, { k: 'from', t: 'من' }, { k: 'to', t: 'إلى' }, { k: 'days', t: 'الأيام', f: 'num' }, { k: 'src', t: 'المصدر', v: l => l.requestNo || 'مباشر' }, { k: 'bal', t: 'الرصيد الحالي', f: 'num', v: l => leaveBalance(emp(l.empId)) }],
  onNew: async () => {
    const l = { id: uid(), type: 'سنوية', from: today(), to: today() };
    const r = await editModal('إجازة جديدة', [{ k: 'empId', t: 'الموظف', type: 'select', opts: () => S.employees.map(e => [e.id, e.name]) }, { k: 'type', t: 'النوع', type: 'select', opts: LEAVE_TYPES }, { k: 'from', t: 'من', type: 'date' }, { k: 'to', t: 'إلى', type: 'date' }, { k: 'notes', t: 'ملاحظات', type: 'textarea' }], l,
      { onSave: o => addLeave(o) });
    if (r) ROUTES.leaves();
  }
}));
function addLeave(o) {
  o.days = daysBetween(o.from, o.to) + 1; if (o.days <= 0) throw new Error('تاريخ النهاية قبل البداية');
  o.no = o.no || nextNo('LV', 4); o.status = 'approved'; S.leaves.push(o);
  for (let i = 0; i < o.days; i++) { const dt = addDays(o.from, i); S.attendance = S.attendance.filter(x => !(x.empId === o.empId && x.date === dt)); S.attendance.push({ id: uid(), empId: o.empId, date: dt, status: 'leave' }); }
  logAct('تسجيل إجازة', (emp(o.empId) || {}).name + ' — ' + o.days + ' يوم');
}
route('loans', () => listPage({
  title: 'السلف والراتب المقدم', mod: 'hr', rows: S.loans.slice().reverse(),
  cols: [{ k: 'no', t: 'الرقم' }, { k: 'e', t: 'الموظف', v: l => (emp(l.empId) || {}).name }, { k: 'kind', t: 'النوع' }, { k: 'amount', t: 'المبلغ', f: 'money' }, { k: 'installments', t: 'الأقساط', f: 'num' }, { k: 'monthly', t: 'القسط', f: 'money' }, { k: 'paidCount', t: 'المسدد', f: 'num' }, { k: 'rem', t: 'المتبقي', f: 'money', v: l => r2(num(l.amount) - num(l.paidCount) * num(l.monthly)) }, { k: 'startMonth', t: 'يبدأ من' }],
  onNew: async () => {
    const l = { id: uid(), kind: 'سلفة', installments: 1, startMonth: monthOf(addDays(today(), 30)), method: 'cash', date: today() };
    const r = await editModal('سلفة جديدة', [{ k: 'empId', t: 'الموظف', type: 'select', opts: () => S.employees.map(e => [e.id, e.name]) }, { k: 'kind', t: 'النوع', type: 'select', opts: ['سلفة', 'راتب مقدم'] }, { k: 'amount', t: 'المبلغ', type: 'number', req: 1 }, { k: 'installments', t: 'عدد الأقساط', type: 'number' }, { k: 'startMonth', t: 'يبدأ الخصم من شهر', type: 'month' }, { k: 'method', t: 'الصرف', type: 'select', opts: [['cash', 'نقدي'], ['transfer', 'تحويل بنكي']] }], l,
      { onSave: o => addLoan(o) });
    if (r) ROUTES.loans();
  }
}));
function addLoan(o) { o.installments = Math.max(1, Math.round(num(o.installments))); o.monthly = r2(num(o.amount) / o.installments); o.paidCount = 0; o.no = o.no || nextNo('LN', 4); S.loans.push(o); postLoan(o); logAct('صرف ' + o.kind, (emp(o.empId) || {}).name + ' ' + money(o.amount)); }
route('overtime', () => listPage({
  title: 'العمل الإضافي', mod: 'hr', rows: S.overtime.slice().reverse(),
  cols: [{ k: 'e', t: 'الموظف', v: o => (emp(o.empId) || {}).name }, { k: 'month', t: 'الشهر' }, { k: 'hours', t: 'الساعات', f: 'num' }, { k: 'amount', t: 'المبلغ', f: 'money' }, { k: 'src', t: 'المصدر', v: o => o.requestNo || 'مباشر' }, { k: 'p', t: 'في المسير', v: o => o.payrunId ? '✔' : '' }],
  onNew: async () => { const o = { id: uid(), month: monthOf(today()), hours: 0 }; const r = await editModal('عمل إضافي', [{ k: 'empId', t: 'الموظف', type: 'select', opts: () => S.employees.map(e => [e.id, e.name]) }, { k: 'month', t: 'الشهر', type: 'month' }, { k: 'hours', t: 'الساعات', type: 'number' }], o, { onSave: x => addOvertime(x) }); if (r) ROUTES.overtime(); }
}));
function addOvertime(o) { const e = emp(o.empId); o.amount = o.amount || r2(num(o.hours) * (num(e && e.salary) / 30 / 8) * 1.5); S.overtime.push(o); logAct('عمل إضافي', (e || {}).name + ' ' + o.hours + ' ساعة'); }
route('payroll', () => {
  guard('hr'); setTitle('مسير الرواتب');
  const m = CUR.q.get('m') || monthOf(today()), b = CUR.q.get('b') || '';
  const prev = payrollPreview(m, b);
  const cols = [{ k: 'name', t: 'الموظف' }, { k: 'bb', t: 'الفرع', v: l => branchName(l.branch) }, { k: 'basic', t: 'الأساسي', f: 'money' }, { k: 'allow', t: 'البدلات', f: 'money' }, { k: 'ot', t: 'إضافي', f: 'money' }, { k: 'comm', t: 'العمولات', f: 'money' }, { k: 'absent', t: 'أيام الغياب', f: 'num' }, { k: 'gosiEmp', t: 'تأمينات (موظف)', f: 'money' }, { k: 'gosiEr', t: 'تأمينات (منشأة)', f: 'money' }, { k: 'absenceDed', t: 'خصم الغياب', f: 'money' }, { k: 'loanDed', t: 'قسط السلفة', f: 'money' }, { k: 'net', t: 'الصافي', f: 'money' }];
  const tot = { basic: sum(prev, 'basic'), allow: sum(prev, 'allow'), ot: sum(prev, 'ot'), comm: sum(prev, 'comm'), gosiEmp: sum(prev, 'gosiEmp'), gosiEr: sum(prev, 'gosiEr'), absenceDed: sum(prev, 'absenceDed'), loanDed: sum(prev, 'loanDed'), net: sum(prev, 'net') };
  view().innerHTML = `<div class="toolbar">${fld('الشهر', `<input type="month" id="pr-m" value="${m}">`)}${fld('الفرع', `<select id="pr-b">${branchOptions(b, true)}</select>`)}<button class="btn primary" id="pr-run">ترحيل المسير وقيده</button><button class="btn" id="pr-out">طباعة المسير</button><a class="btn" href="#/gosi">التأمينات وملف البنك</a></div>
    <p class="muted small">يخصم الغياب (الإجمالي ÷ 30 × أيام الغياب) وأقساط السلف وحصة الموظف في التأمينات الاجتماعية تلقائياً، ويضيف العمل الإضافي المعتمد والعمولات المحوّلة للمسيّر. القيد: مدين الرواتب والإضافي / دائن الرواتب المستحقة وسلف الموظفين.</p>
    <div class="card">${table(cols, prev, { total: tot })}</div>
    <div class="card"><h3>المسيرات المرحّلة</h3>${table([{ k: 'no', t: 'الرقم' }, { k: 'month', t: 'الشهر', v: p => monthName(p.month) }, { k: 'b', t: 'الفرع', v: p => p.branch ? branchName(p.branch) : 'الكل' }, { k: 'n', t: 'الصافي', f: 'money', v: p => sum(p.lines, 'net') }, { k: 's', t: 'الحالة', f: 'html', v: p => statusBadge(p.status) }], S.payruns.slice().reverse(), { onRow: 1 })}</div>`;
  const upd = () => go(`#/payroll?m=${$('#pr-m').value}&b=${$('#pr-b').value}`);
  $('#pr-m').onchange = upd; $('#pr-b').onchange = upd;
  $('#pr-run').onclick = async () => { if (!(await confirmBox('ترحيل مسير ' + monthName(m) + ' بصافي ' + money(tot.net) + '؟'))) return; try { runPayroll(m, b); commit(); toast('تم ترحيل المسير'); ROUTES.payroll(); } catch (e) { toast(e.message, 'err'); } };
  $('#pr-out').onclick = () => showOutput('مسير رواتب ' + monthName(m), paper('مسير رواتب ' + monthName(m), table(cols, prev, { total: tot }), { sigs: [{ role: 'الموارد البشرية' }, { role: 'الحسابات' }, { role: 'المدير العام', stamp: true }] }));
  bindRows($$('.card', view())[1], S.payruns.slice().reverse(), async p => { if (p.status === 'posted' && await confirmBox('إلغاء المسير ' + p.no + ' وعكس قيده؟')) { cancelPayroll(p); commit(); ROUTES.payroll(); } });
});

/* ---------- المشاريع ---------- */
const PROJ_ST = ['جديد', 'جاري', 'متوقف', 'منجز', 'ملغي'];
function projectFin(p) {
  const invs = docsOf('inv', d => live(d) && d.projectId === p.id);
  const invoiced = r2(sum(invs, d => docTotals(d).total));
  let cost = 0;
  for (const j of S.journals) if (j.projectId === p.id) for (const l of j.lines) if (/^[56]/.test(l.acc)) cost += l.dr - l.cr;
  cost = r2(cost);
  const net = r2(sum(invs, d => docTotals(d).net) - sum(docsOf('sret', d => live(d) && d.projectId === p.id), d => docTotals(d).net));
  return { invoiced, cost, profit: r2(net - cost), remaining: r2(num(p.contractValue) - invoiced) };
}
route('projects', () => listPage({
  title: 'المشاريع', mod: 'projects', rows: S.projects,
  cols: [{ k: 'no', t: 'الرقم' }, { k: 'name', t: 'المشروع' }, { k: 'c', t: 'العميل', v: p => (cust(p.customerId) || {}).name }, { k: 'contractValue', t: 'قيمة العقد', f: 'money' }, { k: 'inv', t: 'المفوتر', f: 'money', v: p => projectFin(p).invoiced }, ...(canCost() ? [{ k: 'cost', t: 'التكلفة', f: 'money', v: p => projectFin(p).cost }, { k: 'pr', t: 'الربح', f: 'money', v: p => projectFin(p).profit }] : []), { k: 'end', t: 'التسليم' }, { k: 'status', t: 'الحالة' }, { k: 't', t: 'المهام', v: p => (p.tasks || []).filter(t => t.status === 'منجزة').length + '/' + (p.tasks || []).length }],
  onNew: () => projectModal(), onRow: p => projectModal(p)
}));
async function projectModal(p) {
  const isNew = !p; p = p || { id: uid(), status: 'جديد', start: today(), end: addDays(today(), 30), branch: defaultBranch(), tasks: [] };
  const taskRows = () => (p.tasks || []).map((t, i) => `<tr data-i="${i}"><td><input class="t-title" value="${esc(t.title)}"></td><td><select class="t-owner">${userOptions(t.owner)}</select></td><td><input class="t-due" type="date" value="${esc(t.due)}"></td><td><select class="t-st">${['جديدة', 'جارية', 'منجزة'].map(s => opt(s, s, t.status)).join('')}</select></td><td>${t.status !== 'منجزة' && t.due < today() ? badge('متأخرة', 'bad') : ''}</td></tr>`).join('');
  const fin = !isNew ? projectFin(p) : null;
  const r = await modal(isNew ? 'مشروع جديد' : p.name, `${fin ? kpis([{ t: 'قيمة العقد', v: money(p.contractValue) }, { t: 'المفوتر', v: money(fin.invoiced) }, ...(canCost() ? [{ t: 'التكلفة', v: money(fin.cost) }, { t: 'الربح', v: money(fin.profit) }] : [])]) : ''}
    <div class="form-grid">${fld('اسم المشروع', `<input name="name" value="${esc(p.name || '')}">`)}${fld('العميل', `<select name="customerId">${opt('', '—', p.customerId)}${custOptions(p.customerId)}</select>`)}${fld('النوع', `<select name="kind">${['فندق', 'مسجد', 'مكاتب', 'سكني', 'أخرى'].map(k => opt(k, k, p.kind)).join('')}</select>`)}
    ${fld('قيمة العقد', `<input type="number" name="contractValue" value="${esc(p.contractValue || '')}">`)}${fld('البداية', `<input type="date" name="start" value="${esc(p.start)}">`)}${fld('التسليم', `<input type="date" name="end" value="${esc(p.end)}">`)}
    ${fld('الحالة', `<select name="status">${PROJ_ST.map(s => opt(s, s, p.status)).join('')}</select>`)}${fld('الفرع', `<select name="branch">${branchOptions(p.branch)}</select>`)}</div>
    <h4>المهام</h4><div class="tbl-wrap"><table class="tbl" id="ptasks"><thead><tr><th>المهمة</th><th>المسؤول</th><th>الاستحقاق</th><th>الحالة</th><th></th></tr></thead><tbody>${taskRows()}</tbody></table></div><button type="button" class="btn sm" id="pt-add">+ مهمة</button>`, {
    wide: true, onOpen: ov => { $('#pt-add', ov).onclick = () => { p.tasks.push({ title: '', owner: SESSION.userId, due: addDays(today(), 7), status: 'جديدة' }); $('#ptasks tbody', ov).innerHTML = taskRows(); }; },
    actions: [{ label: 'حفظ', cls: 'primary', onClick: ov => { const f = readForm(ov); if (!f.name) throw new Error('الاسم مطلوب'); Object.assign(p, { name: f.name, customerId: f.customerId, kind: f.kind, contractValue: num(f.contractValue), start: f.start, end: f.end, status: f.status, branch: f.branch }); p.tasks = $$('#ptasks tbody tr', ov).map(tr => ({ title: $('.t-title', tr).value, owner: $('.t-owner', tr).value, due: $('.t-due', tr).value, status: $('.t-st', tr).value })).filter(t => t.title); if (isNew) { p.no = nextNo('PJ', 3); S.projects.push(p); } logAct(isNew ? 'إضافة مشروع' : 'تحديث مشروع', p.name); commit(); return p; } },
      ...(!isNew ? [{ label: '📐 الكميات والمستخلصات', onClick: () => { go('#/projx/' + p.id); return null; } }, { label: 'عرض سعر للمشروع', onClick: () => go(`#/doc/quote/new?customer=${p.customerId}&project=${p.id}`) }] : []), { label: 'إغلاق', value: null }]
  });
  if (r) ROUTES.projects();
}

/* ---------- الإعدادات ---------- */
route('settings', () => {
  guard('settings'); setTitle('الإعدادات');
  const tab = CUR.q.get('tab') || 'company';
  const tabs = [['company', 'بيانات الشركة'], ['branches', 'الفروع'], ['rules', 'القواعد'], ['links', 'دليل الحسابات والربط'], ['itemcode', 'ترميز الأصناف'], ['users', 'المستخدمون'], ['cloud', '☁ السحابة'], ['excel', 'استيراد من Excel'], ['backup', 'النسخ الاحتياطي'], ['import', 'استيراد النظام السابق'], ['demo', 'البيانات التجريبية'], ['log', 'سجل النشاط'], ['security', '🛡 الأحداث الأمنية']];
  view().innerHTML = `<div class="tabs">${tabs.map(([k, t]) => `<a class="tab ${k === tab ? 'on' : ''}" href="#/settings?tab=${k}">${t}</a>`).join('')}</div><div id="set-b" class="card"></div>`;
  const B = $('#set-b'), st = S.settings;
  if (tab === 'links') return linksTab(B);
  if (tab === 'itemcode') return itemCodeTab(B);
  if (tab === 'company') {
    B.innerHTML = `<div class="form-grid">${fld('الاسم الرسمي', `<input name="company" value="${esc(st.company)}">`)}${fld('سطر الفرع', `<input name="branchLine" value="${esc(st.branchLine)}">`)}${fld('الجوالات (مفصولة بفاصلة)', `<input name="phones" value="${esc(st.phones.join(', '))}">`)}${fld('البريد', `<input name="email" value="${esc(st.email)}">`)}${fld('الحسابات', `<input name="social" value="${esc(st.social)}">`)}${fld('الرقم الموحد (توظيف واعتراض فقط)', `<input name="unified" value="${esc(st.unified)}">`)}${fld('النشاط (سطر 2 بالترويسة)', `<input name="tagline" value="${esc(st.tagline || '')}">`, 'wide')}${fld('قسم المشاريع (سطر 3 بالترويسة)', `<input name="tagline2" value="${esc(st.tagline2 || '')}">`, 'wide')}${fld('اسم الشركة بالإنجليزي', `<input name="companyEn" dir="ltr" value="${esc(st.companyEn || '')}">`, 'wide')}${fld('النشاط بالإنجليزي', `<input name="taglineEn" dir="ltr" value="${esc(st.taglineEn || '')}">`, 'wide')}${fld('قسم المشاريع بالإنجليزي', `<input name="tagline2En" dir="ltr" value="${esc(st.tagline2En || '')}">`, 'wide')}${fld('الرقم الضريبي', `<input name="vatNo" value="${esc(st.vatNo)}">`)}${fld('السجل التجاري', `<input name="crNo" value="${esc(st.crNo)}">`)}${fld('العنوان', `<input name="address" value="${esc(st.address)}">`)}${fld('رابط موقع العملاء (لرموز QR)', `<input name="siteUrl" dir="ltr" placeholder="https://..." value="${esc(st.siteUrl || '')}">`)}${fld('رابط سياسة البيع والاسترجاع (رمز QR على الملصقات)', `<input name="policyUrl" dir="ltr" placeholder="${esc(POLICY_URL0)}" value="${esc(st.policyUrl || '')}">`)}<h4 class="wide" style="grid-column:1/-1;margin:10px 0 0">🏦 الحساب البنكي (يظهر في عروض الأسعار)</h4>${fld('اسم البنك', `<input name="bankName" value="${esc(st.bankName || '')}">`)}${fld('اسم صاحب الحساب', `<input name="bankHolder" value="${esc(st.bankHolder || '')}" placeholder="${esc(st.company)}">`)}${fld('رقم الحساب', `<input name="bankAcc" dir="ltr" value="${esc(st.bankAcc || '')}">`)}${fld('الآيبان IBAN', `<input name="bankIban" dir="ltr" value="${esc(st.bankIban || '')}" placeholder="SA…">`)}</div><button class="btn primary" id="s-save">حفظ</button>`;
    $('#s-save').onclick = () => { const f = readForm(B); Object.assign(st, f, { phones: f.phones.split(/[,،]/).map(x => x.trim()).filter(Boolean) }); logAct('تعديل بيانات الشركة'); commit(); toast('تم الحفظ'); };
  }
  if (tab === 'rules') {
    B.innerHTML = `<div class="form-grid">${fld('نسبة الضريبة %', `<input name="vat" type="number" value="${st.vat}">`)}${fld('حد الخصم الافتراضي % (التفصيل لكل دور في «الأسعار والعروض ← الإعدادات»)', `<input name="maxDiscount" type="number" value="${st.maxDiscount}">`)}${fld('حد اعتماد أمر الشراء (ر.س)', `<input name="poApproval" type="number" value="${st.poApproval}">`)}${fld('أقل قص (م)', `<input name="minCut" type="number" step="0.1" value="${st.minCut}">`)}${fld('أيام الركود', `<input name="staleDays" type="number" value="${st.staleDays}">`)}${fld('مدة الآجل الافتراضية (يوم)', `<input name="creditDays" type="number" value="${st.creditDays}">`)}</div><button class="btn primary" id="s-save">حفظ</button>`;
    $('#s-save').onclick = () => { const f = readForm(B); for (const k in f) st[k] = num(f[k]); logAct('تعديل القواعد', JSON.stringify(f)); commit(); toast('تم الحفظ'); };
  }
  if (tab === 'branches') {
    B.innerHTML = table([{ k: 'code', t: 'الرمز' }, { k: 'name', t: 'الفرع' }, { k: 'cashAcc', t: 'حساب الصندوق' }, { k: 'city', t: 'المدينة' }], S.branches, { onRow: 1 }) + '<button class="btn primary" id="b-new">+ فرع</button>';
    const ed = async b => { const isNew = !b; b = b || { id: uid() }; const r = await editModal(isNew ? 'فرع جديد' : b.name, [{ k: 'code', t: 'الرمز' }, { k: 'name', t: 'الاسم', req: 1 }, { k: 'city', t: 'المدينة' }], b, { onSave: o => { if (isNew) { S.branches.push(o); ensureBranchCash(o, S.branches.length - 1); } else { const a = acc(o.cashAcc); if (a) a.name = 'صندوق ' + o.name; } logAct(isNew ? 'إضافة فرع' : 'تعديل فرع', o.name); } }); if (r) ROUTES.settings(); };
    bindRows(B, S.branches, ed); $('#b-new').onclick = () => ed();
  }
  if (tab === 'users') {
    B.innerHTML = table([{ k: 'name', t: 'الاسم' }, { k: 'r', t: 'الدور', v: u => ROLES[u.role] }, { k: 'b', t: 'الفروع', v: u => (u.branches || []).length ? u.branches.map(branchName).join('، ') : 'الكل' }, { k: 'ar', t: 'أدوار الاعتماد', v: u => (u.approvalRoles || []).map(a => APPROVAL_ROLES[a.role] + (a.branches.length ? ' (' + a.branches.map(branchName).join('، ') + ')' : '')).join(' | ') }, { k: 'sig', t: 'التوقيع', v: u => u.signature ? '✔' : '—' }, ...(Cloud.on ? [{ k: 'cl', t: 'دخول السحابة', v: u => { const m = Cloud.members.find(x => x.app_user_id === u.id); return m ? m.username + (m.active ? '' : ' (موقوف)') : '— بدون حساب'; } }] : []), { k: 'a', t: 'نشط', v: u => u.active === false ? '✖' : '✔' }], S.users, { onRow: 1 }) + '<button class="btn primary" id="u-new">+ مستخدم</button>';
    bindRows(B, S.users, u => userModal(u)); $('#u-new').onclick = () => userModal();
    if (Cloud.on && !Cloud._membersLoaded) { Cloud._membersLoaded = true; Cloud.loadMembers().then(() => { if (CUR.name === 'settings') ROUTES.settings(); Cloud._membersLoaded = false; }); }
  }
  if (tab === 'excel') excelTab(B);
  if (tab === 'cloud') cloudTab(B);
  if (tab === 'backup') {
    B.innerHTML = `<p>آخر نسخة: <b>${esc(st.lastBackup ? st.lastBackup.replace('T', ' ').slice(0, 16) : 'لا يوجد')}</b></p><p class="muted small">النسخة ملف JSON فيه كل البيانات. احفظها خارج الجهاز (درايف/إيميل). يذكّرك النظام يومياً.</p>
      <button class="btn primary" id="bk-dl">تنزيل نسخة احتياطية</button> <button class="btn" id="bk-enc">🔒 نسخة مشفّرة بكلمة مرور</button> <label class="btn">استرجاع من نسخة<input type="file" id="bk-up" accept=".json" hidden></label>
      ${Cloud.on && isAdminRole() ? '<hr><p class="small">☁ السحابة تأخذ لقطة يومية تلقائية (02:47 فجراً) وتحتفظ بآخر 7 أيام داخل قاعدة البيانات.</p><button class="btn" id="bk-snap">أخذ لقطة سحابية الآن</button> <span id="bk-snap-r" class="small"></span>' : ''}
      <p class="muted small">النسخة المشفّرة: AES-256-GCM بمفتاح مشتق من كلمة المرور (PBKDF2 ‏250 ألف دورة). بدون كلمة المرور ما تنفتح — احفظها بمكان آمن.</p>`;
    $('#bk-dl').onclick = () => { st.lastBackup = new Date().toISOString(); logAct('نسخة احتياطية'); commit(); downloadFile('tadhamon-backup-' + today() + '.json', JSON.stringify(S)); };
    $('#bk-enc').onclick = async () => {
      const pw = await promptBox('نسخة احتياطية مشفّرة', 'كلمة المرور (8 أحرف على الأقل)', '', 'password'); if (!pw) return;
      if (pw.length < 8) return toast('كلمة المرور قصيرة — 8 أحرف على الأقل', 'err');
      const pw2 = await promptBox('تأكيد كلمة المرور', 'أعد كتابة كلمة المرور', '', 'password'); if (pw2 !== pw) return toast('كلمتا المرور غير متطابقتين', 'err');
      const enc = await backupEncrypt(JSON.stringify(S), pw);
      st.lastBackup = new Date().toISOString(); logAct('نسخة احتياطية', 'مشفّرة'); commit();
      downloadFile('tadhamon-backup-' + today() + '.enc.json', JSON.stringify(enc));
    };
    if ($('#bk-snap')) $('#bk-snap').onclick = async () => { try { const r = await Cloud.rpc('admin_snapshot', { p_keep: 7 }); logAct('لقطة سحابية', r.rows + ' سجل'); $('#bk-snap-r').textContent = '✔ ' + r.rows + ' سجل — بصمة ' + String(r.checksum).slice(0, 12); } catch (e) { toast(e.message, 'err'); } };
    $('#bk-up').onchange = async e => { const f = e.target.files[0]; if (!f) return; if (Cloud.on) return toast('في الوضع السحابي الاسترجاع من نسخ Supabase (Database ← Backups) حتى لا يُكتب فوق بيانات الفروع', 'err'); try { let data = JSON.parse(await f.text()); if (data && data.tadhamonEnc) { const pw = await promptBox('استرجاع نسخة مشفّرة', 'كلمة مرور النسخة', '', 'password'); if (!pw) return; data = JSON.parse(await backupDecrypt(data, pw)); } if (!data.settings || !Array.isArray(data.journals)) throw new Error('ملف غير صالح'); if (!(await confirmBox('الاسترجاع يستبدل كل البيانات الحالية. متأكد؟'))) return; S = Object.assign(emptyState(), data); logAct('استرجاع نسخة احتياطية', f.name); await Store.save(S); location.reload(); } catch (err) { toast(err.message, 'err'); } };
  }
  if (tab === 'import') {
    B.innerHTML = `<p>استيراد بيانات نظام النماذج السابق: ملف JSON نوعه <code>tadhamon-forms-import</code> (فروع، موظفين، طلبات).</p><ul class="small muted"><li>الطلبات تدخل بحالة "مؤرشف" وما تظهر في الموافقات.</li><li>يمنع التكرار بالرقم والنوع، والترقيم يكمل بعد آخر رقم مستورد.</li><li>كلمات المرور لا تُستورد — كل مستخدم يحط رقم سري جديد.</li></ul><label class="btn primary">اختر الملف<input type="file" id="im-f" accept=".json" hidden></label><div id="im-r"></div>`;
    $('#im-f').onchange = async e => { const f = e.target.files[0]; if (!f) return; try { const r = importLegacy(JSON.parse(await f.text())); commit(); $('#im-r').innerHTML = kpis([{ t: 'فروع', v: r.branches }, { t: 'موظفين', v: r.employees }, { t: 'طلبات', v: r.requests }, { t: 'مكرر تم تجاهله', v: r.dup }]); } catch (err) { toast(err.message, 'err'); } };
  }
  if (tab === 'demo' && Cloud.on) { B.innerHTML = '<p>البيانات التجريبية ومسح البيانات غير متاحة في الوضع السحابي حتى لا تتأثر بيانات الفروع. للتجربة افتح النظام على جهاز غير مربوط بالسحابة.</p>'; return; }
  if (tab === 'demo') {
    B.innerHTML = `<p>${S.demo ? 'البيانات الحالية <b>تجريبية</b>.' : 'البيانات الحالية فعلية.'}</p>
      <button class="btn" id="dm-load">تحميل بيانات تجريبية</button> <button class="btn danger" id="dm-real">بدء الاستخدام الفعلي (مسح كل البيانات)</button>
      <p class="muted small">"بدء الاستخدام الفعلي" يمسح كل المستندات والأصناف والمستخدمين ويبقي بيانات الشركة والقواعد ودليل الحسابات والفروع، ثم يطلب إنشاء حساب المالك برقم سري جديد.</p>`;
    $('#dm-load').onclick = async () => { if (!(await confirmBox('تحميل البيانات التجريبية يستبدل البيانات الحالية. متابعة؟'))) return; await loadDemo(); location.hash = '#/home'; location.reload(); };
    $('#dm-real').onclick = async () => {
      if (!(await confirmBox('سيتم مسح كل البيانات نهائياً (خذ نسخة احتياطية أولاً). متأكد؟', 'نعم امسح'))) return;
      const u = await managerPin('تأكيد المسح الكامل', x => x.role === 'owner'); if (!u) return;
      const keep = { settings: S.settings };
      S = emptyState(); S.settings = Object.assign(S.settings, keep.settings, { lastBackup: null }); seedBase(); await Store.save(S);
      SESSION.userId = null; sessionStorage.removeItem('t-user'); location.hash = '#/home'; location.reload();
    };
  }
  if (tab === 'security') { B.innerHTML = canX('view_log') ? securityEventsHtml() : '<p class="muted">ما عندك صلاحية مشاهدة الأحداث الأمنية.</p>'; return; }
  if (tab === 'log') {
    const rows = S.log.slice().reverse().slice(0, 1000);
    B.innerHTML = table([{ k: 'at', t: 'الوقت', v: l => l.at.replace('T', ' ').slice(0, 19) }, { k: 'user', t: 'المستخدم' }, { k: 'action', t: 'العملية' }, { k: 'detail', t: 'التفاصيل' }], rows);
  }
});
async function userModal(u) {
  const isNew = !u; u = u || { id: uid(), role: 'seller', branches: [], approvalRoles: [], allowedForms: [], active: true };
  const ar = code => (u.approvalRoles || []).find(a => a.role === code);
  const r = await modal(isNew ? 'مستخدم جديد' : u.name, `<div class="form-grid">${fld('الاسم', `<input name="name" value="${esc(u.name || '')}">`)}${fld('اسم الدخول', `<input name="username" value="${esc(u.username || '')}">`)}
    ${fld('الدور', `<select name="role">${Object.entries(ROLES).map(([k, v]) => opt(k, v, u.role)).join('')}</select>`)}${fld('الفرع الافتراضي', `<select name="branch">${opt('', '—', u.branch)}${S.branches.map(b => opt(b.id, b.name, u.branch)).join('')}</select>`)}
    ${fld('الفروع المسموحة (فاضي = الكل)', `<select name="branches" multiple size="4">${S.branches.map(b => `<option value="${b.id}" ${(u.branches || []).includes(b.id) ? 'selected' : ''}>${esc(b.name)}</option>`).join('')}</select>`)}
    ${fld('يشوف التكلفة والأرباح', `<input type="checkbox" name="canCost" ${u.canCost ? 'checked' : ''}>`, 'chk')}${fld('نشط', `<input type="checkbox" name="active" ${u.active !== false ? 'checked' : ''}>`, 'chk')}
    ${fld(isNew ? 'الرقم السري للتوقيع (4 أرقام أو أكثر)' : 'رقم سري جديد للتوقيع (اتركه فاضي للإبقاء)', '<input name="pin" type="password" inputmode="numeric" autocomplete="new-password">')}
    ${Cloud.on ? fld(Cloud.members.some(m => m.app_user_id === u.id) ? 'كلمة مرور دخول جديدة (اتركها فاضية للإبقاء)' : 'كلمة مرور دخول السحابة (8 أحرف أو أكثر)', '<input name="cpw" type="password" dir="ltr" autocomplete="new-password">') : ''}</div>
    <h4>أدوار الاعتماد في النماذج (بدون فروع = كل الفروع)</h4><div class="tbl-wrap"><table class="tbl"><tbody>${Object.entries(APPROVAL_ROLES).map(([k, v]) => `<tr><td><label><input type="checkbox" class="ar-c" data-r="${k}" ${ar(k) ? 'checked' : ''}> ${esc(v)}</label></td><td><select class="ar-b" data-r="${k}" multiple size="2">${S.branches.map(b => `<option value="${b.id}" ${ar(k) && ar(k).branches.includes(b.id) ? 'selected' : ''}>${esc(b.name)}</option>`).join('')}</select></td></tr>`).join('')}</tbody></table></div>
    <h4>الوحدات المسموحة <small class="muted">(المعلّم حسب الدور — غيّرها لتخصيص هذا المستخدم)</small></h4><div class="xp-grid">${Object.entries(MODULES).map(([k, t]) => `<label><input type="checkbox" class="um" data-k="${k}" ${userMods(u).includes(k) ? 'checked' : ''}> ${esc(t)}</label>`).join('')}</div>
    <h4>صلاحيات الإجراءات <small class="muted">(المعلّم حسب الدور، وتقدر تخصصها)</small></h4><div class="xp-grid">${Object.entries(XPERMS).map(([k, [t, rs]]) => `<label><input type="checkbox" class="xp" data-k="${k}" ${(u.xperms && u.xperms[k] !== undefined ? u.xperms[k] : xRoles(k).includes(u.role)) ? 'checked' : ''}> ${esc(t)}</label>`).join('')}</div>
    ${fld('النماذج المسموح له يرفعها (فاضي = الكل)', `<select name="allowedForms" multiple size="6">${FORMS.map(f => `<option value="${f.key}" ${(u.allowedForms || []).includes(f.key) ? 'selected' : ''}>${esc(f.cat + ' — ' + f.name)}</option>`).join('')}</select>`, 'wide')}
    <h4>التوقيع (ارسمه بالإصبع)</h4>${u.signature ? `<img src="${esc(u.signature)}" class="sig-prev" alt="التوقيع الحالي">` : ''}<div id="u-sig"></div>`, {
    wide: true, onOpen: ov => { ov._pad = sigPad($('#u-sig', ov)); },
    actions: [{
      label: 'حفظ', cls: 'primary', onClick: async ov => {
        const f = readForm(ov); if (!f.name.trim()) throw new Error('الاسم مطلوب');
        if (isNew && !pinOk(f.pin)) throw new Error(pinRule());
        if (f.pin && !pinOk(f.pin)) throw new Error(pinRule());
        if (u.role === 'owner' && f.role !== 'owner' && S.users.filter(x => x.role === 'owner').length < 2) throw new Error('لازم يبقى مالك واحد على الأقل');
        Object.assign(u, { name: f.name.trim(), username: f.username, role: f.role, branch: f.branch, canCost: f.canCost, active: f.active });
        u.branches = Array.from($('[name=branches]', ov).selectedOptions).map(o => o.value);
        { const xp = {}; $$('.xp', ov).forEach(c => { const def = xRoles(c.dataset.k).includes(f.role); if (c.checked !== def) xp[c.dataset.k] = c.checked; }); u.xperms = xp; }
        { const ms = $$('.um', ov).filter(c => c.checked).map(c => c.dataset.k), def = roleMods(f.role); if (f.role === 'owner' || (ms.length === def.length && ms.every(m => def.includes(m)))) u.mods = undefined; else { if (!ms.includes('home')) ms.unshift('home'); u.mods = ms; } }
        u.allowedForms = Array.from($('[name=allowedForms]', ov).selectedOptions).map(o => o.value);
        u.approvalRoles = $$('.ar-c', ov).filter(c => c.checked).map(c => ({ role: c.dataset.r, branches: Array.from($(`.ar-b[data-r="${c.dataset.r}"]`, ov).selectedOptions).map(o => o.value) }));
        if (f.pin) await setPin(u, f.pin);
        const sg = ov._pad.data(); if (sg) u.signature = sg;
        if (isNew) S.users.push(u);
        logAct(isNew ? 'إضافة مستخدم' : 'تعديل مستخدم', u.name + ' — ' + ROLES[u.role]); commit();
        if (Cloud.on) {
          await Cloud.flush();
          const m = Cloud.members.find(x => x.app_user_id === u.id);
          if (!m && f.cpw) { if (!/^[A-Za-z0-9._-]{3,30}$/.test(f.username || '')) throw new Error('اسم الدخول بالإنجليزي (حروف وأرقام) من 3 إلى 30'); await Cloud.rpc('admin_create_login', { p_username: f.username, p_password: f.cpw, p_app_user_id: u.id }); toast('تم إنشاء حساب الدخول: ' + f.username); }
          else if (m && f.cpw) { await Cloud.rpc('admin_set_password', { p_app_user_id: u.id, p_password: f.cpw }); toast('تم تغيير كلمة المرور'); }
          if (m && m.active !== (f.active !== false)) await Cloud.rpc('admin_set_active', { p_app_user_id: u.id, p_active: f.active !== false });
          await Cloud.loadMembers();
        }
        return u;
      }
    }, { label: 'إلغاء', value: null }]
  });
  if (r) ROUTES.settings();
}
