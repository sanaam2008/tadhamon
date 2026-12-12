// بناء الحزم: dist/erp (النظام) و dist/site (الموقع)
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const NM = path.join(ROOT, 'tools/node_modules');
const SRC = path.join(ROOT, 'src');
const DIST = path.join(ROOT, 'dist');
const rd = p => fs.readFileSync(p, 'utf8');
const mk = p => fs.mkdirSync(p, { recursive: true });
const cp = (a, b) => { mk(path.dirname(b)); fs.copyFileSync(a, b); };

// الشعار: logo.png إن وُجد (الشعار الرسمي) وإلا logo.svg المؤقت
function logo() {
  const png = path.join(SRC, 'shared/logo.png');
  if (fs.existsSync(png)) return { uri: 'data:image/png;base64,' + fs.readFileSync(png).toString('base64'), file: png, ext: 'png' };
  const svg = path.join(SRC, 'shared/logo.svg');
  return { uri: 'data:image/svg+xml;base64,' + fs.readFileSync(svg).toString('base64'), file: svg, ext: 'svg' };
}
function fontFaces(family, pkg, prefix, weights, outDir, rel) {
  let css = '';
  for (const w of weights) for (const sub of ['arabic', 'latin']) {
    const src = path.join(NM, '@fontsource', pkg, 'files', `${pkg}-${sub}-${w}-normal.woff2`);
    if (!fs.existsSync(src)) continue;
    const name = `${prefix}-${sub}-${w}.woff2`;
    cp(src, path.join(outDir, name));
    const range = sub === 'arabic' ? 'U+0600-06FF,U+0750-077F,U+0870-088E,U+0890-0891,U+0897-08E1,U+08E3-08FF,U+200C-200E,U+2010-2011,U+204F,U+2E41,U+FB50-FDFF,U+FE70-FE74,U+FE76-FEFC' : 'U+0000-00FF,U+0131,U+0152-0153,U+02BB-02BC,U+02C6,U+02DA,U+02DC,U+0304,U+0308,U+0329,U+2000-206F,U+20AC,U+2122,U+2191,U+2193,U+2212,U+2215,U+FEFF,U+FFFD';
    css += `@font-face{font-family:'${family}';font-weight:${w};font-display:swap;src:url(${rel}/${name}) format('woff2');unicode-range:${range}}\n`;
  }
  return css;
}

// ---------- النظام ----------
function buildErp() {
  const out = path.join(DIST, 'erp');
  fs.rmSync(out, { recursive: true, force: true }); mk(out);
  const L = logo();
  const files = fs.readdirSync(path.join(SRC, 'erp')).filter(f => /^\d\d-.*\.js$/.test(f)).sort();
  const js = files.map(f => `/* ==== ${f} ==== */\n` + rd(path.join(SRC, 'erp', f))).join('\n');
  const fonts = fontFaces('IBM Plex Sans Arabic', 'ibm-plex-sans-arabic', 'plex', [400, 500, 700], path.join(out, 'vendor/fonts'), 'vendor/fonts');
  let html = rd(path.join(SRC, 'erp/index.template.html'));
  const cfgFile = path.join(SRC, 'erp/cloud.json');
  const cfg = fs.existsSync(cfgFile) ? JSON.parse(rd(cfgFile)) : { url: '', key: '' };
  // ملف الإعداد = كل ملفات الترحيل بالترتيب (نفسه يُنسخ لمجلد releases)
  const mdir = path.join(ROOT, 'supabase/migrations');
  const sql = fs.readdirSync(mdir).filter(f => f.endsWith('.sql')).sort().map(f => rd(path.join(mdir, f))).join('\n\n');
  fs.writeFileSync(path.join(ROOT, 'releases/tadhamon-supabase-setup.sql'), sql);
  const st = new Date(Date.now() + 3 * 3600e3).toISOString().slice(0, 16).replace('T', ' ');
  // الكود في ملف خارجي app.js: سياسة CSP تمنع أي سكربت مضمّن في الصفحة (لا unsafe-inline)
  const appJs = `/* نظام التضامن ERP — البيانات محلياً في IndexedDB ومزامنة سحابية */\nconst LOGO = ${JSON.stringify(L.uri)};\nconst APP_BUILD = ${JSON.stringify(st)};\nconst CLOUD_BUILD = ${JSON.stringify({ url: cfg.url || '', key: cfg.key || '' })};\nconst CLOUD_SQL = ${JSON.stringify(sql)};\n`
    + `if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost')) addEventListener('load', () => navigator.serviceWorker.register('sw.js').catch(() => {}));\n` + js;
  const APPV = Date.now().toString(36);
  fs.writeFileSync(path.join(out, 'app.js'), appJs);
  html = html.replace('/*@@CSS@@*/', () => fonts + rd(path.join(SRC, 'erp/styles.css'))).replace('/*@@VER@@*/', APPV);
  fs.writeFileSync(path.join(out, 'index.html'), html);
  cp(path.join(NM, '@supabase/supabase-js/dist/umd/supabase.js'), path.join(out, 'vendor/supabase.js'));
  cp(path.join(NM, 'html2canvas/dist/html2canvas.min.js'), path.join(out, 'vendor/html2canvas.min.js'));
  cp(path.join(NM, 'jspdf/dist/jspdf.umd.min.js'), path.join(out, 'vendor/jspdf.umd.min.js'));
  cp(path.join(NM, 'xlsx/dist/xlsx.full.min.js'), path.join(out, 'vendor/xlsx.full.min.js'));
  // عامل قراءة Excel المعزول: الملف المرفوع يُحلل خارج ذاكرة التطبيق
  fs.writeFileSync(path.join(out, 'vendor/xlsx-worker.js'), "importScripts('xlsx.full.min.js');\nonmessage = e => { try { const wb = XLSX.read(e.data.buf, e.data.opts || {}); const Sheets = {}; for (const n of wb.SheetNames) Sheets[n] = wb.Sheets[n]; postMessage({ wb: { SheetNames: wb.SheetNames.slice(), Sheets } }); } catch (err) { postMessage({ err: String((err && err.message) || err) }); } };\n");
  cp(path.join(NM, 'jsbarcode/dist/JsBarcode.all.min.js'), path.join(out, 'vendor/jsbarcode.min.js'));
  cp(path.join(NM, 'qrcode-generator/qrcode.js'), path.join(out, 'vendor/qrcode.js'));
  cp(path.join(NM, '@zxing/library/umd/index.min.js'), path.join(out, 'vendor/zxing.min.js'));
  cp(path.join(NM, 'docx/build/index.iife.js'), path.join(out, 'vendor/docx.js'));
  cp(path.join(NM, 'exceljs/dist/exceljs.min.js'), path.join(out, 'vendor/exceljs.min.js'));
  cp(L.file, path.join(out, 'logo.' + L.ext));
  // تثبيت النظام كتطبيق (PWA): أيقونات + بيان + عامل خدمة يفتح النظام بدون نت ويحدّث نفسه عند توفر نسخة جديدة
  for (const s of [192, 512]) cp(path.join(SRC, 'shared/icons/icon-' + s + '.png'), path.join(out, 'icon-' + s + '.png'));
  fs.writeFileSync(path.join(out, 'manifest.webmanifest'), JSON.stringify({ name: 'نظام التضامن الأول للمفروشات', short_name: 'التضامن', lang: 'ar', dir: 'rtl', start_url: './#/home', scope: './', display: 'standalone', background_color: '#ffffff', theme_color: '#07740b',
    icons: [{ src: 'icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' }, { src: 'icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any maskable' }] }, null, 1));
  const ver = Date.now().toString(36), pre = ['./', 'index.html', 'app.js?v=' + APPV, 'logo.' + L.ext, 'icon-192.png', 'icon-512.png', 'manifest.webmanifest', ...fs.readdirSync(path.join(out, 'vendor')).filter(f => /\.(js)$/.test(f)).map(f => 'vendor/' + f)];
  fs.writeFileSync(path.join(out, 'sw.js'), `const C = 'tadhamon-${ver}', PRE = ${JSON.stringify(pre)};
self.addEventListener('install', e => { e.waitUntil(caches.open(C).then(c => c.addAll(PRE)).then(() => self.skipWaiting())); });
self.addEventListener('activate', e => { e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== C).map(k => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener('fetch', e => {
  const r = e.request, u = new URL(r.url);
  if (r.method !== 'GET' || u.origin !== location.origin) return;   // طلبات السحابة لا تمر على التخزين المؤقت أبداً
  if (r.mode === 'navigate' || u.pathname.endsWith('/') || u.pathname.endsWith('index.html')) {
    e.respondWith(fetch(r).then(res => { const cp = res.clone(); caches.open(C).then(c => c.put('index.html', cp)); return res; }).catch(() => caches.match('index.html')));
    return;
  }
  e.respondWith(caches.match(r).then(hit => hit || fetch(r).then(res => { if (res.ok) { const cp = res.clone(); caches.open(C).then(c => c.put(r, cp)); } return res; })));
});
`);
  fs.writeFileSync(path.join(out, '_headers'), `/*\n  X-Frame-Options: DENY\n  X-Content-Type-Options: nosniff\n  Referrer-Policy: no-referrer\n  X-Robots-Tag: noindex, nofollow\n  Permissions-Policy: camera=(self), microphone=(), geolocation=()\n  Content-Security-Policy: default-src 'self'; script-src 'self'; worker-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self'; connect-src 'self' data: blob: https://*.supabase.co wss://*.supabase.co; frame-ancestors 'none'; base-uri 'none'; form-action 'none'\n/sw.js\n  Cache-Control: no-cache\n/index.html\n  Cache-Control: no-cache\n`);
  fs.writeFileSync(path.join(out, 'robots.txt'), 'User-agent: *\nDisallow: /\n');
  console.log('ERP:', files.length, 'ملف JS →', (fs.statSync(path.join(out, 'app.js')).size / 1024).toFixed(0), 'KB');
}

// ---------- الموقع ----------
async function buildSite() {
  const out = path.join(DIST, 'site');
  const srcDir = path.join(SRC, 'site');
  if (!fs.existsSync(path.join(srcDir, 'index.template.html'))) return;
  fs.rmSync(out, { recursive: true, force: true }); mk(out);
  const L = logo();
  const fonts = fontFaces('IBM Plex Sans Arabic', 'ibm-plex-sans-arabic', 'plex', [400, 500, 600], path.join(out, 'fonts'), 'fonts')
    + fontFaces('Alexandria', 'alexandria', 'alexandria', [300, 500, 700], path.join(out, 'fonts'), 'fonts');
  let html = rd(path.join(srcDir, 'index.template.html'));
  html = html.replace('/*@@CONFIG@@*/', () => rd(path.join(srcDir, 'config.js'))).replace('/*@@FONTS@@*/', () => fonts)
    .replace('/*@@CSS@@*/', () => rd(path.join(srcDir, 'styles.css')))
    .replace('/*@@JS@@*/', () => rd(path.join(srcDir, 'app.js')))
    .replace(/@@LOGO@@/g, 'img/logo.' + L.ext);
  fs.writeFileSync(path.join(out, 'index.html'), html);
  mk(path.join(out, 'img'));
  cp(L.file, path.join(out, 'img/logo.' + L.ext));
  for (const f of fs.readdirSync(path.join(srcDir, 'img'))) cp(path.join(srcDir, 'img', f), path.join(out, 'img', f));
  for (const f of ['_headers', 'robots.txt', 'sitemap.xml', '404.html']) if (fs.existsSync(path.join(srcDir, f))) cp(path.join(srcDir, f), path.join(out, f));
  const QR = (await import(path.join(NM, 'qrcode/lib/index.js'))).default;
  const links = { tiktok: 'https://www.tiktok.com/@tadhamon1st', instagram: 'https://www.instagram.com/tadhamon1st', snapchat: 'https://www.snapchat.com/add/tadhamon1st' };
  const todo = Object.entries(links).filter(([k]) => !fs.existsSync(path.join(srcDir, 'img', 'qr-' + k + '.png')));
  for (const [k, url] of todo) {
    const svg = await QR.toString(url, { type: 'svg', margin: 1, color: { dark: '#06600a', light: '#ffffff' } });
    fs.writeFileSync(path.join(out, 'img', 'qr-' + k + '.svg'), svg);
  }
  console.log('Site →', (fs.statSync(path.join(out, 'index.html')).size / 1024).toFixed(0), 'KB');
}

buildErp();
await buildSite();

// حزم الإصدار (عند الطلب فقط حتى لا تتغير الملفات الثنائية مع كل بناء): node tools/build.mjs --release
if (process.argv.includes('--release')) {
  const { execFileSync } = await import('node:child_process');
  for (const [dir, zipName] of [['dist/erp', 'tadhamon-erp.zip'], ['dist/site', 'tadhamon-site.zip']]) {
    const z = path.join(ROOT, 'releases', zipName); fs.rmSync(z, { force: true });
    execFileSync('zip', ['-qrX', z, '.', '-x', '.*'], { cwd: path.join(ROOT, dir) });
    console.log('Release →', zipName, (fs.statSync(z).size / 1024).toFixed(0), 'KB');
  }
}
