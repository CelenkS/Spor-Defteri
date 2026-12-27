/* Kardiyo türü animasyonları.
   Her tür için Higgsfield ile üretilmiş özgün bir çizim (poster, WebP) ve ondan türetilmiş 4 sn'lik
   sessiz, kesintisiz döngü video (H.264 MP4) kullanılır: cardio/<tür>.webp, cardio/<tür>.mp4, cardio/<tür>-k.webp.
   Video yalnızca kart ekranda görünürken yüklenir ve oynar; "hareketi azalt" açıkken ya da video
   oynatılamazsa sabit poster görünür. */
(function(){
  var TYPES = ['yurus','kosu','bisiklet','yuzme','ip','eliptik','kurek','merdiven','hiit','futbol','basket','diger'];
  var BASE = 'cardio/';
  function key(t){ return TYPES.indexOf(t) >= 0 ? t : 'diger'; }
  function esc(s){ return String(s == null ? '' : s).replace(/[&<>"']/g, function(c){ return { '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;' }[c]; }); }

  /* Büyük sahne: poster + tembel yüklenen döngü video */
  function stageHtml(type, label){
    var k = key(type);
    return '<div class="ca-stage" data-ca="' + k + '">' +
      '<img class="ca-poster" src="' + BASE + k + '.webp" alt="" width="640" height="476" decoding="async">' +
      '<video class="ca-vid" muted loop playsinline disablepictureinpicture disableremoteplayback preload="none" aria-hidden="true" tabindex="-1" data-src="' + BASE + k + '.mp4"></video>' +
      (label ? '<span class="ca-stage-lbl">' + esc(label) + '</span>' : '') +
    '</div>';
  }
  /* Liste küçük resmi: sadece poster (hafif) */
  function thumbHtml(type){
    var k = key(type);
    return '<img class="ca-thumb-img" src="' + BASE + k + '-k.webp" alt="" width="56" height="42" loading="lazy" decoding="async">';
  }

  var reduceMq = window.matchMedia ? window.matchMedia('(prefers-reduced-motion: reduce)') : null;
  function reduced(){ return !!(reduceMq && reduceMq.matches); }
  var io = null;
  function start(v){
    if (reduced() || !v.isConnected) return;
    if (!v.getAttribute('src')){
      v.addEventListener('error', function(){ v.classList.remove('is-on'); }, { once:true });
      v.addEventListener('playing', function(){ v.classList.add('is-on'); });
      v.muted = true;
      v.setAttribute('src', v.getAttribute('data-src'));
    }
    var p = v.play(); if (p && p.catch) p.catch(function(){ /* otomatik oynatma engellendi: poster kalır */ });
  }
  function stop(v){ try { v.pause(); } catch(e){} }

  /* Her çizimden sonra çağrılır */
  function mount(root){
    if (io) io.disconnect(); /* önceki çizimden kalan (DOM'dan çıkmış) videoları bırak */
    var vids = (root || document).querySelectorAll('.ca-stage .ca-vid');
    if (!vids.length || reduced()) return;
    if (!('IntersectionObserver' in window)){ Array.prototype.forEach.call(vids, start); return; }
    if (!io) io = new IntersectionObserver(function(entries){
      entries.forEach(function(en){
        if (!en.target.isConnected){ io.unobserve(en.target); return; }
        if (en.isIntersecting) start(en.target); else stop(en.target);
      });
    }, { threshold: 0.2 });
    Array.prototype.forEach.call(vids, function(v){ io.observe(v); });
  }
  if (reduceMq && reduceMq.addEventListener) reduceMq.addEventListener('change', function(){
    Array.prototype.forEach.call(document.querySelectorAll('.ca-stage .ca-vid'), function(v){ if (reduced()){ stop(v); v.classList.remove('is-on'); } else start(v); });
  });
  document.addEventListener('visibilitychange', function(){
    if (document.hidden) Array.prototype.forEach.call(document.querySelectorAll('.ca-stage .ca-vid'), stop);
    else mount(document);
  });

  window.CardioAnim = { types: TYPES, stageHtml: stageHtml, thumbHtml: thumbHtml, mount: mount };
  /* eski ad: geriye uyumluluk */
  window.cardioAnimSvg = function(type){ return thumbHtml(type); };
})();
