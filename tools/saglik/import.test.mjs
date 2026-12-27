// Apple Sağlık antrenman içe aktarma (saglik-import.js) birim testleri.
// Çalıştırma: node --test tools/saglik/import.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const S = require('../../saglik-import.js');

const ids = () => { let n = 0; return () => 'id' + (++n); };
const opts = () => ({ newId: ids(), estimate: (t, dk) => dk * 7 });

test('tür eşlemesi: kuvvet kardiyo değil', () => {
  for (const t of ['Traditional Strength Training', 'Functional Strength Training', 'HKWorkoutActivityTypeTraditionalStrengthTraining',
    'Geleneksel Kuvvet Antrenmanı', 'Fonksiyonel Güç Antrenmanı', 'GELENEKSEL KUVVET ANTRENMANI', 'Core Training', 'guc', 'Strength training']) {
    assert.deepEqual(S.mapType(t), { kind: 'strength', type: 'guc' }, t);
  }
});

test('tür eşlemesi: kardiyo türleri', () => {
  const cases = {
    'High Intensity Interval Training': 'hiit', 'HIIT': 'hiit', 'Yüksek Yoğunluklu Aralıklı Antrenman': 'hiit',
    'Elliptical': 'eliptik', 'Eliptik': 'eliptik', 'Stair Climbing': 'merdiven', 'Stairs': 'merdiven', 'Merdiven Çıkma': 'merdiven', 'Step Training': 'merdiven',
    'Swimming': 'yuzme', 'Yüzme': 'yuzme', 'Pool Swim': 'yuzme', 'Cycling': 'bisiklet', 'Bisiklet Sürme': 'bisiklet', 'Indoor Cycle': 'bisiklet',
    'Running': 'kosu', 'Koşu': 'kosu', 'Indoor Run': 'kosu', 'Walking': 'yurus', 'Yürüyüş': 'yurus', 'İç Mekân Yürüyüşü': 'yurus', 'Hiking': 'yurus',
    'Rowing': 'kurek', 'Kürek Çekme': 'kurek', 'Jump Rope': 'ip', 'İp Atlama': 'ip', 'Soccer': 'futbol', 'Basketbol': 'basket',
    'Other': 'diger', 'Diğer': 'diger', 'Yoga': 'diger', 'Mixed Cardio': 'diger', 'Pilates': 'diger',
    yurus: 'yurus', kosu: 'kosu', bisiklet: 'bisiklet', yuzme: 'yuzme', ip: 'ip', diger: 'diger', walking: 'yurus', other: 'diger'
  };
  for (const [raw, type] of Object.entries(cases)) assert.deepEqual(S.mapType(raw), { kind: 'cardio', type }, raw);
  assert.equal(S.mapType(''), null);
  assert.equal(S.mapType(null), null);
});

test('süre ayrıştırma', () => {
  const ok = { '52': 52, '52,5': 52.5, '52.5': 52.5, '52 dk': 52, '1 sa 5 dk': 65, '1h 5m': 65, '1h5m': 65, '45 min': 45, '45 min.': 45,
    '0:52:10': 52 + 10 / 60, '1:05:00': 65, '52:30': 52.5, '3120 sn': 52, '1 saat': 60, ' 30 ': 30 };
  for (const [v, m] of Object.entries(ok)) assert.ok(Math.abs(S.parseDuration(v) - m) < 1e-9, v + ' → ' + S.parseDuration(v));
  assert.equal(S.parseDuration(''), null);
  assert.equal(S.parseDuration(null), null);
  for (const v of ['abc', '52 km', '5 dk 3', '1:2:3:4', '--5', '1.2.3']) assert.ok(Number.isNaN(S.parseDuration(v)), v);
});

test('enerji, mesafe, nabız ayrıştırma', () => {
  assert.equal(S.parseEnergy('310'), 310);
  assert.equal(S.parseEnergy('310 kcal'), 310);
  assert.equal(S.parseEnergy('310,5 kcal'), 310.5);
  assert.equal(S.parseEnergy('1.297 kcal'), 1297);
  assert.ok(Math.abs(S.parseEnergy('1.297 kJ') - 310) < 0.1);
  assert.equal(S.parseEnergy(''), null);
  assert.ok(Number.isNaN(S.parseEnergy('310 km')));
  assert.equal(S.parseDistance('5,1'), 5.1);
  assert.equal(S.parseDistance('5.1 km'), 5.1);
  assert.equal(S.parseDistance('5100 m'), 5.1);
  assert.ok(Math.abs(S.parseDistance('3,2 mi') - 5.1499) < 0.001);
  assert.ok(Number.isNaN(S.parseDistance('5 kcal')));
  assert.equal(S.parseHr('142'), 142);
  assert.equal(S.parseHr('142 bpm'), 142);
  assert.ok(Number.isNaN(S.parseHr('142 kg')));
});

test('doğrulama: sınırlar ve hatalı değerler', () => {
  const bad = [
    [{ tip: 'Koşu', dk: '0' }, /süre/], [{ tip: 'Koşu', dk: '601' }, /süre/], [{ tip: 'Koşu' }, /süre yok/], [{ dk: '30' }, /tür/],
    [{ tip: 'Koşu', dk: '30', kcal: '6000' }, /kalori/], [{ tip: 'Koşu', dk: '30', kcal: '-5' }, /kalori/],
    [{ tip: 'Koşu', dk: '30', km: '400' }, /mesafe/], [{ tip: 'Koşu', dk: '30', km: 'çok' }, /mesafe/], [{ tip: 'Koşu', dk: 'yarım saat' }, /süre/]
  ];
  for (const [raw, re] of bad) { const r = S.normalizeWorkout(raw); assert.equal(r.ok, false, JSON.stringify(raw)); assert.match(r.err, re); }
  const r = S.normalizeWorkout({ tip: 'Koşu', dk: '32', km: '5,1 km', kcal: '0', nabiz: '300', baslangic: ' 2026-12-27T07:15\u0000 ' });
  assert.equal(r.ok, true);
  assert.equal(r.item.kcal, null, '0 kcal = saat göndermedi');
  assert.equal(r.item.avgHr, null, 'aralık dışı nabız yok sayılır');
  assert.equal(r.item.key, '2026-12-27T07:15');
  assert.equal(S.normalizeWorkout({ tip: 'Koşu', dk: '30', id: 'x'.repeat(200) }).item.key.length, 64);
  const g = S.normalizeWorkout({ tip: 'Traditional Strength Training', dk: '50', km: '2' });
  assert.equal(g.item.distanceKm, null, 'kuvvette mesafe tutulmaz');
});

test('çoklu liste: ayırıcılar, hatalı satır, aynı çalıştırmada tekrar', () => {
  const txt = 'Geleneksel Kuvvet Antrenmanı;52;;310 kcal;2026-12-27T18:05:00+03:00\r\nKoşu;32;5,1 km;298;2026-12-27T07:15:00+03:00\n\nbozuk satır\nKoşu;32;5,1 km;298;2026-12-27T07:15:00+03:00~Yürüyüş;0;;;x';
  const r = S.parseList(txt);
  assert.deepEqual(r.items.map((i) => [i.kind, i.type, i.durationMin, i.kcal, i.key]), [
    ['strength', 'guc', 52, 310, '2026-12-27T18:05:00+03:00'],
    ['cardio', 'kosu', 32, 298, '2026-12-27T07:15:00+03:00']
  ]);
  assert.deepEqual(r.errors.map((e) => e.line), [3, 5]);
  const noKey = S.parseList('HIIT;20;;150');
  assert.equal(noKey.items[0].key, 'fp:hiit:20:150:0');
  assert.deepEqual(S.parseList(''), { items: [], errors: [] });
  assert.equal(S.parseList('x'.repeat(5000)).errors[0].err, 'çok uzun');
  assert.equal(S.parseList(Array.from({ length: 25 }, (_, i) => 'Koşu;' + (i + 1)).join('\n')).items.length, 20);
  assert.equal(S.parseList(42).errors.length, 1);
});

test('eski tekli parametreler', () => {
  const p = (o) => (k) => (k in o ? o[k] : null);
  assert.equal(S.fromLegacyParams(p({ adim: '8000' })), null);
  const r = S.fromLegacyParams(p({ kardiyoTip: 'kosu', kardiyoDk: '32', kardiyoKm: '5.1', kardiyoKcal: '310', kardiyoId: '2026-09-27-sabah', kardiyoNabiz: '150' }));
  assert.deepEqual(r.item, { kind: 'cardio', type: 'kosu', durationMin: 32, distanceKm: 5.1, kcal: 310, avgHr: 150, key: '2026-09-27-sabah', start: null });
  const noId = S.fromLegacyParams(p({ kardiyoTip: 'yurus', kardiyoDk: '20' }));
  assert.equal(noId.item.key, '', 'eski kimliksiz kardiyo eskisi gibi kimliksiz');
  const st = S.fromLegacyParams(p({ kardiyoTip: 'Traditional Strength Training', kardiyoDk: '45', kardiyoKcal: '250' }));
  assert.equal(st.item.kind, 'strength');
  assert.equal(st.item.key, 'fp:guc:45:250:0', 'kuvvet her zaman tekilleştirilir');
  assert.equal(S.fromLegacyParams(p({ kardiyoTip: 'kosu', kardiyoDk: 'abc' })).ok, false);
});

test('güne işleme: kuvvet + kardiyo, kcalBasis, tekrar çalıştırma', () => {
  const day = { exercises: [], cardio: [], durationMin: null };
  const items = S.parseList('Traditional Strength Training;52;;310;A\nRunning;32;5,1;298;B\nWalking;20;;;C').items;
  const o = opts();
  const r1 = S.applyToDay(day, items, o);
  assert.deepEqual([r1.strength, r1.cardio, r1.dupes, r1.strengthMin, r1.strengthKcal, r1.cardioMin], [1, 2, 0, 52, 310, 52]);
  assert.equal(day.durationMin, 52);
  assert.equal(day.workoutKcal, 310);
  assert.equal(day.workoutKcalBasis, 'watch');
  assert.deepEqual(day.workoutImportIds, ['A']);
  assert.deepEqual(day.cardio.map((c) => [c.type, c.durationMin, c.calories, c.kcalBasis, c.importId]), [['kosu', 32, 298, 'watch', 'B'], ['yurus', 20, 140, 'net', 'C']]);
  assert.ok(!day.cardio.some((c) => c.type === 'guc'), 'kuvvet kardiyoya girmedi');
  const snap = JSON.stringify(day);
  const r2 = S.applyToDay(day, S.parseList('Traditional Strength Training;52;;310;A\nRunning;32;5,1;298;B\nWalking;20;;;C').items, opts());
  assert.equal(r2.changed, false);
  assert.equal(r2.dupes, 3);
  assert.equal(JSON.stringify(day), snap, 'tekrar çalıştırmada hiçbir şey değişmedi');
  assert.equal(S.summaryText(r1), '52 dk kuvvet antrenmanı (310 kcal), 52 dk kardiyo');
});

test('güne işleme: aynı gün ikinci kuvvet toplanır, elle girilmiş süre ezilmez', () => {
  const day = { cardio: [], durationMin: null };
  S.applyToDay(day, S.parseList('Kuvvet;40;;200;s1').items, opts());
  S.applyToDay(day, S.parseList('Kuvvet;20;;;s2').items, opts());
  assert.equal(day.durationMin, 60);
  assert.equal(day.workoutKcal, 200);
  const manual = { cardio: [], durationMin: 70 };
  S.applyToDay(manual, S.parseList('Kuvvet;55;;300;m1').items, opts());
  assert.equal(manual.durationMin, 70, 'saat oturumundan/elle gelen süre aynı antrenman sayılır, uzun olan kalır');
  assert.equal(manual.workoutKcal, 300);
  const noKey = { cardio: [] };
  assert.equal(S.applyToDay(noKey, [{ kind: 'strength', type: 'guc', durationMin: 30, key: '' }], opts()).changed, false);
  assert.equal(S.applyToDay(null, [], opts()).changed, false);
});

test('güne işleme: eski kimliksiz kardiyo eskisi gibi her seferinde eklenir; kimlikli kardiyo bir kez', () => {
  const p = (o) => (k) => (k in o ? o[k] : null);
  const day = { cardio: [] };
  const leg = () => S.fromLegacyParams(p({ kardiyoTip: 'yurus', kardiyoDk: '20' })).item;
  S.applyToDay(day, [leg()], opts()); S.applyToDay(day, [leg()], opts());
  assert.equal(day.cardio.length, 2);
  assert.equal(day.cardio[0].importId, null);
  const withId = () => S.fromLegacyParams(p({ kardiyoTip: 'kosu', kardiyoDk: '30', kardiyoId: 'k1' })).item;
  S.applyToDay(day, [withId()], opts()); S.applyToDay(day, [withId()], opts());
  assert.equal(day.cardio.filter((c) => c.importId === 'k1').length, 1);
  assert.equal(day.cardio.filter((c) => c.importId === 'k1')[0].kcalBasis, 'net');
});

test('kimlik listesi sınırlı, normalizeDayFields temizler', () => {
  const day = { cardio: [] };
  const many = Array.from({ length: 50 }, (_, i) => ({ kind: 'strength', type: 'guc', durationMin: 1, kcal: null, key: 'k' + i }));
  S.applyToDay(day, many, opts());
  assert.equal(day.workoutImportIds.length, 40);
  assert.equal(day.workoutImportIds[39], 'k49');
  const out = S.normalizeDayFields({ workoutKcal: 310.4, workoutKcalBasis: 'watch', workoutImportIds: ['a', 5, '', 'x'.repeat(65), 'b'] }, {});
  assert.deepEqual(out, { workoutKcal: 310, workoutKcalBasis: 'watch', workoutImportIds: ['a', 'b'] });
  assert.deepEqual(S.normalizeDayFields({ workoutKcal: -3, workoutImportIds: 'a' }, {}), {});
  assert.deepEqual(S.normalizeDayFields({ workoutKcal: 100, workoutKcalBasis: 'xx' }, {}), { workoutKcal: 100, workoutKcalBasis: 'net' });
});
