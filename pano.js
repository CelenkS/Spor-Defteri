/* Sporcu panosu: kayıtlardan çıkan özet ekran ve sekme başlıkları.
 * Sadece uygulamada zaten olan veriyi kullanır (setler, plan, kardiyo, kilo, ölçü, öğünler).
 * Hesaplar saf fonksiyonlardır; Node'da module.exports ile test edilir (tools/pano).
 * Tarayıcıda window.SporPano; uygulama window.SporPanoHost ile durumu ve yardımcıları verir.
 */
(function(){
  'use strict';

  /* ===================== yardımcılar ===================== */
  var DAY = 86400000;
  var MONTHS = ['Ocak','Şubat','Mart','Nisan','Mayıs','Haziran','Temmuz','Ağustos','Eylül','Ekim','Kasım','Aralık'];
  var MONTHS_LOC = ["Ocak'ta","Şubat'ta","Mart'ta","Nisan'da","Mayıs'ta","Haziran'da","Temmuz'da","Ağustos'ta","Eylül'de","Ekim'de","Kasım'da","Aralık'ta"];
  var WD = ['Pazar','Pazartesi','Salı','Çarşamba','Perşembe','Cuma','Cumartesi'];
  var WD_SHORT = ['Paz','Pzt','Sal','Çar','Per','Cum','Cmt'];
  function num(v){ if (typeof v === 'string') v = v.replace(',', '.'); var n = Number(v); return isFinite(n) ? n : 0; }
  function nf(n, frac){ return Number(n || 0).toLocaleString('tr-TR', { maximumFractionDigits: frac == null ? 0 : frac }); }
  function signed(n, frac){ var s = nf(Math.abs(n), frac); return (n > 0 ? '+' : n < 0 ? '−' : '') + s; }
  function pad(n){ return (n < 10 ? '0' : '') + n; }
  function keyOf(d){ return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); }
  function parseKey(k){ var p = String(k).split('-'); return new Date(+p[0], +p[1] - 1, +p[2]); }
  function dayOnly(d){ return new Date(d.getFullYear(), d.getMonth(), d.getDate()); }
  function addDays(d, n){ return new Date(d.getFullYear(), d.getMonth(), d.getDate() + n); }
  function diffDays(a, b){ return Math.round((dayOnly(b) - dayOnly(a)) / DAY); }
  function weekStart(d){ var x = dayOnly(d); return addDays(x, -((x.getDay() + 6) % 7)); }
  function esc(s){ return String(s == null ? '' : s).replace(/[&<>"']/g, function(c){ return { '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;' }[c]; }); }
  function shortDate(d){ return d.getDate() + ' ' + MONTHS[d.getMonth()].slice(0, 3); }
  function capFirst(s){ return s ? s.charAt(0).toLocaleUpperCase('tr') + s.slice(1) : s; }
  function lowerTr(s){ return String(s).toLocaleLowerCase('tr'); }

  /* Epley (1985): w × (1 + tekrar/30); uygulamadaki gibi 12 tekrarda kesilir, tek tekrarda ağırlığın kendisi. */
  function e1rm(w, r){ w = num(w); r = num(r); if (!w || !r) return 0; if (r === 1) return w; return w * (1 + Math.min(r, 12) / 30); }
  function validSets(ex){ return (ex && Array.isArray(ex.sets) ? ex.sets : []).filter(function(s){ return s && num(s.reps) > 0; }); }

  /* kas grupları (uygulamadaki kısa adlar) ve haritadaki karşılıkları */
  var GROUPS = ['Göğüs','Sırt','Omuz','Biceps','Triceps','Ön bacak','Arka bacak','Kalça','Baldır','Karın','Trapez','Bel','Ön kol'];
  var MAJOR = ['Göğüs','Sırt','Omuz','Biceps','Triceps','Ön bacak','Arka bacak','Kalça','Baldır','Karın'];
  var GROUP_SLUGS = {
    'Göğüs': [['front','chest']], 'Omuz': [['front','deltoids'],['back','deltoids']], 'Biceps': [['front','biceps']],
    'Triceps': [['front','triceps'],['back','triceps']], 'Ön kol': [['front','forearm'],['back','forearm']],
    'Sırt': [['back','upper-back']], 'Trapez': [['front','trapezius'],['back','trapezius'],['front','neck'],['back','neck']], 'Bel': [['back','lower-back']],
    'Karın': [['front','abs'],['front','obliques']], 'Ön bacak': [['front','quadriceps'],['front','adductors'],['back','adductors']],
    'Arka bacak': [['back','hamstring']], 'Kalça': [['back','gluteal']], 'Baldır': [['front','calves'],['back','calves'],['front','tibialis']]
  };
  var SKIN = { head:1, hair:1, hands:1, feet:1, ankles:1, knees:1 };

  /* ===================== hesaplar (saf) ===================== */
  var MAX_DAYS = 365;

  function typeForKey(state, key){
    var d = state.days && state.days[key];
    if (d && typeof d.workoutType === 'string' && d.workoutType) return d.workoutType;
    var p = state.plan || {};
    return p[parseKey(key).getDay()] || 'rest';
  }

  /* Son 365 günün tek geçişlik dizini: her gün için setler, kardiyo, yapıldı mı */
  function buildIndex(state, today){
    today = dayOnly(today || new Date());
    var days = (state && state.days) || {};
    var from = keyOf(addDays(today, -MAX_DAYS)), to = keyOf(today);
    var out = { today: today, todayKey: to, byKey: {}, keys: [], first: null, totalSets: 0 };
    Object.keys(days).forEach(function(k){
      if (k < from || k > to || !/^\d{4}-\d{2}-\d{2}$/.test(k)) return;
      var d = days[k] || {};
      var exs = [], sets = 0, vol = 0;
      (Array.isArray(d.exercises) ? d.exercises : []).forEach(function(ex){
        var ss = validSets(ex); if (!ss.length || !ex.name) return;
        var e = { name: String(ex.name), sets: ss.map(function(s){ return { w: num(s.weight), r: num(s.reps) }; }) };
        e.sets.forEach(function(s){ sets++; vol += s.w * s.r; });
        exs.push(e);
      });
      var watch = Array.isArray(d.workoutImportIds) && d.workoutImportIds.length && num(d.durationMin) > 0;
      var cardio = (Array.isArray(d.cardio) ? d.cardio : []).filter(function(c){ return c && num(c.durationMin) > 0; })
        .map(function(c){ return { type: c.type || 'diger', min: num(c.durationMin), level: c.level || null, imported: !!c.importId }; });
      if (!exs.length && !cardio.length && !watch) return;
      out.byKey[k] = { key: k, exercises: exs, sets: sets, volume: vol, cardio: cardio, strengthMin: watch ? num(d.durationMin) : 0, lifted: exs.length > 0 || !!watch };
      out.keys.push(k);
      out.totalSets += sets;
    });
    out.keys.sort();
    out.first = out.keys[0] || null;
    return out;
  }

  /* Kas başına set: ana kas 1, yardımcı kas 0,5 set (uygulamadaki "Antrenman analizi" ile aynı kural). */
  function muscleSets(idx, muscleOf, rangeDays){
    var from = keyOf(addDays(idx.today, -(rangeDays - 1)));
    var res = {}, cache = {};
    GROUPS.forEach(function(g){ res[g] = { sets: 0, ex: {} }; });
    idx.keys.forEach(function(k){
      if (k < from) return;
      idx.byKey[k].exercises.forEach(function(e){
        var lc = lowerTr(e.name);
        var m = cache.hasOwnProperty(lc) ? cache[lc] : (cache[lc] = muscleOf(e.name) || null);
        if (!m) return;
        var n = e.sets.length, seen = {};
        function add(g, f){ if (!res[g] || seen[g]) return; seen[g] = 1; res[g].sets += n * f; var x = res[g].ex[e.name] || (res[g].ex[e.name] = { sets: 0, last: k }); x.sets += n * f; if (k > x.last) x.last = k; }
        (m.primary || []).forEach(function(g){ add(g, 1); });
        (m.secondary || []).forEach(function(g){ add(g, 0.5); });
      });
    });
    var total = 0;
    idx.keys.forEach(function(k){ if (k >= from) total += idx.byKey[k].sets; });
    var ranked = GROUPS.filter(function(g){ return res[g].sets > 0; }).sort(function(a, b){ return res[b].sets - res[a].sets; });
    var perWeek = function(g){ return res[g].sets / (rangeDays / 7); };
    var least = MAJOR.slice().sort(function(a, b){ return res[a].sets - res[b].sets || MAJOR.indexOf(a) - MAJOR.indexOf(b); })[0];
    return { range: rangeDays, groups: res, ranked: ranked, totalSets: total, top: ranked[0] || null, least: total ? least : null, perWeek: perWeek };
  }
  /* haftalık set eşdeğerine göre renk basamağı (10–20 set/hafta önerilen bant) */
  function heatLevel(perWeek){ return perWeek <= 0 ? 0 : perWeek < 5 ? 1 : perWeek < 10 ? 2 : perWeek <= 20 ? 3 : 4; }

  /* Hareket başına seanslar, tahmini 1RM ve rekor işaretleri */
  function strength(idx){
    var map = {};
    idx.keys.forEach(function(k){
      idx.byKey[k].exercises.forEach(function(e){
        var lc = lowerTr(e.name), best = null, b1 = 0;
        e.sets.forEach(function(s){ var v = e1rm(s.w, s.r); if (v > b1){ b1 = v; best = s; } });
        if (!b1) return;
        var x = map[lc] || (map[lc] = { name: e.name, sessions: [] });
        var prev = x.sessions.length && x.sessions[x.sessions.length - 1].key === k ? x.sessions[x.sessions.length - 1] : null;
        if (prev){ if (b1 > prev.e1rm){ prev.e1rm = b1; prev.best = best; } return; }
        x.sessions.push({ key: k, e1rm: b1, best: best });
      });
    });
    var list = Object.keys(map).map(function(lc){
      var x = map[lc], runMax = 0;
      x.sessions.forEach(function(s, i){ s.pr = i > 0 && s.e1rm > runMax + 0.01; runMax = Math.max(runMax, s.e1rm); });
      var last = x.sessions[x.sessions.length - 1], firstS = x.sessions[0];
      x.current = last.e1rm; x.best = runMax;
      x.prCount = x.sessions.filter(function(s){ return s.pr; }).length;
      var lastPr = null; x.sessions.forEach(function(s){ if (s.pr) lastPr = s; });
      x.lastPr = lastPr;
      /* değişim: son 14 günün en iyisi ile ~12 hafta önceki ilk seans(lar) */
      var lastD = parseKey(last.key);
      var base = x.sessions.filter(function(s){ return diffDays(parseKey(s.key), lastD) >= 28; });
      var ref = base.length ? base.filter(function(s){ return diffDays(parseKey(s.key), lastD) <= 84; })[0] || base[base.length - 1] : null;
      var recent = x.sessions.filter(function(s){ return diffDays(parseKey(s.key), lastD) <= 14; });
      var rMax = Math.max.apply(null, recent.map(function(s){ return s.e1rm; }));
      x.change = ref ? { kg: rMax - ref.e1rm, weeks: Math.max(1, Math.round(diffDays(parseKey(ref.key), lastD) / 7)) } : null;
      x.firstKey = firstS.key;
      return x;
    });
    list.sort(function(a, b){ return b.sessions.length - a.sessions.length || b.current - a.current; });
    return list;
  }

  function weeklyVolume(idx, weeks){
    weeks = weeks || 12;
    var ws = weekStart(idx.today), out = [];
    for (var i = weeks - 1; i >= 0; i--){
      var s = addDays(ws, -7 * i), kg = 0, sets = 0, sessions = 0;
      for (var j = 0; j < 7; j++){ var b = idx.byKey[keyOf(addDays(s, j))]; if (b){ kg += b.volume; sets += b.sets; if (b.sets) sessions++; } }
      out.push({ start: s, kg: Math.round(kg), sets: sets, sessions: sessions, partial: i === 0 });
    }
    return out;
  }

  /* Günlük yük (tahmini, birimsiz): kuvvet seti başına 15 (yaklaşık 2,5 dk × zorluk 6),
     sadece saatten gelen kuvvet antrenmanında dakika × 6, kardiyoda dakika × zorluk.
     Zorluk 1–10: Hafif 4, Orta 6, Zorlu 8; seçilmemişse türüne göre. */
  var CARDIO_EFFORT = { kosu: 7, hiit: 8, ip: 8, merdiven: 7, yuzme: 6, kurek: 6, futbol: 6, basket: 6, bisiklet: 5, eliptik: 5, yurus: 3, diger: 5 };
  var LEVEL_EFFORT = { h: 4, o: 6, z: 8 };
  function dayLoad(b){
    if (!b) return 0;
    var l = b.sets * 15 + (b.sets ? 0 : b.strengthMin * 6);
    b.cardio.forEach(function(c){ l += c.min * (LEVEL_EFFORT[c.level] || CARDIO_EFFORT[c.type] || 5); });
    return l;
  }
  function loadModel(idx, showDays){
    showDays = showDays || 84;
    var span = showDays + 27, loads = [];
    for (var i = span - 1; i >= 0; i--){ var d = addDays(idx.today, -i); loads.push({ d: d, v: dayLoad(idx.byKey[keyOf(d)]) }); }
    var series = [];
    for (var j = 27; j < loads.length; j++){
      var a = 0, c = 0;
      for (var q = 0; q < 28; q++){ var v = loads[j - q].v; c += v; if (q < 7) a += v; }
      series.push({ d: loads[j].d, load: loads[j].v, acute: a / 7, chronic: c / 28 });
    }
    var last = series[series.length - 1];
    var historyDays = idx.first ? diffDays(parseKey(idx.first), idx.today) + 1 : 0;
    var ratio = last.chronic > 0 ? last.acute / last.chronic : null;
    var status = ratio == null ? 'none' : ratio < 0.8 ? 'low' : ratio <= 1.3 ? 'ok' : ratio <= 1.5 ? 'high' : 'spike';
    return { series: series, acute: last.acute, chronic: last.chronic, form: last.chronic - last.acute, ratio: ratio, status: status,
      reliable: historyDays >= 28, historyDays: historyDays, any: series.some(function(s){ return s.load > 0; }) };
  }

  /* Plan tutarlılığı: bu ay planlı günler (bugün henüz yapılmadıysa sayılmaz), yapılanlar, haftalık hedef serisi */
  function consistency(state, idx, weeks){
    weeks = weeks || 12;
    var t = idx.today, y = t.getFullYear(), m = t.getMonth();
    var goal = Math.max(1, Math.round(num((state.settings || {}).workoutGoalPerWeek) || 4));
    var cells = [], planned = 0, done = 0, extra = 0, missed = 0, upcoming = 0;
    var nDays = new Date(y, m + 1, 0).getDate();
    for (var i = 1; i <= nDays; i++){
      var d = new Date(y, m, i), k = keyOf(d), type = typeForKey(state, k), b = idx.byKey[k], lifted = !!(b && b.lifted);
      var future = d > t, isToday = k === idx.todayKey, st;
      if (type !== 'rest'){
        if (lifted){ st = 'done'; planned++; done++; }
        else if (future || isToday){ st = 'planned'; upcoming++; }
        else { st = 'missed'; planned++; missed++; }
      } else st = lifted ? 'extra' : 'rest';
      if (st === 'extra') extra++;
      cells.push({ d: d, key: k, type: type, st: st, today: isToday });
    }
    var ws = weekStart(t), wk = [];
    for (var w = weeks - 1; w >= 0; w--){
      var s = addDays(ws, -7 * w), c = 0;
      for (var j = 0; j < 7; j++){ var bb = idx.byKey[keyOf(addDays(s, j))]; if (bb && bb.lifted) c++; }
      wk.push({ start: s, done: c, goal: goal, met: c >= goal, current: w === 0 });
    }
    /* seri: hedefi tutan ardışık haftalar; içinde bulunulan hafta henüz tutmadıysa seriyi bozmaz */
    var streak = 0;
    for (var z = wk.length - 1; z >= 0; z--){ if (wk[z].met) streak++; else if (!wk[z].current) break; }
    return { month: m, year: y, cells: cells, planned: planned, done: done, missed: missed, extra: extra, upcoming: upcoming, weeks: wk, goal: goal, streak: streak,
      thisWeek: wk[wk.length - 1].done };
  }

  function cardioModel(state, idx, days, weeks){
    days = days || 90; weeks = weeks || 12;
    var from = keyOf(addDays(idx.today, -(days - 1))), by = {}, total = 0, sessions = 0, imported = 0;
    idx.keys.forEach(function(k){
      if (k < from) return;
      idx.byKey[k].cardio.forEach(function(c){ by[c.type] = (by[c.type] || 0) + c.min; total += c.min; sessions++; if (c.imported) imported++; });
    });
    var types = Object.keys(by).sort(function(a, b){ return by[b] - by[a]; }).map(function(t){ return { type: t, min: by[t] }; });
    var ws = weekStart(idx.today), wk = [];
    for (var i = weeks - 1; i >= 0; i--){
      var s = addDays(ws, -7 * i), mm = 0;
      for (var j = 0; j < 7; j++){ var b = idx.byKey[keyOf(addDays(s, j))]; if (b) b.cardio.forEach(function(c){ mm += c.min; }); }
      wk.push({ start: s, min: mm, partial: i === 0 });
    }
    return { days: days, total: total, sessions: sessions, imported: imported, types: types, weeks: wk, goal: num((state.settings || {}).cardioGoalMinPerWeek) || 0 };
  }

  /* Sıradaki antrenman: bugün planlı ve yapılmadıysa bugün, değilse önümüzdeki 14 günde ilk planlı gün */
  function nextWorkout(state, idx, strengthList){
    var lastBy = {};
    (strengthList || []).forEach(function(x){ lastBy[lowerTr(x.name)] = x; });
    for (var i = 0; i < 14; i++){
      var d = addDays(idx.today, i), k = keyOf(d), type = typeForKey(state, k);
      if (type === 'rest') continue;
      if (i === 0 && idx.byKey[k] && idx.byKey[k].lifted) continue;
      var plan = ((state.exercisePlans || {})[type] || []).filter(function(p){ return p && p.name; });
      var items = plan.map(function(p){
        var lastSet = lastSessionBest(idx, p.name);
        var target = null;
        if (lastSet && lastSet.w){ var rMax = num(p.repMax) || 12; target = lastSet.r >= rMax ? { w: lastSet.w + 2.5, r: num(p.repMin) || 8, up: true } : { w: lastSet.w, r: lastSet.r + 1 }; }
        return { name: p.name, sets: num(p.sets) || 0, repMin: num(p.repMin) || 0, repMax: num(p.repMax) || 0, last: lastSet, target: target };
      });
      return { key: k, date: d, inDays: i, type: type, items: items, totalSets: items.reduce(function(t, x){ return t + x.sets; }, 0) };
    }
    return null;
  }
  function lastSessionBest(idx, name){
    var lc = lowerTr(name);
    for (var i = idx.keys.length - 1; i >= 0; i--){
      var b = idx.byKey[idx.keys[i]];
      for (var j = 0; j < b.exercises.length; j++){
        var e = b.exercises[j];
        if (lowerTr(e.name) !== lc) continue;
        var best = e.sets.reduce(function(m, s){ return (!m || s.w > m.w || (s.w === m.w && s.r > m.r)) ? s : m; }, null);
        return best ? { w: best.w, r: best.r, key: b.key } : null;
      }
    }
    return null;
  }

  function goalModel(goal, today){
    if (!goal || typeof goal.date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(goal.date)) return null;
    var d = parseKey(goal.date), left = diffDays(today, d);
    var start = goal.set && /^\d{4}-\d{2}-\d{2}$/.test(goal.set) ? parseKey(goal.set) : null;
    var totalDays = start ? Math.max(1, diffDays(start, d)) : null;
    return { name: String(goal.name || 'Hedef').slice(0, 60), date: d, key: goal.date, left: left, weeks: Math.floor(left / 7), past: left < 0,
      pct: totalDays ? Math.max(0, Math.min(1, 1 - left / totalDays)) : null };
  }

  function compute(state, opts){
    opts = opts || {};
    var today = dayOnly(opts.today || new Date());
    var muscleOf = opts.muscleOf || function(){ return null; };
    var idx = buildIndex(state || {}, today);
    var st = strength(idx);
    return {
      idx: idx, today: today,
      m7: muscleSets(idx, muscleOf, 7), m28: muscleSets(idx, muscleOf, 28),
      strength: st, volume: weeklyVolume(idx, 12), load: loadModel(idx, 84),
      cons: consistency(state || {}, idx, 12), cardio: cardioModel(state || {}, idx, 90, 12),
      next: nextWorkout(state || {}, idx, st), goal: goalModel(((state || {}).settings || {}).panoGoal, today)
    };
  }

  /* ===================== Türkçe başlık cümleleri ===================== */
  /* Her biri { lead, rest, meta[] } döner: lead koyu, rest soluk yazılır. */
  function hMuscle(ms){
    var rangeTxt = ms.range === 7 ? 'Son 7 günde' : 'Son 28 günde';
    if (!ms.totalSets) return { lead: 'Kas haritan boş.', rest: 'Set kaydettikçe çalışan kaslar burada renklenecek.', meta: [] };
    var top = ms.top, s1 = ms.groups[top].sets, second = ms.ranked[1], s2 = second ? ms.groups[second].sets : 0;
    var lead = second && s2 >= s1 * 0.85 ? top + ' ve ' + lowerTr(second) + ' önde.' : top + ' yükü taşıyor.';
    var rest = rangeTxt + ' ' + nf(s1, 1) + ' set' + (second && s2 >= s1 * 0.85 ? ' ve ' + nf(s2, 1) + ' set.' : '.');
    var meta = [nf(ms.totalSets) + ' set toplam', ms.ranked.length + ' kas grubu çalıştı'];
    return { lead: lead, rest: rest, meta: meta };
  }
  function hLeast(ms){
    if (!ms.totalSets || !ms.least) return '';
    var g = ms.least, pw = ms.perWeek(g);
    if (pw >= 10) return 'Bütün ana kaslar haftada 10 set ve üstünde. Denge iyi.';
    return 'En az çalışan: ' + lowerTr(g) + ', haftada ' + nf(pw, 1) + ' set. 10 sete yaklaştırmak gelişimi hızlandırır.';
  }
  function hStrength(x){
    if (!x) return { lead: 'Henüz ağırlıklı set yok.', rest: 'Ağırlık ve tekrar girdiğinde tahmini 1RM gelişimin burada çıkar.', meta: [] };
    var lead = x.name + ': tahmini 1RM ' + nf(x.current, 1) + ' kg.';
    var rest;
    if (x.change && Math.abs(x.change.kg) >= 0.5) rest = x.change.weeks + ' haftada ' + signed(x.change.kg, 1) + ' kg' + (x.change.kg > 0 ? '.' : '; geride kalmış olabilirsin.');
    else if (x.change) rest = x.change.weeks + ' haftadır aynı seviyede.';
    else rest = 'Gelişimi görmek için birkaç hafta daha kaydet.';
    return { lead: lead, rest: rest, meta: [x.sessions.length + ' seans', x.prCount ? x.prCount + ' rekor' : 'henüz rekor yok'] };
  }
  function hVolume(vol){
    var full = vol.slice(0, -1), last = full[full.length - 1], cur = vol[vol.length - 1];
    var active = full.filter(function(w){ return w.kg > 0; });
    if (!active.length && !cur.kg) return { lead: 'Henüz hacim yok.', rest: 'Ağırlık × tekrar toplamın her hafta burada birikecek.', meta: [] };
    if (!last.kg) return { lead: 'Geçen hafta ağırlık kaydı yok.', rest: 'Bu hafta şimdiye kadar ' + nf(cur.kg) + ' kg.', meta: [] };
    var avg = active.reduce(function(t, w){ return t + w.kg; }, 0) / active.length;
    var pct = avg ? (last.kg - avg) / avg * 100 : 0;
    if (active.length < 3) return { lead: 'Geçen hafta ' + nf(last.kg) + ' kg kaldırdın.', rest: 'Eğilim için birkaç hafta daha gerek.', meta: [] };
    var lead = pct >= 5 ? 'Hacmin artışta.' : pct <= -5 ? 'Hacmin düşüşte.' : 'Hacmin sabit.';
    var rest = 'Geçen hafta ' + nf(last.kg) + ' kg; ' + (Math.abs(pct) < 5 ? 'ortalamanla aynı seviyede.' : active.length + ' haftalık ortalamanın %' + nf(Math.abs(pct)) + (pct > 0 ? ' üstünde.' : ' altında.'));
    return { lead: lead, rest: rest, meta: ['haftalık ortalama ' + nf(avg) + ' kg'] };
  }
  function hLoad(L){
    if (!L.any) return { lead: 'Yük hesabı için kayıt yok.', rest: 'Set ya da kardiyo girdiğinde son 7 günü 4 haftalık ortalamanla karşılaştırırım.', meta: [] };
    if (!L.reliable) return { lead: 'Yük oranı için biraz erken.', rest: 'Güvenilir karşılaştırma 4 haftalık kayıttan sonra başlar; ' + L.historyDays + '. gündesin.', meta: [] };
    var r = nf(L.ratio, 2);
    var M = {
      low: ['Bu hafta daha sakin.', 'Son 7 günün yükü, 4 haftalık ortalamanın ' + r + ' katı.'],
      ok: ['Yükün dengeli.', 'Son 7 gün, 4 haftalık ortalamanın ' + r + ' katı.'],
      high: ['Yük artıyor.', 'Son 7 gün, ortalamanın ' + r + ' katı; artışı birkaç hafta böyle tutma.'],
      spike: ['Yük hızlı arttı.', 'Son 7 gün, ortalamanın ' + r + ' katı; bir hafif gün iyi gelir.']
    }[L.status] || ['Yük hesaplanamadı.', ''];
    return { lead: M[0], rest: M[1], meta: ['kondisyon ' + nf(L.chronic), 'yorgunluk ' + nf(L.acute), 'form ' + signed(Math.round(L.form))] };
  }
  function hForm(L){
    if (!L.any || !L.reliable) return null;
    var f = Math.round(L.form), band = 0.1 * L.chronic;
    if (f > band) return { lead: 'Form ' + signed(f) + ', dinç.', rest: 'Son 7 gün ortalamandan hafif geçti; ağır bir antrenman için iyi zaman.' };
    if (f < -2 * band) return { lead: 'Form ' + signed(f) + ', yorgun.', rest: 'Yük birikiyor; uyku ve bir hafif günle dengele.' };
    if (f < -band) return { lead: 'Form ' + signed(f) + ', yüklü.', rest: 'Biraz yük birikti; normal, ama sonraki haftayı hafif tut.' };
    return { lead: 'Form ' + signed(f) + ', dengede.', rest: 'Yük ve dinlenme birbirini karşılıyor.' };
  }
  function hStreak(C){
    var left = Math.max(0, C.goal - C.thisWeek);
    var lead = C.streak >= 2 ? C.streak + ' haftadır hedefindesin.' : C.streak === 1 ? 'Geçen hafta hedefini tutturdun.' : 'Haftalık hedef serin yok.';
    var rest = left ? 'Bu hafta ' + C.thisWeek + ' / ' + C.goal + '; ' + left + ' antrenman daha.' : 'Bu haftanın hedefi de tamam.';
    return { lead: lead, rest: rest };
  }
  function hCons(C){
    var mName = MONTHS[C.month];
    var meta = [C.streak ? C.streak + ' haftalık seri' : 'seri yok', 'haftalık hedef ' + C.goal];
    if (!C.planned && !C.done && !C.extra) return { lead: 'Bu ay henüz planlı antrenman geçmedi.', rest: C.upcoming ? 'Önünde ' + C.upcoming + ' planlı gün var.' : 'Plan sekmesinden haftalık programını kur.', meta: meta };
    var lead = mName + ': planlı ' + C.planned + ' antrenmandan ' + C.done + ' tamam.';
    var rest = C.missed === 0 ? 'Hiç kaçırmadın.' : C.missed === 1 ? 'Sadece bir gün kaçtı.' : C.missed + ' gün kaçtı.';
    if (C.extra) rest += ' Üstüne ' + C.extra + ' ek antrenman.';
    if (C.upcoming) meta.unshift(C.upcoming + ' planlı gün kaldı');
    return { lead: lead, rest: rest, meta: meta };
  }
  function hCardio(K, labelOf){
    if (!K.total) return { lead: 'Son 90 günde kardiyo yok.', rest: 'Yürüyüş bile sayılır; eklediğinde dağılımın burada çıkar.', meta: [] };
    var top = K.types[0], cur = K.weeks[K.weeks.length - 1];
    var lead = K.types.length > 1 ? 'Kardiyoda ' + lowerTr(labelOf(top.type)) + ' önde.' : 'Kardiyonun tamamı ' + lowerTr(labelOf(top.type)) + '.';
    var rest = '90 günde ' + nf(top.min) + ' / ' + nf(K.total) + ' dk.';
    var meta = ['bu hafta ' + nf(cur.min) + ' dk' + (K.goal ? ', hedef ' + nf(K.goal) : ''), K.sessions + ' seans'];
    return { lead: lead, rest: rest, meta: meta };
  }
  function whenText(n){
    if (n.inDays === 0) return 'bugün';
    if (n.inDays === 1) return 'yarın';
    return n.inDays < 7 ? WD[n.date.getDay()] : shortDate(n.date) + ' ' + WD[n.date.getDay()];
  }
  function hNext(n, labelOf){
    if (!n) return { lead: 'Önümüzdeki iki haftada planlı antrenman yok.', rest: 'Plan sekmesinden günlere antrenman türü ata.', meta: [] };
    var w = whenText(n);
    return { lead: 'Sıradaki: ' + labelOf(n.type) + ', ' + w + '.', rest: n.items.length ? n.items.length + ' hareket, ' + n.totalSets + ' set.' : 'Bu gün için hareket listesi boş.',
      meta: [] };
  }
  function hGoal(G){
    if (!G) return { lead: 'Bir hedef tarihin yok.', rest: 'Yarış, düğün, tatil… Bir tarih koy, geri sayım burada dursun.', meta: [] };
    if (G.past) return { lead: G.name + ': tarih geçti.', rest: 'Yeni bir hedef koyabilirsin.', meta: [] };
    if (G.left === 0) return { lead: G.name + ': bugün!', rest: 'Başarılar.', meta: [] };
    return { lead: G.name + ': ' + nf(G.left) + ' gün kaldı.', rest: G.weeks >= 1 ? nf(G.weeks) + ' hafta, ' + (G.left % 7) + ' gün.' : 'Son hafta.', meta: [] };
  }

  /* ===================== sekme başlıkları (uygulamanın sekmeleri için) ===================== */
  function rangeKeys(today, n){ var out = []; for (var i = n - 1; i >= 0; i--) out.push(keyOf(addDays(today, -i))); return out; }
  function tabLede(state, tab, opts){
    opts = opts || {};
    var today = dayOnly(opts.today || new Date());
    var days = (state && state.days) || {}, s = (state && state.settings) || {};
    var labelOf = opts.typeLabel || function(t){ return t; };
    var cardioLabel = opts.cardioLabel || function(t){ return t; };
    var ws = weekStart(today), wkKeys = [];
    for (var i = 0; i < 7; i++){ var dd = addDays(ws, i); if (dd <= today) wkKeys.push(keyOf(dd)); }
    if (tab === 'workout'){
      var goal = Math.max(1, Math.round(num(s.workoutGoalPerWeek) || 4)), done = 0;
      wkKeys.forEach(function(k){ var d = days[k]; if (d && ((d.exercises || []).some(function(e){ return validSets(e).length; }) || (Array.isArray(d.workoutImportIds) && d.workoutImportIds.length))) done++; });
      var sets7 = 0, kg7 = 0, anyEver = false;
      rangeKeys(today, 7).forEach(function(k){ var d = days[k]; if (d) (d.exercises || []).forEach(function(e){ validSets(e).forEach(function(x){ sets7++; kg7 += num(x.weight) * num(x.reps); }); }); });
      Object.keys(days).some(function(k){ return (anyEver = (days[k].exercises || []).some(function(e){ return validSets(e).length; })); });
      if (!anyEver) return { lead: 'İlk antrenmanını kaydet.', rest: 'Haftalık özetin ve gelişimin burada tek cümlede çıkacak.', meta: [], invite: true };
      var nxt = null;
      for (var j = 0; j < 14 && !nxt; j++){
        var d2 = addDays(today, j), k2 = keyOf(d2), t2 = typeForKey(state, k2);
        if (t2 === 'rest') continue;
        if (j === 0 && days[k2] && (days[k2].exercises || []).some(function(e){ return validSets(e).length; })) continue;
        nxt = { inDays: j, date: d2, type: t2 };
      }
      var lead = 'Bu hafta ' + done + ' antrenman, hedefin ' + goal + '.';
      if (done >= goal) lead = 'Haftalık hedef tamam: ' + done + ' / ' + goal + ' antrenman.';
      else if (!done && wkKeys.length <= 2) lead = 'Yeni hafta, hedefin ' + goal + ' antrenman.';
      var rest = nxt ? (nxt.inDays === 0 ? 'Bugün ' + labelOf(nxt.type) + ' günü.' : 'Sırada ' + whenText(nxt) + ': ' + labelOf(nxt.type) + '.') : '';
        return { lead: lead, rest: rest, meta: sets7 ? ['son 7 gün ' + sets7 + ' set', nf(Math.round(kg7)) + ' kg hacim'] : ['son 7 günde set yok'] };
    }
    if (tab === 'cardio'){
      var cg = num(s.cardioGoalMinPerWeek) || 0, wmin = 0, imp = 0, n28 = 0, m28 = 0, top = {};
      wkKeys.forEach(function(k){ ((days[k] || {}).cardio || []).forEach(function(c){ wmin += num(c.durationMin); }); });
      rangeKeys(today, 28).forEach(function(k){ ((days[k] || {}).cardio || []).forEach(function(c){ if (num(c.durationMin) > 0){ n28++; m28 += num(c.durationMin); top[c.type] = (top[c.type] || 0) + num(c.durationMin); if (c.importId) imp++; } }); });
      if (!n28 && !wmin) return { lead: 'Son 4 haftada kardiyo yok.', rest: cg ? 'Haftalık hedefin ' + nf(cg) + ' dk; kısa bir yürüyüşle başla.' : 'Kısa bir yürüyüşle başla.', meta: [], invite: true };
      var lw = 0; for (var lq = 1; lq <= 7; lq++) ((days[keyOf(addDays(ws, -lq))] || {}).cardio || []).forEach(function(c){ lw += num(c.durationMin); });
      var lead2 = cg ? (wmin >= cg ? 'Haftalık kardiyo hedefi tamam: ' + nf(wmin) + ' dk.' : 'Bu hafta ' + nf(wmin) + ' dk kardiyo, hedefin ' + nf(cg) + ' dk.') : 'Bu hafta ' + nf(wmin) + ' dk kardiyo.';
      var rest2 = cg && wmin > 0 && wmin < cg ? nf(cg - wmin) + ' dk kaldı.' : '';
      if (!wmin){ lead2 = cg ? 'Yeni hafta, kardiyo hedefin ' + nf(cg) + ' dk.' : 'Bu hafta henüz kardiyo yok.'; rest2 = lw ? 'Geçen hafta ' + nf(lw) + ' dk yaptın.' : ''; }
      var tt = Object.keys(top).sort(function(a, b){ return top[b] - top[a]; })[0];
      var meta2 = ['4 hafta ' + n28 + ' seans', 'haftada ort. ' + nf(m28 / 4) + ' dk'];
      if (tt) meta2.push('en çok ' + lowerTr(cardioLabel(tt)));
      if (imp) meta2.push('kaynak: kayıtların ve Apple Sağlık');
      return { lead: lead2, rest: rest2, meta: meta2 };
    }
    if (tab === 'body'){
      var log = (Array.isArray(state.weightLog) ? state.weightLog : []).filter(function(w){ return w && /^\d{4}-\d{2}-\d{2}$/.test(w.date) && num(w.kg) > 0; })
        .slice().sort(function(a, b){ return a.date < b.date ? -1 : a.date > b.date ? 1 : 0; });
      if (!log.length) return { lead: 'Kilonu ekle.', rest: 'Değişimini burada tek cümlede göreceksin.', meta: [], invite: true };
      var last = log[log.length - 1], lastD = parseKey(last.date), ref = null;
      for (var q = log.length - 1; q >= 0; q--){ if (diffDays(parseKey(log[q].date), lastD) >= 28){ ref = log[q]; break; } }
      var lead3 = 'Şu an ' + nf(num(last.kg), 1) + ' kg.', rest3 = '';
      if (ref){
        var dk = num(last.kg) - num(ref.kg), wks = Math.max(1, Math.round(diffDays(parseKey(ref.date), lastD) / 7));
        lead3 = Math.abs(dk) < 0.2 ? 'Kilon ' + wks + ' haftadır sabit.' : 'Kilon ' + wks + ' haftada ' + nf(Math.abs(dk), 1) + ' kg ' + (dk < 0 ? 'düştü.' : 'arttı.');
        rest3 = 'Şu an ' + nf(num(last.kg), 1) + ' kg' + (num(s.weeklyWeightGoalKg) ? ', haftada ' + signed(dk / wks, 1) + ' kg; hedefin ' + signed(num(s.weeklyWeightGoalKg), 1) + ' kg.' : '.');
      } else if (log.length < 2) rest3 = 'Birkaç hafta tartıldıkça eğilim çıkar.';
      var ago = diffDays(lastD, today);
      var meta3 = [ago <= 0 ? 'son tartı bugün' : ago === 1 ? 'son tartı dün' : 'son tartı ' + ago + ' gün önce'];
      var ms = (Array.isArray(state.measurements) ? state.measurements : []).filter(function(m){ return m && m.site === 'Bel' && num(m.valueCm) > 0; })
        .sort(function(a, b){ return a.date < b.date ? -1 : 1; });
      if (ms.length) meta3.push('bel ' + nf(num(ms[ms.length - 1].valueCm), 1) + ' cm');
      return { lead: lead3, rest: rest3, meta: meta3 };
    }
    if (tab === 'nutrition'){
      var logged = 0, cal = 0, pro = 0;
      rangeKeys(today, 7).forEach(function(k){
        var n = (days[k] || {}).nutrition || [];
        if (!n.length) return;
        logged++; n.forEach(function(x){ cal += num(x.calories); pro += num(x.protein); });
      });
      if (!logged) return null;
      var gc = num(s.goalCalories), gp = num(s.goalProtein), ac = cal / logged, ap = pro / logged;
      var lead4 = 'Son 7 günde günde ortalama ' + nf(ac) + ' kcal' + (gc ? ', hedefin ' + nf(gc) + '.' : '.');
      var rest4 = gp ? 'Protein ortalaman ' + nf(ap) + ' / ' + nf(gp) + ' g.' : '';
      return { lead: lead4, rest: rest4, meta: [logged + ' gün kayıtlı' + (logged < 7 ? ', boş günler ortalamaya girmez' : '')] };
    }
    return null;
  }

  var calc = { e1rm: e1rm, buildIndex: buildIndex, muscleSets: muscleSets, heatLevel: heatLevel, strength: strength, weeklyVolume: weeklyVolume,
    dayLoad: dayLoad, loadModel: loadModel, consistency: consistency, cardioModel: cardioModel, nextWorkout: nextWorkout, goalModel: goalModel,
    compute: compute, tabLede: tabLede, nf: nf, keyOf: keyOf, parseKey: parseKey,
    headlines: { form: hForm, streak: hStreak, muscle: hMuscle, least: hLeast, strength: hStrength, volume: hVolume, load: hLoad, cons: hCons, cardio: hCardio, next: hNext, goal: hGoal },
    GROUPS: GROUPS, GROUP_SLUGS: GROUP_SLUGS };

  if (typeof module !== 'undefined' && module.exports){ module.exports = calc; return; }
  if (typeof window === 'undefined') return;

  /* ===================== arayüz ===================== */
  var H = function(){ return window.SporPanoHost || null; };
  var view = { open: false, sec: 'kuvvet', range: 28, muscle: null, lift: null, volMode: 'kg', info: false, goalEdit: false, scroll: {} };
  var model = null, modelSig = null;
  var charts = {};
  var reduceMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  function muscleOfHost(name){ var h = H(); return h && h.muscleOf ? h.muscleOf(name) : null; }
  function getModel(){
    var h = H(); if (!h) return null;
    var tk = keyOf(new Date());
    if (!model || modelSig !== tk) { model = compute(h.state(), { today: new Date(), muscleOf: muscleOfHost }); modelSig = tk; }
    return model;
  }
  function labelOf(t){ var h = H(); return h && h.typeLabel ? h.typeLabel(t) : t; }
  function cardioLabelOf(t){ var h = H(); return h && h.cardioLabel ? h.cardioLabel(t) : t; }

  var IC = {
    back: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 5l-7 7 7 7" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>',
    info: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9" fill="none" stroke="currentColor" stroke-width="1.7"/><path d="M12 11v5.5M12 7.6v.1" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>',
    arrow: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 6l6 6-6 6" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>',
    kuvvet: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6.5 7v10M17.5 7v10M3.5 9.5v5M20.5 9.5v5M6.5 12h11" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>',
    yuk: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 17l5-6 4 3 5-7 4 4" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>',
    plan: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="4" y="5" width="16" height="15" rx="3" fill="none" stroke="currentColor" stroke-width="1.8"/><path d="M4 10h16M9 3v4M15 3v4" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>',
    chart: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 20V10M10 20V4M16 20v-7M21 20H3" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>'
  };
  var SECS = [{ k: 'kuvvet', l: 'Kuvvet' }, { k: 'yuk', l: 'Yük' }, { k: 'plan', l: 'Plan' }];

  function sentence(h, cls){
    if (!h) return '';
    return '<p class="' + (cls || 'pn-sent') + '"><b>' + esc(h.lead) + '</b>' + (h.rest ? ' <span>' + esc(h.rest) + '</span>' : '') + '</p>';
  }
  function metaLine(arr){ return arr && arr.length ? '<p class="pn-meta">' + arr.map(esc).join('<i aria-hidden="true">·</i>') + '</p>' : ''; }
  function card(id, title, right, body, cls){
    return '<section class="pn-card ' + (cls || '') + '" id="pn-' + id + '" aria-labelledby="pn-' + id + '-t"><div class="pn-card-head"><h3 id="pn-' + id + '-t">' + esc(title) + '</h3>' + (right || '') + '</div>' + body + '</section>';
  }
  function seg(name, opts, cur, label){
    return '<div class="pn-seg" role="radiogroup" aria-label="' + esc(label) + '">' + opts.map(function(o){
      return '<button type="button" role="radio" aria-checked="' + (o[0] === cur) + '" class="' + (o[0] === cur ? 'is-on' : '') + '" data-pn="' + name + '" data-v="' + o[0] + '">' + esc(o[1]) + '</button>';
    }).join('') + '</div>';
  }
  function big(n, unit, sub){ return '<div class="pn-big"><b class="num">' + n + '</b>' + (unit ? '<span>' + esc(unit) + '</span>' : '') + (sub ? '<em>' + esc(sub) + '</em>' : '') + '</div>'; }
  function foot(t){ return '<p class="pn-foot">' + t + '</p>'; }
  function emptyBox(text, btn){ return '<div class="pn-empty"><p>' + esc(text) + '</p>' + (btn || '') + '</div>'; }

  /* ---------- vücut ısı haritası ---------- */
  function bodySvg(side, ms){
    var map = window.BODY_MAP && window.BODY_MAP[side];
    if (!map) return '';
    var lvlBySlug = {}, grpBySlug = {};
    GROUPS.forEach(function(g){ (GROUP_SLUGS[g] || []).forEach(function(p){ if (p[0] !== side) return; var lv = heatLevel(ms.perWeek(g)); if (!(p[1] in lvlBySlug) || lv > lvlBySlug[p[1]]){ lvlBySlug[p[1]] = lv; grpBySlug[p[1]] = g; } }); });
    var label = (side === 'front' ? 'Vücudun önü' : 'Vücudun arkası') + ', kas başına set ısı haritası';
    /* uygulamanın metal vücut görseli varsa (body-real.js) onu kullan, kaslar set sayısına göre parlar */
    if (window.BodyReal && window.BodyReal.render){
      var LV = [0, 0.3, 0.55, 0.8, 1], levels = {};
      Object.keys(lvlBySlug).forEach(function(sl){ if (lvlBySlug[sl]) levels[sl] = LV[lvlBySlug[sl]]; });
      return window.BodyReal.render(side, { levels: levels, label: label, cls: 'pn-br', attrs: function(sl){
        var g = grpBySlug[sl]; return g ? ' data-g="' + esc(g) + '" data-lv="' + (lvlBySlug[sl] || 0) + '"' + (view.muscle === g ? ' data-sel="1"' : '') : '';
      } });
    }
    var out = '';
    Object.keys(map.parts).forEach(function(slug){
      var g = grpBySlug[slug], skin = SKIN[slug];
      var cls = skin ? 'pn-skin' : 'pn-mus pn-lv' + (lvlBySlug[slug] || 0) + (g && view.muscle === g ? ' is-sel' : '');
      map.parts[slug].forEach(function(d){ out += '<path d="' + d + '" class="' + cls + '"' + (g ? ' data-g="' + esc(g) + '" data-lv="' + (lvlBySlug[slug] || 0) + '"' + (view.muscle === g ? ' data-sel="1"' : '') : '') + '/>'; });
    });
    return '<svg viewBox="' + map.viewBox + '" class="pn-body-svg" role="img" aria-label="' + label + '"><path d="' + map.outline + '" class="pn-sil"/>' + out + '</svg>';
  }
  function muscleCard(M){
    var ms = view.range === 7 ? M.m7 : M.m28;
    var right = seg('range', [[7, '7 gün'], [28, '28 gün']], view.range, 'Zaman aralığı');
    var body = '<p class="pn-sent pn-sent-sm">' + esc(hLeast(ms) || 'Set kaydettikçe kaslar renklenir; bir kasa dokununca setlerini görürsün.') + '</p>';
    body += big(nf(ms.totalSets), 'set', view.range === 7 ? 'son 7 gün' : 'son 28 gün');
    body += '<div class="pn-bodies" data-pn-body>' + '<figure>' + bodySvg('front', ms) + '<figcaption>Ön</figcaption></figure><figure>' + bodySvg('back', ms) + '<figcaption>Arka</figcaption></figure><div class="pn-tip" hidden></div></div>';
    body += '<div class="pn-legend" aria-label="Renk anahtarı, haftalık set"><span>haftada</span>' + ['0', '1–4', '5–9', '10–20', '20+'].map(function(t, i){ return '<span><i class="pn-lv' + i + '"></i>' + t + '</span>'; }).join('') + '</div>';
    var max = Math.max.apply(null, MAJOR.map(function(g){ return ms.perWeek(g); }).concat([20]));
    var rows = MAJOR.slice().sort(function(a, b){ return ms.groups[b].sets - ms.groups[a].sets || MAJOR.indexOf(a) - MAJOR.indexOf(b); });
    body += '<div class="pn-mlist" role="list">' + rows.map(function(g){
      var pw = ms.perWeek(g), on = view.muscle === g;
      var row = '<button type="button" role="listitem" class="pn-mrow' + (on ? ' is-on' : '') + '" data-pn="muscle" data-v="' + esc(g) + '" aria-expanded="' + on + '">' +
        '<span class="pn-mname">' + esc(g) + '</span><span class="pn-mbar"><i class="pn-band" style="left:' + (10 / max * 100) + '%;width:' + (10 / max * 100) + '%"></i><i class="pn-lv' + heatLevel(pw) + '" style="width:' + Math.min(100, pw / max * 100) + '%"></i></span>' +
        '<span class="pn-mval num">' + nf(ms.groups[g].sets, 1) + '<em>set</em></span></button>';
      if (on){
        var ex = Object.keys(ms.groups[g].ex).map(function(n){ return { n: n, s: ms.groups[g].ex[n].sets, last: ms.groups[g].ex[n].last }; }).sort(function(a, b){ return b.s - a.s; });
        row += '<div class="pn-mdetail">' + (ex.length ? ex.map(function(x){ return '<div><span>' + esc(x.n) + '</span><b class="num">' + nf(x.s, 1) + ' set</b><em>son ' + shortDate(parseKey(x.last)) + '</em></div>'; }).join('') : '<p>Bu aralıkta bu kası çalıştıran set yok.</p>') + '</div>';
      }
      return row;
    }).join('') + '</div>';
    body += foot('Kaydettiğin her set sayılır: ana kas 1, yardımcı kas yarım set. 28 günde haftalık ortalama alınır. Yeşil bant 10–20 set; araştırmalar kas başına haftada 10 ve üstü setin daha çok gelişim sağladığını gösteriyor.');
    return card('kas', 'Kas yükü', right, body, 'pn-c-kas');
  }

  function strengthCard(M){
    var list = M.strength.filter(function(x){ return x.sessions.length >= 1 && x.current > 0; });
    if (!list.length) return card('guc', 'Güç gelişimi', '', sentence(hStrength(null), 'pn-sent pn-sent-sm') + emptyBox('Ağırlıklı setler girdikçe her hareket için tahmini 1RM çizgisi çıkar.', '<button type="button" class="pn-btn" data-pn="go" data-v="workout">Antrenmana git</button>'), 'pn-c-guc');
    var cur = list.filter(function(x){ return x.name === view.lift; })[0] || list[0];
    view.lift = cur.name;
    var top = list.slice(0, 4);
    if (top.indexOf(cur) < 0) top[3] = cur;
    var right = '';
    var chips = '<div class="pn-chips" role="radiogroup" aria-label="Hareket seç">' + top.map(function(x){ return '<button type="button" role="radio" aria-checked="' + (x === cur) + '" class="' + (x === cur ? 'is-on' : '') + '" data-pn="lift" data-v="' + esc(x.name) + '">' + esc(x.name) + '</button>'; }).join('') +
      (list.length > 4 ? '<label class="pn-more"><span class="pn-vh">Diğer hareketler</span><select data-pn-select="lift"><option value="">Diğer…</option>' + list.slice(4).map(function(x){ return '<option' + (x === cur ? ' selected' : '') + '>' + esc(x.name) + '</option>'; }).join('') + '</select></label>' : '') + '</div>';
    var h = hStrength(cur);
    var b = cur.sessions[cur.sessions.length - 1];
    var body = chips + sentence(h, 'pn-sent pn-sent-sm') + big(nf(cur.current, 1), 'kg', 'tahmini 1RM · son seans ' + nf(b.best.w, 1) + ' kg × ' + b.best.r);
    body += cur.sessions.length > 1 ? '<div class="pn-chart" data-chart="strength" tabindex="0" role="img" aria-label="' + esc(cur.name + ' tahmini 1RM eğrisi, ' + cur.sessions.length + ' seans') + '"></div>' : emptyBox('Çizgi için bu hareketi en az iki seans kaydet.');
    body += '<div class="pn-key"><span><i class="pn-k-line"></i>tahmini 1RM</span><span><i class="pn-k-pr"></i>rekor</span></div>';
    body += foot('Tahmindir: Epley formülü, ağırlık × (1 + tekrar / 30); 12 tekrarın üstü 12 sayılır. Seans başına en iyi set alınır.');
    return card('guc', 'Güç gelişimi', right, body, 'pn-c-guc');
  }

  function volumeCard(M){
    var h = hVolume(M.volume), cur = M.volume[M.volume.length - 1];
    var right = seg('vol', [['kg', 'kg'], ['set', 'Set']], view.volMode, 'Birim');
    var body = sentence(h, 'pn-sent pn-sent-sm');
    if (!M.volume.some(function(w){ return w.kg > 0 || w.sets > 0; })) return card('hacim', 'Haftalık hacim', '', body + emptyBox('Her hafta kaldırdığın toplam (ağırlık × tekrar) burada çubuk olur.'), 'pn-c-hacim');
    var bw = cur.sets ? cur : M.volume[M.volume.length - 2], bl = cur.sets ? 'bu hafta, sürüyor' : 'geçen hafta';
    body += view.volMode === 'kg' ? big(nf(bw.kg), 'kg', bl) : big(nf(bw.sets), 'set', bl);
    body += '<div class="pn-chart" data-chart="volume" tabindex="0" role="img" aria-label="Son 12 haftanın haftalık hacmi"></div>';
    body += foot('Hacim = ağırlık × tekrar toplamı. Vücut ağırlığıyla yapılan setler kg\'a girmez, set sayısına girer. Soluk çubuk içinde bulunduğun hafta.');
    return card('hacim', 'Haftalık hacim', right, body, 'pn-c-hacim');
  }

  function loadCard(M){
    var L = M.load, h = hLoad(L);
    var right = '<button type="button" class="pn-q" data-pn="info" aria-expanded="' + view.info + '" aria-controls="pn-load-info" aria-label="Bu nasıl hesaplanıyor?">' + IC.info + '</button>';
    var body = sentence(hForm(L) || h, 'pn-sent pn-sent-sm');
    if (!L.any) return card('yuk', 'Yük ve form', right, body + emptyBox('Kayıt geldikçe kondisyon ve yorgunluk çizgileri burada çıkar.') + infoBox(), 'pn-c-yuk');
    var st = { low: 'sakin', ok: 'dengeli', high: 'artışta', spike: 'ani artış', none: '–' }[L.status];
    body += '<div class="pn-stats">' +
      '<div><b class="num">' + (L.ratio != null && L.reliable ? nf(L.ratio, 2) : '–') + '</b><span>yük oranı</span><em class="pn-st-' + L.status + '">' + (L.reliable ? st : 'erken') + '</em></div>' +
      '<div><b class="num">' + nf(L.chronic) + '</b><span><i class="pn-k-c"></i>kondisyon</span><em>28 gün ort.</em></div>' +
      '<div><b class="num">' + nf(L.acute) + '</b><span><i class="pn-k-a"></i>yorgunluk</span><em>7 gün ort.</em></div>' +
      '<div><b class="num">' + signed(Math.round(L.form)) + '</b><span>form</span><em>' + (L.form >= 0 ? 'dinç' : L.form < -0.2 * L.chronic ? 'yorgun' : 'yüklü') + '</em></div></div>';
    body += '<div class="pn-chart pn-chart-tall" data-chart="load" tabindex="0" role="img" aria-label="Son 12 haftanın kondisyon ve yorgunluk çizgisi"></div>';
    body += infoBox();
    body += foot('Tahmini değerlerdir, birimsizdir; nabız ölçümü değil, kayıtlarından hesaplanır.');
    return card('yuk', 'Yük ve form', right, body, 'pn-c-yuk');
  }
  function infoBox(){
    return '<div class="pn-info" id="pn-load-info"' + (view.info ? '' : ' hidden') + '><p><b>Günlük yük</b>: her kuvvet seti 15 puan (yaklaşık 2,5 dakika × orta-zor efor). Kardiyo: dakika × efor; efor Hafif 4, Orta 6, Zorlu 8, seçilmediyse türüne göre (yürüyüş 3, koşu 7…).</p>' +
      '<p><b>Kondisyon</b> son 28 günün, <b>yorgunluk</b> son 7 günün günlük ortalaması. <b>Form</b> = kondisyon − yorgunluk: artıysa dinçsin, eksiyse yük birikmiş.</p>' +
      '<p><b>Yük oranı</b> yorgunluk ÷ kondisyon. 0,8–1,3 arası genelde güvenli bölge sayılır; 1,5\'in üstü ani artıştır. Sakatlık riski hakkında kesin bir şey söylemez, sadece bir uyarı ışığıdır.</p></div>';
  }

  var CARDIO_COLORS = ['--c-orange-deep', '--c-blue', '--c-green', '--steps', '--c-plum', '--c-sand'];
  function cardioCard(M){
    var K = M.cardio, h = hCardio(K, cardioLabelOf);
    var body = sentence(h, 'pn-sent pn-sent-sm');
    if (!K.total) return card('kardiyo', 'Kardiyo dağılımı', '', body + emptyBox('Kardiyo ekledikçe türlere göre dağılım ve haftalık dakikalar çıkar.', '<button type="button" class="pn-btn" data-pn="go" data-v="cardio">Kardiyo ekle</button>'), 'pn-c-kardiyo');
    var types = K.types.slice(0, 5);
    if (K.types.length > 5) types.push({ type: '__other', min: K.types.slice(5).reduce(function(t, x){ return t + x.min; }, 0) });
    var R = 54, C = 2 * Math.PI * R, acc = 0;
    var arcs = types.map(function(t, i){
      var frac = t.min / K.total, len = frac * C, gap = types.length > 1 ? Math.min(3, len * 0.3) : 0;
      var col = t.type === '__other' ? '--rest' : CARDIO_COLORS[i % CARDIO_COLORS.length];
      var s = '<circle r="' + R + '" cx="70" cy="70" fill="none" stroke="var(' + col + ')" stroke-width="16" stroke-dasharray="' + Math.max(0.01, len - gap).toFixed(2) + ' ' + (C).toFixed(2) + '" stroke-dashoffset="' + (-acc).toFixed(2) + '" transform="rotate(-90 70 70)"><title>' + esc((t.type === '__other' ? 'Diğer' : cardioLabelOf(t.type)) + ': ' + nf(t.min) + ' dk') + '</title></circle>';
      acc += len; t.col = col; return s;
    }).join('');
    body += '<div class="pn-donut"><svg viewBox="0 0 140 140" role="img" aria-label="Son 90 günde kardiyo türlerine göre dağılım">' + arcs + '<text x="70" y="68" text-anchor="middle" class="pn-donut-n">' + nf(K.total) + '</text><text x="70" y="86" text-anchor="middle" class="pn-donut-u">dk, 90 gün</text></svg>' +
      '<ul>' + types.map(function(t){ return '<li><i style="background:var(' + t.col + ')"></i><span>' + esc(t.type === '__other' ? 'Diğer' : cardioLabelOf(t.type)) + '</span><b class="num">' + nf(t.min) + ' dk</b><em>%' + nf(t.min / K.total * 100) + '</em></li>'; }).join('') + '</ul></div>';
    body += '<h4 class="pn-sub">Haftalık dakika</h4><div class="pn-chart" data-chart="cardio" tabindex="0" role="img" aria-label="Son 12 haftanın kardiyo dakikaları"></div>';
    body += foot((K.goal ? 'Kesikli çizgi haftalık hedefin (' + nf(K.goal) + ' dk). ' : '') + 'Kaynak: kayıtların' + (K.imported ? ' ve Apple Sağlık\'tan gelen antrenmanlar' : '') + '.');
    return card('kardiyo', 'Kardiyo dağılımı', '', body, 'pn-c-kardiyo');
  }

  function consCard(M){
    var C = M.cons;
    var body = sentence(hStreak(C), 'pn-sent pn-sent-sm');
    body += big(C.done + '<small> / ' + C.planned + '</small>', '', MONTHS[C.month].toLocaleLowerCase('tr') + ' ayında planlı antrenman');
    var first = (C.cells[0].d.getDay() + 6) % 7;
    var lbl = { done: 'yapıldı', missed: 'kaçtı', planned: 'planlı', rest: 'dinlenme', extra: 'ek antrenman' };
    body += '<div class="pn-cal" role="grid" aria-label="' + MONTHS[C.month] + ' takvimi">' + ['Pzt', 'Sal', 'Çar', 'Per', 'Cum', 'Cmt', 'Paz'].map(function(w){ return '<span class="pn-cal-wd" aria-hidden="true">' + w + '</span>'; }).join('') +
      new Array(first + 1).join('<span class="pn-cal-pad"></span>') +
      C.cells.map(function(c){
        var t = c.type !== 'rest' ? labelOf(c.type) : '';
        return '<span class="pn-cal-d is-' + c.st + (c.today ? ' is-today' : '') + '" role="gridcell" style="--tc:var(--' + (c.type !== 'rest' ? c.type : 'rest') + ', var(--text))" aria-label="' + esc(c.d.getDate() + ' ' + MONTHS[C.month] + ', ' + (t ? t + ', ' : '') + lbl[c.st]) + '" title="' + esc((t ? t + ' · ' : '') + lbl[c.st]) + '"><b>' + c.d.getDate() + '</b><i></i></span>';
      }).join('') + '</div>';
    body += '<div class="pn-key"><span><i class="pn-k-done"></i>yapıldı</span><span><i class="pn-k-miss"></i>kaçtı</span><span><i class="pn-k-plan"></i>planlı</span><span><i class="pn-k-extra"></i>ek</span></div>';
    body += '<h4 class="pn-sub">Son 12 hafta <span>' + (C.streak ? C.streak + ' haftadır hedefte' : 'hedef: haftada ' + C.goal) + '</span></h4>';
    var max = Math.max(C.goal, Math.max.apply(null, C.weeks.map(function(w){ return w.done; })));
    body += '<div class="pn-weeks" role="list">' + C.weeks.map(function(w){
      return '<div role="listitem" class="pn-wk' + (w.met ? ' is-met' : '') + (w.current ? ' is-cur' : '') + '" aria-label="' + esc(shortDate(w.start) + ' haftası: ' + w.done + ' / ' + w.goal + ' antrenman') + '" title="' + esc(shortDate(w.start) + ': ' + w.done + ' / ' + w.goal) + '">' +
        '<span class="pn-wk-bar"><i style="height:' + (w.done / max * 100) + '%"></i><u style="bottom:' + (w.goal / max * 100) + '%"></u></span><b class="num">' + w.done + '</b></div>';
    }).join('') + '</div>';
    body += foot('Bir gün, en az bir set girildiyse ya da saatten kuvvet antrenmanı geldiyse yapılmış sayılır. Bugün henüz yapılmadıysa kaçmış sayılmaz.');
    return card('tutarlilik', 'Tutarlılık', '', body, 'pn-c-tut');
  }

  function nextCard(M){
    var n = M.next, h = hNext(n, labelOf);
    var body = sentence(h, 'pn-sent pn-sent-sm');
    if (!n) return card('sirada', 'Sıradaki antrenman', '', body + emptyBox('Haftalık programın yok gibi görünüyor.', '<button type="button" class="pn-btn" data-pn="go" data-v="agenda">Plana git</button>'), 'pn-c-next');
    body += '<div class="pn-next-head" style="--tc:var(--' + n.type + ', var(--text))"><i></i><b>' + esc(labelOf(n.type)) + '</b><span>' + esc(capFirst(whenText(n))) + (n.inDays > 1 ? '' : ', ' + WD[n.date.getDay()]) + '</span></div>';
    if (n.items.length) body += '<ol class="pn-next">' + n.items.map(function(x){
      var plan = x.sets + ' × ' + (x.repMin && x.repMax && x.repMin !== x.repMax ? x.repMin + '–' + x.repMax : (x.repMax || x.repMin || '?'));
      var tgt = x.target ? '<b class="num">' + nf(x.target.w, 1) + ' kg × ' + x.target.r + '</b>' + (x.target.up ? '<em class="is-up">ağırlığı artır</em>' : '<em>son: ' + nf(x.last.w, 1) + ' × ' + x.last.r + '</em>') : '<b class="pn-dim">ilk kez</b>';
      return '<li><span class="pn-next-n">' + esc(x.name) + '<small>' + plan + '</small></span><span class="pn-next-t">' + tgt + '</span></li>';
    }).join('') + '</ol>';
    body += '<button type="button" class="pn-btn pn-btn-block" data-pn="goday" data-v="' + n.key + '">' + (n.inDays === 0 ? 'Antrenmana başla' : 'O güne git') + IC.arrow + '</button>';
    body += foot('Hedef: son seanstaki en iyi setinin bir tekrar fazlası; tekrar üst sınırına ulaştıysan +2,5 kg.');
    return card('sirada', 'Sıradaki antrenman', '', body, 'pn-c-next');
  }

  function goalCard(M){
    var G = M.goal, h = hGoal(G);
    var right = G && !view.goalEdit ? '<button type="button" class="pn-link" data-pn="goaledit">Düzenle</button>' : '';
    var body = sentence(h, 'pn-sent pn-sent-sm');
    if (!G || view.goalEdit){
      var tomorrow = keyOf(addDays(new Date(), 1)), maxD = keyOf(addDays(new Date(), 3 * 365));
      body += '<form class="pn-goal-form" data-pn-form="goal" novalidate>' +
        '<label><span>Hedefin adı</span><input name="name" maxlength="60" placeholder="Örn. 10K koşusu" value="' + esc(G ? G.name : '') + '" autocomplete="off"></label>' +
        '<label><span>Tarih</span><input name="date" type="date" min="' + tomorrow + '" max="' + maxD + '" value="' + esc(G && !G.past ? G.key : '') + '" required></label>' +
        '<p class="pn-err" role="alert"></p><div class="pn-goal-btns"><button type="submit" class="pn-btn">Kaydet</button>' +
        (G ? '<button type="button" class="pn-link" data-pn="goaldel">Hedefi kaldır</button><button type="button" class="pn-link" data-pn="goalcancel">Vazgeç</button>' : '') + '</div></form>';
      return card('hedef', 'Hedef geri sayımı', right, body, 'pn-c-goal');
    }
    body += big(G.past ? '0' : nf(G.left), 'gün', G.date.getDate() + ' ' + MONTHS[G.date.getMonth()] + ' ' + G.date.getFullYear() + ', ' + WD[G.date.getDay()]);
    if (!G.past && G.weeks > 0){
      var n = Math.min(G.weeks, 52);
      body += '<div class="pn-dots" aria-label="' + G.weeks + ' hafta kaldı">' + new Array(n + 1).join('<i></i>') + (G.weeks > 52 ? '<span>+' + (G.weeks - 52) + '</span>' : '') + '</div><p class="pn-dots-l">her nokta kalan bir hafta</p>';
    }
    if (G.pct != null && !G.past) body += '<div class="pn-prog" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="' + Math.round(G.pct * 100) + '" aria-label="Yolun yüzde kaçı geçti"><i style="width:' + (G.pct * 100).toFixed(1) + '%"></i></div>';
    return card('hedef', 'Hedef geri sayımı', right, body, 'pn-c-goal');
  }

  function sectionHtml(M){
    var lede, cards;
    if (view.sec === 'kuvvet'){ var ms = view.range === 7 ? M.m7 : M.m28; lede = { h: hMuscle(ms) }; cards = muscleCard(M) + strengthCard(M) + volumeCard(M); }
    else if (view.sec === 'yuk'){ lede = { h: hLoad(M.load) }; cards = loadCard(M) + cardioCard(M); }
    else { lede = { h: hCons(M.cons) }; cards = consCard(M) + nextCard(M) + goalCard(M); }
    var d = M.today;
    return '<header class="pn-lede"><p class="pn-date">' + d.getDate() + ' ' + MONTHS[d.getMonth()] + ' ' + d.getFullYear() + ', ' + WD[d.getDay()] + '</p>' +
      sentence(lede.h, 'pn-h1') + metaLine(lede.h.meta) + '</header><div class="pn-grid pn-grid-' + view.sec + '">' + cards + '</div>';
  }

  function shellHtml(){
    var M = getModel();
    if (!M) return '';
    return '<div class="pn-top"><button type="button" class="pn-iconbtn" data-pn="close" aria-label="Panoyu kapat">' + IC.back + '</button>' +
      '<div class="pn-title"><span>Sporcu panosu</span><small>kayıtlarından, son 12 ay</small></div></div>' +
      '<main class="pn-main" id="pn-main">' + sectionHtml(M) + '</main>' +
      '<nav class="pn-dock" role="tablist" aria-label="Pano bölümleri">' + SECS.map(function(s){
        return '<button type="button" role="tab" aria-selected="' + (view.sec === s.k) + '" class="' + (view.sec === s.k ? 'is-on' : '') + '" data-pn="sec" data-v="' + s.k + '">' + IC[s.k] + '<span>' + s.l + '</span></button>';
      }).join('') + '</nav>';
  }

  /* ---------- SVG grafikler (gerçek piksel genişliğinde çizilir) ---------- */
  function niceStep(span, n){ var raw = span / Math.max(1, n), p = Math.pow(10, Math.floor(Math.log10(raw))), f = raw / p; return (f < 1.5 ? 1 : f < 3 ? 2 : f < 7 ? 5 : 10) * p; }
  function yScale(lo, hi, ticks, zero){
    if (zero) lo = 0;
    if (hi <= lo) hi = lo + 1;
    var step = niceStep(hi - lo, ticks), a = Math.floor(lo / step) * step, b = Math.ceil(hi / step) * step;
    var out = []; for (var v = a; v <= b + step / 2; v += step) out.push(Math.round(v * 1000) / 1000);
    return { lo: a, hi: b, ticks: out };
  }
  function axisY(w, padL, padR, y, ys, unit){
    return ys.ticks.map(function(t, i){ var yy = y(t).toFixed(1); return '<line x1="' + padL + '" x2="' + (w - padR) + '" y1="' + yy + '" y2="' + yy + '" class="pn-gl"/>' + '<text x="' + (padL - 6) + '" y="' + yy + '" dy="0.35em" text-anchor="end" class="pn-ax">' + nf(t) + (i === ys.ticks.length - 1 && unit ? ' ' + unit : '') + '</text>'; }).join('');
  }
  function drawStrength(el, w){
    var x = getModel().strength.filter(function(s){ return s.name === view.lift; })[0];
    if (!x || x.sessions.length < 2) return;
    var h = 190, pL = 52, pR = 14, pT = 12, pB = 26;
    var pts = x.sessions, t0 = parseKey(pts[0].key).getTime(), t1 = parseKey(pts[pts.length - 1].key).getTime();
    if (t1 === t0) t1 = t0 + DAY;
    var vals = pts.map(function(p){ return p.e1rm; }), ys = yScale(Math.min.apply(null, vals) * 0.96, Math.max.apply(null, vals) * 1.02, 4, false);
    var X = function(t){ return pL + (t - t0) / (t1 - t0) * (w - pL - pR); }, Y = function(v){ return pT + (1 - (v - ys.lo) / (ys.hi - ys.lo)) * (h - pT - pB); };
    var xs = pts.map(function(p){ return X(parseKey(p.key).getTime()); }), yv = pts.map(function(p){ return Y(p.e1rm); });
    var path = xs.map(function(xx, i){ return (i ? 'L' : 'M') + xx.toFixed(1) + ' ' + yv[i].toFixed(1); }).join('');
    var svg = axisY(w, pL, pR, Y, ys, 'kg') + timeAxis(t0, t1, X, h - pB + 16, w) +
      '<path d="' + path + '" class="pn-line pn-c1"/>' +
      pts.map(function(p, i){ return p.pr ? '<circle cx="' + xs[i].toFixed(1) + '" cy="' + yv[i].toFixed(1) + '" r="3.5" class="pn-pr"/>' : ''; }).join('');
    mount(el, w, h, svg, xs, [{ ys: yv, cls: 'pn-c1' }], pT, h - pB, pts.map(function(p){
      return '<b>' + nf(p.e1rm, 1) + ' kg</b>' + (p.pr ? ' <span class="pn-tip-pr">rekor</span>' : '') + '<br>' + esc(shortDate(parseKey(p.key))) + ' · ' + nf(p.best.w, 1) + ' kg × ' + p.best.r;
    }));
  }
  function timeAxis(t0, t1, X, y, w){
    var out = '', d = new Date(t0), spanDays = (t1 - t0) / DAY;
    var step = spanDays > 200 ? 2 : 1, cur = new Date(d.getFullYear(), d.getMonth() + 1, 1), lastX = -99;
    if (spanDays < 45){
      var n = Math.max(2, Math.min(4, Math.floor(w / 90)));
      for (var i = 0; i <= n; i++){ var tt = t0 + (t1 - t0) * i / n, xx = X(tt); out += '<text x="' + xx.toFixed(1) + '" y="' + y + '" text-anchor="' + (i === 0 ? 'start' : i === n ? 'end' : 'middle') + '" class="pn-ax">' + shortDate(new Date(tt)) + '</text>'; }
      return out;
    }
    while (cur.getTime() <= t1){
      var x2 = X(cur.getTime());
      if (x2 - lastX > 44 && x2 < w - 16){ out += '<text x="' + x2.toFixed(1) + '" y="' + y + '" text-anchor="middle" class="pn-ax">' + MONTHS[cur.getMonth()].slice(0, 3) + '</text>'; lastX = x2; }
      cur = new Date(cur.getFullYear(), cur.getMonth() + step, 1);
    }
    return out;
  }
  function drawBars(el, w, bars, valueOf, unit, tipOf, goal){
    var h = 168, pL = 52, pR = 8, pT = 10, pB = 24, n = bars.length;
    var max = Math.max.apply(null, bars.map(valueOf).concat([goal || 0, 1]));
    var ys = yScale(0, max, 3, true), Y = function(v){ return pT + (1 - v / ys.hi) * (h - pT - pB); };
    var bw = (w - pL - pR) / n, gap = Math.max(3, bw * 0.28), xs = [];
    var svg = axisY(w, pL, pR, Y, ys, unit);
    bars.forEach(function(b, i){
      var v = valueOf(b), x0 = pL + i * bw + gap / 2, ww = bw - gap, y0 = Y(v), hh = Math.max(0, h - pB - y0);
      xs.push(x0 + ww / 2);
      if (v > 0) svg += '<path d="' + roundTop(x0, y0, ww, hh, Math.min(3, ww / 2)) + '" class="pn-bar' + (b.partial ? ' is-partial' : '') + '"/>';
      if (i % Math.ceil(n / Math.max(3, Math.floor(w / 64))) === (n - 1) % Math.ceil(n / Math.max(3, Math.floor(w / 64)))) svg += '<text x="' + (x0 + ww / 2).toFixed(1) + '" y="' + (h - pB + 16) + '" text-anchor="middle" class="pn-ax">' + (b.partial ? 'bu hf.' : shortDate(b.start)) + '</text>';
    });
    if (goal) svg += '<line x1="' + pL + '" x2="' + (w - pR) + '" y1="' + Y(goal).toFixed(1) + '" y2="' + Y(goal).toFixed(1) + '" class="pn-goal-line"/>';
    mount(el, w, h, svg, xs, null, pT, h - pB, bars.map(tipOf));
  }
  function roundTop(x, y, w, h, r){ if (h < r) r = h; return 'M' + x.toFixed(1) + ' ' + (y + h).toFixed(1) + 'V' + (y + r).toFixed(1) + 'Q' + x.toFixed(1) + ' ' + y.toFixed(1) + ' ' + (x + r).toFixed(1) + ' ' + y.toFixed(1) + 'H' + (x + w - r).toFixed(1) + 'Q' + (x + w).toFixed(1) + ' ' + y.toFixed(1) + ' ' + (x + w).toFixed(1) + ' ' + (y + r).toFixed(1) + 'V' + (y + h).toFixed(1) + 'Z'; }
  function drawLoad(el, w){
    var S = getModel().load.series, h = 210, pL = 40, pR = 10, pT = 12, pB = 26;
    var max = Math.max.apply(null, S.map(function(s){ return Math.max(s.acute, s.chronic); }).concat([1]));
    var ys = yScale(0, max, 4, true), n = S.length;
    var X = function(i){ return pL + i / (n - 1) * (w - pL - pR); }, Y = function(v){ return pT + (1 - v / ys.hi) * (h - pT - pB); };
    var xs = S.map(function(s, i){ return X(i); });
    var ya = S.map(function(s){ return Y(s.acute); }), yc = S.map(function(s){ return Y(s.chronic); });
    var p = function(arr){ return arr.map(function(y, i){ return (i ? 'L' : 'M') + xs[i].toFixed(1) + ' ' + y.toFixed(1); }).join(''); };
    var lmax = Math.max.apply(null, S.map(function(s){ return s.load; }).concat([1]));
    var ticks = S.map(function(s, i){ if (!s.load) return ''; var hh = s.load / lmax * 26; return '<line x1="' + xs[i].toFixed(1) + '" x2="' + xs[i].toFixed(1) + '" y1="' + (h - pB).toFixed(1) + '" y2="' + (h - pB - hh).toFixed(1) + '" class="pn-tick"/>'; }).join('');
    var svg = axisY(w, pL, pR, Y, ys, '') + ticks + timeAxis(S[0].d.getTime(), S[n - 1].d.getTime(), function(t){ return X((t - S[0].d.getTime()) / ((S[n - 1].d.getTime() - S[0].d.getTime()) || 1) * (n - 1)); }, h - pB + 16, w) +
      '<path d="' + p(yc) + '" class="pn-line pn-c2"/><path d="' + p(ya) + '" class="pn-line pn-c1"/>';
    mount(el, w, h, svg, xs, [{ ys: yc, cls: 'pn-c2' }, { ys: ya, cls: 'pn-c1' }], pT, h - pB, S.map(function(s){
      return '<b>' + esc(shortDate(s.d)) + '</b><br><i class="pn-k-c"></i>kondisyon ' + nf(s.chronic) + '<br><i class="pn-k-a"></i>yorgunluk ' + nf(s.acute) + '<br>o günün yükü ' + nf(s.load);
    }));
  }
  function mount(el, w, h, inner, xs, series, top, bottom, tips){
    var dots = (series || []).map(function(s, i){ return '<circle r="4" class="pn-dot ' + s.cls + '" data-s="' + i + '" cx="-20" cy="-20"/>'; }).join('');
    el.innerHTML = '<svg width="' + w + '" height="' + h + '" viewBox="0 0 ' + w + ' ' + h + '" aria-hidden="true">' + inner +
      '<line class="pn-rule" x1="-20" x2="-20" y1="' + top + '" y2="' + bottom + '"/>' + dots + '</svg><div class="pn-tip" hidden></div>';
    charts[el.getAttribute('data-chart')] = { el: el, xs: xs, series: series || [], tips: tips, sel: -1 };
  }
  function showPoint(c, i){
    if (!c || i < 0 || i >= c.xs.length) return hidePoint(c);
    c.sel = i;
    var svg = c.el.querySelector('svg'), rule = svg.querySelector('.pn-rule'), tip = c.el.querySelector('.pn-tip');
    rule.setAttribute('x1', c.xs[i]); rule.setAttribute('x2', c.xs[i]);
    c.series.forEach(function(s, k){ var d = svg.querySelector('.pn-dot[data-s="' + k + '"]'); d.setAttribute('cx', c.xs[i]); d.setAttribute('cy', s.ys[i]); });
    tip.innerHTML = c.tips[i]; tip.hidden = false; c.el.classList.add('is-pt');
    var w = c.el.clientWidth, tw = tip.offsetWidth;
    tip.style.left = Math.max(0, Math.min(w - tw, c.xs[i] - tw / 2)) + 'px';
  }
  function hidePoint(c){
    if (!c) return; c.sel = -1; c.el.classList.remove('is-pt');
    var rule = c.el.querySelector('.pn-rule'); if (rule){ rule.setAttribute('x1', -20); rule.setAttribute('x2', -20); }
    Array.prototype.forEach.call(c.el.querySelectorAll('.pn-dot'), function(d){ d.setAttribute('cx', -20); });
    var tip = c.el.querySelector('.pn-tip'); if (tip) tip.hidden = true;
  }
  function nearest(c, px){ var best = -1, bd = 1e9; c.xs.forEach(function(x, i){ var d = Math.abs(x - px); if (d < bd){ bd = d; best = i; } }); return best; }
  function drawCharts(){
    var root = document.getElementById('pano'); if (!root) return;
    charts = {};
    Array.prototype.forEach.call(root.querySelectorAll('.pn-chart[data-chart]'), function(el){
      var w = Math.max(220, Math.floor(el.clientWidth)), k = el.getAttribute('data-chart'), M = getModel();
      if (k === 'strength') drawStrength(el, w);
      else if (k === 'load') drawLoad(el, w);
      else if (k === 'volume'){
        var kg = view.volMode === 'kg';
        drawBars(el, w, M.volume, function(b){ return kg ? b.kg : b.sets; }, kg ? 'kg' : 'set', function(b){
          return '<b>' + (kg ? nf(b.kg) + ' kg' : b.sets + ' set') + '</b><br>' + esc(shortDate(b.start)) + ' haftası' + (b.partial ? ' (sürüyor)' : '') + '<br>' + (kg ? b.sets + ' set' : nf(b.kg) + ' kg') + ', ' + b.sessions + ' gün';
        });
      } else if (k === 'cardio'){
        drawBars(el, w, M.cardio.weeks, function(b){ return b.min; }, 'dk', function(b){ return '<b>' + nf(b.min) + ' dk</b><br>' + esc(shortDate(b.start)) + ' haftası' + (b.partial ? ' (sürüyor)' : ''); }, M.cardio.goal);
      }
    });
  }

  /* ---------- açma, kapama, olaylar ---------- */
  function ensureRoot(){
    var el = document.getElementById('pano');
    if (!el){
      el = document.createElement('div'); el.id = 'pano'; el.className = 'pano'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true'); el.setAttribute('aria-label', 'Sporcu panosu');
      document.body.appendChild(el);
      el.addEventListener('click', onClick);
      el.addEventListener('change', onChange);
      el.addEventListener('submit', onSubmit);
      el.addEventListener('pointermove', onPointer);
      el.addEventListener('pointerdown', onPointer);
      el.addEventListener('pointerleave', function(e){
        if (e.pointerType !== 'mouse') return;
        var c = e.target.closest && e.target.closest('.pn-chart[data-chart]');
        if (c && e.target === c && document.activeElement !== c) hidePoint(charts[c.getAttribute('data-chart')]);
        if (e.target.closest && e.target.closest('[data-pn-body]') === e.target) hideBodyTip();
      }, true);
      el.addEventListener('keydown', onKey);
      el.addEventListener('focusout', function(e){ var c = e.target.closest && e.target.closest('.pn-chart'); if (c) hidePoint(charts[c.getAttribute('data-chart')]); });
    }
    return el;
  }
  function render(keepScroll){
    var el = ensureRoot(), main = document.getElementById('pn-main');
    var y = keepScroll && main ? el.scrollTop : 0;
    var focusSel = null, ae = document.activeElement;
    if (ae && el.contains(ae) && ae.getAttribute('data-pn')) focusSel = '[data-pn="' + ae.getAttribute('data-pn') + '"]' + (ae.getAttribute('data-v') ? '[data-v="' + String(ae.getAttribute('data-v')).replace(/"/g, '\\"') + '"]' : '');
    el.innerHTML = shellHtml();
    el.scrollTop = y;
    drawCharts();
    if (focusSel){ var f = el.querySelector(focusSel); if (f) f.focus({ preventScroll: true }); }
  }
  var lastFocus = null, pushed = false;
  function open(sec){
    if (!H()) return;
    model = null;
    if (sec) view.sec = sec;
    view.open = true; lastFocus = document.activeElement;
    var el = ensureRoot();
    document.documentElement.classList.add('pano-open');
    el.hidden = false;
    render(false);
    el.classList.toggle('is-anim', !reduceMotion);
    var b = el.querySelector('[data-pn="close"]'); if (b) b.focus({ preventScroll: true });
    try { history.pushState({ pano: 1 }, ''); pushed = true; } catch(e){ pushed = false; }
  }
  function close(fromPop){
    if (!view.open) return;
    view.open = false; view.goalEdit = false;
    var el = document.getElementById('pano');
    if (el){ el.hidden = true; el.innerHTML = ''; }
    document.documentElement.classList.remove('pano-open');
    charts = {};
    if (!fromPop && pushed){ pushed = false; try { if (history.state && history.state.pano) history.back(); } catch(e){} }
    pushed = fromPop ? false : pushed;
    if (lastFocus && lastFocus.focus && document.contains(lastFocus)) try { lastFocus.focus({ preventScroll: true }); } catch(e2){}
  }
  window.addEventListener('popstate', function(){ if (view.open) close(true); });
  document.addEventListener('keydown', function(e){ if (e.key === 'Escape' && view.open){ e.stopPropagation(); close(false); } }, true);
  var rz = null;
  window.addEventListener('resize', function(){ if (!view.open) return; clearTimeout(rz); rz = setTimeout(drawCharts, 120); });

  function scrollToTop(){ var el = document.getElementById('pano'); if (el) el.scrollTop = 0; }
  function onClick(e){
    var b = e.target.closest('[data-pn]');
    if (!b){
      var mp = e.target.closest('[data-pn-body] [data-g]');
      if (mp){ view.muscle = mp.getAttribute('data-g'); render(true); var row = document.querySelector('.pn-mrow.is-on'); if (row && row.scrollIntoView) row.scrollIntoView({ block: 'nearest', behavior: reduceMotion ? 'auto' : 'smooth' }); }
      return;
    }
    var a = b.getAttribute('data-pn'), v = b.getAttribute('data-v'), h = H();
    if (a === 'close'){ close(false); return; }
    if (a === 'sec'){ if (view.sec !== v){ view.sec = v; render(false); scrollToTop(); } return; }
    if (a === 'range'){ view.range = Number(v) === 7 ? 7 : 28; render(true); return; }
    if (a === 'muscle'){ view.muscle = view.muscle === v ? null : v; render(true); return; }
    if (a === 'lift'){ view.lift = v; render(true); return; }
    if (a === 'vol'){ view.volMode = v === 'set' ? 'set' : 'kg'; render(true); return; }
    if (a === 'info'){ view.info = !view.info; render(true); return; }
    if (a === 'goaledit'){ view.goalEdit = true; render(true); var inp = document.querySelector('.pn-goal-form input'); if (inp) inp.focus(); return; }
    if (a === 'goalcancel'){ view.goalEdit = false; render(true); return; }
    if (a === 'goaldel'){ var st = h.state(); st.settings = st.settings || {}; delete st.settings.panoGoal; h.save(); view.goalEdit = false; model = null; render(true); return; }
    if (a === 'go'){ close(false); if (h && h.goTab) h.goTab(v); return; }
    if (a === 'goday'){ close(false); if (h && h.goWorkout) h.goWorkout(v); return; }
  }
  function onChange(e){
    var s = e.target.getAttribute && e.target.getAttribute('data-pn-select');
    if (s === 'lift' && e.target.value){ view.lift = e.target.value; render(true); }
  }
  function onSubmit(e){
    var f = e.target; if (!f.getAttribute('data-pn-form')) return;
    e.preventDefault();
    var name = String(f.elements.name.value || '').trim().replace(/\s+/g, ' ').slice(0, 60), date = String(f.elements.date.value || '');
    var err = f.querySelector('.pn-err');
    var today = dayOnly(new Date());
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)){ err.textContent = 'Bir tarih seç.'; f.elements.date.focus(); return; }
    var dd = parseKey(date);
    if (dd <= today){ err.textContent = 'Tarih yarından sonra olmalı.'; f.elements.date.focus(); return; }
    if (diffDays(today, dd) > 3 * 366){ err.textContent = 'En fazla 3 yıl sonrası seçilebilir.'; f.elements.date.focus(); return; }
    var h = H(), st = h.state(); st.settings = st.settings || {};
    var prev = st.settings.panoGoal;
    st.settings.panoGoal = { name: name || 'Hedef', date: date, set: prev && prev.date === date && prev.set ? prev.set : keyOf(today) };
    h.save(); view.goalEdit = false; model = null; render(true);
  }
  function onPointer(e){
    var c = e.target.closest && e.target.closest('.pn-chart[data-chart]');
    if (e.type === 'pointerdown') Object.keys(charts).forEach(function(k){ if (charts[k].el !== c) hidePoint(charts[k]); });
    if (c){
      var ch = charts[c.getAttribute('data-chart')]; if (!ch) return;
      var r = c.getBoundingClientRect();
      showPoint(ch, nearest(ch, e.clientX - r.left));
      return;
    }
    var p = e.target.closest && e.target.closest('[data-pn-body] [data-g]');
    if (p && e.pointerType === 'mouse') showBodyTip(p, e); else if (!p) hideBodyTip();
  }
  function showBodyTip(p, e){
    var wrap = p.closest('[data-pn-body]'); if (!wrap) return;
    var tip = wrap.querySelector('.pn-tip'), g = p.getAttribute('data-g'), M = getModel(), ms = view.range === 7 ? M.m7 : M.m28;
    tip.innerHTML = '<b>' + esc(g) + '</b><br>' + nf(ms.groups[g].sets, 1) + ' set' + (view.range === 28 ? ', haftada ' + nf(ms.perWeek(g), 1) : '');
    tip.hidden = false;
    var r = wrap.getBoundingClientRect();
    tip.style.left = Math.max(0, Math.min(r.width - tip.offsetWidth, e.clientX - r.left - tip.offsetWidth / 2)) + 'px';
    tip.style.top = Math.max(0, e.clientY - r.top - tip.offsetHeight - 14) + 'px';
  }
  function hideBodyTip(){ var t = document.querySelector('#pano [data-pn-body] .pn-tip'); if (t) t.hidden = true; }
  function onKey(e){
    var c = e.target.closest && e.target.closest('.pn-chart[data-chart]');
    if (c && (e.key === 'ArrowLeft' || e.key === 'ArrowRight' || e.key === 'Home' || e.key === 'End')){
      var ch = charts[c.getAttribute('data-chart')]; if (!ch) return;
      e.preventDefault();
      var i = ch.sel < 0 ? ch.xs.length - 1 : ch.sel;
      i = e.key === 'Home' ? 0 : e.key === 'End' ? ch.xs.length - 1 : i + (e.key === 'ArrowRight' ? 1 : -1);
      showPoint(ch, Math.max(0, Math.min(ch.xs.length - 1, i)));
      return;
    }
    if (e.key === 'Tab' && view.open){
      var el = document.getElementById('pano'), f = el.querySelectorAll('button:not([disabled]), input, select, [tabindex="0"]');
      if (!f.length) return;
      if (e.shiftKey && document.activeElement === f[0]){ e.preventDefault(); f[f.length - 1].focus(); }
      else if (!e.shiftKey && document.activeElement === f[f.length - 1]){ e.preventDefault(); f[0].focus(); }
    }
  }

  /* ---------- uygulamaya giden parçalar: sekme başlığı ve Bugün kartı ---------- */
  function ledeHtml(tab){
    var h = H(); if (!h || tab === 'home' || tab === 'agenda') return '';
    var L;
    try { L = tabLede(h.state(), tab, { typeLabel: labelOf, cardioLabel: cardioLabelOf }); } catch(e){ return ''; }
    if (!L) return '';
    var sec = tab === 'workout' ? 'kuvvet' : tab === 'cardio' ? 'yuk' : null;
    var link = sec && !L.invite ? '<button type="button" class="tl-link" data-action="open-pano" data-sec="' + sec + '">Panoda gör' + IC.arrow + '</button>' : '';
    return '<div class="tab-lede' + (L.invite ? ' is-invite' : '') + '"><p class="tl-h"><b>' + esc(L.lead) + '</b>' + (L.rest ? ' <span>' + esc(L.rest) + '</span>' : '') + '</p>' +
      ((L.meta && L.meta.length) || link ? '<div class="tl-meta"><span class="tl-m">' + (L.meta || []).map(function(m){ return '<span>' + esc(m) + '</span>'; }).join('') + '</span>' + link + '</div>' : '') + '</div>';
  }
  function entryCardHtml(){
    var h = H(); if (!h) return '';
    var st = h.state(), today = new Date();
    var idx = buildIndex(st, today);
    var lead, rest, spark = '';
    if (!idx.keys.length){ lead = 'Kayıtların burada bir panoya dönüşür.'; rest = 'Kas haritası, güç gelişimi, yük ve plan uyumu tek ekranda.'; }
    else {
      var ms = muscleSets(idx, muscleOfHost, 28), hm = hMuscle(ms), C = consistency(st, idx, 8);
      if (ms.totalSets){ lead = hm.lead; rest = hm.rest; } else { var hc = hCons(C); lead = hc.lead; rest = hc.rest; }
      var max = Math.max(C.goal, Math.max.apply(null, C.weeks.map(function(w){ return w.done; })));
      spark = '<span class="pe-weeks" aria-hidden="true">' + C.weeks.map(function(w){ return '<i class="' + (w.met ? 'is-met' : '') + (w.current ? ' is-cur' : '') + '" style="height:' + Math.max(8, w.done / max * 100) + '%"></i>'; }).join('') + '</span>';
    }
    return '<button type="button" class="pano-entry" data-action="open-pano" aria-label="Sporcu panosunu aç: ' + esc(lead) + '">' +
      '<span class="pe-top"><span class="pe-ic">' + IC.chart + '</span><span class="pe-t">Sporcu panosu</span><span class="pe-go">' + IC.arrow + '</span></span>' +
      '<span class="pe-body"><span class="pe-h"><b>' + esc(lead) + '</b> <span>' + esc(rest) + '</span></span>' + spark + '</span>' +
      '<span class="pe-tags"><span>Kas yükü</span><span>Güç</span><span>Yük ve form</span><span>Plan</span></span></button>';
  }
  function refresh(){ model = null; if (view.open) render(true); }

  window.SporPano = { open: open, close: close, refresh: refresh, lede: ledeHtml, entryCard: entryCardHtml, isOpen: function(){ return view.open; }, calc: calc, ICON: IC.chart };

  /* ===================== stil ===================== */
  var css = [
    /* sekme başlığı */
    '.tab-lede{ margin:6px 20px 4px; }',
    '.tl-h{ margin:0; font-size:19px; line-height:1.32; letter-spacing:-.015em; font-weight:600; color:var(--text); text-wrap:pretty; }',
    '.tl-h span{ color:var(--text-dim); font-weight:500; }',
    '.tab-lede.is-invite .tl-h{ font-size:17px; }',
    '.tl-meta{ display:flex; flex-wrap:wrap; align-items:center; gap:0 16px; margin-top:6px; font-size:13px; color:var(--text-faint); }',
    '.tl-m{ display:flex; flex-wrap:wrap; } .tl-m:empty{ display:none; } .tl-m > span + span::before{ content:"·"; margin:0 7px; }',
    '.tl-link{ display:inline-flex; align-items:center; gap:2px; min-height:40px; margin:-6px 0; padding:0 4px 0 0; border:none; background:none; color:var(--text); font:inherit; font-size:13px; font-weight:600; cursor:pointer; }',
    '.tl-link svg{ width:15px; height:15px; }',
    '@media (min-width:900px){ .tab-lede{ margin:10px 20px 8px; } .tl-h{ font-size:22px; } }',
    /* Bugün kartı */
    '.pano-entry{ display:block; width:100%; text-align:left; margin:14px 0 0; padding:16px 18px 14px; border:none; border-radius:var(--r-panel,26px); background:var(--surface); box-shadow:var(--shadow); color:var(--text); font:inherit; cursor:pointer; }',
    '.pano-entry:active{ transform:scale(.995); }',
    '.pe-top{ display:flex; align-items:center; gap:10px; }',
    '.pe-ic{ width:34px; height:34px; border-radius:50%; background:var(--ink); color:var(--on-ink); display:inline-flex; align-items:center; justify-content:center; flex:none; }',
    '.pe-ic svg{ width:18px; height:18px; }',
    '.pe-t{ font-size:15px; font-weight:600; flex:1; }',
    '.pe-go{ width:32px; height:32px; border-radius:50%; background:var(--surface-2); display:inline-flex; align-items:center; justify-content:center; color:var(--text-dim); }',
    '.pe-go svg{ width:16px; height:16px; }',
    '.pe-body{ display:flex; align-items:flex-end; gap:14px; margin-top:12px; }',
    '.pe-h{ flex:1; font-size:17px; line-height:1.32; letter-spacing:-.01em; }',
    '.pe-h b{ font-weight:600; } .pe-h span{ color:var(--text-dim); }',
    '.pe-weeks{ display:flex; align-items:flex-end; gap:3px; height:38px; flex:none; }',
    '.pe-weeks i{ width:6px; border-radius:3px; background:var(--surface-2); }',
    '.pe-weeks i.is-met{ background:var(--legs); }',
    '.pe-weeks i.is-cur{ outline:1.5px solid var(--text-faint); outline-offset:1px; }',
    '.pe-tags{ display:flex; flex-wrap:wrap; gap:6px; margin-top:12px; }',
    '.pe-tags span{ font-size:12px; color:var(--text-dim); background:var(--surface-2); border-radius:999px; padding:4px 10px; }',
    /* panoyu açan başlık düğmesi */
    'html.pano-open, html.pano-open body{ overflow:hidden; }',
    /* pano kabuğu */
    '.pano{ --pn-1:var(--cal); --pn-2:var(--pull); --pn-h0:var(--bm-muscle,#D5CCBF); --pn-h1:#F2D6BC; --pn-h2:#EBAE80; --pn-h3:#DC7E48; --pn-h4:#B5501F; --pn-gridc:color-mix(in srgb, var(--text) 9%, transparent);',
    '  position:fixed; inset:0; z-index:60; background:var(--bg); color:var(--text); overflow-y:auto; overflow-x:hidden; overscroll-behavior:contain; -webkit-overflow-scrolling:touch; font-family:var(--font); }',
    ':root[data-theme="dark"] .pano{ --pn-h1:#56402F; --pn-h2:#88552F; --pn-h3:#C26F38; --pn-h4:#F0A066; }',
    '@media (prefers-color-scheme: dark){ :root:not([data-theme]) .pano{ --pn-h1:#56402F; --pn-h2:#88552F; --pn-h3:#C26F38; --pn-h4:#F0A066; } }',
    '.pano[hidden]{ display:none; }',
    '@media (prefers-reduced-motion: no-preference){ .pano.is-anim .pn-main{ animation:pn-in .28s cubic-bezier(.2,.7,.2,1); } @keyframes pn-in{ from{ opacity:0; transform:translateY(8px); } to{ opacity:1; transform:none; } } }',
    '.pn-top{ position:sticky; top:0; z-index:3; display:flex; align-items:center; gap:12px; padding:calc(12px + env(safe-area-inset-top,0px)) 16px 10px; background:color-mix(in srgb, var(--bg) 88%, transparent); -webkit-backdrop-filter:saturate(1.4) blur(14px); backdrop-filter:saturate(1.4) blur(14px); }',
    '.pn-iconbtn{ width:42px; height:42px; border-radius:50%; border:none; background:var(--surface); color:var(--text); box-shadow:var(--shadow); display:inline-flex; align-items:center; justify-content:center; cursor:pointer; flex:none; }',
    '.pn-iconbtn svg{ width:20px; height:20px; }',
    '.pn-title{ display:flex; flex-direction:column; line-height:1.15; } .pn-title span{ font-size:18px; font-weight:600; letter-spacing:-.01em; } .pn-title small{ font-size:12.5px; color:var(--text-faint); }',
    '.pn-main{ max-width:620px; margin:0 auto; padding:4px 16px calc(110px + env(safe-area-inset-bottom,0px)); }',
    '.pn-lede{ padding:10px 4px 18px; }',
    '.pn-date{ margin:0 0 8px; font-size:13px; color:var(--text-faint); }',
    '.pn-h1{ margin:0; font-size:26px; line-height:1.2; letter-spacing:-.025em; font-weight:600; text-wrap:balance; }',
    '.pn-h1 span{ color:var(--text-faint); font-weight:500; }',
    '.pn-meta{ display:flex; flex-wrap:wrap; gap:2px 0; margin:10px 0 0; font-size:13px; color:var(--text-dim); }',
    '.pn-meta i{ font-style:normal; margin:0 8px; color:var(--text-faint); }',
    '.pn-grid{ display:grid; grid-template-columns:minmax(0,1fr); gap:14px; }',
    /* kart anatomisi: başlık, cümle, büyük sayı, grafik, dipnot */
    '.pn-card{ background:var(--surface); border-radius:var(--r-panel,26px); box-shadow:var(--shadow); padding:16px 16px 14px; min-width:0; }',
    '.pn-card-head{ display:flex; align-items:center; justify-content:space-between; gap:10px; min-height:40px; }',
    '.pn-card-head h3{ margin:0; font-size:15px; font-weight:600; color:var(--text-dim); }',
    '.pn-sent{ margin:6px 0 0; font-size:17px; line-height:1.35; letter-spacing:-.01em; }',
    '.pn-sent b{ font-weight:600; } .pn-sent span{ color:var(--text-dim); }',
    '.pn-sent-sm{ font-size:15.5px; color:var(--text); }',
    'p.pn-sent-sm:not(:has(b)){ color:var(--text-dim); }',
    '.pn-big{ display:flex; align-items:baseline; flex-wrap:wrap; gap:4px 8px; margin:14px 0 6px; }',
    '.pn-big b{ font-size:40px; font-weight:600; letter-spacing:-.035em; line-height:1; }',
    '.pn-big b small{ font-size:22px; color:var(--text-faint); font-weight:500; letter-spacing:-.01em; }',
    '.pn-big span{ font-size:16px; color:var(--text-dim); font-weight:500; }',
    '.pn-big em{ font-style:normal; font-size:13px; color:var(--text-faint); flex-basis:100%; }',
    '.pn-foot{ margin:12px 0 0; padding-top:10px; border-top:1px solid var(--border); font-size:12px; line-height:1.45; color:var(--text-faint); }',
    '.pn-sub{ display:flex; justify-content:space-between; align-items:baseline; gap:8px; margin:18px 0 4px; font-size:13.5px; font-weight:600; color:var(--text-dim); }',
    '.pn-sub span{ font-weight:400; color:var(--text-faint); font-size:12.5px; }',
    '.pn-empty{ margin:14px 0 4px; padding:18px 16px; border-radius:var(--r-card,18px); background:var(--surface-3); border:1px dashed var(--border); text-align:center; }',
    '.pn-empty p{ margin:0; font-size:13.5px; color:var(--text-dim); line-height:1.45; }',
    '.pn-empty .pn-btn{ margin-top:12px; }',
    '.pn-btn{ display:inline-flex; align-items:center; justify-content:center; gap:6px; min-height:42px; padding:0 18px; border:none; border-radius:999px; background:var(--ink); color:var(--on-ink); font:inherit; font-size:14px; font-weight:600; cursor:pointer; }',
    '.pn-btn svg{ width:16px; height:16px; }',
    '.pn-btn-block{ width:100%; margin-top:12px; }',
    '.pn-link{ min-height:40px; padding:0 8px; border:none; background:none; color:var(--text); font:inherit; font-size:13.5px; font-weight:600; cursor:pointer; text-decoration:underline; text-underline-offset:3px; text-decoration-color:var(--border); }',
    '.pn-q{ width:40px; height:40px; border-radius:50%; border:none; background:var(--surface-2); color:var(--text-dim); display:inline-flex; align-items:center; justify-content:center; cursor:pointer; }',
    '.pn-q svg{ width:19px; height:19px; } .pn-q[aria-expanded="true"]{ background:var(--ink); color:var(--on-ink); }',
    '.pn-seg{ display:inline-flex; background:var(--surface-2); border-radius:999px; padding:3px; flex:none; }',
    '.pn-seg button{ min-height:40px; min-width:44px; padding:0 12px; border:none; border-radius:999px; background:none; color:var(--text-dim); font:inherit; font-size:13px; font-weight:500; cursor:pointer; }',
    '.pn-seg button.is-on{ background:var(--ink); color:var(--on-ink); }',
    '.pn-chips{ display:flex; flex-wrap:wrap; gap:6px; margin:6px 0 4px; }',
    '.pn-chips button{ min-height:40px; max-width:100%; padding:0 13px; border:1px solid var(--border); border-radius:999px; background:none; color:var(--text-dim); font:inherit; font-size:13px; cursor:pointer; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; }',
    '.pn-chips button.is-on{ background:var(--ink); border-color:var(--ink); color:var(--on-ink); }',
    '.pn-more select{ min-height:40px; max-width:170px; padding:0 30px 0 13px; border:1px solid var(--border); border-radius:999px; background:var(--surface) url("data:image/svg+xml,%3Csvg xmlns=%27http://www.w3.org/2000/svg%27 viewBox=%270 0 24 24%27%3E%3Cpath d=%27M7 10l5 5 5-5%27 fill=%27none%27 stroke=%27%238E8983%27 stroke-width=%272%27/%3E%3C/svg%3E") no-repeat right 8px center/16px; color:var(--text-dim); font:inherit; font-size:13px; -webkit-appearance:none; appearance:none; }',
    '.pn-vh{ position:absolute; width:1px; height:1px; overflow:hidden; clip:rect(0 0 0 0); }',
    '.pn-key{ display:flex; flex-wrap:wrap; gap:4px 14px; margin-top:8px; font-size:12px; color:var(--text-faint); }',
    '.pn-key span{ display:inline-flex; align-items:center; gap:6px; }',
    '.pn-key i, .pn-stats i{ display:inline-block; flex:none; }',
    '.pn-k-line{ width:14px; height:2px; border-radius:1px; background:var(--pn-1); }',
    '.pn-k-pr{ width:8px; height:8px; border-radius:50%; background:var(--pn-1); box-shadow:0 0 0 2px var(--surface), 0 0 0 3px var(--pn-1); }',
    '.pn-k-c{ width:12px; height:2px; background:var(--pn-2); margin-right:5px; vertical-align:middle; } .pn-k-a{ width:12px; height:2px; background:var(--pn-1); margin-right:5px; vertical-align:middle; }',
    /* grafik */
    '.pn-chart{ position:relative; margin:10px -4px 0; min-height:168px; outline:none; border-radius:12px; touch-action:pan-y; }',
    '.pn-chart-tall{ min-height:210px; }',
    '.pn-chart:focus-visible{ box-shadow:0 0 0 2px var(--ink); }',
    '.pn-chart svg{ display:block; overflow:visible; }',
    '.pn-gl{ stroke:var(--pn-gridc); stroke-width:1; fill:none; }',
    '.pn-ax{ fill:var(--text-faint); font-size:11px; font-family:var(--font); font-variant-numeric:tabular-nums; }',
    '.pn-line{ fill:none; stroke-width:2; stroke-linejoin:round; stroke-linecap:round; }',
    '.pn-c1{ stroke:var(--pn-1); } .pn-c2{ stroke:var(--pn-2); }',
    '.pn-pr{ fill:var(--pn-1); stroke:var(--surface); stroke-width:2; }',
    '.pn-bar{ fill:var(--pn-1); } .pn-bar.is-partial{ fill:color-mix(in srgb, var(--pn-1) 42%, transparent); }',
    '.pn-tick{ stroke:color-mix(in srgb, var(--text) 18%, transparent); stroke-width:1.5; }',
    '.pn-goal-line{ stroke:var(--text-dim); stroke-width:1.25; stroke-dasharray:4 4; }',
    '.pn-rule{ stroke:var(--text-faint); stroke-width:1; stroke-dasharray:2 3; }',
    '.pn-chart:not(.is-pt) .pn-rule, .pn-chart:not(.is-pt) .pn-dot{ visibility:hidden; }',
    '.pn-dot{ fill:var(--surface); stroke-width:2; }',
    '.pn-tip{ position:absolute; top:-6px; left:0; transform:translateY(-100%); z-index:2; pointer-events:none; background:var(--ink); color:var(--on-ink); border-radius:10px; padding:7px 10px; font-size:12px; line-height:1.4; white-space:nowrap; box-shadow:0 8px 20px -8px rgba(0,0,0,.4); font-variant-numeric:tabular-nums; }',
    '.pn-tip b{ font-weight:600; } .pn-tip-pr{ color:var(--pn-1); font-weight:600; } .pn-tip i{ display:inline-block; }',
    /* kas haritası */
    '.pn-bodies{ position:relative; display:grid; grid-template-columns:1fr 1fr; gap:8px; margin:6px auto 0; max-width:340px; }',
    '.pn-bodies figure{ margin:0; text-align:center; }',
    '.pn-bodies figcaption{ font-size:12px; color:var(--text-faint); margin-top:2px; }',
    '.pn-bodies .pn-tip{ transform:none; top:0; }',
    '.pn-body-svg{ width:100%; height:auto; max-height:330px; display:block; }',
    '.pn-sil{ fill:var(--bm-body); stroke:var(--bm-line); stroke-width:3; stroke-linejoin:round; }',
    '.pn-skin{ fill:var(--bm-skin); }',
    '.pn-mus{ stroke:var(--bm-body); stroke-width:2.5; stroke-linejoin:round; cursor:pointer; transition:opacity .15s; }',
    '.pn-mus.is-sel{ stroke:var(--text); stroke-width:6; }',
    '[data-pn-body] .br-hit[data-g]{ cursor:pointer; } [data-pn-body] .br-hit[data-g]:hover{ fill:rgba(255,150,60,.22); } [data-pn-body] .br-hit[data-sel]{ stroke:var(--text); stroke-width:6; }',
    '.pn-bodies .br-wrap{ max-width:none; margin:0; } .pn-bodies .br-svg{ width:100%; height:auto; max-height:330px; display:block; }',
    '.pn-lv0{ fill:var(--pn-h0); background:var(--pn-h0); } .pn-lv1{ fill:var(--pn-h1); background:var(--pn-h1); } .pn-lv2{ fill:var(--pn-h2); background:var(--pn-h2); } .pn-lv3{ fill:var(--pn-h3); background:var(--pn-h3); } .pn-lv4{ fill:var(--pn-h4); background:var(--pn-h4); }',
    '.pn-legend{ display:flex; flex-wrap:wrap; justify-content:center; gap:4px 12px; margin:10px 0 4px; font-size:12px; color:var(--text-faint); }',
    '.pn-legend span{ display:inline-flex; align-items:center; gap:5px; } .pn-legend i{ width:12px; height:12px; border-radius:4px; display:inline-block; }',
    '.pn-mlist{ margin-top:10px; border-top:1px solid var(--border); }',
    '.pn-mrow{ display:grid; grid-template-columns:86px minmax(0,1fr) 64px; align-items:center; gap:10px; width:100%; min-height:42px; padding:0 2px; border:none; border-bottom:1px solid var(--border); background:none; color:var(--text); font:inherit; text-align:left; cursor:pointer; }',
    '.pn-mrow.is-on{ border-bottom-color:transparent; }',
    '.pn-mname{ font-size:14px; } .pn-mrow.is-on .pn-mname{ font-weight:600; }',
    '.pn-mbar{ position:relative; height:8px; border-radius:4px; background:var(--surface-2); overflow:hidden; }',
    '.pn-mbar i{ position:absolute; left:0; top:0; bottom:0; border-radius:4px; }',
    '.pn-mbar .pn-band{ background:color-mix(in srgb, var(--legs) 17%, transparent); border-radius:0; }',
    '.pn-mval{ text-align:right; font-size:14px; font-weight:600; } .pn-mval em{ font-style:normal; font-weight:400; color:var(--text-faint); font-size:12px; margin-left:3px; }',
    '.pn-mdetail{ padding:2px 2px 10px; border-bottom:1px solid var(--border); }',
    '.pn-mdetail div{ display:grid; grid-template-columns:minmax(0,1fr) auto auto; gap:10px; align-items:baseline; padding:5px 0; font-size:13px; }',
    '.pn-mdetail span{ overflow:hidden; text-overflow:ellipsis; white-space:nowrap; color:var(--text-dim); } .pn-mdetail b{ font-weight:600; } .pn-mdetail em{ font-style:normal; color:var(--text-faint); font-size:12px; }',
    '.pn-mdetail p{ margin:4px 0; font-size:13px; color:var(--text-faint); }',
    /* yük */
    '.pn-stats{ display:grid; grid-template-columns:repeat(4, minmax(0,1fr)); gap:8px; margin:14px 0 2px; }',
    '.pn-stats div{ display:flex; flex-direction:column; gap:2px; min-width:0; }',
    '.pn-stats b{ font-size:24px; font-weight:600; letter-spacing:-.03em; line-height:1.1; }',
    '.pn-stats span{ font-size:12px; color:var(--text-dim); white-space:nowrap; } .pn-stats em{ font-style:normal; font-size:11.5px; color:var(--text-faint); }',
    '.pn-st-ok{ color:var(--good) !important; } .pn-st-spike, .pn-st-high{ color:var(--bad) !important; }',
    '.pn-info{ margin-top:12px; padding:12px 14px; border-radius:var(--r-card,18px); background:var(--surface-3); font-size:13px; line-height:1.5; color:var(--text-dim); }',
    '.pn-info p{ margin:0 0 8px; } .pn-info p:last-child{ margin:0; } .pn-info b{ color:var(--text); font-weight:600; }',
    /* kardiyo */
    '.pn-donut{ display:flex; align-items:center; gap:16px; margin-top:12px; }',
    '.pn-donut svg{ width:128px; height:128px; flex:none; }',
    '.pn-donut-n{ font-size:24px; font-weight:600; fill:var(--text); letter-spacing:-.02em; font-family:var(--font); } .pn-donut-u{ font-size:10.5px; fill:var(--text-faint); font-family:var(--font); }',
    '.pn-donut ul{ list-style:none; margin:0; padding:0; flex:1; min-width:0; }',
    '.pn-donut li{ display:grid; grid-template-columns:10px minmax(0,1fr) auto 38px; gap:8px; align-items:center; padding:5px 0; font-size:13.5px; border-bottom:1px solid var(--border); }',
    '.pn-donut li:last-child{ border-bottom:none; } .pn-donut li i{ width:10px; height:10px; border-radius:3px; } .pn-donut li span{ overflow:hidden; text-overflow:ellipsis; white-space:nowrap; }',
    '.pn-donut li b{ font-weight:600; } .pn-donut li em{ font-style:normal; color:var(--text-faint); font-size:12px; text-align:right; }',
    /* tutarlılık */
    '.pn-cal{ display:grid; grid-template-columns:repeat(7, minmax(0,1fr)); gap:4px; margin-top:10px; }',
    '.pn-cal-wd{ font-size:11px; color:var(--text-faint); text-align:center; padding-bottom:2px; }',
    '.pn-cal-d{ position:relative; display:flex; flex-direction:column; align-items:center; justify-content:center; gap:4px; min-height:42px; border-radius:12px; font-size:13px; color:var(--text-dim); }',
    '.pn-cal-d b{ font-weight:500; font-variant-numeric:tabular-nums; }',
    '.pn-cal-d i{ width:8px; height:8px; border-radius:50%; }',
    '.pn-cal-d.is-done{ background:color-mix(in srgb, var(--tc) 18%, transparent); color:var(--text); } .pn-cal-d.is-done i{ background:var(--tc); }',
    '.pn-cal-d.is-missed i{ width:10px; height:2px; border-radius:1px; margin:3px 0; background:var(--bad); } .pn-cal-d.is-missed b{ color:var(--text-faint); }',
    '.pn-cal-d.is-planned i{ box-shadow:inset 0 0 0 1.5px var(--text-faint); }',
    '.pn-cal-d.is-extra i{ background:var(--text-faint); }',
    '.pn-cal-d.is-rest b{ color:var(--text-faint); }',
    '.pn-cal-d.is-today{ box-shadow:inset 0 0 0 1.5px var(--text); } .pn-cal-d.is-today b{ font-weight:700; color:var(--text); }',
    '.pn-k-done{ width:8px; height:8px; border-radius:50%; background:var(--legs); } .pn-k-miss{ width:10px; height:2px; border-radius:1px; background:var(--bad); } .pn-k-plan{ width:8px; height:8px; border-radius:50%; box-shadow:inset 0 0 0 1.5px var(--text-faint); } .pn-k-extra{ width:8px; height:8px; border-radius:50%; background:var(--text-faint); }',
    '.pn-weeks{ display:grid; grid-template-columns:repeat(12, minmax(0,1fr)); gap:4px; margin-top:8px; }',
    '.pn-wk{ display:flex; flex-direction:column; align-items:center; gap:4px; }',
    '.pn-wk-bar{ position:relative; width:100%; max-width:22px; height:54px; border-radius:6px; background:var(--surface-2); overflow:hidden; }',
    '.pn-wk-bar i{ position:absolute; left:0; right:0; bottom:0; background:color-mix(in srgb, var(--text) 26%, transparent); }',
    '.pn-wk.is-met .pn-wk-bar i{ background:var(--legs); }',
    '.pn-wk.is-cur .pn-wk-bar{ box-shadow:inset 0 0 0 1.5px var(--text-faint); }',
    '.pn-wk-bar u{ position:absolute; left:0; right:0; height:0; border-top:1.5px dashed var(--text-dim); }',
    '.pn-wk b{ font-size:12px; font-weight:500; color:var(--text-dim); }',
    /* sıradaki */
    '.pn-next-head{ display:flex; align-items:center; gap:8px; margin:14px 0 4px; }',
    '.pn-next-head i{ width:10px; height:10px; border-radius:50%; background:var(--tc); } .pn-next-head b{ font-size:22px; font-weight:600; letter-spacing:-.02em; } .pn-next-head span{ color:var(--text-faint); font-size:14px; }',
    '.pn-next{ list-style:none; margin:8px 0 0; padding:0; counter-reset:n; }',
    '.pn-next li{ display:flex; justify-content:space-between; align-items:center; gap:12px; padding:9px 0; border-bottom:1px solid var(--border); counter-increment:n; }',
    '.pn-next li:last-child{ border-bottom:none; }',
    '.pn-next-n{ display:flex; flex-direction:column; min-width:0; font-size:14px; } .pn-next-n small{ color:var(--text-faint); font-size:12px; margin-top:1px; }',
    '.pn-next-t{ display:flex; flex-direction:column; align-items:flex-end; flex:none; font-size:14px; } .pn-next-t b{ font-weight:600; } .pn-next-t em{ font-style:normal; font-size:11.5px; color:var(--text-faint); } .pn-next-t em.is-up{ color:var(--good); }',
    '.pn-dim{ color:var(--text-faint); font-weight:500 !important; }',
    /* hedef */
    '.pn-goal-form{ display:grid; gap:10px; margin-top:12px; }',
    '.pn-goal-form label{ display:grid; gap:4px; } .pn-goal-form label span{ font-size:12.5px; color:var(--text-faint); }',
    '.pn-goal-form input{ min-height:44px; padding:0 14px; border:1px solid var(--border); border-radius:14px; background:var(--surface-3); color:var(--text); font:inherit; font-size:16px; width:100%; box-sizing:border-box; }',
    '.pn-goal-form input:focus{ outline:none; box-shadow:0 0 0 2px var(--ink); }',
    '.pn-goal-btns{ display:flex; flex-wrap:wrap; align-items:center; gap:6px; }',
    '.pn-err{ margin:0; min-height:0; font-size:13px; color:var(--bad); } .pn-err:empty{ display:none; }',
    '.pn-dots{ display:flex; flex-wrap:wrap; gap:5px; margin-top:12px; } .pn-dots i{ width:9px; height:9px; border-radius:50%; background:var(--surface-2); box-shadow:inset 0 0 0 1px var(--border); } .pn-dots i:first-child{ background:var(--ink); box-shadow:none; } .pn-dots span{ font-size:12px; color:var(--text-faint); }',
    '.pn-dots-l{ margin:6px 0 0; font-size:12px; color:var(--text-faint); }',
    '.pn-prog{ height:6px; border-radius:3px; background:var(--surface-2); margin-top:12px; overflow:hidden; } .pn-prog i{ display:block; height:100%; background:var(--ink); border-radius:3px; }',
    /* alt bölüm düğmeleri */
    '.pn-dock{ position:fixed; z-index:4; left:50%; transform:translateX(-50%); bottom:calc(14px + env(safe-area-inset-bottom,0px)); display:flex; gap:2px; padding:5px; border-radius:999px; background:color-mix(in srgb, var(--surface) 90%, transparent); -webkit-backdrop-filter:saturate(1.4) blur(16px); backdrop-filter:saturate(1.4) blur(16px); box-shadow:0 10px 30px -12px rgba(40,34,28,.35), 0 0 0 1px var(--border) inset; }',
    '.pn-dock button{ display:inline-flex; align-items:center; gap:7px; min-height:46px; padding:0 18px; border:none; border-radius:999px; background:none; color:var(--text-dim); font:inherit; font-size:14px; font-weight:500; cursor:pointer; }',
    '.pn-dock button svg{ width:19px; height:19px; } .pn-dock button.is-on{ background:var(--ink); color:var(--on-ink); }',
    '@media (max-width:360px){ .pn-dock button{ padding:0 13px; } .pn-stats{ grid-template-columns:repeat(2, minmax(0,1fr)); row-gap:14px; } .pn-mrow{ grid-template-columns:76px minmax(0,1fr) 58px; } .pn-donut{ flex-direction:column; align-items:stretch; } .pn-donut svg{ margin:0 auto; } }',
    /* geniş ekran: çok sütunlu pano */
    '@media (min-width:760px){ .pn-main{ max-width:980px; padding-left:24px; padding-right:24px; } .pn-grid{ grid-template-columns:repeat(2, minmax(0,1fr)); align-items:start; } .pn-c-kas, .pn-c-yuk, .pn-c-tut{ grid-row:span 2; } .pn-grid-kuvvet, .pn-grid-plan{ grid-template-rows:auto 1fr; } .pn-h1{ font-size:30px; } }',
    '@media (min-width:1100px){ .pn-main{ max-width:1320px; padding-left:32px; padding-right:32px; } .pn-top{ padding-left:32px; padding-right:32px; } .pn-lede{ padding:18px 4px 24px; } .pn-h1{ font-size:34px; max-width:28ch; }',
    '  .pn-grid{ grid-template-columns:repeat(12, minmax(0,1fr)); gap:18px; } .pn-card{ padding:20px 22px 16px; }',
    '  .pn-grid-kuvvet .pn-c-kas{ grid-column:span 5; grid-row:span 2; } .pn-grid-kuvvet .pn-c-guc, .pn-grid-kuvvet .pn-c-hacim{ grid-column:span 7; }',
    '  .pn-grid-yuk .pn-c-yuk{ grid-column:span 7; grid-row:auto; } .pn-grid-yuk .pn-c-kardiyo{ grid-column:span 5; }',
    '  .pn-grid-plan .pn-c-tut{ grid-column:span 6; grid-row:span 2; } .pn-grid-plan .pn-c-next, .pn-grid-plan .pn-c-goal{ grid-column:span 6; }',
    '  .pn-bodies{ max-width:400px; } .pn-body-svg{ max-height:380px; } }',
    '@media (min-width:1600px){ .pn-main{ max-width:1480px; } }'
  ].join('\n');
  var styleEl = document.createElement('style'); styleEl.id = 'pano-css'; styleEl.textContent = css;
  (document.head || document.documentElement).appendChild(styleEl);
})();
