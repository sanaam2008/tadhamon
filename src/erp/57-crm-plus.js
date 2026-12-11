/* =====================================================================
   TADHAMON CRM — المرحلة المتقدمة (مدمجة في نفس نظام العملاء، بدون جداول عملاء مكررة):
   البصمة الشرائية، RFM، الولاء (مستويات/انتهاء/مكافآت/سجل)، ملف المقاسات، التفضيلات،
   الضمان والتركيب، الشكاوى ورضا العملاء، تنبيه عودة العميل أثناء البيع، البيع الإضافي،
   الإحالات، ومؤشرات الاحتفاظ والعودة.
   المجموعات الجديدة: crmMeasures, crmTickets, loyaltyAdj — والتفضيلات والمُحيل داخل سجل العميل نفسه.
   ===================================================================== */

/* ---------- البصمة الشرائية ---------- */
function crmFingerprint(c) {
  const b = crmB(c.id), agg = (key) => { const m = {}; for (const d of b.invs) for (const l of d.lines || []) { const it = item(l.itemId); if (!it) continue; const k = key(it, l); if (!k) continue; const o = m[k] || (m[k] = { k, n: 0, qty: 0, v: 0, docs: new Set() }); o.qty = r3(o.qty + num(l.qty)); o.v = r2(o.v + lineTotal(l)); o.docs.add(d.id); } return Object.values(m).map(o => ({ k: o.k, qty: o.qty, v: o.v, n: o.docs.size })).sort(by(x => x.v, true)); };
  const units = []; for (const d of b.invs) for (const l of d.lines || []) if (num(l.qty) > 0 && num(l.price) > 0) units.push(num(l.price));
  const st = crmStats(c), years = b.first ? Math.max(1, daysBetween(b.first, today()) / 365) : 1;
  return {
    colors: agg(it => it.color), patterns: agg(it => it.model || it.pattern || ''), depts: agg(it => it.dept), sizes: agg((it, l) => l.size || it.size || ''),
    brands: agg(it => it.brand || it.origin || ''), favs: agg(it => it.id).slice(0, 8).map(x => ({ ...x, it: item(x.k) })),
    avg: st.avg, perYear: r2(st.n / years), avgGap: st.avgGap, last: st.last, days: st.days,
    priceMin: units.length ? Math.min(...units) : 0, priceMax: units.length ? Math.max(...units) : 0, priceAvg: units.length ? r2(units.reduce((a, x) => a + x, 0) / units.length) : 0
  };
}

/* ---------- RFM ---------- */
const RFM_SEGS = [
  ['أبطال', s => s.R >= 4 && s.F >= 4 && s.M >= 4, 'ok'], ['عملاء أوفياء', s => s.F >= 4 && s.R >= 3, 'ok'], ['لا يمكن خسارتهم', s => s.R <= 2 && s.F >= 4 && s.M >= 4, 'bad'],
  ['معرضون للفقد', s => s.R <= 2 && (s.F >= 3 || s.M >= 3), 'warn'], ['عملاء جدد', s => s.R >= 4 && s.F <= 1, 'info'], ['واعدون', s => s.R >= 4 && s.F <= 3, 'info'],
  ['يحتاجون اهتماماً', s => s.R === 3 && s.F <= 3, 'warn'], ['مفقودون', s => s.R <= 1 && s.F <= 2, 'muted'], ['خاملون', () => true, 'muted']
];
/** درجات 1-5 بالخماسيات على عملاء لهم مشتريات فعلية فقط */
function crmRFM() {
  const L = crmCustomers().map(c => ({ c, st: crmStats(c) })).filter(x => x.st.n);
  if (!L.length) return [];
  const q = (arr, v, inv) => { const s = arr.slice().sort((a, b) => a - b); const i = s.filter(x => x <= v).length / s.length; const sc = Math.min(5, Math.max(1, Math.ceil(i * 5))); return inv ? 6 - sc : sc; };
  const Rs = L.map(x => x.st.days), Fs = L.map(x => x.st.n), Ms = L.map(x => x.st.spent);
  return L.map(x => { const s = { R: q(Rs, x.st.days, true), F: q(Fs, x.st.n), M: q(Ms, x.st.spent) }; if (x.st.n === 1 && daysBetween(x.st.first, today()) <= crmRules().newDays) s.R = Math.max(s.R, 4); const seg = RFM_SEGS.find(g => g[1](s)); return { ...x, ...s, code: '' + s.R + s.F + s.M, seg: seg[0], cls: seg[2] }; });
}

/* ---------- مؤشرات الاحتفاظ والعودة ---------- */
function crmRetentionKpis() {
  const t = today(), y1 = addDays(t, -365), y2 = addDays(t, -730), buy = {};
  for (const d of S.docs) if (d.type === 'inv' && live(d) && d.partner) { const c = cust(d.partner); if (!c || c.cash || c.mergedInto || !crmVisible(c)) continue; const o = buy[d.partner] || (buy[d.partner] = { prev: 0, cur: 0, n: 0 }); o.n++; if (d.date > y1) o.cur++; else if (d.date > y2) o.prev++; }
  const L = Object.values(buy), prev = L.filter(o => o.prev), kept = prev.filter(o => o.cur), rep = L.filter(o => o.n >= 2);
  return { retention: prev.length ? r2(kept.length / prev.length * 100) : null, prevN: prev.length, keptN: kept.length, repeat: L.length ? r2(rep.length / L.length * 100) : null, freq: L.length ? r2(sum(L, 'n') / L.length) : 0, buyers: L.length };
}

/* ---------- التفضيلات (داخل سجل العميل) ---------- */
const CRM_PREF_KEYS = [['colors', 'الألوان المفضلة'], ['patterns', 'النقشات/الموديلات'], ['brands', 'الماركات/المنشأ'], ['products', 'المنتجات المفضلة'], ['budget', 'الميزانية التقريبية'], ['notes', 'ملاحظات الذوق']];
function crmSetPrefs(c, f, src) {
  if (!crmVisible(c)) throw new Error('خارج صلاحيتك');
  const p = {}; for (const [k] of CRM_PREF_KEYS) p[k] = String(f[k] || '').trim();
  const old = c.prefs || {}, ch = CRM_PREF_KEYS.filter(([k]) => (old[k] || '') !== p[k]).map(([, t]) => t);
  if (!ch.length) return false;
  c.prefs = { ...p, at: new Date().toISOString(), by: (me() || {}).id, src: src || 'الموظف' };
  (c.prefsLog = c.prefsLog || []).push({ at: c.prefs.at, by: c.prefs.by, act: 'تحديث', fields: ch.join('، '), src: c.prefs.src });
  logAct('تحديث تفضيلات عميل', (c.no || '') + ' ' + c.name + ' — ' + ch.join('، '), c.id); commit(); return true;
}
function crmDeletePrefs(c, why) {
  if (!crmVisible(c)) throw new Error('خارج صلاحيتك');
  delete c.prefs; (c.prefsLog = c.prefsLog || []).push({ at: new Date().toISOString(), by: (me() || {}).id, act: 'حذف بطلب العميل', fields: 'كل التفضيلات', src: why || 'طلب العميل' });
  logAct('حذف تفضيلات عميل بطلبه', (c.no || '') + ' ' + c.name, c.id); commit();
}

/* ---------- ملف المقاسات ---------- */
const CRM_FLOORS = ['بلاط', 'رخام', 'خرسانة/أسمنت', 'باركيه/خشب', 'موكيت قديم', 'تراب/أرض خارجية', 'أخرى'];
function crmSaveMeasure(o) {
  const c = cust(o.custId); if (!c || !crmVisible(c)) throw new Error('خارج صلاحيتك');
  if (!String(o.room || '').trim()) throw new Error('اسم الغرفة/الموقع مطلوب');
  const L = num(o.len), W = num(o.wid); if (L <= 0 || W <= 0) throw new Error('الطول والعرض لازم أكبر من صفر');
  o.area = r2(num(o.area) > 0 && o.areaManual ? num(o.area) : L * W);
  const isNew = !o.id; if (isNew) { o.id = uid(); o.no = nextNo('MS', 4); o.createdAt = new Date().toISOString(); o.createdBy = (me() || {}).id; o.branch = o.branch || defaultBranch(); (S.crmMeasures = S.crmMeasures || []).push(o); }
  else { o.editedAt = new Date().toISOString(); o.editedBy = (me() || {}).id; }
  logAct(isNew ? 'إضافة مقاس عميل' : 'تعديل مقاس عميل', o.no + ' ' + c.name + ' — ' + o.room + ' ' + o.area + ' م²', c.id); commit(); return o;
}
/** ضغط صور الموقع (900px) لتقليل حجم المزامنة */
function crmPhoto(file) {
  return new Promise((res, rej) => { if (!file.type.startsWith('image/')) return rej(new Error('الملف ليس صورة')); const fr = new FileReader(); fr.onload = () => { const img = new Image(); img.onload = () => { const k = Math.min(1, 900 / Math.max(img.width, img.height)), cv = document.createElement('canvas'); cv.width = img.width * k; cv.height = img.height * k; cv.getContext('2d').drawImage(img, 0, 0, cv.width, cv.height); res(cv.toDataURL('image/jpeg', 0.6)); }; img.onerror = () => rej(new Error('صورة غير صالحة')); img.src = fr.result; }; fr.readAsDataURL(file); });
}

/* ---------- الضمان والتركيب ---------- */
const crmWarrantyMonths = dept => num(((S.settings || {}).crmWarranty || {})[dept]);
function crmWarranties(cid) {
  const out = [], t = today();
  for (const d of S.docs) {
    if (d.type !== 'inv' || !live(d) || !d.partner || (cid && d.partner !== cid)) continue;
    const c = cust(d.partner); if (!c || c.cash || !crmVisible(c)) continue;
    const ins = (S.installs || []).filter(i => i.refId === d.id), done = ins.find(i => i.status === 'منجز');
    for (const l of d.lines || []) {
      const it = item(l.itemId); if (!it || !num(l.qty)) continue;
      const m = num((done || ins[0] || {}).warrantyMonths) || num(it.warrantyMonths) || crmWarrantyMonths(it.dept);
      const start = (done && (done.doneAt || done.date)) || d.date, end = m ? addMonths(start, m) : '';
      const tk = (S.crmTickets || []).filter(k => k.invId === d.id && (!k.itemId || k.itemId === it.id));
      out.push({ custId: d.partner, name: c.name, invId: d.id, inv: d.no, saleDate: d.date, installDate: done ? (done.doneAt || done.date) : (ins[0] ? ins[0].date + ' (مجدول)' : ''), itemId: it.id, item: (it.code || '') + ' ' + it.name, qty: num(l.qty), unit: it.unit, site: (done || ins[0] || {}).address || c.address || '', techs: ((done || ins[0] || {}).techs || []).map(id => (S.employees.find(e => e.id === id) || {}).name).filter(Boolean).join('، '), months: m, end, status: !m ? 'بدون ضمان محدد' : end < t ? 'منتهي' : daysBetween(t, end) <= 30 ? 'ينتهي قريباً' : 'ساري', tickets: tk.length, open: tk.filter(k => !['resolved', 'closed'].includes(k.status)).length });
    }
  }
  return out;
}

/* ---------- الشكاوى ورضا العملاء ---------- */
const CRM_TK_KINDS = ['عيب مصنعي', 'تركيب', 'تأخير التسليم', 'مقاس/كمية', 'لون/نقشة مختلفة', 'خدمة الموظف', 'سعر/فاتورة', 'صيانة', 'أخرى'];
const CRM_TK_ST = { open: 'مفتوحة', progress: 'قيد المعالجة', waiting: 'بانتظار العميل', resolved: 'تم الحل', closed: 'مغلقة' };
const CRM_TK_PRI = { 1: 'عاجلة', 2: 'عالية', 3: 'عادية' };
const crmTkCanEdit = k => canX('crm_all') || k.owner === (me() || {}).id || k.createdBy === (me() || {}).id;
function crmSaveTicket(k) {
  const c = cust(k.custId); if (!c || !crmVisible(c)) throw new Error('خارج صلاحيتك');
  if (!String(k.desc || '').trim()) throw new Error('وصف الشكوى مطلوب');
  if (k.invId) { const d = doc(k.invId); if (!d || d.partner !== c.id) throw new Error('بيان البيع لا يخص هذا العميل'); }
  const isNew = !k.id, u = (me() || {}).id;
  if (isNew) { Object.assign(k, { id: uid(), no: nextNo('TK', 4), status: 'open', createdAt: new Date().toISOString(), createdBy: u, branch: k.branch || defaultBranch(), log: [] }); k.due = addDays(k.date || today(), num(k.slaDays) || 3); k.log.push({ at: k.createdAt, by: u, t: 'تسجيل الشكوى' }); (S.crmTickets = S.crmTickets || []).push(k); }
  else if (!crmTkCanEdit(k)) throw new Error('تعديل الشكوى للمسؤول عنها أو مدير المبيعات');
  else { k.due = addDays(k.date || k.createdAt.slice(0, 10), num(k.slaDays) || 3); k.log.push({ at: new Date().toISOString(), by: u, t: 'تعديل البيانات' }); }
  logAct(isNew ? 'تسجيل شكوى عميل' : 'تعديل شكوى', k.no + ' ' + c.name + ' — ' + k.kind, c.id); commit(); return k;
}
function crmTicketStatus(k, st, o = {}) {
  if (!crmTkCanEdit(k)) throw new Error('تحديث الشكوى للمسؤول عنها أو مدير المبيعات');
  if (!CRM_TK_ST[st]) throw new Error('حالة غير معروفة');
  if (['resolved', 'closed'].includes(st) && !String(o.resolution || k.resolution || '').trim()) throw new Error('سجّل نتيجة المعالجة قبل الإغلاق');
  if (o.sat !== undefined && o.sat !== '' && (num(o.sat) < 1 || num(o.sat) > 5)) throw new Error('الرضا من 1 إلى 5');
  const at = new Date().toISOString();
  if (o.resolution) k.resolution = String(o.resolution).trim();
  if (o.sat !== undefined && o.sat !== '') { k.sat = num(o.sat); k.satAt = at; }
  if (st === 'resolved' && !k.resolvedAt) k.resolvedAt = at;
  k.status = st; (k.log = k.log || []).push({ at, by: (me() || {}).id, t: CRM_TK_ST[st] + (o.note ? ' — ' + o.note : '') + (o.sat ? ' — رضا ' + o.sat + '/5' : '') });
  logAct('تحديث شكوى', k.no + ' → ' + CRM_TK_ST[st], k.custId); commit();
}
const crmTkLate = k => !['resolved', 'closed'].includes(k.status) && k.due < today();
const crmTkHours = k => k.resolvedAt ? Math.round((new Date(k.resolvedAt) - new Date(k.createdAt)) / 36e5) : null;
const crmTickets = () => (S.crmTickets || []).filter(k => { const c = cust(k.custId); return c && crmVisible(c); });

/* ---------- الإحالات ---------- */
function crmSetReferrer(c, refId) {
  const r = cust(refId);
  if (!crmVisible(c)) throw new Error('خارج صلاحيتك');
  if (!r || r.cash || r.mergedInto) throw new Error('العميل المُحيل غير صالح');
  if (r.id === c.id) throw new Error('ما يصح يحيل العميل نفسه');
  if (crmPhones(r).some(p => crmPhones(c).includes(p))) throw new Error('نفس رقم الجوال — ما تُعتبر إحالة');
  if (c.referredBy) throw new Error('هذا العميل مسجّل له مُحيل سابقاً');
  if (docsOf('inv', d => live(d) && d.partner === c.id).length) throw new Error('العميل له مشتريات سابقة — الإحالة تُسجل للعملاء الجدد قبل أول شراء');
  if (r.referredBy === c.id) throw new Error('إحالة دائرية غير مسموحة');
  c.referredBy = r.id; c.referredAt = new Date().toISOString(); c.referredByUser = (me() || {}).id;
  logAct('تسجيل إحالة', (r.no || '') + ' ' + r.name + ' ← ' + (c.no || '') + ' ' + c.name, c.id); commit();
}
/** حالة كل إحالة: الاستحقاق بعد أول بيان بعد التسجيل يحقق الحد الأدنى ومسدد بالكامل وغير مرتجع */
function crmReferrals() {
  const L = loyaltyCfg(), out = [];
  for (const c of S.customers) {
    if (!c.referredBy || c.mergedInto) continue; const r = cust(c.referredBy); if (!r) continue;
    if (!crmVisible(c) && !crmVisible(r)) continue;
    const first = docsOf('inv', d => live(d) && d.partner === c.id && d.date >= String(c.referredAt || '').slice(0, 10)).sort(by(d => d.date + d.no))[0];
    const adj = (S.loyaltyAdj || []).find(a => a.kind === 'referral' && a.newCust === c.id && a.status !== 'void');
    let st = 'بانتظار أول شراء', why = '';
    if (first) { const T = docTotals(first).total, ret = invReturned(first), due = invDue(first); if (T < num(L.refMin)) { st = 'غير مستحقة'; why = 'أول شراء أقل من ' + money(L.refMin); } else if (ret > 0.01) { st = 'غير مستحقة'; why = 'يوجد مرتجع على أول بيان'; } else if (due > 0.01) { st = 'بانتظار السداد'; why = 'المتبقي ' + money(due); } else st = 'مستحقة'; }
    if (adj) { st = adj.status === 'approved' ? (adj.invId && !(doc(adj.invId) && live(doc(adj.invId))) ? 'أُلغيت (البيان ملغى)' : 'صُرفت') : 'بانتظار الاعتماد'; }
    out.push({ c, r, first, adj, st, why, pts: num(L.refPts) });
  }
  return out.sort(by(x => x.c.referredAt || '', true));
}
function crmGrantReferral(newCustId) {
  if (!canX('crm_ok')) throw new Error('صرف مكافآت الإحالة يحتاج اعتماد المالك/المدير العام');
  const x = crmReferrals().find(z => z.c.id === newCustId); if (!x) throw new Error('الإحالة غير موجودة');
  if (x.adj) throw new Error('المكافأة مسجلة سابقاً — منع التكرار');
  if (x.st !== 'مستحقة') throw new Error('الإحالة غير مستحقة: ' + (x.why || x.st));
  if (!(x.pts > 0)) throw new Error('حدد نقاط مكافأة الإحالة في إعداد الولاء');
  const a = { id: uid(), no: nextNo('LA', 5), kind: 'referral', t: 'مكافأة إحالة ' + (x.c.no || '') + ' ' + x.c.name, custId: x.r.id, newCust: x.c.id, invId: x.first.id, pts: x.pts, date: today(), status: 'approved', by: (me() || {}).id, approvedBy: (me() || {}).id, at: new Date().toISOString() };
  (S.loyaltyAdj = S.loyaltyAdj || []).push(a);
  logAct('صرف مكافأة إحالة', a.no + ' — ' + x.r.name + ' +' + a.pts + ' نقطة (بيان ' + x.first.no + ')', x.r.id); commit(); return a;
}

/* ---------- تسويات النقاط والمكافآت (باعتماد) ---------- */
function crmLoyaltyRequest(c, o) {
  if (!crmVisible(c)) throw new Error('خارج صلاحيتك');
  const pts = Math.round(num(o.pts)); if (!pts) throw new Error('عدد النقاط مطلوب');
  if (!String(o.note || o.t || '').trim()) throw new Error('السبب مطلوب');
  if (o.kind === 'reward' && custPoints(c.id) < Math.abs(pts)) throw new Error('رصيد النقاط لا يكفي');
  const auto = canX('crm_ok');
  const a = { id: uid(), no: nextNo('LA', 5), kind: o.kind || 'adjust', t: o.t || '', custId: c.id, pts: o.kind === 'reward' ? -Math.abs(pts) : pts, date: today(), note: o.note || '', status: auto ? 'approved' : 'pending', by: (me() || {}).id, at: new Date().toISOString(), ...(auto ? { approvedBy: (me() || {}).id } : {}) };
  (S.loyaltyAdj = S.loyaltyAdj || []).push(a);
  logAct(auto ? 'تسوية نقاط ولاء' : 'طلب تسوية نقاط', a.no + ' ' + c.name + ' ' + a.pts, c.id); commit(); return a;
}
function crmLoyaltyApprove(id, ok) {
  if (!canX('crm_ok')) throw new Error('الاعتماد للمالك/المدير العام');
  const a = (S.loyaltyAdj || []).find(x => x.id === id); if (!a || a.status !== 'pending') throw new Error('الطلب غير موجود أو معالج');
  if (ok && a.pts < 0 && custPoints(a.custId) < -a.pts) throw new Error('رصيد النقاط لا يكفي');
  a.status = ok ? 'approved' : 'void'; a.approvedBy = (me() || {}).id; a.approvedAt = new Date().toISOString();
  logAct(ok ? 'اعتماد تسوية نقاط' : 'رفض تسوية نقاط', a.no, a.custId); commit();
}

/* ---------- البيع الإضافي ---------- */
const CRM_COMPLEMENTS = { 'موكيت سادة': ['لباد وبراويز', 'خدمات التركيب'], 'موكيت سجاد': ['لباد وبراويز', 'خدمات التركيب'], 'قطع سجاد': ['لباد وبراويز'], 'فينيل (مشمع)': ['خدمات التركيب'], 'الإنجيلة الصناعية': ['خدمات التركيب'], 'بلاطات الموكيت': ['خدمات التركيب'], 'سجاد المساجد': ['مصليات', 'خدمات التركيب'], 'مصليات': ['سجاد المساجد'] };
let _crmCo = null;
function crmCoBuy() {
  const k = S.docs.length + ':' + (S.docs[S.docs.length - 1] || {}).id; if (_crmCo && _crmCo.k === k) return _crmCo.m;
  const m = {}; for (const d of S.docs) { if (d.type !== 'inv' || !live(d)) continue; const ids = [...new Set((d.lines || []).map(l => l.itemId).filter(Boolean))]; for (const a of ids) for (const b of ids) if (a !== b) { const o = m[a] || (m[a] = {}); o[b] = (o[b] || 0) + 1; } }
  _crmCo = { k, m }; return m;
}
/** اقتراحات مع السبب: مشتراة معاً من عملاء آخرين، أو مكملة لمجموعة يشتريها، مع رصيد متوفر */
function crmUpsell(cid, cartLines = [], branch) {
  const co = crmCoBuy(), have = new Set(cartLines.map(l => l.itemId)), sugg = {}, br = branch || defaultBranch();
  const own = cid ? Object.keys(crmB(cid).items) : [];
  const base = [...new Set([...have, ...own])];
  const add = (id, w, why) => { if (have.has(id)) return; const it = item(id); if (!it || it.active === false) return; const q = stockQty(id, br); if (!(q > 0) && !isService(it)) return; const o = sugg[id] || (sugg[id] = { id, it, w: 0, why: [] }); o.w += w; if (!o.why.includes(why)) o.why.push(why); };
  for (const a of base) for (const [b, n] of Object.entries(co[a] || {})) if (n >= 2) add(b, n * (have.has(a) ? 3 : 1), `اشتراه ${n} عميل مع «${(item(a) || {}).name || ''}»`);
  const depts = new Set(base.map(id => (item(id) || {}).dept).filter(Boolean));
  for (const dp of depts) for (const cd of CRM_COMPLEMENTS[dp] || []) { if (base.some(id => (item(id) || {}).dept === cd)) continue; const best = S.items.filter(i => i.dept === cd && i.active !== false).sort(by(i => num((co[i.id] && Object.values(co[i.id]).reduce((a, x) => a + x, 0)) || 0), true)).slice(0, 2); for (const it of best) add(it.id, 2, `مكمّل لـ«${dp}»`); }
  return Object.values(sugg).sort(by(x => x.w, true)).slice(0, 5);
}

/* ---------- تنبيه عودة العميل أثناء البيع ---------- */
const _crmSaleSeen = new Set();
function crmReturnCard(cid, W, compact) {
  const c = cust(cid); if (!c || c.cash || typeof can !== 'function' || !can('crm')) return '';
  const full = crmVisible(c), st = crmStats(c), fp = st.n ? crmFingerprint(c) : null, pr = c.prefs || {};
  if (!st.n && !c.prefs && !(S.crmMeasures || []).some(m => m.custId === c.id)) return '';
  if (full && !_crmSaleSeen.has(c.id)) { _crmSaleSeen.add(c.id); logAct('عرض ملف عميل أثناء البيع', (c.no || '') + ' ' + c.name, c.id); }
  const up = crmUpsell(c.id, (W && W.lines) || [], W && W.branch);
  const tkOpen = (S.crmTickets || []).filter(k => k.custId === c.id && !['resolved', 'closed'].includes(k.status)).length;
  const meas = (S.crmMeasures || []).filter(m => m.custId === c.id).slice(-3);
  const pts = loyaltyCfg().on ? custPoints(c.id) : null;
  return `<details class="crm-rc ${compact ? 'sm' : ''}" ${compact ? '' : 'open'}><summary>👋 عميل عائد: <b>${esc(c.name)}</b> ${crmBadge(st.status)}${st.n ? ` · ${st.n} عملية · آخر شراء ${esc(st.last)}` : ''}${tkOpen ? ' · ' + badge('شكوى مفتوحة ' + tkOpen, 'bad') : ''}${pts !== null ? ' · ' + badge(pts + ' نقطة — ' + loyTierAt(c.id, today()).name, 'info') : ''}</summary>
    <div class="crm-rc-b">${full ? `<div>إجمالي المشتريات <b>${money(st.sales)}</b> · المتبقي <b class="${st.due > 0.01 ? 'bad' : ''}">${money(st.due)}</b> · متوسط ${money(st.avg)}</div>` : '<div class="muted small">ملف العميل المالي خارج صلاحيتك — تظهر التفضيلات والاقتراحات فقط</div>'}
    ${fp && fp.favs.length ? `<div><span class="muted">يفضّل:</span> ${fp.favs.slice(0, 4).map(x => esc(x.it ? x.it.name : '')).join('، ')}${fp.colors[0] ? ' · ألوان: ' + fp.colors.slice(0, 3).map(x => esc(x.k)).join('، ') : ''}</div>` : ''}
    ${pr.colors || pr.products || pr.budget ? `<div><span class="muted">تفضيلاته المسجلة:</span> ${esc([pr.colors, pr.patterns, pr.products, pr.budget && 'ميزانية ' + pr.budget].filter(Boolean).join(' · '))}</div>` : ''}
    ${meas.length ? `<div><span class="muted">مقاسات محفوظة:</span> ${meas.map(m => esc(m.room + ' ' + m.len + '×' + m.wid + ' = ' + m.area + ' م²')).join(' · ')}</div>` : ''}
    ${full && st.n ? `<div><span class="muted">آخر بيانات البيع:</span> ${crmB(c.id).invs.slice(-3).reverse().map(d => `<a href="#/doc/inv/${esc(d.id)}">${esc(d.no)}</a> (${money(docTotals(d).total)})`).join(' · ')}</div>` : ''}
    ${up.length ? `<div class="crm-up"><span class="muted">💡 اقتراحات إضافية:</span>${up.map(x => `<span class="chip sm crm-upi" data-code="${esc(x.it.code)}" title="${esc(x.why.join(' — '))}">${esc(x.it.name)} <small class="muted">${esc(x.why[0])}</small></span>`).join('')}</div>` : ''}
    ${full ? `<a class="small" href="#/c360/${esc(c.id)}" target="_blank">فتح الملف الكامل ↗</a>` : ''}</div></details>`;
}

/* ---------- تبويبات إضافية في #/crm ---------- */
CRM_TABS.splice(CRM_TABS.findIndex(t => t[0] === 'alerts') + 1, 0, ['rfm', '🧭 تحليل RFM', () => true], ['care', '🛠 الشكاوى والضمان', () => true], ['loy', '🎁 الولاء والإحالات', () => true]);
const _crmDash = CRM_VIEWS.dash;
CRM_VIEWS.dash = () => { const K = crmRetentionKpis(), rf = crmRFM(), seg = {}; rf.forEach(x => seg[x.seg] = (seg[x.seg] || 0) + 1); const tk = crmTickets(), sat = tk.filter(k => k.sat);
  const prof = canCost() ? crmCustomers().map(c => ({ c, p: crmStats(c).profit })).filter(x => x.p).sort(by(x => x.p, true)).slice(0, 5) : [];
  return _crmDash() + `<div class="card"><h3>الاحتفاظ والعودة وجودة الخدمة</h3>${kpis([{ t: 'معدل الاحتفاظ (سنوي)', v: K.retention === null ? '—' : K.retention + '%', s: K.keptN + ' من ' + K.prevN + ' عادوا' }, { t: 'معدل العودة (شراء مكرر)', v: K.repeat === null ? '—' : K.repeat + '%' }, { t: 'معدل تكرار الشراء', v: fmt(K.freq), s: 'بيان لكل عميل' }, { t: 'مفقودون (RFM)', v: seg['مفقودون'] || 0, cls: 'muted' }, { t: 'معرضون للفقد', v: (seg['معرضون للفقد'] || 0) + (seg['لا يمكن خسارتهم'] || 0), cls: 'warn' }, { t: 'شكاوى مفتوحة', v: tk.filter(k => !['resolved', 'closed'].includes(k.status)).length, cls: tk.some(crmTkLate) ? 'bad' : '' }, { t: 'متوسط الرضا', v: sat.length ? r2(sum(sat, 'sat') / sat.length) + ' / 5' : '—' }])}
    ${prof.length ? `<h4>الأكثر ربحية</h4>${table([{ k: 'n', t: 'العميل', v: x => x.c.name }, { k: 'p', t: 'مجمل الربح', f: 'money', v: x => x.p }], prof)}` : ''}</div>`; };

CRM_VIEWS.rfm = () => {
  const L = crmRFM(), sf = CUR.q.get('seg') || '', cnt = {}; L.forEach(x => cnt[x.seg] = (cnt[x.seg] || 0) + 1);
  const rows = L.filter(x => !sf || x.seg === sf).sort(by(x => x.st.spent, true));
  return `<div class="card"><h3>تصنيف RFM <small class="muted">حداثة الشراء R · التكرار F · القيمة M — درجات 1 إلى 5 مقارنةً ببقية العملاء</small></h3>
    <div class="chips">${[['', 'الكل', L.length], ...RFM_SEGS.map(g => [g[0], g[0], cnt[g[0]] || 0])].filter(x => x[2] || !x[0]).map(([k, t, n]) => `<a class="chip ${sf === k ? 'on' : ''}" href="${crmLink({ seg: k })}">${esc(t)} <small>${n}</small></a>`).join('')}</div></div>
    <div class="card">${table([{ k: 'n', t: 'العميل', v: x => x.c.name }, { k: 'seg', t: 'الشريحة', f: 'html', v: x => badge(x.seg, x.cls) }, { k: 'code', t: 'RFM' }, { k: 'd', t: 'آخر شراء منذ (يوم)', f: 'num', v: x => x.st.days }, { k: 'f', t: 'مرات الشراء', f: 'num', v: x => x.st.n }, { k: 'm', t: 'صافي المشتريات', f: 'money', v: x => x.st.spent }], rows, { onRow: 1, empty: 'لا يوجد عملاء لهم مشتريات' })}
    <p class="muted small">الأبطال: اشتروا مؤخراً وبتكرار وقيمة عالية · لا يمكن خسارتهم: كانوا كبار المشترين وغابوا · معرضون للفقد: نشاط سابق جيد وغياب حالي · الجدد: أول شراء حديث.</p></div>`;
};
CRM_BIND.rfm = () => { const sf = CUR.q.get('seg') || ''; const rows = crmRFM().filter(x => !sf || x.seg === sf).sort(by(x => x.st.spent, true)); bindRows($$('.card')[2] || view(), rows, x => go('#/c360/' + x.c.id + '?t=fp')); };

CRM_VIEWS.care = () => {
  const tk = crmTickets().slice().reverse(), sf = CUR.q.get('st') || 'active', W = crmWarranties().filter(w => w.months), soon = W.filter(w => w.status === 'ينتهي قريباً');
  const rows = tk.filter(k => sf === 'all' || (sf === 'active' ? !['resolved', 'closed'].includes(k.status) : sf === 'late' ? crmTkLate(k) : k.status === sf));
  const res = tk.filter(k => k.resolvedAt), sat = tk.filter(k => k.sat);
  return kpis([{ t: 'شكاوى مفتوحة', v: tk.filter(k => !['resolved', 'closed'].includes(k.status)).length }, { t: 'متأخرة عن المدة', v: tk.filter(crmTkLate).length, cls: tk.some(crmTkLate) ? 'bad' : 'ok' }, { t: 'متوسط زمن الحل', v: res.length ? Math.round(sum(res, crmTkHours) / res.length) + ' ساعة' : '—' }, { t: 'حُلّت ضمن المدة', v: res.length ? Math.round(res.filter(k => k.resolvedAt.slice(0, 10) <= k.due).length / res.length * 100) + '%' : '—' }, { t: 'متوسط رضا العملاء', v: sat.length ? r2(sum(sat, 'sat') / sat.length) + ' / 5' : '—' }, { t: 'ضمانات تنتهي خلال 30 يوماً', v: soon.length, cls: soon.length ? 'warn' : '' }])
    + `<div class="card"><div class="toolbar"><div class="chips">${[['active', 'النشطة'], ['late', 'المتأخرة'], ...Object.entries(CRM_TK_ST), ['all', 'الكل']].map(([k, t]) => `<a class="chip ${sf === k ? 'on' : ''}" href="${crmLink({ st: k })}">${esc(t)}</a>`).join('')}</div></div>
    ${table([{ k: 'no', t: 'الرقم' }, { k: 'c', t: 'العميل', v: k => (cust(k.custId) || {}).name || '' }, { k: 'kind', t: 'النوع' }, { k: 'inv', t: 'بيان البيع', v: k => (doc(k.invId) || {}).no || '' }, { k: 'o', t: 'المسؤول', v: k => k.owner ? userName(k.owner) : '—' }, { k: 'p', t: 'الأولوية', v: k => CRM_TK_PRI[k.pri] || '' }, { k: 'due', t: 'موعد الحل', f: 'html', v: k => `<span class="${crmTkLate(k) ? 'bad' : ''}">${esc(k.due)}</span>` }, { k: 's', t: 'الحالة', v: k => CRM_TK_ST[k.status] }, { k: 'sat', t: 'الرضا', v: k => k.sat ? '★'.repeat(k.sat) : '' }], rows, { onRow: 1, empty: 'لا توجد شكاوى' })}</div>
    <div class="card"><h3>ضمانات تنتهي قريباً</h3>${table([{ k: 'name', t: 'العميل' }, { k: 'item', t: 'الصنف' }, { k: 'inv', t: 'بيان البيع' }, { k: 'installDate', t: 'التركيب' }, { k: 'end', t: 'انتهاء الضمان' }], soon, { empty: 'لا يوجد' })}
    <p class="muted small">مدة الضمان تُحدد لكل مجموعة من «الإعدادات والقنوات» أو لكل تركيب، وتبدأ من تاريخ التركيب المنجز أو تاريخ البيع.</p></div>`;
};
CRM_BIND.care = () => { const sf = CUR.q.get('st') || 'active'; const rows = crmTickets().slice().reverse().filter(k => sf === 'all' || (sf === 'active' ? !['resolved', 'closed'].includes(k.status) : sf === 'late' ? crmTkLate(k) : k.status === sf)); bindRows($$('.card')[0] || view(), rows, k => crmTicketModal(cust(k.custId), k)); };

CRM_VIEWS.loy = () => {
  const L = loyaltyCfg(), refs = crmReferrals(), pend = (S.loyaltyAdj || []).filter(a => a.status === 'pending' && crmVisible(cust(a.custId) || {}));
  const bal = L.on ? crmCustomers().map(c => ({ c, l: custPointsLedger(c.id) })).filter(x => x.l.balance || x.l.earned).sort(by(x => x.l.balance, true)).slice(0, 100) : [];
  return `<div class="card"><div class="toolbar">${canX('crm_ok') || can('settings') ? '<button class="btn" id="ly-set">⚙ إعداد برنامج الولاء</button>' : ''}<span class="muted small">${L.on ? `مفعّل: نقطة لكل ${esc(L.earnPer)} ر.س · قيمة النقطة ${esc(L.pointValue)} ر.س${num(L.expiryMonths) ? ' · تنتهي بعد ' + esc(L.expiryMonths) + ' شهر' : ' · لا تنتهي'} · المستويات: ${loyTiers().map(t => esc(t.name) + ' ≥' + fmt(t.min) + (num(t.mult) !== 1 ? ' ×' + t.mult : '')).join('، ')}` : 'برنامج النقاط غير مفعّل'}</span></div>
    ${(L.rewards || []).length ? `<div class="chips">${L.rewards.map(r => `<span class="chip sm">🎁 ${esc(r.name)} — ${esc(r.pts)} نقطة</span>`).join('')}</div>` : ''}</div>
    ${pend.length ? `<div class="card"><h3>طلبات بانتظار الاعتماد</h3>${table([{ k: 'no', t: 'الرقم' }, { k: 'c', t: 'العميل', v: a => cust(a.custId).name }, { k: 't', t: 'النوع', v: a => a.t || a.kind }, { k: 'pts', t: 'النقاط', f: 'num' }, { k: 'note', t: 'السبب' }, { k: 'by', t: 'الطالب', v: a => userName(a.by) }, { k: 'x', t: '', f: 'html', v: a => canX('crm_ok') ? `<button class="btn sm primary la-ok" data-id="${a.id}">اعتماد</button><button class="btn sm la-no" data-id="${a.id}">رفض</button>` : 'بانتظار الاعتماد' }], pend)}</div>` : ''}
    <div class="card"><h3>الإحالات</h3>${table([{ k: 'r', t: 'المُحيل', v: x => x.r.name }, { k: 'c', t: 'العميل الجديد', v: x => x.c.name }, { k: 'at', t: 'تاريخ التسجيل', v: x => String(x.c.referredAt || '').slice(0, 10) }, { k: 'f', t: 'أول بيان', v: x => x.first ? x.first.no + ' (' + money(docTotals(x.first).total) + ')' : '—' }, { k: 'st', t: 'الحالة', f: 'html', v: x => badge(x.st, x.st === 'مستحقة' ? 'warn' : x.st === 'صُرفت' ? 'ok' : 'muted') + (x.why ? ` <small class="muted">${esc(x.why)}</small>` : '') }, { k: 'p', t: 'المكافأة', v: x => x.pts + ' نقطة' }, { k: 'a', t: '', f: 'html', v: x => x.st === 'مستحقة' && canX('crm_ok') ? `<button class="btn sm primary rf-ok" data-c="${x.c.id}">صرف المكافأة</button>` : '' }], refs, { empty: 'لا توجد إحالات — تُسجل من ملف العميل الجديد (تبويب الإحالات)' })}
    <p class="muted small">ضوابط منع التلاعب: العميل الجديد بدون مشتريات سابقة، ليس نفس الجوال، مُحيل واحد فقط، لا إحالة دائرية، الاستحقاق بعد سداد أول بيان بالكامل وبدون مرتجع، والصرف مرة واحدة باعتماد. إلغاء البيان يلغي المكافأة تلقائياً.</p></div>
    ${L.on ? `<div class="card"><h3>أرصدة النقاط</h3>${table([{ k: 'n', t: 'العميل', v: x => x.c.name }, { k: 'tier', t: 'المستوى', v: x => loyTierAt(x.c.id, today()).name }, { k: 'e', t: 'المكتسبة', f: 'num', v: x => x.l.earned }, { k: 'u', t: 'المستخدمة', f: 'num', v: x => x.l.used }, { k: 'x', t: 'المنتهية', f: 'num', v: x => x.l.expired }, { k: 'b', t: 'الرصيد', f: 'num', v: x => x.l.balance }, { k: 's', t: 'تنتهي خلال 30 يوماً', f: 'num', v: x => x.l.soon }], bal, { onRow: 1, empty: 'لا يوجد' })}</div>` : ''}`;
};
CRM_BIND.loy = () => {
  const re = () => ROUTES.crm(), run = f => async () => { try { await f(); } catch (e) { toast(e.message, 'err'); } re(); };
  const s = $('#ly-set'); if (s) s.onclick = async () => { await loyaltyModal(); re(); };
  $$('.la-ok').forEach(b => b.onclick = run(() => crmLoyaltyApprove(b.dataset.id, true)));
  $$('.la-no').forEach(b => b.onclick = run(() => crmLoyaltyApprove(b.dataset.id, false)));
  $$('.rf-ok').forEach(b => b.onclick = run(async () => { if (await confirmBox('صرف مكافأة الإحالة؟ تُضاف النقاط لرصيد المُحيل.')) { crmGrantReferral(b.dataset.c); toast('صُرفت المكافأة'); } }));
  if (loyaltyCfg().on) { const bal = crmCustomers().map(c => ({ c, l: custPointsLedger(c.id) })).filter(x => x.l.balance || x.l.earned).sort(by(x => x.l.balance, true)).slice(0, 100); const cards = $$('.card'); bindRows(cards[cards.length - 1], bal, x => go('#/c360/' + x.c.id + '?t=loy')); }
};
// إعداد مدة الضمان لكل مجموعة داخل تبويب الإعدادات
const _crmSet = CRM_VIEWS.set;
CRM_VIEWS.set = () => _crmSet() + `<div class="card"><h3>مدة الضمان لكل مجموعة (شهر)</h3><div class="form-grid" id="wr-f">${DEPTS.map(d => fld(d, `<input type="number" name="${esc(d)}" value="${esc(crmWarrantyMonths(d) || '')}" placeholder="بدون">`)).join('')}</div><button class="btn primary" id="wr-save">حفظ مدد الضمان</button></div>`;
const _crmSetB = CRM_BIND.set;
CRM_BIND.set = () => { _crmSetB(); $('#wr-save').onclick = () => { const f = readForm($('#wr-f')), o = {}; for (const [k, v] of Object.entries(f)) if (num(v) > 0) o[k] = num(v); S.settings.crmWarranty = o; logAct('تعديل مدد الضمان', JSON.stringify(o)); commit(); toast('حُفظت مدد الضمان'); }; };

/* ---------- تبويبات إضافية في ملف العميل 360 ---------- */
C360_TABS.push(['fp', 'البصمة الشرائية'], ['meas', 'المقاسات'], ['prefs', 'التفضيلات'], ['warr', 'الضمان والتركيب'], ['tick', 'الشكاوى'], ['loy', 'الولاء'], ['ref', 'الإحالة']);
const fpTbl = (rows, t) => table([{ k: 'k', t }, { k: 'n', t: 'مرات', f: 'num' }, { k: 'qty', t: 'الكمية', f: 'num' }, { k: 'v', t: 'القيمة', f: 'money' }], rows.slice(0, 8), { empty: 'لا يوجد' });
Object.assign(C360_EXT, {
  fp: { html: c => { const f = crmFingerprint(c), rfm = crmRFM().find(x => x.c.id === c.id); return `<div class="card">${kpis([{ t: 'متوسط قيمة المشتريات', v: money(f.avg) }, { t: 'معدل التكرار', v: f.perYear + ' / سنة' }, { t: 'متوسط الفترة بين المشتريات', v: f.avgGap != null ? f.avgGap + ' يوم' : '—' }, { t: 'آخر شراء', v: f.last || '—', s: f.days != null ? 'منذ ' + f.days + ' يوم' : '' }, { t: 'نطاق سعر الوحدة', v: f.priceAvg ? money(f.priceMin) + ' – ' + money(f.priceMax) : '—' }, { t: 'شريحة RFM', v: rfm ? rfm.seg + ' (' + rfm.code + ')' : '—' }])}
      <h4>المنتجات المفضلة</h4>${table([{ k: 'n', t: 'الصنف', v: x => x.it ? (x.it.code || '') + ' ' + x.it.name : '' }, { k: 'n2', t: 'مرات الشراء', f: 'num', v: x => x.n }, { k: 'qty', t: 'الكمية', f: 'num' }, { k: 'v', t: 'القيمة', f: 'money' }], f.favs, { empty: 'لا يوجد' })}
      <div class="crm-grid"><div>${'<h4>الألوان</h4>' + fpTbl(f.colors, 'اللون')}</div><div>${'<h4>النقشات / الموديلات</h4>' + fpTbl(f.patterns, 'النقشة')}</div><div>${'<h4>المجموعات</h4>' + fpTbl(f.depts, 'المجموعة')}</div><div>${'<h4>المقاسات</h4>' + fpTbl(f.sizes, 'المقاس')}</div></div></div>`; } },
  meas: {
    html: c => { const L = (S.crmMeasures || []).filter(m => m.custId === c.id).sort(by(m => m.date, true)); return `<div class="card"><div class="toolbar"><button class="btn primary" id="ms-new">+ مقاس جديد</button><span class="muted small">إجمالي المساحات: ${fmt(sum(L, 'area'))} م²</span></div>${table([{ k: 'no', t: 'الرقم' }, { k: 'date', t: 'تاريخ القياس' }, { k: 'room', t: 'الغرفة/الموقع' }, { k: 'd', t: 'الأبعاد (م)', v: m => m.len + ' × ' + m.wid }, { k: 'area', t: 'المساحة م²', f: 'num' }, { k: 'floor', t: 'نوع الأرضية' }, { k: 'product', t: 'المنتج' }, { k: 'p', t: 'صور', f: 'num', v: m => (m.photos || []).length }, { k: 'by', t: 'الموظف', v: m => userName(m.staff || m.createdBy) }, { k: 'note', t: 'ملاحظات' }], L, { onRow: 1, empty: 'لا توجد مقاسات' })}</div>`; },
    bind: c => { const L = (S.crmMeasures || []).filter(m => m.custId === c.id).sort(by(m => m.date, true)); $('#ms-new').onclick = () => crmMeasureModal(c); bindRows(view(), L, m => crmMeasureModal(c, m)); }
  },
  prefs: {
    html: c => { const p = c.prefs || {}; return `<div class="card"><div class="form-grid" id="pf-f">${CRM_PREF_KEYS.map(([k, t]) => fld(t, `<input name="${k}" value="${esc(p[k] || '')}">`, k === 'notes' ? 'wide' : '')).join('')}${fld('مصدر التحديث', `<select name="src">${['الموظف', 'طلب العميل', 'زيارة المعرض', 'اتصال'].map(x => opt(x, x, p.src || 'الموظف')).join('')}</select>`)}</div>
      <div class="row-btns"><button class="btn primary" id="pf-save">حفظ التفضيلات</button>${c.prefs ? '<button class="btn danger" id="pf-del">حذف التفضيلات بطلب العميل</button>' : ''}</div>${p.at ? `<p class="muted small">آخر تحديث ${esc(p.at.slice(0, 16).replace('T', ' '))} بواسطة ${esc(userName(p.by))}</p>` : ''}
      <h4>سجل التعديلات</h4>${table([{ k: 'at', t: 'الوقت', v: x => x.at.slice(0, 16).replace('T', ' ') }, { k: 'act', t: 'الإجراء' }, { k: 'fields', t: 'الحقول' }, { k: 'src', t: 'المصدر' }, { k: 'by', t: 'بواسطة', v: x => userName(x.by) }], (c.prefsLog || []).slice().reverse(), { empty: 'لا يوجد' })}
      <p class="muted small">التفضيلات بيانات شخصية: تُستخدم لخدمة العميل فقط، ويحق للعميل تحديثها أو طلب حذفها في أي وقت.</p></div>`; },
    bind: c => { $('#pf-save').onclick = () => { const f = readForm($('#pf-f')); try { toast(crmSetPrefs(c, f, f.src) ? 'حُفظت التفضيلات' : 'لا تغيير'); } catch (e) { toast(e.message, 'err'); } ROUTES.c360(c.id); }; const d = $('#pf-del'); if (d) d.onclick = async () => { if (await confirmBox('حذف كل تفضيلات العميل بناءً على طلبه؟ يبقى سجل بالحذف فقط.')) { crmDeletePrefs(c); toast('حُذفت التفضيلات'); ROUTES.c360(c.id); } }; }
  },
  warr: { html: c => `<div class="card">${table([{ k: 'inv', t: 'بيان البيع' }, { k: 'saleDate', t: 'تاريخ البيع' }, { k: 'installDate', t: 'تاريخ التركيب' }, { k: 'item', t: 'الصنف' }, { k: 'qty', t: 'الكمية', f: 'num' }, { k: 'site', t: 'الموقع' }, { k: 'techs', t: 'فني التركيب' }, { k: 'months', t: 'مدة الضمان (شهر)', v: w => w.months || '—' }, { k: 'end', t: 'انتهاء الضمان' }, { k: 'status', t: 'الحالة', f: 'html', v: w => badge(w.status, w.status === 'ساري' ? 'ok' : w.status === 'ينتهي قريباً' ? 'warn' : 'muted') }, { k: 'tickets', t: 'شكاوى/صيانة', v: w => w.tickets ? w.tickets + (w.open ? ' (' + w.open + ' مفتوحة)' : '') : '' }], crmWarranties(c.id), { empty: 'لا توجد مبيعات' })}<p class="muted small">التركيب من «جدولة التركيب» المربوطة بالبيان. مدة الضمان من إعداد المجموعة أو من سجل التركيب.</p></div>` },
  tick: {
    html: c => { const L = (S.crmTickets || []).filter(k => k.custId === c.id).slice().reverse(); return `<div class="card"><div class="toolbar"><button class="btn primary" id="tk-new">+ تسجيل شكوى</button></div>${table([{ k: 'no', t: 'الرقم' }, { k: 'date', t: 'التاريخ' }, { k: 'kind', t: 'النوع' }, { k: 'inv', t: 'البيان', v: k => (doc(k.invId) || {}).no || '' }, { k: 'o', t: 'المسؤول', v: k => k.owner ? userName(k.owner) : '—' }, { k: 'due', t: 'موعد الحل' }, { k: 's', t: 'الحالة', v: k => CRM_TK_ST[k.status] + (crmTkLate(k) ? ' (متأخرة)' : '') }, { k: 'resolution', t: 'نتيجة المعالجة' }, { k: 'sat', t: 'الرضا', v: k => k.sat ? k.sat + '/5' : '' }], L, { onRow: 1, empty: 'لا توجد شكاوى' })}</div>`; },
    bind: c => { const L = (S.crmTickets || []).filter(k => k.custId === c.id).slice().reverse(); $('#tk-new').onclick = () => crmTicketModal(c); bindRows(view(), L, k => crmTicketModal(c, k)); }
  },
  loy: {
    html: c => { const L = loyaltyCfg(), l = custPointsLedger(c.id), tier = loyTierAt(c.id, today()); return `<div class="card">${L.on ? '' : '<p class="warn">برنامج النقاط غير مفعّل — الأرصدة للعرض فقط</p>'}${kpis([{ t: 'رصيد النقاط', v: fmt(l.balance), s: '≈ ' + money(l.balance * num(L.pointValue)) }, { t: 'المستوى', v: tier.name, s: 'مشتريات 12 شهراً ' + money(tier.spend) }, { t: 'المكتسبة', v: fmt(l.earned) }, { t: 'المستخدمة', v: fmt(l.used) }, { t: 'المنتهية', v: fmt(l.expired) }, { t: 'تنتهي خلال 30 يوماً', v: fmt(l.soon), cls: l.soon ? 'warn' : '' }])}
      <div class="row-btns">${(L.rewards || []).map((r, i) => `<button class="btn sm ly-rw" data-i="${i}" ${l.balance < r.pts ? 'disabled' : ''}>🎁 ${esc(r.name)} (${esc(r.pts)})</button>`).join('')}<button class="btn sm" id="ly-adj">± تسوية نقاط</button></div>
      <h4>سجل النقاط</h4>${table([{ k: 'date', t: 'التاريخ' }, { k: 't', t: 'الحركة' }, { k: 'ref', t: 'المرجع' }, { k: 'pts', t: 'النقاط', f: 'num' }, { k: 'note', t: 'ملاحظة' }], l.rows.slice().reverse(), { empty: 'لا توجد حركات' })}
      <p class="muted small">النقاط محسوبة من بيانات البيع الفعلية: تعديل البيان يعيد الحساب بدون تكرار، وإلغاؤه يلغي نقاطه، والمرتجع يخصم نقاطه بنفس مضاعف بيانه الأصلي.</p></div>`; },
    bind: c => {
      const L = loyaltyCfg();
      $$('.ly-rw').forEach(b => b.onclick = async () => { const r = L.rewards[+b.dataset.i]; if (!await confirmBox('استبدال «' + r.name + '» مقابل ' + r.pts + ' نقطة؟' + (canX('crm_ok') ? '' : ' (يحتاج اعتماد)'))) return; try { const a = crmLoyaltyRequest(c, { kind: 'reward', pts: r.pts, t: 'استبدال مكافأة: ' + r.name, note: r.name }); toast(a.status === 'approved' ? 'تم الاستبدال' : 'أُرسل للاعتماد'); } catch (e) { toast(e.message, 'err'); } ROUTES.c360(c.id); });
      $('#ly-adj').onclick = async () => { const r = await modal('تسوية نقاط — ' + c.name, `<div class="form-grid">${fld('النقاط (+ إضافة / − خصم)', '<input type="number" name="pts">')}${fld('السبب', '<input name="note">', 'wide')}</div><p class="muted small">${canX('crm_ok') ? 'تُعتمد مباشرة.' : 'تُرسل للاعتماد قبل احتسابها.'}</p>`, { actions: [{ label: 'حفظ', cls: 'primary', onClick: ov => crmLoyaltyRequest(c, { kind: 'adjust', ...readForm(ov), t: 'تسوية يدوية' }) }, { label: 'إلغاء', value: null }] }); if (r) { toast(r.status === 'approved' ? 'تمت التسوية' : 'أُرسلت للاعتماد'); ROUTES.c360(c.id); } };
    }
  },
  ref: {
    html: c => { const r = c.referredBy && cust(c.referredBy), mine = crmReferrals().filter(x => x.r.id === c.id); return `<div class="card"><h4>المُحيل</h4>${r ? `<p>أحاله: <a href="#/c360/${esc(r.id)}">${esc(r.name)}</a> بتاريخ ${esc(String(c.referredAt || '').slice(0, 10))}</p>` : `<div class="row"><select id="rf-sel">${opt('', '— اختر العميل المُحيل —', '')}${S.customers.filter(x => x.id !== c.id && !x.cash && !x.mergedInto).map(x => opt(x.id, (x.no || '') + ' ' + x.name + ' ' + (crmPhones(x)[0] || ''), '')).join('')}</select><button class="btn primary" id="rf-set">تسجيل الإحالة</button></div><p class="muted small">تُسجل الإحالة قبل أول شراء للعميل الجديد فقط.</p>`}
      <h4>العملاء الذين أحالهم</h4>${table([{ k: 'c', t: 'العميل', v: x => x.c.name }, { k: 'f', t: 'أول بيان', v: x => x.first ? x.first.no : '—' }, { k: 'st', t: 'الحالة', v: x => x.st + (x.why ? ' — ' + x.why : '') }, { k: 'p', t: 'المكافأة', v: x => x.pts + ' نقطة' }], mine, { empty: 'لا يوجد' })}</div>`; },
    bind: c => { const b = $('#rf-set'); if (b) b.onclick = () => { try { crmSetReferrer(c, $('#rf-sel').value); toast('سُجلت الإحالة'); } catch (e) { toast(e.message, 'err'); } ROUTES.c360(c.id); }; }
  }
});

async function crmMeasureModal(c, m0) {
  const m = m0 ? { ...m0, photos: [...(m0.photos || [])] } : { custId: c.id, date: today(), staff: (me() || {}).id, photos: [] };
  const r = await modal(m0 ? 'مقاس ' + m0.no : 'مقاس جديد — ' + c.name, `<div class="form-grid">${fld('الغرفة/الموقع', `<input name="room" value="${esc(m.room || '')}" placeholder="مجلس رجال، غرفة نوم 1…">`)}${fld('تاريخ القياس', `<input type="date" name="date" value="${esc(m.date)}">`)}
    ${fld('الطول (م)', `<input name="len" inputmode="decimal" value="${esc(m.len || '')}">`)}${fld('العرض (م)', `<input name="wid" inputmode="decimal" value="${esc(m.wid || '')}">`)}${fld('المساحة م² (تلقائي)', `<input name="area" inputmode="decimal" value="${esc(m.area || '')}" id="ms-area">`)}
    ${fld('نوع الأرضية', `<select name="floor">${opt('', '—', m.floor || '')}${CRM_FLOORS.map(x => opt(x, x, m.floor || '')).join('')}</select>`)}${fld('المنتج المستخدم/المقترح', `<input name="product" value="${esc(m.product || '')}">`)}
    ${fld('الموظف المسؤول', `<select name="staff">${userOptions(m.staff)}</select>`)}${fld('ملاحظات القياس', `<textarea name="note" rows="2">${esc(m.note || '')}</textarea>`, 'wide')}
    ${fld('صور الموقع (حتى 4)', `<input type="file" accept="image/*" multiple id="ms-ph"><div class="crm-ph" id="ms-pl"></div>`, 'wide')}</div>`, {
    wide: true, onOpen: ov => {
      const draw = () => { $('#ms-pl', ov).innerHTML = m.photos.map((p, i) => `<span><img src="${p}" alt=""><button type="button" data-i="${i}">✕</button></span>`).join(''); $$('#ms-pl button', ov).forEach(b => b.onclick = () => { m.photos.splice(+b.dataset.i, 1); draw(); }); };
      const calc = () => { const L = num($('[name=len]', ov).value), W = num($('[name=wid]', ov).value); if (L && W && !m.areaManual) $('#ms-area', ov).value = r2(L * W); };
      $('[name=len]', ov).oninput = calc; $('[name=wid]', ov).oninput = calc; $('#ms-area', ov).oninput = () => { m.areaManual = true; };
      $('#ms-ph', ov).onchange = async e => { for (const f of [...e.target.files].slice(0, 4 - m.photos.length)) { try { m.photos.push(await crmPhoto(f)); } catch (x) { toast(x.message, 'err'); } } e.target.value = ''; draw(); };
      draw();
    },
    actions: [{ label: 'حفظ', cls: 'primary', onClick: ov => { const f = readForm(ov); const o = m0 || m; Object.assign(o, f, { custId: c.id, len: num(f.len), wid: num(f.wid), area: num(f.area), areaManual: m.areaManual, photos: m.photos }); return crmSaveMeasure(o); } }, { label: 'إلغاء', value: null }]
  });
  if (r) { toast('حُفظ المقاس'); ROUTES[CUR.name](...(CUR.args || [])); }
}
async function crmTicketModal(c, k0) {
  const k = k0 || { custId: c.id, date: today(), kind: CRM_TK_KINDS[0], pri: 3, slaDays: 3, owner: (me() || {}).id };
  const invs = docsOf('inv', d => live(d) && d.partner === c.id).sort(by(d => d.date, true));
  const ed = !k0 || crmTkCanEdit(k0);
  const body = `<div class="form-grid">${fld('العميل', `<b>${esc(c.name)}</b>`)}${fld('التاريخ', `<input type="date" name="date" value="${esc(k.date)}" ${k0 ? 'disabled' : ''}>`)}
    ${fld('بيان البيع المرتبط', `<select name="invId">${opt('', '— بدون —', k.invId || '')}${invs.map(d => opt(d.id, d.no + ' — ' + d.date + ' — ' + money(docTotals(d).total), k.invId || '')).join('')}</select>`)}${fld('نوع المشكلة', `<select name="kind">${CRM_TK_KINDS.map(x => opt(x, x, k.kind)).join('')}</select>`)}
    ${fld('الأولوية', `<select name="pri">${Object.entries(CRM_TK_PRI).map(([v, t]) => opt(v, t, String(k.pri))).join('')}</select>`)}${fld('مدة الحل (يوم)', `<input type="number" name="slaDays" value="${esc(k.slaDays)}">`)}
    ${fld('الموظف المسؤول', `<select name="owner">${userOptions(k.owner)}</select>`)}${fld('وصف الشكوى', `<textarea name="desc" rows="3">${esc(k.desc || '')}</textarea>`, 'wide')}</div>
    ${k0 ? `<h4>الحالة: ${esc(CRM_TK_ST[k.status])}${crmTkLate(k) ? ' ' + badge('متأخرة', 'bad') : ''} · موعد الحل ${esc(k.due)}</h4><div class="form-grid">${fld('تغيير الحالة', `<select id="tk-st">${Object.entries(CRM_TK_ST).map(([v, t]) => opt(v, t, k.status)).join('')}</select>`)}${fld('نتيجة المعالجة', `<textarea id="tk-res" rows="2">${esc(k.resolution || '')}</textarea>`, 'wide')}${fld('رضا العميل (1-5)', `<select id="tk-sat">${opt('', '—', String(k.sat || ''))}${[5, 4, 3, 2, 1].map(n => opt(String(n), '★'.repeat(n) + ' ' + n, String(k.sat || ''))).join('')}</select>`)}${fld('ملاحظة المتابعة', '<input id="tk-note">', 'wide')}</div>
    <h4>سجل المتابعة</h4>${table([{ k: 'at', t: 'الوقت', v: x => x.at.slice(0, 16).replace('T', ' ') }, { k: 't', t: 'الإجراء' }, { k: 'by', t: 'بواسطة', v: x => userName(x.by) }], (k.log || []).slice().reverse())}` : ''}`;
  const r = await modal(k0 ? 'شكوى ' + k0.no : 'تسجيل شكوى', body, {
    wide: true, actions: ed ? [{ label: 'حفظ', cls: 'primary', onClick: ov => { const f = readForm(ov); const o = k0 || k; Object.assign(o, { invId: f.invId, kind: f.kind, pri: num(f.pri), slaDays: num(f.slaDays), owner: f.owner, desc: f.desc }, k0 ? {} : { date: f.date }); crmSaveTicket(o); if (k0) { const st = $('#tk-st', ov).value, res = $('#tk-res', ov).value, sat = $('#tk-sat', ov).value, note = $('#tk-note', ov).value; if (st !== k0.status || res !== (k0.resolution || '') || sat !== String(k0.sat || '') || note) crmTicketStatus(o, st, { resolution: res, sat, note }); } return o; } }, { label: 'إغلاق', value: null }] : [{ label: 'إغلاق', value: null }]
  });
  if (r) { toast('حُفظت الشكوى'); ROUTES[CUR.name](...(CUR.args || [])); }
}

/* ---------- تقارير المرحلة المتقدمة ---------- */
R('c-rfm', CRMC, 'تصنيف العملاء RFM', F => { const rows = crmRFM().map(x => ({ ...crmRowBase(x.c), seg: x.seg, code: x.code, d: x.st.days, n: x.st.n, m: x.st.spent })).sort(by(r => r.m, true)); return { cols: [...crmCustCols, C('seg', 'الشريحة'), C('code', 'RFM'), C('d', 'آخر شراء منذ (يوم)', 'num'), C('n', 'مرات الشراء', 'num'), C('m', 'صافي المشتريات', 'money')], rows, note: 'درجات 1-5 بالخماسيات مقارنة ببقية العملاء الذين لهم مشتريات فعلية.' }; }, { asOf: 1 });
R('c-retention', CRMC, 'معدل الاحتفاظ والعودة', F => { const K = crmRetentionKpis(); return { kpis: [{ t: 'معدل الاحتفاظ السنوي', v: K.retention === null ? '—' : K.retention + '%' }, { t: 'معدل العودة', v: K.repeat === null ? '—' : K.repeat + '%' }, { t: 'تكرار الشراء', v: fmt(K.freq) }], cols: [C('t', 'المؤشر'), C('v', 'القيمة'), C('d', 'الطريقة')], rows: [{ t: 'عملاء اشتروا قبل 12-24 شهراً', v: K.prevN, d: 'قاعدة الاحتفاظ' }, { t: 'منهم اشتروا خلال آخر 12 شهراً', v: K.keptN, d: 'المحتفظ بهم' }, { t: 'إجمالي المشترين', v: K.buyers, d: '' }] }; }, { asOf: 1 });
R('c-tickets', CRMC, 'الشكاوى ورضا العملاء', F => { const rows = crmTickets().filter(k => inP(k.date, F)).map(k => ({ no: k.no, date: k.date, name: (cust(k.custId) || {}).name || '', kind: k.kind, inv: (doc(k.invId) || {}).no || '', owner: k.owner ? userName(k.owner) : '', due: k.due, st: CRM_TK_ST[k.status], late: crmTkLate(k) || (k.resolvedAt && k.resolvedAt.slice(0, 10) > k.due) ? 'نعم' : '', h: crmTkHours(k), sat: k.sat || '' })); const s = rows.filter(r => r.sat); return { kpis: [{ t: 'الشكاوى', v: rows.length }, { t: 'متأخرة', v: rows.filter(r => r.late).length }, { t: 'متوسط الرضا', v: s.length ? r2(sum(s, 'sat') / s.length) + '/5' : '—' }], cols: [C('no', 'الرقم'), C('date', 'التاريخ'), C('name', 'العميل'), C('kind', 'النوع'), C('inv', 'البيان'), C('owner', 'المسؤول'), C('due', 'موعد الحل'), C('st', 'الحالة'), C('late', 'تجاوز المدة'), C('h', 'زمن الحل (ساعة)', 'num'), C('sat', 'الرضا', 'num')], rows }; });
R('c-warranty', CRMC, 'سجل الضمان والتركيب', F => { const rows = crmWarranties().filter(w => inP(w.saleDate, F)).map(w => ({ name: w.name, inv: w.inv, sale: w.saleDate, ins: w.installDate, it: w.item, qty: w.qty, site: w.site, tech: w.techs, m: w.months || '', end: w.end, st: w.status, tk: w.tickets })); return { cols: [C('name', 'العميل'), C('inv', 'البيان'), C('sale', 'تاريخ البيع'), C('ins', 'تاريخ التركيب'), C('it', 'الصنف'), C('qty', 'الكمية', 'num'), C('site', 'الموقع'), C('tech', 'الفني'), C('m', 'الضمان (شهر)', 'num'), C('end', 'انتهاء الضمان'), C('st', 'الحالة'), C('tk', 'شكاوى', 'num')], rows }; });
R('c-loyalty', CRMC, 'أرصدة وحركات نقاط الولاء', F => { const rows = crmCustomers().map(c => { const l = custPointsLedger(c.id); return { ...crmRowBase(c), tier: loyTierAt(c.id, today()).name, e: l.earned, u: l.used, x: l.expired, b: l.balance, s: l.soon, v: r2(l.balance * num(loyaltyCfg().pointValue)) }; }).filter(r => r.e || r.b).sort(by(r => r.b, true)); return { cols: [...crmCustCols, C('tier', 'المستوى'), C('e', 'المكتسبة', 'num'), C('u', 'المستخدمة', 'num'), C('x', 'المنتهية', 'num'), C('b', 'الرصيد', 'num'), C('s', 'تنتهي خلال 30 يوماً', 'num'), C('v', 'قيمة الرصيد', 'money')], rows, total: totals(rows, ['e', 'u', 'x', 'b', 'v']), note: 'الرصيد التزام محتمل على الشركة بقيمة النقطة المعتمدة.' }; }, { asOf: 1 });
R('c-referrals', CRMC, 'الإحالات ومكافآتها', F => { const rows = crmReferrals().map(x => ({ r: x.r.name, c: x.c.name, at: String(x.c.referredAt || '').slice(0, 10), f: x.first ? x.first.no : '', v: x.first ? docTotals(x.first).total : 0, st: x.st, why: x.why, p: x.adj ? x.adj.pts : '' })); return { cols: [C('r', 'المُحيل'), C('c', 'العميل الجديد'), C('at', 'تاريخ الإحالة'), C('f', 'أول بيان'), C('v', 'قيمته', 'money'), C('st', 'الحالة'), C('why', 'السبب'), C('p', 'النقاط المصروفة', 'num')], rows }; });
