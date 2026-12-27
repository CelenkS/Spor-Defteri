/* Gerçekçi vücut: grafit/metal manken görseli + body-map.js kas çizimleri üstünde turuncu parlama.
 * Görseller (assets/real/body-*.webp) body-map.js çizimleri referans alınarak üretildi;
 * piksel piksel aynı yerde durur, bu yüzden kas yolları ek dönüşüm olmadan üstüne oturur.
 * Genel API (body-map.js'e dokunmaz, isteyen çağıran kullanır):
 *   BodyReal.render(view, opts)  -> '<div class="bodymap-wrap br-wrap">…<svg>…</svg></div>'
 *     view: 'front' | 'back'
 *     opts.levels  : { slug: 0..1 }  parlama şiddeti (0 = sönük)
 *     opts.attrs   : function(slug) -> ek HTML öznitelikleri (dokunma için, ör. data-action)
 *     opts.static  : true ise kaslar dokunulmaz
 *     opts.label   : aria-label
 *     opts.callout : { slug, title, sub } kasa çizgiyle bağlanan etiket
 *   BodyReal.groupLevels(sets, target) -> { front:{slug:lvl}, back:{slug:lvl} }
 *   BodyReal.GROUPS : kas grubu adı -> [[view, slug], …]
 */
(function(){
  'use strict';
  var IMG = {
    front: { href:'assets/real/body-front.webp', x:40, y:88, w:648, h:1272 },
    back:  { href:'assets/real/body-back.webp',  x:764, y:88, w:648, h:1272 }
  };
  var SKIN = { head:1, hair:1, hands:1, feet:1, ankles:1, knees:1 };
  /* etiket çizgisinin bağlandığı nokta (görüntüde soldaki kas) */
  var ANCHOR = {
    front: { chest:[300,380], obliques:[282,600], abs:[338,560], biceps:[212,452], triceps:[226,450], neck:[340,268], trapezius:[300,296],
             deltoids:[236,352], adductors:[318,770], quadriceps:[278,800], tibialis:[280,1090], calves:[262,1120], forearm:[156,590] },
    back:  { neck:[1050,256], trapezius:[1000,330], deltoids:[948,354], 'upper-back':[1000,480], triceps:[940,480], 'lower-back':[1010,600],
             forearm:[896,619], gluteal:[1000,707], adductors:[1050,830], hamstring:[998,878], calves:[987,1061] }
  };
  /* uygulamanın kısa kas adları (weeklyMuscleSets) -> çizimdeki kaslar */
  var GROUPS = {
    'Göğüs':      [['front','chest']],
    'Sırt':       [['back','upper-back']],
    'Bel':        [['back','lower-back']],
    'Trapez':     [['front','trapezius'],['back','trapezius']],
    'Omuz':       [['front','deltoids'],['back','deltoids']],
    'Biceps':     [['front','biceps']],
    'Triceps':    [['front','triceps'],['back','triceps']],
    'Ön kol':     [['front','forearm'],['back','forearm']],
    'Karın':      [['front','abs'],['front','obliques']],
    'Ön bacak':   [['front','quadriceps'],['front','adductors']],
    'Arka bacak': [['back','hamstring'],['back','adductors']],
    'Kalça':      [['back','gluteal']],
    'Baldır':     [['front','calves'],['front','tibialis'],['back','calves']]
  };
  var uid = 0;

  function groupLevels(sets, target){
    var out = { front:{}, back:{} }, t = target > 0 ? target : 10;
    Object.keys(GROUPS).forEach(function(g){
      var v = +(sets && sets[g]) || 0; if (v <= 0) return;
      var lvl = Math.max(0.2, Math.min(1, v / t));
      GROUPS[g].forEach(function(p){ out[p[0]][p[1]] = Math.max(out[p[0]][p[1]] || 0, lvl); });
    });
    return out;
  }

  function esc(s){ return String(s).replace(/[&<>"]/g, function(c){ return { '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;' }[c]; }); }

  function render(view, opts){
    opts = opts || {};
    var map = window.BODY_MAP && window.BODY_MAP[view], img = IMG[view];
    if (!map || !img) return '';
    var vb = map.viewBox.split(' ').map(Number), id = 'br' + (++uid);
    var levels = opts.levels || {}, glow = '', fire = '', hits = '';
    Object.keys(map.parts).forEach(function(slug){
      if (SKIN[slug]) return;
      var lvl = Math.max(0, Math.min(1, +levels[slug] || 0));
      var at = (!opts.static && opts.attrs) ? (opts.attrs(slug) || '') : '';
      map.parts[slug].forEach(function(d){
        if (lvl > 0){
          glow += '<path d="' + d + '" style="opacity:' + (0.1 + lvl * 0.75).toFixed(2) + '"/>';
          fire += '<path d="' + d + '" style="opacity:' + (0.2 + lvl * 0.8).toFixed(2) + '"/>';
        }
        hits += '<path d="' + d + '" class="br-hit' + (lvl > 0 ? ' is-lit' : '') + '"' + at + '/>';
      });
    });
    var co = opts.callout, coHtml = '', coLine = '';
    if (co && ANCHOR[view] && ANCHOR[view][co.slug]){
      var a = ANCHOR[view][co.slug], bx = vb[0] + 70, by = a[1] + 150;
      if (by > vb[1] + vb[3] - 120) by = a[1] - 150;
      coLine = '<g class="br-co-line"><path d="M' + a[0] + ' ' + a[1] + ' L' + (bx + 40) + ' ' + by + '"/><circle cx="' + a[0] + '" cy="' + a[1] + '" r="9"/></g>';
      coHtml = '<div class="br-co" style="left:' + ((bx - vb[0]) / vb[2] * 100).toFixed(2) + '%;top:' + ((by - vb[1]) / vb[3] * 100).toFixed(2) + '%">' +
        '<b>' + esc(co.title) + '</b><span>' + esc(co.sub) + '</span></div>';
    }
    var label = opts.label || (view === 'front' ? 'Vücudun önü' : 'Vücudun arkası');
    return '<div class="bodymap-wrap br-wrap' + (opts.static ? ' is-static' : '') + (opts.cls ? ' ' + opts.cls : '') + '">' +
      '<svg viewBox="' + map.viewBox + '" class="bodymap-svg br-svg" role="img" aria-label="' + esc(label) + '">' +
        '<defs>' +
          '<linearGradient id="' + id + 'f" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#FFD37A"/><stop offset=".45" stop-color="#FF8A1F"/><stop offset="1" stop-color="#E2470F"/></linearGradient>' +
          '<filter id="' + id + 'g" x="-30%" y="-30%" width="160%" height="160%"><feGaussianBlur stdDeviation="16"/></filter>' +
        '</defs>' +
        '<ellipse class="br-floor" cx="' + (img.x + img.w / 2) + '" cy="' + (img.y + img.h - 6) + '" rx="' + (img.w * 0.3) + '" ry="22"/>' +
        '<image href="' + img.href + '" x="' + img.x + '" y="' + img.y + '" width="' + img.w + '" height="' + img.h + '" preserveAspectRatio="none"/>' +
        (fire ? '<g class="br-fire" fill="url(#' + id + 'f)">' + fire + '</g>' +
                '<g class="br-glow" fill="url(#' + id + 'f)" filter="url(#' + id + 'g)">' + glow + '</g>' : '') +
        '<g class="br-hits">' + hits + '</g>' + coLine +
      '</svg>' + coHtml + '</div>';
  }

  window.BodyReal = { render:render, groupLevels:groupLevels, GROUPS:GROUPS, IMG:IMG };
})();
