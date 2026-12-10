/** مؤشر الأهداف الجارية للبطاقات (محقق / الكل) */
function goalKpi() {
  if (typeof visibleTargets !== 'function') return [];
  try {
    const t0 = today(), rows = goalRows(visibleTargets().filter(t => t.from <= t0 && t.to >= t0)); if (!rows.length) return [];
    const ok = rows.filter(r => /محقق|تجاوز/.test(r.st)).length;
    return [dkpi('الأهداف الجارية المحققة', ok + ' / ' + rows.length, { cls: ok ? 'ok' : '', href: '#/comm?t=goals', s: 'متوسط الإنجاز ' + pct(sum(rows, r => Math.min(100, r.a.pct)) / rows.length) })];
  } catch (e) { console.warn(e); return []; }
}
/* ===================== المرحلة 6: لوحة التحكم حسب الدور ===================== */
/** الأقسام الظاهرة لكل دور */
function dashProfile(role) {
  const all = { sales: 1, branches: 1, finance: 1, stock: 1, leads: 1 };
  return ({
    owner: all, gm: all,
    accountant: { sales: 1, branches: 1, finance: 1, stock: 0, leads: 0 },
    branch_manager: { sales: 1, branches: 0, finance: 1, stock: 1, leads: 1 },
    sales_manager: { sales: 1, branches: 1, finance: 0, stock: 0, leads: 1 },
    seller: { sales: 1, branches: 0, finance: 0, stock: 0, leads: 1 },
    cashier: { sales: 1, branches: 0, finance: 0, stock: 0, leads: 0 },
    storekeeper: { sales: 0, branches: 0, finance: 0, stock: 1, leads: 0 },
    hr: { sales: 0, branches: 0, finance: 0, stock: 0, leads: 0 }
  })[role] || all;
}
/** أعمار المخزون بالقيمة لكل قسم كأشرطة مكدّسة */
function dashAges(B) {
  const rep = REPORTS.find(r => r.id === 'i-rollage'); if (!rep) return '';
  const o = rep.run({ to: today(), b: B || '' }), rows = o.rows.slice(0, 6);
  if (!rows.length) return '<p class="muted small">لا يوجد مخزون.</p>';
  const mx = Math.max(...rows.map(r => r.t)), cls = ['a0', 'a1', 'a2', 'a3'], lb = ['0-90', '91-180', '181-365', '+365'];
  return `<div class="ages">${rows.map(r => `<a class="hb" href="#/reports?r=i-rollage" title="${esc(r.dept)}: ${esc(money(r.t))}"><span class="hb-k">${esc(r.dept)}</span><span class="hb-t stack" style="width:${Math.max(3, r.t / mx * 100).toFixed(1)}%">${[0, 1, 2, 3].map(i => r['v' + i] ? `<i class="${cls[i]}" style="width:${(r['v' + i] / r.t * 100).toFixed(1)}%" title="${lb[i]} يوم: ${esc(money(r['v' + i]))}"></i>` : '').join('')}</span><span class="hb-v">${esc(short(r.t))}</span></a>`).join('')}</div>
    <div class="lg small">${lb.map((l, i) => `<i class="${cls[i]}"></i>${l} يوم`).join(' ')}</div>`;
}
function roleCard(u, B, R0) {
  const t = today(), bs = myBranches().filter(b => !B || b.id === B), inB2 = id => bs.some(b => b.id === id), links = x => `<div class="toolbar">${x.map(([h, l]) => `<a class="btn sm" href="${h}">${l}</a>`).join('')}</div>`;
  const resSoon = S.rolls.filter(r => resActive(r) && inB2(r.branch) && daysBetween(t, r.res.until) <= 2 && rollRemaining(r.id) > 0.0001);
  const card = (title, k, extra = '') => `<div class="card role-card"><h3>${esc(title)} <small class="muted">— ${esc(ROLES[u.role] || '')}</small></h3><div class="kpis mini">${k.join('')}</div>${extra}</div>`;
  switch (u.role) {
    case 'owner': case 'gm': {
      const cl = CLOSE_TASKS(monthOf(addDays(t.slice(0, 8) + '01', -1))), done = cl.filter(x => x.st === 'تم').length;
      return `<div class="grid2"><div class="card"><h3>أعمار المخزون بالقيمة <a class="small" href="#/reports?r=i-rollage">التفاصيل</a></h3>${dashAges(B)}</div>
        ${card('الإقفال والرقابة', [dkpi('مهام إقفال الشهر الماضي', done + ' / ' + cl.length, { cls: done === cl.length ? 'ok' : 'warn', href: '#/reports?r=c-close-list&month=' + monthOf(addDays(t.slice(0, 8) + '01', -1)) }), dkpi('الفترات', S.settings.lockTo ? 'مقفلة حتى ' + S.settings.lockTo : 'مفتوحة', { cls: S.settings.lockTo ? 'ok' : 'warn', href: '#/reports?r=c-lock' }), dkpi('بيع تحت التكلفة (الشهر)', REPORTS.find(r => r.id === 'k-below-cost').run({ from: t.slice(0, 8) + '01', to: t, b: B }).rows.length, { href: '#/reports?r=k-below-cost' }), dkpi('قيود يدوية على المخزون', REPORTS.find(r => r.id === 'k-manual-inv').run({ from: '', to: t }).rows.length, { href: '#/reports?r=k-manual-inv' })])}</div>`;
    }
    case 'accountant': {
      const cash = r2(sum(postable().filter(a => isCashAcc(a.code)), a => accBalance(a.code))), ap30 = r2(sum(docsOf('bill', d => live(d) && billDue(d) > 0.004 && (d.dueDate || d.date) <= addDays(t, 30)), d => billDue(d)));
      const m = monthOf(addDays(t.slice(0, 8) + '01', -1)), cl = CLOSE_TASKS(m), done = cl.filter(x => x.st === 'تم').length, rec = REPORTS.find(r => r.id === 'i-recon').run({ to: t }), df = rec.kpis[2];
      return card('المحاسبة اليوم', [dkpi('النقد والبنوك', money(cash), { href: '#/cash' }), dkpi('للموردين خلال 30 يوم', money(ap30), { href: '#/reports?r=p-billsdue', cls: ap30 ? 'warn' : '' }), dkpi('مطابقة المخزون', df.v, { cls: df.cls, href: '#/reports?r=i-recon' }), dkpi('إقفال ' + monthName(m), done + ' / ' + cl.length, { cls: done === cl.length ? 'ok' : 'warn', href: '#/reports?r=c-close-list&month=' + m })], links([['#/journals', 'القيود اليومية'], ['#/reports?r=acc-tb', 'ميزان المراجعة'], ['#/reports?r=acc-vat', 'إقرار الضريبة'], ['#/reports?r=c-bank-rec', 'المطابقة البنكية']]));
    }
    case 'branch_manager': {
      const sales = d0 => r2(sum(docsOf('inv', d => live(d) && d.date === d0 && inB2(d.branch)), d => docTotals(d).total));
      const toDeliver = docsOf('so', d => live(d) && inB2(d.branch) && remainingLines(d, 'dn').length).length, incoming = docsOf('trf', d => d.status === 'sent' && inB2(d.toBranch)).length;
      return card('فرعك اليوم', [dkpi('مبيعات اليوم', money(sales(t)), { d: delta(sales(t), sales(addDays(t, -1))).replace('عن السابقة', 'عن أمس') }), dkpi('أوامر بيع للتسليم', toDeliver, { href: '#/list/so', cls: toDeliver ? 'warn' : '' }), dkpi('تحويلات واردة', incoming, { href: '#/list/trf', cls: incoming ? 'warn' : '' }), dkpi('حجوزات تنتهي خلال يومين', resSoon.length, { href: '#/reports?r=i-res-roll', cls: resSoon.length ? 'warn' : '' })], links([['#/pos', '🛒 نقطة البيع'], ['#/doc/quote/new', 'عرض سعر'], ['#/reports?r=i-reserved', 'المتاح للبيع'], ['#/reports?r=d-branch-card', 'بطاقة أداء الفرع']]));
    }
    case 'sales_manager': {
      const m0 = t.slice(0, 8) + '01', scope = new Set(commScope().map(e => e.id)), st = sellerStats(m0, t, B).filter(r => scope.has(r.emp)).sort(by(r => r.after, true));
      const tg = r2(sum(st, 'target')), sales = r2(sum(st, 'after')), drafts = (S.commCycles || []).filter(c => c.status === 'draft').length;
      return card('فريق المبيعات هذا الشهر', [dkpi('صافي مبيعات الفريق', money(sales), { href: '#/comm' }), dkpi('تحقيق الهدف', tg ? pct(sales / tg * 100) : '—', { cls: tg && sales >= tg ? 'ok' : '' }), dkpi('الأفضل', st[0] ? st[0].name : '—', { s: st[0] ? money(st[0].after) : '' }), dkpi('العمولات التقديرية', money(sum(st, 'est'))), dkpi('دورات تنتظر الاعتماد', drafts, { cls: drafts ? 'warn' : 'ok', href: '#/comm?t=cycles' }), ...goalKpi()]);
    }
    case 'seller': case 'cashier': {
      const mine = (f, to) => docsOf('inv', d => live(d) && d.date >= f && d.date <= to && (d.seller === u.id || d.by === u.name));
      const td = mine(t, t), mo = mine(t.slice(0, 8) + '01', t), quotes = docsOf('quote', d => live(d) && (d.seller === u.id || d.by === u.name) && !S.docs.some(x => x.type === 'so' && x.srcId === d.id)).length;
      const myRes = resSoon.filter(r => r.res.by === u.name);
      const myE = u.role === 'seller' && typeof myEmp === 'function' ? myEmp() : null, myComm = myE ? (sellerStats(t.slice(0, 8) + '01', t).find(r => r.emp === myE.id) || { est: 0, target: 0, ach: 0 }) : null;
      return card('مبيعاتي', [dkpi('اليوم', money(sum(td, d => docTotals(d).total)), { s: td.length + ' بيان بيع' }), dkpi('هذا الشهر', money(sum(mo, d => docTotals(d).total)), { s: mo.length + ' بيان بيع' }), dkpi('عروض أسعار مفتوحة', quotes, { href: '#/list/quote' }), dkpi('حجوزاتي تنتهي قريباً', myRes.length, { cls: myRes.length ? 'warn' : '', href: '#/reports?r=i-res-roll' }), ...(myComm ? [dkpi('عمولتي التقديرية هذا الشهر', money(myComm.est), { cls: 'ok', href: '#/comm?t=mine', s: myComm.target ? 'الهدف ' + pct(myComm.ach) : '' }), ...goalKpi()] : [])], links([['#/pos', '🛒 نقطة البيع'], ['#/doc/quote/new', 'عرض سعر جديد'], ['#/rolls', 'الرولات المتاحة'], ['#/leads', 'العملاء المحتملون']]));
    }
    case 'storekeeper': {
      const inT = docsOf('trf', d => d.status === 'sent' && inB2(d.toBranch)), outT = docsOf('trf', d => d.status === 'sent' && inB2(d.branch));
      const binB = bs.filter(b => hasBins(b.id)), noLoc = S.rolls.filter(r => binB.some(b => b.id === r.branch) && !r.loc && rollRemaining(r.id) > 0.0001).length;
      const due = binB.reduce((a, b) => a + abcDue(b.id).length, 0), open = (S.counts || []).filter(c => c.status === 'open' && inB2(c.branch)).length;
      const rem = S.rolls.filter(r => inB2(r.branch) && rollStatus(r) === 'بواقي').length;
      return card('المستودع اليوم', [dkpi('تحويلات واردة للاستلام', inT.length, { cls: inT.length ? 'warn' : 'ok', href: '#/list/trf' }), dkpi('مرسلة لم تُستلم', outT.length, { href: '#/reports?r=k-trf-recon' }), dkpi('جرد دوري مستحق (ABC)', due, { cls: due ? 'warn' : 'ok', href: '#/reports?r=k-abc-plan' }), dkpi('جلسات جرد مفتوحة', open, { href: '#/count' }), dkpi('رولات بدون موقع', noLoc, { cls: noLoc ? 'warn' : 'ok', href: '#/reports?r=i-bins' }), dkpi('بواقي رولات', rem, { href: '#/rolls?st=' + encodeURIComponent('بواقي') }), dkpi('حجوزات تنتهي خلال يومين', resSoon.length, { href: '#/reports?r=i-res-roll' })], links([['#/rolls', 'الرولات'], ['#/count', '📋 الجرد'], ['#/doc/trf/new', 'تحويل جديد'], ['#/labels', '🏷 الملصقات']]));
    }
    case 'hr': {
      const pendReq = (S.requests || []).filter(r => r.status === 'pending').length, emps = S.employees.filter(e => e.active !== false).length, pay = (S.payruns || []).some(p => p.month === monthOf(t) && p.status === 'posted');
      return card('الموارد البشرية', [dkpi('الموظفون', emps, { href: '#/employees' }), dkpi('نماذج قيد الاعتماد', pendReq, { href: '#/requests', cls: pendReq ? 'warn' : '' }), dkpi('مسير هذا الشهر', pay ? 'مرحّل' : 'غير مرحّل', { cls: pay ? 'ok' : 'warn', href: '#/payroll' })], links([['#/forms', 'النماذج'], ['#/payroll', 'المسير']]));
    }
  }
  return '';
}
