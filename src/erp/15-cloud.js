/* =====================================================================
   المزامنة السحابية التلقائية (Supabase)
   • كل سجل (مستند، قيد، حركة، صنف…) صف مستقل في جدول records
   • الحفظ ذرّي على السيرفر مع فحص الرولات والمخزون ومنع تكرار الترقيم
   • التحديث اللحظي بين الفروع (Realtime) + العمل بدون اتصال ثم الرفع تلقائياً
   ===================================================================== */
const CLOUD_COLLS = ['branches', 'users', 'accounts', 'items', 'rolls', 'customers', 'suppliers', 'employees', 'docs', 'moves', 'journals', 'assets', 'budgets', 'attendance', 'leaves', 'loans', 'overtime', 'payruns', 'projects', 'leads', 'installs', 'shifts', 'requests', 'commPlans', 'commCycles', 'commLines', 'commPays', 'commAdj', 'targets', 'clearance', 'gatePasses', 'rollSplits', 'crmContacts', 'crmCampaigns', 'crmMerges', 'crmMeasures', 'crmTickets', 'loyaltyAdj', 'counts', 'promos', 'priceLists', 'priceHist', 'priceBatches', 'memos', 'recurJE', 'rfqs', 'assetEvents', 'empContracts', 'eosSettles', 'appraisals', 'progBills', 'stockReqs', 'log'];
const CLOUD_DEL = '__deleted__';
/* الرواتب في سجل مستقل (empPay) لا يقرؤه إلا المالك والمدير العام والمحاسب والموارد البشرية */
const EMP_PRIV = ['salary', 'housing', 'transport', 'otherAllow', 'iban', 'bank', 'idNo', 'gosiNo'];
const isAdminRole = () => ['owner', 'gm'].includes((me() || {}).role);
const canPayData = () => ['owner', 'gm', 'accountant', 'hr'].includes((me() || {}).role);
/* الأرقام السرية في سجل مستقل (userPins) لا يقرؤه إلا صاحبه؛ التحقق من رقم المدير في الخادم */
const USER_PRIV = ['pinHash', 'salt', 'pinAt', 'fails', 'lockUntil'];
const userPub = u => { const o = { ...u }; for (const f of USER_PRIV) delete o[f]; return o; };
const userPriv = u => { const o = { id: u.id }; for (const f of USER_PRIV) if (u[f] !== undefined && u[f] !== '') o[f] = u[f]; return o; };
const empPub = e => { const o = { ...e }; for (const f of EMP_PRIV) delete o[f]; return o; };
const empPriv = e => { const o = { id: e.id, emp: e.id }; for (const f of EMP_PRIV) if (e[f] !== undefined && e[f] !== '') o[f] = e[f]; return o; };
/* التكلفة في سجل خاص (costs) لا يقرؤه إلا المخوّل: السجل العام يصل بدونها، ويكمّلها جهاز المخوّل من الخزنة */
const COST_COLLS = ['items', 'moves', 'docs', 'priceHist', 'counts'];
const ITEM_COST_F = ['cost', 'lastCost', 'priceCost'];
function costMerge(coll, o, v) {
  if (!o || !v) return;
  if (coll === 'items') { for (const f of ITEM_COST_F) if (v[f] !== undefined) o[f] = v[f]; }
  else if (coll === 'moves') { if (v.cost !== undefined) o.cost = v.cost; if (v.val) o.val = v.val; }
  else if (coll === 'priceHist') { if (v.cost !== undefined) o.cost = v.cost; }
  else if (coll === 'docs') { for (const [i, c] of Object.entries(v.lc || {})) if (o.lines && o.lines[+i]) o.lines[+i].cost = c; }
  else if (coll === 'counts') for (const k of ['snap', 'extra']) for (const s of o[k] || []) if (v[k] && v[k][s.key] !== undefined) s.cost = v[k][s.key];
}
/** السجل العام وصل بدون التكلفة: نحتفظ بتكلفته المحلية (من الخزنة) */
function costKeep(coll, prev, data) {
  if (!prev || !data) return data;
  data = { ...data };
  if (coll === 'items') { for (const f of ITEM_COST_F) if (data[f] === undefined && prev[f] !== undefined) data[f] = prev[f]; }
  else if (coll === 'moves') { if (data.cost === undefined && prev.cost !== undefined) data.cost = prev.cost; if (data.val === undefined && prev.val) data.val = prev.val; }
  else if (coll === 'priceHist') { if (data.cost === undefined && prev.cost !== undefined) data.cost = prev.cost; }
  else if (coll === 'docs' && Array.isArray(data.lines) && Array.isArray(prev.lines)) data.lines = data.lines.map((l, i) => l && l.cost === undefined && prev.lines[i] && prev.lines[i].itemId === l.itemId && prev.lines[i].cost !== undefined ? { ...l, cost: prev.lines[i].cost } : l);
  else if (coll === 'counts') for (const k of ['snap', 'extra']) if (Array.isArray(data[k])) { const pm = new Map((prev[k] || []).map(s => [s.key, s.cost])); data[k] = data[k].map(s => s.cost === undefined && pm.get(s.key) !== undefined ? { ...s, cost: pm.get(s.key) } : s); }
  return data;
}
const cloudEmail = u => String(u || '').trim().toLowerCase() + '@tadhamon1st.app';
const idOf = (coll, r) => coll === 'accounts' ? r.code : r.id;
function cloudConfig() {
  try { const c = JSON.parse(localStorage.getItem('t-cloud') || 'null'); if (c && c.url && c.key) return c; } catch (e) { }
  try { if (localStorage.getItem('t-cloud-off') === '1') return null; } catch (e) { }
  return (typeof CLOUD_BUILD !== 'undefined' && CLOUD_BUILD && CLOUD_BUILD.url && CLOUD_BUILD.key) ? CLOUD_BUILD : null;
}
const isNetErr = e => !e || /fetch|network|Failed to|timeout|ECONN|Load failed|offline/i.test(String(e.message || e));
function cloudMsg(e) {
  const m = String((e && (e.message || e.details)) || e || '');
  if (/STOCK/.test(m)) return 'تعارض مخزون مع جهاز آخر: ' + m.replace(/^.*STOCK:\s*/, '');
  if (/duplicate key/.test(m)) return 'تعارض في الترقيم: نفس الرقم استُخدم من جهاز آخر — أعد العملية';
  if (/row-level security|FORBIDDEN/.test(m)) return 'لا تملك صلاحية هذه العملية' + (m.includes('FORBIDDEN:') ? ': ' + m.replace(/^.*FORBIDDEN:\s*/, '') : ' في هذا الفرع');
  if (/IMMUTABLE/.test(m)) return m.replace(/^.*IMMUTABLE:\s*/, '');
  if (/NOT_MEMBER/.test(m)) return 'حسابك غير مفعّل — راجع المالك';
  if (/Invalid login/.test(m)) return 'اسم الدخول أو كلمة المرور غير صحيحة';
  return m;
}

const Cloud = {
  on: false, sb: null, cfg: null, synced: new Map(), costPend: new Map(), busy: false, again: false, status: 'idle', lastSync: null, chan: null, members: [], pendingRefresh: false,
  init() {
    this.cfg = cloudConfig();
    if (!this.cfg) return false;
    if (!window.supabase || !window.supabase.createClient) { console.warn('مكتبة Supabase غير محمّلة'); return false; }
    this.sb = window.supabase.createClient(this.cfg.url, this.cfg.key, { auth: { persistSession: true, autoRefreshToken: true, storageKey: 't-cloud-auth' } });
    this.on = true;
    window.addEventListener('online', () => this.pushSoon());
    setInterval(() => { if (this.status !== 'ok' && SESSION.userId) this.pushSoon(); }, 20000);
    return true;
  },
  key: (coll, id) => coll + '|' + id,
  /* ---------- تحويل الحالة ⇄ صفوف ---------- */
  *rows(st = S) {
    yield { coll: 'meta', id: 'settings', data: st.settings };
    yield { coll: 'meta', id: 'seq', data: st.seq };
    for (const c of CLOUD_COLLS) for (const r of st[c] || []) { if (!idOf(c, r)) r.id = uid(); yield { coll: c, id: idOf(c, r), data: c === 'employees' ? empPub(r) : c === 'users' ? userPub(r) : r }; }
    if (canPayData()) for (const e of st.employees || []) yield { coll: 'empPay', id: e.id, data: empPriv(e) };
    for (const u of st.users || []) if (u.pinHash && (u.id === SESSION.userId || isAdminRole())) yield { coll: 'userPins', id: u.id, data: userPriv(u) };
  },
  place(st, coll, id, data) {
    if (coll === 'meta') {
      if (id === 'settings') st.settings = Object.assign(emptyState().settings, data);
      else if (id === 'seq') for (const [k, v] of Object.entries(data || {})) st.seq[k] = Math.max(st.seq[k] || 0, num(v));
      return;
    }
    if (coll === 'userPins') { const u = (st.users || []).find(x => x.id === id); if (u && data && !data._deleted) for (const f of USER_PRIV) { if (data[f] !== undefined) u[f] = data[f]; } return; }
    if (coll === 'costs') {   // سجل الخزنة: «النوع:المعرف»
      if (!data || data._deleted) return;   // الخادم لا يرسلها إلا للمخوّل بالتكلفة
      const p = id.indexOf(':'), c = id.slice(0, p), rid = id.slice(p + 1), o = (st[c] || []).find(x => idOf(c, x) === rid);
      if (o) costMerge(c, o, data); else this.costPend.set(id, data);
      return;
    }
    if (coll === 'empPay') { if (!canPayData()) return; const e = (st.employees || []).find(x => x.id === id); if (e && data && !data._deleted) { for (const f of EMP_PRIV) delete e[f]; for (const f of EMP_PRIV) if (data[f] !== undefined) e[f] = data[f]; } return; }
    const arr = st[coll]; if (!Array.isArray(arr)) return;
    const i = arr.findIndex(x => idOf(coll, x) === id);
    if (coll === 'users' && i >= 0 && data && !data._deleted) { data = userPub(data); for (const f of USER_PRIV) if (arr[i][f] !== undefined) data[f] = arr[i][f]; }
    if (coll === 'employees' && data && !canPayData()) data = empPub(data);   // حماية إضافية: من لا يملك صلاحية الرواتب لا يحفظها محلياً
    if (coll === 'employees' && i >= 0 && data && !data._deleted && canPayData()) { data = { ...data }; for (const f of EMP_PRIV) if (data[f] === undefined && arr[i][f] !== undefined) data[f] = arr[i][f]; }
    if (data && data._deleted) { if (i >= 0) arr.splice(i, 1); return; }
    if (COST_COLLS.includes(coll)) {
      if (i >= 0) data = costKeep(coll, arr[i], data);
      const pk = coll + ':' + id; if (this.costPend.has(pk)) { data = { ...data }; costMerge(coll, data, this.costPend.get(pk)); this.costPend.delete(pk); }
    }
    if (i >= 0) arr[i] = data; else arr.push(data);
    if (data && data.no && /^(docs|journals|requests)$/.test(coll)) { const m = String(data.no).match(/^(.*)-(\d+)$/); if (m) st.seq[m[1]] = Math.max(st.seq[m[1]] || 0, +m[2]); }
  },
  localJson(coll, id) {
    if (coll === 'meta') return JSON.stringify(id === 'settings' ? S.settings : S.seq);
    if (coll === 'empPay') { const e = S.employees.find(x => x.id === id); return e && canPayData() ? JSON.stringify(empPriv(e)) : undefined; }
    if (coll === 'employees') { const e = S.employees.find(x => x.id === id); return e ? JSON.stringify(empPub(e)) : undefined; }
    if (coll === 'users') { const u = S.users.find(x => x.id === id); return u ? JSON.stringify(userPub(u)) : undefined; }
    if (coll === 'userPins') { const u = S.users.find(x => x.id === id); return u && u.pinHash ? JSON.stringify(userPriv(u)) : undefined; }
    const r = (S[coll] || []).find(x => idOf(coll, x) === id); return r ? JSON.stringify(r) : undefined;
  },
  diff() {
    const out = [], seen = new Set();
    for (const r of this.rows()) {
      const k = this.key(r.coll, r.id); seen.add(k);
      const j = JSON.stringify(r.data); if (this.synced.get(k) !== j) out.push({ ...r, json: j });
    }
    // سجلات حُذفت محلياً (مسودة محذوفة، حضور مستبدل…) ← سجل محذوف منطقياً على السيرفر
    for (const [k, prev] of this.synced) {
      if (seen.has(k) || prev === CLOUD_DEL) continue;
      const [coll, id] = [k.slice(0, k.indexOf('|')), k.slice(k.indexOf('|') + 1)];
      if (coll === 'meta' || coll === 'moves' || coll === 'journals' || coll === 'log' || coll === 'userPins' || coll === 'costs') continue;
      const data = { ...JSON.parse(prev), _deleted: true };
      out.push({ coll, id, data, json: CLOUD_DEL });
    }
    return out;
  },
  /* ---------- السحب ---------- */
  async pull() {
    const rows = [];
    for (let from = 0; ; from += 1000) {
      const { data, error } = await this.sb.from('records').select('coll,id,data').not('coll', 'in', '(versions,approvals)').is('data->>_deleted', null).order('coll').order('id').range(from, from + 999);
      if (error) throw error;
      rows.push(...data); if (data.length < 1000) break;
    }
    const st = emptyState(); this.synced = new Map();
    const byColl = groupBy(rows, r => r.coll);
    for (const r of byColl.meta || []) { this.place(st, 'meta', r.id, r.data); this.synced.set(this.key('meta', r.id), JSON.stringify(r.id === 'settings' ? st.settings : st.seq)); }
    for (const c of CLOUD_COLLS) for (const r of byColl[c] || []) {
      if (r.data && r.data._deleted) { this.synced.set(this.key(c, r.id), CLOUD_DEL); continue; }
      st[c].push(c === 'employees' ? empPub(r.data) : c === 'users' ? userPub(r.data) : r.data); this.synced.set(this.key(c, r.id), JSON.stringify(c === 'employees' ? empPub(r.data) : c === 'users' ? userPub(r.data) : r.data));
      if (r.data.no && /^(docs|journals|requests)$/.test(c)) { const m = String(r.data.no).match(/^(.*)-(\d+)$/); if (m) st.seq[m[1]] = Math.max(st.seq[m[1]] || 0, +m[2]); }
    }
    for (const r of byColl.userPins || []) { if (r.data && r.data._deleted) continue; this.place(st, 'userPins', r.id, r.data); this.synced.set(this.key('userPins', r.id), JSON.stringify(userPriv({ ...r.data, id: r.id }))); }
    for (const r of byColl.empPay || []) { if (r.data && r.data._deleted) { this.synced.set(this.key('empPay', r.id), CLOUD_DEL); continue; } this.place(st, 'empPay', r.id, r.data); this.synced.set(this.key('empPay', r.id), JSON.stringify(r.data)); }
    for (const r of byColl.costs || []) {   // تكلفة الأصناف والحركات والمستندات للمخوّل فقط
      const p = r.id.indexOf(':'), c = r.id.slice(0, p), rid = r.id.slice(p + 1), o = (st[c] || []).find(x => idOf(c, x) === rid);
      if (o && COST_COLLS.includes(c)) { costMerge(c, o, r.data); this.synced.set(this.key(c, rid), JSON.stringify(o)); }
    }
    for (const c of ['journals', 'moves', 'log']) st[c].sort(by(x => x.at || ''));
    st.accounts.sort(by(a => a.code));
    return { st, count: rows.length };
  },
  /* ---------- الرفع ---------- */
  pushSoon: debounce(function () { Cloud.push(); }, 400),
  async push() {
    if (!this.on || !SESSION.userId) return;
    if (this.busy) { this.again = true; return; }
    this.busy = true;
    try {
      const rows = this.diff();
      if (!rows.length) { this.setStatus('ok'); return; }
      this.setStatus('sync', rows.length);
      const CH = 2000;   // دفعة واحدة ذرّية لأي عملية عادية (حتى 2000 سجل) — لا حفظ جزئي
      for (let i = 0; i < rows.length; i += CH) {
        const chunk = rows.slice(i, i + CH);
        const { error } = await this.sb.rpc('commit_records', { p_rows: chunk.map(r => ({ coll: r.coll, id: r.id, data: r.data })) });
        if (error) {
          if (isNetErr(error)) { this.setStatus('offline', rows.length - i); this.persistDirty(); return; }
          this.rollback(chunk);
          toast('لم تُحفظ العملية في السحابة وتم التراجع عنها:\n' + cloudMsg(error), 'err');
          logAct('رفض السحابة', cloudMsg(error));
          this.setStatus('error'); this.refresh(true);
          continue;
        }
        for (const r of chunk) this.synced.set(this.key(r.coll, r.id), r.json);
      }
      this.lastSync = new Date(); this.persistDirty();
      if (this.status !== 'error') this.setStatus('ok');
    } catch (e) {
      if (isNetErr(e)) { this.setStatus('offline'); this.persistDirty(); } else { console.error(e); this.setStatus('error'); }
    } finally {
      this.busy = false;
      if (this.again) { this.again = false; this.pushSoon(); }
    }
  },
  async flush() { this.pushSoon.cancel ? this.pushSoon.cancel() : 0; await this.push(); while (this.busy) await new Promise(r => setTimeout(r, 100)); },
  /** التراجع المحلي عن دفعة رفضها السيرفر (يرجع آخر نسخة مؤكدة) */
  rollback(chunk) {
    for (const r of chunk) {
      const prev = this.synced.get(this.key(r.coll, r.id));
      if (r.coll === 'meta') { if (prev) { if (r.id === 'settings') S.settings = JSON.parse(prev); else S.seq = JSON.parse(prev); } continue; }
      if (r.coll === 'empPay') { if (prev && prev !== CLOUD_DEL) this.place(S, 'empPay', r.id, JSON.parse(prev)); continue; }
      if (r.coll === 'userPins') { if (prev && prev !== CLOUD_DEL) this.place(S, 'userPins', r.id, JSON.parse(prev)); continue; }
      const arr = S[r.coll], i = arr.findIndex(x => idOf(r.coll, x) === r.id);
      if (prev && prev !== CLOUD_DEL) { const obj = JSON.parse(prev); if (r.coll === 'employees' && i >= 0) for (const f of EMP_PRIV) if (arr[i][f] !== undefined) obj[f] = arr[i][f]; if (i >= 0) arr[i] = obj; else arr.push(obj); }
      else if (i >= 0) arr.splice(i, 1);
    }
    saveSoon();
  },
  persistDirty() { S._dirty = this.diff().map(r => this.key(r.coll, r.id)); S._cloudUser = SESSION.userId; saveSoon(); },
  /* ---------- اللحظي ---------- */
  subscribe() {
    if (this.chan) this.sb.removeChannel(this.chan);
    this.chan = this.sb.channel('records-' + uid())
      .on('postgres_changes', { event: '*', schema: 'public', table: 'records' }, p => this.onRemote(p.new))
      .subscribe(st => { if (st === 'SUBSCRIBED') this.setStatus(this.status === 'idle' ? 'ok' : this.status); });
  },
  onRemote(row) {
    if (!row || !row.coll) return;
    if (row.coll === 'empPay' && !canPayData()) return;
    if (row.coll === 'costs') {
      const p = row.id.indexOf(':'), c = row.id.slice(0, p), rid = row.id.slice(p + 1), ck = this.key(c, rid), before = this.localJson(c, rid);
      const clean = before !== undefined && before === this.synced.get(ck);
      this.place(S, 'costs', row.id, row.data);
      if (clean) this.synced.set(ck, this.localJson(c, rid));
      saveSoon(); this.refresh(); return;
    }
    const k = this.key(row.coll, row.id), json = row.data && row.data._deleted ? CLOUD_DEL : JSON.stringify(row.data);
    const local = this.localJson(row.coll, row.id), base = this.synced.get(k);
    if (local !== undefined && local !== base && local !== json) { this.synced.set(k, json); return; } // تعديل محلي لم يُرفع بعد: يفوز المحلي
    this.place(S, row.coll, row.id, row.data);
    this.synced.set(k, row.coll === 'meta' || (COST_COLLS.includes(row.coll) && json !== CLOUD_DEL) ? this.localJson(row.coll, row.id) : json);
    saveSoon(); this.refresh();
  },
  refresh: debounce(function (force) {
    const h = location.hash, ae = document.activeElement;
    const busyUi = $('.modal-ov') || $('.viewer') || (ae && ae.closest && ae.closest('#view') && /INPUT|SELECT|TEXTAREA/.test(ae.tagName)) || /^#\/(doc|form|pos|stocktake|attendance|settings)/.test(h);
    if (busyUi && !force) { Cloud.pendingRefresh = true; Cloud.setStatus(Cloud.status); return; }
    Cloud.pendingRefresh = false; const y = window.scrollY; router(); setTimeout(() => window.scrollTo(0, y), 0);
  }, 700),
  setStatus(s, n) {
    this.status = s; const el = $('#cloud-st'); if (!el) return;
    const t = { ok: '☁ متزامن', sync: '⟳ جاري الحفظ' + (n ? ' (' + n + ')' : ''), offline: '⚠ بدون اتصال — يُرفع تلقائياً' + (n ? ' (' + n + ')' : ''), error: '✖ عملية مرفوضة', idle: '☁' }[s] || s;
    el.className = 'cloud-st ' + s; el.textContent = t + (this.pendingRefresh ? ' · تحديثات جديدة ↻' : '');
    el.title = this.lastSync ? 'آخر مزامنة ' + this.lastSync.toLocaleTimeString('ar-SA') : '';
    el.onclick = () => { if (this.pendingRefresh) { this.refresh(true); } else this.push(); };
  },
  /* ---------- الدخول ---------- */
  async boot() {
    document.body.innerHTML = `<div class="login"><div class="login-card"><img src="${LOGO}" class="login-logo" alt=""><p>جاري الاتصال بالسحابة…</p></div></div>`;
    const cache = await Store.load();
    let session = null;
    try { session = (await this.sb.auth.getSession()).data.session; } catch (e) { }
    if (!session) return this.loginScreen();
    await this.start(cache);
  },
  async start(cache) {
    try {
      const { st } = await this.pull();
      S = st; seedBase();
      if (cache && Array.isArray(cache._dirty) && cache._dirty.length) {   // عمليات تمت بدون اتصال
        for (const k of cache._dirty) { const i = k.indexOf('|'), coll = k.slice(0, i), id = k.slice(i + 1); if (coll === 'meta') continue; if (coll === 'userPins') { const cu = (cache.users || []).find(x => x.id === id); if (cu && cu.pinHash) this.place(S, 'userPins', id, userPriv(cu)); continue; } if (coll === 'empPay') { const ce = (cache.employees || []).find(x => x.id === id); if (ce) this.place(S, 'empPay', id, empPriv(ce)); continue; } const r = (cache[coll] || []).find(x => idOf(coll, x) === id); if (r) this.place(S, coll, id, r); }
      }
      const { data: who, error } = await this.sb.rpc('whoami');
      if (error) throw error;
      if (!who || !who.app_user_id || !S.users.some(u => u.id === who.app_user_id)) { await this.sb.auth.signOut(); toast('حساب الدخول غير مربوط بمستخدم نشط — راجع المالك', 'err'); return this.loginScreen(); }
      SESSION.userId = who.app_user_id; sessionStorage.setItem('t-user', who.app_user_id);
      ensureCoaAccounts();
      await Store.save(S); this.subscribe();
      renderShell(); router(); this.setStatus('ok'); this.pushSoon();
      logAct('تسجيل دخول (سحابي)'); commit();
    } catch (e) {
      console.error(e);
      if (isNetErr(e) && cache && cache._cloudUser) {
        S = Object.assign(emptyState(), cache); SESSION.userId = cache._cloudUser;
        rebuildSyncedFromCache(cache); renderShell(); router(); this.setStatus('offline', (cache._dirty || []).length);
        toast('بدون اتصال — تعمل على النسخة المحلية، وكل العمليات تُرفع تلقائياً أول ما يرجع النت', 'warn');
      } else { toast('تعذّر الاتصال بالسحابة: ' + cloudMsg(e), 'err'); this.loginScreen(); }
    }
  },
  async loginScreen() {
    document.body.className = '';
    let init = true, needCode = false;
    try { const { data } = await this.sb.rpc('cloud_status'); init = !!(data && data.initialized); needCode = !!(data && data.code); }
    catch (e) { }
    const st = S && S.settings ? S.settings : emptyState().settings;
    document.body.innerHTML = `<div class="login"><div class="login-card">
      <img src="${LOGO}" alt="الشعار" class="login-logo"><h1>${esc(st.company)}</h1><h2>${esc(st.branchLine)}</h2>
      <p class="badge ok">☁ متصل بالسحابة — كل الفروع على نفس البيانات</p>
      ${init ? `${fld('اسم الدخول', '<input id="c-u" autocomplete="username" dir="ltr">')}${fld('كلمة المرور', '<input id="c-p" type="password" autocomplete="current-password" dir="ltr">')}<button class="btn primary block" id="c-go">دخول</button>`
        : `<p class="muted">أول تشغيل على السحابة: أنشئ حساب المالك. هذا الحساب يدير المستخدمين والصلاحيات.</p>
        ${fld('اسم المالك', '<input id="c-n" value="أبو علي">')}${fld('اسم الدخول (حروف إنجليزية وأرقام، مثل owner)', '<input id="c-u" dir="ltr" placeholder="owner" autocapitalize="off" spellcheck="false">')}${fld('كلمة المرور للدخول (8 أحرف أو أكثر) — غير الرقم السري', '<input id="c-p" type="password" dir="ltr" autocomplete="new-password"><small class="muted" id="c-pn">0 / 8</small>')}
        ${fld('الرقم السري للتوقيع والاعتماد (4 أرقام أو أكثر)', '<input id="c-pin" type="password" inputmode="numeric" autocomplete="off">')}${needCode ? fld('رمز التهيئة (لمرة وحدة)', '<input id="c-code" dir="ltr" autocomplete="off">') : ''}<p class="badge bad" id="c-err" hidden></p><button class="btn primary block" id="c-boot">إنشاء المالك والدخول</button>`}
      <p class="small"><a href="#" id="c-off">فصل الربط بالسحابة والعمل محلياً</a></p></div></div>`;
    const go = async () => {
      const b = $('#c-go') || $('#c-boot'); b.disabled = true;
      try {
        const u = normPin($('#c-u').value).trim(), p = $('#c-p').value;
        if (!init) {
          if (!/^[A-Za-z0-9._-]{3,30}$/.test(u)) throw new Error('اسم الدخول لازم يكون بالحروف الإنجليزية أو الأرقام (3 أحرف أو أكثر، بدون مسافات) مثل owner');
          if (p.length < 8) throw new Error('كلمة المرور للدخول لازم 8 أحرف أو أكثر (كتبت ' + p.length + '). هذي غير الرقم السري');
          const pin = $('#c-pin').value; if (!pinOk(pin)) throw new Error(pinRule());
          if (needCode && !(($('#c-code') || {}).value || '').trim()) throw new Error('اكتب رمز التهيئة');
          const owner = { id: uid(), name: $('#c-n').value.trim() || 'المالك', username: u, role: 'owner', branches: [], approvalRoles: [], allowedForms: [], active: true };
          await setPin(owner, pin);
          const { error } = await this.sb.rpc('bootstrap_owner', { p_username: u, p_password: p, p_user: owner, p_code: (($('#c-code') || {}).value || '').trim().toUpperCase() || null }); if (error) throw error;
        }
        const { error } = await this.sb.auth.signInWithPassword({ email: cloudEmail(u), password: p }); if (error) throw error;
        const cache = await Store.load();
        homeHash();   // كل مستخدم يبدأ من الرئيسية لا من صفحة اللي قبله
        await this.start(cache);
        if (!init) await this.offerUpload(cache);
      } catch (e) { b.disabled = false; const m = cloudMsg(e); toast(m, 'err'); const er = $('#c-err'); if (er) { er.textContent = m; er.hidden = false; } }
    };
    ($('#c-go') || $('#c-boot')).onclick = go;
    const pn = $('#c-pn'); if (pn) $('#c-p').oninput = () => { const n = $('#c-p').value.length; pn.textContent = n + ' / 8' + (n >= 8 ? ' ✔' : ''); }; $('#c-p').onkeydown = e => { if (e.key === 'Enter' && init) go(); };
    $('#c-off').onclick = async e => { e.preventDefault(); if (await confirmBox('فصل الربط؟ يرجع النظام للعمل المحلي على هذا الجهاز فقط.')) { localStorage.removeItem('t-cloud'); localStorage.setItem('t-cloud-off', '1'); location.reload(); } };
  },
  /** بعد إنشاء المالك: رفع بيانات الجهاز الحالية (إن وُجدت) */
  async offerUpload(cache) {
    const has = cache && ((cache.docs || []).length || (cache.items || []).length || (cache.customers || []).filter(c => !c.cash).length);
    if (!has) { commit(); return; }
    if (!(await confirmBox('لقيت بيانات محلية على هذا الجهاز (' + (cache.docs || []).length + ' مستند، ' + (cache.items || []).length + ' صنف). ترفعها للسحابة؟\n(المستخدمون القدامى ما يُرفعون — أضفهم من الإعدادات)', 'نعم ارفعها'))) { commit(); return; }
    const owner = me();
    const keep = { users: S.users, settings: S.settings };
    for (const c of CLOUD_COLLS) if (c !== 'users') S[c] = (cache[c] || []).slice();
    S.settings = Object.assign({}, cache.settings || keep.settings); S.seq = Object.assign({}, cache.seq || {}); S.users = keep.users; S.demo = false;
    seedBase(); SESSION.userId = owner.id;
    toast('جاري رفع البيانات…'); await this.flush();
    toast(this.status === 'ok' ? 'تم رفع البيانات للسحابة ✔' : 'بعض البيانات لم تُرفع بعد — يكمل تلقائياً', this.status === 'ok' ? 'ok' : 'warn');
    router();
  },
  async signOut() { try { if (this.chan) this.sb.removeChannel(this.chan); await this.flush(); await this.sb.auth.signOut(); } catch (e) { } SESSION.userId = null; sessionStorage.removeItem('t-user'); homeHash(); this.loginScreen(); },
  async loadMembers() { if (!this.on) return []; const { data, error } = await this.sb.rpc('admin_members'); this.members = error ? [] : data || []; return this.members; },
  async rpc(name, args) { const { data, error } = await this.sb.rpc(name, args); if (error) throw new Error(cloudMsg(error)); return data; }
};
function rebuildSyncedFromCache(cache) {
  Cloud.synced = new Map(); const dirty = new Set(cache._dirty || []);
  for (const r of Cloud.rows(S)) { const k = Cloud.key(r.coll, r.id); if (!dirty.has(k)) Cloud.synced.set(k, JSON.stringify(r.data)); }
}

/* ---------- إعدادات السحابة ---------- */
function cloudTab(B) {
  if (!Cloud.on) {
    const bc = (typeof CLOUD_BUILD !== 'undefined' && CLOUD_BUILD && CLOUD_BUILD.url && CLOUD_BUILD.key) ? CLOUD_BUILD : null;
    B.innerHTML = `<h3>الربط بالسحابة (Supabase)</h3>
      <p>الربط يخلّي كل الفروع والأجهزة على نفس البيانات لحظياً، مع منع بيع نفس الرول مرتين ومنع تكرار الترقيم، والعمل بدون نت ثم الرفع تلقائياً.</p>
      ${bc ? `<div class="card" style="border:2px solid var(--g);text-align:center;margin:10px 0"><p><b>هذا الجهاز يعمل محلياً.</b> اضغط الزر عشان يرتبط بسحابة الشركة، ثم ادخل باسم الدخول وكلمة المرور.</p><button class="btn primary" id="cl-build">☁ ربط بسحابة الشركة</button></div>
      <details><summary class="small muted">ربط بمشروع آخر (للمتخصصين فقط)</summary>` : ''}
      <ol class="small"><li>افتح مشروعك في Supabase ← <b>SQL Editor</b> ← الصق ملف الإعداد (زر التنزيل تحت) واضغط Run.</li>
      <li>من <b>Project Settings ← API</b> انسخ <b>Project URL</b> و<b>anon public key</b> والصقهم هنا.</li>
      <li>اضغط «ربط» — يطلب منك إنشاء حساب المالك، ثم يعرض رفع بيانات هذا الجهاز للسحابة.</li></ol>
      <button class="btn" id="cl-sql">⬇ تنزيل ملف إعداد قاعدة البيانات (SQL)</button>
      <div class="form-grid" style="margin-top:12px">${fld('Project URL', '<input id="cl-url" dir="ltr" placeholder="https://xxxx.supabase.co">')}${fld('anon public key', '<input id="cl-key" dir="ltr" placeholder="eyJhbGci...">')}</div>
      <button class="btn primary" id="cl-go">ربط</button>
      <p class="muted small">مفتاح anon عام بطبيعته؛ الحماية من صلاحيات الصفوف (RLS) في قاعدة البيانات. لا تضع أبداً المفتاح السري (service_role أو sb_secret_…) هنا.</p>${bc ? '</details>' : ''}`;
    if (bc) $('#cl-build').onclick = async () => { await Store.save(S); localStorage.removeItem('t-cloud'); localStorage.removeItem('t-cloud-off'); location.hash = '#/home'; location.reload(); };
    $('#cl-sql').onclick = () => downloadFile('tadhamon-supabase-setup.sql', CLOUD_SQL, 'text/plain');
    $('#cl-go').onclick = async () => {
      const url = $('#cl-url').value.trim().replace(/\/+$/, ''), key = $('#cl-key').value.trim();
      if (!/^https:\/\/[a-z0-9-]+\.supabase\.co$/.test(url)) return toast('الرابط لازم يكون بالشكل https://xxxx.supabase.co', 'err');
      let jwt = ''; try { jwt = atob((key.split('.')[1] || '').replace(/-/g, '+').replace(/_/g, '/')); } catch (e) { }
      if (key.length < 40 || /^sb_secret_/i.test(key) || /service_role/.test(jwt) || !(/^sb_publishable_/.test(key) || /"role":"anon"/.test(jwt))) return toast('استخدم المفتاح العام فقط (anon public أو sb_publishable_…) — لا تضع المفتاح السري أبداً', 'err');
      await Store.save(S); localStorage.setItem('t-cloud', JSON.stringify({ url, key })); localStorage.removeItem('t-cloud-off'); location.hash = '#/home'; location.reload();
    };
    return;
  }
  const pend = Cloud.diff().length;
  B.innerHTML = `<h3>☁ متصل بالسحابة</h3>${kpis([{ t: 'الحالة', v: { ok: 'متزامن', sync: 'جاري الحفظ', offline: 'بدون اتصال', error: 'آخر عملية مرفوضة', idle: '—' }[Cloud.status] || Cloud.status, cls: Cloud.status === 'ok' ? 'ok' : 'warn' }, { t: 'غير مرفوع', v: pend }, { t: 'آخر مزامنة', v: Cloud.lastSync ? Cloud.lastSync.toLocaleTimeString('ar-SA') : '—' }, { t: 'السجلات', v: Cloud.synced.size }])}
    <p class="small muted" dir="ltr">${esc(Cloud.cfg.url)}</p>
    <div class="toolbar"><button class="btn primary" id="cl-now">مزامنة الآن</button><button class="btn" id="cl-reload">إعادة تحميل من السحابة</button><button class="btn" id="cl-sql">⬇ ملف إعداد قاعدة البيانات</button>${isOwner() ? '<button class="btn danger" id="cl-off">فصل هذا الجهاز عن السحابة</button>' : ''}</div>
    <p class="small">النسخ الاحتياطي على السحابة من لوحة Supabase (Database ← Backups). زر «تنزيل نسخة احتياطية» في الإعدادات ما زال يعمل كنسخة إضافية.</p>
    ${isAdminRole() ? `<h3 style="margin-top:16px">النسخ السابقة للسجلات</h3><p class="small muted">إذا عدّل موظف سجلاً كان آخر من عدّله موظف آخر، يحفظ الخادم النسخة السابقة هنا (آخر 30 يوم) — ما يضيع شيء.</p>
    <div class="toolbar"><button class="btn" id="cl-ver">عرض النسخ السابقة</button>${isOwner() ? '<button class="btn" id="cl-arch">أرشفة المحذوفات الأقدم من 30 يوم</button>' : ''}</div><div id="cl-verlist"></div>` : ''}`;
  $('#cl-now').onclick = async () => { await Cloud.flush(); ROUTES.settings(); };
  const vb = $('#cl-ver'); if (vb) vb.onclick = async () => {
    const { data, error } = await Cloud.sb.from('records').select('id,data,updated_at').eq('coll', 'versions').order('updated_at', { ascending: false }).limit(200);
    if (error) return toast(cloudMsg(error), 'err');
    if (!(Cloud.members || []).length) await Cloud.loadMembers();
    const uName = id => (S.users.find(x => x.id === id) || {}).name || '—';
    const rows = (data || []).map(r => r.data);
    $('#cl-verlist').innerHTML = rows.length ? `<table class="tbl"><thead><tr><th>السجل</th><th>النسخة السابقة من</th><th>استُبدلت بواسطة</th><th>الوقت</th><th></th></tr></thead><tbody>${rows.map((v, i) => `<tr><td>${esc(v.coll)} · ${esc((v.data && (v.data.name || v.data.no)) || v.recId)}</td><td>${esc(uName(v.prevBy))}</td><td>${esc(uName(v.by))}</td><td>${esc(String(v.at || '').slice(0, 16).replace('T', ' '))}</td><td>${CLOUD_COLLS.includes(v.coll) && v.coll !== 'users' ? `<button class="btn sm" data-vr="${i}">استرجاع</button>` : ''}</td></tr>`).join('')}</tbody></table>` : '<p class="muted">لا توجد نسخ سابقة.</p>';
    for (const b of document.querySelectorAll('[data-vr]')) b.onclick = async () => { const v = rows[+b.dataset.vr]; if (!(await confirmBox('استرجاع هذه النسخة بدل الحالية؟ (تُحفظ الحالية كنسخة سابقة)'))) return; Cloud.place(S, v.coll, v.recId, JSON.parse(JSON.stringify(v.data))); logAct('استرجاع نسخة سابقة', v.coll + ' ' + v.recId); commit(); toast('تم الاسترجاع'); };
  };
  const ab = $('#cl-arch'); if (ab) ab.onclick = async () => { if (!(await confirmBox('نقل السجلات المحذوفة الأقدم من 30 يوم إلى الأرشيف الاحتياطي؟ (لا تُحذف نهائياً)'))) return; const n = await Cloud.rpc('admin_archive_deleted', { p_days: 30 }); toast('تمت أرشفة ' + n + ' سجل محذوف'); };
  $('#cl-reload').onclick = async () => { await Cloud.flush(); await Cloud.start(await Store.load()); go('#/settings?tab=cloud'); };
  $('#cl-sql').onclick = () => downloadFile('tadhamon-supabase-setup.sql', CLOUD_SQL, 'text/plain');
  const off = $('#cl-off'); if (off) off.onclick = async () => { if (!(await confirmBox('فصل الجهاز؟ البيانات تبقى على السحابة، وهذا الجهاز يرجع للعمل المحلي.'))) return; await Cloud.flush(); await Cloud.sb.auth.signOut(); localStorage.removeItem('t-cloud'); localStorage.setItem('t-cloud-off', '1'); location.reload(); };
}
