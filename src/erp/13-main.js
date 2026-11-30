/* =====================================================================
   التشغيل
   ===================================================================== */
async function boot() {
  const saved = await Store.load();
  S = saved ? Object.assign(emptyState(), saved) : emptyState();
  S.settings = Object.assign(emptyState().settings, S.settings || {});
  seedBase();
  const uidSaved = sessionStorage.getItem('t-user');
  if (uidSaved && S.users.some(u => u.id === uidSaved && u.active !== false)) SESSION.userId = uidSaved;
  window.addEventListener('hashchange', router);
  window.addEventListener('beforeunload', () => Store.save(S));
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') Store.save(S); });
  if (!saved) await Store.save(S);
  router();
  const bk = S.settings.lastBackup;
  if (me() && (!bk || daysBetween(bk.slice(0, 10), today()) >= 1)) setTimeout(() => toast('تذكير: خذ نسخة احتياطية اليوم (الإعدادات ← النسخ الاحتياطي)', 'warn'), 1200);
}
window.addEventListener('error', e => { console.error(e.error || e.message); });
document.addEventListener('DOMContentLoaded', boot);
