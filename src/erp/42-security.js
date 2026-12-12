/* =====================================================================
   الأمان والصلاحيات: مصفوفة (الدور × الوحدة) و(الدور × الإجراء)، حدود الخصم،
   سياسة الرقم السري، قفل الحساب، قفل الشاشة عند الخمول، سجل الأمان
   ===================================================================== */
const SEC_ACTS = ['تسجيل دخول', 'تسجيل خروج', 'محاولة دخول فاشلة', 'قفل حساب', 'فتح حساب', 'رقم مدير خاطئ', 'موافقة مدير', 'اعتماد إلغاء', 'اعتماد تاريخ رجعي', 'تغيير الرقم السري', 'تعديل الصلاحيات', 'إضافة مستخدم', 'تعديل مستخدم', 'قفل الشاشة', 'فتح الشاشة'];

/** تغيير الرقم السري للمستخدم الحالي (إجباري عند انتهاء المدة) */
async function pinChangeModal(forced) {
  const u = me(); if (!u) return;
  return modal(forced ? 'انتهت صلاحية الرقم السري — غيّره' : 'تغيير الرقم السري', `<p class="muted small">${esc(pinRule())}</p>
    ${fld('الرقم الحالي', '<input id="pc-o" type="password" inputmode="numeric" autocomplete="current-password">')}${fld('الرقم الجديد', '<input id="pc-n" type="password" inputmode="numeric" autocomplete="new-password">')}${fld('تأكيد الجديد', '<input id="pc-c" type="password" inputmode="numeric" autocomplete="new-password">')}`, {
    actions: [{ label: 'حفظ', cls: 'primary', onClick: async ov => {
      if (!(await checkPin(u, $('#pc-o', ov).value))) throw new Error('الرقم الحالي غير صحيح');
      const n = $('#pc-n', ov).value; if (!pinOk(n)) throw new Error(pinRule()); if (normPin(n) !== normPin($('#pc-c', ov).value)) throw new Error('التأكيد ما يطابق');
      if (await checkPin(u, n)) throw new Error('الرقم الجديد لازم يختلف عن الحالي');
      await setPin(u, n); logAct('تغيير الرقم السري', u.name); commit(); toast('تم تغيير الرقم السري'); return true;
    } }, ...(forced ? [] : [{ label: 'إلغاء', value: null }])]
  });
}

/* ---------- قفل الشاشة عند الخمول ---------- */
const IDLE = { t: Date.now(), locked: false, timer: 0 };
function idleTouch() { if (!IDLE.locked) IDLE.t = Date.now(); }
function lockScreen() {
  const u = me(); if (!u || IDLE.locked || !u.pinHash) return;
  IDLE.locked = true; logAct('قفل الشاشة', u.name); commit();
  const ov = document.createElement('div'); ov.className = 'lock-ov'; ov.id = 'lock-ov';
  ov.innerHTML = `<div class="lock-card"><div class="lock-ic">🔒</div><h3>الشاشة مقفلة</h3><p class="muted small">قُفلت بعد ${num(secCfg().idleMin)} دقيقة بدون استخدام — ${esc(u.name)}</p>
    <input id="lk-p" type="password" inputmode="numeric" autocomplete="current-password" placeholder="الرقم السري"><button class="btn primary block" id="lk-go">فتح</button><button class="btn block" id="lk-sw">تبديل المستخدم</button><p class="small" id="lk-e" style="color:var(--bad,#b3261e)"></p></div>`;
  document.body.appendChild(ov);
  const p = $('#lk-p', ov); setTimeout(() => p.focus(), 50);
  const go = async () => {
    const c = secCfg(), now = Date.now();
    if (u.lockUntil && u.lockUntil > now) { $('#lk-e', ov).textContent = 'الحساب مقفل مؤقتاً — استخدم «تبديل المستخدم»'; return; }
    if (await checkPin(u, p.value)) { u.fails = 0; IDLE.locked = false; IDLE.t = Date.now(); ov.remove(); logAct('فتح الشاشة', u.name); commit(); return; }
    u.fails = (u.fails || 0) + 1; if (num(c.maxFails) > 0 && u.fails >= num(c.maxFails)) { u.lockUntil = now + num(c.lockMin) * 60000; u.fails = 0; logAct('قفل حساب', u.name + ' — شاشة القفل'); }
    logAct('محاولة دخول فاشلة', u.name + ' — شاشة القفل'); commit(); p.value = ''; $('#lk-e', ov).textContent = 'الرقم السري غير صحيح';
  };
  $('#lk-go', ov).onclick = go; p.onkeydown = e => { if (e.key === 'Enter') go(); };
  $('#lk-sw', ov).onclick = () => { IDLE.locked = false; ov.remove(); const b = $('#logout'); if (b) b.click(); else { SESSION.userId = null; sessionStorage.removeItem('t-user'); homeHash(); showLogin(); } };
}
function idleStart() {
  if (IDLE.timer) return;
  ['mousemove', 'mousedown', 'keydown', 'touchstart', 'scroll', 'wheel'].forEach(ev => document.addEventListener(ev, idleTouch, { passive: true, capture: true }));
  IDLE.timer = setInterval(() => { const m = num(secCfg().idleMin); if (m > 0 && me() && !IDLE.locked && Date.now() - IDLE.t > m * 60000) lockScreen(); }, 15000);
}
if (typeof window !== 'undefined') setTimeout(idleStart, 3000);

/* ---------- صفحة الأمان والصلاحيات ---------- */
route('security', () => {
  guard('settings'); setTitle('الأمان والصلاحيات');
  const t = CUR.q.get('t') || 'mods', boss = ['owner', 'gm'].includes((me() || {}).role);
  const tabs = [['mods', 'مصفوفة الوحدات'], ['acts', 'مصفوفة الإجراءات'], ['limits', 'حدود الخصم'], ['policy', 'سياسة الأمان'], ['users', 'المستخدمون'], ['log', 'سجل الأمان']];
  const roles = Object.keys(ROLES);
  let body = '';
  const ro = boss ? '' : 'disabled';
  if (t === 'mods') {
    body = `<p class="muted small">علّم الوحدات المسموحة لكل دور. المالك له كل شيء دائماً. التخصيص الفردي من بطاقة المستخدم يغلب الدور.</p>
      <div class="tbl-wrap"><table class="tbl sec-mx"><thead><tr><th>الوحدة</th>${roles.map(r => `<th>${esc(ROLES[r])}</th>`).join('')}</tr></thead><tbody>
      ${Object.entries(MODULES).map(([m, mt]) => `<tr><td>${esc(mt)}</td>${roles.map(r => `<td class="c"><input type="checkbox" class="sec-m" data-r="${r}" data-m="${m}" ${roleMods(r).includes(m) ? 'checked' : ''} ${r === 'owner' || m === 'home' ? 'disabled' : ro}></td>`).join('')}</tr>`).join('')}
      </tbody></table></div>${boss ? '<div class="toolbar"><button class="btn primary" id="sc-save">حفظ المصفوفة</button><button class="btn" id="sc-reset">الرجوع للافتراضي</button></div>' : ''}`;
  } else if (t === 'acts') {
    body = `<p class="muted small">الإجراءات الحساسة: من لا يملكها يحتاج رقم سري لمدير مخوّل. المالك له كل شيء.</p>
      <div class="tbl-wrap"><table class="tbl sec-mx"><thead><tr><th>الإجراء</th>${roles.map(r => `<th>${esc(ROLES[r])}</th>`).join('')}</tr></thead><tbody>
      ${Object.entries(XPERMS).map(([k, [kt]]) => `<tr><td>${esc(kt)}</td>${roles.map(r => `<td class="c"><input type="checkbox" class="sec-x" data-r="${r}" data-k="${k}" ${r === 'owner' || xRoles(k).includes(r) ? 'checked' : ''} ${r === 'owner' ? 'disabled' : ro}></td>`).join('')}</tr>`).join('')}
      </tbody></table></div>${boss ? '<div class="toolbar"><button class="btn primary" id="sc-save">حفظ المصفوفة</button><button class="btn" id="sc-reset">الرجوع للافتراضي</button></div>' : ''}`;
  } else if (t === 'limits') {
    const L = S.settings.discLimits || {};
    body = `<p class="muted small">أقصى خصم يدوي % يقدر يعطيه كل دور بدون رقم مدير. المالك والمدير العام بلا حد.</p>
      <div class="form-grid">${roles.filter(r => !['owner', 'gm'].includes(r)).map(r => fld(ROLES[r], `<input class="sl" data-r="${r}" type="number" step="0.5" min="0" max="100" value="${esc(L[r] ?? DISC_DEF[r] ?? S.settings.maxDiscount ?? 0)}" ${ro}>`)).join('')}</div>
      ${boss ? '<div class="toolbar"><button class="btn primary" id="sc-save">حفظ الحدود</button></div>' : ''}`;
  } else if (t === 'policy') {
    const c = secCfg();
    const f = (k, label, hint, st = '1') => fld(label + (hint ? ` <small class="muted">${esc(hint)}</small>` : ''), `<input class="sp" data-k="${k}" type="number" step="${st}" min="0" value="${esc(c[k])}" ${ro}>`);
    body = `<div class="form-grid">${f('pinMin', 'أقل طول للرقم السري', '4 على الأقل')}${fld('منع الأرقام الضعيفة', `<input type="checkbox" class="sp" data-k="noWeak" ${c.noWeak ? 'checked' : ''} ${ro}> <small class="muted">1234، 1111…</small>`, 'chk')}
      ${f('maxFails', 'محاولات خاطئة قبل القفل', '0 = بدون قفل')}${f('lockMin', 'مدة قفل الحساب (دقيقة)')}${f('idleMin', 'قفل الشاشة بعد خمول (دقيقة)', '0 = معطّل')}${f('pinDays', 'تغيير الرقم السري كل (يوم)', '0 = بدون انتهاء')}${f('backdateDays', 'أقصى تاريخ رجعي بدون اعتماد (يوم)')}</div>
      <p class="muted small">الأرقام السرية تُحفظ مُشفّرة (SHA-256 مع ملح لكل مستخدم) ولا تُخزّن نصاً واضحاً.</p>
      ${boss ? '<div class="toolbar"><button class="btn primary" id="sc-save">حفظ السياسة</button></div>' : ''}`;
  } else if (t === 'users') {
    const now = Date.now();
    body = `<div class="tbl-wrap"><table class="tbl"><thead><tr><th>المستخدم</th><th>الدور</th><th>الوحدات</th><th>تخصيص</th><th>آخر دخول</th><th>عمر الرقم السري</th><th>الحالة</th><th></th></tr></thead><tbody>
      ${S.users.map(u => { const lk = u.lockUntil && u.lockUntil > now, ov = Object.keys(u.xperms || {}).length + (Array.isArray(u.mods) ? 1 : 0); return `<tr><td>${esc(u.name)}</td><td>${esc(ROLES[u.role] || u.role)}</td><td class="n">${userMods(u).length}/${Object.keys(MODULES).length}</td><td>${ov ? '<span class="badge">' + ov + ' تخصيص</span>' : '—'}</td><td>${u.lastLogin ? esc(u.lastLogin.slice(0, 16).replace('T', ' ')) : '—'}</td><td>${u.pinAt ? daysBetween(today(), u.pinAt) + ' يوم' : '—'}</td><td>${u.active === false ? '<span class="badge">موقوف</span>' : lk ? '<span class="badge bad">🔒 مقفل</span>' : '<span class="badge ok">نشط</span>'}</td><td>${lk && boss ? `<button class="btn sm su" data-id="${u.id}">فتح القفل</button>` : ''}</td></tr>`; }).join('')}
      </tbody></table></div><div class="toolbar"><a class="btn" href="#/settings?tab=users">إدارة المستخدمين</a><button class="btn" id="sc-pin">🔑 تغيير رقمي السري</button><button class="btn" id="sc-lock">🔒 قفل الشاشة الآن</button></div>`;
  } else if (t === 'log') {
    if (!canX('view_log')) body = '<p class="muted">ما عندك صلاحية مشاهدة سجل الأمان.</p>';
    else {
      const xs = S.log.filter(l => SEC_ACTS.includes(l.action)).slice(-500).reverse();
      const n = a => S.log.filter(l => l.action === a && l.at.slice(0, 10) >= addDays(today(), -30)).length;
      body = `<div class="kpis mini">${dkpi('محاولات فاشلة (30 يوم)', n('محاولة دخول فاشلة') + n('رقم مدير خاطئ'), { cls: n('محاولة دخول فاشلة') ? 'warn' : 'ok' })}${dkpi('حسابات قُفلت', n('قفل حساب'), { cls: n('قفل حساب') ? 'bad' : 'ok' })}${dkpi('موافقات مدير', n('موافقة مدير'))}${dkpi('تواريخ رجعية', n('اعتماد تاريخ رجعي'))}</div>
        <div class="tbl-wrap"><table class="tbl"><thead><tr><th>الوقت</th><th>المستخدم</th><th>الحدث</th><th>التفاصيل</th></tr></thead><tbody>${xs.map(l => `<tr class="${/فاشلة|خاطئ|قفل حساب/.test(l.action) ? 'warn-row' : ''}"><td>${esc(l.at.slice(0, 16).replace('T', ' '))}</td><td>${esc(l.user)}</td><td>${esc(l.action)}</td><td>${esc(l.detail)}</td></tr>`).join('') || '<tr><td colspan="4" class="muted">لا أحداث</td></tr>'}</tbody></table></div>`;
    }
  }
  view().innerHTML = `<div class="card"><div class="tabs">${tabs.map(([k, l]) => `<a class="tab ${k === t ? 'on' : ''}" href="#/security?t=${k}">${esc(l)}</a>`).join('')}</div>${body}</div>`;
  const save = $('#sc-save'), reset = $('#sc-reset');
  if (save) save.onclick = () => {
    if (t === 'mods') { const m = {}; roles.filter(r => r !== 'owner').forEach(r => { m[r] = ['home', ...$$(`.sec-m[data-r="${r}"]`).filter(c => c.checked && c.dataset.m !== 'home').map(c => c.dataset.m)]; }); S.settings.roleMods = m; logAct('تعديل الصلاحيات', 'مصفوفة الوحدات'); }
    if (t === 'acts') { const m = {}; Object.keys(XPERMS).forEach(k => { m[k] = ['owner', ...$$(`.sec-x[data-k="${k}"]`).filter(c => c.checked && c.dataset.r !== 'owner').map(c => c.dataset.r)]; }); S.settings.roleX = m; logAct('تعديل الصلاحيات', 'مصفوفة الإجراءات'); }
    if (t === 'limits') { const L = {}; $$('.sl').forEach(i => { L[i.dataset.r] = Math.min(100, Math.max(0, num(i.value))); }); S.settings.discLimits = L; logAct('تعديل الصلاحيات', 'حدود الخصم'); }
    if (t === 'policy') { const c = {}; $$('.sp').forEach(i => { c[i.dataset.k] = i.type === 'checkbox' ? i.checked : Math.max(0, num(i.value)); }); c.pinMin = Math.max(4, c.pinMin); S.settings.sec = c; logAct('تعديل الصلاحيات', 'سياسة الأمان'); }
    commit(); toast('تم الحفظ'); router();
  };
  if (reset) reset.onclick = () => { if (t === 'mods') S.settings.roleMods = undefined; else S.settings.roleX = undefined; logAct('تعديل الصلاحيات', 'رجوع للافتراضي'); commit(); router(); };
  $$('.su').forEach(b => b.onclick = () => { const u = S.users.find(x => x.id === b.dataset.id); u.lockUntil = 0; u.fails = 0; logAct('فتح حساب', u.name); commit(); toast('تم فتح الحساب'); router(); });
  const pc = $('#sc-pin'); if (pc) pc.onclick = () => pinChangeModal(false);
  const lk = $('#sc-lock'); if (lk) lk.onclick = () => lockScreen();
});
