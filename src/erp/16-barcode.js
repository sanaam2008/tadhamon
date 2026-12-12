/* =====================================================================
   الباركود والملصقات وبطاقات السعر
   • الصنف: EAN-13 داخلي (20 + رقم الصنف + 00000 + خانة تحقق) أو باركود المصنع
   • الرول: Code 128 برقم الرول
   • القطعة المقصوصة: EAN-13 (21 + رقم الصنف + الطول بالسنتيمتر) + رول فرعي برقمها
   ===================================================================== */
const LIBS = { zxing: 'vendor/zxing.min.js', docx: 'vendor/docx.js', exceljs: 'vendor/exceljs.min.js' };
const libLoading = {};
function loadLib(k) {
  if (libLoading[k]) return libLoading[k];
  return libLoading[k] = new Promise((res, rej) => { const s = document.createElement('script'); s.src = LIBS[k]; s.onload = res; s.onerror = () => { delete libLoading[k]; rej(new Error('تعذّر تحميل المكتبة ' + k + ' (مجلد vendor)')); }; document.head.appendChild(s); });
}
/* ---------- الأكواد ---------- */
const eanCheck = v12 => { const s = v12.split('').reduce((a, x, i) => a + (+x) * (i % 2 ? 3 : 1), 0); return String((10 - s % 10) % 10); };
const eanFull = v12 => v12 + eanCheck(v12);
const codeDigits = code => String(code).replace(/\D/g, '').slice(-5).padStart(5, '0');
/** رقم باركود داخلي فريد (5 خانات) لكل صنف: آخر 5 أرقام من رقم الصنف، وإذا تكرر عند صنف آخر يُعطى رقماً من 90000 فما فوق ويُحفظ */
let _bcn = { key: '', map: null };
function bcnMap() {
  const key = S.items.length + '|' + S.items.map(i => i.id + ':' + i.code + ':' + (i.bcn || '')).join(',');
  if (_bcn.key === key) return _bcn.map;
  const map = new Map(), owner = new Map();
  for (const it of S.items) if (it.bcn) owner.set(it.bcn, it.id);
  const late = [];
  for (const it of S.items) { if (it.bcn) { map.set(it.id, it.bcn); continue; } const d = codeDigits(it.code); if (owner.has(d)) late.push(it); else { owner.set(d, it.id); map.set(it.id, d); } }
  let n = 90000;
  for (const it of late) { while (owner.has(String(n))) n++; it.bcn = String(n); owner.set(it.bcn, it.id); map.set(it.id, it.bcn); }
  _bcn = { key: late.length ? S.items.length + '|' + S.items.map(i => i.id + ':' + i.code + ':' + (i.bcn || '')).join(',') : key, map, owner };
  return map;
}
const bcnOf = it => bcnMap().get(it.id) || codeDigits(it.code);
const itemByBcn = d => { bcnMap(); const id = _bcn.owner.get(d); return id ? item(id) : null; };
const itemEan = it => eanFull('20' + bcnOf(it) + '00000');
const pieceEan = (it, m) => eanFull('21' + bcnOf(it) + String(Math.round(m * 100)).padStart(5, '0'));
const itemBarcode = it => it.barcode || itemEan(it);
/** تفسير أي كود ممسوح: رول، قطعة مقصوصة، صنف داخلي، باركود مصنع، رقم صنف، موقع */
function parseScan(raw) {
  const v = String(raw || '').trim().replace(/\s+/g, '');
  if (!v) return null;
  if (/^LOC-/i.test(v)) return { kind: 'loc', loc: v.slice(4).toUpperCase() };
  const r = S.rolls.find(x => x.no === v || x.no.toUpperCase() === v.toUpperCase());
  if (r) return { kind: 'roll', roll: r, item: item(r.itemId) };
  if (/^\d{13}$/.test(v) && eanCheck(v.slice(0, 12)) === v[12]) {
    if (v.startsWith('21')) { const it = itemByBcn(v.slice(2, 7)); if (it) return { kind: 'piece', item: it, qty: +v.slice(7, 12) / 100 }; }
    if (v.startsWith('20')) { const it = itemByBcn(v.slice(2, 7)); if (it) return { kind: 'item', item: it }; }
  }
  const it = S.items.find(i => i.barcode && i.barcode === v) || itemByCode(v) || S.items.find(i => Array.isArray(i.barcodes) && i.barcodes.includes(v));
  return it ? { kind: 'item', item: it } : null;
}
function genBarcodes(force) {
  let n = 0;
  for (const it of S.items) if (force || !it.ean) { it.ean = itemEan(it); n++; }
  return n;
}

/* ---------- الرسم ---------- */
function hydrateCodes(root) {
  $$('svg.bc', root).forEach(svg => {
    try {
      if (!window.JsBarcode) throw new Error();
      JsBarcode(svg, svg.dataset.v, { format: svg.dataset.f, displayValue: false, margin: 0, height: 60, width: 2, background: '#ffffff' });
      const w = parseFloat(svg.getAttribute('width')), h = parseFloat(svg.getAttribute('height'));
      svg.setAttribute('viewBox', `0 0 ${w} ${h}`); svg.removeAttribute('width'); svg.removeAttribute('height'); svg.setAttribute('preserveAspectRatio', 'none');
    } catch (e) { svg.outerHTML = '<span class="bc-err">باركود غير صالح</span>'; }
  });
  $$('.qr', root).forEach(d => {
    if (!window.qrcode) return;
    const q = qrcode(0, d.dataset.lg ? 'H' : 'M'); q.addData(d.dataset.v); q.make(); const n = q.getModuleCount(); let p = '';
    for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) if (q.isDark(r, c)) p += `M${c} ${r}h1v1h-1z`;
    d.innerHTML = `<svg viewBox="-1 -1 ${n + 2} ${n + 2}" shape-rendering="crispEdges"><rect x="-1" y="-1" width="${n + 2}" height="${n + 2}" fill="#fff"/><path d="${p}" fill="#111"/></svg>${d.dataset.lg ? `<img src="${LOGO}" alt="" style="position:absolute;left:38%;top:38%;width:24%;height:24%;background:#fff;border-radius:50%;padding:1.5%;box-sizing:border-box">` : ''}`;
  });
  // تكبير خط السعر (اختياري): يتطبق قبل الملاءمة
  $$('.L[data-ps]', root).forEach(L => { const f = +L.dataset.ps || 1; if (L.dataset.psDone) return; L.dataset.psDone = 1; $$('.pr', L).forEach(e => { const m = /([\d.]+)mm/.exec(e.style.fontSize || ''); e.style.fontSize = m ? (+m[1] * f) + 'mm' : f + 'em'; e.style.lineHeight = '1'; }); });
  // ملاءمة: المحتوى يتصغّر ليدخل الملصق كاملاً
  $$('.L', root).forEach(L => {
    const inn = L.firstElementChild; if (!inn) return;
    for (let i = 0; i < 3; i++) {
      const over = Math.max(inn.scrollHeight / inn.clientHeight, inn.scrollWidth / inn.clientWidth);
      if (!isFinite(over) || over <= 1.01) break;
      const f = (+inn.dataset.f || 1) / over; inn.dataset.f = f;
      inn.style.transform = `scale(${f})`; inn.style.width = 100 / f + '%'; inn.style.height = 100 / f + '%';
    }
  });
}
const BCH = (v, f, hmm, dg = true) => { const t = f === 'EAN13' ? v[0] + ' ' + v.slice(1, 7) + ' ' + v.slice(7) : v; const v12 = f === 'EAN13' ? v.slice(0, 12) : v; return `<div class="bcw" style="height:${hmm}mm"><svg class="bc" data-v="${esc(v12)}" data-f="${f}"></svg>${dg ? `<div class="bct" style="font-size:${Math.max(1.6, hmm * .16)}mm">${esc(t)}</div>` : ''}</div>`; };
const QRH = (v, mm, lg) => `<div class="qr" data-v="${esc(v)}"${lg ? ' data-lg="1"' : ''} style="width:${mm}mm;height:${mm}mm;flex-shrink:0;position:relative"></div>`;
/* رمز QR في الملصقات: سياسة البيع والاسترجاع (افتراضي) أو صفحة الصنف */
const POLICY_URL0 = 'https://qrcc.me/t1yvdz104gp2';
const policyUrl = () => String(S.settings.policyUrl || POLICY_URL0).trim();
const LBL_QRT = [['policy', 'سياسة البيع والاسترجاع'], ['item', 'صفحة الصنف (التفاصيل والطلب)']];
const qrIsPolicy = o => !o || (o.qrt || 'policy') === 'policy';
const qrLink = (it, o) => qrIsPolicy(o) ? policyUrl() : siteLink(it);
const qrCap = o => qrIsPolicy(o) ? 'سياسة البيع والاسترجاع' : 'امسح للتفاصيل';
const QRL = (it, o, mm) => QRH(qrLink(it, o), mm, qrIsPolicy(o));
/* أرقام الأصناف والتواريخ داخل نص عربي تنقلب (01-003-01602 ← 01602-003-01): نعزلها باتجاه LTR */
const LTR = v => '<bdi dir="ltr">' + esc(v) + '</bdi>';
const LGH = mm => `<img class="lg" src="${LOGO}" alt="" style="width:${mm}mm;height:${mm}mm">`;
const fmtP = n => Number(n).toLocaleString('en-US', { minimumFractionDigits: n % 1 ? 2 : 0, maximumFractionDigits: 2 });
const siteLink = it => (S.settings.siteUrl || 'https://tadhamon1st.sa').replace(/\/+$/, '') + '/#p-' + encodeURIComponent(it.code);
const unitWord = it => it.unit === 'م طولي' ? 'للمتر الطولي' : it.unit === 'قطعة' ? 'للقطعة' : 'لل' + it.unit;
const perM2 = it => num(it.width) ? fmtP(r2(it.price / it.width)) + ' ر.س للمتر المربع' : '';
const PRC = (it, k, cls = 'g') => `<span class="num pr ${cls}" style="font-size:${k * 7.2}mm;font-weight:700">${fmtP(it.price)}<span class="cur">ر.س</span></span>`;

/* بيانات العنصر للملصق: صنف أو رول أو قطعة أو موقع */
function labelData(x) {
  const it = x.item, rl = x.roll;
  const pf = typeof priceFor === 'function' && it.id ? priceFor(it, { branch: (rl && rl.branch) || defaultBranch() }) : null;
  const promo = pf && pf.promo ? pf : null;
  return { ...it, name: it.name, ean: itemBarcode(it), price: promo ? promo.price : it.price, promo: promo ? promo.promo.name : '', promoShort: promo ? (promo.promo.type === 'pct' ? 'خصم ' + promo.promo.value + '%' : 'عرض') : '', promoTo: promo ? promo.promo.to : '', rloc: rl ? rl.loc || '' : '', roll: rl ? rl.no : '', len: rl ? r3(rollRemaining(rl.id) || rl.origLen) : '', lot: rl ? (rl.lot || '—') : '', date: rl ? rl.at : today(), sup: (supp(it.supplierId) || {}).name || '', piece: x.piece || 0, loc: x.loc || '', old: promo ? promo.base : x.old || it.oldPrice || 0 };
}
/* ---- حقول البطاقات: كل معلومة اختيارية ---- */
const LBL_FIELDS = {
  price: [['logo', 'الشعار'], ['company', 'اسم الشركة'], ['name', 'اسم الصنف'], ['dept', 'القسم'], ['color', 'اللون'], ['origin', 'المنشأ'], ['width', 'العرض'], ['size', 'المقاس'], ['price', 'السعر'], ['old', 'السعر القديم مشطوب'], ['save', 'وفّر كذا'], ['unit', 'الوحدة'], ['m2', 'سعر المتر المربع'], ['vat', 'شامل الضريبة'], ['barcode', 'الباركود'], ['bcdigits', 'أرقام الباركود'], ['qr', 'رمز QR'], ['code', 'رقم الصنف'], ['date', 'تاريخ الطباعة'], ['text', 'سطر النص الحر']],
  item: [['logo', 'الشعار'], ['name', 'اسم الصنف'], ['price', 'السعر'], ['unit', 'الوحدة'], ['color', 'اللون'], ['width', 'العرض'], ['size', 'المقاس'], ['barcode', 'الباركود'], ['bcdigits', 'أرقام الباركود'], ['code', 'رقم الصنف'], ['text', 'سطر النص الحر']],
  roll: [['logo', 'الشعار'], ['name', 'اسم الصنف'], ['code', 'رقم الصنف'], ['supplier', 'المورد'], ['color', 'اللون'], ['width', 'العرض'], ['len', 'الطول'], ['lot', 'التشغيلة'], ['indate', 'تاريخ الدخول'], ['origin', 'المنشأ'], ['loc', 'الموقع'], ['barcode', 'الباركود'], ['bcdigits', 'رقم الرول تحت الباركود'], ['text', 'سطر النص الحر']],
  piece: [['badge', 'شارة «قطعة مقصوصة»'], ['rollno', 'رقم الرول'], ['name', 'اسم الصنف'], ['color', 'اللون'], ['len', 'الطول'], ['price', 'سعر القطعة'], ['unitprice', 'سعر المتر'], ['barcode', 'الباركود'], ['bcdigits', 'أرقام الباركود'], ['text', 'سطر النص الحر']],
  display: [['logo', 'الشعار'], ['company', 'اسم الشركة'], ['dept', 'القسم'], ['name', 'اسم الصنف'], ['color', 'اللون'], ['origin', 'المنشأ'], ['width', 'العرض'], ['size', 'المقاس'], ['price', 'السعر'], ['old', 'السعر القديم مشطوب'], ['unit', 'الوحدة'], ['qr', 'رمز QR'], ['hint', 'جملة «صوّر الرمز»'], ['code', 'رقم الصنف'], ['text', 'سطر النص الحر']],
  loc: [['loc', 'رمز الموقع'], ['branch', 'الفرع'], ['name', 'الصنف/الرول'], ['barcode', 'الباركود'], ['bcdigits', 'أرقام الباركود'], ['lines', 'خانات العدّاد والتاريخ'], ['text', 'سطر النص الحر']]
};
const LBL_OFF = ['supplier'];
const on = (o, k) => !(o && o.f) ? !LBL_OFF.includes(k) : o.f[k] !== undefined ? !!o.f[k] : !LBL_OFF.includes(k);
const G = (o, k, h) => on(o, k) ? h : '';
const MJ = (it, o, ks) => ks.filter(k => on(o, k)).map(k => k === 'width' ? (num(it.width) ? 'عرض ' + it.width + ' م' : '') : k === 'size' ? (it.size ? 'مقاس ' + szT(it.size) : '') : k === 'supplier' ? it.sup : it[k]).filter(Boolean).join(' · ');
const TXT = (o, k, st = '') => o && o.txt && on(o, 'text') ? `<p style="font-size:${k * 1.45}mm;font-weight:700;color:#9a3412;${st}">${esc(o.txt)}</p>` : '';
const BCO = (o, v, f, hmm) => on(o, 'barcode') ? BCH(f === 'EAN13' && o._c128 ? o._c128 : v, f === 'EAN13' && o._c128 ? 'CODE128' : f, on(o, 'bcdigits') ? hmm : hmm * .8, on(o, 'bcdigits')) : '';
const OLD = (it, o, k, st = '') => on(o, 'old') && it.old > it.price ? `<span class="num strike" style="font-size:${k}mm;${st}">${fmtP(it.old)}</span>` : '';
const DES = {
  price: { t: 'بطاقة سعر', sizes: [['70×35', 70, 35, 'رف صغير'], ['58×40', 58, 40, 'حراري'], ['100×50', 100, 50, 'حراري كبير'], ['105×74', 105, 74, 'A7'], ['148×105', 148, 105, 'A6 للعينات'], ['210×148', 210, 148, 'A5 للعروض']], def: 4,
    d: [['كلاسيك أخضر', (it, o, W, H, k) => `<div style="height:100%;display:flex;flex-direction:column">
        ${on(o, 'logo') || on(o, 'company') ? `<div style="background:#07740b;color:#fff;display:flex;align-items:center;gap:${k * 1.2}mm;padding:${k}mm ${k * 1.6}mm">${G(o, 'logo', `<span style="background:#fff;border-radius:50%;padding:${k * .25}mm;display:flex">${LGH(k * 4)}</span>`)}${G(o, 'company', `<span style="font-size:${k * 1.75}mm;font-weight:700">${esc(S.settings.company)}</span>`)}</div>` : ''}
        <div style="flex:1;display:flex;flex-direction:column;justify-content:center;padding:${k}mm ${k * 1.6}mm;gap:${k * .5}mm">${G(o, 'dept', `<p style="font-size:${k * 1.3}mm;color:#9a7a2c;font-weight:600">${esc(it.dept || '')}</p>`)}${G(o, 'name', `<p style="font-size:${k * 2.6}mm;font-weight:700">${esc(it.name)}</p>`)}
          ${MJ(it, o, ['color', 'origin', 'width', 'size']) ? `<p style="font-size:${k * 1.5}mm;color:#56635b">${esc(MJ(it, o, ['color', 'origin', 'width', 'size']))}</p>` : ''}
          ${on(o, 'price') ? `<div style="display:flex;align-items:baseline;gap:${k}mm;flex-wrap:wrap">${OLD(it, o, k * 2.4)}${PRC(it, k * .82, it.promo ? 'red' : 'g')}${G(o, 'unit', `<span style="font-size:${k * 1.6}mm;font-weight:600">${unitWord(it)}</span>`)}</div>` : ''}
          ${on(o, 'save') && on(o, 'price') && it.old > it.price ? `<p style="font-size:${k * 1.5}mm"><b class="red">وفّر ${fmtP(r2(it.old - it.price))} ر.س${it.promo ? ' — ' + esc(it.promo) : ''}</b></p>` : ''}
          ${(on(o, 'm2') && num(it.width) && on(o, 'price')) || on(o, 'vat') ? `<p style="font-size:${k * 1.45}mm;color:#56635b">${[on(o, 'm2') && num(it.width) && on(o, 'price') ? perM2(it) : '', on(o, 'vat') ? 'شامل ضريبة القيمة المضافة' : ''].filter(Boolean).join(' · ')}</p>` : ''}${TXT(o, k)}</div>
        ${on(o, 'barcode') || on(o, 'qr') ? `<div style="display:flex;align-items:flex-end;gap:${k * 1.5}mm;padding:0 ${k * 1.6}mm ${k * .6}mm"><div style="flex:1">${BCO(o, it.ean, 'EAN13', k * 5)}</div>${G(o, 'qr', `<div style="display:flex;flex-direction:column;align-items:center;gap:${k * .2}mm">${QRL(it, o, k * 6)}<span style="font-size:${k * .75}mm;white-space:nowrap">${qrCap(o)}</span></div>`)}</div>` : ''}
        ${on(o, 'code') || on(o, 'date') ? `<div style="display:flex;justify-content:space-between;font-size:${k * 1.15}mm;color:#7d877f;padding:0 ${k * 1.6}mm ${k * .8}mm">${G(o, 'code', `<span>رقم الصنف ${LTR(it.code)}</span>`)}${G(o, 'date', `<span class="num">طُبعت ${LTR(today())}</span>`)}</div>` : ''}</div>`],
      ['فاخر ذهبي', (it, o, W, H, k) => `<div style="height:100%;background:#fbf8f0;padding:${k * 1.2}mm"><div style="height:100%;border:${k * .25}mm solid #b8963e;outline:${k * .1}mm solid #b8963e;outline-offset:-${k * .8}mm;display:flex;flex-direction:column;align-items:center;justify-content:space-between;text-align:center;padding:${k * 1.6}mm">
        ${G(o, 'logo', LGH(k * 5)) || '<span></span>'}<div>${G(o, 'company', `<p style="font-size:${k * 1.2}mm;color:#9a7a2c">${esc(S.settings.company)}</p>`)}${G(o, 'name', `<p style="font-size:${k * 2.5}mm;font-weight:700">${esc(it.name)}</p>`)}${MJ(it, o, ['dept', 'color', 'origin', 'width', 'size']) ? `<p style="font-size:${k * 1.4}mm;color:#9a7a2c">${esc(MJ(it, o, ['dept', 'color', 'origin', 'width', 'size']))}</p>` : ''}</div>
        <div style="width:30%;height:${k * .15}mm;background:#b8963e"></div>
        <div>${on(o, 'price') ? `${on(o, 'old') && it.old > it.price ? `<p class="num strike" style="font-size:${k * 2.2}mm">${fmtP(it.old)} ر.س</p>` : ''}${PRC(it, k)}<p style="font-size:${k * 1.5}mm;font-weight:600">${[on(o, 'unit') ? unitWord(it) : '', on(o, 'vat') ? 'شامل الضريبة' : ''].filter(Boolean).join(' — ')}</p>${on(o, 'm2') && num(it.width) ? `<p style="font-size:${k * 1.3}mm;color:#7d877f">${perM2(it)}</p>` : ''}` : ''}${TXT(o, k)}</div>
        <div style="display:flex;gap:${k * 1.2}mm;align-items:center">${G(o, 'qr', QRL(it, o, k * 6))}<span style="font-size:${k * 1.2}mm;color:#7d877f;text-align:right">${[on(o, 'qr') ? qrCap(o) : '', on(o, 'code') ? 'رقم ' + LTR(it.code) : '', on(o, 'date') ? LTR(today()) : ''].filter(Boolean).join('<br>')}</span></div>${on(o, 'barcode') ? `<div style="width:70%">${BCO(o, it.ean, 'EAN13', k * 4)}</div>` : ''}</div></div>`],
      ['عرض خاص', (it, o, W, H, k) => `<div style="height:100%;display:flex;flex-direction:column;padding:${k * 1.4}mm ${k * 1.8}mm;gap:${k * .6}mm;position:relative">
        <div style="position:absolute;top:${k * 2.4}mm;left:-${k * 5}mm;width:${k * 20}mm;transform:rotate(-35deg);background:#c2410c;color:#fff;text-align:center;font-size:${k * 1.7}mm;font-weight:700;padding:${k * .35}mm 0">${esc(it.promoShort || 'عرض')}</div>
        ${on(o, 'logo') || on(o, 'company') ? `<div style="display:flex;align-items:center;gap:${k}mm">${G(o, 'logo', LGH(k * 3.6))}${G(o, 'company', `<span style="font-size:${k * 1.3}mm;color:#56635b">${esc(S.settings.company)}</span>`)}</div>` : ''}
        ${G(o, 'name', `<p style="font-size:${k * 2.5}mm;font-weight:700">${esc(it.name)}</p>`)}${MJ(it, o, ['dept', 'color', 'origin', 'width', 'size']) ? `<p style="font-size:${k * 1.35}mm;color:#56635b">${esc(MJ(it, o, ['dept', 'color', 'origin', 'width', 'size']))}</p>` : ''}
        ${on(o, 'price') ? `<div style="display:flex;align-items:baseline;gap:${k * 1.5}mm;flex-wrap:wrap">${OLD(it, o, k * 2.6)}${PRC(it, k, 'red')}</div>
        <p style="font-size:${k * 1.5}mm">${on(o, 'save') && it.old > it.price ? `<b class="red">وفّر ${fmtP(r2(it.old - it.price))} ر.س</b> ` : ''}${[on(o, 'unit') ? unitWord(it) : '', on(o, 'vat') ? 'شامل الضريبة' : ''].filter(Boolean).join(' · ')}</p>${on(o, 'm2') && num(it.width) ? `<p style="font-size:${k * 1.3}mm;color:#56635b">${perM2(it)}</p>` : ''}` : ''}${TXT(o, k)}
        <div style="margin-top:auto;display:flex;align-items:flex-end;gap:${k * 1.2}mm"><div style="flex:1">${BCO(o, it.ean, 'EAN13', k * 5.5)}</div>${G(o, 'qr', QRL(it, o, k * 5.5))}<span style="font-size:${k * 1.15}mm;color:#7d877f">${it.promoTo ? 'العرض حتى ' + LTR(it.promoTo) : 'العرض حتى نفاد الكمية'}${on(o, 'code') ? '<br>رقم ' + LTR(it.code) : ''}${on(o, 'date') ? '<br>' + LTR(today()) : ''}</span></div></div>`],
      ['رف أفقي', (it, o, W, H, k) => `<div style="height:100%;display:flex"><div style="flex:1.35;padding:${k * 1.1}mm ${k * 1.4}mm;display:flex;flex-direction:column;justify-content:space-between;gap:${k * .5}mm"><div>${G(o, 'logo', LGH(k * 3))}${G(o, 'name', `<p style="font-size:${k * 2.2}mm;font-weight:700">${esc(it.name)}</p>`)}${MJ(it, o, ['color', 'width', 'size', 'origin']) ? `<p style="font-size:${k * 1.3}mm;color:#56635b">${esc(MJ(it, o, ['color', 'width', 'size', 'origin']))}</p>` : ''}${G(o, 'code', `<p style="font-size:${k * 1.1}mm;color:#7d877f">رقم ${LTR(it.code)}${on(o, 'date') ? ' · ' + LTR(today()) : ''}</p>`)}${TXT(o, k * .9)}</div>${BCO(o, it.ean, 'EAN13', k * 5)}</div>
        ${on(o, 'price') ? `<div style="flex:1;background:${it.promo ? '#c2410c' : '#07740b'};color:#fff;display:flex;flex-direction:column;align-items:center;justify-content:center;text-align:center;padding:${k}mm">${OLD(it, o, k * 1.8, 'color:#f3e3d8')}<span class="num pr" style="font-size:${k * 6.4}mm;font-weight:700">${fmtP(it.price)}</span><span style="font-size:${k * 1.35}mm">ر.س${on(o, 'unit') ? ' ' + unitWord(it) : ''}</span>${on(o, 'm2') && num(it.width) ? `<span style="font-size:${k * 1.15}mm;opacity:.85">${perM2(it)}</span>` : ''}${on(o, 'vat') ? `<span style="font-size:${k * 1.05}mm;opacity:.85">شامل الضريبة</span>` : ''}</div>` : ''}</div>`]] },
  item: { t: 'ملصق صنف (باركود)', sizes: [['40×25', 40, 25, 'حراري صغير'], ['50×25', 50, 25, 'حراري'], ['50×30', 50, 30, 'حراري'], ['58×40', 58, 40, 'حراري'], ['40×30', 40, 30, 'EZPOS'], ['60×40', 60, 40, 'EZPOS'], ['30×20', 30, 20, 'صغير جداً']], def: 2,
    d: [['قياسي', (it, o, W, H, k) => `<div style="height:100%;display:flex;flex-direction:column;justify-content:space-between;padding:${k * 1.1}mm ${k * 1.4}mm"><div style="display:flex;justify-content:space-between;gap:${k}mm;align-items:baseline">${G(o, 'name', `<p style="font-size:${k * 2.2}mm;font-weight:700;overflow:hidden;white-space:nowrap;text-overflow:ellipsis">${esc(it.name)}</p>`)}${G(o, 'price', `<span class="num pr g" style="font-size:${k * 2.6}mm;font-weight:700">${fmtP(it.price)}</span>`)}</div>${BCO(o, it.ean, 'EAN13', H * .5)}<div style="display:flex;justify-content:space-between;font-size:${k * 1.3}mm;color:#56635b"><span>${esc(MJ(it, o, ['color', 'width', 'size']))}${on(o, 'code') ? ' ' + LTR('#' + it.code) : ''}</span>${on(o, 'price') ? `<span>ر.س${on(o, 'unit') ? ' ' + unitWord(it) : ''}</span>` : ''}</div>${TXT(o, k * .8)}</div>`],
      ['باركود كبير', (it, o, W, H, k) => `<div style="height:100%;display:flex;flex-direction:column;justify-content:center;gap:${k * .5}mm;padding:${k * .9}mm ${k * 1.2}mm">${on(o, 'name') || on(o, 'price') ? `<p style="font-size:${k * 1.9}mm;font-weight:600;text-align:center;overflow:hidden;white-space:nowrap;text-overflow:ellipsis">${on(o, 'name') ? esc(it.name) : ''}${on(o, 'price') ? ' <b class="g pr">' + fmtP(it.price) + ' ر.س</b>' : ''}</p>` : ''}${BCO(o, it.ean, 'EAN13', H * .66)}${TXT(o, k * .8, 'text-align:center')}</div>`],
      ['بالشعار', (it, o, W, H, k) => `<div style="height:100%;display:flex;flex-direction:column;padding:${k}mm ${k * 1.3}mm;gap:${k * .4}mm"><div style="display:flex;gap:${k}mm;align-items:center">${G(o, 'logo', LGH(k * 4.2))}<div style="flex:1;overflow:hidden">${G(o, 'name', `<p style="font-size:${k * 1.9}mm;font-weight:700;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${esc(it.name)}</p>`)}<p style="font-size:${k * 1.25}mm;color:#56635b">${esc(MJ(it, o, ['color', 'width', 'size']))}${on(o, 'code') ? ' ' + LTR('#' + it.code) : ''}</p></div>${G(o, 'price', `<span class="num pr g" style="font-size:${k * 2.4}mm;font-weight:700">${fmtP(it.price)}<span class="cur">ر.س</span></span>`)}</div>${TXT(o, k * .8)}<div style="flex:1;display:flex;align-items:flex-end">${BCO(o, it.ean, 'EAN13', H * .42)}</div></div>`]] },
  roll: { t: 'ملصق رول', sizes: [['100×50', 100, 50, 'حراري'], ['100×75', 100, 75, 'حراري'], ['100×150', 100, 150, 'حراري شحن'], ['58×40', 58, 40, 'حراري صغير']], def: 1, needsRoll: 1,
    d: [['كامل', (it, o, W, H, k) => `<div style="height:100%;display:flex;flex-direction:column;padding:${k * 1.2}mm ${k * 1.6}mm;gap:${k * .7}mm"><div style="display:flex;align-items:center;gap:${k}mm;border-bottom:${k * .25}mm solid #07740b;padding-bottom:${k * .6}mm">${G(o, 'logo', LGH(k * 4.4))}<div style="flex:1">${G(o, 'name', `<p style="font-size:${k * 2.2}mm;font-weight:700">${esc(it.name)}</p>`)}<p style="font-size:${k * 1.25}mm;color:#56635b">${[on(o, 'code') ? 'رقم الصنف ' + LTR(it.code) : '', on(o, 'supplier') && it.sup ? esc(it.sup) : ''].filter(Boolean).join(' · ')}</p></div></div>
        <div style="display:grid;grid-template-columns:repeat(3,1fr);gap:${k * .5}mm ${k}mm;font-size:${k * 1.3}mm">${[['color', 'اللون', it.color || '—'], ['width', 'العرض', num(it.width) ? it.width + ' م' : '—'], ['len', 'الطول', fmtQ(it.len) + ' م'], ['lot', 'التشغيلة', it.lot], ['indate', 'الدخول', it.date], ['origin', 'المنشأ', it.origin || '—'], ['loc', 'الموقع', it.rloc || '—']].filter(x => on(o, x[0])).map(([, a, b]) => `<div><span style="color:#7d877f">${a}</span><br><b>${esc(b)}</b></div>`).join('')}</div>${TXT(o, k)}
        <div style="flex:1;display:flex;flex-direction:column;justify-content:flex-end">${BCO(o, it.roll, 'CODE128', Math.max(8, H * .28))}</div></div>`],
      ['رقم كبير', (it, o, W, H, k) => `<div style="height:100%;display:flex;flex-direction:column;justify-content:space-between;padding:${k * 1.2}mm ${k * 1.6}mm"><div style="display:flex;justify-content:space-between;align-items:baseline"><span class="num g" style="font-size:${k * 4.6}mm;font-weight:700;direction:ltr">${LTR(it.roll)}</span>${G(o, 'len', `<span class="num" style="font-size:${k * 3}mm;font-weight:700">${fmtQ(it.len)} م</span>`)}</div><p style="font-size:${k * 1.6}mm">${esc([on(o, 'name') ? it.name : '', on(o, 'color') ? it.color : '', on(o, 'lot') ? it.lot : '', on(o, 'loc') ? it.rloc : ''].filter(Boolean).join(' · '))}</p>${TXT(o, k)}${BCO(o, it.roll, 'CODE128', Math.max(8, H * .4))}</div>`]] },
  piece: { t: 'قطعة مقصوصة', sizes: [['58×40', 58, 40, 'حراري'], ['50×30', 50, 30, 'حراري'], ['100×50', 100, 50, 'حراري']], def: 0, needsPiece: 1,
    d: [['قطعة بالسعر', (it, o, W, H, k) => `<div style="height:100%;display:flex;flex-direction:column;padding:${k * 1.1}mm ${k * 1.4}mm;gap:${k * .4}mm"><div style="display:flex;justify-content:space-between;align-items:center">${G(o, 'badge', `<span style="background:#07740b;color:#fff;font-size:${k * 1.3}mm;font-weight:700;padding:${k * .2}mm ${k * .8}mm;border-radius:${k * .5}mm">قطعة مقصوصة</span>`)}${G(o, 'rollno', `<span class="num" style="font-size:${k * 1.2}mm;color:#7d877f">${LTR(it.roll)}</span>`)}</div>
        ${on(o, 'name') || on(o, 'color') ? `<p style="font-size:${k * 1.8}mm;font-weight:700;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${esc([on(o, 'name') ? it.name : '', on(o, 'color') ? it.color : ''].filter(Boolean).join(' · '))}</p>` : ''}<div style="display:flex;justify-content:space-between;align-items:baseline">${G(o, 'len', `<span class="num" style="font-size:${k * 3.6}mm;font-weight:700">${fmtP(it.piece)} م</span>`)}${G(o, 'price', `<span class="num pr g" style="font-size:${k * 2.8}mm;font-weight:700">${fmtP(r2(it.piece * it.price))}<span class="cur">ر.س</span></span>`)}</div>${G(o, 'unitprice', `<p style="font-size:${k * 1.2}mm;color:#56635b">${fmtP(it.price)} ر.س للمتر</p>`)}${TXT(o, k * .8)}
        <div style="flex:1;display:flex;align-items:flex-end">${BCO(o, pieceEan(it, it.piece), 'EAN13', H * .34)}</div></div>`],
      ['مختصر', (it, o, W, H, k) => `<div style="height:100%;display:flex;flex-direction:column;justify-content:space-between;padding:${k * .9}mm ${k * 1.2}mm"><div style="display:flex;justify-content:space-between;font-size:${k * 1.7}mm;font-weight:700">${G(o, 'name', `<span style="overflow:hidden;white-space:nowrap;text-overflow:ellipsis">${esc(it.name)}</span>`)}${G(o, 'len', `<span class="num">${fmtP(it.piece)} م</span>`)}${G(o, 'price', `<span class="num pr g">${fmtP(r2(it.piece * it.price))}</span>`)}</div>${TXT(o, k * .8)}${BCO(o, pieceEan(it, it.piece), 'EAN13', H * .55)}</div>`]] },
  display: { t: 'بطاقة عرض للعملاء (QR)', sizes: [['105×148', 105, 148, 'A6 عمودي'], ['90×55', 90, 55, 'بطاقة'], ['60×120', 60, 120, 'معلّقة'], ['148×210', 148, 210, 'A5 عمودي']], def: 0,
    d: [['معلّقة', (it, o, W, H, k) => `<div style="height:100%;display:flex;flex-direction:column;align-items:center;text-align:center;padding:${k * 1.6}mm;gap:${k}mm;background:linear-gradient(#fff 72%,#eef6ee)"><div style="width:${k * 3}mm;height:${k * 3}mm;border-radius:50%;border:${k * .25}mm solid #b9c6bc;flex-shrink:0"></div>
        ${G(o, 'logo', LGH(k * 6))}${G(o, 'company', `<p style="font-size:${k * 1.3}mm;color:#07740b;font-weight:600">${esc(S.settings.company)}</p>`)}${G(o, 'dept', `<p style="font-size:${k * 1.25}mm;color:#9a7a2c;font-weight:600">${esc(it.dept || '')}</p>`)}${G(o, 'name', `<p style="font-size:${k * 2.8}mm;font-weight:700">${esc(it.name)}</p>`)}${MJ(it, o, ['color', 'origin', 'width', 'size']) ? `<p style="font-size:${k * 1.5}mm;color:#56635b">${esc(MJ(it, o, ['color', 'origin', 'width', 'size']))}</p>` : ''}
        ${on(o, 'price') ? `<div>${OLD(it, o, k * 1.8)} ${PRC(it, k * .8, it.promo ? 'red' : 'g')} ${G(o, 'unit', `<span style="font-size:${k * 1.4}mm">${unitWord(it)}</span>`)}</div>` : ''}${TXT(o, k)}
        <div style="margin-top:auto;display:flex;flex-direction:column;align-items:center;gap:${k * .6}mm">${G(o, 'qr', QRL(it, o, Math.min(W, H) * .42))}${G(o, 'hint', `<p style="font-size:${k * 1.45}mm;font-weight:600">${qrIsPolicy(o) ? 'سياسة البيع والاسترجاع' : 'صوّر الرمز بكاميرا جوالك'}</p><p style="font-size:${k * 1.2}mm;color:#56635b">${qrIsPolicy(o) ? 'صوّر الرمز بكاميرا جوالك' : 'التفاصيل والطلب بالواتساب'}</p>`)}${G(o, 'code', `<p style="font-size:${k * 1.2}mm;color:#56635b">رقم ${LTR(it.code)}</p>`)}</div></div>`],
      ['شريط أخضر', (it, o, W, H, k) => `<div style="height:100%;display:flex"><div style="width:28%;background:#07740b;display:flex;flex-direction:column;align-items:center;justify-content:space-between;padding:${k * 1.2}mm ${k * .6}mm;color:#fff">${G(o, 'logo', `<span style="background:#fff;border-radius:50%;padding:${k * .3}mm;display:flex">${LGH(k * 4.6)}</span>`) || '<span></span>'}${G(o, 'company', `<span style="writing-mode:vertical-rl;font-size:${k * 1.5}mm;font-weight:600">التضامن الأول للمفروشات</span>`)}</div>
        <div style="flex:1;padding:${k * 1.4}mm;display:flex;flex-direction:column;gap:${k * .7}mm">${G(o, 'dept', `<p style="font-size:${k * 1.3}mm;color:#9a7a2c;font-weight:600">${esc(it.dept || '')}</p>`)}${G(o, 'name', `<p style="font-size:${k * 2.4}mm;font-weight:700">${esc(it.name)}</p>`)}${MJ(it, o, ['color', 'origin', 'width', 'size']) ? `<p style="font-size:${k * 1.35}mm;color:#56635b">${esc(MJ(it, o, ['color', 'origin', 'width', 'size']))}</p>` : ''}${on(o, 'price') ? `<div>${OLD(it, o, k * 1.6)} ${PRC(it, k * .7, it.promo ? 'red' : 'g')} ${G(o, 'unit', `<span style="font-size:${k * 1.3}mm">${unitWord(it)}</span>`)}</div>` : ''}${TXT(o, k)}
        <div style="margin-top:auto;display:flex;gap:${k}mm;align-items:center">${G(o, 'qr', QRL(it, o, Math.min(W * .72, H) * .4))}<span style="font-size:${k * 1.3}mm;font-weight:600">${on(o, 'hint') ? (qrIsPolicy(o) ? 'سياسة البيع<br>والاسترجاع' : 'امسح للتفاصيل<br>والطلب بالواتساب') : ''}${on(o, 'code') ? '<br><span style="font-weight:400;color:#56635b">رقم ' + LTR(it.code) + '</span>' : ''}</span></div></div></div>`]] },
  loc: { t: 'ملصق موقع وجرد', sizes: [['100×50', 100, 50, 'حراري'], ['70×35', 70, 35, 'حراري'], ['150×100', 150, 100, 'لوحة رف']], def: 0,
    d: [['موقع رف', (it, o, W, H, k) => `<div style="height:100%;display:flex;flex-direction:column;justify-content:space-between;padding:${k * 1.2}mm ${k * 1.6}mm;border-top:${k * 1.4}mm solid #07740b"><div style="display:flex;justify-content:space-between;align-items:center">${G(o, 'loc', `<span class="num" style="font-size:${k * 6.4}mm;font-weight:700;direction:ltr">${esc(it.loc)}</span>`)}${G(o, 'branch', `<span style="font-size:${k * 1.4}mm;color:#56635b;text-align:left">${esc(branchName(it.branch || defaultBranch()))}</span>`)}</div>${TXT(o, k)}${BCO(o, 'LOC-' + it.loc, 'CODE128', H * .32)}</div>`],
      ['تم الجرد', (it, o, W, H, k) => `<div style="height:100%;display:flex;flex-direction:column;padding:${k * 1.1}mm ${k * 1.4}mm;gap:${k * .5}mm"><div style="display:flex;justify-content:space-between;align-items:center"><span style="font-size:${k * 2.4}mm;font-weight:700" class="g">✓ تم الجرد ${yearOf(LTR(today()))}</span>${G(o, 'loc', `<span class="num" style="font-size:${k * 1.4}mm;direction:ltr">${LTR(it.roll || it.code)}</span>`)}</div>${G(o, 'name', `<p style="font-size:${k * 1.4}mm">${esc(it.name)} · المتبقي: ____ م</p>`)}${G(o, 'lines', `<div style="display:flex;gap:${k * 2}mm;font-size:${k * 1.3}mm;color:#56635b"><span>العدّاد: ________</span><span>التاريخ: ____/____</span></div>`)}${TXT(o, k)}<div style="flex:1;display:flex;align-items:flex-end">${BCO(o, it.roll || it.ean, it.roll ? 'CODE128' : 'EAN13', H * .3)}</div></div>`]] }
};
function renderLabel(type, di, x, W, H, o) {
  const k = Math.min(W, H) / 30, d = labelData(x);
  if (!x.loc && typeof lblName === 'function') d.name = lblName(d, (o && o.nm) || 'nocolor');
  const ps = (o && +o.ps) || 1;
  // الباركود يحمل رقم الصنف كاملاً (CODE128) — الماسح في نقطة البيع يقرأه مباشرة
  if (o && (type === 'item' || type === 'price') && (o.bcm || 'code') === 'code' && d.code && !x.loc) o = { ...o, _c128: String(d.code) };
  return `<div class="L"${ps !== 1 ? ` data-ps="${ps}"` : ''} style="width:${W}mm;height:${H}mm"><div class="in">${DES[type].d[di][1](d, o, W, H, k)}</div></div>`;
}
function a4Fit(W, H) {
  const m = 8, gap = 2, f = (a, b) => [Math.floor((210 - 2 * m + gap) / (a + gap)), Math.floor((297 - 2 * m + gap) / (b + gap))];
  const [c1, r1] = f(W, H), [c2, r2_] = f(H, W);
  return c1 * r1 >= c2 * r2_ ? { cols: c1, rows: r1, n: c1 * r1, W, H, rot: false } : { cols: c2, rows: r2_, n: c2 * r2_, W: H, H: W, rot: true };
}

/* ---------- قص قطعة من رول (يطبع ملصقها) ---------- */
function cutPiece(rollId, len) {
  const r = roll(rollId); if (!r) throw new Error('الرول غير موجود');
  len = r3(num(len)); const rem = rollRemaining(rollId);
  if (!(len > 0)) throw new Error('أدخل طول القطعة');
  if (len > rem + 0.0001) throw new Error('الرول متبقٍ منه ' + fmtQ(rem) + ' م فقط');
  const it = item(r.itemId), no = nextNo('P' + it.code, 3);
  const pr = { id: uid(), no, itemId: r.itemId, branch: r.branch, origLen: len, at: today(), lot: r.lot || '', parentId: r.id, piece: true };
  S.rolls.push(pr);
  addMove({ itemId: r.itemId, branch: r.branch, qty: -len, rollId: r.id, refType: 'cut', refId: pr.id, refNo: no, note: 'قص قطعة ' + no });
  addMove({ itemId: r.itemId, branch: r.branch, qty: len, rollId: pr.id, refType: 'cut', refId: pr.id, refNo: no, note: 'قطعة من ' + r.no });
  logAct('قص قطعة', no + ' — ' + fmtQ(len) + ' م من ' + r.no); commit();
  return pr;
}

/* ---------- القراءة بالكاميرا ---------- */
async function scanCamera(title = 'امسح الباركود') {
  let stop = () => { };
  return modal(title, `<div class="cam"><video id="cam-v" playsinline muted></video><div class="cam-line"></div></div><p class="muted small" id="cam-s">جاري تشغيل الكاميرا…</p>${fld('أو اكتب الكود', '<input id="cam-t" dir="ltr" autocomplete="off">')}`, {
    onOpen: async (ov, close) => {
      const v = $('#cam-v', ov), st = $('#cam-s', ov), done = code => { stop(); close(code); };
      $('#cam-t', ov).onkeydown = e => { if (e.key === 'Enter') done(e.target.value.trim()); };
      try {
        if ('BarcodeDetector' in window) {
          const det = new BarcodeDetector({ formats: ['ean_13', 'code_128', 'qr_code'] });
          const s = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } }); v.srcObject = s; await v.play();
          let live = true; stop = () => { live = false; s.getTracks().forEach(t => t.stop()); };
          st.textContent = 'وجّه الكاميرا على الباركود';
          const loop = async () => { if (!live || !document.body.contains(v)) return stop(); try { const r = await det.detect(v); if (r[0]) return done(r[0].rawValue); } catch (e) { } requestAnimationFrame(loop); };
          loop();
        } else {
          await loadLib('zxing');
          const rd = new ZXing.BrowserMultiFormatReader();
          stop = () => { try { rd.reset(); } catch (e) { } };
          st.textContent = 'وجّه الكاميرا على الباركود';
          rd.decodeFromConstraints({ video: { facingMode: 'environment' } }, v, (res) => { if (res) done(res.getText()); });
        }
      } catch (e) { st.textContent = 'تعذّر تشغيل الكاميرا (' + (e.message || e) + ') — اكتب الكود أو استخدم القارئ'; }
    },
    actions: [{ label: 'إغلاق', onClick: () => { stop(); return null; } }]
  });
}

/* ---------- مصمم الملصقات ---------- */
const LBL = { type: 'price', design: 0, w: 148, h: 105, sizeKey: '148×105', mode: 'thermal', list: [], o: { f: {}, txt: '', nm: 'nocolor' } };
/** معايرة الطابعة الحرارية: اتجاه وإزاحة (تنحفظ على الجهاز) */
const LBL_CAL0 = { rot: 0, dx: 0, dy: 0, pw: 75, ph: 50, bw: 1 };
const lblCal = () => { try { return Object.assign({}, LBL_CAL0, JSON.parse(localStorage.getItem('t-lblcal') || '{}')); } catch (e) { return { ...LBL_CAL0 }; } };
/** آخر مقاس استُخدم لكل نوع على هذا الجهاز */
const lblLast = t => { try { return JSON.parse(localStorage.getItem('t-lblsz-' + t) || 'null'); } catch (e) { return null; } };
const lblLastSet = (t, v) => { try { localStorage.setItem('t-lblsz-' + t, JSON.stringify(v)); } catch (e) { } };
/** هل المقاس المختار يطابق ملصق الطابعة؟ */
const lblFitsPrinter = (W, H) => { const c = lblCal(); return (Math.abs(W - c.pw) < 0.6 && Math.abs(H - c.ph) < 0.6) || (Math.abs(W - c.ph) < 0.6 && Math.abs(H - c.pw) < 0.6) || (W <= c.pw + 0.5 && H <= c.ph + 0.5); };
const lblCalSet = c => { try { localStorage.setItem('t-lblcal', JSON.stringify(c)); } catch (e) { } };
const lblHidden = t => ((S.settings.lblHidden || {})[t] || []);
const lblVisible = t => DES[t].d.map((d, i) => i).filter(i => !lblHidden(t).includes(i));
function lblLoadFields() { const sv = S.settings['lblf_' + LBL.type + '_' + LBL.design], dd = (DES[LBL.type].d[LBL.design] || [])[2] || {}; LBL.o = sv ? { f: { ...dd, ...sv.f }, txt: sv.txt || '', nm: sv.nm || 'nocolor', ps: sv.ps || 1.5, qrt: sv.qrt || 'policy', bcm: sv.bcm || 'code' } : { f: { ...dd }, txt: '', nm: 'nocolor', ps: 1.5, qrt: 'policy', bcm: 'code' }; }
function lblDefaults(type) {
  const t = DES[type], z = t.sizes[t.def]; LBL.type = type; LBL.design = +(S.settings['lbl_' + type] || 0); LBL.w = z[1]; LBL.h = z[2]; LBL.sizeKey = z[0];
  const vis = lblVisible(type); if (!vis.includes(LBL.design) && vis.length) LBL.design = vis[0];
  lblLoadFields();
  const saved = S.settings['lblsize_' + type]; if (saved) { LBL.w = saved[0]; LBL.h = saved[1]; LBL.sizeKey = saved[2]; }
  // طابعة الملصقات: المقاس الافتراضي = مقاس ملصق الطابعة (75×50) لكل الأنواع، إلا إذا اختار المستخدم غيره على هذا الجهاز
  const last = lblLast(type), c = lblCal();
  if (last) { LBL.w = last[0]; LBL.h = last[1]; LBL.sizeKey = last[2]; }
  else if (LBL.mode === 'thermal' && !lblFitsPrinter(LBL.w, LBL.h)) { LBL.w = c.pw; LBL.h = c.ph; const z2 = t.sizes.find(x => x[1] === c.pw && x[2] === c.ph); LBL.sizeKey = z2 ? z2[0] : 'c'; }
}
/** فتح المصمم بقائمة جاهزة: [{item, roll?, piece?, loc?, qty}] */
function openLabels(type, list) { lblDefaults(type); LBL.list = list || []; go('#/labels?t=' + type + '&x=' + uid()); }
route('labels', () => {
  guard('inventory'); setTitle('الملصقات وبطاقات السعر');
  const qt = CUR.q.get('t'); if (qt && DES[qt] && qt !== LBL.type) lblDefaults(qt);
  if (!LBL.list.length && LBL.type !== 'loc') LBL.list = S.items.filter(i => i.active !== false && i.unit !== 'خدمة').slice(0, 3).map(it => ({ item: it, qty: 1 }));
  if (CUR.q.get('chg')) { const xs = S.items.filter(i => i.priceChangedAt && (!i.labelPrintedAt || i.labelPrintedAt < i.priceChangedAt)); if (xs.length) LBL.list = xs.map(it => ({ item: it, qty: 1 })); }
  const T = DES[LBL.type], boss = ['owner', 'gm'].includes((me() || {}).role);
  view().innerHTML = `<div class="lbl">
    <div class="card lbl-ctrl">
      <div class="chips">${Object.entries(DES).map(([k, v]) => `<button class="chip" data-t="${k}" aria-pressed="${k === LBL.type}">${esc(v.t)}</button>`).join('')}</div>
      <div class="form-grid" style="margin-top:10px">
        ${fld('التصميم', `<select id="lb-d">${T.d.map((d, i) => [d, i]).filter(([, i]) => boss || !lblHidden(LBL.type).includes(i)).map(([d, i]) => opt(i, d[0] + (lblHidden(LBL.type).includes(i) ? ' (مخفي عن الموظفين)' : ''), LBL.design)).join('')}</select>`)}
        ${fld('المقاس', `<select id="lb-s">${T.sizes.map((z, i) => opt(i, z[0] + ' مم — ' + z[3], z[0] === LBL.sizeKey ? i : -1)).join('')}${opt('c', 'مقاس مخصص…', LBL.sizeKey === 'c' ? 'c' : '')}</select>`)}
        ${fld('العرض (مم)', `<input id="lb-w" type="number" min="20" max="300" value="${LBL.w}">`)}${fld('الارتفاع (مم)', `<input id="lb-h" type="number" min="15" max="300" value="${LBL.h}">`)}
        ${fld('الطباعة على', `<select id="lb-m">${opt('thermal', 'طابعة ملصقات (ملصق لكل صفحة)', LBL.mode)}${opt('a4', 'ورق A4 (عدة ملصقات مع خطوط قص)', LBL.mode)}</select>`)}
        ${LBL.type !== 'loc' ? fld('حجم خط السعر', `<select id="lb-ps">${LBL_PS.map(([k, t]) => opt(k, t, String(LBL.o.ps || 1))).join('')}</select>`) : ''}
        ${LBL.type !== 'loc' ? fld('اسم الصنف على الملصق', `<select id="lb-nm">${LBL_NM.map(([k, t]) => opt(k, t, LBL.o.nm || 'nocolor')).join('')}</select>`) : ''}
        ${LBL_FIELDS[LBL.type] && LBL_FIELDS[LBL.type].some(f => f[0] === 'qr') ? fld('رمز QR يفتح', `<select id="lb-qrt">${LBL_QRT.map(([k, t]) => opt(k, t, LBL.o.qrt || 'policy')).join('')}</select>`) : ''}
        ${LBL.type === 'item' || LBL.type === 'price' ? fld('الباركود يحمل', `<select id="lb-bcm">${opt('code', 'رقم الصنف كامل (مثل 01-003-01602)', LBL.o.bcm || 'code')}${opt('ean', 'باركود EAN-13 المولَّد (20…)', LBL.o.bcm || 'code')}</select>`) : ''}
      </div>
      <details class="lb-sec" id="lb-cal"><summary>🖨 طابعة الملصقات (EZPOS وغيرها) — الاتجاه والمعايرة</summary>
        <div class="form-grid">${fld('اتجاه الطباعة', `<select id="lb-rot">${opt('0', 'عادي', String(lblCal().rot))}${opt('90', 'مدوّر 90° — إذا طلع الملصق مقلوب أو مقصوص', String(lblCal().rot))}</select>`)}${fld('إزاحة أفقية (مم)', `<input id="lb-dx" type="number" step="0.5" min="-10" max="10" value="${lblCal().dx}">`)}${fld('إزاحة عمودية (مم)', `<input id="lb-dy" type="number" step="0.5" min="-10" max="10" value="${lblCal().dy}">`)}${fld('مقاس ملصق الطابعة: العرض (مم)', `<input id="lb-pw" type="number" min="20" max="120" value="${lblCal().pw}">`)}${fld('الارتفاع (مم)', `<input id="lb-ph" type="number" min="15" max="200" value="${lblCal().ph}">`)}${fld('ألوان', `<label class="chk"><input type="checkbox" id="lb-bw" ${lblCal().bw ? 'checked' : ''}> أبيض وأسود حاد (الطابعة الحرارية ما تطبع ألوان — الأخضر يطلع رمادي باهت)</label>`, 'chk')}</div>
        <div class="alert info small" style="margin-top:8px"><b>الطابعة ما تظهر في قائمة الطباعة؟</b> المتصفح يعرض فقط الطابعات المعرّفة على الجهاز نفسه:
          <br>• <b>كمبيوتر ويندوز:</b> ثبّت تعريف طابعة EZPOS من موقع الشركة أو القرص المرفق، ووصّلها USB، وبعدها من «الطابعات والماسحات» ← تفضيلات الطباعة ← حجم الورق <b>75×50 مم</b> (أو أضفه كمقاس جديد). في نافذة الطباعة اختر الطابعة، الهوامش «بلا»، والمقياس 100%.
          <br>• <b>جوال/آيباد:</b> المتصفح ما يطبع مباشرة على طابعة بلوتوث. استخدم زر <b>«📤 مشاركة لتطبيق الطابعة»</b>: يطلع ملف PDF بمقاس الملصق وتفتحه بتطبيق الطابعة (تطبيق EZPOS أو تطبيق الملصقات المرفق معها)، أو زر «🖼 صور PNG» وتطبعها من التطبيق.
          <br>• إذا طلع الملصق مقلوب أو نصّه برا الورقة: جرّب «مدوّر 90°»، وإذا مزاح شوي عدّل الإزاحة.</div></details>
      <details class="lb-sec" open><summary>المعلومات الظاهرة <span class="muted small">(كل معلومة اختيارية)</span></summary>
        <div class="toolbar"><button class="btn sm" id="lb-all">إظهار الكل</button><button class="btn sm" id="lb-none">إخفاء الكل</button></div>
        <div class="opts">${LBL_FIELDS[LBL.type].map(([k, t]) => `<label><input type="checkbox" data-o="${k}" ${on(LBL.o, k) ? 'checked' : ''}> ${t}</label>`).join('')}</div>
        ${fld('سطر نص حر (اختياري)', `<input id="lb-txt" maxlength="60" value="${esc(LBL.o.txt || '')}" placeholder="مثال: عرض نهاية الأسبوع · متوفر بألوان أخرى">`)}</details>
      ${boss ? `<details class="lb-sec"><summary>إدارة التصاميم <span class="muted small">(للمالك والمدير العام)</span></summary><p class="muted small">المخفي ما يظهر للموظفين في قائمة التصاميم.</p><div class="opts">${T.d.map((d, i) => `<label><input type="checkbox" data-hd="${i}" ${lblHidden(LBL.type).includes(i) ? '' : 'checked'}> ${esc(d[0])}</label>`).join('')}</div></details>` : ''}
      <div class="toolbar" style="margin-top:10px">${LBL.type === 'loc' ? `<input id="lb-loc" dir="ltr" placeholder="مثال: A-01-1, A-01-2, B-03-1">` : `<input id="lb-q" list="dl-items" placeholder="أضف صنفاً أو رولاً (رقم، باركود، اسم)">${itemDatalist()}<button class="btn sm" id="lb-scan">📷 مسح</button><select id="lb-dept">${opt('', '— أضف قسماً كاملاً —')}${DEPTS.map(d => opt(d, d)).join('')}</select><button class="btn sm" id="lb-chg">أصناف تغيّر سعرها</button>`}<button class="btn sm danger" id="lb-clr">مسح القائمة</button></div>
      <div id="lb-list"></div>
      <div class="toolbar" style="margin-top:10px"><button class="btn primary" id="lb-print">🖨 طباعة</button><button class="btn" id="lb-pdf">PDF بالمقاس</button><button class="btn" id="lb-share">📤 مشاركة لتطبيق الطابعة</button><button class="btn" id="lb-png">🖼 صور PNG</button><button class="btn" id="lb-save">حفظ كإعداد افتراضي (التصميم والمقاس والمعلومات)</button><span class="muted small" id="lb-count"></span></div>
    </div>
    <div class="card"><h3>معاينة</h3><div class="lbl-mat" id="lb-prev"></div><p class="muted small" id="lb-info"></p></div></div>`;
  const drawList = () => {
    $('#lb-list').innerHTML = LBL.list.length ? `<div class="tbl-wrap"><table class="tbl"><thead><tr><th>العنصر</th><th>الكود</th><th>عدد النسخ</th><th></th></tr></thead><tbody>${LBL.list.map((x, i) => `<tr><td>${esc(x.loc ? 'موقع ' + x.loc : x.item.name + (x.roll ? ' — رول ' + x.roll.no : '') + (x.piece ? ' — قطعة ' + fmtQ(x.piece) + ' م' : ''))}</td><td class="nw" dir="ltr">${esc(x.loc ? 'LOC-' + x.loc : x.roll ? x.roll.no : itemBarcode(x.item))}</td><td><input type="number" min="0" class="lb-n" data-i="${i}" value="${x.qty}" style="width:80px"></td><td><button class="btn sm danger lb-x" data-i="${i}">×</button></td></tr>`).join('')}</tbody></table></div>` : '<p class="muted">أضف عناصر للطباعة.</p>';
    $$('.lb-n').forEach(el => el.onchange = () => { LBL.list[+el.dataset.i].qty = Math.max(0, Math.round(num(el.value))); prev(); });
    $$('.lb-x').forEach(el => el.onclick = () => { LBL.list.splice(+el.dataset.i, 1); drawList(); prev(); });
    $('#lb-count').textContent = 'المجموع: ' + sum(LBL.list, 'qty') + ' ملصق';
  };
  const usable = () => LBL.list.filter(x => x.qty > 0 && (x.loc || x.item) && (!T.needsRoll || x.roll) && (!T.needsPiece || x.piece));
  const prev = () => {
    const x = usable()[0], box = $('#lb-prev');
    if (!x) { box.innerHTML = `<p class="muted">${T.needsRoll ? 'هذا النوع يحتاج رولات: امسح رولاً أو اختره من صفحة الرولات.' : T.needsPiece ? 'هذا النوع لقطعة مقصوصة: من صفحة الرولات ← قص قطعة.' : 'لا يوجد عنصر للمعاينة.'}</p>`; return; }
    const W = LBL.w, H = LBL.h, px = W * 96 / 25.4, ph = H * 96 / 25.4, s = Math.min(3, (box.clientWidth - 20) / px, 480 / ph);
    box.innerHTML = `<div style="width:${px * s}px;height:${ph * s}px;position:relative;margin:auto"><div style="transform:scale(${s});transform-origin:top right;position:absolute;top:0;right:0">${renderLabel(LBL.type, LBL.design, x, W, H, LBL.o)}</div></div>`;
    hydrateCodes(box);
    const F = a4Fit(W, H);
    const cl = lblCal(), big = LBL.mode === 'thermal' && !lblFitsPrinter(W, H);
    $('#lb-info').innerHTML = esc(`${W}×${H} مم · ${s > 1.01 ? 'مكبّر للمعاينة' : s < .99 ? 'مصغّر للمعاينة' : 'بالمقاس الحقيقي'} · على A4: ${F.n || 1} في الصفحة${F.rot ? ' (مدوّر)' : ''}`)
      + (big ? `<span class="alert bad" style="display:block;margin-top:6px">⚠ المقاس ${W}×${H} أكبر من ملصق الطابعة ${cl.pw}×${cl.ph} — بيطلع على أكثر من ملصق. <button class="btn sm primary" id="lb-fit">اضبطه على ${cl.pw}×${cl.ph}</button></span>` : '');
    if ($('#lb-fit')) $('#lb-fit').onclick = () => { LBL.w = cl.pw; LBL.h = cl.ph; const z2 = T.sizes.find(x => x[1] === cl.pw && x[2] === cl.ph); LBL.sizeKey = z2 ? z2[0] : 'c'; lblLastSet(LBL.type, [LBL.w, LBL.h, LBL.sizeKey]); ROUTES.labels(); };
    drawList();
  };
  const add = x => { if (!x) return toast('غير موجود', 'err'); const f = LBL.list.find(y => y.item === x.item && y.roll === x.roll && y.piece === x.piece); if (f) f.qty++; else LBL.list.push({ ...x, qty: x.qty || 1 }); prev(); };
  const addCode = v => { const p = parseScan(v); if (!p) return toast('الكود غير معروف: ' + v, 'err'); if (p.kind === 'roll') add({ item: p.item, roll: p.roll, piece: p.roll.piece ? p.roll.origLen : 0 }); else if (p.kind === 'piece') add({ item: p.item, piece: p.qty }); else if (p.kind === 'item') add({ item: p.item }); };
  $$('[data-t]').forEach(b => b.onclick = () => { lblDefaults(b.dataset.t); if (b.dataset.t === 'loc') LBL.list = []; ROUTES.labels(); });
  $('#lb-d').onchange = e => { LBL.design = +e.target.value; lblLoadFields(); ROUTES.labels(); };
  $('#lb-s').onchange = e => { if (e.target.value === 'c') { LBL.sizeKey = 'c'; return; } const z = T.sizes[+e.target.value]; LBL.w = z[1]; LBL.h = z[2]; LBL.sizeKey = z[0]; $('#lb-w').value = LBL.w; $('#lb-h').value = LBL.h; lblLastSet(LBL.type, [LBL.w, LBL.h, LBL.sizeKey]); prev(); };
  const cust = () => { LBL.w = Math.min(300, Math.max(20, num($('#lb-w').value))); LBL.h = Math.min(300, Math.max(15, num($('#lb-h').value))); LBL.sizeKey = 'c'; $('#lb-s').value = 'c'; lblLastSet(LBL.type, [LBL.w, LBL.h, 'c']); prev(); };
  $('#lb-w').onchange = cust; $('#lb-h').onchange = cust;
  $('#lb-m').onchange = e => { LBL.mode = e.target.value; prev(); };
  if ($('#lb-nm')) $('#lb-nm').onchange = e => { LBL.o.nm = e.target.value; prev(); };
  if ($('#lb-bcm')) $('#lb-bcm').onchange = e => { LBL.o.bcm = e.target.value; prev(); };
  if ($('#lb-qrt')) $('#lb-qrt').onchange = e => { LBL.o.qrt = e.target.value; prev(); };
  if ($('#lb-ps')) $('#lb-ps').onchange = e => { LBL.o.ps = +e.target.value || 1; prev(); };
  const calRd = () => { lblCalSet({ rot: +$('#lb-rot').value || 0, dx: Math.max(-10, Math.min(10, num($('#lb-dx').value))), dy: Math.max(-10, Math.min(10, num($('#lb-dy').value))), pw: Math.max(20, Math.min(120, num($('#lb-pw').value) || 75)), ph: Math.max(15, Math.min(200, num($('#lb-ph').value) || 50)), bw: $('#lb-bw').checked ? 1 : 0 }); prev(); };
  ['#lb-rot', '#lb-dx', '#lb-dy', '#lb-pw', '#lb-ph', '#lb-bw'].forEach(k => $(k).onchange = calRd);
  $('#lb-share').onclick = () => printLabels('share');
  $('#lb-png').onclick = () => printLabels('png');
  $$('[data-o]').forEach(c => c.onchange = () => { LBL.o.f[c.dataset.o] = c.checked; prev(); });
  $('#lb-all').onclick = () => { LBL_FIELDS[LBL.type].forEach(([k]) => LBL.o.f[k] = true); ROUTES.labels(); };
  $('#lb-none').onclick = () => { LBL_FIELDS[LBL.type].forEach(([k]) => LBL.o.f[k] = false); ROUTES.labels(); };
  $('#lb-txt').oninput = e => { LBL.o.txt = e.target.value.trim(); prev(); };
  $$('[data-hd]').forEach(c => c.onchange = () => { const h = S.settings.lblHidden = S.settings.lblHidden || {}; const i = +c.dataset.hd; const cur = new Set(h[LBL.type] || []); if (c.checked) cur.delete(i); else cur.add(i); if (cur.size >= T.d.length) { c.checked = true; return toast('لازم يبقى تصميم واحد ظاهر على الأقل', 'err'); } h[LBL.type] = [...cur]; logAct('إظهار/إخفاء تصميم', T.t + ' — ' + T.d[i][0]); commit(); ROUTES.labels(); });
  if (LBL.type === 'loc') $('#lb-loc').onchange = e => { e.target.value.split(/[,،\s]+/).map(x => x.trim().toUpperCase()).filter(Boolean).forEach(l => LBL.list.push({ loc: l, item: { code: l, name: 'موقع ' + l, price: 0 }, qty: 1 })); e.target.value = ''; prev(); };
  else {
    $('#lb-q').onchange = e => { addCode(e.target.value); e.target.value = ''; };
    $('#lb-scan').onclick = async () => { const c = await scanCamera(); if (c) addCode(c); };
    $('#lb-dept').onchange = e => { S.items.filter(i => i.dept === e.target.value && i.active !== false).forEach(it => add({ item: it })); e.target.value = ''; };
    $('#lb-chg').onclick = () => { const xs = S.items.filter(i => i.priceChangedAt && (!i.labelPrintedAt || i.labelPrintedAt < i.priceChangedAt)); if (!xs.length) return toast('كل بطاقات الأسعار محدّثة'); LBL.list = xs.map(it => ({ item: it, qty: 1 })); prev(); toast(xs.length + ' صنف تغيّر سعره ويحتاج بطاقة'); };
  }
  $('#lb-clr').onclick = () => { LBL.list = []; prev(); };
  $('#lb-save').onclick = () => { S.settings['lbl_' + LBL.type] = LBL.design; S.settings['lblsize_' + LBL.type] = [LBL.w, LBL.h, LBL.sizeKey]; S.settings['lblf_' + LBL.type + '_' + LBL.design] = { f: { ...LBL.o.f }, txt: LBL.o.txt || '', nm: LBL.o.nm || 'nocolor', ps: LBL.o.ps || 1, qrt: LBL.o.qrt || 'policy', bcm: LBL.o.bcm || 'code' }; commit(); toast('حُفظ: التصميم والمقاس والمعلومات الظاهرة'); };
  $('#lb-print').onclick = () => printLabels(false);
  $('#lb-pdf').onclick = () => printLabels(true);
  prev();
  if (!LBL.list.length) drawList();
});
/** أبيض وأسود حاد للطابعات الحرارية: الأخضر والرمادي يصيرون أسود، والفاتح أبيض */
function canvasBW(cv) {
  const x = cv.getContext('2d'), im = x.getImageData(0, 0, cv.width, cv.height), d = im.data;
  for (let i = 0; i < d.length; i += 4) { const l = 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2], v = l < 175 ? 0 : 255; d[i] = d[i + 1] = d[i + 2] = v; d[i + 3] = 255; }
  x.putImageData(im, 0, 0);
}
/** طباعة: صفحة بمقاس الملصق للطابعة الحرارية، أو A4 بخطوط قص */
async function printLabels(asPdf) {
  const T = DES[LBL.type], xs = LBL.list.filter(x => x.qty > 0 && (!T.needsRoll || x.roll) && (!T.needsPiece || x.piece));
  if (!xs.length) return toast('لا يوجد ما يُطبع', 'err');
  const W = LBL.w, H = LBL.h, copies = xs.flatMap(x => Array(x.qty).fill(x)), CAL = lblCal(), bw = LBL.mode === 'thermal' && CAL.bw;
  if (LBL.mode === 'thermal' && !lblFitsPrinter(W, H) && !(await confirmBox(`المقاس المختار ${W}×${H} مم أكبر من ملصق الطابعة ${CAL.pw}×${CAL.ph} مم، وبيطلع الملصق الواحد على أكثر من ملصق.\nتكمل الطباعة كذا؟ (للتصحيح: اختر مقاس ${CAL.pw}×${CAL.ph})`, 'اطبع كذا'))) return;
  if (copies.length > 2000) return toast('الحد 2000 ملصق في المرة', 'err');
  let pages = [], pw = W, ph = H;
  if (LBL.mode === 'a4') {
    const F = a4Fit(W, H); pw = 210; ph = 297;
    if (!F.n) return toast('المقاس أكبر من ورقة A4', 'err');
    const ox = (210 - (F.cols * F.W + (F.cols - 1) * 2)) / 2, oy = (297 - (F.rows * F.H + (F.rows - 1) * 2)) / 2;
    for (let i = 0; i < copies.length; i += F.n) pages.push(copies.slice(i, i + F.n).map((x, j) => { const r = Math.floor(j / F.cols), c = j % F.cols; return `<div class="cut" style="top:${oy + r * (F.H + 2)}mm;right:${ox + c * (F.W + 2)}mm;width:${F.W}mm;height:${F.H}mm"><div style="position:absolute;top:0;right:0;${F.rot ? `transform:rotate(90deg) translateY(-${F.W}mm);transform-origin:top right;` : ''}">${renderLabel(LBL.type, LBL.design, x, W, H, LBL.o)}</div></div>`; }).join(''));
  } else {
    const cal = lblCal(), rot = cal.rot === 90 && !asPdf, off = !asPdf && (cal.dx || cal.dy) ? `transform:translate(${-cal.dx}mm,${cal.dy}mm);` : '';
    if (rot) { pw = H; ph = W; }
    pages = copies.map(x => { const L = renderLabel(LBL.type, LBL.design, x, W, H, LBL.o); return rot ? `<div style="position:absolute;top:0;right:0;transform:rotate(90deg) translateY(-${H}mm) ${off.replace('transform:', '').replace(';', '')};transform-origin:top right">${L}</div>` : off ? `<div style="${off}">${L}</div>` : L; });
  }
  const holder = document.createElement('div'); holder.id = 'label-print';
  holder.innerHTML = `<style>@page{size:${pw}mm ${ph}mm;margin:0}</style>` + pages.map(p => `<div class="lpage${bw ? ' bw' : ''}" style="width:${pw}mm;height:${ph}mm">${p}</div>`).join('');
  document.body.appendChild(holder); hydrateCodes(holder);
  if (LBL.type === 'price') { const t = new Date().toISOString(); xs.forEach(x => x.item.labelPrintedAt = t); commit(); }
  logAct('طباعة ملصقات', DES[LBL.type].t + ' × ' + copies.length);
  try {
    if (asPdf === 'png') {
      if (!window.html2canvas) throw new Error('مكتبة الصور غير محمّلة');
      const all = $$('.lpage', holder), els = all.slice(0, 60), files = [];
      if (all.length > 60) toast('الصور: أول 60 ملصق فقط — للباقي استخدم PDF', 'warn');
      for (let i = 0; i < els.length; i++) { const cv = await html2canvas(els[i], { scale: 203 / 96, backgroundColor: '#ffffff', logging: false }); if (bw) canvasBW(cv); const b = await new Promise(r => cv.toBlob(r, 'image/png')); files.push(new File([b], 'label-' + (i + 1) + '.png', { type: 'image/png' })); }
      if (navigator.canShare && navigator.canShare({ files })) await navigator.share({ files, title: 'ملصقات' });
      else files.forEach(f => downloadFile(f.name, f));
    } else if (asPdf) {
      if (!window.jspdf || !window.html2canvas) throw new Error('مكتبات PDF غير محمّلة');
      toast('جاري تجهيز PDF…');
      const pdf = new jspdf.jsPDF({ unit: 'mm', format: [pw, ph], orientation: pw > ph ? 'landscape' : 'portrait', compress: true });
      const els = $$('.lpage', holder);
      for (let i = 0; i < els.length; i++) {
        const cv = await html2canvas(els[i], { scale: 300 / 96, backgroundColor: '#ffffff', logging: false }); if (bw) canvasBW(cv);
        if (i) pdf.addPage([pw, ph], pw > ph ? 'landscape' : 'portrait');
        pdf.addImage(cv.toDataURL('image/png'), 'PNG', 0, 0, pw, ph, undefined, 'FAST');
      }
      const fn = 'ملصقات-' + DES[LBL.type].t + '-' + today() + '.pdf', blob = pdf.output('blob');
      const file = typeof File === 'function' ? new File([blob], fn, { type: 'application/pdf' }) : null;
      let shared = false;
      if (asPdf === 'share' && file && navigator.canShare && navigator.canShare({ files: [file] })) { try { await navigator.share({ files: [file], title: 'ملصقات للطباعة' }); shared = true; } catch (e) { if (e && e.name === 'AbortError') shared = true; } }
      if (!shared) { if (asPdf === 'share') toast('المشاركة غير مدعومة على هذا المتصفح — نزّلنا ملف PDF، افتحه من تطبيق الطابعة', 'warn'); downloadFile(fn, blob); }
    } else {
      document.body.classList.add('printing-labels');
      await new Promise(r => setTimeout(r, 120)); window.print();
    }
  } catch (e) { toast(e.message, 'err'); }
  finally { setTimeout(() => { holder.remove(); document.body.classList.remove('printing-labels'); }, 600); }
}
