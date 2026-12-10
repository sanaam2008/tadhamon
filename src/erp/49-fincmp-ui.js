/* =====================================================================
   واجهة التقارير والتحليلات المالية — المقارنات الدورية (#/fincmp)
   اللوحة التنفيذية · المبيعات · المشتريات · المصروفات · الأرباح · الرسوم · التحليل الذكي · مقارنة السنوات · المطابقة · المحفوظات
   أي رقم يفتح تفاصيله (dr=…) بشكل متدرج: الإجمالي ← الحساب/بيان البيع ← المستند الأصلي
   ===================================================================== */
const FC_TABS = [
  ['dash', '📊 اللوحة التنفيذية', 'fc_view'], ['sales', '🛒 المبيعات', 'fc_sales'], ['pur', '📦 المشتريات', 'fc_pur'], ['exp', '💸 المصروفات', 'fc_exp'],
  ['profit', '💹 الأرباح', 'fc_profit'], ['charts', '📈 الرسوم البيانية', 'fc_view'], ['smart', '🧠 التحليل الذكي', 'fc_view'], ['years', '🗓 مقارنة السنوات', 'fc_profit'],
  ['recon', '✅ المطابقة', 'fc_view'], ['saved', '💾 المحفوظات', 'fc_view']
];
const FC_DIMS_S = { seller: ['البائع', 'fc_emp'], emp: ['الموظف', 'fc_emp'], cust: ['العميل'], item: ['الصنف'], dept: ['مجموعة الأصناف'], br: ['الفرع'], wh: ['المستودع'], proj: ['المشروع'], pay: ['طريقة الدفع'], itype: ['نوع بيان البيع'] };
const FC_DIMS_P = { supp: ['المورد'], item: ['الصنف'], dept: ['المجموعة'], br: ['الفرع'], wh: ['المستودع'], by: ['الموظف المسؤول', 'fc_emp'], pay: ['طريقة الدفع'] };
function fcColsSel() { try { const v = JSON.parse(localStorage.getItem('fc_cols') || 'null'); if (Array.isArray(v) && v.length) return v.filter(k => FC_COLS[k]); } catch (e) { /* التخزين غير متاح */ } return Object.keys(FC_COLS); }
const fcPctT = (p, tag) => p == null ? (tag || '—') : (p > 0 ? '+' : '') + fmt(p, 1) + '%';
const fcVal = (v, f) => v == null ? '—' : f === 'pct' ? pct(v) : f === 'num' ? fmt(v, 0) : money(v);
const fcDiffT = (d, f) => d == null ? '—' : (d > 0 ? '+' : d < 0 ? '−' : '') + (f === 'pct' ? fmt(Math.abs(d), 1) + ' نقطة' : f === 'num' ? fmt(Math.abs(d), 0) : fmt(Math.abs(d)));

/** جدول المقارنة الموحد: البيان | الحالية | السابقة | الفرق | نسبة التغير | الاتجاه (+ السنة الماضية) */
function fcCmpTable(rows, cols, lnk, o = {}) {
  const on = k => cols.includes(k);
  const head = `<tr><th>البيان</th>${on('cur') ? `<th class="n">${esc(o.curT || FC_COLS.cur)}</th>` : ''}${on('prev') ? `<th class="n">${esc(o.prevT || FC_COLS.prev)}</th>` : ''}${on('diff') ? '<th class="n">الفرق</th>' : ''}${on('pct') ? '<th class="n">نسبة التغير</th>' : ''}${on('dir') ? '<th class="c">الاتجاه</th>' : ''}${on('yoy') ? `<th class="n">${esc(o.yoyT || FC_COLS.yoy)}</th>` : ''}${on('yoyp') ? '<th class="n">التغير السنوي</th>' : ''}</tr>`;
  const body = rows.map(r => {
    const dir = fcDir(r.d, r.good), ydir = fcDir(r.yd, r.good), a = (v, txt) => r.dr && lnk ? `<a href="${esc(lnk({ dr: r.dr }))}" title="عرض التفاصيل">${txt}</a>` : txt;
    return `<tr class="${r.b ? 'b' : ''}"><td>${a(0, esc(r.t))}${r.tip ? ` <small class="muted" title="${esc(r.tip)}">ⓘ</small>` : ''}</td>${on('cur') ? `<td class="n">${a(1, fcVal(r.cur, r.f))}</td>` : ''}${on('prev') ? `<td class="n muted">${fcVal(r.prev, r.f)}</td>` : ''}${on('diff') ? `<td class="n fc-${dir.c}">${fcDiffT(r.d, r.f)}</td>` : ''}${on('pct') ? `<td class="n fc-${dir.c}">${r.f === 'pct' ? '—' : fcPctT(r.p, r.tag)}</td>` : ''}${on('dir') ? `<td class="c"><span class="fc-ar fc-${dir.c}" title="${dir.c === 'neu' ? 'تغير محايد (لا يعني تحسناً أو تراجعاً بذاته)' : dir.c === 'up' ? 'تحسن' : dir.c === 'down' ? 'تراجع' : 'ثابت'}">${dir.a}</span></td>` : ''}${on('yoy') ? `<td class="n muted">${fcVal(r.yoy, r.f)}</td>` : ''}${on('yoyp') ? `<td class="n fc-${ydir.c}">${r.f === 'pct' ? fcDiffT(r.yd, 'pct') : fcPctT(r.yp, r.ytag)}</td>` : ''}</tr>`;
  }).join('');
  return `<div class="tbl-wrap"><table class="tbl fc-cmp" data-xls="1"><thead>${head}</thead><tbody>${body}</tbody></table></div>`;
}
/** بطاقة مؤشر تنفيذية */
function fcKpi(r, lnk, cls = '') {
  const dir = fcDir(r.d, r.good), tag = r.dr ? 'a' : 'div';
  return `<${tag} class="kpi pfk fck ${cls}" ${r.dr ? `href="${esc(lnk({ dr: r.dr }))}"` : ''}><span>${esc(r.t)}</span><b>${esc(fcVal(r.cur, r.f))}</b>
    <div class="pfk-c"><span class="dl fc-${dir.c}">${dir.a} ${r.f === 'pct' ? fcDiffT(r.d, 'pct') : fcPctT(r.p, r.tag)}</span><small>السابقة: ${esc(fcVal(r.prev, r.f))}</small></div>
    ${r.yoy != null ? `<small class="pfk-s">العام الماضي: ${esc(fcVal(r.yoy, r.f))} (${r.f === 'pct' ? fcDiffT(r.yd, 'pct') : fcPctT(r.yp, r.ytag)})</small>` : ''}</${tag}>`;
}
/** أعمدة مجمعة لعدة سلاسل (تدعم السالب) */
function fcColsN(labels, series, o = {}) {
  const n = labels.length; if (!n) return '<p class="muted small az-empty">لا توجد بيانات.</p>';
  const W = 1000, H = o.h || 240, all = series.flatMap(s => s.vals), mx = Math.max(0, ...all), mn = Math.min(0, ...all), span = (mx - mn) || 1;
  const y = v => 8 + (mx - v) / span * (H - 16), gw = W / n, bw = Math.min(46, gw * 0.8 / series.length);
  let bars = '';
  labels.forEach((l, i) => series.forEach((s, j) => {
    const v = s.vals[i] || 0, x = i * gw + (gw - bw * series.length) / 2 + j * bw, y0 = y(0), y1 = y(v);
    bars += `<rect x="${x.toFixed(1)}" y="${Math.min(y0, y1).toFixed(1)}" width="${Math.max(1, bw - 2).toFixed(1)}" height="${Math.max(1, Math.abs(y1 - y0)).toFixed(1)}" rx="3" fill="${s.c}" data-tip="${esc(l)} — ${esc(s.name)}|${esc(o.fmt ? o.fmt(v) : money(v))}"/>`;
  }));
  const zero = `<line x1="0" x2="${W}" y1="${y(0).toFixed(1)}" y2="${y(0).toFixed(1)}" class="gl" stroke="#9aa59e"/>`;
  const lv = [mx, (mx + mn) / 2, mn].filter((v, i, a) => a.indexOf(v) === i);
  return `<div class="dchart fc-cn"><div class="ch-h"><span></span><span class="lg">${series.map(s => `<i style="background:${s.c}"></i>${esc(s.name)} `).join('')}</span></div>
    <div class="fc-cnw"><div class="fc-yl">${lv.map(v => `<span style="top:${(y(v) / H * 100).toFixed(1)}%">${esc(short(v))}</span>`).join('')}</div>
    <svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" role="img" aria-label="${esc(o.label || '')}">${zero}${bars}</svg></div>
    <div class="fc-xl">${labels.map(l => `<span>${esc(l)}</span>`).join('')}</div></div>`;
}
const FC_C = { a: '#257de0', b: '#f47230', c: '#00b894', d: '#6a4ce2' };

/* ---------- السلاسل الزمنية للرسوم ---------- */
function fcBuckets(PR, g, win) {
  const cal = PR.cal;
  let end = PR.to, start;
  if (win === 'range' && PR.p !== 'd' && PR.p !== 'w') start = fcUnitStart(g, PR.from, cal);
  else if (win === 'year') start = fcUnitStart('y', PR.to, cal);
  else { const n = g === 'w' ? 12 : g === 'q' ? 8 : g === 'h' ? 6 : g === 'y' ? 5 : g === 'd' ? 31 : 12; start = fcShift(g, fcUnitStart(g, PR.to, cal), -(n - 1), cal); }
  const out = []; let s = start, guard = 0;
  while (s <= end && guard++ < 120) { const e = fcUnitEnd(g, s, cal); out.push({ from: s, to: e < end ? e : end, lbl: g === 'd' ? s.slice(5) : g === 'w' ? s.slice(5) : fcLabel(g, s, e, cal) }); s = addDays(e, 1); }
  return out;
}
const FC_SER = { net: ['صافي المبيعات', r => r.SL.net], gross: ['إجمالي المبيعات', r => r.SL.gross], pnet: ['صافي المشتريات', r => r.PU.net], etotal: ['المصروفات', r => r.EX.total], gp: ['مجمل الربح', r => r.P.gp, 'fc_cost'], np: ['صافي الربح', r => r.P.np, 'fc_profit'], ret: ['المرتجعات', r => r.SL.ret], disc: ['الخصومات', r => r.SL.disc], n: ['عدد بيانات البيع', r => r.SL.n] };
function fcSeries(F, buckets, yoy, g) {
  const cal = fcCal();
  return buckets.map(b => {
    let f = b;
    if (yoy) {
      if (cal === 'h' && ['m', 'q', 'h', 'y'].includes(g)) { const s0 = hAddMonths(b.from, -12); f = { from: s0, to: addDays(s0, daysBetween(b.from, b.to)) }; }
      else f = { from: fcYB(b.from), to: fcYB(b.to) };
    }
    return fcRun({ ...F, from: f.from, to: f.to });
  });
}

/* ---------- الصفحة ---------- */
route('fincmp', () => {
  if (!canX('fc_view')) { view().innerHTML = `<div class="card"><h3>لا تملك صلاحية</h3><p>لوحة المقارنات المالية تحتاج صلاحية «مشاهدة لوحة المقارنات المالية» من مصفوفة الصلاحيات.</p></div>`; return; }
  const q = CUR.q, PR = fcPeriods(q), cols = fcColsSel();
  const F = { from: PR.from, to: PR.to, b: q.get('b') || '' }; FC_FKEYS.forEach(k => { const v = q.get(k); if (v) F[k] = v; });
  const FP = { ...F, ...PR.prev }, FY = { ...F, ...PR.yoy };
  const tabs = FC_TABS.filter(t => canX(t[2])), tab = tabs.some(t => t[0] === q.get('tab')) ? q.get('tab') : 'dash', dr = q.get('dr') || '';
  const link = o => { const p = new URLSearchParams(CUR.q); for (const [k, v] of Object.entries(o)) v ? p.set(k, v) : p.delete(k); if (!('dr' in o)) p.delete('dr'); return '#/fincmp?' + p; };
  const set = o => go(link(o));
  setTitle('التقارير والتحليلات المالية — المقارنات الدورية');
  const A = fcRun(F), B = fcRun(FP), Y = fcRun(FY);
  const cmpT = PR.cmp === 'yoy' ? 'نفس الفترة من العام الماضي' : PR.cmp === 'custom' ? 'فترة مقارنة مخصصة' : 'الفترة السابقة';
  const tOpt = { curT: PR.label, prevT: PR.prevLabel, yoyT: PR.yoyLabel };
  const RC = fcRecon(A, F);
  const cal = PR.cal, years = fcYearOpts(cal);
  const nowP = cal === 'h' ? hParts(PR.from) : { y: +PR.from.slice(0, 4), m: +PR.from.slice(5, 7) };

  /* ---------- الفلاتر ---------- */
  const fl = (k, t, inner, on) => `<label class="pf-fl ${on ?? F[k] ? 'on' : ''}"><span>${t}</span>${inner}</label>`;
  const sel = (k, opts, any) => `<select data-k="${k}">${opt('', any, F[k])}${opts}</select>`;
  const pSel = ['y', 'q', 'h', 'm'].includes(PR.p);
  const filters = `<div class="card pf-filters fc-filters"><div class="chips">${Object.entries(FC_PTYPES).map(([k, v]) => `<a class="chip ${PR.p === k ? 'on' : ''}" href="${link({ p: k, ref: '', from: k === 'c' ? PR.from : '', to: k === 'c' ? PR.to : '' })}">${v}</a>`).join('')}
      <span class="sp"></span>${PR.p !== 'c' ? `<span class="fc-pnav"><a class="btn sm" href="${link({ ref: fcShift(PR.p, PR.from, -1, cal) })}" title="الفترة السابقة">›</a><b class="fc-per">${esc(PR.label)}</b><a class="btn sm" href="${link({ ref: fcShift(PR.p, PR.from, 1, cal) })}" title="الفترة التالية">‹</a></span>` : ''}</div>
    <div class="pf-fgrid">
      ${PR.p === 'c' ? fl('from', 'من تاريخ', `<input type="date" id="fc-from" value="${PR.from}">`, 1) + fl('to', 'إلى تاريخ', `<input type="date" id="fc-to" value="${PR.toFull}">`, 1) : ''}
      ${pSel ? fl('yr', 'السنة' + (cal === 'h' ? ' (هجري)' : ''), `<select id="fc-yr">${years.map(y => opt(String(y), String(y) + (cal === 'h' ? 'هـ' : ''), String(nowP.y))).join('')}</select>`, 1) : ''}
      ${PR.p === 'q' ? fl('qn', 'الربع السنوي', `<select id="fc-qn">${[1, 2, 3, 4].map(i => opt(String(i), 'الربع ' + ['الأول', 'الثاني', 'الثالث', 'الرابع'][i - 1], String(Math.ceil(nowP.m / 3)))).join('')}</select>`, 1) : ''}
      ${PR.p === 'h' ? fl('hn', 'نصف السنة', `<select id="fc-hn">${opt('1', 'النصف الأول', nowP.m <= 6 ? '1' : '2')}${opt('2', 'النصف الثاني', nowP.m <= 6 ? '1' : '2')}</select>`, 1) : ''}
      ${PR.p === 'm' ? fl('mn', 'الشهر', `<select id="fc-mn">${(cal === 'h' ? FC_HM : FC_GM).map((m, i) => opt(String(i + 1), m, String(nowP.m))).join('')}</select>`, 1) : ''}
      ${PR.p === 'w' || PR.p === 'd' ? fl('ref', PR.p === 'w' ? 'الأسبوع (أي يوم فيه)' : 'اليوم', `<input type="date" id="fc-ref" value="${PR.from}">`, 1) : ''}
      ${fl('cmp', 'المقارنة مع', `<select id="fc-cmp">${opt('prev', PR.p === 'h' ? 'النصف السابق (الأول مقابل الثاني)' : PR.p === 'm' ? 'الشهر السابق' : PR.p === 'w' ? 'الأسبوع السابق' : PR.p === 'q' ? 'الربع السابق' : PR.p === 'y' ? 'السنة السابقة' : 'الفترة السابقة', PR.cmp)}${opt('yoy', 'نفس الفترة من العام الماضي', PR.cmp)}${opt('custom', 'فترة أخرى أحددها', PR.cmp)}</select>`, 1)}
      ${PR.cmp === 'custom' ? fl('c2f', 'مقارنة من', `<input type="date" id="fc-c2f" value="${PR.prev.from}">`, 1) + fl('c2t', 'مقارنة إلى', `<input type="date" id="fc-c2t" value="${PR.prev.to}">`, 1) : ''}
      ${oneBranch() ? '' : fl('b', 'الفرع', sel('b', activeBranches().map(b => opt(b.id, b.name, F.b)).join(''), 'كل الفروع'))}
      ${fl('wh', 'المستودع', sel('wh', activeBranches().map(b => opt(b.id, b.name, F.wh)).join(''), 'كل المستودعات'))}
      ${canX('fc_emp') ? fl('emp', 'الموظف', sel('emp', S.employees.map(e => opt(e.id, e.name, F.emp)).join(''), 'كل الموظفين')) : ''}
      ${canX('fc_emp') ? fl('seller', 'البائع', sel('seller', S.users.map(u => opt(u.id, u.name, F.seller)).join(''), 'كل البائعين')) : ''}
      ${fl('supp', 'المورد', sel('supp', S.suppliers.map(s => opt(s.id, s.name, F.supp)).join(''), 'كل الموردين'))}
      ${fl('cust', 'العميل', sel('cust', S.customers.map(c => opt(c.id, c.name, F.cust)).join(''), 'كل العملاء'))}
      ${fl('item', 'الصنف', `<input type="search" id="fc-item" placeholder="رقم أو اسم الصنف" value="${esc(item(F.item) ? item(F.item).code + ' ' + item(F.item).name : '')}">`)}
      ${fl('dept', 'المجموعة', sel('dept', DEPTS.map(d => opt(d, d, F.dept)).join(''), 'كل المجموعات'))}
      ${fl('acc', 'الحساب المحاسبي', sel('acc', postable().filter(a => pfKind(a.code) === 'exp').map(a => opt(a.code, a.code + ' ' + a.name, F.acc)).join(''), 'كل حسابات المصروفات'))}
      ${['owner', 'gm'].includes((me() || {}).role) ? fl('cal', 'تقويم العمل', `<select id="fc-cal" ${fcHijriOk() ? '' : 'disabled'}>${opt('g', 'ميلادي', cal)}${opt('h', 'هجري (أم القرى)', cal)}</select>`, 1) : ''}
    </div>
    <div class="fc-fbar small"><span class="muted">${esc(PR.label)}: ${esc(fcDateLbl(PR.from))} ← ${esc(fcDateLbl(PR.to))}${cal === 'g' && fcHijriOk() ? ' · ' + esc(hLabel(PR.from)) + ' ← ' + esc(hLabel(PR.to)) : ''} · مقارنة مع ${esc(cmpT)}: ${esc(fcDateLbl(PR.prev.from))} ← ${esc(fcDateLbl(PR.prev.to))}</span>
      ${FC_FKEYS.some(k => F[k]) || F.b ? `<span class="muted">· الفلاتر: ${fcFiltText(F)} — المبيعات والأرباح تتأثر بالمستودع/الموظف/البائع/العميل/الصنف/المجموعة، والمشتريات بالمورد/الصنف/المجموعة/المستودع، والمصروفات بالفرع والحساب</span>` : ''}
      <a class="btn sm" href="#/fincmp${tab !== 'dash' ? '?tab=' + tab : ''}">↺ إعادة ضبط الفلاتر</a></div></div>`;
  const warns = [];
  if (PR.partial) warns.push(`⏳ المقارنة <b>غير مكتملة</b>: ${esc(PR.label)} لم تنتهِ بعد — تتم مقارنة ${PR.elapsed} يوم منقضٍ من ${PR.days} بالأيام المناظرة من الفترة المقارنة فقط.`);
  if (!RC.final) warns.push(`⚠ الأرقام <b>غير نهائية</b>: توجد فروقات أو بيانات ناقصة — <a href="${link({ tab: 'recon' })}">اعرض المطابقة</a>`);
  if (S.settings.lockTo && PR.to <= S.settings.lockTo) warns.push(`🔒 الفترة مقفلة محاسبياً حتى ${esc(S.settings.lockTo)} — الأرقام لن تتغير بقيود جديدة.`);
  const banner = (warns.length ? warns.map(w => `<div class="pf-ban ${w.startsWith('⚠') ? 'bad' : 'warn'}">${w}</div>`).join('') : '') + (RC.final ? `<div class="pf-ban ok">✅ الأرقام مطابقة لدفتر الأستاذ وميزان المراجعة</div>` : '');
  const EXP = canX('fc_export') && canX('export');
  const head = `<div class="toolbar pf-top"><h2 class="pf-h">📊 التقارير والتحليلات المالية — المقارنات الدورية <small class="muted">${esc(PR.label)}${F.b ? ' · ' + esc(branchName(F.b)) : ''}</small></h2><span class="sp"></span>
    ${EXP ? `<button class="btn" id="fc-out-s">🖨 تقرير تنفيذي مختصر</button><button class="btn" id="fc-out-d">📑 تقرير مالي تفصيلي</button><select class="btn" id="fc-out-p"><option value="">📅 تقرير مقارنة دورية…</option>${['m', 'w', 'q', 'h', 'y'].map(k => opt(k, 'تقرير مقارنة ' + FC_PTYPES[k], '')).join('')}</select>` : ''}
    <button class="btn" id="fc-save">⭐ حفظ المقارنة</button>${canX('fc_approve') ? `<button class="btn primary" id="fc-ok" ${RC.final ? '' : 'disabled title="لا يمكن الاعتماد مع وجود فروقات جوهرية"'}>✔ اعتماد</button>` : ''}
    <details class="fc-colsel"><summary class="btn">⚙ الأعمدة</summary><div class="card">${Object.entries(FC_COLS).map(([k, t]) => `<label class="chk"><input type="checkbox" class="fc-col" value="${k}" ${cols.includes(k) ? 'checked' : ''}> ${esc(t)}</label>`).join('')}</div></details></div>`;
  const nav = `<div class="pf-nav">${tabs.map(([k, t]) => `<a class="bi-tab ${k === tab && !dr ? 'on' : ''}" href="${link({ tab: k, dr: '' })}">${t}</a>`).join('')}</div>`;
  const secs = Object.keys(FC_SEC).filter(s => canX(FC_SEC[s][1]));
  const C = {}; secs.forEach(s => C[s] = fcCompare(s, A, B, Y));
  let body = '';

  if (dr) body = fcDrill(dr, A, B, F, PR, link);
  else if (tab === 'dash') {
    const pick = (s, k) => (C[s] || []).find(r => r.k === k);
    const hero = [pick('sales', 'net'), pick('pur', 'pnet'), pick('exp', 'etotal'), pick('profit', 'gp'), pick('profit', 'np'), pick('profit', 'npm')].filter(Boolean);
    const ins = fcInsights(A, B, PR, link);
    body = `<div class="pf-kpis fc-hero">${hero.map((r, i) => fcKpi(r, link, i === 0 || r.k === 'np' ? (r.cur >= 0 ? 'hero' : 'bad') : '')).join('')}</div>
      ${fcAnswers(A, B, Y, PR, link, ins)}
      <div class="dgrid g2">${secs.map(s => biCard('c-' + s, 'مقارنة ' + FC_SEC[s][0], fcCmpTable(C[s], cols, link, tOpt) + `<p class="small"><a href="${link({ tab: s })}">التحليل التفصيلي ←</a></p>`)).join('')}</div>`;
  }
  else if (tab === 'sales') body = fcCmpCard(C.sales, 'مقارنة المبيعات', cols, link, tOpt) + fcSalesDims(A, B, q.get('dim') || 'seller', link);
  else if (tab === 'pur') body = fcCmpCard(C.pur, 'مقارنة المشتريات', cols, link, tOpt) + fcPurTab(A, B, q.get('dim') || 'supp', link, PR);
  else if (tab === 'exp') body = fcCmpCard(C.exp, 'مقارنة المصروفات', cols, link, tOpt) + fcExpTab(A, B, q.get('sort') || 'v', link, PR);
  else if (tab === 'profit') body = fcCmpCard(C.profit, 'مقارنة الأرباح', cols, link, tOpt) + fcProfitTab(A, B, link, PR);
  else if (tab === 'charts') body = fcChartsTab(A, B, F, PR, q, link);
  else if (tab === 'smart') body = fcSmartTab(fcInsights(A, B, PR, link));
  else if (tab === 'years') body = fcYearsTab(F, PR, +(q.get('ny') || 3), link);
  else if (tab === 'recon') body = fcReconTab(RC);
  else if (tab === 'saved') body = fcSavedTab();

  view().innerHTML = `<div class="pfx fcx az">${head}${banner}${filters}${nav}<div class="pf-body">${body}</div><div id="az-tip" class="az-tip" hidden></div></div>`;

  /* ---------- التفاعل ---------- */
  const root = view();
  $$('.fc-filters select[data-k]', root).forEach(s => s.onchange = () => set({ [s.dataset.k]: s.value }));
  const refFrom = () => {
    const y = +($('#fc-yr') || {}).value || nowP.y; let m = 1;
    if (PR.p === 'q') m = (+$('#fc-qn').value - 1) * 3 + 1; else if (PR.p === 'h') m = $('#fc-hn').value === '2' ? 7 : 1; else if (PR.p === 'm') m = +$('#fc-mn').value;
    if (cal === 'h') { const t0 = hMonthStart(today()), h0 = hParts(today()); return hAddMonths(t0, (y - h0.y) * 12 + (m - h0.m)); }
    return y + '-' + String(m).padStart(2, '0') + '-01';
  };
  ['#fc-yr', '#fc-qn', '#fc-hn', '#fc-mn'].forEach(s => { const e = $(s, root); if (e) e.onchange = () => set({ ref: refFrom() }); });
  if ($('#fc-ref')) $('#fc-ref').onchange = e => e.target.value && set({ ref: e.target.value });
  if ($('#fc-from')) $('#fc-from').onchange = $('#fc-to').onchange = () => { const a = $('#fc-from').value, b = $('#fc-to').value; if (a && b && a <= b) set({ p: 'c', from: a, to: b }); else toast('تاريخ البداية لازم يكون قبل النهاية', 'warn'); };
  $('#fc-cmp').onchange = e => set({ cmp: e.target.value === 'prev' ? '' : e.target.value, c2f: e.target.value === 'custom' ? PR.prev.from : '', c2t: e.target.value === 'custom' ? PR.prev.to : '' });
  if ($('#fc-c2f')) $('#fc-c2f').onchange = $('#fc-c2t').onchange = () => { const a = $('#fc-c2f').value, b = $('#fc-c2t').value; if (a && b && a <= b) set({ cmp: 'custom', c2f: a, c2t: b }); };
  if ($('#fc-cal')) $('#fc-cal').onchange = e => { fcCfg().cal = e.target.value; FC_CACHE.clear(); logAct('تغيير تقويم العمل للتقارير', e.target.value === 'h' ? 'هجري' : 'ميلادي'); commit(); set({ ref: '' }); };
  const ii = $('#fc-item'); if (typeof itemSuggest === 'function') itemSuggest(ii, { onPick: it => set({ item: it.id }) }); ii.addEventListener('input', () => { if (!ii.value.trim() && F.item) set({ item: '' }); });
  $$('.fc-col', root).forEach(c => c.onchange = () => { const v = $$('.fc-col', root).filter(x => x.checked).map(x => x.value); try { localStorage.setItem('fc_cols', JSON.stringify(v.length ? v : ['cur'])); } catch (e) { /* غير متاح */ } set({}); });
  pfBindTables(root);
  $$('.az-tv', root).forEach(b => b.onclick = () => { const c = b.closest('.az-c'), t = $('.az-tbl', c), on = t.hidden; t.hidden = !on; $('.az-body', c).hidden = on; b.classList.toggle('primary', on); });
  const tip = $('#az-tip', root), az = $('.fcx', root);
  az.addEventListener('mousemove', e => { const el = e.target.closest('[data-tip]'); if (!el) { tip.hidden = true; return; } const [a, b2, c] = el.dataset.tip.split('|'); tip.innerHTML = `<b>${esc(a)}</b><span>${esc(b2 || '')}</span>${c ? `<small>${esc(c)}</small>` : ''}`; tip.hidden = false; const w = tip.offsetWidth; tip.style.left = Math.min(window.innerWidth - w - 8, Math.max(8, e.clientX - w / 2)) + 'px'; tip.style.top = (e.clientY - tip.offsetHeight - 12) + 'px'; });
  $$('[data-set]', root).forEach(el => el.onchange = () => set({ [el.dataset.set]: el.value }));
  const out = (mode, p2) => {
    if (!EXP) return toast('ما عندك صلاحية تصدير التقارير', 'err');
    let a = A, b = B, y = Y, pr = PR;
    if (p2) { const qq = new URLSearchParams(CUR.q); qq.set('p', p2); qq.set('ref', PR.from); qq.delete('from'); qq.delete('to'); pr = fcPeriods(qq); a = fcRun({ ...F, from: pr.from, to: pr.to }); b = fcRun({ ...F, ...pr.prev }); y = fcRun({ ...F, ...pr.yoy }); }
    const t = p2 ? 'تقرير المقارنة ' + FC_PTYPES[p2] : mode === 'd' ? 'التقرير المالي التفصيلي' : 'التقرير التنفيذي المختصر';
    showOutput(t, fcPaper(a, b, y, pr, F, mode, cols, fcRecon(a, F), t), { fileName: t + ' ' + pr.from + ' ' + pr.to });
  };
  if ($('#fc-out-s')) $('#fc-out-s').onclick = () => out('s');
  if ($('#fc-out-d')) $('#fc-out-d').onclick = () => out('d');
  if ($('#fc-out-p')) $('#fc-out-p').onchange = e => { const v = e.target.value; e.target.value = ''; if (v) out('s', v); };
  $('#fc-save').onclick = async () => {
    const name = await promptBox('حفظ المقارنة', 'اسم المقارنة', PR.label + ' مقابل ' + PR.prevLabel); if (!name) return;
    const p = new URLSearchParams(CUR.q); p.delete('dr');
    const list = S.settings.fcSaved = S.settings.fcSaved || []; list.push({ id: uid(), name: String(name).slice(0, 120), q: p.toString(), at: today() + ' ' + nowTime(), by: (me() || {}).name });
    if (list.length > 100) list.splice(0, list.length - 100);
    logAct('حفظ مقارنة مالية', name); commit(); toast('تم حفظ المقارنة ✓');
  };
  if ($('#fc-ok')) $('#fc-ok').onclick = () => {
    if (!RC.final) return toast('لا يمكن اعتماد أرقام فيها فروقات جوهرية', 'err');
    const list = S.settings.fcSnaps = S.settings.fcSnaps || [], k = {};
    for (const s of Object.keys(FC_SEC)) for (const r of fcCompare(s, A, B, Y)) k[r.k] = [r.cur, r.prev];
    list.push({ id: uid(), per: PR.label, from: PR.from, to: PR.to, cmp: PR.prevLabel, partial: PR.partial, b: F.b || '', filt: fcFiltText(F), at: today() + ' ' + nowTime(), by: (me() || {}).name, k });
    if (list.length > 120) list.splice(0, list.length - 120);
    logAct('اعتماد تقرير المقارنات', PR.label); commit(); toast('تم الاعتماد وحفظ نسخة الأرقام ✓'); set({ tab: 'saved' });
  };
  $$('.fc-sdel', root).forEach(b => b.onclick = () => { S.settings.fcSaved = (S.settings.fcSaved || []).filter(x => x.id !== b.dataset.id); commit(); set({}); });
});

/* ---------- أجزاء الصفحة ---------- */
function fcFiltText(F) {
  const nm = { b: ['الفرع', v => branchName(v)], wh: ['المستودع', v => branchName(v)], emp: ['الموظف', v => (emp(v) || {}).name], seller: ['البائع', v => userName(v)], supp: ['المورد', v => (supp(v) || {}).name], cust: ['العميل', v => (cust(v) || {}).name], item: ['الصنف', v => (item(v) || {}).name], dept: ['المجموعة', v => v], acc: ['الحساب', v => v + ' ' + ((acc(v) || {}).name || '')] };
  return Object.entries(nm).filter(([k]) => F[k]).map(([k, [t, f]]) => t + ': ' + (f(F[k]) || F[k])).join(' · ') || 'بدون';
}
function fcYearOpts(cal) {
  const ds = S.docs.map(d => d.date).filter(Boolean).concat(S.journals.map(j => j.date)).sort();
  const first = ds[0] || today(), last = today();
  if (cal === 'h') { const a = hParts(first).y, b = hParts(last).y; return Array.from({ length: Math.max(1, b - a + 2) }, (_, i) => b + 1 - i).slice(0, 12); }
  const a = +first.slice(0, 4), b = +last.slice(0, 4); return Array.from({ length: Math.max(1, b - a + 2) }, (_, i) => b + 1 - i).slice(0, 12);
}
const fcCmpCard = (rows, t, cols, lnk, o) => biCard('cmp', t, fcCmpTable(rows, cols, lnk, o) + '<p class="small muted">اضغط على أي بند أو قيمة لعرض العمليات التي كوّنتها. النسبة = (الحالية − السابقة) ÷ |السابقة| × 100، وعند صفر السابقة تظهر «جديد».</p>');

/** إجابات الإدارة السريعة (من البيانات فقط) */
function fcAnswers(A, B, Y, PR, lnk, ins) {
  const qa = [], cs = fcChg(A.SL.net, B.SL.net);
  if (canX('fc_sales')) qa.push(['هل المبيعات تنمو أم تتراجع؟', cs.p == null ? (A.SL.net ? 'مبيعات جديدة بدون مبيعات في الفترة المقارنة' : 'لا توجد مبيعات في الفترتين') : `${cs.d >= 0 ? '📈 تنمو' : '📉 تتراجع'}: ${fcPctT(cs.p)} (${money(A.SL.net)} مقابل ${money(B.SL.net)})`, lnk({ tab: 'sales' })]);
  if (canX('fc_pur') && canX('fc_sales')) { const r = A.SL.net ? A.PU.net / A.SL.net * 100 : null, pr = B.SL.net ? B.PU.net / B.SL.net * 100 : null, sf = fcStockFlow(A.F.from, A.F.to, A.F.b); qa.push(['هل المشتريات تتناسب مع حجم النشاط؟', r == null ? `مشتريات ${money(A.PU.net)} بدون مبيعات في الفترة` : `المشتريات ${fmt(r, 1)}% من صافي المبيعات${pr != null ? ' مقابل ' + fmt(pr, 1) + '%' : ''} · المخزون ${sf.chg >= 0 ? 'زاد' : 'نقص'} ${money(Math.abs(sf.chg))}`, lnk({ tab: 'pur' })]); }
  if (canX('fc_exp')) { const er = A.P.net ? A.P.opex / A.P.net * 100 : null, per = B.P.net ? B.P.opex / B.P.net * 100 : null, ce = fcChg(A.EX.total, B.EX.total); qa.push(['هل المصروفات تحت السيطرة؟', `${ce.d > 0.004 ? 'ارتفعت' : ce.d < -0.004 ? 'انخفضت' : 'ثابتة'} ${fcPctT(ce.p, ce.tag)}${er != null ? ' · نسبتها من المبيعات ' + fmt(er, 1) + '%' + (per != null ? ' مقابل ' + fmt(per, 1) + '%' : '') : ''}`, lnk({ tab: 'exp' })]);
    const top = A.EA.slice().sort(by(a => -a.v)).slice(0, 3); qa.push(['ما أكثر الحسابات استنزافاً للأموال؟', top.length ? top.map(a => a.name + ' ' + money(a.v)).join(' · ') : 'لا توجد مصروفات مقيدة', lnk({ tab: 'exp' })]); }
  if (canX('fc_profit')) {
    const bk = fcBuckets(PR, 'm', 'year'), ser = bk.map(b => ({ b, r: fcRun({ ...A.F, from: b.from, to: b.to }) })).filter(x => x.r.P.net || x.r.P.np);
    const best = ser.slice().sort(by(x => -x.r.P.np))[0];
    qa.push(['ما أكثر الأشهر ربحية هذه السنة؟', best ? `${best.b.lbl}: صافي ربح ${money(best.r.P.np)} من مبيعات ${money(best.r.P.net)}` : 'لا توجد بيانات كافية', lnk({ tab: 'charts' })]);
    const cy = fcChg(A.P.np, Y.P.np); qa.push(['كيف تغيرت الأرباح عن العام الماضي؟', `صافي الربح ${money(A.P.np)} مقابل ${money(Y.P.np)} لنفس الفترة من العام الماضي (${fcPctT(cy.p, cy.tag)})`, lnk({ tab: 'years' })]);
    const br = fcBridge(A.P, B.P), tp = br.steps.slice().sort(by(s => -Math.abs(s.v))).slice(0, 3);
    qa.push(['ما أسباب ارتفاع أو انخفاض الأداء؟', tp.length ? tp.map(s => s.k + ' ' + (s.v > 0 ? '+' : '') + money(s.v)).join(' · ') + ' (أثر على صافي الربح)' : 'لا يوجد تغير', lnk({ tab: 'profit' })]);
  }
  if (canX('fc_cost')) { const gs = fcDimSales(A, B, l => l.dept || null, k => k).map(g => ({ ...g, dgp: r2(g.gp - g.pgp) })).filter(g => g.dgp > 0.004).sort(by(g => -g.dgp)).slice(0, 3); qa.push(['ما المجموعات التي تحسّن الربحية؟', gs.length ? gs.map(g => g.name + ' +' + money(g.dgp)).join(' · ') : 'لا توجد مجموعة زاد مجمل ربحها', lnk({ tab: 'sales', dim: 'dept' })]); }
  const act = ins.filter(i => i.sev === 'bad' || i.sev === 'warn').slice(0, 3);
  qa.push(['ما الإجراءات التي ينبغي مراجعتها؟', act.length ? act.map(i => i.text).join(' · ') : 'لا توجد تنبيهات تحتاج مراجعة', lnk({ tab: 'smart' })]);
  return `<div class="card fc-qa"><h3>الإجابات السريعة للإدارة</h3><div class="fc-qag">${qa.map(([qq, a, h]) => `<a class="fc-qi" href="${esc(h)}"><b>${esc(qq)}</b><span>${esc(a)}</span></a>`).join('')}</div></div>`;
}

/* ---------- المبيعات حسب الأبعاد ---------- */
function fcSalesDims(A, B, dim, lnk) {
  if (!FC_DIMS_S[dim] || (FC_DIMS_S[dim][1] && !canX(FC_DIMS_S[dim][1]))) dim = 'cust';
  const COST = canX('fc_cost');
  const kf = { seller: [l => l.seller || '—', k => k === '—' ? 'بدون بائع' : userName(k)], emp: [l => (l.emps[0] || {}).id || '—', k => k === '—' ? 'غير مربوط بموظف' : (emp(k) || {}).name || k], cust: [l => l.cust || '—', k => (cust(k) || {}).name || 'عميل نقدي'], item: [l => l.itemId, k => { const it = item(k) || {}; return (it.code || '') + ' ' + (it.name || ''); }], dept: [l => l.dept || '—', k => k], br: [l => l.br, k => branchName(k)], wh: [l => l.wh, k => branchName(k)], proj: [l => l.proj || '—', k => k === '—' ? 'بدون مشروع' : ((S.projects || []).find(p => p.id === k) || {}).name || k], pay: [l => l.itype === 'credit' ? 'credit' : (l.pays[0] || l.itype), k => k === 'credit' ? 'آجل' : PAY[k] || PF_ITYPES[k] || k], itype: [l => l.itype, k => PF_ITYPES[k] || k] }[dim];
  const rows = fcDimSales(A, B, kf[0], kf[1]);
  const top = (t, f, fmtv) => { const r = rows.filter(x => f(x) != null).sort(by(x => -f(x)))[0]; return r ? `<div class="kpi"><span>${esc(t)}</span><b>${esc(r.name)}</b><small>${esc(fmtv(r))}</small></div>` : ''; };
  const hl = `<div class="pf-kpis">${top('الأعلى مبيعاً', r => r.net, r => money(r.net))}${top('الأكثر نمواً', r => r.pnet > 0 ? r.p : r.net > 0 ? 1e9 : null, r => r.p == null ? 'جديد · ' + money(r.net) : fcPctT(r.p))}${top('الأكثر انخفاضاً', r => r.pnet > 0 ? -r.p : null, r => fcPctT(r.p) + ' (' + money(r.d) + ')')}${top('الأعلى في عدد بيانات البيع', r => r.n, r => r.n + ' بيان بيع')}${top('الأعلى في متوسط بيان البيع', r => r.n ? r.avg : null, r => money(r.avg))}${COST ? top('الأعلى في مجمل الربح', r => r.gp, r => money(r.gp) + ' · ' + pct(r.gpm)) : ''}</div>`;
  const chips = `<div class="chips">${Object.entries(FC_DIMS_S).filter(([, v]) => !v[1] || canX(v[1])).map(([k, v]) => `<a class="chip ${k === dim ? 'on' : ''}" href="${lnk({ dim: k })}">${v[0]}</a>`).join('')}</div>`;
  const cols = [{ k: 'name', t: FC_DIMS_S[dim][0] }, { k: 'net', t: 'صافي المبيعات', f: 'money' }, { k: 'pnet', t: 'السابقة', f: 'money' }, { k: 'd', t: 'الفرق', f: 'money' }, { k: 'p', t: 'نسبة التغير', f: 'html', v: r => r.p, h: r => `<span class="fc-${fcDir(r.d, 'up').c}">${fcPctT(r.p, r.tag)}</span>` }, { k: 'n', t: 'عدد بيانات البيع', f: 'num', sum: false }, { k: 'avg', t: 'متوسط بيان البيع', f: 'money', sum: false },
    ...(COST ? [{ k: 'gp', t: 'مجمل الربح', f: 'money' }, { k: 'gpm', t: 'الهامش', f: 'pct', tot: rs => { const n = sum(rs, 'net'); return n ? r2(sum(rs, 'gp') / n * 100) : 0; } }, { k: 'pgpm', t: 'هامش السابقة', f: 'pct', sum: false }] : [])];
  return `<div class="card"><h3>تحليل المبيعات حسب ${esc(FC_DIMS_S[dim][0])}</h3>${chips}${hl}${pfTbl('fcs-' + dim, cols, rows, { sk: 'net' })}</div>`;
}

/* ---------- المشتريات ---------- */
function fcPurTab(A, B, dim, lnk, PR) {
  if (!FC_DIMS_P[dim] || (FC_DIMS_P[dim][1] && !canX(FC_DIMS_P[dim][1]))) dim = 'supp';
  const kf = { supp: [l => l.supp || '—', k => (supp(k) || {}).name || '—'], item: [l => l.itemId, k => { const it = item(k) || {}; return (it.code || '') + ' ' + (it.name || ''); }], dept: [l => l.dept || '—', k => k], br: [l => l.br, k => branchName(k)], wh: [l => l.br, k => branchName(k)], by: [l => l.by || '—', k => k], pay: [l => l.cashR >= 0.999 ? 'cash' : l.cashR > 0 ? 'mix' : 'credit', k => ({ cash: 'نقدي', credit: 'آجل', mix: 'نقدي وآجل' })[k]] }[dim];
  const rows = fcDimPur(A, B, kf[0], kf[1]);
  const chips = `<div class="chips">${Object.entries(FC_DIMS_P).filter(([, v]) => !v[1] || canX(v[1])).map(([k, v]) => `<a class="chip ${k === dim ? 'on' : ''}" href="${lnk({ dim: k })}">${v[0]}</a>`).join('')}</div>`;
  const COST = canX('fc_cost');
  const cols = [{ k: 'name', t: FC_DIMS_P[dim][0] }, { k: 'net', t: 'صافي المشتريات', f: 'money' }, { k: 'pnet', t: 'السابقة', f: 'money' }, { k: 'd', t: 'الفرق', f: 'money' }, { k: 'p', t: 'نسبة التغير', f: 'html', v: r => r.p, h: r => fcPctT(r.p, r.tag) }, { k: 'n', t: 'عدد الفواتير', f: 'num', sum: false }, { k: 'qty', t: 'الكمية', f: 'num', sum: false }, { k: 'ret', t: 'المرتجعات', f: 'money' }, { k: 'disc', t: 'الخصومات المكتسبة', f: 'money' },
    ...(COST && (dim === 'item') ? [{ k: 'up', t: 'سعر الوحدة', f: 'money', sum: false }, { k: 'pup', t: 'سعر السابقة', f: 'money', sum: false }, { k: 'upc', t: 'تغير السعر', f: 'html', v: r => r.upc, h: r => r.upc == null ? '—' : `<span class="fc-${fcDir(r.upc, 'down').c}">${fcPctT(r.upc)}</span>` }] : [])];
  const sf = fcStockFlow(A.F.from, A.F.to, A.F.b), sp = fcStockFlow(B.F.from, B.F.to, B.F.b);
  const flowRows = [['مخزون أول المدة', 'open'], ['+ المشتريات الداخلة للمخزون', 'pur'], ['− مردودات المشتريات', 'pret'], ['− المستهلك في المبيعات (تكلفة)', 'sale'], ['+ مرتجعات المبيعات للمخزون', 'sret'], ['± تسويات وتحويلات وأخرى', 'other'], ['= مخزون آخر المدة', 'close'], ['صافي التغير في المخزون', 'chg']].map(([t, k]) => ({ t, a: sf[k], b: sp[k], b2: 1 }));
  const flow = COST ? `<div class="card"><h3>المشتريات مقابل المبيعات وحركة المخزون</h3><p class="small muted">ارتفاع المشتريات ليس خسارة بذاته: الجدول يفصل المشتريات التي زادت المخزون عن المخزون المستهلك في المبيعات (القيم بالتكلفة من حركات المخزون).</p>
    ${table([{ k: 't', t: 'البيان' }, { k: 'a', t: 'الفترة الحالية', f: 'money' }, { k: 'b', t: 'الفترة السابقة', f: 'money' }, { k: 'd', t: 'الفرق', f: 'money', v: r => r2(r.a - r.b) }], flowRows)}
    ${kpis([{ t: 'صافي المشتريات (فواتير)', v: money(A.PU.net) }, { t: 'تكلفة المبيعات', v: money(A.P.cogs) }, { t: 'المشتريات ÷ صافي المبيعات', v: A.SL.net ? pct(A.PU.net / A.SL.net * 100) : '—' }, { t: 'ما ذهب للمخزون', v: money(sf.chg), cls: sf.chg >= 0 ? '' : 'warn' }])}
    ${A.grni.n ? `<p class="small">ℹ يوجد ${A.grni.n} سند استلام في الفترة لم تصله فاتورة مورد بعد بقيمة ${money(A.grni.v)} — المشتريات تُحتسب عند فاتورة المورد. <a href="#/list/grn">سندات الاستلام</a></p>` : ''}</div>` : '';
  const spr = COST ? fcSuppPrices(A.PL) : [];
  const sprT = COST ? `<div class="card"><h3>مقارنة أسعار الصنف بين الموردين</h3>${spr.length ? pfTbl('fc-spr', [{ k: 'name', t: 'الصنف', v: r => r.code + ' ' + r.name }, { k: 'min', t: 'أقل سعر', f: 'html', v: r => r.min.up, h: r => esc(r.min.name) + ' — ' + money(r.min.up) }, { k: 'max', t: 'أعلى سعر', f: 'html', v: r => r.max.up, h: r => esc(r.max.name) + ' — ' + money(r.max.up) }, { k: 'spread', t: 'الفرق %', f: 'pct', sum: false }, { k: 'n', t: 'عدد الموردين', f: 'num', v: r => r.ss.length, sum: false }], spr, { sk: 'spread', total: false }) : '<p class="muted small">لا يوجد صنف اشتُري من أكثر من مورد في الفترة.</p>'}</div>` : '';
  const topSupp = fcDimPur(A, B, l => l.supp || '—', k => (supp(k) || {}).name || '—').slice(0, 8), topItems = fcDimPur(A, B, l => l.itemId, k => (item(k) || {}).name || k).sort(by(r => -r.qty)).slice(0, 8);
  return `<div class="dgrid g2">${biCard('ps', 'الموردون الأكثر تعاملاً', azBars(topSupp.map(r => ({ id: r.key, k: r.name, v: r.net, sub: r.n + ' فاتورة' }))))}${biCard('pi', 'الأصناف الأكثر شراءً (بالكمية)', azBars(topItems.map(r => ({ id: r.key, k: r.name, v: r.net, sub: 'الكمية ' + fmt(r.qty) }))))}</div>
    <div class="card"><h3>تحليل المشتريات حسب ${esc(FC_DIMS_P[dim][0])}</h3>${chips}${pfTbl('fcp-' + dim, cols, rows, { sk: 'net' })}</div>${flow}${sprT}`;
}

/* ---------- المصروفات ---------- */
function fcExpTab(A, B, sort, lnk, PR) {
  const m = new Map(B.EA.map(a => [a.acc, a.v])), keys = new Set([...A.EA.map(a => a.acc), ...B.EA.map(a => a.acc)]);
  const rows = [...keys].map(code => {
    const a = A.EA.find(x => x.acc === code), v = a ? a.v : 0, pv = m.get(code) || 0, c = fcChg(v, pv), cat = pfCatOf(code);
    return { acc: code, name: (acc(code) || {}).name || code, catT: (PF_CAT[cat] || {}).t || '', v, pv, d: c.d, p: c.p, tag: c.tag, sp: A.P.net ? r2(v / A.P.net * 100) : null, bud: pfBudget([code], A.F.from, A.F.to, A.F.b), impact: A.P.np ? r2(-c.d / Math.abs(B.P.np || A.P.np) * 100) : null };
  }).map(r => ({ ...r, bd: r.bud ? r2(r.v - r.bud) : null }));
  const sorts = { v: ['الأعلى قيمة', r => -r.v], up: ['الأكثر ارتفاعاً', r => -r.d], down: ['الأكثر انخفاضاً', r => r.d], impact: ['الأكثر تأثيراً على الربحية', r => -Math.abs(r.d)] };
  if (!sorts[sort]) sort = 'v';
  rows.sort(by(sorts[sort][1]));
  const chips = `<div class="chips">${Object.entries(sorts).map(([k, v]) => `<a class="chip ${k === sort ? 'on' : ''}" href="${lnk({ sort: k })}">${v[0]}</a>`).join('')}</div>`;
  const cols = [{ k: 'acc', t: 'الحساب', f: 'html', v: r => r.acc + ' ' + r.name, h: r => `<a href="${esc(lnk({ dr: 'acc:' + r.acc }))}">${esc(r.acc)} ${esc(r.name)}</a>` }, { k: 'catT', t: 'الفئة' }, { k: 'v', t: 'الحالية', f: 'money' }, { k: 'pv', t: 'السابقة', f: 'money' }, { k: 'd', t: 'الفرق', f: 'money' }, { k: 'p', t: 'نسبة التغير', f: 'html', v: r => r.p, h: r => `<span class="fc-${fcDir(r.d, 'down').c}">${fcPctT(r.p, r.tag)}</span>` }, { k: 'sp', t: '% من المبيعات', f: 'pct', tot: rs => A.P.net ? r2(sum(rs, 'v') / A.P.net * 100) : null }, { k: 'bud', t: 'الميزانية المعتمدة', f: 'money' }, { k: 'bd', t: 'الفعلي − المعتمد', f: 'html', v: r => r.bd, h: r => r.bd == null ? '<span class="muted">لا توجد ميزانية</span>' : `<span class="fc-${fcDir(r.bd, 'down').c}">${fmt(r.bd)}</span>` }];
  const byCat = {}; A.EA.forEach(a => byCat[a.catT] = r2((byCat[a.catT] || 0) + a.v));
  return `<div class="card"><h3>المصروفات لكل حساب — ${esc(sorts[sort][0])}</h3>${chips}${pfTbl('fc-exp', cols, rows, { sk: '', rowCls: r => r.bd > 0 ? 'flagrow' : '' })}<p class="small muted">القيم من دفتر الأستاذ (بدون ضريبة — ضريبة المدخلات المستردة في حسابها). اضغط الحساب لعرض قيوده ثم المستند الأصلي.</p></div>
    <div class="dgrid g2">${biCard('ed', 'توزيع المصروفات حسب الفئة', azDonut(Object.entries(byCat).map(([k, v]) => ({ id: k, k, v })).sort(by(r => -r.v)), { label: 'المصروفات', center: 'المصروفات' }))}${biCard('ea', 'أكبر الحسابات', azBars(A.EA.slice().sort(by(a => -a.v)).slice(0, 10).map(a => ({ id: a.acc, k: a.name, v: a.v }))))}</div>`;
}

/* ---------- الأرباح ---------- */
function fcProfitTab(A, B, lnk, PR) {
  const P = A.P, PP = B.P, br = fcBridge(P, PP), COST = canX('fc_cost');
  const wf = [{ k: 'صافي ربح ' + PR.prevLabel, v: PP.np, total: true }, ...br.steps.map(s => ({ k: s.k, v: s.v })), { k: 'صافي ربح ' + PR.label, v: P.np, total: true }];
  const ex = `<div class="card"><h3>تحليل أسباب التغير في صافي الربح</h3><p class="small muted">كل بند = أثره المباشر على صافي الربح (موجب يرفع الربح، سالب يخفضه). مجموع الآثار + ربح الفترة المقارنة = ربح الفترة الحالية${Math.abs(br.check) < 0.02 ? ' ✓' : ' (فرق ' + money(br.check) + ')'}.</p>
    ${table([{ k: 'k', t: 'العامل' }, { k: 'v', t: 'الأثر على صافي الربح', f: 'money' }, { k: 's', t: 'التأثير', f: 'html', v: r => r.v > 0 ? '<span class="badge ok">رفع الربح</span>' : '<span class="badge bad">خفّض الربح</span>' }], br.steps.slice().sort(by(s => -Math.abs(s.v))))}
    ${COST ? `<h4>تحليل مجمل الربح: أثر الحجم وأثر الهامش</h4>${metaGrid([['التغير في مجمل الربح', money(r2(P.gp - PP.gp))], ['أثر تغير المبيعات (الحجم)', money(br.vol) + ' = Δ صافي المبيعات × هامش السابقة'], ['أثر تغير هوامش الأصناف والتكلفة', money(br.mar) + ' = صافي الحالية × Δ الهامش'], ['الهامش', pct(P.gpm) + ' مقابل ' + pct(PP.gpm)]])}` : ''}</div>`;
  let grp = '';
  if (COST) {
    const gs = fcDimSales(A, B, l => l.dept || null, k => k).map(g => ({ ...g, dgp: r2(g.gp - g.pgp), dm: r2(g.gpm - g.pgpm) }));
    grp = `<div class="card"><h3>تغير هوامش ربح المجموعات</h3>${pfTbl('fc-gm', [{ k: 'name', t: 'المجموعة' }, { k: 'net', t: 'صافي المبيعات', f: 'money' }, { k: 'gp', t: 'مجمل الربح', f: 'money' }, { k: 'pgp', t: 'مجمل السابقة', f: 'money' }, { k: 'dgp', t: 'التغير', f: 'money' }, { k: 'gpm', t: 'الهامش', f: 'pct', sum: false }, { k: 'pgpm', t: 'هامش السابقة', f: 'pct', sum: false }, { k: 'dm', t: 'تغير الهامش (نقطة)', f: 'html', v: r => r.dm, h: r => `<span class="fc-${fcDir(r.dm, 'up').c}">${fcDiffT(r.dm, 'pct')}</span>` }], gs, { sk: 'dgp' })}</div>`;
  }
  return `${biCard('pwf', 'جسر صافي الربح من ' + PR.prevLabel + ' إلى ' + PR.label, azWaterfall(wf))}${ex}${grp}`;
}

/* ---------- الرسوم البيانية ---------- */
function fcChartsTab(A, B, F, PR, q, lnk) {
  const g = ['d', 'w', 'm', 'q', 'h', 'y'].includes(q.get('g')) ? q.get('g') : 'm', win = ['12', 'range', 'year'].includes(q.get('win')) ? q.get('win') : '12';
  const metric = FC_SER[q.get('mt')] && (!FC_SER[q.get('mt')][2] || canX(FC_SER[q.get('mt')][2])) ? q.get('mt') : 'net';
  const bk = fcBuckets(PR, g, win), cur = fcSeries(F, bk, false, g), prev = fcSeries(F, bk, true, g), lb = bk.map(b => b.lbl);
  const v = (arr, f) => arr.map(r => r2(f(r)));
  const ctl = `<div class="card fc-ctl"><label>المؤشر <select data-set="mt">${Object.entries(FC_SER).filter(([, s]) => !s[2] || canX(s[2])).map(([k, s]) => opt(k, s[0], metric)).join('')}</select></label>
    <label>الوحدة الزمنية <select data-set="g">${Object.entries(PF_GRAN).map(([k, t]) => opt(k, t, g)).join('')}</select></label>
    <label>النطاق <select data-set="win">${opt('12', 'آخر ' + (g === 'w' ? '12 أسبوع' : g === 'q' ? '8 أرباع' : g === 'h' ? '6 أنصاف' : g === 'y' ? '5 سنوات' : g === 'd' ? '31 يوم' : '12 شهر'), win)}${opt('year', 'السنة الحالية', win)}${opt('range', 'من بداية الفترة المحددة', win)}</select></label></div>`;
  const fs = FC_SER[metric], out = [];
  out.push(biCard('cm', fs[0] + ': الحالية مقابل نفس الفترة من العام السابق', metric === 'np' ? fcColsN(lb, [{ name: 'الحالية', c: FC_C.a, vals: v(cur, fs[1]) }, { name: 'العام السابق', c: FC_C.b, vals: v(prev, fs[1]) }]) : azLine(v(cur, fs[1]), v(prev, fs[1]), lb), { tbl: 1 }));
  out.push(biCard('c1', 'مقارنة المبيعات والمشتريات والمصروفات', fcColsN(lb, [...(canX('fc_sales') ? [{ name: 'صافي المبيعات', c: FC_C.a, vals: v(cur, r => r.SL.net) }] : []), ...(canX('fc_pur') ? [{ name: 'صافي المشتريات', c: FC_C.b, vals: v(cur, r => r.PU.net) }] : []), ...(canX('fc_exp') ? [{ name: 'المصروفات', c: FC_C.c, vals: v(cur, r => r.EX.total) }] : [])], { label: 'مقارنة' })));
  const grid = [];
  if (canX('fc_sales')) grid.push(biCard('c2', 'تطور المبيعات', azLine(v(cur, r => r.SL.net), v(prev, r => r.SL.net), lb)));
  if (canX('fc_pur')) grid.push(biCard('c3', 'تطور المشتريات', azLine(v(cur, r => r.PU.net), v(prev, r => r.PU.net), lb)));
  if (canX('fc_exp')) grid.push(biCard('c4', 'تطور المصروفات', azLine(v(cur, r => r.EX.total), v(prev, r => r.EX.total), lb)));
  if (canX('fc_profit')) grid.push(biCard('c5', 'تطور صافي الأرباح', fcColsN(lb, [{ name: 'صافي الربح', c: FC_C.c, vals: v(cur, r => r.P.np) }, { name: 'العام السابق', c: FC_C.b, vals: v(prev, r => r.P.np) }])));
  if (canX('fc_profit')) { const ys = fcYearRuns(F, PR, 4); grid.push(biCard('c6', 'مقارنة الأرباح بين السنوات', fcColsN(ys.map(y => y.lbl), [{ name: 'صافي المبيعات', c: FC_C.a, vals: ys.map(y => y.r.P.net) }, { name: 'صافي الربح', c: FC_C.c, vals: ys.map(y => y.r.P.np) }]))); }
  if (canX('fc_emp') && canX('fc_sales')) { const s = fcDimSales(A, B, l => l.seller || null, k => userName(k)).slice(0, 8); grid.push(biCard('c7', 'أداء البائعين: الحالية مقابل السابقة', fcColsN(s.map(r => r.name), [{ name: 'الحالية', c: FC_C.a, vals: s.map(r => r.net) }, { name: 'السابقة', c: FC_C.b, vals: s.map(r => r.pnet) }]))); }
  if (canX('fc_pur')) { const s = fcDimPur(A, B, l => l.supp || null, k => (supp(k) || {}).name || '—').slice(0, 8); grid.push(biCard('c8', 'مقارنة الموردين', fcColsN(s.map(r => r.name), [{ name: 'الحالية', c: FC_C.a, vals: s.map(r => r.net) }, { name: 'السابقة', c: FC_C.b, vals: s.map(r => r.pnet) }]))); }
  if (canX('fc_sales')) { const s = fcDimSales(A, B, l => l.dept || null, k => k).slice(0, 8); grid.push(biCard('c9', 'مقارنة مجموعات الأصناف', fcColsN(s.map(r => r.name), [{ name: 'الحالية', c: FC_C.a, vals: s.map(r => r.net) }, { name: 'السابقة', c: FC_C.b, vals: s.map(r => r.pnet) }]))); }
  if (canX('fc_exp')) grid.push(biCard('c10', 'توزيع المصروفات حسب الحسابات', azDonut(A.EA.slice().sort(by(a => -a.v)).slice(0, 8).map(a => ({ id: a.acc, k: a.name, v: a.v })), { label: 'المصروفات', center: 'المصروفات' })));
  const tblRows = bk.map((b, i) => ({ k: b.lbl, net: cur[i].SL.net, pnet: cur[i].PU.net, exp: cur[i].EX.total, np: canX('fc_profit') ? cur[i].P.np : null, ly: prev[i].SL.net }));
  return ctl + out.join('') + `<div class="dgrid g2">${grid.join('')}</div>` + `<div class="card"><h3>جدول البيانات</h3>${table([{ k: 'k', t: 'الفترة' }, { k: 'net', t: 'صافي المبيعات', f: 'money' }, { k: 'ly', t: 'مبيعات العام السابق', f: 'money' }, { k: 'pnet', t: 'صافي المشتريات', f: 'money' }, { k: 'exp', t: 'المصروفات', f: 'money' }, { k: 'np', t: 'صافي الربح', f: 'money' }], tblRows, { total: { net: r2(sum(tblRows, 'net')), ly: r2(sum(tblRows, 'ly')), pnet: r2(sum(tblRows, 'pnet')), exp: r2(sum(tblRows, 'exp')), np: canX('fc_profit') ? r2(sum(tblRows, 'np')) : '' } })}</div>`;
}

/* ---------- التحليل الذكي ---------- */
function fcSmartTab(ins) {
  const ic = { bad: '🔴', warn: '🟠', good: '🟢', info: '🔵' }, lbl = { bad: 'سلبي', warn: 'يحتاج مراجعة', good: 'إيجابي', info: 'معلومة' };
  return `<div class="card"><h3>التحليل المالي الذكي والتوصيات الإدارية</h3><p class="small muted">كل ملاحظة مستخرجة آلياً من الأرقام الفعلية للفترتين، والسبب لا يُذكر إلا إذا كانت البيانات تثبته.</p>
    ${ins.length ? `<div class="fc-ins">${ins.map(i => `<div class="fc-in ${i.sev}"><div class="fc-inh"><span>${ic[i.sev]} <b>${esc(i.metric)}</b></span><span class="badge ${i.sev === 'good' ? 'ok' : i.sev === 'info' ? '' : i.sev}">${lbl[i.sev]}</span></div><p>${esc(i.text)}</p>
      <dl><dt>قيمة التغير</dt><dd>${esc(typeof i.ch === 'number' ? fmt(i.ch) : String(i.ch))}</dd><dt>الفترة المقارنة</dt><dd>${esc(i.per)}</dd>${i.cause ? `<dt>السبب المثبت بالبيانات</dt><dd>${esc(i.cause)}</dd>` : ''}</dl><a class="btn sm" href="${esc(i.href)}">عرض البيانات التفصيلية ←</a></div>`).join('')}</div>` : '<p class="ok-t">لا توجد تغيرات لافتة بين الفترتين ✓</p>'}</div>`;
}

/* ---------- مقارنة السنوات ---------- */
function fcYearRuns(F, PR, n) {
  const cal = PR.cal, out = []; let s = fcUnitStart('y', PR.to, cal);
  for (let i = 0; i < n; i++) { const e = fcUnitEnd('y', s, cal), to = e < today() ? e : today(); out.unshift({ lbl: fcLabel('y', s, e, cal).replace('سنة ', ''), from: s, to, partial: e > today(), r: fcRun({ ...F, from: s, to }) }); s = fcShift('y', s, -1, cal); }
  return out;
}
function fcYearsTab(F, PR, n, lnk) {
  n = Math.min(6, Math.max(2, n || 3));
  const ys = fcYearRuns(F, PR, n), COST = canX('fc_cost');
  const M = [['إجمالي المبيعات', r => r.SL.gross], ['صافي المبيعات', r => r.SL.net], ['عدد بيانات البيع', r => r.SL.n, 'num'], ...(canX('fc_pur') ? [['صافي المشتريات', r => r.PU.net]] : []), ...(COST ? [['تكلفة البضاعة المباعة', r => r.P.cos], ['مجمل الربح', r => r.P.gp], ['هامش مجمل الربح', r => r.P.gpm, 'pct']] : []), ...(canX('fc_exp') ? [['إجمالي المصروفات', r => r.EX.total]] : []), ['المصروفات التشغيلية', r => r.P.opex], ['الربح التشغيلي', r => r.P.op], ['صافي الربح', r => r.P.np], ['هامش صافي الربح', r => r.P.npm, 'pct']];
  const head = `<tr><th>البيان</th>${ys.map(y => `<th class="n">${esc(y.lbl)}${y.partial ? ' <small class="muted">(حتى اليوم)</small>' : ''}</th>`).join('')}<th class="n">تغير آخر سنتين</th></tr>`;
  const body = M.map(([t, f, ff]) => { const vs = ys.map(y => r2(f(y.r))), c = fcChg(vs[vs.length - 1], vs[vs.length - 2]); return `<tr><td>${esc(t)}</td>${vs.map(v => `<td class="n">${fcVal(v, ff)}</td>`).join('')}<td class="n">${ff === 'pct' ? fcDiffT(c.d, 'pct') : fcPctT(c.p, c.tag)}</td></tr>`; }).join('');
  return `<div class="card fc-ctl"><label>عدد السنوات <select data-set="ny">${[2, 3, 4, 5, 6].map(k => opt(String(k), k + ' سنوات', String(n))).join('')}</select></label>${ys.some(y => y.partial) ? '<span class="small muted">السنة الحالية غير مكتملة — تُعرض حتى اليوم.</span>' : ''}</div>
    <div class="card"><h3>مقارنة عدة سنوات</h3><div class="tbl-wrap"><table class="tbl fc-cmp" data-xls="1"><thead>${head}</thead><tbody>${body}</tbody></table></div></div>
    ${biCard('yc', 'صافي المبيعات وصافي الربح حسب السنة', fcColsN(ys.map(y => y.lbl), [{ name: 'صافي المبيعات', c: FC_C.a, vals: ys.map(y => y.r.P.net) }, { name: 'صافي الربح', c: FC_C.c, vals: ys.map(y => y.r.P.np) }]))}`;
}

/* ---------- المطابقة ---------- */
function fcRecon(A, F) {
  const R = A.R, base = pfRecon(R.F, R), checks = base.checks.slice(), issues = base.issues.slice(), mat = pfNum('mat', 1);
  const add = (t, a, b, note, href) => { const diff = r2(a - b); checks.push({ t, a: r2(a), b: r2(b), diff, st: Math.abs(diff) <= mat ? 'ok' : 'bad', note, href }); };
  // المشتريات: الفواتير والمرتجعات ↔ قيودها على حساب الموردين وضريبة المدخلات
  const docs = S.docs.filter(d => (d.type === 'bill' || d.type === 'pret') && live(d) && d.date >= F.from && d.date <= F.to && (!F.b || d.branch === F.b));
  const ids = new Set(docs.map(d => d.id)), sg = d => d.type === 'bill' ? 1 : -1;
  let ap = 0, vin = 0; for (const j of S.journals) if (ids.has(j.refId)) for (const l of j.lines) { if (l.acc === L('ap')) ap += l.cr - l.dr; if (l.acc === L('vatIn')) vin += l.dr - l.cr; }
  add('المشتريات (فواتير − مرتجعات) ↔ حساب الموردين', sum(docs, d => sg(d) * docTotals(d).total), ap, 'الفرق يعني مستند شراء بدون قيد أو قيد معدّل يدوياً', '#/reports?r=acc-ledger&account=' + L('ap'));
  add('ضريبة مدخلات المشتريات ↔ حساب ضريبة المدخلات', sum(docs, d => sg(d) * docTotals(d).vat), vin, 'الضريبة مستبعدة من قيمة المشتريات في التقرير', '#/reports?r=acc-ledger&account=' + L('vatIn'));
  // المبيعات النقدية + الآجلة = صافي مبيعات المستندات
  add('المبيعات النقدية + الآجلة ↔ صافي مبيعات المستندات', r2(A.SL.cash + A.SL.credit), A.SL.docNet, '', '');
  // المصروفات بالحسابات ↔ ميزان المراجعة
  const tb = r2(sum(Object.entries(R.G).filter(([k]) => pfKind(k) === 'exp' && (!F.acc || k.startsWith(F.acc))), ([, v]) => v));
  add('المصروفات لكل حساب ↔ ميزان المراجعة', A.EX.total, tb, 'كل حساب يُحتسب مرة واحدة', '#/reports?r=acc-tb');
  const noJe = docs.filter(d => !(d.jeIds || []).length && docTotals(d).total > 0);
  if (noJe.length) issues.push({ st: 'bad', t: `${noJe.length} مستند شراء مرحّل بدون قيد`, list: noJe.slice(0, 20).map(d => d.no), href: '#/list/bill' });
  if (A.grni.n) issues.push({ st: 'warn', t: `${A.grni.n} سند استلام بقيمة ${money(A.grni.v)} لم تصله فاتورة مورد (لا يدخل في المشتريات حتى يُفوتر)`, list: [], href: '#/list/grn' });
  // الربح المحاسبي مقابل التدفق النقدي
  let cashIn = 0, cashOut = 0; for (const j of S.journals) { if (j.date < F.from || j.date > F.to) continue; for (const l of j.lines) { if (!isCashAcc(l.acc) || (F.b && (l.branch || j.branch) !== F.b)) continue; cashIn += l.dr; cashOut += l.cr; } }
  const final = base.final && checks.every(c => c.st === 'ok') && !issues.some(i => i.st === 'bad');
  return { checks, issues, final, cash: { in: r2(cashIn), out: r2(cashOut), net: r2(cashIn - cashOut) }, np: A.P.np };
}
function fcReconTab(RC) {
  return `<div class="card"><h3>المطابقة مع دفتر الأستاذ وميزان المراجعة</h3>${table([{ k: 'st', t: 'الحالة', f: 'html', v: r => r.st === 'ok' ? '<span class="badge ok">مطابق</span>' : '<span class="badge bad">فرق</span>' }, { k: 't', t: 'البند' }, { k: 'a', t: 'التقرير / المستندات', f: 'money' }, { k: 'b', t: 'الأستاذ', f: 'money' }, { k: 'diff', t: 'الفرق', f: 'money' }, { k: 'note', t: 'ملاحظة', f: 'html', v: r => `${esc(r.note || '')}${r.href ? ` · <a href="${esc(r.href)}">فتح</a>` : ''}` }], RC.checks)}
    <p class="small muted">بيانات البيع الملغاة والمسودات مستبعدة · الضريبة مستبعدة من الإيرادات والمشتريات · المرتجعات تُحتسب في تاريخ المرتجع · المشتريات منفصلة عن تكلفة البضاعة المباعة · حد الأهمية النسبية ${money(pfNum('mat', 1))}.</p></div>
    <div class="card"><h3>الربح المحاسبي مقابل التدفق النقدي</h3>${metaGrid([['صافي الربح المحاسبي', money(RC.np)], ['المقبوضات النقدية والبنكية', money(RC.cash.in)], ['المدفوعات النقدية والبنكية', money(RC.cash.out)], ['صافي التدفق النقدي', money(RC.cash.net)], ['الفرق (آجل، مخزون، أصول، تمويل)', money(r2(RC.np - RC.cash.net))]])}<p class="small muted">الربح يُحتسب بالاستحقاق (عند بيان البيع)، والتدفق النقدي بحركة الصناديق والبنوك — الفرق طبيعي ويعكس الآجل والمخزون.</p></div>
    <div class="card"><h3>بيانات ناقصة أو غير مكتملة (${RC.issues.length})</h3>${RC.issues.length ? RC.issues.map(i => `<details class="pf-iss ${i.st}"><summary><span class="badge ${i.st}">${i.st === 'bad' ? 'جوهري' : 'تنبيه'}</span> ${esc(i.t)}${i.href ? ` · <a href="${esc(i.href)}">معالجة</a>` : ''}</summary>${(i.list || []).length ? `<ul class="small">${i.list.map(x => `<li>${esc(x)}</li>`).join('')}</ul>` : ''}</details>`).join('') : '<p class="ok-t">لا توجد بيانات ناقصة ✓</p>'}</div>`;
}
function fcSavedTab() {
  const sv = (S.settings.fcSaved || []).slice().reverse(), sn = (S.settings.fcSnaps || []).slice().reverse();
  return `<div class="card"><h3>المقارنات المحفوظة (${sv.length})</h3>${sv.length ? table([{ k: 'name', t: 'الاسم', f: 'html', v: r => `<a href="#/fincmp?${esc(r.q)}">${esc(r.name)}</a>` }, { k: 'at', t: 'تاريخ الحفظ' }, { k: 'by', t: 'بواسطة' }, { k: 'x', t: '', f: 'html', v: r => `<button class="btn sm fc-sdel" data-id="${esc(r.id)}">حذف</button>` }], sv) : '<p class="muted small">احفظ أي مقارنة بزر «⭐ حفظ المقارنة» للرجوع لها بنفس الفترات والفلاتر.</p>'}</div>
    <div class="card"><h3>التقارير المعتمدة (${sn.length})</h3>${sn.length ? table([{ k: 'per', t: 'الفترة' }, { k: 'cmp', t: 'مقابل' }, { k: 'filt', t: 'الفلاتر' }, { k: 'at', t: 'تاريخ الاعتماد' }, { k: 'by', t: 'المعتمِد' }, { k: 'net', t: 'صافي المبيعات', f: 'money', v: r => (r.k.net || [])[0] }, { k: 'np', t: 'صافي الربح', f: 'money', v: r => canX('fc_profit') ? (r.k.np || [])[0] : null }, { k: 'o', t: '', f: 'html', v: r => `<a href="#/fincmp?p=c&from=${esc(r.from)}&to=${esc(r.to)}">فتح الفترة</a>` }], sn) : '<p class="muted small">لا توجد تقارير معتمدة بعد.</p>'}</div>`;
}

/* ---------- التفاصيل المتدرجة ---------- */
function fcDrill(dr, A, B, F, PR, lnk) {
  const COST = canX('fc_cost'), crumbs = [`<a href="${lnk({ dr: '' })}">الإجمالي</a>`];
  let title = '', html = '';
  const invAgg = (lines, f) => pfAgg(lines.filter(f || (() => true)), l => l.d.id, l => ({ d: l.d, no: l.d.no, date: l.d.date, type: l.k, c: (cust(l.cust) || {}).name || l.d.partnerName || 'عميل نقدي', sel: userName(l.seller) }));
  const invCols = [{ k: 'no', t: 'المستند', f: 'html', v: r => r.no, h: r => `<a href="#/doc/${r.d.type}/${esc(r.d.id)}">${esc(r.no)}</a>` }, { k: 'date', t: 'التاريخ' }, { k: 'c', t: 'العميل' }, ...(canX('fc_emp') ? [{ k: 'sel', t: 'البائع' }] : []), { k: 'gross', t: 'الإجمالي', f: 'money' }, { k: 'disc', t: 'الخصم', f: 'money' }, { k: 'ret', t: 'المرتجع', f: 'money' }, { k: 'net', t: 'الصافي', f: 'money' }, ...(COST ? [{ k: 'cost', t: 'التكلفة', f: 'money' }, { k: 'gp', t: 'مجمل الربح', f: 'money' }] : [])];
  const purAgg = (lines) => { const m = new Map(); for (const l of lines) { const o = m.get(l.d.id) || { d: l.d, no: l.d.no, date: l.d.date, s: (supp(l.supp) || {}).name || '—', by: l.by, gross: 0, disc: 0, ret: 0, net: 0, cash: 0 }; o.gross += l.gross; o.disc += l.disc; o.ret += l.ret; o.net += l.net; o.cash += l.net * l.cashR; m.set(l.d.id, o); } return [...m.values()].map(o => ({ ...o, gross: r2(o.gross), disc: r2(o.disc), ret: r2(o.ret), net: r2(o.net), cash: r2(o.cash), vat: r2(docTotals(o.d).vat * (o.d.type === 'pret' ? -1 : 1)) })); };
  const purCols = [{ k: 'no', t: 'المستند', f: 'html', v: r => r.no, h: r => `<a href="#/doc/${r.d.type}/${esc(r.d.id)}">${esc(r.no)}</a>` }, { k: 'date', t: 'التاريخ' }, { k: 's', t: 'المورد' }, ...(canX('fc_emp') ? [{ k: 'by', t: 'الموظف' }] : []), { k: 'gross', t: 'الإجمالي', f: 'money' }, { k: 'disc', t: 'الخصم المكتسب', f: 'money' }, { k: 'ret', t: 'المرتجع', f: 'money' }, { k: 'net', t: 'الصافي (بدون ضريبة)', f: 'money' }, { k: 'vat', t: 'الضريبة', f: 'money' }, { k: 'cash', t: 'منه نقدي', f: 'money' }];
  if (dr === 'sales' || dr === 'disc' || dr === 'ret') {
    if (!canX('fc_sales')) return '<div class="card">لا تملك صلاحية مشاهدة المبيعات.</div>';
    title = { sales: 'بيانات بيع البيع والمرتجعات', disc: 'بيانات البيع التي عليها خصومات', ret: 'بيانات بيع مرتجعات المبيعات' }[dr];
    const rows = invAgg(A.R.lines, dr === 'ret' ? l => l.k === 'ret' : dr === 'disc' ? l => l.disc > 0 : null).sort(by(r => r.date));
    html = pfTbl('fcd-' + dr, invCols, rows, { sk: 'date', dir: 1 }) + (A.SL.glDiff ? `<p class="small muted">صافي المبيعات في الأستاذ يختلف عن مجموع المستندات بمقدار ${money(A.SL.glDiff)} — راجع <a href="${lnk({ tab: 'recon', dr: '' })}">المطابقة</a>.</p>` : '');
  } else if (dr === 'cust') {
    title = 'العملاء'; html = fcSalesDims(A, B, 'cust', lnk);
  } else if (dr === 'pur' || dr === 'pret') {
    if (!canX('fc_pur')) return '<div class="card">لا تملك صلاحية مشاهدة المشتريات.</div>';
    title = dr === 'pur' ? 'فواتير الشراء ومرتجعاتها' : 'مرتجعات المشتريات';
    html = pfTbl('fcd-' + dr, purCols, purAgg(A.PL.filter(l => dr === 'pur' || l.k === 'pret')).sort(by(r => r.date)), { sk: 'date', dir: 1 });
  } else if (dr === 'supp') {
    title = 'الموردون'; html = fcPurTab(A, B, 'supp', lnk, PR);
  } else if (dr === 'exp' || dr.startsWith('exp:')) {
    if (!canX('fc_exp')) return '<div class="card">لا تملك صلاحية مشاهدة المصروفات.</div>';
    const c = dr.slice(4), main = ['salaries', 'rent', 'utilities', 'marketing', 'transport', 'maint', 'comm', 'admin', 'finance'];
    const f = a => !c || (c === 'rest' ? !main.includes(a.cat) : a.cat === c);
    title = c ? 'حسابات ' + (c === 'rest' ? 'المصروفات الأخرى' : PF_CAT[c].t) : 'حسابات المصروفات';
    const pm = new Map(B.EA.map(a => [a.acc, a.v])), rows = A.EA.filter(f).map(a => ({ ...a, pv: pm.get(a.acc) || 0 })).concat(B.EA.filter(f).filter(b => !A.EA.some(a => a.acc === b.acc)).map(b => ({ ...b, v: 0, pv: b.v })));
    html = pfTbl('fcd-exp', [{ k: 'acc', t: 'الحساب', f: 'html', v: r => r.acc + ' ' + r.name, h: r => `<a href="${esc(lnk({ dr: 'acc:' + r.acc }))}">${esc(r.acc)} ${esc(r.name)}</a>` }, { k: 'catT', t: 'الفئة' }, { k: 'v', t: 'الحالية', f: 'money' }, { k: 'pv', t: 'السابقة', f: 'money' }, { k: 'd', t: 'الفرق', f: 'money', v: r => r2(r.v - r.pv) }], rows, { sk: 'v' });
  } else if (dr.startsWith('acc:')) {
    if (!canX('fc_exp')) return '<div class="card">لا تملك صلاحية مشاهدة المصروفات.</div>';
    const code = dr.slice(4); crumbs.push(`<a href="${lnk({ dr: 'exp:' + pfCatOf(code) })}">${esc((PF_CAT[pfCatOf(code)] || {}).t || 'المصروفات')}</a>`);
    title = code + ' ' + ((acc(code) || {}).name || '');
    const rows = []; for (const j of S.journals) { if (j.date < F.from || j.date > F.to) continue; for (const l of j.lines) { if (l.acc !== code || (F.b && (l.branch || j.branch) !== F.b)) continue; const d = j.refId ? doc(j.refId) : null; rows.push({ date: j.date, no: j.no, ref: j.ref, d, memo: j.memo + (l.memo ? ' — ' + l.memo : ''), dr: l.dr, cr: l.cr, v: r2(l.dr - l.cr) }); } }
    html = pfTbl('fcd-acc', [{ k: 'date', t: 'التاريخ' }, { k: 'no', t: 'القيد' }, { k: 'ref', t: 'المستند الأصلي', f: 'html', v: r => r.ref, h: r => r.d ? `<a href="#/doc/${r.d.type}/${esc(r.d.id)}">${esc(r.ref || r.d.no)}</a>` : esc(r.ref || '—') }, { k: 'memo', t: 'البيان' }, { k: 'dr', t: 'مدين', f: 'money' }, { k: 'cr', t: 'دائن', f: 'money' }, { k: 'v', t: 'الصافي', f: 'money' }], rows.sort(by(r => r.date)), { sk: 'date', dir: 1 }) + `<p class="small"><a href="#/reports?r=acc-ledger&account=${encodeURIComponent(code)}&from=${F.from}&to=${F.to}">فتح دفتر الأستاذ الكامل للحساب ←</a></p>`;
  } else if (dr === 'np') {
    if (!canX('fc_profit')) return '<div class="card">لا تملك صلاحية مشاهدة الأرباح.</div>';
    title = 'مكونات صافي الربح';
    const P = A.P, PP = B.P, L2 = [['إجمالي المبيعات', P.gross, PP.gross, 'sales'], ['− الخصومات', -P.disc, -PP.disc, 'disc'], ['− مردودات المبيعات', -P.ret, -PP.ret, 'ret'], ['= صافي المبيعات', P.net, PP.net, 'sales'], ...(COST ? [['− تكلفة البضاعة المباعة', -P.cogs, -PP.cogs, ''], ['− التكاليف المباشرة', -P.direct, -PP.direct, 'exp:install'], ['= مجمل الربح', P.gp, PP.gp, '']] : []), ['− المصروفات التشغيلية', -P.opex, -PP.opex, 'exp'], ['= الربح التشغيلي', P.op, PP.op, ''], ['+ الإيرادات الأخرى', P.otherRev, PP.otherRev, ''], ['− المصروفات الأخرى', -P.otherExp, -PP.otherExp, 'exp:finance'], ['= الربح قبل الزكاة والضريبة', P.pbt, PP.pbt, ''], ['− الزكاة' + (P.zakatEst ? ' (تقديرية)' : ''), -P.zakat, -PP.zakat, ''], ['= صافي الربح', P.np, PP.np, '']];
    html = `<div class="tbl-wrap"><table class="tbl fc-cmp"><thead><tr><th>البند</th><th class="n">${esc(PR.label)}</th><th class="n">${esc(PR.prevLabel)}</th><th class="n">الفرق</th><th class="n">% من الصافي</th></tr></thead><tbody>${L2.map(([t, a, b, d]) => `<tr class="${t.startsWith('=') ? 'b' : ''}"><td>${d ? `<a href="${esc(lnk({ dr: d }))}">${esc(t)}</a>` : esc(t)}</td><td class="n">${fmt(a)}</td><td class="n muted">${fmt(b)}</td><td class="n">${fcDiffT(r2(a - b))}</td><td class="n">${P.net ? pct(a / P.net * 100) : '—'}</td></tr>`).join('')}</tbody></table></div>
      <p class="small muted">المصدر: ${A.R.src === 'gl' ? 'دفتر الأستاذ العام' : 'المستندات للنطاق المفلتر مع نصيبه من المصروفات'} · <a href="#/profit?p=c&from=${F.from}&to=${F.to}">تقرير الربح الفعلي الشامل للفترة ←</a></p>`;
  } else return '<div class="card">تفاصيل غير معروفة.</div>';
  crumbs.push(`<b>${esc(title)}</b>`);
  return `<div class="card fc-drill"><div class="fc-crumb">${crumbs.join(' › ')} <a class="btn sm" href="${lnk({ dr: '' })}">✕ إغلاق</a></div><p class="small muted">${esc(PR.label)}: ${esc(fcDateLbl(PR.from))} ← ${esc(fcDateLbl(PR.to))}</p>${html}</div>`;
}

/* ---------- الطباعة والتصدير ---------- */
function fcPaper(A, B, Y, PR, F, mode, cols, RC, title) {
  let b = metaGrid([['المنشأة', S.settings.company || 'شركة التضامن الأول للمفروشات والأثاث'], ['الفترة', PR.label + ' (' + PR.from + ' ← ' + PR.to + ')'], ['المقارنة مع', PR.prevLabel + ' (' + PR.prev.from + ' ← ' + PR.prev.to + ')'], ['الفرع', F.b ? branchName(F.b) : 'كل الفروع'], ['الفلاتر', fcFiltText(F)], ['تاريخ الإصدار', today() + ' ' + nowTime()], ['حالة الأرقام', (RC.final ? 'مطابقة للأستاذ' : 'غير نهائية — توجد فروقات') + (PR.partial ? ' · فترة غير مكتملة' : '')]]);
  const on = k => cols.includes(k), C2 = [{ k: 't', t: 'البيان' }, ...(on('cur') ? [{ k: 'c', t: 'الحالية', v: r => fcVal(r.cur, r.f) }] : []), ...(on('prev') ? [{ k: 'p0', t: 'السابقة', v: r => fcVal(r.prev, r.f) }] : []), ...(on('diff') ? [{ k: 'd', t: 'الفرق', v: r => fcDiffT(r.d, r.f) }] : []), ...(on('pct') ? [{ k: 'pp', t: 'نسبة التغير', v: r => r.f === 'pct' ? '—' : fcPctT(r.p, r.tag) }] : []), ...(on('dir') ? [{ k: 'a', t: 'الاتجاه', v: r => fcDir(r.d, r.good).a }] : []), ...(on('yoy') ? [{ k: 'y', t: 'العام الماضي', v: r => fcVal(r.yoy, r.f) }] : []), ...(on('yoyp') ? [{ k: 'yp', t: 'التغير السنوي', v: r => r.f === 'pct' ? fcDiffT(r.yd, 'pct') : fcPctT(r.yp, r.ytag) }] : [])];
  for (const s of Object.keys(FC_SEC)) if (canX(FC_SEC[s][1])) b += `<h3>مقارنة ${FC_SEC[s][0]}</h3>` + table(C2, fcCompare(s, A, B, Y));
  const ins = fcInsights(A, B, PR, () => '');
  if (ins.length) b += '<h3>التحليل المالي الذكي</h3><ul class="small">' + ins.map(i => `<li><b>${esc(i.metric)}:</b> ${esc(i.text)}${i.cause ? ' — ' + esc(i.cause) : ''}</li>`).join('') + '</ul>';
  if (mode === 'd') {
    if (canX('fc_sales')) { const r = fcDimSales(A, B, l => l.dept || '—', k => k); b += '<h3>المبيعات حسب المجموعة</h3>' + table([{ k: 'name', t: 'المجموعة' }, { k: 'net', t: 'الحالية', f: 'money' }, { k: 'pnet', t: 'السابقة', f: 'money' }, { k: 'd', t: 'الفرق', f: 'money' }, { k: 'p', t: 'التغير', v: x => fcPctT(x.p, x.tag) }, { k: 'n', t: 'بيانات البيع', f: 'num' }, ...(canX('fc_cost') ? [{ k: 'gpm', t: 'الهامش', f: 'pct' }] : [])], r); }
    if (canX('fc_sales') && canX('fc_emp')) { const r = fcDimSales(A, B, l => l.seller || '—', k => k === '—' ? 'بدون بائع' : userName(k)); b += '<h3>المبيعات حسب البائع</h3>' + table([{ k: 'name', t: 'البائع' }, { k: 'net', t: 'الحالية', f: 'money' }, { k: 'pnet', t: 'السابقة', f: 'money' }, { k: 'd', t: 'الفرق', f: 'money' }, { k: 'p', t: 'التغير', v: x => fcPctT(x.p, x.tag) }, { k: 'n', t: 'بيانات البيع', f: 'num' }, { k: 'avg', t: 'متوسط بيان البيع', f: 'money' }], r); }
    if (canX('fc_pur')) { const r = fcDimPur(A, B, l => l.supp || '—', k => (supp(k) || {}).name || '—'); b += '<h3>المشتريات حسب المورد</h3>' + table([{ k: 'name', t: 'المورد' }, { k: 'net', t: 'الحالية', f: 'money' }, { k: 'pnet', t: 'السابقة', f: 'money' }, { k: 'd', t: 'الفرق', f: 'money' }, { k: 'n', t: 'الفواتير', f: 'num' }, { k: 'ret', t: 'المرتجعات', f: 'money' }, { k: 'disc', t: 'الخصومات', f: 'money' }], r); }
    if (canX('fc_exp')) { const pm = new Map(B.EA.map(a => [a.acc, a.v])), r = A.EA.map(a => ({ ...a, pv: pm.get(a.acc) || 0 })).sort(by(a => -a.v)); b += '<h3>المصروفات لكل حساب</h3>' + table([{ k: 'acc', t: 'الحساب', v: a => a.acc + ' ' + a.name }, { k: 'v', t: 'الحالية', f: 'money' }, { k: 'pv', t: 'السابقة', f: 'money' }, { k: 'd', t: 'الفرق', f: 'money', v: a => r2(a.v - a.pv) }, { k: 's', t: '% من المبيعات', f: 'pct', v: a => A.P.net ? a.v / A.P.net * 100 : null }], r, { total: { v: r2(sum(r, 'v')), pv: r2(sum(r, 'pv')) } }); }
    if (canX('fc_profit')) { const br = fcBridge(A.P, B.P); b += '<h3>أسباب التغير في صافي الربح</h3>' + table([{ k: 'k', t: 'العامل' }, { k: 'v', t: 'الأثر', f: 'money' }], br.steps); }
    b += '<h3>المطابقة</h3>' + table([{ k: 't', t: 'البند' }, { k: 'a', t: 'التقرير', f: 'money' }, { k: 'b', t: 'الأستاذ', f: 'money' }, { k: 'diff', t: 'الفرق', f: 'money' }, { k: 's', t: 'الحالة', v: r => r.st === 'ok' ? 'مطابق' : 'فرق' }], RC.checks);
    if (RC.issues.length) b += `<ul class="small">${RC.issues.map(i => `<li>${esc(i.t)}</li>`).join('')}</ul>`;
  }
  return paper(title, b, { kind: 'تقرير مالي', sub: PR.label, sigs: [{ role: 'المحاسب' }, { role: 'المدير المالي' }, { role: 'المدير العام' }] });
}
