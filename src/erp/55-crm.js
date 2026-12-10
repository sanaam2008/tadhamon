/* =====================================================================
   TADHAMON CUSTOMER 360 — نظام العملاء الذكي (المحركات)
   - لا جدول عملاء جديد: ملف العميل = سجل S.customers + حقول إضافية (جوالات، بريد، مدينة، موافقات…)
   - كل الأرقام محسوبة مباشرة من المستندات الحالية: بيان البيع (inv)، المرتجع (sret)، سند القبض (rv)
     وتوزيعاته على بيانات البيع، الاسترداد (pv لعميل)، عروض الأسعار، أوامر البيع، التسليم، المشاريع والتركيب
   - السجلات الجديدة فقط لما لا يوجد له مكان: سجل التواصل (crmContacts)، الحملات (crmCampaigns)،
     سجل الدمج للتراجع (crmMerges). القوالب وقواعد التصنيف في الإعدادات.
   - الخصوصية: الموافقة التسويقية مستقلة لكل قناة وموثّقة، والإلغاء يمنع فوراً، ولا عودة إلا بموافقة جديدة موثّقة.
   - لا إرسال آلي بدون مزود متصل يؤكد النجاح؛ فتح رابط واتساب لا يُعد إرسالاً.
   ===================================================================== */
const CRM_PERMS = {
  crm_all: ['العملاء (CRM): كل العملاء وملفاتهم', ['owner', 'gm', 'accountant', 'branch_manager', 'sales_manager', 'marketing']],
  crm_mkt: ['العملاء (CRM): الشرائح والحملات والقوالب والموافقات', ['owner', 'gm', 'sales_manager', 'marketing']],
  crm_ok: ['العملاء (CRM): اعتماد الحملات قبل تجهيز الرسائل', ['owner', 'gm']],
  crm_merge: ['العملاء (CRM): دمج المكررين وإخفاء الهوية', ['owner', 'gm']],
  crm_export: ['العملاء (CRM): تصدير بيانات العملاء والرسائل', ['owner', 'gm', 'marketing']],
  crm_sys: ['العملاء (CRM): قواعد التصنيف وقنوات الإرسال', ['owner', 'gm']],
  crm_rep: ['العملاء (CRM): تقارير العملاء والحملات', ['owner', 'gm', 'accountant', 'branch_manager', 'sales_manager', 'marketing']]
};
Object.assign(XPERMS, CRM_PERMS);
ROLES.marketing = 'التسويق';
MODULES.crm = 'العملاء الذكي (CRM)';
ROLE_MODULES.marketing = ['home', 'crm', 'leads', 'reports'];
for (const r of ['gm', 'accountant', 'branch_manager', 'sales_manager', 'seller']) if (ROLE_MODULES[r] && !ROLE_MODULES[r].includes('crm')) ROLE_MODULES[r].push('crm');
const CRMC = 'العملاء (CRM)';
RCATS.push(CRMC); RCODE[CRMC] = 'C'; RICON[CRMC] = '🤝'; RP_CATPERM[CRMC] = 'crm_rep';

const CRM_CH = { wa: 'واتساب', sms: 'رسائل SMS', email: 'البريد الإلكتروني' };
const CRM_CONTACT_CH = { call: '📞 اتصال', wa: '💬 واتساب', sms: '✉ SMS', email: '📧 بريد', visit: '🏬 زيارة المعرض' };
const CRM_RESULTS = ['تم الرد — مهتم', 'تم الرد — غير مهتم حالياً', 'طلب عرض سعر', 'سيزور المعرض', 'لم يرد', 'رقم خاطئ', 'طلب إيقاف الرسائل', 'أخرى'];
const CRM_CONSENT_METHODS = ['شفهياً في المعرض (مع توقيع/تأكيد)', 'نموذج ورقي موقّع', 'رسالة من العميل (واتساب/SMS)', 'نموذج إلكتروني', 'اتصال هاتفي مسجّل'];
const CRM_TYPES = ['أفراد', 'تجاري', 'مشاريع'];
const CRM_INTERESTS = [
  ['مهتم بالموكيت', ['موكيت سادة', 'موكيت سجاد', 'بلاطات الموكيت']],
  ['مهتم بالسجاد', ['قطع سجاد', 'سجاد المساجد', 'مصليات']],
  ['مهتم بالزل والفينيل', ['فينيل (مشمع)']],
  ['مهتم بالإنجيلة الصناعية', ['الإنجيلة الصناعية']]
];
const CRM_RULES0 = { newDays: 60, activeDays: 90, stopDays: 365, vipSpend: 50000, highSpend: 20000, lowSpend: 1500, loyalCount: 4, interestPct: 30, attrDays: 14, retainYears: 6 };
const crmRules = () => ({ ...CRM_RULES0, ...((S.settings || {}).crmRules || {}) });
const CRM_TPL0 = [
  ['عروض وتخفيضات جديدة', 'مرحباً {الاسم}، لدينا تخفيضات جديدة على {الصنف} بنسبة {العرض}. زورونا: {الرابط}'],
  ['وصول بضاعة جديدة', 'مرحباً {الاسم}، وصلت تشكيلة جديدة من {الصنف}. تقدر تشوفها في المعرض: {الرابط}'],
  ['عروض نهاية الموسم', 'مرحباً {الاسم}، عروض نهاية الموسم بدأت على {الصنف} بخصم {العرض} لفترة محدودة.'],
  ['عروض السجاد والموكيت', 'مرحباً {الاسم}، عرض خاص على السجاد والموكيت بخصم {العرض}. التفاصيل: {الرابط}'],
  ['عروض الفينيل والإنجيلة الصناعية', 'مرحباً {الاسم}، عرض على الفينيل والإنجيلة الصناعية بخصم {العرض}.'],
  ['تهنئة المناسبات', 'كل عام وأنتم بخير {الاسم}، نتمنى لكم مناسبة سعيدة.'],
  ['دعوة لزيارة المعرض', 'مرحباً {الاسم}، يسعدنا زيارتك لمعرضنا للاطلاع على أحدث {الصنف}: {الرابط}'],
  ['متابعة العملاء القدامى', 'مرحباً {الاسم}، اشتقنا لزيارتك! لو تحتاج أي شيء في {الصنف} نحن بالخدمة.'],
  ['عروض العملاء المميزين', 'مرحباً {الاسم}، بصفتك من عملائنا المميزين لك عرض خاص بخصم {العرض} على {الصنف}.'],
  ['متابعة عرض السعر', 'مرحباً {الاسم}، نتابع معك عرض السعر رقم {المستند}. هل تحتاج أي تعديل؟']
].map(([t, x], i) => ({ id: 'T' + (i + 1), t, x }));
const crmTemplates = () => ((S.settings || {}).crmTpl && S.settings.crmTpl.length ? S.settings.crmTpl : CRM_TPL0);
const CRM_OPTOUT = 'لإيقاف الرسائل أرسل: إلغاء';
const crmCompany = () => 'شركة التضامن الأول للمفروشات';
/** نص الرسالة: المتغيرات + اسم الشركة واضح + طريقة إلغاء الاشتراك المجانية (للرسائل التسويقية) */
function crmRender(text, c, v = {}, marketing = true) {
  const st = S.settings || {};
  const map = { 'الاسم': (c && c.name) || 'عميلنا العزيز', 'الصنف': v.item || 'منتجاتنا', 'العرض': v.offer || '', 'الرابط': v.link || st.crmLink || st.website || '', 'المستند': v.doc || '', 'الشركة': crmCompany() };
  let s = String(text || '').replace(/\{([^}]+)\}/g, (m, k) => map[k] !== undefined ? map[k] : m).replace(/\s+([،.])/g, '$1').trim();
  if (!s.includes(crmCompany())) s = s + '\n— ' + crmCompany();
  if (marketing && !s.includes(CRM_OPTOUT)) s += '\n' + CRM_OPTOUT;
  return s;
}

/* ---------- الجوالات ---------- */
/** توحيد الجوال: السعودي إلى 05xxxxxxxx (من 9665…/009665…/+9665…/5…)، وغيره أرقام فقط */
const crmPhone = p => { const d = enDigits(p).replace(/\D/g, ''); if (!d) return ''; const s = d.replace(/^(00966|966)/, '0').replace(/^5(\d{8})$/, '05$1'); return s; };
const crmPhones = c => [...new Set([c.phone, ...(c.phones || [])].map(crmPhone).filter(Boolean))];
/** رقم مدخل (كامل أو جزئي أو بمفتاح الدولة) يطابق أحد جوالات العميل */
function crmPhoneHit(c, q) {
  const d = enDigits(q).replace(/\D/g, ''); if (d.length < 4) return false;
  const full = crmPhone(d);
  return crmPhones(c).some(p => p === full || p.endsWith(d) || p.endsWith(full.replace(/^0/, '')) || (d.length >= 6 && p.includes(d)));
}

/* ---------- الصلاحيات والنطاق ---------- */
const crmCanAll = () => canX('crm_all');
/** العميل ضمن نطاق المستخدم: الكل للمخولين، وللبائع عملاؤه (المسؤول عنهم أو باع لهم) */
function crmVisible(c) {
  if (!c) return false; if (crmCanAll()) return true;
  const u = me(); if (!u) return false;
  if (c.ownerId === u.id || c.createdBy === u.id) return true;
  return (crmIdx().byCust[c.id] || { sellers: new Set() }).sellers.has(u.id);
}
const crmCustomers = () => S.customers.filter(c => !c.mergedInto && !c.cash && crmVisible(c));

/* ---------- الفهرس: كل ما يخص العميل من المستندات الحالية ---------- */
let _crmIdx = null;
function crmIdx() {
  const key = S.docs.length + ':' + S.customers.length + ':' + S.log.length + ':' + S.journals.length + ':' + (S.projects || []).length + ':' + (S.installs || []).length;
  if (_crmIdx && _crmIdx.key === key) return _crmIdx;
  const byCust = {}, vat = vatRate();
  const B = id => byCust[id] || (byCust[id] = { invs: [], rets: [], pays: [], refunds: [], quotes: [], sos: [], dns: [], projects: [], installs: [], sales: 0, net: 0, cogs: 0, paid: 0, returns: 0, refunded: 0, first: '', last: '', items: {}, depts: {}, months: {}, sellers: new Set(), dates: [] });
  for (const d of S.docs) {
    if (!d.partner || d.status === 'cancelled') continue;
    const side = (DOC_TYPES[d.type] || {}).side;
    if (d.type === 'pv' && d.partyType === 'customer' && live(d)) { const b = B(d.partner); b.refunds.push(d); b.refunded = r2(b.refunded + num(d.amount)); continue; }
    if (side !== 'sale' && d.type !== 'rv') continue;
    if (d.type === 'rv' && d.partyType && d.partyType !== 'customer') continue;
    const b = B(d.partner);
    if (d.seller) b.sellers.add(d.seller);
    if (d.type === 'quote') { b.quotes.push(d); continue; }
    if (d.type === 'so') { b.sos.push(d); continue; }
    if (d.type === 'dn') { b.dns.push(d); continue; }
    if (!live(d)) continue;
    if (d.type === 'rv') { b.pays.push(d); b.paid = r2(b.paid + num(d.amount)); continue; }
    const T = docTotals(d);
    if (d.type === 'inv') {
      b.invs.push(d); b.sales = r2(b.sales + T.total); b.net = r2(b.net + T.net);
      if (!b.first || d.date < b.first) b.first = d.date; if (!b.last || d.date > b.last) b.last = d.date; b.dates.push(d.date);
      const m = d.date.slice(0, 7); b.months[m] = r2((b.months[m] || 0) + T.total);
      const f = T.sub ? T.net / T.sub : 1 / (1 + vat);
      for (const l of d.lines || []) {
        const it = item(l.itemId); if (!it) continue; const ln = r2(lineTotal(l) * f);
        const o = b.items[it.id] || (b.items[it.id] = { id: it.id, qty: 0, net: 0, n: 0, last: '' });
        o.qty = r3(o.qty + num(l.qty)); o.net = r2(o.net + ln); o.n++; if (d.date > o.last) o.last = d.date;
        b.depts[it.dept || '—'] = r2((b.depts[it.dept || '—'] || 0) + ln);
        b.cogs = r2(b.cogs + num(l.qty) * num(l.cost));
      }
    }
    if (d.type === 'sret') { b.rets.push(d); b.returns = r2(b.returns + T.total); }
  }
  for (const p of S.projects || []) if (p.customerId) B(p.customerId).projects.push(p);
  for (const i of S.installs || []) if (i.customerId) B(i.customerId).installs.push(i);
  for (const b of Object.values(byCust)) b.dates.sort();
  _crmIdx = { key, byCust };
  return _crmIdx;
}
const crmB = id => crmIdx().byCust[id] || { invs: [], rets: [], pays: [], refunds: [], quotes: [], sos: [], dns: [], projects: [], installs: [], sales: 0, net: 0, cogs: 0, paid: 0, returns: 0, refunded: 0, first: '', last: '', items: {}, depts: {}, months: {}, sellers: new Set(), dates: [] };
/** حالة بيان البيع للسداد */
function crmInvStatus(d) {
  if (d.status === 'cancelled') return 'ملغي'; if (!live(d)) return STATUS[d.status] || d.status;
  const due = invDue(d), ret = invReturned(d), tot = docTotals(d).total;
  if (ret >= tot - 0.01) return 'مرتجع بالكامل';
  if (due <= 0.01) return ret > 0 ? 'مسدد (مع مرتجع)' : 'مسدد';
  return invPaid(d) > 0.01 ? 'مسدد جزئياً' : 'غير مسدد';
}
const crmItemsText = d => (d.lines || []).map(l => { const it = item(l.itemId) || {}; return (it.name || '') + (l.size ? ' ' + l.size : ''); }).filter(Boolean).join('، ');

/** ملخص العميل (المؤشرات + التصنيف) */
function crmStats(c) {
  const b = crmB(c.id), R0 = crmRules(), t = today();
  const n = b.invs.length, days = b.last ? daysBetween(b.last, t) : null;
  const due = r2(sum(b.invs, invDue));
  const gaps = []; for (let i = 1; i < b.dates.length; i++) gaps.push(daysBetween(b.dates[i - 1], b.dates[i]));
  const avgGap = gaps.length ? Math.round(gaps.reduce((a, x) => a + x, 0) / gaps.length) : null;
  const topItems = Object.values(b.items).sort(by(x => x.net, true)).slice(0, 5);
  const lastItems = Object.values(b.items).sort(by(x => x.last, true)).slice(0, 5);
  const deptTop = Object.entries(b.depts).sort((a, x) => x[1] - a[1])[0];
  const spent = r2(b.sales - b.returns);
  const st = { n, sales: b.sales, net: b.net, spent, paid: b.paid, due, returns: b.returns, refunded: b.refunded, avg: n ? r2(b.sales / n) : 0, first: b.first, last: b.last, days, avgGap, topItems, lastItems, deptTop: deptTop ? deptTop[0] : '', profit: r2(b.net - b.cogs), cogs: b.cogs };
  st.status = c.crmStatus === 'متوقف' ? 'متوقف' : !n ? 'بدون مشتريات' : daysBetween(b.first, t) <= R0.newDays ? 'جديد' : days <= R0.activeDays ? 'نشط' : days >= R0.stopDays ? 'متوقف' : 'غير نشط';
  const tg = [];
  if (n && daysBetween(b.first, t) <= R0.newDays) tg.push('عميل جديد');
  if (n && days <= R0.activeDays) tg.push('عميل نشط');
  if (n >= R0.loyalCount) tg.push('عميل دائم');
  if (c.vip || spent >= R0.vipSpend) tg.push('عميل مميز VIP');
  if (spent >= R0.highSpend) tg.push('عميل عالي الإنفاق');
  if (n && spent < R0.lowSpend) tg.push('عميل قليل الشراء');
  if (st.status === 'متوقف') tg.push('عميل متوقف عن الشراء');
  if (n && days >= 365) tg.push('لم يشتر منذ سنة'); else if (n && days >= 180) tg.push('لم يشتر منذ 6 أشهر'); else if (n && days >= 90) tg.push('لم يشتر منذ 3 أشهر');
  const type = c.ctype || c.type || (b.projects.length ? 'مشاريع' : c.vatNo ? 'تجاري' : 'أفراد');
  tg.push(type === 'مشاريع' ? 'عميل مشاريع' : type === 'تجاري' ? 'عميل تجاري' : 'عميل أفراد');
  const totD = Object.values(b.depts).reduce((a, x) => a + x, 0);
  if (totD > 0) for (const [lbl, ds] of CRM_INTERESTS) { const v = ds.reduce((a, x) => a + (b.depts[x] || 0), 0); if (v / totD * 100 >= R0.interestPct) tg.push(lbl); }
  for (const x of c.tags || []) if (!tg.includes(x)) tg.push(x);
  st.type = type; st.tags = tg;
  return st;
}

/* ---------- محرك البحث الذكي ---------- */
const crmLev = (a, b) => { if (Math.abs(a.length - b.length) > 2) return 9; const m = []; for (let i = 0; i <= a.length; i++) { m[i] = [i]; for (let j = 1; j <= b.length; j++) m[i][j] = i ? Math.min(m[i - 1][j] + 1, m[i][j - 1] + 1, m[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)) : j; } return m[a.length][b.length]; };
/** مطابقة نص تقريبية: الكلمات بأي ترتيب، تتجاهل الهمزات والمسافات، وتتسامح مع خطأ حرف (أو حرفين في الكلمات الطويلة) */
function crmFuzzy(hay, q) {
  const H = normS(hay), toks = normS(q).split(' ').filter(Boolean); if (!toks.length) return true;
  const words = H.split(/[\s،,\-/]+/).filter(Boolean), Hc = compactS(H);
  return toks.every(t => H.includes(t) || Hc.includes(compactS(t)) || (t.length >= 4 && words.some(w => crmLev(w, t) <= (t.length >= 7 ? 2 : 1))));
}
const crmNoHit = (no, q) => { const a = compactS(normS(no)), b = compactS(normS(q)); return !!b && (a.includes(b) || a.replace(/^[a-z]+0*/, '').startsWith(b.replace(/^0+/, ''))); };
const CRM_SDOCS = ['inv', 'so', 'dn', 'quote', 'sret'];
/**
 * بحث موحّد: q (جوال كامل/جزئي، رقم مستند، اسم عميل، اسم صنف — كلها مع بعض)، amount/tol أو amtFrom/amtTo،
 * item (اسم/رقم/باركود/مجموعة/لون/مقاس)، from/to، city، customer. كل المعايير المحددة لازم تتحقق (AND).
 */
function crmSearch(Q = {}) {
  const q = String(Q.q || '').trim(), itq = String(Q.item || '').trim(), city = String(Q.city || '').trim();
  let lo = null, hi = null;
  if (Q.amount !== undefined && Q.amount !== '' && Q.amount !== null) { const a = num(Q.amount), t = Math.abs(num(Q.tol)); lo = r2(a - t); hi = r2(a + t); }
  if (Q.amtFrom !== undefined && Q.amtFrom !== '') lo = num(Q.amtFrom);
  if (Q.amtTo !== undefined && Q.amtTo !== '') hi = num(Q.amtTo);
  const hasAmt = lo !== null || hi !== null, inAmt = v => (lo === null || v >= lo - 0.004) && (hi === null || v <= hi + 0.004);
  const inDate = d => (!Q.from || d >= Q.from) && (!Q.to || d <= Q.to);
  const okCust = c => c && !c.mergedInto && crmVisible(c) && (!city || crmFuzzy((c.city || '') + ' ' + (c.area || ''), city)) && (!Q.customer || c.id === Q.customer);
  const itemHit = d => !itq || (d.lines || []).some(l => { const it = item(l.itemId); return it && (itemMatches(it, itq) || crmFuzzy([it.name, it.code, it.barcode, it.dept, it.group, it.color, l.size, it.size, it.desc].filter(Boolean).join(' '), itq)); });
  const sq = String(Q.seller || '').trim(), sellerHit = d => !sq || !d || d.seller === sq || d.coSeller === sq || (!!d.seller && crmFuzzy(userName(d.seller), sq));
  const toks = q.split(/\s+/).filter(Boolean);
  const tokHit = (c, d, extra) => toks.every(t => {
    const digits = enDigits(t).replace(/\D/g, '');
    if (digits.length >= 4 && crmPhoneHit(c, t)) return true;
    if (d && crmNoHit(d.no || '', t)) return true;
    if (d && d.ref && crmNoHit(d.ref, t)) return true;
    if (extra && crmNoHit(extra, t)) return true;
    if (crmFuzzy([c.name, c.no, c.email, c.city].filter(Boolean).join(' '), t)) return true;
    if (d && (d.lines || []).some(l => { const it = item(l.itemId); return it && crmFuzzy(it.name + ' ' + it.code, t); })) return true;
    return false;
  });
  const rows = [], seen = new Set();
  const invRow = (d, c, kind, extra = {}) => {
    const isInv = d.type === 'inv', T = docTotals(d);
    return { kind, docId: d.id, type: d.type, custId: c.id, name: c.name, phone: crmPhones(c)[0] || '', no: d.no || 'مسودة', t: (DOC_TYPES[d.type] || {}).t, date: d.date, items: crmItemsText(d), total: T.total, paid: isInv && live(d) ? invPaid(d) : '', due: isInv && live(d) ? invDue(d) : '', status: isInv ? crmInvStatus(d) : (STATUS[d.status] || d.status), seller: d.seller ? userName(d.seller) : '', payAmt: '', payDate: '', method: isInv ? (PAY[d.method] || d.method || '') : '', ...extra };
  };
  // ١) المستندات
  for (const d of S.docs) {
    if (!CRM_SDOCS.includes(d.type) || !d.partner) continue;
    const c = cust(d.partner); if (!okCust(c) || !inDate(d.date)) continue;
    if (hasAmt && !inAmt(docTotals(d).total)) continue;
    if (!itemHit(d) || !tokHit(c, d) || !sellerHit(d)) continue;
    rows.push(invRow(d, c, hasAmt ? 'إجمالي مطابق' : 'مستند')); seen.add(d.id);
  }
  // ٢) عمليات السداد (المبلغ = قيمة السند أو الدفعة الموزعة على بيان) ← بيانات البيع المرتبطة
  if (hasAmt) for (const p of S.docs) {
    if (p.type !== 'rv' || !live(p) || !p.partner || (p.partyType && p.partyType !== 'customer')) continue;
    const c = cust(p.partner); if (!okCust(c) || !inDate(p.date)) continue;
    const al = (p.allocations || []).filter(a => a.amount);
    const hitWhole = inAmt(num(p.amount)), parts = al.filter(a => inAmt(num(a.amount)));
    if (!hitWhole && !parts.length) continue;
    const targets = (hitWhole ? al : parts).map(a => doc(a.id)).filter(Boolean);
    const payMeta = a => ({ payAmt: a, payDate: p.date, payNo: p.no, method: PAY[p.method] || p.method || '' });
    if (!targets.length) { if (!itq && !sq && tokHit(c, null, p.no)) rows.push({ kind: 'سداد بدون بيان', docId: p.id, type: 'rv', custId: c.id, name: c.name, phone: crmPhones(c)[0] || '', no: p.no, t: 'سند قبض', date: p.date, items: '', total: '', paid: '', due: custBalance(c.id), status: 'رصيد على الحساب', seller: '', ...payMeta(num(p.amount)) }); continue; }
    for (const d of targets) {
      if (!itemHit(d) || !tokHit(c, d, p.no) || !sellerHit(d)) continue;
      const a = hitWhole ? num(p.amount) : num((parts.find(x => x.id === d.id) || {}).amount);
      const partial = a + 0.01 < docTotals(d).total;
      rows.push(invRow(d, c, partial ? 'دفعة جزئية' : 'سداد', payMeta(a)));
    }
  }
  // ٣) المبالغ المستردة
  if (hasAmt) for (const p of S.docs) {
    if (p.type !== 'pv' || p.partyType !== 'customer' || !live(p) || !inAmt(num(p.amount)) || !inDate(p.date)) continue;
    const c = cust(p.partner); if (!okCust(c) || itq || sq || !tokHit(c, null, p.no)) continue;
    rows.push({ kind: 'مبلغ مسترد', docId: p.id, type: 'pv', custId: c.id, name: c.name, phone: crmPhones(c)[0] || '', no: p.no, t: 'سند صرف (استرداد)', date: p.date, items: p.memo || '', total: '', paid: '', due: '', status: 'مسترد', seller: '', payAmt: -num(p.amount), payDate: p.date, method: PAY[p.method] || p.method || '' });
  }
  // ٤) عملاء بدون مستندات يطابقون الجوال/الاسم (عشان ما يضيع عميل مسجل)
  if (toks.length && !hasAmt && !itq && !sq && !Q.from && !Q.to) for (const c of S.customers) {
    if (!okCust(c) || c.cash || rows.some(r => r.custId === c.id)) continue;
    if (tokHit(c, null)) rows.push({ kind: 'عميل', docId: '', type: '', custId: c.id, name: c.name, phone: crmPhones(c)[0] || '', no: c.no || '', t: 'ملف عميل', date: c.createdAt || '', items: '', total: '', paid: '', due: custBalance(c.id), status: crmStats(c).status, seller: c.ownerId ? userName(c.ownerId) : '', payAmt: '', payDate: '', method: '' });
  }
  for (const r of rows) r.score = crmScore(r, Q, toks, lo, hi);
  const mx = Math.max(1, ...rows.map(r => r.score));
  for (const r of rows) r.match = Math.round(r.score / mx * 100);
  return rows.sort((a, b) => b.score - a.score || String(b.payDate || b.date).localeCompare(String(a.payDate || a.date)));
}
/** درجة التطابق: تطابق تام للجوال/رقم البيان/المبلغ أعلى من الجزئي، والجزئي أعلى من التقريبي */
function crmScore(r, Q, toks, lo, hi) {
  let s = 10; const c = cust(r.custId) || {}, d = r.docId ? doc(r.docId) : null, phones = crmPhones(c);
  for (const t of toks) {
    const dg = enDigits(t).replace(/\D/g, ''), nt = compactS(normS(t));
    if (dg.length >= 9 && phones.some(p => p.endsWith(crmPhone(dg).slice(-9)))) s += 40;
    else if (dg.length >= 4 && phones.some(p => p.includes(dg))) s += 20 + dg.length;
    if (d && compactS(normS(d.no || '')) === nt) s += 45; else if (d && crmNoHit(d.no || '', t)) s += 20;
    const nm = compactS(normS(c.name || ''));
    if (nm === nt) s += 35; else if (nt && nm.includes(nt)) s += 18; else if (crmFuzzy(c.name || '', t)) s += 8;
  }
  if (lo !== null || hi !== null) {
    const a = Q.amount !== undefined && Q.amount !== '' ? num(Q.amount) : (num(lo) + num(hi || lo)) / 2;
    const v = Math.abs(num(r.payAmt !== '' && r.payAmt != null ? r.payAmt : r.total)), w = Math.max(1, num(Q.tol) || Math.abs(num(hi) - num(lo)) / 2 || a * 0.05);
    s += Math.max(0, 40 * (1 - Math.abs(v - a) / w)) + (Math.abs(v - a) < 0.01 ? 15 : 0);
  }
  if (Q.item && d) { const iq = compactS(normS(Q.item)); if ((d.lines || []).some(l => { const it = item(l.itemId) || {}; return [it.code, it.barcode, it.ean].some(x => x && compactS(normS(x)) === iq); })) s += 30; else s += 10; }
  if (Q.seller && d && d.seller === Q.seller) s += 10;
  if (r.date) s += Math.max(0, 5 - daysBetween(r.date, today()) / 365);
  return Math.round(s * 10) / 10;
}

/* ---------- المكررون والدمج ---------- */
function crmDuplicates() {
  const groups = [], used = new Set(), list = S.customers.filter(c => !c.mergedInto && !c.cash);
  const byPhone = {};
  for (const c of list) for (const p of crmPhones(c)) if (p.length >= 9) (byPhone[p] = byPhone[p] || []).push(c);
  for (const [p, cs] of Object.entries(byPhone)) { const u = [...new Set(cs)]; if (u.length > 1 && !u.every(c => used.has(c.id))) { u.forEach(c => used.add(c.id)); groups.push({ why: 'نفس الجوال ' + p, cs: u }); } }
  const byName = {};
  for (const c of list) { const k = compactS(normS(c.name || '')).replace(/^(ال)/, ''); if (k.length >= 5) (byName[k] = byName[k] || []).push(c); }
  for (const cs of Object.values(byName)) if (cs.length > 1 && !cs.every(c => used.has(c.id))) { cs.forEach(c => used.add(c.id)); groups.push({ why: 'نفس الاسم', cs }); }
  return groups;
}
const CRM_REF_KEYS = ['partner', 'party', 'customerId', 'custId', 'forCust'];
/** كل مكان يشير للعميل (في كل السجلات المتزامنة) — للدمج والتراجع */
function crmRefs(id) {
  const out = [];
  const walk = (o, coll, rid, path) => {
    if (!o || typeof o !== 'object') return;
    if (Array.isArray(o)) { o.forEach((x, i) => walk(x, coll, rid, path.concat(i))); return; }
    for (const [k, v] of Object.entries(o)) {
      if (CRM_REF_KEYS.includes(k) && v === id) out.push({ coll, id: rid, path: path.concat(k) });
      else if (v && typeof v === 'object') walk(v, coll, rid, path.concat(k));
    }
  };
  for (const coll of (typeof CLOUD_COLLS !== 'undefined' ? CLOUD_COLLS : Object.keys(S))) {
    if (coll === 'customers' || coll === 'users' || !Array.isArray(S[coll])) continue;
    for (const r of S[coll]) walk(r, coll, r.id || r.code, []);
  }
  return out;
}
const crmSetPath = (coll, rid, path, val) => { const r = (S[coll] || []).find(x => (x.id || x.code) === rid); if (!r) return false; let o = r; for (let i = 0; i < path.length - 1; i++) { o = o[path[i]]; if (!o) return false; } o[path[path.length - 1]] = val; return true; };
const crmMoney = id => ({ inv: r2(sum(docsOf('inv', d => live(d) && d.partner === id), d => docTotals(d).total)), paid: r2(sum(docsOf('rv', d => live(d) && d.partner === id), d => num(d.amount))), bal: custBalance(id), n: S.docs.filter(d => d.partner === id).length });
/** دمج src في dst: ينقل كل المراجع، يتحقق أن المجاميع ما تغيرت، ويحفظ سجلاً للتراجع */
function crmMerge(srcId, dstId, note) {
  if (!canX('crm_merge')) throw new Error('الدمج يحتاج صلاحية «دمج المكررين»');
  const src = cust(srcId), dst = cust(dstId);
  if (!src || !dst || src.id === dst.id) throw new Error('اختر عميلين مختلفين');
  if (src.cash || dst.cash) throw new Error('ما يصح دمج «العميل النقدي»');
  if (src.mergedInto || dst.mergedInto) throw new Error('أحد العميلين مدموج سابقاً');
  const b0 = crmMoney(src.id), d0 = crmMoney(dst.id);
  const refs = crmRefs(src.id);
  const snap = JSON.parse(JSON.stringify({ src, dst }));
  for (const r of refs) crmSetPath(r.coll, r.id, r.path, dst.id);
  dst.phones = [...new Set([...(dst.phones || []), ...crmPhones(src)].filter(p => p !== crmPhone(dst.phone)))];
  for (const k of ['email', 'city', 'area', 'address', 'vatNo']) if (!dst[k] && src[k]) dst[k] = src[k];
  if (src.notes) dst.notes = [dst.notes, '[من ' + (src.no || '') + '] ' + src.notes].filter(Boolean).join('\n');
  dst.consentLog = [...(dst.consentLog || []), ...(src.consentLog || []).map(x => ({ ...x, note: ((x.note || '') + ' (من الملف المدموج ' + (src.no || '') + ')').trim() }))];
  src.mergedInto = dst.id; src.active = false; src.mergedAt = new Date().toISOString();
  _crmIdx = null;
  const a = crmMoney(dst.id), s1 = crmMoney(src.id);
  const ok = Math.abs(a.inv - (b0.inv + d0.inv)) < 0.02 && Math.abs(a.paid - (b0.paid + d0.paid)) < 0.02 && Math.abs(a.bal - (b0.bal + d0.bal)) < 0.02 && s1.n === 0 && Math.abs(s1.bal) < 0.01;
  if (!ok) { for (const r of refs) crmSetPath(r.coll, r.id, r.path, src.id); Object.assign(src, snap.src); delete src.mergedInto; delete src.mergedAt; Object.assign(dst, snap.dst); _crmIdx = null; throw new Error('أُلغي الدمج: المجاميع بعد الدمج لا تطابق قبل الدمج (لم يتغير شيء)'); }
  const m = { id: uid(), no: nextNo('MRG', 4), at: new Date().toISOString(), by: (me() || {}).id, src: src.id, dst: dst.id, refs, snap, before: { src: b0, dst: d0 }, after: a, note: note || '' };
  (S.crmMerges = S.crmMerges || []).push(m);
  logAct('دمج عميلين', `${m.no}: ${src.no || ''} ${src.name} ← ${dst.no || ''} ${dst.name} (${refs.length} مرجع، بيانات بيع ${a.inv})`, dst.id);
  commit();
  return m;
}
function crmUnmerge(mid) {
  if (!canX('crm_merge')) throw new Error('يحتاج صلاحية الدمج');
  const m = (S.crmMerges || []).find(x => x.id === mid); if (!m || m.undone) throw new Error('عملية الدمج غير موجودة أو متراجع عنها');
  const src = cust(m.src), dst = cust(m.dst);
  for (const r of m.refs) crmSetPath(r.coll, r.id, r.path, m.src);
  Object.keys(src).forEach(k => delete src[k]); Object.assign(src, m.snap.src);
  Object.keys(dst).forEach(k => delete dst[k]); Object.assign(dst, m.snap.dst);
  m.undone = new Date().toISOString(); _crmIdx = null;
  logAct('تراجع عن دمج عميلين', m.no); commit();
}

/* ---------- الموافقات التسويقية وقائمة المنع ---------- */
const crmConsent = (c, ch) => !!(c && c.consent && c.consent[ch] && c.consent[ch].on);
const crmContactOf = (c, ch) => ch === 'email' ? (c.email || '') : (crmPhones(c)[0] || '');
/** تسجيل موافقة (تحتاج طريقة ودليل) أو إلغاء (فوري) */
function crmSetConsent(c, ch, on, o = {}) {
  if (!CRM_CH[ch]) throw new Error('قناة غير معروفة');
  if (on && (!o.method || !String(o.proof || '').trim())) throw new Error('الموافقة تحتاج طريقة التسجيل ودليلاً (مرجع النموذج/الرسالة/التسجيل)');
  if (on && !crmContactOf(c, ch)) throw new Error(ch === 'email' ? 'لا يوجد بريد إلكتروني للعميل' : 'لا يوجد رقم جوال للعميل');
  const e = { at: new Date().toISOString(), ch, on: !!on, method: o.method || (on ? '' : 'طلب العميل'), src: o.src || '', proof: String(o.proof || '').trim(), note: o.note || '', by: (me() || {}).id || '' };
  c.consent = c.consent || {}; c.consent[ch] = { on: !!on, at: e.at, method: e.method, src: e.src, proof: e.proof, by: e.by };
  (c.consentLog = c.consentLog || []).push(e);
  logAct(on ? 'موافقة تسويقية' : 'إلغاء موافقة تسويقية', (c.no || '') + ' ' + c.name + ' — ' + CRM_CH[ch], c.id);
  // الإلغاء يوقف فوراً أي رسالة جاهزة لم تُرسل لهذا العميل في هذه القناة
  if (!on) for (const k of S.crmCampaigns || []) for (const r of k.recipients || []) if (r.c === c.id && r.ch === ch && ['prepared', 'opened'].includes(r.st)) { r.st = 'suppressed'; r.why = 'ألغى الاشتراك ' + today(); }
  commit();
}
/** قائمة المنع: كل عميل ألغى الموافقة في قناة (ولم يوافق بعدها بموافقة موثّقة) */
const crmSuppressed = () => S.customers.filter(c => !c.mergedInto && c.consent && Object.entries(c.consent).some(([, v]) => v && v.on === false)).map(c => ({ c, chs: Object.entries(c.consent).filter(([, v]) => v && v.on === false).map(([k, v]) => ({ ch: k, at: v.at })) }));

/* ---------- سجل التواصل والمتابعة ---------- */
function crmLogContact(c, o) {
  if (!c) throw new Error('العميل غير موجود');
  if (!CRM_CONTACT_CH[o.ch]) throw new Error('اختر وسيلة التواصل');
  const x = { id: uid(), custId: c.id, at: new Date().toISOString(), date: today(), by: (me() || {}).id || '', ch: o.ch, result: o.result || '', note: String(o.note || '').trim(), nextDate: o.nextDate || '', done: false, status: o.status || 'logged', campaignId: o.campaignId || '', branch: o.branch || defaultBranch() };
  (S.crmContacts = S.crmContacts || []).push(x);
  if (o.result === 'طلب إيقاف الرسائل') for (const ch of Object.keys(CRM_CH)) if (crmConsent(c, ch)) crmSetConsent(c, ch, false, { method: 'طلب العميل أثناء التواصل', note: x.note });
  if (o.closeId) { const f = (S.crmContacts || []).find(y => y.id === o.closeId); if (f) f.done = true; }
  logAct('تسجيل تواصل مع عميل', (c.no || '') + ' ' + c.name + ' — ' + CRM_CONTACT_CH[o.ch] + (o.result ? ' — ' + o.result : ''), c.id);
  commit(); return x;
}
const crmContactsOf = id => (S.crmContacts || []).filter(x => x.custId === id).sort(by(x => x.at, true));

/* ---------- الشرائح ---------- */
/** seg: { depts[], item, cities[], tags[], status[], minSpend, maxSpend, idleDays, boughtFrom, boughtTo, types[], vip } */
function crmSegment(seg = {}) {
  const out = [];
  for (const c of crmCustomers()) {
    if (c.active === false) continue;
    const st = crmStats(c), b = crmB(c.id);
    if (seg.depts && seg.depts.length && !seg.depts.some(d => (b.depts[d] || 0) > 0)) continue;
    if (seg.item && !Object.values(b.items).some(x => { const it = item(x.id); return it && (itemMatches(it, seg.item) || crmFuzzy(it.name + ' ' + it.code, seg.item)); })) continue;
    if (seg.cities && seg.cities.length && !seg.cities.some(x => crmFuzzy(c.city || '', x))) continue;
    if (seg.tags && seg.tags.length && !seg.tags.every(t => st.tags.includes(t))) continue;
    if (seg.status && seg.status.length && !seg.status.includes(st.status)) continue;
    if (seg.types && seg.types.length && !seg.types.includes(st.type)) continue;
    if (seg.minSpend && st.spent < num(seg.minSpend)) continue;
    if (seg.maxSpend && st.spent > num(seg.maxSpend)) continue;
    if (seg.idleDays && !(st.n && st.days >= num(seg.idleDays))) continue;
    if ((seg.boughtFrom || seg.boughtTo) && !b.invs.some(d => (!seg.boughtFrom || d.date >= seg.boughtFrom) && (!seg.boughtTo || d.date <= seg.boughtTo))) continue;
    if (seg.vip && !st.tags.includes('عميل مميز VIP')) continue;
    out.push({ c, st });
  }
  return out;
}
/** جمهور الحملة: المؤهلون (موافقة القناة + وسيلة تواصل) والمستبعدون مع السبب */
function crmAudience(k) {
  const all = crmSegment(k.seg || {}), ok = [], ex = [];
  for (const x of all) {
    if (!crmConsent(x.c, k.ch)) ex.push({ ...x, why: x.c.consent && x.c.consent[k.ch] && x.c.consent[k.ch].on === false ? 'في قائمة المنع (ألغى الاشتراك)' : 'لا توجد موافقة موثّقة لهذه القناة' });
    else if (!crmContactOf(x.c, k.ch)) ex.push({ ...x, why: 'لا توجد وسيلة تواصل' });
    else ok.push(x);
  }
  return { all, ok, ex };
}

/* ---------- الحملات ---------- */
const CRM_CAMP_ST = { draft: 'مسودة', approved: 'معتمدة', running: 'قيد الإرسال', ended: 'منتهية', cancelled: 'ملغاة' };
const CRM_REC_ST = { prepared: 'جاهزة (لم تُرسل)', opened: 'فُتح واتساب (غير مؤكد)', sent_manual: 'أُرسلت (تأكيد يدوي)', sent: 'أُرسلت (مؤكد من المزود)', delivered: 'وصلت (تقرير المزود)', failed: 'فشلت', suppressed: 'موقوفة (ألغى الاشتراك)' };
const CRM_SENT = ['sent_manual', 'sent', 'delivered'];
function crmSaveCampaign(k) {
  if (!canX('crm_mkt')) throw new Error('ما عندك صلاحية الحملات');
  if (!String(k.name || '').trim()) throw new Error('اسم الحملة مطلوب');
  if (!CRM_CH[k.ch]) throw new Error('اختر قناة التواصل');
  if (!k.start || !k.end || k.end < k.start) throw new Error('تواريخ الحملة غير صحيحة');
  if (!String(k.text || '').trim()) throw new Error('نص الرسالة مطلوب');
  const isNew = !k.id; if (isNew) { k.id = uid(); k.no = nextNo('CMP', 4); k.status = 'draft'; k.recipients = []; k.createdBy = (me() || {}).id; k.createdAt = new Date().toISOString(); (S.crmCampaigns = S.crmCampaigns || []).push(k); }
  else if (k.status !== 'draft') throw new Error('الحملة معتمدة — أي تعديل يحتاج إرجاعها لمسودة');
  logAct(isNew ? 'إنشاء حملة تسويقية' : 'تعديل حملة', k.no + ' ' + k.name); commit(); return k;
}
function crmApprove(k, back) {
  if (!canX('crm_ok')) throw new Error('اعتماد الحملات للمالك والمدير العام');
  if (back) { if ((k.recipients || []).some(r => CRM_SENT.includes(r.st))) throw new Error('بدأ الإرسال — ما يمكن إرجاعها لمسودة'); k.status = 'draft'; k.recipients = []; }
  else { if (k.status !== 'draft') throw new Error('الحملة ليست مسودة'); k.status = 'approved'; k.approvedBy = (me() || {}).id; k.approvedAt = new Date().toISOString(); }
  logAct(back ? 'إرجاع حملة لمسودة' : 'اعتماد حملة تسويقية', k.no + ' ' + k.name); commit();
}
/** تجهيز الرسائل للمؤهلين فقط، بدون تكرار (عميل + قناة مرة وحدة) */
function crmPrepare(k) {
  if (!canX('crm_mkt')) throw new Error('ما عندك صلاحية الحملات');
  if (!['approved', 'running'].includes(k.status)) throw new Error('الحملة لازم تكون معتمدة قبل تجهيز الرسائل');
  if (k.end < today()) throw new Error('انتهت فترة الحملة');
  const A = crmAudience(k), have = new Set((k.recipients || []).map(r => r.c + '|' + r.ch)); let n = 0;
  for (const x of A.ok) { const key = x.c.id + '|' + k.ch; if (have.has(key)) continue; have.add(key); k.recipients.push({ c: x.c.id, ch: k.ch, to: crmContactOf(x.c, k.ch), st: 'prepared', at: new Date().toISOString(), idem: k.id + ':' + x.c.id + ':' + k.ch }); n++; }
  k.status = 'running'; k.excluded = A.ex.length;
  logAct('تجهيز رسائل حملة', k.no + ' — ' + n + ' رسالة، مستبعد ' + A.ex.length); commit();
  return { n, ex: A.ex.length };
}
const crmMsgFor = (k, c) => crmRender(k.text, c, { item: k.itemLabel || (k.depts || []).join(' و ') || '', offer: k.disc ? k.disc + '%' : '', link: k.link || '' }, true);
/** قبل أي فتح/تأكيد: إعادة فحص الموافقة (المنع فوري) */
function crmRecGuard(k, r) {
  const c = cust(r.c);
  if (!c || c.mergedInto || !crmConsent(c, r.ch)) { r.st = 'suppressed'; r.why = 'لا توجد موافقة سارية'; commit(); throw new Error('العميل ألغى الاشتراك أو لا توجد موافقة — أُوقفت الرسالة'); }
  if (CRM_SENT.includes(r.st)) throw new Error('هذه الرسالة مسجلة كمرسلة — منع التكرار');
  return c;
}
function crmMarkRec(k, r, st, o = {}) {
  if (st !== 'failed') crmRecGuard(k, r);
  r.st = st; r.by = (me() || {}).id; r.stAt = new Date().toISOString(); if (o.pid) r.pid = o.pid; if (o.err) r.err = o.err;
  if (st === 'opened' || st === 'sent_manual') { const c = cust(r.c); crmLogContactSilent(c, { ch: r.ch === 'email' ? 'email' : r.ch === 'sms' ? 'sms' : 'wa', result: '', note: 'حملة ' + k.no + ' — ' + CRM_REC_ST[st], campaignId: k.id, status: st }); }
  commit();
}
function crmLogContactSilent(c, o) { (S.crmContacts = S.crmContacts || []).push({ id: uid(), custId: c.id, at: new Date().toISOString(), date: today(), by: (me() || {}).id || '', ch: o.ch, result: o.result || '', note: o.note || '', nextDate: '', done: true, status: o.status || 'logged', campaignId: o.campaignId || '', branch: defaultBranch() }); }
/** قنوات الإرسال: الإرسال الآلي فقط عبر دالة خادم (Edge Function) تحفظ مفاتيح المزود — لا مفاتيح في الواجهة */
const crmChannel = ch => (((S.settings || {}).crmChannels || {})[ch]) || {};
const crmChannelOn = ch => !!(crmChannel(ch).fn && typeof Cloud !== 'undefined' && Cloud.on && Cloud.sb);
async function crmSendAuto(k, r) {
  const c = crmRecGuard(k, r);
  if (!crmChannelOn(r.ch)) throw new Error('قناة ' + CRM_CH[r.ch] + ' غير متصلة بمزود — استخدم واتساب اليدوي أو التصدير');
  try {
    const { data, error } = await Cloud.sb.functions.invoke(crmChannel(r.ch).fn, { body: { ch: r.ch, to: r.to, text: crmMsgFor(k, c), idem: r.idem, campaign: k.no } });
    if (error || !data || !data.ok) throw new Error((error && error.message) || (data && data.error) || 'رد غير متوقع من المزود');
    crmMarkRec(k, r, 'sent', { pid: data.id || '' });
  } catch (e) { r.tries = (r.tries || 0) + 1; crmMarkRec(k, r, 'failed', { err: e.message }); throw e; }
}

/** نتائج الحملة — الإسناد: عميل أُرسلت له رسالة مؤكدة، اشترى بعد الإرسال وخلال (فترة الحملة + أيام الإسناد)،
 *  وتُحسب فقط أسطر الأصناف ضمن نطاق الحملة إن حُدد. فتح الرسالة أو الضغط على الرابط ليس شراءً. */
function crmCampaignStats(k) {
  const R0 = crmRules(), rec = k.recipients || [], attr = num(k.attrDays ?? R0.attrDays), endA = addDays(k.end, attr);
  const cnt = s => rec.filter(r => s.includes(r.st)).length;
  const out = { targeted: rec.length, excluded: num(k.excluded), prepared: cnt(['prepared']), opened: cnt(['opened']), sent: cnt(CRM_SENT), delivered: cnt(['delivered']), failed: cnt(['failed']), suppressed: cnt(['suppressed']), buyers: 0, sales: 0, net: 0, profit: null, cost: num(k.cost), roi: null, rows: [] };
  const vat = vatRate(); let prof = 0, hasCost = true;
  for (const r of rec.filter(r => CRM_SENT.includes(r.st))) {
    const from = (r.stAt || r.at || k.start).slice(0, 10) > k.start ? (r.stAt || r.at).slice(0, 10) : k.start;
    const invs = docsOf('inv', d => live(d) && d.partner === r.c && d.date >= from && d.date <= endA);
    let s = 0, n = 0, cg = 0;
    for (const d of invs) { const T = docTotals(d), f = T.sub ? T.net / T.sub : 1 / (1 + vat); for (const l of d.lines || []) { const it = item(l.itemId); if (!it) continue; if ((k.depts || []).length && !k.depts.includes(it.dept)) continue; if (k.items && !(itemMatches(it, k.items))) continue; n += r2(lineTotal(l) * f); s += lineTotal(l); if (l.cost === undefined) hasCost = false; cg += num(l.qty) * num(l.cost); } }
    if (s > 0) { out.buyers++; out.sales = r2(out.sales + s); out.net = r2(out.net + n); prof += n - cg; out.rows.push({ c: r.c, sales: r2(s), net: r2(n), n: invs.length }); }
  }
  if (hasCost) out.profit = r2(prof);
  if (out.cost > 0) out.roi = out.profit !== null ? r2((out.profit - out.cost) / out.cost * 100) : null;
  return out;
}

/* ---------- التنبيهات الداخلية (منفصلة عن الرسائل التسويقية) ---------- */
function crmAlerts() {
  const t = today(), out = [], R0 = crmRules();
  for (const c of crmCustomers()) {
    const st = crmStats(c); if (!st.n) continue;
    if (st.days >= 180 && st.days < 200) out.push({ k: 'idle180', c, p: 2, t: 'لم يشتر منذ ' + st.days + ' يوماً (180+)' });
    else if (st.days >= 90 && st.days < 110) out.push({ k: 'idle90', c, p: 3, t: 'لم يشتر منذ ' + st.days + ' يوماً (90+)' });
    if (st.tags.includes('عميل مميز VIP')) { const last = crmContactsOf(c.id)[0]; if (!last || daysBetween(last.date, t) > 60) out.push({ k: 'vip', c, p: 1, t: 'عميل مميز بدون تواصل منذ ' + (last ? daysBetween(last.date, t) + ' يوماً' : 'البداية') }); }
    const b = crmB(c.id), ints = CRM_INTERESTS.filter(([l]) => st.tags.includes(l)).flatMap(([, ds]) => ds);
    if (ints.length) { const nw = S.items.filter(i => i.createdAt && daysBetween(i.createdAt.slice(0, 10), t) <= 14 && ints.includes(i.dept) && !b.items[i.id]); if (nw.length) out.push({ k: 'newitem', c, p: 3, t: 'وصل صنف جديد يناسب اهتمامه: ' + nw.slice(0, 2).map(i => i.name).join('، ') }); }
    const pr = (S.promos || []).filter(p => p.active !== false && p.from && p.from <= t && daysBetween(p.from, t) <= 7 && (!p.to || p.to >= t) && !p.forCust && Object.keys(b.items).some(id => { const it = item(id); return it && typeof inScope === 'function' && inScope(p.scope || {}, it); }));
    if (pr.length) out.push({ k: 'promo', c, p: 2, t: 'بدأ عرض على صنف سبق شراؤه: ' + pr[0].name });
  }
  for (const x of S.crmContacts || []) if (x.nextDate && !x.done && x.nextDate <= t) { const c = cust(x.custId); if (c && crmVisible(c)) out.push({ k: 'follow', c, p: 1, t: 'موعد متابعة ' + x.nextDate + (x.note ? ' — ' + x.note : ''), ref: x.id }); }
  for (const d of docsOf('quote', d => live(d) && d.partner && daysBetween(d.date, t) >= 7 && daysBetween(d.date, t) <= 60)) {
    if (typeof downstream === 'function' && downstream(d).length) continue; const c = cust(d.partner); if (!c || c.cash || !crmVisible(c)) continue;
    out.push({ k: 'quote', c, p: 2, t: 'عرض سعر ' + d.no + ' (' + money(docTotals(d).total) + ') لم يتحول لبيان بيع منذ ' + daysBetween(d.date, t) + ' يوماً', doc: d.id });
  }
  for (const k of S.crmCampaigns || []) if (['approved', 'running'].includes(k.status)) { const left = daysBetween(t, k.end); if (left >= 0 && left <= 3) out.push({ k: 'camp', c: null, p: 2, t: 'الحملة ' + k.no + ' «' + k.name + '» تنتهي خلال ' + left + ' يوم', camp: k.id }); }
  return out.sort(by(x => x.p));
}

/* ---------- الاحتفاظ والحذف ---------- */
/** المرشحون لإخفاء الهوية: لا شراء ولا تواصل منذ مدة الاحتفاظ، ورصيدهم صفر (المستندات تبقى للنظام الضريبي) */
function crmRetention() {
  const y = num(crmRules().retainYears) || 6, lim = addDays(today(), -365 * y);
  return S.customers.filter(c => !c.cash && !c.mergedInto && !c.anonymized).map(c => { const st = crmStats(c), lc = crmContactsOf(c.id)[0]; return { c, last: [st.last, lc && lc.date, c.createdAt].filter(Boolean).sort().pop() || '', bal: custBalance(c.id) }; }).filter(x => x.last && x.last < lim && Math.abs(x.bal) < 0.01);
}
function crmAnonymize(c) {
  if (!canX('crm_merge')) throw new Error('إخفاء الهوية للمالك والمدير العام');
  if (Math.abs(custBalance(c.id)) >= 0.01) throw new Error('العميل عليه/له رصيد');
  const name0 = c.name; Object.assign(c, { name: 'عميل مُخفى ' + (c.no || ''), phone: '', phones: [], email: '', address: '', area: '', notes: '', anonymized: new Date().toISOString(), consent: { wa: { on: false }, sms: { on: false }, email: { on: false } } });
  logAct('إخفاء هوية عميل (سياسة الاحتفاظ)', (c.no || '') + ' — كان: ' + name0.slice(0, 1) + '…', c.id); commit();
}
