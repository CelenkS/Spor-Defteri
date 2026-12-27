// Sporcu panosu hesap testleri. Çalıştırma: node --test tools/pano/*.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import vm from 'node:vm';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { makeState, EMPTY_STATE, keyOf } from './fixture.mjs';

const require = createRequire(import.meta.url);
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const P = require(path.join(ROOT, 'pano.js'));
const H = P.headlines;
const TODAY = new Date(2026, 11, 28); // Pazartesi
const k = (n) => keyOf(new Date(TODAY.getFullYear(), TODAY.getMonth(), TODAY.getDate() - n));

// basit kas eşlemesi (testler için); gerçek katalogla olan test aşağıda
const MUSCLES = { 'leg press': { primary: ['Ön bacak', 'Kalça'], secondary: ['Arka bacak'] }, 'lat pulldown': { primary: ['Sırt'], secondary: ['Biceps'] }, 'bench press': { primary: ['Göğüs'], secondary: ['Triceps', 'Omuz'] } };
const muscleOf = (n) => MUSCLES[n.toLowerCase()] || null;
const st = (days, extra = {}) => ({ v: 1, settings: { workoutGoalPerWeek: 3, cardioGoalMinPerWeek: 90 }, plan: { 0: 'rest', 1: 'push', 2: 'rest', 3: 'pull', 4: 'legs', 5: 'rest', 6: 'rest' }, exercisePlans: {}, days, ...extra });
const ex = (name, sets) => ({ name, sets: sets.map(([weight, reps]) => ({ weight, reps })) });

test('Epley 1RM: tek tekrar ağırlığın kendisi, 12 tekrarda kesilir, eksik veri 0', () => {
  assert.equal(P.e1rm(100, 1), 100);
  assert.equal(P.e1rm(100, 10), 100 * (1 + 10 / 30));
  assert.equal(P.e1rm(100, 20), P.e1rm(100, 12));
  assert.equal(P.e1rm('82,5', '5'), 82.5 * (1 + 5 / 30));
  assert.equal(P.e1rm(0, 5), 0);
  assert.equal(P.e1rm(50, 0), 0);
});

test('Türkçe sayı biçimi', () => {
  assert.equal(P.nf(1234.5, 1), '1.234,5');
  assert.equal(P.nf(5600), '5.600');
});

test('dizin 365 günle sınırlı, tekrarsız setler sayılmaz, gelecek günler girmez', () => {
  const idx = P.buildIndex(st({ [k(400)]: { exercises: [ex('Bench Press', [[60, 5]])] }, [k(3)]: { exercises: [ex('Bench Press', [[60, 5], [60, 0], [60, '']])] }, [keyOf(new Date(2027, 0, 5))]: { exercises: [ex('Bench Press', [[60, 5]])] } }), TODAY);
  assert.deepEqual(idx.keys, [k(3)]);
  assert.equal(idx.totalSets, 1);
});

test('kas setleri: ana kas 1, yardımcı yarım; aralık dışı sayılmaz; en az çalışan', () => {
  const s = st({ [k(1)]: { exercises: [ex('Leg Press', [[100, 10], [100, 10], [100, 8]]), ex('Bilinmeyen Hareket', [[10, 10]])] }, [k(10)]: { exercises: [ex('Lat Pulldown', [[50, 10], [50, 10]])] } });
  const idx = P.buildIndex(s, TODAY);
  const m7 = P.muscleSets(idx, muscleOf, 7), m28 = P.muscleSets(idx, muscleOf, 28);
  assert.equal(m7.groups['Ön bacak'].sets, 3);
  assert.equal(m7.groups['Arka bacak'].sets, 1.5);
  assert.equal(m7.groups['Sırt'].sets, 0);
  assert.equal(m28.groups['Sırt'].sets, 2);
  assert.equal(m28.groups['Biceps'].sets, 1);
  assert.equal(m7.totalSets, 4); // bilinmeyen hareketin seti toplamda var, kasa yazılmaz
  assert.equal(m7.top, 'Ön bacak');
  assert.equal(m28.least, 'Göğüs');
  assert.equal(m28.perWeek('Sırt'), 0.5);
  assert.equal(m7.groups['Ön bacak'].ex['Leg Press'].sets, 3);
});

test('ısı basamakları haftalık 10–20 bandına göre', () => {
  assert.deepEqual([0, 2, 5, 10, 20, 21].map(P.heatLevel), [0, 1, 2, 3, 3, 4]);
});

test('güç: seans başına en iyi set, rekor işaretleri, değişim', () => {
  const s = st({
    [k(60)]: { exercises: [ex('Bench Press', [[60, 8], [60, 6]])] },
    [k(30)]: { exercises: [ex('Bench Press', [[62.5, 8]])] },
    [k(14)]: { exercises: [ex('Bench Press', [[62.5, 6]])] },
    [k(2)]: { exercises: [ex('Bench Press', [[65, 8]]), ex('Bench Press', [[70, 3]])] }
  });
  const [b] = P.strength(P.buildIndex(s, TODAY));
  assert.equal(b.sessions.length, 4); // aynı gün iki kez yazılan hareket tek seans
  assert.deepEqual(b.sessions.map((x) => x.pr), [false, true, false, true]);
  assert.equal(b.current, P.e1rm(65, 8));
  assert.equal(b.prCount, 2);
  assert.ok(b.change && b.change.kg > 0 && b.change.weeks >= 4);
  assert.match(H.strength(b).lead, /^Bench Press: tahmini 1RM 82,3 kg\.$/);
  assert.match(H.strength(b).rest, /haftada \+/);
});

test('haftalık hacim: pazartesi başlangıçlı 12 hafta, son hafta sürüyor', () => {
  const s = st({ [k(0)]: { exercises: [ex('Bench Press', [[50, 10]])] }, [k(1)]: { exercises: [ex('Bench Press', [[50, 10], [50, 10]])] }, [k(8)]: { exercises: [ex('Bench Press', [[60, 10]])] } });
  const v = P.weeklyVolume(P.buildIndex(s, TODAY), 12);
  assert.equal(v.length, 12);
  assert.equal(v[11].start.getDay(), 1);
  assert.equal(v[11].kg, 500); assert.ok(v[11].partial);
  assert.equal(v[10].kg, 1000); assert.equal(v[10].sets, 2); assert.equal(v[10].sessions, 1);
  assert.equal(v[9].kg, 600); // 20 Aralık pazar bir önceki haftada
  const h = H.volume(v);
  assert.equal(h.lead, 'Geçen hafta 1.000 kg kaldırdın.');
  assert.equal(h.rest, 'Eğilim için birkaç hafta daha gerek.');
  const v2 = v.map((w, i) => ({ ...w, kg: i < 11 ? (i === 10 ? 1300 : 1000) : 0 }));
  assert.equal(H.volume(v2).lead, 'Hacmin artışta.');
  assert.equal(H.volume(v2).rest, 'Geçen hafta 1.300 kg; 11 haftalık ortalamanın %27 üstünde.'); // ort. 1.027 kg
});

test('yük: set 15 puan, kardiyo dakika × efor; oran ve form', () => {
  assert.equal(P.dayLoad({ sets: 10, strengthMin: 0, cardio: [{ type: 'kosu', min: 30, level: null }] }), 150 + 210);
  assert.equal(P.dayLoad({ sets: 0, strengthMin: 60, cardio: [{ type: 'yurus', min: 40, level: 'z' }] }), 360 + 320);
  const days = {};
  for (let i = 0; i < 40; i++) days[k(i)] = { exercises: [ex('Bench Press', [[50, 10], [50, 10]])] }; // her gün 30 puan
  let L = P.loadModel(P.buildIndex(st(days), TODAY), 84);
  assert.equal(L.series.length, 84);
  assert.ok(L.reliable);
  assert.ok(Math.abs(L.acute - 30) < 1e-9 && Math.abs(L.chronic - 30) < 1e-9);
  assert.equal(L.ratio, 1); assert.equal(L.status, 'ok'); assert.equal(L.form, 0);
  assert.equal(H.load(L).lead, 'Yükün dengeli.');
  assert.equal(H.form(L).lead, 'Form 0, dengede.');
  for (let i = 0; i < 7; i++) days[k(i)] = { exercises: [ex('Bench Press', [[50, 10], [50, 10], [50, 10], [50, 10], [50, 10], [50, 10]])] }; // 90 puan
  L = P.loadModel(P.buildIndex(st(days), TODAY), 84);
  assert.equal(L.status, 'spike');
  assert.ok(L.form < 0);
  assert.equal(H.load(L).lead, 'Yük hızlı arttı.');
  assert.match(H.form(L).lead, /^Form −\d+, yorgun\.$/);
  // kısa geçmiş: güvenilir değil
  const short = P.loadModel(P.buildIndex(st({ [k(3)]: { exercises: [ex('Bench Press', [[50, 10]])] } }), TODAY), 84);
  assert.equal(short.reliable, false);
  assert.match(H.load(short).lead, /erken/);
});

test('tutarlılık: bu ay planlı / yapılan, bugün kaçmış sayılmaz, seri', () => {
  // plan: pzt push, çar pull, per legs. Aralık 2026: 28'i pazartesi (bugün)
  const days = {};
  const s0 = st(days);
  // aralık ayında 28'ine kadar planlı günleri yap, biri hariç (2 Aralık çarşamba)
  for (let d = 1; d < 28; d++) {
    const dt = new Date(2026, 11, d), t = s0.plan[dt.getDay()];
    if (t !== 'rest' && d !== 2) days[keyOf(dt)] = { exercises: [ex('Bench Press', [[50, 10]])] };
  }
  days[keyOf(new Date(2026, 11, 6))] = { exercises: [ex('Bench Press', [[50, 10]])] }; // pazar: ek
  const C = P.consistency(s0, P.buildIndex(s0, TODAY), 12);
  const planned = [2, 3, 7, 9, 10, 14, 16, 17, 21, 23, 24].length; // 1 Aralık salı; 28 bugün, sayılmaz
  assert.equal(C.planned, planned);
  assert.equal(C.done, planned - 1);
  assert.equal(C.missed, 1);
  assert.equal(C.extra, 1);
  assert.ok(C.upcoming >= 3); // 28, 30, 31
  assert.equal(C.cells.find((c) => c.today).st, 'planned');
  assert.equal(C.streak, 3); // 3 haftadır 3+ antrenman; bu hafta henüz tutmadı ama bozmaz
  const h = H.cons(C);
  assert.equal(h.lead, `Aralık: planlı ${planned} antrenmandan ${planned - 1} tamam.`);
  assert.equal(h.rest, 'Sadece bir gün kaçtı. Üstüne 1 ek antrenman.');
  assert.deepEqual(H.streak(C), { lead: '3 haftadır hedefindesin.', rest: 'Bu hafta 0 / 3; 3 antrenman daha.' });
});

test('kardiyo: türe göre dakika, haftalık dakika, başlık', () => {
  const s = st({ [k(1)]: { cardio: [{ type: 'kosu', durationMin: 30 }] }, [k(9)]: { cardio: [{ type: 'kosu', durationMin: 20 }, { type: 'yurus', durationMin: 40, importId: 'x' }] }, [k(100)]: { cardio: [{ type: 'bisiklet', durationMin: 60 }] } });
  const K = P.cardioModel(s, P.buildIndex(s, TODAY), 90, 12);
  assert.equal(K.total, 90);
  assert.deepEqual(K.types.map((t) => [t.type, t.min]), [['kosu', 50], ['yurus', 40]]);
  assert.equal(K.weeks[11].min, 0); assert.equal(K.weeks[10].min, 30);
  assert.equal(K.imported, 1);
  const h = H.cardio(K, (t) => ({ kosu: 'Koşu', yurus: 'Yürüyüş' })[t]);
  assert.equal(h.lead, 'Kardiyoda koşu önde.');
  assert.equal(h.rest, '90 günde 50 / 90 dk.');
});

test('sıradaki antrenman: bugün yapıldıysa sonraki planlı gün, hedef son setten', () => {
  const s = st({ [k(0)]: { exercises: [ex('Bench Press', [[50, 10]])] }, [k(6)]: { exercises: [ex('Lat Pulldown', [[50, 10], [55, 12]])] } }, { exercisePlans: { pull: [{ name: 'Lat Pulldown', sets: 3, repMin: 8, repMax: 12 }, { name: 'Yeni Hareket', sets: 2, repMin: 10, repMax: 12 }] } });
  const idx = P.buildIndex(s, TODAY);
  const n = P.nextWorkout(s, idx, P.strength(idx));
  assert.equal(n.type, 'pull'); assert.equal(n.inDays, 2);
  assert.deepEqual(n.items[0].last, { w: 55, r: 12, key: k(6) });
  assert.deepEqual(n.items[0].target, { w: 57.5, r: 8, up: true });
  assert.equal(n.items[1].target, null);
  assert.equal(n.totalSets, 5);
  assert.equal(H.next(n, (t) => (t === 'pull' ? 'Pull' : t)).lead, 'Sıradaki: Pull, Çarşamba.');
});

test('hedef geri sayımı', () => {
  const G = P.goalModel({ name: 'Yarı maraton', date: '2027-04-04', set: '2026-12-01' }, TODAY);
  assert.equal(G.left, 97); assert.equal(G.weeks, 13);
  assert.ok(G.pct > 0.2 && G.pct < 0.3);
  assert.equal(H.goal(G).lead, 'Yarı maraton: 97 gün kaldı.');
  assert.equal(P.goalModel(null, TODAY), null);
  assert.equal(P.goalModel({ date: 'kötü' }, TODAY), null);
  assert.ok(P.goalModel({ name: 'x', date: '2026-12-01' }, TODAY).past);
});

test('boş veri: hiçbir hesap patlamaz, başlıklar davet cümlesi', () => {
  for (const s of [EMPTY_STATE, {}, { days: null }, st({})]) {
    const M = P.compute(s, { today: TODAY, muscleOf });
    assert.equal(M.idx.keys.length, 0);
    assert.equal(M.m28.totalSets, 0);
    assert.equal(M.strength.length, 0);
    assert.equal(M.load.any, false);
    assert.equal(H.muscle(M.m28).lead, 'Kas haritan boş.');
    assert.equal(H.strength(null).lead, 'Henüz ağırlıklı set yok.');
    assert.equal(H.volume(M.volume).lead, 'Henüz hacim yok.');
    assert.equal(H.cardio(M.cardio, (t) => t).lead, 'Son 90 günde kardiyo yok.');
    assert.match(H.load(M.load).lead, /kayıt yok/);
    assert.ok(H.cons(M.cons).lead.length > 0);
    assert.equal(P.tabLede(s, 'workout', { today: TODAY }).invite, true);
    assert.equal(P.tabLede(s, 'body', { today: TODAY }).invite, true);
    assert.equal(P.tabLede(s, 'nutrition', { today: TODAY }), null);
  }
});

test('sekme başlıkları gerçek veriden', () => {
  const s = makeState(TODAY);
  const w = P.tabLede(s, 'workout', { today: TODAY, typeLabel: (t) => ({ push: 'Push', pull: 'Pull', legs: 'Bacak', upper: 'Üst Vücut' })[t] });
  assert.equal(w.lead, 'Yeni hafta, hedefin 4 antrenman.'); // pazartesi, henüz antrenman yok
  const wed = new Date(2026, 11, 24); // perşembe
  assert.match(P.tabLede(s, 'workout', { today: wed, typeLabel: (t) => t }).lead, /^(Bu hafta \d antrenman, hedefin 4\.|Haftalık hedef tamam: \d \/ 4 antrenman\.)$/);
  assert.equal(w.rest, 'Bugün Push günü.');
  assert.match(w.meta[0], /^son 7 gün \d+ set$/);
  const b = P.tabLede(s, 'body', { today: TODAY });
  assert.match(b.lead, /^Kilon \d haftada \d+(,\d)? kg düştü\.$/);
  assert.match(b.meta.join(' '), /bel \d+(,\d)? cm/);
  const c = P.tabLede(s, 'cardio', { today: TODAY, cardioLabel: (t) => t });
  assert.equal(c.lead, 'Yeni hafta, kardiyo hedefin 90 dk.');
  assert.match(c.rest, /^Geçen hafta \d+ dk yaptın\.$/);
  const n = P.tabLede(s, 'nutrition', { today: TODAY });
  assert.match(n.lead, /^Son 7 günde günde ortalama 1\.370 kcal\.$/);
});

test('gerçek katalogla kas eşlemesi ve 1000+ setle hız', () => {
  const ctx = { window: {} };
  vm.createContext(ctx);
  for (const f of ['exercise-guide.js', 'exercise-catalog.js']) vm.runInContext(readFileSync(path.join(ROOT, f), 'utf8'), ctx);
  const G = ctx.window.EXERCISE_GUIDE || {}, CAT = ctx.window.EXERCISE_CATALOG || [];
  const byTitle = {}; CAT.forEach((c) => { byTitle[c.title.toLowerCase()] = c; });
  // uygulamadaki shortMuscle ile aynı tablo
  const SHORT = [[/göğüs/, 'Göğüs'], [/omuz/, 'Omuz'], [/triceps/, 'Triceps'], [/biceps|brakiyalis/, 'Biceps'], [/ön kol/, 'Ön kol'], [/kanat|orta sırt|sırt/, 'Sırt'], [/trapez/, 'Trapez'], [/bel/, 'Bel'], [/karın/, 'Karın'], [/ön bacak|quadriceps/, 'Ön bacak'], [/arka bacak|hamstring/, 'Arka bacak'], [/kalça/, 'Kalça'], [/baldır/, 'Baldır'], [/iç bacak|adduktor/, 'Ön bacak'], [/kaval|tibialis/, 'Baldır'], [/boyun/, 'Trapez']];
  const short = (l) => { const t = String(l).toLocaleLowerCase('tr'); for (const [re, g] of SHORT) if (re.test(t)) return g; return null; };
  const realMuscleOf = (name) => { const key = Object.keys(G).find((x) => x.toLowerCase() === name.toLowerCase()); const g = key ? G[key] : byTitle[name.toLowerCase()]; return g ? { primary: (g.primary || []).map(short).filter(Boolean), secondary: (g.secondary || []).map(short).filter(Boolean) } : null; };
  assert.ok(realMuscleOf('Leg Press').primary.includes('Ön bacak'));
  assert.ok(realMuscleOf('Lat Pulldown').primary.includes('Sırt'));
  const big = makeState(TODAY, { days: 400, seed: 3 });
  let sets = 0; Object.values(big.days).forEach((d) => d.exercises.forEach((e) => { sets += e.sets.length; }));
  assert.ok(sets > 1000, 'setler ' + sets);
  const t0 = performance.now();
  const M = P.compute(big, { today: TODAY, muscleOf: realMuscleOf });
  const ms = performance.now() - t0;
  assert.ok(ms < 150, 'hesap ' + ms.toFixed(1) + ' ms');
  assert.ok(M.idx.keys.length <= 366);
  assert.ok(M.m28.totalSets > 0 && M.m28.top);
  assert.ok(M.strength.length >= 10);
  assert.equal(M.load.reliable, true);
  for (const g of P.GROUPS) assert.ok(P.GROUP_SLUGS[g], g);
});
