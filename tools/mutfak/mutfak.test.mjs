// Mutfağım hesapları: evdekiler satırı okuma, birim çevirme, tarif-evdekiler karşılaştırma,
// haftalık birleştirme, alışveriş bitti, "Yaptım" düşmesi.  Çalıştırma: node --test tools/mutfak/*.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { load, plain } from './load.mjs';

const { M } = load();
const pick = (it) => it && plain({ name: it.name, foodId: it.foodId, qty: it.qty, unit: it.unit, gpu: it.gpu });
function pantryOf(lines) { const p = []; lines.forEach((l) => M.addToPantry(p, M.parseItem(l))); return p; }
const SOTE = { id: 'r1', name: 'Tavuk sote', servings: 2, text: '500 gr tavuk göğsü\n2 adet yeşil biber\n2 adet domates\n1 adet soğan\n2 yemek kaşığı zeytinyağı\ntuz, karabiber' };
const CORBA = { id: 'r2', name: 'Mercimek çorbası', servings: 4, text: '1 su bardağı kırmızı mercimek\n1 adet kuru soğan\n1 adet havuç\n1 yemek kaşığı salça\n2 yemek kaşığı tereyağı\n6 su bardağı su\ntuz' };

test('evdekiler: miktar ve birim okuma', () => {
  assert.deepEqual(pick(M.parseItem('6 yumurta')), { name: 'Yumurta', foodId: 'a-yumurta-cig-butun', qty: 6, unit: 'adet', gpu: 50 });
  assert.deepEqual(pick(M.parseItem('1 kg tavuk')), { name: 'Tavuk', foodId: 'a-tavuk-gogsu-cig-derisiz', qty: 1000, unit: 'g', gpu: 1 });
  assert.deepEqual(pick(M.parseItem('yarım paket makarna')), { name: 'Makarna', foodId: 'b-makarna-kuru', qty: 0.5, unit: 'paket', gpu: 500 });
  assert.deepEqual(pick(M.parseItem('1,5 litre süt')), { name: 'Süt', foodId: 'a-sut-tam-yagli-3', qty: 1500, unit: 'ml', gpu: 1 });
  const tuz = M.parseItem('tuz');
  assert.equal(tuz.qty, null, 'miktarsız: sadece var');
  const det = M.parseItem('bulaşık deterjanı');
  assert.equal(det.foodId, null);
  assert.equal(det.name, 'Bulaşık deterjanı');
  assert.equal(M.parseItem('   '), null);
});

test('evdekiler: market birimleri ve bölge', () => {
  assert.equal(M.parseItem('1 adet ekmek').gpu, 350, 'somun, dilim değil');
  assert.equal(M.parseItem('1 kavanoz salça').gpu, 700);
  assert.equal(M.parseItem('1 kavanoz turşu').gpu, null, 'bilinmeyen paket gramı uydurulmaz');
  assert.equal(M.areaOf('Yumurta', 'a-yumurta-cig-butun'), 'buzdolabi');
  assert.equal(M.areaOf('Makarna', 'b-makarna-kuru'), 'dolap');
  assert.equal(M.areaOf('Pul biber', 'm-baharat'), 'baharat');
  assert.equal(M.areaOf('Deterjan', null), 'diger');
  assert.equal(M.aisleOf('Domates', 'b-domates'), 'manav');
  assert.equal(M.aisleOf('Tavuk göğsü', 'a-tavuk-gogsu-cig-derisiz'), 'kasap');
  assert.equal(M.aisleOf('Tereyağı', 'c-tereyagi'), 'sut');
  assert.equal(M.aisleOf('Kağıt havlu', null), 'temizlik');
});

test('miktar yazımı Türkçe', () => {
  assert.equal(M.fmtQty(1200, 'g'), '1,2 kg');
  assert.equal(M.fmtQty(750, 'g'), '750 g');
  assert.equal(M.fmtQty(1500, 'ml'), '1,5 L');
  assert.equal(M.fmtQty(0.5, 'paket'), 'yarım paket');
  assert.equal(M.fmtQty(2, 'sise'), '2 şişe');
});

test('birim çevirme ve üstüne ekleme', () => {
  const p = pantryOf(['6 yumurta']);
  M.addToPantry(p, M.parseItem('300 gr yumurta'));
  assert.equal(p.length, 1);
  assert.equal(p[0].qty, 12, '300 g = 6 adet');
  M.addToPantry(p, M.parseItem('yumurta'));
  assert.equal(p[0].qty, 12, 'miktarsız ekleme miktarı bozmaz');
  assert.equal(M.convert(1, { unit: 'paket', gpu: 500 }, { unit: 'g', gpu: 1 }), 500);
  assert.equal(M.convert(1, { unit: 'kavanoz', gpu: null }, { unit: 'g', gpu: 1 }), null);
  const sp = pantryOf(['pul biber', 'kimyon', 'karabiber']);
  assert.equal(sp.length, 3, 'genel "baharat" kaydı farklı baharatları birleştirmez');
});

test('az kaldı ve son kullanma', () => {
  const it = M.makePantryItem(M.parseItem('10 yumurta'));
  assert.equal(M.isLow(it), false);
  it.qty = 2; assert.equal(M.isLow(it), true, '%25 altı');
  it.qty = 4; it.lowAt = 5; assert.equal(M.isLow(it), true, 'elle sınır');
  assert.equal(M.isLow(M.makePantryItem(M.parseItem('tuz'))), false);
  assert.equal(M.expState({ exp: '2026-12-29' }, '2026-12-28').k, 'yakin');
  assert.equal(M.expState({ exp: '2026-12-27' }, '2026-12-28').k, 'gecti');
  assert.equal(M.expState({ exp: '2027-01-10' }, '2026-12-28'), null);
});

test('tarif ve evdekiler: var / az / yok', () => {
  const p = pantryOf(['200 g tavuk göğsü', '1 kg soğan', '1 litre zeytinyağı', 'tuz', 'karabiber', '1 adet domates']);
  const c = M.checkRecipe(p, SOTE, null);
  const by = Object.fromEntries(c.map((x) => [x.name, x]));
  assert.equal(by['Tavuk göğsü'].status, 'az');
  assert.equal(by['Tavuk göğsü'].missingG, 300);
  assert.equal(by['Yeşil biber'].status, 'yok');
  assert.equal(by['Domates'].status, 'az');
  assert.equal(by['Soğan'].status, 'var');
  assert.equal(by['Zeytinyağı'].status, 'var');
  assert.equal(by['Tuz'].status, 'var');
  assert.equal(M.needText(by['Yeşil biber'], by['Yeşil biber'].g), '2 adet');
  /* porsiyon ölçekleme */
  const c4 = M.checkRecipe(p, SOTE, 4);
  assert.equal(c4.find((x) => x.name === 'Tavuk göğsü').g, 1000);
  assert.equal(M.checkRecipe(p, { id: 'x', name: 'eski', servings: 1 }, 1), null, 'metni olmayan tarif karşılaştırılamaz');
});

test('eksikleri listeye ekle: alınabilir miktar, kaynak, birleştirme', () => {
  const p = pantryOf(['200 g tavuk göğsü']);
  const list = [];
  M.missingFromCheck(M.checkRecipe(p, SOTE, null), 'Tavuk sote').forEach((it) => M.addToList(list, it));
  const t = list.find((x) => x.name === 'Tavuk göğsü');
  assert.deepEqual(plain([t.qty, t.unit, t.src, t.aisle]), [300, 'g', ['Tavuk sote'], 'kasap']);
  assert.ok(!list.some((x) => x.name === 'Su'), 'su listeye girmez');
  assert.ok(list.some((x) => x.name === 'Tuz' && x.qty == null), 'evde olmayan tuz miktarsız eklenir');
  M.missingFromCheck(M.checkRecipe(p, SOTE, null), 'Tavuk sote 2').forEach((it) => M.addToList(list, it));
  const t2 = list.filter((x) => x.name === 'Tavuk göğsü');
  assert.equal(t2.length, 1);
  assert.equal(t2[0].qty, 600);
  assert.deepEqual(plain(t2[0].src), ['Tavuk sote', 'Tavuk sote 2']);
  assert.equal(M.roundBuy(1234), 1300);
  assert.equal(M.roundBuy(42), 50);
  assert.equal(M.roundBuy(260), 300);
  assert.equal(M.packHint({ qty: 1200, unit: 'g', foodId: 'b-makarna-kuru' }), '≈ 3 paket (500 g)');
  assert.equal(M.packHint({ qty: 300, unit: 'g', foodId: 'a-tavuk-gogsu-cig-derisiz' }), '');
});

test('haftalık plan: birleştir, evdekileri düş, listeyi yeniden kur', () => {
  const p = pantryOf(['1 kg soğan', '1 kg kırmızı mercimek', 'tuz', 'karabiber']);
  const rows = M.weekNeeds([SOTE, CORBA], [{ recipeId: 'r1', servings: 4 }, { recipeId: 'r2', servings: 4 }], p);
  const by = Object.fromEntries(rows.map((r) => [r.key, r]));
  const sogan = rows.find((r) => r.foodId === 'b-sogan');
  assert.equal(sogan.status, 'var');
  assert.deepEqual(plain(sogan.src), ['Tavuk sote', 'Mercimek çorbası']);
  const tavuk = rows.find((r) => r.foodId === 'a-tavuk-gogsu-cig-derisiz');
  assert.equal(tavuk.g, 1000); assert.equal(tavuk.missingG, 1000);
  assert.ok(!rows.some((r) => r.name === 'Su'));
  assert.ok(by['n:tuz'] || rows.find((r) => r.foodId === 'm-tuz').status === 'var');
  const list = [{ id: 'm', name: 'Deterjan', key: 'n:deterjan', qty: null, unit: null, aisle: 'temizlik', done: false, src: [], manual: true, wk: false },
    { id: 'old', name: 'Tavuk göğsü', key: tavuk.key, qty: 300, unit: 'g', gpu: 1, aisle: 'kasap', done: false, src: ['Tavuk sote'], manual: false, wk: false }];
  M.rebuildWeekList(list, rows);
  M.rebuildWeekList(list, rows); /* iki kez basınca ikiye katlanmaz */
  const t = list.filter((x) => x.key === tavuk.key);
  assert.equal(t.length, 1);
  assert.equal(t[0].qty, 1000, 'tek tarif için eklenen satır haftalıkla değişti');
  assert.ok(list.some((x) => x.name === 'Deterjan'), 'elle eklenen kalır');
  assert.ok(list.some((x) => /biber/i.test(x.name) && x.qty === 4 && x.unit === 'adet'));
});

test('alışveriş bitti: işaretlenenler evdekilere', () => {
  const k = { pantry: pantryOf(['200 g tavuk göğsü']), list: [], week: [] };
  [M.manualItem('300 gr tavuk göğsü'), M.manualItem('2 paket makarna'), M.manualItem('deterjan')].forEach((it) => M.addToList(k.list, it));
  k.list[0].done = true; k.list[1].done = true;
  assert.equal(M.finishShopping(k), 2);
  assert.equal(k.list.length, 1);
  assert.equal(k.pantry.find((p) => p.name === 'Tavuk göğsü').qty, 500);
  assert.deepEqual(pick(k.pantry.find((p) => p.name === 'Makarna')), { name: 'Makarna', foodId: 'b-makarna-kuru', qty: 2, unit: 'paket', gpu: 500 });
  const g = M.groupList([{ name: 'a', aisle: 'manav', done: true, at: 1 }, { name: 'b', aisle: 'manav', done: false, at: 2 }, { name: 'c', aisle: 'kasap', done: true, at: 3 }]);
  assert.deepEqual(plain(g.map((x) => x.aisle.key)), ['manav', 'kasap'], 'bitmiş reyon alta');
  assert.deepEqual(plain(g[0].items.map((x) => x.name)), ['b', 'a'], 'işaretli alta');
  assert.match(M.shareText([{ name: 'Domates', qty: 2, unit: 'adet', aisle: 'manav', done: false }]), /🥬 Manav\n▢ Domates – 2 adet/);
});

test('Yaptım: önce öneri, onayla düş, seçilmeyene dokunma', () => {
  const p = pantryOf(['1 kg tavuk göğsü', '10 yumurta', '1 kg soğan', '1 litre zeytinyağı', 'tuz', '1 kg domates']);
  const before = plain(p);
  const plan = M.cookPlan(p, SOTE, 2);
  assert.deepEqual(plain(p), before, 'öneri hiçbir şeyi değiştirmez');
  const tv = plan.findIndex((x) => x.name === 'Tavuk göğsü');
  assert.equal(plan[tv].after, 500);
  assert.ok(!plan.some((x) => x.name === 'Tuz'), 'miktarsızlar düşülmez');
  const dom = plan.findIndex((x) => x.name === 'Domates');
  const n = M.applyCook(p, plan, plan.map((_, i) => i).filter((i) => i !== dom));
  assert.equal(n, plan.length - 1);
  assert.equal(p.find((x) => x.name === 'Tavuk göğsü').qty, 500);
  assert.equal(p.find((x) => x.name === 'Domates').qty, 1000, 'onaylanmayan aynı kaldı');
  assert.equal(p.find((x) => x.name === 'Soğan').qty, 890);
  /* adetli kayıttan düşme: 3 yumurtalı tarif */
  const om = M.cookPlan(p, { id: 'o', name: 'Omlet', servings: 1, text: '3 yumurta' }, 1);
  M.applyCook(p, om);
  assert.equal(p.find((x) => x.name === 'Yumurta').qty, 7);
  /* yetersizse sıfıra iner, eksiye düşmez */
  const big = M.cookPlan(p, SOTE, 6);
  M.applyCook(p, big);
  assert.equal(p.find((x) => x.name === 'Tavuk göğsü').qty, 0);
});

test('eski / bozuk veri temizlenir', () => {
  const out = {};
  M.normalize({}, out);
  assert.deepEqual(plain(out.kitchen), { pantry: [], list: [], week: [] });
  M.normalize({ kitchen: { pantry: [{ name: 'Süt', qty: '1,5', unit: 'ml' }, { qty: 3 }, null], list: [{ name: 'Ekmek', foodId: 'b-beyaz-ekmek', done: 1 }], week: [{ recipeId: 'r1' }, { x: 1 }] } }, out);
  assert.equal(out.kitchen.pantry.length, 1);
  assert.equal(out.kitchen.pantry[0].qty, 1.5);
  assert.ok(out.kitchen.pantry[0].id && out.kitchen.pantry[0].area);
  assert.equal(out.kitchen.list[0].done, true);
  assert.equal(out.kitchen.list[0].aisle, 'firin');
  assert.equal(out.kitchen.week.length, 1);
});

test('hızlı başla listesinin her satırı okunuyor', () => {
  M.STAPLES.forEach((l) => { const it = M.parseItem(l); assert.ok(it && it.name, l); });
  const p = pantryOf(M.STAPLES);
  assert.equal(p.length, M.STAPLES.length, 'hiçbiri birbirine karışmadı');
});
