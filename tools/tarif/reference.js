/* Tarif test tezgâhı: bağımsız referans değerleri.
   Bu dosya uygulamanın besin veritabanından (food-db.js) ve tarif motorundan (recipe-engine.js)
   BAĞIMSIZDIR: beklenen toplamlar yalnızca buradaki değerlerle hesaplanır.

   REF: 100 g (sıvılarda 100 ml) başına [kcal, protein]. USDA FoodData Central / TürKomp'taki
   tipik değerler (yuvarlanmış). MEASURES: Türk mutfağındaki standart ölçülerin gram karşılığı.
   Ölçü tablosu (tek yer):
     su bardağı = 200 ml, çay bardağı = 100 ml, yemek kaşığı = 15 ml, tatlı kaşığı ≈ 7 ml, çay kaşığı ≈ 5 ml
     1 su bardağı: un 115 g, pirinç 185 g, şeker 180 g, su/süt 200 g, sıvı yağ 180 g, bulgur 170 g, mercimek 180 g
     1 yemek kaşığı: sıvı yağ 13 g, tereyağı 14 g, un 9 g, şeker 13 g, salça 16 g, yoğurt 20 g, bal 20 g
     1 tatlı kaşığı ≈ yemek kaşığının yarısı; 1 çay kaşığı: tuz 5 g, şeker 4 g, toz baharat 2 g
     1 adet: yumurta 50 g (yenen), orta soğan 110 g, orta patates 170 g, orta domates 150 g, sivri biber 20 g */
'use strict';

const REF = {
  un: [364, 10.3], tamun: [340, 13], pirinc: [360, 6.6], pirincunu: [366, 6], bulgur: [342, 12.3],
  mercimek: [358, 24], fasulye: [333, 23.4], nohut: [378, 20.5], nohuthas: [164, 8.9], makarna: [371, 13],
  yulaf: [379, 13.2], irmik: [360, 12.7], galeta: [395, 13], nisasta: [381, 0.3], yufka: [300, 9],
  ekmek: [265, 9], biskuvi: [440, 7], lavas: [278, 9], granola: [450, 10],
  seker: [387, 0], pudra: [389, 0], bal: [304, 0.3], narek: [290, 0.5],
  yag: [884, 0], tereyagi: [717, 0.9], hcyag: [892, 0],
  sut: [61, 3.2], sutyy: [46, 3.3], yogurt: [61, 3.5], suzme: [115, 8], kasar: [360, 25], peynir: [260, 15],
  parmesan: [392, 36], cheddar: [403, 25], krema18: [195, 2.7],
  yumurta: [143, 12.6], aki: [52, 10.9], sarisi: [322, 15.9],
  tavuk: [120, 22.5], tavukizg: [165, 31], tavukbut: [121, 19.7], kiyma: [230, 18], kusbasi: [155, 21], somon: [208, 20.4],
  sogan: [40, 1.1], yesilsogan: [32, 1.8], domates: [18, 0.9], domkons: [21, 1], biber: [20, 0.9], kapya: [31, 1],
  patates: [77, 2], patateshas: [86, 1.7], havuc: [41, 0.9], patlican: [25, 1], kabak: [17, 1.2], sarimsak: [149, 6.4],
  maydanoz: [36, 3], dereotu: [43, 3.5], marul: [15, 1.4], roka: [25, 2.6], salatalik: [15, 0.7], ispanak: [23, 2.9],
  mantar: [22, 3.1], tazefasulye: [31, 1.8], limonsuyu: [22, 0.4], salca: [82, 4.3], bibersalca: [75, 3],
  muz: [89, 1.1], cilek: [32, 0.7], yabanmersini: [57, 0.7],
  ceviz: [654, 15.2], badem: [579, 21], camfistigi: [673, 13.7], susam: [573, 17.7], chia: [486, 16.5],
  tahin: [595, 17], fistikezmesi: [588, 25],
  kakao: [228, 19.6], bitter: [598, 7.8], kabartma: [53, 0], vanilin: [380, 0], kurumaya: [325, 40],
  whey: [390, 78], kreatin: [0, 0],
  tavuksuyu: [10, 1], baharat: [290, 11], tuz: [0, 0], su: [0, 0]
};

/* Ölçüler (gram). */
const MEASURES = {
  un: { sb: 115, cb: 55, yk: 9, tk: 5, ck: 3 },
  pudra: { sb: 130, yk: 8 }, nisasta: { yk: 9 }, pirincunu: { yk: 10 },
  pirinc: { sb: 185, yk: 13 }, mercimek: { sb: 180 }, fasulye: { sb: 180 }, nohut: { sb: 180 }, nohuthas: { sb: 150 },
  bulgur: { sb: 170 }, yulaf: { sb: 90, yk: 8 }, irmik: { sb: 160 }, galeta: { yk: 8 }, granola: { yk: 10 },
  seker: { sb: 180, cb: 90, yk: 13, tk: 6, ck: 4 },
  yag: { sb: 180, cb: 90, yk: 13, tk: 7, ck: 4 },
  tereyagi: { yk: 14, tk: 7 },
  sivi: { sb: 200, cb: 100, yk: 15, tk: 7, ck: 5 },
  yogurt: { sb: 200, yk: 20 },
  salca: { yk: 16, tk: 8, ck: 5 },
  bal: { yk: 20, tk: 10 }, narek: { yk: 20 }, tahin: { yk: 15 }, fistikezmesi: { yk: 16 },
  kakao: { yk: 7 }, kasar: { sb: 100 }, ceviz: { sb: 100, cb: 50 }, camfistigi: { sb: 140 }, susam: { yk: 9 }, chia: { yk: 12 },
  cilek: { sb: 150 }, mantar: { sb: 70 },
  baharat: { yk: 3, tk: 1.5, ck: 1 },   // kuru ot, pul biber
  baharattoz: { tk: 3, ck: 2 },         // kimyon, karabiber, sumak
  tuz: { yk: 18, tk: 9, ck: 5 },
  paket: { kabartma: 10, vanilin: 5, kurumaya: 10 },
  kabartma: { ck: 4 },
  adet: { yumurta: 50, sarisi: 17, sogan: 110, soganbuyuk: 150, sogankucuk: 70, patates: 170, domates: 150, biber: 20, kapya: 150,
    havuc: 80, patlican: 250, kabak: 200, salatalik: 120, muz: 120, limonsuyu: 45, sarimsak: 4, ceri: 15, lavas: 70, yufka: 165, ekmekdilim: 25 },
  demet: { maydanoz: 50, dereotu: 40, yesilsogan: 100 }, dal: { maydanoz: 1.5, yesilsogan: 15 },
  avuc: { roka: 20, yabanmersini: 60 }, kase: { marul: 50 }
};

function kcalOf(key, g){ const r = REF[key]; if (!r) throw new Error('REF yok: ' + key); return r[0] * g / 100; }
function protOf(key, g){ return REF[key][1] * g / 100; }

module.exports = { REF, MEASURES, kcalOf, protOf };
