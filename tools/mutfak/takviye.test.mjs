// Takviyeler: program, kalori/makro entegrasyonu (işaretle / kaldır / gün toplamı, çift sayım yok),
// seri, uyum, kutuda kalan gün, vitamin-mineral toplamı ve üst sınır uyarıları.
import test from 'node:test';
import assert from 'node:assert/strict';
import { load, plain } from './load.mjs';

const { T } = load();
const D0 = '2026-12-28'; /* Pazartesi */
const day = (k, n) => T.addDays(k, n);
function fresh() { return { days: {}, supps: { items: [] }, settings: {} }; }
function add(s, lib, patch) { const it = Object.assign(T.fromLib(lib, day(D0, -60)), patch || {}); s.supps.items.push(it); return it; }
/* index.html'deki gün toplamıyla aynı hesap (dayNutritionTotals) */
function totals(s, k) {
  const t = { cal: 0, p: 0, f: 0, k: 0 };
  ((s.days[k] || {}).nutrition || []).forEach((n) => { t.cal += +n.calories || 0; t.p += +n.protein || 0; t.f += +n.fat || 0; t.k += +n.carb || 0; });
  return { cal: Math.round(t.cal), p: Math.round(t.p * 10) / 10, f: Math.round(t.f * 10) / 10, k: Math.round(t.k * 10) / 10 };
}

test('kitaplık: 20+ kayıt, her birinde zorunlu bilgiler, marka/bağlantı yok', () => {
  assert.ok(T.LIB.length >= 20);
  const need = ['kreatin', 'whey', 'kafein', 'd3', 'k2', 'omega3', 'magnezyum', 'cinko', 'b12', 'demir', 'cvit', 'multivitamin', 'betaalanin', 'sitrulin', 'kolajen', 'ashwagandha', 'melatonin', 'elektrolit', 'folik', 'kalsiyum'];
  need.forEach((id) => assert.ok(T.libInfo(id), id));
  T.LIB.forEach((L) => {
    ['what', 'dosage', 'caution', 'interact', 'doctor'].forEach((f) => assert.ok(L[f] && L[f].length > 20, L.id + '.' + f));
    assert.ok(['guclu', 'orta', 'zayif', 'gida'].includes(L.ev), L.id);
    assert.ok(!/https?:|www\.|₺|fiyat|satın al/i.test(JSON.stringify(L)), L.id + ': bağlantı ya da fiyat olmamalı');
  });
  assert.match(T.DISCLAIMER, /tavsiye değildir/);
  assert.match(T.libInfo('demir').interact, /[Kk]alsiyum/);
  assert.match(T.libInfo('k2').interact, /[Vv]arfarin/);
});

test('program: günler, saatler, başlangıç, duraklatma', () => {
  const s = fresh();
  const k = add(s, 'kreatin');
  const b = add(s, 'betaalanin', { slots: ['sabah', 'aksam'], days: [1, 3, 5] });
  assert.deepEqual(plain(T.scheduledOn(k, D0)), ['sabah']);
  assert.deepEqual(plain(T.scheduledOn(b, D0)), ['sabah', 'aksam'], 'Pazartesi');
  assert.deepEqual(plain(T.scheduledOn(b, day(D0, 1))), [], 'Salı yok');
  assert.equal(T.perDay(b), 6 / 7);
  assert.deepEqual(plain(T.scheduledOn(Object.assign({}, k, { start: day(D0, 1) }), D0)), [], 'başlamadan önce yok');
  assert.deepEqual(plain(T.scheduledOn(Object.assign({}, k, { paused: true }), D0)), []);
  assert.equal(T.dayList(s, D0).length, 3);
  assert.equal(T.dayList(s, D0)[2].slot, 'aksam', 'saat sırasına göre');
});

test('kalori: işaretlenince günün toplamına eklenir, kaldırınca çıkar', () => {
  const s = fresh();
  s.days[D0] = { nutrition: [{ id: 'y', name: 'Yulaf, 80 g', calories: 300, protein: 10, fat: 6, carb: 50 }] };
  const w = add(s, 'whey', { slots: ['sabah', 'sonra'] });
  const before = totals(s, D0);
  const r = T.take(s, D0, w, 'sonra');
  assert.ok(r.entry && !r.dup);
  assert.equal(r.entry.meal, 'ara');
  assert.deepEqual(totals(s, D0), { cal: before.cal + 118, p: before.p + 22.5, f: before.f + 2, k: before.k + 2.7 });
  assert.equal(T.isTaken(s, D0, w, 'sonra'), true);
  assert.equal(T.isTaken(s, D0, w, 'sabah'), false);
  assert.ok(T.take(s, D0, w, 'sonra').already, 'iki kez işaretlemek iki kez eklemez');
  assert.equal(totals(s, D0).cal, before.cal + 118);
  T.take(s, D0, w, 'sabah');
  assert.equal(totals(s, D0).cal, before.cal + 236, 'iki ayrı saat iki ölçek');
  T.untake(s, D0, w, 'sonra');
  T.untake(s, D0, w, 'sabah');
  assert.deepEqual(totals(s, D0), before);
  assert.equal(s.days[D0].nutrition.length, 1, 'yulaf duruyor');
  assert.equal(T.isTaken(s, D0, w, 'sonra'), false);
});

test('kalori: gün kaydı yoksa oluşturulur; kalorisiz takviye beslenmeye girmez', () => {
  const s = fresh();
  const k = add(s, 'kreatin');
  const o = add(s, 'omega3');
  T.take(s, D0, k, 'sabah');
  assert.equal(totals(s, D0).cal, 0);
  assert.equal(T.isTaken(s, D0, k, 'sabah'), true);
  T.take(s, D0, o, 'aksam');
  assert.deepEqual(totals(s, D0), { cal: 9, p: 0, f: 1, k: 0 }, 'balık yağı kapsülü 9 kcal');
});

test('çift sayım yok: aynı ürün öğünlerde zaten varsa kalori eklenmez', () => {
  const s = fresh();
  s.days[D0] = { nutrition: [{ id: 'f1', name: 'Protein tozu (whey konsantre), 30 g', foodId: 'a-protein-tozu-whey-konsantre', calories: 118, protein: 22.5, fat: 2, carb: 2.7 }] };
  const w = add(s, 'whey');
  const r = T.take(s, D0, w, 'sonra');
  assert.ok(r.dup && !r.entry);
  assert.equal(totals(s, D0).cal, 118);
  assert.equal(T.isTaken(s, D0, w, 'sonra'), true, 'yine de alındı sayılır (seri bozulmaz)');
  T.untake(s, D0, w, 'sonra');
  assert.equal(totals(s, D0).cal, 118, 'işaret kalkınca elle girilen öğün silinmez');
  /* adla eşleşme: elle yazılmış "whey" */
  const s2 = fresh(); s2.days[D0] = { nutrition: [{ id: 'q', name: 'Whey shake', calories: 120, protein: 24, fat: 1, carb: 3 }] };
  const w2 = add(s2, 'whey');
  assert.ok(T.take(s2, D0, w2, 'sonra').dup);
});

test('öğünlerden takviye kaydı silinirse işaret de kalkmış sayılır', () => {
  const s = fresh();
  const w = add(s, 'whey');
  T.take(s, D0, w, 'sonra');
  s.days[D0].nutrition = [];
  assert.equal(T.isTaken(s, D0, w, 'sonra'), false);
  const r = T.take(s, D0, w, 'sonra');
  assert.ok(r.entry, 'yeniden işaretlenebilir');
  assert.equal(totals(s, D0).cal, 118);
});

test('seri ve uyum', () => {
  const s = fresh();
  const k = add(s, 'kreatin');
  for (let i = 1; i <= 5; i++) T.take(s, day(D0, -i), k, 'sabah');
  assert.equal(T.streak(s, k, D0), 5, 'bugün henüz alınmadı: seri bozulmaz');
  T.take(s, D0, k, 'sabah');
  assert.equal(T.streak(s, k, D0), 6);
  /* haftada 3 gün: program dışı günler seriyi bozmaz */
  const b = add(s, 'betaalanin', { days: [1, 3, 5] });
  [-3, -5, -7].forEach((n) => T.take(s, day(D0, n), b, "sabah")); /* Cum, Çar, önceki Pzt */
  assert.equal(T.streak(s, b, D0), 3);
  const ad = T.adherence(s, k, D0, 10);
  assert.equal(ad.planned, 10); assert.equal(ad.taken, 6); assert.equal(ad.pct, 60);
  const ad2 = T.adherence(s, k, day(D0, 1), 2);
  assert.deepEqual([ad2.planned, ad2.taken], [1, 1], 'bugün alınmadıysa paydaya girmez');
  const h = T.history(s, k, D0, 7);
  assert.equal(h.length, 7);
  assert.deepEqual(plain(h.map((x) => x.status)), ['missed', 'taken', 'taken', 'taken', 'taken', 'taken', 'taken']);
});

test('kutu: kalan ve gün', () => {
  const s = fresh();
  const k = add(s, 'kreatin', { box: { size: 30, since: day(D0, -9) } });
  for (let i = 0; i < 10; i++) T.take(s, day(D0, -i), k, 'sabah');
  T.take(s, day(D0, -20), k, 'sabah'); /* kutudan önce: sayılmaz */
  let b = T.boxStatus(s, k, D0);
  assert.deepEqual([b.used, b.left, b.daysLeft, b.low], [10, 20, 20, false]);
  k.slots = ['sabah', 'aksam'];
  b = T.boxStatus(s, k, D0);
  assert.equal(b.daysLeft, 10, 'günde iki alım');
  k.box.size = 16;
  assert.equal(T.boxStatus(s, k, D0).low, true, '7 gün ya da daha az');
  assert.equal(T.boxStatus(s, add(s, 'cvit', { box: null }), D0), null);
});

test('vitamin/mineral toplamı ve üst sınır uyarısı', () => {
  const s = fresh();
  const d = add(s, 'd3', { dose: 4000, micros: { d: 4000 } });
  const m = add(s, 'multivitamin');
  const z = add(s, 'cinko', { micros: { zn: 25 } });
  const plan = T.microTotals(s, D0, 'plan');
  assert.equal(plan.d, 4800); assert.equal(plan.zn, 35);
  assert.deepEqual(plain(T.microTotals(s, D0, 'taken')), {});
  T.take(s, D0, d, 'sabah');
  assert.deepEqual(plain(T.microTotals(s, D0, 'taken')), { d: 4000 });
  const w = T.warnings(s, D0);
  assert.equal(w.length, 1);
  assert.equal(w[0].key, 'd'); assert.equal(w[0].ul, 4000);
  assert.deepEqual(plain(w[0].from), ['D3', 'Multivitamin']);
  z.micros.zn = 35;
  assert.deepEqual(plain(T.warnings(s, D0).map((x) => x.key)), ['d', 'zn']);
  /* demir: 45 mg üst sınır */
  add(s, 'demir', { micros: { fe: 65 } });
  assert.ok(T.warnings(s, D0).some((x) => x.key === 'fe'));
  /* magnezyum: takviye üst sınırı 350 */
  add(s, 'magnezyum', { micros: { mg: 400 } });
  assert.ok(T.warnings(s, D0).some((x) => x.key === 'mg'));
  assert.equal(T.rdaFor(T.microInfo('fe'), 'f'), 18);
  assert.equal(T.rdaFor(T.microInfo('fe'), 'm'), 8);
  m.days = [2]; /* Salı */
  assert.equal(T.microTotals(s, D0, 'plan').d, 4000, 'programda olmayan gün sayılmaz');
});

test('eski / bozuk veri temizlenir', () => {
  const out = {};
  T.normalize({}, out);
  assert.deepEqual(plain(out.supps), { items: [] });
  T.normalize({ supps: { items: [{ name: 'Kreatin', dose: '5', slots: ['sabah', 'gece'], days: [1, 9], micros: { d: 'x', fe: 10, foo: 3 }, kcal: -4 }, { dose: 1 }] } }, out);
  assert.equal(out.supps.items.length, 1);
  const it = out.supps.items[0];
  assert.deepEqual(plain([it.dose, it.slots, it.days, it.micros, it.kcal]), [5, ['sabah'], [1], { fe: 10 }, 0]);
  const od = {};
  T.normalizeDay({ supps: { a_sabah: 1, b_aksam: 2, c: 'x' } }, od);
  assert.deepEqual(plain(od.supps), { a_sabah: 1, b_aksam: 2 });
  const od2 = {};
  T.normalizeDay({}, od2);
  assert.equal(od2.supps, undefined);
});
