/* =====================================================================
   الملصقات (إضافات):
   - اسم الصنف على الملصق: كامل · بدون اللون · اسم رقم الصنف · مختصر
   - مقاس 75×50 مم (الملصق الحالي — طابعات EZPOS وأمثالها)
   - 20 تصميم إضافي لملصق الصنف (أبيض وأسود — مناسبة للطابعات الحرارية)
   - اتجاه الطباعة ومعايرة الإزاحة، ومشاركة PDF/صور لتطبيق الطابعة من الجوال
   ===================================================================== */
const LBL_PS = [['1', 'عادي'], ['1.25', 'كبير'], ['1.5', 'كبير جداً'], ['1.8', 'ضخم'], ['2.2', 'أضخم']];
const LBL_NM = [['nocolor', 'بدون اللون'], ['full', 'الاسم كامل'], ['prod', 'اسم رقم الصنف'], ['short', 'مختصر (أول 3 كلمات)']];
/** اسم الصنف بدون اللون: يشيل اللون المكتوب، وما بعد «لون/رقم»، والكلمات/الأرقام الأخيرة الخاصة باللون */
function nameNoColor(it) {
  const full = String((it && it.name) || '').replace(/\s+/g, ' ').trim(); if (!full) return '';
  let n = full;
  const c = String(it.color || '').trim();
  if (c && c.length > 1 && n.includes(c)) { const r = n.replace(c, ' ').replace(/\s+/g, ' ').trim(); if (r.length >= 3) n = r; }
  const g = typeof prodOf === 'function' ? prodOf(it) : '', gn = g && typeof groupName === 'function' ? groupName(g) : '';
  if (gn && gn.length >= 3 && n.startsWith(gn) && gn.split(' ').length >= 2) return gn;
  let w = n.split(' ');
  const k = w.findIndex((x, i) => i > 0 && /^(لون|اللون|رقم)$/.test(x)); if (k > 0) w = w.slice(0, k);
  const tail = typeof GN_TAIL !== 'undefined' ? GN_TAIL : /^$/;
  for (let i = 0; i < 4; i++) {
    const L = w[w.length - 1];
    if (w.length > 1 && tail.test(L)) w.pop();
    else if (w.length > 2 && /^[\dA-Za-z.\-\/#]+$/.test(L) && !/\d+\s*[×x*]\s*\d+/.test(L)) w.pop();
    else break;
  }
  return w.join(' ').replace(/[\s\-–\/(,]+$/, '').trim() || full;
}
function lblName(it, mode) {
  const full = String(it.name || '');
  if (mode === 'full') return full;
  if (mode === 'prod') { const g = typeof prodOf === 'function' ? prodOf(it) : ''; return (g && prodName(g)) || nameNoColor(it); }
  if (mode === 'short') return full.split(/\s+/).slice(0, 3).join(' ');
  return nameNoColor(it);
}

/* ---------- المقاس 75×50 لكل الأنواع اللي تناسبه ---------- */
(() => {
  const z = ['75×50', 75, 50, 'EZPOS — الملصق الحالي'];
  for (const t of ['item', 'price', 'piece', 'roll', 'loc']) if (!DES[t].sizes.some(s => s[0] === z[0])) DES[t].sizes.unshift(z.slice());
  DES.item.def = 0;
  for (const t of ['price', 'piece', 'roll', 'loc']) DES[t].def++;   // الافتراضي السابق يبقى كما هو
  // حقول إضافية لملصق الصنف (تستخدمها التصاميم الجديدة)
  const extra = [['company', 'اسم الشركة'], ['dept', 'المجموعة'], ['old', 'السعر القديم مشطوب'], ['vat', 'شامل الضريبة'], ['m2', 'سعر المتر المربع'], ['qr', 'رمز QR']];
  for (const e of extra) if (!LBL_FIELDS.item.some(f => f[0] === e[0])) LBL_FIELDS.item.splice(LBL_FIELDS.item.length - 1, 0, e);
})();

/* ---------- 20 تصميم إضافي لملصق الصنف (75×50 وأي مقاس) ---------- */
(() => {
  const D0 = { company: false, dept: false, vat: false, m2: false, qr: false, logo: false };
  const cl = n => `display:-webkit-box;-webkit-line-clamp:${n};-webkit-box-orient:vertical;overflow:hidden`;
  const NM = (it, o, k, f = 2.3, st = '') => G(o, 'name', `<p style="font-size:${k * f}mm;font-weight:700;line-height:1.15;${cl(2)};${st}">${esc(it.name)}</p>`);
  const PR = (it, o, mm, st = '') => G(o, 'price', `<span class="num pr" style="font-size:${mm}mm;font-weight:800;line-height:1;${st}">${fmtP(it.price)}<span class="cur">ر.س</span></span>`);
  const UW = (it, o) => on(o, 'unit') ? unitWord(it) : '';
  const SUBT = (it, o) => [esc(MJ(it, o, ['color', 'width', 'size'])), on(o, 'code') ? LTR('#' + it.code) : ''].filter(Boolean).join(' · ');
  const SUB = (it, o, k, st = '') => SUBT(it, o) ? `<p style="font-size:${k * 1.25}mm;${st}">${SUBT(it, o)}</p>` : '';
  const EXT = (it, o, k, st = '') => { const t = [on(o, 'm2') && num(it.width) && on(o, 'price') ? perM2(it) : '', on(o, 'vat') ? 'شامل الضريبة' : ''].filter(Boolean).join(' · '); return t ? `<p style="font-size:${k * 1.05}mm;${st}">${t}</p>` : ''; };
  const CO = (o, k, st = '') => G(o, 'company', `<span style="font-size:${k * 1.15}mm;font-weight:600;${st}">${esc(S.settings.company)}</span>`);
  const DP = (it, o, k, st = '') => G(o, 'dept', `<span style="font-size:${k * 1.1}mm;${st}">${esc(it.dept || '')}</span>`);
  const BC = (it, o, h) => BCO(o, it.ean, 'EAN13', h);
  const col = (st, inner) => `<div style="height:100%;display:flex;flex-direction:column;${st}">${inner}</div>`;
  const B = '#000';
  const designs = [
    ['إطار كلاسيكي', (it, o, W, H, k) => col(`justify-content:space-between;border:${k * .35}mm solid ${B};border-radius:${k * .9}mm;padding:${k * .9}mm ${k * 1.2}mm;gap:${k * .3}mm`,
      `${NM(it, o, k)}${SUB(it, o, k)}<div style="display:flex;justify-content:space-between;align-items:flex-end;gap:${k}mm"><div style="flex:1.4">${BC(it, o, H * .3)}</div><div style="text-align:left">${OLD(it, o, k * 1.5)}${PR(it, o, k * 4)}<p style="font-size:${k * 1.05}mm">${UW(it, o)}</p></div></div>${TXT(o, k * .8)}`), { ...D0 }],
    ['سعر عملاق', (it, o, W, H, k) => col(`align-items:center;justify-content:center;text-align:center;padding:${k * .8}mm;gap:${k * .3}mm`,
      `${NM(it, o, k, 1.8, 'text-align:center')}<div>${OLD(it, o, k * 1.8)} ${PR(it, o, k * 7.5)}</div><p style="font-size:${k * 1.2}mm">${[UW(it, o), SUBT(it, o)].filter(Boolean).map(esc).join(' · ')}</p>${BC(it, o, H * .2)}${TXT(o, k * .8, 'text-align:center')}`), { ...D0 }],
    ['ترويسة سوداء', (it, o, W, H, k) => col('', `<div style="background:${B};color:#fff;padding:${k * .7}mm ${k * 1.2}mm">${NM(it, o, k, 2.1)}</div><div style="flex:1;display:flex;flex-direction:column;justify-content:space-between;padding:${k * .6}mm ${k * 1.2}mm;gap:${k * .3}mm"><div style="display:flex;justify-content:space-between;align-items:baseline;gap:${k}mm">${SUB(it, o, k)}<span>${OLD(it, o, k * 1.4)} ${PR(it, o, k * 3.6)}</span></div>${BC(it, o, H * .3)}${TXT(o, k * .8)}</div>`), { ...D0 }],
    ['تذييل سعر أسود', (it, o, W, H, k) => col('', `<div style="flex:1;display:flex;flex-direction:column;justify-content:space-between;padding:${k * .8}mm ${k * 1.2}mm;gap:${k * .3}mm">${NM(it, o, k)}${SUB(it, o, k)}${BC(it, o, H * .3)}</div>${on(o, 'price') ? `<div style="background:${B};color:#fff;display:flex;justify-content:space-between;align-items:center;padding:${k * .6}mm ${k * 1.2}mm"><span style="font-size:${k * 1.2}mm">${UW(it, o) || 'السعر'}</span>${PR(it, o, k * 3.6)}</div>` : ''}`), { ...D0 }],
    ['عمود السعر', (it, o, W, H, k) => `<div style="height:100%;display:flex"><div style="flex:1.5;display:flex;flex-direction:column;justify-content:space-between;padding:${k * .8}mm ${k * 1.1}mm;gap:${k * .3}mm">${NM(it, o, k, 2.1)}${SUB(it, o, k)}${BC(it, o, H * .34)}${TXT(o, k * .8)}</div>${on(o, 'price') ? `<div style="flex:1;background:${B};color:#fff;display:flex;flex-direction:column;align-items:center;justify-content:center;text-align:center;padding:${k * .6}mm">${OLD(it, o, k * 1.4, 'color:#ccc')}${PR(it, o, k * 4.4)}<span style="font-size:${k * 1.05}mm">${UW(it, o)}</span></div>` : ''}</div>`, { ...D0 }],
    ['الشعار والشركة', (it, o, W, H, k) => col(`padding:${k * .8}mm ${k * 1.1}mm;gap:${k * .35}mm`, `<div style="display:flex;align-items:center;gap:${k * .8}mm;border-bottom:${k * .25}mm solid ${B};padding-bottom:${k * .4}mm">${G(o, 'logo', LGH(k * 3.6))}${CO(o, k)}</div>${NM(it, o, k, 2.1)}<div style="display:flex;justify-content:space-between;align-items:baseline">${SUB(it, o, k)}${PR(it, o, k * 3.4)}</div><div style="flex:1;display:flex;align-items:flex-end">${BC(it, o, H * .28)}</div>`), { ...D0, logo: true, company: true }],
    ['باركود جانبي', (it, o, W, H, k) => `<div style="height:100%;display:flex;gap:${k}mm;padding:${k * .8}mm ${k * 1.1}mm"><div style="flex:1.2;display:flex;flex-direction:column;justify-content:space-between;gap:${k * .3}mm">${NM(it, o, k, 2.2)}${SUB(it, o, k)}<div>${OLD(it, o, k * 1.4)} ${PR(it, o, k * 3.8)}<p style="font-size:${k * 1.05}mm">${UW(it, o)}</p></div>${TXT(o, k * .8)}</div><div style="flex:1;display:flex;align-items:center">${BC(it, o, H * .62)}</div></div>`, { ...D0 }],
    ['بسيط', (it, o, W, H, k) => col(`justify-content:space-between;padding:${k * .8}mm ${k * 1.1}mm`, `${NM(it, o, k, 2.2)}${PR(it, o, k * 3.6)}${BC(it, o, H * .34)}${TXT(o, k * .8)}`), { ...D0, color: false, width: false, size: false, code: false, unit: false }],
    ['كبسولة السعر', (it, o, W, H, k) => col(`justify-content:space-between;padding:${k * .8}mm ${k * 1.1}mm;gap:${k * .3}mm`, `${NM(it, o, k)}${SUB(it, o, k)}<div style="display:flex;align-items:center;gap:${k}mm">${on(o, 'price') ? `<span style="background:${B};color:#fff;border-radius:${k * 3}mm;padding:${k * .45}mm ${k * 1.6}mm">${PR(it, o, k * 3.2)}</span>` : ''}${OLD(it, o, k * 1.4)}<span style="font-size:${k * 1.1}mm">${UW(it, o)}</span></div>${BC(it, o, H * .26)}${TXT(o, k * .8)}`), { ...D0 }],
    ['رقم الصنف كبير', (it, o, W, H, k) => col(`justify-content:space-between;padding:${k * .8}mm ${k * 1.1}mm;gap:${k * .3}mm`, `<div style="display:flex;justify-content:space-between;align-items:baseline;gap:${k}mm"><span class="num" style="font-size:${k * 3.4}mm;font-weight:800;direction:ltr">${LTR(it.code)}</span>${PR(it, o, k * 2.6)}</div>${NM(it, o, k, 1.7)}<p style="font-size:${k * 1.15}mm">${esc(MJ(it, o, ['color', 'width', 'size']))}</p>${BC(it, o, H * .3)}`), { ...D0, code: false }],
    ['للمتر الطولي', (it, o, W, H, k) => col(`justify-content:space-between;padding:${k * .8}mm ${k * 1.1}mm;gap:${k * .3}mm`, `${NM(it, o, k, 2.1)}<div style="display:flex;align-items:baseline;gap:${k}mm;flex-wrap:wrap">${OLD(it, o, k * 1.4)}${PR(it, o, k * 4.2)}<b style="font-size:${k * 1.8}mm">${UW(it, o)}</b></div><p style="font-size:${k * 1.2}mm">${[num(it.width) && on(o, 'width') ? 'العرض ' + it.width + ' م' : '', on(o, 'm2') && num(it.width) ? perM2(it) : '', on(o, 'color') ? it.color : ''].filter(Boolean).map(esc).join(' · ')}</p>${BC(it, o, H * .26)}`), { ...D0, m2: true }],
    ['إطار مزدوج', (it, o, W, H, k) => `<div style="height:100%;padding:${k * .5}mm"><div style="height:100%;border:${k * .6}mm double ${B};display:flex;flex-direction:column;justify-content:space-between;align-items:center;text-align:center;padding:${k * .6}mm ${k}mm;gap:${k * .3}mm">${NM(it, o, k, 2.1, 'text-align:center')}<div>${OLD(it, o, k * 1.4)} ${PR(it, o, k * 3.8)} <span style="font-size:${k * 1.05}mm">${UW(it, o)}</span></div>${SUB(it, o, k)}${BC(it, o, H * .24)}</div></div>`, { ...D0 }],
    ['خط فاصل منقّط', (it, o, W, H, k) => col(`padding:${k * .8}mm ${k * 1.1}mm;gap:${k * .4}mm`, `${NM(it, o, k)}${SUB(it, o, k)}<div style="border-top:${k * .3}mm dashed ${B}"></div><div style="flex:1;display:flex;align-items:center;gap:${k}mm"><div style="flex:1.3">${BC(it, o, H * .32)}</div><div style="text-align:center">${PR(it, o, k * 3.6)}<p style="font-size:${k * 1.05}mm">${UW(it, o)}</p></div></div>`), { ...D0 }],
    ['زاوية السعر', (it, o, W, H, k) => `<div style="height:100%;position:relative;padding:${k * .8}mm ${k * 1.1}mm;display:flex;flex-direction:column;justify-content:space-between">${on(o, 'price') ? `<div style="position:absolute;top:0;left:0;border-right:${k * .35}mm solid ${B};border-bottom:${k * .35}mm solid ${B};border-bottom-right-radius:${k * 1.2}mm;padding:${k * .5}mm ${k}mm;text-align:center">${PR(it, o, k * 3.2)}<p style="font-size:${k}mm">${UW(it, o)}</p></div>` : ''}<div style="max-width:58%">${NM(it, o, k)}${SUB(it, o, k)}</div>${BC(it, o, H * .32)}${TXT(o, k * .8)}</div>`, { ...D0 }],
    ['QR والباركود', (it, o, W, H, k) => `<div style="height:100%;display:flex;gap:${k}mm;padding:${k * .8}mm ${k * 1.1}mm"><div style="flex:1;display:flex;flex-direction:column;justify-content:space-between;gap:${k * .3}mm">${NM(it, o, k, 2)}${SUB(it, o, k)}${PR(it, o, k * 3.2)}${BC(it, o, H * .26)}</div>${G(o, 'qr', `<div style="display:flex;flex-direction:column;align-items:center;justify-content:center;gap:${k * .3}mm">${QRL(it, o, Math.min(W * .34, H * .62))}<span style="font-size:${k * .9}mm;text-align:center">${qrCap(o)}</span></div>`)}</div>`, { ...D0, qr: true }],
    ['عرض وتخفيض', (it, o, W, H, k) => col(`padding:${k * .7}mm ${k * 1.1}mm;gap:${k * .3}mm`, `<div style="display:flex;justify-content:space-between;align-items:center"><span style="background:${B};color:#fff;font-weight:800;font-size:${k * 1.5}mm;padding:${k * .2}mm ${k}mm;border-radius:${k * .5}mm">${esc(it.promoShort || 'عرض')}</span>${it.old > it.price && on(o, 'old') ? `<span style="font-size:${k * 1.2}mm">وفّر ${fmtP(r2(it.old - it.price))} ر.س</span>` : ''}</div>${NM(it, o, k, 2)}<div style="display:flex;align-items:baseline;gap:${k}mm">${OLD(it, o, k * 2, 'color:#555')}${PR(it, o, k * 4)}</div><div style="flex:1;display:flex;align-items:flex-end">${BC(it, o, H * .24)}</div>`), { ...D0 }],
    ['جدول المواصفات', (it, o, W, H, k) => { const cells = [['color', 'اللون', it.color], ['width', 'العرض', num(it.width) ? it.width + ' م' : ''], ['size', 'المقاس', it.size ? szT(it.size) : ''], ['code', 'الرقم', it.code]].filter(x => on(o, x[0]) && x[2]); return col(`padding:${k * .7}mm ${k}mm;gap:${k * .35}mm`, `<div style="display:flex;justify-content:space-between;align-items:baseline;gap:${k}mm">${NM(it, o, k, 1.9)}${PR(it, o, k * 3)}</div>${cells.length ? `<div style="display:grid;grid-template-columns:repeat(${Math.min(cells.length, 4)},1fr);border:${k * .25}mm solid ${B};font-size:${k * 1.05}mm;text-align:center">${cells.map(([, a, b], i) => `<div style="padding:${k * .25}mm;${i ? `border-right:${k * .25}mm solid ${B}` : ''}"><span>${a}</span><br><b>${esc(b)}</b></div>`).join('')}</div>` : ''}<div style="flex:1;display:flex;align-items:flex-end">${BC(it, o, H * .26)}</div>`); }, { ...D0 }],
    ['دائرة السعر', (it, o, W, H, k) => `<div style="height:100%;display:flex;align-items:center;gap:${k}mm;padding:${k * .8}mm ${k * 1.1}mm"><div style="flex:1;display:flex;flex-direction:column;justify-content:space-between;height:100%;gap:${k * .3}mm">${NM(it, o, k, 2)}${SUB(it, o, k)}${BC(it, o, H * .3)}</div>${on(o, 'price') ? `<div style="width:${H * .62}mm;height:${H * .62}mm;border-radius:50%;border:${k * .45}mm solid ${B};display:flex;flex-direction:column;align-items:center;justify-content:center;text-align:center;flex-shrink:0">${PR(it, o, k * 2.9)}<span style="font-size:${k * .95}mm">${UW(it, o)}</span></div>` : ''}</div>`, { ...D0 }],
    ['باركود كبير للمستودع', (it, o, W, H, k) => col(`justify-content:center;padding:${k * .6}mm ${k}mm;gap:${k * .3}mm`, `<div style="display:flex;justify-content:space-between;font-size:${k * 1.4}mm;font-weight:700;gap:${k}mm"><span style="${cl(1)}">${on(o, 'name') ? esc(it.name) : ''}</span>${G(o, 'price', `<span class="num pr">${fmtP(it.price)}</span>`)}</div>${BC(it, o, H * .62)}${G(o, 'code', `<p class="num" style="font-size:${k * 1.2}mm;text-align:center;direction:ltr;display:block">${LTR(it.code)}</p>`)}`), { ...D0, bcdigits: true }],
    ['شريط المجموعة الجانبي', (it, o, W, H, k) => `<div style="height:100%;display:flex">${on(o, 'dept') || on(o, 'company') ? `<div style="width:${k * 4.2}mm;background:${B};color:#fff;display:flex;align-items:center;justify-content:center"><span style="writing-mode:vertical-rl;font-size:${k * 1.3}mm;font-weight:700;white-space:nowrap;overflow:hidden">${esc(on(o, 'dept') ? it.dept || '' : S.settings.company)}</span></div>` : ''}<div style="flex:1;display:flex;flex-direction:column;justify-content:space-between;padding:${k * .8}mm ${k * 1.1}mm;gap:${k * .3}mm">${NM(it, o, k)}<div style="display:flex;justify-content:space-between;align-items:baseline;gap:${k}mm">${SUB(it, o, k)}<span>${OLD(it, o, k * 1.3)} ${PR(it, o, k * 3.4)}</span></div>${EXT(it, o, k)}${BC(it, o, H * .3)}</div></div>`, { ...D0, dept: true }],
    ['شامل الضريبة', (it, o, W, H, k) => col(`justify-content:space-between;padding:${k * .8}mm ${k * 1.1}mm;gap:${k * .3}mm;border-top:${k * .9}mm solid ${B}`, `<div style="display:flex;justify-content:space-between;align-items:center;gap:${k}mm">${NM(it, o, k, 2)}${DP(it, o, k)}</div>${SUB(it, o, k)}<div style="display:flex;justify-content:space-between;align-items:flex-end;gap:${k}mm"><div style="flex:1.3">${BC(it, o, H * .3)}</div><div style="text-align:left">${PR(it, o, k * 3.6)}${EXT(it, o, k)}</div></div>`), { ...D0, vat: true }]
  ];
  for (const d of designs) if (!DES.item.d.some(x => x[0] === d[0])) DES.item.d.push(d);
})();
