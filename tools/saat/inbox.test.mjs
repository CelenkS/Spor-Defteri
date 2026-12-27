// saat-inbox.js birim testleri: olay doğrulama, birleştirme, tekilleştirme (cid), gün işleme, geri alma, saat özeti.
// Çalıştırma: node --test tools/saat/
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const S = require('../../saat-inbox.js');

const NOW = new Date(2026, 11, 27, 18, 30); // 27 Ara 2026 Pazar, yerel saat
let idc = 0;
const opts = () => ({ now: NOW, newId: () => 'id' + (++idc), emptyDay: () => ({ nutrition: [], workoutType: null, exercises: [], durationMin: null }) });
function baseState() {
  return {
    plan: { 0: 'push', 1: 'pull', 2: 'rest', 3: 'legs', 4: 'rest', 5: 'upper', 6: 'rest' },
    exercisePlans: {
      push: [{ id: 'p1', name: 'Chest Press Machine', sets: 2 }, { id: 'p2', name: 'Pec Deck', sets: 2 }],
      pull: [{ id: 'q1', name: 'Lat Pulldown', sets: 2 }], legs: [], upper: []
    },
    days: {}
  };
}
const ev = (cid, extra) => Object.assign({ type: 'set', src: 'watch', cid, day: '2026-12-27', exerciseName: 'Pec Deck', weight: '40', reps: '12' }, extra || {});
const item = (data) => ({ id: data.cid, data });

test('validateEvent: geçerli olay normalize edilir', () => {
  const v = S.validateEvent(ev('c-00000001', { weight: '62,5', exerciseName: 'Pec Deck · 40 kg × 12' }), 'c-00000001', NOW);
  assert.equal(v.ok, true);
  assert.equal(v.ev.weight, 62.5);
  assert.equal(v.ev.reps, 12);
  assert.equal(v.ev.name, 'Pec Deck');
  assert.equal(v.ev.day, '2026-12-27');
});
test('validateEvent: sayı tipleri ve nokta ondalık', () => {
  assert.equal(S.validateEvent(ev('c-00000002', { weight: 60, reps: 8 }), null, NOW).ev.weight, 60);
  assert.equal(S.validateEvent(ev('c-00000003', { weight: '62.5' }), null, NOW).ev.weight, 62.5);
  assert.equal(S.validateEvent(ev('c-00000004', { weight: 0 }), null, NOW).ok, true);
});
test('validateEvent: hatalı olaylar reddedilir', () => {
  const bad = [
    [null, 'nesne'], [[], 'dizi'], [ev('kisa'), 'kısa cid'], [ev('c-00000005', { reps: 0 }), 'tekrar 0'],
    [ev('c-00000006', { reps: 201 }), 'tekrar 201'], [ev('c-00000007', { reps: '8,5' }), 'ondalık tekrar'],
    [ev('c-00000008', { weight: -1 }), 'eksi kilo'], [ev('c-00000009', { weight: 1000.5 }), 'kilo > 1000'],
    [ev('c-00000010', { weight: 'abc' }), 'harf kilo'], [ev('c-00000011', { type: 'x' }), 'tür'],
    [ev('c-00000012', { src: 'web' }), 'kaynak'], [ev('c-00000013', { foo: 1 }), 'bilinmeyen alan'],
    [ev('c-00000014', { exerciseName: '' }), 'boş ad'], [ev('c-00000015', { exerciseName: 'x'.repeat(121) }), 'uzun ad'],
    [ev('c-00000016', { day: '2026-02-30' }), 'olmayan gün'], [ev('c-00000017', { day: '27.12.2026' }), 'gün biçimi'],
    [ev('c-00000018', { repeat: 'yes' }), 'repeat tipi'], [ev('c-00000019', { ts: 'dün' }), 'ts okunamaz'],
    [ev('c-00000020', { day: '2024-01-01' }), 'çok eski'], [ev('c-00000021', { weight: Infinity }), 'sonsuz'],
    [ev('c-00000022', { weight: NaN }), 'NaN']
  ];
  for (const [raw, why] of bad) assert.equal(S.validateEvent(raw, null, NOW).ok, false, why);
  const noReps = ev('c-00000023'); delete noReps.reps;
  assert.equal(S.validateEvent(noReps, null, NOW).ok, false, 'tekrar yok');
  const noName = ev('c-00000024'); delete noName.exerciseName;
  assert.equal(S.validateEvent(noName, null, NOW).ok, false, 'hareket yok');
  const noDay = ev('c-00000025'); delete noDay.day;
  assert.equal(S.validateEvent(noDay, null, NOW).ok, false, 'gün ve ts yok');
  assert.equal(S.validateEvent(ev('c-00000026'), 'baska-id-1', NOW).ok, false, 'belge kimliği != cid');
});
test('validateEvent: gelecekteki gün sonra tekrar denenir, yarın kabul', () => {
  const far = S.validateEvent(ev('c-00000027', { day: '2026-12-30' }), null, NOW);
  assert.equal(far.ok, false); assert.equal(far.retry, true);
  assert.equal(S.validateEvent(ev('c-00000028', { day: '2026-12-28' }), null, NOW).ok, true);
});
test('gün: day yoksa ts yerel güne çevrilir; yıl sınırı', () => {
  const e1 = ev('c-00000029'); delete e1.day; e1.ts = new Date(2026, 11, 27, 0, 5).toISOString();
  assert.equal(S.validateEvent(e1, null, NOW).ev.day, '2026-12-27');
  const e2 = ev('c-00000030'); delete e2.day; e2.ts = new Date(2026, 11, 26, 23, 59).getTime();
  assert.equal(S.validateEvent(e2, null, NOW).ev.day, '2026-12-26');
  const ny = new Date(2027, 0, 1, 0, 10);
  assert.equal(S.validateEvent(ev('c-00000031', { day: '2026-12-31' }), null, ny).ok, true);
  assert.equal(S.localDayKey(new Date(2026, 0, 5)), '2026-01-05');
  assert.equal(S.dayDiff('2026-12-31', '2027-01-01'), 1);
  assert.equal(S.parseDayKey('2026-13-01'), null);
});

test('applyEvents: plandaki harekete yeni giriş açar ve seti ekler', () => {
  const st = baseState();
  const r = S.applyEvents(st, [item(ev('c-10000001'))], opts());
  assert.equal(r.sets, 1);
  const day = st.days['2026-12-27'];
  assert.equal(day.exercises.length, 1);
  assert.equal(day.exercises[0].name, 'Pec Deck');
  assert.equal(day.exercises[0].sourcePlanId, 'p2');
  assert.deepEqual(day.exercises[0].sets, [{ reps: 12, weight: 40 }]);
  assert.deepEqual(st.inboxCids, ['c-10000001']);
  assert.ok(Array.isArray(day.nutrition), 'emptyDay ile oluşturuldu');
});
test('applyEvents: mevcut harekete (büyük/küçük harf, menü eki) ekler', () => {
  const st = baseState();
  st.days['2026-12-27'] = { exercises: [{ id: 'e1', name: 'Pec Deck', sets: [{ reps: 10, weight: 35 }], sourcePlanId: 'p2' }] };
  S.applyEvents(st, [item(ev('c-10000002', { exerciseName: 'pec deck · 35 kg × 10' }))], opts());
  assert.equal(st.days['2026-12-27'].exercises.length, 1);
  assert.equal(st.days['2026-12-27'].exercises[0].sets.length, 2);
});
test('applyEvents: kimlikle eşleşme (giriş id ya da plan id)', () => {
  const st = baseState();
  st.days['2026-12-27'] = { exercises: [{ id: 'e9', name: 'Cable Fly', sets: [], sourcePlanId: 'p2' }] };
  S.applyEvents(st, [item({ type: 'set', src: 'watch', cid: 'c-10000003', day: '2026-12-27', exerciseId: 'p2', reps: 10, weight: 20 })], opts());
  assert.equal(st.days['2026-12-27'].exercises[0].sets.length, 1, 'değiştirilmiş harekete plan id ile');
  S.applyEvents(st, [item({ type: 'set', src: 'watch', cid: 'c-10000004', day: '2026-12-27', exerciseId: 'p1', reps: 8, weight: 50 })], opts());
  const ex = st.days['2026-12-27'].exercises.find((x) => x.sourcePlanId === 'p1');
  assert.equal(ex.name, 'Chest Press Machine');
  const r = S.applyEvents(st, [item({ type: 'set', src: 'watch', cid: 'c-10000005', day: '2026-12-27', exerciseId: 'yok', reps: 8 })], opts());
  assert.equal(r.skipped.length, 1, 'bilinmeyen kimlik, ad yok');
});
test('applyEvents: planda olmayan hareket yeni giriş olarak eklenir', () => {
  const st = baseState();
  S.applyEvents(st, [item(ev('c-10000006', { exerciseName: 'Bulgarian Split Squat', weight: '12,5', reps: '10' }))], opts());
  const ex = st.days['2026-12-27'].exercises[0];
  assert.equal(ex.name, 'Bulgarian Split Squat');
  assert.equal(ex.sourcePlanId, undefined);
  assert.deepEqual(ex.sets, [{ reps: 10, weight: 12.5 }]);
});
test('applyEvents: başka günün planına göre eşleşir (dün = cumartesi dinlenme)', () => {
  const st = baseState();
  S.applyEvents(st, [item(ev('c-10000007', { day: '2026-12-28', exerciseName: 'Lat Pulldown' }))], opts());
  assert.equal(st.days['2026-12-28'].exercises[0].sourcePlanId, 'q1', 'pazartesi pull');
  S.applyEvents(st, [item(ev('c-10000008', { day: '2026-12-26', exerciseName: 'Pec Deck' }))], opts());
  assert.equal(st.days['2026-12-26'].exercises[0].sourcePlanId, undefined, 'cumartesi dinlenme: plan yok');
});

test('tekilleştirme: aynı olay yeniden gelirse ikinci kez eklenmez', () => {
  const st = baseState();
  const e = ev('c-20000001');
  S.applyEvents(st, [item(e)], opts());
  const r2 = S.applyEvents(st, [item(e)], opts());
  assert.equal(r2.sets, 0); assert.deepEqual(r2.dupes, ['c-20000001']); assert.equal(r2.changed, false);
  const r3 = S.applyEvents(st, [item(ev('c-20000002')), item(ev('c-20000002'))], opts());
  assert.equal(r3.sets, 1, 'aynı partide iki kez');
  assert.equal(st.days['2026-12-27'].exercises[0].sets.length, 2);
});
test('tekilleştirme: ikinci cihaz (state kopyası cid içeriyor) uygulamaz', () => {
  const a = baseState();
  S.applyEvents(a, [item(ev('c-20000003'))], opts());
  const b = JSON.parse(JSON.stringify(a)); // diğer cihaz kaydedilmiş belgeyi aldı
  const r = S.applyEvents(b, [item(ev('c-20000003'))], opts());
  assert.equal(r.sets, 0);
  assert.equal(b.days['2026-12-27'].exercises[0].sets.length, 1);
});
test('tekilleştirme: cid listesi sınırlı (en yeniler kalır)', () => {
  const st = baseState();
  st.inboxCids = Array.from({ length: 300 }, (_, i) => 'old-' + String(i).padStart(6, '0'));
  S.applyEvents(st, [item(ev('c-20000004'))], opts());
  assert.equal(st.inboxCids.length, S.CID_CAP);
  assert.equal(st.inboxCids[st.inboxCids.length - 1], 'c-20000004');
  assert.equal(st.inboxCids[0], 'old-000001');
  assert.equal(S.normalizeCids(['ok-12345678', 5, 'kisa', null]).length, 1);
});

test('son seti tekrarla: en son set girilen hareketin son seti, zaman sırasıyla', () => {
  const st = baseState();
  const t0 = Date.parse('2026-12-27T15:00:00Z');
  const r = S.applyEvents(st, [
    item({ type: 'set', repeat: true, src: 'watch', cid: 'c-30000003', day: '2026-12-27', ts: t0 + 3000 }),
    item(ev('c-30000002', { exerciseName: 'Pec Deck', weight: '40', reps: '12', ts: t0 + 2000 })),
    item(ev('c-30000001', { exerciseName: 'Chest Press Machine', weight: '60', reps: '8', ts: t0 + 1000 }))
  ], opts());
  assert.equal(r.sets, 3);
  const exs = st.days['2026-12-27'].exercises;
  assert.equal(exs[0].name, 'Chest Press Machine');
  assert.deepEqual(exs[1].sets, [{ reps: 12, weight: 40 }, { reps: 12, weight: 40 }]);
});
test('son seti tekrarla: mode korunur; set yoksa atlanır', () => {
  const st = baseState();
  st.days['2026-12-27'] = { exercises: [{ id: 'e1', name: 'Pec Deck', sets: [{ reps: 10, weight: 35, mode: 'drop' }] }] };
  S.applyEvents(st, [item({ type: 'set', repeat: true, src: 'watch', cid: 'c-30000004', day: '2026-12-27' })], opts());
  assert.deepEqual(st.days['2026-12-27'].exercises[0].sets[1], { reps: 10, weight: 35, mode: 'drop' });
  const empty = baseState();
  const r = S.applyEvents(empty, [item({ type: 'set', repeat: true, src: 'watch', cid: 'c-30000005', day: '2026-12-27' })], opts());
  assert.equal(r.skipped.length, 1); assert.equal(r.skipped[0].retry, false);
  assert.equal(empty.days['2026-12-27'], undefined, 'boş gün oluşturulmadı');
});

test('workout_start / workout_end süreyi yazar; rest değişiklik yapmaz', () => {
  const st = baseState();
  const t0 = new Date(2026, 11, 27, 17, 0).getTime();
  S.applyEvents(st, [item({ type: 'workout_start', src: 'watch', cid: 'c-40000001', ts: t0 })], opts());
  assert.equal(st.watchSession.day, '2026-12-27');
  S.applyEvents(st, [item({ type: 'rest', src: 'watch', cid: 'c-40000002', ts: t0 + 60000 })], opts());
  const r = S.applyEvents(st, [item({ type: 'workout_end', src: 'watch', cid: 'c-40000003', ts: t0 + 52 * 60000 })], opts());
  assert.equal(r.ends, 1);
  assert.equal(st.days['2026-12-27'].durationMin, 52);
  assert.equal(st.watchSession, null);
});

test('karışık parti: hatalılar atlanır, geçerliler işlenir', () => {
  const st = baseState();
  const r = S.applyEvents(st, [item(ev('c-50000001')), { id: 'bozuk-0001', data: { type: 'set' } }, null, item(ev('c-50000002', { reps: '999' }))], opts());
  assert.equal(r.sets, 1);
  assert.equal(r.skipped.length, 2);
  assert.ok(r.skipped.every((s) => s.retry === false));
});
test('applyEvents: bozuk state ile çökmez', () => {
  assert.doesNotThrow(() => S.applyEvents(null, [item(ev('c-50000003'))], opts()));
  const st = { plan: {}, exercisePlans: {} };
  const r = S.applyEvents(st, [item(ev('c-50000004'))], opts());
  assert.equal(r.sets, 1);
  const st2 = baseState(); st2.days['2026-12-27'] = { exercises: 'bozuk' };
  assert.equal(S.applyEvents(st2, [item(ev('c-50000005'))], opts()).sets, 1);
});

test('undoApplied: değerle geri alır, oluşturulan boş hareketi siler, cid işlenmiş kalır', () => {
  const st = baseState();
  const r = S.applyEvents(st, [item(ev('c-60000001')), item(ev('c-60000002', { weight: '45', reps: '10' }))], opts());
  const copy = JSON.parse(JSON.stringify(st)); // uzaktan yenilenmiş state (nesne kimlikleri farklı)
  assert.equal(S.undoApplied(copy, r.applied), 2);
  assert.equal(copy.days['2026-12-27'].exercises.length, 0);
  assert.equal(S.applyEvents(copy, [item(ev('c-60000001'))], opts()).sets, 0);
});

test('buildWatchSummary: bugünün planı, son değerler, menü ve metin', () => {
  const st = baseState();
  st.days['2026-12-20'] = { exercises: [{ id: 'a', name: 'Chest Press Machine', sets: [{ reps: 8, weight: 60 }, { reps: 7, weight: 62.5 }] }] };
  st.days['2026-12-27'] = { exercises: [{ id: 'b', name: 'Cable Fly', sourcePlanId: 'p2', sets: [{ reps: 12, weight: 15 }] }, { id: 'c', name: 'Push Up', sets: [] }] };
  const w = S.buildWatchSummary(st, { now: NOW, typeLabel: (t) => ({ push: 'Push' })[t] || t });
  assert.equal(w.today.day, '2026-12-27');
  assert.equal(w.today.type, 'push');
  assert.deepEqual(w.today.ex.map((x) => x.n), ['Chest Press Machine', 'Cable Fly', 'Push Up']);
  assert.deepEqual(w.today.ex[0], { n: 'Chest Press Machine', w: 62.5, r: 7, s: 2 });
  assert.deepEqual(w.today.ex[1], { n: 'Cable Fly', w: 15, r: 12, s: 2, d: 1 });
  assert.equal(w.watchMenu.split('\n')[0], 'Chest Press Machine · 62,5 kg × 7');
  assert.equal(w.watchMenu.split('\n')[2], 'Push Up');
  assert.match(w.watchText, /^27\.12 · Push günü\n• Chest Press Machine — 62,5 kg × 7 \(0\/2\)/);
  // menü satırı geri gönderilince doğru harekete düşer
  const v = S.validateEvent(ev('c-70000001', { exerciseName: w.watchMenu.split('\n')[1] }), null, NOW);
  assert.equal(v.ev.name, 'Cable Fly');
  assert.ok(JSON.stringify(w).length < 1500, 'kısa kalmalı');
});
test('buildWatchSummary: dinlenme günü son hareketleri önerir; tırnaklar temizlenir', () => {
  const st = baseState();
  st.plan[0] = 'rest';
  st.days['2026-12-25'] = { exercises: [{ id: 'a', name: 'Lat "Wide" Pulldown', sets: [{ reps: 10, weight: 50 }] }] };
  const w = S.buildWatchSummary(st, { now: NOW });
  assert.equal(w.today.recent, true);
  assert.equal(w.watchMenu, 'Lat Wide Pulldown · 50 kg × 10');
  assert.match(w.watchText, /dinlenme günü/);
  assert.doesNotThrow(() => JSON.parse('{"x":"' + w.watchMenu + '"}'));
});
test('cleanName ve parseNumber kenar durumları', () => {
  assert.equal(S.cleanName('  Leg   Press \n'), 'Leg Press');
  assert.equal(S.cleanName('A\\B'), 'AB');
  assert.equal(S.parseNumber('1.000'), 1);
  assert.ok(Number.isNaN(S.parseNumber('12,345,6')));
  assert.ok(Number.isNaN(S.parseNumber(true)));
  assert.equal(S.parseTs(1766851200), 1766851200000, 'saniye → ms');
});
