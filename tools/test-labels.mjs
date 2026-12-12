// اختبار: الدخول للرئيسية بعد تبديل المستخدم، الملصقات (اسم بدون لون، 75×50، 20 تصميم، الاتجاه، المشاركة)، وشاشة تعديل الأسعار الموحّدة
import { createRequire } from 'node:module';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DIR = path.join(ROOT, 'dist/erp');
const OUT = path.join(ROOT, 'test-output'); fs.mkdirSync(OUT, { recursive: true });
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.png': 'image/png' };
const srv = http.createServer((q, s) => { let p = decodeURIComponent(q.url.split('?')[0]); if (p.endsWith('/')) p += 'index.html'; const f = path.join(DIR, p); if (!f.startsWith(DIR) || !fs.existsSync(f)) { s.writeHead(404); return s.end(); } s.writeHead(200, { 'Content-Type': TYPES[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(s); }).listen(0);
const URL0 = `http://127.0.0.1:${srv.address().port}/`;
const results = []; const ok = (name, pass, info = '') => { results.push({ name, pass, info }); console.log((pass ? '✔' : '✖') + ' ' + name + (info ? ' — ' + info : '')); };
const browser = await chromium.launch();
const SHOTS = process.env.SHOTS;
async function run(mobile) {
  const ctx = await browser.newContext(mobile ? { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, acceptDownloads: true } : { viewport: { width: 1366, height: 900 }, acceptDownloads: true });
  await ctx.addInitScript(() => { try { if (!sessionStorage.getItem('t-test-init')) { localStorage.setItem('t-cloud-off', '1'); sessionStorage.setItem('t-test-init', '1'); } } catch (e) { } });
  const page = await ctx.newPage(); const errors = []; const tag = mobile ? ' [جوال]' : '';
  page.on('pageerror', e => errors.push('pageerror: ' + e.message));
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  await page.goto(URL0); await page.waitForSelector('#l-demo'); await page.click('#l-demo'); await page.waitForSelector('#l-go', { timeout: 30000 });
  await page.selectOption('#l-user', { index: 0 }); await page.fill('#l-pin', '1234'); await page.click('#l-go'); await page.waitForSelector('#page-title');

  // 1) تبديل المستخدم: المستخدم الجديد يبدأ من الرئيسية
  await page.evaluate(() => go('#/pricing?t=lists')); await page.waitForTimeout(300);
  await page.evaluate(() => { const b = $('#logout'); b.click(); }); await page.waitForSelector('#l-go');
  const hashAfterOut = await page.evaluate(() => location.hash);
  const other = await page.evaluate(() => { const u = S.users.find(x => x.active !== false && x.role !== 'owner'); return u && u.id; });
  await page.selectOption('#l-user', other); await page.fill('#l-pin', '1234'); await page.click('#l-go'); await page.waitForSelector('#page-title');
  await page.waitForTimeout(300);
  const h2 = await page.evaluate(() => location.hash);
  ok('تبديل المستخدم يفتح الرئيسية' + tag, hashAfterOut === '#/home' && h2 === '#/home', hashAfterOut + ' → ' + h2);
  await page.evaluate(() => $('#logout').click()); await page.waitForSelector('#l-go');
  await page.selectOption('#l-user', { index: 0 }); await page.fill('#l-pin', '1234'); await page.click('#l-go'); await page.waitForSelector('#page-title');

  // 2) اسم بدون لون
  const nm = await page.evaluate(() => {
    const t = [['موكيت وطني الدمام رقم 532', '', 'موكيت وطني الدمام'], ['سجاد تركي بيج', 'بيج', 'سجاد تركي'], ['فينيل لون كحلي', '', 'فينيل'], ['موكيت سادة 01106', '', 'موكيت سادة'], ['زل 200×300 احمر', 'احمر', 'زل 200×300']];
    return t.map(([n, c, e]) => [nameNoColor({ name: n, color: c }), e]);
  });
  ok('اسم الصنف بدون اللون' + tag, nm.every(([a, b]) => a === b), JSON.stringify(nm));
  // 3) صفحة الملصقات: 75×50 افتراضي + 23 تصميم + اختيار الاسم
  await page.evaluate(() => { const it = S.items.find(i => i.color && String(i.name).includes(i.color)) || S.items[0]; openLabels('item', [{ item: it, qty: 2 }]); });
  await page.waitForSelector('#lb-nm'); await page.waitForTimeout(400);
  const st = await page.evaluate(() => ({ sz: LBL.sizeKey, w: LBL.w, h: LBL.h, n: DES.item.d.length, opts: $$('#lb-d option').length, nm: $('#lb-nm').value, sizes: $$('#lb-s option').map(o => o.textContent).join('|') }));
  ok('ملصق الصنف: 75×50 افتراضي و24 تصميم (3 + 21 جديد)' + tag, st.sz === '75×50' && st.w === 75 && st.h === 50 && st.n === 24 && st.opts === 24 && st.nm === 'nocolor' && /EZPOS/.test(st.sizes), JSON.stringify(st));
  // كل التصاميم ترسم بدون أخطاء وتدخل الملصق
  const des = [];
  for (let i = 0; i < 24; i++) {
    await page.selectOption('#lb-d', String(i)); await page.waitForTimeout(150);
    const r = await page.evaluate(() => { const L = $('#lb-prev .L'); if (!L) return { ok: false }; const inn = L.firstElementChild; const f = +inn.dataset.f || 1; return { ok: true, f: Math.round(f * 100) / 100, bc: !!$('#lb-prev svg.bc[viewBox]') || !on(LBL.o, 'barcode'), txt: L.textContent.length }; });
    des.push(r);
    if (SHOTS && !mobile) await page.locator('#lb-prev').screenshot({ path: path.join(OUT, `lbl-${String(i).padStart(2, '0')}.png`) });
  }
  ok('كل التصاميم الـ24 ترسم وفيها باركود' + tag, des.every(r => r.ok && r.bc && r.txt > 5 && r.f > .45), JSON.stringify(des.map(r => r.f)));
  // خيار الاسم
  await page.selectOption('#lb-d', '0');
  const names = {};
  for (const m of ['full', 'nocolor', 'prod', 'short']) { await page.selectOption('#lb-nm', m); await page.waitForTimeout(100); names[m] = await page.evaluate(() => $('#lb-prev .L').textContent); }
  ok('خيار اسم الصنف يغيّر المعاينة' + tag, names.full !== names.nocolor || names.full !== names.short, Object.keys(names).map(k => k + ':' + names[k].length).join(' '));
  // حفظ الإعداد مع الاسم
  await page.selectOption('#lb-nm', 'nocolor'); await page.click('#lb-save');
  const saved = await page.evaluate(() => S.settings['lblf_item_0'] && S.settings['lblf_item_0'].nm);
  ok('حفظ اختيار الاسم كإعداد افتراضي' + tag, saved === 'nocolor');
  // الطباعة مدوّرة 90°: الصفحة 50×75
  await page.evaluate(() => { $('details#lb-cal').open = true; });
  await page.selectOption('#lb-rot', '90');
  const pr = await page.evaluate(async () => { window.print = () => { window.__pp = { css: $('#label-print style').textContent, n: $$('#label-print .lpage').length, w: $('#label-print .lpage').style.width }; }; await printLabels(false); await new Promise(r => setTimeout(r, 200)); return window.__pp; });
  ok('طباعة مدوّرة 90° (صفحة 50×75)' + tag, pr && /size:50mm 75mm/.test(pr.css) && pr.n === 2 && pr.w === '50mm', JSON.stringify(pr));
  await page.selectOption('#lb-rot', '0'); await page.waitForTimeout(800);
  const pr0 = await page.evaluate(async () => { await printLabels(false); await new Promise(r => setTimeout(r, 200)); return window.__pp; });
  ok('طباعة عادية (صفحة 75×50)' + tag, pr0 && /size:75mm 50mm/.test(pr0.css), JSON.stringify(pr0));
  // مشاركة PDF (المتصفح بدون مشاركة ← تنزيل)
  const [dl] = await Promise.all([page.waitForEvent('download', { timeout: 60000 }), page.click('#lb-share')]);
  const dp = path.join(OUT, 'share-labels.pdf'); await dl.saveAs(dp); const head = fs.readFileSync(dp).slice(0, 5).toString();
  ok('مشاركة لتطبيق الطابعة (PDF بالمقاس)' + tag, head === '%PDF-' && fs.statSync(dp).size > 5000, (fs.statSync(dp).size / 1024).toFixed(0) + ' KB');
  if (SHOTS) await page.screenshot({ path: path.join(OUT, `labels${mobile ? '-m' : ''}.png`), fullPage: !mobile });

  const psz = async v => { await page.selectOption('#lb-ps', v); await page.waitForTimeout(150); return page.evaluate(() => { const e = $('#lb-prev .pr'); return e ? e.getBoundingClientRect().height : 0; }); };
  const ps1 = await psz('1'), ps2 = await psz('2.2'), dps = await page.evaluate(() => { lblLoadFields(); return LBL.o.ps; });
  ok('حجم خط السعر يكبّر السعر (افتراضي كبير جداً)' + tag, ps2 > ps1 * 1.4 && [1.5, 1].includes(dps), JSON.stringify({ ps1, ps2, dps }));
  // بطاقة السعر: الافتراضي مقاس ملصق الطابعة 75×50 + تحذير لما يختار مقاس أكبر
  await page.evaluate(() => { try { localStorage.removeItem('t-lblsz-price'); } catch (e) { } openLabels('price', [{ item: S.items[0], qty: 1 }]); }); await page.waitForTimeout(400);
  const pz = await page.evaluate(() => ({ w: LBL.w, h: LBL.h, warn: !!$('#lb-fit') }));
  const big = await page.evaluate(() => { const i = DES.price.sizes.findIndex(z => z[1] === 148); $('#lb-s').value = String(i); $('#lb-s').dispatchEvent(new Event('change')); return { warn: !!$('#lb-fit'), w: LBL.w }; });
  await page.click('#lb-fit'); await page.waitForTimeout(300);
  const fixed = await page.evaluate(() => ({ w: LBL.w, h: LBL.h, warn: !!$('#lb-fit') }));
  ok('بطاقة السعر: 75×50 افتراضي + تحذير المقاس الأكبر + زر الضبط' + tag, pz.w === 75 && pz.h === 50 && !pz.warn && big.warn && big.w === 148 && fixed.w === 75 && !fixed.warn, JSON.stringify({ pz, big, fixed }));
  const bwc = await page.evaluate(async () => { window.print = () => { window.__bw = !!$('#label-print .lpage.bw'); }; await printLabels(false); await new Promise(r => setTimeout(r, 200)); return window.__bw; });
  ok('الطباعة الحرارية أبيض وأسود حاد' + tag, bwc === true);
  // رقم الصنف لا ينقلب داخل النص العربي (01-003-01602) + التاريخ
  const ltr = await page.evaluate(async () => {
    const it = { ...S.items[0], code: '01-003-01602' }; openLabels('price', [{ item: it, qty: 1 }]); await new Promise(r => setTimeout(r, 300));
    const b = $$('#lb-prev bdi[dir="ltr"]').find(x => x.textContent === '01-003-01602'); if (!b) return { ok: false };
    // ترتيب الظهور البصري: «01» على اليسار و«01602» على اليمين
    const t = b.firstChild, R = (a, z) => { const r = document.createRange(); r.setStart(t, a); r.setEnd(t, z); return r.getBoundingClientRect().left; };
    return { ok: true, first: R(0, 2), last: R(7, 12), date: $$('#lb-prev bdi[dir="ltr"]').some(x => /^\d{4}-\d{2}-\d{2}$/.test(x.textContent)) };
  });
  ok('رقم الصنف والتاريخ بالاتجاه الصحيح على الملصق' + tag, ltr.ok && ltr.first < ltr.last && ltr.date, JSON.stringify(ltr));
  // رمز QR: سياسة البيع والاسترجاع افتراضياً (بالشعار) ويمكن تحويله لصفحة الصنف
  const qr = await page.evaluate(async () => {
    const q0 = $('#lb-prev .qr'); const r = { sel: $('#lb-qrt') && $('#lb-qrt').value, v: q0 && q0.dataset.v, logo: !!(q0 && q0.querySelector('img')), cap: $('#lb-prev .L').textContent.includes('سياسة البيع والاسترجاع') };
    $('#lb-qrt').value = 'item'; $('#lb-qrt').dispatchEvent(new Event('change')); await new Promise(x => setTimeout(x, 200));
    const q1 = $('#lb-prev .qr'); r.v2 = q1.dataset.v; r.logo2 = !!q1.querySelector('img');
    $('#lb-qrt').value = 'policy'; $('#lb-qrt').dispatchEvent(new Event('change'));
    S.settings.policyUrl = 'https://example.com/policy'; $('#lb-qrt').dispatchEvent(new Event('change')); await new Promise(x => setTimeout(x, 200));
    r.v3 = $('#lb-prev .qr').dataset.v; delete S.settings.policyUrl; return r;
  });
  const bcm = await page.evaluate(async () => {
    const it = S.items[0]; openLabels('price', [{ item: it, qty: 1 }]); await new Promise(r => setTimeout(r, 300));
    const b0 = $('#lb-prev svg.bc'), r = { sel: $('#lb-bcm') && $('#lb-bcm').value, f: b0 && b0.dataset.f, v: b0 && b0.dataset.v, code: it.code, drawn: !!$('#lb-prev svg.bc[viewBox]'), scan: (parseScan(b0 && b0.dataset.v) || {}).item === it };
    $('#lb-bcm').value = 'ean'; $('#lb-bcm').dispatchEvent(new Event('change')); await new Promise(x => setTimeout(x, 200));
    r.f2 = $('#lb-prev svg.bc').dataset.f; $('#lb-bcm').value = 'code'; $('#lb-bcm').dispatchEvent(new Event('change')); return r;
  });
  ok('الباركود يحمل رقم الصنف كاملاً (CODE128) ويقرأه الماسح + خيار EAN-13' + tag, bcm.sel === 'code' && bcm.f === 'CODE128' && bcm.v === bcm.code && bcm.drawn && bcm.scan && bcm.f2 === 'EAN13', JSON.stringify(bcm));
  ok('QR الملصق: سياسة البيع والاسترجاع افتراضياً + الشعار + خيار صفحة الصنف + رابط من الإعدادات' + tag, qr.sel === 'policy' && qr.v === 'https://qrcc.me/t1yvdz104gp2' && qr.logo && qr.cap && /#p-/.test(qr.v2) && !qr.logo2 && qr.v3 === 'https://example.com/policy', JSON.stringify(qr));
  // 4) شاشة تعديل الأسعار الموحّدة
  await page.evaluate(() => go('#/pricing?t=cost')); await page.waitForTimeout(400);
  const u1 = await page.evaluate(() => ({ h: location.hash, tabs: $$('.tabs .tab').map(t => t.textContent), views: $$('.pe-head .toolbar a').length }));
  ok('الرابط القديم «التكلفة والأسعار» يفتح الشاشة الموحّدة' + tag, /t=edit/.test(u1.h) && u1.tabs[0].includes('تعديل الأسعار') && !u1.tabs.some(t => /الجماعي|التكلفة والأسعار/.test(t)) && u1.views === 4, JSON.stringify(u1));
  await page.evaluate(() => go('#/pricing?t=bulk')); await page.waitForTimeout(400);
  ok('الرابط القديم «الجماعي» يفتح الشاشة الموحّدة (جماعي)' + tag, await page.evaluate(() => /v=b/.test(location.hash) && !!$('#pm-type')));
  // صنف صنف: تعديل سعر واعتماد
  const it0 = await page.evaluate(() => { const it = S.items.find(i => i.active !== false && num(i.price) > 0 && !i.group) || S.items.find(i => num(i.price) > 0); return { id: it.id, code: it.code, p: it.price }; });
  await page.evaluate(c => go('#/pricing?t=edit&v=i&q=' + encodeURIComponent(c)), it0.code); await page.waitForTimeout(500);
  await page.fill(`#ci-t tr[data-id="${it0.id}"] .ci-p`, String(it0.p + 7)); await page.dispatchEvent(`#ci-t tr[data-id="${it0.id}"] .ci-p`, 'input');
  await page.click('#ci-go'); await page.waitForSelector('.modal .btn.primary'); await page.click('.modal .btn.primary'); await page.waitForTimeout(400);
  const after = await page.evaluate(id => { const it = item(id); return { p: it.price, h: S.priceHist.filter(h => h.itemId === id).length, np: !!it.needPrint }; }, it0.id);
  ok('تعديل سعر صنف من الشاشة الموحّدة (معاينة ← اعتماد ← سجل)' + tag, after.p === it0.p + 7 && after.h >= 1 && after.np, JSON.stringify(after));
  // بطاقة الصنف ورقم الصنف: عرض فقط مع زر للشاشة الموحّدة
  await page.evaluate(id => go('#/item?id=' + id + '&t=prices'), it0.id); await page.waitForTimeout(400);
  const card = await page.evaluate(() => ({ inp: !!$('input[name="price"]'), btn: !!$('a[href*="pricing?t=edit"]') }));
  ok('بطاقة الصنف: السعر عرض فقط + زر تعديل الأسعار' + tag, !card.inp && card.btn, JSON.stringify(card));
  const g = await page.evaluate(() => Object.keys(prodIndex())[0]);
  if (g) { await page.evaluate(g => go('#/product?g=' + g), g); await page.waitForTimeout(400); const pc = await page.evaluate(() => ({ inp: $$('.pp-ip').length + (!!$('#pp-rate') ? 1 : 0), btn: !!$('a[href*="pricing?t=edit&v=g"]') })); ok('صفحة رقم الصنف: بدون خانات سعر + زر الشاشة الموحّدة' + tag, pc.inp === 0 && pc.btn, JSON.stringify(pc)); }
  // رقم الصنف: سعر موحد من الشاشة الموحّدة
  if (g) {
    await page.evaluate(g => go('#/pricing?t=edit&v=g'), g); await page.waitForTimeout(500);
    const row = `#cg-t tr[data-g="${g}"]`;
    if (await page.$(row)) {
      await page.fill(row + ' .cg-p', '99'); await page.dispatchEvent(row + ' .cg-p', 'input'); await page.click('#cg-go'); await page.waitForSelector('.modal .btn.primary'); await page.click('.modal .btn.primary'); await page.waitForTimeout(400);
      const r = await page.evaluate(g => ({ rate: num((gpAll()[g] || {}).price), n: prodItems(g).filter(i => !i.ownPrice && i.active !== false).every(i => r2(i.price) === roundPrice(99 * costBasis(i).f)) }), g);
      ok('السعر الموحد لرقم الصنف من الشاشة الموحّدة' + tag, r.rate === 99 && r.n, JSON.stringify(r));
    }
  }
  if (SHOTS) { await page.evaluate(() => go('#/pricing?t=edit&v=i')); await page.waitForTimeout(400); await page.screenshot({ path: path.join(OUT, `prices${mobile ? '-m' : ''}.png`) }); }
  ok('بدون أخطاء JS' + tag, !errors.length, errors.slice(0, 3).join(' | '));
  await ctx.close();
}
await run(false);
await run(true);
await browser.close(); srv.close();
const bad = results.filter(r => !r.pass);
console.log(`\n${results.length - bad.length}/${results.length} نجح`);
process.exit(bad.length ? 1 : 0);
