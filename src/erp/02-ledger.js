/* =====================================================================
   المحاسبة بالقيد المزدوج + دفتر حركات المخزون + الرولات
   ===================================================================== */

/* ---------- دليل الحسابات ---------- */
const ACC_TYPES = { A: 'أصول', L: 'خصوم', E: 'حقوق ملكية', R: 'إيرادات', X: 'مصروفات' };
function baseChart() {
  const A = [
    ['1', 'الأصول', 'A', 1], ['11', 'الأصول المتداولة', 'A', 1], ['1101', 'الصناديق', 'A', 1], ['1102', 'البنوك', 'A', 1],
    ['110201', 'البنك', 'A'], ['110202', 'مدى (نقاط البيع)', 'A'], ['1104', 'العملاء', 'A'], ['1105', 'شركات التقسيط (تابي / تمارا)', 'A'],
    ['1106', 'سلف الموظفين', 'A'], ['1107', 'العهد', 'A'], ['1108', 'ضريبة القيمة المضافة - المدخلات', 'A'],
    ['12', 'المخزون', 'A', 1], ['1201', 'المخزون', 'A'],
    ['13', 'الأصول الثابتة', 'A', 1], ['1301', 'الأثاث والتجهيزات', 'A'], ['1302', 'السيارات', 'A'], ['1303', 'الأجهزة والمعدات', 'A'], ['1304', 'الديكورات والتحسينات', 'A'], ['1309', 'مجمع الإهلاك', 'A'],
    ['2', 'الخصوم', 'L', 1], ['21', 'الخصوم المتداولة', 'L', 1], ['2101', 'الموردون', 'L'], ['2102', 'بضاعة مستلمة لم تفوتر', 'L'],
    ['2103', 'ضريبة القيمة المضافة - المخرجات', 'L'], ['2104', 'الرواتب المستحقة', 'L'], ['2105', 'القروض', 'L'],
    ['3', 'حقوق الملكية', 'E', 1], ['3101', 'رأس المال', 'E'], ['3102', 'جاري المالك', 'E'], ['3103', 'الأرباح المبقاة', 'E'], ['3104', 'الأرصدة الافتتاحية', 'E'],
    ['4', 'الإيرادات', 'R', 1], ['4101', 'المبيعات', 'R'], ['4102', 'إيراد الخدمات (التركيب)', 'R'], ['4103', 'مرتجعات المبيعات', 'R'], ['4104', 'إيرادات أخرى', 'R'],
    ['5', 'تكلفة المبيعات', 'X', 1], ['5101', 'تكلفة المبيعات', 'X'], ['5102', 'فروقات المخزون', 'X'],
    ['6', 'المصروفات', 'X', 1], ['6101', 'الرواتب والأجور', 'X'], ['6102', 'الإيجارات', 'X'], ['6103', 'الكهرباء والمياه', 'X'], ['6104', 'الاتصالات والإنترنت', 'X'],
    ['6105', 'الصيانة', 'X'], ['6106', 'النقل والمحروقات', 'X'], ['6107', 'التسويق والإعلان', 'X'], ['6108', 'القرطاسية والمستلزمات', 'X'],
    ['6109', 'الرسوم الحكومية', 'X'], ['6110', 'مصروف الإهلاك', 'X'], ['6111', 'العمولات البنكية', 'X'], ['6112', 'الضيافة والنظافة', 'X'],
    ['6113', 'العمل الإضافي والبدلات', 'X'], ['6114', 'أجور التركيب الخارجية', 'X'], ['6198', 'فروقات الصندوق', 'X'], ['6199', 'مصروفات متنوعة', 'X']
  ];
  return A.map(([code, name, type, group]) => ({ code, name, type, group: !!group }));
}
function ensureBranchCash(b, idx) {
  b.cashAcc = b.cashAcc || ('1101' + String(idx + 1).padStart(2, '0'));
  if (!S.accounts.find(a => a.code === b.cashAcc)) S.accounts.push({ code: b.cashAcc, name: 'صندوق ' + b.name, type: 'A' });
}
const acc = code => S.accounts.find(a => a.code === code);
const accName = code => { const a = acc(code); return a ? a.name : code; };
const postable = () => S.accounts.filter(a => !a.group).sort(by(a => a.code));
const accLabel = code => code + ' - ' + accName(code);

/* ---------- القيود ---------- */
/**
 * ترحيل قيد: lines = [{acc, dr, cr, memo, party, partyType, branch}]
 * يتحقق من التوازن، ويسوّي فرق التقريب (> 0.001) في آخر سطر.
 */
function postJE({ date, memo, ref, refType, refId, branch, lines, manual, projectId }) {
  lines = lines.filter(l => r2(l.dr) || r2(l.cr)).map(l => ({ ...l, dr: r2(l.dr), cr: r2(l.cr) }));
  if (!lines.length) return null;
  for (const l of lines) if (!acc(l.acc)) throw new Error('حساب غير موجود: ' + l.acc);
  const d = r2(sum(lines, 'dr')), c = r2(sum(lines, 'cr')), diff = r3(d - c);
  if (Math.abs(diff) > 0.001) {
    if (Math.abs(diff) > 0.05 * Math.max(1, lines.length)) throw new Error('القيد غير متوازن: مدين ' + fmt(d) + ' / دائن ' + fmt(c));
    const last = lines[lines.length - 1];
    if (last.cr) last.cr = r2(last.cr + diff); else last.dr = r2(last.dr - diff);
  }
  const je = { id: uid(), no: nextNo('JE', 6), date: date || today(), time: nowTime(), at: new Date().toISOString(), memo: memo || '', ref: ref || '', refType: refType || '', refId: refId || '', branch: branch || '', lines, manual: !!manual, projectId: projectId || '', by: (me() || {}).name || 'النظام' };
  S.journals.push(je);
  return je;
}
/** عكس قيد (الإلغاء لا يحذف شيء) */
function reverseJE(jeId, memo) {
  const je = S.journals.find(j => j.id === jeId);
  if (!je || je.reversedBy) return null;
  const rev = postJE({ date: today(), memo: memo || ('عكس القيد ' + je.no), ref: je.ref, refType: je.refType, refId: je.refId, branch: je.branch, projectId: je.projectId,
    lines: je.lines.map(l => ({ ...l, dr: l.cr, cr: l.dr })) });
  if (rev) { rev.reversalOf = je.id; je.reversedBy = rev.id; }
  return rev;
}
/** رصيد حساب (مدين - دائن) مع فلاتر */
function accBalance(code, { from, to, branch, party, prefix } = {}) {
  let d = 0, c = 0;
  for (const j of S.journals) {
    if (from && j.date < from) continue; if (to && j.date > to) continue;
    for (const l of j.lines) {
      if (prefix ? !l.acc.startsWith(code) : l.acc !== code) continue;
      if (branch && (l.branch || j.branch) !== branch) continue;
      if (party && l.party !== party) continue;
      d += l.dr; c += l.cr;
    }
  }
  return r2(d - c);
}
function trialBalance({ from, to, branch } = {}) {
  const map = {};
  for (const j of S.journals) {
    if (to && j.date > to) continue;
    for (const l of j.lines) {
      if (branch && (l.branch || j.branch) !== branch) continue;
      const m = map[l.acc] || (map[l.acc] = { acc: l.acc, odr: 0, ocr: 0, dr: 0, cr: 0 });
      if (from && j.date < from) { m.odr += l.dr; m.ocr += l.cr; } else { m.dr += l.dr; m.cr += l.cr; }
    }
  }
  return Object.values(map).sort(by(x => x.acc)).map(m => {
    const net = r2(m.odr + m.dr - m.ocr - m.cr);
    return { ...m, odr: r2(m.odr), ocr: r2(m.ocr), dr: r2(m.dr), cr: r2(m.cr), bdr: net > 0 ? net : 0, bcr: net < 0 ? -net : 0 };
  });
}
/** قائمة الدخل */
function incomeStatement({ from, to, branch } = {}) {
  const tb = trialBalance({ to, branch, from });
  const flow = a => { const x = tb.find(t => t.acc === a); return x ? r2(x.dr - x.cr) : 0; };
  const typeOf = code => (acc(code) || {}).type;
  const sales = -flow('4101'), services = -flow('4102'), returns = flow('4103'), other = -flow('4104');
  const netSales = r2(sales + services - returns);
  const cogs = r2(flow('5101') + flow('5102'));
  const gross = r2(netSales - cogs);
  const expenses = tb.filter(t => t.acc.startsWith('6') && typeOf(t.acc) === 'X').map(t => ({ acc: t.acc, name: accName(t.acc), amount: r2(t.dr - t.cr) })).filter(e => e.amount);
  const totalExp = r2(sum(expenses, 'amount'));
  return { sales, services, returns, other, netSales, cogs, gross, expenses, totalExp, net: r2(gross - totalExp + other), margin: netSales ? r2(gross / netSales * 100) : 0 };
}
/** الميزانية (المركز المالي) */
function balanceSheet({ to, branch } = {}) {
  const tb = trialBalance({ to, branch });
  const bal = t => r2(t.odr + t.dr - t.ocr - t.cr);
  const rows = { A: [], L: [], E: [] }; let pnl = 0;
  for (const t of tb) {
    const ty = (acc(t.acc) || {}).type;
    if (ty === 'A') rows.A.push({ acc: t.acc, name: accName(t.acc), amount: bal(t) });
    else if (ty === 'L') rows.L.push({ acc: t.acc, name: accName(t.acc), amount: -bal(t) });
    else if (ty === 'E') rows.E.push({ acc: t.acc, name: accName(t.acc), amount: -bal(t) });
    else pnl -= bal(t);
  }
  pnl = r2(pnl);
  rows.E.push({ acc: '—', name: 'صافي ربح / خسارة الفترة', amount: pnl });
  const tA = r2(sum(rows.A, 'amount')), tL = r2(sum(rows.L, 'amount')), tE = r2(sum(rows.E, 'amount'));
  return { ...rows, tA, tL, tE, balanced: Math.abs(r2(tA - tL - tE)) < 0.01 };
}
function checkBalanced() {
  const tb = trialBalance();
  const d = r2(sum(tb, 'dr') + sum(tb, 'odr')), c = r2(sum(tb, 'cr') + sum(tb, 'ocr'));
  const bs = balanceSheet();
  return { tbOk: Math.abs(d - c) < 0.01, d, c, bsOk: bs.balanced, bs };
}

/* ---------- المخزون: الرصيد من دفتر الحركات فقط ---------- */
const UNITS = ['م طولي', 'قطعة', 'م²', 'كرتون', 'خدمة'];
const DEPTS = ['موكيت سادة', 'موكيت سجاد', 'قطع سجاد', 'فينيل (مشمع)', 'الإنجيلة الصناعية', 'بلاطات الموكيت', 'سجاد المساجد', 'المشاريع', 'لباد وبراويز', 'خدمات التركيب'];
const item = id => S.items.find(i => i.id === id);
const itemByCode = code => S.items.find(i => String(i.code) === String(code).trim());
const isRollItem = it => !!it && it.unit === 'م طولي' && !it.noRolls;
const isStock = it => it && it.unit !== 'خدمة';
function stockQty(itemId, branch, asOf) {
  let q = 0;
  for (const m of S.moves) if (m.itemId === itemId && (!branch || m.branch === branch) && (!asOf || m.date <= asOf)) q += m.qty;
  return r3(q);
}
function stockMap(branch) {
  const map = {};
  for (const m of S.moves) if (!branch || m.branch === branch) map[m.itemId] = r3((map[m.itemId] || 0) + m.qty);
  return map;
}
const roll = id => S.rolls.find(r => r.id === id);
function rollRemaining(rollId) { let q = 0; for (const m of S.moves) if (m.rollId === rollId) q += m.qty; return r3(q); }
function rollsOf(itemId, branch) {
  return S.rolls.filter(r => r.itemId === itemId && (!branch || r.branch === branch)).map(r => ({ ...r, rem: rollRemaining(r.id) })).filter(r => r.rem > 0.0001);
}
function addMove({ date, itemId, branch, qty, cost, rollId, refType, refId, refNo, note, projectId }) {
  const m = { id: uid(), date: date || today(), at: new Date().toISOString(), itemId, branch, qty: r3(qty), cost: r2(cost ?? (item(itemId) || {}).cost ?? 0), rollId: rollId || '', refType: refType || '', refId: refId || '', refNo: refNo || '', note: note || '', projectId: projectId || '' };
  S.moves.push(m);
  return m;
}
function newRoll(itemId, branch, len, no) {
  const it = item(itemId);
  const r = { id: uid(), no: no || nextNo('R' + (it ? it.code : ''), 3), itemId, branch, origLen: r3(len), at: today() };
  S.rolls.push(r);
  return r;
}
/** تحديث التكلفة بالمتوسط المرجّح مع كل استلام */
function updateAvgCost(itemId, inQty, inCost) {
  const it = item(itemId); if (!it) return;
  const q = stockQty(itemId);
  const prevQ = Math.max(0, q), totalQ = prevQ + inQty;
  it.cost = totalQ > 0 ? r2((prevQ * (it.cost || 0) + inQty * inCost) / totalQ) : r2(inCost);
  it.lastCost = r2(inCost);
}
/** اقتراح أنسب رول: الأصغر الذي يكفي ويبقى منه صفر أو ≥ أقل قص */
function suggestRoll(itemId, branch, qty, exclude = {}) {
  const min = S.settings.minCut;
  const rs = rollsOf(itemId, branch).map(r => ({ ...r, rem: r3(r.rem - (exclude[r.id] || 0)) })).filter(r => r.rem >= qty - 0.0001);
  if (!rs.length) return null;
  const exact = rs.filter(r => Math.abs(r.rem - qty) < 0.001);
  if (exact.length) return { roll: exact[0], leftover: 0, warn: false };
  const good = rs.filter(r => r.rem - qty >= min).sort(by(r => r.rem));
  if (good.length) return { roll: good[0], leftover: r3(good[0].rem - qty), warn: false };
  const any = rs.sort(by(r => r.rem))[0];
  return { roll: any, leftover: r3(any.rem - qty), warn: true };
}
