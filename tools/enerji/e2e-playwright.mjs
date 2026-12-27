// Uçtan uca test: "Bugünkü enerjin" kaydırıcısı ve hızlı ekleme.
// Dış ağa hiçbir istek çıkmaz (Firebase boş, uygulama yerel modda çalışır). Saat sahte: Pazartesi 21 Aralık 2026.
// Çalıştırma: node tools/enerji/e2e-playwright.mjs [ekran-görüntüsü-klasörü]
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
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.webp': 'image/webp', '.woff2': 'font/woff2', '.svg': 'image/svg+xml' };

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

const NOW = new Date(2026, 11, 21, 10, 0, 0); // Pazartesi
const pe = (id, name, sets = 2) => ({ id, name, sets, repMin: 8, repMax: 12, targetWeight: null });
const seed = {
  v: 1,
  settings: { planSets2: true, workoutGoalPerWeek: 4, sleepGoalHours: 8 },
  plan: { 1: 'push', 2: 'rest', 3: 'pull', 4: 'legs', 5: 'upper', 6: 'rest', 0: 'rest' },
  exercisePlans: {
    push: [pe('p1', 'Chest Press Machine'), pe('p2', 'Incline Chest Press Machine'), pe('p3', 'Pec Deck'), pe('p4', 'Machine Shoulder Press'), pe('p5', 'Lateral Raise Machine'), pe('p6', 'Rope Pushdown'), pe('p7', 'Overhead Rope Extension')],
    pull: [pe('l1', 'Lat Pulldown'), pe('l2', 'Seated Cable Row'), pe('l3', 'Reverse Pec Deck'), pe('l4', 'Machine Preacher Curl')],
    legs: [pe('g1', 'Leg Press', 3), pe('g2', 'Smith Machine Squat', 3), pe('g3', 'Leg Extension'), pe('g4', 'Standing Calf Raise')],
    upper: [pe('u1', 'Chest Supported Row'), pe('u2', 'Lat Pulldown'), pe('u3', 'Cable Curl')]
  },
  routineGroups: [{ id: 'sabah', name: 'Sabah', color: '--c-orange' }, { id: 'aksam', name: 'Akşam', color: '--c-blue' }, { id: 'ev', name: 'Ev ve iş', color: '--c-sand' }],
  routines: [
    { id: 'r-kahvalti', group: 'sabah', name: 'Kahvaltı', time: '08:00', days: [0, 1, 2, 3, 4, 5, 6] },
    { id: 'r-vitamin', group: 'sabah', name: 'Vitaminler', time: null, days: [0, 1, 2, 3, 4, 5, 6] },
    { id: 'r-cilt', group: 'aksam', name: 'Cilt bakımı', time: null, days: [0, 1, 2, 3, 4, 5, 6] },
    { id: 'r-oda', group: 'ev', name: 'Odayı topla', time: null, days: [1] }
  ],
  mealPlan: [], days: { '2026-12-21': { sleepHours: 5, exercises: [], cardio: [], agenda: [{ id: 'a1', time: '14:00', text: 'Market', done: false }] } }
};

const results = [];
const check = async (name, fn) => { try { await fn(); results.push(['OK', name]); } catch (e) { results.push(['HATA', name + ': ' + e.message.split('\n')[0]]); } };

const port = await freePort();
const server = await serve(port);
const browser = await chromium.launch();
const external = [];
const VIEWS = [
  { name: 'iphone13', opts: { ...devices['iPhone 13'] } },
  { name: '340', opts: { viewport: { width: 340, height: 760 }, isMobile: true, hasTouch: true } },
  { name: '1440', opts: { viewport: { width: 1440, height: 960 } } }
];
try {
  for (const v of VIEWS) {
    for (const theme of ['light', 'dark']) {
      const tag = v.name + '-' + theme;
      const ctx = await browser.newContext({ ...v.opts, deviceScaleFactor: 2, serviceWorkers: 'block', locale: 'tr-TR', timezoneId: 'Europe/Istanbul', colorScheme: theme });
      await ctx.route('**/*', (route) => {
        const url = new URL(route.request().url());
        if (url.hostname === '127.0.0.1' && Number(url.port) === port) {
          if (url.pathname === '/firebase-config.js' || url.pathname === '/ai-config.js') return route.fulfill({ contentType: 'text/javascript', body: '' });
          return route.continue();
        }
        external.push(url.hostname);
        if (/\.js($|\?)/.test(url.pathname)) return route.fulfill({ contentType: 'text/javascript', body: '' });
        if (/\.css|css2/.test(url.pathname + url.search)) return route.fulfill({ contentType: 'text/css', body: '' });
        return route.fulfill({ status: 204, body: '' });
      });
      await ctx.addInitScript((a) => {
        try {
          if (!sessionStorage.getItem('__init')) {
            sessionStorage.setItem('__init', '1');
            localStorage.clear();
            localStorage.setItem(a.key, JSON.stringify(a.seed));
            localStorage.setItem('spor-defteri-theme-v1', a.theme);
          }
        } catch (e) {}
      }, { seed, key: LOCAL_KEY, theme });
      const page = await ctx.newPage();
      await page.clock.setFixedTime(NOW);
      const errors = [];
      page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
      page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
      await page.goto(`http://127.0.0.1:${port}/`);
      await page.waitForSelector('.tab-btn[data-tab="workout"]');
      const state = () => page.evaluate((k) => JSON.parse(localStorage.getItem(k) || 'null'), LOCAL_KEY);
      const shot = async (n, full) => { if (SHOTS) await page.screenshot({ path: path.join(SHOTS, tag + '-' + n + '.png'), fullPage: !!full }); };
      const content = () => page.evaluate(() => document.getElementById('content').innerText);

      // --- Antrenman sekmesi ---
      await page.click('.tab-btn[data-tab="workout"]');
      await page.waitForSelector('.en-card[data-key="2026-12-21"]');
      await page.waitForTimeout(250);
      const base = await content();
      const planBefore = JSON.stringify((await state()).exercisePlans);
      await check(tag + ': Tam günde plan aynen ve öneri görünür', async () => {
        assert.match(base, /Tam gün\. Hepsi sığıyor\./);
        assert.equal(await page.locator('.en-list').count(), 0, 'Tam günde eski liste kullanılır');
        assert.match(base, /Öneri: Yarım/);
      });
      await shot('antrenman-100');
      await page.locator('.en-card input[type="range"]').first().fill('15');
      await page.waitForTimeout(450);
      await check(tag + ': enerji 15 → kısa sürüm', async () => {
        const t = await content();
        assert.match(t, /Düşük enerji\. Küçük şeyler, sonra dinlen\./);
        assert.match(t, /Kısa sürüm/);
        assert.match(t, /Sonra dinlen\./);
        assert.match(t, /Daha hafif günlere kaydı/);
        assert.equal(await page.locator('.en-list:not(.is-dim) .plan-swap-row').count(), 2);
        const s = await state();
        assert.equal(s.days['2026-12-21'].energy, 15);
        assert.equal(JSON.stringify(s.exercisePlans), planBefore, 'plan değişmedi');
      });
      await shot('antrenman-15', true);
      // önemli işareti: kaydırılan bir hareketi yıldızla → bugüne geri gelir
      await page.locator('.en-list.is-dim .en-pin').first().click();
      await page.waitForTimeout(300);
      await check(tag + ': yıldız hareketi bugünde tutar', async () => {
        assert.equal(await page.locator('.en-list:not(.is-dim) .plan-swap-row').count(), 3);
        assert.equal((await state()).enerji.pinEx.length, 1);
      });
      await page.locator('.en-list:not(.is-dim) .en-pin.is-on').first().click();
      await page.waitForTimeout(200);
      // hafta görünümü: hedef günde rozet
      await page.click('.period-btn[data-period="week"]');
      await page.waitForTimeout(250);
      await check(tag + ': hafta şeridinde "bugünden" rozeti', async () => {
        assert.ok(await page.locator('.wpd-en.is-in').count() >= 1);
        assert.equal(await page.locator('.wpd-en.is-dusuk').count(), 1);
      });
      await shot('hafta-15');
      await page.locator('.week-plan-day:has(.wpd-en.is-in)').first().click();
      await page.waitForTimeout(300);
      await check(tag + ': hedef günde "bugünden" etiketiyle görünür', async () => {
        const t = await page.evaluate(() => document.body.innerText);
        assert.match(t, /Başka günden gelenler/);
        assert.match(t, /BUGÜNDEN|bugünden/);
      });
      await shot('hedef-gun', false);
      await page.keyboard.press('Escape');
      await page.evaluate(() => { const b = document.querySelector('[data-action="close-day"]'); if (b) b.click(); });
      await page.waitForTimeout(150);
      // hedef günü aç: "bugünden" etiketi
      await page.click('.period-btn[data-period="day"]');
      await page.waitForTimeout(150);
      // 15 → 100: birebir geri
      await page.locator('.en-card input[type="range"]').first().fill('100');
      await page.waitForTimeout(450);
      await check(tag + ': enerji 100→15→100 birebir geri', async () => {
        const after = await content();
        assert.equal(after, base);
        const s = await state();
        assert.ok(!('energy' in s.days['2026-12-21']));
        assert.equal(JSON.stringify(s.exercisePlans), planBefore);
      });
      // Yarım + hızlı seçim düğmesi
      await page.click('.en-snap[data-v="50"]');
      await page.waitForTimeout(300);
      await check(tag + ': Yarım düğmesi', async () => {
        assert.match(await content(), /Yarım gün\. Önemli olan kalıyor\./);
        assert.equal((await state()).days['2026-12-21'].energy, 50);
      });
      await shot('antrenman-50');
      // pilin üstünde sürükleme (tutamaç değil, herhangi bir yerden): bırakınca %15'e yapışır
      await page.locator('.en-batt').first().scrollIntoViewIfNeeded();
      const bb = await page.locator('.en-batt-shell').first().boundingBox();
      await page.mouse.move(bb.x + bb.width * 0.9, bb.y + bb.height / 2);
      await page.mouse.down();
      await page.mouse.move(bb.x + bb.width * 0.5, bb.y + bb.height / 2, { steps: 4 });
      await page.mouse.move(bb.x + bb.width * 0.13, bb.y + bb.height / 2, { steps: 4 });
      await check(tag + ': sürüklerken numara canlı güncellenir', async () => assert.equal(await page.locator('[data-en-num]').first().innerText(), '13'));
      await page.mouse.up();
      await page.waitForTimeout(350);
      await check(tag + ': sürükle-bırak yapışma', async () => assert.equal((await state()).days['2026-12-21'].energy, 15));
      await page.click('.en-snap[data-v="100"]');
      await page.waitForTimeout(250);

      // --- Plan sekmesi ---
      await page.click('.tab-btn[data-tab="agenda"]');
      await page.waitForSelector('#ag-quick');
      await page.fill('#ag-quick', 'yarın 18:00 bacak');
      await check(tag + ': hızlı ekleme önizlemesi', async () => {
        const pv = await page.locator('#ag-preview').innerText();
        assert.match(pv, /Yarın/); assert.match(pv, /18:00/); assert.match(pv, /Bacak günü/);
      });
      await shot('plan-onizleme');
      await page.press('#ag-quick', 'Enter');
      await page.waitForTimeout(300);
      await check(tag + ': "yarın 18:00 bacak" plana ve güne işlendi', async () => {
        const d = (await state()).days['2026-12-22'];
        assert.equal(d.workoutType, 'legs');
        assert.ok(d.agenda.some((x) => x.time === '18:00' && x.text === 'Bacak antrenmanı'));
        assert.match(await page.locator('.ag-hero-day').innerText(), /22 Aralık/);
      });
      await page.click('[data-action="agenda-today"]');
      await page.waitForTimeout(150);
      await page.fill('#ag-quick', '10 dk yürüyüş');
      await page.click('[data-action="add-agenda-item"]');
      await page.waitForTimeout(200);
      await page.fill('#ag-quick', 'her gün 22:30 vitamin');
      await page.press('#ag-quick', 'Enter');
      await page.waitForTimeout(200);
      await check(tag + ': süre ve rutin', async () => {
        const s = await state();
        assert.ok(s.days['2026-12-21'].agenda.some((x) => x.text === 'Yürüyüş · 10 dk'));
        assert.ok(s.routines.some((r) => r.name === 'Vitamin' && r.time === '22:30' && r.days.length === 7 && r.group === 'aksam'));
      });
      // Kafamı boşalt
      await page.click('.qa-dump > summary');
      await page.fill('#qa-dump-text', 'cuma 7de koşu\nfatura öde\n2 bardak su');
      await page.click('[data-action="qa-dump-add"]');
      await page.waitForTimeout(250);
      await check(tag + ': Kafamı boşalt yerleştirdi', async () => {
        const s = await state();
        assert.ok(s.days['2026-12-25'].agenda.some((x) => x.text === 'Koşu' && x.time === '19:00'.replace('19', '07')));
        assert.ok(s.days['2026-12-21'].notes.some((x) => x.text === 'fatura öde'));
        assert.equal(s.days['2026-12-21'].water, 500);
      });
      // Plan sekmesinde enerji 15: rutinler yarına
      await page.locator('.en-card input[type="range"]').first().fill('15');
      await page.waitForTimeout(350);
      await check(tag + ': düşük enerjide rutinler yarına', async () => {
        const t = await content();
        assert.match(t, /Yarına kalanlar/);
        assert.match(t, /Odayı topla/);
        assert.equal(await page.locator('.ag-item.is-later').count(), 2);
      });
      await shot('plan-15', true);
      await page.locator('.en-card input[type="range"]').first().fill('100');
      await page.waitForTimeout(300);
      await check(tag + ': rutinler geri geldi', async () => assert.equal(await page.locator('.ag-item.is-later').count(), 0));
      // klavye: ok tuşu
      await page.locator('.en-card input[type="range"]').first().focus();
      await page.keyboard.press('ArrowLeft');
      await page.waitForTimeout(300);
      await check(tag + ': klavye ile ayar ve odak korunur', async () => {
        assert.equal((await state()).days['2026-12-21'].energy, 99);
        assert.equal(await page.evaluate(() => document.activeElement && document.activeElement.type), 'range');
      });
      // Bugün sekmesi: düşük enerjide yarına kalan rutinler günün yüzdesine sayılmaz, hata yok
      await page.locator('.en-card input[type="range"]').first().fill('15');
      await page.waitForTimeout(250);
      await page.click('.tab-btn[data-tab="home"]');
      await page.waitForTimeout(300);
      await check(tag + ': Bugün sekmesi açılır', async () => assert.ok((await page.evaluate(() => document.getElementById('content').innerText)).length > 50));
      await page.click('.tab-btn[data-tab="agenda"]');
      await page.waitForTimeout(200);
      // yatay taşma yok
      await check(tag + ': yatay taşma yok', async () => {
        const o = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
        assert.ok(o <= 0, 'taşma ' + o + 'px');
      });
      await check(tag + ': konsol hatası yok', async () => assert.deepEqual(errors, []));
      await ctx.close();
    }
  }
} finally {
  await browser.close();
  server.close();
}
const bad = results.filter((r) => r[0] !== 'OK');
results.forEach((r) => console.log(r[0] + '  ' + r[1]));
console.log(`\n${results.length - bad.length}/${results.length} geçti` + (external.length ? `, engellenen dış istek: ${[...new Set(external)].join(', ')}` : ''));
process.exit(bad.length ? 1 : 0);
