/* =====================================================================
   مركز التقارير المفضلة — لكل مستخدم
   - ⭐ نجمة بجانب أي تقرير (في مركز التقارير، تبويب تقارير كل نظام، شاشة التقرير)
   - الإعدادات المحفوظة بالفلاتر (rpSaveFav) جزء من المفضلة نفسها (u.repFavs)
   - مجلدات يحددها المستخدم، تثبيت في الرئيسية، آخر ما فتحت، الأكثر استخداماً
   - زر ⭐ في الشريط العلوي بكل صفحة
   - يختفي أي تقرير تنسحب صلاحيته تلقائياً (الفلترة على visibleReports)
   ===================================================================== */
const FAV_FOLDERS0 = ['يومي', 'نهاية الشهر'];
const favReps = () => { try { return visibleReports(); } catch { return []; } };
const favRepOf = id => favReps().find(r => r.id === id);
const favList = () => rpFavs().filter(f => favRepOf(f.r));
const favIds = () => [...new Set(favList().map(f => f.r))];
const favIs = id => rpFavs().some(f => f.r === id);
const favUse = () => { const u = me(); return (u && u.repUse && typeof u.repUse === 'object') ? u.repUse : {}; };
const favRecent = () => { const u = me(); return (u && Array.isArray(u.repRecent) ? u.repRecent : []).filter(x => favRepOf(x.r)); };
const favFolders = () => { const u = me(); const fs = u && Array.isArray(u.repFolders) ? u.repFolders : FAV_FOLDERS0; return [...new Set([...fs, ...favList().map(f => f.folder).filter(Boolean)])]; };
const favQ = f => { const p = new URLSearchParams(f.q || ''); if (!p.get('r')) p.set('r', f.r); return p.toString(); };
/** ملخص الفلاتر المحفوظة كشارات */
function favChips(f) {
  const p = new URLSearchParams(f.q || ''), out = [];
  if (p.get('from') || p.get('to')) out.push((p.get('from') || '…') + ' ← ' + (p.get('to') || 'اليوم'));
  if (p.get('b')) out.push(sysSafe(() => branchName(p.get('b'))));
  const n = [...p.keys()].filter(k => !['r', 'from', 'to', 'b'].includes(k) && p.get(k)).length; if (n) out.push('+' + n + ' فلاتر');
  return out.length ? out : ['الفترة الافتراضية'];
}
/** تسجيل فتح تقرير: آخر ما فتحت + عدّاد الاستخدام (فتح متكرر لنفس التقرير بفلاتر مختلفة لا يُعدّ) */
function favTrack(rep) {
  const u = me(); if (!u || !rep) return;
  const p = new URLSearchParams(CUR.q); p.delete('sk'); p.delete('sd');
  const rec = Array.isArray(u.repRecent) ? u.repRecent : [], same = rec[0] && rec[0].r === rep.id;
  u.repRecent = [{ r: rep.id, q: p.toString(), at: new Date().toISOString() }, ...rec.filter(x => x.r !== rep.id)].slice(0, 12);
  if (!same) { u.repUse = { ...favUse(), [rep.id]: (favUse()[rep.id] || 0) + 1 }; }
  commit();
}
function favAdd(id, extra = {}) {
  const u = me(), r = favRepOf(id); if (!u || !r) return;
  u.repFavs = [...rpFavs(), { id: uid(), r: id, q: 'r=' + id, name: r.t, at: today(), star: true, folder: '', ...extra }].slice(-60);
  logAct('إضافة تقرير للمفضلة', r.t, id); commit();
}
async function favToggle(id) {
  const u = me(); if (!u) return false;
  const mine = rpFavs().filter(f => f.r === id);
  if (!mine.length) { favAdd(id); toast('أُضيف للمفضلة ⭐'); return true; }
  if (mine.length > 1 && !(await confirmBox('هذا التقرير له ' + mine.length + ' إعدادات محفوظة في المفضلة. إزالتها كلها؟'))) return true;
  u.repFavs = rpFavs().filter(f => f.r !== id); logAct('إزالة تقرير من المفضلة', (favRepOf(id) || {}).t || id, id); commit(); toast('أُزيل من المفضلة'); return false;
}
const favStarBtn = id => `<button type="button" class="fav-st ${favIs(id) ? 'on' : ''}" data-star="${esc(id)}" title="${favIs(id) ? 'إزالة من المفضلة' : 'إضافة للمفضلة'}">${favIs(id) ? '★' : '☆'}</button>`;
function favBindStars(root) {
  $$('[data-star]', root || document).forEach(b => b.onclick = async e => {
    e.preventDefault(); e.stopPropagation();
    const on = await favToggle(b.dataset.star);
    $$(`[data-star="${b.dataset.star}"]`).forEach(x => { x.classList.toggle('on', on); x.textContent = on ? '★' : '☆'; x.title = on ? 'إزالة من المفضلة' : 'إضافة للمفضلة'; });
  });
}
function favMove(id, d) {
  const u = me(), L = rpFavs().slice(), i = L.findIndex(f => f.id === id), j = i + d;
  if (i < 0 || j < 0 || j >= L.length) return; [L[i], L[j]] = [L[j], L[i]]; u.repFavs = L; commit();
}
async function favEdit(f) {
  const fs = favFolders();
  const r = await editModal('تعديل المفضلة', [
    { k: 'name', t: 'الاسم', req: 1 }, { k: 'folder', t: 'المجلد (اكتب اسماً جديداً لإنشائه)', list: 'fav-fl' }, { k: 'home', t: 'تثبيت في الرئيسية', type: 'checkbox' }
  ], { ...f }, { pre: `<datalist id="fav-fl">${fs.map(x => `<option value="${esc(x)}">`).join('')}</datalist>` });
  if (!r) return;
  const u = me(); u.repFavs = rpFavs().map(x => x.id === f.id ? { ...x, name: String(r.name).slice(0, 80), folder: String(r.folder || '').trim().slice(0, 30), home: !!r.home } : x);
  if (r.folder && !fs.includes(r.folder)) u.repFolders = [...fs, String(r.folder).trim().slice(0, 30)];
  commit();
}

route('favs', () => {
  setTitle('مركز التقارير المفضلة');
  const reps = favReps(); if (!reps.length) { view().innerHTML = `<div class="card"><h3>لا تملك صلاحية</h3><p>لا توجد تقارير متاحة لحسابك.</p></div>`; return; }
  const F = CUR.q.get('f') || '', favs = favList(), fs = favFolders(), use = favUse(), rec = favRecent();
  const shown = favs.filter(f => !F || (F === '-' ? !f.folder : f.folder === F));
  const byF = {}; for (const f of shown) (byF[f.folder || ''] || (byF[f.folder || ''] = [])).push(f);
  const card = f => { const r = favRepOf(f.r); return `<div class="fav-card ${f.home ? 'home' : ''}"><a class="fav-open" href="#/reports?${esc(favQ(f))}"><b>${esc(f.name)}</b><small>${RICON[r.cat] || '📄'} ${esc(r.cat)}${f.name !== r.t ? ' · ' + esc(r.t) : ''}</small></a>
    <div class="fav-chips">${favChips(f).map(c => `<em>${esc(c)}</em>`).join('')}${f.home ? '<em class="hm">🏠 في الرئيسية</em>' : ''}</div>
    <div class="fav-act"><a href="#/reports?${esc(favQ(f))}">▶ فتح</a><button data-up="${f.id}" title="تقديم">↑</button><button data-dn="${f.id}" title="تأخير">↓</button><button data-ed="${f.id}" title="تعديل">✎</button><button data-rm="${f.id}" title="حذف">✕</button></div></div>`; };
  const top = Object.entries(use).filter(([id]) => favRepOf(id)).sort((a, b) => b[1] - a[1]).slice(0, 8);
  view().innerHTML = `<div class="fav-page">
    <div class="fav-hero"><div><h2>⭐ مركز التقارير المفضلة</h2><p>تقاريرك بفلاترها جاهزة بضغطة · خاص بحسابك · يختفي أي تقرير تنسحب صلاحيته</p></div>
      <div class="fav-kp"><div><b>${favs.length}</b><span>مفضلة</span></div><div><b>${fs.length}</b><span>مجلدات</span></div><div><b>${rec.length}</b><span>آخر ما فتحت</span></div></div></div>
    <div class="fav-bar"><a class="chip ${!F ? 'on' : ''}" href="#/favs">الكل (${favs.length})</a>${fs.map(x => `<a class="chip ${F === x ? 'on' : ''}" href="#/favs?f=${encodeURIComponent(x)}">📁 ${esc(x)} (${favs.filter(f => f.folder === x).length})</a>`).join('')}${favs.some(f => !f.folder) ? `<a class="chip ${F === '-' ? 'on' : ''}" href="#/favs?f=-">بدون مجلد (${favs.filter(f => !f.folder).length})</a>` : ''}<button class="chip" id="fav-nf">＋ مجلد جديد</button><span class="sp"></span><a class="btn" href="#/reports">📊 مركز التقارير</a></div>
    <div class="fav-grid"><div>
      ${shown.length ? Object.entries(byF).map(([k, xs]) => `<section class="card"><h3>${k ? '📁 ' + esc(k) : '📌 عام'} <small class="muted">${xs.length}</small></h3><div class="fav-cards">${xs.map(card).join('')}</div></section>`).join('')
        : `<div class="card fav-empty"><div>⭐</div><b>${favs.length ? 'لا توجد مفضلة في هذا المجلد' : 'ما أضفت مفضلة للحين'}</b><p class="muted">اضغط ☆ بجانب أي تقرير في مركز التقارير أو في تبويب «📊 التقارير» داخل أي نظام، أو افتح تقريراً واضبط فلاتره ثم «⭐ حفظ الإعداد».</p></div>`}
    </div><aside>
      <section class="card"><h3>🕘 آخر ما فتحت</h3>${rec.length ? `<ul class="fav-ul">${rec.slice(0, 8).map(x => { const r = favRepOf(x.r); return `<li>${favStarBtn(x.r)}<a href="#/reports?${esc(favQ(x))}">${esc(r.t)}</a><small>${esc(favAgo(x.at))}</small></li>`; }).join('')}</ul>` : '<p class="muted small">لا شيء بعد.</p>'}</section>
      <section class="card"><h3>🔥 الأكثر استخداماً</h3>${top.length ? `<ul class="fav-ul">${top.map(([id, n]) => `<li>${favStarBtn(id)}<a href="#/reports?r=${esc(id)}">${esc(favRepOf(id).t)}</a><small>${n} مرة</small></li>`).join('')}</ul>` : '<p class="muted small">يتكوّن مع الاستخدام.</p>'}</section>
    </aside></div></div>`;
  favBindStars(view());
  const find = id => rpFavs().find(f => f.id === id);
  $$('[data-up]').forEach(b => b.onclick = () => { favMove(b.dataset.up, -1); router(); });
  $$('[data-dn]').forEach(b => b.onclick = () => { favMove(b.dataset.dn, 1); router(); });
  $$('[data-ed]').forEach(b => b.onclick = async () => { await favEdit(find(b.dataset.ed)); router(); });
  $$('[data-rm]').forEach(b => b.onclick = async () => { const f = find(b.dataset.rm); if (!(await confirmBox('حذف «' + f.name + '» من المفضلة؟'))) return; rpDelFav(f.id); router(); });
  $('#fav-nf').onclick = async () => { const n = await promptBox('مجلد جديد', 'اسم المجلد', ''); if (!n || !String(n).trim()) return; const u = me(); u.repFolders = [...new Set([...favFolders(), String(n).trim().slice(0, 30)])]; commit(); go('#/favs?f=' + encodeURIComponent(String(n).trim().slice(0, 30))); };
});
function favAgo(at) {
  const m = Math.round((Date.now() - new Date(at)) / 60000);
  return m < 1 ? 'الآن' : m < 60 ? 'قبل ' + m + ' د' : m < 1440 ? 'قبل ' + Math.round(m / 60) + ' س' : m < 2880 ? 'أمس' : String(at).slice(0, 10);
}
/** القائمة السريعة من زر ⭐ في الشريط العلوي */
function favMenu(btn) {
  const old = $('.fav-pop'); if (old) { old.remove(); return; }
  const favs = favList().slice().sort((a, b) => (b.home ? 1 : 0) - (a.home ? 1 : 0)).slice(0, 8), rec = favRecent().slice(0, 4);
  const p = document.createElement('div'); p.className = 'fav-pop';
  p.innerHTML = `<h5>⭐ وصول سريع</h5>${favs.length ? favs.map(f => `<a href="#/reports?${esc(favQ(f))}">${f.home ? '🏠' : '⭐'} ${esc(f.name)}</a>`).join('') : '<p class="muted small">أضف تقارير بالضغط على ☆ بجانبها.</p>'}
    ${rec.length ? `<h5>🕘 آخر ما فتحت</h5>${rec.map(x => `<a href="#/reports?${esc(favQ(x))}">${esc(favRepOf(x.r).t)}</a>`).join('')}` : ''}<a class="fav-all" href="#/favs">فتح مركز المفضلة ←</a>`;
  document.body.appendChild(p);
  const b = (btn || $('#fav-open')).getBoundingClientRect();
  p.style.top = (b.bottom + 6) + 'px'; p.style.left = Math.max(8, Math.min(b.left, innerWidth - p.offsetWidth - 8)) + 'px';
  const close = e => { if (!p.contains(e.target) && e.target !== btn) { p.remove(); document.removeEventListener('click', close, true); } };
  setTimeout(() => document.addEventListener('click', close, true));
  p.addEventListener('click', e => { if (e.target.closest('a')) { p.remove(); document.removeEventListener('click', close, true); } });
}
/* شريط المفضلة في الرئيسية */
{
  const h0 = ROUTES.home;
  route('home', async (...a) => {
    await h0(...a);
    try {
      const v = view(); if (!v || $('.fav-strip', v)) return;
      const L = favList(), xs = (L.some(f => f.home) ? L.filter(f => f.home) : L).slice(0, 6); if (!xs.length) return;
      const d = document.createElement('div'); d.className = 'fav-strip';
      d.innerHTML = `<b>⭐ مفضلتي</b>${xs.map(f => `<a href="#/reports?${esc(favQ(f))}">${esc(f.name)}</a>`).join('')}<a class="more" href="#/favs">الكل ←</a>`;
      v.prepend(d);
    } catch (e) { console.warn(e); }
  });
}
