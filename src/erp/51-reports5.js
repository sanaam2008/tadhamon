/* =====================================================================
   مركز التقارير — التقارير الجديدة (المرحلة 2):
   التدفقات النقدية · الالتزامات القادمة · المصروفات (الموظف/مركز التكلفة/ثابتة ومتغيرة/غير المعتادة) ·
   التحصيل والمتعثرون وتحليل الديون · الاعتماد على الموردين · التكلفة التقديرية والفعلية للمشاريع ·
   ترتيب أداء الموظفين المركّب · «تقاريري» (بيانات المستخدم نفسه فقط)
   ===================================================================== */
RCATS.push('التحليل المالي والسيولة'); RCODE['التحليل المالي والسيولة'] = 'V'; RICON['التحليل المالي والسيولة'] = '💧';
RCATS.push(RP_OWN_CAT); RCODE[RP_OWN_CAT] = 'U'; RICON[RP_OWN_CAT] = '👤';
const FA = 'التحليل المالي والسيولة';
const lineBr = (l, j) => l.branch || j.branch;

/* ---------- 1) قائمة التدفقات النقدية (الطريقة المباشرة من القيود) ---------- */
const cashAccList = () => S.accounts.filter(a => !a.group && isCashAcc(a.code)).map(a => a.code);
/** تصنيف الحساب المقابل للنقدية: القسم + البند */
function cfClass(code) {
  const c = String(code);
  if (/^12/.test(c)) return ['استثمارية', 'شراء وبيع الأصول الثابتة'];
  if (/^31/.test(c)) return ['تمويلية', 'رأس المال'];
  if (/^32/.test(c)) return ['تمويلية', 'جاري المالك (مسحوبات وإيداعات)'];
  if (/^3/.test(c)) return ['تمويلية', 'الأرباح وحقوق الملكية الأخرى'];
  if (/^22/.test(c)) return ['تمويلية', 'القروض طويلة الأجل'];
  if (/^4/.test(c) || /^113/.test(c)) return ['تشغيلية', 'المتحصلات من العملاء والمبيعات'];
  if (/^211|^114|^5|^217/.test(c)) return ['تشغيلية', 'المدفوع للموردين والمشتريات'];
  if (/^214|^61/.test(c)) return ['تشغيلية', 'الرواتب والأجور والعمولات'];
  if (/^215|^118/.test(c)) return ['تشغيلية', 'ضريبة القيمة المضافة'];
  if (/^119/.test(c)) return ['تشغيلية', 'سلف وعهد الموظفين'];
  if (/^[67]/.test(c)) return ['تشغيلية', 'المصروفات التشغيلية الأخرى'];
  if (/^8/.test(c)) return ['تشغيلية', 'إيرادات أخرى'];
  return ['تشغيلية', 'حركات تشغيلية أخرى'];
}
function cashFlow(F) {
  const cs = new Set(cashAccList()), m = {}, add = (sec, lbl, v) => { const k = sec + '|' + lbl; const o = m[k] || (m[k] = { sec, label: lbl, inflow: 0, outflow: 0 }); if (v >= 0) o.inflow += v; else o.outflow -= v; };
  for (const j of S.journals) {
    if (!inP(j.date, F) || j.refType === 'yclose') continue;
    const ls = j.lines.filter(l => !F.b || lineBr(l, j) === F.b);
    const cl = ls.filter(l => cs.has(l.acc)); if (!cl.length) continue;
    const cashNet = r2(sum(cl, l => num(l.dr) - num(l.cr))); let flows = 0;
    for (const l of ls) { if (cs.has(l.acc)) continue; const v = r2(num(l.cr) - num(l.dr)); if (!v) continue; const [sec, lbl] = cfClass(l.acc); add(sec, lbl, v); flows += v; }
    const res = r2(cashNet - flows); if (Math.abs(res) > 0.004) add('تشغيلية', 'تحويلات بين الصناديق والفروع', res);
  }
  const open = r2(sum([...cs], a => accBalance(a, { to: F.from ? addDays(F.from, -1) : '0000-00-00', branch: F.b || undefined })));
  const close = r2(sum([...cs], a => accBalance(a, { to: F.to, branch: F.b || undefined })));
  const ord = ['تشغيلية', 'استثمارية', 'تمويلية'];
  const rows = Object.values(m).map(o => ({ ...o, inflow: r2(o.inflow), outflow: r2(o.outflow), net: r2(o.inflow - o.outflow) })).sort((a, b) => ord.indexOf(a.sec) - ord.indexOf(b.sec) || b.net - a.net);
  const secNet = s => r2(sum(rows.filter(r => r.sec === s), 'net'));
  return { rows, open, close, op: secNet('تشغيلية'), inv: secNet('استثمارية'), fin: secNet('تمويلية') };
}
R('cf-stmt', FA, 'قائمة التدفقات النقدية (تشغيلية · استثمارية · تمويلية)', F => {
  const X = cashFlow(F), net = r2(X.op + X.inv + X.fin), diff = r2(X.open + net - X.close);
  return {
    kpis: [{ t: 'النقدية أول الفترة', v: money(X.open) }, { t: 'صافي التشغيلية', v: money(X.op), cls: X.op >= 0 ? 'ok' : 'bad' }, { t: 'صافي الاستثمارية', v: money(X.inv) }, { t: 'صافي التمويلية', v: money(X.fin) }, { t: 'صافي التغير', v: money(net) }, { t: 'النقدية آخر الفترة', v: money(X.close) }, { t: 'المطابقة', v: Math.abs(diff) < 0.01 ? 'مطابقة ✓' : 'فرق ' + money(diff), cls: Math.abs(diff) < 0.01 ? 'ok' : 'bad' }],
    cols: [C('sec', 'النشاط'), C('label', 'البند'), C('inflow', 'المقبوض', 'money'), C('outflow', 'المدفوع', 'money'), C('net', 'الصافي', 'money')], rows: X.rows, total: totals(X.rows, ['inflow', 'outflow', 'net']),
    note: 'الطريقة المباشرة: كل قيد فيه صندوق أو بنك أو مدى يُصنَّف حسب الحساب المقابل — الأصول الثابتة (12) استثمارية، حقوق الملكية (3) والقروض طويلة الأجل (22) تمويلية، والباقي تشغيلي. النقدية أول الفترة + صافي التغير = النقدية آخر الفترة. التحويل بين الصناديق لا يغيّر الإجمالي.'
  };
});

/* ---------- 2) الالتزامات المالية القادمة (أسبوعياً) ---------- */
function obligations(F) {
  const t = today(), out = [];
  const wk = d => { if (d < t) return [0, 'متأخر']; const n = Math.floor(daysBetween(fcUnitStart('w', t, 'g'), d) / 7); return n === 0 ? [1, 'هذا الأسبوع'] : n === 1 ? [2, 'الأسبوع القادم'] : n < 4 ? [3, 'خلال 3–4 أسابيع'] : n < 9 ? [4, 'خلال شهرين'] : [5, 'لاحقاً']; };
  for (const d of docsOf('bill', d => live(d) && inB(d.branch, F))) { const due = billDue(d); if (due <= 0.004) continue; const dd = d.dueDate || d.date, [o, w] = wk(dd); out.push({ o, week: w, type: 'فاتورة مورد', party: partnerName(d), ref: d.no, due: dd, amount: due }); }
  // الرواتب: المستحقة غير المصروفة + تقدير مسير الشهر الحالي إن لم يُرحّل
  const acc0 = r2(-accBalance(L('salaries'), { branch: F.b || undefined }));
  if (acc0 > 0.004) { const [o, w] = wk(t); out.push({ o, week: w, type: 'رواتب مستحقة غير مصروفة', party: 'الموظفون', ref: L('salaries'), due: t, amount: acc0 }); }
  const mon = monthOf(t), done = S.payruns.some(p => p.month === mon && p.status !== 'cancelled' && (!p.branch || !F.b || p.branch === F.b));
  if (!done && typeof payrollPreview === 'function') { let est = 0; try { est = r2(sum(payrollPreview(mon, F.b || ''), 'net')); } catch (e) { est = 0; } const end = addDays(rpShiftM(mon + '-01', 1), -1); if (est > 0) { const [o, w] = wk(end); out.push({ o, week: w, type: 'مسير رواتب ' + monthName(mon) + ' (تقديري)', party: 'الموظفون', ref: '', due: end, amount: est }); } }
  // ضريبة القيمة المضافة المستحقة (المخرجات − المدخلات) — تُسدد نهاية الشهر التالي
  const vat = r2(-accBalance(L('vatOut'), { branch: F.b || undefined }) - accBalance(L('vatIn'), { branch: F.b || undefined }));
  if (vat > 0.004) { const end = addDays(rpShiftM(mon + '-01', 2), -1), [o, w] = wk(end); out.push({ o, week: w, type: 'صافي ضريبة القيمة المضافة', party: 'هيئة الزكاة والضريبة', ref: L('vatOut'), due: end, amount: vat }); }
  return out.sort((a, b) => a.o - b.o || a.due.localeCompare(b.due));
}
R('cf-oblig', FA, 'الالتزامات المالية القادمة (أسبوعياً)', F => {
  const rows = obligations(F), wk = agg(rows, r => r.o, r => r.week, ['amount']).sort(by(r => r.key));
  const cash = r2(sum(cashAccList(), a => accBalance(a, { branch: F.b || undefined })));
  const tot = sum(rows, 'amount');
  return { kpis: [...wk.map(w => ({ t: w.label, v: money(w.amount), cls: w.key === 0 ? 'bad' : '' })), { t: 'النقدية المتاحة الآن', v: money(cash) }, { t: 'الفائض / العجز', v: money(cash - tot), cls: cash - tot >= 0 ? 'ok' : 'bad' }],
    cols: [C('week', 'الأسبوع'), C('due', 'الاستحقاق'), C('type', 'النوع'), C('party', 'الجهة'), C('ref', 'المرجع'), C('amount', 'المبلغ', 'money')], rows, total: totals(rows, ['amount']),
    note: 'فواتير الموردين بالمتبقي حسب تاريخ الاستحقاق، والرواتب المستحقة غير المصروفة، وتقدير مسير الشهر الحالي إن لم يُرحّل، وصافي الضريبة المستحق. الأسبوع يبدأ السبت.' };
}, { asOf: 1 });

/* ---------- 3) المصروفات حسب الموظف ومركز التكلفة ---------- */
function expLines(F) {
  const out = [];
  for (const j of S.journals) {
    if (!inP(j.date, F) || j.refType === 'yclose') continue;
    for (const l of j.lines) {
      if (!/^[67]/.test(l.acc)) continue; const b = lineBr(l, j); if (F.b && b !== F.b) continue;
      const v = r2(num(l.dr) - num(l.cr)); if (!v) continue;
      out.push({ j, acc: l.acc, b, cc: l.cc || j.cc || '', party: l.party || '', proj: j.projectId || '', date: j.date, m: monthOf(j.date), amount: v, ref: j.ref || j.no, memo: j.memo });
    }
  }
  return out;
}
R('ex-emp', FA, 'المصروفات حسب الموظف', F => {
  const m = {};
  const add = (id, k, v) => { const o = m[id] || (m[id] = { id, name: (emp(id) || {}).name || id, sal: 0, ot: 0, comm: 0, other: 0 }); o[k] = r2(o[k] + v); };
  for (const pr of S.payruns) { if (pr.status === 'cancelled' || !inP(pr.date, F)) continue; for (const l of pr.lines || []) { if (F.b && l.branch !== F.b) continue; add(l.empId, 'sal', num(l.gross) - num(l.absenceDed)); add(l.empId, 'ot', num(l.ot)); } }
  for (const x of expLines(F)) if (x.party && emp(x.party)) add(x.party, x.acc === L('commExp') ? 'comm' : 'other', x.amount);
  const rows = Object.values(m).map(o => ({ ...o, total: r2(o.sal + o.ot + o.comm + o.other) })).filter(r => Math.abs(r.total) > 0.004).sort(by(r => r.total, true));
  return { cols: [C('name', 'الموظف'), C('sal', 'الرواتب والبدلات', 'money'), C('ot', 'العمل الإضافي', 'money'), C('comm', 'العمولات', 'money'), C('other', 'مصروفات أخرى باسمه', 'money'), C('total', 'الإجمالي', 'money')], rows, total: totals(rows, ['sal', 'ot', 'comm', 'other', 'total']),
    note: 'الرواتب من مسيرات الرواتب المرحّلة (الإجمالي − خصم الغياب)، والعمولات والمصروفات الأخرى من سطور قيود المصروفات المسجلة باسم الموظف (سند الصرف بحقل الموظف).' };
});
R('ex-cc', FA, 'المصروفات حسب مركز التكلفة', F => {
  const ls = expLines(F), T = sum(ls, 'amount');
  const rows = agg(ls, x => x.cc + '|' + x.acc, x => x.cc ? x.cc + ' ' + ccName(x.cc) : 'بدون مركز تكلفة', ['amount']).map(r => ({ ...r, acc: accLabel(r.key.split('|')[1]), share: T ? r2(r.amount / T * 100) : 0 })).sort((a, b) => a.label.localeCompare(b.label) || b.amount - a.amount);
  const byCc = agg(ls, x => x.cc, x => x.cc ? ccName(x.cc) : 'بدون مركز', ['amount']).sort(by(r => r.amount, true));
  return { kpis: byCc.slice(0, 5).map(c => ({ t: c.label, v: money(c.amount) })), cols: [C('label', 'مركز التكلفة'), C('acc', 'الحساب'), C('count', 'السطور', 'num'), C('amount', 'المبلغ', 'money'), C('share', 'النسبة من الإجمالي', 'pct')], rows, total: totals(rows, ['count', 'amount']),
    note: 'مركز التكلفة من سطر القيد أو من القيد نفسه. حسابات المصروفات 6 و7 بدون قيد إقفال السنة.' };
}, { f: ['cc'] });

/* ---------- 4) المصروفات الثابتة والمتغيرة + غير المعتادة ---------- */
const FIXED_RX = /إيجار|رواتب|أجور|بدل|إهلاك|تأمين|اشتراك|رسوم|تراخيص|إقامات|حراسة|نظافة|انترنت|إنترنت|اتصالات/;
const VAR_RX = /عمول|شحن|نقل|تغليف|تركيب|ضيافة|صيانة|خصم|تسويق|إعلان|دعاية|عجز|تالف|مفقود|فروق/;
function expBehavior(code, F) {
  const n = accName(code);
  if (FIXED_RX.test(n)) return ['ثابت', 'حسب نوع الحساب'];
  if (VAR_RX.test(n)) return ['متغير', 'حسب نوع الحساب'];
  const to = F.to || today(), vs = [];
  for (let k = 1; k <= 6; k++) { const s = rpShiftM(monthOf(to) + '-01', -k), e = addDays(rpShiftM(s, 1), -1); vs.push(r2(accBalance(code, { from: s, to: e, branch: F.b || undefined }))); }
  const act = vs.filter(v => Math.abs(v) > 0.004); if (act.length < 3) return ['غير محدد', 'بيانات أقل من 3 أشهر'];
  const avg = sum(act, v => v) / act.length, sd = Math.sqrt(sum(act, v => (v - avg) ** 2) / act.length), cv = avg ? Math.abs(sd / avg) : 0;
  return cv <= 0.25 ? ['ثابت', 'تذبذب منخفض ' + fmt(cv * 100, 0) + '%'] : ['متغير', 'تذبذب ' + fmt(cv * 100, 0) + '%'];
}
R('ex-fixvar', FA, 'المصروفات الثابتة والمتغيرة', F => {
  const rows = agg(expLines(F), x => x.acc, x => accLabel(x.acc), ['amount']).map(r => { const [k, why] = expBehavior(r.key, F); return { ...r, kind: k, why }; }).sort((a, b) => a.kind.localeCompare(b.kind) || b.amount - a.amount);
  const fx = sum(rows.filter(r => r.kind === 'ثابت'), 'amount'), vr = sum(rows.filter(r => r.kind === 'متغير'), 'amount'), T = sum(rows, 'amount');
  const ns = (() => { try { return fcRun({ from: F.from, to: F.to, b: F.b }).SL.net; } catch (e) { return 0; } })();
  return { kpis: [{ t: 'الثابتة', v: money(fx), s: T ? pct(fx / T * 100) : '' }, { t: 'المتغيرة', v: money(vr), s: T ? pct(vr / T * 100) : '' }, { t: 'غير محدد', v: money(T - fx - vr) }, { t: 'المتغيرة ÷ صافي المبيعات', v: ns ? pct(vr / ns * 100) : '—' }],
    cols: [C('label', 'الحساب'), C('kind', 'السلوك'), C('why', 'أساس التصنيف'), C('amount', 'المبلغ', 'money')], rows, total: totals(rows, ['amount']),
    note: 'التصنيف أولاً بنوع الحساب (الإيجار والرواتب والإهلاك والتأمين ثابتة؛ العمولات والشحن والتركيب والتسويق متغيرة)، وإلا بتذبذب الرصيد الشهري لآخر 6 أشهر: معامل الاختلاف ≤ 25% ثابت وأكثر متغير.' };
});
R('ex-unusual', FA, 'المصروفات غير المعتادة', F => {
  const ls = expLines(F), lim = num(F.n) || 150, rows = [];
  for (const g of agg(ls, x => x.acc, x => accLabel(x.acc), ['amount'])) {
    const avg = fcAccAvg(g.key, F.from || monthOf(today()) + '-01', F.b), mx = ls.filter(x => x.acc === g.key).sort(by(x => x.amount, true))[0];
    const months = Math.max(1, (+F.to.slice(0, 4) * 12 + +F.to.slice(5, 7)) - (+(F.from || F.to).slice(0, 4) * 12 + +(F.from || F.to).slice(5, 7)) + 1), base = r2(avg * months);
    const ratio = base > 0.004 ? r2(g.amount / base * 100) : null;
    if (ratio == null ? g.amount > 0.004 : ratio >= lim) rows.push({ label: g.label, amount: g.amount, base, ratio: ratio == null ? 'جديد' : pct(ratio), big: mx ? mx.amount : 0, bigRef: mx ? (mx.ref + ' · ' + mx.date) : '' });
  }
  rows.sort(by(r => r.amount - r.base, true));
  return { kpis: [{ t: 'حسابات تجاوزت المعتاد', v: rows.length, cls: rows.length ? 'warn' : 'ok' }, { t: 'الزيادة عن المعتاد', v: money(sum(rows, r => Math.max(0, r.amount - r.base))) }],
    cols: [C('label', 'الحساب'), C('amount', 'مصروف الفترة', 'money'), C('base', 'المعتاد (متوسط 6 أشهر × أشهر الفترة)', 'money'), C('ratio', 'النسبة من المعتاد'), C('big', 'أكبر قيد', 'money'), C('bigRef', 'مرجع أكبر قيد')], rows,
    total: totals(rows, ['amount', 'base']), note: 'المعتاد = متوسط المصروف الشهري للحساب في الأشهر الستة السابقة لبداية الفترة × عدد أشهر الفترة. يظهر الحساب إذا بلغ ' + lim + '% من المعتاد أو أكثر، أو كان جديداً بلا تاريخ سابق.' };
}, { f: ['n'], fn: 'حد التنبيه % من المعتاد', nd: 150 });

/* ---------- 5) الاعتماد على الموردين وتركّز المشتريات ---------- */
R('p-concent', 'المشتريات', 'الاعتماد على الموردين وتركّز المشتريات', F => {
  const rows = agg(buyLines(F), l => l.partner, l => (supp(l.partner) || {}).name || '—', ['total']).sort(by(r => r.total, true));
  const T = sum(rows, 'total'); let cum = 0, hhi = 0;
  for (const r of rows) { r.share = T ? r2(r.total / T * 100) : 0; cum += r.share; r.cum = r2(Math.min(100, cum)); hhi += r.share * r.share; r.level = r.share >= 40 ? 'اعتماد عالٍ' : r.share >= 20 ? 'متوسط' : 'منخفض'; r.items = new Set(buyLines(F).filter(l => l.partner === r.key).map(l => l.itemId)).size; }
  const top3 = sum(rows.slice(0, 3), 'share');
  const lvl = hhi >= 2500 ? 'تركّز عالٍ' : hhi >= 1500 ? 'تركّز متوسط' : 'متنوع';
  return { kpis: [{ t: 'عدد الموردين', v: rows.length }, { t: 'حصة أكبر مورد', v: pct(rows[0] ? rows[0].share : 0), cls: rows[0] && rows[0].share >= 40 ? 'warn' : '' }, { t: 'حصة أكبر 3', v: pct(top3) }, { t: 'مؤشر التركّز HHI', v: fmt(hhi, 0) + ' · ' + lvl, cls: hhi >= 2500 ? 'warn' : 'ok' }],
    cols: [C('label', 'المورد'), C('count', 'السطور', 'num'), C('items', 'الأصناف', 'num'), C('total', 'المشتريات قبل الضريبة', 'money'), C('share', 'الحصة', 'pct'), C('cum', 'الحصة التراكمية', 'pct'), C('level', 'مستوى الاعتماد')], rows, total: totals(rows, ['count', 'total']),
    note: 'من سندات الاستلام وفواتير الموردين المباشرة. الحصة 40% فأكثر = اعتماد عالٍ. مؤشر HHI = مجموع مربعات الحصص: أقل من 1500 متنوع، 1500–2500 متوسط، 2500 فأكثر تركّز عالٍ.' };
});

/* ---------- 6) التحصيل والمتعثرون وتحليل الديون ---------- */
function collRows(F) {
  const ar = L('ar'), m = {}, from = F.from || '0000-00-00';
  for (const j of S.journals) {
    if (j.date > F.to || j.refType === 'yclose') continue;
    for (const l of j.lines) {
      if (l.acc !== ar || !l.party) continue; if (F.b && lineBr(l, j) !== F.b) continue;
      const o = m[l.party] || (m[l.party] = { id: l.party, open: 0, sales: 0, coll: 0, ret: 0 });
      const v = num(l.dr) - num(l.cr);
      if (j.date < from) o.open += v; else if (v > 0) o.sales += v; else if (j.refType === 'sret') o.ret -= v; else o.coll -= v;
    }
  }
  const od = {};
  for (const d of docsOf('inv', d => live(d) && inB(d.branch, F) && d.date <= F.to)) {
    const due = invDue(d); if (due <= 0.004) continue; const c = cust(d.partner) || {}, dd = d.dueDate || addDays(d.date, num(c.creditDays) || 0);
    if (dd >= F.to) continue; const o = od[d.partner] || (od[d.partner] = { amt: 0, days: 0 }); o.amt += due; o.days = Math.max(o.days, daysBetween(dd, F.to));
  }
  return Object.values(m).map(o => { const c = cust(o.id) || {}, base = o.open + o.sales - o.ret, bal = r2(base - o.coll), x = od[o.id] || { amt: 0, days: 0 };
    return { id: o.id, name: c.name || o.id, open: r2(o.open), sales: r2(o.sales), ret: r2(o.ret), coll: r2(o.coll), bal, rate: base > 0.004 ? r2(o.coll / base * 100) : null, over: r2(x.amt), days: x.days, limit: num(c.creditLimit) };
  }).filter(r => Math.abs(r.bal) > 0.004 || r.sales || r.coll);
}
R('ar-coll', FA, 'نسبة التحصيل من العملاء', F => {
  const rows = collRows(F).sort(by(r => r.bal, true)), base = sum(rows, r => r.open + r.sales - r.ret), coll = sum(rows, 'coll');
  const days = F.from ? daysBetween(F.from, F.to) + 1 : 365, crs = sum(rows, 'sales'), bal = sum(rows, 'bal');
  return { kpis: [{ t: 'المحصّل', v: money(coll) }, { t: 'نسبة التحصيل', v: base ? pct(coll / base * 100) : '—', cls: base && coll / base >= 0.7 ? 'ok' : 'warn' }, { t: 'رصيد العملاء', v: money(bal) }, { t: 'متوسط فترة التحصيل DSO', v: crs ? fmt(bal / (crs / days), 0) + ' يوم' : '—' }, { t: 'المتأخر', v: money(sum(rows, 'over')), cls: 'warn' }],
    cols: [C('name', 'العميل'), C('open', 'رصيد أول الفترة', 'money'), C('sales', 'المبيعات الآجلة', 'money'), C('ret', 'المرتجعات', 'money'), C('coll', 'المحصّل', 'money'), C('bal', 'الرصيد', 'money'), C('rate', 'نسبة التحصيل', 'pct'), C('over', 'المتأخر', 'money')], rows, total: totals(rows, ['open', 'sales', 'ret', 'coll', 'bal', 'over']),
    note: 'من حساب العملاء ' + L('ar') + ': نسبة التحصيل = المحصّل ÷ (رصيد أول الفترة + المبيعات الآجلة − المرتجعات). المبيعات النقدية لا تمر على حساب العملاء فلا تدخل. DSO = الرصيد ÷ متوسط المبيعات الآجلة اليومية.' };
});
R('ar-default', FA, 'العملاء المتعثرون', F => {
  const lim = num(F.n) || 30, rows = collRows({ ...F, from: '' }).filter(r => r.over > 0.004 && r.days >= lim).map(r => ({ ...r, risk: r.days > 90 ? 'عالي' : r.days > 60 ? 'متوسط' : 'منخفض', overLimit: r.limit && r.bal > r.limit ? 'تجاوز الحد' : '' })).sort(by(r => r.over, true));
  return { kpis: [{ t: 'عدد المتعثرين', v: rows.length, cls: rows.length ? 'warn' : 'ok' }, { t: 'إجمالي المتأخر', v: money(sum(rows, 'over')) }, { t: 'أكثر من 90 يوماً', v: money(sum(rows.filter(r => r.days > 90), 'over')), cls: 'bad' }],
    cols: [C('name', 'العميل'), C('bal', 'الرصيد', 'money'), C('over', 'المتأخر عن الاستحقاق', 'money'), C('days', 'أقدم تأخير (يوم)', 'num'), C('risk', 'المخاطرة'), C('limit', 'حد الائتمان', 'money'), C('overLimit', 'الحد')], rows, total: totals(rows, ['bal', 'over']),
    note: 'المتعثر = عليه بيانات بيع تجاوزت تاريخ الاستحقاق (تاريخ الاستحقاق أو تاريخ بيان البيع + أيام الائتمان) بـ ' + lim + ' يوماً فأكثر حتى تاريخ التقرير.' };
}, { asOf: 1, f: ['n'], fn: 'أيام التأخير (حد أدنى)', nd: 30 });
R('ar-debt', FA, 'تحليل الديون حسب العمر والمخاطرة', F => {
  const rows = agingRows('c', F).map(r => ({ ...r, risk: r.b90p > 0 ? 'عالي' : r.b90 > 0 ? 'متوسط' : r.b30 + r.b60 > 0 ? 'منخفض' : 'سليم', overdue: r2(r.b30 + r.b60 + r.b90 + r.b90p) })).sort(by(r => r.overdue, true));
  const T = sum(rows, 't'), O = sum(rows, 'overdue');
  return { kpis: [{ t: 'إجمالي الديون', v: money(T) }, { t: 'المتأخر', v: money(O), s: T ? pct(O / T * 100) : '' }, { t: 'أكثر من 90 يوماً', v: money(sum(rows, 'b90p')), cls: 'bad' }, { t: 'عملاء بمخاطرة عالية', v: rows.filter(r => r.risk === 'عالي').length }],
    cols: [...agingCols.slice(0, 6), C('overdue', 'المتأخر', 'money'), agingCols[6], C('risk', 'المخاطرة')], rows, total: totals(rows, ['cur', 'b30', 'b60', 'b90', 'b90p', 'overdue', 't']),
    note: 'المتبقي على كل بيان بيع موزّع على أعمار الاستحقاق. المخاطرة: عالي = عليه ديون أكثر من 90 يوماً، متوسط = 61–90، منخفض = 1–60.' };
}, { asOf: 1 });

/* ---------- 7) التكلفة التقديرية والفعلية للمشاريع ---------- */
function projEstimate(p) {
  const src = docsOf('so', d => live(d) && d.projectId === p.id), q = src.length ? src : docsOf('quote', d => d.projectId === p.id && d.status !== 'cancelled');
  let mat = 0, lab = 0;
  for (const d of q) for (const l of d.lines || []) { const it = item(l.itemId) || {}; if (it.dept === 'خدمات التركيب' || !isStock(it)) lab += num(l.qty) * num(l.cost ?? it.cost); else mat += num(l.qty) * num(l.cost ?? it.cost); }
  if (num(p.estCost)) return { mat: r2(num(p.estMat) || num(p.estCost) - num(p.estLab)), lab: r2(num(p.estLab)), src: 'مدخل في المشروع' };
  return { mat: r2(mat), lab: r2(lab), src: src.length ? 'أوامر البيع' : q.length ? 'عروض الأسعار' : '—' };
}
R('pr-estact', 'المشاريع والتركيب', 'التكلفة التقديرية مقابل الفعلية للمشاريع', F => {
  const rows = S.projects.filter(p => p.status !== 'ملغي').map(p => {
    const E = projEstimate(p); let mat = 0, inst = 0, oth = 0;
    for (const j of S.journals) { if (j.projectId !== p.id) continue; for (const l of j.lines) { const v = num(l.dr) - num(l.cr); if (/^51/.test(l.acc) || /^53/.test(l.acc)) mat += v; else if (/^52/.test(l.acc)) inst += v; else if (/^[67]/.test(l.acc)) oth += v; } }
    const act = r2(mat + inst + oth), est = r2(E.mat + E.lab);
    return { name: p.name, st: p.status, src: E.src, eMat: E.mat, eLab: E.lab, est, aMat: r2(mat), aInst: r2(inst), aOth: r2(oth), act, var: r2(act - est), varP: est ? r2((act - est) / est * 100) : 0 };
  });
  return { kpis: [{ t: 'التقديري', v: money(sum(rows, 'est')) }, { t: 'الفعلي', v: money(sum(rows, 'act')) }, { t: 'الانحراف', v: money(sum(rows, 'var')), cls: sum(rows, 'var') > 0 ? 'bad' : 'ok' }, { t: 'مشاريع تجاوزت التقدير', v: rows.filter(r => r.est && r.var > 0.004).length }],
    cols: [C('name', 'المشروع'), C('st', 'الحالة'), C('src', 'مصدر التقدير'), C('eMat', 'مواد تقديري', 'money'), C('eLab', 'تركيب وعمالة تقديري', 'money'), C('est', 'إجمالي التقديري', 'money'), C('aMat', 'مواد فعلي', 'money'), C('aInst', 'تركيب فعلي', 'money'), C('aOth', 'مصروفات أخرى', 'money'), C('act', 'إجمالي الفعلي', 'money'), C('var', 'الانحراف', 'money'), C('varP', 'الانحراف %', 'pct')], rows,
    total: totals(rows, ['eMat', 'eLab', 'est', 'aMat', 'aInst', 'aOth', 'act', 'var']),
    note: 'التقديري = تكلفة سطور أوامر البيع المرتبطة بالمشروع (أو عروض الأسعار إن لم توجد) بتكلفة الصنف: المواد للأصناف المخزنية، والتركيب والعمالة لأصناف الخدمات. الفعلي من القيود المرتبطة بالمشروع: المواد 51 و53، التركيب 52، والمصروفات 6 و7. الانحراف الموجب = تجاوز التقدير.' };
}, { cost: 1 });

/* ---------- 8) ترتيب أداء الموظفين المركّب ---------- */
R('s-empperf', 'المبيعات', 'ترتيب أداء الموظفين (مبيعات · ربح · تحصيل · مرتجعات)', F => {
  const ls = saleLines(F), rs = retLines(F), m = {}, cost = canCost();
  const o = id => m[id] || (m[id] = { id, name: userName(id) || '—', net: 0, cost: 0, inv: new Set(), ret: 0, tot: 0, paid: 0 });
  for (const l of ls) { const x = o(l.seller || ''); x.net += l.net; x.cost += l.cost; x.inv.add(l.doc.id); }
  for (const x of Object.values(m)) for (const id of x.inv) { const d = S.docs.find(z => z.id === id); if (!d) continue; const t = docTotals(d).total; x.tot += t; x.paid += Math.min(t, invPaid(d)); }
  for (const r of rs) { const s = r.doc.seller || ((r.doc.srcId && S.docs.find(z => z.id === r.doc.srcId)) || {}).seller || ''; o(s).ret += r.net; }
  const rows = Object.values(m).filter(x => x.inv.size || x.ret).map(x => ({ name: x.name, n: x.inv.size, net: r2(x.net), ret: r2(x.ret), retP: x.net ? r2(x.ret / x.net * 100) : 0, gp: r2(x.net - x.ret - x.cost), gpm: x.net ? r2((x.net - x.ret - x.cost) / x.net * 100) : 0, coll: x.tot ? r2(x.paid / x.tot * 100) : 0 }));
  const mx = k => Math.max(1e-9, ...rows.map(r => r[k]));
  const W = cost ? { net: 40, gp: 30, coll: 20, ret: 10 } : { net: 60, coll: 25, ret: 15 };
  for (const r of rows) r.score = r2((W.net * Math.max(0, r.net) / mx('net')) + (cost ? W.gp * Math.max(0, r.gp) / mx('gp') : 0) + W.coll * r.coll / 100 + W.ret * Math.max(0, 1 - r.retP / 20));
  rows.sort(by(r => r.score, true)); rows.forEach((r, i) => r.rank = i + 1);
  const cols = [C('rank', 'الترتيب', 'num'), C('name', 'الموظف / البائع'), C('n', 'بيانات البيع', 'num'), C('net', 'صافي المبيعات', 'money'), C('ret', 'المرتجعات', 'money'), C('retP', 'نسبة المرتجع', 'pct')];
  if (cost) cols.push(C('gp', 'مجمل الربح', 'money'), C('gpm', 'هامش الربح', 'pct'));
  cols.push(C('coll', 'نسبة التحصيل', 'pct'), C('score', 'الدرجة من 100', 'num'));
  return { kpis: rows.slice(0, 3).map(r => ({ t: '#' + r.rank + ' ' + r.name, v: fmt(r.score, 1) + ' درجة' })), cols, rows, total: totals(rows, cost ? ['n', 'net', 'ret', 'gp'] : ['n', 'net', 'ret']),
    note: 'الدرجة = ' + (cost ? 'صافي المبيعات 40 + مجمل الربح 30 + التحصيل 20 + المرتجعات 10' : 'صافي المبيعات 60 + التحصيل 25 + المرتجعات 15') + '. المبيعات والربح نسبةً لأعلى موظف، والتحصيل = المدفوع من بيانات بيعه ÷ إجماليها، والمرتجعات تنقص الدرجة حتى تبلغ 20% من مبيعاته.' };
});

/* ---------- 9) «تقاريري» — بيانات المستخدم نفسه فقط ---------- */
R('my-sales', RP_OWN_CAT, 'بيانات بيعي', F => {
  const m = {}; for (const l of saleLines(F)) { const o = m[l.doc.id] || (m[l.doc.id] = { no: l.no, date: l.date, c: partnerName(l.doc), total: 0, net: 0, qty: 0 }); o.total += l.total; o.net += l.net; o.qty += l.qty; }
  const rows = Object.values(m).map(o => { const d = S.docs.find(x => x.no === o.no) || {}; return { ...o, total: r2(o.total), net: r2(o.net), due: d.id ? Math.max(0, invDue(d)) : 0 }; });
  return { kpis: [{ t: 'عدد بيانات بيعي', v: rows.length }, { t: 'مبيعاتي شامل الضريبة', v: money(sum(rows, 'total')) }, { t: 'المتبقي على عملائي', v: money(sum(rows, 'due')) }],
    cols: [C('no', 'بيان البيع'), C('date', 'التاريخ'), C('c', 'العميل'), C('qty', 'الكمية', 'num'), C('total', 'الإجمالي شامل الضريبة', 'money'), C('net', 'الصافي', 'money'), C('due', 'المتبقي', 'money')], rows, total: totals(rows, ['qty', 'total', 'net', 'due']), note: 'بيانات بيعك فقط (أنت البائع أو البائع المشارك).' };
}, { own: 1 });
R('my-items', RP_OWN_CAT, 'مبيعاتي حسب الصنف', F => {
  const rows = agg(saleLines(F), l => l.itemId, l => l.code + ' ' + l.name, ['qty', 'total']).sort(by(r => r.total, true));
  return { cols: [C('label', 'الصنف'), C('count', 'السطور', 'num'), C('qty', 'الكمية', 'num'), C('total', 'المبيعات شامل الضريبة', 'money')], rows, total: totals(rows, ['count', 'qty', 'total']), note: 'من بيانات بيعك فقط.' };
}, { own: 1 });
R('my-cust', RP_OWN_CAT, 'عملائي ومتابعة التحصيل', F => {
  const m = {}; for (const l of saleLines(F)) { const o = m[l.partner] || (m[l.partner] = { c: partnerName(l.doc), docs: new Set(), total: 0 }); o.docs.add(l.doc.id); o.total += l.total; }
  const rows = Object.values(m).map(o => ({ c: o.c, n: o.docs.size, total: r2(o.total), due: r2(sum([...o.docs], id => { const d = S.docs.find(x => x.id === id); return d ? Math.max(0, invDue(d)) : 0; })) })).sort(by(r => r.due, true));
  return { cols: [C('c', 'العميل'), C('n', 'بيانات البيع', 'num'), C('total', 'المبيعات', 'money'), C('due', 'المتبقي من بيانات بيعي', 'money')], rows, total: totals(rows, ['n', 'total', 'due']), note: 'العملاء من بيانات بيعك فقط، والمتبقي على بيانات بيعك أنت (لا يظهر رصيد العميل الكامل).' };
}, { own: 1 });
R('my-ret', RP_OWN_CAT, 'مرتجعات بيانات بيعي', F => {
  const rows = agg(retLines(F), r => r.doc.id, r => r.doc.no, ['qty', 'total']).map(r => { const d = S.docs.find(x => x.id === r.key) || {}; return { no: r.label, date: d.date, c: partnerName(d), reason: d.reason || '', qty: r.qty, total: r.total }; });
  return { cols: [C('no', 'المرتجع'), C('date', 'التاريخ'), C('c', 'العميل'), C('reason', 'السبب'), C('qty', 'الكمية', 'num'), C('total', 'القيمة', 'money')], rows, total: totals(rows, ['qty', 'total']), note: 'مرتجعات بيانات بيعك فقط.' };
}, { own: 1 });
