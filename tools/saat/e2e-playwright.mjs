// Uçtan uca test: Firebase tamamen sahte (gerçek Firestore'a hiçbir istek gitmez), gelen kutusu olayları
// uygulamanın gerçek kod yoluyla (onSnapshot dinleyicisi) verilir.
// Çalıştırma: node tools/saat/e2e-playwright.mjs [ekran-görüntüsü-klasörü]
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
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.json': 'application/json', '.png': 'image/png', '.webp': 'image/webp', '.woff2': 'font/woff2', '.svg': 'image/svg+xml', '.css': 'text/css' };

const FAKE_CONFIG = 'window.firebaseConfig = { apiKey: "test-api-key", authDomain: "demo-saat.test", projectId: "demo-saat", appId: "test" };';
const FAKE_FIREBASE = `(function(){
  var clone = function(o){ return JSON.parse(JSON.stringify(o)); };
  var F = window.__fake = { mainData: window.__seed ? clone(window.__seed) : null, written: [], deleted: [], inbox: {}, inboxListeners: [], mainListeners: [], sets: 0 };
  function mainSnap(data){ return { exists: !!data, data: function(){ return clone(data); }, metadata: { hasPendingWrites: false, fromCache: false } }; }
  function emitInbox(){
    var ids = Object.keys(F.inbox).sort();
    var qs = { metadata: { fromCache: !!F.offline, hasPendingWrites: false }, forEach: function(fn){
      ids.forEach(function(id){ fn({ id: id, data: function(){ return clone(F.inbox[id]); }, ref: { delete: function(){ F.deleted.push(id); delete F.inbox[id]; setTimeout(emitInbox, 0); return Promise.resolve(); } } }); });
    } };
    F.inboxListeners.forEach(function(l){ l(qs); });
  }
  F.goOnline = function(){ F.offline = false; emitInbox(); };
  F.addInbox = function(docs){ docs.forEach(function(d){ F.inbox[d.id] = d.data; }); emitInbox(); };
  F.pushRemote = function(data){ F.mainData = clone(data); F.mainListeners.forEach(function(l){ l(mainSnap(F.mainData)); }); };
  var docRef = {
    get: function(){ F.serverGets = (F.serverGets || 0) + 1; return Promise.resolve(mainSnap(F.mainData)); },
    onSnapshot: function(next){ F.mainListeners.push(next); setTimeout(function(){ next(mainSnap(F.mainData)); }, 0); return function(){}; },
    set: function(out){ F.sets++; F.written.push(clone(out)); F.mainData = clone(out);
      setTimeout(function(){ F.mainListeners.forEach(function(l){ l(mainSnap(F.mainData)); }); }, 30);
      return Promise.resolve(); },
    collection: function(name){
      if (name !== 'inbox') throw new Error('beklenmeyen koleksiyon ' + name);
      return { onSnapshot: function(o, next){ if (typeof o === 'function') next = o; F.inboxListeners.push(next); setTimeout(emitInbox, 0); return function(){}; } };
    }
  };
  var user = { uid: 'test-uid-123', refreshToken: 'FAKE-REFRESH-TOKEN-ONLY-FOR-TEST' };
  var auth = { currentUser: user, onAuthStateChanged: function(cb){ setTimeout(function(){ cb(user); }, 0); }, signInAnonymously: function(){ return Promise.resolve({ user: user }); } };
  window.firebase = {
    initializeApp: function(){},
    firestore: function(){ return { enablePersistence: function(){ return Promise.resolve(); }, collection: function(){ return { doc: function(){ return docRef; } }; } }; },
    auth: Object.assign(function(){ return auth; }, { EmailAuthProvider: { credential: function(){ return {}; } } })
  };
})();`;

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

const port = await freePort();
const server = await serve(port);
const browser = await chromium.launch();
let exitCode = 0;
try {
  const ctx = await browser.newContext({ ...devices['iPhone 13'], deviceScaleFactor: 2, serviceWorkers: 'block', locale: 'tr-TR', timezoneId: 'Europe/Istanbul' });
  const page = await ctx.newPage();
  const consoleErrors = [], warnings = [], external = [];
  page.on('console', (m) => { if (m.type() === 'error') consoleErrors.push(m.text()); if (m.type() === 'warning') warnings.push(m.text()); });
  page.on('pageerror', (e) => consoleErrors.push('pageerror: ' + e.message));
  await ctx.route('**/*', async (route) => {
    const url = new URL(route.request().url());
    if (url.hostname === '127.0.0.1' && Number(url.port) === port) {
      if (url.pathname === '/firebase-config.js') return route.fulfill({ contentType: 'text/javascript', body: FAKE_CONFIG });
      if (url.pathname === '/ai-config.js') return route.fulfill({ contentType: 'text/javascript', body: '' });
      return route.continue();
    }
    external.push(url.hostname);
    if (url.hostname === 'www.gstatic.com' && /firebase-app-compat/.test(url.pathname)) return route.fulfill({ contentType: 'text/javascript', body: FAKE_FIREBASE });
    if (url.hostname === 'www.gstatic.com' && /firebasejs/.test(url.pathname)) return route.fulfill({ contentType: 'text/javascript', body: '' });
    return route.fulfill({ status: 204, body: '' }); // dış ağ yok (Firestore dahil)
  });

  const today = localKey(new Date());
  const past = localKey(new Date(Date.now() - 6 * 86400000));
  const seed = {
    v: 1, settings: { planSets2: true, workoutGoalPerWeek: 4 },
    days: {
      [past]: { workoutType: 'push', exercises: [{ id: 'old1', name: 'Chest Press Machine', sets: [{ reps: 8, weight: 55 }, { reps: 8, weight: 57.5 }] }] },
      [today]: { workoutType: 'push', exercises: [] }
    }
  };
  await page.addInitScript((s) => { window.__seed = s; try { localStorage.clear(); } catch (e) {} }, seed);
  await page.goto(`http://127.0.0.1:${port}/`);
  await page.waitForFunction(() => window.__fake && window.__fake.inboxListeners.length === 1);
  await page.waitForTimeout(400);

  // Antrenman sekmesi: bugünün antrenman kartı doğrudan görünür
  await page.click('[data-action="set-tab"][data-tab="workout"]');
  await page.waitForSelector(`[data-action="set-day-type"][data-key="${today}"]`);

  const T = Date.now();
  const cid = (n) => 'e2e' + T + '-' + n;
  const events = [
    { id: cid(1), data: { type: 'set', src: 'watch', cid: cid(1), day: today, exerciseName: 'Chest Press Machine · 57,5 kg × 8', weight: '60', reps: '8', ts: new Date(T).toISOString() } },
    { id: cid(2), data: { type: 'set', src: 'shortcut', cid: cid(2), day: today, exerciseName: 'Pec Deck', weight: 42.5, reps: 12, ts: new Date(T + 1000).toISOString() } },
    { id: cid(3), data: { type: 'set', repeat: true, src: 'watch', cid: cid(3), day: today, ts: new Date(T + 2000).toISOString() } }
  ];
  await page.evaluate((d) => window.__fake.addInbox(d), events);
  await page.waitForSelector('#undo-toast');
  const toast = (await page.textContent('#undo-toast')).trim();
  check('toast "Saatten 3 set eklendi"', () => assert.match(toast, /^Saatten 3 set eklendi/));
  await page.waitForFunction((n) => window.__fake.deleted.length >= n, 3, { timeout: 5000 });
  const st1 = await page.evaluate(() => { const w = window.__fake.written; return w[w.length - 1]; });
  const ex1 = st1.days[today].exercises;
  check('setler kaydedilen belgede', () => {
    assert.deepEqual(ex1.map((e) => [e.name, e.sets.length]), [['Chest Press Machine', 1], ['Pec Deck', 2]]);
    assert.deepEqual(ex1[1].sets, [{ reps: 12, weight: 42.5 }, { reps: 12, weight: 42.5 }]);
    assert.deepEqual(ex1[0].sets, [{ reps: 8, weight: 60 }]);
  });
  check('plan hareketine bağlandı (sourcePlanId)', () => assert.ok(ex1.every((e) => e.sourcePlanId)));
  check('cid listesi kaydedildi', () => assert.deepEqual(st1.inboxCids, [cid(1), cid(2), cid(3)]));
  const del1 = await page.evaluate(() => window.__fake.deleted.slice());
  check('3 belge silindi', () => assert.deepEqual(del1.sort(), [cid(1), cid(2), cid(3)].sort()));
  check('widget özeti saat menüsünü içeriyor', () => {
    assert.match(st1.widget.watchMenu, /Pec Deck · 42,5 kg × 12/);
    assert.match(st1.widget.watchMenu, /Chest Press Machine · 60 kg × 8/);
    assert.match(st1.widget.watchText, /Push günü/);
    assert.equal(st1.widget.today.day, today);
  });
  await page.waitForTimeout(300);
  const cardText = await page.textContent('#content');
  check('antrenman kartında setler görünüyor', () => {
    assert.match(cardText, /Pec Deck/);
    assert.ok((cardText.match(/42,5|42\.5/g) || []).length >= 1, '42,5 kg görünmeli');
  });
  if (SHOTS) {
    await mkdir(SHOTS, { recursive: true });
    await page.evaluate(() => { const l = document.querySelector('.wk-list'); if (l) l.scrollIntoView({ block: 'center' }); });
    await page.waitForTimeout(200);
    await page.screenshot({ path: path.join(SHOTS, 'saat-toast-kart.png') });
  }

  // Yeniden teslim (başka cihaz / tekrar gönderim): hiçbir şey eklenmemeli
  const setsBefore = await page.evaluate(() => window.__fake.sets);
  await page.evaluate((d) => window.__fake.addInbox(d), events);
  await page.waitForFunction((n) => window.__fake.deleted.length >= n, 6, { timeout: 5000 });
  await page.waitForTimeout(900);
  const st2 = await page.evaluate(() => window.__fake.mainData);
  check('yeniden teslimde çift kayıt yok', () => assert.deepEqual(st2.days[today].exercises.map((e) => e.sets.length), [1, 2]));
  const setsAfter = await page.evaluate(() => window.__fake.sets);
  check('yeniden teslim belgeyi tekrar yazmadı', () => assert.equal(setsAfter, setsBefore));

  // Başka cihazdan gelen eski durum (cid'siz) olay işlenmeden önce gelirse: olay tekrar uygulanır, tek kopya kalır
  const cid4 = cid(4);
  await page.evaluate((a) => window.__fake.addInbox([{ id: a.c, data: { type: 'set', src: 'watch', cid: a.c, day: a.today, exerciseName: 'Pec Deck', weight: '45', reps: '10' } }]), { c: cid4, today });
  await page.evaluate(() => { const d = JSON.parse(JSON.stringify(window.__fake.mainData)); window.__fake.pushRemote(d); });
  await page.waitForFunction((c) => window.__fake.deleted.indexOf(c) >= 0, cid4, { timeout: 5000 });
  await page.waitForTimeout(900);
  const st3 = await page.evaluate(() => window.__fake.mainData);
  check('yarış durumunda tek kopya', () => assert.equal(st3.days[today].exercises[1].sets.filter((s) => s.weight === 45).length, 1));

  // Bozuk olay: atlanır, silinir, uygulama çökmez
  await page.evaluate((c) => window.__fake.addInbox([{ id: c, data: { type: 'set', src: 'watch', cid: c, day: '2026-02-30', exerciseName: 'X', reps: '8' } }]), cid(5));
  await page.waitForFunction((c) => window.__fake.deleted.indexOf(c) >= 0, cid(5), { timeout: 5000 });
  const toast2 = (await page.textContent('#undo-toast')).trim();
  check('bozuk olay bildirildi', () => assert.match(toast2, /1 kayıt okunamadı/));
  check('bozuk olay console.warn ile loglandı', () => assert.ok(warnings.some((w) => /\[saat\] olay atlandı/.test(w))));

  // Çevrimdışı: önbellekteki gelen kutusu işlenmez, bağlantı gelince işlenir
  const cid7 = cid(7);
  await page.evaluate((a) => { window.__fake.offline = true; window.__fake.addInbox([{ id: a.c, data: { type: 'set', src: 'watch', cid: a.c, day: a.today, exerciseName: 'Pec Deck', weight: '47,5', reps: '9' } }]); }, { c: cid7, today });
  await page.waitForTimeout(1200);
  const off = await page.evaluate((c) => ({ applied: (window.__fake.mainData.inboxCids || []).indexOf(c) >= 0, deleted: window.__fake.deleted.indexOf(c) >= 0 }), cid7);
  check('çevrimdışıyken işlenmedi, silinmedi', () => assert.deepEqual(off, { applied: false, deleted: false }));
  await page.evaluate(() => window.__fake.goOnline());
  await page.waitForFunction((c) => window.__fake.deleted.indexOf(c) >= 0, cid7, { timeout: 5000 });
  const on = await page.evaluate(() => window.__fake.mainData);
  check('bağlantı gelince bir kez işlendi', () => assert.equal(on.days[today].exercises[1].sets.filter((x) => x.weight === 47.5).length, 1));

  // Geri al
  await page.evaluate((a) => window.__fake.addInbox([{ id: a.c, data: { type: 'set', src: 'watch', cid: a.c, day: a.today, exerciseName: 'Rope Pushdown', weight: '25', reps: '12' } }]), { c: cid(6), today });
  await page.waitForSelector('#undo-toast button');
  await page.click('#undo-toast button');
  await page.waitForTimeout(1200);
  const st4 = await page.evaluate(() => window.__fake.mainData);
  check('geri al saatten gelen seti kaldırır', () => assert.ok(!st4.days[today].exercises.some((e) => e.name === 'Rope Pushdown')));
  check('geri alınan olay tekrar uygulanmaz (cid işlenmiş)', () => assert.ok(st4.inboxCids.indexOf(cid(6)) >= 0));

  // Ayarlar > Apple Watch / Kısayollar
  await page.click('[data-action="open-settings"]');
  await page.waitForSelector('.saat-guide');
  await page.click('.saat-guide summary');
  await page.waitForSelector('#saat-uid');
  const guide = await page.$eval('.saat-guide', (el) => ({ text: el.innerText, html: el.innerHTML }));
  check('rehber kullanıcının değerlerini gösteriyor', () => {
    assert.equal(guide.html.includes('test-uid-123'), true);
    assert.equal(guide.html.includes('demo-saat'), true);
    assert.match(guide.text, /Set ekle/); assert.match(guide.text, /Son seti tekrarla/); assert.match(guide.text, /Bugün ne var\?/);
    assert.match(guide.text, /Menüden Seç/); assert.match(guide.text, /Girdi İste/); assert.match(guide.text, /URL İçeriğini Al/); assert.match(guide.text, /Zamanlayıcıyı Başlat/);
    assert.match(guide.text, /Hey Siri/); assert.match(guide.text, /Apple Watch'ta Göster/);
    assert.match(guide.text, /Gizli tut/);
  });
  check('oturum anahtarı rehberde açıkça yazmıyor', () => assert.equal(guide.html.includes('FAKE-REFRESH-TOKEN-ONLY-FOR-TEST'), false));
  await page.evaluate(() => { const el = document.querySelector('.saat-guide'); (el.previousElementSibling || el).scrollIntoView({ block: 'start' }); });
  await page.waitForTimeout(250);
  if (SHOTS) await page.screenshot({ path: path.join(SHOTS, 'saat-ayarlar-rehber.png') });
  if (process.env.SAAT_EXTRA_SHOTS) {
    for (const [sel, name] of [['.saat-warn', 'anahtar'], ['.saat-steps', 'adimlar']]) {
      await page.evaluate((q) => document.querySelector(q).scrollIntoView({ block: 'center' }), sel);
      await page.waitForTimeout(150);
      await page.screenshot({ path: path.join(process.env.SAAT_EXTRA_SHOTS, 'ek-' + name + '.png') });
    }
  }
  const gets = await page.evaluate(() => window.__fake.serverGets || 0);
  check('işlemeden önce ana belge sunucudan bir kez okundu', () => assert.ok(gets >= 1 && gets <= 3, 'get sayısı ' + gets));
  check('dış ağa Firestore isteği yok', () => assert.ok(!external.some((h) => /firestore|securetoken/.test(h))));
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
exitCode = fails ? 1 : 0;
process.exit(exitCode);
