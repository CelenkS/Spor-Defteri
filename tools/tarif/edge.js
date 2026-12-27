#!/usr/bin/env node
/* Uç durum testleri: motor hiçbir girdide hata fırlatmamalı, gramlar sonlu ve negatif olmamalı. */
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm');
const ROOT = path.resolve(__dirname, '..', '..');
const ctx = vm.createContext({ window: {} });
vm.runInContext(fs.readFileSync(path.join(ROOT, 'food-db.js'), 'utf8'), ctx);
vm.runInContext(fs.readFileSync(path.join(ROOT, 'recipe-engine.js'), 'utf8'), ctx);
const E = ctx.window.RecipeEngine;
let fail = 0;
function ok(c, m){ if (!c){ fail++; console.log('HATA: ' + m); } }
const inputs = ['', null, undefined, '   \n\n  ', '0', '1/0 su bardağı un', '0 gr şeker', '999999 kg un', '-5 gr tuz', '<script>alert(1)</script>', '🍕🍕🍕', '((((', ')))', ':::', '1 (', '1 su bardağı (', 'un:',
  'Malzemeler:', 'Yapılışı:', '1.', '2)', '- - -', '1/2', '½', '1 1/2 su bardağı un', '2-3-4 yumurta', 'bir', 'yarım', 'yarım yağlı süt', '3 adet', 'adet', 'yemek kaşığı',
  '2 cups flour\n1 tbsp sugar\n3 eggs', 'a'.repeat(5000), Array(300).fill('1 yumurta').join('\n'), '1,5,6 su bardağı un', '1.000 gr un', '1e9 un', '1 su bardağı un, , , ', 'tuz, , karabiber',
  'İÇİNDEKİLER\nUN 2 SU BARDAĞI\nŞEKER 1 SU BARDAĞI', 'Kek (0 dilim)\n2 yumurta', 'Kek (500 kişilik)\n2 yumurta'];
for (const t of inputs){
  let rows;
  try { rows = E.parse(t); } catch (e){ ok(false, 'parse fırlattı: ' + JSON.stringify(String(t).slice(0, 40)) + ' ' + e.message); continue; }
  ok(Array.isArray(rows) && rows.meta, 'dizi + meta yok: ' + String(t).slice(0, 30));
  rows.forEach(r => { ok(isFinite(r.grams) && r.grams >= 0, 'gram bozuk: ' + r.line + ' ' + r.grams); ok(typeof r.line === 'string', 'satır yok'); });
  const tot = E.totals(rows); ok(isFinite(tot.cal) && tot.cal >= 0, 'toplam bozuk: ' + String(t).slice(0, 30));
  const sv = rows.meta.servings; ok(sv == null || (sv > 0 && sv <= 200), 'porsiyon bozuk: ' + sv);
}
ok(E.parse(Array(300).fill('1 yumurta').join('\n')).length <= 120, 'satır sınırı');
const upper = E.parse('İÇİNDEKİLER\nUN 2 SU BARDAĞI\nŞEKER 1 SU BARDAĞI');
ok(upper.length === 2 && upper[0].foodId === 'b-bugday-unu' && Math.round(upper[0].grams) === 230, 'büyük harf: ' + JSON.stringify(upper.map(r => [r.foodId, r.grams])));
// eski kayıtlı tarif satırları ve yapay zekâ satırları toplamda çalışmalı
ok(Math.round(E.totals([{ ai:{ cal:100, p:1, f:2, c:3 }, grams:50 }, { foodId:'yok-boyle-bir-id', grams:100 }, { skip:true }]).cal) === 100, 'ai/eski satır toplamı');
// yapay zekâ doğrulaması
const v = E.validateAi({ items:[{ i:0, name:'x', grams:100, per100:{ kcal:200, p:10, f:5, c:25 } }, { i:1, grams:-3, per100:{ kcal:10, p:1, f:1, c:1 } }, { i:2, grams:50, per100:{ kcal:2000, p:1, f:1, c:1 } }, { i:3, grams:100, per100:{ kcal:50, p:10, f:10, c:10 } }] }, 5);
ok(v[0] && Math.round(v[0].cal) === 200 && v[1] === null && v[2] === null && v[3] && Math.round(v[3].per100.kcal) === 170 && v[4] === null, 'validateAi: ' + JSON.stringify(v));
ok(E.validateAi(null, 2).length === 2 && E.validateAi('çöp', 1)[0] === null, 'validateAi boş');
console.log(fail ? fail + ' hata' : 'Uç durumların hepsi geçti (' + inputs.length + ' girdi)');
process.exit(fail ? 1 : 0);
