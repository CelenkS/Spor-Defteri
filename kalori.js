/* Spor Defteri — kalori motoru (kardiyo + adım)
 *
 * Kaynaklar
 *  - MET değerleri: 2024 Adult Compendium of Physical Activities (Herrmann ve ark., J Sport Health Sci 2024)
 *    ile aynı kodları taşıyan 2011 güncellemesi (Ainsworth ve ark.). Hız bantları arasında doğrusal
 *    ara değer alınır (bant sınırlarındaki %5–10'luk sıçramaları önlemek için).
 *  - Düzeltilmiş MET: METdüz = MET × 3,5 / DMR(ml·kg⁻¹·dk⁻¹); DMR orijinal Harris-Benedict denklemiyle,
 *    1 L O2 = 5 kcal. Kompendiyumun önerdiği gibi kcal = METdüz × kg × saat.
 *  - Net (aktif) kcal = (METdüz − 1) × kg × saat: dinlenirken zaten harcayacağın enerji çıkarılır.
 *    Uygulama yakılanı yediğinden düşer ve günlük hedefler BMR'yi zaten içerir; bu yüzden uygulamada
 *    kullanılan değer NET'tir (Apple Sağlık'ın "aktif enerji"si de nettir). Brüt değer açıklamada gösterilir.
 *  - Nabız: Keytel ve ark. 2005 (J Sports Sci 23:289) — ortalama nabız, kilo, yaş, cinsiyetten brüt kcal/dk.
 *  - Adım: adım uzunluğu = boy × 0,415 (erkek) / 0,413 (kadın); net yürüme maliyeti ACSM yatay bileşeni
 *    0,1 ml O2·kg⁻¹·m⁻¹ → 0,5 kcal·kg⁻¹·km⁻¹ (normal yürüme hızlarında hızdan bağımsız).
 *
 * Tarayıcıda window.Kalori, Node'da module.exports olarak yüklenir (tools/kalori testleri için).
 */
(function (root) {
  'use strict';

  var KMH_PER_MPH = 1.609344;
  function mph(v) { return v * KMH_PER_MPH; }

  /* Hız (km/sa) → MET tabloları; [hız, MET, Kompendiyum kodu] */
  var WALK = [ // 17xxx Walking, düz zemin
    [mph(1.5), 2.0, '17151'], [mph(2.0), 2.8, '17152'], [mph(2.5), 3.0, '17170'], [mph(3.0), 3.5, '17190'],
    [mph(3.5), 4.3, '17200'], [mph(4.0), 5.0, '17220'], [mph(4.5), 7.0, '17230'], [mph(5.0), 8.3, '17231']
  ];
  var RUN = [ // 12xxx Running
    [mph(4.0), 6.0, '12020'], [mph(5.0), 8.3, '12030'], [mph(5.2), 9.0, '12040'], [mph(6.0), 9.8, '12050'],
    [mph(6.7), 10.5, '12060'], [mph(7.0), 11.0, '12070'], [mph(7.5), 11.5, '12080'], [mph(8.0), 11.8, '12090'],
    [mph(8.6), 12.3, '12100'], [mph(9.0), 12.8, '12110'], [mph(10.0), 14.5, '12120'], [mph(11.0), 16.0, '12130'],
    [mph(12.0), 19.0, '12132'], [mph(13.0), 19.8, '12134'], [mph(14.0), 23.0, '12135']
  ];
  var BIKE = [ // 01xxx Bicycling, bant orta noktaları
    [12.0, 4.0, '01010'], [mph(11.0), 6.8, '01020'], [mph(13.0), 8.0, '01030'], [mph(15.0), 10.0, '01040'],
    [mph(17.5), 12.0, '01050'], [mph(21.0), 15.8, '01060']
  ];
  var SWIM = [ // 18xxx Swimming, serbest stil; m/dk değil km/sa
    [1.8, 5.8, '18310'], [2.74, 8.3, '18240'], [4.11, 10.0, '18230']
  ];

  /* Tür başına efor seviyeleri (mesafe yoksa ya da tür hıza bağlı değilse kullanılır).
     h = hafif, o = orta, z = zorlu. scaled:true → Kompendiyumda o seviye yok, komşu değerlerden türetildi. */
  var TYPES = {
    yurus:    { label: 'Yürüyüş',   table: WALK, h: [3.0, '17170', '4 km/sa civarı'], o: [3.5, '17190', '5 km/sa civarı'], z: [5.0, '17220', '6,4 km/sa civarı'], cadence: [100, 112, 125] },
    kosu:     { label: 'Koşu',      table: RUN,  h: [7.0, '12020', 'hafif tempo jogging'], o: [9.8, '12050', '9,7 km/sa civarı'], z: [11.5, '12080', '12 km/sa civarı'], cadence: [155, 165, 175] },
    bisiklet: { label: 'Bisiklet',  table: BIKE, h: [4.0, '01010', '16 km/sa altı, keyif'], o: [6.8, '01020', '16–19 km/sa'], z: [10.0, '01040', '22–26 km/sa'] },
    yuzme:    { label: 'Yüzme',     table: SWIM, h: [5.8, '18310', 'serbest stil, yavaş'], o: [8.3, '18240', 'serbest stil, orta hız'], z: [9.8, '18300', 'serbest stil, hızlı'] },
    ip:       { label: 'İp atlama', h: [8.8, '15552', 'dakikada 100 atlayıştan az'], o: [11.8, '15551', 'dakikada 100–120 atlayış'], z: [12.3, '15550', 'dakikada 120–160 atlayış'] },
    eliptik:  { label: 'Eliptik',   h: [4.0, null, 'hafif direnç', true], o: [5.0, '02048', 'orta efor'], z: [7.0, null, 'yüksek direnç', true] },
    kurek:    { label: 'Kürek',     h: [4.8, '02070', 'genel, hafif'], o: [7.0, '02071', '100 W civarı'], z: [8.5, '02072', '150 W civarı'] },
    merdiven: { label: 'Merdiven',  h: [4.0, '17133', 'yavaş tırmanma'], o: [8.8, '17134', 'hızlı tırmanma'], z: [9.0, '02065', 'step makinesi, genel'], cadence: [70, 90, 100] },
    hiit:     { label: 'HIIT',      h: [4.3, '02035', 'orta tempolu devre'], o: [6.0, null, 'karma tempo', true], z: [8.0, '02040', 'yüksek tempolu devre'] },
    futbol:   { label: 'Futbol',    h: [4.0, '15620', 'top sürme, drill'], o: [7.0, '15605', 'keyfi maç'], z: [10.0, '15610', 'rekabetçi maç'], cadence: [60, 80, 95] },
    basket:   { label: 'Basketbol', h: [4.5, '15075', 'şut çalışması'], o: [6.5, '15055', 'genel'], z: [8.0, '15050', 'maç'], cadence: [60, 80, 95] },
    diger:    { label: 'Diğer',     h: [3.5, null, 'hafif (3–6 MET aralığı)', true], o: [5.0, null, 'orta (3–6 MET aralığı)', true], z: [7.0, null, 'zorlu (6+ MET)', true] }
  };
  var LEVEL_KEYS = { h: 'h', o: 'o', z: 'z', light: 'h', moderate: 'o', vigorous: 'z' };
  var LEVEL_LABEL = { h: 'Hafif', o: 'Orta', z: 'Zorlu' };

  function n(v) { var x = typeof v === 'string' ? parseFloat(v.replace(',', '.')) : Number(v); return isFinite(x) ? x : NaN; }

  function interp(table, speed) {
    if (speed <= table[0][0]) return { met: table[0][1], code: table[0][2], clamped: speed < table[0][0] * 0.85 };
    var last = table[table.length - 1];
    if (speed >= last[0]) return { met: last[1], code: last[2], clamped: speed > last[0] * 1.1 };
    for (var i = 1; i < table.length; i++) {
      var a = table[i - 1], b = table[i];
      if (speed <= b[0]) {
        var t = (speed - a[0]) / (b[0] - a[0]);
        return { met: a[1] + (b[1] - a[1]) * t, code: (t < 0.5 ? a : b)[2], clamped: false };
      }
    }
    return { met: last[1], code: last[2], clamped: false };
  }

  /* Profil: { weightKg, heightCm, age, sex:'m'|'f' } — eksik alanlar null. */
  function normProfile(p) {
    p = p || {};
    var w = n(p.weightKg), h = n(p.heightCm), a = n(p.age);
    return {
      weightKg: w > 25 && w < 350 ? w : null,
      heightCm: h > 100 && h < 250 ? h : null,
      age: a >= 12 && a < 110 ? a : null,
      sex: p.sex === 'f' ? 'f' : p.sex === 'm' ? 'm' : null
    };
  }

  /* Orijinal Harris-Benedict (1919), kcal/gün — Kompendiyumun düzeltilmiş MET için kullandığı denklem. */
  function harrisBenedict(p) {
    if (!p.weightKg || !p.heightCm || !p.age || !p.sex) return null;
    return p.sex === 'f'
      ? 655.0955 + 9.5634 * p.weightKg + 1.8496 * p.heightCm - 4.6756 * p.age
      : 66.4730 + 13.7516 * p.weightKg + 5.0033 * p.heightCm - 6.7550 * p.age;
  }
  /* DMR, ml O2·kg⁻¹·dk⁻¹ (1 L O2 = 5 kcal) */
  function rmrMlKgMin(p) {
    var kcal = harrisBenedict(p);
    return kcal ? (kcal / 1440 / 5 * 1000) / p.weightKg : null;
  }
  function correctionFactor(p) {
    var r = rmrMlKgMin(p);
    return r ? 3.5 / r : 1;
  }

  /* Bir kardiyo oturumu için MET seçimi. */
  function pickMet(type, durationMin, distanceKm, level) {
    var t = TYPES[type] || TYPES.diger, lv = LEVEL_KEYS[level] || 'o';
    var dur = n(durationMin), km = n(distanceKm);
    if (t.table && dur > 0 && km > 0) {
      var speed = km / (dur / 60);
      var r = interp(t.table, speed);
      return { met: r.met, code: r.code, source: 'pace', speedKmh: speed, clamped: r.clamped, level: null,
        desc: (Math.round(speed * 10) / 10).toString().replace('.', ',') + ' km/sa hızdan' };
    }
    var e = t[lv];
    return { met: e[0], code: e[1], source: 'level', level: lv, scaled: !!e[3], desc: LEVEL_LABEL[lv].toLowerCase() + ' efor (' + e[2] + ')' };
  }

  /* Keytel 2005: brüt kcal/dk. Geçerli aralık egzersiz nabzı (~90–200). */
  function keytelKcalPerMin(hr, p) {
    if (!(hr >= 90 && hr <= 210) || !p.weightKg || !p.age || !p.sex) return null;
    var kj = p.sex === 'f'
      ? -20.4022 + 0.4472 * hr - 0.1263 * p.weightKg + 0.0740 * p.age
      : -55.0969 + 0.6309 * hr + 0.1988 * p.weightKg + 0.2017 * p.age;
    var v = kj / 4.184;
    return v > 0 ? v : null;
  }

  /* Ana hesap.
     act: { type, durationMin, distanceKm, level ('h'|'o'|'z'), avgHr }
     Dönüş: { net, gross, met, metCorrected, factor, method, ... } — net uygulamada kullanılan değerdir. */
  function cardio(act, profile) {
    var p = normProfile(profile);
    var dur = n(act && act.durationMin);
    var out = { net: 0, gross: 0, met: 0, metCorrected: 0, factor: 1, method: 'met', weightKg: p.weightKg || 75, weightAssumed: !p.weightKg };
    if (!(dur > 0)) return out;
    var w = out.weightKg, h = dur / 60;
    var pk = pickMet(act.type, dur, act.distanceKm, act.level);
    var corrP = p.weightKg ? p : null;
    var f = corrP ? correctionFactor(corrP) : 1;
    out.met = pk.met; out.code = pk.code || null; out.pick = pk; out.factor = f;
    out.metCorrected = pk.met * f;
    out.corrected = f !== 1;
    out.gross = out.metCorrected * w * h;
    out.net = Math.max(0, (out.metCorrected - 1) * w * h);
    out.restKcal = out.gross - out.net;
    var kc = keytelKcalPerMin(n(act.avgHr), p);
    if (kc) {
      var rest = out.gross - out.net; // aynı süredeki dinlenme enerjisi
      var grossHr = kc * dur;
      out.method = 'hr'; out.metGross = out.gross;
      out.gross = grossHr; out.net = Math.max(0, grossHr - rest); out.avgHr = n(act.avgHr);
    }
    out.net = Math.round(out.net); out.gross = Math.round(out.gross); out.restKcal = Math.round(out.restKcal);
    return out;
  }

  /* Adım uzunluğu (m) */
  function strideM(p) {
    p = normProfile(p);
    if (!p.heightCm) return 0.75;
    return p.heightCm * (p.sex === 'f' ? 0.413 : 0.415) / 100;
  }
  function stepsKm(steps, p) { return Math.max(0, n(steps) || 0) * strideM(p) / 1000; }

  /* Bir kardiyo kaydının adım sayacına yansıyan tahmini adımı. */
  function sessionSteps(entry, p) {
    var t = TYPES[entry && entry.type];
    if (!t || !t.cadence) return 0;
    var dur = n(entry.durationMin), km = n(entry.distanceKm);
    if (!(dur > 0)) return 0;
    if (entry.type === 'yurus' && km > 0) return Math.round(km * 1000 / strideM(p));
    var lv = LEVEL_KEYS[entry.level] || 'o', idx = lv === 'h' ? 0 : lv === 'z' ? 2 : 1;
    return Math.round(t.cadence[idx] * dur);
  }

  /* Günlük adım kalorisi (net). Çift sayım kuralı: adım üreten kayıtlı oturumların (yürüyüş, koşu, merdiven,
     futbol, basketbol) tahmini adımları günlük adımdan düşülür; o adımların enerjisi zaten oturumda sayıldı. */
  function stepsDay(steps, cardioEntries, profile) {
    var p = normProfile(profile);
    var total = Math.max(0, Math.round(n(steps) || 0));
    var overlap = 0;
    (cardioEntries || []).forEach(function (c) { overlap += sessionSteps(c, p); });
    overlap = Math.min(total, overlap);
    var counted = total - overlap;
    var w = p.weightKg || 75;
    var km = stepsKm(counted, p);
    return {
      steps: total, overlapSteps: overlap, countedSteps: counted,
      km: stepsKm(total, p), countedKm: km,
      net: Math.round(0.5 * w * km),
      weightAssumed: !p.weightKg, heightAssumed: !p.heightCm
    };
  }

  var api = {
    TYPES: TYPES, LEVEL_LABEL: LEVEL_LABEL, WALK: WALK, RUN: RUN, BIKE: BIKE, SWIM: SWIM,
    interp: interp, normProfile: normProfile, harrisBenedict: harrisBenedict, rmrMlKgMin: rmrMlKgMin,
    correctionFactor: correctionFactor, pickMet: pickMet, keytelKcalPerMin: keytelKcalPerMin,
    cardio: cardio, strideM: strideM, stepsKm: stepsKm, sessionSteps: sessionSteps, stepsDay: stepsDay
  };
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.Kalori = api;
})(typeof window !== 'undefined' ? window : this);
