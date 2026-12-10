/* =====================================================================
   التحليلات — صفحة تحليل تفاعلية بأسلوب لوحات BI
   - شرائح (Slicers) في صف واحد: الفترة، الفرع، المجموعة، رقم الصنف، البائع
   - بطاقات مؤشرات مع المقارنة بالفترة السابقة
   - رسوم SVG خفيفة (بدون مكتبات): اتجاه زمني، أعمدة، خريطة حرارية للأيام والساعات
   - الضغط على أي عمود يفلتر الصفحة كلها (Cross-filter)، ورقم الصنف ينزل لألوانه (Drill-down)
   - عرض جدول لكل رسم، والتكلفة والربح للمخوّلين فقط
   ===================================================================== */
const AZ_PAL = ['#257de0', '#f47230', '#00b894', '#f2a600', '#ee7fac', '#008a17', '#6a4ce2', '#ec4647'];
const AZ_P = { d30: '٣٠ يوم', month: 'هذا الشهر', lmonth: 'الشهر الماضي', q: '٩٠ يوم', year: 'هذه السنة', y12: '١٢ شهر' };
function azRange(p, q) {
  const t = today(), m0 = monthOf(t) + '-01';
  if (q.get('from') && q.get('to')) return { from: q.get('from'), to: q.get('to') };
  if (p === 'd30') return { from: addDays(t, -29), to: t };
  if (p === 'lmonth') { const e = addDays(m0, -1); return { from: monthOf(e) + '-01', to: e }; }
  if (p === 'q') return { from: addDays(t, -89), to: t };
  if (p === 'year') return { from: yearOf(t) + '-01-01', to: t };
  if (p === 'y12') { const d = new Date(m0); d.setMonth(d.getMonth() - 11); return { from: d.toISOString().slice(0, 10), to: t }; }
  return { from: m0, to: t };
}
/** لون ثابت لكل مجموعة حسب ترتيبها (اللون يتبع الكيان لا الترتيب) */
const azDeptColor = d => { const i = DEPTS.indexOf(d); return i >= 0 && i < AZ_PAL.length ? AZ_PAL[i] : '#8a948c'; };
function azBars(rows, o = {}) {
  if (!rows.length) return '<p class="muted small az-empty">لا توجد بيانات للفلاتر الحالية.</p>';
  const mx = Math.max(...rows.map(r => Math.abs(r.v)), 1), sel = o.sel || '';
  return `<div class="azb">${rows.map(r => `<button type="button" class="azb-r ${sel && sel === r.id ? 'on' : sel ? 'dim' : ''}" data-f="${esc(o.key || '')}" data-v="${esc(r.id)}" data-tip="${esc(r.k)}|${esc(money(r.v))}${r.sub ? '|' + esc(r.sub) : ''}">
    <span class="azb-k">${o.dot ? `<i style="background:${r.c || AZ_PAL[0]}"></i>` : ''}${esc(r.k)}</span><span class="azb-t"><i style="width:${Math.max(1.5, Math.abs(r.v) / mx * 100).toFixed(1)}%;background:${r.c || 'var(--g)'}"></i></span><b>${esc(short(r.v))}</b></button>`).join('')}</div>`;
}
/** اتجاه زمني: الحالية خط متصل + السابقة متقطعة، مع خط تتبع وتلميح */
function azLine(cur, prev, labels) {
  const W = 1000, H = 240, n = cur.length, mx = Math.max(1, ...cur, ...prev) * 1.12;
  const x = i => (n < 2 ? W / 2 : i * W / (n - 1)), y = v => H * (1 - v / mx);
  const path = a => a.map((v, i) => (i ? 'L' : 'M') + x(i).toFixed(1) + ' ' + y(v).toFixed(1)).join('');
  const top = mx / 1.12, lv = [0, .25, .5, .75, 1].map(k => top * k);
  const grid = lv.map(v => `<line x1="0" x2="${W}" y1="${y(v).toFixed(1)}" y2="${y(v).toFixed(1)}" class="gl"/>`).join('');
  const yl = lv.map(v => `<span style="top:${(y(v) / H * 100).toFixed(2)}%">${esc(short(v))}</span>`).join('');
  const step = Math.ceil(n / 8), xl = labels.map((l, i) => i % step === 0 || i === n - 1 ? `<span style="left:${(x(i) / W * 100).toFixed(2)}%">${esc(l)}</span>` : '').join('');
  const hits = cur.map((v, i) => `<rect x="${(x(i) - W / Math.max(n, 1) / 2).toFixed(1)}" y="0" width="${(W / Math.max(n, 1)).toFixed(1)}" height="${H}" class="hit" data-i="${i}" data-tip="${esc(labels[i])}|${esc(money(v))}|السابقة: ${esc(money(prev[i] || 0))}"/>`).join('');
  return `<div class="dchart az-line"><div class="dplot"><svg class="dline" viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" role="img" aria-label="اتجاه المبيعات">${grid}<path d="${path(cur)} L${x(n - 1)} ${H} L${x(0)} ${H}Z" class="area"/><path d="${path(prev)}" class="prev"/><path d="${path(cur)}" class="cur"/><line class="az-x" x1="0" x2="0" y1="0" y2="${H}" style="display:none"/>${hits}</svg><div class="yl">${yl}</div></div><div class="xl">${xl}</div></div>`;
}
/** خريطة حرارية: أيام الأسبوع × ساعات العمل (درجات لون واحد) */
function azHeat(cells) {
  const days = ['السبت', 'الأحد', 'الإثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة'], hrs = Array.from({ length: 15 }, (_, i) => i + 9);
  const mx = Math.max(1, ...Object.values(cells)), sh = ['#eef6ee', '#cfe8d0', '#a3d3a6', '#6fb874', '#3d9a44', '#13791b', '#07560b'];
  const c = v => v ? sh[Math.min(sh.length - 1, 1 + Math.floor(v / mx * (sh.length - 1.001)))] : '#f6f8f6';
  return `<div class="azh"><div></div>${hrs.map(h => `<span class="azh-h">${h > 12 ? h - 12 : h}${h >= 12 ? 'م' : 'ص'}</span>`).join('')}
    ${days.map((d, di) => `<span class="azh-d">${d}</span>${hrs.map(h => { const v = cells[di + ':' + h] || 0; return `<i style="background:${c(v)}" data-tip="${d} ${h > 12 ? h - 12 : h}${h >= 12 ? ' م' : ' ص'}|${esc(money(v))}"></i>`; }).join('')}`).join('')}</div>
    <div class="azh-lg"><span>أقل</span>${sh.map(x => `<i style="background:${x}"></i>`).join('')}<span>أكثر</span></div>`;
}
route('analytics', () => {
  guard('reports'); setTitle('التحليلات');
  const q = CUR.q, bs = myBranches(), cost = canCost();
  const per = q.get('p') || 'month', R0 = azRange(per, q), n = daysBetween(R0.from, R0.to) + 1;
  const PR = { from: addDays(R0.from, -n), to: addDays(R0.from, -1) };
  let B = q.get('b') || ''; if (B && !bs.some(b => b.id === B)) B = '';
  const D = q.get('dept') || '', G = q.get('prod') || '', SL = q.get('seller') || '';
  const F0 = f => ({ from: f.from, to: f.to, b: B, prod: G });
  const keep = l => (!D || l.dept === D) && (!SL || l.seller === SL) && (B || bs.some(b => b.id === l.branch));
  const ls = saleLines(F0(R0)).filter(keep), pls = saleLines(F0(PR)).filter(keep);
  const rs = retLines(F0(R0)).filter(l => (!D || (item(l.itemId) || {}).dept === D) && (B || bs.some(b => b.id === l.branch)));
  const T = r2(sum(ls, 'total')), PT = r2(sum(pls, 'total')), RT = r2(sum(rs, 'total')), NET = r2(sum(ls, 'net') - sum(rs, 'net'));
  const inv = new Set(ls.map(l => l.no)).size, pinv = new Set(pls.map(l => l.no)).size;
  const gp = r2(sum(ls, 'net') - sum(ls, 'cost') - (sum(rs, 'net') - sum(rs, 'cost'))), pgp = r2(sum(pls, 'net') - sum(pls, 'cost'));
  const mq = r3(sum(ls.filter(l => /م طولي|متر/.test(l.unit || '')), 'qty')), pq = r3(sum(ls.filter(l => costBasis(item(l.itemId) || {}).k === 'm2'), l => l.qty * (costBasis(item(l.itemId)).f || 0)));
  const link = o => { const p = new URLSearchParams(CUR.q); p.delete('r'); for (const [k, v] of Object.entries(o)) v ? p.set(k, v) : p.delete(k); return '#/analytics?' + p; };
  const chip = (k, t) => `<span class="az-chip">${esc(t)} <a href="${link({ [k]: '' })}" title="إزالة">✕</a></span>`;
  const act = [B && chip('b', branchName(B)), D && chip('dept', D), G && chip('prod', 'رقم الصنف ' + G + ' ' + prodName(G)), SL && chip('seller', userName(SL))].filter(Boolean);
  // ---------- الاتجاه ----------
  const monthly = n > 62, keyOf = d => monthly ? d.slice(0, 7) : d;
  const keys = []; if (monthly) { const d = new Date(R0.from.slice(0, 7) + '-01'); while (d.toISOString().slice(0, 7) <= R0.to.slice(0, 7)) { keys.push(d.toISOString().slice(0, 7)); d.setMonth(d.getMonth() + 1); } } else for (let i = 0; i < n; i++) keys.push(addDays(R0.from, i));
  const agT = (a, shift) => { const m = {}; for (const l of a) { let k = l.date; if (shift) k = monthly ? null : addDays(k, n); if (monthly && shift) { const d = new Date(l.date.slice(0, 7) + '-01'); d.setMonth(d.getMonth() + Math.round(n / 30.4)); k = d.toISOString().slice(0, 7); } m[keyOf(k)] = (m[keyOf(k)] || 0) + l.total; } return keys.map(k => r2(m[k] || 0)); };
  const lab = keys.map(k => monthly ? MONTHS[+k.slice(5) - 1].slice(0, 3) + ' ' + k.slice(2, 4) : k.slice(5));
  // ---------- التجميعات ----------
  const agg2 = (a, kf, lf, cf) => { const m = {}; for (const l of a) { const k = kf(l); if (!k) continue; (m[k] || (m[k] = { id: k, k: lf(l), v: 0, q: 0, gp: 0, c: cf ? cf(l) : '' })); m[k].v += l.total; m[k].q += l.qty; m[k].gp += l.net - l.cost; } return Object.values(m).map(r => ({ ...r, v: r2(r.v), q: r3(r.q), gp: r2(r.gp), sub: cost && r.v ? 'هامش ' + pct((r.gp / (r.v / 1.15)) * 100) : '' })).sort(by(r => r.v, true)); };
  const byDept = agg2(ls, l => l.dept, l => l.dept);
  const byBr = agg2(ls, l => l.branch, l => branchName(l.branch));
  const bySel = agg2(ls, l => l.seller, l => userName(l.seller) || '—').slice(0, 10);
  const byProd = G ? agg2(ls, l => l.itemId, l => varOf(item(l.itemId)) + ' — ' + (item(l.itemId) || {}).name).slice(0, 12) : agg2(ls, l => prodOf(item(l.itemId)), l => prodOf(item(l.itemId)) + ' ' + prodName(prodOf(item(l.itemId)))).slice(0, 12);
  const heat = {}; for (const l of ls) { const wd = (new Date(l.date + 'T12:00:00').getDay() + 1) % 7, h = parseInt(String(l.hour || '').slice(0, 2), 10); if (h >= 9 && h <= 23) heat[wd + ':' + h] = (heat[wd + ':' + h] || 0) + l.total; }
  const ks = [dkpi('المبيعات (شامل الضريبة)', money(T), { d: delta(T, PT), cls: 'hero' }), dkpi('صافي بعد المرتجعات (قبل الضريبة)', money(NET), { s: 'مرتجعات ' + money(RT) }), dkpi('عدد بيانات البيع', inv, { d: delta(inv, pinv) }), dkpi('متوسط بيان البيع', money(inv ? T / inv : 0), { d: delta(inv ? T / inv : 0, pinv ? PT / pinv : 0) }), dkpi('أمتار طولية مباعة', fmtQ(mq) + ' م'), dkpi('أمتار مربعة (قطع)', fmtQ(pq) + ' م²'),
    ...(cost ? [dkpi('مجمل الربح', money(gp), { d: delta(gp, pgp), s: 'الهامش ' + pct(NET ? gp / NET * 100 : 0), cls: gp >= 0 ? 'ok' : 'bad' })] : [])];
  const card = (id, title, body, o = {}) => `<div class="card az-c ${o.cls || ''}" id="az-${id}"><div class="az-ch"><h3>${title}</h3><div class="az-tools">${o.hint ? `<small class="muted">${o.hint}</small>` : ''}${o.tbl ? `<button type="button" class="btn sm az-tv" data-t="${id}" title="عرض كجدول">▦ جدول</button>` : ''}</div></div><div class="az-body">${body}</div>${o.tbl ? `<div class="az-tbl" hidden>${o.tbl}</div>` : ''}</div>`;
  const tblOf = (rows, kt) => table([{ k: 'k', t: kt }, { k: 'v', t: 'المبيعات', f: 'money' }, { k: 'q', t: 'الكمية', f: 'num' }, ...(cost ? [{ k: 'gp', t: 'مجمل الربح', f: 'money' }] : []), { k: 's', t: 'النسبة', f: 'pct', v: r => T ? r.v / T * 100 : 0 }], rows);
  const sellers = [...new Set(saleLines({ from: R0.from, to: R0.to }).map(l => l.seller).filter(Boolean))];
  view().innerHTML = `<div class="az">${biNav('sales')}
    <div class="az-sl card"><div class="chips">${Object.entries(AZ_P).map(([k, v]) => `<a class="chip ${k === per && !q.get('from') ? 'on' : ''}" href="${link({ p: k, from: '', to: '' })}">${v}</a>`).join('')}</div>
      <div class="az-f"><label>من <input type="date" id="az-from" value="${esc(R0.from)}"></label><label>إلى <input type="date" id="az-to" value="${esc(R0.to)}"></label>
      <select id="az-b">${bs.length > 1 ? opt('', 'كل الفروع', B) : ''}${bs.map(b => opt(b.id, b.name, B)).join('')}</select>
      <select id="az-d">${opt('', 'كل المجموعات', D)}${DEPTS.map(d => opt(d, d, D)).join('')}</select>
      <input id="az-g" list="az-gl" dir="ltr" placeholder="رقم الصنف" value="${esc(G)}"><datalist id="az-gl">${Object.keys(prodIndex()).filter(g => !D || (prodItems(g)[0] || {}).dept === D).sort().map(g => `<option value="${g}">${esc(prodName(g))}</option>`).join('')}</datalist>
      <select id="az-s">${opt('', 'كل البائعين', SL)}${sellers.map(s => opt(s, userName(s) || s, SL)).join('')}</select></div>
      ${act.length ? `<div class="az-act"><span class="muted small">الفلاتر:</span>${act.join('')}<a class="small" href="#/analytics?p=${per}">مسح الكل</a></div>` : '<div class="az-act muted small">اضغط على أي عمود في الرسوم لفلترة الصفحة كلها.</div>'}</div>
    <div class="kpis dash-k az-k">${ks.join('')}</div>
    <div class="dgrid g21">${card('trend', 'اتجاه المبيعات ' + (monthly ? 'الشهري' : 'اليومي'), `<div class="ch-h"><span></span><span class="lg"><i class="cur"></i>الفترة الحالية <i class="prev"></i>الفترة السابقة</span></div>` + azLine(agT(ls), agT(pls, 1), lab), { tbl: table([{ k: 'k', t: monthly ? 'الشهر' : 'اليوم' }, { k: 'v', t: 'المبيعات', f: 'money' }, { k: 'p', t: 'السابقة', f: 'money' }], keys.map((k, i) => ({ k: lab[i], v: agT(ls)[i], p: agT(pls, 1)[i] }))) })}
      ${card('dept', 'حسب المجموعة', azBars(byDept, { key: 'dept', sel: D }), { tbl: tblOf(byDept, 'المجموعة') })}</div>
    <div class="dgrid g3">${card('prod', G ? 'ألوان/مقاسات ' + esc(G) + ' <a class="small" href="#/product?g=' + esc(G) + '">بطاقة الصنف</a>' : 'أعلى أرقام الأصناف', azBars(byProd, { key: G ? '' : 'prod', sel: G }), { tbl: tblOf(byProd, G ? 'اللون/المقاس' : 'رقم الصنف'), hint: G ? '' : 'اضغط للنزول للألوان' })}
      ${card('br', 'حسب الفرع', azBars(byBr, { key: 'b', sel: B }), { tbl: tblOf(byBr, 'الفرع') })}
      ${card('sel', 'حسب البائع', azBars(bySel, { key: 'seller', sel: SL }), { tbl: tblOf(bySel, 'البائع') })}</div>
    <div class="dgrid g21">${card('heat', 'أوقات الذروة <small class="muted">المبيعات حسب اليوم والساعة</small>', azHeat(heat))}
      ${card('ret', 'المرتجعات', rs.length ? azBars(agg2(rs.map(l => ({ ...l, dept: (item(l.itemId) || {}).dept, seller: '', total: l.total })), l => l.reason || 'بدون سبب', l => l.reason || 'بدون سبب').slice(0, 8), {}) + `<p class="small muted">نسبة المرتجع من المبيعات: <b>${pct(T ? RT / T * 100 : 0)}</b></p>` : '<p class="muted small az-empty">لا توجد مرتجعات 👍</p>')}</div>
  </div><div id="az-tip" class="az-tip" hidden></div>`;
  // ---------- التفاعل ----------
  const set = o => go(link(o));
  $('#az-from').onchange = $('#az-to').onchange = () => set({ from: $('#az-from').value, to: $('#az-to').value });
  $('#az-b').onchange = e => set({ b: e.target.value }); $('#az-d').onchange = e => set({ dept: e.target.value, prod: '' }); $('#az-s').onchange = e => set({ seller: e.target.value });
  $('#az-g').onchange = e => { const v = e.target.value.trim(); if (!v || prodItems(v).length) set({ prod: v }); else toast('رقم الصنف غير موجود', 'warn'); };
  $$('.azb-r', view()).forEach(b => b.onclick = () => { const k = b.dataset.f; if (!k) return; set({ [k]: (k === 'b' ? B : k === 'dept' ? D : k === 'prod' ? G : SL) === b.dataset.v ? '' : b.dataset.v }); });
  $$('.az-tv', view()).forEach(b => b.onclick = () => { const c = b.closest('.az-c'), t = $('.az-tbl', c), on = t.hidden; t.hidden = !on; $('.az-body', c).hidden = on; b.classList.toggle('primary', on); });
  const tip = $('#az-tip'), az = $('.az', view());
  az.addEventListener('mousemove', e => {
    const el = e.target.closest('[data-tip]'); if (!el) { tip.hidden = true; const xl = $('.az-x', az); if (xl) xl.style.display = 'none'; return; }
    const [a, b2, c] = el.dataset.tip.split('|'); tip.innerHTML = `<b>${esc(a)}</b><span>${esc(b2)}</span>${c ? `<small>${esc(c)}</small>` : ''}`; tip.hidden = false;
    const w = tip.offsetWidth, x = Math.min(window.innerWidth - w - 8, Math.max(8, e.clientX - w / 2)); tip.style.left = x + 'px'; tip.style.top = (e.clientY - tip.offsetHeight - 12) + 'px';
    if (el.classList.contains('hit')) { const xl = $('.az-x', az), r = el; const cx = +r.getAttribute('x') + +r.getAttribute('width') / 2; xl.setAttribute('x1', cx); xl.setAttribute('x2', cx); xl.style.display = ''; }
  });
  az.addEventListener('mouseleave', () => { tip.hidden = true; });
  $('#bi-exp').onclick = () => biExport(az, 'لوحة المبيعات — ' + R0.from + ' ← ' + R0.to);
});
