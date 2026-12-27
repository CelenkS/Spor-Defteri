/* Spor Defteri - tarif hesaplama motoru.
   Yapıştırılan tarifi satırlara ayırır, başlık / yapılış / porsiyon satırlarını ayıklar, her malzemenin
   miktarını, ölçüsünü ve besinini bulur, gramını hesaplar. index.html bu dosyadaki RecipeEngine'i kullanır;
   tools/tarif/bench.js aynı dosyayı Node'da çalıştırıp gerçekçi tariflerle doğrular.

   Satır nesnesi (index.html'deki arayüzle uyumlu):
   { line, parsed, cands:[foodId], foodId, grams, note, est, miss, ai }
   rows.meta = { name, servings, ignored:[{ line, why }] } */
(function(){
  'use strict';
  var W = typeof window !== 'undefined' ? window : globalThis;
  function db(){ return W.FOOD_DB || []; }
  var BY_ID = null, BY_LEN = -1;
  function foodById(id){
    if (!id) return null;
    if (!BY_ID || BY_LEN !== db().length){ BY_ID = {}; BY_LEN = db().length; db().forEach(function(f){ BY_ID[f.id] = f; }); }
    return BY_ID[id] || null;
  }

  /* ---------- metin yardımcıları ---------- */
  var FRAC = { '½':' 1/2', '¼':' 1/4', '¾':' 3/4', '⅓':' 1/3', '⅔':' 2/3', '⅛':' 1/8', '⅕':' 1/5' };
  function fold(s){
    return String(s == null ? '' : s).replace(/[½¼¾⅓⅔⅛⅕]/g, function(c){ return FRAC[c]; })
      .toLocaleLowerCase('tr-TR')
      .replace(/ı/g,'i').replace(/ğ/g,'g').replace(/ü/g,'u').replace(/ş/g,'s').replace(/ö/g,'o').replace(/ç/g,'c').replace(/[âà]/g,'a').replace(/[îì]/g,'i').replace(/[ûù]/g,'u').replace(/é/g,'e')
      .replace(/i̇/g, 'i').replace(/[–—−]/g, '-').replace(/[’‘`´]/g, "'").replace(/\s+/g, ' ').trim();
  }
  function words(s){ return fold(s).replace(/[^a-z0-9% ]+/g, ' ').split(' ').filter(Boolean); }
  function r1(n){ return Math.round(n * 10) / 10; }
  function fmt(n){ return String(r1(n)).replace('.', ','); }

  /* ---------- sayılar ---------- */
  var NUMW = { bir:1, iki:2, uc:3, dort:4, bes:5, alti:6, yedi:7, sekiz:8, dokuz:9, on:10, yirmi:20, otuz:30, kirk:40, elli:50, yuz:100 };
  var NUM_RE = '(\\d+\\s+\\d+\\s*/\\s*\\d+|\\d+\\s*/\\s*\\d+|\\d+(?:[.,]\\d+)?)';
  function numVal(t){
    t = String(t).trim(); var m;
    if ((m = t.match(/^(\d+)\s+(\d+)\s*\/\s*(\d+)$/))) return +m[1] + (+m[3] ? m[2] / m[3] : 0);
    if ((m = t.match(/^(\d+)\s*\/\s*(\d+)$/))) return +m[2] ? m[1] / m[2] : 0;
    return parseFloat(t.replace(',', '.'));
  }
  var QTY_RE = new RegExp('^' + NUM_RE + '(?:\\s*(?:-|ila|ile|veya|ya da)\\s*' + NUM_RE + ')?(?=\\s|[a-z(]|$)');
  /* baştaki miktarı oku: "1,5", "1 1/2", "2-3", "bir buçuk", "yarım", "çeyrek", "birkaç" */
  function readQty(s){
    var m, q = null;
    if ((m = s.match(QTY_RE))){
      q = numVal(m[1]); if (m[2]) q = (q + numVal(m[2])) / 2;
      s = s.slice(m[0].length).trim();
    } else if ((m = s.match(/^(yarim|ceyrek|birkac|bir kac|bir iki|iki uc|uc dort|dort bes)(?![a-z])/))){
      if (/^yarim\s+yagli/.test(s)) return null;
      q = { yarim:0.5, ceyrek:0.25, birkac:2, 'bir kac':2, 'bir iki':1.5, 'iki uc':2.5, 'uc dort':3.5, 'dort bes':4.5 }[m[1]];
      s = s.slice(m[0].length).trim();
    } else if ((m = s.match(/^([a-z]+)(?:\s+([a-z]+))?/)) && NUMW[m[1]] != null){
      q = NUMW[m[1]]; s = s.slice(m[1].length).trim();
      if (m[2] && NUMW[m[2]] != null && NUMW[m[2]] < 10 && q >= 10){ q += NUMW[m[2]]; s = s.slice(m[2].length).trim(); }
    }
    if (q == null || !isFinite(q)) return null;
    if ((m = s.match(/^bucuk(?![a-z])/))){ q += 0.5; s = s.slice(m[0].length).trim(); }
    return { q:q, rest:s };
  }

  /* ---------- ölçü birimleri ---------- */
  var UNITS = [
    ['kilogram|kilo|kg', { k:'g', mul:1000 }],
    ['miligram|mg', { k:'g', mul:0.001 }],
    ['gramlik|gram|grm|gr|g', { k:'g', mul:1 }],
    ['mililitre|ml|cc', { k:'ml', mul:1 }],
    ['santilitre|cl', { k:'ml', mul:10 }],
    ['litrelik|litre|lt|l', { k:'ml', mul:1000 }],
    ['su bardagi dolusu|su bardagindan|su bardagi|su bardak|subardagi|s\\.b\\.?|sb|bardagi|bardak', { k:'sb', vol:200 }],
    ['cay bardagi dolusu|cay bardagindan|cay bardagi|cay bardak|c\\.b\\.?|cb', { k:'cb', vol:100 }],
    ['kahve fincani|kahve fincan|fincan', { k:'fincan', vol:75 }],
    ['kupa', { k:'kupa', vol:250 }],
    ['cup', { k:'cup', vol:240 }],
    ['yemek kasigi|yemek kasik|corba kasigi|y\\.k\\.?|yk|tbsp|kasik', { k:'yk', vol:15 }],
    ['tatli kasigi|tatli kasik|t\\.k\\.?|tk', { k:'tk', vol:7 }],
    ['cay kasigi|cay kasik|c\\.k\\.?|ck|tsp', { k:'ck', vol:5 }],
    ['kahve kasigi|kahve kasik', { k:'kk', vol:2.5 }],
    ['adet|tane|ad\\.', { k:'adet', cnt:1 }],
    ['dis', { k:'dis', cnt:1 }], ['bas', { k:'bas', cnt:1 }], ['demet', { k:'demet', cnt:1 }], ['dal', { k:'dal', cnt:1 }],
    ['yaprak', { k:'yaprak', cnt:1 }], ['dilim', { k:'dilim', cnt:1 }], ['avuc', { k:'avuc', cnt:1 }], ['kase', { k:'kase', cnt:1 }],
    ['paket', { k:'paket', cnt:1 }], ['kutu', { k:'kutu', cnt:1 }], ['kavanoz', { k:'kavanoz', cnt:1 }], ['sise', { k:'sise', cnt:1 }],
    ['poset', { k:'paket', cnt:1 }], ['tablet', { k:'tablet', cnt:1 }], ['kare', { k:'kare', cnt:1 }], ['kalip', { k:'kalip', cnt:1 }],
    ['top', { k:'top', cnt:1 }], ['parca', { k:'parca', cnt:1 }], ['tutam', { k:'tutam', cnt:1 }], ['cimdik', { k:'tutam', cnt:0.6 }],
    ['porsiyon', { k:'porsiyon', cnt:1 }], ['olcek|olcu|scoop', { k:'olcek', cnt:1 }], ['kepce', { k:'kepce', cnt:1 }], ['salkim', { k:'salkim', cnt:1 }],
    ['kocan', { k:'kocan', cnt:1 }], ['sap', { k:'sap', cnt:1 }]
  ].map(function(u){ return { re: new RegExp('^(?:' + u[0] + ')(?![a-z])\\.?'), u: u[1] }; });
  var UNIT_LABEL = { sb:'su bardağı', cb:'çay bardağı', fincan:'kahve fincanı', kupa:'kupa', cup:'cup', yk:'yemek kaşığı', tk:'tatlı kaşığı', ck:'çay kaşığı', kk:'kahve kaşığı',
    adet:'adet', dis:'diş', bas:'baş', demet:'demet', dal:'dal', yaprak:'yaprak', dilim:'dilim', avuc:'avuç', kase:'kase', paket:'paket', kutu:'kutu', kavanoz:'kavanoz', sise:'şişe',
    tablet:'tablet', kare:'kare', kalip:'kalıp', top:'top', parca:'parça', tutam:'tutam', porsiyon:'porsiyon', olcek:'ölçek', kepce:'kepçe', salkim:'salkım', kocan:'koçan', sap:'sap' };
  function readUnit(s){
    for (var i = 0; i < UNITS.length; i++){ var m = s.match(UNITS[i].re); if (m) return { u:UNITS[i].u, rest:s.slice(m[0].length).trim() }; }
    return null;
  }
  function unitDef(k){ for (var i = 0; i < UNITS.length; i++) if (UNITS[i].u.k === k) return UNITS[i].u; return null; }

  /* ---------- malzeme sözlüğü: tarif dilindeki adlar -> veritabanı kaydı (çiğ / kuru hali) ---------- */
  var MAP = {
    'un':'b-bugday-unu', 'bugday unu':'b-bugday-unu', 'beyaz un':'b-bugday-unu', 'tam bugday unu':'b-tam-bugday-unu', 'kepekli un':'b-tam-bugday-unu', 'cavdar unu':'b-tam-bugday-unu',
    'misir unu':'b-misir-unu', 'pirinc unu':'b-pirinc-unu', 'nohut unu':'b-nohut-unu', 'nisasta':'b-misir-nisastasi', 'misir nisastasi':'b-misir-nisastasi', 'bugday nisastasi':'b-misir-nisastasi',
    'galeta unu':'b-galeta-unu', 'galeta':'b-galeta-unu', 'irmik':'b-irmik',
    'pirinc':'b-pirinc-kuru', 'baldo':'b-pirinc-kuru', 'baldo pirinc':'b-pirinc-kuru', 'osmancik':'b-pirinc-kuru', 'osmancik pirinc':'b-pirinc-kuru', 'pilavlik pirinc':'b-pirinc-kuru', 'basmati':'b-basmati-kuru', 'basmati pirinc':'b-basmati-kuru', 'esmer pirinc':'b-esmer-pirinc-kuru',
    'bulgur':'b-bulgur-kuru', 'kuskus':'b-kuskus-kuru', 'kinoa':'b-kinoa-kuru', 'karabugday':'b-karabugday-kuru', 'arpa':'b-arpa-kuru', 'asurelik bugday':'b-asurelik-bugday', 'yulaf':'b-yulaf-ezmesi', 'yulaf ezmesi':'b-yulaf-ezmesi', 'yulaf kepegi':'b-yulaf-ezmesi',
    'makarna':'b-makarna-kuru', 'spagetti':'b-makarna-kuru', 'spaghetti':'b-makarna-kuru', 'penne':'b-makarna-kuru', 'kalem makarna':'b-makarna-kuru', 'burgu makarna':'b-makarna-kuru', 'fiyonk makarna':'b-makarna-kuru', 'lazanya':'b-makarna-kuru', 'noodle':'b-makarna-kuru',
    'tam bugday makarna':'b-tam-bugday-makarna-kuru', 'eriste':'b-eriste-kuru', 'sehriye':'b-sehriye-kuru', 'arpa sehriye':'b-sehriye-kuru', 'tel sehriye':'b-sehriye-kuru', 'granola':'b-granola', 'musli':'b-musli', 'misir gevregi':'b-misir-gevregi',
    'mercimek':'b-kirmizi-mercimek-kuru', 'kirmizi mercimek':'b-kirmizi-mercimek-kuru', 'yesil mercimek':'b-yesil-mercimek-kuru', 'nohut':'b-nohut-kuru', 'kuru fasulye':'b-kuru-fasulye-kuru', 'barbunya':'b-barbunya-kuru', 'borulce':'b-borulce-kuru',
    'kirmizi fasulye':'b-kirmizi-fasulye-kuru', 'siyah fasulye':'b-siyah-fasulye-kuru', 'mas fasulyesi':'b-mas-fasulyesi-kuru', 'soya kiymasi':'b-soya-kiymasi-kuru', 'tofu':'b-tofu', 'kuru bakla':'b-bakla-kuru',
    'ekmek':'b-beyaz-ekmek', 'beyaz ekmek':'b-beyaz-ekmek', 'ekmek ici':'b-beyaz-ekmek', 'tam bugday ekmegi':'b-tam-bugday-ekmegi', 'kepekli ekmek':'b-kepekli-ekmek', 'tost ekmegi':'b-tost-ekmegi', 'lavas':'b-lavas', 'tortilla':'b-tortilla', 'yufka':'b-yufka', 'baklavalik yufka':'b-yufka', 'milfoy':'b-milfoy', 'bazlama':'b-bazlama', 'hamburger ekmegi':'b-hamburger-ekmegi',
    'seker':'c-toz-seker', 'toz seker':'c-toz-seker', 'kup seker':'c-toz-seker', 'esmer seker':'c-esmer-seker', 'pudra sekeri':'c-pudra-sekeri', 'pudra':'c-pudra-sekeri', 'bal':'c-bal', 'pekmez':'c-uzum-pekmezi', 'uzum pekmezi':'c-uzum-pekmezi', 'keciboynuzu pekmezi':'c-keciboynuzu-pekmezi', 'harnup pekmezi':'c-keciboynuzu-pekmezi',
    'recel':'c-recel', 'nar eksisi':'c-nar-eksisi', 'tahin':'c-tahin', 'fistik ezmesi':'c-fistik-ezmesi', 'yer fistigi ezmesi':'c-fistik-ezmesi', 'findik ezmesi':'c-findik-ezmesi-sade', 'kakaolu findik ezmesi':'c-findik-ezmesi-kakaolu', 'nutella':'c-findik-ezmesi-kakaolu', 'badem ezmesi':'c-badem-ezmesi',
    'yag':'c-aycicek-yagi', 'sivi yag':'c-aycicek-yagi', 'siviyag':'c-aycicek-yagi', 'zeytinyag':'c-zeytinyagi', 'aycicek yagi':'c-aycicek-yagi', 'aycicegi yagi':'c-aycicek-yagi', 'bitkisel yag':'c-aycicek-yagi', 'kizartmalik yag':'c-aycicek-yagi', 'misirozu yagi':'c-misirozu-yagi', 'misir ozu yagi':'c-misirozu-yagi', 'kanola yagi':'c-kanola-yagi',
    'zeytinyagi':'c-zeytinyagi', 'zeytin yagi':'c-zeytinyagi', 'sizma zeytinyagi':'c-zeytinyagi', 'riviera zeytinyagi':'c-zeytinyagi', 'susam yagi':'c-susam-yagi', 'hindistan cevizi yagi':'c-hindistancevizi-yagi', 'hindistancevizi yagi':'c-hindistancevizi-yagi',
    'tereyagi':'c-tereyagi', 'tereyag':'c-tereyagi', 'eritilmis tereyagi':'c-tereyagi', 'erimis tereyagi':'c-tereyagi', 'oda sicakliginda tereyagi':'c-tereyagi', 'margarin':'c-margarin', 'kek margarini':'c-margarin', 'sade yag':'c-sade-yag', 'ghee':'c-sade-yag',
    'sut':'a-sut-tam-yagli-3', 'tam yagli sut':'a-sut-tam-yagli-3', 'yarim yagli sut':'a-sut-yarim-yagli-1-5', 'az yagli sut':'a-sut-yarim-yagli-1-5', 'yagsiz sut':'a-sut-yagsiz', 'light sut':'a-sut-yagsiz', 'laktozsuz sut':'a-laktozsuz-sut-yarim-yagli', 'keci sutu':'a-keci-sutu', 'sut tozu':'a-sut-tozu-tam-yagli',
    'badem sutu':'c-badem-sutu', 'yulaf sutu':'c-yulaf-sutu', 'soya sutu':'c-soya-sutu', 'hindistan cevizi sutu':'m-hindistan-cevizi-sutu',
    'yogurt':'a-yogurt-tam-yagli', 'tam yagli yogurt':'a-yogurt-tam-yagli', 'yarim yagli yogurt':'a-yogurt-yarim-yagli', 'yagsiz yogurt':'a-yogurt-yagsiz', 'light yogurt':'a-yogurt-yagsiz', 'suzme yogurt':'a-suzme-yogurt-tam-yagli', 'yagsiz suzme yogurt':'a-suzme-yogurt-yagsiz', 'light suzme yogurt':'a-suzme-yogurt-yagsiz', 'yunan yogurdu':'a-suzme-yogurt-tam-yagli', 'koyun yogurdu':'a-koyun-yogurdu',
    'ayran':'a-ayran', 'kefir':'a-kefir-sade', 'kaymak':'a-kaymak', 'krema':'a-mutfak-kremasi-18', 'mutfak kremasi':'a-mutfak-kremasi-18', 'sivi krema':'a-krema-sivi-35-yag', 'cirpma kremasi':'a-krema-sivi-35-yag',
    'peynir':'a-beyaz-peynir-tam-yagli-inek', 'beyaz peynir':'a-beyaz-peynir-tam-yagli-inek', 'ezine peyniri':'a-beyaz-peynir-tam-yagli-inek', 'feta':'a-beyaz-peynir-tam-yagli-inek', 'feta peyniri':'a-beyaz-peynir-tam-yagli-inek', 'yarim yagli beyaz peynir':'a-beyaz-peynir-yarim-yagli', 'light peynir':'a-beyaz-peynir-yarim-yagli',
    'kasar':'a-kasar-peyniri-taze', 'kasar peyniri':'a-kasar-peyniri-taze', 'eski kasar':'a-kasar-peyniri-eski', 'light kasar':'a-kasar-peyniri-light', 'lor':'a-lor-peyniri', 'lor peyniri':'a-lor-peyniri', 'cokelek':'a-cokelek', 'labne':'a-labne', 'labne peyniri':'a-labne', 'krem peynir':'a-krem-peynir', 'mascarpone':'a-krem-peynir',
    'tulum peyniri':'a-tulum-peyniri', 'hellim':'a-hellim-peyniri', 'mozzarella':'a-mozzarella-tam-yagli', 'parmesan':'a-parmesan-peyniri', 'parmesan peyniri':'a-parmesan-peyniri', 'cheddar':'a-cheddar-peyniri', 'cheddar peyniri':'a-cheddar-peyniri', 'dil peyniri':'a-dil-peyniri', 'cecil':'a-dil-peyniri',
    'yumurta':'a-yumurta-cig-butun', 'yumurta aki':'a-yumurta-aki-cig', 'yumurta beyazi':'a-yumurta-aki-cig', 'yumurta sarisi':'a-yumurta-sarisi-cig', 'bildircin yumurtasi':'a-bildircin-yumurtasi',
    'tavuk':'a-tavuk-gogsu-cig-derisiz', 'tavuk gogsu':'a-tavuk-gogsu-cig-derisiz', 'tavuk gogus':'a-tavuk-gogsu-cig-derisiz', 'tavuk fileto':'a-tavuk-gogsu-cig-derisiz', 'pilic gogus':'a-tavuk-gogsu-cig-derisiz', 'tavuk eti':'a-tavuk-gogsu-cig-derisiz',
    'tavuk but':'a-tavuk-but-cig-derisiz-kemiksiz', 'tavuk pirzola':'a-tavuk-but-cig-derisiz-kemiksiz', 'pirzola tavuk':'a-tavuk-but-cig-derisiz-kemiksiz', 'tavuk baget':'a-tavuk-baget-cig-derili', 'baget':'a-tavuk-baget-cig-derili', 'tavuk kanat':'a-tavuk-kanat-cig-derili', 'kanat':'a-tavuk-kanat-cig-derili', 'tavuk kiyma':'a-tavuk-kiyma-cig', 'tavuk cigeri':'a-tavuk-cigeri-cig',
    'hindi':'a-hindi-gogsu-cig', 'hindi gogsu':'a-hindi-gogsu-cig', 'hindi kiyma':'a-hindi-kiyma-cig', 'hindi fume':'a-hindi-fume-dilimli',
    'kiyma':'a-dana-kiyma-15-yagli-cig', 'dana kiyma':'a-dana-kiyma-15-yagli-cig', 'orta yagli kiyma':'a-dana-kiyma-15-yagli-cig', 'yagli kiyma':'a-dana-kiyma-20-yagli-cig', 'az yagli kiyma':'a-dana-kiyma-10-yagli-cig', 'yagsiz kiyma':'a-dana-kiyma-az-yagli-5-cig', 'kuzu kiyma':'a-kuzu-kiyma-cig', 'koftelik kiyma':'a-dana-kiyma-15-yagli-cig',
    'et':'a-dana-kusbasi-orta-yagli-cig', 'kusbasi':'a-dana-kusbasi-orta-yagli-cig', 'kusbasi et':'a-dana-kusbasi-orta-yagli-cig', 'dana eti':'a-dana-kusbasi-orta-yagli-cig', 'dana kusbasi':'a-dana-kusbasi-orta-yagli-cig', 'kirmizi et':'a-dana-kusbasi-orta-yagli-cig', 'sote etlik':'a-dana-kusbasi-orta-yagli-cig', 'haslamalik et':'a-dana-kusbasi-orta-yagli-cig',
    'dana but':'a-dana-eti-yagsiz-but-cig', 'biftek':'a-dana-eti-yagsiz-but-cig', 'bonfile':'a-dana-bonfile-cig', 'antrikot':'a-dana-antrikot-cig', 'kontrfile':'a-dana-kontrfile-cig', 'kuzu eti':'a-kuzu-but-cig', 'kuzu':'a-kuzu-but-cig', 'kuzu kusbasi':'a-kuzu-but-cig', 'kuzu pirzola':'a-kuzu-pirzola-cig', 'ciger':'a-dana-ciger-cig',
    'sucuk':'a-sucuk-cig', 'pastirma':'a-pastirma', 'salam':'a-dana-salam', 'sosis':'a-dana-sosis', 'jambon':'a-dana-jambon',
    'somon':'a-somon-cig-ciftlik', 'somon fileto':'a-somon-cig-ciftlik', 'levrek':'a-levrek-cig-ciftlik', 'cipura':'a-cipura-cig-ciftlik', 'hamsi':'a-hamsi-cig', 'alabalik':'a-alabalik-cig', 'palamut':'a-palamut-cig', 'uskumru':'a-uskumru-cig', 'mezgit':'a-mezgit-cig', 'morina':'a-morina-cig',
    'ton baligi':'a-ton-baligi-konserve-suda-suzulmus', 'karides':'a-karides-cig', 'kalamar':'a-kalamar-cig', 'ahtapot':'a-ahtapot-cig', 'midye':'a-midye-cig-ic',
    'sogan':'b-sogan', 'kuru sogan':'b-sogan', 'mor sogan':'b-sogan', 'arpacik sogan':'b-sogan', 'yesil sogan':'b-taze-sogan', 'taze sogan':'b-taze-sogan', 'sarimsak':'b-sarimsak',
    'domates':'b-domates', 'domates rendesi':'b-domates', 'ceri domates':'b-ceri-domates', 'kiraz domates':'b-ceri-domates', 'domates konservesi':'m-domates-konserve', 'konserve domates':'m-domates-konserve', 'domates puresi':'m-domates-puresi', 'passata':'m-domates-puresi', 'kurutulmus domates':'b-kuru-domates', 'kuru domates':'b-kuru-domates',
    'salca':'c-domates-salcasi', 'domates salcasi':'c-domates-salcasi', 'biber salcasi':'c-biber-salcasi', 'aci biber salcasi':'c-biber-salcasi', 'tatli biber salcasi':'c-biber-salcasi',
    'biber':'b-sivri-biber', 'sivri biber':'b-sivri-biber', 'yesil biber':'b-sivri-biber', 'carliston':'b-sivri-biber', 'carliston biber':'b-sivri-biber', 'koy biberi':'b-sivri-biber', 'dolmalik biber':'b-dolmalik-biber', 'kapya':'b-kapya-biber', 'kapya biber':'b-kapya-biber', 'kirmizi biber':'b-kapya-biber', 'kirmizi kapya':'b-kapya-biber', 'kirmizi kapya biber':'b-kapya-biber', 'renkli biber':'b-kapya-biber', 'aci biber':'b-aci-biber',
    'patates':'b-patates-cig', 'tatli patates':'b-tatli-patates-cig', 'havuc':'b-havuc', 'kabak':'b-kabak', 'sakiz kabagi':'b-kabak', 'bal kabagi':'b-bal-kabagi', 'patlican':'b-patlican', 'kemer patlican':'b-patlican', 'ispanak':'b-ispanak', 'pirasa':'b-pirasa', 'karnabahar':'b-karnabahar', 'brokoli':'b-brokoli',
    'lahana':'b-beyaz-lahana', 'beyaz lahana':'b-beyaz-lahana', 'kirmizi lahana':'b-kirmizi-lahana', 'mor lahana':'b-kirmizi-lahana', 'kara lahana':'b-kara-lahana', 'kereviz':'b-kereviz-koku', 'kereviz sapi':'b-kereviz-sapi', 'pancar':'b-pancar', 'turp':'b-turp', 'salgam':'b-salgam', 'enginar':'b-enginar', 'bamya':'b-bamya',
    'taze fasulye':'b-taze-fasulye', 'cali fasulye':'b-taze-fasulye', 'ayse kadin fasulye':'b-taze-fasulye', 'bezelye':'b-bezelye', 'misir':'b-misir-konserve', 'konserve misir':'b-misir-konserve', 'misir konservesi':'b-misir-konserve', 'mantar':'b-mantar', 'kultur mantari':'b-mantar', 'istiridye mantari':'b-mantar', 'kuskonmaz':'b-kuskonmaz', 'pazi':'b-pazi',
    'maydanoz':'b-maydanoz', 'dereotu':'b-dereotu', 'taze nane':'b-taze-nane', 'roka':'b-roka', 'marul':'b-marul', 'gobek marul':'b-gobek-marul', 'kivircik':'b-marul', 'kivircik marul':'b-marul', 'aysberg':'b-gobek-marul', 'salatalik':'b-salatalik', 'hiyar':'b-salatalik', 'zencefil':'b-zencefil', 'taze zencefil':'b-zencefil',
    'limon':'b-limon', 'limon suyu':'b-limon-suyu', 'portakal':'b-portakal', 'portakal suyu':'c-portakal-suyu-taze', 'mandalina':'b-mandalina',
    'muz':'b-muz', 'cilek':'b-cilek', 'elma':'b-elma', 'armut':'b-armut', 'seftali':'b-seftali', 'kayisi':'b-kayisi', 'kiraz':'b-kiraz', 'visne':'b-visne', 'uzum':'b-uzum', 'yaban mersini':'b-yaban-mersini', 'blueberry':'b-yaban-mersini', 'ahududu':'b-ahududu', 'frambuaz':'b-ahududu', 'bogurtlen':'b-bogurtlen', 'dut':'b-dut',
    'mango':'b-mango', 'ananas':'b-ananas', 'kivi':'b-kivi', 'avokado':'b-avokado', 'nar':'b-nar', 'nar tanesi':'b-nar', 'ayva':'b-ayva', 'incir':'b-incir',
    'kuru uzum':'b-kuru-uzum', 'kus uzumu':'b-kuru-uzum', 'kuru kayisi':'b-kuru-kayisi', 'kuru incir':'b-kuru-incir', 'kuru erik':'b-kuru-erik', 'hurma':'b-hurma-kucuk', 'medjool hurma':'b-hurma-medjool',
    'ceviz':'c-ceviz', 'ceviz ici':'c-ceviz', 'findik':'c-findik-cig', 'findik ici':'c-findik-cig', 'kavrulmus findik':'c-findik-kavrulmus', 'badem':'c-badem-cig', 'badem ici':'c-badem-cig', 'kavrulmus badem':'c-badem-kavrulmus', 'antep fistigi':'c-antep-fistigi-cig', 'fistik':'c-antep-fistigi-cig',
    'yer fistigi':'c-yer-fistigi-cig', 'kaju':'c-kaju-cig', 'cam fistigi':'c-cam-fistigi', 'dolmalik fistik':'c-cam-fistigi', 'susam':'c-susam', 'keten tohumu':'c-keten-tohumu', 'chia':'c-chia', 'chia tohumu':'c-chia', 'hindistan cevizi':'c-hindistan-cevizi-rendesi', 'hindistan cevizi rendesi':'c-hindistan-cevizi-rendesi', 'kabak cekirdegi':'c-kabak-cekirdegi-cig', 'aycicek cekirdegi':'c-aycicek-cekirdegi-cig',
    'yesil zeytin':'c-yesil-zeytin', 'zeytin':'c-siyah-zeytin', 'siyah zeytin':'c-siyah-zeytin', 'mayonez':'c-mayonez', 'ketcap':'c-ketcap', 'hardal':'c-hardal', 'soya sosu':'c-soya-sosu', 'pesto':'c-pesto', 'barbeku sos':'c-barbeku-sos',
    'kakao':'m-kakao', 'kakao tozu':'m-kakao', 'bitter cikolata':'c-bitter-cikolata', 'bitter':'c-bitter-cikolata', 'kuvertur':'c-bitter-cikolata', 'bitter kuvertur':'c-bitter-cikolata', 'cikolata':'c-sutlu-cikolata', 'sutlu cikolata':'c-sutlu-cikolata', 'damla cikolata':'c-sutlu-cikolata', 'beyaz cikolata':'c-beyaz-cikolata', 'sutlu kuvertur':'c-sutlu-cikolata',
    'biskuvi':'c-petibor', 'petibor':'c-petibor', 'kabartma tozu':'m-kabartma-tozu', 'kabartma':'m-kabartma-tozu', 'karbonat':'m-karbonat', 'vanilin':'m-vanilin', 'vanilya':'m-vanilin', 'vanilya sekeri':'m-vanilin', 'vanilya ozu':'m-vanilin',
    'maya':'m-kuru-maya', 'kuru maya':'m-kuru-maya', 'instant maya':'m-kuru-maya', 'yas maya':'m-yas-maya', 'sirke':'m-sirke', 'elma sirkesi':'m-sirke', 'uzum sirkesi':'m-sirke',
    'et suyu':'m-et-suyu', 'tavuk suyu':'m-et-suyu', 'kemik suyu':'m-et-suyu', 'sebze suyu':'m-et-suyu', 'haslama suyu':'m-et-suyu', 'bulyon':'m-bulyon', 'suyu bulyon':'m-bulyon', 'tavuk suyu bulyon':'m-bulyon', 'et suyu bulyon':'m-bulyon', 'bulyon tablet':'m-bulyon', 'et bulyon':'m-bulyon', 'tavuk bulyon':'m-bulyon',
    'whey':'a-protein-tozu-whey-konsantre', 'protein tozu':'a-protein-tozu-whey-konsantre', 'whey protein':'a-protein-tozu-whey-konsantre', 'izolat':'a-protein-tozu-whey-izolat', 'kazein':'a-protein-tozu-kazein', 'kreatin':'a-kreatin-monohidrat',
    'su':'c-su', 'sicak su':'c-su', 'soguk su':'c-su', 'ilik su':'c-su', 'kaynar su':'c-su', 'kaynamis su':'c-su', 'icme suyu':'c-su', 'buz':'c-su', 'buz kupu':'c-su', 'maden suyu':'c-soda', 'soda':'c-soda',
    'tuz':'m-tuz', 'kaya tuzu':'m-tuz', 'deniz tuzu':'m-tuz',
    'baharat':'m-baharat', 'karabiber':'m-baharat', 'pul biber':'m-baharat', 'kirmizi pul biber':'m-baharat', 'toz biber':'m-baharat', 'kirmizi toz biber':'m-baharat', 'tatli toz biber':'m-baharat', 'aci toz biber':'m-baharat', 'isot':'m-baharat', 'kimyon':'m-baharat', 'kekik':'m-baharat', 'kuru kekik':'m-baharat',
    'nane':'m-baharat', 'kuru nane':'m-baharat', 'sumak':'m-baharat', 'tarcin':'m-baharat', 'toz tarcin':'m-baharat', 'zerdecal':'m-baharat', 'kori':'m-baharat', 'yenibahar':'m-baharat', 'karanfil':'m-baharat', 'muskat':'m-baharat', 'toz zencefil':'m-baharat', 'feslegen':'m-baharat', 'kuru feslegen':'m-baharat',
    'biberiye':'m-baharat', 'defne':'m-baharat', 'defne yapragi':'m-baharat', 'kisnis':'m-baharat', 'corek otu':'m-baharat', 'cemen':'m-baharat', 'safran':'m-baharat', 'kofte baharati':'m-baharat', 'kuru dereotu':'m-baharat', 'kirmizi biber tozu':'m-baharat', 'paprika':'m-baharat', 'garam masala':'m-baharat'
  };
  var DRY_HERB = /\b(nane|kekik|feslegen|biberiye|dereotu|defne|pul|isot|kisnis)\b/;

  /* hazırlık / süs kelimeleri: yedek aramada gürültü sayılır */
  var FILL = ('dogranmis dogranip kup kupler ince iri kiyilmis kiyim rendelenmis rende julyen yemeklik ilik soguk oda sicakliginda sicakliginda eritilmis erimis yumusamis yumusak dovulmus cekilmis ' +
    'soyulmus kabugu kabuklari soyulup ayiklanmis yikanmis suzulmus suzulup islatilmis islatip onceden aksamdan gece gun bayat taze kalitede ev yapimi hazir organik secme iyi kaliteli ' +
    'istege gore bagli goz karari yeteri yeterince kadar biraz bol az cok yaklasik civari ortalama toplam en tercihen dilediginiz sevdiginiz herhangi bir icin uzeri uzerine arasi ici kalan ' +
    've ile veya ya da yada de da gibi olarak olan olmak adet tane boy boyda orta buyuk kucuk ufak dolusu silme tepeleme agzina dolu kemiksiz derisiz').split(' ').reduce(function(o, w){ o[w] = 1; return o; }, {});
  var STATE_WORDS = { haslanmis:'has', haslama:'has', pismis:'pis', pisirilmis:'pis', izgara:'izg', izgarada:'izg', izgaralanmis:'izg', firinda:'fir', firinlanmis:'fir', kizarmis:'tav', kizartilmis:'tav', konserve:'kon', konservesi:'kon' };
  var STATE_IDS = { cig:1, kuru:1, haslanmis:1, pismis:1, izgara:1, firin:1, tava:1, konserve:1, kizartma:1, unlu:1, suzulmus:1, suda:1 };
  var COOKED_PREF = { has:['haslanmis','pismis'], pis:['pismis','haslanmis','izgara','firin'], izg:['izgara','pismis','firin'], fir:['firin','izgara','pismis'], tav:['tava','kizartma','pismis'], kon:['konserve','haslanmis'] };

  /* Türkçe ekleri sözlüğe göre at: "yumurtayı"→yumurta, "soğanları"→sogan, "unu"→un, "mercimeği"→mercimek */
  var SUFFIX = ['larindan','lerinden','larini','lerini','larina','lerine','lari','leri','lar','ler','nin','nun','yla','yle','dan','den','tan','ten','yi','yu','ya','ye','in','un','si','su','da','de','ta','te','la','le','i','u','a','e','n'];
  var VOCAB = null, PHRASES = null, IDX_LEN = -1;
  function soften(w){ var l = w.slice(-1); return l === 'g' ? w.slice(0, -1) + 'k' : l === 'd' ? w.slice(0, -1) + 't' : l === 'b' ? w.slice(0, -1) + 'p' : null; }
  function buildIndex(){
    if (PHRASES && IDX_LEN === db().length) return;
    PHRASES = {}; VOCAB = {}; IDX_LEN = db().length; CORES = null;
    db().forEach(function(f){
      var base = words(f.name.replace(/\(.*?\)/g, '')).join(' ');
      [base].concat((f.aliases || []).map(function(a){ return words(a).join(' '); })).forEach(function(p){
        if (p && !PHRASES[p]) PHRASES[p] = { id:f.id, db:true };
      });
    });
    Object.keys(MAP).forEach(function(p){ if (foodById(MAP[p])) PHRASES[p] = { id:MAP[p] }; });
    Object.keys(PHRASES).forEach(function(p){ p.split(' ').forEach(function(w){ VOCAB[w] = 1; }); });
  }
  function variants(w){
    var out = [w];
    if (w.length < 3) return out;
    for (var i = 0; i < SUFFIX.length; i++){
      var s = SUFFIX[i];
      if (w.length - s.length >= 2 && w.slice(-s.length) === s){
        var r = w.slice(0, -s.length);
        if (VOCAB[r] && out.indexOf(r) < 0) out.push(r);
        var sr = soften(r); if (sr && VOCAB[sr] && out.indexOf(sr) < 0) out.push(sr);
      }
    }
    return out;
  }
  /* en uzun sözlük ifadesi; eşitlikte sondaki kazanır (Türkçede baş isim sondadır) */
  function phraseMatch(toks){
    var best = null, vs = toks.map(variants);
    for (var n = Math.min(4, toks.length); n >= 1 && !best; n--){
      for (var i = 0; i + n <= toks.length; i++){
        var combos = [''];
        for (var j = i; j < i + n; j++){
          var nx = [];
          for (var a = 0; a < combos.length; a++) for (var b = 0; b < vs[j].length && nx.length < 48; b++) nx.push(combos[a] ? combos[a] + ' ' + vs[j][b] : vs[j][b]);
          combos = nx;
        }
        for (var k = 0; k < combos.length; k++){
          var hit = PHRASES[combos[k]];
          if (hit){
            var sc = (hit.db ? 0 : 3) + i * 0.1;
            if (!best || sc > best.sc) best = { id:hit.id, sc:sc, n:n, at:i, phrase:combos[k] };
            break;
          }
        }
      }
    }
    return best;
  }
  var CORES = null;
  function coreOf(id){ return id.split('-').filter(function(t){ return !STATE_IDS[t]; }).join('-'); }
  function siblings(id){
    if (!CORES){ CORES = {}; db().forEach(function(f){ var c = coreOf(f.id); (CORES[c] = CORES[c] || []).push(f.id); }); }
    return CORES[coreOf(id)] || [id];
  }
  function applyState(id, state){
    if (!state) return id;
    var pref = COOKED_PREF[state] || [], sib = siblings(id);
    for (var i = 0; i < pref.length; i++) for (var j = 0; j < sib.length; j++) if (sib[j].split('-').indexOf(pref[i]) >= 0) return sib[j];
    return id;
  }

  /* veritabanında puanlı yedek arama: hazır yemekler ve pişmiş haller geri planda */
  var PREPARED = { 'Ev yemekleri':1, 'Dışarıda yemek':1 };
  function fuzzy(toks, state, limit){
    var content = toks.filter(function(t){ return !FILL[t] && t.length > 1 && !/^\d/.test(t); });
    if (!content.length) return [];
    var vs = content.map(variants), out = [];
    db().forEach(function(f){
      var names = [f.name.replace(/\(.*?\)/g, '')].concat(f.aliases || []).map(function(a){ return ' ' + words(a).join(' ') + ' '; });
      var hay = names.join('|'), hit = 0, score = 0;
      vs.forEach(function(v){
        var got = 0;
        v.forEach(function(x){ if (!got && hay.indexOf(' ' + x + ' ') >= 0) got = 3; else if (!got && x.length >= 4 && hay.indexOf(' ' + x) >= 0) got = 1.5; });
        if (got){ hit++; score += got; }
      });
      if (!hit) return;
      var cov = hit / content.length;
      score += cov * 4;
      score -= Math.max(0, names[0].trim().split(' ').length - hit) * 0.4;
      if (PREPARED[f.cat]) score -= 4;
      var ids = f.id.split('-');
      var cooked = ids.some(function(t){ return /^(haslanmis|pismis|izgara|firin|tava|kizartma)$/.test(t); });
      if (cooked && !state) score -= 2;
      if (!cooked && (ids.indexOf('cig') >= 0 || ids.indexOf('kuru') >= 0) && !state) score += 0.5;
      out.push({ id:f.id, s:score, cov:cov });
    });
    out.sort(function(a, b){ return b.s - a.s; });
    return out.slice(0, limit || 6);
  }

  /* ---------- ölçü profilleri: 1 ölçü kaç gram (yoğunluk malzemeye göre değişir) ---------- */
  var PROF = {
    liquid:{ sb:200, yk:15, tk:7, ck:5, d:1 }, oil:{ sb:180, yk:13, tk:7, ck:4, d:0.9 }, butter:{ sb:190, yk:14, tk:7, ck:5, d:0.95 },
    flour:{ sb:115, yk:9, tk:5, ck:3 }, starch:{ sb:130, yk:9, tk:5, ck:3 }, riceflour:{ sb:140, yk:10, tk:5, ck:3 }, cornmeal:{ sb:130, yk:10, tk:5, ck:3 },
    powder:{ sb:130, yk:8, tk:5, ck:3 }, cocoa:{ sb:90, yk:7, tk:4, ck:2.5 }, sugar:{ sb:180, yk:13, tk:6, ck:4 },
    rice:{ sb:185, yk:13, tk:6, ck:4 }, legume:{ sb:180, yk:13, tk:6, ck:4 }, bulgur:{ sb:170, yk:12, tk:6, ck:4 }, semolina:{ sb:160, yk:11, tk:6, ck:4 },
    oats:{ sb:90, yk:8, tk:4, ck:3 }, flakes:{ sb:30, yk:4 }, granola:{ sb:100, yk:10, tk:5 }, crumbs:{ sb:110, yk:8, tk:4, ck:3 }, protein:{ sb:90, yk:8, tk:4, ck:3 },
    yogurt:{ sb:200, yk:20, tk:10, ck:5, d:1 }, thick:{ sb:220, yk:20, tk:10, ck:5, d:1.05 }, paste:{ sb:260, yk:16, tk:8, ck:5 }, syrup:{ sb:280, yk:20, tk:10, ck:7, d:1.4 },
    nutbutter:{ sb:240, yk:15, tk:8, ck:5 }, walnut:{ sb:100, yk:8, tk:4, ck:2 }, nuts:{ sb:140, yk:10, tk:5, ck:3 }, pine:{ sb:140, yk:9, tk:5, ck:3 }, dried:{ sb:150, yk:10, tk:5 },
    coconut:{ sb:80, yk:6, tk:3, ck:2 }, seeds:{ sb:140, yk:9, tk:5, ck:3 }, chia:{ sb:160, yk:12, tk:5, ck:3 },
    grated:{ sb:100, yk:7, tk:4 }, parmesan:{ sb:90, yk:6, tk:3 }, crumbled:{ sb:130, yk:15, tk:8 }, lor:{ sb:160, yk:20, tk:10 },
    berries:{ sb:150, yk:10 }, chopped:{ sb:130, yk:10, tk:5, ck:3 }, grated_veg:{ sb:110, yk:8 }, herb:{ sb:40, yk:4, tk:2, ck:1 }, mushroom:{ sb:70, yk:5 },
    peas:{ sb:145, yk:12, tk:6 }, cooked:{ sb:150, yk:15, tk:7 }, pasta:{ sb:90 }, sehriye:{ sb:160, yk:12, tk:6 }, eriste:{ sb:80, yk:8 },
    salt:{ sb:300, yk:18, tk:9, ck:5 }, spice:{ yk:7, tk:3, ck:2 }, herbdry:{ yk:3, tk:1.5, ck:1 }, leaven:{ yk:12, tk:6, ck:4 }, vanilla:{ yk:9, tk:5, ck:3 }, yeast:{ yk:9, tk:5, ck:3 },
    milkpowder:{ sb:100, yk:8, tk:4, ck:3 }
  };
  var PROF_OF = {
    'b-bugday-unu':'flour', 'b-tam-bugday-unu':'flour', 'b-nohut-unu':'flour', 'b-misir-nisastasi':'starch', 'b-pirinc-unu':'riceflour', 'b-misir-unu':'cornmeal', 'c-pudra-sekeri':'powder', 'm-kakao':'cocoa',
    'c-toz-seker':'sugar', 'c-esmer-seker':'sugar', 'b-pirinc-kuru':'rice', 'b-basmati-kuru':'rice', 'b-esmer-pirinc-kuru':'rice', 'b-bulgur-kuru':'bulgur', 'b-kuskus-kuru':'bulgur', 'b-kinoa-kuru':'bulgur', 'b-karabugday-kuru':'bulgur', 'b-arpa-kuru':'rice', 'b-asurelik-bugday':'rice',
    'b-irmik':'semolina', 'b-yulaf-ezmesi':'oats', 'b-misir-gevregi':'flakes', 'b-granola':'granola', 'b-musli':'granola', 'b-galeta-unu':'crumbs', 'b-makarna-kuru':'pasta', 'b-tam-bugday-makarna-kuru':'pasta', 'b-sehriye-kuru':'sehriye', 'b-eriste-kuru':'eriste', 'b-soya-kiymasi-kuru':'oats',
    'c-tereyagi':'butter', 'c-margarin':'butter', 'c-margarin-light':'butter', 'c-sade-yag':'oil', 'c-hindistancevizi-yagi':'oil',
    'a-yogurt-tam-yagli':'yogurt', 'a-yogurt-yarim-yagli':'yogurt', 'a-yogurt-yagsiz':'yogurt', 'a-koyun-yogurdu':'yogurt', 'a-suzme-yogurt-tam-yagli':'thick', 'a-suzme-yogurt-yagsiz':'thick', 'a-labne':'thick', 'a-labne-light':'thick', 'a-krem-peynir':'thick', 'a-kaymak':'thick', 'a-yuksek-proteinli-yogurt-skyr-tipi':'thick',
    'c-domates-salcasi':'paste', 'c-biber-salcasi':'paste', 'c-bal':'syrup', 'c-uzum-pekmezi':'syrup', 'c-keciboynuzu-pekmezi':'syrup', 'c-nar-eksisi':'syrup', 'c-recel':'syrup',
    'c-tahin':'nutbutter', 'c-fistik-ezmesi':'nutbutter', 'c-findik-ezmesi-sade':'nutbutter', 'c-findik-ezmesi-kakaolu':'nutbutter', 'c-badem-ezmesi':'nutbutter', 'c-mayonez':'nutbutter', 'c-ketcap':'paste', 'c-hardal':'paste', 'c-pesto':'nutbutter',
    'c-ceviz':'walnut', 'c-pekan-cevizi':'walnut', 'c-findik-cig':'nuts', 'c-findik-kavrulmus':'nuts', 'c-badem-cig':'nuts', 'c-badem-kavrulmus':'nuts', 'c-antep-fistigi-cig':'nuts', 'c-antep-fistigi-kavrulmus':'nuts', 'c-yer-fistigi-cig':'nuts', 'c-yer-fistigi-kavrulmus':'nuts', 'c-kaju-cig':'nuts', 'c-kaju-kavrulmus':'nuts',
    'c-cam-fistigi':'pine', 'b-kuru-uzum':'dried', 'b-kuru-kayisi':'dried', 'b-kuru-incir':'dried', 'b-kuru-erik':'dried', 'b-hurma-kucuk':'dried', 'c-hindistan-cevizi-rendesi':'coconut',
    'c-susam':'seeds', 'c-keten-tohumu':'seeds', 'c-kabak-cekirdegi-cig':'seeds', 'c-aycicek-cekirdegi-cig':'seeds', 'c-chia':'chia',
    'a-kasar-peyniri-taze':'grated', 'a-kasar-peyniri-eski':'grated', 'a-kasar-peyniri-light':'grated', 'a-mozzarella-tam-yagli':'grated', 'a-mozzarella-az-yagli':'grated', 'a-cheddar-peyniri':'grated', 'a-parmesan-peyniri':'parmesan',
    'a-beyaz-peynir-tam-yagli-inek':'crumbled', 'a-beyaz-peynir-yarim-yagli':'crumbled', 'a-beyaz-peynir-koyun-keci-tam-yagli':'crumbled', 'a-tulum-peyniri':'crumbled', 'a-cokelek':'lor', 'a-lor-peyniri':'lor',
    'b-cilek':'berries', 'b-yaban-mersini':'berries', 'b-ahududu':'berries', 'b-bogurtlen':'berries', 'b-dut':'berries', 'b-visne':'berries', 'b-kiraz':'berries', 'b-uzum':'berries', 'b-nar':'berries',
    'b-maydanoz':'herb', 'b-dereotu':'herb', 'b-taze-nane':'herb', 'b-roka':'herb', 'b-ispanak':'herb', 'b-marul':'herb', 'b-gobek-marul':'herb', 'b-pazi':'herb', 'b-mantar':'mushroom', 'b-havuc':'grated_veg',
    'b-bezelye':'peas', 'b-misir-konserve':'peas', 'b-misir-haslanmis':'peas', 'b-limon-suyu':'liquid', 'm-sirke':'liquid', 'm-et-suyu':'liquid', 'c-su':'liquid', 'c-soda':'liquid',
    'm-tuz':'salt', 'm-baharat':'spice', 'm-kabartma-tozu':'leaven', 'm-karbonat':'leaven', 'm-vanilin':'vanilla', 'm-kuru-maya':'yeast', 'm-yas-maya':'yeast', 'a-sut-tozu-tam-yagli':'milkpowder',
    'a-protein-tozu-whey-konsantre':'protein', 'a-protein-tozu-whey-izolat':'protein', 'a-protein-tozu-kazein':'protein', 'a-protein-tozu-bitkisel-bezelye':'protein', 'a-kreatin-monohidrat':'protein', 'm-domates-konserve':'liquid', 'm-domates-puresi':'liquid'
  };
  function profileOf(f, query){
    var p = PROF_OF[f.id];
    if (p === 'spice' && DRY_HERB.test(query || '')) p = 'herbdry';
    if (p) return PROF[p];
    var ids = f.id.split('-');
    if (/-yagi$/.test(f.id) || f.id === 'c-zeytinyagi') return PROF.oil;
    if (f.unit === 'ml') return PROF.liquid;
    if (ids.some(function(t){ return /^(haslanmis|pismis|konserve)$/.test(t); })) return PROF.cooked;
    if (f.cat === 'Baklagil') return PROF.legume;
    if (f.cat === 'Sebze') return PROF.chopped;
    if (f.cat === 'Meyve') return PROF.berries;
    if (f.cat === 'Tahıl, ekmek, makarna') return PROF.flour;
    return { d:0.8 };
  }
  function volGrams(prof, key, ml){
    if (prof[key] != null) return prof[key];
    if (key === 'cb' && prof.sb) return prof.sb / 2;
    if (key === 'tk' && prof.yk) return prof.yk / 2;
    if (key === 'ck' && prof.yk) return prof.yk / 3;
    if (key === 'kk') return volGrams(prof, 'ck', 5) / 2;
    var d = prof.d || (prof.sb ? prof.sb / 200 : prof.yk ? prof.yk / 15 : 0.8);
    return ml * d;
  }

  /* sayılabilir ölçüler: önce bu tablo, sonra veritabanındaki porsiyon adı, en son genel değer */
  var COUNT = {
    'b-limon-suyu':{ adet:45 }, 'b-yufka':{ adet:165, yaprak:165, paket:500 }, 'b-taze-sogan':{ dal:15, adet:15, demet:100 }, 'b-maydanoz':{ dal:1.5, demet:50 }, 'b-dereotu':{ dal:1.5, demet:40 }, 'b-taze-nane':{ dal:2, yaprak:0.3 },
    'b-sarimsak':{ dis:4, adet:4, bas:40 }, 'b-roka':{ demet:80 }, 'b-ispanak':{ demet:250 }, 'm-kabartma-tozu':{ paket:10 }, 'm-vanilin':{ paket:5 }, 'm-kuru-maya':{ paket:10 }, 'm-yas-maya':{ paket:42 }, 'm-bulyon':{ adet:10 },
    'c-tereyagi':{ paket:250, kalip:250 }, 'c-margarin':{ paket:250, kalip:250 }, 'a-mutfak-kremasi-18':{ kutu:200, paket:200 }, 'a-krema-sivi-35-yag':{ kutu:200, paket:200 }, 'm-domates-konserve':{ kutu:400 },
    'b-makarna-kuru':{ paket:500 }, 'b-tam-bugday-makarna-kuru':{ paket:500 }, 'b-eriste-kuru':{ paket:500 }, 'b-sehriye-kuru':{ paket:500 }, 'b-pirinc-kuru':{ paket:1000 }, 'b-bulgur-kuru':{ paket:1000 },
    'c-bitter-cikolata':{ paket:80 }, 'c-sutlu-cikolata':{ paket:80 }, 'c-beyaz-cikolata':{ paket:80 }, 'a-somon-cig-ciftlik':{ dilim:150 }, 'a-sut-tam-yagli-3':{ kutu:1000, sise:1000, paket:1000 }, 'a-sut-yarim-yagli-1-5':{ kutu:1000, sise:1000 },
    'a-yogurt-tam-yagli':{ kase:200, kutu:1000 }, 'b-bezelye':{ paket:450 }, 'a-ton-baligi-konserve-suda-suzulmus':{ kutu:120 }, 'b-nohut-konserve':{ kutu:240 }, 'b-lavas':{ adet:70 }, 'm-tuz':{ tutam:0.5 }, 'm-baharat':{ tutam:0.3, yaprak:0.2, dal:1 },
    'b-ceri-domates':{ adet:15 }
  };
  var COUNT_DEF = { tutam:0.5, dal:2, yaprak:5, demet:50, avuc:30, parca:30, dilim:30, top:50, kare:6, tablet:80, kepce:150, porsiyon:150, olcek:30, kase:200, kalip:250 };
  var SIZE_F = { buyuk:1.35, iri:1.35, buyukce:1.2, kocaman:1.5, kucuk:0.65, ufak:0.65, orta:1 };
  function portionsLike(f, word){
    return (f.portions || []).filter(function(p){ return (' ' + words(p.label).join(' ') + ' ').indexOf(' ' + word + ' ') >= 0 && /^(1\b|yarim|1\/|bir\b)/.test(fold(p.label)); });
  }
  function portionPerOne(p){ var l = fold(p.label); return l.indexOf('yarim') === 0 ? p.g * 2 : l.indexOf('1/4') === 0 ? p.g * 4 : p.g; }
  function countGrams(f, key, size){
    var o = COUNT[f.id] || {}, sf = SIZE_F[size] || 1;
    var sizeWord = size && sf !== 1 ? (sf < 1 ? 'küçük' : 'büyük') : '';
    if (key === 'adet' && o.adet == null){
      var ps = portionsLike(f, 'adet');
      if (!ps.length) ps = portionsLike(f, 'tane');
      if (ps.length){
        var want = sf > 1 ? 'buyuk' : sf < 1 ? 'kucuk' : 'orta';
        var exact = ps.filter(function(p){ return fold(p.label).indexOf(want) >= 0; })[0];
        if (exact) return { g:portionPerOne(exact), how:sizeWord };
        var mid = ps.filter(function(p){ return fold(p.label).indexOf('orta') >= 0; })[0] || ps.filter(function(p){ return !/buyuk|kucuk/.test(fold(p.label)); })[0] || ps[0];
        return { g:portionPerOne(mid) * sf, how:sizeWord };
      }
    }
    if (o[key] != null) return { g:o[key] * (key === 'adet' ? sf : 1), how:key === 'adet' ? sizeWord : '' };
    var pl = portionsLike(f, key);
    if (pl.length) return { g:portionPerOne(pl[0]), how:'' };
    if (key === 'adet'){
      var first = (f.portions || []).filter(function(p){ return /^1\s/.test(p.label) && !/porsiyon|gram|bardag|kasig/.test(fold(p.label)); })[0];
      if (first) return { g:first.g * sf, how:'≈ ' + first.label.replace(/^1\s+/, '') };
      return { g:100, how:'tahmini', est:true };
    }
    if (COUNT_DEF[key] != null) return { g:COUNT_DEF[key], how:'tahmini', est:true };
    var any = (f.portions || [])[0];
    return any ? { g:any.g, how:'≈ ' + any.label, est:true } : { g:100, how:'tahmini', est:true };
  }

  /* ---------- tek bir malzeme parçasını çöz ---------- */
  var BULLET_RE = /^[^a-zA-Z0-9çğıöşüÇĞİÖŞÜâîûÂÎÛ½¼¾⅓⅔⅛⅕(]+/;
  function parsePart(raw, ctx){
    ctx = ctx || {};
    var display = String(raw).replace(BULLET_RE, '').replace(/^\d+\s*[.)]\s+(?=\D)/, '').trim();
    var s = fold(display);
    var p = { line:display, qty:1, hasQty:false, unit:null, unitMul:1, size:null, parenG:null, parenMl:null, state:null, tepeleme:false, query:'', garnish:!!ctx.garnish, fry:!!ctx.fry, noAmount:false };
    var parenQty = null;
    s = s.replace(/\(([^)]*)\)?/g, function(_, inner){
      if (!parenQty && startsWithQty(inner.trim()) && words(inner).length <= 4) parenQty = inner.trim();
      var m = inner.match(new RegExp(NUM_RE + '\\s*(kg|kilo|gr|g|gram|ml|lt|litre|l|cl)(?![a-z])'));
      if (m && p.parenG == null && p.parenMl == null){
        var v = numVal(m[1]), u = m[2];
        if (/^(kg|kilo)$/.test(u)) p.parenG = v * 1000; else if (/^(gr|g|gram)$/.test(u)) p.parenG = v;
        else if (/^(lt|litre|l)$/.test(u)) p.parenMl = v * 1000; else if (u === 'cl') p.parenMl = v * 10; else p.parenMl = v;
      }
      words(inner).forEach(function(w){ if (STATE_WORDS[w]) p.state = STATE_WORDS[w]; });
      if (/kizart/.test(inner)) p.fry = true;
      return ' ';
    }).replace(/\s+/g, ' ').trim();
    s = s.replace(/\s+(veya|ya da|yada)\s+.*$/, '').replace(/\s*\/\s*[a-z].*$/, '');
    s = s.replace(/^(yaklasik|takriben|en az|toplam)\s+/, '');
    var thousands = /^\d{1,3}\.\d{3}(?![\d.,])/.test(s);
    var q = readQty(s);
    if (q){ p.qty = q.q; p.hasQty = true; s = q.rest; }
    var sm = s.match(/^(buyuk|orta|kucuk|iri|ufak|buyukce|kocaman)(\s+boy(da|lu)?)?\s+/);
    if (sm){ p.size = sm[1]; s = s.slice(sm[0].length); }
    var u = readUnit(s);
    if (u){ p.unit = u.u.k; p.unitMul = u.u.mul || u.u.cnt || 1; s = u.rest; if (!p.hasQty){ p.hasQty = true; p.qty = 1; } }
    // "1.000 gr", "1.500 ml": Türkçede nokta binlik ayırıcıdır (kg / litrede ondalık kabul edilir)
    if (thousands && (!p.unit || ((p.unit === 'g' || p.unit === 'ml') && p.unitMul === 1))) p.qty = Math.round(p.qty * 1000);
    s = s.replace(/^(dolusu|silme|tepeleme|dolu dolu|agzina kadar dolu)\s*/, function(m){ if (/tepeleme/.test(m)) p.tepeleme = true; return ''; });
    sm = s.match(/^(buyuk|orta|kucuk|iri|ufak|buyukce|kocaman)(\s+boy(da|lu)?)?\s+/);
    if (sm){ p.size = p.size || sm[1]; s = s.slice(sm[0].length); }
    if (!q){
      var tm = s.match(new RegExp('(?:^|\\s)' + NUM_RE + '\\s*([a-z. ]{0,22})$'));
      if (tm && tm.index > 0){
        var tu = readUnit(tm[2].trim());
        if (tu || !tm[2].trim()){
          p.qty = numVal(tm[1]); p.hasQty = true;
          if (tu){ p.unit = tu.u.k; p.unitMul = tu.u.mul || tu.u.cnt || 1; }
          s = s.slice(0, tm.index).trim();
        }
      }
    }
    if (!p.hasQty && !parenQty && /\b(yeteri kadar|yeterince|istege gore|istege bagli|goz karari|aldigi kadar|azar azar|bir miktar|biraz)\b/.test(s)) p.noAmount = true;
    var toks = words(s);
    toks.forEach(function(w){ if (STATE_WORDS[w] && !p.state) p.state = STATE_WORDS[w]; if (SIZE_F[w] && !p.size && w !== 'orta') p.size = w; });
    if (!p.hasQty && parenQty){
      var pp = parsePart(parenQty, {});
      if (pp.hasQty && !pp.query){ p.qty = pp.qty; p.hasQty = true; p.unit = pp.unit; p.unitMul = pp.unitMul; p.noAmount = false; p.tepeleme = pp.tepeleme; }
    }
    if (/\bbiraz az\b/.test(s) && p.hasQty){ p.qty *= 0.9; toks = toks.filter(function(w){ return w !== 'biraz' && w !== 'az'; }); }
    else if (/\bbiraz fazla\b/.test(s) && p.hasQty){ p.qty *= 1.1; toks = toks.filter(function(w){ return w !== 'biraz' && w !== 'fazla'; }); }
    p.toks = toks;
    p.query = toks.join(' ');
    return p;
  }

  /* malzeme -> besin kaydı */
  function matchFood(p){
    buildIndex();
    var toks = p.toks || words(p.query);
    var state = p.state || null;
    var ph = phraseMatch(toks), id = null, conf = 0, fz = [];
    if (ph){ id = ph.id; conf = 1; }
    if (id === 'm-baharat' && /\bnane\b/.test(p.query) && !/\bkuru\b/.test(p.query) && /^(demet|dal|yaprak|avuc)$/.test(p.unit || '')) id = 'b-taze-nane';
    var content = toks.filter(function(t){ return !FILL[t] && t.length > 1; });
    if (!id || (ph && ph.n < content.length)){
      fz = fuzzy(toks, state, 6);
      if (!id && fz.length && fz[0].cov >= 0.6 && fz[0].s >= 5){ id = fz[0].id; conf = 0.6; }
    }
    if (id && state) id = applyState(id, state);
    var cands = [];
    function add(x){ if (x && foodById(x) && cands.indexOf(x) < 0 && cands.length < 8) cands.push(x); }
    add(id);
    if (id) siblings(id).forEach(add);
    fz.forEach(function(x){ add(x.id); });
    return { id:id, conf:conf, cands:cands };
  }

  /* gram hesabı ve satırda gösterilecek açıklama */
  function gramsInfo(p, f){
    if (!f || !p) return { g:0, note:'' };
    var unitWord = f.unit === 'ml' ? 'ml' : 'g';
    var q = +p.qty, g;
    if (!isFinite(q) || q < 0) q = 0;
    if (p.noAmount || (!p.hasQty && (p.garnish || f.id === 'm-tuz' || f.id === 'm-baharat' || f.id === 'c-su' || PROF_OF[f.id] === 'herb')))
      return { g:0, note:'Miktar yazılmamış, sayılmadı', est:true };
    if (p.parenG != null || p.parenMl != null){
      var per = /^(paket|kutu|sise|kavanoz|tablet)$/.test(p.unit || '') && q > 1;
      var base = p.parenG != null ? p.parenG : p.parenMl * (f.unit === 'ml' ? 1 : (profileOf(f, p.query).d || 1));
      g = per ? base * q : base;
      return { g:g, note:'Parantezdeki miktar: ' + fmt(p.parenG != null ? p.parenG : p.parenMl) + (p.parenG != null ? ' g' : ' ml') + (per ? ' × ' + fmt(q) : '') };
    }
    var uk = p.unit;
    if (uk === 'g') return { g:q * p.unitMul, note:'' };
    if (uk === 'ml'){ var d = f.unit === 'ml' ? 1 : (profileOf(f, p.query).d || 1); g = q * p.unitMul * d; return { g:g, note: d !== 1 ? fmt(q * p.unitMul) + ' ml ≈ ' + fmt(g) + ' g' : '' }; }
    var U = uk ? unitDef(uk) : null;
    if (U && U.vol){
      var prof = profileOf(f, p.query);
      var key = uk === 'fincan' || uk === 'kupa' || uk === 'cup' ? 'sb' : uk;
      var one = volGrams(prof, key, U.vol);
      if (key === 'sb' && uk !== 'sb') one = one * U.vol / 200;
      if (p.tepeleme && /^(yk|tk|ck)$/.test(uk)) one *= 1.5;
      g = q * one;
      return { g:g, note: fmt(q) + ' ' + UNIT_LABEL[uk] + (p.tepeleme ? ' (tepeleme)' : '') + ' × ' + fmt(one) + ' ' + unitWord };
    }
    if (U && U.cnt){
      var c = countGrams(f, uk, p.size), one2 = c.g * (p.unitMul || 1);
      g = q * one2;
      return { g:g, note: fmt(q) + ' ' + UNIT_LABEL[uk] + (c.how ? ' (' + c.how + ')' : '') + ' × ' + fmt(one2) + ' ' + unitWord, est:c.est };
    }
    if (!p.hasQty){
      var c0 = countGrams(f, 'adet', p.size);
      if (c0.est) return { g:0, note:'Miktar yazılmamış, gramını gir', est:true };
      return { g:c0.g, note:'Miktar yazılmamış, 1 adet varsayıldı', est:true };
    }
    var ad = countGrams(f, 'adet', p.size);
    if (q >= 20 && !(ad.g && ad.g < 15 && !ad.est)) return { g:q, note:fmt(q) + ' ' + unitWord + ' kabul edildi' };
    g = q * ad.g;
    return { g:g, note: fmt(q) + ' adet' + (ad.how ? ' (' + ad.how + ')' : '') + ' × ' + fmt(ad.g) + ' ' + unitWord, est:ad.est };
  }
  function gramsFor(p, f){ return Math.round(gramsInfo(p, f).g * 10) / 10; }

  /* ---------- satır türleri ---------- */
  var ING_HDR = /^(malzemeler|malzeme listesi|malzeme|gerekli malzemeler|icindekiler|ihtiyac listesi)(?![a-z])/;
  var STEP_HDR = /^(yapilisi|yapilis|yapimi|hazirlanisi|hazirlanis|hazirlama|hazirlanmasi|tarifin yapilisi|adimlar|pisirilmesi|nasil yapilir|yapilis asamalari|sunum|notlar?|not|puf noktasi|puf noktalari|ipucu|ipuclari|afiyet olsun)(?![a-z])/;
  var PREFIX = /^(uzeri icin|uzerine|ustu icin|servis icin|sunum icin|susleme icin|suslemek icin|kizartmak icin|kizartma icin|yaglamak icin|tepsiyi yaglamak icin|arasi icin|ici icin|sosu icin|sos icin|hamuru icin|hamur icin|kremasi icin|serbeti icin|besamel icin|kaplamak icin|bulamak icin|marine icin|marinasyon icin)\s*:?\s*/;
  var VERB_END = /(yin|yun|iniz|yiniz|unuz|yunuz|ip|up|yip|yup|arak|erek|yarak|yerek|dikten|diktan|tikten|tiktan|dukten|duktan|tukten|tuktan|ince|inca|unca|unce|yince|yinca|yunca|yunce|abilirsiniz|ebilirsiniz|iyoruz|uyoruz|iyorum|uyorum|malisiniz|melisiniz|mayin|meyin)$/;
  var NOT_VERB = { icin:1, zeytin:1, kimyon:1, un:1, cin:1, kemiksiz:1, derisiz:1, tuzsuz:1, sekersiz:1, cekirdeksiz:1, susuz:1, yagsiz:1, kup:1, tarcin:1, bitkisel:1, misir:1, nisasta:1, hindistan:1 };
  var CTX = /^(dakika|dk|saat|derece|sonra|once|tencere|tencereye|tencerede|tava|tavaya|tavada|firin|firina|firinda|kaseye|kasede|kaba|kapta|tepsi|tepsiye|tepside|ocak|ocaga|ates|ateste|atesi|kaynayinca|kaynayana|iyice|hafifce|uzerine|icine|kivam|kivamina|kizarana|yumusayana|blender|blenderdan|rondo|mikser|servis|afiyet|hepsini|karisimi|karisima|harci|hamuru|hamura|olana|kadar)$/;
  function stepScore(text){
    buildIndex();
    var ws = words(text.replace(/\([^)]*\)/g, ' ')), verbs = 0, ctx = 0;
    ws.forEach(function(w){
      if (NOT_VERB[w]) return;
      if (CTX.test(w)) ctx++;
      else if (VERB_END.test(w) && w.length >= 4 && !VOCAB[w]) verbs++;
      else if (/(in|un)$/.test(w) && w.length >= 4 && !VOCAB[w] && variants(w).length === 1) verbs++;
    });
    return { score: verbs * 2 + ctx, words: ws.length, verbs: verbs };
  }
  function startsWithQty(f){ return !!readQty(f) && !/^(bir|iki|uc|dort|bes|on)\s+(gece|gun|saat|dakika|kez|defa|kere|sure|miktar|tarafa|kenara|yandan|kaba|kaseye|tencereye)/.test(f); }
  function isStep(line){
    var f = fold(line).replace(BULLET_RE, '');
    var numbered = /^\d+\s*[.)-]\s*\S/.test(f) && !/^\d+\s*[.,]\s*\d/.test(f) && !/^\d+\s*-\s*\d/.test(f);
    var body = numbered ? f.replace(/^\d+\s*[.)-]\s*/, '') : f;
    var st = stepScore(body), qty = startsWithQty(body);
    if (numbered && (st.verbs >= 1 || st.words >= 6)) return true;
    if (/[.!]\s*$/.test(body) && st.words >= 4 && st.verbs >= 1) return true;
    if (qty) return (st.verbs >= 1 && st.words >= 6 && st.score >= 3) || (st.verbs >= 2 && st.words >= 5);
    return (st.words >= 4 && st.score >= 2) || (st.words >= 2 && st.verbs >= 1) || (st.words >= 9 && st.score >= 1);
  }
  /* porsiyon ipucu: "4 kişilik", "6-8 kişilik", "8 dilim", "(20 adet)", "Porsiyon: 4" */
  function servingsIn(f, loose){
    var m = f.match(/(\d+(?:[.,]\d+)?)(?:\s*(?:-|ila|ile|veya|\/)\s*(\d+))?\s*(kisilik|kisi|porsiyon(?:luk)?)(?![a-z])/);
    if (!m && loose) m = f.match(/(\d+(?:[.,]\d+)?)(?:\s*(?:-|ila)\s*(\d+))?\s*(dilim|adet|kase|parca|tane|kare|bardak|top|kurabiye|pogaca|kek)(?![a-z])/);
    if (!m) m = f.match(/(?:porsiyon|kisi sayisi|kac kisilik|servis)\s*:?\s*(\d+)(?:\s*-\s*(\d+))?/);
    if (!m) return null;
    var a = parseFloat(m[1].replace(',', '.')), b = m[2] ? parseFloat(m[2]) : null;
    var v = b && b > a ? (a + b) / 2 : a;
    return v > 0 && v <= 200 ? v : null;
  }

  /* "8 dilim", "6 kişilik", "yaklaşık 20 adet çıkar": porsiyon dışında besin adı yoksa porsiyon satırıdır */
  function isServingsLine(f){
    var rest = f.replace(/(\d+(?:[.,]\d+)?)(?:\s*(?:-|ila)\s*\d+)?\s*(kisilik|kisi|porsiyon(?:luk)?|dilim|adet|kase|parca|tane|kare|bardak|top)(?![a-z])/, ' ');
    var ws = words(rest).filter(function(w){ return !/^(yaklasik|toplam|tarif|tarifi|icin|cikar|olur|yapar|gelir|cikiyor|oluyor|kadar|civari|porsiyon|kisilik|kurabiye|pogaca|kek|dilim|adet|tane|ve|ile|tepsi|kalip|bir)$/.test(w); });
    return !ws.length || (/(cikar|olur|yapar|gelir|cikiyor|oluyor)$/.test(f) && !phraseMatch(ws));
  }
  /* virgüllü listeyi böl: "250 gr penne, 300 gr mantar" ya da "tuz, karabiber" */
  function splitList(text){
    var masked = text.replace(/\([^)]*\)/g, function(m){ return m.replace(/[,;]/g, '\u0001'); });
    var parts = masked.split(/\s*,\s*(?!\d)|\s*;\s*|\s+\+\s+(?=\S)/).map(function(x){ return x.replace(/\u0001/g, ',').trim(); }).filter(Boolean);
    if (parts.length < 2) return [text];
    var withQty = parts.map(function(x){ return startsWithQty(fold(x)); });
    if (withQty[0]){
      var out = [];
      parts.forEach(function(x, i){ if (withQty[i] || !out.length) out.push(x); else out[out.length - 1] += ' (' + x + ')'; });
      return out;
    }
    if (parts.every(function(x){ return words(x).length <= 3; })) return parts;
    return [text];
  }

  function makeRow(p){
    var m = matchFood(p), f = foodById(m.id);
    var gi = gramsInfo(p, f);
    var row = { line:p.line, parsed:p, cands:m.cands, foodId: f ? f.id : null, grams: f ? Math.round(gi.g * 10) / 10 : 0, note:gi.note || '', est:!!gi.est };
    var notes = [];
    if (!f){ row.miss = true; notes.push(m.cands.length ? 'Emin olamadım, listeden seç' : 'Eşleşme bulunamadı, gramını ve besini elle seç'); }
    else if (m.conf < 1) notes.push('Yakın eşleşme, kontrol et');
    if (p.fry && f && /yag|tereyag|margarin/.test(f.id)) notes.push('Kızartma yağının hepsi emilmez, gerekirse azalt');
    if (f && f.kcal === 0 && row.grams) notes.push('Kalorisi yok');
    if (notes.length) row.note = (row.note ? row.note + '. ' : '') + notes.join('. ');
    return row;
  }

  /* ---------- tarif ---------- */
  function parse(text){
    buildIndex();
    var src = String(text == null ? '' : text).split(/\r?\n|\r/).map(function(l){ return l.replace(/[\t\u00a0]/g, ' ').replace(/\s+/g, ' ').trim(); })
      .filter(function(l){ return l && !/^[\-=_*•·.~\s]+$/.test(l); });
    var meta = { name:null, servings:null, ignored:[] }, out = [];
    var mode = 'start', ingSeen = 0;
    function ignore(l, why){ meta.ignored.push({ line:l, why:why }); }
    function setServ(v){ if (v && !meta.servings) meta.servings = v; }
    function setName(l){
      if (meta.name) return;
      var nm = l.replace(/\([^)]*\)/g, '').replace(/\s[-–—|]\s.*$/, '').replace(/[:\-–—]+\s*$/, '').replace(BULLET_RE, '').trim();
      if (nm.length > 60) nm = nm.slice(0, 60).trim();
      if (nm) meta.name = nm.charAt(0).toLocaleUpperCase('tr-TR') + nm.slice(1).toLocaleLowerCase('tr-TR');
    }
    function addIngredients(text, ctx, whole){
      var parts = splitList(text);
      parts.forEach(function(part){
        var p = parsePart(part, ctx);
        if (parts.length === 1 && whole) p.line = whole.replace(BULLET_RE, '').trim();
        if (!p.query){ if (p.line) ignore(part, 'anlaşılmadı'); return; }
        var row = makeRow(p);
        // fiilli kısa satır daha önce yazılmış bir malzemeyi tekrar ediyorsa yapılış adımıdır: "2 soğanı doğrayın"
        if (row.foodId && ingSeen && stepScore(part).verbs >= 1 && out.some(function(o){ return o.foodId === row.foodId; })){ ignore(part, 'yapılış'); return; }
        out.push(row); ingSeen++;
      });
    }
    for (var i = 0; i < src.length && out.length < 120; i++){
      var l = src[i], f = fold(l).replace(BULLET_RE, '');
      var fw = words(f);
      if (!fw.length){ continue; }
      if (ING_HDR.test(f) && (fw.length <= 6 || /:/.test(f))){
        setServ(servingsIn(f, true)); mode = 'ing';
        var ci = l.indexOf(':'), after = ci >= 0 ? l.slice(ci + 1).trim() : '';
        if (after && startsWithQty(fold(after))) addIngredients(after, {}); else ignore(l, 'başlık');
        continue;
      }
      if (STEP_HDR.test(f) && (fw.length <= 4 || /^[^:]{0,30}:\s*$/.test(f))){ mode = 'steps'; ignore(l, 'başlık'); continue; }
      if (mode === 'steps'){
        if (/^[^:]{1,30}\s+icin\s*:\s*$/.test(f) && i + 1 < src.length && startsWithQty(fold(src[i + 1])) && !isStep(src[i + 1])){ mode = 'ing'; ignore(l, 'başlık'); continue; }
        ignore(l, 'yapılış'); continue;
      }
      var sv = servingsIn(f, true);
      if (sv && isServingsLine(f)){ setServ(sv); ignore(l, 'porsiyon'); continue; }
      if (/^(porsiyon|kisi sayisi|kac kisilik|servis)\b/.test(f) && servingsIn(f)){ setServ(servingsIn(f)); ignore(l, 'porsiyon'); continue; }
      if (isStep(l)){ ignore(l, 'yapılış'); if (ingSeen) mode = 'steps'; continue; }
      if (!out.length && !meta.name && i === 0 && !startsWithQty(f)){
        var colon = l.indexOf(':');
        if (colon > 0 && startsWithQty(fold(l.slice(colon + 1).trim()))){
          setName(l.slice(0, colon)); setServ(servingsIn(fold(l.slice(0, colon)), true));
          addIngredients(l.slice(colon + 1), {}); continue;
        }
        var next = src[i + 1] ? fold(src[i + 1]).replace(BULLET_RE, '') : '';
        // tek satırlık metin ya da sonrasında hiç miktarlı satır yoksa bu bir malzemedir, başlık değil
        var anyQty = src.slice(i + 1).some(function(x){ var fx = fold(x).replace(BULLET_RE, ''); return startsWithQty(fx) || /\d/.test(fx); });
        if (anyQty || ING_HDR.test(next)){ setName(l); setServ(servingsIn(f, true)); ignore(l, 'tarif adı'); continue; }
      }
      if ((/:\s*$/.test(f) && fw.length <= 5 && !startsWithQty(f)) || (/\bicin\s*:?\s*$/.test(f) && fw.length <= 4 && !startsWithQty(f))){
        setServ(servingsIn(f, true)); if (mode === 'start') mode = 'ing'; ignore(l, 'başlık'); continue;
      }
      var ctx = {}, body = l, pm = f.match(PREFIX);
      if (pm){
        ctx.garnish = /^(uzeri|uzerine|ustu|servis|sunum|susle)/.test(pm[1]); ctx.fry = /kizart/.test(pm[1]);
        body = l.replace(BULLET_RE, '').replace(/^[^:]*?(?:için|icin|İçin|üzerine|uzerine|Üzerine)\s*:?\s*/i, '');
        if (!body.trim()){ ignore(l, 'başlık'); continue; }
      }
      var cm = body.match(/^([^:\d]{2,30}):\s*(.+)$/);
      if (cm){
        var afterP = parsePart(cm[2], ctx);
        body = afterP.hasQty && !afterP.query ? cm[2] + ' ' + cm[1] : cm[2];
      }
      if (mode === 'start') mode = 'ing';
      addIngredients(body, ctx, l);
    }
    out.meta = meta;
    return out;
  }

  function rowMacros(r){
    if (!r || r.skip) return null;
    if (r.ai) return { cal:+r.ai.cal || 0, p:+r.ai.p || 0, f:+r.ai.f || 0, c:+r.ai.c || 0 };
    var f = foodById(r.foodId), g = +r.grams;
    if (!f || !(g > 0)) return null;
    var k = g / 100;
    return { cal:f.kcal * k, p:f.p * k, f:f.f * k, c:f.c * k };
  }
  function totals(rows){
    var t = { cal:0, p:0, f:0, c:0, g:0 };
    (rows || []).forEach(function(r){ var m = rowMacros(r); if (!m) return; t.cal += m.cal; t.p += m.p; t.f += m.f; t.c += m.c; t.g += +r.grams || 0; });
    return t;
  }

  /* ---------- yapay zekâ yanıtını doğrula: eşleşmeyen satırlar için gram + 100 g değerleri ---------- */
  function validateAi(obj, n){
    var items = obj && Array.isArray(obj.items) ? obj.items : [];
    var out = [];
    for (var i = 0; i < n; i++){
      var it = items.filter(function(x){ return x && +x.i === i; })[0] || (items[i] && items[i].i == null ? items[i] : null);
      if (!it){ out.push(null); continue; }
      var g = +it.grams, per = it.per100 && typeof it.per100 === 'object' ? it.per100 : it;
      var kcal = +per.kcal, p = +per.p, f = +per.f, c = +per.c;
      if (!(g > 0 && g <= 5000) || [kcal, p, f, c].some(function(x){ return !isFinite(x) || x < 0; }) || kcal > 900 || p > 100 || f > 100 || c > 100 || p + f + c > 105){ out.push(null); continue; }
      var calc = 4 * p + 4 * c + 9 * f;
      if (calc > 0 && Math.abs(calc - kcal) > Math.max(25, kcal * 0.3)) kcal = calc;
      var k = g / 100;
      out.push({ name:String(it.name || 'Tahmin').replace(/[<>]/g, '').slice(0, 60), grams:Math.round(g), per100:{ kcal:kcal, p:p, f:f, c:c }, cal:kcal * k, p:p * k, f:f * k, c:c * k });
    }
    return out;
  }

  W.RecipeEngine = { parse:parse, totals:totals, rowMacros:rowMacros, gramsFor:gramsFor, gramsInfo:gramsInfo, parsePart:parsePart, matchFood:matchFood, foodById:foodById, validateAi:validateAi, isStep:isStep, fold:fold };
})();
