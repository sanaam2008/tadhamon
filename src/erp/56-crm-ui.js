/* =====================================================================
   TADHAMON CUSTOMER 360 — الواجهة: #/crm (اللوحة، البحث، العملاء، الشرائح، الحملات، القوالب،
   التنبيهات، الموافقات، المكررون، الإعدادات) + #/c360/<id> ملف العميل الشامل + تقارير «العملاء (CRM)»
   ===================================================================== */
const CRM_TABS = [
  ['dash', '📊 لوحة العملاء', () => true], ['search', '🔎 البحث الذكي', () => true], ['list', '👥 العملاء', () => true],
  ['alerts', '🔔 التنبيهات والمتابعة', () => true], ['seg', '🎯 الشرائح', () => canX('crm_mkt')], ['camp', '📣 الحملات', () => canX('crm_mkt') || canX('crm_ok')],
  ['tpl', '📝 القوالب', () => canX('crm_mkt')], ['consent', '✅ الموافقات وقائمة المنع', () => canX('crm_mkt')], ['dup', '🔗 المكررون والدمج', () => canX('crm_merge')],
  ['set', '⚙ الإعدادات والقنوات', () => canX('crm_sys')]
];
const crmLink = o => { const p = new URLSearchParams(CUR.q); for (const [k, v] of Object.entries(o)) (v === '' || v == null) ? p.delete(k) : p.set(k, v); return '#/crm?' + p; };
const crmBadge = s => badge(s, { 'نشط': 'ok', 'جديد': 'info', 'غير نشط': 'warn', 'متوقف': 'bad', 'بدون مشتريات': 'muted' }[s] || 'muted');
const crmTagsHtml = (tags, n = 99) => tags.slice(0, n).map(t => `<span class="chip sm crm-tag">${esc(t)}</span>`).join('');
const crmTel = p => 'tel:' + crmPhone(p);
let CRM_SEG_DRAFT = null;

route('crm', () => {
  guard('crm'); setTitle('العملاء الذكي — Customer 360');
  const tabs = CRM_TABS.filter(t => t[2]()), tab = tabs.some(t => t[0] === CUR.q.get('t')) ? CUR.q.get('t') : 'dash';
  const bar = `<div class="card crm-bar"><div class="chips">${tabs.map(t => `<a class="chip ${t[0] === tab ? 'on' : ''}" href="#/crm?t=${t[0]}">${esc(t[1])}</a>`).join('')}</div>
    <div class="muted small">${crmCanAll() ? 'كل العملاء' : 'عملاؤك فقط (المسؤول عنهم أو بعت لهم)'} · الأرقام من بيانات البيع والمدفوعات والمرتجعات الفعلية · التنبيهات داخلية ولا تُرسل للعميل.</div></div>`;
  let body = '';
  try { body = CRM_VIEWS[tab](); } catch (e) { console.error(e); body = `<div class="card"><p class="bad">تعذر العرض: ${esc(e.message)}</p></div>`; }
  view().innerHTML = `<div class="crm">${bar}${body}</div>`;
  (CRM_BIND[tab] || (() => { }))();
});

/* ---------- اللوحة ---------- */
function crmDashData() {
  const list = crmCustomers().map(c => ({ c, st: crmStats(c) }));
  const buyers = list.filter(x => x.st.n);
  const cnt = s => list.filter(x => x.st.status === s).length;
  const items = {}; for (const x of buyers) for (const it of Object.values(crmB(x.c.id).items)) { const o = items[it.id] || (items[it.id] = { id: it.id, net: 0, cust: 0 }); o.net = r2(o.net + it.net); o.cust++; }
  const cons = Object.fromEntries(Object.keys(CRM_CH).map(ch => [ch, list.filter(x => crmConsent(x.c, ch)).length]));
  return { list, buyers, cnt, items: Object.values(items).sort(by(x => x.net, true)).slice(0, 10), cons, total: r2(sum(buyers, x => x.st.spent)) };
}
const CRM_VIEWS = {
  dash() {
    const D = crmDashData(), al = crmAlerts();
    const top = D.buyers.slice().sort(by(x => x.st.spent, true)).slice(0, 10);
    const camps = (S.crmCampaigns || []).slice(-6).reverse();
    return kpis([{ t: 'إجمالي العملاء', v: D.list.length }, { t: 'عملاء جدد', v: D.cnt('جديد'), cls: 'info' }, { t: 'نشطون', v: D.cnt('نشط'), cls: 'ok' }, { t: 'غير نشطين', v: D.cnt('غير نشط'), cls: 'warn' }, { t: 'متوقفون', v: D.cnt('متوقف'), cls: 'bad' },
      { t: 'مميزون VIP', v: D.list.filter(x => x.st.tags.includes('عميل مميز VIP')).length }, { t: 'إجمالي مشتريات العملاء', v: money(D.total) }, { t: 'متوسط قيمة العميل', v: money(D.buyers.length ? D.total / D.buyers.length : 0) }, { t: 'يحتاجون متابعة', v: al.filter(a => a.c).length, cls: al.length ? 'warn' : 'ok' }])
      + `<div class="crm-grid">
      <div class="card"><h3>الأعلى إنفاقاً</h3>${table([{ k: 'n', t: 'العميل', v: x => x.c.name }, { k: 's', t: 'المشتريات', f: 'money', v: x => x.st.spent }, { k: 'c', t: 'بيانات', f: 'num', v: x => x.st.n }, { k: 'l', t: 'آخر شراء', v: x => x.st.last }], top, { onRow: 1, empty: 'لا توجد مشتريات بعد' })}</div>
      <div class="card"><h3>أكثر الأصناف شراءً</h3>${table([{ k: 'n', t: 'الصنف', v: x => ((item(x.id) || {}).code || '') + ' ' + ((item(x.id) || {}).name || '') }, { k: 'net', t: 'صافي المبيعات', f: 'money' }, { k: 'cust', t: 'عدد العملاء', f: 'num' }], D.items)}</div>
      <div class="card"><h3>الموافقات التسويقية حسب القناة</h3>${table([{ k: 'ch', t: 'القناة' }, { k: 'n', t: 'موافقون', f: 'num' }, { k: 'p', t: 'من العملاء %', f: 'pct' }], Object.entries(D.cons).map(([ch, n]) => ({ ch: CRM_CH[ch], n, p: D.list.length ? r2(n / D.list.length * 100) : 0 })))}<p class="muted small">الموافقة لكل قناة مستقلة وموثّقة؛ تسجيل الرقم وحده ليس موافقة.</p></div>
      <div class="card"><h3>يحتاجون متابعة <a class="small" href="#/crm?t=alerts">الكل ←</a></h3>${al.slice(0, 8).map(a => `<div class="crm-al p${a.p}">${a.c ? `<a href="#/c360/${esc(a.c.id)}">${esc(a.c.name)}</a> — ` : ''}${esc(a.t)}</div>`).join('') || '<p class="empty">لا توجد تنبيهات</p>'}</div>
      </div>
      <div class="card"><h3>نتائج الحملات</h3>${table([{ k: 'no', t: 'الحملة' }, { k: 'name', t: 'الاسم' }, { k: 'st', t: 'الحالة', v: k => CRM_CAMP_ST[k.status] }, { k: 't', t: 'المستهدفون', f: 'num', v: k => crmCampaignStats(k).targeted }, { k: 's', t: 'أُرسلت فعلاً', f: 'num', v: k => crmCampaignStats(k).sent }, { k: 'b', t: 'عادوا للشراء', f: 'num', v: k => crmCampaignStats(k).buyers }, { k: 'v', t: 'مبيعات مُسندة', f: 'money', v: k => crmCampaignStats(k).sales }], camps, { empty: 'لا توجد حملات' })}</div>`;
  },
  search() {
    const q = CUR.q, g = k => q.get(k) || '';
    const has = ['q', 'amount', 'amtFrom', 'amtTo', 'item', 'from', 'to', 'city', 'seller'].some(k => g(k));
    const Q = { q: g('q'), amount: g('amount'), tol: g('tol'), amtFrom: g('amtFrom'), amtTo: g('amtTo'), item: g('item'), from: g('from'), to: g('to'), city: g('city'), seller: g('seller') };
    const rows = has ? crmSearch(Q) : [];
    const amt = !!(Q.amount || Q.amtFrom || Q.amtTo);
    const cols = [{ k: 'match', t: 'التطابق', f: 'html', v: r => `<b class="${r.match >= 80 ? 'ok' : r.match >= 50 ? '' : 'muted'}">${r.match}%</b>` }, { k: 'name', t: 'العميل' }, { k: 'phone', t: 'الجوال', f: 'html', v: r => r.phone ? `<span dir="ltr">${esc(r.phone)}</span>` : '' }, { k: 'no', t: 'المستند', f: 'html', v: r => `<b dir="ltr">${esc(r.no)}</b><small class="muted d-b">${esc(r.t || '')}</small>` }, { k: 'date', t: 'التاريخ' },
      ...(amt ? [{ k: 'kind', t: 'نوع المطابقة' }, { k: 'payAmt', t: 'مبلغ السداد', f: 'money' }, { k: 'payDate', t: 'تاريخ السداد' }, { k: 'method', t: 'وسيلة الدفع' }] : []),
      { k: 'items', t: 'الأصناف' }, { k: 'total', t: 'إجمالي البيان', f: 'money' }, { k: 'paid', t: 'المدفوع', f: 'money' }, { k: 'due', t: 'المتبقي', f: 'money' }, { k: 'status', t: 'الحالة' }, { k: 'seller', t: 'الموظف' }];
    return `<div class="card"><form id="cs-f" class="crm-sf">
      <input name="q" id="cs-q" value="${esc(Q.q)}" placeholder="جوال (كامل أو آخر 4) / رقم بيان / اسم عميل / صنف — أي شيء" autofocus autocomplete="off" class="crm-q">
      <div class="form-grid">${fld('مبلغ السداد أو البيان', `<input name="amount" inputmode="decimal" value="${esc(Q.amount)}" placeholder="مثال 1500">`)}${fld('± هامش', `<input name="tol" inputmode="decimal" value="${esc(Q.tol)}" placeholder="مثال 50">`)}
      ${fld('أو مبلغ من', `<input name="amtFrom" inputmode="decimal" value="${esc(Q.amtFrom)}">`)}${fld('إلى', `<input name="amtTo" inputmode="decimal" value="${esc(Q.amtTo)}">`)}
      ${fld('الصنف (اسم/رقم/باركود/لون/مقاس/مجموعة)', `<input name="item" value="${esc(Q.item)}">`)}${fld('المدينة', `<input name="city" value="${esc(Q.city)}">`)}${fld('الموظف (البائع)', `<select name="seller">${opt('', 'الكل', Q.seller)}${userOptions(Q.seller)}</select>`)}
      ${fld('من تاريخ', `<input type="date" name="from" value="${esc(Q.from)}">`)}${fld('إلى تاريخ', `<input type="date" name="to" value="${esc(Q.to)}">`)}</div>
      <div class="row-btns"><button class="btn primary">بحث</button><a class="btn" href="#/crm?t=search">مسح</a></div></form>
      <p class="muted small">المعايير تتجمع (جوال + مبلغ، صنف + تاريخ، مبلغ + تاريخ سداد…). البحث يتسامح مع الهمزات والمسافات وخطأ حرف في الأسماء، والجوال بصيغة 05 أو 966 أو آخر 4/6 أرقام. البحث بالمبلغ يميّز: إجمالي البيان، السداد، الدفعة الجزئية، والمبلغ المسترد.</p></div>
      ${has ? `<div class="card"><h3>النتائج <small class="muted">${rows.length}</small></h3>${table(cols, rows, { onRow: 1, empty: 'لا توجد نتائج — جرّب جزءاً أقل من الرقم أو هامش مبلغ' })}</div>` : ''}`;
  },
  list() {
    const q = CUR.q, sf = q.get('st') || '', tg = q.get('tag') || '';
    const rows = crmCustomers().map(c => ({ c, st: crmStats(c) })).filter(x => (!sf || x.st.status === sf) && (!tg || x.st.tags.includes(tg))).sort(by(x => x.st.spent, true));
    const allTags = [...new Set(rows.flatMap(x => x.st.tags))].sort();
    return `<div class="card"><div class="toolbar"><button class="btn primary" id="cl-new">+ عميل جديد</button><input type="search" id="cl-s" placeholder="بحث بالاسم أو الجوال أو الرقم"><select id="cl-st">${opt('', 'كل الحالات', sf)}${['جديد', 'نشط', 'غير نشط', 'متوقف', 'بدون مشتريات'].map(s => opt(s, s, sf)).join('')}</select><select id="cl-tg">${opt('', 'كل التصنيفات', tg)}${allTags.map(s => opt(s, s, tg)).join('')}</select></div>
      <div id="cl-t"></div></div>`;
  },
  alerts() {
    const al = crmAlerts(), K = { follow: 'موعد متابعة', vip: 'عميل مميز', idle90: 'لم يشتر 90+', idle180: 'لم يشتر 180+', quote: 'عرض سعر معلّق', newitem: 'صنف جديد يناسبه', promo: 'عرض على صنف اشتراه', camp: 'حملة' };
    const cnt = {}; al.forEach(a => cnt[a.k] = (cnt[a.k] || 0) + 1);
    return kpis(Object.entries(K).filter(([k]) => cnt[k]).map(([k, t]) => ({ t, v: cnt[k] }))) + `<div class="card"><h3>التنبيهات الداخلية <small class="muted">للموظفين فقط — لا تُرسل أي رسالة للعميل من هنا</small></h3>
      ${table([{ k: 'k', t: 'النوع', v: a => K[a.k] }, { k: 'c', t: 'العميل', v: a => a.c ? a.c.name : '—' }, { k: 'ph', t: 'الجوال', f: 'html', v: a => a.c && crmPhones(a.c)[0] ? `<span dir="ltr">${esc(crmPhones(a.c)[0])}</span>` : '' }, { k: 't', t: 'التفاصيل' }, { k: 'p', t: 'الأولوية', v: a => ['', 'عالية', 'متوسطة', 'عادية'][a.p] }], al, { onRow: 1, empty: 'لا توجد تنبيهات' })}</div>`;
  },
  seg() {
    const seg = CRM_SEG_DRAFT || {};
    return `<div class="card"><h3>بناء شريحة عملاء</h3><div id="sg-b">${crmSegForm(seg)}</div>
      <div class="row-btns"><button class="btn" data-pre="carpet">اشتروا السجاد</button><button class="btn" data-pre="mok">اشتروا الموكيت</button><button class="btn" data-pre="grass">اشتروا الإنجيلة الصناعية</button><button class="btn" data-pre="idle">لم يشتروا منذ 6 أشهر</button><button class="btn" data-pre="top">الأعلى إنفاقاً</button><button class="btn" data-pre="proj">عملاء المشاريع</button></div></div>
      <div class="card" id="sg-r"></div>`;
  },
  camp() {
    const id = CUR.q.get('id');
    if (id) { const k = (S.crmCampaigns || []).find(x => x.id === id); if (k) return crmCampView(k); }
    const ks = (S.crmCampaigns || []).slice().reverse();
    return `<div class="card"><div class="toolbar">${canX('crm_mkt') ? '<button class="btn primary" id="cp-new">+ حملة جديدة</button>' : ''}</div>
      ${table([{ k: 'no', t: 'الرقم' }, { k: 'name', t: 'الحملة' }, { k: 'ch', t: 'القناة', v: k => CRM_CH[k.ch] }, { k: 'p', t: 'الفترة', v: k => k.start + ' ← ' + k.end }, { k: 'st', t: 'الحالة', v: k => CRM_CAMP_ST[k.status] + (k.status !== 'cancelled' && k.end < today() ? ' (انتهت فترتها)' : '') }, { k: 't', t: 'مستهدف', f: 'num', v: k => crmCampaignStats(k).targeted }, { k: 's', t: 'أُرسلت', f: 'num', v: k => crmCampaignStats(k).sent }, { k: 'b', t: 'عادوا للشراء', f: 'num', v: k => crmCampaignStats(k).buyers }, { k: 'v', t: 'مبيعات مُسندة', f: 'money', v: k => crmCampaignStats(k).sales }], ks, { onRow: 1, empty: 'لا توجد حملات بعد' })}</div>`;
  },
  tpl() {
    return `<div class="card"><div class="toolbar"><button class="btn primary" id="tp-new">+ قالب جديد</button><span class="muted small">المتغيرات: {الاسم} {الصنف} {العرض} {الرابط} {المستند} {الشركة} — يُضاف اسم الشركة وطريقة إلغاء الاشتراك تلقائياً للرسائل التسويقية.</span></div>
      ${table([{ k: 't', t: 'القالب' }, { k: 'x', t: 'النص' }, { k: 'p', t: 'معاينة', v: x => crmRender(x.x, { name: 'أبو محمد' }, { item: 'السجاد', offer: '20%' }) }], crmTemplates(), { onRow: 1 })}</div>`;
  },
  consent() {
    const list = crmCustomers(), sup = crmSuppressed();
    const log = list.flatMap(c => (c.consentLog || []).map(e => ({ ...e, c }))).sort(by(e => e.at, true)).slice(0, 100);
    return kpis(Object.entries(CRM_CH).map(([ch, t]) => ({ t: 'موافقون — ' + t, v: list.filter(c => crmConsent(c, ch)).length }))) + kpis([{ t: 'في قائمة المنع', v: sup.length, cls: sup.length ? 'warn' : 'ok' }])
      + `<div class="card"><h3>قائمة المنع التسويقي (Suppression List)</h3><p class="muted small">أي عميل ألغى الموافقة يُمنع فوراً من حملات تلك القناة، ولا يعود إلا بموافقة جديدة موثّقة من ملفه.</p>${table([{ k: 'n', t: 'العميل', v: x => x.c.name }, { k: 'p', t: 'الجوال', f: 'html', v: x => `<span dir="ltr">${esc(crmPhones(x.c)[0] || '')}</span>` }, { k: 'ch', t: 'القنوات الموقوفة', v: x => x.chs.map(y => CRM_CH[y.ch] + ' (' + (y.at || '').slice(0, 10) + ')').join('، ') }], sup, { onRow: 1, empty: 'لا يوجد' })}</div>
      <div class="card"><h3>سجل الموافقات والإلغاء (آخر 100)</h3>${table([{ k: 'at', t: 'الوقت', v: e => (e.at || '').slice(0, 16).replace('T', ' ') }, { k: 'c', t: 'العميل', v: e => e.c.name }, { k: 'ch', t: 'القناة', v: e => CRM_CH[e.ch] }, { k: 'on', t: 'الإجراء', v: e => e.on ? '✔ موافقة' : '✖ إلغاء' }, { k: 'method', t: 'الطريقة' }, { k: 'proof', t: 'الدليل' }, { k: 'by', t: 'بواسطة', v: e => userName(e.by) }], log, { empty: 'لا يوجد' })}</div>`;
  },
  dup() {
    const gs = crmDuplicates(), ms = (S.crmMerges || []).slice().reverse();
    return `<div class="card"><h3>عملاء مكررون محتملون <small class="muted">${gs.length}</small></h3><p class="muted small">الدمج ينقل كل بيانات البيع والسندات والقيود والمشاريع والحجوزات للملف المختار، ويتحقق أن المجاميع ما تغيرت، ويُحفظ سجل للتراجع. الملف المدموج لا يُحذف.</p>
      ${gs.map((g, i) => `<div class="crm-dup"><b>${esc(g.why)}</b>${table([{ k: 'no', t: 'الرقم' }, { k: 'name', t: 'الاسم' }, { k: 'ph', t: 'الجوالات', v: c => crmPhones(c).join('، ') }, { k: 'n', t: 'بيانات بيع', f: 'num', v: c => crmStats(c).n }, { k: 'b', t: 'الرصيد', f: 'money', v: c => custBalance(c.id) }], g.cs)}
        <div class="row-btns"><select class="dp-dst" data-g="${i}">${g.cs.map(c => opt(c.id, 'الإبقاء على: ' + (c.no || '') + ' ' + c.name, g.cs.slice().sort(by(x => crmStats(x).n, true))[0].id)).join('')}</select><button class="btn primary dp-go" data-g="${i}">دمج البقية فيه</button></div></div>`).join('') || '<p class="empty">لا توجد ملفات مكررة</p>'}</div>
      <div class="card"><h3>سجل الدمج</h3>${table([{ k: 'no', t: 'العملية' }, { k: 'at', t: 'الوقت', v: m => m.at.slice(0, 16).replace('T', ' ') }, { k: 's', t: 'من', v: m => (m.snap.src.no || '') + ' ' + m.snap.src.name }, { k: 'd', t: 'إلى', v: m => (m.snap.dst.no || '') + ' ' + m.snap.dst.name }, { k: 'r', t: 'مراجع منقولة', f: 'num', v: m => m.refs.length }, { k: 'u', t: 'الحالة', v: m => m.undone ? 'متراجع عنه' : 'مدموج' }], ms, { onRow: 1, empty: 'لا يوجد' })}</div>`;
  },
  set() {
    const R0 = crmRules(), st = S.settings, chs = st.crmChannels || {}, ret = crmRetention();
    return `<div class="card"><h3>قواعد التصنيف التلقائي</h3><div class="form-grid" id="rs-f">${[['newDays', 'عميل جديد: أول شراء خلال (يوم)'], ['activeDays', 'عميل نشط: آخر شراء خلال (يوم)'], ['stopDays', 'متوقف: بدون شراء منذ (يوم)'], ['loyalCount', 'عميل دائم: عدد بيانات البيع ≥'], ['vipSpend', 'VIP: إجمالي المشتريات ≥ (ر.س)'], ['highSpend', 'عالي الإنفاق ≥ (ر.س)'], ['lowSpend', 'قليل الشراء < (ر.س)'], ['interestPct', 'الاهتمام: نسبة المجموعة من مشترياته ≥ %'], ['attrDays', 'إسناد الحملة: أيام بعد نهايتها'], ['retainYears', 'مدة الاحتفاظ بالبيانات (سنة)']].map(([k, t]) => fld(t, `<input name="${k}" type="number" value="${esc(R0[k])}">`)).join('')}${fld('رابط المعرض/الموقع في الرسائل', `<input name="crmLink" dir="ltr" value="${esc(st.crmLink || '')}">`, 'wide')}</div><button class="btn primary" id="rs-save">حفظ القواعد</button></div>
      <div class="card"><h3>قنوات الإرسال الآلي</h3><p class="muted small">الإرسال الآلي يتم فقط عبر دالة خادم (Supabase Edge Function) تحفظ مفاتيح المزود كأسرار — لا تُكتب أي مفاتيح في البرنامج. بدون دالة متصلة: الإرسال يدوي (فتح واتساب ثم تأكيد) أو تصدير الرسائل، ويُوضَّح أنه لم يُرسل آلياً.</p>
        ${table([{ k: 't', t: 'القناة' }, { k: 's', t: 'الحالة', f: 'html', v: x => crmChannelOn(x.ch) ? badge('متصلة', 'ok') : badge('غير متصلة', 'muted') }, { k: 'f', t: 'اسم دالة الخادم', f: 'html', v: x => `<input class="ch-fn" data-ch="${x.ch}" dir="ltr" value="${esc((chs[x.ch] || {}).fn || '')}" placeholder="crm-send-${x.ch}">` }], Object.entries(CRM_CH).map(([ch, t]) => ({ ch, t })))}
        <button class="btn" id="ch-save">حفظ القنوات</button><p class="muted small">المزودون المقترحون: WhatsApp Business Platform (Cloud API من Meta)، ومزود SMS مرخّص من هيئة الاتصالات مع اسم مرسل معتمد، وخدمة بريد (SMTP/API). كل رسالة تحمل مفتاح منع تكرار ويُسجل رقمها لدى المزود.</p></div>
      <div class="card"><h3>الاحتفاظ والحذف</h3><p class="muted small">المرشحون لإخفاء الهوية: لا شراء ولا تواصل منذ ${esc(R0.retainYears)} سنوات ورصيدهم صفر. المستندات تبقى (متطلبات الزكاة والضريبة) ويُمسح الاسم والجوالات والبريد والعنوان فقط.</p>${table([{ k: 'n', t: 'العميل', v: x => x.c.name }, { k: 'l', t: 'آخر نشاط', v: x => x.last }], ret, { onRow: canX('crm_merge') ? 1 : 0, empty: 'لا يوجد مرشحون' })}</div>`;
  }
};

/* ---------- الشريحة ---------- */
function crmSegForm(s) {
  const tagsAll = ['عميل جديد', 'عميل نشط', 'عميل دائم', 'عميل مميز VIP', 'عميل عالي الإنفاق', 'عميل قليل الشراء', 'عميل متوقف عن الشراء', 'لم يشتر منذ 3 أشهر', 'لم يشتر منذ 6 أشهر', 'لم يشتر منذ سنة', 'عميل مشاريع', 'عميل تجاري', 'عميل أفراد', ...CRM_INTERESTS.map(x => x[0])];
  const ck = (name, v, on) => `<label class="chk crm-ck"><input type="checkbox" name="${name}" value="${esc(v)}" ${on ? 'checked' : ''}> ${esc(v)}</label>`;
  return `<div class="form-grid">${fld('اشتروا من المجموعات', `<div class="crm-cks">${DEPTS.map(d => ck('depts', d, (s.depts || []).includes(d))).join('')}</div>`, 'wide')}
    ${fld('اشتروا صنفاً (اسم/رقم)', `<input name="item" value="${esc(s.item || '')}">`)}${fld('المدن (افصل بفاصلة)', `<input name="cities" value="${esc((s.cities || []).join('، '))}">`)}
    ${fld('لم يشتروا منذ (يوم) ≥', `<input name="idleDays" type="number" value="${esc(s.idleDays || '')}">`)}${fld('إجمالي المشتريات ≥', `<input name="minSpend" type="number" value="${esc(s.minSpend || '')}">`)}
    ${fld('اشتروا خلال موسم: من', `<input name="boughtFrom" type="date" value="${esc(s.boughtFrom || '')}">`)}${fld('إلى', `<input name="boughtTo" type="date" value="${esc(s.boughtTo || '')}">`)}
    ${fld('التصنيف (كلها لازم تنطبق)', `<div class="crm-cks">${tagsAll.map(t => ck('tags', t, (s.tags || []).includes(t))).join('')}</div>`, 'wide')}</div>`;
}
function crmReadSeg(root) {
  const v = n => { const e = $(`[name="${n}"]`, root); return e ? e.value.trim() : ''; }, cks = n => $$(`[name="${n}"]:checked`, root).map(e => e.value);
  return { depts: cks('depts'), tags: cks('tags'), item: v('item'), cities: v('cities').split(/[،,]/).map(x => x.trim()).filter(Boolean), idleDays: num(v('idleDays')) || '', minSpend: num(v('minSpend')) || '', boughtFrom: v('boughtFrom'), boughtTo: v('boughtTo') };
}
const CRM_SEG_PRE = { carpet: { depts: ['قطع سجاد', 'سجاد المساجد'] }, mok: { depts: ['موكيت سادة', 'موكيت سجاد', 'بلاطات الموكيت'] }, grass: { depts: ['الإنجيلة الصناعية'] }, idle: { idleDays: 180 }, top: { tags: ['عميل عالي الإنفاق'] }, proj: { tags: ['عميل مشاريع'] } };
function crmSegResult(seg) {
  const L = crmSegment(seg);
  return kpis([{ t: 'عدد العملاء في الشريحة', v: L.length }, ...Object.entries(CRM_CH).map(([ch, t]) => ({ t: 'يقبلون ' + t, v: L.filter(x => crmConsent(x.c, ch) && crmContactOf(x.c, ch)).length }))])
    + `<div class="row-btns"><button class="btn primary" id="sg-camp">📣 إنشاء حملة لهذه الشريحة</button></div>`
    + table([{ k: 'n', t: 'العميل', v: x => x.c.name }, { k: 'city', t: 'المدينة', v: x => x.c.city || '' }, { k: 's', t: 'الحالة', v: x => x.st.status }, { k: 'sp', t: 'المشتريات', f: 'money', v: x => x.st.spent }, { k: 'l', t: 'آخر شراء', v: x => x.st.last }, { k: 'c', t: 'الموافقات', v: x => Object.keys(CRM_CH).filter(ch => crmConsent(x.c, ch)).map(ch => CRM_CH[ch]).join('، ') || '—' }], L.slice(0, 300), { onRow: 1 });
}

/* ---------- الحملة ---------- */
async function crmCampModal(k0) {
  const k = k0 ? JSON.parse(JSON.stringify(k0)) : { ch: 'wa', start: today(), end: addDays(today(), 14), seg: CRM_SEG_DRAFT || {}, depts: [], disc: '', cost: '', attrDays: crmRules().attrDays, text: crmTemplates()[0].x };
  const res = await modal(k0 ? 'تعديل حملة ' + k0.no : 'حملة تسويقية جديدة', `<div class="form-grid">${fld('اسم الحملة', `<input name="name" value="${esc(k.name || '')}" placeholder="مثال: تخفيضات السجاد والموكيت">`)}${fld('القناة', `<select name="ch">${Object.entries(CRM_CH).map(([v, t]) => opt(v, t, k.ch)).join('')}</select>`)}
    ${fld('الوصف', `<input name="desc" value="${esc(k.desc || '')}">`, 'wide')}${fld('تاريخ البداية', `<input type="date" name="start" value="${esc(k.start)}">`)}${fld('تاريخ النهاية', `<input type="date" name="end" value="${esc(k.end)}">`)}
    ${fld('نسبة التخفيض %', `<input type="number" name="disc" value="${esc(k.disc)}">`)}${fld('الأصناف المشمولة (اسم/رقم)', `<input name="items" value="${esc(k.items || '')}">`)}
    ${fld('وصف الصنف في الرسالة {الصنف}', `<input name="itemLabel" value="${esc(k.itemLabel || '')}" placeholder="السجاد والموكيت">`)}${fld('موعد الإرسال المخطط', `<input type="datetime-local" name="sendAt" value="${esc(k.sendAt || '')}">`)}
    ${fld('تكلفة الحملة (ر.س)', `<input type="number" name="cost" value="${esc(k.cost)}">`)}${fld('أيام الإسناد بعد النهاية', `<input type="number" name="attrDays" value="${esc(k.attrDays)}">`)}
    ${fld('القالب', `<select id="ck-tpl">${opt('', '— اختر قالباً —', '')}${crmTemplates().map(t => opt(t.id, t.t, '')).join('')}</select>`)}${fld('رابط في الرسالة {الرابط}', `<input name="link" dir="ltr" value="${esc(k.link || '')}">`)}
    ${fld('نص الرسالة', `<textarea name="text" rows="4">${esc(k.text || '')}</textarea>`, 'wide')}</div>
    <h4>المجموعات المشمولة (لإسناد المبيعات)</h4><div class="crm-cks">${DEPTS.map(d => `<label class="chk crm-ck"><input type="checkbox" class="ck-dep" value="${esc(d)}" ${(k.depts || []).includes(d) ? 'checked' : ''}> ${esc(d)}</label>`).join('')}</div>
    <h4>الشريحة المستهدفة</h4><div id="ck-seg">${crmSegForm(k.seg || {})}</div><div id="ck-cnt" class="muted"></div>
    <h4>معاينة</h4><pre class="crm-prev" id="ck-prev"></pre>`, {
    wide: true, onOpen: ov => {
      const upd = () => { const f = readForm(ov), seg = crmReadSeg($('#ck-seg', ov)); const A = crmAudience({ seg, ch: f.ch }); $('#ck-cnt', ov).textContent = `الشريحة: ${A.all.length} عميل — المؤهلون (موافقة ${CRM_CH[f.ch]}): ${A.ok.length} — المستبعدون: ${A.ex.length}`; $('#ck-prev', ov).textContent = crmRender(f.text, { name: 'أبو محمد' }, { item: f.itemLabel || $$('.ck-dep:checked', ov).map(e => e.value).join(' و '), offer: f.disc ? f.disc + '%' : '', link: f.link }); };
      $('#ck-tpl', ov).onchange = e => { const t = crmTemplates().find(x => x.id === e.target.value); if (t) { $('[name="text"]', ov).value = t.x; upd(); } };
      ov.addEventListener('input', debounce(upd, 200)); ov.addEventListener('change', debounce(upd, 200)); upd();
    },
    actions: [{ label: 'حفظ كمسودة', cls: 'primary', onClick: ov => { const f = readForm(ov); const o = k0 || {}; Object.assign(o, { name: f.name, ch: f.ch, desc: f.desc, start: f.start, end: f.end, disc: num(f.disc) || '', items: f.items, itemLabel: f.itemLabel, sendAt: f.sendAt, cost: num(f.cost), attrDays: num(f.attrDays), link: f.link, text: f.text, depts: $$('.ck-dep:checked', ov).map(e => e.value), seg: crmReadSeg($('#ck-seg', ov)) }); return crmSaveCampaign(o); } }, { label: 'إلغاء', value: null }]
  });
  if (res) go('#/crm?t=camp&id=' + res.id);
}
function crmCampView(k) {
  const S0 = crmCampaignStats(k), A = ['draft', 'approved'].includes(k.status) ? crmAudience(k) : null;
  const auto = crmChannelOn(k.ch), recs = k.recipients || [];
  const exWhy = {}; (A ? A.ex : []).forEach(x => exWhy[x.why] = (exWhy[x.why] || 0) + 1);
  const acts = [];
  if (k.status === 'draft' && canX('crm_mkt')) acts.push('<button class="btn" id="kv-edit">✏ تعديل</button>');
  if (k.status === 'draft' && canX('crm_ok')) acts.push('<button class="btn primary" id="kv-ok">✔ اعتماد الحملة</button>');
  if (['approved', 'running'].includes(k.status) && canX('crm_mkt') && k.end >= today()) acts.push('<button class="btn primary" id="kv-prep">📨 تجهيز الرسائل للمؤهلين</button>');
  if (['approved', 'running'].includes(k.status) && canX('crm_ok') && !recs.some(r => CRM_SENT.includes(r.st))) acts.push('<button class="btn" id="kv-back">↩ إرجاع لمسودة</button>');
  if (recs.length && canX('crm_export')) acts.push('<button class="btn" id="kv-csv">⬇ تصدير الرسائل (CSV)</button>');
  if (auto && recs.some(r => ['prepared', 'failed'].includes(r.st))) acts.push('<button class="btn" id="kv-auto">🚀 إرسال آلي عبر المزود</button>');
  if (k.status !== 'cancelled' && k.status !== 'ended' && canX('crm_ok')) acts.push('<button class="btn danger" id="kv-end">إنهاء الحملة</button>');
  return `<div class="card"><div class="toolbar"><a class="btn" href="#/crm?t=camp">→ الحملات</a>${acts.join('')}</div>
    <h3>${esc(k.no)} — ${esc(k.name)} ${badge(CRM_CAMP_ST[k.status], k.status === 'running' ? 'ok' : k.status === 'draft' ? 'muted' : 'info')}</h3>
    <p class="muted">${esc(k.desc || '')} · ${esc(CRM_CH[k.ch])} · ${esc(k.start)} ← ${esc(k.end)}${k.disc ? ' · خصم ' + esc(k.disc) + '%' : ''}${(k.depts || []).length ? ' · ' + esc(k.depts.join('، ')) : ''}${k.approvedBy ? ' · اعتمدها ' + esc(userName(k.approvedBy)) : ''}</p>
    ${kpis([{ t: 'المستهدفون', v: S0.targeted }, { t: 'مستبعدون (موافقة/منع)', v: A ? A.ex.length : S0.excluded }, { t: 'جاهزة لم تُرسل', v: S0.prepared }, { t: 'فُتح واتساب (غير مؤكد)', v: S0.opened }, { t: 'أُرسلت فعلاً', v: S0.sent, cls: 'ok' }, { t: 'وصلت (تقرير المزود)', v: auto ? S0.delivered : 'غير متاح' }, { t: 'فشلت', v: S0.failed, cls: S0.failed ? 'bad' : '' }, { t: 'موقوفة (ألغت الاشتراك)', v: S0.suppressed }])}
    ${kpis([{ t: 'عادوا للشراء', v: S0.buyers }, { t: 'مبيعات مُسندة (شامل)', v: money(S0.sales) }, ...(canCost() ? [{ t: 'ربح مُسند', v: S0.profit === null ? 'غير متاح' : money(S0.profit) }] : []), { t: 'تكلفة الحملة', v: money(S0.cost) }, ...(canCost() ? [{ t: 'العائد ROI', v: S0.roi === null ? '—' : S0.roi + '%' }] : [])])}
    <p class="muted small">طريقة الإسناد: عميل أُرسلت له رسالة مؤكدة (يدوياً أو من المزود) واشترى بعد الإرسال وحتى ${esc(k.attrDays ?? crmRules().attrDays)} يوماً بعد نهاية الحملة${(k.depts || []).length || k.items ? '، وتُحسب أصناف نطاق الحملة فقط' : ''}. فتح الرسالة أو الرابط ليس شراءً.${auto ? '' : ' القناة غير متصلة بمزود: «وصلت/تفاعل» غير متاحة.'}</p>
    <h4>نص الرسالة</h4><pre class="crm-prev">${esc(crmRender(k.text, { name: '{الاسم}' }, { item: k.itemLabel || (k.depts || []).join(' و '), offer: k.disc ? k.disc + '%' : '', link: k.link }))}</pre>
    ${A ? `<h4>الجمهور قبل الإطلاق</h4><p>الشريحة: <b>${A.all.length}</b> عميل — المؤهلون: <b>${A.ok.length}</b>${Object.entries(exWhy).map(([w, n]) => ` — ${esc(w)}: ${n}`).join('')}</p>` : ''}</div>
    ${recs.length ? `<div class="card"><h3>الرسائل <small class="muted">${recs.length}</small></h3>${table([{ k: 'n', t: 'العميل', v: r => (cust(r.c) || {}).name || '' }, { k: 'to', t: 'إلى', f: 'html', v: r => `<span dir="ltr">${esc(r.to)}</span>` }, { k: 'st', t: 'الحالة', v: r => CRM_REC_ST[r.st] + (r.why ? ' — ' + r.why : '') + (r.err ? ' — ' + r.err : '') }, { k: 'by', t: 'بواسطة', v: r => r.by ? userName(r.by) : '' }, { k: 'a', t: 'إجراء', f: 'html', v: r => ['prepared', 'opened', 'failed'].includes(r.st) ? `${r.ch === 'wa' ? `<button class="btn sm kr-wa" data-c="${esc(r.c)}">💬 فتح واتساب</button>` : ''}<button class="btn sm kr-ok" data-c="${esc(r.c)}">✔ أُرسلت يدوياً</button><button class="btn sm kr-bad" data-c="${esc(r.c)}">✖ فشلت</button>` : '' }], recs)}</div>` : ''}`;
}

/* ---------- ملف العميل الشامل ---------- */
const C360_TABS = [['info', 'المعلومات'], ['invs', 'بيانات البيع'], ['pays', 'المدفوعات'], ['items', 'الأصناف'], ['rets', 'المرتجعات'], ['quotes', 'عروض الأسعار'], ['proj', 'المشاريع والتركيب'], ['notes', 'الملاحظات'], ['comms', 'سجل التواصل'], ['camps', 'الحملات'], ['consent', 'الموافقات التسويقية'], ['behav', 'تحليل السلوك']];
const _c360Seen = new Set();
const C360_EXT = {};
route('c360', id => {
  guard('crm');
  let c = cust(id); if (c && c.mergedInto) { toast('هذا الملف مدموج في ملف آخر'); return go('#/c360/' + c.mergedInto); }
  if (!c || !crmVisible(c)) { view().innerHTML = '<div class="card"><h3>العميل غير موجود أو خارج صلاحيتك</h3></div>'; return; }
  if (!_c360Seen.has(c.id)) { _c360Seen.add(c.id); logAct('عرض ملف عميل', (c.no || '') + ' ' + c.name, c.id); }
  setTitle('ملف العميل: ' + c.name);
  const tab = C360_TABS.some(t => t[0] === CUR.q.get('t')) ? CUR.q.get('t') : (CUR.q.get('d') ? 'invs' : 'info');
  const st = crmStats(c), b = crmB(c.id), ph = crmPhones(c)[0] || '', hl = CUR.q.get('d') || '';
  const head = `<div class="card c360-h"><div class="c360-id"><h2>${esc(c.name)} <small class="muted">${esc(c.no || '')}</small></h2><div>${crmBadge(st.status)} ${crmTagsHtml(st.tags)}</div>
      <div class="muted small">${ph ? `<span dir="ltr">${esc(crmPhones(c).join(' · '))}</span>` : 'بدون جوال'}${c.city ? ' · ' + esc(c.city) : ''}${c.ownerId ? ' · المسؤول: ' + esc(userName(c.ownerId)) : ''}</div></div>
    <div class="row-btns c360-act">${ph ? `<a class="btn" href="${esc(crmTel(ph))}" id="cc-call">📞 اتصال</a><button class="btn wa" id="cc-wa">💬 واتساب</button><button class="btn" id="cc-copy">📋 نسخ الرقم</button>` : ''}<button class="btn primary" id="cc-log">✍ تسجيل تواصل</button><button class="btn" id="cc-edit">✏ تعديل</button>
      <a class="btn" href="#/doc/inv/new?customer=${esc(c.id)}">🧾 بيان بيع</a><a class="btn" href="#/doc/quote/new?customer=${esc(c.id)}">📝 عرض سعر</a>${can('accounting') || can('sales') ? `<a class="btn" href="#/doc/rv/new?customer=${esc(c.id)}">💵 سند قبض</a>` : ''}</div></div>
    ${kpis([{ t: 'إجمالي المشتريات', v: money(st.sales) }, { t: 'إجمالي المدفوعات', v: money(st.paid) }, { t: 'المتبقي', v: money(st.due), cls: st.due > 0.01 ? 'warn' : 'ok' }, { t: 'عدد بيانات البيع', v: st.n }, { t: 'متوسط الشراء', v: money(st.avg) }, { t: 'آخر شراء', v: st.last || '—', s: st.days != null ? 'منذ ' + st.days + ' يوم' : '' }, { t: 'أكثر مجموعة', v: st.deptTop || '—' }])}
    <div class="card"><div class="chips c360-tabs">${C360_TABS.map(t => `<a class="chip ${t[0] === tab ? 'on' : ''}" href="#/c360/${esc(c.id)}?t=${t[0]}">${esc(t[1])}</a>`).join('')}</div></div>`;
  const invCols = [{ k: 'no', t: 'بيان البيع', f: 'html', v: d => `<b dir="ltr">${esc(d.no)}</b>` }, { k: 'date', t: 'التاريخ' }, { k: 'it', t: 'الأصناف', v: crmItemsText }, { k: 't', t: 'الإجمالي', f: 'money', v: d => docTotals(d).total }, { k: 'p', t: 'المدفوع', f: 'money', v: invPaid }, { k: 'r', t: 'المرتجع', f: 'money', v: invReturned }, { k: 'due', t: 'المتبقي', f: 'money', v: invDue }, { k: 's', t: 'الحالة', v: crmInvStatus }, { k: 'm', t: 'طريقة الدفع', v: d => PAY[d.method] || d.method || '' }, { k: 'sl', t: 'البائع', v: d => d.seller ? userName(d.seller) : '' }];
  const T = {
    info: () => `<div class="card"><div class="c360-info">${[['رقم العميل', c.no], ['الاسم', c.name], ['الجوال الأساسي', crmPhone(c.phone)], ['جوالات إضافية', (c.phones || []).join('، ')], ['البريد', c.email], ['المدينة', c.city], ['الحي/المنطقة', c.area], ['العنوان', c.address], ['نوع العميل', st.type], ['الرقم الضريبي', c.vatNo], ['أول شراء', st.first], ['آخر شراء', st.last], ['عدد بيانات البيع', st.n], ['إجمالي المشتريات', money(st.sales)], ['المسدد', money(st.paid)], ['المتبقي', money(st.due)], ['المرتجعات', money(st.returns)], ['المبالغ المستردة', money(st.refunded)], ['متوسط البيان', money(st.avg)], ['متوسط الفترة بين المشتريات', st.avgGap != null ? st.avgGap + ' يوم' : '—'], ['الموظف المسؤول', c.ownerId ? userName(c.ownerId) : '—'], ['تفضيل التواصل', c.contactPref || '—'], ['الحالة', st.status], ['التصنيف', st.tags.join('، ')], ['الموافقة التسويقية', Object.keys(CRM_CH).filter(ch => crmConsent(c, ch)).map(ch => CRM_CH[ch]).join('، ') || 'لا توجد'], ['تاريخ التسجيل', c.createdAt || '']].map(([k, v]) => `<div><span>${esc(k)}</span><b>${esc(v == null || v === '' ? '—' : v)}</b></div>`).join('')}</div>
      <h4>أكثر الأصناف شراءً</h4>${table([{ k: 'n', t: 'الصنف', v: x => ((item(x.id) || {}).code || '') + ' ' + ((item(x.id) || {}).name || '') }, { k: 'qty', t: 'الكمية', f: 'num' }, { k: 'net', t: 'صافي القيمة', f: 'money' }, { k: 'last', t: 'آخر شراء' }], st.topItems)}
      <h4>آخر الأصناف التي اشتراها</h4>${table([{ k: 'n', t: 'الصنف', v: x => ((item(x.id) || {}).name || '') }, { k: 'last', t: 'التاريخ' }, { k: 'qty', t: 'الكمية', f: 'num' }], st.lastItems)}</div>`,
    invs: () => `<div class="card">${table(invCols, b.invs.slice().sort(by(d => d.date + d.no, true)), { onRow: 1, empty: 'لا توجد بيانات بيع', total: { t: st.sales, due: st.due } })}${b.sos.length || b.dns.length ? `<h4>أوامر البيع وسندات التسليم</h4>${table([{ k: 'no', t: 'المستند' }, { k: 'tt', t: 'النوع', v: d => DOC_TYPES[d.type].t }, { k: 'date', t: 'التاريخ' }, { k: 't', t: 'الإجمالي', f: 'money', v: d => docTotals(d).total }, { k: 's', t: 'الحالة', v: d => STATUS[d.status] || d.status }], [...b.sos, ...b.dns])}` : ''}</div>`,
    pays: () => { const rows = []; for (const p of b.pays) { const al = (p.allocations || []).filter(a => a.amount); if (!al.length) rows.push({ p, a: num(p.amount), inv: '— على الحساب' }); for (const a of al) rows.push({ p, a: num(a.amount), inv: (doc(a.id) || {}).no || '', part: doc(a.id) && num(a.amount) + 0.01 < docTotals(doc(a.id)).total }); } for (const r of b.refunds) rows.push({ p: r, a: -num(r.amount), inv: 'استرداد', ref: 1 }); return `<div class="card">${table([{ k: 'no', t: 'السند', v: r => r.p.no }, { k: 'date', t: 'التاريخ', v: r => r.p.date }, { k: 'a', t: 'المبلغ', f: 'money' }, { k: 'inv', t: 'على بيان البيع' }, { k: 'k', t: 'النوع', v: r => r.ref ? 'مبلغ مسترد' : r.part ? 'دفعة جزئية' : 'سداد' }, { k: 'm', t: 'الوسيلة', v: r => PAY[r.p.method] || r.p.method || '' }], rows.sort(by(r => r.p.date, true)), { empty: 'لا توجد مدفوعات' })}</div>`; },
    items: () => `<div class="card">${table([{ k: 'n', t: 'الصنف', v: x => ((item(x.id) || {}).code || '') + ' ' + ((item(x.id) || {}).name || '') }, { k: 'd', t: 'المجموعة', v: x => (item(x.id) || {}).dept || '' }, { k: 'qty', t: 'الكمية', f: 'num' }, { k: 'n2', t: 'مرات الشراء', f: 'num', v: x => x.n }, { k: 'net', t: 'صافي القيمة', f: 'money' }, { k: 'last', t: 'آخر شراء' }], Object.values(b.items).sort(by(x => x.net, true)), { empty: 'لا يوجد' })}</div>`,
    rets: () => `<div class="card">${table([{ k: 'no', t: 'المرتجع' }, { k: 'date', t: 'التاريخ' }, { k: 'src', t: 'من بيان', v: d => (doc(d.srcId) || {}).no || '' }, { k: 'r', t: 'السبب', v: d => d.reason || '' }, { k: 't', t: 'القيمة', f: 'money', v: d => docTotals(d).total }], b.rets, { onRow: 1, empty: 'لا توجد مرتجعات' })}</div>`,
    quotes: () => `<div class="card">${table([{ k: 'no', t: 'عرض السعر' }, { k: 'date', t: 'التاريخ' }, { k: 't', t: 'القيمة', f: 'money', v: d => docTotals(d).total }, { k: 's', t: 'الحالة', v: d => typeof downstream === 'function' && live(d) && downstream(d).length ? 'تحوّل' : (STATUS[d.status] || d.status) }], b.quotes.slice().reverse(), { onRow: 1, empty: 'لا توجد عروض أسعار' })}</div>`,
    proj: () => `<div class="card"><h4>المشاريع</h4>${table([{ k: 'no', t: 'الرقم' }, { k: 'name', t: 'المشروع' }, { k: 'kind', t: 'النوع' }, { k: 'contractValue', t: 'قيمة العقد', f: 'money' }, { k: 'status', t: 'الحالة' }], b.projects, { empty: 'لا يوجد' })}<h4>التركيبات</h4>${table([{ k: 'no', t: 'الرقم' }, { k: 'date', t: 'التاريخ' }, { k: 'address', t: 'العنوان' }, { k: 'meters', t: 'الأمتار', f: 'num' }, { k: 'status', t: 'الحالة' }], b.installs, { empty: 'لا يوجد' })}</div>`,
    notes: () => `<div class="card"><textarea id="cn-t" rows="6" class="w100" placeholder="ملاحظات داخلية عن العميل">${esc(c.notes || '')}</textarea><button class="btn primary" id="cn-save">حفظ الملاحظات</button></div>`,
    comms: () => `<div class="card">${table([{ k: 'at', t: 'الوقت', v: x => x.at.slice(0, 16).replace('T', ' ') }, { k: 'ch', t: 'الوسيلة', v: x => CRM_CONTACT_CH[x.ch] || x.ch }, { k: 'by', t: 'الموظف', v: x => userName(x.by) }, { k: 'result', t: 'النتيجة' }, { k: 'note', t: 'الملاحظة' }, { k: 'nextDate', t: 'المتابعة القادمة', v: x => x.nextDate ? x.nextDate + (x.done ? ' ✔' : '') : '' }], crmContactsOf(c.id), { empty: 'لا يوجد تواصل مسجل' })}</div>`,
    camps: () => { const rs = (S.crmCampaigns || []).flatMap(k => (k.recipients || []).filter(r => r.c === c.id).map(r => ({ k, r }))); return `<div class="card">${table([{ k: 'no', t: 'الحملة', v: x => x.k.no + ' ' + x.k.name }, { k: 'ch', t: 'القناة', v: x => CRM_CH[x.r.ch] }, { k: 'st', t: 'الحالة', v: x => CRM_REC_ST[x.r.st] }, { k: 'at', t: 'التاريخ', v: x => (x.r.stAt || x.r.at || '').slice(0, 10) }], rs, { empty: 'لم تصله حملات' })}</div>`; },
    consent: () => `<div class="card">${table([{ k: 'ch', t: 'القناة' }, { k: 's', t: 'الحالة', f: 'html', v: x => crmConsent(c, x.k) ? badge('موافق', 'ok') : c.consent && c.consent[x.k] && c.consent[x.k].on === false ? badge('ألغى الاشتراك', 'bad') : badge('لا توجد موافقة', 'muted') }, { k: 'at', t: 'منذ', v: x => ((c.consent || {})[x.k] || {}).at ? c.consent[x.k].at.slice(0, 10) : '' }, { k: 'm', t: 'الطريقة والدليل', v: x => { const v = (c.consent || {})[x.k] || {}; return [v.method, v.proof].filter(Boolean).join(' — '); } }, { k: 'a', t: '', f: 'html', v: x => canX('crm_mkt') || crmVisible(c) ? (crmConsent(c, x.k) ? `<button class="btn sm danger cs-off" data-ch="${x.k}">إلغاء الاشتراك</button>` : `<button class="btn sm cs-on" data-ch="${x.k}">تسجيل موافقة موثّقة</button>`) : '' }], Object.entries(CRM_CH).map(([k, ch]) => ({ k, ch })))}
      <h4>سجل الموافقات</h4>${table([{ k: 'at', t: 'الوقت', v: e => e.at.slice(0, 16).replace('T', ' ') }, { k: 'ch', t: 'القناة', v: e => CRM_CH[e.ch] }, { k: 'on', t: 'الإجراء', v: e => e.on ? 'موافقة' : 'إلغاء' }, { k: 'method', t: 'الطريقة' }, { k: 'src', t: 'المصدر' }, { k: 'proof', t: 'الدليل' }, { k: 'by', t: 'بواسطة', v: e => userName(e.by) }, { k: 'note', t: 'ملاحظة' }], (c.consentLog || []).slice().reverse(), { empty: 'لا يوجد' })}
      <p class="muted small">تسجيل رقم العميل لا يعني موافقته. الإلغاء مجاني وفوري ويوقف الرسائل الجاهزة، ولا يعود إلا بموافقة جديدة موثّقة.</p></div>`,
    behav: () => { const ms = Object.entries(b.months).sort(); const last12 = []; for (let i = 11; i >= 0; i--) { const m = addDays(today().slice(0, 8) + '01', -30 * i).slice(0, 7); last12.push({ m, v: b.months[m] || 0 }); } const mx = Math.max(1, ...last12.map(x => x.v));
      const dep = Object.entries(b.depts).sort((a, x) => x[1] - a[1]); const tot = dep.reduce((a, x) => a + x[1], 0) || 1;
      const nextExp = st.avgGap && st.last ? addDays(st.last, st.avgGap) : '';
      return `<div class="card">${kpis([{ t: 'متوسط الفترة بين المشتريات', v: st.avgGap != null ? st.avgGap + ' يوم' : '—' }, { t: 'الشراء المتوقع التالي', v: nextExp || '—' }, { t: 'أشهر فيها شراء', v: ms.length }, ...(canCost() ? [{ t: 'ربحية العميل (صافي)', v: money(st.profit) }] : [])])}
        <h4>المشتريات آخر 12 شهراً</h4><div class="c360-bars">${last12.map(x => `<div title="${esc(x.m)}: ${fmt(x.v)}"><i style="height:${Math.round(x.v / mx * 100)}%"></i><small>${esc(x.m.slice(5))}</small></div>`).join('')}</div>
        <h4>توزيع المشتريات حسب المجموعة</h4>${table([{ k: 0, t: 'المجموعة', v: x => x[0] }, { k: 1, t: 'صافي القيمة', f: 'money', v: x => x[1] }, { k: 2, t: '%', f: 'pct', v: x => r2(x[1] / tot * 100) }], dep, { empty: 'لا يوجد' })}</div>`; }
  };
  for (const [k, x] of Object.entries(C360_EXT)) T[k] = () => x.html(c, st, b);
  view().innerHTML = `<div class="crm c360">${head}${T[tab]()}</div>`;
  if (C360_EXT[tab] && C360_EXT[tab].bind) C360_EXT[tab].bind(c);
  // ربط
  if ($('#cc-wa')) $('#cc-wa').onclick = () => { window.open(waLink(ph, 'السلام عليكم ' + c.name + '، معك ' + crmCompany()), '_blank', 'noopener'); crmLogContactSilent(c, { ch: 'wa', note: 'فُتح رابط واتساب — ليس تأكيداً للإرسال', status: 'opened' }); commit(); toast('فُتح واتساب — سجّل نتيجة التواصل بعدها'); };
  if ($('#cc-copy')) $('#cc-copy').onclick = async () => { try { await navigator.clipboard.writeText(ph); toast('نُسخ الرقم'); } catch (e) { toast(ph); } };
  if ($('#cc-call')) $('#cc-call').addEventListener('click', () => { crmLogContactSilent(c, { ch: 'call', note: 'بدء اتصال من الملف', status: 'opened' }); commit(); });
  $('#cc-log').onclick = () => crmContactModal(c);
  $('#cc-edit').onclick = async () => { if (await customerModal(c)) ROUTES.c360(c.id); };
  if (tab === 'invs') { const rows = b.invs.slice().sort(by(d => d.date + d.no, true)); bindRows(view(), rows, d => go('#/doc/inv/' + d.id)); if (hl) { const i = rows.findIndex(d => d.id === hl); const tr = $$('tr.click')[i]; if (tr) { tr.classList.add('hl'); tr.scrollIntoView({ block: 'center' }); } } }
  if (tab === 'rets') bindRows(view(), b.rets, d => go('#/doc/sret/' + d.id));
  if (tab === 'quotes') bindRows(view(), b.quotes.slice().reverse(), d => go('#/doc/quote/' + d.id));
  if (tab === 'notes') $('#cn-save').onclick = () => { c.notes = $('#cn-t').value; logAct('تعديل ملاحظات عميل', c.name, c.id); commit(); toast('حُفظت الملاحظات'); };
  if (tab === 'consent') {
    $$('.cs-off').forEach(btn => btn.onclick = async () => { const why = await promptBox('إلغاء الاشتراك — ' + CRM_CH[btn.dataset.ch], 'السبب/الملاحظة (اختياري)', ''); if (why === null) return; crmSetConsent(c, btn.dataset.ch, false, { method: 'طلب العميل', note: why }); toast('أُلغي الاشتراك فوراً'); ROUTES.c360(c.id); });
    $$('.cs-on').forEach(btn => btn.onclick = () => crmConsentModal(c, btn.dataset.ch));
  }
});
async function crmConsentModal(c, ch) {
  const r = await modal('موافقة موثّقة — ' + CRM_CH[ch], `<p class="muted small">سجّل الموافقة فقط إذا وافق العميل صراحةً على استقبال العروض عبر ${esc(CRM_CH[ch])}.</p><div class="form-grid">${fld('طريقة التسجيل', `<select name="method">${CRM_CONSENT_METHODS.map(m => opt(m, m)).join('')}</select>`)}${fld('المصدر', `<input name="src" placeholder="المعرض / الموقع / حملة…">`)}${fld('الدليل (رقم النموذج، صورة، رسالة العميل…)', '<input name="proof">', 'wide')}${fld('ملاحظة', '<input name="note">', 'wide')}</div>`, { actions: [{ label: 'تسجيل الموافقة', cls: 'primary', onClick: ov => { const f = readForm(ov); crmSetConsent(c, ch, true, f); return true; } }, { label: 'إلغاء', value: null }] });
  if (r) { toast('سُجلت الموافقة'); ROUTES.c360(c.id); }
}
async function crmContactModal(c, pre = {}) {
  const r = await modal('تسجيل تواصل — ' + c.name, `<div class="form-grid">${fld('الوسيلة', `<select name="ch">${Object.entries(CRM_CONTACT_CH).map(([v, t]) => opt(v, t, pre.ch || 'call')).join('')}</select>`)}${fld('النتيجة', `<select name="result">${CRM_RESULTS.map(x => opt(x, x)).join('')}</select>`)}${fld('ملاحظة', '<input name="note">', 'wide')}${fld('موعد المتابعة القادمة', '<input type="date" name="nextDate">')}</div><p class="muted small">«طلب إيقاف الرسائل» يلغي الموافقات التسويقية فوراً.</p>`, { actions: [{ label: 'حفظ', cls: 'primary', onClick: ov => crmLogContact(c, { ...readForm(ov), closeId: pre.closeId }) }, { label: 'إلغاء', value: null }] });
  if (r) { toast('سُجل التواصل'); ROUTES[CUR.name](...(CUR.args || [])); }
}

/* ---------- الربط ---------- */
const CRM_BIND = {
  dash() { const D = crmDashData(); const top = D.buyers.slice().sort(by(x => x.st.spent, true)).slice(0, 10); bindRows($('.crm-grid .card'), top, x => go('#/c360/' + x.c.id)); },
  search() {
    $('#cs-f').onsubmit = e => { e.preventDefault(); const f = readForm(e.target); go('#/crm?' + new URLSearchParams({ t: 'search', ...Object.fromEntries(Object.entries(f).filter(x => String(x[1]).trim())) })); };
    const q = CUR.q, has = ['q', 'amount', 'amtFrom', 'amtTo', 'item', 'from', 'to', 'city', 'seller'].some(k => q.get(k));
    if (has) { const rows = crmSearch(Object.fromEntries(['q', 'amount', 'tol', 'amtFrom', 'amtTo', 'item', 'from', 'to', 'city', 'seller'].map(k => [k, q.get(k) || '']))); bindRows(view(), rows, r => go('#/c360/' + r.custId + (r.docId && r.type === 'inv' ? '?t=invs&d=' + r.docId : r.type === 'quote' ? '?t=quotes' : r.type === 'sret' ? '?t=rets' : r.type === 'rv' || r.type === 'pv' ? '?t=pays' : ''))); }
    const i = $('#cs-q'); if (i) { i.focus(); i.setSelectionRange(i.value.length, i.value.length); }
  },
  list() {
    const q = CUR.q, sf = q.get('st') || '', tg = q.get('tag') || '';
    const all = crmCustomers().map(c => ({ c, st: crmStats(c) })).filter(x => (!sf || x.st.status === sf) && (!tg || x.st.tags.includes(tg))).sort(by(x => x.st.spent, true));
    const cols = [{ k: 'no', t: 'الرقم', v: x => x.c.no || '' }, { k: 'name', t: 'الاسم', v: x => x.c.name }, { k: 'ph', t: 'الجوال', f: 'html', v: x => `<span dir="ltr">${esc(crmPhones(x.c)[0] || '')}</span>` }, { k: 'city', t: 'المدينة', v: x => x.c.city || '' }, { k: 's', t: 'الحالة', f: 'html', v: x => crmBadge(x.st.status) }, { k: 'n', t: 'بيانات', f: 'num', v: x => x.st.n }, { k: 'sp', t: 'المشتريات', f: 'money', v: x => x.st.spent }, { k: 'due', t: 'المتبقي', f: 'money', v: x => x.st.due }, { k: 'l', t: 'آخر شراء', v: x => x.st.last }, { k: 'tg', t: 'التصنيف', f: 'html', v: x => crmTagsHtml(x.st.tags, 3) }];
    const draw = () => { const s = $('#cl-s').value.trim(); const rs = s ? all.filter(x => crmPhoneHit(x.c, s) || crmFuzzy([x.c.name, x.c.no, x.c.city].join(' '), s)) : all; $('#cl-t').innerHTML = table(cols, rs.slice(0, 500), { onRow: 1 }) + (rs.length > 500 ? `<p class="muted">أول 500 من ${rs.length} — استخدم البحث</p>` : ''); bindRows($('#cl-t'), rs.slice(0, 500), x => go('#/c360/' + x.c.id)); };
    $('#cl-s').oninput = debounce(draw, 150); draw();
    $('#cl-st').onchange = e => go(crmLink({ st: e.target.value })); $('#cl-tg').onchange = e => go(crmLink({ tag: e.target.value }));
    $('#cl-new').onclick = async () => { const c = await customerModal(); if (c) go('#/c360/' + c.id); };
  },
  alerts() { const al = crmAlerts(); bindRows(view(), al, a => { if (a.k === 'follow' && a.c) return crmContactModal(a.c, { closeId: a.ref }); if (a.camp) return go('#/crm?t=camp&id=' + a.camp); if (a.c) go('#/c360/' + a.c.id + (a.k === 'quote' ? '?t=quotes' : '')); }); },
  seg() {
    const draw = () => { const seg = crmReadSeg($('#sg-b')); CRM_SEG_DRAFT = seg; const L = crmSegment(seg); $('#sg-r').innerHTML = crmSegResult(seg); bindRows($('#sg-r'), L.slice(0, 300), x => go('#/c360/' + x.c.id)); $('#sg-camp').onclick = () => crmCampModal(); };
    $('#sg-b').addEventListener('input', debounce(draw, 250)); $('#sg-b').addEventListener('change', draw);
    $$('[data-pre]').forEach(btn => btn.onclick = () => { CRM_SEG_DRAFT = { ...CRM_SEG_PRE[btn.dataset.pre] }; $('#sg-b').innerHTML = crmSegForm(CRM_SEG_DRAFT); draw(); });
    draw();
  },
  camp() {
    const id = CUR.q.get('id'), k = id && (S.crmCampaigns || []).find(x => x.id === id);
    if (!k) { const ks = (S.crmCampaigns || []).slice().reverse(); bindRows(view(), ks, x => go('#/crm?t=camp&id=' + x.id)); const n = $('#cp-new'); if (n) n.onclick = () => { CRM_SEG_DRAFT = null; crmCampModal(); }; return; }
    const re = () => ROUTES.crm(), run = f => async () => { try { await f(); } catch (e) { toast(e.message, 'err'); } re(); };
    const B = (sel, f) => { const e = $(sel); if (e) e.onclick = run(f); };
    B('#kv-edit', () => crmCampModal(k));
    B('#kv-ok', async () => { if (await confirmBox('اعتماد الحملة ' + k.no + '؟ بعد الاعتماد يمكن تجهيز الرسائل للعملاء الموافقين فقط.')) crmApprove(k); });
    B('#kv-back', () => crmApprove(k, true));
    B('#kv-prep', () => { const r = crmPrepare(k); toast('جُهزت ' + r.n + ' رسالة — مستبعد ' + r.ex); });
    B('#kv-end', async () => { if (await confirmBox('إنهاء الحملة؟ الرسائل الجاهزة غير المرسلة لن تُرسل.')) { k.status = 'ended'; for (const r of k.recipients || []) if (['prepared', 'opened'].includes(r.st)) { r.st = 'suppressed'; r.why = 'انتهت الحملة'; } logAct('إنهاء حملة', k.no); commit(); } });
    B('#kv-csv', () => { const rows = (k.recipients || []).filter(r => ['prepared', 'opened', 'failed'].includes(r.st)).filter(r => { const c = cust(r.c); return c && crmConsent(c, r.ch); }); const csv = '﻿' + [['العميل', 'إلى', 'الرسالة'], ...rows.map(r => { const c = cust(r.c); return [c.name, r.to, crmMsgFor(k, c)]; })].map(a => a.map(x => '"' + String(x).replace(/"/g, '""') + '"').join(',')).join('\n'); downloadFile('campaign-' + k.no + '.csv', csv, 'text/csv'); logAct('تصدير رسائل حملة', k.no + ' — ' + rows.length + ' رسالة (لم تُرسل آلياً)'); commit(); toast('صُدّرت ' + rows.length + ' رسالة — الإرسال لم يتم آلياً'); });
    B('#kv-auto', async () => { let ok = 0, bad = 0; for (const r of (k.recipients || []).filter(r => ['prepared', 'failed'].includes(r.st) && (r.tries || 0) < 3)) { try { await crmSendAuto(k, r); ok++; } catch (e) { bad++; } } toast('أُرسلت ' + ok + (bad ? ' — فشلت ' + bad : '')); });
    const rec = c => (k.recipients || []).find(r => r.c === c);
    $$('.kr-wa').forEach(btn => btn.onclick = run(() => { const r = rec(btn.dataset.c), c = crmRecGuard(k, r); window.open(waLink(r.to, crmMsgFor(k, c)), '_blank', 'noopener'); if (r.st !== 'opened') crmMarkRec(k, r, 'opened'); }));
    $$('.kr-ok').forEach(btn => btn.onclick = run(async () => { const r = rec(btn.dataset.c); if (await confirmBox('تأكيد أن الرسالة أُرسلت فعلاً للعميل؟')) crmMarkRec(k, r, 'sent_manual'); }));
    $$('.kr-bad').forEach(btn => btn.onclick = run(() => crmMarkRec(k, rec(btn.dataset.c), 'failed', { err: 'تعذر الإرسال' })));
  },
  tpl() {
    const ed = async t0 => { const t = t0 || { id: 'T' + Date.now(), t: '', x: '' }; const r = await modal(t0 ? 'تعديل قالب' : 'قالب جديد', `${fld('اسم القالب', `<input name="t" value="${esc(t.t)}">`)}${fld('النص', `<textarea name="x" rows="5">${esc(t.x)}</textarea>`)}`, { actions: [{ label: 'حفظ', cls: 'primary', onClick: ov => { const f = readForm(ov); if (!f.t.trim() || !f.x.trim()) throw new Error('الاسم والنص مطلوبان'); const L = crmTemplates().map(x => ({ ...x })); const i = L.findIndex(x => x.id === t.id); const o = { id: t.id, t: f.t.trim(), x: f.x.trim() }; if (i >= 0) L[i] = o; else L.push(o); S.settings.crmTpl = L; logAct('تعديل قوالب الرسائل', o.t); commit(); return true; } }, ...(t0 ? [{ label: 'حذف', cls: 'danger', onClick: () => { S.settings.crmTpl = crmTemplates().filter(x => x.id !== t.id); commit(); return true; } }] : []), { label: 'إلغاء', value: null }] }); if (r) ROUTES.crm(); };
    $('#tp-new').onclick = () => ed(); bindRows(view(), crmTemplates(), ed);
  },
  consent() { bindRows(view(), crmSuppressed(), x => go('#/c360/' + x.c.id + '?t=consent')); },
  dup() {
    const gs = crmDuplicates();
    $$('.dp-go').forEach(btn => btn.onclick = async () => { const g = gs[+btn.dataset.g], dst = $(`.dp-dst[data-g="${btn.dataset.g}"]`).value, srcs = g.cs.filter(c => c.id !== dst); if (!await confirmBox(`دمج ${srcs.map(c => c.name).join('، ')} في ${cust(dst).name}؟\nتنتقل كل بيانات البيع والسندات والقيود، ويُحفظ سجل للتراجع.`)) return; try { for (const s of srcs) crmMerge(s.id, dst); toast('تم الدمج والتحقق من المجاميع'); } catch (e) { toast(e.message, 'err'); } ROUTES.crm(); });
    const ms = (S.crmMerges || []).slice().reverse(); bindRows($$('.card')[2] || view(), ms, async m => { if (m.undone) return; if (await confirmBox('التراجع عن الدمج ' + m.no + '؟ ترجع كل المراجع للملف الأصلي.')) { try { crmUnmerge(m.id); toast('تم التراجع'); } catch (e) { toast(e.message, 'err'); } ROUTES.crm(); } });
  },
  set() {
    $('#rs-save').onclick = () => { const f = readForm($('#rs-f')); S.settings.crmLink = f.crmLink; delete f.crmLink; S.settings.crmRules = Object.fromEntries(Object.entries(f).map(([k, v]) => [k, num(v)])); _crmIdx = null; logAct('تعديل قواعد تصنيف العملاء', JSON.stringify(S.settings.crmRules)); commit(); toast('حُفظت القواعد'); };
    $('#ch-save').onclick = () => { const o = {}; $$('.ch-fn').forEach(i => { if (i.value.trim()) o[i.dataset.ch] = { fn: i.value.trim().replace(/[^a-z0-9\-_]/gi, '') }; }); S.settings.crmChannels = o; logAct('تعديل قنوات الإرسال', Object.keys(o).join('، ') || 'بدون'); commit(); toast('حُفظت القنوات'); ROUTES.crm(); };
    if (canX('crm_merge')) { const ret = crmRetention(); bindRows($$('.card')[3] || view(), ret, async x => { if (await confirmBox('إخفاء هوية ' + x.c.name + '؟ يُمسح الاسم والجوالات والبريد والعنوان، وتبقى المستندات.')) { try { crmAnonymize(x.c); toast('تم'); } catch (e) { toast(e.message, 'err'); } ROUTES.crm(); } }); }
  }
};

/* ---------- تقارير «العملاء (CRM)» ---------- */
const crmPer = F => { const out = {}; for (const d of docsOf('inv', d => live(d) && d.partner && inP(d.date, F) && inB(d.branch, F))) { const c = cust(d.partner); if (!c || c.cash || !crmVisible(c)) continue; const o = out[c.id] || (out[c.id] = { c, n: 0, v: 0, net: 0, cogs: 0 }); const T = docTotals(d); o.n++; o.v = r2(o.v + T.total); o.net = r2(o.net + T.net); o.cogs = r2(o.cogs + sum(d.lines || [], l => num(l.qty) * num(l.cost))); } return Object.values(out); };
const crmCustCols = [C('no', 'الرقم'), C('name', 'العميل'), C('phone', 'الجوال')];
const crmRowBase = c => ({ no: c.no || '', name: c.name, phone: crmPhones(c)[0] || '' });
R('c-top-spend', CRMC, 'العملاء الأعلى إنفاقاً', F => { const rows = crmPer(F).map(o => ({ ...crmRowBase(o.c), n: o.n, v: o.v, avg: r2(o.v / o.n) })).sort(by(r => r.v, true)); return { cols: [...crmCustCols, C('n', 'بيانات البيع', 'num'), C('v', 'المشتريات (شامل)', 'money'), C('avg', 'متوسط البيان', 'money')], rows, total: totals(rows, ['n', 'v']) }; });
R('c-top-count', CRMC, 'العملاء الأكثر شراءً (عدد بيانات البيع)', F => { const rows = crmPer(F).map(o => ({ ...crmRowBase(o.c), n: o.n, v: o.v })).sort(by(r => r.n, true)); return { cols: [...crmCustCols, C('n', 'بيانات البيع', 'num'), C('v', 'المشتريات', 'money')], rows, total: totals(rows, ['n', 'v']) }; });
R('c-profit', CRMC, 'العملاء الأعلى ربحية', F => { const rows = crmPer(F).map(o => ({ ...crmRowBase(o.c), net: o.net, cogs: o.cogs, gp: r2(o.net - o.cogs), m: o.net ? r2((o.net - o.cogs) / o.net * 100) : 0 })).sort(by(r => r.gp, true)); return { cols: [...crmCustCols, C('net', 'صافي المبيعات', 'money'), C('cogs', 'التكلفة', 'money'), C('gp', 'مجمل الربح', 'money'), C('m', 'الهامش %', 'pct')], rows, total: totals(rows, ['net', 'cogs', 'gp']), note: 'صافي المبيعات قبل الضريبة − تكلفة البضاعة المسجلة على أسطر بيانات البيع.' }; }, { cost: 1 });
R('c-freq', CRMC, 'العملاء الأكثر تكراراً ومتوسط الفترة بين المشتريات', F => { const rows = crmCustomers().map(c => ({ c, st: crmStats(c) })).filter(x => x.st.n >= 2).map(x => ({ ...crmRowBase(x.c), n: x.st.n, gap: x.st.avgGap, first: x.st.first, last: x.st.last })).sort(by(r => r.n, true)); return { cols: [...crmCustCols, C('n', 'مرات الشراء', 'num'), C('gap', 'متوسط الفترة (يوم)', 'num'), C('first', 'أول شراء'), C('last', 'آخر شراء')], rows }; }, { asOf: 1 });
R('c-stopped', CRMC, 'العملاء المتوقفون عن الشراء', F => { const R0 = crmRules(); const rows = crmCustomers().map(c => ({ c, st: crmStats(c) })).filter(x => x.st.n && x.st.days >= R0.activeDays).map(x => ({ ...crmRowBase(x.c), last: x.st.last, days: x.st.days, n: x.st.n, v: x.st.spent, st: x.st.status })).sort(by(r => r.v, true)); return { cols: [...crmCustCols, C('last', 'آخر شراء'), C('days', 'منذ (يوم)', 'num'), C('n', 'بيانات سابقة', 'num'), C('v', 'مشترياته', 'money'), C('st', 'الحالة')], rows }; }, { asOf: 1 });
function crmGrowth(F) { const to = F.to || today(), from = F.from || addDays(to, -90), len = daysBetween(from, to) + 1, pf = addDays(from, -len), pt = addDays(from, -1); const cur = crmPer({ ...F, from, to }), prev = crmPer({ ...F, from: pf, to: pt }); const m = {}; for (const o of prev) m[o.c.id] = { c: o.c, p: o.v, v: 0 }; for (const o of cur) (m[o.c.id] = m[o.c.id] || { c: o.c, p: 0, v: 0 }).v = o.v; return Object.values(m).map(x => ({ ...crmRowBase(x.c), p: x.p, v: x.v, d: r2(x.v - x.p), pc: x.p ? r2((x.v - x.p) / x.p * 100) : null })); }
R('c-growth', CRMC, 'العملاء الذين زادت مشترياتهم (مقارنة بالفترة السابقة)', F => { const rows = crmGrowth(F).filter(r => r.d > 0).sort(by(r => r.d, true)); return { cols: [...crmCustCols, C('p', 'الفترة السابقة', 'money'), C('v', 'الفترة الحالية', 'money'), C('d', 'الزيادة', 'money'), C('pc', 'التغير %', 'pct')], rows, note: 'الفترة السابقة بنفس طول الفترة المختارة.' }; });
R('c-decline', CRMC, 'العملاء الذين انخفضت مشترياتهم', F => { const rows = crmGrowth(F).filter(r => r.d < 0).sort(by(r => r.d)); return { cols: [...crmCustCols, C('p', 'الفترة السابقة', 'money'), C('v', 'الفترة الحالية', 'money'), C('d', 'الانخفاض', 'money'), C('pc', 'التغير %', 'pct')], rows, note: 'الفترة السابقة بنفس طول الفترة المختارة.' }; });
R('c-items', CRMC, 'أكثر الأصناف شراءً لكل عميل', F => { const rows = []; for (const c of crmCustomers()) { if (F.customer && c.id !== F.customer) continue; const xs = Object.values(crmB(c.id).items).sort(by(x => x.net, true)).slice(0, 3); xs.forEach((x, i) => { const it = item(x.id) || {}; rows.push({ ...crmRowBase(c), rk: i + 1, it: (it.code || '') + ' ' + (it.name || ''), qty: x.qty, net: x.net, last: x.last }); }); } return { cols: [...crmCustCols, C('rk', 'الترتيب', 'num'), C('it', 'الصنف'), C('qty', 'الكمية', 'num'), C('net', 'صافي القيمة', 'money'), C('last', 'آخر شراء')], rows }; }, { f: ['customer'], asOf: 1 });
R('c-avg', CRMC, 'متوسط قيمة مشتريات العميل', F => { const rows = crmPer(F).map(o => ({ ...crmRowBase(o.c), n: o.n, v: o.v, avg: r2(o.v / o.n) })).sort(by(r => r.avg, true)); const all = sum(rows, 'v'), n = sum(rows, 'n'); return { kpis: [{ t: 'متوسط قيمة العميل', v: money(rows.length ? all / rows.length : 0) }, { t: 'متوسط قيمة البيان', v: money(n ? all / n : 0) }], cols: [...crmCustCols, C('n', 'بيانات', 'num'), C('v', 'المشتريات', 'money'), C('avg', 'المتوسط', 'money')], rows }; });
R('c-expected', CRMC, 'العملاء المتوقع عودتهم للشراء (30 يوماً)', F => { const t = today(), lim = addDays(t, 30); const rows = crmCustomers().map(c => ({ c, st: crmStats(c) })).filter(x => x.st.n >= 2 && x.st.avgGap).map(x => ({ ...crmRowBase(x.c), last: x.st.last, gap: x.st.avgGap, exp: addDays(x.st.last, x.st.avgGap) })).filter(r => r.exp >= addDays(t, -15) && r.exp <= lim).sort(by(r => r.exp)); return { cols: [...crmCustCols, C('last', 'آخر شراء'), C('gap', 'متوسط الفترة', 'num'), C('exp', 'الموعد المتوقع')], rows, note: 'التوقع = آخر شراء + متوسط الفترة بين مشترياته السابقة (عملاء بعمليتي شراء أو أكثر).' }; }, { asOf: 1 });
R('c-follow', CRMC, 'العملاء الذين يحتاجون متابعة', F => { const rows = crmAlerts().filter(a => a.c).map(a => ({ ...crmRowBase(a.c), why: a.t, p: ['', 'عالية', 'متوسطة', 'عادية'][a.p] })); return { cols: [...crmCustCols, C('why', 'السبب'), C('p', 'الأولوية')], rows }; }, { asOf: 1 });
R('c-risk', CRMC, 'العملاء المعرضون للفقد', F => { const rows = crmCustomers().map(c => ({ c, st: crmStats(c) })).filter(x => x.st.n >= 2 && x.st.avgGap && x.st.days > Math.max(2 * x.st.avgGap, 90) && x.st.days < 730).map(x => ({ ...crmRowBase(x.c), last: x.st.last, days: x.st.days, gap: x.st.avgGap, n: x.st.n, v: x.st.spent, why: 'متوسط عودته كل ' + x.st.avgGap + ' يوم، وغائب منذ ' + x.st.days + ' يوم (أكثر من ضعف معدله)' })).sort(by(r => r.v, true)); return { cols: [...crmCustCols, C('last', 'آخر شراء'), C('days', 'غائب منذ (يوم)', 'num'), C('gap', 'معدل الشراء السابق (يوم)', 'num'), C('n', 'عمليات سابقة', 'num'), C('v', 'مشترياته', 'money'), C('why', 'سبب التصنيف')], rows, note: 'المعرض للفقد: اشترى مرتين أو أكثر، وغيابه الحالي أكثر من ضعف متوسط الفترة بين مشترياته (وأكثر من 90 يوماً).' }; }, { asOf: 1 });
R('c-consent', CRMC, 'الموافقات التسويقية حسب القناة', F => { const L = crmCustomers(); const rows = Object.entries(CRM_CH).map(([ch, t]) => ({ t, on: L.filter(c => crmConsent(c, ch)).length, off: L.filter(c => c.consent && c.consent[ch] && c.consent[ch].on === false).length, none: L.filter(c => !(c.consent && c.consent[ch])).length })); return { cols: [C('t', 'القناة'), C('on', 'موافقون', 'num'), C('off', 'ألغوا (قائمة المنع)', 'num'), C('none', 'بدون موافقة', 'num')], rows }; }, { asOf: 1 });
R('c-camps', CRMC, 'نتائج الحملات التسويقية', F => { const rows = (S.crmCampaigns || []).filter(k => (!F.from || k.end >= F.from) && (!F.to || k.start <= F.to)).map(k => { const s = crmCampaignStats(k); return { no: k.no, name: k.name, ch: CRM_CH[k.ch], st: CRM_CAMP_ST[k.status], t: s.targeted, sent: s.sent, failed: s.failed, b: s.buyers, v: s.sales, cost: s.cost, roi: s.roi }; }); return { cols: [C('no', 'الحملة'), C('name', 'الاسم'), C('ch', 'القناة'), C('st', 'الحالة'), C('t', 'المستهدفون', 'num'), C('sent', 'أُرسلت فعلاً', 'num'), C('failed', 'فشلت', 'num'), C('b', 'عادوا للشراء', 'num'), C('v', 'مبيعات مُسندة', 'money'), C('cost', 'التكلفة', 'money'), ...(canCost() ? [C('roi', 'ROI %', 'pct')] : [])], rows, total: totals(rows, ['t', 'sent', 'b', 'v', 'cost']), note: 'الإسناد: مشتريات العميل بعد إرسال مؤكد وحتى نهاية الحملة + أيام الإسناد. فتح الرسالة أو الرابط ليس شراءً.' }; });
R('c-contacts', CRMC, 'سجل التواصل مع العملاء', F => { const rows = (S.crmContacts || []).filter(x => inP(x.date, F)).map(x => { const c = cust(x.custId) || {}; return { at: x.at.slice(0, 16).replace('T', ' '), name: c.name || '', ch: CRM_CONTACT_CH[x.ch] || x.ch, by: userName(x.by), result: x.result || '', note: x.note || '', next: x.nextDate || '' }; }).filter((x, i) => crmVisible(cust((S.crmContacts || []).filter(y => inP(y.date, F))[i].custId))).sort(by(r => r.at, true)); return { cols: [C('at', 'الوقت'), C('name', 'العميل'), C('ch', 'الوسيلة'), C('by', 'الموظف'), C('result', 'النتيجة'), C('note', 'الملاحظة'), C('next', 'المتابعة القادمة')], rows }; });
