/* =====================================================================
   محرك النماذج الإدارية والمالية (107 نموذج) — مسارات اعتماد + توقيع إلكتروني
   ===================================================================== */
const PATHS = {
  OPS: ['BM', 'BA', 'AC', 'GM'], HR: ['BM', 'EMP', 'HR', 'AC', 'GM'], HRS: ['BM', 'HR', 'GM'], INV: ['SK', 'BM', 'AC', 'GM'],
  CUS: ['CU', 'BM', 'AC', 'GM'], ADM: ['BM', 'GM'], SAL: ['BM', 'BA'], ONE: ['BM']
};
const R5 = 'r', EMPF = 'الموظف:emp', NOTES = 'ملاحظات:ta';
const FORM_CATS = [
  ['HR', 'الموارد البشرية', [
    ['طلب إجازة', 'HR', 'leave', `${EMPF};نوع الإجازة:s=${LEAVE_TYPES.join('/')};من:d;إلى:d;عدد الأيام:n;الموظف البديل:t;السبب:ta`],
    ['طلب سلفة مالية', 'HR', 'loan', `${EMPF};المبلغ:m;عدد الأقساط:n;بداية الخصم:mo;السبب:ta`],
    ['طلب راتب مقدم', 'HR', 'advance', `${EMPF};المبلغ:m;عدد الأقساط:n;بداية الخصم:mo;السبب:ta`],
    ['إشعار عودة من إجازة', 'HRS', '', `${EMPF};تاريخ العودة الفعلي:d;رقم طلب الإجازة:t;${NOTES}`],
    ['طلب انتداب', 'HR', '', `${EMPF};جهة الانتداب:t;من:d;إلى:d;المهمة:ta;بدل الانتداب:m`],
    ['طلب استئذان', 'HRS', '', `${EMPF};التاريخ:d;من الساعة:tm;إلى الساعة:tm;السبب:ta`],
    ['طلب عمل إضافي', 'HR', 'overtime', `${EMPF};الشهر:mo;عدد الساعات:n;الأعمال المنجزة:ta`],
    ['طلب استقالة', 'HRS', '', `${EMPF};آخر يوم عمل:d;السبب:ta`],
    ['إنهاء خدمة', 'HRS', '', `${EMPF};تاريخ الإنهاء:d;سبب الإنهاء:s=انتهاء العقد/استقالة/فصل/أخرى;المستحقات:m;${NOTES}`],
    ['طلب توظيف', 'HRS', '', 'المسمى الوظيفي:t;العدد المطلوب:n;الراتب المقترح:m;المؤهلات المطلوبة:ta;المبررات:ta'],
    ['طلب مباشرة عمل', 'HR', '', `${EMPF};تاريخ المباشرة:d;الوظيفة:t;${NOTES}`],
    ['نموذج مقابلة شخصية', 'HRS', '', 'اسم المتقدم:t;الوظيفة:t;تاريخ المقابلة:d;المظهر العام:r;مهارات التواصل:r;الخبرة:r;التوصية:s=يُقبل/يُرفض/قائمة انتظار;' + NOTES],
    ['تقييم أداء موظف', 'HRS', '', `${EMPF};فترة التقييم:t;الالتزام:r;الإنتاجية:r;التعامل:r;المبادرة:r;التقدير العام:s=ممتاز/جيد جداً/جيد/مقبول/ضعيف;${NOTES}`],
    ['لفت نظر / إنذار', 'HRS', '', `${EMPF};النوع:s=لفت نظر/إنذار أول/إنذار ثاني/إنذار نهائي;تاريخ المخالفة:d;المخالفة:ta;الإجراء:ta`],
    ['إشعار للموظف', 'ADM', '', `${EMPF};الموضوع:t;نص الإشعار:ta`],
    ['تعهد موظف', 'ADM', '', `${EMPF};نص التعهد:ta;توقيع المتعهد:sig`],
    ['إقرار استلام عهدة', 'CUS', 'i', `${EMPF};وصف العهدة:ta;توقيع المستلم:sig`],
    ['محضر تسليم واستلام عهدة', 'CUS', 'i', `المسلِّم:emp;المستلم:t;سبب التسليم:ta;توقيع المستلم:sig`],
    ['طلب بدل', 'HR', '', `${EMPF};نوع البدل:s=سكن/نقل/اتصال/طبيعة عمل/أخرى;المبلغ:m;المبررات:ta`],
    ['خطاب تعريف بالراتب', 'HRS', '', `${EMPF};الجهة الموجه لها:t;يذكر الراتب:s=نعم/لا`],
    ['إقرار استلام راتب', 'SAL', '', `${EMPF};الشهر:mo;المبلغ:m;توقيع الموظف:sig`],
    ['تحديث بيانات موظف', 'HRS', '', `${EMPF};البيان المراد تحديثه:t;القيمة الجديدة:t;${NOTES}`]
  ]],
  ['IN', 'المخزون', [
    ['استلام مخزني', 'OPS', 'i', `المورد:supp;رقم المرجع:t;${NOTES}`],
    ['تقرير نقص الأمتار', 'INV', 'short', `المورد:supp;رقم الشحنة / الفاتورة:t;${NOTES}`],
    ['تحويل مخزني بين الفروع', 'OPS', 'i', `إلى فرع:br;${NOTES}`],
    ['إذن صرف مخزني', 'INV', 'i', 'الجهة المستفيدة:t;الغرض:ta'],
    ['طلب مواد', 'INV', 'i', 'التاريخ المطلوب:d;الغرض:ta'],
    ['مرتجع للمستودع', 'INV', 'i', 'سبب الإرجاع:ta'],
    ['محضر جرد مخزني', 'INV', 'i', `لجنة الجرد:t;${NOTES}`],
    ['تقرير فروقات جرد', 'INV', 'i', 'رقم محضر الجرد:t;التوصية:ta'],
    ['محضر إتلاف أصناف تالفة', 'OPS', 'i', 'سبب التلف:ta;لجنة الإتلاف:t'],
    ['طلب إضافة صنف', 'OPS', 'additem', `رقم الصنف:t;اسم الصنف:t;القسم:s=${DEPTS.join('/')};اللون:t;المنشأ:t;العرض:n;الوحدة:s=${UNITS.join('/')};سعر البيع:m;المورد:supp`],
    ['طلب تعديل صنف', 'OPS', '', 'رقم الصنف:item;البيان المعدل:t;القيمة الجديدة:t;السبب:ta'],
    ['محضر استلام من مورد', 'INV', 'i', 'المورد:supp;رقم الفاتورة:t;حالة البضاعة:s=سليمة/بها ملاحظات;' + NOTES],
    ['تسليم بضاعة لفرع', 'OPS', 'i', 'الفرع المستلم:br;اسم المستلم:t'],
    ['طلب إعادة تسعير صنف', 'OPS', '', 'رقم الصنف:item;السعر الحالي:m;السعر المقترح:m;المبررات:ta']
  ]],
  ['PU', 'المشتريات', [
    ['طلب شراء', 'OPS', 'i', 'المورد المقترح:supp;التاريخ المطلوب:d;المبررات:ta'],
    ['أمر شراء (نموذج)', 'OPS', 'i', 'المورد:supp;تاريخ التوريد:d;شروط الدفع:t'],
    ['طلب عروض أسعار من الموردين', 'ADM', 'i', 'الموردون المستهدفون:ta;آخر موعد للعروض:d'],
    ['مقارنة عروض الموردين', 'OPS', '', 'الصنف / الخدمة:t;المورد الأول:t;سعر الأول:m;المورد الثاني:t;سعر الثاني:m;المورد الثالث:t;سعر الثالث:m;العرض المختار:t;المبررات:ta'],
    ['اعتماد شراء', 'OPS', '', 'البيان:t;المورد:supp;المبلغ:m;المبررات:ta'],
    ['استلام فاتورة مورد', 'OPS', '', 'المورد:supp;رقم الفاتورة:t;تاريخ الفاتورة:d;المبلغ:m;تاريخ الاستحقاق:d'],
    ['اعتماد مورد جديد', 'ADM', '', 'اسم المورد:t;النشاط:t;الدولة:t;الجوال:t;الرقم الضريبي:t;المبررات:ta'],
    ['تقييم مورد', 'ADM', '', 'المورد:supp;الجودة:r;الالتزام بالمواعيد:r;الأسعار:r;التعامل:r;' + NOTES],
    ['مرتجع لمورد', 'OPS', 'i', 'المورد:supp;السبب:ta']
  ]],
  ['SA', 'المبيعات', [
    ['عرض سعر (نموذج)', 'SAL', 'i', 'العميل:cust;الجوال:t;صالح حتى:d'],
    ['أمر بيع (نموذج)', 'SAL', 'i', 'العميل:cust;الجوال:t;تاريخ التسليم:d'],
    ['حجز بضاعة لعميل', 'SAL', 'i', 'العميل:cust;الحجز حتى:d;العربون:m'],
    ['طلب خصم', 'ADM', '', 'العميل:cust;رقم بيان البيع / العرض:t;قيمة بيان البيع:m;نسبة الخصم %:n;المبررات:ta'],
    ['اعتماد خصم خاص', 'OPS', '', 'العميل:cust;المبلغ:m;نسبة الخصم %:n;المبررات:ta'],
    ['طلب مرتجع بضاعة من عميل', 'OPS', 'i', `العميل:cust;رقم بيان البيع:t;سبب الإرجاع:s=${RETURN_REASONS.join('/')}`],
    ['طلب استبدال', 'OPS', 'i', 'العميل:cust;رقم بيان البيع:t;الصنف البديل:t;السبب:ta'],
    ['محضر تسليم بضاعة لعميل', 'SAL', 'i', 'العميل:cust;العنوان:t;توقيع العميل:sig'],
    ['محضر تركيب', 'SAL', 'install', 'العميل:cust;الجوال:t;العنوان:t;تاريخ التركيب:d;الفترة:t;الفنيون:t;الأمتار المركبة:n;رقم بيان البيع / الأمر:t;' + NOTES + ';توقيع العميل:sig'],
    ['محضر استلام نهائي', 'SAL', '', 'العميل:cust;المشروع / بيان البيع:t;تاريخ الاستلام:d;الحالة:s=مطابق/بملاحظات;' + NOTES + ';توقيع العميل:sig']
  ]],
  ['FI', 'المالية', [
    ['طلب تحويل مبلغ مالي', 'OPS', 'p', 'المستفيد:t;المبلغ:m;البنك / الآيبان:t;الغرض:ta'],
    ['استرجاع مبلغ لعميل', 'OPS', 'p', 'العميل:cust;رقم بيان البيع:t;المبلغ:m;السبب:ta'],
    ['طلب تحويل لسداد فاتورة', 'OPS', 'p', 'المورد:supp;رقم الفاتورة:t;المبلغ:m'],
    ['طلب استرداد مبلغ', 'OPS', 'p', `${EMPF};المبلغ:m;البيان:ta`],
    ['طلب صرف نقدي', 'OPS', 'p', 'المستفيد:t;المبلغ:m;البند:acc;البيان:ta'],
    ['سند صرف', 'SAL', 'p', 'المستفيد:t;المبلغ:m;البند:acc;البيان:ta'],
    ['سند قبض', 'SAL', 'p', 'استلمنا من:t;المبلغ:m;البيان:ta'],
    ['طلب عهدة نقدية', 'CUS', 'p', `${EMPF};المبلغ:m;الغرض:ta`],
    ['تسوية عهدة نقدية', 'CUS', 'p', `${EMPF};مبلغ العهدة:m;المصروف الفعلي:m;المبلغ المعاد:m;البيان:ta`],
    ['اعتماد موازنة', 'OPS', '', 'السنة:t;البند:acc;المبلغ:m;المبررات:ta'],
    ['تقرير مصروفات', 'OPS', 'exp', 'من:d;إلى:d;' + NOTES],
    ['اعتماد بيان بيع', 'OPS', '', 'رقم بيان البيع:t;الجهة:t;المبلغ:m;' + NOTES],
    ['محضر جرد صندوق', 'SAL', '', 'الصندوق:t;رصيد الدفتر:m;النقد الفعلي:m;الفرق:m;' + NOTES],
    ['طلب موافقة عام', 'ADM', '', 'الموضوع:t;التفاصيل:ta;المبلغ إن وجد:m']
  ]],
  ['AD', 'الإدارة العامة', [
    ['مذكرة داخلية', 'ONE', '', 'إلى:t;الموضوع:t;النص:ta'],
    ['محضر اجتماع', 'ONE', '', 'تاريخ الاجتماع:d;الحضور:ta;المحاور:ta;القرارات والتوصيات:ta'],
    ['سند استلام عام', 'ONE', 'i', 'استلمنا من:t;البيان:ta;توقيع المسلِّم:sig'],
    ['سند تسليم عام', 'ONE', 'i', 'سلّمنا إلى:t;البيان:ta;توقيع المستلم:sig'],
    ['نموذج تفويض', 'ADM', '', 'المفوَّض:t;موضوع التفويض:ta;من:d;إلى:d'],
    ['خطاب تكليف', 'ADM', '', `${EMPF};المهمة:ta;من:d;إلى:d`],
    ['خطاب شكر', 'ADM', '', `${EMPF};سبب الشكر:ta`],
    ['شكوى داخلية', 'ADM', '', 'المشتكي:t;المشتكى عليه:t;تفاصيل الشكوى:ta'],
    ['اقتراح', 'ONE', '', 'الموضوع:t;الاقتراح:ta;الفائدة المتوقعة:ta'],
    ['نموذج متابعة', 'ONE', '', 'الموضوع:t;الإجراء المطلوب:ta;المسؤول:t;الموعد:d'],
    ['محضر تحقيق', 'ADM', '', 'موضوع التحقيق:t;الأطراف:ta;الإفادات:ta;النتيجة والتوصية:ta'],
    ['تعهد عام', 'ONE', '', 'اسم المتعهد:t;نص التعهد:ta;توقيع المتعهد:sig'],
    ['إقرار عام', 'ONE', '', 'اسم المقر:t;نص الإقرار:ta;توقيع المقر:sig'],
    ['نموذج زيارة', 'ONE', '', 'الجهة:t;تاريخ الزيارة:d;الغرض:ta;النتائج:ta']
  ]],
  ['MA', 'الصيانة', [
    ['طلب صيانة', 'OPS', '', 'الموقع / المعدة:t;نوع العطل:s=كهرباء/سباكة/تكييف/أجهزة/مبنى/أخرى;الأولوية:s=عاجل/عادي;الوصف:ta'],
    ['أمر عمل صيانة', 'ADM', '', 'رقم طلب الصيانة:t;المنفّذ:t;التكلفة التقديرية:m;الموعد:d'],
    ['محضر إنجاز صيانة', 'ONE', '', 'رقم أمر العمل:t;الموقع / المعدة:t;الأعمال المنجزة:ta;التكلفة الفعلية:m;توقيع المستلم:sig'],
    ['سجل صيانة دورية', 'ONE', '', 'الموقع / المعدة:t;نوع الصيانة:t;تاريخ الصيانة:d;الموعد القادم:d;' + NOTES],
    ['طلب قطع غيار', 'OPS', 'i', 'الموقع / المعدة:t;السبب:ta'],
    ['بلاغ عطل', 'ONE', '', 'الموقع / المعدة:t;نوع العطل:s=كهرباء/سباكة/تكييف/أجهزة/مبنى/أخرى;تاريخ العطل:d;الوصف:ta']
  ]],
  ['VE', 'المركبات', [
    ['طلب مركبة', 'ADM', '', 'الغرض:ta;الوجهة:t;من:d;إلى:d'],
    ['استلام مركبة', 'ONE', '', 'المركبة:t;رقم اللوحة:t;قراءة العداد:n;حالة المركبة:ta;توقيع المستلم:sig'],
    ['تسليم مركبة', 'ONE', '', 'المركبة:t;رقم اللوحة:t;قراءة العداد:n;حالة المركبة:ta;توقيع المستلم:sig'],
    ['سجل وقود', 'ONE', '', 'المركبة:t;رقم اللوحة:t;التاريخ:d;اللترات:n;المبلغ:m;قراءة العداد:n'],
    ['سجل صيانة مركبة', 'ONE', '', 'المركبة:t;رقم اللوحة:t;نوع الصيانة:t;الورشة:t;التكلفة:m;قراءة العداد:n'],
    ['سجل رحلات', 'ONE', '', 'المركبة:t;رقم اللوحة:t;السائق:t;من:t;إلى:t;العداد عند البداية:n;العداد عند النهاية:n'],
    ['بلاغ حادث مركبة', 'ADM', '', 'المركبة:t;رقم اللوحة:t;السائق:t;تاريخ الحادث:d;الموقع:t;الوصف:ta;تقدير الأضرار:m']
  ]],
  ['QA', 'الجودة', [
    ['إجراء تصحيحي', 'ADM', '', 'المشكلة:ta;السبب الجذري:ta;الإجراء التصحيحي:ta;المسؤول:t;الموعد:d'],
    ['إجراء وقائي', 'ADM', '', 'الخطر المحتمل:ta;الإجراء الوقائي:ta;المسؤول:t;الموعد:d'],
    ['تقرير عدم مطابقة', 'ADM', '', 'المنتج / الخدمة:t;وصف عدم المطابقة:ta;المرجع:t;الإجراء:ta'],
    ['تدقيق داخلي', 'ADM', '', 'القسم المدقق:t;المدقق:t;الملاحظات:ta;التوصيات:ta;التقييم:r'],
    ['سجل مخاطر', 'ADM', '', 'الخطر:ta;الاحتمالية:s=منخفضة/متوسطة/عالية;الأثر:s=منخفض/متوسط/عالي;الإجراء:ta'],
    ['سجل تحسين', 'ONE', '', 'فرصة التحسين:ta;الإجراء:ta;النتيجة:ta']
  ]],
  ['CS', 'خدمة العملاء', [
    ['استلام شكوى عميل', 'ONE', '', 'العميل:cust;الجوال:t;رقم بيان البيع:t;نوع الشكوى:s=جودة المنتج/التركيب/التأخير/التعامل/السعر/أخرى;التفاصيل:ta'],
    ['متابعة شكوى', 'ONE', '', 'رقم الشكوى:t;الإجراء المتخذ:ta;تاريخ المتابعة:d'],
    ['إغلاق شكوى', 'ADM', '', 'رقم الشكوى:t;الحل:ta;رضا العميل:r'],
    ['طلب خدمة عميل', 'ONE', '', 'العميل:cust;الجوال:t;نوع الخدمة:s=قياس/تركيب/صيانة/استبدال/أخرى;الموعد المفضل:d;التفاصيل:ta'],
    ['استبيان رضا عميل', 'ONE', '', 'العميل:cust;جودة المنتجات:r;التعامل:r;التركيب:r;الأسعار:r;' + NOTES]
  ]]
];
const FORMS = [];
for (const [code, cat, list] of FORM_CATS) list.forEach(([name, path, flag, spec], i) => {
  const key = code + String(i + 1).padStart(2, '0');
  const fields = spec.split(';').filter(Boolean).map((s, j) => { const [label, type0] = s.split(':'); const [type, o] = (type0 || 't').split('='); return { k: 'f' + j, label, type, opts: o ? o.split('/') : null }; });
  FORMS.push({ key, code, cat, name, path, items: flag === 'i' || flag === 'short', short: flag === 'short', post: flag === 'p', effect: ['leave', 'loan', 'advance', 'overtime', 'additem', 'install', 'exp'].includes(flag) ? flag : '', fields });
});
const formDef = key => FORMS.find(f => f.key === key);
const fval = (r, label) => { const f = formDef(r.formKey); const fd = f && f.fields.find(x => x.label === label); return fd ? (r.data || {})[fd.k] : undefined; };
const reqAmount = r => { const f = formDef(r.formKey); if (!f) return 0; const fd = f.fields.find(x => x.type === 'm'); let a = fd ? num(r.data[fd.k]) : 0; if (!a && f.items) a = sum(r.items || [], it => num(it.meters || it.qty) * num(it.price)); return r2(a); };

/* ---------- صلاحيات التوقيع ---------- */
function canSignRole(u, role, r) {
  if (!u) return false;
  if (u.role === 'owner') return true;
  return (u.approvalRoles || []).some(a => a.role === role && (!a.branches.length || a.branches.includes(r.branch)));
}
function pendingRoles(r) { const f = formDef(r.formKey); return f ? PATHS[f.path].filter(x => !(r.approvals || {})[x]) : []; }
function pendingForMe() {
  const u = me(); if (!u) return [];
  return S.requests.filter(r => r.status === 'pending' && pendingRoles(r).some(role => role !== 'EMP' && canSignRole(u, role, r) && (u.role !== 'owner' || true)));
}
function canRaise(u, key) { return u && (!u.allowedForms || !u.allowedForms.length || u.allowedForms.includes(key) || u.role === 'owner'); }

/* ---------- صفحة رفع نموذج ---------- */
route('forms', () => {
  guard('forms'); setTitle('رفع نموذج');
  const u = me(), q = CUR.q.get('s') || '';
  view().innerHTML = `<div class="toolbar"><input type="search" id="fm-s" placeholder="ابحث عن نموذج (107 نموذج)" value="${esc(q)}"></div><div id="fm-list"></div>`;
  const draw = () => {
    const s = $('#fm-s').value.trim();
    $('#fm-list').innerHTML = FORM_CATS.map(([code, cat]) => { const fs = FORMS.filter(f => f.code === code && canRaise(u, f.key) && (!s || smartMatch(f.name + ' ' + f.key, s))); return fs.length ? `<div class="card"><h3>${esc(cat)} <small class="muted">(${fs.length})</small></h3><div class="form-tiles">${fs.map(f => `<a class="ftile" href="#/form/${f.key}"><b>${esc(f.name)}</b><small>${esc(f.key)} · ${esc(f.path)}${f.items ? ' · +أصناف' : ''}${f.post ? ' · +ترحيل' : ''}</small></a>`).join('')}</div></div>` : ''; }).join('');
  };
  $('#fm-s').oninput = debounce(draw, 150); draw();
});
route('form', (key, rid) => {
  guard('forms');
  const f = formDef(key); if (!f) return go('#/forms');
  if (!canRaise(me(), key)) throw new Error('غير مسموح لك رفع هذا النموذج');
  setTitle(f.name);
  const pre = PREFILL[key] || {}; delete PREFILL[key];
  const R = { data: { ...(pre.data || {}) }, items: pre.items || [], attachments: [], sigs: {} };
  const items = f.items;
  const fieldHtml = fd => {
    const v = R.data[fd.k] ?? '', n = `name="${fd.k}"`;
    switch (fd.type) {
      case 'ta': return fld(fd.label, `<textarea ${n} rows="3">${esc(v)}</textarea>`, 'wide');
      case 'n': return fld(fd.label, `<input type="number" step="0.01" ${n} value="${esc(v)}">`);
      case 'm': return fld(fd.label + ' (ر.س)', `<input type="number" step="0.01" ${n} value="${esc(v)}">`);
      case 'd': return fld(fd.label, `<input type="date" ${n} value="${esc(v)}">`);
      case 'tm': return fld(fd.label, `<input type="time" ${n} value="${esc(v)}">`);
      case 'mo': return fld(fd.label, `<input type="month" ${n} value="${esc(v || monthOf(today()))}">`);
      case 's': return fld(fd.label, `<select ${n}>${opt('', '— اختر —', v)}${fd.opts.map(o => opt(o, o, v)).join('')}</select>`);
      case 'r': return fld(fd.label, `<select ${n}>${opt('', '—', v)}${[5, 4, 3, 2, 1].map(x => opt(x, '★'.repeat(x) + ' (' + x + ')', v)).join('')}</select>`);
      case 'emp': return fld(fd.label, `<input ${n} list="dl-emp" value="${esc(v)}" placeholder="اكتب اسم الموظف">`);
      case 'cust': return fld(fd.label, `<input ${n} list="dl-cust" value="${esc(v)}">`);
      case 'supp': return fld(fd.label, `<input ${n} list="dl-supp" value="${esc(v)}">`);
      case 'item': return fld(fd.label, `<input ${n} list="dl-items" value="${esc(v)}">`);
      case 'br': return fld(fd.label, `<select ${n}>${S.branches.map(b => opt(b.name, b.name, v)).join('')}</select>`);
      case 'acc': return fld(fd.label, `<select ${n}>${accOptions(v, a => /^[567]/.test(a.code) || isCashAcc(a.code) || [L('custody'), L('empAdv')].includes(a.code))}</select>`);
      case 'sig': return `<div class="fld wide"><span>${esc(fd.label)} (ارسم داخل المربع)</span><div class="sig-in" data-k="${fd.k}"></div></div>`;
      default: return fld(fd.label, `<input ${n} value="${esc(v)}">`);
    }
  };
  view().innerHTML = `<div class="toolbar"><a class="btn" href="#/forms">→ النماذج</a>${badge(f.key + ' · مسار ' + f.path)}<span class="muted small">${PATHS[f.path].map(x => APPROVAL_ROLES[x]).join(' ← ')}</span></div>
    <div class="card"><div class="form-grid" id="ff">${fld('الفرع', `<select name="_branch">${branchOptions(pre.branch || defaultBranch())}</select>`)}${f.fields.map(fieldHtml).join('')}</div></div>
    ${items ? `<div class="card"><h3>الأصناف</h3><div id="fi"></div><button class="btn sm" id="fi-add">+ سطر</button>${itemDatalist()}</div>` : ''}
    <div class="card"><h3>المرفقات (صور تُضغط تلقائياً أو PDF حتى 3 ميجا)</h3><input type="file" id="fa" multiple accept="image/*,application/pdf"><div id="fa-l" class="small"></div>${fld('ملاحظات للمعتمدين', '<textarea id="fnote" rows="2"></textarea>', 'wide')}</div>
    <datalist id="dl-emp">${S.employees.map(e => `<option value="${esc(e.name)}">`).join('')}</datalist><datalist id="dl-cust">${S.customers.map(c => `<option value="${esc(c.name)}">`).join('')}</datalist><datalist id="dl-supp">${S.suppliers.map(c => `<option value="${esc(c.name)}">`).join('')}</datalist>
    <div class="toolbar sticky-actions"><button class="btn primary" id="f-submit">رفع الطلب للاعتماد</button><button class="btn" id="f-prev">معاينة</button></div>`;
  $$('.sig-in').forEach(el => R.sigs[el.dataset.k] = sigPad(el, { height: 120 }));
  if (items) {
    if (!R.items.length) R.items.push({});
    const drawItems = () => {
      const sh = f.short;
      $('#fi').innerHTML = `<div class="tbl-wrap"><table class="tbl lines"><thead><tr><th>رقم الصنف</th><th>الاسم</th>${sh ? '<th>المكتوب (م)</th><th>الفعلي (م)</th><th>الفرق</th><th>النسبة</th>' : '<th>الكمية</th><th>المقاس</th><th>الأمتار</th><th>السعر</th><th>الإجمالي</th>'}<th></th></tr></thead><tbody>${R.items.map((it, i) => `<tr data-i="${i}"><td><input class="i-code" list="dl-items" value="${esc(it.code || '')}"></td><td><input class="i-name" value="${esc(it.name || '')}"></td>
        ${sh ? `<td><input class="i-written" type="number" step="0.01" value="${esc(it.written || '')}"></td><td><input class="i-actual" type="number" step="0.01" value="${esc(it.actual || '')}"></td><td class="n">${fmt(r2(num(it.written) - num(it.actual)))}</td><td class="n">${num(it.written) ? pct((num(it.written) - num(it.actual)) / num(it.written) * 100) : ''}</td>`
          : `<td><input class="i-qty" type="number" step="0.01" value="${esc(it.qty || '')}"></td><td><input class="i-size" value="${esc(it.size || '')}"></td><td><input class="i-meters" type="number" step="0.01" value="${esc(it.meters || '')}"></td><td><input class="i-price" type="number" step="0.01" value="${esc(it.price || '')}"></td><td class="n">${fmt(r2(num(it.meters || it.qty) * num(it.price)))}</td>`}<td><button class="btn sm danger i-del">×</button></td></tr>`).join('')}</tbody>
        <tfoot><tr><td colspan="2">الإجمالي</td>${sh ? `<td class="n">${fmt(sum(R.items, x => num(x.written)))}</td><td class="n">${fmt(sum(R.items, x => num(x.actual)))}</td><td class="n">${fmt(sum(R.items, x => num(x.written) - num(x.actual)))}</td><td></td>` : `<td class="n">${fmtQ(sum(R.items, x => num(x.qty)))}</td><td></td><td class="n">${fmtQ(sum(R.items, x => num(x.meters)))}</td><td></td><td class="n">${fmt(sum(R.items, x => num(x.meters || x.qty) * num(x.price)))}</td>`}<td></td></tr></tfoot></table></div>`;
      $$('#fi tr[data-i]').forEach(tr => {
        const it = R.items[+tr.dataset.i];
        $$('input', tr).forEach(inp => inp.onchange = () => {
          const k = inp.className.replace('i-', ''); it[k] = inp.value;
          if (k === 'code') { const x = itemByCode(inp.value); if (x) { it.name = x.name; it.price = x.price; it.itemId = x.id; } }
          drawItems();
        });
        $('.i-del', tr).onclick = () => { R.items.splice(+tr.dataset.i, 1); drawItems(); };
      });
    };
    drawItems(); $('#fi-add').onclick = () => { R.items.push({}); drawItems(); };
  }
  $('#fa').onchange = async e => { for (const file of e.target.files) { try { R.attachments.push(await readAttachment(file)); } catch (err) { toast(file.name + ': ' + err.message, 'err'); } } $('#fa-l').innerHTML = R.attachments.map(a => esc(a.name)).join(' · '); };
  if (f.effect === 'additem') {
    const fk = l => (f.fields.find(x => x.label === l) || {}).k, el = l => fk(l) && $(`[name="${fk(l)}"]`);
    const ci = el('رقم الصنف');
    if (ci) { ci.dir = 'ltr'; ci.insertAdjacentHTML('afterend', '<small id="ai-sum" class="muted"></small>'); ci.addEventListener('input', () => { const p = parseItemCode(ci.value); const sm = $('#ai-sum'); if (!p) { sm.textContent = ci.value.trim() ? 'ما يطابق صيغة الترميز' : ''; return; } const o = { code: ci.value }; applyItemCode(o); if (p.dept && el('القسم')) el('القسم').value = p.dept; if (o.color && el('اللون') && !el('اللون').value) el('اللون').value = o.color; if (p.kind === 'roll' && el('العرض')) el('العرض').value = p.width; if (el('الوحدة') && o.unit) el('الوحدة').value = o.unit; sm.textContent = '✔ ' + [p.dept || 'قسم ' + p.deptCode + ' غير معرّف', 'مجموعة ' + p.groupCode, p.model, p.kind === 'piece' ? szT(p.size) + ' سم · ' + p.area + ' م²' : p.kind === 'roll' ? 'عرض ' + p.width + ' م' : '', p.colorName || p.color].filter(Boolean).join(' · '); }); }
  }
  const collect = () => {
    const fd = readForm($('#ff')); const branchId = fd._branch; delete fd._branch;
    const emps = f.fields.filter(x => x.type === 'emp'); let empId = '';
    for (const x of emps) { const e = S.employees.find(e => e.name === fd[x.k]); if (e && !empId) empId = e.id; }
    const sigs = {}; for (const [k, p] of Object.entries(R.sigs)) { const d = p.data(); if (d) sigs[k] = d; }
    const lf = f.fields.find(x => x.label === 'من'), lt = f.fields.find(x => x.label === 'إلى'), ld = f.fields.find(x => x.label === 'عدد الأيام');
    if (lf && lt && ld && fd[lf.k] && fd[lt.k] && !fd[ld.k]) fd[ld.k] = daysBetween(fd[lf.k], fd[lt.k]) + 1;
    const bk = f.fields.find(x => x.label === 'رصيد الدفتر'), ac = f.fields.find(x => x.label === 'النقد الفعلي'), df = f.fields.find(x => x.label === 'الفرق');
    if (bk && ac && df) fd[df.k] = r2(num(fd[ac.k]) - num(fd[bk.k]));
    return { id: uid(), formKey: f.key, title: f.name, cat: f.cat, branch: branchId, createdBy: SESSION.userId, createdAt: new Date().toISOString(), data: { ...fd, ...sigs }, empId, items: items ? R.items.filter(x => x.code || x.name) : [], attachments: R.attachments, approvals: {}, notes: [], timeline: [], status: 'pending', refId: pre.refId || '' };
  };
  $('#f-prev').onclick = () => { const r = collect(); r.no = '(معاينة)'; showOutput(f.name, requestPaper(r)); };
  $('#f-submit').onclick = () => {
    try {
      const r = collect();
      if (f.fields.some(x => x.type === 'emp') && !Object.values(r.data).some(Boolean)) throw new Error('عبّ بيانات النموذج');
      r.no = nextNo(f.key);
      const note = $('#fnote').value.trim(); if (note) r.notes.push({ by: me().name, at: new Date().toISOString(), text: note });
      r.timeline.push({ at: new Date().toISOString(), by: me().name, action: 'رفع الطلب' });
      S.requests.push(r); logAct('رفع نموذج', r.no + ' ' + f.name, r.id); commit();
      toast('تم رفع الطلب ' + r.no); go('#/request/' + r.id);
    } catch (e) { toast(e.message, 'err'); }
  };
});
const PREFILL = {};
function openInstallForm(inst) {
  const f = FORMS.find(x => x.effect === 'install'); const c = cust(inst.customerId) || {};
  const val = { 'العميل': c.name || '', 'الجوال': c.phone || '', 'العنوان': inst.address || '', 'تاريخ التركيب': inst.date, 'الفترة': inst.period, 'الفنيون': (inst.techs || []).map(t => (emp(t) || {}).name).join('، '), 'الأمتار المركبة': inst.meters, 'رقم بيان البيع / الأمر': (doc(inst.refId) || {}).no || inst.no };
  const data = {}; for (const fd of f.fields) if (val[fd.label] != null) data[fd.k] = val[fd.label];
  PREFILL[f.key] = { data, branch: inst.branch, refId: inst.id };
  go('#/form/' + f.key);
}

/* ---------- عرض الطلب والاعتماد ---------- */
route('request', id => {
  guard('forms');
  const r = S.requests.find(x => x.id === id); if (!r) return go('#/requests');
  const f = formDef(r.formKey) || { path: 'ONE', fields: [], name: r.title };
  setTitle(r.title + ' ' + r.no);
  const u = me(), pend = pendingRoles(r);
  const mySign = r.status === 'pending' ? pend.filter(role => role === 'EMP' || canSignRole(u, role, r)) : [];
  const acts = [];
  if (mySign.length) acts.push(['sign', 'توقيع / اعتماد', 'primary'], ['reject', 'رفض', 'danger']);
  if (r.status === 'approved' && f.post && !r.posted && can('accounting')) acts.push(['post', 'ترحيل محاسبي', 'primary']);
  if (r.status === 'approved' && f.effect === 'additem' && !r.itemAdded && can('inventory')) acts.push(['additem', 'إضافة الصنف للنظام', 'primary']);
  if (r.status === 'pending' && (r.createdBy === u.id || isOwner(u))) acts.push(['withdraw', 'سحب الطلب']);
  view().innerHTML = `<div class="toolbar"><a class="btn" href="#/requests">→ سجل النماذج</a>${statusBadge(r.status)}<button class="btn" data-a="out">🖨 طباعة / PDF / Excel / واتساب</button>${acts.map(([a, l, c]) => `<button class="btn ${c || ''}" data-a="${a}">${esc(l)}</button>`).join('')}</div>
    ${r.posted ? `<div class="alert info">مرحّل محاسبياً بالقيد ${esc(r.posted.no)}</div>` : ''}
    <div class="card"><h3>مسار الاعتماد</h3><div class="steps">${PATHS[f.path].map(role => { const a = (r.approvals || {})[role]; return `<div class="step ${a ? 'done' : ''}"><b>${esc(APPROVAL_ROLES[role])}</b>${a ? `<small>${esc(a.name)}${a.onBehalfOf ? ' (نيابةً عن ' + esc(a.onBehalfOf) + ')' : ''}<br>${esc(a.at.replace('T', ' ').slice(0, 16))}</small>` : '<small class="muted">بانتظار التوقيع</small>'}</div>`; }).join('')}</div></div>
    <div class="card doc-preview">${requestPaper(r)}</div>
    <div class="grid2"><div class="card"><h3>الملاحظات</h3><ul class="timeline">${(r.notes || []).map(n => `<li><b>${esc(n.by)}</b> <small>${esc(n.at.replace('T', ' ').slice(0, 16))}</small><br>${esc(n.text)}</li>`).join('') || '<li class="muted">لا يوجد</li>'}</ul><div class="row"><input id="rq-note" placeholder="أضف ملاحظة"><button class="btn sm" id="rq-addnote">إضافة</button></div></div>
    <div class="card"><h3>السجل الزمني</h3><ul class="timeline">${(r.timeline || []).map(t => `<li><b>${esc(t.action)}</b> — ${esc(t.by)} <small>${esc(t.at.replace('T', ' ').slice(0, 16))}</small>${t.note ? '<br>' + esc(t.note) : ''}</li>`).join('')}</ul>
    <h4>المرفقات</h4>${(r.attachments || []).map((a, i) => `<a class="btn sm" href="#" data-att="${i}">${esc(a.name)}</a>`).join(' ') || '<span class="muted">لا يوجد</span>'}</div></div>`;
  $$('[data-att]').forEach(b => b.onclick = e => { e.preventDefault(); const a = r.attachments[+b.dataset.att]; fetch(a.data).then(x => x.blob()).then(bl => window.open(URL.createObjectURL(bl), '_blank')); });
  $('#rq-addnote').onclick = () => { const t = $('#rq-note').value.trim(); if (!t) return; r.notes.push({ by: u.name, at: new Date().toISOString(), text: t }); r.timeline.push({ at: new Date().toISOString(), by: u.name, action: 'ملاحظة' }); commit(); ROUTES.request(id); };
  $$('[data-a]', view()).forEach(b => b.onclick = async () => {
    try {
      const a = b.dataset.a;
      if (a === 'out') return showOutput(r.title + ' ' + r.no, requestPaper(r), { fileName: r.no });
      if (a === 'sign') return signRequest(r, mySign);
      if (a === 'reject') { const n = await promptBox('رفض الطلب', 'سبب الرفض'); if (n == null) return; const signer = await pickSigner(r, mySign.filter(x => x !== 'EMP'), 'رفض'); if (!signer) return; r.status = 'rejected'; r.rejection = { by: signer.u.name, role: signer.role, at: new Date().toISOString(), note: n }; r.timeline.push({ at: new Date().toISOString(), by: signer.u.name, action: 'رفض (' + APPROVAL_ROLES[signer.role] + ')', note: n }); logAct('رفض نموذج', r.no, r.id); commit(); return ROUTES.request(id); }
      if (a === 'withdraw') { if (!(await confirmBox('سحب الطلب؟'))) return; r.status = 'rejected'; r.timeline.push({ at: new Date().toISOString(), by: u.name, action: 'سحب الطلب' }); commit(); return ROUTES.request(id); }
      if (a === 'post') return postRequest(r);
      if (a === 'additem') return addItemFromRequest(r);
    } catch (e) { toast(e.message, 'err'); }
  });
});
/** اختيار الموقّع: نفسه أو نيابةً عن مستخدم مسموح بإدخال رقمه السري */
async function pickSigner(r, roles, verb = 'توقيع') {
  const u = me();
  const others = S.users.filter(x => x.id !== u.id && x.active !== false && roles.some(role => canSignRole(x, role, r)));
  return modal(verb + ' الطلب ' + r.no, `${fld('الدور', `<select id="sg-r">${roles.map(x => opt(x, APPROVAL_ROLES[x])).join('')}</select>`)}
    ${fld('التوقيع بواسطة', `<select id="sg-u">${opt(u.id, u.name + ' (أنا)')}${others.map(x => opt(x.id, 'نيابةً عن: ' + x.name)).join('')}</select>`)}
    ${fld('الرقم السري لصاحب التوقيع', '<input id="sg-p" type="password" inputmode="numeric" autocomplete="off">')}`, {
    actions: [{ label: 'متابعة', cls: 'primary', onClick: async ov => { const role = $('#sg-r', ov).value, x = S.users.find(y => y.id === $('#sg-u', ov).value); if (!canSignRole(x, role, r)) throw new Error('المستخدم غير مخوّل لهذا الدور في هذا الفرع'); if (!(await checkPin(x, $('#sg-p', ov).value))) throw new Error('الرقم السري غير صحيح'); return { u: x, role, behalf: x.id !== u.id }; } }, { label: 'إلغاء', value: null }]
  });
}
async function signRequest(r, roles) {
  const u = me();
  if (roles.length === 1 && roles[0] === 'EMP' || (roles.includes('EMP') && !roles.some(x => x !== 'EMP'))) return signEmployee(r);
  const nonEmp = roles.filter(x => x !== 'EMP');
  const s = await pickSigner(r, nonEmp); if (!s) return;
  let sig = s.u.signature;
  const res = await modal('اعتماد — ' + APPROVAL_ROLES[s.role], `${sig ? `<p>سيُستخدم التوقيع المحفوظ لـ ${esc(s.u.name)}:</p><img class="sig-prev" src="${esc(sig)}" alt="">` : '<p>ما فيه توقيع محفوظ — ارسمه الآن:</p><div id="sg-pad"></div>'}${fld('ملاحظة (اختياري)', '<input id="sg-n">')}${roles.includes('EMP') ? '<p class="muted small">توقيع الموظف يُؤخذ بزر مستقل.</p>' : ''}`, {
    onOpen: ov => { if (!sig) ov._pad = sigPad($('#sg-pad', ov)); },
    actions: [{ label: 'اعتماد', cls: 'primary', onClick: ov => { if (!sig) { sig = ov._pad.data(); if (!sig) throw new Error('ارسم التوقيع'); if (s.u.id === u.id) u.signature = sig; } return { note: $('#sg-n', ov).value }; } }, { label: 'إلغاء', value: null }]
  });
  if (!res) return;
  applySignature(r, s.role, { userId: s.u.id, name: s.u.name, sig, note: res.note, onBehalfOf: s.behalf ? s.u.name : '', by: u.name });
  if (s.behalf) logAct('توقيع نيابةً', 'وقّع ' + u.name + ' نيابةً عن ' + s.u.name + ' — ' + r.no, r.id);
  commit(); toast('تم التوقيع'); ROUTES.request(r.id);
}
async function signEmployee(r) {
  const e = emp(r.empId);
  const res = await modal('توقيع الموظف', `<p>يوقّع الموظف ${esc(e ? e.name : '')} بنفسه داخل المربع:</p><div id="sg-pad"></div>`, { onOpen: ov => ov._pad = sigPad($('#sg-pad', ov)), actions: [{ label: 'حفظ التوقيع', cls: 'primary', onClick: ov => { const d = ov._pad.data(); if (!d) throw new Error('ارسم التوقيع'); return d; } }, { label: 'إلغاء', value: null }] });
  if (!res) return;
  applySignature(r, 'EMP', { userId: '', name: e ? e.name : 'الموظف', sig: res, note: 'أُخذ بحضور ' + me().name, by: me().name });
  commit(); ROUTES.request(r.id);
}
function applySignature(r, role, a) {
  r.approvals = r.approvals || {};
  r.approvals[role] = { ...a, at: new Date().toISOString() };
  r.timeline.push({ at: new Date().toISOString(), by: a.onBehalfOf ? a.by + ' نيابةً عن ' + a.onBehalfOf : a.by, action: 'توقيع ' + APPROVAL_ROLES[role], note: a.note });
  logAct('اعتماد نموذج', r.no + ' — ' + APPROVAL_ROLES[role], r.id);
  if (!pendingRoles(r).length) { r.status = 'approved'; r.approvedAt = new Date().toISOString(); r.timeline.push({ at: r.approvedAt, by: 'النظام', action: 'معتمد نهائياً' }); applyEffects(r); }
}
/** الأثر بعد الاعتماد */
function applyEffects(r) {
  const f = formDef(r.formKey); if (!f || r.effectsApplied) return;
  try {
    if (f.effect === 'leave' && r.empId) addLeave({ id: uid(), empId: r.empId, type: fval(r, 'نوع الإجازة') || 'سنوية', from: fval(r, 'من'), to: fval(r, 'إلى'), requestNo: r.no });
    if ((f.effect === 'loan' || f.effect === 'advance') && r.empId) addLoan({ id: uid(), empId: r.empId, kind: f.effect === 'loan' ? 'سلفة' : 'راتب مقدم', amount: num(fval(r, 'المبلغ')), installments: num(fval(r, 'عدد الأقساط')) || 1, startMonth: fval(r, 'بداية الخصم') || monthOf(today()), method: 'cash', date: today(), requestNo: r.no });
    if (f.effect === 'overtime' && r.empId) addOvertime({ id: uid(), empId: r.empId, month: fval(r, 'الشهر') || monthOf(today()), hours: num(fval(r, 'عدد الساعات')), requestNo: r.no });
    r.effectsApplied = true;
  } catch (e) { toast('تعذّر تطبيق الأثر: ' + e.message, 'err'); }
}
async function postRequest(r) {
  const f = formDef(r.formKey);
  const amtDef = reqAmount(r), bandK = f.fields.find(x => x.type === 'acc');
  const res = await modal('ترحيل محاسبي — ' + r.no, `<div class="form-grid">${fld('التاريخ', `<input type="date" id="pp-d" value="${today()}">`)}${fld('المبلغ', `<input type="number" step="0.01" id="pp-a" value="${amtDef}">`)}
    ${fld('الحساب المدين', `<select id="pp-dr">${accOptions(bandK ? r.data[bandK.k] : (r.formKey === 'FI07' ? branchCash(r.branch) : L('miscExp')))}</select>`)}${fld('الحساب الدائن', `<select id="pp-cr">${accOptions(r.formKey === 'FI07' ? L('otherRev') : branchCash(r.branch))}</select>`)}
    ${fld('شامل الضريبة', '<input type="checkbox" id="pp-v">', 'chk')}</div>`, {
    actions: [{ label: 'ترحيل', cls: 'primary', onClick: ov => {
      const a = num($('#pp-a', ov).value), dr = $('#pp-dr', ov).value, cr = $('#pp-cr', ov).value, vatIn = $('#pp-v', ov).checked;
      if (a <= 0) throw new Error('المبلغ غير صحيح'); if (dr === cr) throw new Error('المدين والدائن نفس الحساب');
      const net = vatIn ? r2(a / (1 + vatRate())) : a;
      const lines = vatIn ? [{ acc: dr, dr: net, party: r.empId }, { acc: L('vatIn'), dr: r2(a - net) }, { acc: cr, cr: a }] : [{ acc: dr, dr: a, party: r.empId }, { acc: cr, cr: a }];
      const j = postJE({ date: $('#pp-d', ov).value, memo: r.title + ' ' + r.no, ref: r.no, refType: 'req', refId: r.id, branch: r.branch, lines });
      r.posted = { jeId: j.id, no: j.no, at: new Date().toISOString(), amount: a, dr, cr };
      r.timeline.push({ at: new Date().toISOString(), by: me().name, action: 'ترحيل محاسبي ' + j.no });
      logAct('ترحيل نموذج', r.no + ' — ' + j.no, r.id); commit(); return true;
    } }, { label: 'إلغاء', value: null }]
  });
  if (res) ROUTES.request(r.id);
}
async function addItemFromRequest(r) {
  const code = fval(r, 'رقم الصنف'); if (!code) throw new Error('رقم الصنف فاضي');
  if (itemByCode(code)) throw new Error('رقم الصنف موجود مسبقاً');
  const sp = S.suppliers.find(s => s.name === fval(r, 'المورد'));
  const nit = { id: uid(), code, name: fval(r, 'اسم الصنف'), dept: fval(r, 'القسم') || DEPTS[0], color: fval(r, 'اللون'), origin: fval(r, 'المنشأ'), width: num(fval(r, 'العرض')), unit: fval(r, 'الوحدة') || 'م طولي', price: num(fval(r, 'سعر البيع')), supplierId: sp ? sp.id : '', cost: 0, web: true, active: true };
  applyItemCode(nit); prodFillNew(nit); nit.createdAt = nit.createdAt || new Date().toISOString(); S.items.push(nit);
  r.itemAdded = true; r.timeline.push({ at: new Date().toISOString(), by: me().name, action: 'إضافة الصنف للنظام' });
  logAct('إضافة صنف من نموذج', code + ' ' + r.no); commit(); toast('تمت إضافة الصنف'); ROUTES.request(r.id);
}
/** تقرير المصروفات: يجمع سندات الصرف والصرف النقدي لنفس الفرع داخل فترته */
function expenseLines(r) {
  const from = fval(r, 'من') || '0000', to = fval(r, 'إلى') || '9999';
  const a = docsOf('pv', d => live(d) && d.branch === r.branch && d.date >= from && d.date <= to && d.partyType === 'account').map(d => ({ no: d.no, date: d.date, src: 'سند صرف', item: accName(d.acc), memo: d.memo, amount: num(d.amount) }));
  const b = S.requests.filter(x => ['FI05', 'FI06'].includes(x.formKey) && x.branch === r.branch && x.status === 'approved' && x.createdAt.slice(0, 10) >= from && x.createdAt.slice(0, 10) <= to).map(x => ({ no: x.no, date: x.createdAt.slice(0, 10), src: x.title, item: accName(fval(x, 'البند')), memo: fval(x, 'البيان'), amount: num(fval(x, 'المبلغ')) }));
  return a.concat(b).sort(by(x => x.date));
}
function requestPaper(r) {
  const f = formDef(r.formKey) || { fields: [], path: 'ONE' };
  const meta = [['رقم الطلب', r.no], ['التاريخ', (r.createdAt || '').replace('T', ' ').slice(0, 16)], ['الفرع', branchName(r.branch) !== '—' ? branchName(r.branch) : (r.branchName || '—')], ['مقدم الطلب', userName(r.createdBy) !== '—' ? userName(r.createdBy) : (r.createdByName || '')], ['الحالة', { pending: 'قيد الاعتماد', approved: 'معتمد', rejected: 'مرفوض', archived: 'مؤرشف' }[r.status]]];
  let body = metaGrid(meta);
  const flds = f.fields.filter(x => x.type !== 'sig' && r.data[x.k] !== undefined && r.data[x.k] !== '');
  body += `<div class="fgrid">${flds.map(x => { let v = r.data[x.k]; if (x.type === 'm') v = money(v); if (x.type === 'r') v = '★'.repeat(+v) + ' (' + v + '/5)'; if (x.type === 'acc') v = accLabel(v); return `<div class="field-row ${x.type === 'ta' ? 'wide' : ''}"><span>${esc(x.label)}</span><b>${esc(v)}</b></div>`; }).join('')}</div>`;
  if (r.legacyText) body += `<div class="field-row wide"><span>المحتوى المستورد</span><b class="pre">${esc(r.legacyText)}</b></div>`;
  if ((r.items || []).length) {
    body += f.short ? table([{ k: 'code', t: 'رقم الصنف' }, { k: 'name', t: 'الصنف' }, { k: 'written', t: 'المكتوب', f: 'num' }, { k: 'actual', t: 'الفعلي', f: 'num' }, { k: 'diff', t: 'الفرق', f: 'num', v: x => r2(num(x.written) - num(x.actual)) }, { k: 'p', t: 'النسبة', f: 'pct', v: x => num(x.written) ? (num(x.written) - num(x.actual)) / num(x.written) * 100 : 0 }], r.items, { total: { written: sum(r.items, x => num(x.written)), actual: sum(r.items, x => num(x.actual)), diff: sum(r.items, x => num(x.written) - num(x.actual)) } })
      : table([{ k: 'code', t: 'رقم الصنف' }, { k: 'name', t: 'الصنف' }, { k: 'qty', t: 'الكمية', f: 'num' }, { k: 'size', t: 'المقاس' }, { k: 'meters', t: 'الأمتار', f: 'num' }, { k: 'price', t: 'السعر', f: 'money' }, { k: 't', t: 'الإجمالي', f: 'money', v: x => r2(num(x.meters || x.qty) * num(x.price)) }], r.items, { total: { qty: sum(r.items, x => num(x.qty)), meters: sum(r.items, x => num(x.meters)), t: sum(r.items, x => num(x.meters || x.qty) * num(x.price)) } });
  }
  if (f.effect === 'exp') { const ls = expenseLines(r); body += '<h4>المصروفات خلال الفترة (تجميع تلقائي)</h4>' + table([{ k: 'date', t: 'التاريخ' }, { k: 'no', t: 'المستند' }, { k: 'src', t: 'المصدر' }, { k: 'item', t: 'البند' }, { k: 'memo', t: 'البيان' }, { k: 'amount', t: 'المبلغ', f: 'money' }], ls, { total: { amount: sum(ls, 'amount') } }); }
  const csigs = f.fields.filter(x => x.type === 'sig' && r.data[x.k]);
  if (csigs.length) body += `<div class="sigs">${csigs.map(x => `<div class="sig"><img src="${esc(r.data[x.k])}" alt=""><b>${esc(x.label)}</b></div>`).join('')}</div>`;
  if (r.status === 'rejected' && r.rejection) body += `<p class="notes bad">مرفوض من ${esc(r.rejection.by)}: ${esc(r.rejection.note)}</p>`;
  if (r.posted) body += `<p class="notes">مرحّل بالقيد ${esc(r.posted.no)}: مدين ${esc(accLabel(r.posted.dr))} / دائن ${esc(accLabel(r.posted.cr))} — ${money(r.posted.amount)}</p>`;
  const sigs = PATHS[f.path].map(role => { const a = (r.approvals || {})[role]; return { role: APPROVAL_ROLES[role], name: a ? a.name + (a.onBehalfOf ? ' (وقّع ' + a.by + ' نيابةً)' : '') : '', img: a && a.sig, at: a ? a.at.replace('T', ' ').slice(0, 16) : '', note: a && a.note, stamp: role === 'GM' }; });
  return paper(r.title, body, { sigs, by: userName(r.createdBy) !== '—' ? userName(r.createdBy) : r.createdByName });
}

/* ---------- سجل النماذج (منشئ تقارير) والموافقات ---------- */
route('requests', () => {
  guard('forms'); setTitle('سجل النماذج');
  const q = CUR.q, F = k => q.get(k) || '';
  const u = me();
  let rows = S.requests.filter(r => (!F('cat') || r.cat === F('cat')) && (!F('form') || r.formKey === F('form')) && (!F('st') || r.status === F('st')) && (!F('b') || r.branch === F('b')) && (!F('by') || r.createdBy === F('by')) && (!F('mine') || r.createdBy === u.id)
    && (!F('from') || r.createdAt.slice(0, 10) >= F('from')) && (!F('to') || r.createdAt.slice(0, 10) <= F('to')) && (!F('s') || (r.no + ' ' + r.title + ' ' + JSON.stringify(r.data) + ' ' + JSON.stringify(r.items || []) + ' ' + (r.legacyText || '')).includes(F('s'))));
  rows = rows.sort(by(r => r.createdAt, true));
  const cols = [{ k: 'no', t: 'الرقم' }, { k: 'title', t: 'النموذج' }, { k: 'cat', t: 'القسم' }, { k: 'b', t: 'الفرع', v: r => branchName(r.branch) }, { k: 'u', t: 'المنشئ', v: r => userName(r.createdBy) !== '—' ? userName(r.createdBy) : r.createdByName || '' }, { k: 'd', t: 'التاريخ', v: r => r.createdAt.slice(0, 10) }, { k: 'a', t: 'المبلغ', f: 'money', v: reqAmount }, { k: 's', t: 'الحالة', f: 'html', v: r => statusBadge(r.status) }];
  view().innerHTML = `<div class="card"><div class="form-grid filters">${fld('القسم', `<select id="q-cat">${opt('', 'الكل', F('cat'))}${FORM_CATS.map(c => opt(c[1], c[1], F('cat'))).join('')}</select>`)}${fld('النوع', `<select id="q-form">${opt('', 'الكل', F('form'))}${FORMS.map(f => opt(f.key, f.name, F('form'))).join('')}</select>`)}
    ${fld('الحالة', `<select id="q-st">${opt('', 'الكل', F('st'))}${[['pending', 'قيد الاعتماد'], ['approved', 'معتمد'], ['rejected', 'مرفوض'], ['archived', 'مؤرشف']].map(([k, v]) => opt(k, v, F('st'))).join('')}</select>`)}${fld('الفرع', `<select id="q-b">${branchOptions(F('b'), true)}</select>`)}
    ${fld('المنشئ', `<select id="q-by">${opt('', 'الكل', F('by'))}${userOptions(F('by'))}</select>`)}${fld('من', `<input type="date" id="q-from" value="${F('from')}">`)}${fld('إلى', `<input type="date" id="q-to" value="${F('to')}">`)}
    ${fld('بحث داخل المحتوى', `<input id="q-s" value="${esc(F('s'))}">`)}${fld('طلباتي فقط', `<input type="checkbox" id="q-mine" ${F('mine') ? 'checked' : ''}>`, 'chk')}</div>
    <button class="btn primary" id="q-go">تطبيق</button> <button class="btn" id="q-out">طباعة / تصدير</button></div>
    ${kpis([{ t: 'العدد', v: rows.length }, { t: 'الإجمالي', v: money(sum(rows, reqAmount)) }, { t: 'معتمد', v: rows.filter(r => r.status === 'approved').length }, { t: 'قيد الاعتماد', v: rows.filter(r => r.status === 'pending').length }])}
    <div class="card">${table(cols, rows, { onRow: 1 })}</div>`;
  bindRows(view(), rows, r => go('#/request/' + r.id));
  $('#q-go').onclick = () => { const p = new URLSearchParams(); ['cat', 'form', 'st', 'b', 'by', 'from', 'to', 's'].forEach(k => { const v = $('#q-' + k).value; if (v) p.set(k, v); }); if ($('#q-mine').checked) p.set('mine', 1); go('#/requests?' + p); };
  $('#q-out').onclick = () => showOutput('سجل النماذج', paper('سجل النماذج', kpis([{ t: 'العدد', v: rows.length }, { t: 'الإجمالي', v: money(sum(rows, reqAmount)) }]) + table(cols.filter(c => c.f !== 'html').concat([{ k: 'st', t: 'الحالة', v: r => ({ pending: 'قيد الاعتماد', approved: 'معتمد', rejected: 'مرفوض', archived: 'مؤرشف' })[r.status] }]), rows, { total: { a: sum(rows, reqAmount) } })));
});
route('approvals', () => {
  guard('forms'); setTitle('الموافقات المطلوبة مني');
  const rows = pendingForMe().sort(by(r => r.createdAt));
  view().innerHTML = `<div class="card">${table([{ k: 'no', t: 'الرقم' }, { k: 'title', t: 'النموذج' }, { k: 'b', t: 'الفرع', v: r => branchName(r.branch) }, { k: 'u', t: 'المنشئ', v: r => userName(r.createdBy) }, { k: 'age', t: 'العمر (يوم)', f: 'num', v: r => daysBetween(r.createdAt.slice(0, 10), today()) }, { k: 'p', t: 'بانتظار', v: r => pendingRoles(r).map(x => APPROVAL_ROLES[x]).join('، ') }, { k: 'a', t: 'المبلغ', f: 'money', v: reqAmount }], rows, { onRow: 1, empty: 'ما عليك شيء معلق 👍' })}</div>`;
  bindRows(view(), rows, r => go('#/request/' + r.id));
});

/* ---------- استيراد النظام السابق ---------- */
function importLegacy(data) {
  if (!data || data.type !== 'tadhamon-forms-import') throw new Error('نوع الملف لازم يكون tadhamon-forms-import');
  const res = { branches: 0, employees: 0, requests: 0, dup: 0 };
  for (const b of data.branches || []) {
    if (!b.name || S.branches.some(x => x.name === b.name)) continue;
    const nb = { id: uid(), code: b.code || '', name: b.name, city: b.city || '' }; S.branches.push(nb); ensureBranchCash(nb, S.branches.length - 1); res.branches++;
  }
  for (const e of data.employees || []) {
    if (!e.name || S.employees.some(x => x.name === e.name)) continue;
    const br = S.branches.find(x => x.name === e.branch || x.id === e.branch);
    S.employees.push({ id: uid(), no: e.no || nextNo('E', 4), name: e.name, job: e.job || e.title || '', branch: br ? br.id : defaultBranch(), phone: e.phone || '', hireDate: e.hireDate || today(), contractEnd: e.contractEnd || '', salary: num(e.salary), housing: num(e.housing), transport: num(e.transport), annualLeave: num(e.annualLeave) || 21, active: e.active !== false });
    res.employees++;
  }
  const maxNo = {};
  for (const r of data.requests || []) {
    const f = FORMS.find(x => x.key === r.formKey || x.name === r.type || x.name === r.formName || x.name === r.title);
    const key = f ? f.key : 'AD01';
    const no = String(r.no || r.number || '');
    if (!no || S.requests.some(x => x.no === no && x.formKey === key) || S.requests.some(x => x.legacyNo === no && x.formKey === key)) { res.dup++; continue; }
    const br = S.branches.find(x => x.name === r.branch || x.id === r.branch);
    const ff = f || formDef('AD01');
    const dataOut = {}; let legacy = '';
    const src = r.data || r.fields || {};
    for (const [k, v] of Object.entries(src)) { if (/pass|pin|password/i.test(k)) continue; const fd = ff.fields.find(x => x.label === k); if (fd) dataOut[fd.k] = v; else legacy += k + ': ' + (typeof v === 'object' ? JSON.stringify(v) : v) + '\n'; }
    S.requests.push({ id: uid(), formKey: key, title: ff.name, cat: ff.cat, no: /^\D/.test(no) ? no : key + '-' + no.padStart(5, '0'), legacyNo: no, branch: br ? br.id : '', branchName: r.branch || '', createdBy: '', createdByName: r.createdBy || r.user || '', createdAt: (r.createdAt || r.date || today()).length === 10 ? (r.createdAt || r.date || today()) + 'T09:00:00.000Z' : (r.createdAt || r.date), data: dataOut, legacyText: legacy.trim(), items: (r.items || []).map(x => ({ code: x.code || x['رقم الصنف'] || '', name: x.name || x['الاسم'] || '', qty: x.qty || x['الكمية'] || '', size: x.size || x['المقاس'] || '', meters: x.meters || x['الأمتار'] || '', price: x.price || x['السعر'] || '' })), attachments: [], approvals: {}, notes: [], timeline: [{ at: new Date().toISOString(), by: 'استيراد', action: 'مستورد من النظام السابق (الحالة الأصلية: ' + (r.status || '—') + ')' }], status: 'archived', imported: true });
    const n = parseInt(no.replace(/\D/g, ''), 10); if (n) maxNo[key] = Math.max(maxNo[key] || 0, n);
    res.requests++;
  }
  for (const [k, n] of Object.entries(maxNo)) S.seq[k] = Math.max(S.seq[k] || 0, n);
  logAct('استيراد النظام السابق', JSON.stringify(res));
  return res;
}
