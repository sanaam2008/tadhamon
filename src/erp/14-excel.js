/* =====================================================================
   استيراد البيانات من Excel: قالب جاهز ← تعبئة ← معاينة ← استيراد
   (الأصناف، العملاء، الموردون، الموظفون، رصيد المخزون الافتتاحي، أرصدة الحسابات الافتتاحية)
   ===================================================================== */
const YES = v => /^(نعم|yes|y|1|true|✔|صح)$/i.test(String(v).trim());
const XL = [
  { key: 'items', name: 'الأصناف', cols: [['رقم الصنف*', 'code'], ['اسم الصنف*', 'name'], ['القسم', 'dept'], ['اللون', 'color'], ['المنشأ', 'origin'], ['المورد', 'supplier'], ['العرض (م)', 'width', 'n'], ['الوحدة', 'unit'], ['سعر البيع شامل الضريبة', 'price', 'n'], ['السعر قبل العرض (يظهر مشطوب، اختياري)', 'oldPrice', 'n'], ['الحد الأدنى', 'minQty', 'n'], ['بدون تتبع رولات (نعم/لا)', 'noRolls', 'b'], ['يظهر في الموقع (نعم/لا)', 'web', 'b'], ['وصف للموقع', 'desc'], ['المقاس (سم، اختياري — رقم الصنف هو المرجع)', 'size']],
    rows: () => S.items.map(i => ({ ...i, supplier: (supp(i.supplierId) || {}).name || '' })) },
  { key: 'customers', name: 'العملاء', cols: [['الاسم*', 'name'], ['الجوال', 'phone'], ['الرقم الضريبي', 'vatNo'], ['شروط الدفع (يوم)', 'terms', 'n'], ['حد الائتمان', 'limit', 'n'], ['العنوان', 'address'], ['المدينة', 'city']],
    rows: () => S.customers.filter(c => !c.cash) },
  { key: 'suppliers', name: 'الموردون', cols: [['الاسم*', 'name'], ['الجوال', 'phone'], ['الرقم الضريبي', 'vatNo'], ['الدولة', 'country'], ['شروط الدفع (يوم)', 'terms', 'n'], ['المسؤول', 'contact']],
    rows: () => S.suppliers },
  { key: 'employees', name: 'الموظفون', cols: [['الاسم*', 'name'], ['الوظيفة', 'job'], ['الفرع', 'branchName'], ['الجوال', 'phone'], ['تاريخ المباشرة', 'hireDate', 'd'], ['نهاية العقد', 'contractEnd', 'd'], ['الراتب الأساسي', 'salary', 'n'], ['بدل السكن', 'housing', 'n'], ['بدل النقل', 'transport', 'n'], ['بدلات أخرى', 'otherAllow', 'n'], ['الإجازة السنوية (يوم)', 'annualLeave', 'n'], ['رصيد إجازات افتتاحي', 'leaveOpening', 'n']],
    rows: () => S.employees.map(e => ({ ...e, branchName: branchName(e.branch) })) },
  { key: 'stock', name: 'رصيد المخزون الافتتاحي', cols: [['الفرع*', 'branchName'], ['رقم الصنف*', 'code'], ['الكمية*', 'qty', 'n'], ['التكلفة للوحدة غير شاملة*', 'cost', 'n'], ['أطوال الرولات (مثال 30,25)', 'rolls']] },
  { key: 'balances', name: 'أرصدة الحسابات الافتتاحية', cols: [['رمز الحساب*', 'acc'], ['اسم العميل أو المورد', 'party'], ['الفرع', 'branchName'], ['مدين', 'dr', 'n'], ['دائن', 'cr', 'n'], ['البيان', 'memo']] }
];
const xlHead = c => c[0];
const clean = h => String(h || '').replace(/\*/g, '').trim();
function xlDate(v) {
  if (v instanceof Date && !isNaN(v)) return isoDate(v);
  if (typeof v === 'number' && v > 20000) return isoDate(new Date(Math.round((v - 25569) * 864e5)));
  const s = String(v || '').trim(); if (!s) return '';
  let m = s.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})$/); if (m) return `${m[1]}-${m[2].padStart(2, '0')}-${m[3].padStart(2, '0')}`;
  m = s.match(/^(\d{1,2})[-/](\d{1,2})[-/](\d{4})$/); if (m) return `${m[3]}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}`;
  return null;
}
function xlBook(withData) {
  if (!window.XLSX) throw new Error('مكتبة Excel غير محمّلة (مجلد vendor)');
  const wb = XLSX.utils.book_new(); wb.Workbook = { Views: [{ RTL: true }] };
  const help = [['قالب استيراد بيانات — ' + S.settings.company], [], ['طريقة الاستخدام'],
    ['1) عبّ كل ورقة تحتاجها واترك الباقي فاضي. الأعمدة اللي عليها * إلزامية. لا تغيّر عناوين الأعمدة.'],
    ['2) الأصناف والعملاء والموردون والموظفون: لو الرقم أو الاسم موجود يتحدّث، وإلا ينضاف جديد.'],
    ['3) رصيد المخزون الافتتاحي: يرحّل قيد (مدين المخزون / دائن الأرصدة الافتتاحية). أصناف المتر الطولي تنقسم رولات حسب الأطوال، ومجموعها لازم يساوي الكمية.'],
    ['4) أرصدة الحسابات الافتتاحية: الفرق بين المدين والدائن يُقفل تلقائياً على حساب ' + L('openBal') + ' الأرصدة الافتتاحية. رصيد العميل على ' + L('ar') + ' ورصيد المورد على ' + L('ap') + ' مع كتابة اسمه. أرقام الحسابات 8 خانات.'],
    ['5) الأرصدة الافتتاحية تُرفع مرة وحدة فقط — رفعها مرتين يكرّرها.'],
    ['6) التواريخ بصيغة 2026-01-31، ونعم/لا للأعمدة المنطقية.'], [],
    ['الأقسام المسموحة: ' + DEPTS.join('، ')], ['رقم الصنف بالصيغة 06-123-200300NAV يعبّي القسم والمقاس والعرض واللون تلقائياً (الإعدادات ← ترميز الأصناف). الوحدة: قطعة أو متر.'], ['الوحدات المسموحة: ' + UNITS.join('، ')], ['الفروع: ' + S.branches.map(b => b.name).join('، ')]];
  const hs = XLSX.utils.aoa_to_sheet(help); hs['!cols'] = [{ wch: 120 }];
  XLSX.utils.book_append_sheet(wb, hs, 'تعليمات');
  for (const sh of XL) {
    const aoa = [sh.cols.map(xlHead)];
    if (withData && sh.rows) for (const r of sh.rows()) aoa.push(sh.cols.map(([, k, t]) => t === 'b' ? (r[k] ? 'نعم' : 'لا') : (r[k] ?? '')));
    const ws = XLSX.utils.aoa_to_sheet(aoa); ws['!cols'] = sh.cols.map(c => ({ wch: Math.max(14, c[0].length + 4) }));
    XLSX.utils.book_append_sheet(wb, ws, sh.name);
  }
  const acc = XLSX.utils.aoa_to_sheet([['رمز الحساب', 'اسم الحساب', 'النوع']].concat(postable().map(a => [a.code, a.name, ACC_TYPES[a.type]])));
  acc['!cols'] = [{ wch: 12 }, { wch: 36 }, { wch: 12 }];
  XLSX.utils.book_append_sheet(wb, acc, 'دليل الحسابات (مرجع)');
  return wb;
}
/** قراءة الملف وتجهيز خطة الاستيراد بدون أي تعديل على البيانات */
function xlPlan(wb) {
  const plan = { sheets: {}, errors: [], warns: [] };
  const findBranch = n => S.branches.find(b => b.name === String(n).trim() || b.code === String(n).trim());
  for (const sh of XL) {
    const ws = wb.Sheets[sh.name]; if (!ws) continue;
    const raw = XLSX.utils.sheet_to_json(ws, { defval: '', raw: true });
    const P = plan.sheets[sh.key] = { name: sh.name, add: [], upd: [] };
    raw.forEach((row, i) => {
      const rn = i + 2, o = {}, err = m => plan.errors.push({ s: sh.name, r: rn, m });
      const byClean = {}; for (const [h, v] of Object.entries(row)) byClean[clean(h)] = v;
      let empty = true;
      for (const [h, k, t] of sh.cols) {
        let v = byClean[clean(h)]; if (v !== '' && v != null) empty = false;
        if (t === 'n') v = v === '' ? '' : num(v);
        else if (t === 'b') v = v === '' ? '' : YES(v);
        else if (t === 'd') { const d = xlDate(v); if (d === null) { err('تاريخ غير مفهوم في "' + clean(h) + '": ' + v); v = ''; } else v = d; }
        else v = String(v ?? '').trim();
        o[k] = v;
      }
      if (empty) return;
      for (const [h, k] of sh.cols) if (h.includes('*') && (o[k] === '' || o[k] == null)) return err('الحقل الإلزامي فاضي: ' + clean(h));
      if (sh.key === 'items') {
        { const u0 = o.unit; if (u0) o.unit = erpUnit(u0); const ic = applyItemCode(o); for (const n of ic.notes) plan.warns.push({ s: sh.name, r: rn, m: o.code + ': ' + n }); }
        if (o.dept && !DEPTS.includes(o.dept)) return err('قسم غير معروف: ' + o.dept);
        if (o.unit && !UNITS.includes(o.unit)) return err('وحدة غير معروفة: ' + o.unit);
        if (o.supplier && !S.suppliers.some(s => s.name === o.supplier) && !(plan.sheets.suppliers || { add: [] }).add.some(s => s.name === o.supplier)) plan.warns.push({ s: sh.name, r: rn, m: 'المورد غير موجود وسيُترك فاضي: ' + o.supplier });
        if (P.add.concat(P.upd).some(x => String(x.code) === String(o.code))) return err('رقم الصنف مكرر داخل الملف: ' + o.code);
        (itemByCode(o.code) ? P.upd : P.add).push(o);
      } else if (sh.key === 'customers' || sh.key === 'suppliers') {
        const list = sh.key === 'customers' ? S.customers : S.suppliers;
        if (P.add.concat(P.upd).some(x => x.name === o.name)) return err('الاسم مكرر داخل الملف: ' + o.name);
        (list.some(c => c.name === o.name) ? P.upd : P.add).push(o);
      } else if (sh.key === 'employees') {
        if (o.branchName && !findBranch(o.branchName)) return err('فرع غير معروف: ' + o.branchName);
        (S.employees.some(e => e.name === o.name) ? P.upd : P.add).push(o);
      } else if (sh.key === 'stock') {
        const b = findBranch(o.branchName); if (!b) return err('فرع غير معروف: ' + o.branchName);
        const known = itemByCode(o.code) || ((plan.sheets.items || { add: [] }).add.find(x => String(x.code) === String(o.code)));
        if (!known) return err('رقم صنف غير موجود: ' + o.code);
        if (known.unit === 'خدمة') return err('الخدمات ما لها رصيد مخزون: ' + o.code);
        if (o.qty <= 0) return err('الكمية لازم تكون أكبر من صفر');
        if (o.rolls) { const t = r3(sum(String(o.rolls).split(/[,،+\s]+/).map(num).filter(x => x > 0))); if (Math.abs(t - o.qty) > 0.001) return err('مجموع أطوال الرولات (' + t + ') لا يساوي الكمية (' + o.qty + ')'); }
        o.branch = b.id; P.add.push(o);
      } else if (sh.key === 'balances') {
        const a = acc(o.acc); if (!a || a.group) return err('رمز حساب غير موجود أو تجميعي: ' + o.acc);
        if (invAccs().includes(o.acc) || o.acc === L('transit')) return err('رصيد المخزون يُرفع من ورقة "رصيد المخزون الافتتاحي" وليس هنا');
        if (o.acc === L('openBal')) return err('حساب ' + L('openBal') + ' يُقفل عليه الفرق تلقائياً — لا تكتبه');
        if (!(num(o.dr) > 0) && !(num(o.cr) > 0)) return err('اكتب مبلغ في مدين أو دائن');
        if (num(o.dr) > 0 && num(o.cr) > 0) return err('اكتب المبلغ في مدين أو دائن وليس الاثنين');
        if (o.branchName && !findBranch(o.branchName)) return err('فرع غير معروف: ' + o.branchName);
        if (o.acc === L('ar') || o.acc === L('ap')) {
          const pool = o.acc === L('ar') ? S.customers.concat((plan.sheets.customers || { add: [] }).add) : S.suppliers.concat((plan.sheets.suppliers || { add: [] }).add);
          if (!o.party) return err((o.acc === L('ar') ? 'اسم العميل' : 'اسم المورد') + ' مطلوب لهذا الحساب');
          if (!pool.some(x => x.name === o.party)) return err('غير موجود: ' + o.party);
        }
        o.branch = o.branchName ? findBranch(o.branchName).id : ''; P.add.push(o);
      }
    });
  }
  if ((plan.sheets.stock || { add: [] }).add.length && S.docs.some(d => d.type === 'ob' && live(d))) plan.warns.push({ s: 'رصيد المخزون الافتتاحي', r: '—', m: 'يوجد أرصدة افتتاحية مرحّلة سابقاً — تأكد إنك ما تكررها' });
  if ((plan.sheets.balances || { add: [] }).add.length && S.journals.some(j => j.refType === 'obacc' && !j.reversedBy)) plan.warns.push({ s: 'أرصدة الحسابات الافتتاحية', r: '—', m: 'يوجد أرصدة حسابات افتتاحية مرحّلة سابقاً — تأكد إنك ما تكررها' });
  return plan;
}
/** تنفيذ الخطة: الترتيب مهم (الموردون قبل الأصناف، والأصناف قبل الرصيد) */
function xlApply(plan) {
  const g = k => plan.sheets[k] || { add: [], upd: [] }, out = {};
  const setFields = (target, o, keys) => { for (const k of keys) if (o[k] !== '' && o[k] != null) target[k] = o[k]; };
  const B = n => S.branches.find(b => b.name === String(n).trim() || b.code === String(n).trim());
  for (const o of g('suppliers').upd) setFields(S.suppliers.find(s => s.name === o.name), o, ['phone', 'vatNo', 'country', 'terms', 'contact']);
  for (const o of g('suppliers').add) S.suppliers.push({ id: uid(), no: nextNo('S', 4), name: o.name, phone: o.phone, vatNo: o.vatNo, country: o.country, terms: o.terms === '' ? 30 : o.terms, contact: o.contact });
  for (const o of g('customers').upd) setFields(S.customers.find(c => c.name === o.name), o, ['phone', 'vatNo', 'terms', 'limit', 'address', 'city']);
  for (const o of g('customers').add) S.customers.push({ id: uid(), no: nextNo('C', 4), name: o.name, phone: o.phone, vatNo: o.vatNo, terms: num(o.terms), limit: num(o.limit), address: o.address, city: o.city, active: true, createdAt: today(), source: 'Excel' });
  const CODE_F = ['size', 'area', 'group', 'model', 'colorCode', 'colorNo', 'groupName', 'lengthCm', 'widthCm'];
  const itemFields = ['name', 'dept', 'color', 'origin', 'width', 'unit', ...CODE_F, 'price', 'oldPrice', 'minQty', 'noRolls', 'web', 'desc'];
  for (const o of g('items').upd) { const it = itemByCode(o.code); setFields(it, o, itemFields); if (o.supplier) { const s = S.suppliers.find(x => x.name === o.supplier); if (s) it.supplierId = s.id; } }
  for (const o of g('items').add) { const s = S.suppliers.find(x => x.name === o.supplier); S.items.push({ id: uid(), createdAt: new Date().toISOString(), code: String(o.code), name: o.name, dept: o.dept || DEPTS[0], color: o.color, origin: o.origin, supplierId: s ? s.id : '', width: o.width === '' || o.width == null ? (o.colorNo ? 0 : o.unit === 'م طولي' || !o.unit ? 4 : 0) : o.width, unit: o.unit || 'م طولي', price: num(o.price), oldPrice: num(o.oldPrice), minQty: num(o.minQty), noRolls: o.noRolls === true, web: o.web === '' ? true : o.web, desc: o.desc, cost: 0, active: true, ...Object.fromEntries(CODE_F.filter(k => o[k] !== undefined && o[k] !== '').map(k => [k, o[k]])) }); prodFillNew(S.items[S.items.length - 1]); }
  const empFields = ['job', 'phone', 'hireDate', 'contractEnd', 'salary', 'housing', 'transport', 'otherAllow', 'annualLeave', 'leaveOpening'];
  for (const o of g('employees').upd) { const e = S.employees.find(x => x.name === o.name); setFields(e, o, empFields); if (o.branchName) e.branch = B(o.branchName).id; }
  for (const o of g('employees').add) { const e = { id: uid(), no: nextNo('E', 4), name: o.name, branch: o.branchName ? B(o.branchName).id : defaultBranch(), hireDate: today(), contractEnd: '', annualLeave: 21, active: true }; setFields(e, o, empFields); S.employees.push(e); }
  out.docs = [];
  for (const [branch, rows] of Object.entries(groupBy(g('stock').add, r => r.branch))) {
    const d = { id: uid(), type: 'ob', date: today(), branch, status: 'draft', notes: 'مستورد من Excel', lines: rows.map(r => ({ itemId: itemByCode(r.code).id, qty: r.qty, cost: r.cost, price: r.cost, rolls: r.rolls })) };
    S.docs.push(d); postDoc(d); out.docs.push(d.no);
  }
  const bal = g('balances').add;
  if (bal.length) {
    const party = o => o.acc === L('ar') ? (S.customers.find(c => c.name === o.party) || {}).id : o.acc === L('ap') ? (S.suppliers.find(c => c.name === o.party) || {}).id : '';
    const lines = bal.map(o => ({ acc: o.acc, dr: num(o.dr), cr: num(o.cr), party: party(o) || '', branch: o.branch, memo: o.memo || 'رصيد افتتاحي' }));
    const diff = r2(sum(lines, 'dr') - sum(lines, 'cr'));
    if (diff > 0) lines.push({ acc: L('openBal'), cr: diff }); else if (diff < 0) lines.push({ acc: L('openBal'), dr: -diff });
    const j = postJE({ date: today(), memo: 'أرصدة الحسابات الافتتاحية (Excel)', ref: 'OB-ACC', refType: 'obacc', branch: defaultBranch(), lines });
    out.je = j && j.no;
  }
  logAct('استيراد من Excel', Object.values(plan.sheets).map(p => p.name + ': ' + (p.add.length + p.upd.length)).join('، '));
  commit();
  return out;
}
function excelTab(B) {
  B.innerHTML = `<h3>نزّل بياناتك من ملف Excel</h3>
    <ol class="small"><li>نزّل القالب، وعبّ الأوراق اللي تحتاجها (الأصناف، العملاء، الموردون، الموظفون، رصيد المخزون الافتتاحي، أرصدة الحسابات الافتتاحية).</li>
    <li>ارفع الملف ← يطلع لك <b>معاينة</b> بالأعداد والأخطاء قبل أي تعديل.</li><li>اضغط «استيراد» — السطور اللي فيها أخطاء تُتجاهل، والباقي يدخل.</li></ol>
    <div class="toolbar"><button class="btn" id="xl-tpl">⬇ تنزيل القالب الفاضي</button><button class="btn" id="xl-cur">⬇ تنزيل البيانات الحالية (للتعديل وإعادة الرفع)</button>
    <label class="btn primary">⬆ رفع ملف Excel<input type="file" id="xl-f" accept=".xlsx,.xls,.csv" hidden></label></div>
    <p class="muted small">خذ نسخة احتياطية قبل الاستيراد. الأرصدة الافتتاحية تُرفع مرة وحدة فقط.</p><div id="xl-r"></div>`;
  $('#xl-tpl').onclick = () => { try { XLSX.writeFile(xlBook(false), 'قالب-استيراد-التضامن.xlsx'); } catch (e) { toast(e.message, 'err'); } };
  $('#xl-cur').onclick = () => { try { XLSX.writeFile(xlBook(true), 'بيانات-التضامن-' + today() + '.xlsx'); logAct('تنزيل البيانات إلى Excel'); } catch (e) { toast(e.message, 'err'); } };
  $('#xl-f').onchange = async e => {
    const f = e.target.files[0]; e.target.value = ''; if (!f) return;
    try {
      const wb = await xlsxRead(await f.arrayBuffer(), { type: 'array', cellDates: true });
      const plan = xlPlan(wb);
      const rows = Object.values(plan.sheets).map(p => ({ s: p.name, add: p.add.length, upd: p.upd.length }));
      if (!rows.length) throw new Error('ما لقيت أي ورقة معروفة في الملف — استخدم القالب بدون تغيير أسماء الأوراق');
      const total = sum(rows, r => r.add + r.upd);
      $('#xl-r').innerHTML = `<h4>معاينة: ${esc(f.name)}</h4>${table([{ k: 's', t: 'الورقة' }, { k: 'add', t: 'جديد', f: 'num' }, { k: 'upd', t: 'تحديث', f: 'num' }], rows, { total: { add: sum(rows, 'add'), upd: sum(rows, 'upd') } })}
        ${plan.errors.length ? `<div class="alert bad">${plan.errors.length} سطر فيه أخطاء وبيتجاهل:</div>${table([{ k: 's', t: 'الورقة' }, { k: 'r', t: 'السطر' }, { k: 'm', t: 'الخطأ' }], plan.errors.slice(0, 200))}` : '<div class="alert info">ما فيه أخطاء ✔</div>'}
        ${plan.warns.length ? `<div class="alert warn">تنبيهات:</div>${table([{ k: 's', t: 'الورقة' }, { k: 'r', t: 'السطر' }, { k: 'm', t: 'التنبيه' }], plan.warns)}` : ''}
        <button class="btn primary" id="xl-go" ${total ? '' : 'disabled'}>استيراد ${total} سطر</button>`;
      $('#xl-go').onclick = async () => {
        if (!(await confirmBox('استيراد ' + total + ' سطر؟' + (plan.errors.length ? '\n(' + plan.errors.length + ' سطر فيه أخطاء بيتجاهل)' : '')))) return;
        try {
          const out = xlApply(plan); const c = checkBalanced();
          $('#xl-r').innerHTML = `<div class="alert info">تم الاستيراد ✔${out.docs.length ? ' — مستندات الرصيد الافتتاحي: ' + esc(out.docs.join('، ')) : ''}${out.je ? ' — قيد الأرصدة: ' + esc(out.je) : ''}<br>ميزان المراجعة: ${c.tbOk && c.bsOk ? 'متوازن ✔' : 'غير متوازن ✖'}</div>`;
          toast('تم الاستيراد');
        } catch (err) { toast(err.message, 'err'); }
      };
    } catch (err) { toast(err.message, 'err'); }
  };
}
