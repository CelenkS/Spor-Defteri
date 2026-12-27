/* Spor Defteri — Apple Sağlık antrenmanlarını içe aktarma (iOS Kısayollar adres parametreleri).
   Huawei / Garmin / Samsung gibi saatler antrenmanı Apple Sağlık'a yazar; Kısayol bugünün antrenmanlarını
   okuyup uygulamanın adresine parametre olarak koyar. Bu dosya o parametreleri okur, doğrular ve
   günün kaydına işler. Saftır (DOM/Firebase yok): index.html ve Node testleri (tools/saglik) kullanır.

   İki biçim:
   1) Eski tekli parametreler: kardiyoTip, kardiyoDk, kardiyoKm, kardiyoKcal, kardiyoId, kardiyoNabiz
   2) Çoklu: antrenmanlar = satır satır (ya da "~" ile ayrılmış) antrenmanlar, her biri
      tür;süre;mesafe;enerji;başlangıç;nabız   (tür ve süre zorunlu, gerisi boş bırakılabilir)
      ör. "Geleneksel Kuvvet Antrenmanı;52;;310 kcal;2026-12-27T18:05:00+03:00\nKoşu;32 dk;5,1 km;298;2026-12-27T07:15"

   Kuvvet antrenmanı (Traditional / Functional Strength Training, Core) kardiyo sayılmaz: süresi günün
   antrenman süresine (day.durationMin), saatin kalorisi day.workoutKcal'e (workoutKcalBasis:'watch')
   yazılır ve gün "antrenman yapıldı" sayılır. Diğer türler kardiyo kaydı olur.
   Aynı antrenman iki kez eklenmez: anahtar = kimlik, yoksa başlangıç zamanı, o da yoksa tür+süre+kalori+mesafe. */
(function (root, factory) {
  var api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.SaglikImport = api;
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var CARDIO_KEYS = ['yurus', 'kosu', 'bisiklet', 'yuzme', 'ip', 'eliptik', 'kurek', 'merdiven', 'hiit', 'futbol', 'basket', 'diger'];
  var STRENGTH = 'guc';
  var MAX_ITEMS = 20, MAX_LIST_LEN = 4000, MAX_KEY = 64, MAX_IDS = 40;
  var LIMITS = { minMin: 1, maxMin: 600, maxKcal: 5000, maxKm: 300, minHr: 60, maxHr: 230 };

  /* Türkçe/İngilizce ad → küçük harf, aksansız, sadece harf+rakam */
  function fold(s) {
    if (typeof s !== 'string') return '';
    s = s.replace(/İ/g, 'i').replace(/I/g, 'i').toLowerCase()
      .replace(/ı/g, 'i').replace(/ş/g, 's').replace(/ğ/g, 'g').replace(/ü/g, 'u').replace(/ö/g, 'o').replace(/ç/g, 'c')
      .replace(/[âà]/g, 'a').replace(/[îì]/g, 'i').replace(/[ûù]/g, 'u').replace(/[éè]/g, 'e');
    return s.replace(/^hkworkoutactivitytype/, '').replace(/[^a-z0-9]/g, '');
  }

  /* Sıra önemli: HIIT "training" içerdiği için kuvvetten önce; "basketbol" "bisiklet"ten bağımsız. */
  var RULES = [
    ['hiit', ['hiit', 'highintensity', 'yuksekyogunluk', 'aralikli', 'interval']],
    [STRENGTH, ['strength', 'kuvvet', 'guc', 'agirlik', 'weightlifting', 'core', 'merkezbolge', 'govde', 'cekirdek']],
    ['eliptik', ['eliptik', 'elliptical']],
    ['merdiven', ['merdiven', 'stair', 'basamak', 'stepper', 'step']],
    ['kurek', ['kurek', 'rowing']],
    ['yuzme', ['yuzme', 'swim']],
    ['basket', ['basket']],
    ['futbol', ['futbol', 'soccer']],
    ['bisiklet', ['bisiklet', 'cycl', 'bike', 'biking', 'bicycl']],
    ['ip', ['ipatlama', 'jumprope']],
    ['kosu', ['kosu', 'running', 'run', 'jog', 'treadmill']],
    ['yurus', ['yuruyus', 'yurume', 'walk', 'hiking', 'hike']]
  ];

  /* Dönüş: { kind:'strength'|'cardio', type } — tanınmayan tür "diger" kardiyo olur. */
  function mapType(raw) {
    var k = fold(raw);
    if (!k) return null;
    if (k === STRENGTH) return { kind: 'strength', type: STRENGTH };
    if (CARDIO_KEYS.indexOf(k) >= 0) return { kind: 'cardio', type: k };
    if (k === 'walking') return { kind: 'cardio', type: 'yurus' };
    if (k === 'swimming') return { kind: 'cardio', type: 'yuzme' };
    if (k === 'jumprope') return { kind: 'cardio', type: 'ip' };
    if (k === 'other') return { kind: 'cardio', type: 'diger' };
    for (var i = 0; i < RULES.length; i++) {
      var words = RULES[i][1];
      for (var j = 0; j < words.length; j++) {
        if (k.indexOf(words[j]) >= 0) return RULES[i][0] === STRENGTH ? { kind: 'strength', type: STRENGTH } : { kind: 'cardio', type: RULES[i][0] };
      }
    }
    return { kind: 'cardio', type: 'diger' };
  }

  /* Kısayollar sayıyı Türkçe biçimde gönderebilir: "8.412" (binlik), "72,4" (ondalık), "1.297,5" */
  function parseNum(v, intLike) {
    if (typeof v === 'number') return isFinite(v) ? v : null;
    if (typeof v !== 'string') return null;
    var t = v.trim().replace(/\s+/g, '');
    if (!/^-?\d[\d.,]*$/.test(t)) return null;
    if (intLike && /^\d{1,3}([.,]\d{3})+$/.test(t)) t = t.replace(/[.,]/g, '');
    else if (/^\d{1,3}(\.\d{3})+,\d+$/.test(t)) t = t.replace(/\./g, '').replace(',', '.');
    else if (/^\d{1,3}(,\d{3})+\.\d+$/.test(t)) t = t.replace(/,/g, '');
    else if ((t.match(/[.,]/g) || []).length > 1) return null;
    else t = t.replace(',', '.');
    var n = parseFloat(t);
    return isFinite(n) ? n : null;
  }
  /* "310 kcal" → [310, 'kcal'] */
  function splitUnit(v) {
    if (typeof v === 'number') return isFinite(v) ? [v, ''] : null;
    if (typeof v !== 'string') return null;
    var m = /^\s*(-?\d[\d.,\s]*?)\s*([A-Za-zÇĞİÖŞÜçğıöşü.]*)\s*$/.exec(v);
    if (!m) return null;
    var unit = fold(m[2]);
    return [m[1], unit];
  }
  function blank(v) { return v === null || v === undefined || (typeof v === 'string' && !v.trim()); }

  /* Süre → dakika. "52", "52,5", "52 dk", "1 sa 5 dk", "1h 5m", "45 min", "0:52:10" (sa:dk:sn), "52:10" (dk:sn), "3120 sn". */
  function parseDuration(v) {
    if (blank(v)) return null;
    if (typeof v === 'number') return v;
    var s = String(v).trim();
    if (s.length > 40) return NaN;
    var c = /^(\d{1,3}):(\d{1,2})(?::(\d{1,2})(?:[.,]\d+)?)?$/.exec(s);
    if (c) {
      if (c[3] !== undefined) return (+c[1]) * 60 + (+c[2]) + (+c[3]) / 60;
      return (+c[1]) + (+c[2]) / 60;
    }
    var plain = parseNum(s);
    if (plain !== null) return plain;
    var re = /(\d+(?:[.,]\d+)?)\s*([A-Za-zÇĞİÖŞÜçğıöşü]+)/g, m, total = 0, hit = false, rest = s;
    while ((m = re.exec(s))) {
      var n = parseFloat(m[1].replace(',', '.')), u = fold(m[2]);
      if (/^(sa|saat|h|hr|hrs|hour|hours)$/.test(u)) total += n * 60;
      else if (/^(dk|dak|dakika|m|min|mins|minute|minutes)$/.test(u)) total += n;
      else if (/^(sn|saniye|s|sec|secs|second|seconds)$/.test(u)) total += n / 60;
      else return NaN;
      hit = true;
      rest = rest.replace(m[0], '');
    }
    if (!hit || /[0-9]/.test(rest)) return NaN;
    return total;
  }
  /* Enerji → kcal. "310", "310 kcal", "310,5 kcal", "1.297 kJ", "1297 kj" */
  function parseEnergy(v) {
    if (blank(v)) return null;
    var su = splitUnit(v);
    if (!su) return NaN;
    var n = parseNum(su[0], true);
    if (n === null) return NaN;
    var u = su[1];
    if (!u || u === 'kcal' || u === 'cal' || u === 'kal' || u === 'kkal' || u === 'calories' || u === 'kalori') return n;
    if (u === 'kj') return n / 4.184;
    return NaN;
  }
  /* Mesafe → km. "5,1", "5.1 km", "5100 m", "3,2 mi" */
  function parseDistance(v) {
    if (blank(v)) return null;
    var su = splitUnit(v);
    if (!su) return NaN;
    var u = su[1];
    var n = parseNum(su[0], u === 'm');
    if (n === null) return NaN;
    if (!u || u === 'km') return n;
    if (u === 'm' || u === 'metre' || u === 'meter') return n / 1000;
    if (u === 'mi' || u === 'mil' || u === 'mile' || u === 'miles') return n * 1.609344;
    return NaN;
  }
  function parseHr(v) {
    if (blank(v)) return null;
    var su = splitUnit(v);
    if (!su || (su[1] && su[1] !== 'bpm' && su[1] !== 'atim' && su[1] !== 'atimdk' && su[1] !== 'vurus')) return NaN;
    var n = parseNum(su[0]);
    return n === null ? NaN : n;
  }
  /* Kimlik / başlangıç zamanı: kontrol karakterleri atılır, boşluklar sadeleşir, en fazla 64 karakter. */
  function cleanKey(v) {
    if (blank(v)) return '';
    return String(v).replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, MAX_KEY);
  }

  /* Ham alanlardan tek antrenman. raw: { tip, dk, km, kcal, baslangic, nabiz, id }
     Dönüş: { ok:true, item } | { ok:false, err } */
  function normalizeWorkout(raw) {
    raw = raw || {};
    var mt = mapType(typeof raw.tip === 'string' ? raw.tip : '');
    if (!mt) return { ok: false, err: 'tür yok' };
    var dur = parseDuration(raw.dk);
    if (dur === null) return { ok: false, err: 'süre yok' };
    if (!(dur >= LIMITS.minMin && dur <= LIMITS.maxMin)) return { ok: false, err: 'süre 1–600 dakika olmalı' };
    var item = { kind: mt.kind, type: mt.type, durationMin: Math.round(dur), distanceKm: null, kcal: null, avgHr: null, key: '' };
    var kc = parseEnergy(raw.kcal);
    if (kc !== null) {
      if (!(kc >= 0 && kc <= LIMITS.maxKcal)) return { ok: false, err: 'kalori 0–5000 olmalı' };
      if (kc > 0) item.kcal = Math.round(kc);
    }
    var km = parseDistance(raw.km);
    if (km !== null) {
      if (!(km >= 0 && km <= LIMITS.maxKm)) return { ok: false, err: 'mesafe 0–300 km olmalı' };
      if (km > 0 && mt.kind === 'cardio') item.distanceKm = Math.round(km * 100) / 100;
    }
    var hr = parseHr(raw.nabiz);
    if (hr !== null && isFinite(hr) && hr >= LIMITS.minHr && hr <= LIMITS.maxHr) item.avgHr = Math.round(hr);
    var id = cleanKey(raw.id), start = cleanKey(raw.baslangic);
    item.key = id || start || '';
    item.start = start || null;
    return { ok: true, item: item };
  }
  function fingerprint(it) {
    return ('fp:' + it.type + ':' + it.durationMin + ':' + (it.kcal || 0) + ':' + (it.distanceKm || 0)).slice(0, MAX_KEY);
  }

  /* Eski tekli parametreler (URLSearchParams ya da düz nesne). Yoksa null. */
  function fromLegacyParams(get) {
    var tip = get('kardiyoTip'), dk = get('kardiyoDk');
    if (blank(tip) || blank(dk)) return null;
    var r = normalizeWorkout({ tip: tip, dk: dk, km: get('kardiyoKm'), kcal: get('kardiyoKcal'), id: get('kardiyoId'), nabiz: get('kardiyoNabiz') });
    if (r.ok && !r.item.key && r.item.kind === 'strength') r.item.key = fingerprint(r.item); /* kuvvet her zaman tekilleştirilir */
    return r;
  }

  /* Çoklu "antrenmanlar" parametresi. Dönüş: { items:[], errors:[{line, err}] } */
  function parseList(str) {
    var out = { items: [], errors: [] };
    if (blank(str)) return out;
    if (typeof str !== 'string') { out.errors.push({ line: 0, err: 'metin değil' }); return out; }
    if (str.length > MAX_LIST_LEN) { out.errors.push({ line: 0, err: 'çok uzun' }); return out; }
    var lines = str.split(/\r\n|\r|\n|~/).map(function (l) { return l.trim(); }).filter(Boolean);
    if (lines.length > MAX_ITEMS) { out.errors.push({ line: 0, err: 'en fazla ' + MAX_ITEMS + ' antrenman' }); lines = lines.slice(0, MAX_ITEMS); }
    var seen = {};
    lines.forEach(function (line, i) {
      var f = line.split(';');
      if (f.length < 2 || f.length > 7) { out.errors.push({ line: i + 1, err: 'alan sayısı yanlış' }); return; }
      var r = normalizeWorkout({ tip: f[0], dk: f[1], km: f[2], kcal: f[3], baslangic: f[4], nabiz: f[5], id: f[6] });
      if (!r.ok) { out.errors.push({ line: i + 1, err: r.err }); return; }
      if (!r.item.key) r.item.key = fingerprint(r.item);
      if (seen[r.item.key]) return; /* aynı çalıştırmada iki kez gelmiş */
      seen[r.item.key] = true;
      out.items.push(r.item);
    });
    return out;
  }

  /* Antrenmanları günün kaydına işler (day yerinde değişir).
     opts: { newId(), estimate(type, durationMin, distanceKm, avgHr) → net kcal }
     Dönüş: { cardio, strength, dupes, cardioMin, strengthMin, strengthKcal, changed } */
  function applyToDay(day, items, opts) {
    opts = opts || {};
    var newId = opts.newId || function () { return Date.now().toString(36) + Math.random().toString(36).slice(2, 8); };
    var res = { cardio: 0, strength: 0, dupes: 0, cardioMin: 0, strengthMin: 0, strengthKcal: 0, changed: false };
    if (!day || typeof day !== 'object') return res;
    if (!Array.isArray(day.cardio)) day.cardio = [];
    var ids = Array.isArray(day.workoutImportIds) ? day.workoutImportIds.filter(function (x) { return typeof x === 'string'; }) : [];
    (items || []).forEach(function (it) {
      if (!it || (it.kind === 'strength' && !it.key)) return;
      /* kimliksiz kardiyo yalnızca eski tekli parametrelerden gelir: eskisi gibi her seferinde eklenir */
      if (it.kind === 'strength') {
        if (ids.indexOf(it.key) >= 0) { res.dupes++; return; }
        var fromImport = ids.length > 0;
        var cur = Number(day.durationMin) > 0 ? Number(day.durationMin) : 0;
        /* daha önce saatten gelmişse topla; elle/saat oturumundan gelmişse aynı antrenmandır, uzun olanı al */
        day.durationMin = fromImport ? cur + it.durationMin : Math.max(cur, it.durationMin);
        if (it.kcal) {
          day.workoutKcal = (Number(day.workoutKcal) > 0 ? Number(day.workoutKcal) : 0) + it.kcal;
          day.workoutKcalBasis = 'watch';
        }
        ids.push(it.key);
        if (ids.length > MAX_IDS) ids = ids.slice(ids.length - MAX_IDS);
        day.workoutImportIds = ids;
        res.strength++; res.strengthMin += it.durationMin; res.strengthKcal += it.kcal || 0; res.changed = true;
        return;
      }
      if (it.key && day.cardio.some(function (c) { return c && c.importId === it.key; })) { res.dupes++; return; }
      var watch = !!it.kcal;
      var kcal = watch ? it.kcal : (opts.estimate ? Math.round(Number(opts.estimate(it.type, it.durationMin, it.distanceKm, it.avgHr)) || 0) : 0);
      var e = { id: newId(), type: it.type, durationMin: it.durationMin, distanceKm: it.distanceKm, calories: kcal, importId: it.key || null, kcalBasis: watch ? 'watch' : 'net' };
      if (it.avgHr) e.avgHr = it.avgHr;
      day.cardio.push(e);
      res.cardio++; res.cardioMin += it.durationMin; res.changed = true;
    });
    return res;
  }

  /* Kayıtlı günden gelen alanları temizler (normalizeState). */
  function normalizeDayFields(src, out) {
    if (!src || !out) return out;
    if (typeof src.workoutKcal === 'number' && src.workoutKcal > 0 && src.workoutKcal <= 20000) {
      out.workoutKcal = Math.round(src.workoutKcal);
      out.workoutKcalBasis = src.workoutKcalBasis === 'watch' ? 'watch' : 'net';
    }
    if (Array.isArray(src.workoutImportIds)) {
      var ids = src.workoutImportIds.filter(function (x) { return typeof x === 'string' && x && x.length <= MAX_KEY; });
      if (ids.length) out.workoutImportIds = ids.slice(-MAX_IDS);
    }
    return out;
  }

  function summaryText(r) {
    var parts = [];
    if (r.strength) parts.push(r.strengthMin + ' dk kuvvet antrenmanı' + (r.strengthKcal ? ' (' + r.strengthKcal + ' kcal)' : ''));
    if (r.cardio) parts.push(r.cardioMin + ' dk kardiyo');
    return parts.join(', ');
  }

  return {
    CARDIO_KEYS: CARDIO_KEYS, STRENGTH: STRENGTH, LIMITS: LIMITS, MAX_ITEMS: MAX_ITEMS,
    fold: fold, mapType: mapType, parseNum: parseNum, parseDuration: parseDuration, parseEnergy: parseEnergy,
    parseDistance: parseDistance, parseHr: parseHr, cleanKey: cleanKey, normalizeWorkout: normalizeWorkout,
    fingerprint: fingerprint, fromLegacyParams: fromLegacyParams, parseList: parseList, applyToDay: applyToDay,
    normalizeDayFields: normalizeDayFields, summaryText: summaryText
  };
});
