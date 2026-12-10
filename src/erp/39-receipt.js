/* =====================================================================
   إيصال حراري 80 مم (طابعات المطاعم/الكاشير) + رمز QR الزكاة (المرحلة الأولى TLV)
   ===================================================================== */
const RCPT_KEY = 't-rcpt-auto';
const rcptAuto = () => { try { return localStorage.getItem(RCPT_KEY) === '1'; } catch { return false; } };
const rcptSetAuto = v => { try { localStorage.setItem(RCPT_KEY, v ? '1' : '0'); } catch { /* غير متاح */ } };

/** QR هيئة الزكاة: TLV (البائع، الرقم الضريبي، الوقت، الإجمالي، الضريبة) مرمّز Base64 */
function zatcaQR(seller, vatNo, iso, total, vat) {
  const enc = new TextEncoder(), parts = [];
  [seller, vatNo, iso, Number(total).toFixed(2), Number(vat).toFixed(2)].forEach((v, i) => { const b = enc.encode(String(v)); parts.push(i + 1, b.length, ...b); });
  let s = ''; for (const x of parts) s += String.fromCharCode(x); return btoa(s);
}

function receiptHtml(d) {
  const s = S.settings, T = DOC_TYPES[d.type] || { t: 'سند' }, p = cust(d.partner), br = S.branches.find(b => b.id === d.branch) || {};
  const at = d.postedAt || d.at || (d.date + 'T' + (d.time || '00:00')), when = d.date + ' ' + String(d.time || (d.postedAt || '').slice(11, 16) || '');
  const isVoucher = d.type === 'rv' || d.type === 'pv';
  const t = isVoucher ? { total: num(d.amount), vat: 0, net: num(d.amount) } : docTotals(d);
  const title = d.type === 'inv' ? 'بيان البيع / فاتورة ضريبية مبسطة' : d.type === 'sret' ? 'إشعار دائن (مرتجع)' : T.t;
  const lines = isVoucher ? '' : d.lines.map(l => { const it = item(l.itemId) || {}; const lt = r2(num(l.qty) * num(l.price) * (1 - num(l.disc) / 100)); return `<tr><td colspan="3" class="rc-n">${esc(it.name || '')}${l.rollId ? ' <small>رول ' + esc((roll(l.rollId) || {}).no || '') + '</small>' : ''}</td></tr><tr class="rc-q"><td dir="ltr">${fmtQ(num(l.qty))} × ${fmt(num(l.price))}</td><td>${num(l.disc) ? 'خصم ' + fmt(num(l.disc), 0) + '%' : ''}</td><td dir="ltr">${fmt(lt)}</td></tr>`; }).join('');
  const pays = d.type === 'inv' ? invPays(d) : [];
  const qr = d.type === 'inv' || d.type === 'sret' ? zatcaQR(s.company, s.vatNo || '', String(at).slice(0, 19) + 'Z', t.total, t.vat) : '';
  return `<div class="receipt" dir="rtl">
    <div class="rc-h"><img src="${LOGO}" alt=""><b>${esc(s.company)}</b><small>${esc(br.name || '')}</small>${s.vatNo ? `<small>الرقم الضريبي: <bdi dir="ltr">${esc(s.vatNo)}</bdi></small>` : ''}${s.crNo ? `<small>س.ت: <bdi dir="ltr">${esc(s.crNo)}</bdi></small>` : ''}</div>
    <div class="rc-t">${esc(title)}</div>
    <table class="rc-m"><tr><td>الرقم</td><td dir="ltr">${esc(d.no || '—')}</td></tr><tr><td>التاريخ</td><td dir="ltr">${esc(when.trim())}</td></tr>${d.by ? `<tr><td>الكاشير</td><td>${esc(d.by)}</td></tr>` : ''}${p && !p.cash ? `<tr><td>العميل</td><td>${esc(p.name)}${p.phone ? ' · <bdi dir="ltr">' + esc(p.phone) + '</bdi>' : ''}</td></tr>` : ''}${p && p.vatNo ? `<tr><td>ر.ض العميل</td><td dir="ltr">${esc(p.vatNo)}</td></tr>` : ''}</table>
    ${isVoucher ? `<div class="rc-v"><span>المبلغ</span><b dir="ltr">${fmt(t.total)}</b><small>${esc(PAY[d.method] || '')} — ${esc(d.memo || '')}</small></div>` : `<table class="rc-l"><thead><tr><th>الكمية × السعر</th><th></th><th>الإجمالي</th></tr></thead><tbody>${lines}</tbody></table>
    <table class="rc-tot">${t.totalDiscount ? `<tr><td>الخصم</td><td dir="ltr">${fmt(t.totalDiscount)}</td></tr>` : ''}<tr><td>الإجمالي قبل الضريبة</td><td dir="ltr">${fmt(t.net)}</td></tr><tr><td>ضريبة القيمة المضافة ${S.settings.vat || 15}%</td><td dir="ltr">${fmt(t.vat)}</td></tr><tr class="rc-g"><td>الإجمالي</td><td dir="ltr">${fmt(t.total)} ر.س</td></tr></table>`}
    ${pays.length ? `<table class="rc-tot">${pays.map(x => `<tr><td>${esc(PAY[x.m] || x.m)}</td><td dir="ltr">${fmt(x.a)}</td></tr>`).join('')}${num(d.tendered) ? `<tr><td>المستلم نقداً</td><td dir="ltr">${fmt(num(d.tendered))}</td></tr><tr><td>الباقي للعميل</td><td dir="ltr">${fmt(num(d.change))}</td></tr>` : ''}${d.type === 'inv' && invDue(d) > 0.01 ? `<tr><td>المتبقي (آجل)</td><td dir="ltr">${fmt(invDue(d))}</td></tr>` : ''}</table>` : d.type === 'inv' && d.method === 'credit' ? '<p class="rc-c">بيان بيع آجل</p>' : ''}
    ${(d.promoInfo || []).length ? `<div class="rc-c">وفّرت ${fmt(sum(d.promoInfo, 'amount'))} ر.س 🎁</div>` : ''}${d.cashbackCode ? `<div class="rc-v"><span>قسيمة لزيارتك القادمة</span><b dir="ltr">${esc(d.cashbackCode)}</b></div>` : ''}
    ${qr ? `<div class="rc-qr">${QRH(qr, 30)}</div>` : ''}
    <div class="rc-f">${esc(s.receiptNote || 'شكراً لزيارتكم — البضاعة المقصوصة لا تُرد')}<br>${(s.phones || []).map(x => `<bdi dir="ltr">${esc(x)}</bdi>`).join(' · ')}</div></div>`;
}

function printReceipt(d) {
  const holder = document.createElement('div'); holder.id = 'print-root'; holder.className = 'rc-root'; holder.innerHTML = receiptHtml(d);
  const st = document.createElement('style'); st.textContent = '@page{size:80mm auto;margin:0}'; holder.appendChild(st);
  document.body.appendChild(holder); document.body.classList.add('printing'); hydrateCodes(holder);
  logAct('طباعة إيصال حراري', d.no || '', d.id);
  setTimeout(() => { window.print(); setTimeout(() => { holder.remove(); document.body.classList.remove('printing'); }, 300); }, 80);
}
function showReceipt(d) {
  return modal('إيصال حراري 80 مم — ' + (d.no || ''), `<div class="rc-prev">${receiptHtml(d)}</div><label class="chk small"><input type="checkbox" id="rc-auto" ${rcptAuto() ? 'checked' : ''}> طباعة الإيصال تلقائياً بعد كل بيع من نقطة البيع (هذا الجهاز)</label>`, {
    actions: [{ label: '🖨 طباعة', cls: 'primary', onClick: () => { printReceipt(d); } }, { label: 'إغلاق', value: null }],
    onOpen: ov => { hydrateCodes(ov); $('#rc-auto', ov).onchange = e => rcptSetAuto(e.target.checked); }
  });
}
