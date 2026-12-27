/* 3D hareket görünümü (hareket sayfası).
 * Oynatıcı ve hareket dosyaları: TalktoFit 3D Exercises (MIT, © 2026 Mustafa Cihat Aykaş),
 * spor aletleri: gym3d (MIT, © 2026 devteamdrew). Oynatıcı tf3d/player.js içinde, sadece
 * 3D görünümlü bir hareket sayfası açılınca yüklenir.
 *
 * index.html hareket sayfasında <div class="tf3d-slot" data-tf3d="..."></div> bırakır; her
 * renderAll() sonunda TF3D.afterRender() çağrılır. Görünüm bir kez kurulur ve yeniden çizimlerde
 * aynı DOM düğümü yuvaya taşınır, böylece WebGL bağlamı korunur. Sayfa kapanınca bağlam bırakılır.
 */
(function(){
  'use strict';
  var INFO = window.TF3D_INFO || {};
  var NAMES = window.TF3D_NAMES || {};
  var REGIONS = window.TF3D_REGIONS || {};
  var DATA = 'tf3d/data';
  var SPEEDS = [[0.25, '0,25×'], [0.5, '0,5×'], [1, '1×']];
  var SEX_KEY = 'spor-defteri-tf3d-sex';
  var playerModule = null;
  var view = null; // { id, el, player, canvas, sex, speed, mistake, wrong, muscle, busy }

  function esc(s){ return String(s == null ? '' : s).replace(/[&<>"']/g, function(c){ return { '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;' }[c]; }); }
  function pct(n){ return '%' + Math.round(n * 100); }

  function byName(name){
    var lc = String(name || '').toLowerCase();
    var keys = Object.keys(NAMES);
    for (var i = 0; i < keys.length; i++) if (keys[i].toLowerCase() === lc) return NAMES[keys[i]];
    var cat = window.EXERCISE_CATALOG || [];
    for (var j = 0; j < cat.length; j++) if (cat[j].tf3d && cat[j].title.toLowerCase() === lc) return cat[j].tf3d;
    return null;
  }

  function loadModule(){
    if (!playerModule){
      playerModule = import('./tf3d/player.js');
      playerModule.catch(function(){ playerModule = null; });
    }
    return playerModule;
  }

  function savedSex(){
    try { return localStorage.getItem(SEX_KEY) === 'female' ? 'female' : 'male'; } catch (e){ return 'male'; }
  }

  function chip(label, attrs, pressed, extra){
    return '<button type="button" class="tf3d-chip' + (extra ? ' ' + extra : '') + '" aria-pressed="' + (pressed ? 'true' : 'false') + '" ' + attrs + '>' + label + '</button>';
  }

  var ICON_PLAY = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5.5v13l11-6.5z" fill="currentColor"/></svg>';
  var ICON_PAUSE = '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="6.5" y="5" width="4" height="14" rx="1.2" fill="currentColor"/><rect x="13.5" y="5" width="4" height="14" rx="1.2" fill="currentColor"/></svg>';
  var ICON_RESET = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 12a8 8 0 1 0 2.4-5.7M4 4v4h4" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>';

  function build(id){
    var info = INFO[id];
    var el = document.createElement('div');
    el.className = 'tf3d';
    el.setAttribute('data-tf3d-view', id);
    el.innerHTML =
      '<div class="tf3d-stage">' +
        '<canvas class="tf3d-canvas" role="img" aria-label="Hareketin 3D canlandırması. Döndürmek için sürükle, yakınlaştırmak için sıkıştır."></canvas>' +
        '<div class="tf3d-sex" role="group" aria-label="Model">' +
          chip('Kadın', 'data-tf3d-sex="female"', false) + chip('Erkek', 'data-tf3d-sex="male"', false) +
        '</div>' +
        '<div class="tf3d-mark" hidden></div>' +
        '<div class="tf3d-status" role="status"><span class="tf3d-spin" aria-hidden="true"></span><span class="tf3d-status-text">3D model yükleniyor…</span></div>' +
        '<div class="tf3d-fab">' +
          '<button type="button" class="tf3d-round" data-tf3d-act="reset" aria-label="Görünümü sıfırla">' + ICON_RESET + '</button>' +
          '<button type="button" class="tf3d-round" data-tf3d-act="play" aria-label="Durdur">' + ICON_PAUSE + '</button>' +
        '</div>' +
      '</div>' +
      '<div class="tf3d-panel">' +
        '<div class="tf3d-row"><span class="tf3d-label">Hız</span><div class="tf3d-seg" role="group" aria-label="Hız">' +
          SPEEDS.map(function(s){ return chip(s[1], 'data-tf3d-speed="' + s[0] + '"', false); }).join('') +
        '</div></div>' +
        (info.x.length ? '<div class="tf3d-block"><span class="tf3d-label">Form</span><div class="tf3d-chips" role="group" aria-label="Form">' +
          chip('<i class="tf3d-dot is-good"></i>Doğru form', 'data-tf3d-mistake=""', true) +
          info.x.map(function(m, i){ return chip('<i class="tf3d-dot is-bad"></i>' + esc(m[2]), 'data-tf3d-mistake="' + i + '"', false); }).join('') +
        '</div>' +
        '<div class="tf3d-compare" hidden><div class="tf3d-seg" role="group" aria-label="Karşılaştır">' +
          chip('Hatalı', 'data-tf3d-wrong="1"', true) + chip('Doğrusu', 'data-tf3d-wrong="0"', false) +
        '</div><span class="tf3d-compare-note"></span></div></div>' : '') +
        '<div class="tf3d-block"><span class="tf3d-label">Kaslar <small>Birine dokun, sadece o kas renklensin</small></span><div class="tf3d-chips" role="group" aria-label="Kaslar">' +
          chip('Tümü', 'data-tf3d-muscle="0"', true) +
          info.m.map(function(m, i){ return chip('<i class="tf3d-bar" style="--w:' + Math.round(m[1] * 100) + '%"></i>' + esc(m[0]) + ' <small>' + pct(m[1]) + '</small>', 'data-tf3d-muscle="' + (i + 1) + '"', false); }).join('') +
        '</div></div>' +
        '<p class="tf3d-credit">Sürükleyerek döndür, iki parmakla yakınlaştır. 3D: <a href="https://github.com/cihataykas/talktofit-3d-exercises" target="_blank" rel="noopener">TalktoFit</a> (MIT), aletler: <a href="https://github.com/devteamdrew/gym3d" target="_blank" rel="noopener">gym3d</a> (MIT).</p>' +
      '</div>';
    return el;
  }

  function status(text, kind){
    if (!view) return;
    var box = view.el.querySelector('.tf3d-status');
    if (!text){ box.hidden = true; return; }
    box.hidden = false;
    box.className = 'tf3d-status' + (kind ? ' is-' + kind : '');
    box.innerHTML = (kind === 'error' ? '' : '<span class="tf3d-spin" aria-hidden="true"></span>') +
      '<span class="tf3d-status-text">' + esc(text) + '</span>' +
      (kind === 'error' ? '<button type="button" class="tf3d-retry" data-tf3d-act="retry">Tekrar dene</button>' : '');
  }

  function press(){
    if (!view) return;
    var el = view.el, info = INFO[view.id];
    el.querySelectorAll('[data-tf3d-sex]').forEach(function(b){ b.setAttribute('aria-pressed', String(b.getAttribute('data-tf3d-sex') === view.sex)); });
    el.querySelectorAll('[data-tf3d-speed]').forEach(function(b){ b.setAttribute('aria-pressed', String(Number(b.getAttribute('data-tf3d-speed')) === view.speed)); });
    el.querySelectorAll('[data-tf3d-mistake]').forEach(function(b){
      var v = b.getAttribute('data-tf3d-mistake');
      b.setAttribute('aria-pressed', String(v === '' ? view.mistake === null : Number(v) === view.mistake));
    });
    el.querySelectorAll('[data-tf3d-muscle]').forEach(function(b){ b.setAttribute('aria-pressed', String(Number(b.getAttribute('data-tf3d-muscle')) === view.muscle && view.mistake === null)); });
    var cmp = el.querySelector('.tf3d-compare');
    var mark = el.querySelector('.tf3d-mark');
    if (cmp){
      cmp.hidden = view.mistake === null;
      cmp.querySelectorAll('[data-tf3d-wrong]').forEach(function(b){ b.setAttribute('aria-pressed', String((b.getAttribute('data-tf3d-wrong') === '1') === view.wrong)); });
    }
    if (view.mistake !== null){
      var m = info.x[view.mistake];
      var region = REGIONS[m[1]] || m[1];
      mark.hidden = false;
      mark.className = 'tf3d-mark ' + (view.wrong ? 'is-bad' : 'is-good');
      mark.textContent = (view.wrong ? 'Hatalı: ' : 'Doğrusu: ') + region;
      if (cmp) cmp.querySelector('.tf3d-compare-note').textContent = view.wrong ? 'Kırmızı bölge hatayı gösterir.' : 'Yeşil bölge doğru duruşu gösterir.';
    } else {
      mark.hidden = true;
    }
    var play = el.querySelector('[data-tf3d-act="play"]');
    var playing = !view.player || view.player.playing;
    play.innerHTML = playing ? ICON_PAUSE : ICON_PLAY;
    play.setAttribute('aria-label', playing ? 'Durdur' : 'Oynat');
  }

  function shares(){ return INFO[view.id].m.map(function(m){ return m[1]; }); }

  function accent(){
    var v = getComputedStyle(document.documentElement).getPropertyValue('--bm-p1').trim();
    return v || '#F08A4B';
  }

  function load(){
    var v = view;
    if (!v) return;
    v.busy = true;
    status('3D model yükleniyor…');
    loadModule().then(function(mod){
      if (view !== v) return;
      if (!v.player){
        try {
          v.player = new mod.ExercisePlayer(v.canvas, {
            data: DATA,
            accent: accent(),
            background: null,
            onMuscle: function(hit){
              if (view !== v) return;
              v.mistake = null; v.wrong = false;
              v.muscle = hit === v.muscle ? 0 : hit;
              v.player.compare(null); v.player.select(v.muscle); press();
            }
          });
          v.release = mod.releaseCanvas;
        } catch (e){
          v.busy = false;
          status('3D görünüm bu cihazda açılamadı (WebGL kapalı olabilir).', 'error');
          return;
        }
      }
      v.player.speed = v.speed;
      return v.player.load(v.id, v.sex, shares()).then(function(done){
        if (view !== v || !done) return;
        v.busy = false;
        status('');
        v.mistake = null; v.wrong = false; v.muscle = 0;
        press();
      });
    }).catch(function(err){
      if (view !== v) return;
      if (err && err.name === 'AbortError') return;
      v.busy = false;
      status(navigator.onLine === false ? 'İnternet yok. 3D hareket ilk açılışta indirilir, bağlanınca tekrar dene.' : '3D hareket yüklenemedi. Bağlantını kontrol edip tekrar dene.', 'error');
    });
  }

  function onClick(e){
    var v = view;
    if (!v) return;
    var b = e.target.closest('button');
    if (!b || !v.el.contains(b)) return;
    e.stopPropagation();
    var info = INFO[v.id];
    if (b.hasAttribute('data-tf3d-sex')){
      var sex = b.getAttribute('data-tf3d-sex');
      if (sex === v.sex) return;
      v.sex = sex;
      try { localStorage.setItem(SEX_KEY, sex); } catch (err){}
      press(); load(); return;
    }
    if (b.hasAttribute('data-tf3d-speed')){
      v.speed = Number(b.getAttribute('data-tf3d-speed'));
      if (v.player) v.player.speed = v.speed;
      press(); return;
    }
    if (!v.player || v.busy){
      if (b.getAttribute('data-tf3d-act') === 'retry') load();
      return;
    }
    if (b.hasAttribute('data-tf3d-mistake')){
      var val = b.getAttribute('data-tf3d-mistake');
      if (val === ''){ v.mistake = null; v.wrong = false; v.player.compare(null); v.player.select(v.muscle); }
      else {
        v.mistake = Number(val); v.wrong = true;
        var m = info.x[v.mistake];
        v.player.compare({ id:m[0], region:m[1] }, true);
      }
      if (!v.player.playing) v.player.play();
      press(); return;
    }
    if (b.hasAttribute('data-tf3d-wrong') && v.mistake !== null){
      v.wrong = b.getAttribute('data-tf3d-wrong') === '1';
      var mm = info.x[v.mistake];
      v.player.compare({ id:mm[0], region:mm[1] }, v.wrong);
      press(); return;
    }
    if (b.hasAttribute('data-tf3d-muscle')){
      v.muscle = Number(b.getAttribute('data-tf3d-muscle'));
      if (v.mistake !== null){ v.mistake = null; v.wrong = false; v.player.compare(null); }
      v.player.select(v.muscle);
      press(); return;
    }
    var act = b.getAttribute('data-tf3d-act');
    if (act === 'play'){ if (v.player.playing) v.player.pause(); else v.player.play(); press(); }
    else if (act === 'reset'){ v.mistake = null; v.wrong = false; v.muscle = 0; load(); }
    else if (act === 'retry'){ load(); }
  }

  function create(id){
    var el = build(id);
    view = { id:id, el:el, canvas:el.querySelector('canvas'), player:null, sex:savedSex(), speed:1, mistake:null, wrong:false, muscle:0, busy:false };
    el.addEventListener('click', onClick);
    press();
    return view;
  }

  function dispose(){
    if (!view) return;
    var v = view;
    view = null;
    if (v.player){
      try { v.player.dispose(); } catch (e){}
      try { if (v.release) v.release(v.canvas); } catch (e){}
    }
    v.el.removeEventListener('click', onClick);
    if (v.el.parentNode) v.el.parentNode.removeChild(v.el);
  }

  function afterRender(root){
    var slot = (root || document).querySelector('.tf3d-slot');
    var id = slot && slot.getAttribute('data-tf3d');
    if (!slot || !INFO[id]){ dispose(); return; }
    if (view && view.id !== id) dispose();
    var fresh = !view;
    if (fresh) create(id);
    slot.appendChild(view.el);
    if (fresh) load();
  }

  window.TF3D = {
    forName: byName,
    info: function(id){ return INFO[id] || null; },
    afterRender: afterRender,
    dispose: dispose,
    preload: loadModule
  };
})();
