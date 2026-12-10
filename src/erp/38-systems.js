/* =====================================================================
   الأنظمة المتكاملة (على طريقة أونكس برو): كل نظام له لوحة فيها
   مؤشراته، العمليات، البيانات الأساسية، التقارير، الأدوات، والأنظمة المرتبطة به
   ===================================================================== */
const sysMonth = () => today().slice(0, 8) + '01';
const sysSales = (f, t) => r2(sum(docsOf('inv', d => live(d) && d.date >= f && d.date <= t), d => docTotals(d).total));
const sysSafe = f => { try { return f(); } catch { return '—'; } };
const SYSTEMS = [
  { id: 'sales', t: 'المبيعات وإدارة العملاء', ic: '🛒', c: '#07740b', mod: 'sales', desc: 'عروض الأسعار ← أوامر البيع ← التسليم ← بيان البيع ← التحصيل والمرتجعات',
    ops: [['#/doc/inv/new', '🧾', 'بيان بيع جديد'], ['#/pos', '⚡', 'نقطة البيع'], ['#/doc/quote/new', '📝', 'عرض سعر'], ['#/doc/so/new', '📦', 'أمر بيع'], ['#/list/dn', '🚚', 'سندات التسليم'], ['#/list/sret', '↩', 'المرتجعات'], ['#/doc/rv/new', '💵', 'سند قبض'], ['#/exits?t=pending', '🚪', 'بانتظار الخروج']],
    master: [['#/crm', 'العملاء الذكي 360'], ['#/customers', 'العملاء'], ['#/list/inv', 'سجل بيانات البيع'], ['#/list/quote', 'عروض الأسعار'], ['#/list/so', 'أوامر البيع'], ['#/leads', 'العملاء المحتملون']],
    reps: { cats: ['المبيعات', 'العملاء المحتملون'] }, imp: ['inv', 'quote', 'so'], links: ['inventory', 'treasury', 'gl', 'promos', 'commissions'],
    kpis: () => [['مبيعات اليوم', money(sysSales(today(), today()))], ['مبيعات الشهر', money(sysSales(sysMonth(), today()))], ['ذمم العملاء', money(sum(S.customers, c => Math.max(0, custBalance(c.id))))], ['بيانات بيع مفتوحة', docsOf('inv', d => live(d) && invDue(d) > 0.01).length]] },
  { id: 'pos', t: 'نقاط البيع والورديات', ic: '⚡', c: '#0a8f10', mod: 'sales', desc: 'بيع سريع بالمسح، دفع نقدي/مدى/مقسّم، تعليق بيانات البيع، الورديات وإقفال الصندوق',
    ops: [['#/pos', '⚡', 'فتح نقطة البيع'], ['#/shifts', '🕘', 'الورديات'], ['#/labels', '🏷', 'ملصقات الباركود']],
    master: [['#/shifts', 'سجل الورديات'], ['#/items', 'الأصناف والأسعار']],
    reps: { cats: ['نقطة البيع'] }, imp: [], links: ['sales', 'treasury', 'promos'],
    kpis: () => [['ورديات مفتوحة', S.shifts.filter(s => s.status === 'open').length], ['بيانات بيع اليوم', docsOf('inv', d => live(d) && d.date === today()).length], ['مبيعات اليوم', money(sysSales(today(), today()))]] },
  { id: 'purchases', t: 'المشتريات وإدارة الموردين', ic: '📦', c: '#1f5fa8', mod: 'purchases', desc: 'أمر الشراء ← الاستلام ← فاتورة المورد ← السداد، مع متوسط التكلفة المرجّح',
    ops: [['#/doc/po/new', '📝', 'أمر شراء'], ['#/list/grn', '📥', 'سندات الاستلام'], ['#/doc/bill/new', '🧾', 'فاتورة مورد'], ['#/list/pret', '↩', 'مرتجع مشتريات'], ['#/doc/pv/new', '💸', 'سند صرف لمورد'], ['#/reorder', '🛒', 'إعادة الطلب']],
    master: [['#/suppliers', 'الموردون'], ['#/list/po', 'أوامر الشراء'], ['#/list/bill', 'فواتير الموردين']],
    reps: { cats: ['المشتريات'] }, imp: ['po', 'bill'], links: ['inventory', 'treasury', 'gl'],
    kpis: () => [['مشتريات الشهر', money(sum(docsOf('bill', d => live(d) && d.date >= sysMonth()), d => docTotals(d).total))], ['مستحق للموردين', money(sum(S.suppliers, s => Math.max(0, suppBalance(s.id))))], ['أوامر شراء مفتوحة', docsOf('po', d => ['confirmed', 'posted'].includes(d.status)).length]] },
  { id: 'inventory', t: 'المخزون والمستودعات', ic: '🧶', c: '#8a5a00', mod: 'inventory', desc: 'الأصناف والرولات والتشغيلات، الجرد، التحويلات، أذونات الصرف، خروج البضاعة',
    ops: [['#/list/trf', '🔁', 'تحويل مخزني'], ['#/doc/adj/new', '⚖', 'تسوية'], ['#/doc/iss/new', '📤', 'إذن صرف'], ['#/count', '📋', 'الجرد'], ['#/exits', '🚪', 'خروج البضاعة'], ['#/labels', '🏷', 'الملصقات'], ['#/doc/ob/new', '📦', 'رصيد افتتاحي'], ['#/reorder', '🛒', 'إعادة الطلب الذكية']],
    master: [['#/products', 'أرقام الأصناف'], ['#/items', 'الأصناف'], ['#/rolls', 'الرولات'], ['#/missing', 'أصناف ناقصة'], ['#/settings?tab=itemcode', 'ترميز الأصناف']],
    reps: { cats: ['المخزون', 'الجرد والرقابة', 'خروج البضاعة'] }, imp: ['trf', 'adj', 'iss', 'ob'], links: ['sales', 'purchases', 'gl'],
    kpis: () => [['قيمة المخزون', money(accBalance('114', { prefix: true }))], ['أصناف بلا رصيد', S.items.filter(i => i.active !== false && isStock(i) && stockQty(i.id) <= 0).length], ['رولات', S.rolls.filter(r => rollRemaining(r.id) > 0).length]] },
  { id: 'promos', t: 'التسعير والعروض', ic: '🏷', c: '#b3261e', mod: 'inventory', desc: 'قوائم الأسعار، التعديل الجماعي، العروض والتخفيضات والكوبونات، التصفية',
    ops: [['#/pricing?t=promos', '🎁', 'العروض والتخفيضات'], ['#/pricing?t=bulk', '✏', 'تعديل الأسعار'], ['#/pricing?t=lists', '📃', 'قوائم الأسعار'], ['#/pricing?t=clear', '🔻', 'التصفية']],
    master: [['#/pricing?t=hist', 'سجل الأسعار'], ['#/pricing?t=batches', 'دفعات التعديل'], ['#/pricing?t=alerts', 'تنبيهات التسعير'], ['#/pricing?t=cost', 'التكلفة والأسعار']],
    reps: { cats: ['التسعير والعروض'] }, imp: [], links: ['sales', 'pos', 'inventory'],
    kpis: () => [['عروض فعّالة', (S.promos || []).filter(p => p.active !== false && (!p.to || p.to >= today())).length], ['قوائم أسعار', (S.priceLists || []).length]] },
  { id: 'gl', t: 'الأستاذ العام', ic: '📒', c: '#4a3aa8', mod: 'accounting', desc: 'دليل الحسابات، القيود اليومية واليدوية، ميزان المراجعة، القوائم المالية، مراكز التكلفة والموازنات',
    ops: [['#/doc/mj/new', '✍', 'قيد يدوي'], ['#/journals', '📚', 'القيود اليومية'], ['#/reports?r=acc-tb', '⚖', 'ميزان المراجعة'], ['#/reports?r=acc-bs', '🏛', 'الميزانية'], ['#/reports?r=acc-is', '📈', 'قائمة الدخل']],
    master: [['#/accounts', 'دليل الحسابات'], ['#/budgets', 'الموازنات'], ['#/list/mj', 'القيود اليدوية']],
    reps: { cats: ['المحاسبة'], not: /^acc-(cash|bank)/ }, imp: ['mj'], links: ['treasury', 'assets', 'sales', 'purchases'],
    kpis: () => { const c = checkBalanced(); return [['ميزان المراجعة', c.tbOk ? '✔ متوازن' : '✖ غير متوازن'], ['الميزانية', c.bsOk ? '✔ متوازنة' : '✖'], ['قيود الشهر', S.journals.filter(j => j.date >= sysMonth()).length]]; } },
  { id: 'treasury', t: 'إدارة الحسابات والخزينة', ic: '🏦', c: '#00796b', mod: 'accounting', desc: 'سندات القبض والصرف والتحويل، الصناديق والبنوك ومدى، العُهد والتسويات',
    ops: [['#/doc/rv/new', '💵', 'سند قبض'], ['#/doc/pv/new', '💸', 'سند صرف'], ['#/doc/tv/new', '🔁', 'سند تحويل'], ['#/cash', '🏦', 'الصناديق والبنوك']],
    master: [['#/list/rv', 'سندات القبض'], ['#/list/pv', 'سندات الصرف'], ['#/list/tv', 'سندات التحويل']],
    reps: { cats: ['المحاسبة'], only: /^acc-(cash|bank|ar|ap|cust|supp)|cash|bank|aging/ }, imp: ['rv', 'pv'], links: ['gl', 'sales', 'purchases', 'pos'],
    kpis: () => [['النقدية والبنوك', money(accBalance('111', { prefix: true }) + accBalance('112', { prefix: true }))], ['قبض الشهر', money(sum(docsOf('rv', d => live(d) && d.date >= sysMonth()), d => num(d.amount)))], ['صرف الشهر', money(sum(docsOf('pv', d => live(d) && d.date >= sysMonth()), d => num(d.amount)))]] },
  { id: 'assets', t: 'الأصول الثابتة', ic: '🏗', c: '#5d4037', mod: 'accounting', desc: 'سجل الأصول، الإهلاك الشهري الآلي، الاستبعاد',
    ops: [['#/assets', '🏗', 'الأصول والإهلاك']], master: [['#/assets', 'سجل الأصول']], reps: { cats: ['المحاسبة'], only: /asset|depr/ }, imp: [], links: ['gl', 'treasury'],
    kpis: () => [['عدد الأصول', (S.assets || []).length], ['صافي القيمة', money(accBalance('12', { prefix: true }))]] },
  { id: 'hr', t: 'الأجور والمرتبات والموارد البشرية', ic: '👥', c: '#ad1457', mod: 'hr', desc: 'الموظفون، الحضور، الإجازات، السلف، العمل الإضافي، مسير الرواتب وقيده',
    ops: [['#/payroll', '💰', 'مسير الرواتب'], ['#/attendance', '🕘', 'الحضور'], ['#/leaves', '🌴', 'الإجازات'], ['#/loans', '💳', 'السلف'], ['#/overtime', '⏱', 'العمل الإضافي']],
    master: [['#/employees', 'الموظفون']], reps: { cats: ['الموارد البشرية'] }, imp: [], links: ['gl', 'commissions', 'treasury'],
    kpis: () => [['الموظفون', S.employees.filter(e => e.active !== false).length], ['سلف قائمة', (S.loans || []).filter(l => l.status !== 'closed' && l.status !== 'cancelled').length]] },
  { id: 'projects', t: 'إدارة المشاريع والتركيب', ic: '🏨', c: '#e65100', mod: 'projects', desc: 'المشاريع وتكاليفها وإيراداتها، جدولة التركيب، الصرف للمشاريع',
    ops: [['#/projects', '🏨', 'المشاريع'], ['#/installs', '🛠', 'جدولة التركيب'], ['#/doc/iss/new', '📤', 'صرف لمشروع']],
    master: [['#/projects', 'سجل المشاريع']], reps: { cats: ['المشاريع والتركيب'] }, imp: [], links: ['sales', 'inventory', 'gl'],
    kpis: () => [['مشاريع', S.projects.length], ['قيد التنفيذ', S.projects.filter(p => !/مكتمل|مغلق|done|closed/.test(p.status || '')).length]] },
  { id: 'commissions', t: 'العمولات والحوافز', ic: '💰', c: '#c49000', mod: 'commissions', desc: 'خطط العمولات، الأهداف، دورات الاحتساب، الصرف والتسويات',
    ops: [['#/comm', '💰', 'لوحة العمولات'], ['#/comm?t=cycles', '🔄', 'دورات الاحتساب'], ['#/comm?t=pay', '💸', 'الصرف']], master: [['#/comm?t=plans', 'خطط العمولات'], ['#/comm?t=sellers', 'ملفات البائعين']],
    reps: { cats: ['العمولات والحوافز'] }, imp: [], links: ['sales', 'hr', 'gl'], kpis: () => [] },
  { id: 'forms', t: 'النماذج والموافقات', ic: '📝', c: '#546e7a', mod: 'forms', desc: 'الطلبات الإدارية والمالية ومسارات الاعتماد',
    ops: [['#/forms', '📝', 'رفع نموذج'], ['#/approvals', '✅', 'موافقاتي']], master: [['#/requests', 'سجل النماذج']], reps: { cats: ['النماذج'] }, imp: [], links: ['hr', 'treasury'],
    kpis: () => [['بانتظار الاعتماد', (S.requests || []).filter(r => /wait|pending/.test(r.status || '')).length]] },
  { id: 'bi', t: 'التحليلات وذكاء الأعمال', ic: '📈', c: '#283593', mod: 'reports', desc: 'لوحات تفاعلية على طريقة Power BI، مؤشرات الأداء، المقارنات والاتجاهات',
    ops: [['#/profit', '💹', 'الربح الفعلي الشامل'], ['#/fincmp', '📊', 'المقارنات المالية'], ['#/analytics', '📈', 'المبيعات'], ['#/bi?pg=inv', '🧶', 'المخزون'], ['#/bi?pg=fin', '💰', 'المالية'], ['#/bi?pg=cust', '👥', 'العملاء'], ['#/bi?pg=promo', '🎁', 'العروض'], ['#/reports', '📊', 'مركز التقارير'], ['#/home', '🏠', 'لوحة التحكم']], master: [], reps: { cats: ['لوحة المدير العام'] }, imp: [], links: ['sales', 'inventory', 'gl'], kpis: () => [] },
  { id: 'admin', t: 'الإدارة والأمان والصلاحيات', ic: '🛡', c: '#37474f', mod: 'settings', desc: 'المستخدمون والأدوار والصلاحيات، الفروع، الإعدادات، سجل العمليات، النسخ الاحتياطي والسحابة',
    ops: [['#/settings', '⚙', 'الإعدادات'], ['#/settings?tab=users', '👤', 'المستخدمون والصلاحيات'], ['#/security', '🛡', 'مصفوفة الصلاحيات والأمان'], ['#/print-themes', '🎨', 'تصاميم الطباعة'], ['#/security?t=log', '🔐', 'سجل الأمان'], ['#/settings?tab=log', '🧾', 'سجل العمليات'], ['#/settings?tab=excel', '⬆', 'استيراد البيانات']], master: [['#/settings?tab=branches', 'الفروع']], reps: { cats: [] }, imp: [], links: [], kpis: () => [['المستخدمون', S.users.length]] }
];
const sysById = id => SYSTEMS.find(s => s.id === id);
const sysReports = s => (typeof visibleReports === 'function' ? visibleReports() : REPORTS).filter(r => (s.reps.cats || []).includes(r.cat) && (!s.reps.only || s.reps.only.test(r.id)) && (!s.reps.not || !s.reps.not.test(r.id)));

route('systems', () => {
  setTitle('الأنظمة');
  const list = SYSTEMS.filter(s => can(s.mod));
  view().innerHTML = `<div class="sys-grid">${list.map(s => `<a class="sys-tile" href="#/sys/${s.id}" style="--sc:${s.c}"><i>${s.ic}</i><b>${esc(s.t)}</b><small>${esc(s.desc)}</small>
    <span class="sys-k">${sysSafe(() => s.kpis().slice(0, 2).map(([k, v]) => `<em>${esc(k)}: <bdi>${esc(String(v))}</bdi></em>`).join(''))}</span></a>`).join('')}</div>`;
});

route('sys', id => {
  const s = sysById(id); if (!s) return go('#/systems');
  guard(s.mod); setTitle(s.t);
  const reps = sysReports(s), kp = sysSafe(() => s.kpis());
  const groups = groupBy(reps, r => r.cat);
  view().innerHTML = `<div class="sys-hero" style="--sc:${s.c}"><div><i>${s.ic}</i><h2>${esc(s.t)}</h2><p>${esc(s.desc)}</p></div>
      ${Array.isArray(kp) && kp.length ? `<div class="sys-kp">${kp.map(([k, v]) => `<div><span>${esc(k)}</span><b>${esc(String(v))}</b></div>`).join('')}</div>` : ''}</div>
    <div class="sys-body" style="--sc:${s.c}">
      <section class="card"><h3>⚡ العمليات</h3><div class="sys-ops">${s.ops.map(([h, ic, t]) => `<a href="${h}"><i>${ic}</i><span>${esc(t)}</span></a>`).join('')}</div></section>
      ${s.master.length ? `<section class="card"><h3>🗂 البيانات الأساسية والسجلات</h3><div class="sys-links">${s.master.map(([h, t]) => `<a href="${h}">${esc(t)}</a>`).join('')}</div></section>` : ''}
      ${s.imp.length ? `<section class="card"><h3>⬆ الإدخال من Excel</h3><div class="sys-imp">${s.imp.map(t => `<div><b>${esc(DOC_TYPES[t].t)}</b><button class="btn sm" data-imp="${t}">استيراد</button><button class="btn sm ghost" data-tpl="${t}">القالب</button></div>`).join('')}</div><p class="muted small">أو الصق السطور من Excel داخل أي مستند مباشرة.</p></section>` : ''}
      ${reps.length ? `<section class="card sys-reps"><h3>📊 التقارير (${reps.length})</h3><input type="search" id="sys-rs" placeholder="ابحث في تقارير النظام…">${Object.entries(groups).map(([c, rs]) => `<details open><summary>${esc(c)} <small>${rs.length}</small></summary><div class="sys-links">${rs.map(r => `<a href="#/reports?r=${r.id}" data-t="${esc(r.t)}">${esc(r.t)}</a>`).join('')}</div></details>`).join('')}</section>` : ''}
      ${s.links.length ? `<section class="card"><h3>🔗 التكامل مع الأنظمة</h3><div class="sys-rel">${s.links.map(sysById).filter(x => x && can(x.mod)).map(x => `<a href="#/sys/${x.id}" style="--sc:${x.c}"><i>${x.ic}</i>${esc(x.t)}</a>`).join('')}</div></section>` : ''}
    </div>`;
  $$('[data-imp]').forEach(b => b.onclick = () => docImportFlow(b.dataset.imp));
  $$('[data-tpl]').forEach(b => b.onclick = () => { try { docImportTemplate(b.dataset.tpl); } catch (e) { toast(e.message, 'err'); } });
  const rs = $('#sys-rs'); if (rs) rs.oninput = () => { const q = rs.value.trim(); $$('.sys-reps a').forEach(a => { a.hidden = !!q && !smartMatch([a.dataset.t], q); }); };
});
