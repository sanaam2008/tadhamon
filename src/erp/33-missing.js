/* =====================================================================
   أصناف ناقصة (سعر / كمية / تكلفة) — إدخال يدوي سريع
   - السعر يُحفظ مباشرة (سجل الأسعار + «سعر خاص» إذا يختلف عن سعر رقم الصنف)
   - الكمية + التكلفة تُرحّل رصيد افتتاحي (OB) للفرع المختار بقيد واحد متوازن
   ===================================================================== */
route('missing', () => {
  guard('inventory'); setTitle('أصناف ناقصة — سعر وكمية');
  const cost = canCost(), setP = canSetPrice(), bs = myBranches(), q = CUR.q;
  let B = q.get('b') || defaultBranch(); if (!bs.some(b => b.id === B)) B = (bs[0] || {}).id;
  const st = { k: q.get('k') || 'any', d: q.get('d') || '', g: q.get('g') || '', s: q.get('s') || '' };
  const sm = stockMap(B), qAll = {}; for (const b of S.branches) { const m = stockMap(b.id); for (const id in m) qAll[id] = (qAll[id] || 0) + m[id]; }
  const miss = it => ({ p: !(num(it.price) > 0), q: isStock(it) && !(qAll[it.id] > 0), c: isStock(it) && !(num(it.cost) > 0) });
  const all = S.items.filter(it => it.active !== false && it.unit !== 'خدمة'), cnt = k => all.filter(it => miss(it)[k]).length;
  const pool = () => all.filter(it => { const m = miss(it); return st.k === 'p' ? m.p : st.k === 'q' ? m.q : st.k === 'c' ? m.c : (m.p || m.q || m.c); })
    .filter(it => (!st.d || it.dept === st.d) && (!st.g || prodOf(it) === st.g) && (!st.s || smartMatch(it.code + ' ' + it.name, st.s))).sort(by(it => String(it.code)));
  view().innerHTML = `<div class="card"><div class="kpis mini">${dkpi('بدون سعر بيع', cnt('p'), { cls: cnt('p') ? 'warn' : 'ok' })}${dkpi('بدون رصيد', cnt('q'), { cls: cnt('q') ? 'warn' : 'ok' })}${cost ? dkpi('بدون تكلفة', cnt('c'), { cls: cnt('c') ? 'warn' : 'ok' }) : ''}</div>
    <div class="toolbar"><select id="ms-k">${[['any', 'كل الناقص'], ['p', 'بدون سعر'], ['q', 'بدون رصيد'], ...(cost ? [['c', 'بدون تكلفة']] : [])].map(([v, t]) => opt(v, t, st.k)).join('')}</select>
      <select id="ms-d">${opt('', 'كل المجموعات', st.d)}${DEPTS.map(d => opt(d, d, st.d)).join('')}</select>
      <input id="ms-g" list="ms-gl" dir="ltr" placeholder="رقم الصنف" value="${esc(st.g)}" style="max-width:130px"><datalist id="ms-gl">${Object.keys(prodIndex()).sort().map(g => `<option value="${g}">${esc(prodName(g))}</option>`).join('')}</datalist>
      <input type="search" id="ms-s" placeholder="بحث بالرقم أو الاسم" value="${esc(st.s)}" style="max-width:220px">
      ${cost ? `<label class="small">فرع الرصيد <select id="ms-b">${bs.map(b => opt(b.id, b.name, B)).join('')}</select></label>` : ''}</div>
    <p class="muted small">اكتب السعر و/أو الكمية والتكلفة للأصناف اللي تبيها ثم «حفظ». السعر شامل الضريبة${cost ? '، والتكلفة للوحدة بدون ضريبة، والكمية تنضاف رصيد افتتاحي لـ«' + esc(branchName(B)) + '». للرولات تقدر تكتب أطوال الرولات مفصولة بفاصلة (اختياري، وإلا تنحسب رول واحد)' : ''}. الخانة الفاضية ما تتغير.</p>
    <div id="ms-t"></div><div class="toolbar"><button class="btn primary" id="ms-save" disabled>حفظ (<span id="ms-n">0</span>)</button><span class="muted small" id="ms-c"></span></div></div>`;
  const draft = {};
  const inp = (it, k, ph, w = 90) => `<input class="ms-i" data-id="${it.id}" data-k="${k}" type="${k === 'rolls' ? 'text' : 'number'}" step="any" min="0" placeholder="${esc(ph)}" value="${esc((draft[it.id] || {})[k] ?? '')}" style="width:${w}px">`;
  const draw = () => {
    const xs = pool(), show = xs.slice(0, 300);
    $('#ms-c').textContent = xs.length + ' صنف' + (xs.length > 300 ? ' — يعرض أول 300، ضيّق الفلتر' : '');
    $('#ms-t').innerHTML = `<div class="tbl-wrap"><table class="tbl"><thead><tr><th>الرقم</th><th>الصنف</th><th>الوحدة</th><th>رصيد الفرع</th><th>سعر البيع</th>${cost ? '<th>الكمية</th><th>التكلفة</th><th>أطوال الرولات</th>' : ''}</tr></thead><tbody>${show.map(it => {
      const ip = prodInherit({ ...it, ownPrice: false });
      return `<tr class="${draft[it.id] ? 'hl' : ''}"><td><bdi dir="ltr">${esc(it.code)}</bdi></td><td>${esc(it.name)}${isMiscItem(it) ? ' <small class="muted">متنوع</small>' : ''}</td><td>${esc(it.unit || '')}</td><td class="n">${isStock(it) ? fmtQ(sm[it.id] || 0) : '—'}</td>
        <td>${setP ? inp(it, 'price', num(it.price) ? String(it.price) : ip != null ? 'الموحد ' + ip : '', 100) : money(it.price)}</td>
        ${cost ? `<td>${isStock(it) ? inp(it, 'qty', '') : '—'}</td><td>${isStock(it) ? inp(it, 'cost', num(it.cost) ? String(r2(it.cost)) : '') : '—'}</td><td>${isRollItem(it) ? inp(it, 'rolls', 'مثل 25,30', 110) : ''}</td>` : ''}</tr>`;
    }).join('') || `<tr><td colspan="8" class="muted">ما فيه أصناف ناقصة بهذا الفلتر 👍</td></tr>`}</tbody></table></div>`;
    $$('.ms-i').forEach(i => i.oninput = () => {
      const id = i.dataset.id, o = draft[id] || (draft[id] = {});
      if (i.value === '') delete o[i.dataset.k]; else o[i.dataset.k] = i.value;
      if (!Object.keys(o).length) delete draft[id];
      i.closest('tr').classList.toggle('hl', !!draft[id]); const n = Object.keys(draft).length; $('#ms-n').textContent = n; $('#ms-save').disabled = !n;
    });
  };
  const params = () => { const p = new URLSearchParams({ k: $('#ms-k').value, d: $('#ms-d').value, g: $('#ms-g').value.trim(), s: $('#ms-s').value.trim(), b: $('#ms-b') ? $('#ms-b').value : B }); for (const [k, v] of [...p]) if (!v) p.delete(k); return p; };
  const refilter = () => { st.k = $('#ms-k').value; st.d = $('#ms-d').value; st.g = $('#ms-g').value.trim(); st.s = $('#ms-s').value.trim(); draw(); try { history.replaceState(null, '', '#/missing?' + params()); } catch (e) { } };
  $('#ms-k').onchange = $('#ms-d').onchange = $('#ms-g').onchange = refilter; liveInput($('#ms-s'), refilter);
  if ($('#ms-b')) $('#ms-b').onchange = async () => { if (Object.keys(draft).length && !await confirmBox('تغيير الفرع يمسح المدخلات غير المحفوظة. متأكد؟')) { $('#ms-b').value = B; return; } go('#/missing?' + params()); };
  $('#ms-save').onclick = async () => {
    const pc = [], ob = [], bad = [], cc = [];
    for (const [id, o] of Object.entries(draft)) {
      const it = item(id); if (!it) continue;
      if (o.price !== undefined && num(o.price) > 0 && r2(num(o.price)) !== r2(num(it.price))) pc.push({ it, price: r2(num(o.price)) });
      if (o.qty !== undefined && num(o.qty) > 0) {
        const c = o.cost !== undefined ? num(o.cost) : num(it.cost);
        if (!(c > 0)) { bad.push(it.code + ' بدون تكلفة'); continue; }
        if (o.rolls && isRollItem(it)) { const t = r3(sum(parseRolls(o.rolls, num(o.qty)))); if (Math.abs(t - num(o.qty)) > 0.001) { bad.push(it.code + ': مجموع الرولات ' + t + ' ≠ ' + o.qty); continue; } }
        ob.push({ itemId: id, qty: r3(num(o.qty)), cost: r2(c), price: r2(c), rolls: o.rolls || '' });
      } else if (o.cost !== undefined && num(o.cost) > 0) {
        if (qAll[id] > 0) { bad.push(it.code + ': عليه رصيد — غيّر تكلفته من «التكلفة والأسعار»'); continue; }
        cc.push({ it, c: r2(num(o.cost)) });
      }
    }
    if (bad.length) return toast('صحّح: ' + bad.slice(0, 3).join('، ') + (bad.length > 3 ? '…' : ''), 'err');
    if (!pc.length && !ob.length && !cc.length) return toast('ما فيه شي يتحفظ', 'warn');
    const v = r2(sum(ob, l => l.qty * l.cost));
    if (ob.length && !await confirmBox(`ترحيل رصيد افتتاحي لـ«${branchName(B)}»: ${ob.length} صنف بقيمة ${money(v)} (مدين المخزون / دائن الأرصدة الافتتاحية)${pc.length ? ` + تحديث ${pc.length} سعر` : ''}؟`)) return;
    try {
      let no = '';
      if (ob.length) { const d = { id: uid(), type: 'ob', date: today(), branch: B, status: 'draft', notes: 'إدخال يدوي — أصناف ناقصة', lines: ob }; S.docs.push(d); postDoc(d); no = d.no; }
      for (const x of cc) { x.it.cost = x.c; x.it.lastCost = x.c; }
      if (pc.length) { costApply(pc, { reason: 'إدخال يدوي — أصناف ناقصة' }); for (const c of pc) { const ip = prodInherit({ ...c.it, ownPrice: false }); if (ip != null) c.it.ownPrice = r2(ip) !== r2(c.price); } }
      logAct('إدخال أصناف ناقصة', `${pc.length} سعر، ${ob.length} رصيد، ${cc.length} تكلفة ${no}`, no); commit();
      toast(`تم: ${pc.length} سعر${ob.length ? ' + رصيد افتتاحي ' + no + ' (' + ob.length + ' صنف)' : ''}${cc.length ? ' + ' + cc.length + ' تكلفة' : ''}`, 'ok');
      ROUTES.missing();
    } catch (e) { console.error(e); toast(e.message || String(e), 'err'); }
  };
  draw();
});
