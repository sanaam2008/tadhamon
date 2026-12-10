/* =====================================================================
   التقارير والتحليلات المالية — المقارنات الدورية (Financial Comparative Analysis)
   مصادر الأرقام (فعلية فقط، بدون جداول جديدة):
   • المبيعات والأرباح: نفس محرك تقرير الربح الفعلي (pfRun) ← دفتر الأستاذ + بيانات البيع والمرتجعات المرحّلة
   • المشتريات: فواتير الموردين bill ومرتجعات المشتريات pret المرحّلة (بدون ضريبة، الملغاة مستبعدة)
   • المصروفات: أرصدة حسابات 5/6/7 من دفتر الأستاذ لكل حساب على حدة + الموازنات S.budgets
   • حركة المخزون: S.moves (رصيد أول المدة + الداخل − الخارج = آخر المدة)
   الإعدادات في S.settings.fc · المقارنات المحفوظة S.settings.fcSaved · النسخ المعتمدة S.settings.fcSnaps
   ===================================================================== */
const FC_PERMS = {
  fc_view: ['مشاهدة لوحة المقارنات المالية', ['owner', 'gm', 'accountant']],
  fc_sales: ['مشاهدة مقارنات المبيعات', ['owner', 'gm', 'accountant', 'branch_manager']],
  fc_pur: ['مشاهدة مقارنات المشتريات', ['owner', 'gm', 'accountant']],
  fc_exp: ['مشاهدة مقارنات المصروفات', ['owner', 'gm', 'accountant']],
  fc_profit: ['مشاهدة مقارنات الأرباح', ['owner', 'gm', 'accountant']],
  fc_cost: ['مشاهدة التكاليف في المقارنات', ['owner', 'gm', 'accountant']],
  fc_emp: ['مشاهدة تفاصيل الموظفين في المقارنات', ['owner', 'gm', 'accountant']],
  fc_export: ['تصدير تقارير المقارنات', ['owner', 'gm', 'accountant']],
  fc_approve: ['اعتماد تقارير المقارنات', ['owner', 'gm']]
};
Object.assign(XPERMS, FC_PERMS);

const FC_COLS = { cur: 'الفترة الحالية', prev: 'الفترة السابقة', diff: 'الفرق', pct: 'نسبة التغير', dir: 'الاتجاه', yoy: 'نفس الفترة العام الماضي', yoyp: 'التغير السنوي' };
function fcCfg() {
  const c = S.settings.fc = S.settings.fc || {};
  if (!Array.isArray(c.cols)) c.cols = Object.keys(FC_COLS);
  return c;
}
const fcCal = () => (S.settings.fc || {}).cal === 'h' ? 'h' : 'g';

/* ---------- التقويم الهجري (أم القرى عبر Intl) ---------- */
const FC_HM = ['محرم', 'صفر', 'ربيع الأول', 'ربيع الآخر', 'جمادى الأولى', 'جمادى الآخرة', 'رجب', 'شعبان', 'رمضان', 'شوال', 'ذو القعدة', 'ذو الحجة'];
const FC_GM = ['يناير', 'فبراير', 'مارس', 'أبريل', 'مايو', 'يونيو', 'يوليو', 'أغسطس', 'سبتمبر', 'أكتوبر', 'نوفمبر', 'ديسمبر'];
let FC_HF = null;
const FC_HC = new Map();
function hParts(iso) {
  if (FC_HC.has(iso)) return FC_HC.get(iso);
  try {
    FC_HF = FC_HF || new Intl.DateTimeFormat('en-u-ca-islamic-umalqura-nu-latn', { timeZone: 'UTC', year: 'numeric', month: 'numeric', day: 'numeric' });
    const p = {}; for (const x of FC_HF.formatToParts(new Date(iso + 'T12:00:00Z'))) if (x.type !== 'literal') p[x.type] = parseInt(x.value, 10);
    const r = { y: p.year, m: p.month, d: p.day }; if (FC_HC.size > 5000) FC_HC.clear(); FC_HC.set(iso, r); return r;
  } catch (e) { return null; }
}
const fcHijriOk = () => !!hParts('2026-01-01');
function hMonthStart(iso) { let d = iso, g = 0; while (hParts(d).d > 1 && g++ < 31) d = addDays(d, -1); return d; }
function hAddMonths(start, k) { return hMonthStart(addDays(start, Math.round(k * 29.5306) + (k >= 0 ? 10 : 10))); }
function hYearStart(iso) { let s = hMonthStart(iso), g = 0; while (hParts(s).m > 1 && g++ < 13) s = hMonthStart(addDays(s, -1)); return s; }
const hLabel = iso => { const h = hParts(iso); return h ? h.d + ' ' + FC_HM[h.m - 1] + ' ' + h.y + 'هـ' : ''; };
const fcDateLbl = iso => fcCal() === 'h' ? hLabel(iso) : iso;

/* ---------- الفترات ---------- */
/** نفس التاريخ من السنة السابقة (29 فبراير ← 28) */
const fcYB = d => { const s = (+d.slice(0, 4) - 1) + d.slice(4); return s.endsWith('-02-29') ? s.slice(0, 8) + '28' : s; };
const FC_PTYPES = { d: 'يومية', w: 'أسبوعية', m: 'شهرية', q: 'ربع سنوية', h: 'نصف سنوية', y: 'سنوية', c: 'فترة مخصصة' };
const FC_MONTHS = { m: 1, q: 3, h: 6, y: 12 };
const gEnd = (from, n) => addDays(addMonths(from, n), -1);
/** بداية الوحدة الزمنية التي تحتوي التاريخ */
function fcUnitStart(p, iso, cal) {
  if (p === 'd') return iso;
  if (p === 'w') { const d = new Date(iso + 'T12:00:00'); d.setDate(d.getDate() - ((d.getDay() + 1) % 7)); return isoDate(d); } // الأسبوع يبدأ السبت
  if (cal === 'h') {
    const s = hMonthStart(iso), h = hParts(iso), n = FC_MONTHS[p]; const back = (h.m - 1) % n; return back ? hAddMonths(s, -back) : s;
  }
  const y = iso.slice(0, 4), m = +iso.slice(5, 7), n = FC_MONTHS[p], m0 = Math.floor((m - 1) / n) * n + 1;
  return y + '-' + String(m0).padStart(2, '0') + '-01';
}
/** إزاحة بداية وحدة بعدد k وحدات */
function fcShift(p, start, k, cal) {
  if (p === 'd') return addDays(start, k);
  if (p === 'w') return addDays(start, 7 * k);
  return cal === 'h' ? hAddMonths(start, k * FC_MONTHS[p]) : addMonths(start, k * FC_MONTHS[p]);
}
const fcUnitEnd = (p, start, cal) => addDays(fcShift(p, start, 1, cal), -1);
/** وصف الفترة */
function fcLabel(p, from, to, cal) {
  if (p === 'c') return fcDateLbl(from) + ' ← ' + fcDateLbl(to);
  if (p === 'd') return fcDateLbl(from);
  if (p === 'w') return 'أسبوع ' + fcDateLbl(from);
  if (cal === 'h') {
    const h = hParts(from); if (!h) return from + ' ← ' + to;
    if (p === 'm') return FC_HM[h.m - 1] + ' ' + h.y + 'هـ';
    if (p === 'q') return 'الربع ' + Math.ceil(h.m / 3) + ' ' + h.y + 'هـ';
    if (p === 'h') return (h.m <= 6 ? 'النصف الأول ' : 'النصف الثاني ') + h.y + 'هـ';
    return 'سنة ' + h.y + 'هـ';
  }
  const y = from.slice(0, 4), m = +from.slice(5, 7);
  if (p === 'm') return FC_GM[m - 1] + ' ' + y;
  if (p === 'q') return 'الربع ' + Math.ceil(m / 3) + ' ' + y;
  if (p === 'h') return (m <= 6 ? 'النصف الأول ' : 'النصف الثاني ') + y;
  return 'سنة ' + y;
}
/**
 * الفترة الحالية والمقارنة من باراميترات الرابط
 * cmp: prev (الفترة السابقة) | yoy (نفس الفترة من العام الماضي) | custom (c2f..c2t)
 * الفترة غير المكتملة (نهايتها بعد اليوم) تُقارن أيامها المنقضية بالأيام المناظرة فقط
 */
function fcPeriods(q) {
  const cal = fcCal(), t = today();
  let p = q.get('p') || 'm'; if (!FC_PTYPES[p]) p = 'm';
  const cmp = ['prev', 'yoy', 'custom'].includes(q.get('cmp')) ? q.get('cmp') : 'prev';
  let from, toFull;
  if (p === 'c') { from = q.get('from') || t.slice(0, 8) + '01'; toFull = q.get('to') || t; if (toFull < from) toFull = from; }
  else { const ref = q.get('ref') || t; from = fcUnitStart(p, ref, cal); toFull = fcUnitEnd(p, from, cal); }
  const partial = toFull > t && from <= t;
  const to = partial ? t : toFull, elapsed = daysBetween(from, to);
  let cf, ctFull;
  if (cmp === 'custom' && q.get('c2f') && q.get('c2t')) { cf = q.get('c2f'); ctFull = q.get('c2t'); }
  else if (cmp === 'yoy') {
    if (p === 'c' || p === 'd' || p === 'w') { cf = fcYB(from); ctFull = fcYB(toFull); if (p === 'w') { cf = fcUnitStart('w', cf, 'g'); ctFull = addDays(cf, 6); } }
    else { cf = fcShift(p, from, -12 / FC_MONTHS[p], cal); ctFull = fcUnitEnd(p, cf, cal); }
  } else {
    if (p === 'c') { const n = daysBetween(from, toFull); ctFull = addDays(from, -1); cf = addDays(ctFull, -n); }
    else { cf = fcShift(p, from, -1, cal); ctFull = fcUnitEnd(p, cf, cal); }
  }
  // توحيد أساس المقارنة: أيام منقضية مقابل الأيام المناظرة
  const ct = partial && cmp !== 'custom' ? (addDays(cf, elapsed) < ctFull ? addDays(cf, elapsed) : ctFull) : ctFull;
  const yf = p === 'c' || p === 'd' || p === 'w' ? fcYB(from) : fcShift(p, from, -12 / FC_MONTHS[p], cal);
  const ytFull = p === 'c' || p === 'd' || p === 'w' ? fcYB(toFull) : fcUnitEnd(p, yf, cal);
  const yt = partial ? (addDays(yf, elapsed) < ytFull ? addDays(yf, elapsed) : ytFull) : ytFull;
  return {
    p, cal, cmp, from, to, toFull, partial, elapsed: elapsed + 1, days: daysBetween(from, toFull) + 1,
    label: fcLabel(p, from, toFull, cal), cur: { from, to }, prev: { from: cf, to: ct }, prevLabel: cmp === 'custom' ? fcDateLbl(cf) + ' ← ' + fcDateLbl(ctFull) : fcLabel(p === 'c' ? 'c' : p, cf, ctFull, cal),
    yoy: { from: yf, to: yt }, yoyLabel: fcLabel(p, yf, ytFull, cal)
  };
}

/* ---------- المشتريات (بدون ضريبة) ---------- */
/** سطور فواتير الموردين ومرتجعات المشتريات: صافي كل مستند = صافيه بالضبط */
function fcPurLines(from, to, branch) {
  const out = [];
  for (const d of S.docs) {
    if ((d.type !== 'bill' && d.type !== 'pret') || !live(d) || d.date < from || d.date > to || (branch && d.branch !== branch)) continue;
    const t = docTotals(d), ls = d.lines || [];
    let cashR = 0, pm = [];
    if (d.type === 'bill') {
      let paid = 0;
      for (const v of S.docs) if (v.type === 'pv' && live(v) && v.date <= d.date) for (const a of v.allocations || []) if (a.id === d.id) { paid += num(a.amount); pm.push(v.method || 'cash'); }
      cashR = t.total ? Math.min(1, paid / t.total) : 0;
    } else { const b = doc(d.srcId); if (b && b.type === 'bill') { let paid = 0; for (const v of S.docs) if (v.type === 'pv' && live(v) && v.date <= b.date) for (const a of v.allocations || []) if (a.id === b.id) paid += num(a.amount); const bt = docTotals(b).total; cashR = bt ? Math.min(1, paid / bt) : 0; } }
    let acc2 = 0;
    ls.forEach((l, i) => {
      const it = item(l.itemId) || {}, lt = lineTotal(l), share = t.sub ? num(d.discount) * lt / t.sub : 0;
      let net = r2(lt - share); if (i === ls.length - 1) net = r2(t.net - acc2); acc2 = r2(acc2 + net);
      const q = num(l.qty), r = { k: d.type, d, date: d.date, no: d.no, br: d.branch, supp: d.partner || '', by: d.by || '', itemId: l.itemId, code: it.code || '', name: it.name || '', dept: it.dept || '', unit: it.unit || '', stock: isStock(it), cashR, pm };
      if (d.type === 'bill') Object.assign(r, { qty: q, gross: lineGross(l), disc: r2(lineDisc(l) + share), ret: 0, net, vat: 0, up: q ? r2(net / q) : 0 });
      else Object.assign(r, { qty: -q, gross: 0, disc: 0, ret: net, net: -net, up: q ? r2(net / q) : 0 });
      out.push(r);
    });
  }
  return out;
}
function fcPurMatch(l, F) {
  if (F.supp && l.supp !== F.supp) return false;
  if (F.item && l.itemId !== F.item) return false;
  if (F.dept && l.dept !== F.dept) return false;
  if (F.wh && l.br !== F.wh) return false;
  if (F.pby && l.by !== F.pby) return false;
  return true;
}
function fcPurKpis(lines) {
  const bills = new Set(), supps = new Set(); let gross = 0, disc = 0, ret = 0, net = 0, cash = 0, sq = 0, sn = 0;
  for (const l of lines) {
    gross += l.gross; disc += l.disc; ret += l.ret; net += l.net; cash += l.net * l.cashR;
    if (l.k === 'bill') { bills.add(l.d.id); if (l.supp) supps.add(l.supp); if (l.stock && l.qty > 0) { sq += l.qty; sn += l.net; } }
  }
  return { gross: r2(gross), disc: r2(disc), ret: r2(ret), net: r2(net), n: bills.size, supps: supps.size, avgBill: bills.size ? r2((net + ret) / bills.size) : 0, avgCost: sq ? r2(sn / sq) : 0, cash: r2(cash), credit: r2(net - cash) };
}

/* ---------- حركة المخزون (فصل المشتريات عن المستهلك في المبيعات) ---------- */
function fcStockFlow(from, to, branch) {
  const o = { open: 0, pur: 0, pret: 0, sale: 0, sret: 0, other: 0, close: 0 };
  for (const m of S.moves) {
    if (m.date > to || (branch && m.branch !== branch)) continue;
    const v = mval(m);
    if (m.date < from) { o.open += v; continue; }
    if (['grn', 'bill'].includes(m.refType)) o.pur += v;
    else if (m.refType === 'pret') o.pret += v;
    else if (SALE_OUT.includes(m.refType)) o.sale += v;
    else if (m.refType === 'sret') o.sret += v;
    else o.other += v;
  }
  for (const k in o) o[k] = r2(o[k]);
  o.close = r2(o.open + o.pur + o.pret + o.sale + o.sret + o.other);
  o.chg = r2(o.close - o.open);
  return o;
}

/* ---------- المصروفات لكل حساب ---------- */
function fcExpAccs(G, F) {
  const out = [];
  for (const [code, v] of Object.entries(G)) {
    if (pfKind(code) !== 'exp') continue;
    if (F.acc && !code.startsWith(F.acc)) continue;
    const cat = pfCatOf(code); out.push({ acc: code, name: (acc(code) || {}).name || code, cat, catT: (PF_CAT[cat] || {}).t || '', g: pfGrp(code, cat), v });
  }
  return out;
}
/** متوسط المصروف الشهري للحساب في الأشهر الستة السابقة لبداية الفترة (لاكتشاف تجاوز المعتاد) */
function fcAccAvg(code, from, branch) {
  const vals = [];
  let s = monthOf(from) + '-01';
  for (let i = 1; i <= 6; i++) { const ms = addMonths(s, -i), me2 = gEnd(ms, 1); vals.push(accBalance(code, { from: ms, to: me2, branch })); }
  const nz = vals.filter(v => Math.abs(v) > 0.004);
  return { avg: nz.length ? r2(sum(nz, x => x) / nz.length) : 0, months: nz.length };
}

/* ---------- التشغيل الكامل لفترة ---------- */
const FC_SF = ['wh', 'emp', 'seller', 'cust', 'item', 'dept'];
const FC_FKEYS = ['wh', 'emp', 'seller', 'supp', 'cust', 'item', 'dept', 'acc', 'pby'];
const FC_CACHE = new Map();
function fcRun(F) {
  const key = JSON.stringify(F) + '|' + S.journals.length + '|' + S.docs.length + '|' + S.moves.length;
  if (FC_CACHE.has(key)) return FC_CACHE.get(key);
  const PFF = { from: F.from, to: F.to, b: F.b }; FC_SF.forEach(k => { if (F[k]) PFF[k] = F[k]; });
  const R = pfRun(PFF), P = R.P;
  // المبيعات من السطور: عدد بيانات البيع والعملاء والنقدي/الآجل
  const invs = new Map(), custs = new Set(); let invNet = 0, cash = 0;
  for (const l of R.lines) {
    const t = docTotals(l.inv).total, paid = l.inv.type === 'inv' ? sum(invPays(l.inv), 'a') : 0, cr = t ? Math.min(1, paid / t) : 0;
    cash += l.net * cr;
    if (l.k === 'inv') { invNet += l.net; invs.set(l.d.id, (invs.get(l.d.id) || 0) + l.net); if (l.cust) custs.add(l.cust); }
  }
  const docNet = r2(sum(R.lines, 'net'));
  const SL = { gross: P.gross, disc: P.disc, ret: P.ret, net: P.net, n: invs.size, avg: invs.size ? r2(invNet / invs.size) : 0, custs: custs.size, cash: r2(cash), credit: r2(docNet - cash), docNet, glDiff: r2(P.net - docNet) };
  const PL = fcPurLines(F.from, F.to, F.b).filter(l => fcPurMatch(l, F));
  const PU = fcPurKpis(PL);
  const G = R.G, EA = fcExpAccs(G, F);
  const EX = { total: r2(sum(EA, 'v')), cats: {} };
  for (const a of EA) EX.cats[a.cat] = r2((EX.cats[a.cat] || 0) + a.v);
  const out = { F, R, P, SL, PL, PU, EA, EX, grni: fcGrni(F) };
  if (FC_CACHE.size > 40) FC_CACHE.clear();
  FC_CACHE.set(key, out);
  return out;
}
/** استلامات بضاعة لم تصلها فاتورة مورد (معلومة: المشتريات تُحتسب بالفاتورة) */
function fcGrni(F) {
  let n = 0, v = 0;
  for (const d of S.docs) {
    if (d.type !== 'grn' || !live(d) || d.date < F.from || d.date > F.to || (F.b && d.branch !== F.b)) continue;
    const rem = (d.lines || []).reduce((a, l, i) => a + Math.max(0, num(l.qty) - consumed(d.id, i, ['bill', 'pret'])) * num(l.price), 0);
    if (rem > 0.004) { n++; v += rem; }
  }
  return { n, v: r2(v) };
}

/* ---------- المعادلات ---------- */
/** نسبة التغير: (الحالية − السابقة) ÷ |السابقة| × 100، والسابقة صفر ⇒ «جديد» أو «غير قابل للحساب» */
function fcChg(cur, prev) {
  cur = num(cur); prev = num(prev);
  const d = r2(cur - prev);
  if (Math.abs(prev) < 0.005) return { d, p: null, tag: Math.abs(cur) < 0.005 ? '—' : 'جديد' };
  return { d, p: r2(d / Math.abs(prev) * 100), tag: '' };
}
const fcDir = (d, good) => { const up = d > 0.004, dn = d < -0.004; if (!up && !dn) return { a: '■', c: '' }; const ok = good === 'n' ? null : good === 'down' ? dn : up; return { a: up ? '▲' : '▼', c: ok == null ? 'neu' : ok ? 'up' : 'down' }; };

/* ---------- تعريف المؤشرات لكل قسم ---------- */
/** k: مفتاح · t: الاسم · v(run): القيمة · good: up|down|n · f: money|num|pct · perm · dr: التفاصيل */
const FC_METRICS = {
  sales: [
    { k: 'gross', t: 'إجمالي المبيعات', v: r => r.SL.gross, good: 'up', dr: 'sales' },
    { k: 'disc', t: 'الخصومات', v: r => r.SL.disc, good: 'down', dr: 'disc' },
    { k: 'ret', t: 'مردودات المبيعات', v: r => r.SL.ret, good: 'down', dr: 'ret' },
    { k: 'net', t: 'صافي المبيعات', v: r => r.SL.net, good: 'up', dr: 'sales', b: 1 },
    { k: 'n', t: 'عدد بيانات بيع البيع', v: r => r.SL.n, good: 'up', f: 'num', dr: 'sales' },
    { k: 'avg', t: 'متوسط قيمة بيان البيع', v: r => r.SL.avg, good: 'up' },
    { k: 'custs', t: 'عدد العملاء', v: r => r.SL.custs, good: 'up', f: 'num', dr: 'cust' },
    { k: 'cash', t: 'المبيعات النقدية', v: r => r.SL.cash, good: 'up', dr: 'sales' },
    { k: 'credit', t: 'المبيعات الآجلة', v: r => r.SL.credit, good: 'n', dr: 'sales' }
  ],
  pur: [
    { k: 'pgross', t: 'إجمالي المشتريات', v: r => r.PU.gross, good: 'n', dr: 'pur' },
    { k: 'pret', t: 'مردودات المشتريات', v: r => r.PU.ret, good: 'n', dr: 'pret' },
    { k: 'pdisc', t: 'الخصومات المكتسبة', v: r => r.PU.disc, good: 'up', dr: 'pur' },
    { k: 'pnet', t: 'صافي المشتريات', v: r => r.PU.net, good: 'n', dr: 'pur', b: 1 },
    { k: 'pn', t: 'عدد فواتير الشراء', v: r => r.PU.n, good: 'n', f: 'num', dr: 'pur' },
    { k: 'psupps', t: 'عدد الموردين', v: r => r.PU.supps, good: 'n', f: 'num', dr: 'supp' },
    { k: 'pavg', t: 'متوسط تكلفة شراء الوحدة', v: r => r.PU.avgCost, good: 'down', perm: 'fc_cost' },
    { k: 'pcash', t: 'المشتريات النقدية', v: r => r.PU.cash, good: 'n', dr: 'pur' },
    { k: 'pcredit', t: 'المشتريات الآجلة', v: r => r.PU.credit, good: 'n', dr: 'pur' }
  ],
  exp: [
    { k: 'etotal', t: 'إجمالي المصروفات', v: r => r.EX.total, good: 'down', dr: 'exp', b: 1 },
    ...['salaries', 'rent', 'utilities', 'marketing', 'transport', 'maint', 'comm', 'admin', 'finance'].map(c => ({ k: 'e_' + c, t: PF_CAT[c].t, v: r => r.EX.cats[c] || 0, good: 'down', dr: 'exp:' + c })),
    { k: 'e_other', t: 'مصروفات أخرى', v: r => r2(sum(Object.entries(r.EX.cats).filter(([c]) => !['salaries', 'rent', 'utilities', 'marketing', 'transport', 'maint', 'comm', 'admin', 'finance'].includes(c)), ([, v]) => v)), good: 'down', dr: 'exp:rest', tip: 'الاتصالات والرسوم الحكومية والتركيب الخارجي والعجز والتالف وغيرها' }
  ],
  profit: [
    { k: 'pnet2', t: 'صافي المبيعات', v: r => r.P.net, good: 'up', dr: 'sales' },
    { k: 'cogs', t: 'تكلفة البضاعة المباعة', v: r => r.P.cos, good: 'down', perm: 'fc_cost', dr: 'np' },
    { k: 'gp', t: 'مجمل الربح', v: r => r.P.gp, good: 'up', perm: 'fc_cost', b: 1, dr: 'np' },
    { k: 'gpm', t: 'هامش مجمل الربح', v: r => r.P.gpm, good: 'up', f: 'pct', perm: 'fc_cost' },
    { k: 'opex', t: 'المصروفات التشغيلية', v: r => r.P.opex, good: 'down', dr: 'exp' },
    { k: 'opr', t: 'نسبة المصروفات إلى المبيعات', v: r => r.P.net ? r2(r.P.opex / r.P.net * 100) : 0, good: 'down', f: 'pct' },
    { k: 'op', t: 'الربح التشغيلي', v: r => r.P.op, good: 'up', b: 1, dr: 'np' },
    { k: 'orev', t: 'الإيرادات الأخرى', v: r => r.P.otherRev, good: 'up', dr: 'np' },
    { k: 'oexp', t: 'المصروفات الأخرى', v: r => r.P.otherExp, good: 'down', dr: 'exp' },
    { k: 'pbt', t: 'الربح قبل الزكاة والضريبة', v: r => r.P.pbt, good: 'up', dr: 'np' },
    { k: 'np', t: 'صافي الربح', v: r => r.P.np, good: 'up', b: 1, dr: 'np' },
    { k: 'npm', t: 'هامش صافي الربح', v: r => r.P.npm, good: 'up', f: 'pct' }
  ]
};
const FC_SEC = { sales: ['المبيعات', 'fc_sales'], pur: ['المشتريات', 'fc_pur'], exp: ['المصروفات', 'fc_exp'], profit: ['الأرباح', 'fc_profit'] };
/** صفوف جدول المقارنة الموحد لقسم */
function fcCompare(sec, A, B, Y) {
  return FC_METRICS[sec].filter(m => !m.perm || canX(m.perm)).map(m => {
    const cur = r2(m.v(A)), prev = r2(m.v(B)), yoy = Y ? r2(m.v(Y)) : null;
    const c = fcChg(cur, prev), cy = Y ? fcChg(cur, yoy) : null;
    // النسب المئوية: الفرق بالنقاط
    if (m.f === 'pct') { c.p = null; c.tag = 'نقطة'; if (cy) { cy.p = null; cy.tag = 'نقطة'; } }
    return { ...m, cur, prev, yoy, d: c.d, p: c.p, tag: c.tag, yd: cy ? cy.d : null, yp: cy ? cy.p : null, ytag: cy ? cy.tag : '' };
  });
}

/* ---------- تحليل الأبعاد (حالية مقابل سابقة) ---------- */
function fcDimSales(A, B, keyFn, nameFn) {
  const agg = (lines) => { const m = new Map(); for (const l of lines) { const k = keyFn(l); if (k == null || k === '') continue; let o = m.get(k); if (!o) { o = { key: k, net: 0, cost: 0, inv: new Set() }; m.set(k, o); } o.net += l.net; o.cost += l.cost; if (l.k === 'inv') o.inv.add(l.d.id); } return m; };
  const a = agg(A.R.lines), b = agg(B.R.lines), keys = new Set([...a.keys(), ...b.keys()]);
  return [...keys].map(k => {
    const x = a.get(k) || { net: 0, cost: 0, inv: new Set() }, y = b.get(k) || { net: 0, cost: 0, inv: new Set() };
    const net = r2(x.net), pnet = r2(y.net), n = x.inv.size, gp = r2(x.net - x.cost), pgp = r2(y.net - y.cost), c = fcChg(net, pnet);
    return { key: k, name: nameFn(k), net, pnet, d: c.d, p: c.p, tag: c.tag, n, pn: y.inv.size, avg: n ? r2(net / n) : 0, gp, pgp, gpm: net ? r2(gp / net * 100) : 0, pgpm: pnet ? r2(pgp / pnet * 100) : 0 };
  }).sort(by(r => -r.net));
}
function fcDimPur(A, B, keyFn, nameFn) {
  const agg = lines => { const m = new Map(); for (const l of lines) { const k = keyFn(l); if (k == null || k === '') continue; let o = m.get(k); if (!o) { o = { net: 0, qty: 0, ret: 0, disc: 0, sq: 0, sn: 0, bills: new Set() }; m.set(k, o); } o.net += l.net; o.ret += l.ret; o.disc += l.disc; if (l.k === 'bill') { o.bills.add(l.d.id); if (l.qty > 0) { o.sq += l.qty; o.sn += l.net; } } o.qty += l.qty; } return m; };
  const a = agg(A.PL), b = agg(B.PL), keys = new Set([...a.keys(), ...b.keys()]);
  return [...keys].map(k => {
    const x = a.get(k) || { net: 0, qty: 0, ret: 0, disc: 0, sq: 0, sn: 0, bills: new Set() }, y = b.get(k) || { net: 0, qty: 0, ret: 0, disc: 0, sq: 0, sn: 0, bills: new Set() };
    const c = fcChg(x.net, y.net), up = x.sq ? r2(x.sn / x.sq) : null, pup = y.sq ? r2(y.sn / y.sq) : null;
    return { key: k, name: nameFn(k), net: r2(x.net), pnet: r2(y.net), d: c.d, p: c.p, tag: c.tag, n: x.bills.size, qty: r3(x.qty), ret: r2(x.ret), disc: r2(x.disc), up, pup, upc: up != null && pup ? r2((up - pup) / pup * 100) : null };
  }).sort(by(r => -r.net));
}
/** مقارنة سعر الصنف بين الموردين في الفترة */
function fcSuppPrices(PL) {
  const m = new Map();
  for (const l of PL) { if (l.k !== 'bill' || !(l.qty > 0)) continue; const o = m.get(l.itemId) || { itemId: l.itemId, code: l.code, name: l.name, by: new Map() }; const s = o.by.get(l.supp) || { q: 0, v: 0, last: '' }; s.q += l.qty; s.v += l.net; if (l.date > s.last) s.last = l.date; o.by.set(l.supp, s); m.set(l.itemId, o); }
  return [...m.values()].filter(o => o.by.size >= 2).map(o => {
    const ss = [...o.by.entries()].map(([sid, s]) => ({ sid, name: (supp(sid) || {}).name || '—', up: r2(s.v / s.q), q: r3(s.q) })).sort(by(s => s.up));
    return { ...o, ss, min: ss[0], max: ss[ss.length - 1], spread: ss[0].up ? r2((ss[ss.length - 1].up - ss[0].up) / ss[0].up * 100) : null };
  }).sort(by(o => -(o.spread || 0)));
}

/* ---------- جسر الأرباح: من صافي ربح السابقة إلى الحالية (مجموعه مطابق بالضبط) ---------- */
function fcBridge(P, PP) {
  const st = [{ k: 'إجمالي المبيعات', v: r2(P.gross - PP.gross) }, { k: 'الخصومات', v: -r2(P.disc - PP.disc) }, { k: 'المردودات', v: -r2(P.ret - PP.ret) }, { k: 'تكلفة البضاعة', v: -r2(P.cogs - PP.cogs) }, { k: 'التكاليف المباشرة', v: -r2(P.direct - PP.direct) }];
  for (const c of PF_CATS) { if (c.g === 'direct' || c.g === 'zakat') continue; if (pfGrpOfCat(c) !== 'op') continue; const d = r2((P.cats[c.k] || 0) - (PP.cats[c.k] || 0)); if (d) st.push({ k: c.t, v: -d, cat: c.k }); }
  // فئة «أخرى» قد تكون تشغيلية جزئياً: الفرق المتبقي من المصروفات التشغيلية
  const opIn = -r2(sum(st.filter(s => s.cat), 'v')), opD = r2(P.opex - PP.opex); if (Math.abs(r2(opD - opIn)) > 0.004) st.push({ k: 'مصروفات تشغيلية أخرى', v: -r2(opD - opIn) });
  st.push({ k: 'الإيرادات الأخرى', v: r2(P.otherRev - PP.otherRev) }, { k: 'المصروفات الأخرى', v: -r2(P.otherExp - PP.otherExp) }, { k: 'الزكاة', v: -r2(P.zakat - PP.zakat) });
  const steps = st.filter(s => Math.abs(s.v) > 0.004);
  // أثر الحجم وأثر الهامش على مجمل الربح: Δمجمل = Δصافي × هامش السابقة + صافي الحالية × Δالهامش
  const vol = r2((P.net - PP.net) * (PP.net ? (PP.gp / PP.net) : 0)), mar = r2(r2(P.gp - PP.gp) - vol);
  return { steps, vol, mar, check: r2(PP.np + sum(steps, 'v') - P.np) };
}

/* ---------- التحليل الذكي: ملاحظات مبنية على البيانات فقط ---------- */
function fcInsights(A, B, PR, lnk) {
  const out = [], P = A.P, PP = B.P, per = PR.prevLabel, pctS = c => c.p == null ? c.tag : (c.p > 0 ? '+' : '') + fmt(c.p, 1) + '%';
  const add = (sev, metric, text, ch, cause, href) => out.push({ sev, metric, text, ch, per, cause, href });
  const sn = fcChg(A.SL.net, B.SL.net), cn = fcChg(A.SL.n, B.SL.n), ca = fcChg(A.SL.avg, B.SL.avg);
  if (canX('fc_sales') && (A.SL.net || B.SL.net)) {
    if (sn.p != null && Math.abs(sn.p) >= 1) add(sn.d < 0 ? 'bad' : 'good', 'صافي المبيعات', `صافي المبيعات ${sn.d < 0 ? 'انخفض' : 'ارتفع'} بمقدار ${money(Math.abs(sn.d))} (${pctS(sn)}) مقارنة بـ${per}`, sn.d,
      cn.p != null || ca.p != null ? `عدد بيانات البيع ${A.SL.n} مقابل ${B.SL.n} (${pctS(cn)}) ومتوسط بيان البيع ${money(A.SL.avg)} مقابل ${money(B.SL.avg)} (${pctS(ca)})` : '', lnk({ tab: 'sales' }));
    else if (sn.tag === 'جديد') add('info', 'صافي المبيعات', `مبيعات بقيمة ${money(A.SL.net)} ولا توجد مبيعات في ${per}`, sn.d, '', lnk({ tab: 'sales' }));
    if (ca.p != null && ca.p <= -5) add('warn', 'متوسط قيمة بيان البيع', `متوسط قيمة بيان البيع انخفض من ${money(B.SL.avg)} إلى ${money(A.SL.avg)} (${pctS(ca)})`, ca.d, '', lnk({ tab: 'sales', dim: 'cust' }));
    const rr = A.SL.gross ? A.SL.ret / A.SL.gross * 100 : 0, prr = B.SL.gross ? B.SL.ret / B.SL.gross * 100 : 0, rc = fcChg(A.SL.ret, B.SL.ret);
    if (A.SL.ret > 0.004 && rc.d > 0.004 && rr > prr) {
      const top = fcDimSales(A, B, l => l.k === 'ret' ? l.itemId : null, k => ((item(k) || {}).name || k)).sort(by(r => r.net)).slice(0, 3).filter(r => r.net < 0);
      add('warn', 'مردودات المبيعات', `المرتجعات زادت إلى ${money(A.SL.ret)} (${pctS(rc)}) ونسبتها من المبيعات ${fmt(rr, 1)}% مقابل ${fmt(prr, 1)}%`, rc.d, top.length ? 'أكثر الأصناف إرجاعاً: ' + top.map(t => t.name + ' ' + money(-t.net)).join('، ') : '', lnk({ dr: 'ret' }));
    }
    const dr0 = A.SL.gross ? A.SL.disc / A.SL.gross * 100 : 0, pdr = B.SL.gross ? B.SL.disc / B.SL.gross * 100 : 0;
    if (A.SL.disc > 0.004 && dr0 - pdr >= 2) add('warn', 'الخصومات', `نسبة الخصومات من إجمالي المبيعات ارتفعت إلى ${fmt(dr0, 1)}% مقابل ${fmt(pdr, 1)}%`, r2(A.SL.disc - B.SL.disc), '', lnk({ dr: 'disc' }));
  }
  if (canX('fc_exp')) {
    const ec = fcChg(A.EX.total, B.EX.total);
    if (ec.p != null && ec.p >= 10) {
      const m = new Map(B.EA.map(a => [a.acc, a.v])), inc = A.EA.map(a => ({ ...a, d: r2(a.v - (m.get(a.acc) || 0)) })).filter(a => a.d > 0).sort(by(a => -a.d)).slice(0, 3);
      add('bad', 'المصروفات', `المصروفات ارتفعت بنسبة ${fmt(ec.p, 1)}% (${money(ec.d)}) مقارنة بـ${per}`, ec.d, inc.length ? 'أكبر الزيادات: ' + inc.map(a => a.name + ' +' + money(a.d)).join('، ') : '', lnk({ tab: 'exp' }));
    } else if (ec.p != null && ec.p <= -10) add('good', 'المصروفات', `المصروفات انخفضت بنسبة ${fmt(Math.abs(ec.p), 1)}% (${money(Math.abs(ec.d))})`, ec.d, '', lnk({ tab: 'exp' }));
    // حساب تجاوز متوسطه المعتاد (المعدل الشهري للفترة مقابل متوسط 6 أشهر سابقة)
    const days = daysBetween(A.F.from, A.F.to) + 1;
    for (const a of A.EA.slice().sort(by(a => -a.v)).slice(0, 25)) {
      if (a.v <= 0) continue; const h = fcAccAvg(a.acc, A.F.from, A.F.b); if (h.months < 3 || h.avg <= 0) continue;
      const rate = r2(a.v / days * 30.44);
      if (rate > h.avg * 1.25 && rate - h.avg >= 100) add('warn', a.name, `«${a.name}» تجاوز متوسطه الشهري المعتاد: المعدل الحالي ${money(rate)} شهرياً مقابل متوسط ${money(h.avg)} لآخر ${h.months} أشهر`, r2(rate - h.avg), 'المتوسط محسوب من دفتر الأستاذ للأشهر السابقة للفترة', lnk({ dr: 'acc:' + a.acc }));
    }
  }
  if (canX('fc_pur') && canX('fc_sales')) {
    const pc = fcChg(A.PU.net, B.PU.net);
    if (pc.p != null && pc.p >= 10 && (sn.p == null || pc.p - sn.p >= 10)) {
      const sf = fcStockFlow(A.F.from, A.F.to, A.F.b);
      add('warn', 'المشتريات', `المشتريات ارتفعت ${pctS(pc)} بينما صافي المبيعات ${pctS(sn)}`, pc.d, sf.chg > 0 ? `قيمة المخزون زادت خلال الفترة بمقدار ${money(sf.chg)} — الزيادة ذهبت للمخزون وليست خسارة` : `قيمة المخزون لم تزد (${money(sf.chg)})`, lnk({ tab: 'pur' }));
    }
  }
  if (canX('fc_cost')) {
    const gs = fcDimSales(A, B, l => l.dept || null, k => k);
    for (const g of gs) {
      if (!(g.net > 0 && g.pnet > 0) || g.net < Math.max(500, A.SL.net * 0.03)) continue;
      if (g.pgpm - g.gpm >= 3) {
        const ln = A.R.lines.filter(l => l.dept === g.key && l.k === 'inv'), pl = B.R.lines.filter(l => l.dept === g.key && l.k === 'inv');
        const u = (L2, f) => { const q = sum(L2, 'qty'); return q ? sum(L2, f) / q : 0; }, upr = u(ln, 'net'), pupr = u(pl, 'net'), uc = u(ln, 'cost'), puc = u(pl, 'cost');
        add('warn', 'هامش ' + g.key, `هامش مجمل ربح «${g.key}» تراجع من ${fmt(g.pgpm, 1)}% إلى ${fmt(g.gpm, 1)}%`, r2(g.gpm - g.pgpm),
          puc && pupr ? `متوسط سعر بيع الوحدة ${fmt(upr)} مقابل ${fmt(pupr)} (${pctS(fcChg(upr, pupr))})، ومتوسط تكلفتها ${fmt(uc)} مقابل ${fmt(puc)} (${pctS(fcChg(uc, puc))})` : '', lnk({ tab: 'sales', dim: 'dept' }));
      }
    }
    const gm = r2(P.gpm - PP.gpm); if (PP.net && P.net && gm <= -3) add('warn', 'هامش مجمل الربح', `هامش مجمل الربح الإجمالي تراجع ${fmt(Math.abs(gm), 1)} نقطة (من ${fmt(PP.gpm, 1)}% إلى ${fmt(P.gpm, 1)}%)`, gm, '', lnk({ tab: 'profit' }));
  }
  if (canX('fc_profit')) {
    const nc = fcChg(P.np, PP.np);
    if (nc.d > 0.004 && sn.d < -0.004) { const B2 = fcBridge(P, PP), pos = B2.steps.filter(s => s.v > 0).sort(by(s => -s.v)).slice(0, 3); add('good', 'صافي الربح', `صافي الربح تحسّن ${money(nc.d)} رغم انخفاض المبيعات`, nc.d, pos.length ? 'أكبر المساهمين: ' + pos.map(s => s.k + ' +' + money(s.v)).join('، ') : '', lnk({ tab: 'profit' })); }
    else if (nc.p != null && Math.abs(nc.d) > 0.004) { const B2 = fcBridge(P, PP), top = B2.steps.slice().sort(by(s => nc.d < 0 ? s.v : -s.v)).slice(0, 3).filter(s => nc.d < 0 ? s.v < 0 : s.v > 0); add(nc.d < 0 ? 'bad' : 'good', 'صافي الربح', `صافي الربح ${nc.d < 0 ? 'انخفض' : 'ارتفع'} ${money(Math.abs(nc.d))} (${pctS(nc)})`, nc.d, top.length ? 'الأثر الأكبر: ' + top.map(s => s.k + ' ' + (s.v > 0 ? '+' : '') + money(s.v)).join('، ') : '', lnk({ tab: 'profit' })); }
  }
  return out;
}
