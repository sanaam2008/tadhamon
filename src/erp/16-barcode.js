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
const itemEan = it => eanFull('20' + codeDigits(it.code) + '00000');
const pieceEan = (it, m) => eanFull('21' + codeDigits(it.code) + String(Math.round(m * 100)).padStart(5, '0'));
const itemBarcode = it => it.barcode || itemEan(it);
/** تفسير أي كود ممسوح: رول، قطعة مقصوصة، صنف داخلي، باركود مصنع، رقم صنف، موقع */
function parseScan(raw) {
  const v = String(raw || '').trim().replace(/\s+/g, '');
  if (!v) return null;
  if (/^LOC-/i.test(v)) return { kind: 'loc', loc: v.slice(4).toUpperCase() };
  const r = S.rolls.find(x => x.no === v || x.no.toUpperCase() === v.toUpperCase());
  if (r) return { kind: 'roll', roll: r, item: item(r.itemId) };
  if (/^\d{13}$/.test(v) && eanCheck(v.slice(0, 12)) === v[12]) {
    if (v.startsWith('21')) { const it = S.items.find(i => codeDigits(i.code) === v.slice(2, 7)); if (it) return { kind: 'piece', item: it, qty: +v.slice(7, 12) / 100 }; }
    if (v.startsWith('20')) { const it = S.items.find(i => codeDigits(i.code) === v.slice(2, 7)); if (it) return { kind: 'item', item: it }; }
  }
  const it = S.items.find(i => i.barcode && i.barcode === v) || itemByCode(v);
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
    const q = qrcode(0, 'M'); q.addData(d.dataset.v); q.make(); const n = q.getModuleCount(); let p = '';
    for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) if (q.isDark(r, c)) p += `M${c} ${r}h1v1h-1z`;
    d.innerHTML = `<svg viewBox="-1 -1 ${n + 2} ${n + 2}" shape-rendering="crispEdges"><rect x="-1" y="-1" width="${n + 2}" height="${n + 2}" fill="#fff"/><path d="${p}" fill="#111"/></svg>`;
  });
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
const BCH = (v, f, hmm) => { const t = f === 'EAN13' ? v[0] + ' ' + v.slice(1, 7) + ' ' + v.slice(7) : v; const v12 = f === 'EAN13' ? v.slice(0, 12) : v; return `<div class="bcw" style="height:${hmm}mm"><svg class="bc" data-v="${esc(v12)}" data-f="${f}"></svg><div class="bct" style="font-size:${Math.max(1.6, hmm * .16)}mm">${esc(t)}</div></div>`; };
const QRH = (v, mm) => `<div class="qr" data-v="${esc(v)}" style="width:${mm}mm;height:${mm}mm;flex-shrink:0"></div>`;
const LGH = mm => `<img class="lg" src="${LOGO}" alt="" style="width:${mm}mm;height:${mm}mm">`;
const fmtP = n => Number(n).toLocaleString('en-US', { minimumFractionDigits: n % 1 ? 2 : 0, maximumFractionDigits: 2 });
const siteLink = it => (S.settings.siteUrl || 'https://tadhamon1st.sa').replace(/\/+$/, '') + '/#p-' + encodeURIComponent(it.code);
const unitWord = it => it.unit === 'م طولي' ? 'للمتر الطولي' : it.unit === 'قطعة' ? 'للقطعة' : 'لل' + it.unit;
const perM2 = it => num(it.width) ? fmtP(r2(it.price / it.width)) + ' ر.س للمتر المربع' : '';
const PRC = (it, k, cls = 'g') => `<span class="num ${cls}" style="font-size:${k * 7.2}mm;font-weight:700">${fmtP(it.price)}<span class="cur">ر.س</span></span>`;

/* بيانات العنصر للملصق: صنف أو رول أو قطعة أو موقع */
function labelData(x) {
  const it = x.item, rl = x.roll;
  return { ...it, name: it.name, ean: itemBarcode(it), roll: rl ? rl.no : '', len: rl ? r3(rollRemaining(rl.id) || rl.origLen) : '', lot: rl ? (rl.lot || '—') : '', date: rl ? rl.at : today(), sup: (supp(it.supplierId) || {}).name || '', piece: x.piece || 0, loc: x.loc || '', old: x.old || it.oldPrice || 0 };
}
const DES = {
  price: { t: 'بطاقة سعر', sizes: [['70×35', 70, 35, 'رف صغير'], ['58×40', 58, 40, 'حراري'], ['100×50', 100, 50, 'حراري كبير'], ['105×74', 105, 74, 'A7'], ['148×105', 148, 105, 'A6 للعينات'], ['210×148', 210, 148, 'A5 للعروض']], def: 4,
    d: [['كلاسيك أخضر', (it, o, W, H, k) => `<div style="height:100%;display:flex;flex-direction:column">
        <div style="background:#07740b;color:#fff;display:flex;align-items:center;gap:${k * 1.2}mm;padding:${k}mm ${k * 1.6}mm">${o.logo ? `<span style="background:#fff;border-radius:50%;padding:${k * .25}mm;display:flex">${LGH(k * 4)}</span>` : ''}<span style="font-size:${k * 1.75}mm;font-weight:700">${esc(S.settings.company)}</span></div>
        <div style="flex:1;display:flex;flex-direction:column;justify-content:center;padding:${k}mm ${k * 1.6}mm;gap:${k * .5}mm"><p style="font-size:${k * 2.6}mm;font-weight:700">${esc(it.name)}</p>
          <p style="font-size:${k * 1.5}mm;color:#56635b">${esc([it.color, it.origin, num(it.width) ? 'عرض ' + it.width + ' م' : ''].filter(Boolean).join(' · '))}</p>
          <div style="display:flex;align-items:baseline;gap:${k}mm;flex-wrap:wrap">${o.offer && it.old ? `<span class="num strike" style="font-size:${k * 2.4}mm">${fmtP(it.old)}</span>` : ''}${PRC(it, k * .82)}<span style="font-size:${k * 1.6}mm;font-weight:600">${unitWord(it)}</span></div>
          <p style="font-size:${k * 1.45}mm;color:#56635b">${o.m2 && num(it.width) ? perM2(it) + ' · ' : ''}شامل ضريبة القيمة المضافة</p></div>
        <div style="display:flex;align-items:flex-end;gap:${k * 1.5}mm;padding:0 ${k * 1.6}mm ${k * .6}mm"><div style="flex:1">${BCH(it.ean, 'EAN13', k * 5)}</div>${o.qr ? QRH(siteLink(it), k * 6) : ''}</div>
        <div style="display:flex;justify-content:space-between;font-size:${k * 1.15}mm;color:#7d877f;padding:0 ${k * 1.6}mm ${k * .8}mm"><span>رقم الصنف ${esc(it.code)}</span>${o.date ? `<span class="num">طُبعت ${today()}</span>` : ''}</div></div>`],
      ['فاخر ذهبي', (it, o, W, H, k) => `<div style="height:100%;background:#fbf8f0;padding:${k * 1.2}mm"><div style="height:100%;border:${k * .25}mm solid #b8963e;outline:${k * .1}mm solid #b8963e;outline-offset:-${k * .8}mm;display:flex;flex-direction:column;align-items:center;justify-content:space-between;text-align:center;padding:${k * 1.6}mm">
        ${o.logo ? LGH(k * 5) : '<span></span>'}<div><p style="font-size:${k * 2.5}mm;font-weight:700">${esc(it.name)}</p><p style="font-size:${k * 1.4}mm;color:#9a7a2c">${esc([it.color, it.origin].filter(Boolean).join(' · '))}</p></div>
        <div style="width:30%;height:${k * .15}mm;background:#b8963e"></div>
        <div>${o.offer && it.old ? `<p class="num strike" style="font-size:${k * 2.2}mm">${fmtP(it.old)} ر.س</p>` : ''}${PRC(it, k)}<p style="font-size:${k * 1.5}mm;font-weight:600">${unitWord(it)} — شامل الضريبة</p>${o.m2 && num(it.width) ? `<p style="font-size:${k * 1.3}mm;color:#7d877f">${perM2(it)}</p>` : ''}</div>
        <div style="display:flex;gap:${k * 1.2}mm;align-items:center">${o.qr ? QRH(siteLink(it), k * 6) : ''}<span style="font-size:${k * 1.2}mm;color:#7d877f;text-align:right">${o.qr ? 'امسح للتفاصيل<br>' : ''}رقم ${esc(it.code)}${o.date ? '<br>' + today() : ''}</span></div></div></div>`],
      ['عرض خاص', (it, o, W, H, k) => `<div style="height:100%;display:flex;flex-direction:column;padding:${k * 1.4}mm ${k * 1.8}mm;gap:${k * .6}mm;position:relative">
        <div style="position:absolute;top:${k * 2.4}mm;left:-${k * 5}mm;width:${k * 20}mm;transform:rotate(-35deg);background:#c2410c;color:#fff;text-align:center;font-size:${k * 1.7}mm;font-weight:700;padding:${k * .35}mm 0">عرض</div>
        <div style="display:flex;align-items:center;gap:${k}mm">${o.logo ? LGH(k * 3.6) : ''}<span style="font-size:${k * 1.3}mm;color:#56635b">${esc(S.settings.company)}</span></div>
        <p style="font-size:${k * 2.5}mm;font-weight:700">${esc(it.name)}</p>
        <div style="display:flex;align-items:baseline;gap:${k * 1.5}mm;flex-wrap:wrap">${it.old ? `<span class="num strike" style="font-size:${k * 2.6}mm">${fmtP(it.old)}</span>` : ''}${PRC(it, k, 'red')}</div>
        <p style="font-size:${k * 1.5}mm">${it.old > it.price ? `<b class="red">وفّر ${fmtP(r2(it.old - it.price))} ر.س</b> ` : ''}${unitWord(it)} · شامل الضريبة</p>${o.m2 && num(it.width) ? `<p style="font-size:${k * 1.3}mm;color:#56635b">${perM2(it)}</p>` : ''}
        <div style="margin-top:auto;display:flex;align-items:flex-end;gap:${k * 1.2}mm"><div style="flex:1">${BCH(it.ean, 'EAN13', k * 5.5)}</div><span style="font-size:${k * 1.15}mm;color:#7d877f">العرض حتى نفاد الكمية${o.date ? '<br>' + today() : ''}</span></div></div>`],
      ['رف أفقي', (it, o, W, H, k) => `<div style="height:100%;display:flex"><div style="flex:1.35;padding:${k * 1.1}mm ${k * 1.4}mm;display:flex;flex-direction:column;justify-content:space-between;gap:${k * .5}mm"><div><p style="font-size:${k * 2.2}mm;font-weight:700">${esc(it.name)}</p><p style="font-size:${k * 1.3}mm;color:#56635b">${esc([it.color, num(it.width) ? 'عرض ' + it.width + ' م' : it.origin].filter(Boolean).join(' · '))}</p></div>${BCH(it.ean, 'EAN13', k * 5)}</div>
        <div style="flex:1;background:#07740b;color:#fff;display:flex;flex-direction:column;align-items:center;justify-content:center;text-align:center;padding:${k}mm">${o.offer && it.old ? `<span class="num strike" style="font-size:${k * 1.8}mm;color:#cfe8cf">${fmtP(it.old)}</span>` : ''}<span class="num" style="font-size:${k * 6.4}mm;font-weight:700">${fmtP(it.price)}</span><span style="font-size:${k * 1.35}mm">ر.س ${unitWord(it)}</span>${o.m2 && num(it.width) ? `<span style="font-size:${k * 1.15}mm;opacity:.85">${perM2(it)}</span>` : ''}</div></div>`]] },
  item: { t: 'ملصق صنف (باركود)', sizes: [['40×25', 40, 25, 'حراري صغير'], ['50×25', 50, 25, 'حراري'], ['50×30', 50, 30, 'حراري'], ['58×40', 58, 40, 'حراري']], def: 2,
    d: [['قياسي', (it, o, W, H, k) => `<div style="height:100%;display:flex;flex-direction:column;justify-content:space-between;padding:${k * 1.1}mm ${k * 1.4}mm"><div style="display:flex;justify-content:space-between;gap:${k}mm;align-items:baseline"><p style="font-size:${k * 2.2}mm;font-weight:700;overflow:hidden;white-space:nowrap;text-overflow:ellipsis">${esc(it.name)}</p><span class="num g" style="font-size:${k * 2.6}mm;font-weight:700">${fmtP(it.price)}</span></div>${BCH(it.ean, 'EAN13', H * .5)}<div style="display:flex;justify-content:space-between;font-size:${k * 1.3}mm;color:#56635b"><span>${esc(it.color || '')}</span><span>ر.س ${unitWord(it)}</span></div></div>`],
      ['باركود كبير', (it, o, W, H, k) => `<div style="height:100%;display:flex;flex-direction:column;justify-content:center;gap:${k * .5}mm;padding:${k * .9}mm ${k * 1.2}mm"><p style="font-size:${k * 1.9}mm;font-weight:600;text-align:center;overflow:hidden;white-space:nowrap;text-overflow:ellipsis">${esc(it.name)}</p>${BCH(it.ean, 'EAN13', H * .66)}</div>`],
      ['بالشعار', (it, o, W, H, k) => `<div style="height:100%;display:flex;flex-direction:column;padding:${k}mm ${k * 1.3}mm;gap:${k * .4}mm"><div style="display:flex;gap:${k}mm;align-items:center">${o.logo ? LGH(k * 4.2) : ''}<div style="flex:1;overflow:hidden"><p style="font-size:${k * 1.9}mm;font-weight:700;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${esc(it.name)}</p><p style="font-size:${k * 1.25}mm;color:#56635b">${esc([it.color, num(it.width) ? 'عرض ' + it.width + ' م' : it.origin].filter(Boolean).join(' · '))}</p></div><span class="num g" style="font-size:${k * 2.4}mm;font-weight:700">${fmtP(it.price)}<span class="cur">ر.س</span></span></div><div style="flex:1;display:flex;align-items:flex-end">${BCH(it.ean, 'EAN13', H * .42)}</div></div>`]] },
  roll: { t: 'ملصق رول', sizes: [['100×50', 100, 50, 'حراري'], ['100×75', 100, 75, 'حراري'], ['100×150', 100, 150, 'حراري شحن'], ['58×40', 58, 40, 'حراري صغير']], def: 1, needsRoll: 1,
    d: [['كامل', (it, o, W, H, k) => `<div style="height:100%;display:flex;flex-direction:column;padding:${k * 1.2}mm ${k * 1.6}mm;gap:${k * .7}mm"><div style="display:flex;align-items:center;gap:${k}mm;border-bottom:${k * .25}mm solid #07740b;padding-bottom:${k * .6}mm">${o.logo ? LGH(k * 4.4) : ''}<div style="flex:1"><p style="font-size:${k * 2.2}mm;font-weight:700">${esc(it.name)}</p><p style="font-size:${k * 1.25}mm;color:#56635b">رقم الصنف ${esc(it.code)}${it.sup ? ' · ' + esc(it.sup) : ''}</p></div></div>
        <div style="display:grid;grid-template-columns:repeat(3,1fr);gap:${k * .5}mm ${k}mm;font-size:${k * 1.3}mm">${[['اللون', it.color || '—'], ['العرض', num(it.width) ? it.width + ' م' : '—'], ['الطول', fmtQ(it.len) + ' م'], ['التشغيلة', it.lot], ['الدخول', it.date], ['المنشأ', it.origin || '—']].map(([a, b]) => `<div><span style="color:#7d877f">${a}</span><br><b>${esc(b)}</b></div>`).join('')}</div>
        <div style="flex:1;display:flex;flex-direction:column;justify-content:flex-end">${BCH(it.roll, 'CODE128', Math.max(8, H * .28))}</div></div>`],
      ['رقم كبير', (it, o, W, H, k) => `<div style="height:100%;display:flex;flex-direction:column;justify-content:space-between;padding:${k * 1.2}mm ${k * 1.6}mm"><div style="display:flex;justify-content:space-between;align-items:baseline"><span class="num g" style="font-size:${k * 4.6}mm;font-weight:700;direction:ltr">${esc(it.roll)}</span><span class="num" style="font-size:${k * 3}mm;font-weight:700">${fmtQ(it.len)} م</span></div><p style="font-size:${k * 1.6}mm">${esc(it.name)} · ${esc(it.color || '')} · ${esc(it.lot)}</p>${BCH(it.roll, 'CODE128', Math.max(8, H * .4))}</div>`]] },
  piece: { t: 'قطعة مقصوصة', sizes: [['58×40', 58, 40, 'حراري'], ['50×30', 50, 30, 'حراري'], ['100×50', 100, 50, 'حراري']], def: 0, needsPiece: 1,
    d: [['قطعة بالسعر', (it, o, W, H, k) => `<div style="height:100%;display:flex;flex-direction:column;padding:${k * 1.1}mm ${k * 1.4}mm;gap:${k * .4}mm"><div style="display:flex;justify-content:space-between;align-items:center"><span style="background:#07740b;color:#fff;font-size:${k * 1.3}mm;font-weight:700;padding:${k * .2}mm ${k * .8}mm;border-radius:${k * .5}mm">قطعة مقصوصة</span><span class="num" style="font-size:${k * 1.2}mm;color:#7d877f">${esc(it.roll)}</span></div>
        <p style="font-size:${k * 1.8}mm;font-weight:700;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${esc(it.name)}</p><div style="display:flex;justify-content:space-between;align-items:baseline"><span class="num" style="font-size:${k * 3.6}mm;font-weight:700">${fmtP(it.piece)} م</span><span class="num g" style="font-size:${k * 2.8}mm;font-weight:700">${fmtP(r2(it.piece * it.price))}<span class="cur">ر.س</span></span></div>
        <div style="flex:1;display:flex;align-items:flex-end">${BCH(pieceEan(it, it.piece), 'EAN13', H * .34)}</div></div>`],
      ['مختصر', (it, o, W, H, k) => `<div style="height:100%;display:flex;flex-direction:column;justify-content:space-between;padding:${k * .9}mm ${k * 1.2}mm"><div style="display:flex;justify-content:space-between;font-size:${k * 1.7}mm;font-weight:700"><span style="overflow:hidden;white-space:nowrap;text-overflow:ellipsis">${esc(it.name)}</span><span class="num">${fmtP(it.piece)} م</span></div>${BCH(pieceEan(it, it.piece), 'EAN13', H * .55)}</div>`]] },
  display: { t: 'بطاقة عرض للعملاء (QR)', sizes: [['105×148', 105, 148, 'A6 عمودي'], ['90×55', 90, 55, 'بطاقة'], ['60×120', 60, 120, 'معلّقة'], ['148×210', 148, 210, 'A5 عمودي']], def: 0,
    d: [['معلّقة', (it, o, W, H, k) => `<div style="height:100%;display:flex;flex-direction:column;align-items:center;text-align:center;padding:${k * 1.6}mm;gap:${k}mm;background:linear-gradient(#fff 72%,#eef6ee)"><div style="width:${k * 3}mm;height:${k * 3}mm;border-radius:50%;border:${k * .25}mm solid #b9c6bc;flex-shrink:0"></div>
        ${o.logo ? LGH(k * 6) : ''}<p style="font-size:${k * 1.3}mm;color:#07740b;font-weight:600">${esc(S.settings.company)}</p><p style="font-size:${k * 2.8}mm;font-weight:700">${esc(it.name)}</p><p style="font-size:${k * 1.5}mm;color:#56635b">${esc([it.color, it.origin, num(it.width) ? 'عرض ' + it.width + ' م' : ''].filter(Boolean).join(' · '))}</p>
        ${o.price ? `<div>${PRC(it, k * .8)} <span style="font-size:${k * 1.4}mm">${unitWord(it)}</span></div>` : ''}
        <div style="margin-top:auto;display:flex;flex-direction:column;align-items:center;gap:${k * .6}mm">${QRH(siteLink(it), Math.min(W, H) * .42)}<p style="font-size:${k * 1.45}mm;font-weight:600">صوّر الرمز بكاميرا جوالك</p><p style="font-size:${k * 1.2}mm;color:#56635b">التفاصيل والطلب بالواتساب · رقم ${esc(it.code)}</p></div></div>`],
      ['شريط أخضر', (it, o, W, H, k) => `<div style="height:100%;display:flex"><div style="width:28%;background:#07740b;display:flex;flex-direction:column;align-items:center;justify-content:space-between;padding:${k * 1.2}mm ${k * .6}mm;color:#fff">${o.logo ? `<span style="background:#fff;border-radius:50%;padding:${k * .3}mm;display:flex">${LGH(k * 4.6)}</span>` : '<span></span>'}<span style="writing-mode:vertical-rl;font-size:${k * 1.5}mm;font-weight:600">التضامن الأول للمفروشات</span></div>
        <div style="flex:1;padding:${k * 1.4}mm;display:flex;flex-direction:column;gap:${k * .7}mm"><p style="font-size:${k * 1.3}mm;color:#9a7a2c;font-weight:600">${esc(it.dept || '')}</p><p style="font-size:${k * 2.4}mm;font-weight:700">${esc(it.name)}</p><p style="font-size:${k * 1.35}mm;color:#56635b">${esc([it.color, it.origin].filter(Boolean).join(' · '))}</p>${o.price ? `<div>${PRC(it, k * .7)} <span style="font-size:${k * 1.3}mm">${unitWord(it)}</span></div>` : ''}
        <div style="margin-top:auto;display:flex;gap:${k}mm;align-items:center">${QRH(siteLink(it), Math.min(W * .72, H) * .4)}<span style="font-size:${k * 1.3}mm;font-weight:600">امسح للتفاصيل<br>والطلب بالواتساب</span></div></div></div>`]] },
  loc: { t: 'ملصق موقع وجرد', sizes: [['100×50', 100, 50, 'حراري'], ['70×35', 70, 35, 'حراري'], ['150×100', 150, 100, 'لوحة رف']], def: 0,
    d: [['موقع رف', (it, o, W, H, k) => `<div style="height:100%;display:flex;flex-direction:column;justify-content:space-between;padding:${k * 1.2}mm ${k * 1.6}mm;border-top:${k * 1.4}mm solid #07740b"><div style="display:flex;justify-content:space-between;align-items:center"><span class="num" style="font-size:${k * 6.4}mm;font-weight:700;direction:ltr">${esc(it.loc)}</span><span style="font-size:${k * 1.4}mm;color:#56635b;text-align:left">${esc(branchName(it.branch || defaultBranch()))}</span></div>${BCH('LOC-' + it.loc, 'CODE128', H * .32)}</div>`],
      ['تم الجرد', (it, o, W, H, k) => `<div style="height:100%;display:flex;flex-direction:column;padding:${k * 1.1}mm ${k * 1.4}mm;gap:${k * .5}mm"><div style="display:flex;justify-content:space-between;align-items:center"><span style="font-size:${k * 2.4}mm;font-weight:700" class="g">✓ تم الجرد ${yearOf(today())}</span><span class="num" style="font-size:${k * 1.4}mm;direction:ltr">${esc(it.roll || it.code)}</span></div><p style="font-size:${k * 1.4}mm">${esc(it.name)} · المتبقي: ____ م</p><div style="display:flex;gap:${k * 2}mm;font-size:${k * 1.3}mm;color:#56635b"><span>العدّاد: ________</span><span>التاريخ: ____/____</span></div><div style="flex:1;display:flex;align-items:flex-end">${BCH(it.roll || it.ean, it.roll ? 'CODE128' : 'EAN13', H * .3)}</div></div>`]] }
};
function renderLabel(type, di, x, W, H, o) {
  const k = Math.min(W, H) / 30, d = labelData(x);
  return `<div class="L" style="width:${W}mm;height:${H}mm"><div class="in">${DES[type].d[di][1](d, o, W, H, k)}</div></div>`;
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
const LBL = { type: 'price', design: 0, w: 148, h: 105, sizeKey: '148×105', mode: 'thermal', list: [], o: { logo: true, m2: true, qr: true, offer: false, date: true, price: true } };
function lblDefaults(type) {
  const t = DES[type], z = t.sizes[t.def]; LBL.type = type; LBL.design = +(S.settings['lbl_' + type] || 0); LBL.w = z[1]; LBL.h = z[2]; LBL.sizeKey = z[0];
  const saved = S.settings['lblsize_' + type]; if (saved) { LBL.w = saved[0]; LBL.h = saved[1]; LBL.sizeKey = saved[2]; }
}
/** فتح المصمم بقائمة جاهزة: [{item, roll?, piece?, loc?, qty}] */
function openLabels(type, list) { lblDefaults(type); LBL.list = list || []; go('#/labels?t=' + type + '&x=' + uid()); }
route('labels', () => {
  guard('inventory'); setTitle('الملصقات وبطاقات السعر');
  const qt = CUR.q.get('t'); if (qt && DES[qt] && qt !== LBL.type) lblDefaults(qt);
  if (!LBL.list.length && LBL.type !== 'loc') LBL.list = S.items.filter(i => i.active !== false && i.unit !== 'خدمة').slice(0, 3).map(it => ({ item: it, qty: 1 }));
  if (CUR.q.get('chg')) { const xs = S.items.filter(i => i.priceChangedAt && (!i.labelPrintedAt || i.labelPrintedAt < i.priceChangedAt)); if (xs.length) LBL.list = xs.map(it => ({ item: it, qty: 1 })); }
  const T = DES[LBL.type];
  view().innerHTML = `<div class="lbl">
    <div class="card lbl-ctrl">
      <div class="chips">${Object.entries(DES).map(([k, v]) => `<button class="chip" data-t="${k}" aria-pressed="${k === LBL.type}">${esc(v.t)}</button>`).join('')}</div>
      <div class="form-grid" style="margin-top:10px">
        ${fld('التصميم', `<select id="lb-d">${T.d.map((d, i) => opt(i, d[0], LBL.design)).join('')}</select>`)}
        ${fld('المقاس', `<select id="lb-s">${T.sizes.map((z, i) => opt(i, z[0] + ' مم — ' + z[3], z[0] === LBL.sizeKey ? i : -1)).join('')}${opt('c', 'مقاس مخصص…', LBL.sizeKey === 'c' ? 'c' : '')}</select>`)}
        ${fld('العرض (مم)', `<input id="lb-w" type="number" min="20" max="300" value="${LBL.w}">`)}${fld('الارتفاع (مم)', `<input id="lb-h" type="number" min="15" max="300" value="${LBL.h}">`)}
        ${fld('الطباعة على', `<select id="lb-m">${opt('thermal', 'طابعة ملصقات (ملصق لكل صفحة)', LBL.mode)}${opt('a4', 'ورق A4 (عدة ملصقات مع خطوط قص)', LBL.mode)}</select>`)}
      </div>
      <div class="opts">${[['logo', 'الشعار'], ['m2', 'سعر المتر المربع'], ['qr', 'رمز QR'], ['offer', 'السعر القديم مشطوب'], ['date', 'تاريخ الطباعة'], ['price', 'السعر في بطاقة العرض']].map(([k, t]) => `<label><input type="checkbox" data-o="${k}" ${LBL.o[k] ? 'checked' : ''}> ${t}</label>`).join('')}</div>
      <div class="toolbar" style="margin-top:10px">${LBL.type === 'loc' ? `<input id="lb-loc" dir="ltr" placeholder="مثال: A-01-1, A-01-2, B-03-1">` : `<input id="lb-q" list="dl-items" placeholder="أضف صنفاً أو رولاً (رقم، باركود، اسم)">${itemDatalist()}<button class="btn sm" id="lb-scan">📷 مسح</button><select id="lb-dept">${opt('', '— أضف قسماً كاملاً —')}${DEPTS.map(d => opt(d, d)).join('')}</select><button class="btn sm" id="lb-chg">أصناف تغيّر سعرها</button>`}<button class="btn sm danger" id="lb-clr">مسح القائمة</button></div>
      <div id="lb-list"></div>
      <div class="toolbar" style="margin-top:10px"><button class="btn primary" id="lb-print">🖨 طباعة</button><button class="btn" id="lb-pdf">PDF بالمقاس</button><button class="btn" id="lb-save">حفظ كإعداد افتراضي لهذا النوع</button><span class="muted small" id="lb-count"></span></div>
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
    $('#lb-info').textContent = `${W}×${H} مم · ${s > 1.01 ? 'مكبّر للمعاينة' : s < .99 ? 'مصغّر للمعاينة' : 'بالمقاس الحقيقي'} · على A4: ${F.n || 1} في الصفحة${F.rot ? ' (مدوّر)' : ''}`;
    drawList();
  };
  const add = x => { if (!x) return toast('غير موجود', 'err'); const f = LBL.list.find(y => y.item === x.item && y.roll === x.roll && y.piece === x.piece); if (f) f.qty++; else LBL.list.push({ ...x, qty: x.qty || 1 }); prev(); };
  const addCode = v => { const p = parseScan(v); if (!p) return toast('الكود غير معروف: ' + v, 'err'); if (p.kind === 'roll') add({ item: p.item, roll: p.roll, piece: p.roll.piece ? p.roll.origLen : 0 }); else if (p.kind === 'piece') add({ item: p.item, piece: p.qty }); else if (p.kind === 'item') add({ item: p.item }); };
  $$('[data-t]').forEach(b => b.onclick = () => { lblDefaults(b.dataset.t); if (b.dataset.t === 'loc') LBL.list = []; ROUTES.labels(); });
  $('#lb-d').onchange = e => { LBL.design = +e.target.value; prev(); };
  $('#lb-s').onchange = e => { if (e.target.value === 'c') { LBL.sizeKey = 'c'; return; } const z = T.sizes[+e.target.value]; LBL.w = z[1]; LBL.h = z[2]; LBL.sizeKey = z[0]; $('#lb-w').value = LBL.w; $('#lb-h').value = LBL.h; prev(); };
  const cust = () => { LBL.w = Math.min(300, Math.max(20, num($('#lb-w').value))); LBL.h = Math.min(300, Math.max(15, num($('#lb-h').value))); LBL.sizeKey = 'c'; $('#lb-s').value = 'c'; prev(); };
  $('#lb-w').onchange = cust; $('#lb-h').onchange = cust;
  $('#lb-m').onchange = e => { LBL.mode = e.target.value; };
  $$('[data-o]').forEach(c => c.onchange = () => { LBL.o[c.dataset.o] = c.checked; prev(); });
  if (LBL.type === 'loc') $('#lb-loc').onchange = e => { e.target.value.split(/[,،\s]+/).map(x => x.trim().toUpperCase()).filter(Boolean).forEach(l => LBL.list.push({ loc: l, item: { code: l, name: 'موقع ' + l, price: 0 }, qty: 1 })); e.target.value = ''; prev(); };
  else {
    $('#lb-q').onchange = e => { addCode(e.target.value); e.target.value = ''; };
    $('#lb-scan').onclick = async () => { const c = await scanCamera(); if (c) addCode(c); };
    $('#lb-dept').onchange = e => { S.items.filter(i => i.dept === e.target.value && i.active !== false).forEach(it => add({ item: it })); e.target.value = ''; };
    $('#lb-chg').onclick = () => { const xs = S.items.filter(i => i.priceChangedAt && (!i.labelPrintedAt || i.labelPrintedAt < i.priceChangedAt)); if (!xs.length) return toast('كل بطاقات الأسعار محدّثة'); LBL.list = xs.map(it => ({ item: it, qty: 1 })); prev(); toast(xs.length + ' صنف تغيّر سعره ويحتاج بطاقة'); };
  }
  $('#lb-clr').onclick = () => { LBL.list = []; prev(); };
  $('#lb-save').onclick = () => { S.settings['lbl_' + LBL.type] = LBL.design; S.settings['lblsize_' + LBL.type] = [LBL.w, LBL.h, LBL.sizeKey]; commit(); toast('حُفظ كإعداد افتراضي'); };
  $('#lb-print').onclick = () => printLabels(false);
  $('#lb-pdf').onclick = () => printLabels(true);
  prev();
  if (!LBL.list.length) drawList();
});
/** طباعة: صفحة بمقاس الملصق للطابعة الحرارية، أو A4 بخطوط قص */
async function printLabels(asPdf) {
  const T = DES[LBL.type], xs = LBL.list.filter(x => x.qty > 0 && (!T.needsRoll || x.roll) && (!T.needsPiece || x.piece));
  if (!xs.length) return toast('لا يوجد ما يُطبع', 'err');
  const W = LBL.w, H = LBL.h, copies = xs.flatMap(x => Array(x.qty).fill(x));
  if (copies.length > 2000) return toast('الحد 2000 ملصق في المرة', 'err');
  let pages = [], pw = W, ph = H;
  if (LBL.mode === 'a4') {
    const F = a4Fit(W, H); pw = 210; ph = 297;
    if (!F.n) return toast('المقاس أكبر من ورقة A4', 'err');
    const ox = (210 - (F.cols * F.W + (F.cols - 1) * 2)) / 2, oy = (297 - (F.rows * F.H + (F.rows - 1) * 2)) / 2;
    for (let i = 0; i < copies.length; i += F.n) pages.push(copies.slice(i, i + F.n).map((x, j) => { const r = Math.floor(j / F.cols), c = j % F.cols; return `<div class="cut" style="top:${oy + r * (F.H + 2)}mm;right:${ox + c * (F.W + 2)}mm;width:${F.W}mm;height:${F.H}mm"><div style="position:absolute;top:0;right:0;${F.rot ? `transform:rotate(90deg) translateY(-${F.W}mm);transform-origin:top right;` : ''}">${renderLabel(LBL.type, LBL.design, x, W, H, LBL.o)}</div></div>`; }).join(''));
  } else pages = copies.map(x => renderLabel(LBL.type, LBL.design, x, W, H, LBL.o));
  const holder = document.createElement('div'); holder.id = 'label-print';
  holder.innerHTML = `<style>@page{size:${pw}mm ${ph}mm;margin:0}</style>` + pages.map(p => `<div class="lpage" style="width:${pw}mm;height:${ph}mm">${p}</div>`).join('');
  document.body.appendChild(holder); hydrateCodes(holder);
  if (LBL.type === 'price') { const t = new Date().toISOString(); xs.forEach(x => x.item.labelPrintedAt = t); commit(); }
  logAct('طباعة ملصقات', DES[LBL.type].t + ' × ' + copies.length);
  try {
    if (asPdf) {
      if (!window.jspdf || !window.html2canvas) throw new Error('مكتبات PDF غير محمّلة');
      toast('جاري تجهيز PDF…');
      const pdf = new jspdf.jsPDF({ unit: 'mm', format: [pw, ph], orientation: pw > ph ? 'landscape' : 'portrait', compress: true });
      const els = $$('.lpage', holder);
      for (let i = 0; i < els.length; i++) {
        const cv = await html2canvas(els[i], { scale: 300 / 96, backgroundColor: '#ffffff', logging: false });
        if (i) pdf.addPage([pw, ph], pw > ph ? 'landscape' : 'portrait');
        pdf.addImage(cv.toDataURL('image/png'), 'PNG', 0, 0, pw, ph, undefined, 'FAST');
      }
      downloadFile('ملصقات-' + DES[LBL.type].t + '-' + today() + '.pdf', pdf.output('blob'));
    } else {
      document.body.classList.add('printing-labels');
      await new Promise(r => setTimeout(r, 120)); window.print();
    }
  } catch (e) { toast(e.message, 'err'); }
  finally { setTimeout(() => { holder.remove(); document.body.classList.remove('printing-labels'); }, 600); }
}
