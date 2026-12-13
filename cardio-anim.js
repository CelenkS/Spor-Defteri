/* Kardiyo türlerine göre animasyonlu sahneler.
 * Her sahne t (0..1) anı için çizgi/daire listesi döndüren bir fonksiyon. Kareler örneklenir ve
 * SVG <animate> değerleri olarak yazılır; dizler bisiklet, eliptik, kürek ve merdivende ters kinematikle hesaplanır.
 */
(function(){
  var D2R = Math.PI / 180;
  function P(x, y){ return { x:x, y:y }; }
  function add(a, b){ return P(a.x + b.x, a.y + b.y); }
  function dir(deg, len){ return P(Math.cos(deg * D2R) * len, Math.sin(deg * D2R) * len); }
  function lerp(a, b, k){ return a + (b - a) * k; }
  function lerpP(a, b, k){ return P(lerp(a.x, b.x, k), lerp(a.y, b.y, k)); }
  function clamp01(v){ return v < 0 ? 0 : v > 1 ? 1 : v; }
  function ease(v){ v = clamp01(v); return v * v * (3 - 2 * v); }
  /* kalça H, ayak F, uzunluklar; side -1: diz "ileri/yukarı", +1: dirsek "aşağı" */
  function ik(H, F, L1, L2, side){
    var dx = F.x - H.x, dy = F.y - H.y, d = Math.sqrt(dx * dx + dy * dy);
    d = Math.max(Math.abs(L1 - L2) + 0.01, Math.min(L1 + L2 - 0.01, d));
    var base = Math.atan2(dy, dx), off = Math.acos((L1 * L1 + d * d - L2 * L2) / (2 * L1 * d));
    var a = base + side * off;
    return P(H.x + Math.cos(a) * L1, H.y + Math.sin(a) * L1);
  }
  function L(cls, a, b){ return { t:'line', c:cls, x1:a.x, y1:a.y, x2:b.x, y2:b.y }; }
  function C(cls, c, r){ return { t:'circle', c:cls, cx:c.x, cy:c.y, r:r }; }
  function Q(cls, d){ return { t:'path', c:cls, d:d }; }
  /* insan: far (arka) kol ve bacak soluk, sonra gövde, baş, ön kol ve bacak */
  function body(o){
    var out = [];
    if (o.farLeg) out.push(L('ca-far', o.hipF || o.hip, o.farLeg[0]), L('ca-far', o.farLeg[0], o.farLeg[1]));
    if (o.farArm) out.push(L('ca-far', o.sh, o.farArm[0]), L('ca-far', o.farArm[0], o.farArm[1]));
    out.push(L('ca-fig', o.hip, o.sh), C('ca-head', o.head, 9));
    if (o.leg) out.push(L('ca-fig', o.hip, o.leg[0]), L('ca-fig', o.leg[0], o.leg[1]));
    if (o.leg2) out.push(L('ca-fig', o.hip2 || o.hip, o.leg2[0]), L('ca-fig', o.leg2[0], o.leg2[1]));
    if (o.arm) out.push(L('ca-fig', o.sh, o.arm[0]), L('ca-fig', o.arm[0], o.arm[1]));
    if (o.arm2) out.push(L('ca-fig', o.sh2 || o.sh, o.arm2[0]), L('ca-fig', o.arm2[0], o.arm2[1]));
    return out;
  }
  function gait(t, g){
    var bob = -g.bob * Math.abs(Math.sin(2 * Math.PI * t));
    var hip = P(118, 82 + bob), sh = add(hip, dir(-90 + g.lean, 30)), head = add(sh, dir(-90 + g.lean, 14));
    function leg(p){
      var th = g.th * Math.sin(2 * Math.PI * p), sh2 = g.sh0 + g.sh1 * Math.max(0, Math.sin(2 * Math.PI * p + g.shPh));
      var k = add(hip, dir(90 + th, 26)); return [k, add(k, dir(90 + th + sh2, 26))];
    }
    function arm(p){
      var ua = -g.ua * Math.sin(2 * Math.PI * p), e = add(sh, dir(90 + ua, 18)); return [e, add(e, dir(90 + ua - g.fa, 17))];
    }
    return body({ hip:hip, sh:sh, head:head, leg:leg(t), farLeg:leg(t + 0.5), arm:arm(t + 0.5), farArm:arm(t) });
  }
  var GROUND = '<line class="ca-ground" x1="20" y1="137" x2="220" y2="137"/>';
  function movingGround(dur){ return '<line class="ca-ground is-moving" x1="10" y1="137" x2="230" y2="137"><animate attributeName="stroke-dashoffset" from="0" to="28" dur="' + dur + 's" repeatCount="indefinite"/></line>'; }

  var SCENES = {
    kosu:{ dur:0.72, under:function(){ return movingGround(0.36); }, f:function(t){ return gait(t, { bob:4, lean:12, th:40, sh0:12, sh1:70, shPh:0.9, ua:38, fa:80 }); } },
    yurus:{ dur:1.15, under:function(){ return movingGround(1.15); }, f:function(t){ return gait(t, { bob:2, lean:3, th:22, sh0:3, sh1:30, shPh:1.1, ua:20, fa:18 }); } },
    bisiklet:{ dur:0.9, under:function(){
        var w = function(cx){ var sp = ''; for (var i = 0; i < 6; i++){ var a = i * 30; sp += '<line x1="' + (cx + Math.cos(a * D2R) * 24) + '" y1="' + (110 + Math.sin(a * D2R) * 24) + '" x2="' + (cx - Math.cos(a * D2R) * 24) + '" y2="' + (110 - Math.sin(a * D2R) * 24) + '"/>'; }
          return '<circle class="ca-tire" cx="' + cx + '" cy="110" r="26"/><g class="ca-spokes">' + sp + '<animateTransform attributeName="transform" type="rotate" from="0 ' + cx + ' 110" to="360 ' + cx + ' 110" dur="0.9s" repeatCount="indefinite"/></g>'; };
        return movingGround(0.3) + w(68) + w(172) +
          '<polyline class="ca-frame" points="68,110 118,112 108,72 68,110"/><polyline class="ca-frame" points="108,72 160,70 172,110"/><polyline class="ca-frame" points="118,112 160,70"/>' +
          '<line class="ca-frame" x1="160" y1="70" x2="164" y2="60"/><line class="ca-eqd" x1="98" y1="70" x2="114" y2="70"/><line class="ca-eqd" x1="160" y1="60" x2="170" y2="62"/>';
      }, f:function(t){
        var H = P(106, 64), Cr = P(118, 112), r = 11;
        function leg(p){ var F = add(Cr, dir(p * 360, r)); return [ik(H, F, 30, 30, -1), F]; }
        var sh = P(146, 44), head = P(155, 31), hand = P(164, 61);
        var pn = add(Cr, dir(t * 360, r)), pf = add(Cr, dir(t * 360 + 180, r));
        return [L('ca-crank', Cr, pf)].concat(body({ hip:H, sh:sh, head:head, leg:leg(t), farLeg:leg(t + 0.5), arm:[P(155, 57), hand], farArm:[P(153, 58), P(162, 62)] }), [L('ca-crank', Cr, pn)]);
      } },
    yuzme:{ dur:1.7, under:function(){ return ''; }, over:function(){
        return '<rect class="ca-water" x="0" y="86" width="240" height="64"/>' +
          '<path class="ca-wave" d="M-40 86 Q-30 80 -20 86 T0 86 T20 86 T40 86 T60 86 T80 86 T100 86 T120 86 T140 86 T160 86 T180 86 T200 86 T220 86 T240 86 T260 86 T280 86"><animateTransform attributeName="transform" type="translate" from="0 0" to="-40 0" dur="1.4s" repeatCount="indefinite"/></path>' +
          '<circle class="ca-bub" cx="164" cy="96" r="2.5"><animate attributeName="cy" values="104;80" dur="1.6s" repeatCount="indefinite"/><animate attributeName="opacity" values="0;.8;0" dur="1.6s" repeatCount="indefinite"/></circle>' +
          '<circle class="ca-bub" cx="172" cy="96" r="1.8"><animate attributeName="cy" values="108;82" dur="1.6s" begin="0.7s" repeatCount="indefinite"/><animate attributeName="opacity" values="0;.8;0" dur="1.6s" begin="0.7s" repeatCount="indefinite"/></circle>';
      }, f:function(t){
        var hip = P(80, 88), sh = P(138, 86), head = P(150, 82 + 1.6 * Math.sin(2 * Math.PI * t));
        var an = -90 + 360 * t, af = an + 180;
        var e1 = add(sh, dir(an, 19)), h1 = add(e1, dir(an + 8, 18)), e2 = add(sh, dir(af, 19)), h2 = add(e2, dir(af + 8, 18));
        var fl = Math.sin(2 * Math.PI * t * 3);
        var k1 = add(hip, dir(180 + 7 * fl, 26)), f1 = add(k1, dir(180 + 14 * fl, 24)), k2 = add(hip, dir(180 - 7 * fl, 26)), f2 = add(k2, dir(180 - 14 * fl, 24));
        return body({ hip:hip, sh:sh, head:head, farLeg:[k2, f2], farArm:[e2, h2], leg:[k1, f1], arm:[e1, h1] });
      } },
    ip:{ dur:0.62, under:function(){ return GROUND; }, f:function(t){
        var b = -12 * Math.pow(Math.sin(Math.PI * t), 2);
        var hipL = P(114, 84 + b), hipR = P(126, 84 + b), hip = P(120, 84 + b), sh = P(120, 52 + b), head = P(120, 37 + b);
        var hl = P(100, 86 + b), hr = P(140, 86 + b), c = Math.cos(2 * Math.PI * t), k = c > 0 ? -112 * c : -72 * c;
        var rd = 'M' + hl.x + ' ' + hl.y + ' C' + (hl.x - 8) + ' ' + (hl.y + k).toFixed(1) + ' ' + (hr.x + 8) + ' ' + (hr.y + k).toFixed(1) + ' ' + hr.x + ' ' + hr.y;
        var out = [{ t:'path', c:'ca-rope', d:rd, opacity:c > 0 ? 1 : 0 }];
        out = out.concat(body({ hip:hip, sh:sh, head:head, leg:[P(114, 108 + b), P(113, 132 + b)], hip2:hipR, leg2:[P(126, 108 + b), P(127, 132 + b)],
          hipF:hipL, sh2:P(120, 54 + b), arm:[P(106, 70 + b), hl], arm2:[P(134, 70 + b), hr] }));
        out.push({ t:'path', c:'ca-shadow', d:'M' + (104 - b / 2).toFixed(1) + ' 139 Q120 ' + (143 + b / 6).toFixed(1) + ' ' + (136 + b / 2).toFixed(1) + ' 139' });
        out.push({ t:'path', c:'ca-rope', d:rd, opacity:c > 0 ? 0 : 1 });
        return out;
      } },
    eliptik:{ dur:1.2, under:function(){
        return '<line class="ca-frame" x1="44" y1="132" x2="200" y2="132"/><line class="ca-frame" x1="184" y1="132" x2="178" y2="96"/><ellipse class="ca-track" cx="120" cy="118" rx="24" ry="8"/>';
      }, f:function(t){
        var bob = 2 * Math.sin(4 * Math.PI * t), H = P(116, 70 + bob), sh = P(125, 40 + bob), head = P(131, 26 + bob);
        function ped(p){ return P(120 + 24 * Math.cos(2 * Math.PI * p), 118 + 8 * Math.sin(2 * Math.PI * p)); }
        function hnd(p){ return add(P(176, 98), dir(-110 + 8 * Math.sin(2 * Math.PI * p), 46)); }
        var pn = ped(t), pf = ped(t + 0.5), hn = hnd(t + 0.5), hf = hnd(t);
        return [L('ca-eq', P(176, 98), hf), L('ca-eqd', P(pf.x - 10, pf.y + 3), P(pf.x + 10, pf.y + 3))]
          .concat(body({ hip:H, sh:sh, head:head, leg:[ik(H, pn, 28, 28, -1), pn], farLeg:[ik(H, pf, 28, 28, -1), pf], arm:[ik(sh, hn, 23, 23, 1), hn], farArm:[ik(sh, hf, 23, 23, 1), hf] }),
            [L('ca-eq', P(176, 98), hn), L('ca-eqd', P(pn.x - 10, pn.y + 3), P(pn.x + 10, pn.y + 3))]);
      } },
    kurek:{ dur:2.2, n:36, under:function(){
        return '<line class="ca-frame" x1="40" y1="126" x2="196" y2="126"/><circle class="ca-tire" cx="200" cy="108" r="16"/>' +
          '<g class="ca-spokes"><line x1="200" y1="94" x2="200" y2="122"/><line x1="186" y1="108" x2="214" y2="108"/><animateTransform attributeName="transform" type="rotate" from="0 200 108" to="360 200 108" dur="1.1s" repeatCount="indefinite"/></g>' +
          '<line class="ca-eqd" x1="160" y1="110" x2="164" y2="126"/>';
      }, f:function(t){
        var seat, lean, pull;
        if (t < 0.45){ var u = t / 0.45; seat = lerp(136, 92, ease(u / 0.7)); lean = lerp(25, -20, ease((u - 0.3) / 0.6)); pull = ease((u - 0.6) / 0.4); }
        else { var v = (t - 0.45) / 0.55; pull = 1 - ease(v / 0.3); lean = lerp(-20, 25, ease((v - 0.2) / 0.3)); seat = lerp(92, 136, ease((v - 0.4) / 0.6)); }
        var H = P(seat, 104), F = P(158, 116), sh = add(H, dir(-90 + lean, 32)), head = add(sh, dir(-90 + lean, 14));
        var hand = lerpP(add(sh, P(34, 8)), add(sh, P(9, 15)), pull);
        var kn = ik(H, F, 36, 36, -1), el = ik(sh, hand, 18, 18, 1);
        return [L('ca-eqd', P(seat - 10, 110), P(seat + 10, 110)), L('ca-chain', hand, P(190, 104))]
          .concat(body({ hip:H, sh:sh, head:head, leg:[kn, F], farLeg:[add(kn, P(-3, 1)), add(F, P(-3, 0))], arm:[el, hand], farArm:[add(el, P(-2, 1)), hand] }));
      } },
    merdiven:{ dur:1.4, under:function(){
        var s = ''; for (var i = -2; i < 8; i++) s += '<path class="ca-step" d="M' + (40 + 28 * i) + ' ' + (150 - 20 * i) + ' V' + (130 - 20 * i) + ' H' + (68 + 28 * i) + '"/>';
        return '<defs><clipPath id="ca-stair-clip"><rect x="40" y="40" width="130" height="102"/></clipPath></defs><g clip-path="url(#ca-stair-clip)"><g>' + s +
          '<animateTransform attributeName="transform" type="translate" from="0 0" to="-28 20" dur="0.7s" repeatCount="indefinite"/></g></g><line class="ca-eq" x1="140" y1="74" x2="182" y2="56"/>';
      }, f:function(t){
        var H = P(112, 82 + 1.5 * Math.sin(4 * Math.PI * t)), sh = P(118, 52), head = P(123, 38), hand = P(146, 70);
        function foot(p){ p = ((p % 1) + 1) % 1; if (p < 0.5){ var k = p / 0.5; return P(lerp(130, 102, k), lerp(110, 130, k)); } var k2 = ease((p - 0.5) / 0.5); return P(lerp(102, 130, k2), lerp(130, 110, k2) - 14 * Math.sin(Math.PI * k2)); }
        var fn = foot(t), ff = foot(t + 0.5);
        return body({ hip:H, sh:sh, head:head, leg:[ik(H, fn, 26, 26, -1), fn], farLeg:[ik(H, ff, 26, 26, -1), ff], arm:[ik(sh, hand, 20, 20, 1), hand], farArm:[ik(sh, add(hand, P(-3, 1)), 20, 20, 1), add(hand, P(-3, 1))] });
      } },
    hiit:{ dur:0.8, under:function(){ return GROUND; }, f:function(t){
        var s = (1 - Math.cos(2 * Math.PI * t)) / 2, b = -10 * Math.abs(Math.sin(2 * Math.PI * t));
        var hipL = P(116, 84 + b), hipR = P(124, 84 + b), sh = P(120, 54 + b), head = P(120, 39 + b);
        var fl = P(114 - 18 * s, 132 + b), fr = P(126 + 18 * s, 132 + b), a = 15 + 150 * s;
        var hl = add(sh, P(-Math.sin(a * D2R) * 34, Math.cos(a * D2R) * 34)), hr = add(sh, P(Math.sin(a * D2R) * 34, Math.cos(a * D2R) * 34));
        return body({ hip:P(120, 84 + b), sh:sh, head:head, leg:[lerpP(hipL, fl, 0.5), fl], hip2:hipR, leg2:[lerpP(hipR, fr, 0.5), fr],
          arm:[lerpP(sh, hl, 0.5), hl], arm2:[lerpP(sh, hr, 0.5), hr] });
      } },
    futbol:{ dur:1.5, n:36, under:function(){ return GROUND; }, f:function(t){
        var hip = P(108, 82), sh = add(hip, dir(-90 - 6 * Math.sin(Math.PI * clamp01((t - 0.3) / 0.4)), 30)), head = add(sh, P(3, -14));
        var th, sb;
        if (t < 0.3){ var u = ease(t / 0.3); th = lerp(0, 45, u); sb = lerp(0, 90, u); }
        else if (t < 0.45){ var u2 = ease((t - 0.3) / 0.15); th = lerp(45, -65, u2); sb = lerp(90, 5, u2); }
        else { var u3 = ease((t - 0.45) / 0.4); th = lerp(-65, 0, u3); sb = lerp(5, 0, u3); }
        var k = add(hip, dir(90 + th, 26)), f = add(k, dir(90 + th + sb, 26));
        var ball, op = 1;
        if (t < 0.42){ ball = P(lerp(40, 134, ease(t / 0.42)), 130); }
        else { var w = (t - 0.42) / 0.58; ball = P(134 + 170 * w, 130 - 120 * w * (1 - w) * 2.2); op = w > 0.5 ? 0 : 1; }
        return body({ hip:hip, sh:sh, head:head, farLeg:[P(106, 108), P(104, 134)], leg:[k, f], arm:[add(sh, P(10, 12)), add(sh, P(24, 8))], farArm:[add(sh, P(-12, 12)), add(sh, P(-24, 6))] })
          .concat([{ t:'circle', c:'ca-ball', cx:ball.x, cy:ball.y, r:7, opacity:op }]);
      } },
    basket:{ dur:0.7, under:function(){ return GROUND; }, f:function(t){
        var bob = 1.5 * Math.sin(2 * Math.PI * t), hip = P(114, 86 + bob), sh = P(122, 56 + bob), head = P(127, 42 + bob);
        var by = 100 + 28 * Math.sin(Math.PI * t), hand = P(148, 88 + 8 * Math.sin(Math.PI * t));
        return body({ hip:hip, sh:sh, head:head, farLeg:[P(106, 110 + bob), P(102, 134)], leg:[P(124, 110 + bob), P(128, 134)], farArm:[P(112, 74 + bob), P(106, 86 + bob)], arm:[ik(sh, hand, 18, 18, 1), hand] })
          .concat([{ t:'circle', c:'ca-bball', cx:152, cy:by, r:9 }]);
      } }
  };
  SCENES.diger = SCENES.yurus;

  function attrs(o, keys){ return keys.map(function(k){ return k + '="' + (typeof o[k] === 'number' ? Math.round(o[k] * 10) / 10 : o[k]) + '"'; }).join(' '); }
  var KEYS = { line:['x1', 'y1', 'x2', 'y2'], circle:['cx', 'cy', 'r', 'opacity'], path:['d', 'opacity'] };
  window.cardioAnimSvg = function(type, cls){
    var sc = SCENES[type] || SCENES.diger, n = sc.n || 24;
    var still = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    var frames = []; for (var i = 0; i <= n; i++) frames.push(sc.f(i / n));
    var out = frames[0].map(function(p, idx){
      var keys = KEYS[p.t].filter(function(k){ return p[k] !== undefined; });
      var anim = '';
      if (!still) keys.forEach(function(k){
        var vals = frames.map(function(f){ var v = f[idx][k]; return typeof v === 'number' ? Math.round(v * 10) / 10 : v; });
        if (vals.some(function(v){ return v !== vals[0]; })) anim += '<animate attributeName="' + k + '" values="' + vals.join(';') + '" dur="' + sc.dur + 's" repeatCount="indefinite"/>';
      });
      return '<' + p.t + ' class="' + p.c + '" ' + attrs(p, keys) + (anim ? '>' + anim + '</' + p.t + '>' : '/>');
    }).join('');
    return '<svg viewBox="0 0 240 150" class="ca-svg ' + (cls || '') + '" aria-hidden="true">' + (sc.under ? sc.under() : '') + out + (sc.over ? sc.over() : '') + '</svg>';
  };
})();
