/* =====================================================================
   الأنظمة المتكاملة (16 نظاماً) — مصدر واحد للشريط الجانبي ولوحة كل نظام
   كل نظام مقسّم: ⚙ التهيئة · 📥 المدخلات · 🔄 العمليات · 📊 التقارير · 🔗 أنظمة مرتبطة
   - الشريط الأخضر ولوحة النظام يُبنيان من نفس التعريف، فأي رابط في الشريط موجود في اللوحة
   - العنصر: [الرابط، الأيقونة، الاسم، الصلاحية؟] والصلاحية نص وحدة أو دالة
   - التقارير: أقسام مركز التقارير + مرشّح على العنوان، وتُجمَّع داخل النظام في مجموعات فرعية
   ===================================================================== */
const sysMonth = () => today().slice(0, 8) + '01';
const sysSales = (f, t) => r2(sum(docsOf('inv', d => live(d) && d.date >= f && d.date <= t), d => docTotals(d).total));
const sysSafe = f => { try { return f(); } catch { return '—'; } };
const SYS_SEC = [['setup', '⚙', 'التهيئة'], ['input', '📥', 'المدخلات'], ['ops', '🔄', 'العمليات']];
const TRE_RE = /صندوق|الصناديق|بنك|البنوك|البنكية|سندات|مدى|تابي|تمارا|العهد|النقدي|النقدية/, AST_RE = /الأصول|الإهلاك/;
const SYSGRP = (n, ic, re, cat) => ({ n, ic, re, cat });
const SYSTEMS = [
  { id: 'sales', t: 'المبيعات', ic: '🛒', c: '#07740b', mod: 'sales', desc: 'عروض الأسعار ← أوامر البيع ← التسليم ← بيان البيع ← التحصيل والمرتجعات',
    setup: [['#/customers', '👥', 'العملاء'], ['#/leads', '🎯', 'العملاء المحتملون'], ['#/pricing?t=lists', '📃', 'قوائم الأسعار', 'inventory']],
    input: [['#/doc/inv/new', '🧾', 'بيان بيع جديد'], ['#/list/inv', '📚', 'بيانات البيع'], ['#/doc/quote/new', '📝', 'عرض سعر جديد'], ['#/list/quote', '🗒', 'عروض الأسعار'], ['#/doc/so/new', '📦', 'أمر بيع جديد'], ['#/list/so', '📋', 'أوامر البيع'], ['#/list/dn', '🚚', 'سندات التسليم'], ['#/list/sret', '↩', 'مرتجعات المبيعات'], ['#/doc/rv/new', '💵', 'سند قبض', 'accounting']],
    ops: [['#/pos', '⚡', 'نقطة البيع السريعة'], ['#/exits?t=pending', '🚪', 'بانتظار الخروج'], ['#/shifts', '🕘', 'ورديات الكاشير'], ['#/reports?c=%D8%AA%D9%82%D8%A7%D8%B1%D9%8A%D8%B1%D9%8A', '👤', 'تقاريري (مبيعاتي)'], ['#/finx?t=memo', '🧾', 'إشعارات العملاء المدينة والدائنة', 'accounting']],
    reps: { cats: ['المبيعات', 'العملاء المحتملون'] }, links: ['crm', 'pos', 'inventory', 'treasury', 'promos', 'commissions'],
    groups: [SYSGRP('العملاء المحتملون', '🎯', null, 'العملاء المحتملون'), SYSGRP('المرتجعات والإلغاء', '↩', /مرتجع|إلغاء|ملغ/), SYSGRP('الربحية والتكلفة', '💹', /ربح|هامش|تكلفة|أقل من/), SYSGRP('التحصيل والدفع', '💵', /تحصيل|ذمم|آجل|مستحق|الدفع|مدفوع|سداد/), SYSGRP('العروض والأوامر والتسليم', '📦', /عرض|عروض|أوامر|أمر |تسليم|حجز/), SYSGRP('حسب الأبعاد', '🗂', /حسب|بالشرائح/), SYSGRP('الفترات والاتجاه', '📅', /اليوم|الشهر|السنو|الفترة|ساع|أسبوع|موسم|مقارنة/)],
    kpis: () => [['مبيعات اليوم', money(sysSales(today(), today()))], ['مبيعات الشهر', money(sysSales(sysMonth(), today()))], ['ذمم العملاء', money(sum(S.customers, c => Math.max(0, custBalance(c.id))))], ['بيانات بيع مفتوحة', docsOf('inv', d => live(d) && invDue(d) > 0.01).length]] },
  { id: 'crm', t: 'العملاء الذكي CRM', ic: '🤝', c: '#7a3db8', mod: 'crm', desc: 'ملف العميل 360، البحث الذكي، الشرائح والولاء، الشكاوى والضمان، الحملات بموافقة موثقة',
    setup: [['#/crm?t=set', '⚙', 'الإعدادات والقنوات', () => canX('crm_sys')], ['#/crm?t=tpl', '📝', 'قوالب الرسائل', () => canX('crm_mkt')], ['#/crm?t=consent', '✅', 'الموافقات وقائمة المنع', () => canX('crm_mkt')]],
    input: [['#/crm?t=list', '👥', 'العملاء'], ['#/crm?t=care', '🛠', 'الشكاوى والضمان'], ['#/crm?t=loy', '🎁', 'الولاء والإحالات']],
    ops: [['#/crm', '📊', 'لوحة العملاء'], ['#/crm?t=search', '🔎', 'البحث الذكي عن عميل'], ['#/crm?t=alerts', '🔔', 'التنبيهات والمتابعة'], ['#/crm?t=rfm', '🧭', 'تحليل RFM'], ['#/crm?t=seg', '🎯', 'الشرائح', () => canX('crm_mkt')], ['#/crm?t=camp', '📣', 'الحملات', () => canX('crm_mkt') || canX('crm_ok')], ['#/crm?t=dup', '🔗', 'المكررون والدمج', () => canX('crm_ok') || canX('crm_sys')]],
    reps: { cats: ['العملاء (CRM)'] }, links: ['sales', 'pos', 'projects'],
    kpis: () => { const k = crmRetentionKpis(); return [['العملاء', S.customers.filter(c => !c.cash && !c.mergedInto && crmVisible(c)).length], ['نسبة الاحتفاظ', k.retention == null ? '—' : fmt(k.retention, 0) + '%'], ['شكاوى مفتوحة', (S.crmTickets || []).filter(t => !['resolved', 'closed'].includes(t.status)).length]]; } },
  { id: 'pos', t: 'نقاط البيع والورديات', ic: '⚡', c: '#0a8f10', mod: 'sales', desc: 'بيع سريع بالمسح، دفع نقدي/مدى/مقسّم، تعليق بيانات البيع، الورديات وإقفال الصندوق',
    setup: [['#/items', '🧶', 'الأصناف والأسعار', 'inventory'], ['#/labels', '🏷', 'ملصقات الباركود', 'inventory']],
    input: [['#/pos', '⚡', 'فتح نقطة البيع']],
    ops: [['#/shifts', '🕘', 'الورديات وإقفال الصندوق'], ['#/list/inv', '📚', 'بيانات البيع']],
    reps: { cats: ['نقطة البيع'] }, links: ['sales', 'treasury', 'promos'],
    kpis: () => [['ورديات مفتوحة', S.shifts.filter(s => s.status === 'open').length], ['بيانات بيع اليوم', docsOf('inv', d => live(d) && d.date === today()).length], ['مبيعات اليوم', money(sysSales(today(), today()))]] },
  { id: 'purchases', t: 'المشتريات والموردين', ic: '🚚', c: '#1f5fa8', mod: 'purchases', desc: 'أمر الشراء ← الاستلام ← فاتورة المورد ← السداد، مع متوسط التكلفة المرجّح',
    setup: [['#/suppliers', '🏭', 'الموردون']],
    input: [['#/doc/po/new', '📝', 'أمر شراء جديد'], ['#/list/po', '📋', 'أوامر الشراء'], ['#/list/grn', '📥', 'سندات الاستلام'], ['#/doc/bill/new', '🧾', 'فاتورة مورد جديدة'], ['#/list/bill', '📚', 'فواتير الموردين'], ['#/list/pret', '↩', 'مرتجعات المشتريات']],
    ops: [['#/procx?t=rfq', '📨', 'طلبات عروض الأسعار والمقارنة'], ['#/procx?t=eval', '⭐', 'تقييم الموردين'], ['#/reorder', '🛒', 'إعادة الطلب الذكية'], ['#/doc/pv/new', '💸', 'سند صرف لمورد', 'accounting'], ['#/finx?t=memo', '🧾', 'إشعارات الموردين', 'accounting']],
    reps: { cats: ['المشتريات'] }, links: ['inventory', 'treasury', 'gl'],
    kpis: () => [['مشتريات الشهر', money(sum(docsOf('bill', d => live(d) && d.date >= sysMonth()), d => docTotals(d).total))], ['مستحق للموردين', money(sum(S.suppliers, s => Math.max(0, suppBalance(s.id))))], ['أوامر شراء مفتوحة', docsOf('po', d => ['confirmed', 'posted'].includes(d.status)).length]] },
  { id: 'inventory', t: 'المخزون والمستودعات', ic: '🧶', c: '#8a5a00', mod: 'inventory', desc: 'بيانات الأصناف والرولات والتشغيلات، التحويلات، أذونات الصرف، خروج البضاعة',
    setup: [['#/item', '🗂', 'بيانات الأصناف'], ['#/item-tree', '🌳', 'المجموعات وإضافة الأصناف'], ['#/items', '🧶', 'قائمة الأصناف'], ['#/products', '🔢', 'أرقام الأصناف'], ['#/settings?tab=itemcode', '🔤', 'ترميز الأصناف', 'settings'], ['#/settings?tab=branches', '🏬', 'الفروع والمستودعات', 'settings']],
    input: [['#/list/ob', '📦', 'الأرصدة الافتتاحية'], ['#/missing', '⚠', 'أصناف ناقصة (سعر/كمية)'], ['#/list/trf', '🔁', 'التحويل المخزني'], ['#/list/iss', '📤', 'أذونات الصرف'], ['#/list/adj', '⚖', 'التسويات المخزنية'], ['#/procx?t=req', '📥', 'طلبات الاحتياج المخزني']],
    ops: [['#/rolls', '🧵', 'الرولات'], ['#/exits', '🚪', 'سجل خروج البضاعة'], ['#/labels', '🏷', 'الملصقات وبطاقات السعر'], ['#/reorder', '🛒', 'إعادة الطلب الذكية', 'purchases']],
    reps: { cats: ['المخزون', 'خروج البضاعة'] }, links: ['count', 'purchases', 'sales', 'gl'],
    groups: [SYSGRP('خروج البضاعة', '🚚', null, 'خروج البضاعة'), SYSGRP('الأرصدة والتقييم', '💰', /رصيد|الرصيد|أرصدة|قيمة|تقييم|تكلفة|GMROI|هامش|بسعر البيع|القابلة للتحقق|كرت الصنف|الأستاذ/), SYSGRP('الرولات والتتبع', '🧵', /رول|التشغيلة|قص|تقسيم|بواقي|مقاسات|نقص الأمتار/), SYSGRP('الحركة والتحويلات', '🔁', /حركة|حركات|تحويل|التسويات|صرف|التالف/), SYSGRP('التخطيط والتحليل', '📈', /دوران|أعمار|بطيئة|توقع|ABC|الأسرع|إعادة الطلب|الزائد|النافدة|بدون أي|لوحة|جودة|الظاهرة|سالبة/), SYSGRP('المخزون حسب الأبعاد', '🗂', /حسب/)],
    kpis: () => [['قيمة المخزون', canCost() ? money(accBalance('114', { prefix: true })) : '🔒'], ['أصناف بلا رصيد', S.items.filter(i => i.active !== false && isStock(i) && stockQty(i.id) <= 0).length], ['رولات', S.rolls.filter(r => rollRemaining(r.id) > 0).length]] },
  { id: 'count', t: 'الجرد والرقابة', ic: '📋', c: '#a12d2d', mod: 'inventory', desc: 'جلسات الجرد (مسح · يدوي · Excel)، الجرد الدوري ABC، الفروقات والتسويات ومحاضرها، الرقابة على المخزون',
    setup: [['#/reports?r=k-abc-plan', '🗓', 'خطة الجرد الدوري ABC']],
    input: [['#/count', '📋', 'جلسات الجرد (مسح · يدوي · Excel)'], ['#/stocktake', '✍', 'جرد فعلي سريع'], ['#/list/adj', '⚖', 'التسويات المخزنية']],
    ops: [['#/rolls', '🧵', 'الرولات وحالتها'], ['#/intel?t=ctrl', '🛡', 'وقائع الرقابة', () => can('accounting') && canX('ix_ctrl')]],
    reps: { cats: ['الجرد والرقابة'] }, links: ['inventory', 'gl'],
    kpis: () => [['جلسات جرد مفتوحة', (S.counts || []).filter(c => c.status !== 'posted' && c.status !== 'cancelled').length], ['آخر جرد', ((S.counts || []).slice(-1)[0] || {}).createdAt ? S.counts.slice(-1)[0].createdAt.slice(0, 10) : '—'], ['تسويات الشهر', docsOf('adj', d => live(d) && d.date >= sysMonth()).length]] },
  { id: 'promos', t: 'التسعير والعروض', ic: '🏷', c: '#b3261e', mod: 'inventory', desc: 'قوائم الأسعار، التعديل الجماعي، العروض والتخفيضات والكوبونات، التصفية',
    setup: [['#/pricing?t=lists', '📃', 'قوائم الأسعار'], ['#/pricing?t=cost', '💲', 'التكلفة والأسعار']],
    input: [['#/pricing?t=promos', '🎁', 'العروض والتخفيضات'], ['#/pricing?t=bulk', '✏', 'تعديل الأسعار الجماعي'], ['#/pricing?t=clear', '🔻', 'التصفية']],
    ops: [['#/pricing?t=hist', '📜', 'سجل الأسعار'], ['#/pricing?t=batches', '📦', 'دفعات التعديل'], ['#/pricing?t=alerts', '🔔', 'تنبيهات التسعير']],
    reps: { cats: ['التسعير والعروض'] }, links: ['sales', 'pos', 'inventory'],
    kpis: () => [['عروض فعّالة', (S.promos || []).filter(p => p.active !== false && (!p.to || p.to >= today())).length], ['قوائم أسعار', (S.priceLists || []).length]] },
  { id: 'gl', t: 'الأستاذ العام', ic: '📒', c: '#4a3aa8', mod: 'accounting', desc: 'دليل الحسابات، القيود اليومية واليدوية، ميزان المراجعة، القوائم المالية، الموازنات والإقفال',
    setup: [['#/accounts', '🌳', 'دليل الحسابات'], ['#/budgets', '🎯', 'الموازنات']],
    input: [['#/doc/mj/new', '✍', 'قيد يدوي جديد'], ['#/list/mj', '📚', 'القيود اليدوية'], ['#/finx?t=memo', '🧾', 'الإشعارات المدينة والدائنة'], ['#/finx?t=rec', '🔁', 'القيود المتكررة']],
    ops: [['#/journals', '📖', 'القيود اليومية'], ['#/reports?r=acc-tb', '⚖', 'ميزان المراجعة'], ['#/reports?r=acc-is', '📈', 'قائمة الدخل'], ['#/reports?r=acc-bs', '🏛', 'الميزانية'], ['#/finx?t=wo', '✂', 'إعدام الديون المعدومة']],
    reps: { cats: ['المحاسبة'], f: r => !TRE_RE.test(r.t) && !AST_RE.test(r.t) }, links: ['treasury', 'assets', 'sales', 'purchases'],
    groups: [SYSGRP('الإقفال والفترات', '🔐', /إقفال|الإقفال|قفل|مخصص|الافتتاح/), SYSGRP('القوائم المالية', '🏛', /قائمة|الميزانية|النسب|ميزان/), SYSGRP('الضريبة', '🧾', /ضريب|إقرار/), SYSGRP('المصروفات والموازنة', '💸', /مصروف|موازنة/), SYSGRP('الذمم والمطابقة', '🤝', /ذمم|أعمار|كشف|مطابقة|أرصدة|سلف/), SYSGRP('القيود والدفاتر', '📖', /قيود|القيود|اليومية|الأستاذ|دليل|فحص/)],
    kpis: () => { const c = checkBalanced(); return [['ميزان المراجعة', c.tbOk ? '✔ متوازن' : '✖ غير متوازن'], ['الميزانية', c.bsOk ? '✔ متوازنة' : '✖'], ['قيود الشهر', S.journals.filter(j => j.date >= sysMonth()).length]]; } },
  { id: 'treasury', t: 'الخزينة والسيولة', ic: '🏦', c: '#00796b', mod: 'accounting', desc: 'سندات القبض والصرف والتحويل، الصناديق والبنوك ومدى، العُهد، التدفقات والالتزامات',
    setup: [['#/cash', '🏦', 'الصناديق والبنوك']],
    input: [['#/doc/rv/new', '💵', 'سند قبض جديد'], ['#/list/rv', '📚', 'سندات القبض'], ['#/doc/pv/new', '💸', 'سند صرف جديد'], ['#/list/pv', '📚', 'سندات الصرف'], ['#/doc/tv/new', '🔁', 'سند تحويل جديد'], ['#/list/tv', '📚', 'سندات التحويل']],
    ops: [['#/reports?r=acc-cashday', '📒', 'حركة الصندوق اليومية'], ['#/fincmp', '📊', 'المقارنات المالية', 'reports']],
    reps: { cats: ['المحاسبة', 'التحليل المالي والسيولة'], f: r => r.cat !== 'المحاسبة' || TRE_RE.test(r.t) }, links: ['gl', 'sales', 'purchases', 'pos'],
    kpis: () => [['النقدية والبنوك', money(accBalance('111', { prefix: true }) + accBalance('112', { prefix: true }))], ['قبض الشهر', money(sum(docsOf('rv', d => live(d) && d.date >= sysMonth()), d => num(d.amount)))], ['صرف الشهر', money(sum(docsOf('pv', d => live(d) && d.date >= sysMonth()), d => num(d.amount)))]] },
  { id: 'assets', t: 'الأصول الثابتة', ic: '🏗', c: '#5d4037', mod: 'accounting', desc: 'سجل الأصول وبطاقاتها، الإهلاك الشهري، النقل والبيع والاستبعاد، الصيانة والجرد',
    setup: [['#/assetx', '🏗', 'سجل الأصول وبطاقاتها'], ['#/assets', '📉', 'الإهلاك الشهري']], input: [['#/assets?new=1', '➕', 'إضافة أصل'], ['#/assetx?t=maint', '🔧', 'صيانة الأصول']], ops: [['#/assetx?t=count', '📋', 'جرد الأصول'], ['#/assetx?t=log', '🔁', 'حركات الأصول (نقل، بيع، استبعاد)']],
    reps: { cats: ['المحاسبة'], f: r => AST_RE.test(r.t) }, links: ['gl', 'treasury'],
    kpis: () => [['عدد الأصول', (S.assets || []).length], ['صافي القيمة', money(accBalance('12', { prefix: true }))]] },
  { id: 'hr', t: 'الموارد البشرية والرواتب', ic: '👥', c: '#ad1457', mod: 'hr', desc: 'الموظفون، الحضور، الإجازات، السلف، العمل الإضافي، مسير الرواتب وقيده',
    setup: [['#/employees', '🪪', 'الموظفون'], ['#/hrx?t=contracts', '📄', 'العقود وتواريخ انتهائها']],
    input: [['#/attendance', '🕘', 'الحضور'], ['#/leaves', '🌴', 'الإجازات'], ['#/loans', '💳', 'السلف والراتب المقدم'], ['#/overtime', '⏱', 'العمل الإضافي']],
    ops: [['#/payroll', '💰', 'مسير الرواتب'], ['#/hrx?t=eos', '🧮', 'تصفية نهاية الخدمة'], ['#/hrx?t=apr', '⭐', 'تقييم الأداء']],
    reps: { cats: ['الموارد البشرية'] }, links: ['gl', 'commissions', 'treasury'],
    kpis: () => [['الموظفون', S.employees.filter(e => e.active !== false).length], ['سلف قائمة', (S.loans || []).filter(l => l.status !== 'closed' && l.status !== 'cancelled').length]] },
  { id: 'projects', t: 'المشاريع والتركيب', ic: '🏨', c: '#e65100', mod: 'projects', desc: 'المشاريع وتكاليفها وإيراداتها، جدولة التركيب، الصرف للمشاريع',
    setup: [['#/projects', '🏨', 'المشاريع'], ['#/projx', '📐', 'جداول الكميات والمستخلصات']],
    input: [['#/doc/iss/new', '📤', 'صرف مواد لمشروع', 'inventory']],
    ops: [['#/installs', '🛠', 'جدولة التركيب', 'installs']],
    reps: { cats: ['المشاريع والتركيب'] }, links: ['sales', 'inventory', 'gl'],
    kpis: () => [['مشاريع', S.projects.length], ['قيد التنفيذ', S.projects.filter(p => !/مكتمل|مغلق|done|closed/.test(p.status || '')).length]] },
  { id: 'commissions', t: 'العمولات والحوافز', ic: '💰', c: '#c49000', mod: 'commissions', desc: 'خطط العمولات، الأهداف، دورات الاحتساب، الصرف والتسويات',
    setup: [['#/comm?t=plans', '📐', 'خطط العمولات'], ['#/comm?t=sellers', '🧑‍💼', 'ملفات البائعين']],
    input: [['#/comm?t=cycles', '🔄', 'دورات الاحتساب']],
    ops: [['#/comm', '💰', 'لوحة العمولات'], ['#/comm?t=pay', '💸', 'الصرف والتسويات'], ['#/comm?t=mine', '👤', 'عمولتي']],
    reps: { cats: ['العمولات والحوافز'] }, links: ['sales', 'hr', 'gl'], kpis: () => [] },
  { id: 'forms', t: 'النماذج والموافقات', ic: '📝', c: '#546e7a', mod: 'forms', desc: 'الطلبات الإدارية والمالية ومسارات الاعتماد',
    setup: [['#/requests', '🗂', 'سجل النماذج']], input: [['#/forms', '📝', 'رفع نموذج']], ops: [['#/approvals', '✅', 'الموافقات المطلوبة مني']],
    reps: { cats: ['النماذج'] }, links: ['hr', 'treasury'],
    kpis: () => [['بانتظار الاعتماد', (S.requests || []).filter(r => /wait|pending/.test(r.status || '')).length]] },
  { id: 'bi', t: 'التحليلات وذكاء الأعمال', ic: '📈', c: '#283593', mod: 'reports', desc: 'لوحات تفاعلية، الذكاء المالي والإداري، الربح الفعلي، المقارنات والاتجاهات',
    setup: [['#/reports', '📊', 'مركز التقارير'], ['#/favs', '⭐', 'مركز التقارير المفضلة']],
    input: [],
    ops: [['#/intel', '🧠', 'الذكاء المالي والإداري', 'accounting'], ['#/profit', '💹', 'الربح الفعلي الشامل'], ['#/fincmp', '📊', 'المقارنات المالية الدورية'], ['#/analytics', '📈', 'تحليلات المبيعات'], ['#/bi?pg=inv', '🧶', 'تحليلات المخزون'], ['#/bi?pg=fin', '💰', 'التحليلات المالية'], ['#/bi?pg=cust', '👥', 'تحليلات العملاء'], ['#/bi?pg=promo', '🎁', 'تحليلات العروض']],
    reps: { cats: ['لوحة المدير العام', 'الذكاء المالي والإداري'] }, links: ['sales', 'inventory', 'gl'], kpis: () => [] },
  { id: 'admin', t: 'الإدارة والأمان', ic: '🛡', c: '#37474f', mod: 'settings', desc: 'المستخدمون والأدوار والصلاحيات، الفروع، الإعدادات، سجل العمليات، النسخ الاحتياطي والسحابة',
    setup: [['#/settings', '⚙', 'الإعدادات'], ['#/settings?tab=branches', '🏬', 'الفروع'], ['#/settings?tab=users', '👤', 'المستخدمون والصلاحيات'], ['#/security', '🛡', 'مصفوفة الصلاحيات والأمان'], ['#/print-themes', '🎨', 'تصاميم الطباعة']],
    input: [['#/settings?tab=excel', '⬆', 'استيراد البيانات']],
    ops: [['#/settings?tab=log', '🧾', 'سجل العمليات'], ['#/security?t=log', '🔐', 'سجل الأمان'], ['#/settings?tab=backup', '💾', 'النسخ الاحتياطي']],
    reps: { cats: [] }, links: [], kpis: () => [['المستخدمون', S.users.length]] }
];
/* توافق: ops = كل روابط النظام، master = فارغة */
for (const s of SYSTEMS) { s.sec = { setup: s.setup, input: s.input, ops: s.ops }; s.all = [...s.setup, ...s.input, ...s.ops]; Object.defineProperty(s, 'master', { value: [], enumerable: false }); }
const sysById = id => SYSTEMS.find(s => s.id === id);
const sysOk = (s, x) => { const m = x[3]; if (!m) return can(s.mod); if (typeof m !== 'function') return can(m); try { return can(s.mod) && !!m(); } catch { return false; } };
const sysItems = (s, k) => (s.sec[k] || []).filter(x => sysOk(s, x));
const sysReports = s => (typeof visibleReports === 'function' ? visibleReports() : REPORTS).filter(r => (s.reps.cats || []).includes(r.cat) && (!s.reps.f || s.reps.f(r)));
/** مجموعات التقارير داخل النظام: قواعد على القسم/العنوان، والباقي حسب القسم */
function sysRepGroups(s, reps = sysReports(s)) {
  const gs = (s.groups || []).map(g => ({ ...g, a: [] })), rest = {};
  for (const r of reps) {
    const g = gs.find(x => x.cat ? r.cat === x.cat : (!x.cat && x.re && x.re.test(r.t) && !(s.groups || []).some(y => y.cat === r.cat)));
    if (g) g.a.push(r); else (rest[r.cat] || (rest[r.cat] = { n: (s.groups || []).length ? 'تقارير أخرى' : r.cat, ic: RICON[r.cat] || '📄', a: [] })).a.push(r);
  }
  return [...gs, ...Object.values(rest)].filter(g => g.a.length);
}
/* القائمة الجانبية تُبنى من الأنظمة نفسها */
NAV.splice(2, NAV.length, ...SYSTEMS.map(s => ({ mod: s.mod, t: s.t, ic: s.ic, sys: s.id, items: [['#/sys/' + s.id, '▦ لوحة النظام'], ...s.all.map(x => [x[0], x[2], x[3] || s.mod])] })));
const SYS_NAV_OPEN = 'sys-nav-open';
function sysNavHtml(n) {
  const s = sysById(n.sys), h = location.hash || '#/home', here = x => x === h;
  const secs = SYS_SEC.map(([k, ic, t]) => [k, ic, t, sysItems(s, k)]).filter(x => x[3].length);
  const gs = sysSafe(() => sysRepGroups(s));
  const nr = Array.isArray(gs) ? sum(gs, g => g.a.length) : 0;
  const inSys = h.startsWith('#/sys/' + s.id) || s.all.some(x => here(x[0]));
  const secOpen = k => s.sec[k].some(x => here(x[0]));
  return `<details class="nv-sys" data-sys="${s.id}" ${inSys ? 'open' : ''} style="--sc:${s.c}"><summary><i>${s.ic}</i><span>${esc(s.t)}</span></summary>
    <a class="nv-dash" href="#/sys/${s.id}">▦ لوحة النظام</a>
    ${secs.map(([k, ic, t, xs]) => `<details class="nv-sec" ${secOpen(k) ? 'open' : ''}><summary>${ic} ${t}<b>${xs.length}</b></summary>${xs.map(x => `<a href="${x[0]}">${esc(x[2])}</a>`).join('')}</details>`).join('')}
    ${nr ? `<details class="nv-sec" ${h.startsWith('#/sys/' + s.id + '?t=reps') ? 'open' : ''}><summary>📊 التقارير<b>${nr}</b></summary>${gs.map((g, i) => `<a href="#/sys/${s.id}?t=reps&g=${i}">${g.ic} ${esc(g.n)}<em>${g.a.length}</em></a>`).join('')}</details>` : ''}
  </details>`;
}

route('systems', () => {
  setTitle('الأنظمة');
  const list = SYSTEMS.filter(s => can(s.mod));
  view().innerHTML = `<div class="sys-grid">${list.map(s => { const n = sysSafe(() => sysReports(s).length); return `<a class="sys-tile" href="#/sys/${s.id}" style="--sc:${s.c}"><i>${s.ic}</i><b>${esc(s.t)}</b><small>${esc(s.desc)}</small>
    <span class="sys-k">${SYS_SEC.map(([k, ic, t]) => { const c = sysItems(s, k).length; return c ? `<em>${ic} ${t} ${c}</em>` : ''; }).join('')}${n ? `<em>📊 ${n} تقرير</em>` : ''}</span>
    <span class="sys-k">${sysSafe(() => s.kpis().slice(0, 2).map(([k, v]) => `<em>${esc(k)}: <bdi>${esc(String(v))}</bdi></em>`).join(''))}</span></a>`; }).join('')}</div>`;
});

route('sys', id => {
  const s = sysById(id); if (!s) return go('#/systems');
  guard(s.mod); setTitle(s.t);
  const reps = sysReports(s), gs = sysRepGroups(s, reps), kp = sysSafe(() => s.kpis());
  const tabs = [['', '🏠', 'نظرة عامة'], ...SYS_SEC.filter(([k]) => sysItems(s, k).length).map(([k, ic, t]) => [k, ic, t, sysItems(s, k).length]), ...(reps.length ? [['reps', '📊', 'التقارير', reps.length]] : []), ...(s.links.length ? [['links', '🔗', 'أنظمة مرتبطة']] : [])];
  const tab = tabs.some(t => t[0] === (CUR.q.get('t') || '')) ? CUR.q.get('t') || '' : '';
  const tiles = (k, cls = '') => `<div class="sys-ops ${cls}">${sysItems(s, k).map(([h, ic, t]) => `<a href="${h}"><i>${ic}</i><span>${esc(t)}</span></a>`).join('')}</div>`;
  const secCard = ([k, ic, t]) => sysItems(s, k).length ? `<section class="card sys-sec"><h3><a href="#/sys/${s.id}?t=${k}">${ic} ${t}</a><small>${sysItems(s, k).length}</small></h3>${tiles(k)}</section>` : '';
  const related = () => `<div class="sys-rel">${s.links.map(sysById).filter(x => x && can(x.mod)).map(x => `<a href="#/sys/${x.id}" style="--sc:${x.c}"><i>${x.ic}</i>${esc(x.t)}</a>`).join('')}</div>`;
  const star = r => typeof favStarBtn === 'function' ? favStarBtn(r.id) : '';
  const repList = (g, lim) => `<ul class="sys-rl">${g.a.slice(0, lim || 999).map(r => `<li data-t="${esc(r.t + ' ' + r.code)}">${star(r)}<a href="#/reports?r=${r.id}">${esc(r.t)}</a><small>${esc(r.code || '')}</small></li>`).join('')}</ul>`;
  let body = '';
  if (!tab) {
    body = `<div class="sys-body">${SYS_SEC.map(secCard).join('')}
      ${reps.length ? `<section class="card sys-reps sys-rprev"><h3><a href="#/sys/${s.id}?t=reps">📊 التقارير</a><small>${reps.length}</small></h3><div class="sys-rg">${gs.map((g, i) => `<div class="sys-g"><h4><a href="#/sys/${s.id}?t=reps&g=${i}">${g.ic} ${esc(g.n)}</a><em>${g.a.length}</em></h4>${repList(g, 4)}${g.a.length > 4 ? `<a class="sys-more" href="#/sys/${s.id}?t=reps&g=${i}">عرض الكل (${g.a.length})</a>` : ''}</div>`).join('')}</div></section>` : ''}
      ${s.links.length ? `<section class="card"><h3>🔗 أنظمة مرتبطة</h3>${related()}</section>` : ''}</div>`;
  } else if (tab === 'reps') {
    const g0 = CUR.q.get('g');
    body = `<div class="card sys-rbar"><input type="search" id="sys-rs" placeholder="ابحث في ${reps.length} تقرير…"><div class="chips"><button class="chip on" data-f="">الكل</button><button class="chip" data-f="fav">⭐ المفضلة</button><button class="chip" data-f="use">🔥 الأكثر استخداماً</button></div><a class="btn" href="#/favs">⭐ مركز المفضلة</a><a class="btn primary" href="#/reports">مركز التقارير ←</a></div>
      <div class="sys-reps sys-rg big">${gs.map((g, i) => `<div class="card sys-g ${g0 === String(i) ? 'hl' : ''}" id="sys-g${i}"><h4>${g.ic} ${esc(g.n)}<em>${g.a.length}</em></h4>${repList(g)}</div>`).join('')}</div>`;
  } else if (tab === 'links') body = `<div class="card">${related()}</div>`;
  else body = `<div class="card sys-sec big"><h3>${tabs.find(t => t[0] === tab)[1]} ${tabs.find(t => t[0] === tab)[2]}</h3>${tiles(tab, 'big')}</div>`;
  view().innerHTML = `<div class="sys-hero" style="--sc:${s.c}"><div><i>${s.ic}</i><h2>${esc(s.t)}</h2><p>${esc(s.desc)}</p></div>
      ${Array.isArray(kp) && kp.length ? `<div class="sys-kp">${kp.map(([k, v]) => `<div><span>${esc(k)}</span><b>${esc(String(v))}</b></div>`).join('')}</div>` : ''}</div>
    <nav class="sys-tabs" style="--sc:${s.c}">${tabs.map(([k, ic, t, n]) => `<a href="#/sys/${s.id}${k ? '?t=' + k : ''}" class="${k === tab ? 'on' : ''}">${ic} ${t}${n ? `<b>${n}</b>` : ''}</a>`).join('')}</nav>
    <div style="--sc:${s.c}">${body}</div>`;
  if (typeof favBindStars === 'function') favBindStars(view());
  const rs = $('#sys-rs');
  if (rs) {
    let F = '';
    const draw = () => { const q = rs.value.trim(), fv = F === 'fav' ? new Set(favIds()) : null, use = F === 'use' ? favUse() : null;
      $$('.sys-rl li').forEach(li => { const id = (li.querySelector('a').getAttribute('href') || '').split('r=')[1]; li.hidden = (!!q && !smartMatch([li.dataset.t], q)) || (fv && !fv.has(id)) || (use && !use[id]); });
      $$('.sys-rg .sys-g').forEach(g => { g.hidden = !g.querySelector('li:not([hidden])'); }); };
    rs.oninput = draw;
    $$('.sys-rbar [data-f]').forEach(b => b.onclick = () => { F = b.dataset.f; $$('.sys-rbar [data-f]').forEach(x => x.classList.toggle('on', x === b)); draw(); });
    const hl = $('.sys-g.hl'); if (hl) hl.scrollIntoView({ block: 'start' });
  }
});
