/* =====================================================================
   معرض تصاميم الطباعة — 10 تصاميم بنفس بيان البيع النموذجي، واعتماد واحد منها
   ===================================================================== */
/** بيان بيع نموذجي (بيانات وهمية للعرض فقط) */
function ptSample() {
  const L = [['01-003-01200', 'موكيت سادة بيج غامق', '', 'R01-003-01200-002', 24.5, 'متر', 65, 0],
    ['03-853-GREY', 'سجاد برايت رمادي', '200×300', '', 2, 'قطعة', 780, 5],
    ['05-010-40-GREEN', 'الإنجيلة الصناعية 40 مل', '', 'R05-010-40-GREEN-001', 18, 'متر', 55, 0],
    ['09-002-010', 'لباد اندرلي عرض 4م', '', '', 24.5, 'متر', 9, 0],
    ['993-01-0777', 'خدمة تركيب', '', '', 1, 'خدمة', 350, 0]];
  const rows = L.map((l, i) => ({ i: i + 1, code: l[0], name: l[1], size: l[2], roll: l[3], qty: l[4], unit: l[5], price: l[6], disc: l[7] || '', total: r2(l[4] * l[6] * (1 - l[7] / 100)) }));
  const total = r2(sum(rows, r => r.total)), net = r2(total / (1 + S.settings.vat / 100)), vat = r2(total - net);
  const cols = [{ k: 'i', t: '#' }, { k: 'code', t: 'رقم الصنف' }, { k: 'name', t: 'الصنف' }, { k: 'size', t: 'المقاس' }, { k: 'roll', t: 'الرول' }, { k: 'qty', t: 'الكمية', f: 'num' }, { k: 'unit', t: 'الوحدة' }, { k: 'price', t: 'السعر (شامل)', f: 'money' }, { k: 'disc', t: 'خصم %', f: 'num' }, { k: 'total', t: 'الإجمالي', f: 'money' }];
  const body = metaGrid([['رقم المستند', 'INV-00125'], ['التاريخ', today() + ' 11:20'], ['الفرع', 'فرع الطائف (91)'], ['العميل', 'عميل نموذجي'], ['الجوال', '05xxxxxxxx'], ['طريقة الدفع', 'نقدي + مدى'], ['البائع', 'اسم البائع']])
    + table(cols, rows)
    + `<div class="totals"><div><span>الإجمالي قبل الضريبة</span><b>${money(net)}</b></div><div><span>ضريبة القيمة المضافة ${S.settings.vat}%</span><b>${money(vat)}</b></div>
      <div class="grand"><span>الإجمالي شامل الضريبة</span><b>${money(total)}</b></div><div class="words">${esc(tafqeet(total))}</div></div>
      <p class="notes"><b>ملاحظات:</b> التركيب خلال 3 أيام عمل.</p>`;
  return paper('بيان البيع / فاتورة ضريبية مبسطة', body, { kind: 'مبيعات', sigs: [{ role: 'البائع' }, { role: 'المستلم / العميل' }, { role: 'المدير', stamp: true }] });
}
const ptPaper = n => { const h = ptSample(); return h.replace(/\bpt\d+\b/, 'pt' + n); };

route('print-themes', () => {
  setTitle('تصاميم الطباعة');
  const cur = ptOk(+S.settings.printTheme) ? +S.settings.printTheme : 1, boss = ['owner', 'gm'].includes((me() || {}).role);
  view().innerHTML = `<div class="card"><h3>تصاميم الطباعة — ${PRINT_THEMES.length} تصميم كلها معتمدة</h3>
    <p class="muted">عند طباعة أي بيان بيع أو سند أو تقرير تختار التصميم من قائمة <b>🎨 التصميم</b> أعلى المعاينة، والبرنامج يتذكر آخر اختيار لك على نفس الجهاز. التصميم الافتراضي يُستخدم أول مرة أو على جهاز جديد. الاتجاه <b>عمودي</b>، والأعمدة الفارغة تُخفى تلقائياً. اضغط على أي تصميم لمعاينته بالحجم الكامل.</p>
    <p>الافتراضي حالياً: <b>${cur} — ${esc(PRINT_THEMES[cur - 1].n)}</b></p></div>
    <div class="pt-gal">${PRINT_THEMES.map((t, i) => `<div class="pt-card${cur === i + 1 ? ' on' : ''}" data-n="${i + 1}">
      <header><div><b><span class="pt-no">${i + 1}</span>${esc(t.n)}</b><small>${esc(t.d)}</small></div>
      ${cur === i + 1 ? '<span class="badge ok">✓ الافتراضي</span>' : boss ? `<button class="btn primary sm pt-ok" data-n="${i + 1}">اجعله الافتراضي</button>` : ''}</header>
      <div class="pt-thumb" data-n="${i + 1}">${ptPaper(i + 1)}</div></div>`).join('')}</div>`;
  $$('.pt-thumb').forEach(el => el.onclick = () => { const n = +el.dataset.n; showOutput('تصميم ' + n + ' — ' + PRINT_THEMES[n - 1].n, ptPaper(n), { fileName: 'تصميم-' + n }); });
  $$('.pt-ok').forEach(b => b.onclick = () => {
    const n = +b.dataset.n; S.settings.printTheme = n; ptRemember(n); logAct('تصميم الطباعة', 'التصميم الافتراضي ' + n + ' — ' + PRINT_THEMES[n - 1].n); commit();
    toast('أصبح الافتراضي: التصميم ' + n + ' — ' + PRINT_THEMES[n - 1].n, 'ok'); go('#/print-themes');
  });
});
