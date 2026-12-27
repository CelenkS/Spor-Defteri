/* Tarif test tezgâhı: insanların yapıştırdığı gibi yazılmış ev tarifleri.
   items: [satırdan bir parça, beklenen gram, REF anahtarı]. Gramlar reference.js'teki ölçü tablosundan.
   Listede olmayan satırlar (başlık, yapılış, porsiyon) 0 kcal beklenir. servings: beklenen porsiyon (yoksa null). */
'use strict';
const { MEASURES: M } = require('./reference');
const A = M.adet;

module.exports = [
{ id:'kuru-fasulye', servings:5, text:`KURU FASULYE (5 kişilik)
Malzemeler:
- 2 su bardağı kuru fasulye (bir gece önceden ıslatılmış)
- 1 adet orta boy kuru soğan
- 2 yemek kaşığı domates salçası
- 1 tatlı kaşığı biber salçası
- yarım çay bardağı sıvı yağ
- 1 tatlı kaşığı tuz
- 1 çay kaşığı pul biber
- 5 su bardağı sıcak su
Yapılışı:
Fasulyeleri bir gece önceden ıslatın ve haşlayın.
Soğanı yağda kavurun, salçaları ekleyip 2 dakika kavurun.
Fasulyeleri ve sıcak suyu ekleyip kısık ateşte 1 saat pişirin.`, items:[
 ['kuru fasulye', 2*M.fasulye.sb, 'fasulye'], ['kuru soğan', A.sogan, 'sogan'], ['domates salçası', 2*M.salca.yk, 'salca'],
 ['biber salçası', M.salca.tk, 'bibersalca'], ['sıvı yağ', M.yag.cb/2, 'yag'], ['tuz', M.tuz.tk, 'tuz'], ['pul biber', M.baharat.ck, 'baharat'], ['sıcak su', 1000, 'su'] ]},

{ id:'mercimek-corbasi', servings:6, text:`Mercimek Çorbası
6 kişilik
1 su bardağı kırmızı mercimek
1 adet soğan
1 adet havuç
1 adet patates
2 yemek kaşığı un
3 yemek kaşığı tereyağı
1 yemek kaşığı salça
7 su bardağı su
1 tatlı kaşığı tuz
Üzeri için: pul biber, limon`, items:[
 ['mercimek', M.mercimek.sb, 'mercimek'], ['soğan', A.sogan, 'sogan'], ['havuç', A.havuc, 'havuc'], ['patates', A.patates, 'patates'],
 ['un', 2*M.un.yk, 'un'], ['tereyağı', 3*M.tereyagi.yk, 'tereyagi'], ['salça', M.salca.yk, 'salca'], ['7 su bardağı su', 1400, 'su'], ['tuz', 9, 'tuz'] ]},

{ id:'tavuklu-pilav', servings:4, text:`Tavuklu Pilav (4 porsiyon)
2 su bardağı baldo pirinç
500 gr tavuk göğsü
2 yemek kaşığı tereyağı
1 yemek kaşığı sıvı yağ
3 su bardağı tavuk suyu
1 çay kaşığı tuz
yarım çay kaşığı karabiber`, items:[
 ['pirinç', 2*M.pirinc.sb, 'pirinc'], ['tavuk göğsü', 500, 'tavuk'], ['tereyağı', 2*M.tereyagi.yk, 'tereyagi'], ['sıvı yağ', M.yag.yk, 'yag'],
 ['tavuk suyu', 600, 'tavuksuyu'], ['tuz', 5, 'tuz'], ['karabiber', 1, 'baharat'] ]},

{ id:'menemen', servings:2, text:`Menemen - 2 kişilik
4 adet yumurta
3 adet domates
3 adet sivri biber
2 yemek kaşığı zeytinyağı
Tuz, karabiber`, items:[
 ['yumurta', 4*A.yumurta, 'yumurta'], ['domates', 3*A.domates, 'domates'], ['sivri biber', 3*A.biber, 'biber'], ['zeytinyağı', 2*M.yag.yk, 'yag'] ]},

{ id:'karniyarik', servings:4, text:`Karnıyarık (4 kişilik)
Malzemeler
6 adet patlıcan
250 gr kıyma
2 adet soğan
2 adet domates
2 adet sivri biber
3 diş sarımsak
1 yemek kaşığı domates salçası
yarım su bardağı sıvı yağ
1 su bardağı sıcak su
Tuz, karabiber
Hazırlanışı
Patlıcanları alacalı soyup kızartın.
Kıymayı soğanla kavurup domates ve biberi ekleyin.
Patlıcanların içini doldurup fırında 30 dakika pişirin.`, items:[
 ['patlıcan', 6*A.patlican, 'patlican'], ['kıyma', 250, 'kiyma'], ['soğan', 2*A.sogan, 'sogan'], ['domates', 2*A.domates, 'domates'],
 ['sivri biber', 2*A.biber, 'biber'], ['sarımsak', 3*A.sarimsak, 'sarimsak'], ['salçası', M.salca.yk, 'salca'], ['sıvı yağ', M.yag.sb/2, 'yag'] ]},

{ id:'manti', servings:null, text:`EV MANTISI
Hamuru için:
3 su bardağı un
1 adet yumurta
1 çay bardağı su
1 tatlı kaşığı tuz
İçi için:
250 gr kıyma
1 adet küçük boy soğan (rendelenmiş)
Tuz, karabiber
Sosu için:
2 su bardağı yoğurt
2 diş sarımsak
3 yemek kaşığı tereyağı
1 tatlı kaşığı pul biber
1 tatlı kaşığı kuru nane`, items:[
 ['un', 3*M.un.sb, 'un'], ['yumurta', A.yumurta, 'yumurta'], ['kıyma', 250, 'kiyma'], ['soğan', A.sogankucuk, 'sogan'],
 ['yoğurt', 2*M.yogurt.sb, 'yogurt'], ['sarımsak', 2*A.sarimsak, 'sarimsak'], ['tereyağı', 3*M.tereyagi.yk, 'tereyagi'],
 ['pul biber', M.baharat.tk, 'baharat'], ['nane', M.baharat.tk, 'baharat'] ]},

{ id:'kek', servings:8, text:`Klasik Kek
3 yumurta
1 su bardağı toz şeker
1 su bardağı süt
yarım su bardağı sıvı yağ
2,5 su bardağı un
1 paket kabartma tozu
1 paket vanilin
8 dilim`, items:[
 ['yumurta', 3*A.yumurta, 'yumurta'], ['şeker', M.seker.sb, 'seker'], ['süt', 200, 'sut'], ['sıvı yağ', M.yag.sb/2, 'yag'],
 ['un', 2.5*M.un.sb, 'un'], ['kabartma', M.paket.kabartma, 'kabartma'], ['vanilin', M.paket.vanilin, 'vanilin'] ]},

{ id:'kurabiye', servings:30, text:`Tereyağlı Kurabiye (yaklaşık 30 adet)
250 gr tereyağı (oda sıcaklığında)
1 su bardağı pudra şekeri
1 adet yumurta sarısı
1 paket vanilin
3,5 su bardağı un
Üzeri için: 1 yumurta sarısı
2 yemek kaşığı susam`, items:[
 ['tereyağı', 250, 'tereyagi'], ['pudra', M.pudra.sb, 'pudra'], ['1 adet yumurta sarısı', A.sarisi, 'sarisi'], ['vanilin', 5, 'vanilin'],
 ['un', 3.5*M.un.sb, 'un'], ['Üzeri için: 1 yumurta', A.sarisi, 'sarisi'], ['susam', 2*M.susam.yk, 'susam'] ]},

{ id:'smoothie', servings:null, text:`Muzlu çilekli smoothie
1 adet muz
1 su bardağı çilek
1 su bardağı süt
1 yemek kaşığı bal
3-4 buz küpü`, items:[
 ['muz', A.muz, 'muz'], ['çilek', M.cilek.sb, 'cilek'], ['süt', 200, 'sut'], ['bal', M.bal.yk, 'bal'], ['buz', 0, 'su'] ]},

{ id:'overnight-oats', servings:null, text:`Overnight oats
yarım su bardağı yulaf ezmesi
1 su bardağı süt
3 yemek kaşığı yoğurt
1 yemek kaşığı chia tohumu
1 tatlı kaşığı bal
yarım muz`, items:[
 ['yulaf', M.yulaf.sb/2, 'yulaf'], ['süt', 200, 'sut'], ['yoğurt', 3*M.yogurt.yk, 'yogurt'], ['chia', M.chia.yk, 'chia'], ['bal', M.bal.tk, 'bal'], ['muz', A.muz/2, 'muz'] ]},

{ id:'protein-pancake', servings:null, text:`Protein pancake
1 ölçek whey (30 g)
2 yumurta
40 gr yulaf
1 adet muz
50 ml süt
1 çay kaşığı kabartma tozu
1 tatlı kaşığı hindistan cevizi yağı (tavayı yağlamak için)`, items:[
 ['whey', 30, 'whey'], ['yumurta', 2*A.yumurta, 'yumurta'], ['yulaf', 40, 'yulaf'], ['muz', A.muz, 'muz'], ['süt', 50, 'sut'],
 ['kabartma', M.kabartma.ck, 'kabartma'], ['hindistan', M.yag.tk, 'hcyag'] ]},

{ id:'coban-salata', servings:null, text:`Çoban salatası
3 adet domates
2 adet salatalık
2 adet sivri biber
1 adet kuru soğan
yarım demet maydanoz
3 yemek kaşığı zeytinyağı
yarım limonun suyu
1 çay kaşığı sumak
tuz`, items:[
 ['domates', 3*A.domates, 'domates'], ['salatalık', 2*A.salatalik, 'salatalik'], ['biber', 2*A.biber, 'biber'], ['soğan', A.sogan, 'sogan'],
 ['maydanoz', M.demet.maydanoz/2, 'maydanoz'], ['zeytinyağı', 3*M.yag.yk, 'yag'], ['limonun', A.limonsuyu/2, 'limonsuyu'], ['sumak', M.baharattoz.ck, 'baharat'] ]},

{ id:'mercimek-koftesi', servings:6, text:`Mercimek köftesi (6 kişilik)
1 su bardağı kırmızı mercimek
2 su bardağı ince bulgur (köftelik)
3 su bardağı su
1 adet kuru soğan
yarım çay bardağı zeytinyağı
1 yemek kaşığı domates salçası
1 yemek kaşığı biber salçası
1 demet yeşil soğan
yarım demet maydanoz
1 çay kaşığı kimyon
Tuz, pul biber`, items:[
 ['mercimek', M.mercimek.sb, 'mercimek'], ['bulgur', 2*M.bulgur.sb, 'bulgur'], ['kuru soğan', A.sogan, 'sogan'], ['zeytinyağı', M.yag.cb/2, 'yag'],
 ['domates salçası', M.salca.yk, 'salca'], ['biber salçası', M.salca.yk, 'bibersalca'], ['yeşil soğan', M.demet.yesilsogan, 'yesilsogan'],
 ['maydanoz', M.demet.maydanoz/2, 'maydanoz'], ['kimyon', 2, 'baharat'] ]},

{ id:'firin-tavuk', servings:null, text:`Fırında Patatesli Tavuk
1 kg tavuk but (kemiksiz, derisiz)
4 adet orta boy patates
2 yemek kaşığı yoğurt
3 yemek kaşığı zeytinyağı
1 yemek kaşığı domates salçası
1 tatlı kaşığı kekik
Tuz, karabiber`, items:[
 ['tavuk but', 1000, 'tavukbut'], ['patates', 4*A.patates, 'patates'], ['yoğurt', 2*M.yogurt.yk, 'yogurt'], ['zeytinyağı', 3*M.yag.yk, 'yag'],
 ['salçası', M.salca.yk, 'salca'], ['kekik', M.baharat.tk, 'baharat'] ]},

{ id:'bulgur-pilavi', servings:null, text:`Bulgur pilavı
2 su bardağı pilavlık bulgur
1 adet soğan
2 adet sivri biber
1 adet domates
1 yemek kaşığı biber salçası
2 yemek kaşığı tereyağı
2 yemek kaşığı sıvı yağ
3,5 su bardağı sıcak su
1 tatlı kaşığı tuz`, items:[
 ['bulgur', 2*M.bulgur.sb, 'bulgur'], ['soğan', A.sogan, 'sogan'], ['biber', 2*A.biber, 'biber'], ['domates', A.domates, 'domates'],
 ['salçası', M.salca.yk, 'bibersalca'], ['tereyağı', 2*M.tereyagi.yk, 'tereyagi'], ['sıvı yağ', 2*M.yag.yk, 'yag'] ]},

{ id:'domatesli-makarna', servings:4, text:`Domates soslu makarna (4 kişilik)
1 paket (500 g) spagetti
2 yemek kaşığı zeytinyağı
2 diş sarımsak
1 kutu (400 g) küp doğranmış domates konservesi
1 çay kaşığı tuz
1 çay kaşığı kuru fesleğen
Üzeri için 50 gr rendelenmiş parmesan`, items:[
 ['spagetti', 500, 'makarna'], ['zeytinyağı', 2*M.yag.yk, 'yag'], ['sarımsak', 2*A.sarimsak, 'sarimsak'], ['domates', 400, 'domkons'],
 ['fesleğen', M.baharat.ck, 'baharat'], ['parmesan', 50, 'parmesan'] ]},

{ id:'firin-makarna', servings:null, text:`Beşamel soslu fırın makarna
500 gr kalem makarna
Beşamel için:
3 yemek kaşığı tereyağı
3 yemek kaşığı un
4 su bardağı süt
1 su bardağı rendelenmiş kaşar
2 adet yumurta
1 çay kaşığı tuz`, items:[
 ['makarna', 500, 'makarna'], ['tereyağı', 3*M.tereyagi.yk, 'tereyagi'], ['un', 3*M.un.yk, 'un'], ['süt', 800, 'sut'],
 ['kaşar', M.kasar.sb, 'kasar'], ['yumurta', 2*A.yumurta, 'yumurta'] ]},

{ id:'kisir', servings:null, text:`Kısır
2 su bardağı ince bulgur
1,5 su bardağı sıcak su
2 yemek kaşığı domates salçası
1 yemek kaşığı biber salçası
yarım çay bardağı zeytinyağı
1 demet maydanoz
5 dal yeşil soğan
2 yemek kaşığı nar ekşisi
1 adet limonun suyu
1 tatlı kaşığı pul biber
1 çay kaşığı kimyon
tuz`, items:[
 ['bulgur', 2*M.bulgur.sb, 'bulgur'], ['domates salçası', 2*M.salca.yk, 'salca'], ['biber salçası', M.salca.yk, 'bibersalca'],
 ['zeytinyağı', M.yag.cb/2, 'yag'], ['maydanoz', M.demet.maydanoz, 'maydanoz'], ['yeşil soğan', 5*M.dal.yesilsogan, 'yesilsogan'],
 ['nar ekşisi', 2*M.narek.yk, 'narek'], ['limonun', A.limonsuyu, 'limonsuyu'], ['pul biber', M.baharat.tk, 'baharat'], ['kimyon', 2, 'baharat'] ]},

{ id:'omlet', servings:null, text:`Peynirli omlet
3 yumurta
30 gr beyaz peynir
1 tatlı kaşığı tereyağı
2 dal maydanoz`, items:[
 ['yumurta', 3*A.yumurta, 'yumurta'], ['peynir', 30, 'peynir'], ['tereyağı', M.tereyagi.tk, 'tereyagi'], ['maydanoz', 2*M.dal.maydanoz, 'maydanoz'] ]},

{ id:'tavuk-sote', servings:null, text:`Tavuk Sote
600 gr tavuk göğsü, kuşbaşı doğranmış
2 adet yeşil biber
1 adet kırmızı biber
1 adet soğan
2 adet domates
1 yemek kaşığı salça
2 yemek kaşığı zeytinyağı
1 su bardağı mantar
Tuz, karabiber, kekik`, items:[
 ['tavuk', 600, 'tavuk'], ['yeşil biber', 2*A.biber, 'biber'], ['kırmızı biber', A.kapya, 'kapya'], ['soğan', A.sogan, 'sogan'],
 ['domates', 2*A.domates, 'domates'], ['salça', M.salca.yk, 'salca'], ['zeytinyağı', 2*M.yag.yk, 'yag'], ['mantar', M.mantar.sb, 'mantar'] ]},

{ id:'etli-nohut', servings:5, text:`Etli Nohut Yemeği (5 kişilik)
2 su bardağı nohut (akşamdan ıslatılmış)
300 gr kuşbaşı et
1 adet büyük boy soğan
2 yemek kaşığı tereyağı
1,5 yemek kaşığı domates salçası
6 su bardağı sıcak su
1 tatlı kaşığı tuz`, items:[
 ['nohut', 2*M.nohut.sb, 'nohut'], ['kuşbaşı', 300, 'kusbasi'], ['soğan', A.soganbuyuk, 'sogan'], ['tereyağı', 2*M.tereyagi.yk, 'tereyagi'],
 ['salçası', 1.5*M.salca.yk, 'salca'] ]},

{ id:'irmik-helvasi', servings:null, text:`İrmik Helvası
2 su bardağı irmik
125 gr tereyağı
2 su bardağı şeker
2 su bardağı süt
1 su bardağı su
yarım su bardağı dolmalık fıstık`, items:[
 ['irmik', 2*M.irmik.sb, 'irmik'], ['tereyağı', 125, 'tereyagi'], ['şeker', 2*M.seker.sb, 'seker'], ['süt', 400, 'sut'], ['fıstık', M.camfistigi.sb/2, 'camfistigi'] ]},

{ id:'sutlac', servings:6, text:`Sütlaç (6 kase)
1 litre süt
yarım su bardağı pirinç
1 su bardağı şeker
2 yemek kaşığı pirinç unu
1 su bardağı su
1 paket vanilin
tarçın`, items:[
 ['süt', 1000, 'sut'], ['yarım su bardağı pirinç', M.pirinc.sb/2, 'pirinc'], ['şeker', M.seker.sb, 'seker'], ['pirinç unu', 2*M.pirincunu.yk, 'pirincunu'], ['vanilin', 5, 'vanilin'] ]},

{ id:'patates-salatasi', servings:null, text:`Patates salatası
6 adet orta boy patates (haşlanmış)
1 demet yeşil soğan
yarım demet dereotu
4 yemek kaşığı zeytinyağı
1 adet limon suyu
Tuz, pul biber`, items:[
 ['patates', 6*150, 'patateshas'], ['yeşil soğan', M.demet.yesilsogan, 'yesilsogan'], ['dereotu', M.demet.dereotu/2, 'dereotu'],
 ['zeytinyağı', 4*M.yag.yk, 'yag'], ['limon', A.limonsuyu, 'limonsuyu'] ]},

{ id:'cacik', servings:null, text:`Cacık
2 su bardağı yoğurt
2 adet salatalık
1 diş sarımsak
1 su bardağı soğuk su
1 yemek kaşığı zeytinyağı
1 tatlı kaşığı kuru nane
Tuz`, items:[
 ['yoğurt', 2*M.yogurt.sb, 'yogurt'], ['salatalık', 2*A.salatalik, 'salatalik'], ['sarımsak', A.sarimsak, 'sarimsak'], ['zeytinyağı', M.yag.yk, 'yag'], ['nane', M.baharat.tk, 'baharat'] ]},

{ id:'ispanakli-borek', servings:8, text:`Ispanaklı Börek - 8 dilim
3 adet yufka
500 gr ıspanak
1 adet soğan
200 gr beyaz peynir
2 adet yumurta
1 su bardağı süt
yarım su bardağı sıvı yağ`, items:[
 ['yufka', 3*A.yufka, 'yufka'], ['ıspanak', 500, 'ispanak'], ['soğan', A.sogan, 'sogan'], ['peynir', 200, 'peynir'], ['yumurta', 2*A.yumurta, 'yumurta'],
 ['süt', 200, 'sut'], ['sıvı yağ', M.yag.sb/2, 'yag'] ]},

{ id:'pankek', servings:10, text:`Pankek (10 adet)
1 su bardağı süt
1 yumurta
1 su bardağı un
1 yemek kaşığı şeker
1 çay kaşığı kabartma tozu
2 yemek kaşığı eritilmiş tereyağı
Bir tutam tuz`, items:[
 ['süt', 200, 'sut'], ['yumurta', A.yumurta, 'yumurta'], ['un', M.un.sb, 'un'], ['şeker', M.seker.yk, 'seker'], ['kabartma', M.kabartma.ck, 'kabartma'],
 ['tereyağı', 2*M.tereyagi.yk, 'tereyagi'] ]},

{ id:'fit-salata', servings:null, text:`Fit tavuk salata
150g ızgara tavuk göğsü
1 avuç roka
1 kase marul
10 adet çeri domates
yarım salatalık
1 tatlı kaşığı zeytinyağı
1 yemek kaşığı limon suyu
1 yemek kaşığı nar ekşisi`, items:[
 ['tavuk', 150, 'tavukizg'], ['roka', M.avuc.roka, 'roka'], ['marul', M.kase.marul, 'marul'], ['çeri', 10*A.ceri, 'domates'], ['salatalık', A.salatalik/2, 'salatalik'],
 ['zeytinyağı', M.yag.tk, 'yag'], ['limon', 15, 'limonsuyu'], ['nar ekşisi', M.narek.yk, 'narek'] ]},

{ id:'kofte', servings:4, text:`Izgara köfte (4 kişilik)
500 gr dana kıyma
1 adet soğan (rendelenmiş)
1 dilim bayat ekmek içi
1 yumurta
2 yemek kaşığı galeta unu
1 çay kaşığı kimyon
1 tatlı kaşığı tuz
1 çay kaşığı karabiber`, items:[
 ['kıyma', 500, 'kiyma'], ['soğan', A.sogan, 'sogan'], ['ekmek', A.ekmekdilim, 'ekmek'], ['yumurta', A.yumurta, 'yumurta'], ['galeta', 2*M.galeta.yk, 'galeta'],
 ['kimyon', 2, 'baharat'], ['karabiber', 2, 'baharat'] ]},

{ id:'yayla-corbasi', servings:null, text:`Yayla Çorbası
1 su bardağı yoğurt
1 adet yumurta sarısı
2 yemek kaşığı un
yarım su bardağı pirinç
6 su bardağı su
2 yemek kaşığı tereyağı
1 yemek kaşığı kuru nane
1 tatlı kaşığı tuz`, items:[
 ['yoğurt', 200, 'yogurt'], ['sarısı', A.sarisi, 'sarisi'], ['un', 2*M.un.yk, 'un'], ['pirinç', M.pirinc.sb/2, 'pirinc'], ['tereyağı', 2*M.tereyagi.yk, 'tereyagi'], ['nane', M.baharat.yk, 'baharat'] ]},

{ id:'brownie', servings:12, text:`Brownie (12 dilim)
200 gr bitter çikolata
150 gr tereyağı
1 su bardağı toz şeker
3 adet yumurta
1 su bardağı un
3 yemek kaşığı kakao
1 çay bardağı ceviz içi`, items:[
 ['çikolata', 200, 'bitter'], ['tereyağı', 150, 'tereyagi'], ['şeker', M.seker.sb, 'seker'], ['yumurta', 3*A.yumurta, 'yumurta'], ['un', M.un.sb, 'un'],
 ['kakao', 3*M.kakao.yk, 'kakao'], ['ceviz', M.ceviz.cb, 'ceviz'] ]},

{ id:'kahvalti-kasesi', servings:null, text:`Kahvaltı kasesi
200 gr süzme yoğurt
2 yemek kaşığı granola
1 avuç yaban mersini
1 tatlı kaşığı bal
5 adet çiğ badem`, items:[
 ['yoğurt', 200, 'suzme'], ['granola', 2*M.granola.yk, 'granola'], ['mersini', M.avuc.yabanmersini, 'yabanmersini'], ['bal', M.bal.tk, 'bal'], ['badem', 6, 'badem'] ]},

{ id:'taze-fasulye', servings:null, text:`Zeytinyağlı Taze Fasulye
1 kg taze fasulye
2 adet kuru soğan
3 adet domates (rendelenmiş)
1 çay bardağı zeytinyağı
1 tatlı kaşığı şeker
1 tatlı kaşığı tuz
1 su bardağı sıcak su`, items:[
 ['fasulye', 1000, 'tazefasulye'], ['soğan', 2*A.sogan, 'sogan'], ['domates', 3*A.domates, 'domates'], ['zeytinyağı', M.yag.cb, 'yag'], ['şeker', M.seker.tk, 'seker'] ]},

{ id:'pogaca', servings:20, text:`Peynirli Poğaça (20 adet)
1 su bardağı ılık süt
yarım su bardağı sıvı yağ
1 paket kuru maya
1 yemek kaşığı toz şeker
1 tatlı kaşığı tuz
4 su bardağı un
Arası için:
200 gr beyaz peynir
yarım demet maydanoz
Üzeri için:
1 yumurta sarısı`, items:[
 ['süt', 200, 'sut'], ['sıvı yağ', M.yag.sb/2, 'yag'], ['maya', M.paket.kurumaya, 'kurumaya'], ['şeker', M.seker.yk, 'seker'], ['un', 4*M.un.sb, 'un'],
 ['peynir', 200, 'peynir'], ['maydanoz', M.demet.maydanoz/2, 'maydanoz'], ['sarısı', A.sarisi, 'sarisi'] ]},

{ id:'humus', servings:null, text:`Humus
2 su bardağı haşlanmış nohut
3 yemek kaşığı tahin
2 diş sarımsak
1 limonun suyu
3 yemek kaşığı zeytinyağı
yarım çay bardağı soğuk su
1 çay kaşığı kimyon`, items:[
 ['nohut', 2*M.nohuthas.sb, 'nohuthas'], ['tahin', 3*M.tahin.yk, 'tahin'], ['sarımsak', 2*A.sarimsak, 'sarimsak'], ['limonun', A.limonsuyu, 'limonsuyu'],
 ['zeytinyağı', 3*M.yag.yk, 'yag'], ['kimyon', 2, 'baharat'] ]},

{ id:'muhallebi', servings:6, text:`Muhallebi (6 kase)
1 litre süt
1 su bardağı toz şeker
3 yemek kaşığı pirinç unu
2 yemek kaşığı buğday nişastası
1 paket vanilin`, items:[
 ['süt', 1000, 'sut'], ['şeker', M.seker.sb, 'seker'], ['pirinç unu', 3*M.pirincunu.yk, 'pirincunu'], ['nişastası', 2*M.nisasta.yk, 'nisasta'], ['vanilin', 5, 'vanilin'] ]},

{ id:'somon', servings:2, text:`Fırında somon (2 kişilik)
2 dilim somon fileto (yaklaşık 400 g)
1 yemek kaşığı zeytinyağı
1 yemek kaşığı limon suyu
2 diş sarımsak
Tuz, karabiber`, items:[
 ['somon', 400, 'somon'], ['zeytinyağı', M.yag.yk, 'yag'], ['limon', 15, 'limonsuyu'], ['sarımsak', 2*A.sarimsak, 'sarimsak'] ]},

{ id:'kremali-makarna-tek-satir', servings:null, text:`Kremalı mantarlı makarna: 250 gr penne, 300 gr mantar, 1 kutu krema (200 ml), 2 yemek kaşığı tereyağı, 1 diş sarımsak, 50 gr kaşar`, items:[
 ['penne', 250, 'makarna'], ['mantar', 300, 'mantar'], ['krema', 200, 'krema18'], ['tereyağı', 2*M.tereyagi.yk, 'tereyagi'], ['sarımsak', A.sarimsak, 'sarimsak'], ['kaşar', 50, 'kasar'] ]},

{ id:'kiymali-patates', servings:null, text:`Kıymalı patates yemeği
4 adet patates
200 gr kıyma
1 adet soğan
1 adet yeşil biber
1 yemek kaşığı salça
3 yemek kaşığı sıvı yağ
2 su bardağı sıcak su
Tuz, karabiber, pul biber`, items:[
 ['patates', 4*A.patates, 'patates'], ['kıyma', 200, 'kiyma'], ['soğan', A.sogan, 'sogan'], ['biber', A.biber, 'biber'], ['salça', M.salca.yk, 'salca'], ['sıvı yağ', 3*M.yag.yk, 'yag'] ]},

{ id:'mucver', servings:4, text:`Mücver (4 kişilik)
3 adet kabak
2 adet yumurta
1 adet havuç
yarım demet dereotu
3 yemek kaşığı un
100 gr beyaz peynir
1 çay kaşığı kabartma tozu
Kızartmak için: yarım su bardağı sıvı yağ`, items:[
 ['kabak', 3*A.kabak, 'kabak'], ['yumurta', 2*A.yumurta, 'yumurta'], ['havuç', A.havuc, 'havuc'], ['dereotu', M.demet.dereotu/2, 'dereotu'], ['un', 3*M.un.yk, 'un'],
 ['peynir', 100, 'peynir'], ['kabartma', M.kabartma.ck, 'kabartma'], ['sıvı yağ', M.yag.sb/2, 'yag'] ]},

{ id:'protein-shake', servings:null, text:`Protein shake
300 ml yarım yağlı süt
1 scoop whey
1 yemek kaşığı fıstık ezmesi
1 adet muz
5 gr kreatin`, items:[
 ['süt', 300, 'sutyy'], ['whey', 30, 'whey'], ['fıstık ezmesi', M.fistikezmesi.yk, 'fistikezmesi'], ['muz', A.muz, 'muz'], ['kreatin', 5, 'kreatin'] ]},

{ id:'etli-kuru-fasulye-yazili', servings:5, text:`Etli Kuru Fasulye
Malzemeler (4-6 kişilik):
Bir buçuk su bardağı kuru fasulye
250 g kuşbaşı dana eti
İki yemek kaşığı tereyağı
½ çay bardağı sıvı yağ
1 büyük soğan
Bir yemek kaşığı salça
Yeteri kadar tuz`, items:[
 ['fasulye', 1.5*M.fasulye.sb, 'fasulye'], ['kuşbaşı', 250, 'kusbasi'], ['tereyağı', 2*M.tereyagi.yk, 'tereyagi'], ['sıvı yağ', M.yag.cb/2, 'yag'],
 ['soğan', A.soganbuyuk, 'sogan'], ['salça', M.salca.yk, 'salca'] ]},

{ id:'kakaolu-islak-kek', servings:null, text:`Kakaolu Islak Kek
Kek için:
4 adet yumurta
1,5 su bardağı şeker
1 su bardağı süt
1 su bardağı sıvı yağ
3 yemek kaşığı kakao
2 su bardağı un
1 paket kabartma tozu
1 paket vanilya
Sosu için:
1 su bardağı süt
yarım su bardağı şeker
2 yemek kaşığı kakao
50 gr bitter çikolata`, items:[
 ['4 adet yumurta', 4*A.yumurta, 'yumurta'], ['1,5 su bardağı şeker', 1.5*M.seker.sb, 'seker'], ['süt', 200, 'sut'], ['sıvı yağ', M.yag.sb, 'yag'],
 ['3 yemek kaşığı kakao', 3*M.kakao.yk, 'kakao'], ['un', 2*M.un.sb, 'un'], ['kabartma', 10, 'kabartma'], ['vanilya', 5, 'vanilin'],
 ['süt', 200, 'sut'], ['yarım su bardağı şeker', M.seker.sb/2, 'seker'], ['2 yemek kaşığı kakao', 2*M.kakao.yk, 'kakao'], ['çikolata', 50, 'bitter'] ]},

{ id:'wrap-basliksiz-adim', servings:2, text:`Kolay Tavuk Wrap (2 adet)
2 adet lavaş
200gr tavuk göğsü
1/2 su bardağı yoğurt
1 adet domates
2 yaprak marul
30 g cheddar
Tavuğu küçük parçalar halinde doğrayıp tavada pişirin.
Lavaşların üzerine yoğurdu sürün ve malzemeleri yerleştirip sarın.`, items:[
 ['lavaş', 2*A.lavas, 'lavas'], ['tavuk', 200, 'tavuk'], ['yoğurt', 100, 'yogurt'], ['domates', A.domates, 'domates'], ['marul', 20, 'marul'], ['cheddar', 30, 'cheddar'] ]},

/* --- Malzeme listesi + yapılış: yapılıştaki miktarlı cümleler İKİNCİ KEZ sayılmamalı --- */
{ id:'cift-baslikli-yapilis', servings:4, text:`Fırında Tavuk (4 kişilik)
Malzemeler
600 gr tavuk göğsü
3 adet patates
2 yemek kaşığı zeytinyağı
1 yemek kaşığı salça
Yapılışı
1. 2 yemek kaşığı zeytinyağını tepsiye dökün.
2. 3 patatesi elma dilim doğrayın, 600 gr tavuğu kuşbaşı doğrayıp ekleyin.
3. 1 yemek kaşığı salçayı biraz suyla açıp üzerine gezdirin.
4. 200 derece fırında 40 dakika pişirin.`, items:[
 ['tavuk', 600, 'tavuk'], ['patates', 3*A.patates, 'patates'], ['zeytinyağı', 2*M.yag.yk, 'yag'], ['salça', M.salca.yk, 'salca'] ]},

{ id:'cift-basliksiz-numarali', servings:null, text:`Mercimek çorbası
1 su bardağı kırmızı mercimek
1 adet soğan
2 yemek kaşığı sıvı yağ
1 yemek kaşığı un
6 su bardağı su
1) 2 yemek kaşığı yağı tencereye alın, 1 soğanı doğrayıp kavurun.
2) 1 yemek kaşığı unu ekleyip karıştırın.
3) Yıkanmış 1 su bardağı mercimeği ve 6 su bardağı suyu ekleyin, 25 dakika pişirin.
4) Blenderdan geçirip servis edin.`, items:[
 ['mercimek', M.mercimek.sb, 'mercimek'], ['soğan', A.sogan, 'sogan'], ['sıvı yağ', 2*M.yag.yk, 'yag'], ['un', M.un.yk, 'un'], ['6 su bardağı su', 1200, 'su'] ]},

{ id:'cift-basliksiz-cumle', servings:null, text:`Yulaf lapası
50 gr yulaf
1 su bardağı süt
1 tatlı kaşığı bal
1 adet muz
50 gr yulafı tencereye alın ve 1 su bardağı sütü ekleyin.
Kısık ateşte 5 dakika karıştırarak pişirin.
Muzu doğrayın, 1 tatlı kaşığı balı üzerine gezdirip servis edin.`, items:[
 ['yulaf', 50, 'yulaf'], ['süt', 200, 'sut'], ['bal', M.bal.tk, 'bal'], ['muz', A.muz, 'muz'] ]},

{ id:'cift-hazirlanisi-paragraf', servings:6, text:`Kek tarifi (6 dilim)
İçindekiler:
2 yumurta
1 su bardağı şeker
1 çay bardağı sıvı yağ
2 su bardağı un
1 paket kabartma tozu
Hazırlanışı:
2 yumurta ile 1 su bardağı şekeri köpük olana kadar çırpın. 1 çay bardağı yağı ekleyin.
2 su bardağı unu ve kabartma tozunu ekleyip karıştırın, 180 derecede 35 dakika pişirin.`, items:[
 ['yumurta', 2*A.yumurta, 'yumurta'], ['şeker', M.seker.sb, 'seker'], ['sıvı yağ', M.yag.cb, 'yag'], ['un', 2*M.un.sb, 'un'], ['kabartma', 10, 'kabartma'] ]}

,
/* --- Farklı yazım biçimleri: kısaltma, bitişik yazım, parantezde miktar, sonda miktar, emoji madde işareti --- */
{ id:'yazim-kisaltma-mozaik', servings:10, text:`🍫 Mozaik Pasta (10 dilim)
▪️ 2 paket petibör bisküvi
▪️ 125 gr tereyağı
▪️ 1 sb süt
▪️ 3 yk kakao
▪️ 1 çay bardağı toz şeker
▪️ 1 çay bardağı ceviz içi
Tereyağını eritip süt, şeker ve kakaoyu ekleyin.
Bisküvileri kırıp karışıma ekleyin, buzdolabında 3 saat bekletin.`, items:[
 ['bisküvi', 350, 'biskuvi'], ['tereyağı', 125, 'tereyagi'], ['süt', 200, 'sut'], ['kakao', 3*M.kakao.yk, 'kakao'], ['şeker', M.seker.cb, 'seker'], ['ceviz', M.ceviz.cb, 'ceviz'] ]},

{ id:'yazim-sonda-miktar', servings:3, text:`Fırın sebze (3 kişilik)
Patates - 3 adet
Kabak: 2 adet
Havuç 2 adet
Zeytinyağı (3 yemek kaşığı)
Kekik, tuz, karabiber`, items:[
 ['patates', 3*A.patates, 'patates'], ['kabak', 2*A.kabak, 'kabak'], ['havuç', 2*A.havuc, 'havuc'], ['zeytinyağı', 3*M.yag.yk, 'yag'] ]},

{ id:'yazim-bitisik-ve-kelime', servings:null, text:`Pişi
Üç su bardağı un
Bir paket kuru maya
Bir tatlı kaşığı şeker
Bir buçuk su bardağı ılık su
Kızartmak için 1 çay bardağı sıvıyağ`, items:[
 ['un', 3*M.un.sb, 'un'], ['maya', 10, 'kurumaya'], ['şeker', M.seker.tk, 'seker'], ['sıvıyağ', M.yag.cb, 'yag'] ]},

{ id:'yazim-fit-tek-satirlar', servings:1, text:`Fit kahvaltı (1 kişilik)
2 yumurta + 1 yumurta akı
40g yulaf
1 muz
15 g fıstık ezmesi
250ml yarım yağlı süt`, items:[
 ['2 yumurta', 2*A.yumurta, 'yumurta'], ['akı', 33, 'aki'], ['yulaf', 40, 'yulaf'], ['muz', A.muz, 'muz'], ['fıstık', 15, 'fistikezmesi'], ['süt', 250, 'sutyy'] ]},

{ id:'yazim-ekli-adimli-pilav', servings:4, text:`Şehriyeli pirinç pilavı - 4 kişilik
1,5 su bardağı pirinç
2 yemek kaşığı arpa şehriye
2 yemek kaşığı tereyağı
1 yemek kaşığı sıvı yağ
2,5 su bardağı sıcak su
1 çay kaşığı tuz
Pirinçleri ılık suda 20 dakika bekletin.
Tereyağını ve sıvı yağı tencereye alın, şehriyeleri pembeleşene kadar kavurun.
Pirinci ekleyip 3 dakika kavurun, sıcak suyu ve tuzu ilave edin.
Kısık ateşte suyunu çekene kadar pişirin, 10 dakika demlendirin.`, items:[
 ['pirinç', 1.5*M.pirinc.sb, 'pirinc'], ['şehriye', 24, 'makarna'], ['tereyağı', 2*M.tereyagi.yk, 'tereyagi'], ['sıvı yağ', M.yag.yk, 'yag'] ]},

{ id:'yazim-malzemeler-satir-ici', servings:null, text:`Malzemeler: 2 yumurta, 1 su bardağı süt, 1 su bardağı un, 1 yemek kaşığı şeker, 1 tutam tuz
Yapılışı: Hepsini çırpıp tavada pişirin.`, items:[
 ['yumurta', 2*A.yumurta, 'yumurta'], ['süt', 200, 'sut'], ['un', M.un.sb, 'un'], ['şeker', M.seker.yk, 'seker'] ]},

{ id:'cift-kisa-emir-basliksiz', servings:null, text:`Menemen
3 yumurta
2 domates
2 biber
1 yemek kaşığı tereyağı
Biberleri doğrayın
2 domatesi rendeleyin
Tereyağını eritin
3 yumurtayı kırıp karıştırın
Servis edin`, items:[
 ['yumurta', 3*A.yumurta, 'yumurta'], ['domates', 2*A.domates, 'domates'], ['biber', 2*A.biber, 'biber'], ['tereyağı', M.tereyagi.yk, 'tereyagi'] ]}
];
