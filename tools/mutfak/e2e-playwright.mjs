// Uçtan uca test: Mutfağım (evdekiler, tarif kontrolü, alışveriş listesi, "Yaptım") ve takviyeler.
// Dış ağa hiçbir istek çıkmaz (Firebase yüklenmez, uygulama yerel kayıtla çalışır).
// Çalıştırma: node tools/mutfak/e2e-playwright.mjs [ekran-görüntüsü-klasörü]
// Playwright'ın kurulu olduğu yer: PLAYWRIGHT_MODULES (varsayılan /opt/node22/lib/node_modules/)
import { createRequire } from 'node:module';
import http from 'node:http';
import { readFile, mkdir } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import assert from 'node:assert/strict';

const require = createRequire(process.env.PLAYWRIGHT_MODULES || '/opt/node22/lib/node_modules/');
const { chromium, devices } = require('playwright');
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const SHOTS = process.argv[2] || '';
const FORBIDDEN_PORTS = new Set([8765, 8750, 8771, 8796]);
const LOCAL_KEY = 'spor-defteri-state-v1';
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.json': 'application/json', '.png': 'image/png', '.webp': 'image/webp', '.woff2': 'font/woff2', '.svg': 'image/svg+xml', '.css': 'text/css', '.jpg': 'image/jpeg' };

function freePort() {
  return new Promise((res, rej) => {
    const s = http.createServer();
    s.listen(0, '127.0.0.1', () => { const p = s.address().port; s.close(() => (FORBIDDEN_PORTS.has(p) ? freePort().then(res, rej) : res(p))); });
  });
}
function serve(port) {
  const srv = http.createServer(async (req, res) => {
    try {
      let p = decodeURIComponent(new URL(req.url, 'http://x').pathname);
      if (p === '/') p = '/index.html';
      const f = path.join(ROOT, path.normalize(p));
      if (!f.startsWith(ROOT)) { res.writeHead(403); return res.end(); }
      const body = await readFile(f);
      res.writeHead(200, { 'content-type': TYPES[path.extname(f)] || 'application/octet-stream' });
      res.end(body);
    } catch { res.writeHead(404); res.end(); }
  });
  return new Promise((r) => srv.listen(port, '127.0.0.1', () => r(srv)));
}

const results = [];
const check = async (name, fn) => { try { await fn(); results.push(['OK', name]); } catch (e) { results.push(['HATA', name + ': ' + e.message]); } };
/* tarayıcı Europe/Istanbul saatinde çalışır; günler de o saate göre */
const TZ = 'Europe/Istanbul';
const trKey = (offsetDays) => new Date(Date.now() + offsetDays * 864e5).toLocaleDateString('en-CA', { timeZone: TZ });
const today = trKey(0), yest = trKey(-1);

/* eski sürümden kalma veri: mutfak / takviye alanları yok, bir tarifin metni yok */
const SEED = {
  v: 1,
  settings: { planSets2: true, goalCalories: 2400, goalProtein: 180, goalFat: 80, goalCarb: 260 },
  recipes: [
    { id: 'rc-sote', name: 'Tavuk sote', servings: 2, per: { cal: 450, p: 60, f: 18, c: 12 }, text: '500 gr tavuk göğsü\n2 adet yeşil biber\n2 adet domates\n1 adet soğan\n2 yemek kaşığı zeytinyağı\ntuz, karabiber' },
    { id: 'rc-corba', name: 'Mercimek çorbası', servings: 4, per: { cal: 210, p: 11, f: 7, c: 27 }, text: '1 su bardağı kırmızı mercimek\n1 adet kuru soğan\n1 adet havuç\n1 yemek kaşığı salça\n2 yemek kaşığı tereyağı\n6 su bardağı su\ntuz' },
    { id: 'rc-eski', name: 'Eski tarif', servings: 1, per: { cal: 300, p: 20, f: 10, c: 30 } }
  ],
  days: { [yest]: { nutrition: [{ id: 'n1', name: 'Yulaf, 80 g', calories: 300, protein: 10, fat: 6, carb: 50, meal: 'kahvalti' }], exercises: [], cardio: [] } }
};

const port = await freePort();
const server = await serve(port);
const browser = await chromium.launch();
const base = `http://127.0.0.1:${port}/`;
const allErrors = [];

async function newPage(opts) {
  const ctx = await browser.newContext({ deviceScaleFactor: 2, serviceWorkers: 'block', locale: 'tr-TR', timezoneId: TZ, ...opts });
  const external = [];
  await ctx.route('**/*', async (route) => {
    const url = new URL(route.request().url());
    if (url.hostname === '127.0.0.1' && Number(url.port) === port) {
      if (url.pathname === '/firebase-config.js' || url.pathname === '/ai-config.js') return route.fulfill({ contentType: 'text/javascript', body: '' });
      return route.continue();
    }
    external.push(url.hostname);
    if (/\.js$/.test(url.pathname) || url.hostname === 'www.gstatic.com') return route.fulfill({ contentType: 'text/javascript', body: '' });
    if (/\.css$|fonts\.googleapis/.test(url.href)) return route.fulfill({ contentType: 'text/css', body: '' });
    return route.fulfill({ status: 204, body: '' });
  });
  await ctx.addInitScript((a) => {
    try {
      if (!sessionStorage.getItem('__init')) { sessionStorage.setItem('__init', '1'); localStorage.clear(); localStorage.setItem(a.key, JSON.stringify(a.seed)); }
    } catch (e) {}
  }, { seed: opts.seed || SEED, key: LOCAL_KEY });
  const page = await ctx.newPage();
  const errors = [];
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
  await page.goto(base);
  await page.waitForSelector('.tab-btn');
  return { ctx, page, errors, external };
}
const st = (page) => page.evaluate((k) => JSON.parse(localStorage.getItem(k) || 'null'), LOCAL_KEY);
const act = async (page, sel) => { await page.locator(sel).first().click(); await page.waitForTimeout(120); };
async function shot(page, name, full) {
  if (!SHOTS) return;
  await mkdir(SHOTS, { recursive: true });
  const modal = page.locator('.mk-modal');
  if (!full && await modal.count()) {
    /* modalın tamamı: yüksekliği kısıtlamayı geçici kaldır */
    await page.evaluate(() => { const m = document.querySelector('.mk-modal'); if (m){ m.dataset.mh = m.style.maxHeight; m.style.maxHeight = 'none'; m.closest('.modal-overlay').style.position = 'absolute'; } });
    await modal.screenshot({ path: path.join(SHOTS, name + '.png') });
    await page.evaluate(() => { const m = document.querySelector('.mk-modal'); if (m){ m.style.maxHeight = m.dataset.mh || ''; m.closest('.modal-overlay').style.position = ''; } });
  } else await page.screenshot({ path: path.join(SHOTS, name + '.png'), fullPage: !!full });
}
const dayTotals = (s, k) => (s.days[k] && s.days[k].nutrition || []).reduce((t, n) => ({ cal: t.cal + n.calories, p: t.p + n.protein }), { cal: 0, p: 0 });

try {
  /* ================= ana akış: iPhone 13, açık tema ================= */
  const { ctx, page, errors, external } = await newPage({ ...devices['iPhone 13'], deviceScaleFactor: 2, colorScheme: 'light' });
  await check('eski veri yüklendi (tarifler, dünkü öğün korunuyor)', async () => {
    const s = await page.evaluate(() => document.body.innerText);
    assert.ok(s.length > 100);
    const ls = await st(page);
    assert.equal(ls.recipes.length, 3);
  });
  await act(page, '[data-action="set-tab"][data-tab="nutrition"]');
  await check('Beslenme sekmesinde Mutfağım ve Takviyeler girişi var', async () => {
    assert.equal(await page.locator('.mk-entry-tile').count(), 2);
  });
  await page.evaluate(() => document.querySelector('.mk-entry').scrollIntoView({ block: 'center' }));
  await shot(page, '01-beslenme-giris', false);
  await act(page, '[data-action="mk-open"][data-view="evde"]');
  await shot(page, '02-evde-bos');
  await act(page, '[data-action="mk-staples"]');
  await shot(page, '03-hizli-basla');
  /* "Tavuk göğsü" ve "Domates"in işaretini kaldır: sonra tarifte eksik çıksınlar */
  const names = await page.locator('.mk-crow span').allInnerTexts();
  for (const nm of ['Tavuk göğsü', 'Domates']) { const i = names.indexOf(nm); assert.ok(i >= 0, nm + ' listede yok'); await page.locator('.mk-crow').nth(i).click(); await page.waitForTimeout(60); }
  await act(page, '[data-action="mk-staples-add"]');
  let s = await st(page);
  await check('temel liste evdekilere eklendi (işareti kaldırılanlar hariç)', async () => {
    assert.ok(s.kitchen.pantry.length >= 20);
    assert.ok(!s.kitchen.pantry.some((p) => p.name === 'Tavuk göğsü'));
    assert.ok(s.kitchen.pantry.some((p) => p.name === 'Yumurta' && p.qty === 10 && p.unit === 'adet'));
  });
  await page.fill('#mk-p-in', '1 adet domates, 200 gr tavuk göğsü');
  await page.waitForTimeout(100);
  await check('yazarken önizleme görünüyor', async () => { assert.match(await page.locator('#mk-p-in-pv').innerText(), /Domates/); });
  await act(page, '[data-action="mk-p-add"]');
  s = await st(page);
  await check('hızlı ekleme: "1 adet domates, 200 gr tavuk göğsü"', async () => {
    const t = s.kitchen.pantry.find((p) => p.name === 'Tavuk göğsü');
    assert.ok(t && t.qty === 200 && t.unit === 'g' && t.area === 'buzdolabi');
    assert.ok(s.kitchen.pantry.find((p) => p.name === 'Domates' && p.qty === 1));
  });
  await shot(page, '04-evde-dolu');
  /* bir ürünü düzenle: son kullanma yarın */
  await page.locator('.mk-prow-main', { hasText: 'Yoğurt' }).click();
  await page.fill('#mk-pe-exp', trKey(1));
  await act(page, '[data-action="mk-p-save"]');
  await check('son kullanma uyarısı', async () => { assert.match(await page.locator('.mk-modal').innerText(), /Yarın bozulabilir/); });

  /* ---- tarif kontrolü ---- */
  await act(page, '[data-action="mk-view"][data-view="tarif"]');
  await shot(page, '05-tarifler');
  await page.locator('.mk-rrow-main', { hasText: 'Tavuk sote' }).click();
  await page.waitForTimeout(100);
  await check('Tavuk sote: tavuk az, biber yok, soğan var', async () => {
    const txt = await page.locator('.mk-modal').innerText();
    assert.match(txt, /Malzemeler evde var mı/);
    assert.equal(await page.locator('.mk-irow.is-az', { hasText: 'Tavuk göğsü' }).count(), 1);
    assert.equal(await page.locator('.mk-irow.is-yok', { hasText: 'biber' }).count(), 1);
    assert.equal(await page.locator('.mk-irow.is-var', { hasText: 'Soğan' }).count(), 1);
  });
  await shot(page, '06-tarif-kontrol');
  await act(page, '[data-action="mk-r-serv"][data-dir="1"]');
  await check('porsiyon 3 olunca tavuk ihtiyacı 750 g', async () => { assert.match(await page.locator('.mk-irow', { hasText: 'Tavuk göğsü' }).innerText(), /750 g/); });
  await act(page, '[data-action="mk-r-serv"][data-dir="-1"]');
  await act(page, '[data-action="mk-r-tolist"]');
  s = await st(page);
  await check('eksikler listeye eklendi, kaynağı yazıyor', async () => {
    const t = s.kitchen.list.find((x) => x.name === 'Tavuk göğsü');
    assert.ok(t && t.qty === 300 && t.unit === 'g', JSON.stringify(t));
    assert.deepEqual(t.src, ['Tavuk sote']);
    assert.ok(s.kitchen.list.some((x) => /biber/i.test(x.name) && x.unit === 'adet' && x.qty === 2));
  });
  await act(page, '[data-action="mk-view"][data-view="liste"]');
  await page.fill('#mk-l-in', 'deterjan, 1 kg patates');
  await act(page, '[data-action="mk-l-add"]');
  s = await st(page);
  await check('elle eklenenler doğru reyonda', async () => {
    assert.equal(s.kitchen.list.find((x) => x.name === 'Deterjan').aisle, 'temizlik');
    assert.equal(s.kitchen.list.find((x) => x.name === 'Patates').aisle, 'manav');
  });
  await shot(page, '07-alinacaklar');
  await check('alışveriş satırları en az 44 px', async () => {
    const hs = await page.locator('.mk-srow-main').evaluateAll((els) => els.map((e) => e.getBoundingClientRect().height));
    assert.ok(hs.length && hs.every((h) => h >= 44), hs.join(','));
    const xs = await page.locator('.mk-x').evaluateAll((els) => els.map((e) => e.getBoundingClientRect().width));
    assert.ok(xs.every((w) => w >= 44));
  });
  await page.locator('.mk-srow-main', { hasText: 'Tavuk göğsü' }).click(); await page.waitForTimeout(100);
  await page.locator('.mk-srow-main', { hasText: 'biber' }).click(); await page.waitForTimeout(100);
  await check('işaretlenen reyonun altına iniyor', async () => {
    const rows = await page.locator('.mk-aisle', { hasText: 'Manav' }).locator('.mk-srow').evaluateAll((els) => els.map((e) => e.className));
    assert.ok(rows[rows.length - 1].includes('is-done'), rows.join(' | '));
  });
  await shot(page, '08-alinacaklar-isaretli');
  await act(page, '[data-action="mk-l-finish"]');
  s = await st(page);
  await check('alışveriş bitti: işaretlenenler evdekilere geçti, listeden çıktı', async () => {
    assert.equal(s.kitchen.pantry.find((p) => p.name === 'Tavuk göğsü').qty, 500);
    assert.ok(s.kitchen.pantry.some((p) => /biber/i.test(p.name) && p.qty === 2));
    assert.ok(!s.kitchen.list.some((x) => x.name === 'Tavuk göğsü'));
    assert.ok(s.kitchen.list.some((x) => x.name === 'Deterjan'));
  });

  /* ---- yaptım: evdekilerden düş ---- */
  await act(page, '[data-action="mk-view"][data-view="tarif"]');
  await page.locator('.mk-rrow-main', { hasText: 'Tavuk sote' }).click(); await page.waitForTimeout(100);
  await check('alışverişten sonra sadece alınmayan domates az', async () => {
    assert.equal(await page.locator('.mk-irow.is-yok').count(), 0);
    assert.equal(await page.locator('.mk-irow.is-az').count(), 1);
    assert.equal(await page.locator('.mk-irow.is-az', { hasText: 'Domates' }).count(), 1);
  });
  await act(page, '[data-action="mk-r-cook"]');
  await shot(page, '09-yaptim-onay');
  s = await st(page);
  await check('onaydan önce hiçbir şey düşülmedi', async () => { assert.equal(s.kitchen.pantry.find((p) => p.name === 'Tavuk göğsü').qty, 500); });
  await act(page, '[data-action="mk-cook-ok"]');
  s = await st(page);
  await check('onaylayınca tavuk 0, yumurta aynı, domates azaldı', async () => {
    assert.equal(s.kitchen.pantry.find((p) => p.name === 'Tavuk göğsü').qty, 0);
    assert.equal(s.kitchen.pantry.find((p) => p.name === 'Yumurta').qty, 10);
    assert.ok(s.kitchen.pantry.find((p) => p.name === 'Domates').qty < 1000);
  });

  /* ---- haftalık plan ---- */
  await act(page, '[data-action="mk-r-back"]');
  await page.locator('[data-action="mk-w-toggle"][data-id="rc-sote"]').click(); await page.waitForTimeout(80);
  await page.locator('[data-action="mk-w-toggle"][data-id="rc-corba"]').click(); await page.waitForTimeout(80);
  await check('eski tarif haftaya eklenemiyor (malzeme yok)', async () => { assert.ok(await page.locator('[data-action="mk-w-toggle"][data-id="rc-eski"]').isDisabled()); });
  await shot(page, '10-bu-hafta');
  await act(page, '[data-action="mk-w-tolist"]');
  s = await st(page);
  await check('haftalık liste: tekrar eden malzeme birleşti, havuç ve tavuk var', async () => {
    const t = s.kitchen.list.filter((x) => x.name === 'Tavuk göğsü');
    assert.equal(t.length, 1); assert.equal(t[0].qty, 500); assert.deepEqual(t[0].src, ['Tavuk sote']);
    assert.ok(s.kitchen.list.some((x) => x.name === 'Havuç' && x.src.includes('Mercimek çorbası')));
  });
  await act(page, '[data-action="mk-view"][data-view="liste"]');
  await shot(page, '11-haftalik-liste');

  /* ---- takviyeler ---- */
  await act(page, '[data-action="mk-view"][data-view="takviye"]');
  await shot(page, '12-takviye-bos');
  for (const lib of ['whey', 'd3', 'kreatin', 'multivitamin']) {
    await act(page, '[data-action="mk-s-pick"]');
    await act(page, `[data-action="mk-s-new"][data-lib="${lib}"]`);
    if (lib === 'd3') { await page.fill('#mk-se-dose', '4000'); await page.fill('[data-micro="d"]', '4000'); }
    if (lib === 'whey') await shot(page, '13-takviye-form');
    await act(page, '[data-action="mk-se-save"]');
  }
  s = await st(page);
  await check('dört takviye eklendi', async () => { assert.equal(s.supps.items.length, 4); });
  await check('D vitamini üst sınır uyarısı (4000 + multivitamin 800)', async () => { assert.match(await page.locator('.mk-warn').innerText(), /D vitamini/); });
  const before = dayTotals(s, today);
  await page.locator('.mk-sup', { hasText: 'Whey' }).click(); await page.waitForTimeout(150);
  s = await st(page);
  const afterTake = dayTotals(s, today);
  await check('whey işaretlenince günün kalorisine eklendi', async () => {
    assert.equal(afterTake.cal - before.cal, 118);
    assert.ok(Math.abs(afterTake.p - before.p - 22.5) < 0.01);
    assert.ok(s.days[today].nutrition.some((n) => n.suppRef && /Whey/.test(n.name)));
  });
  await page.locator('.mk-sup', { hasText: 'Kreatin' }).click(); await page.waitForTimeout(100);
  await shot(page, '14-takviye-bugun');
  await page.locator('.mk-sup', { hasText: 'Whey' }).click(); await page.waitForTimeout(150);
  s = await st(page);
  await check('işaret kalkınca kalori geri alındı', async () => { assert.deepEqual(dayTotals(s, today), before); assert.equal(s.days[today].supps[Object.keys(s.days[today].supps)[0]], 1); });
  await page.locator('.mk-sup', { hasText: 'Whey' }).click(); await page.waitForTimeout(150);
  await act(page, '[data-action="mk-s-info"][data-id="kreatin"]');
  await shot(page, '15-bilgi-kreatin');
  await check('bilgi sayfasında uyarı metni var', async () => { assert.match(await page.locator('.mk-modal').innerText(), /Bu bilgi tavsiye değildir/); });
  await act(page, 'button[data-action="close-mk"]');
  await check('Beslenme toplamı takviyeyi içeriyor ve öğünlerde görünüyor', async () => {
    assert.match(await page.locator('.nut-meals').innerText(), /Whey/);
  });
  await page.evaluate(() => document.querySelector('.nut-meals').scrollIntoView({ block: 'center' }));
  await shot(page, '16-beslenme-sonra', false);
  await act(page, '[data-action="set-tab"][data-tab="home"]');
  await check('Bugün kartı: takviyeler', async () => { assert.equal(await page.locator('.mk-home').count(), 1); });
  await page.locator('.mk-home').scrollIntoViewIfNeeded();
  if (SHOTS) await page.locator('.mk-home').screenshot({ path: path.join(SHOTS, '17-bugun-karti.png') });
  await page.locator('.mk-hchip', { hasText: 'D3' }).click(); await page.waitForTimeout(100);
  s = await st(page);
  await check('Bugün kartından işaretlenebiliyor', async () => { assert.ok(Object.keys(s.days[today].supps).length >= 3); });
  await page.reload(); await page.waitForSelector('.tab-btn');
  s = await st(page);
  await check('yeniden yüklemede veriler duruyor', async () => { assert.ok(s.kitchen.pantry.length > 20 && s.supps.items.length === 4 && s.days[today].supps); });
  await check('dış adreslere giden her istek engellendi (sadece yazı tipi ve Firebase)', async () => {
    const odd = [...new Set(external)].filter((h) => !/^(fonts\.googleapis\.com|fonts\.gstatic\.com|www\.gstatic\.com)$/.test(h));
    assert.deepEqual(odd, []);
  });
  allErrors.push(...errors.map((e) => 'iphone: ' + e));
  const savedState = s;
  await ctx.close();

  /* ================= görünüm: 340 px, 1440 px; açık ve koyu ================= */
  for (const [label, vp, scheme] of [['340-acik', { width: 340, height: 760 }, 'light'], ['340-koyu', { width: 340, height: 760 }, 'dark'], ['1440-acik', { width: 1440, height: 900 }, 'light'], ['1440-koyu', { width: 1440, height: 900 }, 'dark'], ['iphone-koyu', null, 'dark']]) {
    const o = vp ? { viewport: vp, colorScheme: scheme, seed: savedState } : { ...devices['iPhone 13'], deviceScaleFactor: 2, colorScheme: scheme, seed: savedState };
    const r = await newPage(o);
    await act(r.page, '[data-action="set-tab"][data-tab="nutrition"]');
    for (const v of ['evde', 'liste', 'tarif', 'takviye']) {
      await act(r.page, `[data-action="mk-open"][data-view="evde"]`);
      await act(r.page, `[data-action="mk-view"][data-view="${v}"]`);
      await check(`${label} ${v}: yatay taşma yok`, async () => {
        const ov = await r.page.evaluate(() => { const m = document.querySelector('.mk-modal'); return m.scrollWidth - m.clientWidth; });
        assert.ok(ov <= 1, 'taşma ' + ov);
      });
      if (['340-acik', '340-koyu', '1440-koyu', 'iphone-koyu'].includes(label) || v === 'liste') await shot(r.page, `20-${label}-${v}`);
      await act(r.page, 'button[data-action="close-mk"]');
    }
    if (label.startsWith('1440')){ await r.page.evaluate(() => { window.scrollTo(0, 0); document.querySelector('.mk-entry').scrollIntoView({ block: 'center' }); }); await shot(r.page, `21-${label}-beslenme`, false); }
    allErrors.push(...r.errors.map((e) => label + ': ' + e));
    await r.ctx.close();
  }
  await check('konsolda hata yok', async () => { assert.deepEqual(allErrors, []); });
} finally {
  await browser.close();
  server.close();
}
let bad = 0;
for (const [k, n] of results) { if (k !== 'OK') bad++; console.log((k === 'OK' ? '✓ ' : '✗ ') + n); }
console.log(bad ? `\n${bad} kontrol başarısız` : `\nHepsi geçti (${results.length})`);
process.exit(bad ? 1 : 0);
