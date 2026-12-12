/* =====================================================================
   بيانات الأصناف — صفحة كاملة لكل صنف (#/item/<id>?t=<tab>)
   رأس فيه الصورة والاسم والرقم والسعر ومؤشرات حية، قائمة تبويبات جانبية،
   وعمود للرصيد حسب الفرع والرولات وسجل الصنف.
   - حفظ أي تبويب يمر على نفس قواعد بطاقة الصنف (الباركود المكرر، سعر رقم الصنف، سجل الأسعار، السجل)
   - تعديل الرقم الكامل وإنشاء صنف جديد عبر منشئ الرقم (itemModal) لنفس التحققات
   - التكلفة وأسعار الشراء لصاحب صلاحية التكلفة فقط
   ===================================================================== */
const IC_TABS = [
  ['main', '📋', 'البيانات الرئيسية'], ['units', '📐', 'وحدات الصنف'], ['prices', '🏷', 'الأسعار'], ['cost', '🔒', 'التكلفة', () => canCost()],
  ['supp', '🚚', 'الموردين'], ['-'], ['moves', '🔁', 'الحركة والأرصدة'], ['rolls', '🧵', 'الرولات', it => isRollItem(it) || S.rolls.some(r => r.itemId === it.id)],
  ['stats', '📈', 'بيانات تحليلية'], ['-'], ['other', '🗂', 'بيانات أخرى'], ['log', '📜', 'سجل التغييرات']
];
const IC_LBL = { name: 'الاسم', nameEn: 'الاسم الأجنبي', barcode: 'الباركود', barcodes: 'باركودات إضافية', ref: 'رقم المرجع', color: 'اللون', colorNo: 'رقم اللون', width: 'العرض', size: 'المقاس', material: 'الخامة', thick: 'السماكة', origin: 'المنشأ', brand: 'الماركة', pattern: 'النقشة', unit: 'الوحدة', minQty: 'الحد الأدنى', maxQty: 'الحد الأعلى', binLoc: 'موقع التخزين', warrantyMonths: 'الضمان', noRolls: 'تتبع الرولات', web: 'الظهور في الموقع', active: 'الحالة', stopReason: 'سبب الإيقاف', price: 'السعر', oldPrice: 'السعر قبل العرض', ownPrice: 'السعر الخاص', targetMargin: 'الهامش المستهدف', supplierId: 'المورد', desc: 'وصف الموقع', notes: 'ملاحظات' };
const icOrder = () => S.items.slice().sort(by(i => String(i.code || '')));
const icLog = it => S.log.filter(l => l.ref === it.id || (it.code && /صنف/.test(l.action) && String(l.detail || '').startsWith(it.code + ' ')));
const icKind = it => it.unit === 'خدمة' ? 'خدمة (بدون مخزون)' : isRollItem(it) ? 'مخزني برولات' : it.unit === 'قطعة' ? 'مخزني بالقطعة' : 'مخزني';
const icIn = (k, label, v, o = {}) => `<label class="ic-in ${o.cls || ''}"><span>${esc(label)}</span>${o.html || `<input name="${k}" ${o.type ? `type="${o.type}"` : ''} ${o.type === 'number' ? 'step="0.01" data-num="1"' : ''} value="${esc(v ?? '')}" ${o.ro ? 'readonly' : ''} ${o.ltr ? 'dir="ltr"' : ''} ${o.ph ? `placeholder="${esc(o.ph)}"` : ''}>`}${o.auto ? '<em>تلقائي من الرقم</em>' : ''}</label>`;
const icTg = (k, t, sub, on, o = {}) => `<label class="ic-tg ${o.dis ? 'dis' : ''}"><div><b>${esc(t)}</b><small>${esc(sub)}</small></div><input type="checkbox" name="${k}" ${on ? 'checked' : ''} ${o.dis ? 'disabled' : ''} ${o.inv ? 'data-inv="1"' : ''}><i></i></label>`;
const icCard = (ic, t, body, sub = '') => `<section class="ic-card"><h3><i>${ic}</i>${esc(t)}${sub ? `<small>${sub}</small>` : ''}</h3>${body}</section>`;
function icSpark(vals, w = 120, h = 26) {
  const mx = Math.max(1, ...vals), n = vals.length - 1 || 1;
  return `<svg width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" aria-hidden="true"><polyline fill="none" stroke="#7dffa0" stroke-width="2" stroke-linejoin="round" points="${vals.map((v, i) => `${r2(i * w / n)},${r2(h - 3 - v / mx * (h - 6))}`).join(' ')}"/></svg>`;
}
/** مبيعات الصنف (كميات) آخر N يوم مقسّمة أسابيع */
function icSales(it, days = 90) {
  const from = addDays(today(), -days + 1), L = saleLines({ from, to: today() }).filter(l => l.itemId === it.id);
  const wk = Array(Math.ceil(days / 7)).fill(0);
  for (const l of L) { const i = Math.min(wk.length - 1, Math.floor(daysBetween(from, l.date) / 7)); wk[i] += l.qty; }
  return { qty: r3(sum(L, l => l.qty)), val: r2(sum(L, l => l.total)), n: new Set(L.map(l => l.no)).size, wk, L };
}
/** حفظ تعديلات صفحة الصنف بنفس قواعد بطاقة الصنف */
function icSave(it, patch) {
  const before = { price: it.price, oldPrice: it.oldPrice, ownPrice: !!it.ownPrice };
  const o = { ...it, ...patch };
  o.name = String(o.name || '').trim(); if (!o.name) throw new Error('اسم الصنف مطلوب');
  const codes = [o.barcode, ...(o.barcodes || [])].filter(Boolean);
  if (new Set(codes).size !== codes.length) throw new Error('باركود مكرر داخل نفس الصنف');
  for (const b of codes) if (S.items.some(x => x.id !== o.id && (x.barcode === b || itemEan(x) === b || (x.barcodes || []).includes(b)))) throw new Error('الباركود ' + b + ' مستخدم لصنف آخر');
  if (o.active === false && !String(o.stopReason || '').trim()) throw new Error('اكتب سبب الإيقاف');
  if (S.moves.some(m => m.itemId === it.id) && o.unit !== it.unit) throw new Error('لا يمكن تغيير الوحدة لصنف عليه حركات');
  if ('price' in patch) prodPriceOnSave(o, before, false);
  const priceCh = num(before.price) !== num(o.price) || num(before.oldPrice) !== num(o.oldPrice);
  if (priceCh) { o.priceChangedAt = new Date().toISOString(); o.priceCost = num(o.cost); }
  if (num(before.price) !== num(o.price)) priceHistAdd(o, before.price, o.price, 'تعديل يدوي من بيانات الأصناف');
  const nv = v => v === undefined || v === null || v === false || v === '' || (Array.isArray(v) && !v.length) ? '' : typeof v === 'object' ? JSON.stringify(v) : String(v).trim();
  const ch = Object.keys(patch).filter(k => nv(it[k]) !== nv(o[k])).map(k => IC_LBL[k] || k);
  if (!ch.length && !priceCh) return 0;
  Object.assign(it, o, { updatedAt: new Date().toISOString(), updatedBy: (me() || {}).name || '' });
  prodTouch(); logAct('تعديل صنف', it.code + ' ' + it.name + ' — ' + ch.join('، '), it.id); commit();
  return ch.length || 1;
}
/** قراءة حقول النموذج الحالي */
function icRead(f, it) {
  const o = {};
  for (const el of $$('[name]', f)) {
    const k = el.name; if (el.disabled || el.readOnly) continue;
    if (el.type === 'checkbox') o[k] = el.dataset.inv ? !el.checked : el.checked;
    else if (el.type === 'radio') { if (el.checked) o[k] = el.value; }
    else if (el.type === 'number' || el.dataset.num) o[k] = el.value === '' ? (k === 'price' ? 0 : '') : num(el.value);
    else o[k] = el.value.trim();
  }
  if ('barcodes' in o) o.barcodes = String(o.barcodes).split(/[,،\s]+/).map(x => x.trim()).filter(Boolean);
  if ('active' in o && o.active) o.stopReason = '';
  return o;
}
route('item', id => {
  guard('inventory');
  const order = icOrder();
  if (!id) { let last = ''; try { last = sessionStorage.getItem('ic-last') || ''; } catch { } const it0 = item(last) || order[0]; if (!it0) { setTitle('بيانات الأصناف'); view().innerHTML = `<div class="card empty">لا توجد أصناف بعد. <button class="btn primary" id="ic-new0">＋ صنف جديد</button></div>`; $('#ic-new0').onclick = icNew; return; } return goQuiet('#/item/' + it0.id); }
  const it = item(id); if (!it) { setTitle('بيانات الأصناف'); view().innerHTML = `<div class="card empty">الصنف غير موجود. <a href="#/items">قائمة الأصناف</a></div>`; return; }
  try { sessionStorage.setItem('ic-last', it.id); } catch { }
  setTitle('بيانات الأصناف — ' + it.name);
  const tabs = IC_TABS.filter(t => t[0] === '-' || !t[3] || t[3](it)), tab = tabs.some(t => t[0] === CUR.q.get('t')) ? CUR.q.get('t') : 'main';
  const pos = order.findIndex(x => x.id === it.id), nav = i => order[i] ? '#/item/' + order[i].id + (tab !== 'main' ? '?t=' + tab : '') : '';
  const g = prodOf(it), tot = stockQty(it.id), rolls = rollsOf(it.id), resQ = r3(sum(rolls.filter(resActive), r => r.rem)), sl = sysSafe(() => icSales(it));
  const cost = canCost(), ip = sysSafe(() => prodInherit({ ...it, ownPrice: false })), lg = icLog(it).slice().reverse();
  const imgs = Array.isArray(it.imgs) ? it.imgs : [], im = Math.min(+CUR.q.get('img') || 0, Math.max(0, imgs.length - 1));
  const unitT = it.unit === 'م طولي' ? 'م' : it.unit;
  const hero = `<div class="ic-hero">
    <div class="ic-ph"><div class="ic-pic" ${imgs[im] ? `style="background-image:url('${imgs[im]}')"` : ''}>${imgs[im] ? '' : `<span>${esc(it.dept || '')}</span>`}<label class="ic-cam">📷 ${imgs.length ? 'إضافة' : 'صورة'}<input type="file" id="ic-img" accept="image/*" hidden></label>${imgs[im] ? `<button class="ic-del" id="ic-imgdel" title="حذف الصورة">✕</button>` : ''}</div>
      <div class="ic-th">${imgs.map((u, i) => `<a href="#/item/${it.id}?${tab !== 'main' ? 't=' + tab + '&' : ''}img=${i}" class="${i === im ? 'on' : ''}" style="background-image:url('${u}')"></a>`).join('')}${imgs.length < 4 ? `<label class="add" title="إضافة صورة">＋<input type="file" class="ic-img2" accept="image/*" hidden></label>` : ''}</div></div>
    <div class="ic-ttl"><div class="ic-chips">${it.active === false ? '<span class="chip off">موقوف</span>' : '<span class="chip live">نشط</span>'}<span class="chip">المجموعة <b>${esc(it.dept || '—')}</b></span>${g ? `<a class="chip" href="#/product?g=${esc(g)}">رقم الصنف <b dir="ltr">${esc(g)}</b> ${esc(prodName(g))}</a>` : ''}${isRollItem(it) ? '<span class="chip">🧵 يُتتبَّع بالرولات</span>' : ''}${it.web ? '<span class="chip">🌐 في الموقع</span>' : ''}</div>
      <h1>${esc(it.name)}</h1>${it.nameEn ? `<div class="ic-en" dir="ltr">${esc(it.nameEn)}</div>` : ''}
      <div class="ic-code"><bdi dir="ltr">${esc(it.code || '')}</bdi><button class="ic-ed" id="ic-code" title="تعديل الرقم الكامل">✎</button></div>
      <div class="ic-price"><b>${fmt(num(it.price), 2)}</b><small>ر.س / ${esc(unitT)} شامل الضريبة</small>${num(it.oldPrice) > num(it.price) ? `<s>${fmt(num(it.oldPrice), 2)}</s>` : ''}${g && ip != null && !it.ownPrice ? `<span class="tag">سعر رقم الصنف ${esc(g)}</span>` : it.ownPrice ? '<span class="tag own">سعر خاص</span>' : ''}</div></div>
    <div class="ic-kpi">
      <div class="k"><span>الرصيد الكلي</span><b>${fmtQ(tot)} <small>${esc(unitT)}</small></b><small>${rolls.length ? rolls.length + ' رول · ' : ''}${new Set(S.moves.filter(m => m.itemId === it.id).map(m => m.branch)).size} فرع</small></div>
      <div class="k"><span>متاح للبيع</span><b>${fmtQ(r3(tot - resQ))} <small>${esc(unitT)}</small></b><small>${resQ ? fmtQ(resQ) + ' محجوز' : 'لا حجوزات'}</small></div>
      <div class="k"><span>مبيعات 90 يوم</span><b>${fmtQ(sl.qty || 0)} <small>${esc(unitT)}</small></b>${Array.isArray(sl.wk) ? icSpark(sl.wk) : ''}</div>
      <div class="k ${cost ? '' : 'lock'}"><span>متوسط التكلفة ${cost ? '' : '🔒'}</span><b>${cost ? fmt(num(it.cost), 2) : '•••••'}</b><small>${cost ? 'هامش ' + fmt(marginOf(it.price, it.cost), 1) + '%' : 'لصاحب صلاحية التكلفة'}</small></div></div></div>`;
  const bar = `<div class="ic-bar"><span class="ic-crumb"><a href="#/sys/inventory">المخزون</a> › <a href="#/sys/inventory?t=setup">التهيئة</a> › <b>بيانات الأصناف</b></span>
    <div class="ic-srch"><span class="ic-si" aria-hidden="true">🔎</span><input type="search" id="ic-q" placeholder="ابحث برقم الصنف أو الاسم أو الباركود أو اللون أو رقم الرول…" autocomplete="off" aria-label="بحث الأصناف"><button type="button" class="ic-scan" id="ic-scan" title="مسح باركود بالكاميرا">📷 <span>مسح باركود</span></button><kbd title="اضغط / للبحث">/</kbd><div class="ic-sug" id="ic-sug" hidden></div></div>
    <div class="ic-nav"><a href="${nav(0)}" title="الأول">⏮</a><a href="${nav(pos - 1) || '#/item/' + it.id}" title="السابق">›</a><small>${fmt(pos + 1, 0)} / ${fmt(order.length, 0)}</small><a href="${nav(pos + 1) || '#/item/' + it.id}" title="التالي">‹</a><a href="${nav(order.length - 1)}" title="الأخير">⏭</a></div>
    <button class="ib" id="ic-copy" title="نسخ كصنف جديد">⧉</button><button class="ib" id="ic-lbl" title="ملصق باركود">🏷</button><button class="ib" id="ic-prn" title="طباعة / PDF / Excel">🖨</button><a class="ib" href="#/items" title="قائمة الأصناف">☰</a>
    <button class="bt" id="ic-new">＋ جديد</button><button class="bt" id="ic-xl" title="إضافة أصناف من Excel أو لصق">📥 Excel</button><a class="bt" href="#/item-tree" title="المجموعات وأرقام الأصناف والنقل">🌳 المجموعات</a><button class="bt pr" id="ic-save">💾 حفظ</button></div>`;
  const nav2 = `<nav class="ic-tabs">${tabs.map(t => t[0] === '-' ? '<hr>' : `<a href="#/item/${it.id}${t[0] === 'main' ? '' : '?t=' + t[0]}" class="${t[0] === tab ? 'on' : ''}"><i>${t[1]}</i>${esc(t[2])}${t[0] === 'rolls' && rolls.length ? `<em>${rolls.length}</em>` : t[0] === 'log' && lg.length ? `<em>${lg.length}</em>` : ''}</a>`).join('')}</nav>`;
  const hasMv = S.moves.some(m => m.itemId === it.id);
  let body = '';
  if (tab === 'main') {
    body = icCard('🔢', 'التعريف', `<div class="ic-fg">
        ${icIn('', 'الرقم الكامل', '', { html: `<div class="ic-v" dir="ltr">${esc(it.code || '')}</div>`, cls: 'focus' })}${icIn('', 'المجموعة', '', { html: `<div class="ic-v">${esc(it.dept || '—')}</div>`, auto: 1 })}${icIn('', 'رقم الصنف', '', { html: `<div class="ic-v" dir="ltr">${esc(g || (isMiscItem(it) ? 'متنوع' : '—'))}</div>`, auto: 1 })}
        ${icIn('name', 'اسم الصنف', it.name, { cls: 'span2' })}${icIn('nameEn', 'الاسم الأجنبي', it.nameEn, { ltr: 1 })}
        ${icIn('barcode', 'باركود المصنع', it.barcode, { ltr: 1, ph: itemEan(it) })}${icIn('ref', 'رقم المرجع (كود المورد)', it.ref, { ltr: 1 })}${icIn('', 'نوع الصنف', '', { html: `<div class="ic-v">${esc(icKind(it))}</div>` })}</div>`, 'الحقول الذهبية تُملأ تلقائياً من الرقم الكامل ✎')
      + icCard('🎨', 'المواصفات', `<div class="ic-fg">${icIn('color', 'اللون', it.color, { auto: 1 })}${icIn('colorNo', 'رقم اللون / الموديل', it.colorNo, { ltr: 1 })}${icIn('width', 'العرض (م)', it.width, { type: 'number' })}
          ${icIn('size', 'المقاس (للقطع مثل 200×300)', it.size)}${icIn('material', 'الخامة', it.material, { ph: 'بوليستر، PVC، صوف…' })}${icIn('thick', 'السماكة / ارتفاع الوبرة', it.thick)}
          ${icIn('origin', 'المنشأ', it.origin)}${icIn('brand', 'الماركة', it.brand)}${icIn('pattern', 'النقشة / الموسم', it.pattern)}</div>
          <div class="ic-sl">الوحدة الأساسية${hasMv ? ' <small>(ثابتة: على الصنف حركات)</small>' : ''}</div><div class="ic-seg">${UNITS.map(u => `<label><input type="radio" name="unit" value="${esc(u)}" ${it.unit === u ? 'checked' : ''} ${hasMv ? 'disabled' : ''}><span>${esc(u)}</span></label>`).join('')}</div>`)
      + icCard('📦', 'التخزين وإعادة الطلب', `<div class="ic-fg">${icIn('minQty', 'الحد الأدنى', it.minQty, { type: 'number' })}${icIn('maxQty', 'الحد الأعلى', it.maxQty, { type: 'number' })}${icIn('binLoc', 'موقع التخزين الافتراضي', it.binLoc, { ltr: 1, ph: 'A-03-2' })}${icIn('warrantyMonths', 'الضمان (شهر) — فارغ = حسب المجموعة', it.warrantyMonths, { type: 'number' })}</div>`)
      + icCard('⚙', 'الخصائص', `<div class="ic-tgs">${it.unit === 'م طولي' ? icTg('noRolls', 'تتبّع بالرولات', 'كل رول برقم وتشغيلة وموقع', !it.noRolls, { inv: 1 }) : ''}${icTg('web', 'يظهر في الموقع', 'يُصدَّر مع أصناف الموقع', !!it.web)}
          ${icTg('active', 'موقوف', 'يُخفى من البيع ويطلب سبب الإيقاف', it.active === false, { inv: 1 })}</div>${icIn('stopReason', 'سبب الإيقاف', it.stopReason, { cls: 'ic-stop' + (it.active === false ? '' : ' hid') })}`);
  } else if (tab === 'units') {
    const b = costBasis(it), all = S.rolls.filter(r => r.itemId === it.id);
    body = icCard('📐', 'الوحدة والتحويلات', `<div class="ic-stats">
        <div><span>الوحدة الأساسية</span><b>${esc(it.unit)}</b></div><div><span>أساس التسعير والتكلفة</span><b>${esc(b.t)}</b></div>
        ${it.unit === 'م طولي' && num(it.width) ? `<div><span>المتر الطولي</span><b>${fmt(num(it.width), 2)} م²</b></div>` : ''}${b.k === 'm2' ? `<div><span>مساحة القطعة</span><b>${fmt(b.f, 2)} م²</b></div><div><span>سعر المتر المربع</span><b>${fmt(priceM2(it), 2)}</b></div>` : ''}
        ${all.length ? `<div><span>متوسط طول الرول</span><b>${fmtQ(r3(sum(all, r => r.origLen) / all.length))} م</b></div><div><span>رولات مستلمة / قائمة</span><b>${all.length} / ${rolls.length}</b></div>` : ''}</div>
      <p class="muted small">الوحدة تتغير من «البيانات الرئيسية» إذا ما على الصنف حركات. الكمية في كل المستندات بالوحدة الأساسية.</p>`);
  } else if (tab === 'prices') {
    const H = (S.priceHist || []).filter(h => h.itemId === it.id && h.kind !== 'cost').slice().reverse();
    body = icCard('🏷', 'سعر البيع', `<div class="ic-stats"><div><span>سعر البيع شامل الضريبة</span><b>${fmt(num(it.price), 2)}</b></div><div><span>بدون ضريبة</span><b>${fmt(exVat(it.price), 2)}</b></div>${g ? `<div><span>${it.ownPrice ? 'سعر خاص' : 'يتبع السعر الموحد'}</span><b>${ip != null ? fmt(ip, 2) : '—'}</b><small>رقم الصنف ${esc(g)}</small></div>` : ''}</div>
        <div class="ic-fg">${icIn('oldPrice', 'السعر قبل العرض (اختياري — للبطاقة فقط)', it.oldPrice, { type: 'number' })}</div>
        <div class="toolbar">${canSetPrice() ? `<a class="btn primary" href="#/pricing?t=edit&v=i&q=${encodeURIComponent(it.code)}">✏ تعديل السعر</a>` : ''}${g && canSetPrice() ? `<a class="btn" href="#/pricing?t=edit&v=g&g=${encodeURIComponent(g)}">السعر الموحد لرقم الصنف ${esc(g)}</a>` : ''}</div>
        <p class="muted small">تعديل الأسعار من مكان واحد فقط: شاشة «تعديل الأسعار» (معاينة ثم اعتماد، ويُسجَّل في سجل الأسعار).</p>`)
      + icCard('📜', 'سجل الأسعار', table([{ k: 'date', t: 'التاريخ' }, { k: 'old', t: 'من', f: 'money' }, { k: 'new', t: 'إلى', f: 'money' }, { k: 'list', t: 'القائمة', v: h => h.list || 'القطاعي' }, { k: 'by', t: 'بواسطة' }, { k: 'reason', t: 'السبب' }], H.slice(0, 50), { empty: 'لا تغييرات مسجلة' }));
  } else if (tab === 'cost') {
    const B = buyStats(it.id), CH = (S.priceHist || []).filter(h => h.itemId === it.id && h.kind === 'cost').slice().reverse();
    body = icCard('💲', 'التكلفة', `<div class="ic-stats"><div><span>متوسط التكلفة الحالي</span><b>${fmt(num(it.cost), 2)}</b></div><div><span>آخر سعر شراء</span><b>${B.last ? fmt(B.last, 2) : '—'}</b><small>${esc(B.lastDate || '')} ${esc(B.lastRef || '')}</small></div><div><span>متوسط سعر الشراء المرجّح</span><b>${B.avg ? fmt(B.avg, 2) : '—'}</b><small>${fmtQ(B.qty)} مشتراة في ${B.n} استلام</small></div><div><span>الهامش الحالي</span><b>${fmt(marginOf(it.price, it.cost), 1)}%</b></div></div>
        <div class="ic-fg">${icIn('targetMargin', 'الهامش المستهدف %', it.targetMargin, { type: 'number' })}</div><p class="muted small">تعديل التكلفة نفسها يتم من <a href="#/pricing?t=edit&v=i&q=${encodeURIComponent(it.code)}">شاشة تعديل الأسعار</a> (بقيد إعادة تقييم).</p>`)
      + icCard('🏬', 'سعر الشراء حسب الفرع', table([{ k: 'b', t: 'الفرع' }, { k: 'last', t: 'آخر شراء', f: 'money' }, { k: 'avg', t: 'متوسط الشراء', f: 'money' }, { k: 'trfAvg', t: 'متوسط الوارد بالتحويل', f: 'money' }, { k: 'inAvg', t: 'متوسط الوارد الكلي', f: 'money' }], S.branches.map(b => ({ b: b.name, ...buyStats(it.id, { branch: b.id }) })).filter(r => r.qty || r.trfQty)))
      + icCard('📜', 'سجل التكلفة', table([{ k: 'date', t: 'التاريخ' }, { k: 'old', t: 'من', f: 'money' }, { k: 'new', t: 'إلى', f: 'money' }, { k: 'by', t: 'بواسطة' }, { k: 'reason', t: 'السبب' }, { k: 'jeNo', t: 'القيد' }], CH.slice(0, 50), { empty: 'لا تغييرات' }));
  } else if (tab === 'supp') {
    const P = {}; for (const d of S.docs) if (['grn', 'bill'].includes(d.type) && live(d) && d.partner) for (const l of d.lines || []) if (l.itemId === it.id) { const o = P[d.partner] || (P[d.partner] = { s: d.partner, n: 0, qty: 0, v: 0, last: '', lp: 0 }); o.n++; o.qty += num(l.qty); o.v += num(l.qty) * num(l.price); if (d.date >= o.last) { o.last = d.date; o.lp = num(l.price); } }
    body = icCard('🚚', 'المورد الافتراضي', `<div class="ic-fg">${icIn('supplierId', 'المورد', '', { html: `<select name="supplierId">${opt('', '—', it.supplierId)}${S.suppliers.map(s => opt(s.id, s.name, it.supplierId)).join('')}</select>` })}${icIn('ref', 'رقم المرجع (كود المورد)', it.ref, { ltr: 1 })}</div>`)
      + icCard('📥', 'الشراء حسب المورد', table([{ k: 'n', t: 'المورد', v: r => (supp(r.s) || {}).name || '—' }, { k: 'c', t: 'مرات', f: 'num', v: r => r.n }, { k: 'qty', t: 'الكمية', f: 'num' }, ...(cost ? [{ k: 'lp', t: 'آخر سعر', f: 'money' }, { k: 'avg', t: 'متوسط السعر', f: 'money', v: r => r.qty ? r2(r.v / r.qty) : 0 }] : []), { k: 'last', t: 'آخر شراء' }], Object.values(P).sort(by(r => r.last, true)), { empty: 'لا مشتريات مسجلة لهذا الصنف' }));
  } else if (tab === 'moves') {
    let bal = 0; const ms = S.moves.filter(m => m.itemId === it.id).sort(by(m => m.date + (m.at || ''))).map(m => ({ ...m, bal: (bal = r3(bal + m.qty)) })).reverse();
    body = icCard('🏬', 'الرصيد حسب الفرع', table([{ k: 'b', t: 'الفرع' }, { k: 'q', t: 'الرصيد', f: 'num' }, { k: 'r', t: 'محجوز', f: 'num' }, { k: 'a', t: 'المتاح', f: 'num' }], S.branches.map(b => { const q = stockQty(it.id, b.id), r = r3(sum(rolls.filter(x => x.branch === b.id && resActive(x)), x => x.rem)); return { b: b.name, q, r, a: r3(q - r) }; }).filter(r => r.q || r.r)))
      + icCard('🔁', 'حركة الصنف', table([{ k: 'date', t: 'التاريخ' }, { k: 'refNo', t: 'المستند' }, { k: 'tp', t: 'النوع', v: m => (DOC_TYPES[m.refType] || {}).t || m.refType || '' }, { k: 'br', t: 'الفرع', v: m => branchName(m.branch) }, { k: 'in', t: 'وارد', f: 'num', v: m => m.qty > 0 ? m.qty : '' }, { k: 'out', t: 'صادر', f: 'num', v: m => m.qty < 0 ? -m.qty : '' }, { k: 'bal', t: 'الرصيد', f: 'num' }, { k: 'note', t: 'ملاحظة' }], ms.slice(0, 300), { empty: 'لا حركات' }), `<a href="#/reports?r=i-card&item=${it.id}&from=">كرت الصنف الكامل ←</a>`);
  } else if (tab === 'rolls') {
    const all = S.rolls.filter(r => r.itemId === it.id).map(r => { const rem = rollRemaining(r.id); return { ...r, rem, st: rollStatus(r, rem) }; });
    body = icCard('🧵', 'الرولات', `<div class="ic-rolls">${all.filter(r => r.rem > 0.0001).map(r => `<button class="ic-roll ${ROLL_ST_CLS[r.st] || ''}" data-roll="${r.id}"><b>${esc(r.no)}</b><span>${fmtQ(r.rem)} / ${fmtQ(r.origLen)} م</span><small>${esc(branchName(r.branch))}${r.lot ? ' · ' + esc(r.lot) : ''}${r.loc ? ' · ' + esc(r.loc) : ''}</small><em>${esc(r.st)}</em></button>`).join('') || '<p class="muted">لا رولات قائمة</p>'}</div>
      <p class="muted small">${all.filter(r => r.rem <= 0.0001).length} رول مستنفد · <a href="#/rolls">كل الرولات</a></p>`);
  } else if (tab === 'stats') {
    const t = today(), from = addDays(t, -364), L = sysSafe(() => saleLines({ from, to: t }).filter(l => l.itemId === it.id)) || [], mon = {};
    for (let i = 11; i >= 0; i--) mon[monthOf(addMonths(t, -i))] = { q: 0, v: 0 };
    for (const l of Array.isArray(L) ? L : []) { const m = monthOf(l.date); if (mon[m]) { mon[m].q += l.qty; mon[m].v += l.total; } }
    const mx = Math.max(1, ...Object.values(mon).map(x => x.q)), q90 = sl.qty || 0, cover = q90 > 0 ? Math.round(tot / (q90 / 90)) : null;
    const byC = {}; for (const l of Array.isArray(L) ? L : []) if (l.partner) { const c = cust(l.partner); if (c && !c.cash && (typeof crmVisible !== 'function' || crmVisible(c))) { const o = byC[c.id] || (byC[c.id] = { n: c.name, q: 0, v: 0 }); o.q += l.qty; o.v += l.total; } }
    body = icCard('📈', 'المبيعات آخر 12 شهراً', `<div class="ic-bars">${Object.entries(mon).map(([m, x]) => `<div title="${esc(m)}: ${fmtQ(r3(x.q))}"><i style="height:${Math.round(x.q / mx * 100)}%"></i><span>${esc(m.slice(5))}</span></div>`).join('')}</div>
        <div class="ic-stats"><div><span>مبيعات 90 يوم</span><b>${fmtQ(q90)} ${esc(unitT)}</b><small>${sl.n || 0} بيان بيع</small></div><div><span>قيمة 90 يوم</span><b>${money(sl.val || 0)}</b></div><div><span>تغطية الرصيد</span><b>${cover == null ? '—' : fmt(cover, 0) + ' يوم'}</b></div><div><span>مبيعات السنة</span><b>${fmtQ(r3(sum(Object.values(mon), x => x.q)))} ${esc(unitT)}</b></div></div>`)
      + ((can('sales') || can('crm')) ? icCard('👥', 'أكثر العملاء شراءً (سنة)', table([{ k: 'n', t: 'العميل' }, { k: 'q', t: 'الكمية', f: 'num' }, { k: 'v', t: 'القيمة', f: 'money' }], Object.values(byC).sort(by(r => r.v, true)).slice(0, 10), { empty: 'لا يوجد' })) : '');
  } else if (tab === 'other') {
    body = icCard('🗂', 'بيانات أخرى', `<div class="ic-fg">${icIn('barcodes', 'باركودات إضافية (افصل بفاصلة)', (it.barcodes || []).join(', '), { ltr: 1, cls: 'span3' })}</div>
        <label class="ic-in span3 ta"><span>وصف للموقع</span><textarea name="desc" rows="3">${esc(it.desc || '')}</textarea></label><label class="ic-in span3 ta"><span>ملاحظات داخلية</span><textarea name="notes" rows="3">${esc(it.notes || '')}</textarea></label>
        <p class="muted small">الباركود المولَّد للصنف: <bdi dir="ltr">${esc(itemEan(it))}</bdi> — يقرأه الماسح في نقطة البيع والمستندات مع الباركودات الإضافية.</p>`);
  } else if (tab === 'log') {
    body = icCard('📜', 'سجل التغييرات', table([{ k: 'at', t: 'الوقت', v: l => String(l.at).slice(0, 16).replace('T', ' ') }, { k: 'user', t: 'المستخدم' }, { k: 'action', t: 'العملية' }, { k: 'detail', t: 'التفاصيل' }], lg.slice(0, 200), { empty: 'لا عمليات مسجلة' }));
  }
  const bm = Math.max(1, ...S.branches.map(b => Math.abs(stockQty(it.id, b.id))));
  const created = lg.slice().reverse().find(l => l.action === 'إضافة صنف'), edits = lg.filter(l => l.action === 'تعديل صنف').length, prints = lg.filter(l => /طباعة/.test(l.action)).length;
  const side = `<aside class="ic-side">
    ${icCard('🏬', 'الرصيد حسب الفرع', S.branches.map(b => { const q = stockQty(it.id, b.id); return q || b.id === defaultBranch() ? `<div class="ic-br"><span>${esc(b.name)}</span><div><i style="width:${Math.max(2, Math.round(Math.abs(q) / bm * 100))}%" class="${q < 0 ? 'neg' : ''}"></i></div><b>${fmtQ(q)}</b></div>` : ''; }).join('') + (num(it.minQty) ? `<div class="ic-stat"><span>إعادة الطلب عند</span><b>${fmtQ(num(it.minQty))} ${esc(unitT)}</b></div>` : ''))}
    ${rolls.length ? icCard('🧵', 'الرولات', `<div class="ic-rl">${rolls.slice(0, 8).map(r => { const st = rollStatus(r, r.rem); return `<button data-roll="${r.id}" class="${ROLL_ST_CLS[st] || ''}">${esc(r.no)} · ${fmtQ(r.rem)}م</button>`; }).join('')}</div>`, `<a href="#/item/${it.id}?t=rolls">الكل ${rolls.length}</a>`) : ''}
    ${icCard('📜', 'سجل الصنف', `<div class="ic-tl">${created || it.createdAt ? `<div class="ev"><b>أُدخل${created ? ' بواسطة ' + esc(created.user) : ''}</b><small>${esc(String((created || {}).at || it.createdAt).slice(0, 16).replace('T', ' · '))}</small></div>` : ''}${lg.filter(l => l !== created).slice(0, 4).map(l => `<div class="ev e"><b>${esc(l.action)}${l.detail && l.detail.includes(' — ') ? ': ' + esc(l.detail.split(' — ').pop()).slice(0, 60) : ''}</b><small>${esc(l.user)} · ${esc(String(l.at).slice(0, 16).replace('T', ' · '))}</small></div>`).join('') || '<p class="muted small">لا عمليات مسجلة</p>'}</div>
      <div class="ic-stat"><span>مرات التعديل ${edits}</span><span>مرات الطباعة ${prints}</span></div>`)}</aside>`;
  view().innerHTML = `<div class="ic-page">${bar}${icFltHtml()}${hero}<div class="ic-body">${nav2}<form class="ic-main" id="ic-f" data-nosubmit="1">${body}</form>${side}</div></div>`;
  /* ربط الأحداث */
  const f = $('#ic-f'), editable = () => $$('[name]', f).some(e => !e.disabled && !e.readOnly);
  if (!editable()) $('#ic-save').disabled = true;
  $('#ic-save').onclick = () => { try { const n = icSave(it, icRead(f, it)); toast(n ? 'تم الحفظ ✓' : 'لا توجد تغييرات'); router(); } catch (e) { toast(e.message, 'err'); } };
  const act = $('[name="active"]', f); if (act) act.onchange = () => $('.ic-stop', f).classList.toggle('hid', !act.checked);
  $('#ic-new').onclick = icNew; $('#ic-xl').onclick = iaImportModal;
  $('#ic-copy').onclick = async () => { const c = JSON.parse(JSON.stringify(it)); Object.assign(c, { id: uid(), code: '', barcode: '', barcodes: [], ean: '', createdAt: '', updatedAt: '', priceChangedAt: '', labelPrintedAt: '' }); const r = await itemModal(c, { isNew: true }); if (r) go('#/item/' + r.id); };
  $('#ic-code').onclick = async () => { const r = await itemModal(it); if (r) router(); };
  $('#ic-lbl').onclick = () => { logAct('طباعة ملصق صنف', it.code + ' ' + it.name, it.id); commit(); openLabels('item', [{ item: it, qty: 1 }]); };
  $('#ic-prn').onclick = () => { logAct('طباعة بطاقة صنف', it.code + ' ' + it.name, it.id); commit(); icPrint(it); };
  $$('[data-roll]').forEach(b => b.onclick = e => { e.preventDefault(); const r = roll(b.dataset.roll); if (r) rollModal(r); });
  const addImg = async inp => { const fl = inp.files && inp.files[0]; if (!fl) return; try { const u = await crmPhoto(fl); it.imgs = [...imgs, u].slice(0, 4); logAct('تعديل صنف', it.code + ' ' + it.name + ' — صورة', it.id); commit(); go('#/item/' + it.id + '?' + (tab !== 'main' ? 't=' + tab + '&' : '') + 'img=' + (it.imgs.length - 1)); } catch (e) { toast(e.message, 'err'); } };
  $('#ic-img').onchange = e => addImg(e.target); $$('.ic-img2').forEach(x => x.onchange = e => addImg(e.target));
  const del = $('#ic-imgdel'); if (del) del.onclick = async () => { if (!(await confirmBox('حذف هذه الصورة؟'))) return; it.imgs = imgs.filter((_, i) => i !== im); logAct('تعديل صنف', it.code + ' ' + it.name + ' — حذف صورة', it.id); commit(); go('#/item/' + it.id + (tab !== 'main' ? '?t=' + tab : '')); };
  icSearchBind(it);
});
/* ---------- بحث الأصناف ---------- */
const IC_FLT = () => { let f = ''; try { f = sessionStorage.getItem('ic-f') || ''; } catch { } return f; };
function icFltOk(i, f) {
  if (!f) return true; if (f === 'stock') return isStock(i) && stockQty(i.id) > 0; if (f === 'off') return i.active === false;
  return f.startsWith('d:') ? i.dept === f.slice(2) : true;
}
function icFind(q, f) {
  const list = S.items.filter(i => icFltOk(i, f)); q = String(q || '').trim();
  if (!q) return f ? icOrder().filter(i => icFltOk(i, f)).slice(0, 30) : [];
  const p = parseScan(q); if (p && p.item && icFltOk(p.item, f)) return [p.item];
  const rl = S.rolls.find(r => String(r.no || '').toLowerCase() === q.toLowerCase()), ri = rl && item(rl.itemId);
  const xs = searchItems(q, { list }), lq = q.toLowerCase();
  const more = list.filter(i => !xs.includes(i) && [i.color, i.colorNo, i.nameEn, i.ref].some(v => v && String(v).toLowerCase().includes(lq)));
  return [...(ri && icFltOk(ri, f) ? [ri] : []), ...xs, ...more].filter((x, k, a) => a.indexOf(x) === k).slice(0, 30);
}
function icFltHtml() {
  const f = IC_FLT(), cnt = d => S.items.filter(i => i.dept === d).length;
  const depts = DEPTS.filter(d => cnt(d)).sort((a, b) => cnt(b) - cnt(a)).slice(0, 5);
  const ch = (k, t) => `<button type="button" class="${f === k ? 'on' : ''}" data-icf="${esc(k)}">${t}</button>`;
  return `<div class="ic-flt" role="group" aria-label="تصفية البحث"><span>تصفية البحث:</span>${ch('', 'كل الأصناف')}${depts.map(d => ch('d:' + d, esc(d))).join('')}${ch('stock', '📦 عليها رصيد')}${ch('off', '⛔ موقوفة')}</div>`;
}
function icSugRow(x, q, on) {
  const im = (x.imgs || [])[0], st = isStock(x) ? stockQty(x.id) : null, rl = isRollItem(x) ? S.rolls.filter(r => r.itemId === x.id && rollRemaining(r.id) > 0).length : 0;
  const pill = st == null ? '<span class="ic-sq sv">خدمة</span>' : st > 0 ? `<span class="ic-sq">${fmtQ(st)} ${esc(x.unit || '')} متاح</span>` : '<span class="ic-sq z">نفد</span>';
  return `<a href="#/item/${x.id}" class="${on ? 'on' : ''}" role="option"><span class="ic-th">${im ? `<img src="${esc(im)}" alt="">` : esc((x.dept || x.name || '؟').trim().slice(0, 1))}</span>
    <span class="ic-sn"><b>${hl(x.name, q)}${x.active === false ? ' <em class="ic-off">موقوف</em>' : ''}</b><small><bdi dir="ltr">${hl(x.code, q)}</bdi>${x.dept ? ' · ' + esc(x.dept) : ''}${x.color ? ' · ' + hl(x.color, q) : ''}${x.unit ? ' · ' + esc(x.unit) : ''}${rl ? ' · ' + rl + ' رول' : ''}</small></span>${pill}<span class="ic-sp">${fmt(num(x.price), 2)}</span></a>`;
}
function icSearchBind(it) {
  const q = $('#ic-q'), sug = $('#ic-sug'), box = q.closest('.ic-srch'); let act = 0, xs = [];
  const draw = () => {
    const s = q.value.trim(), f = IC_FLT(); xs = icFind(s, f);
    if (!s && !f) { close(); return; }
    act = Math.min(act, Math.max(0, xs.length - 1));
    sug.innerHTML = `<h6><span>${s ? 'الأصناف المطابقة' : 'الأصناف'} (${fmt(xs.length, 0)}${xs.length >= 30 ? '+' : ''})</span><span>↑↓ للتنقل · Enter للفتح · Esc للإغلاق</span></h6>`
      + (xs.length ? xs.map((x, k) => icSugRow(x, s, k === act)).join('') : `<p class="ic-none">لا يوجد صنف مطابق${f ? ' ضمن التصفية الحالية' : ''}.</p>`)
      + '<div class="ic-hint">💡 تقدر تكتب: رقم الصنف، الاسم، الباركود، اللون، أو رقم الرول</div>';
    sug.hidden = false; box.classList.add('open');
    $$('a', sug).forEach((a, k) => a.onmouseenter = () => { act = k; $$('a', sug).forEach((b, j) => b.classList.toggle('on', j === k)); });
  };
  const close = () => { sug.hidden = true; box.classList.remove('open'); };
  q.oninput = debounce(() => { act = 0; draw(); }, 110);
  q.onfocus = () => { if (q.value.trim() || IC_FLT()) draw(); };
  q.onkeydown = e => {
    const as = $$('a', sug);
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); if (sug.hidden) return draw(); if (!as.length) return; act = (act + (e.key === 'ArrowDown' ? 1 : -1) + as.length) % as.length; as.forEach((b, j) => b.classList.toggle('on', j === act)); as[act].scrollIntoView({ block: 'nearest' }); }
    else if (e.key === 'Enter') { e.preventDefault(); if (sug.hidden) draw(); const bs = $$('a', sug), a = bs[act] || bs[0]; if (a) go(a.getAttribute('href')); else if (q.value.trim()) toast('لا يوجد صنف بهذا الرقم أو الاسم', 'warn'); }
    else if (e.key === 'Escape') { close(); q.blur(); }
  };
  q.onblur = () => setTimeout(close, 180);
  $('#ic-scan').onclick = async () => { const c = await scanCamera('امسح باركود الصنف'); if (!c) return; const p = parseScan(c); if (p && p.item) go('#/item/' + p.item.id); else { q.value = c; q.focus(); draw(); } };
  $$('[data-icf]').forEach(b => b.onmousedown = e => e.preventDefault());
  $$('[data-icf]').forEach(b => b.onclick = () => { const k = b.dataset.icf; try { sessionStorage.setItem('ic-f', IC_FLT() === k ? '' : k); } catch { } $$('[data-icf]').forEach(x => x.classList.toggle('on', x.dataset.icf === IC_FLT())); act = 0; q.focus(); draw(); });
}
document.addEventListener('keydown', e => {
  if (e.key !== '/' || e.ctrlKey || e.metaKey || e.altKey || !$('#ic-q') || document.querySelector('.modal-ov')) return;
  const a = document.activeElement; if (a && (/^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName) || a.isContentEditable)) return;
  e.preventDefault(); $('#ic-q').focus();
});
async function icNew() { const r = await itemModal(); if (r) go('#/item/' + r.id); }
function icPrint(it) {
  const B = S.branches.map(b => ({ b: b.name, q: stockQty(it.id, b.id) })).filter(r => r.q);
  const rows = [['الرقم الكامل', it.code], ['الاسم', it.name], ['الاسم الأجنبي', it.nameEn], ['المجموعة', it.dept], ['رقم الصنف', prodOf(it)], ['اللون', it.color], ['العرض', it.width], ['المقاس', it.size], ['الخامة', it.material], ['المنشأ', it.origin], ['الماركة', it.brand], ['الوحدة', it.unit], ['سعر البيع', fmt(num(it.price), 2)], ['الباركود', itemBarcode(it)], ['رقم المرجع', it.ref], ['الحد الأدنى / الأعلى', [it.minQty, it.maxQty].filter(x => x !== '' && x != null).join(' / ')], ['الحالة', it.active === false ? 'موقوف — ' + (it.stopReason || '') : 'نشط']].filter(r => r[1] !== '' && r[1] != null && r[1] !== undefined);
  showOutput('بطاقة صنف ' + it.code, paper('بطاقة صنف', `<table class="tbl"><tbody>${rows.map(([k, v]) => `<tr><th>${esc(k)}</th><td>${esc(String(v))}</td></tr>`).join('')}</tbody></table>${B.length ? `<h4>الرصيد حسب الفرع</h4>${table([{ k: 'b', t: 'الفرع' }, { k: 'q', t: 'الرصيد', f: 'num' }], B)}` : ''}`, { sub: it.code + ' — ' + it.name }), { fileName: 'item-' + it.code });
}
