/* Spor Defteri — Apple Watch / Kısayollar "gelen kutusu" (inbox) mantığı.
   Saat ya da Kısayol ana belgeye (sporDefteri/{uid}) HİÇ yazmaz: ana belge uygulama tarafından
   docRef.set(...) ile bütünüyle yazıldığı için saatin yazdığı ezilirdi. Bunun yerine her olay
   sporDefteri/{uid}/inbox/{cid} altına ayrı bir belge olarak düşer; uygulama açıkken bu belgeleri
   okur, deftere işler, kaydeder ve sonra siler.
   Bu dosyadaki fonksiyonlar saftır (DOM/Firebase yok): index.html ve Node testleri (tools/saat) kullanır.
   Kural tarafındaki doğrulama firestore.rules içindedir; buradaki doğrulama onunla aynı sınırları uygular. */
(function (root, factory) {
  var api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.SaatInbox = api;
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var TYPES = ['set', 'workout_start', 'workout_end', 'rest'];
  var SRCS = ['watch', 'shortcut'];
  var ALLOWED_KEYS = ['type', 'exerciseName', 'exerciseId', 'weight', 'reps', 'ts', 'day', 'cid', 'src', 'repeat'];
  var CID_RE = /^[A-Za-z0-9_-]{8,64}$/;
  var DAY_RE = /^(\d{4})-(\d{2})-(\d{2})$/;
  var NUM_STR_RE = /^\d{1,4}([.,]\d{1,3})?$/;
  var CID_CAP = 300;          /* state.inboxCids en fazla bu kadar cid tutar (en yeniler) */
  var MAX_PAST_DAYS = 400;    /* bundan eski güne ait olay geçersiz sayılır */
  var MAX_FUTURE_DAYS = 1;    /* saat dilimi farkları için yarına kadar izin; daha ilerisi bekletilir */
  var MAX_NAME = 120, MAX_EXID = 64, MAX_TS = 40;
  var MENU_SEP = ' · ';

  function pad(n) { return (n < 10 ? '0' : '') + n; }
  function localDayKey(d) { return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); }
  function parseDayKey(k) {
    var m = typeof k === 'string' ? DAY_RE.exec(k) : null;
    if (!m) return null;
    var y = +m[1], mo = +m[2], da = +m[3];
    var d = new Date(y, mo - 1, da);
    if (d.getFullYear() !== y || d.getMonth() !== mo - 1 || d.getDate() !== da) return null;
    return d;
  }
  function dayDiff(fromKey, toKey) {
    var a = parseDayKey(fromKey), b = parseDayKey(toKey);
    if (!a || !b) return NaN;
    return Math.round((Date.UTC(b.getFullYear(), b.getMonth(), b.getDate()) - Date.UTC(a.getFullYear(), a.getMonth(), a.getDate())) / 86400000);
  }
  /* Sayı ya da "62,5" / "62.5" gibi metin. Kısayollar Türkçe yerelde ondalığı virgülle yazdığı için metin de kabul edilir. */
  function parseNumber(v) {
    if (typeof v === 'number') return isFinite(v) ? v : NaN;
    if (typeof v === 'string') {
      var s = v.trim();
      if (!NUM_STR_RE.test(s)) return NaN;
      return parseFloat(s.replace(',', '.'));
    }
    return NaN;
  }
  function parseTs(v) {
    if (v == null) return NaN;
    if (typeof v === 'number') { if (!isFinite(v) || v <= 0) return NaN; return v < 1e11 ? v * 1000 : v; }
    if (typeof v === 'string') { if (!v || v.length > MAX_TS) return NaN; var t = Date.parse(v); return isFinite(t) ? t : NaN; }
    if (typeof v === 'object') {
      if (typeof v.toMillis === 'function') { try { var ms = v.toMillis(); return isFinite(ms) ? ms : NaN; } catch (e) { return NaN; } }
      if (typeof v.seconds === 'number') return v.seconds * 1000 + Math.floor((v.nanoseconds || 0) / 1e6);
    }
    return NaN;
  }
  /* Menü satırı "Chest Press Machine · 60 kg × 8" gelirse sadece hareket adını al. JSON'u bozabilecek karakterleri at. */
  function cleanName(s) {
    if (typeof s !== 'string') return '';
    var i = s.indexOf(MENU_SEP);
    if (i > 0) s = s.slice(0, i);
    return s.replace(/["\\]/g, '').replace(/[\u0000-\u001f]/g, ' ').replace(/\s+/g, ' ').trim();
  }
  function nameKey(s) { return cleanName(s).toLowerCase(); }

  /* Tek bir inbox belgesini doğrular ve normalize eder.
     Dönüş: { ok:true, ev:{...} } ya da { ok:false, err:'...', retry:bool } (retry: belge silinmesin, sonra tekrar denensin) */
  function validateEvent(raw, docId, now) {
    now = now || new Date();
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return { ok: false, err: 'belge nesne değil' };
    var keys = Object.keys(raw);
    for (var i = 0; i < keys.length; i++) if (ALLOWED_KEYS.indexOf(keys[i]) < 0) return { ok: false, err: 'bilinmeyen alan: ' + keys[i] };
    if (typeof raw.cid !== 'string' || !CID_RE.test(raw.cid)) return { ok: false, err: 'cid geçersiz' };
    if (docId != null && docId !== raw.cid) return { ok: false, err: 'belge kimliği cid ile aynı değil' };
    if (TYPES.indexOf(raw.type) < 0) return { ok: false, err: 'tür geçersiz' };
    if (SRCS.indexOf(raw.src) < 0) return { ok: false, err: 'kaynak geçersiz' };
    var ev = { type: raw.type, cid: raw.cid, src: raw.src, name: '', exId: '', weight: 0, reps: 0, repeat: false, ts: null, day: '' };
    if ('exerciseName' in raw) {
      if (typeof raw.exerciseName !== 'string' || raw.exerciseName.length > MAX_NAME) return { ok: false, err: 'hareket adı geçersiz' };
      ev.name = cleanName(raw.exerciseName);
      if (!ev.name) return { ok: false, err: 'hareket adı boş' };
    }
    if ('exerciseId' in raw) {
      if (typeof raw.exerciseId !== 'string' || !raw.exerciseId.length || raw.exerciseId.length > MAX_EXID) return { ok: false, err: 'hareket kimliği geçersiz' };
      ev.exId = raw.exerciseId;
    }
    if ('weight' in raw) {
      var w = parseNumber(raw.weight);
      if (!(w >= 0 && w <= 1000)) return { ok: false, err: 'kilo 0–1000 aralığında olmalı' };
      ev.weight = Math.round(w * 100) / 100;
    }
    if ('reps' in raw) {
      var r = parseNumber(raw.reps);
      if (!(r >= 1 && r <= 200) || Math.floor(r) !== r) return { ok: false, err: 'tekrar 1–200 arası tam sayı olmalı' };
      ev.reps = r;
    }
    if ('repeat' in raw) {
      if (typeof raw.repeat !== 'boolean') return { ok: false, err: 'repeat true/false olmalı' };
      ev.repeat = raw.repeat;
    }
    if ('ts' in raw) {
      var t = parseTs(raw.ts);
      if (!isFinite(t)) return { ok: false, err: 'zaman (ts) okunamadı' };
      ev.ts = t;
    }
    if ('day' in raw) {
      if (!parseDayKey(raw.day)) return { ok: false, err: 'gün YYYY-AA-GG biçiminde olmalı' };
      ev.day = raw.day;
    } else if (ev.ts != null) {
      ev.day = localDayKey(new Date(ev.ts));
    } else {
      return { ok: false, err: 'gün (day) ya da zaman (ts) yok' };
    }
    var diff = dayDiff(localDayKey(now), ev.day);
    if (diff > MAX_FUTURE_DAYS) return { ok: false, err: 'gelecekteki bir gün', retry: true };
    if (diff < -MAX_PAST_DAYS) return { ok: false, err: 'çok eski bir gün' };
    if (ev.type === 'set' && !ev.repeat) {
      if (!ev.name && !ev.exId) return { ok: false, err: 'set için hareket adı ya da kimliği gerekli' };
      if (!('reps' in raw)) return { ok: false, err: 'set için tekrar gerekli' };
    }
    return { ok: true, ev: ev };
  }

  function planItemsForDay(state, dayKey) {
    var d = parseDayKey(dayKey);
    if (!d || !state) return [];
    var day = state.days && state.days[dayKey];
    var type = (day && typeof day.workoutType === 'string' && day.workoutType) || (state.plan && state.plan[d.getDay()]) || 'rest';
    if (type === 'rest') return [];
    var items = state.exercisePlans && state.exercisePlans[type];
    return Array.isArray(items) ? items.filter(function (it) { return it && typeof it.name === 'string'; }) : [];
  }
  function dayTypeFor(state, dayKey) {
    var d = parseDayKey(dayKey);
    var day = state.days && state.days[dayKey];
    return (day && typeof day.workoutType === 'string' && day.workoutType) || (d && state.plan && state.plan[d.getDay()]) || 'rest';
  }

  /* Olayın hareketini bul: önce günün kayıtlı hareketleri (kimlik / plan kimliği / ad), sonra bugünün planı, yoksa yeni giriş. */
  function findOrCreateExercise(state, dayKey, day, ev, newId) {
    var exs = day.exercises;
    var hit = null, i;
    if (ev.exId) {
      for (i = 0; i < exs.length && !hit; i++) if (exs[i] && (exs[i].id === ev.exId || exs[i].sourcePlanId === ev.exId)) hit = exs[i];
    }
    var nk = ev.name ? nameKey(ev.name) : '';
    if (!hit && nk) {
      for (i = 0; i < exs.length && !hit; i++) if (exs[i] && typeof exs[i].name === 'string' && nameKey(exs[i].name) === nk) hit = exs[i];
    }
    if (hit) { if (!Array.isArray(hit.sets)) hit.sets = []; return { ex: hit, created: false }; }
    var plan = planItemsForDay(state, dayKey), pe = null;
    if (ev.exId) for (i = 0; i < plan.length && !pe; i++) if (plan[i].id === ev.exId) pe = plan[i];
    if (!pe && nk) for (i = 0; i < plan.length && !pe; i++) if (nameKey(plan[i].name) === nk) pe = plan[i];
    if (!pe && !ev.name) return null; /* sadece bilinmeyen bir kimlik geldi */
    var ex = pe ? { id: newId(), name: pe.name, sets: [], sourcePlanId: pe.id } : { id: newId(), name: ev.name, sets: [] };
    exs.push(ex);
    return { ex: ex, created: true };
  }

  function rememberCid(state, cid, cap) {
    if (!Array.isArray(state.inboxCids)) state.inboxCids = [];
    if (state.inboxCids.indexOf(cid) < 0) state.inboxCids.push(cid);
    cap = cap || CID_CAP;
    if (state.inboxCids.length > cap) state.inboxCids = state.inboxCids.slice(state.inboxCids.length - cap);
  }
  function normalizeCids(v) {
    if (!Array.isArray(v)) return [];
    var out = v.filter(function (c) { return typeof c === 'string' && CID_RE.test(c); });
    return out.length > CID_CAP ? out.slice(out.length - CID_CAP) : out;
  }
  function normalizeWatchSession(v) {
    if (!v || typeof v !== 'object' || !parseDayKey(v.day) || typeof v.ts !== 'number' || !isFinite(v.ts)) return null;
    return { day: v.day, ts: v.ts };
  }

  /* Gelen kutusu belgelerini state'e işler.
     items: [{ id, data }] (Firestore'dan geldiği sırayla)
     opts: { now, newId(), emptyDay() }
     Dönüş: { applied:[{id,cid,type,day,exId,created,setIndex,reps,weight}], dupes:[id], skipped:[{id,err,retry}], sets, starts, ends, rests, changed } */
  function applyEvents(state, items, opts) {
    opts = opts || {};
    var now = opts.now || new Date();
    var newId = opts.newId || function () { return Date.now().toString(36) + Math.random().toString(36).slice(2, 8); };
    var emptyDay = opts.emptyDay || function () { return { exercises: [] }; };
    var res = { applied: [], dupes: [], skipped: [], sets: 0, starts: 0, ends: 0, rests: 0, changed: false };
    if (!state || typeof state !== 'object') return res;
    if (!state.days || typeof state.days !== 'object') state.days = {};
    if (!Array.isArray(state.inboxCids)) state.inboxCids = [];
    var valid = [];
    (items || []).forEach(function (it, idx) {
      if (!it) return;
      var v = validateEvent(it.data, it.id, now);
      if (!v.ok) { res.skipped.push({ id: it.id, cid: it.data && typeof it.data.cid === 'string' ? it.data.cid : null, err: v.err, retry: !!v.retry }); return; }
      valid.push({ id: it.id, ev: v.ev, idx: idx });
    });
    /* zamana göre sırala (ts yoksa geliş sırası) — "son seti tekrarla" doğru seti bulsun */
    valid.sort(function (a, b) {
      if (a.ev.ts != null && b.ev.ts != null && a.ev.ts !== b.ev.ts) return a.ev.ts - b.ev.ts;
      return a.idx - b.idx;
    });
    var seenNow = {};
    valid.forEach(function (v) {
      var ev = v.ev;
      if (state.inboxCids.indexOf(ev.cid) >= 0 || seenNow[ev.cid]) { res.dupes.push(v.id); return; }
      if (ev.type === 'set') {
        var day = state.days[ev.day];
        if (!day) { day = emptyDay(); }
        if (!Array.isArray(day.exercises)) day.exercises = [];
        var target, set, created = false;
        if (ev.repeat) {
          if (ev.name || ev.exId) {
            var f = findOrCreateExercise(state, ev.day, { exercises: day.exercises.slice() }, ev, newId);
            target = f && !f.created ? f.ex : null;
          } else {
            for (var k = day.exercises.length - 1; k >= 0 && !target; k--) if (day.exercises[k] && Array.isArray(day.exercises[k].sets) && day.exercises[k].sets.length) target = day.exercises[k];
          }
          if (!target || !target.sets.length) { res.skipped.push({ id: v.id, cid: ev.cid, err: 'tekrarlanacak set yok', retry: false }); return; }
          var last = target.sets[target.sets.length - 1];
          set = { reps: last.reps, weight: last.weight };
          if (last.mode) set.mode = last.mode;
        } else {
          var fo = findOrCreateExercise(state, ev.day, day, ev, newId);
          if (!fo) { res.skipped.push({ id: v.id, cid: ev.cid, err: 'hareket bulunamadı', retry: false }); return; }
          target = fo.ex; created = fo.created;
          set = { reps: ev.reps, weight: ev.weight };
        }
        if (!state.days[ev.day]) state.days[ev.day] = day;
        target.sets.push(set);
        res.sets++;
        res.applied.push({ id: v.id, cid: ev.cid, type: 'set', day: ev.day, exId: target.id, exName: target.name, created: created, setIndex: target.sets.length - 1, reps: set.reps, weight: set.weight, ts: ev.ts });
      } else if (ev.type === 'workout_start') {
        state.watchSession = { day: ev.day, ts: ev.ts != null ? ev.ts : now.getTime() };
        res.starts++;
        res.applied.push({ id: v.id, cid: ev.cid, type: ev.type, day: ev.day, ts: state.watchSession.ts });
      } else if (ev.type === 'workout_end') {
        var ws = normalizeWatchSession(state.watchSession), endTs = ev.ts != null ? ev.ts : now.getTime(), mins = null;
        if (ws && ws.day === ev.day) {
          mins = Math.round((endTs - ws.ts) / 60000);
          if (mins >= 1 && mins <= 600) {
            var dd = state.days[ev.day] || (state.days[ev.day] = emptyDay());
            if (!(typeof dd.durationMin === 'number' && dd.durationMin > 0)) dd.durationMin = mins;
          } else mins = null;
        }
        state.watchSession = null;
        res.ends++;
        res.applied.push({ id: v.id, cid: ev.cid, type: ev.type, day: ev.day, ts: endTs, mins: mins });
      } else {
        res.rests++;
        res.applied.push({ id: v.id, cid: ev.cid, type: ev.type, day: ev.day, ts: ev.ts });
      }
      seenNow[ev.cid] = true;
      rememberCid(state, ev.cid);
      res.changed = true;
    });
    return res;
  }

  /* "Geri al": eklenen setleri değerle bulup çıkarır (state arada uzaktan yenilenmiş olabilir, nesne kimliğine güvenilmez).
     cid'ler işlenmiş olarak kalır, yani olay tekrar uygulanmaz. */
  function undoApplied(state, applied) {
    var removed = 0;
    (applied || []).slice().reverse().forEach(function (a) {
      if (a.type !== 'set') return;
      var day = state.days && state.days[a.day];
      if (!day || !Array.isArray(day.exercises)) return;
      var ex = day.exercises.filter(function (x) { return x && x.id === a.exId; })[0];
      if (!ex || !Array.isArray(ex.sets)) return;
      var same = function (s) { return s && Number(s.reps) === Number(a.reps) && Number(s.weight) === Number(a.weight); };
      var idx = same(ex.sets[a.setIndex]) ? a.setIndex : -1;
      if (idx < 0) for (var i = ex.sets.length - 1; i >= 0; i--) if (same(ex.sets[i])) { idx = i; break; }
      if (idx < 0) return;
      ex.sets.splice(idx, 1);
      removed++;
      if (a.created && !ex.sets.length) day.exercises = day.exercises.filter(function (x) { return x !== ex; });
    });
    return removed;
  }

  function fmtKg(w) {
    var r = Math.round(Number(w) * 100) / 100;
    return String(r).replace('.', ',');
  }
  function menuSafe(s) { return cleanName(s).slice(0, 60); }

  /* Saatin / Kısayol'un okuduğu bugünkü özet (widget özetine eklenir). Kısa tutulur.
     opts: { now, typeLabel(typeKey) } */
  function buildWatchSummary(state, opts) {
    opts = opts || {};
    var now = opts.now || new Date();
    var key = localDayKey(now);
    var day = (state.days && state.days[key]) || { exercises: [] };
    var exs = Array.isArray(day.exercises) ? day.exercises.filter(function (x) { return x && typeof x.name === 'string'; }) : [];
    var type = dayTypeFor(state, key);
    var label = (opts.typeLabel && opts.typeLabel(type)) || type;
    var list = [], seen = {};
    var push = function (name, planned, ex) {
      var nk = nameKey(name);
      if (!nk || seen[nk]) return;
      seen[nk] = true;
      list.push({ n: menuSafe(name), s: planned || 0, d: ex && Array.isArray(ex.sets) ? ex.sets.length : 0 });
    };
    planItemsForDay(state, key).forEach(function (pe) {
      var swapped = exs.filter(function (x) { return x.sourcePlanId === pe.id && nameKey(x.name) !== nameKey(pe.name); })[0];
      var ex = swapped || exs.filter(function (x) { return x.sourcePlanId === pe.id || nameKey(x.name) === nameKey(pe.name); })[0];
      push(swapped ? swapped.name : pe.name, Number(pe.sets) > 0 ? Number(pe.sets) : 0, ex);
    });
    exs.forEach(function (x) { push(x.name, 0, x); });
    var recent = false;
    if (!list.length) {
      /* dinlenme günü / boş plan: son kullanılan hareketleri öner ki menü boş kalmasın */
      recent = true;
      var keys = Object.keys(state.days || {}).filter(function (k) { return k < key; }).sort().reverse();
      for (var i = 0; i < keys.length && list.length < 8; i++) {
        var dx = state.days[keys[i]];
        ((dx && dx.exercises) || []).forEach(function (x) { if (x && typeof x.name === 'string' && x.sets && x.sets.length && list.length < 8) push(x.name, 0, null); });
      }
    }
    list = list.slice(0, 15);
    /* hareket başına en son kilo × tekrar (bugün dahil) */
    var need = {}, left = 0;
    list.forEach(function (it) { need[nameKey(it.n)] = it; left++; });
    var allKeys = Object.keys(state.days || {}).filter(function (k) { return k <= key; }).sort().reverse();
    for (var j = 0; j < allKeys.length && left > 0; j++) {
      var dj = state.days[allKeys[j]];
      var ej = (dj && dj.exercises) || [];
      for (var q = ej.length - 1; q >= 0; q--) {
        var x = ej[q];
        if (!x || typeof x.name !== 'string' || !Array.isArray(x.sets) || !x.sets.length) continue;
        var it = need[nameKey(x.name)];
        if (!it || it.r) continue;
        var ls = x.sets[x.sets.length - 1];
        var r = Number(ls && ls.reps), w = Number(ls && ls.weight);
        if (!(r > 0)) continue;
        it.r = r; it.w = isFinite(w) ? w : 0; left--;
      }
    }
    var menu = list.map(function (it) { return it.n + (it.r ? MENU_SEP + fmtKg(it.w) + ' kg × ' + it.r : ''); });
    var head;
    var dateTxt = pad(now.getDate()) + '.' + pad(now.getMonth() + 1);
    if (type === 'rest' && !exs.length) head = dateTxt + ' · Bugün dinlenme günü' + (list.length ? '. Son hareketlerin:' : '.');
    else head = dateTxt + ' · ' + label + ' günü';
    var lines = list.map(function (it) {
      var done = it.s && it.d >= it.s;
      return (done ? '✓ ' : '• ') + it.n + (it.r ? ' — ' + fmtKg(it.w) + ' kg × ' + it.r : '') +
        (it.s ? ' (' + it.d + '/' + it.s + ')' : (it.d ? ' (' + it.d + ' set)' : ''));
    });
    var ex = list.map(function (it) { var o = { n: it.n }; if (it.r) { o.w = it.w; o.r = it.r; } if (it.s) o.s = it.s; if (it.d) o.d = it.d; return o; });
    return {
      today: { day: key, type: type, label: label, recent: recent, ex: ex },
      watchMenu: menu.join('\n'),
      watchText: [head].concat(lines).join('\n')
    };
  }

  return {
    TYPES: TYPES, SRCS: SRCS, ALLOWED_KEYS: ALLOWED_KEYS, CID_RE: CID_RE, CID_CAP: CID_CAP, MENU_SEP: MENU_SEP,
    localDayKey: localDayKey, parseDayKey: parseDayKey, dayDiff: dayDiff, parseNumber: parseNumber, parseTs: parseTs,
    cleanName: cleanName, validateEvent: validateEvent, planItemsForDay: planItemsForDay, applyEvents: applyEvents,
    undoApplied: undoApplied, rememberCid: rememberCid, normalizeCids: normalizeCids, normalizeWatchSession: normalizeWatchSession,
    buildWatchSummary: buildWatchSummary, fmtKg: fmtKg
  };
});
