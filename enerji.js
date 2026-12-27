/* Spor Defteri - "Bugünkü enerjin": enerjiye göre uyarlanan antrenman günü ve Türkçe hızlı ekleme.
 *
 * Bu dosyadaki her şey saf mantıktır (DOM'a dokunan tek yer en alttaki bindSliders); index.html çizer.
 * Kullanıcının planına ASLA yazılmaz: uyarlama, gün başına saklanan tek bir sayıdan (day.energy)
 * türetilen bir görünümdür. Enerji 100'e çekilince day.energy silinir, plan aynen geri gelir.
 *
 *   day.energy           5..99 arası tam sayı (yoksa 100 = Tam gün)
 *   state.enerji.pinEx   "önemli" işaretli hareket adları (küçük harf)
 *   state.enerji.pinRt   "önemli" işaretli rutin kimlikleri
 *
 * Node'da test edilebilir: module.exports ile de dışa verilir (tools/enerji/*.test.mjs).
 */
(function(root){
  'use strict';

  var FULL = 100, MIN = 5;
  /* Bölgeler: kaydırıcı bu üç noktaya hafifçe yapışır, arada ince ayar serbest */
  var SNAPS = [15, 50, 100], SNAP_PULL = 5;
  var ZONES = {
    tam:   { key:'tam',   label:'Tam',   title:'Tam gün. Hepsi sığıyor.',                 sub:'Plan olduğu gibi.' },
    yarim: { key:'yarim', label:'Yarım', title:'Yarım gün. Önemli olan kalıyor.',         sub:'Temel hareketler kalır, gerisi daha hafif bir güne kayar.' },
    dusuk: { key:'dusuk', label:'Düşük', title:'Düşük enerji. Küçük şeyler, sonra dinlen.', sub:'Kısa bir sürüm yeter.' }
  };

  function clampEnergy(v){
    var n = Math.round(Number(v));
    if (!isFinite(n)) return FULL;
    return Math.max(MIN, Math.min(FULL, n));
  }
  function zoneOf(e){
    e = clampEnergy(e);
    return e >= 67 ? 'tam' : e >= 34 ? 'yarim' : 'dusuk';
  }
  /* bırakınca en yakın bölge noktasına yapış (± SNAP_PULL içindeyse) */
  function snap(v){
    var n = clampEnergy(v);
    for (var i = 0; i < SNAPS.length; i++){ if (Math.abs(n - SNAPS[i]) <= SNAP_PULL) return SNAPS[i]; }
    return n;
  }
  function headline(e){ return ZONES[zoneOf(e)]; }
  /* saklanacak değer: 100 (Tam) saklanmaz, böylece veri "hiç dokunulmamış" haline döner */
  function storedEnergy(v){ var n = clampEnergy(v); return n >= FULL ? null : n; }
  function dayEnergy(day){
    return (day && typeof day.energy === 'number' && day.energy >= MIN && day.energy < FULL) ? Math.round(day.energy) : FULL;
  }

  /* ---------- önemli hareket kuralları ----------
     1) kullanıcının "önemli" işareti            +100
     2) bileşik (çok eklemli) hareket            +40  (önce ad kalıpları, sonra katalogdaki Bileşik/İzole)
     3) plandaki sıra: ilk hareketler genelde ana kaldırışlar  +12, +8, +4, 0 …
     4) eşitlikte plandaki sıra korunur */
  var ISOLATION_RX = /(curl|extension|raise|\bfly|flye|pec deck|kickback|pushdown|shrug|crunch|calf|abdominal|plank|face pull|adduct|abduct|wrist)/i;
  var COMPOUND_RX = /(squat|deadlift|leg press|hack|lunge|split squat|step[- ]?up|hip thrust|bench|press|\bdip|pull[- ]?up|chin[- ]?up|pulldown|\brow\b|clean|snatch|thruster|push[- ]?up|şınav|barfiks|kürek)/i;
  function looksCompound(name, isCompound){
    var n = String(name || '');
    if (ISOLATION_RX.test(n)) return false;
    if (COMPOUND_RX.test(n)) return true;
    if (typeof isCompound === 'function'){
      var c = null;
      try { c = isCompound(n); } catch(e){ c = null; }
      if (c === true || c === false) return c;
    }
    return false;
  }
  function pinKey(name){ return String(name || '').trim().toLocaleLowerCase('tr-TR'); }
  function isPinned(pins, name){ return !!(pins && pins.indexOf(pinKey(name)) !== -1); }

  function rankExercises(items, opts){
    opts = opts || {};
    return items.map(function(it, i){
      var pinned = isPinned(opts.pins, it.name), compound = looksCompound(it.name, opts.isCompound);
      var score = (pinned ? 100 : 0) + (compound ? 40 : 0) + Math.max(0, 12 - i * 4);
      return { item:it, index:i, pinned:pinned, compound:compound, score:score };
    }).sort(function(a, b){ return b.score - a.score || a.index - b.index; });
  }

  /* Yarım günde setler: 1-2 set aynı kalır (asıl kesinti yardımcı hareketlerden), 3+ set ~%30 azalır.
     Düşük günde en fazla 2 set. */
  function halfSets(s){ s = Math.round(Number(s)) || 0; if (s <= 2) return s; return Math.max(2, Math.round(s * 0.7)); }
  function lowSets(s){ s = Math.round(Number(s)) || 0; return s ? Math.min(2, s) : 0; }

  /* Bir günün planını enerjiye göre uyarla.
     items: [{id,name,sets,repMin,repMax,targetWeight}], energy: 5..100
     opts: { pins:[], isCompound:fn(name)->bool|null, doneIds:[planId] (bugün başlanmış/yapılmış) }
     dönüş: { zone, energy, kept:[{item,sets,origSets,pinned,compound,done}], rest:[{item,pinned,compound,rank}], minimal } */
  function adaptDay(items, energy, opts){
    opts = opts || {};
    items = Array.isArray(items) ? items.filter(function(x){ return x && x.name; }) : [];
    var e = clampEnergy(energy), zone = zoneOf(e), done = opts.doneIds || [];
    var ranked = rankExercises(items, opts);
    var keepIdx = {};
    if (zone === 'tam'){
      items.forEach(function(it, i){ keepIdx[i] = true; });
    } else {
      var target;
      if (zone === 'yarim'){
        /* yarım bölgede ince ayar: %34 → hareketlerin ~%40'ı, %66 → ~%70'i kalır; en az 2 */
        var frac = 0.4 + (e - 34) / (66 - 34) * 0.3;
        target = Math.max(2, Math.round(items.length * frac));
      } else {
        target = e <= 10 ? 1 : 2;
      }
      /* normal seçim önemli işareti hesaba katmadan yapılır, sonra önemli işaretliler EK olarak kalır
         (yarım günde hepsi, düşük günde en fazla 3); böylece yıldız bir temel hareketi yerinden etmez */
      var base = ranked.slice().sort(function(a, b){ return (b.score - (b.pinned ? 100 : 0)) - (a.score - (a.pinned ? 100 : 0)) || a.index - b.index; });
      base.slice(0, Math.min(target, items.length)).forEach(function(r){ keepIdx[r.index] = true; });
      var pinnedRanked = ranked.filter(function(r){ return r.pinned; });
      (zone === 'yarim' ? pinnedRanked : pinnedRanked.slice(0, 3)).forEach(function(r){ keepIdx[r.index] = true; });
      /* başlanmış/bitmiş hareket asla kaybolmaz */
      items.forEach(function(it, i){ if (done.indexOf(it.id) !== -1) keepIdx[i] = true; });
    }
    var byIndex = {}; ranked.forEach(function(r, ri){ r.rank = ri; byIndex[r.index] = r; });
    var kept = [], rest = [];
    items.forEach(function(it, i){
      var r = byIndex[i], orig = Math.round(Number(it.sets)) || 0;
      if (keepIdx[i]){
        var isDone = done.indexOf(it.id) !== -1;
        var sets = (zone === 'tam' || isDone) ? orig : zone === 'yarim' ? halfSets(orig) : lowSets(orig);
        kept.push({ item:it, sets:sets, origSets:orig, pinned:r.pinned, compound:r.compound, done:isDone });
      } else {
        rest.push({ item:it, pinned:r.pinned, compound:r.compound, rank:r.rank });
      }
    });
    return { zone:zone, energy:e, kept:kept, rest:rest, minimal: zone === 'dusuk' };
  }

  /* Haftalık yeniden planlama: enerjisi düşük günün bıraktığı hareketler aynı haftada (Pzt-Paz) sonra
     gelen, enerjisi Tam olan en hafif antrenman gününe kayar. Günler sırayla işlenir; bir güne en fazla
     MAX_IN hareket eklenir; aynı adlı hareketi zaten olan güne eklenmez. Yarım günde kalmayanların hepsi
     kaymaya adaydır; düşük günde en önemli LOW_MOVE tanesi kayar, gerisi bu hafta atlanır.
     days: [{ key, type, items, energy, doneIds }] (haftanın günleri, sıralı)
     dönüş: { byKey: { key: { adapt, moved:[{item,toKey}], skipped:[item], incoming:[{item,fromKey,fromType}] } } } */
  var MAX_IN = 3, LOW_MOVE = 2;
  function planWeek(days, opts){
    opts = opts || {};
    var byKey = {};
    days.forEach(function(d){
      var training = d.type && d.type !== 'rest' && Array.isArray(d.items) && d.items.length > 0;
      byKey[d.key] = {
        adapt: training ? adaptDay(d.items, d.energy, { pins:opts.pins, isCompound:opts.isCompound, doneIds:d.doneIds }) : null,
        moved: [], skipped: [], incoming: [], load: training ? d.items.length : 0
      };
    });
    days.forEach(function(d, i){
      var me = byKey[d.key], a = me.adapt;
      if (!a || a.zone === 'tam' || !a.rest.length) return;
      var cands = a.rest.slice().sort(function(x, y){ return x.rank - y.rank; });
      cands.forEach(function(c, ci){
        if (a.zone === 'dusuk' && ci >= LOW_MOVE){ me.skipped.push(c.item); return; }
        var nm = pinKey(c.item.name), best = null;
        for (var j = i + 1; j < days.length; j++){
          var t = byKey[days[j].key];
          if (!t.adapt || t.adapt.zone !== 'tam' || t.incoming.length >= MAX_IN) continue;
          var dup = days[j].items.some(function(x){ return x && pinKey(x.name) === nm; }) ||
                    t.incoming.some(function(x){ return pinKey(x.item.name) === nm; });
          if (dup) continue;
          var load = t.load + t.incoming.length;
          if (!best || load < best.load) best = { key:days[j].key, load:load };
        }
        if (best){
          me.moved.push({ item:c.item, toKey:best.key });
          byKey[best.key].incoming.push({ item:c.item, fromKey:d.key, fromType:d.type });
        } else {
          me.skipped.push(c.item);
        }
      });
    });
    return { byKey:byKey };
  }

  /* ---------- rutinler ----------
     Tam: hepsi. Yarım: önemli + sağlık + saatli rutinler kalır. Düşük: önemli + sağlık rutinleri kalır.
     Kalmayanlar "yarına" olarak işaretlenir (silinmez; tiklenmişse yapılmış sayılır ve kalır). */
  var HEALTH_RX = /(vitamin|ilaç|ilac|kahvalt|yemek|öğün|ogun|su iç|su ic|uyku|yat|protein|takviye|kreatin|diş|dis )/i;
  function routineScore(r, pins){
    return ((pins || []).indexOf(r.id) !== -1 ? 3 : 0) + (HEALTH_RX.test(r.name || '') ? 2 : 0) + (r.time ? 1 : 0);
  }
  function adaptRoutines(list, energy, opts){
    opts = opts || {};
    var zone = zoneOf(energy), done = opts.doneIds || [], pins = opts.pins || [];
    var keep = [], later = [];
    (list || []).forEach(function(r){
      if (zone === 'tam' || done.indexOf(r.id) !== -1){ keep.push(r); return; }
      var s = routineScore(r, pins);
      var stays = s >= 3 || (zone === 'yarim' ? s >= 1 : s >= 2);
      (stays ? keep : later).push(r);
    });
    return { zone:zone, keep:keep, later:later };
  }

  /* ---------- hazır olma önerisi: uyku, HRV, dinlenik nabız, ruh hali, kas yorgunluğu ----------
     Sadece öneri; kullanıcı dokunursa uygulanır. Hiç veri yoksa null. */
  function fmtNum(n){ return String(Math.round(n * 10) / 10).replace('.', ','); }
  function suggestEnergy(o){
    o = o || {};
    var score = 100, reasons = [], any = false, goal = o.sleepGoal || 8;
    if (typeof o.sleepHours === 'number' && o.sleepHours > 0){
      any = true;
      var miss = goal - o.sleepHours;
      if (miss >= 2.5){ score -= 45; reasons.push(fmtNum(o.sleepHours) + ' sa uyku'); }
      else if (miss >= 1){ score -= 22; reasons.push(fmtNum(o.sleepHours) + ' sa uyku'); }
    }
    if (o.hrv > 0 && o.hrvAvg > 0){ any = true; if (o.hrv < o.hrvAvg * 0.85){ score -= 18; reasons.push('HRV ortalamanın altında'); } }
    if (o.rhr > 0 && o.rhrAvg > 0){ any = true; if (o.rhr >= o.rhrAvg + 5){ score -= 15; reasons.push('dinlenik nabız yüksek'); } }
    if (o.mood >= 1 && o.mood <= 5){ any = true; if (o.mood <= 2){ score -= 20; reasons.push('ruh hali düşük'); } }
    if (typeof o.tiredShare === 'number' && o.tiredShare >= 0){
      any = true;
      if (o.tiredShare >= 0.5){ score -= 20; reasons.push('bugünkü kaslar hâlâ yorgun'); }
      else if (o.tiredShare >= 0.25){ score -= 8; reasons.push('bazı kaslar yorgun'); }
    }
    if (!any) return null;
    var e = score >= 67 ? 100 : score >= 34 ? 50 : 15;
    return { energy:e, zone:zoneOf(e), score:Math.max(0, score), reasons:reasons };
  }

  /* ---------- Türkçe hızlı ekleme ayrıştırıcısı ----------
     "yarın 18:00 bacak", "10 dk yürüyüş", "cuma akşam 7 koşu 30 dk", "her gün 22:30 vitamin",
     "hafta içi 07:00 su iç", "haftaya salı push", "12 ocak diş hekimi", "3 gün sonra izin"
     dönüş: null (anlamlı bir şey yoksa) ya da
       { kind:'workout'|'agenda'|'routine', dateKey, dayOffset, time, workoutType, generic, durationMin,
         text, routineDays, period } */
  var MONTH_STEMS = ['ocak','subat','mart','nisan','mayis','haziran','temmuz','agustos','eylul','ekim','kasim','aralik'];
  var DAY_ORDER = [['pazartesi',1],['cumartesi',6],['carsamba',3],['persembe',4],['pazar',0],['sali',2],['cuma',5]];
  var TYPE_WORDS = {
    push:'push', itme:'push',
    pull:'pull', cekme:'pull',
    bacak:'legs', leg:'legs', legs:'legs',
    upper:'upper',
    dinlenme:'rest', dinlen:'rest', izin:'rest', off:'rest', rest:'rest', istirahat:'rest'
  };
  var GENERIC_WORDS = { spor:1, gym:1, salon:1, antrenman:1, antreman:1, idman:1, antrenmani:1, idmani:1, workout:1, fitness:1 };
  var FILLER_AFTER_TYPE = { gunu:1, gun:1, antrenmani:1, antrenman:1, idmani:1, idman:1, antreman:1, gym:1, spor:1 };

  function deaccent(s){
    return s.replace(/[çÇ]/g, 'c').replace(/[ğĞ]/g, 'g').replace(/[ıIİ]/g, 'i').replace(/[öÖ]/g, 'o').replace(/[şŞ]/g, 's').replace(/[üÜ]/g, 'u').replace(/[âÂ]/g, 'a').replace(/[îÎ]/g, 'i').replace(/[ûÛ]/g, 'u');
  }
  function normTok(t){
    return deaccent(String(t).toLocaleLowerCase('tr-TR')).replace(/[’'`´]/g, '').replace(/^[,.;:!?()"]+|[,.;:!?()"]+$/g, '');
  }
  /* izin verilen ekler: "cumaya", "salıdan", "pazartesi'ye", "yarına", "yarınki" */
  var SUFFIX_RX = /^(ya|ye|a|e|da|de|ta|te|dan|den|tan|ten|ki|yi|yu|u|i|ndan|nden|nki)?$/;
  function stemMatch(tok, stem){ return tok.indexOf(stem) === 0 && SUFFIX_RX.test(tok.slice(stem.length)); }
  function dayIndexOf(tok){
    for (var i = 0; i < DAY_ORDER.length; i++){ if (stemMatch(tok, DAY_ORDER[i][0])) return DAY_ORDER[i][1]; }
    return -1;
  }
  function pad2(n){ return (n < 10 ? '0' : '') + n; }
  function keyOf(d){ return d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate()); }
  function addDays(d, n){ return new Date(d.getFullYear(), d.getMonth(), d.getDate() + n); }
  function trCap(s){ return s ? s.charAt(0).toLocaleUpperCase('tr-TR') + s.slice(1) : s; }

  function parseQuick(raw, now){
    var text = String(raw == null ? '' : raw).replace(/\s+/g, ' ').trim();
    if (!text || text.length > 300) return null;
    now = (now instanceof Date && !isNaN(now)) ? now : new Date();
    var today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    var toks = text.split(' ');
    var N = toks.map(normTok);
    var used = toks.map(function(){ return false; });
    function use(i){ if (i >= 0 && i < used.length) used[i] = true; }
    function free(i){ return i >= 0 && i < N.length && !used[i]; }
    var res = { kind:null, dateKey:null, dayOffset:0, time:null, workoutType:null, generic:false, durationMin:null, text:'', routineDays:null, period:null };
    var date = null, nextWeek = false, dayIdx = -1, strictDay = false;
    var i, t, t2;

    /* 1) tekrar: her gün / hafta içi / hafta sonu / her sabah / her <gün> (ve <gün>) / "<gün> ve <gün> günleri" */
    for (i = 0; i < N.length; i++){
      if (!free(i)) continue;
      t = N[i]; t2 = N[i + 1] || '';
      if ((t === 'her' && (t2 === 'gun' || t2 === 'gunu')) || t === 'hergun'){ res.routineDays = [0,1,2,3,4,5,6]; use(i); if (t === 'her') use(i + 1); continue; }
      if ((t === 'hafta' && /^(ici|icinde|icleri)$/.test(t2)) || /^(haftaici|haftaicinde|haftaicleri)$/.test(t)){ res.routineDays = [1,2,3,4,5]; use(i); if (t === 'hafta') use(i + 1); continue; }
      if ((t === 'hafta' && /^(sonu|sonlari)$/.test(t2)) || /^(haftasonu|haftasonlari)$/.test(t)){ res.routineDays = [0,6]; use(i); if (t === 'hafta') use(i + 1); continue; }
      if (t === 'her' && /^(sabah|aksam|gece)$/.test(t2)){ res.routineDays = [0,1,2,3,4,5,6]; res.period = t2; use(i); use(i + 1); continue; }
      if (/^(sabahlari|aksamlari|geceleri)$/.test(t)){ res.routineDays = [0,1,2,3,4,5,6]; res.period = t === 'sabahlari' ? 'sabah' : t === 'aksamlari' ? 'aksam' : 'gece'; use(i); continue; }
      if (t === 'her' && dayIndexOf(t2) !== -1){
        var ds = [dayIndexOf(t2)]; use(i); use(i + 1);
        var j = i + 2;
        while (j < N.length){
          if ((N[j] === 've' || N[j] === 'ile') && dayIndexOf(N[j + 1] || '') !== -1){ ds.push(dayIndexOf(N[j + 1])); use(j); use(j + 1); j += 2; }
          else if (dayIndexOf(N[j]) !== -1 && /,$/.test(toks[j - 1])){ ds.push(dayIndexOf(N[j])); use(j); j += 1; }
          else break;
        }
        res.routineDays = (res.routineDays || []).concat(ds);
        continue;
      }
      if (t === 'gunleri' || t === 'gunlerinde'){
        var prev = [];
        for (var p = 0; p < i; p++){ if (free(p) && dayIndexOf(N[p]) !== -1) prev.push(p); }
        if (prev.length){
          res.routineDays = prev.map(function(p2){ use(p2); return dayIndexOf(N[p2]); });
          for (var p3 = prev[0]; p3 < i; p3++){ if (free(p3) && (N[p3] === 've' || N[p3] === 'ile')) use(p3); }
          use(i);
        }
      }
    }
    if (res.routineDays){ res.routineDays = res.routineDays.filter(function(x, k, arr){ return arr.indexOf(x) === k; }).sort(); }

    /* 1b) kayıt: "7 saat uyudum", "uyku 6,5 sa", "2 bardak su", "500 ml su", "1,5 lt su", "8000 adım" */
    var log = parseLog(N, toks, used);
    if (log) res.log = log;

    /* 2) tarih */
    if (!res.routineDays){
      for (i = 0; i < N.length; i++){
        if (!free(i)) continue;
        var w = N[i], w2 = N[i + 1] || '', w3 = N[i + 2] || '';
        if (stemMatch(w, 'bugun')){ date = today; use(i); continue; }
        if (w === 'bu' && stemMatch(w2, 'gun')){ date = today; use(i); use(i + 1); continue; }
        if (w === 'bu' && /^(aksam|sabah|gece|oglen)$/.test(w2)){ date = today; use(i); continue; }
        if (w === 'bu' && dayIndexOf(w2) !== -1){ use(i); continue; }
        if (stemMatch(w, 'yarin')){ date = addDays(today, 1); use(i); continue; }
        if (w === 'dun' || w === 'dunku' || w === 'dunden'){ date = addDays(today, -1); use(i); continue; }
        if ((w === 'obur' || w === 'obir' || w === 'ertesi') && stemMatch(w2, 'gun')){ date = addDays(today, 2); use(i); use(i + 1); continue; }
        if (stemMatch(w, 'oburgun')){ date = addDays(today, 2); use(i); continue; }
        if (/^\d{1,2}$/.test(w) && (w2 === 'gun' || w2 === 'hafta') && /^sonra(ya|ki)?$/.test(w3)){
          date = addDays(today, Number(w) * (w2 === 'hafta' ? 7 : 1)); use(i); use(i + 1); use(i + 2); continue;
        }
        if (stemMatch(w, 'haftaya')){ nextWeek = true; use(i); continue; }
        if ((w === 'gelecek' || w === 'onumuzdeki') && stemMatch(w2, 'hafta')){ nextWeek = true; use(i); use(i + 1); continue; }
        if ((w === 'gelecek' || w === 'onumuzdeki') && dayIndexOf(w2) !== -1){ strictDay = true; use(i); continue; }
        if (dayIndexOf(w) !== -1 && dayIdx === -1){ dayIdx = dayIndexOf(w); use(i); if (w2 === 'gunu' || w2 === 'gun') use(i + 1); continue; }
        if (/^\d{1,2}$/.test(w)){
          var mi = -1;
          for (var m = 0; m < MONTH_STEMS.length; m++){ if (stemMatch(w2, MONTH_STEMS[m])){ mi = m; break; } }
          if (mi !== -1){
            var dd = Number(w), cand = new Date(today.getFullYear(), mi, dd);
            if (dd >= 1 && cand.getMonth() === mi){
              if (cand < today) cand = new Date(today.getFullYear() + 1, mi, dd);
              date = cand; use(i); use(i + 1); continue;
            }
          }
        }
        var md = w.match(/^(\d{1,2})\/(\d{1,2})(?:\/(\d{2}|\d{4}))?$/);
        if (md){
          var y = md[3] ? (md[3].length === 2 ? 2000 + Number(md[3]) : Number(md[3])) : today.getFullYear();
          var mo = Number(md[2]) - 1, da = Number(md[1]), c2 = new Date(y, mo, da);
          if (c2.getMonth() === mo && c2.getDate() === da){
            if (!md[3] && c2 < today) c2 = new Date(y + 1, mo, da);
            date = c2; use(i); continue;
          }
        }
      }
      if (dayIdx !== -1){
        if (nextWeek){
          /* haftaya salı: gelecek haftanın (Pzt-Paz) salısı */
          var dow = today.getDay(), monday = addDays(today, -(dow === 0 ? 6 : dow - 1));
          date = addDays(monday, 7 + (dayIdx === 0 ? 6 : dayIdx - 1));
        } else {
          var diff = (dayIdx - today.getDay() + 7) % 7;
          if (diff === 0 && strictDay) diff = 7;
          date = addDays(today, diff);
        }
      } else if (nextWeek && !date){
        date = addDays(today, 7);
      }
    }

    /* 3) süre: "10 dk", "10dk", "45 dakika", "1 saat", "1,5 saat", "yarım saat", "2sa" */
    for (i = 0; i < N.length; i++){
      if (!free(i) || res.durationMin) continue;
      var x = N[i], x2 = N[i + 1] || '', xRaw = toks[i];
      var mm = x.match(/^(\d{1,3})(dk|dak|dakika|dakikalik|min)$/);
      if (mm){ res.durationMin = Number(mm[1]); use(i); continue; }
      if (/^\d{1,3}$/.test(x) && /^(dk|dak|dakika|dakikalik|min)$/.test(x2)){ res.durationMin = Number(x); use(i); use(i + 1); continue; }
      var xh = String(xRaw).replace(/[.,;:!?]+$/, '');
      if (/^\d{1,2}([.,]5)?$/.test(xh) && /^(saat|sa|saatlik)$/.test(x2) && N[i - 1] !== 'saat'){
        res.durationMin = Math.round(Number(xh.replace(',', '.')) * 60); use(i); use(i + 1); continue;
      }
      if (x === 'yarim' && /^(saat|saatlik)$/.test(x2)){ res.durationMin = 30; use(i); use(i + 1); continue; }
      var mh = x.match(/^(\d{1,2})(sa|saat)$/);
      if (mh){ res.durationMin = Number(mh[1]) * 60; use(i); continue; }
    }
    if (res.durationMin !== null && !(res.durationMin > 0 && res.durationMin <= 600)) res.durationMin = null;

    /* 4) saat: "18:00", "18.30", "saat 6", "7'de", "akşam 7", "sabah 8:30", "öğlen" */
    var period = res.period, bareSuffix = false;
    for (i = 0; i < N.length; i++){
      if (!free(i)) continue;
      var z = N[i], zRaw = String(toks[i]).replace(/[’'`´]/g, '').toLocaleLowerCase('tr-TR');
      if (/^(sabah|aksam|gece|oglen|ogle|ogleden)$/.test(z)){
        var nx = N[i + 1] || '';
        if (z === 'ogleden' && /^sonra/.test(nx)){ period = 'oglesonra'; use(i); use(i + 1); continue; }
        if ((/^\d/.test(nx) && !/^(dk|dak|dakika|saat|sa)$/.test(N[i + 2] || '')) || nx === 'saat'){ period = z === 'ogle' ? 'oglen' : z; use(i); continue; }
        if (!period) period = z === 'ogle' ? 'oglen' : z; /* tek başına: metinde kalır, rutin grubunu belirler */
        continue;
      }
      var hmm = zRaw.match(/^([01]?\d|2[0-3])[:.]([0-5]\d)(de|da|te|ta|e|a|ye|ya|den|dan|ten|tan)?[,.;!?]?$/);
      if (hmm && !res.time){ res.time = pad2(Number(hmm[1])) + ':' + hmm[2]; use(i); if (free(i - 1) && N[i - 1] === 'saat') use(i - 1); continue; }
      if (z === 'saat' && /^([01]?\d|2[0-3])(de|da|te|ta|e|a|ye|ya)?$/.test(N[i + 1] || '') && !/^(dk|dakika|saat)$/.test(N[i + 2] || '') && !res.time){
        res.time = pad2(Number((N[i + 1]).match(/^\d+/)[0])) + ':00'; use(i); use(i + 1); continue;
      }
      var hs = zRaw.match(/^([01]?\d|2[0-3])(de|da|te|ta)[,.;!?]?$/);
      if (hs && !res.time){ res.time = pad2(Number(hs[1])) + ':00'; bareSuffix = true; use(i); continue; }
      if (/^([01]?\d|2[0-3])$/.test(z) && /^(sabah|aksam|gece|oglen|ogle|sonra)$/.test(N[i - 1] || '') && !/^(dk|dak|dakika|saat|sa)$/.test(N[i + 1] || '') && !res.time){
        res.time = pad2(Number(z)) + ':00'; use(i); continue;
      }
    }
    if (res.time){
      var h = Number(res.time.slice(0, 2)), mnt = res.time.slice(3);
      if ((period === 'aksam' || period === 'oglesonra') && h >= 1 && h < 12) h += 12;
      else if (period === 'gece' && h >= 7 && h < 12) h += 12;
      else if (period === 'oglen' && h >= 1 && h <= 5) h += 12;
      else if (!period && bareSuffix && h >= 1 && h <= 6) h += 12; /* "6'da spor" çoğunlukla 18:00 demektir */
      res.time = pad2(h) + ':' + mnt;
    } else if (period === 'oglen'){
      for (i = 0; i < N.length; i++){ if (free(i) && /^(oglen|ogle)$/.test(N[i])){ res.time = '12:00'; use(i); break; } }
    }
    res.period = period || null;

    /* 5) antrenman türü */
    for (i = 0; i < N.length; i++){
      if (!free(i)) continue;
      var k = N[i], k2 = N[i + 1] || '';
      if ((k === 'ust' || k === 'alt') && /^(vucut|beden)/.test(k2)){
        if (!res.workoutType){ res.workoutType = k === 'ust' ? 'upper' : 'legs'; use(i); use(i + 1); if (FILLER_AFTER_TYPE[N[i + 2] || '']) use(i + 2); }
        continue;
      }
      var base = k.replace(/(gunu|antrenmani|idmani)$/, '');
      var tw = TYPE_WORDS[k] || (base !== k ? TYPE_WORDS[base] : null);
      if (tw){
        if (res.workoutType) continue;
        res.workoutType = tw; use(i);
        if (FILLER_AFTER_TYPE[k2]) use(i + 1);
        continue;
      }
      if (GENERIC_WORDS[k]){ res.generic = true; use(i); if (FILLER_AFTER_TYPE[k2] && k2 !== k) use(i + 1); continue; }
    }

    /* 6) kalan metin */
    var rest = [];
    toks.forEach(function(tk, i2){ if (!used[i2]) rest.push(tk); });
    var leftover = rest.join(' ').replace(/^(?:ve|ile)\s+/i, '').replace(/\s+(?:ve|ile)$/i, '')
      .replace(/^[-–,:;.]+\s*/, '').replace(/\s*[-–,:;]+$/, '').replace(/\s{2,}/g, ' ').trim();
    if (/^[-–,:;.!?]*$/.test(leftover)) leftover = '';

    var dt = date || today;
    res.hasDate = !!date;
    if (res.log && !res.routineDays){
      res.kind = 'log';
      res.dateKey = keyOf(dt);
      res.dayOffset = Math.round((dt - today) / 86400000);
      res.text = trCap(leftover);
      return res;
    }
    if (res.routineDays && res.routineDays.length){
      if (!leftover && !res.workoutType && !res.generic) return null;
      res.kind = 'routine';
      res.dateKey = null; res.dayOffset = null;
    } else {
      res.routineDays = null;
      res.dateKey = keyOf(dt);
      res.dayOffset = Math.round((dt - today) / 86400000);
      if (res.workoutType && !leftover && !res.durationMin) res.kind = 'workout';
      else if (leftover || res.generic || res.workoutType || res.durationMin) res.kind = 'agenda';
      else return null;
    }
    res.text = trCap(leftover);
    return res;
  }

  /* sağlık kaydı kalıpları: bulunan sözcükler kullanıldı olarak işaretlenir */
  function numTr(x){ var n = Number(String(x).replace(',', '.')); return isFinite(n) ? n : NaN; }
  function parseLog(N, toks, used){
    var raw = function(i){ return String(toks[i] || '').replace(/[.;!?]+$/, '').replace(/,$/, ''); };
    var isNum = function(i){ return /^\d{1,5}([.,]\d{1,2})?$/.test(raw(i)); };
    for (var i = 0; i < N.length; i++){
      if (used[i]) continue;
      var a = N[i], b = N[i + 1] || '', c = N[i + 2] || '';
      /* uyku */
      if (isNum(i) && /^(saat|sa)$/.test(b) && /^(uyudum|uyku|uyumusum|uyudu)$/.test(c)){
        var h1 = numTr(raw(i)); if (h1 > 0 && h1 <= 16){ used[i] = used[i + 1] = used[i + 2] = true; return { sleepHours: Math.round(h1 * 2) / 2 }; }
      }
      if (/^(uyku|uyudum)$/.test(a) && isNum(i + 1) && /^(saat|sa)$/.test(N[i + 2] || '')){
        var h2 = numTr(raw(i + 1)); if (h2 > 0 && h2 <= 16){ used[i] = used[i + 1] = used[i + 2] = true; return { sleepHours: Math.round(h2 * 2) / 2 }; }
      }
      /* su */
      if (isNum(i) && /^(bardak|su bardagi)$/.test(b) && /^su(yu)?$/.test(c)){
        var g = numTr(raw(i)); if (g > 0 && g <= 20){ used[i] = used[i + 1] = used[i + 2] = true; return { waterMl: Math.round(g * 250) }; }
      }
      if (isNum(i) && /^(ml|lt|l|litre)$/.test(b) && /^su(yu)?$/.test(c)){
        var v = numTr(raw(i)), ml = b === 'ml' ? v : v * 1000;
        if (ml >= 50 && ml <= 6000){ used[i] = used[i + 1] = used[i + 2] = true; return { waterMl: Math.round(ml) }; }
      }
      var mlm = a.match(/^(\d{2,4})ml$/);
      if (mlm && /^su(yu)?$/.test(b)){ var v2 = Number(mlm[1]); if (v2 >= 50 && v2 <= 6000){ used[i] = used[i + 1] = true; return { waterMl: v2 }; } }
      if (a === 'su' && isNum(i + 1) && /^(ml|lt|l|litre|bardak)$/.test(N[i + 2] || '')){
        var v3 = numTr(raw(i + 1)), u = N[i + 2], ml3 = u === 'ml' ? v3 : u === 'bardak' ? v3 * 250 : v3 * 1000;
        if (ml3 >= 50 && ml3 <= 6000){ used[i] = used[i + 1] = used[i + 2] = true; return { waterMl: Math.round(ml3) }; }
      }
      /* adım */
      if (/^\d{3,6}$/.test(raw(i).replace(/\./g, '')) && /^adim$/.test(b)){
        var st = Number(raw(i).replace(/\./g, '')); if (st > 0 && st <= 100000){ used[i] = used[i + 1] = true; return { steps: st }; }
      }
    }
    return null;
  }
  /* "ders 10'da, cuma ödev teslimi, bu akşam 1 saat çalış": virgüllü bir satır, parçaların en az
     ikisi kendi başına tarih/saat/süre/tür taşıyorsa ayrı maddelere bölünür; yoksa tek madde kalır. */
  function splitSmart(raw, now){
    var s = String(raw || '').trim();
    if (s.indexOf(',') === -1) return [s];
    var parts = s.split(/\s*,\s*/).filter(Boolean);
    if (parts.length < 2) return [s];
    var marked = parts.filter(function(p){
      var q = parseQuick(p, now);
      return q && (q.time || q.durationMin || q.workoutType || q.log || q.routineDays || q.dayOffset !== 0);
    }).length;
    return marked >= 2 ? parts : [s];
  }

  function fmtDur(min){
    if (min < 60) return min + ' dk';
    var h = Math.floor(min / 60), m = min % 60;
    return h + ' sa' + (m ? ' ' + m + ' dk' : '');
  }
  /* plan maddesi için okunur metin: "Yürüyüş · 10 dk", "Bacak antrenmanı" */
  function agendaText(p, typeLabel){
    if (!p) return '';
    var t = p.text || '';
    if (!t && ((p.workoutType && p.workoutType !== 'rest') || p.generic)) t = typeLabel ? typeLabel + ' antrenmanı' : 'Antrenman';
    if (!t && p.workoutType === 'rest') t = 'Dinlenme';
    if (p.durationMin) t = (t ? t + ' · ' : '') + fmtDur(p.durationMin);
    return t;
  }
  /* "Kafamı boşalt": satır satır (ya da ; ile) yazılanları tek tek ayrıştır */
  function parseMany(raw, now){
    var out = [];
    String(raw || '').split(/\n|;|•/).map(function(s){ return s.replace(/^\s*(?:[-*–]|\d{1,2}[.)])\s+/, '').trim(); })
      .filter(Boolean).forEach(function(line){ splitSmart(line, now).forEach(function(part){ out.push(part); }); });
    return out.slice(0, 40).map(function(line){ return { line:line, p:parseQuick(line, now) }; });
  }
  /* gün adına ayrılma eki: Pazartesi’den, Salı’dan, Çarşamba’dan, Perşembe’den, Cuma’dan, Cumartesi’den, Pazar’dan */
  var FROM_SUFFIX = { 0:'’dan', 1:'’den', 2:'’dan', 3:'’dan', 4:'’den', 5:'’dan', 6:'’den' };
  function fromDayLabel(dayName, dow){ return String(dayName || '') + (FROM_SUFFIX[dow] || '’den'); }

  /* ---------- kaydırıcı (pil) ----------
     Yerleşik <input type=range> (klavye, ekran okuyucu ve dokunmatik hazır); görünüm ona bağlanır.
     Sürüklerken yalnızca görünüm güncellenir; bırakınca (change) yapışma uygulanıp onCommit çağrılır. */
  function paint(wrap, v){
    var e = clampEnergy(v), z = zoneOf(e), h = ZONES[z];
    wrap.style.setProperty('--en', String(e));
    wrap.setAttribute('data-zone', z);
    var n = wrap.querySelector('[data-en-num]'); if (n) n.textContent = e;
    var tt = wrap.querySelector('[data-en-title]'); if (tt) tt.textContent = h.title;
    return z;
  }
  function bindSliders(rootEl, onCommit){
    if (!rootEl || !rootEl.querySelectorAll) return;
    Array.prototype.forEach.call(rootEl.querySelectorAll('[data-en-slider]'), function(wrap){
      var input = wrap.querySelector('input[type="range"]');
      if (!input || input._enBound) return;
      input._enBound = true;
      var lastZone = wrap.getAttribute('data-zone');
      input.addEventListener('input', function(){
        var z = paint(wrap, input.value);
        input.setAttribute('aria-valuetext', '%' + clampEnergy(input.value) + ', ' + ZONES[z].label);
        if (z !== lastZone){
          lastZone = z;
          wrap.classList.remove('en-bump'); void wrap.offsetWidth; wrap.classList.add('en-bump');
          try { if (navigator.vibrate) navigator.vibrate(8); } catch(e){}
        }
      });
      /* Parmak/fare: pilin herhangi bir yerine dokunup sürükle (iOS'ta yerleşik kaydırıcı yalnızca tutamaçtan
         sürüklenir, o yüzden işaretçi olaylarını kendimiz işliyoruz). Dikey kaydırma serbest (touch-action: pan-y). */
      var batt = input.parentNode, shell = batt.querySelector('.en-batt-shell') || batt, dragging = false;
      function valAt(x){ var r = shell.getBoundingClientRect(); return clampEnergy(((x - r.left) / Math.max(1, r.width)) * 100); }
      function setLive(v){ if (String(v) === input.value) return; input.value = v; input.dispatchEvent(new Event('input', { bubbles:true })); }
      batt.addEventListener('pointerdown', function(ev){
        if (input.disabled || (ev.pointerType === 'mouse' && ev.button !== 0)) return;
        dragging = true; input._enPointer = true;
        try { batt.setPointerCapture(ev.pointerId); } catch(e){}
        setLive(valAt(ev.clientX));
      });
      batt.addEventListener('pointermove', function(ev){ if (dragging) setLive(valAt(ev.clientX)); });
      function end(){ if (!dragging) return; dragging = false; input.dispatchEvent(new Event('change', { bubbles:true })); }
      batt.addEventListener('pointerup', end);
      batt.addEventListener('pointercancel', end);
      /* yapışma sadece parmak/fare ile sürüklerken; klavyede her adım tam değerine gider */
      input.addEventListener('change', function(){
        var v = input._enPointer ? snap(input.value) : clampEnergy(input.value);
        input._enPointer = false;
        input.value = v; paint(wrap, v);
        onCommit(wrap.getAttribute('data-key'), v);
      });
    });
  }

  var api = {
    FULL:FULL, MIN:MIN, SNAPS:SNAPS, ZONES:ZONES, MAX_IN:MAX_IN, LOW_MOVE:LOW_MOVE,
    clampEnergy:clampEnergy, zoneOf:zoneOf, snap:snap, headline:headline, storedEnergy:storedEnergy, dayEnergy:dayEnergy,
    looksCompound:looksCompound, pinKey:pinKey, isPinned:isPinned, rankExercises:rankExercises,
    halfSets:halfSets, lowSets:lowSets, adaptDay:adaptDay, planWeek:planWeek,
    adaptRoutines:adaptRoutines, routineScore:routineScore, suggestEnergy:suggestEnergy,
    parseQuick:parseQuick, parseMany:parseMany, splitSmart:splitSmart, agendaText:agendaText, fmtDur:fmtDur, fromDayLabel:fromDayLabel,
    normTok:normTok, keyOf:keyOf, paint:paint, bindSliders:bindSliders
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  if (root) root.EnerjiPlan = api;
})(typeof window !== 'undefined' ? window : null);
