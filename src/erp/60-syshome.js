/* =====================================================================
   صفحة الأنظمة (#/systems): رأس ترحيبي + بحث شامل (شاشات/تقارير/أصناف)
   + فلترة حسب المجموعة + كروت تفاعلية بأرقام حيّة من البيانات واختصارات سريعة.
   كل رقم من البيانات الفعلية؛ المؤشر اللي ما له بيانات ما يظهر،
   والمبالغ الحساسة حسب الصلاحية (التكلفة canCost، المالية حسب وحدة النظام).
   ===================================================================== */
const SH_GROUPS = [
  ['sell', '🛒', 'البيع والعملاء', ['sales', 'crm', 'pos', 'commissions']],
  ['stock', '📦', 'المخزون والمشتريات', ['purchases', 'inventory', 'count', 'promos']],
  ['fin', '💼', 'المالية', ['gl', 'treasury', 'assets']],
  ['org', '👥', 'الموارد والإدارة', ['hr', 'projects', 'forms', 'bi', 'admin']]
];
const shDays = n => { const out = []; for (let i = n - 1; i >= 0; i--) out.push(addDays(today(), -i)); return out; };
/** سلسلة يومية لآخر n يوم من المستندات */
function shDaily(types, n, val) {
  const ds = shDays(n), m = Object.fromEntries(ds.map(d => [d, 0])), from = ds[0];
  for (const d of S.docs) if (types.includes(d.type) && live(d) && d.date >= from && d.date in m) m[d.date] += val(d);
  return ds.map(d => r2(m[d]));
}
const shSalesDay = d => docTotals(d).total;
const shPct = (a, b) => b > 0 ? Math.round((a - b) / b * 100) : null;
const shTrend = (p, txt) => p == null ? null : [(p >= 0 ? '▲ ' : '▼ ') + Math.abs(p) + '% ' + txt, p >= 0 ? '' : 'dn'];
const shUnderMin = () => S.items.filter(i => i.active !== false && isStock(i) && num(i.minQty) > 0 && stockQty(i.id) < num(i.minQty)).length;
const shMoney = x => `${fmt(x, 0)} <u>ر.س</u>`;
const shN = x => fmt(x, 0);

/** نموذج الكرت لكل نظام: { l, v, sub:[نص,صنف], chips:[[نص,صنف]], badge, spark:{line|bars|ring} } */
const SH_CARD = {
  sales: () => {
    const m0 = sysMonth(), t = today(), dd = +t.slice(8), pm = addMonths(m0, -1), pmEnd = addDays(pm, dd - 1);
    const mon = sysSales(m0, t), prev = sysSales(pm, pmEnd < m0 ? pmEnd : addDays(m0, -1));
    const nToday = docsOf('inv', d => live(d) && d.date === t).length, due = docsOf('inv', d => live(d) && invDue(d) > 0.01).length;
    return { l: 'مبيعات الشهر', v: shMoney(mon), sub: shTrend(shPct(mon, prev), 'عن نفس الفترة من الشهر الماضي'), spark: { line: shDaily(['inv'], 14, shSalesDay) },
      chips: [['📄 ' + shN(nToday) + ' فاتورة اليوم', ''], ...(due ? [['⏳ ' + shN(due) + ' فاتورة عليها متبقي', 'w']] : [])] };
  },
  crm: () => {
    const cs = S.customers.filter(c => !c.cash && !c.mergedInto && crmVisible(c)), m0 = sysMonth();
    const nw = cs.filter(c => String(c.createdAt || '').slice(0, 10) >= m0).length, k = crmRetentionKpis();
    const open = (S.crmTickets || []).filter(t => !['resolved', 'closed'].includes(t.status)).length;
    return { l: 'العملاء', v: shN(cs.length), sub: nw ? ['▲ ' + shN(nw) + ' عميل جديد هذا الشهر', ''] : null, badge: open ? open + ' شكوى مفتوحة' : '',
      chips: [...(k.retention != null ? [['🔁 الاحتفاظ ' + fmt(k.retention, 0) + '%', '']] : []), ...(open ? [['🛠 ' + shN(open) + ' شكاوى مفتوحة', 'r']] : [])] };
  },
  pos: () => {
    const t = today(), open = S.shifts.filter(s => s.status === 'open'), n = docsOf('inv', d => live(d) && d.date === t).length;
    return { l: 'مبيعات اليوم', v: shMoney(sysSales(t, t)), sub: [shN(n) + ' عملية بيع اليوم', ''], badge: open.length ? (open.length > 1 ? open.length + ' ورديات مفتوحة' : 'وردية مفتوحة') : '', spark: { line: shDaily(['inv'], 14, shSalesDay) },
      chips: open.slice(0, 2).map(s => ['🟢 ' + ((S.users.find(x => x.id === s.cashierId) || {}).name || 'وردية مفتوحة'), '']) };
  },
  commissions: () => {
    const t = today(), ts = (S.targets || []).filter(x => x.from <= t && x.to >= t);
    if (!ts.length) return { l: 'أهداف فعّالة', v: '0', chips: [['لا توجد أهداف للفترة الحالية', '']] };
    const ps = ts.map(x => sysSafe(() => targetAch(x, t).pct)).filter(x => typeof x === 'number'), av = ps.length ? Math.round(sum(ps, x => x) / ps.length * (Math.max(...ps) <= 1.5 ? 100 : 1)) : null;
    return { l: 'متوسط تحقيق الأهداف', v: av == null ? '—' : av + '%', spark: av == null ? null : { ring: Math.min(100, av) }, chips: [['🎯 ' + shN(ts.length) + ' هدف فعّال', '']] };
  },
  purchases: () => {
    const due = sum(S.suppliers, s => Math.max(0, suppBalance(s.id))), po = docsOf('po', d => ['confirmed', 'sent', 'approved'].includes(d.status)).length;
    return { l: 'مستحق للموردين', v: shMoney(due), sub: po ? [shN(po) + ' أوامر شراء مفتوحة', 'w'] : null, spark: { line: shDaily(['bill'], 14, d => docTotals(d).total) },
      chips: [['🧾 مشتريات الشهر ' + fmt(sum(docsOf('bill', d => live(d) && d.date >= sysMonth()), d => docTotals(d).total), 0), '']] };
  },
  inventory: () => {
    const act = S.items.filter(i => i.active !== false && isStock(i)), zero = act.filter(i => stockQty(i.id) <= 0).length, um = shUnderMin(), rl = S.rolls.filter(r => rollRemaining(r.id) > 0).length;
    const val = canCost() ? { l: 'قيمة المخزون', v: shMoney(accBalance('114', { prefix: true })) } : { l: 'أصناف نشطة', v: shN(act.length) };
    return { ...val, sub: zero ? [shN(zero) + ' صنف بلا رصيد', 'dn'] : null, badge: um ? um + ' تحت حد الطلب' : '',
      chips: [['🧵 ' + shN(rl) + ' رول', ''], ...(um ? [['⚠ ' + shN(um) + ' تحت حد الطلب', 'w']] : [])] };
  },
  count: () => {
    const cs = S.counts || [], open = cs.filter(c => c.status !== 'posted' && c.status !== 'cancelled').length, last = cs.filter(c => c.status === 'posted').slice(-1)[0];
    const at = last && String(last.postedAt || last.createdAt || '').slice(0, 10), ago = at ? daysBetween(at, today()) : null;
    return { l: 'آخر جرد معتمد', v: ago == null ? 'لا يوجد' : ago === 0 ? 'اليوم' : 'قبل ' + shN(ago) + ' يوم', badge: open ? open + ' جلسة مفتوحة' : '',
      chips: [...(open ? [['📋 ' + shN(open) + ' جلسات جرد مفتوحة', 'w']] : []), ['⚖ تسويات الشهر ' + shN(docsOf('adj', d => live(d) && d.date >= sysMonth()).length), '']] };
  },
  gl: () => {
    const c = checkBalanced();
    return { l: 'ميزان المراجعة', v: c.tbOk ? '✔ متوازن' : '✖ غير متوازن', sub: [c.bsOk ? 'الميزانية متوازنة' : 'الميزانية غير متوازنة', c.bsOk ? '' : 'dn'], badge: c.tbOk && c.bsOk ? '' : 'يحتاج مراجعة',
      chips: [['📒 ' + shN(S.journals.filter(j => j.date >= sysMonth()).length) + ' قيد هذا الشهر', '']] };
  },
  treasury: () => {
    const cash = accBalance('111', { prefix: true }) + accBalance('112', { prefix: true }), m0 = sysMonth();
    return { l: 'النقدية والبنوك', v: shMoney(cash), spark: { line: shDaily(['rv'], 14, d => num(d.amount)) },
      chips: [['⬇ قبض الشهر ' + fmt(sum(docsOf('rv', d => live(d) && d.date >= m0), d => num(d.amount)), 0), ''], ['⬆ صرف الشهر ' + fmt(sum(docsOf('pv', d => live(d) && d.date >= m0), d => num(d.amount)), 0), '']] };
  },
  forms: () => { const p = typeof pendingForMe === 'function' ? pendingForMe().length : 0; return { l: 'بانتظار اعتمادك', v: shN(p), badge: p ? p + ' بانتظارك' : '', chips: [] }; }
};
/** الكرت العام من مؤشرات النظام نفسها (للأنظمة اللي ما لها نموذج خاص أو عند الخطأ) */
function shGeneric(s) {
  const k = sysSafe(() => s.kpis()); if (!Array.isArray(k) || !k.length) return { l: '', v: '', chips: [] };
  return { l: k[0][0], v: esc(String(k[0][1])), chips: k.slice(1, 3).map(([a, b]) => [a + ': ' + b, '']) };
}
function shCardData(s) { const f = SH_CARD[s.id]; if (f) { try { return f(); } catch (e) { console.warn('systems card', s.id, e); } } return shGeneric(s); }

function shSpark(sp, c) {
  if (!sp) return '';
  if (sp.ring != null) { const L = 2 * Math.PI * 15, v = Math.max(0, Math.min(100, sp.ring)); return `<svg class="sh-sp" viewBox="0 0 96 40" aria-hidden="true"><circle cx="76" cy="20" r="15" fill="none" stroke="color-mix(in srgb,${c} 18%,#fff)" stroke-width="5"/><circle cx="76" cy="20" r="15" fill="none" stroke="${c}" stroke-width="5" stroke-linecap="round" stroke-dasharray="${r2(L * v / 100)} ${r2(L)}" transform="rotate(-90 76 20)"/></svg>`; }
  const vs = sp.line || []; if (!vs.some(x => x)) return '';
  const mx = Math.max(...vs), mn = Math.min(0, ...vs), n = vs.length - 1 || 1, W = 96, H = 40;
  const pts = vs.map((v, i) => [r2(2 + i * (W - 4) / n), r2(H - 4 - (v - mn) / ((mx - mn) || 1) * (H - 10))]);
  const d = pts.map(p => p.join(',')).join(' ');
  return `<svg class="sh-sp" viewBox="0 0 ${W} ${H}" aria-hidden="true"><defs><linearGradient id="shg-${c.slice(1)}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${c}" stop-opacity=".25"/><stop offset="1" stop-color="${c}" stop-opacity="0"/></linearGradient></defs><polygon fill="url(#shg-${c.slice(1)})" points="2,${H} ${d} ${W - 2},${H}"/><polyline fill="none" stroke="${c}" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" points="${d}"/><circle cx="${pts[pts.length - 1][0]}" cy="${pts[pts.length - 1][1]}" r="3" fill="${c}"/></svg>`;
}
/** اختصارات الكرت: أول مدخلين + أول عملية + التقارير */
function shQuick(s) {
  const inp = sysItems(s, 'input'), ops = sysItems(s, 'ops'), set = sysItems(s, 'setup'), out = [];
  inp.slice(0, 2).forEach(x => out.push([x[0], x[1], x[2]])); (ops[0] || set[0]) && out.push([(ops[0] || set[0])[0], (ops[0] || set[0])[1], (ops[0] || set[0])[2]]);
  if (sysReports(s).length) out.push(['#/sys/' + s.id + '?t=reps', '📊', 'تقارير النظام']);
  while (out.length < 4 && set[out.length]) out.push(set[out.length]);
  return out.slice(0, 4);
}
function shCard(s) {
  const d = shCardData(s), nr = sysSafe(() => sysReports(s).length), ns = SYS_SEC.filter(([k]) => sysItems(s, k).length).length, nsc = sum(SYS_SEC, ([k]) => sysItems(s, k).length);
  const q = shQuick(s);
  return `<div class="shc" style="--c:${s.c}" data-href="#/sys/${s.id}" data-sys="${s.id}" data-t="${esc(s.t + ' ' + s.desc)}" tabindex="0" role="link" aria-label="${esc(s.t)}">
    ${d.badge ? `<span class="sh-badge">${esc(d.badge)}</span>` : ''}
    <div class="sh-h"><div class="sh-ico">${s.ic}</div><div><h3>${esc(s.t)}</h3><p>${esc(s.desc)}</p></div></div>
    ${d.l ? `<div class="sh-k"><div><small>${esc(d.l)}</small><b>${d.v}</b>${d.sub ? `<span class="sh-tr ${d.sub[1]}">${esc(d.sub[0])}</span>` : ''}</div>${shSpark(d.spark, s.c)}</div>` : ''}
    ${(d.chips || []).length ? `<div class="sh-st">${d.chips.map(([t, c]) => `<span class="${c}">${esc(t)}</span>`).join('')}</div>` : ''}
    ${q.length ? `<div class="sh-qa">${q.map(([h, ic, t], i) => `<a href="${h}" class="${i === 0 ? 'p' : ''}"><i>${ic}</i>${esc(t)}</a>`).join('')}</div>` : ''}
    <div class="sh-ft"><span>${ns} أقسام · ${nsc} شاشة${nr ? ' · ' + nr + ' تقرير' : ''}</span><span class="sh-go">فتح اللوحة ←</span></div></div>`;
}

/* ---------- البحث الشامل ---------- */
function shIndex() {
  const out = [];
  for (const s of SYSTEMS) {
    if (!can(s.mod)) continue;
    out.push({ k: 'sc', t: 'لوحة ' + s.t, sub: 'لوحة النظام', h: '#/sys/' + s.id, ic: s.ic, c: s.c });
    for (const [k, , st] of SYS_SEC) for (const x of sysItems(s, k)) out.push({ k: 'sc', t: x[2], sub: s.t + ' ← ' + st, h: x[0], ic: x[1] || s.ic, c: s.c });
  }
  const sysOfRep = r => SYSTEMS.find(s => (s.reps.cats || []).includes(r.cat) && (!s.reps.f || s.reps.f(r)));
  for (const r of (typeof visibleReports === 'function' ? visibleReports() : [])) { const s = sysOfRep(r); out.push({ k: 'rp', t: r.t, sub: (s ? s.t : r.cat) + (r.code ? ' · ' + r.code : ''), h: '#/reports?r=' + r.id, ic: '📊', c: s ? s.c : '#07740b', fav: typeof favIs === 'function' && favIs(r.id) }); }
  const seen = new Set(); return out.filter(x => !seen.has(x.h) && seen.add(x.h));
}
function shFind(q) {
  const s = String(q || '').trim(); if (!s) return [];
  const idx = shIndex(), P = parseQ(s), m = x => smartMatch(x.t + ' ' + x.sub, s, P);
  const sc = idx.filter(x => x.k === 'sc' && m(x)).slice(0, 6), rp = idx.filter(x => x.k === 'rp' && m(x)).sort((a, b) => (b.fav ? 1 : 0) - (a.fav ? 1 : 0)).slice(0, 6);
  const its = (can('inventory') || can('sales')) ? searchItems(s, { list: S.items.filter(i => i.active !== false), limit: 5 }).map(i => ({ k: 'it', t: i.name + ' — ' + i.code, sub: isStock(i) ? fmtQ(stockQty(i.id)) + ' ' + (i.unit || '') + ' متاح' : 'خدمة', h: can('inventory') ? '#/item/' + i.id : '#/items', ic: '🏷', c: '#5a6b5e' })) : [];
  return [['شاشات', sc], ['تقارير', rp], ['أصناف', its]].filter(g => g[1].length);
}
function shSearchBind() {
  const q = $('#sh-q'), sug = $('#sh-sug'); let act = 0;
  const flat = () => $$('a', sug);
  const draw = () => {
    const s = q.value.trim(), gs = shFind(s); act = 0;
    if (!s) { sug.hidden = true; return; }
    sug.innerHTML = gs.length ? gs.map(([h, xs]) => `<h6>${h}</h6>` + xs.map(x => `<a href="${x.h}"><i style="--c:${x.c}">${x.ic}</i><span>${hl(x.t, s)}${x.fav ? ' <em>⭐</em>' : ''}</span><small>${esc(x.sub)}</small></a>`).join('')).join('')
      : `<p class="sh-none">ما لقينا شي باسم «${esc(s)}» — جرّب كلمة ثانية</p>`;
    sug.hidden = false; flat().forEach((a, k) => { a.classList.toggle('on', k === 0); a.onmouseenter = () => { act = k; flat().forEach((b, j) => b.classList.toggle('on', j === k)); }; });
  };
  q.oninput = debounce(draw, 100);
  q.onfocus = () => { if (q.value.trim()) draw(); };
  q.onkeydown = e => {
    const as = flat();
    if ((e.key === 'ArrowDown' || e.key === 'ArrowUp') && as.length) { e.preventDefault(); act = (act + (e.key === 'ArrowDown' ? 1 : -1) + as.length) % as.length; as.forEach((b, j) => b.classList.toggle('on', j === act)); as[act].scrollIntoView({ block: 'nearest' }); }
    else if (e.key === 'Enter') { e.preventDefault(); const a = as[act] || as[0]; if (a) go(a.getAttribute('href')); }
    else if (e.key === 'Escape') { sug.hidden = true; q.blur(); }
  };
  q.onblur = () => setTimeout(() => { sug.hidden = true; }, 180);
}

/* ---------- الصفحة ---------- */
route('systems', () => {
  setTitle('الأنظمة');
  const u = me() || {}, list = SYSTEMS.filter(s => can(s.mod)), h = new Date().getHours();
  const hi = h < 12 ? 'صباح الخير' : 'مساء الخير', first = String(u.name || '').trim();
  const hk = [];
  if (can('sales')) { const t = today(), d0 = sysSales(t, t), d1 = sysSales(addDays(t, -7), addDays(t, -7)), p = shPct(d0, d1); hk.push(['مبيعات اليوم', fmt(d0, 0), p == null ? '' : (p >= 0 ? '▲ ' : '▼ ') + Math.abs(p) + '% عن الأسبوع الماضي', p != null && p < 0]); }
  const pend = typeof pendingForMe === 'function' ? sysSafe(() => pendingForMe().length) : 0; hk.push(['بانتظار اعتمادك', shN(+pend || 0), '', false]);
  if (can('inventory')) hk.push(['تحت حد الطلب', shN(shUnderMin()), '', false]);
  const rec = (typeof favRecent === 'function' ? favRecent() : []).slice(0, 3).map(x => [`#/reports?${favQ(x)}`, favRepOf(x.r).t]);
  let lastIt = null; try { lastIt = item(sessionStorage.getItem('ic-last') || ''); } catch { }
  if (lastIt && can('inventory')) rec.unshift(['#/item/' + lastIt.id, lastIt.name]);
  let vw = 'grid'; try { vw = localStorage.getItem('sh-view') || 'grid'; } catch { }
  const groups = SH_GROUPS.map(([k, ic, t, ids]) => [k, ic, t, ids.map(sysById).filter(s => s && can(s.mod))]).filter(g => g[3].length);
  const other = list.filter(s => !SH_GROUPS.some(g => g[3].includes(s.id))); if (other.length) groups.push(['etc', '🧩', 'أنظمة أخرى', other]);
  view().innerHTML = `<div class="sh-page ${vw === 'list' ? 'list' : ''}">
    <section class="sh-hero"><div class="sh-hrow">
      <div class="sh-hi"><span class="sh-live"><i></i>${esc(branchName(defaultBranch()) || '')} · ${esc(today())}</span><small>${hi}${first ? ' ' + esc(first) : ''} 👋</small><h2>${list.length} ${list.length > 10 ? 'نظاماً' : 'أنظمة'} في مكان واحد</h2><p>كل شاشة وتقرير بضغطة — ابحث، أو اختر النظام، أو كمّل من حيث وقفت</p></div>
      <div class="sh-hk">${hk.map(([t, v, x, dn]) => `<div><small>${esc(t)}</small><b>${v}</b>${x ? `<em class="${dn ? 'dn' : ''}">${esc(x)}</em>` : ''}</div>`).join('')}</div></div>
      <div class="sh-cmd"><div class="sh-in"><span aria-hidden="true">🔎</span><input type="search" id="sh-q" placeholder="ابحث عن شاشة أو تقرير أو صنف…" autocomplete="off" aria-label="بحث في الأنظمة"><kbd>/</kbd></div><div class="sh-sug" id="sh-sug" hidden></div></div>
    </section>
    <div class="sh-bar"><div class="sh-flt" role="tablist"><button class="on" data-g="">الكل <b>${list.length}</b></button>${groups.map(([k, ic, t, xs]) => `<button data-g="${k}">${ic} ${esc(t)} <b>${xs.length}</b></button>`).join('')}</div>
      ${rec.length ? `<div class="sh-rec"><span>🕘 آخر ما فتحت:</span>${rec.map(([hh, t]) => `<a href="${hh}">${esc(t)}</a>`).join('')}</div>` : ''}
      <div class="sh-vt" role="group" aria-label="طريقة العرض"><button data-v="grid" class="${vw !== 'list' ? 'on' : ''}" title="بطاقات">▦</button><button data-v="list" class="${vw === 'list' ? 'on' : ''}" title="قائمة">☰</button></div></div>
    ${groups.map(([k, ic, t, xs]) => `<section class="sh-grp" data-g="${k}"><h4>${ic} ${esc(t)} <small>${xs.length} ${xs.length > 2 ? 'أنظمة' : 'نظام'}</small></h4><div class="sh-grid">${xs.map(shCard).join('')}</div></section>`).join('')}
  </div>`;
  shSearchBind();
  $$('.shc').forEach(c => {
    c.onclick = e => { if (e.target.closest('a')) return; go(c.dataset.href); };
    c.onkeydown = e => { if (e.key === 'Enter' && e.target === c) go(c.dataset.href); };
  });
  $$('.sh-flt button').forEach(b => b.onclick = () => { $$('.sh-flt button').forEach(x => x.classList.toggle('on', x === b)); $$('.sh-grp').forEach(g => { g.hidden = !!b.dataset.g && g.dataset.g !== b.dataset.g; }); });
  $$('.sh-vt button').forEach(b => b.onclick = () => { try { localStorage.setItem('sh-view', b.dataset.v); } catch { } $('.sh-page').classList.toggle('list', b.dataset.v === 'list'); $$('.sh-vt button').forEach(x => x.classList.toggle('on', x === b)); });
});
document.addEventListener('keydown', e => {
  if (e.key !== '/' || e.ctrlKey || e.metaKey || e.altKey || !$('#sh-q') || document.querySelector('.modal-ov')) return;
  const a = document.activeElement; if (a && (/^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName) || a.isContentEditable)) return;
  e.preventDefault(); $('#sh-q').focus();
});
