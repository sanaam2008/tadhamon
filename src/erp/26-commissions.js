/* =====================================================================
   إدارة البائعين والعمولات والحوافز — الدفعات (أ) و(ب) و(ج)
   • الأساس: صافي المبيعات بدون الضريبة، لكل بيان بيع وحسب نوعية الصنف (القسم)
   • الاستحقاق حسب الخطة: عند البيع أو عند التحصيل — والمرتجع والإلغاء يُستردان تلقائياً
   • الدورات (أسبوعية افتراضياً): احتساب ← اعتماد (قيد) ← صرف اختياري (نقدي / بنك / مع الراتب)
   • منع التكرار: كل سطر بمفتاح (بيان بيع + بائع + خطة + قاعدة) والدورة تسجّل الفرق فقط
   ===================================================================== */
const COMM_RULES = {
  matrix: { t: 'جدول العمولة: القسم × نوع البيع (نسبة أو ريال لكل متر/قطعة)', lvl: 'inv', n: 8 },
  dept: { t: 'نسبة حسب القسم (نوعية الصنف)', lvl: 'inv', n: 8 },
  pct: { t: 'نسبة ثابتة من صافي المبيعات', lvl: 'inv', n: 1, p: [['rate', 'النسبة %']] },
  perInv: { t: 'مبلغ ثابت لكل بيان بيع', lvl: 'inv', n: 2, p: [['amount', 'المبلغ لكل بيان بيع'], ['min', 'بشرط صافي بيان البيع من']] },
  margin: { t: 'نسبة من هامش الربح', lvl: 'inv', n: 9, p: [['rate', 'النسبة % من الربح']] },
  qty: { t: 'مبلغ لكل متر أو قطعة', lvl: 'inv', n: 10, p: [['perM', 'لكل متر'], ['perPc', 'لكل قطعة']] },
  lowDisc: { t: 'مكافأة انخفاض الخصم', lvl: 'inv', n: 19, p: [['maxDisc', 'إذا الخصم لا يتجاوز %'], ['rate', 'النسبة الإضافية %']] },
  project: { t: 'عمولة المشاريع والعقود', lvl: 'inv', n: 20, p: [['rate', 'النسبة %']] },
  wholesale: { t: 'عمولة البيع بالجملة', lvl: 'inv', n: 21, p: [['min', 'صافي بيان البيع من'], ['rate', 'النسبة %']] },
  tiers: { t: 'شرائح تصاعدية على مبيعات الدورة', lvl: 'cycle', n: 3, p: [['tiers', 'الشرائح (من:نسبة) مثل 0:0.5, 50000:1, 100000:1.5', 'text']] },
  afterTarget: { t: 'عمولة بعد تحقيق الهدف', lvl: 'cycle', n: 4, p: [['rate', 'النسبة % على ما فوق الهدف'], ['target', 'هدف الدورة (0 = هدف الموظف)']] },
  accel: { t: 'مسرّع بعد تجاوز الهدف', lvl: 'cycle', n: 7, p: [['factor', 'مضاعف عمولة بيانات البيع (مثل 1.25)'], ['target', 'هدف الدورة (0 = هدف الموظف)']] },
  collect: { t: 'عمولة التحصيل', lvl: 'cycle', n: 18, p: [['rate', 'النسبة % من المحصّل بدون ضريبة']] },
  stale: { t: 'عمولة الأصناف الراكدة', lvl: 'inv', n: 11, p: [['days', 'راكد إذا ما انباع من (يوم)'], ['rate', 'النسبة الإضافية %']] },
  newItem: { t: 'عمولة الأصناف الجديدة', lvl: 'inv', n: 12, p: [['days', 'جديد خلال (يوم) من أول دخول للمخزون'], ['rate', 'النسبة الإضافية %']] },
  newCust: { t: 'عمولة العميل الجديد (أول بيان بيع)', lvl: 'inv', n: 13, p: [['rate', 'النسبة %'], ['amount', 'و/أو مبلغ ثابت']] },
  repeatCust: { t: 'عمولة العميل المتكرر', lvl: 'inv', n: 14, p: [['months', 'اشترى قبلها خلال (شهر)'], ['rate', 'النسبة %']] },
  recovered: { t: 'عمولة استرجاع عميل منقطع', lvl: 'inv', n: 15, p: [['months', 'منقطع أكثر من (شهر)'], ['rate', 'النسبة %'], ['amount', 'و/أو مبلغ ثابت']] },
  upsell: { t: 'عمولة رفع قيمة البيع عن عرض السعر', lvl: 'inv', n: 16, p: [['rate', 'النسبة % من الزيادة']] },
  cross: { t: 'عمولة البيع المتقاطع (أكثر من قسم)', lvl: 'inv', n: 17, p: [['minDepts', 'عدد الأقسام في بيان البيع من (2 افتراضي)'], ['rate', 'النسبة %'], ['amount', 'و/أو مبلغ ثابت']] },
  points: { t: 'نظام النقاط', lvl: 'inv', n: 24, p: [['per', 'نقطة لكل (ريال صافي)'], ['val', 'قيمة النقطة (ريال)']] },
  season: { t: 'عمولة موسمية', lvl: 'inv', n: 25, p: [['from', 'من (شهر-يوم) مثل 11-20', 'text'], ['to', 'إلى (شهر-يوم) مثل 12-05', 'text'], ['rate', 'النسبة الإضافية %']] },
  streak: { t: 'مكافأة أهداف شهرية متتالية', lvl: 'cycle', n: 22, p: [['months', 'عدد الأشهر المتتالية'], ['amount', 'المكافأة']] },
  growth: { t: 'مكافأة نمو المبيعات عن الفترة السابقة', lvl: 'cycle', n: 23, p: [['minPct', 'بشرط نمو من %'], ['rate', 'النسبة % من الزيادة']] },
  team: { t: 'عمولة الفريق (هدف الفرع)', lvl: 'cycle', n: 26, p: [['target', 'هدف الفرع للدورة (0 = من الأهداف)'], ['rate', 'المجمّع % من مبيعات الفرع'], ['split', 'التوزيع', 'sel', [['equal', 'بالتساوي'], ['sales', 'حسب مبيعات كل بائع']]]] },
  best: { t: 'مكافأة أفضل بائع', lvl: 'cycle', n: 27, p: [['amount', 'المكافأة'], ['min', 'بشرط مبيعات من'], ['scope', 'المنافسة', 'sel', [['all', 'على مستوى الشركة'], ['branch', 'داخل الفرع']]]] },
  perfW: { t: 'مكافأة الأداء الأسبوعية', lvl: 'cycle', n: 28, p: [['minAch', 'عند إنجاز الهدف من % (100 افتراضي)'], ['amount', 'المكافأة']] },
  perfM: { t: 'مكافأة الأداء الشهرية', lvl: 'cycle', n: 29, p: [['minAch', 'عند إنجاز الهدف من % (100 افتراضي)'], ['amount', 'المكافأة']] },
  perfY: { t: 'مكافأة الأداء السنوية', lvl: 'cycle', n: 30, p: [['minAch', 'عند إنجاز الهدف من % (100 افتراضي)'], ['amount', 'المكافأة']] }
};
/** تعريفات العملاء (قابلة للتعديل من الخطة): جديد = أول بيان بيع، متكرر = اشترى خلال 12 شهر، منقطع = آخر شراء قبل أكثر من 12 شهر */
/** أنواع البيع في جدول العمولة. التالف ممنوع بيعه أصلاً فما له عمود */
const SALE_KINDS = { cut: 'قص من رول', piece: 'قطعة', rem: 'بواقي رول', clear: 'تصفية' };
const CELL_MODE = { pct: '%', unit: 'ريال / متر أو قطعة' };
/** نوع البيع لسطر بيان البيع: تصفية ← بواقي ← قص من رول ← قطعة */
function lineKind(l, it, date, branch) {
  if (l.clearId) return 'clear'; // يُختم وقت البيع، فإنشاء تصفية لاحقاً ما يغيّر عمولة بيانات بيع قديمة
  if (l.remnant) return 'rem';
  if (l.rollId || isMeterUnit((it || {}).unit)) return 'cut';
  return 'piece';
}
/** مبلغ خانة الجدول: نسبة من الصافي أو ريال لكل وحدة مباعة (المتر الطولي أو القطعة) */
function cellAmount(cell, r) {
  if (!cell || cell.v === '' || cell.v == null) return 0;
  return cell.m === 'unit' ? r.qty * num(cell.v) : r.net * num(cell.v) / 100;
}
const CUST_KIND = { new: 'عميل جديد', repeat: 'عميل متكرر', recovered: 'عميل مسترجع' };
const COMM_KIND = { inv: 'عمولة بيان بيع', claw: 'استرداد (مرتجع / إلغاء)', cycle: 'مكافأة / حافز الدورة', adj: 'تسوية' };
const COMM_PERIODS = { week: 'أسبوعية', month: 'شهرية', quarter: 'ربع سنوية', year: 'سنوية' };
const COMM_PAYM = { cash: 'نقدي من صندوق الفرع', bank: 'تحويل بنكي', salary: 'مع الراتب (المسيّر)' };
const PLAN_ST = { draft: 'مسودة', active: 'معتمدة', superseded: 'نسخة سابقة', stopped: 'موقوفة' };
const COMM_MANAGE = ['owner', 'gm', 'sales_manager'], COMM_APPROVE = ['owner', 'gm'], COMM_CALC = ['owner', 'gm', 'sales_manager', 'accountant'], COMM_PAY = ['owner', 'gm', 'accountant'];
const COMM_ALL = ['owner', 'gm', 'accountant', 'hr', 'sales_manager'];
const commCan = list => { const u = me(); return !!u && list.includes(u.role); };
const commColls = () => { for (const c of ['commPlans', 'commCycles', 'commLines', 'commPays', 'commAdj', 'targets']) if (!Array.isArray(S[c])) S[c] = []; };

/* ---------- الربط: المستخدم ⇄ الموظف ---------- */
const empOfUser = id => { const u = S.users.find(x => x.id === id); return u && u.empId ? emp(u.empId) : null; };
const userOfEmp = id => S.users.find(u => u.empId === id);
const myEmp = () => { const u = me(); return u && u.empId ? emp(u.empId) : null; };
/** الموظفون الظاهرون حسب الدور: البائع نفسه فقط، ومدير الفرع ومدير المبيعات المقيّد فروعهم */
function commScope() {
  const u = me(); if (!u) return [];
  if (['owner', 'gm', 'accountant', 'hr'].includes(u.role) || (u.role === 'sales_manager' && !(u.branches || []).length)) return S.employees;
  if (['sales_manager', 'branch_manager'].includes(u.role)) { const bs = myBranches().map(b => b.id); return S.employees.filter(e => bs.includes(e.branch)); }
  const e = myEmp(); return e ? [e] : [];
}
/** بائعو بيان البيع وحصصهم (البائع المشارك بنسبته) */
function invSellers(d) {
  const main = empOfUser(d.seller), co = d.coSeller && d.coSeller !== d.seller ? empOfUser(d.coSeller) : null;
  const cs = co && (!main || co.id !== main.id) ? Math.min(100, Math.max(0, d.coShare === '' || d.coShare == null ? 50 : num(d.coShare))) : 0;
  const out = [];
  if (main && cs < 100) out.push({ emp: main, share: (100 - cs) / 100 });
  if (co && cs > 0) out.push({ emp: co, share: cs / 100 });
  return out;
}

/* ---------- الخطط ---------- */
const planByKey = key => S.commPlans.filter(p => p.key === key);
const planName = key => { const p = planByKey(key).sort(by(x => x.ver, true))[0]; return p ? p.name : '—'; };
const ruleTitle = ru => (COMM_RULES[ru.type] || {}).t || ru.type;
/** الخطة السارية للموظف في تاريخ (حسب تاريخ تطبيقها على الموظف ونسخة الخطة المعتمدة وقتها) */
function commPlanAt(e, date) {
  if (!e || !e.commPlan) return null;
  if (e.commFrom && date < e.commFrom) return null;
  if (e.commTo && date > e.commTo) return null;
  return planByKey(e.commPlan).filter(p => p.approvedAt && p.from <= date && (!p.to || p.to >= date)).sort(by(p => p.ver, true))[0] || null;
}
const deptRate = (ru, dept) => { const v = (ru.rates || {})[dept]; return v === '' || v == null ? num(ru.def) : num(v); };
const isMeterUnit = u => /^م|متر/.test(u || '');
function parseTiers(s) { return String(s || '').split(/[,،\n]/).map(x => x.split(':').map(num)).filter(x => x.length === 2).sort((a, b) => a[0] - b[0]); }
/** شرائح تصاعدية (كل شريحة بنسبتها على الجزء الواقع فيها) */
function tierAmount(base, tiers) {
  let a = 0;
  tiers.forEach(([from, rate], i) => { const to = i + 1 < tiers.length ? tiers[i + 1][0] : Infinity; if (base > from) a += (Math.min(base, to) - from) * rate / 100; });
  return r2(a);
}

/* ---------- محرك الاحتساب ---------- */
function commCtx() {
  commColls();
  const ret = groupBy(docsOf('sret', d => live(d) && d.srcId), d => d.srcId);
  const pays = {};
  const custInv = {}, itemSold = {}, itemFirst = {};
  for (const d of S.docs) {
    if (d.type === 'rv' && live(d)) for (const a of d.allocations || []) (pays[a.id] = pays[a.id] || []).push({ date: d.date, amount: num(a.amount) });
    if (d.type === 'inv' && live(d)) {
      if (d.partner) (custInv[d.partner] = custInv[d.partner] || []).push(d);
      for (const l of d.lines || []) if (l.itemId) (itemSold[l.itemId] = itemSold[l.itemId] || []).push(d.date);
    }
  }
  for (const k in custInv) custInv[k].sort((a, b) => a.date < b.date ? -1 : a.date > b.date ? 1 : String(a.no) < String(b.no) ? -1 : 1);
  for (const k in itemSold) itemSold[k].sort();
  for (const m of S.moves || []) if (m.qty > 0 && (!itemFirst[m.itemId] || m.date < itemFirst[m.itemId])) itemFirst[m.itemId] = m.date;
  for (const it of S.items) if (it.createdAt && (!itemFirst[it.id] || it.createdAt.slice(0, 10) < itemFirst[it.id])) itemFirst[it.id] = it.createdAt.slice(0, 10);
  return { ret, pays, custInv, itemSold, itemFirst };
}
/** نوع العميل في بيان البيع: جديد / متكرر / مسترجع (null للبيع النقدي بدون عميل) */
function custKind(d, ctx, months = 12) {
  const list = d.partner && ctx.custInv[d.partner]; if (!list) return null;
  const i = list.findIndex(x => x.id === d.id), prev = i > 0 ? list[i - 1] : null;
  if (i < 0) return null;
  if (!prev) return 'new';
  return prev.date >= addMonths(d.date, -(num(months) || 12)) ? 'repeat' : 'recovered';
}
/** آخر بيع للصنف قبل تاريخ (أو أول دخول له للمخزون إن ما انباع) */
function lastSoldBefore(itemId, date, ctx) {
  const a = ctx.itemSold[itemId] || []; let r = '';
  for (const x of a) { if (x < date) r = x; else break; }
  return r || ctx.itemFirst[itemId] || '';
}
/** عرض السعر الأصلي لبيان البيع (بيان البيع ← أمر البيع ← العرض) */
function srcQuote(d) { let x = d; for (let i = 0; i < 4 && x && x.srcId; i++) { x = doc(x.srcId); if (x && x.type === 'quote') return x; } return null; }
const inSeason = (date, from, to) => { const md = date.slice(5); if (!/^\d\d-\d\d$/.test(from || '') || !/^\d\d-\d\d$/.test(to || '')) return false; return from <= to ? md >= from && md <= to : md >= from || md <= to; };
/** سطور بيان البيع مجمّع بالصنف بعد خصم المرتجعات حتى تاريخ (صافي بدون ضريبة بعد توزيع الخصم العام) */
function invRows(d, asOf, ctx) {
  const m = {};
  // نوع البيع لكل سطر في بيان البيع، وسطر المرتجع ياخذ نوع سطره الأصلي
  const kinds = (d.lines || []).map(l => lineKind(l, item(l.itemId), d.date, d.branch));
  const add = (doc0, sign) => {
    const t = docTotals(doc0), k = t.sub ? t.net / t.sub : 0;
    (doc0.lines || []).forEach((l, i) => {
      const it = item(l.itemId) || {};
      const kind = sign > 0 ? kinds[i] : (l.src && kinds[l.src.i] && (d.lines[l.src.i] || {}).itemId === l.itemId ? kinds[l.src.i] : (kinds[(d.lines || []).findIndex(x => x.itemId === l.itemId)] || lineKind(l, it, d.date, d.branch)));
      const key = l.itemId + '|' + kind;
      const o = m[key] || (m[key] = { itemId: l.itemId, kind, dept: it.dept || '', unit: it.unit || '', net: 0, qty: 0, cost: 0 });
      o.net += sign * lineTotal(l) * k; o.qty += sign * num(l.qty); o.cost += sign * (isStock(it) ? num(l.qty) * num(l.cost ?? it.cost) : 0);
    });
  };
  add(d, 1);
  for (const r of ctx.ret[d.id] || []) if (r.date <= asOf) add(r, -1);
  return Object.values(m).map(o => ({ ...o, net: Math.max(0, r2(o.net)), qty: Math.max(0, r3(o.qty)), cost: Math.max(0, r2(o.cost)) }));
}
/** قواعد مستوى بيان البيع: [{ri, rule, t, base, rate, amount}] */
function invRuleAmounts(d, plan, rows, ctx) {
  ctx = ctx || commCtx();
  const t = docTotals(d), net = r2(sum(rows, 'net')), gross0 = sum(d.lines || [], lineGross), discPct = gross0 ? t.totalDiscount / gross0 * 100 : 0;
  const out = [];
  (plan.rules || []).forEach((ru, ri) => {
    const R0 = COMM_RULES[ru.type]; if (!R0 || R0.lvl !== 'inv') return;
    let base = net, rate = num(ru.rate), amt = 0;
    switch (ru.type) {
      case 'pct': amt = net * rate / 100; break;
      case 'dept': amt = sum(rows, r => r.net * deptRate(ru, r.dept) / 100); rate = net ? amt / net * 100 : 0; break;
      case 'matrix': amt = sum(rows, r => r.unit === 'خدمة' ? 0 : cellAmount(((ru.cells || {})[r.dept] || {})[r.kind], r)); rate = net ? amt / net * 100 : 0; break;
      case 'perInv': rate = 0; amt = net > 0.004 && net >= num(ru.min) ? num(ru.amount) : 0; break;
      case 'margin': base = r2(sum(rows, r => r.net - r.cost)); amt = Math.max(0, base) * rate / 100; break;
      case 'qty': base = r3(sum(rows, 'qty')); rate = 0; amt = sum(rows, r => r.unit === 'خدمة' ? 0 : r.qty * (isMeterUnit(r.unit) ? num(ru.perM) : num(ru.perPc))); break;
      case 'lowDisc': amt = discPct <= num(ru.maxDisc) + 1e-9 ? net * rate / 100 : 0; break;
      case 'project': amt = d.projectId ? net * rate / 100 : 0; break;
      case 'wholesale': amt = num(ru.min) > 0 && t.net >= num(ru.min) ? net * rate / 100 : 0; break;
      case 'stale': { const lim = addDays(d.date, -(num(ru.days) || 90)); base = r2(sum(rows.filter(r => { const l = lastSoldBefore(r.itemId, d.date, ctx); return l && l <= lim; }), 'net')); amt = base * rate / 100; break; }
      case 'newItem': { const lim = addDays(d.date, -(num(ru.days) || 60)); base = r2(sum(rows.filter(r => { const f = ctx.itemFirst[r.itemId]; return f && f >= lim; }), 'net')); amt = base * rate / 100; break; }
      case 'newCust': amt = custKind(d, ctx) === 'new' && net > 0.004 ? net * rate / 100 + num(ru.amount) : 0; break;
      case 'repeatCust': amt = custKind(d, ctx, ru.months) === 'repeat' ? net * rate / 100 : 0; break;
      case 'recovered': amt = custKind(d, ctx, ru.months) === 'recovered' && net > 0.004 ? net * rate / 100 + num(ru.amount) : 0; break;
      case 'upsell': { const q = srcQuote(d); base = q ? Math.max(0, r2(net - docTotals(q).net)) : 0; amt = base * rate / 100; break; }
      case 'cross': { const n = new Set(rows.filter(r => r.net > 0.004).map(r => r.dept || '-')).size; amt = n >= Math.max(2, num(ru.minDepts) || 2) ? net * rate / 100 + num(ru.amount) : 0; break; }
      case 'points': { const pts = num(ru.per) > 0 ? Math.floor(net / num(ru.per) + 1e-9) : 0; base = pts; rate = 0; amt = pts * num(ru.val); break; }
      case 'season': amt = inSeason(d.date, ru.from, ru.to) ? net * rate / 100 : 0; break;
    }
    out.push({ ri, rule: ru.type, t: ruleTitle(ru), base: r2(base), rate: r2(rate), amount: r2(amt) });
  });
  if (plan.combine === 'max' && out.length > 1) { const top = out.reduce((a, b) => b.amount > a.amount ? b : a); for (const o of out) if (o !== top) o.amount = 0; }
  return out;
}
/** نسبة المحصّل من بيان البيع حتى تاريخ (بعد المرتجعات) */
function collectedFrac(d, asOf, ctx) {
  const due = r2(docTotals(d).total - sum((ctx.ret[d.id] || []).filter(r => r.date <= asOf), r => docTotals(r).total));
  if (due <= 0.004) return 1;
  return Math.min(1, r2(sum((ctx.pays[d.id] || []).filter(p => p.date <= asOf), 'amount')) / due);
}
/** المستحق التراكمي لكل (بيان بيع، بائع، قاعدة) حتى تاريخ */
function invEntitlements(asOf, ctx, booked) {
  const ent = new Map(), planOf = new Map();
  for (const l of booked) if (l.invId && l.planId) planOf.set(l.invId + '|' + l.emp, l.planId);
  for (const d of S.docs) {
    if (d.type !== 'inv' || d.status === 'draft' || d.date > asOf) continue;
    const cancelled = d.status === 'cancelled' && String(d.cancelledAt || d.date).slice(0, 10) <= asOf;
    let rows = null;
    for (const { emp: e, share } of invSellers(d)) {
      const pid = planOf.get(d.id + '|' + e.id), plan = pid ? S.commPlans.find(p => p.id === pid) : commPlanAt(e, d.date);
      if (!plan) continue;
      rows = rows || invRows(d, asOf, ctx);
      const frac = cancelled ? 0 : plan.earnOn === 'collection' ? collectedFrac(d, asOf, ctx) : 1;
      for (const a of invRuleAmounts(d, plan, rows, ctx)) {
        const key = [d.id, e.id, plan.id, a.ri, a.rule].join('|');
        ent.set(key, { key, emp: e.id, branch: d.branch, invId: d.id, invNo: d.no, date: d.date, rule: a.rule, ruleT: a.t, base: r2(a.base * share), rate: a.rate, amount: r2(a.amount * share * frac), planId: plan.id, share, frac: r2(frac), cancelled, hasRet: !!(ctx.ret[d.id] || []).some(r => r.date <= asOf) });
      }
    }
  }
  return ent;
}
/** صافي مبيعات الموظف بحصته في فترة (بيانات بيع − مرتجعات بتاريخها) */
function empSalesNet(eId, from, to, B) {
  let s = 0;
  for (const d of S.docs) {
    if (!live(d) || (B && d.branch !== B)) continue;
    if (d.type === 'inv' && d.date >= from && d.date <= to) { const sh = invSellers(d).find(x => x.emp.id === eId); if (sh) s += docTotals(d).net * sh.share; }
    if (d.type === 'sret' && d.srcId && d.date >= from && d.date <= to) { const src = doc(d.srcId); const sh = src && invSellers(src).find(x => x.emp.id === eId); if (sh) s -= docTotals(d).net * sh.share; }
  }
  return r2(s);
}
/* ---------- الأهداف (يومي ← سنوي، لبائع / قسم / فرع / الشركة، وبفلتر قسم أو صنف) ---------- */
const TGT_PERIODS = { day: 'يومي', week: 'أسبوعي', month: 'شهري', quarter: 'ربع سنوي', year: 'سنوي' };
const TGT_SCOPE = { emp: 'بائع', dept: 'قسم', branch: 'فرع', all: 'الشركة' };
const TGT_METRIC = { sales: 'صافي المبيعات', profit: 'مجمل الربح', qty: 'الكمية (متر / قطعة)' };
function periodEnd(period, from) {
  if (period === 'day') return from;
  if (period === 'week') return addDays(from, 6);
  const n = { month: 1, quarter: 3, year: 12 }[period] || 1;
  return addDays(addMonths(from.slice(0, 8) + '01', n), -1);
}
const ovDays = (a1, a2, b1, b2) => { const f = a1 > b1 ? a1 : b1, t = a2 < b2 ? a2 : b2; return f > t ? 0 : daysBetween(f, t) + 1; };
/** المحقق للهدف حتى تاريخ: { ach, pct, rem, byEmp }
 *  بيانات بيع الفترة − مرتجعات الفترة بتاريخها (نفس منطق صافي مبيعات البائع)، بحصة كل بائع */
function targetAch(t, asOf, ctx) {
  ctx = ctx || commCtx();
  const to = asOf && asOf < t.to ? asOf : t.to, byEmp = {};
  let ach = 0;
  if (to >= t.from) for (const d of S.docs) {
    if (!live(d) || d.date < t.from || d.date > to || !(d.type === 'inv' || (d.type === 'sret' && d.srcId))) continue;
    if ((t.scope === 'branch' || t.branch) && d.branch !== t.branch) continue;
    const src = d.type === 'inv' ? d : doc(d.srcId); if (!src) continue;
    const sign = d.type === 'inv' ? 1 : -1, sellers = invSellers(src), mine = t.scope === 'emp' ? sellers.filter(x => x.emp.id === t.emp) : sellers;
    if (t.scope === 'emp' && !mine.length) continue;
    const rows = invRows(d, '0000', ctx).filter(r => (t.scope !== 'dept' && !t.dept || r.dept === t.dept) && (!t.itemId || r.itemId === t.itemId));
    const v = sign * (t.metric === 'qty' ? sum(rows, 'qty') : t.metric === 'profit' ? sum(rows, r => r.net - r.cost) : sum(rows, 'net'));
    if (!v) continue;
    if (t.scope === 'emp') { ach += v * mine[0].share; byEmp[t.emp] = (byEmp[t.emp] || 0) + v * mine[0].share; }
    else { ach += v; for (const x of sellers) byEmp[x.emp.id] = (byEmp[x.emp.id] || 0) + v * x.share; }
  }
  ach = t.metric === 'qty' ? r3(ach) : r2(ach);
  for (const k in byEmp) byEmp[k] = r2(byEmp[k]);
  const val = num(t.value);
  return { ach, pct: val ? r2(ach / val * 100) : 0, rem: Math.max(0, r2(val - ach)), byEmp };
}
const tgtState = (t, a) => t.from > today() ? 'لم يبدأ' : a.ach >= num(t.value) && num(t.value) > 0 ? (a.ach > num(t.value) ? 'تجاوز الهدف' : 'محقق') : t.to < today() ? 'لم يتحقق' : 'جاري';
/** هدف المبيعات لفترة من جدول الأهداف (بالتناسب مع الأيام)، وإلا الهدف الشهري في ملف البائع */
function targetSum(list, from, to) {
  if (!list.length) return null;
  const g = groupBy(list, t => t.period), score = k => sum(g[k], t => ovDays(t.from, t.to, from, to));
  const k = Object.keys(g).sort((a, b) => score(b) - score(a) || ['day', 'week', 'month', 'quarter', 'year'].indexOf(b) - ['day', 'week', 'month', 'quarter', 'year'].indexOf(a))[0];
  if (!score(k)) return null;
  return r2(sum(g[k], t => num(t.value) * ovDays(t.from, t.to, from, to) / (daysBetween(t.from, t.to) + 1)));
}
function targetFor(e, from, to) {
  const v = targetSum((S.targets || []).filter(t => t.scope === 'emp' && t.emp === e.id && (t.metric || 'sales') === 'sales' && !t.dept && !t.itemId && t.from <= to && t.to >= from), from, to);
  return v != null ? v : r2(num(e.salesTarget) * (daysBetween(from, to) + 1) / 30);
}
function branchTarget(b, from, to) {
  const v = targetSum((S.targets || []).filter(t => t.scope === 'branch' && t.branch === b && (t.metric || 'sales') === 'sales' && !t.dept && !t.itemId && t.from <= to && t.to >= from), from, to);
  return v != null ? v : r2(sum(S.employees.filter(e => e.branch === b && e.active !== false), e => targetFor(e, from, to)));
}
function branchSalesNet(b, from, to) {
  let s = 0;
  for (const d of S.docs) {
    if (!live(d) || d.branch !== b || d.date < from || d.date > to) continue;
    if (d.type === 'inv') s += docTotals(d).net; else if (d.type === 'sret') s -= docTotals(d).net;
  }
  return r2(s);
}
const empTarget = (e, from, to, ru) => num(ru && ru.target) || targetFor(e, from, to);
/** نهايات الفترات (أسبوع ينتهي السبت / شهر / سنة) الواقعة داخل الدورة */
function periodEndsIn(kind, from, to) {
  const out = [];
  for (let d = from; d <= to; d = addDays(d, 1)) {
    const dt = new Date(d + 'T12:00:00');
    if (kind === 'perfW' && dt.getDay() === 6) out.push([addDays(d, -6), d]);
    if ((kind === 'perfM' || kind === 'streak') && addDays(d, 1).slice(8) === '01') out.push([d.slice(0, 8) + '01', d]);
    if (kind === 'perfY' && d.slice(5) === '12-31') out.push([d.slice(0, 4) + '-01-01', d]);
  }
  return out;
}

/** احتساب دورة: يحذف سطور المسودة ويعيد بناءها (الفرق عن المعتمد فقط) */
function computeCommCycle(c) {
  commColls();
  if (c.status !== 'draft') throw new Error('الدورة معتمدة — ما يعاد احتسابها');
  if (costMode() && ((S.commPlans || []).some(p => p.status !== 'stopped' && (p.rules || []).some(r => r.type === 'margin')) || (S.targets || []).some(t => t.metric === 'profit')))
    throw new Error('توجد خطط عمولة على هامش الربح — يحتسبها المحاسب أو الإدارة لأن التكلفة لا تظهر لدورك');
  S.commLines = S.commLines.filter(l => l.cycleId !== c.id);
  const ctx = commCtx(), booked = S.commLines.filter(l => l.status === 'approved');
  const done = new Map();
  for (const l of booked) if (l.kind === 'inv' || l.kind === 'claw') done.set(l.key, r2((done.get(l.key) || 0) + num(l.amount)));
  const ent = invEntitlements(c.to, ctx, booked), keys = new Set([...ent.keys(), ...done.keys()]);
  const mk = o => ({ id: uid(), cycleId: c.id, status: 'draft', ...o });
  const lines = [];
  for (const k of keys) {
    const e = ent.get(k), prev = done.get(k) || 0, amt = r2((e ? e.amount : 0) - prev);
    if (Math.abs(amt) < 0.01) continue;
    const old = e || booked.find(l => l.key === k);
    const note = e && e.cancelled ? 'إلغاء بيان البيع' : amt < 0 ? (e && e.hasRet ? 'مرتجع' : 'استرداد') : prev ? 'تحصيل إضافي / فرق' : (e && e.frac < 1 ? 'محصّل ' + pct(e.frac * 100) : '');
    lines.push(mk({ kind: amt < 0 ? 'claw' : 'inv', key: k, emp: old.emp, branch: old.branch, invId: old.invId, invNo: old.invNo, date: old.date, rule: old.rule, ruleT: old.ruleT, base: e ? e.base : 0, rate: e ? e.rate : old.rate, amount: amt, planId: old.planId, note }));
  }
  // قواعد مستوى الدورة
  const bookedKeys = new Set(booked.map(l => l.key));
  const salesMemo = {}, sales = (id, f = c.from, t = c.to) => { const k = id + f + t; return k in salesMemo ? salesMemo[k] : (salesMemo[k] = empSalesNet(id, f, t)); };
  const planOfE = new Map(S.employees.map(e => [e.id, commPlanAt(e, c.to) || commPlanAt(e, c.from)]));
  const withRule = type => S.employees.filter(e => { const p = planOfE.get(e.id); return p && (p.rules || []).some(r => r.type === type); });
  const once = (key, o) => { if (!bookedKeys.has(key) && Math.abs(o.amount) >= 0.01) { bookedKeys.add(key); lines.push(mk({ kind: 'cycle', key, ...o, amount: r2(o.amount) })); } };
  for (const e of S.employees) {
    const plan = planOfE.get(e.id); if (!plan) continue;
    const cyc = (plan.rules || []).map((ru, ri) => ({ ru, ri })).filter(x => (COMM_RULES[x.ru.type] || {}).lvl === 'cycle');
    if (!cyc.length) continue;
    const base = Math.max(0, sales(e.id)), invComm = r2(sum(lines.filter(l => l.emp === e.id), 'amount'));
    const L0 = ru => ({ emp: e.id, branch: e.branch, rule: ru.type, ruleT: ruleTitle(ru), planId: plan.id });
    for (const { ru, ri } of cyc) {
      if (['perfW', 'perfM', 'perfY'].includes(ru.type)) {
        for (const [pf, pt] of periodEndsIn(ru.type, c.from, c.to)) {
          const s0 = sales(e.id, pf, pt), tg = targetFor(e, pf, pt), need = num(ru.minAch) || 100;
          if (tg > 0 && s0 / tg * 100 >= need - 1e-9) once([ru.type, e.id, pt].join('|'), { ...L0(ru), date: pt, base: s0, rate: 0, amount: num(ru.amount), note: pf + ' ← ' + pt + ' · الإنجاز ' + pct(s0 / tg * 100) });
        }
        continue;
      }
      if (ru.type === 'streak') {
        const n = Math.max(2, num(ru.months) || 3);
        for (const [, pt] of periodEndsIn('streak', c.from, c.to)) {
          let ok = true;
          for (let i = 0; i < n && ok; i++) { const f = addMonths(pt.slice(0, 8) + '01', -i), t2 = addDays(addMonths(f, 1), -1), tg = targetFor(e, f, t2); ok = tg > 0 && sales(e.id, f, t2) >= tg - 0.004; }
          if (ok) once(['streak', e.id, pt.slice(0, 7)].join('|'), { ...L0(ru), date: pt, base: n, rate: 0, amount: num(ru.amount), note: n + ' أشهر متتالية حتى ' + pt.slice(0, 7) });
        }
        continue;
      }
      let amt = 0, b0 = base, rate = num(ru.rate), note = '';
      const tg = empTarget(e, c.from, c.to, ru);
      if (ru.type === 'tiers') { amt = tierAmount(base, parseTiers(ru.tiers)); rate = base ? r2(amt / base * 100) : 0; }
      if (ru.type === 'afterTarget') { if (tg > 0) { b0 = Math.max(0, r2(base - tg)); amt = b0 * rate / 100; note = 'الهدف ' + fmt(tg); } }
      if (ru.type === 'accel') { if (tg > 0 && base >= tg && num(ru.factor) > 1) { b0 = invComm; rate = r2((num(ru.factor) - 1) * 100); amt = invComm * (num(ru.factor) - 1); note = 'تجاوز الهدف ' + fmt(tg); } }
      if (ru.type === 'collect') {
        let col = 0;
        for (const d of S.docs) if (d.type === 'rv' && live(d) && d.date >= c.from && d.date <= c.to) for (const a of d.allocations || []) { const inv = doc(a.id); const sh = inv && inv.type === 'inv' && invSellers(inv).find(x => x.emp.id === e.id); if (sh) col += num(a.amount) * sh.share; }
        b0 = r2(col / (1 + vatRate())); amt = b0 * rate / 100;
      }
      if (ru.type === 'growth') {
        const len = daysBetween(c.from, c.to) + 1, pv = sales(e.id, addDays(c.from, -len), addDays(c.from, -1));
        if (pv > 0 && (base - pv) / pv * 100 >= num(ru.minPct) - 1e-9 && base > pv) { b0 = r2(base - pv); amt = b0 * rate / 100; note = 'السابقة ' + fmt(pv) + ' · نمو ' + pct((base - pv) / pv * 100); }
      }
      if (ru.type === 'team') {
        const bs = branchSalesNet(e.branch, c.from, c.to), tg = num(ru.target) || branchTarget(e.branch, c.from, c.to);
        if (tg > 0 && bs >= tg) {
          const team = withRule('team').filter(x => x.branch === e.branch), pool = bs * rate / 100;
          const tot = sum(team, x => Math.max(0, sales(x.id)));
          const share = ru.split === 'sales' ? (tot ? base / tot : 0) : 1 / team.length;
          b0 = r2(pool); rate = r2(share * 100); amt = pool * share; note = 'مبيعات الفرع ' + fmt(bs) + ' / هدفه ' + fmt(tg) + ' · ' + team.length + ' بائع';
        }
      }
      if (ru.type === 'best') {
        const rivals = withRule('best').filter(x => ru.scope !== 'branch' || x.branch === e.branch), top = Math.max(...rivals.map(x => sales(x.id)));
        if (base > 0 && base >= top - 0.004 && base >= num(ru.min)) { rate = 0; amt = num(ru.amount); note = 'الأعلى مبيعاً بين ' + rivals.length + (ru.scope === 'branch' ? ' في الفرع' : ''); }
      }
      amt = r2(amt);
      if (Math.abs(amt) >= 0.01) lines.push(mk({ kind: 'cycle', key: c.id + '|' + e.id + '|' + ri + '|' + ru.type, emp: e.id, branch: e.branch, date: c.to, rule: ru.type, ruleT: ruleTitle(ru), base: r2(b0), rate, amount: amt, planId: plan.id, note }));
    }
  }
  // مكافآت الأهداف المنتهية داخل الدورة (مرة وحدة لكل هدف وموظف)
  for (const t of (S.targets || []).filter(t => num(t.bonus) > 0 && t.to >= c.from && t.to <= c.to)) {
    const a = targetAch(t, t.to, ctx); if (!(num(t.value) > 0 && a.ach >= num(t.value))) continue;
    const ids = t.scope === 'emp' ? [t.emp] : Object.keys(a.byEmp).filter(id => a.byEmp[id] > 0);
    const tot = sum(ids, id => a.byEmp[id] || 0);
    for (const id of ids) {
      const e = emp(id); if (!e) continue;
      const share = t.scope === 'emp' ? 1 : t.split === 'equal' ? 1 / ids.length : (tot ? (a.byEmp[id] || 0) / tot : 0);
      once(['tgt', t.id, id].join('|'), { emp: id, branch: e.branch, date: t.to, rule: 'target', ruleT: 'مكافأة هدف: ' + t.name, base: a.ach, rate: r2(share * 100), amount: num(t.bonus) * share, tgtId: t.id, note: TGT_PERIODS[t.period] + ' ' + t.from + ' ← ' + t.to + ' · ' + pct(a.pct) });
    }
  }
  // التسويات المفتوحة حتى نهاية الدورة
  for (const a of S.commAdj.filter(a => a.status === 'open' && a.date <= c.to)) { const e = emp(a.emp); lines.push(mk({ kind: 'adj', key: 'adj|' + a.id, adjId: a.id, emp: a.emp, branch: (e || {}).branch || defaultBranch(), date: a.date, rule: 'adj', ruleT: 'تسوية ' + a.no, base: 0, rate: 0, amount: r2(a.amount), note: a.reason })); }
  S.commLines.push(...lines);
  c.total = r2(sum(lines, 'amount')); c.count = lines.length; c.calcAt = new Date().toISOString(); c.calcBy = (me() || {}).name;
  logAct('احتساب دورة عمولات', c.no + ' — ' + money(c.total), c.id);
  return lines;
}
function newCommCycle(period, from) {
  commColls();
  if (!commCan(COMM_CALC)) throw new Error('الاحتساب لمدير المبيعات والمحاسب والإدارة');
  if (S.commCycles.some(c => c.status === 'draft')) throw new Error('فيه دورة مسودة لم تُعتمد — اعتمدها أو احذفها أول');
  const to = period === 'week' ? addDays(from, 6) : period === 'month' ? addDays(addMonths(from.slice(0, 8) + '01', 1), -1) : period === 'quarter' ? addDays(addMonths(from.slice(0, 8) + '01', 3), -1) : addDays(addMonths(from.slice(0, 8) + '01', 12), -1);
  if (S.commCycles.some(c => !(to < c.from || from > c.to))) throw new Error('الفترة تتداخل مع دورة سابقة');
  if (to > today()) throw new Error('نهاية الدورة (' + to + ') بعد اليوم — احسبها بعد انتهائها');
  const c = { id: uid(), no: nextNo('CMC', 4), period, from, to, status: 'draft', createdBy: (me() || {}).name, createdAt: new Date().toISOString() };
  S.commCycles.push(c); computeCommCycle(c);
  return c;
}
const addMonths = (iso, n) => { const d = new Date(iso + 'T12:00:00'); d.setMonth(d.getMonth() + n); return isoDate(d); };
function nextCycleFrom(period) {
  const last = S.commCycles.slice().sort(by(c => c.to, true))[0];
  if (last) return addDays(last.to, 1);
  const t = today();
  if (period === 'week') { const d = new Date(t + 'T12:00:00'); return addDays(t, -d.getDay() - 7); }   // الأحد السابق للأسبوع الماضي
  if (period === 'month') return addMonths(t.slice(0, 8) + '01', -1);
  if (period === 'quarter') { const m = +t.slice(5, 7), q0 = Math.floor((m - 1) / 3) * 3 + 1; return addMonths(t.slice(0, 5) + String(q0).padStart(2, '0') + '-01', -3); }
  return (+t.slice(0, 4) - 1) + '-01-01';
}
function deleteCommCycle(c) {
  if (c.status !== 'draft') throw new Error('الدورة المعتمدة ما تنحذف');
  S.commLines = S.commLines.filter(l => l.cycleId !== c.id); S.commCycles = S.commCycles.filter(x => x.id !== c.id);
  logAct('حذف مسودة دورة عمولات', c.no, c.id);
}
/** الاعتماد: قيد مدين مصروف العمولات / دائن العمولات المستحقة لكل موظف */
function approveCommCycle(c) {
  if (!commCan(COMM_APPROVE)) throw new Error('اعتماد العمولات للمالك والمدير العام');
  if (c.status !== 'draft') throw new Error('الدورة معتمدة مسبقاً');
  const lines = S.commLines.filter(l => l.cycleId === c.id), date = c.to < today() ? c.to : today();
  c.jeIds = [];
  for (const [b, ls] of Object.entries(groupBy(lines, l => l.branch || ''))) {
    const tot = r2(sum(ls, 'amount')), jl = [];
    if (Math.abs(tot) >= 0.01) jl.push(tot > 0 ? { acc: L('commExp'), dr: tot } : { acc: L('commExp'), cr: -tot });
    for (const [e, xs] of Object.entries(groupBy(ls, l => l.emp))) { const a = r2(sum(xs, 'amount')); if (Math.abs(a) >= 0.01) jl.push(a > 0 ? { acc: L('commPay'), cr: a, party: e } : { acc: L('commPay'), dr: -a, party: e }); }
    const j = postJE({ date, memo: 'عمولات البائعين ' + c.no + ' (' + c.from + ' ← ' + c.to + ')', ref: c.no, refType: 'comm', refId: c.id, branch: b, lines: jl });
    if (j) c.jeIds.push(j.id);
  }
  for (const l of lines) l.status = 'approved';
  for (const a of S.commAdj) if (lines.some(l => l.adjId === a.id)) { a.status = 'booked'; a.cycleId = c.id; }
  c.status = 'approved'; c.approvedBy = (me() || {}).name; c.approvedAt = new Date().toISOString(); c.total = r2(sum(lines, 'amount'));
  logAct('اعتماد دورة عمولات', c.no + ' — ' + money(c.total), c.id);
}

/* ---------- الأرصدة والصرف ---------- */
function commBalance(eId, asOf) {
  const appr = r2(sum((S.commLines || []).filter(l => l.emp === eId && l.status === 'approved' && (!asOf || (cycleOf(l) || {}).to <= asOf)), 'amount'));
  const ps = (S.commPays || []).filter(p => p.emp === eId && p.status !== 'cancelled' && (!asOf || p.date <= asOf));
  const paid = r2(sum(ps.filter(p => p.status === 'paid'), 'amount')), pend = r2(sum(ps.filter(p => p.status === 'pending'), 'amount'));
  return { appr, paid, pend, bal: r2(appr - paid - pend) };
}
const cycleOf = l => (S.commCycles || []).find(c => c.id === l.cycleId);
function payComm({ emp: eId, amount, method, date, branch, note }) {
  commColls();
  if (!commCan(COMM_PAY)) throw new Error('صرف العمولات للمحاسب والإدارة');
  const e = emp(eId); if (!e) throw new Error('اختر الموظف');
  amount = r2(amount); if (amount <= 0) throw new Error('المبلغ غير صحيح');
  const b0 = commBalance(eId).bal; if (amount > b0 + 0.004) throw new Error('المبلغ أكبر من المستحق المعتمد (' + money(b0) + ')');
  if (!COMM_PAYM[method]) throw new Error('اختر طريقة الصرف');
  const p = { id: uid(), no: nextNo('CPY', 4), emp: eId, amount, method, date: date || today(), branch: branch || e.branch || defaultBranch(), status: method === 'salary' ? 'pending' : 'paid', note: note || '', by: (me() || {}).name, at: new Date().toISOString() };
  if (method !== 'salary') {
    const j = postJE({ date: p.date, memo: 'صرف عمولة ' + e.name + ' ' + p.no, ref: p.no, refType: 'commpay', refId: p.id, branch: p.branch, lines: [{ acc: L('commPay'), dr: amount, party: eId }, { acc: method === 'bank' ? L('bank') : branchCash(p.branch), cr: amount }] });
    p.jeId = j && j.id;
  }
  S.commPays.push(p); logAct('صرف عمولة', e.name + ' — ' + money(amount) + ' — ' + COMM_PAYM[method], p.id);
  return p;
}
function cancelCommPay(p) {
  if (!commCan(COMM_PAY)) throw new Error('للمحاسب والإدارة');
  if (p.status === 'cancelled') return;
  if (p.payrunId) throw new Error('مصروفة مع المسيّر — ألغِ المسيّر أولاً');
  if (p.jeId) reverseJE(p.jeId, 'إلغاء صرف عمولة ' + p.no);
  p.status = 'cancelled'; p.cancelledBy = (me() || {}).name; p.cancelledAt = new Date().toISOString();
  logAct('إلغاء صرف عمولة', p.no, p.id);
}
function addCommAdj({ emp: eId, amount, reason, date }) {
  commColls();
  if (!commCan(COMM_CALC)) throw new Error('التسويات لمدير المبيعات والمحاسب والإدارة');
  if (!emp(eId)) throw new Error('اختر الموظف');
  if (!r2(amount)) throw new Error('المبلغ مطلوب (موجب للإضافة وسالب للخصم)');
  if (!String(reason || '').trim()) throw new Error('سبب التسوية مطلوب للتوثيق');
  const a = { id: uid(), no: nextNo('CAJ', 4), emp: eId, amount: r2(amount), reason: String(reason).trim(), date: date || today(), status: 'open', by: (me() || {}).name, at: new Date().toISOString() };
  S.commAdj.push(a); logAct('تسوية عمولة', (emp(eId) || {}).name + ' ' + money(a.amount) + ' — ' + a.reason, a.id);
  return a;
}

/* ---------- إحصاءات البائعين لفترة ---------- */
function sellerStats(from, to, B) {
  const ctx = commCtx(), m = {};
  const row = e => m[e.id] || (m[e.id] = { emp: e.id, name: e.name, branch: e.branch, invs: 0, gross: 0, disc: 0, net: 0, ret: 0, cost: 0, est: 0, depts: {} });
  for (const d of S.docs) {
    if (!live(d) || (B && d.branch !== B)) continue;
    if (d.type === 'inv' && d.date >= from && d.date <= to) {
      const t = docTotals(d), rows = invRows(d, '0000', ctx);
      for (const { emp: e, share } of invSellers(d)) {
        const o = row(e); o.invs += share; o.gross += (t.sub + sum(d.lines, lineDisc)) / (1 + vatRate()) * share; o.disc += t.totalDiscount / (1 + vatRate()) * share; o.net += t.net * share; o.cost += cogsOf(d) * share;
        for (const r of rows) o.depts[r.dept] = (o.depts[r.dept] || 0) + r.net * share;
        const plan = commPlanAt(e, d.date); if (plan) o.est += sum(invRuleAmounts(d, plan, invRows(d, to, ctx), ctx), 'amount') * share;
      }
    }
    if (d.type === 'sret' && d.srcId && d.date >= from && d.date <= to) { const src = doc(d.srcId); if (src) for (const { emp: e, share } of invSellers(src)) row(e).ret += docTotals(d).net * share; }
  }
  return Object.values(m).map(o => {
    const e = emp(o.emp) || {}, after = r2(o.net - o.ret), tg = o.emp && emp(o.emp) ? targetFor(e, from, to) : 0;
    return { ...o, invs: r2(o.invs), gross: r2(o.gross), disc: r2(o.disc), net: r2(o.net), ret: r2(o.ret), after, cost: r2(o.cost), profit: r2(o.net - o.cost), est: r2(o.est), target: tg, ach: tg ? r2(after / tg * 100) : 0, rem: tg ? Math.max(0, r2(tg - after)) : 0, plan: e.commPlan ? planName(e.commPlan) : '—' };
  });
}

/* ---------- الواجهة ---------- */
const COMM_TABS = [['', 'لوحة العمولات'], ['plans', 'خطط العمولات'], ['sellers', 'ملفات البائعين'], ['goals', 'الأهداف'], ['cycles', 'دورات الاحتساب'], ['pay', 'الصرف والتسويات'], ['mine', 'عمولتي']];
route('comm', () => {
  guard('commissions'); commColls();
  const u = me(), seller = !COMM_ALL.concat('branch_manager').includes(u.role);
  const t = seller ? 'mine' : (CUR.q.get('t') || '');
  setTitle(seller ? 'عمولتي' : (COMM_TABS.find(x => x[0] === t) || COMM_TABS[0])[1]);
  const tabs = seller ? '' : `<div class="tabs">${COMM_TABS.map(([k, l]) => `<a class="tab ${k === t ? 'on' : ''}" href="#/comm${k ? '?t=' + k : ''}">${esc(l)}</a>`).join('')}</div>`;
  view().innerHTML = tabs + '<div id="cm-v"></div>';
  const V = $('#cm-v');
  ({ '': commDash, plans: commPlansTab, sellers: commSellersTab, goals: commGoalsTab, cycles: commCyclesTab, pay: commPayTab, mine: commMine }[t] || commDash)(V);
});
function commDash(V) {
  const q = CUR.q, from = q.get('from') || today().slice(0, 8) + '01', to = q.get('to') || today(), B = q.get('b') || '';
  const scope = new Set(commScope().map(e => e.id));
  const st = sellerStats(from, to, B).filter(r => scope.has(r.emp)).sort(by(r => r.after, true));
  const inP0 = c => c.to >= from && c.to <= to;
  const lines = S.commLines.filter(l => scope.has(l.emp) && (!B || l.branch === B)), cyc = id => S.commCycles.find(c => c.id === id) || {};
  const appr = lines.filter(l => l.status === 'approved' && inP0(cyc(l.cycleId)));
  const draft = lines.filter(l => l.status === 'draft'), drafts = S.commCycles.filter(c => c.status === 'draft');
  const bal = r2(sum([...scope], id => commBalance(id).bal));
  const tSales = r2(sum(st, 'after')), tTarget = r2(sum(st, 'target')), best = st[0], worst = st.length > 1 ? st[st.length - 1] : null;
  const showCost = canCost();
  const ks = [
    { t: 'صافي مبيعات البائعين', v: money(tSales), s: st.length + ' بائع' },
    { t: 'العمولات التقديرية للفترة', v: money(sum(st, 'est')), s: 'حسب الخطط على بيانات بيع الفترة' },
    { t: 'العمولات المعتمدة', v: money(sum(appr.filter(l => l.kind !== 'cycle'), 'amount')) },
    { t: 'المكافآت والحوافز المعتمدة', v: money(sum(appr.filter(l => l.kind === 'cycle'), 'amount')) },
    { t: 'عمولات تنتظر الاعتماد', v: money(sum(draft, 'amount')), s: drafts.length + ' دورة', cls: drafts.length ? 'warn' : '' },
    { t: 'معتمدة وغير مصروفة', v: money(bal), cls: bal > 0 ? 'warn' : '' },
    { t: 'نسبة تحقيق الأهداف', v: tTarget ? pct(tSales / tTarget * 100) : '—', s: tTarget ? 'الهدف ' + fmt(tTarget) : 'حدد أهداف البائعين' },
    { t: 'أفضل بائع', v: best ? best.name : '—', s: best ? money(best.after) : '' },
    { t: 'أقل بائع أداءً', v: worst ? worst.name : '—', s: worst ? money(worst.after) : '' }
  ];
  const alerts = [];
  for (const c of drafts) alerts.push(`<li>⏳ دورة ${esc(c.no)} (${esc(c.from)} ← ${esc(c.to)}) تنتظر الاعتماد بمبلغ ${esc(money(c.total))}</li>`);
  for (const r of st) if (r.target && r.ach >= 100) alerts.push(`<li>🎯 ${esc(r.name)} ${r.ach > 100 ? 'تجاوز' : 'حقق'} الهدف (${esc(pct(r.ach))})</li>`);
  for (const r of st) if (!r.plan || r.plan === '—') alerts.push(`<li>⚠️ ${esc(r.name)} له مبيعات بدون خطة عمولة</li>`);
  for (const x of goalAlerts()) alerts.push(`<li>${esc(x)}</li>`);
  const cols = [C('rk', '#', 'num'), C('name', 'البائع'), C('b', 'الفرع', '', r => branchName(r.branch)), C('invs', 'بيانات البيع', 'num'), C('net', 'صافي المبيعات', 'money'), C('ret', 'المرتجعات', 'money'), C('after', 'الصافي بعد المرتجع', 'money'), C('target', 'الهدف', 'money'), C('ach', 'الإنجاز', 'pct'), C('rem', 'المتبقي', 'money'), ...(showCost ? [C('profit', 'الربح', 'money')] : []), C('est', 'العمولة التقديرية', 'money'), C('bal', 'المستحق غير المصروف', 'money', r => commBalance(r.emp).bal)];
  st.forEach((r, i) => r.rk = i + 1);
  const deps = {}; for (const r of st) for (const [d, v] of Object.entries(r.depts)) deps[d] = r2((deps[d] || 0) + v);
  const dRows = Object.entries(deps).map(([d, v]) => ({ d: d || 'بدون قسم', v })).sort(by(x => x.v, true));
  V.innerHTML = `<form class="toolbar" id="cd-f">${fld('من', `<input type="date" name="from" value="${from}">`)}${fld('إلى', `<input type="date" name="to" value="${to}">`)}${fld('الفرع', `<select name="b">${branchOptions(B, true)}</select>`)}<button class="btn primary">عرض</button><button type="button" class="btn" id="cd-out">طباعة / تصدير</button></form>
    ${kpis(ks)}${alerts.length ? `<div class="card"><h3>التنبيهات</h3><ul class="alerts">${alerts.join('')}</ul></div>` : ''}
    <div class="card"><h3>ترتيب البائعين</h3>${table(cols, st, { total: { net: sum(st, 'net'), ret: sum(st, 'ret'), after: tSales, target: tTarget, est: sum(st, 'est'), profit: sum(st, 'profit') } })}</div>
    <div class="card"><h3>المبيعات حسب الأقسام</h3>${table([C('d', 'القسم'), C('v', 'صافي المبيعات', 'money')], dRows)}</div>`;
  $('#cd-f').onsubmit = e => { e.preventDefault(); const p = new URLSearchParams(readForm($('#cd-f'))); go('#/comm?' + p); };
  $('#cd-out').onclick = () => showOutput('لوحة العمولات', paper('لوحة العمولات والحوافز', kpis(ks) + table(cols, st), { sub: from + ' ← ' + to }));
}
function commPlansTab(V) {
  const rows = S.commPlans.slice().sort(by(p => p.no, true));
  V.innerHTML = `<div class="toolbar">${commCan(COMM_MANAGE) ? '<button class="btn primary" id="pl-new">+ خطة عمولة جديدة</button>' : ''}<span class="muted small">الخطة المعتمدة ما تتعدّل: التعديل يطلع نسخة جديدة تبدأ من تاريخها، وبيانات البيع القديمة تبقى على نسختها.</span></div>
    <div class="card">${table([C('no', 'الرقم'), C('name', 'الخطة'), C('ver', 'النسخة', 'num'), C('s', 'الحالة', 'html', p => badge(PLAN_ST[p.status] || p.status, p.status === 'active' ? 'ok' : p.status === 'draft' ? 'warn' : 'muted')), C('from', 'من'), C('to', 'إلى'), C('e', 'الاستحقاق', '', p => p.earnOn === 'collection' ? 'عند التحصيل' : 'عند البيع'), C('r', 'القواعد', '', p => (p.rules || []).map(ruleTitle).join('، ')), C('n', 'البائعون', 'num', p => S.employees.filter(e => e.commPlan === p.key).length), C('createdBy', 'أنشأها'), C('approvedBy', 'اعتمدها')], rows, { onRow: 1, empty: 'لا توجد خطط — أنشئ أول خطة' })}</div>`;
  if ($('#pl-new')) $('#pl-new').onclick = () => planModal();
  bindRows(V, rows, p => planModal(p));
}
function defaultPlan() {
  return { id: uid(), key: uid(), ver: 1, name: 'خطة عمولة المبيعات', status: 'draft', from: today(), earnOn: 'sale', combine: 'sum', rules: [{ type: 'matrix', cells: {} }] };
}
async function planModal(p0, base) {
  const isNew = !p0, p = p0 ? JSON.parse(JSON.stringify(p0)) : (base || defaultPlan());
  const editable = p.status === 'draft' && commCan(COMM_MANAGE);
  const has = t => (p.rules || []).find(r => r.type === t);
  const dis = editable ? '' : 'disabled';
  const ruleBox = ([k, R0]) => {
    const r = has(k) || {}, on = !!has(k);
    let inner = '';
    if (k === 'matrix') {
      const cells = r.cells || {}, KK = Object.entries(SALE_KINDS);
      inner = `<div class="tbl-wrap"><table class="tbl mx"><thead><tr><th>القسم</th>${KK.map(([, l]) => `<th>${esc(l)}</th>`).join('')}</tr></thead><tbody>${DEPTS.map((d, i) => `<tr><td>${esc(d)}</td>${KK.map(([kk]) => { const c = (cells[d] || {})[kk] || {}; return `<td class="mx-c"><input type="number" step="0.01" name="mx_${i}_${kk}" value="${esc(c.v ?? '')}" placeholder="0" ${dis}><select name="mm_${i}_${kk}" ${dis}>${Object.entries(CELL_MODE).map(([mk, ml]) => opt(mk, ml, c.m || (kk === 'piece' ? 'unit' : 'unit'))).join('')}</select></td>`; }).join('')}</tr>`).join('')}</tbody></table></div>
        <p class="muted small">لكل خانة: القيمة + نوعها: نسبة % من صافي السطر بدون ضريبة، أو ريال لكل متر طولي (للقص والبواقي) أو لكل قطعة. الخانة الفاضية = بدون عمولة. التالف ممنوع بيعه فما له عمود.</p>`;
    } else if (k === 'dept') inner = `<div class="form-grid">${fld('النسبة الافتراضية %', `<input type="number" step="0.01" name="r_dept_def" value="${esc(r.def ?? 1)}" ${dis}>`)}${DEPTS.map((d, i) => fld(d + ' %', `<input type="number" step="0.01" name="r_dept_${i}" value="${esc((r.rates || {})[d] ?? '')}" placeholder="الافتراضي" ${dis}>`)).join('')}</div>`;
    else inner = `<div class="form-grid">${R0.p.map(([pk, pl, ty, ch]) => fld(pl, ty === 'sel' ? `<select name="r_${k}_${pk}" ${dis}>${ch.map(([v, l]) => opt(v, l, r[pk] || ch[0][0])).join('')}</select>` : `<input ${ty === 'text' ? 'dir="ltr"' : 'type="number" step="0.01"'} name="r_${k}_${pk}" value="${esc(r[pk] ?? '')}" ${dis}>`)).join('')}</div>`;
    return `<details class="rule" ${on ? 'open' : ''}><summary><label><input type="checkbox" name="r_${k}_on" ${on ? 'checked' : ''} ${dis}> ${esc(R0.t)}</label> <small class="muted">${R0.lvl === 'cycle' ? 'على مستوى الدورة' : 'لكل بيان بيع'}</small></summary>${inner}</details>`;
  };
  const acts = [];
  if (editable) acts.push({ label: 'حفظ', cls: 'primary', onClick: ov => savePlan(ov, p, isNew) });
  if (p.status === 'draft' && !isNew && commCan(COMM_APPROVE)) acts.push({ label: 'اعتماد الخطة', cls: 'primary', onClick: ov => { savePlan(ov, p, false); approvePlan(S.commPlans.find(x => x.id === p.id)); commit(); return true; } });
  if (p.status === 'active' && commCan(COMM_MANAGE)) acts.push({ label: 'نسخة جديدة (تعديل)', onClick: () => 'ver' });
  if (p.status === 'active' && commCan(COMM_APPROVE)) acts.push({ label: 'إيقاف الخطة', cls: 'danger', onClick: () => 'stop' });
  if (p.status === 'draft' && !isNew && commCan(COMM_MANAGE)) acts.push({ label: 'حذف المسودة', cls: 'danger', onClick: () => 'del' });
  acts.push({ label: 'إغلاق', value: null });
  const r = await modal(isNew ? 'خطة عمولة جديدة' : p.name + ' — ' + p.no, `<div class="form-grid">${fld('اسم الخطة', `<input name="name" value="${esc(p.name)}" ${dis}>`)}${fld('تبدأ من', `<input type="date" name="from" value="${esc(p.from)}" ${dis}>`)}
      ${fld('الاستحقاق', `<select name="earnOn" ${dis}>${opt('sale', 'عند البيع (تاريخ بيان البيع)', p.earnOn)}${opt('collection', 'عند التحصيل (بنسبة المدفوع)', p.earnOn)}</select>`)}${fld('الجمع بين القواعد', `<select name="combine" ${dis}>${opt('sum', 'تُجمع كل القواعد', p.combine)}${opt('max', 'الأعلى فقط (بدون ازدواج)', p.combine)}</select>`)}
      ${fld('ملاحظات', `<input name="note" value="${esc(p.note || '')}" ${dis}>`, 'wide')}</div>
      <p class="muted small">الأساس دائماً صافي المبيعات بعد الخصم وبدون ضريبة القيمة المضافة. المرتجع والإلغاء يُخصمان تلقائياً في الدورة التالية.</p>
      <h4>قواعد لكل بيان بيع</h4>${Object.entries(COMM_RULES).filter(([, R0]) => R0.lvl === 'inv').map(ruleBox).join('')}
      <h4>حوافز ومكافآت على مستوى الدورة</h4>${Object.entries(COMM_RULES).filter(([, R0]) => R0.lvl === 'cycle').map(ruleBox).join('')}
      <p class="muted small">تعريفات العملاء: الجديد = أول بيان بيع له، المتكرر = اشترى خلال المدة المحددة قبلها، المنقطع = آخر شراء قبل أكثر من المدة. البيع المتقاطع = أصناف من قسمين أو أكثر في نفس بيان البيع. رفع القيمة = بيان البيع أعلى من عرض السعر اللي طلعت منه. مكافآت الأداء تُصرف مرة وحدة لكل فترة.</p>
      ${p.no ? `<p class="small muted">أنشأها ${esc(p.createdBy || '—')} ${esc((p.createdAt || '').slice(0, 10))}${p.approvedBy ? ' · اعتمدها ' + esc(p.approvedBy) + ' ' + esc((p.approvedAt || '').slice(0, 10)) : ''}${p.stoppedBy ? ' · أوقفها ' + esc(p.stoppedBy) : ''}</p>` : ''}`, { wide: true, actions: acts });
  if (r === 'ver') { const n = JSON.parse(JSON.stringify(p0)); Object.assign(n, { id: uid(), no: '', ver: Math.max(...planByKey(p0.key).map(x => x.ver)) + 1, status: 'draft', from: today() > p0.from ? today() : addDays(p0.from, 1), approvedBy: '', approvedAt: '', to: '', prevId: p0.id }); delete n.createdBy; return planModal(null, n); }
  if (r === 'stop') { const d = await promptBox('إيقاف الخطة', 'آخر يوم تطبيق', today(), 'date'); if (!d) return; p0.status = 'stopped'; p0.to = d; p0.stoppedBy = me().name; p0.stoppedAt = new Date().toISOString(); logAct('إيقاف خطة عمولة', p0.name, p0.id); commit(); }
  if (r === 'del') { if (await confirmBox('حذف مسودة الخطة؟')) { S.commPlans = S.commPlans.filter(x => x.id !== p0.id); logAct('حذف مسودة خطة عمولة', p0.name); commit(); } }
  ROUTES.comm();
}
function savePlan(ov, p, isNew) {
  const f = readForm(ov);
  if (!f.name.trim()) throw new Error('اسم الخطة مطلوب');
  if (!f.from) throw new Error('تاريخ البداية مطلوب');
  const rules = [];
  for (const [k, R0] of Object.entries(COMM_RULES)) {
    if (!f['r_' + k + '_on']) continue;
    if (k === 'matrix') { const cells = {}; DEPTS.forEach((d, i) => { for (const kk of Object.keys(SALE_KINDS)) { const v = f['mx_' + i + '_' + kk]; if (v !== '' && v != null) { if (num(v) < 0) throw new Error('قيمة سالبة في جدول العمولة: ' + d); (cells[d] = cells[d] || {})[kk] = { v: num(v), m: f['mm_' + i + '_' + kk] === 'pct' ? 'pct' : 'unit' }; } } }); rules.push({ type: 'matrix', cells }); continue; }
    if (k === 'dept') { const rates = {}; DEPTS.forEach((d, i) => { const v = f['r_dept_' + i]; if (v !== '' && v != null) rates[d] = num(v); }); rules.push({ type: 'dept', def: num(f.r_dept_def), rates }); continue; }
    const o = { type: k }; for (const [pk, , ty] of R0.p) o[pk] = ty === 'text' || ty === 'sel' ? String(f['r_' + k + '_' + pk] || '').trim() : num(f['r_' + k + '_' + pk]);
    if (k === 'tiers' && !parseTiers(o.tiers).length) throw new Error('اكتب الشرائح بالشكل 0:0.5, 50000:1');
    if (k === 'season' && !(/^\d\d-\d\d$/.test(o.from) && /^\d\d-\d\d$/.test(o.to))) throw new Error('الموسم: اكتب البداية والنهاية بالشكل 11-20');
    if (k === 'points' && !(o.per > 0 && o.val > 0)) throw new Error('النقاط: حدد الريالات لكل نقطة وقيمة النقطة');
    rules.push(o);
  }
  if (!rules.length) throw new Error('فعّل قاعدة واحدة على الأقل');
  Object.assign(p, { name: f.name.trim(), from: f.from, earnOn: f.earnOn, combine: f.combine, note: f.note || '', rules });
  const i = S.commPlans.findIndex(x => x.id === p.id);
  if (i >= 0) S.commPlans[i] = p; else { p.no = nextNo('CMP', 4); p.createdBy = me().name; p.createdAt = new Date().toISOString(); S.commPlans.push(p); }
  logAct(i >= 0 ? 'تعديل مسودة خطة عمولة' : 'إنشاء خطة عمولة', p.name + ' ن' + p.ver, p.id); commit();
  return true;
}
function approvePlan(p) {
  if (!commCan(COMM_APPROVE)) throw new Error('اعتماد الخطط للمالك والمدير العام');
  if (p.status !== 'draft') throw new Error('الخطة ليست مسودة');
  const prev = planByKey(p.key).filter(x => x.id !== p.id && x.approvedAt && x.status === 'active');
  for (const x of prev) { if (p.from <= x.from) throw new Error('النسخة الجديدة لازم تبدأ بعد ' + x.from); x.to = addDays(p.from, -1); x.status = 'superseded'; x.supersededBy = p.id; }
  p.status = 'active'; p.approvedBy = me().name; p.approvedAt = new Date().toISOString();
  logAct('اعتماد خطة عمولة', p.name + ' ن' + p.ver, p.id);
}
function commSellersTab(V) {
  const es = commScope().filter(e => e.active !== false || S.commLines.some(l => l.emp === e.id));
  const m0 = today().slice(0, 8) + '01', st = Object.fromEntries(sellerStats(m0, today()).map(r => [r.emp, r]));
  const showSal = ['owner', 'gm', 'accountant', 'hr'].includes(me().role);
  const cols = [C('no', 'الرقم الوظيفي'), C('name', 'البائع'), C('b', 'الفرع', '', e => branchName(e.branch)), C('section', 'القسم'), C('hireDate', 'التعيين'), ...(showSal ? [C('salary', 'الأساسي', 'money')] : []), C('s', 'الحالة', '', e => e.active === false ? 'منتهي' : 'على رأس العمل'),
    C('salesTarget', 'الهدف الشهري', 'money'), C('p', 'خطة العمولة', '', e => e.commPlan ? planName(e.commPlan) : '—'), C('pf', 'تطبيق الخطة', '', e => e.commPlan ? (e.commFrom || '…') + ' ← ' + (e.commTo || '…') : ''), C('u', 'حساب الدخول', '', e => (userOfEmp(e.id) || {}).name || '—'),
    C('m', 'مبيعات الشهر', 'money', e => (st[e.id] || {}).after || 0), C('a', 'الإنجاز', 'pct', e => (st[e.id] || {}).ach || 0), C('bal', 'المستحق', 'money', e => commBalance(e.id).bal)];
  V.innerHTML = `<p class="muted small">ملف البائع = بيانات الموظف + الهدف + خطة العمولة + حساب الدخول المرتبط (البائع في بيان البيع هو المستخدم، وعمولته تروح لموظفه المرتبط).</p><div class="card">${table(cols, es, { onRow: 1, empty: 'أضف الموظفين من الموارد البشرية أولاً' })}</div>`;
  bindRows(V, es, e => sellerModal(e));
}
async function sellerModal(e) {
  const canEdit = commCan(COMM_MANAGE) || me().role === 'hr', admin = commCan(['owner', 'gm']);
  const plans = [...new Set(S.commPlans.filter(p => p.approvedAt && p.status !== 'stopped').map(p => p.key))];
  const lu = userOfEmp(e.id);
  const hist = commHistory(e), led = commLedger(e.id);
  const body = `<div class="form-grid">${fld('القسم', `<select name="section" ${canEdit ? '' : 'disabled'}>${opt('', '—', e.section)}${DEPTS.map(d => opt(d, d, e.section)).join('')}</select>`)}${fld('هدف المبيعات الشهري (صافي بدون ضريبة)', `<input type="number" step="0.01" name="salesTarget" value="${esc(e.salesTarget || '')}" ${canEdit ? '' : 'disabled'}>`)}
      ${fld('خطة العمولة', `<select name="commPlan" ${canEdit ? '' : 'disabled'}>${opt('', '— بدون —', e.commPlan)}${plans.map(k => opt(k, planName(k), e.commPlan)).join('')}</select>`)}${fld('تطبيق الخطة من', `<input type="date" name="commFrom" value="${esc(e.commFrom || '')}" ${canEdit ? '' : 'disabled'}>`)}${fld('إلى (فاضي = مستمر)', `<input type="date" name="commTo" value="${esc(e.commTo || '')}" ${canEdit ? '' : 'disabled'}>`)}
      ${fld('حساب الدخول المرتبط', `<select name="user" ${admin ? '' : 'disabled'}>${opt('', '— بدون —', lu && lu.id)}${S.users.filter(u => u.active !== false && (!u.empId || u.empId === e.id)).map(u => opt(u.id, u.name + ' — ' + ROLES[u.role], lu && lu.id)).join('')}</select>`)}</div>
    <h4>سجل الأداء (آخر 12 شهر)</h4>${table([C('m', 'الشهر'), C('after', 'صافي المبيعات', 'money'), C('target', 'الهدف', 'money'), C('ach', 'الإنجاز', 'pct'), C('comm', 'العمولات المعتمدة', 'money')], hist)}
    <h4>سجل العمولات والمكافآت والصرف</h4>${table([C('date', 'التاريخ'), C('t', 'البيان'), C('ref', 'المرجع'), C('cr', 'له', 'money'), C('dr', 'صرف', 'money'), C('bal', 'الرصيد', 'money')], led, { empty: 'لا توجد حركات معتمدة' })}`;
  const r = await modal(e.name + ' — ' + (e.no || ''), body, { wide: true, actions: [...(canEdit || admin ? [{ label: 'حفظ', cls: 'primary', onClick: ov => { const f = readForm(ov); if (canEdit) { e.section = f.section; e.salesTarget = num(f.salesTarget); e.commPlan = f.commPlan; e.commFrom = f.commFrom; e.commTo = f.commTo; if (e.commPlan && !e.commFrom) e.commFrom = today(); } if (admin) { for (const u of S.users) if (u.empId === e.id && u.id !== f.user) u.empId = ''; const nu = S.users.find(u => u.id === f.user); if (nu) nu.empId = e.id; } logAct('تعديل ملف بائع', e.name + ' — ' + planName(e.commPlan)); commit(); return true; } }] : []), { label: 'طباعة الكشف', value: 'print' }, { label: 'إغلاق', value: null }] });
  if (r === 'print') return printCommStmt(e);
  if (r) ROUTES.comm();
}
function commHistory(e) {
  const out = [];
  for (let i = 11; i >= 0; i--) {
    const m = monthOf(addMonths(today().slice(0, 8) + '01', -i)), from = m + '-01', to = addDays(addMonths(from, 1), -1), after = empSalesNet(e.id, from, to), tg = targetFor(e, from, to);
    out.push({ m: monthName(m), after, target: tg, ach: tg ? r2(after / tg * 100) : 0, comm: r2(sum(S.commLines.filter(l => l.emp === e.id && l.status === 'approved' && monthOf((cycleOf(l) || {}).to) === m), 'amount')) });
  }
  return out.filter(x => x.after || x.comm || x === out[out.length - 1]);
}
/** كشف حساب العمولات للموظف (معتمد + صرف) */
function commLedger(eId) {
  const mv = [];
  for (const c of S.commCycles.filter(c => c.status === 'approved')) { const a = r2(sum(S.commLines.filter(l => l.cycleId === c.id && l.emp === eId), 'amount')); if (Math.abs(a) >= 0.01) mv.push({ date: c.to, t: 'عمولات دورة ' + COMM_PERIODS[c.period] + ' ' + c.from + ' ← ' + c.to, ref: c.no, cr: a, dr: 0 }); }
  for (const p of S.commPays.filter(p => p.emp === eId && p.status !== 'cancelled')) mv.push({ date: p.date, t: 'صرف — ' + COMM_PAYM[p.method] + (p.status === 'pending' ? ' (بانتظار المسيّر)' : ''), ref: p.no, cr: 0, dr: p.amount });
  mv.sort(by(x => x.date)); let b = 0; for (const x of mv) { b = r2(b + x.cr - x.dr); x.bal = b; }
  return mv;
}
function printCommStmt(e) {
  const led = commLedger(e.id), b = commBalance(e.id);
  const body = metaGrid([['الموظف', e.name], ['الرقم الوظيفي', e.no || '—'], ['الفرع', branchName(e.branch)], ['خطة العمولة', e.commPlan ? planName(e.commPlan) : '—'], ['المعتمد', money(b.appr)], ['المصروف', money(b.paid)], ['بانتظار المسيّر', money(b.pend)], ['الرصيد المستحق', money(b.bal)]])
    + table([C('date', 'التاريخ'), C('t', 'البيان'), C('ref', 'المرجع'), C('cr', 'له', 'money'), C('dr', 'صرف', 'money'), C('bal', 'الرصيد', 'money')], led);
  showOutput('كشف مستحقات ' + e.name, paper('كشف مستحقات العمولات', body, { sub: e.name, sigs: [{ role: 'مدير المبيعات' }, { role: 'الحسابات' }, { role: 'توقيع الموظف' }] }), { fileName: 'كشف عمولات ' + e.name });
}
/* ---------- تبويب الأهداف ---------- */
/** الأهداف الظاهرة: البائع أهدافه + أهداف فرعه/الشركة، ومدير الفرع فروعه */
function visibleTargets() {
  commColls();
  const u = me(), ids = new Set(commScope().map(e => e.id)), e0 = myEmp(), bs = myBranches().map(b => b.id);
  if (['owner', 'gm', 'accountant', 'hr'].includes(u.role) || (u.role === 'sales_manager' && !(u.branches || []).length)) return S.targets;
  return S.targets.filter(t => t.scope === 'emp' ? ids.has(t.emp) : t.scope === 'branch' ? bs.includes(t.branch) || (e0 && e0.branch === t.branch) : true);
}
const pbar = p => `<span class="pbar ${p >= 100 ? 'ok' : p >= 70 ? 'mid' : 'low'}"><i style="width:${Math.min(100, Math.max(0, p))}%"></i></span> ${esc(pct(p))}`;
const tgtWho = t => t.scope === 'emp' ? (emp(t.emp) || {}).name || '—' : t.scope === 'branch' ? branchName(t.branch) : t.scope === 'dept' ? t.dept : 'الشركة';
const fmtTgt = (t, v) => t.metric === 'qty' ? fmtQ(v) : money(v);
function goalRows(list) {
  const ctx = commCtx();
  return list.map(t => { const a = targetAch(t, today(), ctx); return { ...t, a, who: tgtWho(t), filt: [t.dept && t.scope !== 'dept' ? t.dept : '', t.itemId ? (item(t.itemId) || {}).name : '', t.branch && t.scope !== 'branch' ? branchName(t.branch) : ''].filter(Boolean).join(' · '), st: tgtState(t, a) }; });
}
function goalsTable(list, o = {}) {
  const rows = goalRows(list).sort(by(r => r.from, true));
  return table([C('name', 'الهدف'), C('p', 'الفترة', '', r => TGT_PERIODS[r.period]), C('from', 'من'), C('to', 'إلى'), C('sc', 'على', '', r => TGT_SCOPE[r.scope] + ': ' + r.who), C('filt', 'فلتر'), C('m', 'المقياس', '', r => TGT_METRIC[r.metric || 'sales']), C('v', 'المستهدف', '', r => fmtTgt(r, num(r.value))), C('ac', 'المتحقق', '', r => fmtTgt(r, r.a.ach)), C('rm', 'المتبقي', '', r => fmtTgt(r, r.a.rem)), C('pp', 'الإنجاز', 'html', r => pbar(r.a.pct)), C('bonus', 'المكافأة', 'money'), C('st', 'الحالة', 'html', r => badge(r.st, /محقق|تجاوز/.test(r.st) ? 'ok' : r.st === 'لم يتحقق' ? 'bad' : r.st === 'جاري' ? 'info' : 'muted'))], rows, { onRow: o.onRow, empty: 'لا توجد أهداف' });
}
/** تنبيهات الأهداف (نص خام — يُهرّب عند العرض): تحقق / تجاوز، أو ينتهي خلال 3 أيام وإنجازه أقل من 80% */
function goalAlerts() {
  const out = [], t0 = today();
  for (const r of goalRows(visibleTargets().filter(t => t.from <= t0 && t.to >= addDays(t0, -7)))) {
    if (/محقق|تجاوز/.test(r.st)) out.push('🎯 ' + r.who + ' ' + (r.st === 'تجاوز الهدف' ? 'تجاوز' : 'حقق') + ' هدف «' + r.name + '» (' + pct(r.a.pct) + ')');
    else if (r.to >= t0 && r.to <= addDays(t0, 3) && r.a.pct < 80) out.push('⏰ هدف «' + r.name + '» لـ' + r.who + ' ينتهي ' + r.to + ' والإنجاز ' + pct(r.a.pct));
  }
  return out;
}
function commGoalsTab(V) {
  const list = visibleTargets(), can = commCan(COMM_CALC);
  const rows = list.slice().sort(by(t => t.from, true));
  V.innerHTML = `<div class="toolbar">${can ? '<button class="btn primary" id="tg-new">+ هدف جديد</button><button class="btn" id="tg-gen">أهداف هذا الشهر للبائعين</button>' : ''}<span class="muted small">الهدف يُقاس بصافي المبيعات بدون ضريبة (أو الربح أو الكمية): بيانات بيع الفترة ناقص مرتجعات الفترة بتاريخها. لو ما فيه هدف من هنا يُستخدم الهدف الشهري في ملف البائع.</span></div>
    <div class="card">${goalsTable(rows, { onRow: 1 })}</div>`;
  const sorted = goalRows(rows).sort(by(r => r.from, true));
  bindRows(V, sorted, r => goalModal(S.targets.find(t => t.id === r.id)));
  if ($('#tg-new')) $('#tg-new').onclick = () => goalModal();
  if ($('#tg-gen')) $('#tg-gen').onclick = () => { const n = genMonthGoals(); commit(); toast(n ? 'أُضيف ' + n + ' هدف شهري' : 'كل البائعين لهم أهداف هذا الشهر (أو ما لهم هدف شهري في ملفاتهم)'); ROUTES.comm(); };
}
/** توليد أهداف الشهر الحالي من الهدف الشهري في ملفات البائعين */
function genMonthGoals(month) {
  if (!commCan(COMM_CALC)) throw new Error('الأهداف لمدير المبيعات والمحاسب والإدارة');
  commColls();
  const from = (month || today().slice(0, 7)) + '-01', to = periodEnd('month', from);
  let n = 0;
  for (const e of commScope().filter(e => e.active !== false && num(e.salesTarget) > 0)) {
    if (S.targets.some(t => t.scope === 'emp' && t.emp === e.id && t.period === 'month' && t.from === from && !t.dept && !t.itemId)) continue;
    S.targets.push({ id: uid(), no: nextNo('TGT', 4), name: 'هدف ' + monthName(from.slice(0, 7)) + ' — ' + e.name, period: 'month', from, to, scope: 'emp', emp: e.id, branch: '', dept: '', itemId: '', metric: 'sales', value: num(e.salesTarget), bonus: 0, split: 'sales', createdBy: (me() || {}).name, createdAt: new Date().toISOString() });
    n++;
  }
  if (n) logAct('توليد أهداف شهرية', n + ' هدف — ' + from.slice(0, 7));
  return n;
}
const tgtLocked = t => (S.commLines || []).some(l => l.tgtId === t.id && l.status === 'approved');
function saveGoal(f, t) {
  if (!commCan(COMM_CALC)) throw new Error('الأهداف لمدير المبيعات والمحاسب والإدارة');
  if (!String(f.name || '').trim()) throw new Error('اسم الهدف مطلوب');
  if (!f.from) throw new Error('تاريخ البداية مطلوب');
  if (!TGT_PERIODS[f.period]) throw new Error('اختر الفترة');
  if (!(num(f.value) > 0)) throw new Error('القيمة المستهدفة مطلوبة');
  if (f.scope === 'emp' && !emp(f.emp)) throw new Error('اختر البائع');
  if (f.scope === 'branch' && !f.branch) throw new Error('اختر الفرع');
  if (f.scope === 'dept' && !f.dept) throw new Error('اختر القسم');
  if (num(f.bonus) < 0) throw new Error('المكافأة لا تكون سالبة');
  const it = f.item ? S.items.find(i => String(i.code) === String(f.item).trim() || i.name === String(f.item).trim()) : null;
  if (f.item && !it) throw new Error('الصنف غير موجود — اكتب رقمه');
  const o = { name: String(f.name).trim(), period: f.period, from: f.from, to: periodEnd(f.period, f.from), scope: f.scope, emp: f.scope === 'emp' ? f.emp : '', branch: f.scope === 'emp' ? '' : f.branch || '', dept: f.dept || '', itemId: it ? it.id : '', metric: f.metric || 'sales', value: num(f.value), bonus: num(f.bonus), split: f.split || 'sales', note: f.note || '' };
  if (t) { if (tgtLocked(t)) throw new Error('مكافأة الهدف اعتُمدت — ما يتعدل'); Object.assign(t, o, { editedBy: (me() || {}).name, editedAt: new Date().toISOString() }); }
  else { t = { id: uid(), no: nextNo('TGT', 4), ...o, createdBy: (me() || {}).name, createdAt: new Date().toISOString() }; S.targets.push(t); }
  logAct('حفظ هدف مبيعات', t.no + ' ' + t.name + ' — ' + fmt(t.value), t.id);
  return t;
}
async function goalModal(t) {
  const can = commCan(COMM_CALC) && !(t && tgtLocked(t)), dis = can ? '' : 'disabled', x = t || { period: 'month', from: today().slice(0, 8) + '01', scope: 'emp', metric: 'sales', split: 'sales' };
  const a = t ? targetAch(t, today()) : null;
  const body = `<div class="form-grid">${fld('اسم الهدف', `<input name="name" value="${esc(x.name || '')}" ${dis}>`)}${fld('الفترة', `<select name="period" ${dis}>${Object.entries(TGT_PERIODS).map(([k, v]) => opt(k, v, x.period)).join('')}</select>`)}${fld('تبدأ من', `<input type="date" name="from" value="${esc(x.from)}" ${dis}>`)}
      ${fld('الهدف على', `<select name="scope" ${dis}>${Object.entries(TGT_SCOPE).map(([k, v]) => opt(k, v, x.scope)).join('')}</select>`)}${fld('البائع', `<select name="emp" ${dis}>${opt('', '—', x.emp)}${commScope().map(e => opt(e.id, e.name, x.emp)).join('')}</select>`)}${fld('الفرع', `<select name="branch" ${dis}>${branchOptions(x.branch, true)}</select>`)}
      ${fld('القسم (نوعية الصنف)', `<select name="dept" ${dis}>${opt('', 'كل الأقسام', x.dept)}${DEPTS.map(d => opt(d, d, x.dept)).join('')}</select>`)}${fld('صنف محدد (رقمه)', `<input name="item" value="${esc(x.itemId ? (item(x.itemId) || {}).code || '' : '')}" ${dis}>`)}${fld('المقياس', `<select name="metric" ${dis}>${Object.entries(TGT_METRIC).map(([k, v]) => opt(k, v, x.metric)).join('')}</select>`)}
      ${fld('القيمة المستهدفة', `<input type="number" step="0.01" name="value" value="${esc(x.value ?? '')}" ${dis}>`)}${fld('مكافأة التحقيق (اختياري)', `<input type="number" step="0.01" name="bonus" value="${esc(x.bonus || '')}" ${dis}>`)}${fld('توزيع المكافأة (لهدف الفريق)', `<select name="split" ${dis}>${opt('sales', 'حسب مساهمة كل بائع', x.split)}${opt('equal', 'بالتساوي', x.split)}</select>`)}
      ${fld('ملاحظات', `<input name="note" value="${esc(x.note || '')}" ${dis}>`, 'wide')}</div>
    ${a ? `<h4>الإنجاز حتى اليوم</h4>${metaGrid([['الفترة', x.from + ' ← ' + x.to], ['المتحقق', fmtTgt(x, a.ach)], ['المتبقي', fmtTgt(x, a.rem)], ['الإنجاز', pct(a.pct)], ['الحالة', tgtState(x, a)]])}${Object.keys(a.byEmp).length > 1 ? table([C('n', 'البائع'), C('v', 'المساهمة')], Object.entries(a.byEmp).map(([id, v]) => ({ n: (emp(id) || {}).name || '—', v: fmtTgt(x, v) }))) : ''}` : ''}
    <p class="muted small">المكافأة تدخل أول دورة احتساب تشمل نهاية الهدف، مرة وحدة فقط. هدف الفرع أو القسم أو الشركة تتوزع مكافأته على البائعين المساهمين.</p>`;
  const acts = [];
  if (can) acts.push({ label: 'حفظ', cls: 'primary', onClick: ov => saveGoal(readForm(ov), t) });
  if (t && can) acts.push({ label: 'حذف', cls: 'danger', value: 'del' });
  acts.push({ label: 'إغلاق', value: null });
  const r = await modal(t ? t.no + ' — ' + t.name : 'هدف جديد', body, { wide: true, actions: acts });
  if (r === 'del') { if (!(await confirmBox('حذف الهدف ' + t.name + '؟'))) return; S.targets = S.targets.filter(x => x.id !== t.id); logAct('حذف هدف مبيعات', t.no + ' ' + t.name, t.id); commit(); }
  else if (r) commit();
  if (r) ROUTES.comm();
}
function commCyclesTab(V) {
  const rows = S.commCycles.slice().sort(by(c => c.from, true));
  V.innerHTML = `<div class="toolbar">${commCan(COMM_CALC) ? `${fld('نوع الدورة', `<select id="cy-p">${Object.entries(COMM_PERIODS).map(([k, v]) => opt(k, v, 'week')).join('')}</select>`)}${fld('تبدأ من', `<input type="date" id="cy-f" value="${nextCycleFrom('week')}">`)}<button class="btn primary" id="cy-new">احتساب دورة</button>` : ''}</div>
    <p class="muted small">الدورة تحسب الفرق فقط: عمولة بيانات البيع الجديدة، والمحصّل الجديد، ويخصم المرتجعات والإلغاءات. ما تتكرر بيان البيع أبداً. بعد الاعتماد يتسجّل القيد، والتعديل يكون بتسوية.</p>
    <div class="card">${table([C('no', 'الرقم'), C('p', 'النوع', '', c => COMM_PERIODS[c.period]), C('from', 'من'), C('to', 'إلى'), C('s', 'الحالة', 'html', c => statusBadge(c.status === 'draft' ? 'pending' : 'approved')), C('count', 'السطور', 'num'), C('total', 'الإجمالي', 'money'), C('createdBy', 'احتسبها'), C('approvedBy', 'اعتمدها')], rows, { onRow: 1, empty: 'لا توجد دورات بعد' })}</div>`;
  if ($('#cy-p')) { $('#cy-p').onchange = () => { $('#cy-f').value = nextCycleFrom($('#cy-p').value); }; $('#cy-new').onclick = () => { try { const c = newCommCycle($('#cy-p').value, $('#cy-f').value); commit(); toast('تم احتساب ' + c.no + ' — ' + money(c.total)); cycleModal(c); } catch (e) { toast(e.message, 'err'); } }; }
  bindRows(V, rows, c => cycleModal(c));
}
function cycleSummary(c) {
  const ls = S.commLines.filter(l => l.cycleId === c.id), scope = new Set(commScope().map(e => e.id));
  const ids = [...new Set(ls.map(l => l.emp))].filter(id => scope.has(id));
  return ids.map(id => {
    const e = emp(id) || {}, my = ls.filter(l => l.emp === id), k = kd => r2(sum(my.filter(l => l.kind === kd), 'amount'));
    const openBal = r2(sum(S.commLines.filter(l => l.emp === id && l.status === 'approved' && (cycleOf(l) || {}).to < c.from), 'amount') - sum(S.commPays.filter(p => p.emp === id && p.status !== 'cancelled' && p.date < c.from), 'amount'));
    const tot = r2(sum(my, 'amount')), paid = r2(sum(S.commPays.filter(p => p.emp === id && p.status !== 'cancelled' && p.date >= c.from && p.date <= c.to), 'amount'));
    const appr = c.status === 'approved' ? tot : 0;
    return { emp: id, name: e.name, open: openBal, sales: empSalesNet(id, c.from, c.to), base: k('inv'), bonus: k('cycle'), adj: k('adj'), claw: k('claw'), tot, appr, paid, rem: r2(openBal + appr - paid) };
  }).sort(by(r => r.tot, true));
}
async function cycleModal(c) {
  const sm = cycleSummary(c), scope = new Set(commScope().map(e => e.id)), ls = S.commLines.filter(l => l.cycleId === c.id && scope.has(l.emp)).sort(by(l => (emp(l.emp) || {}).name + l.date));
  const sCols = [C('name', 'البائع'), C('open', 'رصيد بداية الفترة', 'money'), C('sales', 'المبيعات', 'money'), C('base', 'العمولات الأساسية', 'money'), C('bonus', 'المكافآت', 'money'), C('adj', 'التسويات', 'money'), C('claw', 'المرتجعات والاستردادات', 'money'), C('tot', 'إجمالي المستحق', 'money'), C('appr', 'المعتمد', 'money'), C('paid', 'المصروف', 'money'), C('rem', 'الرصيد المتبقي', 'money')];
  const lCols = [C('e', 'البائع', '', l => (emp(l.emp) || {}).name), C('k', 'النوع', '', l => COMM_KIND[l.kind]), C('invNo', 'بيان البيع'), C('date', 'التاريخ'), C('ruleT', 'القاعدة'), C('base', 'الأساس', 'money'), C('rate', 'النسبة', 'pct'), C('amount', 'العمولة', 'money'), C('note', 'ملاحظة')];
  const body = metaGrid([['الدورة', c.no], ['النوع', COMM_PERIODS[c.period]], ['الفترة', c.from + ' ← ' + c.to], ['الحالة', c.status === 'draft' ? 'بانتظار الاعتماد' : 'معتمدة'], ['احتسبها', (c.calcBy || c.createdBy || '') + ' ' + String(c.calcAt || '').slice(0, 16).replace('T', ' ')], ['اعتمدها', c.approvedBy ? c.approvedBy + ' ' + String(c.approvedAt).slice(0, 16).replace('T', ' ') : '—']])
    + '<h4>ملخص البائعين</h4>' + table(sCols, sm, { total: Object.fromEntries(['open', 'sales', 'base', 'bonus', 'adj', 'claw', 'tot', 'appr', 'paid', 'rem'].map(k => [k, r2(sum(sm, k))])) })
    + '<h4>تفاصيل السطور</h4>' + table(lCols, ls, { total: { amount: r2(sum(ls, 'amount')) } });
  const acts = [];
  if (c.status === 'draft' && commCan(COMM_CALC)) acts.push({ label: 'إعادة الاحتساب', value: 'calc' });
  if (c.status === 'draft' && commCan(COMM_APPROVE)) acts.push({ label: 'اعتماد وترحيل القيد', cls: 'primary', value: 'ok' });
  if (c.status === 'draft' && commCan(COMM_CALC)) acts.push({ label: 'حذف المسودة', cls: 'danger', value: 'del' });
  acts.push({ label: 'طباعة / تصدير', value: 'print' }, { label: 'إغلاق', value: null });
  const r = await modal('دورة العمولات ' + c.no, body, { wide: true, actions: acts });
  try {
    if (r === 'calc') { computeCommCycle(c); commit(); toast('أعيد الاحتساب: ' + money(c.total)); return cycleModal(c); }
    if (r === 'ok') { if (!(await confirmBox('اعتماد ' + c.no + ' بإجمالي ' + money(c.total) + ' وترحيل قيده؟ بعد الاعتماد ما يتعدل إلا بتسوية.'))) return; approveCommCycle(c); commit(); toast('تم الاعتماد'); }
    if (r === 'del') { if (!(await confirmBox('حذف مسودة الدورة؟'))) return; deleteCommCycle(c); commit(); }
    if (r === 'print') showOutput('دورة العمولات ' + c.no, paper('كشف دورة العمولات', body, { sub: c.from + ' ← ' + c.to, sigs: [{ role: 'مدير المبيعات' }, { role: 'الحسابات' }, { role: 'المدير العام', stamp: true }] }), { fileName: 'عمولات ' + c.no });
  } catch (e) { toast(e.message, 'err'); }
  if (r && r !== 'print') ROUTES.comm();
}
function commPayTab(V) {
  const es = commScope().map(e => ({ e, ...commBalance(e.id) })).filter(x => x.appr || x.paid || x.pend);
  const pays = S.commPays.filter(p => es.some(x => x.e.id === p.emp)).slice().sort(by(p => p.at, true));
  const adj = S.commAdj.slice().sort(by(a => a.at, true));
  V.innerHTML = `<div class="toolbar">${commCan(COMM_CALC) ? '<button class="btn" id="aj-new">+ تسوية موثّقة</button>' : ''}<span class="muted small">الصرف اختياري: نقدي أو بنكي الآن، أو يتحوّل لمسيّر الرواتب ويُصرف معه.</span></div>
    <div class="card"><h3>المستحقات</h3>${table([C('n', 'الموظف', '', x => x.e.name), C('b', 'الفرع', '', x => branchName(x.e.branch)), C('appr', 'المعتمد', 'money'), C('paid', 'المصروف', 'money'), C('pend', 'بانتظار المسيّر', 'money'), C('bal', 'المتاح للصرف', 'money')], es, { onRow: commCan(COMM_PAY) ? 1 : 0, total: { appr: sum(es, 'appr'), paid: sum(es, 'paid'), pend: sum(es, 'pend'), bal: sum(es, 'bal') } })}</div>
    <div class="card" id="cp-l"><h3>سجل الصرف</h3>${table([C('no', 'الرقم'), C('date', 'التاريخ'), C('e', 'الموظف', '', p => (emp(p.emp) || {}).name), C('amount', 'المبلغ', 'money'), C('m', 'الطريقة', '', p => COMM_PAYM[p.method]), C('s', 'الحالة', '', p => ({ paid: 'مصروف', pending: 'بانتظار المسيّر', cancelled: 'ملغي' })[p.status]), C('by', 'بواسطة'), C('note', 'ملاحظة')], pays, { onRow: commCan(COMM_PAY) ? 1 : 0 })}</div>
    <div class="card"><h3>التسويات</h3>${table([C('no', 'الرقم'), C('date', 'التاريخ'), C('e', 'الموظف', '', a => (emp(a.emp) || {}).name), C('amount', 'المبلغ', 'money'), C('reason', 'السبب'), C('s', 'الحالة', '', a => a.status === 'open' ? 'تدخل الدورة القادمة' : 'محتسبة'), C('by', 'بواسطة')], adj)}</div>`;
  if (commCan(COMM_PAY)) {
    bindRows($$('.card', V)[0], es, async x => {
      const r = await modal('صرف عمولة ' + x.e.name, `<p>المتاح للصرف: <b>${esc(money(x.bal))}</b></p><div class="form-grid">${fld('المبلغ', `<input type="number" step="0.01" name="amount" value="${x.bal}">`)}${fld('الطريقة', `<select name="method">${Object.entries(COMM_PAYM).map(([k, v]) => opt(k, v, 'cash')).join('')}</select>`)}${fld('التاريخ', `<input type="date" name="date" value="${today()}">`)}${fld('الفرع (للصندوق)', `<select name="branch">${branchOptions(x.e.branch)}</select>`)}${fld('ملاحظة', '<input name="note">', 'wide')}</div>`,
        { actions: [{ label: 'صرف', cls: 'primary', onClick: ov => { const f = readForm(ov); return payComm({ emp: x.e.id, amount: num(f.amount), method: f.method, date: f.date, branch: f.branch, note: f.note }); } }, { label: 'إلغاء', value: null }] });
      if (r) { commit(); toast('تم ' + (r.method === 'salary' ? 'تحويلها للمسيّر' : 'الصرف') + ' — ' + r.no); ROUTES.comm(); }
    });
    bindRows($('#cp-l'), pays, async p => { if (p.status === 'cancelled') return; if (await confirmBox('إلغاء الصرف ' + p.no + ' وعكس قيده؟ السجل يبقى ملغياً ولا يُحذف.')) { try { cancelCommPay(p); commit(); ROUTES.comm(); } catch (e) { toast(e.message, 'err'); } } });
  }
  if ($('#aj-new')) $('#aj-new').onclick = async () => {
    const r = await modal('تسوية عمولة موثّقة', `<div class="form-grid">${fld('الموظف', `<select name="emp">${commScope().map(e => opt(e.id, e.name)).join('')}</select>`)}${fld('المبلغ (+ إضافة / − خصم)', '<input type="number" step="0.01" name="amount">')}${fld('التاريخ', `<input type="date" name="date" value="${today()}">`)}${fld('السبب (إلزامي)', '<input name="reason">', 'wide')}</div><p class="muted small">التسوية تدخل في الدورة القادمة، وتُسجّل باسمك ووقتها، ولا تتعدل بعد اعتماد الدورة.</p>`,
      { actions: [{ label: 'حفظ', cls: 'primary', onClick: ov => { const f = readForm(ov); return addCommAdj({ emp: f.emp, amount: num(f.amount), reason: f.reason, date: f.date }); } }, { label: 'إلغاء', value: null }] });
    if (r) { commit(); ROUTES.comm(); }
  };
}
function commMine(V) {
  const e = myEmp();
  if (!e) { V.innerHTML = '<div class="card"><h3>حسابك غير مربوط بموظف</h3><p>اطلب من المالك أو المدير العام ربط حسابك بملفك الوظيفي (العمولات ← ملفات البائعين).</p></div>'; return; }
  const m0 = today().slice(0, 8) + '01', st = sellerStats(m0, today()).find(r => r.emp === e.id) || { after: 0, est: 0, invs: 0 }, b = commBalance(e.id), tg = targetFor(e, m0, addDays(addMonths(m0, 1), -1));
  const myG = visibleTargets().filter(t => t.to >= addDays(today(), -31) && t.from <= today());
  const ctx = commCtx(), invs = docsOf('inv', d => live(d) && d.date >= m0 && invSellers(d).some(x => x.emp.id === e.id)).sort(by(d => d.date, true));
  const rows = invs.map(d => { const sh = invSellers(d).find(x => x.emp.id === e.id), plan = commPlanAt(e, d.date), net = r2(docTotals(d).net * sh.share); return { no: d.no, date: d.date, c: partnerName(d), share: sh.share * 100, net, comm: plan ? r2(sum(invRuleAmounts(d, plan, invRows(d, today(), ctx), ctx), 'amount') * sh.share) : 0, paid: invDue(d) <= 0.004 ? 'مدفوعة' : 'متبقي ' + fmt(invDue(d)) }; });
  V.innerHTML = kpis([{ t: 'مبيعاتي هذا الشهر (صافي)', v: money(st.after), s: fmtQ(st.invs) + ' بيان بيع' }, { t: 'عمولتي التقديرية هذا الشهر', v: money(st.est), cls: 'ok' }, { t: 'هدفي الشهري', v: tg ? money(tg) : '—', s: tg ? 'الإنجاز ' + pct(st.after / tg * 100) : '' }, { t: 'المتبقي للهدف', v: tg ? money(Math.max(0, tg - st.after)) : '—', cls: tg && st.after >= tg ? 'ok' : '' }, { t: 'رصيدي المعتمد غير المصروف', v: money(b.bal) }, { t: 'بانتظار المسيّر', v: money(b.pend) }])
    + (tg && st.after >= tg ? '<div class="card"><b>🎯 مبروك! حققت هدف الشهر.</b></div>' : '')
    + (myG.length ? `<div class="card"><h3>أهدافي</h3>${goalsTable(myG)}</div>` : '')
    + `<div class="card"><h3>بيانات بيعي هذا الشهر</h3>${table([C('no', 'بيان البيع'), C('date', 'التاريخ'), C('c', 'العميل'), C('share', 'حصتي', 'pct'), C('net', 'الصافي بدون ضريبة', 'money'), C('comm', 'العمولة التقديرية', 'money'), C('paid', 'السداد')], rows)}</div>
    <div class="card"><h3>كشف مستحقاتي</h3>${table([C('date', 'التاريخ'), C('t', 'البيان'), C('ref', 'المرجع'), C('cr', 'له', 'money'), C('dr', 'صرف', 'money'), C('bal', 'الرصيد', 'money')], commLedger(e.id), { empty: 'لا توجد عمولات معتمدة بعد' })}<button class="btn" id="mn-p">طباعة كشفي</button></div>
    <p class="muted small">التقديرية تُحسب حسب خطتك على بيانات بيع الشهر، وتصير مستحقة بعد اعتماد الدورة${(commPlanAt(e, today()) || {}).earnOn === 'collection' ? ' وبقدر ما حصّلت من العميل' : ''}. المرتجع يُخصم من عمولتك تلقائياً.</p>`;
  $('#mn-p').onclick = () => printCommStmt(e);
}

/* ---------- التقارير ---------- */
RCATS.push('العمولات والحوافز'); RCODE['العمولات والحوافز'] = 'M'; RICON['العمولات والحوافز'] = '💰';
const inCommScope = id => commScope().some(e => e.id === id);
const fEmp = (F, id) => !F.emp || F.emp === id;
R('m-sales', 'العمولات والحوافز', 'كشف مبيعات البائعين', F => {
  const rows = sellerStats(F.from || '2000-01-01', F.to, F.b).filter(r => inCommScope(r.emp) && fEmp(F, r.emp)).sort(by(r => r.after, true));
  return { cols: [C('name', 'البائع'), C('invs', 'بيانات البيع', 'num'), C('gross', 'الإجمالي قبل الخصم', 'money'), C('disc', 'الخصومات', 'money'), C('net', 'صافي المبيعات', 'money'), C('ret', 'المرتجعات', 'money'), C('after', 'الصافي بعد المرتجع', 'money')], rows, total: totals(rows, ['invs', 'gross', 'disc', 'net', 'ret', 'after']), note: 'بدون ضريبة القيمة المضافة. بيان البيع المشترك تُقسم بحصة كل بائع. المرتجعات بتاريخها.' };
}, { f: ['emp'] });
R('m-stmt', 'العمولات والحوافز', 'كشف عمولات البائع (تفصيلي)', F => {
  const rows = S.commLines.filter(l => inCommScope(l.emp) && fEmp(F, l.emp) && inB(l.branch, F) && inP((cycleOf(l) || {}).to || l.date, F)).map(l => ({ ...l, e: (emp(l.emp) || {}).name, cy: (cycleOf(l) || {}).no, k: COMM_KIND[l.kind], st: l.status === 'approved' ? 'معتمد' : 'بانتظار الاعتماد' })).sort(by(l => l.e + l.date));
  return { cols: [C('e', 'البائع'), C('cy', 'الدورة'), C('k', 'النوع'), C('invNo', 'بيان البيع'), C('date', 'التاريخ'), C('ruleT', 'القاعدة'), C('base', 'الأساس', 'money'), C('rate', 'النسبة', 'pct'), C('amount', 'العمولة', 'money'), C('st', 'الحالة'), C('note', 'ملاحظة')], rows, total: totals(rows, ['amount']), note: 'سطور الدورات (معتمدة ومسودة) حسب تاريخ نهاية الدورة.' };
}, { f: ['emp'] });
R('m-bonus', 'العمولات والحوافز', 'الحوافز والمكافآت والشرائح', F => {
  const rows = S.commLines.filter(l => l.kind === 'cycle' && inCommScope(l.emp) && fEmp(F, l.emp) && inP(l.date, F) && inB(l.branch, F)).map(l => ({ ...l, e: (emp(l.emp) || {}).name, cy: (cycleOf(l) || {}).no }));
  return { cols: [C('e', 'البائع'), C('cy', 'الدورة'), C('ruleT', 'الحافز'), C('base', 'الأساس', 'money'), C('rate', 'النسبة', 'pct'), C('amount', 'المبلغ', 'money'), C('note', 'ملاحظة')], rows, total: totals(rows, ['amount']), note: 'الشرائح التصاعدية، عمولة ما بعد الهدف، المسرّع، وعمولة التحصيل.' };
}, { f: ['emp'] });
R('m-target', 'العمولات والحوافز', 'تحقيق الأهداف', F => {
  const from = F.from || today().slice(0, 8) + '01';
  const rows = sellerStats(from, F.to, F.b).filter(r => inCommScope(r.emp) && fEmp(F, r.emp)).sort(by(r => r.ach, true));
  return { cols: [C('name', 'البائع'), C('target', 'المستهدف', 'money'), C('after', 'المتحقق', 'money'), C('rem', 'المتبقي', 'money'), C('ach', 'نسبة الإنجاز', 'pct')], rows, total: totals(rows, ['target', 'after', 'rem']), kpis: [{ t: 'محققون للهدف', v: rows.filter(r => r.target && r.ach >= 100).length }, { t: 'بدون هدف', v: rows.filter(r => !r.target).length }], note: 'الهدف الشهري للموظف × أيام الفترة ÷ 30. المتحقق = صافي المبيعات بعد المرتجعات بدون ضريبة.' };
}, { f: ['emp'] });
R('m-due', 'العمولات والحوافز', 'العمولات المستحقة غير المصروفة', F => {
  const rows = commScope().filter(e => fEmp(F, e.id) && (!F.b || e.branch === F.b)).map(e => ({ name: e.name, b: branchName(e.branch), ...commBalance(e.id, F.to) })).filter(r => r.appr || r.paid || r.pend);
  return { cols: [C('name', 'الموظف'), C('b', 'الفرع'), C('appr', 'المعتمد', 'money'), C('paid', 'المصروف', 'money'), C('pend', 'بانتظار المسيّر', 'money'), C('bal', 'المستحق', 'money')], rows, total: totals(rows, ['appr', 'paid', 'pend', 'bal']), note: 'حتى تاريخ «إلى». يطابق رصيد حساب العمولات المستحقة للموظفين في الميزان.' };
}, { f: ['emp'], asOf: true });
R('m-paid', 'العمولات والحوافز', 'العمولات المصروفة', F => {
  const rows = S.commPays.filter(p => p.status !== 'cancelled' && inCommScope(p.emp) && fEmp(F, p.emp) && inP(p.date, F) && inB(p.branch, F)).map(p => ({ ...p, e: (emp(p.emp) || {}).name, m: COMM_PAYM[p.method], s: p.status === 'pending' ? 'بانتظار المسيّر' : 'مصروف' }));
  return { cols: [C('no', 'الرقم'), C('date', 'التاريخ'), C('e', 'الموظف'), C('m', 'الطريقة'), C('s', 'الحالة'), C('amount', 'المبلغ', 'money'), C('by', 'بواسطة')], rows, total: totals(rows, ['amount']) };
}, { f: ['emp'] });
R('m-cost', 'العمولات والحوافز', 'تكلفة العمولات مقارنة بالأرباح', F => {
  const st = sellerStats(F.from || '2000-01-01', F.to, F.b).filter(r => inCommScope(r.emp) && fEmp(F, r.emp));
  const rows = st.map(r => { const c = r2(sum(S.commLines.filter(l => l.emp === r.emp && l.status === 'approved' && inP((cycleOf(l) || {}).to, F)), 'amount')); return { name: r.name, after: r.after, profit: r.profit, comm: c, ofSales: r.after ? r2(c / r.after * 100) : 0, ofProfit: r.profit ? r2(c / r.profit * 100) : 0 }; });
  return { cols: [C('name', 'البائع'), C('after', 'صافي المبيعات', 'money'), C('profit', 'مجمل الربح', 'money'), C('comm', 'العمولات المعتمدة', 'money'), C('ofSales', '% من المبيعات', 'pct'), C('ofProfit', '% من الربح', 'pct')], rows, total: totals(rows, ['after', 'profit', 'comm']), note: 'مجمل الربح = صافي المبيعات − تكلفة البضاعة. العمولات حسب الدورات المعتمدة المنتهية داخل الفترة.' };
}, { cost: true, f: ['emp'] });
R('m-adj', 'العمولات والحوافز', 'سجل التسويات والتعديلات', F => {
  const rows = S.commAdj.filter(a => inCommScope(a.emp) && fEmp(F, a.emp) && inP(a.date, F)).map(a => ({ ...a, e: (emp(a.emp) || {}).name, s: a.status === 'open' ? 'مفتوحة' : 'محتسبة', at2: String(a.at || '').slice(0, 16).replace('T', ' ') }))
    .concat(S.log.filter(l => /عمولة|عمولات|ملف بائع/.test(l.action) && inP(l.at.slice(0, 10), F)).map(l => ({ no: '', date: l.at.slice(0, 10), e: '', amount: 0, reason: l.action + ' — ' + l.detail, s: 'سجل', by: l.user, at2: l.at.slice(0, 16).replace('T', ' ') })));
  return { cols: [C('no', 'الرقم'), C('at2', 'الوقت'), C('e', 'الموظف'), C('amount', 'المبلغ', 'money'), C('reason', 'البيان'), C('s', 'الحالة'), C('by', 'المستخدم')], rows: rows.sort(by(r => r.at2, true)), note: 'التسويات الموثقة + كل عمليات العمولات في سجل النشاط (إنشاء واعتماد الخطط، الاحتساب، الاعتماد، الصرف والإلغاء).' };
}, { f: ['emp'] });

/* ---------- تقارير الدفعة (ب) و(ج) ---------- */
/** بيانات بيع الفترة لكل بائع بحصته (حسب نطاق الدور والفلاتر) */
function sellerInvs(F) {
  const out = [], to = F.to || today();
  for (const d of S.docs) {
    if (d.type !== 'inv' || !live(d) || !inP(d.date, F) || !inB(d.branch, F)) continue;
    for (const { emp: e, share } of invSellers(d)) if (inCommScope(e.id) && fEmp(F, e.id)) out.push({ d, e, share, to });
  }
  return out;
}
const commPaidIn = (eId, F) => r2(sum(S.commLines.filter(l => l.emp === eId && l.status === 'approved' && inP((cycleOf(l) || {}).to, F)), 'amount'));
R('m-tiers', 'العمولات والحوافز', 'الشرائح والمسرّعات وما بعد الهدف', F => {
  const rows = [];
  for (const c of S.commCycles.filter(c => inP(c.to, F))) {
    const ls = S.commLines.filter(l => l.cycleId === c.id && l.kind === 'cycle' && ['tiers', 'afterTarget', 'accel'].includes(l.rule) && inCommScope(l.emp) && fEmp(F, l.emp) && inB(l.branch, F));
    for (const [id, xs] of Object.entries(groupBy(ls, l => l.emp))) {
      const e = emp(id) || {}, s0 = empSalesNet(id, c.from, c.to), tg = targetFor(e, c.from, c.to), k = r => r2(sum(xs.filter(l => l.rule === r), 'amount'));
      rows.push({ cy: c.no, p: c.from + ' ← ' + c.to, e: e.name, sales: s0, tg, ach: tg ? r2(s0 / tg * 100) : 0, tiers: k('tiers'), after: k('afterTarget'), accel: k('accel'), tot: r2(sum(xs, 'amount')), st: c.status === 'approved' ? 'معتمد' : 'مسودة' });
    }
  }
  return { cols: [C('cy', 'الدورة'), C('p', 'الفترة'), C('e', 'البائع'), C('sales', 'المبيعات', 'money'), C('tg', 'الهدف', 'money'), C('ach', 'الإنجاز', 'pct'), C('tiers', 'الشرائح', 'money'), C('after', 'بعد الهدف', 'money'), C('accel', 'المسرّع', 'money'), C('tot', 'الإجمالي', 'money'), C('st', 'الحالة')], rows, total: totals(rows, ['tiers', 'after', 'accel', 'tot']) };
}, { f: ['emp'] });
R('m-profit', 'العمولات والحوافز', 'ربحية البائعين بعد العمولة', F => {
  const rows = sellerStats(F.from || '2000-01-01', F.to, F.b).filter(r => inCommScope(r.emp) && fEmp(F, r.emp)).map(r => { const c = commPaidIn(r.emp, F); return { name: r.name, after: r.after, cost: r.cost, profit: r.profit, margin: r.net ? r2(r.profit / r.net * 100) : 0, comm: c, net2: r2(r.profit - c) }; }).sort(by(r => r.net2, true));
  return { cols: [C('name', 'البائع'), C('after', 'صافي المبيعات', 'money'), C('cost', 'تكلفة البضاعة', 'money'), C('profit', 'مجمل الربح', 'money'), C('margin', 'الهامش', 'pct'), C('comm', 'العمولات المعتمدة', 'money'), C('net2', 'الربح بعد العمولة', 'money')], rows, total: totals(rows, ['after', 'cost', 'profit', 'comm', 'net2']), note: 'الربح على بيانات بيع الفترة (قبل المرتجعات) والعمولات حسب الدورات المعتمدة المنتهية في الفترة.' };
}, { cost: true, f: ['emp'] });
R('m-items', 'العمولات والحوافز', 'مبيعات البائع حسب الصنف', F => {
  const ctx = commCtx(), m = {}, pr = {};
  for (const { d, e, share, to } of sellerInvs(F)) {
    const t = docTotals(d), kt = t.sub ? t.total / t.sub : 0;
    for (const l of d.lines || []) if (num(l.qty) > 0 && (!F.item || l.itemId === F.item)) priceRangeAdd(pr, e.id + '|' + l.itemId, lineTotal(l) * kt / num(l.qty), d);
    for (const r of invRows(d, to, ctx)) {
    if (F.item && r.itemId !== F.item) continue;
    const it = item(r.itemId) || {}, k = e.id + '|' + r.itemId, o = m[k] || (m[k] = { e: e.name, code: it.code || '', name: it.name || '—', dept: r.dept, qty: 0, net: 0, inv: 0 });
    o.qty += r.qty * share; o.net += r.net * share; o.inv += share; o.k = k;
  } }
  const rows = withPriceRange(Object.values(m).map(o => ({ ...o, qty: r3(o.qty), net: r2(o.net), inv: r2(o.inv) })).sort(by(o => o.e + String(1e12 - o.net).padStart(14, '0'))), pr, o => o.k, o => o.qty ? o.net * (1 + vatRate()) / o.qty : 0);
  return { cols: [C('e', 'البائع'), C('code', 'رقم الصنف'), C('name', 'الصنف'), C('dept', 'المجموعة'), C('inv', 'بيانات البيع', 'num'), C('qty', 'الكمية', 'num'), C('net', 'الصافي بدون ضريبة', 'money'), ...PR_COLS()], rows, total: totals(rows, ['qty', 'net']), note: 'بعد مرتجعات بيانات البيع نفسها حتى نهاية الفترة.' + PR_NOTE };
}, { f: ['emp', 'item'] });
R('m-depts', 'العمولات والحوافز', 'مبيعات البائعين حسب المجموعة', F => {
  const ctx = commCtx(), m = {}, ds = new Set();
  for (const { d, e, share, to } of sellerInvs(F)) for (const r of invRows(d, to, ctx)) { const o = m[e.id] || (m[e.id] = { e: e.name }); const k = r.dept || 'بدون قسم'; ds.add(k); o[k] = r2((o[k] || 0) + r.net * share); }
  const keys = [...DEPTS.filter(d => ds.has(d)), ...[...ds].filter(d => !DEPTS.includes(d))];
  const rows = Object.values(m).map(o => ({ ...o, tot: r2(sum(keys, k => o[k] || 0)) })).sort(by(o => o.tot, true));
  return { cols: [C('e', 'البائع'), ...keys.map(k => C(k, k, 'money')), C('tot', 'الإجمالي', 'money')], rows, total: totals(rows, [...keys, 'tot']), note: 'القسم = نوعية الصنف. صافي بدون ضريبة.' };
}, { f: ['emp'] });
R('m-branches', 'العمولات والحوافز', 'العمولات حسب الفرع', F => {
  const rows = S.branches.filter(b => inB(b.id, F) && (!['sales_manager', 'branch_manager'].includes(me().role) || commScope().some(e => e.branch === b.id))).map(b => {
    const sales = branchSalesNet(b.id, F.from || '2000-01-01', F.to || today()), ls = S.commLines.filter(l => l.branch === b.id && l.status === 'approved' && inP((cycleOf(l) || {}).to, F) && inCommScope(l.emp));
    const comm = r2(sum(ls, 'amount')), tg = branchTarget(b.id, F.from || today().slice(0, 8) + '01', F.to || today());
    return { b: b.name, n: new Set(ls.map(l => l.emp)).size, sales, tg, ach: tg ? r2(sales / tg * 100) : 0, comm, bonus: r2(sum(ls.filter(l => l.kind === 'cycle'), 'amount')), ofS: sales ? r2(comm / sales * 100) : 0 };
  });
  return { cols: [C('b', 'الفرع'), C('n', 'بائعون لهم عمولة', 'num'), C('sales', 'صافي المبيعات', 'money'), C('tg', 'هدف الفرع', 'money'), C('ach', 'الإنجاز', 'pct'), C('comm', 'العمولات المعتمدة', 'money'), C('bonus', 'منها حوافز', 'money'), C('ofS', '% من المبيعات', 'pct')], rows, total: totals(rows, ['sales', 'tg', 'comm', 'bonus']) };
});
R('m-newcust', 'العمولات والحوافز', 'العملاء الجدد والمتكررون والمسترجعون', F => {
  const ctx = commCtx(), m = {};
  for (const { d, e, share } of sellerInvs(F)) {
    const k = custKind(d, ctx) || 'cash', o = m[e.id] || (m[e.id] = { e: e.name, newN: 0, newS: 0, repN: 0, repS: 0, recN: 0, recS: 0, cashS: 0 }), net = docTotals(d).net * share;
    if (k === 'new') { o.newN++; o.newS += net; } else if (k === 'repeat') { o.repN++; o.repS += net; } else if (k === 'recovered') { o.recN++; o.recS += net; } else o.cashS += net;
  }
  const rows = Object.values(m).map(o => ({ ...o, newS: r2(o.newS), repS: r2(o.repS), recS: r2(o.recS), cashS: r2(o.cashS) })).sort(by(o => o.newN, true));
  return { cols: [C('e', 'البائع'), C('newN', 'عملاء جدد', 'num'), C('newS', 'مبيعاتهم', 'money'), C('repN', 'بيانات بيع متكررين', 'num'), C('repS', 'مبيعاتهم', 'money'), C('recN', 'عملاء مسترجعون', 'num'), C('recS', 'مبيعاتهم', 'money'), C('cashS', 'بيع نقدي بدون عميل', 'money')], rows, total: totals(rows, ['newN', 'newS', 'repN', 'repS', 'recN', 'recS', 'cashS']), note: 'الجديد = أول بيان بيع للعميل، المتكرر = اشترى خلال 12 شهر قبلها، المسترجع = آخر شراء قبل أكثر من 12 شهر.' };
}, { f: ['emp'] });
R('m-returns', 'العمولات والحوافز', 'المرتجعات وأثرها على العمولات', F => {
  const rows = [];
  for (const r of docsOf('sret', r => live(r) && r.srcId && inP(r.date, F) && inB(r.branch, F))) {
    const src = doc(r.srcId); if (!src) continue;
    for (const { emp: e, share } of invSellers(src)) {
      if (!inCommScope(e.id) || !fEmp(F, e.id)) continue;
      const claw = r2(sum(S.commLines.filter(l => l.invId === src.id && l.emp === e.id && l.kind === 'claw'), 'amount'));
      rows.push({ no: r.no, date: r.date, inv: src.no, e: e.name, share: share * 100, net: r2(docTotals(r).net * share), claw });
    }
  }
  return { cols: [C('no', 'المرتجع'), C('date', 'التاريخ'), C('inv', 'بيان البيع'), C('e', 'البائع'), C('share', 'الحصة', 'pct'), C('net', 'قيمة المرتجع بدون ضريبة', 'money'), C('claw', 'العمولة المستردة لبيان البيع', 'money')], rows: rows.sort(by(r => r.date, true)), total: totals(rows, ['net']), note: 'الاسترداد يظهر بعد احتساب الدورة التي تشمل تاريخ المرتجع (يشمل استرداد الإلغاء لبيان البيع نفسه).' };
}, { f: ['emp'] });
R('m-disc', 'العمولات والحوافز', 'خصومات البائعين', F => {
  const rows = sellerStats(F.from || '2000-01-01', F.to, F.b).filter(r => inCommScope(r.emp) && fEmp(F, r.emp)).map(r => ({ name: r.name, invs: r.invs, gross: r.gross, disc: r.disc, p: r.gross ? r2(r.disc / r.gross * 100) : 0, net: r.net })).sort(by(r => r.p, true));
  return { cols: [C('name', 'البائع'), C('invs', 'بيانات البيع', 'num'), C('gross', 'قبل الخصم', 'money'), C('disc', 'الخصومات', 'money'), C('p', 'نسبة الخصم', 'pct'), C('net', 'الصافي', 'money')], rows, total: totals(rows, ['gross', 'disc', 'net']), note: 'بدون ضريبة. نسبة الخصم المرتفعة تقلل مكافأة «انخفاض الخصم» إن كانت مفعّلة.' };
}, { f: ['emp'] });
R('m-collect', 'العمولات والحوافز', 'تحصيل بيانات بيع البائعين', F => {
  const m = {};
  for (const { d, e, share } of sellerInvs(F)) { const o = m[e.id] || (m[e.id] = { e: e.name, n: 0, tot: 0, due: 0 }); o.n += share; o.tot += docTotals(d).total * share; o.due += invDue(d) * share; }
  const rows = Object.values(m).map(o => ({ e: o.e, n: r2(o.n), tot: r2(o.tot), col: r2(o.tot - o.due), due: r2(o.due), p: o.tot ? r2((o.tot - o.due) / o.tot * 100) : 0 })).sort(by(r => r.p));
  return { cols: [C('e', 'البائع'), C('n', 'بيانات البيع', 'num'), C('tot', 'الإجمالي شامل الضريبة', 'money'), C('col', 'المحصّل', 'money'), C('due', 'المتبقي', 'money'), C('p', 'نسبة التحصيل', 'pct')], rows, total: totals(rows, ['tot', 'col', 'due']), note: 'لخطط «الاستحقاق عند التحصيل» العمولة تُستحق بقدر المحصّل.' };
}, { f: ['emp'] });
R('m-compare', 'العمولات والحوافز', 'مقارنة أداء البائعين بالفترة السابقة', F => {
  const to = F.to || today(), from = F.from || to.slice(0, 8) + '01', len = daysBetween(from, to) + 1, pf = addDays(from, -len), pt = addDays(from, -1);
  const rows = commScope().filter(e => fEmp(F, e.id) && (!F.b || e.branch === F.b)).map(e => { const cur = empSalesNet(e.id, from, to), prev = empSalesNet(e.id, pf, pt); return { e: e.name, cur, prev, diff: r2(cur - prev), g: prev ? r2((cur - prev) / prev * 100) : 0 }; }).filter(r => r.cur || r.prev).sort(by(r => r.diff, true));
  return { cols: [C('e', 'البائع'), C('cur', 'الفترة الحالية', 'money'), C('prev', 'الفترة السابقة', 'money'), C('diff', 'الفرق', 'money'), C('g', 'النمو', 'pct')], rows, total: totals(rows, ['cur', 'prev', 'diff']), note: 'الفترة السابقة = نفس عدد الأيام قبل «من» مباشرة (' + pf + ' ← ' + pt + ').' };
}, { f: ['emp'] });
R('m-rank', 'العمولات والحوافز', 'ترتيب البائعين ولوحة الشرف', F => {
  const from = F.from || today().slice(0, 8) + '01', st = sellerStats(from, F.to || today(), F.b).filter(r => inCommScope(r.emp) && fEmp(F, r.emp));
  const pts = id => r2(sum(S.commLines.filter(l => l.emp === id && l.rule === 'points' && inP(l.date, { from, to: F.to })), l => { const ru = ((S.commPlans.find(p => p.id === l.planId) || {}).rules || []).find(r => r.type === 'points'); return ru && num(ru.val) ? l.amount / num(ru.val) : 0; }));
  const rows = st.sort(by(r => r.after, true)).map((r, i) => ({ rk: i + 1, name: r.name, after: r.after, ach: r.ach, invs: r.invs, avg: r.invs ? r2(r.after / r.invs) : 0, pts: pts(r.emp), medal: ['🥇', '🥈', '🥉'][i] || '' }));
  return { cols: [C('medal', ''), C('rk', 'الترتيب', 'num'), C('name', 'البائع'), C('after', 'صافي المبيعات', 'money'), C('ach', 'إنجاز الهدف', 'pct'), C('invs', 'بيانات البيع', 'num'), C('avg', 'متوسط بيان البيع', 'money'), C('pts', 'النقاط', 'num')], rows };
}, { f: ['emp'] });
R('m-shared', 'العمولات والحوافز', 'بيانات البيع المشتركة بين بائعين', F => {
  const rows = docsOf('inv', d => live(d) && d.coSeller && d.coSeller !== d.seller && inP(d.date, F) && inB(d.branch, F)).map(d => { const ss = invSellers(d), net = docTotals(d).net, a = ss[0], b = ss[1]; return { no: d.no, date: d.date, c: partnerName(d), main: a ? a.emp.name : userName(d.seller), mS: a ? r2(a.share * 100) : 0, co: b ? b.emp.name : userName(d.coSeller), cS: b ? r2(b.share * 100) : 0, net, mN: a ? r2(net * a.share) : 0, cN: b ? r2(net * b.share) : 0, ids: ss.map(x => x.emp.id) }; }).filter(r => r.ids.some(inCommScope) && (!F.emp || r.ids.includes(F.emp)));
  return { cols: [C('no', 'بيان البيع'), C('date', 'التاريخ'), C('c', 'العميل'), C('main', 'البائع الرئيسي'), C('mS', 'حصته', 'pct'), C('co', 'البائع المشارك'), C('cS', 'حصته', 'pct'), C('net', 'الصافي', 'money'), C('mN', 'نصيب الرئيسي', 'money'), C('cN', 'نصيب المشارك', 'money')], rows, total: totals(rows, ['net', 'mN', 'cN']), note: 'البائع بدون ملف وظيفي مربوط ما تُحسب له عمولة.' };
}, { f: ['emp'] });
R('m-goals', 'العمولات والحوافز', 'الأهداف ونسب الإنجاز', F => {
  const rows = goalRows(visibleTargets().filter(t => (!F.from || t.to >= F.from) && (!F.to || t.from <= F.to) && (!F.emp || t.emp === F.emp) && (!F.b || t.branch === F.b || (t.scope === 'emp' && (emp(t.emp) || {}).branch === F.b)))).map(r => ({ ...r, sc: TGT_SCOPE[r.scope] + ': ' + r.who, pr: TGT_PERIODS[r.period], m: TGT_METRIC[r.metric || 'sales'], v: num(r.value), ac: r.a.ach, rm: r.a.rem, pp: r.a.pct }));
  return { cols: [C('no', 'الرقم'), C('name', 'الهدف'), C('pr', 'الفترة'), C('from', 'من'), C('to', 'إلى'), C('sc', 'على'), C('m', 'المقياس'), C('v', 'المستهدف', 'num'), C('ac', 'المتحقق', 'num'), C('rm', 'المتبقي', 'num'), C('pp', 'الإنجاز', 'pct'), C('bonus', 'المكافأة', 'money'), C('st', 'الحالة')], rows, kpis: [{ t: 'محققة', v: rows.filter(r => /محقق|تجاوز/.test(r.st)).length, cls: 'ok' }, { t: 'جارية', v: rows.filter(r => r.st === 'جاري').length }, { t: 'لم تتحقق', v: rows.filter(r => r.st === 'لم يتحقق').length }] };
}, { f: ['emp'] });
R('m-points', 'العمولات والحوافز', 'نقاط البائعين', F => {
  const m = {};
  for (const l of S.commLines.filter(l => l.rule === 'points' && inCommScope(l.emp) && fEmp(F, l.emp) && inP(l.date, F) && inB(l.branch, F))) {
    const ru = ((S.commPlans.find(p => p.id === l.planId) || {}).rules || []).find(r => r.type === 'points'), v = ru ? num(ru.val) : 0;
    const o = m[l.emp] || (m[l.emp] = { e: (emp(l.emp) || {}).name, pts: 0, val: 0, appr: 0 });
    o.pts += v ? l.amount / v : 0; o.val += l.amount; if (l.status === 'approved') o.appr += l.amount;
  }
  const rows = Object.values(m).map(o => ({ e: o.e, pts: Math.round(o.pts), val: r2(o.val), appr: r2(o.appr) })).sort(by(r => r.pts, true));
  return { cols: [C('e', 'البائع'), C('pts', 'النقاط', 'num'), C('val', 'قيمتها', 'money'), C('appr', 'منها معتمد', 'money')], rows, total: totals(rows, ['pts', 'val', 'appr']), note: 'النقاط من دورات الاحتساب (المرتجع يخصم نقاطه).' };
}, { f: ['emp'] });
