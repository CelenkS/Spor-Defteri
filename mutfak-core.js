/* Spor Defteri - Mutfağım: evdekiler (kiler), tariflerin malzeme kontrolü, haftalık alışveriş listesi.
   Bu dosya sadece hesap yapar, ekrana bir şey çizmez (arayüz mutfak-ui.js'te).
   Besin eşleştirmesi ve miktar okuma için recipe-engine.js'teki RecipeEngine'i kullanır,
   tools/mutfak/*.test.mjs aynı dosyayı Node'da çalıştırıp doğrular.

   Veri (state.kitchen):
   pantry: [{ id, name, foodId, qty, unit, gpu, area, full, lowAt, exp, at }]
     qty: unit cinsinden miktar (null = miktarsız, sadece "evde var": tuz, baharat)
     unit: 'g' | 'ml' | 'adet' | 'paket' | 'kutu' | ... (recipe-engine birim anahtarları)
     gpu: bir birimin gramı (g için 1, ml için yoğunluk; bilinmiyorsa null)
     full: son doldurulduğundaki miktar ("az kaldı" bunun %25'i), lowAt: elle verilen sınır
   list:   [{ id, name, foodId, key, qty, unit, gpu, g, aisle, done, src:[ad], manual, wk, at }]
   week:   [{ recipeId, servings }]  "Bu hafta yapacaklarım" */
(function(){
  'use strict';
  var W = typeof window !== 'undefined' ? window : globalThis;
  function RE(){ return W.RecipeEngine; }
  function food(id){ return id && RE() ? RE().foodById(id) : null; }
  function fold(s){
    return String(s == null ? '' : s).toLocaleLowerCase('tr-TR')
      .replace(/ı/g,'i').replace(/ğ/g,'g').replace(/ü/g,'u').replace(/ş/g,'s').replace(/ö/g,'o').replace(/ç/g,'c').replace(/[âà]/g,'a').replace(/[îì]/g,'i').replace(/[ûù]/g,'u')
      .replace(/i̇/g, 'i').replace(/[^a-z0-9% ]+/g, ' ').replace(/\s+/g, ' ').trim();
  }
  function cap(s){ s = String(s || '').trim(); return s ? s.charAt(0).toLocaleUpperCase('tr-TR') + s.slice(1) : s; }
  function r1(n){ return Math.round(n * 10) / 10; }
  function nf(n, d){ return Number(n).toLocaleString('tr-TR', { maximumFractionDigits: d == null ? 1 : d }); }
  var idc = 0;
  function newId(){ idc = (idc + 1) % 1e6; return Date.now().toString(36) + idc.toString(36) + Math.random().toString(36).slice(2, 6); }

  /* ---------- birimler ---------- */
  var UNIT_LABEL = { g:'g', ml:'ml', adet:'adet', paket:'paket', kutu:'kutu', kavanoz:'kavanoz', sise:'şişe', demet:'demet', dis:'diş', bas:'baş',
    dilim:'dilim', kase:'kase', tablet:'tablet', kalip:'kalıp', top:'top', parca:'parça', porsiyon:'porsiyon', olcek:'ölçek', salkim:'salkım', kocan:'koçan', sap:'sap', yaprak:'yaprak', dal:'dal', avuc:'avuç', kare:'kare', tutam:'tutam' };
  var VOL_UNITS = { sb:200, cb:100, fincan:75, kupa:250, cup:240, yk:15, tk:7, ck:5, kk:2.5 };
  function unitLabel(u){ return UNIT_LABEL[u] || u || ''; }
  /* "1,2 kg", "750 g", "1,5 L", "6 adet", "yarım paket" */
  function fmtQty(qty, unit){
    if (qty == null) return '';
    if (unit === 'g') return qty >= 1000 ? nf(qty / 1000, 2) + ' kg' : nf(Math.round(qty)) + ' g';
    if (unit === 'ml') return qty >= 1000 ? nf(qty / 1000, 2) + ' L' : nf(Math.round(qty)) + ' ml';
    if (qty === 0.5) return 'yarım ' + unitLabel(unit);
    return nf(r1(qty)) + ' ' + unitLabel(unit);
  }

  /* veritabanındaki porsiyon gramı ev ölçüsüne uymayanlar (pazardaki birimler) */
  var GPU_FIX = { 'b-beyaz-ekmek':{ adet:350 }, 'b-tam-bugday-ekmegi':{ adet:350 }, 'b-kepekli-ekmek':{ adet:350 }, 'b-tost-ekmegi':{ paket:500 },
    'c-domates-salcasi':{ kavanoz:700, kutu:700 }, 'c-biber-salcasi':{ kavanoz:700 }, 'a-sut-tam-yagli-3':{ kutu:1000, sise:1000, paket:1000 },
    'a-sut-yarim-yagli-1-5':{ kutu:1000, sise:1000, paket:1000 }, 'c-tereyagi':{ paket:250 }, 'b-lavas':{ paket:400 }, 'b-yufka':{ paket:500 } };
  /* market paket boyları: alışveriş listesinde "≈ 2 paket" demek için (bilinmiyorsa yazılmaz) */
  var PACKS = [
    [/^b-(makarna|tam-bugday-makarna|eriste|sehriye)/, 500, 'paket'],
    [/^b-(pirinc|basmati|esmer-pirinc|bulgur|kirmizi-mercimek|yesil-mercimek|nohut|kuru-fasulye|barbunya|bugday-unu|tam-bugday-unu|misir-unu)/, 1000, 'paket'],
    [/^b-yulaf/, 500, 'paket'], [/^c-(toz-seker|esmer-seker)/, 1000, 'paket'],
    [/^a-sut-/, 1000, 'kutu'], [/^a-(yogurt|suzme)/, 1000, 'kova'], [/^c-tereyagi/, 250, 'paket'], [/^a-kasar/, 400, 'paket'],
    [/^c-(zeytinyagi|aycicek-yagi|misirozu-yagi|kanola-yagi)/, 1000, 'şişe'], [/^a-ton-baligi/, 120, 'kutu'], [/^c-domates-salcasi/, 700, 'kavanoz']
  ];
  function packOf(foodId){ for (var i = 0; i < PACKS.length; i++) if (PACKS[i][0].test(foodId || '')) return { g:PACKS[i][1], label:PACKS[i][2] }; return null; }

  /* ---------- reyonlar (alışveriş) ve dolap bölgeleri (evde) ---------- */
  var AISLES = [
    { key:'manav', label:'Manav', em:'🥬' }, { key:'kasap', label:'Kasap ve şarküteri', em:'🥩' }, { key:'sut', label:'Süt ve kahvaltılık', em:'🥛' },
    { key:'firin', label:'Fırın', em:'🥖' }, { key:'kuru', label:'Kuru gıda ve bakliyat', em:'🌾' }, { key:'baharat', label:'Baharat ve sos', em:'🧂' },
    { key:'icecek', label:'İçecek', em:'🧃' }, { key:'donuk', label:'Dondurulmuş', em:'🧊' }, { key:'atistirma', label:'Atıştırmalık', em:'🍫' },
    { key:'takviye', label:'Takviyeler', em:'💊' }, { key:'temizlik', label:'Temizlik ve ev', em:'🧽' }, { key:'diger', label:'Diğer', em:'🛒' }
  ];
  var AREAS = [
    { key:'buzdolabi', label:'Buzdolabı', em:'🧊' }, { key:'dolap', label:'Dolap ve kiler', em:'🥫' }, { key:'dondurucu', label:'Dondurucu', em:'❄️' },
    { key:'baharat', label:'Baharatlık', em:'🧂' }, { key:'sebzelik', label:'Sebze ve meyve', em:'🥕' }, { key:'diger', label:'Temizlik ve diğer', em:'🧴' }
  ];
  var KW_TEMIZLIK = /(deterjan|sabun|camasir|bulasik|yumusatici|kagit havlu|pecete|tuvalet kagidi|sampuan|sunger|cop poset|cop torbasi|streç|strec|folyo|pisirme kagidi|camasir suyu|temizleyici|dis macunu|dis fircasi|islak mendil|kolonya|tiras)/;
  var KW_BAHARAT = /^(tuz|karabiber|pul biber|kirmizi biber|toz biber|kimyon|nane|kekik|sumak|tarcin|zerdecal|kori|yenibahar|defne|isot|biberiye|fesleğen|feslegen|zencefil|muskat|karanfil|vanilya|kabartma tozu|karbonat|maya|sirke|soya sosu|ketcap|mayonez|hardal|baharat)/;
  var KW_DONUK = /(dondurulmus|donuk)/;
  function catOf(f){ return f ? f.cat : ''; }
  function aisleOf(name, foodId){
    var n = fold(name), f = food(foodId), id = f ? f.id : '';
    if (KW_TEMIZLIK.test(n)) return 'temizlik';
    if (KW_DONUK.test(n)) return 'donuk';
    if (KW_BAHARAT.test(n) || /^m-(tuz|karabiber|baharat)/.test(id)) return 'baharat';
    if (!f) return /(vitamin|takviye|kreatin|whey|protein tozu|omega)/.test(n) ? 'takviye' : 'diger';
    if (/tereyag|margarin|kaymak|zeytin(?!yag)|recel|bal$|^c-bal|tahin|pekmez|findik ezmesi|fistik ezmesi/.test(n + ' ' + id)) return 'sut';
    if (/ekmek|lavas|yufka|bazlama|simit|tortilla|milfoy/.test(id)) return 'firin';
    if (/salca|sos|sirke|ketcap|mayonez|hardal/.test(id)) return 'baharat';
    switch (catOf(f)){
      case 'Sebze': case 'Meyve': return 'manav';
      case 'Et, tavuk, balık': return 'kasap';
      case 'Süt ürünleri ve yumurta': return 'sut';
      case 'Baklagil': case 'Tahıl, ekmek, makarna': return 'kuru';
      case 'Yağ, sos, kuruyemiş': return /yag/.test(id) ? 'kuru' : 'atistirma';
      case 'İçecek': return 'icecek';
      case 'Tatlı ve atıştırmalık': return 'atistirma';
      case 'Takviye ve hazır ürün': return 'takviye';
    }
    return 'diger';
  }
  function areaOf(name, foodId){
    var a = aisleOf(name, foodId);
    if (a === 'temizlik' || a === 'takviye' || a === 'diger') return a === 'diger' && food(foodId) ? 'dolap' : 'diger';
    if (a === 'baharat') return /salca|sos|ketcap|mayonez|hardal/.test(fold(name) + (foodId || '')) ? 'buzdolabi' : 'baharat';
    if (a === 'donuk') return 'dondurucu';
    if (a === 'manav'){ var n = fold(name); return /(sogan|patates|sarimsak|muz|limon)/.test(n) ? 'dolap' : 'sebzelik'; }
    if (a === 'kasap' || a === 'sut') return 'buzdolabi';
    return 'dolap';
  }
  function aisleInfo(k){ for (var i = 0; i < AISLES.length; i++) if (AISLES[i].key === k) return AISLES[i]; return AISLES[AISLES.length - 1]; }
  function areaInfo(k){ for (var i = 0; i < AREAS.length; i++) if (AREAS[i].key === k) return AREAS[i]; return AREAS[AREAS.length - 1]; }

  /* ---------- kimlik: aynı malzeme sayılacaklar ---------- */
  /* "Dana kıyma, az yağlı %5 (çiğ)" -> "dana kiyma"; "Yumurta (çiğ, bütün)" -> "yumurta" */
  function baseName(s){ return fold(String(s || '').split(/[(,]/)[0]); }
  /* "baharat" gibi genel kayıtlar: pul biber ile kimyon aynı şey sayılmasın, adla ayrılsın */
  var GENERIC = /^m-baharat/;
  function keyOf(foodId, name){ var f = food(foodId); return f && !GENERIC.test(f.id) ? 'b:' + baseName(f.name) : 'n:' + fold(name); }

  /* ---------- evdekiler: tek satırdan kayıt ---------- */
  /* "6 yumurta", "1 kg tavuk", "yarım paket makarna", "tuz" */
  function cleanName(display, toks){
    var ws = String(display).split(/\s+/), first = toks && toks[0];
    if (first){ for (var i = 0; i < ws.length; i++){ if (fold(ws[i]).split(' ')[0] === first) return cap(ws.slice(i).join(' ').replace(/^[^\wçğıöşüÇĞİÖŞÜ]+/, '')); } }
    return cap(display);
  }
  function parseItem(text){
    var raw = String(text || '').trim();
    if (!raw || !RE()) return null;
    var E = RE(), p = E.parsePart(raw), m = E.matchFood(p), f = food(m.id);
    if (!p.query) return null;
    var name = cleanName(p.line, p.toks);
    var it = { name: name, foodId: f ? f.id : null, qty: null, unit: null, gpu: null };
    if (p.hasQty){
      var q = p.qty * (p.unitMul || 1), u = p.unit;
      if (u === 'g'){ it.qty = q; it.unit = 'g'; it.gpu = 1; }
      else if (u === 'ml'){ it.qty = q; it.unit = 'ml'; it.gpu = f ? (f.unit === 'ml' ? 1 : r1(E.gramsInfo(p, f).g / q) || 1) : 1; }
      else if (VOL_UNITS[u]){ var ml = p.qty * VOL_UNITS[u]; if (f && f.unit !== 'ml'){ it.qty = Math.round(E.gramsInfo(p, f).g) || ml; it.unit = 'g'; it.gpu = 1; } else { it.qty = ml; it.unit = 'ml'; it.gpu = 1; } }
      else {
        it.qty = p.qty; it.unit = u || 'adet';
        var fix = f && GPU_FIX[f.id] && GPU_FIX[f.id][it.unit];
        if (fix) it.gpu = fix;
        else if (f){ var gi = E.gramsInfo(p, f); it.gpu = gi.g > 0 && !gi.est ? r1(gi.g / p.qty) : null; }
      }
    }
    return it;
  }
  function gramsOf(it){
    if (!it || it.qty == null) return null;
    if (it.unit === 'g') return it.qty;
    if (it.gpu) return it.qty * it.gpu;
    return null;
  }
  function makePantryItem(parsed, extra){
    var it = Object.assign({ id:newId(), name:'', foodId:null, qty:null, unit:null, gpu:null, area:null, full:null, lowAt:null, exp:null, at:Date.now() }, parsed || {}, extra || {});
    if (!it.area) it.area = areaOf(it.name, it.foodId);
    if (it.full == null && it.qty != null) it.full = it.qty;
    return it;
  }
  function isLow(it){
    if (!it || it.qty == null) return false;
    if (it.qty <= 0) return true;
    if (it.lowAt != null) return it.qty <= it.lowAt;
    return it.full > 0 && it.qty <= it.full * 0.25 + 1e-9;
  }
  function daysBetween(a, b){ var pa = a.split('-').map(Number), pb = b.split('-').map(Number); return Math.round((Date.UTC(pb[0], pb[1]-1, pb[2]) - Date.UTC(pa[0], pa[1]-1, pa[2])) / 864e5); }
  /* son kullanma: 'gecti' | 'yakin' (2 gün içinde) | null */
  function expState(it, today){
    if (!it || !it.exp || !/^\d{4}-\d{2}-\d{2}$/.test(it.exp)) return null;
    var d = daysBetween(today, it.exp);
    return d < 0 ? { k:'gecti', d:d } : d <= 2 ? { k:'yakin', d:d } : null;
  }
  /* aynı malzeme evde varsa üstüne ekle (birim uyuyorsa), yoksa yeni kayıt */
  function addToPantry(pantry, parsed, extra){
    var key = keyOf(parsed.foodId, parsed.name);
    var ex = pantry.filter(function(p){ return keyOf(p.foodId, p.name) === key; })[0];
    if (ex){
      if (parsed.qty == null){ if (ex.qty === 0) ex.qty = ex.full || null; return ex; }
      if (ex.qty == null){ ex.qty = parsed.qty; ex.unit = parsed.unit; ex.gpu = parsed.gpu; ex.full = parsed.qty; return ex; }
      var add = convert(parsed.qty, parsed, ex);
      if (add != null){ ex.qty = r1(ex.qty + add); ex.full = Math.max(ex.full || 0, ex.qty); if (extra && extra.exp) ex.exp = extra.exp; return ex; }
    }
    var it = makePantryItem(parsed, extra);
    pantry.push(it);
    return it;
  }
  /* bir miktarı (from biriminde) to kaydının birimine çevir; çevrilemiyorsa null */
  function convert(qty, from, to){
    if (from.unit === to.unit) return qty;
    var g = from.unit === 'g' ? qty : from.gpu ? qty * from.gpu : null;
    if (g == null) return null;
    if (to.unit === 'g') return g;
    if (to.gpu) return g / to.gpu;
    return null;
  }

  /* ---------- tarif malzemeleri ---------- */
  var SKIP_Q = /^(su|sicak su|ilik su|soguk su|kaynar su|buz|kaynamis su)$/;
  function recipeNeeds(recipe, servings){
    if (!recipe || !recipe.text || !RE()) return null;
    var rows = RE().parse(recipe.text);
    var base = Math.max(0.5, Number(recipe.servings) || (rows.meta && rows.meta.servings) || 1);
    var k = servings ? servings / base : 1;
    var out = [];
    rows.forEach(function(r){
      if (r.skip) return;
      var p = r.parsed || {};
      if (SKIP_Q.test(p.query || '') || r.foodId === 'c-su') return;
      var f = food(r.foodId);
      var name = f ? cleanName(p.line || r.line, p.toks) : cap(p.query ? cleanName(p.line || r.line, p.toks) : r.line);
      var n = { line:r.line, name:name, foodId: f ? f.id : null, g: r.grams > 0 ? r1(r.grams * k) : null, key:keyOf(f && f.id, name), unit:p.unit, cnt:null };
      /* adetle yazılanlar (3 yumurta, 2 soğan) adetle gösterilsin */
      if (f && r.grams > 0 && (!p.unit || p.unit === 'adet' || UNIT_LABEL[p.unit]) && p.unit !== 'g' && p.unit !== 'ml' && p.hasQty){
        n.cnt = r1(p.qty * k); n.cntUnit = p.unit || 'adet'; n.gpu = r.grams / p.qty;
      }
      out.push(n);
    });
    return out;
  }
  function pantryMatches(pantry, need){
    var exact = pantry.filter(function(p){ return need.foodId && !GENERIC.test(need.foodId) && p.foodId === need.foodId; });
    if (exact.length) return exact;
    var nb = need.key.slice(2), nf0 = nb.split(' ')[0];
    return pantry.filter(function(p){
      var pk = keyOf(p.foodId, p.name).slice(2);
      if (pk === nb) return true;
      var pf = food(p.foodId), f = food(need.foodId);
      /* "Tavuk" yazılmış, tarifte "Tavuk göğsü": ilk kelime aynı ve aynı besin grubu */
      if (pk.split(' ')[0] === nf0 && nf0.length >= 3 && (!pf || !f || pf.cat === f.cat)) return true;
      if (!need.foodId && (fold(p.name).indexOf(fold(need.name)) >= 0 || fold(need.name).indexOf(fold(p.name)) >= 0)) return true;
      return false;
    });
  }
  /* tarif + evdekiler -> her malzeme: 'var' | 'az' | 'yok' */
  function checkRecipe(pantry, recipe, servings){
    var needs = recipeNeeds(recipe, servings);
    if (!needs) return null;
    return needs.map(function(n){
      var ms = pantryMatches(pantry, n).filter(function(p){ return p.qty == null || p.qty > 0; });
      var res = Object.assign({}, n, { items: ms.map(function(p){ return p.id; }), have:null, status:'yok', missingG:n.g });
      if (!ms.length) return res;
      if (ms.some(function(p){ return p.qty == null; })){ res.status = 'var'; res.missingG = 0; return res; }
      var known = ms.map(gramsOf).filter(function(g){ return g != null; });
      if (!known.length || n.g == null){ res.status = 'var'; res.missingG = 0; res.unsure = n.g != null; return res; }
      var have = known.reduce(function(a, b){ return a + b; }, 0);
      res.have = r1(have);
      if (have >= n.g * 0.98 || n.g - have < 3){ res.status = 'var'; res.missingG = 0; }
      else { res.status = 'az'; res.missingG = r1(n.g - have); }
      return res;
    });
  }
  /* malzemenin ekranda gösterilecek miktarı */
  function needText(n, g){
    if (g == null) return '';
    var f = food(n.foodId);
    if (n.cnt != null && n.gpu) return fmtQty(Math.ceil(g / n.gpu * 2 - 1e-9) / 2, n.cntUnit);
    return fmtQty(g, f && f.unit === 'ml' ? 'ml' : 'g');
  }

  /* ---------- pişirince evdekilerden düş ---------- */
  /* değişiklik önerisi döner; kullanıcı onaylamadan hiçbir şey değişmez */
  function cookPlan(pantry, recipe, servings){
    var chk = checkRecipe(pantry, recipe, servings);
    if (!chk) return null;
    var plan = [];
    chk.forEach(function(c){
      if (!c.items.length || c.g == null) return;
      var left = c.g;
      c.items.forEach(function(id){
        var p = pantry.filter(function(x){ return x.id === id; })[0];
        if (!p || p.qty == null || left <= 0) return;
        var g = gramsOf(p);
        if (g == null) return;
        var use = Math.min(g, left); left -= use;
        var after = p.unit === 'g' ? g - use : (g - use) / p.gpu;
        after = p.unit === 'g' || p.unit === 'ml' ? Math.round(after) : Math.round(after * 10) / 10;
        if (after < 0) after = 0;
        plan.push({ itemId:p.id, name:p.name, unit:p.unit, before:p.qty, after:after, usedG:r1(use), need:c.name });
      });
    });
    return plan;
  }
  function applyCook(pantry, plan, accepted){
    var n = 0;
    plan.forEach(function(ch, i){
      if (accepted && accepted.indexOf(i) < 0) return;
      var p = pantry.filter(function(x){ return x.id === ch.itemId; })[0];
      if (!p || p.qty == null) return;
      p.qty = ch.after; n++;
    });
    return n;
  }

  /* ---------- alışveriş listesi ---------- */
  function roundBuy(g){ if (g <= 0) return 0; if (g < 100) return Math.ceil(g / 10) * 10; if (g < 1000) return Math.ceil(g / 50) * 50; return Math.ceil(g / 100) * 100; }
  /* eksik gramı alınacak bir miktara çevir: adetliyse adet, değilse yuvarlanmış gram/ml */
  function buyAmount(n, g){
    var f = food(n.foodId);
    if (g == null) return { qty:null, unit:null, gpu:null, g:null };
    if (n.cnt != null && n.gpu) return { qty:Math.ceil(g / n.gpu - 0.05), unit:n.cntUnit, gpu:r1(n.gpu), g:g };
    var u = f && f.unit === 'ml' ? 'ml' : 'g';
    return { qty:roundBuy(g), unit:u, gpu:1, g:g };
  }
  function packHint(it){
    if (!it || it.qty == null || (it.unit !== 'g' && it.unit !== 'ml')) return '';
    var pk = packOf(it.foodId);
    if (!pk) return '';
    var n = Math.ceil(it.qty / pk.g - 0.02);
    if (n < 1) n = 1;
    return '≈ ' + n + ' ' + pk.label + (pk.label === 'paket' || pk.label === 'kutu' ? ' (' + fmtQty(pk.g, it.unit) + ')' : '');
  }
  function listItemFrom(n, amt, src){
    return { id:newId(), name:n.name, foodId:n.foodId, key:n.key, qty:amt.qty, unit:amt.unit, gpu:amt.gpu, g:amt.g,
      aisle:aisleOf(n.name, n.foodId), done:false, src: src ? [src] : [], manual:false, wk:false, at:Date.now() };
  }
  /* listeye ekle; aynı malzeme (işaretlenmemiş) varsa miktarını arttır, kaynağı ekle */
  function addToList(list, item){
    var ex = list.filter(function(x){ return !x.done && x.key === item.key; })[0];
    if (!ex){ list.push(item); return item; }
    if (item.qty != null){
      if (ex.qty == null){ ex.qty = item.qty; ex.unit = item.unit; ex.gpu = item.gpu; }
      else { var c = convert(item.qty, item, ex); if (c != null) ex.qty = ex.unit === 'g' || ex.unit === 'ml' ? roundBuy(ex.qty + c) : Math.ceil(r1(ex.qty + c)); }
    }
    (item.src || []).forEach(function(s){ if (ex.src.indexOf(s) < 0) ex.src.push(s); });
    if (item.wk) ex.wk = true;
    return ex;
  }
  function missingFromCheck(chk, recipeName){
    return chk.filter(function(c){ return c.status !== 'var'; }).map(function(c){
      var it = listItemFrom(c, buyAmount(c, c.missingG), recipeName);
      return it;
    });
  }
  /* manuel: "2 kg patates", "deterjan" */
  function manualItem(text){
    var p = parseItem(text);
    if (!p) return null;
    return { id:newId(), name:p.name, foodId:p.foodId, key:keyOf(p.foodId, p.name), qty:p.qty, unit:p.unit, gpu:p.gpu, g:gramsOf(p),
      aisle:aisleOf(p.name, p.foodId), done:false, src:[], manual:true, wk:false, at:Date.now() };
  }

  /* ---------- haftalık plan: tarifleri birleştir, evdekileri düş ---------- */
  function weekNeeds(recipes, week, pantry){
    var agg = {}, order = [];
    (week || []).forEach(function(w){
      var r = (recipes || []).filter(function(x){ return x.id === w.recipeId; })[0];
      if (!r) return;
      var needs = recipeNeeds(r, w.servings || r.servings);
      if (!needs) return;
      needs.forEach(function(n){
        var a = agg[n.key];
        if (!a){ a = agg[n.key] = Object.assign({}, n, { g: n.g || 0, src:[], cnt: n.cnt, noAmt: n.g == null }); order.push(n.key); }
        else {
          a.g += n.g || 0;
          if (a.cnt != null && n.cnt != null && a.cntUnit === n.cntUnit) a.cnt += n.cnt; else if (n.cnt == null || a.cnt == null) { a.cnt = null; }
          if (!a.foodId && n.foodId){ a.foodId = n.foodId; }
          if (n.g != null) a.noAmt = false;
        }
        if (a.src.indexOf(r.name) < 0) a.src.push(r.name);
      });
    });
    return order.map(function(k){
      var a = agg[k];
      if (a.g === 0 && a.noAmt) a.g = null;
      var ms = pantryMatches(pantry || [], a).filter(function(p){ return p.qty == null || p.qty > 0; });
      var have = 0, covered = false, unsure = false;
      if (ms.some(function(p){ return p.qty == null; })) covered = true;
      else ms.forEach(function(p){ var g = gramsOf(p); if (g == null) unsure = true; else have += g; });
      if (ms.length && a.g == null) covered = true;
      if (unsure && !have) covered = true;
      var miss = covered ? 0 : a.g == null ? null : Math.max(0, r1(a.g - have));
      if (miss != null && miss < 3) miss = 0;
      return Object.assign(a, { have: r1(have), missingG: miss, status: miss === 0 ? 'var' : (have > 0 ? 'az' : 'yok') });
    });
  }
  /* hafta planından gelen eski (işaretlenmemiş) satırları sil, yenilerini ekle */
  function rebuildWeekList(list, rows){
    /* tek tarif için eklenmiş satırlar da aynı ihtiyaç: kaynağı haftanın tariflerinin içindeyse yenisiyle değişir */
    var byKey = {};
    rows.forEach(function(r){ byKey[r.key] = r; });
    var kept = list.filter(function(x){
      if (x.done || x.manual) return true;
      if (x.wk) return false;
      var r = byKey[x.key];
      return !(r && x.src.length && x.src.every(function(s){ return r.src.indexOf(s) >= 0; }));
    });
    var added = 0;
    rows.forEach(function(r){
      if (r.status === 'var') return;
      var it = listItemFrom(r, buyAmount(r, r.missingG), null);
      it.src = r.src.slice(); it.wk = true;
      addToList(kept, it); added++;
    });
    list.length = 0; Array.prototype.push.apply(list, kept);
    return added;
  }

  /* ---------- alışveriş bitti: işaretlenenler evdekilere ---------- */
  function finishShopping(kitchen){
    var bought = kitchen.list.filter(function(x){ return x.done; });
    bought.forEach(function(x){
      addToPantry(kitchen.pantry, { name:x.name, foodId:x.foodId, qty:x.qty, unit:x.unit, gpu:x.gpu });
    });
    kitchen.list = kitchen.list.filter(function(x){ return !x.done; });
    return bought.length;
  }
  /* sıralama: reyon sırası, reyon içinde işaretlenmemişler üstte */
  function groupList(list){
    var groups = [];
    AISLES.forEach(function(a){
      var items = list.filter(function(x){ return (x.aisle || 'diger') === a.key; });
      if (!items.length) return;
      items.sort(function(x, y){ return (x.done ? 1 : 0) - (y.done ? 1 : 0) || (x.at || 0) - (y.at || 0); });
      groups.push({ aisle:a, items:items, open:items.filter(function(x){ return !x.done; }).length });
    });
    groups.sort(function(x, y){ return (x.open ? 0 : 1) - (y.open ? 0 : 1); });
    return groups;
  }
  function itemQtyText(it){ var t = fmtQty(it.qty, it.unit), h = packHint(it); return t + (h ? ' (' + h + ')' : ''); }
  function shareText(list){
    var lines = ['🛒 Alınacaklar'];
    groupList(list.filter(function(x){ return !x.done; })).forEach(function(g){
      lines.push('', g.aisle.em + ' ' + g.aisle.label);
      g.items.forEach(function(it){ lines.push('▢ ' + it.name + (it.qty != null ? ' – ' + itemQtyText(it) : '')); });
    });
    return lines.join('\n');
  }

  /* ---------- hızlı başla: temel mutfak ---------- */
  var STAPLES = ['10 yumurta', '1 litre süt', '1 kg yoğurt', '500 g beyaz peynir', '250 g tereyağı', '1 litre zeytinyağı', '1 litre ayçiçek yağı',
    '1 kg soğan', '1 baş sarımsak', '2 kg patates', '1 kg domates', '1 kavanoz domates salçası', '2 paket makarna', '1 kg pirinç', '1 kg bulgur',
    '1 kg kırmızı mercimek', '500 g yulaf', '1 kg un', '1 kg tavuk göğsü', 'tuz', 'karabiber', 'pul biber', 'kimyon', 'nane'];

  /* ---------- eski veriler: eksik/bozuk alanları temizle ---------- */
  function num(v){ var n = typeof v === 'number' ? v : parseFloat(String(v == null ? '' : v).replace(',', '.')); return isFinite(n) ? n : null; }
  function str(v, max){ return typeof v === 'string' ? v.slice(0, max || 120) : ''; }
  function normItem(x, isList){
    if (!x || typeof x !== 'object' || !str(x.name)) return null;
    var o = { id: str(x.id, 40) || newId(), name: str(x.name), foodId: str(x.foodId, 80) || null, qty: num(x.qty), unit: str(x.unit, 20) || null, gpu: num(x.gpu), at: num(x.at) || 0 };
    if (o.qty != null && o.qty < 0) o.qty = 0;
    if (o.qty != null && !o.unit) o.unit = 'adet';
    if (isList){
      o.key = str(x.key, 120) || keyOf(o.foodId, o.name); o.g = num(x.g); o.aisle = str(x.aisle, 20) || aisleOf(o.name, o.foodId);
      o.done = !!x.done; o.src = Array.isArray(x.src) ? x.src.filter(function(s){ return typeof s === 'string'; }).slice(0, 12) : [];
      o.manual = !!x.manual; o.wk = !!x.wk;
    } else {
      o.area = str(x.area, 20) || areaOf(o.name, o.foodId); o.full = num(x.full); o.lowAt = num(x.lowAt);
      o.exp = typeof x.exp === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(x.exp) ? x.exp : null;
    }
    return o;
  }
  function normalize(src, out){
    var k = src && src.kitchen && typeof src.kitchen === 'object' ? src.kitchen : {};
    out.kitchen = {
      pantry: (Array.isArray(k.pantry) ? k.pantry : []).map(function(x){ return normItem(x, false); }).filter(Boolean),
      list: (Array.isArray(k.list) ? k.list : []).map(function(x){ return normItem(x, true); }).filter(Boolean),
      week: (Array.isArray(k.week) ? k.week : []).filter(function(w){ return w && typeof w.recipeId === 'string'; }).map(function(w){ return { recipeId:w.recipeId, servings: num(w.servings) || null }; })
    };
    return out.kitchen;
  }
  function ensure(state){ if (!state.kitchen) normalize({}, state); return state.kitchen; }

  W.MutfakCore = {
    parseItem:parseItem, gramsOf:gramsOf, makePantryItem:makePantryItem, addToPantry:addToPantry, convert:convert, isLow:isLow, expState:expState,
    recipeNeeds:recipeNeeds, checkRecipe:checkRecipe, needText:needText, cookPlan:cookPlan, applyCook:applyCook,
    buyAmount:buyAmount, roundBuy:roundBuy, packHint:packHint, addToList:addToList, missingFromCheck:missingFromCheck, manualItem:manualItem,
    weekNeeds:weekNeeds, rebuildWeekList:rebuildWeekList, finishShopping:finishShopping, groupList:groupList, shareText:shareText, itemQtyText:itemQtyText,
    aisleOf:aisleOf, areaOf:areaOf, aisleInfo:aisleInfo, areaInfo:areaInfo, AISLES:AISLES, AREAS:AREAS, STAPLES:STAPLES,
    fmtQty:fmtQty, unitLabel:unitLabel, keyOf:keyOf, baseName:baseName, fold:fold, normalize:normalize, ensure:ensure, newId:newId, daysBetween:daysBetween
  };
})();
