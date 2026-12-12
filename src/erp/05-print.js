/* =====================================================================
   المخرجات: الترويسة الموحدة، الطباعة، PDF A4 متعدد الصفحات، Excel RTL، المشاركة
   ===================================================================== */
const QUOTE_TERMS = [
  'الأسعار لا تشمل التركيب والتوصيل ما لم يُذكر.',
  'الموكيت لا يُرجع ولا يُستبدل بعد القص.',
  'الزل يُستبدل أو يُسترجع خلال 24 ساعة إذا لم يُستخدم.',
  'العرض صالح 7 أيام.'
];
/** تصاميم الطباعة العشرة — تطبَّق كصنف pt1..pt10 على الورقة (الطباعة وPDF) */
const PRINT_THEMES = [
  { n: 'كلاسيكي أخضر', d: 'الترويسة الحالية بخط أخضر وذهبي، جدول برأس أخضر' },
  { n: 'تنفيذي — شريط علوي', d: 'ترويسة بشريط أخضر كامل ونص أبيض، بيانات في صناديق، إجمالي بارز' },
  { n: 'ذهبي فاخر', d: 'إطار مزدوج ذهبي، عنوان في المنتصف، خطوط ذهبية رفيعة' },
  { n: 'حديث بسيط', d: 'بدون تعبئة، خطوط أفقية رفيعة، عنوان كبير — أنيق وواضح' },
  { n: 'شريط جانبي', d: 'عمود أخضر على يمين الصفحة، رأس جدول فاتح، إجمالي بإطار' },
  { n: 'بطاقات', d: 'البيانات والإجماليات في بطاقات مستديرة، جدول بحواف ناعمة' },
  { n: 'محاسبي شبكي', d: 'جدول بشبكة كاملة ورأس رمادي، مضغوط — الأنسب للتقارير الطويلة' },
  { n: 'كحلي متباين', d: 'ألوان كحلي وفيروزي، رأس جدول داكن، تباين عالٍ' },
  { n: 'اقتصادي للحبر', d: 'أبيض وأسود بدون خلفيات — يوفر الحبر ويطبع واضح على أي طابعة' },
  { n: 'رسمي متوسط', d: 'الشعار والاسم في المنتصف، عنوان داخل إطار، بيانات بجدول رسمي' },
  { n: 'عمود جانبي', d: 'الترويسة والعنوان في عمود أخضر يمين الصفحة، والجدول يسارها' },
  { n: 'خطاب رسمي', d: 'العنوان ضخم أول الصفحة، وبيانات الشركة والشعار في الأسفل' },
  { n: 'شريط داكن عريض', d: 'ترويسة فحمية، والعنوان في بطاقة بيضاء طافية فوقها، والبيانات بشريط داكن' },
  { n: 'تذكرة', d: 'محتوى ضيق في المنتصف، كل شيء موسّط، فواصل متقطعة كالإيصال' },
  { n: 'مجلة', d: 'ترويسة نصفها أخضر، وعنوان ضخم باهت، وبيانات بأربعة أعمدة' },
  { n: 'أقسام بعناوين', d: 'كل جزء في صندوق عليه لسان: بيانات المستند، الأصناف، الإجماليات' },
  { n: 'شهادة مزخرفة', d: 'إطار مزدوج بزوايا مزخرفة، كل شيء موسّط، العنوان في شريط' },
  { n: 'صفوف بطاقات', d: 'كل صنف في بطاقة مستقلة بحافة خضراء — سهل القراءة للعميل' },
  { n: 'الملخص أولاً', d: 'الإجمالي الكبير في أعلى الصفحة قبل الجدول — العميل يشوف المبلغ مباشرة' },
  { n: 'مضغوط للتقارير', d: 'ترويسة بسطر واحد صغير وخط أصغر — أكبر مساحة للجداول الطويلة' },
  { n: 'شعار طافٍ', d: 'شريط أخضر عريض والشعار في دائرة كبيرة تتوسّطه وتنزل على حافته' },
  { n: 'بيانات جانبية', d: 'بيانات المستند في عمود ضيق يسار الجدول بدل أعلاه' },
  { n: 'شريط مائل', d: 'شريط مائل في زاوية الصفحة يحمل نوع المستند' },
  { n: 'غلاف ملوّن', d: 'ثلث الصفحة الأعلى أخضر كامل: الشركة والعنوان والبيانات بالأبيض' },
  { n: 'مخطط هندسي', d: 'خلفية شبكية زرقاء كورق المهندسين، خطوط تقنية، أرقام بعرض ثابت' },
  { n: 'سويسري جريء', d: 'بدون أي خطوط أو خلفيات، رقم المستند ضخم، مسافات واسعة' },
  { n: 'ملف بلسان', d: 'الصفحة كملف بإطار، والعنوان على لسان بارز في أعلاه' },
  { n: 'تذييل داكن', d: 'الإجماليات والتوقيعات في كتلة داكنة أسفل الصفحة' },
  { n: 'خشبي دافئ', d: 'ألوان بنّية وبيج تناسب الأثاث، فواصل أعمدة رأسية' },
  { n: 'موجة', d: 'ترويسة خضراء تنتهي بحافة موجية، وتذييل بموجة مقابلة' },
  { n: 'قسيمة مثقّبة', d: 'حواف مثقّبة أعلى وأسفل الصفحة كالقسيمة، وخط قطع متقطع' },
  { n: 'أرقام دائرية', d: 'رقم كل سطر في دائرة ملوّنة، وصفوف بخط سفلي رفيع، وإجمالي في دائرة' }
];
/** التصميم الحالي: آخر تصميم اختاره المستخدم على هذا الجهاز، وإلا الافتراضي من الإعدادات */
const ptOk = v => v >= 1 && v <= PRINT_THEMES.length;
const ptheme = () => { let v = 0; try { v = +localStorage.getItem('t-pth') || 0; } catch (e) { } if (ptOk(v)) return v; v = +((S.settings || {}).printTheme || 1); return ptOk(v) ? v : 1; };
const ptRemember = n => { try { localStorage.setItem('t-pth', String(n)); } catch (e) { } };
const setPaperTheme = (p, n) => { p.className = p.className.replace(/\bpt\d+\b/g, '').trim() + ' pt' + n; };
/** الترويسة الموحدة: الاسم الرسمي ← الفرع ← الجوالات، والشعار بالجهة الثانية، ثم اسم المستند بالأخضر وخط أخضر */
/** أسطر الترويسة: [عربي…] و[إنجليزي…] — الاسم، النشاط، قسم المشاريع، الرقم الضريبي */
function headLines() {
  const s = S.settings;
  const ar = [s.company, s.tagline, s.tagline2, s.vatNo ? 'الرقم الضريبي: ' + s.vatNo : '', s.crNo ? 'السجل التجاري: ' + s.crNo : ''].filter(Boolean);
  const en = [s.companyEn, s.taglineEn, s.tagline2En, s.vatNo ? 'VAT NO: ' + s.vatNo : '', s.crNo ? 'C.R. NO: ' + s.crNo : ''].filter(Boolean).map(x => String(x).toUpperCase());
  return { ar, en };
}
function paperHeader(title, sub, kind) {
  const s = S.settings, h = headLines();
  return `<header class="ph">
    <div class="ph-co"><h1>${esc(h.ar[0] || '')}</h1>${h.ar.slice(1).map((x, i) => `<p class="${/^(الرقم|السجل)/.test(x) ? 'ph-id' : i === 0 ? 'ph-tag' : 'ph-tag2'}">${esc(x)}</p>`).join('')}</div>
    <div class="ph-lw"><img class="ph-logo" src="${LOGO}" alt="شعار ${esc(s.company)}"></div>
    <div class="ph-en" dir="ltr">${h.en.length ? `<h1>${esc(h.en[0])}</h1>${h.en.slice(1).map((x, i) => `<p class="${/^(VAT|C\.R\.)/.test(x) ? 'ph-id' : i === 0 ? 'ph-tag' : 'ph-tag2'}">${esc(x)}</p>`).join('')}` : ''}</div>
  </header><div class="ph-rule"><i></i><b></b></div>
  <div class="ph-title"><div>${kind ? `<small>${esc(kind)}</small>` : ''}<h3>${esc(title)}</h3></div>${sub ? `<span>${esc(sub)}</span>` : ''}</div>`;
}
function paperFooter(sigs = [], opts = {}) {
  const u = me();
  const sigHtml = sigs.length ? `<div class="sigs">${sigs.map(sg => `<div class="sig">${sg.img ? `<img src="${esc(sg.img)}" alt="">` : '<div class="sig-blank"></div>'}<b>${esc(sg.role)}</b><span>${esc(sg.name || '')}</span>${sg.at ? `<small>${esc(sg.at)}</small>` : ''}${sg.note ? `<small>${esc(sg.note)}</small>` : ''}</div>`).join('')}</div>` : '';
  return `${sigHtml}<footer class="pf"><span>أُعد بواسطة: <b>${esc(opts.by || (u ? u.name : ''))}</b> — ${esc(today())} ${esc(nowTime())}</span><span>${esc(S.settings.company)} · ${esc(S.settings.branchLine)}</span></footer>`;
}
const metaGrid = pairs => `<div class="meta">${pairs.filter(p => p && p[1] !== undefined && p[1] !== '').map(([k, v]) => `<div><span>${esc(k)}</span><b>${esc(v)}</b></div>`).join('')}</div>`;
function paper(title, body, { sub, sigs, by, kind, psigs } = {}) {
  const ps = (psigs || []).length ? `<div class="sigs psig-src">${psigs.map(r => `<div class="sig"><div class="sig-blank"></div><b>${esc(r)}</b><span></span></div>`).join('')}</div><div class="psig-print">${psigs.map(r => `<div><i></i><b>${esc(r)}</b></div>`).join('')}</div>` : '';
  return `<div class="paper rep pt${ptheme()}${/^تقرير/.test(kind || '') ? ' rpt' : ' docp'}" data-title="${esc(title)}"${ps ? ` data-psigs="${esc(JSON.stringify(psigs))}"` : ''}>${paperHeader(title, sub, kind)}<div class="pb">${body}</div>${paperFooter(sigs || [], { by })}${ps}</div>`;
}
const paperPsigs = p => { try { return JSON.parse(p.dataset.psigs || '[]'); } catch (e) { return []; } };

/* ---------- عارض المخرجات ---------- */
function showOutput(title, paperHtml, { fileName, phone, waText, beforeOut, receipt } = {}) {
  const ov = document.createElement('div'); ov.className = 'viewer';
  ov.innerHTML = `<div class="viewer-bar"><b>${esc(title)}</b><div class="out-btns">
      <button class="btn sm" data-a="print">🖨 طباعة</button><button class="btn sm" data-a="vpdf" title="نص قابل للنسخ والبحث، حجم صغير، أعلى دقة">PDF عالي الدقة</button><button class="btn sm" data-a="pdf" title="ملف جاهز للتنزيل والمشاركة">PDF سريع</button>
      <button class="btn sm" data-a="doc">Word</button><button class="btn sm" data-a="xls">Excel</button><select class="pth" title="تصميم الطباعة">${PRINT_THEMES.map((t, i) => `<option value="${i + 1}">🎨 ${i + 1} — ${esc(t.n)}</option>`).join('')}</select><select class="ori" data-a="ori" title="اتجاه الصفحة"><option value="p">عمودي</option><option value="l">أفقي</option></select><button class="btn sm wa" data-a="share">مشاركة واتساب</button>${receipt ? '<button class="btn sm" data-a="rcpt" title="طابعة حرارية 80 مم">🧾 إيصال 80مم</button>' : ''}
      <button class="btn sm" data-a="close">إغلاق</button></div></div><div class="viewer-body">${paperHtml}</div>`;
  document.body.appendChild(ov); document.body.classList.add('has-viewer');
  const p = $('.paper', ov), name = (fileName || title).replace(/[\\/:*?"<>|]/g, '-');
  const ori = $('.ori', ov); ori.onchange = () => { p.classList.toggle('landscape', ori.value === 'l'); fitPaper(p, false); };
  const pth = $('.pth', ov); pth.value = String(ptheme()); pth.onchange = () => { setPaperTheme(p, +pth.value); ptRemember(+pth.value); fitPaper(p, false); };
  // الافتراضي عمودي دائماً؛ الأفقي تلقائياً فقط للجداول العريضة جداً (13 عمود فأكثر) أو باختيار المستخدم
  try { if (fitPaper(p, paperCols(p) >= LAND_COLS).land) ori.value = 'l'; } catch (e) { console.warn(e); }
  $$('button[data-a]', ov).forEach(b => b.onclick = async () => {
    const a = b.dataset.a;
    try {
      if (beforeOut && !ov._issued && ['print', 'vpdf', 'pdf', 'doc', 'xls', 'share'].includes(a)) { ov._issued = true; beforeOut(p); }
      if (a === 'close') { ov.remove(); document.body.classList.remove('has-viewer'); }
      if (a === 'rcpt' && receipt) return showReceipt(receipt);
      if (a === 'print') printPaper(p);
      if (a === 'vpdf') { toast('في نافذة الطباعة اختر «حفظ بتنسيق PDF» كوجهة الطباعة', 'warn'); setTimeout(() => printPaper(p), 400); }
      if (['pdf', 'xls', 'doc', 'share', 'vpdf'].includes(a) && !canX('export')) return toast('ما عندك صلاحية التصدير — اطلبها من المالك', 'err');
      if (a === 'pdf') { b.disabled = true; const blob = await toPdf(p); downloadFile(name + '.pdf', blob); b.disabled = false; }
      if (a === 'doc') { b.disabled = true; await toWord(p, name, title); b.disabled = false; }
      if (a === 'xls') { b.disabled = true; await toExcelPro(p, name, title).catch(e => { console.warn(e); toExcel(p, name, title); }); b.disabled = false; }
      if (a === 'share') { b.disabled = true; await sharePdf(p, name, phone, waText || title); b.disabled = false; }
    } catch (e) { b.disabled = false; toast(e.message || String(e), 'err'); }
  });
  return ov;
}
/** أقصى عدد أعمدة في جداول الورقة */
const paperCols = p => Math.max(0, ...$$('table', p).map(t => (t.rows[0] || { cells: [] }).cells.length));
const LAND_COLS = 13;
/** قاعدة @page للطباعة: الاتجاه، والتوقيعات أسفل كل صفحة (psigs) في هامش الصفحة */
function printPageCss(p) { const psg = paperPsigs(p); return `@page{size:A4 ${p.classList.contains('landscape') ? 'landscape' : 'portrait'};margin:10mm${psg.length ? ` 10mm 24mm;@bottom-center{content:${JSON.stringify(psg.map(r => r + ': ......................').join('          '))};font:bold 11px 'IBM Plex Sans Arabic',Tahoma,sans-serif;color:#333;direction:rtl;vertical-align:middle}` : ''}}`; }
/** يقيس الجداول على ورقة A4 خارج الشاشة: يصغّر خط الجدول حتى يدخل بالعرض، وإن ما دخل بالعمودي يحوّلها أفقي */
function fitPaper(p, allowLand = true) {
  if (!p || !p.querySelector('.tbl')) return {};
  const box = document.createElement('div'); box.className = 'pdf-box'; document.body.appendChild(box);
  try {
    const tryW = land => {
      const c = p.cloneNode(true); c.classList.remove('fit', 'wrapall'); c.style.removeProperty('--tfs'); c.classList.toggle('landscape', land); c.classList.add('pdf-render');
      box.innerHTML = ''; box.style.width = (land ? 1123 : 794) + 'px'; box.appendChild(c);
      for (const fs of [12, 11, 10, 9, 8]) {
        if (fs < 12) { c.classList.add('fit'); c.style.setProperty('--tfs', fs + 'px'); }
        if ($$('.tbl', c).every(t => t.scrollWidth <= t.parentElement.clientWidth + 1)) return fs;
      }
      return 0;
    };
    let land = p.classList.contains('landscape'), fs = tryW(land);
    if (!fs && !land && allowLand) { land = true; fs = tryW(true); }
    p.classList.toggle('wrapall', !fs); fs = fs || 8;
    p.classList.toggle('landscape', land); p.classList.toggle('fit', fs < 12);
    if (fs < 12) p.style.setProperty('--tfs', fs + 'px'); else p.style.removeProperty('--tfs');
    return { land, fs };
  } finally { box.remove(); }
}
function printPaper(p) {
  const holder = document.createElement('div'); holder.id = 'print-root'; holder.appendChild(p.cloneNode(true));
  const st = document.createElement('style'); st.textContent = printPageCss(p); holder.appendChild(st);
  document.body.appendChild(holder); document.body.classList.add('printing');
  setTimeout(() => { window.print(); setTimeout(() => { holder.remove(); document.body.classList.remove('printing'); }, 300); }, 50);
}
/** PDF بمقاس A4: ترويسة مختصرة بالشعار تتكرر في كل صفحة، وتكرار رأس الجدول، وترقيم "صفحة س من ص" */
async function toPdf(p) {
  if (!window.html2canvas || !window.jspdf) throw new Error('مكتبات PDF غير محمّلة (مجلد vendor)');
  await document.fonts.ready;
  if (!p.classList.contains('fit')) try { fitPaper(p); } catch (e) { console.warn(e); }
  const land = p.classList.contains('landscape'), SC = 3, W = land ? 1123 : 794;
  const box = document.createElement('div'); box.className = 'pdf-box'; document.body.appendChild(box);
  const clone = p.cloneNode(true); clone.classList.add('pdf-render'); box.appendChild(clone);
  const run = document.createElement('div'); run.className = 'pdf-run';
  run.innerHTML = `<img src="${LOGO}" alt=""><div><b>${esc(S.settings.company)}</b><span>${esc(S.settings.branchLine)}</span></div><em>${esc(p.dataset.title || '')} — تابع</em>`;
  box.appendChild(run);
  try {
    if (land) { box.style.width = W + 'px'; clone.style.width = W + 'px'; run.style.width = W + 'px'; }
    const canvas = await html2canvas(clone, { scale: SC, backgroundColor: '#ffffff', logging: false, windowWidth: W });
    const runCv = await html2canvas(run, { scale: SC, backgroundColor: '#ffffff', logging: false, windowWidth: W });
    const pdf = new jspdf.jsPDF({ unit: 'mm', format: 'a4', orientation: land ? 'landscape' : 'portrait', compress: true });
    const pw = land ? 297 : 210, ph = land ? 210 : 297, k = canvas.width / pw;
    const psg = paperPsigs(p), sigPx = psg.length ? Math.round(18 * k) : 0;
    const footPx = Math.round(12 * k) + sigPx, runPx = runCv.height, botPad = Math.round(6 * k);
    const top0 = clone.getBoundingClientRect().top;
    const pos = el => { const r = el.getBoundingClientRect(); return { t: (r.top - top0) * SC, b: (r.bottom - top0) * SC }; };
    const cuts = $$('tr, .sigs, .meta, .terms, .kpis, .totals, .field-row, .rnote, h4, p', clone).map(el => pos(el).b);
    const tables = $$('table', clone).map(t => { const th = t.tHead; return { ...pos(t), head: th ? pos(th) : null }; });
    const pages = []; let y = 0;
    while (y < canvas.height - 4) {
      const first = !pages.length;
      const tb = first ? null : tables.find(t => t.head && y > t.head.b + 1 && y < t.b - 2);
      const headH = tb ? Math.round(tb.head.b - tb.head.t) : 0;
      const avail = Math.round(ph * k) - footPx - botPad - (first ? 0 : runPx + headH);
      let end = Math.min(canvas.height, y + avail);
      if (end < canvas.height) { const c = cuts.filter(b => b > y + avail * 0.55 && b <= end).pop(); if (c) end = Math.floor(c); }
      pages.push({ y, end, tb, headH }); y = end;
    }
    const n = pages.length;
    pages.forEach((pg, i) => {
      const cv = document.createElement('canvas'); cv.width = canvas.width; cv.height = Math.round(ph * k);
      const x = cv.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, cv.width, cv.height);
      let dy = 0;
      if (i) { x.drawImage(runCv, 0, 0); dy = runPx; if (pg.tb) { x.drawImage(canvas, 0, pg.tb.head.t, canvas.width, pg.headH, 0, dy, canvas.width, pg.headH); dy += pg.headH; } }
      x.drawImage(canvas, 0, pg.y, canvas.width, pg.end - pg.y, 0, dy, canvas.width, pg.end - pg.y);
      if (sigPx) {
        const sy = cv.height - footPx, w = (canvas.width - 76 * SC) / psg.length;
        x.font = `bold ${11 * SC}px 'IBM Plex Sans Arabic', Tahoma, sans-serif`; x.textAlign = 'center'; x.textBaseline = 'middle'; x.direction = 'rtl';
        psg.forEach((r, j) => { const cx = canvas.width - 38 * SC - w * j - w / 2; x.fillStyle = '#777'; x.fillRect(cx - w * 0.32, sy + 10 * SC, w * 0.64, 1 * SC); x.fillStyle = '#333'; x.fillText(r + ': ...............', cx, sy + 22 * SC); });
      }
      const fy = cv.height - Math.round(12 * k); x.fillStyle = '#07740b'; x.fillRect(38 * SC, fy, canvas.width - 76 * SC, 2 * SC);
      x.fillStyle = '#b8963e'; x.fillRect(38 * SC, fy + 3 * SC, canvas.width - 76 * SC, 1 * SC);
      x.font = `${11 * SC}px 'IBM Plex Sans Arabic', Tahoma, sans-serif`; x.fillStyle = '#555'; x.textBaseline = 'middle'; x.direction = 'rtl';
      x.textAlign = 'right'; x.fillText(S.settings.company + ' · ' + S.settings.branchLine + ' · ' + S.settings.phones[0], canvas.width - 38 * SC, fy + 14 * SC);
      x.textAlign = 'left'; x.fillText('صفحة ' + (i + 1) + ' من ' + n, 38 * SC, fy + 14 * SC);
      if (i) pdf.addPage();
      pdf.addImage(cv.toDataURL('image/jpeg', 0.94), 'JPEG', 0, 0, pw, ph, undefined, 'FAST');
    });
    return pdf.output('blob');
  } finally { box.remove(); }
}
function tableToAoa(t) {
  const aoa = [];
  $$('tr', t).forEach(tr => {
    const row = [];
    $$('th,td', tr).forEach(td => {
      const txt = td.innerText.trim();
      const n = txt.replace(/,/g, '').replace(/ ر\.س$/, '').replace(/%$/, '');
      row.push(/^-?\d+(\.\d+)?$/.test(n) && txt.length < 20 && !/^0\d/.test(n) ? Number(n) : txt);
      const span = +td.getAttribute('colspan') || 1; for (let i = 1; i < span; i++) row.push('');
    });
    aoa.push(row);
  });
  return aoa;
}
/** قراءة Excel في عامل منفصل: ثغرات المكتبة (تلويث النماذج/التعليق) تبقى معزولة عن التطبيق، مع مهلة 30 ث */
function xlsxRead(buf, opts = {}) {
  if (!window.XLSX) return Promise.reject(new Error('مكتبة Excel غير محمّلة (مجلد vendor)'));
  return new Promise((res, rej) => {
    let w; try { w = new Worker('vendor/xlsx-worker.js'); } catch (e) { try { return res(XLSX.read(buf, opts)); } catch (er) { return rej(er); } }
    const end = () => { clearTimeout(t); w.terminate(); };
    const t = setTimeout(() => { end(); rej(new Error('الملف كبير أو تالف — تعذرت قراءته')); }, 30000);
    w.onmessage = e => { end(); e.data.err ? rej(new Error('تعذرت قراءة الملف: ' + e.data.err)) : res(e.data.wb); };
    w.onerror = ev => { ev.preventDefault(); end(); try { res(XLSX.read(buf, opts)); } catch (er) { rej(er); } };
    w.postMessage({ buf: buf.slice(0), opts });
  });
}
function toExcel(p, name, title) {
  if (!window.XLSX) throw new Error('مكتبة Excel غير محمّلة (مجلد vendor)');
  const tables = $$('table', p).filter(t => !t.closest('.ph'));
  const aoa = [...headLines().ar.map(x => [x]), ...(headLines().en[0] ? [[headLines().en[0]]] : []), [title], ['أُعد بواسطة: ' + ((me() || {}).name || '') + ' — ' + today() + ' ' + nowTime()], []];
  $$('.meta > div', p).forEach(d => aoa.push([d.children[0].innerText, d.children[1].innerText]));
  if ($$('.meta > div', p).length) aoa.push([]);
  $$('.kpi', p).forEach(k => aoa.push([k.children[0].innerText, k.children[1].innerText]));
  tables.forEach((t, i) => { if (i || $$('.kpi', p).length) aoa.push([]); aoa.push(...tableToAoa(t)); });
  if (!tables.length) $$('.pb p, .pb .field-row', p).forEach(x => aoa.push([x.innerText]));
  const ws = XLSX.utils.aoa_to_sheet(aoa);
  const nc = Math.max(2, ...aoa.map(r => r.length));
  ws['!cols'] = Array.from({ length: nc }, () => ({ wch: 18 }));
  ws['!merges'] = [0, 1, 2, 3, 4].map(r => ({ s: { r, c: 0 }, e: { r, c: nc - 1 } }));
  const wb = XLSX.utils.book_new(); wb.Workbook = { Views: [{ RTL: true }] };
  XLSX.utils.book_append_sheet(wb, ws, 'تقرير');
  XLSX.writeFile(wb, name + '.xlsx');
}
/* ---------- استخراج محتوى الورقة كهيكل (للـWord والـExcel) ---------- */
function paperModel(p) {
  const cellVal = td => { const t = td.innerText.trim(); const n = t.replace(/,/g, '').replace(/ ر\.س$/, '').replace(/%$/, ''); const code = /^\d{4,}$/.test(t); return !code && /^-?\d+(\.\d+)?$/.test(n) && t.length < 20 && !/^0\d/.test(n) ? { v: Number(n), num: true, pct: /%$/.test(t), dec: /\.\d/.test(t) } : { v: t }; };
  const blocks = [];
  for (const el of $$('.pb > *', p)) {
    if (el.classList.contains('meta')) blocks.push({ t: 'meta', rows: $$(':scope > div', el).map(d => [d.children[0].innerText, d.children[1].innerText]) });
    else if (el.classList.contains('kpis')) blocks.push({ t: 'meta', rows: $$('.kpi', el).map(k => [k.children[0].innerText, k.children[1].innerText]) });
    else if (el.querySelector('table') || el.tagName === 'TABLE') { const tb = el.tagName === 'TABLE' ? el : el.querySelector('table'); blocks.push({ t: 'table', head: $$('thead th', tb).map(th => th.innerText.trim()), rows: $$('tbody tr', tb).filter(tr => !tr.hidden).map(tr => $$('td', tr).map(cellVal)), foot: tb.tFoot ? $$('td', tb.tFoot).map(cellVal) : null }); }
    else if (el.innerText && el.innerText.trim()) blocks.push({ t: 'text', v: el.innerText.trim(), h: /^H\d$/.test(el.tagName) });
  }
  const sig = $$('.sigs .sig b', p).map(b => b.innerText);
  return { title: p.dataset.title || '', kind: ($('.ph-title small', p) || {}).innerText || '', sub: ($('.ph-title span', p) || {}).innerText || '', blocks, sig, land: p.classList.contains('landscape') };
}
const logoBytes = () => Uint8Array.from(atob(LOGO.split(',')[1]), c => c.charCodeAt(0));
/** Word (.docx) حقيقي من اليمين لليسار بالترويسة والشعار والجداول */
async function toWord(p, name, title) {
  await loadLib('docx');
  const D = window.docx, m = paperModel(p), s = S.settings, G = '07740B', F = 'IBM Plex Sans Arabic';
  const R = (text, o = {}) => new D.TextRun({ text: String(text ?? ''), rightToLeft: true, font: F, size: o.size || 20, bold: o.bold, color: o.color });
  const P = (runs, o = {}) => new D.Paragraph({ children: Array.isArray(runs) ? runs : [runs], bidirectional: true, alignment: o.align || D.AlignmentType.RIGHT, spacing: { after: o.after ?? 60 }, ...(o.border ? { border: o.border } : {}) });
  const none = { style: D.BorderStyle.NONE, size: 0, color: 'FFFFFF' }, noB = { top: none, bottom: none, left: none, right: none, insideHorizontal: none, insideVertical: none };
  const thin = { style: D.BorderStyle.SINGLE, size: 4, color: 'D6DFD8' };
  const head = new D.Table({ width: { size: 100, type: D.WidthType.PERCENTAGE }, visuallyRightToLeft: true, borders: noB, rows: [new D.TableRow({ children: [
    new D.TableCell({ width: { size: 40, type: D.WidthType.PERCENTAGE }, borders: noB, children: headLines().ar.map((x, i) => P(R(x, i ? { size: i === 1 ? 17 : 15, bold: i === 1, color: i > 2 ? '555555' : undefined } : { size: 26, bold: true, color: G }), { after: 20 })) }),
    new D.TableCell({ width: { size: 20, type: D.WidthType.PERCENTAGE }, borders: noB, children: [new D.Paragraph({ alignment: D.AlignmentType.CENTER, children: [new D.ImageRun({ data: logoBytes(), transformation: { width: 82, height: 82 } })] })] }),
    new D.TableCell({ width: { size: 40, type: D.WidthType.PERCENTAGE }, borders: noB, children: headLines().en.map((x, i) => new D.Paragraph({ alignment: D.AlignmentType.LEFT, spacing: { after: 20 }, children: [R(x, i ? { size: i === 1 ? 14 : 13, bold: i === 1, color: i > 2 ? '555555' : undefined } : { size: 22, bold: true, color: G })] })) })] })] });
  const kids = [head, P(R(''), { border: { bottom: { style: D.BorderStyle.SINGLE, size: 18, color: G, space: 1 } }, after: 160 })];
  if (m.kind) kids.push(P(R(m.kind, { size: 16, color: '9A7A2C' }), { after: 0 }));
  kids.push(P([R(m.title || title, { size: 34, bold: true, color: G }), ...(m.sub ? [R('    ' + m.sub, { size: 18, color: '555555' })] : [])], { after: 160 }));
  const cellP = (c, o = {}) => new D.TableCell({ shading: o.fill ? { type: D.ShadingType.CLEAR, color: 'auto', fill: o.fill } : undefined, margins: { top: 50, bottom: 50, left: 80, right: 80 }, borders: { top: thin, bottom: thin, left: thin, right: thin }, children: [P(R(c && c.num ? (c.pct ? fmt(c.v, 1) + '%' : c.dec ? fmt(c.v) : fmt(c.v, 0)) : (c ? c.v : ''), { size: o.size || 17, bold: o.bold, color: o.color }), { after: 0, align: c && c.num ? D.AlignmentType.LEFT : D.AlignmentType.RIGHT })] });
  for (const b of m.blocks) {
    if (b.t === 'meta') kids.push(new D.Table({ width: { size: 100, type: D.WidthType.PERCENTAGE }, visuallyRightToLeft: true, rows: Array.from({ length: Math.ceil(b.rows.length / 2) }, (_, i) => new D.TableRow({ children: [0, 1].flatMap(j => { const r = b.rows[i * 2 + j] || ['', '']; return [cellP({ v: r[0] }, { fill: 'F3F8F3', color: '555555' }), cellP({ v: r[1] }, { bold: true })]; }) })) }), P(R(''), { after: 120 }));
    else if (b.t === 'table') {
      const rows = [new D.TableRow({ tableHeader: true, children: b.head.map(h => cellP({ v: h }, { fill: G, color: 'FFFFFF', bold: true })) })];
      b.rows.forEach((r, i) => rows.push(new D.TableRow({ cantSplit: true, children: b.head.map((_, j) => cellP(r[j], { fill: i % 2 ? 'F7FAF7' : undefined, money: true })) })));
      if (b.foot) rows.push(new D.TableRow({ children: b.head.map((_, j) => cellP(b.foot[j], { fill: 'EAF3EA', bold: true, money: true })) }));
      kids.push(new D.Table({ width: { size: 100, type: D.WidthType.PERCENTAGE }, visuallyRightToLeft: true, rows }), P(R(''), { after: 120 }));
    } else kids.push(P(R(b.v, { size: b.h ? 24 : 18, bold: b.h, color: b.h ? G : undefined })));
  }
  if (m.sig.length) kids.push(P(R(''), { after: 400 }), new D.Table({ width: { size: 100, type: D.WidthType.PERCENTAGE }, visuallyRightToLeft: true, borders: noB, rows: [new D.TableRow({ children: m.sig.map(t => new D.TableCell({ borders: { top: { style: D.BorderStyle.SINGLE, size: 6, color: '999999' }, bottom: none, left: none, right: none }, children: [P(R(t, { bold: true, size: 18 }), { align: D.AlignmentType.CENTER })] })) })] }));
  const footer = new D.Footer({ children: [new D.Paragraph({ bidirectional: true, alignment: D.AlignmentType.CENTER, border: { top: { style: D.BorderStyle.SINGLE, size: 8, color: G, space: 4 } }, children: [R(s.company + ' · ' + s.branchLine + ' · أُعد بواسطة ' + ((me() || {}).name || '') + ' ' + today() + ' · صفحة ', { size: 15, color: '666666' }), new D.TextRun({ children: [D.PageNumber.CURRENT], size: 15, color: '666666' }), R(' من ', { size: 15, color: '666666' }), new D.TextRun({ children: [D.PageNumber.TOTAL_PAGES], size: 15, color: '666666' })] })] });
  const doc = new D.Document({ creator: s.company, title: m.title || title, styles: { default: { document: { run: { font: F, rightToLeft: true } } } }, sections: [{ properties: { page: { size: { orientation: m.land ? D.PageOrientation.LANDSCAPE : D.PageOrientation.PORTRAIT, width: 11906, height: 16838 }, margin: { top: 720, bottom: 720, left: 720, right: 720 } } }, footers: { default: footer }, children: kids }] });
  downloadFile(name + '.docx', await D.Packer.toBlob(doc));
  logAct('تصدير Word', name);
}
/** Excel منسّق: شعار، ترويسة، ألوان، تنسيق أرقام، تثبيت الرأس، إجماليات بمعادلات */
async function toExcelPro(p, name, title) {
  await loadLib('exceljs');
  const m = paperModel(p), s = S.settings, wb = new ExcelJS.Workbook(); wb.creator = s.company;
  const nc = Math.max(4, ...m.blocks.filter(b => b.t === 'table').map(b => b.head.length), 4);
  const ws = wb.addWorksheet('تقرير', { views: [{ rightToLeft: true, showGridLines: false }], pageSetup: { paperSize: 9, orientation: m.land || nc > 8 ? 'landscape' : 'portrait', fitToPage: true, fitToWidth: 1, fitToHeight: 0, margins: { left: .4, right: .4, top: .5, bottom: .6, header: .2, footer: .3 } } });
  ws.headerFooter.oddFooter = '&L&8صفحة &P من &N&R&8' + s.company.replace(/&/g, '&&');
  const G = 'FF07740B', thin = { style: 'thin', color: { argb: 'FFD6DFD8' } }, box = { top: thin, bottom: thin, left: thin, right: thin };
  const line = (vals, st = {}) => { const r = ws.addRow(vals); r.eachCell({ includeEmpty: true }, c => { c.font = { name: 'Arial', size: st.size || 10, bold: st.bold, color: st.color ? { argb: st.color } : undefined }; c.alignment = { horizontal: 'right', vertical: 'middle', readingOrder: 'rtl', wrapText: !!st.wrap }; }); return r; };
  const merged = (text, st) => { const r = line([text], st); ws.mergeCells(r.number, 1, r.number, nc - 1); r.height = st.h || 18; return r; };
  { const h = headLines(); h.ar.forEach((x, i) => merged(x, i ? { size: i === 1 ? 11 : 10, bold: i === 1, color: i > 2 ? 'FF555555' : undefined } : { size: 16, bold: true, color: G, h: 24 })); if (h.en[0]) merged(h.en[0], { size: 11, bold: true, color: G }); }
  const img = wb.addImage({ base64: LOGO, extension: 'png' }); ws.addImage(img, { tl: { col: nc - 1 + .15, row: .1 }, ext: { width: 64, height: 64 } });
  const tr = merged((m.kind ? m.kind + ' — ' : '') + (m.title || title), { size: 14, bold: true, color: G, h: 22 });
  tr.getCell(1).border = { bottom: { style: 'medium', color: { argb: G } } };
  merged('أُعد بواسطة ' + ((me() || {}).name || '') + ' — ' + today() + ' ' + nowTime() + (m.sub ? ' · ' + m.sub : ''), { size: 9, color: 'FF666666' });
  ws.addRow([]);
  let frozen = 0;
  for (const b of m.blocks) {
    if (b.t === 'meta') { for (let i = 0; i < b.rows.length; i += 2) { const r = line([b.rows[i][0], b.rows[i][1], b.rows[i + 1] ? b.rows[i + 1][0] : '', b.rows[i + 1] ? b.rows[i + 1][1] : '']); [1, 3].forEach(j => { r.getCell(j).font = { name: 'Arial', size: 9, color: { argb: 'FF555555' } }; r.getCell(j).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF3F8F3' } }; }); [2, 4].forEach(j => r.getCell(j).font = { name: 'Arial', size: 10, bold: true }); } ws.addRow([]); continue; }
    if (b.t === 'text') { merged(b.v, { size: b.h ? 12 : 9, bold: b.h, color: b.h ? G : 'FF4B554F', wrap: true, h: b.h ? 20 : Math.min(60, 14 * Math.ceil(b.v.length / 120)) }); continue; }
    const hr = line(b.head, { bold: true, color: 'FFFFFFFF' }); hr.height = 20;
    hr.eachCell(c => { c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: G } }; c.border = box; });
    if (!frozen) { frozen = hr.number; ws.views = [{ rightToLeft: true, showGridLines: false, state: 'frozen', ySplit: hr.number }]; }
    const first = hr.number + 1;
    b.rows.forEach((r, i) => { const row = line(b.head.map((_, j) => r[j] ? r[j].v : '')); row.eachCell({ includeEmpty: true }, (c, j) => { const x = r[j - 1]; c.border = box; if (x && x.num) { c.numFmt = x.pct ? '0.0"%"' : x.dec ? '#,##0.00' : '#,##0'; c.alignment = { horizontal: 'left', vertical: 'middle' }; } if (i % 2) c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF7FAF7' } }; }); });
    const last = hr.number + b.rows.length;
    if (b.foot) {
      const fr = line(b.head.map((_, j) => { const x = b.foot[j]; if (x && x.num && b.rows.length && b.rows.every(r => !r[j] || r[j].num || r[j].v === '')) { const col = ws.getColumn(j + 1).letter; return { formula: `SUM(${col}${first}:${col}${last})`, result: x.v }; } return x ? x.v : ''; }), { bold: true });
      fr.eachCell({ includeEmpty: true }, (c, j) => { c.border = { ...box, top: { style: 'medium', color: { argb: G } } }; c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFEAF3EA' } }; if (b.foot[j - 1] && b.foot[j - 1].num) { c.numFmt = '#,##0.00'; c.alignment = { horizontal: 'left' }; } });
    }
    ws.addRow([]);
  }
  ws.columns.forEach((col, i) => { let w = 8; col.eachCell({ includeEmpty: false }, c => { if (c.isMerged) return; const v = c.value && c.value.result != null ? c.value.result : c.value; w = Math.max(w, String(v ?? '').length * (typeof v === 'number' ? 1.1 : 1.25) + 2); }); col.width = Math.min(48, w); });
  if (m.sig.length) { ws.addRow([]); line(m.sig.map(t => '____________ ' + t), { bold: true }); }
  const buf = await wb.xlsx.writeBuffer();
  downloadFile(name + '.xlsx', new Blob([buf], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }));
  logAct('تصدير Excel', name);
}
async function sharePdf(p, name, phone, text) {
  const blob = await toPdf(p);
  const file = new File([blob], name + '.pdf', { type: 'application/pdf' });
  if (navigator.canShare && navigator.canShare({ files: [file] })) {
    try { await navigator.share({ files: [file], title: name, text }); return; } catch (e) { if (e.name === 'AbortError') return; }
  }
  downloadFile(name + '.pdf', blob);
  window.open(waLink(phone || '', text + ' — الملف مرفق (تم تنزيله على جهازك)'), '_blank', 'noopener');
}

/* ---------- قوالب المستندات ---------- */
function docPaper(d) {
  const T = DOC_TYPES[d.type], t = docTotals(d), sale = T.side === 'sale', buy = T.side === 'buy';
  const p = sale ? cust(d.partner) : buy ? supp(d.partner) : null;
  const meta = [['رقم المستند', d.no || 'مسودة'], ['التاريخ', d.date + (d.time ? ' ' + d.time : '')], d.type === 'quote' ? ['صالح حتى', d.validUntil || addDays(d.date || today(), 7)] : null,
    ['الفرع', branchName(d.branch)], p ? [sale ? 'العميل' : 'المورد', p.name] : null, p && p.phone ? ['الجوال', p.phone] : null, p && p.vatNo ? ['الرقم الضريبي للعميل', p.vatNo] : null,
    d.type === 'trf' ? ['إلى فرع', branchName(d.toBranch)] : null, d.reason ? ['السبب', d.reason] : null, d.method && d.type === 'inv' ? ['طريقة الدفع', PAY[d.method]] : null,
    d.expected ? ['تاريخ التوريد المتوقع', d.expected] : null, d.supplierRef ? ['رقم فاتورة المورد', d.supplierRef] : null, d.projectId ? ['المشروع', (S.projects.find(x => x.id === d.projectId) || {}).name] : null,
    d.recipient ? ['الجهة / المستلم', d.recipient] : null, d.approvedBy ? ['اعتمده', d.approvedBy] : null,
    d.status === 'cancelled' ? ['الحالة', 'ملغي'] : null, d.seller && !['iss', 'adj', 'trf', 'ob'].includes(d.type) ? ['البائع', userName(d.seller)] : null];
  let body = metaGrid(meta);
  if (['rv', 'pv', 'tv'].includes(d.type)) {
    const party = d.partyType === 'customer' ? (cust(d.partner) || {}).name : d.partyType === 'supplier' ? (supp(d.partner) || {}).name : d.partyType === 'employee' ? (emp(d.empId) || {}).name : accName(d.acc);
    body += `<div class="voucher"><div class="field-row"><span>${d.type === 'rv' ? 'استلمنا من' : d.type === 'pv' ? 'صرفنا إلى' : 'من حساب'}</span><b>${esc(d.type === 'tv' ? accLabel(d.fromAcc) : party || '')}</b></div>
      ${d.type === 'tv' ? `<div class="field-row"><span>إلى حساب</span><b>${esc(accLabel(d.toAcc))}</b></div>` : ''}
      <div class="field-row"><span>مبلغ وقدره</span><b class="amt">${money(d.amount)}</b></div>
      <div class="field-row"><span>المبلغ كتابةً</span><b>${esc(tafqeet(d.amount))}</b></div>
      ${d.method ? `<div class="field-row"><span>طريقة الدفع</span><b>${esc(PAY[d.method])}</b></div>` : ''}
      <div class="field-row"><span>وذلك عن</span><b>${esc(d.memo || '')}</b></div>
      ${(d.allocations || []).length ? `<div class="field-row"><span>موزّع على</span><b>${d.allocations.map(a => esc(a.no) + ' (' + fmt(a.amount) + ')').join(' ، ')}</b></div>` : ''}</div>`;
    return paper(T.t, body, { sigs: [{ role: 'المستلم' }, { role: 'المحاسب' }, { role: 'المدير', stamp: true }], by: d.by });
  }
  if (d.type === 'mj') {
    body += table([{ k: 'acc', t: 'الحساب', v: l => accLabel(l.acc) }, { k: 'memo', t: 'البيان' }, { k: 'dr', t: 'مدين', f: 'money' }, { k: 'cr', t: 'دائن', f: 'money' }], d.jl, { total: { dr: sum(d.jl, l => num(l.dr)), cr: sum(d.jl, l => num(l.cr)) } });
    return paper(T.t, body, { sigs: [{ role: 'المحاسب' }, { role: 'المدير العام' }], by: d.by });
  }
  const showPrice = !['dn', 'trf', 'adj', 'grn', 'iss'].includes(d.type) || (d.type === 'grn' && canCost());
  const cols = [{ k: 'i', t: '#' }, { k: 'code', t: 'رقم الصنف' }, { k: 'name', t: 'الصنف' }, { k: 'size', t: 'المقاس' }, { k: 'roll', t: 'الرول' }, { k: 'qty', t: 'الكمية', f: 'num' }, { k: 'unit', t: 'الوحدة' }];
  if (showPrice) cols.push({ k: 'price', t: buy ? 'السعر (غير شامل)' : 'السعر (شامل)', f: 'money' }, { k: 'disc', t: 'خصم %', f: 'num' }, { k: 'total', t: 'الإجمالي', f: 'money' });
  const rows = d.lines.map((l, i) => { const it = item(l.itemId) || {}; return { i: i + 1, code: it.code, name: it.name + (it.color ? ' — ' + it.color : ''), size: l.size || lineAutoSize(it) || '', roll: l.rollId ? (roll(l.rollId) || {}).no : (l.rolls || ''), qty: num(l.qty), unit: it.unit, price: num(l.price), disc: num(l.disc) || '', total: lineTotal(l) }; });
  // إخفاء الأعمدة الفارغة (المقاس، الرول، الخصم…) عشان بيان البيع يدخل عمودي بوضوح
  const used = cols.filter(c => ['i', 'name', 'qty', 'price', 'total'].includes(c.k) || rows.some(r => r[c.k] !== '' && r[c.k] != null && r[c.k] !== 0));
  body += table(used, rows);
  if (showPrice) {
    body += `<div class="totals">${t.totalDiscount ? `<div><span>إجمالي الخصم</span><b>${money(t.totalDiscount)}</b></div>` : ''}
      <div><span>الإجمالي قبل الضريبة</span><b>${money(t.net)}</b></div><div><span>ضريبة القيمة المضافة ${S.settings.vat}%</span><b>${money(t.vat)}</b></div>
      <div class="grand"><span>الإجمالي شامل الضريبة</span><b>${money(t.total)}</b></div>
      <div class="words">${esc(tafqeet(t.total))}</div>
      ${d.type === 'inv' ? `<div><span>المدفوع</span><b>${money(invPaid(d))}</b></div><div><span>المتبقي</span><b>${money(Math.max(0, invDue(d)))}</b></div>` : ''}</div>`;
  }
  if (d.notes) body += `<p class="notes"><b>ملاحظات:</b> ${esc(d.notes)}</p>`;
  if (d.type === 'quote') body += qxPaper(d);
  const sigs = sale ? [{ role: 'البائع', name: d.seller ? userName(d.seller) : d.by }, { role: 'المستلم / العميل' }, { role: 'المدير', stamp: true }]
    : d.type === 'trf' ? [{ role: 'المرسل' }, { role: 'المستلم', name: d.receivedBy || '' }, { role: 'أمين المستودع' }]
      : [{ role: 'أمين المستودع' }, { role: 'المحاسب' }, { role: 'المدير', stamp: true }];
  return paper(T.t, body, { sigs, by: d.by });
}
function openDocOutput(d) {
  const p = cust(d.partner);
  showOutput(DOC_TYPES[d.type].t + ' ' + (d.no || ''), docPaper(d), { fileName: (d.no || DOC_TYPES[d.type].t), phone: p && p.phone, waText: DOC_TYPES[d.type].t + ' رقم ' + d.no + ' من ' + S.settings.company + ' بمبلغ ' + money(docTotals(d).total || d.amount), receipt: ['inv', 'sret', 'rv', 'pv', 'quote'].includes(d.type) && d.no ? d : null });
}
