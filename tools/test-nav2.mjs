// اختبارات: الأنظمة الـ16 (الشريط ولوحة النظام)، مركز المفضلة، صفحة بيانات الأصناف
import { createRequire } from 'node:module';
const r2 = v => Math.round(v * 100) / 100;
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DIR = path.join(ROOT, 'dist/erp'), OUT = process.argv[2] || path.join(ROOT, 'test-output'); fs.mkdirSync(OUT, { recursive: true });
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.png': 'image/png' };
const srv = http.createServer((q, s) => { let p = decodeURIComponent(q.url.split('?')[0]); if (p.endsWith('/')) p += 'index.html'; const f = path.join(DIR, p); if (!f.startsWith(DIR) || !fs.existsSync(f)) { s.writeHead(404); return s.end(); } s.writeHead(200, { 'Content-Type': TYPES[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(s); }).listen(0);
const URL0 = `http://127.0.0.1:${srv.address().port}/`;
const results = []; const ok = (name, pass, info = '') => { results.push({ name, pass, info }); console.log((pass ? '✔' : '✖') + ' ' + name + (info ? ' — ' + info : '')); };
const b = await chromium.launch();
const login = async (ctx, idx = 0) => {
  await ctx.addInitScript(() => { try { if (!sessionStorage.getItem('t-test-init')) { localStorage.setItem('t-cloud-off', '1'); sessionStorage.setItem('t-test-init', '1'); } } catch (e) { } });
  const p = await ctx.newPage(), errs = []; p.on('pageerror', e => errs.push(e.message)); p.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
  await p.goto(URL0); await p.click('#l-demo'); await p.waitForSelector('#l-go', { timeout: 30000 });
  await p.selectOption('#l-user', { index: idx }); await p.fill('#l-pin', '1234'); await p.click('#l-go'); await p.waitForSelector('#page-title'); return { p, errs };
};
const ctx = await b.newContext({ viewport: { width: 1366, height: 900 } });
const { p, errs } = await login(ctx);

const nav = async h => { await p.evaluate(h => { location.hash = h; }, h); await p.waitForTimeout(220); };

// 1) 16 نظاماً، وكل رابط في الشريط موجود في لوحة نظامه، وكل الروابط لمسارات موجودة
const s1 = await p.evaluate(async () => {
  const bad = [], miss = [], out = {};
  const chk = h => { const r = h.replace(/^#\//, '').split('?')[0].split('/')[0]; if (!ROUTES[r]) bad.push(h); };
  for (const s of SYSTEMS) {
    s.all.forEach(x => chk(x[0]));
    const side = [...document.querySelectorAll(`#side details.nv-sys[data-sys="${s.id}"] details.nv-sec a`)].map(a => a.getAttribute('href')).filter(h => !h.startsWith('#/sys/'));
    location.hash = '#/sys/' + s.id; await new Promise(r => setTimeout(r, 120));
    const dash = new Set([...document.querySelectorAll('.sys-sec a')].map(a => a.getAttribute('href')));
    side.forEach(h => { if (!dash.has(h)) miss.push(s.id + ' ' + h); });
    out[s.id] = side.length + '/' + dash.size;
  }
  return { n: SYSTEMS.length, sideN: document.querySelectorAll('#side details.nv-sys').length, bad, miss, out, ids: SYSTEMS.map(s => s.id).join(',') };
});
ok('1. 16 نظاماً في الشريط، وكل رابط في الشريط موجود في لوحة نظامه', s1.n === 16 && s1.sideN === 16 && !s1.bad.length && !s1.miss.length && /crm/.test(s1.ids) && /count/.test(s1.ids) && /assets/.test(s1.ids), JSON.stringify(s1));
// 2) كل تقرير في نظام واحد فقط (عدا «تقاريري» الشخصية)
const s2 = await p.evaluate(() => { const all = visibleReports(), seen = {}; for (const s of SYSTEMS) for (const r of sysReports(s)) seen[r.id] = (seen[r.id] || 0) + 1; const none = all.filter(r => !seen[r.id] && r.cat !== 'تقاريري').map(r => r.id), dup = Object.entries(seen).filter(([, n]) => n > 1).map(([id]) => id); return { all: all.length, none, dup, inv: sysReports(sysById('inventory')).length, cnt: sysReports(sysById('count')).length, crm: sysReports(sysById('crm')).length, ast: sysReports(sysById('assets')).map(r => r.t) }; });
ok('2. كل تقرير موزّع على نظام واحد بالضبط (لا مفقود ولا مكرر)', !s2.none.length && !s2.dup.length && s2.inv > 50 && s2.cnt >= 15 && s2.crm >= 15 && s2.ast.length >= 1, JSON.stringify({ ...s2, none: s2.none.slice(0, 5), dup: s2.dup.slice(0, 5) }));
// 3) تبويب التقارير: مجموعات فرعية مجموعها = تقارير النظام، وروابط الشريط للمجموعات
await nav('#/sys/inventory?t=reps&g=1');
const s3 = await p.evaluate(() => { const s = sysById('inventory'), gs = sysRepGroups(s); return { gs: gs.map(g => g.n + ':' + g.a.length).join(' | '), sum: gs.reduce((n, g) => n + g.a.length, 0), n: sysReports(s).length, li: document.querySelectorAll('.sys-rl li').length, hl: !!document.querySelector('.sys-g.hl#sys-g1'), sideG: document.querySelectorAll('#side details.nv-sys[data-sys="inventory"] a[href^="#/sys/inventory?t=reps"]').length, tab: (document.querySelector('.sys-tabs a.on') || {}).textContent }; });
ok('3. تقارير المخزون في مجموعات فرعية (المجموع مطابق) + روابط المجموعات في الشريط', s3.sum === s3.n && s3.li === s3.n && s3.hl && s3.sideG === s3.gs.split('|').length && /التقارير/.test(s3.tab), JSON.stringify(s3));
await p.fill('#sys-rs', 'رول'); await p.waitForTimeout(100);
const s3b = await p.evaluate(() => [...document.querySelectorAll('.sys-rl li')].filter(l => !l.hidden).length);
ok('3ب. البحث داخل تقارير النظام', s3b > 3 && s3b < s3.n, String(s3b));
// 4) الشريط: فتح النظام والقسم وتمييز الرابط الحالي تلقائياً، والأقسام مطوية
await nav('#/list/trf');
const s4 = await p.evaluate(() => { const a = document.querySelector('#side a.active'), sys = a && a.closest('details.nv-sys'), sec = a && a.closest('details.nv-sec'); return { href: a && a.getAttribute('href'), sys: sys && sys.dataset.sys, open: !!(sys && sys.open && sec && sec.open), sec: sec && sec.querySelector('summary').textContent, others: [...document.querySelectorAll('#side details.nv-sys[data-sys="inventory"] details.nv-sec')].filter(d => d !== sec && d.open).length }; });
ok('4. الشريط يفتح نظام وقسم الصفحة الحالية ويميّز رابطها', s4.href === '#/list/trf' && s4.sys === 'inventory' && s4.open && /المدخلات/.test(s4.sec), JSON.stringify(s4));
// 5) تبويبات اللوحة (التهيئة/المدخلات/العمليات)
await nav('#/sys/inventory?t=setup');
const s5 = await p.evaluate(() => ({ tiles: [...document.querySelectorAll('.sys-ops.big a')].map(a => a.getAttribute('href')), tabs: [...document.querySelectorAll('.sys-tabs a')].map(a => a.textContent.replace(/\d+/g, '').trim()) }));
ok('5. لوحة النظام بتبويبات التهيئة/المدخلات/العمليات/التقارير/المرتبطة', s5.tiles.includes('#/item') && s5.tiles.includes('#/products') && s5.tabs.length >= 6, JSON.stringify(s5));
// 6) نظام الإدارة يحترم صلاحيات العناصر: البائع لا يرى الأستاذ العام ولا الإدارة
const s6 = await p.evaluate(async () => { const sel = S.users.find(u => u.role === 'seller'), own = SESSION.userId; SESSION.userId = sel.id; document.querySelector('#app').remove(); location.hash = '#/home'; await router(); await new Promise(r => setTimeout(r, 150)); const ids = [...document.querySelectorAll('#side details.nv-sys')].map(d => d.dataset.sys); const hasCost = [...document.querySelectorAll('#side a')].some(a => a.getAttribute('href') === '#/pricing?t=cost'); SESSION.userId = own; document.querySelector('#app').remove(); location.hash = '#/home'; await router(); return { ids, hasCost }; });
ok('6. الشريط حسب الصلاحية (البائع: بلا أستاذ عام ولا إدارة)', !s6.ids.includes('gl') && !s6.ids.includes('admin') && s6.ids.includes('sales'), JSON.stringify(s6));

// ── المفضلة
await nav('#/sys/inventory?t=reps');
const rid = await p.evaluate(() => document.querySelector('.sys-rl li [data-star]').dataset.star);
await p.click(`.sys-rl [data-star="${rid}"]`); await p.waitForTimeout(150);
const f1 = await p.evaluate(rid => ({ is: favIs(rid), on: document.querySelector(`.sys-rl [data-star="${rid}"]`).classList.contains('on'), n: favList().length, log: S.log.some(l => l.action === 'إضافة تقرير للمفضلة' && l.ref === rid) }), rid);
ok('7. ⭐ من تبويب تقارير النظام يضيف للمفضلة ويُسجَّل', f1.is && f1.on && f1.n >= 1 && f1.log, JSON.stringify(f1));
await nav('#/reports?r=acc-tb'); await nav('#/reports?r=acc-tb&from=2026-01-01'); await nav('#/reports?r=' + rid);
const f2 = await p.evaluate(() => ({ use: favUse()['acc-tb'], rec: favRecent().map(x => x.r).slice(0, 2), star: !!document.querySelector('.toolbar [data-star]') }));
ok('8. آخر ما فتحت + الأكثر استخداماً (تغيير الفلاتر لا يكرر العدّ) + نجمة في شاشة التقرير', f2.use === 1 && f2.rec[0] === rid && f2.rec[1] === 'acc-tb' && f2.star, JSON.stringify(f2));
await p.click('.toolbar [data-star]'); await p.waitForTimeout(150);
const f2b = await p.evaluate(rid => favIs(rid), rid);
ok('8ب. إزالة من المفضلة من شاشة التقرير', !f2b);
await p.evaluate(() => { favAdd('acc-tb', { folder: 'نهاية الشهر', home: true }); favAdd('s-daily', {}); });
await nav('#/favs');
const f3 = await p.evaluate(() => ({ cards: document.querySelectorAll('.fav-card').length, folders: [...document.querySelectorAll('.fav-bar a.chip')].map(a => a.textContent), recent: document.querySelectorAll('.fav-ul li').length }));
ok('9. صفحة مركز المفضلة: بطاقات + مجلدات + آخر ما فتحت', f3.cards >= 1 && f3.folders.some(x => /نهاية الشهر/.test(x)) && f3.recent >= 2, JSON.stringify(f3));
await nav('#/favs?f=' + encodeURIComponent('نهاية الشهر'));
const f3b = await p.evaluate(() => document.querySelectorAll('.fav-card').length);
ok('9ب. فلترة المجلد', f3b === 1, String(f3b));
await nav('#/home');
const f4 = await p.evaluate(() => [...document.querySelectorAll('.fav-strip a')].map(a => a.textContent));
ok('10. شريط المفضلة في الرئيسية (المثبّتة فقط)', f4.some(x => /ميزان المراجعة/.test(x)) && f4.length === 2, JSON.stringify(f4));
await p.click('#fav-open'); await p.waitForTimeout(120);
const f5 = await p.evaluate(() => ({ pop: !!document.querySelector('.fav-pop'), n: document.querySelectorAll('.fav-pop a').length }));
await p.mouse.click(5, 600); await p.waitForTimeout(100);
const f5b = await p.evaluate(() => !document.querySelector('.fav-pop'));
ok('11. زر ⭐ في الشريط العلوي يفتح القائمة السريعة ويُغلق بالنقر خارجها', f5.pop && f5.n >= 3 && f5b, JSON.stringify(f5));
const f6 = await p.evaluate(() => { const sel = S.users.find(u => u.role === 'seller'), own = SESSION.userId; sel.repFavs = [{ id: uid(), r: 'acc-tb', q: 'r=acc-tb', name: 'ميزان', star: true }]; SESSION.userId = sel.id; const n = favList().length; SESSION.userId = own; return n; });
ok('12. المفضلة تخفي التقرير اللي انسحبت صلاحيته', f6 === 0, String(f6));

// ── بيانات الأصناف
const it0 = await p.evaluate(() => { const it = S.items.find(i => i.code === '1002'); return { id: it.id, name: it.name }; });
await nav('#/item/' + it0.id);
const i1 = await p.evaluate(() => ({ h1: (document.querySelector('.ic-hero h1') || {}).textContent, tabs: document.querySelectorAll('.ic-tabs a').length, kpi: document.querySelectorAll('.ic-kpi .k').length, br: document.querySelectorAll('.ic-br').length, unitDis: [...document.querySelectorAll('[name=unit]')].every(x => x.disabled), cost: !!document.querySelector('.ic-tabs a[href$="t=cost"]') }));
ok('13. صفحة بيانات الصنف: الرأس والمؤشرات والتبويبات والرصيد حسب الفرع', i1.h1 === it0.name && i1.tabs >= 10 && i1.kpi === 4 && i1.br >= 1 && i1.unitDis && i1.cost, JSON.stringify(i1));
await p.fill('[name=nameEn]', 'Test Carpet'); await p.fill('[name=material]', 'بوليستر'); await p.fill('[name=minQty]', '25'); await p.click('#ic-save'); await p.waitForTimeout(200);
const i2 = await p.evaluate(id => { const it = item(id), l = S.log.filter(x => x.ref === id && x.action === 'تعديل صنف').pop(); return { en: it.nameEn, m: it.material, min: it.minQty, by: it.updatedBy, log: l && l.detail }; }, it0.id);
ok('14. الحفظ من الصفحة + سجل بالحقول المتغيرة', i2.en === 'Test Carpet' && i2.m === 'بوليستر' && i2.min === 25 && /الاسم الأجنبي/.test(i2.log) && /الخامة/.test(i2.log), JSON.stringify(i2));
const i3 = await p.evaluate(id => { const it = item(id), o = S.items.find(x => x.id !== id && x.code); const e = f => { try { icSave(it, f); return 'ok'; } catch (x) { return x.message; } }; return { dupBc: e({ barcode: itemEan(o) }), dupX: e({ barcodes: [itemEan(o)] }), stop: e({ active: false, stopReason: '' }), name: e({ name: ' ' }) }; }, it0.id);
ok('15. التحقق: باركود مكرر، إيقاف بدون سبب، اسم فارغ', /مستخدم/.test(i3.dupBc) && /مستخدم/.test(i3.dupX) && /سبب الإيقاف/.test(i3.stop) && /مطلوب/.test(i3.name), JSON.stringify(i3));
const i4 = await p.evaluate(id => { const it = item(id); icSave(it, { barcodes: ['9990001112223'] }); const pz = parseScan('9990001112223'); return pz && pz.item.id === id; }, it0.id);
ok('16. الباركود الإضافي يقرأه الماسح', i4);
await nav('#/item/' + it0.id + '?t=prices');
const p0 = await p.evaluate(id => ({ n: S.priceHist.filter(h => h.itemId === id).length, pr: item(id).price }), it0.id);
const lnk = await p.evaluate(() => ({ inp: !!document.querySelector('[name=price]'), href: (document.querySelector('a[href*="pricing?t=edit&v=i"]') || {}).getAttribute?.('href') || '' }));
await p.click('a[href*="pricing?t=edit&v=i"]'); await p.waitForTimeout(400);
await p.fill(`#ci-t tr[data-id="${it0.id}"] .ci-p`, String(p0.pr + 7)); await p.dispatchEvent(`#ci-t tr[data-id="${it0.id}"] .ci-p`, 'input');
await p.click('#ci-go'); await p.waitForSelector('.modal .btn.primary'); await p.click('.modal .btn.primary'); await p.waitForTimeout(300);
const i5 = await p.evaluate(([id, n]) => ({ n: S.priceHist.filter(h => h.itemId === id).length - n, last: S.priceHist.filter(h => h.itemId === id).pop() }), [it0.id, p0.n]);
ok('17. تبويب الأسعار عرض فقط وزرّه يفتح شاشة تعديل الأسعار الموحّدة ويسجّل في سجل الأسعار', !lnk.inp && /pricing\?t=edit/.test(lnk.href) && i5.n === 1 && i5.last.new === r2(p0.pr + 7), JSON.stringify({ lnk, i5 }));
await nav('#/item/' + it0.id + '?t=prices');
for (const t of ['units', 'cost', 'supp', 'moves', 'rolls', 'stats', 'other', 'log']) { await nav('#/item/' + it0.id + '?t=' + t); }
const i6 = await p.evaluate(() => ({ cards: document.querySelectorAll('.ic-main .ic-card').length, rows: document.querySelectorAll('.ic-main tbody tr').length }));
ok('18. كل التبويبات تفتح (آخرها سجل التغييرات بسطوره)', i6.cards >= 1 && i6.rows >= 2, JSON.stringify(i6));
await nav('#/item/' + it0.id);
const nx = await p.evaluate(() => { const a = document.querySelectorAll('.ic-nav a')[2]; return a.getAttribute('href'); });
await p.click('.ic-nav a:nth-of-type(3)'); await p.waitForTimeout(200);
const i7 = await p.evaluate(() => location.hash);
ok('19. التنقل للصنف التالي', i7 === nx && i7 !== '#/item/' + it0.id, i7);
await nav('#/items'); await p.click('#lp-t tbody tr'); await p.waitForTimeout(200);
const i8 = await p.evaluate(() => location.hash);
ok('20. الضغط على صنف في القائمة يفتح صفحة بيانات الأصناف', /^#\/item\//.test(i8), i8);
await nav('#/item/' + it0.id); await p.click('#ic-copy'); await p.waitForSelector('#ib-dept', { timeout: 3000 }).catch(() => { });
const i9 = await p.evaluate(() => !!document.querySelector('#ib-dept'));
ok('21. نسخ الصنف يفتح منشئ الرقم لصنف جديد', i9);
await p.keyboard.press('Escape'); await p.evaluate(() => document.querySelectorAll('.modal-ov,.ov').forEach(x => x.remove()));
const i10 = await p.evaluate(async id => { const sel = S.users.find(u => u.role === 'storekeeper') || S.users.find(u => !['owner', 'gm', 'accountant'].includes(u.role) && can && true); const own = SESSION.userId; SESSION.userId = sel.id; const ok1 = canCost(); location.hash = '#/item/' + id + '?t=main&x=' + Date.now(); await new Promise(r => setTimeout(r, 200)); const r = { role: sel.role, canInv: can('inventory'), cost: ok1, tab: !!document.querySelector('.ic-tabs a[href$="t=cost"]'), lock: !!document.querySelector('.ic-kpi .k.lock') }; SESSION.userId = own; return r; }, it0.id);
ok('22. التكلفة مخفية لمن لا يملك صلاحيتها', !i10.canInv || (i10.cost || (!i10.tab && i10.lock)), JSON.stringify(i10));

// 23–27) صفحة الأنظمة الجديدة
await nav('#/systems'); await p.waitForTimeout(150);
const sh1 = await p.evaluate(() => ({ cards: document.querySelectorAll('.shc').length, vis: SYSTEMS.filter(s => can(s.mod)).length, grps: [...document.querySelectorAll('.sh-grp h4')].map(h => h.textContent.trim().split(' ')[1]), hero: !!document.querySelector('.sh-hero h2'), hk: document.querySelectorAll('.sh-hk div').length, kv: [...document.querySelectorAll('.shc .sh-k b')].length, qa: document.querySelectorAll('.shc[data-sys=sales] .sh-qa a').length, spark: document.querySelectorAll('.shc .sh-sp').length }));
ok('23. صفحة الأنظمة: رأس + مؤشرات + كل نظام في كرت داخل مجموعته + اختصارات', sh1.cards === sh1.vis && sh1.grps.length >= 4 && sh1.hero && sh1.hk >= 2 && sh1.kv >= 10 && sh1.qa >= 3, JSON.stringify(sh1));
const sh2 = await p.evaluate(() => {
  const inv = document.querySelector('.shc[data-sys=inventory] .sh-k'), act = S.items.filter(i => i.active !== false && isStock(i));
  const sales = document.querySelector('.shc[data-sys=sales] .sh-k b').textContent.replace(/[^\d]/g, ''), mon = Math.round(sysSales(sysMonth(), today()));
  const gl = document.querySelector('.shc[data-sys=gl] .sh-k b').textContent, c = checkBalanced();
  return { inv: inv && inv.textContent.includes('قيمة المخزون'), sales: sales === String(mon), mon, gl: gl.includes(c.tbOk ? 'متوازن' : 'غير'), zero: (document.querySelector('.shc[data-sys=inventory] .sh-tr') || {}).textContent || '', zeroN: act.filter(i => stockQty(i.id) <= 0).length };
});
ok('24. أرقام الكروت من البيانات الفعلية (مبيعات الشهر، الميزان، الأصناف بلا رصيد)', sh2.inv && sh2.sales && sh2.gl && (sh2.zeroN ? sh2.zero.includes(String(sh2.zeroN)) : !sh2.zero), JSON.stringify(sh2));
await p.click('.sh-flt button[data-g=fin]');
const sh3 = await p.evaluate(() => [...document.querySelectorAll('.sh-grp')].filter(g => !g.hidden).map(g => g.dataset.g).join(','));
await p.click('.sh-flt button[data-g=""]');
await p.click('.sh-vt button[data-v=list]'); const sh3b = await p.evaluate(() => document.querySelector('.sh-page').classList.contains('list') && localStorage.getItem('sh-view'));
await p.click('.sh-vt button[data-v=grid]');
ok('25. الفلترة حسب المجموعة + عرض القائمة/البطاقات ويُحفظ', sh3 === 'fin' && sh3b === 'list', sh3 + ' | ' + sh3b);
await p.fill('#sh-q', 'مخزون'); await p.waitForTimeout(250);
const sh4 = await p.evaluate(() => ({ h: [...document.querySelectorAll('#sh-sug h6')].map(x => x.textContent), n: document.querySelectorAll('#sh-sug a').length, mark: !!document.querySelector('#sh-sug mark'), first: (document.querySelector('#sh-sug a') || {}).getAttribute && document.querySelector('#sh-sug a').getAttribute('href') }));
await p.press('#sh-q', 'Enter'); await p.waitForTimeout(250);
const sh4h = await p.evaluate(() => location.hash);
ok('26. البحث الشامل: شاشات + تقارير مع تظليل، و Enter يفتح أول نتيجة', sh4.n >= 3 && sh4.h.includes('تقارير') && sh4.h.includes('شاشات') && sh4.mark && sh4h === sh4.first, JSON.stringify(sh4) + ' → ' + sh4h);
await nav('#/systems'); await p.click('.shc[data-sys=purchases] .sh-h'); await p.waitForTimeout(200);
const sh5 = await p.evaluate(() => location.hash);
await nav('#/systems'); await p.keyboard.press('/'); const sh5b = await p.evaluate(() => document.activeElement && document.activeElement.id);
ok('27. الضغط على الكرت يفتح لوحة النظام، و / يركّز البحث', sh5 === '#/sys/purchases' && sh5b === 'sh-q', sh5 + ' ' + sh5b);

// 28–31) بحث بيانات الأصناف
await nav('#/item/' + it0.id);
await p.fill('#ic-q', 'موكيت'); await p.waitForTimeout(250);
const is1 = await p.evaluate(() => ({ n: document.querySelectorAll('#ic-sug a').length, pill: !!document.querySelector('#ic-sug .ic-sq'), mark: !!document.querySelector('#ic-sug mark'), price: !!document.querySelector('#ic-sug .ic-sp'), h: (document.querySelector('#ic-sug h6') || {}).textContent, second: (document.querySelectorAll('#ic-sug a')[1] || { getAttribute: () => '' }).getAttribute('href') }));
await p.press('#ic-q', 'ArrowDown'); await p.press('#ic-q', 'Enter'); await p.waitForTimeout(250);
const is1h = await p.evaluate(() => location.hash);
ok('28. بحث الأصناف: نتائج فيها المتاح والسعر والتظليل، والأسهم + Enter تفتح الصنف', is1.n >= 2 && is1.pill && is1.mark && is1.price && is1h === is1.second, JSON.stringify(is1) + ' → ' + is1h);
const is2 = await p.evaluate(async () => { const r = S.rolls.find(x => x.no && item(x.itemId)); if (!r) return { skip: true }; const xs = icFind(r.no, ''); return { ok: xs[0] && xs[0].id === r.itemId, no: r.no }; });
const is2b = await p.evaluate(() => { const it = S.items.find(i => i.color); if (!it) return { skip: true }; return { ok: icFind(it.color, '').some(x => x.id === it.id), c: it.color }; });
ok('29. البحث برقم الرول وباللون', (is2.skip || is2.ok) && (is2b.skip || is2b.ok), JSON.stringify([is2, is2b]));
await p.click('[data-icf=stock]'); await p.waitForTimeout(200);
const is3 = await p.evaluate(() => { const as = [...document.querySelectorAll('#ic-sug a')].map(a => item(a.getAttribute('href').split('/').pop())); return { n: as.length, allStock: as.every(i => stockQty(i.id) > 0), on: document.querySelector('[data-icf=stock]').classList.contains('on'), keep: sessionStorage.getItem('ic-f') }; });
await p.click('[data-icf=stock]'); await p.waitForTimeout(100);
ok('30. تصفية «عليها رصيد» تعرض الأصناف اللي لها رصيد فقط وتُحفظ', is3.n > 0 && is3.allStock && is3.on && is3.keep === 'stock', JSON.stringify(is3));
await p.click('.ic-hero h1'); await p.keyboard.press('/'); const is4 = await p.evaluate(() => document.activeElement && document.activeElement.id);
await p.fill('#ic-q', 'zzzqqq'); await p.waitForTimeout(250); const is4b = await p.evaluate(() => (document.querySelector('#ic-sug .ic-none') || {}).textContent || '');
await p.fill('#ic-q', '');
ok('31. / يركّز بحث الأصناف + رسالة واضحة عند عدم وجود نتيجة', is4 === 'ic-q' && /لا يوجد صنف/.test(is4b), is4 + ' | ' + is4b);
// البائع: صفحة الأنظمة حسب الصلاحية
const sl = await p.evaluate(async () => { const sel = S.users.find(u => u.role === 'seller'); if (!sel) return { skip: true }; const own = SESSION.userId; SESSION.userId = sel.id; location.hash = '#/systems?x=' + Date.now(); await new Promise(r => setTimeout(r, 250)); const ids = [...document.querySelectorAll('.shc')].map(c => c.dataset.sys); const txt = document.querySelector('.sh-page').textContent; SESSION.userId = own; return { ids, gl: ids.includes('gl') || ids.includes('treasury'), cost: txt.includes('قيمة المخزون') }; });
ok('32. صفحة الأنظمة للبائع: بلا أنظمة مالية ولا قيمة مخزون', sl.skip || (!sl.gl && !sl.cost && sl.ids.length > 0), JSON.stringify(sl));
await nav('#/home');

// لقطات
await nav('#/item/' + it0.id); await p.screenshot({ path: path.join(OUT, 'item-card.png'), fullPage: true });
await nav('#/sys/inventory'); await p.screenshot({ path: path.join(OUT, 'sys-inventory.png'), fullPage: true });
await nav('#/sys/inventory?t=reps'); await p.screenshot({ path: path.join(OUT, 'sys-inventory-reps.png'), fullPage: true });
await nav('#/favs'); await p.screenshot({ path: path.join(OUT, 'favs.png'), fullPage: true });
await nav('#/systems'); await p.screenshot({ path: path.join(OUT, 'systems.png'), fullPage: true });
await p.hover('.shc[data-sys=crm]'); await p.waitForTimeout(350); await p.screenshot({ path: path.join(OUT, 'systems-hover.png') });
await p.fill('#sh-q', 'مخزون'); await p.waitForTimeout(250); await p.screenshot({ path: path.join(OUT, 'systems-search.png') }); await p.fill('#sh-q', '');
await nav('#/item/' + it0.id); await p.fill('#ic-q', 'موكيت'); await p.waitForTimeout(250); await p.screenshot({ path: path.join(OUT, 'item-search.png') }); await p.fill('#ic-q', '');
const mctx = await b.newContext({ viewport: { width: 390, height: 844 }, isMobile: true });
const { p: mp, errs: merrs } = await login(mctx);
const ovf = [];
for (const h of ['#/item/' + (await mp.evaluate(() => S.items.find(i => i.code === '1002').id)), '#/sys/inventory', '#/sys/inventory?t=reps', '#/favs', '#/systems']) { await mp.evaluate(h => { location.hash = h; }, h); await mp.waitForTimeout(250); ovf.push(await mp.evaluate(() => document.documentElement.scrollWidth - innerWidth)); }
await mp.evaluate(() => { location.hash = '#/item/' + S.items.find(i => i.code === '1002').id; }); await mp.waitForTimeout(250); await mp.screenshot({ path: path.join(OUT, 'item-card-mobile.png'), fullPage: true });
await mp.evaluate(() => { location.hash = '#/systems'; }); await mp.waitForTimeout(300); await mp.screenshot({ path: path.join(OUT, 'systems-mobile.png'), fullPage: true });
await mp.click('#menu-btn'); await mp.waitForTimeout(300); await mp.screenshot({ path: path.join(OUT, 'side-mobile.png') });
ok('الجوال: بلا تمرير أفقي (الصنف، لوحة النظام، التقارير، المفضلة، الأنظمة)', ovf.every(x => x <= 2), ovf.join(','));
ok('لا أخطاء JavaScript', !errs.length && !merrs.length, [...errs, ...merrs].slice(0, 3).join(' | '));

await b.close(); srv.close();
const f = results.filter(r => !r.pass).length;
console.log(`\n${results.length - f}/${results.length} نجح`);
process.exit(f ? 1 : 0);
