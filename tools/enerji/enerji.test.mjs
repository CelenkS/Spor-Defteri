// Bugünkü enerjin: uyarlama kuralları, geri dönüş ve Türkçe hızlı ekleme ayrıştırıcısı.
// Çalıştırma: node --test tools/enerji/*.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const E = require('../../enerji.js');

const pe = (id, name, sets = 2) => ({ id, name, sets, repMin: 8, repMax: 12, targetWeight: null });
const PUSH = [pe('p1', 'Chest Press Machine'), pe('p2', 'Incline Chest Press Machine'), pe('p3', 'Pec Deck'), pe('p4', 'Machine Shoulder Press'), pe('p5', 'Lateral Raise Machine'), pe('p6', 'Rope Pushdown'), pe('p7', 'Overhead Rope Extension')];
const PULL = [pe('l1', 'Lat Pulldown'), pe('l2', 'Seated Cable Row'), pe('l3', 'Reverse Pec Deck'), pe('l4', 'Machine Preacher Curl')];
const LEGS = [pe('g1', 'Leg Press', 4), pe('g2', 'Smith Machine Squat', 3), pe('g3', 'Leg Extension', 3), pe('g4', 'Standing Calf Raise', 3)];
const ids = (arr) => arr.map((k) => k.item.id);

test('bölgeler, yapışma ve saklama', () => {
  assert.equal(E.zoneOf(100), 'tam'); assert.equal(E.zoneOf(67), 'tam'); assert.equal(E.zoneOf(66), 'yarim');
  assert.equal(E.zoneOf(34), 'yarim'); assert.equal(E.zoneOf(33), 'dusuk'); assert.equal(E.zoneOf(5), 'dusuk');
  assert.equal(E.zoneOf('abc'), 'tam'); assert.equal(E.zoneOf(-20), 'dusuk'); assert.equal(E.zoneOf(500), 'tam');
  assert.equal(E.snap(47), 50); assert.equal(E.snap(55), 50); assert.equal(E.snap(56), 56); assert.equal(E.snap(11), 15); assert.equal(E.snap(96), 100); assert.equal(E.snap(2), 5);
  assert.equal(E.storedEnergy(100), null); assert.equal(E.storedEnergy(140), null); assert.equal(E.storedEnergy(15), 15); assert.equal(E.storedEnergy(0), 5);
  assert.equal(E.dayEnergy({}), 100); assert.equal(E.dayEnergy({ energy: 42 }), 42); assert.equal(E.dayEnergy({ energy: 100 }), 100); assert.equal(E.dayEnergy({ energy: '42' }), 100); assert.equal(E.dayEnergy(null), 100);
  assert.match(E.headline(100).title, /Hepsi sığıyor/); assert.match(E.headline(50).title, /Önemli olan kalıyor/); assert.match(E.headline(15).title, /sonra dinlen/);
});

test('bileşik hareket tanıma: ad kalıbı önce, sonra katalog', () => {
  assert.equal(E.looksCompound('Chest Press Machine'), true);
  assert.equal(E.looksCompound('Lat Pulldown'), true);
  assert.equal(E.looksCompound('Seated Cable Row'), true);
  assert.equal(E.looksCompound('Pec Deck'), false);
  assert.equal(E.looksCompound('Reverse Pec Deck'), false);
  assert.equal(E.looksCompound('Leg Extension'), false);
  assert.equal(E.looksCompound('Arrow lunge'), true);
  assert.equal(E.looksCompound('Garip Hareket', () => true), true);
  assert.equal(E.looksCompound('Garip Hareket', () => null), false);
  assert.equal(E.looksCompound('Garip Hareket', () => { throw new Error('x'); }), false);
});

test('Tam gün: plan aynen', () => {
  const a = E.adaptDay(PUSH, 100);
  assert.equal(a.zone, 'tam'); assert.deepEqual(ids(a.kept), PUSH.map((x) => x.id)); assert.equal(a.rest.length, 0);
  assert.ok(a.kept.every((k) => k.sets === k.origSets));
});

test('Yarım gün: bileşikler kalır, yardımcılar çıkar, 3+ set azalır', () => {
  const a = E.adaptDay(PUSH, 50);
  assert.equal(a.zone, 'yarim');
  // 7 hareketin ~%55'i: 3 bileşik + plandaki sırası en önde olan yardımcı
  assert.deepEqual(ids(a.kept), ['p1', 'p2', 'p3', 'p4']);
  assert.deepEqual(a.rest.map((r) => r.item.id).sort(), ['p5', 'p6', 'p7']);
  assert.deepEqual(ids(E.adaptDay(PUSH, 40).kept), ['p1', 'p2', 'p4']);
  const l = E.adaptDay(LEGS, 50);
  assert.deepEqual(ids(l.kept), ['g1', 'g2']);
  assert.deepEqual(l.kept.map((k) => k.sets), [3, 2]); // 4→3, 3→2
  // ince ayar: daha yüksek enerji daha çok hareket bırakır
  assert.ok(E.adaptDay(PUSH, 66).kept.length > E.adaptDay(PUSH, 34).kept.length);
  assert.ok(E.adaptDay(PUSH, 34).kept.length >= 2);
});

test('Düşük gün: 1-2 temel hareket, en fazla 2 set', () => {
  const a = E.adaptDay(LEGS, 15);
  assert.equal(a.zone, 'dusuk'); assert.equal(a.minimal, true);
  assert.deepEqual(ids(a.kept), ['g1', 'g2']); assert.ok(a.kept.every((k) => k.sets <= 2));
  assert.equal(E.adaptDay(LEGS, 8).kept.length, 1);
});

test('önemli işareti ve başlanmış hareket her zaman kalır', () => {
  const pins = ['pec deck', 'rope pushdown'];
  const a = E.adaptDay(PUSH, 15, { pins });
  assert.ok(ids(a.kept).includes('p3') && ids(a.kept).includes('p6'));
  assert.deepEqual(ids(a.kept), ['p1', 'p2', 'p3', 'p6'], 'yıldız temel hareketleri yerinden etmez, ek olarak kalır');
  assert.equal(E.adaptDay(PUSH, 15, { pins: ['pec deck', 'rope pushdown', 'lateral raise machine', 'overhead rope extension'] }).kept.length, 5, 'düşükte en fazla 3 yıldızlı ek');
  const b = E.adaptDay(PUSH, 50, { pins: ['overhead rope extension'] });
  assert.ok(ids(b.kept).includes('p7'));
  const c = E.adaptDay(PUSH, 15, { doneIds: ['p5'] });
  const k5 = c.kept.find((k) => k.item.id === 'p5');
  assert.ok(k5 && k5.done && k5.sets === 2);
});

test('boş ve bozuk girdiler patlamaz', () => {
  assert.deepEqual(E.adaptDay([], 15).kept, []);
  assert.deepEqual(E.adaptDay(null, 15).kept, []);
  assert.equal(E.adaptDay([{ id: 'x', name: 'Squat', sets: 'üç' }], 50).kept[0].sets, 0);
  assert.equal(E.adaptDay([pe('a', 'Squat', 5)], 15).kept.length, 1);
});

const WEEK = (energies) => {
  const types = ['push', 'rest', 'pull', 'legs', 'push', 'rest', 'rest'];
  const plans = { push: PUSH, pull: PULL, legs: LEGS };
  return types.map((t, i) => ({ key: '2026-12-' + String(21 + i).padStart(2, '0'), type: t, items: t === 'rest' ? [] : plans[t], energy: energies[i] ?? 100, doneIds: [] }));
};

test('hafta: kalmayanlar sonraki en hafif Tam güne kayar, en fazla 3', () => {
  const w = E.planWeek(WEEK([50]));
  const mon = w.byKey['2026-12-21'];
  assert.equal(mon.adapt.zone, 'yarim');
  // Pzt 4 hareket bıraktı: Çar (Pull, 4 hareket) en hafif; aynı adlı hareketi olan güne gitmez
  const total = mon.moved.length + mon.skipped.length;
  assert.equal(total, PUSH.length - mon.adapt.kept.length);
  assert.ok(mon.moved.length >= 1);
  mon.moved.forEach((m) => assert.ok(m.toKey > '2026-12-21'));
  const fri = w.byKey['2026-12-25'];
  assert.ok(!fri.incoming.some((x) => x.item.name === 'Pec Deck'), 'aynı adlı hareketi zaten olan güne eklenmez');
  Object.values(w.byKey).forEach((d) => assert.ok(d.incoming.length <= E.MAX_IN));
  const inc = Object.values(w.byKey).flatMap((d) => d.incoming);
  assert.equal(inc.length, mon.moved.length);
  inc.forEach((x) => assert.equal(x.fromKey, '2026-12-21'));
  assert.equal(w.byKey['2026-12-22'].incoming.length, 0, 'dinlenme gününe hareket kaymaz');
});

test('hafta: düşük günde en önemli 2 yardımcı kayar, gerisi atlanır; Pazar düşükse hedef yok', () => {
  const w = E.planWeek(WEEK([15]));
  const mon = w.byKey['2026-12-21'];
  assert.ok(mon.moved.length <= E.LOW_MOVE);
  assert.equal(mon.moved.length + mon.skipped.length, PUSH.length - mon.adapt.kept.length);
  const sun = E.planWeek([{ key: '2026-12-27', type: 'legs', items: LEGS, energy: 15, doneIds: [] }]).byKey['2026-12-27'];
  assert.equal(sun.moved.length, 0); assert.equal(sun.skipped.length, 2);
});

test('hafta: enerjisi düşük güne başka günden hareket kaymaz', () => {
  const w = E.planWeek(WEEK([50, 100, 40, 40, 40]));
  ['2026-12-23', '2026-12-24', '2026-12-25'].forEach((k) => assert.equal(w.byKey[k].incoming.length, 0));
});

test('geri dönüş: enerji 100→15→100 planı birebir geri getirir, girdi değişmez', () => {
  const days = WEEK([100]);
  const snapshot = JSON.stringify(days);
  const full = JSON.stringify(E.planWeek(days));
  const low = E.planWeek(WEEK([15]));
  assert.notEqual(JSON.stringify(low), full);
  assert.equal(JSON.stringify(E.planWeek(WEEK([100]))), full);
  assert.equal(JSON.stringify(days), snapshot, 'planWeek girdiyi değiştirmemeli');
  E.adaptDay(PUSH, 15, { pins: ['pec deck'] });
  assert.equal(PUSH.length, 7); assert.equal(PUSH[2].sets, 2);
});

test('rutinler: önemli/sağlık/saatli kalır, gerisi yarına; tiklenen kalır', () => {
  const R = [
    { id: 'r-kahvalti', name: 'Kahvaltı', time: '08:00' },
    { id: 'r-vitamin', name: 'Vitaminler', time: null },
    { id: 'r-yarin', name: 'Yarını planla', time: '22:30' },
    { id: 'r-cilt', name: 'Cilt bakımı, akşam', time: null },
    { id: 'r-oda', name: 'Odayı topla', time: null }
  ];
  const t = E.adaptRoutines(R, 100); assert.equal(t.later.length, 0);
  const y = E.adaptRoutines(R, 50);
  assert.deepEqual(y.keep.map((r) => r.id), ['r-kahvalti', 'r-vitamin', 'r-yarin']);
  assert.deepEqual(y.later.map((r) => r.id), ['r-cilt', 'r-oda']);
  const d = E.adaptRoutines(R, 15);
  assert.deepEqual(d.keep.map((r) => r.id), ['r-kahvalti', 'r-vitamin']);
  const p = E.adaptRoutines(R, 15, { pins: ['r-oda'], doneIds: ['r-cilt'] });
  assert.deepEqual(p.keep.map((r) => r.id).sort(), ['r-cilt', 'r-kahvalti', 'r-oda', 'r-vitamin']);
  assert.deepEqual(E.adaptRoutines(null, 15).later, []);
});

test('hazır olma önerisi', () => {
  assert.equal(E.suggestEnergy({}), null);
  assert.equal(E.suggestEnergy({ sleepHours: 8, sleepGoal: 8 }).energy, 100);
  assert.equal(E.suggestEnergy({ sleepHours: 6.5, sleepGoal: 8 }).energy, 100);
  assert.equal(E.suggestEnergy({ sleepHours: 5, sleepGoal: 8 }).energy, 50);
  const bad = E.suggestEnergy({ sleepHours: 4.5, sleepGoal: 8, mood: 1, hrv: 30, hrvAvg: 50 });
  assert.equal(bad.energy, 15); assert.ok(bad.reasons.length >= 3);
  assert.equal(E.suggestEnergy({ tiredShare: 0.8 }).energy, 100);
  assert.equal(E.suggestEnergy({ tiredShare: 0.8, sleepHours: 6, sleepGoal: 8 }).energy, 50);
});

// ---------- hızlı ekleme ----------
const NOW = new Date(2026, 11, 27, 10, 0); // 27 Aralık 2026, Pazar
const P = (s, now = NOW) => E.parseQuick(s, now);

test('tarih: bugün, yarın, öbür gün, N gün sonra, gün adları, haftaya, ay adı, sayısal', () => {
  assert.equal(P('market').dateKey, '2026-12-27'); assert.equal(P('market').hasDate, false);
  assert.equal(P('bugün market').dateKey, '2026-12-27'); assert.equal(P('bugün market').hasDate, true);
  assert.equal(P('yarın market').dateKey, '2026-12-28');
  assert.equal(P('yarına market').dateKey, '2026-12-28');
  assert.equal(P('YARIN market').dateKey, '2026-12-28');
  assert.equal(P('yarin market').dateKey, '2026-12-28');
  assert.equal(P('öbür gün market').dateKey, '2026-12-29');
  assert.equal(P('3 gün sonra market').dateKey, '2026-12-30');
  assert.equal(P('2 hafta sonra market').dateKey, '2027-01-10');
  assert.equal(P('dün market').dateKey, '2026-12-26');
  assert.equal(P('pazartesi market').dateKey, '2026-12-28');
  assert.equal(P('cumaya market').dateKey, '2027-01-01');
  assert.equal(P('cumartesi market').dateKey, '2027-01-02');
  assert.equal(P('pazar market').dateKey, '2026-12-27', 'bugün pazarsa "pazar" bugündür');
  assert.equal(P('gelecek pazar market').dateKey, '2027-01-03');
  assert.equal(P('carsamba market').dateKey, '2026-12-30');
  assert.equal(P('haftaya market').dateKey, '2027-01-03');
  assert.equal(P('haftaya salı market').dateKey, '2026-12-29');
  assert.equal(P('haftaya salı market', new Date(2026, 11, 23)).dateKey, '2026-12-29');
  assert.equal(P('salı market', new Date(2026, 11, 23)).dateKey, '2026-12-29');
  assert.equal(P('12 ocak diş hekimi').dateKey, '2027-01-12');
  assert.equal(P('12 ocakta diş hekimi').dateKey, '2027-01-12');
  assert.equal(P('31 şubat x').dateKey, '2026-12-27', 'geçersiz tarih yok sayılır');
  assert.equal(P('5/1 fatura').dateKey, '2027-01-05');
  assert.equal(P('28/12/2026 fatura').dateKey, '2026-12-28');
  assert.equal(P('pazartesi günü market').text, 'Market');
});

test('saat: 18:00, 18.30, saat 6, 7de, akşam 7, gece 11, öğlen, öğleden sonra 3', () => {
  assert.equal(P('18:00 market').time, '18:00');
  assert.equal(P('market 18.30').time, '18:30');
  assert.equal(P('market saat 6').time, '06:00');
  assert.equal(P("market 7'de").time, '07:00');
  assert.equal(P('market 6da').time, '18:00');
  assert.equal(P('market 10da').time, '10:00');
  assert.equal(P('akşam 7 market').time, '19:00');
  assert.equal(P('sabah 7 koşu').time, '07:00');
  assert.equal(P('gece 11 kitap').time, '23:00');
  assert.equal(P('öğlen market').time, '12:00');
  assert.equal(P('öğleden sonra 3 toplantı').time, '15:00');
  assert.equal(P("yarın 9:15'te toplantı").time, '09:15');
  assert.equal(P('25:00 market').time, null);
  assert.equal(P('market 12.5 kg').time, null);
});

test('süre: dk, dakika, saat, yarım saat, 1,5 saat', () => {
  assert.equal(P('10 dk yürüyüş').durationMin, 10);
  assert.equal(P('10dk yürüyüş').durationMin, 10);
  assert.equal(P('45 dakika yoga').durationMin, 45);
  assert.equal(P('1 saat bisiklet').durationMin, 60);
  assert.equal(P('1,5 saat bisiklet').durationMin, 90);
  assert.equal(P('yarım saat esneme').durationMin, 30);
  assert.equal(P('saat 1 bisiklet').durationMin, null);
  assert.equal(P('saat 1 bisiklet').time, '01:00');
  assert.equal(P('9999 dk x').durationMin, null);
});

test('antrenman türü', () => {
  const a = P('yarın 18:00 bacak');
  assert.deepEqual([a.kind, a.dateKey, a.time, a.workoutType, a.text], ['workout', '2026-12-28', '18:00', 'legs', '']);
  assert.equal(P('salı push').workoutType, 'push');
  assert.equal(P('salı çekme günü').workoutType, 'pull');
  assert.equal(P('cuma üst vücut').workoutType, 'upper');
  assert.equal(P('cuma alt vücut antrenmanı').workoutType, 'legs');
  assert.equal(P('bugün izin').workoutType, 'rest');
  assert.equal(P('bacak günü').kind, 'workout');
  const g = P('yarın 7de spor');
  assert.equal(g.kind, 'agenda'); assert.equal(g.generic, true); assert.equal(g.time, '19:00'.replace('19', '07'));
  assert.equal(E.agendaText(g, 'Bacak'), 'Bacak antrenmanı');
  assert.equal(E.agendaText(P('yarın bacak 1 saat'), 'Bacak'), 'Bacak antrenmanı · 1 sa');
});

test('plan maddesi ve metin temizliği', () => {
  const w = P('10 dk yürüyüş');
  assert.deepEqual([w.kind, w.text, w.durationMin], ['agenda', 'Yürüyüş', 10]);
  assert.equal(E.agendaText(w), 'Yürüyüş · 10 dk');
  assert.equal(E.agendaText(P('anneyi ara 10 dk')), 'Anneyi ara · 10 dk');
  assert.equal(P('cuma akşam 7 koşu 30 dk').text, 'Koşu');
  assert.equal(P('market, ').text, 'Market');
  assert.equal(P('ve market').text, 'Market');
  assert.equal(P('Ödev teslimi cuma').text, 'Ödev teslimi');
  assert.equal(E.fmtDur(75), '1 sa 15 dk'); assert.equal(E.fmtDur(120), '2 sa');
});

test('rutin: her gün, hafta içi, hafta sonu, her pazartesi ve perşembe, günleri, sabahları', () => {
  const r = P('her gün 22:30 vitamin');
  assert.deepEqual([r.kind, r.time, r.text, r.routineDays.join(), r.dateKey], ['routine', '22:30', 'Vitamin', '0,1,2,3,4,5,6', null]);
  assert.equal(P('hafta içi 07:00 su iç').routineDays.join(), '1,2,3,4,5');
  assert.equal(P('haftasonu temizlik').routineDays.join(), '0,6');
  assert.equal(P('her pazartesi ve perşembe yoga').routineDays.join(), '1,4');
  assert.equal(P('her salı, cuma yüzme').routineDays.join(), '2,5');
  assert.equal(P('pazartesi ve çarşamba günleri koşu').routineDays.join(), '1,3');
  const s = P('sabahları esneme');
  assert.equal(s.kind, 'routine'); assert.equal(s.period, 'sabah'); assert.equal(s.text, 'Esneme');
  assert.equal(P('her akşam kitap oku').period, 'aksam');
  assert.equal(P('her gün'), null, 'tek başına tekrar sözcüğü bir şey eklemez');
});

test('kayıt: uyku, su, adım', () => {
  assert.deepEqual(P('7 saat uyudum').log, { sleepHours: 7 });
  assert.deepEqual(P('dün 6,5 saat uyudum').log, { sleepHours: 6.5 }); assert.equal(P('dün 6,5 saat uyudum').dateKey, '2026-12-26');
  assert.deepEqual(P('uyku 7 saat').log, { sleepHours: 7 });
  assert.deepEqual(P('2 bardak su').log, { waterMl: 500 });
  assert.deepEqual(P('500 ml su').log, { waterMl: 500 });
  assert.deepEqual(P('1,5 lt su').log, { waterMl: 1500 });
  assert.deepEqual(P('8000 adım').log, { steps: 8000 });
  assert.deepEqual(P('8.000 adım').log, { steps: 8000 });
  assert.equal(P('40 saat uyudum').kind, 'agenda', 'mantıksız uyku kaydı yapılmaz');
});

test('boş, çok uzun ya da anlamsız girdi', () => {
  assert.equal(P(''), null); assert.equal(P('   '), null); assert.equal(P(null), null); assert.equal(P(undefined), null);
  assert.equal(P('bugün'), null); assert.equal(P('yarın 18:00'), null, 'sadece zaman: eklenecek bir şey yok');
  assert.equal(P('x'.repeat(400)), null);
  assert.equal(P('<script>alert(1)</script>').text, '<script>alert(1)</script>', 'metin olduğu gibi kalır, çizen taraf kaçışlar');
  assert.equal(P('market', new Date('geçersiz')).kind, 'agenda');
});

test('virgülle birden çok madde ve Kafamı boşalt', () => {
  assert.deepEqual(E.splitSmart('süt, yumurta, ekmek'), ['süt, yumurta, ekmek']);
  assert.equal(E.splitSmart('ders 10da, cuma ödev teslimi, bu akşam 1 saat çalış', NOW).length, 3);
  const m = E.parseMany('- yarın 7de koşu\n2) her gün 22:30 vitamin\n\nfatura öde; 2 bardak su', NOW);
  assert.deepEqual(m.map((x) => x.p && x.p.kind), ['agenda', 'routine', 'agenda', 'log']);
  assert.equal(m[2].p.hasDate, false);
  assert.equal(E.parseMany('', NOW).length, 0);
  assert.equal(E.parseMany(Array(100).fill('a').join('\n'), NOW).length, 40);
});

test('gün eki', () => {
  assert.equal(E.fromDayLabel('Pazartesi', 1), 'Pazartesi’den');
  assert.equal(E.fromDayLabel('Salı', 2), 'Salı’dan');
  assert.equal(E.fromDayLabel('Çarşamba', 3), 'Çarşamba’dan');
  assert.equal(E.fromDayLabel('Perşembe', 4), 'Perşembe’den');
  assert.equal(E.fromDayLabel('Cuma', 5), 'Cuma’dan');
  assert.equal(E.fromDayLabel('Pazar', 0), 'Pazar’dan');
});
