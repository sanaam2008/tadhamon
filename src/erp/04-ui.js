/* بدائل المعالجات المضمّنة في HTML (سياسة CSP تمنع السكربت المضمّن) */
document.addEventListener('input', e => { const t = e.target; if (t && t.dataset && t.dataset.touch) t.dataset.touched = 1; }, true);
document.addEventListener('submit', e => { if (e.target && e.target.dataset && e.target.dataset.nosubmit) e.preventDefault(); }, true);
/* =====================================================================
   مكونات الواجهة: تنبيهات، نوافذ، جداول، حقول، توقيع، رقم سري
   ===================================================================== */
function toast(msg, kind = 'ok') {
  let box = $('#toasts'); if (!box) { box = document.createElement('div'); box.id = 'toasts'; document.body.appendChild(box); }
  const t = document.createElement('div'); t.className = 'toast ' + kind; t.textContent = msg; box.appendChild(t);
  setTimeout(() => t.classList.add('out'), kind === 'err' ? 6000 : 3200); setTimeout(() => t.remove(), kind === 'err' ? 6600 : 3800);
}
function modal(title, bodyHtml, { wide, actions = [], onOpen } = {}) {
  return new Promise(resolve => {
    const ov = document.createElement('div'); ov.className = 'modal-ov';
    ov.innerHTML = `<div class="modal ${wide ? 'wide' : ''}" role="dialog" aria-modal="true"><div class="modal-h"><h3>${esc(title)}</h3><button class="x" aria-label="إغلاق">×</button></div><div class="modal-b">${bodyHtml}</div><div class="modal-f"></div></div>`;
    const f = $('.modal-f', ov);
    const close = v => { ov.remove(); resolve(v); };
    for (const a of actions) {
      const b = document.createElement('button'); b.className = 'btn ' + (a.cls || ''); b.textContent = a.label;
      b.onclick = async () => { if (a.onClick) { try { const r = await a.onClick(ov); if (r === false) return; close(r === undefined ? a.value : r); } catch (e) { toast(e.message, 'err'); } } else close(a.value); };
      f.appendChild(b);
    }
    if (!actions.length) { const b = document.createElement('button'); b.className = 'btn'; b.textContent = 'إغلاق'; b.onclick = () => close(null); f.appendChild(b); }
    $('.x', ov).onclick = () => close(null);
    ov.addEventListener('mousedown', e => { if (e.target === ov) close(null); });
    document.body.appendChild(ov);
    if (onOpen) onOpen(ov, close);
    const first = $('input,select,textarea', ov); if (first) setTimeout(() => first.focus(), 30);
  });
}
const confirmBox = (msg, ok = 'تأكيد') => modal('تأكيد', `<p class="pre">${esc(msg)}</p>`, { actions: [{ label: ok, cls: 'primary', value: true }, { label: 'إلغاء', value: false }] });
async function promptBox(title, label, val = '', type = 'text') {
  return modal(title, `<label class="fld"><span>${esc(label)}</span><input id="pb" type="${type}" value="${esc(val)}"></label>`, {
    actions: [{ label: 'موافق', cls: 'primary', onClick: ov => $('#pb', ov).value }, { label: 'إلغاء', value: null }]
  });
}
/** طلب رقم سري لمدير (لخصم فوق الحد أو اعتماد) */
async function managerPin(reason, filter = isManager, perm = null, ref = null) {
  const users = S.users.filter(u => u.active !== false && filter(u) && !(typeof Cloud !== 'undefined' && Cloud.on && u.id === SESSION.userId && u.role !== 'owner'));
  if (!users.length) { toast('لا يوجد مستخدم مخوّل', 'err'); return null; }
  return modal('مطلوب رقم سري لمدير', `<p class="muted">${esc(reason)}</p>
    <label class="fld"><span>المدير</span><select id="mp-u">${users.map(u => `<option value="${u.id}">${esc(u.name)} — ${esc(ROLES[u.role])}</option>`).join('')}</select></label>
    <label class="fld"><span>الرقم السري</span><input id="mp-p" type="password" inputmode="numeric" autocomplete="off"></label>`, {
    actions: [{ label: 'تأكيد', cls: 'primary', onClick: async ov => { const u = S.users.find(x => x.id === $('#mp-u', ov).value), c = secCfg(), now = Date.now();
      if (typeof Cloud !== 'undefined' && Cloud.on) {   // في السحابة: التحقق في الخادم (الأرقام لا تصل لأجهزة الآخرين) وتُسجّل موافقة يتحقق منها الخادم
        let r; try { r = await Cloud.rpc('grant_approval', { p_approver: u.id, p_pin: normPin($('#mp-p', ov).value), p_reason: reason, p_perm: perm, p_ref: ref }); } catch (e) { throw new Error(isNetErr(e) ? 'موافقة المدير تحتاج اتصال بالإنترنت' : e.message); }
        if (!r || !r.ok) { logAct('رقم مدير خاطئ', reason + ' — ' + u.name); throw new Error((r && r.msg) || 'الرقم السري غير صحيح'); }
        logAct('موافقة مدير', reason + ' — ' + u.name); return { ...u, _approval: r.id };
      }
      if (u.lockUntil && u.lockUntil > now) throw new Error('رقم هذا المدير مقفل مؤقتاً بسبب محاولات خاطئة');
      if (!(await checkPin(u, $('#mp-p', ov).value))) { u.fails = (u.fails || 0) + 1; if (num(c.maxFails) > 0 && u.fails >= num(c.maxFails)) { u.lockUntil = now + num(c.lockMin) * 60000; u.fails = 0; logAct('قفل حساب', u.name + ' — رقم المدير'); } logAct('رقم مدير خاطئ', reason + ' — ' + u.name); commit(); throw new Error('الرقم السري غير صحيح'); }
      u.fails = 0; logAct('موافقة مدير', reason + ' — ' + u.name); return u; } }, { label: 'إلغاء', value: null }]
  });
}

/* ---------- لوحة التوقيع بالإصبع ---------- */
function sigPad(container, { height = 150 } = {}) {
  container.innerHTML = `<div class="sigpad"><canvas></canvas><button type="button" class="btn sm clear">مسح</button></div>`;
  const cv = $('canvas', container), ctx = cv.getContext('2d');
  let drawing = false, dirty = false, last = null;
  function size() { const w = container.clientWidth || 320; cv.width = w * 2; cv.height = height * 2; cv.style.width = w + 'px'; cv.style.height = height + 'px'; ctx.scale(2, 2); ctx.lineWidth = 2.2; ctx.lineCap = 'round'; ctx.lineJoin = 'round'; ctx.strokeStyle = '#123'; }
  size();
  const pos = e => { const r = cv.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; };
  cv.addEventListener('pointerdown', e => { drawing = true; last = pos(e); cv.setPointerCapture(e.pointerId); e.preventDefault(); });
  cv.addEventListener('pointermove', e => { if (!drawing) return; const p = pos(e); ctx.beginPath(); ctx.moveTo(last.x, last.y); ctx.lineTo(p.x, p.y); ctx.stroke(); last = p; dirty = true; e.preventDefault(); });
  cv.addEventListener('pointerup', () => drawing = false);
  cv.style.touchAction = 'none';
  $('.clear', container).onclick = () => { ctx.clearRect(0, 0, cv.width, cv.height); dirty = false; };
  return { get empty() { return !dirty; }, data: () => dirty ? cv.toDataURL('image/png') : '' };
}

/* ---------- جداول ---------- */
function fmtCell(v, f) {
  if (v == null || v === '') return '';
  switch (f) {
    case 'money': return fmt(v);
    case 'num': return fmtQ(v);
    case 'pct': return pct(v);
    case 'date': return esc(v);
    case 'html': return v;
    default: { const t = esc(v); return /^(\d{4}-\d{2}(-\d{2})?( \d{2}:\d{2})?|[A-Z]{1,4}\d{0,2}-\d{2,6}(-[A-Z0-9]+)?)$/.test(String(v)) ? `<span class="nw">${t}</span>` : t; }
  }
}
/** cols: [{k, t, f, w}] ; rows: objects ; opts: {total:{k:val}, onRow, empty} */
function table(cols, rows, opts = {}) {
  const th = cols.map(c => `<th class="${c.f === 'money' || c.f === 'num' || c.f === 'pct' ? 'n' : ''}">${esc(c.t)}</th>`).join('');
  const body = rows.length ? rows.map((r, i) => `<tr ${opts.onRow ? `data-i="${i}" class="click"` : ''}>${cols.map(c => `<td class="${c.f === 'money' || c.f === 'num' || c.f === 'pct' ? 'n' : ''} ${c.k === 'name' || /الصنف|الجهة|البيان|ملاحظ|الوصف|العميل|المورد|الحساب|السبب|الموظف|المشروع|الاسم/.test(c.t || '') ? 'wr' : 'nw'} ${c.cls || ''}">${fmtCell(typeof c.v === 'function' ? c.v(r) : r[c.k], c.f)}</td>`).join('')}</tr>`).join('')
    : `<tr><td colspan="${cols.length}" class="empty">${esc(opts.empty || 'لا توجد بيانات')}</td></tr>`;
  let foot = '';
  if (opts.total) foot = `<tfoot><tr>${cols.map((c, i) => `<td class="${c.f === 'money' || c.f === 'num' ? 'n' : ''}">${i === 0 ? 'الإجمالي' : (opts.total[c.k] != null ? fmtCell(opts.total[c.k], c.f) : '')}</td>`).join('')}</tr></tfoot>`;
  return `<div class="tbl-wrap"><table class="tbl" data-xls="1"><thead><tr>${th}</tr></thead><tbody>${body}</tbody>${foot}</table></div>`;
}
function bindRows(root, rows, fn) { $$('tr.click', root).forEach(tr => tr.onclick = () => fn(rows[+tr.dataset.i])); }

/* ---------- حقول ---------- */
const opt = (v, t, sel) => `<option value="${esc(v)}" ${String(v) === String(sel) ? 'selected' : ''}>${esc(t)}</option>`;
const branchOptions = (sel, all) => (all && !oneBranch() ? opt('', 'كل الفروع', sel) : '') + (all ? activeBranches() : myBranches()).map(b => opt(b.id, b.name, sel)).join('');
const accOptions = (sel, filter) => postable().filter(a => !filter || filter(a)).map(a => opt(a.code, a.code + ' - ' + a.name, sel)).join('');
const custOptions = sel => S.customers.filter(c => c.active !== false).map(c => opt(c.id, c.name + (c.phone ? ' — ' + c.phone : ''), sel)).join('');
const suppOptions = sel => S.suppliers.map(c => opt(c.id, c.name, sel)).join('');
const empOptions = sel => S.employees.filter(e => e.active !== false).map(e => opt(e.id, e.name, sel)).join('');
const userOptions = sel => S.users.filter(u => u.active !== false).map(u => opt(u.id, u.name, sel)).join('');
const payOptions = (sel, noCredit, split) => Object.entries(PAY).filter(([k]) => (!noCredit || k !== 'credit') && (split || k !== 'split')).map(([k, v]) => opt(k, v, sel)).join('');
const itemDatalist = () => `<datalist id="dl-items">${S.items.filter(i => i.active !== false).map(i => `<option value="${esc(i.code)}">${esc(i.name)}</option>`).join('')}</datalist>`;
function fld(label, inner, cls = '') { if (/^(الفرع|الفرع المصدر|من فرع|فرع البيع)$/.test(label) && typeof oneBranch === 'function' && oneBranch()) cls += ' fld-br'; return `<label class="fld ${cls}"><span>${esc(label)}</span>${inner}</label>`; }
function readForm(root) {
  const o = {};
  $$('[name]', root).forEach(el => { o[el.name] = el.type === 'checkbox' ? el.checked : el.value; });
  return o;
}
function statusBadge(st) {
  const cls = { posted: 'ok', confirmed: 'info', received: 'ok', done: 'ok', approved: 'ok', sent: 'warn', waiting: 'warn', pending: 'warn', draft: 'muted', cancelled: 'bad', rejected: 'bad', archived: 'muted' }[st] || 'muted';
  const t = STATUS[st] || { approved: 'معتمد', pending: 'قيد الاعتماد', rejected: 'مرفوض', archived: 'مؤرشف' }[st] || st;
  return `<span class="badge ${cls}">${esc(t)}</span>`;
}
function badge(t, cls = 'muted') { return `<span class="badge ${cls}">${esc(t)}</span>`; }
function kpis(list) {
  return `<div class="kpis">${list.map(k => `<div class="kpi ${k.cls || ''}"><span>${esc(k.t)}</span><b>${k.raw ? k.v : esc(k.v)}</b>${k.s ? `<small>${esc(k.s)}</small>` : ''}</div>`).join('')}</div>`;
}
/** ضغط الصور للمرفقات (حتى 3 ميجا) */
function readAttachment(file) {
  return new Promise((res, rej) => {
    if (file.size > 3 * 1024 * 1024 && file.type === 'application/pdf') return rej(new Error('حجم الملف أكبر من 3 ميجا'));
    const fr = new FileReader();
    fr.onload = () => {
      if (!file.type.startsWith('image/')) return res({ name: file.name, type: file.type, data: fr.result });
      const img = new Image();
      img.onload = () => {
        const max = 1400, k = Math.min(1, max / Math.max(img.width, img.height));
        const c = document.createElement('canvas'); c.width = img.width * k; c.height = img.height * k;
        c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
        const data = c.toDataURL('image/jpeg', 0.72);
        if (data.length * 0.75 > 3 * 1024 * 1024) return rej(new Error('الصورة كبيرة حتى بعد الضغط'));
        res({ name: file.name, type: 'image/jpeg', data });
      };
      img.onerror = () => rej(new Error('صورة غير صالحة'));
      img.src = fr.result;
    };
    fr.onerror = () => rej(new Error('تعذّر قراءة الملف'));
    fr.readAsDataURL(file);
  });
}
function downloadFile(name, data, type = 'application/json') {
  const blob = data instanceof Blob ? data : new Blob([data], { type });
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; document.body.appendChild(a); a.click();
  setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 500);
}
const waLink = (phone, text) => { let p = String(phone || '').replace(/\D/g, ''); if (p.startsWith('05')) p = '966' + p.slice(1); else if (p.startsWith('5')) p = '966' + p; return 'https://wa.me/' + p + '?text=' + encodeURIComponent(text || ''); };
