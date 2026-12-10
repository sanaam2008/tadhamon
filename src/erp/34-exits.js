/* =====================================================================
   سجل خروج البضاعة
   - السجل نفسه = حركات المخزون الخارجة (moves) — بدون جدول مكرر ولا قيود إضافية
   - إذن الخروج (GP) سجل رقابي على الباب: طلب ← تجهيز ومطابقة بالمسح ← اعتماد الخروج ← وصل
     لا يحرّك المخزون ولا ينشئ قيداً (المخزون تحرّك ببيان البيع/التسليم/التحويل/الصرف)
   - إذن الصرف (IS) في 03-ops: مشروع / عينات / استخدام داخلي، بقيد تكلفة حسب السبب
   ===================================================================== */
const GP_SRC = ['inv', 'dn', 'trf', 'pret', 'iss'];
const GP_ST = { draft: 'قيد التجهيز', ready: 'جاهز للخروج', out: 'خرجت', delivered: 'وصلت', cancelled: 'ملغي' };
const GP_STC = { draft: 'muted', ready: 'info', out: 'ok', delivered: 'ok', cancelled: 'bad' };
const GP_TR = { company: 'سيارة الشركة', customer: 'سيارة العميل', ship: 'شركة شحن', install: 'فريق التركيب', hand: 'استلام باليد' };
const gpLive = g => g && g.status !== 'cancelled';
const gpDone = g => g && (g.status === 'out' || g.status === 'delivered');
const gpsOf = srcId => (S.gatePasses || []).filter(g => g.srcId === srcId);
const gpFind = id => (S.gatePasses || []).find(g => g.id === id);
const GP_START0 = '2026-12-08'; // بداية متابعة الباب: المستندات القديمة ما تطلع «بانتظار الخروج»
const gpStart = () => (S.settings || {}).gpStart || GP_START0;
const gpLate = () => num((S.settings || {}).gpLateDays) || 3;
const canExits = () => canX('exit_view') || canX('gp_req') || canX('gp_prep') || canX('gp_out');

/** أسطر المستند اللي تحتاج خروج من الباب (الأصناف المخزنية فقط؛ بيان البيع من سند تسليم تُتابع على السند) */
function gpSrcLines(d) {
  if (!d || !GP_SRC.includes(d.type)) return [];
  return (d.lines || []).map((l, i) => ({ i, itemId: l.itemId, rollId: l.rollId || '', qty: num(l.qty), src: l.src }))
    .filter(l => isStock(item(l.itemId)) && l.qty > 0 && !(d.type === 'inv' && l.src));
}
/** الكمية في أذونات الخروج لسطر: done = خرجت فعلاً، all = كل الأذونات غير الملغاة */
function gpQty(srcId, i, onlyDone) {
  let q = 0;
  for (const g of gpsOf(srcId)) if (onlyDone ? gpDone(g) : gpLive(g)) for (const l of g.lines) if (l.i === i) q += num(l.out);
  return r3(q);
}
const gpTracked = d => d && GP_SRC.includes(d.type) && live(d) && (!gpStart() || d.date >= gpStart()) && gpSrcLines(d).length > 0;
/** حالة الباب: none / partial / full (null = غير متابع) */
function gpDoor(d) {
  if (!gpTracked(d)) return null;
  const ls = gpSrcLines(d), req = sum(ls, 'qty'), out = sum(ls.map(l => Math.min(l.qty, gpQty(d.id, l.i, true))));
  return out <= 0.0001 ? 'none' : out + 0.0001 < req ? 'partial' : 'full';
}
const GP_DOOR = { none: 'لم تخرج', partial: 'خرجت جزئياً', full: 'خرجت كاملة' };
const GP_DOORC = { none: 'warn', partial: 'info', full: 'ok' };
/** يحتاج إذن خروج جديد؟ (باقي كمية غير مغطاة بأذونات) */
const gpNeeds = d => gpTracked(d) && gpSrcLines(d).some(l => l.qty - gpQty(d.id, l.i) > 0.0001);
const gpRemLines = d => gpSrcLines(d).map(l => ({ ...l, rem: r3(l.qty - gpQty(d.id, l.i)) })).filter(l => l.rem > 0.0001);
function gpParty(d) {
  if (!d) return '';
  if (d.type === 'trf') return '← ' + branchName(d.toBranch);
  if (d.type === 'iss') return d.reason === 'صرف لمشروع' ? 'مشروع: ' + ((S.projects.find(p => p.id === d.projectId) || {}).name || '') : (d.reason + (d.recipient ? ' — ' + d.recipient : ''));
  return partnerName(d) || '';
}
const gpAge = d => daysBetween(d.date, today());

/** منع إلغاء مستند خرجت بضاعته (يُستدعى من cancelDoc)، وإلغاء الأذونات اللي ما خرجت */
function gpGuardCancel(d) {
  const gs = gpsOf(d.id);
  const done = gs.filter(gpDone);
  if (done.length) throw new Error('لا يمكن الإلغاء: البضاعة خرجت بإذن ' + done.map(g => g.no).join('، ') + ' — استخدم المرتجع');
  for (const g of gs) if (gpLive(g)) { g.status = 'cancelled'; g.cancelledAt = new Date().toISOString(); g.cancelledBy = (me() || {}).name; g.cancelReason = 'إلغاء المستند ' + d.no; }
}

/** صندوق حالة الخروج داخل عرض المستند */
function gpDocBox(d) {
  const st = gpDoor(d), gs = gpsOf(d.id);
  if (!st && !gs.length) return '';
  return `<div class="card gp-box"><b>🚚 خروج البضاعة:</b> ${st ? badge(GP_DOOR[st], GP_DOORC[st]) : ''} ${gs.map(g => `<a class="badge ${GP_STC[g.status]}" href="#/gp/${g.id}">${esc(g.no || 'مسودة')} · ${esc(GP_ST[g.status])}</a>`).join(' ')}</div>`;
}
/** تنبيه الرئيسية */
function gpHomeAlert(B) {
  if (!canExits() || S.demo && !S.docs.length) return '';
  const ds = S.docs.filter(d => gpNeeds(d) && (!B || d.branch === B) && myBranches().some(b => b.id === d.branch));
  const late = ds.filter(d => gpAge(d) >= gpLate()).length;
  const ready = (S.gatePasses || []).filter(g => g.status === 'ready' && (!B || g.branch === B)).length;
  if (!ds.length && !ready) return '';
  return `<div class="alert ${late ? 'warn' : 'info'}">🚚 بانتظار الخروج: ${ds.length} مستند${late ? ` (منها ${late} متأخرة ${gpLate()} أيام فأكثر)` : ''}${ready ? ` · ${ready} إذن جاهز للخروج` : ''} — <a href="#/exits?t=pending">افتح</a></div>`;
}

/* ---------- إنشاء إذن من مستند ---------- */
function gpNewFrom(d) {
  const lines = gpRemLines(d).map(l => ({ i: l.i, itemId: l.itemId, rollId: l.rollId, qty: l.rem, out: l.rem, sc: 0, ok: false }));
  return { id: uid(), no: '', date: today(), branch: d.branch, srcId: d.id, srcType: d.type, srcNo: d.no, party: gpParty(d), partner: d.partner || '', toBranch: d.toBranch || '', projectId: d.projectId || '',
    lines, transport: { type: d.type === 'trf' ? 'company' : 'customer', driver: '', plate: '', phone: '' }, notes: '', status: 'draft', reqBy: (me() || {}).name, reqAt: new Date().toISOString(), log: [] };
}
const gpLog = (g, a) => { (g.log = g.log || []).push({ at: new Date().toISOString(), by: (me() || {}).name, a }); };
function gpSave(g) {
  S.gatePasses = S.gatePasses || [];
  if (!g.no) g.no = nextNo('GP');
  const i = S.gatePasses.findIndex(x => x.id === g.id); if (i >= 0) S.gatePasses[i] = g; else S.gatePasses.push(g);
}
/** تحقق الكميات: لا يتجاوز الطالع المتبقي (باستثناء هذا الإذن) */
function gpCheck(g) {
  const d = doc(g.srcId); if (!d || !live(d)) throw new Error('المستند الأصلي غير موجود أو ملغي');
  const errs = [];
  for (const l of g.lines) {
    const src = gpSrcLines(d).find(x => x.i === l.i); if (!src) { errs.push('سطر غير موجود في المستند'); continue; }
    const other = r3(gpQty(d.id, l.i) - (gpFind(g.id) && gpLive(gpFind(g.id)) ? sum(gpFind(g.id).lines.filter(x => x.i === l.i), x => num(x.out)) : 0));
    if (num(l.out) < 0) errs.push('كمية سالبة: ' + (item(l.itemId) || {}).name);
    if (num(l.out) > r3(src.qty - other) + 0.0001) errs.push('الكمية أكبر من المتبقي للصنف ' + (item(l.itemId) || {}).name + ' (المتبقي ' + fmtQ(r3(src.qty - other)) + ')');
  }
  if (!g.lines.some(l => num(l.out) > 0)) errs.push('ما فيه كمية خارجة');
  if (errs.length) throw new Error(errs.join('\n'));
}
/** المطابقة بالمسح: يرجع رسالة */
function gpScan(g, raw) {
  const p = parseScan(raw); if (!p) throw new Error('الكود غير معروف: ' + raw);
  if (p.kind === 'roll') {
    const l = g.lines.find(x => x.rollId === p.roll.id);
    if (!l) {
      const same = g.lines.find(x => x.itemId === p.roll.itemId);
      throw new Error(same ? 'الرول ' + p.roll.no + ' غير المسجّل في المستند (المسجّل ' + ((roll(same.rollId) || {}).no || 'بدون رول') + ') — اسحب الرول الصحيح أو عدّل المستند' : 'الرول ' + p.roll.no + ' ليس من أصناف هذا الإذن');
    }
    if (num(l.out) <= 0) throw new Error('الرول ' + p.roll.no + ' ما عليه كمية في هذا الإذن');
    l.ok = true; l.sc = num(l.out); return '✔ ' + p.roll.no + ' — ' + (item(l.itemId) || {}).name;
  }
  if (p.kind === 'loc') throw new Error('هذا كود موقع وليس صنف');
  const it = p.item, cands = g.lines.filter(x => x.itemId === it.id && num(x.out) > 0);
  if (!cands.length) throw new Error('الصنف ' + it.name + ' ليس في هذا الإذن');
  const roll1 = cands.find(x => x.rollId);
  if (roll1 && !cands.some(x => !x.rollId)) throw new Error('هذا صنف برولات — امسح ملصق الرول نفسه');
  const l = cands.find(x => !x.rollId && !x.ok) || cands.find(x => !x.rollId);
  const add = p.kind === 'piece' ? num(p.qty) || 1 : 1;
  l.sc = r3(num(l.sc) + add); if (l.sc > num(l.out) + 0.0001) { l.sc = r3(l.sc - add); throw new Error('زيادة: ' + it.name + ' — المطلوب ' + fmtQ(l.out)); }
  l.ok = l.sc + 0.0001 >= num(l.out); return '✔ ' + it.name + ' (' + fmtQ(l.sc) + ' / ' + fmtQ(l.out) + ')';
}

/* ---------- شاشة الإذن ---------- */
route('gp', id => {
  if (!canExits()) { guard('__none__'); }
  let g = id === 'new' ? null : gpFind(id);
  if (id === 'new') {
    const d = doc(CUR.q.get('src'));
    if (!d || !gpNeeds(d)) { toast('المستند ما يحتاج إذن خروج (كل كمياته مغطاة)', 'warn'); return go(d ? '#/doc/' + d.type + '/' + d.id : '#/exits?t=pending'); }
    if (!canX('gp_req')) { guard('__none__'); }
    g = gpNewFrom(d);
  }
  if (!g) return go('#/exits?t=gps');
  gpView(JSON.parse(JSON.stringify(g)), id === 'new');
});
function gpView(G, isNew) {
  setTitle('إذن خروج ' + (G.no || 'جديد'));
  const d = doc(G.srcId) || {}, edit = G.status === 'draft' || G.status === 'ready', cost = canCost();
  const render = () => {
    const tr = G.transport || {};
    const rows = G.lines.map((l, k) => { const it = item(l.itemId) || {}, r = roll(l.rollId); return `<tr class="${l.ok ? 'gp-ok' : ''}"><td>${esc(it.code || '')}</td><td>${esc(it.name || '')}</td><td dir="ltr">${esc(r ? r.no : '—')}</td><td class="n">${fmtQ(l.qty)} ${esc(it.unit || '')}</td>
      <td class="n">${edit && G.status === 'draft' ? `<input class="gp-out" data-k="${k}" type="number" step="any" min="0" value="${esc(l.out)}" style="width:90px">` : fmtQ(l.out)}</td>
      <td>${l.ok ? '<span class="badge ok">✔ مطابق</span>' : num(l.out) > 0 ? `<span class="badge warn">${num(l.sc) > 0 ? fmtQ(l.sc) + ' / ' + fmtQ(l.out) : 'لم يُمسح'}</span>` : '<span class="muted">—</span>'}</td>
      ${cost ? `<td class="n">${money(num(l.out) * num(it.cost))}</td>` : ''}</tr>`; }).join('');
    const okAll = G.lines.filter(l => num(l.out) > 0).every(l => l.ok);
    const acts = [];
    if (G.status === 'draft' && (canX('gp_req') || canX('gp_prep'))) acts.push(['save', 'حفظ']);
    if (G.status === 'draft' && canX('gp_prep')) acts.push(['prep', 'تم التجهيز والمطابقة', 'primary']);
    if (G.status === 'ready' && canX('gp_out')) acts.push(['out', '✅ اعتماد الخروج', 'primary']);
    if (G.status === 'ready' && canX('gp_prep')) acts.push(['back', 'إرجاع للتجهيز']);
    if (G.status === 'out') acts.push(['deliv', 'تأكيد الوصول']);
    if (!isNew) acts.push(['print', '🖨 طباعة الإذن']);
    if (!isNew && edit && canX('gp_cancel')) acts.push(['cancel', 'إلغاء الإذن', 'danger']);
    view().innerHTML = `<div class="toolbar"><a class="btn" href="#/exits?t=gps">→ رجوع</a><b>إذن خروج ${esc(G.no || 'جديد')}</b> ${badge(GP_ST[G.status], GP_STC[G.status])}
        <a class="badge info" href="#/doc/${esc(d.type)}/${esc(d.id)}">${esc((DOC_TYPES[d.type] || {}).t || '')} ${esc(d.no || '')}</a></div>
      ${G.force ? `<div class="alert warn">⚠️ خرج بتجاوز المطابقة — ${esc(G.force.by)}: ${esc(G.force.reason)}</div>` : ''}
      ${G.status === 'cancelled' ? `<div class="alert bad">ملغي بواسطة ${esc(G.cancelledBy || '')} — ${esc(G.cancelReason || '')}</div>` : ''}
      <div class="card">${metaGrid([['الفرع', branchName(G.branch)], ['الجهة', G.party], ['المستند', d.no], ['التاريخ', G.date], ['طلبه', G.reqBy], G.prepBy ? ['جهّزه', G.prepBy + ' — ' + gpT(G.prepAt)] : null, G.outBy ? ['اعتمد الخروج', G.outBy + ' — ' + gpT(G.outAt)] : null, G.recvName ? ['المستلم', G.recvName + ' — ' + gpT(G.delivAt)] : null])}</div>
      ${G.status === 'draft' && canX('gp_prep') ? `<div class="card gp-scan"><b>المطابقة بالمسح:</b> <input id="gp-code" dir="ltr" placeholder="امسح ملصق الرول أو باركود القطعة ثم Enter" autocomplete="off"> <button class="btn" id="gp-cam">📷 كاميرا</button> <span id="gp-msg" class="small"></span></div>` : ''}
      <div class="card"><div class="tbl-wrap"><table class="tbl"><thead><tr><th>الرقم</th><th>الصنف</th><th>الرول</th><th class="n">المتبقي بالمستند</th><th class="n">الخارج بهذا الإذن</th><th>المطابقة</th>${cost ? '<th class="n">التكلفة</th>' : ''}</tr></thead><tbody>${rows}</tbody></table></div>
        ${G.status !== 'draft' || okAll ? '' : '<p class="muted small">امسح كل رول/قطعة قبل «تم التجهيز». السطر اللي ما يطلع الحين خلّ كميته صفر (تسليم جزئي).</p>'}</div>
      <div class="card"><h4>النقل</h4><div class="form-grid" id="gp-tr">
        ${fld('طريقة النقل', `<select name="type" ${edit ? '' : 'disabled'}>${Object.entries(GP_TR).map(([k, v]) => opt(k, v, tr.type)).join('')}</select>`)}
        ${fld('السائق', `<input name="driver" list="gp-drv" value="${esc(tr.driver || '')}" ${edit ? '' : 'disabled'}><datalist id="gp-drv">${[...new Set((S.gatePasses || []).map(x => (x.transport || {}).driver).filter(Boolean))].map(v => `<option value="${esc(v)}">`).join('')}</datalist>`)}
        ${fld('رقم اللوحة', `<input name="plate" list="gp-plt" value="${esc(tr.plate || '')}" ${edit ? '' : 'disabled'}><datalist id="gp-plt">${[...new Set((S.gatePasses || []).map(x => (x.transport || {}).plate).filter(Boolean))].map(v => `<option value="${esc(v)}">`).join('')}</datalist>`)}
        ${fld('جوال السائق', `<input name="phone" dir="ltr" value="${esc(tr.phone || '')}" ${edit ? '' : 'disabled'}>`)}
        ${fld('ملاحظات', `<input name="notes" value="${esc(G.notes || '')}" ${edit ? '' : 'disabled'}>`, 'wide')}</div></div>
      ${(G.log || []).length ? `<div class="card"><h4>سجل الإذن</h4>${table([{ k: 'at', t: 'الوقت', v: x => gpT(x.at) }, { k: 'by', t: 'المستخدم' }, { k: 'a', t: 'العملية' }], G.log)}</div>` : ''}
      <div class="toolbar sticky-actions">${acts.map(([a, t, c]) => `<button class="btn ${c || ''}" data-a="${a}">${esc(t)}</button>`).join('')}</div>`;
    $$('.gp-out').forEach(el => el.onchange = () => { const l = G.lines[+el.dataset.k]; l.out = Math.max(0, num(el.value)); l.ok = false; l.sc = 0; render(); });
    const code = $('#gp-code');
    const doScan = v => { try { const m = gpScan(G, v); readTr(); render(); $('#gp-msg').innerHTML = `<span class="ok">${esc(m)}</span>`; } catch (e) { $('#gp-msg').innerHTML = `<span class="bad">${esc(e.message)}</span>`; toast(e.message, 'err'); } const c = $('#gp-code'); if (c) c.focus(); };
    if (code) { code.onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); const v = code.value.trim(); code.value = ''; if (v) doScan(v); } }; setTimeout(() => code.focus(), 50); }
    $('#gp-cam') && ($('#gp-cam').onclick = async () => { const c = await scanCamera('امسح ملصق الرول أو القطعة'); if (c) doScan(c); });
    $$('[data-a]', view()).forEach(b => b.onclick = () => act(b.dataset.a));
  };
  const readTr = () => { const f = readForm($('#gp-tr')); G.transport = { type: f.type || (G.transport || {}).type, driver: (f.driver || '').trim(), plate: (f.plate || '').trim(), phone: (f.phone || '').trim() }; if (f.notes !== undefined) G.notes = f.notes; };
  const store = () => { gpSave(G); commit(); };
  const act = async a => {
    try {
      if (a === 'print') return gpPrint(G);
      if (['save', 'prep', 'out', 'back'].includes(a)) readTr();
      if (a === 'save') { gpCheck(G); if (isNew) gpLog(G, 'إنشاء الإذن'); store(); toast('تم حفظ الإذن ' + G.no); return go('#/gp/' + G.id); }
      if (a === 'prep') {
        G.lines = G.lines.filter(l => num(l.out) > 0); gpCheck(G);
        const miss = G.lines.filter(l => !l.ok);
        if (miss.length) {
          if (!canX('gp_force')) {
            const u = await managerPin('تجاوز المطابقة: ' + miss.length + ' سطر لم يُمسح', x => ['owner', 'gm'].includes(x.role) || (x.xperms && x.xperms.gp_force)); if (!u) return;
            const reason = await promptBox('سبب التجاوز', 'ليش تطلع بدون مطابقة كاملة؟'); if (!reason) return; G.force = { by: u.name, reason, at: new Date().toISOString() };
          } else {
            const reason = await promptBox('تجاوز المطابقة', miss.length + ' سطر لم يُمسح — اكتب السبب للمتابعة'); if (!reason) return; G.force = { by: (me() || {}).name, reason, at: new Date().toISOString() };
          }
          gpLog(G, 'تجاوز المطابقة: ' + G.force.reason);
        }
        G.status = 'ready'; G.prepBy = (me() || {}).name; G.prepAt = new Date().toISOString(); gpLog(G, 'تم التجهيز والمطابقة'); store(); toast('الإذن ' + G.no + ' جاهز للخروج'); return go('#/gp/' + G.id);
      }
      if (a === 'back') { G.status = 'draft'; gpLog(G, 'إرجاع للتجهيز'); store(); return go('#/gp/' + G.id); }
      if (a === 'out') {
        gpCheck(G);
        if (['company', 'ship'].includes(G.transport.type) && !G.transport.driver) throw new Error('اكتب اسم السائق');
        if (!(await confirmBox('اعتماد خروج البضاعة بالإذن ' + G.no + '؟\nبعد الاعتماد ما يتعدل ولا ينلغي.', 'اعتماد الخروج'))) return;
        G.status = 'out'; G.outBy = (me() || {}).name; G.outAt = new Date().toISOString(); gpLog(G, 'اعتماد الخروج'); store();
        logAct('اعتماد خروج بضاعة', G.no + ' — ' + G.srcNo + (G.force ? ' (بتجاوز)' : ''), G.id); toast('تم اعتماد الخروج'); return go('#/gp/' + G.id);
      }
      if (a === 'deliv') {
        const n = await promptBox('تأكيد الوصول', 'اسم المستلم', G.party || ''); if (n == null) return;
        G.status = 'delivered'; G.recvName = n; G.delivAt = new Date().toISOString(); G.delivBy = (me() || {}).name; gpLog(G, 'تأكيد الوصول — ' + n); store(); toast('تم'); return go('#/gp/' + G.id);
      }
      if (a === 'cancel') {
        const reason = await promptBox('إلغاء ' + G.no, 'سبب الإلغاء'); if (reason == null) return;
        G.status = 'cancelled'; G.cancelledBy = (me() || {}).name; G.cancelledAt = new Date().toISOString(); G.cancelReason = reason; gpLog(G, 'إلغاء — ' + reason); store();
        logAct('إلغاء إذن خروج', G.no + ' — ' + reason, G.id); return go('#/gp/' + G.id);
      }
    } catch (e) { toast(e.message, 'err'); }
  };
  render();
}
const gpT = s => s ? new Date(s).toLocaleString('en-GB', { timeZone: 'Asia/Riyadh', hour12: false }).replace(',', '') : '';
function gpPrint(G) {
  const d = doc(G.srcId) || {}, tr = G.transport || {};
  const body = `<div style="display:flex;gap:10px;align-items:flex-start">${QRH('GP:' + G.no, 24)}<div style="flex:1">${metaGrid([['رقم الإذن', G.no], ['التاريخ', G.date], ['المستند', ((DOC_TYPES[d.type] || {}).t || '') + ' ' + (d.no || '')], ['الفرع', branchName(G.branch)], ['الجهة', G.party], ['النقل', GP_TR[tr.type] || ''], ['السائق', tr.driver || ''], ['اللوحة', tr.plate || ''], ['الحالة', GP_ST[G.status]]])}</div></div>`
    + table([{ k: 'c', t: 'الرقم' }, { k: 'n', t: 'الصنف' }, { k: 'r', t: 'الرول' }, { k: 'q', t: 'الكمية', f: 'num' }, { k: 'u', t: 'الوحدة' }, { k: 'm', t: 'مطابق' }],
      G.lines.filter(l => num(l.out) > 0).map(l => { const it = item(l.itemId) || {}; return { c: it.code, n: it.name, r: (roll(l.rollId) || {}).no || '', q: l.out, u: it.unit, m: l.ok ? '✔' : '' }; }))
    + (G.notes ? `<p><b>ملاحظات:</b> ${esc(G.notes)}</p>` : '');
  showOutput('إذن خروج ' + G.no, paper('إذن خروج بضاعة', body, { kind: 'بدون أسعار', sigs: ['أمين المستودع', 'الحارس / المشرف', 'السائق', 'المستلم'] }), { fileName: 'إذن خروج ' + G.no });
  setTimeout(() => typeof hydrateCodes === 'function' && hydrateCodes(document.querySelector('.viewer')), 50);
}

/* ---------- السجل: صفوف حركات الخروج ---------- */
const EXIT_KINDS = { sale: 'بيع', trf: 'تحويل', pret: 'مرتجع مورد', project: 'صرف لمشروع', sample: 'عينات', internal: 'استخدام داخلي', damage: 'تالف', lost: 'مفقود', count: 'فرق جرد / قياس', other: 'أخرى' };
function exitKind(m, d) {
  const t = m.refType;
  if (t === 'inv' || t === 'dn') return 'sale';
  if (t === 'trf') return 'trf';
  if (t === 'pret') return 'pret';
  if (t === 'iss') return d && d.reason === 'عينات' ? 'sample' : d && d.reason === 'استخدام داخلي' ? 'internal' : 'project';
  if (t === 'adj') { const r = (d && d.reason) || m.note; return r === 'تالف' ? 'damage' : r === 'مفقود' ? 'lost' : 'count'; }
  if (t === 'count') return 'count';
  return 'other';
}
let _exitCache = null;
/** كل حركات الخروج (الأصلية، بدون حركات الإلغاء العكسية) مع حالتها */
/** طريقة السداد واللون والمقاس لعرض سجل الخروج */
const xPayOf = d => !d ? '' : d.type === 'inv' ? (PAY[d.method] || d.method || '') : d.type === 'dn' ? 'يُحدد ببيان البيع' : '—';
const xColorOf = it => { if (!it) return ''; if (it.color) return it.color; const p = parseItemCode(it.code) || {}; return p.colorName || p.color || ''; };
const xSizeOf = it => it && it.unit !== 'م طولي' && typeof pieceSizeT === 'function' ? pieceSizeT(it) : '';
function exitRows() {
  const key = S.moves.length + ':' + S.docs.length + ':' + (S.gatePasses || []).length;
  if (_exitCache && _exitCache.key === key) return _exitCache.rows;
  const dm = new Map(S.docs.map(d => [d.id, d])), rows = [], rbal = {};
  for (const m of S.moves) {
    const rb0 = m.rollId ? num(rbal[m.rollId]) : 0; if (m.rollId) rbal[m.rollId] = r3(rb0 + num(m.qty));
    if (!(m.qty < 0) || m.note === 'إلغاء' || m.refType === 'rsplit') continue;
    const d = dm.get(m.refId), it = item(m.itemId) || {};
    if (m.refType === 'trf' && d && m.branch !== d.branch) continue;
    const kind = exitKind(m, d), r = m.rollId ? roll(m.rollId) : null;
    let price = '', unitNet = '';
    if (d && (d.type === 'inv' || d.type === 'dn')) { const ln = (d.lines || []).find(l => l.itemId === m.itemId && (l.rollId || '') === (m.rollId || '')) || (d.lines || []).find(l => l.itemId === m.itemId); if (ln && d.type === 'inv') { price = num(ln.price); unitNet = num(ln.qty) ? lineTotal(ln) / num(ln.qty) : price; } }
    const before = r ? r3(rb0) : '';
    rows.push({ m, d, it, kind, date: m.date, time: gpT(m.at).slice(-8), at: m.at, docNo: m.refNo || '', docType: m.refType, docId: m.refId, t: (DOC_TYPES[m.refType] || {}).t || m.refType,
      code: it.code || '', name: it.name || '', prod: typeof prodOf === 'function' ? prodOf(it) : '', dept: it.dept || '', unit: it.unit || '', bc: it.barcode || '',
      roll: r ? r.no : '', before, after: r ? r3(num(before) + m.qty) : '', qty: r3(-m.qty), cost: num(m.cost), val: r2(-mval(m)), price, sales: price !== '' ? r2(unitNet * -m.qty) : '', pay: xPayOf(d), color: xColorOf(it), size: xSizeOf(it),
      b: m.branch, party: gpParty(d), seller: d && d.seller ? userName(d.seller) : '', by: (d && d.by) || '', ap: (d && d.approvedBy) || '',
      st: d && d.status === 'cancelled' ? 'ملغي' : 'مرحّل', door: d ? gpDoor(d) : null, project: (d && d.projectId) || m.projectId || '' });
  }
  rows.sort((a, b) => (b.date + (b.at || '')).localeCompare(a.date + (a.at || '')) || String(b.docNo).localeCompare(String(a.docNo), 'en', { numeric: true }));
  _exitCache = { key, rows }; return rows;
}
const exitFilter = (F, o = {}) => exitRows().filter(r => inP(r.date, F) && inB(r.b, F) && (o.withCancelled || r.st !== 'ملغي')
  && (!F.opt || r.kind === F.opt) && (!F.dept || r.dept === F.dept) && (!F.prod || r.prod === F.prod) && (!F.project || r.project === F.project)
  && (!F.user || r.by === F.user || r.seller === F.user) && (!F.text || smartMatch([r.code, r.name, r.docNo, r.roll, r.party, r.bc].join(' '), F.text)));

/* ---------- شاشة سجل الخروج ---------- */
route('exits', () => {
  if (!canExits()) guard('__none__');
  setTitle('سجل خروج البضاعة');
  const t = CUR.q.get('t') || (canX('exit_view') ? 'reg' : 'pending'), cost = canCost() && CUR.q.get('xc') === '1';
  const tabs = [['reg', '📋 السجل', canX('exit_view')], ['pending', '⏳ بانتظار الخروج', true], ['gps', '🚚 أذونات الخروج', true], ['set', '⚙ الإعدادات', isOwner() || (me() || {}).role === 'gm']].filter(x => x[2]);
  const head = `<div class="tabs">${tabs.map(([k, l]) => `<a class="tab ${k === t ? 'on' : ''}" href="#/exits?t=${k}">${l}</a>`).join('')}</div>`;
  const q = CUR.q, m0 = monthOf(today()) + '-01';
  if (t === 'reg' && canX('exit_view')) {
    const F = { from: q.get('from') || m0, to: q.get('to') || today(), b: q.get('b') || '', opt: q.get('k') || '', text: q.get('s') || '', dept: q.get('d') || '' };
    const rows = exitFilter(F), byK = {};
    for (const r of rows) byK[r.kind] = (byK[r.kind] || 0) + r.val;
    const totV = sum(rows, 'val'), qm = r3(sum(rows.filter(r => r.unit !== 'قطعة'), 'qty')), qp = r3(sum(rows.filter(r => r.unit === 'قطعة'), 'qty'));
    const pend = S.docs.filter(d => gpNeeds(d)).length, noInv = rows.filter(r => !['sale', 'trf'].includes(r.kind)).length;
    const shown = rows.slice(0, 400);
    view().innerHTML = head + `<div class="card"><div class="toolbar" id="ex-f">
        <input type="date" name="from" value="${F.from}"><input type="date" name="to" value="${F.to}">
        <select name="b">${branchOptions(F.b, true)}</select>
        <select name="k">${opt('', 'كل الأنواع', F.opt)}${Object.entries(EXIT_KINDS).map(([k, v]) => opt(k, v, F.opt)).join('')}</select>
        <select name="d">${opt('', 'كل المجموعات', F.dept)}${DEPTS.map(x => opt(x, x, F.dept)).join('')}</select>
        <input type="search" name="s" placeholder="🔍 باركود / رول / مستند / صنف / عميل" value="${esc(F.text)}" style="max-width:260px">
        <button class="btn" id="ex-cam">📷</button>${canCost() ? `<label class="chk"><input type="checkbox" name="xc" value="1" ${cost ? 'checked' : ''}> إظهار التكلفة</label>` : ''}<a class="btn" href="#/reports?r=x-reg&from=${F.from}&to=${F.to}&b=${F.b}&opt=${F.opt}&dept=${encodeURIComponent(F.dept)}&text=${encodeURIComponent(F.text)}${cost ? '&xc=1' : ''}">🖨 طباعة / Excel</a></div>
      ${kpis([{ t: 'حركات الخروج', v: fmtQ(rows.length) }, { t: 'الكمية (م)', v: fmtQ(qm) }, { t: 'الكمية (قطعة)', v: fmtQ(qp) }, ...(cost ? [{ t: 'تكلفة الخروج', v: money(totV) }] : []), { t: 'مستندات بانتظار الخروج', v: pend, cls: pend ? 'warn' : 'ok' }, { t: 'خروج بدون بيان بيع', v: noInv, cls: noInv ? 'warn' : '' }])}
      ${cost && totV ? `<div class="ex-bar">${Object.entries(byK).sort((a, b) => b[1] - a[1]).map(([k, v]) => `<span style="flex:${Math.max(v, totV * .03)}" title="${esc(EXIT_KINDS[k])}: ${esc(money(v))}">${esc(EXIT_KINDS[k])} ${Math.round(v / totV * 100)}%</span>`).join('')}</div>` : ''}
      ${table([{ k: 'docNo', t: 'رقم المستند', v: r => r.docNo + (r.kind !== 'sale' ? ' · ' + EXIT_KINDS[r.kind] : '') }, { k: 'pay', t: 'طريقة السداد' }, { k: 'name', t: 'الصنف', v: r => r.code + ' ' + r.name },
        { k: 'color', t: 'اللون' }, ...(shown.some(r => r.size) ? [{ k: 'size', t: 'المقاس', cls: 'nw' }] : []),
        { k: 'qty', t: 'الكمية', f: 'html', v: r => fmtQ(r.qty) + ' <small class="muted">' + esc(r.unit) + '</small>' }, { k: 'price', t: 'السعر', f: 'money' }, { k: 'sales', t: 'الإجمالي', f: 'money' },
        ...(cost ? [{ k: 'val', t: 'التكلفة', f: 'money' }] : []), { k: 'party', t: 'العميل / الجهة' },
        { k: 'roll', t: 'الرول', v: r => r.roll ? r.roll + ' (' + fmtQ(r.before) + ' ← ' + fmtQ(r.after) + ')' + (r.after > 0 && r.after < num(S.settings.minCut) ? ' · بواقي' : r.after <= 0.0001 ? ' · انتهى' : '') : '' },
        { k: 'dt', t: 'الوقت', v: r => r.date + ' ' + r.time }, { k: 'seller', t: 'البائع' }, ...(oneBranch() ? [] : [{ k: 'b', t: 'الفرع', v: r => branchName(r.b) }]),
        { k: 'door', t: 'الباب', v: r => r.door ? GP_DOOR[r.door] : '—' }], shown, { onRow: true, total: { val: r2(totV), sales: r2(sum(rows, r => num(r.sales))) }, empty: 'لا توجد حركات خروج في الفترة' })}
      ${rows.length > shown.length ? `<p class="muted small">يعرض أحدث ${shown.length} من ${rows.length} — للكل استخدم «طباعة / Excel».</p>` : ''}</div>`;
    const apply = () => { const f = readForm($('#ex-f')); go('#/exits?t=reg&' + new URLSearchParams(Object.entries(f).filter(([, v]) => v).map(([k, v]) => [k, v === true ? '1' : v])).toString()); };
    $$('#ex-f select, #ex-f input[type=date], #ex-f input[type=checkbox]').forEach(el => el.onchange = apply);
    $('#ex-f [name=s]').onkeydown = e => { if (e.key === 'Enter') apply(); };
    $('#ex-cam').onclick = async () => { const c = await scanCamera('امسح الرول أو الصنف'); if (c) { $('#ex-f [name=s]').value = c; apply(); } };
    bindRows(view(), shown, r => r.d ? go('#/doc/' + r.d.type + '/' + r.d.id) : null);
    return;
  }
  if (t === 'pending' || (t === 'reg' && !canX('exit_view'))) {
    const B = q.get('b') || '';
    const ds = S.docs.filter(d => gpNeeds(d) && myBranches().some(b => b.id === d.branch) && (!B || d.branch === B)).sort(by(d => d.date));
    const ready = (S.gatePasses || []).filter(g => ['draft', 'ready'].includes(g.status) && (!B || g.branch === B)).sort(by(g => g.reqAt || ''));
    view().innerHTML = head + `<div class="card"><div class="toolbar"><select id="pd-b">${branchOptions(B, true)}</select><span class="muted small">مهلة التأخير ${gpLate()} أيام</span></div>
      <h3>مستندات بضاعتها لسا ما طلعت (${ds.length})</h3>
      ${table([{ k: 'no', t: 'المستند' }, { k: 't', t: 'النوع', v: d => DOC_TYPES[d.type].t }, { k: 'date', t: 'التاريخ' }, { k: 'age', t: 'الأيام', v: d => gpAge(d), f: 'num' }, { k: 'p', t: 'الجهة', v: gpParty },
        { k: 'b', t: 'الفرع', v: d => branchName(d.branch) }, { k: 'rem', t: 'المتبقي', v: d => gpRemLines(d).map(l => fmtQ(l.rem) + ' ' + ((item(l.itemId) || {}).unit || '')).join(' + ') },
        { k: 'door', t: 'الحالة', v: d => GP_DOOR[gpDoor(d)] + (gpAge(d) >= gpLate() ? ' ⚠️' : '') }], ds, { onRow: true, empty: 'كل البضاعة المفوترة طلعت ✔' })}
      <h3>أذونات قيد التجهيز أو جاهزة (${ready.length})</h3>
      ${gpTable(ready, 'pd')}</div>`;
    $('#pd-b').onchange = e => go('#/exits?t=pending' + (e.target.value ? '&b=' + e.target.value : ''));
    const tbls = $$('table', view());
    $$('tr.click', tbls[0]).forEach(tr => tr.onclick = () => { const d = ds[+tr.dataset.i]; go(canX('gp_req') ? '#/gp/new?src=' + d.id : '#/doc/' + d.type + '/' + d.id); });
    $$('tr.click', tbls[1]).forEach(tr => tr.onclick = () => go('#/gp/' + ready[+tr.dataset.i].id));
    return;
  }
  if (t === 'gps') {
    const st = q.get('st') || '', s = q.get('s') || '';
    const list = (S.gatePasses || []).filter(g => (!st || g.status === st) && myBranches().some(b => b.id === g.branch) && (!s || smartMatch([g.no, g.srcNo, g.party, (g.transport || {}).driver, (g.transport || {}).plate].join(' '), s))).sort(by(g => g.reqAt || '', true));
    view().innerHTML = head + `<div class="card"><div class="toolbar"><select id="gl-st">${opt('', 'كل الحالات', st)}${Object.entries(GP_ST).map(([k, v]) => opt(k, v, st)).join('')}</select><input type="search" id="gl-s" placeholder="رقم / مستند / سائق / لوحة" value="${esc(s)}"></div>${gpTable(list, 'gl')}</div>`;
    const ap = () => go('#/exits?t=gps&st=' + $('#gl-st').value + '&s=' + encodeURIComponent($('#gl-s').value));
    $('#gl-st').onchange = ap; $('#gl-s').onkeydown = e => { if (e.key === 'Enter') ap(); };
    bindRows(view(), list, g => go('#/gp/' + g.id));
    return;
  }
  if (t === 'set') {
    view().innerHTML = head + `<div class="card"><div class="form-grid" id="gs">${fld('متابعة الخروج للمستندات من تاريخ', `<input type="date" name="gpStart" value="${esc(gpStart())}">`)}${fld('التنبيه بعد (أيام بدون خروج)', `<input type="number" name="gpLateDays" min="1" value="${gpLate()}">`)}</div>
      <p class="muted small">صلاحيات الطلب والتجهيز والاعتماد والتجاوز لكل مستخدم من: الإعدادات ← المستخدمون.</p><button class="btn primary" id="gs-save">حفظ</button></div>`;
    $('#gs-save').onclick = () => { const f = readForm($('#gs')); S.settings.gpStart = f.gpStart; S.settings.gpLateDays = Math.max(1, num(f.gpLateDays) || 3); commit(); logAct('إعدادات خروج البضاعة', 'من ' + (f.gpStart || 'البداية') + ' · تنبيه ' + S.settings.gpLateDays + ' أيام'); toast('تم الحفظ'); };
    return;
  }
  go('#/exits?t=pending');
});
function gpTable(list) {
  return table([{ k: 'no', t: 'الإذن' }, { k: 'srcNo', t: 'المستند' }, { k: 'party', t: 'الجهة' }, { k: 'b', t: 'الفرع', v: g => branchName(g.branch) }, { k: 'q', t: 'الكمية', f: 'num', v: g => r3(sum(g.lines, l => num(l.out))) },
    { k: 'm', t: 'المطابقة', v: g => g.lines.filter(l => l.ok).length + '/' + g.lines.length + (g.force ? ' (تجاوز)' : '') }, { k: 'drv', t: 'السائق / اللوحة', v: g => [(g.transport || {}).driver, (g.transport || {}).plate].filter(Boolean).join(' · ') },
    { k: 'reqBy', t: 'طلبه' }, { k: 'outAt', t: 'وقت الخروج', v: g => gpT(g.outAt) }, { k: 'st', t: 'الحالة', v: g => GP_ST[g.status] }], list, { onRow: true, empty: 'لا توجد أذونات' });
}

/* ---------- تقارير خروج البضاعة ---------- */
RCATS.push('خروج البضاعة'); RCODE['خروج البضاعة'] = 'X'; RICON['خروج البضاعة'] = '🚚';
const XKOPT = ['نوع الخروج', [['', 'كل الأنواع'], ...Object.entries(EXIT_KINDS)]];
/** التكلفة في تقارير الخروج اختيارية: مخفية افتراضياً (حتى ما تطلع في الطباعة/المشاركة) وتظهر بخيار «إظهار التكلفة» */
const xCost = () => canCost() && !!window.REP_XC;
const xcols = (...cs) => cs.filter(Boolean);
/** تجميع صفوف الخروج حسب مفتاح */
function xGroup(rows, keyFn, labelFn, byKey) {
  const g = {};
  for (const r of rows) { const k = keyFn(r); const o = g[k] || (g[k] = { k, n: 0, docs: new Set(), qm: 0, qp: 0, val: 0, sales: 0 }); o.n++; o.docs.add(r.docNo); if (r.unit === 'قطعة') o.qp += r.qty; else o.qm += r.qty; o.val += r.val; o.sales += num(r.sales); }
  const tot = sum(Object.values(g), 'val');
  return Object.values(g).map(o => ({ name: labelFn ? labelFn(o.k) : o.k, n: o.n, docs: o.docs.size, qm: r3(o.qm), qp: r3(o.qp), val: r2(o.val), sales: r2(o.sales), pct: tot ? r2(o.val / tot * 100) : 0, _k: o.k })).sort(byKey ? (a, b) => String(b._k).localeCompare(String(a._k)) : (a, b) => b.val - a.val || b.qm - a.qm);
}
const xGroupCols = t => xcols(C('name', t), C('n', 'الحركات', 'num'), C('docs', 'المستندات', 'num'), C('qm', 'الكمية (م)', 'num'), C('qp', 'الكمية (قطعة)', 'num'), xCost() && C('val', 'التكلفة', 'money'), C('sales', 'المبيعات', 'money'), xCost() && C('pct', 'من التكلفة %', 'pct'));
const xGroupRep = (id, t, keyFn, labelFn, head, f = [], byKey) => R(id, 'خروج البضاعة', t, F => { const rows = xGroup(exitFilter(F), keyFn, labelFn, byKey); return { cols: xGroupCols(head), rows, total: totals(rows, ['n', 'qm', 'qp', 'val', 'sales']), note: 'من حركات الخروج المرحّلة (بدون الملغاة). الكمية مفصولة بالمتر والقطعة حتى ما تنخلط الوحدات.' }; }, { f: ['opt', ...f], opts: XKOPT });

R('x-reg', 'خروج البضاعة', 'سجل خروج البضاعة (تفصيلي)', F => {
  const invOf = xInvOf(), cost = xCost(), base = exitFilter(F).slice().reverse();
  // أسطر المستند الواحد متتالية، وبعد المستند اللي فيه أكثر من سطر: مجموعه
  const order = new Map(); base.forEach(r => { if (!order.has(r.docId)) order.set(r.docId, order.size); });
  const det = base.map(r => {
    const d = r.d || {}, inv = d.type === 'dn' ? invOf.get(d.id) : null;
    let price = r.price, sales = r.sales, pay = r.pay;
    if (inv) { pay = PAY[inv.method] || inv.method || ''; const ln = (inv.lines || []).find(l => l.src && l.src.id === d.id && l.itemId === r.m.itemId); if (ln) { price = num(ln.price); sales = r2((num(ln.qty) ? lineTotal(ln) / num(ln.qty) : price) * r.qty); } }
    return { date: r.date, time: r.time, docId: r.docId, docNo: r.docNo + (inv ? ' ← ' + inv.no : ''), k: EXIT_KINDS[r.kind], pay, code: r.code, name: r.name, color: r.color, size: r.size, roll: r.roll, qty: r.qty, unit: r.unit, cost: r.cost, val: r.val, price, sales: sales === '' ? '' : sales, party: r.party, seller: r.seller };
  }).sort((a, b) => order.get(a.docId) - order.get(b.docId));
  const rows = []; let cur = null, buf = [];
  const flush = () => {
    if (!buf.length) return; rows.push(...buf);
    if (buf.length > 1) rows.push({ date: '', time: '', docNo: 'إجمالي ' + buf[0].docNo.split(' ← ')[0], k: '', pay: '', color: '', size: '', code: '', name: buf.length + ' صنف', roll: '', qty: '', unit: '', cost: '', val: r2(sum(buf, 'val')), price: '', sales: buf.some(x => x.sales !== '') ? r2(sum(buf, x => num(x.sales))) : '', party: '', seller: '' });
  };
  for (const r of det) { if (r.docId !== cur) { flush(); cur = r.docId; buf = []; } buf.push(r); }
  flush();
  const tSales = r2(sum(det, x => num(x.sales)));
  return { kpis: [{ t: 'الحركات', v: fmtQ(det.length) }, { t: 'المستندات', v: order.size }, { t: 'م', v: fmtQ(r3(sum(det.filter(r => r.unit !== 'قطعة'), 'qty'))) }, { t: 'قطعة', v: fmtQ(r3(sum(det.filter(r => r.unit === 'قطعة'), 'qty'))) }, { t: 'إجمالي البيع', v: money(tSales) }, ...(cost ? [{ t: 'التكلفة', v: money(r2(sum(det, 'val'))) }] : [])],
    cols: xcols(C('docNo', 'رقم المستند'), C('pay', 'طريقة السداد'), C('code', 'الرقم'), C('name', 'الصنف'), C('color', 'اللون'), det.some(r => r.size) && C('size', 'المقاس'), C('qty', 'الكمية', 'num'), C('unit', 'الوحدة'), C('price', 'السعر', 'money'), C('sales', 'الإجمالي', 'money'), cost && C('cost', 'تكلفة الوحدة', 'money'), cost && C('val', 'إجمالي التكلفة', 'money'), C('k', 'النوع'), C('party', 'العميل / الجهة'), C('roll', 'الرول'), C('date', 'التاريخ'), C('time', 'الوقت'), C('seller', 'البائع')),
    rows, total: { qty: r3(sum(det, 'qty')), val: r2(sum(det, 'val')), sales: tSales } };
}, { f: ['opt', 'dept', 'prod', 'text'], opts: XKOPT, ft: 'بحث (باركود/رول/مستند/صنف)' });

R('x-pending', 'خروج البضاعة', 'مفوتر وما طلع (بانتظار الخروج)', F => {
  const ds = S.docs.filter(d => gpNeeds(d) && inB(d.branch, F) && (!F.to || d.date <= F.to)), rows = [];
  for (const d of ds) for (const l of gpRemLines(d)) { const it = item(l.itemId) || {}; rows.push({ no: d.no, t: DOC_TYPES[d.type].t, date: d.date, age: gpAge(d), p: gpParty(d), code: it.code, name: it.name, q: l.qty, out: gpQty(d.id, l.i, true), rem: l.rem, unit: it.unit, val: r2(l.rem * num(it.cost)), seller: d.seller ? userName(d.seller) : '', late: gpAge(d) >= gpLate() ? '⚠️ متأخر' : '' }); }
  rows.sort((a, b) => b.age - a.age);
  return { kpis: [{ t: 'المستندات', v: ds.length }, { t: 'متأخرة', v: ds.filter(d => gpAge(d) >= gpLate()).length, cls: 'warn' }], cols: xcols(C('no', 'المستند'), C('t', 'النوع'), C('date', 'التاريخ'), C('age', 'الأيام', 'num'), C('p', 'الجهة'), C('code', 'الرقم'), C('name', 'الصنف'), C('q', 'بالمستند', 'num'), C('out', 'خرج', 'num'), C('rem', 'المتبقي', 'num'), C('unit', 'الوحدة'), xCost() && C('val', 'تكلفة المتبقي', 'money'), C('seller', 'البائع'), C('late', '')), rows, total: totals(rows, ['rem', 'val']), note: 'المتبقي = كمية المستند − المغطى بأذونات خروج (غير الملغاة). التأخير بعد ' + gpLate() + ' أيام.' };
}, { asOf: true });

R('x-noinv', 'خروج البضاعة', 'خروج بدون بيان بيع', F => {
  const rows = exitFilter(F).filter(r => !['sale', 'trf'].includes(r.kind)).map(r => ({ ...r, k: EXIT_KINDS[r.kind], br: branchName(r.b) }));
  const forced = (S.gatePasses || []).filter(g => g.force && inP(g.date, F) && inB(g.branch, F));
  return { kpis: [{ t: 'حركات', v: rows.length }, { t: 'أذونات بتجاوز المطابقة', v: forced.length, cls: forced.length ? 'warn' : '' }], cols: xcols(C('date', 'التاريخ'), C('docNo', 'المستند'), C('k', 'السبب'), C('code', 'الرقم'), C('name', 'الصنف'), C('qty', 'الكمية', 'num'), C('unit', 'الوحدة'), xCost() && C('val', 'التكلفة', 'money'), C('party', 'الجهة'), C('br', 'الفرع'), C('by', 'المنفّذ'), C('ap', 'المعتمد')), rows, total: totals(rows, ['qty', 'val']), note: 'كل خروج مو بيع ولا تحويل: صرف مشاريع، عينات، استخدام داخلي، تالف، مفقود، فروقات جرد، مرتجع مورد.' };
});
xGroupRep('x-kind', 'الخروج حسب السبب', r => r.kind, k => EXIT_KINDS[k], 'السبب');
xGroupRep('x-prod', 'الخروج حسب رقم الصنف', r => r.prod || r.code, k => k + ' ' + (typeof prodName === 'function' ? prodName(k) || '' : ''), 'رقم الصنف', ['dept']);
xGroupRep('x-item', 'الخروج حسب الصنف', r => r.code + ' ' + r.name, null, 'الصنف', ['dept', 'prod']);
xGroupRep('x-dept', 'الخروج حسب المجموعة', r => r.dept || '—', null, 'المجموعة');
xGroupRep('x-branch', 'الخروج حسب الفرع (المستودع)', r => r.b, branchName, 'الفرع');
xGroupRep('x-seller', 'الخروج حسب البائع', r => r.seller || '—', null, 'البائع');
xGroupRep('x-by', 'الخروج حسب الموظف المنفّذ', r => r.by || '—', null, 'الموظف');
xGroupRep('x-cust', 'الخروج حسب العميل / الجهة', r => r.party || '—', null, 'الجهة');
xGroupRep('x-project', 'الخروج حسب المشروع', r => r.project || '—', k => (S.projects.find(p => p.id === k) || {}).name || 'بدون مشروع', 'المشروع', ['project']);
xGroupRep('x-daily', 'الخروج اليومي', r => r.date, null, 'اليوم', [], true);
/** بيان البيع المرتبط بسند التسليم (لطريقة الدفع والسعر) */
function xInvOf() {
  const m = new Map();
  for (const d of S.docs) if (d.type === 'inv' && live(d)) for (const l of d.lines || []) if (l.src && l.src.id && !m.has(l.src.id)) m.set(l.src.id, d);
  return m;
}
const xPayLabel = inv => !inv ? '' : payLabel(inv) + (inv.method === 'credit' && num(inv.paid) > 0 ? ' (دفعة ' + fmt(num(inv.paid)) + ')' : '');
const XPOPT = ['طريقة الدفع', [['', 'كل طرق الدفع'], ...Object.entries(PAY), ['none', 'بدون بيان بيع (تحويل/صرف/تالف)']]];
R('x-daily-d', 'خروج البضاعة', 'الخروج اليومي (تفصيلي: الأصناف والدفع والاعتمادات)', F => {
  const invOf = xInvOf(), cost = xCost(), det = [];
  for (const r of exitFilter({ ...F, opt: '' })) {
    const d = r.d || {}, inv = d.type === 'inv' ? d : d.type === 'dn' ? invOf.get(d.id) : null;
    const payK = inv ? inv.method : 'none';
    if (F.opt && F.opt !== payK) continue;
    let price = r.price, sales = r.sales;
    if (d.type === 'dn' && inv) { const ln = (inv.lines || []).find(l => l.src && l.src.id === d.id && l.itemId === r.m.itemId); if (ln) { price = num(ln.price); sales = r2(price * r.qty); } }
    const aps = [d.approvedBy ? (d.type === 'iss' ? 'صرف: ' : d.type === 'adj' ? 'تسوية: ' : '') + d.approvedBy : '', (inv || d).discApprovedBy ? 'خصم: ' + (inv || d).discApprovedBy : ''].filter(Boolean).join(' · ');
    const gs = gpsOf(d.id).filter(gpDone);
    det.push({ date: r.date, time: r.time, docNo: r.docNo + (d.type === 'dn' && inv ? ' ← ' + inv.no : ''), k: EXIT_KINDS[r.kind], code: r.code, name: r.name, roll: r.roll, qty: r.qty, unit: r.unit, val: r.val, price, sales: sales === '' ? '' : sales,
      pay: inv ? xPayLabel(inv) : d.type === 'dn' ? 'لم تُفوتر بعد' : '—', payK, party: r.party, seller: r.seller, ap: aps || '—',
      prep: gs.map(g => g.prepBy).filter(Boolean).join('، '), out: gs.map(g => (g.outBy || '') + ' ' + gpT(g.outAt).slice(-8, -3) + (g.force ? ' (تجاوز: ' + g.force.by + ')' : '')).join('، '), door: r.door ? GP_DOOR[r.door] : '—' });
  }
  det.sort((a, b) => b.date.localeCompare(a.date) || b.time.localeCompare(a.time));
  // مبيعات كل طريقة دفع (من بيانات البيع نفسها، مرة واحدة لكل بيان بيع)
  const payDay = {}, payAll = {}, seen = new Set();
  for (const r of det) if (r.payK !== 'none' && r.sales !== '') { const k = r.date + '|' + r.payK; payDay[k] = (payDay[k] || 0) + num(r.sales); payAll[r.payK] = (payAll[r.payK] || 0) + num(r.sales); seen.add(r.date); }
  const rows = []; let cur = null, buf = [];
  const flush = () => {
    if (!cur) return;
    rows.push(...buf);
    const pays = Object.keys(PAY).filter(k => payDay[cur + '|' + k]).map(k => PAY[k] + ' ' + fmt(r2(payDay[cur + '|' + k]))).join(' · ');
    rows.push({ date: '', time: '', docNo: 'مجموع ' + cur, k: '', code: '', name: new Set(buf.map(x => x.docNo)).size + ' مستند · ' + buf.length + ' سطر', roll: '', qty: r3(sum(buf, 'qty')), unit: '', val: r2(sum(buf, 'val')), price: '', sales: r2(sum(buf, x => num(x.sales))), pay: pays || '—', party: '', seller: '', ap: '', prep: '', out: '', door: '' });
  };
  for (const r of det) { if (r.date !== cur) { flush(); cur = r.date; buf = []; } buf.push(r); }
  flush();
  const tSales = r2(sum(det, x => num(x.sales)));
  return {
    kpis: [{ t: 'الأيام', v: new Set(det.map(r => r.date)).size }, { t: 'سطور الخروج', v: det.length }, { t: 'المبيعات', v: money(tSales) },
      ...Object.keys(PAY).filter(k => payAll[k]).map(k => ({ t: PAY[k], v: money(r2(payAll[k])) })), ...(cost ? [{ t: 'التكلفة', v: money(r2(sum(det, 'val'))) }] : [])],
    cols: xcols(C('date', 'التاريخ'), C('time', 'الوقت'), C('docNo', 'المستند'), C('k', 'النوع'), C('code', 'الرقم'), C('name', 'الصنف'), C('roll', 'الرول'), C('qty', 'الكمية', 'num'), C('unit', 'الوحدة'), cost && C('val', 'التكلفة', 'money'), C('price', 'سعر البيع', 'money'), C('sales', 'المبيعات', 'money'), C('pay', 'طريقة الدفع'), C('party', 'الجهة'), C('seller', 'البائع'), C('ap', 'المعتمد'), C('prep', 'جهّز البضاعة'), C('out', 'اعتمد الخروج')),
    rows, total: { qty: r3(sum(det, 'qty')), val: r2(sum(det, 'val')), sales: tSales },
    note: 'كل يوم أصنافه ثم سطر «مجموع اليوم» فيه المبيعات لكل طريقة دفع. سند التسليم يأخذ طريقة الدفع والسعر من بيان بيعه. «المعتمد» = اعتماد الصرف/التسوية/الخصم برقم مدير؛ «اعتمد الخروج» = من اعتمد إذن الخروج من الباب ووقته. الكمية تجمع المتر والقطعة معاً — للفصل استخدم «الخروج اليومي».'
  };
}, { f: ['opt', 'dept', 'prod', 'text'], opts: XPOPT, ft: 'بحث (صنف/رول/مستند/عميل)' });
xGroupRep('x-outmonthly', 'الخروج الشهري', r => monthOf(r.date), null, 'الشهر', [], true);
xGroupRep('x-yearly', 'الخروج السنوي', r => r.date.slice(0, 4), null, 'السنة', [], true);
R('x-cost', 'خروج البضاعة', 'تكلفة البضاعة الخارجة حسب الحساب', F => {
  const g = {};
  for (const r of exitFilter(F)) { const a = r.kind === 'sale' || r.kind === 'project' ? DL(r.dept, 'cogs') : r.kind === 'sample' ? L('sampleExp') : r.kind === 'internal' ? L('internalUse') : r.kind === 'damage' ? L('invDamage') : r.kind === 'lost' ? L('invLost') : r.kind === 'trf' ? L('transit') : r.kind === 'pret' ? L('ap') : L('invShort'); const k = a + '|' + r.kind; const o = g[k] || (g[k] = { acc: accLabel(a), k: EXIT_KINDS[r.kind], val: 0, n: 0 }); o.val += r.val; o.n++; }
  const rows = Object.values(g).map(o => ({ ...o, val: r2(o.val) })).sort((a, b) => b.val - a.val);
  return { cols: [C('acc', 'الحساب المدين'), C('k', 'النوع'), C('n', 'الحركات', 'num'), C('val', 'التكلفة', 'money')], rows, total: totals(rows, ['n', 'val']), note: 'التكلفة بالمتوسط المرجّح وقت الخروج، والحساب المدين حسب طبيعة الحركة؛ الدائن دائماً مخزون القسم.' };
}, { cost: true });
R('x-trf', 'خروج البضاعة', 'التحويلات: المرسل مقابل المستلم', F => {
  const rows = docsOf('trf', d => d.status !== 'draft' && inP(d.date, F) && (!F.b || d.branch === F.b || d.toBranch === F.b)).map(d => {
    const out = r3(-sum(S.moves.filter(m => m.refId === d.id && m.branch === d.branch && m.qty < 0 && m.note !== 'إلغاء'), 'qty')), inn = r3(sum(S.moves.filter(m => m.refId === d.id && m.branch === d.toBranch && m.qty > 0 && m.note !== 'إلغاء'), 'qty'));
    return { no: d.no, date: d.date, f: branchName(d.branch), to: branchName(d.toBranch), out, inn, diff: r3(out - inn), st: STATUS[d.status], door: GP_DOOR[gpDoor(d)] || '—' };
  });
  return { cols: [C('no', 'التحويل'), C('date', 'التاريخ'), C('f', 'من'), C('to', 'إلى'), C('out', 'المرسل', 'num'), C('inn', 'المستلم', 'num'), C('diff', 'الفرق', 'num'), C('st', 'الحالة'), C('door', 'الباب')], rows, total: totals(rows, ['out', 'inn', 'diff']), note: 'التحويل ينقل قيمة المخزون بين الفروع عن طريق «بضاعة في الطريق» ولا يُحتسب مبيعات.' };
});
R('x-damage', 'خروج البضاعة', 'التالف والمفقود', F => { const rows = exitFilter({ ...F, opt: '' }).filter(r => ['damage', 'lost'].includes(r.kind)).map(r => ({ ...r, k: EXIT_KINDS[r.kind] })); return { cols: xcols(C('date', 'التاريخ'), C('docNo', 'المحضر'), C('k', 'النوع'), C('code', 'الرقم'), C('name', 'الصنف'), C('roll', 'الرول'), C('qty', 'الكمية', 'num'), C('unit', 'الوحدة'), xCost() && C('val', 'الخسارة', 'money'), C('by', 'المنفّذ'), C('ap', 'المعتمد')), rows, total: totals(rows, ['qty', 'val']), note: 'محاضر التسوية بسبب «تالف» أو «مفقود» — تحتاج اعتماد مدير.' }; });
R('x-samples', 'خروج البضاعة', 'العينات المجانية', F => { const rows = exitFilter({ ...F, opt: 'sample' }); return { cols: xcols(C('date', 'التاريخ'), C('docNo', 'الإذن'), C('code', 'الرقم'), C('name', 'الصنف'), C('qty', 'الكمية', 'num'), C('unit', 'الوحدة'), xCost() && C('val', 'التكلفة', 'money'), C('party', 'الجهة'), C('ap', 'المعتمد')), rows, total: totals(rows, ['qty', 'val']), note: 'التكلفة على حساب العينات المجانية (تسويق).' }; });
R('x-internal', 'خروج البضاعة', 'الاستخدام الداخلي', F => { const rows = exitFilter({ ...F, opt: 'internal' }); return { cols: xcols(C('date', 'التاريخ'), C('docNo', 'الإذن'), C('code', 'الرقم'), C('name', 'الصنف'), C('qty', 'الكمية', 'num'), C('unit', 'الوحدة'), xCost() && C('val', 'التكلفة', 'money'), C('party', 'الجهة'), C('ap', 'المعتمد')), rows, total: totals(rows, ['qty', 'val']), note: 'بضاعة استُخدمت داخل الشركة (فرش معرض/مكتب) — على حساب «بضاعة مستخدمة داخلياً».' }; });
R('x-cancel', 'خروج البضاعة', 'حركات الخروج الملغاة والمعكوسة', F => { const rows = exitRows().filter(r => r.st === 'ملغي' && inP(r.date, F) && inB(r.b, F)).map(r => ({ ...r, k: EXIT_KINDS[r.kind], why: (r.d && r.d.cancelReason) || '', cb: (r.d && r.d.cancelledBy) || '' })); return { cols: xcols(C('date', 'التاريخ'), C('docNo', 'المستند'), C('k', 'النوع'), C('code', 'الرقم'), C('name', 'الصنف'), C('qty', 'الكمية', 'num'), xCost() && C('val', 'التكلفة', 'money'), C('cb', 'ألغاه'), C('why', 'السبب')), rows, total: totals(rows, ['qty', 'val']), note: 'حركات خروج أُلغي مستندها؛ كل وحدة لها حركة عكسية بنفس الكمية والتكلفة (ما فيه حذف).' }; });
R('x-vs-sales', 'خروج البضاعة', 'الخروج مقابل المبيعات (شهري)', F => {
  const g = {};
  for (const d of docsOf('inv', d => live(d) && inP(d.date, F) && inB(d.branch, F))) { const o = g[monthOf(d.date)] || (g[monthOf(d.date)] = { m: monthOf(d.date), sales: 0, cogs: 0, exitAll: 0, door: 0, gq: 0 }); o.sales += docTotals(d).net; }
  for (const r of exitFilter(F)) { const o = g[monthOf(r.date)] || (g[monthOf(r.date)] = { m: monthOf(r.date), sales: 0, cogs: 0, exitAll: 0, door: 0, gq: 0 }); o.exitAll += r.val; if (r.kind === 'sale') o.cogs += r.val; }
  for (const gp of (S.gatePasses || []).filter(x => gpDone(x) && inP(x.date, F) && inB(x.branch, F))) { const o = g[monthOf(gp.date)] || (g[monthOf(gp.date)] = { m: monthOf(gp.date), sales: 0, cogs: 0, exitAll: 0, door: 0, gq: 0 }); o.door += sum(gp.lines, l => num(l.out) * num((item(l.itemId) || {}).cost)); o.gq++; }
  const rows = Object.values(g).sort(by(o => o.m)).map(o => ({ m: o.m, sales: r2(o.sales), cogs: r2(o.cogs), mg: o.sales ? r2((o.sales - o.cogs) / o.sales * 100) : 0, exitAll: r2(o.exitAll), other: r2(o.exitAll - o.cogs), gq: o.gq, door: r2(o.door) }));
  return { cols: [C('m', 'الشهر'), C('sales', 'صافي المبيعات', 'money'), C('cogs', 'تكلفة المبيعات الخارجة', 'money'), C('mg', 'هامش %', 'pct'), C('other', 'خروج غير البيع', 'money'), C('exitAll', 'إجمالي الخروج', 'money'), C('gq', 'أذونات خرجت', 'num'), C('door', 'قيمة الخارج من الباب', 'money')], rows, total: totals(rows, ['sales', 'cogs', 'other', 'exitAll', 'gq', 'door']), note: 'يقارن بيانات البيع بتكلفة الخروج الفعلي من المخزون وبما خرج من الباب بأذونات معتمدة.' };
}, { cost: true });
R('x-gps', 'خروج البضاعة', 'سجل أذونات الخروج (الباب)', F => {
  const rows = (S.gatePasses || []).filter(g => inP(g.date, F) && inB(g.branch, F) && (!F.text || smartMatch([g.no, g.srcNo, g.party, (g.transport || {}).driver, (g.transport || {}).plate].join(' '), F.text))).sort(by(g => g.reqAt || '', true)).map(g => ({ no: g.no, src: g.srcNo, date: g.date, p: g.party, br: branchName(g.branch), q: r3(sum(g.lines, l => num(l.out))), m: g.lines.filter(l => l.ok).length + '/' + g.lines.length, f: g.force ? g.force.by + ': ' + g.force.reason : '', tr: GP_TR[(g.transport || {}).type] || '', drv: (g.transport || {}).driver || '', plate: (g.transport || {}).plate || '', req: g.reqBy, prep: g.prepBy || '', out: g.outBy || '', at: gpT(g.outAt), recv: g.recvName || '', st: GP_ST[g.status] }));
  return { cols: [C('no', 'الإذن'), C('src', 'المستند'), C('date', 'التاريخ'), C('p', 'الجهة'), C('br', 'الفرع'), C('q', 'الكمية', 'num'), C('m', 'المطابقة'), C('f', 'التجاوز'), C('tr', 'النقل'), C('drv', 'السائق'), C('plate', 'اللوحة'), C('req', 'طلبه'), C('prep', 'جهّزه'), C('out', 'اعتمد الخروج'), C('at', 'وقت الخروج'), C('recv', 'المستلم'), C('st', 'الحالة')], rows, total: totals(rows, ['q']), note: 'إذن الخروج رقابي: يثبت الخروج الفعلي من الباب ولا يحرّك المخزون.' };
}, { f: ['text'], ft: 'بحث (إذن/مستند/سائق/لوحة)' });
R('x-drivers', 'خروج البضاعة', 'أداء السائقين والسيارات', F => {
  const g = {};
  for (const gp of (S.gatePasses || []).filter(x => gpDone(x) && inP(x.date, F) && inB(x.branch, F))) { const tr = gp.transport || {}, k = (tr.driver || GP_TR[tr.type] || '—') + '|' + (tr.plate || ''); const o = g[k] || (g[k] = { d: tr.driver || GP_TR[tr.type] || '—', plate: tr.plate || '', n: 0, qm: 0, qp: 0, days: new Set() }); o.n++; o.days.add(gp.date); for (const l of gp.lines) { if ((item(l.itemId) || {}).unit === 'قطعة') o.qp += num(l.out); else o.qm += num(l.out); } }
  const rows = Object.values(g).map(o => ({ d: o.d, plate: o.plate, n: o.n, days: o.days.size, qm: r3(o.qm), qp: r3(o.qp) })).sort((a, b) => b.n - a.n);
  return { cols: [C('d', 'السائق / النقل'), C('plate', 'اللوحة'), C('n', 'المشاوير', 'num'), C('days', 'أيام العمل', 'num'), C('qm', 'الكمية (م)', 'num'), C('qp', 'الكمية (قطعة)', 'num')], rows, total: totals(rows, ['n', 'qm', 'qp']), note: 'من أذونات الخروج المعتمدة.' };
});
R('x-mismatch', 'خروج البضاعة', 'فروقات المطابقة والتجاوزات', F => {
  const rows = [];
  for (const g of (S.gatePasses || []).filter(x => gpLive(x) && inP(x.date, F) && inB(x.branch, F))) for (const l of g.lines) if (num(l.out) > 0 && !l.ok) { const it = item(l.itemId) || {}; rows.push({ no: g.no, src: g.srcNo, date: g.date, code: it.code, name: it.name, roll: (roll(l.rollId) || {}).no || '', out: l.out, sc: num(l.sc), f: g.force ? g.force.by : '', why: g.force ? g.force.reason : '', st: GP_ST[g.status] }); }
  return { cols: [C('no', 'الإذن'), C('src', 'المستند'), C('date', 'التاريخ'), C('code', 'الرقم'), C('name', 'الصنف'), C('roll', 'الرول'), C('out', 'المطلوب خروجه', 'num'), C('sc', 'الممسوح', 'num'), C('f', 'اعتمد التجاوز'), C('why', 'السبب'), C('st', 'حالة الإذن')], rows, total: totals(rows, ['out', 'sc']), note: 'أسطر خرجت أو جاهزة بدون مسح مطابق — كل تجاوز له معتمد وسبب.' };
});
R('x-remnants', 'خروج البضاعة', 'قص الرولات والبواقي الناتجة', F => {
  const mc = num(S.settings.minCut) || 5;
  const rows = exitFilter(F).filter(r => r.roll).map(r => ({ ...r, k: EXIT_KINDS[r.kind], flag: r.after <= 0.0001 ? 'انتهى' : r.after < mc ? 'بواقي (أقل من ' + mc + ')' : '' }));
  return { kpis: [{ t: 'عمليات قص', v: rows.length }, { t: 'رولات صارت بواقي', v: rows.filter(r => r.flag.startsWith('بواقي')).length, cls: 'warn' }], cols: [C('date', 'التاريخ'), C('docNo', 'المستند'), C('k', 'النوع'), C('roll', 'الرول'), C('name', 'الصنف'), C('before', 'قبل', 'num'), C('qty', 'المقصوص', 'num'), C('after', 'بعد', 'num'), C('flag', 'ملاحظة')], rows, total: totals(rows, ['qty']), note: 'البواقي = الرول اللي صار أقل من حد القص في الإعدادات — بيعها كبواقي أو حوّلها عينات.' };
});

// خيار «إظهار التكلفة» لكل تقارير الخروج (ما عدا تقارير التكلفة نفسها)
REPORTS.filter(r => r.cat === 'خروج البضاعة' && !r.cost).forEach(r => r.f.push('xc'));

// بدون فقرة «طريقة الحساب» في تقارير الخروج (طلب المالك)
REPORTS.filter(r => r.cat === 'خروج البضاعة').forEach(r => { const run = r.run; r.run = F => { const o = run(F); if (o) delete o.note; return o; }; });
// توقيع مسؤول الفرع والمحاسب أسفل كل صفحة في طباعة تقارير الخروج
REPORTS.filter(r => r.cat === 'خروج البضاعة').forEach(r => { r.psigs = ['مسؤول الفرع', 'المحاسب']; });
