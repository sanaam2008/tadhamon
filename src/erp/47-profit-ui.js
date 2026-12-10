/* =====================================================================
   واجهة تقرير الربح الفعلي الشامل (#/profit)
   تبويبات: اللوحة · الأصناف · بيانات البيع · الموظفون · الأنشطة · المصروفات · التوزيع · المخزون · الزمني · التعادل · المطابقة · النسخ
   كل تغيير في الفلاتر يعيد الحساب فوراً، والجداول قابلة للفرز والبحث، والأرقام تفتح تفاصيلها
   ===================================================================== */
const PF_TABS = [
  ['dash', '📊 اللوحة', 'pf_view'], ['items', '🧶 الأصناف', 'pf_cost'], ['inv', '🧾 بيانات البيع', 'pf_cost'], ['emp', '👤 الموظفون والبائعون', 'pf_emp'],
  ['act', '🏷 الأنشطة', 'pf_view'], ['exp', '💸 المصروفات', 'pf_exp'], ['alloc', '⚖ توزيع المصروفات', 'pf_view'], ['stock', '📦 المخزون', 'pf_cost'],
  ['time', '📈 التحليل الزمني', 'pf_view'], ['be', '🎯 نقطة التعادل', 'pf_net'], ['recon', '✅ المراجعة والمطابقة', 'pf_view'], ['snaps', '💾 النسخ الشهرية', 'pf_view']
];
const PF_PRESETS = { d: 'اليوم', w: 'الأسبوع', m: 'الشهر', q: 'الربع', h: 'نصف السنة', y: 'السنة', c: 'فترة مخصصة' };
function pfRange(q) {
  const p = q.get('p') || 'm', t = today(), y = t.slice(0, 4), m = +t.slice(5, 7);
  if (p === 'c' || q.get('from')) return { p: 'c', from: q.get('from') || y + '-01-01', to: q.get('to') || t };
  if (p === 'd') return { p, from: t, to: t };
  if (p === 'w') { const d = new Date(t + 'T12:00:00'); d.setDate(d.getDate() - d.getDay()); return { p, from: d.toISOString().slice(0, 10), to: t }; }
  if (p === 'q') { const qs = Math.floor((m - 1) / 3) * 3 + 1; return { p, from: y + '-' + String(qs).padStart(2, '0') + '-01', to: t }; }
  if (p === 'h') return { p, from: y + (m <= 6 ? '-01-01' : '-07-01'), to: t };
  if (p === 'y') return { p, from: y + '-01-01', to: t };
  return { p: 'm', from: t.slice(0, 8) + '01', to: t };
}
const pfMoney = v => v == null ? '—' : money(v);
const pfPct = v => v == null || !isFinite(v) ? '—' : pct(v);

/* ---------- جدول قابل للفرز والبحث ---------- */
const PFT = {};
const pfIsN = f => ['money', 'num', 'pct'].includes(f);
function pfCell(c, r) {
  const v = c.v ? c.v(r) : r[c.k];
  if (c.h) return c.h(r, v);
  return fmtCell(v, c.f);
}
function pfBody(id) {
  const T = PFT[id]; let rows = T.rows;
  if (T.q) rows = rows.filter(r => smartMatch(T.cols.map(c => { const v = c.v ? c.v(r) : r[c.k]; return v == null ? '' : String(v); }).join(' '), T.q));
  if (T.sk) { const c = T.cols.find(x => x.k === T.sk), g = r => { const v = c.v ? c.v(r) : r[c.k]; return v == null ? -Infinity : v; }; rows = rows.slice().sort((a, b) => { const x = g(a), y = g(b); return (typeof x === 'number' && typeof y === 'number' ? x - y : String(x).localeCompare(String(y), 'ar')) * T.dir; }); }
  T.view = rows;
  const lim = T.lim || 500, more = rows.length > lim;
  return (rows.length ? rows.slice(0, lim).map(r => `<tr class="${T.rowCls ? T.rowCls(r) : ''}">${T.cols.map(c => `<td class="${pfIsN(c.f) ? 'n' : ''} ${c.cls ? c.cls(r) : ''}">${pfCell(c, r)}</td>`).join('')}</tr>`).join('') : `<tr><td colspan="${T.cols.length}" class="empty">لا توجد بيانات للفترة والفلاتر الحالية</td></tr>`)
    + (more ? `<tr><td colspan="${T.cols.length}" class="muted small c">يظهر أول ${lim} من ${rows.length} — استخدم البحث أو الفرز، والتصدير يشمل الكل</td></tr>` : '');
}
function pfFoot(id) {
  const T = PFT[id]; if (!T.total) return '';
  const rows = T.view || T.rows;
  return `<tfoot><tr>${T.cols.map((c, i) => { let v = ''; if (i === 0) v = 'الإجمالي (' + rows.length + ')'; else if (c.tot) v = fmtCell(c.tot(rows), c.f); else if (c.f === 'money' && c.sum !== false) v = fmtCell(r2(sum(rows, r => c.v ? c.v(r) : r[c.k])), 'money'); return `<td class="${pfIsN(c.f) ? 'n' : ''}">${v}</td>`; }).join('')}</tr></tfoot>`;
}
function pfTbl(id, cols, rows, o = {}) {
  PFT[id] = { cols, rows, sk: o.sk || '', dir: o.dir || -1, q: '', total: o.total !== false, lim: o.lim, rowCls: o.rowCls, title: o.title };
  return `<div class="pf-tb" data-t="${id}"><div class="pf-tbh">${o.title ? `<h3>${esc(o.title)}</h3>` : ''}<input type="search" class="pf-q" placeholder="بحث في الجدول…"><span class="muted small">${rows.length} سجل · اضغط عنوان العمود للفرز</span></div>
    <div class="tbl-wrap"><table class="tbl pf-tbl" data-xls="1"><thead><tr>${cols.map(c => `<th data-k="${esc(c.k)}" class="srt ${pfIsN(c.f) ? 'n' : ''} ${c.k === o.sk ? 'on' : ''}" title="${esc(c.tip || 'فرز')}">${esc(c.t)}</th>`).join('')}</tr></thead><tbody>${pfBody(id)}</tbody>${pfFoot(id)}</table></div></div>`;
}
function pfBindTables(root) {
  $$('.pf-tb', root).forEach(w => {
    const id = w.dataset.t, T = PFT[id]; if (!T) return;
    const redraw = () => { const tb = $('tbody', w); tb.innerHTML = pfBody(id); const tf = $('tfoot', w); if (tf) tf.outerHTML = pfFoot(id); };
    $$('th.srt', w).forEach(th => th.onclick = () => { const k = th.dataset.k; T.dir = T.sk === k ? -T.dir : -1; T.sk = k; $$('th.srt', w).forEach(x => x.classList.toggle('on', x === th)); th.dataset.dir = T.dir > 0 ? '▲' : '▼'; redraw(); });
    $('.pf-q', w).oninput = debounce(e => { T.q = e.target.value.trim(); redraw(); }, 150);
  });
}
/** جدول للطباعة/التصدير (كل الصفوف) */
const pfPlain = (cols, rows) => table(cols.map(c => ({ k: c.k, t: c.t, f: c.f === 'html' ? '' : c.f, v: c.pv || c.v })), rows, { total: Object.fromEntries(cols.filter(c => c.f === 'money' && c.sum !== false).map(c => [c.k, r2(sum(rows, r => c.v ? c.v(r) : r[c.k]))])) });

/* ---------- بطاقة مؤشر بمقارنة ---------- */
function pfKpi(t, cur, prev, o = {}) {
  const f = o.f === 'pct' ? pfPct : pfMoney;
  if (o.hide) return `<div class="kpi pfk"><span>${esc(t)}</span><b>—</b><small>لا تملك صلاحية العرض</small></div>`;
  const d = prev == null ? null : r2(cur - prev), p = prev ? r2(d / Math.abs(prev) * 100) : null;
  const up = d > 0.004, dn = d < -0.004, good = o.good === 'down' ? dn : up, bad = o.good === 'down' ? up : dn;
  const ch = d == null ? '' : `<div class="pfk-c"><span class="dl ${good ? 'up' : bad ? 'down' : ''}">${up ? '▲' : dn ? '▼' : '■'} ${o.f === 'pct' ? fmt(Math.abs(d), 1) + ' نقطة' : fmt(Math.abs(d))}${p != null && o.f !== 'pct' ? ' (' + fmt(Math.abs(p), 1) + '%)' : ''}</span><small>السابقة: ${esc(f(prev))}</small></div>`;
  const tag = o.href ? 'a' : 'div';
  return `<${tag} class="kpi pfk ${o.cls || ''}" ${o.href ? `href="${esc(o.href)}"` : ''} ${o.sub ? `title="${esc(o.sub)}"` : ''}><span>${o.n ? `<i class="pfk-n">${o.n}</i>` : ''}${esc(t)}</span><b>${esc(f(cur))}</b>${ch}${o.sub ? `<small class="pfk-s">${esc(o.sub)}</small>` : ''}</${tag}>`;
}

/* ---------- الصفحة ---------- */
route('profit', () => {
  if (!canX('pf_view')) { view().innerHTML = `<div class="card"><h3>لا تملك صلاحية</h3><p>تقرير الربح الفعلي يحتاج صلاحية «عرض تقرير الأرباح» من مصفوفة الصلاحيات.</p></div>`; return; }
  const q = CUR.q, R0 = pfRange(q), cmp = q.get('cmp') || 'prev';
  const F = { from: R0.from, to: R0.to, b: q.get('b') || '' }; PF_FKEYS.forEach(k => { const v = q.get(k); if (v) F[k] = v; });
  const tabs = PF_TABS.filter(t => canX(t[2])), tab = tabs.some(t => t[0] === q.get('tab')) ? q.get('tab') : 'dash';
  const link = o => { const p = new URLSearchParams(CUR.q); for (const [k, v] of Object.entries(o)) v ? p.set(k, v) : p.delete(k); return '#/profit?' + p; };
  const set = o => go(link(o));
  setTitle('تقرير الربح الفعلي الشامل');
  const R = pfRun(F), PR = pfPrevRange(F.from, F.to, cmp), RP = pfRun({ ...F, from: PR.from, to: PR.to });
  const RC = pfRecon(F, R), P = R.P, PP = RP.P, NET = canX('pf_net');
  const per = F.from + ' ← ' + F.to, perP = PR.from + ' ← ' + PR.to;
  const fl = (k, t, inner) => `<label class="pf-fl ${F[k] ? 'on' : ''}"><span>${t}</span>${inner}</label>`;
  const sel = (k, opts, any) => `<select data-k="${k}">${opt('', any, F[k])}${opts}</select>`;
  const actOpts = pfCfg().acts.map(a => opt(a.id, a.name + (a.sector ? ' (قطاع)' : ''), F.act)).join('');
  const filters = `<div class="card pf-filters"><div class="chips">${Object.entries(PF_PRESETS).map(([k, v]) => `<a class="chip ${R0.p === k ? 'on' : ''}" href="${k === 'c' ? link({ p: 'c', from: F.from, to: F.to }) : link({ p: k, from: '', to: '' })}">${v}</a>`).join('')}
      <span class="sp"></span><label class="pf-cmp">المقارنة <select id="pf-cmp">${opt('prev', 'بالفترة السابقة', cmp)}${opt('yoy', 'بنفس الفترة من السنة الماضية', cmp)}</select></label></div>
    <div class="pf-fgrid">
      ${fl('from', 'من', `<input type="date" id="pf-from" value="${F.from}">`)}${fl('to', 'إلى', `<input type="date" id="pf-to" value="${F.to}">`)}
      ${oneBranch() ? '' : fl('b', 'الفرع', sel('b', activeBranches().map(b => opt(b.id, b.name, F.b)).join(''), 'كل الفروع'))}
      ${fl('wh', 'المستودع', sel('wh', activeBranches().map(b => opt(b.id, b.name, F.wh)).join(''), 'كل المستودعات'))}
      ${canX('pf_emp') ? fl('emp', 'الموظف', sel('emp', S.employees.map(e => opt(e.id, e.name, F.emp)).join(''), 'كل الموظفين')) : ''}
      ${fl('seller', 'البائع (المستخدم)', sel('seller', S.users.map(u => opt(u.id, u.name, F.seller)).join(''), 'كل البائعين'))}
      ${fl('cust', 'العميل', sel('cust', S.customers.map(c => opt(c.id, c.name, F.cust)).join(''), 'كل العملاء'))}
      ${fl('item', 'الصنف', `<input type="search" id="pf-item" placeholder="رقم أو اسم الصنف" value="${esc(item(F.item) ? item(F.item).code + ' ' + item(F.item).name : '')}">`)}
      ${fl('dept', 'المجموعة', sel('dept', DEPTS.map(d => opt(d, d, F.dept)).join(''), 'كل المجموعات'))}
      ${fl('grp', 'رقم الصنف', `<input id="pf-grp" dir="ltr" placeholder="مثل 01-003" value="${esc(F.grp || '')}">`)}
      ${fl('act', 'النشاط', sel('act', actOpts, 'كل الأنشطة'))}
      ${fl('proj', 'المشروع', sel('proj', (S.projects || []).map(p => opt(p.id, p.name, F.proj)).join(''), 'كل المشاريع'))}
      ${fl('pay', 'طريقة الدفع', sel('pay', Object.entries(PAY).filter(([k]) => k !== 'split').map(([k, v]) => opt(k, v, F.pay)).join(''), 'كل الطرق'))}
      ${fl('itype', 'نوع بيان البيع', sel('itype', Object.entries(PF_ITYPES).map(([k, v]) => opt(k, v, F.itype)).join(''), 'كل الأنواع'))}
      ${fl('st', 'حالة بيان البيع', sel('st', Object.entries(PF_STATUS).map(([k, v]) => opt(k, v, F.st)).join(''), 'كل الحالات'))}
    </div>${pfFiltered(F) ? `<p class="small pf-src">🔎 نطاق مفلتر: الإيراد والتكلفة من المستندات، والمصروفات بنصيب النطاق من التوزيع · <a href="${link(Object.fromEntries(PF_FKEYS.map(k => [k, ''])))}">مسح الفلاتر</a></p>` : `<p class="small pf-src muted">المصدر: دفتر الأستاذ العام (القيود المرحّلة) + بيانات البيع والمرتجعات للفترة ${esc(per)}</p>`}</div>`;
  const banner = RC.final ? `<div class="pf-ban ok">✅ التقرير مطابق للأستاذ العام — لا فروقات جوهرية</div>`
    : `<div class="pf-ban bad">⚠ التقرير <b>غير نهائي</b>: توجد فروقات أو بيانات ناقصة تؤثر على دقة الربح — <a href="${link({ tab: 'recon' })}">اعرض المراجعة والمطابقة</a></div>`;
  const head = `<div class="toolbar pf-top"><h2 class="pf-h">💹 تقرير الربح الفعلي الشامل <small class="muted">${esc(per)}${F.b ? ' · ' + esc(branchName(F.b)) : ''}</small></h2><span class="sp"></span>
    ${canX('pf_export') ? `<button class="btn" id="pf-out-s">🖨 تقرير مختصر</button><button class="btn" id="pf-out-d">📑 تقرير تفصيلي</button>` : ''}
    ${canX('pf_export') || canX('pf_approve') ? `<button class="btn" id="pf-snap">💾 حفظ نسخة</button>` : ''}${canX('pf_approve') ? `<button class="btn primary" id="pf-ok" ${RC.final ? '' : 'disabled title="لا يمكن الاعتماد مع وجود فروقات جوهرية"'}>✔ اعتماد التقرير</button>` : ''}</div>`;
  const nav = `<div class="pf-nav">${tabs.map(([k, t]) => `<a class="bi-tab ${k === tab ? 'on' : ''}" href="${link({ tab: k })}">${t}</a>`).join('')}</div>`;
  let body = '';
  const cl = n => n < 0 ? 'neg' : '';

  if (tab === 'dash') {
    const K = (n, t, k, o = {}) => pfKpi(t, P[k], PP[k], { n, ...o });
    const cat = (n, t, keys, o = {}) => pfKpi(t, r2(sum(keys, k => P.cats[k] || 0)), r2(sum(keys, k => PP.cats[k] || 0)), { n, good: 'down', href: canX('pf_exp') ? link({ tab: 'exp' }) : '', ...o });
    body = `<div class="pf-kpis">
      ${K(1, 'إجمالي المبيعات', 'gross', { cls: 'hero', href: canX('pf_cost') ? link({ tab: 'inv' }) : '', sub: 'قبل الخصومات وبدون ضريبة' })}
      ${K(2, 'الخصومات', 'disc', { good: 'down' })}${K(3, 'مردودات المبيعات', 'ret', { good: 'down', href: '#/list/sret' })}
      ${K(4, 'صافي المبيعات', 'net', { cls: 'hero' })}${K(5, 'تكلفة البضاعة المباعة', 'cos', { good: 'down', href: canX('pf_cost') ? link({ tab: 'items' }) : '', sub: P.direct ? 'منها تركيب مباشر ' + money(P.direct) : '' })}
      ${K(6, 'مجمل الربح', 'gp', { cls: P.gp >= 0 ? 'ok' : 'bad' })}${pfKpi('هامش مجمل الربح', P.gpm, PP.gpm, { n: 7, f: 'pct' })}
      ${K(8, 'المصروفات التشغيلية', 'opex', { good: 'down', href: canX('pf_exp') ? link({ tab: 'exp' }) : '' })}
      ${cat(9, 'الرواتب والأجور', ['salaries'])}${cat(10, 'عمولات البائعين', ['comm'])}${cat(11, 'مصروفات التسويق', ['marketing'])}
      ${cat(12, 'مصروفات النقل والتركيب', ['transport', 'install'], { sub: 'التركيب المباشر ضمن تكلفة المبيعات' })}${cat(13, 'المصروفات الإدارية', ['admin', 'rent', 'utilities', 'telecom', 'maint', 'gov'])}
      ${K(14, 'الربح التشغيلي', 'op', { cls: P.op >= 0 ? 'ok' : 'bad', hide: !NET })}${K(15, 'الإيرادات الأخرى', 'otherRev')}${K(16, 'المصروفات الأخرى', 'otherExp', { good: 'down' })}
      ${K(17, 'الربح قبل الزكاة والضريبة', 'pbt', { hide: !NET })}${K(18, 'صافي الربح النهائي', 'np', { cls: P.np >= 0 ? 'hero' : 'bad', hide: !NET, sub: P.zakatEst ? 'بعد زكاة تقديرية ' + money(P.zakatEst) : '' })}
    </div><p class="small muted">المقارنة مع ${cmp === 'yoy' ? 'نفس الفترة من السنة الماضية' : 'الفترة السابقة'}: ${esc(perP)}</p>`;
    const pl = [['إجمالي المبيعات (بدون ضريبة)', P.gross], ['− الخصومات', -P.disc], ['− مردودات المبيعات', -P.ret], ['= صافي المبيعات', P.net, 1], ['− تكلفة البضاعة المباعة', -P.cogs], ['− تكاليف مباشرة (تركيب خارجي)', -P.direct], ['= مجمل الربح', P.gp, 1],
      ...PF_CATS.filter(c => c.g !== 'direct' && c.g !== 'zakat' && pfGrpOfCat(c) === 'op' && P.cats[c.k]).map(c => ['   − ' + c.t, -P.cats[c.k]]), ['= الربح التشغيلي', P.op, 1, 1], ['+ الإيرادات الأخرى', P.otherRev], ['− المصروفات الأخرى والمالية', -P.otherExp], ['= الربح قبل الزكاة والضريبة', P.pbt, 1, 1], ['− الزكاة وضريبة الدخل' + (P.zakatEst ? ' (تقديري)' : ''), -P.zakat, 0, 1], ['= صافي الربح النهائي', P.np, 1, 1]];
    const plT = `<table class="tbl pf-pl"><thead><tr><th>البند</th><th class="n">الحالية</th><th class="n">% من الصافي</th><th class="n">السابقة</th></tr></thead><tbody>${pl.map(([t, v, b, n]) => { const pv = pfPLPrev(t, PP); return `<tr class="${b ? 'b' : ''}"><td>${esc(t)}</td><td class="n ${cl(v)}">${n && !NET ? '—' : fmt(v)}</td><td class="n">${n && !NET ? '' : P.net ? pfPct(v / P.net * 100) : ''}</td><td class="n">${n && !NET ? '—' : pv == null ? '' : fmt(pv)}</td></tr>`; }).join('')}</tbody></table>`;
    const wf = [{ k: 'إجمالي المبيعات', v: P.gross, total: true }, { k: 'الخصومات', v: -P.disc }, { k: 'المردودات', v: -P.ret }, { k: 'التكلفة', v: -P.cos }, { k: 'التشغيلية', v: -P.opex }, { k: 'أخرى', v: r2(P.otherRev - P.otherExp - P.zakat) }, ...(NET ? [{ k: 'صافي الربح', v: P.np, total: true }] : [])];
    body += `<div class="dgrid g21">${biCard('pl', 'قائمة الدخل للفترة', plT)}${biCard('wf', 'من المبيعات إلى صافي الربح', azWaterfall(wf))}</div>
      ${R.notes.length ? `<div class="card"><h3>ملاحظات التوزيع</h3><ul class="small">${R.notes.map(n => `<li>${esc(n)}</li>`).join('')}</ul></div>` : ''}`;
  }

  if (tab === 'items') {
    const rows = pfAgg(R.lines, l => l.itemId, l => ({ code: l.code, name: l.name, dept: l.dept, unit: l.unit, grp: l.grp })).map(o => ({ ...o, avgP: o.qty ? r2(o.net / o.qty) : 0, avgC: o.qty ? r2(o.cost / o.qty) : 0, dirC: r2(o.aDir + o.aComm), cls: pfClass(o) }));
    const C2 = PF_CLS, cnt = k => rows.filter(r => r.cls === k).length, fc = q.get('cls') || '';
    const shown = fc ? rows.filter(r => r.cls === fc) : rows;
    body = `<div class="chips pf-cls">${Object.entries(C2).map(([k, [t, c]]) => `<a class="chip ${c} ${fc === k ? 'on' : ''}" href="${link({ cls: fc === k ? '' : k })}">${t} <b>${cnt(k)}</b></a>`).join('')}</div>
      <p class="small muted">التصنيف: عالية ≥ ${pfNum('hi', 30)}% هامش مجمل · متوسطة ≥ ${pfNum('lo', 15)}% · منخفضة أقل من ذلك · خاسرة = صافي ربح الصنف بعد التحميل سالب · «بأقل من تكلفتها» = بيع سطر بسعر صافٍ أقل من تكلفته. (تُعدّل الحدود من تبويب التوزيع)</p>`
      + pfTbl('items', [
        { k: 'code', t: 'كود الصنف', h: r => `<a href="#/product?g=${encodeURIComponent(r.grp || r.code)}" class="nw" dir="ltr">${esc(r.code)}</a>`, f: '' }, { k: 'name', t: 'اسم الصنف' }, { k: 'dept', t: 'المجموعة' }, { k: 'unit', t: 'الوحدة' },
        { k: 'qty', t: 'الكمية المباعة', f: 'num' }, { k: 'gross', t: 'إجمالي المبيعات', f: 'money' }, { k: 'disc', t: 'الخصومات', f: 'money' }, { k: 'ret', t: 'المرتجعات', f: 'money' }, { k: 'net', t: 'صافي المبيعات', f: 'money' },
        { k: 'avgP', t: 'متوسط سعر البيع', f: 'money', sum: false }, { k: 'avgC', t: 'متوسط تكلفة الشراء', f: 'money', sum: false }, { k: 'cost', t: 'تكلفة البضاعة المباعة', f: 'money', cls: r => r.zero ? 'warn-c' : '' },
        { k: 'dirC', t: 'تكاليف مباشرة إضافية', f: 'money', tip: 'تركيب مباشر + عمولات' }, { k: 'gp', t: 'مجمل الربح', f: 'money', cls: r => cl(r.gp) }, { k: 'gpm', t: 'هامش الربح', f: 'pct', tot: rs => { const n = sum(rs, 'net'); return n ? r2(sum(rs, 'gp') / n * 100) : 0; } },
        { k: 'aInd', t: 'مصروفات غير مباشرة محملة', f: 'money' }, { k: 'np', t: 'صافي ربح الصنف', f: 'money', cls: r => cl(r.np), v: r => NET ? r.np : null },
        { k: 'cls', t: 'التصنيف', h: r => `<span class="badge ${C2[r.cls][1]}">${C2[r.cls][0]}</span>`, v: r => C2[r.cls][0] }
      ], shown, { sk: 'np', rowCls: r => r.cls === 'below' || r.cls === 'loss' ? 'pf-bad' : '' });
  }

  if (tab === 'inv') {
    const invs = pfAgg(R.lines, l => l.inv.id, l => ({ d: l.inv })).map(o => {
      const d = o.d, t = docTotals(d);
      const its = [...new Set(R.lines.filter(l => l.inv.id === d.id).map(l => l.name))];
      return { ...o, no: d.no, date: d.date, cust: partnerName(d), seller: userName(d.seller) || '—', items: its.join('، '), itemsN: its.length, total: t.total, gp2: r2(o.gp - o.aDir), afterAll: o.np };
    });
    body = pfTbl('inv', [
      { k: 'no', t: 'رقم بيان البيع', h: r => `<a href="#/doc/inv/${esc(r.d.id)}" class="nw" dir="ltr">${esc(r.no)}</a>` }, { k: 'date', t: 'التاريخ' }, { k: 'cust', t: 'العميل' }, { k: 'seller', t: 'البائع' },
      { k: 'items', t: 'الأصناف', h: r => `<span title="${esc(r.items)}">${r.itemsN} صنف</span>`, v: r => r.items }, { k: 'qty', t: 'الكميات', f: 'num' }, { k: 'total', t: 'إجمالي بيان البيع (شامل)', f: 'money' },
      { k: 'disc', t: 'الخصومات', f: 'money' }, { k: 'ret', t: 'المرتجع', f: 'money' }, { k: 'net', t: 'صافي البيع دون الضريبة', f: 'money' }, { k: 'cost', t: 'تكلفة البضاعة', f: 'money' },
      { k: 'aDir', t: 'التكاليف المباشرة', f: 'money' }, { k: 'aComm', t: 'العمولة', f: 'money' }, { k: 'gp', t: 'الربح الإجمالي', f: 'money', cls: r => cl(r.gp) },
      { k: 'gpm', t: 'هامش الربح', f: 'pct', tot: rs => { const n = sum(rs, 'net'); return n ? r2(sum(rs, 'gp') / n * 100) : 0; } }, { k: 'aInd', t: 'نصيبها من المصروفات العامة', f: 'money' },
      { k: 'afterAll', t: 'الربح بعد تحميل المصروفات', f: 'money', cls: r => cl(r.afterAll), v: r => NET ? r.afterAll : null }
    ], invs, { sk: 'date' }) + `<p class="small muted">العمولة = مصروف العمولات في الأستاذ موزعاً بأوزان الاستحقاق الفعلي لكل بيان بيع من وحدة العمولات. اضغط رقم بيان البيع لفتحها.</p>`;
  }

  if (tab === 'emp') {
    const m = new Map();
    for (const l of R.lines) {
      const es = l.emps.length ? l.emps : [{ id: '—', share: 1 }];
      for (const e of es) {
        let o = m.get(e.id); if (!o) { o = { id: e.id, name: e.id === '—' ? 'بدون موظف مرتبط' : ((emp(e.id) || {}).name || e.id), invs: new Set(), gross: 0, net: 0, cost: 0, disc: 0, ret: 0, aDir: 0, aComm: 0, aInd: 0 }; m.set(e.id, o); }
        for (const f of ['gross', 'net', 'cost', 'disc', 'ret', 'aDir', 'aComm', 'aInd']) o[f] += (l[f] || 0) * e.share;
        if (l.k === 'inv') o.invs.add(l.d.id);
      }
    }
    const due = {}; for (const [invId, a] of Object.entries(R.ent || {})) { const d = doc(invId); if (!d || d.date < F.from || d.date > F.to) continue; for (const e of (typeof invSellers === 'function' ? invSellers(d) : [])) due[e.emp.id] = r2((due[e.emp.id] || 0) + a * e.share); }
    const rows = [...m.values()].map(o => { ['gross', 'net', 'cost', 'disc', 'ret', 'aDir', 'aComm', 'aInd'].forEach(f => o[f] = r2(o[f])); const n = o.invs.size, gp = r2(o.net - o.cost); return { ...o, n, gp, gpm: o.net ? r2(gp / o.net * 100) : 0, due: due[o.id] || 0, avg: n ? r2(o.net / n) : 0, avgP: n ? r2(gp / n) : 0, contrib: r2(gp - o.aDir - o.aComm - o.aInd) }; });
    body = pfTbl('emp', [
      { k: 'name', t: 'اسم الموظف', h: r => r.id !== '—' ? `<a href="${link({ emp: r.id, tab: 'inv' })}">${esc(r.name)}</a>` : esc(r.name), v: r => r.name }, { k: 'n', t: 'عدد بيانات البيع', f: 'num' }, { k: 'gross', t: 'إجمالي المبيعات', f: 'money' }, { k: 'net', t: 'صافي المبيعات', f: 'money' },
      { k: 'cost', t: 'تكلفة البضاعة المباعة', f: 'money' }, { k: 'gp', t: 'مجمل الربح', f: 'money', cls: r => cl(r.gp) }, { k: 'disc', t: 'الخصومات الممنوحة', f: 'money' }, { k: 'ret', t: 'المرتجعات', f: 'money' },
      { k: 'due', t: 'العمولات المستحقة', f: 'money' }, { k: 'gpm', t: 'هامش الربح', f: 'pct', tot: rs => { const n = sum(rs, 'net'); return n ? r2(sum(rs, 'gp') / n * 100) : 0; } }, { k: 'avg', t: 'متوسط قيمة بيان البيع', f: 'money', sum: false }, { k: 'avgP', t: 'متوسط ربح بيان البيع', f: 'money', sum: false },
      { k: 'contrib', t: 'صافي المساهمة في الأرباح', f: 'money', cls: r => cl(r.contrib), v: r => NET ? r.contrib : null }
    ], rows, { sk: 'contrib' }) + `<p class="small muted">بيان البيع المشترك بين بائعين تُقسم بنسبة المشاركة. العمولات المستحقة من وحدة العمولات حسب خطة كل موظف. صافي المساهمة = مجمل الربح − التكاليف المباشرة − العمولة − نصيبه من المصروفات العامة.</p>`;
  }

  if (tab === 'act') {
    const acts = pfCfg().acts, mk = (list, keyFn) => { const ag = pfAgg(R.lines, keyFn); const T = sum(ag, 'net') || 1; return ag.map(o => ({ ...o, name: o.key === '' ? 'غير مصنّف' : ((acts.find(a => a.id === o.key) || {}).name || o.key), share: r2(o.net / T * 100) })); };
    const cols = [{ k: 'name', t: 'النشاط', h: r => r.key ? `<a href="${link({ act: r.key, tab: 'items' })}">${esc(r.name)}</a>` : esc(r.name), v: r => r.name }, { k: 'n', t: 'بيانات بيع', f: 'num' }, { k: 'net', t: 'صافي المبيعات', f: 'money' }, { k: 'share', t: 'الحصة', f: 'pct', tot: () => 100 }, { k: 'cost', t: 'التكلفة', f: 'money' }, { k: 'gp', t: 'مجمل الربح', f: 'money', cls: r => cl(r.gp) }, { k: 'gpm', t: 'الهامش', f: 'pct', tot: rs => { const n = sum(rs, 'net'); return n ? r2(sum(rs, 'gp') / n * 100) : 0; } }, { k: 'aDir', t: 'مباشرة + عمولة', f: 'money', v: r => r2(r.aDir + r.aComm) }, { k: 'aInd', t: 'غير مباشرة', f: 'money' }, { k: 'np', t: 'صافي ربح النشاط', f: 'money', cls: r => cl(r.np), v: r => NET ? r.np : null }];
    const pa = mk(null, l => l.act), sa = mk(null, l => l.sector || null);
    body = `<div class="dgrid g21">${biCard('ad', 'صافي المبيعات حسب النشاط', azDonut(pa.filter(r => r.net > 0).map(r => ({ id: r.key, k: r.name, v: r.net })), { center: 'صافي المبيعات' }))}${biCard('ap', 'صافي الربح حسب النشاط', azBars(pa.map(r => ({ id: r.key, k: r.name, v: NET ? r.np : r.gp })).sort(by(r => -r.v)), {}))}</div>`
      + pfTbl('act', cols, pa, { sk: 'net', title: 'ربحية الأنشطة حسب نوع المنتج' })
      + pfTbl('acts', cols, sa, { sk: 'net', title: 'ربحية القطاعات (مساجد · فنادق · مكاتب) — من نوع المشروع أو اسم العميل' })
      + `<p class="small muted">القطاعات تتقاطع مع الأنشطة (بيان بيع مسجد قد تكون موكيت)، لذلك لها جدول مستقل ولا تُجمع معها.</p>`
      + (canX('pf_alloc') ? pfActEditor() : '');
  }

  if (tab === 'exp') {
    const E = pfExpenses(R, F), mon = monthName ? monthName(monthOf(F.to)) : monthOf(F.to);
    const rows = E.filter(r => r.v || r.bud || r.m || r.pm || r.ly);
    const chg = (a, b) => b ? r2((a - b) / Math.abs(b) * 100) : null;
    body = pfTbl('exp', [
      { k: 't', t: 'الفئة', h: r => `<b>${esc(r.t)}</b> <small class="muted">${r.g === 'direct' ? '(ضمن تكلفة المبيعات)' : r.g === 'other' || r.g === 'auto' ? '' : ''}${r.fix ? ' · ثابت' : ' · متغير'}</small>`, v: r => r.t },
      { k: 'v', t: 'المصروف الفعلي', f: 'money' }, { k: 'bud', t: 'المصروف المعتمد (الموازنة)', f: 'money' }, { k: 'diff', t: 'الفرق (المعتمد − الفعلي)', f: 'money', cls: r => cl(r.diff) },
      { k: 'sp', t: '% من صافي المبيعات', f: 'pct', tot: rs => R.PL.net ? r2(sum(rs, 'v') / R.PL.net * 100) : 0 }, { k: 'm', t: 'الشهر الحالي', f: 'money' }, { k: 'pm', t: 'الشهر السابق', f: 'money' },
      { k: 'mc', t: 'تغير شهري', f: 'pct', v: r => chg(r.m, r.pm), sum: false }, { k: 'ly', t: 'نفس الفترة السنة الماضية', f: 'money' }, { k: 'yc', t: 'تغير سنوي', f: 'pct', v: r => chg(r.v, r.ly), sum: false }
    ], rows, { sk: 'v', title: 'المصروفات حسب الفئة — الفترة ' + per + ' · الشهر الحالي ' + mon })
      + `<div class="card"><h3>تفاصيل الحسابات (اضغط الحساب لفتح دفتر الأستاذ)</h3>${E.filter(r => r.accs.length).map(r => `<details><summary><b>${esc(r.t)}</b> — ${money(r.v)}</summary><ul class="pf-accs">${r.accs.map(a => `<li><a href="#/reports?r=acc-ledger&account=${esc(a.acc)}&from=${F.from}&to=${F.to}">${esc(a.acc)} ${esc(accName(a.acc))}</a><b>${money(a.v)}</b></li>`).join('')}</ul></details>`).join('') || '<p class="muted">لا توجد مصروفات مقيدة في الفترة.</p>'}
        <p class="small muted">المصروفات من دفتر الأستاذ صافية من ضريبة المدخلات القابلة للاسترداد (سندات الصرف «شامل الضريبة» تفصل الضريبة لحساب ضريبة المدخلات)، والضريبة غير القابلة للاسترداد تبقى ضمن المصروف نفسه. المعتمد من شاشة الموازنات موزعاً على أيام الفترة.</p></div>`
      + (rows.length ? `<div class="dgrid g21">${biCard('ed', 'توزيع المصروفات', azDonut(rows.filter(r => r.v > 0).map(r => ({ id: r.k, k: r.t, v: r.v })), { center: 'المصروفات' }))}${biCard('eb', 'الفعلي مقابل المعتمد', azCols(rows.map(r => r.t), rows.map(r => Math.max(0, r.v)), rows.map(r => Math.max(0, r.bud)), ['الفعلي', 'المعتمد']))}</div>` : '');
  }

  if (tab === 'alloc') body = pfAllocTab(R, F);

  if (tab === 'stock') {
    const ST = pfStock(F, R), MV = { fast: 'سريع الحركة', normal: 'حركة عادية', slow: 'بطيء الحركة', stale: 'راكد (+180 يوم)' }, fm = q.get('mv') || '';
    const cnt = k => ST.rows.filter(r => r.mv === k).length;
    body = `<div class="kpis">${[
      ['قيمة المخزون بالتكلفة', money(ST.vCost), 'hero'], ['قيمة المخزون بسعر البيع التقديري', money(ST.vPrice), '', ST.noPrice ? ST.noPrice + ' صنف بدون سعر بيع — غير محسوب' : 'بدون ضريبة'],
      ['هامش الربح المتوقع للمتبقي', money(r2(ST.vPrice - ST.vPriceCost)), '', 'غير محقق — لا يُحتسب ربحاً'], ['الأرباح المحققة من الأصناف', money(R.P.gp), 'ok', 'مجمل الربح للفترة'],
      ['الأصناف التالفة (رولات معلّمة)', money(r2(sum(ST.rows, 'dmgV'))), ST.rows.some(r => r.dmg) ? 'warn' : ''], ['عجز الجرد (الأستاذ)', money(ST.short), ST.short ? 'bad' : ''], ['زيادة الجرد (الأستاذ)', money(ST.gain)],
      ['تالف ومفقود (الأستاذ)', money(r2(ST.damageExp + ST.lost))], ['فروقات التسويات المخزنية', money(r2(ST.adjIn + ST.adjOut)), '', ST.adjN + ' تسوية · زيادة ' + fmt(ST.adjIn) + ' / نقص ' + fmt(ST.adjOut)], ['جرد في الفترة', String(ST.counts.length)]
    ].map(([t, v, c, s]) => `<div class="kpi ${c || ''}"><span>${esc(t)}</span><b>${esc(v)}</b>${s ? `<small>${esc(s)}</small>` : ''}</div>`).join('')}</div>
      <div class="chips">${Object.entries(MV).map(([k, t]) => `<a class="chip ${fm === k ? 'on' : ''}" href="${link({ mv: fm === k ? '' : k })}">${t} <b>${cnt(k)}</b></a>`).join('')}</div>`
      + pfTbl('stock', [{ k: 'code', t: 'الكود', h: r => `<a href="#/product?g=${encodeURIComponent(r.grp || r.code)}" dir="ltr" class="nw">${esc(r.code)}</a>` }, { k: 'name', t: 'الصنف' }, { k: 'dept', t: 'المجموعة' }, { k: 'qty', t: 'الرصيد', f: 'num' }, { k: 'vc', t: 'القيمة بالتكلفة', f: 'money' }, { k: 'pex', t: 'القيمة بسعر البيع', f: 'money' }, { k: 'exp', t: 'الربح المتوقع (غير محقق)', f: 'money' }, { k: 'sold90', t: 'مبيع 90 يوم', f: 'num' }, { k: 'idle', t: 'أيام بلا بيع', f: 'num' }, { k: 'mv', t: 'الحركة', v: r => MV[r.mv] }, { k: 'dmg', t: 'تالف', f: 'num' }],
        fm ? ST.rows.filter(r => r.mv === fm) : ST.rows, { sk: 'vc' }) + `<p class="small muted">قيمة المخزون من حركات المخزون حتى ${esc(F.to)}. الحركة: سريع = باع ≥ 50% من رصيده في 90 يوم، بطيء = لم يبع 90 يوم أو باع أقل من 10%، راكد = لا بيع 180 يوم.</p>`;
  }

  if (tab === 'time') {
    const g = q.get('g') || (daysBetween(F.from, F.to) > 120 ? 'm' : daysBetween(F.from, F.to) > 31 ? 'w' : 'd');
    const SR = pfSeries(F, g), SP = pfSeries({ ...F, from: PR.from, to: PR.to }, g), lb = SR.map(s => s.k);
    const pv = k => SR.map((_, i) => (SP[i] || {})[k] || 0);
    body = `<div class="chips">${Object.entries(PF_GRAN).map(([k, t]) => `<a class="chip ${g === k ? 'on' : ''}" href="${link({ g: k })}">${t}</a>`).join('')}</div><div class="az">
      <div class="dgrid g2">${biCard('ts', 'تطور صافي المبيعات (المتصل الحالية والمتقطع السابقة)', azLine(SR.map(s => s.net), pv('net'), lb))}${biCard('tg', 'تطور مجمل الربح', azLine(SR.map(s => s.gp), pv('gp'), lb))}</div>
      <div class="dgrid g2">${NET ? biCard('tn', 'تطور صافي الربح', azLine(SR.map(s => s.np), pv('np'), lb)) : ''}${biCard('te', 'المصروفات حسب الفترة', azBars(SR.map(s => ({ id: s.k, k: s.k, v: s.exp })), {}))}</div>
      <div class="dgrid g2">${biCard('tm', 'هامش الربح % (مجمل)', azLine(SR.map(s => Math.max(0, s.gpm)), pv('gpm').map(v => Math.max(0, v)), lb))}${biCard('tc', 'مقارنة الفترات: صافي المبيعات', azCols(lb, SR.map(s => Math.max(0, s.net)), pv('net').map(v => Math.max(0, v)), ['الحالية', 'السابقة']))}</div>
      <div id="az-tip" class="az-tip" hidden></div></div>`
      + pfTbl('time', [{ k: 'k', t: 'الفترة' }, { k: 'net', t: 'صافي المبيعات', f: 'money' }, { k: 'gp', t: 'مجمل الربح', f: 'money' }, { k: 'gpm', t: 'الهامش', f: 'pct', sum: false }, { k: 'exp', t: 'المصروفات', f: 'money' }, { k: 'np', t: 'صافي الربح', f: 'money', v: r => NET ? r.np : null }, { k: 'npm', t: 'هامش الصافي', f: 'pct', v: r => NET ? r.npm : null }], SR, { sk: '' });
  }

  if (tab === 'be') {
    const B = pfBreakEven(R.PL), BP = pfBreakEven(RP.PL);
    body = `<div class="pf-kpis">${pfKpi('التكاليف الثابتة', B.fixed, BP.fixed, { good: 'down' })}${pfKpi('التكاليف المتغيرة', B.variable, BP.variable, { good: 'down', sub: 'تكلفة المبيعات + المصروفات المتغيرة' })}${pfKpi('هامش المساهمة', B.cm, BP.cm, { cls: 'hero' })}${pfKpi('نسبة هامش المساهمة', B.cmr, BP.cmr, { f: 'pct' })}
      ${pfKpi('مبيعات نقطة التعادل', B.be, BP.be, { cls: 'warn', sub: B.be == null ? 'هامش المساهمة سالب — لا توجد نقطة تعادل' : 'المبيعات اللازمة لتغطية كل المصروفات' })}${pfKpi('المبيعات الفعلية', B.actual, BP.actual)}
      ${pfKpi(B.gap >= 0 ? 'تجاوز نقطة التعادل بـ' : 'نقص عن نقطة التعادل بـ', B.gap == null ? null : Math.abs(B.gap), BP.gap == null ? null : Math.abs(BP.gap), { cls: B.gap >= 0 ? 'ok' : 'bad' })}${pfKpi('هامش الأمان', B.safety, BP.safety, { f: 'pct' })}</div>
      ${biCard('beg', 'المبيعات الفعلية مقابل نقطة التعادل', azGauge(B.actual, B.be || 0, { fmt: v => short(v), label: 'المبيعات' }))}
      <div class="card"><h3>تصنيف الفئات (ثابت / متغير)</h3><p class="small muted">تكلفة البضاعة والتركيب المباشر متغيرة دائماً. يغيّر المدير تصنيف أي فئة من تبويب «توزيع المصروفات».</p>${table([{ k: 't', t: 'الفئة' }, { k: 'v', t: 'المبلغ', f: 'money' }, { k: 'x', t: 'النوع' }], PF_CATS.filter(c => c.g !== 'direct' && c.k !== 'zakat' && R.PL.cats[c.k]).map(c => ({ t: c.t, v: R.PL.cats[c.k], x: pfIsFixed(c.k) ? 'ثابت' : 'متغير' })))}</div>
      <p class="small muted">نقطة التعادل = التكاليف الثابتة ÷ نسبة هامش المساهمة · هامش المساهمة = صافي المبيعات − التكاليف المتغيرة · المصدر: دفتر الأستاذ للفترة.</p>`;
  }

  if (tab === 'recon') {
    body = `<div class="card">${table([{ k: 'st', t: 'الحالة', f: 'html', v: r => r.st === 'ok' ? '<span class="badge ok">مطابق</span>' : '<span class="badge bad">فرق</span>' }, { k: 't', t: 'البند' }, { k: 'a', t: 'التقرير / المستندات', f: 'money' }, { k: 'b', t: 'دفتر الأستاذ', f: 'money' }, { k: 'diff', t: 'الفرق', f: 'money' }, { k: 'note', t: 'ملاحظة', f: 'html', v: r => `${esc(r.note || '')}${r.href ? ` · <a href="${esc(r.href)}">فتح</a>` : ''}` }], RC.checks)}
      <p class="small muted">حد الأهمية النسبية ${money(pfNum('mat', 1))} (يُعدّل من تبويب التوزيع). أي فرق أكبر منه يجعل التقرير «غير نهائي» ويمنع اعتماده.</p></div>
      <div class="card"><h3>بيانات ناقصة أو غير مكتملة (${RC.issues.length})</h3>${RC.issues.length ? RC.issues.map(i => `<details class="pf-iss ${i.st}"><summary><span class="badge ${i.st}">${i.st === 'bad' ? 'جوهري' : 'تنبيه'}</span> ${esc(i.t)}${i.href ? ` · <a href="${esc(i.href)}">معالجة</a>` : ''}</summary>${i.list.length ? `<ul class="small">${i.list.map(x => `<li>${esc(x)}</li>`).join('')}</ul>` : ''}</details>`).join('') : '<p class="ok-t">لا توجد بيانات ناقصة تؤثر على الفترة ✓</p>'}</div>`;
  }

  if (tab === 'snaps') {
    const sn = (S.settings.pfSnaps || []).slice().reverse();
    body = `<div class="card"><p class="small muted">«حفظ نسخة» يحفظ مؤشرات الفترة الحالية كما هي الآن (للرجوع لها لو تغيرت البيانات لاحقاً)، و«اعتماد التقرير» يحفظ نسخة معتمدة باسم المعتمِد — ولا يُسمح بالاعتماد مع فروقات جوهرية.</p>${table([{ k: 'per', t: 'الفترة' }, { k: 'at', t: 'تاريخ الحفظ' }, { k: 'by', t: 'بواسطة' }, { k: 'st', t: 'الحالة', f: 'html', v: r => r.approved ? '<span class="badge ok">معتمد</span>' : r.final ? '<span class="badge">نسخة</span>' : '<span class="badge warn">غير نهائي</span>' }, { k: 'net', t: 'صافي المبيعات', f: 'money', v: r => r.k.net }, { k: 'gp', t: 'مجمل الربح', f: 'money', v: r => r.k.gp }, { k: 'np', t: 'صافي الربح', f: 'money', v: r => NET ? r.k.np : null }, { k: 'o', t: '', f: 'html', v: r => `<a href="#/profit?p=c&from=${esc(r.from)}&to=${esc(r.to)}${r.b ? '&b=' + esc(r.b) : ''}">فتح الفترة</a>` }], sn)}</div>`;
  }

  view().innerHTML = `<div class="pfx">${head}${banner}${filters}${nav}<div class="pf-body">${body}</div></div>`;

  // ---------- التفاعل ----------
  const root = view();
  $$('.pf-filters select[data-k]', root).forEach(s => s.onchange = () => set({ [s.dataset.k]: s.value }));
  $('#pf-from').onchange = $('#pf-to').onchange = () => { const a = $('#pf-from').value, b = $('#pf-to').value; if (a && b && a <= b) set({ p: 'c', from: a, to: b }); else toast('تاريخ البداية لازم يكون قبل النهاية', 'warn'); };
  $('#pf-cmp').onchange = e => set({ cmp: e.target.value === 'prev' ? '' : e.target.value });
  const gi = $('#pf-grp'); gi.onchange = () => set({ grp: gi.value.trim() });
  const ii = $('#pf-item'); if (typeof itemSuggest === 'function') itemSuggest(ii, { onPick: it => set({ item: it.id }) }); ii.addEventListener('input', () => { if (!ii.value.trim() && F.item) set({ item: '' }); });
  pfBindTables(root);
  $$('.az-tv', root).forEach(b => b.onclick = () => { const c = b.closest('.az-c'), t = $('.az-tbl', c), on = t.hidden; t.hidden = !on; $('.az-body', c).hidden = on; b.classList.toggle('primary', on); });
  const az = $('.az', root), tip = $('#az-tip', root);
  if (az && tip) az.addEventListener('mousemove', e => { const el = e.target.closest('[data-tip]'); if (!el) { tip.hidden = true; return; } const [a, b2, c] = el.dataset.tip.split('|'); tip.innerHTML = `<b>${esc(a)}</b><span>${esc(b2)}</span>${c ? `<small>${esc(c)}</small>` : ''}`; tip.hidden = false; const w = tip.offsetWidth; tip.style.left = Math.min(window.innerWidth - w - 8, Math.max(8, e.clientX - w / 2)) + 'px'; tip.style.top = (e.clientY - tip.offsetHeight - 12) + 'px'; });
  const out = mode => { if (!canX('pf_export') || !canX('export')) return toast('ما عندك صلاحية تصدير التقرير', 'err'); showOutput('تقرير الربح الفعلي ' + (mode === 'd' ? 'التفصيلي' : 'المختصر'), pfPaper(R, RP, RC, F, mode, cmp), { fileName: 'تقرير الربح ' + F.from + ' ' + F.to }); };
  if ($('#pf-out-s')) $('#pf-out-s').onclick = () => out('s');
  if ($('#pf-out-d')) $('#pf-out-d').onclick = () => out('d');
  const snap = approved => {
    if (approved && !RC.final) return toast('لا يمكن اعتماد تقرير فيه فروقات جوهرية — عالجها أول', 'err');
    const list = S.settings.pfSnaps = S.settings.pfSnaps || [];
    const k = {}; ['gross', 'disc', 'ret', 'net', 'cogs', 'direct', 'gp', 'gpm', 'opex', 'op', 'otherRev', 'otherExp', 'pbt', 'zakat', 'np', 'npm'].forEach(x => k[x] = P[x]);
    list.push({ id: uid(), per, from: F.from, to: F.to, b: F.b || '', filt: pfFiltered(F), at: today() + ' ' + nowTime(), by: (me() || {}).name, approved: !!approved, final: RC.final, k });
    if (list.length > 120) list.splice(0, list.length - 120);
    logAct(approved ? 'اعتماد تقرير الربح' : 'حفظ نسخة تقرير الربح', per); commit(); toast(approved ? 'تم اعتماد التقرير وحفظ نسخته ✓' : 'تم حفظ نسخة الفترة ✓'); set({ tab: 'snaps' });
  };
  if ($('#pf-snap')) $('#pf-snap').onclick = () => snap(false);
  if ($('#pf-ok')) $('#pf-ok').onclick = () => snap(true);
  pfBindAlloc(root, set);
});
function pfGrpOfCat(c) { return c.g === 'auto' ? 'op' : c.g; }
/** القيمة السابقة لسطر في قائمة الدخل (حسب العنوان) */
function pfPLPrev(t, PP) {
  const m = { 'إجمالي المبيعات (بدون ضريبة)': 'gross', '− الخصومات': 'disc', '− مردودات المبيعات': 'ret', '= صافي المبيعات': 'net', '− تكلفة البضاعة المباعة': 'cogs', '− تكاليف مباشرة (تركيب خارجي)': 'direct', '= مجمل الربح': 'gp', '= الربح التشغيلي': 'op', '+ الإيرادات الأخرى': 'otherRev', '− المصروفات الأخرى والمالية': 'otherExp', '= الربح قبل الزكاة والضريبة': 'pbt', '= صافي الربح النهائي': 'np' };
  if (m[t]) { const v = PP[m[t]]; return ['disc', 'ret', 'cogs', 'direct', 'otherExp'].includes(m[t]) ? -v : v; }
  if (t.startsWith('− الزكاة')) return -PP.zakat;
  const c = PF_CATS.find(x => '   − ' + x.t === t); return c ? -(PP.cats[c.k] || 0) : null;
}

/* ---------- تبويب التوزيع والإعدادات ---------- */
function pfAllocTab(R, F) {
  const cfg = pfCfg(), ed = canX('pf_alloc'), dis = ed ? '' : 'disabled', P = R.PL;
  const U = R.U, sA = k => r2(sum(U, k));
  const pools = [['العمولات', R.commPool, sA('aComm'), 'بأوزان الاستحقاق الفعلي لكل بيان بيع (وحدة العمولات)'], ['التكاليف المباشرة (تركيب خارجي)', P.direct, sA('aDir'), PF_METHODS[cfg.alloc.direct || 'install']], ['المصروفات التشغيلية غير المباشرة', r2(P.opex - R.commPool), sA('aInd'), PF_METHODS[cfg.alloc.ind || 'sales']]];
  const mOpts = v => Object.entries(PF_METHODS).map(([k, t]) => opt(k, t, v)).join('');
  const acts = cfg.acts.filter(a => !a.sector);
  const expAccs = postable().filter(a => pfKind(a.code) === 'exp');
  return `<div class="card"><h3>التحقق من عدم ازدواج التحميل</h3>${table([{ k: 0, t: 'المصروف', v: r => r[0] }, { k: 1, t: 'المبلغ في الأستاذ', f: 'money', v: r => r[1] }, { k: 2, t: 'المحمّل على بيانات البيع', f: 'money', v: r => r[2] }, { k: 4, t: 'الحالة', f: 'html', v: r => Math.abs(r2(r[1] - r[2])) < 0.011 ? '<span class="badge ok">موزع بالكامل مرة واحدة</span>' : `<span class="badge warn">غير موزع ${fmt(r2(r[1] - r[2]))}</span>` }, { k: 3, t: 'الطريقة', v: r => r[3] }], pools)}
      <p class="small muted">كل حساب مصروف يدخل في وعاء واحد فقط. تكلفة البضاعة لا تُوزع (هي فعلية على كل سطر)، والمصروفات الإدارية لا تُضاف لتكلفة المخزون. المصروفات الأخرى والمالية والزكاة تبقى تحت الربح التشغيلي ولا تُحمّل على الأصناف.</p></div>
    <form class="card" id="pf-af"><h3>طرق التوزيع ${ed ? '' : '<small class="muted">(للعرض — التعديل يحتاج صلاحية «تعديل طرق توزيع المصروفات»)</small>'}</h3>
      <div class="form-grid">${fld('التكاليف المباشرة (التركيب)', `<select name="direct" ${dis}>${mOpts(cfg.alloc.direct || 'install')}</select>`)}${fld('المصروفات غير المباشرة', `<select name="ind" ${dis}>${mOpts(cfg.alloc.ind || 'sales')}</select>`)}
      ${fld('ساعات الزيارة الواحدة لكل فني', `<input name="hoursPerVisit" type="number" step="0.5" min="0" value="${pfNum('hoursPerVisit', 4)}" ${dis}>`)}${fld('حد «عالية الربحية» (هامش %)', `<input name="hi" type="number" value="${pfNum('hi', 30)}" ${dis}>`)}${fld('حد «متوسطة الربحية» (هامش %)', `<input name="lo" type="number" value="${pfNum('lo', 15)}" ${dis}>`)}
      ${fld('الزكاة التقديرية % من الربح قبل الزكاة (0 = بدون)', `<input name="zakatPct" type="number" step="0.01" min="0" value="${pfNum('zakatPct', 0)}" ${dis}>`)}${fld('حد الأهمية النسبية للفروقات (ر.س)', `<input name="mat" type="number" step="0.01" min="0" value="${pfNum('mat', 1)}" ${dis}>`)}</div>
      <h4>التوزيع اليدوي: نسبة كل نشاط (تُستخدم عند اختيار «يدوي»)</h4><div class="form-grid">${acts.map(a => fld(a.name + ' %', `<input name="man_${esc(a.id)}" type="number" step="0.1" min="0" value="${esc(cfg.manual[a.id] ?? '')}" ${dis}>`)).join('')}</div>
      <h4>تصنيف الفئات لنقطة التعادل</h4><div class="form-grid">${PF_CATS.filter(c => c.g !== 'direct' && c.k !== 'zakat').map(c => fld(c.t, `<select name="fix_${c.k}" ${dis}>${opt('1', 'ثابت', pfIsFixed(c.k) ? '1' : '0')}${opt('0', 'متغير', pfIsFixed(c.k) ? '1' : '0')}</select>`)).join('')}</div>
      <details><summary><b>ربط الحسابات بالفئات (${expAccs.length} حساب مصروف)</b></summary><div class="form-grid">${expAccs.map(a => fld(a.code + ' ' + a.name, `<select name="map_${esc(a.code)}" ${dis}>${PF_CATS.map(c => opt(c.k, c.t, pfCatOf(a.code))).join('')}</select>`)).join('')}</div></details>
      ${ed ? '<div class="toolbar"><button class="btn primary" type="submit">حفظ الإعدادات</button><button class="btn" type="button" id="pf-areset">استرجاع الافتراضي</button></div>' : ''}</form>`;
}
function pfActEditor() {
  const acts = pfCfg().acts;
  return `<form class="card" id="pf-actf"><h3>تعريف الأنشطة (بدون برمجة)</h3><p class="small muted">النشاط يطابق السطر بالمجموعة (القسم) أو ببادئة رقم الصنف. القطاع يطابق بيان البيع بنوع المشروع أو بكلمة في اسم العميل/المشروع.</p>
    <div class="tbl-wrap"><table class="tbl"><thead><tr><th>الاسم</th><th>نوع</th><th>المجموعات</th><th>بادئات رقم الصنف</th><th>أنواع المشاريع</th><th>كلمات</th><th></th></tr></thead><tbody>
    ${acts.map((a, i) => `<tr data-i="${i}"><td><input name="n" value="${esc(a.name)}"></td><td><select name="s">${opt('0', 'منتج', a.sector ? '1' : '0')}${opt('1', 'قطاع', a.sector ? '1' : '0')}</select></td><td><input name="d" value="${esc((a.depts || []).join('، '))}" placeholder="مثل: موكيت سادة"></td><td><input name="g" dir="ltr" value="${esc((a.groups || []).join(','))}" placeholder="01-003"></td><td><input name="k" value="${esc((a.kinds || []).join('، '))}"></td><td><input name="w" value="${esc(a.kw || '')}"></td><td><button type="button" class="btn sm pf-adel" title="حذف">✕</button></td></tr>`).join('')}
    </tbody></table></div><datalist id="pf-depts">${DEPTS.map(d => `<option value="${esc(d)}">`).join('')}</datalist>
    <div class="toolbar"><button type="button" class="btn" id="pf-aadd">+ نشاط جديد</button><button class="btn primary" type="submit">حفظ الأنشطة</button><button type="button" class="btn" id="pf-areset2">استرجاع الافتراضي</button></div></form>`;
}
function pfBindAlloc(root, set) {
  const af = $('#pf-af', root);
  if (af && canX('pf_alloc')) {
    af.onsubmit = e => {
      e.preventDefault(); const f = readForm(af), cfg = pfCfg();
      cfg.alloc = { direct: f.direct, ind: f.ind }; ['hoursPerVisit', 'hi', 'lo', 'zakatPct', 'mat'].forEach(k => cfg[k] = num(f[k]));
      if (cfg.lo > cfg.hi) return toast('حد المتوسطة لازم يكون أقل من حد العالية', 'err');
      cfg.manual = {}; Object.keys(f).filter(k => k.startsWith('man_')).forEach(k => { if (f[k] !== '') cfg.manual[k.slice(4)] = num(f[k]); });
      const mt = sum(Object.values(cfg.manual), x => x); if ((f.direct === 'manual' || f.ind === 'manual') && Math.abs(mt - 100) > 0.01) toast('مجموع النسب اليدوية ' + fmt(mt) + '% — سيتم التوزيع بنسبها النسبية', 'warn');
      cfg.fixed = {}; Object.keys(f).filter(k => k.startsWith('fix_')).forEach(k => cfg.fixed[k.slice(4)] = f[k] === '1');
      cfg.map = {}; Object.keys(f).filter(k => k.startsWith('map_')).forEach(k => { const code = k.slice(4); const def = (() => { const o = cfg.map; cfg.map = {}; const d = pfCatOf(code); cfg.map = o; return d; })(); if (f[k] !== def) cfg.map[code] = f[k]; });
      PF_CACHE.clear(); logAct('تعديل توزيع المصروفات', 'تقرير الربح'); commit(); toast('تم حفظ إعدادات التوزيع ✓'); set({});
    };
    $('#pf-areset', root).onclick = () => { const c = pfCfg(); c.alloc = {}; c.manual = {}; c.fixed = {}; c.map = {}; ['hoursPerVisit', 'hi', 'lo', 'zakatPct', 'mat'].forEach(k => delete c[k]); PF_CACHE.clear(); commit(); toast('تم استرجاع الإعدادات الافتراضية'); set({}); };
  }
  const xf = $('#pf-actf', root);
  if (xf && canX('pf_alloc')) {
    const list = s => s.split(/[,،]/).map(x => x.trim()).filter(Boolean);
    const read = () => $$('tbody tr', xf).map(tr => { const g = n => $(`[name=${n}]`, tr).value.trim(); const i = +tr.dataset.i; const old = pfCfg().acts[i] || {}; return { id: old.id || 'a' + uid().slice(0, 6), name: g('n'), sector: g('s') === '1' ? 1 : 0, depts: list(g('d')), groups: list(g('g')), kinds: list(g('k')), kw: g('w'), proj: old.proj }; }).filter(a => a.name);
    xf.onsubmit = e => { e.preventDefault(); pfCfg().acts = read(); PF_CACHE.clear(); logAct('تعديل أنشطة تقرير الربح', ''); commit(); toast('تم حفظ الأنشطة ✓'); set({}); };
    $('#pf-aadd', root).onclick = () => { pfCfg().acts = read().concat([{ id: 'a' + uid().slice(0, 6), name: 'نشاط جديد', depts: [], groups: [] }]); set({}); };
    $('#pf-areset2', root).onclick = () => { pfCfg().acts = JSON.parse(JSON.stringify(PF_ACTS0)); PF_CACHE.clear(); commit(); set({}); };
    $$('.pf-adel', xf).forEach(b => b.onclick = () => { b.closest('tr').remove(); });
    $$('[name=d]', xf).forEach(i => i.setAttribute('list', 'pf-depts'));
  }
}

/* ---------- الطباعة والتصدير (مختصر / تفصيلي) ---------- */
function pfPaper(R, RP, RC, F, mode, cmp) {
  const P = R.P, PP = RP.P, NET = canX('pf_net');
  const fd = PF_FKEYS.filter(k => F[k]).map(k => ({ wh: 'المستودع', emp: 'الموظف', seller: 'البائع', cust: 'العميل', item: 'الصنف', grp: 'رقم الصنف', dept: 'المجموعة', proj: 'المشروع', pay: 'طريقة الدفع', itype: 'نوع بيان البيع', st: 'الحالة', act: 'النشاط' }[k] + ': ' + ({ wh: branchName(F.wh), emp: (emp(F.emp) || {}).name, seller: userName(F.seller), cust: (cust(F.cust) || {}).name, item: (item(F.item) || {}).name, proj: ((S.projects || []).find(p => p.id === F.proj) || {}).name, pay: PAY[F.pay], itype: PF_ITYPES[F.itype], st: PF_STATUS[F.st], act: (pfCfg().acts.find(a => a.id === F.act) || {}).name }[k] || F[k])));
  let b = metaGrid([['المنشأة', S.settings.company || 'شركة التضامن الأول للمفروشات والأثاث'], ['الفترة', F.from + ' ← ' + F.to], ['الفرع', F.b ? branchName(F.b) : 'كل الفروع'], ['المقارنة', cmp === 'yoy' ? 'نفس الفترة من السنة الماضية' : 'الفترة السابقة'], ['تاريخ الإصدار', today() + ' ' + nowTime()], ['حالة التقرير', RC.final ? 'مطابق للأستاذ' : 'غير نهائي — توجد فروقات'], ...(fd.length ? [['الفلاتر', fd.join(' · ')]] : [])]);
  const row = (t, k, neg, n) => ({ t, a: n && !NET ? null : (neg ? -P[k] : P[k]), b: n && !NET ? null : (neg ? -PP[k] : PP[k]), p: P.net && !(n && !NET) ? r2((neg ? -P[k] : P[k]) / P.net * 100) : null });
  const pl = [row('إجمالي المبيعات', 'gross'), row('الخصومات', 'disc', 1), row('مردودات المبيعات', 'ret', 1), row('صافي المبيعات', 'net'), row('تكلفة البضاعة المباعة', 'cogs', 1), row('تكاليف مباشرة', 'direct', 1), row('مجمل الربح', 'gp'),
    ...PF_CATS.filter(c => pfGrpOfCat(c) === 'op' && P.cats[c.k]).map(c => ({ t: '  ' + c.t, a: -P.cats[c.k], b: -(PP.cats[c.k] || 0), p: P.net ? r2(-P.cats[c.k] / P.net * 100) : null })),
    row('المصروفات التشغيلية', 'opex', 1), row('الربح التشغيلي', 'op', 0, 1), row('الإيرادات الأخرى', 'otherRev'), row('المصروفات الأخرى', 'otherExp', 1), row('الربح قبل الزكاة والضريبة', 'pbt', 0, 1), row('الزكاة وضريبة الدخل', 'zakat', 1, 1), row('صافي الربح النهائي', 'np', 0, 1)];
  b += kpis([{ t: 'صافي المبيعات', v: money(P.net) }, { t: 'مجمل الربح', v: money(P.gp), s: 'الهامش ' + pct(P.gpm) }, { t: 'المصروفات التشغيلية', v: money(P.opex) }, ...(NET ? [{ t: 'صافي الربح', v: money(P.np), s: 'الهامش ' + pct(P.npm) }] : [])]);
  b += '<h3>قائمة الدخل</h3>' + table([{ k: 't', t: 'البند' }, { k: 'a', t: 'الفترة الحالية', f: 'money' }, { k: 'p', t: '% من الصافي', f: 'pct' }, { k: 'b', t: 'الفترة المقارنة', f: 'money' }], pl);
  if (mode === 'd') {
    const T = (id, title, perm) => PFT[id] && (!perm || canX(perm)) ? `<h3>${esc(title)}</h3>` + pfPlain(PFT[id].cols, PFT[id].view || PFT[id].rows) : '';
    // نبني الجداول التفصيلية من نفس المحرك (بغض النظر عن التبويب المفتوح)
    if (canX('pf_cost')) {
      const items = pfAgg(R.lines, l => l.itemId, l => ({ code: l.code, name: l.name })).sort(by(o => -o.net));
      b += '<h3>ربحية الأصناف</h3>' + table([{ k: 'code', t: 'الكود' }, { k: 'name', t: 'الصنف' }, { k: 'qty', t: 'الكمية', f: 'num' }, { k: 'net', t: 'صافي المبيعات', f: 'money' }, { k: 'cost', t: 'التكلفة', f: 'money' }, { k: 'gp', t: 'مجمل الربح', f: 'money' }, { k: 'gpm', t: 'الهامش', f: 'pct' }, { k: 'aInd', t: 'غير مباشرة', f: 'money' }, { k: 'np', t: 'صافي الربح', f: 'money', v: r => NET ? r.np : null }], items, { total: { net: r2(sum(items, 'net')), cost: r2(sum(items, 'cost')), gp: r2(sum(items, 'gp')), aInd: r2(sum(items, 'aInd')), np: NET ? r2(sum(items, 'np')) : null } });
      const invs = pfAgg(R.lines, l => l.inv.id, l => ({ no: l.inv.no, date: l.inv.date, c: partnerName(l.inv) })).sort(by(o => o.date));
      b += '<h3>ربحية بيانات البيع</h3>' + table([{ k: 'no', t: 'بيان البيع' }, { k: 'date', t: 'التاريخ' }, { k: 'c', t: 'العميل' }, { k: 'net', t: 'الصافي', f: 'money' }, { k: 'cost', t: 'التكلفة', f: 'money' }, { k: 'aComm', t: 'العمولة', f: 'money' }, { k: 'gp', t: 'الربح الإجمالي', f: 'money' }, { k: 'gpm', t: 'الهامش', f: 'pct' }, { k: 'np', t: 'بعد المصروفات', f: 'money', v: r => NET ? r.np : null }], invs);
    }
    if (canX('pf_exp')) { const E = pfExpenses(R, F).filter(r => r.v || r.bud); b += '<h3>المصروفات</h3>' + table([{ k: 't', t: 'الفئة' }, { k: 'v', t: 'الفعلي', f: 'money' }, { k: 'bud', t: 'المعتمد', f: 'money' }, { k: 'diff', t: 'الفرق', f: 'money' }, { k: 'sp', t: '% من المبيعات', f: 'pct' }, { k: 'pm', t: 'الشهر السابق', f: 'money' }, { k: 'ly', t: 'السنة الماضية', f: 'money' }], E, { total: { v: r2(sum(E, 'v')), bud: r2(sum(E, 'bud')) } }); }
    const acts = pfAgg(R.lines, l => l.act).map(o => ({ ...o, name: (pfCfg().acts.find(a => a.id === o.key) || {}).name || 'غير مصنّف' }));
    b += '<h3>ربحية الأنشطة</h3>' + table([{ k: 'name', t: 'النشاط' }, { k: 'net', t: 'صافي المبيعات', f: 'money' }, { k: 'gp', t: 'مجمل الربح', f: 'money' }, { k: 'gpm', t: 'الهامش', f: 'pct' }, { k: 'np', t: 'صافي الربح', f: 'money', v: r => NET ? r.np : null }], acts);
    if (NET) { const B = pfBreakEven(R.PL); b += '<h3>نقطة التعادل</h3>' + metaGrid([['التكاليف الثابتة', money(B.fixed)], ['التكاليف المتغيرة', money(B.variable)], ['هامش المساهمة', money(B.cm)], ['نسبة هامش المساهمة', pct(B.cmr)], ['مبيعات التعادل', B.be == null ? '—' : money(B.be)], ['الفعلية', money(B.actual)], ['التجاوز / النقص', B.gap == null ? '—' : money(B.gap)]]); }
    b += '<h3>المراجعة والمطابقة</h3>' + table([{ k: 't', t: 'البند' }, { k: 'a', t: 'التقرير', f: 'money' }, { k: 'b', t: 'الأستاذ', f: 'money' }, { k: 'diff', t: 'الفرق', f: 'money' }, { k: 's', t: 'الحالة', v: r => r.st === 'ok' ? 'مطابق' : 'فرق' }], RC.checks);
    if (RC.issues.length) b += `<ul class="small">${RC.issues.map(i => `<li>${esc(i.t)}</li>`).join('')}</ul>`;
    void T;
  }
  return paper('تقرير الربح الفعلي ' + (mode === 'd' ? 'التفصيلي' : 'المختصر'), b, { kind: 'تقرير مالي', sub: F.from + ' ← ' + F.to, sigs: [{ role: 'المحاسب' }, { role: 'المدير المالي' }, { role: 'المدير العام' }] });
}
