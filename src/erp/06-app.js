/* =====================================================================
   هيكل التطبيق: الدخول، القائمة، الموجّه، الرئيسية، المستندات العامة
   ===================================================================== */
const NAV = [
  { mod: 'home', t: 'لوحة التحكم', ic: '⌂', href: '#/home' },
  { mod: 'home', t: 'الأنظمة', ic: '▦', href: '#/systems' },
  { mod: 'sales', t: 'المبيعات والعملاء', ic: '🛒', items: [['#/sys/sales', '▦ لوحة النظام'], ['#/pos', 'نقطة البيع السريعة'], ['#/list/inv', 'بيانات البيع'], ['#/list/quote', 'عروض الأسعار'], ['#/list/so', 'أوامر البيع'], ['#/list/dn', 'سندات التسليم'], ['#/list/sret', 'مرتجعات المبيعات'], ['#/reports?c=%D8%AA%D9%82%D8%A7%D8%B1%D9%8A%D8%B1%D9%8A', '👤 تقاريري (مبيعاتي)'], ['#/exits?t=pending', 'بانتظار الخروج'], ['#/crm', '🤝 العملاء الذكي (360)', 'crm'], ['#/crm?t=search', '🔎 البحث الذكي عن عميل', 'crm'], ['#/customers', 'العملاء'], ['#/leads', 'العملاء المحتملون'], ['#/shifts', 'ورديات الكاشير']] },
  { mod: 'purchases', t: 'المشتريات والموردون', ic: '📦', items: [['#/sys/purchases', '▦ لوحة النظام'], ['#/list/po', 'أوامر الشراء'], ['#/reorder', 'إعادة الطلب الذكية'], ['#/list/grn', 'سندات الاستلام'], ['#/list/bill', 'فواتير الموردين'], ['#/list/pret', 'مرتجعات المشتريات'], ['#/suppliers', 'الموردون']] },
  { mod: 'inventory', t: 'المخزون والمستودعات', ic: '🧶', items: [['#/sys/inventory', '▦ لوحة النظام'], ['#/products', 'أرقام الأصناف'], ['#/items', 'الأصناف'], ['#/missing', 'أصناف ناقصة (سعر/كمية)'], ['#/rolls', 'الرولات'], ['#/list/trf', 'التحويل المخزني'], ['#/list/ob', 'الأرصدة الافتتاحية'], ['#/list/adj', 'الجرد والتسويات'], ['#/exits', 'سجل خروج البضاعة'], ['#/list/iss', 'أذونات الصرف'], ['#/count', 'الجرد (مسح · يدوي · Excel)'], ['#/labels', 'الملصقات وبطاقات السعر']] },
  { mod: 'inventory', t: 'التسعير والعروض', ic: '🏷', items: [['#/sys/promos', '▦ لوحة النظام'], ['#/pricing?t=edit', '✏ تعديل الأسعار'], ['#/pricing?t=promos', 'العروض والتخفيضات'], ['#/pricing?t=lists', 'قوائم الأسعار'], ['#/pricing?t=clear', 'التصفية'], ['#/pricing?t=hist', 'سجل الأسعار'], ['#/pricing?t=batches', 'دفعات التعديل'], ['#/pricing?t=alerts', 'تنبيهات التسعير']] },
  { mod: 'accounting', t: 'الأستاذ العام', ic: '📒', items: [['#/sys/gl', '▦ لوحة النظام'], ['#/intel', '🧠 منظومة الذكاء المالي والإداري'], ['#/profit', '💹 تقرير الربح الفعلي الشامل'], ['#/fincmp', '📊 المقارنات المالية الدورية'], ['#/journals', 'القيود اليومية'], ['#/list/mj', 'القيود اليدوية'], ['#/accounts', 'دليل الحسابات'], ['#/budgets', 'الموازنات'], ['#/reports?r=acc-tb', 'ميزان المراجعة'], ['#/zatca', '🧾 الفوترة الإلكترونية (المرحلة 2)']] },
  { mod: 'accounting', t: 'الحسابات والخزينة', ic: '🏦', items: [['#/sys/treasury', '▦ لوحة النظام'], ['#/list/rv', 'سندات القبض'], ['#/list/pv', 'سندات الصرف'], ['#/list/tv', 'سندات التحويل'], ['#/cash', 'الصناديق والبنوك'], ['#/assets', 'الأصول والإهلاك']] },
  { mod: 'hr', t: 'الأجور والمرتبات', ic: '👥', items: [['#/sys/hr', '▦ لوحة النظام'], ['#/employees', 'الموظفون'], ['#/attendance', 'الحضور'], ['#/leaves', 'الإجازات'], ['#/loans', 'السلف والراتب المقدم'], ['#/overtime', 'العمل الإضافي'], ['#/payroll', 'مسير الرواتب'], ['#/gosi', 'التأمينات وملف البنك']] },
  { mod: 'projects', t: 'المشاريع والتركيب', ic: '🏨', items: [['#/sys/projects', '▦ لوحة النظام'], ['#/projects', 'المشاريع'], ['#/installs', 'جدولة التركيب', 'installs']] },
  { mod: 'commissions', t: 'العمولات والحوافز', ic: '💰', items: [['#/sys/commissions', '▦ لوحة النظام'], ['#/comm', 'لوحة العمولات'], ['#/comm?t=plans', 'خطط العمولات'], ['#/comm?t=sellers', 'ملفات البائعين'], ['#/comm?t=cycles', 'دورات الاحتساب'], ['#/comm?t=pay', 'الصرف والتسويات'], ['#/comm?t=mine', 'عمولتي']] },
  { mod: 'forms', t: 'النماذج والموافقات', ic: '📝', items: [['#/forms', 'رفع نموذج'], ['#/requests', 'سجل النماذج'], ['#/approvals', 'الموافقات المطلوبة مني']] },
  { mod: 'reports', t: 'التحليلات والتقارير', ic: '📈', items: [['#/sys/bi', '▦ لوحة النظام'], ['#/intel', '🧠 منظومة الذكاء المالي والإداري'], ['#/profit', '💹 تقرير الربح الفعلي الشامل'], ['#/fincmp', '📊 المقارنات المالية الدورية'], ['#/analytics', 'تحليلات المبيعات'], ['#/bi?pg=inv', 'تحليلات المخزون'], ['#/bi?pg=fin', 'التحليلات المالية'], ['#/bi?pg=cust', 'تحليلات العملاء'], ['#/bi?pg=promo', 'تحليلات العروض'], ['#/reports', 'مركز التقارير']] },
  { mod: 'settings', t: 'الإدارة والصلاحيات', ic: '🛡', items: [['#/sys/admin', '▦ لوحة النظام'], ['#/settings', 'الإعدادات'], ['#/settings?tab=users', 'المستخدمون والصلاحيات'], ['#/security', 'الأمان ومصفوفة الصلاحيات'], ['#/print-themes', '🎨 تصاميم الطباعة'], ['#/settings?tab=log', 'سجل النشاط']] }
];
/** عناصر القائمة المسموحة: صلاحية المجموعة، أو صلاحية العنصر نفسه (العنصر الثالث) */
const navItems = n => (n.items || []).filter(([, , m]) => (!m ? can(n.mod) : typeof m === 'function' ? (() => { try { return can(n.mod) && !!m(); } catch { return false; } })() : can(m)));
const navVisible = () => NAV.filter(n => n.items ? navItems(n).length : can(n.mod)).map(n => n.items ? { ...n, items: navItems(n) } : n);
const ROUTES = {};
const route = (name, fn) => ROUTES[name] = fn;
let CUR = { name: '', args: [] };

function renderShell() {
  const u = me();
  document.body.innerHTML = `<div id="app" class="app">
    <aside id="side"><div class="side-h"><img src="${LOGO}" alt=""><div><b>التضامن الأول</b><small>${esc(S.settings.branchLine)}</small></div></div>
      <nav>${navVisible().map(n => n.sys && typeof sysNavHtml === 'function' ? sysNavHtml(n) : n.items ? `<details ${n.items.some(([h]) => location.hash === h || (h.split('?')[0].length > 2 && location.hash.split('?')[0] === h.split('?')[0])) ? 'open' : ''}><summary><i>${n.ic}</i>${esc(n.t)}</summary>${n.items.map(([h, t]) => `<a href="${h}">${esc(t)}</a>`).join('')}</details>` : `<a class="top" href="${n.href}"><i>${n.ic}</i>${esc(n.t)}</a>`).join('')}</nav>
      <div class="side-f">${S.demo ? '<span class="badge warn">بيانات تجريبية</span>' : ''}<small class="muted app-ver" title="تاريخ آخر تحديث للنظام — إذا كان قديماً اضغط Ctrl+Shift+R">نسخة ${typeof APP_BUILD !== 'undefined' ? esc(APP_BUILD) : '—'}</small></div></aside>
    <div class="main"><header class="topbar"><button id="menu-btn" class="btn sm" aria-label="القائمة">☰</button><h1 id="page-title"></h1><button class="btn sm gs-btn" id="gs-open" title="بحث عام (Ctrl+K)">🔍 <span>بحث</span></button><button class="btn sm fav-btn" id="fav-open" title="التقارير المفضلة">⭐ <span>المفضلة</span></button>
      <div class="tb-r"><span id="cloud-st" class="cloud-st"></span><span class="who">${esc(u.name)} · ${esc(ROLES[u.role])}</span><button class="btn sm" id="logout">خروج</button></div></header>
      <main id="view"></main></div><div id="side-ov"></div></div>`;
  $('#menu-btn').onclick = () => document.body.classList.toggle('nav-open');
  $('#gs-open').onclick = () => openGlobalSearch();
  $('#fav-open').onclick = e => { if (typeof favMenu === 'function') favMenu(e.currentTarget); };
  if (typeof visibleReports === 'function' && !visibleReports().length) $('#fav-open').hidden = true;
  $('#side-ov').onclick = () => document.body.classList.remove('nav-open');
  $('#logout').onclick = () => { logAct('تسجيل خروج'); commit(); if (Cloud.on) return Cloud.signOut(); SESSION.userId = null; sessionStorage.removeItem('t-user'); homeHash(); showLogin(); };
  if (Cloud.on) Cloud.setStatus(Cloud.status);
}
function setTitle(t) { $('#page-title').textContent = t; document.title = t + ' — التضامن الأول'; }
function view() { return $('#view'); }
async function router() {
  if (!me()) return showLogin();
  if (!$('#app')) renderShell();
  document.body.classList.remove('nav-open');
  $$('.viewer').forEach(v => v.remove()); document.body.classList.remove('has-viewer');
  const h = (location.hash || '#/home').slice(2).split('?')[0];
  const [name, ...args] = h.split('/');
  CUR = { name, args, q: new URLSearchParams((location.hash.split('?')[1]) || '') };
  sideSync();
  const fn = ROUTES[name] || ROUTES.home;
  try { view().innerHTML = ''; window.scrollTo(0, 0); await fn(...args); }
  catch (e) { if (e && e.message === 'صلاحية') return; console.error(e); view().innerHTML = `<div class="card"><h3>حدث خطأ</h3><p>${esc(e.message)}</p></div>`; }
}
/** تمييز الرابط الحالي في الشريط وفتح نظامه وقسمه */
function sideSync() {
  const full = location.hash || '#/home', h = full.split('?')[0], links = $$('#side a');
  const exact = links.some(b => b.getAttribute('href') === full);
  let hit = null;
  links.forEach(a => { const x = a.getAttribute('href'), on = x === full || (!exact && !x.includes('?') && x === h); a.classList.toggle('active', on); if (on && !hit) hit = a; });
  const curSys = (hit && hit.closest('details.nv-sys')) || (/^#\/sys\/([a-z]+)/.test(full) && $(`#side details.nv-sys[data-sys="${/^#\/sys\/([a-z]+)/.exec(full)[1]}"]`)) || null;
  if (curSys) $$('#side details.nv-sys[open]').forEach(d => { if (d !== curSys) d.open = false; });
  if (hit) { let d = hit.parentElement; while (d && d.id !== 'side') { if (d.tagName === 'DETAILS') d.open = true; d = d.parentElement; } }
  const sm = /^#\/sys\/([a-z]+)/.exec(full); if (sm) { const d = $(`#side details.nv-sys[data-sys="${sm[1]}"]`); if (d) d.open = true; }
}
function guard(mod) { if (!can(mod)) { view().innerHTML = `<div class="card"><h3>لا تملك صلاحية</h3><p>هذه الوحدة غير متاحة لدورك.</p></div>`; throw new Error('صلاحية'); } }
const go = h => { if (location.hash === h) router(); else location.hash = h; };
/** يرجّع العنوان للرئيسية بدون خطوة رجوع — عند الدخول/الخروج/تبديل المستخدم */
const homeHash = () => { try { history.replaceState(null, '', location.pathname + location.search + '#/home'); } catch (e) { } };
/** نفس go لكن بدون إضافة خطوة في سجل الرجوع — للبحث الحي */
const goQuiet = h => { history.replaceState(null, '', h); router(); };

/* ---------- الدخول ---------- */
function showLogin() {
  if (Cloud.on) return Cloud.loginScreen();
  document.body.className = '';
  const first = !S.users.length;
  document.body.innerHTML = `<div class="login"><div class="login-card">
    <img src="${LOGO}" alt="الشعار" class="login-logo"><h1>${esc(S.settings.company)}</h1><h2>${esc(S.settings.branchLine)}</h2>
    ${first ? `<p class="muted">أول تشغيل: أنشئ حساب المالك برقم سري جديد (4 أرقام أو أكثر)، أو حمّل البيانات التجريبية.</p>
      ${fld('اسم المالك', '<input id="l-name" value="أبو علي">')}${fld('الرقم السري', '<input id="l-pin" type="password" inputmode="numeric" autocomplete="new-password">')}
      <button class="btn primary block" id="l-create">إنشاء والدخول</button><button class="btn block" id="l-demo">تحميل بيانات تجريبية</button>`
      : `${fld('المستخدم', `<select id="l-user">${S.users.filter(u => u.active !== false).map(u => opt(u.id, u.name + ' — ' + ROLES[u.role])).join('')}</select>`)}
      ${fld('الرقم السري', '<input id="l-pin" type="password" inputmode="numeric" autocomplete="current-password">')}<button class="btn primary block" id="l-go">دخول</button>
      ${S.demo ? '<p class="muted small">البيانات التجريبية: الرقم السري لكل المستخدمين 1234</p>' : ''}`}
    <p class="small muted">${S.settings.phones.map(esc).join(' · ')}</p><p class="small"><a href="#" id="l-cloud">☁ ربط بالسحابة (كل الفروع على نفس البيانات)</a></p></div></div>`;
  $('#l-cloud').onclick = e => { e.preventDefault(); modal('الربط بالسحابة', '<div id="cl-box"></div>', { wide: true, onOpen: ov => cloudTab($('#cl-box', ov)) }); };
  const pin = $('#l-pin');
  if (first) {
    $('#l-create').onclick = async () => {
      if (!pinOk(pin.value)) return toast(pinRule(), 'err');
      if (!S.branches.length) seedBase();
      const u = { id: uid(), name: $('#l-name').value.trim() || 'المالك', username: 'owner', role: 'owner', branches: [], approvalRoles: [], allowedForms: [], active: true };
      await setPin(u, pin.value); S.users.push(u); SESSION.userId = u.id; sessionStorage.setItem('t-user', u.id); logAct('إنشاء حساب المالك'); commit(); go('#/home');
    };
    $('#l-demo').onclick = async () => { await loadDemo(); toast('تم تحميل البيانات التجريبية — الرقم السري 1234'); showLogin(); };
  } else {
    const login = async () => {
      const u = S.users.find(x => x.id === $('#l-user').value);
      const c = secCfg(), now = Date.now();
      if (u && u.lockUntil && u.lockUntil > now) return toast('الحساب مقفل مؤقتاً بسبب محاولات خاطئة — باقي ' + Math.ceil((u.lockUntil - now) / 60000) + ' دقيقة، أو يفتحه المالك', 'err');
      if (!(await checkPin(u, pin.value))) {
        if (u) { u.fails = (u.fails || 0) + 1; if (num(c.maxFails) > 0 && u.fails >= num(c.maxFails)) { u.lockUntil = now + num(c.lockMin) * 60000; u.fails = 0; logAct('قفل حساب', u.name + ' — ' + c.maxFails + ' محاولات خاطئة'); } }
        logAct('محاولة دخول فاشلة', u ? u.name : ''); commit(); return toast('الرقم السري غير صحيح' + (u && u.fails ? ' (' + u.fails + '/' + c.maxFails + ')' : ''), 'err');
      }
      u.fails = 0; u.lockUntil = 0; u.lastLogin = new Date().toISOString(); homeHash();
      SESSION.userId = u.id; sessionStorage.setItem('t-user', u.id); logAct('تسجيل دخول'); commit(); renderShell(); router();
      if (num(c.pinDays) > 0 && (!u.pinAt || daysBetween(today(), u.pinAt) >= num(c.pinDays))) pinChangeModal(true);
    };
    $('#l-go').onclick = login; pin.onkeydown = e => { if (e.key === 'Enter') login(); };
  }
}

/* ---------- الرئيسية ---------- */
route('home', () => {
  setTitle('الرئيسية');
  const t = today(), m = monthOf(t), cost = canCost();
  const salesIn = (from, to, b) => sum(docsOf('inv', d => live(d) && d.date >= from && d.date <= to && (!b || d.branch === b)), d => docTotals(d).total) - sum(docsOf('sret', d => live(d) && d.date >= from && d.date <= to && (!b || d.branch === b)), d => docTotals(d).total);
  const day = salesIn(t, t), mon = salesIn(m + '-01', t);
  const coll = sum(docsOf('rv', d => live(d) && d.date === t), 'amount');
  const pend = pendingForMe();
  const bk = S.settings.lastBackup, bkDays = bk ? daysBetween(bk.slice(0, 10), t) : null;
  let html = '';
  if (!bk || bkDays >= 1) html += `<div class="alert warn">⚠️ ${bk ? 'آخر نسخة احتياطية قبل ' + bkDays + ' يوم' : 'ما فيه نسخة احتياطية للحين'} — <a href="#/settings?tab=backup">خذ نسخة الآن</a></div>`;
  if (S.demo) html += `<div class="alert info">أنت على البيانات التجريبية. لما تجهز: الإعدادات ← "بدء الاستخدام الفعلي" يمسحها.</div>`;
  const ks = [{ t: 'مبيعات اليوم', v: money(day) }, { t: 'مبيعات الشهر', v: money(mon) }, { t: 'تحصيلات اليوم', v: money(coll) }, { t: 'موافقات معلقة عليك', v: pend.length, cls: pend.length ? 'warn' : '' }];
  if (cost) { const is = incomeStatement({ from: m + '-01', to: t }); ks.push({ t: 'صافي ربح الشهر', v: money(is.net), cls: is.net >= 0 ? 'ok' : 'bad' }, { t: 'هامش الربح', v: pct(is.margin) }); }
  html += kpis(ks);
  if (cost) {
    const rows = S.branches.map(b => { const is = incomeStatement({ from: m + '-01', to: t, branch: b.id }); return { b: b.name, sales: is.netSales, gross: is.gross, exp: is.totalExp, net: is.net }; }).filter(r => r.sales || r.exp);
    html += `<div class="card"><h3>ربح كل فرع — ${esc(monthName(m))}</h3>${table([{ k: 'b', t: 'الفرع' }, { k: 'sales', t: 'صافي المبيعات', f: 'money' }, { k: 'gross', t: 'مجمل الربح', f: 'money' }, { k: 'exp', t: 'المصروفات', f: 'money' }, { k: 'net', t: 'صافي الربح', f: 'money' }], rows, { total: { sales: sum(rows, 'sales'), gross: sum(rows, 'gross'), exp: sum(rows, 'exp'), net: sum(rows, 'net') } })}</div>`;
  }
  const projs = S.projects.filter(p => p.status !== 'منجز' && p.status !== 'ملغي');
  html += `<div class="grid2"><div class="card"><h3>المشاريع الجارية</h3>${table([{ k: 'name', t: 'المشروع' }, { k: 'status', t: 'الحالة' }, { k: 'end', t: 'التسليم' }, { k: 'prog', t: 'المهام', v: p => (p.tasks || []).filter(x => x.status === 'منجزة').length + '/' + (p.tasks || []).length }], projs)}</div>
    <div class="card"><h3>الموافقات المطلوبة منك</h3>${table([{ k: 'no', t: 'الرقم' }, { k: 'title', t: 'النموذج' }, { k: 'b', t: 'الفرع', v: r => branchName(r.branch) }, { k: 'by', t: 'المنشئ', v: r => userName(r.createdBy) }], pend.slice(0, 8), { onRow: 1, empty: 'لا يوجد شيء معلق 👍' })}</div></div>`;
  const inst = S.installs.filter(i => i.date >= t && ['مجدول', 'جاري'].includes(i.status)).sort(by(i => i.date)).slice(0, 6);
  html += `<div class="card"><h3>التركيبات القادمة</h3>${table([{ k: 'date', t: 'التاريخ' }, { k: 'period', t: 'الفترة' }, { k: 'customer', t: 'العميل', v: i => (cust(i.customerId) || {}).name || i.customerName }, { k: 'address', t: 'العنوان' }, { k: 'status', t: 'الحالة' }], inst)}</div>`;
  view().innerHTML = html;
  const cards = $$('.card', view()); const pc = cards.find(c => c.innerHTML.includes('الموافقات المطلوبة منك'));
  if (pc) bindRows(pc, pend.slice(0, 8), r => go('#/request/' + r.id));
});

/* ---------- قوائم المستندات ---------- */
route('list', type => {
  const T = DOC_TYPES[type]; if (!T) return go('#/home');
  guard(T.mod); setTitle(T.t + (type === 'inv' ? '' : ''));
  const st = CUR.q.get('st') || '', br = CUR.q.get('b') || '', qs = CUR.q.get('s') || '';
  let rows = docsOf(type).filter(d => (!st || d.status === st) && (!br || d.branch === br) && (!qs || smartMatch([d.no, partnerName(d), d.memo, (cust(d.partner) || {}).phone, d.date, ...(d.lines || []).map(l => { const it = item(l.itemId); return it ? it.code + ' ' + it.name : ''; })].join(' '), qs)));
  rows = rows.sort((a, b) => (b.date + (b.no || '')).localeCompare(a.date + (a.no || '')));
  const cols = [{ k: 'no', t: 'الرقم', v: d => d.no || 'مسودة' }, { k: 'date', t: 'التاريخ' }, { k: 'b', t: 'الفرع', v: d => branchName(d.branch) }];
  if (['sale', 'buy'].includes(T.side)) cols.push({ k: 'p', t: T.side === 'sale' ? 'العميل' : 'المورد', v: partnerName });
  if (type === 'trf') cols.push({ k: 'to', t: 'إلى', v: d => branchName(d.toBranch) });
  if (type === 'adj' || type === 'sret' || type === 'iss') cols.push({ k: 'reason', t: 'السبب' });
  if (['rv', 'pv'].includes(type)) cols.push({ k: 'p', t: 'الطرف', v: d => d.partyType === 'customer' || d.partyType === 'supplier' ? partnerName(d) : accName(d.acc) }, { k: 'method', t: 'الطريقة', v: d => PAY[d.method] }, { k: 'amount', t: 'المبلغ', f: 'money' });
  if (type === 'tv') cols.push({ k: 'f', t: 'من', v: d => accName(d.fromAcc) }, { k: 'to', t: 'إلى', v: d => accName(d.toAcc) }, { k: 'amount', t: 'المبلغ', f: 'money' });
  if (!['rv', 'pv', 'tv', 'trf', 'adj', 'dn', 'mj', 'iss'].includes(type)) cols.push({ k: 'total', t: 'الإجمالي', f: 'money', v: d => docTotals(d).total });
  if (type === 'inv') cols.push({ k: 'due', t: 'المتبقي', f: 'money', v: d => live(d) ? Math.max(0, invDue(d)) : 0 });
  if (type === 'bill') cols.push({ k: 'due', t: 'المتبقي', f: 'money', v: d => live(d) ? Math.max(0, billDue(d)) : 0 });
  if (type === 'so') cols.push({ k: 'ss', t: 'حالة التسليم', v: soStatus });
  cols.push({ k: 'status', t: 'الحالة', f: 'html', v: d => statusBadge(d.status) });
  const canNew = !['dn', 'sret', 'bill', 'pret', 'grn'].includes(type) || ['bill', 'pret', 'grn'].includes(type);
  view().innerHTML = `<div class="toolbar">${canNew ? `<a class="btn primary" href="#/doc/${type}/new">+ جديد</a>` : ''}
    <input type="search" id="f-s" placeholder="بحث: رقم المستند، العميل، الجوال، الصنف…" value="${esc(qs)}"><select id="f-b">${branchOptions(br, true)}</select>
    <select id="f-st">${opt('', 'كل الحالات', st)}${Object.entries(STATUS).map(([k, v]) => opt(k, v, st)).join('')}</select>
    <button class="btn" id="f-out">طباعة / تصدير</button>${canNew && DI_TYPES.includes(type) ? '<button class="btn" id="f-imp" title="استيراد مستندات من ملف Excel">⬆ استيراد Excel</button><button class="btn ghost" id="f-tpl" title="تنزيل قالب الاستيراد">📄 القالب</button>' : ''}</div>
    ${type === 'dn' || type === 'sret' ? `<p class="muted small">${type === 'dn' ? 'سند التسليم يُنشأ من أمر البيع (زر "تسليم").' : 'المرتجع يُنشأ من بيان البيع (زر "مرتجع").'}</p>` : ''}
    <div class="card">${table(cols, rows, { onRow: 1 })}</div>`;
  bindRows(view(), rows, d => go('#/doc/' + type + '/' + d.id));
  const h = () => `#/list/${type}?s=${encodeURIComponent($('#f-s').value)}&b=${$('#f-b').value}&st=${$('#f-st').value}`, upd = () => go(h());
  $('#f-b').onchange = upd; $('#f-st').onchange = upd; liveInput($('#f-s'), () => goQuiet(h()));
  if ($('#f-imp')) { $('#f-imp').onclick = () => docImportFlow(type); $('#f-tpl').onclick = () => { try { docImportTemplate(type); } catch (e) { toast(e.message, 'err'); } }; }
  $('#f-out').onclick = () => showOutput(T.t, paper('سجل ' + T.t, table(cols.filter(c => c.f !== 'html').concat([{ k: 'st', t: 'الحالة', v: d => STATUS[d.status] }]), rows)), { fileName: T.t });
});
