// Kalori motoru birim testleri — çalıştır: node --test tools/kalori/*.test.mjs
// Beklenen değerler elle hesaplandı; ara adımlar yorumlarda.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const K = require('../../kalori.js');

const near = (a, b, tol, msg) => assert.ok(Math.abs(a - b) <= tol, `${msg}: ${a} ≠ ${b} (±${tol})`);

test('koşu 10 km/sa, 30 dk, 70 kg, profil yok (düzeltme yok)', () => {
  // RUN: 6 mph = 9,656 km/sa → 9,8 MET; 6,7 mph = 10,783 → 10,5 MET
  // t = (10 − 9,656) / 1,127 = 0,305 → MET = 9,8 + 0,7 × 0,305 = 10,014
  // brüt = 10,014 × 70 × 0,5 = 350,5 ; net = 9,014 × 35 = 315,5
  const r = K.cardio({ type: 'kosu', durationMin: 30, distanceKm: 5 }, { weightKg: 70 });
  near(r.met, 10.014, 0.01, 'MET');
  assert.equal(r.factor, 1);
  assert.equal(r.gross, 350);
  assert.equal(r.net, 315);
  // en yakın Kompendiyum bandı (9,8 MET → 343 kcal) ile fark %3'ten az
  assert.ok(Math.abs(r.gross - 343) / 343 < 0.03);
});

test('Harris-Benedict ve düzeltilmiş MET (erkek 70 kg, 175 cm, 30 yaş)', () => {
  // HB = 66,473 + 13,7516×70 + 5,0033×175 − 6,755×30 = 1702,01 kcal/gün
  // DMR = 1702,01 / 1440 / 5 × 1000 / 70 = 3,377 ml/kg/dk → faktör = 3,5 / 3,377 = 1,0364
  const p = { weightKg: 70, heightCm: 175, age: 30, sex: 'm' };
  near(K.harrisBenedict(p), 1702.01, 0.05, 'HB');
  near(K.rmrMlKgMin(p), 3.377, 0.001, 'DMR');
  near(K.correctionFactor(p), 1.0364, 0.0005, 'faktör');
  // orta tempo koşu 9,8 MET, 30 dk: METdüz = 10,157 → brüt 355,5 ; net 9,157 × 35 = 320,5
  const r = K.cardio({ type: 'kosu', durationMin: 30, level: 'o' }, p);
  assert.equal(r.gross, 355);
  assert.equal(r.net, 320);
});

test('kadın 60 kg, 165 cm, 40 yaş, 60 dk orta yürüyüş', () => {
  // HB = 655,0955 + 9,5634×60 + 1,8496×165 − 4,6756×40 = 1347,06 → DMR 3,118 → faktör 1,1224
  // METdüz = 3,5 × 1,1224 = 3,929 → brüt 235,7 ; net 2,929 × 60 = 175,7
  const r = K.cardio({ type: 'yurus', durationMin: 60, level: 'o' }, { weightKg: 60, heightCm: 165, age: 40, sex: 'f' });
  near(r.factor, 1.1224, 0.0005, 'faktör');
  assert.equal(r.gross, 236);
  assert.equal(r.net, 176);
});

test('yürüyüş hızı mesafe + süreden: 5 km / 60 dk, 80 kg', () => {
  // 3,0 mph = 4,828 → 3,5 MET ; 3,5 mph = 5,633 → 4,3 MET ; t = 0,2137 → MET 3,671
  // brüt = 3,671 × 80 = 293,7 ; net = 2,671 × 80 = 213,7
  const r = K.cardio({ type: 'yurus', durationMin: 60, distanceKm: 5 }, { weightKg: 80 });
  assert.equal(r.pick.source, 'pace');
  assert.equal(r.gross, 294);
  assert.equal(r.net, 214);
});

test('bisiklet 20 km/sa, 60 dk, 70 kg', () => {
  // 11 mph = 17,70 → 6,8 ; 13 mph = 20,92 → 8,0 ; t = 0,7136 → 7,656 MET → brüt 535,9
  const r = K.cardio({ type: 'bisiklet', durationMin: 60, distanceKm: 20 }, { weightKg: 70 });
  assert.equal(r.gross, 536);
});

test('efor seviyesi mesafeden bağımsız türlerde kullanılır', () => {
  const p = { weightKg: 70 };
  assert.equal(K.cardio({ type: 'ip', durationMin: 10, level: 'h' }, p).gross, Math.round(8.8 * 70 / 6));
  assert.equal(K.cardio({ type: 'ip', durationMin: 10, level: 'z' }, p).gross, Math.round(12.3 * 70 / 6));
  assert.equal(K.cardio({ type: 'kurek', durationMin: 20, distanceKm: 4 }, p).met, 7.0); // mesafe kürekte MET seçmez
});

test('Keytel nabız formülü (erkek 30 yaş, 70 kg, ort. nabız 150, 30 dk)', () => {
  // kJ/dk = −55,0969 + 0,6309×150 + 0,1988×70 + 0,2017×30 = 59,505 → 14,222 kcal/dk → brüt 426,7
  // dinlenme = 1 METdüz × 70 × 0,5 = 35 kcal (düzeltilmiş çerçevede 1 MET = 1 kcal/kg/sa) → net 391,7
  const p = { weightKg: 70, heightCm: 175, age: 30, sex: 'm' };
  near(K.keytelKcalPerMin(150, K.normProfile(p)), 14.222, 0.001, 'kcal/dk');
  const r = K.cardio({ type: 'kosu', durationMin: 30, avgHr: 150 }, p);
  assert.equal(r.method, 'hr');
  assert.equal(r.gross, 427);
  assert.equal(r.net, 392);
  // nabız aralık dışıysa MET yöntemine döner
  assert.equal(K.cardio({ type: 'kosu', durationMin: 30, avgHr: 60 }, p).method, 'met');
});

test('adımdan mesafe ve net kalori (175 cm erkek, 70 kg)', () => {
  // adım uzunluğu 175 × 0,415 = 72,6 cm → 10.000 adım = 7,2625 km → 0,5 × 70 × 7,2625 = 254,2
  const p = { weightKg: 70, heightCm: 175, sex: 'm' };
  near(K.strideM(p), 0.72625, 1e-6, 'adım');
  const r = K.stepsDay(10000, [], p);
  near(r.km, 7.2625, 1e-4, 'km');
  assert.equal(r.net, 254);
});

test('çift sayım: kayıtlı yürüyüşün adımları günlük adımdan düşülür', () => {
  const p = { weightKg: 70, heightCm: 175, sex: 'm' };
  // 30 dk orta yürüyüş = 112 × 30 = 3360 adım → kalan 6640 → 4,822 km → 168,8
  const a = K.stepsDay(10000, [{ type: 'yurus', durationMin: 30 }], p);
  assert.equal(a.overlapSteps, 3360);
  assert.equal(a.net, 169);
  // mesafeli yürüyüş 3 km → 3000 / 0,72625 = 4131 adım → kalan 5869 → 4,262 km → 149,2
  const b = K.stepsDay(10000, [{ type: 'yurus', durationMin: 40, distanceKm: 3 }], p);
  assert.equal(b.overlapSteps, 4131);
  assert.equal(b.net, 149);
  // bisiklet adım üretmez; düşülmez
  assert.equal(K.stepsDay(10000, [{ type: 'bisiklet', durationMin: 60 }], p).overlapSteps, 0);
  // oturum adımları günlük adımı aşarsa sıfırın altına inmez
  assert.equal(K.stepsDay(2000, [{ type: 'kosu', durationMin: 60 }], p).net, 0);
});

test('kenar durumlar', () => {
  assert.equal(K.cardio({ type: 'kosu', durationMin: 0 }, { weightKg: 70 }).net, 0);
  const r = K.cardio({ type: 'bilinmeyen', durationMin: 60 }, {});
  assert.equal(r.weightAssumed, true);
  assert.equal(r.gross, 375); // diğer/orta 5,0 MET × varsayılan 75 kg
  assert.equal(K.stepsDay(5000, [], {}).heightAssumed, true);
  // virgüllü sayı girişleri
  assert.equal(K.cardio({ type: 'kosu', durationMin: '30', distanceKm: '5,0' }, { weightKg: '70' }).gross, 350);
  // bozuk girdiler hata fırlatmaz
  assert.equal(K.cardio(null, null).net, 0);
  assert.equal(K.stepsDay(null, null, null).net, 0);
  assert.equal(K.stepsDay(-50, [{}], {}).net, 0);
});
