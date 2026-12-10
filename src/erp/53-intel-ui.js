/* =====================================================================
   منظومة الذكاء المالي والإداري — الواجهة (#/intel) + تقارير مركز التقارير
   ===================================================================== */
const IX_TABS = [
  ['exec', '🎯 اللوحة التنفيذية', 'ix_view'], ['fin', '💰 الذكاء المالي', 'ix_view'], ['furn', '🧵 المفروشات والرولات', 'ix_view'],
  ['inv', '📦 الذكاء المخزني', 'ix_view'], ['ctrl', '🛡 الرقابة ومنع الخسائر', 'ix_ctrl'], ['emp', '👥 أداء الموظفين', 'ix_emp'],
  ['fc', '🔮 التنبؤ', 'ix_view'], ['warn', '🚨 الإنذار المبكر', 'ix_view'], ['recs', '✅ التوصيات', 'ix_view'],
  ['ai', '🤖 مساعد المدير', 'ix_ai'], ['cut', '✂ تسجيل القص والهدر', 'ix_cut'], ['map', '🗺 مصادر البيانات', 'ix_view']
];
const ixCanEnter = () => IX_TABS.some(t => canX(t[2]));
const IX_LV = { 4: 'bad', 3: 'warn', 2: 'info', 1: 'muted' };
const ixLvB = l => badge(IX_SEV[l], IX_LV[l]);
const ixPresets = () => { const t = today(), m0 = monthOf(t) + '-01', pm = rpShiftM(m0, -1); return [['m', 'هذا الشهر', m0, t], ['pm', 'الشهر الماضي', pm, addDays(m0, -1)], ['90', 'آخر 90 يوماً', addDays(t, -89), t], ['y', 'هذه السنة', t.slice(0, 4) + '-01-01', t], ['py', 'السنة الماضية', (+t.slice(0, 4) - 1) + '-01-01', (+t.slice(0, 4) - 1) + '-12-31']]; };
const ixNoData = msg => `<div class="ix-nodata">📭 ${esc(msg || 'البيانات غير كافية لهذا التحليل في الفترة المختارة.')}</div>`;
const ixCard = (title, body, extra = '') => `<div class="card ix-card"><h3>${title}${extra ? ' <span class="sp"></span>' + extra : ''}</h3>${body}</div>`;
const ixLink = (href, t) => `<a class="btn sm" href="${esc(href)}">${esc(t || 'التفاصيل ←')}</a>`;
const ixMoneyOr = (v, ok) => ok ? money(v) : '—';

route('intel', async () => {
  if (!ixCanEnter()) { view().innerHTML = `<div class="card"><h3>لا تملك صلاحية</h3><p>منظومة الذكاء المالي والإداري تحتاج صلاحية من مصفوفة الصلاحيات (منظومة الذكاء).</p></div>`; return; }
  const q = CUR.q, tabs = IX_TABS.filter(t => canX(t[2])), tab = tabs.some(t => t[0] === q.get('t')) ? q.get('t') : tabs[0][0];
  const ps = ixPresets(), pk = q.get('p') || (q.get('from') ? 'c' : 'm'), P0 = ps.find(p => p[0] === pk);
  const F = { from: P0 ? P0[2] : q.get('from') || ps[0][2], to: P0 ? P0[3] : q.get('to') || today(), b: q.get('b') || '', dept: q.get('dept') || '' };
  const link = o => { const p = new URLSearchParams(CUR.q); for (const [k, v] of Object.entries(o)) v ? p.set(k, v) : p.delete(k); return '#/intel?' + p; };
  setTitle('منظومة الذكاء المالي والإداري');
  const noPer = ['ai', 'cut', 'map', 'warn', 'recs', 'fc'].includes(tab);
  const bar = `<div class="card ix-bar"><div class="chips ix-tabs">${tabs.map(t => `<a class="chip ${t[0] === tab ? 'on' : ''}" href="${link({ t: t[0] })}">${esc(t[1])}</a>`).join('')}</div>
    ${noPer ? '' : `<div class="chips ix-per">${ps.map(p => `<a class="chip ${pk === p[0] ? 'on' : ''}" href="${link({ p: p[0], from: '', to: '' })}">${esc(p[1])}</a>`).join('')}
      <label class="ix-fl">من <input type="date" id="ix-from" value="${F.from}"></label><label class="ix-fl">إلى <input type="date" id="ix-to" value="${F.to}"></label>
      ${oneBranch() ? '' : `<select id="ix-b">${opt('', 'كل الفروع', F.b)}${activeBranches().map(b => opt(b.id, b.name, F.b)).join('')}</select>`}
      ${['furn', 'inv'].includes(tab) ? `<select id="ix-dept">${opt('', 'كل المجموعات', F.dept)}${DEPTS.map(d => opt(d, d, F.dept)).join('')}</select>` : ''}</div>`}
    <div class="muted small">كل الأرقام محسوبة من مستندات النظام وقيوده وحركات المخزون الفعلية${noPer ? '' : ' · الفترة ' + esc(F.from) + ' ← ' + esc(F.to)}${F.b ? ' · ' + esc(branchName(F.b)) : ''}. التنبيهات وقائع للمراجعة وليست اتهاماً، ولا تُنفّذ أي توصية إلا باعتماد صاحب الصلاحية.</div></div>`;
  let body = '';
  try { body = IX_VIEWS[tab](F, link); } catch (e) { console.error(e); body = `<div class="card"><p class="bad">تعذر حساب هذا التحليل: ${esc(e.message)}</p></div>`; }
  view().innerHTML = `<div class="ix">${bar}${body}</div>`;
  const per = () => { const f = $('#ix-from').value, t = $('#ix-to').value; if (f && t) go(link({ p: 'c', from: f, to: t })); };
  if ($('#ix-from')) { $('#ix-from').onchange = per; $('#ix-to').onchange = per; }
  if ($('#ix-b')) $('#ix-b').onchange = e => go(link({ b: e.target.value }));
  if ($('#ix-dept')) $('#ix-dept').onchange = e => go(link({ dept: e.target.value }));
  (IX_BIND[tab] || (() => { }))(F, link);
});

const IX_VIEWS = {
  /* ---------- 10: اللوحة التنفيذية ---------- */
  exec(F) {
    const D = rpKpis(F), cost = canCost(), out = [];
    out.push(`<div class="kpis rp-kpis">${D.K.map(rpKpiCard).join('')}</div>`);
    const inv = ixInventory({ b: F.b }), stale = inv.filter(r => r.cls === 'راكد');
    const ex = [];
    if (cost) ex.push({ t: 'قيمة المخزون الراكد', v: money(sum(stale, 'value')), s: stale.length + ' صنفاً بلا بيع ' + (num(S.settings.staleDays) || 180) + ' يوماً' });
    const reord = inv.filter(r => r.need > 0); ex.push({ t: 'أصناف بلغت حد الطلب', v: fmt(reord.length, 0), s: reord.filter(r => r.risk).length + ' معرّضة للنفاد قبل التوريد', cls: reord.length ? 'warn' : '' });
    if (canX('rp_fin')) { const W = ixWorkingCap(F.to, F.b); ex.push({ t: 'نسبة التداول', v: W.cur == null ? '—' : fmt(W.cur, 2), s: 'رأس المال العامل ' + short(W.wc) }); }
    const fs = ixForecast('sales', 1, F.b); ex.push({ t: 'توقع مبيعات ' + (fs.ok ? fs.rows[0].m : 'الشهر القادم'), v: fs.ok ? money(fs.rows[0].v) : 'بيانات غير كافية', s: fs.ok ? 'دقة ' + fs.conf + (fs.mape != null ? ' (خطأ ' + pct(fs.mape) + ')' : '') : fs.why });
    out.push(kpis(ex));
    const W = ixWarnings(F.b), rows = W.ok ? W.rows.slice(0, 5) : [];
    out.push('<div class="ix-grid">');
    out.push(ixCard('🚨 أهم التنبيهات', !W.ok ? ixNoData(W.why) : rows.length ? `<ul class="ix-list">${rows.map(r => `<li>${ixLvB(r.lvl)} <b>${esc(r.k)}</b> — ${esc(r.why)} <a href="${esc(r.href)}">←</a></li>`).join('')}</ul>` : '<p class="ok">✅ لا توجد تنبيهات حالياً.</p>', ixLink('#/intel?t=warn', 'الكل')));
    if (canX('ix_emp')) { const E = ixEmployees(F); ixEmpScore(E); out.push(ixCard('🏆 أفضل 5 موظفين', E.length ? table([C('rank', '#'), C('name', 'الموظف'), C('net', 'صافي المبيعات', 'money'), C('score', 'الدرجة', 'num')], E.slice(0, 5)) : ixNoData('لا توجد مبيعات في الفترة.'), ixLink('#/intel?t=emp'))); }
    if (cost) {
      const PT = ixPatterns({ ...F, dept: '' }).filter(r => r.net > 0);
      out.push(ixCard('📈 أعلى أرقام الأصناف ربحاً', PT.length ? azBars(PT.sort(by(r => r.gp, true)).slice(0, 8).map(r => ({ id: r.key, k: r.label, v: r.gp }))) : ixNoData()));
      const loss = PT.filter(r => r.gp < 0).sort(by(r => r.gp));
      out.push(ixCard('📉 أصناف خاسرة في الفترة', loss.length ? table([C('label', 'رقم الصنف'), C('net', 'صافي المبيعات', 'money'), C('gp', 'الربح', 'money'), C('gpm', 'الهامش', 'pct')], loss.slice(0, 8)) : '<p class="ok">✅ لا توجد أصناف بيعت بخسارة في الفترة.</p>'));
    }
    const R = ixRecommend(F.b).filter(r => r.status === 'new');
    out.push(ixCard('✅ توصيات بانتظار القرار', R.length ? `<ul class="ix-list">${R.slice(0, 5).map(r => `<li>${ixLvB(r.pr)} ${esc(r.problem)} — <span class="muted">${esc(r.action)}</span></li>`).join('')}</ul>` : '<p class="muted">لا توجد توصيات جديدة.</p>', ixLink('#/intel?t=recs')));
    out.push('</div>');
    return out.join('');
  },
  /* ---------- 2: الذكاء المالي ---------- */
  fin(F) {
    if (!canCost()) return ixCard('الذكاء المالي', '<p>هذا القسم يعرض التكاليف والأرباح، ويحتاج صلاحية «مشاهدة التكلفة والأرباح».</p>');
    const BE = ixBreakEven(F), out = [];
    out.push(ixCard('⚖ نقطة التعادل وهامش الأمان', BE.net <= 0 ? ixNoData('لا توجد مبيعات في الفترة لحساب نقطة التعادل.') :
      kpis([{ t: 'صافي المبيعات', v: money(BE.net) }, { t: 'التكاليف المتغيرة', v: money(BE.varCost), s: 'تكلفة المبيعات ' + short(BE.cos) + ' + مصروفات متغيرة ' + short(BE.varOp) }, { t: 'هامش المساهمة', v: money(BE.cm), s: 'النسبة ' + pct(BE.cmr) }, { t: 'التكاليف الثابتة', v: money(BE.fixed) },
        { t: 'مبيعات التعادل للفترة', v: BE.be == null ? 'غير محققة' : money(BE.be), s: BE.be == null ? 'هامش المساهمة سالب' : 'شهرياً ' + money(BE.beMonth), cls: BE.be != null && BE.net >= BE.be ? 'ok' : 'warn' },
        { t: 'هامش الأمان', v: BE.mos == null ? '—' : pct(BE.mos), s: 'كم تنخفض المبيعات قبل الخسارة', cls: BE.mos > 0 ? 'ok' : 'bad' }]) +
      `<details><summary>تصنيف المصروفات (ثابت/متغير)</summary>${table([C('label', 'الحساب'), C('kind', 'النوع'), C('amount', 'المبلغ', 'money')], BE.rows)}</details><p class="muted small">التصنيف آلي حسب اسم الحساب أو تذبذبه في 6 أشهر؛ «غير محدد» يُعامل كثابت احتياطاً. تقرير «المصروفات الثابتة والمتغيرة» يعرض السبب.</p>`));
    if (canX('rp_fin')) {
      const W = ixWorkingCap(F.to, F.b);
      out.push(ixCard('💧 رأس المال العامل والسيولة (حتى ' + esc(F.to) + ')', kpis([{ t: 'الأصول المتداولة', v: money(W.ca) }, { t: 'الخصوم المتداولة', v: money(W.cl) }, { t: 'رأس المال العامل', v: money(W.wc), cls: W.wc >= 0 ? 'ok' : 'bad' },
        { t: 'نسبة التداول', v: W.cur == null ? '—' : fmt(W.cur, 2), cls: W.cur != null && W.cur < 1 ? 'bad' : '' }, { t: 'النسبة السريعة', v: W.quick == null ? '—' : fmt(W.quick, 2) }, { t: 'نسبة النقدية', v: W.cashR == null ? '—' : fmt(W.cashR, 2) },
        { t: 'أيام التحصيل DSO', v: W.dso == null ? '—' : fmt(W.dso, 0) }, { t: 'أيام المخزون DIO', v: W.dio == null ? '—' : fmt(W.dio, 0) }, { t: 'أيام السداد DPO', v: W.dpo == null ? '—' : fmt(W.dpo, 0) }, { t: 'دورة النقد', v: W.ccc == null ? '—' : fmt(W.ccc, 0) + ' يوم', s: 'التحصيل + المخزون − السداد' }]) + '<p class="muted small">الأيام محسوبة على آخر 90 يوماً. «—» = لا توجد حركة كافية.</p>'));
      const CF = ixCashForecast(8);
      out.push(ixCard('🔮 توقع السيولة 8 أسابيع', table([C('w', 'الأسبوع', 'num'), C('from', 'من'), C('inflow', 'متحصلات متوقعة', 'money'), C('outflow', 'التزامات', 'money'), C('bal', 'الرصيد المتوقع', 'money'), C('st', 'الحالة', 'html', r => r.warn ? badge('عجز متوقع', 'bad') : badge('كافٍ', 'ok'))], CF.rows) + `<p class="muted small">يبدأ من النقدية الحالية ${money(CF.cash)} + بيانات بيع العملاء المستحقة حسب تاريخ استحقاقها${CF.salesBasis ? ' + المبيعات النقدية المتوقعة (' + pct(CF.cashShare) + ' من التوقع)' : ''} − الالتزامات (موردون، رواتب، ضريبة).</p>`));
    }
    const R0 = pfRun(F), P = R0.P;
    out.push(ixCard('📊 ملخص الربحية', kpis([{ t: 'صافي المبيعات', v: money(P.net) }, { t: 'مجمل الربح', v: money(P.gp), s: 'الهامش ' + pct(P.gpm) }, { t: 'صافي الربح', v: money(P.np), s: 'الهامش ' + pct(P.npm || 0), cls: P.np >= 0 ? 'ok' : 'bad' }]), ixLink('#/profit', 'تقرير الربح الشامل')));
    return out.join('');
  },
  /* ---------- 3: المفروشات ---------- */
  furn(F, link) {
    const cost = canCost(), q = CUR.q, sub = q.get('s') || 'rolls', out = [];
    const subs = [['rolls', 'ربحية الرولات'], ['waste', 'الهدر'], ['prod', 'النقشات (أرقام الأصناف)'], ['color', 'الألوان'], ['vinyl', 'الفينيل'], ['grass', 'الإنجيلة الصناعية'], ['proj', 'مشاريع التركيب']];
    out.push(`<div class="chips ix-sub">${subs.map(s => `<a class="chip ${s[0] === sub ? 'on' : ''}" href="${link({ s: s[0] })}">${esc(s[1])}</a>`).join('')}</div>`);
    const deptLike = rx => DEPTS.filter(d => rx.test(d));
    if (sub === 'rolls') {
      const rs = ixRolls(F); if (!rs.length) return out.join('') + ixNoData('لا توجد رولات لها حركة.');
      const remn = rs.filter(r => r.remnant), st = rs.filter(r => r.stale);
      out.push(kpis([{ t: 'رولات لها حركة', v: fmt(rs.length, 0) }, { t: 'الأمتار المباعة في الفترة', v: fmtQ(sum(rs, 'sold')) }, ...(cost ? [{ t: 'ربح الرولات في الفترة', v: money(sum(rs, 'profit')) }, { t: 'قيمة المتبقي في الرولات', v: money(sum(rs, 'remV')) }] : []),
        { t: 'بواقي (أقل من ' + (num(S.settings.minCut) || 5) + ')', v: fmt(remn.length, 0), s: cost ? money(sum(remn, 'remV')) : '' }, { t: 'رولات راكدة', v: fmt(st.length, 0), s: cost ? money(sum(st, 'remV')) : '', cls: st.length ? 'warn' : '' }]));
      const cols = [C('no', 'الرول'), C('code', 'الصنف'), C('name', 'الاسم'), C('orig', 'الطول الأصلي', 'num'), C('sold', 'المباع', 'num'), C('rem', 'المتبقي', 'num'), ...(cost ? [C('cpm', 'تكلفة المتر', 'money'), C('pm', 'متوسط بيع المتر', 'money'), C('profit', 'الربح', 'money'), C('ppm', 'ربح المتر', 'money')] : []), C('waste', 'الهدر', 'num'), C('wasteP', 'نسبة الهدر', 'pct'), C('st', 'الحالة', 'html', r => (r.remnant ? badge('بواقي', 'warn') + ' ' : '') + (r.stale ? badge('راكد ' + r.idle + ' يوم', 'bad') : ''))];
      out.push(ixCard('ربحية الرولات', table(cols, rs.sort(by(r => cost ? r.profit : r.sold, true)).slice(0, 300)) + '<p class="muted small">الإيراد من سطور بيانات البيع المرتبطة بالرول (صافي بعد الخصم وبدون ضريبة) والتكلفة من حركة الصرف. يُعرض أول 300 رول.</p>'));
      return out.join('');
    }
    if (sub === 'waste') {
      const W = ixWaste(F); if (!W.rows.length) return out.join('') + ixNoData('لا توجد عمليات قص مسجلة في الفترة. سجّلها من تبويب «تسجيل القص والهدر».');
      const byE = agg(W.rows, r => r.emp, r => r.emp, ['waste', 'cut', 'v']).map(r => ({ ...r, p: r.cut + r.waste ? r2(r.waste / (r.cut + r.waste) * 100) : 0 }));
      const byI = agg(W.rows, r => r.code, r => r.code + ' ' + (r.name || ''), ['waste', 'cut', 'v']).map(r => ({ ...r, p: r.cut + r.waste ? r2(r.waste / (r.cut + r.waste) * 100) : 0 }));
      out.push(kpis([{ t: 'عمليات القص', v: fmt(W.rows.length, 0) }, { t: 'إجمالي الهدر', v: fmtQ(sum(W.rows, 'waste')) }, ...(cost ? [{ t: 'قيمة الهدر', v: money(sum(W.rows, 'v')) }] : []), { t: 'متوسط نسبة الهدر', v: pct(W.mean) }, { t: 'عمليات غير طبيعية', v: fmt(W.rows.filter(r => r.abn).length, 0), s: 'فوق ' + pct(W.lim) + ' أو المتوسط + انحرافين', cls: W.rows.some(r => r.abn) ? 'warn' : '' }]));
      out.push('<div class="ix-grid">' + ixCard('حسب الموظف', table([C('label', 'الموظف'), C('cut', 'المقصوص', 'num'), C('waste', 'الهدر', 'num'), C('p', 'النسبة', 'pct'), ...(cost ? [C('v', 'القيمة', 'money')] : [])], byE)) + ixCard('حسب الصنف', table([C('label', 'الصنف'), C('cut', 'المقصوص', 'num'), C('waste', 'الهدر', 'num'), C('p', 'النسبة', 'pct'), ...(cost ? [C('v', 'القيمة', 'money')] : [])], byI)) + '</div>');
      out.push(ixCard('سجل القص', table([C('date', 'التاريخ'), C('no', 'التسوية'), C('roll', 'الرول'), C('code', 'الصنف'), C('emp', 'الموظف'), C('before', 'قبل', 'num'), C('cut', 'المقصوص', 'num'), C('waste', 'الهدر', 'num'), C('after', 'بعد', 'num'), C('p', 'النسبة', 'pct'), C('src', 'مرجع الطلب'), C('abn', 'ملاحظة', 'html', r => r.abn ? badge('تستوجب المراجعة', 'warn') : '')], W.rows)));
      return out.join('');
    }
    if (sub === 'proj') {
      const ps = (S.projects || []).filter(p => !F.b || p.branch === F.b);
      if (!ps.length) return out.join('') + ixNoData('لا توجد مشاريع تركيب مسجلة.');
      const tr = L('projTransport'), lb = L('projLabor');
      const rows = ps.map(p => { const f = projectFin(p); let tv = 0, lv = 0; for (const j of S.journals) if (j.projectId === p.id) for (const l of j.lines) { if (l.acc === tr) tv += num(l.dr) - num(l.cr); if (l.acc === lb) lv += num(l.dr) - num(l.cr); }
        const rev = r2(num(f.profit) + num(f.cost)); return { no: p.no || '', name: p.name, cust: (cust(p.customerId) || {}).name || '', st: p.status || '', cv: num(p.contractValue), rev, cost: num(f.cost), tr: r2(tv), lb: r2(lv), gp: num(f.profit), gpm: rev ? r2(num(f.profit) / rev * 100) : 0 }; });
      out.push(ixCard('ربحية مشاريع التركيب', table([C('no', 'الرقم'), C('name', 'المشروع'), C('cust', 'العميل'), C('st', 'الحالة'), C('cv', 'قيمة العقد', 'money'), C('rev', 'الإيراد', 'money'), ...(cost ? [C('cost', 'التكلفة الكلية', 'money'), C('tr', 'منها النقل', 'money'), C('lb', 'منها العمالة', 'money'), C('gp', 'الربح', 'money'), C('gpm', 'الهامش', 'pct')] : [])], rows) + '<p class="muted small">النقل والعمالة من حسابي 52110002 و52110003 في قيود المشروع.</p>'));
      return out.join('');
    }
    const key = sub === 'color' ? 'color' : 'prod', FF = { ...F };
    let depts = null;
    if (sub === 'vinyl' || sub === 'grass') { const ds = deptLike(sub === 'vinyl' ? /فينيل|فنيل|vinyl/i : /انجيل|إنجيل|نجيل|عشب|grass/i); if (!ds.length) return out.join('') + ixNoData('لا توجد مجموعة أصناف باسم ' + (sub === 'vinyl' ? 'الفينيل' : 'الإنجيلة الصناعية') + ' في دليل المجموعات.'); if (ds.length === 1) FF.dept = ds[0]; else { FF.dept = ''; depts = ds; } }
    let rs = ixPatterns(FF, key);
    if (depts) rs = rs.filter(r => S.items.some(i => depts.includes(i.dept) && (key === 'prod' ? (prodOf(i) || i.code) === r.key : (i.colorName || i.color || varOf(i) || '—') === r.key)));
    if (!rs.length) return out.join('') + ixNoData();
    rs.sort(by(r => r.net, true));
    const tt = sub === 'color' ? 'الألوان' : sub === 'vinyl' ? 'الفينيل حسب رقم الصنف' : sub === 'grass' ? 'الإنجيلة الصناعية حسب رقم الصنف' : 'النقشات (أرقام الأصناف)';
    out.push(kpis([{ t: 'عدد ' + (sub === 'color' ? 'الألوان' : 'الأرقام'), v: fmt(rs.length, 0) }, { t: 'صافي المبيعات', v: money(sum(rs, 'net')) }, ...(cost ? [{ t: 'الربح', v: money(sum(rs, 'gp')) }, { t: 'قيمة المخزون', v: money(sum(rs, 'stockV')) }] : []), { t: 'راكدة', v: fmt(rs.filter(r => r.stale).length, 0), cls: rs.some(r => r.stale) ? 'warn' : '' }]));
    out.push('<div class="ix-grid">' + ixCard('الأكثر طلباً', azBars(rs.filter(r => r.net > 0).slice(0, 10).map(r => ({ id: r.key, k: r.label, v: r.net })))) + (cost ? ixCard('الأعلى ربحاً', azBars(rs.filter(r => r.gp > 0).sort(by(r => r.gp, true)).slice(0, 10).map(r => ({ id: r.key, k: r.label, v: r.gp })))) : '') + '</div>');
    out.push(ixCard(tt, table([C('label', sub === 'color' ? 'اللون' : 'رقم الصنف'), C('qty', 'الكمية المباعة', 'num'), C('n', 'بيانات البيع', 'num'), C('net', 'صافي المبيعات', 'money'), C('ret', 'المرتجع', 'money'), ...(cost ? [C('gp', 'الربح', 'money'), C('gpm', 'الهامش', 'pct')] : []), C('stock', 'المخزون', 'num'), ...(cost ? [C('stockV', 'قيمة المخزون', 'money')] : []), C('last', 'آخر بيع'), C('q1', 'ر1', 'money'), C('q2', 'ر2', 'money'), C('q3', 'ر3', 'money'), C('q4', 'ر4', 'money'), C('peak', 'موسم الذروة'), C('stale', 'الحالة', 'html', r => r.stale ? badge('راكد', 'bad') : '')], rs) + '<p class="muted small">النقشة = رقم الصنف (الموديل) مثل 01-003. الأرباع (ر1–ر4) = صافي مبيعات الفترة موزعاً على أرباع السنة لكشف الموسمية.</p>'));
    return out.join('');
  },
  /* ---------- 4: الذكاء المخزني ---------- */
  inv(F, link) {
    const cost = canCost(), rows = ixInventory(F), sub = CUR.q.get('s') || 'need';
    if (!rows.length) return ixNoData('لا توجد أصناف مخزنية لها رصيد أو حركة.');
    const subs = [['need', 'بحاجة لطلب'], ['risk', 'معرضة للنفاد'], ['all', 'كل الأصناف'], ['stale', 'الراكد'], ['rebal', 'إعادة التوزيع بين الفروع']];
    const out = [`<div class="chips ix-sub">${subs.map(s => `<a class="chip ${s[0] === sub ? 'on' : ''}" href="${link({ s: s[0] })}">${esc(s[1])}</a>`).join('')}</div>`];
    const cls = c => rows.filter(r => r.cls === c);
    out.push(kpis([{ t: 'سريع الحركة', v: fmt(cls('سريع').length, 0) }, { t: 'متوسط', v: fmt(cls('متوسط').length, 0) }, { t: 'بطيء', v: fmt(cls('بطيء').length + cls('بطيء جداً').length, 0) }, { t: 'راكد', v: fmt(cls('راكد').length, 0), s: cost ? money(sum(cls('راكد'), 'value')) : '', cls: 'warn' },
      { t: 'بحاجة لطلب', v: fmt(rows.filter(r => r.need > 0).length, 0), cls: 'warn' }, { t: 'معرضة للنفاد', v: fmt(rows.filter(r => r.risk).length, 0), cls: rows.some(r => r.risk) ? 'bad' : '' }]));
    if (sub === 'rebal') {
      const rb = ixRebalance(F);
      out.push(ixCard('اقتراحات النقل بين الفروع', S.branches.length < 2 ? ixNoData('النظام فيه فرع واحد.') : rb.length ? table([C('code', 'الصنف'), C('name', 'الاسم'), C('from', 'من فرع'), C('fromCover', 'تغطيته (يوم)', 'num'), C('to', 'إلى فرع'), C('toCover', 'تغطيته (يوم)', 'num'), C('qty', 'الكمية المقترحة', 'num'), ...(cost ? [C('v', 'القيمة', 'money')] : [])], rb) + (canX('ix_approve') ? '<div class="toolbar"><button class="btn primary" id="ix-mktrf">إنشاء سندات تحويل مسودة…</button></div>' : '') : '<p class="muted">لا توجد فرص نقل: لا يوجد فرع فائض مقابل فرع ناقص لنفس الصنف.</p>'));
      return out.join('');
    }
    const list = sub === 'need' ? rows.filter(r => r.need > 0) : sub === 'risk' ? rows.filter(r => r.risk) : sub === 'stale' ? rows.filter(r => r.cls === 'راكد').sort(by(r => r.value, true)) : rows;
    const cols = [C('code', 'الصنف'), C('name', 'الاسم'), C('dept', 'المجموعة'), C('q', 'الرصيد', 'num'), C('rv', 'المحجوز', 'num'), C('avail', 'المتاح', 'num'), C('incoming', 'وارد', 'num'), C('daily', 'الطلب اليومي', 'num'), C('cover', 'أيام التغطية', 'num'), C('out', 'تاريخ النفاد المتوقع'), C('lt', 'مدة التوريد', 'num'), C('ss', 'مخزون الأمان', 'num'), C('rop', 'نقطة الطلب', 'num'), C('eoq', 'الكمية الاقتصادية', 'num'), C('need', 'الكمية المقترحة', 'num'), C('cls', 'التصنيف'), C('risk', 'الخطر', 'html', r => r.risk ? badge(r.risk, 'bad') : ''), ...(cost ? [C('value', 'قيمة المخزون', 'money')] : [])];
    out.push(ixCard({ need: 'أصناف بلغت نقطة إعادة الطلب', risk: 'أصناف ستنفد قبل وصول التوريد', stale: 'المخزون الراكد', all: 'كل الأصناف' }[sub] || 'الأصناف', (list.length ? table(cols, list.slice(0, 400)) : '<p class="ok">✅ لا توجد أصناف في هذه القائمة.</p>') + (sub === 'need' && list.length && canX('ix_approve') ? '<div class="toolbar"><button class="btn primary" id="ix-mkpo">إنشاء أوامر شراء مسودة…</button></div>' : '')));
    out.push(`<p class="muted small">الطلب اليومي = صادر البيع آخر ${ixNum('demandDays', 90)} يوماً ÷ عدد الأيام. مخزون الأمان = ${ixNum('serviceZ', 1.65)} × الانحراف اليومي × √مدة التوريد. نقطة الطلب = الطلب اليومي × مدة التوريد + مخزون الأمان. الكمية الاقتصادية = √(2 × الطلب السنوي × تكلفة الطلب ${ixNum('orderCost', 100)} ÷ (التكلفة × ${ixNum('holdPct', 25)}%)). المتاح = الرصيد − المحجوز (أوامر البيع غير المسلّمة والرولات المحجوزة).</p>`);
    if (canX('ix_approve')) out.push(ixSettingsCard());
    return out.join('');
  },
  /* ---------- 5: الرقابة ---------- */
  ctrl(F, link) {
    const rows = ixControls(F), st = CUR.q.get('st') || 'open', cost = canCost();
    const show = st === 'all' ? rows : st === 'open' ? rows.filter(r => r.status === 'new' || r.status === 'review') : rows.filter(r => r.status === st);
    const g = agg(rows, r => r.rule, r => r.rule, ['value']).map(x => ({ ...x, n: rows.filter(r => r.rule === x.key).length })).sort(by(x => x.n, true));
    return kpis([{ t: 'وقائع للمراجعة', v: fmt(rows.length, 0) }, { t: 'حرجة/مرتفعة', v: fmt(rows.filter(r => r.sev >= 3).length, 0), cls: rows.some(r => r.sev >= 3) ? 'bad' : 'ok' }, { t: 'مفتوحة', v: fmt(rows.filter(r => r.status === 'new' || r.status === 'review').length, 0) }, ...(cost ? [{ t: 'القيمة المعنية', v: money(sum(rows, 'value')) }] : [])])
      + ixCard('حسب القاعدة', g.length ? table([C('label', 'القاعدة'), C('n', 'العدد', 'num'), ...(cost ? [C('value', 'القيمة', 'money')] : [])], g) : '<p class="ok">✅ لا توجد وقائع في الفترة.</p>')
      + ixCard('الوقائع', `<div class="chips">${[['open', 'المفتوحة'], ['ok', 'المعالجة'], ['dismiss', 'لا تستوجب إجراء'], ['all', 'الكل']].map(([k, t]) => `<a class="chip ${st === k ? 'on' : ''}" href="${link({ st: k })}">${t}</a>`).join('')}</div>` +
        table([C('sev', 'الدرجة', 'html', r => ixLvB(r.sev)), C('date', 'التاريخ'), C('rule', 'الواقعة'), C('detail', 'البيان'), C('user', 'المستخدم'), ...(cost ? [C('value', 'القيمة', 'money')] : []), C('ref', 'المرجع', 'html', r => r.href ? `<a href="${esc(r.href)}">${esc(r.ref || 'فتح')}</a>` : esc(r.ref)), C('action', 'الإجراء المطلوب'), C('status', 'الحالة', 'html', r => badge(IX_CST[r.status], r.status === 'ok' ? 'ok' : r.status === 'dismiss' ? 'muted' : 'warn') + (r.note ? `<br><small class="muted">${esc(r.note)}</small>` : '')), ...(canX('ix_approve') || canX('ix_ctrl') ? [C('do', '', 'html', r => `<button class="btn sm" data-case="${esc(r.key)}">معالجة</button>`)] : [])], show.slice(0, 500), { empty: 'لا توجد وقائع' }))
      + '<p class="muted small">هذه وقائع آلية تستوجب المراجعة فقط ولا تعني وجود مخالفة. حدود القواعد (الخصم، خفض السعر، القيد الكبير، تكرار الإرجاع) قابلة للتعديل من إعدادات الذكاء.</p>'
      + (canX('ix_approve') ? ixSettingsCard() : '');
  },
  /* ---------- 6: الموظفين ---------- */
  emp(F) {
    const rows = ixEmployees(F); if (!rows.length) return ixNoData('لا توجد مبيعات في الفترة.');
    const W = ixEmpScore(rows), cost = canCost();
    return ixCard('ترتيب الأداء (الدرجة من 100)', azBars(rows.slice(0, 12).map(r => ({ id: r.id, k: r.name, v: r.score }))))
      + ixCard('أداء الموظفين', table([C('rank', '#', 'num'), C('name', 'الموظف'), C('n', 'بيانات البيع', 'num'), C('gross', 'إجمالي المبيعات', 'money'), C('disc', 'الخصومات', 'money'), C('discP', 'نسبة الخصم', 'pct'), C('net', 'صافي المبيعات', 'money'), C('avg', 'متوسط بيان البيع', 'money'), C('ret', 'المرتجعات', 'money'), C('retP', 'نسبة المرتجع', 'pct'), ...(cost ? [C('gp', 'الربح', 'money'), C('gpm', 'الهامش', 'pct')] : []), C('coll', 'نسبة التحصيل', 'pct'), C('custs', 'العملاء', 'num'), C('acq', 'عملاء جدد', 'num'), C('target', 'الهدف', 'money'), C('achP', 'تحقيق الهدف', 'pct'), ...(canX('rp_comm') || canX('rp_hr') ? [C('commDue', 'عمولة مستحقة', 'money'), C('commPaid', 'عمولة مصروفة', 'money')] : []), C('score', 'الدرجة', 'num')], rows))
      + `<p class="muted small">الدرجة من 100 = ${Object.entries(W).map(([k, v]) => ({ net: 'صافي المبيعات', gp: 'الربح', coll: 'التحصيل', ret: 'قلة المرتجعات', disc: 'قلة الخصومات' }[k] + ' ' + v)).join(' + ')}. العميل الجديد = أول بيان بيع له في النظام كانت لهذا البائع ضمن الفترة. المرتجعات تُنسب لبائع بيان البيع الأصلي.</p>`;
  },
  /* ---------- 7: التنبؤ ---------- */
  fc(F) {
    const out = [], hist = ixHistMonths(), mets = Object.keys(IX_MET).filter(k => IX_MET[k][2] === 'cost0' || (IX_MET[k][2] === 'cost' ? canCost() : canX('rp_fin')));
    out.push(`<div class="ix-ban">📅 تاريخ البيانات المتوفر: <b>${hist}</b> شهراً. المنهجية تُختار آلياً: أقل من 3 أشهر = لا تنبؤ؛ 3–5 متوسط متحرك؛ 6–23 اتجاه خطي؛ 24 فأكثر اتجاه × موسمية.</div>`);
    for (const m of mets) {
      const fc = ixForecast(m, 3, F.b); if (fc.ok) ixArchive(fc);
      out.push(ixCard('🔮 ' + esc(fc.name), !fc.ok ? ixNoData(fc.why) : azLine([...fc.ser.map(x => x.v), ...fc.rows.map(r => r.v)], [], [...fc.ser.map(x => x.m), ...fc.rows.map(r => r.m + ' (توقع)')]) +
        table([C('m', 'الشهر'), C('v', 'التوقع', 'money'), C('lo', 'الحد الأدنى', 'money'), C('hi', 'الحد الأعلى', 'money')], fc.rows) + `<p class="muted small">المنهجية: ${esc(fc.method)} · عدد الأشهر ${fc.n} · الخطأ المتوسط (MAPE) ${fc.mape == null ? 'غير متاح' : pct(fc.mape)} · الثقة ${esc(fc.conf)}.</p>`));
    }
    const A = ixFcVsActual(); out.push(ixCard('مقارنة التوقعات السابقة بالفعلي', A.length ? table([C('m', 'الشهر'), C('name', 'المؤشر'), C('v', 'المتوقع', 'money'), C('act', 'الفعلي', 'money'), C('err', 'الفرق %', 'pct'), C('in', 'ضمن النطاق', 'html', r => r.inRange == null ? '' : r.inRange ? badge('نعم', 'ok') : badge('لا', 'warn'))], A) : '<p class="muted">تُحفظ التوقعات تلقائياً وتظهر المقارنة بعد انتهاء الشهر المتوقع.</p>'));
    const seas = ixSeasonality(F.dept || '');
    out.push(ixCard('الطلب الموسمي' + (F.dept ? ' — ' + esc(F.dept) : ''), (seas.months < 12 ? ixNoData('الموسمية تحتاج 12 شهراً على الأقل من المبيعات (المتوفر ' + seas.months + ').') : table([C('m', 'الشهر'), C('avg', 'متوسط المبيعات', 'money'), C('idx', 'المؤشر الموسمي (100 = متوسط)', 'num'), C('years', 'عدد السنوات', 'num')], seas.rows)) + `<div class="toolbar"><select id="ix-sdept">${opt('', 'كل المجموعات', F.dept)}${DEPTS.map(d => opt(d, d, F.dept)).join('')}</select></div>`));
    return out.join('');
  },
  /* ---------- 8: الإنذار المبكر ---------- */
  warn(F) {
    const W = ixWarnings(F.b); if (!W.ok) return ixNoData(W.why);
    if (!W.rows.length) return ixCard('الإنذار المبكر', '<p class="ok">✅ لا توجد مؤشرات تستدعي الإنذار حالياً.</p>');
    return kpis([4, 3, 2, 1].map(l => ({ t: IX_SEV[l], v: fmt(W.rows.filter(r => r.lvl === l).length, 0), cls: l >= 4 ? 'bad' : l === 3 ? 'warn' : '' })))
      + ixCard('التنبيهات', table([C('lvl', 'الدرجة', 'html', r => ixLvB(r.lvl)), C('k', 'المؤشر'), C('why', 'السبب والقيمة'), C('per', 'فترة المقارنة'), C('act', 'الإجراء المقترح'), C('href', '', 'html', r => `<a class="btn sm" href="${esc(r.href)}">التفاصيل</a>`)], W.rows));
  },
  /* ---------- 11: التوصيات ---------- */
  recs(F) {
    const rs = ixRecommend(F.b), ap = canX('ix_approve'), cost = canCost();
    if (!rs.length) return ixCard('التوصيات', '<p class="ok">✅ لا توجد توصيات حالياً.</p>');
    return rs.map(r => `<div class="card ix-rec"><div class="ix-rec-h">${ixLvB(r.pr)} <b>${esc(r.problem)}</b> <span class="sp"></span>${badge(IX_RST[r.status], r.status === 'approved' || r.status === 'done' ? 'ok' : r.status === 'rejected' ? 'muted' : 'warn')}${r.by ? ' <small class="muted">' + esc(r.by) + '</small>' : ''}</div>
      <dl class="ix-dl"><dt>الدليل</dt><dd>${esc(r.evidence)}</dd>${cost || !/قيمة|رأس مال|الربح/.test(r.impactT) ? `<dt>الأثر</dt><dd>${esc(r.impactT)}: <b>${money(r.impact)}</b></dd>` : ''}<dt>الإجراء</dt><dd>${esc(r.action)}</dd><dt>المسؤول</dt><dd>${esc(r.owner)}</dd></dl>
      <div class="toolbar"><a class="btn sm" href="${esc(r.href)}">عرض التفاصيل</a>${ap ? `<span class="sp"></span>${r.status !== 'approved' ? `<button class="btn sm primary" data-rec="${esc(r.key)}" data-st="approved">اعتماد</button>` : ''}${r.status !== 'done' ? `<button class="btn sm" data-rec="${esc(r.key)}" data-st="done">تم التنفيذ</button>` : ''}${r.status !== 'rejected' ? `<button class="btn sm" data-rec="${esc(r.key)}" data-st="rejected">رفض</button>` : ''}` : '<span class="muted small">الاعتماد لصاحب الصلاحية</span>'}</div></div>`).join('')
      + '<p class="muted small">الاعتماد لا يُنفّذ شيئاً تلقائياً: أوامر الشراء وسندات التحويل تُنشأ مسودات فقط بضغطة صريحة من تبويب الذكاء المخزني ثم تُراجع وتُرحّل يدوياً.</p>';
  },
  /* ---------- 9: المساعد ---------- */
  ai() {
    const ex = ['كم صافي الربح هذا الشهر؟', 'أكثر 10 أصناف مبيعاً آخر 90 يوم', 'مين أفضل بائع الشهر الماضي؟', 'وش المخزون الراكد؟', 'الأصناف اللي تحتاج طلب', 'العملاء المتأخرين في السداد', 'وضع السيولة', 'نقطة التعادل هذه السنة', 'توقع المبيعات', 'التنبيهات', 'الهدر هذا الشهر', 'أكثر الألوان مبيعاً'];
    return ixCard('🤖 مساعد المدير', `<p class="muted small">مساعد محلي داخل النظام: يقرأ بياناتك الفعلية فقط ويحترم صلاحياتك، ولا ينفذ أي عملية مالية أو مخزنية. اكتب سؤالك بالعربي.</p>
      <div class="ix-ai-in"><input id="ix-q" type="search" placeholder="مثال: كم صافي المبيعات الشهر الماضي؟" autocomplete="off"><button class="btn primary" id="ix-ask">اسأل</button></div>
      <div class="chips ix-ex">${ex.map(x => `<button type="button" class="chip" data-ex="${esc(x)}">${esc(x)}</button>`).join('')}</div><div id="ix-ans"></div>`);
  },
  /* ---------- نموذج القص ---------- */
  cut(F) {
    const rs = S.rolls.filter(r => (!F.b || r.branch === F.b) && rollRemaining(r.id) > 0.0001).map(r => ({ r, it: item(r.itemId) || {} })).sort(by(x => x.r.no));
    const W = ixWaste({ from: addDays(today(), -29), to: today(), b: F.b });
    return ixCard('✂ تسجيل عملية قص وهدر', `<p class="muted small">يُسجَّل الهدر عند خروج القصة من المستودع. الهدر يُخصم من الرول ويُرحَّل كتسوية مخزنية «تالف» (مدين خسائر التلف، دائن المخزون). الكمية المقصوصة للعميل تُصرف ببيان البيع أو إذن الصرف كالمعتاد؛ وهنا تُسجل لحساب نسبة الهدر فقط.</p>
      <div class="grid2">
        ${fld('الرول', `<input list="ix-rl" id="ix-roll" placeholder="رقم الرول"><datalist id="ix-rl">${rs.slice(0, 3000).map(x => `<option value="${esc(x.r.no)}">${esc((x.it.code || '') + ' ' + (x.it.name || '') + ' — متبقي ' + rollRemaining(x.r.id))}</option>`).join('')}</datalist>`)}
        ${fld('المتبقي قبل القص', '<input id="ix-before" readonly>')}
        ${fld('الكمية المقصوصة للطلب', '<input id="ix-cut" type="number" step="0.01" min="0" inputmode="decimal">')}
        ${fld('الهدر', '<input id="ix-waste" type="number" step="0.01" min="0" inputmode="decimal">')}
        ${fld('المتبقي بعد (بواقي قابلة للبيع)', '<input id="ix-after" readonly>')}
        ${fld('الموظف المسؤول عن القص', `<select id="ix-emp">${opt('', '— اختر —', '')}${empOptions('')}</select>`)}
        ${fld('مرجع الطلب (بيان بيع/إذن)', '<input id="ix-src" placeholder="مثال INV-00012">')}
        ${fld('ملاحظة', '<input id="ix-note">')}
      </div><div class="toolbar"><button class="btn primary" id="ix-save">تسجيل الهدر</button><span class="muted small" id="ix-pct"></span></div>`)
      + ixCard('آخر 30 يوماً', W.rows.length ? table([C('date', 'التاريخ'), C('no', 'التسوية'), C('roll', 'الرول'), C('code', 'الصنف'), C('emp', 'الموظف'), C('cut', 'المقصوص', 'num'), C('waste', 'الهدر', 'num'), C('p', 'النسبة', 'pct')], W.rows.slice(-30).reverse()) : '<p class="muted">لا توجد عمليات قص مسجلة.</p>', ixLink('#/intel?t=furn&s=waste', 'تحليل الهدر'));
  },
  /* ---------- 1: خريطة البيانات ---------- */
  map() {
    const cnt = { 'المستندات': S.docs.length, 'القيود': S.journals.length, 'حركات المخزون': S.moves.length, 'الرولات': S.rolls.length, 'الأصناف': S.items.length, 'العملاء': S.customers.length, 'الموظفون': S.employees.length, 'سجل الأسعار': (S.priceHist || []).length };
    return kpis(Object.entries(cnt).map(([t, v]) => ({ t, v: fmt(v, 0) }))) + `<div class="ix-ban">أول حركة تشغيلية: <b>${esc(ixFirstDate() || 'لا يوجد')}</b> · أشهر التاريخ: <b>${ixHistMonths()}</b>. لم تُنشأ أي جداول جديدة؛ حالات التنبيهات والتوصيات والتوقعات المؤرشفة تُحفظ في إعدادات النظام.</div>`
      + ixCard('خريطة المؤشرات ومصادرها', table([C('a', 'المؤشر'), C('b', 'مصدر البيانات'), C('c', 'المعادلة')], IX_MAP.map(r => ({ a: r[0], b: r[1], c: r[2] }))));
  }
};

function ixSettingsCard() {
  const s = S.settings.ix || {}, f = (k, t, d) => fld(t, `<input type="number" step="any" data-ixs="${k}" value="${esc(s[k] ?? d)}">`);
  return `<details class="card"><summary>⚙ إعدادات الذكاء (الحدود والثوابت)</summary><div class="grid3">${f('demandDays', 'أيام حساب الطلب', 90)}${f('serviceZ', 'معامل مستوى الخدمة z', 1.65)}${f('orderCost', 'تكلفة أمر الشراء (ر.س)', 100)}${f('holdPct', 'تكلفة الاحتفاظ السنوية %', 25)}${f('wasteMax', 'حد الهدر المقبول %', 5)}${f('discMax', 'حد الخصم للتنبيه %', 15)}${f('priceDrop', 'خفض السعر للتنبيه %', 20)}${f('mjBig', 'القيد اليدوي الكبير (ر.س)', 10000)}${f('retRepeat', 'تكرار الإرجاع (عدد)', 3)}</div><div class="toolbar"><button class="btn primary" id="ix-sset">حفظ الإعدادات</button></div></details>`;
}

/* ---------- المساعد المحلي: فهم السؤال ---------- */
const ixDigits = s => String(s).replace(/[٠-٩]/g, d => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d)));
const IX_AR_NUM = { 'ثلاث': 3, 'ثلاثة': 3, 'خمس': 5, 'خمسة': 5, 'عشر': 10, 'عشرة': 10, 'عشرين': 20 };
function ixParsePeriod(q) {
  const t = today(), m0 = monthOf(t) + '-01', y = t.slice(0, 4), s = ixDigits(q);
  let m;
  if ((m = s.match(/(?:آخر|اخر)\s*(\d+)\s*(يوم|أيام|ايام)/))) return { from: addDays(t, -(+m[1] - 1)), to: t, t: 'آخر ' + m[1] + ' يوماً' };
  if ((m = s.match(/(?:آخر|اخر)\s*(\d+)\s*(شهر|أشهر|اشهر|شهور)/))) return { from: rpShiftM(m0, -(+m[1] - 1)), to: t, t: 'آخر ' + m[1] + ' أشهر' };
  if (/أمس|امس/.test(s)) return { from: addDays(t, -1), to: addDays(t, -1), t: 'أمس' };
  if (/اليوم/.test(s)) return { from: t, to: t, t: 'اليوم' };
  if (/الأسبوع|الاسبوع|أسبوع|اسبوع/.test(s)) return { from: addDays(t, -6), to: t, t: 'آخر 7 أيام' };
  if (/الشهر (الماضي|السابق|اللي فات)/.test(s)) { const p = rpShiftM(m0, -1); return { from: p, to: addDays(m0, -1), t: 'الشهر الماضي' }; }
  if (/السنة (الماضية|السابقة|اللي فاتت)|العام (الماضي|السابق)/.test(s)) return { from: (+y - 1) + '-01-01', to: (+y - 1) + '-12-31', t: 'السنة الماضية' };
  if (/السنة|العام|سنوي/.test(s)) return { from: y + '-01-01', to: t, t: 'هذه السنة' };
  if (/90|تسعين|ربع/.test(s)) return { from: addDays(t, -89), to: t, t: 'آخر 90 يوماً' };
  return { from: m0, to: t, t: 'هذا الشهر' };
}
const ixTopN = q => { const s = ixDigits(q), m = s.match(/(?:أكثر|اكثر|أعلى|اعلى|أفضل|افضل|أقل|اقل|أسوأ|اسوأ|top)\s*(\d+)/i); if (m) return Math.min(50, +m[1]); for (const [k, v] of Object.entries(IX_AR_NUM)) if ((' ' + s + ' ').includes(' ' + k + ' ')) return v; return /(مين|من) (أفضل|افضل)|أفضل بائع|افضل بائع/.test(s) ? 1 : 10; };
const IX_INTENTS = [
  { k: 'be', rx: /تعادل/, perm: () => canCost() },
  { k: 'fc', rx: /توقع|تنبؤ|المتوقع|القادم/ },
  { k: 'waste', rx: /هدر|قص/ },
  { k: 'stale', rx: /راكد|ركود|ما ينباع|مايتحرك/ },
  { k: 'late', rx: /متأخر|متاخر|تحصيل|مديون|ديون/, perm: () => canX('rp_fin') },
  { k: 'cash', rx: /سيول|نقدية|نقديه|كاش|البنك/, perm: () => canX('rp_fin') },
  { k: 'warn', rx: /تنبيه|إنذار|انذار|مشاكل|خطر/ },
  { k: 'seller', rx: /بائع|موظف|مندوب|البياع/, perm: () => canX('ix_emp') },
  { k: 'colors', rx: /لون|ألوان|الوان/, not: /السماء/ },
  { k: 'topItems', rx: /(صنف|أصناف|اصناف|منتج|نقش)/, not: /تحتاج|طلب|نفاد|ينفد/ },
  { k: 'reorder', rx: /تحتاج طلب|إعادة الطلب|اعادة الطلب|نفاد|ينفد|يخلص|نقص/ },
  { k: 'profit', rx: /ربح|أرباح|ارباح|مكسب/, perm: () => canCost() },
  { k: 'exp', rx: /مصروف|مصاريف/, perm: () => canX('rp_fin') },
  { k: 'sales', rx: /مبيعات|بعنا|المبيع|ايراد|إيراد/ }
];
function ixAsk(q) {
  q = String(q || '').trim(); if (!q) return { html: '<p class="muted">اكتب سؤالك.</p>' };
  const I = IX_INTENTS.find(x => x.rx.test(q) && !(x.not && x.not.test(q)));
  if (!I) return { html: `<p>ما فهمت السؤال تماماً. جرّب مثلاً: «صافي الربح هذا الشهر»، «أكثر 5 أصناف مبيعاً»، «المخزون الراكد»، «العملاء المتأخرين»، «توقع المبيعات».</p>` };
  if (I.perm && !I.perm()) return { html: '<p class="bad">هذه المعلومة خارج صلاحياتك.</p>' };
  const P = ixParsePeriod(q), n = ixTopN(q), F = { from: P.from, to: P.to }, cost = canCost(), meta = (m, h) => `<p class="muted small">الفترة: ${esc(P.t)} (${esc(P.from)} ← ${esc(P.to)}) · الطريقة: ${esc(m)}${h ? ` · <a href="${esc(h)}">فتح التقرير</a>` : ''}</p>`;
  switch (I.k) {
    case 'profit': { const R0 = pfRun(F).P; return { html: kpis([{ t: 'صافي المبيعات', v: money(R0.net) }, { t: 'مجمل الربح', v: money(R0.gp), s: pct(R0.gpm) }, { t: 'صافي الربح', v: money(R0.np), s: pct(R0.npm || 0) }]) + meta('من القيود والمستندات المرحّلة (تقرير الربح الشامل)', '#/profit') }; }
    case 'sales': { const A = fcRun(F); return { html: kpis([{ t: 'إجمالي المبيعات', v: money(A.SL.gross) }, { t: 'الخصومات', v: money(A.SL.disc) }, { t: 'المرتجعات', v: money(A.SL.ret) }, { t: 'صافي المبيعات', v: money(A.SL.net) }, { t: 'عدد بيانات البيع', v: fmt(A.SL.n, 0) }]) + meta('صافي بدون ضريبة بعد الخصومات والمرتجعات', '#/fincmp?t=sales') }; }
    case 'topItems': case 'colors': { const low = /أقل|اقل|أسوأ|اسوأ/.test(q), byP = /ربح/.test(q) && cost; const rs = ixPatterns(F, I.k === 'colors' ? 'color' : 'prod').filter(r => r.net > 0).sort(by(r => byP ? r.gp : r.net, !low)).slice(0, n); return { html: rs.length ? table([C('label', I.k === 'colors' ? 'اللون' : 'رقم الصنف'), C('qty', 'الكمية', 'num'), C('net', 'صافي المبيعات', 'money'), ...(cost ? [C('gp', 'الربح', 'money')] : [])], rs) + meta((low ? 'الأقل' : 'الأعلى') + ' حسب ' + (byP ? 'الربح' : 'صافي المبيعات'), '#/intel?t=furn&s=' + (I.k === 'colors' ? 'color' : 'prod')) : ixNoData('لا توجد مبيعات في ' + P.t) + meta('صافي المبيعات') }; }
    case 'seller': { const rs = ixEmployees(F); ixEmpScore(rs); if (/صافي|مبيعات/.test(q)) rs.sort(by(r => r.net, true)); return { html: rs.length ? table([C('name', 'الموظف'), C('net', 'صافي المبيعات', 'money'), C('n', 'بيانات البيع', 'num'), C('score', 'الدرجة', 'num')], rs.slice(0, Math.max(n, 1))) + meta('الدرجة المركبة (المبيعات والربح والتحصيل والمرتجعات والخصومات)', '#/intel?t=emp') : ixNoData('لا توجد مبيعات في ' + P.t) + meta('الدرجة المركبة') }; }
    case 'stale': { const rs = ixInventory({}).filter(r => r.cls === 'راكد').sort(by(r => r.value, true)); return { html: rs.length ? `<p>${rs.length} صنفاً راكداً${cost ? ' بقيمة <b>' + money(sum(rs, 'value')) + '</b>' : ''}.</p>` + table([C('code', 'الصنف'), C('name', 'الاسم'), C('q', 'الرصيد', 'num'), C('idle', 'أيام بلا بيع', 'num'), ...(cost ? [C('value', 'القيمة', 'money')] : [])], rs.slice(0, n)) + `<p class="muted small">الفترة: حتى اليوم · الطريقة: لا بيع منذ ${num(S.settings.staleDays) || 180} يوماً · <a href="#/intel?t=inv&s=stale">فتح القائمة</a></p>` : '<p class="ok">لا يوجد مخزون راكد حتى اليوم.</p>' }; }
    case 'reorder': { const rs = ixInventory({}).filter(r => r.need > 0); return { html: rs.length ? table([C('code', 'الصنف'), C('avail', 'المتاح', 'num'), C('cover', 'أيام التغطية', 'num'), C('need', 'الكمية المقترحة', 'num'), C('risk', 'الخطر')], rs.slice(0, n)) + `<p class="muted small">الفترة: طلب آخر ${ixNum('demandDays', 90)} يوماً · الطريقة: نقطة إعادة الطلب ومخزون الأمان · <a href="#/intel?t=inv&s=need">فتح القائمة</a></p>` : '<p class="ok">لا توجد أصناف بلغت حد الطلب.</p>' }; }
    case 'late': { const rs = collRows({ from: '', to: today() }).filter(r => r.over > 0.004).sort(by(r => r.over, true)); return { html: rs.length ? table([C('name', 'العميل'), C('over', 'المتأخر', 'money'), C('days', 'أيام التأخير', 'num'), C('bal', 'الرصيد', 'money')], rs.slice(0, n)) + '<p class="muted small">الفترة: حتى اليوم · الطريقة: تواريخ الاستحقاق · <a href="#/reports?r=ar-default">تقرير المتعثرين</a></p>' : '<p class="ok">لا يوجد عملاء متأخرون.</p>' }; }
    case 'cash': { const W = ixWorkingCap(today(), ''), CF = ixCashForecast(4); return { html: kpis([{ t: 'النقدية والبنوك', v: money(W.cash) }, { t: 'نسبة التداول', v: W.cur == null ? '—' : fmt(W.cur, 2) }, { t: 'الرصيد المتوقع بعد 4 أسابيع', v: money(CF.rows[3].bal), cls: CF.rows.some(r => r.warn) ? 'bad' : 'ok' }]) + '<p class="muted small">الفترة: حتى اليوم + 4 أسابيع · الطريقة: النقدية + المتحصلات المتوقعة − الالتزامات · <a href="#/intel?t=fin">التفاصيل</a></p>' }; }
    case 'be': { const B = ixBreakEven(F); return { html: (B.net <= 0 ? ixNoData('لا توجد مبيعات في ' + P.t) : kpis([{ t: 'مبيعات التعادل', v: B.be == null ? 'غير محققة' : money(B.be) }, { t: 'صافي المبيعات', v: money(B.net) }, { t: 'هامش الأمان', v: B.mos == null ? '—' : pct(B.mos) }])) + meta('التكاليف الثابتة ÷ نسبة هامش المساهمة', '#/intel?t=fin') }; }
    case 'fc': { const fc = ixForecast(/ربح/.test(q) && cost ? 'np' : 'sales', 3); return { html: !fc.ok ? ixNoData(fc.why) : table([C('m', 'الشهر'), C('v', 'التوقع', 'money'), C('lo', 'الأدنى', 'money'), C('hi', 'الأعلى', 'money')], fc.rows) + `<p class="muted small">الفترة: الأشهر الثلاثة القادمة · ${esc(fc.name)} · الطريقة: ${esc(fc.method)} · الثقة ${esc(fc.conf)} · <a href="#/intel?t=fc">التفاصيل</a></p>` }; }
    case 'warn': { const W = ixWarnings(); return { html: !W.ok ? ixNoData(W.why) : W.rows.length ? `<ul class="ix-list">${W.rows.map(r => `<li>${ixLvB(r.lvl)} <b>${esc(r.k)}</b> — ${esc(r.why)}</li>`).join('')}</ul><p class="muted small"><a href="#/intel?t=warn">الإنذار المبكر</a></p>` : '<p class="ok">لا توجد تنبيهات.</p>' }; }
    case 'waste': { const W = ixWaste(F); return { html: (W.rows.length ? kpis([{ t: 'عمليات القص', v: fmt(W.rows.length, 0) }, { t: 'الهدر', v: fmtQ(sum(W.rows, 'waste')) }, { t: 'متوسط النسبة', v: pct(W.mean) }, ...(cost ? [{ t: 'القيمة', v: money(sum(W.rows, 'v')) }] : [])]) : ixNoData('لا توجد عمليات قص مسجلة في ' + P.t)) + meta('من تسويات هدر القص المسجلة', '#/intel?t=furn&s=waste') }; }
    case 'exp': { const rs = agg(expLines(F), x => x.acc, x => accLabel(x.acc), ['amount']).sort(by(r => r.amount, true)); return { html: (rs.length ? `<p>إجمالي المصروفات <b>${money(sum(rs, 'amount'))}</b></p>` + table([C('label', 'الحساب'), C('amount', 'المبلغ', 'money')], rs.slice(0, n)) : ixNoData('لا توجد مصروفات في ' + P.t)) + meta('من قيود حسابات المصروفات', '#/reports?r=ex-unusual') }; }
  }
  return { html: '' };
}

const IX_BIND = {
  ai() {
    const run = () => { const q = $('#ix-q').value; let r; try { r = ixAsk(q); } catch (e) { r = { html: `<p class="bad">${esc(e.message)}</p>` }; } $('#ix-ans').innerHTML = `<div class="ix-ans"><div class="ix-q">❓ ${esc(q)}</div>${r.html}</div>`; };
    $('#ix-ask').onclick = run; $('#ix-q').onkeydown = e => { if (e.key === 'Enter') run(); };
    $$('[data-ex]').forEach(b => b.onclick = () => { $('#ix-q').value = b.dataset.ex; run(); });
  },
  cut(F) {
    const find = () => { const v = $('#ix-roll').value.trim(); return S.rolls.find(r => r.no === v) || null; };
    const upd = () => { const r = find(), b = r ? rollRemaining(r.id) : 0, c = num($('#ix-cut').value), w = num($('#ix-waste').value); $('#ix-before').value = r ? b : ''; $('#ix-after').value = r ? r3(b - w) : ''; $('#ix-pct').textContent = c + w > 0 ? 'نسبة الهدر ' + pct(w / (c + w) * 100) : ''; };
    ['#ix-roll', '#ix-cut', '#ix-waste'].forEach(s => $(s).oninput = upd);
    $('#ix-save').onclick = async () => {
      try {
        const r = find(); if (!r) throw new Error('اختر رولاً صحيحاً من القائمة');
        const w = num($('#ix-waste').value), it = item(r.itemId) || {};
        if (!$('#ix-emp').value) throw new Error('اختر الموظف المسؤول عن القص');
        if (!await confirmBox('تسجيل هدر ' + w + ' ' + (it.unit || '') + ' من الرول ' + r.no + ' (' + (it.code || '') + ')؟\nسيُرحّل كتسوية مخزنية «تالف».', 'تسجيل')) return;
        const d = ixRecordCut({ rollId: r.id, before: rollRemaining(r.id), cutQty: $('#ix-cut').value, waste: w, by: $('#ix-emp').value, srcNo: $('#ix-src').value.trim(), note: $('#ix-note').value.trim() });
        toast('تم تسجيل الهدر — ' + d.no); router();
      } catch (e) { toast(e.message, 'err'); }
    };
  },
  ctrl() {
    ixBindSettings();
    $$('[data-case]').forEach(b => b.onclick = async () => {
      const k = b.dataset.case, cur = ixCases()[k] || {};
      const v = await modal('معالجة واقعة', `${fld('الحالة', `<select id="ixc-st">${Object.entries(IX_CST).map(([a, t]) => opt(a, t, cur.st || 'review')).join('')}</select>`)}${fld('ملاحظة المراجعة', `<textarea id="ixc-n">${esc(cur.note || '')}</textarea>`)}`, { actions: [{ label: 'حفظ', cls: 'primary', onClick: ov => ({ st: $('#ixc-st', ov).value, note: $('#ixc-n', ov).value }) }, { label: 'إلغاء', value: null }] });
      if (!v) return; try { ixSetCase(k, v.st, v.note); toast('تم الحفظ'); router(); } catch (e) { toast(e.message, 'err'); }
    });
  },
  inv(F) {
    ixBindSettings();
    if ($('#ix-mkpo')) $('#ix-mkpo').onclick = async () => {
      const rows = ixInventory(F).filter(r => r.need > 0), br = F.b || defaultBranch();
      if (!await confirmBox('إنشاء أوامر شراء مسودة لـ ' + rows.length + ' صنفاً (مجمّعة حسب المورد) في فرع ' + branchName(br) + '؟\nلن يُرحّل شيء؛ راجعها وعدّلها قبل الاعتماد.', 'إنشاء المسودات')) return;
      const ds = reorderCreatePOs(rows, br); toast('تم إنشاء ' + ds.length + ' أمر شراء مسودة'); go('#/list/po');
    };
    if ($('#ix-mktrf')) $('#ix-mktrf').onclick = async () => {
      const rb = ixRebalance(F); if (!await confirmBox('إنشاء ' + new Set(rb.map(r => r.fromId + '>' + r.toId)).size + ' سند تحويل مسودة (' + rb.length + ' سطر)؟\nلن يُرحّل شيء.', 'إنشاء المسودات')) return;
      const g = {}; for (const r of rb) (g[r.fromId + '>' + r.toId] || (g[r.fromId + '>' + r.toId] = [])).push(r);
      for (const [k, rs] of Object.entries(g)) { const d = newDoc('trf'); d.branch = rs[0].fromId; d.toBranch = rs[0].toId; d.memo = 'مقترح إعادة توزيع ' + today(); d.lines = rs.map(r => ({ itemId: (S.items.find(i => i.code === r.code) || {}).id, qty: r.qty, price: 0 })); S.docs.push(d); }
      logAct('منظومة الذكاء', 'إنشاء سندات تحويل مسودة لإعادة التوزيع'); commit(); toast('تم إنشاء المسودات'); go('#/list/trf');
    };
  },
  recs() { $$('[data-rec]').forEach(b => b.onclick = async () => { if (!await confirmBox('تغيير حالة التوصية إلى «' + IX_RST[b.dataset.st] + '»؟')) return; try { ixSetRec(b.dataset.rec, b.dataset.st); toast('تم'); router(); } catch (e) { toast(e.message, 'err'); } }); },
  fc(F, link) { if ($('#ix-sdept')) $('#ix-sdept').onchange = e => go(link({ dept: e.target.value })); }
};
function ixBindSettings() {
  if (!$('#ix-sset')) return;
  $('#ix-sset').onclick = () => { if (!canX('ix_approve')) return toast('بدون صلاحية', 'err'); const s = ixSet(); $$('[data-ixs]').forEach(i => { if (i.value !== '') s[i.dataset.ixs] = num(i.value); }); logAct('إعدادات منظومة الذكاء', JSON.stringify(s).slice(0, 200)); commit(); toast('تم الحفظ'); router(); };
}

/* ---------- تقارير مركز التقارير (للمقارنة والفرز والتصدير) ---------- */
R('z-be', IXC, 'نقطة التعادل وهامش الأمان', F => { const B = ixBreakEven(F); return { kpis: [{ t: 'مبيعات التعادل', v: B.be == null ? 'غير محققة' : money(B.be) }, { t: 'هامش المساهمة', v: pct(B.cmr) }, { t: 'هامش الأمان', v: B.mos == null ? '—' : pct(B.mos) }], cols: [C('label', 'الحساب'), C('kind', 'النوع'), C('amount', 'المبلغ', 'money')], rows: B.rows, total: totals(B.rows, ['amount']), note: 'التعادل = التكاليف الثابتة ' + money(B.fixed) + ' ÷ نسبة هامش المساهمة. التكاليف المتغيرة = تكلفة المبيعات + المصروفات المتغيرة.' }; }, { cost: 1 });
R('z-wc', IXC, 'رأس المال العامل والسيولة ودورة النقد', F => { const W = ixWorkingCap(F.to, F.b); const rows = [['الأصول المتداولة', W.ca], ['الخصوم المتداولة', W.cl], ['رأس المال العامل', W.wc], ['النقدية والبنوك', W.cash], ['العملاء', W.ar], ['المخزون', W.inv], ['الموردون', W.ap]].map(([k, v]) => ({ k, v })); return { kpis: [{ t: 'نسبة التداول', v: W.cur == null ? '—' : fmt(W.cur, 2) }, { t: 'النسبة السريعة', v: W.quick == null ? '—' : fmt(W.quick, 2) }, { t: 'دورة النقد', v: W.ccc == null ? '—' : fmt(W.ccc, 0) + ' يوم' }], cols: [C('k', 'البند'), C('v', 'الرصيد', 'money')], rows, note: 'الأرصدة حتى نهاية الفترة. الأيام على آخر 90 يوماً.' }; }, { asOf: 1, perm: 'rp_fin' });
R('z-rolls', IXC, 'ربحية الرولات والبواقي', F => { const rs = ixRolls(F); return { cols: [C('no', 'الرول'), C('code', 'الصنف'), C('orig', 'الأصلي', 'num'), C('sold', 'المباع', 'num'), C('rem', 'المتبقي', 'num'), C('cpm', 'تكلفة المتر', 'money'), C('pm', 'بيع المتر', 'money'), C('profit', 'الربح', 'money'), C('waste', 'الهدر', 'num'), C('remV', 'قيمة المتبقي', 'money'), C('idle', 'أيام بلا بيع', 'num')], rows: rs, total: totals(rs, ['sold', 'rem', 'profit', 'waste', 'remV']) }; }, { cost: 1, f: ['dept'] });
R('z-waste', IXC, 'هدر القص حسب الموظف والصنف', F => { const W = ixWaste(F); return { kpis: [{ t: 'متوسط الهدر', v: pct(W.mean) }, { t: 'غير طبيعية', v: W.rows.filter(r => r.abn).length }], cols: [C('date', 'التاريخ'), C('no', 'التسوية'), C('roll', 'الرول'), C('code', 'الصنف'), C('emp', 'الموظف'), C('cut', 'المقصوص', 'num'), C('waste', 'الهدر', 'num'), C('p', 'النسبة', 'pct'), C('v', 'القيمة', 'money')], rows: W.rows, total: totals(W.rows, ['cut', 'waste', 'v']) }; }, { cost: 1 });
R('z-prod', IXC, 'تحليل النقشات (أرقام الأصناف) والموسمية', F => { const rs = ixPatterns(F, 'prod').sort(by(r => r.net, true)); return { cols: [C('label', 'رقم الصنف'), C('qty', 'الكمية', 'num'), C('net', 'صافي المبيعات', 'money'), C('gp', 'الربح', 'money'), C('gpm', 'الهامش', 'pct'), C('stock', 'المخزون', 'num'), C('stockV', 'قيمته', 'money'), C('q1', 'ر1', 'money'), C('q2', 'ر2', 'money'), C('q3', 'ر3', 'money'), C('q4', 'ر4', 'money'), C('peak', 'الذروة')], rows: rs, total: totals(rs, ['qty', 'net', 'gp', 'stockV']) }; }, { cost: 1, f: ['dept'] });
R('z-color', IXC, 'تحليل الألوان', F => { const rs = ixPatterns(F, 'color').sort(by(r => r.net, true)); return { cols: [C('label', 'اللون'), C('qty', 'الكمية', 'num'), C('net', 'صافي المبيعات', 'money'), C('gp', 'الربح', 'money'), C('gpm', 'الهامش', 'pct'), C('stock', 'المخزون', 'num'), C('stockV', 'قيمته', 'money'), C('peak', 'الذروة')], rows: rs, total: totals(rs, ['qty', 'net', 'gp', 'stockV']) }; }, { cost: 1, f: ['dept'] });
R('z-reorder', IXC, 'الذكاء المخزني: إعادة الطلب والنفاد', F => { const rs = ixInventory(F); return { cols: [C('code', 'الصنف'), C('name', 'الاسم'), C('avail', 'المتاح', 'num'), C('daily', 'الطلب اليومي', 'num'), C('cover', 'أيام التغطية', 'num'), C('out', 'النفاد المتوقع'), C('ss', 'مخزون الأمان', 'num'), C('rop', 'نقطة الطلب', 'num'), C('eoq', 'EOQ', 'num'), C('need', 'المقترح', 'num'), C('cls', 'التصنيف')], rows: rs.sort(by(r => r.cover ?? 1e9)), note: 'الطلب من آخر ' + ixNum('demandDays', 90) + ' يوماً حتى نهاية الفترة.' }; }, { asOf: 1, f: ['dept'] });
R('z-ctrl', IXC, 'وقائع الرقابة ومنع الخسائر', F => { const rs = ixControls(F); return { cols: [C('date', 'التاريخ'), C('rule', 'الواقعة'), C('detail', 'البيان'), C('user', 'المستخدم'), C('value', 'القيمة', 'money'), C('ref', 'المرجع'), C('sevT', 'الدرجة'), C('stT', 'الحالة')], rows: rs.map(r => ({ ...r, sevT: IX_SEV[r.sev], stT: IX_CST[r.status] })), total: totals(rs, ['value']), note: 'وقائع تستوجب المراجعة وليست اتهاماً.' }; }, { perm: 'ix_ctrl' });
R('z-emp', IXC, 'الأداء الموحد للموظفين', F => { const rs = ixEmployees(F); ixEmpScore(rs); return { cols: [C('rank', '#', 'num'), C('name', 'الموظف'), C('n', 'بيانات البيع', 'num'), C('net', 'صافي المبيعات', 'money'), C('disc', 'الخصومات', 'money'), C('ret', 'المرتجعات', 'money'), C('gp', 'الربح', 'money'), C('coll', 'التحصيل %', 'pct'), C('acq', 'عملاء جدد', 'num'), C('achP', 'تحقيق الهدف', 'pct'), C('score', 'الدرجة', 'num')], rows: rs, total: totals(rs, ['n', 'net', 'disc', 'ret', 'gp']) }; }, { perm: 'ix_emp' });
R('z-warn', IXC, 'الإنذار المبكر', () => { const W = ixWarnings(); return { cols: [C('sev', 'الدرجة'), C('k', 'المؤشر'), C('why', 'السبب'), C('per', 'المقارنة'), C('act', 'الإجراء')], rows: W.rows || [], note: W.ok ? '' : W.why }; });
