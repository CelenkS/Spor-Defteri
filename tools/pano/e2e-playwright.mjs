// Sporcu panosu uçtan uca kontrol: gerçekçi 3 aylık veriyle ve boş veriyle; iPhone 13, 340 px, 1300 px, 1920 px; açık ve koyu tema.
// Dış ağ tamamen kapalı (Firebase yüklenmez, uygulama "bu cihazda" modunda çalışır).
// Çalıştırma: node tools/pano/e2e-playwright.mjs [ekran-görüntüsü-klasörü]
import { createRequire } from 'node:module';
import http from 'node:http';
import { readFile, mkdir } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { makeState, EMPTY_STATE } from './fixture.mjs';

const require = createRequire(process.env.PLAYWRIGHT_MODULES || '/opt/node22/lib/node_modules/');
const { chromium, devices } = require('playwright');
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const SHOTS = process.argv[2] || '';
const FORBIDDEN_PORTS = new Set([8765, 8750, 8771, 8796]);
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.json': 'application/json', '.png': 'image/png', '.webp': 'image/webp', '.woff2': 'font/woff2', '.svg': 'image/svg+xml', '.jpg': 'image/jpeg', '.css': 'text/css; charset=utf-8' };

function freePort() {
  return new Promise((res, rej) => { const s = http.createServer(); s.listen(0, '127.0.0.1', () => { const p = s.address().port; s.close(() => (FORBIDDEN_PORTS.has(p) ? freePort().then(res, rej) : res(p))); }); });
}
function serve(port) {
  const srv = http.createServer(async (req, res) => {
    try {
      let p = decodeURIComponent(new URL(req.url, 'http://x').pathname); if (p === '/') p = '/index.html';
      const f = path.join(ROOT, path.normalize(p)); if (!f.startsWith(ROOT)) { res.writeHead(403); return res.end(); }
      const body = await readFile(f); res.writeHead(200, { 'content-type': TYPES[path.extname(f)] || 'application/octet-stream' }); res.end(body);
    } catch { res.writeHead(404); res.end(); }
  });
  return new Promise((r) => srv.listen(port, '127.0.0.1', () => r(srv)));
}

const results = [];
const check = async (name, fn) => { try { await fn(); results.push(['OK', name]); } catch (e) { results.push(['HATA', name + ': ' + (e && e.message ? e.message.split('\n')[0] : e)]); } };
const ok = (c, m) => { if (!c) throw new Error(m || 'koşul sağlanmadı'); };

const VIEWS = [
  ['iphone13', { ...devices['iPhone 13'] }],
  ['w340', { viewport: { width: 340, height: 720 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 }],
  ['w1300', { viewport: { width: 1300, height: 860 } }],
  ['w1920', { viewport: { width: 1920, height: 1080 } }]
];

const port = await freePort();
const server = await serve(port);
const browser = await chromium.launch();
if (SHOTS) await mkdir(SHOTS, { recursive: true });
const shot = async (page, name, full) => {
  if (!SHOTS) return;
  // pano sabit konumlu bir katman; tam sayfa görüntü için geçici olarak akışa alınır
  const pano = full && (await page.evaluate(() => { const p = document.getElementById('pano'); if (!p || p.hidden) return false; const st = document.createElement('style'); st.id = 'shot-css'; st.textContent = '#root{display:none!important} .pano{position:relative!important;inset:auto!important;overflow:visible!important;min-height:100vh} html.pano-open,html.pano-open body{overflow:visible!important} .pn-top{position:relative!important} .pn-dock{display:none!important}'; document.head.appendChild(st); return true; }));
  await page.screenshot({ path: path.join(SHOTS, name + '.png'), fullPage: !!full });
  if (pano) await page.evaluate(() => { const st = document.getElementById('shot-css'); if (st) st.remove(); });
};

async function overflow(page) {
  return page.evaluate(() => {
    const vw = document.documentElement.clientWidth, bad = [];
    const pano = document.getElementById('pano');
    const scope = pano && !pano.hidden ? pano : document.getElementById('root');
    if (pano && !pano.hidden && pano.scrollWidth > pano.clientWidth + 1) bad.push('pano scrollWidth ' + pano.scrollWidth + ' > ' + pano.clientWidth);
    if (document.documentElement.scrollWidth > vw + 1) bad.push('sayfa scrollWidth ' + document.documentElement.scrollWidth);
    scope.querySelectorAll('.pn-card, .pn-card *, .tab-lede, .tab-lede *, .pano-entry, .pano-entry *').forEach((el) => {
      if (el.closest('.pn-tip') || el.closest('.quick-add-row, .exlib-groups, .tab-sub-row')) return;
      const r = el.getBoundingClientRect(); if (r.width && (r.right > vw + 1 || r.left < -1)) bad.push((el.className && el.className.baseVal !== undefined ? el.className.baseVal : el.className) + ' ' + Math.round(r.left) + '–' + Math.round(r.right));
    });
    return bad.slice(0, 5);
  });
}
async function smallTargets(page) {
  return page.evaluate(() => {
    const out = [];
    document.querySelectorAll('#pano button, #pano select, #pano input, .tab-lede button, .pano-entry').forEach((el) => {
      const r = el.getBoundingClientRect(); if (r.width && r.height && (r.height < 39.5 || r.width < 39.5)) out.push((el.textContent || el.getAttribute('aria-label') || el.tagName).trim().slice(0, 24) + ' ' + Math.round(r.width) + '×' + Math.round(r.height));
    });
    return out.slice(0, 5);
  });
}

async function run(viewName, opts, theme, data, label) {
  const ctx = await browser.newContext({ ...opts, deviceScaleFactor: 2, serviceWorkers: 'block', locale: 'tr-TR', timezoneId: 'Europe/Istanbul', reducedMotion: viewName === 'w340' ? 'reduce' : 'no-preference' });
  const errors = [];
  await ctx.route('**/*', (route) => {
    const u = new URL(route.request().url());
    if (u.hostname === '127.0.0.1' && Number(u.port) === port) {
      if (u.pathname === '/firebase-config.js' || u.pathname === '/ai-config.js') return route.fulfill({ contentType: 'text/javascript', body: '' });
      return route.continue();
    }
    return route.fulfill({ status: 204, body: '' }); // dış ağ yok
  });
  await ctx.addInitScript(([s, t]) => { if (!sessionStorage.getItem('pano-e2e')) { localStorage.clear(); localStorage.setItem('spor-defteri-state-v1', JSON.stringify(s)); localStorage.setItem('spor-defteri-theme-v1', t); sessionStorage.setItem('pano-e2e', '1'); } }, [data, theme]);
  const page = await ctx.newPage();
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
  await page.goto(`http://127.0.0.1:${port}/`);
  await page.waitForSelector('.pano-entry');
  const tag = `${label} ${viewName} ${theme}`;
  const isDesk = viewName.startsWith('w1');

  await check(`${tag}: Bugün kartı ve başlık düğmesi`, async () => {
    ok(await page.isVisible('.pano-entry'), 'giriş kartı yok');
    ok(await page.isVisible('.app-header [data-action="open-pano"]'), 'başlık düğmesi yok');
    ok((await overflow(page)).length === 0, (await overflow(page)).join('; '));
  });
  for (const tab of ['workout', 'cardio', 'body', 'nutrition']) {
    await page.click(`[data-action="set-tab"][data-tab="${tab}"]`);
    await page.waitForTimeout(120);
    await check(`${tag}: ${tab} sekmesi başlığı`, async () => {
      const t = await page.$eval('.tab-lede .tl-h', (e) => e.textContent).catch(() => null);
      if (label === 'boş' && tab === 'nutrition') ok(t === null, 'boş beslenmede başlık gizli olmalı');
      else ok(t && t.length > 10 && !/undefined|NaN|null/.test(t), 'başlık: ' + t);
      const o = await overflow(page); ok(o.length === 0, o.join('; '));
    });
    if (SHOTS && viewName === 'iphone13' && theme === 'light' && label === 'veri') await shot(page, `sonra-${tab}-iphone`);
  }
  await page.click('[data-action="set-tab"][data-tab="home"]');
  await page.waitForTimeout(100);
  if (SHOTS && theme === 'light' && label === 'veri' && viewName === 'iphone13') { await page.evaluate(() => document.querySelector('.pano-entry').scrollIntoView({ block: 'center' })); await shot(page, 'sonra-home-iphone-kart'); await page.evaluate(() => window.scrollTo(0, 0)); }

  // panoyu aç
  await page.click('.pano-entry');
  await page.waitForSelector('#pano:not([hidden]) .pn-dock');
  await check(`${tag}: pano açıldı, Kuvvet bölümü`, async () => {
    const h = await page.$eval('.pn-h1', (e) => e.textContent);
    ok(h && !/undefined|NaN/.test(h), h);
    ok(await page.isVisible('#pn-kas svg[aria-label*="ısı haritası"]'), 'vücut haritası yok');
    if (label === 'veri') ok((await page.$$('#pn-kas [data-g][data-lv="3"], #pn-kas [data-g][data-lv="4"], #pn-kas [data-g][data-lv="2"]')).length > 0, 'renkli kas yok');
    if (label === 'veri') ok(/Epley/.test(await page.textContent('#pn-guc')), 'güç dipnotu yok');
  });
  for (const sec of ['kuvvet', 'yuk', 'plan']) {
    await page.click(`.pn-dock [data-v="${sec}"]`);
    await page.waitForTimeout(80);
    await check(`${tag}: ${sec} taşma yok, hedef boyutları`, async () => {
      const o = await overflow(page); ok(o.length === 0, o.join('; '));
      const s = await smallTargets(page); ok(s.length === 0, 'küçük: ' + s.join(', '));
      const txt = await page.textContent('#pn-main'); ok(!/undefined|NaN|\[object/.test(txt), 'bozuk metin');
    });
    if (SHOTS && ((viewName === 'iphone13') || (isDesk && viewName === 'w1300'))) await shot(page, `pano-${label}-${sec}-${viewName}-${theme}`, true);
  }
  await page.click('.pn-dock [data-v="kuvvet"]');
  if (label === 'veri') {
    await check(`${tag}: kas satırına dokununca setleri açılır`, async () => {
      await page.click('.pn-mrow >> nth=0');
      ok(await page.isVisible('.pn-mdetail'), 'detay yok');
      ok((await page.$$('.pn-mdetail div')).length > 0, 'hareket yok');
    });
    await check(`${tag}: haritada kasa dokunma seçer`, async () => {
      const g = await page.$eval('#pn-kas [data-g][data-lv="3"], #pn-kas [data-g][data-lv="4"]', (e) => e.getAttribute('data-g'));
      await page.click(`#pn-kas [data-g="${g}"] >> nth=0`, { force: true });
      ok(await page.$eval('.pn-mrow.is-on .pn-mname', (e) => e.textContent) === g, 'seçilen kas farklı');
    });
    await check(`${tag}: 7/28 gün değişir`, async () => {
      const a = await page.textContent('#pn-kas .pn-big b');
      await page.click('#pn-kas [data-pn="range"][data-v="7"]');
      const b = await page.textContent('#pn-kas .pn-big b');
      ok(a !== b, a + ' = ' + b);
      ok(/Son 7 günde/.test(await page.textContent('.pn-h1')), 'başlık 7 güne geçmedi');
      await page.click('#pn-kas [data-pn="range"][data-v="28"]');
    });
    await check(`${tag}: hareket seçimi ve 1RM ipucu`, async () => {
      const chips = await page.$$('#pn-guc .pn-chips button');
      ok(chips.length >= 2, 'çip yok');
      await chips[1].click();
      const sel = await page.$eval('#pn-guc .pn-chips button.is-on', (e) => e.textContent);
      ok((await page.textContent('#pn-guc .pn-sent')).startsWith(sel), 'başlık seçilen hareketi göstermiyor');
      await page.$eval('#pn-guc .pn-chart', (e) => e.scrollIntoView({ block: 'center' }));
      const box = await page.$eval('#pn-guc .pn-chart', (e) => { const r = e.getBoundingClientRect(); return { x: r.left, y: r.top, w: r.width, h: r.height }; });
      if (isDesk) await page.mouse.move(box.x + box.w * 0.6, box.y + box.h / 2); else await page.touchscreen.tap(box.x + box.w * 0.6, box.y + box.h / 2);
      await page.waitForTimeout(60);
      ok(await page.isVisible('#pn-guc .pn-tip'), 'ipucu görünmedi');
      ok(/kg/.test(await page.textContent('#pn-guc .pn-tip')), 'ipucunda kg yok');
      if (SHOTS && (viewName === 'iphone13' || viewName === 'w1300') && theme === 'light') await shot(page, `pano-ipucu-${viewName}`);
    });
    await check(`${tag}: klavye ile grafikte gezinme`, async () => {
      await page.focus('#pn-hacim .pn-chart');
      await page.keyboard.press('ArrowLeft');
      ok(await page.isVisible('#pn-hacim .pn-tip'), 'klavyeyle ipucu yok');
      ok(/haftası/.test(await page.textContent('#pn-hacim .pn-tip')), 'hafta bilgisi yok');
    });
    await check(`${tag}: hacim kg/set`, async () => {
      await page.click('#pn-hacim [data-pn="vol"][data-v="set"]');
      ok(/set/.test(await page.textContent('#pn-hacim .pn-big')), 'set görünmedi');
      await page.click('#pn-hacim [data-pn="vol"][data-v="kg"]');
    });
    await page.click('.pn-dock [data-v="yuk"]');
    await check(`${tag}: yük "?" açıklaması`, async () => {
      ok(await page.isHidden('#pn-load-info'), 'açıklama baştan açık');
      await page.click('#pn-yuk [data-pn="info"]');
      ok(await page.isVisible('#pn-load-info'), 'açıklama açılmadı');
      ok(/Tahmini/.test(await page.textContent('#pn-yuk .pn-foot')), 'tahmini notu yok');
      ok((await page.$$('#pn-kardiyo .pn-donut circle')).length >= 2, 'halka dilimi yok');
    });
    if (SHOTS && viewName === 'iphone13' && theme === 'light') await shot(page, 'pano-yuk-acik-iphone', true);
    await page.click('.pn-dock [data-v="plan"]');
    await check(`${tag}: tutarlılık takvimi ve sıradaki antrenman`, async () => {
      ok((await page.$$('.pn-cal-d')).length >= 28, 'takvim eksik');
      ok((await page.$$('.pn-wk')).length === 12, 'hafta şeridi eksik');
      ok((await page.$$('.pn-next li')).length >= 3, 'sıradaki liste boş');
      ok(/kg ×/.test(await page.textContent('.pn-next')), 'hedef ağırlık yok');
    });
  }
  await page.click('.pn-dock [data-v="plan"]');
  await check(`${tag}: hedef kaydet, geri say, kaldır`, async () => {
    await page.fill('.pn-goal-form input[name="name"]', 'Yarı maraton');
    await page.click('.pn-goal-form button[type="submit"]');
    ok(/Bir tarih seç/.test(await page.textContent('.pn-err')), 'tarihsiz kaydedildi');
    const ds = await page.evaluate(() => { const d = new Date(); d.setDate(d.getDate() + 100); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); });
    await page.fill('.pn-goal-form input[name="date"]', ds);
    await page.click('.pn-goal-form button[type="submit"]');
    await page.waitForSelector('#pn-hedef .pn-big');
    ok((await page.textContent('#pn-hedef .pn-big b')) === '100', 'gün sayısı: ' + (await page.textContent('#pn-hedef .pn-big b')));
    ok(/Yarı maraton: 100 gün kaldı/.test(await page.textContent('#pn-hedef .pn-sent')), 'başlık yok');
    await page.waitForTimeout(1200);
    const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('spor-defteri-state-v1')).settings.panoGoal);
    ok(saved && saved.date === ds && saved.name === 'Yarı maraton', 'kaydedilmedi: ' + JSON.stringify(saved));
    if (SHOTS && (viewName === 'iphone13' || viewName === 'w1300') && theme === 'light' && label === 'veri') await shot(page, `pano-hedef-${viewName}`, true);
    await page.click('#pn-hedef [data-pn="goaledit"]');
    await page.click('#pn-hedef [data-pn="goaldel"]');
    ok(await page.isVisible('.pn-goal-form'), 'kaldırılmadı');
  });
  await check(`${tag}: Esc kapatır, geri tuşu kapatır`, async () => {
    await page.keyboard.press('Escape');
    ok(await page.isHidden('#pano'), 'Esc ile kapanmadı');
    await page.click('.app-header [data-action="open-pano"]');
    ok(await page.isVisible('#pano'), 'başlık düğmesiyle açılmadı');
    await page.goBack();
    await page.waitForTimeout(150);
    ok(await page.isHidden('#pano'), 'geri ile kapanmadı');
    ok(await page.isVisible('.pano-entry'), 'uygulama kayboldu');
  });
  if (label === 'boş') {
    await check(`${tag}: boş durumlar davet ediyor`, async () => {
      await page.click('.pano-entry');
      await page.click('.pn-dock [data-v="kuvvet"]');
      ok(/Kas haritan boş/.test(await page.textContent('.pn-h1')), 'boş başlık yok');
      ok(await page.isVisible('#pn-guc .pn-empty'), 'güç boş durumu yok');
      await page.click('#pn-guc [data-pn="go"]');
      ok(await page.isHidden('#pano'), 'kapanmadı');
      ok(await page.isVisible('.tab-btn.is-active[data-tab="workout"]'), 'antrenmana gitmedi');
    });
  }
  await check(`${tag}: konsol hatası yok`, async () => ok(errors.length === 0, errors.slice(0, 3).join(' | ')));
  await ctx.close();
}

let exitCode = 0;
try {
  const data = makeState(new Date());
  for (const [vn, vo] of VIEWS) for (const theme of ['light', 'dark']) {
    await run(vn, vo, theme, data, 'veri');
    await run(vn, vo, theme, EMPTY_STATE, 'boş');
  }
} catch (e) { results.push(['HATA', 'beklenmeyen: ' + e.message]); }
finally { await browser.close(); server.close(); }
const bad = results.filter((r) => r[0] !== 'OK');
for (const r of bad) console.log(r[0] + '  ' + r[1]);
console.log(`${results.length - bad.length} / ${results.length} kontrol geçti`);
if (bad.length) exitCode = 1;
process.exit(exitCode);
