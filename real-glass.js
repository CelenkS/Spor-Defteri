/* Gerçekçi su bardağı (elle çizilmiş SVG).
 *   RealGlass.svg(lvl, from)       -> bardak; önce "from" doluluğunda çizilir (0..1)
 *   RealGlass.animate(el, from, to) -> doluluğu yumuşakça "to"ya taşır; artışta üstten su akar.
 *   el: svg içindeki [data-anim="water"] öğesi. Hareket azaltma tercihinde animasyon yapılmaz.
 */
(function(){
  'use strict';
  var TOP = 12, BOT = 138, MAXY = 24, XL0 = 15.5, XL1 = 28, XR0 = 104.5, XR1 = 92;
  var uid = 0;
  function xl(y){ return XL0 + (XL1 - XL0) * (y - TOP) / (BOT - TOP); }
  function xr(y){ return XR0 + (XR1 - XR0) * (y - TOP) / (BOT - TOP); }
  function surfY(l){ return BOT - Math.max(0, Math.min(1, l)) * (BOT - MAXY); }
  function f(n){ return n.toFixed(2); }
  /* sıvının gövdesi: yüzeyden tabana, dip köşeleri yuvarlak */
  function liqPath(l){
    if (l <= 0.004) return 'M60 ' + BOT + 'Z';
    var y = surfY(l), a = xl(y), b = xr(y), r = Math.min(7, (BOT - y) / 2);
    return 'M' + f(a) + ' ' + f(y) + 'L' + f(xl(BOT - r)) + ' ' + f(BOT - r) + 'Q' + f(xl(BOT)) + ' ' + BOT + ' ' + f(xl(BOT) + r) + ' ' + BOT +
      'L' + f(xr(BOT) - r) + ' ' + BOT + 'Q' + f(xr(BOT)) + ' ' + BOT + ' ' + f(xr(BOT - r)) + ' ' + f(BOT - r) + 'L' + f(b) + ' ' + f(y) + 'Z';
  }
  function menPath(l){
    var y = surfY(l), a = xl(y), b = xr(y);
    return 'M' + f(a) + ' ' + f(y - 1.6) + 'Q' + f(a + 1.2) + ' ' + f(y + .2) + ' ' + f(a + 4) + ' ' + f(y + 1.6) + 'Q60 ' + f(y + 4.4) + ' ' + f(b - 4) + ' ' + f(y + 1.6) + 'Q' + f(b - 1.2) + ' ' + f(y + .2) + ' ' + f(b) + ' ' + f(y - 1.6);
  }
  function setLevel(svg, l){
    var y = surfY(l), a = xl(y), b = xr(y), on = l > 0.004;
    var p = liqPath(l);
    svg.querySelector('.rg-liq').setAttribute('d', p);
    svg.querySelector('.rg-liq-shade').setAttribute('d', p);
    svg.querySelector('.rg-liq-clip').setAttribute('d', p);
    var s = svg.querySelector('.rg-surf'), m = svg.querySelector('.rg-men');
    s.setAttribute('cx', 60); s.setAttribute('cy', f(y)); s.setAttribute('rx', f((b - a) / 2)); s.setAttribute('ry', '3.4');
    m.setAttribute('d', menPath(l));
    s.style.display = m.style.display = on ? '' : 'none';
    svg.querySelector('.rg-caust').style.opacity = on ? (0.25 + 0.6 * l).toFixed(2) : 0;
    svg.setAttribute('data-lvl', l.toFixed(4));
  }
  function svg(lvl, from){
    var id = 'rg' + (++uid), l = Math.max(0, Math.min(1, +from || 0));
    var outer = 'M12 10 L23.6 146 Q24.6 152 31 152 L89 152 Q95.4 152 96.4 146 L108 10';
    var inner = 'M' + XL0 + ' ' + TOP + ' L' + XL1 + ' ' + BOT + ' L' + XR1 + ' ' + BOT + ' L' + XR0 + ' ' + TOP + ' Z';
    var lp = liqPath(l), sy = surfY(l), hid = l > 0.004 ? '' : ' style="display:none"';
    var bub = '';
    [[42, 0, 1.6], [55, 1.1, 1.1], [68, .5, 1.9], [77, 1.8, 1.3], [49, 2.4, 1], [63, 2.9, 1.4], [72, 3.5, .9]].forEach(function(b, i){
      bub += '<circle class="rg-bub" cx="' + b[0] + '" cy="' + (BOT - 3) + '" r="' + b[2] + '" style="animation-delay:' + b[1] + 's;animation-duration:' + (3.4 + (i % 3) * .7) + 's"/>';
    });
    var out = '<div class="rg" role="img" aria-label="Bardak yüzde ' + Math.round(lvl * 100) + ' dolu">' +
      '<svg viewBox="0 0 120 166" aria-hidden="true" data-anim="water" data-to="' + lvl + '" data-lvl="' + l.toFixed(4) + '">' +
      '<defs>' +
        '<linearGradient id="' + id + 'l" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#8FD0FF" stop-opacity=".78"/><stop offset=".55" stop-color="#3C95EC" stop-opacity=".86"/><stop offset="1" stop-color="#1A5FC4" stop-opacity=".93"/></linearGradient>' +
        '<linearGradient id="' + id + 'h" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#06306E" stop-opacity=".55"/><stop offset=".2" stop-color="#06306E" stop-opacity="0"/><stop offset=".62" stop-color="#fff" stop-opacity=".18"/><stop offset=".78" stop-color="#06306E" stop-opacity="0"/><stop offset="1" stop-color="#06306E" stop-opacity=".5"/></linearGradient>' +
        '<linearGradient id="' + id + 's" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#fff" stop-opacity="0"/><stop offset=".45" stop-color="#fff" stop-opacity=".85"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></linearGradient>' +
        '<linearGradient id="' + id + 'w" x1="0" y1="0" x2="1" y2="0"><stop offset="0" class="rg-wall-e"/><stop offset=".22" class="rg-wall-c"/><stop offset=".78" class="rg-wall-c"/><stop offset="1" class="rg-wall-e"/></linearGradient>' +
        '<linearGradient id="' + id + 'b" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff" stop-opacity=".75"/><stop offset=".35" stop-color="#9DB8D6" stop-opacity=".28"/><stop offset="1" stop-color="#fff" stop-opacity=".55"/></linearGradient>' +
        '<linearGradient id="' + id + 'p" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#BFE5FF" stop-opacity="0"/><stop offset=".25" stop-color="#9AD4FF" stop-opacity=".85"/><stop offset="1" stop-color="#4FA6F5" stop-opacity=".95"/></linearGradient>' +
        '<radialGradient id="' + id + 'c" cx=".5" cy=".5" r=".5"><stop offset="0" stop-color="#4FA6F5" stop-opacity=".55"/><stop offset="1" stop-color="#4FA6F5" stop-opacity="0"/></radialGradient>' +
        '<clipPath id="' + id + 'k"><path class="rg-liq-clip" d="' + lp + '"/></clipPath>' +
      '</defs>' +
      '<ellipse class="rg-shadow" cx="60" cy="156" rx="44" ry="5"/>' +
      '<ellipse class="rg-caust" cx="60" cy="157" rx="34" ry="4.5" fill="url(#' + id + 'c)" style="opacity:' + (l > 0.004 ? (0.25 + 0.6 * l).toFixed(2) : 0) + '"/>' +
      '<path class="rg-back" d="' + inner + '" fill="url(#' + id + 'w)"/>' +
      '<ellipse class="rg-rim-back" cx="60" cy="' + TOP + '" rx="44.5" ry="3.6"/>' +
      '<path class="rg-liq" d="' + lp + '" fill="url(#' + id + 'l)"/>' +
      '<path class="rg-liq-shade" d="' + lp + '" fill="url(#' + id + 'h)"/>' +
      '<g clip-path="url(#' + id + 'k)"><g class="rg-bubs">' + bub + '</g>' +
        '<path class="rg-caustline" d="M44 ' + (BOT - 2) + ' Q60 ' + (BOT - 6) + ' 78 ' + (BOT - 2) + '"/></g>' +
      '<ellipse class="rg-surf" cx="60" cy="' + f(sy) + '" rx="' + f((xr(sy) - xl(sy)) / 2) + '" ry="3.4"' + hid + '/>' +
      '<path class="rg-men" d="' + menPath(l) + '"' + hid + '/>' +
      '<path class="rg-pour" d="" fill="url(#' + id + 'p)"/>' +
      '<path class="rg-base" d="M24.6 ' + (BOT + 1) + ' L95.4 ' + (BOT + 1) + ' L96.3 146 Q95.4 151.6 89 151.6 L31 151.6 Q24.6 151.6 23.7 146 Z" fill="url(#' + id + 'b)"/>' +
      '<path class="rg-base-line" d="M27 ' + (BOT + 1.4) + ' Q60 ' + (BOT + 4) + ' 93 ' + (BOT + 1.4) + '"/>' +
      '<path class="rg-spec" d="M17.6 16 L28.4 132 L33.6 132 L24.2 16 Z" fill="url(#' + id + 's)"/>' +
      '<path class="rg-spec2" d="M98.6 18 L90.6 128"/>' +
      '<path class="rg-inner" d="M' + XL0 + ' ' + (TOP + 2) + ' L' + XL1 + ' ' + (BOT - 1) + ' M' + XR0 + ' ' + (TOP + 2) + ' L' + XR1 + ' ' + (BOT - 1) + '"/>' +
      '<path class="rg-edge" d="' + outer + '"/>' +
      '<ellipse class="rg-rim" cx="60" cy="10" rx="48" ry="4.2"/>' +
      '<path class="rg-rim-hi" d="M20 11.6 Q60 16 100 11.6"/>' +
      '</svg></div>';
    return out;
  }
  function reduce(){ return window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches; }
  function animate(el, from, to){
    var s = el.closest ? (el.tagName.toLowerCase() === 'svg' ? el : el.ownerSVGElement) : el;
    if (!s) return;
    from = Math.max(0, Math.min(1, +from || 0)); to = Math.max(0, Math.min(1, +to || 0));
    if (reduce() || Math.abs(to - from) < 0.0005){ setLevel(s, to); return; }
    var pour = s.querySelector('.rg-pour'), up = to > from, dur = up ? 1250 : 800, t0 = null;
    setLevel(s, from);
    s.classList.toggle('is-pouring', up);
    function ease(k){ return k < .5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2; }
    function step(ts){
      if (!s.isConnected) return;
      if (t0 === null) t0 = ts;
      var k = Math.min(1, (ts - t0) / dur), lv = from + (to - from) * ease(up ? Math.max(0, (k - .12) / .88) : k);
      setLevel(s, lv);
      if (up){
        var y = surfY(lv), top = k < .8 ? -26 : -26 + (y + 26) * ((k - .8) / .2), bot = k < .08 ? -26 + (y + 26) * (k / .08) : y + 1;
        var w0 = 2.6, w1 = 1.7;
        pour.setAttribute('d', bot - top > 1 ? 'M' + f(60 - w0) + ' ' + f(top) + 'L' + f(60 + w0) + ' ' + f(top) + 'L' + f(60 + w1) + ' ' + f(bot) + 'Q60 ' + f(bot + 2) + ' ' + f(60 - w1) + ' ' + f(bot) + 'Z' : '');
      }
      if (k < 1) requestAnimationFrame(step);
      else { pour.setAttribute('d', ''); s.classList.remove('is-pouring'); }
    }
    requestAnimationFrame(step);
  }
  window.RealGlass = { svg:svg, animate:animate, setLevel:setLevel };
})();
