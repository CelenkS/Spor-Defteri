// Uçtan uca test: Apple Sağlık antrenmanları (Huawei / diğer saatler) adres parametreleriyle içe aktarma.
// Firebase ve Firestore REST tamamen sahte, dış ağa hiçbir istek çıkmaz.
// Çalıştırma: node tools/saglik/e2e-playwright.mjs [ekran-görüntüsü-klasörü]
// Playwright'ın kurulu olduğu yer: PLAYWRIGHT_MODULES (varsayılan /opt/node22/lib/node_modules/)
// Tarayıcı Europe/Istanbul saatinde açılıyor; testin "bugün" hesabı da aynı saat diliminde olmalı.
process.env.TZ = 'Europe/Istanbul';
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
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.json': 'application/json', '.png': 'image/png', '.webp': 'image/webp', '.woff2': 'font/woff2', '.svg': 'image/svg+xml', '.css': 'text/css' };

const FAKE_CONFIG = 'window.firebaseConfig = { apiKey: "test-api-key", authDomain: "demo-saglik.test", projectId: "demo-saglik", appId: "test" };';
/* Sahte Firebase: ana belge sayfa yenilense de kalsın diye localStorage'da (__fakeMain) tutulur. */
const FAKE_FIREBASE = `(function(){
  var clone = function(o){ return JSON.parse(JSON.stringify(o)); };
  var stored = null; try { stored = JSON.parse(localStorage.getItem('__fakeMain') || 'null'); } catch(e){}
  var F = window.__fake = { mainData: stored || (window.__seed ? clone(window.__seed) : null), sets: 0, mainListeners: [] };
  function mainSnap(data){ return { exists: !!data, data: function(){ return clone(data); }, metadata: { hasPendingWrites: false, fromCache: false } }; }
  var docRef = {
    get: function(){ return Promise.resolve(mainSnap(F.mainData)); },
    onSnapshot: function(next){ F.mainListeners.push(next); setTimeout(function(){ next(mainSnap(F.mainData)); }, 0); return function(){}; },
    set: function(out){ F.sets++; F.mainData = clone(out); try { localStorage.setItem('__fakeMain', JSON.stringify(out)); } catch(e){}
      setTimeout(function(){ F.mainListeners.forEach(function(l){ l(mainSnap(F.mainData)); }); }, 30); return Promise.resolve(); },
    collection: function(){ return { onSnapshot: function(o, next){ if (typeof o === 'function') next = o; setTimeout(function(){ next({ metadata:{ fromCache:false }, forEach: function(){} }); }, 0); return function(){}; } }; }
  };
  var user = { uid: 'test-uid-123', refreshToken: 'FAKE-REFRESH-TOKEN-ONLY-FOR-TEST' };
  var auth = { currentUser: user, onAuthStateChanged: function(cb){ setTimeout(function(){ cb(user); }, 0); }, signInAnonymously: function(){ return Promise.resolve({ user: user }); } };
  window.firebase = {
    initializeApp: function(){},
    firestore: function(){ return { enablePersistence: function(){ return Promise.resolve(); }, collection: function(){ return { doc: function(){ return docRef; } }; } }; },
    auth: Object.assign(function(){ return auth; }, { EmailAuthProvider: { credential: function(){ return {}; } } })
  };
})();`;

/* Firestore REST değer kodlaması (sahte sunucu için) */
function enc(v) {
  if (v === null || v === undefined) return { nullValue: null };
  if (typeof v === 'number') return Number.isInteger(v) ? { integerValue: String(v) } : { doubleValue: v };
  if (typeof v === 'boolean') return { booleanValue: v };
  if (typeof v === 'string') return { stringValue: v };
  if (Array.isArray(v)) return { arrayValue: { values: v.map(enc) } };
  return { mapValue: { fields: Object.fromEntries(Object.entries(v).map(([k, x]) => [k, enc(x)])) } };
}
function dec(v) {
  if (!v) return null;
  if ('integerValue' in v) return Number(v.integerValue);
  if ('doubleValue' in v) return v.doubleValue;
  if ('stringValue' in v) return v.stringValue;
  if ('booleanValue' in v) return v.booleanValue;
  if ('nullValue' in v) return null;
  if (v.arrayValue) return (v.arrayValue.values || []).map(dec);
  if (v.mapValue) return Object.fromEntries(Object.entries(v.mapValue.fields || {}).map(([k, x]) => [k, dec(x)]));
  return null;
}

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
function localKey(d) { const p = (n) => (n < 10 ? '0' : '') + n; return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate()); }

const results = [];
const check = (name, fn) => { try { fn(); results.push(['OK', name]); } catch (e) { results.push(['HATA', name + ': ' + e.message]); } };

const today = localKey(new Date());
const qs = (o) => '?' + new URLSearchParams(o).toString();
const LIST = [
  'Geleneksel Kuvvet Antrenmanı;52;;310 kcal;' + today + 'T18:05:00+03:00',
  'Running;0:32:10;5,1 km;298;' + today + 'T07:15:00+03:00;151',
  'bozuk satır'
].join('\n');

const port = await freePort();
const server = await serve(port);
const browser = await chromium.launch();
try {
  const ctx = await browser.newContext({ ...devices['iPhone 13'], deviceScaleFactor: 2, serviceWorkers: 'block', locale: 'tr-TR', timezoneId: 'Europe/Istanbul' });
  const consoleErrors = [], warnings = [], external = [];
  /* sahte Firestore REST (hesap+anahtar yolu) */
  const rest = { day: { cardio: [{ id: 'x1', type: 'yurus', durationMin: 15, calories: 50, kcalBasis: 'net' }], steps: 100 }, patches: [], gets: 0, tokenCalls: 0 };
  await ctx.route('**/*', async (route) => {
    const req = route.request();
    const url = new URL(req.url());
    if (url.hostname === '127.0.0.1' && Number(url.port) === port) {
      if (url.pathname === '/firebase-config.js') return route.fulfill({ contentType: 'text/javascript', body: FAKE_CONFIG });
      if (url.pathname === '/ai-config.js') return route.fulfill({ contentType: 'text/javascript', body: '' });
      return route.continue();
    }
    external.push(url.hostname);
    if (url.hostname === 'www.gstatic.com' && /firebase-app-compat/.test(url.pathname)) return route.fulfill({ contentType: 'text/javascript', body: FAKE_FIREBASE });
    if (url.hostname === 'www.gstatic.com' && /firebasejs/.test(url.pathname)) return route.fulfill({ contentType: 'text/javascript', body: '' });
    if (url.hostname === 'securetoken.googleapis.com') {
      rest.tokenCalls++;
      return route.fulfill({ contentType: 'application/json', body: JSON.stringify({ id_token: 'fake-id-token', user_id: 'test-uid-123' }) });
    }
    if (url.hostname === 'firestore.googleapis.com' && /\/documents\/sporDefteri\/test-uid-123$/.test(url.pathname)) {
      if (req.method() === 'GET') {
        rest.gets++;
        rest.lastMask = url.searchParams.getAll('mask.fieldPaths');
        return route.fulfill({ contentType: 'application/json', body: JSON.stringify({ fields: { days: { mapValue: { fields: { [today]: enc(rest.day) } } } } }) });
      }
      if (req.method() === 'PATCH') {
        const mask = url.searchParams.getAll('updateMask.fieldPaths');
        const body = JSON.parse(req.postData() || '{}');
        const dayF = body.fields && body.fields.days && body.fields.days.mapValue.fields[today];
        const decoded = dayF ? dec(dayF) : {};
        rest.patches.push({ mask, decoded });
        mask.forEach((m) => { const f = m.split('.').pop(); if (f in decoded) rest.day[f] = decoded[f]; else delete rest.day[f]; });
        return route.fulfill({ contentType: 'application/json', body: '{}' });
      }
    }
    return route.fulfill({ status: 204, body: '' }); // dış ağ yok
  });

  const seed = {
    v: 1, settings: { planSets2: true, workoutGoalPerWeek: 4 },
    plan: { 0: 'push', 1: 'push', 2: 'push', 3: 'push', 4: 'push', 5: 'push', 6: 'push' },
    days: { [today]: { workoutType: 'push', exercises: [], cardio: [] } }
  };
  await ctx.addInitScript((a) => {
    window.__seed = a.seed;
    try {
      if (!sessionStorage.getItem('__init')) {
        sessionStorage.setItem('__init', '1');
        localStorage.clear();
        localStorage.setItem(a.key, JSON.stringify(a.seed)); /* sahte yerel kayıt */
      }
    } catch (e) {}
  }, { seed, key: LOCAL_KEY });

  const page = await ctx.newPage();
  page.on('console', (m) => { if (m.type() === 'error') consoleErrors.push(m.text()); if (m.type() === 'warning') warnings.push(m.text()); });
  page.on('pageerror', (e) => consoleErrors.push('pageerror: ' + e.message));
  const base = `http://127.0.0.1:${port}/`;
  const openAndWait = async (query, minSets) => {
    await page.goto(base + query);
    await page.waitForFunction(() => location.search === '', null, { timeout: 8000 });
    if (minSets) await page.waitForFunction((n) => window.__fake && window.__fake.sets >= n, minSets, { timeout: 8000 });
    await page.waitForTimeout(700);
    return page.evaluate((k) => ({ main: window.__fake.mainData, local: JSON.parse(localStorage.getItem(k) || 'null') }), LOCAL_KEY);
  };

  // 1) Kuvvet + koşu + adım tek adreste (tarayıcı oturumu yolu)
  const r1 = await openAndWait(qs({ adim: '9.120', antrenmanlar: LIST }), 1);
  const d1 = r1.main.days[today];
  check('adım kaydedildi', () => assert.equal(d1.steps, 9120));
  check('kuvvet antrenmanı günün antrenmanına yazıldı', () => {
    assert.equal(d1.durationMin, 52);
    assert.equal(d1.workoutKcal, 310);
    assert.equal(d1.workoutKcalBasis, 'watch');
    assert.deepEqual(d1.workoutImportIds, [today + 'T18:05:00+03:00']);
  });
  check('kuvvet kardiyo sayılmadı, koşu kardiyo oldu (kcalBasis watch)', () => {
    assert.equal(d1.cardio.length, 1);
    assert.deepEqual([d1.cardio[0].type, d1.cardio[0].durationMin, d1.cardio[0].distanceKm, d1.cardio[0].calories, d1.cardio[0].kcalBasis, d1.cardio[0].avgHr], ['kosu', 32, 5.1, 298, 'watch', 151]);
  });
  check('yerel kayıt (spor-defteri-state-v1) da güncel', () => assert.equal(r1.local.days[today].workoutKcal, 310));
  check('bozuk satır console.warn ile bildirildi', () => assert.ok(warnings.some((w) => /\[saglik\]/.test(w))));
  const burned = await page.evaluate(() => document.body.innerText);
  check('kardiyo ekranı açıldı', () => assert.match(burned, /Koşu/));

  // 2) Aynı kısayol tekrar: çift kayıt yok
  const setsBefore = await page.evaluate(() => window.__fake.sets);
  const r2 = await openAndWait(qs({ adim: '9.120', antrenmanlar: LIST }), 0);
  const d2 = r2.main.days[today];
  check('tekrar çalıştırmada çift kayıt yok', () => {
    assert.equal(d2.cardio.length, 1);
    assert.equal(d2.durationMin, 52);
    assert.equal(d2.workoutKcal, 310);
    assert.equal(d2.workoutImportIds.length, 1);
  });
  check('tekrar çalıştırmada adım güncel kaldı', () => assert.equal(d2.steps, 9120));
  const setsAfter = await page.evaluate(() => window.__fake.sets);
  check('tekrar çalıştırma belge sayısını artırmadı ya da sadece adımı yazdı', () => assert.ok(setsAfter - setsBefore <= 1));

  // 3) Eski adres biçimi aynen çalışır
  const old = { adim: '10234', kardiyoTip: 'yurus', kardiyoDk: '25', kardiyoKm: '2.1', kardiyoKcal: '120', kardiyoId: today + '-aksam' };
  const r3 = await openAndWait(qs(old), 1);
  const d3 = r3.main.days[today];
  check('eski kardiyo parametreleri eklendi', () => {
    const w = d3.cardio.filter((c) => c.importId === old.kardiyoId);
    assert.equal(w.length, 1);
    assert.deepEqual([w[0].type, w[0].durationMin, w[0].distanceKm, w[0].calories, w[0].kcalBasis], ['yurus', 25, 2.1, 120, 'watch']);
    assert.equal(d3.steps, 10234);
  });
  const r3b = await openAndWait(qs(old), 0);
  check('eski adres tekrarında çift kayıt yok', () => assert.equal(r3b.main.days[today].cardio.filter((c) => c.importId === old.kardiyoId).length, 1));
  const r3c = await openAndWait(qs({ kardiyoTip: 'Traditional Strength Training', kardiyoDk: '20', kardiyoKcal: '90' }), 0);
  check('eski tekli parametreyle kuvvet: kardiyo değil, süre/kalori eklendi', () => {
    const d = r3c.main.days[today];
    assert.equal(d.cardio.length, 2);
    assert.equal(d.durationMin, 72);
    assert.equal(d.workoutKcal, 400);
  });
  const r3d = await openAndWait(qs({ adim: '-5', kardiyoTip: 'kosu', kardiyoDk: '9999' }), 0);
  check('geçersiz değerler yok sayıldı', () => { const d = r3d.main.days[today]; assert.equal(d.cardio.length, 2); assert.equal(d.steps, 10234); });

  // 4) Arayüz: sağlık şeridi, antrenman kartı, Ayarlar rehberi
  await page.goto(base);
  await page.waitForTimeout(900);
  /* kardiyo içe aktarması günün kardiyo ayrıntısını açık bırakır: kapat, Bugün sekmesine geç */
  for (let i = 0; i < 3 && await page.$('.modal-overlay'); i++) { await page.keyboard.press('Escape'); await page.waitForTimeout(250); }
  await page.click('[data-action="set-tab"][data-tab="home"]');
  await page.waitForTimeout(500);
  const home = await page.evaluate(() => document.body.innerText);
  check('ana sayfa sağlık şeridinde kuvvet', () => assert.match(home, /72\s*dk kuvvet/));
  if (SHOTS) {
    await mkdir(SHOTS, { recursive: true });
    await page.evaluate(() => { const h = document.querySelector('.hs'); if (h) h.scrollIntoView({ block: 'center' }); });
    await page.waitForTimeout(200);
    await page.screenshot({ path: path.join(SHOTS, 'saglik-ana-sayfa.png') });
  }
  await page.click('[data-action="set-tab"][data-tab="workout"]');
  await page.waitForTimeout(500);
  const wk = await page.textContent('#content');
  check('antrenman kartı saatten gelen süre ve kaloriyi gösteriyor', () => { assert.match(wk, /Tamamlandı/); assert.match(wk, /72 dk, 400 kcal saatten/); });

  await page.click('[data-action="open-settings"]');
  await page.waitForSelector('.hw-guide');
  await page.click('.hw-guide summary');
  const guide = await page.$eval('.hw-guide', (el) => ({ text: el.innerText, html: el.innerHTML, open: el.open }));
  check('Huawei rehberi açılıyor ve içerik tam', () => {
    assert.equal(guide.open, true);
    for (const re of [/Huawei \/ diğer saatler \(Apple Sağlık üzerinden\)/, /Veri paylaşımı/, /Data sharing/, /Menü adları sürüme göre değişiyor/,
      /Antrenmanlar<\/b> \(Workouts\)|Antrenmanlar \(Workouts\)/, /Adımlar \(Steps\)/, /Kalp Atış Hızı \(Heart Rate\)/, /Etkin Enerji \(Active Energy\)/,
      /Antrenmanları Bul \(Find Workouts\)/, /Sağlık Örneklerini Bul \(Find Health Samples\)/, /Her Biri İçin Tekrarla \(Repeat with Each\)/,
      /Metni Birleştir \(Combine Text\)/, /URL Kodla \(URL Encode\)/, /URL'leri Aç \(Open URLs\)/, /21:00/, /Kapatıldığında/, /Hemen Çalıştır/,
      /Set, tekrar ve kilo saatten gelmez/, /nabzı ve enerjiyi her zaman/]) assert.match(guide.text, re);
  });
  check('rehberde oturum anahtarı yok', () => assert.equal(guide.html.includes('FAKE-REFRESH-TOKEN-ONLY-FOR-TEST'), false));
  const guideOrder = await page.evaluate(() => { const a = [...document.querySelectorAll('.section-title')].find((e) => /Apple Sağlık ve akıllı saat/.test(e.textContent)); const g = document.querySelector('.hw-guide'); return !!(a && g && (a.compareDocumentPosition(g) & Node.DOCUMENT_POSITION_FOLLOWING)); });
  check('rehber Apple Sağlık kısayol bölümünün hemen ardında', () => assert.ok(guideOrder));
  if (SHOTS) {
    await page.evaluate(() => document.querySelector('.hw-guide').scrollIntoView({ block: 'start' }));
    await page.waitForTimeout(250);
    await page.screenshot({ path: path.join(SHOTS, 'saglik-huawei-rehber.png') });
  }

  // 5) hesap+anahtar yolu (PWA): doğrudan Firestore REST'e yazar
  const acct = { hesap: 'test-uid-123', anahtar: 'FAKE-REFRESH-TOKEN-ONLY-FOR-TEST', adim: '7000', antrenmanlar: LIST };
  await page.goto(base + qs(acct));
  await page.waitForFunction(() => /Kaydedildi/.test(document.body.innerText) && location.search === '', null, { timeout: 8000 });
  const okText = await page.evaluate(() => document.body.innerText);
  check('hesap yolu: onay ekranı', () => assert.match(okText, /52 dk kuvvet antrenmanı \(310 kcal\), 32 dk kardiyo/));
  check('hesap yolu: sadece gereken alanlar okundu/yazıldı', () => {
    assert.equal(rest.patches.length, 1);
    const m = rest.patches[0].mask.map((x) => x.split('.').pop()).sort();
    assert.deepEqual(m, ['cardio', 'durationMin', 'healthAt', 'steps', 'workoutImportIds', 'workoutKcal', 'workoutKcalBasis']);
    assert.equal(rest.lastMask.length, 5);
  });
  check('hesap yolu: veriler doğru', () => {
    assert.equal(rest.day.steps, 7000);
    assert.equal(rest.day.cardio.length, 2);
    assert.equal(rest.day.cardio[0].id, 'x1', 'mevcut kardiyo korunur');
    assert.equal(rest.day.cardio[1].kcalBasis, 'watch');
    assert.equal(rest.day.durationMin, 52);
    assert.equal(rest.day.workoutKcal, 310);
  });
  await page.goto(base + qs({ hesap: acct.hesap, anahtar: acct.anahtar, antrenmanlar: LIST }));
  await page.waitForFunction(() => /Kaydedildi/.test(document.body.innerText), null, { timeout: 8000 });
  const again = await page.evaluate(() => document.body.innerText);
  check('hesap yolu: tekrar çalıştırmada çift kayıt yok', () => {
    assert.match(again, /Zaten güncel/);
    assert.equal(rest.patches.length, 1);
    assert.equal(rest.day.cardio.length, 2);
  });
  await page.goto(base + qs({ hesap: acct.hesap, anahtar: acct.anahtar, kardiyoTip: 'kosu', kardiyoDk: '30', kardiyoId: 'eski-1' }));
  await page.waitForFunction(() => /Kaydedildi/.test(document.body.innerText), null, { timeout: 8000 });
  check('hesap yolu: eski kardiyo parametreleri çalışıyor', () => {
    assert.equal(rest.patches.length, 2);
    assert.deepEqual(rest.patches[1].mask.map((x) => x.split('.').pop()), ['cardio']);
    assert.equal(rest.day.cardio.filter((c) => c.importId === 'eski-1').length, 1);
  });

  console.log('engellenen dış istekler (sahte yanıt verildi):', [...new Set(external)].join(', ') || 'yok');
  check('konsolda hata yok', () => assert.deepEqual(consoleErrors, []));
  await ctx.close();
} catch (e) {
  results.push(['HATA', 'beklenmeyen: ' + (e && e.stack || e)]);
} finally {
  await browser.close();
  await new Promise((r) => server.close(r));
}
for (const [s, n] of results) console.log((s === 'OK' ? '✓ ' : '✗ ') + n);
const fails = results.filter((r) => r[0] !== 'OK').length;
console.log(`\n${results.length - fails}/${results.length} geçti`);
process.exit(fails ? 1 : 0);
