/* =====================================================================
   التأمينات الاجتماعية (GOSI) وملف رواتب البنك (حماية الأجور WPS)
   - الأجر الخاضع = الأساسي + السكن، بحد أعلى (45,000 افتراضياً)
   - السعودي (قديم): موظف 9.75% (معاشات 9 + ساند 0.75) · منشأة 11.75% (9 + 0.75 + أخطار 2)
   - السعودي المشترك الجديد بعد 3-7-2024: نسبة المعاشات تزيد 0.5% كل يوليو من 2025 حتى 11%
   - غير السعودي: منشأة 2% (أخطار مهنية) فقط
   النسب قابلة للتعديل من الإعدادات — راجعها مع التأمينات عند أي تحديث للنظام
   ===================================================================== */
const GOSI_DEF = { on: true, cap: 45000, minBase: 0, pension: 9, saned: 0.75, hazard: 2, newStep: 0.5, newMax: 11 };
const gosiCfg = () => Object.assign({}, GOSI_DEF, (S.settings || {}).gosi || {});
/** نسبة المعاشات للمشترك الجديد في شهر معيّن (تزيد كل 3 يوليو من 2025) */
function gosiPensionRate(e, month) {
  const c = gosiCfg(); if (!e.gosiNew) return num(c.pension);
  const [y, m] = String(month || monthOf(today())).split('-').map(Number);
  const steps = Math.max(0, (y - 2025) + (m >= 7 ? 1 : 0));
  return Math.min(num(c.newMax), r2(num(c.pension) + steps * num(c.newStep)));
}
/** اشتراكات شهر لموظف: { base, emp, er } */
function gosiCalc(e, month) {
  const c = gosiCfg(); if (!c.on || !e) return { base: 0, emp: 0, er: 0 };
  let base = num(e.salary) + num(e.housing); if (base <= 0) return { base: 0, emp: 0, er: 0 };
  base = Math.min(Math.max(base, num(c.minBase)), num(c.cap) || Infinity);
  if (!e.saudi) return { base, emp: 0, er: r2(base * num(c.hazard) / 100) };
  const p = gosiPensionRate(e, month);
  return { base, emp: r2(base * (p + num(c.saned)) / 100), er: r2(base * (p + num(c.saned) + num(c.hazard)) / 100) };
}
/** ملف رواتب البنك لمسير مرحّل (CSV بترميز UTF-8): رقم الهوية، الاسم، البنك، الآيبان، الأساسي، السكن، البدلات، الخصومات، الصافي */
function wpsFile(pr) {
  const miss = [], rows = [['رقم الهوية/الإقامة', 'اسم الموظف', 'البنك', 'الآيبان', 'الأساسي', 'السكن', 'بدلات أخرى', 'الخصومات', 'الصافي', 'الشهر']];
  for (const l of pr.lines) {
    const e = emp(l.empId) || {}; const iban = String(e.iban || '').replace(/\s/g, '').toUpperCase();
    if (!/^SA\d{22}$/.test(iban) || !e.idNo) miss.push(l.name);
    const ded = r2(num(l.absenceDed) + num(l.loanDed) + num(l.gosiEmp));
    rows.push([e.idNo || '', l.name, e.bank || '', iban, r2(num(e.salary)), r2(num(e.housing)), r2(num(l.gross) - num(e.salary) - num(e.housing) + num(l.ot) + num(l.comm)), ded, l.net, pr.month]);
  }
  const csv = '﻿' + rows.map(r => r.map(v => { const s = String(v ?? ''); return /[",\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; }).join(',')).join('\r\n');
  return { csv, miss };
}

route('gosi', () => {
  guard('hr'); setTitle('التأمينات الاجتماعية وملف البنك');
  if (!canPayData()) { view().innerHTML = '<div class="card"><h3>لا تملك صلاحية</h3><p>بيانات الرواتب للموارد البشرية والمحاسبة والإدارة.</p></div>'; return; }
  const m = CUR.q.get('m') || monthOf(today()), c = gosiCfg();
  const rows = S.employees.filter(e => e.active !== false).map(e => { const g = gosiCalc(e, m); return { name: e.name, br: branchName(e.branch), saudi: e.saudi ? (e.gosiNew ? 'سعودي (جديد)' : 'سعودي') : 'غير سعودي', gosiNo: e.gosiNo || '', base: g.base, emp: g.emp, er: g.er, tot: r2(g.emp + g.er) }; });
  const prs = S.payruns.filter(p => p.status === 'posted').slice().reverse();
  view().innerHTML = `<div class="toolbar">${fld('الشهر', `<input type="month" id="gs-m" value="${m}">`)}<button class="btn" id="gs-x">تصدير Excel</button><a class="btn" href="#/payroll">مسير الرواتب</a></div>
    ${kpis([{ t: 'الأجور الخاضعة', v: money(sum(rows, 'base')) }, { t: 'حصة الموظفين', v: money(sum(rows, 'emp')) }, { t: 'حصة المنشأة', v: money(sum(rows, 'er')) }, { t: 'إجمالي المستحق للتأمينات', v: money(sum(rows, 'tot')), cls: 'warn' }])}
    <div class="card"><h3>اشتراكات ${esc(monthName(m))}</h3>${table([{ k: 'name', t: 'الموظف' }, { k: 'br', t: 'الفرع' }, { k: 'saudi', t: 'الجنسية' }, { k: 'gosiNo', t: 'رقم الاشتراك' }, { k: 'base', t: 'الأجر الخاضع', f: 'money' }, { k: 'emp', t: 'حصة الموظف', f: 'money' }, { k: 'er', t: 'حصة المنشأة', f: 'money' }, { k: 'tot', t: 'الإجمالي', f: 'money' }], rows, { total: { base: sum(rows, 'base'), emp: sum(rows, 'emp'), er: sum(rows, 'er'), tot: sum(rows, 'tot') } })}
    <p class="small muted">الأجر الخاضع = الأساسي + السكن (حد أعلى ${fmt(c.cap)}). حدّد «سعودي الجنسية» من ملف الموظف. الحصتان تُقيّدان تلقائياً عند ترحيل المسير (مصروف حصة المنشأة / دائن التأمينات المستحقة).</p></div>
    <div class="card"><h3>ملف رواتب البنك (حماية الأجور)</h3><p class="small muted">ملف CSV بالآيبان وصافي كل موظف لرفعه في منصة البنك. بعض البنوك تطلب قالبها الخاص — الأعمدة هنا هي الحقول المطلوبة في كل القوالب.</p>
    ${prs.length ? table([{ k: 'no', t: 'المسير' }, { k: 'mm', t: 'الشهر', v: p => monthName(p.month) }, { k: 'n', t: 'الصافي', f: 'money', v: p => sum(p.lines, 'net') }, { k: 'x', t: '', f: 'html', v: (p, i) => `<button class="btn sm" data-wps="${esc(p.id)}">⬇ ملف البنك</button>` }], prs) : '<p class="muted">لا توجد مسيرات مرحّلة.</p>'}</div>
    ${isAdminRole() ? `<div class="card"><h3>نسب التأمينات</h3><div class="form-grid">${fld('تفعيل الاحتساب', `<label class="chk"><input type="checkbox" id="gc-on" ${c.on ? 'checked' : ''}> احتساب التأمينات في المسير</label>`, 'chk')}${fld('الحد الأعلى للأجر', `<input type="number" id="gc-cap" value="${esc(c.cap)}">`)}${fld('الحد الأدنى للأجر (0 = بدون)', `<input type="number" id="gc-min" value="${esc(c.minBase)}">`)}${fld('المعاشات % (لكل طرف)', `<input type="number" step="0.01" id="gc-p" value="${esc(c.pension)}">`)}${fld('ساند % (لكل طرف)', `<input type="number" step="0.01" id="gc-s" value="${esc(c.saned)}">`)}${fld('الأخطار المهنية % (المنشأة)', `<input type="number" step="0.01" id="gc-h" value="${esc(c.hazard)}">`)}${fld('زيادة المشترك الجديد السنوية %', `<input type="number" step="0.01" id="gc-ns" value="${esc(c.newStep)}">`)}${fld('سقف معاشات المشترك الجديد %', `<input type="number" step="0.01" id="gc-nm" value="${esc(c.newMax)}">`)}</div><button class="btn primary" id="gc-save">حفظ النسب</button></div>` : ''}`;
  $('#gs-m').onchange = () => go('#/gosi?m=' + $('#gs-m').value);
  $('#gs-x').onclick = () => toExcel(document.querySelector('#view .card'), 'التأمينات-' + m, 'اشتراكات التأمينات ' + monthName(m));
  for (const b of $$('[data-wps]')) b.onclick = () => {
    const pr = S.payruns.find(p => p.id === b.dataset.wps); const { csv, miss } = wpsFile(pr);
    if (miss.length) toast('ناقص آيبان صحيح أو رقم هوية: ' + miss.slice(0, 5).join('، ') + (miss.length > 5 ? ' و' + (miss.length - 5) + ' آخرين' : ''), 'warn');
    downloadFile('رواتب-البنك-' + pr.month + '.csv', csv, 'text/csv;charset=utf-8'); logAct('تصدير ملف رواتب البنك', pr.no);
  };
  const sv = $('#gc-save'); if (sv) sv.onclick = () => {
    S.settings.gosi = { on: $('#gc-on').checked, cap: num($('#gc-cap').value), minBase: num($('#gc-min').value), pension: num($('#gc-p').value), saned: num($('#gc-s').value), hazard: num($('#gc-h').value), newStep: num($('#gc-ns').value), newMax: num($('#gc-nm').value) };
    logAct('تعديل نسب التأمينات', JSON.stringify(S.settings.gosi)); commit(); toast('تم الحفظ'); ROUTES.gosi();
  };
});
R('h-gosi', 'الموارد البشرية', 'اشتراكات التأمينات الاجتماعية', F => {
  const m = F.month || monthOf(today()); const pr = S.payruns.filter(p => p.month === m && p.status === 'posted');
  const rows = (pr.length ? pr.flatMap(p => p.lines) : payrollPreview(m, F.b)).filter(l => inB(l.branch, F)).map(l => ({ ...l, gt: r2(num(l.gosiEmp) + num(l.gosiEr)) }));
  return { kpis: [{ t: pr.length ? 'مرحّل' : 'معاينة', v: monthName(m) }, { t: 'إجمالي المستحق', v: money(sum(rows, 'gt')) }], cols: [C('name', 'الموظف'), C('gosiBase', 'الأجر الخاضع', 'money'), C('gosiEmp', 'حصة الموظف', 'money'), C('gosiEr', 'حصة المنشأة', 'money'), C('gt', 'الإجمالي', 'money')], rows, total: totals(rows, ['gosiBase', 'gosiEmp', 'gosiEr', 'gt']), note: 'الأجر الخاضع = الأساسي + السكن بحد أعلى. يُسدد للتأمينات من حساب «التأمينات الاجتماعية المستحقة».' };
}, { f: ['month'], cost: true });
