/* ===================== المرحلة 5 (ب): التحليلية والإدارية، الإقفالات، التكاليف الإضافية، إقفال السنة ===================== */

/* ---------- التكاليف الإضافية للشراء (شحن، جمارك، تخليص) ---------- */
/** توزيع مبلغ على سطور سند استلام حسب القيمة أو الكمية؛ الموجود يرفع التكلفة والمُباع يروح للتكلفة */
function landedCost(g, { amount, basis = 'value', credit, partner, memo, date }) {
  amount = r2(num(amount)); if (amount <= 0) throw new Error('أدخل المبلغ');
  if (!g || g.type !== 'grn' || !live(g)) throw new Error('اختر سند استلام مرحّل');
  const ls = g.lines.filter(l => isStock(item(l.itemId)));
  const w = ls.map(l => basis === 'qty' ? num(l.qty) : num(l.qty) * num(l.cost ?? l.price)), W = sum(w) || 1;
  const snap = { j: S.journals.length, m: S.moves.length, cost: S.items.map(i => [i, i.cost]) };
  try {
    const dr = [], alloc = []; let used = 0;
    ls.forEach((l, i) => {
      const it = item(l.itemId), part = i < ls.length - 1 ? r2(amount * w[i] / W) : r2(amount - used); used = r2(used + part);
      const q = stockQty(it.id), onHand = Math.max(0, Math.min(num(l.qty), q)), pOn = r2(part * (num(l.qty) ? onHand / num(l.qty) : 0)), pSold = r2(part - pOn);
      if (pOn) {
        it.cost = r2(num(it.cost) + pOn / q);
        const byB = {}; for (const m of S.moves) if (m.itemId === it.id) byB[m.branch] = (byB[m.branch] || 0) + m.qty;
        const bs = Object.entries(byB).filter(([, x]) => x > 0.0001), tq = sum(bs, x => x[1]); let u = 0;
        bs.forEach(([b, x], k) => { const v = k < bs.length - 1 ? r2(pOn * x / tq) : r2(pOn - u); u += v; if (v) addMove({ date: date || today(), itemId: it.id, branch: b, qty: 0, cost: 0, val: v, refType: 'landed', refId: g.id, refNo: g.no, note: 'تكاليف إضافية' }); });
        dr.push([DL(it.dept, 'inv'), pOn]);
      }
      if (pSold) dr.push([DL(it.dept, 'cogs'), pSold]);
      alloc.push({ itemId: it.id, part, pOn, pSold });
    });
    const j = postJE({ date: date || today(), memo: 'تكاليف إضافية على ' + g.no + (memo ? ' — ' + memo : ''), ref: g.no, refType: 'landed', refId: g.id, branch: g.branch, lines: [...byAcc(dr, 'dr'), { acc: credit, cr: amount, party: partner || undefined }] });
    (g.landed = g.landed || []).push({ id: uid(), date: date || today(), amount, basis, credit, partner: partner || '', memo: memo || '', jeId: j.id, alloc, by: (me() || {}).name });
    logAct('تكاليف إضافية للشراء', g.no + ': ' + money(amount));
    return j;
  } catch (e) { S.journals.length = snap.j; S.moves.length = snap.m; for (const [i, c] of snap.cost) i.cost = c; throw e; }
}
async function landedDialog(g) {
  const sp = S.suppliers.filter(s => s.active !== false);
  const r = await modal('تكاليف إضافية على ' + g.no, `<p class="muted small">شحن، جمارك، تخليص… تتوزع على أصناف السند. الجزء الموجود في المخزون يرفع تكلفته، والمُباع يروح لتكلفة المبيعات.</p>
    <div class="form-grid">${fld('المبلغ (قبل الضريبة)', '<input id="lc-a" type="number" step="0.01" min="0">')}${fld('أساس التوزيع', `<select id="lc-b">${opt('value', 'حسب القيمة')}${opt('qty', 'حسب الكمية/الأمتار')}</select>`)}
    ${fld('الجهة', `<select id="lc-c">${opt('ap', 'مورد (آجل)')}${postable().filter(a => isCashAcc(a.code)).map(a => opt(a.code, a.code + ' ' + a.name)).join('')}</select>`)}${fld('المورد (شركة الشحن/المخلّص)', `<select id="lc-p">${opt('', '— اختر —')}${sp.map(s => opt(s.id, s.name)).join('')}</select>`)}${fld('البيان', '<input id="lc-m" placeholder="مثال: شحن بحري">')}</div>`, {
    actions: [{ label: 'ترحيل', cls: 'primary', onClick: ov => { const c = $('#lc-c', ov).value, p = $('#lc-p', ov).value; if (c === 'ap' && !p) throw new Error('اختر المورد'); return landedCost(g, { amount: $('#lc-a', ov).value, basis: $('#lc-b', ov).value, credit: c === 'ap' ? L('ap') : c, partner: c === 'ap' ? p : '', memo: $('#lc-m', ov).value.trim() }); } }, { label: 'إلغاء', value: null }]
  });
  if (r) { commit(); toast('رُحّلت التكاليف الإضافية — القيد ' + r.no); }
  return r;
}
R('p-landed', 'المشتريات', 'التكاليف الإضافية للشراء وتوزيعها', F => {
  const rows = [];
  for (const g of docsOf('grn', d => live(d) && (d.landed || []).length && inB(d.branch, F))) for (const x of g.landed.filter(x => inP(x.date, F))) for (const a of x.alloc) rows.push({ grn: g.no, date: x.date, memo: x.memo, basis: x.basis === 'qty' ? 'الكمية' : 'القيمة', by: (supp(x.partner) || {}).name || accLabel(x.credit), name: itemLbl(item(a.itemId) || {}), part: a.part, on: a.pOn, sold: a.pSold });
  return { kpis: [{ t: 'إجمالي التكاليف الإضافية', v: money(sum(rows, 'part')) }], cols: [C('grn', 'سند الاستلام'), C('date', 'التاريخ'), C('memo', 'البيان'), C('by', 'الجهة'), C('basis', 'الأساس'), C('name', 'الصنف'), C('part', 'نصيبه', 'money'), C('on', 'على المخزون', 'money'), C('sold', 'على التكلفة (مُباع)', 'money')], rows, total: { part: r2(sum(rows, 'part')), on: r2(sum(rows, 'on')), sold: r2(sum(rows, 'sold')) }, note: 'التوزيع حسب القيمة أو الكمية. تضاف من شاشة سند الاستلام ← «تكاليف إضافية».' };
}, { cost: 1 });

/* ---------- إقفال السنة ---------- */
function yearClosePreview(y) {
  const tb = trialBalance({ from: y + '-01-01', to: y + '-12-31', noClose: true });
  const ls = tb.filter(t => ['R', 'X'].includes((acc(t.acc) || {}).type)).map(t => ({ acc: t.acc, net: r2(t.dr - t.cr) })).filter(x => x.net);
  return { ls, result: r2(-sum(ls, 'net')) };
}
function closeYear(y) {
  if (!['owner'].includes((me() || {}).role)) throw new Error('إقفال السنة للمالك فقط');
  if (y >= yearOf(today())) throw new Error('ما تنقفل السنة قبل ما تخلص');
  if (S.journals.some(j => j.refType === 'yclose' && j.ref === 'YC-' + y && !j.reversedBy && !j.reversalOf)) throw new Error('سنة ' + y + ' مقفلة مسبقاً');
  const { ls, result } = yearClosePreview(y); if (!ls.length) throw new Error('ما فيه إيرادات أو مصروفات في ' + y);
  const date = y + '-12-31', res = L('yearResult'), ret = L('retained');
  const lines = ls.map(x => x.net > 0 ? { acc: x.acc, cr: x.net } : { acc: x.acc, dr: -x.net });
  lines.push(result >= 0 ? { acc: res, cr: result } : { acc: res, dr: -result });
  const j1 = postJE({ date, memo: 'إقفال الإيرادات والمصروفات لسنة ' + y + ' في نتيجة السنة', ref: 'YC-' + y, refType: 'yclose', lines });
  const j2 = postJE({ date, memo: 'ترحيل نتيجة سنة ' + y + ' للأرباح المرحلة', ref: 'YC-' + y, refType: 'yclose', lines: result >= 0 ? [{ acc: res, dr: result }, { acc: ret, cr: result }] : [{ acc: ret, dr: -result }, { acc: res, cr: -result }] });
  logAct('إقفال السنة', y + ': ' + money(result));
  return { j1, j2, result };
}

/* ---------- لوحة المخزون والتحليلية ---------- */
R('i-dash', 'المخزون', 'لوحة المخزون الإدارية', F => {
  const to = F.to || today(), from = F.from || addDays(to, -364), bm = balMap(F), op = balMap(F, addDays(from, -1)), om = outMap(F, from, to);
  const val = r2(sum(Object.values(bm), 'v')), avg = (val + r2(sum(Object.values(op), 'v'))) / 2, cogs = r2(sum(Object.values(om), 'v'));
  const turn = avg > 0 ? cogs / avg : 0, days = daysBetween(from, to) + 1;
  const low = S.items.filter(i => isStock(i) && num(i.minQty) > 0 && stockQty(i.id, F.b || undefined) < num(i.minQty)).length;
  const lim = addDays(to, -(num(S.settings.staleDays) || 180)), last = {}; for (const m of S.moves) if (m.qty < 0 && SALE_OUT.includes(m.refType) && (!last[m.itemId] || m.date > last[m.itemId])) last[m.itemId] = m.date;
  const stale = S.items.filter(i => isStock(i) && (bm[i.id] || {}).q > 0 && (!last[i.id] || last[i.id] < lim)), staleV = r2(sum(stale, i => bm[i.id].v));
  const rows = DEPTS.map(dp => { const its = S.items.filter(i => i.dept === dp && isStock(i)); const v = r2(sum(its, i => (bm[i.id] || {}).v || 0)), c = r2(sum(its, i => (om[i.id] || {}).v || 0)), a = r2(sum(its, i => (((bm[i.id] || {}).v || 0) + ((op[i.id] || {}).v || 0)) / 2)); return { dept: dp, v, share: val ? r2(v / val * 100) : 0, turn: a > 0 ? r2(c / a) : 0, dio: c > 0 ? r2(a / c * days) : '' }; }).filter(r => r.v || r.turn);
  return { kpis: [{ t: 'قيمة المخزون', v: money(val) }, { t: 'الدوران', v: fmt(turn, 2) + ' مرة' }, { t: 'أيام البقاء', v: turn ? fmt(days / turn, 0) : '—' }, { t: 'تحت الحد', v: low, cls: low ? 'warn' : 'ok' }, { t: 'الراكد', v: money(staleV), cls: staleV ? 'warn' : 'ok' }], cols: [C('dept', 'المجموعة'), C('v', 'القيمة', 'money'), C('share', 'الحصة %', 'num'), C('turn', 'الدوران', 'num'), C('dio', 'أيام البقاء', 'num')], rows, total: { v: val }, note: 'الدوران = تكلفة الصادر بالبيع ÷ متوسط المخزون (أول + آخر ÷ 2) للفترة (افتراضي آخر 12 شهر). الراكد: لم يُبع منذ ' + (S.settings.staleDays || 180) + ' يوم.' };
}, { cost: 1 });
R('x-abc', 'لوحة المدير العام', 'تحليل ABC للأصناف', F => {
  const rows = abcClass(F, F.opt === 'p' ? 'p' : 'v').filter(r => r.v > 0).map((r, i) => ({ rk: i + 1, cls: r.cls, code: r.it.code, name: r.it.name, dept: r.it.dept, v: r.v, cum: r.cum }));
  const k = c => rows.filter(r => r.cls === c);
  return { kpis: ['A', 'B', 'C'].map(c => ({ t: 'فئة ' + c + ' (' + k(c).length + ' صنف)', v: money(sum(k(c), 'v')) })), cols: [C('rk', '#', 'num'), C('cls', 'الفئة'), C('code', 'الرقم'), C('name', 'الصنف'), C('dept', 'المجموعة'), C('v', F.opt === 'p' ? 'مجمل الربح' : 'قيمة الصرف', 'money'), C('cum', 'النسبة التراكمية %', 'num')], rows, note: 'A = أعلى 80% من ' + (F.opt === 'p' ? 'الربح' : 'قيمة الصرف بالتكلفة') + '، B الـ15% التالية، C الباقي. آخر 12 شهر حتى التاريخ.' };
}, { f: ['opt'], opts: ['الأساس', [['v', 'قيمة الصرف'], ['p', 'مجمل الربح']]], cost: 1 });
R('x-xyz', 'لوحة المدير العام', 'تحليل XYZ (ثبات الطلب)', F => {
  const to = F.to || today(), ms = Array.from({ length: 12 }, (_, i) => monthOf(addDays(to.slice(0, 8) + '15', -30 * (11 - i)))), m = {};
  for (const x of S.moves) { if (!(x.qty < 0 && SALE_OUT.includes(x.refType)) || !inB(x.branch, F)) continue; const k = ms.indexOf(x.date.slice(0, 7)); if (k < 0) continue; (m[x.itemId] = m[x.itemId] || Array(12).fill(0))[k] -= x.qty; }
  const rows = Object.entries(m).map(([id, a]) => { const it = item(id) || {}, mean = sum(a) / 12, sd = Math.sqrt(sum(a, v => (v - mean) ** 2) / 12), cv = mean ? sd / mean : 0; return { code: it.code, name: it.name, mean: r2(mean), sd: r2(sd), cv: r2(cv), cls: cv < 0.5 ? 'X' : cv < 1 ? 'Y' : 'Z', months: a.filter(v => v > 0).length }; }).sort(by(r => r.cv));
  return { kpis: ['X', 'Y', 'Z'].map(c => ({ t: 'فئة ' + c, v: rows.filter(r => r.cls === c).length })), cols: [C('code', 'الرقم'), C('name', 'الصنف'), C('mean', 'متوسط شهري', 'num'), C('sd', 'الانحراف المعياري', 'num'), C('cv', 'معامل التذبذب', 'num'), C('months', 'شهور فيها بيع', 'num'), C('cls', 'الفئة')], rows, note: 'CV = الانحراف المعياري ÷ المتوسط لآخر 12 شهر. X < 0.5 (طلب ثابت، اطلبه بانتظام) ≤ Y < 1 ≤ Z (متقلب، اطلبه عند الطلب).' };
});
R('x-sellthrough', 'لوحة المدير العام', 'نسبة التصريف حسب المجموعة', F => {
  const om = outMap(F), bm = balMap(F), m = {};
  for (const it of S.items.filter(isStock)) { const k = it.dept || '—'; const o = m[k] || (m[k] = { dept: k, sold: 0, bal: 0 }); o.sold = r3(o.sold + ((om[it.id] || {}).q || 0)); o.bal = r3(o.bal + Math.max(0, (bm[it.id] || {}).q || 0)); }
  const rows = Object.values(m).filter(o => o.sold || o.bal).map(o => ({ ...o, st: o.sold + o.bal ? r2(o.sold / (o.sold + o.bal) * 100) : 0 })).sort(by(r => r.st, true));
  return { cols: [C('dept', 'المجموعة'), C('sold', 'المباع (كمية)', 'num'), C('bal', 'الرصيد آخر المدة', 'num'), C('st', 'نسبة التصريف %', 'num')], rows, note: 'التصريف = المباع ÷ (المباع + الرصيد آخر المدة). منخفض = مخزون أكثر من الطلب.' };
});
R('x-gmroi-branch', 'لوحة المدير العام', 'العائد على مخزون كل فرع', F => {
  const from = F.from || monthOf(today()) + '-01', to = F.to || today();
  const rows = S.branches.map(b => { const G = { b: b.id }; const ls = saleLines({ from, to, b: b.id }); const gp = r2(sum(ls, l => l.net - l.cost)), sales = r2(sum(ls, 'net')); const op = balMap(G, addDays(from, -1)), cl = balMap(G, to); const avg = r2((sum(Object.values(op), 'v') + sum(Object.values(cl), 'v')) / 2); return { b: b.name, sales, gp, avg, roi: avg > 0 ? r2(gp / avg) : 0 }; }).filter(r => r.sales || r.avg).sort(by(r => r.roi, true));
  return { cols: [C('b', 'الفرع'), C('sales', 'المبيعات الصافية', 'money'), C('gp', 'مجمل الربح', 'money'), C('avg', 'متوسط المخزون', 'money'), C('roi', 'العائد', 'num')], rows, total: { sales: r2(sum(rows, 'sales')), gp: r2(sum(rows, 'gp')), avg: r2(sum(rows, 'avg')) }, note: 'مجمل ربح الفرع ÷ متوسط تكلفة مخزونه للفترة.' };
}, { cost: 1 });
R('x-installed', 'لوحة المدير العام', 'الأمتار المباعة مقابل المركّبة', F => {
  const rows = S.installs.filter(i => i.status === 'منجز' && inP(i.doneAt || i.date, F) && inB(i.branch, F)).map(i => { const d = doc(i.refId); const sold = d ? r3(sum(d.lines.filter(l => isRollItem(item(l.itemId)) || /م/.test((item(l.itemId) || {}).unit || '')), l => num(l.qty))) : 0; const ins = num(i.meters); return { no: i.no, date: i.doneAt || i.date, cust: (cust(i.customerId) || {}).name || '', ref: d ? d.no : '', sold, ins, diff: r3(sold - ins), pct: sold ? r2((sold - ins) / sold * 100) : '' }; });
  return { kpis: [{ t: 'المباع', v: fmtQ(sum(rows, 'sold')) }, { t: 'المركّب', v: fmtQ(sum(rows, 'ins')) }, { t: 'الفرق', v: fmtQ(sum(rows, 'diff')) }], cols: [C('no', 'التركيب'), C('date', 'التاريخ'), C('cust', 'العميل'), C('ref', 'بيان البيع/الأمر'), C('sold', 'الأمتار المباعة', 'num'), C('ins', 'المركّبة', 'num'), C('diff', 'الفرق (هدر/زيادة)', 'num'), C('pct', '%', 'num')], rows, total: { sold: r3(sum(rows, 'sold')), ins: r3(sum(rows, 'ins')), diff: r3(sum(rows, 'diff')) }, note: 'الفرق = أمتار بيان البيع − أمتار محضر التركيب. الموجب الكبير = هدر قص أو قياس زايد.' };
});
R('x-colors', 'لوحة المدير العام', 'الألوان والمقاسات الأكثر طلباً', F => {
  const m = {}, T = { q: 0 };
  for (const l of saleLines(F)) { const it = item(l.itemId) || {}; if (F.dept && it.dept !== F.dept) continue; const k = (it.color || '—') + '|' + (it.size || l.size || (isRollItem(it) ? 'عرض ' + (it.width || '?') + ' م' : '—')); const o = m[k] || (m[k] = { color: it.color || '—', size: it.size || (isRollItem(it) ? 'عرض ' + (it.width || '?') + ' م' : '—'), q: 0, n: 0, v: 0 }); o.q = r3(o.q + l.qty); o.n++; o.v = r2(o.v + l.net); T.q += l.qty; }
  const rows = Object.values(m).map(o => ({ ...o, pct: T.q ? r2(o.q / T.q * 100) : 0 })).sort(by(r => r.q, true));
  return { cols: [C('color', 'اللون'), C('size', 'المقاس'), C('n', 'مرات البيع', 'num'), C('q', 'الكمية', 'num'), C('v', 'المبيعات الصافية', 'money'), C('pct', 'النسبة %', 'num')], rows, note: 'تجميع البيع باللون والمقاس (أو عرض الرول) — يساعد في الشراء والعرض.' };
}, { f: ['dept'] });
R('x-carry', 'لوحة المدير العام', 'تكلفة الاحتفاظ بالمخزون', F => {
  const rate = num(F.n) || 20, from = F.from || monthOf(today()) + '-01', to = F.to || today(), days = daysBetween(from, to) + 1;
  const rows = DEPTS.map(dp => { const its = S.items.filter(i => i.dept === dp && isStock(i)); const op = balMap(F, addDays(from, -1)), cl = balMap(F, to); const avg = r2(sum(its, i => (((op[i.id] || {}).v || 0) + ((cl[i.id] || {}).v || 0)) / 2)); return { dept: dp, avg, yr: r2(avg * rate / 100), mo: r2(avg * rate / 100 / 12), per: r2(avg * rate / 100 * days / 365) }; }).filter(r => r.avg);
  return { kpis: [{ t: 'متوسط المخزون', v: money(sum(rows, 'avg')) }, { t: 'تكلفة الفترة', v: money(sum(rows, 'per')) }], cols: [C('dept', 'المجموعة'), C('avg', 'متوسط القيمة', 'money'), C('yr', 'التكلفة السنوية', 'money'), C('mo', 'الشهرية', 'money'), C('per', 'لأيام الفترة', 'money')], rows, total: { avg: r2(sum(rows, 'avg')), yr: r2(sum(rows, 'yr')), per: r2(sum(rows, 'per')) }, note: 'التكلفة = متوسط القيمة × ' + rate + '% سنوياً (إيجار المستودع، رأس المال، التلف، التأمين). غيّر النسبة من الفلتر.' };
}, { f: ['n'], fn: 'النسبة السنوية %', nd: 20, cost: 1 });
R('x-monthly', 'لوحة المدير العام', 'مؤشرات المخزون الشهرية', F => {
  const y = F.year || yearOf(today()), rows = [];
  for (let k = 1; k <= 12; k++) {
    const m = y + '-' + String(k).padStart(2, '0'), from = m + '-01', to = monthEnd(m); if (from > today()) break;
    const cl = balMap(F, to), op = balMap(F, addDays(from, -1)), om = outMap(F, from, to);
    const v = r2(sum(Object.values(cl), 'v')), avg = (v + sum(Object.values(op), 'v')) / 2, cogs = sum(Object.values(om), 'v');
    const cs = (S.counts || []).filter(c => c.status === 'posted' && (c.postedAt || '').slice(0, 7) === m && inB(c.branch, F)).flatMap(c => countRows(c).filter(r => r.counted != null && !r.extra));
    const oos = S.items.filter(i => isStock(i) && num(i.minQty) > 0 && ((cl[i.id] || {}).q || 0) <= 0).length;
    rows.push({ m: monthName(m), v, turn: avg > 0 ? r2(cogs / avg * 12) : 0, acc: cs.length ? r2(cs.filter(r => !r.diff).length / cs.length * 100) : '', oos, cogs: r2(cogs) });
  }
  return { cols: [C('m', 'الشهر'), C('v', 'القيمة آخر الشهر', 'money'), C('cogs', 'تكلفة المبيعات', 'money'), C('turn', 'الدوران السنوي', 'num'), C('acc', 'دقة الجرد %', 'num'), C('oos', 'أصناف نافدة', 'num')], rows, note: 'سلسلة شهرية: القيمة، الدوران (مُحوّل لسنوي)، دقة الجرد من محاضر الشهر، والأصناف ذات الحد الأدنى النافدة.' };
}, { f: ['year'], cost: 1 });
R('x-proj-est', 'لوحة المدير العام', 'المواد المصروفة مقابل المقدّرة للمشروع', F => {
  const rows = [];
  for (const p of S.projects.filter(p => !F.project || p.id === F.project)) {
    const est = {}, used = {}, sos = S.docs.filter(d => live(d) && d.projectId === p.id && d.type === 'so');
    for (const d of sos.length ? sos : S.docs.filter(d => live(d) && d.projectId === p.id && d.type === 'quote')) for (const l of d.lines) est[l.itemId] = r3((est[l.itemId] || 0) + num(l.qty));
    for (const m of S.moves.filter(m => m.projectId === p.id)) used[m.itemId] = r3((used[m.itemId] || 0) - m.qty);
    for (const id of new Set([...Object.keys(est), ...Object.keys(used)])) { const it = item(id) || {}; if (!isStock(it)) continue; const e = r3(est[id] || 0), u = r3(used[id] || 0); rows.push({ pj: p.name, name: itemLbl(it), e, u, diff: r3(u - e), pct: e ? r2(u / e * 100) : '' }); }
  }
  return { cols: [C('pj', 'المشروع'), C('name', 'الصنف'), C('e', 'المقدّر', 'num'), C('u', 'المصروف', 'num'), C('diff', 'الفرق', 'num'), C('pct', 'نسبة الاستهلاك %', 'num')], rows, note: 'المقدّر من أمر البيع (أو عرض السعر) المرتبط بالمشروع؛ المصروف من حركات المخزون على المشروع. الفرق = المصروف − المقدّر.' };
}, { f: ['project'] });
R('x-branch-cmp', 'لوحة المدير العام', 'مقارنة الفروع: مخزون ومبيعات ودوران', F => {
  const from = F.from || monthOf(today()) + '-01', to = F.to || today(), lim = addDays(to, -(num(S.settings.staleDays) || 180)), last = {};
  for (const m of S.moves) if (m.qty < 0 && SALE_OUT.includes(m.refType)) { const k = m.branch + '|' + m.itemId; if (!last[k] || m.date > last[k]) last[k] = m.date; }
  const rows = S.branches.map(b => { const G = { b: b.id }, cl = balMap(G, to), op = balMap(G, addDays(from, -1)), om = outMap(G, from, to), v = r2(sum(Object.values(cl), 'v')), avg = (v + sum(Object.values(op), 'v')) / 2, cogs = sum(Object.values(om), 'v'); const stale = r2(sum(Object.entries(cl).filter(([id, o]) => o.q > 0 && (!last[b.id + '|' + id] || last[b.id + '|' + id] < lim)), ([, o]) => o.v)); const sales = r2(sum(saleLines({ from, to, b: b.id }), 'net')); return { b: b.name, sales, v, turn: avg > 0 ? r2(cogs / avg) : 0, stale, sp: v ? r2(stale / v * 100) : 0 }; }).filter(r => r.sales || r.v);
  return { cols: [C('b', 'الفرع'), C('sales', 'المبيعات الصافية', 'money'), C('v', 'المخزون', 'money'), C('turn', 'الدوران للفترة', 'num'), C('stale', 'الراكد', 'money'), C('sp', '% الراكد', 'num')], rows, total: { sales: r2(sum(rows, 'sales')), v: r2(sum(rows, 'v')), stale: r2(sum(rows, 'stale')) }, note: 'مؤشرات الفروع جنباً إلى جنب. الراكد = لم يُبع من الفرع منذ ' + (S.settings.staleDays || 180) + ' يوم.' };
}, { cost: 1 });

/* ---------- الأرصدة الافتتاحية والإقفالات ---------- */
R('c-opening', 'المحاسبة', 'ميزان الافتتاح', F => {
  const js = S.journals.filter(j => ['obacc', 'ob'].includes(j.refType) && !j.reversedBy && !j.reversalOf), m = {};
  for (const j of js) for (const l of j.lines) { const o = m[l.acc] || (m[l.acc] = { acc: l.acc, name: accName(l.acc), dr: 0, cr: 0 }); o.dr = r2(o.dr + l.dr); o.cr = r2(o.cr + l.cr); }
  const rows = Object.values(m).map(o => { const n = r2(o.dr - o.cr); return { ...o, bdr: n > 0 ? n : 0, bcr: n < 0 ? -n : 0 }; }).sort(by(r => r.acc));
  const D = r2(sum(rows, 'bdr')), Cr = r2(sum(rows, 'bcr')), mid = accBalance(L('openBal'));
  return { kpis: [{ t: 'المدين', v: money(D) }, { t: 'الدائن', v: money(Cr) }, { t: 'التوازن', v: Math.abs(D - Cr) < 0.01 ? 'متوازن' : 'غير متوازن', cls: Math.abs(D - Cr) < 0.01 ? 'ok' : 'bad' }, { t: 'رصيد الحساب الوسيط', v: money(mid), cls: Math.abs(mid) < 1 ? 'ok' : 'warn' }], cols: [C('acc', 'الحساب'), C('name', 'الاسم'), C('bdr', 'مدين', 'money'), C('bcr', 'دائن', 'money')], rows, total: { bdr: D, bcr: Cr }, note: 'كل الحسابات وأرصدتها الافتتاحية (مستندات الرصيد الافتتاحي للمخزون + أرصدة الحسابات المستوردة). الحساب الوسيط ' + L('openBal') + ' لازم يصفر بعد إدخال كل الأرصدة.' };
});
const CLOSE_TASKS = month => {
  const end = monthEnd(month), from = month + '-01', T = [];
  const ok = (t, done, info, link) => T.push({ t, st: done ? 'تم' : 'لم يتم', info, link });
  const openSh = S.shifts.filter(s => s.status === 'open' && (s.openAt || '').slice(0, 10) <= end).length; ok('إغلاق الورديات وجرد الصناديق', !openSh, openSh ? openSh + ' وردية مفتوحة' : 'كل الورديات مغلقة', 'k-cash-count');
  const mv = sum(S.moves.filter(m => m.date <= end), m => mval(m)), gl = r2(sum(invAccs(), a => accBalance(a, { to: end })) + accBalance(L('transit'), { to: end })), tr = r2(sum(docsOf('trf', d => d.status === 'sent' && !d.transitJe), d => sum(d.lines, l => num(l.qty) * num(l.cost)))), df = r2(gl - mv - tr); ok('مطابقة المخزون مع الأستاذ', Math.abs(df) < 1, 'الفرق ' + money(df), 'i-recon');
  const oldTrf = docsOf('trf', d => d.status === 'sent' && d.date <= end && daysBetween(d.date, today()) > 7).length; ok('استلام التحويلات بين الفروع', !oldTrf, oldTrf ? oldTrf + ' تحويل في الطريق +7 أيام' : 'لا يوجد متأخر', 'k-trf-recon');
  const grni = accBalance(L('grni'), { to: end }); ok('مراجعة البضاعة المستلمة غير المفوترة', Math.abs(grni) < 1 || true, 'الرصيد ' + money(-grni), 'p-unbilled');
  const dep = S.journals.some(j => j.refType === 'dep' && j.ref === 'DEP-' + month && !j.reversedBy); ok('ترحيل الإهلاك الشهري', dep || !(S.assets || []).length, dep ? 'مرحّل' : (S.assets || []).length ? 'غير مرحّل' : 'لا توجد أصول', 'acc-assets');
  const nrv = S.journals.some(j => j.refType === 'nrv' && j.ref === 'NRV-' + month && !j.reversedBy); const need = Math.abs(r2(sum(nrvRows(end), 'prov')) - nrvBooked(end)) >= 1; ok('مخصص انخفاض المخزون', nrv || !need, nrv ? 'مرحّل' : need ? 'يحتاج ترحيل' : 'مطابق', 'i-nrv');
  const pay = (S.payruns || []).some(p => p.month === month && p.status === 'posted'); ok('مسير الرواتب', pay || !S.employees.length, pay ? 'مرحّل' : 'غير مرحّل', 'h-payroll');
  const vatRep = REPORTS.find(r => r.id === 'acc-vat'); ok('إقرار الضريبة', true, 'راجع وارفع الإقرار', vatRep ? 'acc-vat' : '');
  const late = docsOf('inv', d => live(d) && invDue(d) > 0.004 && daysBetween(d.dueDate || d.date, end) > 90).length; ok('متابعة الذمم المتأخرة +90 يوم', !late, late ? late + ' بيان بيع' : 'لا يوجد', 'acc-aging-c');
  const due = S.branches.filter(b => hasBins(b.id)).reduce((a, b) => a + abcDue(b.id, end).length, 0); ok('الجرد الدوري ABC للمستحق', !due, due ? due + ' صنف مستحق' : 'لا يوجد مستحق', 'k-abc-plan');
  const cb = checkBalanced(); ok('توازن ميزان المراجعة والميزانية', cb.tbOk && cb.bsOk, cb.tbOk && cb.bsOk ? 'متوازن' : 'غير متوازن', 'acc-tb');
  ok('قفل الفترة', (S.settings.lockTo || '') >= end, S.settings.lockTo ? 'مقفلة حتى ' + S.settings.lockTo : 'غير مقفلة', 'c-lock');
  return T;
};
R('c-close-list', 'المحاسبة', 'قائمة مهام الإقفال الشهري', F => {
  const month = F.month || monthOf(today()), rows = CLOSE_TASKS(month).map((x, i) => ({ n: i + 1, ...x, r: x.link ? (REPORTS.find(r => r.id === x.link) || {}).code || '' : '' }));
  const done = rows.filter(r => r.st === 'تم').length;
  return { kpis: [{ t: 'المنجز', v: done + ' / ' + rows.length, cls: done === rows.length ? 'ok' : 'warn' }], cols: [C('n', '#', 'num'), C('t', 'المهمة'), C('st', 'الحالة'), C('info', 'التفاصيل'), C('r', 'التقرير')], rows, note: 'تُعلَّم آلياً من نتائج التقارير. بعد اكتمالها: اقفل الفترة من «القيود اليومية ← 🔒 قفل الفترة».' };
}, { f: ['month'] });
R('c-lock', 'المحاسبة', 'قفل الفترات ومحاولات الترحيل المرفوضة', F => {
  const rows = S.log.filter(l => /قفل الفترة|فتح الفترات|ترحيل مرفوض/.test(l.action) && inP(l.at.slice(0, 10), F)).slice().reverse().map(l => ({ at: l.at.slice(0, 16).replace('T', ' '), user: l.user, action: l.action, detail: l.detail }));
  const rej = rows.filter(r => r.action.startsWith('ترحيل مرفوض')).length;
  return { kpis: [{ t: 'الحالة', v: S.settings.lockTo ? 'مقفلة حتى ' + S.settings.lockTo : 'كل الفترات مفتوحة', cls: S.settings.lockTo ? 'ok' : 'warn' }, { t: 'محاولات مرفوضة', v: rej, cls: rej ? 'warn' : 'ok' }], cols: [C('at', 'الوقت'), C('user', 'المستخدم'), C('action', 'العملية'), C('detail', 'التفاصيل')], rows, note: 'لا ترحيل بتاريخ ≤ آخر فترة مقفلة. القفل للمالك والمدير العام، والفتح بالرقم السري للمالك.' };
});
R('c-inv-close', 'المحاسبة', 'قيد إقفال المخزون الشهري', F => {
  const month = F.month || monthOf(today()), from = month + '-01', to = monthEnd(month), accs = [L('shrink'), L('damage'), L('lost'), L('countGain'), L('countAdj'), L('nrvExp'), L('nrvRev'), L('priceDiff')].filter(Boolean);
  const rows = [...new Set(accs)].map(a => ({ acc: a, name: accLabel(a), mv: r2(accBalance(a, { from, to })), cum: r2(accBalance(a, { to })) })).filter(r => r.mv || r.cum);
  const sus = accBalance(L('countSusp'), { to });
  return { kpis: [{ t: 'فروقات وتسويات الشهر', v: money(sum(rows.filter(r => r.acc !== L('countSusp')), 'mv')) }, { t: 'رصيد حساب تسويات الجرد (الوسيط)', v: money(sus), cls: Math.abs(sus) < 1 ? 'ok' : 'bad' }], cols: [C('acc', 'الحساب'), C('name', 'الاسم'), C('mv', 'حركة الشهر (مدين +)', 'money'), C('cum', 'الرصيد', 'money')], rows, total: { mv: r2(sum(rows, 'mv')) }, note: 'العجز والتالف والمفقود والزيادة والمخصص وفروقات الأسعار للشهر. رصيد الحساب الوسيط لتسويات الجرد لازم يكون صفر بعد الإقفال.' };
}, { f: ['month'], cost: 1 });
R('c-tb-after', 'المحاسبة', 'ميزان المراجعة بعد الإقفال', F => {
  const y = F.year || yearOf(today()) - 1, to = y + '-12-31', tb = trialBalance({ to }), closed = S.journals.some(j => j.refType === 'yclose' && j.ref === 'YC-' + y && !j.reversedBy);
  const pre = closed ? null : yearClosePreview(y), m = {};
  for (const t of tb) m[t.acc] = r2(t.odr + t.dr - t.ocr - t.cr);
  if (pre) { for (const x of pre.ls) m[x.acc] = r2((m[x.acc] || 0) - x.net); const ret = L('retained'); m[ret] = r2((m[ret] || 0) - pre.result); }
  const rows = Object.entries(m).filter(([, v]) => Math.abs(v) >= 0.01).map(([a, v]) => ({ acc: a, name: accName(a), t: ACC_TYPES[(acc(a) || {}).type] || '', bdr: v > 0 ? v : 0, bcr: v < 0 ? -v : 0 })).sort(by(r => r.acc));
  return { kpis: [{ t: 'السنة', v: y }, { t: 'الحالة', v: closed ? 'مقفلة' : 'محاكاة (غير مقفلة)', cls: closed ? 'ok' : 'warn' }, { t: 'التوازن', v: Math.abs(sum(rows, 'bdr') - sum(rows, 'bcr')) < 0.01 ? 'متوازن' : 'غير متوازن' }], cols: [C('acc', 'الحساب'), C('name', 'الاسم'), C('t', 'النوع'), C('bdr', 'مدين', 'money'), C('bcr', 'دائن', 'money')], rows, total: { bdr: r2(sum(rows, 'bdr')), bcr: r2(sum(rows, 'bcr')) }, note: 'الأرصدة بعد إقفال الإيرادات والمصروفات في نتيجة السنة ثم الأرباح المرحلة — تبقى حسابات الميزانية فقط.' };
}, { f: ['year'] });
R('c-year-close', 'المحاسبة', 'إقفال السنة وترحيل النتيجة', F => {
  const y = F.year || yearOf(today()) - 1, closed = S.journals.filter(j => j.refType === 'yclose' && j.ref === 'YC-' + y && !j.reversedBy);
  const p = yearClosePreview(y), rows = p.ls.map(x => ({ acc: x.acc, name: accName(x.acc), dr: x.net < 0 ? -x.net : 0, cr: x.net > 0 ? x.net : 0 }));
  rows.push({ acc: L('yearResult'), name: 'نتيجة السنة', dr: p.result < 0 ? -p.result : 0, cr: p.result > 0 ? p.result : 0 });
  return { kpis: [{ t: 'صافي النتيجة', v: money(p.result), cls: p.result >= 0 ? 'ok' : 'bad' }, { t: 'الحالة', v: closed.length ? 'مقفلة (' + closed.map(j => j.no).join('، ') + ')' : 'غير مقفلة' }], cols: [C('acc', 'الحساب'), C('name', 'الاسم'), C('dr', 'مدين', 'money'), C('cr', 'دائن', 'money')], rows, total: { dr: r2(sum(rows, 'dr')), cr: r2(sum(rows, 'cr')) }, note: 'قيد الإقفال: الإيرادات والمصروفات إلى نتيجة السنة (35) ثم للأرباح المرحلة (34). صافي النتيجة = الإيرادات − المصروفات. الترحيل للمالك من «القيود اليومية ← إقفال السنة». قائمة الدخل تتجاهل قيد الإقفال.' };
}, { f: ['year'] });
R('i-nrv-move', 'المحاسبة', 'مخصص انخفاض المخزون: تكوين ورد', F => {
  const a = L('nrvProv'), from = F.from || yearOf(today()) + '-01-01', to = F.to || today();
  const open = r2(-accBalance(a, { to: addDays(from, -1) })), js = S.journals.filter(j => j.date >= from && j.date <= to && j.lines.some(l => l.acc === a));
  const rows = js.map(j => { const l = j.lines.find(x => x.acc === a); return { no: j.no, date: j.date, memo: j.memo, add: l.cr, rev: l.dr }; });
  const add = r2(sum(rows, 'add')), rev = r2(sum(rows, 'rev'));
  return { kpis: [{ t: 'أول المدة', v: money(open) }, { t: 'المكوَّن', v: money(add) }, { t: 'المردود', v: money(rev) }, { t: 'آخر المدة', v: money(r2(open + add - rev)) }], cols: [C('no', 'القيد'), C('date', 'التاريخ'), C('memo', 'البيان'), C('add', 'تكوين', 'money'), C('rev', 'رد', 'money')], rows, total: { add, rev }, note: 'آخر المدة = أول المدة + المكوَّن − المردود (حساب ' + a + ').' };
}, { cost: 1 });
R('c-bank-rec', 'المحاسبة', 'المطابقة البنكية', F => {
  const a = F.account || (postable().find(x => isCashAcc(x.code) && /بنك|مصرف|الراجحي|الأهلي/.test(x.name)) || {}).code;
  if (!a) return { cols: [C('x', 'اختر الحساب البنكي')], rows: [], note: '' };
  const month = F.month || monthOf(today()), from = month + '-01', to = monthEnd(month), book = accBalance(a, { to }), stmt = F.n === '' ? null : num(F.n);
  const rows = S.journals.filter(j => j.date >= from && j.date <= to).flatMap(j => j.lines.filter(l => l.acc === a).map(l => ({ date: j.date, no: j.no, memo: j.memo, ref: j.ref, dr: l.dr, cr: l.cr, chk: '☐' }))).sort(by(r => r.date));
  return { kpis: [{ t: 'رصيد الدفاتر', v: money(book) }, { t: 'رصيد كشف البنك', v: stmt == null ? 'أدخله في الفلتر' : money(stmt) }, { t: 'الفرق', v: stmt == null ? '—' : money(r2(stmt - book)), cls: stmt == null ? '' : Math.abs(stmt - book) < 0.01 ? 'ok' : 'warn' }], cols: [C('date', 'التاريخ'), C('no', 'القيد'), C('memo', 'البيان'), C('ref', 'المرجع'), C('dr', 'إيداع', 'money'), C('cr', 'سحب', 'money'), C('chk', 'في الكشف')], rows, total: { dr: r2(sum(rows, 'dr')), cr: r2(sum(rows, 'cr')) }, note: 'اطبع الحركات وعلّم «في الكشف» مقابل كشف البنك. الفرق = الشيكات المعلقة والإيداعات بالطريق والعمولات غير المقيدة؛ رصيد الدفاتر المعدّل لازم يساوي رصيد الكشف المعدّل.' };
}, { f: ['account', 'month', 'n'], fn: 'رصيد كشف البنك آخر الشهر' });

/* ---------- تطوير تقارير قائمة ---------- */
(function upgradeExisting() {
  // «قائمة الرولات» تصير التفصيلية (التشغيلة والموقع والحالة) بنفس رمزها
  const a = REPORTS.find(r => r.id === 'i-rolls'), b = REPORTS.find(r => r.id === 'i-rolls-detail');
  if (a && b) { Object.assign(a, { t: b.t, run: b.run, f: b.f, asOf: b.asOf, fn: b.fn, opts: b.opts, upgraded: true }); REPORTS.splice(REPORTS.indexOf(b), 1); }
  // دمج المكرر: التقرير الجديد يحل محل القديم بنفس رمزه، ويُحذف الجديد
  const merge = (oldId, newId, extra = {}) => { const a = REPORTS.find(r => r.id === oldId), b = REPORTS.find(r => r.id === newId); if (!a || !b) return; Object.assign(a, { t: b.t, run: b.run, f: b.f, asOf: b.asOf, cost: b.cost, fn: b.fn, nd: b.nd, ft: b.ft, opts: b.opts, upgraded: true }, extra); REPORTS.splice(REPORTS.indexOf(b), 1); };
  // مقارنة الفروع: مخزون ودوران وراكد + بيانات البيع ومجمل وصافي الربح
  const bc = REPORTS.find(r => r.id === 'x-branch-cmp');
  if (bc) { const run0 = bc.run; bc.run = F => { const o = run0(F), from = F.from || monthOf(today()) + '-01', to = F.to || today(); for (const r of o.rows) { const b = S.branches.find(x => x.name === r.b) || {}; const is = incomeStatement({ from, to, branch: b.id }); const invs = docsOf('inv', d => live(d) && d.branch === b.id && d.date >= from && d.date <= to); r.n = invs.length; r.avg = invs.length ? r2(sum(invs, d => docTotals(d).total) / invs.length) : 0; r.gross = is.gross; r.net = is.net; } o.cols.splice(2, 0, C('n', 'بيانات البيع', 'num'), C('avg', 'متوسط بيان البيع', 'money')); o.cols.push(C('gross', 'مجمل الربح', 'money'), C('net', 'صافي الربح', 'money')); Object.assign(o.total, { n: sum(o.rows, 'n'), gross: r2(sum(o.rows, 'gross')), net: r2(sum(o.rows, 'net')) }); return o; }; bc.t = 'مقارنة الفروع: مبيعات وربح ومخزون ودوران'; }
  merge('d-branches', 'x-branch-cmp');
  merge('s-color', 'x-colors');
  merge('s-returns', 'i-ret-reason');
  // التسويات المخزنية: من أدخلها ومن اعتمدها + فلتر المستخدم
  RU('i-adjust', 'المخزون', 'التسويات المخزنية (مع المُدخل والمعتمد)', F => {
    const rows = []; for (const d of docsOf('adj', d => live(d) && inP(d.date, F) && inB(d.branch, F) && (!F.user || d.by === F.user))) for (const l of d.lines) { const it = item(l.itemId) || {}; rows.push({ no: d.no, date: d.date, b: branchName(d.branch), reason: d.reason || '', name: itemLbl(it), roll: (roll(l.rollId) || {}).no || '', qty: num(l.qty), value: r2(num(l.qty) * num(l.cost)), by: d.by || '', ap: d.approvedBy || ((d.notes || '').match(/اعتمد (.+)$/) || [])[1] || '' }); }
    const minus = r2(sum(rows.filter(r => r.value < 0), 'value')), plus = r2(sum(rows.filter(r => r.value > 0), 'value'));
    return { kpis: canCost() ? [{ t: 'نقص', v: money(minus), cls: minus ? 'bad' : '' }, { t: 'زيادة', v: money(plus) }, { t: 'الصافي', v: money(r2(minus + plus)) }] : [], cols: [C('no', 'التسوية'), C('date', 'التاريخ'), C('b', 'الفرع'), C('reason', 'السبب'), C('name', 'الصنف'), C('roll', 'الرول'), C('qty', 'الكمية', 'num'), ...(canCost() ? [C('value', 'القيمة', 'money')] : []), C('by', 'أدخلها'), C('ap', 'المعتمد')], rows, total: totals(rows, ['qty', 'value']), note: 'السالب نقص والموجب زيادة. التسوية بدون معتمد تظهر في «التسويات فوق حد الصلاحية».' };
  }, { f: ['user'] });
  // الخصومات حسب الموظف: + عدد بيانات البيع فوق الحد وما لم يُعتمد منها
  const sd = REPORTS.find(r => r.id === 'k-disc-over'), sdis = REPORTS.find(r => r.id === 's-disc');
  if (sd && sdis) { const run0 = sdis.run; RU('s-disc', 'المبيعات', 'الخصومات حسب الموظف (مع تجاوز الصلاحية)', F => { const o = run0(F), ov = sd.run(F).rows; for (const r of o.rows) { const mine = ov.filter(x => x.seller === r.label && x.dp > x.lim + 0.01); r.over = mine.length; r.noap = mine.filter(x => !x.ap).length; } o.cols.push(C('over', 'بيانات بيع فوق الحد', 'num'), C('noap', 'بدون اعتماد', 'num')); o.total.over = sum(o.rows, 'over'); o.total.noap = sum(o.rows, 'noap'); return o; }); }
  // أعلى الأصناف مبيعاً: عدد مرات البيع + اختيار العدد
  RU('s-top', 'المبيعات', 'أعلى الأصناف مبيعاً', F => { const n = num(F.n) || 20, ls = saleLines(F), cnt = {}; for (const l of ls) cnt[l.itemId] = (cnt[l.itemId] || 0) + 1; const T = sum(ls, 'total'); const rows = agg(ls, l => l.itemId, l => l.code + ' ' + l.name, ['qty', 'total']).sort(by(r => r.total, true)).slice(0, n).map((r, i) => ({ ...r, rank: i + 1, times: cnt[r.key] || r.count, pct: T ? r2(r.total / T * 100) : 0 })); withPriceRange(rows, saleRange(ls)); return { cols: [C('rank', '#', 'num'), C('label', 'الصنف'), C('times', 'مرات البيع', 'num'), C('qty', 'الكمية', 'num'), C('total', 'المبيعات', 'money'), C('pct', '% من المبيعات', 'num'), ...PR_COLS()], rows, total: totals(rows, ['qty', 'total', 'pct']), note: 'ترتيب بالإجمالي شامل الضريبة. للترتيب بعدد مرات الصرف: «الأصناف الأسرع حركة».' + PR_NOTE }; }, { nd: 20 });
  // سجل النشاط: فلتر المستخدم والبحث
  const dl = REPORTS.find(r => r.id === 'd-log'); if (dl) { const run0 = dl.run; RU('d-log', 'لوحة المدير العام', 'سجل النشاط', F => { const o = run0(F); o.rows = o.rows.filter(r => (!F.user || r.u === F.user) && (!F.text || (r.a + ' ' + r.d).includes(F.text))); return o; }, { f: ['user', 'text'], ft: 'بحث في العملية أو التفاصيل' }); }
  RU('i-opening', 'المخزون', 'الأرصدة الافتتاحية للمخزون ومطابقتها', F => {
    const rows = []; for (const d of docsOf('ob', d => live(d) && inB(d.branch, F))) for (const l of d.lines) { const it = item(l.itemId) || {}; rows.push({ no: d.no, date: d.date, b: branchName(d.branch), name: itemLbl(it), acc: DL(it.dept, 'inv'), qty: num(l.qty), value: r2(num(l.qty) * num(l.cost)) }); }
    const byA = {}; for (const r of rows) byA[r.acc] = r2((byA[r.acc] || 0) + r.value);
    const glOb = r2(sum(S.journals.filter(j => j.refType === 'ob' && !j.reversedBy && !j.reversalOf), j => sum(j.lines.filter(l => invAccs().includes(l.acc)), l => l.dr - l.cr)));
    return { kpis: [{ t: 'قيمة الأرصدة الافتتاحية', v: money(sum(rows, 'value')) }, { t: 'قيودها على حسابات المخزون', v: money(glOb) }, { t: 'الفرق', v: money(r2(sum(rows, 'value') - glOb)), cls: Math.abs(sum(rows, 'value') - glOb) < 1 ? 'ok' : 'bad' }, ...Object.entries(byA).map(([k, v]) => ({ t: k, v: money(v) }))], cols: [C('no', 'المستند'), C('date', 'التاريخ'), C('b', 'الفرع'), C('name', 'الصنف'), C('acc', 'حساب المخزون'), C('qty', 'الكمية', 'num'), ...(canCost() ? [C('value', 'القيمة', 'money')] : [])], rows, total: totals(rows, ['qty', 'value']), note: 'قيمة الرصيد الافتتاحي = الكمية × التكلفة، ومطابقتها مع قيود الرصيد الافتتاحي على حسابات مخزون الأقسام.' };
  });
})();
