/* =====================================================================
   المحاسبة بالقيد المزدوج + دفتر حركات المخزون + الرولات
   ===================================================================== */

/* ---------- دليل الحسابات ---------- */
const ACC_TYPES = { A: 'أصول', L: 'خصوم', E: 'حقوق ملكية', R: 'إيرادات', X: 'مصروفات' };
function ensureBranchCash(b, idx) {
  b.cashAcc = b.cashAcc || (L('cashGroup') + String(idx + 1).padStart(4, '0'));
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
function postJE({ date, memo, ref, refType, refId, branch, lines, manual, projectId, cc }) {
  // الأبعاد على كل سطر: الفرع (= المستودع)، مركز التكلفة، المشروع
  lines = lines.filter(l => r2(l.dr) || r2(l.cr) || l.mv || l.rest).map(l => ({ ...l, dr: r2(l.dr), cr: r2(l.cr), branch: l.branch || branch || '', cc: l.cc || cc || '', projectId: l.projectId || projectId || '' }));
  if (!lines.length) return null;
  if (isLocked(date || today())) { logAct('ترحيل مرفوض (فترة مقفلة)', (memo || '') + ' بتاريخ ' + (date || today())); throw new Error('الفترة مقفلة حتى ' + S.settings.lockTo + ' — ما ينفع ترحيل قيد بتاريخ ' + (date || today())); }
  for (const l of lines) if (!acc(l.acc)) throw new Error('حساب غير موجود: ' + l.acc);
  const d = r2(sum(lines, 'dr')), c = r2(sum(lines, 'cr')), diff = r3(d - c);
  if (Math.abs(diff) > 0.001) {
    if (Math.abs(diff) > 0.05 * Math.max(1, lines.length)) throw new Error('القيد غير متوازن: مدين ' + fmt(d) + ' / دائن ' + fmt(c));
    const last = lines[lines.length - 1];
    if (last.cr) last.cr = r2(last.cr + diff); else last.dr = r2(last.dr - diff);
  }
  const je = { id: uid(), no: nextNo('JE', 6), date: date || today(), time: nowTime(), at: new Date().toISOString(), memo: memo || '', ref: ref || '', refType: refType || '', refId: refId || '', branch: branch || '', lines, manual: !!manual, projectId: projectId || '', cc: cc || '', by: (me() || {}).name || 'النظام' };
  S.journals.push(je);
  return je;
}
/** عكس قيد (الإلغاء لا يحذف شيء) */
function reverseJE(jeId, memo) {
  const je = S.journals.find(j => j.id === jeId);
  if (!je || je.reversedBy) return null;
  const rev = postJE({ date: today(), memo: memo || ('عكس القيد ' + je.no), ref: je.ref, refType: je.refType, refId: je.refId, branch: je.branch, projectId: je.projectId,
    cc: je.cc, lines: je.lines.map(l => ({ ...l, dr: l.cr, cr: l.dr })) });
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
function trialBalance({ from, to, branch, cc, projectId, noClose } = {}) {
  const map = {};
  for (const j of S.journals) {
    if (to && j.date > to) continue;
    if (noClose && j.refType === 'yclose') continue; // قيد إقفال السنة لا يدخل قائمة الدخل
    for (const l of j.lines) {
      if (branch && (l.branch || j.branch) !== branch) continue;
      if (cc && (l.cc || j.cc || '') !== cc) continue;
      if (projectId && (l.projectId || j.projectId || '') !== projectId) continue;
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
  const tb = trialBalance({ to, branch, from, noClose: true });
  const flow = a => { const x = tb.find(t => t.acc === a); return x ? r2(x.dr - x.cr) : 0; };
  const typeOf = code => (acc(code) || {}).type;
  const pf = p => r2(sum(tb.filter(t => t.acc.startsWith(p)), t => t.dr - t.cr));
  const sales = -pf('41'), services = -pf('42'), returns = pf('44'), other = r2(-pf('43') - pf('8'));
  const netSales = r2(sales + services - returns);
  const cogs = pf('5');
  const gross = r2(netSales - cogs);
  const expenses = tb.filter(t => /^[67]/.test(t.acc) && typeOf(t.acc) === 'X').map(t => ({ acc: t.acc, name: accName(t.acc), amount: r2(t.dr - t.cr) })).filter(e => e.amount);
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
    else if (ty !== 'O') pnl -= bal(t);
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
const DEPTS = ['موكيت سادة', 'موكيت سجاد', 'قطع سجاد', 'فينيل (مشمع)', 'الإنجيلة الصناعية', 'بلاطات الموكيت', 'سجاد المساجد', 'مصليات', 'المشاريع', 'لباد وبراويز', 'خدمات التركيب'];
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
/** وضع التكلفة في الخادم: مستخدم سحابي لا يرى التكلفة — يرحّل بدون أرقام تكلفة والخادم يحسبها ويعبّئ قيودها */
const costMode = () => typeof Cloud !== 'undefined' && Cloud.on && !canCost();
/** سطور قيد تكلفة من الحركات: [[حساب، حركة]] ← للمخوّل مبالغ، ولغيره قالب يعبّئه الخادم (mv + الجانب) */
function mvLines(pairs, side) {
  const g = {}; for (const [a, m] of pairs) if (a && m) (g[a] = g[a] || []).push(m);
  return Object.entries(g).map(([acc, ms]) => costMode() ? { acc, s: side, mv: ms.map(m => m.id), dr: 0, cr: 0 } : { acc, [side]: r2(sum(ms, m => Math.abs(mval(m)))) }).filter(l => l.mv || l[side]);
}
/** قيمة الحركة: الكمية × التكلفة + تعديل قيمة (إعادة تقييم بدون كمية) */
const mval = m => m.qty * (m.cost || 0) + (m.val || 0);
function addMove({ date, itemId, branch, qty, cost, rollId, refType, refId, refNo, note, projectId, val, li, pc, pval, rev, src }) {
  const m = { id: uid(), date: date || today(), at: new Date().toISOString(), itemId, branch, qty: r3(qty), cost: r2(cost ?? (item(itemId) || {}).cost ?? 0), rollId: rollId || '', refType: refType || '', refId: refId || '', refNo: refNo || '', note: note || '', projectId: projectId || '' };
  if (val) m.val = r2(val);
  // مفاتيح محرك التكلفة في الخادم: رقم السطر، سعر الشراء، الحركة الأصلية للإلغاء، سطر البيع الأصلي للمرتجع
  if (li != null) m.li = li; if (pc != null) m.pc = r2(pc); if (pval != null) m.pval = r2(pval); if (rev) m.rev = rev; if (src) m.src = { id: src.id, i: src.i };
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
  const it = item(itemId); if (!it || costMode()) return;   // من لا يرى التكلفة: المتوسط يُحسب في الخادم
  const q = stockQty(itemId);
  const prevQ = Math.max(0, q), totalQ = prevQ + inQty;
  it.cost = totalQ > 0 ? r2((prevQ * (it.cost || 0) + inQty * inCost) / totalQ) : r2(inCost);
  it.lastCost = r2(inCost);
}
/** اقتراح أنسب رول: الأصغر الذي يكفي ويبقى منه صفر أو ≥ أقل قص */
function suggestRoll(itemId, branch, qty, exclude = {}, o = {}) {
  const base = rollsOf(itemId, branch).filter(r => rollFree(r, o.partner));
  if (o.lot) { const s = pickRoll(base.filter(r => r.lot === o.lot), qty, exclude); if (s) return s; }
  return pickRoll(base, qty, exclude);
}
function pickRoll(base, qty, exclude) {
  const min = S.settings.minCut;
  const rs = base.map(r => ({ ...r, rem: r3(r.rem - (exclude[r.id] || 0)) })).filter(r => r.rem >= qty - 0.0001);
  if (!rs.length) return null;
  const exact = rs.filter(r => Math.abs(r.rem - qty) < 0.001);
  if (exact.length) return { roll: exact[0], leftover: 0, warn: false };
  const good = rs.filter(r => r.rem - qty >= min).sort(by(r => r.rem));
  if (good.length) return { roll: good[0], leftover: r3(good[0].rem - qty), warn: false };
  const any = rs.sort(by(r => r.rem))[0];
  return { roll: any, leftover: r3(any.rem - qty), warn: true };
}
