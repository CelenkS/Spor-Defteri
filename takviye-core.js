/* Spor Defteri - Vitamin ve takviyeler: kullanıcının takviyeleri, günlük takip, seri, kutu takibi,
   kalorili takviyelerin günün beslenmesine işlenmesi, vitamin/mineral toplamı ve üst sınır uyarıları.
   Bilgi kitaplığı NIH Office of Dietary Supplements bilgi sayfaları, ISSN görüş bildirgeleri ve
   EFSA / ABD Ulusal Akademiler alım düzeylerindeki ana akım değerlere dayanır; tutucu yazılmıştır.
   Marka, fiyat ya da satın alma bağlantısı yoktur. Bu dosya ekrana bir şey çizmez (bkz. mutfak-ui.js).

   Veri:
   state.supps = { items:[{ id, libId, name, dose, unit, slots:['sabah'], days:[0..6] (boş = her gün),
                    kcal, p, c, f (bir alımda), micros:{ d:IU, ... } (bir alımda), box:{ size, since } | null,
                    foodId, start:'YYYY-MM-DD', paused }] }
   state.days[k].supps = { '<id>_<slot>': 1 | 2 }  1 = alındı (kalorisi varsa öğünlere eklendi), 2 = alındı, kalorisi zaten öğünlerdeydi
   Kalorili alımlar state.days[k].nutrition içine { ..., suppRef:'<id>_<slot>' } olarak eklenir: tüm toplamlar,
   grafikler ve eşitleme ekstra bir şey yapmadan onları sayar. İşaret kaldırılınca o kayıt silinir. */
(function(){
  'use strict';
  var W = typeof window !== 'undefined' ? window : globalThis;

  var SLOTS = [
    { key:'sabah', label:'Sabah', meal:'kahvalti' }, { key:'ogle', label:'Öğle', meal:'ogle' }, { key:'aksam', label:'Akşam', meal:'aksam' },
    { key:'once', label:'Antrenman öncesi', short:'Antr. öncesi', meal:'ara' }, { key:'sonra', label:'Antrenman sonrası', short:'Antr. sonrası', meal:'ara' },
    { key:'yatma', label:'Yatmadan önce', short:'Yatarken', meal:'ara' }
  ];
  function slotInfo(k){ for (var i = 0; i < SLOTS.length; i++) if (SLOTS[i].key === k) return SLOTS[i]; return SLOTS[0]; }
  var UNITS = ['g', 'mg', 'mcg', 'IU', 'kapsül', 'tablet', 'ölçek', 'ml', 'damla', 'şase', 'adet'];

  /* vitamin ve mineraller: yetişkin (19-50 yaş) günlük önerilen miktar (RDA/AI) ve üst sınır (UL).
     Magnezyumda üst sınır sadece takviyeden gelen içindir (besinden gelen sayılmaz) - burada da sadece takviye sayılıyor.
     Folik asitte üst sınır sentetik folik asit içindir. Kafein: sağlıklı yetişkinde 400 mg/gün (hamilelikte 200 mg). */
  var MICROS = [
    { key:'d', label:'D vitamini', unit:'IU', rda:{ m:600, f:600 }, ul:4000, note:'70 yaş üstünde öneri 800 IU.' },
    { key:'k', label:'K vitamini', unit:'mcg', rda:{ m:120, f:90 }, ul:null, note:'Kan sulandırıcı (varfarin) kullananlarda ani değişiklik tehlikeli.' },
    { key:'b12', label:'B12 vitamini', unit:'mcg', rda:{ m:2.4, f:2.4 }, ul:null, note:'Belirlenmiş üst sınır yok; emilim düşük olduğundan takviyelerde doz yüksek yazılır.' },
    { key:'folat', label:'Folik asit', unit:'mcg', rda:{ m:400, f:400 }, ul:1000, note:'Üst sınır takviye ve zenginleştirilmiş gıdadaki folik asit içindir.' },
    { key:'c', label:'C vitamini', unit:'mg', rda:{ m:90, f:75 }, ul:2000, note:'Sigara içenlerde öneri 35 mg daha fazla.' },
    { key:'fe', label:'Demir', unit:'mg', rda:{ m:8, f:18 }, ul:45, note:'Kadında öneri menopoza kadar 18 mg, sonra 8 mg.' },
    { key:'zn', label:'Çinko', unit:'mg', rda:{ m:11, f:8 }, ul:40, note:'Uzun süre yüksek çinko bakır eksikliği yapabilir.' },
    { key:'mg', label:'Magnezyum', unit:'mg', rda:{ m:420, f:320 }, ul:350, ulSupp:true, note:'350 mg sınırı sadece takviye içindir; besinlerdeki magnezyum sayılmaz.' },
    { key:'ca', label:'Kalsiyum', unit:'mg', rda:{ m:1000, f:1000 }, ul:2500, note:'51 yaş üstünde üst sınır 2000 mg. Bu toplam sadece takviyeleri gösterir; besinlerle birlikte düşün.' },
    { key:'o3', label:'Omega-3 (EPA+DHA)', unit:'mg', rda:{ m:250, f:250 }, ul:5000, ref:true, note:'Resmi öneri yok; genel sağlık için 250-500 mg/gün yaygın hedef. 5 g/gün’e kadar güvenli kabul edilir.' },
    { key:'kafein', label:'Kafein', unit:'mg', rda:null, ul:400, note:'Kahve, çay ve enerji içecekleri de sayılır; burada sadece takviyeler var.' }
  ];
  function microInfo(k){ for (var i = 0; i < MICROS.length; i++) if (MICROS[i].key === k) return MICROS[i]; return null; }

  /* ---------- bilgi kitaplığı ----------
     ev: 'guclu' | 'orta' | 'zayif' | 'gida' (besin; kanıttan çok toplam beslenmeye katkı) */
  var LIB = [
    { id:'kreatin', name:'Kreatin monohidrat', short:'Kreatin', dose:5, unit:'g', slot:'sabah', box:60, foodId:'a-kreatin-monohidrat', ev:'guclu',
      what:'Kasın kısa ve sert eforlarda kullandığı enerji deposunu (fosfokreatin) artırır. Ağırlık antrenmanında güç ve kas kazanımını destekler.',
      dosage:'Her gün 3-5 g. Yükleme dönemi gerekmez; birkaç haftada aynı doluluğa ulaşılır. Saati önemli değil, düzenli almak önemli.',
      caution:'İlk haftalarda kasta su tutulmasıyla 1-2 kg artış görülebilir. Böbrek hastalığı olanlar kullanmamalı ya da doktora danışmalı. Kan testinde kreatinin değerini biraz yükseltebilir; test öncesi doktora söyle.',
      interact:'Bilinen önemli bir ilaç etkileşimi yok. Böbreği etkileyen ilaçlar (düzenli ağrı kesici, idrar söktürücü gibi) kullanıyorsan doktora danış.',
      doctor:'Böbrek hastalığı, diyabet ya da böbreği etkileyen ilaç kullananlar; 18 yaş altı.' },
    { id:'whey', name:'Whey protein', short:'Whey', dose:1, unit:'ölçek', serving:'1 ölçek (30 g)', slot:'sonra', box:30, foodId:'a-protein-tozu-whey-konsantre', ev:'guclu',
      kcal:118, p:22.5, c:2.7, f:2,
      what:'Sütten elde edilen, hızlı sindirilen protein tozu. Günlük protein hedefini yemekle tutturamayanlar için pratik bir yol; ayrı bir “kas” etkisi yok, toplam protein önemli.',
      dosage:'Bir ölçek genelde 20-40 g toz. Kas gelişimi için günlük toplam protein 1,4-2,0 g/kg civarında öneriliyor (ISSN). Gün içine yayılmış öğünlerde 20-40 g protein iyi çalışır.',
      caution:'Süt alerjisi olanlar kullanmamalı. Laktoz hassasiyetinde izolat daha rahat olabilir. Kalorisi vardır; bu uygulamada günün kalorisine eklenir.',
      interact:'Bazı antibiyotikler (tetrasiklin, kinolon) ve osteoporoz ilaçları süt ürünleriyle aynı anda alınınca az emilir; araya 2 saat koy.',
      doctor:'Böbrek ya da karaciğer hastalığı olanlar, protein kısıtlaması önerilenler.' },
    { id:'gainer', name:'Kilo aldırıcı (gainer)', short:'Gainer', dose:1, unit:'ölçek', serving:'1 ölçek (100 g)', slot:'sonra', box:30, foodId:'a-kilo-aldirici-karisim-gainer', ev:'gida',
      kcal:380, p:15, c:72, f:3,
      what:'Çoğu karbonhidrat ve bir miktar protein içeren yüksek kalorili toz. Yemekle yeterince kalori alamayanlar için sıvı öğün gibidir.',
      dosage:'Ürüne göre bir ölçek 50-150 g arası değişir; etiketteki ölçek gramını gir. Günün kalori hedefine göre kullan.',
      caution:'Çok kalorilidir ve çoğu şekerden gelir. Diyabet ya da kan şekeri sorunu varsa dikkat. Kalorisi bu uygulamada günün kalorisine eklenir.',
      interact:'Önemli bir ilaç etkileşimi bilinmiyor.',
      doctor:'Diyabet, insülin direnci ya da böbrek hastalığı olanlar.' },
    { id:'bcaa', name:'BCAA / EAA', short:'BCAA', dose:1, unit:'ölçek', serving:'1 ölçek (10 g)', slot:'once', box:30, foodId:'a-bcaa-tozu', ev:'zayif',
      kcal:38, p:9, c:0.5, f:0,
      what:'Amino asit tozu. Günlük protein yeterliyse BCAA’nın kas gelişimine ek katkısı gösterilememiştir; tüm esansiyel amino asitleri içeren EAA daha mantıklıdır.',
      dosage:'Ürüne göre 5-10 g. Yeterli protein alıyorsan genelde gerekmez.',
      caution:'Etiketlerde çoğu zaman 0 kcal yazar ama amino asitlerin enerjisi vardır (yaklaşık 4 kcal/g); burada gerçekçi değer kullanılır, istersen düzelt.',
      interact:'Önemli bir ilaç etkileşimi bilinmiyor.',
      doctor:'Böbrek ya da karaciğer hastalığı, ALS, akçaağaç şurubu idrar hastalığı (MSUD) olanlar.' },
    { id:'kafein', name:'Kafein', short:'Kafein', dose:200, unit:'mg', slot:'once', box:60, ev:'guclu', micros:{ kafein:200 },
      what:'Uyarıcı. Antrenmandan önce dayanıklılığı, gücü ve odaklanmayı artırdığı iyi gösterilmiş.',
      dosage:'Antrenmandan 30-60 dakika önce 3-6 mg/kg (70 kg için 200-400 mg). Düşük dozla başla. Sağlıklı yetişkinde tüm kaynaklardan toplam 400 mg/gün’ü geçme.',
      caution:'Uykuyu bozar; yatmadan en az 6 saat önce kes. Çarpıntı, kaygı, mide yanması yapabilir. Kahve, çay, kola ve enerji içeceklerindeki kafein de toplama dahil. Hamilelikte üst sınır 200 mg/gün.',
      interact:'Başka uyarıcılarla (efedrin, sinefrin, bazı soğuk algınlığı ilaçları) birlikte alma. Bazı antibiyotikler (siprofloksasin), astım ilacı teofilin ve bazı antidepresanlar etkisini artırabilir.',
      doctor:'Kalp ritim bozukluğu, yüksek tansiyon, kaygı bozukluğu olanlar; hamileler ve emzirenler; 18 yaş altı.' },
    { id:'d3', name:'D3 vitamini', short:'D3', dose:1000, unit:'IU', slot:'sabah', box:90, ev:'orta', micros:{ d:1000 },
      what:'Kemik sağlığı ve kalsiyum emilimi için gerekli. Güneşi az gören, kışın ya da kapalı ortamda çalışanlarda eksiklik sık. Eksiklik yoksa performansa ek katkısı gösterilmemiş.',
      dosage:'Yetişkinde öneri 600 IU/gün (70 yaş üstü 800 IU). Takviyeler genelde 1000-2000 IU. Üst sınır 4000 IU/gün. Yağlı bir öğünle daha iyi emilir. En doğrusu kan düzeyine (25-OH D) göre karar vermek.',
      caution:'Uzun süre yüksek doz kanda kalsiyumu yükseltir (bulantı, böbrek taşı). Böbrek taşı, sarkoidoz ya da kalsiyum yüksekliği öyküsü olanlar dikkat.',
      interact:'Tiyazid grubu tansiyon ilaçlarıyla kalsiyum yükselebilir. Kortizon, orlistat ve bazı epilepsi ilaçları D vitaminini azaltır.',
      doctor:'Böbrek hastalığı, böbrek taşı, sarkoidoz; 4000 IU üstü doz düşünen herkes.' },
    { id:'k2', name:'K2 vitamini', short:'K2', dose:100, unit:'mcg', slot:'sabah', box:60, ev:'zayif', micros:{ k:100 },
      what:'Kanın pıhtılaşması ve kemik metabolizmasında rol alır. Çoğunlukla D3 ile birlikte satılır. Kemik ya da kalp sağlığı için takviye faydası net değil.',
      dosage:'Takviyeler genelde 90-200 mcg (MK-7). Yeterli alım düzeyi erkekte 120, kadında 90 mcg/gün (tüm K vitamini).',
      caution:'Belirlenmiş bir üst sınır yok ve sağlıklı kişide yan etkisi az.',
      interact:'Varfarin gibi kan sulandırıcıların etkisini azaltır; bu ilacı kullanıyorsan doktora sormadan başlama ya da bırakma.',
      doctor:'Kan sulandırıcı kullananlar mutlaka.' },
    { id:'omega3', name:'Omega-3 balık yağı', short:'Omega-3', dose:1, unit:'kapsül', serving:'1 kapsül (1 g)', slot:'aksam', box:60, foodId:'a-omega-3-balik-yagi-kapsul', ev:'orta',
      kcal:9, p:0, c:0, f:1, micros:{ o3:300 },
      what:'EPA ve DHA yağ asitleri. Kanda trigliseridi düşürdüğü iyi gösterilmiş; haftada 1-2 kez yağlı balık yiyenlerde ek faydası sınırlı. Spor performansına etkisi zayıf.',
      dosage:'Genel sağlık için 250-500 mg EPA+DHA/gün yaygın hedef. Bir kapsülde genelde 300 mg civarı vardır; etikette EPA+DHA toplamına bak. Yemekle al, mide yapmasın.',
      caution:'Balık tadı geğirme, hafif mide şikâyeti. Balık alerjisi olanlar dikkat. 1 g kapsül yaklaşık 9 kcal’dir, günün kalorisine eklenir.',
      interact:'Yüksek dozda kan sulandırıcılarla (varfarin, aspirin, klopidogrel) kanama eğilimini artırabilir.',
      doctor:'Kan sulandırıcı kullananlar, ameliyat öncesi, günde 2 g’dan fazla almayı düşünenler.' },
    { id:'magnezyum', name:'Magnezyum', short:'Magnezyum', dose:200, unit:'mg', slot:'yatma', box:60, ev:'zayif', micros:{ mg:200 },
      what:'Kas ve sinir çalışması, enerji üretimi ve uyku için gerekli mineral. Eksikliği düzeltir; eksikliği olmayanlarda uyku ya da kramp için kanıt zayıf.',
      dosage:'Takviyeler genelde 100-350 mg (elementel magnezyum). Takviyeden gelen için üst sınır 350 mg/gün; günlük toplam öneri erkekte 400-420, kadında 310-320 mg (besinler dahil).',
      caution:'Yüksek dozda ishal yapar (özellikle oksit ve sitrat). Böbrek hastalığında birikebilir.',
      interact:'Bazı antibiyotiklerden (tetrasiklin, kinolon) ve osteoporoz ilaçlarından en az 2 saat ayrı al. Mide koruyucu (PPI) ve idrar söktürücüler magnezyum düzeyini etkiler.',
      doctor:'Böbrek hastalığı olanlar, kalp ritmi ilacı kullananlar.' },
    { id:'cinko', name:'Çinko', short:'Çinko', dose:15, unit:'mg', slot:'aksam', box:60, ev:'zayif', micros:{ zn:15 },
      what:'Bağışıklık, yara iyileşmesi ve hormon üretimi için gerekli. Eksikliği olmayanlarda testosteron ya da performansa etkisi gösterilmemiş.',
      dosage:'Öneri erkekte 11, kadında 8 mg/gün. Takviyeler 10-25 mg. Üst sınır 40 mg/gün.',
      caution:'Aç karnına bulantı yapabilir. Uzun süre 40 mg üstü bakır eksikliğine ve bağışıklığın zayıflamasına yol açabilir.',
      interact:'Demir ve kalsiyumla aynı anda alınınca birbirlerinin emilimini azaltır. Kinolon ve tetrasiklin antibiyotiklerden en az 2 saat ayrı al.',
      doctor:'Uzun süreli ya da 25 mg üstü kullanım düşünenler.' },
    { id:'b12', name:'B12 vitamini', short:'B12', dose:500, unit:'mcg', slot:'sabah', box:60, ev:'guclu', evNote:'Veganlarda ve eksiklikte güçlü; eksiklik yoksa enerji vermez.', micros:{ b12:500 },
      what:'Kan yapımı ve sinir sistemi için gerekli. Hayvansal gıdalarda bulunur; vegan beslenenlerde ve 50 yaş üstünde eksiklik sık.',
      dosage:'Öneri 2,4 mcg/gün. Emilim düşük olduğundan takviyeler 25-1000 mcg yazılır. Belirlenmiş bir üst sınır yok.',
      caution:'Eksiklik yokken ek enerji sağlamaz. Yüksek folik asit B12 eksikliğini maskeleyebilir.',
      interact:'Metformin ve uzun süreli mide koruyucu (PPI) kullanımı B12’yi düşürür; bu ilaçları kullananlar düzeyini ölçtürmeli.',
      doctor:'Uyuşma, karıncalanma, halsizlik gibi belirtisi olanlar (önce test).' },
    { id:'demir', name:'Demir', short:'Demir', dose:14, unit:'mg', slot:'sabah', box:60, ev:'guclu', evNote:'Kanıtlanmış eksiklikte güçlü; eksiklik yoksa önerilmez.', micros:{ fe:14 },
      what:'Kanda oksijen taşıyan hemoglobin için gerekli. Sadece kan testiyle eksikliği gösterilmişse alınmalı.',
      dosage:'Öneri erkekte 8, kadında (menopoza kadar) 18 mg/gün. Üst sınır 45 mg/gün. Eksiklikte doz doktor tarafından belirlenir.',
      caution:'Erkekler ve menopoz sonrası kadınlar test yapmadan almamalı; fazla demir vücutta birikir. Kabızlık ve mide bulantısı sık. Çocuklar için zehirleyici; ulaşamayacakları yerde sakla.',
      interact:'Kalsiyum, süt ürünleri, çay ve kahve emilimi azaltır; en az 2 saat ayrı al. C vitamini emilimi artırır. Tiroid ilacı (levotiroksin) ve bazı antibiyotiklerden ayrı al.',
      doctor:'Herkes: başlamadan önce kan testi. Hemokromatoz, talasemi, mide-bağırsak hastalığı olanlar mutlaka.' },
    { id:'cvit', name:'C vitamini', short:'C vitamini', dose:500, unit:'mg', slot:'sabah', box:60, ev:'zayif', micros:{ c:500 },
      what:'Bağışıklık ve kolajen yapımı için gerekli. Düzenli alımın soğuk algınlığı süresini biraz kısalttığı gösterilmiş; önlemediği gösterilmiş.',
      dosage:'Öneri erkekte 90, kadında 75 mg/gün (sigara içenlerde +35 mg). Üst sınır 2000 mg/gün. Meyve ve sebzelerle çoğu kişi yeterli alır.',
      caution:'2 g üstü ishal ve mide şikâyeti yapar. Böbrek taşı öyküsü olanlar yüksek dozdan kaçınmalı. Çok yüksek antioksidan dozları antrenman uyumunu azaltabilir.',
      interact:'Demirin emilimini artırır (hemokromatozda sorun). Kemoterapi alanlar doktora sormalı.',
      doctor:'Böbrek taşı öyküsü, hemokromatoz, kemoterapi.' },
    { id:'multivitamin', name:'Multivitamin', short:'Multivitamin', dose:1, unit:'tablet', slot:'sabah', box:60, ev:'zayif', micros:{ d:800, c:80, zn:10, b12:2.5, folat:200, mg:60 }, microsTypical:true,
      what:'Birçok vitamin ve minerali birlikte içerir. Dengeli beslenen sağlıklı kişilerde hastalık önlediği gösterilmemiş; beslenmesi kısıtlı olanlarda boşluk doldurabilir.',
      dosage:'Genelde günde 1 tablet. İçerik ürüne göre çok değişir; kendi etiketindeki değerleri gir.',
      caution:'Başka takviyelerle birlikte alınca D, A vitamini, demir ve çinko toplamı üst sınırı geçebilir; aşağıdaki toplam bunu gösterir.',
      interact:'İçindeki demir ve kalsiyum bazı antibiyotiklerin ve tiroid ilacının emilimini azaltır. K vitamini içerenler kan sulandırıcıyı etkiler.',
      doctor:'Kan sulandırıcı kullananlar, hamileler (hamilelik için hazırlanmış ürünler ayrıdır), sigara içenler (beta karoten).' },
    { id:'betaalanin', name:'Beta-alanin', short:'Beta-alanin', dose:3.2, unit:'g', slot:'sabah', box:60, ev:'guclu', evNote:'1-4 dakikalık yoğun eforlarda.',
      what:'Kasta asit birikimini tamponlayan karnozini artırır. 1-4 dakika süren yoğun eforlarda (sprint, yüksek tekrarlı setler) performansı biraz artırır.',
      dosage:'Günde 3,2-6,4 g, 1,6 g’lık dozlara bölünerek, en az 2-4 hafta. Etkisi birikerek gelir; saati önemli değil.',
      caution:'Ciltte geçici karıncalanma (parestezi) sık ve zararsız; dozu bölmek azaltır.',
      interact:'Önemli bir ilaç etkileşimi bilinmiyor.',
      doctor:'Kronik hastalığı olanlar, hamileler.' },
    { id:'sitrulin', name:'Sitrülin', short:'Sitrülin', dose:6, unit:'g', slot:'once', box:30, ev:'zayif',
      what:'Kan damarlarını genişleten nitrik oksidi artırır. Performansa etkisi küçük ve tutarsız.',
      dosage:'L-sitrülin 3-6 g ya da sitrülin malat 6-8 g, antrenmandan yaklaşık 60 dakika önce.',
      caution:'Yüksek dozda mide şikâyeti yapabilir.',
      interact:'Tansiyon ilaçları, nitratlar ve erektil disfonksiyon ilaçlarıyla (sildenafil gibi) tansiyonu fazla düşürebilir.',
      doctor:'Tansiyon ya da kalp ilacı kullananlar.' },
    { id:'kolajen', name:'Kolajen', short:'Kolajen', dose:10, unit:'g', slot:'sabah', box:30, foodId:'a-kolajen-tozu', ev:'zayif',
      kcal:36, p:9, c:0, f:0,
      what:'Bağ dokusu proteini. Eklem ve tendon ağrısı ile cilt için küçük çalışmalarda olumlu sonuçlar var, kanıt sınırlı. Kas yapımı için whey kadar iyi değildir (eksik protein).',
      dosage:'Günde 10-15 g; tendon için antrenmandan 30-60 dakika önce C vitaminiyle birlikte deneniyor.',
      caution:'Kalorisi ve proteini vardır, günün beslenmesine eklenir. Balık ya da yumurta kaynaklı ürünlerde alerjiye dikkat.',
      interact:'Önemli bir ilaç etkileşimi bilinmiyor.',
      doctor:'Böbrek hastalığı ya da protein kısıtlaması olanlar.' },
    { id:'ashwagandha', name:'Ashwagandha', short:'Ashwagandha', dose:300, unit:'mg', slot:'aksam', box:60, ev:'zayif',
      what:'Bitkisel ekstre. Stres ve uyku için küçük çalışmalarda olumlu sonuçlar var; uzun süreli güvenliği iyi bilinmiyor.',
      dosage:'Kök ekstresi olarak günde 300-600 mg, çalışmalarda genelde 8-12 hafta.',
      caution:'Seyrek de olsa karaciğer hasarı bildirilmiş; idrar koyulaşması, cilt sararması olursa bırak. Mide şikâyeti, uyku hali yapabilir. Hamilelikte kullanılmamalı.',
      interact:'Tiroid ilaçları (tiroid hormonunu artırabilir), uyku ve sakinleştirici ilaçlar, bağışıklığı baskılayan ilaçlar, diyabet ve tansiyon ilaçlarıyla etkileşebilir.',
      doctor:'Hamileler ve emzirenler, tiroid ya da otoimmün hastalığı, karaciğer hastalığı olanlar, ameliyat öncesi.' },
    { id:'melatonin', name:'Melatonin', short:'Melatonin', dose:1, unit:'mg', slot:'yatma', box:30, ev:'orta', evNote:'Jet lag ve uykuya dalmada.',
      what:'Uyku-uyanıklık saatini ayarlayan hormon. Jet lag’de ve uykuya dalma süresini kısaltmada orta düzeyde etkili.',
      dosage:'Yatmadan 30-60 dakika önce 0,5-3 mg. Düşük doz çoğu zaman yeterli; yüksek doz daha iyi değil. Kısa süreli kullanım için.',
      caution:'Ertesi gün uyku hali ve baş ağrısı yapabilir; aldıktan sonra araç kullanma. Hamilelikte ve emzirirken önerilmez.',
      interact:'Kan sulandırıcılar, bağışıklık baskılayıcılar, diyabet ilaçları, uyku ve sakinleştirici ilaçlar, fluvoksamin ve doğum kontrol hapıyla etkileşebilir.',
      doctor:'Çocuklar, hamileler, sara (epilepsi), depresyon ya da otoimmün hastalığı olanlar, düzenli ilaç kullananlar.' },
    { id:'elektrolit', name:'Elektrolit', short:'Elektrolit', dose:1, unit:'şase', slot:'once', box:20, ev:'orta', evNote:'60-90 dakikadan uzun, terletici antrenmanlarda.',
      kcal:0, p:0, c:0, f:0,
      what:'Terle kaybedilen sodyum, potasyum ve magnezyumu yerine koyar. Uzun ve sıcakta yapılan antrenmanlarda faydalı; kısa antrenmanda gerekmez.',
      dosage:'Uzun eforda saatte yaklaşık 300-600 mg sodyum; çok terleyenlerde daha fazla. Şekerli ürünler karbonhidrat da içerir; kalorisini etiketten gir.',
      caution:'Sodyum fazlası tansiyonu yükseltebilir. Şekerli olanların kalorisi günün beslenmesine eklenir.',
      interact:'Tansiyon ilaçları, idrar söktürücüler ve potasyum tutucu ilaçlarla dikkat.',
      doctor:'Yüksek tansiyon, kalp yetmezliği ya da böbrek hastalığı olanlar.' },
    { id:'folik', name:'Folik asit', short:'Folik asit', dose:400, unit:'mcg', slot:'sabah', box:90, ev:'guclu', evNote:'Hamile kalabilecek kadınlarda nöral tüp defektlerini önlemede.', micros:{ folat:400 },
      what:'Hücre bölünmesi ve kan yapımı için gerekli B vitamini. Hamilelikten önce ve ilk aylarda bebekte nöral tüp (omurilik) defektlerini önlediği güçlü şekilde gösterilmiş.',
      dosage:'Hamile kalabilecek kadınlara 400 mcg/gün öneriliyor. Takviye ve zenginleştirilmiş gıdalardan gelen folik asit için üst sınır 1000 mcg/gün.',
      caution:'Yüksek doz B12 eksikliğini maskeleyebilir.',
      interact:'Metotreksat, bazı epilepsi ilaçları (fenitoin, karbamazepin) ve sülfasalazin ile etkileşir.',
      doctor:'Hamileler ve hamilelik planlayanlar (doz için), epilepsi ilacı ya da metotreksat kullananlar.' },
    { id:'kalsiyum', name:'Kalsiyum', short:'Kalsiyum', dose:500, unit:'mg', slot:'aksam', box:60, ev:'orta', evNote:'Besinlerden yeterli alamayanlarda kemik sağlığı için.', micros:{ ca:500 },
      what:'Kemik ve dişlerin ana minerali. Süt ürünlerinden yeterli alamayanlarda kemik sağlığını destekler; mümkünse besinden alınması tercih edilir.',
      dosage:'Öneri yetişkinde 1000 mg/gün (51 yaş üstü kadında ve 71 yaş üstü erkekte 1200 mg), besinler dahil. Takviyeyi bir seferde 500 mg’ı geçmeyecek şekilde, yemekle al. Üst sınır 2500 mg (51 yaş üstü 2000 mg).',
      caution:'Kabızlık, şişkinlik. Fazlası böbrek taşı riskini artırabilir.',
      interact:'Demir, çinko, tiroid ilacı (levotiroksin, 4 saat ayrı), bazı antibiyotikler ve osteoporoz ilaçlarının emilimini azaltır; en az 2 saat ayrı al.',
      doctor:'Böbrek taşı ya da böbrek hastalığı olanlar, kalp ilacı (digoksin) ya da tiyazid kullananlar.' }
  ];
  function libInfo(id){ for (var i = 0; i < LIB.length; i++) if (LIB[i].id === id) return LIB[i]; return null; }
  var EV_LABEL = { guclu:'Güçlü kanıt', orta:'Orta kanıt', zayif:'Zayıf kanıt', gida:'Besin desteği' };
  var DISCLAIMER = 'Bu bilgi tavsiye değildir; ilaç kullanıyorsan, hamileysen veya kronik rahatsızlığın varsa doktoruna danış.';

  /* ---------- yardımcılar ---------- */
  var idc = 0;
  function newId(){ idc = (idc + 1) % 1e6; return 's' + Date.now().toString(36) + idc.toString(36) + Math.random().toString(36).slice(2, 5); }
  function pad(n){ return (n < 10 ? '0' : '') + n; }
  function parseKey(k){ var p = k.split('-').map(Number); return new Date(p[0], p[1] - 1, p[2]); }
  function keyOf(d){ return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); }
  function addDays(k, n){ var d = parseKey(k); d.setDate(d.getDate() + n); return keyOf(d); }
  function num(v){ var n = typeof v === 'number' ? v : parseFloat(String(v == null ? '' : v).replace(',', '.')); return isFinite(n) ? n : null; }
  function r1(n){ return Math.round(n * 10) / 10; }
  function fold(s){ return String(s || '').toLocaleLowerCase('tr-TR').replace(/ı/g,'i').replace(/ğ/g,'g').replace(/ü/g,'u').replace(/ş/g,'s').replace(/ö/g,'o').replace(/ç/g,'c').replace(/[^a-z0-9 ]+/g, ' ').replace(/\s+/g, ' ').trim(); }

  function ensure(state){ if (!state.supps || !Array.isArray(state.supps.items)) state.supps = { items:[] }; return state.supps; }
  function items(state){ return (state.supps && state.supps.items) || []; }
  function itemById(state, id){ return items(state).filter(function(x){ return x.id === id; })[0] || null; }
  function hasCal(it){ return !!it && (num(it.kcal) > 0 || num(it.p) > 0 || num(it.c) > 0 || num(it.f) > 0); }
  function refOf(it, slot){ return it.id + '_' + slot; }

  /* kitaplıktan yeni takviye */
  function fromLib(libId, today){
    var L = libInfo(libId);
    if (!L) return null;
    return { id:newId(), libId:L.id, name:L.short || L.name, dose:L.dose, unit:L.unit, slots:[L.slot || 'sabah'], days:[],
      kcal:L.kcal || 0, p:L.p || 0, c:L.c || 0, f:L.f || 0, micros:Object.assign({}, L.micros || {}),
      box: L.box ? { size:L.box, since:today } : null, foodId:L.foodId || null, start:today, paused:false };
  }
  function custom(name, today){
    return { id:newId(), libId:null, name:String(name || '').trim().slice(0, 60) || 'Takviye', dose:1, unit:'adet', slots:['sabah'], days:[],
      kcal:0, p:0, c:0, f:0, micros:{}, box:null, foodId:null, start:today, paused:false };
  }

  /* ---------- program ---------- */
  function scheduledOn(it, key){
    if (!it || it.paused) return [];
    if (it.start && key < it.start) return [];
    var dow = parseKey(key).getDay();
    if (it.days && it.days.length && it.days.indexOf(dow) < 0) return [];
    return (it.slots && it.slots.length ? it.slots : ['sabah']).slice();
  }
  function perDay(it){
    var n = (it.slots && it.slots.length) || 1;
    return n * (it.days && it.days.length ? it.days.length / 7 : 1);
  }
  function dayRec(state, key){ return state.days && state.days[key]; }
  function isTaken(state, key, it, slot){
    var d = dayRec(state, key);
    if (!d || !d.supps) return false;
    var v = d.supps[refOf(it, slot)];
    if (!v) return false;
    if (v === 1 && hasCal(it)){
      var ref = refOf(it, slot);
      return (d.nutrition || []).some(function(n){ return n.suppRef === ref; });
    }
    return true;
  }
  function dayList(state, key){
    var out = [];
    items(state).forEach(function(it){
      scheduledOn(it, key).forEach(function(s){ out.push({ item:it, slot:s, ref:refOf(it, s), taken:isTaken(state, key, it, s) }); });
    });
    var order = SLOTS.map(function(s){ return s.key; });
    out.sort(function(a, b){ return order.indexOf(a.slot) - order.indexOf(b.slot); });
    return out;
  }

  /* ---------- kalori: günün beslenmesine ekle / çıkar ---------- */
  /* aynı şey öğünlere zaten elle girilmiş mi? (whey'i hem besin hem takviye olarak saymamak için) */
  function sameFoodLogged(day, it){
    var L = libInfo(it.libId), nm = fold(it.name);
    var words = [nm].concat(L ? [fold(L.name), fold(L.short)] : []).filter(function(w){ return w && w.length >= 3; });
    return (day.nutrition || []).filter(function(n){
      if (n.suppRef) return false;
      if (it.foodId && n.foodId === it.foodId) return true;
      var nn = fold(n.name);
      return words.some(function(w){ return nn.indexOf(w) >= 0; });
    })[0] || null;
  }
  function doseText(it){ return String(r1(num(it.dose) || 1)).replace('.', ',') + ' ' + (it.unit || ''); }
  /* dayOf: index.html'deki gün oluşturucu (yoksa basit bir tane) */
  function take(state, key, it, slot, dayOf, nid){
    var d = dayOf ? dayOf(key) : (state.days[key] = state.days[key] || { nutrition:[] });
    d.supps = d.supps || {};
    d.nutrition = d.nutrition || [];
    var ref = refOf(it, slot);
    if (isTaken(state, key, it, slot)) return { already:true };
    untake(state, key, it, slot);
    if (!hasCal(it)){ d.supps[ref] = 1; return { entry:null, dup:null }; }
    var dup = sameFoodLogged(d, it);
    if (dup){ d.supps[ref] = 2; return { entry:null, dup:dup }; }
    var e = { id: nid ? nid() : newId(), name: it.name + ' (takviye), ' + doseText(it), calories: Math.round(num(it.kcal) || 0),
      protein: r1(num(it.p) || 0), fat: r1(num(it.f) || 0), carb: r1(num(it.c) || 0), meal: slotInfo(slot).meal, suppRef: ref };
    if (it.foodId) e.foodId = it.foodId;
    d.nutrition.push(e);
    d.supps[ref] = 1;
    return { entry:e, dup:null };
  }
  function untake(state, key, it, slot){
    var d = dayRec(state, key);
    if (!d) return 0;
    var ref = refOf(it, slot), n0 = (d.nutrition || []).length;
    if (d.supps) delete d.supps[ref];
    if (d.nutrition) d.nutrition = d.nutrition.filter(function(n){ return n.suppRef !== ref; });
    return n0 - (d.nutrition || []).length;
  }
  /* takviye silinince geçmişteki işaretler kalsın mı? Kayıtlar kalır (kalori geçmişi bozulmasın); sadece işaret tablosu temizlenmez. */

  /* ---------- seri, uyum, geçmiş ---------- */
  function dayStatus(state, key, it){
    var sl = scheduledOn(it, key);
    if (!sl.length) return 'off';
    var t = sl.filter(function(s){ return isTaken(state, key, it, s); }).length;
    return t === sl.length ? 'taken' : t ? 'partial' : 'missed';
  }
  /* art arda tam alınan program günleri; bugün henüz alınmadıysa seri bozulmaz (dünden sayılır) */
  function streak(state, it, today){
    var k = today, n = 0, guard = 0;
    var st = dayStatus(state, k, it);
    if (st === 'taken') n++;
    k = addDays(k, -1);
    while (guard++ < 730){
      if (it.start && k < it.start) break;
      st = dayStatus(state, k, it);
      if (st === 'off'){ k = addDays(k, -1); continue; }
      if (st !== 'taken') break;
      n++; k = addDays(k, -1);
    }
    return n;
  }
  /* son n günde alınan / planlanan doz; bugün sadece alındıysa sayılır */
  function adherence(state, it, today, days){
    days = days || 30;
    var planned = 0, taken = 0;
    for (var i = 0; i < days; i++){
      var k = addDays(today, -i);
      if (it.start && k < it.start) break;
      var sl = scheduledOn(it, k);
      var t = sl.filter(function(s){ return isTaken(state, k, it, s); }).length;
      if (i === 0 && t < sl.length){ taken += t; planned += t; continue; }
      planned += sl.length; taken += t;
    }
    return { planned:planned, taken:taken, pct: planned ? Math.round(taken / planned * 100) : null };
  }
  function history(state, it, today, days){
    var out = [];
    for (var i = (days || 28) - 1; i >= 0; i--){
      var k = addDays(today, -i);
      out.push({ key:k, status: it.start && k < it.start ? 'none' : dayStatus(state, k, it) });
    }
    return out;
  }
  /* ---------- kutu ---------- */
  function takenSince(state, it, since, today){
    var n = 0, k = today, guard = 0;
    while (k >= since && guard++ < 1500){
      var d = dayRec(state, k);
      if (d && d.supps) (it.slots || []).concat(Object.keys(d.supps).filter(function(r){ return r.indexOf(it.id + '_') === 0; }).map(function(r){ return r.slice(it.id.length + 1); }))
        .filter(function(s, i, a){ return a.indexOf(s) === i; }).forEach(function(s){ if (isTaken(state, k, it, s)) n++; });
      k = addDays(k, -1);
    }
    return n;
  }
  function boxStatus(state, it, today){
    if (!it.box || !(num(it.box.size) > 0)) return null;
    var used = takenSince(state, it, it.box.since || it.start || today, today);
    var left = Math.max(0, num(it.box.size) - used), pd = perDay(it);
    var daysLeft = pd > 0 ? Math.floor(left / pd) : null;
    return { size:num(it.box.size), used:used, left:left, daysLeft:daysLeft, low: daysLeft != null && daysLeft <= 7 };
  }

  /* ---------- vitamin / mineral toplamı ---------- */
  function microTotals(state, key, mode){
    var t = {};
    items(state).forEach(function(it){
      var sl = scheduledOn(it, key);
      var n = mode === 'plan' ? sl.length : sl.filter(function(s){ return isTaken(state, key, it, s); }).length;
      if (!n) return;
      Object.keys(it.micros || {}).forEach(function(m){ var v = num(it.micros[m]); if (v > 0) t[m] = (t[m] || 0) + v * n; });
    });
    return t;
  }
  function contributors(state, key, micro){
    return items(state).filter(function(it){ return scheduledOn(it, key).length && num((it.micros || {})[micro]) > 0; }).map(function(it){ return it.name; });
  }
  /* planlanan günlük toplam üst sınırı geçiyor mu: [{ key, label, total, ul, unit, from:[ad] }] */
  function warnings(state, key){
    var t = microTotals(state, key, 'plan'), out = [];
    MICROS.forEach(function(m){
      if (m.ul && t[m.key] > m.ul) out.push({ key:m.key, label:m.label, total:r1(t[m.key]), ul:m.ul, unit:m.unit, from:contributors(state, key, m.key), note:m.note });
    });
    return out;
  }
  function rdaFor(m, sex){ return m.rda ? (sex === 'f' ? m.rda.f : m.rda.m) : null; }

  /* ---------- eski veriler ---------- */
  function normItem(x){
    if (!x || typeof x !== 'object' || typeof x.name !== 'string' || !x.name.trim()) return null;
    var slots = Array.isArray(x.slots) ? x.slots.filter(function(s){ return SLOTS.some(function(z){ return z.key === s; }); }) : [];
    var micros = {};
    if (x.micros && typeof x.micros === 'object') Object.keys(x.micros).forEach(function(k){ var v = num(x.micros[k]); if (microInfo(k) && v > 0) micros[k] = v; });
    return { id: typeof x.id === 'string' && x.id ? x.id.slice(0, 40) : newId(), libId: typeof x.libId === 'string' && libInfo(x.libId) ? x.libId : null,
      name: x.name.trim().slice(0, 60), dose: num(x.dose) > 0 ? num(x.dose) : 1, unit: typeof x.unit === 'string' ? x.unit.slice(0, 12) : 'adet',
      slots: slots.length ? slots : ['sabah'], days: Array.isArray(x.days) ? x.days.filter(function(d){ return d >= 0 && d <= 6 && d === Math.floor(d); }) : [],
      kcal: Math.max(0, num(x.kcal) || 0), p: Math.max(0, num(x.p) || 0), c: Math.max(0, num(x.c) || 0), f: Math.max(0, num(x.f) || 0), micros: micros,
      box: x.box && num(x.box.size) > 0 ? { size:num(x.box.size), since: typeof x.box.since === 'string' ? x.box.since : null } : null,
      foodId: typeof x.foodId === 'string' ? x.foodId : null, start: typeof x.start === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(x.start) ? x.start : null, paused: !!x.paused };
  }
  function normalize(src, out){
    var s = src && src.supps && typeof src.supps === 'object' ? src.supps : {};
    out.supps = { items: (Array.isArray(s.items) ? s.items : []).map(normItem).filter(Boolean) };
    return out.supps;
  }
  function normalizeDay(day, outDay){
    if (day && day.supps && typeof day.supps === 'object' && !Array.isArray(day.supps)){
      var o = {};
      Object.keys(day.supps).forEach(function(k){ if ((day.supps[k] === 1 || day.supps[k] === 2) && k.length <= 64) o[k] = day.supps[k]; });
      if (Object.keys(o).length) outDay.supps = o;
    }
  }

  W.TakviyeCore = {
    SLOTS:SLOTS, slotInfo:slotInfo, UNITS:UNITS, MICROS:MICROS, microInfo:microInfo, LIB:LIB, libInfo:libInfo, EV_LABEL:EV_LABEL, DISCLAIMER:DISCLAIMER,
    ensure:ensure, items:items, itemById:itemById, fromLib:fromLib, custom:custom, hasCal:hasCal, refOf:refOf,
    scheduledOn:scheduledOn, perDay:perDay, isTaken:isTaken, dayList:dayList, take:take, untake:untake, sameFoodLogged:sameFoodLogged, doseText:doseText,
    dayStatus:dayStatus, streak:streak, adherence:adherence, history:history, boxStatus:boxStatus,
    microTotals:microTotals, warnings:warnings, rdaFor:rdaFor, contributors:contributors,
    normalize:normalize, normalizeDay:normalizeDay, addDays:addDays
  };
})();
